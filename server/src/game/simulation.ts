// Authoritative in-game simulation for family 03 (ingame sync).
//
// Evidence base: ~/workspace/bnb-reverse/docs/families/03-ingame-sync-udp.md
// and 08-variant-subtype-tables.md. Proved wire facts used here: tile size
// 40px, map bounds row<=12 / col<=14 (15x13 tiles), bomber variant nibble
// packing, Timebomb subtype/state numbers, desync NACK codes 0-7.
// Everything the static evidence cannot decide is a named A-GAME-*
// assumption (see handlers-game.ts header for the full list) with a
// minimal, configurable default so real-client captures can recalibrate
// without restructuring.
//
// The simulation is transport-free and deterministic: callers inject time
// via tick(nowMs) / explicit nowMs arguments (no hidden setTimeout), map
// data via MapProvider, and randomness via config.rng. Actions return
// SimEvent[] which the handler layer translates into wire packets.

export const TILE_PX = 40;
export const MAP_COLS = 15;
export const MAP_ROWS = 13;

/** Tile contents. `hard` = indestructible block, `soft` = destructible. */
export type TileKind = "empty" | "hard" | "soft";

export interface TilePos {
  row: number;
  col: number;
}

export interface MapDef {
  id: number;
  cols: number;
  rows: number;
  tilePx: number;
  /** Row-major, length rows*cols. */
  tiles: TileKind[];
  /** Spawn tile per player slot (index = slot, up to 8). */
  spawns: TilePos[];
}

/** Map data source. Real packagemap data is empty in this build, so the
 *  default provider serves a generated map; a pack-backed provider can be
 *  dropped in later without touching the simulation. A-GAME-MAP */
export interface MapProvider {
  getMap(mapId: number): MapDef;
}

/**
 * Generated default map (A-GAME-MAP): hard border, hard pillars on the
 * classic even/even interior lattice, soft blocks on a deterministic
 * pattern, spawn corners/edges kept clear. 15x13 tiles of 40px per docs.
 */
export function defaultMap(mapId = 0): MapDef {
  const cols = MAP_COLS;
  const rows = MAP_ROWS;
  const spawns: TilePos[] = [
    { row: 1, col: 1 },
    { row: 1, col: cols - 2 },
    { row: rows - 2, col: 1 },
    { row: rows - 2, col: cols - 2 },
    { row: 1, col: 7 },
    { row: rows - 2, col: 7 },
    { row: 6, col: 1 },
    { row: 6, col: cols - 2 },
  ];
  const clear = new Set<string>();
  for (const s of spawns) {
    // Spawn tile plus its orthogonal neighbours stay empty so a player is
    // never boxed in at start.
    for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      clear.add(`${s.row + dr},${s.col + dc}`);
    }
  }
  const tiles: TileKind[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let kind: TileKind = "empty";
      if (row === 0 || col === 0 || row === rows - 1 || col === cols - 1) {
        kind = "hard";
      } else if (row % 2 === 0 && col % 2 === 0) {
        kind = "hard";
      } else if ((row * 7 + col * 3) % 5 === 0) {
        kind = "soft";
      }
      if (clear.has(`${row},${col}`) && kind === "soft") kind = "empty";
      tiles.push(kind);
    }
  }
  return { id: mapId, cols, rows, tilePx: TILE_PX, tiles, spawns };
}

export const defaultMapProvider: MapProvider = {
  getMap: (mapId) => defaultMap(mapId),
};

export interface SimConfig {
  /** Bomb fuse. A-GAME-FUSE: 3000ms default, unproved. */
  bombFuseMs: number;
  /** How long a blast cell stays lethal. A-GAME-WATER */
  waterMs: number;
  /** Water-trap (bubble) survival window before death. A-GAME-TRAP */
  trapMs: number;
  /** Chain-reaction delay when a blast touches another bomb. A-GAME-CHAIN */
  chainDelayMs: number;
  /** Match time limit; 0 = none. A-GAME-TIMELIMIT */
  gameDurationMs: number;
  /** Probability a destroyed soft block drops an item. A-GAME-DROP */
  dropChance: number;
  /** Item types a drop can be (opaque ids; item table unknown). */
  dropItemTypes: number[];
  /** Starting stats. A-GAME-STATS */
  startBombCapacity: number;
  startBombRange: number;
  startSpeedPxPerSec: number;
  maxBombCapacity: number;
  maxBombRange: number;
  maxSpeedPxPerSec: number;
  rng: () => number;
}

