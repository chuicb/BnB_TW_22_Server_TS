# Evidence: semantics-06-misc

來源 CA.exe_0_y06j.c 行號；VA 為函數 VA。


## recv_tcp 9 CrashDumpOffsetRequest

- 0x004BDBF5 dispatch L171260 stage=CStage/CTitleStage reads=u32 strings=[]
- field0 u32 field0 [unknown] VA 004B8D42 L166321 lDistanceToMove = sub_697580(a1);

## recv_tcp 14 TimeSyncReplyStub

- 0x004BDBF5 dispatch L171235 stage=CStage/CTitleStage reads=(none extracted) strings=[]

## recv_tcp 16 QMarkDataSync

- 0x004BDBF5 dispatch L171238 stage=CStage/CTitleStage reads=u8 u8 u32 u32 u32 u32 u32 string u8 bytes_compressed u32 u8 u32 string strings=['Cannot open a file called as QMARK_STREAM_FILE_NAME with a write right.', 'qmarksfn.ssd']
- 0x004F672F dispatch L220188 stage=CGameStage reads=(none extracted) strings=[]
- field0 u8 field0 [unknown] VA 004BB82A L169197 v1 = (unsigned __int8)sub_6974B0(a1);
- field1 u8 field1 [unknown] VA 004BB82A L169198 v2 = sub_6974B0(a1);
- field2 u32 field2 [unknown] VA 004BB82A L169199 v6 = sub_697580(a1);
- field3 u32 field3 [unknown] VA 004BB82A L169200 v7 = sub_697580(a1);
- field4 u32 field4 [unknown] VA 004BB82A L169204 v3 = sub_697580(a1);
- field5 u32 field5 [unknown] VA 004BB82A L169205 v4 = sub_697580(a1);
- field6 u32 field6 [unknown] VA 004BB82A L169206 v8 = sub_697580(a1);
- field7 string field7 [unknown] VA 004BB82A L169212 sub_698270(a1, v10);
- field8 u8 field8 [unknown] VA 004BB82A L169219 if ( sub_6974B0(a1) != 0 )
- field9 bytes_compressed field9 [unknown] VA 005B988A L398214 sub_697660(a2, (int)v8);
- field10 u32 field10 [unknown] VA 005935DC L361935 i_1 = sub_697580(a2);
- field11 u8 field11 [unknown] VA 005935DC L361945 v5 = sub_6974B0(a2);
- field12 u32 field12 [unknown] VA 005935DC L361948 *(_DWORD *)(v7 + v6) = sub_697580(a2);
- field13 string field13 [unknown] VA 005935DC L361949 v8 = (void **)sub_698290(a2, v10);

## recv_tcp 17 GlobalStateSignal17

- 0x004BDBF5 dispatch L171240 stage=CStage/CTitleStage reads=(none extracted) strings=[]

## recv_tcp 18 GlobalPair18

- 0x004BDBF5 dispatch L171223 stage=CStage/CTitleStage reads=u32 u32 strings=[]
- field0 u32 field0 [unknown] VA 004BDBF5 L171225 v9 = sub_697580(a3);
- field1 u32 field1 [unknown] VA 004BDBF5 L171226 v10 = sub_697580(a3);

## recv_tcp 22 LadderChannelAlert

- 0x004BDBF5 dispatch L171298 stage=CStage/CTitleStage reads=u8 u32 string strings=['AlertLosingChannelConnection_Ladder']
- field0 u8 field0 [unknown] VA 004BB98F L169258 v3 = (unsigned __int8)sub_6974B0(a2);
- field1 u32 field1 [unknown] VA 004BB98F L169263 v4 = sub_697580(a2);
- field2 string field2 [unknown] VA 004BB98F L169291 sub_698270(a2, v12);

## recv_tcp 26 SystemMessage

- 0x004B0A63 dispatch L159238 stage=CChatStage reads=(none extracted) strings=[]
- field0 u8 show_flag [inferred] L155655 VA 004AC937
- field1 string message_text [inferred] sub_698270 in sub_4AC937 L155644-155679

## recv_tcp 27 EventCouponGoldFlagNotice

- 0x004B0A63 dispatch L159241 stage=CChatStage reads=u8 string strings=['eventCoupon', 'eventGoldFlag']
- field0 u8 field0 [unknown] VA 004AC9BE L155703 n21 = sub_6974B0(i);
- field1 string field1 [unknown] VA 004AC9BE L155706 sub_698270(i, v15);

## recv_tcp 31 EventListText

- 0x004B0A63 dispatch L159246 stage=CChatStage reads=string strings=['    --- end of events ---\\n']
- field0 u16 count [inferred] L156988 VA 004AE20E loop
- field1 string[count] event_lines [inferred] loop in sub_4AE20E L156971-157024; --- end of events ---

## recv_tcp 33 DynamicImageData

- 0x004BDBF5 dispatch L171336 stage=CStage/CTitleStage reads=u32 u16 u32 bytes strings=[]
- field0 u32 field0 [unknown] VA 004B8D5F L166335 v6 = sub_697580(a1);
- field1 u16 field1 [unknown] VA 004B8D5F L166336 v2 = (_DWORD *)(unsigned __int16)sub_697510(a1);
- field2 u32 field2 [unknown] VA 004B8D5F L166337 Size = sub_697580(a1);
- field3 bytes field3 [unknown] VA 004B8D5F L166339 sub_697640(a1, lpBuffer, Size);

## recv_tcp 40 ClientNoticeMessage

- 0x005654E8 dispatch L319344 stage=CLoginStageChina reads=bytes_compressed strings=['Client_NoticeMsg']
- field0 bytes_compressed field0 [unknown] VA 005643A0 L318663 sub_697660(a1, (int)v2);

## recv_tcp 50 PermissionList

- 0x004BDBF5 dispatch L171342 stage=CStage/CTitleStage reads=u32 u8 strings=[]
- field0 u32 field0 [unknown] VA 004A27CB L146524 v6 = sub_697580(a2);
- field1 u8 field1 [unknown] VA 004A27CB L146529 v12 = sub_6974B0(a2);

## recv_tcp 55 GlobalSignal55

- 0x004BDBF5 dispatch L171347 stage=CStage/CTitleStage reads=(none extracted) strings=[]

## recv_tcp 57 ServerScheduleAndTime

