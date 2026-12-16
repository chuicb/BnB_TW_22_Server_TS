# Family 02 — Lobby / Room / Slot / Prepare / Map / Chatting-room state

> 靜態分析 only（CA.exe + CA.exe_0_y06j.c latin-1）。不寫 Server、不萃取素材。外部證據（擷取/pack/DLL）僅列於 §9 作未來升級路徑，不是目前前置條件。信心：proved=字串/RTTI/vtable/直接 UI 寫入證明；inferred=呼叫脈絡/配對/offset 用法推論；unknown=無足夠證據。

## 1. 範圍與納入規則

- 納入 **101 個 entry**（send 38 / recv 63；unique opcode send 33 / recv 53）。同一 opcode 在不同 stage/strategy 有不同 wire shape 時拆 entry（channel 欄標 variant），不合併。
- 納入依據：CLobbyStage(/Guild) handler VA004C86A2、CPrepareStage VA004DCF07(/Guild VA004CFA4F/Practice VA004D0793)、CChattingStage VA004B6418、CSession/CSlot VA004B7DF2 的 dispatch 分支；send 站點位於上述 stage/strategy/dialog 函數；以及配對必需的 CStage 基底分支（63/65/66/69/75/76）。
- 繼承鏈（RTTI proved）：CLobbyStage→CChatStage→CStage；CPrepareStage/CChattingStage→CSlotStage→CSessionStage→CChatStage→CStage。Prepare fallthrough 到 Session，Chatting 直接 fallthrough 到 Chat（不經 Session），Lobby fallthrough 到 Chat。cursor 在 fallthrough 前 reset（handler 尾 i[7]=0），故同一 opcode 可被多層重讀。
- 交叉標記：chat 內容（send22/recv21）屬 family05；shop（261）、channel（7/301）屬 family01/shop；user info（66/70）、accessory（95/102/115/121）跨 avatar/shop；start sync（113）跨 family03。本文只標記不深挖。
- 排除邊界（在相關 stage handler 出現但非房間狀態）：recv29 EventNotice、32 PcRoom、48 shop redirect（sub_529E8D hostlong/hostshort L269686-269692）、241 grade/ladder notice、278/279 user-market 通知、ChatStage 其餘 chat/guild 分支。排除理由是 delegated 函數字串證明其用途，非猜測。

## 2. 量化

| 層級 | proved | inferred | unknown | 合計 |
|---|---|---|---|---|
| entry 名稱 | 1 | 85 | 15 | 101 |
| 欄位 | 13 | 160 | 110 | 283 |

- semantic_confidence：inferred 82 / unknown 19 / proved 0（唯一 proved 名稱 recv70 PUserInfoResult 屬交叉項，其欄位語意仍 inferred）。
- 空 payload entry 15 個（send 8 / recv 7）：皆逐一查 delegated 函數體無 read 才判 signal，非 Phase1 空讀取序列推測（見 §7）。

## 3. 狀態機（Mermaid）

```mermaid
stateDiagram-v2
    [*] --> Lobby: recv7 channel move / lobby enter
    Lobby --> Lobby: send64/80 paging, recv69/66 pages
    Lobby --> Lobby: recv82/84/85/86 room list entry/delta/remove
    Lobby --> Lobby: send67 -> recv83 room detail
    Lobby --> Prepare: send75/79 create -> recv79 code0 (stage12)
    Lobby --> Chatting: send75 exchange -> recv79/88 (stage17/18/19)
    Lobby --> Prepare: send76 join -> recv80 code0 (stage12)
    Lobby --> Prepare: send77/81 quick join -> recv81 code0
    Lobby --> Prepare: recv25 invite -> accept send76
    Lobby --> Channel: send13 (stage10)
    Prepare --> Prepare: send84 -> recv93/231 room info/pwd
    Prepare --> Prepare: send87 -> recv109 map; send88/89/90 -> recv105/106/107 slot
    Prepare --> Prepare: send86 ready/start toggle -> recv104
    Prepare --> Prepare: send91 -> recv110 -> send92 -> recv111 ban
    Prepare --> Game: send93 start -> recv112 code / recv113 sync
    Prepare --> Lobby: send98 leave; recv103 others left
    Chatting --> Chatting: send87/88/89/90 -> recv109/105/106/107
    Chatting --> Lobby: send98 leave
    Prepare --> Prepare: recv117/118/119 ladder/ban signals
```

Pending 狀態欄（proved）：Prepare this+1988 / Chatting this+1983，0=idle；send87→1、send90→2、send93→3、send89→5、send88→6、ladder wait recv118→7、send96→8、shop→9。對應 recv 清除該值（recv109 清1、107/104 清2、112 清3、106 清5、105 清6、119 清7、108 清8）。這是 req/resp 配對的最強靜態證據。

## 4. Req/Resp 配對表

| req (c2s) | resp (s2c) | 配對證據 | 信心 |
|---|---|---|---|
| 64 user page | 69 user page | pending this+1016 set/clear L148504/L148906 | inferred |
| 80 room page | 66 room page | pending this+2030 set/clear L148530/L148940 | inferred |
| 67 room detail | 83 detail | chat-command20 分支 + NotValidRoomInfo | inferred |
| 75/79 create | 79 create result | strategy+16 success stage12；錯誤字串 CantCreateRoom 等 | inferred |
| 76 join | 80 join result | strategy+24 + sub_4C455D；WrongPassword | inferred |
| 77/81 quick join | 81 quick result | CantFindEmptyRoom | inferred |
| 84 change room info | 93 changed / 231 pwd result | RoomInfoChanged/PwdChangedSuccess | inferred |
| 87 map | 109 map changed | pending1 set/clear | inferred |
| 88 slot packed | 105 slot | pending6 set/clear | inferred |
| 89 slot value | 106 slot value | pending5 set/clear | inferred |
| 90 chief slot | 107 ready / 104 state | pending2 set/clear | inferred |
| 86 toggle | 104 slot state | slot state bytes | inferred |
| 91 ban request | 110 vote -> 92 vote resp -> 111 result | recv110 handler 直接 send92 echo u32 | proved (110->92) |
| 93 start | 112 result code / 113 sync | pending3；InvalidMapReturnToLobby | inferred |
| 96 practice | 108 result | pending8 set/clear | inferred |
| 21 invite | 25 invite (target) | ReceiveInvite；accept send76 | inferred |
| 98 leave | 103 left (others) | LeaveSession 字串 | inferred |
| 66 user info | 70 PUserInfoResult | RTTI typed packet | inferred |

注意同號雙方向不必然同義：79/81/83/84/86/87/88/93/102/104/105/106/107/109/110/111/113 皆 send/recv 同號但結構不同（例 send83 空 signal vs recv83 房間詳情；send84 改房資訊 vs recv84 房間列表 entry）。Server 實作不可假設同號同義。

## 5. 關鍵結構：CGameSessionSlot（房間列表 entry，180 bytes）

