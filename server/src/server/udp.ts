// UDP peer relay skeleton (docs/families/03 UDP section, docs/01 §8).
// MTUDP frame: [len u8][payload][CRC8 seed 0], len includes itself.
// Payload: [type u8][slot u8][u16 opcode BE][fields...]
// type 0 = register (record sender address under slot), type 1 = data
// (forward frame verbatim to every other registered peer; UDP2 packed
// nibble byte inside the payload is preserved untouched).
// Skeleton is room-agnostic: one global slot table. A-UDP-RELAY
import { crc8 } from "../protocol/crypto.ts";
import { log } from "../log.ts";

export interface UdpRelay {
  port: number;
  stop(): void;
  peerCount(): number;
  /** Manually register a peer address (tests/admin; normally learned from
   *  type-0 register datagrams). */
  registerPeer(slot: number, address: string, port: number): void;
}

interface PeerAddr {
  address: string;
  port: number;
}

export function encodeUdpFrame(payload: Uint8Array): Uint8Array {
  if (payload.length > 254) throw new Error("udp payload too large");
  const frame = new Uint8Array(1 + payload.length + 1);
  frame[0] = payload.length + 1;
  frame.set(payload, 1);
  frame[frame.length - 1] = crc8(frame.slice(0, frame.length - 1), 0);
  return frame;
}

/** Split a datagram into verified MTUDP payloads; stops at first bad frame. */
export function decodeUdpFrames(datagram: Uint8Array): Uint8Array[] {
  const payloads: Uint8Array[] = [];
  let off = 0;
  while (off < datagram.length) {
    const len = datagram[off] ?? 0;
    if (len < 1 || off + len + 1 > datagram.length) break;
    const frame = datagram.slice(off, off + len + 1);
    if (crc8(frame, 0) !== 0) break; // proved pass condition
    payloads.push(frame.slice(1, len));
    off += len + 1;
  }
  return payloads;
}

type ConnectedUdp = Awaited<ReturnType<typeof Bun.udpSocket>>;

export async function startUdpRelay(port: number, hostname: string): Promise<UdpRelay> {
  const peers = new Map<number, PeerAddr>();
  // Forwarding uses one connected socket per peer: some sandboxed
  // environments block unconnected sendto (EPERM) while connected send
  // works; it is also harmless on normal hosts. Trade-off: forwarded
  // datagrams come from an ephemeral source port, not the relay port
  // (recorded as A-UDP-RELAY in ASSUMPTIONS.md).
  const forwarders = new Map<string, ConnectedUdp>();
  let mainSocket: { send(data: Uint8Array, port: number, address: string): boolean } | null =
    null;
  async function forward(frame: Uint8Array, addr: PeerAddr): Promise<void> {
    // Preferred: send from the relay socket itself (source = relay port,
    // what a real client expects). Some sandboxes block unconnected
    // sendto with EPERM; fall back to a per-peer connected socket there.
    try {
      if (mainSocket?.send(frame, addr.port, addr.address)) return;
    } catch {
      // fall through to connected forwarder
    }
    const key = `${addr.address}:${addr.port}`;
    let sock = forwarders.get(key);
    if (!sock) {
      sock = await Bun.udpSocket({
        connect: { hostname: addr.address, port: addr.port },
      });
      forwarders.set(key, sock);
    }
    (sock as { send(data: Uint8Array): boolean }).send(frame);
  }
  const socket = await Bun.udpSocket({
    hostname,
    port,
    socket: {
      data(sock, buf, remotePort, remoteAddress) {
        const datagram = new Uint8Array(buf);
        for (const payload of decodeUdpFrames(datagram)) {
          if (payload.length < 2) continue;
          const type = payload[0] ?? 0;
          const slot = payload[1] ?? 0;
          if (slot > 12) continue; // proved slot bound
          if (type === 0) {
            peers.set(slot, { address: remoteAddress, port: remotePort });
            log.debug("udp register", { slot, remote: `${remoteAddress}:${remotePort}` });
          } else if (type === 1) {
            peers.set(slot, { address: remoteAddress, port: remotePort });
            const frame = encodeUdpFrame(payload);
            for (const [peerSlot, addr] of peers) {
              if (peerSlot === slot) continue;
              forward(frame, addr).catch((err: unknown) =>
                log.warn("udp forward failed", { error: String(err) }),
              );
            }
            void sock;
          } else {
            log.debug("udp unknown type ignored", { type, slot });
          }
        }
      },
    },
  });
  mainSocket = socket;
  return {
    port: socket.port,
    registerPeer(slot: number, address: string, peerPort: number): void {
      peers.set(slot, { address, port: peerPort });
    },
    stop: () => {
      socket.close();
      for (const f of forwarders.values()) f.close();
    },
    peerCount: () => peers.size,
  };
}