- 0x004B0A63 dispatch L159178 stage=CChatStage reads=u32 u32 u32 u32 u32 u32 u32 u32 u32 u32 u32 u32 u32 u32 strings=['CLOSE = %02d:%02d\\n', 'CLOSE = Not defined\\n', 'OPEN  = %02d:%02d\\n', 'OPEN  = Not defined\\n', 'RANKGEN START  = %02d:%02d\\nRANKGEN FINISH = %02d:%02d\\n', 'SERVER FROZE   = %02d:%02d\\nSERVER RELEASE = %02d:%02d\\n']
- field0 u32[14] open_h,open_m,close_h,close_m,rankgen_start_h,rankgen_start_m,rankgen_finish_h,rankgen_finish_m,freeze_h,freeze_m,release_h,release_m,server_h,server_m [inferred] reads L153589-153602 VA 004A9D9E; format strings L153610-153629; discarded u32s are the minute fields by format pairing

## recv_tcp 58 PrizeAnnouncement

- 0x004B0A63 dispatch L159184 stage=CChatStage reads=u32 u32 string string strings=['BasketItemPrize%d', 'GachaponItemPrize%d']
- field0 u32 field0 [unknown] VA 004A8537 L152282 v3 = sub_697580(i);
- field1 u32 field1 [unknown] VA 004A8537 L152283 v13 = sub_697580(i);
- field2 string field2 [unknown] VA 004A8537 L152284 sub_698270(i, v17);
- field3 string field3 [unknown] VA 004A8537 L152285 sub_698270(i, v20);

## recv_tcp 60 SessionData60

- 0x004BDBF5 dispatch L171216 stage=CStage/CTitleStage reads=u32 u32 string strings=[]
- field0 u32 field0 [unknown] VA 005C578E L408730 i_1 = sub_697580(a2);
- field1 u32 field1 [unknown] VA 005C578E L408737 v12 = (char *)sub_697580(a2);
- field2 string field2 [unknown] VA 005C578E L408738 v4 = (void **)sub_698290(a2, v9);

## recv_tcp 63 UserItemList63

- 0x004BDBF5 dispatch L171167 stage=CStage/CTitleStage reads=u16 strings=[]
- field0 u16 count [inferred] L366803 VA 00598BEC
- field1 UserItem[count] item_records [unknown] loop sub_598BEC L366792-366829

## recv_tcp 75 SessionResyncTrigger

- 0x004BDBF5 dispatch L171186 stage=CStage/CTitleStage reads=(none extracted) strings=[]
- field0 u32 session_a [unknown] L408730 VA 005C578E via sub_5D9F0B
- field1 u32 session_b [unknown] L408737
- field2 string session_text [unknown] sub_698290 in sub_5C578E L408711-408758

## recv_tcp 76 SessionTokenConfirm

- 0x004BDBF5 dispatch L171189 stage=CStage/CTitleStage reads=u32 strings=[]
- field0 u32 field0 [unknown] VA 004B945F L167011 v2 = sub_697580(a1);

## recv_tcp 77 OperatorAnnouncement

- 0x004B0A63 dispatch L159193 stage=CChatStage reads=u8 string strings=['\ueff5 :']
- field0 u8 field0 [unknown] VA 004A9245 L153026 v46 = (char *)(unsigned __int8)sub_6974B0(i);
- field1 string field1 [unknown] VA 004A9245 L153029 sub_698270(i, v57);

## recv_tcp 89 GlobalValue89

- 0x004BDBF5 dispatch L171160 stage=CStage/CTitleStage reads=u8 u32 strings=[]
- field0 u8 field0 [unknown] VA 004B992F L167327 v1 = (unsigned __int8)sub_6974B0(a1);
- field1 u32 field1 [unknown] VA 004B992F L167328 v2 = sub_697580(a1);

## recv_tcp 99 StageTransitionTrigger99

- 0x004BDBF5 dispatch L171113 stage=CStage/CTitleStage reads=(none extracted) strings=[]
- 0x0053C550 dispatch L285343 stage=CShopStageNew reads=(none extracted) strings=[]
- 0x00574380 dispatch L331723 stage=CUserMarketStage reads=(none extracted) strings=[]
- field0 u16 command_11_triggers_send78 [inferred] L167559-167565 VA 004B9D81

## recv_tcp 120 EventBonusNotice

- 0x004B0A63 dispatch L159195 stage=CChatStage reads=u8 string u16 u16 u8 u16 u16 u8 u16 u8 u16 u8 string u16 u16 strings=['BossKillLucciBonus', 'CoupleLucciBonus', 'ImperialLoseBonus', 'ImperialUpgradeRoom', 'RabbitHunterLucciBonus', 'eventExpUp']
- field0 u8 bonus_subtype [proved] switch L153949 VA 004AA868; cases 0.. in delegate
- field1 variable subtype_payload [unknown] per-case u16/u8/string reads L153952-154283

## recv_tcp 122 GlobalNotice122

- 0x004BDBF5 dispatch L171119 stage=CStage/CTitleStage reads=u8 u32 string strings=[]
- field0 u8 field0 [unknown] VA 004BB3AE L168953 v3 = (unsigned __int8)sub_6974B0(a2);
- field1 u32 field1 [unknown] VA 004BB3AE L168954 v4 = sub_697580(a2);
- field2 string field2 [unknown] VA 004BB3AE L168955 sub_698290(a2, v5);

## recv_tcp 123 GlobalPairList123

- 0x004BDBF5 dispatch L171122 stage=CStage/CTitleStage reads=u8 u8 u8 strings=[]
- field0 u8 field0 [unknown] VA 004B956B L167070 result = sub_6974B0(a1);
- field1 u8 field1 [unknown] VA 004B956B L167077 v3 = (unsigned __int8)sub_6974B0(a1);
- field2 u8 field2 [unknown] VA 004B956B L167078 v4 = sub_6974B0(a1);

## recv_tcp 131 Event2004NameMatch

- field0 string event_name [inferred] sub_698290 L228596 VA 004FF169; compared to slot names

## recv_tcp 185 UserRestrictNotice

- 0x004B6418 dispatch L163970 stage=CChattingStage reads=u8 strings=['UserRestrict%d', 'UserRestrictEternal%d']
- 0x004BDBF5 dispatch L171125 stage=CStage/CTitleStage reads=u8 strings=['UserRestrict%d', 'UserRestrictEternal%d']
- field0 u8 field0 [unknown] VA 004B4041 L162176 v3 = sub_6974B0(a2);

## recv_tcp 186 GlobalPair186

