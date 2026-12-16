// Family 06 (misc/system) client->server handlers, Taiwan v22.
// Source: bnb-reverse/docs/families/06-misc-system.md +
// analysis/semantics_06_misc.json (phase-3 caller/handler join) and
// semantics_07_coordinator_gapfill.json for send 74/296/311/323.
// All 16 family-06 send_tcp opcodes are claimed here, including 14
// (time ping, full takeover from core: core read only the first u32)
// and 83 (session resync; core only logged it).
//
// No tutorial/settings opcode exists in this build's main socket
// registry (CGameOptionDlg / tutorial dialogs have no CSendPacket
// site; local UI/registry), and ranking has no C2S request in family
// 06 (recv 57 schedule/time and recv 241 grade/ladder are server
// pushes). Event = send 303, quest = send 44 below.
//
// Unknown-opcode policy (for the coordinator's final fallback):
// log + ignore + count, never reply and never disconnect. A client
// sending an unimplemented/unknown opcode must not be able to wedge
// the session or amplify traffic; the count (moduleState, see
// getUnknownOpcodeStats) is the audit trail for prioritizing future
// handlers. handleSystem itself returns false for non-system opcodes
// without counting, because another module may still claim them;
// the fallback should call recordUnknownOpcode() (or
// handleUnknownOpcode()) once dispatch is exhausted.
import { log } from "../log.ts";
import { TAIWAN_V22 } from "../profile.ts";
import type { PacketReader, PacketWriter } from "../protocol/codec.ts";
import { moduleState, type Context, type ModuleHandler } from "./context.ts";
import type { Session } from "./session.ts";

export const SYSTEM_OPCODES: readonly number[] = [
  7, 8, 14, 40, 44, 74, 83, 284, 296, 303, 311, 320, 323, 332, 333, 338,
];

/** Crash-dump safety caps. Dump bytes are counted and discarded, never
 *  written to disk (client-supplied filename/content are untrusted). */
export const CRASH_CHUNK_MAX_BYTES = 1024 * 1024;
export const CRASH_TOTAL_MAX_BYTES = 32 * 1024 * 1024;

const TEXT_CAP = 512;
const FILENAME_CAP = 255;
const EVENT_LINE_CAP = 32;

interface CrashState {
  rowId: number;
  totalBytes: number;
  chunks: number;
  overflow: boolean;
}

interface SystemState {
  unknownTotal: number;
  unknownByOpcode: Map<number, number>;
  crashBySession: Map<number, CrashState>;
  featureCodeBySession: Map<number, number>;
  stateHashBySession: Map<number, number>;
  targetBySession: Map<number, { target: number; flag: number }>;
}

function ensureTables(ctx: Context): void {
  ctx.db.raw.exec(`
    CREATE TABLE IF NOT EXISTS system_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      session_id INTEGER NOT NULL DEFAULT 0,
      account_id INTEGER,
      character_id INTEGER,
      value INTEGER NOT NULL DEFAULT 0,
      text_a TEXT NOT NULL DEFAULT '',
      text_b TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS quest_state (
      character_id INTEGER NOT NULL DEFAULT 0,
      tab INTEGER NOT NULL DEFAULT 0,
      quest_value INTEGER NOT NULL DEFAULT 0,
      quest_index INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (character_id, tab, quest_index)
    );
    CREATE TABLE IF NOT EXISTS crash_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL DEFAULT 0,
      account_id INTEGER,
      character_id INTEGER,
      filename TEXT NOT NULL DEFAULT '',
      total_bytes INTEGER NOT NULL DEFAULT 0,
      chunks INTEGER NOT NULL DEFAULT 0,
      ended INTEGER NOT NULL DEFAULT 0,
      overflow INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS event_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot INTEGER NOT NULL DEFAULT -1,
      line TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1
    );
  `);
}

function state(ctx: Context): SystemState {
  return moduleState<SystemState>(ctx, "system", () => {
    ensureTables(ctx);
    return {
      unknownTotal: 0,
      unknownByOpcode: new Map(),
      crashBySession: new Map(),
      featureCodeBySession: new Map(),
      stateHashBySession: new Map(),
      targetBySession: new Map(),
    };
  });
}

/** Idempotently create this module's tables (also done lazily on use). */
export function ensureSystemTables(ctx: Context): void {
  state(ctx);
}

function cap(s: string, max = TEXT_CAP): string {
  return s.length > max ? s.slice(0, max) : s;
}

/** Client-supplied crash filename: keep only a printable basename for
 *  the audit log; it is never used as a filesystem path. */
function sanitizeFilename(s: string): string {
  const base = s.split(/[\\/]/).pop() ?? "";
  return cap(base.replace(/[^\x20-\x7e]/g, "?"), FILENAME_CAP);
}

