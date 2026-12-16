# Evidence — Family 02 lobby/room

> VA + C-export line（latin-1 讀 CA.exe_0_y06j.c）。PE vtable 以 CA.exe 直接讀 dword（base 0x400000）。objdump 交叉核對 thunk VA004B719E。

## Handler / dispatch 證據

- CLobbyStage handler VA004C86A2 L180323-180523; fallthrough CChatStage L180462
- CPrepareStage handler VA004DCF07 L196834-197012; fallthrough CSessionStage L197011
- CPrepareStageGuild VA004CFA4F L186269 (only op87); Practice VA004D0793 L186872 (104/106/107/108)
- CChattingStage handler VA004B6418 L163937-164088; fallthrough CChatStage L164087
- CSessionStage handler VA004B7DF2 L165404-165461 (7/21/48/102/103/133/134/187)
- Stage vtables PE: Lobby 0x7B409C, Guild 0x7B3A54, Prepare 0x7B4E1C, PrepareGuild 0x7B4614, Practice 0x7B47DC, Chatting 0x7B2E1C, Session 0x7B31BC, Slot 0x7B337C
- Virtual slots: +228 op48 shop, +328 op102, +336 op103, +340 op106, +344/+348 lobby room entry, +352 op104, +356 op107 prepare
- Lobby strategy vtables PE: Exchange 0x7B4364, Ladder 0x7B43C4, Mission 0x7B4474, Normal 0x7B44B4; slots +16/+24/+28/+48/+52
- RTTI: CGameSessionSlot VA004C30BD, CSetPlayerPacket VA00437337, CSlotAccessoryPacket VA00437484, CSetPlayerOnPreparePacket VA004376E4, PUserInfoResult=70

## 逐 entry 證據索引

### c2s 13 general(ctor_2) leave_lobby_to_channel_stage
- CLobbyStage::sub_4C1944 VA004C1944 L174683-174687 send13 then stage10
- CLobbyStageGuild::sub_4BF661 VA004BF661 L172741-172745

### c2s 21 general(ctor_2) invite_user_to_room
- CChattingStage::sub_4B4F83 L163025
- CPrepareStage::sub_4DB16C L195581
- field[0] u16 room_list_index (inferred): VA004B4F83 L163028 write v35; VA004DB16C L195584
- field[1] u32 session_id (inferred): L163029 write j[92]; L195585
- field[2] string target_user_id (inferred): L163030/L195586; nearby strings CantInviteSelf/InviteUser
- field[3] u8? invite_kind_chatting_only (unknown): L163031 const1 only in CChattingStage site, absent in Prepare site L195581-195586

### c2s 22 general(ctor_2) room_chat_message [cross family05]
- sites in CChattingStage/CPrepareStage/CGameStage/CExchangeStage
- field[0] u8 chat_kind (unknown): VA004B2B37 L161051; VA004B3EB0 L162137; VA004D9A28 L194439
- field[1] string chat_text (inferred): L161054/L162140/L194442

### c2s 64 game(ctor_3) request_user_list_page
- VA004A48F2 L148500
- lobby enter L181695
- field[0] u16 page_index (inferred): VA004A48F2 L148497-148502 page=this+1014+a2, pending this+1016=1

### c2s 66 game(ctor_3) request_user_info [cross]
- L116781
- CStage::sub_4BC193 L169643
- field[0] string target_user_id (inferred): CRoomDetailInfoDialog::sub_47E9F0 VA0047E9F0 L116783
- field[1] u8 info_kind (unknown): L116784 const0 in room-detail site; other sites L169651 const1 + extra u8

### c2s 67 game(ctor_3) request_room_detail
- CLobbyStage::sub_4C50C4 L177878 chat-command20 branch
- VA004C266D L175381
- field[0] u16 room_entry_field44_index (inferred): VA004C50C4 L177880-177881 sub_4B1695(entry+44)
- field[1] u32 session_id (inferred): L177882 entry+68

### c2s 75 game(ctor_3):exchange create_exchange_room
- VA004CAC9F L182156/L182178
- field[0] u8 create_flag_a4 (unknown): VA004CAC9F L182158 a4 (caller v14[117]==4 L182316); else-branch L182180 const0 and no password field
- field[1] string room_title (inferred): L182159/L182181
- field[2] string? room_password (inferred): L182160 only when a4!=0
- field[3] u8 field_u8_1 (unknown): L182161/L182183
- field[4] u8 grade_or_char_field_default12 (inferred): L182164-182171 loop sub_4BFA75 else const12
- field[5] u8? field_u8_2 (unknown): L182174 this+12 only when a4!=0

### c2s 75 game(ctor_3):ladder create_ladder_room
- VA004CB60D L182635
- field[0] string room_title (inferred): VA004CB60D L182637
- field[1] string room_password (inferred): L182638
- field[2] u8 field_u8_1 (unknown): L182639 n2
- field[3] u8 field_u8_2 (unknown): L182640
- field[4] u8 grade_or_char_field_default12 (inferred): L182643-182650
- field[5] u32? field_u32_feature_gated (unknown): L182655-182660 only if sub_4DD5CF()!=0