export const DEFAULT_SIM_CONFIG: SimConfig = {
  bombFuseMs: 3000,
  waterMs: 500,
  trapMs: 5000,
  chainDelayMs: 100,
  gameDurationMs: 0,
  dropChance: 0.35,
  // A-GAME-ITEMTYPES: 1=range, 2=capacity, 3=speed are our mapping only;
  // the real item-type enum needs the item table.
  dropItemTypes: [1, 2, 3],
  startBombCapacity: 1,
  startBombRange: 1,
  startSpeedPxPerSec: 160,
  maxBombCapacity: 8,
  maxBombRange: 8,
  maxSpeedPxPerSec: 320,
  rng: Math.random,
};

export type PlayerPhase = "alive" | "trapped" | "dead" | "removed";

export interface PlayerState {
  slot: number;
  phase: PlayerPhase;
  /** Pixel position (tile centre convention: col*40+20). */
  x: number;
  y: number;
  /** Last reported direction/state byte (enum order unknown). */
  direction: number;
  speedPxPerSec: number;
  /** Measured velocity from position reports, px/sec. */
  velocityX: number;
  velocityY: number;
  bombCapacity: number;
  bombRange: number;
  activeBombs: number;
  kills: number;
  deaths: number;
  rescues: number;
  score: number;
  lucci: number;
  /** item_or_state_id -> count (send113 variant0/15 inventory). */
  items: Map<number, number>;
  trappedAt: number | null;
  trapDeadline: number | null;
  trappedBy: number | null;
  deadAt: number | null;
  lastReportAt: number | null;
  peerRegistered: Set<number>;
  peerTimeouts: number;
  timingStats: number[];
  desyncCount: number;
  stateArg: number;
}

export interface BombState {
  id: number;
  ownerSlot: number;
  row: number;
  col: number;
  range: number;
  placedAt: number;
  explodeAt: number;
  /** Object/type id from the placing report (send109), opaque. */
  objectId: number;
  param: number;
}

export interface GroundItem {
  row: number;
  col: number;
  itemType: number;
  amount: number;
  droppedBy: number | null;
}

export interface SyncObjectState {
  id: number;
  objectType: number;
  subtype: number;
  blob: Uint8Array;
  tileX: number;
  tileY: number;
  visible: boolean;
  value: number;
  updatedAt: number;
}

export interface NpcState {
  id: number;
  param: number;
  state: number;
  row: number;
  col: number;
  updatedAt: number;
}

export type SimPhase = "setup" | "running" | "finished";

export type SimEvent =
  | { type: "bombPlaced"; bomb: BombState }
  | {
      type: "bombExploded";
      bomb: BombState;
      /** Blast cells incl. centre, row/col. */
      cells: TilePos[];
      destroyedSoft: TilePos[];
      drops: GroundItem[];
    }
  | { type: "playerTrapped"; slot: number; bySlot: number | null; x: number; y: number }
  | { type: "playerDied"; slot: number; killerSlot: number | null; x: number; y: number }
  | { type: "playerRescued"; slot: number; bySlot: number | null; x: number; y: number }
  | { type: "playerRespawned"; slot: number; x: number; y: number; row: number; col: number }
  | { type: "itemPickedUp"; slot: number; item: GroundItem }
  | { type: "tileDestroyed"; row: number; col: number; bySlot: number | null }
  | { type: "gameFinished"; winnerSlots: number[]; reason: "lastAlive" | "timeLimit" | "stageClear" };

export interface PlayerResult {
  slot: number;
  rank: number;
  kills: number;
  deaths: number;
  score: number;
  lucci: number;
  win: boolean;
  alive: boolean;
}

export class GameSimulation {
  readonly map: MapDef;
  readonly config: SimConfig;
  phase: SimPhase = "setup";
  startedAt: number | null = null;
  finishedAt: number | null = null;
  winnerSlots: number[] = [];
  finishReason: "lastAlive" | "timeLimit" | "stageClear" | null = null;

