# 家族 01：登入 / Connect / 頻道 / 伺服器選擇 / 版本與三表同步

> 第二階段靜態語意分析。來源：`CA.exe`（PE32 x86）與 Hex-Rays 匯出 `CA.exe_0_y06j.c`（下稱 C 匯出，行號為該檔行號，VA 為 image VA）。本文件只用現有檔案的靜態證據（call graph / xref、vtable 實讀、RTTI、字串、狀態與 UI 寫入、objdump 交叉核對）。外部證據（封包擷取、pack 樣本、DLL）僅在 §10 列為「未來升級信心需要什麼」，不作為目前結論的前提。硬門檻遵守：未寫 Server、未萃取素材。
>
> 信心分級（不灌水）：`proved` = 實作、註冊、明確字串或物件欄位寫入直接證明；`inferred` = 僅脈絡推測；`unknown` = 無證據。opcode 名稱信心（name_confidence）與語意信心（semantic_confidence）分開量化，欄位信心再分開量化（§2）。

## 1. 範圍與邊界

收錄原則：小號 send 全收（判定 general channel 與小號組邊界需要），recv 收登入/頻道/三表相關者，跨家族者標記 cross-family 而不深挖。

- **Send（36）**：TCP 小號組全部 33 個 distinct opcode
  `0,2,3,4,5,6,7,8,9,10,11,12,13,14,16,20,21,22,27,28,29,31,32,33,34,35,36,37,38,40,44,46,47`
  加三表請求 `276,278,281`。
- **Recv（42）**：Connect u8 `0`，及 Game u16
  `0,1,2,4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,20,22,40,41,42,43,44,45,46,52,53,55,59,60,61,62,75,76,189,193,200,210,281`。
- 同號不同方向不合併：send 16（聊天）≠ recv 16（登入初始化）；send 281（packagemap 請求）≠ recv 281（觸發 send 332 的 signal）；send 40/44（中國版/任務）≠ recv 40/44（中國版公告/ID 檢查）。
- UDP opcode 0–4 不屬本家族（與 TCP 小號同號但不同通道）。
- recv 70 `PUserInfoResult`、recv 32（使用者資訊/商店）屬其他家族，僅邊界提及，不列入 JSON。
- `CSendPacketConnect` 無任何帶 opcode 的呼叫站點（proved）：本 build 不存在 client→server 的 Connect-u8 封包；Connect 通道只有 server→client 的 u8=0 版本回應一包。

重要修正（相對 Phase 1）：**「connect 階段」≠ Connect 通道**。登入送出（send 2/11/31）走 Game framing degree 2（`CSendPacketBase(opcode,2)` → `sub_5D842A` → socket slot 20）；只有登入回應以 Connect framing degree 0 等待（`sub_5D8B10`，timeout 10s、100ms 輪詢）。連線本身（`CNetworkFacade::connect 0x5D82E1 / L425904`）建 `CClientSocket`（degree 0、keys 40/40、增量 3/3、header 常數 102/192/231），TCP connect，無 TLS、無額外握手 bytes。

## 2. 量化（opcode 與欄位分開）

共 **78 entries**（send 36、recv 42），欄位合計 **251**（迴圈/條件欄位以一筆 repeated/conditional 欄位計，型別後綴 `?` 為條件存在、`[]` 為重複）。

| 層級 | proved | inferred | unknown | 合計 |
|---|---:|---:|---:|---:|
| opcode 名稱信心 | 26 | 40 | 12 | 78 |
| opcode 語意信心 | 22 | 34 | 22 | 78 |
| 欄位信心 | 63 | 58 | 130 | 251 |

解讀：骨架流程（握手、登入結果碼、選頻道重導、快取同步順序、三表 adler 比對與 blob 回應）多為 proved；但欄位層級 unknown 佔 52%，主因是登入成功每玩家紀錄、ShopItem 數值欄、packagemap 後 3 欄、各中國版/跨家族欄位只有 setter 寫入而無名稱證據。名稱幾乎無 RTTI 證明（本家族無 RTTI packet 名），proved 名稱來自明確字串與物件/檔案寫入。**此量化不支持「絕大部分 Packet 結構語意已弄清楚」的 Server 開工門檻**（與 Phase 1 gate NOT cleared 一致）。

## 3. 狀態機

```mermaid
stateDiagram-v2
    [*] --> VersionCheck: TCP connect (degree 0)
    VersionCheck --> Patcher: Connect recv u8=0 最新版本不符
    Patcher --> [*]: NewPatcher.exe / CSelfPatcher, PostQuitMessage
    VersionCheck --> LoginScreen: 版本符合, setHeaderKey, setDegree(3)
    LoginScreen --> LoginScreen: send3/34 ID檢查→recv5/44; send4/35/36 註冊→recv6/45/46; send47 實名→recv62
    LoginScreen --> LoginResult: send2/11/31/33 認證
    LoginResult --> LoginScreen: recv4 result 1/3/4/5 失敗分支
    LoginResult --> LoginResult: recv4 result 2 已登入, 確認後 send10 斷線請求
    LoginResult --> ChannelList: recv4 result 0 成功, recv11 資訊
    ChannelList --> ChannelList: send9 channel adler→recv10 清單 / recv76 確認 / recv12 狀態
    ChannelList --> CacheSync: send0 快取版本同步
    CacheSync --> SelectServer: recv189→recv2→setDegree(3)→recv1→recv53 固定順序
    CacheSync --> [*]: 任一 opcode 不符即斷線 ErrCannotLogin/ErrLoginNoReply
    SelectServer --> SelectServer: send5 選頻道→recv7 錯誤碼 0/2/4/5/11; recv15 GuildUserOnly
    SelectServer --> EnterChannel: recv7 成功 (ip/port) 重連→send6 帳號重送
    EnterChannel --> TableSync: recv16 三表 adler
    TableSync --> Lobby: 版本符用本機快取; 不符 send276→recv193 / send278→recv200 / send281→recv210
    Lobby --> [*]: 其他家族
    note right of VersionCheck: 旁路 recv0 重握手 (u8==11→header key/degree3/send38)
    note right of LoginScreen: 旁路 send14/recv18 時間同步; send7/8 crash 上報↔recv9; send12 系統資訊
```

註：send 0 同步與選服的先後依呼叫端 `sub_5A2B4F / L376540` 脈絡 inferred，非全部 proved 順序；同步序列內部順序（189→2→1→53）與失敗斷線行為為 proved（`sub_5A1E40 / L375888–375940`）。

## 4. Req / Resp 配對表

| Req | Resp | 信心 | 依據 |
|---|---|---|---|
| send 2/11/31/33 | recv 4 | proved（流程） | 登入畫面狀態、result 碼字串 `ErrLogin*` |
| send 3 | recv 5 | inferred（中高） | ID 檢查字串對應 `ErrAlreadyId/ErrIdOk` |
| send 34 | recv 44/5 | inferred | type 欄位、中國版 handler |
| send 4/35 | recv 6/45/46 | inferred（中高） | 註冊字串對應 |
| send 47 | recv 62 | inferred（低） | 實名/SSN 脈絡 `CCheckSSNManager` |
| send 5 | recv 7（+15） | proved（流程） | stage 狀態 1→2、錯誤字串 |
| send 9 | recv 10/76/12 | inferred | channel adler 值來源 `CChannelCache+12035` |
| send 0 | recv 189→2→1→53 | proved | 同步等待程式碼 L375888–375940 |
| recv 16 觸發 send 276 | recv 193 | proved | adler 比對函數 + delegate 寫 `fxstock.ini` |
| recv 16 觸發 send 278 | recv 200 | proved | 同上，`stringtable.ini` |
| recv 16 觸發 send 281 | recv 210 | proved | 同上，`packagemap.ini` |
| send 14 | recv 18 | inferred（中高） | `timeGetTime` / RTT 計算 `sub_5AA025` |
| send 8 | recv 9 | inferred | crash dump offset 續傳 |
| recv 41 | send 32 | proved（觸發） | 同函數內組包送出 |
| recv 42 | send 33 | proved（觸發） | 同函數內組包送出 |
| recv 0（u8==11） | send 38 | proved（觸發） | L269888 |
| recv 75 | send 9/83/338 | proved（觸發） | L167037–167052 |
| recv 281 | send 332 | proved（觸發） | L166426 |

三表回應**不是同號**（重要）：fxstock=recv 193、stringtable=recv 200、packagemap=recv 210，三者皆單一 SmartStream blob 欄位，解析後寫回對應 `.ini` 快取並設 loaded 旗標。

## 5. 核心流程要點

### 5.1 Connect 握手與版本/更新（骨架 proved）