### c2s 75 game(ctor_3):mission create_mission_room
- VA004CC28E L183277
- field[0] string room_title (inferred): VA004CC28E L183279
- field[1] string room_password (inferred): L183280
- field[2] u8 field_u8_1 (unknown): L183281
- field[3] u8 field_u8_2 (unknown): L183282
- field[4] u8 grade_or_char_field_default12 (inferred): L183285-183292
- field[5] u8 field_u8_3_const0 (unknown): L183295
- field[6] u32 field_u32_const0 (unknown): L183296

### c2s 75 game(ctor_3):normal create_normal_room
- VA004CD379 L184089
- field[0] string room_title (inferred): VA004CD379 L184091
- field[1] string room_password (inferred): L184092
- field[2] u8 field_u8_1 (unknown): L184093 a4
- field[3] u8 field_u8_2 (unknown): L184094
- field[4] u8 field_u8_3 (unknown): L184096 v12[i]
- field[5] u8 field_u8_4_n14 (unknown): L184097
- field[6] u32 field_u32 (unknown): L184099

### c2s 76 game(ctor_3) join_room
- VA004C4D93 L177598
- invite-accept site VA004C7D37 L180093 (u16,u32,u8=0,u8 count,u8[])
- field[0] u16 room_entry_field44_index (inferred): VA004C4D93 L177600-177601 entry+44
- field[1] u32 session_id (inferred): L177602 entry+68
- field[2] u8? locale128_marker_const1 (inferred): L177603-177604 only if sub_59DBD9()==128
- field[3] string room_password (proved): L177566-177588 CSessionPasswdDlg if entry+72 locked; L177607 write
- field[4] u8 char_count (inferred): L177597 sub_5D949D count; L177610
- field[5] u8[] char_grade_or_id_list (inferred): L177613-177622 loop, default12

### c2s 77 game(ctor_3) quick_join_room
- VA004C83BA L180198
- callers L181173/L181179
- field[0] u8 char_count (inferred): VA004C83BA L180195-180200
- field[1] u8[] char_grade_or_id_list (inferred): L180196 sub_4C8332 builds list; L180201-180205
- field[2] u8 quick_join_kind_0_or_14 (inferred): L180194 a2?0xE:0; L180207

### c2s 79 game(ctor_3):guild create_guild_room
- VA004C070B L173640; guard this+6499 guild flag L173635
- field[0] string room_title (inferred): VA004C070B L173642
- field[1] u8 field_u8_1 (unknown): L173643 a3
- field[2] u8 field_u8_2 (unknown): L173644
- field[3] u8 grade_or_char_field_default12 (inferred): L173647-173654
- field[4] u8 field_u8_3 (unknown): L173657 a4
- field[5] u32? field_u32_feature_gated (unknown): L173660-173669 if sub_4DD5CF() and a4

### c2s 80 game(ctor_3) request_room_list_page
- VA004A496F L148526
- lobby enter L181696
- field[0] u16 page_index (inferred): VA004A496F L148523-148528 page=this+2029+a2 pending this+2030=1

### c2s 81 game(ctor_3):normal quick_join_normal_room
- L183805 strategy vtable+48
- field[0] u8 char_count (inferred): CNormalLobbyStrategy::sub_4CCCE2 VA004CCCE2 L183807
- field[1] u8[] char_grade_or_id_list (inferred): L183808-183819 loop default12
- field[2] u32 field_u32 (unknown): L183829

### c2s 83 game(ctor_3) leave_session_signal
- VA004B94A6 L167045 no writes; caller CStage handler opcode75 L171201

### c2s 84 game(ctor_3) change_room_info
- chief-only guard sub_5A6AC3 L192224/L192266
- field[0] string room_title (inferred): VA004D688D L192242; VA004D696C L192284
- field[1] string room_password (inferred): L192243/L192285
- field[2] u8? field_u8_1 (unknown): L192244 only in 4-arg variant
- field[3] u8? field_u8_2 (unknown): L192245 only in 4-arg variant

### c2s 86 game(ctor_3):chatting toggle_ready_or_start_chatting
- L160646 pending==0 guard
- field[0] u8 toggle_value (unknown): VA004B2350 L160691-160693

### c2s 86 game(ctor_3):prepare toggle_ready_or_start_prepare
- L191395
- field[0] u8 toggle_value (unknown): VA004D5B2F L191460-191462
- field[1] u32 map_id_or_checksum (inferred): L191463 dword_96EB20+136; InvalidGradeToGame L191516

### c2s 87 game(ctor_3):chatting select_map_chatting
- L160716
- field[0] u16 map_id (inferred): VA004B247D L160718-160720 chief-only; pending=1 L160723

