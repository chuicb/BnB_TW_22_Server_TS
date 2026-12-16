# BnB Server (core skeleton)

TypeScript + Bun + SQLite (`bun:sqlite`) server skeleton for the BnB client,
built from the reverse-engineering docs in `~/workspace/bnb-reverse/`.
Scope: **login → channel → lobby → room → game start**, using the
ready-with-assumptions subset after the user relaxed the original
"understand almost all packet semantics first" gate. Every assumption is
recorded in [ASSUMPTIONS.md](./ASSUMPTIONS.md) for later correction against
a real client.

## Versions

| Component | Target | Actual |
|---|---|---|
| Bun | 1.4.5 | **1.4.5** pinned as devDependency (`./node_modules/.bin/bun`), `packageManager: bun@1.4.5`. System bun on this VM is 1.4.4; code runs on both. |
| TypeScript | 7.1 | **7.0.2** pinned — 7.1 is not in the npm registry (checked 2026-12-16, latest is 7.0.2). Strict mode, typecheck passes. |
| SQLite | — | `bun:sqlite`, WAL mode |

Use the pinned Bun for exact-version runs: `./node_modules/.bin/bun run …`
(plain `bun` also works).

## Run

```sh
bun install
./node_modules/.bin/bun run src/index.ts     # or: bun run start
./node_modules/.bin/bun test                 # unit + e2e flow tests
./node_modules/.bin/bun run scripts/smoke.ts # standalone smoke walkthrough
./node_modules/.bin/bunx tsc --noEmit        # typecheck (bun run typecheck)
```

Seed accounts (created on start when `BNB_SEED` != `0`):
`test1` / `pass1` (character `TestOne`), `test2` / `pass2` (`TestTwo`).
Passwords are hashed with `Bun.password` (argon2id).

### Configuration (env)

| Var | Default | Meaning |
|---|---|---|
| `BNB_HOST` | `0.0.0.0` | listen host |
| `BNB_PORT` | `3838` | TCP port |
| `BNB_UDP_PORT` | `9200` | UDP relay port |
| `BNB_DB` | `./data/bnb.sqlite` | SQLite path (`:memory:` allowed) |
| `BNB_HEADER_KEY` | `1` | header key index k, 0..15 |
| `BNB_CLIENT_VERSION` | `22` | version sent in Connect reply (Taiwan v22 profile) |
| `BNB_SEND_CHANNEL_LIST` | — | `1` = answer send 9 with recv 10 one-channel list (**overwrites client channel2 cache**; default off = recv 76 cache echo) |
| `BNB_CHANNEL_TYPE` / `BNB_CHANNEL_NAME` | `0` / `BnB Local` | type byte / name for the opt-in recv 10 list (0 = Normal strategy) |
| `BNB_ADVERTISE_HOST` / `BNB_ADVERTISE_PORT` | `127.0.0.1` / TCP port | redirect target in recv 7 |
| `BNB_SEED` | `1` | seed test accounts on start |
| `BNB_DEBUG` | — | `1` enables per-packet debug logs |

Logs are structured JSON lines.

## Architecture

```
src/
  index.ts            entry point, signal handling
  config.ts           env config
  profile.ts          taiwan-v22 region/feature/strategy profile (proved)
  log.ts              structured JSON logger
  protocol/
    crypto.ts         payload cipher, CRC8/CRC32, header byte
    codec.ts          PacketWriter/Reader (BE, degree XOR masks, strings)
    framing.ts        Game/Connect framing, degree 0-3, stream decode
    substitution.ts   generated degree-0 opcode substitution tables
    smartstream.ts    SmartStream blob writer (three tables etc.)
    registry.ts       generated core-flow opcode registry (174 rows)
  db/database.ts      SQLite schema + repositories + seed
  game/rooms.ts       in-memory Room/RoomManager (mirrored to DB)
  server/
    server.ts         TCP listener, Connect version reply, lifecycle
    session.ts        per-connection framing state + receive buffer
    handlers.ts       core-flow dispatch (see below)
    udp.ts            MTUDP peer relay
  client/simClient.ts simulated client (mirrors client transport behaviour)
tests/                crypto/codec vectors + end-to-end flow + UDP relay
scripts/              smoke.ts, seed.ts
```

