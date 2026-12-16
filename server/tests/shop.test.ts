// Shop family 04: DB transaction atomicity, buy/gift/market flows,
// handler layouts consume exactly (remaining=0), three-table blobs parse
// with a SmartStream reader mirroring structures.json field order.
import { describe, expect, test } from "bun:test";
import { Db } from "../src/db/database.ts";
import {
  adler32Variant, buildFxstockBlob, buildPackagemapBlob,
  buildStringtableBlob, buyItem, ensureShopSchema, inventoryOf, lucciOf,
  marketBankOf,
} from "../src/db/shop-db.ts";
import { PacketReader, PacketWriter } from "../src/protocol/codec.ts";
import { readerFor, type Context } from "../src/server/context.ts";
import { SHOP_OPCODES, handleShop } from "../src/server/handlers-shop.ts";
import type { Session } from "../src/server/session.ts";

interface Sent { opcode: number; reader: PacketReader }
function fakeSession(id: number, characterId: number, name: string) {
  const sent: Sent[] = [];
  const session = {
    id, characterId, characterName: name, stage: "lobby", roomId: null,
    sendGame(opcode: number, fill?: (w: PacketWriter) => void) {
      const w = new PacketWriter(3);
      fill?.(w);
      sent.push({ opcode, reader: new PacketReader(w.build(), 3) });
    },
  } as unknown as Session;
  return { session, sent };
}

async function setup() {
  const db = new Db(":memory:");
  const a1 = await db.createAccount("alice", "pw");
  const a2 = await db.createAccount("bob", "pw");
  const c1 = db.createCharacter(a1.id, "Alice");
  const c2 = db.createCharacter(a2.id, "Bob");
  ensureShopSchema(db); // seeds catalog + starter lucci 10000
  const s1 = fakeSession(1, c1.id, "Alice");
  const s2 = fakeSession(2, c2.id, "Bob");
  const ctx = {
    db, sessions: new Map([[1, s1.session], [2, s2.session]]),
    extra: new Map(), channelTypeByAccount: new Map(),
  } as unknown as Context;
  return { db, c1, c2, s1, s2, ctx };
}

/** Build a c2s payload and run the handler; assert exact consumption. */
function call(ctx: Context, session: Session, opcode: number,
  fill?: (w: PacketWriter) => void): void {
  const w = new PacketWriter(2).u16(opcode);
  fill?.(w);
  const payload = w.build();
  const reader = readerFor(payload);
  expect(handleShop(ctx, session, opcode, reader, payload)).toBe(true);
  expect(reader.remaining).toBe(0);
  expect(reader.truncated).toBe(false);
}

// Minimal SmartStream reader: [0x18][u32 LE body_len][flag][raw LE fields]
class SSReader {
  private pos = 6;
  constructor(private data: Uint8Array) {
    expect(data[0]).toBe(0x18);
    const bodyLen = data[1]! | (data[2]! << 8) | (data[3]! << 16) | (data[4]! << 24);
    expect(bodyLen).toBe(data.length - 5);
    expect(data[5]).toBe(0);
  }
  u8() { return this.data[this.pos++]!; }
  u16() { const v = this.data[this.pos]! | (this.data[this.pos + 1]! << 8); this.pos += 2; return v; }
  u32() {
    const v = (this.data[this.pos]! | (this.data[this.pos + 1]! << 8) |
      (this.data[this.pos + 2]! << 16) | (this.data[this.pos + 3]! << 24)) >>> 0;
    this.pos += 4; return v;
  }
  string() {
    const len = this.u32();
    const s = new TextDecoder().decode(this.data.slice(this.pos, this.pos + len));
    this.pos += len; return s;
  }
  get remaining() { return this.data.length - this.pos; }
}