### c2s 87 game(ctor_3):prepare select_map_prepare
- L188210
- field[0] u16 map_id (inferred): VA004D1E59 L188212-188214 chief-only pending=1
- field[1] u32 map_checksum_or_id2 (unknown): L188216

### c2s 88 game(ctor_3) set_slot_state_packed
- L165865/L188906
- field[0] u8 packed_slot_high_nibble_state_low (inferred): VA004B8475 L165867 a3&0xF|16*a2; VA004D2A67 L188908; pending=6

### c2s 89 game(ctor_3) set_slot_value
- L165639/L186917/L188938
- field[0] u8 slot_index (inferred): VA004B8065 L165641; VA004D0813 L186919; pending=5
- field[1] u8 slot_value (unknown): L165642/L186920

### c2s 90 game(ctor_3) chief_set_slot_state_packed
- L165888/L188967
- field[0] u8 packed_slot_high_nibble_state_low (inferred): VA004B84FF L165890 chief-only pending=2; VA004D2BB8 L188969

### c2s 91 game(ctor_3) request_kick_or_ban_user
- L162688/L195376
- field[0] u32 target_user_id (inferred): VA004B4A3E L162690 slot user id; VA004DAE65 L195378; ProcessOther/ProcessOtherPrepare strings
- field[1] u8 ban_kind_or_reason (unknown): L162692/L195380

### c2s 92 game(ctor_3) ban_vote_response
- L161518/L191117
- field[0] u32 target_user_id (inferred): VA004B3310 L161520 echoes recv110 u32; VA004D54B1 L191119
- field[1] u8 agree_flag (inferred): L161521/L191120 from BanAgree dialog result

### c2s 93 game(ctor_3) start_game
- L191557
- field[0] u32 map_id (inferred): VA004D5DB1 L191583-191593 dword_96EB20[34]; pending=3; InvalidGradeToStart

### c2s 94 game(ctor_3) user_lookup_or_whisper_target
- L163352
- field[0] string target_user_id (inferred): VA004B4F83 L163352-163354; VA004DB16C L195911-195913 same invite dialog switch

### c2s 95 game(ctor_3) slot_accessory_or_emotion
- L160256/L188749
- field[0] u8 slot_index (inferred): VA004B1A3A L160258 bounds this+1982; VA004D2716 L188751
- field[1] u8 field_u8_1 (unknown): L160259
- field[2] u8 field_u8_2 (unknown): L160260
- field[3] u16 item_or_emotion_id (unknown): L160261

### c2s 96 game(ctor_3):practice practice_slot_setting
- L186813
- field[0] u8 slot_index (inferred): VA004D0627 L186813-186815 range check 1..31 on value
- field[1] u8 slot_value (unknown): L186816; pending=8 L186820

### c2s 98 game(ctor_3) leave_room_to_lobby
- L166365
- field[0] u8 leave_kind (unknown): VA004B8E1D L166370-166372; callers shop-redirect fail L164695/L159710, stage exit

### c2s 99 game(ctor_3):chatting slot_item_list
- L160774
- field[0] u8 slot_index (inferred): VA004B24F6 L160774-160776
- field[1] u16 item_count (inferred): L160777 (ptr diff)/12
- field[2] u32[] item_triples_a (unknown): L160780 loop
- field[3] u32[] item_triples_b (unknown): L160781
- field[4] u32[] item_triples_c (unknown): L160782

### c2s 150 game(ctor_3) prepare_signal_unknown
- VA004D18B3 L187801 no writes; caller prepare L189078

### c2s 261 game(ctor_3) enter_shop_signal [cross]
- CLobbyStage::sub_4C99DC L181775 BannedWhileShop guard

### c2s 282 game(ctor_3) signal_unknown_prepare_game
- VA004DD5D3 L197334 no writes; callers L186586/L193422/L199614

### c2s 294 game(ctor_3) lobby_signal_unknown
- VA004C135B L174361 no writes; caller lobby L181772

### c2s 301 game(ctor_3) request_channel_info [cross family01]
- CLobbyStage::sub_4C99DC L181903 LoadingChannelInfo

### c2s 338 game(ctor_3) signal_unknown_feature32
- VA004B94A6 L167050 no writes if sub_5CEA88(32)

### s2c 7 tcp_stage:lobby/chatting/session channel_move_result
- CLobbyStage handler VA004C86A2 L180440
- field[0] u8 success_flag (inferred): VA004C55BA L177963 ==0 CantConnectChannel; VA004B3BF9 L161959; VA004B7B3E L165290
- field[1] u8 field_u8 (unknown): L177996/L161961/L165292
- field[2] u32 field_u32 (unknown): L177997/L161962
- field[3] u32 server_ip_hostlong (inferred): L177998/L161963 checked !=0
- field[4] u16 server_port (inferred): L177999/L161964 checked !=0

