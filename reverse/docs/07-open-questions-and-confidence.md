# 07 — Open Questions and Confidence（coordinator 已整合，見 §4）

> 範圍：opcode registry 完整性稽核（見 `docs/06-opcode-registry.md`）與五路成果交叉合成（§4）。
> 本檔只列未解問題、信心分級、門檻判定與下一步所需樣本/擷取/DLL；不寫 Server。

## 1. 信心總覽

| 主張 | 信心 | 依據 |
|---|---|---|
| send 站點清單完整（direct call 前提下） | **proved（高）** | C 匯出 call sites 與 objdump direct-call 計數逐項相等（ctor_1=1、ctor_2=48、ctor_3=237、UDP=3、setter=2/20/3、base=10） |
| recv dispatch opcode 集合（245 個） | **proved（中高）** | 37 個 dispatch 函數以 first-read-i16 + reset 鏈驗證；但 vtable 間接分派的 handler 可能漏收（見 Q5） |
| 3 個具名 packet（70/183/146） | **proved** | PE binary RTTI 字串 + 註冊站點 |
| ctor_3/setter69C = enGameClientPacket | inferred（中高） | 146 在此組；值域與小號組不重疊；但 ctor_2/ctor_3 函數體相同，無法從程式碼證明 enum 邊界 |
| recv = enGameServerPacket（逐 opcode） | inferred（中） | stage 繼承 CGameServerPacketHandler<PUserInfoResult>；但 general dispatcher 先被嘗試且無註冊紀錄 |
| 小號 send 組 = 某 general-client enum | inferred（低） | enum 名稱不在 binary；也可能只是同一 client enum 的低段 |
| 缺號 = 不存在 | **unknown** | 缺號可能是 server-only、已移除、DLL 內、或本方法盲區 |
| UDP recv opcode 集合 | unknown | 只證明 send 0..4；recv 分派未還原 |
| opcode 語意/欄位 | unknown（除 3 具名外） | 本稽核只做 registry，不做欄位語意 |

## 2. 未解問題

### Q1. general channel 是否真的被使用？
`CPacketDispatcher<enGeneralServerPacket>`（VA 005A46EA）存在且在
`CMainWnd::sub_5AF822`（L388460）被優先嘗試，但找不到任何 creator 註冊；
send 小號組（0..47）的 enum 名稱也不在 binary。
可能：(a) 註冊在靜態初始化器被 Hex-Rays 併入其他函數；(b) 註冊在 DLL；
(c) 此 build 未使用 general channel，dispatcher 為函式庫殘留。
**需要**：IDA 中追 `dword_974D98`/`dword_975868` 表的寫入者；或執行期擷取登入流程封包，
看小號 opcode 是否走不同 framing/cipher degree。

### Q2. 缺號的性質
send 小號缺 1,15,17–19,23–26,30,39,41–43,45；game-client 缺 85,102,124,151,152 與
261..338 段 15 個、154..260 整段；recv 缺 45 個（清單見 06 §3.5）。
其中 recv 缺號多數恰是 send 有號（如 64,68,72,74,90–92,94–98,100,101,132,143,147），
支持「同數字空間、方向分工」的 inferred 圖像，但無法逐號證明。
**需要**：server 端樣本/擷取流量，或其他版本 client 對照。

### Q3. 同數字雙方向語意關係
113 個數字 send/recv 都有（如 70、146）。是 request/response 同 ID、還是兩 enum
獨立編號恰好重疊，unknown。寫 Server 前必須逐號以欄位結構確認，不可假設同義。
**需要**：每號的欄位盤點（其他子任務）+ 擷取流量配對。

### Q4. UDP recv 分派
UDP send 證明 0..4（cipher degree 0）。recv 路徑：`recvfrom`（L386995）→
`sub_693D00`（L593417）→ peer queue `sub_6943C0`；之後如何以 opcode 分派到
game object 未還原。對稱假設 recv 也是 0..4 只是 inferred（低）。
**需要**：追 `cUnreliableQueueIn` 消費者；或擷取 UDP 流量（peer-to-peer 需雙 client）。

### Q5. vtable 間接分派的漏收風險
本方法只收「first-read-i16 比較」型 dispatch。以下可能漏：
- component list vtable+36（CGameStage L220225）等間接 handler，若其 first read
  不是比較型（如直接當索引、或先讀 u8 sub-opcode）會被漏掉或被 rejected。
- CScriptObject sub_522E6C 的 1..7（rejected）：若其實是 opcode，則 recv 應含 3
  且 1,2,4–7 多一個來源。**需要**：IDA xref 其 vtable 槽位與呼叫端 cursor 狀態。
