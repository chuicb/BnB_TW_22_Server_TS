# 09 — nmco3.dll 靜態分析（PE／exports／imports／字串／邊界驗證）

> 方法：純靜態、只讀。`scripts/parse_nmco3.py`（純 Python PE 解析，不載入/不執行 DLL）
> 輸出 `analysis/nmco3.json`；exports 數以 `objdump -p` 交叉確認。
> CA.exe 僅讀其 PE import table 做邊界核對。信心分級 proved／inferred／unknown。
> 前置結論：`docs/families/05-chat-friend-guild.md` §3（25 imports、好友/聊天 session/
> GS 邀請不在主 socket）——本文件以 nmco3.dll 本體驗證之。

## 1. PE 結構（proved）

| 項目 | 值 |
|---|---|
| 大小 | 458,752 bytes |
| SHA-256 | `000a46e5dc12fee9f82df25a9216009faafe6cbbd79b27a7b8c67a92a450b567` |
| MD5 | `8bd9b67d6b6c00bc7a34b67d4c674690` |
| 格式 | PE32 DLL、i386（0x14c）、GUI subsystem、ImageBase 0x10000000、Entry RVA 0x462b3 |
| Timestamp | 2008-05-21T03:39:58Z（linker 7.10，VS2003 世代） |
| 版本資源 | CompanyName Nexon、FileDescription "NexonMessenger Dynamic Link Library"、FileVersion 1.0.1.166、OriginalFilename NMCO.dll |
| PDB 路徑 | `d:\FxDev2\branches\Taiwan_200804\NMSource\Messenger\ClientDLL\Release_OtherGame\nmco3.pdb`（台版分支，2008-04） |

Sections（5）：

| 名稱 | VA | VirtualSize | RawSize | 特性 |
|---|---|---:|---:|---|
| .text | 0x1000 | 363,036 | 364,544 | code/exec/read |
| .rdata | 0x5a000 | 60,293 | 61,440 | read（imports/exports 在此） |
| .data | 0x69000 | 605,532 | 8,192 | read/write（虛擬遠大於檔案，inferred：大型 BSS/共享結構緩衝） |
| .rsrc | 0xfd000 | 880 | 4,096 | 版本資源 |
| .reloc | 0xfe000 | 16,108 | 16,384 | 重定位 |

Data directories 有值者：Export（0x67ae0/0x10a5）、Import（0x66b3c/0xa0）、
Resource、Debug、Base Relocation、IAT。無 TLS、無 delay-import、無簽章。

## 2. Imports（proved，共 7 DLL / 166 函式）

| DLL | 數 | 關鍵函式 |
|---|---:|---|
| KERNEL32.dll | 136 | CreateFileMappingA/MapViewOfFile、CreateEventA/OpenEventA/SetEvent/ResetEvent、CreateThread、CreateProcessA、LoadLibraryA/GetProcAddress、檔案 I/O、Heap/VirtualAlloc |
| USER32.dll | 10 | PostMessageA、MessageBoxA、GetForegroundWindow、wsprintfA、CharUpper/Lower |
| WININET.dll | 10 | InternetOpenA/InternetConnectA、HttpOpenRequestA/HttpSendRequestA、InternetReadFile |
| ADVAPI32.dll | 5 | RegOpenKeyExA/RegQueryValueExA/RegSetValueExA/RegCreateKeyExA/RegCloseKey |
| VERSION.dll | 3 | GetFileVersionInfoA/VerQueryValueA |
| SHELL32.dll | 1 | SHGetSpecialFolderPathA |
| SHLWAPI.dll | 1 | UrlEscapeA |

**無 WS2_32.dll / wsock32 任何 import**（見 §5 socket 證據）。

## 3. Exports（proved，144 個全具名、ordinal 1–144、無 forwarder）

依前綴分組（完整 ordinal/RVA 見 `analysis/nmco3.json`）：

