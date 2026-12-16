// Family 03 in-game sync handlers (TCP C2S) + authoritative simulation
// wiring. Layouts: docs/families/03-ingame-sync-udp.md,
// 08-variant-subtype-tables.md, analysis/semantics_03_ingame.json,
// variants.json. Where semantics are blocked, a minimal legal behaviour
// is implemented and tagged A-GAME-* (coordinator: fold into
// ASSUMPTIONS.md):
//
// A-GAME-MAP      packagemap empty -> generated 15x13/40px default map,
//                 MapProvider interface reserved (simulation.ts).
// A-GAME-COORD    fields named tile_x/tile_y mean x=col, y=row; unnamed
//                 tile pairs are (row, col) per phase-3 convention.
// A-GAME-SLOT     authoritative slot = session slot; client-reported
//                 slot fields are not trusted for state mutation.
// A-GAME-FUSE/WATER/TRAP/CHAIN/STATS/ITEMTYPES/DROP/SPEED/DIR/WIN
//                 simulation constants & rules, see simulation.ts.
// A-GAME-SPAWN138 recv138 values mirror core skeleton (zeros);
//                 A-GAME-SPAWN165 spawn pixel pos additionally sent as
//                 recv165 (slot,x,y) so clients can place bombers.
// A-GAME-ACK0     send129/130 flag 0 = not ready, does not count.
// A-GAME-ACK-TIMEOUT spawn forced 10s after first ack if some client
//                 never acks (tickGameRooms drives it).
// A-GAME-BOMB-SPAWN bomb placement (send109) broadcast as recv181
//                 (slot,type,tile_x,tile_y); type=1 iff param==300
//                 (A-GAME-BOMB-TYPE), else 0. Rejected placement
//                 (capacity/blocked) gets no reply (A-GAME-BOMB-REJECT).
// A-GAME-WATER140 explosion blast cells broadcast per-cell as recv140
//                 (owner,col,row,range,0,owner); destroyed soft tile as
//                 recv154, item drop as recv180.
// A-GAME-TRAP144  trapped broadcast as recv144 variant3 state 255;
//                 rescue/respawn as variant6; death as variant4 +
//                 recv158 ghost. Variant transforms per variants.json
//                 (v0 delta->flag & u32 stripped, v1/v2 payload
//                 stripped, v3 second u8 stripped, v15 -> flag+u32).
// A-GAME-RESULT148 recv148 record = u16 slot,u16 rank,u8 kills,u8
//                 deaths,u16 score,u16 lucci,u32 score*10,u8 win
//                 (field widths from evidence reads, meanings guessed);
//                 preceded by recv167 bonus (u32 200,u8 winner count,
//                 winner slots). Room returns to prepare afterwards
//                 (A-GAME-RESULT-STATE).
// A-GAME-TB-*     Timebomb: subtype1/4 -> recv183 state1, subtype2 ->
//                 state2+u32 target (first other alive slot), subtype5
//                 -> state3+u32 holder, subtype3 (u8, no caller) and
//                 subtype6 (log string) recorded only. recv183
//                 broadcast to room (A-GAME-TB-BCAST).
// A-GAME-PEER147  send147 timeout report broadcast as recv125 peer mark.
// A-GAME-TIMEOUT144 send144: self-report while trapped = death; self
//                 while alive = recv159 survival state; report about
//                 another slot recorded only.
// A-GAME-NACK-RESYNC send148 desync NACK answered with a targeted
//                 resync packet per subtype (138/181/180/142/165+135).
// A-GAME-ADMIN104 send104 broadcast as recv104 (slot, choice,0,0);
//                 no room -> recv184 room 0. NOTE semantics JSON field
//                 names for send104 are swapped vs types; types used.
// A-GAME-KICK     send105 only honoured from room chief; target u16 is
//                 a slot; removal broadcast as recv157 (not the complex
//                 conditional recv153 layout).
// A-GAME-118      send118 tile action: first tile pair = (row,col)
//                 (subtype3 after packed byte); removes soft tile /
//                 ground item there, broadcasts recv142 (+recv141 on
//                 pickup). Subtype meanings unknown.
// A-GAME-NPC115/116/117 npc reports broadcast as recv115 state;
//                 script say-text (117 subtype0) as recv21 chat.
// A-GAME-SYNC119/136 sync-object reports broadcast as recv175 create
//                 with a 20-byte state blob (tileX,tileY,arg BE).
// A-GAME-QUEUED   queued tile-event opcodes with unknown fields are
//                 parsed exactly and recorded; 138 additionally marks
//                 tiles via recv154, 139 bula via recv178 triplets
//                 (A-GAME-BULA139), 140 bula init via recv179
//                 (A-GAME-BULA140).
// A-GAME-MAPACTION131 airplane batch forwarded as recv169 path sync;
//                 A-GAME-132 bomb tile batch places forced bombs.
// A-GAME-LUCCI133 lucci amount = first u32, credited to sender;
//                 A-GAME-ITEM122/143 item announce via recv21/recv141.
// A-GAME-TIMING135 send135 stat report answered to sender with
//                 recv135 timing sync.
// A-GAME-STAGECLEAR all occupants reporting send114 or send153 finishes
//                 the match as stageClear with alive slots as winners.
// A-GAME-150      send150 prepare signal recorded, no reply (recv150
//                 would trigger send114 reports; not sent unsolicited).
// A-GAME-REMATCH  a finished simulation is replaced on next start ack.
import {
  defaultMapProvider,
  GameSimulation,
  type MapProvider,
  type SimConfig,
  type SimEvent,
} from "../game/simulation.ts";
import type { Room } from "../game/rooms.ts";
import { log } from "../log.ts";
import type { PacketReader, PacketWriter } from "../protocol/codec.ts";
import type { Session } from "./session.ts";
import {
  broadcastRoom,
  moduleState,
  roomOf,
  type Context,
  type ModuleHandler,
} from "./context.ts";

/** Family 03 TCP C2S opcodes owned by this module. (send95 itembox is
 *  family 03 but outside this module's assigned list.) */