- sub-opcode（peek-u8，例 L255817、L256236）：主 opcode 之下的第二層編號未盤點。

### Q6. CSendPacketConnect / CReceivedPacketConnect 用途
兩類別有完整 RTTI 與方法（VA 006958E0 起、00695AA0 起），但 C 匯出無帶 opcode 的
呼叫站點；`CReceivedPacketConnect` 只在連線流程 `sub_5D8B10`（L426310）出現。
可能是連線握手專用 framing，與主 opcode 空間無關——inferred，未證明。
**需要**：連線握手擷取；追 `sub_5D8B10` 完整流程。

### Q7. cipher degree 與 channel 的關係
TCP send 一律 degree 2、UDP degree 0（proved，ctor/setter 參數）。
recv 端 `pkt[8]` 為 degree，`CPacketCipherDegreeSelector<enGameServerPacket|enGameClientPacket>`
存在。degree 是否隨 opcode/enum 變化、general 組是否不同，unknown。
**需要**：transport 子任務結論 + 擷取。

### Q8. factory 表大小與 enum 上限
IDA 猜測 `dword_92E710[70]`、`dword_975868[3914]` 不可信，enum 真實上限 unknown；
覆蓋率分母只能用觀測值域（06 §6）。**需要**：IDA 中看 dispatcher 物件佈局/配置大小。

### Q9. DLL 邊界
Imports 含 `nmco3.dll`（NMCO/NMGS 社群/聊天）、`DWK.dll` 等；聊天/好友類封包
可能經 nmco3 而非主 socket，不在本 registry 內。**需要**：nmco3.dll 樣本與其
export 語意；確認哪些 opcode 屬主 socket、哪些屬外部 DLL。

### Q10. 版本漂移
PE timestamp 2008-06-04；opcode 表可能隨版本增刪。缺號與 261..338 段
（疑似後期擴充）需其他版本對照才能判讀。**需要**：其他版本 CA.exe 或更新包。

## 3. 建議的下一步證據（依價值排序）

1. **擷取流量**：登入→大廳→房間→遊戲完整流程的 TCP 擷取（驗證方向、缺號、general channel、握手）。
2. **IDA xref**：`dword_974D98` 寫入者、CScriptObject vtable 槽、component vtable+36 實作清單。
3. **DLL 樣本**：nmco3.dll（及 DWK.dll）以劃清封包邊界。
4. **雙 client UDP 擷取**：驗證 UDP recv opcode 與 peer 同步語意。
5. **其他版本 client**：缺號/擴充段的版本對照。

## 4. Coordinator synthesis after cross-checking all five workstreams

### 4.1 Reconciled numbers (proved)

- Send: 320 sites with an opcode, 182 distinct numeric values, 189
  (mechanism/channel-candidate, opcode) pairs; C-export extraction and
  objdump direct-call counts agree exactly. README's initial 49/238
  included constructor definitions; true call sites are 48/237.
- Receive TCP: 245 distinct opcode numbers in the registry union;
  `docs/04` details field reads for 231, and its §9 lists the remaining 14
  (0, 1, 2, 53, 131, 150, 152, 155, 159, 160, 161, 178, 179, 266) with
  handler evidence but unknown field layout. No detailed opcode is missing
  from the registry.
- UDP: send opcodes 0–4 proved; receive stage opcodes 0–5 documented in
  `docs/04` §6, but the full peer-manager/reliability layer is not proved.
- Only 3 packet names are proved by RTTI (70/183 receive, 146 send). In
  `analysis/s2c_packets.csv`, semantics confidence is proved(name) for 2
  rows, inferred for 271 rows, unknown for 58 rows; 69 of 331 rows have an
  empty extracted read sequence (signal-like or direct-buffer access, not
  proved empty payload).

### 4.2 What is now proved vs. still blocking

Proved to implementation-grade detail: transport framing, degree 0–3
cipher/CRC/header mechanics, big-endian serialization primitives and their
XOR obfuscation, handshake degree transitions, send-site field write
sequences, most receive read sequences, and pack/index/I16/SmartStream asset
container formats (see docs 01, 02, 05).