- 0x004BDBF5 dispatch L171131 stage=CStage/CTitleStage reads=u32 u32 strings=[]
- field0 u32 field0 [unknown] VA 004B93FD L166978 v1 = sub_697580(a1);
- field1 u32 field1 [unknown] VA 004B93FD L166979 v2 = sub_697580(a1);

## recv_tcp 188 UserData188

- 0x004BDBF5 dispatch L171134 stage=CStage/CTitleStage reads=u8 u32 strings=[]
- field0 u8 field0 [unknown] VA 005953FE L363618 i_1 = (unsigned __int8)sub_6974B0(a2);
- field1 u32 field1 [unknown] VA 005953FE L363625 j_1 = sub_697580(a2);

## recv_tcp 189 DynamicImageCacheSync

- 0x004BDBF5 dispatch L171139 stage=CStage/CTitleStage reads=u8 bytes_compressed strings=['Cannot open a file called as DYNAMICIMG_CACHE_FILE with a write right.', 'fxdynimginfo.ssd']
- field0 u8 field0 [unknown] VA 0049E093 L141925 if ( sub_6974B0(a2) == 0 )
- field1 bytes_compressed field1 [unknown] VA 0049E093 L141929 sub_697660(a2, (int)v9);

## recv_tcp 191 BannedByHackNotice

- 0x004B0A63 dispatch L159170 stage=CChatStage reads=u8 strings=['BannedByHack', 'BannedByHack2']
- 0x004F672F dispatch L220100 stage=CGameStage reads=u8 strings=['BannedByHack', 'BannedByHack2']
- field0 u8 player_slot [inferred] L156232-156233 VA 004AD3CA j[slot+153]

## recv_tcp 193 CompressedData193

- 0x004BDBF5 dispatch L171103 stage=CStage/CTitleStage reads=bytes_compressed strings=[]
- field0 bytes_compressed field0 [unknown] VA 004B95B0 L167094 sub_697660(a1, (int)v1);

## recv_tcp 194 UserData194

- 0x004BDBF5 dispatch L170997 stage=CStage/CTitleStage reads=u8 u32 strings=[]
- field0 u8 field0 [unknown] VA 00595272 L363552 i_1 = (unsigned __int8)sub_6974B0(a2);
- field1 u32 field1 [unknown] VA 00595272 L363560 v13 = sub_697580(a2);

## recv_tcp 196 UserData196

- 0x004BDBF5 dispatch L171000 stage=CStage/CTitleStage reads=u8 u32 string strings=[]
- field0 u8 field0 [unknown] VA 00597040 L365152 i_1 = (unsigned __int8)sub_6974B0(a2);
- field1 u32 field1 [unknown] VA 00597040 L365174 i = sub_697580(a2);
- field2 string field2 [unknown] VA 00597040 L365175 sub_698270(a2, v12);

## recv_tcp 197 UserItemList197

- 0x004BDBF5 dispatch L171003 stage=CStage/CTitleStage reads=(none extracted) strings=[]
- field0 u16 count [inferred] L366803 VA 00598BEC
- field1 UserItem[count] item_records [unknown] loop sub_598BEC L366792-366829

## recv_tcp 200 CompressedData200

- 0x004BDBF5 dispatch L171005 stage=CStage/CTitleStage reads=bytes_compressed strings=[]
- field0 bytes_compressed field0 [unknown] VA 004B95F7 L167108 sub_697660(a1, (int)v1);

## recv_tcp 203 EventGiftNotice

- 0x004BDBF5 dispatch L171008 stage=CStage/CTitleStage reads=u8 u8 u8 u32 u32 u8 u16 string string strings=['BuyItemBagForImperialPresent', 'BuyItemBagForPresent', 'EventExp', 'EventLucci', 'GivePresent2', 'GivePresentCoupleNiddle']
- field0 u8 field0 [unknown] VA 005954D2 L363811 v139 = (unsigned __int8)sub_6974B0(a2);
- field1 u8 field1 [unknown] VA 005954D2 L363821 v2 = sub_6974B0(v143);
- field2 u8 field2 [unknown] VA 005954D2 L363833 n201 = (unsigned __int8)sub_6974B0(v143);
- field3 u32 field3 [unknown] VA 005954D2 L363834 v146 = sub_697580(v3);
- field4 u32 field4 [unknown] VA 005954D2 L363835 n0x10000000_5 = sub_697580(v3);
- field5 u8 field5 [unknown] VA 005954D2 L363836 v5 = (unsigned __int8)sub_6974B0(v3);
- field6 u16 field6 [unknown] VA 005954D2 L363837 v6 = sub_697510(v3);
- field7 string field7 [unknown] VA 005954D2 L363838 sub_698270(v143, n0x10000000_24);
- field8 string field8 [unknown] VA 005954D2 L363839 sub_698270(v143, v150);

## recv_tcp 205 DynamicMapCacheSync

- 0x004BDBF5 dispatch L171011 stage=CStage/CTitleStage reads=bytes_compressed strings=['Cannot open a file called as DYNAMICMAP_CACHE_FILE with a write right.', 'fxdynmapinfo.ssd']
- field0 bytes_compressed field0 [unknown] VA 004E0131 L199659 sub_697660(a2, (int)v8);

## recv_tcp 206 CompressedData206

- 0x004BDBF5 dispatch L171014 stage=CStage/CTitleStage reads=bytes_compressed strings=[]
- field0 bytes_compressed field0 [unknown] VA 005180A6 L251600 sub_697660(a2, (int)v8);

## recv_tcp 207 AntiCheatMacroConfig

- 0x004BDBF5 dispatch L171017 stage=CStage/CTitleStage reads=u8 u32 u8 u16 u32 u8 u8 strings=[]
- field0 u8 flag_929D6C_92 [unknown] L170141 VA 004BCABF
- field1 u32 value_4E0207 [unknown] L170142-170143
- field2 u8 macro_detector_param [inferred] L170144-170145 CHighLevelMacroDetector
- field3 u16 global_9757A0 [unknown] L170146
- field4 u32 global_9757A4 [unknown] L170147
- field5 u8 count [inferred] L170148-170155 loop
- field6 u8[count] entries [unknown] L170157-170158

## recv_tcp 210 CompressedData210

- 0x004BDBF5 dispatch L171020 stage=CStage/CTitleStage reads=bytes_compressed strings=[]
- field0 bytes_compressed field0 [unknown] VA 004B966A L167146 sub_697660(a1, (int)v1);

## recv_tcp 211 StockContainer211

