# Evidence — Phase 2 semantics index

Static-only scope (user decision 2026-12-16): all conclusions below come from
`CA.exe` + `CA.exe_0_y06j.c` (call graph/xref inference, vtable, RTTI, strings,
state/UI writes, PE/objdump cross-checks). External evidence is listed in
docs/07 only as future confidence-upgrade paths, never as a premise.

| family | doc | evidence | machine-readable |
|---|---|---|---|
| 01 login/connect/channel/tables | `docs/families/01-login-connect-channel-tables.md` | `evidence/semantics-01-login.md` | `analysis/semantics_01_login.json` (78) |
| 02 lobby/room | `docs/families/02-lobby-room.md` | `evidence/semantics-02-lobby-room.md` | `analysis/semantics_02_lobby_room.json` (101) |
| 03 in-game sync/UDP | `docs/families/03-ingame-sync-udp.md` | `evidence/semantics-03-ingame.md` | `analysis/semantics_03_ingame.json` (114) |
| 04 shop/avatar/inventory | `docs/families/04-shop-avatar-inventory.md` | `evidence/semantics-04-shop.md` | `analysis/semantics_04_shop.json` (119) |
| 05 chat/friend/guild | `docs/families/05-chat-friend-guild.md` | `evidence/semantics-05-chat.md` | `analysis/semantics_05_chat.json` (55) |
| 06 misc/system + coverage audit | `docs/families/06-misc-system.md` | `evidence/semantics-06-misc.md` | `analysis/semantics_06_misc.json` (76), `analysis/semantics_06_coverage_map.json` (434) |
| 07 coordinator gapfill | `docs/families/07-coverage-gapfill.md` | (in doc) | `analysis/semantics_07_coordinator_gapfill.json` (27) |
| merged registry + summary | `docs/06-opcode-registry.md` Phase-2 section | this file | `analysis/opcode_registry.json/.csv`, `analysis/semantics_summary.json` via `scripts/apply_semantics.py` |

Confidence definitions (coordinator-normalized): family `semantic_confidence`
= purpose/flow verdict (01/04 allow proved with some unknown fields; 02/03/05/06
used a stricter whole-packet standard). Registry therefore also carries
`semantic_confidence_strict` = proved only if family verdict proved AND zero
unknown fields. `semantic_name` is a descriptive label; the original packet
name remains proved for only 3 RTTI names (70/183/146).
