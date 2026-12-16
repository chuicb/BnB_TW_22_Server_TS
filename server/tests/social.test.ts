// Social module tests: direct handleSocial calls with fake sessions
// capturing sendGame payloads (degree-3 writer, same as Session.sendGame).
import { describe, expect, test } from "bun:test";
import { loadConfig } from "../src/config.ts";
import { Db } from "../src/db/database.ts";
import { Room, RoomManager } from "../src/game/rooms.ts";
import { PacketReader, PacketWriter } from "../src/protocol/codec.ts";
import { readerFor, type Context } from "../src/server/context.ts";
import {
  addCurseWord,
  blockUser,
  clearAccountBan,
  handleSocial,
  setAccountBan,
  SOCIAL_OPCODES,
} from "../src/server/handlers-social.ts";
import type { Session } from "../src/server/session.ts";

interface Sent {
  opcode: number;
  payload: Uint8Array;
}

class FakeSession {
  stage = "login";
  accountId: number | null = null;
  characterId: number | null = null;
  characterName = "";
  grade = 12;
  roomId: number | null = null;
  slot: number | null = null;
  channelType = 0;
  channelIndex = 0;
  dbSessionId = 0;
  closed = false;
  remote = "127.0.0.1:0";
  sent: Sent[] = [];
  constructor(readonly id: number) {}
  sendGame(opcode: number, fill?: (w: PacketWriter) => void): void {
    const w = new PacketWriter(3);
    w.u16(opcode);
    fill?.(w);
    this.sent.push({ opcode, payload: w.build() });
  }
  sendConnect(opcode: number, fill?: (w: PacketWriter) => void): void {
    this.sendGame(opcode, fill);
  }
  sendGameRawPayload(payload: Uint8Array): void {
    this.sent.push({ opcode: -1, payload });
  }
  close(): void {
    this.closed = true;
  }
  take(opcode: number): PacketReader {
    const idx = this.sent.findIndex((s) => s.opcode === opcode);
    if (idx < 0) throw new Error(`session ${this.id} has no recv ${opcode}; got ${this.sent.map((s) => s.opcode)}`);
    const [packet] = this.sent.splice(idx, 1);
    const r = new PacketReader(packet!.payload, 3);
    expect(r.u16()).toBe(opcode);
    return r;
  }
  has(opcode: number): boolean {
    return this.sent.some((s) => s.opcode === opcode);
  }
}

let nextId = 1;
function makeCtx(): Context {
  return {
    config: loadConfig({ dbPath: ":memory:" }),
    db: new Db(":memory:"),
    rooms: new RoomManager(),
    sessions: new Map(),
    channelTypeByAccount: new Map(),
    extra: new Map(),
  };
}

function addSession(ctx: Context, stage = "login"): FakeSession {
  const s = new FakeSession(nextId++);
  s.stage = stage;
  s.dbSessionId = ctx.db.openSession(s.remote);
  ctx.sessions.set(s.id, s as unknown as Session);
  return s;
}

async function addUser(
  ctx: Context,
  username: string,
  password: string,
  charName: string,
  stage = "lobby",
): Promise<FakeSession> {
  const acc = await ctx.db.createAccount(username, password);
  const ch = ctx.db.createCharacter(acc.id, charName);
  const s = addSession(ctx, stage);
  s.accountId = acc.id;
  s.characterId = ch.id;
  s.characterName = ch.name;
  return s;
}

async function send(
  ctx: Context,
  session: FakeSession,
  opcode: number,
  fill?: (w: PacketWriter) => void,
): Promise<boolean> {
  const w = new PacketWriter(2);
  w.u16(opcode);
  fill?.(w);
  const payload = w.build();
  return handleSocial(ctx, session as unknown as Session, opcode, readerFor(payload), payload);
}

function joinRoom(ctx: Context, room: Room, s: FakeSession): number {
  const slot = room.add({
    sessionId: s.id,
    characterId: s.characterId!,
    accountId: s.accountId!,
    name: s.characterName,
    grade: s.grade,
  });
  s.roomId = room.id;
  s.slot = slot;
  s.stage = "room";
  return slot;
}

