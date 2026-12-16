# 08 — Variant / Subtype 完整表

> 第三階段子任務 B。只用 `CA.exe` + `CA.exe_0_y06j.c` 靜態分析；行號為 C 匯出行號。
> 機器可讀版：`analysis/variants.json`（schema 見該檔 `schema` 欄）。證據彙整：`evidence/semantics-08-variants.md`。

## 0. 分級與讀法

- **A subcommand shape**：值決定欄位序列/handler 分支。**B result/state code**：值決定錯誤/狀態語意，可能有條件尾欄。
- **C context variant**：wire 無 discriminator，版面由 strategy/stage/feature/region/category 決定。
- **D packed/mask**：nibble/bitmask 擠同一欄。**E peek 第二層**：peek 不前進 cursor 再分派。**F polymorphic**：type/vtable 決定 payload 解讀。
- **缺口用語**：`unobserved`＝本 binary 無 send site/handler 處理，**不等於不存在**；`unhandled/rejected`＝handler 明確不處理/視為錯誤；`unknown_domain`＝值域未枚舉。
- unknown 比例 = unknown 信心欄位 / 該家族全部欄位（common+subtype）。名稱除 RTTI（Timebomb）與字串證明者外皆為暫名。
- **條件讀取警告**：多個 recv handler 依本機狀態決定是否讀尾欄（recv144 v0/1/6/12/15、recv73 gate 等）；client 實際消費長度 ≠ server 應送版面，server 應送最大版面。

## 1. 家族清單（86 家族 / 311 subtype 條目）

| family | dir | opcode | 類別 | subtype 數 | unknown 欄位比例 | 缺口 |
|---|---|---|---|---:|---:|---|
| send113_bomber_variant | send | 113 | A | 12 | 12.9% (4/31) | [5, 8, 10, 13] unobserved_send |
| recv144_bomber_variant | recv | 144 | A | 16 | 0.0% (0/25) | [] none |
| send148_desync_nack | send | 148 | B | 8 | 50.0% (1/2) | ['8-255'] unobserved |
| send146_timebomb_client | send | 146 | A | 6 | 33.3% (1/3) | [0, '7-255'] unobserved_send |
| recv183_timebomb_server | recv | 183 | A | 3 | 0.0% (0/2) | [0, '4-4294967295'] rejected_by_client |
| send73_character_list_report | send | 73 | A | 1 | 0.0% (0/2) | [] none |
| recv73_exchange_ask_result | recv | 73 | A | 10 | 10.0% (1/10) | ['10-255'] unobserved |
| send70_exchange_ask_respond | send | 70 | A | 3 | 0.0% (0/4) | ['3-255'] unobserved_send |
| recv120_event_bonus | recv | 120 | A | 10 | 0.0% (0/14) | ['10-255'] unobserved |
| send100_exchange_action | send | 100 | A | 3 | 0.0% (0/4) | [0, 1, 4, '6-255'] unobserved_send |
| recv126_127_exchange_state | recv | [126, 127] | A | 18 | 10.0% (1/10) | [0, '19-255'] unobserved |
| send117_npc_script_action | send | 117 | A | 10 | 76.9% (10/13) | [3, '11-65535'] unobserved_send |
| send118_tile_action | send | 118 | A | 4 | 83.3% (15/18) | [0, '5-255'] unobserved_send |
| send119_script_object_report | send | 119 | A | 5 | 18.8% (3/16) | ['5-65535'] unobserved_send |
| npc_script_peek_second_layer | recv | None | E | 12 | 61.5% (8/13) | [3, 8, '14-255'] unhandled_in_traced_handlers |
| rabbit_script_u16 | recv | None | E | 7 | 91.7% (11/12) | [0, '8-65535'] unhandled_in_handler |
| send8_crash_dump_chunk | send | 8 | A | 2 | 33.3% (1/3) | ['2-255'] unobserved_send |
| send34_desc_query | send | 34 | A | 2 | 0.0% (0/3) | ['2-255'] unobserved_send |
| send66_user_info_query | send | 66 | A | 2 | 50.0% (1/2) | ['2-255'] unobserved_send |
| send72_shout_speaker | send | 72 | B | 1 | 0.0% (0/5) | [0, '6-255'] unobserved_send |
| send273_equip_changes | send | 273 | A | 4 | 33.3% (2/6) | [3, '5-255'] unobserved_send |
| send274_item_message | send | 274 | B | 1 | 75.0% (3/4) | [] unknown_domain |
| send279_present_phase | send | 279 | A | 2 | 33.3% (1/3) | ['2-255'] unobserved_send |
| recv214_qmark_type | recv | 214 | A | 2 | 60.0% (3/5) | [0, '2-4294967295'] collapsed_else_branch |
| recv99_stage_command | recv | 99 | A | 1 | 0.0% (0/0) | ['0-10', '12-65535'] unobserved |
| udp_peer_type | both | None | E | 3 | 0.0% (0/0) | [2, 3, '5-255'] dropped_by_client |
| recv85_room_delta_mask | recv | 85 | D | 8 | 7.1% (1/14) | [] none |
| recv4_login_result | recv | 4 | B | 6 | 16.7% (1/6) | ['6-255'] unobserved |
| recv7_channel_result | recv | 7 | B | 6 | 0.0% (0/4) | [] default_success |
| recv5_check_id_result | recv | 5 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv6_register_result | recv | 6 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv44_china_check_id | recv | 44 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv45_china_register | recv | 45 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv61_nc_auth_result | recv | 61 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv46_china_register_strings | recv | 46 | B | 1 | 0.0% (0/0) | [] unknown_domain |
| recv62_ssn_result | recv | 62 | B | 2 | 0.0% (0/0) | [] unknown_domain |
| recv24_whisper_failure | recv | 24 | B | 2 | 0.0% (0/1) | [] unknown_domain |
| recv71_where_result | recv | 71 | B | 2 | 16.7% (1/6) | [] unknown_domain |
| recv79_create_room_result | recv | 79 | B | 9 | 100.0% (1/1) | ['9-255'] unobserved |
| recv80_join_room_result | recv | 80 | B | 7 | 100.0% (1/1) | ['7-255'] unobserved |
| recv81_quick_join_result | recv | 81 | B | 6 | 100.0% (1/1) | ['6-255'] unobserved |
| recv88_create_room_alt_result | recv | 88 | B | 4 | 100.0% (1/1) | [1, '4-7', '9-255'] unhandled_in_handler |
| recv111_ban_result | recv | 111 | B | 5 | 0.0% (0/3) | [4, '6-255'] unhandled_in_handler |
| recv112_start_result | recv | 112 | B | 2 | 0.0% (0/0) | [] unknown_domain |
| recv116_chief_ban_warning | recv | 116 | B | 2 | 100.0% (1/1) | [] unknown_domain |
| recv124_start_validation_error | recv | 124 | B | 1 | 0.0% (0/0) | [] unknown_domain |
| recv199_buy_present_result | recv | 199 | B | 8 | 0.0% (0/11) | ['1,3,5,7-10,12-15,17,18,20,21,23-255'] partially_enumerated |
| recv202_delete_result | recv | 202 | B | 2 | 0.0% (0/2) | [] unknown_domain |
| recv203_gift_notices | recv | 203 | B | 4 | 100.0% (5/5) | [202, '0-199', '205-255'] unobserved |
| recv204_coupon_result | recv | 204 | B | 2 | 28.6% (2/7) | [] unknown_domain |
| recv212_resell_result | recv | 212 | B | 3 | 0.0% (0/4) | ['3-255'] unobserved |
| recv255_gachapon_result | recv | 255 | B | 2 | 100.0% (1/1) | [] unknown_domain |
| recv257_gachapon_result | recv | 257 | B | 2 | 100.0% (1/1) | [] unknown_domain |
| recv261_shop_redirect | recv | 261 | B | 2 | 100.0% (1/1) | [] unknown_domain |
| recv273_usermarket_register_result | recv | 273 | B | 2 | 0.0% (0/2) | [] unknown_domain |
| recv274_usermarket_stop_selling_result | recv | 274 | B | 2 | 0.0% (0/2) | [] unknown_domain |
| recv276_usermarket_change_lucci_result | recv | 276 | B | 2 | 100.0% (4/4) | [] unknown_domain |
| recv277_usermarket_buy_result | recv | 277 | B | 2 | 33.3% (2/6) | [] unknown_domain |
| recv105_exchange_state_u8 | recv | 105 | B | 1 | 0.0% (0/0) | [] unknown_domain |
| recv130_result | recv | 130 | B | 1 | 0.0% (0/0) | [] unknown_domain |
| recv201_nexonpass_result | recv | 201 | B | 1 | 0.0% (0/2) | [] unknown_domain |
| recv242_sms_send_result | recv | 242 | B | 1 | 0.0% (0/0) | ['0-9', '18-255'] unobserved |
| recv226_social_result_result | recv | 226 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv227_change_zzang_id_result | recv | 227 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv228_pm_changed_ongamenet_result | recv | 228 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv229_pm_changed_normal_from_zzang_result | recv | 229 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv230_pm_changed_normal_result | recv | 230 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv254_couple_social_result | recv | 254 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv267_user_search_result | recv | 267 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv34_nc_block_result | recv | 34 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv32_pc_room_userinfo_shop_result | recv | 32 | B | 1 | 100.0% (1/1) | [] unknown_domain |
| recv1_has_update_blob | recv | 1 | B | 2 | 0.0% (0/1) | [] none |
| recv2_has_update_blob | recv | 2 | B | 2 | 0.0% (0/1) | [] none |
| recv10_has_update_blob | recv | 10 | B | 2 | 0.0% (0/1) | [] none |
| recv53_has_update_blob | recv | 53 | B | 2 | 0.0% (0/1) | [] none |
| recv189_has_update_blob | recv | 189 | B | 2 | 0.0% (0/1) | [] none |
| connect_recv0_handshake | recv | 0 | B | 1 | 33.3% (1/3) | ['1-255'] rejected |
| lobby_strategy_shapes | both | [75, 79, 80, 83, 86, 87, 88, 102, 103, 104, 105, 106, 107, 109, 115] | C | 8 | 100.0% (8/8) | [] server_config_unknown |
| locale_region_shapes | both | [0, 2, 4, 5, 6, 12, 21, 25, 76, 93] | C | 9 | 90.0% (9/10) | — |
| feature_flag_shapes | both | [5, 11, 14, 102, 113, 198, 204, 224, 270, 271, 279, 303] | C | 10 | 80.0% (8/10) | — |
| packed_slot_state_prepare | both | [88, 90, 104, 105] | D | 1 | 0.0% (0/1) | — |
| packed_player_ingame | recv | [139, 146, 156, 171] | D | 1 | 0.0% (0/1) | — |
| udp_game_opcodes | both | [0, 1, 2, 3, 4, 5] | D | 3 | 100.0% (3/3) | — |
| recv175_sync_object_create | recv | 175 | F | 1 | 75.0% (3/4) | [] not_enumerated |
| udp4_sync_object_payload | both | 4 | F | 1 | 100.0% (1/1) | [] not_enumerated |
| typed_record_families | recv | [63, 70, 197, 220, 221] | F | 4 | 37.5% (3/8) | — |

