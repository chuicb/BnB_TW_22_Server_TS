// Social feature module: login completion, lobby/room long tail, chat,
// whisper/shout, guild emblem, exchange ask, SMS, couple, slash commands.
// Layouts follow bnb-reverse families/01, 02, 05 + semantics_01/02/05 JSON
// (Taiwan v22: region mask 8, locale != 128, china-only layouts tolerated
// but not answered as china). Blocked/unknown semantics use a minimal legal
// value and are tagged A-SOCIAL-* inline; see SOCIAL_ASSUMPTIONS below.
//
// DISPATCH REQUIREMENT (coordinator): this module must run BEFORE core
// handlers.ts for opcodes 2, 6, 11, 16, 22, 31, 64 and fall through when
// handleSocial returns false. 2/11/31 are a pre-login intercept only
// (already-logged-in recv4 result 2 / banned result 4); on false core does
// the real login. 6 kicks the stale session on channel move, then falls
// through. 16/22/64 replace the core versions (blocklist+curse filtering,
// real user-list entries). Every other opcode here is unhandled by core.
import type { Db } from "../db/database.ts";
import { log } from "../log.ts";
import { PacketReader } from "../protocol/codec.ts";
import {
  broadcastLobby,
  broadcastRoom,
  findSessionByCharacter,
  findSessionByName,
  moduleState,
  readerFor,
  roomOf,
  type Context,
  type ModuleHandler,
} from "./context.ts";
import type { Session } from "./session.ts";

export const SOCIAL_OPCODES: readonly number[] = [
  // login completion (+ pre-login intercept 2/6/11/31, fall-through)
  2, 3, 4, 6, 10, 11, 12, 29, 31, 32, 33, 34, 35, 36, 37, 38, 46, 47, 78,
  // lobby / room long tail (64 replaces core empty user page)
  21, 64, 91, 92, 94, 95, 96, 99, 282, 294, 301,
  // chat / guild / social (16/22 replace core chat)
  16, 20, 22, 27, 28, 70, 72, 97, 297, 298, 299, 300, 302, 304, 305, 306,
  322, 337,
];

export const SOCIAL_ASSUMPTIONS: readonly string[] = [
  "A-SOCIAL-CHECKID recv5: u8 result (0 ok / 1 already / 2 invalid) + u8 ok-flag; code mapping unproved (families/01 recv5).",
  "A-SOCIAL-REGISTER send4 Taiwan layout parsed tolerantly (u8 mode, strings..., u8 tail); strings[1] assumed password, absent => password=id; recv6 u8 result (0 ok/1 already/2 invalid)+u8 ok-flag.",
  "A-SOCIAL-BAN recv4 result4 tail: u8 discard + u16 month + u16 day (region-64 order swap absent in Taiwan); permanent ban = 0,0.",
  "A-SOCIAL-10 send10 with no account string uses the pending login attempt recorded by the 2/11/31 intercept; kicked session gets no notice packet (none identified), socket is closed.",
  "A-SOCIAL-34/35/29/46/32/33/37/38: pairing unknown/none observed; request audited (hashed), no reply invented. 33 is china login variant, not authenticated on Taiwan profile.",
  "A-SOCIAL-36 change-password requires the session already authenticated as that account (send36 carries no old password in the docs); reply recv231 u8 success (02 pairs 231 with send84, conflict noted).",
  "A-SOCIAL-47 real-name: recv62 u8 0 ok / 1 error; serial stored only as SHA-256 hash; no external SSN verification exists.",
  "A-SOCIAL-78 same-channel reselect: stage=lobby + recv82 room entries re-sent; exact server expectation unproved (gapfill).",
  "A-SOCIAL-USERPAGE recv69 page size 11 (mirrors recv66 11 slots); entry = CUser deserializer shape string,u8 grade,u8,u32 characterId,u16 level,u32 guild,u32 roomId,u32 channelType,u32,u8,u16x4, field mapping inferred.",
  "A-SOCIAL-INVITE recv25 string = inviter name, no locale-128 tail on Taiwan; invite failure has no known error packet, inviter gets a recv21 system notice.",
  "A-SOCIAL-KICK recv111: 0=vote started (requester), 1=processed (voters), 2=banned+string, 3=cannot ban+string; kicked target recv103 i8 slot+u32 characterId+u8 source, remaining occupants recv103 prepare u16+i8 (core leave shape). Vote passes on strict majority of eligible voters; <=2 occupants kicks immediately.",
  "A-SOCIAL-94 send94: families/02 (user lookup/whisper target, invite dialog) vs families/05 (set room title -> recv114) conflict; online-name match = whisper-target record, otherwise chief in room = room title + recv114 broadcast.",
  "A-SOCIAL-95 recv115 prepare variant (+u8 tail) when sender stage=room, chatting variant otherwise; extra u8 = 0.",
  "A-SOCIAL-96/99 recv108/121 echo slot value / item triples to the room; triple semantics unknown.",
  "A-SOCIAL-282/294/302 signal opcodes: recorded, no reply (pairing unknown). A-SOCIAL-301 channel-info answered with recv12 status (u16 count=1, i16 0) only, never recv10 (would overwrite client channel cache).",
  "A-SOCIAL-CHAT21 recv21 string+u8 highlight (game-stage shape; chat-stage conditional second string only after '//' prefix, which we never send); text not sender-prefixed, matching core, calibration pending.",
  "A-SOCIAL-WHISPER recv23 preformatted 'name : text'; sender echo recv23; offline/blocked => recv24 u8 0 + string target (NotInSameChannel shape).",
  "A-SOCIAL-EXCHANGE recv73 subtypes: 0 ask+string+u8, 1 accepted+string, 2 rejected+string, 4 no-slot (offline); subtype mapping beyond 0/4-7 unproved.",
  "A-SOCIAL-SHOUT recv77 u8 kind = send72 speaker type; no speaker-item consumption (inventory is another module).",
  "A-SOCIAL-EMBLEM recv33 size 0 when no emblem blob stored for the guild id (guild membership itself is nmco3-boundary, stub).",
  "A-SOCIAL-SMS box 0=received 1=sent; delete-one->recv244, delete-all->recv245 (pairing unknown); recv243 first u8=15 always; no lucci cost (code 17 never sent); mailbox-full at 20 inbox rows.",
  "A-SOCIAL-COUPLE 304 delivery via recv23 (receiving opcode unproved); 305 accept -> recv252 result 12 both sides, reject -> recv253 result 14; 306 -> recv254 to partner and sender. Proposal creation has no in-scope opcode: proposeCouple() is the interface for the owning module.",
  "A-SOCIAL-322 dialog reply stored as report-like record only (families/05: NOT proved to be report; nmco3 boundary). A-SOCIAL-337 slash commands block/unblock/where/who/help answered via recv21 notice; server command set unknown.",
  "A-SOCIAL-NMCO friend list/session/guild management/report have no main-socket opcode (families/05 section 3): stubbed via block list + audit tables only, no invented packets.",
];

