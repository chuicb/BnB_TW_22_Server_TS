# Assumptions log

The user relaxed the original gate on 2026-12-16: build the core skeleton
(login → channel → lobby → room → game start) from the
ready-with-assumptions subset, record every assumption, and correct them by
testing against a real client later. Source of truth for layouts:
`~/workspace/bnb-reverse/docs/` (families 01–03, transport 01, codec 02).

Format: id — where — assumption — basis — risk — how to verify/fix.

## Transport

- **A-HDR** — header byte — `hdr = ((k+231)&0xFF) ^ ((const+key)&0xFF)`,
  const 102 s2c / 192 c2s. Basis: proved formula at `0x699B20`/`0x699AB0`
  (C export L598513–598551). Note: docs/01 §9 test vector prints header
  `0xAB` for k=0/key=40; the formula gives `(231)^(232)=0x0F`. We follow the
  formula and assert `0x0F` in tests. Risk: low (formula proved, doc
  arithmetic wrong). Verify: first real-client packet header.
- **A-BYTE1** — Game framing byte[1] sent as 0, ignored on receive.
  Basis: client encode never writes it, decode never reads it (proved).
  Risk: low.
- **A-K** — header key k chosen by server, default 1, must be 0..15
  (substitution table has 16 rows). Sent in Connect reply u32 field and
  implied by first header byte. Risk: low if kept in range.
- **A-STRING-ENC** — strings encoded UTF-8. Client treats them as raw bytes,
  encoding inferred CP949/ANSI (docs/02 §3). ASCII usernames/titles are
  unaffected; non-ASCII will differ. Verify with a Korean/Chinese title.
- **A-FLAGS-OFF — RESOLVED for Taiwan v22 (2026-12-16).** Region/features
  are client-local: pack `xml/init` nation name maps to region mask
  (`sub_5CE83C` L417993+; taiwan=8), feature map is built by
  `sub_5CEE8E` case 8 (L418428-418450) enabling
  {0,1,2,7,9,10,11,14,15,16,17,19,20,21,22,24,29,30,31,33,34,35}.
  `src/profile.ts` encodes exactly this; region test is any-bit
  (`sub_5CDBD9` L416984; `sub_5CDBF2` is a thunk to it). Core-flow
  conditionals now follow Taiwan truth values: feature 9/15/17/22 fields
  present, feature 5/6/23 and region 1/2/4/64/68 fields absent.
  Remaining flag risk is only field *values* (A-FEATURE9/15, A-NOTICE11)
  and non-core opcodes not yet implemented.

## Login / channel

- **A-CONNECT** — server sends Connect version reply immediately on TCP
  connect; flag=1 block always present; region-4 3×u8 absent and
  feature-5 i16 absent are now **proved correct for Taiwan**; need_patch=0;
  pack base path and patch dir empty; fxdynimg version 0. Remaining
  assumption: empty strings / fxdynimg 0 are semantically acceptable and
  flag=1 block is what the real server sends. Verify: client proceeds to
  login without patcher/pack download attempts.

- **A-VERSION — RESOLVED.** Taiwan region mask 8 => local version 22
  (`sub_5A9E45` L383070). Default `BNB_CLIENT_VERSION=22`, sent as both
  min and latest. Remaining assumption: min=latest=22 is accepted (no
  patcher). Verify: no NewPatcher launch on connect.

- **A-PACKPATH** — Connect pack base path default empty
  (`BNB_PACK_BASE_PATH` overrides). Client builds `"%s/0%d/"` => `"/022/"`
  for empty, `"./022/"` for `"."` (L429639-429644). Which base the real
  Taiwan server sends is unknown; empty may make pack loading look at the
  filesystem root. Verify: if client errors loading packs/maps after
  login, retry with `BNB_PACK_BASE_PATH=.` and compare.
- **A-PATCH-DEADCODE** — in this build the version-mismatch patch branch
  appears unreachable: `sub_5ACB07` returns success when `a2==0`
  (L385821) and all 5 call sites pass 0. We still send min=latest=22 so
  the normal equality path is taken and nothing depends on this.
- **A-LOGIN-FAIL** — wrong password / unknown account → recv 4 result 1
  only, no trailing fields. Result codes proved (0 ok, 1 not registered,
  2 already, 4 forbidden, 5 new user); wrong-password mapping unknown.
- **A-FEATURE6 — RESOLVED.** Taiwan does not enable feature 6; recv 4 pair
  and send 5 second-player u16 are correctly absent (proved).
