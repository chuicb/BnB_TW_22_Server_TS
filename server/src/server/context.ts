// Shared handler context and helpers. Feature modules
// (handlers-game/shop/social/lobby/system) import from here so they can be
// developed and tested independently; handlers.ts owns dispatch order.
import type { Config } from "../config.ts";
import type { Db } from "../db/database.ts";
import type { Room, RoomManager } from "../game/rooms.ts";
import { PacketReader, type PacketWriter } from "../protocol/codec.ts";
import type { Session } from "./session.ts";

export interface Context {
  config: Config;
  db: Db;
  rooms: RoomManager;
  sessions: Map<number, Session>;
  /** Selected channel type per account, carried across the recv 7
   *  redirect reconnect (send 5 and send 6 are different connections;
   *  the client keeps its selected-channel record locally). */
  channelTypeByAccount: Map<number, number>;
  /** Lazily-created per-feature module state, keyed by module name.
   *  Modules must type-narrow their own entry; never share keys. */
  extra: Map<string, unknown>;
}

/** A feature-module handler. Return true when the opcode was handled
 *  (even if the result is an error reply); false to fall through. */
export type ModuleHandler = (
  ctx: Context,
  session: Session,
  opcode: number,
  reader: PacketReader,
  payload: Uint8Array,
) => boolean | Promise<boolean>;

/** Reader positioned after the u16 opcode (degree 2 c2s fields). */
export function readerFor(payload: Uint8Array): PacketReader {
  const r = new PacketReader(payload, 2);
  r.u16(); // opcode, already dispatched
  return r;
}

export function roomOf(ctx: Context, session: Session): Room | undefined {
  return session.roomId === null ? undefined : ctx.rooms.get(session.roomId);
}

export function broadcastRoom(
  ctx: Context,
  room: Room,
  opcode: number,
  fill?: (w: PacketWriter) => void,
  exceptSessionId?: number,
): void {
  for (const { occupant } of room.occupants()) {
    if (occupant.sessionId === exceptSessionId) continue;
    ctx.sessions.get(occupant.sessionId)?.sendGame(opcode, fill);
  }
}

export function broadcastLobby(
  ctx: Context,
  opcode: number,
  fill?: (w: PacketWriter) => void,
  exceptSessionId?: number,
): void {
  for (const s of ctx.sessions.values()) {
    if (s.id === exceptSessionId) continue;
    if (s.stage === "lobby" || s.stage === "channel") s.sendGame(opcode, fill);
  }
}

export function findSessionByCharacter(ctx: Context, characterId: number): Session | undefined {
  for (const s of ctx.sessions.values()) {
    if (s.characterId === characterId) return s;
  }
  return undefined;
}

export function findSessionByName(ctx: Context, name: string): Session | undefined {
  const needle = name.toLowerCase();
  for (const s of ctx.sessions.values()) {
    if (s.characterName.toLowerCase() === needle) return s;
  }
  return undefined;
}

/** Get or create typed module state stored on the context. */
export function moduleState<T>(ctx: Context, key: string, create: () => T): T {
  let state = ctx.extra.get(key) as T | undefined;
  if (state === undefined) {
    state = create();
    ctx.extra.set(key, state);
  }
  return state;
}
