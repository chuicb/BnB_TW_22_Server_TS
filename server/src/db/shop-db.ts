// Shop / avatar / inventory persistence (family 04). Owns its schema so
// database.ts stays untouched; ensureShopSchema is idempotent (CREATE IF
// NOT EXISTS + INSERT OR IGNORE seeds) and is called lazily by handlers.
//
// Assumptions (blocked semantics, minimal legal values; coordinator copies
// these into ASSUMPTIONS.md):
//  A-SHOP-SEED   seed catalog is invented minimal content (12 ShopItems
//                covering categories 2/3/9/13/16/17/20/35/36/38/100/101),
//                stringtable descriptions, 2 packagemap rows, demo coupons
//                BNBTEST1/BNBTEST2, wallet cash 10000 and one-time lucci
//                grant 10000 for characters at 0 (shop_meta guard).
//  A-SHOP-CURR   currency_type 0 = Cash (wallet.cash), nonzero = Lucci
//                (characters.lucci) — proved values, account split assumed.
//  A-SHOP-OWN    inventory.user_item_id is the wire key (structures.json
//                correction); shop_item_id kept for price/category lookups.
//  A-SHOP-ADLER  table version = Adler-32 variant init=0 (docs/05 §5,
//                sub_658610) over the SmartStream payload bytes.
import type { Db } from "./database.ts";
import { SmartStreamWriter } from "../protocol/smartstream.ts";

export interface ShopItem {
  shopItemId: number; category: number; displayName: string;
  descriptionStringId: number; unknownU16_92: number; userItemId: number;
  pieceCount: number; internalPath: string; salePrice: number;
  listPrice: number; levelLimit: number; limitDirection: number;
  unknownU16_200: number; periodDays: number; unknownU16_224: number;
  displayZOrder: number; saleType: number; currencyType: number;
  purchasable: number; unknownU16_284: number; flags: number;
}
export interface InventoryRow {
  id: number; characterId: number; userItemId: number; shopItemId: number;
  equipSlot: number; quantity: number; customText: string;
  expiresAtMs: number | null; stateFlag: number;
}
export interface Wallet { characterId: number; cash: number; wp: number; premiumUntilMs: number | null }
export interface Listing {
  id: number; sellerCharacterId: number; inventoryId: number;
  shopItemId: number; userItemId: number; price: number; status: string;
  sellerName: string; displayName: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS shop_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shop_items (
  shop_item_id INTEGER PRIMARY KEY, category INTEGER NOT NULL,
  display_name TEXT NOT NULL, description_string_id INTEGER NOT NULL DEFAULT 0,
  unknown_u16_92 INTEGER NOT NULL DEFAULT 0, user_item_id INTEGER NOT NULL DEFAULT 0,
  piece_count INTEGER NOT NULL DEFAULT 1, internal_path TEXT NOT NULL DEFAULT '',
  sale_price INTEGER NOT NULL DEFAULT 0, list_price INTEGER NOT NULL DEFAULT 0,
  level_limit INTEGER NOT NULL DEFAULT 0, limit_direction INTEGER NOT NULL DEFAULT 0,
  unknown_u16_200 INTEGER NOT NULL DEFAULT 0, period_days INTEGER NOT NULL DEFAULT 0,
  unknown_u16_224 INTEGER NOT NULL DEFAULT 0, display_z_order INTEGER NOT NULL DEFAULT 0,
  sale_type INTEGER NOT NULL DEFAULT 0, currency_type INTEGER NOT NULL DEFAULT 1,
  purchasable INTEGER NOT NULL DEFAULT 1, unknown_u16_284 INTEGER NOT NULL DEFAULT 0,
  flags INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS string_table (
  id INTEGER PRIMARY KEY, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS package_map (
  package_id INTEGER PRIMARY KEY, a INTEGER NOT NULL DEFAULT 0,
  b INTEGER NOT NULL DEFAULT 0, c INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS wallet (
  character_id INTEGER PRIMARY KEY, cash INTEGER NOT NULL DEFAULT 0,
  wp INTEGER NOT NULL DEFAULT 0, premium_until_ms INTEGER);
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL,
  user_item_id INTEGER NOT NULL, shop_item_id INTEGER NOT NULL DEFAULT 0,
  equip_slot INTEGER NOT NULL DEFAULT 0, quantity INTEGER NOT NULL DEFAULT 1,
  custom_text TEXT NOT NULL DEFAULT '', expires_at_ms INTEGER,
  state_flag INTEGER NOT NULL DEFAULT 0,
  UNIQUE(character_id, user_item_id));
CREATE TABLE IF NOT EXISTS currency_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL,
  currency TEXT NOT NULL, delta INTEGER NOT NULL, balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL, ref_id INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL,
  shop_item_id INTEGER NOT NULL, kind TEXT NOT NULL, price INTEGER NOT NULL,
  currency_type INTEGER NOT NULL, recipient_character_id INTEGER,
  detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sender_character_id INTEGER NOT NULL,
  recipient_character_id INTEGER NOT NULL, shop_item_id INTEGER NOT NULL,
  message TEXT NOT NULL DEFAULT '', acked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY, prize_shop_item_id INTEGER NOT NULL,
  amount INTEGER NOT NULL DEFAULT 1, valid_days INTEGER NOT NULL DEFAULT 0,
  used_by_character_id INTEGER, used_at TEXT, expires_at_ms INTEGER);
CREATE TABLE IF NOT EXISTS market_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, seller_character_id INTEGER NOT NULL,
  inventory_id INTEGER NOT NULL, shop_item_id INTEGER NOT NULL,
  user_item_id INTEGER NOT NULL, price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'selling', buyer_character_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), sold_at TEXT);
