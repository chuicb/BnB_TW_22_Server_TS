# 05 — 聊天／好友／公會／訊息／檢舉／封鎖

> 範圍：主 socket 相關 opcode（send 25 + recv 30 = 55）＋ nmco3.dll／NM 邊界。
> 只用現有檔案靜態分析（`CA.exe` + `CA.exe_0_y06j.c` 714,339 行）；不寫 Server。
> 信心分級 proved／inferred／unknown；inference 不寫成事實。逐欄位 VA+行號見
> `analysis/semantics_05_chat.json`，證據索引見 `evidence/semantics-05-chat.md`。
> 字串格式（u16 長度、無 NUL、>0x7FFF 靜默變空、編碼推測 CP949 未證明）見 docs/02 §3；
> 本家族所有 string 欄位皆同此格式，編碼一律 **inferred**。

## 0. 量化（不灌水）

| 項目 | proved | inferred | unknown | 總數 |
|---|---:|---:|---:|---:|
| opcode 名稱 | 1（recv70 `PUserInfoResult` RTTI） | 42 | 12 | 55 |
| opcode 語意 | 0 | 47 | 8 | 55 |
| 欄位 | 4 | 85 | 35 | 124 |

靜態上限：欄位「型別與順序」多為 proved 結構（寫入/讀取站點直接可見），但
「名稱/用途」幾乎全靠 UI 字串、呼叫脈絡、配對推論，故語意 proved = 0 是誠實結果，
不是漏做。未來升級信心需要什麼見 §7（僅記錄，不作目前前置條件）。

## 1. 流程（Mermaid）

```mermaid
flowchart TD
  subgraph MAIN["主 socket（本文件 opcode）"]
    A["聊天輸入 0x004AD598"] -->|"send16 一般 / send20 密語 / send97 alt"| S1["Server"]
    A2["房間/遊戲聊天"] -->|"send22 slot+text"| S1
    S1 -->|"recv21 顯示（條件第二字串）/ recv23 密語 / recv24 失敗"| UI["CChatStage 聊天視窗"]
    S1 -->|"recv77 廣播 / recv49,28,249,264 公告"| UI
    INV["邀請 send21"] --> S1 -->|"recv25 邀請"| ACC["接受 send76"] --> S1
    BAN["房間封鎖 send91"] --> S1 -->|"recv110 投票 / recv111 結果 / recv103 踢出"| UI
    SMS["CSmsDlg send297/298/299/300"] --> S1 -->|"recv242 結果 / 243 列表 / 244,245 刪除"| SMS
    EMB["公會徽章 send27 alt-socket / send28"] --> S1 -->|"recv33 徽章 I16"| CACHE["徽章快取"]
  end
  subgraph NM["NM 路徑（非主 socket opcode，見 §3）"]
    NUI["CNMClientDlg 好友/聊天室 UI"] -->|"nmco3.dll 25 imports"| DLL["nmco3.dll（外部）"]
    DLL -->|"callback 碼 0-6,99,100"| NUI
  end
  LOCAL["忽略/黑名單：本機 registry，無封包"] -.-> UI
```

## 2. 配對表（配對本身多為 inferred；echo 結構者標明）

| 請求（send） | 回應（recv） | 配對依據 | 信心 |
|---|---|---|---|
| 16 聊天 / 22 房間聊天 | 21 顯示 | 顯示格式、忽略過濾、密語 log 擷取 | inferred |
| 20 密語 | 23 密語顯示、24 失敗 | 目標欄位 this+1959 互寫、NotInSameChannel | inferred |
| 21 邀請 | 25 邀請收到 → 76 接受 | room_no/key 欄位對應、ReceiveInvite | inferred |
| 27/28 徽章請求 | 33 徽章資料 | guild_id+version 對應、快取寫入 sub_59D0D4 | inferred |
| 66 使用者資訊查詢 | 70 PUserInfoResult | 名稱 proved、配對靠查詢 UI | 名稱 proved／配對 inferred |
| 68 查位置 | 71 位置結果 | /where slash、location_kind switch | inferred |
| 70 交易詢問/回應 | 73 交易詢問/結果 | AskEx* 字串群、case0 自動拒絕回 send70 | inferred |
| 72 喇叭廣播 | 77 廣播顯示 | speaker 道具消耗、admin 前綴檢查 | inferred |
| 91 封鎖請求 | 110 投票、111 結果、103 踢出 | SureToBan/BanAgree/BanUser 字串鏈 | inferred |
| 92 封鎖投票 | （回應 110） | u32 vote_id 原樣 echo L161463→L161520 | 結構 proved |
| 94 房名 | 114 房名變更 | 22 byte 上限兩端一致 | inferred |
| 105 管理員限制 | 185 限制通知 | 天數/永久欄位對應 | inferred |
| 297 SMS 送出 | 242 結果碼 10-17 | MessageSuccess/WrongIDForSMS 等 | inferred |
| 298 SMS 列表 | 243 列表 | count/20 上限、80-byte 記錄 | inferred |
| 299/300 SMS 刪除 | 244/245（何者對何者 unknown） | 讀後刷新 send298 | inferred |
| 322 對話框回覆 | 287 提示（先到） | 同函數序列 L159420-159443 | 序列 proved／語意 unknown |

