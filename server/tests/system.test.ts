// Family-06 system handlers + coverage accounting. Each C2S layout is
// consumed exactly (remaining=0, not truncated) and each S2C reply is
// parsed back to remaining=0 under the documented layout/assumptions.
import { describe, expect, test } from "bun:test";
import { loadConfig } from "../src/config.ts";
import { Db } from "../src/db/database.ts";
import { RoomManager } from "../src/game/rooms.ts";
import { PacketReader, PacketWriter } from "../src/protocol/codec.ts";
import { computeCoverage, REGISTRY_SUMMARY } from "../src/server/coverage.ts";
import { readerFor, type Context } from "../src/server/context.ts";
import {
  CRASH_CHUNK_MAX_BYTES,
  SYSTEM_OPCODES,
  getUnknownOpcodeStats,
  handleSystem,
  handleUnknownOpcode,
} from "../src/server/handlers-system.ts";
import type { Session } from "../src/server/session.ts";

interface Sent {
  opcode: number;
  bytes: Uint8Array;
}

function fakeSession(id: number, name = ""): { session: Session; sent: Sent[] } {
  const sent: Sent[] = [];
  const session = {
    id,
    stage: name ? "lobby" : "connected",
    accountId: 1,
    characterId: 10 + id,
    characterName: name,
    grade: 12,
    roomId: null,
    slot: null,
    sendGame(opcode: number, fill?: (w: PacketWriter) => void) {
      const w = new PacketWriter(3);
      fill?.(w);
      sent.push({ opcode, bytes: w.build() });
    },
  } as unknown as Session;
  return { session, sent };
}

function makeCtx(sessions: Session[] = []): Context {
  return {
    config: loadConfig({ dbPath: ":memory:" }),
    db: new Db(":memory:"),
    rooms: new RoomManager(),
    sessions: new Map(sessions.map((s) => [s.id, s])),
    channelTypeByAccount: new Map(),
    extra: new Map(),
  };
}

async function dispatch(
  ctx: Context,
  session: Session,
  opcode: number,
  fill?: (w: PacketWriter) => void,
): Promise<void> {
  const w = new PacketWriter(2);
  w.u16(opcode);
  fill?.(w);
  const payload = w.build();
  const reader = readerFor(payload);
  expect(await handleSystem(ctx, session, opcode, reader, payload)).toBe(true);
  expect(reader.truncated).toBe(false);
  expect(reader.remaining).toBe(0);
}

function replyReader(sent: Sent[], opcode: number): PacketReader {
  const pkt = sent.find((s) => s.opcode === opcode);
  expect(pkt).toBeDefined();
  return new PacketReader(pkt!.bytes, 3);
}