- **NMCO（110）**：好友/分類/黑名單（AddNewFriend、ConfirmAddFriend、DeleteUser、
  BlockUser、GetFriendList/Info、AddNewCategory、ChangeCategoryName、DeleteCategory、
  MoveUserCategory、ChangeUserAlias、GetBlackList、SetUserToBlackList、FindUser、
  GetFindUserResult、DeleteFindUserResult）、聊天 session/聊天室（CreateChatSession、
  CreateMultiChatSession、AcceptSession、CreateChatRoom、JoinChatRoom）、
  登入/狀態（Init、InitWithMultiServer、Login、Logout、Logout2、CheckPwd、
  RegisterCallbackMessage、ResetCallbackMessage、GetServerMessage/2、GetServerIndex、
  ChangeMyInfo、SetStealthMode、GetMyStatus/Position/ScreenName/NickName/RealName/
  IdCode/LoginId/OID/Age/Sex/BirthDay/AreaCode/SchoolCode/MaskInfo/Emotion/ClubList/
  GameList/GameListSize、GetIdCodeFromIdx、GetUserInfo、AddToMyGame、DeleteFromMyGame、
  MoveMyGameItem、GetGameGroupList、GetRecommendGameList）、
  Note/信件/檢舉（SendNoteMsg、SendNoteExMsg、GetNoteBox、ProcessNote、
  GetUnreadNoteCount、GetUnreadMailCount、SetUnreadMailCount、**SendAccuseMsg**）、
  Avatar/下載/Patcher（DownloadAvatarImage、DownloadBannerImage、GetAvatarPath 等 8 個、
  DownloadPatcher、ExecutePatcher/2、DeletePatcher、PatchConMsg、ReInstallConMsg、
  ExecuteLauncher、StartStandAloneMessenger、IsStandAloneMode、OpenDlg）、
  設定/網域/URL（GetConfig、SetConfig、GetDomain、GetAndSetSADomain、GetURL/2、
  GetLoginDirectURL/2、GetCommonPath、GetMessengerPath、GetDllVersion、GetNMCOSrvVersion、
  Get/SetSessionVal、Get/SetDllSessionVal、GetMySessionKey、GetMyAvatarInfo、
  CreateFileUploadSession、CreateWBSession、SendRefreshMessage、SendStartStandAloneMsg、
  GetRequestSessionMessage、GetAddFriendConfirmMessage）
- **NMCR（12，聊天室）**：BanUser、ChangeRoomInfo、Close、GetChatMessage、
  GetChatRoomInfo、GetMemberList、GetMyInfo、HasWnd、InviteUser、
  RegisterCallbackMsg、ReleasePtr、SendChatMessage
- **NMCS（2，聊天 session）**：GetChatMessage、SendChatMessage
- **NMFS（11，檔案傳輸）**：SendFile、SendFileAgain、GetFile、CancelUpload/DownloadFile、
  GetUpload/DownloadFileEvents、Get/SetDownloadDir、RemoveUpload/DownloadFile
- **NMGS（6，GS 遊戲 session）**：GetInviteCandidateList、GetMemberList、GetSessionInfo、
  InviteUser、RegisterCallbackMsg、ResetCallbackAndWantClose
- **NMWS（3，白板）**：GetAssocSerialKey、GetWhiteBoardMsg、SendWhiteBoardMsg

## 4. 關鍵字串（ASCII 2,259 + UTF-16LE 42 萃取後分類；只列關鍵）

限制：非 ASCII 文字（推測 CP949/繁中 MBCS）未萃取，UI 訊息本文多不可見；
可見者以識別字、格式字串、英文錯誤為主。`sz*` 為內部字串表鍵名
（szAddRefuseMsg1–8、szAddToBlackListError1–3、szCategoryErrorMsg1–9、
szCAUserErrorMsg1–2、szAreaName1–16/Etc），本文不在 ASCII 範圍。

- **伺服器/IPC（無 IP、無 port 字串）**：`%s\ConMsg.exe`、`NMCOSrv.exe`、`%s\Patcher.exe`、
  `Global\_NexonMessengerSI_%s_`、`_NexonMessengerSI_%s_`、`_NMCO_Request_Event_%s_`、
  `_NMCO_Reply_Event_%s_`、`_NMCO_Callback_Event_%s_`、`_NMCO_KillConMsg_Event_%s_`、
  `_CONMSG_EVENT_%s_`、`_CONMSG_PATCH_EVENT_`、`CSLock_Event_`、`CONMSG_DOMAIN`、
  `_SWITCHDOMAIN_`、`@gamania.bnb`（台版網域）、`@nexonclub.com`、
  `"%s" -mode:%d -domain:%s`