## 3. nmco3.dll 邊界專節（Q9 靜態結論）

三條彼此獨立的路徑，不可混為一談：

### 3.1 nmco3.dll（外部 DLL，遊戲實際使用）— proved 邊界
- PE imports：`nmco3.dll` 共 **25** 個具名 import（objdump -p，FirstThunk 0x3A2080），
  全部在遊戲 NM UI 層（VA 0x5Dxxxx-0x5Exxxx）有呼叫站，包裝函數如
  `NMCOConfirmAddFriend` L431209、`NMCOBlockUser` L431238、`NMCOAddNewFriend` L433732、
  `NMCSSendChatMessage` L434129、`NMCOGetFriendList` L435815。
- 初始化：`NMCOInitWithMultiServer(2, 0x01090001, "CA_NM", …)` L434229-434231 +
  `NMCORegisterCallbackMessage` L434233。好友增刪/確認/封鎖、好友名單/狀態/位置、
  聊天 session、GS 邀請/成員名單全走此路，**不在主 socket opcode 空間內**。
- Callback 分派 `sub_5E2BAF` L435900 起：碼 1=好友名單刷新、2=server message
  （`NMCOGetServerMessage` L436058）、4=加好友確認（`NMCOGetAddFriendConfirmMessage`
  L436035）、5=狀態、6=GS session 建立、99=登出清除、100=DisconnectMSGServer。
  碼 0/3 語意 unknown（decompiler 優化掉比較，L436100 註記）。
- 靜態上限：DLL 內部 wire protocol、伺服器位址、好友資料結構**無法**由 CA.exe 證明。

### 3.2 靜態連結 NM 程式庫（CA.exe 內，幾乎未被遊戲呼叫）— proved
- RTTI 有 196 個 `CNM*Func/Event` 類別（好友分類/備註、公會名單/線上/公會聊天、
  Note 信件、Report 檢舉、Rejected 黑名單、聊天室 CR/CS/GS…），序列化類別在
  VA 0x403000-0x42xxxx，經 `nmcogame.dll` 動態載入的 `NMCO_CallNMFunc`
  （L22687，`sub_416740`）送出；另有 `NMCO_SetUseFriendModuleOption` 等動態函數。
- 但遊戲程式（VA ≥ 0x430000）直接呼叫其 wrapper 者僅 2 個
  （`CNMGetMyVirtualUserListFunc`、`CNMGSGetMemberListFunc`，呼叫站 L51864/L51917）。
  其餘（如 `CNMSendReportMsgFunc` L23421、`CNMBlockFriendFunc` L23313、
  `CNMSendGuildChatMessageFunc`、`CNMGetMyGuildListFunc`）**無遊戲呼叫站**：
  函式庫存在 ≠ 功能啟用，不可據此宣稱檢舉/公會聊天已實作。
- 例外交叉：主 socket recv246（新信指示）驅動 NM UI 信件圖示 L436675-436683，
  是主 socket → NM UI 的單向通知，不代表信件內容走主 socket。

