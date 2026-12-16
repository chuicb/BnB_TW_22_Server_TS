import { loadConfig } from "./config.ts";
import { log } from "./log.ts";
import { startServer } from "./server/server.ts";

const config = loadConfig();
const server = await startServer(config);
log.info("ready", { tcpPort: server.tcpPort, udpPort: server.udpPort });

process.on("SIGINT", () => {
  server.stop();
  process.exit(0);
});
process.on("SIGTERM", () => {
  server.stop();
  process.exit(0);
});
