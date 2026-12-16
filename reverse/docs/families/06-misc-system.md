# 家族 06：其餘系統（活動／任務／排名／教學／設定／系統通知／公告／反作弊／心跳／時間同步）

靜態分析 only（CA.exe + CA.exe_0_y06j.c，行號指該檔）。不寫 Server。外部證據（擷取／pack／DLL）僅列為未來升級信心所需，非目前前置條件。

## 範圍與邊界

- 收錄 76 列（send 12、recv 64）：跨 stage 的系統／活動／任務／排名／通知／公告／反作弊／時間同步，以及 CStage 殘餘未知（誠實標 unknown，不灌水命名）。
- 邊界：recv 189 同時是 bootstrap cache（coverage 建議 01-login）與 CStage resync，故收錄但 coverage 歸 login；63/197/203/224/240/262 與 shop/user-info 重疊，coverage 建議 misc 僅因跨 stage 殘餘，coordinator 對帳時可改歸 04/02。
- 教學／設定：`CGameOptionDlg`（L96668-98582）與 tutorial dialog（約 L108980-110500）內無 CSendPacket site；在此 build 主 socket registry 中未找到教學／設定專屬 opcode，疑本地 UI／registry。不可宣稱絕對不存在（DLL／其他 channel 未證）。

## 量化

- misc 語意信心：{'inferred': 34, 'unknown': 42}；名稱信心：{'inferred': 44, 'unknown': 32}。
- 欄位共 187 個：{'unknown': 155, 'inferred': 27, 'proved': 5}。proved 僅限 echo／timeGetTime 等直接證據；多數欄位名 unknown 是靜態上限，非遺漏。
- coverage 434 列：{'04-shop': 92, '01-login': 39, '02-lobby': 74, '06-misc': 75, '05-chat': 48, '03-ingame': 103, 'unknown': 3}；信心 {'inferred': 428, 'proved': 3, 'unknown': 3}。歸類是建議非最終。

## 狀態／配對圖

```mermaid
flowchart LR
  S14[send14 time ping] --> R14[recv14 stub ret]
  R9[recv9 dump offset] --> S8[send8 dump chunk/end]
  S7[send7 crash filename] --> R9
  S40[send40 permission req] --> R50[recv50 permission list]
  S44[send44 quest action] -.inferred.-> R248[recv248 quest update]
  S303[send303 event info req] -.inferred.-> R120[recv120 bonus subtype]
  S303 -.inferred.-> R27[recv27 coupon/gold]
  S303 -.inferred.-> R31[recv31 event list]
  R75[recv75 session resync] --> S9[send9 token]
  R75 --> S83[send83]
  R75 --> S338[send338 feature32]
  S9 --> R76[recv76 token confirm]
  R265[recv265 challenge] --> S320[send320 echo]
  R281[recv281] --> S332[send332 feature flags]
  R284[recv284] --> S333[send333 state hash]
  R287[recv287 NXClub] --> S322[send322 NXClub submit]
  R57[recv57 schedule/time] --> UI[rankgen/freeze/server time UI]
  R207[recv207 macro config] --> AC[CHighLevelMacroDetector]
  R191[recv191 banned by hack] --> UI2[notice + FlashWindow if self]
```

## 配對表（proved vs inferred）

| 配對 | 證據 | 信心 |
|---|---|---|
| recv9 u32 offset -> send8 chunk | sub_4B8D42 L166321 直接呼叫 sub_5D06FA(offset) | proved（結構） |
| recv265 -> send320 echo | sub_4BB408 L168972-168980 同三欄位回送 | proved（結構）；用途 inferred |
| recv281 -> send332 / recv284 -> send333 | sub_4B8F3F L166419-166430；sub_4BAE58 L168661-168665 | proved（觸發）；用途 unknown |
| recv75 -> send9/83/338 | sub_4B94A6 L167025-167052 | proved（觸發） |
| send9 token <-> recv76 u32 | 同一 sub_5D3C81 值比較 L167011-167016 | inferred |
| send40 -> recv50 permission | CPermissionMan clear+request / delegate | inferred |
| send44 -> recv248 quest | CQuestWnd / quest record delegate | inferred |
| send303 -> recv120/27/31 event | Glob_EventToolTip / event strings | inferred |
| send14 -> recv14 | time ping / stub | inferred；recv payload 被忽略 proved |

## 逐 opcode／欄位

欄位 evidence 含 VA＋行號；完整 evidence_refs 見 `analysis/semantics_06_misc.json` 與 `evidence/semantics-06-misc.md`。