Still blocking a faithful server: (1) semantic meaning of most opcode
fields (names are inferred from caller/string context, not proved);
(2) the 14 receive opcodes above plus 69 empty-read rows and conditional/
feature-gated fields; (3) whether the general channel exists on the wire;
(4) UDP peer/reliability semantics; (5) asset payload semantics that need
real `.idx/.idd/.pak` or cache samples (ShopItem numeric columns,
ObjectTable, map fields, I16 pixel encoding); (6) DLL boundary
(`nmco3.dll` etc.); (7) server-side behaviour that a client binary cannot
show at all (authoritative game rules, persistence schema, anti-cheat
checks) — these need captures and/or design decisions, not more static
reading alone.

### 4.3 Gate decision

**Not yet cleared to start the server.** The user's gate requires the
semantics and purpose of the great majority of packet structures to be
thoroughly understood and cross-confirmed. Structure/framing is largely
proved, but semantics are mostly inferred/unknown. Next phase should be
semantic deep-dives per opcode family (login/channel, lobby/room, in-game
sync, shop/avatar, chat/guild) cross-referencing send writes, receive
reads, UI/state writes and asset IDs, plus the evidence listed in §3.

## 5. Phase 2 synthesis (2026-12-16, static-only scope)

Scope per user decision: only `CA.exe` + `CA.exe_0_y06j.c` static evidence.
Captures/pack samples/DLLs are NOT prerequisites and were not waited for;
§5.5 lists them solely as future confidence-upgrade paths. The gate is judged
on what the existing files can prove, with the static ceiling stated plainly.

### 5.1 Coverage before → after

| metric | Phase 1 | Phase 2 |
|---|---|---|
| registry rows with a semantic entry | 3 RTTI names proved; rest name unknown | 434/434 rows (570 entries incl. variants, Connect recv, UDP recv 0–5) |
| S2C semantics (331 rows) | proved(name) 2 / inferred 271 / unknown 58 | superseded by per-family entries + registry primary rows below |
| strict semantic confidence (434 primary rows) | — | proved 21 (4.8%) / inferred 282 (65.0%) / unknown 131 (30.2%) |
| field semantics (primary entry) | sequences only | 1,296 fields: proved 198 (15.3%) / inferred 425 (32.8%) / unknown 673 (51.9%) |
| 14 recv opcodes without field detail | 14 unknown layouts | 12 have fields; 150/266 true signals |
| 69 empty-read rows | unexplained | typed 8 + UDP 4 + None/default 8 + extractor delegate misses 28 + true signals 21 |
| UDP layer | send 0–4, recv dispatch unproved | width asymmetry solved (peer header + u16 opcode both ways); reliable layer not on live path; no wire seq/ACK/retransmit in live sync |
| general channel | unknown | still unproved on the wire (no registrations/RTTI; small group = same socket/framing/degree) — absence of evidence, not proof of absence |
| nmco3 boundary | unknown | 25 imports all called from game NM layer (friend/chat-session/GS invite); guild create/join/member has no main-socket evidence; report path exists in static NM lib but uncalled in this build |

Per family (primary rows; strict proved/inferred/unknown; fields P/I/U in
`analysis/semantics_summary.json`): 01-login 46 rows (7/28/11),
02-lobby-room 76 (0/64/12), 03-ingame 99 (0/57/42), 04-shop 88 (14/65/9),
05-chat 46 (0/35/11), 06-misc 79 (0/33/46). Family docs:
`docs/families/01..07`, evidence `evidence/semantics-*.md`, data
`analysis/semantics_*.json` + merged registry columns (docs/06).

### 5.2 What static analysis proved in Phase 2 (highlights)

Login/channel skeleton and three-table sync (276→193 fxstock, 278→200
stringtable, 281→210 packagemap; trigger recv 16 adlers; bootstrap
189→2→setDegree(3)→1→53); Connect channel carries only the S2C u8=0 version
reply in this build. Lobby pending-state pairing, strategy-dependent wire
shapes, `CGameSessionSlot` 180B room-list entry. In-game pairing
(113↔144 variants, 148 ack subtypes, 182→145, 266→153, 150→114, 166→129/130),
tile=40px, no float primitive (fixed-point/raw-double candidates documented).
ShopItem 21-column sequence, buy/present/coupon/gachapon/UserMarket/exchange
backbones, OLE-variant-date and SYSTEMTIME fields, signed i16 market errors.
Chat core + slash-command table, SMS 297–300↔242–246, three kinds of block.
Misc proved pairings (9→8 crash dump, 265→320, 281→332, 284→333, 75 resync);
recv 14 time-sync reply is a `ret 4` stub in this build.

### 5.3 Static ceiling — what the existing files cannot prove