function report(
  ctx: Context,
  session: Session,
  kind: string,
  value: number,
  textA = "",
  textB = "",
): void {
  ctx.db.raw
    .query(
      `INSERT INTO system_reports (kind, session_id, account_id, character_id, value, text_a, text_b)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(kind, session.id, session.accountId, session.characterId, value, cap(textA), cap(textB));
}

// --- unknown-opcode accounting (see policy note at top) -------------------

export function recordUnknownOpcode(
  ctx: Context,
  session: Session,
  opcode: number,
  payloadBytes: number,
): void {
  const st = state(ctx);
  st.unknownTotal++;
  st.unknownByOpcode.set(opcode, (st.unknownByOpcode.get(opcode) ?? 0) + 1);
  log.info("unknown opcode ignored", {
    session: session.id,
    opcode,
    bytes: payloadBytes,
    count: st.unknownByOpcode.get(opcode),
  });
}

/** Final-fallback handler implementing the unknown-opcode policy. */
export function handleUnknownOpcode(
  ctx: Context,
  session: Session,
  opcode: number,
  payload: Uint8Array,
): boolean {
  recordUnknownOpcode(ctx, session, opcode, payload.length);
  return true;
}

export function getUnknownOpcodeStats(ctx: Context): {
  total: number;
  byOpcode: Record<number, number>;
} {
  const st = state(ctx);
  return { total: st.unknownTotal, byOpcode: Object.fromEntries(st.unknownByOpcode) };
}

/** Issue the recv 265 challenge whose verbatim echo arrives as send 320
 *  (proved pairing). For coordinator/anti-cheat use; not sent unsolicited
 *  by this module. */
export function sendChallenge265(session: Session, a: number, text: string, b: number): void {
  session.sendGame(265, (w) => w.u32(a).string(cap(text)).u32(b));
}

// --- per-opcode handlers ---------------------------------------------------

function handleCrashFilename(ctx: Context, session: Session, r: PacketReader): void {
  const filename = sanitizeFilename(r.string());
  const st = state(ctx);
  const row = ctx.db.raw
    .query<{ id: number }, [number, number | null, number | null, string]>(
      `INSERT INTO crash_reports (session_id, account_id, character_id, filename)
       VALUES (?, ?, ?, ?) RETURNING id`,
    )
    .get(session.id, session.accountId, session.characterId, filename);
  st.crashBySession.set(session.id, {
    rowId: row?.id ?? 0,
    totalBytes: 0,
    chunks: 0,
    overflow: false,
  });
  log.info("crash info filename", { session: session.id, filename });
  // A-SYS-CRASH-REQ: pairing is recv 9 (u32 dump offset) -> send 8
  // chunks. Requesting a dump pulls an untrusted multi-MB upload, so it
  // is opt-in via BNB_CRASH_DUMP_REQUEST=1; by default we only record
  // the filename and still safely absorb any unsolicited send 8.
  if (process.env["BNB_CRASH_DUMP_REQUEST"] === "1") {
    session.sendGame(9, (w) => w.u32(0));
  }
}

function handleCrashChunk(ctx: Context, session: Session, r: PacketReader): void {
  const flag = r.u8();
  const count = r.u32();
  const st = state(ctx);
  let crash = st.crashBySession.get(session.id);
  if (!crash) {
    const row = ctx.db.raw
      .query<{ id: number }, [number, number | null, number | null]>(
        `INSERT INTO crash_reports (session_id, account_id, character_id, filename)
         VALUES (?, ?, ?, '') RETURNING id`,
      )
      .get(session.id, session.accountId, session.characterId);
    crash = { rowId: row?.id ?? 0, totalBytes: 0, chunks: 0, overflow: false };
    st.crashBySession.set(session.id, crash);
  }

  if (flag === 1) {
    // Chunk: count raw dump bytes follow. Consume what is actually in
    // the packet and discard it; declared counts beyond the packet or
    // beyond the caps only set the overflow audit flag.
    const present = Math.min(count, r.remaining);
    if (count > r.remaining || count > CRASH_CHUNK_MAX_BYTES) crash.overflow = true;
    r.bytes(present);
    crash.chunks++;
    crash.totalBytes += present;
    if (crash.totalBytes > CRASH_TOTAL_MAX_BYTES) {
      crash.overflow = true;
      crash.totalBytes = CRASH_TOTAL_MAX_BYTES;
    }
  } else if (flag === 0) {
    // End marker: u32 end value (semantics unknown), no bytes follow.
    log.info("crash dump end", {
      session: session.id,
      endValue: count,
      totalBytes: crash.totalBytes,
      chunks: crash.chunks,
      overflow: crash.overflow,
    });
    ctx.db.raw
      .query(
        `UPDATE crash_reports SET total_bytes = ?, chunks = ?, ended = 1, overflow = ?,
           updated_at = datetime('now') WHERE id = ?`,
      )
      .run(crash.totalBytes, crash.chunks, crash.overflow ? 1 : 0, crash.rowId);
    st.crashBySession.delete(session.id);
    return;
  } else {
    crash.overflow = true;
    log.warn("crash dump unknown flag", { session: session.id, flag, count });
    if (r.remaining > 0) r.bytes(r.remaining);
  }
  ctx.db.raw
    .query(
      `UPDATE crash_reports SET total_bytes = ?, chunks = ?, overflow = ?,
         updated_at = datetime('now') WHERE id = ?`,
    )
    .run(crash.totalBytes, crash.chunks, crash.overflow ? 1 : 0, crash.rowId);
}

function handlePing(session: Session, r: PacketReader): void {
  const clientTime = r.u32(); // timeGetTime(), proved
  const stored = r.u32(); // dword_974D8C+24, semantics unknown
  // A-SYS-PING: reply recv 18 (u32,u32). The client computes
  // timeGetTime() - field0 for its latency average (sub_5AA025), so
  // field0 must echo the client's own tick; field1 carries server
  // time in ms (vtable+196(second, first)). Docs pair send 14 with
  // the recv 14 stub (payload ignored), but recv 18 is the only
  // layout that feeds the latency calculation; core already replied
  // 18, this takeover only adds consuming the second u32.
  session.sendGame(18, (w) => w.u32(clientTime).u32(Date.now() >>> 0));
  log.debug("time ping", { session: session.id, clientTime, stored });
}

function handlePermission(session: Session, r: PacketReader): void {
  const request = r.u8(); // constant 0 at the proved site, meaning unknown
  // A-SYS-PERM: recv 50 layout is u32 + u8 as extracted from the
  // CPermissionMan delegate; both zero = empty permission list.
  // (Extractor loop-miss is a known pattern; if a count+entries loop
  // exists, u32=0 still reads as an empty list.)
  session.sendGame(50, (w) => w.u32(0).u8(0));
  log.debug("permission list request", { session: session.id, request });
}

function handleQuest(ctx: Context, session: Session, r: PacketReader): void {
  const tab = r.u8();
  const value = r.u32();
  const index = r.u32();
  ctx.db.raw
    .query(
      `INSERT INTO quest_state (character_id, tab, quest_value, quest_index)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(character_id, tab, quest_index) DO UPDATE SET
         quest_value = excluded.quest_value, updated_at = datetime('now')`,
    )
    .run(session.characterId ?? 0, tab, value, index);
  // A-SYS-QUEST: inferred pairing recv 248 = u8 quest_slot + u32
  // (discarded/quest id) + u32 quest_field + 28-byte quest record.
  // Echo the action index as the slot and the value as the id; the
  // record body is unknown, so zeros (minimal legal update).
  session.sendGame(248, (w) => {
    w.u8(index & 0xff).u32(value).u32(0).zeros(28);
  });
  log.debug("quest action", { session: session.id, tab, value, index });
}

function handleEventInfo(ctx: Context, session: Session, r: PacketReader): void {
  const slot = r.u8();
  const rows = ctx.db.raw
    .query<{ line: string }, [number, number]>(
      `SELECT line FROM event_notices
       WHERE enabled = 1 AND (slot = ? OR slot = -1) ORDER BY id LIMIT ?`,
    )
    .all(slot, EVENT_LINE_CAP);
  // A-SYS-EVENT: send 303 pairing is inferred (recv 120 bonus subtype /
  // recv 27 coupon-gold / recv 31 event list). Only recv 31
  // (u16 count + strings) is a neutral info reply; 120/27 would pop
  // bonus/coupon UI, so they are not sent. Empty table = count 0.
  // Whether a trailing "--- end of events ---" string is read after
  // the counted lines is unresolved; client reads past packet end
  // return empty, so count-only is safe either way.
  session.sendGame(31, (w) => {
    w.u16(rows.length);
    for (const row of rows) w.string(cap(row.line, 256));
  });
  log.debug("event quest info", { session: session.id, slot, lines: rows.length });
}

/** CUserMap record (sub_4A4FBD): string,u8,u8,u32,u16,u32,u32,u32,u32,
 *  u8,u16,u16,u16,u16. Numeric semantics mostly unknown (A-SYS-USERMAP). */
function writeUserRecord(w: PacketWriter, s: Session): void {
  w.string(s.characterName).u8(0).u8(0);
  w.u32(s.characterId ?? 0).u16(s.grade);
  w.u32(0).u32(0).u32(0).u32(0);
  w.u8(0).u16(0).u16(0).u16(0).u16(0);
}

function handleUserMapSync(ctx: Context, session: Session): void {
  const users = [...ctx.sessions.values()]
    .filter((s) => s.characterName !== "" && s.stage !== "connected" && s.stage !== "login")
    .sort((a, b) => a.id - b.id)
    .slice(0, 8);
  // A-SYS-USERMAP: send 311 (empty, once-only in CLobbyStage) reply
  // opcode is inferred as recv 256: per player slot u8 present +
  // user record when present + u32 + u8 trailing. Slot count is
  // unproved; 8 slots are sent and any client-side over-read returns
  // zeros (absent slots), under-read ignores the tail.
  session.sendGame(256, (w) => {
    for (let slot = 0; slot < 8; slot++) {
      const user = users[slot];
      if (user) {
        w.u8(1);
        writeUserRecord(w, user);
      } else {
        w.u8(0);
      }
      w.u32(0).u8(0);
    }
  });
  log.debug("user map sync", { session: session.id, users: users.length });
}

export const handleSystem: ModuleHandler = (ctx, session, opcode, reader, payload) => {
  if (!SYSTEM_OPCODES.includes(opcode)) return false;
  const r = reader;
  if (r.cursor === 0) r.u16(); // tolerate a reader not yet past the opcode
  const st = state(ctx);

  switch (opcode) {
    case 7:
      handleCrashFilename(ctx, session, r);
      break;
    case 8:
      handleCrashChunk(ctx, session, r);
      break;
    case 14:
      handlePing(session, r);
      break;
    case 40:
      handlePermission(session, r);
      break;
    case 44:
      handleQuest(ctx, session, r);
      break;
    case 74: {
      // UserStateReport74 (phase-3) / item_category_toggle_74 (gapfill):
      // u8 id + u8 state 0/1, no proved reply. Recorded opaquely.
      const id = r.u8();
      const value = r.u8();
      report(ctx, session, "user_state_74", value, String(id));
      log.debug("user state 74", { session: session.id, id, value });
      break;
    }
    case 83:
    case 338:
      // Session resync requests (empty payload), sent after recv 75.
      // A-SYS-RESYNC: no reply; answering with recv 75 would retrigger
      // send 9/83/338 in a loop, and the 83-vs-338 division (338 is
      // feature-32 gated) is unknown. Logged for audit.
      report(ctx, session, `session_resync_${opcode}`, 0);
      log.debug("session resync request", { session: session.id, opcode });
      break;
    case 284: {
      // RegistrationUrlLog: u8 type (0x0B at proved sites) + two strings.
      const type = r.u8();
      const a = r.string();
      const b = r.string();
      report(ctx, session, "registration_url_log", type, a, b);
      log.debug("registration url log", { session: session.id, type });
      break;
    }
    case 296:
      // LobbySyncRequest296 (empty, after send 311; adjacent SMS
      // 297-300 context only). A-SYS-LOBBY296: no proved reply, and a
      // bare recv 67 refresh signal risks clearing the room list, so
      // this is log-only. Lobby refresh remains send 13 (core).
      log.debug("lobby sync 296", { session: session.id });
      break;
    case 303:
      handleEventInfo(ctx, session, r);
      break;
    case 311:
      handleUserMapSync(ctx, session);
      break;
    case 320: {
      // Challenge echo of recv 265 (proved verbatim fields). Recorded
      // for anti-cheat audit; no reply.
      const a = r.u32();
      const text = r.string();
      const b = r.u32();
      report(ctx, session, "challenge_echo_320", a, text, String(b));
      log.debug("challenge echo", { session: session.id, a, b });
      break;
    }
    case 323: {
      const target = r.i8(); // user index, -1 = open select dialog
      const flag = r.u8(); // global dword_929C70+2, semantics unknown
      st.targetBySession.set(session.id, { target, flag });
      report(ctx, session, "user_target_323", target, String(flag));
      log.debug("user target select", { session: session.id, target, flag });
      break;
    }
    case 332: {
      const code = r.u32();
      st.featureCodeBySession.set(session.id, code);
      report(ctx, session, "feature_flag_332", code);
      // Taiwan v22 reports 22 (sub_4B8B1B feature-code table:
      // 163/1/36/22/13/4/0). A-SYS-FEATURE: mismatch is logged, not
      // punished; no proved server response exists.
      if (code !== TAIWAN_V22.clientVersion) {
        log.warn("feature flag mismatch (expected taiwan v22)", {
          session: session.id,
          code,
          expected: TAIWAN_V22.clientVersion,
        });
      }
      break;
    }
    case 333: {
      const hash = r.u32();
      st.stateHashBySession.set(session.id, hash);
      report(ctx, session, "state_hash_333", hash);
      log.debug("state hash", { session: session.id, hash });
      break;
    }
    default:
      return false;
  }

  if (r.truncated || r.remaining > 0) {
    log.warn("system packet layout mismatch", {
      session: session.id,
      opcode,
      bytes: payload.length,
      remaining: r.remaining,
      truncated: r.truncated,
    });
  }
  return true;
};