| direction | opcode | name | name/semantic | fields | pairing | open |
|---|---:|---|---|---|---|---|
| recv_tcp | 9 | CrashDumpOffsetRequest | inferred/inferred | 0:u32 field0 [unknown] VA 004B8D42 L166321 lDistanceToMove = sub_697580(a1); | send 8 | u32 passed as file offset to crash-dump sender sub_5D06FA |
| recv_tcp | 14 | TimeSyncReplyStub | inferred/unknown | (no payload read proved in delegate) | send 14 | vtable+200 impl 0x4B8D5C is ret 4 (objdump): payload ignored in this build |
| recv_tcp | 16 | QMarkDataSync | inferred/inferred | 0:u8 field0 [unknown] VA 004BB82A L169197 v1 = (unsigned __int8)sub_6974B0(a1);; 1:u8 field1 [unknown] VA 004BB82A L169198 v2 = sub_6974B0(a1);; 2:u32 field2 [unknown] VA 004BB82A L169199 v6 = sub_697580(a1);; 3:u32 field3 [unknown] VA 004BB82A L169200 v7 = sub_697580(a1);; 4:u32 field4 [unknown] VA 004BB82A L169204 v3 = sub_697580(a1);; 5:u32 field5 [unknown] VA 004BB82A L169205 v4 = sub_697580(a1);; 6:u32 field6 [unknown] VA 004BB82A L169206 v8 = sub_697580(a1);; 7:string field7 [unknown] VA 004BB82A L169212 sub_698270(a1, v10);; 8:u8 field8 [unknown] VA 004BB82A L169219 if ( sub_6974B0(a1) != 0 ); 9:bytes_compressed field9 [unknown] VA 005B988A L398214 sub_697660(a2, (int)v8);; 10:u32 field10 [unknown] VA 005935DC L361935 i_1 = sub_697580(a2);; 11:u8 field11 [unknown] VA 005935DC L361945 v5 = sub_6974B0(a2);; 12:u32 field12 [unknown] VA 005935DC L361948 *(_DWORD *)(v7 + v6) = sub_697580(a2);; 13:string field13 [unknown] VA 005935DC L361949 v8 = (void **)sub_698290(a2, v10); | none proved | writes qmarksfn.ssd cache; field semantics unknown |
| recv_tcp | 17 | GlobalStateSignal17 | unknown/unknown | (no payload read proved in delegate) | none | no payload read; sub_4B96E5 sets stage state 16 |
| recv_tcp | 18 | GlobalPair18 | unknown/unknown | 0:u32 field0 [unknown] VA 004BDBF5 L171225 v9 = sub_697580(a3);; 1:u32 field1 [unknown] VA 004BDBF5 L171226 v10 = sub_697580(a3); | none | two u32 stored via sub_5AA025 + vtable+196; semantics unknown |
| recv_tcp | 22 | LadderChannelAlert | inferred/inferred | 0:u8 field0 [unknown] VA 004BB98F L169258 v3 = (unsigned __int8)sub_6974B0(a2);; 1:u32 field1 [unknown] VA 004BB98F L169263 v4 = sub_697580(a2);; 2:string field2 [unknown] VA 004BB98F L169291 sub_698270(a2, v12); | none | AlertLosingChannelConnection_Ladder string |
| recv_tcp | 26 | SystemMessage | inferred/inferred | 0:u8 show_flag [inferred] L155655 VA 004AC937; 1:string message_text [inferred] sub_698270 in sub_4AC937 L155644-155679 | none | u8 flag + string shown as system/chat message (sub_4AC937); extractor empty-read is false |
| recv_tcp | 27 | EventCouponGoldFlagNotice | inferred/inferred | 0:u8 field0 [unknown] VA 004AC9BE L155703 n21 = sub_6974B0(i);; 1:string field1 [unknown] VA 004AC9BE L155706 sub_698270(i, v15); | send 303 (inferred) | eventCoupon/eventGoldFlag strings |
| recv_tcp | 31 | EventListText | inferred/inferred | 0:u16 count [inferred] L156988 VA 004AE20E loop; 1:string[count] event_lines [inferred] loop in sub_4AE20E L156971-157024; --- end of events --- | send 303 (inferred) | string list terminated by --- end of events ---; count u16 in delegate |
| recv_tcp | 33 | DynamicImageData | inferred/unknown | 0:u32 field0 [unknown] VA 004B8D5F L166335 v6 = sub_697580(a1);; 1:u16 field1 [unknown] VA 004B8D5F L166336 v2 = (_DWORD *)(unsigned __int16)sub_697510(a1);; 2:u32 field2 [unknown] VA 004B8D5F L166337 Size = sub_697580(a1);; 3:bytes field3 [unknown] VA 004B8D5F L166339 sub_697640(a1, lpBuffer, Size); | send 27/28 guild-icon request (inferred) | u32,u16,u32,bytes -> guild/dynamic image cache sub_59D0D4 |
| recv_tcp | 40 | ClientNoticeMessage | inferred/inferred | 0:bytes_compressed field0 [unknown] VA 005643A0 L318663 sub_697660(a1, (int)v2); | none | compressed blob -> Client_NoticeMsg (LoginStageChina only) |
| recv_tcp | 50 | PermissionList | inferred/inferred | 0:u32 field0 [unknown] VA 004A27CB L146524 v6 = sub_697580(a2);; 1:u8 field1 [unknown] VA 004A27CB L146529 v12 = sub_6974B0(a2); | send 40 | CPermissionMan (dword_92DB70) delegate sub_4A27CB |
| recv_tcp | 55 | GlobalSignal55 | unknown/unknown | (no payload read proved in delegate) | none | no read; falls through to secondary handlers only |
| recv_tcp | 57 | ServerScheduleAndTime | inferred/inferred | 0:u32[14] open_h,open_m,close_h,close_m,rankgen_start_h,rankgen_start_m,rankgen_finish_h,rankgen_finish_m,freeze_h,freeze_m,release_h,release_m,server_h,server_m [inferred] reads L153589-153602 VA 004A9D9E; format strings L153610-153629; discarded u32s are the minute fields by format pairing | none | 14 u32: open/close/rankgen/freeze/release/server-time HH:MM pairs (proved by format strings) |
| recv_tcp | 58 | PrizeAnnouncement | inferred/inferred | 0:u32 field0 [unknown] VA 004A8537 L152282 v3 = sub_697580(i);; 1:u32 field1 [unknown] VA 004A8537 L152283 v13 = sub_697580(i);; 2:string field2 [unknown] VA 004A8537 L152284 sub_698270(i, v17);; 3:string field3 [unknown] VA 004A8537 L152285 sub_698270(i, v20); | none | BasketItemPrize/GachaponItemPrize strings |
| recv_tcp | 60 | SessionData60 | unknown/unknown | 0:u32 field0 [unknown] VA 005C578E L408730 i_1 = sub_697580(a2);; 1:u32 field1 [unknown] VA 005C578E L408737 v12 = (char *)sub_697580(a2);; 2:string field2 [unknown] VA 005C578E L408738 v4 = (void **)sub_698290(a2, v9); | recv 75 shares delegate | sub_5D9F0B->sub_5C578E reads u32,u32,string...; semantics unknown |
| recv_tcp | 63 | UserItemList63 | inferred/unknown | 0:u16 count [inferred] L366803 VA 00598BEC; 1:UserItem[count] item_records [unknown] loop sub_598BEC L366792-366829 | recv 197 same handler | u16 count + UserItem records (sub_598BEC); shop/avatar boundary, residual here |
| recv_tcp | 75 | SessionResyncTrigger | inferred/unknown | 0:u32 session_a [unknown] L408730 VA 005C578E via sub_5D9F0B; 1:u32 session_b [unknown] L408737; 2:string session_text [unknown] sub_698290 in sub_5C578E L408711-408758 | send 9 + send 83 + send 338 | delegate reads session data (sub_5C578E) then sends 9/83/338; extractor empty-read is false |
| recv_tcp | 76 | SessionTokenConfirm | inferred/inferred | 0:u32 field0 [unknown] VA 004B945F L167011 v2 = sub_697580(a1); | send 9 | u32 compared with same token sent in send 9; on match loads channel data + reconnect step |
| recv_tcp | 77 | OperatorAnnouncement | inferred/inferred | 0:u8 field0 [unknown] VA 004A9245 L153026 v46 = (char *)(unsigned __int8)sub_6974B0(i);; 1:string field1 [unknown] VA 004A9245 L153029 sub_698270(i, v57); | none | u8 + string prefixed operator marker |
| recv_tcp | 89 | GlobalValue89 | unknown/unknown | 0:u8 field0 [unknown] VA 004B992F L167327 v1 = (unsigned __int8)sub_6974B0(a1);; 1:u32 field1 [unknown] VA 004B992F L167328 v2 = sub_697580(a1); | none | u8,u32 -> sub_5ED327 setter; semantics unknown |
| recv_tcp | 99 | StageTransitionTrigger99 | unknown/unknown | 0:u16 command_11_triggers_send78 [inferred] L167559-167565 VA 004B9D81 | send 78 when u16==11 | u16 read in delegate sub_4B9D81; extractor empty-read is false |
| recv_tcp | 120 | EventBonusNotice | inferred/inferred | 0:u8 bonus_subtype [proved] switch L153949 VA 004AA868; cases 0.. in delegate; 1:variable subtype_payload [unknown] per-case u16/u8/string reads L153952-154283 | send 303 (inferred) | first u8 is sub-type switch (eventExpUp/eventNice*/Imperial/Couple/BossKill/RabbitHunter) |
| recv_tcp | 122 | GlobalNotice122 | unknown/unknown | 0:u8 field0 [unknown] VA 004BB3AE L168953 v3 = (unsigned __int8)sub_6974B0(a2);; 1:u32 field1 [unknown] VA 004BB3AE L168954 v4 = sub_697580(a2);; 2:string field2 [unknown] VA 004BB3AE L168955 sub_698290(a2, v5); | none | u8,u32,string; semantics unknown |
| recv_tcp | 123 | GlobalPairList123 | unknown/unknown | 0:u8 field0 [unknown] VA 004B956B L167070 result = sub_6974B0(a1);; 1:u8 field1 [unknown] VA 004B956B L167077 v3 = (unsigned __int8)sub_6974B0(a1);; 2:u8 field2 [unknown] VA 004B956B L167078 v4 = sub_6974B0(a1); | none | u8 count + (u8,u8) pairs -> sub_5ED2DC |
| recv_tcp | 131 | Event2004NameMatch | inferred/inferred | 0:string event_name [inferred] sub_698290 L228596 VA 004FF169; compared to slot names | none | string compared with slot names; sets event flag per slot (CEvent2004Component) |
| recv_tcp | 185 | UserRestrictNotice | inferred/inferred | 0:u8 field0 [unknown] VA 004B4041 L162176 v3 = sub_6974B0(a2); | none | UserRestrict%d/UserRestrictEternal%d; u8 restrict code |
| recv_tcp | 186 | GlobalPair186 | unknown/unknown | 0:u32 field0 [unknown] VA 004B93FD L166978 v1 = sub_697580(a1);; 1:u32 field1 [unknown] VA 004B93FD L166979 v2 = sub_697580(a1); | recv 232 same setter | u32,u32 -> sub_5ED36F |
| recv_tcp | 188 | UserData188 | unknown/unknown | 0:u8 field0 [unknown] VA 005953FE L363618 i_1 = (unsigned __int8)sub_6974B0(a2);; 1:u32 field1 [unknown] VA 005953FE L363625 j_1 = sub_697580(a2); | none | u8 + record via sub_5953FE on user-data manager |
| recv_tcp | 189 | DynamicImageCacheSync | inferred/inferred | 0:u8 field0 [unknown] VA 0049E093 L141925 if ( sub_6974B0(a2) == 0 ); 1:bytes_compressed field1 [unknown] VA 0049E093 L141929 sub_697660(a2, (int)v9); | bootstrap recv 189 also in sub_5A1E40 | u8 flag + compressed fxdynimginfo.ssd |
| recv_tcp | 191 | BannedByHackNotice | inferred/inferred | 0:u8 player_slot [inferred] L156232-156233 VA 004AD3CA j[slot+153] | none | u8 player slot; BannedByHack/BannedByHack2; chat+game stages |
| recv_tcp | 193 | CompressedData193 | unknown/unknown | 0:bytes_compressed field0 [unknown] VA 004B95B0 L167094 sub_697660(a1, (int)v1); | none | compressed SmartStream blob -> sub_593FF6; table identity unknown |
| recv_tcp | 194 | UserData194 | unknown/unknown | 0:u8 field0 [unknown] VA 00595272 L363552 i_1 = (unsigned __int8)sub_6974B0(a2);; 1:u32 field1 [unknown] VA 00595272 L363560 v13 = sub_697580(a2); | none | u8,u32 on user-data manager dword_929D78 |
| recv_tcp | 196 | UserData196 | unknown/unknown | 0:u8 field0 [unknown] VA 00597040 L365152 i_1 = (unsigned __int8)sub_6974B0(a2);; 1:u32 field1 [unknown] VA 00597040 L365174 i = sub_697580(a2);; 2:string field2 [unknown] VA 00597040 L365175 sub_698270(a2, v12); | none | u8,u32,string on user-data manager |
| recv_tcp | 197 | UserItemList197 | inferred/unknown | 0:u16 count [inferred] L366803 VA 00598BEC; 1:UserItem[count] item_records [unknown] loop sub_598BEC L366792-366829 | recv 63 same handler | goto LABEL_93 = same delegate as 63; extractor empty-read is false |
| recv_tcp | 200 | CompressedData200 | unknown/unknown | 0:bytes_compressed field0 [unknown] VA 004B95F7 L167108 sub_697660(a1, (int)v1); | none | compressed blob -> sub_594136 |
| recv_tcp | 203 | EventGiftNotice | inferred/inferred | 0:u8 field0 [unknown] VA 005954D2 L363811 v139 = (unsigned __int8)sub_6974B0(a2);; 1:u8 field1 [unknown] VA 005954D2 L363821 v2 = sub_6974B0(v143);; 2:u8 field2 [unknown] VA 005954D2 L363833 n201 = (unsigned __int8)sub_6974B0(v143);; 3:u32 field3 [unknown] VA 005954D2 L363834 v146 = sub_697580(v3);; 4:u32 field4 [unknown] VA 005954D2 L363835 n0x10000000_5 = sub_697580(v3);; 5:u8 field5 [unknown] VA 005954D2 L363836 v5 = (unsigned __int8)sub_6974B0(v3);; 6:u16 field6 [unknown] VA 005954D2 L363837 v6 = sub_697510(v3);; 7:string field7 [unknown] VA 005954D2 L363838 sub_698270(v143, n0x10000000_24);; 8:string field8 [unknown] VA 005954D2 L363839 sub_698270(v143, v150); | none | EventExp/EventLucci/ReceiveEventGift/ReceivePremium strings; shop boundary |
| recv_tcp | 205 | DynamicMapCacheSync | inferred/inferred | 0:bytes_compressed field0 [unknown] VA 004E0131 L199659 sub_697660(a2, (int)v8); | none | compressed fxdynmapinfo.ssd |
| recv_tcp | 206 | CompressedData206 | unknown/unknown | 0:bytes_compressed field0 [unknown] VA 005180A6 L251600 sub_697660(a2, (int)v8); | none | compressed blob -> sub_5180A6 |
| recv_tcp | 207 | AntiCheatMacroConfig | inferred/inferred | 0:u8 flag_929D6C_92 [unknown] L170141 VA 004BCABF; 1:u32 value_4E0207 [unknown] L170142-170143; 2:u8 macro_detector_param [inferred] L170144-170145 CHighLevelMacroDetector; 3:u16 global_9757A0 [unknown] L170146; 4:u32 global_9757A4 [unknown] L170147; 5:u8 count [inferred] L170148-170155 loop; 6:u8[count] entries [unknown] L170157-170158 | none | feeds CHighLevelMacroDetector (RTTI global) + globals dword_9757A0/A4 |
| recv_tcp | 210 | CompressedData210 | unknown/unknown | 0:bytes_compressed field0 [unknown] VA 004B966A L167146 sub_697660(a1, (int)v1); | none | compressed blob -> sub_59426D |
| recv_tcp | 211 | StockContainer211 | unknown/unknown | 0:u32 field0 [unknown] VA 0055D805 L313048 *(this + 5) = sub_697580(i);; 1:u8 field1 [unknown] VA 0055D805 L313049 j_1 = sub_6974B0(i);; 2:u32 field2 [unknown] VA 0055D805 L313048 *(this + 5) = sub_697580(i);; 3:u8 field3 [unknown] VA 0055D805 L313049 j_1 = sub_6974B0(i); | none | two CStockContainer reads; semantics unknown |
| recv_tcp | 213 | NexonClubChangeResult | inferred/inferred | 0:u8 field0 [unknown] VA 004BC337 L169736 v1 = (unsigned __int8)sub_6974B0(a1);; 1:u8 field1 [unknown] VA 004BC337 L169737 v11 = (unsigned __int8)sub_6974B0(a1);; 2:string field2 [unknown] VA 004BC337 L169742 sub_698270(a1, v13); | send 322 (inferred) | ErrInChangeNXClub/NXClubHasChanged |
| recv_tcp | 224 | ShopConnectionState224 | inferred/unknown | 0:u8 field0 [unknown] VA 005493B7 L295866 if ( sub_6974B0(a1) == 1 ); 1:u32 field1 [unknown] VA 00546C6B L293720 v1 = sub_697580(a1);; 2:u32 field2 [unknown] VA 00546C6B L293722 v2 = sub_697580(a1);; 3:u32 field3 [unknown] VA 00546C6B L293724 v3 = sub_697580(a1);; 4:string field4 [unknown] VA 00546C6B L293728 sub_698270(a1, v6);; 5:u8 field5 [unknown] VA 00546C6B L293735 if ( sub_6974B0(a1) != 0 ) | secondary shop handler also reads 224 | CStage: no read, shop-connection state; secondary sub_549E03 reads u8,u32,u32,u32,string,u8 (dual handling) |
| recv_tcp | 232 | GlobalPair232 | unknown/unknown | 0:u32 field0 [unknown] VA 004B9423 L166990 v1 = sub_697580(a1);; 1:u32 field1 [unknown] VA 004B9423 L166991 v2 = sub_697580(a1); | recv 186 same setter | u32,u32 -> sub_5ED36F |
| recv_tcp | 235 | GlobalPair235 | unknown/unknown | 0:u32 field0 [unknown] VA 004B9D05 L167526 v1 = sub_697580(a1);; 1:u32 field1 [unknown] VA 004B9D05 L167527 v2 = sub_697580(a1); | none | u32,u32 -> sub_5ED3F2 |
| recv_tcp | 237 | GlobalTable237 | unknown/unknown | 0:u16 count [inferred] L168103 VA 004BA3ED; 1:u16[3][count] rows [unknown] L168108-168111 loop | none | u16 count + (u16,u16,u16) rows into dword_929A78 table |
| recv_tcp | 240 | UserSimpleInfo240 | inferred/unknown | 0:u8 field0 [unknown] VA 004A522B L148954 v3 = (unsigned __int8)sub_6974B0(a2);; 1:string field1 [unknown] VA 004A4FBD L148834 sub_698270(a2, String2);; 2:u8 field2 [unknown] VA 004A4FBD L148839 v4 = sub_6974B0(a2);; 3:u8 field3 [unknown] VA 004A4FBD L148841 v5 = sub_6974B0(a2);; 4:u32 field4 [unknown] VA 004A4FBD L148843 v6 = sub_697580(a2);; 5:u16 field5 [unknown] VA 004A4FBD L148845 v7 = sub_697510(a2);; 6:u32 field6 [unknown] VA 004A4FBD L148847 v8 = sub_697580(a2);; 7:u32 field7 [unknown] VA 004A4FBD L148851 v10 = sub_697580(a2);; 8:u32 field8 [unknown] VA 004A4FBD L148854 *(_DWORD *)(this + 92) = sub_697580(a2);; 9:u32 field9 [unknown] VA 004A4FBD L148855 v11 = sub_697580(a2);; 10:u8 field10 [unknown] VA 004A4FBD L148857 v12 = sub_6974B0(a2);; 11:u16 field11 [unknown] VA 004A4FBD L148859 *(_DWORD *)(this + 108) = (unsigned __int16)sub_697510(a2);; 12:u16 field12 [unknown] VA 004A4FBD L148860 *(_DWORD *)(this + 356) = (unsigned __int16)sub_697510(a2);; 13:u16 field13 [unknown] VA 004A4FBD L148861 *(_DWORD *)(this + 360) = (unsigned __int16)sub_697510(a2);; 14:u16 field14 [unknown] VA 004A4FBD L148862 *(_DWORD *)(this + 364) = (unsigned __int16)sub_697510(a2); | recv 66/69 same shape | CUserMap delegate; user-info boundary, residual here |
| recv_tcp | 241 | GradeLadderNotice | inferred/inferred | 0:string user_name [inferred] L178526 VA 004C5FB4; 1:i32 grade_value [inferred] L178527,178554; 2:u32 wp_value [unknown] L178528; 3:i32 ladder_rank [inferred] L178529,178609; 4:i32 grade_delta_signed [inferred] L178530,178536-178564; 5:i32 wp_delta_signed [inferred] L178531,178757; 6:i32 ladder_delta_signed [inferred] L178532,178591-178745; 7:u32 value_20 [unknown] L178533 | none | GradeNotice_* strings; signed deltas proved by sign branches |
| recv_tcp | 246 | NewMailNotice | inferred/inferred | 0:u8 field0 [unknown] VA 005E369D L436675 result = sub_6974B0(a2); | none | NM/Dlg_NM-ListBt_MailNew; u8 flag |
| recv_tcp | 248 | QuestUpdate248 | inferred/inferred | 0:u8 quest_slot [inferred] L167582-167586 VA 004B9DB6; 1:u32 discarded_or_quest_id [unknown] L167583; 2:u32 quest_field [unknown] L409645 VA 005C649C; 3:bytes[28] quest_record [unknown] L409651 VA 005C649C | send 44 (inferred) | u8 slot + u32 + 28-byte quest record (sub_5C649C); also secondary shop handler |
| recv_tcp | 256 | UserMapSync256 | unknown/unknown | 0:u8 field0 [unknown] VA 004A527F L148993 if ( sub_6974B0(a2) != 0 ); 1:u32 field1 [unknown] VA 004A527F L149002 v6 = sub_697580(a2);; 2:u8 field2 [unknown] VA 004A527F L149004 v8 = sub_6974B0(a2); | none | CUserMap delegate sub_4A527F + per-slot byte copy |
| recv_tcp | 260 | GlobalFlag260 | unknown/unknown | 0:u8 field0 [unknown] VA 004BDBF5 L171067 v30 = sub_6974B0(a3); | none | u8 -> vtable+300 setter |
| recv_tcp | 262 | ShopData262 | unknown/unknown | 0:u32 field0 [unknown] VA 005935DC L361935 i_1 = sub_697580(a2);; 1:u8 field1 [unknown] VA 005935DC L361945 v5 = sub_6974B0(a2);; 2:u32 field2 [unknown] VA 005935DC L361948 *(_DWORD *)(v7 + v6) = sub_697580(a2);; 3:string field3 [unknown] VA 005935DC L361949 v8 = (void **)sub_698290(a2, v10); | none | secondary shop manager; residual, semantics unknown |
| recv_tcp | 265 | ChallengeEchoRequest | inferred/inferred | 0:u32 challenge_a [unknown] L168972 VA 004BB408; 1:string challenge_text [unknown] L168973; 2:u32 challenge_b [unknown] L168975 | send 320 echo (proved) | u32,string,u32 echoed verbatim in send 320 |
| recv_tcp | 268 | UserSlotData268 | unknown/unknown | 0:u8 field0 [unknown] VA 004B9E20 L167611 i_1 = (void *)(unsigned __int8)sub_6974B0(a1);; 1:u32 field1 [unknown] VA 005832DB L345838 v3 = sub_697580(a2);; 2:u32 field2 [unknown] VA 005832DB L345844 v5[0] = sub_697580(a2);; 3:u32 field3 [unknown] VA 005832DB L345845 v5[1] = sub_697580(a2);; 4:u32 field4 [unknown] VA 005832DB L345846 v5[2] = sub_697580(a2); | none | u8 count + per-slot u32x4 records |
| recv_tcp | 281 | FeatureFlagRequest | inferred/unknown | (no payload read proved in delegate) | send 332 | no payload read; triggers feature-flag report |
| recv_tcp | 282 | GlobalList282 | unknown/unknown | 0:u16 count [inferred] L168620 VA 004BAD83; 1:u32[count] entries [unknown] L168630 loop; 2:u32 trailer [unknown] L168640 | none | u16 count + u32 list + u32 (delegate; extractor missed count/loop) |
| recv_tcp | 283 | GlobalList283 | unknown/unknown | 0:u16 count [inferred] L170895 VA 004BDA18; 1:u32[count] list_a [unknown] L170900 loop; 2:u32[count] list_b [unknown] L170909 loop; 3:u32 trailer [unknown] L170916 | none | u16 count + two u32 lists + u32 (delegate; extractor missed count/loops) |
| recv_tcp | 284 | StateHashRequest | unknown/unknown | (no payload read proved in delegate) | send 333 | packet ignored by delegate; triggers hash report |
| recv_tcp | 286 | SystemMessageTrigger286 | unknown/unknown | (no payload read proved in delegate) | none | no payload read; shows stored system string |
| recv_tcp | 287 | NexonClubDialogTrigger | inferred/inferred | (no payload read proved in delegate) | send 322 | no payload read; opens CNexonClubDlg then sends 322 |
| recv_tcp | 288 | ToggleItemUnlimitedNotice | inferred/inferred | (no payload read proved in delegate) | none | no payload read; ToggleItemUnlimited On/Off from local state |
| recv_tcp | 289 | GlobalFlag289 | unknown/unknown | 0:u8 field0 [unknown] VA 004BDBF5 L171094 n2 = sub_6974B0(a3); | none | u8 -> sub_55F830 when feature 32 |
| send_tcp | 7 | CrashInfoFilenameReport | inferred/inferred | 0:str_u16len field0((int)v2) [unknown] 0x005A885A L381951 CSendPacket::sub_6956C0(v3, (int)v2); | recv 9 (dump offset request) / send 8 | string is crash-info/log filename built from %s\%s + CA_Crash_info.nfo or .log; exact server use unknown |
| send_tcp | 8 | CrashDumpChunkOrEnd | inferred/inferred | 0:u8 chunk_flag_1_or_end_0 [inferred] L419484 VA 005D06FA; L420068 VA 005D137C; 1:u32 byte_count_or_end_value [inferred] L419485; L420069; 2:bytes_raw dump_bytes_chunk_only [inferred] L419486 Crash_CA.dmp | recv 9 -> send 8 | u8=1 chunk (u32 len + raw bytes from Crash_CA.dmp) vs u8=0 end (u32); sub-opcode-like flag proved by two sites |
| send_tcp | 14 | TimeSyncPing | inferred/inferred | 0:u32 client_time_ms [proved] timeGetTime() L383929-383933 VA 005AA9CC; 1:u32 stored_value_974D8C_24 [unknown] L383930,383934 VA 005AA9CC | recv 14 (stub, no read) | field0=timeGetTime() proved; field1=stored dword_974D8C+24 unknown (prev server time?) |
| send_tcp | 40 | PermissionListRequest | inferred/inferred | 0:u8 field0(0) [unknown] 0x004A29A1 L146633 CSendPacketBase::sub_695630(v1, 0); | recv 50 | sent from CSelectServerStage init after CPermissionMan clear; u8=0 constant, meaning unknown |
| send_tcp | 44 | QuestActionRequest | inferred/inferred | 0:u8 quest_tab_or_type [unknown] L302546 VA 00551AE2; 1:u32 quest_value [unknown] L302547; 2:u32 quest_index [inferred] L302548; marks this+10*idx+114 | recv 248 (quest update, inferred) | CQuestWnd; blocked in shop (CannotQuestInShop) |
| send_tcp | 83 | GlobalSyncRequest83 | unknown/unknown | (no payload read proved in delegate) | recv 75 -> send 83 | no payload; purpose unknown |
| send_tcp | 284 | RegistrationUrlLog | inferred/unknown | 0:u8 field0(n0xB) [unknown] 0x004BCB70 L170291 CSendPacketBase::sub_695630(v33, n0xB);; 1:str_u16len field1((int)v64) [unknown] 0x004BCB70 L170297 CSendPacket::sub_6956C0(v33, (int)v64);; 2:str_u16len field2((int)v64) [unknown] 0x004BCB70 L170305 CSendPacket::sub_6956C0(v33, (int)v64); | none proved | u8 + two strings in registration-URL opener (VinaIDRegUrl/nexon register); field meanings unknown |
| send_tcp | 303 | EventQuestInfoRequest | inferred/inferred | 0:u8 slot_index [inferred] L168854-168856 VA 004BB107 loop i | recv 120/27/31 (inferred, not proved) | per-slot u8; sites in CStage init (Glob_EventToolTip), shop, QuestWnd/MyInfo event deco |
| send_tcp | 320 | ChallengeEchoResponse | inferred/inferred | 0:u32 echo_a [proved] L168978 VA 004BB408 = recv265 field0; 1:string echo_text [proved] L168979; 2:u32 echo_b [proved] L168980 | recv 265 -> send 320 (echo, proved) | echoes recv265 fields verbatim; anti-cheat/heartbeat challenge inferred, not proved |
| send_tcp | 332 | FeatureFlagReport | inferred/unknown | 0:u32 field0(v0) [unknown] 0x004B8F3F L166429 CSendPacket::sub_695670(v1, v0); | recv 281 -> send 332 | u32 from feature-bitmask helper sub_4B8B1B (values 163/1/36/22/13/4/0 by feature bits) |
| send_tcp | 333 | StateHashReport | unknown/unknown | 0:u32 field0(v1) [unknown] 0x004BAE58 L168664 CSendPacket::sub_695670(v2, v1); | recv 284 -> send 333 | u32 hash/checksum-like of local object (sub_4A237F); exact input unknown |
| send_tcp | 338 | GlobalSyncRequest338 | unknown/unknown | (no payload read proved in delegate) | recv 75 -> send 338 (feature 32 gated) | no payload; purpose unknown |