Connect recv u8 必須為 0（L426152），欄位序比 Phase 1 記載更條件化（逐欄見 §7 表）：`i16` 最低/相容版本（inferred）、`i16` 最新版本（proved 用途：與 `sub_5A9E45()` 本機版本比較、patch 路徑 `%03d`；`-1/-2` 為錯誤碼）、`u32` 新 header key（slot 8 `setHeaderKey`，僅非錯誤碼時套用）、`string` patch 目錄/訊息（inferred）；其後 `u8 flag==1` 時才有丟棄 byte、pack 基礎路徑字串（`"%s/%03d/"` 格式 proved）、fxdynimg 版本 u32、`setDegree(3)`、地區 flag 4 時 3×u8 設定、need-patch bool、feature 5 時 i16 逾時門檻。flag!=1 時只 `setDegree(3)` + setHeaderKey，且 need-patch 輸出**未被寫入**（呼叫端變數可能未初始化，靜態上限註記；server 應恆送 flag=1）。
本機版本依地區 flag 回傳 163/1/36/22/13/4/0（proved 常數）。版本不符時重試最多 5 個硬編碼登入伺服器位址，依地區選 patch URL，啟動 `NewPatcher.exe` 或 `CSelfPatcher` 後結束。伺服器位址清單硬編碼於 client（多地區、port 如 3838/3848/4848/5858/6868）；本文不逐一抄錄 IP（營運資料、非語意所需）。

### 5.2 登入認證與結果

send 2 為主登入請求：`u8 account_count`（1|2，雙人登入）+ 每帳號地區 flag 2 時 `u32 len + bytes`（token/blob inferred），否則 enc_string 帳號（key `0x11223344`）+ enc_string 密碼（key `0x44332211`；旗標時密碼欄填字面 `"Invalid User Id and Password!"`），地區 flag 4 時加 `string "%06d"`（OTP/序號 inferred）+ u8；尾 `bytes[16]` + `u32`（生產者無字串/RTTI，unknown）。send 11 為單帳號替代版（`"GI="` 前綴組合字串 key `0x11223344` + enc_string key `0xAABBCCDD` + 同尾欄）。send 31 為無尾欄輕量版（無呼叫端，疑似 dead/vtable-only）。send 6 為進頻道後帳號重送（**明文** string id，與 send 2 加密的差異 proved），三種版面 variant 依呼叫端而異，server 須全接受。
recv 4 result 碼 0 成功 / 1 未註冊 / 2 已登入（確認後 send 10）/ 3 未知 / 4 封鎖（續讀期限兩 u16，地區 flag 64 時順序對調）/ 5 新用戶（中國版對話框續讀 count+bytes）。成功版面含 feature 6 前置 pair、每玩家 16 欄紀錄（setter 寫入 proved、個別語意多 unknown）、尾設定群、feature 9 尾段；中國版成功版面不同。Phase 1 的 recv 4 長讀序是多分支聯集，不可當固定版面。

### 5.3 伺服器/頻道選擇

send 5：`u8 channel_type` + `u32 channel_index_in_type`（+feature 6 時 u16）。同頻道重選不送 send 5，改走內部狀態 + send 78。recv 7 result 0/2/4/5/11 為錯誤（`ErrCannotConnect/PremiumRecommend/ErrVersionMisMatch/ErrServerNotActive/ErrCheckingServer`），其他（含 1）成功續讀 `u8 type + u32 index（截斷 u16）+ u32 ip + i16 port`；ip/port 為 0 視同無法連線；成功則設定 facade 目標、重連、send 6 variant B、stage 狀態=2。recv 15 無欄位顯示 `GuildUserOnly`（signal proved）。頻道清單 recv 10 為 `u8 has_update + [SmartStream blob]`（blob 內 `u16 count` + 每頻道 string 名稱等 11 欄，寫入 `CChannelCache` SoA 再轉 `CChannelInfo`）；recv 12 為 `u16 count（須等於本機頻道數，否則整包忽略）+ count×i16` 狀態陣列（擁擠度 inferred）；send 9 通報 channel2 快取 adler，recv 76 adler 相等時載入本機快取。

### 5.4 快取同步（send 0）— Phase 1 修正

Phase 1 稱「頻道進入流程」，深挖確認是**登入後快取版本同步**：send 0 送 4 個（地區 flag 4 時 5 個）本機快取版本/adler（fxdynimg、csysstr、multisvr、curse filter、[multisvrn]），同步等待固定順序回應 recv 189（fxdynimginfo）→ recv 2（csysstr）→ `setDegree(3)` → recv 1（multisvr[/multisvrn]）→ recv 53（curse filter），每包 timeout 10s，任一 opcode 不符即斷線。每個回應皆 `u8 has_update + [SmartStream blob]`，解析後寫回快取檔。189/2 以舊 degree 收、1/53 以 degree 3 收（或冪等設定，Phase 1 unknown 點保留）。

### 5.5 三表同步

觸發 recv 16：玩家欄位 4 個 + 三表 adler（fxstock/stringtable/packagemap 讀序與比對函數對應 proved）+ 全域 string + feature 23 時 qmark blob + i32 count 尾 entries。adler 相等且未載入 → 讀本機快取；不等 → 清 loaded 旗標並 send 無欄位請求 276/278/281（經 `sub_5AA68F` 佇列送出，非直接 send；flush 時機 inferred）。回應 blob 內容：stringtable = `u16 count + (u32 id + string)`；packagemap = `u16 count + 4×u32`（第 1 欄為 map key，後 3 欄 unknown）；fxstock = `u16 count + ShopItem 紀錄`（21 欄，id 為 key，category 值域 1–38 與 100，flags bit 部分分類邏輯已知，其餘數值語意 unknown；兩 string inferred 為名稱與圖示/路徑）。SmartStream 型別：u8/u16/u32/string（u32 長度前綴），與網路 string（u16 前綴）不同，勿混。

## 6. General channel 是否存在

結論：**wire 上未證明存在，靜態證據傾向不存在/未啟用**（「無證據」≠「證明不存在」）。

- `CPacketDispatcher<enGeneralServerPacket>` singleton 與 factory 存在，`CMainWnd` 分派先試 general 再試 game 再試 stage（cursor 每次 reset）——基礎設施 proved。
- 但 general creator 表在 C 匯出中**只有讀取、無任何寫入/註冊**；註冊呼叫只有 game 組 70 與 183。無 `CPacketCreatorImpl<*,enGeneralServerPacket,*>` RTTI、無 `enGeneralClientPacket` 名稱。
- Factory 對 opcode 0 直接回 null，故 recv 0 必走 stage 分派。
- Send 小號組與 game 組：ctor_2/ctor_3 函數體相同、皆 degree 2、皆經同一 socket 同一 Game framing。**無不同 socket/framing/degree 的證據**。
- Recv 小號組由 stage switch 在同一主 socket、degree 3 下處理，與 game opcode 混在同一分派樹（CStage 同時處理 9–60 與 63–289）。
- 因此小號組只是同一 opcode 空間的低段（inferred，信心中高）。JSON 的 channel 欄位據此標 `tcp_small_ctor2_or_base_degree2_game_framing` / `tcp_game_ctor3_degree2` / `tcp_stage_dispatch_degree3_after_handshake`，保留機制差異而不宣稱獨立通道。

## 7. 空讀取序列：signal vs 委派讀取

14 個 Phase 1 無欄位 recv 中屬本家族者 **0,1,2,53 全部已解**：皆有欄位，只是同步流程/委派函數讀取，Phase 1 stage 抽取未跟進（recv 0 重握手 `i16,i16,u32,string,u8`；recv 1/2/53 為 `u8 has_update + [blob]`）。其餘 10 個（131,150,152,155,159,160,161,178,179,266）不屬本家族。
真 signal（proved 不讀 packet）：recv 14（vtable+200 = `0x4B8D5C`，objdump 證明 `ret 4`，PE vtable 實讀所有 stage 同值）、recv 15、recv 17（delegate 無 packet 參數）、recv 55（CStage 分派落空）、recv 281。Send signal：send 13、276/278/281、send 10 無欄位 variant。空讀取但委派讀取（抽取假象）：recv 75（委派讀 u32,u32,string）、recv 193/200/210（blob）、recv 40（blob）。

## 8. Signed / float / 條件欄位

- **Signed（proved 案例）**：Connect 版本欄 i16（`__int16*` 且與 -1/-2 比較）；recv 7 port i16；recv 16 尾 count i32（>0 才讀）、玩家欄 i8；recv 12 狀態 i16（存入截斷 char）；recv 4/11 多處 i16。原則：有號/無號 wire 相同，僅截斷/擴展差異；i8/i16 讀取符號擴展，u32 由呼叫端 reinterpret。JSON 型別依呼叫端使用方式標示，未證者標 u 型。
- **Float**：無 float/bool primitive（proved，Phase 1）；bool 以 u8 傳、讀後 `!=0`。float 是否以 u32 bits 傳遞 unknown，本家族未見證據。
- **條件欄位**是本家族最大版面風險：地區 flag（`sub_5CDBD9(n)` bitmask 測試）與功能開關（`sub_5CEA88(n)`）決定欄位存在與否——send 2/4/5、recv 1/4/11/13/16、Connect 回應皆然。Server 必須先決定地區/功能組態，否則版面不唯一；靜態分析無法證明 server 實際啟用的 flag 組合。JSON 以型別 `?` 後綴與 evidence 註明條件。
- 讀取越界回 0 且 cursor 不前進（Phase 1）：截斷封包與合法 0 不可區分，server 送錯版面時 client 多半靜默錯位而非報錯。
- Encrypted string keys：`0x11223344`（帳號）、`0x44332211`（密碼）、`0xAABBCCDD`（另一密碼欄位）。

