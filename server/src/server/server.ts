import type { Config } from "../config.ts";
import { Db } from "../db/database.ts";
import { RoomManager } from "../game/rooms.ts";
import { log } from "../log.ts";
import { handleDisconnect, handlePacket, type Context } from "./handlers.ts";
import { Session } from "./session.ts";
import { startUdpRelay, type UdpRelay } from "./udp.ts";

export interface RunningServer {
  config: Config;
  ctx: Context;
  tcpPort: number;
  udpPort: number;
  udp: UdpRelay;
  stop(): void;
}

/**
 * Connect version reply (Connect framing, degree 0, opcode u8=0).
 * Layout proved in families/01 §5.1 and sub_5D86DD L426152-426195;
 * server always sends flag=1 block. Taiwan: region-4 3xu8 absent,
 * feature-5 i16 absent (both proved), need_patch=0 (A-CONNECT).
 */
function sendVersionReply(config: Config, session: Session): void {
  session.sendConnect(0, (w) => {
    w.i16(config.clientVersion); // min supported version
    w.i16(config.clientVersion); // latest version
    w.u32(config.headerKey); // new header key k
    w.string(""); // patch directory / message
    w.u8(1); // has extra block
    w.u8(0); // discarded byte
    w.string(config.packBasePath); // pack base path (A-PACKPATH)
    w.u32(0); // fxdynimg cache version
    w.u8(0); // need_patch
  });
  session.stage = "login";
}

export async function startServer(config: Config): Promise<RunningServer> {
  const db = new Db(config.dbPath);
  if (config.seedOnStart) await db.seed();
  const ctx: Context = {
    config,
    db,
    rooms: new RoomManager(),
    sessions: new Map(),
    channelTypeByAccount: new Map(),
    extra: new Map(),
  };

  const tcp = Bun.listen<Session>({
    hostname: config.host,
    port: config.port,
    socket: {
      open(socket) {
        const session = new Session(socket, config.headerKey);
        socket.data = session;
        session.dbSessionId = db.openSession(session.remote);
        ctx.sessions.set(session.id, session);
        log.info("connect", { session: session.id, remote: session.remote });
        sendVersionReply(config, session);
      },
      data(socket, data) {
        const session = socket.data;
        let packets: { opcode: number; payload: Uint8Array }[];
        try {
          packets = session.feed(new Uint8Array(data));
        } catch (err) {
          log.warn("framing error, closing", {
            session: session.id,
            error: err instanceof Error ? err.message : String(err),
          });
          session.close();
          return;
        }
        for (const p of packets) {
          log.debug("c2s", { session: session.id, opcode: p.opcode, bytes: p.payload.length });
          handlePacket(ctx, session, p.opcode, p.payload).catch((err: unknown) => {
            log.error("handler error", {
              session: session.id,
              opcode: p.opcode,
              error: err instanceof Error ? err.message : String(err),
            });
          });
        }
      },
      close(socket) {
        handleDisconnect(ctx, socket.data);
      },
      error(socket, err) {
        log.warn("socket error", { session: socket.data?.id, error: String(err) });
      },
    },
  });

  const udp: UdpRelay = await startUdpRelay(config.udpPort, config.host);
  log.info("bnb-server listening", {
    host: config.host,
    tcpPort: tcp.port,
    udpPort: udp.port,
    udp,
    db: config.dbPath,
    headerKey: config.headerKey,
    clientVersion: config.clientVersion,
    profile: config.profile,
    sendChannelList: config.sendChannelList,
  });

  return {
    config,
    ctx,
    tcpPort: tcp.port,
    udpPort: udp.port,
    udp,
    stop() {
      for (const s of ctx.sessions.values()) s.close();
      tcp.stop(true);
      udp.stop();
      db.close();
    },
  };
}
