// SQLite persistence (bun:sqlite). Schema is a skeleton: accounts/characters
// for login, rooms/room_slots mirrored from the in-memory RoomManager,
// sessions for connection audit. Handlers depend on the repository functions
// below, never on raw SQL.
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { log } from "../log.ts";

export interface Account {
  id: number;
  username: string;
  passwordHash: string;
}
export interface Character {
  id: number;
  accountId: number;
  name: string;
  level: number;
  lucci: number;
  grade: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL UNIQUE,
  level INTEGER NOT NULL DEFAULT 1,
  lucci INTEGER NOT NULL DEFAULT 0,
  grade INTEGER NOT NULL DEFAULT 12,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  password TEXT NOT NULL DEFAULT '',
  mode INTEGER NOT NULL DEFAULT 0,
  map_id INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 8,
  state TEXT NOT NULL DEFAULT 'prepare',
  chief_character_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_at TEXT
);
CREATE TABLE IF NOT EXISTS room_slots (
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  slot INTEGER NOT NULL,
  character_id INTEGER,
  ready INTEGER NOT NULL DEFAULT 0,
  slot_value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id, slot)
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER,
  character_id INTEGER,
  room_id INTEGER,
  slot INTEGER,
  remote TEXT NOT NULL DEFAULT '',
  connected_at TEXT NOT NULL DEFAULT (datetime('now')),
  disconnected_at TEXT
);
`;

export class Db {
  readonly raw: Database;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.raw = new Database(path, { create: true });
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.raw.exec(SCHEMA);
  }

  close(): void {
    this.raw.close();
  }

  async createAccount(username: string, password: string): Promise<Account> {
    const hash = await Bun.password.hash(password);
    const row = this.raw
      .query<{ id: number }, [string, string]>(
        "INSERT INTO accounts (username, password_hash) VALUES (?, ?) RETURNING id",
      )
      .get(username, hash);
    if (!row) throw new Error("account insert failed");
    return { id: row.id, username, passwordHash: hash };
  }

  findAccount(username: string): Account | null {
    const row = this.raw
      .query<{ id: number; username: string; password_hash: string }, [string]>(
        "SELECT id, username, password_hash FROM accounts WHERE username = ?",
      )
      .get(username);
    return row ? { id: row.id, username: row.username, passwordHash: row.password_hash } : null;
  }

  async verifyPassword(account: Account, password: string): Promise<boolean> {
    return Bun.password.verify(password, account.passwordHash);
  }

  createCharacter(accountId: number, name: string): Character {
    const row = this.raw
      .query<{ id: number }, [number, string]>(
        "INSERT INTO characters (account_id, name) VALUES (?, ?) RETURNING id",
      )
      .get(accountId, name);
    if (!row) throw new Error("character insert failed");
    return { id: row.id, accountId, name, level: 1, lucci: 0, grade: 12 };
  }

  charactersOf(accountId: number): Character[] {
    const rows = this.raw
      .query<
        { id: number; account_id: number; name: string; level: number; lucci: number; grade: number },
        [number]
      >("SELECT * FROM characters WHERE account_id = ? ORDER BY id")
      .all(accountId);
    return rows.map((r) => ({
      id: r.id,
      accountId: r.account_id,
      name: r.name,
      level: r.level,
      lucci: r.lucci,
      grade: r.grade,
    }));
  }

  createRoom(title: string, password: string, mode: number, chiefCharacterId: number): number {
    const row = this.raw
      .query<{ id: number }, [string, string, number, number]>(
        "INSERT INTO rooms (title, password, mode, chief_character_id) VALUES (?, ?, ?, ?) RETURNING id",
      )
      .get(title, password, mode, chiefCharacterId);
    if (!row) throw new Error("room insert failed");
    return row.id;
  }

  upsertSlot(roomId: number, slot: number, characterId: number | null, ready: boolean, slotValue: number): void {
    this.raw
      .query(
        `INSERT INTO room_slots (room_id, slot, character_id, ready, slot_value)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(room_id, slot) DO UPDATE SET character_id=excluded.character_id,
           ready=excluded.ready, slot_value=excluded.slot_value`,
      )
      .run(roomId, slot, characterId, ready ? 1 : 0, slotValue);
  }

  updateRoom(roomId: number, fields: { mapId?: number; state?: string; title?: string; password?: string }): void {
    if (fields.mapId !== undefined)
      this.raw.query("UPDATE rooms SET map_id = ? WHERE id = ?").run(fields.mapId, roomId);
    if (fields.state !== undefined)
      this.raw.query("UPDATE rooms SET state = ? WHERE id = ?").run(fields.state, roomId);
    if (fields.title !== undefined)
      this.raw.query("UPDATE rooms SET title = ? WHERE id = ?").run(fields.title, roomId);
    if (fields.password !== undefined)
      this.raw.query("UPDATE rooms SET password = ? WHERE id = ?").run(fields.password, roomId);
  }

  closeRoom(roomId: number): void {
    this.raw
      .query("UPDATE rooms SET state = 'closed', closed_at = datetime('now') WHERE id = ?")
      .run(roomId);
    this.raw.query("DELETE FROM room_slots WHERE room_id = ?").run(roomId);
  }

  openSession(remote: string): number {
    const row = this.raw
      .query<{ id: number }, [string]>("INSERT INTO sessions (remote) VALUES (?) RETURNING id")
      .get(remote);
    return row?.id ?? 0;
  }
  bindSession(id: number, accountId: number | null, characterId: number | null, roomId: number | null, slot: number | null): void {
    this.raw
      .query("UPDATE sessions SET account_id = ?, character_id = ?, room_id = ?, slot = ? WHERE id = ?")
      .run(accountId, characterId, roomId, slot, id);
  }
  closeSession(id: number): void {
    this.raw
      .query("UPDATE sessions SET disconnected_at = datetime('now') WHERE id = ?")
      .run(id);
  }

  /** Idempotent seed: test1/pass1 (char TestOne), test2/pass2 (char TestTwo). */
  async seed(): Promise<void> {
    for (const [username, password, charName] of [
      ["test1", "pass1", "TestOne"],
      ["test2", "pass2", "TestTwo"],
    ] as const) {
      if (!this.findAccount(username)) {
        const acc = await this.createAccount(username, password);
        this.createCharacter(acc.id, charName);
        log.info("seeded account", { username, character: charName });
      }
    }
  }
}