## 14 個無欄位 recv 專節

結論：12 個有欄位（先前未追 delegate／vtable／bootstrap），2 個真 signal（150、266）。

| opcode | 歸屬建議 | delegate | payload 欄位 | 證據 |
|---:|---|---|---|---|
| 0 | 04-shop | vtable+180 -> CShopConnectionMan sub_52A23C | u16,u16,u32,string,u8(==11 觸發 send38) | L269876-269880 VA0052A23C；singleton ctor L269569 |
| 1 | 01-login | sub_5D7E8E | 3 段 conditional compressed（multisvr.ssd） | L425668-425713 |
| 2 | 01-login | sub_5D00B9 | u8 has_data + compressed | L419206-419212 |
| 53 | 01-login | sub_5C8BE3 | u8 has_data + compressed | L412185-412203 |
| 131 | 06-misc | CEvent2004Component sub_4FF169 | string（與 slot 名稱比對） | L228596 VA004FF169 |
| 150 | 03-ingame | CStageClear sub_50EA21 | 無讀取；觸發 send114 | L242511-242551 |
| 152 | 03-ingame | CSurvival sub_507072 | u8 x5 | L235451-235455 VA00507072 |
| 155 | 03-ingame | CRabbitCatch inline | u16 x5 | L263303-263307 |
| 159 | 03-ingame | CSurvival sub_50676D | u8,u8,u32 | L234934-234938 |
| 160 | 03-ingame | CStageClear sub_50EFA6 | u8,u8,u32 | L242752-242760 |
| 161 | 03-ingame | CStageClear sub_50EDF7 | u8,u8,u16,u16,u32 | L242668-242672 |
| 178 | 03-ingame | CBula sub_4F88AD | u8 count + (u8,u8,u8)*count | L222120-222128 |
| 179 | 03-ingame | CBula sub_4F93D6 | u8,u8 count+(u8,u8)*,u8,u8 count+(u8*4)* | L222903-222941 |
| 266 | 03-ingame | CStageClear sub_50E705 | 無讀取；觸發 send153 | L242335-242391 |