describe("three tables", () => {
  test("fxstock blob parses as u16 count + 21-field ShopItems", async () => {
    const { db } = await setup();
    const blob = buildFxstockBlob(db);
    const r = new SSReader(blob);
    const count = r.u16();
    expect(count).toBe(12);
    for (let i = 0; i < count; i++) {
      const id = r.u32(); expect(id).toBeGreaterThan(0);
      r.u8(); r.string(); r.u16(); r.u16(); r.u32(); r.u32(); r.string();
      r.u32(); r.u32(); r.u16(); r.u8(); r.u16(); r.u16(); r.u16();
      r.u32(); r.u8(); r.u8(); r.u32(); r.u16(); r.u32();
    }
    expect(r.remaining).toBe(0);
    expect(adler32Variant(blob)).not.toBe(0);
  });
  test("stringtable and packagemap blobs parse", async () => {
    const { db } = await setup();
    const sr = new SSReader(buildStringtableBlob(db));
    const sc = sr.u16(); expect(sc).toBe(12);
    for (let i = 0; i < sc; i++) { sr.u32(); expect(sr.string().length).toBeGreaterThan(0); }
    expect(sr.remaining).toBe(0);
    const pr = new SSReader(buildPackagemapBlob(db));
    const pc = pr.u16(); expect(pc).toBe(2);
    for (let i = 0; i < pc; i++) { pr.u32(); pr.u32(); pr.u32(); pr.u32(); }
    expect(pr.remaining).toBe(0);
  });
  test("ensureShopSchema is idempotent", async () => {
    const { db } = await setup();
    ensureShopSchema(db); ensureShopSchema(db);
    expect(buildFxstockBlob(db).length).toBeGreaterThan(0);
    const n = db.raw.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM shop_items").get();
    expect(n?.n).toBe(12);
  });
});

describe("transactions", () => {
  test("insufficient balance: no debit, no inventory, no order", async () => {
    const { db, c1 } = await setup();
    db.raw.query("UPDATE characters SET lucci=100 WHERE id=?").run(c1.id);
    const res = buyItem(db, c1.id, 10001); // 1000 lucci
    expect(res).toEqual({ ok: false, code: 5 });
    expect(lucciOf(db, c1.id)).toBe(100);
    expect(inventoryOf(db, c1.id)).toHaveLength(0);
    const orders = db.raw.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM orders").get();
    expect(orders?.n).toBe(0);
  });
  test("buy debits, grants inventory, writes ledger", async () => {
    const { db, c1 } = await setup();
    const before = lucciOf(db, c1.id);
    const res = buyItem(db, c1.id, 10001);
    expect(res.ok).toBe(true);
    expect(lucciOf(db, c1.id)).toBe(before - 1000);
    const inv = inventoryOf(db, c1.id);
    expect(inv).toHaveLength(1);
    expect(inv[0]?.userItemId).toBe(20001);
    expect(inv[0]?.expiresAtMs).not.toBeNull();
  });
});