1. Field-name semantics for 51.9% of primary fields and whole-packet semantics
   for 30.2% of rows: no strings/RTTI/UI writes name them (residual CStage
   opcodes, variant 0–15 event names, ShopItem numeric columns, Timebomb
   subtypes, UDP3 blob, gapfill delegates). More static reading can shrink
   this (delegate bodies, usage-site joins) but cannot name what the binary
   never names.
2. Conditional layouts: region/feature-flag/strategy/category branches mean
   several packets have no single wire layout; which combination a server
   enables is not in the client.
3. Server-authoritative behaviour: game rules, pricing/probability/tax,
   persistence schema, anti-cheat validation, trust in client-reported values.
   A client binary cannot show these at all.
4. Wire reality: actual sequencing/timing, general-channel existence,
   UDP2 nibble asymmetry (send `(index<<4)|(b&0xF)` vs recv low-nibble index),
   tick epoch — static code shows intent, not observed traffic.
5. DLL internals: nmco3/nmco-game behaviour behind the import boundary;
   asset payload semantics needing real table/pack contents.

### 5.4 Gate decision (Phase 2)

**Still NOT cleared to start the server.** The gate requires the semantics
and purpose of the great majority of packet structures to be thoroughly
understood and cross-confirmed. Phase 2 made semantics auditable for every
row and proved the flow skeletons, but strict-proved semantics are 4.8% of
rows, unknown semantics 30.2%, and unknown fields 51.9% — that is not
"thoroughly understood" by any honest reading, and conditional layouts plus
server-side rules remain undecided. No server code was written.

Next static-only steps (no external evidence needed): deep-read the 27
gapfill delegates/callers; variant/subtype tables (144, 148, Timebomb, 73);
ShopItem column usage joins; residual CStage opcode caller joins; UDP2
objdump verification; unify extractor delegate-following so Phase-1
sequences stop misleading (28 empty-read misses).

### 5.5 Future external evidence (upgrade paths only, sorted)

1. TCP capture login→lobby→room→game — resolves general channel, conditional
   layout actually enabled, pairing/timing, unknown field values.
2. Two-client UDP capture — UDP2 nibble, peer sync semantics, tick/seq use.
3. Three-table cache files (.ini SmartStream) — ShopItem/string/packagemap
   column semantics.
4. `.idx`+`.idd`/`.pak` samples — asset payload semantics, map/object fields.
5. `nmco3.dll` (+ nmcogame) — friend/chat/guild behaviour behind imports.
6. IDA xref session / other-version client — factory-table writers, enum
   bounds, gap-number history.
Each item upgrades specific unknowns above; none is a prerequisite for
continuing static work.

## 6. Phase 3 synthesis (2026-12-16, static-only, push to static ceiling)

Scope unchanged: only `CA.exe` + `CA.exe_0_y06j.c`. No server code, no
asset extraction. Workstreams: gapfill delegate deep-read + extractor
delegate-following (families/07), variant/subtype tables (families/08,
86 families / 311 subtype entries), structure usage joins (families/09),
family 03/06 unknown reduction + residual handler scan, UDP2/general
channel adjudication (families/10). Coordinator merged variant
corrections and structure expansions via
`scripts/merge_phase3_semantics.py`, then `scripts/apply_semantics.py`
(now also computing implementation readiness).

### 6.1 Coverage before → after (434 primary registry rows)

| metric | Phase 2 | Phase 3 |
|---|---|---|
| strict proved | 21 (4.8%) | 23 (5.3%) |
| strict inferred | 282 (65.0%) | 376 (86.6%) |
| strict unknown rows | 131 (30.2%) | **35 (8.1%)** |
| primary fields | 1,296 | 1,388 (structure expansions) |
| fields proved / inferred / unknown | 198 / 425 / 673 | 240 / 595 / **553** |
| unknown field share | 51.9% | **39.8%** |
| family 03 unknown rows | 42 | 1 (send106, dead/no-caller) |
| family 06 unknown rows | 46 | 1 (recv55, no handler) |
| gapfill 27 rows | inferred 14 / unknown 13; fields 62 all unknown | inferred 24 / unknown 3; fields P18/I33/U14 |
| s2c empty-read rows | 69 | 63 (delegate following depth≤4, packet-arg filter, re-dispatch skip; 3 aggregate rows deliberately emptied) |
| general channel | unproved | **proved absent in this build** (factory table zero writers in full .text scan; families/10) |
| UDP2 nibble | asymmetry unexplained | resolved: packed byte = (owner_player_slot<<4)\|(ghost_index&0xF), objdump-verified, not a mistranslation |
| component/CStage漏收 | possible | none: vtable+36 + secondary handlers fully scanned, all in registry; CScriptObject 1..7 are script subtypes, not opcodes |