CREATE TABLE IF NOT EXISTS market_bank (
  character_id INTEGER PRIMARY KEY, lucci INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS basket_eggs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL,
  egg_type INTEGER NOT NULL DEFAULT 0, state INTEGER NOT NULL DEFAULT 0,
  prize_shop_item_id INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS gacha_state (
  character_id INTEGER PRIMARY KEY, rolls INTEGER NOT NULL DEFAULT 0,
  last_prize_shop_item_id INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS avatar_deco (
  character_id INTEGER NOT NULL, slot INTEGER NOT NULL,
  deco_code INTEGER NOT NULL DEFAULT 0, shop_item_id INTEGER NOT NULL DEFAULT 0,
  custom_text TEXT NOT NULL DEFAULT '', PRIMARY KEY(character_id, slot));
CREATE TABLE IF NOT EXISTS profiles (
  character_id INTEGER PRIMARY KEY, text_a TEXT NOT NULL DEFAULT '',
  text_b TEXT NOT NULL DEFAULT '', text_c TEXT NOT NULL DEFAULT '',
  text_d TEXT NOT NULL DEFAULT '', text_e TEXT NOT NULL DEFAULT '',
  public_flag INTEGER NOT NULL DEFAULT 1, deco_text TEXT NOT NULL DEFAULT '',
  main_character_index INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS shop_item_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL,
  shop_item_id INTEGER NOT NULL, field236 INTEGER NOT NULL, flags INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS exchange_sessions (
  character_id INTEGER PRIMARY KEY, peer_character_id INTEGER,
  state INTEGER NOT NULL DEFAULT 0, offer TEXT NOT NULL DEFAULT '');
`;

// [id, category, name, descId, userItemId, pieces, path, price, list, periodDays, currency]
const SEED_ITEMS: [number, number, string, number, number, number, string, number, number, number, number][] = [
  [10001, 20, "Avatar Hat", 1, 20001, 1, "Item/AvatarHat", 1000, 1200, 30, 1],
  [10002, 3, "Text Deco", 2, 20002, 1, "Item/TextDeco", 500, 0, 7, 1],
  [10003, 100, "Lucci Pack", 3, 0, 10000, "Item/Lucci", 100, 0, 0, 0],
  [10004, 101, "Exp Pack", 4, 0, 1000, "Item/Exp", 200, 0, 0, 1],
  [10005, 9, "Premium 30d", 5, 20005, 1, "Item/Premium", 300, 0, 30, 0],
  [10006, 36, "User Title", 6, 20006, 1, "Item/Title", 800, 0, 0, 1],
  [10007, 38, "Period Changer", 7, 20007, 1, "Item/PeriodChanger", 300, 0, 0, 1],
  [10008, 17, "WP Pack", 8, 0, 100, "Item/WP", 500, 0, 0, 1],
  [10009, 35, "Nexon Pass Item", 9, 20009, 1, "Item/NexonPass", 100, 0, 30, 0],
  [10010, 13, "Bag Expansion", 10, 20010, 1, "Item/BagExpand", 1000, 0, 0, 1],
  [10011, 2, "Deco Balloon", 11, 20011, 1, "Item/Balloon", 1500, 2000, 0, 1],
  [10012, 16, "Character Item", 12, 20012, 1, "Item/Character", 5000, 0, 0, 1],
];
const SEED_STRINGS: [number, string][] = SEED_ITEMS.map((it) => [it[3], `${it[2]} description`]);

export function ensureShopSchema(db: Db): void {
  db.raw.exec(SCHEMA);
  const ins = db.raw.query(
    `INSERT OR IGNORE INTO shop_items (shop_item_id,category,display_name,
     description_string_id,user_item_id,piece_count,internal_path,sale_price,
     list_price,period_days,currency_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  for (const it of SEED_ITEMS) ins.run(it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7], it[8], it[9], it[10]);
  const insS = db.raw.query("INSERT OR IGNORE INTO string_table (id,text) VALUES (?,?)");
  for (const [id, text] of SEED_STRINGS) insS.run(id, text);
  db.raw.query("INSERT OR IGNORE INTO package_map (package_id,a,b,c) VALUES (10011,20011,0,0)").run();
  db.raw.query("INSERT OR IGNORE INTO package_map (package_id,a,b,c) VALUES (10001,20001,0,0)").run();
  db.raw.query("INSERT OR IGNORE INTO coupons (code,prize_shop_item_id,amount,valid_days) VALUES ('BNBTEST1',10001,1,30)").run();
  db.raw.query("INSERT OR IGNORE INTO coupons (code,prize_shop_item_id,amount,valid_days) VALUES ('BNBTEST2',10002,1,7)").run();
  // One-time starter grant (A-SHOP-SEED), guarded so spending to 0 does not re-grant.
  const done = db.raw.query<{ value: string }, []>("SELECT value FROM shop_meta WHERE key='seeded'").get();
  if (!done) {
    db.raw.exec("UPDATE characters SET lucci=10000 WHERE lucci=0");
    db.raw.query("INSERT INTO shop_meta (key,value) VALUES ('seeded','1')").run();
  }
}

// --- catalog / three tables -------------------------------------------------

type ItemRow = Record<string, number | string>;
function toItem(r: ItemRow): ShopItem {
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    shopItemId: n("shop_item_id"), category: n("category"),
    displayName: String(r.display_name), descriptionStringId: n("description_string_id"),
    unknownU16_92: n("unknown_u16_92"), userItemId: n("user_item_id"),
    pieceCount: n("piece_count"), internalPath: String(r.internal_path),
    salePrice: n("sale_price"), listPrice: n("list_price"),
    levelLimit: n("level_limit"), limitDirection: n("limit_direction"),
    unknownU16_200: n("unknown_u16_200"), periodDays: n("period_days"),
    unknownU16_224: n("unknown_u16_224"), displayZOrder: n("display_z_order"),
    saleType: n("sale_type"), currencyType: n("currency_type"),
    purchasable: n("purchasable"), unknownU16_284: n("unknown_u16_284"), flags: n("flags"),
  };
}
export function listShopItems(db: Db): ShopItem[] {
  return db.raw.query<ItemRow, []>("SELECT * FROM shop_items ORDER BY shop_item_id").all().map(toItem);
}
export function getShopItem(db: Db, id: number): ShopItem | null {
  const r = db.raw.query<ItemRow, [number]>("SELECT * FROM shop_items WHERE shop_item_id=?").get(id);
  return r ? toItem(r) : null;
}
export function getShopItemByUserItem(db: Db, userItemId: number): ShopItem | null {
  const r = db.raw.query<ItemRow, [number]>("SELECT * FROM shop_items WHERE user_item_id=?").get(userItemId);
  return r ? toItem(r) : null;
}

/** One ShopItem record, 21 fields in structures.json order. */
export function writeShopItemRecord(w: SmartStreamWriter, it: ShopItem): void {
  w.u32(it.shopItemId).u8(it.category).string(it.displayName)
    .u16(it.descriptionStringId).u16(it.unknownU16_92).u32(it.userItemId)
    .u32(it.pieceCount).string(it.internalPath).u32(it.salePrice)
    .u32(it.listPrice).u16(it.levelLimit).u8(it.limitDirection)
    .u16(it.unknownU16_200).u16(it.periodDays).u16(it.unknownU16_224)
    .u32(it.displayZOrder >>> 0).u8(it.saleType).u8(it.currencyType)
    .u32(it.purchasable).u16(it.unknownU16_284).u32(it.flags >>> 0);
}
export function buildFxstockBlob(db: Db): Uint8Array {
  const items = listShopItems(db);
  const w = new SmartStreamWriter().u16(items.length);
  for (const it of items) writeShopItemRecord(w, it);
  return w.build();
}
export function buildStringtableBlob(db: Db): Uint8Array {
  const rows = db.raw.query<{ id: number; text: string }, []>(
    "SELECT id,text FROM string_table ORDER BY id").all();
  const w = new SmartStreamWriter().u16(rows.length);
  for (const r of rows) w.u32(r.id).string(r.text);
  return w.build();
}
export function buildPackagemapBlob(db: Db): Uint8Array {
  const rows = db.raw.query<{ package_id: number; a: number; b: number; c: number }, []>(
    "SELECT * FROM package_map ORDER BY package_id").all();
  const w = new SmartStreamWriter().u16(rows.length);
  for (const r of rows) w.u32(r.package_id).u32(r.a).u32(r.b).u32(r.c);
  return w.build();
}
/** Dynamic single ShopItem (recv255/257, sub_5915C1): record without count. */
export function buildDynamicShopItemBlob(it: ShopItem): Uint8Array {
  const w = new SmartStreamWriter();
  writeShopItemRecord(w, it);
  return w.build();
}
/** Adler-32 variant with init 0 (docs/05 §5 sub_658610). */
export function adler32Variant(data: Uint8Array): number {
  let a = 0, b = 0;
  for (const byte of data) { a = (a + byte) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}
export function tableAdlers(db: Db): { fxstock: number; stringtable: number; packagemap: number } {
  ensureShopSchema(db);
  return {
    fxstock: adler32Variant(buildFxstockBlob(db)),
    stringtable: adler32Variant(buildStringtableBlob(db)),
    packagemap: adler32Variant(buildPackagemapBlob(db)),
  };
}

// --- wallet / currency -------------------------------------------------------

export function ensureWallet(db: Db, characterId: number): Wallet {
  db.raw.query("INSERT OR IGNORE INTO wallet (character_id,cash) VALUES (?,10000)").run(characterId);
  db.raw.query("INSERT OR IGNORE INTO market_bank (character_id) VALUES (?)").run(characterId);
  const r = db.raw.query<{ cash: number; wp: number; premium_until_ms: number | null }, [number]>(
    "SELECT cash,wp,premium_until_ms FROM wallet WHERE character_id=?").get(characterId)!;
  return { characterId, cash: r.cash, wp: r.wp, premiumUntilMs: r.premium_until_ms };
}
export function lucciOf(db: Db, characterId: number): number {
  return db.raw.query<{ lucci: number }, [number]>(
    "SELECT lucci FROM characters WHERE id=?").get(characterId)?.lucci ?? 0;
}
export function marketBankOf(db: Db, characterId: number): number {
  ensureWallet(db, characterId);
  return db.raw.query<{ lucci: number }, [number]>(
    "SELECT lucci FROM market_bank WHERE character_id=?").get(characterId)?.lucci ?? 0;
}
function ledger(db: Db, characterId: number, currency: string, delta: number,
  balanceAfter: number, reason: string, refId: number | null): void {
  db.raw.query(`INSERT INTO currency_ledger (character_id,currency,delta,balance_after,reason,ref_id)
    VALUES (?,?,?,?,?,?)`).run(characterId, currency, delta, balanceAfter, reason, refId);
}
/** Debit inside caller's transaction; false (no write) when insufficient. */
export function debit(db: Db, characterId: number, currencyType: number,
  amount: number, reason: string, refId: number | null): boolean {
  if (amount <= 0) return true;
  if (currencyType === 0) {
    ensureWallet(db, characterId);
    const r = db.raw.query<{ cash: number }, [number, number, number]>(
      "UPDATE wallet SET cash=cash-? WHERE character_id=? AND cash>=? RETURNING cash")
      .get(amount, characterId, amount);
    if (!r) return false;
    ledger(db, characterId, "cash", -amount, r.cash, reason, refId);
  } else {
    const r = db.raw.query<{ lucci: number }, [number, number, number]>(
      "UPDATE characters SET lucci=lucci-? WHERE id=? AND lucci>=? RETURNING lucci")
      .get(amount, characterId, amount);
    if (!r) return false;
    ledger(db, characterId, "lucci", -amount, r.lucci, reason, refId);
  }
  return true;
}
export function credit(db: Db, characterId: number, currency: "cash" | "lucci" | "wp" | "market",
  amount: number, reason: string, refId: number | null): number {
  if (currency === "lucci") {
    const r = db.raw.query<{ lucci: number }, [number, number]>(
      "UPDATE characters SET lucci=lucci+? WHERE id=? RETURNING lucci").get(amount, characterId);
    const bal = r?.lucci ?? 0; ledger(db, characterId, currency, amount, bal, reason, refId); return bal;
  }
  ensureWallet(db, characterId);
  if (currency === "market") {
    const r = db.raw.query<{ lucci: number }, [number, number]>(
      "UPDATE market_bank SET lucci=lucci+? WHERE character_id=? RETURNING lucci").get(amount, characterId);
    const bal = r?.lucci ?? 0; ledger(db, characterId, currency, amount, bal, reason, refId); return bal;
  }
  const col = currency === "cash" ? "cash" : "wp";
  const r = db.raw.query<Record<string, number>, [number, number]>(
    `UPDATE wallet SET ${col}=${col}+? WHERE character_id=? RETURNING ${col}`).get(amount, characterId);
  const bal = r?.[col] ?? 0; ledger(db, characterId, currency, amount, bal, reason, refId); return bal;
}

// --- inventory ---------------------------------------------------------------

type InvRow = { id: number; character_id: number; user_item_id: number; shop_item_id: number;
  equip_slot: number; quantity: number; custom_text: string; expires_at_ms: number | null; state_flag: number };
const toInv = (r: InvRow): InventoryRow => ({
  id: r.id, characterId: r.character_id, userItemId: r.user_item_id,
  shopItemId: r.shop_item_id, equipSlot: r.equip_slot, quantity: r.quantity,
  customText: r.custom_text, expiresAtMs: r.expires_at_ms, stateFlag: r.state_flag,
});
export function inventoryOf(db: Db, characterId: number): InventoryRow[] {
  return db.raw.query<InvRow, [number]>(
    "SELECT * FROM inventory WHERE character_id=? ORDER BY id").all(characterId).map(toInv);
}
export function findInventory(db: Db, characterId: number, anyId: number): InventoryRow | null {
  const r = db.raw.query<InvRow, [number, number, number, number]>(
    `SELECT * FROM inventory WHERE character_id=? AND (id=? OR user_item_id=? OR shop_item_id=?)
     ORDER BY id LIMIT 1`).get(characterId, anyId, anyId, anyId);
  return r ? toInv(r) : null;
}
/** Grant (or stack/extend) an item; returns expiry ms or null if permanent. */
export function grantItem(db: Db, characterId: number, item: ShopItem,
  quantity = 1, customText = ""): number | null {
  const userItemId = item.userItemId || item.shopItemId;
  const expires = item.periodDays > 0 ? Date.now() + item.periodDays * 86400000 : null;
  const existing = db.raw.query<InvRow, [number, number]>(
    "SELECT * FROM inventory WHERE character_id=? AND user_item_id=?").get(characterId, userItemId);
  if (existing) {
    const newExpiry = expires === null ? null
      : Math.max(existing.expires_at_ms ?? 0, Date.now()) + item.periodDays * 86400000;
    db.raw.query("UPDATE inventory SET quantity=quantity+?, expires_at_ms=?, shop_item_id=? WHERE id=?")
      .run(quantity, newExpiry, item.shopItemId, existing.id);
    return newExpiry;
  }
  db.raw.query(`INSERT INTO inventory (character_id,user_item_id,shop_item_id,quantity,custom_text,expires_at_ms)
    VALUES (?,?,?,?,?,?)`).run(characterId, userItemId, item.shopItemId, quantity, customText, expires);
  return expires;
}
/** Apply non-inventory category effects (100 Lucci/101 Exp/17 WP/9 premium). */
export function applyCategoryEffect(db: Db, characterId: number, item: ShopItem): number | null {
  ensureWallet(db, characterId);
  if (item.category === 100) { credit(db, characterId, "lucci", item.pieceCount, "buy-lucci-pack", item.shopItemId); return null; }
  if (item.category === 17) { credit(db, characterId, "wp", item.pieceCount, "buy-wp", item.shopItemId); return null; }
  if (item.category === 101) { ledger(db, characterId, "exp", item.pieceCount, item.pieceCount, "buy-exp", item.shopItemId); return null; }
  if (item.category === 9) {
    const until = Date.now() + Math.max(1, item.periodDays) * 86400000;
    db.raw.query("UPDATE wallet SET premium_until_ms=? WHERE character_id=?").run(until, characterId);
    return until;
  }
  return grantItem(db, characterId, item);
}

export type BuyResult =
  | { ok: true; expiresAtMs: number | null; orderId: number }
  | { ok: false; code: number }; // recv199 result code

/** Atomic purchase/gift: debit + grant + order in one transaction.
 *  Codes (family04 recv199): 1 ErrorBuying (unknown/not purchasable),
 *  5 ErrorBuying (insufficient balance, A-SHOP-ERR), 16 CannotPresentFor. */
export function buyItem(db: Db, buyerId: number, shopItemId: number,
  opts: { recipientId?: number; kind?: string; detail?: string; free?: boolean } = {}): BuyResult {
  ensureShopSchema(db);
  const item = getShopItem(db, shopItemId);
  if (!item || !item.purchasable) return { ok: false, code: 1 };
  const recipientId = opts.recipientId ?? buyerId;
  let result: BuyResult = { ok: false, code: 1 };
  db.raw.transaction(() => {
    if (!opts.free && !debit(db, buyerId, item.currencyType, item.salePrice, opts.kind ?? "buy", shopItemId)) {
      result = { ok: false, code: 5 }; return;
    }
    const expires = applyCategoryEffect(db, recipientId, item);
    const row = db.raw.query<{ id: number }, [number, number, string, number, number, number, string]>(
      `INSERT INTO orders (character_id,shop_item_id,kind,price,currency_type,recipient_character_id,detail)
       VALUES (?,?,?,?,?,?,?) RETURNING id`)
      .get(buyerId, shopItemId, opts.kind ?? "buy", opts.free ? 0 : item.salePrice,
        item.currencyType, recipientId, opts.detail ?? "");
    result = { ok: true, expiresAtMs: expires, orderId: row?.id ?? 0 };
  })();
  return result;
}

export function findCharacterByNameOrAccount(db: Db, name: string):
  { id: number; name: string; level: number } | null {
  const r = db.raw.query<{ id: number; name: string; level: number }, [string, string]>(
    `SELECT c.id,c.name,c.level FROM characters c JOIN accounts a ON a.id=c.account_id
     WHERE lower(c.name)=lower(?) OR lower(a.username)=lower(?) ORDER BY c.id LIMIT 1`)
    .get(name, name);
  return r ?? null;
}
export function characterById(db: Db, id: number): { id: number; name: string; level: number } | null {
  return db.raw.query<{ id: number; name: string; level: number }, [number]>(
    "SELECT id,name,level FROM characters WHERE id=?").get(id) ?? null;
}