  readonly players = new Map<number, PlayerState>();
  readonly bombs = new Map<number, BombState>();
  readonly groundItems = new Map<string, GroundItem>();
  readonly syncObjects = new Map<number, SyncObjectState>();
  readonly npcs = new Map<number, NpcState>();
  /** Mutable copy of map tiles (soft blocks get destroyed). */
  readonly tiles: TileKind[];
  /** Lethal blast cells: key -> expiry ms. */
  readonly water = new Map<string, number>();
  /** Raw queued/NPC/script reports kept for desync forensics. */
  readonly reportLog: { opcode: number; slot: number | null; at: number; fields: number[] }[] = [];

  /** Timebomb component state (send146/recv183). */
  timebomb = {
    phase: "nondetermined" as "nondetermined" | "determining" | "rouletteStopping" | "determined",
    holderSlot: null as number | null,
    targetSlot: null as number | null,
    updatedAt: 0,
    lastLog: "",
  };

  private nextBombId = 1;

  constructor(map: MapDef, config: Partial<SimConfig> = {}) {
    this.map = map;
    this.config = { ...DEFAULT_SIM_CONFIG, ...config };
    this.tiles = [...map.tiles];
  }

  static key(row: number, col: number): string {
    return `${row},${col}`;
  }
  inBounds(row: number, col: number): boolean {
    return row >= 0 && col >= 0 && row < this.map.rows && col < this.map.cols;
  }
  tileAt(row: number, col: number): TileKind {
    if (!this.inBounds(row, col)) return "hard";
    return this.tiles[row * this.map.cols + col] ?? "hard";
  }
  setTile(row: number, col: number, kind: TileKind): void {
    if (this.inBounds(row, col)) this.tiles[row * this.map.cols + col] = kind;
  }
  tileOfPixel(x: number, y: number): TilePos {
    return {
      row: Math.min(this.map.rows - 1, Math.max(0, Math.floor(y / this.map.tilePx))),
      col: Math.min(this.map.cols - 1, Math.max(0, Math.floor(x / this.map.tilePx))),
    };
  }
  pixelOfTile(row: number, col: number): { x: number; y: number } {
    const half = Math.floor(this.map.tilePx / 2);
    return { x: col * this.map.tilePx + half, y: row * this.map.tilePx + half };
  }

  addPlayer(slot: number): PlayerState {
    let p = this.players.get(slot);
    if (p) return p;
    const spawn = this.map.spawns[slot % this.map.spawns.length] ?? { row: 1, col: 1 };
    const { x, y } = this.pixelOfTile(spawn.row, spawn.col);
    p = {
      slot,
      phase: "alive",
      x,
      y,
      direction: 0,
      speedPxPerSec: this.config.startSpeedPxPerSec,
      velocityX: 0,
      velocityY: 0,
      bombCapacity: this.config.startBombCapacity,
      bombRange: this.config.startBombRange,
      activeBombs: 0,
      kills: 0,
      deaths: 0,
      rescues: 0,
      score: 0,
      lucci: 0,
      items: new Map(),
      trappedAt: null,
      trapDeadline: null,
      trappedBy: null,
      deadAt: null,
      lastReportAt: null,
      peerRegistered: new Set(),
      peerTimeouts: 0,
      timingStats: [],
      desyncCount: 0,
      stateArg: 0,
    };
    this.players.set(slot, p);
    return p;
  }

  start(nowMs: number): void {
    if (this.phase === "running") return;
    this.phase = "running";
    this.startedAt = nowMs;
  }

  /** Record a position report; returns pickup events if a ground item
   *  sits on the player's tile. Speed is measured, not enforced
   *  (A-GAME-SPEED: no anti-teleport until real movement rates known). */
  movePlayer(slot: number, x: number, y: number, direction: number, nowMs: number): SimEvent[] {
    const p = this.addPlayer(slot);
    const maxX = this.map.cols * this.map.tilePx - 1;
    const maxY = this.map.rows * this.map.tilePx - 1;
    const nx = Math.min(maxX, Math.max(0, x));
    const ny = Math.min(maxY, Math.max(0, y));
    if (p.lastReportAt !== null && nowMs > p.lastReportAt) {
      const dt = (nowMs - p.lastReportAt) / 1000;
      p.velocityX = (nx - p.x) / dt;
      p.velocityY = (ny - p.y) / dt;
    }
    p.x = nx;
    p.y = ny;
    p.direction = direction;
    p.lastReportAt = nowMs;
    if (p.phase !== "alive") return [];
    const { row, col } = this.tileOfPixel(nx, ny);
    const item = this.groundItems.get(GameSimulation.key(row, col));
    if (item) return this.pickupItem(slot, row, col);
    return [];
  }

