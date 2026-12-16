# 00 — Overview and Method

## Purpose and phase gate

This project reverse-engineers the BnB client (`CA.exe`) and its
IDA/Hex-Rays export (`CA.exe_0_y06j.c`) to document every Packet and Asset
structure, its semantics and purpose, with cross-checked evidence, before
any server is written.

**Hard gate (user instruction):** do not start the server until the
semantics and purpose of the great majority of packet structures are
thoroughly understood and cross-confirmed. The eventual target is
TypeScript 7.1 + Bun 1.4.5 + SQLite. **Phase 1 conclusion: gate NOT yet
cleared** (see `docs/07` §4.3). No server code was written in this phase.

## Sources

| artifact | detail |
|---|---|
| `~/workspace/user/files/CA.exe` | PE32 GUI x86, SHA-256 `8f137d31f95ca8db0d68eac308b81cf91b20a867089fa2471b1aad110095bb55` |
| `~/workspace/user/files/CA.exe_0_y06j.c` | Hex-Rays 9.5 export, 714,339 lines, SHA-256 `cd755adf45ab49706eb11da0b0a08d0a9a9f0e6fa8612c66d6b42c9fe9976a7e` |

Note: the C export contains non-UTF-8 bytes (legacy Korean encoding);
scripts read it as bytes/latin-1-safe text. Line numbers cited throughout
refer to this exact file.

## Method

Five parallel workstreams, then coordinator cross-validation:

1. **Transport & serialization** — read packet/socket class implementations
   and PE vtables directly; prove framing, cipher degrees, CRC, header key,
   and every write/read primitive from its implementation body, not names.
2. **Client→Server** — programmatic extraction of all `CSendPacket*`
   construction/reset sites, opcodes, caller context, and field write
   sequences (alias tracking, branch/loop heuristics, send-call attribution).
3. **Server→Client** — dispatch reconstruction (typed factory dispatchers,
   Stage slot+184 switch chains, secondary handlers, UDP, Connect
   handshake), per-opcode read sequences and field use.
4. **Assets** — pack/index/container formats, image/sound/map/item/shop/
   avatar resource systems, and resource-ID ↔ packet-field correspondence.
   Format documentation only; no copyrighted asset content extracted (no
   asset samples were provided).
5. **Completeness audit** — independent re-extraction: send ctor/setter
   sites, first-read-i16 dispatch values with cursor-reset validation,
   RTTI scan of the PE binary, and `objdump` direct-call/push-immediate
   counts compared item-by-item with the C export.

Coordinator reconciliation: compared the five outputs numerically
(send set equality across workstreams 2 and 5; receive union 245 vs. 231
detailed + 14 appendix rows in `docs/04` §9), re-ran every extraction
script, fixed one non-idempotent output (`assets.json` key ordering), and
recorded the gate decision in `docs/07` §4.

## Evidence rules

- Every conclusion is labelled **proved** (implementation/registration/
  call-site evidence), **inferred** (caller, string, or pattern context),
  or **unknown**. Inference is never written as fact.
- Citations give virtual address (VA) and C-export line (`L…`).
- The same numeric opcode in different directions/channels is never merged
  or assumed to share meaning: 113 numbers appear in both send and receive
  sets.
- Coverage denominators use observed value ranges only; true enum sizes
  are unknown, so percentages are slot coverage of the observed range,
  not completeness against a known total.

## Phase 1 coverage (proved counts)

| area | result |
|---|---|
| Send sites with opcode | 320 (plus 7 default-ctor sites without opcode) |
| Send distinct numeric opcodes | 182; 189 (mechanism/channel-candidate, opcode) pairs |
| Send TCP small group | 33 numbers in 0..47 (ctor_2/setter/base/ctor_1 paths) |
| Send TCP game-candidate group | 148 numbers: 85 in 64..153, 63 in 261..338; 154..260 empty |
| Send UDP | opcodes 0–4, all present |
| Receive TCP distinct opcodes | 245 (0..289); field reads detailed for 231, 14 listed with handler evidence only |
| Receive UDP | stage opcodes 0–5 documented |
| Connect handshake | 1 received packet form documented; `CSendPacketConnect` has no call sites |
| Named packets (RTTI-proved) | `PUserInfoResult`=70 recv, `PTimebombServer`=183 recv, `PTimebombClient`=146 send — the only 3 |
| Asset strings catalogued | 1,954 rows (`analysis/asset_strings.csv`); Wave IDs 0–142 |

