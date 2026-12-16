# BnB Client Reverse Engineering

## Source artifacts
- `~/workspace/user/files/CA.exe` — PE32 GUI x86, 5.4 MiB, SHA-256 `8f137d31f95ca8db0d68eac308b81cf91b20a867089fa2471b1aad110095bb55`
- `~/workspace/user/files/CA.exe_0_y06j.c` — Hex-Rays 9.5 export, 714,339 lines / 21,087,083 bytes, SHA-256 `cd755adf45ab49706eb11da0b0a08d0a9a9f0e6fa8612c66d6b42c9fe9976a7e`

## Phase gate
Do **not** start the server implementation until packet structures, semantics, direction, transport framing/crypto, and asset-related dependencies are systematically documented and cross-checked.

Final target (later phase): TypeScript 7.1 + Bun 1.4.5 + SQLite server.
Note: the current VM reports Bun 1.4.4; version alignment is a later implementation-phase check, not a reason to start coding early.

**Gate decision after Phase 3 (2026-12-16): NOT cleared.** Phase 3
(static-only, per user decision) pushed static analysis toward its
ceiling: strict-proved semantics 23/434 rows (5.3%), unknown rows
131→35 (8.1%), unknown fields 673/1,296→553/1,388 (51.9%→39.8%).
Implementation readiness (separate from confidence): core flow
174 rows = ready 1 / ready-with-assumptions 125 / blocked 48.
See `docs/07-open-questions-and-confidence.md` §6. No server code
exists yet, by design.

## Phase 1 results (2026-12-16)

Start with `docs/00-overview-and-method.md`. Documents:

- `docs/01-transport-framing-crypto.md` — dual TCP channels (Game u16
  opcode / Connect u8 opcode), cipher degree 0–3, framing, header key,
  cipher/CRC algorithms with test vectors, handshake, UDP.
- `docs/02-serialization-primitives.md` — big-endian primitives proved from
  PE vtables + implementation bodies; degree≥1 XOR masks; u16-length
  strings; no float/bool primitive.
- `docs/03-client-to-server-packets.md` — 320 send sites with opcode,
  189 (mechanism/channel-candidate, opcode) pairs, per-opcode field write
  sequences.
- `docs/04-server-to-client-packets.md` — dispatch structure; 245 distinct
  received TCP opcodes (field reads detailed for 231, remaining 14 in §9),
  UDP 0–5, Connect handshake.
- `docs/05-assets-and-data-formats.md` — `.pak`/`PACK0001`, `.idd`+`.idx`
  pack system, I16 sprites, SmartStream `.ini/.ssd`, sound/map/shop/avatar
  ID systems.
- `docs/06-opcode-registry.md` — 434-row registry with gaps and
  only-send/only-receive sets.
- `docs/07-open-questions-and-confidence.md` — open questions, confidence
  table, gate decision, next evidence needed.

Machine-readable output in `analysis/` (JSON/CSV), evidence indexes in
`evidence/`, re-runnable extractors in `scripts/extract_*.py` (all five
re-run and verified idempotent by the coordinator).

### Coverage numbers (proved)
- Send: 320 sites, 182 distinct numeric opcodes (TCP small group 33 numbers
  in 0..47; game-candidate 85 in 64..153 + 63 in 261..338, 154..260 empty;
  UDP 0–4 complete). C-export and objdump counts agree exactly.
- Receive TCP: 245 distinct opcodes in 0..289 (84.5% of observed range).
- Only 3 RTTI-proved packet names: `PUserInfoResult`=70 (recv),
  `PTimebombServer`=183 (recv), `PTimebombClient`=146 (send).
- Corrections to the initial inventory: ctor_2/ctor_3 call sites are
  48/237 (49/238 included constructor definitions); reset/setter,
  base-direct, ctor_1, and UDP paths were initially missed.
- `enGeneralServerPacket` dispatcher is dead in this build (no creator
  registrations); a general channel on the wire is unproved.
- Asset strings catalogued: 1,954 rows; Wave sound IDs 0–142.

### Biggest open items
Field/opcode semantics (mostly inferred), 14 receive opcodes without field
detail, conditional/feature-gated fields, UDP peer/reliability layer,
general-channel existence, `nmco3.dll` boundary, and evidence only samples
can provide (traffic captures, real `.idx/.idd/.pak` or cache files).