  bombAt(row: number, col: number): BombState | undefined {
    for (const b of this.bombs.values()) if (b.row === row && b.col === col) return b;
    return undefined;
  }

  /** Place a bomb. Returns null (and no event) when the tile is blocked,
   *  occupied, out of bounds, the player is not alive, or capacity is
   *  exhausted. `force` is for map-action batches (send132). */
  placeBomb(
    slot: number,
    row: number,
    col: number,
    nowMs: number,
    opts: { objectId?: number; param?: number; force?: boolean; fuseMs?: number } = {},
  ): SimEvent[] {
    const p = this.addPlayer(slot);
    if (!this.inBounds(row, col)) return [];
    if (this.tileAt(row, col) !== "empty") return [];
    if (this.bombAt(row, col)) return [];
    if (!opts.force) {
      if (p.phase !== "alive") return [];
      if (p.activeBombs >= p.bombCapacity) return [];
    }
    const bomb: BombState = {
      id: this.nextBombId++,
      ownerSlot: slot,
      row,
      col,
      range: p.bombRange,
      placedAt: nowMs,
      explodeAt: nowMs + (opts.fuseMs ?? this.config.bombFuseMs),
      objectId: opts.objectId ?? 0,
      param: opts.param ?? 0,
    };
    this.bombs.set(bomb.id, bomb);
    p.activeBombs++;
    return [{ type: "bombPlaced", bomb }];
  }