- **A-FEATURE9** — recv 4 tail list (feature 9, enabled in Taiwan) sent as
  `u32 count=0`. Layout proved (`sub_5CC5C1` L415715-415734: count ×
  u32,i16,u8,string,u8); entry semantics unknown, empty list assumed
  valid. Verify: login UI renders; if a list UI is empty/broken, capture
  real entries.
- **A-FEATURE15** — recv 102 and ladder recv 113 feature-15 `string+u32`
  sent as `""+0`. Presence/position proved (L53522-53528, L194698-194707);
  semantics unknown (possibly guild name/id or title). Verify: room slot
  UI text next to player names.
- **A-CHANNELLIST** — default: send 9 answered recv 76 adler echo, client
  loads its local channel2 cache (real Taiwan channel types preserved).
  Opt-in `BNB_SEND_CHANNEL_LIST=1` sends recv 10 with one channel
  (type `BNB_CHANNEL_TYPE`, default 0 = Normal strategy) + recv 12 status;
  entry layout proved (`sub_5D3D3F` L422244-422261) but field semantics
  beyond type/name unknown, and recv 10 **overwrites the client's local
  channel2 cache file**. Use only if the client has no usable cache.
  Verify: channel list shows one selectable Normal channel.
- **A-STRATEGY** — lobby strategy derives from selected channel type byte
  (128 exchange, 43–71 ladder, 78 mission, else normal; factory
  `sub_4C0F7B` L174080-174110). Server records send 5 type per account and
  restores it after redirect reconnect. Layouts for normal/ladder/mission
  create/join/start are implemented per strategy; exchange create parse
  follows docs but exchange room gameplay (stage 17/18) is not. Risk:
  picking a ladder/exchange channel exercises less-tested paths; for first
  real-client test pick a Normal channel and check the `select channel`
  log line's `strategy` field.
- **A-LOGIN-RECORD** — recv 4 per-player 16-field record: character id in
  field 1, account id field 2, character name in first string, username in
  second string, everything else 0. Field semantics mostly unknown
  (blocked row). Risk: **high** — client may read e.g. lucci/grade/avatar
  ids from these fields and behave oddly with zeros. Verify by capture or
  by observing client UI after login.
- **A-NOTICE11** — recv 11 layout now Taiwan-correct incl. feature-17
  mode byte (L321448-321479), sent as empty string, zeros, mode=0,
  entry_count=0, final i16=0. Mode/entry semantics unknown; whether the
  real server sends 11 at this point is inferred. Verify: no notice
  popup / login proceeds; if a popup appears, mode value is the suspect.

- **A-LOGIN-GI** — send 11 GI variant: username = enc-string minus `GI=`
  prefix, password = second enc-string. Semantics inferred. Risk: medium;
  only affects that login path.
- **A-ENTER-TRUST** — send 6 enter-channel replays plaintext username with
  no password (proved wire fact). Skeleton trusts it if the account exists.
  Risk: security (anyone can impersonate after redirect) — must add a
  one-time token issued at login/redirect before any public deployment.
- **A-CACHESYNC** — send 0 answered with 189→2→1→53, each `has_update=0`
  (client keeps local caches), all at Game degree 3. Basis: proved reply
  order; degree of 189/2 was unknown in phase 1 but socket degree is
  already 3 by then. Risk: medium (empty caches may break map/item UI).
- **A-TABLES** — recv 16 adlers sent as 0 to force table requests;
  276/278/281 answered with empty-table SmartStream blobs (`u16 count=0`).
  Basis: proved pairing and blob shape. Risk: **high** for real client
  usability (empty shop/string/map tables), low for protocol correctness.
  Fix: serve real table contents once data exists.
- **A-SS1** — SmartStream inner integers/string lengths are little-endian
  (native x86 reads). Docs prove native reads and u32 string length but do
  not state endian explicitly. Risk: medium. Verify with a real table blob.

## Lobby / room

- **A-LOBBY13** — send 13 answered with recv 67 signal + room entries.
  Pairing unproved. Risk: low-medium.
- **A-USERPAGE** — send 64 answered recv 69 with entry_count=0 (user entry
  format not expanded in reverse docs). Risk: medium (empty user list UI).
- **A-ROOM66** — recv 66 entry layout corrected to the real deserializer
  `sub_4A4FBD` (L148813-148855): `string,u8,u8,u32,u16,u32,u32,u32,u32,
  u8,u16,u16,u16,u16` (same as recv 69 user entry). Field-to-meaning
  mapping is guessed (title, current, max, session, index, map, locked,
  playing, mode, zeros). Verify: lobby room list columns; wrong columns
  identify the mapping.

