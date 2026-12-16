// Family 04 shop/avatar/inventory handlers (台版 v22 profile).
// Layouts: docs/families/04-shop-avatar-inventory.md + structures.json
// corrections (inventory key = user_item_id, ShopItem 21 fields, avatar
// countA/countB = equipped/other UserItem ids). Taiwan features on:
// 1 (gift password string + recv199 code4 string); off: 4 (recv198 tail),
// 8 (recv204 prize count), 23, 26 (send271 string), 64.
//
// Blocked assumptions (coordinator -> ASSUMPTIONS.md):
//  A-SHOP-68   opcode 68 has two registry rows (chat stage + avatar query,
//              both `string userId`); indistinguishable on wire, always
//              answered as avatar query recv221.
//  A-SHOP-69   cache-miss u32 key (gapfill doc); recv65 layout unknown,
//              reply echoes u32 key only.
//  A-SHOP-ERR  recv199 insufficient balance = code 5 (ErrorBuying group);
//              unknown/not-purchasable = 1; unknown gift recipient = 16.
//  A-SHOP-269  balance flag 0 = Cash, nonzero = Lucci; recv198 status 1.
//  A-SHOP-COUPON recv204 success code 1, one prize triple+u32; errors
//              2 used / 3 expired / 4 wrong serial (mapping unproved).
//  A-SHOP-DEL  recv202/212 success code 0 with documented success tail;
//              failure code 1 with no tail.
//  A-SHOP-MKT  send326 = (inventory/shop id, price); success i16 = 0;
//              send329 deposits Lucci into market bank; send330 pays from
//              market bank first, then Lucci; seller credited to bank.
//  A-SHOP-GACHA send307 charges the named ShopItem price if it exists,
//              prize drawn uniformly from purchasable seed items, granted.
//  A-SHOP-BASKET eggs seeded 3/character on first basket request; 308 ->
//              recv258, 313/314/312/315 -> recv259.
//  A-SHOP-EXCH exchange (100/101): state kept per character, recv127 u8
//              state echo; action3 offer blob consumed as raw tail bytes.
//  A-SHOP-CHAR characterIndex fields accepted/ignored (single character
//              per account in skeleton); avatar character_id byte = 0.
import type { PacketWriter } from "../protocol/codec.ts";
import { findSessionByCharacter, type ModuleHandler } from "./context.ts";
import {
  applyCategoryEffect, buildDynamicShopItemBlob, buildFxstockBlob,
  buildPackagemapBlob, buildStringtableBlob, buyItem, characterById,
  credit, debit, ensureShopSchema, ensureWallet, findCharacterByNameOrAccount,
  findInventory, getShopItem, inventoryOf, listShopItems, lucciOf,
  marketBankOf, type InventoryRow, type ShopItem,
} from "../db/shop-db.ts";
import type { Db } from "../db/database.ts";
import type { Session } from "./session.ts";
import type { Context } from "./context.ts";

export const SHOP_OPCODES: readonly number[] = [
  65, 66, 68, 69, 71, 73, 82, 100, 101, 103, 261, 269, 270, 271, 273, 274,
  275, 276, 277, 278, 279, 280, 281, 283, 285, 286, 288, 289, 290, 292, 293,
  295, 307, 308, 309, 310, 312, 313, 314, 315, 316, 317, 318, 321, 324, 325,
  326, 327, 328, 329, 330,
];

/** OLE Variant date (days since 1899-12-30) as 8 LE bytes of the double. */
export function oleDateBytes(ms: number | null): Uint8Array {
  const days = ms === null ? 0 : ms / 86400000 + 25569;
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, days, true);
  return new Uint8Array(buf);
}
function remainingHours(row: InventoryRow): number {
  if (row.expiresAtMs === null) return 240001; // permanent-ish (>240000)
  return Math.max(0, Math.ceil((row.expiresAtMs - Date.now()) / 3600000));
}