Transport facts implemented from docs/01–02 (proved): dual TCP channels
(Connect opcode u8 / Game opcode u16, framing differs by one byte), cipher
degree 0–3 (field XOR masks, chained-LE-u32 payload cipher, CRC8/CRC32
trailers, length width), header byte from k + direction const + key
(keys start 40, +3 per packet per direction), degree plan
(s2c Connect 0 → Game 3; c2s Game 2), big-endian fields, u16-length
strings, encrypted strings, SmartStream blobs, MTUDP frames
(`[len][payload][CRC8]`, peer header `[type][slot]`, UDP2 nibble preserved).

## Flow

```mermaid
sequenceDiagram
  Client->>Server: TCP connect
  Server->>Client: Connect recv0 version reply (degree 0, k)
  Client->>Server: send2 login (enc strings)
  Server->>Client: recv4 result + recv11 notice (degree 3)
  Client->>Server: send9 channel adler / send0 cache sync
  Server->>Client: recv76 / recv189,2,1,53
  Client->>Server: send5 select channel
  Server->>Client: recv7 redirect (ip/port)
  Client->>Server: reconnect + send6 credential replay
  Server->>Client: recv16 init (table adlers)
  Client->>Server: send276/278/281 table requests
  Server->>Client: recv193/200/210 table blobs
  Client->>Server: send80/64 lobby pages, send75 create / send76 join
  Server->>Client: recv66/69, recv79/80 + recv102 set-player, recv82 entries
  Client->>Server: send87 map, send86 ready, send88/89/90 slots
  Server->>Client: recv109, recv104, recv105/106/107 broadcasts
  Client->>Server: send93 start (chief)
  Server->>Client: recv112 + recv113 start sync + recv166 setup
  Client->>Server: send129/130 acks
  Server->>Client: recv138 spawn + recv135 timing
```

## Implemented opcodes (client → server)

Login/channel: 2, 11, 31 (login), 6 (enter channel), 9 (channel adler),
0 (cache sync), 5 (select channel), 276/278/281 (three tables),
14 (ping → 18).
Lobby/room: 13, 64, 80, 67, 75, 79, 76, 77, 81, 84, 86, 87, 88, 89, 90,
93, 98, 83, 16/22 (chat).
Game start: 129/130 (acks), 113 (bomber sync echo → 144), 146 (timebomb
→ 183), 149 (peer register → 125).
UDP: type-0 register, type-1 relay forwarding.
Everything else: logged with registry name/readiness and safely ignored
(never crashes the connection). Disconnect cleans up room/slot/session.

## Not implemented / known gaps

- Real table contents (fxstock/stringtable/packagemap are empty),
  user-list entries, shop/avatar/inventory/guild/friend (nmco3) flows,
  in-game authoritative simulation (bomb/water/item/result), UDP peer
  address assignment/NAT, registration/account recovery, anti-cheat.
- Taiwan v22 region/feature layouts are implemented (profile in
  `src/profile.ts`); remaining risks are field *values* (recv 4 record,
  feature-9/15 tails, recv 11 mode), empty tables, and map loading.
- Enter-channel credential replay is trusted (A-ENTER-TRUST); add a
  one-time token before any public deployment.

See [ASSUMPTIONS.md](./ASSUMPTIONS.md) for the full list with risk and
verification steps, and `~/workspace/bnb-reverse/docs/07-…md` §6 for the
readiness numbers behind this skeleton (core flow: ready 1 /
ready-with-assumptions 125 / blocked 48 of 174).

## 接真 client（台版 v22、同機）

Profile: region mask 8, local version 22, features
{0,1,2,7,9,10,11,14,15,16,17,19,20,21,22,24,29,30,31,33,34,35}
(client-local from pack `xml/init`, not server-supplied; `src/profile.ts`).

1. 啟動 server（TCP 3838 是 client 寫死的預設 port，啟動參數不能改 port）:

   ```sh
   cd ~/workspace/bnb-server
   BNB_DEBUG=1 ./node_modules/.bin/bun run src/index.ts
   ```

   看到 `bnb-server listening` 且 `clientVersion:22, profile:"taiwan-v22"`。

