# 證據索引：家族 01 登入 / Connect / 頻道 / 三表

來源：`CA.exe_0_y06j.c`（Hex-Rays 匯出，latin-1；行號 = 該檔行號）與 `CA.exe` PE 結構/objdump。VA 為 image VA（image base 0x400000）。逐欄位證據見 `analysis/semantics_01_login.json` 每欄 `evidence`；本檔按主題索引關鍵函數。

## Transport / 握手

| 主題 | VA | C 行號 | 證明 |
|---|---|---|---|
| CNetworkFacade::connect | 0x5D82E1 | L425904 | CClientSocket degree0、keys40/40、增量3/3、header常數102/192/231 |
| facade 目標設定 (type/index/ip/port) | 0x5D828F | L425882 | recv7 成功寫入 facade+12/+16/+24/+28 |
| Connect 回應等待 | 0x5D8B10 | L426310 | timeout 10s、100ms 輪詢、slot13 |
| Connect recv u8=0 handler | 0x5D86DD | L426131–426197 | 版本 i16×2、header key u32、string、flag條件段、setDegree(3) |
| 本機版本 | 0x5A9E45 | L383070 | 地區 flag 回傳 163/1/36/22/13/4/0 |
| 版本不符/patcher 流程 | 0x5ACB07 | L385715–386042 | 5 位址重試、地區 patch URL、NewPatcher.exe |
| 地區 bitmask 測試 | 0x5CDBD9 | L416984 | `a1 & *this` |
| 功能開關查詢 | 0x5CEA88 | L418167 | 經 sub_5CEA69 |
| 登入送出 (Game degree2) | 0x5D842A | — | CSendPacketBase(opcode,2)→socket slot20；CSendPacketConnect 零呼叫站點 |

## 登入認證 send

| opcode | VA | C 行號 | 證明 |
|---|---|---|---|
| send 2 | 0x5D8BD8 | L426350–426450 | count、enc id 0x11223344、enc pwd 0x44332211、地區flag2 blob、flag4 %06d、bytes[16]+u32 |
| send 2 呼叫端 | 0x5AA4C3 | L383621–383633 | sub_65C2F0/sub_65C510 尾欄生產者 |
| send 11 | 0x5D85A0 | L426065–426129 | "GI=" 組合字串、key 0xAABBCCDD |
| send 31 | 0x5D8494 | L426021–426063 | 無尾欄版，無呼叫端 |
| send 6 A/B/C | 0x5D8879/5D893D/5D8A3F | L426199–426308 | 明文 id + u32，variant 尾欄 |
| send 6 lobby 版 | 0x4C55BA | L177934–178071 | 頻道移動重送 |
| send 33 | 0x561394 | L316227–316368 | recv42 觸發，中國版 |
| send 10 | 0x567400 | L321318–321354 | ReqDisconn，無欄位 variant；中國版 L318383 帶 string |
| 帳號 getter 群 | 0x5D92A8 起 | L426664–427060 | id 5D92C8、pwd 5D9515、count 5D949D、數值 5D92A8/5D92F2、%06d 值 5D9752 |

## 登入結果 / 註冊 recv+send

| opcode | VA | C 行號 | 證明 |
|---|---|---|---|
| recv 4 分派 | 0x569420 | L322736–322799 | CLoginStage switch |
| recv 4 | 0x567400 | L321056–321418 | result 0–5、ErrLogin*、feature6 pair |
| recv 4 成功 | 0x566E08 | L320760–321055 | 每玩家紀錄、尾設定、send9、feature9 尾 |
| recv 4 中國版 | 0x563721 | L318069–318651 | ErrWrongReservedPwd、不同成功版面 |
| recv 5 / 44 | 0x566975 / 0x562D42 | L320514 / L317554 | ErrInCheckingId/ErrAlreadyId/ErrIdOk |
| recv 6 / 45 / 46 | 0x5690F0 / 0x562B2C / 0x563359 | L322563 / L317449 / L317870 | 註冊結果 |
| recv 11 | 0x567B0F | L321419–321502 | string+u16+u16+i16、feature17、entries、i16 丟棄 |
| recv 40–43 | 0x5643A0 / 0x5616A5 | L318652 / L316376 | 中國版公告 blob、次要 handler→send32/33 |
| recv 59 / 61 / 62 | 0x565F02 / 0x567CCD / 0x494079 | L319955 / L321503 / L133865 | 訊息對話框、NC* 字串、CCheckSSNManager |
| send 3 / 34 | 0x496AA6 / 0x49A5CA | L135876 / L138553 | DescID/DescPTID、ErrWrongId |
| send 4 | 0x496D15 | L136015–136206 | 條件版面（多分支，非固定序）；中國版 0x4985CD L137133 |
| send 35 / 36 / 46 / 47 | 0x49AB07 / 0x49B6E4 / 0x495C32 / 0x493A3F | L138842 / L139334 / L135197 / L133515 | 註冊表單/改密碼/四字串/實名序號字串 |

## 伺服器/頻道選擇