Remaining 35 unknown rows concentrate in family 01 (11, incl. china/
register/recovery variants and recv19's 17 unknown fields), family 02
(12, slot-accessory/item-list/lobby-value cluster), shop/chat/misc
long-tail signals. Field unknown count fell by 120 despite +92 fields
from expanding recv70 (52 fields), recv193 (21 ShopItem fields),
recv63/69/220/221 records — expansion honestly re-exposes unnamed
record fields (recv69/70 became readiness-blocked by field ratio).

### 6.2 Implementation readiness (new, separate from semantic confidence)

Rating per registry row in `opcode_registry.json/.csv`
(`core_flow`, `flow_stage`, `readiness`, `readiness_assumptions`),
computed by `scripts/apply_semantics.py`: **ready** = strict proved,
zero unknown/conditional fields; **ready-with-assumptions** = purpose
proved/inferred and ≤50% unknown fields (assumptions listed per row:
inferred purpose, unknown fields zero/default/ignored, conditional
default branch); **blocked** = purpose unknown or >50% unknown fields.
Core flow = login→channel→lobby→room→game→settlement (families 01/02/03
minus explicit long-tail modes: china/register/guild/ladder/practice/
rabbit/kart/bula/timebomb/stageclear/npc/mission etc.).

| scope | ready | ready-with-assumptions | blocked |
|---|---|---|---|
| core flow (174) | 1 (0.6%) | 125 (71.8%) | **48 (27.6%)** |
| long-tail (260) | 15 (5.8%) | 179 (68.8%) | 66 (25.4%) |
| all (434) | 16 (3.7%) | 304 (70.0%) | 114 (26.3%) |

Core blocked rows include login_result (10/15 fields unknown),
login_notice_and_config, recv19, set_player, start_game_sync,
PUserInfoResult (30/52), player_spawn_state (15/16), timing_sync, and
the queued tile-event sends 107/108/110/111/112/120/134/142 whose
record fields are unnamed. Readiness is a quantification aid only; it
does not lower the user's gate.

### 6.3 Static ceiling statement

**In principle not statically decidable from these two files:**
1. Fields the client parses and copies but never reads (zero getters,
   full-file scanned): ShopItem +92/+200/+224/+284, PUserInfoResult
   tail/feature9 arrays, DynamicMap u8/u32 columns, discarded reads
   (recv29 u16, recv48 u8+u32). Naming them needs table/pack contents
   or wire values.
2. Server-authoritative behaviour: game rules, pricing/probability/
   tax, persistence schema, anti-cheat validation, which conditional
   layout combination (region/feature/strategy/category) a server
   enables, result-code values the handler does not handle, subtype
   values never sent by this client (send113 variant 5/8/10/13,
   send148 subtype ≥8, Timebomb send146 subtype3 caller).
3. Wire reality: sequencing/timing, tick epoch, actual values of
   unknown fields, DLL-internal behaviour (nmco3 friend/chat/guild).
4. Dead/no-caller code purpose (send106, recv55, send296/311 signals):
   no caller, no strings, no handler — nothing static left to read.

**Merely not yet read (static work remains, diminishing returns):**
UserListEntry render join, guild lobby 212B entry, PUserInfo string
labels (+92/+116/+348), DynamicMap theme-string choice, room_mode enum
labels, map_id→name join, recv175/UDP4 per-class blob layouts, peek
NPC-script outer opcode, family 01/02 residual unknown clusters,
direct-buffer/member-packet readers the extractor still cannot follow.

### 6.4 Gate decision (Phase 3)

**Still NOT cleared to start the server.** Phase 3 cut unknown rows
from 30.2% to 8.1% and unknown fields from 51.9% to 39.8%, proved the
general channel absent and resolved UDP2, but strict-proved semantics
are 5.3%, core-flow readiness is 0.6% ready / 27.6% blocked, and the
blocked core rows sit on the login→game critical path. By the user's
gate ("絕大部分 Packet 結構語意與用途徹底弄清楚並交叉確認"), inferred
purpose for 86.6% of rows is not "thoroughly understood". No server
code was written.

Options from here (user decision, not assumed): (a) accept a
ready-with-assumptions core subset and explicitly relax the gate for a
login→lobby→room→game skeleton; (b) keep static-only and grind the
"not yet read" list above; (c) provide wire captures / table cache /
pack samples / nmco3.dll to upgrade the in-principle-undecidable set.