export const GAME_OPCODES: readonly number[] = [
  104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 122, 123, 125, 126, 127, 128, 129, 130, 131, 132,
  133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146,
  147, 148, 149, 150, 153,
];

interface RoomGame {
  sim: GameSimulation;
  ackedSessions: Set<number>;
  firstAckAt: number | null;
  spawnSent: boolean;
  resultSent: boolean;
  stageClearReports: Set<number>;
  objectListReports: Set<number>;
  prepareSignals: Set<number>;
  ack145Sessions: Set<number>;
}

interface GameModuleState {
  rooms: Map<number, RoomGame>;
  mapProvider: MapProvider;
  simConfig: Partial<SimConfig>;
  timer: ReturnType<typeof setInterval> | null;
  orphanReports: { opcode: number; at: number }[];
}

function state(ctx: Context): GameModuleState {
  return moduleState<GameModuleState>(ctx, "game", () => ({
    rooms: new Map(),
    mapProvider: defaultMapProvider,
    simConfig: {},
    timer: null,
    orphanReports: [],
  }));
}

/** Coordinator/test hook: swap map provider or simulation constants.
 *  Applies to simulations created afterwards. */
export function configureGameModule(
  ctx: Context,
  opts: { mapProvider?: MapProvider; simConfig?: Partial<SimConfig> },
): void {
  const st = state(ctx);
  if (opts.mapProvider) st.mapProvider = opts.mapProvider;
  if (opts.simConfig) st.simConfig = { ...st.simConfig, ...opts.simConfig };
}

/** Test/coordinator hook: authoritative simulation for a room, if any. */
export function getRoomSimulation(ctx: Context, roomId: number): GameSimulation | undefined {
  return state(ctx).rooms.get(roomId)?.sim;
}

function roomGame(ctx: Context, room: Room): RoomGame {
  const st = state(ctx);
  let rg = st.rooms.get(room.id);
  if (!rg) {
    rg = {
      sim: new GameSimulation(st.mapProvider.getMap(room.mapId), st.simConfig),
      ackedSessions: new Set(),
      firstAckAt: null,
      spawnSent: false,
      resultSent: false,
      stageClearReports: new Set(),
      objectListReports: new Set(),
      prepareSignals: new Set(),
      ack145Sessions: new Set(),
    };
    st.rooms.set(room.id, rg);
  }
  // Keep the roster in sync with room occupants.
  for (const { slot } of room.occupants()) rg.sim.addPlayer(slot);
  return rg;
}

function ensureTimer(ctx: Context): void {
  const st = state(ctx);
  if (st.timer) return;
  st.timer = setInterval(() => tickGameRooms(ctx, Date.now()), 100);
  (st.timer as { unref?: () => void }).unref?.();
}

/** Drive all room simulations to `nowMs` (bomb fuses, traps, ack
 *  timeout, time limit). Called by the module timer; exported so tests
 *  and the coordinator can tick deterministically. */
export function tickGameRooms(ctx: Context, nowMs: number): void {
  const st = state(ctx);
  for (const [roomId, rg] of st.rooms) {
    const room = ctx.rooms.get(roomId);
    if (!room) {
      st.rooms.delete(roomId);
      continue;
    }
    if (
      !rg.spawnSent &&
      rg.firstAckAt !== null &&
      nowMs - rg.firstAckAt >= 10_000 &&
      room.state === "playing"
    ) {
      sendSpawnAndTiming(ctx, room, rg, nowMs); // A-GAME-ACK-TIMEOUT
    }
    const events = rg.sim.tick(nowMs);
    if (events.length > 0) sendEvents(ctx, room, rg, events, nowMs);
  }
}

function senderSlot(session: Session, room: Room | undefined): number {
  if (session.slot !== null) return session.slot;
  return room ? room.slotOf(session.id) : -1;
}

// --- wire fragments ---------------------------------------------------------

function writeSpawn138(w: PacketWriter, slot: number): void {
  // recv138: u8 slot, 3xu32, 7xu8, 2xu16, 3xu8 (A-GAME-SPAWN138 zeros).
  w.u8(slot).u32(0).u32(0).u32(0);
  w.zeros(7).u16(0).u16(0).zeros(3);
}

function writeTiming135(w: PacketWriter, nowMs: number): void {
  const now = nowMs >>> 0;
  w.u32(now).u32(now).u32(0).u32(0).u32(0).u8(0).u32(0).u16(0).u8(0).u8(0).u32(0).u16(0);
}

function sendSpawnAndTiming(ctx: Context, room: Room, rg: RoomGame, nowMs: number): void {
  if (rg.spawnSent) return;
  rg.spawnSent = true;
  rg.sim.start(nowMs);
  for (const { slot } of room.occupants()) {
    broadcastRoom(ctx, room, 138, (w) => writeSpawn138(w, slot));
  }
  for (const { slot } of room.occupants()) {
    const p = rg.sim.addPlayer(slot);
    broadcastRoom(ctx, room, 165, (w) => w.u8(slot).u16(p.x).u16(p.y)); // A-GAME-SPAWN165
  }
  broadcastRoom(ctx, room, 135, (w) => writeTiming135(w, nowMs));
  ensureTimer(ctx);
  log.info("game spawn+timing sent", { room: room.id, players: room.currentPlayers });
}

function sendResult(ctx: Context, room: Room, rg: RoomGame): void {
  if (rg.resultSent) return;
  rg.resultSent = true;
  const winners = rg.sim.winnerSlots;
  broadcastRoom(ctx, room, 167, (w) => {
    w.u32(winners.length > 0 ? 200 : 0).u8(winners.length);
    for (const slot of winners) w.u8(slot);
  });
  const results = rg.sim.results();
  broadcastRoom(ctx, room, 148, (w) => {
    w.u8(results.length);
    for (const r of results) {
      // A-GAME-RESULT148 widths: u16,u16,u8,u8,u16,u16,u32,u8.
      w.u16(r.slot).u16(r.rank).u8(r.kills).u8(r.deaths);
      w.u16(r.score).u16(r.lucci & 0xffff).u32(r.score * 10).u8(r.win ? 1 : 0);
    }
  });
  // A-GAME-RESULT-STATE: back to prepare so the room can start again.
  room.state = "prepare";
  room.startAcks.clear();
  for (const { occupant } of room.occupants()) {
    const s = ctx.sessions.get(occupant.sessionId);
    if (s && s.stage === "game") s.stage = "room";
  }
  log.info("game result sent", { room: room.id, winners, reason: rg.sim.finishReason });
}