describe("social login completion", () => {
  test("check id / register / change password", async () => {
    const ctx = makeCtx();
    const s = addSession(ctx);

    await send(ctx, s, 3, (w) => w.string("newbie"));
    let r = s.take(5);
    expect(r.u8()).toBe(0); // available (A-SOCIAL-CHECKID)
    expect(r.u8()).toBe(1);
    expect(r.remaining).toBe(0);

    await send(ctx, s, 4, (w) => w.u8(1).string("newbie").string("secret1").u8(0));
    r = s.take(6);
    expect(r.u8()).toBe(0);
    expect(r.u8()).toBe(1);
    expect(r.remaining).toBe(0);
    const account = ctx.db.findAccount("newbie");
    expect(account).not.toBeNull();
    expect(await ctx.db.verifyPassword(account!, "secret1")).toBe(true);
    expect(ctx.db.charactersOf(account!.id)[0]?.name).toBe("newbie");

    await send(ctx, s, 3, (w) => w.string("newbie"));
    r = s.take(5);
    expect(r.u8()).toBe(1); // already exists
    expect(r.u8()).toBe(0);

    await send(ctx, s, 4, (w) => w.u8(1).string("newbie").string("other").u8(0));
    expect(s.take(6).u8()).toBe(1); // duplicate register rejected

    // Unauthenticated change-password is refused (A-SOCIAL-36).
    await send(ctx, s, 36, (w) => w.string("newbie").string("hacked").u8(0));
    expect(s.take(231).u8()).toBe(0);
    expect(await ctx.db.verifyPassword(ctx.db.findAccount("newbie")!, "secret1")).toBe(true);

    s.accountId = account!.id;
    await send(ctx, s, 36, (w) => w.string("newbie").string("secret2").u8(0));
    expect(s.take(231).u8()).toBe(1);
    expect(await ctx.db.verifyPassword(ctx.db.findAccount("newbie")!, "secret2")).toBe(true);
    ctx.db.close();
  });

  test("already-logged-in result 2, send10 kicks, banned result 4", async () => {
    const ctx = makeCtx();
    const alice = await addUser(ctx, "alice", "pw1", "Alice");
    const second = addSession(ctx);
    const login = (w: PacketWriter): void => {
      w.u8(1).encString("alice", 0x11223344).encString("pw1", 0x44332211);
      w.bytes(new Uint8Array(16)).u32(0);
    };
    expect(await send(ctx, second, 2, login)).toBe(true); // intercepted
    const r = second.take(4);
    expect(r.u8()).toBe(2); // already logged in
    expect(r.remaining).toBe(0);

    await send(ctx, second, 10); // confirm disconnect, no-field variant
    expect(alice.closed).toBe(true);
    expect(ctx.sessions.has(alice.id)).toBe(false);
    expect(await send(ctx, second, 2, login)).toBe(false); // falls to core

    const until = new Date(2027, 2, 9).getTime();
    setAccountBan(ctx, "alice", until, "test");
    expect(await send(ctx, second, 2, login)).toBe(true);
    const br = second.take(4);
    expect(br.u8()).toBe(4); // forbidden
    expect(br.u8()).toBe(0); // discard
    expect(br.u16()).toBe(3); // month
    expect(br.u16()).toBe(9); // day
    expect(br.remaining).toBe(0);
    clearAccountBan(ctx, "alice");
    ctx.db.close();
  });
});

describe("social chat / sms", () => {
  test("whisper delivery, failure, blocklist and curse filter", async () => {
    const ctx = makeCtx();
    const alice = await addUser(ctx, "alice", "pw", "Alice");
    const bob = await addUser(ctx, "bob", "pw", "Bob");

    await send(ctx, alice, 20, (w) => w.string("Bob").string("hi there"));
    expect(bob.take(23).string()).toBe("Alice : hi there");
    expect(alice.take(23).string()).toBe("Alice : hi there"); // echo

    await send(ctx, alice, 20, (w) => w.string("Nobody").string("hi"));
    const fail = alice.take(24);
    expect(fail.u8()).toBe(0);
    expect(fail.string()).toBe("Nobody");
    expect(fail.remaining).toBe(0);

    addCurseWord(ctx, "badword");
    blockUser(ctx, bob.characterId!, "Alice");
    await send(ctx, alice, 16, (w) => w.string("badword hello"));
    const own = alice.take(21);
    expect(own.string()).toBe("******* hello");
    expect(own.u8()).toBe(0);
    expect(bob.has(21)).toBe(false); // blocked sender filtered per recipient
    ctx.db.close();
  });

  test("sms send/list/delete with DB persistence", async () => {
    const ctx = makeCtx();
    const alice = await addUser(ctx, "alice", "pw", "Alice");
    const bob = await addUser(ctx, "bob", "pw", "Bob");

    await send(ctx, alice, 297, (w) => w.string("Alice").string("Bob").string("meet at lobby"));
    expect(alice.take(242).u8()).toBe(10); // success
    expect(bob.take(246).u8()).toBe(1); // new-mail indicator

    await send(ctx, alice, 297, (w) => w.string("Alice").string("Alice").string("self"));
    expect(alice.take(242).u8()).toBe(12);
    await send(ctx, alice, 297, (w) => w.string("Alice").string("Ghost").string("boo"));
    expect(alice.take(242).u8()).toBe(11);
    await send(ctx, alice, 297, (w) => w.string("Alice").string("Bob").string("x".repeat(201)));
    expect(alice.take(242).u8()).toBe(13);

    await send(ctx, bob, 298, (w) => w.string("Bob").u8(0));
    let r = bob.take(243);
    expect(r.u8()).toBe(15);
    expect(r.u8()).toBe(1);
    const messageId = r.u32();
    expect(messageId).toBeGreaterThan(0);
    expect(r.string()).toBe("Alice");
    expect(r.string()).toBe("meet at lobby");
    r.u16(); r.u16(); r.u16(); r.u16(); // month/day/hour/minute
    expect(r.u8()).toBe(0); // unread flag
    expect(r.remaining).toBe(0);

    // Persistence: a fresh context over the same DB still lists the SMS.
    const ctx2: Context = { ...ctx, sessions: new Map(), extra: new Map() };
    const bob2 = addSession(ctx2, "lobby");
    bob2.accountId = bob.accountId;
    bob2.characterId = bob.characterId;
    bob2.characterName = "Bob";
    await send(ctx2, bob2, 298, (w) => w.string("Bob").u8(0));
    r = bob2.take(243);
    expect(r.u8()).toBe(15);
    expect(r.u8()).toBe(1);

    await send(ctx, bob, 299, (w) => w.string("Bob").u32(messageId));
    expect(bob.take(244).u8()).toBe(1);
    await send(ctx, bob, 298, (w) => w.string("Bob").u8(0));
    r = bob.take(243);
    expect(r.u8()).toBe(15);
    expect(r.u8()).toBe(0);
    expect(r.remaining).toBe(0);
    ctx.db.close();
  });
});

