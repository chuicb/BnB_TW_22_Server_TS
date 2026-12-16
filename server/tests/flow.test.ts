// End-to-end smoke: simulated clients walk Connect version -> login ->
// channel -> tables -> lobby -> create/join room -> ready -> start -> ack.
// Asserts key response opcodes and fields (our documented assumptions).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { SimClient } from "../src/client/simClient.ts";
import { loadConfig } from "../src/config.ts";
import { startServer, type RunningServer } from "../src/server/server.ts";
import { decodeUdpFrames, encodeUdpFrame } from "../src/server/udp.ts";

let server: RunningServer;

beforeAll(async () => {
  server = await startServer(
    loadConfig({ host: "127.0.0.1", port: 0, udpPort: 0, dbPath: ":memory:", advertisePort: 0 }),
  );
});
afterAll(() => server.stop());

async function loginAndEnter(username: string, password: string): Promise<SimClient> {
  const client = await SimClient.connect("127.0.0.1", server.tcpPort);
  const version = await client.waitFor(0);
  expect(version.channel).toBe("connect");
  const vr = version.reader();
  expect(vr.i16()).toBe(server.config.clientVersion);
  expect(vr.i16()).toBe(server.config.clientVersion);
  expect(vr.u32()).toBe(server.config.headerKey);

  client.send(2, (w) => {
    w.u8(1);
    w.encString(username, 0x11223344);
    w.encString(password, 0x44332211);
    w.bytes(new Uint8Array(16));
    w.u32(0);
  });
  const login = await client.waitFor(4);
  expect(login.reader().u8()).toBe(0); // success
  await client.waitFor(11); // notice

  client.send(9, (w) => w.u32(0x12345678));
  const adler = await client.waitFor(76);
  expect(adler.reader().u32()).toBe(0x12345678);

  client.send(0, (w) => w.u32(0).u32(0).u32(0).u32(0));
  for (const op of [189, 2, 1, 53]) {
    const p = await client.waitFor(op);
    expect(p.reader().u8()).toBe(0); // has_update = 0
  }

  client.send(5, (w) => w.u8(0).u32(0));
  const redirect = await client.waitFor(7);
  const rr = redirect.reader();
  expect(rr.u8()).toBe(1); // success branch
  rr.u8();
  rr.u32();
  expect(rr.u32()).toBe(0x7f000001);
  client.close();

  // Reconnect to channel server and replay credentials (send 6).
  const channel = await SimClient.connect("127.0.0.1", server.tcpPort);
  await channel.waitFor(0);
  channel.send(6, (w) => w.u8(1).string(username).u32(1));
  const init = await channel.waitFor(16);
  const ir = init.reader();
  ir.u8();
  ir.i8();
  ir.u32();
  ir.u32();
  expect(ir.u32()).toBe(0); // fxstock adler (forces table request)
  expect(ir.u32()).toBe(0);
  expect(ir.u32()).toBe(0);

  channel.send(276);
  await channel.waitFor(193);
  channel.send(278);
  await channel.waitFor(200);
  channel.send(281);
  await channel.waitFor(210);
  return channel;
}

