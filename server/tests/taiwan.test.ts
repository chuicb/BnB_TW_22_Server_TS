// Taiwan v22 profile: region mask 8, version 22, feature set from
// sub_5CEE8E case 8; conditional layouts for features 9/15/17 present,
// 5/6/23 absent; lobby strategy from channel type byte.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { SimClient } from "../src/client/simClient.ts";
import { loadConfig } from "../src/config.ts";
import {
  TAIWAN_V22,
  featureEnabled,
  regionTest,
  strategyForChannelType,
} from "../src/profile.ts";
import { startServer, type RunningServer } from "../src/server/server.ts";

describe("taiwan-v22 profile", () => {
  test("region/feature predicates match client semantics", () => {
    expect(TAIWAN_V22.regionMask).toBe(8);
    expect(TAIWAN_V22.clientVersion).toBe(22);
    // any-bit region test: only masks containing bit 8 are true
    expect(regionTest(8)).toBe(true);
    expect(regionTest(12)).toBe(true);
    expect(regionTest(1)).toBe(false);
    expect(regionTest(4)).toBe(false);
    expect(regionTest(68)).toBe(false);
    // feature set (sub_5CEE8E case 8)
    for (const id of [0, 1, 2, 7, 9, 10, 11, 14, 15, 16, 17, 19, 20, 21, 22, 24, 29, 30, 31, 33, 34, 35]) {
      expect(featureEnabled(id)).toBe(true);
    }
    for (const id of [5, 6, 23, 32]) expect(featureEnabled(id)).toBe(false);
  });

  test("strategy from channel type byte", () => {
    expect(strategyForChannelType(0)).toBe("normal");
    expect(strategyForChannelType(42)).toBe("normal");
    expect(strategyForChannelType(43)).toBe("ladder");
    expect(strategyForChannelType(71)).toBe("ladder");
    expect(strategyForChannelType(78)).toBe("mission");
    expect(strategyForChannelType(128)).toBe("exchange");
  });

  test("config defaults are taiwan v22 same-machine", () => {
    const cfg = loadConfig();
    expect(cfg.profile).toBe("taiwan-v22");
    expect(cfg.clientVersion).toBe(22);
    expect(cfg.port).toBe(3838);
    expect(cfg.advertiseHost).toBe("127.0.0.1");
    expect(cfg.sendChannelList).toBe(false);
  });
});

let server: RunningServer;
beforeAll(async () => {
  server = await startServer(
    loadConfig({ host: "127.0.0.1", port: 0, udpPort: 0, dbPath: ":memory:", advertisePort: 0 }),
  );
});
afterAll(() => server.stop());

async function login(username: string, password: string, channelType = 0): Promise<SimClient> {
  const client = await SimClient.connect("127.0.0.1", server.tcpPort);
  const version = await client.waitFor(0);
  const vr = version.reader();
  expect(vr.i16()).toBe(22); // min version
  expect(vr.i16()).toBe(22); // latest version (no patcher)
  vr.u32(); // header key
  expect(vr.string()).toBe("");
  expect(vr.u8()).toBe(1); // flag block
  vr.u8(); // discarded
  expect(vr.string()).toBe(""); // pack base path; no region-4 bytes, no feature-5 i16
  expect(vr.u32()).toBe(0); // fxdynimg
  expect(vr.u8()).toBe(0); // need_patch
  expect(vr.remaining).toBe(0);

  client.send(2, (w) => {
    w.u8(1).encString(username, 0x11223344).encString(password, 0x44332211);
    w.bytes(new Uint8Array(16)).u32(0);
  });
  const loginPkt = await client.waitFor(4);
  const lr = loginPkt.reader();
  expect(lr.u8()).toBe(0);
  lr.i16();
  const count = lr.u8();
  expect(count).toBe(1);
  for (let i = 0; i < count; i++) {
    lr.u32(); lr.u32(); lr.u32(); lr.u32();
    lr.string(); lr.u8(); lr.u32(); lr.string(); lr.u32();
    lr.u8(); lr.i16(); lr.u8(); lr.u8(); lr.u8(); lr.u32(); lr.i16();
  }
  lr.u8(); lr.u8(); lr.u8(); lr.u8(); lr.i16(); lr.u8(); // tail config
  expect(lr.u32()).toBe(0); // feature-9 list count
  expect(lr.remaining).toBe(0);

  const notice = await client.waitFor(11);
  const nr = notice.reader();
  expect(nr.string()).toBe("");
  nr.u16(); nr.u16(); nr.i16();
  expect(nr.u8()).toBe(0); // feature-17 mode
  expect(nr.u16()).toBe(0); // entry count
  expect(nr.i16()).toBe(0);
  expect(nr.remaining).toBe(0);

  client.send(5, (w) => w.u8(channelType).u32(0));
  await client.waitFor(7);
  client.close();

  const channel = await SimClient.connect("127.0.0.1", server.tcpPort);
  await channel.waitFor(0);
  // Real flow: send 6 on the new connection; server must restore the
  // channel type selected via send 5 on the previous connection.
  channel.send(6, (w) => w.u8(1).string(username).u32(1));
  const init = await channel.waitFor(16);
  const ir = init.reader();
  ir.u8(); ir.i8(); ir.u32(); ir.u32();
  ir.u32(); ir.u32(); ir.u32();
  expect(ir.string()).toBe("");
  expect(ir.i32()).toBe(0); // no feature-23 qmark block before tail count
  expect(ir.remaining).toBe(0);
  return channel;
}