bootstrap 順序（sub_5A1E40 L375877-375941）：send0 -> recv189 -> recv2 -> recv1 -> recv53。recv1 後額外 u8 的 Hex-Rays 變數疑似未定義，標疑慮。

## 69 空讀取專節

69 是 s2c rows，不是 69 個 distinct opcode，更不是 69 個真空 payload：

| 分類 | rows | 說明／例子 |
|---|---:|---|
| typed_deserialize_elsewhere | 8 | recv70 x7 + recv183 x1；欄位在 typed deserialize |
| udp_not_tcp_registry | 4 | UDP 5/3/2/2；不可混入 TCP |
| default_or_fallthrough_row | 8 | opcode=None rows |
| delegate_cast_vtable_second_level_or_segment | 28 | 26(u8+string)、48x4(shop connect reads)、102x4(packet-object ctor)、21x2(thunk 0x4B719E->0x4B070C)、197(=63)、99x3(u16)、65(guild)、75(session reads)、261x3(u8)、106/107/112、174/149(u16)、215、129(u8)、109(u16) |
| true_signal_no_payload_read | 21 | 286/287/288、117x2、118、119、7(PostQuit)、224、281、284、14(ret stub)、17、55、67、16、182、190、239、15x2 |
| direct_buffer_or_peek | 0（此 69 內） | peek 見 sub-opcode 節 CScriptObject，不在此集合 |
| 合計 | 69 | 8+4+8+28+21 |