function sendInventory(ctx: Context, session: Session): void {
  const charId = session.characterId;
  const rows = charId === null ? [] : inventoryOf(ctx.db, charId);
  session.sendGame(194, (w) => {
    w.u8(1).u32(rows.length);
    for (const r of rows) {
      w.u32(r.userItemId).u8(r.equipSlot).u32(r.quantity).string(r.customText)
        .bytes(oleDateBytes(r.expiresAtMs)).u32(remainingHours(r)).u8(r.stateFlag);
    }
  });
}
function decoSlots(db: Db, charId: number): { slot: number; code: number; shopItemId: number; text: string }[] {
  return db.raw.query<{ slot: number; deco_code: number; shop_item_id: number; custom_text: string }, [number]>(
    "SELECT slot,deco_code,shop_item_id,custom_text FROM avatar_deco WHERE character_id=? ORDER BY slot")
    .all(charId).map((r) => ({ slot: r.slot, code: r.deco_code, shopItemId: r.shop_item_id, text: r.custom_text }));
}
function sendDecoText(ctx: Context, session: Session): void {
  const slots = session.characterId === null ? [] : decoSlots(ctx.db, session.characterId);
  session.sendGame(196, (w) => {
    w.u8(1);
    for (let i = 0; i < 8; i++) {
      const s = slots.find((x) => x.slot === i);
      w.u32(s?.shopItemId ?? 0).string(s?.text ?? "");
    }
  });
}
function writeAvatar(ctx: Context, w: PacketWriter, charId: number): void {
  const slots = decoSlots(ctx.db, charId).filter((s) => s.code !== 0 || s.shopItemId !== 0);
  w.u8(slots.length);
  for (const s of slots) w.u8(s.slot).u16(s.code);
  w.u16(0).u8(0); // unknown u16, character_id (A-SHOP-CHAR)
  const inv = inventoryOf(ctx.db, charId);
  const equipped = inv.filter((r) => r.equipSlot !== 0);
  const other = inv.filter((r) => r.equipSlot === 0);
  w.u16(equipped.length);
  for (const r of equipped) w.u32(r.userItemId);
  w.u16(other.length);
  for (const r of other) w.u32(r.userItemId);
}
function sendAvatar(ctx: Context, session: Session, opcode: 220 | 221, charId?: number): void {
  const id = charId ?? session.characterId ?? 0;
  session.sendGame(opcode, (w) => {
    writeAvatar(ctx, w, id);
    if (opcode === 221) {
      const c = characterById(ctx.db, id);
      w.u32(c?.level ?? 0).u32(lucciOf(ctx.db, id)); // tail roles unknown
    }
  });
}
function sendProfile(ctx: Context, session: Session, name: string): void {
  const target = name ? findCharacterByNameOrAccount(ctx.db, name)
    : session.characterId !== null ? characterById(ctx.db, session.characterId) : null;
  if (!target) { session.sendGame(71, (w) => w.u8(0)); return; }
  const p = ctx.db.raw.query<{ text_a: string; text_b: string }, [number]>(
    "SELECT text_a,text_b FROM profiles WHERE character_id=?").get(target.id);
  session.sendGame(71, (w) => {
    w.u8(1).string(target.name).u8(0).u32(target.id)
      .string(p?.text_a ?? "").u16(target.level).string(p?.text_b ?? "");
  });
}
function sendBuyResult(session: Session, code: number, expiresAtMs: number | null = null,
  extra?: (w: PacketWriter) => void): void {
  session.sendGame(199, (w) => {
    w.u8(code);
    if (code === 0 || code === 2 || code === 22) w.bytes(oleDateBytes(expiresAtMs));
    else extra?.(w);
  });
}
function sendListings(ctx: Context, session: Session, opcode: 272 | 275,
  opts: { ownOnly?: boolean; search?: string; page?: number } = {}): void {
  const charId = session.characterId ?? 0;
  let rows = ctx.db.raw.query<{
    id: number; shop_item_id: number; price: number; seller_name: string; display_name: string;
  }, []>(`SELECT l.id,l.shop_item_id,l.price,c.name AS seller_name,
    COALESCE(s.display_name,'') AS display_name FROM market_listings l
    JOIN characters c ON c.id=l.seller_character_id
    LEFT JOIN shop_items s ON s.shop_item_id=l.shop_item_id
    WHERE l.status='selling' ORDER BY l.id`).all();
  if (opts.ownOnly) {
    const own = new Set(ctx.db.raw.query<{ id: number }, [number]>(
      "SELECT id FROM market_listings WHERE seller_character_id=? AND status='selling'")
      .all(charId).map((r) => r.id));
    rows = rows.filter((r) => own.has(r.id));
  }
  if (opts.search) {
    const q = opts.search.toLowerCase();
    rows = rows.filter((r) => r.display_name.toLowerCase().includes(q));
  }
  const page = opts.page ?? 0;
  rows = rows.slice(page * 20, page * 20 + 20);
  session.sendGame(opcode, (w) => {
    w.u16(rows.length);
    for (const r of rows) w.u32(r.id).u32(r.shop_item_id).string(r.seller_name).u32(r.price).u16(0);
  });
}
function ensureEggs(db: Db, charId: number): void {
  const n = db.raw.query<{ n: number }, [number]>(
    "SELECT COUNT(*) AS n FROM basket_eggs WHERE character_id=?").get(charId)?.n ?? 0;
  if (n === 0) {
    for (let i = 0; i < 3; i++)
      db.raw.query("INSERT INTO basket_eggs (character_id,egg_type,prize_shop_item_id) VALUES (?,?,10011)")
        .run(charId, i);
  }
}
function sendBasket258(ctx: Context, session: Session): void {
  const charId = session.characterId ?? 0;
  ensureEggs(ctx.db, charId);
  const rows = ctx.db.raw.query<{ id: number; egg_type: number; state: number }, [number]>(
    "SELECT id,egg_type,state FROM basket_eggs WHERE character_id=? ORDER BY id").all(charId);
  session.sendGame(258, (w) => {
    w.i32(rows.length);
    for (const r of rows) w.u32(r.id).u32(r.egg_type).u32(r.state).string("");
  });
}
function sendBasket259(ctx: Context, session: Session): void {
  const charId = session.characterId ?? 0;
  ensureEggs(ctx.db, charId);
  const rows = ctx.db.raw.query<{ id: number; state: number }, [number]>(
    "SELECT id,state FROM basket_eggs WHERE character_id=? ORDER BY id").all(charId);
  session.sendGame(259, (w) => {
    w.i32(rows.length);
    for (const r of rows) w.u32(r.id).u32(r.state);
  });
}
function grantPrize(ctx: Context, charId: number, item: ShopItem): number | null {
  let expires: number | null = null;
  ctx.db.raw.transaction(() => { expires = applyCategoryEffect(ctx.db, charId, item); })();
  return expires;
}