/** Translate simulation events into wire packets. */
function sendEvents(
  ctx: Context,
  room: Room,
  rg: RoomGame,
  events: SimEvent[],
  nowMs: number,
): void {
  for (const ev of events) {
    switch (ev.type) {
      case "bombPlaced": {
        const b = ev.bomb;
        broadcastRoom(ctx, room, 181, (w) =>
          w.u8(b.ownerSlot).u8(b.param === 300 ? 1 : 0).u8(b.col).u8(b.row),
        ); // A-GAME-BOMB-SPAWN / A-GAME-BOMB-TYPE
        break;
      }
      case "bombExploded": {
        for (const cell of ev.cells) {
          broadcastRoom(ctx, room, 140, (w) =>
            w.u8(ev.bomb.ownerSlot).u8(cell.col).u8(cell.row).u8(ev.bomb.range).u8(0).u8(ev.bomb.ownerSlot),
          ); // A-GAME-WATER140
        }
        for (const cell of ev.destroyedSoft) {
          broadcastRoom(ctx, room, 154, (w) =>
            w.u8(cell.row).u8(cell.col).u8(((ev.bomb.ownerSlot << 4) | 35) & 0xff),
          );
        }
        for (const drop of ev.drops) {
          broadcastRoom(ctx, room, 180, (w) =>
            w.u8(0).u8(drop.itemType).u8(drop.row).u8(drop.col),
          );
        }
        break;
      }
      case "playerTrapped":
        broadcastRoom(ctx, room, 144, (w) =>
          w.u8((3 << 4) | (ev.slot & 0x0f)).u16(ev.x).u16(ev.y).u8(255),
        ); // A-GAME-TRAP144
        break;
      case "playerDied":
        broadcastRoom(ctx, room, 144, (w) =>
          w.u8((4 << 4) | (ev.slot & 0x0f)).u16(ev.x).u16(ev.y)
            .u8(ev.killerSlot === null ? 255 : ev.killerSlot).u8(0),
        );
        broadcastRoom(ctx, room, 158, (w) => w.u8(ev.slot));
        break;
      case "playerRescued":
        broadcastRoom(ctx, room, 144, (w) =>
          w.u8((6 << 4) | (ev.slot & 0x0f)).u16(ev.x).u16(ev.y),
        );
        break;
      case "playerRespawned":
        broadcastRoom(ctx, room, 156, (w) =>
          w.u8(ev.slot & 0x0f).u8(ev.col).u8(ev.row).u8(0),
        );
        break;
      case "itemPickedUp":
        broadcastRoom(ctx, room, 141, (w) =>
          w.u8(ev.slot).u8(ev.item.itemType).u8(ev.item.amount),
        );
        break;
      case "tileDestroyed":
        broadcastRoom(ctx, room, 154, (w) =>
          w.u8(ev.row).u8(ev.col).u8((((ev.bySlot ?? 0) << 4) | 35) & 0xff),
        );
        break;
      case "gameFinished":
        sendResult(ctx, room, rg);
        break;
    }
  }
  void nowMs;
}

function record(
  rg: RoomGame | null,
  opcode: number,
  slot: number | null,
  nowMs: number,
  fields: number[],
): void {
  if (rg) rg.sim.reportLog.push({ opcode, slot, at: nowMs, fields });
}

function writeNpc115(
  w: PacketWriter,
  npcSlot: number,
  paramA: number,
  paramB: number,
  paramU16: number,
  stateByte: number,
): void {
  // recv115: u8 npc_slot, u8, u8 discarded, u8, u16, u8 state.
  w.u8(npcSlot & 0xff).u8(paramA & 0xff).u8(0).u8(paramB & 0xff).u16(paramU16).u8(stateByte);
}

function syncBlob(tileX: number, tileY: number, arg: number): Uint8Array {
  const blob = new Uint8Array(20);
  const view = new DataView(blob.buffer);
  view.setUint16(0, tileX & 0xffff);
  view.setUint16(2, tileY & 0xffff);
  view.setUint32(4, arg >>> 0);
  return blob;
}

// --- main handler -----------------------------------------------------------

