// SmartStream blob body (docs/02 §4, docs/05 §5). Packet-layer wrapper is
// PacketWriter.smartStream; the buffer itself is:
//   [0x18][u32 LE body_len][u8 flag=0 raw | flag=1 zlib][raw data]
// Inner primitive types are native (little-endian); inner string is
// u32 length + bytes. ASSUMPTION A-SS1: inner integers/lengths are LE
// (native x86 reads proved; explicit endian not stated in docs).

export class SmartStreamWriter {
  private chunks: number[] = [];
  u8(v: number): this {
    this.chunks.push(v & 0xff);
    return this;
  }
  u16(v: number): this {
    this.chunks.push(v & 0xff, (v >>> 8) & 0xff);
    return this;
  }
  u32(v: number): this {
    this.chunks.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
    return this;
  }
  i32(v: number): this {
    return this.u32(v >>> 0);
  }
  string(s: string): this {
    const data = new TextEncoder().encode(s);
    this.u32(data.length);
    for (const b of data) this.chunks.push(b);
    return this;
  }
  /** Wrap raw inner data into a complete smart-stream buffer (flag=0, raw). */
  build(): Uint8Array {
    const raw = Uint8Array.from(this.chunks);
    const bodyLen = 1 + raw.length;
    const out = new Uint8Array(1 + 4 + bodyLen);
    out[0] = 0x18;
    out[1] = bodyLen & 0xff;
    out[2] = (bodyLen >>> 8) & 0xff;
    out[3] = (bodyLen >>> 16) & 0xff;
    out[4] = (bodyLen >>> 24) & 0xff;
    out[5] = 0; // flag: raw
    out.set(raw, 6);
    return out;
  }
}

/** Empty table blob: u16 count = 0. */
export function emptyTableBlob(): Uint8Array {
  return new SmartStreamWriter().u16(0).build();
}