- **錯誤**：`Cannot Execute NMCO Server! (Error Code = %d)`、
  `Cannot Open NMCO Server! (Error Code = %d)`、`NMCO Server Attach Error! (Error Code = %d)`、
  `Cannot create WatchEvent!`、`Cannot make WatchThread!`、`Session not initialized!`、
  `DOMAIN error`（其餘多為 STL/CRT runtime 訊息）
- **URL（全韓國 Nexon）**：`http://www.nexon.com`、`https://secure.nexon.com/nexon/index.html`、
  `download.nexon.co.kr/nxcom/common`、`ftp://download.nexon.co.kr/nxcom/ConMsg`、
  `file.nx.com`、`http://club.nexon.com/...clubserialno=%d`、`http://mail.nexon.com`、
  登入直連 `.../Login/LoginMes&redirect=%s&Key=%016I64X...&Domain=%s&id=%s`、
  `NexonHttpClient`（WININET 用途：下載 avatar/banner/patcher，inferred）
- **Registry/路徑**：`SOFTWARE\Nexon\ConMsg`、
  `Software\Nexon\ConMsg\{0AA7CFDC-D738-4798-89A1-01C5FB4CDEF1}\NoDownloadPatcher`、
  `SOFTWARE\Nexon\Nexon.com\Avatar`、`SOFTWARE\%s`、`\Nexon\ConMsg`、`\Nexon\Nexon.com\Avatar`、
  `C:\Program Files`、`ActiveX/Patcher/Patcher.exe`、`ActiveX/Patcher/GameInfo.bin`
- **協定/封包**：無 opcode/packet 格式字串；僅 session/callback/domain 概念字串與
  export 名稱本身。IPC wire 格式不在字串層可見（unknown）。

## 5. 與 CA.exe 邊界驗證

### 5.1 25 imports 完全對應（proved）

CA.exe PE import table 中 `nmco3.dll` 共 **25** 個具名 import，與 families/05 §3.1
記錄一致，且 **25/25 全部存在於 nmco3 exports**（腳本交叉核對）：

NMCOAddNewFriend(3)、NMCOBlockUser(5)、NMCOChangeMyInfo(7)、NMCOConfirmAddFriend(10)、
NMCOCreateChatSession(12)、NMCODeleteUser(20)、NMCOGetAddFriendConfirmMessage(28)、
NMCOGetFriendInfo(43)、NMCOGetFriendList(44)、NMCOGetIdCodeFromIdx(46)、
NMCOGetMyPosition(63)、NMCOGetMyScreenName(66)、NMCOGetMyStatus(69)、
NMCOGetServerMessage(75)、NMCOInitWithMultiServer(84)、NMCOLogin(87)、NMCOLogout(88)、
NMCORegisterCallbackMessage(97)、NMCSGetChatMessage(123)、NMCSSendChatMessage(124)、
NMGSGetInviteCandidateList(136)、NMGSGetMemberList(137)、NMGSInviteUser(139)、
NMGSRegisterCallbackMsg(140)、NMGSResetCallbackAndWantClose(141)。（括號為 ordinal）

其餘 **119 個 exports 未被 CA.exe 靜態 import**。注意：CA.exe 亦可能以
LoadLibrary/GetProcAddress 動態取得（families/05 §3.2 已證 nmcogame.dll 走動態載入），
故「未靜態 import」≠「絕對未用」；但 families/05 呼叫站分析顯示遊戲 NM UI 只用上述
25 個，兩證據一致（inferred 強）。

### 5.2 功能歸屬

| 功能 | 在 nmco3？ | CA.exe 使用？ | 結論 |
|---|---|---|---|
| 好友增刪/確認/名單/資訊/狀態/位置 | 是（NMCO*） | 是 | nmco3 路徑，proved（與 families/05 一致） |
| 聊天 session（1:1 訊息） | 是（CreateChatSession + NMCS*） | 是 | nmco3 路徑，proved |
| GS 邀請/成員/候選名單 | 是（NMGS*，6 中用 5） | 是 | nmco3 路徑，proved |
| 好友封鎖 | 是（NMCOBlockUser） | 是 | nmco3 路徑，proved |
| 黑名單/分類/別名/找人 | 是 | 否（未 import） | DLL 有、CA 未啟用（inferred） |
| 聊天室 NMCR/檔案 NMFS/白板 NMWS | 是 | 否 | DLL 有、CA 未啟用（inferred） |
| Note 信件/未讀信 | 是（SendNoteMsg/GetNoteBox…） | 否 | DLL 有、CA 未啟用；主 socket 僅 recv246 信件指示（families/05 §3.2） |
| 檢舉 | 是（**NMCOSendAccuseMsg**） | **否** | 本 build 檢舉未啟用——補強 families/05 §3.3「檢舉靜態證據為無」：連 nmco3 路徑也沒接 |
| 公會 | **無 guild export**（最接近 NMCOGetMyClubList，club≠guild，且未 import） | 否 | 公會不在 nmco3；與 families/05「主 socket 僅徽章、公會管理無 opcode」一致，公會管理在本 build 無靜態證據 |

