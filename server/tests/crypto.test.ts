import { describe, expect, test } from "bun:test";
import { PacketReader, PacketWriter, chunkXor } from "../src/protocol/codec.ts";
import {
  cipherDecrypt,
  cipherEncrypt,
  crc32,
  crc8,
  deriveKFromHeaderByte,
  headerByte,
} from "../src/protocol/crypto.ts";
import {
  buildPayload,
  encodePacket,
  newFramingState,
  tryDecodePacket,
  type Channel,
  type Degree,
} from "../src/protocol/framing.ts";
import { substituteDecode, substituteEncode } from "../src/protocol/substitution.ts";

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join(" ");

describe("docs/01 §9 test vector", () => {
  test("game degree2 opcode109 u8=1 string=AB", () => {
    const payload = buildPayload("game", 2, 109, (w) => w.u8(1).string("AB"));
    expect(hex(payload)).toBe("a5 04 5b a5 6b e4 2b");
    expect(hex(cipherEncrypt(payload, 40))).toBe("11 19 6e f6 ce e0 70");
    expect(crc8(payload, 40)).toBe(0x75);
    expect(crc32(payload, 40)).toBe(0x4b5ad365);

    const state = newFramingState(0);
    const wire = encodePacket(state, "game", 2, payload, "c2s");
    // 0f = header (k=0): (0+231) ^ (192+40) = 231 ^ 232 = 0x0F.
    // NOTE: docs/01 §9 prints 0xAB here; that is an arithmetic error in the
    // doc — the formula itself is proved from 0x699B20 (see ASSUMPTIONS A-HDR).
    // 00 = byte[1] (undefined in client, we send 0), a5 6e = len 7 ^ 0xA569.
    expect(hex(wire)).toBe("0f 00 a5 6e 11 19 6e f6 ce e0 70 75");
    expect(state.sendKey).toBe(43);
  });
});

describe("cipher", () => {
  test("roundtrip lengths 0..33, several keys", () => {
    for (const key of [0, 40, 43, 0x11223344, 0xffffffff]) {
      for (let len = 0; len <= 33; len++) {
        const plain = Uint8Array.from({ length: len }, (_, i) => (i * 37 + len) & 0xff);
        expect(cipherDecrypt(cipherEncrypt(plain, key), key)).toEqual(plain);
      }
    }
  });
});

describe("header byte", () => {
  test("k derivation inverts s2c header", () => {
    for (let k = 0; k < 16; k++) {
      const hdr = headerByte(k, 102, 40);
      expect(deriveKFromHeaderByte(hdr, 40)).toBe(k);
    }
  });
  test("substitution dec is inverse of enc for all rows", () => {
    for (let k = 0; k < 16; k++) {
      for (let b = 0; b < 256; b++) {
        expect(substituteDecode(k, substituteEncode(k, b))).toBe(b);
      }
    }
    expect(substituteEncode(3, 0)).toBe(0);
    expect(substituteEncode(3, 1)).toBe(1);
  });
});