describe("system handlers", () => {
  test("claims all 16 family-06 send opcodes", () => {
    expect([...SYSTEM_OPCODES]).toEqual([7, 8, 14, 40, 44, 74, 83, 284, 296, 303, 311, 320, 323, 332, 333, 338]);
  });

  test("7 crash filename sanitized, no dump request by default; 8 chunk/end discarded", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(1);
    await dispatch(ctx, session, 7, (w) => w.string("C:\\evil\\..\\CA_Crash_info.nfo"));
    expect(sent.length).toBe(0);
    await dispatch(ctx, session, 8, (w) => w.u8(1).u32(4).bytes(new Uint8Array([1, 2, 3, 4])));
    await dispatch(ctx, session, 8, (w) => w.u8(0).u32(123));
    const row = ctx.db.raw
      .query<{ filename: string; total_bytes: number; chunks: number; ended: number; overflow: number }, []>(
        "SELECT filename, total_bytes, chunks, ended, overflow FROM crash_reports",
      )
      .get();
    expect(row).toEqual({ filename: "CA_Crash_info.nfo", total_bytes: 4, chunks: 1, ended: 1, overflow: 0 });
  });

  test("7 requests dump offset 0 only when BNB_CRASH_DUMP_REQUEST=1", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(2);
    process.env["BNB_CRASH_DUMP_REQUEST"] = "1";
    try {
      await dispatch(ctx, session, 7, (w) => w.string("CA_Crash_info.log"));
    } finally {
      delete process.env["BNB_CRASH_DUMP_REQUEST"];
    }
    const r = replyReader(sent, 9);
    expect(r.u32()).toBe(0);
    expect(r.remaining).toBe(0);
  });

  test("8 oversized chunk and declared-count overflow are capped and flagged", async () => {
    const ctx = makeCtx();
    const { session } = fakeSession(3);
    const big = new Uint8Array(CRASH_CHUNK_MAX_BYTES + 1);
    await dispatch(ctx, session, 8, (w) => w.u8(1).u32(big.length).bytes(big));
    // Declared count far beyond the packet: consume what exists only.
    const w = new PacketWriter(2);
    w.u16(8).u8(1).u32(0x7fffffff).bytes(new Uint8Array([9, 9]));
    const payload = w.build();
    const reader = readerFor(payload);
    expect(await handleSystem(ctx, session, 8, reader, payload)).toBe(true);
    expect(reader.remaining).toBe(0);
    await dispatch(ctx, session, 8, (w2) => w2.u8(0).u32(0));
    const row = ctx.db.raw
      .query<{ total_bytes: number; chunks: number; overflow: number }, []>(
        "SELECT total_bytes, chunks, overflow FROM crash_reports",
      )
      .get();
    expect(row!.overflow).toBe(1);
    expect(row!.chunks).toBe(2);
    expect(row!.total_bytes).toBe(CRASH_CHUNK_MAX_BYTES + 3);
  });

  test("14 ping consumes both u32 and replies recv 18 echo + server ms", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(4);
    await dispatch(ctx, session, 14, (w) => w.u32(0x11223344).u32(55));
    const r = replyReader(sent, 18);
    expect(r.u32()).toBe(0x11223344);
    expect(r.u32()).toBeGreaterThan(0);
    expect(r.remaining).toBe(0);
  });

  test("40 permission replies recv 50 u32+u8 zeros", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(5);
    await dispatch(ctx, session, 40, (w) => w.u8(0));
    const r = replyReader(sent, 50);
    expect(r.u32()).toBe(0);
    expect(r.u8()).toBe(0);
    expect(r.remaining).toBe(0);
  });

  test("44 quest action persists and replies recv 248 layout", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(6);
    await dispatch(ctx, session, 44, (w) => w.u8(2).u32(777).u32(3));
    const r = replyReader(sent, 248);
    expect(r.u8()).toBe(3);
    expect(r.u32()).toBe(777);
    expect(r.u32()).toBe(0);
    expect(r.bytes(28)).toEqual(new Uint8Array(28));
    expect(r.remaining).toBe(0);
    const row = ctx.db.raw
      .query<{ quest_value: number }, []>("SELECT quest_value FROM quest_state")
      .get();
    expect(row!.quest_value).toBe(777);
  });

  test("74/83/284/296/320/323/333 reports consumed, no reply", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(7);
    await dispatch(ctx, session, 74, (w) => w.u8(5).u8(1));
    await dispatch(ctx, session, 83);
    await dispatch(ctx, session, 284, (w) => w.u8(0x0b).string("a").string("b"));
    await dispatch(ctx, session, 296);
    await dispatch(ctx, session, 320, (w) => w.u32(1).string("challenge").u32(2));
    await dispatch(ctx, session, 323, (w) => w.i8(-1).u8(9));
    await dispatch(ctx, session, 333, (w) => w.u32(0xdeadbeef));
    await dispatch(ctx, session, 338);
    expect(sent.length).toBe(0);
    const kinds = ctx.db.raw
      .query<{ kind: string }, []>("SELECT kind FROM system_reports ORDER BY id")
      .all()
      .map((r) => r.kind);
    expect(kinds).toEqual([
      "user_state_74",
      "session_resync_83",
      "registration_url_log",
      "challenge_echo_320",
      "user_target_323",
      "state_hash_333",
      "session_resync_338",
    ]);
  });

  test("303 event info replies recv 31 from event_notices (empty = count 0)", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(8);
    await dispatch(ctx, session, 303, (w) => w.u8(0));
    let r = replyReader(sent, 31);
    expect(r.u16()).toBe(0);
    expect(r.remaining).toBe(0);

    ctx.db.raw.query("INSERT INTO event_notices (slot, line) VALUES (-1, 'hello'), (1, 'slot1')").run();
    sent.length = 0;
    await dispatch(ctx, session, 303, (w) => w.u8(1));
    r = replyReader(sent, 31);
    expect(r.u16()).toBe(2);
    expect(r.string()).toBe("hello");
    expect(r.string()).toBe("slot1");
    expect(r.remaining).toBe(0);
  });

  test("311 user map sync replies recv 256 eight slots", async () => {
    const a = fakeSession(9, "TestOne");
    const b = fakeSession(10, "TestTwo");
    const ctx = makeCtx([a.session, b.session]);
    await dispatch(ctx, a.session, 311);
    const r = replyReader(a.sent, 256);
    for (let slot = 0; slot < 8; slot++) {
      const present = r.u8();
      if (slot < 2) {
        expect(present).toBe(1);
        expect(r.string()).toBe(slot === 0 ? "TestOne" : "TestTwo");
        r.u8(); r.u8(); r.u32();
        expect(r.u16()).toBe(12);
        r.u32(); r.u32(); r.u32(); r.u32();
        r.u8(); r.u16(); r.u16(); r.u16(); r.u16();
      } else {
        expect(present).toBe(0);
      }
      expect(r.u32()).toBe(0);
      expect(r.u8()).toBe(0);
    }
    expect(r.remaining).toBe(0);
    expect(r.truncated).toBe(false);
  });

  test("332 feature flag: taiwan 22 accepted, mismatch logged not fatal", async () => {
    const ctx = makeCtx();
    const { session, sent } = fakeSession(11);
    await dispatch(ctx, session, 332, (w) => w.u32(22));
    await dispatch(ctx, session, 332, (w) => w.u32(163));
    expect(sent.length).toBe(0);
    const rows = ctx.db.raw
      .query<{ value: number }, []>("SELECT value FROM system_reports WHERE kind = 'feature_flag_332' ORDER BY id")
      .all();
    expect(rows.map((r) => r.value)).toEqual([22, 163]);
  });

  test("unknown opcode: handleSystem falls through, fallback logs+counts", async () => {
    const ctx = makeCtx();
    const { session } = fakeSession(12);
    const payload = new PacketWriter(2).u16(999).build();
    expect(await handleSystem(ctx, session, 999, readerFor(payload), payload)).toBe(false);
    expect(getUnknownOpcodeStats(ctx).total).toBe(0);
    expect(handleUnknownOpcode(ctx, session, 999, payload)).toBe(true);
    expect(handleUnknownOpcode(ctx, session, 999, payload)).toBe(true);
    expect(handleUnknownOpcode(ctx, session, 555, payload)).toBe(true);
    expect(getUnknownOpcodeStats(ctx)).toEqual({ total: 3, byOpcode: { 999: 2, 555: 1 } });
  });
});