分類方法（可重現）：(1) 先分 channel/typed/None；(2) tcp_stage 列回 handler 原始碼找 cast `(int)packet`、vtable slot（PE 實讀 slot 值）、goto shared label、segment 鄰近行；(3) 追 delegate 至第二層讀取或證明不讀；(4) thunk 用 objdump（如 0x4B719E jmp 0x4B070C、0x4B8D5C ret 4）。

## Sub-opcode 第二層

- 真需建模：send146 PTimebombClient 首 u8=1..6（ingame）；recv120 首 u8 switch（misc，eventExpUp/eventNice*/Imperial/Couple/BossKill/RabbitHunter，L153949 VA004AA868）；send8 首 u8=1 chunk/0 end；send34/70/269/273 首 u8 constant groups（login/exchange/shop）。
- Result code 非 sub-opcode：NC auth 結果、room-create 結果、recv99 u16==11、recv0 尾 u8==11。
- Peek/direct buffer：CScriptObject sub_51C487 peek u8=9/10、sub_51CAEF peek u8=7 後 offset 讀（NPC，ingame）；sub_522E6C u16=1..7 是 script sub-type，非主 opcode，不新增 registry row。
- 結論：不可把所有首欄位 enum 叫 sub-opcode；schema 僅對上述真分流建模。