### s2c 15 tcp_stage:lobby guild_only_notice
- VA004C5DE7 L178398-178414 no reads; lobby handler L180443

### s2c 21 tcp_stage:session room_chat_broadcast [cross family05]
- CSessionStage handler VA004B7DF2 L165423
- field[0] string sender_id (inferred): thunk VA004B719E jmp sub_4B070C (objdump 4B719E); CChatStage recv21 L159225 string string u8
- field[1] string chat_text (inferred): L159225
- field[2] u8 chat_kind (unknown): L159225

### s2c 25 tcp_stage:lobby receive_room_invite
- lobby handler L180446; guard sub_5ED6AA(11,7)
- field[0] u16 room_list_index (inferred): VA004C7D37 L179894
- field[1] u32 session_id (inferred): L179895; stored j[92] L180086 on accept
- field[2] string inviter_or_room_title (inferred): L179898 ReceiveInvite dialog L179930
- field[3] u8? locale128_field (unknown): L179900-179901 only if sub_59DBD9()==128
- field[4] string room_password_or_title2 (unknown): L179909
- field[5] u8? locale128_field2 (unknown): L179910-179912

### s2c 63 tcp_stage:cstage list_update_unknown [cross]
- CStage handler L171167
- field[0] u16 entry_count (inferred): VA00598BEC L366803 loop count
- field[1] u8[] entry_bytes_unknown (unknown): L366807-366825 delegated per-entry reader not expanded

### s2c 65 tcp_stage:cstage list_update_unknown2 [cross]
- CStage handler L171174
- field[0] u8[] payload_unknown (unknown): VA004A03EB L144424 delegated; reads not in segment

### s2c 66 tcp_stage:cstage room_list_page
- CStage handler L171180
- field[0] u16 page_index (inferred): VA004A51B5 L148921 stored this+2029 L148941; pending this+2030=0 L148940
- field[1] u8 entry_count (inferred): L148923 loop
- field[2] u8[] room_entries (inferred): L148925-148938 per-entry deserializer sub_4A4FBD; 11 slots cleared first

### s2c 67 tcp_stage:lobby lobby_refresh_signal
- VA004C192A L174664-174670 no packet reads; lobby handler L180414

### s2c 69 tcp_stage:cstage user_list_page
- CStage handler L171183
- field[0] u16 page_index (inferred): VA004A5114 L148879 stored this+1014 L148908; pending this+1016=0
- field[1] u8 entry_count (inferred): L148880 loop
- field[2] u8[] user_entries (inferred): L148883-148895 sub_4A4FBD

### s2c 70 tcp_typed_enGameServerPacket PUserInfoResult [cross, RTTI proved name]
- RTTI CPacket<PUserInfoResult,enGameServerPacket,70>
- field[0] u8[] user_info_payload (unknown): typed packet deserializer; see docs/04 opcode70

### s2c 75 tcp_stage:cstage session_signal_unknown
- VA004B94A6 L167026 no reads; CStage handler L171186

### s2c 76 tcp_stage:cstage session_id_notice
- CStage handler L171189
- field[0] u32 session_or_user_id (inferred): VA004B945F L167011 compared to local id sub_5D3C81

### s2c 79 tcp_stage:lobby create_room_result
- lobby handler L180417
- field[0] u8 result_code (proved): VA004C3F09 L176756 switch: 0 success,1 SameRoomExist,2 NoEmptySlot,3 CantCreateRoom,4 NoAuthority,5 InvalidGradeCreate,6 InvalidLucciCreate,7 InvalidGachaponCreate,8 DontHaveTMItemCreate
- field[1] u8? strategy_field_exchange (unknown): success: strategy+16; Exchange VA004CABE3 L182106 u8,u16,u32
- field[2] u16? room_list_index (inferred): Normal VA004CCE53 L183887 / Mission L183240 / Ladder L182597
- field[3] u32? session_id (inferred): L183888 stored j[92]
- field[4] u8? room_mode (inferred): L183889 stored j+93
- field[5] u8? field_u8_normal_only (unknown): L183890 stored j[2002]
- field[6] u8? field_u8_normal_only2 (unknown): L183891 stored j[2014]

### s2c 80 tcp_stage:lobby join_room_result
- lobby handler L180420
- field[0] u8 result_code (proved): VA004C77C2 L179590: 0 success,1 WrongPassword,2 CantJoinRoom,3 InvalidGrade,4 InvalidLucci,5 InvalidGachapon,6 DontHaveTMItemJoin
- field[1] u8? strategy_field (unknown): success strategy+24: Normal/Mission u8->j[2014] L183756/L183225, Exchange u8 stage17/18 L182034, Ladder none L182581
- field[2] u16 room_list_index (inferred): VA004C455D L177074
- field[3] u8 field_u8 (unknown): L177075 stored j[2002]