describe("coverage", () => {
  test("registry summary constants", () => {
    expect(REGISTRY_SUMMARY.totalRows).toBe(434);
    expect(REGISTRY_SUMMARY.byDirection).toEqual({ c2s: 184, s2c: 245, udp: 5 });
    const famTotal = Object.values(REGISTRY_SUMMARY.byFamily).reduce((a, b) => a + b, 0);
    expect(famTotal).toBe(434);
    const empty = computeCoverage({});
    expect(empty.total.totalRows).toBe(434);
    expect(empty.total.implementedRows).toBe(0);
    expect(empty.byDirection.c2s.totalRows).toBe(184);
    expect(empty.byDirection.s2c.totalRows).toBe(245);
    expect(empty.byDirection.udp.totalRows).toBe(5);
    expect(empty.byDirection.c2s.totalOpcodes).toBe(181); // 184 rows, 3 duplicates
  });

  test("system opcodes cover all family-06 C2S rows", () => {
    const cov = computeCoverage({ c2s: SYSTEM_OPCODES });
    expect(cov.byFamily["06-misc"]!.byDirection.c2s!.implementedRows).toBe(16);
    expect(cov.byFamily["06-misc"]!.byDirection.c2s!.missingOpcodes).toEqual([]);
    expect(cov.byDirection.c2s.implementedRows).toBe(16);
    expect(cov.byDirection.c2s.percent).toBe(8.7);
    expect(cov.total.implementedRows).toBe(16);
  });

  test("duplicate rows, unknown opcodes, aliases, full coverage", () => {
    const dup = computeCoverage({ send_tcp: [6, 6, 9999] });
    expect(dup.byDirection.c2s.implementedRows).toBe(2); // send 6 has two rows
    expect(dup.byDirection.c2s.implementedOpcodes).toBe(1);
    expect(dup.byDirection.c2s.unknownOpcodes).toEqual([9999]);

    const all = computeCoverage({
      c2s: Array.from({ length: 400 }, (_, i) => i),
      s2c: Array.from({ length: 400 }, (_, i) => i),
      udp: [0, 1, 2, 3, 4],
    });
    expect(all.total.implementedRows).toBe(434);
    expect(all.total.ratio).toBe(1);
    expect(all.total.percent).toBe(100);
    for (const fam of Object.values(all.byFamily)) expect(fam.ratio).toBe(1);
  });
});
