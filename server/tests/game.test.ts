// Family 03 game module tests: simulation units + handler wire layouts.
// Handler tests use fake Session/Context objects (no sockets) and assert
// response opcodes, field values, and reader.remaining === 0 on both the
// request parse and the response layout.
import { describe, expect, test } from "bun:test";
import {
  defaultMap,
  GameSimulation,
  type MapDef,
  type TileKind,
} from "../src/game/simulation.ts";
import { Room, RoomManager } from "../src/game/rooms.ts";
import { PacketReader, PacketWriter } from "../src/protocol/codec.ts";
import { readerFor, type Context } from "../src/server/context.ts";
import {
  configureGameModule,
  GAME_OPCODES,
  getRoomSimulation,
  handleGame,
  tickGameRooms,
} from "../src/server/handlers-game.ts";
import type { Session } from "../src/server/session.ts";

// --- simulation units -------------------------------------------------------

function openMap(overrides: Record<string, TileKind> = {}): MapDef {
  const base = defaultMap(0);
  const tiles: TileKind[] = base.tiles.map(() => "empty");
  for (const [key, kind] of Object.entries(overrides)) {
    const [row, col] = key.split(",").map(Number);
    tiles[(row ?? 0) * base.cols + (col ?? 0)] = kind;
  }
  return { ...base, tiles };
}