### 3.3 主 socket（本文件 55 opcode）與本機功能
- 公會：主 socket 只有徽章（27/28/33）、公會大廳/準備舞台的一般聊天邀請
  （send21/22/94 在 CPrepareStageGuild）、recv87 未解名單；**公會建立/加入/成員
  管理在主 socket 無 opcode 證據**，疑屬 NM 路徑（CNMGetGuildList/
  MonitorGuildOnlineInfo/JoinToDefaultGuildChatRoom 類別存在但未被遊戲呼叫，
  故連 NM 路徑是否啟用亦 unknown）。
- 好友：主 socket 無好友增刪/名單 opcode；僅使用者資訊查詢 66→70、查位置 68→71。
- 檢舉：主 socket 無；僅靜態庫 `CNMSendReportMsgFunc` 且未被呼叫 → **本 build
  檢舉功能靜態證據為無**。send322 形似對話框回覆但類別未識別，不可標為檢舉。
- 封鎖/黑名單分三種：(a) 聊天忽略名單純本機（registry
  `%sDeny%dWhisperId%d` L373850、容量檢查 FullIgnoreList L155139，**無封包**）；
  (b) NM 好友封鎖 `NMCOBlockUser`；(c) 房間封鎖投票 91/92/103/110/111/116（主 socket）。
  帳號封鎖通知 recv191（hack）、185（限制）、184（管理員）為 server push。

## 4. 逐 opcode／欄位表

完整逐欄位（index/type/name/confidence/evidence VA+行號）見 JSON；下表為摘要，
欄位型別順序為靜態可見事實，名稱信心見 JSON。

### 4.1 Send（25）

| op | channel | 名稱（信心） | 欄位 |
|---:|---|---|---|
| 13 | general候選 | lobby_refresh_unknown (unknown) | （空） |
| 16 | general候選 | chat_message (inferred) | string text |
| 20 | general候選 | whisper (inferred) | string recipient, string text |
| 21 | general候選 | invite_user (inferred) | u16 room, u32 key, string invitee, u8 kind?（條件） |
| 22 | general候選 | room/game chat (inferred) | u8 slot, string text |
| 27 | general候選 | guild_emblem_request_alt_socket (inferred) | u32 guild, u16 version |
| 28 | general候選 | guild_emblem_request_or_ack (unknown) | u32 guild, u16 version |
| 66 | game候選 | user_info_query (inferred) | string id, u8 kind, u8 extra?（條件） |
| 68 | game候選 | where_query (inferred) | string id |
| 70 | game候選 | exchange_ask/respond (inferred) | u8 action, string id |
| 72 | game候選 | shout_speaker (inferred) | u8 type, u8 subtype, string text |
| 76 | game候選 | join_room (inferred) | u16 room, u32 key, u8, [string password locale條件], u8 count, u8[] |
| 91 | game候選 | room_ban_request (inferred) | u32 target_key, u8 mode |
| 92 | game候選 | room_ban_vote (inferred) | u32 vote_id, u8 agree |
| 94 | game候選 | set_room_title (inferred) | string title≤22B |
| 97 | game候選 | chat_alt_stage (unknown) | string text |
| 105 | game候選 | admin_restrict (inferred) | string id, u16 code1021-24, u8 days, string reason |
| 274 | game候選 | item_message (unknown) | u8, u8, u32, string |
| 297 | game候選 | sms_send (inferred) | string sender, string recipient, string text≤200B |
| 298 | game候選 | sms_list_request (inferred) | string own_id, u8 box |
| 299 | game候選 | sms_delete_one (inferred) | string own_id, u32 msg_id |
| 300 | game候選 | sms_delete_all (inferred) | string own_id |
| 302 | game候選 | pre_userinfo_signal (unknown) | （空） |
| 322 | game候選 | dialog_reply (unknown) | string own_id, string input |
| 337 | game候選 | slash_command_forward (inferred) | string command, string arg |

### 4.2 Recv（30）