2. 啟動 client，IP 放第一個啟動參數（純 IPv4，**不要**加 `:port`，
   不要加 `/` 前綴；`IP:port` 會被當成主機名字串解析失敗）：

   ```bat
   CA.exe 127.0.0.1
   ```

   參數第一個 token（到空白或 `*` 為止）即登入伺服器主機，port 固定 3838。
   只能用 IPv4 字面值：登入路徑只有 `inet_addr`、無 DNS，`localhost` 會失敗。
   可選自動登入預填：`CA.exe 127.0.0.1*-id:test1*-pw:pass1*`（每個值結尾
   的 `*` 必須有）。不要加 `/wl`（會清空 host 改連官方清單）或 `/GID:`
   （host 被忽略）。server 沒先啟動時 client 會對 127.0.0.1 連打 5 次
   拒連後跳 ErrCannotLogin，不會等 server 上線。
   不帶參數則用內建預設伺服器清單（歷史 IP），不要這樣測。

3. 用 seed 帳號登入：`test1` / `pass1`（第二台 client 用 `test2` / `pass2`）。
4. 選頻道時**先選一般（Normal）頻道**；server log 的 `select channel`
   會印 `type` 與 `strategy`，確認 `strategy:"normal"` 再繼續。
   若頻道清單是空的（本機無 channel2 快取），重啟 server 加
   `BNB_SEND_CHANNEL_LIST=1`（注意：這會覆寫 client 的 channel2 快取檔）。

預期 log 序列（`BNB_DEBUG=1` 時另有逐封包 c2s/s2c opcode 行）：
`bnb-server listening` → `connect` → `login ok` → `select channel`
(strategy normal) → `disconnect`（redirect 重連，正常）→ 第二次 `connect`
→ `enter channel` → 三表請求 c2s 276/278/281 → `room created` →
`game start` → c2s 129（recv 166 mode=1 的 ack）。

### 實測校正清單（症狀 → 假設編號）

| 階段 | 觀察 | 卡住症狀 | 對應假設 |
|---|---|---|---|
| 連線 | 出現 `connect` | 跳出 patcher / 更新視窗 | A-VERSION（版本非 22）、A-CONNECT、A-PACKPATH |
| 連線 | 無 `connect` | client 一直重試/連不上 | 啟動參數格式、port 3838 被占用、防火牆 |
| 登入 | `login ok` | 登入失敗訊息 | A-LOGIN-FAIL（錯誤碼）、帳號密碼 |
| 登入後 | 進頻道選擇畫面 | 畫面異常/跳公告視窗/角色資訊怪 | A-LOGIN-RECORD、A-FEATURE9、A-NOTICE11 |
| 頻道 | 清單有頻道可選 | 清單空白 | A-CHANNELLIST（改用 `BNB_SEND_CHANNEL_LIST=1`） |
| 選頻道 | `select channel` strategy normal | strategy 是 ladder/exchange | A-STRATEGY（換一般頻道；或回報 type 值） |
| 進大廳 | `enter channel` 後看到大廳 | 商店/地圖/字串空白 | A-TABLES（空三表，預期內） |
| 大廳列表 | 房間列表欄位正確 | 欄位錯位/數字怪 | A-ROOM66 |
| 建房/進房 | 房間畫面、自己在 slot 內 | slot 空白/名字旁文字怪 | A-SETPLAYER、A-FEATURE15、A-CUSER |
| 開局 | 載入地圖 | 卡在載入/地圖錯誤 | A-START113、A-TABLES（packagemap 空） |
| 開局 | c2s 129 出現 | 無 129、流程停住 | A-SETUP166 |
| 遊戲中 | 角色移動同步 | 不同步/UDP 無反應 | A-UDP-RELAY、A-BOMBER-ECHO、A-SPAWN138/A-TIMING135 |

回報 log 時請附：從 `bnb-server listening` 到卡住為止的完整 JSON log
（`BNB_DEBUG=1` 的 c2s/s2c opcode 行最重要）、client 畫面截圖或錯誤訊息
原文、選的頻道名稱與 `select channel` 那行。密碼不要貼。