describe("social lobby / room", () => {
  test("user list page entries parse to remaining=0", async () => {
    const ctx = makeCtx();
    const alice = await addUser(ctx, "alice", "pw", "Alice");
    await addUser(ctx, "bob", "pw", "Bob");
    await addUser(ctx, "carol", "pw", "Carol");

    await send(ctx, alice, 64, (w) => w.u16(0));
    const r = alice.take(69);
    expect(r.u16()).toBe(0); // page
    expect(r.u8()).toBe(3); // entry count
    const names: string[] = [];
    for (let i = 0; i < 3; i++) {
      names.push(r.string());
      r.u8(); r.u8(); // grade, unknown
      expect(r.u32()).toBeGreaterThan(0); // character id
      r.u16(); // level
      r.u32(); r.u32(); r.u32(); r.u32();
      r.u8();
      r.u16(); r.u16(); r.u16(); r.u16();
    }
    expect(names).toEqual(["Alice", "Bob", "Carol"]);
    expect(r.remaining).toBe(0);

    await send(ctx, alice, 64, (w) => w.u16(1));
    const empty = alice.take(69);
    expect(empty.u16()).toBe(1);
    expect(empty.u8()).toBe(0);
    expect(empty.remaining).toBe(0);
    ctx.db.close();
  });

  test("invite then ban vote kick flow", async () => {
    const ctx = makeCtx();
    const alice = await addUser(ctx, "alice", "pw", "Alice");
    const bob = await addUser(ctx, "bob", "pw", "Bob");
    const carol = await addUser(ctx, "carol", "pw", "Carol");
    const roomId = ctx.db.createRoom("social room", "", 0, alice.characterId!);
    const room = new Room(roomId, "social room", "", 0);
    ctx.rooms.add(room);
    room.chiefSlot = joinRoom(ctx, room, alice);
    joinRoom(ctx, room, bob);

    await send(ctx, alice, 21, (w) =>
      w.u16(room.listIndex).u32(room.sessionId).string("Carol").u8(1),
    );
    const invite = carol.take(25);
    expect(invite.u16()).toBe(room.listIndex);
    expect(invite.u32()).toBe(room.sessionId);
    expect(invite.string()).toBe("Alice");
    expect(invite.remaining).toBe(0);

    joinRoom(ctx, room, carol); // accept = core send76 in production
    await send(ctx, alice, 91, (w) => w.u32(bob.characterId!).u8(1));
    const vote = carol.take(110);
    expect(vote.u32()).toBe(bob.characterId!);
    expect(vote.string()).toBe("Bob");
    expect(vote.remaining).toBe(0);
    const started = alice.take(111);
    expect(started.u8()).toBe(0);
    expect(started.remaining).toBe(0);

    await send(ctx, carol, 92, (w) => w.u32(bob.characterId!).u8(1));
    const kicked = bob.take(103);
    expect(kicked.i8()).toBe(1); // bob's slot
    expect(kicked.u32()).toBe(bob.characterId!);
    expect(bob.roomId).toBeNull();
    expect(bob.stage).toBe("lobby");
    expect(room.currentPlayers).toBe(2);
    const result = alice.take(111);
    expect(result.u8()).toBe(2);
    expect(result.string()).toBe("Bob");
    expect(result.remaining).toBe(0);
    ctx.db.close();
  });

  test("opcode table covers the assigned scope without duplicates", () => {
    expect(new Set(SOCIAL_OPCODES).size).toBe(SOCIAL_OPCODES.length);
    for (const op of [3, 4, 10, 12, 20, 21, 27, 28, 64, 70, 72, 78, 91, 92, 94, 95, 96, 97, 99, 282, 294, 297, 298, 299, 300, 301, 302, 304, 305, 306, 322, 337]) {
      expect(SOCIAL_OPCODES).toContain(op);
    }
  });
});