## 附表 A：逐 opcode 表

| dir | op | channel | name | name_conf | semantic_conf | pairing |
|---|---:|---|---|---|---|---|
| send | 0 | tcp_small_ctor2_or_base_degree2_game_framing | cache_version_sync_request | proved | proved | recv 189 -> recv 2 -> setDegree(3) -> recv 1 -> recv 53 (synchronous, 0x005A1E40 L375900-375924) |
| send | 2 | tcp_small_ctor2_or_base_degree2_game_framing | login_request | proved | proved | Connect recv u8=0 version reply precedes (separate socket phase); then recv 4 login result (inferred pairing by stage flow) |
| send | 3 | tcp_small_ctor2_or_base_degree2_game_framing | check_account_id_request | inferred | inferred | recv 5 (login) / recv 44 (china) id-check result (inferred: same ErrAlreadyId/ErrIdOk strings) |
| send | 4 | tcp_small_ctor2_or_base_degree2_game_framing | register_account_request | inferred | inferred | recv 6 (login) / recv 45-46 (china) registration result (inferred) |
| send | 5 | tcp_small_ctor2_or_base_degree2_game_framing | select_channel_request | proved | proved | recv 7 channel connect result (proved state: this+5163=1 waiting L324960, recv7 checks ==1 L325056) |
| send | 6 | tcp_small_ctor2_or_base_degree2_game_framing | enter_channel_login_credential_replay | proved | inferred | sent after reconnect to channel server (recv7 success L325277-325281; lobby channel move 0x004C55BA L178031-178057); reply recv 16 inferred |
| send | 7 | tcp_small_ctor2_or_base_degree2_game_framing | crash_report_text | proved | proved | none observed (fire-and-forget) |
| send | 8 | tcp_small_ctor2_or_base_degree2_game_framing | crash_dump_upload_chunk | proved | proved | recv 9 u32 offset request inferred (0x004B8D42 L166316-166322 calls sub_5D06FA(offset)) |
| send | 9 | tcp_small_ctor2_or_base_degree2_game_framing | channel_cache_version_report | proved | proved | recv 10 channel list update or recv 76 adler-match confirm (inferred pairing; both consume same adler) |
| send | 10 | tcp_small_ctor2_or_base_degree2_game_framing | disconnect_request | inferred | inferred | none observed; sent when user confirms disconnect of already-logged-in account (recv4 result=2) |
| send | 11 | tcp_small_ctor2_or_base_degree2_game_framing | login_request_gi_variant | inferred | inferred | alternative to send 2 when player_count==1 (0x005AA522 L383638-383652); then Connect recv0 / recv4 inferred |
| send | 12 | tcp_small_ctor2_or_base_degree2_game_framing | system_info_report | proved | inferred | none observed |
| send | 13 | tcp_small_ctor2_or_base_degree2_game_framing | lobby_refresh_or_enter_signal | unknown | unknown | unknown; no-field signal proved at both sites (payload=opcode only) |
| send | 14 | tcp_small_ctor2_or_base_degree2_game_framing | ping_time_sync_request | inferred | inferred | recv 18 time sync (inferred: recv18 computes RTT from echoed time 0x005AA025 L383232-383256) |
| send | 16 | tcp_small_ctor2_or_base_degree2_game_framing | chat_message_cross_family | inferred | inferred | recv 16 is unrelated login-init (same number, different direction); chat reply cross-family |
| send | 20 | tcp_small_ctor2_or_base_degree2_game_framing | whisper_chat_cross_family | inferred | inferred | cross-family chat |
| send | 21 | tcp_small_ctor2_or_base_degree2_game_framing | invite_user_cross_family | inferred | inferred | cross-family invite |
| send | 22 | tcp_small_ctor2_or_base_degree2_game_framing | chat_channel_message_cross_family | inferred | inferred | recv 22 is channel-losing alert, not chat echo (direction differs) |
| send | 27 | tcp_small_ctor2_or_base_degree2_game_framing | unknown_u32_u16_via_secondary_socket | unknown | unknown | unknown; sent via *(dword_929D6C+96) vtable+64 not main facade L368621-368626 |
| send | 28 | tcp_small_ctor2_or_base_degree2_game_framing | unknown_u32_u16 | unknown | unknown | unknown |
| send | 29 | tcp_small_ctor2_or_base_degree2_game_framing | unknown_three_strings | unknown | unknown | unknown |
| send | 31 | tcp_small_ctor2_or_base_degree2_game_framing | login_credentials_replay_variant | inferred | inferred | no caller in export (dead or vtable-only); pairing unknown |
| send | 32 | tcp_small_ctor2_or_base_degree2_game_framing | china_account_list_reply_cross_family | inferred | inferred | reply to recv 41 (proved construction inside its handler 0x0055FB0B) |
| send | 33 | tcp_small_ctor2_or_base_degree2_game_framing | china_login_or_register_variant | inferred | inferred | reply/continuation of recv 42 (proved construction inside handler) |
| send | 34 | tcp_small_ctor2_or_base_degree2_game_framing | find_id_request | inferred | inferred | unknown (no matching recv identified statically) |
| send | 35 | tcp_small_ctor2_or_base_degree2_game_framing | account_recovery_request | inferred | unknown | unknown |
| send | 36 | tcp_small_ctor2_or_base_degree2_game_framing | change_password_request | inferred | inferred | unknown |
| send | 37 | tcp_small_ctor2_or_base_degree2_game_framing | unknown_u8_11_u32_0 | unknown | unknown | unknown; sent alongside send316 L269452-269477 |
| send | 38 | tcp_small_ctor2_or_base_degree2_game_framing | session_or_channel_state_report | inferred | unknown | sent after recv0 re-handshake (0x0052A23C L269888) and via queue sub_5AA68F L269646 |
| send | 40 | tcp_small_ctor2_or_base_degree2_game_framing | china_notice_or_id_check_signal | unknown | unknown | unknown; recv40 china notice is same number opposite direction, pairing unproved |
| send | 44 | tcp_small_ctor2_or_base_degree2_game_framing | quest_request_cross_family | inferred | unknown | cross-family quest; recv44 china id-check unrelated |
| send | 46 | tcp_small_ctor2_or_base_degree2_game_framing | unknown_four_strings | unknown | unknown | unknown |
| send | 47 | tcp_small_ctor2_or_base_degree2_game_framing | real_name_serial_check_request | inferred | inferred | recv 62 SSN check result inferred (CCheckSSNManager L134071-134075) |
| send | 276 | tcp_game_ctor3_degree2 | fxstock_table_request | proved | proved | recv 193 fxstock SmartStream blob (proved delegate chain, see recv entry); trigger recv16 adler mismatch |
| send | 278 | tcp_game_ctor3_degree2 | stringtable_request | proved | proved | recv 200 stringtable SmartStream blob (proved delegate chain, see recv entry); trigger recv16 adler mismatch |
| send | 281 | tcp_game_ctor3_degree2 | packagemap_table_request | proved | proved | recv 210 packagemap SmartStream blob (proved delegate chain, see recv entry); trigger recv16 adler mismatch |
| recv | 0 | connect_u8_degree0 | connect_version_reply | proved | proved | reply to TCP connect + login send2/11 phase; sets degree3 L426171/L426191 (only when latest not -1/-2) |
| recv | 0 | tcp_stage_dispatch_degree3_after_handshake | rehandshake_or_channel_transfer | inferred | inferred | unsolicited; triggers send 38 |
| recv | 1 | tcp_stage_dispatch_degree3_after_handshake | multisvr_list_update | proved | proved | 3rd reply in send0 sync sequence |
| recv | 2 | tcp_stage_dispatch_degree3_after_handshake | csysstr_string_table_update | proved | proved | 2nd reply in send0 sync; also login-stage UDP handler name collision is separate (0x00565CC6) |
| recv | 4 | tcp_stage_dispatch_degree3_after_handshake | login_result | proved | proved | reply to send 2/11; success triggers send 9 L320997-321001; result2 confirm triggers send10 L321320-321322 |
| recv | 5 | tcp_stage_dispatch_degree3_after_handshake | check_id_result | inferred | inferred | reply to send 3 inferred |
| recv | 6 | tcp_stage_dispatch_degree3_after_handshake | register_result | inferred | inferred | reply to send 4 inferred |
| recv | 7 | tcp_stage_dispatch_degree3_after_handshake | select_channel_result_redirect | proved | proved | reply to send 5; success reconnects then sends send6 variant B L325277-325281 |
| recv | 9 | tcp_stage_dispatch_degree3_after_handshake | crash_dump_offset_request | inferred | inferred | triggers send 8 chunk |
| recv | 10 | tcp_stage_dispatch_degree3_after_handshake | channel_list_update | proved | proved | reply to send 9 adler report inferred; then sub_5D82C4 re-lookup current channel L171270-171272 |
| recv | 11 | tcp_stage_dispatch_degree3_after_handshake | login_notice_and_config | inferred | inferred | unsolicited after login (inferred) |
| recv | 12 | tcp_stage_dispatch_degree3_after_handshake | channel_status_list | proved | inferred | unsolicited/periodic in login+selectserver stages |
| recv | 13 | tcp_stage_dispatch_degree3_after_handshake | channel_or_chat_state_byte | unknown | unknown | reply to send13 inferred only by number (unproved) |
| recv | 14 | tcp_stage_dispatch_degree3_after_handshake | noop_signal | proved | unknown | signal only: CStage vtable+200=0x004B8D5C is ret 4 (objdump), all stages same slot; then secondary handlers re-offered (none handle 14) |
| recv | 15 | tcp_stage_dispatch_degree3_after_handshake | guild_user_only_notice_signal | proved | proved | signal: delegate reads no fields, shows GuildUserOnly, resets select state sub_56A4D9 |
| recv | 16 | tcp_stage_dispatch_degree3_after_handshake | login_init_tables_and_config | proved | proved | reply to send6 enter-channel inferred; triggers send276/278/281 on adler mismatch (proved) |
| recv | 17 | tcp_stage_dispatch_degree3_after_handshake | stage_change_signal | inferred | unknown | signal in CStage: delegate sub_4B96E5() takes no packet, sub_5AAA5C(16) stage change; secondary handlers then re-offered (none handle 17) |
| recv | 18 | tcp_stage_dispatch_degree3_after_handshake | time_sync_reply | inferred | inferred | reply to send14 inferred |
| recv | 19 | tcp_stage_dispatch_degree3_after_handshake | user_or_channel_info_cross_family | unknown | unknown | cross-family (chat/user info) |
| recv | 20 | tcp_stage_dispatch_degree3_after_handshake | server_address_list | inferred | inferred | unsolicited server list update |
| recv | 22 | tcp_stage_dispatch_degree3_after_handshake | losing_channel_connection_alert | inferred | inferred | unsolicited |
| recv | 40 | tcp_stage_dispatch_degree3_after_handshake | china_notice_message | inferred | inferred | china login stage only |
| recv | 41 | tcp_stage_dispatch_degree3_after_handshake | china_account_query | inferred | unknown | triggers send32 reply (proved) |
| recv | 42 | tcp_stage_dispatch_degree3_after_handshake | china_login_challenge | inferred | unknown | triggers send33 (proved) |
| recv | 43 | tcp_stage_dispatch_degree3_after_handshake | china_signal_byte | unknown | unknown | china secondary handler |
| recv | 44 | tcp_stage_dispatch_degree3_after_handshake | china_check_id_result | inferred | inferred | reply to send3 china inferred |
| recv | 45 | tcp_stage_dispatch_degree3_after_handshake | china_register_result | inferred | inferred | reply to send4 china inferred |
| recv | 46 | tcp_stage_dispatch_degree3_after_handshake | china_register_result_strings | inferred | unknown | china register flow |
| recv | 52 | tcp_stage_dispatch_degree3_after_handshake | player_field_update | unknown | unknown | select-server stage |
| recv | 53 | tcp_stage_dispatch_degree3_after_handshake | curse_filter_update | proved | proved | 4th reply in send0 sync; success return 2 of sub_5A1E40 |
| recv | 55 | tcp_stage_dispatch_degree3_after_handshake | noop_or_unhandled_signal | inferred | unknown | CStage dispatch falls through with no handler and no secondary offer (function ends L171347-171349): proved no reads in CStage path |
| recv | 59 | tcp_stage_dispatch_degree3_after_handshake | login_error_message | inferred | inferred | login stage |
| recv | 60 | tcp_stage_dispatch_degree3_after_handshake | session_config_blob | unknown | unknown | same delegate as recv75 |
| recv | 61 | tcp_stage_dispatch_degree3_after_handshake | nc_auth_result | inferred | inferred | login stage NC auth |
| recv | 62 | tcp_stage_dispatch_degree3_after_handshake | ssn_check_result | inferred | inferred | reply to send47 inferred; china login secondary handler 0x004944F3 L134055-134062 |
| recv | 75 | tcp_stage_dispatch_degree3_after_handshake | enter_lobby_init | inferred | inferred | triggers send9 (if flag clear) + send83 + send338 feature32 (proved L167034-167055) |
| recv | 76 | tcp_stage_dispatch_degree3_after_handshake | channel_cache_adler_confirm | inferred | inferred | reply to send9 when cache current (inferred) |
| recv | 189 | tcp_stage_dispatch_degree3_after_handshake | fxdynimg_info_update | proved | proved | 1st reply in send0 sync; also CStage dispatch L171139-171142 |
| recv | 193 | tcp_stage_dispatch_degree3_after_handshake | fxstock_table_blob | proved | proved | reply to send276 |
| recv | 200 | tcp_stage_dispatch_degree3_after_handshake | stringtable_blob | proved | proved | reply to send278 |
| recv | 210 | tcp_stage_dispatch_degree3_after_handshake | packagemap_blob | proved | proved | reply to send281 |
| recv | 281 | tcp_stage_dispatch_degree3_after_handshake | signal_triggers_send332 | inferred | unknown | signal: delegate sub_4B8F3F() takes no packet, sends game opcode332 u32; unrelated to send281 packagemap (direction differs) |