類別分布：{'A_subcommand_shape': 20, 'B_result_state_code': 53, 'E_peek_second_layer': 3, 'D_packed_mask': 4, 'C_context_variant': 3, 'F_polymorphic_delegate': 3}。全體欄位 unknown 比例 38.4%（140/365）。

## 2. 關鍵結論（與既有文件不同處）

1. **send148 不是 ack，是 desync/NACK**，subtype **0–7**（既有文件 1–4 不完整）；recv148 是 game result，同號不同義。
2. **opcode73 兩方向無關**：recv73 = exchange ask/result subtype 0–9（配 send70 action 0/1/2）；send73 = character count + grade list，**不是 subtype、不是 exchange**。
3. **send113 ↔ recv144 版面不對稱**：server 會剝除/轉換/補欄（v0 u32 被剝、v1/v2 u32×2 不讀、v15 大幅縮短、v12 u32 條件讀）；send 未觀測 variant 5/8/10/13 為 server-originated 候選。
4. **Timebomb**：send146 subtype 1–6（3 無 caller）；recv183 state 1/2/3，state2/3 帶 u32，0 與 ≥4 被 client 視為 packet error 並以 send146 subtype6 回報 log。
5. **send117 subtype 補 4–7**（缺口 3）；**send119 逐 subtype 版面不同**，統一欄位表不成立；recv120 subtype9 第二欄是 u16 不是 u8；recv126 = u8 prefix + recv127 同一 delegate（subtype 1–18）。
6. **Peek NPC script** 外層 opcode 未證明，不可指派給 recv175/UDP4；SealMon subtype7 以 offset 讀且不消費 cursor。

## 3. 逐家族逐 subtype 表

### send113_bomber_variant（send 113，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，low nibble=player slot, high nibble=variant 0-15 [proved]
- common：`u8` player_low_variant_high [proved]; `u16` x_pixel [proved]; `u16` y_pixel [proved]
- unknown 欄位比例：12.9%（4/31）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | item_count_delta_report | inferred | `u8` count_before [inferred]; `u8` item_or_state_id [inferred]; `u8` delta_signed_as_u8 [inferred]; `u32` shop_item_id [inferred]（only if delta>0） | CGOBomber/CGOSurvivalBomber/CGOStageClearBomber item apply; Item/Niddle nearby | recv144 variant0 (server strips u32, see recv table) | 0x0044E498 L74605-L74621; 0x00508BE0 L236565-L236579; 0x0051D02B L256611-L256625 |
| 1 | state_transition_report_a | inferred | `u32` value_a [unknown]; `u32` value_b [unknown] | after local sub_44AF53 transition when field11576!=0 and field11627>=0 | recv144 variant1 (no payload read) | 0x004EDB76 L213247-L213260 |
| 2 | state_transition_report_b | inferred | `u32` value_a [unknown]; `u32` value_b [unknown] | after vtable+200 transition; also second site in sub_4F3D22 | recv144 variant2 (no payload read) | 0x004EDB76 L213262-L213275; 0x004F3D22 L218254-L218266 |
| 3 | state_flag_report | inferred | `u8` value_255_or_state [inferred]; `u8` flag_0_or_1 [proved] | two sites: 255,1 and state,0 | recv144 variant3 (only first u8 read) | 0x004F3C7B L218006-L218016; 0x004F3D22 L218307-L218317 |
| 4 | death_drop_report | inferred | `u8` killer_slot_or_255 [inferred]; `u8` drop_count [proved]（0 if no drops; else delegate writes count）; `u8[]` drop_tile_a_x_count [inferred]; `u8[]` drop_tile_b_x_count [inferred]; `u8[]` drop_type_x_count [inferred] | death handling; delegate sub_4E1424 enumerates drop tiles | recv144 variant4 (same shape) | 0x004EE839 L213748-L213766; 0x004F3D22 L218288-L218300; 0x004E1424 L201127-L201185 |
| 6 | signal_6 | unknown | （無 payload） | CGameStage site | recv144 variant6 (header only) | 0x004EDF1F L213340-L213348 |
| 7 | signal_7 | unknown | （無 payload） | CGOBomber site | recv144 variant7 (header only) | 0x00449DEF L71163-L71172 |
| 9 | tile_push_report | inferred | `u8` tile_x [inferred]; `u8` tile_y [inferred]; `u8` packed_count_high_dir_low [proved] | push/kick object along direction; count 1-3, sound 32/33 | recv144 variant9 (same shape) | 0x0044B432 L72171-L72188 |
| 11 | signal_11 | unknown | （無 payload） | after sub_4483E9 local transition | recv144 variant11 (header only) | 0x004EDB76 L213231-L213245 |
| 12 | couple_niddle_report | inferred | `u8` target_player_slot [inferred]; `u32` shop_item_id [inferred] | couple item match by user id string compare | recv144 variant12 (u32 read only if local predicate) | 0x0044E8A1 L74772-L74785 |
| 14 | state_sound_report | inferred | `u8` sound_offset_or_state [inferred]; `u8` flag_1 [proved] | vtable+204(1) locally first | recv144 variant14 (u8 sound,u8 state arg) | 0x00449AAA L71010-L71022 |
| 15 | rescue_item_report | inferred | `u8` count_before_capped_1 [inferred]; `u8` item_or_state_id [inferred]; `u8` delta_1_minus_count [inferred]; `u32` shop_item_id [inferred]（only if delta>0）; `u8` owner_slot_or_255 [inferred]（only if delta>0; 255 if no owner text）; `string` owner_text [inferred]（only if delta>0 and owner text non-empty） | rescue coin/item apply | recv144 variant15 (flag+u32 only) | 0x0044EB32 L74889-L74926 |

- 缺口 [5, 8, 10, 13]：unobserved_send — no send113 site writes these variants in C export; recv144 handles them, so server-originated or transformed; NOT proved nonexistent
- 未解：u32 value_a/value_b in variant1/2 (tick vs id vs checksum) unknown
- 未解：variant6/7/11 names unknown

### recv144_bomber_variant（recv 144，A_subcommand_shape，tcp_stage:CGameStage）

- discriminator：position=0，type=u8，low nibble=player slot, high nibble=variant 0-15 [proved]
- common：`u8` player_low_variant_high [proved]; `u16` x_pixel [proved]; `u16` y_pixel [proved]
- unknown 欄位比例：0.0%（0/25）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | item_count_delta_apply | inferred | `u8` count_before [inferred]; `u8` item_or_state_id [inferred]; `u8` flag_nonzero_sets_stage_flag [inferred] | reads only if bomber field+8 !=0; calls sub_448688(v5,field1,field0,field2); NO u32 read (differs from send113 v0) | send113 v0 | 0x004F267E L216951-L216972 |
| 1 | state_transition_apply_a | inferred | （無 payload） | if field11576!=0 and field11627>=0: set pos vtable+96, sub_44AF53 (reads no packet fields) | send113 v1 (u32,u32 not read here) | L216973-L216979; 0x0044AF53 L71868-L71899 |
| 2 | state_transition_apply_b | inferred | （無 payload） | set pos, vtable+200 | send113 v2 | L216980-L216983 |
| 3 | state_arg_apply | inferred | `u8` state_arg [inferred] | set pos, vtable+204(arg), then sub_4F18E1(stage,player,4) | send113 v3 (second u8 not read) | L216984-L216988; L217107-L217109 |
| 4 | death_drop_apply | inferred | `u8` killer_slot [inferred]; `u8` drop_count [inferred]; `u8[]` drop_tile_a_x_count [inferred]; `u8[]` drop_tile_b_x_count [inferred]; `u8[]` drop_type_x_count [inferred] | killer match loop, death cleanup, spawn drops, sound28 | send113 v4 same shape | L216989-L217025 |
| 5 | mass_respawn_apply | inferred | `u8` entry_count [inferred]; `u8[]` player_slot_x_count [inferred]; `u16[]` x_pixel_x_count_9999_sentinel [inferred]; `u16[]` y_pixel_x_count_9999_sentinel [inferred] | per entry set pos unless 9999, cleanup; sound28. No send113 v5 site: server-originated candidate | none observed (send v5 gap) | L217026-L217044 |
| 6 | respawn_or_state_apply | inferred | （無 payload） | only if header y (i16) >=0: set pos, sub_44D9BC | send113 v6 | L217045-L217051 |
| 7 | state_apply_7 | inferred | （無 payload） | if vtable+152(-1)!=0 then vtable+192; header x/y NOT applied | send113 v7 | L217052-L217055 |
| 8 | state_apply_8 | inferred | （無 payload） | set pos; if vtable+156(-1)!=0 then vtable+176. No send113 v8 site | none observed | L217056-L217060 |
| 9 | tile_push_apply | inferred | `u8` tile_x [inferred]; `u8` tile_y [inferred]; `u8` packed_count_high_dir_low [proved] | set pos, sub_4470E1(bomber,count,dir,tile_x,tile_y) | send113 v9 same | L217061-L217067 |
| 10 | state_apply_10 | unknown | （無 payload） | sub_448372(bomber); header x/y not applied. No send113 v10 site | none observed | L217068-L217070 |
| 11 | state_apply_11 | unknown | （無 payload） | sub_4483E9(bomber); header x/y not applied | send113 v11 | L217071-L217073 |
| 12 | couple_niddle_apply | inferred | `u8` target_player_slot [inferred]; `u32` shop_item_id [inferred]（only if local sub_446195(bomber) true; no flag byte on wire in this branch） | CGOCoupleNiddleEffect on both bombers, vtable+204(1) on target | send113 v12 (u32 always written) | L217074-L217096; L217120-L217133 |
| 13 | state_clear_apply | inferred | （無 payload） | vtable+204(0). No send113 v13 site | none observed | L217097-L217099 |
| 14 | state_sound_apply | inferred | `u8` sound_offset_plus_133 [inferred]; `u8` state_arg [inferred] | set pos, vtable+204(state_arg), play sound offset+133, sub_4F18E1(...,4) | send113 v14 | L217100-L217109 |
| 15 | rescue_coin_apply | inferred | `u8` has_item_flag [inferred]（read only if local sub_446195(bomber) true）; `u32` shop_item_id [inferred]（only if flag!=0） | CGORescueCoinEffect, sound141 | send113 v15 (much longer; server transforms) | L217110-L217134 |

- 缺口 []：none — all 16 variants 0-15 handled; default unreachable because high nibble is 4-bit
- 未解：conditional reads (v0/v1/v6/v12/v15) depend on local bomber state: server must still send full layout; unread tail is discarded with packet
- 未解：variant names are temporary labels, not original enum names

### send148_desync_nack（send 148，B_result_state_code，tcp_game_ctor3）