RTTI 類別 CGameSessionSlot（ctor VA004C30BD L176009）。protected-value 欄位（12B/欄，getter sub_44525F=u8/sub_4B1695=u16/sub_43827E=u32，setter sub_444B7A/sub_4A5F5C/sub_437FB8）：+32 valid、+44 u16（send67/76 首欄）、+56 u16 room_number（sub_4C29DD 以房號搜尋 L175601、render >=10000 特殊處理）、+68 plain u32 session_id、+72 locked、+84 mode、+96 u32 unknown、+108 playing、+120 map_id、+132 current、+144 max、+156 guild_flag、+168 guild_id；+8 string title。joinable 判定 VA004C2083：valid && cur<max && playing==0。

Lobby strategy vtable（PE 實讀）：Normal 0x7B44B4 / Ladder 0x7B43C4 / Mission 0x7B4474 / Exchange 0x7B4364。槽位 +16 create-success、+24 join-success、+28 room-detail、+48 quick-join send（Normal only）、+52 chatting-create success（Normal only）。成功 payload 形狀隨 strategy 不同，是本家族最大 wire-shape 風險。

## 6. 逐 opcode / 欄位表

### 6.1 Client → Server

#### c2s 13 `general(ctor_2)` — leave_lobby_to_channel_stage (name:inferred, semantic:inferred)
- pairing: signal; no direct recv pair identified
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: stage10 identity (channel select?) not proved in this family