- **A-ROOMDETAIL** — recv 83 absent slot = `u8 0,u8 0,string "",u16 0,u8 0,
  u8 0`; present slot fields guessed (present, slot, name, grade, 0, 0).
  Risk: medium.
- **A-CREATE75** — create-room parsed per strategy incl. count+grade loop
  (normal/mission/ladder/exchange shapes; guild 79 likewise). Mode = first
  u8 after title/password (semantics inferred); max players fixed 8;
  recv 79 success shape per strategy. Remaining risk: mode/max/map-mode
  u8 identification. Verify: created room shows chosen mode in lobby.

- **A-JOIN80** — recv 80 success shape per strategy (normal/mission
  `u8,u8,u16,u8`; ladder `u8,u16,u8`; exchange `u8,u8`); field values
  assumed. Verify: join enters room UI.

- **A-SETPLAYER** — recv 102: field16=0 so conditional u8 omitted; state
  bytes zero; feature-15 tail present (A-FEATURE15). Risk: slot
  UI/avatar semantics of zero fields.

- **A-CUSER** — CUser record: name, grade, 0, character id, level=1, rest
  zeros. Subfield semantics inferred. Risk: medium-high.
- **A-ACCESSORY** — accessory counts all zero. Risk: low-medium (avatar
  appearance only).
- **A-SLOT105** — recv 105 second packed byte `0xF0` (slot 15 = none in
  high nibble). Nibble position inferred. Risk: low-medium.
- **A-LEAVE103** — leave broadcast uses prepare variant (`u16 0, i8 slot`)
  for all room types. Risk: low-medium.
- **A-CHAT21** — chat broadcast as recv 21 `string + u8 kind` to room or
  lobby. Pairing inferred (family 05). Risk: medium.

## Game start

- **A-START112** — non-chief start attempt → recv 112 result 1 (exact code
  unknown; 0 = ok proved). Risk: low.
- **A-START113** — recv 113 layout corrected: slot loop is **ladder-only**
  (Normal/mission/exchange read map tail directly, L194667-194720);
  ladder flag 0=occupied/≠0=empty+bytes3, feature-15 fields included,
  tail u32 always present (`sub_4DD5CF()==1` constantly), trailing u8
  only when all 8 occupied. Remaining assumptions: map string `"map<id>"`,
  zero fields, npc_count=0, bytes3 zeros. Risk: **high** for map loading
  (client may look up map by id/string in packagemap). Verify: game stage
  loads the chosen map.

- **A-SETUP166** — recv 166 mode=1 (`u8,u32 session,u16 map,8×u8 flags`,
  L219452-219492) so the client acks with send 129; mode 0 would never
  ack. Flag semantics assumed occupied=1. Verify: send 129 arrives after
  166 (watch c2s debug log / `unimplemented` absence).

- **A-SPAWN138 / A-TIMING135** — after all start acks, recv 138 per player
  and recv 135 with zeros/current time. Field semantics mostly unknown.
  Risk: high for actual gameplay, fine for skeleton.
- **A-BOMBER-ECHO** — send 113 echoed to peers as recv 144 with identical
  payload (opcode rewritten). Variant payload transformation by the real
  server is unknown (send/recv layouts asymmetric for some variants).
  Risk: medium-high in game.
- **A-TIMEBOMB** — send 146 answered recv 183 state = subtype clamped
  1..3. Real state machine unknown. Risk: medium.

## UDP

- **A-UDP-RELAY** — relay is room-agnostic (one global slot table, slots
  0..12), forwards type-1 payloads verbatim (MTUDP re-framed, CRC8 seed 0)
  to all other registered peers. Preferred send path is the relay socket
  itself; sandboxes that block unconnected `sendto` (EPERM, observed in
  this VM for both Bun and node:dgram) fall back to per-peer connected
  sockets, whose forwarded datagrams carry an ephemeral source port.
  Real peer addressing/NAT/relay assignment (server-issued candidate
  addresses) is not implemented. Risk: high for real-client UDP sync.

## Deployment

- **A-SINGLE-SERVER** — select-channel redirect points back to this same
  server (`BNB_ADVERTISE_HOST/PORT`). Login and channel roles are combined
  in one process. Risk: low for skeleton.
