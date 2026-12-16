// Handler-coverage accounting against the reverse-engineering opcode
// registry (bnb-reverse/analysis/opcode_registry.json, phase-3 snapshot).
// The registry summary and per-family row lists are embedded as constants
// so the server never reads bnb-reverse files at runtime; regenerate this
// table if the registry is re-exported.
//
// Registry shape: 434 rows = 184 send_tcp (client->server) + 245 recv_tcp
// (server->client) + 5 send_udp. Three send_tcp opcodes (6, 16, 68) have
// duplicate rows (431 unique direction:opcode keys), so coverage is
// counted in rows: implementing send 6 covers both of its rows.

export type CoverageDirection = "c2s" | "s2c" | "udp";
type RegistryDirection = "send_tcp" | "recv_tcp" | "send_udp";

const DIRECTION_KEY: Record<CoverageDirection, RegistryDirection> = {
  c2s: "send_tcp",
  s2c: "recv_tcp",
  udp: "send_udp",
};

/** Registry rows per family/direction (duplicates kept, sorted). */
export const REGISTRY_ROWS_BY_FAMILY: Readonly<
  Record<string, Readonly<Partial<Record<RegistryDirection, readonly number[]>>>>
> = {
  "01-login": {
    recv_tcp: [0, 1, 2, 4, 5, 6, 10, 11, 12, 19, 20, 41, 42, 43, 44, 45, 46, 52, 53, 59, 61, 62, 189],
    send_tcp: [0, 2, 3, 4, 5, 6, 6, 9, 10, 11, 12, 29, 31, 32, 33, 34, 35, 36, 37, 38, 46, 47, 78],
  },
  "02-lobby-room": {
    recv_tcp: [7, 15, 25, 29, 32, 65, 66, 67, 69, 70, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 93, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 121, 124, 133, 134, 184, 187, 231, 239, 263],
    send_tcp: [13, 21, 22, 64, 67, 75, 76, 77, 79, 80, 81, 84, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 98, 99, 282, 294, 301],
  },
  "03-ingame": {
    recv_tcp: [125, 135, 136, 137, 138, 139, 140, 141, 142, 144, 145, 146, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 164, 165, 166, 167, 168, 169, 170, 171, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 190, 266],
    send_tcp: [104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 153],
    send_udp: [0, 1, 2, 3, 4],
  },
  "04-shop": {
    recv_tcp: [48, 78, 126, 127, 128, 129, 130, 198, 199, 201, 202, 204, 212, 214, 215, 220, 221, 222, 238, 255, 257, 258, 259, 261, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280],
    send_tcp: [65, 66, 68, 68, 69, 71, 73, 82, 100, 101, 103, 261, 269, 270, 271, 273, 274, 275, 276, 277, 278, 279, 280, 281, 283, 285, 286, 288, 289, 290, 292, 293, 295, 307, 308, 309, 310, 312, 313, 314, 315, 316, 317, 318, 321, 324, 325, 326, 327, 328, 329, 330],
  },
  "05-chat": {
    recv_tcp: [13, 21, 23, 24, 28, 34, 49, 71, 73, 226, 227, 228, 229, 230, 233, 234, 242, 243, 244, 245, 249, 250, 251, 252, 253, 254, 264, 267],
    send_tcp: [16, 16, 20, 27, 28, 70, 72, 97, 297, 298, 299, 300, 302, 304, 305, 306, 322, 337],
  },
  "06-misc": {
    recv_tcp: [9, 14, 16, 17, 18, 22, 26, 27, 31, 33, 40, 50, 55, 57, 58, 60, 63, 75, 76, 77, 89, 99, 120, 122, 123, 131, 185, 186, 188, 191, 193, 194, 196, 197, 200, 203, 205, 206, 207, 210, 211, 213, 224, 232, 235, 237, 240, 241, 246, 248, 256, 260, 262, 265, 268, 281, 282, 283, 284, 286, 287, 288, 289],
    send_tcp: [7, 8, 14, 40, 44, 74, 83, 284, 296, 303, 311, 320, 323, 332, 333, 338],
  },
};

export const REGISTRY_SUMMARY = {
  totalRows: 434,
  uniqueKeys: 431,
  byDirection: { c2s: 184, s2c: 245, udp: 5 },
  byFamily: {
    "01-login": 46,
    "02-lobby-room": 76,
    "03-ingame": 99,
    "04-shop": 88,
    "05-chat": 46,
    "06-misc": 79,
  },
} as const;

/** Implemented opcode sets, split by direction. Registry-direction keys
 *  (send_tcp/recv_tcp/send_udp) are accepted as aliases. */