- discriminator：position=2，type=u8，third field; code 0-7 observed [proved]
- common：`u8` player_slot_or_255 [proved]; `u32` per_player_value_or_global_value [unknown]
- unknown 欄位比例：50.0%（1/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | object_list_full_or_missing | inferred | （無 payload） | 114-entry object list full (CBombOwner) or expected object missing in sub_4F2065 | recv138/140/141/142 family desync report (inferred) | 0x004387EA L54913-L54916; L54950-L54953; 0x004F2065 L216734-L216738 |
| 1 | recv138_player_out_of_range | proved | （無 payload） | recv138 handler: player>10 | recv138 | 0x004EC331 L211970-L211972 |
| 2 | recv140_spawn_failed | proved | （無 payload） | recv140 handler: sub_4E7716 spawn returns 0; player field is ack_player from packet | recv140 | 0x004EC806 L212168-L212183 |
| 3 | recv141_item_mismatch | proved | （無 payload） | recv141 handler: item object field != packet param | recv141 | 0x004ECAAA L212316-L212352 |
| 4 | recv142_tile_object_missing | proved | （無 payload） | recv142 handler: tile object pointer null | recv142 | 0x004EB01C L210851-L210863 |
| 5 | item_apply_impossible | inferred | （無 payload） | item count/state apply fails: already applied, missing item object, or missing shop item | send113 v0/v15 / recv144 v0 context | 0x00448688 L70078-L70087; 0x0044E498 L74627-L74629; L74681-L74684 |
| 6 | item_amount_exceeds_cap | inferred | （無 payload） | survival/stageclear bomber: requested amount exceeds per-item cap | send113 v0 context | 0x00508BE0 L236518-L236522; 0x0051D02B L256564-L256568 |
| 7 | item_count_underflow | inferred | （無 payload） | item count goes negative after subtraction | send113 v0/v15 context | L70089-L70097; L74586-L74590; L74877-L74881 |

- 缺口 ['8-255']：unobserved — no caller passes >=8; server-side handling unknown, not proved invalid
- 未解：u32 field: if player==-1 (255 on wire) sub_5D92A8(global,0), else j[player+141] dword; tick vs id vs checksum unknown (0x004EAB99 L210557-L210565)
- 未解：this is a NACK/desync report, not a success ack: codes 1-4 fire only on handler validation failure

### send146_timebomb_client（send 146，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，subtype 1-6 observed [proved]
- unknown 欄位比例：33.3%（1/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | nondetermined_timeout_request | proved | （無 payload） | CTimebombNondetermined periodic update, threshold 0x4E20 | recv183 state1 | 0x0050BBF1 L239405-L239421 |
| 2 | determining_timeout_request | proved | （無 payload） | CTimebombDetermining periodic update, threshold 0xBB8 | recv183 state2 | 0x0050BA30 L239288-L239313 |
| 3 | u8_report_no_caller | unknown | `u8` value [unknown] | helper sub_50977F has NO caller in C export (dead or vtable/indirect) | unknown | 0x0050977F L237129-L237142 |
| 4 | require_new_timebomb | proved | （無 payload） | holder gone / explosion path; paired with log string in one site | recv183 state1 (inferred) | 0x0050AA67 L238325-L238330; 0x0050B7D0 L239140-L239155 |
| 5 | pair_validation_failed | inferred | `u32` other_player_slot [inferred] | CTimebombDetermined: pair check sub_50A46F fails, reports this+5 slot | recv183 state3 (inferred) | 0x0050B6D7 L239060-L239083 |
| 6 | error_log_string | proved | `string` log_text [proved] | packet-error diagnostics from all state handlers + gone-away message | none (one-way log) | 0x00509822 L237170-L237183; L239145-L239147; L239218-L239220; L239337-L239340; L239436-L239438; L239559-L239561 |

- 缺口 [0, '7-255']：unobserved_send — client never writes these in export; server may still define them
- 未解：subtype3 semantics/caller unknown

### recv183_timebomb_server（recv 183，A_subcommand_shape，tcp_typed_enGameServerPacket）