| op | 名稱（信心） | 欄位 |
|---:|---|---|
| 13 | lobby_state_u8 (unknown) | u8（讀後丟棄） |
| 21 | chat_display (inferred) | string, [string 條件], u8 highlight |
| 23 | whisper_display (inferred) | string（server 預格式化） |
| 24 | whisper_failure (inferred) | u8 code, [string 僅 code==0] |
| 25 | invite_received (inferred) | u16, u32, string, [u8/string/u8 locale條件] |
| 28 | chat_notice (unknown) | string |
| 31 | event_list (inferred) | i16 count, string×count |
| 33 | guild_emblem_data (inferred) | u32 guild, u16 ver, u32 size, bytes[size] |
| 49 | system_notice (inferred) | string |
| 70 | PUserInfoResult (**proved**名) | typed payload（見 docs/04，不重複推導） |
| 71 | where_result (inferred) | u8 found, string id, u8 kind, u32 丟棄, u16 room, [string 條件] |
| 73 | exchange_ask/result (inferred) | u8 subtype0-9, 依 subtype: string／string+u8／i16+u32／空 |
| 77 | shout_display (inferred) | u8 kind, string |
| 87 | guild_prepare_list (unknown) | u32 count, (u32×3)×count |
| 103 | room_ban/kick (inferred) | u8 slot, u32 key, u8 source |
| 110 | ban_vote_request (inferred) | u32 vote_id, string target |
| 111 | ban_result (inferred) | u8 subtype, [string cases2/3/5] |
| 114 | room_title (inferred) | string |
| 116 | chief_ban_warning (inferred) | u8 kind, [u16 條件] |
| 184 | admin_control_room (inferred) | u8 code |
| 185 | user_restrict_notice (inferred) | i16 days, u8 eternal |
| 191 | hack_ban_notice (inferred) | u8 slot |
| 232 | two_u32 (unknown) | u32, u32 |
| 242 | sms_send_result (inferred) | u8 code10-17 |
| 243 | sms_list (inferred) | u8==15, u8 count, 條目(u32,string,string,u16×4,u8)×count |
| 244/245 | sms_delete_result (unknown) | u8（讀後丟棄） |
| 246 | new_mail_indicator (inferred) | u8 flag |
| 249 | colored_notice (inferred) | string, u32 fg_rgb, u32 bg_rgb |
| 264 | server_notice_localized (inferred) | u8, u8, string key/text, u8 is_key |

## 5. 空讀取／條件欄位／編碼陷阱（稽核重點）

- **空讀取≠空封包**：recv13/244/245 讀 u8 後丟棄；recv71 有 u32 讀後丟棄；
  recv26 在 CChatStage 無 handler、落回 CStage（docs/04 空序列為假象），本家族不收。
- **條件欄位**（固定版面解析必錯）：send21 第4欄、send66 第3欄、send76/recv25
  locale==128 尾欄、recv21 第二字串（"//" 前綴）、recv24 字串僅 code==0、
  recv73 依 subtype、recv111/116 依 subtype、recv243 首 u8≠15 整包忽略。
- **迴圈欄位**：recv31/87/243 與 send76 為 count+重複條目；docs/04 對 87 的
  「u32×4」只是一次迭代。
- **字串**：u16 長度、無 NUL、>0x7FFF 變空（docs/02 proved）；編碼 CP949 為
  inferred（admin 前綴 6-byte 比對 L153037 與 _mbs* 函數支持 MBCS，未證明 codepage）。
  recv23/21 為 server 預格式化整行，sender 不獨立成欄（靠 " : " 解析）。
- **同號不同向**：21/70/13 等 send/recv 同號語意不同，不可合併（docs/06）。

## 6. 未解（靜態上限內）

1. send13/97/274/302/322、recv13/28/87/232 語意 unknown（證據見 JSON open_questions）。
2. send27 的 alt-socket 連線身分；send28 是請求或 ack。
3. recv71 尾部條件版面、recv25 locale 尾欄精確語意、recv243 首 u8=15 含義。
4. 公會建立/加入/成員、好友名單/狀態、檢舉：主 socket 無證據；NM 是否啟用 unknown。
5. ChatToAll/ChatToOurTeam 切換無 wire 欄位證據（可能 server 以 stage 狀態判讀）。
6. slash 指令表（code 0-28，L706368 起）中未知指令經 send337 轉送的 server 指令集。

## 7. 未來升級信心需要什麼（僅記錄，非目前前置）

封包擷取可驗證配對與條件欄位觸發條件；nmco3.dll/nmcogame.dll 樣本可劃 NM wire
邊界；其他版本 client 可對照缺號。以上皆不影響本文件以現有檔案得出的結論與信心標級。