- **A-VERSIONS** — TypeScript 7.1 is not published in the npm registry
  (checked 2026-12-16; latest is 7.0.2), so `typescript@7.0.2` is pinned.
  Bun 1.4.5 **is** available and pinned as a devDependency
  (`./node_modules/.bin/bun` = 1.4.5) with `packageManager: bun@1.4.5`;
  the VM's system bun is 1.4.4. Code runs and typechecks on both.

## Full implementation pass (2026-12-16)

All 184 client->server registry rows (181 distinct opcodes) now have a
dedicated handler: core (handlers.ts) + game (handlers-game.ts, 47) +
shop (handlers-shop.ts, 51) + social (handlers-social.ts, 48) + system
(handlers-system.ts, 16), dispatched module-first with fall-through.
Server->client: 114 distinct recv opcodes are emitted by some code path
(static scan); the remaining recv opcodes are server pushes with no
proved trigger in the implemented flows, nmco3-boundary traffic, or
dead/conditional variants. UDP: relay forwards all 5 send_udp opcodes
verbatim (payload-preserving), peer address assignment remains A-UDP-RELAY.

Module assumptions are recorded in-code at the point of use and are part
of this log by reference:
- A-GAME-* (handlers-game.ts header): map provider default 15x13/40px,
  coordinate convention, fuse/water/trap/chain/stat constants, spawn
  138/165 values, ack timeout, bomb spawn/type/reject, result 148/167
  values, timebomb target selection, NACK resync choices, NPC/sync/
  queued forwarding semantics, stageclear/rematch rules.
- A-SHOP-* (handlers-shop.ts + shop-db.ts headers): seed catalog and
  starting balances, currency mapping, inventory key, table adler
  variant, opcode 68 dispatch, error-code mappings (199/204/market
  i16), coupon codes, market bank flow, gacha/basket rules, exchange
  echo, character index handling. Three tables are now generated from
  DB seed content (not empty); real table contents pending client-file
  evidence (see bnb-reverse docs/08).
- A-SOCIAL-* (handlers-social.ts SOCIAL_ASSUMPTIONS export, 25 entries):
  register/check-id/change-password result codes, Taiwan register
  layout tolerance, already-login/ban interception, user-list page
  size and entry mapping, invite/kick/ban-vote codes, whisper/SMS/
  couple/guild-emblem pairings, nmco3 boundary stubs (friend/session/
  guild management/report have no main-socket implementation).
- A-SYS-* (handlers-system.ts header): crash-dump pull opt-in, ping
  echo field, permission/quest/event/usermap reply values, resync and
  lobby-sync no-reply choices, feature-flag mismatch tolerance.

Resolved by this pass: A-TABLES (empty blobs -> DB-generated tables;
content still seed-minimal), A-USERPAGE (real user entries), A-BOMBER-ECHO
(variant-aware 113->144 transform), A-TIMEBOMB (full subtype state
machine), A-SPAWN138/A-TIMING135 (spawn 165 coordinates + timing from
simulation; 138 values still zero-filled).


## Client-file evidence (2026-12-16, static only, user-approved)

- RESOLVED (source identification): stringtable (recv 200) real source is the
  client cache `stringtable.ini` (SmartStream, 114 entries, ids 1-115 minus
  50, Big5). Server keeps a minimal seed; full text is copyrighted game data
  and is not copied into this repo. Regeneration path: parse that cache with
  `bnb-reverse/scripts/parse_client_files.py` shape and load id->string rows.
- STILL MISSING: `fxstock.ini` / `packagemap.ini` are not in the client repo
  root (verified via GitHub API listing) nor inside any pack index
  (Fx/CharTE/EmoTE .idx fully parsed). fxstock/packagemap contents remain
  seed-minimal until a cache sample exists.
- RESOLVED: `.idx` format + entry mask decryption verified against real
  files; entries are contiguous in `.idd` (no alignment gaps). `XML/init`
  plaintext proves nation "taiwan" + couple/quest enabled locally.
  `Attr/ItemAttr` is a client-local attribute table, not fxstock.
  `ClientData/ClientString` is a Korean XML string dataset, unrelated.
- RESOLVED (boundary): nmco3.dll has no socket of its own; friend/1:1 chat
  session/GS invite/NM block live behind IPC to an external Nexon Messenger
  process, so the main socket cannot implement them. Report (accuse) is not
  imported by this CA.exe build; guild has no nmco3 export. Details:
  `bnb-reverse/docs/09-nmco3-static-analysis.md`.
