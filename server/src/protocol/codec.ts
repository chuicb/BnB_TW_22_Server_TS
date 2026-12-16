// Field serialization (docs/02). Big-endian primitives; degree>=1 fields are
// XOR-obfuscated at write time (u8^0x5A, u16^0xA569, u32^0x96CA5395,
// u64 low half ^0x71B18589, bytes chunked 4/2/1 by remaining length).
// Strings: u16 length prefix, no NUL, raw bytes; length >0x7FFF writes empty.
// Reads past the end return 0 and do not advance the cursor (client semantics);
// `truncated` is set so the server can log instead of silently misparsing.
import { cipherDecrypt, cipherEncrypt } from "./crypto.ts";

export const MASK_U8 = 0x5a;
export const MASK_U16 = 0xa569;
export const MASK_U32 = 0x96ca5395;
export const MASK_U64_LO = 0x71b18589;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

export class PacketWriter {
  private chunks: number[] = [];
  constructor(readonly degree: number) {}

  private get obfuscate(): boolean {
    return this.degree >= 1 && this.degree <= 3;
  }
  private push(...bytes: number[]): this {
    for (const b of bytes) this.chunks.push(b & 0xff);
    return this;
  }

  u8(v: number): this {
    return this.push(this.obfuscate ? (v & 0xff) ^ MASK_U8 : v & 0xff);
  }
  i8(v: number): this {
    return this.u8(v);
  }
  bool(v: boolean): this {
    return this.u8(v ? 1 : 0);
  }
  u16(v: number): this {
    const x = this.obfuscate ? ((v & 0xffff) ^ MASK_U16) & 0xffff : v & 0xffff;
    return this.push(x >>> 8, x);
  }
  i16(v: number): this {
    return this.u16(v);
  }
  u32(v: number): this {
    const x = (this.obfuscate ? (v ^ MASK_U32) : v) >>> 0;
    return this.push(x >>> 24, x >>> 16, x >>> 8, x);
  }
  i32(v: number): this {
    return this.u32(v);
  }
  u64(v: bigint): this {
    const hi = Number((v >> 32n) & 0xffffffffn);
    const lo = Number(v & 0xffffffffn);
    // Proved asymmetry: high half plaintext, low half masked (degree>=1).
    this.push(hi >>> 24, hi >>> 16, hi >>> 8, hi);
    const x = (this.obfuscate ? lo ^ MASK_U64_LO : lo) >>> 0;
    return this.push(x >>> 24, x >>> 16, x >>> 8, x);
  }
  /** Raw bytes, chunk-obfuscated by remaining length (4/2/1) when degree>=1. */
  bytes(data: Uint8Array): this {
    const out = this.obfuscate ? chunkXor(data) : data;
    for (const b of out) this.chunks.push(b);
    return this;
  }
  /** Fixed-size zero padding (unknown/reserved fields). */
  zeros(n: number): this {
    return this.bytes(new Uint8Array(n));
  }
  string(s: string): this {
    const data = textEncoder.encode(s);
    if (data.length > 0x7fff) {
      this.u16(0);
      return this;
    }
    this.u16(data.length);
    return this.bytes(data);
  }
  /** Encrypted string: u16 len + cipher(bytes, key); no field XOR (docs/02 §3). */
  encString(s: string, key: number): this {
    const data = textEncoder.encode(s);
    if (data.length > 0x7fff) {
      this.u16(0);
      return this;
    }
    this.u16(data.length);
    const enc = cipherEncrypt(data, key);
    for (const b of enc) this.chunks.push(b);
    return this;
  }
  /**
   * Smart-stream blob (docs/02 §4): degree>=1 writes u32 length + chunkXor(buf);
   * degree 0 writes buf raw. buf itself is [0x18][u32 LE body_len][body].
   */
  smartStream(buf: Uint8Array): this {
    if (this.obfuscate) {
      this.u32(buf.length);
      return this.bytes(buf);
    }
    for (const b of buf) this.chunks.push(b);
    return this;
  }
  build(): Uint8Array {
    return Uint8Array.from(this.chunks);
  }
  get length(): number {
    return this.chunks.length;
  }
}