## Initial inventory (2026-12-16, superseded by Phase 1 where noted)
- 28,788 Hex-Rays function markers.
- 883 PyClassInformer classes observed in comments.
- Asset-related classes include `CPackSysMan`, `CDataFile`, `CDataI16*`, `CImageLib`, `CFxImageLib`, `CSoundMan`, `CGameMap`, `CItemResourceMan`, `CShopItemMan`, and `CAvatarMan`.
- String clues include `.pak`, `.xml`, `.ini`, `.dat`, `.wav`, `.mp3`, `channel01.ini`, `channel02.ini`, `multisvr.ini`, `packagemap.ini`, and `stringtable.ini`. (Phase 1 finding: `.dat` does not exist as a data format — only a PE section name; `channel01/02.ini` and `multisvr.ini` are legacy files deleted at startup.)

## Evidence rules
Every documented field should cite function address and/or C-export line, distinguish proved facts from inference, and record unresolved ambiguity instead of guessing.

## Phase 2 results (2026-12-16, static-only)

Scope: only `CA.exe` + `CA.exe_0_y06j.c`; captures/pack/DLL evidence is
documented in docs/07 §5.5 as future upgrade paths, not prerequisites.

- `docs/families/01..07` — per-family semantics with Mermaid state machines,
  request/response pairing, per-opcode/per-field tables (VA+line evidence):
  login/connect/channel/three-tables, lobby/room, in-game sync/UDP,
  shop/avatar/inventory, chat/friend/guild (nmco3 boundary), misc/system,
  coordinator gapfill for the 27 rows no family claimed.
- `evidence/semantics-*.md` + `evidence/semantics-index.md` — evidence index.
- `analysis/semantics_*.json` (570 entries) merged into
  `analysis/opcode_registry.json/.csv` (family/semantic name/confidence,
  strict confidence, field counts) by `scripts/apply_semantics.py`;
  `analysis/semantics_summary.json` holds the counts. Extractor re-run +
  apply re-run verified byte-identical.
- Resolved: 14 no-detail recv opcodes (12 have fields, 150/266 signals);
  69 empty-read rows classified; UDP opcode-width asymmetry and
  reliable-layer-not-live; three-table payload opcodes 193/200/210;
  nmco3 import boundary. General channel on the wire remains unproved.
- Gate: **NOT cleared** (docs/07 §5.4). Biggest static ceiling: unnamed
  fields/opcodes, conditional layouts, server-authoritative rules.

## Phase 3 results (2026-12-16, static-only)

- `docs/families/07` gapfill delegate deep-read: 27 rows inferred
  14→24 / unknown 13→3; extractor delegate-following (depth≤4,
  packet-arg filter, re-dispatch skip) cut s2c empty-read rows 69→63.
- `docs/families/08-variant-subtype-tables.md` — 86 variant/subtype
  families, 311 subtype entries (144/148/Timebomb/73 complete tables;
  send148 = desync NACK 0-7; send73 ≠ recv73; send113↔recv144
  asymmetric). Data: `analysis/variants.json`.
- `docs/families/09-structure-usage-joins.md` — ShopItem 17/21 fields
  named (proved 15), CGameSessionSlot 14/14, PUserInfoResult 22/52,
  UserItem 7/10, Inventory 7/7, Avatar 7/9. Data:
  `analysis/structures.json`.
- Family 03 unknown rows 42→1, family 06 46→1; component vtable+36 +
  CStage secondary scan: no漏收 opcode; CScriptObject 1..7 are script
  subtypes, not opcodes.
- `docs/families/10-udp2-general-channel.md` — UDP2 nibble resolved
  (packed byte = player_slot<<4 | ghost_index&0xF, objdump-verified);
  general channel **proved absent in this build** (factory table zero
  writers). Data: `analysis/udp2_general.json`.
- Coordinator merge: `scripts/merge_phase3_semantics.py` +
  `scripts/apply_semantics.py` (now computes per-row readiness:
  core_flow/flow_stage/readiness/readiness_assumptions in registry
  JSON/CSV and `analysis/semantics_summary.json`).
- Gate: **NOT cleared** (docs/07 §6.4). Static ceiling and remaining
  options (relax gate for core skeleton / keep grinding static /
  provide captures or samples) are stated in docs/07 §6.3-6.4.
