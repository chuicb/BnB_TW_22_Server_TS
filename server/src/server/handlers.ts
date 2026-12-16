// Core-flow packet handlers: login -> channel -> lobby -> room -> game start.
// Layouts follow ~/workspace/bnb-reverse/docs/families/01..03. Every place
// where semantics are inferred/blocked uses a minimal legal value and is
// recorded in ASSUMPTIONS.md with an A-* id referenced in comments.
import type { Character } from "../db/database.ts";
import { Room, type Occupant } from "../game/rooms.ts";
import { log } from "../log.ts";
import { PacketReader, PacketWriter } from "../protocol/codec.ts";
import { lookupClientOpcode } from "../protocol/registry.ts";
import { emptyTableBlob, SmartStreamWriter } from "../protocol/smartstream.ts";
import { featureEnabled, strategyForChannelType } from "../profile.ts";
import type { Session } from "./session.ts";
import {
  broadcastLobby,
  broadcastRoom,
  readerFor,
  roomOf,
  type Context,
} from "./context.ts";

export type { Context } from "./context.ts";
import type { ModuleHandler } from "./context.ts";
import { GAME_OPCODES, handleGame } from "./handlers-game.ts";
import { SHOP_OPCODES, handleShop } from "./handlers-shop.ts";
import { SOCIAL_OPCODES, handleSocial } from "./handlers-social.ts";
import { SYSTEM_OPCODES, handleSystem, recordUnknownOpcode } from "./handlers-system.ts";

/** Feature modules, in dispatch priority order. A module opcode wins over
 *  the core switch below (modules own the full implementation of e.g.
 *  113/129/130 game sync, 276/278/281 tables, 64 user list). */
const MODULES: { opcodes: ReadonlySet<number>; handle: ModuleHandler }[] = [
  { opcodes: new Set(GAME_OPCODES), handle: handleGame },
  { opcodes: new Set(SHOP_OPCODES), handle: handleShop },
  { opcodes: new Set(SOCIAL_OPCODES), handle: handleSocial },
  { opcodes: new Set(SYSTEM_OPCODES), handle: handleSystem },
];

/** All client->server opcodes with a dedicated handler (core + modules). */
export const CORE_OPCODES: readonly number[] = [
  0, 2, 5, 6, 9, 11, 13, 14, 16, 22, 31, 64, 67, 75, 76, 77, 79, 80, 81,
  83, 84, 86, 87, 88, 89, 90, 93, 98, 113, 129, 130, 146, 149, 276, 278,
  281,
];
export const IMPLEMENTED_C2S_OPCODES: ReadonlySet<number> = new Set([
  ...CORE_OPCODES,
  ...GAME_OPCODES,
  ...SHOP_OPCODES,
  ...SOCIAL_OPCODES,
  ...SYSTEM_OPCODES,
]);

const ENC_KEY_ACCOUNT = 0x11223344;
const ENC_KEY_PASSWORD = 0x44332211;
const ENC_KEY_ALT = 0xaabbccdd;

const reader = readerFor;

function ipv4ToU32(ip: string): number {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10) & 0xff);
  if (parts.length !== 4) return 0x7f000001;
  return (((parts[0] ?? 0) << 24) | ((parts[1] ?? 0) << 16) | ((parts[2] ?? 0) << 8) | (parts[3] ?? 0)) >>> 0;
}

// --- shared wire fragments -------------------------------------------------

/** CUser sub-record (docs/families/02 s2c102): string,u8,u8,u32,u16,u32*4,u8,u16*4. A-CUSER */
function writeCUser(w: PacketWriter, name: string, characterId: number, grade: number): void {
  w.string(name).u8(grade).u8(0).u32(characterId).u16(1);
  w.u32(0).u32(0).u32(0).u32(0).u8(0).u16(0).u16(0).u16(0).u16(0);
}

/** CSlotAccessoryPacket with zero accessories. A-ACCESSORY */
function writeAccessoryEmpty(w: PacketWriter): void {
  w.u8(0); // count1
  w.u8(0); // count2
  w.u8(0).u8(0).u8(0).u32(0);
  w.u8(0); // count3
}