/** Bytes obfuscation: remaining>=4 -> u32 mask, 2-3 -> u16 mask, 1 -> u8 mask. */
export function chunkXor(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  let i = 0;
  while (i < data.length) {
    const remaining = data.length - i;
    if (remaining >= 4) {
      const v =
        (((data[i] ?? 0) << 24) |
          ((data[i + 1] ?? 0) << 16) |
          ((data[i + 2] ?? 0) << 8) |
          (data[i + 3] ?? 0)) >>>
        0;
      const x = (v ^ MASK_U32) >>> 0;
      out[i] = x >>> 24;
      out[i + 1] = x >>> 16;
      out[i + 2] = x >>> 8;
      out[i + 3] = x;
      i += 4;
    } else if (remaining >= 2) {
      const v = (((data[i] ?? 0) << 8) | (data[i + 1] ?? 0)) & 0xffff;
      const x = (v ^ MASK_U16) & 0xffff;
      out[i] = x >>> 8;
      out[i + 1] = x;
      i += 2;
    } else {
      out[i] = (data[i] ?? 0) ^ MASK_U8;
      i += 1;
    }
  }
  return out;
}

export class PacketReader {
  cursor = 0;
  truncated = false;
  constructor(
    readonly data: Uint8Array,
    readonly degree: number,
  ) {}

  private get obfuscate(): boolean {
    return this.degree >= 1 && this.degree <= 3;
  }
  get remaining(): number {
    return this.data.length - this.cursor;
  }
  private need(n: number): boolean {
    if (this.cursor + n > this.data.length) {
      this.truncated = true;
      return false;
    }
    return true;
  }

  u8(): number {
    if (!this.need(1)) return 0;
    const b = this.data[this.cursor++] ?? 0;
    return this.obfuscate ? b ^ MASK_U8 : b;
  }
  i8(): number {
    const v = this.u8();
    return v > 0x7f ? v - 0x100 : v;
  }
  bool(): boolean {
    return this.u8() !== 0;
  }
  u16(): number {
    if (!this.need(2)) return 0;
    const v = (((this.data[this.cursor] ?? 0) << 8) | (this.data[this.cursor + 1] ?? 0)) & 0xffff;
    this.cursor += 2;
    return this.obfuscate ? v ^ MASK_U16 : v;
  }
  i16(): number {
    const v = this.u16();
    return v > 0x7fff ? v - 0x10000 : v;
  }
  u32(): number {
    if (!this.need(4)) return 0;
    const v =
      (((this.data[this.cursor] ?? 0) << 24) |
        ((this.data[this.cursor + 1] ?? 0) << 16) |
        ((this.data[this.cursor + 2] ?? 0) << 8) |
        (this.data[this.cursor + 3] ?? 0)) >>>
      0;
    this.cursor += 4;
    return (this.obfuscate ? v ^ MASK_U32 : v) >>> 0;
  }
  i32(): number {
    return this.u32() | 0;
  }
  u64(): bigint {
    if (!this.need(8)) return 0n;
    const hi = this.readRawU32BE();
    const loRaw = this.readRawU32BE();
    const lo = (this.obfuscate ? loRaw ^ MASK_U64_LO : loRaw) >>> 0;
    return (BigInt(hi) << 32n) | BigInt(lo);
  }
  private readRawU32BE(): number {
    const v =
      (((this.data[this.cursor] ?? 0) << 24) |
        ((this.data[this.cursor + 1] ?? 0) << 16) |
        ((this.data[this.cursor + 2] ?? 0) << 8) |
        (this.data[this.cursor + 3] ?? 0)) >>>
      0;
    this.cursor += 4;
    return v;
  }
  bytes(n: number): Uint8Array {
    if (!this.need(n)) return new Uint8Array(0);
    const raw = this.data.slice(this.cursor, this.cursor + n);
    this.cursor += n;
    return this.obfuscate ? chunkXor(raw) : raw;
  }
  string(): string {
    const len = this.u16();
    if (len === 0) return "";
    if (!this.need(len)) return "";
    const raw = this.bytes(len);
    return textDecoder.decode(raw);
  }
  encString(key: number): string {
    const len = this.u16();
    if (len === 0) return "";
    if (!this.need(len)) return "";
    const raw = this.data.slice(this.cursor, this.cursor + len);
    this.cursor += len;
    return textDecoder.decode(cipherDecrypt(raw, key));
  }
  smartStream(): Uint8Array {
    if (this.obfuscate) {
      const len = this.u32();
      return this.bytes(len);
    }
    const rest = this.data.slice(this.cursor);
    this.cursor = this.data.length;
    return rest;
  }
}
