// TCP framing for the two channels sharing the CPacketSocket engine
// (docs/01 §3-§5). Game: opcode u16, one undefined byte[1] (we send 0,
// ignore on receive). Connect: opcode u8, no byte[1].
// degree 0: plaintext payload, opcode bytes substitution-transformed.
// degree 1: len u16^mask, cipher(payload), CRC32 BE trailer.
// degree 2: len u16^mask, cipher(payload), CRC8 trailer.
// degree 3: len u32^mask, cipher(payload), CRC8 trailer.
// len is always the payload length. Keys start at 40, +=3 per packet/direction.
import {
  cipherDecrypt,
  cipherEncrypt,
  crc32,
  crc8,
  headerByte,
  HEADER_CONST_CLIENT_TO_SERVER,
  HEADER_CONST_SERVER_TO_CLIENT,
} from "./crypto.ts";
import { MASK_U16, MASK_U32, PacketReader, PacketWriter } from "./codec.ts";
import { substituteDecode, substituteEncode } from "./substitution.ts";

export type Channel = "game" | "connect";
export type Degree = 0 | 1 | 2 | 3;

export interface FramingState {
  /** Header key index k, 0..15. */
  k: number;
  sendKey: number;
  recvKey: number;
}

export function newFramingState(k: number): FramingState {
  return { k, sendKey: 40, recvKey: 40 };
}

function headerSize(channel: Channel, degree: Degree): number {
  // hdr + [byte1 game only] + length field
  const base = channel === "game" ? 2 : 1;
  return base + (degree === 3 ? 4 : 2);
}
function trailerSize(degree: Degree): number {
  return degree === 0 ? 0 : degree === 1 ? 4 : 1;
}

/**
 * Encode one packet. `payload` must already contain the opcode as its first
 * field, serialized at `degree` (see buildPayload). Advances state.sendKey.
 * direction: "s2c" uses header const 102, "c2s" uses 192 (simulated client).
 */
export function encodePacket(
  state: FramingState,
  channel: Channel,
  degree: Degree,
  payload: Uint8Array,
  direction: "s2c" | "c2s",
): Uint8Array {
  const n = payload.length;
  const total = headerSize(channel, degree) + n + trailerSize(degree);
  const out = new Uint8Array(total);
  const constForDir =
    direction === "s2c" ? HEADER_CONST_SERVER_TO_CLIENT : HEADER_CONST_CLIENT_TO_SERVER;
  out[0] = headerByte(state.k, constForDir, state.sendKey);
  let off = channel === "game" ? 2 : 1; // game byte[1] left 0 (undefined in client)
  if (degree === 3) {
    const v = (n ^ MASK_U32) >>> 0;
    out[off++] = v >>> 24;
    out[off++] = v >>> 16;
    out[off++] = v >>> 8;
    out[off++] = v;
  } else {
    const v = degree === 0 ? n & 0xffff : (n ^ MASK_U16) & 0xffff;
    out[off++] = v >>> 8;
    out[off++] = v;
  }
  if (degree === 0) {
    out.set(payload, off);
    // Opcode substitution (only when key != 0; keys start at 40, never 0 here).
    if (state.sendKey !== 0) {
      const opcodeBytes = channel === "game" ? 2 : 1;
      for (let i = 0; i < opcodeBytes && off + i < out.length; i++) {
        out[off + i] = substituteEncode(state.k, out[off + i] ?? 0);
      }
    }
  } else {
    out.set(cipherEncrypt(payload, state.sendKey), off);
    off += n;
    if (degree === 1) {
      const crc = crc32(payload, state.sendKey);
      out[off++] = crc >>> 24;
      out[off++] = crc >>> 16;
      out[off++] = crc >>> 8;
      out[off++] = crc;
    } else {
      out[off++] = crc8(payload, state.sendKey);
    }
  }
  state.sendKey = (state.sendKey + 3) >>> 0;
  return out;
}

