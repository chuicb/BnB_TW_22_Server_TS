import { loadConfig } from "../src/config.ts";
import { Db } from "../src/db/database.ts";

const config = loadConfig();
const db = new Db(config.dbPath);
await db.seed();
db.close();
console.log(`seeded ${config.dbPath} (test1/pass1, test2/pass2)`);