#### c2s 21 `general(ctor_2)` — invite_user_to_room (name:inferred, semantic:inferred)
- pairing: req -> recv25 invite on target client (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | VA004B4F83 L163028 write v35; VA004DB16C L195584 |
| 1 | u32 | session_id | inferred | L163029 write j[92]; L195585 |
| 2 | string | target_user_id | inferred | L163030/L195586; nearby strings CantInviteSelf/InviteUser |
| 3 | u8? | invite_kind_chatting_only | unknown | L163031 const1 only in CChattingStage site, absent in Prepare site L195581-195586 |
- open: why chatting variant has trailing u8=1; room_list_index vs room_number

#### c2s 22 `general(ctor_2)` — room_chat_message [cross family05] (name:inferred, semantic:inferred)
- pairing: req -> recv21 chat broadcast (family05)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | chat_kind | unknown | VA004B2B37 L161051; VA004B3EB0 L162137; VA004D9A28 L194439 |
| 1 | string | chat_text | inferred | L161054/L162140/L194442 |
- open: chat_kind enum values belong to family05

#### c2s 64 `game(ctor_3)` — request_user_list_page (name:inferred, semantic:inferred)
- pairing: req -> recv69 user list page (pending flag cleared L148906)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | page_index | inferred | VA004A48F2 L148497-148502 page=this+1014+a2, pending this+1016=1 |
- open: page size / sort order unknown

#### c2s 66 `game(ctor_3)` — request_user_info [cross] (name:inferred, semantic:inferred)
- pairing: req -> recv70 PUserInfoResult (typed, proved name) or recv66/69 list entry
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | target_user_id | inferred | CRoomDetailInfoDialog::sub_47E9F0 VA0047E9F0 L116783 |
| 1 | u8 | info_kind | unknown | L116784 const0 in room-detail site; other sites L169651 const1 + extra u8 |
- open: info_kind enum; extra u8 in some sites

#### c2s 67 `game(ctor_3)` — request_room_detail (name:inferred, semantic:inferred)
- pairing: req -> recv83 room detail
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_entry_field44_index | inferred | VA004C50C4 L177880-177881 sub_4B1695(entry+44) |
| 1 | u32 | session_id | inferred | L177882 entry+68 |
- open: entry+44 exact meaning: list index vs room slot id

#### c2s 75 `game(ctor_3):exchange` — create_exchange_room (name:inferred, semantic:inferred)
- pairing: req -> recv79 create result (exchange strategy+16) / recv88
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | create_flag_a4 | unknown | VA004CAC9F L182158 a4 (caller v14[117]==4 L182316); else-branch L182180 const0 and no password field |
| 1 | string | room_title | inferred | L182159/L182181 |
| 2 | string? | room_password | inferred | L182160 only when a4!=0 |
| 3 | u8 | field_u8_1 | unknown | L182161/L182183 |
| 4 | u8 | grade_or_char_field_default12 | inferred | L182164-182171 loop sub_4BFA75 else const12 |
| 5 | u8? | field_u8_2 | unknown | L182174 this+12 only when a4!=0 |
- open: conditional password/trailing field makes two wire shapes; field names unknown

#### c2s 75 `game(ctor_3):ladder` — create_ladder_room (name:inferred, semantic:inferred)
- pairing: req -> recv79
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004CB60D L182637 |
| 1 | string | room_password | inferred | L182638 |
| 2 | u8 | field_u8_1 | unknown | L182639 n2 |
| 3 | u8 | field_u8_2 | unknown | L182640 |
| 4 | u8 | grade_or_char_field_default12 | inferred | L182643-182650 |
| 5 | u32? | field_u32_feature_gated | unknown | L182655-182660 only if sub_4DD5CF()!=0 |
- open: u32 presence is client feature-flag gated; server must not assume fixed length

#### c2s 75 `game(ctor_3):mission` — create_mission_room (name:inferred, semantic:inferred)
- pairing: req -> recv79
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004CC28E L183279 |
| 1 | string | room_password | inferred | L183280 |
| 2 | u8 | field_u8_1 | unknown | L183281 |
| 3 | u8 | field_u8_2 | unknown | L183282 |
| 4 | u8 | grade_or_char_field_default12 | inferred | L183285-183292 |
| 5 | u8 | field_u8_3_const0 | unknown | L183295 |
| 6 | u32 | field_u32_const0 | unknown | L183296 |

#### c2s 75 `game(ctor_3):normal` — create_normal_room (name:inferred, semantic:inferred)
- pairing: req -> recv79
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004CD379 L184091 |
| 1 | string | room_password | inferred | L184092 |
| 2 | u8 | field_u8_1 | unknown | L184093 a4 |
| 3 | u8 | field_u8_2 | unknown | L184094 |
| 4 | u8 | field_u8_3 | unknown | L184096 v12[i] |
| 5 | u8 | field_u8_4_n14 | unknown | L184097 |
| 6 | u32 | field_u32 | unknown | L184099 |
- open: which u8 is mode/max-players/map-mode unknown

#### c2s 76 `game(ctor_3)` — join_room (name:inferred, semantic:inferred)
- pairing: req -> recv80 join result
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_entry_field44_index | inferred | VA004C4D93 L177600-177601 entry+44 |
| 1 | u32 | session_id | inferred | L177602 entry+68 |
| 2 | u8? | locale128_marker_const1 | inferred | L177603-177604 only if sub_59DBD9()==128 |
| 3 | string | room_password | proved | L177566-177588 CSessionPasswdDlg if entry+72 locked; L177607 write |
| 4 | u8 | char_count | inferred | L177597 sub_5D949D count; L177610 |
| 5 | u8[] | char_grade_or_id_list | inferred | L177613-177622 loop, default12 |
- open: invite-accept variant has u8=0 before count and no password string: two wire shapes or locale difference

#### c2s 77 `game(ctor_3)` — quick_join_room (name:inferred, semantic:inferred)
- pairing: req -> recv81 quick-join result (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | char_count | inferred | VA004C83BA L180195-180200 |
| 1 | u8[] | char_grade_or_id_list | inferred | L180196 sub_4C8332 builds list; L180201-180205 |
| 2 | u8 | quick_join_kind_0_or_14 | inferred | L180194 a2?0xE:0; L180207 |
- open: kind 14 meaning unknown

#### c2s 79 `game(ctor_3):guild` — create_guild_room (name:inferred, semantic:inferred)
- pairing: req -> recv79 create result (same number, direction differs)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004C070B L173642 |
| 1 | u8 | field_u8_1 | unknown | L173643 a3 |
| 2 | u8 | field_u8_2 | unknown | L173644 |
| 3 | u8 | grade_or_char_field_default12 | inferred | L173647-173654 |
| 4 | u8 | field_u8_3 | unknown | L173657 a4 |
| 5 | u32? | field_u32_feature_gated | unknown | L173660-173669 if sub_4DD5CF() and a4 |
- open: no password string unlike send75

#### c2s 80 `game(ctor_3)` — request_room_list_page (name:inferred, semantic:inferred)
- pairing: req -> recv66 room list page (pending cleared L148940)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | page_index | inferred | VA004A496F L148523-148528 page=this+2029+a2 pending this+2030=1 |
- open: page size unknown

#### c2s 81 `game(ctor_3):normal` — quick_join_normal_room (name:inferred, semantic:inferred)
- pairing: req -> recv81 (same number)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | char_count | inferred | CNormalLobbyStrategy::sub_4CCCE2 VA004CCCE2 L183807 |
| 1 | u8[] | char_grade_or_id_list | inferred | L183808-183819 loop default12 |
| 2 | u32 | field_u32 | unknown | L183829 |
- open: difference vs send77 unknown

#### c2s 83 `game(ctor_3)` — leave_session_signal (name:inferred, semantic:inferred)
- pairing: signal; sent on recv75 in CStage
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: exact trigger semantics of recv75 unknown

#### c2s 84 `game(ctor_3)` — change_room_info (name:inferred, semantic:inferred)
- pairing: req -> recv93 room info changed
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004D688D L192242; VA004D696C L192284 |
| 1 | string | room_password | inferred | L192243/L192285 |
| 2 | u8? | field_u8_1 | unknown | L192244 only in 4-arg variant |
| 3 | u8? | field_u8_2 | unknown | L192245 only in 4-arg variant |
- open: two wire shapes (2 vs 4 fields)

#### c2s 86 `game(ctor_3):chatting` — toggle_ready_or_start_chatting (name:inferred, semantic:inferred)
- pairing: req -> recv104 slot state (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | toggle_value | unknown | VA004B2350 L160691-160693 |
- open: toggle semantics unknown

#### c2s 86 `game(ctor_3):prepare` — toggle_ready_or_start_prepare (name:inferred, semantic:inferred)
- pairing: req -> recv104/113 (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | toggle_value | unknown | VA004D5B2F L191460-191462 |
| 1 | u32 | map_id_or_checksum | inferred | L191463 dword_96EB20+136; InvalidGradeToGame L191516 |
- open: relation to send93 start unknown

#### c2s 87 `game(ctor_3):chatting` — select_map_chatting (name:inferred, semantic:inferred)
- pairing: req -> recv109 map changed (clears pending1)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | map_id | inferred | VA004B247D L160718-160720 chief-only; pending=1 L160723 |

#### c2s 87 `game(ctor_3):prepare` — select_map_prepare (name:inferred, semantic:inferred)
- pairing: req -> recv109; guild variant recv87
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | map_id | inferred | VA004D1E59 L188212-188214 chief-only pending=1 |
| 1 | u32 | map_checksum_or_id2 | unknown | L188216 |
- open: u32 meaning unknown

#### c2s 88 `game(ctor_3)` — set_slot_state_packed (name:inferred, semantic:inferred)
- pairing: req -> recv105 (clears pending6)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_high_nibble_state_low | inferred | VA004B8475 L165867 a3&0xF\|16*a2; VA004D2A67 L188908; pending=6 |
- open: state nibble enum unknown

#### c2s 89 `game(ctor_3)` — set_slot_value (name:inferred, semantic:inferred)
- pairing: req -> recv106 (clears pending5)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B8065 L165641; VA004D0813 L186919; pending=5 |
| 1 | u8 | slot_value | unknown | L165642/L186920 |
- open: value enum (team/close?) unknown

#### c2s 90 `game(ctor_3)` — chief_set_slot_state_packed (name:inferred, semantic:inferred)
- pairing: req -> recv107/104 (clears pending2)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_high_nibble_state_low | inferred | VA004B84FF L165890 chief-only pending=2; VA004D2BB8 L188969 |
- open: difference vs send88 unknown

#### c2s 91 `game(ctor_3)` — request_kick_or_ban_user (name:inferred, semantic:inferred)
- pairing: req -> recv110 ban agree vote / recv111 ban result
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | target_user_id | inferred | VA004B4A3E L162690 slot user id; VA004DAE65 L195378; ProcessOther/ProcessOtherPrepare strings |
| 1 | u8 | ban_kind_or_reason | unknown | L162692/L195380 |
- open: kind enum unknown

#### c2s 92 `game(ctor_3)` — ban_vote_response (name:inferred, semantic:inferred)
- pairing: resp to recv110 (proved pairing: same handler reads then sends)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | target_user_id | inferred | VA004B3310 L161520 echoes recv110 u32; VA004D54B1 L191119 |
| 1 | u8 | agree_flag | inferred | L161521/L191120 from BanAgree dialog result |

#### c2s 93 `game(ctor_3)` — start_game (name:inferred, semantic:inferred)
- pairing: req -> recv113 start sync / recv112 start result code
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | map_id | inferred | VA004D5DB1 L191583-191593 dword_96EB20[34]; pending=3; InvalidGradeToStart |
- open: pre-check sub_4D453A codes 1-18 local only

#### c2s 94 `game(ctor_3)` — user_lookup_or_whisper_target (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | target_user_id | inferred | VA004B4F83 L163352-163354; VA004DB16C L195911-195913 same invite dialog switch |
- open: purpose unknown; cross family05

#### c2s 95 `game(ctor_3)` — slot_accessory_or_emotion (name:inferred, semantic:unknown)
- pairing: req -> recv115/121 slot accessory (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B1A3A L160258 bounds this+1982; VA004D2716 L188751 |
| 1 | u8 | field_u8_1 | unknown | L160259 |
| 2 | u8 | field_u8_2 | unknown | L160260 |
| 3 | u16 | item_or_emotion_id | unknown | L160261 |
- open: also sent from CGameStage/CExchangeStage: cross family03/04

#### c2s 96 `game(ctor_3):practice` — practice_slot_setting (name:inferred, semantic:inferred)
- pairing: req -> recv108 (clears pending8)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D0627 L186813-186815 range check 1..31 on value |
| 1 | u8 | slot_value | unknown | L186816; pending=8 L186820 |

#### c2s 98 `game(ctor_3)` — leave_room_to_lobby (name:inferred, semantic:inferred)
- pairing: signal-like req; recv102/103 leave notifications to others (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | leave_kind | unknown | VA004B8E1D L166370-166372; callers shop-redirect fail L164695/L159710, stage exit |
- open: kind 0 vs 1 meaning unknown

#### c2s 99 `game(ctor_3):chatting` — slot_item_list (name:unknown, semantic:unknown)
- pairing: req -> recv121 (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B24F6 L160774-160776 |
| 1 | u16 | item_count | inferred | L160777 (ptr diff)/12 |
| 2 | u32[] | item_triples_a | unknown | L160780 loop |
| 3 | u32[] | item_triples_b | unknown | L160781 |
| 4 | u32[] | item_triples_c | unknown | L160782 |
- open: triple semantics unknown

#### c2s 150 `game(ctor_3)` — prepare_signal_unknown (name:unknown, semantic:unknown)
- pairing: unknown
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: purpose unknown; empty payload proved

#### c2s 261 `game(ctor_3)` — enter_shop_signal [cross] (name:inferred, semantic:inferred)
- pairing: req -> recv261 shop redirect
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: shop family boundary

#### c2s 282 `game(ctor_3)` — signal_unknown_prepare_game (name:unknown, semantic:unknown)
- pairing: unknown
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: purpose unknown

#### c2s 294 `game(ctor_3)` — lobby_signal_unknown (name:unknown, semantic:unknown)
- pairing: unknown
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: purpose unknown

#### c2s 301 `game(ctor_3)` — request_channel_info [cross family01] (name:inferred, semantic:inferred)
- pairing: req -> channel info response (family01)
- fields: (none — signal, empty payload proved by delegated-body read scan)

#### c2s 338 `game(ctor_3)` — signal_unknown_feature32 (name:unknown, semantic:unknown)
- pairing: unknown
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: purpose unknown

### 6.2 Server → Client

#### s2c 7 `tcp_stage:lobby/chatting/session` — channel_move_result (name:inferred, semantic:inferred)
- pairing: resp to channel move (family01); lobby variant then sends op6 user list L178037
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | success_flag | inferred | VA004C55BA L177963 ==0 CantConnectChannel; VA004B3BF9 L161959; VA004B7B3E L165290 |
| 1 | u8 | field_u8 | unknown | L177996/L161961/L165292 |
| 2 | u32 | field_u32 | unknown | L177997/L161962 |
| 3 | u32 | server_ip_hostlong | inferred | L177998/L161963 checked !=0 |
| 4 | u16 | server_port | inferred | L177999/L161964 checked !=0 |
- open: first u32/u8 meanings unknown

#### s2c 15 `tcp_stage:lobby` — guild_only_notice (name:inferred, semantic:inferred)
- pairing: signal; dialog GuildUserOnly
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved (delegated body has no reads)

#### s2c 21 `tcp_stage:session` — room_chat_broadcast [cross family05] (name:inferred, semantic:inferred)
- pairing: broadcast of send22
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | sender_id | inferred | thunk VA004B719E jmp sub_4B070C (objdump 4B719E); CChatStage recv21 L159225 string string u8 |
| 1 | string | chat_text | inferred | L159225 |
| 2 | u8 | chat_kind | unknown | L159225 |
- open: family05 owns semantics

#### s2c 25 `tcp_stage:lobby` — receive_room_invite (name:inferred, semantic:inferred)
- pairing: invite; accept sends op76 L180093
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | VA004C7D37 L179894 |
| 1 | u32 | session_id | inferred | L179895; stored j[92] L180086 on accept |
| 2 | string | inviter_or_room_title | inferred | L179898 ReceiveInvite dialog L179930 |
| 3 | u8? | locale128_field | unknown | L179900-179901 only if sub_59DBD9()==128 |
| 4 | string | room_password_or_title2 | unknown | L179909 |
| 5 | u8? | locale128_field2 | unknown | L179910-179912 |
- open: string roles; RoomDestroyed/ReceiveInviteExchange branches by room type

#### s2c 63 `tcp_stage:cstage` — list_update_unknown [cross] (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | entry_count | inferred | VA00598BEC L366803 loop count |
| 1 | u8[] | entry_bytes_unknown | unknown | L366807-366825 delegated per-entry reader not expanded |
- open: entry format not expanded in this family

#### s2c 65 `tcp_stage:cstage` — list_update_unknown2 [cross] (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8[] | payload_unknown | unknown | VA004A03EB L144424 delegated; reads not in segment |
- open: delegated reader sub_4A03EB body needs expansion

#### s2c 66 `tcp_stage:cstage` — room_list_page (name:inferred, semantic:inferred)
- pairing: resp to send80
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | page_index | inferred | VA004A51B5 L148921 stored this+2029 L148941; pending this+2030=0 L148940 |
| 1 | u8 | entry_count | inferred | L148923 loop |
| 2 | u8[] | room_entries | inferred | L148925-148938 per-entry deserializer sub_4A4FBD; 11 slots cleared first |
- open: per-entry format = CGameSessionSlot fields, see recv82/84

#### s2c 67 `tcp_stage:lobby` — lobby_refresh_signal (name:inferred, semantic:inferred)
- pairing: signal; clears lobby UI list this+2743 and global+128
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved

#### s2c 69 `tcp_stage:cstage` — user_list_page (name:inferred, semantic:inferred)
- pairing: resp to send64
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | page_index | inferred | VA004A5114 L148879 stored this+1014 L148908; pending this+1016=0 |
| 1 | u8 | entry_count | inferred | L148880 loop |
| 2 | u8[] | user_entries | inferred | L148883-148895 sub_4A4FBD |
- open: entry format cross family05

#### s2c 70 `tcp_typed_enGameServerPacket` — PUserInfoResult [cross, RTTI proved name] (name:proved, semantic:inferred)
- pairing: resp to send66
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8[] | user_info_payload | unknown | typed packet deserializer; see docs/04 opcode70 |
- open: field semantics family05/shop

#### s2c 75 `tcp_stage:cstage` — session_signal_unknown (name:unknown, semantic:unknown)
- pairing: trigger: client sends op83 (+338 if feature32)
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved; purpose unknown

#### s2c 76 `tcp_stage:cstage` — session_id_notice (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | session_or_user_id | inferred | VA004B945F L167011 compared to local id sub_5D3C81 |

#### s2c 79 `tcp_stage:lobby` — create_room_result (name:inferred, semantic:inferred)
- pairing: resp to send75/79; success stage12 prepare (exchange 17/18)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | result_code | proved | VA004C3F09 L176756 switch: 0 success,1 SameRoomExist,2 NoEmptySlot,3 CantCreateRoom,4 NoAuthority,5 InvalidGradeCreate,6 InvalidLucciCreate,7 InvalidGachaponCreate,8 DontHaveTMItemCreate |
| 1 | u8? | strategy_field_exchange | unknown | success: strategy+16; Exchange VA004CABE3 L182106 u8,u16,u32 |
| 2 | u16? | room_list_index | inferred | Normal VA004CCE53 L183887 / Mission L183240 / Ladder L182597 |
| 3 | u32? | session_id | inferred | L183888 stored j[92] |
| 4 | u8? | room_mode | inferred | L183889 stored j+93 |
| 5 | u8? | field_u8_normal_only | unknown | L183890 stored j[2002] |
| 6 | u8? | field_u8_normal_only2 | unknown | L183891 stored j[2014] |
- open: success payload shape depends on lobby strategy: not fixed

#### s2c 80 `tcp_stage:lobby` — join_room_result (name:inferred, semantic:inferred)
- pairing: resp to send76; success stage12
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | result_code | proved | VA004C77C2 L179590: 0 success,1 WrongPassword,2 CantJoinRoom,3 InvalidGrade,4 InvalidLucci,5 InvalidGachapon,6 DontHaveTMItemJoin |
| 1 | u8? | strategy_field | unknown | success strategy+24: Normal/Mission u8->j[2014] L183756/L183225, Exchange u8 stage17/18 L182034, Ladder none L182581 |
| 2 | u16 | room_list_index | inferred | VA004C455D L177074 |
| 3 | u8 | field_u8 | unknown | L177075 stored j[2002] |
- open: strategy-dependent success shape

#### s2c 81 `tcp_stage:lobby` — quick_join_result (name:inferred, semantic:inferred)
- pairing: resp to send77/81
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | result_code | proved | VA004C4635 L177139: 0 success,1 CantFindEmptyRoom,2 InvalidGrade,3 InvalidLucci,4 InvalidGachapon,5 DontHaveTMItemJoin |
| 1 | u16 | room_list_index | inferred | L177346 |
| 2 | u32 | discarded_u32 | unknown | L177347 read and discarded |
| 3 | u8 | field_u8 | unknown | L177348 stored j[2002] L177368 |
- open: discarded u32 may be session_id duplicate

#### s2c 82 `tcp_stage:lobby` — room_list_entry_full (name:inferred, semantic:inferred)
- pairing: room list update (unsolicited / page)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | CLobbyStage::sub_4C1E57 VA004C1E57 L174950 sub_4C1AC6 index |
| 1 | u32 | session_id | inferred | VA004C1B1B L174814 entry+68 |
| 2 | string | room_title | inferred | L174815 entry+8 string |
| 3 | u8 | locked_flag | inferred | L174816 entry+72; password dialog if !=0 L177566 |
| 4 | u8 | room_mode | inferred | L174818 entry+84; stored j+93 on join L177088 |
| 5 | u8 | playing_flag | inferred | L174820 entry+108; joinable if ==0 VA004C2083 L175067 |
| 6 | u16 | map_id | inferred | L174822 entry+120 |
| 7 | u8 | current_players | proved | L174824 entry+132; %d/%d render L173438 |
| 8 | u8 | max_players | proved | L174826 entry+144; cur<max joinable L175067 |
| 9 | u8 | field_u8_entry96 | unknown | L174829 entry+96 (u32 protected) |
| 10 | u32 | guild_id | inferred | L174831 entry+168; UnknownGuild lookup render |
| 11 | u8 | guild_flag | inferred | L174833 entry+156 |
- open: Phase1 missed leading u16 index; mode/map/guild names inferred

#### s2c 83 `tcp_stage:lobby` — room_detail_result (name:inferred, semantic:inferred)
- pairing: resp to send67
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | valid_flag | proved | VA004C3DEB L176662 !=0 else NotValidRoomInfo |
| 1 | u8[] | slot_entries_loop | inferred | strategy+28: Normal/Mission 8 slots VA004CC3D0 L183325, Exchange 12 VA004CAE5C L182225; per slot u8 present,u8,string,u16,u8,u8 |
| 2 | u32 | trailing_u32 | unknown | L183341/L182241 sub_47E9E3 |
- open: slot entry field names unknown

#### s2c 84 `tcp_stage:lobby` — room_list_entry_short (name:inferred, semantic:inferred)
- pairing: room list update
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | CLobbyStage::sub_4C1E90 VA004C1E90 L174964 |
| 1 | u32 | session_id | inferred | VA004C1C0A L174848 |
| 2 | string | room_title | inferred | L174849 |
| 3 | u8 | locked_flag | inferred | L174850 entry+72 |
| 4 | u8 | room_mode | inferred | L174852 entry+84 |
| 5 | u8 | playing_flag | inferred | L174854 entry+108; defaults entry+27=0,map=255 L174856-174857 |
| 6 | u8 | max_players | inferred | L174858 entry+144 |
| 7 | u8 | current_players | inferred | L174861 entry+132 |
| 8 | u32 | guild_id | inferred | L174863 entry+168 |
| 9 | u8 | guild_flag | inferred | L174865 entry+156 |
- open: note max/current order swapped vs recv82; no map/field96

#### s2c 85 `tcp_stage:lobby` — room_list_entry_delta (name:inferred, semantic:inferred)
- pairing: delta update; conditional fields by mask (proved)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | CLobbyStage::sub_4C3ED0 VA004C3ED0 L176707 |
| 1 | u32 | session_id_match | inferred | VA004C32E4 L176115 must equal entry+68 |
| 2 | u8 | change_mask | proved | L176118 bits:1 playing,2 map+guild,4 cur,8 max,0x20 locked,0x10 title,0x40 guild_flag,0x80 title+locked+field96+mode |
| 3 | u8? | playing_flag | inferred | L176121 bit1 |
| 4 | u16? | map_id | inferred | L176126 bit2 |
| 5 | u32? | guild_id | inferred | L176128 bit2 |
| 6 | u8? | current_players | inferred | L176133 bit4 |
| 7 | u8? | max_players | inferred | L176138 bit8 |
| 8 | u8? | locked_flag | inferred | L176143 bit0x20 |
| 9 | string? | room_title | inferred | L176150 bit0x10 |
| 10 | u8? | guild_flag | inferred | L176157 bit0x40 |
| 11 | string? | room_title2 | inferred | L176164 bit0x80 |
| 12 | u8? | locked_flag2 | inferred | L176166 bit0x80 |
| 13 | u8? | field_u8_entry96 | unknown | L176168 bit0x80 |
| 14 | u8? | room_mode | inferred | L176170 bit0x80 |
- open: signed mask test v14<0 for 0x80 bit

#### s2c 86 `tcp_stage:lobby` — room_list_entry_remove (name:inferred, semantic:inferred)
- pairing: room removed from list
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | room_list_index | inferred | VA004C2722 L175405 u16 (Phase1 said u32: corrected) |
| 1 | u32 | session_id_match | inferred | VA004C20E9 L175079 must equal entry+68, then valid=0 L175082 |

#### s2c 87 `tcp_stage:prepare-guild` — guild_room_list_unknown (name:unknown, semantic:unknown)
- pairing: guild prepare only
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | entry_count | inferred | VA004CF9D8 L186244 stored this+9146, loop count |
| 1 | u32[] | entry_u32_a | unknown | L186254 loop |
| 2 | u32[] | entry_u32_b | unknown | L186256 |
| 3 | u32[] | entry_u32_c | unknown | L186258 |
- open: triple semantics unknown

#### s2c 88 `tcp_stage:lobby` — create_chatting_room_result (name:inferred, semantic:inferred)
- pairing: resp to chatting-room create (send75 exchange?)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | result_code | proved | VA004C4B28 L177408: 0 success,2 NoEmptySlot,3 CantCreateRoom,8 DontHaveTMItemCreate (other codes unhandled) |
| 1 | u16? | room_list_index | inferred | success strategy+52 Normal VA004CCC2D L183772; other strategies stub no-read |
| 2 | u32? | session_id | inferred | L183773 stored j[92]; stage19 chatting L183780 |
- open: which send pairs exactly unknown

#### s2c 93 `tcp_stage:prepare` — room_info_changed (name:inferred, semantic:inferred)
- pairing: resp to send84; feature-flag two shapes
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | room_title | inferred | VA004D6A35 L192319 / VA004D6BC2 L192416 RoomInfoChanged |
| 1 | string | room_password | inferred | L192320/L192417 |
| 2 | u8? | field_u8_1 | unknown | L192418 only when sub_59DC29()==0 |
| 3 | u8? | field_u8_2 | unknown | L192419 only when sub_59DC29()==0 |
- open: Phase1 flattened both branches into 4 strings: corrected

#### s2c 102 `tcp_stage:session` — set_player (name:inferred, semantic:inferred)
- pairing: slot player set (join/leave update)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | CSetPlayerPacket ctor VA00437337 L53499 this+8 |
| 1 | u32 | user_id | inferred | L53500 this+12 |
| 2 | u8 | field_u8_16 | unknown | L53501 |
| 3 | u8 | field_u8_20 | unknown | L53502 |
| 4 | u8 | field_u8_36 | unknown | L53503 |
| 5 | u8 | discarded_u8 | unknown | L53504 |
| 6 | u8? | field_u8_32_if_field16 | unknown | L53505-53508 conditional, else -1 |
| 7 | bytes[3] | slot_state_bytes | inferred | L53509 this+24 |
| 8 | u8[] | cuser_info | inferred | L53517 sub_4A42E8 CUser deserializer: string,u8,u8,u32,u16,u32,u32,u32,u32,u8,u16,u16,u16,u16 (L148188-148212) |
| 9 | u32 | field_u32 | unknown | L53518 sub_4A43F7 |
| 10 | u8 | field_u8_40 | unknown | L53520 |
| 11 | string? | feature15_string | unknown | L53522-53527 if sub_5CEA88(15) |
| 12 | u32? | feature15_u32 | unknown | L53528 |
- open: CUser subfields cross avatar family

#### s2c 102 `tcp_stage:slot` — set_player_on_prepare (name:inferred, semantic:inferred)
- pairing: slot player+accessory set in chatting/prepare
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8[] | set_player_packet | inferred | CSetPlayerOnPreparePacket ctor VA004376E4 L53648 = CSetPlayerPacket + CSlotAccessoryPacket |
| 1 | u8 | accessory_count1 | inferred | CSlotAccessoryPacket VA00437484 L53570; if !=0 discarded u8 + loop u8,u16 |
| 2 | u8 | accessory_count2 | inferred | L53582; loop 3xu32 |
| 3 | u8 | field_u8_29 | unknown | L53594 |
| 4 | u8 | field_u8_30 | unknown | L53595 |
| 5 | u8 | field_u8_31 | unknown | L53596 |
| 6 | u32 | field_u32_33 | unknown | L53597 |
| 7 | u8 | accessory_count3 | inferred | L53598 loop 3xu32 |
- open: accessory triple semantics cross avatar family

#### s2c 103 `tcp_stage:session` — player_left_session (name:inferred, semantic:inferred)
- pairing: leave/kick notification
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | i8 | slot_index_signed | inferred | VA004B789B L165139 char, >=0 check |
| 1 | u32 | user_id | inferred | L165140 |
| 2 | u8 | leave_kind | inferred | L165141: observer/banned-by-super-chief/leave strings L165159-165216 |
- open: signed slot: negative means self?

#### s2c 103 `tcp_stage:chatting` — player_left_chatting (name:inferred, semantic:inferred)
- pairing: leave/kick notification
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | i8 | slot_index_signed | inferred | VA004B2CD1 L161166 |
| 1 | u32 | user_id | inferred | L161167 |
| 2 | u8 | leave_kind | inferred | L161168 BannedByLeader/Super/Chief strings |

#### s2c 103 `tcp_stage:prepare` — player_left_prepare (name:inferred, semantic:inferred)
- pairing: leave/kick notification
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | discarded_u16 | unknown | VA004D4154 L190082 read discarded (differs from session/chatting) |
| 1 | i8 | slot_index_signed | inferred | L190083 sign bit check (v5&0x80)==0 and < slot count |
- open: no user_id/kind fields in prepare variant

#### s2c 104 `tcp_stage:chatting` — slot_state_chatting (name:inferred, semantic:inferred)
- pairing: resp to send86/90 (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_state | inferred | VA004B45B9 L162430 signed range check |
| 1 | bytes[3] | slot_state_bits | inferred | L162431 |
- open: bit meanings unknown

#### s2c 104 `tcp_stage:prepare` — slot_state_prepare (name:inferred, semantic:inferred)
- pairing: resp to send86/90
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_state | inferred | VA004D9D08 L194514 |
| 1 | bytes[3] | slot_state_bits | inferred | L194515 |
| 2 | u8 | field_u8 | unknown | L194518 PRE_Bt_Start UI update |

#### s2c 104 `tcp_stage:practice` — slot_state_practice (name:inferred, semantic:inferred)
- pairing: practice variant
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D0980 L186983 |
| 1 | bytes[3] | slot_state_bits | inferred | L186990 |
| 2 | u8? | field_u8_if_nonzero | unknown | L187016 conditional |
| 3 | u16? | field_u16_conditional | unknown | L187018 |
- open: conditional tail

#### s2c 105 `tcp_stage:chatting` — slot_team_chatting (name:inferred, semantic:inferred)
- pairing: resp to send88
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_state | inferred | VA004B2138 L160567 high nibble slot, low state; clears pending6 |

#### s2c 105 `tcp_stage:prepare` — slot_team_prepare (name:inferred, semantic:inferred)
- pairing: resp to send88
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | packed_slot_state | inferred | VA004D4434 L190214 |
| 1 | u8 | field_u8_1 | unknown | L190217 |
| 2 | u8 | packed_slot2_state2 | inferred | L190218 second slot nibble, 15=none L190234 |
- open: two slots updated at once

#### s2c 106 `tcp_stage:chatting` — slot_value_chatting (name:inferred, semantic:inferred)
- pairing: resp to send89
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B21E6 L160589 |
| 1 | u8 | slot_value | unknown | L160590 clears pending5 |

#### s2c 106 `tcp_stage:prepare` — slot_value_prepare (name:inferred, semantic:inferred)
- pairing: resp to send89
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D35DA L189531 |
| 1 | u8 | slot_value | unknown | L189532 |
| 2 | u8 | discarded_u8 | unknown | L189533 |

#### s2c 107 `tcp_stage:chatting/prepare` — ready_state (name:inferred, semantic:inferred)
- pairing: resp to send90
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | ready_or_chief_state | inferred | VA004B22AE L160614 chatting; VA004D2888 L188793 prepare; clears pending2 if chief |
- open: value enum unknown

#### s2c 107 `tcp_stage:practice` — practice_ready_state (name:inferred, semantic:inferred)
- pairing: practice variant
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D0B76 L187048 |
| 1 | u16? | field_u16_if_zero | unknown | L187055-187056 conditional |

#### s2c 108 `tcp_stage:practice` — practice_slot_setting_result (name:inferred, semantic:inferred)
- pairing: resp to send96
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D05C1 L186780 |
| 1 | u16 | slot_value | unknown | L186781 clears pending8 |

#### s2c 109 `tcp_stage:chatting` — map_changed_chatting (name:inferred, semantic:inferred)
- pairing: resp to send87
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | map_id | inferred | VA004B20F6 L160552 stored j+96; clears pending1 |

#### s2c 109 `tcp_stage:prepare` — map_changed_prepare (name:inferred, semantic:inferred)
- pairing: resp to send87
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | map_id | inferred | VA004D27E4 L188769 stored j+96 (Phase1 said u32: corrected) |
| 1 | u32 | map_checksum_or_id2 | unknown | L188773 |

#### s2c 110 `tcp_stage:chatting/prepare` — ban_vote_request (name:inferred, semantic:inferred)
- pairing: req -> send92 vote response (proved)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u32 | target_user_id | inferred | VA004B3310 L161463 / VA004D54B1 L191062 BanAgree dialog |
| 1 | string | target_user_id_str | inferred | L161466/L191065 |

#### s2c 111 `tcp_stage:chatting/prepare` — ban_result (name:inferred, semantic:inferred)
- pairing: resp to send91
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | ban_result_code | proved | VA004B5F62 L163714: 0 SendBanMsg,1 ProcessBanMsg,2 BanUser,3 CannotBan,5 BanReflect |
| 1 | string? | target_user_id_str | inferred | L163771/L163805/L163871 only codes 2,3,5 |
- open: code4 unhandled

#### s2c 112 `tcp_stage:prepare` — start_game_result_code (name:inferred, semantic:inferred)
- pairing: resp to send93
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | result_code | inferred | VA004D9F26 L194592: 0 ok, 1-7/9/13-15/18 error dialog sub_4D47D5; clears pending3 |
- open: Phase1 empty-read: corrected, not signal

#### s2c 113 `tcp_stage:prepare` — start_game_sync (name:inferred, semantic:inferred)
- pairing: resp to send93; cross family03 game start
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8[] | slot_loop_8 | inferred | VA004D9F8A L194671-194718: per slot u8 present, bytes3, u32 user_id, CUser sub_4A42E8, bytes3, u8, feature15 string+u32, CSlotAccessoryPacket |
| 1 | u32 | map_id | inferred | L194720 j[1746] |
| 2 | u16 | field_u16 | unknown | L194721 |
| 3 | string | map_name | inferred | L194724 InvalidMapReturnToLobby check L194741-194776 |
| 4 | u32? | field_u32_feature | unknown | L194810 if sub_4DD5CF() |
| 5 | u32 | discarded_u32 | unknown | L194816 |
| 6 | u8 | field_u8_2002 | unknown | L194818 |
| 7 | u8 | field_u8_2041 | unknown | L194819 |
| 8 | u8 | npc_or_item_count | inferred | L194820 loop L194825: u8,u8,u8,u8,u8,u32 per entry |
| 9 | u8? | trailing_u8 | unknown | L194848 conditional |
- open: full slot subformat reuses CUser+accessory; npc entry semantics family03

#### s2c 114 `tcp_stage:chatting/prepare` — room_notice_string (name:unknown, semantic:unknown)
- pairing: notice
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | string | notice_text | inferred | VA004B3509 L161546 / VA004D56AA L191145 length>0x16 truncated display |
- open: purpose unknown

#### s2c 115 `tcp_stage:chatting` — slot_accessory_chatting (name:inferred, semantic:unknown)
- pairing: resp to send95 (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B17D9 L160097 |
| 1 | u8 | field_u8_1 | unknown | L160098 |
| 2 | u8 | field_u8_2 | unknown | L160099 |
| 3 | u8 | field_u8_3 | unknown | L160100 |
| 4 | u16 | item_id | unknown | L160101 |

#### s2c 115 `tcp_stage:prepare` — slot_accessory_prepare (name:inferred, semantic:unknown)
- pairing: resp to send95
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D2190 L188406 |
| 1 | u8 | field_u8_1 | unknown | L188407 |
| 2 | u8 | field_u8_2 | unknown | L188408 |
| 3 | u8 | field_u8_3 | unknown | L188409 |
| 4 | u16 | item_id | unknown | L188410 |
| 5 | u8 | field_u8_4 | unknown | L188411 |
- open: extra trailing u8 vs chatting

#### s2c 116 `tcp_stage:chatting/prepare` — chief_ban_warning (name:inferred, semantic:inferred)
- pairing: warning before ban/start
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | warning_code | proved | VA004B359C L161603 / VA004D573D L191202 BanChiefWarning/OddSlot/NoPlay/NotStart branches |
| 1 | u16? | field_u16_code0 | unknown | L161619 conditional |
| 2 | u16? | field_u16_second | unknown | L161648 conditional |
- open: conditional u16 presence by code

#### s2c 117 `tcp_stage:chatting/prepare` — ban_cause_no_chief_signal (name:inferred, semantic:inferred)
- pairing: signal dialog BanCauseNoChief
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved

#### s2c 118 `tcp_stage:prepare` — ladder_wait_signal (name:inferred, semantic:inferred)
- pairing: signal LadderWait, pending=7
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved

#### s2c 119 `tcp_stage:prepare` — ladder_cancel_signal (name:inferred, semantic:inferred)
- pairing: signal LadderCancel, clears pending7
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved

#### s2c 121 `tcp_stage:chatting` — slot_item_list_result (name:inferred, semantic:unknown)
- pairing: resp to send99 (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B4780 L162510 |
| 1 | u16 | item_count | inferred | VA004B4722 L162473 |
| 2 | u32[] | item_triples | unknown | L162478-162480 loop 3xu32, type codes 4,5,6,10,12,19 dispatch L162526-162582 |
- open: triple = type,item_id,value inferred

#### s2c 124 `tcp_stage:prepare` — start_validation_error (name:inferred, semantic:inferred)
- pairing: resp to send86/93 validation
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | error_code | proved | VA004D645F L191991 InvalidGrade/Lucci/Gachapon/TMItem dialogs |

#### s2c 133 `tcp_stage:session` — slot_team_state_all (name:inferred, semantic:inferred)
- pairing: full slot state sync
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8[] | slot_pairs_8x2 | inferred | VA004B722D L164740 loop 8: u8,u8 per slot sub_5A65C0/sub_5A65F1 |
- open: pair semantics unknown

#### s2c 134 `tcp_stage:session` — session_mode (name:unknown, semantic:unknown)
- pairing: mode set
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | mode_value | unknown | CSessionStage handler L165454 stored j[2014] |

#### s2c 165 `tcp_stage:prepare` — slot_value_u16_pair (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004D2C53 L188992 <=7 |
| 1 | u16 | field_u16_1 | unknown | L188993 |
| 2 | u16 | field_u16_2 | unknown | L188994 |
- open: purpose unknown

#### s2c 184 `tcp_stage:chatting/prepare` — admin_control_room (name:inferred, semantic:inferred)
- pairing: admin notice
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | admin_code | inferred | VA004B2BF3 L161077 / VA004D6E1B L192508 AdminControlRoom%d format |
- open: code enum unknown

#### s2c 185 `tcp_stage:chatting` — user_restrict_notice (name:inferred, semantic:inferred)
- pairing: notice
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u16 | restrict_minutes_or_code | inferred | VA004B4041 L162175 UserRestrict%d/Eternal strings in segment |
| 1 | u8 | restrict_kind | unknown | L162176 |
- open: Phase1 said u8 only: corrected

#### s2c 187 `tcp_stage:session` — slot_ready_flag (name:inferred, semantic:inferred)
- pairing: ready set
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | slot_index | inferred | VA004B72A9 L164769 sub_4B7272(j,slot,1) |

#### s2c 231 `tcp_stage:prepare` — password_change_result (name:inferred, semantic:inferred)
- pairing: resp to send84 password change (inferred)
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | success_flag | proved | VA004D3FD6 L189985 ==1 PwdChangedSuccess else PwdChangeFailed |

#### s2c 239 `tcp_stage:lobby` — lobby_flag_set_signal (name:inferred, semantic:inferred)
- pairing: signal sets lobby this+6499=1 (guild/create enable)
- fields: (none — signal, empty payload proved by delegated-body read scan)
- open: empty payload proved

#### s2c 261 `tcp_stage:lobby/prepare/chatting` — shop_redirect [cross] (name:inferred, semantic:inferred)
- pairing: resp to send261
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | success_flag | inferred | VA004B9E08 via VA004C133B L174349 / VA004D18EA L187813; CannotConnectToShopServer |
- open: remaining fields shop family; Phase1 empty-read was delegated

#### s2c 263 `tcp_stage:lobby` — lobby_value_set (name:unknown, semantic:unknown)
- pairing: unknown
| # | type | name | conf | evidence |
|---|---|---|---|---|
| 0 | u8 | field_u8 | unknown | lobby handler L180362 stored global+228 |
| 1 | u32 | field_u32 | unknown | L180363 sub_594353 |
- open: purpose unknown

## 7. 空讀取序列稽核（signal vs buffer）

Phase1 s2c 空讀取在本家族的真相：recv67/15/75/117/118/119/239 為真 signal（delegated 體無 read）；recv48/261 為 delegated shop redirect（有 read，Phase1 未展開）；recv112 有 u8（Phase1 漏）；recv93 為 feature-flag 雙分支（Phase1 攤平為 4 string，錯誤）；recv82/84/85/86 漏 leading u16 index；recv86 為 u16+u32 非 u32；recv109 prepare 為 u16+u32 非 u32；recv103 prepare 為 u16+i8 非 u8+u32+u8；recv185 為 u16+u8 非 u8。send 空寫入 13/83/150/261/282/294/301/338 皆真 signal（ctor 後直接 send）。

條件欄位彙總：recv85 mask、recv111 code、recv116 code、recv93/ send75-ladder/guild u32 feature flag sub_4DD5CF、recv102/113 feature15 sub_5CEA88(15)、send76/recv25 locale128 sub_59DBD9()==128、send75-exchange a4、send84 兩形狀、recv79/80/88 strategy 形狀、recv104-practice/107-practice 條件尾欄。Signed：recv103 slot i8（負值檢查）、recv85 mask i8 測 0x80、recv104 packed u8 以 signed 範圍檢查。Sub-opcode：無 peek-u8 第二層；result_code/warning_code/ban_code 即 sub-opcode 角色，已逐值列於欄位表。

## 8. 未解與靜態上限

- 欄位語意多為 inferred：create75 各 u8（mode/max/map-mode/grade）無法由靜態證據一一對應；slot state nibble/bytes3 bit enum 未解；send94/99、recv63/65/87/114/134/165/263、signal 150/282/294/338 用途 unknown。
- entry+44（send67/76 首欄）與 room_number entry+56 的關係未證明；j[2002]/j[2014] 全域欄位語意未解。
- strategy-dependent success shape 已證明存在，但 server 何時選哪種 strategy 由 lobby 類型決定，client 靜態證據只能給對照表。
- 本家族門檻判定：結構/配對/狀態機可稽核化（pending 欄 + strategy vtable + 字串），但欄位語意 proved 比例低（見 §2），**不足以單獨清除 Server 門檻**；需與其他家族交叉後由 coordinator 判定。

## 9. 未來升級信心需要什麼（非目前前置）

封包擷取（登入→大廳→建房/入房→準備→開始）可驗證 strategy shape 選擇、create75 u8 對應、slot nibble enum；stringtable 樣本可解 UI 標籤對應欄位；其他版本 client 可對照缺號（如 recv87 guild、send94）。以上皆非本階段工作前置，結論基於現有檔案靜態上限誠實標示。