### s2c 81 tcp_stage:lobby quick_join_result
- lobby handler L180423
- field[0] u8 result_code (proved): VA004C4635 L177139: 0 success,1 CantFindEmptyRoom,2 InvalidGrade,3 InvalidLucci,4 InvalidGachapon,5 DontHaveTMItemJoin
- field[1] u16 room_list_index (inferred): L177346
- field[2] u32 discarded_u32 (unknown): L177347 read and discarded
- field[3] u8 field_u8 (unknown): L177348 stored j[2002] L177368

### s2c 82 tcp_stage:lobby room_list_entry_full
- lobby handler L180426 vtable+340
- field[0] u16 room_list_index (inferred): CLobbyStage::sub_4C1E57 VA004C1E57 L174950 sub_4C1AC6 index
- field[1] u32 session_id (inferred): VA004C1B1B L174814 entry+68
- field[2] string room_title (inferred): L174815 entry+8 string
- field[3] u8 locked_flag (inferred): L174816 entry+72; password dialog if !=0 L177566
- field[4] u8 room_mode (inferred): L174818 entry+84; stored j+93 on join L177088
- field[5] u8 playing_flag (inferred): L174820 entry+108; joinable if ==0 VA004C2083 L175067
- field[6] u16 map_id (inferred): L174822 entry+120
- field[7] u8 current_players (proved): L174824 entry+132; %d/%d render L173438
- field[8] u8 max_players (proved): L174826 entry+144; cur<max joinable L175067
- field[9] u8 field_u8_entry96 (unknown): L174829 entry+96 (u32 protected)
- field[10] u32 guild_id (inferred): L174831 entry+168; UnknownGuild lookup render
- field[11] u8 guild_flag (inferred): L174833 entry+156

### s2c 83 tcp_stage:lobby room_detail_result
- lobby handler L180406
- field[0] u8 valid_flag (proved): VA004C3DEB L176662 !=0 else NotValidRoomInfo
- field[1] u8[] slot_entries_loop (inferred): strategy+28: Normal/Mission 8 slots VA004CC3D0 L183325, Exchange 12 VA004CAE5C L182225; per slot u8 present,u8,string,u16,u8,u8
- field[2] u32 trailing_u32 (unknown): L183341/L182241 sub_47E9E3

### s2c 84 tcp_stage:lobby room_list_entry_short
- lobby handler L180386 vtable+344
- field[0] u16 room_list_index (inferred): CLobbyStage::sub_4C1E90 VA004C1E90 L174964
- field[1] u32 session_id (inferred): VA004C1C0A L174848
- field[2] string room_title (inferred): L174849
- field[3] u8 locked_flag (inferred): L174850 entry+72
- field[4] u8 room_mode (inferred): L174852 entry+84
- field[5] u8 playing_flag (inferred): L174854 entry+108; defaults entry+27=0,map=255 L174856-174857
- field[6] u8 max_players (inferred): L174858 entry+144
- field[7] u8 current_players (inferred): L174861 entry+132
- field[8] u32 guild_id (inferred): L174863 entry+168
- field[9] u8 guild_flag (inferred): L174865 entry+156

### s2c 85 tcp_stage:lobby room_list_entry_delta
- lobby handler L180389 vtable+348
- field[0] u16 room_list_index (inferred): CLobbyStage::sub_4C3ED0 VA004C3ED0 L176707
- field[1] u32 session_id_match (inferred): VA004C32E4 L176115 must equal entry+68
- field[2] u8 change_mask (proved): L176118 bits:1 playing,2 map+guild,4 cur,8 max,0x20 locked,0x10 title,0x40 guild_flag,0x80 title+locked+field96+mode
- field[3] u8? playing_flag (inferred): L176121 bit1
- field[4] u16? map_id (inferred): L176126 bit2
- field[5] u32? guild_id (inferred): L176128 bit2
- field[6] u8? current_players (inferred): L176133 bit4
- field[7] u8? max_players (inferred): L176138 bit8
- field[8] u8? locked_flag (inferred): L176143 bit0x20
- field[9] string? room_title (inferred): L176150 bit0x10
- field[10] u8? guild_flag (inferred): L176157 bit0x40
- field[11] string? room_title2 (inferred): L176164 bit0x80
- field[12] u8? locked_flag2 (inferred): L176166 bit0x80
- field[13] u8? field_u8_entry96 (unknown): L176168 bit0x80
- field[14] u8? room_mode (inferred): L176170 bit0x80

### s2c 86 tcp_stage:lobby room_list_entry_remove
- lobby handler L180392
- field[0] u16 room_list_index (inferred): VA004C2722 L175405 u16 (Phase1 said u32: corrected)
- field[1] u32 session_id_match (inferred): VA004C20E9 L175079 must equal entry+68, then valid=0 L175082