- 0x004BDBF5 dispatch L171023 stage=CStage/CTitleStage reads=u32 u8 u32 u8 strings=[]
- field0 u32 field0 [unknown] VA 0055D805 L313048 *(this + 5) = sub_697580(i);
- field1 u8 field1 [unknown] VA 0055D805 L313049 j_1 = sub_6974B0(i);
- field2 u32 field2 [unknown] VA 0055D805 L313048 *(this + 5) = sub_697580(i);
- field3 u8 field3 [unknown] VA 0055D805 L313049 j_1 = sub_6974B0(i);

## recv_tcp 213 NexonClubChangeResult

- 0x004BDBF5 dispatch L171026 stage=CStage/CTitleStage reads=u8 u8 string strings=['ErrInChangeNXClub', 'NXClubHasChanged']
- field0 u8 field0 [unknown] VA 004BC337 L169736 v1 = (unsigned __int8)sub_6974B0(a1);
- field1 u8 field1 [unknown] VA 004BC337 L169737 v11 = (unsigned __int8)sub_6974B0(a1);
- field2 string field2 [unknown] VA 004BC337 L169742 sub_698270(a1, v13);

## recv_tcp 224 ShopConnectionState224

- 0x00549E03 dispatch L296396 stage=via 0x004BDBF5 L171315 reads=u8 u32 u32 u32 string u8 strings=[]
- 0x004BDBF5 dispatch L171029 stage=CStage/CTitleStage reads=(none extracted) strings=[]
- field0 u8 field0 [unknown] VA 005493B7 L295866 if ( sub_6974B0(a1) == 1 )
- field1 u32 field1 [unknown] VA 00546C6B L293720 v1 = sub_697580(a1);
- field2 u32 field2 [unknown] VA 00546C6B L293722 v2 = sub_697580(a1);
- field3 u32 field3 [unknown] VA 00546C6B L293724 v3 = sub_697580(a1);
- field4 string field4 [unknown] VA 00546C6B L293728 sub_698270(a1, v6);
- field5 u8 field5 [unknown] VA 00546C6B L293735 if ( sub_6974B0(a1) != 0 )

## recv_tcp 232 GlobalPair232

- 0x004BDBF5 dispatch L171032 stage=CStage/CTitleStage reads=u32 u32 strings=[]
- field0 u32 field0 [unknown] VA 004B9423 L166990 v1 = sub_697580(a1);
- field1 u32 field1 [unknown] VA 004B9423 L166991 v2 = sub_697580(a1);

## recv_tcp 235 GlobalPair235

- 0x004BDBF5 dispatch L171035 stage=CStage/CTitleStage reads=u32 u32 strings=[]
- field0 u32 field0 [unknown] VA 004B9D05 L167526 v1 = sub_697580(a1);
- field1 u32 field1 [unknown] VA 004B9D05 L167527 v2 = sub_697580(a1);

## recv_tcp 237 GlobalTable237

- 0x004BDBF5 dispatch L171038 stage=CStage/CTitleStage reads=u16 u16 u16 u16 strings=[]
- field0 u16 count [inferred] L168103 VA 004BA3ED
- field1 u16[3][count] rows [unknown] L168108-168111 loop

## recv_tcp 240 UserSimpleInfo240

- 0x004BDBF5 dispatch L171041 stage=CStage/CTitleStage reads=u8 string u8 u8 u32 u16 u32 u32 u32 u32 u8 u16 u16 u16 u16 strings=[]
- field0 u8 field0 [unknown] VA 004A522B L148954 v3 = (unsigned __int8)sub_6974B0(a2);
- field1 string field1 [unknown] VA 004A4FBD L148834 sub_698270(a2, String2);
- field2 u8 field2 [unknown] VA 004A4FBD L148839 v4 = sub_6974B0(a2);
- field3 u8 field3 [unknown] VA 004A4FBD L148841 v5 = sub_6974B0(a2);
- field4 u32 field4 [unknown] VA 004A4FBD L148843 v6 = sub_697580(a2);
- field5 u16 field5 [unknown] VA 004A4FBD L148845 v7 = sub_697510(a2);
- field6 u32 field6 [unknown] VA 004A4FBD L148847 v8 = sub_697580(a2);
- field7 u32 field7 [unknown] VA 004A4FBD L148851 v10 = sub_697580(a2);
- field8 u32 field8 [unknown] VA 004A4FBD L148854 *(_DWORD *)(this + 92) = sub_697580(a2);
- field9 u32 field9 [unknown] VA 004A4FBD L148855 v11 = sub_697580(a2);
- field10 u8 field10 [unknown] VA 004A4FBD L148857 v12 = sub_6974B0(a2);
- field11 u16 field11 [unknown] VA 004A4FBD L148859 *(_DWORD *)(this + 108) = (unsigned __int16)sub_697510(a2);
- field12 u16 field12 [unknown] VA 004A4FBD L148860 *(_DWORD *)(this + 356) = (unsigned __int16)sub_697510(a2);
- field13 u16 field13 [unknown] VA 004A4FBD L148861 *(_DWORD *)(this + 360) = (unsigned __int16)sub_697510(a2);
- field14 u16 field14 [unknown] VA 004A4FBD L148862 *(_DWORD *)(this + 364) = (unsigned __int16)sub_697510(a2);

## recv_tcp 241 GradeLadderNotice

- 0x004C86A2 dispatch L180383 stage=CLobbyStage/CLobbyStageGuild reads=string u32 u32 u32 u32 u32 u32 u32 strings=['GradeNotice_InformGradeDown', 'GradeNotice_InformGradeUp', 'GradeNotice_InformLadderRank', 'GradeNotice_InformLadderRank_Down', 'GradeNotice_InformLadderRank_Up', 'GradeNotice_InformWPDecrease']
- field0 string user_name [inferred] L178526 VA 004C5FB4
- field1 i32 grade_value [inferred] L178527,178554
- field2 u32 wp_value [unknown] L178528
- field3 i32 ladder_rank [inferred] L178529,178609
- field4 i32 grade_delta_signed [inferred] L178530,178536-178564
- field5 i32 wp_delta_signed [inferred] L178531,178757
- field6 i32 ladder_delta_signed [inferred] L178532,178591-178745
- field7 u32 value_20 [unknown] L178533

## recv_tcp 246 NewMailNotice

- 0x005E3AC9 dispatch L436906 stage=via 0x004BDBF5 L171310 reads=u8 strings=['NM/Dlg_NM-ListBt_MailNew']
- field0 u8 field0 [unknown] VA 005E369D L436675 result = sub_6974B0(a2);