## 附表 B：逐欄位表

| dir/op | # | type | field | conf | evidence (VA + C line) |
|---|---:|---|---|---|---|
| send/0 | 0 | u32 | fxdynimg_cache_version_or_adler | proved | 0x005A1E40 L375890 dword_92AAF8[2]; set by Connect u32 0x005D86DD L426169-426170 / cache load 0x0049E167 L141963-141974 |
| send/0 | 1 | u32 | csysstr_cache_adler | inferred | 0x005A1E40 L375891 *(dword_929D68+88); CStringMan csysstr.ssd ctor L419180-419194 |
| send/0 | 2 | u32 | multisvr_cache_adler | proved | 0x005A1E40 L375892 *(dword_92D9EC+108); multisvr adler field +27 set L425600s/5D782C |
| send/0 | 3 | u32 | curse_filter_cache_adler | inferred | 0x005A1E40 L375893-375894 sub_5C8224(dword_974D94)=CCurseFilter+17 (0x005C8224 L411500) |
| send/0 | 4 | u32? | multisvrn_cache_adler_conditional_region_flag4 | proved | 0x005A1E40 L375895-375896 only if sub_5CDBF2(4); *(dword_92D9EC+112)=+28 multisvrn adler L425631-425638 |
| send/2 | 0 | u8 | player_count_1_or_2 | proved | 0x005D8BD8 L426381-426386 sub_5D949D count==1\|\|2 |
| send/2 | 1 | u32+bytes[]? | per_player_credential_blob_len_and_bytes_region_flag2 | inferred | 0x005D8BD8 L426392-426397 sub_5CDBD9(2) branch: sub_5D94C0 len + sub_5D94A5 ptr |
| send/2 | 2 | enc_string[]? | per_player_account_id_key_0x11223344 | proved | 0x005D8BD8 L426402-426405 sub_5D92C8 id getter 0x005D92C8 L426690; key 287454020 |
| send/2 | 3 | enc_string[]? | per_player_password_key_0x44332211 | proved | 0x005D8BD8 L426408-426421 sub_5D9515 password getter L426872; a4!=0 substitutes literal at L426410 |
| send/2 | 4 | string+u8[]? | per_player_second_password_6digit_and_flag_region_flag4 | inferred | 0x005D8BD8 L426426-426433 sub_5CDBD9(4): sprintf %06d sub_5D9752 + byte at account+1108+4*i |
| send/2 | 5 | bytes[16] | machine_or_session_token_16 | unknown | 0x005D8BD8 L426443 caller 0x005AA4C3 L383628 sub_65C2F0(dword_974C50); zero-filled variant 0x005D8E66 L426475-426476 |
| send/2 | 6 | u32 | login_token_or_checksum | unknown | 0x005D8BD8 L426444 a3; caller 0x005AA4C3 L383629 sub_65C510() |
| send/3 | 0 | string | account_id | inferred | 0x00496AA6 L135966-135968 / 0x00498367 L137117-137120; ErrWrongId/NotValidID2 validation L135939/L137036 |
| send/3 | 1 | u8? | check_mode_or_player_index_variant_only | unknown | 0x00496AA6 L135969 second site omits it L137120 |
| send/4 | 0 | u8 | player_count_or_registration_mode_0_1_2 | inferred | 0x00496D15 L136098/L136129/L136138/L136153/L136162 branches on this+5144/+5148 |
| send/4 | 1 | string | account_id_player1 | inferred | 0x00496D15 L136100 edit this+172; DescID L136062 |
| send/4 | 2 | string? | existing_account_id_region_flag4 | inferred | 0x00496D15 L136101-136104 sub_5D92C8(0/1) only sub_5CDBF2(4) branch |
| send/4 | 3 | u8? | id_type_is_4_flag | unknown | 0x00496D15 L136107-136108 *(this+1716)==4 |
| send/4 | 4 | string? | password_or_second_id_player2 | inferred | 0x00496D15 L136110 edit this+2028, only count=2 branch |
| send/4 | 5 | u8 | tail_flag_is_4 | unknown | 0x00496D15 L136118-136121 |
| send/4 | 6 | string[] | registration_fields_variant_china_5_strings | unknown | 0x004985CD L137249-137259 five strings incl this+1156; NotValidPassword L137270 |
| send/4 | 7 | u8 | tail_flag_variant_china | unknown | 0x004985CD L137261 |
| send/5 | 0 | u8 | channel_type | proved | 0x0056AF39 L324963-324966 sub_44525F channel record; CSelectServerStage UI L325895 |
| send/5 | 1 | u32 | channel_index_within_type | proved | 0x0056AF39 L324967-324968 sub_5D40F5(dword_92E6EC,a2) count of same type before a2 0x005D40F5 L422436 |
| send/5 | 2 | u16? | second_player_value_conditional_feature6 | inferred | 0x0056AF39 L324969-324980 sub_5CEA88(6); sub_5D9EB1 or 0 |
| send/6 | 0 | u8 | player_count | proved | 0x005D8879 L426213-426216 / 0x005D893D L426248-426251 / 0x005D8A3F L426288-426291 / lobby 0x004C55BA L178037-178040 |
| send/6 | 1 | string[] | per_player_account_id_plain | proved | sub_5D92C8 id getter; L426222/L426257/L426297/L178048 |
| send/6 | 2 | u32[] | per_player_account_numeric_id | inferred | sub_5D92A8 = account+95+i L426677; set from recv4 success L320909-320910 |
| send/6 | 3 | u32[]? | per_player_second_numeric_id_variant_selectserver | unknown | 0x005D893D L426262-426263 sub_5D92F2=account+97+i, set recv4 L320920-320921 |
| send/6 | 4 | u8? | facade_flag_or_arg_variant | unknown | 0x005D893D L426265 *(facade+8) then cleared L426269; 0x005D8A3F L426303 a2 (chat/lobby callers L161974/L165303) |
| send/6 | 5 | u32? | arg_a2_variant_selectserver | unknown | 0x005D893D L426266 caller recv7 L325281 *(dword_92AAEC+888) |
| send/6 | 6 | u32? | arg_a3_variant_selectserver | unknown | 0x005D893D L426267 caller recv7 L325281 *(dword_92AAEC+892) |
| send/7 | 0 | string | crash_info_or_log_file_contents | proved | 0x005A885A L381941-381954 CA_Crash_info.nfo; 0x005D090B L419565-419578 Crash_CA.dmp.log |
| send/8 | 0 | u8 | chunk_kind_1_data_0_end_or_header | inferred | 0x005D06FA L419484 =1 with bytes; 0x005D137C L420068 =0 without |
| send/8 | 1 | u32 | byte_count_or_file_size | proved | 0x005D06FA L419485 NumberOfBytesRead; 0x005D137C L420069 |
| send/8 | 2 | bytes[]? | dump_bytes | proved | 0x005D06FA L419486 Crash_CA.dmp L419469 |
| send/9 | 0 | u32 | channel2_cache_adler | proved | sub_5D3C81(dword_92E6E8)=CChannelCache+12035 adler L422173-422177, set L422161; sites L167037-167041/L318592/L320997/L390868 |
| send/10 | 0 | string? | account_id_or_reason_variant | unknown | 0x00563721 L318383-318392 loop string; 0x005B2878 L391084-391092 string; 0x00567400 L321320-321322 no fields after ReqDisconn dialog |
| send/11 | 0 | enc_string | gi_prefixed_credential_key_0x11223344 | inferred | 0x005D85A0 L426081-426116 builds 'GI='+a2 string L426088-426112 |
| send/11 | 1 | enc_string | account_string_key_0xAABBCCDD | inferred | 0x005D85A0 L426117 key -1430532899=0xAABBCCDD |
| send/11 | 2 | bytes[16] | machine_or_session_token_16 | unknown | 0x005D85A0 L426118 a3 from sub_65C2F0 L383646-383650 |
| send/11 | 3 | u32 | login_token_or_checksum | unknown | 0x005D85A0 L426119 a4=sub_65C510 L383647 |
| send/12 | 0 | u8 | collection_success_1_or_0 | proved | 0x004C667A L178882 =1 success branch / L178893 =0 failure, CUserSystemInfoCollector L178850 |
| send/12 | 1 | string? | system_info_field_1 | unknown | 0x004C667A L178883 sub_707D40 output |
| send/12 | 2 | string? | system_info_field_2 | unknown | 0x004C667A L178884 sub_707B00 output |
| send/12 | 3 | string? | system_info_field_3 | unknown | 0x004C667A L178885 sub_707BB0 output |
| send/12 | 4 | string? | system_info_field_4 | unknown | 0x004C667A L178886 sub_707CC0 output |
| send/12 | 5 | string? | system_info_field_5 | unknown | 0x004C667A L178887 sub_66A190 output |
| send/12 | 6 | u32? | hash_of_concatenated_fields | inferred | 0x004C667A L178877-178888 sprintf %s%s%s%s%s then sub_4A0462 |
| send/12 | 7 | u32? | collection_elapsed_ms | proved | 0x004C667A L178864/L178873 timeGetTime diff |
| send/13 | - | (none) | signal/no-field | proved | 0x004BF661 L172734-172749 CLobbyStageGuild; 0x004C1944 L174675-174691 CLobbyStage |
| send/14 | 0 | u32 | client_time_get_time_ms | proved | 0x005AA9CC L383929-383933 Time=timeGetTime() |
| send/14 | 1 | u32 | previous_rtt_or_state_value | unknown | 0x005AA9CC L383930 *(dword_974D8C+24) |
| send/16 | 0 | string | chat_text | inferred | 0x004AD598 L156702-156704 chat command parser CantChat30Sec/DenyAllChatOn; reset variant 0x004A3E36 L148054-148056 same string as send72 |
| send/20 | 0 | string | target_or_sender_name | inferred | 0x004AD598 L156522-156524 this+1959 |
| send/20 | 1 | string | chat_text | inferred | 0x004AD598 L156525 |
| send/21 | 0 | u16 | invite_kind_or_stage | unknown | sites L163028/L195584/L310627/L442192 |
| send/21 | 1 | u32 | inviter_numeric_id | inferred | j[92] L163029 etc |
| send/21 | 2 | string | invitee_name | inferred | InviteUser/CantInviteSelf strings L163025 sites |
| send/21 | 3 | u8? | variant_flag_1_or_0 | unknown | L163031=1 chatting, L310630=0 exchange, omitted elsewhere |
| send/22 | 0 | u8 | chat_channel_or_mode | inferred | 7 sites L74794/L161051/L162137/L189953/L194442/L214557/L216264 |
| send/22 | 1 | string | chat_text | inferred | same sites |
| send/27 | 0 | u32 | arg_a1 | unknown | 0x0059A700 L368617-368619 |
| send/27 | 1 | u16 | arg_a2 | unknown | 0x0059A700 L368620 |
| send/28 | 0 | u32 | arg_a1 | unknown | 0x0059B5A2 L369636-369638 |
| send/28 | 1 | u16 | arg_a2 | unknown | 0x0059B5A2 L369639 |
| send/29 | 0 | string | field_1 | unknown | 0x0046BABD L101522-101525 |
| send/29 | 1 | string | field_2 | unknown | 0x0046BABD L101536 |
| send/29 | 2 | string | field_3 | unknown | 0x0046BABD L101545 |
| send/31 | 0 | u8 | player_count_1_or_2 | proved | 0x005D8494 L426036-426043 |
| send/31 | 1 | enc_string[] | per_player_account_id_key_0x11223344 | proved | 0x005D8494 L426046-426049 sub_5D92C8 |
| send/31 | 2 | enc_string[] | per_player_password_key_0x44332211 | proved | 0x005D8494 L426052-426055 sub_5D9515 |
| send/32 | 0 | u8 | count_or_mode | unknown | 0x0055FB0B L314890-314892; built inside recv41 handler |
| send/32 | 1 | string[]? | per_entry_string_1 | unknown | 0x0055FB0B L314903 loop |
| send/32 | 2 | string[]? | per_entry_string_2 | unknown | 0x0055FB0B L314910 loop |
| send/32 | 3 | u8[]? | per_entry_type_from_recv41 | inferred | 0x0055FB0B L314862/L314914 echoes recv41 u8 array |
| send/32 | 4 | u32[]? | per_entry_value_from_recv41 | inferred | 0x0055FB0B L314863/L314915 echoes recv41 u32 array |
| send/33 | 0 | u8 | mode_from_recv42 | inferred | 0x00561394 L316259/L316312 echoes recv42 first u8 |
| send/33 | 1 | u8 | sub_mode | unknown | 0x00561394 L316314 |
| send/33 | 2 | enc_string[]? | account_id_key_0x11223344_loop | inferred | 0x00561394 L316323 |
| send/33 | 3 | enc_string[]? | password_key_0x44332211_loop | inferred | 0x00561394 L316329 |
| send/33 | 4 | string[]? | extra_string_1_loop | unknown | 0x00561394 L316339 |
| send/33 | 5 | string[]? | extra_string_2_loop | unknown | 0x00561394 L316347 |
| send/33 | 6 | u8[]? | per_entry_flag_loop | unknown | 0x00561394 L316352 |
| send/34 | 0 | u8 | query_kind_0_id_1_ptid | inferred | 0x0049A5CA L138628=0 DescID / 0x0049A7F4 L138749=1 DescPTID |
| send/34 | 1 | string | query_value | inferred | L138629/L138750 ErrWrongId validation |
| send/35 | 0 | string | field_1 | unknown | 0x0049AB07 L138869-138872 |
| send/35 | 1 | string | field_2 | unknown | 0x0049AB07 L138874 |
| send/35 | 2 | string | field_3 | unknown | 0x0049AB07 L138876 |
| send/35 | 3 | string | arg_a2_string | unknown | 0x0049AB07 L138877 |
| send/35 | 4 | string | arg_a8_string | unknown | 0x0049AB07 L138878 |
| send/35 | 5 | u8 | flag | unknown | 0x0049AB07 L138880 |
| send/35 | 6 | string | field_7 | unknown | 0x0049AB07 L138887 |
| send/35 | 7 | string | field_8 | unknown | 0x0049AB07 L138888 |
| send/36 | 0 | string | account_id | inferred | 0x0049B6E4 L139449-139452 DescID L139530 |
| send/36 | 1 | string | new_password | inferred | 0x0049B6E4 L139454 DescPwd/DescPwdConfirm L139421/L139467 |
| send/36 | 2 | u8 | flag | unknown | 0x0049B6E4 L139456 |
| send/37 | 0 | u8 | constant_11 | proved | 0x00529AFB L269473-269475 |
| send/37 | 1 | u32 | constant_0 | proved | 0x00529AFB L269476 |
| send/38 | 0 | u8 | object_field_8 | unknown | 0x00529D8E L269623-269626 *(this+8) |
| send/38 | 1 | u8 | computed_value_v2 | unknown | 0x00529D8E L269627 |
| send/38 | 2 | string? | conditional_string | unknown | 0x00529D8E L269635 |
| send/38 | 3 | u32? | conditional_value | unknown | 0x00529D8E L269639 |
| send/38 | 4 | u8 | object_field_28 | unknown | 0x00529D8E L269644 *(this+28) |
| send/38 | 5 | u32 | qmark_cache_adler | inferred | 0x00529D8E L269645 *(dword_92AAF4+8); qmark object adler compare L398215 |
| send/40 | 0 | u8 | constant_0 | proved | 0x004A29A1 L146632-146633 reset_57B68E |
| send/44 | 0 | u8 | quest_window_field_304 | unknown | 0x00551AE2 L302544-302546 CQuestWnd CannotQuestInShop |
| send/44 | 1 | u32 | quest_value | unknown | 0x00551AE2 L302547 |
| send/44 | 2 | u32 | constant_20 | proved | 0x00551AE2 L302548 n0x14 |
| send/46 | 0 | string | field_1 | unknown | 0x00495C32 L135215-135218 |
| send/46 | 1 | string | field_2 | unknown | 0x00495C32 L135229 |
| send/46 | 2 | string | field_3 | unknown | 0x00495C32 L135238 |
| send/46 | 3 | string | field_4 | unknown | 0x00495C32 L135241 |
| send/47 | 0 | string | real_name | inferred | 0x00493A3F L133547 EmptyRealName, L133618-133620 |
| send/47 | 1 | string | serial_number | inferred | 0x00493A3F L133580 InvaildSerialNo, L133621 |
| send/276 | - | (none) | signal/no-field | proved | sub_594353 L362613 no-field request via sub_5AA68F queue; adler compare in same function |
| send/278 | - | (none) | signal/no-field | proved | sub_59449A L362675 no-field request via sub_5AA68F queue; adler compare in same function |
| send/281 | - | (none) | signal/no-field | proved | sub_5943FB L362644 no-field request via sub_5AA68F queue; adler compare in same function |
| recv/0 | 0 | u8 | opcode_must_be_0 | proved | 0x005D86DD L426152 sub_6977E0==0 |
| recv/0 | 1 | i16 | min_supported_version | inferred | 0x005D86DD L426154 *a3; caller compares local<=v34[0] L386016, patch from v25=local L386030 |
| recv/0 | 2 | i16 | latest_version_or_error_-1_-2 | proved | 0x005D86DD L426155 *a4; -1/-2 error L426158/L385802; patch %03d L385960-385965; local version sub_5A9E45 L383070-383082 |
| recv/0 | 3 | u32 | header_key_k | proved | 0x005D86DD L426156/L426193 socket slot+32 setHeaderKey |
| recv/0 | 4 | string | patch_directory_or_message | inferred | 0x005D86DD L426157; caller sub_5DA458 L385820 and patcher arg L385999/L386011 |
| recv/0 | 5 | u8? | has_extra_block_must_be_1 | proved | 0x005D86DD L426160 only if latest not -1/-2 |
| recv/0 | 6 | u8? | discarded_byte | unknown | 0x005D86DD L426162 read and ignored |
| recv/0 | 7 | string? | pack_base_path | inferred | 0x005D86DD L426163-426168 sub_5DC4A7 formats %s/%03d/ path L429637-429652 |
| recv/0 | 8 | u32? | fxdynimg_cache_version | proved | 0x005D86DD L426169-426170 sub_49E1BE sets dword_92AAF8[2] L141982-141986, later send0 field1 |
| recv/0 | 9 | u8? | config_byte_1_region_flag4 | unknown | 0x005D86DD L426172-426175 sub_5CDBD9(4) dword_9299F0[93] |
| recv/0 | 10 | u8? | config_byte_2_region_flag4 | unknown | 0x005D86DD L426177 dword_9299F0[94] |
| recv/0 | 11 | u8? | config_byte_3_region_flag4 | unknown | 0x005D86DD L426179 dword_9299F0[95] |
| recv/0 | 12 | u8? | need_patch_flag | inferred | 0x005D86DD L426181-426183 *a6=v11!=0; caller patch branch L385826 |
| recv/0 | 13 | i16? | connect_elapsed_threshold_feature5 | inferred | 0x005D86DD L426184-426185 sub_5CEA88(5) word257; caller compares elapsed L385808-385813 |
| recv/0 | 0 | i16 | discarded_1 | unknown | 0x0052A23C L269876 via CStage vtable+180=0x004B9CE2 L167506-167511 (PE vtable read) |
| recv/0 | 1 | i16 | discarded_2 | unknown | 0x0052A23C L269877 |
| recv/0 | 2 | u32 | new_header_key_k | inferred | 0x0052A23C L269878/L269886 socket slot+32 setHeaderKey |
| recv/0 | 3 | string | discarded_string | unknown | 0x0052A23C L269879 read, unused |
| recv/0 | 4 | u8 | magic_must_be_11 | proved | 0x0052A23C L269880 ==11 then setDegree(3) L269887 and send38 L269888 |
| recv/1 | 0 | u8 | has_multisvr_update | proved | 0x005D7E8E L425704 ==0 no blob; region68 branch L425668 ==1 |
| recv/1 | 1 | smartstream_blob? | multisvr_ssd_blob | proved | 0x005D7E8E L425672/L425713 sub_697660, parse sub_5D782C, cache multisvr.ssd L425676/L425723 |
| recv/1 | 2 | u8? | has_multisvrn_update_region68 | proved | 0x005D7E8E L425666 sub_5CDBD9(68), L425688 |
| recv/1 | 3 | smartstream_blob? | multisvrn_ssd_blob_region68 | proved | 0x005D7E8E L425692-425696 sub_5D79AE, cache multisvrn.ssd |
| recv/1 | 4 | u8? | trailing_byte_feature4_in_sync_flow | unknown | 0x005A1E40 L375919-375920 read after delegate if sub_5CDBF2(4), stored account[828] |
| recv/2 | 0 | u8 | has_update | proved | 0x005D00B9 L419206 ==0 return |
| recv/2 | 1 | smartstream_blob? | csysstr_blob | proved | 0x005D00B9 L419210-419212 sub_697660, CStringMan parse sub_5CFE6C, cache update sub_5C86EF |
| recv/4 | 0 | u8 | result_0_ok_1_not_registered_2_already_3_unknown_4_forbidden_5_new_user | proved | 0x00567400 L321112-321151 branches + ErrLogin* strings; china 0x00563721 L318165 similar + ErrWrongReservedPwd |
| recv/4 | 1 | u8+u8? | feature6_pair_on_success | unknown | 0x00567400 L321391-321396 sub_5CEA88(6) stored j+1740/j+1743 |
| recv/4 | 2 | i16? | success_field_1 | unknown | 0x00566E08 L320829 sub_5D9EE9(dword_9299F0) |
| recv/4 | 3 | u8? | success_player_count_must_match_sent | proved | 0x00566E08 L320832-320834 ==sub_5D949D else ErrLoginUnknown |
| recv/4 | 4 | record[]? | per_player_success_record_u32_u32_u32_u32_string_u8_u32_string_u32_u8_i16_u8_u8_u8_u32_i16 | inferred | 0x00566E08 L320897-320954 setters into account/player objects; china variant L318468-318543 differs |
| recv/4 | 5 | u8? | tail_config_1 | unknown | 0x00566E08 L320977 dword_9299F0[72] |
| recv/4 | 6 | u8? | tail_config_2 | unknown | 0x00566E08 L320979 dword_9299F0[73] |
| recv/4 | 7 | u8? | tail_config_3 | unknown | 0x00566E08 L320981-320982 |
| recv/4 | 8 | u8? | tail_config_4 | unknown | 0x00566E08 L320984 byte+368 |
| recv/4 | 9 | i16? | tail_config_5 | unknown | 0x00566E08 L320986 word256 |
| recv/4 | 10 | u8? | tail_config_6 | unknown | 0x00566E08 L320989 dword_9299F0[167] |
| recv/4 | 11 | u8? | tail_config_7_region_flag1 | unknown | 0x00566E08 L320990-320993 sub_5CDBF2(1) dword_9299F0[168] |
| recv/4 | 12 | blob? | feature9_tail_sub_5CC5C1 | unknown | 0x00566E08 L321008-321009 sub_5CEA88(9) sub_5D9F00->sub_5CC5C1 reads u32,u32,i16,u8,string,u8... L415715-415734 |
| recv/4 | 13 | u8+u16+u16? | forbidden_until_fields_result4 | inferred | 0x00567400 L321157-321159 discard u8, two u16 formatted into ErrLoginConnectionForbiddenUntil |
| recv/4 | 14 | u8+u8[]? | new_user_dialog_data_result5 | inferred | 0x00567400 L321130-321146 count + bytes to CNewUserDlgChina |
| recv/5 | 0 | u8 | result_code | inferred | 0x00566975 L320539 branches ErrInCheckingId/ErrAlreadyId L320550/L320581 |
| recv/5 | 1 | u8? | ok_flag_or_second_code | unknown | 0x00566975 L320611 read before ErrIdOk L320622 |
| recv/6 | 0 | u8 | result_code | inferred | 0x005690F0 L322588 ErrInRegisteringId/ErrAlreadyId L322599/L322629 |
| recv/6 | 1 | u8? | second_code_china_variant | unknown | china 0x00562B2C reads u8 only per extraction; login variant extraction u8 u8 |
| recv/7 | 0 | u8 | result_0_cannot_2_premium_4_version_5_inactive_11_checking_default_success | proved | 0x0056C0C8 L325089-325245 switch + Err* strings; session variant CantConnectChannel/ServerDisconneted |
| recv/7 | 1 | u8? | channel_type_success | proved | 0x0056C0C8 L325242 -> sub_5D828F facade+12 L425884 |
| recv/7 | 2 | u32? | channel_index_success_truncated_u16 | proved | 0x0056C0C8 L325243 (u16)cast -> facade+16, lookup sub_5D409A L425886 |
| recv/7 | 3 | u32? | channel_server_ipv4_host_order | proved | 0x0056C0C8 L325244 -> facade+24 L425887, connect htonl L425924 |
| recv/7 | 4 | i16? | channel_server_port | proved | 0x0056C0C8 L325245 -> facade+28 L425888, htons L425923; zero IP/port = ErrCannotConnect L325246 |
| recv/9 | 0 | u32 | dump_file_offset | inferred | 0x004B8D42 L166316-166322 sub_5D06FA(offset) seeks Crash_CA.dmp |
| recv/10 | 0 | u8 | has_update | proved | 0x005D3E91 L422289 !=0 blob, else load local channel2 cache L422306-422308 |
| recv/10 | 1 | smartstream_blob? | channel2_ssd_blob | proved | 0x005D3E91 L422291-422295 parse CChannelCache sub_5D3D3F, write channel2_??.ssd; then CChannelInfo fill 0x005D42CF L422554-422613 |
| recv/11 | 0 | string | notice_or_url_string | unknown | 0x00567B0F L321440 -> sub_5A272A L321445 with three u16 |
| recv/11 | 1 | u16 | config_value_1 | unknown | 0x00567B0F L321442 |
| recv/11 | 2 | u16 | config_value_2 | unknown | 0x00567B0F L321443 |
| recv/11 | 3 | i16 | config_value_3 | unknown | 0x00567B0F L321444 |
| recv/11 | 4 | u8? | feature17_mode_1_strings_2_u16 | inferred | 0x00567B0F L321448-321475 sub_5CEA88(17) |
| recv/11 | 5 | string+string? | feature17_mode1_pair | unknown | 0x00567B0F L321454-321465 sub_5B9A4B/sub_5B9A83 |
| recv/11 | 6 | u16? | feature17_mode2_value | unknown | 0x00567B0F L321473-321474 sub_5B9972 |
| recv/11 | 7 | u16 | entry_count | proved | 0x00567B0F L321479 loop count |
| recv/11 | 8 | u8+u8+string[] | entries_discard_key_text | inferred | 0x00567B0F L321484-321491 sub_5A9074(dword_92E2F4,key,text) |
| recv/11 | 9 | i16 | trailing_discard | unknown | 0x00567B0F L321496 read ignored |
| recv/12 | 0 | u16 | channel_count_must_match_cache | proved | 0x00565E9A L319934-319936 ==CChannelInfo count; CStage variant 0x005D4139 L422470-422472 |
| recv/12 | 1 | i16[] | per_channel_status_truncated_char | inferred | 0x00565E9A L319944-319945 sub_5D4025 stores char at channel+6149+3*i L422388-422392 |
| recv/13 | 0 | u8? | state_byte_feature22_only | unknown | 0x004B96B1 L167158-167163 read only if sub_5CEA88(22), sub_5A5A92; always sub_5AAA5C(11) stage change L167163 |
| recv/14 | - | (none) | signal/no-field | proved | CStage dispatch L171248-171251; PE vtable read + objdump 0x004B8D5C ret $0x4 |
| recv/15 | - | (none) | signal/no-field | proved | CSelectServer dispatch L325920-325922; 0x0056C786 L325336-325380; lobby variant same opcode empty extraction |
| recv/16 | 0 | u8 | player_index | inferred | 0x004BB82A L169197 -> sub_5ED2DC/2F2/522 setters |
| recv/16 | 1 | i8 | player_field_a | unknown | 0x004BB82A L169198 sub_5ED2DC |
| recv/16 | 2 | u32 | player_field_b | unknown | 0x004BB82A L169199 sub_5ED2F2 |
| recv/16 | 3 | u32 | player_field_c | unknown | 0x004BB82A L169200 sub_5ED522 |
| recv/16 | 4 | u32 | fxstock_adler | proved | 0x004BB82A L169204-169207 sub_594353 compare/send276 |
| recv/16 | 5 | u32 | stringtable_adler | proved | 0x004BB82A L169205-169209 sub_59449A compare/send278 |
| recv/16 | 6 | u32 | packagemap_adler | proved | 0x004BB82A L169206-169208 sub_5943FB compare/send281 |
| recv/16 | 7 | string | global_string_dword_971D10 | unknown | 0x004BB82A L169212-169216 |
| recv/16 | 8 | u8+smartstream_blob? | qmark_update_feature23 | proved | 0x004BB82A L169217-169222 sub_5CEA88(23); blob -> qmarksfn.ssd 0x005B988A L398202-398235 |
| recv/16 | 9 | i32 | tail_entry_count_signed | proved | 0x005935DC L361935 i_1>0 loop |
| recv/16 | 10 | u8+u32+string[] | tail_entries_index_value_text | unknown | 0x005935DC L361945-361953 array stride 28 at CShopItemMan+168 |
| recv/17 | - | (none) | signal/no-field | proved | CStage dispatch L171240-171242; 0x004B96E5 L167166-167172 |
| recv/18 | 0 | u32 | echoed_client_time | inferred | CStage L171226 v9 -> sub_5AA025 RTT=now-v9 L383241-383256 |
| recv/18 | 1 | u32 | server_time_or_value | unknown | CStage L171227 v10 -> vtable+196 handler L171229 |
| recv/19 | 0 | u8 | field_1 | unknown | extraction CStage L171286-171289 delegate vtable+220=0x004BA3BA |
| recv/19 | 1 | u16 | field_2 | unknown | same |
| recv/19 | 2 | u8 | field_3 | unknown | same |
| recv/19 | 3 | u32 | field_4 | unknown | same |
| recv/19 | 4 | u8 | field_5 | unknown | same |
| recv/19 | 5 | u8 | field_6 | unknown | same |
| recv/19 | 6 | u32 | field_7 | unknown | same |
| recv/19 | 7 | u32 | field_8 | unknown | same |
| recv/19 | 8 | u8 | field_9 | unknown | same |
| recv/19 | 9 | u32 | field_10 | unknown | same |
| recv/19 | 10 | u8 | field_11 | unknown | same |
| recv/19 | 11 | u16 | field_12 | unknown | same |
| recv/19 | 12 | u8 | field_13 | unknown | same |
| recv/19 | 13 | u8 | field_14 | unknown | same |
| recv/19 | 14 | string | field_15 | unknown | same |
| recv/19 | 15 | u8 | field_16 | unknown | same |
| recv/19 | 16 | u8 | field_17 | unknown | same |
| recv/20 | 0 | u8 | address_count | proved | 0x004B9D2B L167540-167543 loop, cap stored 10 L167547 |
| recv/20 | 1 | u32+i16[] | ipv4_and_port_entries | inferred | 0x004B9D2B L167545-167548 sub_49F113(dword_92A1BC) list used for connect attempts 0x005AD559 L386261-386276 |
| recv/22 | 0 | u8 | alert_kind | unknown | 0x004BB98F L169258 |
| recv/22 | 1 | u32 | value | unknown | 0x004BB98F L169263 |
| recv/22 | 2 | string | message_or_name | unknown | 0x004BB98F L169291 AlertLosingChannelConnection_Ladder L169267 |
| recv/40 | 0 | smartstream_blob | notice_blob_client_noticemsg | inferred | 0x005643A0 L318663 sub_697660, Client_NoticeMsg L318666 |
| recv/41 | 0 | u8 | count | proved | 0x0055FB0B L314852 loop |
| recv/41 | 1 | u8+u32[] | entries_type_value | unknown | 0x0055FB0B L314862-314863 |
| recv/42 | 0 | u8 | mode | unknown | 0x00561394 L316259 |
| recv/42 | 1 | u16 | count_or_value_1024 | unknown | 0x00561394 L316260 |
| recv/42 | 2 | u8 | flag | unknown | 0x00561394 L316276 |
| recv/43 | 0 | u8 | discarded_byte | unknown | 0x00561689 L316370-316374 read ignored, sub_561140(1203) UI |
| recv/44 | 0 | u8 | result_code | inferred | 0x00562D42 L317578 ErrInCheckingId/ErrAlreadyId/ErrIdOk |
| recv/44 | 1 | u8? | ok_flag | unknown | 0x00562D42 L317648 |
| recv/45 | 0 | u8 | result_code | inferred | 0x00562F8E L317723 ErrorAddSSN/ErrInRegisteringId/ErrAlreadyId |
| recv/46 | 0 | u8 | result_code_minus_1_branch | unknown | 0x00563359 L317907 |
| recv/46 | 1 | string? | string_1_conditional | unknown | 0x00563359 L317981 |
| recv/46 | 2 | string? | string_2_conditional | unknown | 0x00563359 L317982 |
| recv/46 | 3 | string? | string_3_conditional | unknown | 0x00563359 L317983 |
| recv/52 | 0 | u32 | player_index | inferred | 0x004B9D05 L167526 -> sub_5ED3F2(n0xB,v1,v2) same setter as login record field |
| recv/52 | 1 | u32 | value_truncated_char | unknown | 0x004B9D05 L167527 char v2 |
| recv/53 | 0 | u8 | has_update | proved | 0x005C8BE3 L412185 !=0 blob; else load local cache this+11 L412198-412203 |
| recv/53 | 1 | smartstream_blob? | curse_filter_blob | proved | 0x005C8BE3 L412189-412191 sub_697660, CCurseFilter parse sub_5C89D7 + cache sub_5C86EF |
| recv/55 | - | (none) | signal/no-field | proved | CStage dispatch L171341-171349 |
| recv/59 | 0 | u8 | discarded_code | unknown | 0x00565F02 L319967 read ignored |
| recv/59 | 1 | string | error_message_text | proved | 0x00565F02 L319968-319985 shown in dialog |
| recv/60 | 0 | u32 | field_1 | unknown | 0x005C578E L408730 via sub_5D9F0B L427396-427400 |
| recv/60 | 1 | u32 | field_2 | unknown | 0x005C578E L408737 |
| recv/60 | 2 | string | field_3 | unknown | 0x005C578E L408738 |
| recv/61 | 0 | u8 | result_code | inferred | 0x00567CCD L321546 NCFailed/NCPWNotMatch/NCNotExistUser strings |
| recv/61 | 1 | string? | conditional_string_1 | unknown | 0x00567CCD L321650 |
| recv/61 | 2 | string? | conditional_string_2 | unknown | 0x00567CCD L321652 ShowPasswd L321657 |
| recv/62 | 0 | u8 | result_nonzero_is_error | inferred | 0x00494079 L133883 ErrorCheckSSN L133890; CCheckSSNManager singleton |
| recv/75 | 0 | u32 | session_field_1 | unknown | 0x004B94A6 L167033 sub_5D9F0B reads u32,u32,string (see recv60) |
| recv/75 | 1 | u32 | session_field_2 | unknown | same |
| recv/75 | 2 | string | session_string | unknown | same |
| recv/76 | 0 | u32 | channel2_cache_adler_echo | proved | 0x004B945F L167011 compare sub_5D3C81 L167012-167013; match loads cache sub_5D42CF + relookup sub_5D82C4 |
| recv/189 | 0 | u8 | has_update | proved | 0x0049E093 L141925 ==0 return |
| recv/189 | 1 | smartstream_blob? | fxdynimginfo_ssd_blob | proved | 0x0049E093 L141929-141939 sub_697660 parse sub_49DF97, write fxdynimginfo.ssd |
| recv/193 | 0 | smartstream_blob | fxstock_blob_u16_count_shopitem_records | proved | 0x004B95B0 L167092-167095 sub_697660 -> sub_593FF6; count u16 L362432, ShopItem record sub_588ED2 L351770-351845, cache fxstock.ini L362442 |
| recv/200 | 0 | smartstream_blob | stringtable_blob_u16_count_u32_id_string_records | proved | 0x004B95F7 L167106-167109 sub_697660 -> sub_594136 L362484-362541 count u16, u32 id+string map, cache stringtable.ini |
| recv/210 | 0 | smartstream_blob | packagemap_blob_u16_count_4xu32_records | proved | 0x004B966A L167144-167147 sub_697660 -> sub_59426D L362543-362586; record 4xu32 sub_5886A9 L351285-351293, cache packagemap.ini |
| recv/281 | - | (none) | signal/no-field | proved | CStage dispatch L171079-171081; 0x004B8F3F L166419-166434 |