### s2c 87 tcp_stage:prepare-guild guild_room_list_unknown
- CPrepareStageGuild handler VA004CFA4F L186273
- field[0] u32 entry_count (inferred): VA004CF9D8 L186244 stored this+9146, loop count
- field[1] u32[] entry_u32_a (unknown): L186254 loop
- field[2] u32[] entry_u32_b (unknown): L186256
- field[3] u32[] entry_u32_c (unknown): L186258

### s2c 88 tcp_stage:lobby create_chatting_room_result
- lobby handler L180395
- field[0] u8 result_code (proved): VA004C4B28 L177408: 0 success,2 NoEmptySlot,3 CantCreateRoom,8 DontHaveTMItemCreate (other codes unhandled)
- field[1] u16? room_list_index (inferred): success strategy+52 Normal VA004CCC2D L183772; other strategies stub no-read
- field[2] u32? session_id (inferred): L183773 stored j[92]; stage19 chatting L183780

### s2c 93 tcp_stage:prepare room_info_changed
- CPrepareStage handler L196983 VA004DA6E0 dispatch
- field[0] string room_title (inferred): VA004D6A35 L192319 / VA004D6BC2 L192416 RoomInfoChanged
- field[1] string room_password (inferred): L192320/L192417
- field[2] u8? field_u8_1 (unknown): L192418 only when sub_59DC29()==0
- field[3] u8? field_u8_2 (unknown): L192419 only when sub_59DC29()==0

### s2c 102 tcp_stage:session set_player
- CSessionStage vtable+328 VA004B71EE L164723 RTTI CSetPlayerPacket
- field[0] u8 slot_index (inferred): CSetPlayerPacket ctor VA00437337 L53499 this+8
- field[1] u32 user_id (inferred): L53500 this+12
- field[2] u8 field_u8_16 (unknown): L53501
- field[3] u8 field_u8_20 (unknown): L53502
- field[4] u8 field_u8_36 (unknown): L53503
- field[5] u8 discarded_u8 (unknown): L53504
- field[6] u8? field_u8_32_if_field16 (unknown): L53505-53508 conditional, else -1
- field[7] bytes[3] slot_state_bytes (inferred): L53509 this+24
- field[8] u8[] cuser_info (inferred): L53517 sub_4A42E8 CUser deserializer: string,u8,u8,u32,u16,u32,u32,u32,u32,u8,u16,u16,u16,u16 (L148188-148212)
- field[9] u32 field_u32 (unknown): L53518 sub_4A43F7
- field[10] u8 field_u8_40 (unknown): L53520
- field[11] string? feature15_string (unknown): L53522-53527 if sub_5CEA88(15)
- field[12] u32? feature15_u32 (unknown): L53528

### s2c 102 tcp_stage:slot set_player_on_prepare
- CSlotStage vtable+328 VA004B89E4 L166118 RTTI name proved
- field[0] u8[] set_player_packet (inferred): CSetPlayerOnPreparePacket ctor VA004376E4 L53648 = CSetPlayerPacket + CSlotAccessoryPacket
- field[1] u8 accessory_count1 (inferred): CSlotAccessoryPacket VA00437484 L53570; if !=0 discarded u8 + loop u8,u16
- field[2] u8 accessory_count2 (inferred): L53582; loop 3xu32
- field[3] u8 field_u8_29 (unknown): L53594
- field[4] u8 field_u8_30 (unknown): L53595
- field[5] u8 field_u8_31 (unknown): L53596
- field[6] u32 field_u32_33 (unknown): L53597
- field[7] u8 accessory_count3 (inferred): L53598 loop 3xu32

### s2c 103 tcp_stage:session player_left_session
- CSessionStage vtable+336
- field[0] i8 slot_index_signed (inferred): VA004B789B L165139 char, >=0 check
- field[1] u32 user_id (inferred): L165140
- field[2] u8 leave_kind (inferred): L165141: observer/banned-by-super-chief/leave strings L165159-165216

### s2c 103 tcp_stage:chatting player_left_chatting
- CChattingStage vtable+336
- field[0] i8 slot_index_signed (inferred): VA004B2CD1 L161166
- field[1] u32 user_id (inferred): L161167
- field[2] u8 leave_kind (inferred): L161168 BannedByLeader/Super/Chief strings

### s2c 103 tcp_stage:prepare player_left_prepare
- CPrepareStage vtable+336
- field[0] u16 discarded_u16 (unknown): VA004D4154 L190082 read discarded (differs from session/chatting)
- field[1] i8 slot_index_signed (inferred): L190083 sign bit check (v5&0x80)==0 and < slot count

### s2c 104 tcp_stage:chatting slot_state_chatting
- CChattingStage vtable+352
- field[0] u8 packed_slot_state (inferred): VA004B45B9 L162430 signed range check
- field[1] bytes[3] slot_state_bits (inferred): L162431

