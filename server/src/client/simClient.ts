// Simulated client mirroring the real client's transport behaviour:
// waits for Connect degree-0 version reply, derives k from its header byte,
// then receives Game degree 3 and sends Game degree 2 (docs/01 §4/§7).
import { PacketReader, PacketWriter } from "../protocol/codec.ts";
import { deriveKFromHeaderByte } from "../protocol/crypto.ts";
import {
  buildPayload,
  encodePacket,
  newFramingState,
  tryDecodePacket,
  type FramingState,
} from "../protocol/framing.ts";

export interface ReceivedPacket {
  channel: "connect" | "game";
  opcode: number;
  payload: Uint8Array;
  reader(): PacketReader;
}

export class SimClient {
  private socket: Awaited<ReturnType<typeof Bun.connect>> | null = null;
  private framing: FramingState = newFramingState(0);
  private buffer = new Uint8Array(0);
  private inbox: ReceivedPacket[] = [];
  private waiters: {
    opcode: number;
    resolve: (p: ReceivedPacket) => void;
    reject: (e: Error) => void;
  }[] = [];
  private gotVersion = false;
  readonly receivedOpcodes: number[] = [];

  static async connect(host: string, port: number): Promise<SimClient> {
    const client = new SimClient();
    client.socket = await Bun.connect({
      hostname: host,
      port,
      socket: {
        data(_socket, data) {
          client.onData(new Uint8Array(data));
        },
        close() {},
        error(_socket, err) {
          client.failAll(err instanceof Error ? err : new Error(String(err)));
        },
      },
    });
    return client;
  }

  private failAll(err: Error): void {
    for (const w of this.waiters.splice(0)) w.reject(err);
  }

  private onData(data: Uint8Array): void {
    const merged = new Uint8Array(this.buffer.length + data.length);
    merged.set(this.buffer);
    merged.set(data, this.buffer.length);
    this.buffer = merged;
    for (;;) {
      if (!this.gotVersion) {
        if (this.buffer.length === 0) return;
        // Derive k from header byte, exactly like the real client.
        this.framing.k = deriveKFromHeaderByte(this.buffer[0] ?? 0, this.framing.recvKey);
        const result = tryDecodePacket(this.framing, "connect", 0, this.buffer, "s2c");
        if (result.status === "need-more") return;
        if (result.status === "error") throw new Error(result.reason);
        this.gotVersion = true;
        this.buffer = this.buffer.slice(result.consumed);
        this.deliver("connect", result.opcode, result.payload, 0);
        continue;
      }
      const result = tryDecodePacket(this.framing, "game", 3, this.buffer, "s2c");
      if (result.status === "need-more") return;
      if (result.status === "error") throw new Error(result.reason);
      this.buffer = this.buffer.slice(result.consumed);
      this.deliver("game", result.opcode, result.payload, 3);
    }
  }

  private deliver(channel: "connect" | "game", opcode: number, payload: Uint8Array, degree: number): void {
    this.receivedOpcodes.push(opcode);
    const packet: ReceivedPacket = {
      channel,
      opcode,
      payload,
      reader: () => {
        const r = new PacketReader(payload, degree);
        if (channel === "game") r.u16();
        else r.u8();
        return r;
      },
    };
    const idx = this.waiters.findIndex((w) => w.opcode === opcode);
    if (idx >= 0) {
      const [w] = this.waiters.splice(idx, 1);
      w?.resolve(packet);
    } else {
      this.inbox.push(packet);
    }
  }

  send(opcode: number, fill?: (w: PacketWriter) => void): void {
    if (!this.socket) throw new Error("not connected");
    const payload = buildPayload("game", 2, opcode, fill);
    const wire = encodePacket(this.framing, "game", 2, payload, "c2s");
    this.socket.write(wire);
  }

  waitFor(opcode: number, timeoutMs = 3000): Promise<ReceivedPacket> {
    const idx = this.inbox.findIndex((p) => p.opcode === opcode);
    if (idx >= 0) {
      const [p] = this.inbox.splice(idx, 1);
      return Promise.resolve(p as ReceivedPacket);
    }
    return new Promise((resolve, reject) => {
      const waiter = { opcode, resolve, reject };
      this.waiters.push(waiter);
      setTimeout(() => {
        const i = this.waiters.indexOf(waiter);
        if (i >= 0) {
          this.waiters.splice(i, 1);
          reject(
            new Error(
              `timeout waiting opcode ${opcode}; received so far: ${this.receivedOpcodes.join(",")}`,
            ),
          );
        }
      }, timeoutMs);
    });
  }

  close(): void {
    this.socket?.end();
    this.socket = null;
  }
}