## 未解與未來升級證據

- 靜態上限：殘餘 CStage opcode（18/60/63/89/122/123/186/188/194/196/211/224/232/235/237/240/256/260/262/268/282/283 等）欄位結構多已 proved，語意 unknown；無字串/RTTI/UI 寫入可命名。
- 未來升級需要（非前置）：擷取對照觸發時機、pack/asset 對照 compressed blob 身分、DLL 邊界確認教學/設定與 general channel、server 行為對照 challenge/feature/hash 用途。
- 疑慮：recv224/248/262 雙重 handling（CStage + secondary）；extractor 對 count/loop 與 cast delegate 系統性漏讀，引用 s2c read_sequence 前須回 delegate 核對（282/283/75/65/26/99/197 已證）。


## 第三階段 caller/handler join（子任務 D）

### 量化（前 → 後）

| 範圍 | unknown 列 | fields | proved/inferred/unknown fields |
|---|---:|---:|---|
| entry-level（76 → 80 entries） | 42 → 1 | 187 → 186 | 5/27/155 → 8/82/96 |
| primary strict 模擬（79 rows） | 46 → 1 | 189 → 184 | 5/27/157 → 8/82/94 |

新增 gapfill-only send74/296/311/323 四列 entry（schema 相同），使 primary 可被覆蓋；欄位總數微降是 count/loop/table 重構（session key-value、UserItem/equip/stock/user-map/shop indexed table），不是刪除 wire 欄位。升級原則：整體用途有 delegate/setter/UI/字串/觸發配對證據即 semantic `inferred`，逐欄 unknown 保留；三表 blob（193 fxstock/200 stringtable/210 packagemap）身分 proved，但本家族 entry 保守標 inferred。Primary 數字為依 `apply_semantics.pick_primary` 規則的唯讀模擬，未執行合併、未改 registry。