## recv_tcp 248 QuestUpdate248

- 0x004BDBF5 dispatch L171044 stage=CStage/CTitleStage reads=u8 u32 u32 bytes[0x1Cu] strings=[]
- 0x00552332 dispatch L302886 stage=via 0x00549E03 L296415 reads=u8 u32 u32 bytes[0x1Cu] strings=[]
- field0 u8 quest_slot [inferred] L167582-167586 VA 004B9DB6
- field1 u32 discarded_or_quest_id [unknown] L167583
- field2 u32 quest_field [unknown] L409645 VA 005C649C
- field3 bytes[28] quest_record [unknown] L409651 VA 005C649C

## recv_tcp 256 UserMapSync256

- 0x004BDBF5 dispatch L171062 stage=CStage/CTitleStage reads=u8 u32 u8 strings=[]
- field0 u8 field0 [unknown] VA 004A527F L148993 if ( sub_6974B0(a2) != 0 )
- field1 u32 field1 [unknown] VA 004A527F L149002 v6 = sub_697580(a2);
- field2 u8 field2 [unknown] VA 004A527F L149004 v8 = sub_6974B0(a2);

## recv_tcp 260 GlobalFlag260

- 0x004BDBF5 dispatch L171065 stage=CStage/CTitleStage reads=u8 strings=[]
- field0 u8 field0 [unknown] VA 004BDBF5 L171067 v30 = sub_6974B0(a3);

## recv_tcp 262 ShopData262

- 0x00549E03 dispatch L296398 stage=via 0x004BDBF5 L171315 reads=u32 u8 u32 string strings=[]
- field0 u32 field0 [unknown] VA 005935DC L361935 i_1 = sub_697580(a2);
- field1 u8 field1 [unknown] VA 005935DC L361945 v5 = sub_6974B0(a2);
- field2 u32 field2 [unknown] VA 005935DC L361948 *(_DWORD *)(v7 + v6) = sub_697580(a2);
- field3 string field3 [unknown] VA 005935DC L361949 v8 = (void **)sub_698290(a2, v10);

## recv_tcp 265 ChallengeEchoRequest

- 0x004BDBF5 dispatch L171070 stage=CStage/CTitleStage reads=u32 string u32 strings=[]
- field0 u32 challenge_a [unknown] L168972 VA 004BB408
- field1 string challenge_text [unknown] L168973
- field2 u32 challenge_b [unknown] L168975

## recv_tcp 268 UserSlotData268

- 0x004BDBF5 dispatch L171073 stage=CStage/CTitleStage reads=u8 u32 u32 u32 u32 strings=[]
- field0 u8 field0 [unknown] VA 004B9E20 L167611 i_1 = (void *)(unsigned __int8)sub_6974B0(a1);
- field1 u32 field1 [unknown] VA 005832DB L345838 v3 = sub_697580(a2);
- field2 u32 field2 [unknown] VA 005832DB L345844 v5[0] = sub_697580(a2);
- field3 u32 field3 [unknown] VA 005832DB L345845 v5[1] = sub_697580(a2);
- field4 u32 field4 [unknown] VA 005832DB L345846 v5[2] = sub_697580(a2);

## recv_tcp 281 FeatureFlagRequest

- 0x004BDBF5 dispatch L171079 stage=CStage/CTitleStage reads=(none extracted) strings=[]

## recv_tcp 282 GlobalList282

- 0x004BDBF5 dispatch L171082 stage=CStage/CTitleStage reads=u32 u32 strings=[]
- field0 u16 count [inferred] L168620 VA 004BAD83
- field1 u32[count] entries [unknown] L168630 loop
- field2 u32 trailer [unknown] L168640

## recv_tcp 283 GlobalList283

- 0x004BDBF5 dispatch L171085 stage=CStage/CTitleStage reads=u32 u32 u32 strings=[]
- field0 u16 count [inferred] L170895 VA 004BDA18
- field1 u32[count] list_a [unknown] L170900 loop
- field2 u32[count] list_b [unknown] L170909 loop
- field3 u32 trailer [unknown] L170916

## recv_tcp 284 StateHashRequest

- 0x004BDBF5 dispatch L171088 stage=CStage/CTitleStage reads=(none extracted) strings=[]

## recv_tcp 286 SystemMessageTrigger286

- 0x004B0A63 dispatch L159417 stage=CChatStage reads=(none extracted) strings=[]

## recv_tcp 287 NexonClubDialogTrigger

- 0x004B0A63 dispatch L159420 stage=CChatStage reads=(none extracted) strings=[]

## recv_tcp 288 ToggleItemUnlimitedNotice

- 0x004B0A63 dispatch L159453 stage=CChatStage reads=(none extracted) strings=[]

## recv_tcp 289 GlobalFlag289

- 0x004BDBF5 dispatch L171091 stage=CStage/CTitleStage reads=u8 strings=[]
- field0 u8 field0 [unknown] VA 004BDBF5 L171094 n2 = sub_6974B0(a3);

## send_tcp 7 CrashInfoFilenameReport

- 0x005A885A L381947  str_u16len((int)v2)@L381951
- 0x005D090B L419571  str_u16len((int)v1)@L419575
- field0 str_u16len field0((int)v2) [unknown] 0x005A885A L381951 CSendPacket::sub_6956C0(v3, (int)v2);

## send_tcp 8 CrashDumpChunkOrEnd

- 0x005D06FA L419482  u8(1)@L419484; u32(NumberOfBytesRead)@L419485; bytes_raw((int)lpValueName, NumberOfBytesRead)@L419486
- 0x005D137C L420066  u8(0)@L420068; u32(v6)@L420069
- field0 u8 chunk_flag_1_or_end_0 [inferred] L419484 VA 005D06FA; L420068 VA 005D137C
- field1 u32 byte_count_or_end_value [inferred] L419485; L420069
- field2 bytes_raw dump_bytes_chunk_only [inferred] L419486 Crash_CA.dmp

## send_tcp 14 TimeSyncPing

- 0x005AA9CC L383931  u32(Time)@L383933; u32(v3)@L383934
- field0 u32 client_time_ms [proved] timeGetTime() L383929-383933 VA 005AA9CC
- field1 u32 stored_value_974D8C_24 [unknown] L383930,383934 VA 005AA9CC

## send_tcp 40 PermissionListRequest

- 0x004A29A1 L146632  u8(0)@L146633
- field0 u8 field0(0) [unknown] 0x004A29A1 L146633 CSendPacketBase::sub_695630(v1, 0);