### s2c 104 tcp_stage:prepare slot_state_prepare
- CPrepareStage vtable+352
- field[0] u8 packed_slot_state (inferred): VA004D9D08 L194514
- field[1] bytes[3] slot_state_bits (inferred): L194515
- field[2] u8 field_u8 (unknown): L194518 PRE_Bt_Start UI update

### s2c 104 tcp_stage:practice slot_state_practice
- CPrepareStagePractice vtable+352
- field[0] u8 slot_index (inferred): VA004D0980 L186983
- field[1] bytes[3] slot_state_bits (inferred): L186990
- field[2] u8? field_u8_if_nonzero (unknown): L187016 conditional
- field[3] u16? field_u16_conditional (unknown): L187018

### s2c 105 tcp_stage:chatting slot_team_chatting
- CChattingStage handler L164027
- field[0] u8 packed_slot_state (inferred): VA004B2138 L160567 high nibble slot, low state; clears pending6

### s2c 105 tcp_stage:prepare slot_team_prepare
- CPrepareStage handler L196990
- field[0] u8 packed_slot_state (inferred): VA004D4434 L190214
- field[1] u8 field_u8_1 (unknown): L190217
- field[2] u8 packed_slot2_state2 (inferred): L190218 second slot nibble, 15=none L190234

### s2c 106 tcp_stage:chatting slot_value_chatting
- CChattingStage vtable+340
- field[0] u8 slot_index (inferred): VA004B21E6 L160589
- field[1] u8 slot_value (unknown): L160590 clears pending5

### s2c 106 tcp_stage:prepare slot_value_prepare
- CPrepareStage vtable+340; practice VA004D089D same shape
- field[0] u8 slot_index (inferred): VA004D35DA L189531
- field[1] u8 slot_value (unknown): L189532
- field[2] u8 discarded_u8 (unknown): L189533

### s2c 107 tcp_stage:chatting/prepare ready_state
- handlers L164033/L196971
- field[0] u8 ready_or_chief_state (inferred): VA004B22AE L160614 chatting; VA004D2888 L188793 prepare; clears pending2 if chief

### s2c 107 tcp_stage:practice practice_ready_state
- CPrepareStagePractice vtable+356
- field[0] u8 slot_index (inferred): VA004D0B76 L187048
- field[1] u16? field_u16_if_zero (unknown): L187055-187056 conditional

### s2c 108 tcp_stage:practice practice_slot_setting_result
- practice handler L186890
- field[0] u8 slot_index (inferred): VA004D05C1 L186780
- field[1] u16 slot_value (unknown): L186781 clears pending8

### s2c 109 tcp_stage:chatting map_changed_chatting
- chatting handler L164035
- field[0] u16 map_id (inferred): VA004B20F6 L160552 stored j+96; clears pending1

### s2c 109 tcp_stage:prepare map_changed_prepare
- prepare handler L196937
- field[0] u16 map_id (inferred): VA004D27E4 L188769 stored j+96 (Phase1 said u32: corrected)
- field[1] u32 map_checksum_or_id2 (unknown): L188773

### s2c 110 tcp_stage:chatting/prepare ban_vote_request
- handlers L164020/L196940
- field[0] u32 target_user_id (inferred): VA004B3310 L161463 / VA004D54B1 L191062 BanAgree dialog
- field[1] string target_user_id_str (inferred): L161466/L191065

### s2c 111 tcp_stage:chatting/prepare ban_result
- handlers L163993/L196943
- field[0] u8 ban_result_code (proved): VA004B5F62 L163714: 0 SendBanMsg,1 ProcessBanMsg,2 BanUser,3 CannotBan,5 BanReflect
- field[1] string? target_user_id_str (inferred): L163771/L163805/L163871 only codes 2,3,5

### s2c 112 tcp_stage:prepare start_game_result_code
- prepare handler L196946
- field[0] u8 result_code (inferred): VA004D9F26 L194592: 0 ok, 1-7/9/13-15/18 error dialog sub_4D47D5; clears pending3

### s2c 113 tcp_stage:prepare start_game_sync
- prepare handler L196948
- field[0] u8[] slot_loop_8 (inferred): VA004D9F8A L194671-194718: per slot u8 present, bytes3, u32 user_id, CUser sub_4A42E8, bytes3, u8, feature15 string+u32, CSlotAccessoryPacket
- field[1] u32 map_id (inferred): L194720 j[1746]
- field[2] u16 field_u16 (unknown): L194721
- field[3] string map_name (inferred): L194724 InvalidMapReturnToLobby check L194741-194776
- field[4] u32? field_u32_feature (unknown): L194810 if sub_4DD5CF()
- field[5] u32 discarded_u32 (unknown): L194816
- field[6] u8 field_u8_2002 (unknown): L194818
- field[7] u8 field_u8_2041 (unknown): L194819
- field[8] u8 npc_or_item_count (inferred): L194820 loop L194825: u8,u8,u8,u8,u8,u32 per entry
- field[9] u8? trailing_u8 (unknown): L194848 conditional