describe("handler flows", () => {
  test("buy via 270 -> recv199 code0 + OLE date; balance via 269", async () => {
    const { ctx, s1, db, c1 } = await setup();
    call(ctx, s1.session, 270, (w) => w.u32(10011).u32(0));
    const reply = s1.sent.at(-1)!;
    expect(reply.opcode).toBe(199);
    expect(reply.reader.u8()).toBe(0);
    expect(reply.reader.bytes(8)).toHaveLength(8);
    expect(inventoryOf(db, c1.id)).toHaveLength(1);
    call(ctx, s1.session, 269, (w) => w.u8(1));
    const bal = s1.sent.at(-1)!;
    expect(bal.opcode).toBe(198);
    expect(bal.reader.u32()).toBe(lucciOf(db, c1.id));
    expect(bal.reader.u8()).toBe(1);
  });
  test("gift phase0 confirms without charge, phase1 charges + grants", async () => {
    const { ctx, s1, s2, db, c1, c2 } = await setup();
    const before = lucciOf(db, c1.id);
    const fill = (phase: number) => (w: PacketWriter) =>
      w.u32(10002).string("Bob").string("hi").string("").u8(phase);
    call(ctx, s1.session, 279, fill(0));
    const confirm = s1.sent.at(-1)!;
    expect(confirm.opcode).toBe(199);
    expect(confirm.reader.u8()).toBe(4);
    expect(confirm.reader.u32()).toBe(10002);
    expect(lucciOf(db, c1.id)).toBe(before);
    call(ctx, s1.session, 279, fill(1));
    expect(s1.sent.at(-1)!.reader.u8()).toBe(0);
    expect(lucciOf(db, c1.id)).toBe(before - 500);
    expect(inventoryOf(db, c2.id)).toHaveLength(1);
    expect(s2.sent.some((s) => s.opcode === 238)).toBe(true);
  });
  test("coupon single-use", async () => {
    const { ctx, s1, db, c1 } = await setup();
    call(ctx, s1.session, 280, (w) => w.string("bnbtest1").string(""));
    const ok = s1.sent.at(-1)!;
    expect(ok.opcode).toBe(204);
    expect(ok.reader.u8()).toBe(1);
    expect(inventoryOf(db, c1.id)).toHaveLength(1);
    call(ctx, s1.session, 280, (w) => w.string("BNBTEST1").string(""));
    expect(s1.sent.at(-1)!.reader.u8()).toBe(2); // used
    call(ctx, s1.session, 280, (w) => w.string("NOPE").string(""));
    expect(s1.sent.at(-1)!.reader.u8()).toBe(4); // wrong serial
  });
  test("market register -> buy transfers item and credits seller bank", async () => {
    const { ctx, s1, s2, db, c1, c2 } = await setup();
    call(ctx, s1.session, 270, (w) => w.u32(10011).u32(0)); // Alice buys balloon
    call(ctx, s1.session, 326, (w) => w.u32(20011).u32(900));
    const reg = s1.sent.at(-1)!;
    expect(reg.opcode).toBe(273);
    expect(reg.reader.i16()).toBe(0);
    const listing = db.raw.query<{ id: number }, []>(
      "SELECT id FROM market_listings WHERE status='selling'").get()!;
    call(ctx, s2.session, 328, (w) => w.string("Balloon").u16(0).u8(0));
    const search = s2.sent.at(-1)!;
    expect(search.opcode).toBe(275);
    expect(search.reader.u16()).toBe(1);
    const bobBefore = lucciOf(db, c2.id);
    call(ctx, s2.session, 330, (w) => w.u32(listing.id));
    const bought = s2.sent.at(-1)!;
    expect(bought.opcode).toBe(277);
    expect(bought.reader.i16()).toBe(0);
    expect(inventoryOf(db, c1.id)).toHaveLength(0);
    expect(inventoryOf(db, c2.id)).toHaveLength(1);
    expect(lucciOf(db, c2.id)).toBe(bobBefore - 900);
    expect(marketBankOf(db, c1.id)).toBe(900);
    expect(s1.sent.some((s) => s.opcode === 279)).toBe(true); // sold notice
    // second buy of sold listing -> -45
    call(ctx, s2.session, 330, (w) => w.u32(listing.id));
    expect(s2.sent.at(-1)!.reader.i16()).toBe(-45);
  });
  test("market insufficient lucci -> -43 and item stays listed", async () => {
    const { ctx, s1, s2, db, c2 } = await setup();
    call(ctx, s1.session, 270, (w) => w.u32(10011).u32(0));
    call(ctx, s1.session, 326, (w) => w.u32(20011).u32(900));
    const listing = db.raw.query<{ id: number }, []>(
      "SELECT id FROM market_listings WHERE status='selling'").get()!;
    db.raw.query("UPDATE characters SET lucci=10 WHERE id=?").run(c2.id);
    call(ctx, s2.session, 330, (w) => w.u32(listing.id));
    expect(s2.sent.at(-1)!.reader.i16()).toBe(-43);
    const still = db.raw.query<{ status: string }, [number]>(
      "SELECT status FROM market_listings WHERE id=?").get(listing.id);
    expect(still?.status).toBe("selling");
    expect(lucciOf(db, c2.id)).toBe(10);
  });
  test("equip 273 + refresh 295 layouts", async () => {
    const { ctx, s1, db, c1 } = await setup();
    call(ctx, s1.session, 270, (w) => w.u32(10001).u32(0));
    call(ctx, s1.session, 273, (w) => w.u8(0).u8(0).u16(1).u8(3).u32(20001));
    expect(inventoryOf(db, c1.id)[0]?.equipSlot).toBe(3);
    expect(s1.sent.map((s) => s.opcode)).toContain(194);
    call(ctx, s1.session, 295, (w) => w.u8(0));
    expect(s1.sent.at(-1)!.opcode).toBe(220);
  });
});