### 升級清單（41 列既有 unknown→inferred + 4 列 gapfill 新增 inferred）

| direction | opcode | name | Phase3 證據 | 殘餘 open |
|---|---:|---|---|---|
| recv_tcp | 14 | `TimeSyncReplyStub` | vtable+200 impl 0x4B8D5C ret 4 stub; payload ignored; pairing send14 time ping | 分類已解：stub/server-only；server 回覆內容 client 不讀 |
| recv_tcp | 17 | `GlobalStateSignal17` | sub_4B96E5 L167166 -> sub_5AAA5C(dword_929D6C,16); state setter sub_5AAA5C L383950 stores previous state | state16 名稱 unknown |
| recv_tcp | 18 | `TimeSyncPair18` | two u32; first server tick into sub_5AA025 L383232 latency average (timeGetTime-tick, 3 samples), vtable+196(second,first) | second u32 名稱 unknown |
| recv_tcp | 33 | `DynamicImageData` | sub_4B8D5F L166335-166339; u32,u16,u32 size,bytes -> sub_59D0D4 dynamic/guild image cache | id/subtype enum unknown |
| recv_tcp | 60 | `SessionKeyValueList60` | sub_5D9F0B -> sub_5C578E L408711; u32 count + count*(u32 id,string) map L408730-408748 | key/value 語意 unknown |
| recv_tcp | 63 | `UserItemList63` | sub_4B9654 L167126 -> sub_598BEC L366792; u16 count + UserItem records L366803-366821 | UserItem record 內部欄位 unknown |
| recv_tcp | 75 | `SessionResyncTrigger` | sub_5D9F0B -> sub_5C578E L408711 session key-value list; then sub_4B94A6 L167025 triggers send9/83/338 | key/value 語意 unknown |
| recv_tcp | 89 | `PlayerRecordValue89` | sub_4B992F L167321; u8 player index + u32 value, sub_5ED327 L444854 stores per-index value and derives value/24 | value 名稱 unknown |
| recv_tcp | 99 | `StageTransitionTrigger99` | sub_4B9D81 L167554; u16 result==11 -> sub_5AA580() + state11 | result 其他值名稱 unknown |
| recv_tcp | 122 | `GlobalNotice122` | sub_4BB3AE L168945; u8,u32,string -> stage vtable+188(this,u8,u32,string) | vtable+188 各 stage 顯示細節未全追 |
| recv_tcp | 123 | `PlayerRecordPairList123` | sub_4B956B L167062; u8 count + count*(u8 index 0/1,u8 value), sub_5ED2DC->sub_5ED196 L444722 | value 名稱 unknown |
| recv_tcp | 186 | `PlayerRecordPair186` | sub_4B93FD L166972; two u32 -> sub_5ED36F per-player record setter | 兩 u32 名稱 unknown |
| recv_tcp | 188 | `UserItemSlotUpdate188` | sub_5953FE L363606; u8 slot count, per slot i32 count + item records sub_594ECF, copies fields 37-40 L363618-363639 | item record 欄位 37-40 名稱 unknown |
| recv_tcp | 193 | `FxstockTableBlob193` | sub_4B95B0 L167092-167095 sub_697660 -> sub_593FF6; writes fxstock.ini L362442; reply to send276 | ShopItem record 數值欄 unknown |
| recv_tcp | 194 | `UserItemSlotList194` | sub_595272 L363527; u8 slot count, per slot i32 count + item records, lookup UserItem table L363552-363578 | item record 內部欄位 unknown |
| recv_tcp | 196 | `UserEquipSlotList196` | sub_597040 L365137; u8 slot count, per slot 8*(u32 item id,string), validates item table L365152-365183 | string 欄位名稱 unknown |
| recv_tcp | 197 | `UserItemList197` | sub_598BEC L366792; u16 count + UserItem records L366803-366821 | UserItem record 內部欄位 unknown |
| recv_tcp | 200 | `StringtableBlob200` | sub_4B95F7 L167106-167109 sub_697660 -> sub_594136; writes stringtable.ini L362530; reply to send278 | string id 對照表內容 unknown |
| recv_tcp | 206 | `CompressedRecordList206` | sub_5180A6 L251585; SmartStream u16 count + records (u32,u32,u32,string) L251600-251629 | record 三 u32 名稱 unknown |
| recv_tcp | 210 | `PackagemapBlob210` | sub_4B966A L167144-167147 sub_697660 -> sub_59426D; writes packagemap.ini L362578; reply to send281 | packagemap 後三 u32 unknown |
| recv_tcp | 211 | `StockContainerDelta211` | sub_4B987B L167276; two CStockContainer reads sub_55D805 L313039 (u32 total,u8 count,records), delta applied via sub_5ED522 L167292-167297 | stock record 內部欄位 unknown |
| recv_tcp | 224 | `ShopTableResync224` | secondary shop sub_5493B7 L295863 gate u8==1 -> sub_546C6B L293707; fxstock/stringtable/packagemap adler, global string, feature23 qmark variant, tail table sub_5935DC L293720-293740 | global string 與 tail table 語意 unknown |
| recv_tcp | 232 | `PlayerRecordPair232` | sub_4B93FD L166972; two u32 -> sub_5ED36F per-player record setter | 兩 u32 名稱 unknown |
| recv_tcp | 235 | `PlayerRecordValue235` | player record single-field update; per-player setter family with recv89/123/186/232 | value 名稱 unknown |
| recv_tcp | 237 | `GlobalTable237` | sub_4BA3ED L168092; u16 count + count*(u16 id,u16,u16,u16) table rows, sets flag L168103-168117 | row 後三 u16 名稱 unknown |
| recv_tcp | 240 | `UserSimpleInfoList240` | sub_4A522B L148945; u8 count + user records sub_4A4FBD L148813 (name string first) L148954-148965 | record 數值欄名稱多 unknown |
| recv_tcp | 256 | `UserMapSync256` | sub_4B96F3 L167173 -> sub_4A527F L148973; per player slot present u8 + user record + u32 + u8 L148993-149005; copies slot bytes L167188 | trailing u32/u8 名稱 unknown |
| recv_tcp | 260 | `GlobalFlag260` | CStage dispatch L171067; u8 -> stage vtable+300 setter | vtable+300 各 stage 語意未全追 |
| recv_tcp | 262 | `ShopIndexedTable262` | secondary shop sub_54466F L291888 -> sub_5935DC L361918; i32 count + count*(u8 index,u32 value,string) L361935-361951 | index/value/string 語意 unknown |
| recv_tcp | 268 | `UserSlotData268` | sub_4B9E20 L167602; u8 slot count + per slot i32 count + u32 triples sub_5832DB L345831 L167611-167617 | triple 三 u32 名稱 unknown |
| recv_tcp | 281 | `FeatureFlagRequest` | no payload read; delegate sub_4B8F3F L166419 sends send332 feature code | server 觸發時機 inferred |
| recv_tcp | 282 | `GlobalList282` | sub_4BAD83 L168607; u16 count + u32 list + u32 trailer L168620-168643 | list/trailer 語意 unknown |
| recv_tcp | 283 | `GlobalList283` | sub_4BDA18 L170867; u16 count + two u32 lists + u32 trailer L170895-170919 | 兩 list/trailer 語意 unknown |
| recv_tcp | 284 | `StateHashRequest` | no payload read; triggers sub_4BAE58 L168650 send333 state hash | hash 輸入細節 unknown |
| recv_tcp | 286 | `SystemMessageTrigger286` | CChatStage dispatch L159417; no payload read, shows stored system string | stored string 來源 inferred |
| recv_tcp | 289 | `Feature32Flag289` | CStage dispatch L171094; u8 -> sub_55F830 when feature32 enabled | flag enum unknown |
| send_tcp | 83 | `SessionResyncRequest83` | empty payload; sent by sub_4B94A6 L167025 after recv75 session resync | 與 send338 分工 unknown |
| send_tcp | 284 | `RegistrationUrlLog` | registration URL opener; u8 + two strings L170291-170305, VinaIDRegUrl/Nexon register context | 三欄位逐欄名稱 unknown |
| send_tcp | 332 | `FeatureFlagReport` | sub_4B8F3F L166419; u32 feature code from sub_4B8B1B L166213 (163/1/36/22/13/4/0 by feature bits) | code 對照表 inferred |
| send_tcp | 333 | `StateHashReport` | sub_4BAE58 L168650; u32 hash/checksum-like value sub_4A237F L168663 | hash 輸入 unknown |
| send_tcp | 338 | `SessionResyncRequest338` | empty payload; sent after recv75 when feature32 gated, sub_4B94A6 L167025 | 與 send83 分工 unknown |
| send_tcp | 74 | `UserStateReport74` | sub_5ED25A L444773; callers L284032, L292170, L359084, L364209 | id 對象名稱 unknown |
| send_tcp | 296 | `LobbySyncRequest296` | sub_4A49D8 L148536 empty payload; caller CLobbyStage::sub_4C99DC L181699 after send311 | exact request purpose unknown; adjacent SMS 297-300 context only |
| send_tcp | 311 | `UserMapSyncRequest311` | sub_4A4A0F L148549 empty payload, once-only flag this+2491; caller CLobbyStage::sub_4C99DC L181694 | reply opcode inferred (recv256 candidate) |
| send_tcp | 323 | `UserTargetSelect323` | sub_4BAC7B L168561; global button/menu callers L100905/L100957, stage callers L174267/L191805 | second u8 名稱 unknown |

### 殘餘 unknown 分類（entry/primary 皆 1 列）

| 列 | 分類 | 證據 |
|---|---|---|
| recv55 | no-handler/server-only + 無字串 | CStage dispatch L171347 fallthrough；secondary handlers 全掃無 opcode55 handler，無讀取、無 UI/send 後續 |

### 漏收裁決（與 family03 共用全掃）

Component list vtable+36 與 CStage secondary handler 全掃結果見 family03 第三階段章節：所有間接 opcode 皆已在 registry，無漏收；`CScriptObject sub_522E6C` 的 u16 1..7 為 recv149 envelope 內 script subtype，非 opcode，不新增 row。本家族僅補上既有 registry 的 send74/296/311/323 semantic entry，非新 opcode。