### s2c 114 tcp_stage:chatting/prepare room_notice_string
- handlers L163996/L196930
- field[0] string notice_text (inferred): VA004B3509 L161546 / VA004D56AA L191145 length>0x16 truncated display

### s2c 115 tcp_stage:chatting slot_accessory_chatting
- chatting handler L163999
- field[0] u8 slot_index (inferred): VA004B17D9 L160097
- field[1] u8 field_u8_1 (unknown): L160098
- field[2] u8 field_u8_2 (unknown): L160099
- field[3] u8 field_u8_3 (unknown): L160100
- field[4] u16 item_id (unknown): L160101

### s2c 115 tcp_stage:prepare slot_accessory_prepare
- prepare handler L196895
- field[0] u8 slot_index (inferred): VA004D2190 L188406
- field[1] u8 field_u8_1 (unknown): L188407
- field[2] u8 field_u8_2 (unknown): L188408
- field[3] u8 field_u8_3 (unknown): L188409
- field[4] u16 item_id (unknown): L188410
- field[5] u8 field_u8_4 (unknown): L188411

### s2c 116 tcp_stage:chatting/prepare chief_ban_warning
- handlers L164001/L196898
- field[0] u8 warning_code (proved): VA004B359C L161603 / VA004D573D L191202 BanChiefWarning/OddSlot/NoPlay/NotStart branches
- field[1] u16? field_u16_code0 (unknown): L161619 conditional
- field[2] u16? field_u16_second (unknown): L161648 conditional

### s2c 117 tcp_stage:chatting/prepare ban_cause_no_chief_signal
- VA004B3B1F L161887 / VA004D620D L191832 no reads

### s2c 118 tcp_stage:prepare ladder_wait_signal
- VA004D62E7 L191879-191898 no reads

### s2c 119 tcp_stage:prepare ladder_cancel_signal
- VA004D639F L191921-191941 no reads

### s2c 121 tcp_stage:chatting slot_item_list_result
- chatting handler L163961
- field[0] u8 slot_index (inferred): VA004B4780 L162510
- field[1] u16 item_count (inferred): VA004B4722 L162473
- field[2] u32[] item_triples (unknown): L162478-162480 loop 3xu32, type codes 4,5,6,10,12,19 dispatch L162526-162582

### s2c 124 tcp_stage:prepare start_validation_error
- prepare handler L196888
- field[0] u8 error_code (proved): VA004D645F L191991 InvalidGrade/Lucci/Gachapon/TMItem dialogs

### s2c 133 tcp_stage:session slot_team_state_all
- session handler L165438
- field[0] u8[] slot_pairs_8x2 (inferred): VA004B722D L164740 loop 8: u8,u8 per slot sub_5A65C0/sub_5A65F1

### s2c 134 tcp_stage:session session_mode
- VA004B7DF2 L165441
- field[0] u8 mode_value (unknown): CSessionStage handler L165454 stored j[2014]

### s2c 165 tcp_stage:prepare slot_value_u16_pair
- prepare handler L196861
- field[0] u8 slot_index (inferred): VA004D2C53 L188992 <=7
- field[1] u16 field_u16_1 (unknown): L188993
- field[2] u16 field_u16_2 (unknown): L188994

### s2c 184 tcp_stage:chatting/prepare admin_control_room
- handlers L163964/L196864
- field[0] u8 admin_code (inferred): VA004B2BF3 L161077 / VA004D6E1B L192508 AdminControlRoom%d format

### s2c 185 tcp_stage:chatting user_restrict_notice
- chatting handler L163970 vtable+296
- field[0] u16 restrict_minutes_or_code (inferred): VA004B4041 L162175 UserRestrict%d/Eternal strings in segment
- field[1] u8 restrict_kind (unknown): L162176

### s2c 187 tcp_stage:session slot_ready_flag
- session handler L165443
- field[0] u8 slot_index (inferred): VA004B72A9 L164769 sub_4B7272(j,slot,1)

### s2c 231 tcp_stage:prepare password_change_result
- prepare handler L196870
- field[0] u8 success_flag (proved): VA004D3FD6 L189985 ==1 PwdChangedSuccess else PwdChangeFailed

### s2c 239 tcp_stage:lobby lobby_flag_set_signal
- VA004C12AD L174297-174300 no reads; lobby handler L180398

### s2c 261 tcp_stage:lobby/prepare/chatting shop_redirect [cross]
- handlers L180354/L196872/L163975
- field[0] u8 success_flag (inferred): VA004B9E08 via VA004C133B L174349 / VA004D18EA L187813; CannotConnectToShopServer

### s2c 263 tcp_stage:lobby lobby_value_set
- VA004C86A2 L180360
- field[0] u8 field_u8 (unknown): lobby handler L180362 stored global+228
- field[1] u32 field_u32 (unknown): L180363 sub_594353