## send_tcp 44 QuestActionRequest

- 0x00551AE2 L302544 CQuestWnd u8(*((unsigned __int8 *)this + 304))@L302546; u32(v12)@L302547; u32(n0x14)@L302548
- field0 u8 quest_tab_or_type [unknown] L302546 VA 00551AE2
- field1 u32 quest_value [unknown] L302547
- field2 u32 quest_index [inferred] L302548; marks this+10*idx+114

## send_tcp 83 GlobalSyncRequest83

- 0x004B94A6 L167045  

## send_tcp 284 RegistrationUrlLog

- 0x004BCB70 L170285  u8(n0xB)@L170291; str_u16len((int)v64)@L170297; str_u16len((int)v64)@L170305
- 0x004BCB70 L170408  u8(n0xB)@L170410; str_u16len((int)v61)@L170416; str_u16len((int)v61)@L170424
- 0x004BCB70 L170453  u8(n0xB)@L170457; str_u16len((int)v64)@L170463; str_u16len((int)v64)@L170471
- field0 u8 field0(n0xB) [unknown] 0x004BCB70 L170291 CSendPacketBase::sub_695630(v33, n0xB);
- field1 str_u16len field1((int)v64) [unknown] 0x004BCB70 L170297 CSendPacket::sub_6956C0(v33, (int)v64);
- field2 str_u16len field2((int)v64) [unknown] 0x004BCB70 L170305 CSendPacket::sub_6956C0(v33, (int)v64);

## send_tcp 303 EventQuestInfoRequest

- 0x004BB107 L168854 CStage u8(i)@L168856
- 0x0055195E L302416  u8(a2)@L302418
- 0x005382EA L282270  
- field0 u8 slot_index [inferred] L168854-168856 VA 004BB107 loop i

## send_tcp 320 ChallengeEchoResponse

- 0x004BB408 L168976  u32(v1)@L168978; str_u16len((int)v4)@L168979; u32(v2)@L168980
- field0 u32 echo_a [proved] L168978 VA 004BB408 = recv265 field0
- field1 string echo_text [proved] L168979
- field2 u32 echo_b [proved] L168980

## send_tcp 332 FeatureFlagReport

- 0x004B8F3F L166426  u32(v0)@L166429
- field0 u32 field0(v0) [unknown] 0x004B8F3F L166429 CSendPacket::sub_695670(v1, v0);

## send_tcp 333 StateHashReport

- 0x004BAE58 L168661  u32(v1)@L168664
- field0 u32 field0(v1) [unknown] 0x004BAE58 L168664 CSendPacket::sub_695670(v2, v1);

## send_tcp 338 GlobalSyncRequest338

- 0x004B94A6 L167050  

## 14 無欄位 / 69 空讀取關鍵證據
- recv0: vtable+180 PE slot, CShopConnectionMan ctor L269569, sub_52A23C L269876-269880
- bootstrap: sub_5A1E40 L375877-375941; delegates L141914/L419200/L425651/L412179
- component delegates: L228586(131), L242511(150), L235431(152), L263283(155), L234928(159), L242734(160), L242648(161), L222110(178), L222879(179), L242335(266)
- objdump: 0x4B8D5C ret 4 (recv14 stub); 0x4B719E jmp 0x4B070C (recv21 thunk)
- vtable slots PE-read: +228 shop-connect impls, +328 packet-object impls, +340/+356 practice impls
- singletons: dword_92E6F4=CShopConnectionMan, dword_92DB70=CPermissionMan, dword_92AAC8=CNexonClubDlg, dword_92DBEC=CUserMap, dword_92A1BC=CGuildLib

## 第三階段證據（子任務 D caller/handler join）

### recv_tcp 14 `TimeSyncReplyStub` (inferred)
- Phase3 caller/handler join: vtable+200 impl 0x4B8D5C ret 4 stub; payload ignored; pairing send14 time ping
- open: 分類已解：stub/server-only；server 回覆內容 client 不讀
- fields: (empty)

### recv_tcp 17 `GlobalStateSignal17` (inferred)
- Phase3 caller/handler join: sub_4B96E5 L167166 -> sub_5AAA5C(dword_929D6C,16); state setter sub_5AAA5C L383950 stores previous state
- open: state16 名稱 unknown
- fields: (empty)

### recv_tcp 18 `TimeSyncPair18` (inferred)
- Phase3 caller/handler join: two u32; first server tick into sub_5AA025 L383232 latency average (timeGetTime-tick, 3 samples), vtable+196(second,first)
- open: second u32 名稱 unknown
- fields: u32:server_tick[inferred], u32:time_sync_value_b[unknown]

### recv_tcp 33 `DynamicImageData` (inferred)
- Phase3 caller/handler join: sub_4B8D5F L166335-166339; u32,u16,u32 size,bytes -> sub_59D0D4 dynamic/guild image cache
- open: id/subtype enum unknown
- fields: u32:image_id[inferred], u16:image_subtype[inferred], u32:byte_size[inferred], bytes:image_bytes[inferred]

### recv_tcp 55 `GlobalSignal55` (unknown)
- Phase3 residual: CStage dispatch L171347 fallthrough；secondary handlers 全掃無 opcode55 handler，無讀取、無 UI/send 後續
- open: 分類：no-handler/server-only + 無字串; CStage dispatch L171347 fallthrough；secondary handlers 全掃無 opcode55 handler，無讀取、無 UI/send 後續
- fields: (empty)

### recv_tcp 60 `SessionKeyValueList60` (inferred)
- Phase3 caller/handler join: sub_5D9F0B -> sub_5C578E L408711; u32 count + count*(u32 id,string) map L408730-408748
- open: key/value 語意 unknown
- fields: u32:entry_count[inferred], record_loop:key_value_entries_u32_string[inferred]

### recv_tcp 63 `UserItemList63` (inferred)
- Phase3 caller/handler join: sub_4B9654 L167126 -> sub_598BEC L366792; u16 count + UserItem records L366803-366821
- open: UserItem record 內部欄位 unknown
- fields: u16:item_count[inferred], UserItem[count]:user_item_records[inferred]

### recv_tcp 75 `SessionResyncTrigger` (inferred)
- Phase3 caller/handler join: sub_5D9F0B -> sub_5C578E L408711 session key-value list; then sub_4B94A6 L167025 triggers send9/83/338
- open: key/value 語意 unknown
- fields: u32:entry_count[inferred], record_loop:key_value_entries_u32_string[inferred]