  /** Blast cells for a bomb against the current tile grid: hard stops
   *  before the cell, soft stops including (and destroying) the cell. */
  blastCells(bomb: BombState): { cells: TilePos[]; destroyedSoft: TilePos[] } {
    const cells: TilePos[] = [{ row: bomb.row, col: bomb.col }];
    const destroyedSoft: TilePos[] = [];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (let step = 1; step <= bomb.range; step++) {
        const row = bomb.row + dr * step;
        const col = bomb.col + dc * step;
        const kind = this.tileAt(row, col);
        if (kind === "hard") break;
        cells.push({ row, col });
        if (kind === "soft") {
          destroyedSoft.push({ row, col });
          break;
        }
      }
    }
    return { cells, destroyedSoft };
  }

  /** Explode one bomb now (fuse expiry, chain, or send121 trigger). */
  explodeBomb(bombId: number, nowMs: number): SimEvent[] {
    const bomb = this.bombs.get(bombId);
    if (!bomb) return [];
    this.bombs.delete(bombId);
    const owner = this.players.get(bomb.ownerSlot);
    if (owner) owner.activeBombs = Math.max(0, owner.activeBombs - 1);

    const { cells, destroyedSoft } = this.blastCells(bomb);
    const drops: GroundItem[] = [];
    for (const cell of cells) {
      this.water.set(GameSimulation.key(cell.row, cell.col), nowMs + this.config.waterMs);
    }
    for (const cell of destroyedSoft) {
      this.setTile(cell.row, cell.col, "empty");
      if (this.config.rng() < this.config.dropChance && this.config.dropItemTypes.length > 0) {
        const idx = Math.floor(this.config.rng() * this.config.dropItemTypes.length);
        const item: GroundItem = {
          row: cell.row,
          col: cell.col,
          itemType: this.config.dropItemTypes[idx] ?? 1,
          amount: 1,
          droppedBy: bomb.ownerSlot,
        };
        this.groundItems.set(GameSimulation.key(cell.row, cell.col), item);
        drops.push(item);
      }
    }
    const events: SimEvent[] = [{ type: "bombExploded", bomb, cells, destroyedSoft, drops }];

    // Chain reaction: other bombs caught in the blast get a short fuse.
    const cellKeys = new Set(cells.map((c) => GameSimulation.key(c.row, c.col)));
    for (const other of this.bombs.values()) {
      if (cellKeys.has(GameSimulation.key(other.row, other.col))) {
        other.explodeAt = Math.min(other.explodeAt, nowMs + this.config.chainDelayMs);
      }
    }
    // Players caught in the blast become water-trapped (A-GAME-TRAP).
    for (const p of this.players.values()) {
      if (p.phase !== "alive") continue;
      const t = this.tileOfPixel(p.x, p.y);
      if (cellKeys.has(GameSimulation.key(t.row, t.col))) {
        events.push(...this.trapPlayer(p.slot, bomb.ownerSlot, nowMs));
      }
    }
    return events;
  }

  trapPlayer(slot: number, bySlot: number | null, nowMs: number): SimEvent[] {
    const p = this.addPlayer(slot);
    if (p.phase !== "alive") return [];
    p.phase = "trapped";
    p.trappedAt = nowMs;
    p.trapDeadline = nowMs + this.config.trapMs;
    p.trappedBy = bySlot;
    return [{ type: "playerTrapped", slot, bySlot, x: p.x, y: p.y }];
  }

  rescuePlayer(slot: number, bySlot: number | null): SimEvent[] {
    const p = this.addPlayer(slot);
    if (p.phase !== "trapped") return [];
    p.phase = "alive";
    p.trappedAt = null;
    p.trapDeadline = null;
    p.trappedBy = null;
    if (bySlot !== null && bySlot !== slot) {
      const rescuer = this.players.get(bySlot);
      if (rescuer) {
        rescuer.rescues++;
        rescuer.score += 50;
      }
    }
    return [{ type: "playerRescued", slot, bySlot, x: p.x, y: p.y }];
  }

  killPlayer(slot: number, killerSlot: number | null, nowMs: number): SimEvent[] {
    const p = this.addPlayer(slot);
    if (p.phase === "dead" || p.phase === "removed") return [];
    p.phase = "dead";
    p.deadAt = nowMs;
    p.deaths++;
    p.trappedAt = null;
    p.trapDeadline = null;
    if (killerSlot !== null && killerSlot !== slot) {
      const killer = this.players.get(killerSlot);
      if (killer) {
        killer.kills++;
        killer.score += 100;
      }
    }
    const events: SimEvent[] = [
      { type: "playerDied", slot, killerSlot, x: p.x, y: p.y },
    ];
    events.push(...this.checkWin(nowMs));
    return events;
  }

  removePlayer(slot: number, nowMs: number): SimEvent[] {
    const p = this.addPlayer(slot);
    if (p.phase === "removed") return [];
    p.phase = "removed";
    return this.checkWin(nowMs);
  }

  respawnPlayer(slot: number, x: number, y: number): SimEvent[] {
    const p = this.addPlayer(slot);
    p.phase = "alive";
    p.x = x;
    p.y = y;
    p.trappedAt = null;
    p.trapDeadline = null;
    p.trappedBy = null;
    p.deadAt = null;
    const t = this.tileOfPixel(x, y);
    return [{ type: "playerRespawned", slot, x, y, row: t.row, col: t.col }];
  }

  /** Apply an inventory delta (send113 v0/v15). Returns the new count. */
  applyItemDelta(slot: number, itemId: number, delta: number): number {
    const p = this.addPlayer(slot);
    const next = Math.max(0, (p.items.get(itemId) ?? 0) + delta);
    p.items.set(itemId, next);
    return next;
  }

  pickupItem(slot: number, row: number, col: number): SimEvent[] {
    const key = GameSimulation.key(row, col);
    const item = this.groundItems.get(key);
    if (!item) return [];
    this.groundItems.delete(key);
    const p = this.addPlayer(slot);
    // A-GAME-ITEMTYPES mapping (see config).
    if (item.itemType === 1) p.bombRange = Math.min(this.config.maxBombRange, p.bombRange + item.amount);
    else if (item.itemType === 2)
      p.bombCapacity = Math.min(this.config.maxBombCapacity, p.bombCapacity + item.amount);
    else if (item.itemType === 3)
      p.speedPxPerSec = Math.min(this.config.maxSpeedPxPerSec, p.speedPxPerSec + 20 * item.amount);
    else p.items.set(item.itemType, (p.items.get(item.itemType) ?? 0) + item.amount);
    p.score += 10;
    return [{ type: "itemPickedUp", slot, item }];
  }

  dropItem(row: number, col: number, itemType: number, bySlot: number | null): GroundItem {
    const item: GroundItem = { row, col, itemType, amount: 1, droppedBy: bySlot };
    if (this.inBounds(row, col)) this.groundItems.set(GameSimulation.key(row, col), item);
    return item;
  }

  destroyTile(row: number, col: number, bySlot: number | null): SimEvent[] {
    if (this.tileAt(row, col) !== "soft") return [];
    this.setTile(row, col, "empty");
    return [{ type: "tileDestroyed", row, col, bySlot }];
  }

  /** Push a soft block / tile object along a direction (send113 v9).
   *  Direction enum order unknown: A-GAME-DIR assumes 0=up,1=down,
   *  2=left,3=right. Moves up to `count` tiles while the path is empty. */
  pushTile(row: number, col: number, count: number, direction: number): TilePos | null {
    if (this.tileAt(row, col) !== "soft") return null;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
    const [dr, dc] = dirs[direction & 3] ?? [0, 0];
    let r = row;
    let c = col;
    for (let i = 0; i < Math.max(1, count); i++) {
      const nr = r + dr;
      const nc = c + dc;
      if (this.tileAt(nr, nc) !== "empty" || this.bombAt(nr, nc)) break;
      r = nr;
      c = nc;
    }
    if (r === row && c === col) return null;
    this.setTile(row, col, "empty");
    this.setTile(r, c, "soft");
    return { row: r, col: c };
  }

  aliveSlots(): number[] {
    return [...this.players.values()]
      .filter((p) => p.phase === "alive" || p.phase === "trapped")
      .map((p) => p.slot)
      .sort((a, b) => a - b);
  }

  /** Win check (A-GAME-WIN): FFA last-standing; trapped still counts as
   *  standing until the trap deadline kills them. Needs >=2 starters. */
  checkWin(nowMs: number): SimEvent[] {
    if (this.phase !== "running") return [];
    if (this.players.size < 2) return [];
    const standing = this.aliveSlots();
    if (standing.length > 1) return [];
    return this.finish(standing, "lastAlive", nowMs);
  }

  finish(
    winnerSlots: number[],
    reason: "lastAlive" | "timeLimit" | "stageClear",
    nowMs: number,
  ): SimEvent[] {
    if (this.phase === "finished") return [];
    this.phase = "finished";
    this.finishedAt = nowMs;
    this.winnerSlots = winnerSlots;
    this.finishReason = reason;
    for (const slot of winnerSlots) {
      const p = this.players.get(slot);
      if (p) p.score += 200;
    }
    return [{ type: "gameFinished", winnerSlots, reason }];
  }

  /** Advance time: bomb fuses (incl. chains), water expiry, trap
   *  deadlines, match time limit. Pure function of nowMs + state. */
  tick(nowMs: number): SimEvent[] {
    const events: SimEvent[] = [];
    // Explode due bombs in fuse order; loop because a chain delay of 0 or
    // an already-overdue chained bomb must fire in the same tick.
    for (;;) {
      const due = [...this.bombs.values()]
        .filter((b) => b.explodeAt <= nowMs)
        .sort((a, b) => a.explodeAt - b.explodeAt || a.id - b.id);
      const first = due[0];
      if (!first) break;
      events.push(...this.explodeBomb(first.id, nowMs));
    }
    for (const [key, expiry] of [...this.water.entries()]) {
      if (expiry <= nowMs) this.water.delete(key);
    }
    for (const p of [...this.players.values()]) {
      if (p.phase === "trapped" && p.trapDeadline !== null && p.trapDeadline <= nowMs) {
        events.push(...this.killPlayer(p.slot, p.trappedBy, nowMs));
      }
    }
    if (
      this.phase === "running" &&
      this.config.gameDurationMs > 0 &&
      this.startedAt !== null &&
      nowMs - this.startedAt >= this.config.gameDurationMs
    ) {
      const best = Math.max(0, ...[...this.players.values()].map((p) => p.score));
      const winners = [...this.players.values()]
        .filter((p) => p.score === best && p.phase !== "removed")
        .map((p) => p.slot)
        .sort((a, b) => a - b);
      events.push(...this.finish(winners, "timeLimit", nowMs));
    }
    return events;
  }

  results(): PlayerResult[] {
    const sorted = [...this.players.values()].sort(
      (a, b) => b.score - a.score || b.kills - a.kills || a.slot - b.slot,
    );
    return sorted.map((p, i) => ({
      slot: p.slot,
      rank: i + 1,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      lucci: p.lucci,
      win: this.winnerSlots.includes(p.slot),
      alive: p.phase === "alive" || p.phase === "trapped",
    }));
  }
}
