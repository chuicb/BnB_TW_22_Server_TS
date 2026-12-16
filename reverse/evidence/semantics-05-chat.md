# Evidence — 05 chat/friend/guild

來源：`~/workspace/user/files/CA.exe`（PE32, ImageBase 0x400000）與
`CA.exe_0_y06j.c`（714,339 行）。行號皆指此檔。逐欄位證據在
`analysis/semantics_05_chat.json` 每欄 `evidence`；本檔只索引關鍵交叉證據，
不重複 JSON 全部內容。

## nmco3 邊界
- objdump -p：`nmco3.dll` 25 imports（NMCO*/NMGS*/NMCS*，FirstThunk 0x3A2080）；
  CA.exe 無 export directory（Entry 0 = 0）。
- 呼叫站（遊戲 NM 層）：ConfirmAddFriend L431209、CreateChatSession L431220、
  ChangeMyInfo L431230、BlockUser L431238、GetMyStatus L431290、GetFriendInfo
  L432020、Login L432778、DeleteUser L433403、AddNewFriend L433732、
  NMCSSendChatMessage L434129、NMGSGetMemberList L434185、
  InitWithMultiServer(2,0x01090001,"CA_NM") L434229、RegisterCallbackMessage
  L434233、NMGSInviteUser L434859、NMCSGetChatMessage L435403、Logout L435680、
  GetFriendList L435815、GSRegisterCallbackMsg L435945、
  GetAddFriendConfirmMessage L436035、GetServerMessage L436058。
- Callback 分派 sub_5E2BAF（L435900 起）：碼 1/2/4/5/6/99/100 行為見家族文件 §3.1。
- 靜態 NM 庫：RTTI `CNM*Func/Event` 196 類（strings 掃描）；nmcogame.dll 動態
  函數 NMCO_CallNMFunc L22687 / MemoryFree L22688 / SetPatchOption L22749 /
  SetUseFriendModuleOption L22763 / SetLocale L22777；送出路徑 sub_416740。
  遊戲直接呼叫 wrapper 僅 L51864、L51917、L51958 三站（程式化掃描 VA≥0x430000
  呼叫 CNM*Func 建構 wrapper 者）。
- 檢舉：`CNMSendReportMsgFunc` 僅 L9314（類名）/L23421（wrapper），遊戲區無
  Report 字串/呼叫站（grep 全檔）。
- 本機忽略名單：registry `%sDeny%dWhisperId%d` L373850/L373905、MuteWhisper
  L373704、RefuseAddFriend L373728；FullIgnoreList L155139/181078；無 send 站點。

## 主 socket 關鍵站點
- 聊天提交 sub_4AD598 L156316：slash 分派 vtable+280 L156381、洪水控制
  CantChat30Sec L156453、send20 L156522、send97 L156552、send16 L156702。
- slash 指令表 sub_7958D3 L706368 起：/whisper,/w,/to=16；/m=17；/u=18；
  /join,/go=19；/where=15；/ban=24；/mute=27；/unmute=28；分派 sub_4AEE8E
  L157716（16→sub_4A7507 設密語目標、17/18→sub_4ABFB3 忽略增刪、
  27/28→sub_4AC33A 全域靜音、未知→send337 L157795）。
- CChatStage dispatch sub_4B0A63 L159103：21 L159225、23 L159228（忽略旗標
  檢查 L159230）、24 L159235、26 落回基底、27 L159241、28 L159244、31 L159246、
  49 L159219、73（71 後）L159190、77 L159193、191 L159170、249 L159329、
  264 L159332、267 L159342、286-288 L159417-159453（322 送出 L159434）。
- 顯示 handler：recv21 sub_4B070C L158913（"//" 條件第二字串 L158964）、
  recv23 sub_4A8727 L152350、recv24 sub_4AE106 L156905、recv77 sub_4A9245
  L152962（admin 前綴 L153037）、recv73 sub_4AF840 L158208（subtype switch
  L158324，send70 回應 L158335/158477/158520/158561）。
- 邀請/房間：send21 slash case21 L162967-163032；recv25 sub_4C7D37 L179836
  （locale 條件 L179900-179912、send76 L180093）；send94 case25 L163215-163355；
  recv114 sub_4B3509 L161532。
- 封鎖：send91 sub_4B4A3E L162604（SureToBan L162649）；recv110/92
  sub_4B3310 L161436（echo L161463→L161520）；recv111 sub_4B5F62 L163670；
  recv103 sub_4B2CD1 L161121；recv116 sub_4B359C L161566；send105
  sub_476AD6 L110750（CUserRestrictDlg、/kickoff send337 L110896）；
  recv185 sub_4B4041 L162158；recv184 sub_4B2BF3 L161063；recv191
  sub_4AD3CA L156206。
- 喇叭：send72 sub_4A3E36 L147953（道具消耗 L148043、reset16 重送 L148054）；
  send274 sub_541682 L289396（道具消耗 sub_595127 L289433）。
- 徽章：send27 sub_59A700 L368611（alt socket vtable+64 L368621）；send28
  sub_59B5A2 L369631；快取 sub_59CE8B L371237（Etc/GuildIcon、720000ms
  L371322）；recv33 sub_4B8D5F L166325 → sub_59D0D4 L371361。
- SMS：send297 sub_4810F3 L118899；298 sub_47F58F L117315 / sub_5E415C
  L437207（box=1）；299 sub_47FDCB L117807；300 sub_47F5F7 L117329；
  recv242 sub_4838E8 L120972（碼鏈 L121033 起）；243 sub_484465 L121542
  （首 u8==15 L121576、迴圈 L121583-121593）；244 sub_47F653 L117345；
  245 sub_47F66A L117352；246 sub_5E369D L436669；分派 sub_484668 L121645。
- 使用者查詢：send66 sub_4BC193 L169625 / sub_4BC236 L169661（send302
  L169689）；send68 sub_4AEB10 L157469；recv71 sub_4ACB63 L155781
  （kind switch L155857、u32 丟棄 L155849）；recv70 RTTI/註冊見 docs/04
  opcode70、docs/06 §4。
- 公告：recv49 sub_4ABB7B L154813；28 sub_4AA81D L153856；31 sub_4AE20E
  L156971；249 sub_4A743C L151390（RGB L151413-151414）；264 sub_4AC937
  L155644；87 sub_4CF9D8 L186232（迴圈 L186254-186264）；232 sub_4B9423
  L166983；13 sub_4B96B1 L167152。

## 排除項（查過、非本家族或證據不足）
- recv26/286/287/288：CChatStage 無專屬 handler 或對話框類別未識別
  （287→send322 已收，286/288 不收）。
- recv57/58/120（伺服器時間/獎品/獎勵）、226-234（Zzang/PM 標記）、267
  （使用者搜尋結果，屬使用者資訊家族）、105-109/115（房間 slot 狀態）。
- send64/80（u16 房間相關）、send13 收為 unknown（大廳舞台專屬、空 payload）。
- Couple 系列 304-306 未收（屬 couple 家族）；66 的 couple 對話框站點已註記。