Corrections to the initial inventory: ctor_2/ctor_3 call sites are 48/237
(not 49/238 — those counts included the constructor definitions), and
reset/setter, base-direct, ctor_1, and UDP paths add sites the initial
inventory missed.

## Headline findings

- **Transport** (`docs/01`): two TCP channels share `CPacketSocket`; Game
  opcode is u16, Connect opcode is u8. Cipher degree 0–3 controls field
  XOR obfuscation, whole-payload cipher, length width, and CRC type; the
  degree is never transmitted. Client→server Game uses degree 2; the
  login reply is Connect degree 0 and switches the socket to Game
  degree 3; UDP is degree 0. Framing, header-key derivation, cipher and
  CRC algorithms, and test vectors are documented to implementation
  detail. The `enGeneralServerPacket` dispatcher is dead in this build
  (no creator registrations), so a general channel on the wire is
  unproved.
- **Serialization** (`docs/02`): all primitives big-endian; degree ≥1 adds
  fixed XOR masks per width; strings are u16-length-prefixed without NUL
  (overlong strings silently become empty); there is no float/bool
  primitive (bool is u8). Read overrun returns 0 without advancing.
- **Packets** (`docs/03`, `docs/04`, `docs/06`): write/read field sequences
  are extracted per opcode, but most field *semantics* remain inferred or
  unknown — this is the main reason the gate is not cleared.
- **Assets** (`docs/05`): `.pak` is a `PACK0001` transport wrapper around
  zlib chunks; mounted packs are `.idd` blob + XOR-chain-encrypted `.idx`
  index; I16 sprite, SmartStream `.ini/.ssd`, sound, map, shop/avatar ID
  systems are documented. Shop/string/packagemap tables are
  server-authoritative and refreshed via send opcodes 276/278/281.

## Deliverables map

| file | contents |
|---|---|
| `docs/00-overview-and-method.md` | this file |
| `docs/01-transport-framing-crypto.md` | framing, degrees, cipher, CRC, handshake, UDP |
| `docs/02-serialization-primitives.md` | write/read primitives proved from vtables + bodies |
| `docs/03-client-to-server-packets.md` | per-opcode send sites and field write sequences |
| `docs/04-server-to-client-packets.md` | dispatch structure and per-opcode read sequences |
| `docs/05-assets-and-data-formats.md` | pack/index/I16/SmartStream/sound/map/shop/avatar |
| `docs/06-opcode-registry.md` | 434-row registry, gaps, only-send/only-recv sets |
| `docs/07-open-questions-and-confidence.md` | open questions, confidence, gate decision |
| `scripts/extract_*.py` | five re-runnable extractors (Python 3, stdlib; registry also uses `objdump`) |
| `analysis/*.json`, `analysis/*.csv` | machine-readable extraction output |
| `evidence/*.md` | VA + line-number evidence indexes per workstream |

Re-run all extractors from the project root, e.g.
`python3 scripts/extract_c2s.py`. All five were re-run by the coordinator
and produce identical output on repeat runs.

## What remains before the server gate

Semantic deep-dives per opcode family (login/channel, lobby/room, in-game
sync, shop/avatar, chat/guild) joining send writes, receive reads,
state/UI writes, and asset IDs; the 14 receive opcodes without field
detail; conditional/feature-gated fields; UDP peer/reliability semantics;
general-channel existence; DLL boundary (`nmco3.dll`); and evidence a
client binary cannot provide — traffic captures, real asset/cache samples,
and server-side rule/persistence decisions. See `docs/07` §§2–4.