/** recv 102 set-player (prepare variant = CSetPlayerPacket + accessory). */
function sendSetPlayer(ctx: Context, target: Session, room: Room, slot: number): void {
  const occ = room.slots[slot];
  if (!occ) return;
  target.sendGame(102, (w) => {
    w.u8(slot).u32(occ.characterId);
    w.u8(0).u8(0).u8(0); // field16=0 => conditional u8 omitted (A-SETPLAYER)
    w.u8(0); // discarded
    w.bytes(new Uint8Array(3)); // slot state bytes
    writeCUser(w, occ.name, occ.characterId, occ.grade);
    w.u32(0).u8(0);
    // Taiwan feature 15 enabled: string + u32 before accessory
    // (CSetPlayerPacket L53522-53528). Values unknown: A-FEATURE15.
    if (featureEnabled(15)) w.string("").u32(0);
    writeAccessoryEmpty(w);
  });
  void ctx;
}

/** recv 82 room-list entry (full). */
function sendRoomEntry82(target: Session, room: Room): void {
  target.sendGame(82, (w) => {
    w.u16(room.listIndex).u32(room.sessionId).string(room.title);
    w.u8(room.locked ? 1 : 0).u8(room.mode).u8(room.state === "playing" ? 1 : 0);
    w.u16(room.mapId).u8(room.currentPlayers).u8(room.maxPlayers);
    w.u8(0); // entry+96 unknown
    w.u32(0).u8(0); // guild id / flag
  });
}

/** recv 85 room-list delta; mask bit4 = current_players. */
function sendRoomDelta85(target: Session, room: Room): void {
  target.sendGame(85, (w) => {
    w.u16(room.listIndex).u32(room.sessionId).u8(0x04).u8(room.currentPlayers);
  });
}

function bindCharacter(ctx: Context, session: Session, accountId: number): Character {
  let chars = ctx.db.charactersOf(accountId);
  if (chars.length === 0) {
    const acc = ctx.db.findAccount(session.characterName);
    chars = [ctx.db.createCharacter(accountId, acc?.username ?? `user${accountId}`)];
  }
  const ch = chars[0] as Character;
  session.accountId = accountId;
  session.characterId = ch.id;
  session.characterName = ch.name;
  session.grade = ch.grade;
  ctx.db.bindSession(session.dbSessionId, accountId, ch.id, session.roomId, session.slot);
  return ch;
}

// --- login / channel --------------------------------------------------------

async function handleLogin(
  ctx: Context,
  session: Session,
  credentials: { username: string; password: string }[],
): Promise<void> {
  const first = credentials[0];
  const account = first ? ctx.db.findAccount(first.username) : null;
  const ok =
    account !== null &&
    first !== undefined &&
    (await ctx.db.verifyPassword(account, first.password));
  if (!ok || !account) {
    // result 1 = not registered (proved code); wrong-password code unknown. A-LOGIN-FAIL
    session.sendGame(4, (w) => w.u8(1));
    log.info("login failed", { session: session.id, username: first?.username ?? "" });
    return;
  }
  session.characterName = account.username;
  const ch = bindCharacter(ctx, session, account.id);
  session.stage = "channel";
  const count = Math.max(1, Math.min(2, credentials.length));
  session.sendGame(4, (w) => {
    w.u8(0); // result success
    // Taiwan feature 6 NOT enabled: pair absent (proved, L321391-321396)
    w.i16(0); // success_field_1 unknown
    w.u8(count);
    for (let i = 0; i < count; i++) {
      // per-player record: u32,u32,u32,u32,string,u8,u32,string,u32,u8,i16,u8,u8,u8,u32,i16
      // A-LOGIN-RECORD: character id in field1, names in the two strings, rest 0.
      w.u32(ch.id).u32(account.id).u32(0).u32(0);
      w.string(ch.name).u8(0).u32(ch.id).string(account.username).u32(0);
      w.u8(0).i16(0).u8(0).u8(0).u8(0).u32(0).i16(0);
    }
    // tail config: u8,u8,u8,u8,i16,u8; region-1 extra u8 absent in Taiwan
    // (L320990-320993, mask 1 & 8 = 0).
    w.u8(0).u8(0).u8(0).u8(0).i16(0).u8(0);
    // Taiwan feature 9 enabled: tail list u32 count + count x
    // (u32,i16,u8,string,u8) (L321008-321009 -> sub_5CC5C1 L415715-415734).
    // count=0 assumed valid: A-FEATURE9.
    if (featureEnabled(9)) w.u32(0);
  });
  // recv 11 login notice/config. Taiwan feature 17 enabled: u8 mode after
  // string,u16,u16,i16; mode 1 adds string+string, mode 2 adds u16; then
  // u16 entry count, entries (u8,u8,string), final i16 (L321448-321479).
  // mode=0 / count=0 assumed: A-NOTICE11.
  session.sendGame(11, (w) => {
    w.string("").u16(0).u16(0).i16(0);
    if (featureEnabled(17)) w.u8(0);
    w.u16(0).i16(0);
  });
  log.info("login ok", { session: session.id, username: account.username, character: ch.name });
}