describe("core flow", () => {
  test("login -> channel -> lobby -> room -> start", async () => {
    const alice = await loginAndEnter("test1", "pass1");

    alice.send(80, (w) => w.u16(0));
    const page = await alice.waitFor(66);
    const pr = page.reader();
    expect(pr.u16()).toBe(0);
    expect(pr.u8()).toBe(0); // no rooms yet

    alice.send(75, (w) => {
      w.string("smoke room").string("").u8(0).u8(1).u8(12).u8(0).u32(0);
    });
    const created = await alice.waitFor(79);
    const cr = created.reader();
    expect(cr.u8()).toBe(0);
    const listIndex = cr.u16();
    const sessionId = cr.u32();
    expect(sessionId).toBeGreaterThan(0);
    await alice.waitFor(102); // set player (self)

    alice.send(87, (w) => w.u16(7).u32(0));
    const mapChanged = await alice.waitFor(109);
    expect(mapChanged.reader().u16()).toBe(7);

    const bob = await loginAndEnter("test2", "pass2");
    const entry = await bob.waitFor(82);
    const er = entry.reader();
    expect(er.u16()).toBe(listIndex);
    expect(er.u32()).toBe(sessionId);
    expect(er.string()).toBe("smoke room");

    bob.send(76, (w) => {
      w.u16(listIndex).u32(sessionId).string("").u8(1).u8(12);
    });
    const joined = await bob.waitFor(80);
    expect(joined.reader().u8()).toBe(0);
    await bob.waitFor(102);
    await alice.waitFor(102); // bob's set-player broadcast

    // Chat inside room.
    bob.send(22, (w) => w.u8(0).string("hello"));
    const chat = await alice.waitFor(21);
    expect(chat.reader().string()).toBe("hello");

    // Ready toggle.
    bob.send(86, (w) => w.u8(1).u32(7));
    await alice.waitFor(104);
    await bob.waitFor(104);

    // Start game (alice is chief).
    alice.send(93, (w) => w.u32(7));
    for (const c of [alice, bob]) {
      const result = await c.waitFor(112);
      expect(result.reader().u8()).toBe(0);
      const sync = await c.waitFor(113);
      expect(sync.payload.length).toBeGreaterThan(20);
      await c.waitFor(166);
    }

    // Bomber sync echo 113 -> 144 to peer.
    alice.send(113, (w) => w.u8(0x10).u16(100).u16(200));
    const echo = await bob.waitFor(144);
    const echoReader = echo.reader();
    expect(echoReader.u8()).toBe(0x10);
    expect(echoReader.u16()).toBe(100);
    expect(echoReader.u16()).toBe(200);

    // Start acks -> spawn + timing.
    alice.send(129, (w) => w.u8(1));
    bob.send(130, (w) => w.u8(1));
    await alice.waitFor(138);
    await alice.waitFor(135);
    await bob.waitFor(138);

    // Unknown opcode must not crash the connection.
    alice.send(999, (w) => w.u32(42));
    alice.send(14, (w) => w.u32(777).u32(0));
    const pong = await alice.waitFor(18);
    expect(pong.reader().u32()).toBe(777);

    // Leave + disconnect cleanup.
    bob.send(98, (w) => w.u8(0));
    await alice.waitFor(103);
    bob.close();
    alice.close();
  }, 15000);

  test("wrong password gets login result 1", async () => {
    const client = await SimClient.connect("127.0.0.1", server.tcpPort);
    await client.waitFor(0);
    client.send(2, (w) => {
      w.u8(1);
      w.encString("test1", 0x11223344);
      w.encString("wrong", 0x44332211);
      w.bytes(new Uint8Array(16));
      w.u32(0);
    });
    const result = await client.waitFor(4);
    expect(result.reader().u8()).toBe(1);
    client.close();
  });
});

describe("udp relay", () => {
  test("register + forward preserves payload incl. UDP2 nibble byte", async () => {
    // Receiver is an unconnected dgram socket (like the real client).
    // Sandboxes may block its unconnected sendto (EPERM), so register its
    // address directly instead of via a type-0 datagram.
    const { createSocket } = await import("node:dgram");
    const received: Uint8Array[] = [];
    const peerB = createSocket("udp4");
    peerB.on("message", (msg) => received.push(new Uint8Array(msg)));
    await new Promise<void>((resolve) => peerB.bind(0, "127.0.0.1", resolve));
    server.udp.registerPeer(1, "127.0.0.1", peerB.address().port);

    const peerA = await Bun.udpSocket({
      connect: { hostname: "127.0.0.1", port: server.udpPort },
    });
    peerA.send(encodeUdpFrame(Uint8Array.from([0, 0]))); // register slot 0
    await Bun.sleep(50);
    expect(server.udp.peerCount()).toBeGreaterThanOrEqual(2);
    // type1, slot0, opcode u16=2, packed nibble (3<<4|5), state, x, y
    const payload = Uint8Array.from([1, 0, 0, 2, 0x35, 1, 0, 100, 0, 200]);
    peerA.send(encodeUdpFrame(payload));
    await Bun.sleep(150);
    expect(received.length).toBe(1);
    const frames = decodeUdpFrames(received[0] as Uint8Array);
    expect(frames.length).toBe(1);
    expect(frames[0]).toEqual(payload);
    peerA.close();
    peerB.close();
  });
});