describe("simulation", () => {
  test("default map is 15x13, 40px, spawns clear", () => {
    const map = defaultMap(7);
    expect(map.cols).toBe(15);
    expect(map.rows).toBe(13);
    expect(map.tilePx).toBe(40);
    expect(map.spawns.length).toBe(8);
    const sim = new GameSimulation(map);
    for (const s of map.spawns) expect(sim.tileAt(s.row, s.col)).toBe("empty");
    expect(sim.tileAt(0, 0)).toBe("hard");
  });

  test("blast range: hard stops before, soft stops including and is destroyed", () => {
    const sim = new GameSimulation(
      openMap({ "5,8": "hard", "5,3": "soft", "8,5": "soft" }),
      { dropChance: 0 },
    );
    sim.addPlayer(0);
    sim.players.get(0)!.bombRange = 3;
    const placed = sim.placeBomb(0, 5, 5, 1000);
    expect(placed.length).toBe(1);
    const bomb = [...sim.bombs.values()][0]!;
    const { cells, destroyedSoft } = sim.blastCells(bomb);
    const keys = cells.map((c) => `${c.row},${c.col}`);
    expect(keys).toContain("5,7"); // right up to hard at 5,8
    expect(keys).not.toContain("5,8");
    expect(keys).toContain("5,3"); // soft included
    expect(keys).not.toContain("5,2"); // beyond soft blocked
    expect(keys).toContain("8,5");
    expect(destroyedSoft).toEqual(
      expect.arrayContaining([
        { row: 5, col: 3 },
        { row: 8, col: 5 },
      ]),
    );
    const events = sim.tick(1000 + 3000);
    expect(events.some((e) => e.type === "bombExploded")).toBe(true);
    expect(sim.tileAt(5, 3)).toBe("empty");
    expect(sim.players.get(0)!.activeBombs).toBe(0);
  });

  test("capacity and occupied tile reject placement", () => {
    const sim = new GameSimulation(openMap());
    sim.addPlayer(0);
    expect(sim.placeBomb(0, 5, 5, 0).length).toBe(1);
    expect(sim.placeBomb(0, 5, 6, 0).length).toBe(0); // capacity 1
    sim.addPlayer(1);
    expect(sim.placeBomb(1, 5, 5, 0).length).toBe(0); // occupied
    expect(sim.placeBomb(1, -1, 5, 0).length).toBe(0); // out of bounds
  });

  test("chain reaction shortens the caught bomb's fuse", () => {
    const sim = new GameSimulation(openMap(), { dropChance: 0, chainDelayMs: 100 });
    sim.addPlayer(0);
    sim.addPlayer(1);
    sim.players.get(0)!.bombRange = 3;
    sim.placeBomb(0, 5, 5, 0); // explodes at 3000
    sim.placeBomb(1, 5, 7, 0); // in blast, own fuse also 3000
    const chained = [...sim.bombs.values()].find((b) => b.ownerSlot === 1)!;
    chained.explodeAt = 60_000; // would not fire on its own
    sim.tick(3000);
    expect(chained.explodeAt).toBe(3100);
    const events = sim.tick(3100);
    expect(events.some((e) => e.type === "bombExploded")).toBe(true);
    expect(sim.bombs.size).toBe(0);
  });

  test("trap -> rescue, trap -> death -> last-alive win and results", () => {
    const sim = new GameSimulation(openMap(), { dropChance: 0, trapMs: 5000 });
    sim.addPlayer(0);
    sim.addPlayer(1);
    sim.start(0);
    // Player 1 stands on the bomb tile.
    const pos = sim.pixelOfTile(5, 5);
    sim.movePlayer(1, pos.x, pos.y, 0, 0);
    sim.placeBomb(0, 5, 5, 0);
    let events = sim.tick(3000);
    expect(events.some((e) => e.type === "playerTrapped" && e.slot === 1)).toBe(true);
    expect(sim.players.get(1)!.phase).toBe("trapped");
    events = sim.rescuePlayer(1, 0);
    expect(events[0]?.type).toBe("playerRescued");
    expect(sim.players.get(0)!.rescues).toBe(1);

    // Trap again and let the deadline kill.
    sim.trapPlayer(1, 0, 4000);
    events = sim.tick(4000 + 5000);
    expect(events.some((e) => e.type === "playerDied" && e.slot === 1)).toBe(true);
    expect(events.some((e) => e.type === "gameFinished")).toBe(true);
    expect(sim.phase).toBe("finished");
    expect(sim.winnerSlots).toEqual([0]);
    expect(sim.players.get(0)!.kills).toBe(1);
    const results = sim.results();
    expect(results[0]).toMatchObject({ slot: 0, rank: 1, win: true });
    expect(results[1]).toMatchObject({ slot: 1, deaths: 1, win: false });
  });

  test("item drop, pickup applies stat, push tile, time limit finish", () => {
    const sim = new GameSimulation(openMap({ "5,6": "soft" }), {
      dropChance: 1,
      dropItemTypes: [1],
      rng: () => 0,
      gameDurationMs: 10_000,
    });
    sim.addPlayer(0);
    sim.addPlayer(1);
    sim.start(0);
    sim.placeBomb(0, 5, 5, 0);
    const events = sim.tick(3000);
    const exploded = events.find((e) => e.type === "bombExploded");
    expect(exploded?.type === "bombExploded" && exploded.drops.length).toBe(1);
    const before = sim.players.get(0)!.bombRange;
    const dropPos = sim.pixelOfTile(5, 6);
    const pickup = sim.movePlayer(0, dropPos.x, dropPos.y, 0, 3100);
    expect(pickup.some((e) => e.type === "itemPickedUp")).toBe(true);
    expect(sim.players.get(0)!.bombRange).toBe(before + 1);

    const sim2 = new GameSimulation(openMap({ "5,5": "soft" }));
    expect(sim2.pushTile(5, 5, 2, 3)).toEqual({ row: 5, col: 7 }); // dir3=right
    expect(sim2.tileAt(5, 7)).toBe("soft");

    const finish = sim.tick(10_000);
    expect(finish.some((e) => e.type === "gameFinished" && e.reason === "timeLimit")).toBe(true);
  });
});

// --- handler harness --------------------------------------------------------

interface SentPacket {
  opcode: number;
  payload: Uint8Array;
}

class FakeSession {
  stage = "game";
  roomId: number | null = null;
  slot: number | null = null;
  characterId: number | null = null;
  accountId: number | null = null;
  characterName = "";
  grade = 12;
  channelType = 0;
  closed = false;
  sent: SentPacket[] = [];
  constructor(readonly id: number) {}
  sendGame(opcode: number, fill?: (w: PacketWriter) => void): void {
    const w = new PacketWriter(3);
    w.u16(opcode);
    fill?.(w);
    this.sent.push({ opcode, payload: w.build() });
  }
  sendGameRawPayload(payload: Uint8Array): void {
    const r = new PacketReader(payload, 3);
    this.sent.push({ opcode: r.u16(), payload });
  }
  clear(): void {
    this.sent = [];
  }
  find(opcode: number): SentPacket[] {
    return this.sent.filter((p) => p.opcode === opcode);
  }
}