/** Build a payload: opcode first field, then caller-written fields. */
export function buildPayload(
  channel: Channel,
  degree: Degree,
  opcode: number,
  fill?: (w: PacketWriter) => void,
): Uint8Array {
  const w = new PacketWriter(degree);
  if (channel === "game") w.u16(opcode);
  else w.u8(opcode);
  fill?.(w);
  return w.build();
}

export type DecodeResult =
  | { status: "need-more" }
  | { status: "error"; reason: string }
  | { status: "packet"; channel: Channel; degree: Degree; opcode: number; payload: Uint8Array; consumed: number };

/**
 * Try to decode one packet from the head of `buf`. On success advances
 * state.recvKey. `acceptKZeroHeader` allows the first client packet whose
 * header was computed with k=0 before the version reply was processed
 * (docs/01 §5.1). Header/CRC failure is an error: the real client leaves the
 * buffer unconsumed and the stream wedges; the server closes the connection.
 */
export function tryDecodePacket(
  state: FramingState,
  channel: Channel,
  degree: Degree,
  buf: Uint8Array,
  direction: "s2c" | "c2s",
  acceptKZeroHeader = false,
): DecodeResult {
  const hs = headerSize(channel, degree);
  if (buf.length < hs) return { status: "need-more" };
  const constForDir =
    direction === "s2c" ? HEADER_CONST_SERVER_TO_CLIENT : HEADER_CONST_CLIENT_TO_SERVER;
  const hdr = buf[0] ?? 0;
  const expected = headerByte(state.k, constForDir, state.recvKey);
  const expectedK0 = headerByte(0, constForDir, state.recvKey);
  if (hdr !== expected && !(acceptKZeroHeader && hdr === expectedK0)) {
    return { status: "error", reason: `header byte mismatch got=${hdr} expected=${expected}` };
  }
  let off = channel === "game" ? 2 : 1;
  let n: number;
  if (degree === 3) {
    const v =
      (((buf[off] ?? 0) << 24) |
        ((buf[off + 1] ?? 0) << 16) |
        ((buf[off + 2] ?? 0) << 8) |
        (buf[off + 3] ?? 0)) >>>
      0;
    n = (v ^ MASK_U32) >>> 0;
    off += 4;
  } else {
    const v = (((buf[off] ?? 0) << 8) | (buf[off + 1] ?? 0)) & 0xffff;
    n = degree === 0 ? v : v ^ MASK_U16;
    off += 2;
  }
  if (n > 0x1fffe) return { status: "error", reason: `payload too large ${n}` };
  const total = hs + n + trailerSize(degree);
  if (buf.length < total) return { status: "need-more" };
  const wirePayload = buf.slice(off, off + n);
  let payload: Uint8Array;
  if (degree === 0) {
    payload = Uint8Array.from(wirePayload);
    if (state.recvKey !== 0) {
      const opcodeBytes = channel === "game" ? 2 : 1;
      for (let i = 0; i < opcodeBytes && i < payload.length; i++) {
        payload[i] = substituteDecode(state.k, payload[i] ?? 0);
      }
    }
  } else {
    payload = cipherDecrypt(wirePayload, state.recvKey);
    if (degree === 1) {
      const t = off + n;
      const trailer =
        (((buf[t] ?? 0) << 24) |
          ((buf[t + 1] ?? 0) << 16) |
          ((buf[t + 2] ?? 0) << 8) |
          (buf[t + 3] ?? 0)) >>>
        0;
      if (trailer !== crc32(payload, state.recvKey)) {
        return { status: "error", reason: "crc32 mismatch" };
      }
    } else if ((buf[off + n] ?? 0) !== crc8(payload, state.recvKey)) {
      return { status: "error", reason: "crc8 mismatch" };
    }
  }
  const reader = new PacketReader(payload, degree);
  const opcode = channel === "game" ? reader.u16() : reader.u8();
  state.recvKey = (state.recvKey + 3) >>> 0;
  return { status: "packet", channel, degree, opcode, payload, consumed: total };
}