function handleEnterChannel(ctx: Context, session: Session, r: PacketReader): void {
  const count = r.u8();
  let username = "";
  for (let i = 0; i < count; i++) {
    const id = r.string();
    r.u32(); // numeric id
    if (i === 0) username = id;
  }
  // Plaintext credential replay (proved); no password on this path.
  // Skeleton trusts the username if the account exists. A-ENTER-TRUST
  const account = ctx.db.findAccount(username);
  if (account) {
    session.characterName = account.username;
    bindCharacter(ctx, session, account.id);
    session.channelType = ctx.channelTypeByAccount.get(account.id) ?? session.channelType;
  }
  session.stage = "lobby";
  // recv 16 login-init: adlers deliberately non-matching (0) so the client
  // requests the three tables and we answer with empty-table blobs. A-TABLES
  session.sendGame(16, (w) => {
    w.u8(0).i8(0).u32(session.characterId ?? 0).u32(0);
    w.u32(0).u32(0).u32(0); // fxstock / stringtable / packagemap adler
    w.string("");
    // Taiwan feature 23 NOT enabled: qmark block absent (L169217-169222)
    w.i32(0); // tail entry count
  });
  for (const room of ctx.rooms.list()) sendRoomEntry82(session, room);
  log.info("enter channel", { session: session.id, username });
}

// --- room flow --------------------------------------------------------------

function joinRoom(ctx: Context, session: Session, room: Room): number {
  if (session.characterId === null || session.accountId === null) return -1;
  const occupant: Occupant = {
    sessionId: session.id,
    characterId: session.characterId,
    accountId: session.accountId,
    name: session.characterName,
    grade: session.grade,
  };
  const slot = room.add(occupant);
  if (slot < 0) return -1;
  session.roomId = room.id;
  session.slot = slot;
  session.stage = "room";
  ctx.db.upsertSlot(room.id, slot, occupant.characterId, false, 0);
  ctx.db.bindSession(session.dbSessionId, session.accountId, session.characterId, room.id, slot);
  return slot;
}

function afterJoin(ctx: Context, session: Session, room: Room, slot: number): void {
  // Tell everyone (incl. joiner) about every occupant; tell lobby the delta.
  for (const { occupant } of room.occupants()) {
    const target = ctx.sessions.get(occupant.sessionId);
    if (!target) continue;
    for (const { slot: s } of room.occupants()) sendSetPlayer(ctx, target, room, s);
  }
  for (const s of ctx.sessions.values()) {
    if (s.stage === "lobby") sendRoomDelta85(s, room);
  }
  void slot;
}

export function leaveRoom(ctx: Context, session: Session, reason: string): void {
  const room = roomOf(ctx, session);
  if (!room) return;
  const slot = room.remove(session.id);
  session.roomId = null;
  session.slot = null;
  if (session.stage === "room" || session.stage === "game") session.stage = "lobby";
  ctx.db.upsertSlot(room.id, Math.max(0, slot), null, false, 0);
  ctx.db.bindSession(session.dbSessionId, session.accountId, session.characterId, null, null);
  if (slot >= 0) {
    // recv 103 prepare variant: u16 discarded + i8 slot. A-LEAVE103
    broadcastRoom(ctx, room, 103, (w) => w.u16(0).i8(slot));
  }
  if (room.currentPlayers === 0) {
    ctx.rooms.remove(room.id);
    ctx.db.closeRoom(room.id);
    broadcastLobby(ctx, 86, (w) => w.u16(room.listIndex).u32(room.sessionId));
  } else {
    for (const s of ctx.sessions.values()) {
      if (s.stage === "lobby") sendRoomDelta85(s, room);
    }
  }
  log.info("leave room", { session: session.id, room: room.id, slot, reason });
}