const ENC_KEY_ACCOUNT = 0x11223344;
const ENC_KEY_PASSWORD = 0x44332211;
const ENC_KEY_ALT = 0xaabbccdd;
const USER_PAGE_SIZE = 11;
const SMS_MAX_BYTES = 200;
const SMS_BOX_LIMIT = 20;

interface BanVote {
  roomId: number;
  targetCharacterId: number;
  targetName: string;
  requesterSessionId: number;
  eligible: Set<number>;
  votes: Map<number, boolean>;
}

interface SocialState {
  ensured: boolean;
  /** Usernames from the last login attempt per session (for send 10). */
  pendingLogin: Map<number, string[]>;
  /** Dual-login second-player account ids per session. */
  secondAccounts: Map<number, number[]>;
  whisperTarget: Map<number, string>;
  invites: Map<number, { roomId: number; inviterName: string }>;
  banVotes: Map<number, BanVote>;
  /** roomId:characterId bans recorded on kick (core join does not check). */
  roomBans: Set<string>;
  exchangePending: Map<number, string>;
  coupleProposals: Map<
    number,
    { proposerSessionId: number; proposerName: string; slot: number }
  >;
  practiceSlots: Map<string, number>;
}

function state(ctx: Context): SocialState {
  const s = moduleState<SocialState>(ctx, "social", () => ({
    ensured: false,
    pendingLogin: new Map(),
    secondAccounts: new Map(),
    whisperTarget: new Map(),
    invites: new Map(),
    banVotes: new Map(),
    roomBans: new Set(),
    exchangePending: new Map(),
    coupleProposals: new Map(),
    practiceSlots: new Map(),
  }));
  if (!s.ensured) {
    ensureSocialTables(ctx.db);
    s.ensured = true;
  }
  return s;
}