## 9. 未解清單（靜態上限內）

1. **條件版面組態**：地區/功能 flag 組合無法由 client 靜態證明 server 啟用值；中國版與韓版/國際版 handler 版面並存於同一 binary（recv 4/5/6 與 40–46、61、62），部署時須選定。
2. **登入尾欄**：send 2/11 的 `bytes[16]` + `u32` 生產者（`sub_65C2F0/sub_65C510`）無字串/RTTI，機器碼/權杖語意 unknown。
3. **每玩家紀錄與數值欄**：recv 4 成功紀錄 16 欄、ShopItem 數值欄、packagemap 後 3 欄、multisvr blob 內部紀錄、recv 11/16 尾 entries——setter/offset proved，名稱 unknown。
4. **Unknown opcode**：send 13/27/28/29/37/40/46、recv 13/43/52/55/60 等僅結構已知；send 31 無呼叫端、send 27 經次要 socket 送出，觸發條件不明。
5. **Hex-Rays 瑕疵**：多處 undefined variable（recv 1 後 u8 條件、Connect flag!=1 時 need-patch 未寫、send 4 抽取串接多分支）已在 JSON open_questions 標註，結論保留此不確定性。
6. **General channel**：結論為「無證據存在」，非「證明不存在」。
7. **配對 inferred 者**：send 3→recv 5、send 9→recv 10/76、send 14→recv 18、send 47→recv 62 等無程式碼直接引用，靠字串/值來源對應。