| opcode | VA | C 行號 | 證明 |
|---|---|---|---|
| send 5 | 0x56AF39 | L324900–325014 | type+index+feature6 u16、狀態=1 |
| recv 7 | 0x56C0C8 | L325014–325322 | result 碼、type/index/ip/port、重連+send6B、狀態=2 |
| recv 15 | 0x56C786 | L325336–325380 | GuildUserOnly signal |
| recv 52 | 0x4B9D05 | L167520–167530 | u32+u32→sub_5ED3F2 |
| send 9 | — | L167037/L318592/L320997 | channel2 adler sub_5D3C81 = CChannelCache+12035 (L422173) |
| recv 10 | 0x5D3E91 / 0x5D42CF | L422277 / L422554 | has_update+blob、channel2 快取、CChannelInfo 填充 |
| 頻道紀錄格式 | 0x5D3D3F | L422220–422275 | u16 count、string,u16,u8,u8,i16,u8,u8,u8,u8,u16,u16 |
| recv 12 | 0x565E9A / 0x5D4139 | L319926 / L422460 | u16 count 須等於本機、count×i16 |
| recv 76 / 75 / 60 | 0x4B945F / 0x4B94A6 | L167002 / L167025 | adler 確認；u32,u32,string 委派 sub_5D9F0B→sub_5C578E L408711 |
| recv 20 / 22 / 13 | 0x4B9D2B / 0x4BB98F / 0x4B96B1 | L167531 / L169237 / L167152 | 位址清單、AlertLosingChannelConnection_Ladder、feature22 u8 |
| CStage 分派 | 0x4BDBF5 | L170960–171349 | 小號與 game 同樹、recv55 落空 L171341 |

## 快取同步 send 0

| opcode | VA | C 行號 | 證明 |
|---|---|---|---|
| send 0 + 同步序列 | 0x5A1E40 | L375877–375941 | 4/5 個 adler、189→2→setDegree(3)→1→53、timeout/斷線 |
| 呼叫端 | 0x5A2B4F | L376540 | ErrCannotLogin/ErrLoginNoReply |
| recv 189 | 0x49E093 | L141914–141952 | has_update+blob→fxdynimginfo.ssd |
| recv 2 | 0x5D00B9 | L419200–419216 | has_update+blob csysstr、CStringMan |
| recv 1 | 0x5D7E8E | L425651–425740 | multisvr[/multisvrn 地區68] blob、快取檔名 |
| recv 53 | 0x5C8BE3 | L412179–412205 | has_update+blob CCurseFilter、成功回 2 |
| fxdynimg 版本欄 | 0x49E1BE / 0x49E167 | L141982 / L141956 | dword_92AAF8[2] 寫入/快取載入 |

## 三表同步

| 主題 | VA | C 行號 | 證明 |
|---|---|---|---|
| recv 16 觸發 | 0x4BB82A | L169180–169232 | 玩家欄+三 adler+string+feature23 qmark+尾 |
| 尾 entries | 0x5935DC | L361918–361956 | i32 count、u8+u32+string、stride 28 |
| fxstock 比對/send276 | 0x594353 | L362589–362616 | adler 相等讀快取、不等 send276 佇列 |
| packagemap 比對/send281 | 0x5943FB | L362644 | 同上 |
| stringtable 比對/send278 | 0x59449A | L362675 | 同上 |
| 本機 adler 載入 | 0x5892D6/589264/589348 | L351990/L351970/L352010 | fxstock/stringtable/packagemap .ini → this[36]/[38]/[40] |
| recv 193 fxstock blob | 0x4B95B0→0x593FF6 | L167086 / L362410 | u16 count、ShopItem 紀錄 sub_588ED2 L351770、寫 fxstock.ini |
| recv 200 stringtable blob | 0x4B95F7→0x594136 | L167100 / L362484 | u16 count、u32 id+string map |
| recv 210 packagemap blob | 0x4B966A→0x59426D | L167138 / L362543 | u16 count、4×u32 紀錄 sub_5886A9 L351285 |
| recv 281 signal | 0x4B8F3F | L166419–166434 | 不讀 packet、send332，與 packagemap 無關 |

## General channel / 空讀取 / 其他

| 主題 | VA | C 行號 | 證明 |
|---|---|---|---|
| general factory | 0x5AF34A | L388100 | creator 表 dword_975868 只有讀取 L388110、opcode0 回 null |
| 分派順序 | 0x5AF822 | L388465–388480 | general→game→stage、cursor reset |
| game 註冊 | — | L170612 / L237429 | 僅 70、183 對 dword_92E708 |
| recv 0 重握手 | 0x52A23C | L269864–269894 | i16,i16,u32 key,string,u8==11→setDegree(3)+send38 |
| recv 0 stage 委派 | vtable+180 | L167506 | CStage=0x4B9CE2、CGameStage=0x4EADB7 不讀（PE vtable 實讀） |
| recv 14 signal | 0x4B8D5C | — | objdump `ret 4`、所有 stage vtable+200 同值 |
| recv 17 signal | 0x4B96E5 | L167166 | 無 packet 參數、stage 變更 |
| send 7/8 crash | 0x5A885A / 0x5D06FA | L381927 / L419453 | CA_Crash_info.nfo、Crash_CA.dmp 分塊 |
| recv 9 offset | 0x4B8D42 | L166316 | sub_5D06FA(offset) |
| send 12 系統資訊 | 0x4C667A | L178821–178914 | CUserSystemInfoCollector、5 string+hash+elapsed |
| send 14 / recv 18 | 0x5AA9CC / 0x5AA025 | L383919 / L383232 | timeGetTime、RTT 三樣本平均 |
| send 13/16/20/21/22/44 | — | L172734/L156702/L156522/L163025/L74794/L302431 | signal/聊天/密語/邀請/頻道聊天/任務（跨家族） |
| send 27/28/29/37/38/40 | 0x59A700/0x59B5A2/0x46BABD/0x529AFB/0x529D8E/0x4A29A1 | L368610/L369630/L101508/L269440/L269609/L146623 | unknown 結構；27 經次要 socket |