export function ensureSocialTables(db: Db): void {
  db.raw.exec(`
CREATE TABLE IF NOT EXISTS social_bans (
  username TEXT PRIMARY KEY,
  until_ms INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS social_blocks (
  blocker_character_id INTEGER NOT NULL,
  blocked_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (blocker_character_id, blocked_name)
);
CREATE TABLE IF NOT EXISTS social_curse_words (
  word TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS social_sms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_name TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  read_flag INTEGER NOT NULL DEFAULT 0,
  deleted_by_sender INTEGER NOT NULL DEFAULT 0,
  deleted_by_recipient INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS social_couples (
  character_name TEXT PRIMARY KEY,
  partner_name TEXT NOT NULL,
  slot INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS social_guild_emblems (
  guild_id INTEGER PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  image BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS social_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS social_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opcode INTEGER NOT NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  detail_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS social_realname (
  account_username TEXT PRIMARY KEY,
  name_hash TEXT NOT NULL,
  serial_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);
}

function sha256(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex");
}

function audit(ctx: Context, opcode: number, actor: string, detail: string): void {
  ctx.db.raw
    .query("INSERT INTO social_audit (opcode, actor_name, detail_hash) VALUES (?, ?, ?)")
    .run(opcode, actor, sha256(detail));
}

/** Admin interface: ban an account until a timestamp (null = permanent). */
export function setAccountBan(
  ctx: Context,
  username: string,
  untilMs: number | null,
  reason = "",
): void {
  state(ctx);
  ctx.db.raw
    .query(
      `INSERT INTO social_bans (username, until_ms, reason) VALUES (?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET until_ms=excluded.until_ms, reason=excluded.reason`,
    )
    .run(username, untilMs, reason);
}

export function clearAccountBan(ctx: Context, username: string): void {
  state(ctx);
  ctx.db.raw.query("DELETE FROM social_bans WHERE username = ?").run(username);
}

/** Curse-filter interface: words live in social_curse_words (seed/admin). */
export function addCurseWord(ctx: Context, word: string): void {
  state(ctx);
  if (word) ctx.db.raw.query("INSERT OR IGNORE INTO social_curse_words (word) VALUES (?)").run(word);
}

export function filterCurseText(text: string, words: readonly string[]): string {
  let out = text;
  for (const word of words) {
    if (!word) continue;
    out = out.split(word).join("*".repeat(Math.max(3, word.length)));
  }
  return out;
}

function curseWords(ctx: Context): string[] {
  return ctx.db.raw
    .query<{ word: string }, []>("SELECT word FROM social_curse_words")
    .all()
    .map((r) => r.word);
}

function filtered(ctx: Context, text: string): string {
  return filterCurseText(text, curseWords(ctx));
}

export function blockUser(ctx: Context, blockerCharacterId: number, blockedName: string): void {
  state(ctx);
  ctx.db.raw
    .query("INSERT OR IGNORE INTO social_blocks (blocker_character_id, blocked_name) VALUES (?, ?)")
    .run(blockerCharacterId, blockedName.toLowerCase());
}

export function unblockUser(ctx: Context, blockerCharacterId: number, blockedName: string): void {
  state(ctx);
  ctx.db.raw
    .query("DELETE FROM social_blocks WHERE blocker_character_id = ? AND blocked_name = ?")
    .run(blockerCharacterId, blockedName.toLowerCase());
}

function isBlockedBy(ctx: Context, recipient: Session, senderName: string): boolean {
  if (recipient.characterId === null) return false;
  const row = ctx.db.raw
    .query<{ n: number }, [number, string]>(
      "SELECT COUNT(*) AS n FROM social_blocks WHERE blocker_character_id = ? AND blocked_name = ?",
    )
    .get(recipient.characterId, senderName.toLowerCase());
  return (row?.n ?? 0) > 0;
}

// --- name / session resolution ---------------------------------------------

function characterRowByName(
  ctx: Context,
  name: string,
): { id: number; account_id: number; name: string; level: number; grade: number } | null {
  return ctx.db.raw
    .query<
      { id: number; account_id: number; name: string; level: number; grade: number },
      [string]
    >("SELECT id, account_id, name, level, grade FROM characters WHERE lower(name) = lower(?)")
    .get(name);
}

/** Canonical character name for a character name or account username. */
function canonicalName(ctx: Context, name: string): string | null {
  const ch = characterRowByName(ctx, name);
  if (ch) return ch.name;
  const acc = ctx.db.findAccount(name);
  if (acc) return ctx.db.charactersOf(acc.id)[0]?.name ?? acc.username;
  return null;
}

function findOnlineByName(ctx: Context, name: string): Session | undefined {
  const direct = findSessionByName(ctx, name);
  if (direct) return direct;
  const ch = characterRowByName(ctx, name);
  if (ch) return findSessionByCharacter(ctx, ch.id);
  const acc = ctx.db.findAccount(name);
  if (acc) {
    for (const s of ctx.sessions.values()) if (s.accountId === acc.id) return s;
  }
  return undefined;
}

function notice(session: Session, text: string): void {
  // A-SOCIAL-INVITE-FAIL / A-SOCIAL-337: system feedback via recv21.
  session.sendGame(21, (w) => w.string(text).u8(1));
}

/** Remove a session from its room, mirroring core leaveRoom notifications. */
function removeFromRoom(ctx: Context, target: Session): void {
  const room = roomOf(ctx, target);
  if (!room) return;
  const slot = room.remove(target.id);
  target.roomId = null;
  target.slot = null;
  if (target.stage === "room" || target.stage === "game") target.stage = "lobby";
  ctx.db.upsertSlot(room.id, Math.max(0, slot), null, false, 0);
  ctx.db.bindSession(target.dbSessionId, target.accountId, target.characterId, null, null);
  if (slot >= 0) broadcastRoom(ctx, room, 103, (w) => w.u16(0).i8(slot));
  if (room.currentPlayers === 0) {
    ctx.rooms.remove(room.id);
    ctx.db.closeRoom(room.id);
    broadcastLobby(ctx, 86, (w) => w.u16(room.listIndex).u32(room.sessionId));
  } else {
    for (const s of ctx.sessions.values()) {
      if (s.stage === "lobby") {
        s.sendGame(85, (w) => w.u16(room.listIndex).u32(room.sessionId).u8(0x04).u8(room.currentPlayers));
      }
    }
  }
}

function disconnectSession(ctx: Context, target: Session, reason: string): void {
  removeFromRoom(ctx, target);
  ctx.sessions.delete(target.id);
  ctx.db.closeSession(target.dbSessionId);
  target.close();
  log.info("social disconnect", { session: target.id, reason });
}

/** Tolerant string-list parse for variant layouts (send 4/10). */
function readRemainingStrings(r: PacketReader): { strings: string[]; tail: number[] } {
  const strings: string[] = [];
  const tail: number[] = [];
  while (r.remaining > 0) {
    if (r.remaining === 1) {
      tail.push(r.u8());
      break;
    }
    const before = r.cursor;
    const len = r.u16();
    if (len > 0 && len <= r.remaining) {
      r.cursor = before;
      strings.push(r.string());
    } else {
      r.cursor = before;
      tail.push(r.u8());
    }
  }
  return { strings, tail };
}

// --- login completion --------------------------------------------------------

interface Credential {
  username: string;
  password: string;
}

function parseCredentials(opcode: number, payload: Uint8Array): Credential[] {
  const r = readerFor(payload);
  if (opcode === 11) {
    const gi = r.encString(ENC_KEY_ACCOUNT);
    const password = r.encString(ENC_KEY_ALT);
    return [{ username: gi.startsWith("GI=") ? gi.slice(3) : gi, password }];
  }
  const count = Math.min(2, r.u8());
  const creds: Credential[] = [];
  for (let i = 0; i < count; i++) {
    creds.push({
      username: r.encString(ENC_KEY_ACCOUNT),
      password: r.encString(ENC_KEY_PASSWORD),
    });
  }
  return creds;
}

function isOnlineAccount(ctx: Context, s: SocialState, accountId: number, exceptId: number): boolean {
  for (const other of ctx.sessions.values()) {
    if (other.id === exceptId) continue;
    if (other.accountId === accountId && other.stage !== "connected" && other.stage !== "login") {
      return true;
    }
    if ((s.secondAccounts.get(other.id) ?? []).includes(accountId)) return true;
  }
  return false;
}

/**
 * Pre-login intercept for send 2/11/31. Returns true when answered here
 * (already-logged-in result 2 / banned result 4); false falls through to
 * core login. Only intercepts after password verification, so wrong
 * passwords still get core's result 1.
 */
async function preLogin(
  ctx: Context,
  session: Session,
  opcode: number,
  payload: Uint8Array,
): Promise<boolean> {
  const s = state(ctx);
  const creds = parseCredentials(opcode, payload);
  if (creds.length === 0) return false;
  s.pendingLogin.set(session.id, creds.map((c) => c.username));
  const accountIds: number[] = [];
  for (const cred of creds) {
    const account = ctx.db.findAccount(cred.username);
    if (!account) return false;
    if (!(await ctx.db.verifyPassword(account, cred.password))) return false;
    accountIds.push(account.id);
    const ban = ctx.db.raw
      .query<{ until_ms: number | null }, [string]>(
        "SELECT until_ms FROM social_bans WHERE username = ?",
      )
      .get(account.username);
    if (ban && (ban.until_ms === null || ban.until_ms > Date.now())) {
      // recv4 result 4 + u8 discard + u16 + u16 forbidden-until fields
      // (families/01 recv4 field 13; Taiwan mask 8 => no region-64 swap).
      const until = ban.until_ms === null ? null : new Date(ban.until_ms);
      session.sendGame(4, (w) =>
        w.u8(4).u8(0).u16(until ? until.getMonth() + 1 : 0).u16(until ? until.getDate() : 0),
      );
      log.info("login banned", { session: session.id, username: account.username });
      return true;
    }
    if (isOnlineAccount(ctx, s, account.id, session.id)) {
      // recv4 result 2 = already logged in; client confirms -> send 10.
      session.sendGame(4, (w) => w.u8(2));
      log.info("login already online", { session: session.id, username: account.username });
      return true;
    }
  }
  if (accountIds.length > 1) s.secondAccounts.set(session.id, accountIds.slice(1));
  return false;
}

/** send 6 pre-step: channel move kicks the stale session, then core runs. */
function preEnterChannel(ctx: Context, session: Session, payload: Uint8Array): boolean {
  const r = readerFor(payload);
  const count = r.u8();
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    names.push(r.string());
    r.u32();
  }
  for (const name of names) {
    const account = ctx.db.findAccount(name);
    if (!account) continue;
    for (const other of [...ctx.sessions.values()]) {
      if (other.id !== session.id && other.accountId === account.id) {
        disconnectSession(ctx, other, "channel-move");
      }
    }
  }
  return false;
}

function handleDisconnectRequest(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const { strings } = readRemainingStrings(r);
  const names =
    strings.length > 0
      ? strings
      : (s.pendingLogin.get(session.id) ?? (session.characterName ? [session.characterName] : []));
  let kicked = 0;
  for (const name of names) {
    const account = ctx.db.findAccount(name);
    for (const other of [...ctx.sessions.values()]) {
      if (other.id === session.id) continue;
      const match =
        (account !== null && other.accountId === account.id) ||
        other.characterName.toLowerCase() === name.toLowerCase();
      if (match) {
        disconnectSession(ctx, other, "send10-confirm");
        kicked++;
      }
    }
  }
  s.pendingLogin.delete(session.id);
  if (kicked === 0 && names.length > 0 && session.accountId !== null) {
    // A-SOCIAL-10: no other session matched; treat as self logout variant.
    const selfMatch = names.some(
      (n) => n.toLowerCase() === session.characterName.toLowerCase(),
    );
    if (selfMatch) disconnectSession(ctx, session, "send10-self");
  }
  log.info("disconnect request", { session: session.id, names, kicked });
}

const ID_PATTERN = /^[^\s]{1,24}$/;

function handleCheckId(ctx: Context, session: Session, r: PacketReader): void {
  const id = r.string();
  if (r.remaining > 0) r.u8(); // variant check-mode/player-index (unknown)
  const taken = ctx.db.findAccount(id) !== null || characterRowByName(ctx, id) !== null;
  const result = !ID_PATTERN.test(id) ? 2 : taken ? 1 : 0;
  // recv5: u8 result + u8 ok-flag (A-SOCIAL-CHECKID).
  session.sendGame(5, (w) => w.u8(result).u8(result === 0 ? 1 : 0));
}

async function handleRegister(ctx: Context, session: Session, r: PacketReader): Promise<void> {
  const mode = r.u8();
  const { strings } = readRemainingStrings(r);
  const id = strings[0] ?? "";
  // A-SOCIAL-REGISTER: strings[1] is the password (china 5-string variant
  // keeps the same head); absent password falls back to the id itself.
  const password = strings[1] && strings[1].length > 0 ? strings[1] : id;
  const reply = (result: number): void =>
    session.sendGame(6, (w) => w.u8(result).u8(result === 0 ? 1 : 0));
  if (!ID_PATTERN.test(id) || password.length === 0) {
    reply(2);
    return;
  }
  if (ctx.db.findAccount(id) !== null) {
    reply(1);
    return;
  }
  const account = await ctx.db.createAccount(id, password);
  let charName = id;
  for (let n = 2; characterRowByName(ctx, charName) !== null; n++) charName = `${id}_${n}`;
  ctx.db.createCharacter(account.id, charName);
  audit(ctx, 4, id, JSON.stringify({ mode, fieldCount: strings.length }));
  log.info("registered", { session: session.id, username: id, character: charName });
  reply(0);
}

async function handleChangePassword(
  ctx: Context,
  session: Session,
  r: PacketReader,
): Promise<void> {
  const id = r.string();
  const newPassword = r.string();
  if (r.remaining > 0) r.u8(); // flag, unknown
  const account = ctx.db.findAccount(id);
  // A-SOCIAL-36: no old-password field is documented, so only an already
  // authenticated session for this account may change the password.
  const authorized =
    account !== null && session.accountId === account.id && newPassword.length > 0;
  if (authorized && account) {
    const hash = await Bun.password.hash(newPassword);
    ctx.db.raw.query("UPDATE accounts SET password_hash = ? WHERE id = ?").run(hash, account.id);
    log.info("password changed", { session: session.id, username: id });
  }
  session.sendGame(231, (w) => w.u8(authorized ? 1 : 0));
}

function handleLoginLongTail(
  ctx: Context,
  session: Session,
  opcode: number,
  r: PacketReader,
): boolean {
  switch (opcode) {
    case 12: {
      // System-info report: u8 success; on success 5 strings + u32 hash +
      // u32 elapsed. Stored hashed only; no reply observed.
      const ok = r.u8();
      const fields: string[] = [];
      let elapsed = 0;
      if (ok !== 0) {
        for (let i = 0; i < 5 && r.remaining > 0; i++) fields.push(r.string());
        if (r.remaining >= 4) r.u32();
        if (r.remaining >= 4) elapsed = r.u32();
      }
      audit(ctx, 12, session.characterName, JSON.stringify({ ok, fields, elapsed }));
      return true;
    }
    case 29: // three strings, purpose unknown
    case 46: {
      // four strings, purpose unknown
      const { strings } = readRemainingStrings(r);
      audit(ctx, opcode, session.characterName, JSON.stringify(strings));
      return true;
    }
    case 32: {
      // China account-list reply to recv41: u8 count + (string,string,u8,u32)*
      const count = r.u8();
      const names: string[] = [];
      for (let i = 0; i < count && r.remaining > 0; i++) {
        names.push(r.string());
        r.string();
        r.u8();
        r.u32();
      }
      audit(ctx, 32, session.characterName, JSON.stringify(names));
      return true;
    }
    case 33: {
      // China login/register continuation of recv42. Taiwan profile does
      // not authenticate here (A-SOCIAL-33); parse tolerantly and audit.
      const mode = r.u8();
      const subMode = r.u8();
      const usernames: string[] = [];
      while (r.remaining > 0) {
        const before = r.cursor;
        usernames.push(r.encString(ENC_KEY_ACCOUNT));
        r.encString(ENC_KEY_PASSWORD);
        if (r.remaining > 0) r.string();
        if (r.remaining > 0) r.string();
        if (r.remaining > 0) r.u8();
        if (r.cursor === before) break;
      }
      audit(ctx, 33, session.characterName, JSON.stringify({ mode, subMode, usernames }));
      return true;
    }
    case 34: {
      // Find-id: u8 kind (0 id / 1 ptid) + string value. No recv pairing
      // identified statically; audited, no invented reply (A-SOCIAL-34).
      const kind = r.u8();
      const value = r.string();
      audit(ctx, 34, session.characterName, JSON.stringify({ kind, value }));
      log.info("find id request", { session: session.id, kind });
      return true;
    }
    case 35: {
      // Account recovery: 7 strings + u8 flag interleaved (families/01).
      // Field labels unknown and possibly sensitive: hash-audit only, no
      // password reset on unknown semantics (A-SOCIAL-35).
      const fields: string[] = [];
      for (let i = 0; i < 5; i++) fields.push(r.string());
      const flag = r.u8();
      fields.push(r.string(), r.string());
      audit(ctx, 35, session.characterName, JSON.stringify({ fields, flag }));
      return true;
    }
    case 37: {
      const a = r.u8();
      const b = r.u32();
      audit(ctx, 37, session.characterName, JSON.stringify({ a, b }));
      return true;
    }
    case 38: {
      // Session/channel state report after recv0 re-handshake:
      // u8,u8,[string,u32],u8,u32 qmark adler (conditional middle).
      const a = r.u8();
      const b = r.u8();
      let text = "";
      let value = 0;
      if (r.remaining > 6) {
        text = r.string();
        value = r.u32();
      }
      const c = r.remaining > 0 ? r.u8() : 0;
      const adler = r.remaining >= 4 ? r.u32() : 0;
      audit(ctx, 38, session.characterName, JSON.stringify({ a, b, text, value, c, adler }));
      return true;
    }
    case 47: {
      // Real-name/serial check -> recv62 u8 (nonzero = error).
      const name = r.string();
      const serial = r.string();
      const ok = name.length > 0 && serial.length > 0;
      if (ok) {
        ctx.db.raw
          .query(
            `INSERT INTO social_realname (account_username, name_hash, serial_hash)
             VALUES (?, ?, ?)
             ON CONFLICT(account_username) DO UPDATE SET
               name_hash=excluded.name_hash, serial_hash=excluded.serial_hash`,
          )
          .run(session.characterName || name, sha256(name), sha256(serial));
      }
      session.sendGame(62, (w) => w.u8(ok ? 0 : 1));
      return true;
    }
    case 78: {
      // Same-channel reselect signal (gapfill): re-enter lobby list.
      if (session.accountId !== null && session.stage !== "room" && session.stage !== "game") {
        session.stage = "lobby";
      }
      for (const room of ctx.rooms.list()) {
        session.sendGame(82, (w) => {
          w.u16(room.listIndex).u32(room.sessionId).string(room.title);
          w.u8(room.locked ? 1 : 0).u8(room.mode).u8(room.state === "playing" ? 1 : 0);
          w.u16(room.mapId).u8(room.currentPlayers).u8(room.maxPlayers);
          w.u8(0).u32(0).u8(0);
        });
      }
      return true;
    }
    default:
      return false;
  }
}

// --- lobby / room long tail ----------------------------------------------------

function handleUserListPage(ctx: Context, session: Session, r: PacketReader): void {
  const page = r.u16();
  const users = [...ctx.sessions.values()]
    .filter((s) => s.characterId !== null && s.stage !== "connected" && s.stage !== "login")
    .sort((a, b) => a.characterName.localeCompare(b.characterName));
  const slice = users.slice(page * USER_PAGE_SIZE, page * USER_PAGE_SIZE + USER_PAGE_SIZE);
  // recv69: u16 page + u8 count + CUser-shaped entries (sub_4A4FBD
  // deserializer: string,u8,u8,u32,u16,u32,u32,u32,u32,u8,u16,u16,u16,u16).
  session.sendGame(69, (w) => {
    w.u16(page).u8(slice.length);
    for (const user of slice) {
      const ch = user.characterId === null ? null : characterRowByName(ctx, user.characterName);
      w.string(user.characterName).u8(user.grade).u8(0);
      w.u32(user.characterId ?? 0).u16(ch?.level ?? 1);
      w.u32(0); // guild id candidate
      w.u32(user.roomId ?? 0);
      w.u32(user.channelType);
      w.u32(0).u8(0);
      w.u16(0).u16(0).u16(0).u16(0);
    }
  });
}

function handleInvite(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const listIndex = r.u16();
  const sessionId = r.u32();
  const inviteeName = r.string();
  if (r.remaining > 0) r.u8(); // invite kind, chatting variant only
  const room = roomOf(ctx, session) ?? ctx.rooms.get(sessionId);
  const target = findOnlineByName(ctx, inviteeName);
  const fail = (why: string): void => {
    log.info("invite failed", { session: session.id, inviteeName, why });
    notice(session, `Invite failed: ${why}`);
  };
  if (!room) return fail("no room");
  if (!target) return fail("user not online");
  if (target.id === session.id) return fail("cannot invite self");
  if (target.roomId !== null) return fail("user already in a room");
  if (room.state !== "prepare") return fail("room already playing");
  if (room.currentPlayers >= room.maxPlayers) return fail("room full");
  if (isBlockedBy(ctx, target, session.characterName)) return fail("user not online");
  s.invites.set(target.id, { roomId: room.id, inviterName: session.characterName });
  // recv25: u16 room index + u32 session id + string inviter (Taiwan:
  // no locale-128 tail). Accept path is core send76 join.
  target.sendGame(25, (w) =>
    w.u16(room.listIndex || listIndex).u32(room.sessionId).string(session.characterName),
  );
  log.info("invite sent", { from: session.id, to: target.id, room: room.id });
}

function kickFromRoom(ctx: Context, target: Session, source: number): void {
  const room = roomOf(ctx, target);
  if (!room || target.slot === null) return;
  const slot = target.slot;
  const characterId = target.characterId ?? 0;
  state(ctx).roomBans.add(`${room.id}:${characterId}`);
  // Kicked target: recv103 session variant i8 slot + u32 key + u8 source.
  target.sendGame(103, (w) => w.i8(slot).u32(characterId).u8(source));
  removeFromRoom(ctx, target);
}

function handleBanRequest(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const targetCharacterId = r.u32();
  const kind = r.u8();
  const room = roomOf(ctx, session);
  const target = findSessionByCharacter(ctx, targetCharacterId);
  const cannot = (name: string): void =>
    session.sendGame(111, (w) => w.u8(3).string(name));
  if (!room || !target || target.roomId !== room.id || target.id === session.id) {
    cannot(target?.characterName ?? "");
    return;
  }
  const eligible = new Set(
    room
      .occupants()
      .map(({ occupant }) => occupant.sessionId)
      .filter((id) => id !== session.id && id !== target.id),
  );
  if (eligible.size === 0) {
    // Two occupants: no voters, kick immediately (A-SOCIAL-KICK).
    kickFromRoom(ctx, target, kind);
    session.sendGame(111, (w) => w.u8(2).string(target.characterName));
    return;
  }
  s.banVotes.set(targetCharacterId, {
    roomId: room.id,
    targetCharacterId,
    targetName: target.characterName,
    requesterSessionId: session.id,
    eligible,
    votes: new Map(),
  });
  // recv110 vote request to eligible occupants; recv111 subtype 0 to
  // the requester (SendBanMsg).
  for (const id of eligible) {
    ctx.sessions.get(id)?.sendGame(110, (w) => w.u32(targetCharacterId).string(target.characterName));
  }
  session.sendGame(111, (w) => w.u8(0));
  log.info("ban vote started", { room: room.id, target: target.characterName, kind });
}

function handleBanVote(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const targetCharacterId = r.u32();
  const agree = r.u8() !== 0;
  const vote = s.banVotes.get(targetCharacterId);
  if (!vote || !vote.eligible.has(session.id)) return;
  vote.votes.set(session.id, agree);
  const agrees = [...vote.votes.values()].filter(Boolean).length;
  const disagrees = vote.votes.size - agrees;
  const majority = Math.floor(vote.eligible.size / 2) + 1;
  const decided = agrees >= majority || disagrees >= majority || vote.votes.size >= vote.eligible.size;
  if (!decided) return;
  s.banVotes.delete(targetCharacterId);
  const requester = ctx.sessions.get(vote.requesterSessionId);
  const target = findSessionByCharacter(ctx, targetCharacterId);
  if (agrees >= majority && target && target.roomId === vote.roomId) {
    kickFromRoom(ctx, target, 1);
    requester?.sendGame(111, (w) => w.u8(2).string(vote.targetName));
    for (const id of vote.eligible) ctx.sessions.get(id)?.sendGame(111, (w) => w.u8(1));
    log.info("ban vote passed", { target: vote.targetName, agrees, disagrees });
  } else {
    requester?.sendGame(111, (w) => w.u8(3).string(vote.targetName));
    log.info("ban vote failed", { target: vote.targetName, agrees, disagrees });
  }
}

function handleLookupOrTitle(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const text = r.string();
  const target = findOnlineByName(ctx, text);
  if (target && target.id !== session.id) {
    // families/02: user lookup / whisper target record.
    s.whisperTarget.set(session.id, target.characterName);
    log.info("whisper target set", { session: session.id, target: target.characterName });
    return;
  }
  const room = roomOf(ctx, session);
  if (room && session.slot === room.chiefSlot && text.length > 0) {
    // families/05: set room title (<=22 bytes) -> recv114 broadcast.
    room.title = text.slice(0, 22);
    ctx.db.updateRoom(room.id, { title: room.title });
    broadcastRoom(ctx, room, 114, (w) => w.string(room.title));
    return;
  }
  log.info("lookup/title ignored", { session: session.id, text });
}

function handleRoomLongTail(
  ctx: Context,
  session: Session,
  opcode: number,
  r: PacketReader,
): boolean {
  switch (opcode) {
    case 21:
      handleInvite(ctx, session, r);
      return true;
    case 64:
      handleUserListPage(ctx, session, r);
      return true;
    case 91:
      handleBanRequest(ctx, session, r);
      return true;
    case 92:
      handleBanVote(ctx, session, r);
      return true;
    case 94:
      handleLookupOrTitle(ctx, session, r);
      return true;
    case 95: {
      // Slot accessory/emotion: u8 slot,u8,u8,u16 item -> recv115.
      const slot = r.u8();
      const f1 = r.u8();
      const f2 = r.u8();
      const itemId = r.u16();
      const room = roomOf(ctx, session);
      const send = (target: Session): void =>
        target.sendGame(115, (w) => {
          w.u8(slot).u8(f1).u8(f2).u8(0).u16(itemId);
          if (session.stage === "room") w.u8(0); // prepare tail
        });
      if (room) for (const { occupant } of room.occupants()) {
        const target = ctx.sessions.get(occupant.sessionId);
        if (target) send(target);
      }
      else send(session);
      return true;
    }
    case 96: {
      // Practice slot setting: u8 slot,u8 value -> recv108 u8,u16.
      const slot = r.u8();
      const value = r.u8();
      const room = roomOf(ctx, session);
      state(ctx).practiceSlots.set(`${room?.id ?? 0}:${slot}`, value);
      if (room) broadcastRoom(ctx, room, 108, (w) => w.u8(slot).u16(value));
      else session.sendGame(108, (w) => w.u8(slot).u16(value));
      return true;
    }
    case 99: {
      // Slot item list: u8 slot,u16 count,count x (u32,u32,u32) -> recv121.
      const slot = r.u8();
      const count = Math.min(64, r.u16());
      const triples: [number, number, number][] = [];
      for (let i = 0; i < count; i++) triples.push([r.u32(), r.u32(), r.u32()]);
      const room = roomOf(ctx, session);
      const fill = (w: import("../protocol/codec.ts").PacketWriter): void => {
        w.u8(slot).u16(triples.length);
        for (const [a, b, c] of triples) w.u32(a).u32(b).u32(c);
      };
      if (room) broadcastRoom(ctx, room, 121, fill);
      else session.sendGame(121, fill);
      return true;
    }
    case 282: // signal, purpose unknown (prepare/game)
    case 294: // lobby signal, purpose unknown
      log.debug("social signal", { session: session.id, opcode });
      return true;
    case 301:
      // Channel info request: recv12 status only (A-SOCIAL-301).
      session.sendGame(12, (w) => w.u16(1).i16(0));
      return true;
    default:
      return false;
  }
}

// --- chat / guild / social -----------------------------------------------------

function deliverChat(ctx: Context, session: Session, text: string, highlight: number): void {
  const clean = filtered(ctx, text);
  const room = roomOf(ctx, session);
  const recipients = room
    ? room
        .occupants()
        .map(({ occupant }) => ctx.sessions.get(occupant.sessionId))
        .filter((s): s is Session => s !== undefined)
    : [...ctx.sessions.values()].filter(
        (s) => s.stage === "lobby" || s.stage === "channel",
      );
  for (const recipient of recipients) {
    if (recipient.id !== session.id && isBlockedBy(ctx, recipient, session.characterName)) {
      continue;
    }
    recipient.sendGame(21, (w) => w.string(clean).u8(highlight));
  }
}

function handleWhisper(ctx: Context, session: Session, r: PacketReader): void {
  const targetName = r.string();
  const text = filtered(ctx, r.string());
  const target = findOnlineByName(ctx, targetName);
  if (!target || isBlockedBy(ctx, target, session.characterName)) {
    // recv24: u8 code 0 + string target (NotInSameChannel shape).
    session.sendGame(24, (w) => w.u8(0).string(targetName));
    return;
  }
  const line = `${session.characterName} : ${text}`;
  target.sendGame(23, (w) => w.string(line));
  if (target.id !== session.id) session.sendGame(23, (w) => w.string(line));
}

function handleEmblem(ctx: Context, session: Session, r: PacketReader): void {
  const guildId = r.u32();
  const version = r.u16();
  const row = ctx.db.raw
    .query<{ version: number; image: Uint8Array }, [number]>(
      "SELECT version, image FROM social_guild_emblems WHERE guild_id = ?",
    )
    .get(guildId);
  const image = row?.image ?? new Uint8Array(0);
  // recv33: u32 guild + u16 version + u32 size + bytes[size] (I16 image).
  session.sendGame(33, (w) => {
    w.u32(guildId).u16(row?.version ?? version).u32(image.length);
    if (image.length > 0) w.bytes(image);
  });
}

function handleExchange(ctx: Context, session: Session, r: PacketReader): void {
  const s = state(ctx);
  const action = r.u8();
  const counterpartyName = r.string();
  if (action === 0) {
    const target = findOnlineByName(ctx, counterpartyName);
    if (!target || target.id === session.id || isBlockedBy(ctx, target, session.characterName)) {
      session.sendGame(73, (w) => w.u8(4)); // NoAvailableExchangeSlot
      return;
    }
    s.exchangePending.set(session.id, target.characterName);
    target.sendGame(73, (w) => w.u8(0).string(session.characterName).u8(1));
    return;
  }
  // Accept (1) / reject-or-ignore (2): answer the pending asker.
  const asker = findOnlineByName(ctx, counterpartyName);
  if (!asker || s.exchangePending.get(asker.id) !== session.characterName) return;
  s.exchangePending.delete(asker.id);
  const subtype = action === 1 ? 1 : 2;
  asker.sendGame(73, (w) => w.u8(subtype).string(session.characterName));
}

function handleShout(ctx: Context, session: Session, r: PacketReader): void {
  const type = r.u8();
  r.u8(); // subtype, unknown
  const text = filtered(ctx, r.string());
  const line = `${session.characterName} : ${text}`;
  for (const recipient of ctx.sessions.values()) {
    if (recipient.characterId === null) continue;
    if (recipient.id !== session.id && isBlockedBy(ctx, recipient, session.characterName)) {
      continue;
    }
    recipient.sendGame(77, (w) => w.u8(type).string(line));
  }
}

interface SmsRow {
  id: number;
  sender_name: string;
  recipient_name: string;
  body: string;
  created_ms: number;
  read_flag: number;
}

function handleSmsSend(ctx: Context, session: Session, r: PacketReader): void {
  const senderField = r.string();
  const recipientField = r.string();
  const text = r.string();
  const sender = session.characterName || canonicalName(ctx, senderField) || senderField;
  const recipient = canonicalName(ctx, recipientField);
  const reply = (code: number): void => session.sendGame(242, (w) => w.u8(code));
  // recv242 codes (families/05): 10 success, 11 wrong id, 12 self,
  // 13 wrong length, 14 receiver box full, 17 not enough lucci (unused).
  if (recipient === null) return reply(11);
  if (recipient.toLowerCase() === sender.toLowerCase()) return reply(12);
  if (text.length === 0 || new TextEncoder().encode(text).length > SMS_MAX_BYTES) {
    return reply(13);
  }
  const inbox = ctx.db.raw
    .query<{ n: number }, [string]>(
      "SELECT COUNT(*) AS n FROM social_sms WHERE recipient_name = ? AND deleted_by_recipient = 0",
    )
    .get(recipient);
  if ((inbox?.n ?? 0) >= SMS_BOX_LIMIT) return reply(14);
  ctx.db.raw
    .query(
      "INSERT INTO social_sms (sender_name, recipient_name, body, created_ms) VALUES (?, ?, ?, ?)",
    )
    .run(sender, recipient, filtered(ctx, text), Date.now());
  const target = findOnlineByName(ctx, recipient);
  target?.sendGame(246, (w) => w.u8(1)); // new-mail indicator
  reply(10);
}

function handleSmsList(ctx: Context, session: Session, r: PacketReader): void {
  const ownField = r.string();
  const box = r.u8();
  const own = session.characterName || canonicalName(ctx, ownField) || ownField;
  const rows =
    box === 1
      ? ctx.db.raw
          .query<SmsRow, [string]>(
            `SELECT * FROM social_sms WHERE sender_name = ? AND deleted_by_sender = 0
             ORDER BY id DESC LIMIT 20`,
          )
          .all(own)
      : ctx.db.raw
          .query<SmsRow, [string]>(
            `SELECT * FROM social_sms WHERE recipient_name = ? AND deleted_by_recipient = 0
             ORDER BY id DESC LIMIT 20`,
          )
          .all(own);
  // recv243: u8 15 + u8 count + (u32 id, string other, string body,
  // u16 month, u16 day, u16 hour, u16 minute, u8 flag) per entry.
  session.sendGame(243, (w) => {
    w.u8(15).u8(rows.length);
    for (const row of rows) {
      const when = new Date(row.created_ms);
      w.u32(row.id)
        .string(box === 1 ? row.recipient_name : row.sender_name)
        .string(row.body)
        .u16(when.getMonth() + 1)
        .u16(when.getDate())
        .u16(when.getHours())
        .u16(when.getMinutes())
        .u8(row.read_flag);
    }
  });
  if (box !== 1) {
    ctx.db.raw
      .query("UPDATE social_sms SET read_flag = 1 WHERE recipient_name = ?")
      .run(own);
  }
}

function handleSmsDelete(
  ctx: Context,
  session: Session,
  opcode: number,
  r: PacketReader,
): void {
  const ownField = r.string();
  const own = session.characterName || canonicalName(ctx, ownField) || ownField;
  let changed = 0;
  if (opcode === 299) {
    const messageId = r.u32();
    const result = ctx.db.raw
      .query(
        `UPDATE social_sms SET
           deleted_by_sender = CASE WHEN sender_name = ? THEN 1 ELSE deleted_by_sender END,
           deleted_by_recipient = CASE WHEN recipient_name = ? THEN 1 ELSE deleted_by_recipient END
         WHERE id = ? AND (sender_name = ? OR recipient_name = ?)`,
      )
      .run(own, own, messageId, own, own);
    changed = Number(result.changes);
    session.sendGame(244, (w) => w.u8(changed > 0 ? 1 : 0));
  } else {
    const result = ctx.db.raw
      .query(
        `UPDATE social_sms SET
           deleted_by_sender = CASE WHEN sender_name = ? THEN 1 ELSE deleted_by_sender END,
           deleted_by_recipient = CASE WHEN recipient_name = ? THEN 1 ELSE deleted_by_recipient END
         WHERE sender_name = ? OR recipient_name = ?`,
      )
      .run(own, own, own, own);
    changed = Number(result.changes);
    session.sendGame(245, (w) => w.u8(changed > 0 ? 1 : 0));
  }
}

/**
 * Interface for the (out-of-scope) couple-proposal request opcode:
 * sends recv251 to the responder and records the pending proposal that
 * send305 answers.
 */
export function proposeCouple(
  ctx: Context,
  proposer: Session,
  responderName: string,
  slot: number,
  message: string,
): boolean {
  const s = state(ctx);
  const responder = findOnlineByName(ctx, responderName);
  if (!responder || responder.id === proposer.id) return false;
  s.coupleProposals.set(responder.id, {
    proposerSessionId: proposer.id,
    proposerName: proposer.characterName,
    slot,
  });
  // recv251: u8 slot + string proposer + string message + u8 flag.
  responder.sendGame(251, (w) =>
    w.u8(slot).string(proposer.characterName).string(message).u8(0),
  );
  return true;
}

function handleCouple(ctx: Context, session: Session, opcode: number, r: PacketReader): void {
  const s = state(ctx);
  if (opcode === 304) {
    const slot = r.u8();
    const partnerName = r.string();
    const text = filtered(ctx, r.string());
    const partner = findOnlineByName(ctx, partnerName);
    log.debug("couple message", { session: session.id, slot, partnerName });
    partner?.sendGame(23, (w) => w.string(`${session.characterName} : ${text}`));
    return;
  }
  if (opcode === 305) {
    const slot = r.u8();
    const accept = r.u8() !== 0;
    const proposal = s.coupleProposals.get(session.id);
    s.coupleProposals.delete(session.id);
    if (!proposal) {
      log.info("couple response without proposal", { session: session.id, slot, accept });
      return;
    }
    const proposer = ctx.sessions.get(proposal.proposerSessionId);
    if (accept) {
      const upsert = ctx.db.raw.query(
        `INSERT INTO social_couples (character_name, partner_name, slot, level)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(character_name) DO UPDATE SET partner_name=excluded.partner_name,
           slot=excluded.slot`,
      );
      upsert.run(session.characterName, proposal.proposerName, slot);
      upsert.run(proposal.proposerName, session.characterName, proposal.slot);
      // recv252: u8 slot + u8 result 12 success + string + string + u8 level.
      session.sendGame(252, (w) =>
        w.u8(slot).u8(12).string(proposal.proposerName).string(session.characterName).u8(1),
      );
      proposer?.sendGame(252, (w) =>
        w.u8(proposal.slot).u8(12).string(session.characterName).string(proposal.proposerName).u8(1),
      );
    } else {
      // recv253: u8 slot + u8 result 14 ProposeRejected + string name.
      proposer?.sendGame(253, (w) => w.u8(proposal.slot).u8(14).string(session.characterName));
    }
    return;
  }
  // 306 leave couple: u8 slot.
  const slot = r.u8();
  const row = ctx.db.raw
    .query<{ partner_name: string }, [string]>(
      "SELECT partner_name FROM social_couples WHERE character_name = ?",
    )
    .get(session.characterName);
  ctx.db.raw.query("DELETE FROM social_couples WHERE character_name = ?").run(session.characterName);
  if (row) {
    ctx.db.raw.query("DELETE FROM social_couples WHERE character_name = ?").run(row.partner_name);
    const partner = findOnlineByName(ctx, row.partner_name);
    partner?.sendGame(254, (w) => w.u8(slot));
  }
  session.sendGame(254, (w) => w.u8(slot));
}

function handleSlashCommand(ctx: Context, session: Session, r: PacketReader): void {
  const commandRaw = r.string();
  const arg = r.remaining > 0 ? r.string() : "";
  const command = commandRaw.replace(/^\//, "").trim().toLowerCase();
  const targetName = arg.trim();
  switch (command) {
    case "block":
      if (session.characterId !== null && targetName) {
        blockUser(ctx, session.characterId, targetName);
        notice(session, `Blocked ${targetName}`);
      }
      return;
    case "unblock":
      if (session.characterId !== null && targetName) {
        unblockUser(ctx, session.characterId, targetName);
        notice(session, `Unblocked ${targetName}`);
      }
      return;
    case "where":
    case "whois": {
      const target = findOnlineByName(ctx, targetName);
      if (!target) notice(session, `${targetName} is not online`);
      else if (target.roomId !== null) {
        const room = roomOf(ctx, target);
        notice(session, `${target.characterName} is in room ${room?.title ?? target.roomId}`);
      } else notice(session, `${target.characterName} is in the lobby`);
      return;
    }
    case "who": {
      const names = [...ctx.sessions.values()]
        .filter((s) => s.characterId !== null)
        .map((s) => s.characterName);
      notice(session, `Online: ${names.join(", ")}`);
      return;
    }
    case "help":
      notice(session, "Commands: /block <name> /unblock <name> /where <name> /who");
      return;
    default:
      audit(ctx, 337, session.characterName, JSON.stringify({ command, arg }));
      notice(session, `Unknown command: /${command}`);
  }
}

function handleChatSocial(
  ctx: Context,
  session: Session,
  opcode: number,
  r: PacketReader,
): boolean {
  switch (opcode) {
    case 16:
      deliverChat(ctx, session, r.string(), 0);
      return true;
    case 22: {
      const kind = r.u8();
      deliverChat(ctx, session, r.string(), kind);
      return true;
    }
    case 97: // alt-stage chat, same delivery as send16
      deliverChat(ctx, session, r.string(), 0);
      return true;
    case 20:
      handleWhisper(ctx, session, r);
      return true;
    case 27: // guild emblem via alternate socket in client; same reply
    case 28:
      handleEmblem(ctx, session, r);
      return true;
    case 70:
      handleExchange(ctx, session, r);
      return true;
    case 72:
      handleShout(ctx, session, r);
      return true;
    case 297:
      handleSmsSend(ctx, session, r);
      return true;
    case 298:
      handleSmsList(ctx, session, r);
      return true;
    case 299:
    case 300:
      handleSmsDelete(ctx, session, opcode, r);
      return true;
    case 302: // pre-user-info signal; send66 follows from client
      log.debug("pre-userinfo signal", { session: session.id });
      return true;
    case 304:
    case 305:
    case 306:
      handleCouple(ctx, session, opcode, r);
      return true;
    case 322: {
      // Dialog reply (report-like candidate, NOT proved report): store only.
      const own = r.string();
      const input = r.remaining > 0 ? r.string() : "";
      ctx.db.raw
        .query("INSERT INTO social_reports (reporter_name, body) VALUES (?, ?)")
        .run(session.characterName || own, input);
      return true;
    }
    case 337:
      handleSlashCommand(ctx, session, r);
      return true;
    default:
      return false;
  }
}

// --- dispatch ------------------------------------------------------------------

export const handleSocial: ModuleHandler = async (ctx, session, opcode, reader, payload) => {
  state(ctx);
  switch (opcode) {
    case 2:
    case 11:
    case 31:
      return preLogin(ctx, session, opcode, payload);
    case 6:
      return preEnterChannel(ctx, session, payload);
    case 3:
      handleCheckId(ctx, session, reader);
      return true;
    case 4:
      await handleRegister(ctx, session, reader);
      return true;
    case 10:
      handleDisconnectRequest(ctx, session, reader);
      return true;
    case 36:
      await handleChangePassword(ctx, session, reader);
      return true;
    default:
      if (handleLoginLongTail(ctx, session, opcode, reader)) return true;
      if (handleRoomLongTail(ctx, session, opcode, reader)) return true;
      return handleChatSocial(ctx, session, opcode, reader);
  }
};