## 10. 未來升級信心需要什麼（外部證據，僅記載）

以下不是目前工作的前置條件；現有結論基於靜態證據的誠實上限。

- 執行期封包擷取：驗證 general channel framing/degree 是否與 game 不同、條件欄位實際版面、配對 inferred 者的時序、send 0 同步與選服先後、佇列送出（276/278/281）flush 時機。
- IDA 追 `dword_975868`（general creator 表）寫入者與 send 27/28/29/31 呼叫端 xref，確認 dead code 或 vtable-only。
- pack/快取樣本（fxstock.ini、stringtable.ini、packagemap.ini、multisvr.ssd 等）：對照 blob 欄位值域，命名 ShopItem/packagemap/multisvr 數值欄。
- 其他地區版本 client 對照：分離地區 flag 與功能 flag 的實際組合、中國版專屬流程（recv 40–43、send 32/33）。
- 動態除錯：登入尾欄生產者輸入輸出、recv 4 每玩家欄位在 UI 的顯示位置。

## 11. 交付對照

- 本文件：`docs/families/01-login-connect-channel-tables.md`
- 證據索引：`evidence/semantics-01-login.md`
- 機器可讀：`analysis/semantics_01_login.json`（78 entries；逐 opcode/逐欄位表由同一資料源生成，數字一致）