### recv_tcp 89 `PlayerRecordValue89` (inferred)
- Phase3 caller/handler join: sub_4B992F L167321; u8 player index + u32 value, sub_5ED327 L444854 stores per-index value and derives value/24
- open: value 名稱 unknown
- fields: u8:player_index[inferred], u32:player_record_value[inferred]

### recv_tcp 99 `StageTransitionTrigger99` (inferred)
- Phase3 caller/handler join: sub_4B9D81 L167554; u16 result==11 -> sub_5AA580() + state11
- open: result 其他值名稱 unknown
- fields: u16:result_code[inferred]

### recv_tcp 122 `GlobalNotice122` (inferred)
- Phase3 caller/handler join: sub_4BB3AE L168945; u8,u32,string -> stage vtable+188(this,u8,u32,string)
- open: vtable+188 各 stage 顯示細節未全追
- fields: u8:notice_type[inferred], u32:notice_value[unknown], string:notice_text[inferred]

### recv_tcp 123 `PlayerRecordPairList123` (inferred)
- Phase3 caller/handler join: sub_4B956B L167062; u8 count + count*(u8 index 0/1,u8 value), sub_5ED2DC->sub_5ED196 L444722
- open: value 名稱 unknown
- fields: u8:entry_count[inferred], u8:player_index_value_pairs[inferred], u8:trailer_or_value[unknown]

### recv_tcp 186 `PlayerRecordPair186` (inferred)
- Phase3 caller/handler join: sub_4B93FD L166972; two u32 -> sub_5ED36F per-player record setter
- open: 兩 u32 名稱 unknown
- fields: u32:player_record_value_a[inferred], u32:player_record_value_b[unknown]

### recv_tcp 188 `UserItemSlotUpdate188` (inferred)
- Phase3 caller/handler join: sub_5953FE L363606; u8 slot count, per slot i32 count + item records sub_594ECF, copies fields 37-40 L363618-363639
- open: item record 欄位 37-40 名稱 unknown
- fields: u8:slot_count[inferred], i32_loop:per_slot_item_count[inferred], record_loop:item_records[inferred]

### recv_tcp 193 `FxstockTableBlob193` (inferred)
- Phase3 caller/handler join: sub_4B95B0 L167092-167095 sub_697660 -> sub_593FF6; writes fxstock.ini L362442; reply to send276
- open: ShopItem record 數值欄 unknown
- fields: bytes_compressed:fxstock_smartstream_blob[proved]

### recv_tcp 194 `UserItemSlotList194` (inferred)
- Phase3 caller/handler join: sub_595272 L363527; u8 slot count, per slot i32 count + item records, lookup UserItem table L363552-363578
- open: item record 內部欄位 unknown
- fields: u8:slot_count[inferred], i32_loop:per_slot_item_count[inferred], record_loop:item_records[inferred]

### recv_tcp 196 `UserEquipSlotList196` (inferred)
- Phase3 caller/handler join: sub_597040 L365137; u8 slot count, per slot 8*(u32 item id,string), validates item table L365152-365183
- open: string 欄位名稱 unknown
- fields: u8:slot_count[inferred], record_loop:eight_item_id_string_slots[inferred]

### recv_tcp 197 `UserItemList197` (inferred)
- Phase3 caller/handler join: sub_598BEC L366792; u16 count + UserItem records L366803-366821
- open: UserItem record 內部欄位 unknown
- fields: u16:item_count[inferred], UserItem[count]:user_item_records[inferred]

### recv_tcp 200 `StringtableBlob200` (inferred)
- Phase3 caller/handler join: sub_4B95F7 L167106-167109 sub_697660 -> sub_594136; writes stringtable.ini L362530; reply to send278
- open: string id 對照表內容 unknown
- fields: bytes_compressed:stringtable_smartstream_blob[proved]

### recv_tcp 206 `CompressedRecordList206` (inferred)
- Phase3 caller/handler join: sub_5180A6 L251585; SmartStream u16 count + records (u32,u32,u32,string) L251600-251629
- open: record 三 u32 名稱 unknown
- fields: smartstream_blob:record_list_blob_u16_count_3xu32_string[inferred]

### recv_tcp 210 `PackagemapBlob210` (inferred)
- Phase3 caller/handler join: sub_4B966A L167144-167147 sub_697660 -> sub_59426D; writes packagemap.ini L362578; reply to send281
- open: packagemap 後三 u32 unknown
- fields: bytes_compressed:packagemap_smartstream_blob[proved]

### recv_tcp 211 `StockContainerDelta211` (inferred)
- Phase3 caller/handler join: sub_4B987B L167276; two CStockContainer reads sub_55D805 L313039 (u32 total,u8 count,records), delta applied via sub_5ED522 L167292-167297
- open: stock record 內部欄位 unknown
- fields: stock_container:stock_container_before[inferred], stock_container:stock_container_after[inferred]

### recv_tcp 224 `ShopTableResync224` (inferred)
- Phase3 caller/handler join: secondary shop sub_5493B7 L295863 gate u8==1 -> sub_546C6B L293707; fxstock/stringtable/packagemap adler, global string, feature23 qmark variant, tail table sub_5935DC L293720-293740
- open: global string 與 tail table 語意 unknown
- fields: u8:gate_must_one[inferred], u32:fxstock_adler[inferred], u32:stringtable_adler[inferred], u32:packagemap_adler[inferred], string:global_text[unknown], variant:qmark_variant_feature23[inferred], table:tail_indexed_table[inferred]

### recv_tcp 232 `PlayerRecordPair232` (inferred)
- Phase3 caller/handler join: sub_4B93FD L166972; two u32 -> sub_5ED36F per-player record setter
- open: 兩 u32 名稱 unknown
- fields: u32:player_record_value_a[inferred], u32:player_record_value_b[unknown]

### recv_tcp 235 `PlayerRecordValue235` (inferred)
- Phase3 caller/handler join: player record single-field update; per-player setter family with recv89/123/186/232
- open: value 名稱 unknown
- fields: u32:player_index[inferred], u32:player_record_value[inferred]

### recv_tcp 237 `GlobalTable237` (inferred)
- Phase3 caller/handler join: sub_4BA3ED L168092; u16 count + count*(u16 id,u16,u16,u16) table rows, sets flag L168103-168117
- open: row 後三 u16 名稱 unknown
- fields: u16:row_count[inferred], record_loop:table_rows_id_3xu16[inferred]

