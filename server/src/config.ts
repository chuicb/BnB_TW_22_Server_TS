import { TAIWAN_V22 } from "./profile.ts";

export interface Config {
  /** Client profile name; only "taiwan-v22" is implemented. */
  profile: string;
  host: string;
  port: number;
  udpPort: number;
  dbPath: string;
  /** Header key index k (0..15), sent to the client in the version reply. */
  headerKey: number;
  /** Version numbers sent in Connect reply; must match the client's local
   *  version or it launches the patcher (docs/families/01 §5.1). */
  clientVersion: number;
  /** IP/port advertised in select-channel redirect (recv 7). */
  advertiseHost: string;
  advertisePort: number;
  seedOnStart: boolean;
  /**
   * When true, answer send 9 with recv 10 carrying a one-channel list
   * (type = channelType, Normal strategy) instead of recv 76 cache echo.
   * WARNING: recv 10 makes the client overwrite its local channel2 cache
   * file (sub_5D3E91 L422293-422295), so this is opt-in only.
   */
  sendChannelList: boolean;
  /** Channel type byte used in the recv 10 list when enabled. */
  channelType: number;
  channelName: string;
  /**
   * Pack base path string in Connect reply. Client builds "%s/0%d/"
   * (version 22 -> "<base>/022/", L429639-429644); empty gives "/022/"
   * at filesystem root, "." gives "./022/". Real value unknown:
   * A-PACKPATH.
   */
  packBasePath: string;
}

function envInt(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const port = envInt("BNB_PORT", 3838);
  return {
    profile: TAIWAN_V22.name,
    host: process.env["BNB_HOST"] ?? "0.0.0.0",
    port,
    udpPort: envInt("BNB_UDP_PORT", 9200),
    dbPath: process.env["BNB_DB"] ?? "./data/bnb.sqlite",
    headerKey: envInt("BNB_HEADER_KEY", 1) & 0x0f,
    // Taiwan v22: local client version is 22 (region mask 8). Sending any
    // other latest version risks the patcher path. A-VERSION resolved.
    clientVersion: envInt("BNB_CLIENT_VERSION", TAIWAN_V22.clientVersion),
    advertiseHost: process.env["BNB_ADVERTISE_HOST"] ?? "127.0.0.1",
    advertisePort: envInt("BNB_ADVERTISE_PORT", port),
    seedOnStart: process.env["BNB_SEED"] !== "0",
    sendChannelList: process.env["BNB_SEND_CHANNEL_LIST"] === "1",
    channelType: envInt("BNB_CHANNEL_TYPE", 0) & 0xff,
    channelName: process.env["BNB_CHANNEL_NAME"] ?? "BnB Local",
    packBasePath: process.env["BNB_PACK_BASE_PATH"] ?? "",
    ...overrides,
  };
}