describe("framing roundtrip", () => {
  const channels: Channel[] = ["game", "connect"];
  const degrees: Degree[] = [0, 1, 2, 3];
  for (const channel of channels) {
    for (const degree of degrees) {
      test(`${channel} degree ${degree}`, () => {
        const sender = newFramingState(5);
        const receiver = newFramingState(5);
        for (let i = 0; i < 3; i++) {
          const opcode = channel === "game" ? 100 + i : i;
          const payload = buildPayload(channel, degree, opcode, (w) =>
            w.u8(7).u16(0x1234).u32(0xdeadbeef).string("hello"),
          );
          const wire = encodePacket(sender, channel, degree, payload, "s2c");
          const result = tryDecodePacket(receiver, channel, degree, wire, "s2c");
          expect(result.status).toBe("packet");
          if (result.status === "packet") {
            expect(result.opcode).toBe(opcode);
            expect(result.payload).toEqual(payload);
            expect(result.consumed).toBe(wire.length);
          }
        }
        expect(sender.sendKey).toBe(49);
        expect(receiver.recvKey).toBe(49);
      });
    }
  }
  test("need-more and header error", () => {
    const sender = newFramingState(2);
    const receiver = newFramingState(2);
    const payload = buildPayload("game", 2, 109, (w) => w.u8(1));
    const wire = encodePacket(sender, "game", 2, payload, "c2s");
    expect(tryDecodePacket(receiver, "game", 2, wire.slice(0, 3), "c2s").status).toBe("need-more");
    const bad = Uint8Array.from(wire);
    bad[0] = (bad[0] ?? 0) ^ 0xff;
    expect(tryDecodePacket(receiver, "game", 2, bad, "c2s").status).toBe("error");
    const badCrc = Uint8Array.from(wire);
    badCrc[badCrc.length - 1] = (badCrc[badCrc.length - 1] ?? 0) ^ 0xff;
    expect(tryDecodePacket(receiver, "game", 2, badCrc, "c2s").status).toBe("error");
  });
  test("first packet with k=0 header accepted when allowed", () => {
    const client = newFramingState(0); // k unknown yet
    const server = newFramingState(7);
    const payload = buildPayload("game", 2, 2, (w) => w.u8(1));
    const wire = encodePacket(client, "game", 2, payload, "c2s");
    expect(tryDecodePacket(server, "game", 2, wire, "c2s", true).status).toBe("packet");
  });
});

describe("codec", () => {
  test("primitives roundtrip degree 0 and 3", () => {
    for (const degree of [0, 3]) {
      const w = new PacketWriter(degree);
      w.u8(0xab).i8(-5).u16(0x1234).i16(-1234).u32(0xdeadbeef).i32(-99)
        .u64(0x1122334455667788n).string("BnB").bool(true);
      const r = new PacketReader(w.build(), degree);
      expect(r.u8()).toBe(0xab);
      expect(r.i8()).toBe(-5);
      expect(r.u16()).toBe(0x1234);
      expect(r.i16()).toBe(-1234);
      expect(r.u32()).toBe(0xdeadbeef);
      expect(r.i32()).toBe(-99);
      expect(r.u64()).toBe(0x1122334455667788n);
      expect(r.string()).toBe("BnB");
      expect(r.bool()).toBe(true);
      expect(r.truncated).toBe(false);
    }
  });
  test("u64 obfuscation asymmetry: high half plaintext", () => {
    const w = new PacketWriter(2);
    w.u64(0x1122334455667788n);
    const bytes = w.build();
    expect(hex(bytes.slice(0, 4))).toBe("11 22 33 44");
    expect(hex(bytes.slice(4))).not.toBe("55 66 77 88");
  });
  test("bytes chunk xor depends on remaining length", () => {
    expect(hex(chunkXor(new TextEncoder().encode("AB")))).toBe("e4 2b");
    expect(chunkXor(chunkXor(new TextEncoder().encode("ABCDE")))).toEqual(
      new TextEncoder().encode("ABCDE"),
    );
  });
  test("string over 0x7FFF writes empty", () => {
    const w = new PacketWriter(0);
    w.string("x".repeat(0x8000));
    expect(hex(w.build())).toBe("00 00");
  });
  test("encString roundtrip", () => {
    const w = new PacketWriter(2);
    w.encString("test1", 0x11223344).encString("pass1", 0x44332211);
    const r = new PacketReader(w.build(), 2);
    expect(r.encString(0x11223344)).toBe("test1");
    expect(r.encString(0x44332211)).toBe("pass1");
  });
  test("read past end returns 0, cursor does not advance", () => {
    const r = new PacketReader(Uint8Array.from([0x01]), 0);
    expect(r.u16()).toBe(0);
    expect(r.cursor).toBe(0);
    expect(r.truncated).toBe(true);
    expect(r.u8()).toBe(1);
  });
});
