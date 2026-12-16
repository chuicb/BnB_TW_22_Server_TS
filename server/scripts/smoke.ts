// Standalone end-to-end smoke: boots a server on ephemeral ports with an
// in-memory DB, then walks two simulated clients through
// version -> login -> channel -> tables -> lobby -> create/join -> ready ->
// start -> ack. Exits non-zero on any failed assertion.
import { SimClient } from "../src/client/simClient.ts";
import { loadConfig } from "../src/config.ts";
import { startServer } from "../src/server/server.ts";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`assertion failed: ${label}`);
  console.log(`  ok ${label}`);
}

const server = await startServer(
  loadConfig({ host: "127.0.0.1", port: 0, udpPort: 0, dbPath: ":memory:" }),
);
console.log(`server tcp=${server.tcpPort} udp=${server.udpPort}`);

async function loginEnter(username: string, password: string): Promise<SimClient> {
  const c1 = await SimClient.connect("127.0.0.1", server.tcpPort);
  const version = await c1.waitFor(0);
  assert(version.channel === "connect", `${username} connect version reply`);
  c1.send(2, (w) => {
    w.u8(1).encString(username, 0x11223344).encString(password, 0x44332211);
    w.bytes(new Uint8Array(16)).u32(0);
  });
  assert((await c1.waitFor(4)).reader().u8() === 0, `${username} login result 0`);
  await c1.waitFor(11);
  c1.send(0, (w) => w.u32(0).u32(0).u32(0).u32(0));
  for (const op of [189, 2, 1, 53]) await c1.waitFor(op);
  assert(true, `${username} cache sync 189/2/1/53`);
  c1.send(5, (w) => w.u8(0).u32(0));
  assert((await c1.waitFor(7)).reader().u8() === 1, `${username} channel redirect`);
  c1.close();
  const c2 = await SimClient.connect("127.0.0.1", server.tcpPort);
  await c2.waitFor(0);
  c2.send(6, (w) => w.u8(1).string(username).u32(1));
  await c2.waitFor(16);
  c2.send(276);
  await c2.waitFor(193);
  c2.send(278);
  await c2.waitFor(200);
  c2.send(281);
  await c2.waitFor(210);
  assert(true, `${username} enter channel + three tables`);
  return c2;
}

try {
  const alice = await loginEnter("test1", "pass1");
  alice.send(75, (w) => w.string("smoke room").string("").u8(0).u8(1).u8(12).u8(0).u32(0));
  const created = await alice.waitFor(79);
  const cr = created.reader();
  assert(cr.u8() === 0, "create room result 0");
  const listIndex = cr.u16();
  const sessionId = cr.u32();
  await alice.waitFor(102);
  alice.send(87, (w) => w.u16(7).u32(0));
  assert((await alice.waitFor(109)).reader().u16() === 7, "map selected");

  const bob = await loginEnter("test2", "pass2");
  await bob.waitFor(82);
  bob.send(76, (w) => w.u16(listIndex).u32(sessionId).string("").u8(1).u8(12));
  assert((await bob.waitFor(80)).reader().u8() === 0, "join room result 0");
  await bob.waitFor(102);
  await alice.waitFor(102);

  bob.send(86, (w) => w.u8(1).u32(7));
  await alice.waitFor(104);
  await bob.waitFor(104);
  assert(true, "ready toggle broadcast");

  alice.send(93, (w) => w.u32(7));
  for (const c of [alice, bob]) {
    assert((await c.waitFor(112)).reader().u8() === 0, "start result 0");
    await c.waitFor(113);
    await c.waitFor(166);
  }
  assert(true, "start sync 113 + setup 166");

  alice.send(129, (w) => w.u8(1));
  bob.send(130, (w) => w.u8(1));
  await alice.waitFor(138);
  await alice.waitFor(135);
  assert(true, "spawn 138 + timing 135 after acks");

  alice.close();
  bob.close();
  console.log("SMOKE PASS");
} finally {
  server.stop();
}