export const handleShop: ModuleHandler = (ctx, session, opcode, r) => {
  if (!SHOP_OPCODES.includes(opcode)) return false;
  ensureShopSchema(ctx.db);
  const db = ctx.db;
  const charId = session.characterId;

  switch (opcode) {
    // --- three tables -------------------------------------------------------
    case 276: session.sendGame(193, (w) => w.smartStream(buildFxstockBlob(db))); return true;
    case 278: session.sendGame(200, (w) => w.smartStream(buildStringtableBlob(db))); return true;
    case 281: session.sendGame(210, (w) => w.smartStream(buildPackagemapBlob(db))); return true;
    case 277: return true; // empty, semantics unknown: no reply documented
    case 285: return true; // leave shop: no reply documented
    case 261: case 316: case 317: case 318: {
      if (opcode === 316 || opcode === 317) r.u8();
      session.sendGame(261, (w) => w.u8(1));
      return true;
    }
    // --- profile / avatar queries -------------------------------------------
    case 65: {
      r.u8(); const a = r.string(), b = r.string(); r.u8();
      const c = r.string(), pub = r.u8(), d = r.string(); r.u16();
      const e = r.string(); r.u8();
      if (charId !== null) db.raw.query(
        `INSERT INTO profiles (character_id,text_a,text_b,text_c,text_d,text_e,public_flag)
         VALUES (?,?,?,?,?,?,?) ON CONFLICT(character_id) DO UPDATE SET
         text_a=excluded.text_a,text_b=excluded.text_b,text_c=excluded.text_c,
         text_d=excluded.text_d,text_e=excluded.text_e,public_flag=excluded.public_flag`)
        .run(charId, a, b, c, d, e, pub);
      sendProfile(ctx, session, "");
      return true;
    }
    case 66: { const name = r.string(); r.u8(); sendProfile(ctx, session, name); return true; }
    case 68: case 289: case 290: case 293: { // A-SHOP-68
      const name = r.string();
      const target = findCharacterByNameOrAccount(db, name);
      sendAvatar(ctx, session, 221, target?.id ?? charId ?? 0);
      return true;
    }
    case 69: { const key = r.u32(); session.sendGame(65, (w) => w.u32(key)); return true; }
    case 71: { r.u8(); sendProfile(ctx, session, ""); return true; }
    case 73: {
      r.u8(); const idx = r.u8();
      if (charId !== null) db.raw.query(
        `INSERT INTO profiles (character_id,main_character_index) VALUES (?,?)
         ON CONFLICT(character_id) DO UPDATE SET main_character_index=excluded.main_character_index`)
        .run(charId, idx);
      sendAvatar(ctx, session, 220);
      return true;
    }
    case 82: { const a = r.u16(), b = r.u32(); session.sendGame(99, (w) => w.u16(a).u32(b)); return true; }
    case 103: {
      const idx = r.u8(); r.u8();
      if (charId !== null) db.raw.query(
        `INSERT INTO profiles (character_id,main_character_index) VALUES (?,?)
         ON CONFLICT(character_id) DO UPDATE SET main_character_index=excluded.main_character_index`)
        .run(charId, idx);
      session.sendGame(103, (w) => w.u8(0).u32(charId ?? 0));
      return true;
    }
    case 292: {
      r.u8(); const text = r.string();
      if (charId !== null) db.raw.query(
        `INSERT INTO profiles (character_id,deco_text) VALUES (?,?)
         ON CONFLICT(character_id) DO UPDATE SET deco_text=excluded.deco_text`).run(charId, text);
      session.sendGame(262, (w) => w.u32(1).u8(0).u32(charId ?? 0).string(text));
      return true;
    }
    // --- exchange -------------------------------------------------------------
    case 100: {
      const action = r.u8();
      const offer = action === 3 ? r.bytes(r.remaining) : new Uint8Array(0);
      if (charId !== null) db.raw.query(
        `INSERT INTO exchange_sessions (character_id,state,offer) VALUES (?,?,?)
         ON CONFLICT(character_id) DO UPDATE SET state=excluded.state,offer=excluded.offer`)
        .run(charId, action, Buffer.from(offer).toString("hex"));
      session.sendGame(127, (w) => w.u8(action)); // A-SHOP-EXCH
      return true;
    }
    case 101: {
      const text = r.string();
      const peerId = charId === null ? null : db.raw.query<{ peer_character_id: number | null }, [number]>(
        "SELECT peer_character_id FROM exchange_sessions WHERE character_id=?").get(charId)?.peer_character_id;
      if (peerId) findSessionByCharacter(ctx, peerId)?.sendGame(114, (w) => w.string(text));
      return true;
    }
    // --- currency / buy / gift / coupon ---------------------------------------
    case 269: {
      const flag = r.u8();
      const bal = charId === null ? 0
        : flag === 0 ? ensureWallet(db, charId).cash : lucciOf(db, charId);
      session.sendGame(198, (w) => w.u32(bal).u8(1)); // feature4 off; status!=0
      return true;
    }
    case 270: case 309: {
      let credential = "";
      if (opcode === 309) credential = r.string();
      const shopItemId = r.u32(); r.u32(); // existing/target id
      const item = getShopItem(db, shopItemId);
      let detail = "";
      if (item?.category === 38) detail = `period-target:${r.u32()}`;
      else if (item?.category === 36) detail = r.string();
      else if (r.remaining > 0) r.bytes(r.remaining); // unknown item tail
      if (charId === null) { sendBuyResult(session, 3); return true; }
      if (opcode === 309 && credential === "") { sendBuyResult(session, 14); return true; }
      const res = buyItem(db, charId, shopItemId, { detail, kind: opcode === 309 ? "buy-nexonpass" : "buy" });
      if (res.ok && item?.category === 36 && detail)
        db.raw.query(`INSERT INTO profiles (character_id,title) VALUES (?,?)
          ON CONFLICT(character_id) DO UPDATE SET title=excluded.title`).run(charId, detail);
      sendBuyResult(session, res.ok ? 0 : res.code, res.ok ? res.expiresAtMs : null);
      return true;
    }
    case 279: {
      const shopItemId = r.u32();
      const recipientName = r.string(), message = r.string();
      const password = r.string(); // feature1 on (taiwan)
      const phase = r.u8();
      void password;
      if (phase === 0) { // confirm echo, no charge yet (proved flow)
        session.sendGame(199, (w) => w.u8(4).u32(shopItemId)
          .string(recipientName).string(message).string(password));
        return true;
      }
      const recipient = findCharacterByNameOrAccount(db, recipientName);
      if (charId === null || !recipient) {
        sendBuyResult(session, 16, null, (w) => w.u32(shopItemId));
        return true;
      }
      const res = buyItem(db, charId, shopItemId,
        { recipientId: recipient.id, kind: "gift", detail: message });
      if (res.ok) {
        db.raw.query(`INSERT INTO gifts (sender_character_id,recipient_character_id,shop_item_id,message)
          VALUES (?,?,?,?)`).run(charId, recipient.id, shopItemId, message);
        const peer = findSessionByCharacter(ctx, recipient.id);
        peer?.sendGame(238, (w) => {
          w.string(session.characterName).u32(shopItemId)
            .bytes(oleDateBytes(res.expiresAtMs)).u8(0).bytes(oleDateBytes(res.expiresAtMs));
        });
      }
      sendBuyResult(session, res.ok ? 0 : res.code, res.ok ? res.expiresAtMs : null);
      return true;
    }
    case 280: {
      const serial = r.string().trim().toUpperCase();
      const recipientName = r.string();
      const coupon = db.raw.query<{
        prize_shop_item_id: number; amount: number; valid_days: number;
        used_by_character_id: number | null; expires_at_ms: number | null;
      }, [string]>("SELECT * FROM coupons WHERE code=?").get(serial);
      const fail = (code: number) => session.sendGame(204, (w) => w.u8(code));
      if (!coupon) { fail(4); return true; }
      if (coupon.used_by_character_id !== null) { fail(2); return true; }
      if (coupon.expires_at_ms !== null && coupon.expires_at_ms < Date.now()) { fail(3); return true; }
      const target = recipientName
        ? findCharacterByNameOrAccount(db, recipientName)?.id ?? null : charId;
      const prize = getShopItem(db, coupon.prize_shop_item_id);
      if (target === null || !prize) { fail(4); return true; }
      let expires: number | null = null;
      try {
        db.raw.transaction(() => {
          const upd = db.raw.query<{ code: string }, [number, string]>(
            `UPDATE coupons SET used_by_character_id=?,used_at=datetime('now')
             WHERE code=? AND used_by_character_id IS NULL RETURNING code`).get(target, serial);
          if (!upd) throw new Error("coupon race");
          expires = applyCategoryEffect(db, target, prize);
        })();
      } catch { fail(2); return true; }
      session.sendGame(204, (w) => w.u8(1).bytes(oleDateBytes(expires))
        .u32(prize.shopItemId).u32(coupon.amount).u32(coupon.valid_days).u32(0));
      return true;
    }
    case 310: {
      r.u8();
      if (charId !== null)
        db.raw.query("UPDATE gifts SET acked=1 WHERE recipient_character_id=?").run(charId);
      return true;
    }
    // --- inventory ops ----------------------------------------------------------
    case 271: case 286: {
      const key = r.u32();
      const second = opcode === 271 ? r.u32() : 0; // feature26 off: no string
      let deletedId = 0;
      if (charId !== null) {
        const row = findInventory(db, charId, key) ?? (second ? findInventory(db, charId, second) : null);
        if (row && row.stateFlag !== 2) {
          db.raw.query("DELETE FROM inventory WHERE id=?").run(row.id);
          deletedId = row.userItemId;
        }
      }
      if (opcode === 271) session.sendGame(202, (w) => {
        if (deletedId) w.u8(0).u32(deletedId).u32(0); else w.u8(1);
      });
      return true;
    }
    case 283: {
      const shopItemId = r.u32(); const targetId = r.u32();
      let amount = 0, deletedId = 0, name = "";
      if (charId !== null) {
        const row = findInventory(db, charId, targetId) ?? findInventory(db, charId, shopItemId);
        const item = getShopItem(db, row?.shopItemId ?? shopItemId);
        if (row && item && row.stateFlag !== 2) {
          amount = Math.floor(item.salePrice / 2);
          name = item.displayName; deletedId = row.userItemId;
          db.raw.transaction(() => {
            db.raw.query("DELETE FROM inventory WHERE id=?").run(row.id);
            credit(db, charId, "lucci", amount, "resell", item.shopItemId);
          })();
        }
      }
      session.sendGame(212, (w) => {
        if (deletedId) w.u8(0).string(name).u32(deletedId).u32(0).u32(amount);
        else w.u8(1);
      });
      return true;
    }
    case 273: {
      const subtype = r.u8(); r.u8(); // characterIndex
      const count = r.u16();
      const changes: [number, number][] = [];
      for (let i = 0; i < count; i++) changes.push([r.u8(), r.u32()]);
      if (subtype === 1 || subtype === 4) { r.u8(); r.u8(); }
      if (charId !== null) db.raw.transaction(() => {
        for (const [slot, id] of changes) {
          if (id === 0) {
            db.raw.query("UPDATE inventory SET equip_slot=0 WHERE character_id=? AND equip_slot=?")
              .run(charId, slot);
          } else {
            const row = findInventory(db, charId, id);
            if (row) db.raw.query("UPDATE inventory SET equip_slot=? WHERE id=?").run(slot, row.id);
          }
        }
      })();
      sendInventory(ctx, session); sendDecoText(ctx, session); sendAvatar(ctx, session, 220);
      return true;
    }
    case 274: {
      r.u8(); const slot = r.u8(); const shopItemId = r.u32(); const text = r.string();
      if (charId !== null && slot < 8) db.raw.query(
        `INSERT INTO avatar_deco (character_id,slot,shop_item_id,custom_text) VALUES (?,?,?,?)
         ON CONFLICT(character_id,slot) DO UPDATE SET shop_item_id=excluded.shop_item_id,
         custom_text=excluded.custom_text`).run(charId, slot, shopItemId, text);
      sendDecoText(ctx, session);
      return true;
    }
    case 275: {
      r.u8(); const count = r.u8();
      const edits: [number, string][] = [];
      for (let i = 0; i < count; i++) edits.push([r.u32(), r.string()]);
      if (charId !== null) for (const [id, text] of edits) {
        const row = findInventory(db, charId, id);
        if (row) db.raw.query("UPDATE inventory SET custom_text=? WHERE id=?").run(text, row.id);
      }
      sendDecoText(ctx, session); sendInventory(ctx, session);
      return true;
    }
    case 288: {
      r.u32(); const count = r.u32();
      for (let i = 0; i < count; i++) {
        const id = r.u32(), f236 = r.u32(), flags = r.u32();
        // Client-reported dynamic fields are recorded, never trusted/applied.
        if (charId !== null) db.raw.query(
          "INSERT INTO shop_item_reports (character_id,shop_item_id,field236,flags) VALUES (?,?,?,?)")
          .run(charId, id, f236 | 0, flags | 0);
      }
      return true;
    }
    case 295: {
      r.u8();
      sendInventory(ctx, session); sendAvatar(ctx, session, 220);
      return true;
    }
    // --- gacha / basket -----------------------------------------------------------
    case 307: {
      const id = r.u32();
      if (charId === null) { session.sendGame(257, (w) => w.u8(0)); return true; }
      const pool = listShopItems(db).filter((i) => i.purchasable && i.userItemId !== 0);
      const prize = pool[Math.floor(Math.random() * pool.length)]!;
      const ticket = getShopItem(db, id);
      let ok = true;
      db.raw.transaction(() => {
        if (ticket && !debit(db, charId, ticket.currencyType, ticket.salePrice, "gacha", id)) {
          ok = false; return;
        }
        applyCategoryEffect(db, charId, prize);
        db.raw.query(`INSERT INTO gacha_state (character_id,rolls,last_prize_shop_item_id) VALUES (?,1,?)
          ON CONFLICT(character_id) DO UPDATE SET rolls=rolls+1,last_prize_shop_item_id=excluded.last_prize_shop_item_id`)
          .run(charId, prize.shopItemId);
      })();
      if (!ok) { session.sendGame(257, (w) => w.u8(0)); return true; }
      session.sendGame(257, (w) => w.u8(1).u32(id).string(prize.displayName)
        .smartStream(buildDynamicShopItemBlob(prize))
        .i32(2).u32(prize.shopItemId).u32(1)); // pairCountPlusOne = 1 pair + 1
      return true;
    }
    case 308: sendBasket258(ctx, session); return true;
    case 313: sendBasket259(ctx, session); return true;
    case 314: { r.u8(); sendBasket259(ctx, session); return true; }
    case 312: {
      r.u8(); const a = r.u32(), b = r.u32(), c = r.u32(); r.u32();
      if (charId !== null) {
        ensureEggs(db, charId);
        const egg = db.raw.query<{ id: number; prize_shop_item_id: number }, [number, number, number, number]>(
          `SELECT id,prize_shop_item_id FROM basket_eggs WHERE character_id=?
           AND state=0 AND (id=? OR id=? OR id=?) ORDER BY id LIMIT 1`).get(charId, a, b, c)
          ?? db.raw.query<{ id: number; prize_shop_item_id: number }, [number]>(
            "SELECT id,prize_shop_item_id FROM basket_eggs WHERE character_id=? AND state=0 ORDER BY id LIMIT 1")
            .get(charId);
        if (egg) {
          db.raw.query("UPDATE basket_eggs SET state=1 WHERE id=?").run(egg.id);
          const prize = getShopItem(db, egg.prize_shop_item_id);
          if (prize) grantPrize(ctx, charId, prize);
        }
      }
      sendBasket259(ctx, session);
      return true;
    }
    case 315: {
      const recordId = r.u32(); r.u8();
      if (charId !== null) {
        ensureEggs(db, charId);
        const egg = db.raw.query<{ id: number; prize_shop_item_id: number }, [number, number]>(
          "SELECT id,prize_shop_item_id FROM basket_eggs WHERE character_id=? AND id=? AND state!=2")
          .get(charId, recordId);
        if (egg) {
          db.raw.query("UPDATE basket_eggs SET state=2 WHERE id=?").run(egg.id);
          const prize = getShopItem(db, egg.prize_shop_item_id);
          if (prize) grantPrize(ctx, charId, prize);
        }
      }
      sendBasket259(ctx, session);
      return true;
    }
    // --- user market ----------------------------------------------------------------
    case 321: {
      r.u8(); r.u8();
      session.sendGame(270, (w) => w.u32(charId === null ? 0 : marketBankOf(db, charId)));
      session.sendGame(271, (w) => w.u32(charId === null ? 0 : lucciOf(db, charId)));
      sendListings(ctx, session, 272);
      return true;
    }
    case 324: { r.u8(); sendListings(ctx, session, 272, { ownOnly: true }); return true; }
    case 325: {
      r.u8(); r.u8(); const page = r.u16(); r.u8();
      sendListings(ctx, session, 272, { page });
      return true;
    }
    case 328: {
      const text = r.string(); const page = r.u16(); r.u8();
      sendListings(ctx, session, 275, { search: text, page });
      return true;
    }
    case 326: {
      const id = r.u32(); const price = r.u32();
      let code = 0, shopItemId = 0;
      if (charId === null) code = -11;
      else if (price === 0 || price > 100000000) code = -10; // InvalidPrice
      else {
        const row = findInventory(db, charId, id);
        if (!row || row.stateFlag === 2) code = -14; // InvalidItem
        else {
          shopItemId = row.shopItemId;
          db.raw.transaction(() => {
            db.raw.query(`INSERT INTO market_listings
              (seller_character_id,inventory_id,shop_item_id,user_item_id,price) VALUES (?,?,?,?,?)`)
              .run(charId, row.id, row.shopItemId, row.userItemId, price);
            db.raw.query("UPDATE inventory SET state_flag=2 WHERE id=?").run(row.id);
          })();
        }
      }
      session.sendGame(273, (w) => w.i16(code).u32(shopItemId));
      return true;
    }
    case 327: {
      const listingId = r.u32();
      let code = 0, shopItemId = 0;
      const listing = db.raw.query<{ id: number; inventory_id: number; shop_item_id: number }, [number, number]>(
        `SELECT id,inventory_id,shop_item_id FROM market_listings
         WHERE id=? AND seller_character_id=? AND status='selling'`).get(listingId, charId ?? 0);
      if (!listing) code = -21; // InvalidSellingItem
      else {
        shopItemId = listing.shop_item_id;
        db.raw.transaction(() => {
          db.raw.query("UPDATE market_listings SET status='stopped' WHERE id=?").run(listing.id);
          db.raw.query("UPDATE inventory SET state_flag=0 WHERE id=?").run(listing.inventory_id);
        })();
      }
      session.sendGame(274, (w) => w.i16(code).u32(shopItemId));
      return true;
    }
    case 329: {
      r.u8(); const amount = r.u32();
      let code = 0;
      if (charId === null) code = -11;
      else db.raw.transaction(() => {
        if (!debit(db, charId, 1, amount, "market-deposit", null)) { code = -43; return; }
        credit(db, charId, "market", amount, "market-deposit", null);
      })();
      session.sendGame(276, (w) => w.i16(code)
        .u32(charId === null ? 0 : marketBankOf(db, charId))
        .u32(charId === null ? 0 : lucciOf(db, charId)));
      return true;
    }
    case 330: {
      const listingId = r.u32();
      let code = 0, shopItemId = 0, amount = 0;
      let expires: number | null = null;
      const listing = db.raw.query<{
        id: number; seller_character_id: number; inventory_id: number;
        shop_item_id: number; price: number; status: string;
      }, [number]>("SELECT * FROM market_listings WHERE id=?").get(listingId);
      if (charId === null) code = -11;
      else if (!listing || listing.status !== "selling") code = -45; // AlreadySoldOut
      else if (listing.seller_character_id === charId) code = -41; // InvalidSeller
      else {
        shopItemId = listing.shop_item_id; amount = listing.price;
        try { db.raw.transaction(() => {
          const bank = marketBankOf(db, charId);
          const fromBank = Math.min(bank, listing.price);
          const rest = listing.price - fromBank;
          if (lucciOf(db, charId) < rest) { code = -43; return; } // NotEnoughLucci
          if (fromBank > 0) {
            db.raw.query("UPDATE market_bank SET lucci=lucci-? WHERE character_id=?")
              .run(fromBank, charId);
          }
          if (rest > 0 && !debit(db, charId, 1, rest, "market-buy", listing.id)) {
            code = -43; throw new Error("rollback");
          }
          const inv = db.raw.query<{ expires_at_ms: number | null; user_item_id: number; quantity: number }, [number]>(
            "SELECT expires_at_ms,user_item_id,quantity FROM inventory WHERE id=?").get(listing.inventory_id);
          expires = inv?.expires_at_ms ?? null;
          const owned = inv ? db.raw.query<{ id: number }, [number, number]>(
            "SELECT id FROM inventory WHERE character_id=? AND user_item_id=?")
            .get(charId, inv.user_item_id) : null;
          if (owned && inv) { // merge stacks (UNIQUE character+user_item)
            db.raw.query("UPDATE inventory SET quantity=quantity+? WHERE id=?").run(inv.quantity, owned.id);
            db.raw.query("DELETE FROM inventory WHERE id=?").run(listing.inventory_id);
          } else {
            db.raw.query(`UPDATE inventory SET character_id=?,state_flag=0,equip_slot=0 WHERE id=?`)
              .run(charId, listing.inventory_id);
          }
          db.raw.query(`UPDATE market_listings SET status='sold',buyer_character_id=?,
            sold_at=datetime('now') WHERE id=?`).run(charId, listing.id);
          credit(db, listing.seller_character_id, "market", listing.price, "market-sold", listing.id);
        })(); } catch { if (code === 0) code = -43; }
        if (code === 0) {
          const seller = findSessionByCharacter(ctx, listing.seller_character_id);
          seller?.sendGame(279, (w) => w.string(session.characterName).i32(1)
            .u32(listing.shop_item_id).u32(listing.price));
        }
      }
      session.sendGame(277, (w) => w.i16(code).u32(shopItemId).u32(amount)
        .bytes(oleDateBytes(expires)));
      return true;
    }
    default:
      return false;
  }
};