export interface ImplementedOpcodes {
  c2s?: Iterable<number>;
  s2c?: Iterable<number>;
  udp?: Iterable<number>;
  send_tcp?: Iterable<number>;
  recv_tcp?: Iterable<number>;
  send_udp?: Iterable<number>;
}

export interface CoverageSlice {
  /** Registry rows covered (duplicate rows counted individually). */
  implementedRows: number;
  totalRows: number;
  /** Unique opcodes implemented that exist in the registry. */
  implementedOpcodes: number;
  totalOpcodes: number;
  ratio: number;
  percent: number;
  missingOpcodes: number[];
  /** Implemented opcodes with no registry row in this slice. */
  unknownOpcodes: number[];
}

export interface FamilyCoverage {
  implementedRows: number;
  totalRows: number;
  ratio: number;
  percent: number;
  byDirection: Partial<Record<CoverageDirection, CoverageSlice>>;
}

export interface CoverageReport {
  total: CoverageSlice;
  byDirection: Record<CoverageDirection, CoverageSlice>;
  byFamily: Record<string, FamilyCoverage>;
}

function slice(rows: readonly number[], implemented: ReadonlySet<number>): CoverageSlice {
  const unique = new Set(rows);
  const implementedRows = rows.filter((op) => implemented.has(op)).length;
  const missingOpcodes = [...unique].filter((op) => !implemented.has(op)).sort((a, b) => a - b);
  const unknownOpcodes = [...implemented].filter((op) => !unique.has(op)).sort((a, b) => a - b);
  const ratio = rows.length === 0 ? 1 : implementedRows / rows.length;
  return {
    implementedRows,
    totalRows: rows.length,
    implementedOpcodes: unique.size - missingOpcodes.length,
    totalOpcodes: unique.size,
    ratio,
    percent: Math.round(ratio * 10000) / 100,
    missingOpcodes,
    unknownOpcodes,
  };
}

/**
 * Compute handler coverage for the given implemented opcode sets.
 * S2C coverage means "the server can emit this opcode with a proved or
 * assumed layout"; C2S means "a handler consumes it".
 */
export function computeCoverage(implemented: ImplementedOpcodes): CoverageReport {
  const sets: Record<CoverageDirection, ReadonlySet<number>> = {
    c2s: new Set([...(implemented.c2s ?? []), ...(implemented.send_tcp ?? [])]),
    s2c: new Set([...(implemented.s2c ?? []), ...(implemented.recv_tcp ?? [])]),
    udp: new Set([...(implemented.udp ?? []), ...(implemented.send_udp ?? [])]),
  };

  const byFamily: Record<string, FamilyCoverage> = {};
  const directionRows: Record<CoverageDirection, number[]> = { c2s: [], s2c: [], udp: [] };

  for (const [family, dirs] of Object.entries(REGISTRY_ROWS_BY_FAMILY)) {
    const famDirs: Partial<Record<CoverageDirection, CoverageSlice>> = {};
    let famImplemented = 0;
    let famTotal = 0;
    for (const dir of Object.keys(DIRECTION_KEY) as CoverageDirection[]) {
      const rows = dirs[DIRECTION_KEY[dir]];
      if (!rows) continue;
      const s = slice(rows, sets[dir]);
      famDirs[dir] = s;
      directionRows[dir].push(...rows);
      famImplemented += s.implementedRows;
      famTotal += s.totalRows;
    }
    const ratio = famTotal === 0 ? 1 : famImplemented / famTotal;
    byFamily[family] = {
      implementedRows: famImplemented,
      totalRows: famTotal,
      ratio,
      percent: Math.round(ratio * 10000) / 100,
      byDirection: famDirs,
    };
  }

  const byDirection = {
    c2s: slice(directionRows.c2s, sets.c2s),
    s2c: slice(directionRows.s2c, sets.s2c),
    udp: slice(directionRows.udp, sets.udp),
  } satisfies Record<CoverageDirection, CoverageSlice>;

  const totalRows = byDirection.c2s.totalRows + byDirection.s2c.totalRows + byDirection.udp.totalRows;
  const implementedRows =
    byDirection.c2s.implementedRows + byDirection.s2c.implementedRows + byDirection.udp.implementedRows;
  const ratio = totalRows === 0 ? 1 : implementedRows / totalRows;
  const total: CoverageSlice = {
    implementedRows,
    totalRows,
    implementedOpcodes:
      byDirection.c2s.implementedOpcodes + byDirection.s2c.implementedOpcodes + byDirection.udp.implementedOpcodes,
    totalOpcodes: byDirection.c2s.totalOpcodes + byDirection.s2c.totalOpcodes + byDirection.udp.totalOpcodes,
    ratio,
    percent: Math.round(ratio * 10000) / 100,
    missingOpcodes: [],
    unknownOpcodes: [],
  };

  return { total, byDirection, byFamily };
}