function handleStartGame(ctx: Context, session: Session, r: PacketReader): void {
  const room = roomOf(ctx, session);
  const mapId = r.u32();
  if (!room || session.slot === null) return;
  if (session.slot !== room.chiefSlot) {
    session.sendGame(112, (w) => w.u8(1)); // non-chief; exact code unknown A-START112
    return;
  }
  room.mapId = mapId & 0xffff;
  room.state = "playing";
  room.startAcks.clear();
  ctx.db.updateRoom(room.id, { mapId: room.mapId, state: "playing" });
  for (const { occupant } of room.occupants()) {
    const s = ctx.sessions.get(occupant.sessionId);
    if (s) s.stage = "game";
  }
  broadcastRoom(ctx, room, 112, (w) => w.u8(0));
  // recv 113 start-game sync. The 8-slot loop is read ONLY on ladder
  // channels (sub_59DC29, channel type 43..71); Normal/mission/exchange
  // read the map tail directly (L194667-194720). Ladder slot flag:
  // 0 = occupied (full record incl. Taiwan feature-15 string+u32),
  // !=0 = empty (bytes[3] only). Tail u32 always present
  // (sub_4DD5CF() == 1 constantly, L197322-197326). A-START113 for values.
  for (const { occupant } of room.occupants()) {
    const target = ctx.sessions.get(occupant.sessionId);
    if (!target) continue;
    const strategy = strategyForChannelType(target.channelType);
    target.sendGame(113, (w) => {
      if (strategy === "ladder") {
        let allOccupied = true;
        for (let slot = 0; slot < 8; slot++) {
          const occ = room.slots[slot];
          if (!occ) {
            allOccupied = false;
            w.u8(1).bytes(new Uint8Array(3));
            continue;
          }
          w.u8(0).bytes(new Uint8Array(3));
          w.u32(occ.characterId);
          writeCUser(w, occ.name, occ.characterId, occ.grade);
          w.bytes(new Uint8Array(3));
          w.u8(slot === room.chiefSlot ? 1 : 0);
          if (featureEnabled(15)) w.string("").u32(0);
          writeAccessoryEmpty(w);
        }
        w.u32(room.mapId).u16(0).string(`map${room.mapId}`);
        w.u32(0).u8(0).u8(0).u8(0); // discarded, field2002, field2041, npc count
        // Trailing u8 read only when all 8 slots occupied (L194841-194848).
        if (allOccupied) w.u8(0);
      } else {
        w.u32(room.mapId).u16(0).string(`map${room.mapId}`);
        w.u32(0).u8(0).u8(0).u8(0);
      }
    });
  }
  // recv 166 game setup (sub_4F59E4 L219452-219492): mode 0 = u32 only, no
  // ack (would stall start); mode 1 = u32,u16,8 x u8 flags then client
  // sends 129; modes 2-5 = u32,u16 then send 130. We send mode 1.
  // Flag semantics assumed occupied=1: A-SETUP166.
  broadcastRoom(ctx, room, 166, (w) => {
    w.u8(1).u32(room.sessionId).u16(room.mapId);
    for (let slot = 0; slot < 8; slot++) w.u8(room.slots[slot] ? 1 : 0);
  });
  log.info("game start", { room: room.id, mapId: room.mapId, players: room.currentPlayers });
}

function handleStartAck(ctx: Context, session: Session): void {
  const room = roomOf(ctx, session);
  if (!room || room.state !== "playing") return;
  room.startAcks.add(session.id);
  if (room.startAcks.size < room.currentPlayers) return;
  // All acked: spawn state per player (recv 138, mostly unknown -> zeros,
  // A-SPAWN138) and timing sync (recv 135, A-TIMING135).
  for (const { slot } of room.occupants()) {
    broadcastRoom(ctx, room, 138, (w) => {
      w.u8(slot).u32(0).u32(0).u32(0);
      w.zeros(7).u16(0).u16(0).zeros(3);
    });
  }
  const now = Date.now() >>> 0;
  broadcastRoom(ctx, room, 135, (w) => {
    w.u32(now).u32(now).u32(0).u32(0).u32(0).u8(0).u32(0).u16(0).u8(0).u8(0).u32(0).u16(0);
  });
}