### recv_tcp 240 `UserSimpleInfoList240` (inferred)
- Phase3 caller/handler join: sub_4A522B L148945; u8 count + user records sub_4A4FBD L148813 (name string first) L148954-148965
- open: record 數值欄名稱多 unknown
- fields: u8:user_count[inferred], string:user_name[inferred], u8:record_value_a[unknown], u8:record_value_b[unknown], u32:record_value_c[unknown], u16:record_value_d[unknown], u32:record_value_e[unknown], u32:record_value_f[unknown], u32:record_value_g[unknown], u32:record_value_h[unknown], u8:record_value_i[unknown], u16:record_value_j[unknown], u16:record_value_k[unknown], u16:record_value_l[unknown], u16:record_value_m[unknown]

### recv_tcp 256 `UserMapSync256` (inferred)
- Phase3 caller/handler join: sub_4B96F3 L167173 -> sub_4A527F L148973; per player slot present u8 + user record + u32 + u8 L148993-149005; copies slot bytes L167188
- open: trailing u32/u8 名稱 unknown
- fields: slot_loop:present_flag_per_player_slot[inferred], record_loop:user_records_when_present[inferred], u32:trailing_value[unknown], u8:trailing_flag[unknown]

### recv_tcp 260 `GlobalFlag260` (inferred)
- Phase3 caller/handler join: CStage dispatch L171067; u8 -> stage vtable+300 setter
- open: vtable+300 各 stage 語意未全追
- fields: u8:stage_flag_value[inferred]

### recv_tcp 262 `ShopIndexedTable262` (inferred)
- Phase3 caller/handler join: secondary shop sub_54466F L291888 -> sub_5935DC L361918; i32 count + count*(u8 index,u32 value,string) L361935-361951
- open: index/value/string 語意 unknown
- fields: i32:entry_count[inferred], record_loop:indexed_entries_u8_u32_string[inferred]

### recv_tcp 268 `UserSlotData268` (inferred)
- Phase3 caller/handler join: sub_4B9E20 L167602; u8 slot count + per slot i32 count + u32 triples sub_5832DB L345831 L167611-167617
- open: triple 三 u32 名稱 unknown
- fields: u8:slot_count[inferred], i32_loop:per_slot_entry_count[inferred], record_loop:u32_triples[inferred]

### recv_tcp 281 `FeatureFlagRequest` (inferred)
- Phase3 caller/handler join: no payload read; delegate sub_4B8F3F L166419 sends send332 feature code
- open: server 觸發時機 inferred
- fields: (empty)

### recv_tcp 282 `GlobalList282` (inferred)
- Phase3 caller/handler join: sub_4BAD83 L168607; u16 count + u32 list + u32 trailer L168620-168643
- open: list/trailer 語意 unknown
- fields: u16:count[inferred], u32[count]:value_list[unknown], u32:trailer_value[unknown]

### recv_tcp 283 `GlobalList283` (inferred)
- Phase3 caller/handler join: sub_4BDA18 L170867; u16 count + two u32 lists + u32 trailer L170895-170919
- open: 兩 list/trailer 語意 unknown
- fields: u16:count[inferred], u32[count]:value_list_a[unknown], u32[count]:value_list_b[unknown], u32:trailer_value[unknown]

### recv_tcp 284 `StateHashRequest` (inferred)
- Phase3 caller/handler join: no payload read; triggers sub_4BAE58 L168650 send333 state hash
- open: hash 輸入細節 unknown
- fields: (empty)

### recv_tcp 286 `SystemMessageTrigger286` (inferred)
- Phase3 caller/handler join: CChatStage dispatch L159417; no payload read, shows stored system string
- open: stored string 來源 inferred
- fields: (empty)

### recv_tcp 289 `Feature32Flag289` (inferred)
- Phase3 caller/handler join: CStage dispatch L171094; u8 -> sub_55F830 when feature32 enabled
- open: flag enum unknown
- fields: u8:feature32_flag_value[inferred]

### send_tcp 83 `SessionResyncRequest83` (inferred)
- Phase3 caller/handler join: empty payload; sent by sub_4B94A6 L167025 after recv75 session resync
- open: 與 send338 分工 unknown
- fields: (empty)

### send_tcp 284 `RegistrationUrlLog` (inferred)
- Phase3 caller/handler join: registration URL opener; u8 + two strings L170291-170305, VinaIDRegUrl/Nexon register context
- open: 三欄位逐欄名稱 unknown
- fields: u8:registration_type[unknown], str_u16len:registration_text_a[unknown], str_u16len:registration_text_b[unknown]

### send_tcp 332 `FeatureFlagReport` (inferred)
- Phase3 caller/handler join: sub_4B8F3F L166419; u32 feature code from sub_4B8B1B L166213 (163/1/36/22/13/4/0 by feature bits)
- open: code 對照表 inferred
- fields: u32:feature_code[inferred]

### send_tcp 333 `StateHashReport` (inferred)
- Phase3 caller/handler join: sub_4BAE58 L168650; u32 hash/checksum-like value sub_4A237F L168663
- open: hash 輸入 unknown
- fields: u32:state_hash_value[inferred]

### send_tcp 338 `SessionResyncRequest338` (inferred)
- Phase3 caller/handler join: empty payload; sent after recv75 when feature32 gated, sub_4B94A6 L167025
- open: 與 send83 分工 unknown
- fields: (empty)

### send_tcp 74 `UserStateReport74` (inferred)
- Phase3 gapfill caller join: sub_5ED25A L444773; callers L284032, L292170, L359084, L364209
- open: id 對象名稱 unknown
- fields: u8:user_or_item_id[inferred], u8:state_value_0_or_1[inferred]

### send_tcp 296 `LobbySyncRequest296` (inferred)
- Phase3 gapfill caller join: sub_4A49D8 L148536 empty payload; caller CLobbyStage::sub_4C99DC L181699 after send311
- open: exact request purpose unknown; adjacent SMS 297-300 context only
- fields: (empty)

### send_tcp 311 `UserMapSyncRequest311` (inferred)
- Phase3 gapfill caller join: sub_4A4A0F L148549 empty payload, once-only flag this+2491; caller CLobbyStage::sub_4C99DC L181694
- open: reply opcode inferred (recv256 candidate)
- fields: (empty)

### send_tcp 323 `UserTargetSelect323` (inferred)
- Phase3 gapfill caller join: sub_4BAC7B L168561; global button/menu callers L100905/L100957, stage callers L174267/L191805
- open: second u8 名稱 unknown
- fields: u8:target_index_or_minus1[inferred], u8:global_value_dword_929C70_2[unknown]
