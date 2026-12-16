// Payload cipher, CRCs and header byte. All algorithms proved from CA.exe
// implementation bodies; see ~/workspace/bnb-reverse/docs/01 §5-§6.

/**
 * Payload cipher (encrypt 0x695B00 / decrypt 0x695BA0).
 * Little-endian u32 chain: C[0]=P[0]^k0, C[i]=P[i]^P[i-1]^k_i,
 * k0 = key ^ 0x53351D9C, k_i = k_{i-1} - 1674226915 (mod 2^32).
 * Tail bytes (<4) XOR with the last plaintext u32's low->high bytes
 * (or k0's bytes when there is no complete u32).
 */
export function cipherEncrypt(plain: Uint8Array, key: number): Uint8Array {
  const out = new Uint8Array(plain.length);
  const k0 = (key ^ 0x53351d9c) >>> 0;
  const words = Math.floor(plain.length / 4);
  let k = k0;
  let prevPlain = 0;
  for (let i = 0; i < words; i++) {
    const p = readU32LE(plain, i * 4);
    const c = i === 0 ? (p ^ k) >>> 0 : (p ^ prevPlain ^ k) >>> 0;
    writeU32LE(out, i * 4, c);
    prevPlain = p;
    k = (k - 1674226915) >>> 0;
  }
  const tailStart = words * 4;
  for (let i = tailStart; i < plain.length; i++) {
    const keyByte =
      words > 0
        ? (prevPlain >>> (8 * (i - tailStart))) & 0xff
        : (k0 >>> (8 * i)) & 0xff;
    out[i] = (plain[i] ?? 0) ^ keyByte;
  }
  return out;
}

export function cipherDecrypt(cipher: Uint8Array, key: number): Uint8Array {
  const out = new Uint8Array(cipher.length);
  const k0 = (key ^ 0x53351d9c) >>> 0;
  const words = Math.floor(cipher.length / 4);
  let k = k0;
  let prevPlain = 0;
  for (let i = 0; i < words; i++) {
    const c = readU32LE(cipher, i * 4);
    const p = i === 0 ? (c ^ k) >>> 0 : (c ^ prevPlain ^ k) >>> 0;
    writeU32LE(out, i * 4, p);
    prevPlain = p;
    k = (k - 1674226915) >>> 0;
  }
  const tailStart = words * 4;
  for (let i = tailStart; i < cipher.length; i++) {
    const keyByte =
      words > 0
        ? (prevPlain >>> (8 * (i - tailStart))) & 0xff
        : (k0 >>> (8 * i)) & 0xff;
    out[i] = (cipher[i] ?? 0) ^ keyByte;
  }
  return out;
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (
    ((buf[off] ?? 0) |
      ((buf[off + 1] ?? 0) << 8) |
      ((buf[off + 2] ?? 0) << 16) |
      ((buf[off + 3] ?? 0) << 24)) >>>
    0
  );
}
function writeU32LE(buf: Uint8Array, off: number, v: number): void {
  buf[off] = v & 0xff;
  buf[off + 1] = (v >>> 8) & 0xff;
  buf[off + 2] = (v >>> 16) & 0xff;
  buf[off + 3] = (v >>> 24) & 0xff;
}

// CRC8: poly 0x107 (x^8+x^2+x+1), crc = table[(crc^b)&0xFF], seed = key&0xFF.
// Used as degree 2/3 trailer (seed=current key) and MTUDP frame CRC (seed 0).
const CRC8_TABLE = buildCrc8Table();
function buildCrc8Table(): Uint8Array {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
    table[i] = crc;
  }
  return table;
}
export function crc8(data: Uint8Array, seed: number): number {
  let crc = seed & 0xff;
  for (const b of data) crc = CRC8_TABLE[(crc ^ b) & 0xff] ?? 0;
  return crc;
}

// CRC32: MSB-first, poly 0x04C11DB7, seed = full key, no final XOR.
// Degree 1 trailer only (engine support; not observed in live client paths).
const CRC32_TABLE = buildCrc32Table();
function buildCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = (i << 24) >>> 0;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80000000 ? ((crc << 1) ^ 0x04c11db7) >>> 0 : (crc << 1) >>> 0;
    }
    table[i] = crc;
  }
  return table;
}
export function crc32(data: Uint8Array, seed: number): number {
  let crc = seed >>> 0;
  for (const b of data) {
    crc = ((CRC32_TABLE[((crc >>> 24) ^ b) & 0xff] ?? 0) ^ (crc << 8)) >>> 0;
  }
  return crc;
}

export const HEADER_CONST_SERVER_TO_CLIENT = 102;
export const HEADER_CONST_CLIENT_TO_SERVER = 192;
export const HEADER_CONST_MIX = 231;

/** Header byte for one packet (docs/01 §5.1). directionConst is 102 or 192. */
export function headerByte(k: number, directionConst: number, key: number): number {
  return (((k + HEADER_CONST_MIX) & 0xff) ^ ((directionConst + key) & 0xff)) & 0xff;
}

/** Client-side derivation of k from the first server->client header byte. */
export function deriveKFromHeaderByte(hdr: number, recvKey: number): number {
  return ((hdr ^ ((HEADER_CONST_SERVER_TO_CLIENT + recvKey) & 0xff)) - HEADER_CONST_MIX) & 0xff;
}