describe("taiwan layouts on the wire", () => {
  test("normal channel: recv102 feature15, recv113 no slot loop, recv166 mode1, recv66 entry", async () => {
    const alice = await login("test1", "pass1", 0);
    alice.send(75, (w) => {
      // normal shape: title,password,mode,count,grades,extra,u32
      w.string("tw room").string("").u8(0).u8(1).u8(12).u8(0).u32(0);
    });
    const created = await alice.waitFor(79);
    const cr = created.reader();
    expect(cr.u8()).toBe(0);
    cr.u16(); cr.u32(); cr.u8(); cr.u8(); cr.u8();
    expect(cr.remaining).toBe(0);

    const setPlayer = await alice.waitFor(102);
    const sr = setPlayer.reader();
    sr.u8(); sr.u32(); sr.u8(); sr.u8(); sr.u8(); sr.u8();
    sr.bytes(3);
    // CUser
    sr.string(); sr.u8(); sr.u8(); sr.u32(); sr.u16();
    sr.u32(); sr.u32(); sr.u32(); sr.u32(); sr.u8();
    sr.u16(); sr.u16(); sr.u16(); sr.u16();
    sr.u32(); sr.u8();
    expect(sr.string()).toBe(""); // feature-15 string
    expect(sr.u32()).toBe(0); // feature-15 u32
    // accessory empty
    sr.u8(); sr.u8(); sr.u8(); sr.u8(); sr.u8(); sr.u32(); sr.u8();
    expect(sr.remaining).toBe(0);

    // recv 66 entry shape (sub_4A4FBD)
    const bob = await login("test2", "pass2", 0);
    bob.send(80, (w) => w.u16(0));
    const page = await bob.waitFor(66);
    const pr = page.reader();
    pr.u16();
    expect(pr.u8()).toBe(1);
    expect(pr.string()).toBe("tw room");
    pr.u8(); pr.u8(); pr.u32(); pr.u16();
    pr.u32(); pr.u32(); pr.u32(); pr.u32(); pr.u8();
    pr.u16(); pr.u16(); pr.u16(); pr.u16();
    expect(pr.remaining).toBe(0);

    alice.send(93, (w) => w.u32(7));
    await alice.waitFor(112);
    const sync = await alice.waitFor(113);
    const yr = sync.reader();
    // Normal: map tail directly, no slot loop
    expect(yr.u32()).toBe(7);
    yr.u16();
    expect(yr.string()).toBe("map7");
    yr.u32(); yr.u8(); yr.u8();
    expect(yr.u8()).toBe(0); // npc count
    expect(yr.remaining).toBe(0);

    const setup = await alice.waitFor(166);
    const er = setup.reader();
    expect(er.u8()).toBe(1); // mode 1 -> client acks send 129
    er.u32();
    expect(er.u16()).toBe(7);
    const flags = Array.from({ length: 8 }, () => er.u8());
    expect(flags[0]).toBe(1);
    expect(er.remaining).toBe(0);
    alice.close();
    bob.close();
  }, 15000);

  test("ladder channel: recv113 slot loop with inverted flag + feature15", async () => {
    const alice = await login("test1", "pass1", 50);
    alice.send(75, (w) => {
      // ladder shape: title,password,mode,count,grades,u32
      w.string("ladder room").string("").u8(0).u8(1).u8(12).u32(0);
    });
    const created = await alice.waitFor(79);
    const cr = created.reader();
    expect(cr.u8()).toBe(0);
    cr.u16(); cr.u32(); cr.u8(); // ladder recv79: no trailing 2 x u8
    expect(cr.remaining).toBe(0);
    await alice.waitFor(102);

    alice.send(93, (w) => w.u32(3));
    await alice.waitFor(112);
    const sync = await alice.waitFor(113);
    const yr = sync.reader();
    // slot 0 occupied: flag 0 + full record
    expect(yr.u8()).toBe(0);
    yr.bytes(3);
    yr.u32();
    yr.string(); yr.u8(); yr.u8(); yr.u32(); yr.u16();
    yr.u32(); yr.u32(); yr.u32(); yr.u32(); yr.u8();
    yr.u16(); yr.u16(); yr.u16(); yr.u16();
    yr.bytes(3);
    yr.u8(); // chief
    expect(yr.string()).toBe(""); // feature-15
    expect(yr.u32()).toBe(0);
    yr.u8(); yr.u8(); yr.u8(); yr.u8(); yr.u8(); yr.u32(); yr.u8(); // accessory
    // slots 1..7 empty: flag 1 + bytes3
    for (let slot = 1; slot < 8; slot++) {
      expect(yr.u8()).toBe(1);
      yr.bytes(3);
    }
    expect(yr.u32()).toBe(3);
    yr.u16();
    expect(yr.string()).toBe("map3");
    yr.u32(); yr.u8(); yr.u8(); yr.u8();
    expect(yr.remaining).toBe(0); // not all occupied: no trailing u8
    alice.close();
  }, 15000);
});
