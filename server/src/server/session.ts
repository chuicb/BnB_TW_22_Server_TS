// One TCP connection. Owns framing state (k, send/recv keys), the receive
// buffer, and login/room binding. Degree plan (docs/01 §4, families/01):
// server->client starts with one Connect degree-0 version packet, then
// Game degree 3; client->server is Game degree 2 throughout.
import type { Socket } from "bun";
import { PacketWriter } from "../protocol/codec.ts";
import {
  buildPayload,
  encodePacket,
  newFramingState,
  tryDecodePacket,
  type Channel,
  type Degree,
  type FramingState,
} from "../protocol/framing.ts";
import { log } from "../log.ts";

export type Stage = "connected" | "login" | "channel" | "lobby" | "room" | "game";

let nextSessionId = 1;

export class Session {
  readonly id = nextSessionId++;
  readonly framing: FramingState;
  stage: Stage = "connected";
  accountId: number | null = null;
  characterId: number | null = null;
  characterName = "";
  grade = 12;
  roomId: number | null = null;
  slot: number | null = null;
  /** Channel type byte from send 5; selects lobby strategy layouts. */
  channelType = 0;
  channelIndex = 0;
  dbSessionId = 0;
  private buffer = new Uint8Array(0);
  private packetsReceived = 0;
  closed = false;

  readonly remote: string;

  constructor(
    private socket: Socket<Session>,
    headerKey: number,
  ) {
    this.framing = newFramingState(headerKey);
    this.remote = `${socket.remoteAddress}:${socket.remotePort}`;
  }

  /** Send a Game degree-3 packet (post-handshake server->client default). */
  sendGame(opcode: number, fill?: (w: PacketWriter) => void): void {
    this.sendRaw("game", 3, opcode, fill);
  }
  /** Send the one Connect degree-0 version packet. */
  sendConnect(opcode: number, fill?: (w: PacketWriter) => void): void {
    this.sendRaw("connect", 0, opcode, fill);
  }
  /** Re-frame an already-serialized payload (opcode included) at degree 3. */
  sendGameRawPayload(payload: Uint8Array): void {
    if (this.closed) return;
    const wire = encodePacket(this.framing, "game", 3, payload, "s2c");
    this.socket.write(wire);
  }

  private sendRaw(channel: Channel, degree: Degree, opcode: number, fill?: (w: PacketWriter) => void): void {
    if (this.closed) return;
    const payload = buildPayload(channel, degree, opcode, fill);
    const wire = encodePacket(this.framing, channel, degree, payload, "s2c");
    this.socket.write(wire);
    log.debug("s2c", { session: this.id, channel, degree, opcode, bytes: wire.length });
  }

  /**
   * Feed received bytes; returns decoded client packets (Game degree 2).
   * Throws on framing error (caller closes the connection, mirroring the
   * client's wedged-stream behaviour).
   */
  feed(data: Uint8Array): { opcode: number; payload: Uint8Array }[] {
    const merged = new Uint8Array(this.buffer.length + data.length);
    merged.set(this.buffer);
    merged.set(data, this.buffer.length);
    this.buffer = merged;
    const packets: { opcode: number; payload: Uint8Array }[] = [];
    for (;;) {
      const result = tryDecodePacket(
        this.framing,
        "game",
        2,
        this.buffer,
        "c2s",
        this.packetsReceived === 0,
      );
      if (result.status === "need-more") break;
      if (result.status === "error") {
        throw new Error(`framing error: ${result.reason}`);
      }
      this.packetsReceived++;
      packets.push({ opcode: result.opcode, payload: result.payload });
      this.buffer = this.buffer.slice(result.consumed);
    }
    return packets;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.end();
    } catch {
      // already gone
    }
  }
}