export const handleGame: ModuleHandler = (ctx, session, opcode, reader, _payload) => {
  if (!GAME_OPCODES.includes(opcode)) return false;
  const now = Date.now();
  const room = roomOf(ctx, session);
  const rg = room ? roomGame(ctx, room) : null;
  const sim = rg?.sim ?? null;
  const slot = senderSlot(session, room);
  const r: PacketReader = reader;
  try {
    switch (opcode) {
      case 104: {
        // admin_popup_choice: u16 choice, u32, u8 (types per semantics;
        // names swapped there). A-GAME-ADMIN104
        const choice = r.u16();
        const value32 = r.u32();
        const value8 = r.u8();
        record(rg, opcode, slot, now, [choice, value32, value8]);
        if (room) {
          broadcastRoom(ctx, room, 104, (w) =>
            w.u8(slot < 0 ? 0 : slot).bytes(Uint8Array.from([choice & 0xff, 0, 0])),
          );
        } else {
          session.sendGame(184, (w) => w.u8(0));
        }
        break;
      }
      case 105: {
        // kickoff_command: string, u16 target, u8, string. A-GAME-KICK
        const command = r.string();
        const targetSlot = r.u16();
        const param = r.u8();
        const reason = r.string();
        record(rg, opcode, slot, now, [targetSlot, param]);
        log.info("kickoff command", { session: session.id, command, targetSlot, reason });
        if (room && rg && sim && slot === room.chiefSlot && targetSlot !== slot) {
          const occ = room.slots[targetSlot];
          if (occ) {
            broadcastRoom(ctx, room, 157, (w) => w.u8(targetSlot));
            const events = sim.removePlayer(targetSlot, now);
            const target = ctx.sessions.get(occ.sessionId);
            room.remove(occ.sessionId);
            if (target) {
              target.roomId = null;
              target.slot = null;
              if (target.stage === "room" || target.stage === "game") target.stage = "lobby";
            }
            sendEvents(ctx, room, rg, events, now);
          }
        }
        break;
      }
      case 106: {
        // unknown_empty_signal_106: dead/no-caller in this build.
        record(rg, opcode, slot, now, []);
        break;
      }
      case 107: {
        const player = r.u8();
        const fields = [player, r.u32()];
        for (let i = 0; i < 6; i++) fields.push(r.u8());
        fields.push(r.u16(), r.u8());
        record(rg, opcode, slot, now, fields); // A-GAME-QUEUED
        break;
      }
      case 108: {
        const fields = [r.u8(), r.u16(), r.u8(), r.u8(), r.u8(), r.u8(), r.u16()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 109: {
        // bomb_tile_event: u16 object, u8 tile_x, u8 tile_y, u16 param.
        const objectId = r.u16();
        const tileX = r.u8();
        const tileY = r.u8();
        const param = r.u16();
        if (room && rg && sim && slot >= 0) {
          const events = sim.placeBomb(slot, tileY, tileX, now, { objectId, param });
          if (events.length === 0) {
            log.debug("bomb placement rejected", { room: room.id, slot, tileX, tileY });
          } else {
            ensureTimer(ctx);
            sendEvents(ctx, room, rg, events, now);
          }
        }
        break;
      }
      case 110: {
        const fields = [r.u8(), r.u8(), r.u8(), r.u8(), r.u8(), r.u8()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 111:
      case 112: {
        const fields = [r.u8(), r.u8(), r.u8()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 113: {
        handleBomberSync(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 114: {
        // stageclear_object_list_report: u16,u16,u16 count,count*(u8,u8)
        const paramA = r.u16();
        const paramB = r.u16();
        const count = r.u16();
        const tiles: { row: number; col: number }[] = [];
        for (let i = 0; i < count; i++) tiles.push({ row: r.u8(), col: r.u8() });
        record(rg, opcode, slot, now, [paramA, paramB, count]);
        if (room && rg && sim) {
          rg.objectListReports.add(session.id);
          maybeStageClearFinish(ctx, room, rg, rg.objectListReports, now);
        }
        void tiles;
        break;
      }
      case 115: {
        const npcId = r.u16();
        const param = r.u16();
        if (room && rg && sim) {
          sim.npcs.set(npcId, { id: npcId, param, state: 1, row: 0, col: 0, updatedAt: now });
          broadcastRoom(ctx, room, 115, (w) =>
            writeNpc115(w, npcId, param & 0xff, param >>> 8, param, 1),
          ); // A-GAME-NPC115
        }
        break;
      }
      case 116: {
        const npcObjectId = r.u8();
        const param = r.u16();
        if (room && rg && sim) {
          sim.npcs.set(npcObjectId, {
            id: npcObjectId, param, state: 2, row: 0, col: 0, updatedAt: now,
          });
          broadcastRoom(ctx, room, 115, (w) =>
            writeNpc115(w, npcObjectId, param & 0xff, param >>> 8, param, 2),
          ); // A-GAME-NPC116
        }
        break;
      }
      case 117: {
        handleNpcScript(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 118: {
        handleTileAction(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 119: {
        handleScriptObjectReport(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 120: {
        const fields = [r.u8(), r.u16(), r.u16(), r.u8(), r.u16()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 121: {
        // bomb_trigger_report: u8 packed, u8 tile_row, u8 tile_col.
        const packed = r.u8();
        const row = r.u8();
        const col = r.u8();
        if (room && rg && sim) {
          broadcastRoom(ctx, room, 146, (w) => w.u8(packed).u8(row).u8(col), session.id);
          const bomb = sim.bombAt(row, col);
          if (bomb) sendEvents(ctx, room, rg, sim.explodeBomb(bomb.id, now), now);
        }
        break;
      }
      case 122: {
        const player = r.u8();
        const itemName = r.string();
        record(rg, opcode, slot, now, [player]);
        if (room) {
          broadcastRoom(ctx, room, 21, (w) => w.string(itemName).u8(player)); // A-GAME-ITEM122
        }
        break;
      }
      case 123: {
        const row = r.u8();
        const col = r.u8();
        const packed = r.u8();
        if (room && rg && sim) {
          if (slot >= 0) sim.addPlayer(slot).direction = packed & 0x0f;
          broadcastRoom(ctx, room, 154, (w) => w.u8(row).u8(col).u8(packed), session.id);
        }
        break;
      }
      case 125: {
        // tile_object_destroy_report: row, col, own slot, value.
        const row = r.u8();
        const col = r.u8();
        const own = r.u8();
        const value = r.u8();
        record(rg, opcode, slot, now, [row, col, own, value]);
        if (room && rg && sim) {
          const events = sim.destroyTile(row, col, slot >= 0 ? slot : own);
          if (events.length > 0) sendEvents(ctx, room, rg, events, now);
          else {
            broadcastRoom(ctx, room, 154, (w) =>
              w.u8(row).u8(col).u8(((own << 4) | 35) & 0xff), session.id,
            );
          }
        }
        break;
      }
      case 126: {
        const index = r.u8();
        if (room && rg && sim) {
          const obj = sim.syncObjects.get(index);
          if (obj) obj.visible = false;
          broadcastRoom(ctx, room, 176, (w) => w.u16(index).u8(0), session.id); // A-GAME-126
        }
        break;
      }
      case 127: {
        const player = r.u8();
        if (room && rg && sim && player === slot) {
          sendEvents(ctx, room, rg, sim.rescuePlayer(slot, slot), now);
        }
        break;
      }
      case 128: {
        const player = r.u8();
        const row = r.u8();
        const colPlus1 = r.u8();
        if (room && rg && sim && player === slot) {
          const col = Math.max(0, colPlus1 - 1);
          const events = sim.rescuePlayer(slot, slot);
          const pos = sim.pixelOfTile(row, col);
          events.push(...sim.movePlayer(slot, pos.x, pos.y, sim.addPlayer(slot).direction, now));
          broadcastRoom(ctx, room, 156, (w) => w.u8(slot & 0x0f).u8(col).u8(row).u8(0));
          sendEvents(ctx, room, rg, events.filter((e) => e.type !== "playerRescued"), now);
        }
        break;
      }
      case 129:
      case 130: {
        const readyFlag = r.u8();
        if (room && rg && sim) {
          if (sim.phase === "finished") {
            // A-GAME-REMATCH: fresh simulation for the next match.
            const st = state(ctx);
            st.rooms.delete(room.id);
            const fresh = roomGame(ctx, room);
            handleStartAck(ctx, session, room, fresh, readyFlag, now);
          } else {
            handleStartAck(ctx, session, room, rg, readyFlag, now);
          }
        }
        break;
      }
      case 131: {
        // airplane_tile_batch: u8 count, count*(u8 id,u8,u8)
        const count = r.u8();
        const entries: [number, number, number][] = [];
        for (let i = 0; i < count; i++) entries.push([r.u8(), r.u8(), r.u8()]);
        record(rg, opcode, slot, now, [count]);
        if (room) {
          broadcastRoom(ctx, room, 169, (w) => {
            w.u8(131).u32(now >>> 0).u8(count);
            for (const [id, a, b] of entries) w.u8(id).u8(a).u8(b).u8(0);
          }); // A-GAME-MAPACTION131
        }
        break;
      }
      case 132: {
        // bomb_tile_batch: u8 count,u16,u16,u8,u16,count*(row,col)
        const count = r.u8();
        const header = [r.u16(), r.u16(), r.u8(), r.u16()];
        const tiles: { row: number; col: number }[] = [];
        for (let i = 0; i < count; i++) tiles.push({ row: r.u8(), col: r.u8() });
        record(rg, opcode, slot, now, [count, ...header]);
        if (room && rg && sim && slot >= 0) {
          for (const t of tiles) {
            const events = sim.placeBomb(slot, t.row, t.col, now, { force: true });
            sendEvents(ctx, room, rg, events, now); // A-GAME-132
          }
          ensureTimer(ctx);
        }
        break;
      }
      case 133: {
        const player = r.u8();
        const amountA = r.u32();
        const amountB = r.u32();
        const tileX = r.u8();
        const tileY = r.u8();
        record(rg, opcode, slot, now, [player, amountA, amountB, tileX, tileY]);
        if (room && rg && sim && slot >= 0) {
          const p = sim.addPlayer(slot);
          p.lucci += amountA; // A-GAME-LUCCI133
          const events = sim.pickupItem(slot, tileY, tileX);
          if (events.length > 0) sendEvents(ctx, room, rg, events, now);
          else broadcastRoom(ctx, room, 141, (w) => w.u8(slot).u8(0).u8(0));
        }
        break;
      }
      case 134: {
        const fields = [r.u8(), r.u8(), r.u8(), r.u8(), r.u8(), r.u8(), r.u16()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 135: {
        const stats: number[] = [];
        for (let i = 0; i < 5; i++) stats.push(r.u32() / 10000);
        if (sim && slot >= 0) sim.addPlayer(slot).timingStats = stats;
        session.sendGame(135, (w) => writeTiming135(w, now)); // A-GAME-TIMING135
        break;
      }
      case 136: {
        const objectId = r.u16();
        const blob = r.bytes(20);
        if (room && rg && sim) {
          sim.syncObjects.set(objectId, {
            id: objectId, objectType: 0, subtype: 0, blob,
            tileX: 0, tileY: 0, visible: true, value: 0, updatedAt: now,
          });
          broadcastRoom(ctx, room, 175, (w) =>
            w.u16(objectId).u8(0).u16(0).bytes(blob), session.id,
          ); // A-GAME-SYNC136
        }
        break;
      }
      case 137: {
        const objectId = r.u16();
        const param = r.u32();
        if (room && rg && sim) {
          sim.syncObjects.delete(objectId);
          broadcastRoom(ctx, room, 137, (w) =>
            w.u8(1).u16(objectId).u8(0).u32(param), session.id,
          ); // recv137 batch, mode0 = destroy + conditional u32
        }
        break;
      }
      case 138: {
        const player = r.u8();
        const count = r.u8();
        const tiles: { row: number; col: number }[] = [];
        for (let i = 0; i < count; i++) tiles.push({ row: r.u8(), col: r.u8() });
        record(rg, opcode, slot, now, [player, count]);
        if (room) {
          for (const t of tiles) {
            broadcastRoom(ctx, room, 154, (w) =>
              w.u8(t.row).u8(t.col).u8(((player << 4) | 35) & 0xff), session.id,
            ); // A-GAME-QUEUED138
          }
        }
        break;
      }
      case 139: {
        const player = r.u8();
        const count = r.u8();
        const tiles: { row: number; col: number }[] = [];
        for (let i = 0; i < count; i++) tiles.push({ row: r.u8(), col: r.u8() });
        const tripleCount = r.u8();
        const triples: number[] = [];
        for (let i = 0; i < tripleCount * 3; i++) triples.push(r.u8());
        record(rg, opcode, slot, now, [player, count, tripleCount, ...triples]);
        if (room) {
          broadcastRoom(ctx, room, 178, (w) => {
            w.u8(count);
            for (const t of tiles) w.u8(t.row).u8(t.col).u8(player);
          }); // A-GAME-BULA139
        }
        break;
      }
      case 140: {
        const value = r.u8();
        record(rg, opcode, slot, now, [value]);
        if (room && slot >= 0) {
          broadcastRoom(ctx, room, 179, (w) =>
            w.u8(slot).u8(0).u8(1).u8(0),
          ); // A-GAME-BULA140: slot,tile_count,multiplier,spawn_count
        }
        break;
      }
      case 141: {
        const player = r.u8();
        const row = r.u8();
        const col = r.u8();
        if (room && rg && sim) {
          sim.npcs.set(player, { id: player, param: 0, state: 3, row, col, updatedAt: now });
          broadcastRoom(ctx, room, 154, (w) =>
            w.u8(row).u8(col).u8(((player << 4) | 35) & 0xff), session.id,
          );
        }
        break;
      }
      case 142: {
        const fields = [r.u8(), r.u8(), r.u8(), r.u8()];
        record(rg, opcode, slot, now, fields);
        break;
      }
      case 143: {
        const itemName = r.string();
        const itemIndex = r.u8();
        const flag = r.u8();
        record(rg, opcode, slot, now, [itemIndex, flag]);
        log.debug("gold flag item", { session: session.id, itemName, itemIndex, flag });
        if (room && slot >= 0) {
          broadcastRoom(ctx, room, 141, (w) => w.u8(slot).u8(itemIndex).u8(flag));
        }
        break;
      }
      case 144: {
        const player = r.u8();
        record(rg, opcode, slot, now, [player]);
        if (room && rg && sim) {
          const target = sim.players.get(player);
          if (target) target.peerTimeouts++;
          if (player === slot && target?.phase === "trapped") {
            sendEvents(ctx, room, rg, sim.killPlayer(slot, target.trappedBy, now), now);
          } else if (player === slot && target?.phase === "alive") {
            broadcastRoom(ctx, room, 159, (w) =>
              w.u8(slot).u8(1).u32(now >>> 0),
            ); // A-GAME-TIMEOUT144
          }
        }
        break;
      }
      case 145: {
        const flag = r.u8();
        record(rg, opcode, slot, now, [flag]);
        if (rg) rg.ack145Sessions.add(session.id);
        break;
      }
      case 146: {
        handleTimebomb(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 147: {
        const peerSlot = r.u8();
        const elapsedMs = r.u32();
        const ownSlot = r.u8();
        record(rg, opcode, slot, now, [peerSlot, elapsedMs, ownSlot]);
        if (room && rg && sim) {
          const peer = sim.players.get(peerSlot);
          if (peer) peer.peerTimeouts++;
          broadcastRoom(ctx, room, 125, (w) => w.u8(peerSlot), session.id); // A-GAME-PEER147
        }
        break;
      }
      case 148: {
        handleDesyncNack(ctx, session, room, rg, slot, r, now);
        break;
      }
      case 149: {
        const peerSlot = r.u8();
        if (room && rg && sim) {
          if (slot >= 0) sim.addPlayer(slot).peerRegistered.add(peerSlot);
          broadcastRoom(ctx, room, 125, (w) => w.u8(peerSlot), session.id);
        }
        break;
      }
      case 150: {
        record(rg, opcode, slot, now, []); // A-GAME-150
        if (rg) rg.prepareSignals.add(session.id);
        break;
      }
      case 153: {
        const player = r.u8();
        const valueA = r.u8();
        const valueB = r.u8();
        record(rg, opcode, slot, now, [player, valueA, valueB]);
        if (room && rg && sim) {
          rg.stageClearReports.add(session.id);
          maybeStageClearFinish(ctx, room, rg, rg.stageClearReports, now);
        }
        break;
      }
      default:
        return false;
    }
  } finally {
    // Consume any tail we do not model (unknown subtype payloads) so the
    // reader always ends at remaining=0; truncated reads already logged
    // via reader.truncated by the caller if desired.
    if (r.remaining > 0) r.bytes(r.remaining);
    if (!room) state(ctx).orphanReports.push({ opcode, at: now });
  }
  return true;
};

function maybeStageClearFinish(
  ctx: Context,
  room: Room,
  rg: RoomGame,
  reports: Set<number>,
  now: number,
): void {
  if (rg.sim.phase !== "running") return;
  const occupants = room.occupants();
  if (occupants.length === 0) return;
  if (!occupants.every(({ occupant }) => reports.has(occupant.sessionId))) return;
  const events = rg.sim.finish(rg.sim.aliveSlots(), "stageClear", now);
  sendEvents(ctx, room, rg, events, now); // A-GAME-STAGECLEAR
}

function handleStartAck(
  ctx: Context,
  session: Session,
  room: Room,
  rg: RoomGame,
  readyFlag: number,
  now: number,
): void {
  if (readyFlag === 0) return; // A-GAME-ACK0
  if (rg.firstAckAt === null) rg.firstAckAt = now;
  rg.ackedSessions.add(session.id);
  room.startAcks.add(session.id);
  ensureTimer(ctx);
  const occupants = room.occupants();
  if (occupants.every(({ occupant }) => rg.ackedSessions.has(occupant.sessionId))) {
    sendSpawnAndTiming(ctx, room, rg, now);
  }
}

/** send113 bomber variant report -> authoritative state + recv144
 *  variant-aware transform broadcast to peers (variants.json). */
function handleBomberSync(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const packed = r.u8();
  const variant = packed >>> 4;
  const reportedSlot = packed & 0x0f;
  const x = r.u16();
  const y = r.u16();
  // Parse variant payload exactly (send113 shapes).
  let payload: number[] = [];
  let dropTilesA: number[] = [];
  let dropTilesB: number[] = [];
  let dropTypes: number[] = [];
  let text = "";
  switch (variant) {
    case 0:
    case 15: {
      const countBefore = r.u8();
      const itemId = r.u8();
      const delta = r.i8();
      payload = [countBefore, itemId, delta];
      if (delta > 0) {
        payload.push(r.u32()); // shop_item_id
        if (variant === 15) {
          payload.push(r.u8()); // owner slot or 255
          text = r.string(); // owner text (present iff delta>0 here;
          // variants.json: only if owner text non-empty — a zero-length
          // string is the minimal legal encoding of "empty")
        }
      }
      break;
    }
    case 1:
    case 2:
      payload = [r.u32(), r.u32()];
      break;
    case 3:
    case 14:
      payload = [r.u8(), r.u8()];
      break;
    case 4: {
      const killer = r.u8();
      const dropCount = r.u8();
      payload = [killer, dropCount];
      for (let i = 0; i < dropCount; i++) dropTilesA.push(r.u8());
      for (let i = 0; i < dropCount; i++) dropTilesB.push(r.u8());
      for (let i = 0; i < dropCount; i++) dropTypes.push(r.u8());
      break;
    }
    case 9:
      payload = [r.u8(), r.u8(), r.u8()]; // tile_x, tile_y, packed count/dir
      break;
    case 12:
      payload = [r.u8(), r.u32()]; // target slot, shop_item_id
      break;
    default:
      // 5,6,7,8,10,11,13: header only on the send side (5/8/10/13 are
      // unobserved sends; any tail is drained by the caller).
      payload = [];
      break;
  }
  if (!room || !rg || slot < 0) return;
  const sim = rg.sim;
  const player = sim.addPlayer(slot);
  record(rg, 113, slot, now, [variant, reportedSlot, x, y, ...payload]);
  void text;

  // Position: recv144 variants 7/10/11 do not apply header x/y.
  let events: SimEvent[] = [];
  if (variant !== 7 && variant !== 10 && variant !== 11) {
    events = sim.movePlayer(slot, x, y, player.direction, now);
  }

  // Authoritative variant effects.
  switch (variant) {
    case 0: {
      sim.applyItemDelta(slot, payload[1] ?? 0, payload[2] ?? 0);
      break;
    }
    case 3: {
      player.stateArg = payload[0] ?? 0;
      if (payload[0] === 255 && player.phase === "alive") {
        sim.trapPlayer(slot, null, now); // event suppressed: v3 forwarded below
      }
      break;
    }
    case 4: {
      const killer = payload[0] ?? 255;
      for (let i = 0; i < dropTypes.length; i++) {
        sim.dropItem(dropTilesA[i] ?? 0, dropTilesB[i] ?? 0, dropTypes[i] ?? 0, slot);
      }
      const deathEvents = sim.killPlayer(slot, killer === 255 ? null : killer, now);
      events.push(...deathEvents.filter((e) => e.type === "gameFinished"));
      break;
    }
    case 6: {
      const ySigned = y > 0x7fff ? y - 0x10000 : y;
      if (ySigned >= 0 && player.phase !== "alive") sim.respawnPlayer(slot, x, y);
      break;
    }
    case 9: {
      const tileX = payload[0] ?? 0;
      const tileY = payload[1] ?? 0;
      const packedCountDir = payload[2] ?? 0;
      sim.pushTile(tileY, tileX, packedCountDir >>> 4, packedCountDir & 0x0f);
      break;
    }
    case 14:
      player.stateArg = payload[1] ?? 0;
      break;
    case 15: {
      sim.applyItemDelta(slot, payload[1] ?? 0, payload[2] ?? 0);
      if ((payload[2] ?? 0) > 0 && player.phase === "trapped") {
        sim.rescuePlayer(slot, slot);
      }
      break;
    }
    default:
      break;
  }

  // Forward as recv144 with the variant transform (server strips /
  // converts fields; see variants.json recv144 table). Variant 5 is
  // server-originated (mass respawn): a client report is recorded only.
  if (variant !== 5) {
    broadcastRoom(ctx, room, 144, (w) => {
      w.u8(((variant << 4) | (slot & 0x0f)) & 0xff).u16(x).u16(y);
      switch (variant) {
        case 0:
          w.u8(payload[0] ?? 0).u8(payload[1] ?? 0).u8((payload[2] ?? 0) !== 0 ? 1 : 0);
          break;
        case 3:
          w.u8(payload[0] ?? 0);
          break;
        case 4:
          w.u8(payload[0] ?? 255).u8(payload[1] ?? 0);
          for (const v of dropTilesA) w.u8(v);
          for (const v of dropTilesB) w.u8(v);
          for (const v of dropTypes) w.u8(v);
          break;
        case 9:
          w.u8(payload[0] ?? 0).u8(payload[1] ?? 0).u8(payload[2] ?? 0);
          break;
        case 12:
          w.u8(payload[0] ?? 0).u32(payload[1] ?? 0);
          break;
        case 14:
          w.u8(payload[0] ?? 0).u8(payload[1] ?? 0);
          break;
        case 15: {
          const hasItem = (payload[2] ?? 0) > 0;
          w.u8(hasItem ? 1 : 0);
          if (hasItem) w.u32(payload[3] ?? 0);
          break;
        }
        default:
          break; // 1,2,6,7,8,10,11,13 header only
      }
    }, session.id);
  }
  if (events.length > 0) sendEvents(ctx, room, rg, events, now);
}

/** send117 NPC/script action: u16 object, u16 subtype, subtype payload. */
function handleNpcScript(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const objectId = r.u16();
  const subtype = r.u16();
  let text = "";
  const fields: number[] = [objectId, subtype];
  switch (subtype) {
    case 0:
      text = r.string();
      break;
    case 1:
      fields.push(r.u8());
      break;
    case 2:
      fields.push(r.u32(), r.u16(), r.u16(), r.u16());
      break;
    case 8:
    case 9:
    case 10:
      fields.push(r.u16(), r.u16());
      break;
    default:
      break; // 4-7 signal-only; 3/11+ unobserved (tail drained)
  }
  record(rg, 117, slot, now, fields);
  if (!room || !rg) return;
  const sim = rg.sim;
  if (subtype === 0) {
    broadcastRoom(ctx, room, 21, (w) => w.string(text).u8(slot < 0 ? 0 : slot));
  } else if (subtype === 1) {
    const value = fields[2] ?? 0;
    sim.npcs.set(objectId, { id: objectId, param: value, state: value, row: 0, col: 0, updatedAt: now });
    broadcastRoom(ctx, room, 115, (w) => writeNpc115(w, objectId, value, 0, objectId, value));
  } else if (subtype >= 8 && subtype <= 10) {
    broadcastRoom(ctx, room, 176, (w) => w.u16(objectId).u8((fields[2] ?? 0) & 0xff), session.id);
  }
  // A-GAME-NPC117: other subtypes recorded only (outer recv opcode for
  // NPC script payloads is unproved; do not invent an envelope).
}

/** send118 tile action: u8 player, u8 subtype 1-4, subtype payload. */
function handleTileAction(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const player = r.u8();
  const subtype = r.u8();
  const fields: number[] = [];
  if (subtype === 1) {
    fields.push(r.u8(), r.u8(), r.u8(), r.u8());
  } else if (subtype === 3) {
    fields.push(r.u8(), r.u8(), r.u8(), r.u8(), r.u16(), r.u8(), r.u8());
  } else if (subtype === 2 || subtype === 4) {
    fields.push(r.u8(), r.u8(), r.u8());
  }
  record(rg, 118, slot, now, [player, subtype, ...fields]);
  if (!room || !rg || slot < 0) return;
  // A-GAME-118: tile pair position depends on subtype shape.
  const row = subtype === 3 ? (fields[1] ?? 0) : (fields[0] ?? 0);
  const col = subtype === 3 ? (fields[2] ?? 0) : (fields[1] ?? 0);
  const sim = rg.sim;
  const pickup = sim.pickupItem(slot, row, col);
  if (pickup.length > 0) {
    sendEvents(ctx, room, rg, pickup, now);
    return;
  }
  const destroyed = sim.destroyTile(row, col, slot);
  if (destroyed.length > 0) sendEvents(ctx, room, rg, destroyed, now);
  broadcastRoom(ctx, room, 142, (w) => w.u8(slot).u8(row).u8(col));
  void session;
}

/** send119 script-object report: u16 subtype 0-4, subtype payload. */
function handleScriptObjectReport(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const subtype = r.u16();
  let objectId = 0;
  let tileX = 0;
  let tileY = 0;
  let arg = 0;
  switch (subtype) {
    case 0:
      r.u16(); // const 1
      objectId = r.u32();
      arg = r.u32();
      tileX = r.u16();
      tileY = r.u16();
      break;
    case 1:
      objectId = r.u32();
      arg = r.u16();
      r.u16();
      break;
    case 2:
      objectId = r.u16();
      break;
    case 3:
      arg = r.u16(); // random choice 0/1/2
      objectId = r.u32();
      tileX = r.u16();
      tileY = r.u16();
      break;
    case 4:
      objectId = r.u32();
      tileX = r.u16();
      tileY = r.u16();
      break;
    default:
      break; // unobserved subtype; tail drained by caller
  }
  record(rg, 119, slot, now, [subtype, objectId, tileX, tileY, arg]);
  if (!room || !rg || subtype > 4) return;
  const id16 = objectId & 0xffff;
  const blob = syncBlob(tileX, tileY, arg);
  rg.sim.syncObjects.set(id16, {
    id: id16, objectType: subtype, subtype: 0, blob,
    tileX, tileY, visible: true, value: arg, updatedAt: now,
  });
  broadcastRoom(ctx, room, 175, (w) =>
    w.u16(id16).u8(subtype).u16(0).bytes(blob), session.id,
  ); // A-GAME-SYNC119
}

/** send146 PTimebombClient subtype 1-6 -> recv183 PTimebombServer. */
function handleTimebomb(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const subtype = r.u8();
  let value = 0;
  let text = "";
  if (subtype === 3) value = r.u8();
  else if (subtype === 5) value = r.u32();
  else if (subtype === 6) text = r.string();
  record(rg, 146, slot, now, [subtype, value]);
  const sim = rg?.sim ?? null;
  if (sim) {
    sim.timebomb.updatedAt = now;
    if (subtype === 6) sim.timebomb.lastLog = text;
  }
  const reply = (stateValue: number, extra?: number) => {
    const fill = (w: PacketWriter) => {
      w.u32(stateValue);
      if (extra !== undefined) w.u32(extra);
    };
    if (room) broadcastRoom(ctx, room, 183, fill); // A-GAME-TB-BCAST
    else session.sendGame(183, fill);
  };
  switch (subtype) {
    case 1:
    case 4:
      if (sim) sim.timebomb.phase = "determining";
      reply(1);
      break;
    case 2: {
      const alive = sim ? sim.aliveSlots().filter((s) => s !== slot) : [];
      const target = alive[0] ?? Math.max(0, slot);
      if (sim) {
        sim.timebomb.phase = "rouletteStopping";
        sim.timebomb.targetSlot = target;
      }
      reply(2, target);
      break;
    }
    case 5: {
      const holder = sim?.players.has(value) ? value : Math.max(0, slot);
      if (sim) {
        sim.timebomb.phase = "determined";
        sim.timebomb.holderSlot = holder;
      }
      reply(3, holder);
      break;
    }
    default:
      // 3 = u8 report, no caller (recorded); 6 = error log (recorded);
      // 0/7+ unobserved. No recv183: states outside 1-3 are packet
      // errors on the client.
      log.debug("timebomb report recorded", { session: session.id, subtype, value, text });
      break;
  }
}

/** send148 desync NACK: u8 player, u32 value, u8 subtype 0-7. */
function handleDesyncNack(
  ctx: Context,
  session: Session,
  room: Room | undefined,
  rg: RoomGame | null,
  slot: number,
  r: PacketReader,
  now: number,
): void {
  const player = r.u8();
  const value = r.u32();
  const subtype = r.u8();
  record(rg, 148, slot, now, [player, value, subtype]);
  log.info("desync nack", { session: session.id, player, value, subtype });
  if (!rg) return;
  const sim = rg.sim;
  const target = sim.players.get(player);
  if (target) target.desyncCount++;
  // A-GAME-NACK-RESYNC: targeted resync to the reporter only.
  switch (subtype) {
    case 1:
      session.sendGame(138, (w) => writeSpawn138(w, player === 255 ? Math.max(0, slot) : player));
      break;
    case 2:
      for (const bomb of sim.bombs.values()) {
        session.sendGame(181, (w) =>
          w.u8(bomb.ownerSlot).u8(bomb.param === 300 ? 1 : 0).u8(bomb.col).u8(bomb.row),
        );
      }
      break;
    case 3:
      for (const item of sim.groundItems.values()) {
        session.sendGame(180, (w) => w.u8(0).u8(item.itemType).u8(item.row).u8(item.col));
      }
      break;
    case 4:
      session.sendGame(142, (w) => w.u8(player).u8(0).u8(0));
      break;
    default:
      for (const p of sim.players.values()) {
        session.sendGame(165, (w) => w.u8(p.slot).u16(p.x).u16(p.y));
      }
      session.sendGame(135, (w) => writeTiming135(w, now));
      break;
  }
  void room;
}