function makeWorld() {
  const rooms = new RoomManager();
  const room = new Room(1, "test", "", 0);
  room.state = "playing";
  room.mapId = 0;
  rooms.add(room);
  const alice = new FakeSession(1);
  const bob = new FakeSession(2);
  const sessions = new Map<number, Session>();
  for (const [sess, name] of [
    [alice, "alice"],
    [bob, "bob"],
  ] as const) {
    const slot = room.add({
      sessionId: sess.id,
      characterId: sess.id * 10,
      accountId: sess.id,
      name,
      grade: 12,
    });
    sess.roomId = room.id;
    sess.slot = slot;
    sess.characterId = sess.id * 10;
    sess.accountId = sess.id;
    sess.characterName = name;
    sessions.set(sess.id, sess as unknown as Session);
  }
  room.chiefSlot = 0;
  const ctx = {
    config: {},
    db: {},
    rooms,
    sessions,
    channelTypeByAccount: new Map(),
    extra: new Map(),
  } as unknown as Context;
  configureGameModule(ctx, { simConfig: { dropChance: 0, rng: () => 0 } });
  return { ctx, room, alice, bob };
}

type World = ReturnType<typeof makeWorld>;

/** Send one C2S packet through handleGame; asserts exact consumption. */
function send(
  world: World,
  sess: FakeSession,
  opcode: number,
  fill?: (w: PacketWriter) => void,
): boolean {
  const w = new PacketWriter(2);
  w.u16(opcode);
  fill?.(w);
  const payload = w.build();
  const reader = readerFor(payload);
  const handled = handleGame(
    world.ctx,
    sess as unknown as Session,
    opcode,
    reader,
    payload,
  ) as boolean;
  expect(reader.remaining).toBe(0);
  expect(reader.truncated).toBe(false);
  return handled;
}

/** Parse the first sent packet with `opcode`, run field assertions,
 *  assert the layout is consumed exactly. */
function expectSent(
  sess: FakeSession,
  opcode: number,
  check: (r: PacketReader) => void,
): void {
  const packet = sess.find(opcode)[0];
  expect(packet).toBeDefined();
  const r = new PacketReader(packet!.payload, 3);
  expect(r.u16()).toBe(opcode);
  check(r);
  expect(r.remaining).toBe(0);
}

function startMatch(world: World): void {
  send(world, world.alice, 129, (w) => w.u8(1));
  send(world, world.bob, 130, (w) => w.u8(1));
  world.alice.clear();
  world.bob.clear();
}