describe("all shop opcodes consume exactly", () => {
  test("remaining=0 for every opcode layout", async () => {
    const { ctx, s1 } = await setup();
    const layouts: Record<number, (w: PacketWriter) => void> = {
      65: (w) => w.u8(0).string("a").string("b").u8(0).string("c").u8(1).string("d").u16(0).string("e").u8(0),
      66: (w) => w.string("Bob").u8(0),
      68: (w) => w.string("Bob"),
      69: (w) => w.u32(42),
      71: (w) => w.u8(0),
      73: (w) => w.u8(0).u8(0),
      82: (w) => w.u16(1).u32(2),
      100: (w) => w.u8(1),
      101: (w) => w.string("hello"),
      103: (w) => w.u8(0).u8(1),
      261: () => {},
      269: (w) => w.u8(0),
      270: (w) => w.u32(10006).u32(0).string("MyTitle"), // cat36 tail
      271: (w) => w.u32(99999).u32(0),
      273: (w) => w.u8(1).u8(0).u16(0).u8(1).u8(0),
      274: (w) => w.u8(0).u8(0).u32(10002).string("deco"),
      275: (w) => w.u8(0).u8(0),
      276: () => {}, 277: () => {}, 278: () => {},
      279: (w) => w.u32(10002).string("Bob").string("m").string("").u8(0),
      280: (w) => w.string("BNBTEST2").string(""),
      281: () => {},
      283: (w) => w.u32(99999).u32(0),
      285: () => {},
      286: (w) => w.u32(99999),
      288: (w) => w.u32(0).u32(1).u32(10001).u32(0).u32(0),
      289: (w) => w.string("Bob"),
      290: (w) => w.string("Bob"),
      292: (w) => w.u8(0).string("title-deco"),
      293: (w) => w.string("Bob"),
      295: (w) => w.u8(0),
      307: (w) => w.u32(0),
      308: () => {},
      309: (w) => w.string("pass").u32(10009).u32(0),
      310: (w) => w.u8(0),
      312: (w) => w.u8(0).u32(0).u32(0).u32(0).u32(5),
      313: () => {},
      314: (w) => w.u8(0),
      315: (w) => w.u32(99999).u8(0),
      316: (w) => w.u8(0),
      317: (w) => w.u8(0),
      318: () => {},
      321: (w) => w.u8(0).u8(0),
      324: (w) => w.u8(0),
      325: (w) => w.u8(0).u8(0).u16(0).u8(0),
      326: (w) => w.u32(99999).u32(100),
      327: (w) => w.u32(99999),
      328: (w) => w.string("Hat").u16(0).u8(0),
      329: (w) => w.u8(0).u32(100),
      330: (w) => w.u32(99999),
    };
    expect(Object.keys(layouts).map(Number).sort((a, b) => a - b))
      .toEqual([...SHOP_OPCODES].sort((a, b) => a - b));
    for (const op of SHOP_OPCODES) call(ctx, s1.session, op, layouts[op]);
  });
});