- discriminator：position=0，type=u32，state; deserializer reads 4 raw bytes (BE primitive family), value 1-3 accepted [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | enter_determining | proved | （無 payload） | base handler CTimebombState::sub_50BE5B: any state -> index1 Determining | send146 subtype1/4 | 0x004379BA L53821-L53833; 0x0050BE5B L239568-L239579 |
| 2 | roulette_stopping_target | proved | `u32` target_player_slot_candidate [inferred] | only valid in Determining; value stored component+28, transition index2 RouletteStopping; enter reads it as target | send146 subtype2 | 0x0050BAB2 L239317-L239346; 0x0050BD27 L239469-L239488 |
| 3 | determined_holder_assign | proved | `u32` holder_player_slot [inferred] | only valid in Determined (index3, entered locally from RouletteStopping after 200ms); sets holder, sound70 | send146 subtype5 | 0x0050B8CD L239190-L239226; 0x0050BD7F L239509-L239545 |

- 缺口 [0, '4-4294967295']：rejected_by_client — deserializer reads no extra u32; every state handler treats as packet error and sends send146 subtype6 log. Value exists on wire possibility but is invalid in this build
- 未解：state object index order proved by ctor: 0 Nondetermined,1 Determining,2 RouletteStopping,3 Determined (L237485-L237517); packet state != index for state3
- 未解：state2 u32 exact role (target slot) inferred from RouletteStopping enter

### send73_character_list_report（send 73，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，NOT a subtype: character count [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| count | character_grade_list | inferred | `u8` character_count [proved]; `u8[]` character_grade_or_id_x_count [inferred] | sub_5D949D count + sub_4879BC per character; same helpers as join_room char list. NOT exchange (exchange ask is send70) | none proved; recv73 is unrelated exchange result | 0x004BABFF L168525-L168558; 0x0054728B L294043-L294070 |

- 缺口 []：none — count is a length, value domain = character count; no subtype values
- 未解：exact trigger/pairing unknown; family04 name CharacterSlotSelect is a misleading temporary label

### recv73_exchange_ask_result（recv 73，A_subcommand_shape，tcp_stage:CChatStage）

- discriminator：position=0，type=u8，subtype 0-9 [proved]
- unknown 欄位比例：10.0%（1/10）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | exchange_ask_incoming | proved | `string` counterparty_id [inferred]; `u8` ask_flag [unknown] | AskExYesOrNo dialog; ignore-list/busy auto-reply send70 action2; accept send70 action1, reject action2. Gate: if feature check sub_5ED5B6(...,7)!=0 then subtype0 ignored entirely | send70 action0/1/2 | 0x004AF840 L158315-L158329; L158333-L158344; L158419-L158604 |
| 1 | ask_answer_yes | proved | `string` counterparty_id [inferred] | AskExAnswerYes | send70 action0 | L158606-L158635 |
| 2 | ask_answer_no | proved | `string` counterparty_id [inferred] | AskExAnswerNo; increments local counter | send70 action0 | L158636-L158685 |
| 3 | enter_exchange_room | proved | `i16` room_list_index [inferred]; `u32` session_id [inferred] | stores j+86/j[92], stage18 exchange | send70 action1 (inferred) | L158686-L158698 |
| 4 | no_available_exchange_slot | proved | （無 payload） | NoAvailableExchangeSlot dialog | send70 | L158699-L158727 |
| 5 | ask_no_user | proved | `string` counterparty_id [inferred] | AskExNoUser | send70 | L158728-L158759 |
| 6 | ask_cant_ask | proved | `string` counterparty_id [inferred] | AskExCantAsk | send70 | L158760-L158789 |
| 7 | ask_cant_enter | proved | （無 payload） | AskExCantEnter | send70 | L158790-L158814 |
| 8 | ask_busy | proved | `string` counterparty_id [inferred] | AskExBusy | send70 | L158815-L158844 |
| 9 | ask_2p_user | proved | `string` counterparty_id [inferred] | AskEx2PUser | send70 | L158845-L158884 |

- 缺口 ['10-255']：unobserved — default: break, no reads; not proved nonexistent server-side
- 未解：case0 u8 ask_flag semantics unknown (passed to sub_4A63C9 on accept)

### send70_exchange_ask_respond（send 70，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，action 0-2 [proved]
- common：`string` counterparty_id [inferred]
- unknown 欄位比例：0.0%（0/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | ask_exchange | proved | `string` counterparty_id [inferred] | AskExWaitPlease | recv73 subtype0 on target / 1,2,5,6,8,9 result | 0x004ABBDE L154836-L154886 |
| 1 | accept_exchange | proved | `string` counterparty_id [inferred] | dialog yes in recv73 case0; AskExRespondYes | recv73 subtype3 | L158473-L158487 |
| 2 | reject_or_ignore_exchange | proved | `string` counterparty_id [inferred] | overloaded: ignore-list auto-reply, busy, dialog no, deny; distinguished only by local state | recv73 subtype2 | L158335-L158344; L158515-L158563 |

- 缺口 ['3-255']：unobserved_send — no site writes >=3

### recv120_event_bonus（recv 120，A_subcommand_shape，tcp_stage）

- discriminator：position=0，type=u8，subtype 0-9 [proved]
- unknown 欄位比例：0.0%（0/14）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | message | proved | `string` message [inferred] | CNoticeStage line | none | 0x004AA868 L153949-L153960 |
| 1 | event_exp_up | proved | `u16` amount [inferred] | eventExpUp notice | none | L153961-L153971 |
| 2 | event_nice_lucci_up | proved | `u16` amount [inferred]; `u8` player_slot [inferred] | balance+=amount if slot==self; eventNiceLucciUp | none | L153972-L153991 |
| 3 | event_nice_exp_up | proved | `u16` amount [inferred] | eventNiceExpUp | none | L153992-L154001 |
| 4 | event_nice_win_up | proved | （無 payload） | no fields; format arg from local state | none | L154002-L154009 |
| 5 | imperial_lose_bonus | proved | `u16` amount [inferred]; `u8` player_slot [inferred] | ImperialLoseBonus | none | L154010-L154025 |
| 6 | imperial_upgrade_room | proved | （無 payload） | ImperialUpgradeRoom | none | L154026-L154033 |
| 7 | couple_lucci_bonus | proved | `u16` amount [inferred]; `u8` player_slot [inferred] | CoupleLucciBonus | none | L154034-L154049 |
| 8 | boss_kill_lucci_bonus | proved | `u16` amount [inferred]; `u8` player_slot [inferred]; `string` name_or_message [inferred] | BossKillLucciBonus | none | L154050-L154077 |
| 9 | rabbit_hunter_lucci_bonus | proved | `u16` amount [inferred]; `u16` player_slot [proved]（u16 here, u8 in cases 2/5/7/8） | RabbitHunterLucciBonus | none | L154078-L154093 |

- 缺口 ['10-255']：unobserved — no default reads

### send100_exchange_action（send 100，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，action; 2,3,5 observed [proved]
- unknown 欄位比例：0.0%（0/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 2 | cancel_or_reset | inferred | （無 payload） | dialog non-confirm / state 3,4 paths | recv127 subtype6/7 (inferred) | 0x00558142 L308482-L308505 |
| 3 | submit_offer_stock | proved | `u32` lucci_or_total [inferred]; `u8` record_count [inferred]; `u32[]` shop_item_id_x_count [inferred]; `bytes[16][]` date_x_count [inferred] | offer submit; stock container sub_55CF70 | recv127 subtype1/4/10 (inferred) | L308490-L308499; 0x0055CF70 L312558-L312600 |
| 5 | confirm_exchange | inferred | （無 payload） | exchange dialog result 3 | recv127 subtype8/10 (inferred) | L308482-L308505 |

- 缺口 [0, 1, 4, '6-255']：unobserved_send — builder accepts any u8; only 2/3/5 callers found
- 未解：action2/5 names inferred from dialog flow

### recv126_127_exchange_state（recv [126, 127]，A_subcommand_shape，tcp_stage:CExchangeStage）

- discriminator：position=0 (127) / 1 (126)，type=u8，subtype 1-18; recv126 prepends u8 prefix_state (value domain unknown) passed to sub_558918 [proved]
- common：`u8` prefix_state_recv126_only [unknown]（only opcode126）
- unknown 欄位比例：10.0%（1/10）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | unlocked | proved | `string` user_id [inferred] | ExUnlocked | send100 | 0x00559DCC L309960-L309995 |
| 2 | unlock_plz_invite | proved | （無 payload） | ExUnlockPlzInvite | send100 | L309996-L310010 |
| 3 | unlock_wait | proved | （無 payload） | ExUnlockWait | send100 | L310011-L310025 |
| 4 | confirm | proved | `string` user_id [inferred] | ExConfirm | send100 | L310026-L310060 |
| 5 | wait_to_confirm | proved | （無 payload） | ExWaitToConfirm | send100 | L310061-L310075 |
| 6 | canceled | proved | `string` user_id [inferred] | ExCanceled | send100 | L310076-L310110 |
| 7 | reset | proved | `string` user_id [inferred] | ExReset | send100 | L310111-L310145 |
| 8 | exchange_pressed | proved | `string` user_id [inferred] | ExExchangePressed | send100 action5 | L310146-L310180 |
| 9 | wait_exchange | proved | （無 payload） | ExWaitExchange | send100 | L310181-L310195 |
| 10 | exchange_success_stock | proved | `stock_container[]` per_player_stock [proved]（repeated local player_count times; each = u32 lucci,u8 count,(u32 id,bytes[16] date)xcount） | success dialog with per-player stock | send100 action3 | L310196-L310237; 0x0055D805 L313039-L313065 |
| 11 | leaved | proved | （無 payload） | ExLeaved | send100 | L310238-L310252 |
| 12 | joined | proved | （無 payload） | ExJoined | send100 | L310253-L310267 |
| 13 | reset_on_error | proved | （無 payload） | ExResetOnError | send100 | L310268-L310282 |
| 14 | lucci_tax | proved | `string` user_id [inferred]; `u32` amount_a [inferred]; `u32` amount_b [inferred] | ExLucciTax; dialog shows a-b | send100 | L310283-L310330 |
| 15 | exceeded_limit | proved | （無 payload） | ExExceededLimit | send100 | L310331-L310345 |
| 16 | already_have | proved | （無 payload） | ExAlreadyHave | send100 | L310346-L310360 |
| 17 | illegal_lucci | proved | （無 payload） | ExIllegalLucci | send100 | L310361-L310375 |
| 18 | full_item_bag_opposite | proved | （無 payload） | FullOfItemBagOfOpposite | send100 | L310376-L310390 |

- 缺口 [0, '19-255']：unobserved — default no reads; recv126 prefix value domain also unknown
- 未解：recv126 prefix_state semantics unknown (0x0055C14B L311708-L311725)

### send117_npc_script_action（send 117，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=1，type=u16，subtype after u16 object_id [proved]
- common：`u16` object_id [inferred]
- unknown 欄位比例：76.9%（10/13）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | say_text | proved | `string` say_text [inferred] | CScriptObject say | NPC script recv subtype5 (inferred, outer opcode unproved) | L86667-L86678; L259395-L259403 |
| 1 | object_state_value | inferred | `u8` value [inferred] | CMapActionObjState | NPC script subtype6 candidate | L258779-L258787 |
| 2 | tick_and_triple | unknown | `u32` global_value_dword_970B50 [unknown]; `u16` value_a [unknown]; `u16` value_b [unknown]; `u16` value_c [unknown] | script object report | unknown | L256942-L256955 |
| 4 | signal_4 | unknown | （無 payload） | protected value set 4 locally | NPC script subtype4 candidate | L255248-L255256 |
| 5 | signal_5 | unknown | （無 payload） | script object | unknown | L255099-L255107 |
| 6 | signal_6 | unknown | （無 payload） | script object | unknown | L255900-L255908 |
| 7 | signal_7 | unknown | （無 payload） | script object | unknown | L255930-L255938 |
| 8 | pair_report_8 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | script object | NPC script subtype11 candidate | L258822-L258830 |
| 9 | pair_report_9 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | script object | NPC script subtype12 candidate | L258807-L258815 |
| 10 | pair_report_10 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | script object | NPC script subtype13 candidate | L258837-L258845 |

- 缺口 [3, '11-65535']：unobserved_send — subtype3 has no send site; not proved invalid

### send118_tile_action（send 118，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=1，type=u8，subtype 1-4 after u8 player_slot [proved]
- common：`u8` player_slot [inferred]
- unknown 欄位比例：83.3%（15/18）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | tile_action_1 | unknown | `u8` a [unknown]; `u8` b [unknown]; `u8` c [unknown]; `u8` d [unknown] | tile interaction | recv142 candidate (inferred) | 0x004EA34D L210029-L210050 |
| 2 | tile_action_2 | unknown | `u8` a [unknown]; `u8` b [unknown]; `u8` c [unknown] | tile interaction | unknown | 0x004EA457 L210072-L210092 |
| 3 | tile_action_3_flagged | unknown | `u8` packed_flag_or_0x20 [proved]; `u8` b [unknown]; `u8` c [unknown]; `u8` d [unknown]; `u16` value_2000_candidate [inferred]; `u8` e [unknown]; `u8` f [unknown] | tile interaction with 0x20 flag bit | unknown | 0x004EA4E1 L210093-L210125 |
| 4 | tile_action_4 | unknown | `u8` a [unknown]; `u8` b [unknown]; `u8` c [unknown] | tile interaction | unknown | 0x004EA3CD L210051-L210071 |

- 缺口 [0, '5-255']：unobserved_send — 
- 未解：coordinate order / parameter roles unknown

### send119_script_object_report（send 119，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u16，subtype 0-4 [proved]
- unknown 欄位比例：18.8%（3/16）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | report_0 | unknown | `u16` const_1 [proved]; `u32` object_id [inferred]; `u32` arg [unknown]; `u16` tile_x [inferred]; `u16` tile_y [inferred] | script object | unknown | L261659-L261672 |
| 1 | report_1 | unknown | `u32` object_id [inferred]; `u16` param_40_candidate [unknown]; `u16` arg [unknown] | script object | unknown | L261591-L261601 |
| 2 | report_2_id_u16 | unknown | `u16` object_id_truncated [proved] | script object; id written as u16 only | unknown | L261609-L261617 |
| 3 | report_3_random_choice | inferred | `u16` random_choice_0_1_2 [proved]; `u32` object_id [inferred]; `u16` tile_x [inferred]; `u16` tile_y [inferred] | rand()%5 mapped to 0/1/2 | unknown | L261482-L261497 |
| 4 | report_4 | unknown | `u32` object_id [inferred]; `u16` tile_x [inferred]; `u16` tile_y [inferred] | script object | unknown | L261570-L261580 |

- 缺口 ['5-65535']：unobserved_send — 

### npc_script_peek_second_layer（recv None，E_peek_second_layer，unknown_outer_opcode）

- discriminator：position=0，type=u8，peeked without advancing cursor (sub_696670 offset read); base handler re-reads [proved]
- unknown 欄位比例：61.5%（8/13）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | attackmon_state_0 | inferred | （無 payload） | AttackMon peek0 -> sub_5192AC | send117 candidate | 0x005192CD L252680-L252720; 0x00696670 L595661-L595680 |
| 1 | attackmon_state_32 | inferred | （無 payload） | AttackMon peek1 -> state32 | send117 candidate | L252680-L252720 |
| 2 | attackmon_u16_value | unknown | `u8` subtype_consumed [inferred]; `u16` value [unknown] | AttackMon peek2 | unknown | L252680-L252760 |
| 4 | base_signal_4 | unknown | （無 payload） | base: vtable+280/+284; AttackMon peek4 same | send117 subtype4 candidate | 0x0051B0EA L254520-L254580 |
| 5 | base_say_text | proved | `string` say_text [inferred] | base CScriptObject | send117 subtype0 candidate | L254520-L254600 |
| 6 | base_u8_value | unknown | `u8` value [unknown] | base: nonzero -> vtable+188 | send117 subtype1 candidate | L254520-L254620 |
| 7 | attackmon_seal_subcode | inferred | `u8` subtype_or_offset0 [inferred]; `u32` id_or_value [inferred]（SealMon reads at offset+1 without consuming cursor）; `i16` subcode_5_sound_6_pair [proved]（offset+5; subcode6 then i16,i16 at offset; subcode5 sound56） | AttackMon: u8 discard,u32 discard,i16 code. SealMon peek7: offset reads, cursor NOT advanced | unknown | L252720-L252820; 0x0051CAEF L256222-L256300 |
| 9 | pudadak_state_19 | inferred | （無 payload） | PudadakMon peek9 -> state19, records timeGetTime | unknown | 0x0051C487 L255811-L255880 |
| 10 | pudadak_state_20 | inferred | （無 payload） | PudadakMon peek10 -> state20 | unknown | L255811-L255880 |
| 11 | base_pair_11 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | base handler | send117 subtype8 candidate | L254580-L254660 |
| 12 | base_pair_12 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | base handler | send117 subtype9 candidate | L254580-L254660 |
| 13 | base_pair_13 | unknown | `u16` value_a [unknown]; `u16` value_b [unknown] | base handler | send117 subtype10 candidate | L254580-L254660 |

- 缺口 [3, 8, '14-255']：unhandled_in_traced_handlers — base/Attack/Seal/Pudadak traced; other NPC classes may override vtable+48, not fully enumerated
- 未解：outer opcode carrying NPC script payload NOT proved (vtable+48 handler slot proved by PE vtable read; do not assign to recv175/UDP4)
- 未解：per-class overrides beyond Basic/Attack/Seal/Pudadak/Rabbit not enumerated

### rabbit_script_u16（recv None，E_peek_second_layer，unknown_outer_opcode）

- discriminator：position=0，type=u16，subtype 1-7; distinct from NPC u8 family [proved]
- unknown 欄位比例：91.7%（11/12）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | rabbit_1 | unknown | `u16` a [unknown]; `u16` b [unknown]; `u16` choice [unknown] | Rabbit handler | unknown | 0x00522E6C L262340-L262430 |
| 2 | rabbit_2 | unknown | `u16` a [unknown]; `u16` b [unknown] | Rabbit | unknown | L262340-L262430 |
| 3 | rabbit_3 | unknown | `u16` a [unknown]; `u16` b [unknown] | Rabbit | unknown | L262340-L262430 |
| 4 | rabbit_4 | unknown | `u16` a [unknown]; `u16` b [unknown]; `u32` discarded [proved] | Rabbit | unknown | L262340-L262450 |
| 5 | rabbit_5 | unknown | `u16` a [unknown]; `u16` b [unknown] | Rabbit | unknown | L262340-L262430 |
| 6 | rabbit_6_flag | unknown | （無 payload） | sets local flag | unknown | L262340-L262460 |
| 7 | rabbit_7_destroy_candidate | inferred | （無 payload） | may send sync-object destroy | unknown | L262340-L262480 |

- 缺口 [0, '8-65535']：unhandled_in_handler — 
- 未解：outer opcode unproved

### send8_crash_dump_chunk（send 8，A_subcommand_shape，tcp_general_ctor2）

- discriminator：position=0，type=u8，chunk kind 0/1 [proved]
- unknown 欄位比例：33.3%（1/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | dump_chunk | proved | `u32` byte_count [inferred]; `bytes` dump_bytes [inferred] | crash dump upload | recv9 offset request (inferred) | L419484 |
| 0 | dump_end | proved | `u32` end_or_header_value [unknown] | crash dump end marker | recv9 (inferred) | L420068 |

- 缺口 ['2-255']：unobserved_send — 

### send34_desc_query（send 34，A_subcommand_shape，tcp_small）

- discriminator：position=0，type=u8，query kind 0/1 [proved]
- common：`string` query_value [inferred]
- unknown 欄位比例：0.0%（0/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | desc_id_query | inferred | `string` query_value [inferred] | DescID | recv44/5 candidate | L138629 |
| 1 | desc_ptid_query | inferred | `string` query_value [inferred] | DescPTID | recv44/5 candidate | L138750 |

- 缺口 ['2-255']：unobserved_send — 

### send66_user_info_query（send 66，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=1，type=u8，query kind after string [proved]
- common：`string` target_user_id [inferred]
- unknown 欄位比例：50.0%（1/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | plain_query | inferred | （無 payload） | user info query | recv70 PUserInfoResult candidate | docs/families/05-chat-friend-guild.md §4.1 |
| 1 | query_with_extra | inferred | `u8` extra_param [unknown] | user info query with extra byte | recv70 candidate | docs/families/05-chat-friend-guild.md §4.1 |

- 缺口 ['2-255']：unobserved_send — 

### send72_shout_speaker（send 72，B_result_state_code，tcp_game_ctor3）

- discriminator：position=1，type=u8，speaker subtype; fixed shape, range check suggests 1-5 [proved]
- common：`u8` speaker_item_type [inferred]; `string` message_text [inferred]
- unknown 欄位比例：0.0%（0/5）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1-5 | speaker_subtype_range | inferred | `u8` speaker_item_type [inferred]; `u8` speaker_subtype [inferred]; `string` message_text [inferred] | shout speaker item | recv77 shout display | docs/families/05-chat-friend-guild.md §4.1 |

- 缺口 [0, '6-255']：unobserved_send — range check inferred, per-value names unknown

### send273_equip_changes（send 273，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=0，type=u8，subtype 0,1,2,4 observed [proved]
- common：`u8` character_index [inferred]; `u16` dirty_count [inferred]; `u8[]` slot_category_x_count [inferred]; `u32[]` shop_item_id_x_count [inferred]
- unknown 欄位比例：33.3%（2/6）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | equip_change_0 | unknown | （無 payload） | equip dirty list | recv273 is UserMarket (same number, unrelated) | docs/families/04-shop-avatar-inventory.md send273 |
| 1 | equip_change_1_tail | unknown | `u8` tail_flag_candidate [unknown] | extra characterCount/tail candidate | none proved | docs/families/04-shop-avatar-inventory.md send273 |
| 2 | equip_change_2 | unknown | （無 payload） | equip dirty list | none proved | docs/families/04-shop-avatar-inventory.md send273 |
| 4 | equip_change_4_tail | unknown | `u8` tail_flag_candidate [unknown] | extra tail candidate | none proved | docs/families/04-shop-avatar-inventory.md send273 |

- 缺口 [3, '5-255']：unobserved_send — subtype3 gap
- 未解：tail field order for subtype1/4 needs per-site recheck

### send274_item_message（send 274，B_result_state_code，tcp_game_ctor3）

- discriminator：position=1，type=u8，item subtype; fixed shape [proved]
- unknown 欄位比例：75.0%（3/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| any | item_type_subtype_pair | unknown | `u8` item_type [unknown]; `u8` item_subtype [unknown]; `u32` item_id_or_count [unknown]; `string` message_text [inferred] | chat item message; note shop family also registers send274 deco text (cross-family duplicate, channel/context differs) | unknown | docs/families/05-chat-friend-guild.md §4.1 |

- 缺口 []：unknown_domain — value domain unknown

### send279_present_phase（send 279，A_subcommand_shape，tcp_game_ctor3）

- discriminator：position=4，type=u8，phase is TAIL field, not head [proved]
- common：`u32` shop_item_id [inferred]; `string` recipient_id [inferred]; `string` message_or_sender_text [unknown]
- unknown 欄位比例：33.3%（1/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | present_init | proved | （無 payload） | first send; optional feature1/64 password string before phase | recv199 code4 confirm | 0x0052C5A2 L272282-L272486 |
| 1 | present_confirm_echo | proved | （無 payload） | echo after recv199 code4, fields echoed | recv199/238 delivered | 0x0058EBFE L358513-L358557 |

- 缺口 ['2-255']：unobserved_send — 

### recv214_qmark_type（recv 214，A_subcommand_shape，tcp_stage）

- discriminator：position=0，type=u32，type/result [proved]
- unknown 欄位比例：60.0%（3/5）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 1 | lucci_reward | proved | `u32` lucci_amount [inferred]; `u32` discarded [proved] | balance+=amount; QMarkSysMsgGetLucci | none proved | 0x005396F0 L283103-L283116 |
| other | item_reward | unknown | `u32` item_field_a [unknown]; `u32` item_field_b [unknown]; `u32` item_field_c [unknown] | else-branch item triple, shopItem lookup | none proved | L283157-L283160 |

- 缺口 [0, '2-4294967295']：collapsed_else_branch — handler distinguishes only type==1 vs else; per-value semantics unknown

### recv99_stage_command（recv 99，A_subcommand_shape，tcp_stage）

- discriminator：position=0，type=u16，command; only 11 traced [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 11 | trigger_send78 | inferred | （無 payload） | command 11 triggers send78 same-channel reselect | send78 | analysis/semantics_07*.json recv99 |

- 缺口 ['0-10', '12-65535']：unobserved — other commands may exist

### udp_peer_type（both None，E_peek_second_layer，udp_peer）

- discriminator：position=0，type=u8，peer framing type, distinct from UDP game opcode 0-5 [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | peer_register | inferred | （無 payload） | peer registration | UDP game opcode family | docs/families/03-ingame*.md UDP section |
| 1 | peer_data | inferred | （無 payload） | carries UDP game opcode payload | UDP 0-5 | docs/families/03-ingame*.md UDP section |
| 4 | peer_vtable36 | unknown | （無 payload） | dispatch vtable+36 | unknown | docs/families/03-ingame*.md UDP section |

- 缺口 [2, 3, '5-255']：dropped_by_client — handler discards other types

### recv85_room_delta_mask（recv 85，D_packed_mask，tcp_stage:CLobbyStage）

- discriminator：position=2，type=u8，change_mask bits after u16 index + u32 session_id [proved]
- common：`u16` room_index [inferred]; `u32` session_id [inferred]
- unknown 欄位比例：7.1%（1/14）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0x01 | playing_bit | inferred | `u8` playing_flag [inferred] | handler check order, not bit order | send75/79 context | docs/families/02-lobby*.md recv85 |
| 0x02 | map_guild_bit | inferred | `u16` map_id [inferred]; `u32` guild_id [inferred] |  |  | docs/families/02-lobby*.md recv85 |
| 0x04 | current_bit | inferred | `u8` current_count [inferred] |  |  | docs/families/02-lobby*.md recv85 |
| 0x08 | max_bit | inferred | `u8` max_count [inferred] |  |  | docs/families/02-lobby*.md recv85 |
| 0x20 | locked_bit | inferred | `u8` locked_flag [inferred] | checked before 0x10 title in handler |  | docs/families/02-lobby*.md recv85 |
| 0x10 | title_bit | inferred | `string` room_title [inferred] |  |  | docs/families/02-lobby*.md recv85 |
| 0x40 | guild_flag_bit | inferred | `u8` guild_flag [inferred] |  |  | docs/families/02-lobby*.md recv85 |
| 0x80 | full_refresh_bit | inferred | `string` room_title [inferred]; `u8` locked_flag [inferred]; `u8` field96 [unknown]; `u8` mode [inferred] | title+locked+field96+mode bundle |  | docs/families/02-lobby*.md recv85 |

- 缺口 []：none — all 8 bits traced; combinations are additive in handler check order

### recv4_login_result（recv 4，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result 0-5 [proved]
- unknown 欄位比例：16.7%（1/6）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | login_success | proved | `bytes` success_player_records_and_settings [unknown]（feature6 prefix pair, per-player 16-field records, feature9 tail; china layout differs） | stage transition | send2/11 | 0x00567400 L321112-L321151 |
| 1 | not_registered | proved | （無 payload） | ErrLogin* | send2/11 | 0x00567400 L321112-L321151 |
| 2 | already_logged_in | proved | （無 payload） | confirm -> send10 disconnect | send2/11 | 0x00567400 L321112-L321151 |
| 3 | unknown_error | inferred | （無 payload） | ErrLoginUnknown | send2/11 | 0x00567400 L321112-L321151 |
| 4 | forbidden_until | proved | `u8` discarded [proved]; `u16` until_a [inferred]; `u16` until_b [inferred] | region flag64 swaps u16 order | send2/11 | 0x00567400 L321112-L321151 |
| 5 | new_user_china | proved | `u8` count [inferred]; `bytes` dialog_data [inferred] | CNewUserDlgChina | send2/11 | 0x00567400 L321112-L321151 |

- 缺口 ['6-255']：unobserved — 

### recv7_channel_result（recv 7，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result; default=success [proved]
- unknown 欄位比例：0.0%（0/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | cannot_connect | proved | （無 payload） | ErrCannotConnect | send5 | 0x0056C0C8 L325089-L325245 |
| 2 | premium_recommend | proved | （無 payload） |  | send5 | 0x0056C0C8 L325089-L325245 |
| 4 | version_mismatch | proved | （無 payload） | ErrVersionMisMatch | send5 | 0x0056C0C8 L325089-L325245 |
| 5 | server_not_active | proved | （無 payload） | ErrServerNotActive | send5 | 0x0056C0C8 L325089-L325245 |
| 11 | checking_server | proved | （無 payload） | ErrCheckingServer | send5 | 0x0056C0C8 L325089-L325245 |
| default_incl_1 | connect_success | proved | `u8` channel_type [inferred]; `u32` channel_index [inferred]; `u32` ip [inferred]; `i16` port [inferred] | ip/port 0 = cannot connect; reconnect + send6 variant B | send5 | 0x0056C0C8 L325089-L325245 |

- 缺口 []：default_success — any non-error code is success: value domain cannot be enumerated from client

### recv5_check_id_result（recv 5，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code (domain not fully enumerated) [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_dialog | inferred | `u8` second_code_or_ok_flag [unknown]（recv5 only: read before ErrIdOk） | Err* string branches | send3 | 0x00566975 L320539 |

- 缺口 []：unknown_domain — per-code table not re-traced in this phase; do not invent enum

### recv6_register_result（recv 6，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code (domain not fully enumerated) [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_dialog | inferred | `u8` second_code_or_ok_flag [unknown]（recv5 only: read before ErrIdOk） | Err* string branches | send4 | 0x005690F0 L322588 |

- 缺口 []：unknown_domain — per-code table not re-traced in this phase; do not invent enum

### recv44_china_check_id（recv 44，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code (domain not fully enumerated) [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_dialog | inferred | `u8` second_code_or_ok_flag [unknown]（recv5 only: read before ErrIdOk） | Err* string branches | send3 china | 0x00562D42 L317578 |

- 缺口 []：unknown_domain — per-code table not re-traced in this phase; do not invent enum

### recv45_china_register（recv 45，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code (domain not fully enumerated) [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_dialog | inferred | `u8` second_code_or_ok_flag [unknown]（recv5 only: read before ErrIdOk） | Err* string branches | send4 china | 0x00562F8E L317723 |

- 缺口 []：unknown_domain — per-code table not re-traced in this phase; do not invent enum

### recv61_nc_auth_result（recv 61，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code (domain not fully enumerated) [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_dialog | inferred | `u8` second_code_or_ok_flag [unknown]（recv5 only: read before ErrIdOk） | Err* string branches | login NC auth | 0x00567CCD L321546 |

- 缺口 []：unknown_domain — per-code table not re-traced in this phase; do not invent enum

### recv46_china_register_strings（recv 46，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result_minus_1 branch [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_branch | unknown | （無 payload） |  | send4 china | 0x00563359 L317907 |

- 缺口 []：unknown_domain — 

### recv62_ssn_result（recv 62，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result nonzero=error [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | ssn_ok | inferred | （無 payload） | CCheckSSNManager | send47 | 0x00494079 L133883 |
| nonzero | ssn_error | inferred | （無 payload） | ErrorCheckSSN | send47 | 0x00494079 L133883 |

- 缺口 []：unknown_domain — nonzero values not enumerated

### recv24_whisper_failure（recv 24，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 code [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | failure_with_target | inferred | `string` target_id [inferred] | string only when code==0 | send20 | docs/families/05-chat-friend-guild.md recv24 |
| nonzero | failure_no_string | inferred | （無 payload） |  | send20 | docs/families/05-chat-friend-guild.md recv24 |

- 缺口 []：unknown_domain — nonzero codes not enumerated

### recv71_where_result（recv 71，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 found_flag [proved]
- unknown 欄位比例：16.7%（1/6）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| found | where_found | inferred | `string` user_id [inferred]; `u8` location_kind [inferred]; `u32` discarded [proved]; `u16` room_no_or_sentinel [inferred]; `string` channel_or_room_name [unknown]（conditional） |  | send68 | docs/families/05-chat-friend-guild.md recv71 |
| not_found | where_not_found | inferred | `string` user_id [inferred] | tail conditional on found flag | send68 | docs/families/05-chat-friend-guild.md recv71 |

- 缺口 []：unknown_domain — location_kind values unknown

### recv79_create_room_result（recv 79，B_result_state_code，tcp_stage:CLobbyStage）

- discriminator：position=0，type=u8，u8 result 0-8 [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | create_success | proved | `bytes` strategy_dependent_success_layout [unknown]（see C_lobby_strategy family） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 1 | same_room_exist | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 2 | no_empty_slot | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 3 | cant_create_room | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 4 | no_authority | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 5 | invalid_grade_create | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 6 | invalid_lucci_create | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 7 | invalid_gachapon_create | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |
| 8 | dont_have_tm_item_create | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv79 |

- 缺口 ['9-255']：unobserved — 

### recv80_join_room_result（recv 80，B_result_state_code，tcp_stage:CLobbyStage）

- discriminator：position=0，type=u8，u8 result 0-6 [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | join_success | proved | `bytes` strategy_dependent_success_layout [unknown] |  | send76 | docs/families/02-lobby*.md recv80 |
| 1 | wrong_password | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |
| 2 | cant_join_room | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |
| 3 | invalid_grade | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |
| 4 | invalid_lucci | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |
| 5 | invalid_gachapon | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |
| 6 | dont_have_tm_item_join | proved | （無 payload） |  | send76 | docs/families/02-lobby*.md recv80 |

- 缺口 ['7-255']：unobserved — 

### recv81_quick_join_result（recv 81，B_result_state_code，tcp_stage:CLobbyStage）

- discriminator：position=0，type=u8，u8 result 0-5 [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | quick_join_success | proved | `bytes` success_layout [unknown] |  | send77 candidate | docs/families/02-lobby*.md recv81 |
| 1 | cant_find_empty_room | proved | （無 payload） |  | send77 candidate | docs/families/02-lobby*.md recv81 |
| 2 | invalid_grade | proved | （無 payload） |  | send77 candidate | docs/families/02-lobby*.md recv81 |
| 3 | invalid_lucci | proved | （無 payload） |  | send77 candidate | docs/families/02-lobby*.md recv81 |
| 4 | invalid_gachapon | proved | （無 payload） |  | send77 candidate | docs/families/02-lobby*.md recv81 |
| 5 | dont_have_tm_item_join | proved | （無 payload） |  | send77 candidate | docs/families/02-lobby*.md recv81 |

- 缺口 ['6-255']：unobserved — 

### recv88_create_room_alt_result（recv 88，B_result_state_code，tcp_stage:CLobbyStage）

- discriminator：position=0，type=u8，u8 result [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | create_success | proved | `bytes` strategy_dependent_success_layout [unknown] |  | send75/79 | docs/families/02-lobby*.md recv88 |
| 2 | no_empty_slot | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv88 |
| 3 | cant_create_room | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv88 |
| 8 | dont_have_tm_item_create | proved | （無 payload） |  | send75/79 | docs/families/02-lobby*.md recv88 |

- 缺口 [1, '4-7', '9-255']：unhandled_in_handler — other codes produce no dialog/read

### recv111_ban_result（recv 111，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 subtype 0,1,2,3,5 [proved]
- unknown 欄位比例：0.0%（0/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | ban_result_0 | unknown | （無 payload） |  | send91 | docs/families/05-chat-friend-guild.md recv111 |
| 1 | ban_result_1 | unknown | （無 payload） |  | send91 | docs/families/05-chat-friend-guild.md recv111 |
| 2 | ban_result_2_target | inferred | `string` target_id [inferred] |  | send91 | docs/families/05-chat-friend-guild.md recv111 |
| 3 | ban_result_3_target | inferred | `string` target_id [inferred] |  | send91 | docs/families/05-chat-friend-guild.md recv111 |
| 5 | ban_result_5_target | inferred | `string` target_id [inferred] |  | send91 | docs/families/05-chat-friend-guild.md recv111 |

- 缺口 [4, '6-255']：unhandled_in_handler — code4 gap inside observed range

### recv112_start_result（recv 112，B_result_state_code，tcp_stage:CPrepareStage）

- discriminator：position=0，type=u8，u8 code 0=ok [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | start_ok | proved | （無 payload） | game start | send95 candidate | docs/families/02-lobby*.md recv112 |
| nonzero | start_error_dialog | inferred | （無 payload） | multiple error values, dialog strings | send95 candidate | docs/families/02-lobby*.md recv112 |

- 缺口 []：unknown_domain — full error code table in family02 evidence, not re-enumerated here

### recv116_chief_ban_warning（recv 116，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 warning_kind [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | warning_with_value | inferred | `u16` value [unknown] | u16 only kind0 |  | docs/families/05-chat-friend-guild.md recv116 |
| nonzero | warning_no_value | inferred | （無 payload） |  |  | docs/families/05-chat-friend-guild.md recv116 |

- 缺口 []：unknown_domain — kind values beyond 0 not enumerated

### recv124_start_validation_error（recv 124，B_result_state_code，tcp_stage:CPrepareStage）

- discriminator：position=0，type=u8，u8 error code [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | validation_error_dialog | inferred | （無 payload） | code domain proved by dialog strings in family02 | send95 candidate | docs/families/02-lobby*.md recv124 |

- 缺口 []：unknown_domain — per-code table not re-enumerated here

### recv199_buy_present_result（recv 199，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code [proved]
- unknown 欄位比例：0.0%（0/11）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | buy_success_expiry | proved | `bytes[8]` ole_date_expiry [proved] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 2 | success_expiry_2 | proved | `bytes[8]` ole_date_expiry [proved] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 4 | present_confirm | proved | `u32` echo_a [inferred]; `string` echo_b [inferred]; `string` echo_c [inferred]; `string` password [inferred]（feature1 only） | echo -> send279 phase1 | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 6 | cant_present_exceed | inferred | `u32` limit [inferred] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 11 | cant_buy_exceed2 | inferred | `u32` limit [inferred] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 16 | cannot_present_for | inferred | `u32` shop_item_id [inferred] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 19 | cannot_present_for_19 | inferred | `u32` shop_item_id [inferred] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |
| 22 | success_expiry_22 | proved | `bytes[8]` ole_date_expiry [proved] |  | send270/279/309 | 0x0058EBFE L358066-L359848 |

- 缺口 ['1,3,5,7-10,12-15,17,18,20,21,23-255']：partially_enumerated — other codes show dialogs without traced tail fields; full table in family04 evidence

### recv202_delete_result（recv 202，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| success | delete_success | inferred | `u32` deleted_id [inferred]; `u32` discarded [proved] |  | send271 | 0x00547038 L293933 |
| other | delete_result_dialog | unknown | （無 payload） |  | send271 | 0x00547038 L293933 |

- 缺口 []：unknown_domain — code mapping unknown

### recv203_gift_notices（recv 203，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 per-record gift type (not head) [proved]
- common：`u8` record_count_candidate [unknown]
- unknown 欄位比例：100.0%（5/5）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 200 | gift_type_200 | unknown | `bytes` fixed_record [unknown] | fixed record shape |  | docs/families/04-shop-avatar-inventory.md recv203 |
| 201 | gift_type_201 | unknown | `bytes` fixed_record [unknown] |  |  | docs/families/04-shop-avatar-inventory.md recv203 |
| 203 | gift_type_203 | unknown | `bytes` fixed_record [unknown] |  |  | docs/families/04-shop-avatar-inventory.md recv203 |
| 204 | gift_type_204 | unknown | `bytes` fixed_record [unknown] |  |  | docs/families/04-shop-avatar-inventory.md recv203 |

- 缺口 [202, '0-199', '205-255']：unobserved — 202 gap inside observed range

### recv204_coupon_result（recv 204，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result code [proved]
- unknown 欄位比例：28.6%（2/7）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| success_or_feature8_code1 | coupon_prizes | inferred | `u32` prize_count [inferred]; `bytes[8][]` ole_date_expiry_x_count [proved]; `u32[]` prize_shop_item_id_x_count [proved]; `u32[]` amount_x_count [unknown]; `u32[]` valid_days_x_count [inferred]; `u32[]` unknown_x_count [unknown] |  | send280 | 0x0053A6F1 L283810-L284520 |
| limit | cant_present_exceed | inferred | `u16` limit [inferred] | conditional tail | send280 | 0x0053A6F1 L283810-L284520 |

- 缺口 []：unknown_domain — exact error code mapping incomplete

### recv212_resell_result（recv 212，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result 0/1/2 [proved]
- unknown 欄位比例：0.0%（0/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | resell_success | proved | `string` item_name [inferred]; `u32` deleted_id [inferred]; `u32` discarded [proved]; `u32` lucci_amount_added [proved] | balance+=amount | send283 | 0x00546D3F L293781-L293900 |
| 1 | resell_fail | proved | （無 payload） |  | send283 | 0x00546D3F L293781-L293900 |
| 2 | resell_close | proved | （無 payload） |  | send283 | 0x00546D3F L293781-L293900 |

- 缺口 ['3-255']：unobserved — 

### recv255_gachapon_result（recv 255，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 success flag [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| success | gachapon_prize | inferred | `bytes` prize_layout [unknown] |  | send254/256 candidate | docs/families/04-shop-avatar-inventory.md gachapon |
| failure | gachapon_fail | inferred | （無 payload） |  | send254/256 candidate | docs/families/04-shop-avatar-inventory.md gachapon |

- 缺口 []：unknown_domain — flag values/prize layout in family04

### recv257_gachapon_result（recv 257，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 success flag [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| success | gachapon_prize | inferred | `bytes` prize_layout [unknown] |  | send254/256 candidate | docs/families/04-shop-avatar-inventory.md gachapon |
| failure | gachapon_fail | inferred | （無 payload） |  | send254/256 candidate | docs/families/04-shop-avatar-inventory.md gachapon |

- 缺口 []：unknown_domain — flag values/prize layout in family04

### recv261_shop_redirect（recv 261，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 success flag [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| success | shop_redirect | inferred | `bytes` redirect_fields [unknown] |  |  | docs/families/04-shop-avatar-inventory.md recv261 |
| failure | shop_redirect_fail | unknown | （無 payload） |  |  | docs/families/04-shop-avatar-inventory.md recv261 |

- 缺口 []：unknown_domain — 

### recv273_usermarket_register_result（recv 273，B_result_state_code，tcp_stage）

- discriminator：position=0，type=i16，i16 signed result, negative=error [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| nonnegative | success | inferred | `u32` shop_item_id [inferred] | fixed tail regardless of code | send326/327/329/330 | 0x005734F0 L330972 |
| negative | error_dialog | proved | `u32` shop_item_id [inferred] | error string table sub_572AB2 L330443; tail still present | send326/327/329/330 | 0x005734F0 L330972 |

- 缺口 []：unknown_domain — negative code table at L330443 not transcribed per-value in this phase

### recv274_usermarket_stop_selling_result（recv 274，B_result_state_code，tcp_stage）

- discriminator：position=0，type=i16，i16 signed result, negative=error [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| nonnegative | success | inferred | `u32` shop_item_id [inferred] | fixed tail regardless of code | send326/327/329/330 | 0x005736F5 L331075 |
| negative | error_dialog | proved | `u32` shop_item_id [inferred] | error string table sub_572AB2 L330443; tail still present | send326/327/329/330 | 0x005736F5 L331075 |

- 缺口 []：unknown_domain — negative code table at L330443 not transcribed per-value in this phase

### recv276_usermarket_change_lucci_result（recv 276，B_result_state_code，tcp_stage）

- discriminator：position=0，type=i16，i16 signed result, negative=error [proved]
- unknown 欄位比例：100.0%（4/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| nonnegative | success | inferred | `u32` amount_a [unknown]; `u32` amount_b [unknown] | fixed tail regardless of code | send326/327/329/330 | 0x0057388F L331171 |
| negative | error_dialog | proved | `u32` amount_a [unknown]; `u32` amount_b [unknown] | error string table sub_572AB2 L330443; tail still present | send326/327/329/330 | 0x0057388F L331171 |

- 缺口 []：unknown_domain — negative code table at L330443 not transcribed per-value in this phase

### recv277_usermarket_buy_result（recv 277，B_result_state_code，tcp_stage）

- discriminator：position=0，type=i16，i16 signed result, negative=error [proved]
- unknown 欄位比例：33.3%（2/6）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| nonnegative | success | inferred | `u32` shop_item_id [inferred]; `u32` amount_or_inventory_id [unknown]; `bytes[8]` ole_date_expiry [proved] | fixed tail regardless of code | send326/327/329/330 | 0x00573991 L331228 |
| negative | error_dialog | proved | `u32` shop_item_id [inferred]; `u32` amount_or_inventory_id [unknown]; `bytes[8]` ole_date_expiry [proved] | error string table sub_572AB2 L330443; tail still present | send326/327/329/330 | 0x00573991 L331228 |

- 缺口 []：unknown_domain — negative code table at L330443 not transcribed per-value in this phase

### recv105_exchange_state_u8（recv 105，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 state (single field) [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| any | exchange_state_value | unknown | （無 payload） | whole packet is one u8; note send105 is admin restrict, unrelated |  | docs/families/02-lobby*.md recv105 |

- 缺口 []：unknown_domain — value domain unknown

### recv130_result（recv 130，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result candidate [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_130 | unknown | （無 payload） |  |  | analysis/semantics_03*.json recv130 |

- 缺口 []：unknown_domain — 

### recv201_nexonpass_result（recv 201，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result_or_flag [proved]
- unknown 欄位比例：0.0%（0/2）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| any | nexonpass_url_result | unknown | `u32` discarded_a [proved]; `u32` discarded_b [proved] | URL built from local data | send309 candidate | 0x0058C8EA L356209 |

- 缺口 []：unknown_domain — 

### recv242_sms_send_result（recv 242，B_result_state_code，tcp_secondary）

- discriminator：position=0，type=u8，u8 code 10-17 [proved]
- unknown 欄位比例：0.0%（0/0）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 10-17 | sms_result_dialog | inferred | （無 payload） | codes 10-17 observed range | send297 | docs/families/05-chat-friend-guild.md recv242 |

- 缺口 ['0-9', '18-255']：unobserved — per-code names unknown

### recv226_social_result_result（recv 226，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv226 |

- 缺口 []：unknown_domain — value domain unknown

### recv227_change_zzang_id_result（recv 227，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv227 |

- 缺口 []：unknown_domain — value domain unknown

### recv228_pm_changed_ongamenet_result（recv 228，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv228 |

- 缺口 []：unknown_domain — value domain unknown

### recv229_pm_changed_normal_from_zzang_result（recv 229，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv229 |

- 缺口 []：unknown_domain — value domain unknown

### recv230_pm_changed_normal_result（recv 230，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv230 |

- 缺口 []：unknown_domain — value domain unknown

### recv254_couple_social_result（recv 254，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv254 |

- 缺口 []：unknown_domain — value domain unknown

### recv267_user_search_result（recv 267，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv267 |

- 缺口 []：unknown_domain — value domain unknown

### recv34_nc_block_result（recv 34，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv34 |

- 缺口 []：unknown_domain — value domain unknown

### recv32_pc_room_userinfo_shop_result（recv 32，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 result/flag head [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| observed | result_head | unknown | `bytes` tail_fields [unknown]（see semantics_07 entry） | social/couple family |  | analysis/semantics_07*.json recv32 |

- 缺口 []：unknown_domain — value domain unknown

### recv1_has_update_blob（recv 1，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 has_update [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | no_update | proved | （無 payload） | cache unchanged | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |
| nonzero | smartstream_blob | proved | `bytes_compressed` smartstream_blob [inferred] | cache sync blob | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |

- 缺口 []：none — boolean flag

### recv2_has_update_blob（recv 2，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 has_update [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | no_update | proved | （無 payload） | cache unchanged | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |
| nonzero | smartstream_blob | proved | `bytes_compressed` smartstream_blob [inferred] | cache sync blob | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |

- 缺口 []：none — boolean flag

### recv10_has_update_blob（recv 10，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 has_update [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | no_update | proved | （無 payload） | cache unchanged | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |
| nonzero | smartstream_blob | proved | `bytes_compressed` smartstream_blob [inferred] | cache sync blob | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |

- 缺口 []：none — boolean flag

### recv53_has_update_blob（recv 53，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 has_update [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | no_update | proved | （無 payload） | cache unchanged | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |
| nonzero | smartstream_blob | proved | `bytes_compressed` smartstream_blob [inferred] | cache sync blob | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |

- 缺口 []：none — boolean flag

### recv189_has_update_blob（recv 189，B_result_state_code，tcp_stage）

- discriminator：position=0，type=u8，u8 has_update [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | no_update | proved | （無 payload） | cache unchanged | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |
| nonzero | smartstream_blob | proved | `bytes_compressed` smartstream_blob [inferred] | cache sync blob | send0/9 | docs/families/01-login-connect-channel-tables.md cache sync |

- 缺口 []：none — boolean flag

### connect_recv0_handshake（recv 0，B_result_state_code，tcp_connect）

- discriminator：position=0，type=u8，u8 opcode must be 0 [proved]
- unknown 欄位比例：33.3%（1/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| 0 | connect_reply | proved | `i16` version [inferred]; `u8` has_extra [inferred]; `bytes` region_feature_tail [unknown]（conditional） | separate socket phase before login | send2 login | docs/families/01-login-connect-channel-tables.md connect |

- 缺口 ['1-255']：rejected — nonzero opcode = disconnect

### lobby_strategy_shapes（both [75, 79, 80, 83, 86, 87, 88, 102, 103, 104, 105, 106, 107, 109, 115]，C_context_variant，tcp_stage:CLobbyStage/CPrepareStage）

- discriminator：position=None，type=none，no wire discriminator; layout chosen by local strategy/stage/feature/region/category [proved]
- unknown 欄位比例：100.0%（8/8）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| send75_strategy_x4 | create_room_4_strategies | inferred | `bytes` strategy_layout [unknown] | 4 lobby strategies change create-room layout | recv79/88 | docs/families/02-lobby*.md send75 |
| send79_guild | create_guild_room | inferred | `bytes` guild_layout [unknown] | guild variant | recv79/88 | docs/families/02-lobby*.md send79 |
| recv79_80_88_success | success_layout_by_strategy | inferred | `bytes` success_layout [unknown] | success tail depends on lobby strategy | send75/76 | docs/families/02-lobby*.md |
| recv83_slot_count | slot_count_by_strategy | inferred | `bytes` slot_records [unknown] |  | send86/87 | docs/families/02-lobby*.md recv83 |
| send86_87_stage | chatting_vs_prepare | inferred | `bytes` stage_layout [unknown] | same opcode, stage decides | recv104/105 | docs/families/02-lobby*.md |
| recv102_session_vs_slot | session_or_slot | inferred | `bytes` layout [unknown] | feature15 also gates | send86 | docs/families/02-lobby*.md recv102 |
| recv103_stage_x3 | three_stage_layouts | inferred | `bytes` layout [unknown] | CChat/CPrepare/CGame variants; chat variant is ban/kick notice | send91 | docs/families/02/03/05 |
| recv104_105_106_107_109_115 | prepare_stage_variants | inferred | `bytes` layout [unknown] | stage variants incl. practice conditional in 104 | send86-95 | docs/families/02-lobby*.md |

- 缺口 []：server_config_unknown — which strategy server enables cannot be proved from client binary

### locale_region_shapes（both [0, 2, 4, 5, 6, 12, 21, 25, 76, 93]，C_context_variant，tcp）

- discriminator：position=None，type=none，no wire discriminator; layout chosen by local strategy/stage/feature/region/category [proved]
- unknown 欄位比例：90.0%（9/10）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| send21_invite_tail | invite_trailing_u8 | unknown | `u8` kind [unknown]（conditional） |  | recv25 | docs/families/05 send21 |
| send76_recv25_locale128 | locale128_tail | unknown | `string` password_or_title [unknown]（locale==128）; `u8` extra [unknown]（locale==128） | join/invite | send76/recv25 | docs/families/05 |
| send_recv93_feature | feature_gated_93 | unknown | `bytes` feature_tail [unknown] | send84 two shapes related | recv93 | docs/families/02 |
| login_region_variants | china_vs_global_login | inferred | `bytes` layout [unknown] | send2/4/6, recv4/11/13/16 region+feature layouts | recv4 | docs/families/01 |
| send10_disconnect_variants | signal_or_fields | inferred | `bytes` optional_fields [unknown] | no-field variant exists | recv4 result2 | docs/families/01 send10 |
| send3_38_variants | id_check_variants | unknown | `bytes` layout [unknown] |  | recv5/44 | docs/families/01 |
| send12_success_variant | success_layout | unknown | `bytes` layout [unknown] |  | recv13 candidate | docs/families/01 send12 |
| recv21_second_string | slash_prefix_second_string | inferred | `string` second_line [inferred]（only if first starts with //） | chat display | send16 | docs/families/05 recv21 |
| recv153_conditional | conditional_153 | unknown | `bytes` conditional_tail [unknown] | ingame | unknown | docs/families/03 recv153 |

### feature_flag_shapes（both [5, 11, 14, 102, 113, 198, 204, 224, 270, 271, 279, 303]，C_context_variant，tcp）

- discriminator：position=None，type=none，no wire discriminator; layout chosen by local strategy/stage/feature/region/category [proved]
- unknown 欄位比例：80.0%（8/10）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| send5_feature6 | channel_select_u16_tail | proved | `u16` feature6_tail [unknown]（feature6） |  | recv7 | docs/families/01 send5 |
| recv11_feature17 | feature17_block | unknown | `bytes` feature17_fields [unknown] |  | send2 | docs/families/01 recv11 |
| recv14_224_feature23 | feature23_block | unknown | `bytes` feature23_fields [unknown] |  | unknown | docs/families/04 |
| recv102_113_feature15 | feature15_block | unknown | `bytes` feature15_fields [unknown] |  | send86 | docs/families/02 |
| send270_category36_38 | buy_category_tail | inferred | `bytes` category_tail [unknown]（category 36/38） | category-dependent, not feature | recv199 | docs/families/04 send270 |
| send271_feature26 | delete_string_tail | unknown | `string` feature26_string [unknown]（feature26） |  | recv202 | docs/families/04 send271 |
| send279_feature1_64 | present_password_string | inferred | `string` password_or_md5 [inferred]（feature1/64） |  | recv199 code4 | 0x0052C5A2 L272454-L272467 |
| recv198_feature4 | feature4_tail | unknown | `bytes` feature4_fields [unknown] |  | unknown | docs/families/04 recv198 |
| recv204_feature8 | coupon_feature8 | inferred | `bytes` prize_layout [unknown]（feature8 code1） |  | send280 | 0x0053A6F1 L284000s |
| send303_slot | event_quest_slot | unknown | `u8` slot_index [inferred] |  | unknown | analysis/semantics_07 send303 |

### packed_slot_state_prepare（both [88, 90, 104, 105]，D_packed_mask，tcp）

- discriminator：position=0，type=u8，packed nibble/bitfield [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| slot_high_state_low | slot_state_packed | inferred | `u8` slot_high_nibble_state_low_nibble [inferred] | send88/90, recv104/105 prepare slot state | send88<->recv104 | docs/families/02 |

### packed_player_ingame（recv [139, 146, 156, 171]，D_packed_mask，tcp_stage:CGameStage）

- discriminator：position=0，type=u8，packed nibble/bitfield [proved]
- unknown 欄位比例：0.0%（0/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| player_packed | player_slot_packed | inferred | `u8` player_packed [inferred] | recv139/146/156/171 head field; nibble split per handler | send113 family | docs/families/03 |

### udp_game_opcodes（both [0, 1, 2, 3, 4, 5]，D_packed_mask，udp_game）

- discriminator：position=0，type=u8，packed nibble/bitfield [proved]
- unknown 欄位比例：100.0%（3/3）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| send0_4_recv0_5 | udp_opcode_range | inferred | `bytes` per_opcode_payload [unknown] | send 0-4, recv 0-5; UDP0/3 packed slot/state | peer type1 | docs/families/03 UDP |
| udp2_packed | udp2_nibble_asymmetry | unknown | `u8` packed_nibbles [unknown] | send/recv nibble order asymmetric, unresolved | UDP2 | docs/families/03 UDP2 |
| udp4_sync_object | udp4_polymorphic | unknown | `bytes` sync_object_payload [unknown] | vtable-dependent, see F family | recv175 | docs/families/03 UDP4 |

### recv175_sync_object_create（recv 175，F_polymorphic_delegate，tcp_stage:CGameStage）

- discriminator：position=0，type=varies，type/vtable decides payload interpretation [proved]
- unknown 欄位比例：75.0%（3/4）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| object_type_subtype | sync_object_class | unknown | `u16` object_id [inferred]; `u8` object_type [unknown]; `u16` subtype_or_class [unknown]; `bytes[20]` state_blob [unknown] | blob interpretation per class; per-class payloads not enumerated | UDP4 / send136 | docs/families/03 recv175 |

- 缺口 []：not_enumerated — per object_type/subtype blob layouts unknown

### udp4_sync_object_payload（both 4，F_polymorphic_delegate，udp_game）

- discriminator：position=0，type=varies，type/vtable decides payload interpretation [proved]
- unknown 欄位比例：100.0%（1/1）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| vtable136_132 | sync_object_update | unknown | `bytes` object_payload [unknown] | vtable+136/+132 delegate reads | recv175 | docs/families/03 UDP4 |

- 缺口 []：not_enumerated — per-class payloads unknown

### typed_record_families（recv [63, 70, 197, 220, 221]，F_polymorphic_delegate，tcp_typed）

- discriminator：position=0，type=varies，type/vtable decides payload interpretation [proved]
- unknown 欄位比例：37.5%（3/8）

| 值 | 名稱/暫名 | 信心 | 欄位序列（subtype/common 之外） | 脈絡 | pairing | 證據 VA+行號 |
|---|---|---|---|---|---|---|
| recv70_typed | PUserInfoResult_typed | unknown | `bytes` typed_payload_53plus_fields [unknown] | conditional typed fields | send66 | docs/families/04 recv70 |
| recv63_197_useritem | user_item_records | unknown | `u16` count [inferred]; `bytes` user_item_records [unknown] | record type decides fields | send273 | docs/families/04 |
| avatar220_221 | avatar_records | unknown | `bytes` avatar_record [unknown] | CUser/avatar subrecord | send273/274 | docs/families/04 |
| stock_container | stock_record | proved | `u32` lucci_or_total [inferred]; `u8` record_count [inferred]; `u32[]` shop_item_id_x_count [inferred]; `bytes[16][]` date_x_count [inferred] | shared by send100 action3 / recv127 subtype10 / recv211 | send100 | 0x0055CF70 L312558; 0x0055D805 L313039 |

## 4. 靜態不可解項

- send113 variant 5/8/10/13 是否 server-only；recv144 vtable+176/192/200/204 狀態語意命名。
- send148 u32 欄位性質（tick/id/checksum）、subtype ≥8 是否存在。
- Timebomb send146 subtype3 caller/arg；recv183 state2 u32 是否必為 player slot（inferred）。
- send73 pairing；recv73 case0 u8 語意。
- Peek NPC script 外層 opcode 與逐 NPC class override 全枚舉；recv175/UDP4 逐 class blob 版面。
- 多個 B 類 result code 完整值域（unknown_domain 家族）與 server 是否送 handler 未處理值。
- C 類 strategy/feature/region 組合中 server 實際啟用組態。
- 條件讀取下 server 最大版面只能以 send site + recv 最大讀序交叉推定。

## 5. 全掃方法（完整性聲明）

掃描全部 570 個 semantics entries（排除 coverage map）：欄位名含 subtype/variant/kind/type/code/mode/action/result/state/flag/mask/packed/phase/category/status、條件型別 `?`、同 direction+opcode 多 entry、首欄 u8/u16/i16/u32；再對 mandatory 與次要家族直接深讀 C 匯出 handler/send sites，並以 PE vtable 實讀確認 peek handler slot。未列入者為固定版面且無 discriminator/條件尾欄/多型解讀證據者。跨 family 重複登記（如 send274、recv103）已標明，不灌水為新家族。