describe("handlers-game", () => {
  test("GAME_OPCODES is exactly the assigned family-03 list", () => {
    expect([...GAME_OPCODES]).toEqual([
      104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116,
      117, 118, 119, 120, 121, 122, 123, 125, 126, 127, 128, 129, 130,
      131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143,
      144, 145, 146, 147, 148, 149, 150, 153,
    ]);
    const world = makeWorld();
    // Unowned opcode: fall through (false) without consuming the reader.
    const w = new PacketWriter(2);
    w.u16(999).u32(1);
    const payload = w.build();
    expect(
      handleGame(world.ctx, world.alice as unknown as Session, 999, readerFor(payload), payload),
    ).toBe(false);
  });

  test("every opcode parses a well-formed sample exactly", () => {
    const samples: [number, ((w: PacketWriter) => void) | undefined][] = [
      [104, (w) => w.u16(2).u32(7).u8(1)],
      [105, (w) => w.string("kick").u16(99).u8(0).string("why")],
      [106, undefined],
      [107, (w) => { w.u8(0).u32(1); for (let i = 0; i < 6; i++) w.u8(i); w.u16(3).u8(4); }],
      [108, (w) => w.u8(0).u16(1).u8(2).u8(3).u8(4).u8(5).u16(6)],
      [109, (w) => w.u16(9).u8(3).u8(3).u16(300)],
      [110, (w) => { for (let i = 0; i < 6; i++) w.u8(i); }],
      [111, (w) => w.u8(1).u8(2).u8(3)],
      [112, (w) => w.u8(1).u8(2).u8(3)],
      [113, (w) => w.u8(0x10).u16(100).u16(100).u32(5).u32(6)],
      [114, (w) => w.u16(1).u16(2).u16(1).u8(3).u8(4)],
      [115, (w) => w.u16(5).u16(9)],
      [116, (w) => w.u8(5).u16(9)],
      [117, (w) => w.u16(5).u16(0).string("hi")],
      [118, (w) => w.u8(0).u8(3).u8(0x20).u8(5).u8(5).u8(1).u16(2000).u8(2).u8(3)],
      [119, (w) => w.u16(0).u16(1).u32(42).u32(7).u16(3).u16(4)],
      [120, (w) => w.u8(1).u16(2).u16(3).u8(4).u16(5)],
      [121, (w) => w.u8(0xc0).u8(5).u8(5)],
      [122, (w) => w.u8(0).string("Item/Niddle")],
      [123, (w) => w.u8(5).u8(6).u8(0x02)],
      [125, (w) => w.u8(5).u8(6).u8(0).u8(255)],
      [126, (w) => w.u8(3)],
      [127, (w) => w.u8(0)],
      [128, (w) => w.u8(0).u8(1).u8(2)],
      [129, (w) => w.u8(1)],
      [130, (w) => w.u8(1)],
      [131, (w) => w.u8(1).u8(7).u8(3).u8(4)],
      [132, (w) => w.u8(1).u16(1).u16(2).u8(0).u16(3).u8(5).u8(5)],
      [133, (w) => w.u8(0).u32(50).u32(0).u8(3).u8(3)],
      [134, (w) => { for (let i = 0; i < 6; i++) w.u8(i); w.u16(7); }],
      [135, (w) => { for (let i = 0; i < 5; i++) w.u32(10000 * (i + 1)); }],
      [136, (w) => w.u16(9).bytes(new Uint8Array(20))],
      [137, (w) => w.u16(9).u32(123)],
      [138, (w) => w.u8(0).u8(1).u8(3).u8(4)],
      [139, (w) => w.u8(0).u8(1).u8(3).u8(4).u8(1).u8(1).u8(2).u8(3)],
      [140, (w) => w.u8(0)],
      [141, (w) => w.u8(0).u8(3).u8(4)],
      [142, (w) => w.u8(1).u8(2).u8(3).u8(4)],
      [143, (w) => w.string("Item/ItemGoldFlag").u8(2).u8(1)],
      [144, (w) => w.u8(1)],
      [145, (w) => w.u8(1)],
      [146, (w) => w.u8(6).string("log line")],
      [147, (w) => w.u8(1).u32(7000).u8(0)],
      [148, (w) => w.u8(0).u32(42).u8(1)],
      [149, (w) => w.u8(1)],
      [150, undefined],
      [153, (w) => w.u8(0).u8(1).u8(2)],
    ];
    expect(samples.map(([op]) => op)).toEqual([...GAME_OPCODES]);
    for (const [opcode, fill] of samples) {
      const world = makeWorld(); // fresh: no cross-opcode side effects
      expect(send(world, world.alice, opcode, fill)).toBe(true);
    }
  });

  test("start acks -> spawn 138 per player, positions 165, timing 135", () => {
    const world = makeWorld();
    send(world, world.alice, 129, (w) => w.u8(1));
    expect(world.alice.find(138).length).toBe(0); // bob not acked yet
    send(world, world.bob, 130, (w) => w.u8(1));
    expect(world.alice.find(138).length).toBe(2);
    expect(world.bob.find(138).length).toBe(2);
    expectSent(world.alice, 138, (r) => {
      expect(r.u8()).toBe(0);
      r.u32(); r.u32(); r.u32();
      r.bytes(7); r.u16(); r.u16(); r.bytes(3);
    });
    expect(world.alice.find(165).length).toBe(2);
    expectSent(world.alice, 165, (r) => {
      expect(r.u8()).toBe(0);
      expect(r.u16()).toBe(60); // spawn col1 centre: 1*40+20
      expect(r.u16()).toBe(60);
    });
    expectSent(world.alice, 135, (r) => {
      r.u32(); r.u32(); r.u32(); r.u32(); r.u32();
      r.u8(); r.u32(); r.u16(); r.u8(); r.u8(); r.u32(); r.u16();
    });
    const sim = getRoomSimulation(world.ctx, world.room.id)!;
    expect(sim.phase).toBe("running");
  });

  test("113 variant transforms: v0 flag+strip u32, v1 strip, v15 flag+u32", () => {
    const world = makeWorld();
    startMatch(world);
    // v0: countBefore=2,item=9,delta=+1,shop=777 -> recv144 2,9,flag1
    send(world, world.alice, 113, (w) =>
      w.u8(0x00).u16(60).u16(60).u8(2).u8(9).u8(1).u32(777),
    );
    expectSent(world.bob, 144, (r) => {
      expect(r.u8()).toBe(0x00);
      expect(r.u16()).toBe(60);
      expect(r.u16()).toBe(60);
      expect(r.u8()).toBe(2);
      expect(r.u8()).toBe(9);
      expect(r.u8()).toBe(1);
    });
    expect(world.alice.find(144).length).toBe(0); // not echoed to sender
    const sim = getRoomSimulation(world.ctx, world.room.id)!;
    expect(sim.players.get(0)!.items.get(9)).toBe(1);
    world.bob.clear();
    // v1: u32,u32 stripped to header only
    send(world, world.alice, 113, (w) =>
      w.u8(0x10).u16(80).u16(60).u32(111).u32(222),
    );
    expectSent(world.bob, 144, (r) => {
      expect(r.u8()).toBe(0x10);
      expect(r.u16()).toBe(80);
      expect(r.u16()).toBe(60);
    });
    expect(sim.players.get(0)!.x).toBe(80);
    world.bob.clear();
    // v15: count=0,item=9,delta=1,shop=888,owner=255,text="" -> flag1,u32
    send(world, world.alice, 113, (w) =>
      w.u8(0xf0).u16(80).u16(60).u8(0).u8(9).u8(1).u32(888).u8(255).string(""),
    );
    expectSent(world.bob, 144, (r) => {
      expect(r.u8()).toBe(0xf0);
      r.u16(); r.u16();
      expect(r.u8()).toBe(1);
      expect(r.u32()).toBe(888);
    });
  });

  test("113 v4 death -> peer 144, bonus 167, result 148, room back to prepare", () => {
    const world = makeWorld();
    startMatch(world);
    // Bob (slot1) dies, killer alice (0), one drop at row3 col4 type2.
    send(world, world.bob, 113, (w) =>
      w.u8(0x41).u16(540).u16(60).u8(0).u8(1).u8(3).u8(4).u8(2),
    );
    expectSent(world.alice, 144, (r) => {
      expect(r.u8()).toBe(0x41);
      r.u16(); r.u16();
      expect(r.u8()).toBe(0);
      expect(r.u8()).toBe(1);
      expect(r.u8()).toBe(3);
      expect(r.u8()).toBe(4);
      expect(r.u8()).toBe(2);
    });
    expectSent(world.alice, 167, (r) => {
      expect(r.u32()).toBe(200);
      expect(r.u8()).toBe(1);
      expect(r.u8()).toBe(0); // winner alice
    });
    expectSent(world.bob, 148, (r) => {
      expect(r.u8()).toBe(2); // player count
      // record 1: slot,rank,kills,deaths,score,lucci,exp,win
      expect(r.u16()).toBe(0);
      expect(r.u16()).toBe(1);
      expect(r.u8()).toBe(1); // kills
      expect(r.u8()).toBe(0);
      r.u16(); r.u16(); r.u32();
      expect(r.u8()).toBe(1); // win
      expect(r.u16()).toBe(1);
      r.u16(); r.u8();
      expect(r.u8()).toBe(1); // deaths
      r.u16(); r.u16(); r.u32();
      expect(r.u8()).toBe(0);
    });
    expect(world.room.state).toBe("prepare");
    const sim = getRoomSimulation(world.ctx, world.room.id)!;
    expect(sim.groundItems.get("3,4")?.itemType).toBe(2);
  });

  test("bomb 109 -> 181 spawn, tick explosion -> 140 water, trap, death, result", () => {
    const world = makeWorld();
    startMatch(world);
    // Alice places on her spawn tile (row1,col1): tile_x=1,tile_y=1.
    send(world, world.alice, 109, (w) => w.u16(9).u8(1).u8(1).u16(300));
    expectSent(world.bob, 181, (r) => {
      expect(r.u8()).toBe(0); // owner slot
      expect(r.u8()).toBe(1); // type: param 300
      expect(r.u8()).toBe(1); // tile_x = col
      expect(r.u8()).toBe(1); // tile_y = row
    });
    // Capacity: second bomb rejected, no new 181.
    world.bob.clear();
    send(world, world.alice, 109, (w) => w.u16(9).u8(2).u8(1).u16(0));
    expect(world.bob.find(181).length).toBe(0);

    tickGameRooms(world.ctx, Date.now() + 4000); // fuse 3000 elapsed
    expect(world.bob.find(140).length).toBeGreaterThanOrEqual(3);
    expectSent(world.bob, 140, (r) => {
      expect(r.u8()).toBe(0);
      r.u8(); r.u8();
      expect(r.u8()).toBe(1); // range
      expect(r.u8()).toBe(0);
      expect(r.u8()).toBe(0); // ack player
    });
    // Alice stood on the blast: trapped broadcast 144 variant3/255.
    const trap = world.bob.find(144)[0];
    expect(trap).toBeDefined();
    const tr = new PacketReader(trap!.payload, 3);
    tr.u16();
    expect(tr.u8()).toBe(0x30);
    tr.u16(); tr.u16();
    expect(tr.u8()).toBe(255);
    expect(tr.remaining).toBe(0);

    tickGameRooms(world.ctx, Date.now() + 12000); // trap deadline passes
    expect(world.bob.find(158).length).toBe(1); // ghost
    expect(world.bob.find(148).length).toBe(1); // result: bob wins
    expectSent(world.bob, 167, (r) => {
      r.u32();
      expect(r.u8()).toBe(1);
      expect(r.u8()).toBe(1);
    });
  });

  test("121 trigger explodes bomb immediately; 127 rescues trapped self", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.alice, 109, (w) => w.u16(1).u8(6).u8(5).u16(0));
    world.alice.clear(); world.bob.clear();
    send(world, world.bob, 121, (w) => w.u8(0xc1).u8(5).u8(6));
    expectSent(world.alice, 146, (r) => {
      expect(r.u8()).toBe(0xc1);
      expect(r.u8()).toBe(5);
      expect(r.u8()).toBe(6);
    });
    expect(world.alice.find(140).length).toBeGreaterThan(0);

    const sim = getRoomSimulation(world.ctx, world.room.id)!;
    sim.trapPlayer(0, 1, Date.now());
    world.bob.clear();
    send(world, world.alice, 127, (w) => w.u8(0));
    expect(sim.players.get(0)!.phase).toBe("alive");
    expectSent(world.bob, 144, (r) => {
      expect(r.u8()).toBe(0x60); // variant6 rescue
      r.u16(); r.u16();
    });
  });

  test("timebomb 146 subtypes -> 183 states; log subtype recorded only", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.alice, 146, (w) => w.u8(1));
    expectSent(world.bob, 183, (r) => expect(r.u32()).toBe(1));
    world.alice.clear(); world.bob.clear();
    send(world, world.alice, 146, (w) => w.u8(2));
    expectSent(world.bob, 183, (r) => {
      expect(r.u32()).toBe(2);
      expect(r.u32()).toBe(1); // target = other alive slot
    });
    world.bob.clear();
    send(world, world.alice, 146, (w) => w.u8(5).u32(1));
    expectSent(world.bob, 183, (r) => {
      expect(r.u32()).toBe(3);
      expect(r.u32()).toBe(1); // holder
    });
    world.bob.clear();
    send(world, world.alice, 146, (w) => w.u8(6).string("packet error"));
    expect(world.bob.find(183).length).toBe(0);
    const sim = getRoomSimulation(world.ctx, world.room.id)!;
    expect(sim.timebomb.lastLog).toBe("packet error");
    expect(sim.timebomb.holderSlot).toBe(1);
  });

  test("peer register 149 / timeout 147 -> 125; nack 148 resync", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.alice, 149, (w) => w.u8(1));
    expectSent(world.bob, 125, (r) => expect(r.u8()).toBe(1));
    expect(world.alice.find(125).length).toBe(0);
    world.bob.clear();
    send(world, world.alice, 147, (w) => w.u8(1).u32(7000).u8(0));
    expectSent(world.bob, 125, (r) => expect(r.u8()).toBe(1));

    send(world, world.alice, 148, (w) => w.u8(0).u32(42).u8(1));
    expect(world.alice.find(138).length).toBe(1); // resync spawn to reporter
    expect(world.bob.find(138).length).toBe(0);
    world.alice.clear();
    send(world, world.alice, 148, (w) => w.u8(255).u32(0).u8(0));
    expect(world.alice.find(165).length).toBe(2);
    expect(world.alice.find(135).length).toBe(1);
  });

  test("npc/sync/script forwards: 115, 117 say, 119, 136, 137", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.alice, 115, (w) => w.u16(5).u16(0x1234));
    expectSent(world.bob, 115, (r) => {
      expect(r.u8()).toBe(5);
      expect(r.u8()).toBe(0x34);
      expect(r.u8()).toBe(0); // discarded
      expect(r.u8()).toBe(0x12);
      expect(r.u16()).toBe(0x1234);
      expect(r.u8()).toBe(1);
    });
    world.bob.clear();
    send(world, world.alice, 117, (w) => w.u16(5).u16(0).string("hello npc"));
    expectSent(world.bob, 21, (r) => {
      expect(r.string()).toBe("hello npc");
      expect(r.u8()).toBe(0);
    });
    world.bob.clear();
    send(world, world.alice, 119, (w) =>
      w.u16(4).u32(42).u16(3).u16(4),
    );
    expectSent(world.bob, 175, (r) => {
      expect(r.u16()).toBe(42);
      expect(r.u8()).toBe(4);
      expect(r.u16()).toBe(0);
      const blob = r.bytes(20);
      expect(blob.length).toBe(20);
      expect(new DataView(blob.buffer, blob.byteOffset).getUint16(0)).toBe(3);
    });
    world.bob.clear();
    const blob = new Uint8Array(20).fill(7);
    send(world, world.alice, 136, (w) => w.u16(9).bytes(blob));
    expectSent(world.bob, 175, (r) => {
      expect(r.u16()).toBe(9);
      r.u8(); r.u16();
      expect([...r.bytes(20)]).toEqual([...blob]);
    });
    world.bob.clear();
    send(world, world.alice, 137, (w) => w.u16(9).u32(123));
    expectSent(world.bob, 137, (r) => {
      expect(r.u8()).toBe(1); // count
      expect(r.u16()).toBe(9);
      expect(r.u8()).toBe(0); // mode0 destroy
      expect(r.u32()).toBe(123);
    });
  });

  test("stageclear reports 153 from all occupants finish the match", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.alice, 153, (w) => w.u8(0).u8(1).u8(2));
    expect(world.alice.find(148).length).toBe(0);
    send(world, world.bob, 153, (w) => w.u8(1).u8(1).u8(2));
    expect(world.alice.find(148).length).toBe(1);
    expect(world.room.state).toBe("prepare");
  });

  test("kick 105 chief-only removes target slot and broadcasts 157", () => {
    const world = makeWorld();
    startMatch(world);
    send(world, world.bob, 105, (w) => w.string("kick").u16(0).u8(0).string(""));
    expect(world.room.slots[0]).not.toBeNull(); // bob is not chief
    send(world, world.alice, 105, (w) => w.string("kick").u16(1).u8(0).string("bye"));
    expect(world.room.slots[1]).toBeNull();
    expect(world.bob.roomId).toBeNull();
    expectSent(world.alice, 157, (r) => expect(r.u8()).toBe(1));
  });
});