### 5.3 自己的 socket 連線？——證據指向「無，經 IPC 借 ConMsg 行程」（inferred 強）

- 無 WS2_32/wsock32 import、無 socket API 名稱字串、無 IP/port 字串（proved 缺席）。
- 有完整 IPC 套件：CreateFileMappingA/MapViewOfFile + `Global\_NexonMessengerSI_%s_`
  共享記憶體、named events（Request/Reply/Callback/KillConMsg）、PostMessageA（proved 存在）。
- 錯誤字串明言 attach/execute 外部「NMCO Server」；字串含 `%s\ConMsg.exe`、`NMCOSrv.exe`
  ——inferred：nmco3 是 NexonMessenger（ConMsg）常駐行程的 client DLL，好友/聊天
  伺服器連線由 ConMsg 行程持有，nmco3 只做 IPC 轉發。
- WININET 僅供 HTTP 下載（avatar/banner/patcher/登入 URL，inferred）。
- 保留：LoadLibraryA/GetProcAddress 存在，理論上可動態載入 winsock；但無 ws2_32
  字串，靜態證據不支持。IPC 共享記憶體佈局與 ConMsg wire protocol 為 unknown，
  非本 DLL 靜態分析可解。

## 6. 對 server 實作的影響

主 socket server **做不了**（client 根本不經主 socket 送出）：好友增刪/確認/名單/
狀態/位置、1:1 聊天 session、GS 邀請/成員名單、NM 好友封鎖。這些在原版由
ConMsg 行程連 Nexon messenger 伺服器（台版網域 `@gamania.bnb`）處理，與遊戲
server 是兩條獨立連線。

需要的介面 stub（依成本排序，皆屬 client 側、非 bnb-server 程式碼）：

1. **假 nmco3.dll（建議）**：實作 CA 實際 import 的 25 個 export，Init/Login 回成功、
   GetFriendList 回空名單、callback 永不觸發或僅送登出清除碼 99，其餘 no-op 回 0。
   避免原版 DLL 因找不到 ConMsg 彈 `Cannot Execute NMCO Server!` 錯誤框。
   前置 unknown：25 個函式的精確簽名/結構佈局，需回 CA.exe 呼叫站（families/05
   已標行號）逐一還原，靜態可做。
2. **假 ConMsg IPC**：模擬共享記憶體 + named events 讓原版 nmco3 以為 ConMsg 存在。
   IPC 佈局 unknown，需逆向 nmco3 .text，成本遠高於方案 1，不建議。
3. **不處理**：保留原版 nmco3 且無 ConMsg，接受啟動/登入時錯誤框與好友 UI 空白
   （實際行為 unknown，需真 client 實測）。

若未來要真做好友功能，正確介面是方案 1 的 stub DLL 背後接自有服務（或由主 server
另開通道轉發），而不是在主 socket 加 opcode——client 不會讀。

## 7. 未解（靜態上限）

1. 25 個 export 的簽名、好友/訊息結構佈局（需 CA 呼叫站還原）。
2. IPC 共享記憶體佈局、ConMsg wire protocol、messenger 伺服器位址/port。
3. 非 ASCII UI 字串本文（CP949/繁中，未萃取）。
4. CA 是否動態 GetProcAddress 取得 25 個以外的 nmco3 函式（呼叫站證據說否，inferred）。

產出：`scripts/parse_nmco3.py`（可重跑、只讀）、`analysis/nmco3.json`
（PE/sections/imports/144 exports/分類關鍵字串/CA 交叉核對）。