// --- dispatch ---------------------------------------------------------------

export async function handlePacket(
  ctx: Context,
  session: Session,
  opcode: number,
  payload: Uint8Array,
): Promise<void> {
  const r = reader(payload);
  for (const mod of MODULES) {
    if (!mod.opcodes.has(opcode)) continue;
    // Fresh reader per module attempt so a fall-through module cannot
    // leave the cursor mid-packet for the core switch.
    if (await mod.handle(ctx, session, opcode, reader(payload), payload)) return;
  }
  switch (opcode) {
    case 2: // login_request
    case 31: {
      const count = r.u8();
      const creds: { username: string; password: string }[] = [];
      for (let i = 0; i < count; i++) {
        creds.push({
          username: r.encString(ENC_KEY_ACCOUNT),
          password: r.encString(ENC_KEY_PASSWORD),
        });
      }
      await handleLogin(ctx, session, creds);
      return;
    }
    case 11: {
      // GI variant: enc("GI="+x, account key) + enc(y, alt key). A-LOGIN-GI
      const gi = r.encString(ENC_KEY_ACCOUNT);
      const second = r.encString(ENC_KEY_ALT);
      const username = gi.startsWith("GI=") ? gi.slice(3) : gi;
      await handleLogin(ctx, session, [{ username, password: second }]);
      return;
    }
    case 6:
      handleEnterChannel(ctx, session, r);
      return;
    case 9: {
      const adler = r.u32();
      if (ctx.config.sendChannelList) {
        // recv 10: u8 has_update=1 + SmartStream channel list
        // (sub_5D3E91 L422289-422295). Entry layout sub_5D3D3F
        // L422244-422261: string name, u16, u8 type, u8, i16, u8, u8,
        // u8, u8, u16, u16. Type byte lands in CChannelInfo+49172 and
        // selects lobby strategy. WARNING: client overwrites its local
        // channel2 cache file. A-CHANNELLIST.
        const blob = new SmartStreamWriter()
          .u16(1)
          .string(ctx.config.channelName)
          .u16(0)
          .u8(ctx.config.channelType)
          .u8(0)
          .u16(0)
          .u8(0)
          .u8(0)
          .u8(0)
          .u8(0)
          .u16(0)
          .u16(0)
          .build();
        session.sendGame(10, (w) => w.u8(1).smartStream(blob));
        // recv 12 status: u16 count (must equal local channel count) +
        // count x i16 (sub_5D4139 L422471-422486).
        session.sendGame(12, (w) => w.u16(1).i16(0));
        log.info("channel list sent", { session: session.id, type: ctx.config.channelType });
      } else {
        // Echo adler: client loads its local channel2 cache (recv 76).
        session.sendGame(76, (w) => w.u32(adler));
      }
      return;
    }
    case 0: {
      // Cache version sync: fixed reply sequence 189 -> 2 -> 1 -> 53,
      // has_update=0 (client keeps local caches). A-CACHESYNC
      for (const op of [189, 2, 1, 53]) session.sendGame(op, (w) => w.u8(0));
      return;
    }
    case 5: {
      const type = r.u8();
      const index = r.u32();
      session.channelType = type;
      session.channelIndex = index;
      if (session.accountId !== null) ctx.channelTypeByAccount.set(session.accountId, type);
      log.info("select channel", {
        session: session.id,
        type,
        index,
        strategy: strategyForChannelType(type),
      });
      session.sendGame(7, (w) => {
        w.u8(1); // default branch = success (proved codes are errors)
        w.u8(type).u32(index);
        w.u32(ipv4ToU32(ctx.config.advertiseHost)).i16(ctx.config.advertisePort);
      });
      return;
    }
    case 276:
      session.sendGame(193, (w) => w.smartStream(emptyTableBlob()));
      return;
    case 278:
      session.sendGame(200, (w) => w.smartStream(emptyTableBlob()));
      return;
    case 281:
      session.sendGame(210, (w) => w.smartStream(emptyTableBlob()));
      return;
    case 14: {
      const clientTime = r.u32();
      session.sendGame(18, (w) => w.u32(clientTime).u32(Date.now() >>> 0));
      return;
    }
    case 13:
      session.sendGame(67); // lobby refresh signal (A-LOBBY13)
      for (const room of ctx.rooms.list()) sendRoomEntry82(session, room);
      return;
    case 64: {
      const page = r.u16();
      session.sendGame(69, (w) => w.u16(page).u8(0)); // user entries: A-USERPAGE
      return;
    }
    case 80: {
      const page = r.u16();
      const rooms = ctx.rooms.list();
      session.sendGame(66, (w) => {
        w.u16(page).u8(rooms.length);
        for (const room of rooms) {
          // Entry deserializer sub_4A4FBD (L148813-148855, same as recv 69
          // user entry): string,u8,u8,u32,u16,u32,u32,u32,u32,u8,u16,u16,
          // u16,u16. Field semantics mostly unknown: A-ROOM66.
          w.string(room.title).u8(room.currentPlayers).u8(room.maxPlayers);
          w.u32(room.sessionId).u16(room.listIndex);
          w.u32(room.mapId).u32(room.locked ? 1 : 0);
          w.u32(room.state === "playing" ? 1 : 0).u32(room.mode);
          w.u8(0).u16(0).u16(0).u16(0).u16(0);
        }
      });
      return;
    }
    case 67: {
      r.u16();
      const sessionId = r.u32();
      const room = ctx.rooms.get(sessionId);
      session.sendGame(83, (w) => {
        if (!room) {
          w.u8(0);
          return;
        }
        w.u8(1);
        for (let slot = 0; slot < 8; slot++) {
          const occ = room.slots[slot];
          if (!occ) {
            w.u8(0).u8(0).string("").u16(0).u8(0).u8(0); // A-ROOMDETAIL
          } else {
            w.u8(1).u8(slot).string(occ.name).u16(occ.grade).u8(0).u8(0);
          }
        }
        w.u32(0);
      });
      return;
    }
    case 75:
    case 79: {
      // Create-room shapes by lobby strategy (channel type byte):
      // normal/mission 75: string,string,u8,u8 count,count x u8,u8,u32
      //   (L184091-184099)
      // ladder 75: string,string,u8,u8 count,count x u8,u32 (tail u32
      //   always written; sub_4DD5CF()==1, L182637-182660)
      // exchange 75: u8 a4,string,[string if a4],u8,u8,[u8 if a4]
      //   (L182158-182183)
      // guild 79: string,u8,u8 count,count x u8,u8,u32 (L173642-173669)
      const strategy = strategyForChannelType(session.channelType);
      let title = "";
      let password = "";
      let mode = 0;
      if (opcode === 79) {
        title = r.string();
        mode = r.u8();
        const count = r.u8();
        for (let i = 0; i < count; i++) r.u8();
        r.u8();
        r.u32();
      } else if (strategy === "exchange") {
        const a4 = r.u8();
        title = r.string();
        if (a4 !== 0) password = r.string();
        mode = r.u8();
        r.u8();
        if (a4 !== 0) r.u8();
      } else {
        title = r.string();
        password = r.string();
        mode = r.u8();
        const count = r.u8();
        for (let i = 0; i < count; i++) r.u8(); // per-character grades
        if (strategy !== "ladder") r.u8();
        r.u32();
      }
      if (session.characterId === null) {
        session.sendGame(79, (w) => w.u8(3)); // CantCreateRoom
        return;
      }
      const roomId = ctx.db.createRoom(title || "room", password, mode, session.characterId);
      const room = new Room(roomId, title || "room", password, mode);
      ctx.rooms.add(room);
      const slot = joinRoom(ctx, session, room);
      if (slot < 0) {
        session.sendGame(79, (w) => w.u8(2)); // NoEmptySlot
        return;
      }
      room.chiefSlot = slot;
      // recv 79 success shape by strategy: normal/mission/guild
      // u8,u16,u32,u8,u8,u8; ladder u8,u16,u32,u8; exchange u8,u8,u16,u32.
      session.sendGame(79, (w) => {
        if (strategy === "exchange") {
          w.u8(0).u8(0).u16(room.listIndex).u32(room.sessionId);
        } else if (strategy === "ladder") {
          w.u8(0).u16(room.listIndex).u32(room.sessionId).u8(room.mode);
        } else {
          w.u8(0).u16(room.listIndex).u32(room.sessionId).u8(room.mode).u8(0).u8(0);
        }
      });
      for (const s of ctx.sessions.values()) {
        if (s.stage === "lobby" && s.id !== session.id) sendRoomEntry82(s, room);
      }
      afterJoin(ctx, session, room, slot);
      log.info("room created", { room: room.id, title: room.title, by: session.id, strategy });
      return;
    }
    case 76: {
      r.u16(); // list index
      const sessionId = r.u32();
      // Exchange channels insert u8=1 before password (L177603-177607).
      if (strategyForChannelType(session.channelType) === "exchange") r.u8();
      const password = r.string();
      const gradeCount = r.u8();
      for (let i = 0; i < gradeCount; i++) r.u8();
      const room = ctx.rooms.get(sessionId) ?? ctx.rooms.list().find((x) => x.listIndex === sessionId);
      if (!room || room.state !== "prepare") {
        session.sendGame(80, (w) => w.u8(2)); // CantJoinRoom
        return;
      }
      if (room.locked && password !== room.password) {
        session.sendGame(80, (w) => w.u8(1)); // WrongPassword (proved)
        return;
      }
      const slot = joinRoom(ctx, session, room);
      if (slot < 0) {
        session.sendGame(80, (w) => w.u8(2));
        return;
      }
      // recv 80 success by strategy: normal/mission u8,u8,u16,u8;
      // ladder u8,u16,u8; exchange u8,u8. A-JOIN80 for field values.
      const strategy = strategyForChannelType(session.channelType);
      session.sendGame(80, (w) => {
        if (strategy === "exchange") w.u8(0).u8(0);
        else if (strategy === "ladder") w.u8(0).u16(room.listIndex).u8(0);
        else w.u8(0).u8(0).u16(room.listIndex).u8(0);
      });
      afterJoin(ctx, session, room, slot);
      return;
    }
    case 77:
    case 81: {
      const room = ctx.rooms.findJoinable();
      if (!room) {
        session.sendGame(81, (w) => w.u8(1)); // CantFindEmptyRoom (proved)
        return;
      }
      const slot = joinRoom(ctx, session, room);
      if (slot < 0) {
        session.sendGame(81, (w) => w.u8(1));
        return;
      }
      session.sendGame(81, (w) => w.u8(0).u16(room.listIndex).u32(room.sessionId).u8(0));
      afterJoin(ctx, session, room, slot);
      return;
    }
    case 84: {
      const room = roomOf(ctx, session);
      if (!room) return;
      room.title = r.string();
      room.password = r.string();
      // Prepare variant may append u8,u8 (L192242-192245); read if present
      // and echo in recv 93 (normal/mission shape string,string,u8,u8;
      // ladder string,string only, L192319-192320 vs L192416-192419).
      const extra1 = r.remaining > 0 ? r.u8() : 0;
      const extra2 = r.remaining > 0 ? r.u8() : 0;
      ctx.db.updateRoom(room.id, { title: room.title, password: room.password });
      for (const { occupant } of room.occupants()) {
        const target = ctx.sessions.get(occupant.sessionId);
        if (!target) continue;
        const ladder = strategyForChannelType(target.channelType) === "ladder";
        target.sendGame(93, (w) => {
          w.string(room.title).string(room.password);
          if (!ladder) w.u8(extra1).u8(extra2);
        });
      }
      return;
    }
    case 86: {
      const room = roomOf(ctx, session);
      const toggle = r.u8();
      if (!room || session.slot === null) return;
      room.ready[session.slot] = toggle !== 0;
      ctx.db.upsertSlot(room.id, session.slot, session.characterId, toggle !== 0, room.slotValue[session.slot] ?? 0);
      const packed = ((session.slot << 4) | (toggle & 0x0f)) & 0xff;
      broadcastRoom(ctx, room, 104, (w) => {
        w.u8(packed).bytes(Uint8Array.from([toggle !== 0 ? 1 : 0, 0, 0])).u8(toggle);
      });
      return;
    }
    case 87: {
      const room = roomOf(ctx, session);
      const mapId = r.u16();
      if (!room || session.slot !== room.chiefSlot) return;
      room.mapId = mapId;
      ctx.db.updateRoom(room.id, { mapId });
      broadcastRoom(ctx, room, 109, (w) => w.u16(mapId).u32(0));
      return;
    }
    case 88: {
      const room = roomOf(ctx, session);
      const packed = r.u8();
      if (!room) return;
      const slot = packed >>> 4;
      if (slot < 8) room.slotState[slot] = packed & 0x0f;
      // prepare variant: packed,u8,packed2 (15=none in high nibble, A-SLOT105)
      broadcastRoom(ctx, room, 105, (w) => w.u8(packed).u8(0).u8(0xf0));
      return;
    }
    case 89: {
      const room = roomOf(ctx, session);
      const slot = r.u8();
      const value = r.u8();
      if (!room) return;
      if (slot < 8) room.slotValue[slot] = value;
      broadcastRoom(ctx, room, 106, (w) => w.u8(slot).u8(value).u8(0));
      return;
    }
    case 90: {
      const room = roomOf(ctx, session);
      const packed = r.u8();
      if (!room) return;
      broadcastRoom(ctx, room, 107, (w) => w.u8(packed));
      return;
    }
    case 93:
      handleStartGame(ctx, session, r);
      return;
    case 98:
      leaveRoom(ctx, session, "leave-request");
      session.sendGame(66, (w) => w.u16(0).u8(0));
      for (const room of ctx.rooms.list()) sendRoomEntry82(session, room);
      return;
    case 83:
      log.debug("leave-session signal", { session: session.id });
      return;
    case 16: {
      const text = r.string();
      broadcastChat(ctx, session, text, 0);
      return;
    }
    case 22: {
      const kind = r.u8();
      const text = r.string();
      broadcastChat(ctx, session, text, kind);
      return;
    }
    case 113: {
      // Bomber state sync -> recv 144 same layout; echo payload to room peers.
      const room = roomOf(ctx, session);
      if (!room) return;
      for (const { occupant } of room.occupants()) {
        if (occupant.sessionId === session.id) continue;
        const target = ctx.sessions.get(occupant.sessionId);
        if (!target) continue;
        const echoed = Uint8Array.from(payload);
        // Rewrite opcode field 113 -> 144 (degree>=1 obfuscated u16).
        const w = new PacketWriter(3);
        w.u16(144);
        echoed.set(w.build(), 0);
        target.sendGameRawPayload(echoed);
      }
      return;
    }
    case 146: {
      const subtype = r.u8();
      const state = Math.min(3, Math.max(1, subtype));
      session.sendGame(183, (w) => {
        w.u32(state);
        if (state === 2 || state === 3) w.u32(0);
      });
      return;
    }
    case 129:
    case 130:
      handleStartAck(ctx, session);
      return;
    case 149: {
      const peerSlot = r.u8();
      const room = roomOf(ctx, session);
      if (room) broadcastRoom(ctx, room, 125, (w) => w.u8(peerSlot), session.id);
      return;
    }
    default: {
      const entry = lookupClientOpcode(opcode);
      recordUnknownOpcode(ctx, session, opcode, payload.length);
      log.info("unimplemented opcode ignored", {
        session: session.id,
        opcode,
        name: entry?.name ?? "unknown",
        readiness: entry?.readiness ?? "unknown",
        bytes: payload.length,
      });
      return;
    }
  }
}

function broadcastChat(ctx: Context, session: Session, text: string, kind: number): void {
  // recv 21 in-game/lobby chat: string + u8 (A-CHAT21)
  const room = roomOf(ctx, session);
  if (room) {
    broadcastRoom(ctx, room, 21, (w) => w.string(text).u8(kind));
  } else {
    for (const s of ctx.sessions.values()) {
      if (s.stage === "lobby" || s.stage === "channel") {
        s.sendGame(21, (w) => w.string(text).u8(kind));
      }
    }
  }
}

export function handleDisconnect(ctx: Context, session: Session): void {
  leaveRoom(ctx, session, "disconnect");
  ctx.db.closeSession(session.dbSessionId);
  ctx.sessions.delete(session.id);
  log.info("disconnect", { session: session.id, remote: session.remote });
}
