# Evidence — semantics-03-ingame

來源：`CA.exe_0_y06j.c`（行號為該檔）、VA=image base 0x400000。信心定義同 family doc。JSON 為機器可讀正本；本檔給稽核軌跡與 phase-1 修正。

## Phase-1 修正（本階段靜態證據）

1. UDP 封裝已解：broadcast `[1][own_slot]` header（0x005ECA87 L444330），slot12=server peer（manager+1760）。
2. UDP opcode 寬度不對稱不存在：peer header 兩 u8 剝除後 game opcode 兩方向 u16（recv 0x004ECF93 L212578）。
3. 可靠 UDP 層不在 live path：入站走 cUnreliableQueueIn（sub_6943C0 L593693 seq=0）；可靠函數 sub_695220/694EF0/694BA0/694C20/694330 無直接呼叫端。
4. UDP recv1 為 13B 九欄位、recv3 為 26B、recv2 為 9B（非 phase-1 摘要的空/短讀取）；recv2 nibble 不對稱未解。
5. recv149 delegate sub_4EB0BB 讀 u16（L210877）；recv174 delegate sub_4EA592 讀 u16——extractor 空讀取為誤。
6. recv144 為 variant0–15 條件 payload、recv148/151/166/167/169 為 loop、recv153 有 feature-gate 條件欄位——flat read sequence 非固定 layout。
7. recv115 第三 u8 與 recv168 末 u8 為 discard 空讀取（proved）；recv115 末 u8 為條件欄位。
8. 新配對：send113↔recv144、send148 ack subtype1–4↔recv138/140/141/142、recv182→send145、recv266→send153、recv150→send114、recv166→send129/130。
9. send137 欄位名 objId/nParam 由 log 字串 proved（sub_579EE3 L336958）；send135 fixed-point ×10000 proved（sub_4EA8FA L210447）。

## Variant / 條件欄位明細

- send113/recv144 header：u8 player(low)+variant(high)、u16 x、u16 y（0x004F267E L216951-216955）。recv variant：0 三u8；1 delegate sub_44AF53；2 vtable+200；3 u8+報告95；4 死亡候選（killer u8、drop count+tile三元組、sound28）；5 mass respawn（count+(player,x,y)*、9999哨兵）；6 y signed檢查；7 vtable+192；8 vtable+176；9 tile三u8；10/11 狀態函數；12 couple niddle（target u8、條件u8+u32）；13 vtable+204(0)；14 sound_offset+133；15 rescue coin（條件u32）。
- send146 PTimebombClient subtype：1 nondetermined、2 determining、3 u8、4 gone-away字串路徑、5 u32、6 string log。recv183 PTimebombServer：u32 state，state2/3 加 u32（deserializer 0x004379BA L53821；handler 0x00509765 L237114）。
- send117 subtype：0 string(say)、1 u8、2 u32 tick+三u16、8/9/10 兩u16。send119 subtype0–4 含 x/40、y/40 tile 座標。send118 subtype1–4 tile action。
- recv151：u16,u16,u8 group_count；每組 u8 item_count、u16 item_attr_id（查 item 表）、每 item 三 u8（type<250、tile_y、tile_x）spawn sub_4E2338。
- recv166：u8、u32 session、u16 map_id候選、u8 loop、u16、尾 u8；送129/130。recv169：u8、u32 tick、u8 count(1–15)、每筆四u8，delta=packet-stage time。

## 逐 opcode 證據（VA + 行號）

### recv tcp 16 `game_stage_noop_16` (name inferred, semantic inferred)
- pairing: none
- 0x004F672F L220020 CGameStage seg=220188-220188 reads=(extractor empty; see corrected fields) delegated=[] strings=[]
- fields: (empty payload)
- open: handler直接return,空讀取proved

### recv tcp 21 `ingame_chat_21` (name inferred, semantic inferred)
- pairing: send122?
- 0x004F672F L220020 CGameStage seg=220191-220193 reads=string u8 delegated=['sub_4F4D49 0x004F4D49 L218813'] strings=[' : ']
- fields: 0:string:chat_text[inferred], 1:u8:param[unknown]
- open: string+u8

### recv tcp 23 `ingame_chat_23` (name inferred, semantic inferred)
- pairing: send122?
- 0x004F672F L220020 CGameStage seg=220194-220196 reads=string delegated=['sub_4F4F4B 0x004F4F4B L218907'] strings=[' : ']
- fields: 0:string:chat_text[inferred]
- open: string; feature gate

### recv tcp 104 `admin_value_104` (name inferred, semantic unknown)
- pairing: send104?
- 0x004F672F L220020 CGameStage seg=220197-220200 reads=u8 bytes[3u] delegated=['sub_4EAA5E 0x004EAA5E L210489'] strings=[]
- fields: 0:u8:player_or_room[unknown], 1:bytes[3]:flags_3[unknown]
- open: u8+bytes[3]

### recv tcp 115 `npc_state_115` (name inferred, semantic inferred)
- pairing: send115
- 0x004F672F L220020 CGameStage seg=220202-220202 reads=u8 u8 u8 u8 u16 u8 delegated=['sub_4EA184 0x004EA184 L209904'] strings=[]
- fields: 0:u8:npc_slot[inferred], 1:u8:param_a[unknown], 2:u8:discarded[proved], 3:u8:param_b[unknown], 4:u16:param_u16[unknown], 5:u8:state_byte[inferred]
- open: 第三u8空讀取(discard)proved

### recv tcp 125 `udp_peer_mark_125` (name inferred, semantic inferred)
- pairing: send149/147
- 0x004F672F L220020 CGameStage seg=220180-220185 reads=u8 delegated=[] strings=[]
- fields: 0:u8:peer_slot[proved]
- open: u8 slot -> sub_5ECBF0

### recv tcp 131 `event2004_name_131` (name inferred, semantic inferred)
- pairing: send131
- component dispatch opcode=131; see evidence/semantics-03-ingame.md
- fields: 0:string:player_name[proved]
- open: string比對player name

### recv tcp 135 `timing_sync_135` (name inferred, semantic inferred)
- pairing: send135
- 0x004F672F L220020 CGameStage seg=220155-220158 reads=u32 u32 u32 u32 u32 u8 u32 u16 u8 u8 u32 u16 delegated=['sub_4F2065 0x004F2065 L216570'] strings=['Item/Shield']
- fields: 0:u32:timing_a[inferred], 1:u32:timing_b[proved], 2:u32:timing_c[proved], 3:u32:timing_d[proved], 4:u32:timing_e[proved], 5:u8:flag[unknown], 6:u32:unknown_6[unknown], 7:u16:unknown_7[unknown], 8:u8:unknown_8[unknown], 9:u8:unknown_9[unknown], 10:u32:unknown_10[unknown], 11:u16:unknown_11[unknown]
- open: 5*u32後條件欄位; Item/Shield鄰接

### recv tcp 136 `player_flag_136` (name inferred, semantic inferred)
- pairing: send127?
- 0x004F672F L220020 CGameStage seg=220161-220164 reads=u8 delegated=['sub_4EA206 0x004EA206 L209929'] strings=[]
- fields: 0:u8:player_index[proved]
- open: u8 index寫this+16024+idx=1

### recv tcp 137 `object_state_137` (name inferred, semantic unknown)
- pairing: send137 destroy?
- 0x004F672F L220020 CGameStage seg=220167-220170 reads=u8 u16 u8 u32 delegated=['sub_4EC8CB 0x004EC8CB L212187'] strings=[]
- fields: 0:u8:player[inferred], 1:u16:object_id[proved], 2:u8:param_a[unknown], 3:u32:param_u32[unknown]
- open: u8,u16,u8,u32

### recv tcp 138 `player_spawn_state_138` (name inferred, semantic inferred)
- pairing: ->send148 subtype1
- 0x004F672F L220020 CGameStage seg=220172-220175 reads=u8 u32 u32 u32 u8 u8 u8 u8 u8 u8 u8 u16 u16 u8 u8 u8 delegated=['sub_4EC331 0x004EC331 L211904'] strings=[]
- fields: 0:u8:player_slot[proved], 1:u32:id_or_tick_a[unknown], 2:u32:id_or_tick_b[unknown], 3:u32:id_or_tick_c[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u8:unknown_6[unknown], 7:u8:unknown_7[unknown], 8:u8:unknown_8[unknown], 9:u8:unknown_9[unknown], 10:u8:unknown_10[unknown], 11:u16:unknown_11[unknown], 12:u16:unknown_12[unknown], 13:u8:unknown_13[unknown], 14:u8:unknown_14[unknown], 15:u8:unknown_15[unknown]
- open: 長欄位; 三u32

### recv tcp 139 `bomb_object_event_139` (name inferred, semantic unknown)
- pairing: send109?
- 0x004F672F L220020 CGameStage seg=220146-220148 reads=u8 u16 u8 u8 delegated=['sub_4EC6AE 0x004EC6AE L212077'] strings=[]
- fields: 0:u8:player_packed[proved], 1:u16:object_id[inferred], 2:u8:tile_x[inferred], 3:u8:tile_y[inferred]
- open: u8 player|?,u16 obj,u8,u8 tile

### recv tcp 140 `bomb_water_spawn_140` (name inferred, semantic inferred)
- pairing: send118? ->send148 subtype2
- 0x004F672F L220020 CGameStage seg=220115-220117 reads=u8 u8 u8 u8 u8 u8 delegated=['sub_4EC806 0x004EC806 L212151'] strings=[]
- fields: 0:u8:type_or_player[unknown], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred], 3:u8:param_a[unknown], 4:u8:param_b[unknown], 5:u8:ack_player[inferred]
- open: 六u8 tile spawn sub_4E7716

### recv tcp 141 `item_pickup_141` (name inferred, semantic inferred)
- pairing: send118/133? ->send148 subtype3
- 0x004F672F L220020 CGameStage seg=220118-220120 reads=u8 u8 u8 delegated=['sub_4ECAAA 0x004ECAAA L212285', 'sub_587F30 0x00587F30 L350829'] strings=[]
- fields: 0:u8:player_slot[inferred], 1:u8:item_type[inferred], 2:u8:param[unknown]
- open: player,item?,type?; 條件peek

### recv tcp 142 `item_remove_142` (name inferred, semantic inferred)
- pairing: ->send148 subtype4
- 0x004F672F L220020 CGameStage seg=220121-220123 reads=u8 u8 u8 delegated=['sub_4EB01C 0x004EB01C L210840'] strings=[]
- fields: 0:u8:player_slot[inferred], 1:u8:param_a[unknown], 2:u8:param_b[unknown]
- open: 三u8

### recv tcp 144 `bomber_state_sync_144` (name inferred, semantic inferred)
- pairing: send113
- 0x004F672F L220020 CGameStage seg=220124-220126 reads=u8 u16 u16 u8 u8 u8 u8 u8 u8 u8 u8 u8 u8 u8 u16 u16 u8 u8 u8 u8 u8 u8 u8 u32 delegated=['sub_4F267E 0x004F267E L216890'] strings=[]
- fields: 0:u8:player_low_variant_high[proved], 1:u16:x_pixel[proved], 2:u16:y_pixel[proved], 3:variant_payload:variant_payload[inferred]
- open: variant0..15條件payload

### recv tcp 145 `tile_object_spawn_145` (name inferred, semantic unknown)
- pairing: send109?
- 0x004F672F L220020 CGameStage seg=220127-220129 reads=u8 u16 u16 u8 u16 delegated=['sub_4EA9CC 0x004EA9CC L210459'] strings=[]
- fields: 0:u8:unknown_0[unknown], 1:u16:unknown_1[unknown], 2:u16:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u16:unknown_4[unknown]
- open: u8,u16,u16,u8,u16

### recv tcp 146 `tile_bomb_event_146` (name inferred, semantic unknown)
- pairing: send121? (非Timebomb146)
- 0x004F672F L220020 CGameStage seg=220130-220132 reads=u8 u8 u8 delegated=['sub_4EEB75 0x004EEB75 L213905'] strings=[]
- fields: 0:u8:player_packed[proved], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred]
- open: 三u8; 與send146同號不同義

### recv tcp 148 `game_result_148` (name inferred, semantic inferred)
- pairing: send148 ack同號不同義
- 0x004F672F L220020 CGameStage seg=220133-220135 reads=u8 u8 u8 u8 u8 u8 u8 u8 u8 u16 u32 u8 u8 u8 u8 u32 u8 u32 u16 u16 u16 u8 u8 u16 u16 u32 u8 delegated=['vtable+344->0x004F2F8B 0x004F2F8B L217255'] strings=['AIName', 'ExpBonus', 'GameResultNiceKill', 'GameResultNiceWin', 'GameResultNiceWinKil', 'Item/DoubleExp', 'Item/DoubleExpXX']
- fields: 0:u8:player_count_or_flag[unknown], 1:record_loop:per_player_result_record[inferred]
- open: loop per-player; exp/lucci/win/kill字串

### recv tcp 149 `player_list_149` (name inferred, semantic unknown)
- pairing: send147/149?
- 0x004F672F L220020 CGameStage seg=220136-220138 reads=(extractor empty; see corrected fields) delegated=['sub_4EB0BB 0x004EB0BB L210867'] strings=[]
- fields: 0:u16:count_or_value[unknown]
- open: u16 count? sub_4EB0BB

### recv tcp 150 `stageclear_trigger_150` (name inferred, semantic inferred)
- pairing: ->send114
- component dispatch opcode=150; see evidence/semantics-03-ingame.md
- fields: (empty payload)
- open: 空讀取; delegate送114

### recv tcp 151 `item_drop_batch_151` (name inferred, semantic inferred)
- pairing: send95?
- 0x004F672F L220020 CGameStage seg=220139-220141 reads=u16 u8 u8 u16 u8 u8 u8 delegated=['sub_4F24A6 0x004F24A6 L216794'] strings=[]
- fields: 0:u16:x_or_map_param[unknown], 1:u16:y_or_map_param[unknown], 2:u8:group_count[proved], 3:group_loop:item_group_loop[proved]
- open: 巢狀loop: group,item_id,tiles

### recv tcp 152 `survival_score_152` (name inferred, semantic inferred)
- pairing: none proved
- component dispatch opcode=152; see evidence/semantics-03-ingame.md
- fields: 0:u8:player_a[inferred], 1:u8:score_a[inferred], 2:u8:param[unknown], 3:u8:player_b[inferred], 4:u8:score_b[inferred]
- open: 五u8 player/score

### recv tcp 153 `player_enter_leave_153` (name inferred, semantic inferred)
- pairing: send153?
- 0x004F672F L220020 CGameStage seg=220107-220109 reads=u8 u8 u8 bytes[3u] u32 bytes[3u] u8 string u32 string u8 u8 u32 u16 u32 u32 u32 u32 u8 u16 u16 u16 u16 delegated=['sub_4F2D1A 0x004F2D1A L217142', 'sub_4A42E8 0x004A42E8 L148171'] strings=[]
- fields: 0:u8:player_slot[inferred], 1:u8:state[unknown], 2:u8:flag[unknown], 3:bytes[3]:unknown_3[unknown], 4:u32:unknown_4[unknown], 5:bytes[3]:unknown_5[unknown], 6:u8:unknown_6[unknown], 7:string?:unknown_7[unknown], 8:u32:unknown_8[unknown], 9:user_info_subrecord:unknown_9[unknown]
- open: 長欄位含user info子結構

### recv tcp 154 `tile_object_remove_154` (name inferred, semantic unknown)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220043-220045 reads=u8 u8 u8 delegated=['sub_4ECD11 0x004ECD11 L212399'] strings=[]
- fields: 0:u8:tile_x[inferred], 1:u8:tile_y[inferred], 2:u8:param[unknown]
- open: 三u8

### recv tcp 155 `rabbit_catch_state_155` (name inferred, semantic inferred)
- pairing: none proved
- component dispatch opcode=155; see evidence/semantics-03-ingame.md
- fields: 0:u16:param_a[unknown], 1:u16:param_b[unknown], 2:u16:param_c[unknown], 3:u16:threshold_a[inferred], 4:u16:timer_or_score[inferred]
- open: 五u16 timer/score

### recv tcp 156 `player_respawn_156` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220046-220048 reads=u8 u8 u8 u8 delegated=['sub_4ECDDB 0x004ECDDB L212441'] strings=[]
- fields: 0:u8:player_packed[inferred], 1:u8:tile_x[proved], 2:u8:tile_y[proved], 3:u8:param[unknown]
- open: 四u8; 40*x,40*y+39

### recv tcp 157 `player_remove_157` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220049-220051 reads=u8 delegated=['sub_4ECEF0 0x004ECEF0 L212493'] strings=[]
- fields: 0:u8:player_slot[proved]
- open: u8 slot*2500 stride

### recv tcp 158 `rebirth_to_ghost_158` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220052-220054 reads=u8 delegated=['sub_4F13F5 0x004F13F5 L215923'] strings=['RebirthToGhost']
- fields: 0:u8:player_slot[inferred]
- open: u8 player; RebirthToGhost字串

### recv tcp 159 `survival_player_state_159` (name inferred, semantic inferred)
- pairing: none proved
- component dispatch opcode=159; see evidence/semantics-03-ingame.md
- fields: 0:u8:player_slot[proved], 1:u8:state_byte[proved], 2:u32:value_u32[proved]
- open: u8,u8,u32

### recv tcp 160 `stageclear_resurrection_160` (name inferred, semantic inferred)
- pairing: none proved
- component dispatch opcode=160; see evidence/semantics-03-ingame.md
- fields: 0:u8:player_slot[proved], 1:u8:param[unknown], 2:u32:tick_or_value[inferred]
- open: u8,u8,u32; SomeoneResurecction

### recv tcp 161 `stageclear_rescue_161` (name inferred, semantic inferred)
- pairing: none proved
- component dispatch opcode=161; see evidence/semantics-03-ingame.md
- fields: 0:u8:player_a[inferred], 1:u8:player_b[inferred], 2:u16:x[inferred], 3:u16:y[inferred], 4:u32:tick_or_value[inferred]
- open: u8,u8,u16,u16,u32; SomeoneRescuedAnother

### recv tcp 164 `kart_fast_state_164` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220055-220057 reads=u8 u8 u8 delegated=['sub_4EE5E6 0x004EE5E6 L213606'] strings=['MP3/Kartfast']
- fields: 0:u8:param_a[unknown], 1:u8:player_slot[inferred], 2:u8:speed_param[inferred]
- open: 三u8; MP3/Kartfast

### recv tcp 165 `player_position_165` (name inferred, semantic inferred)
- pairing: UDP0/1/2
- 0x004F672F L220020 CGameStage seg=220058-220060 reads=u8 u16 u16 delegated=['sub_4EAC12 0x004EAC12 L210573'] strings=[]
- fields: 0:u8:player_slot[proved], 1:u16:x_pixel[inferred], 2:u16:y_pixel[inferred]
- open: u8 player,u16 x,u16 y

### recv tcp 166 `game_setup_166` (name inferred, semantic inferred)
- pairing: ->send129/130
- 0x004F672F L220020 CGameStage seg=220061-220063 reads=u8 u32 u16 u8 u16 u8 delegated=['sub_4F59E4 0x004F59E4 L219452', 'sub_4F574C 0x004F574C L219345'] strings=[]
- fields: 0:u8:mode_or_map_flag[unknown], 1:u32:session_value[proved], 2:u16:map_id[inferred], 3:u8_loop:player_flags_loop[inferred], 4:u16:param_u16[unknown], 5:u8:ready_flag[inferred]
- open: loop u8; map id u16?

### recv tcp 167 `bonus_result_167` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220064-220066 reads=u32 u8 u8 delegated=['sub_4EE4DF 0x004EE4DF L213555'] strings=['Mp3/Bonus']
- fields: 0:u32:bonus_value[inferred], 1:u8:count[proved], 2:u8_loop:player_bytes_loop[inferred]
- open: u32+count+u8*count; Mp3/Bonus

### recv tcp 168 `shield_timing_168` (name inferred, semantic inferred)
- pairing: send135?
- 0x004F672F L220020 CGameStage seg=220067-220069 reads=u32 u32 u32 u8 delegated=['sub_4F4461 0x004F4461 L218369'] strings=['Item/Shield']
- fields: 0:u32:timing_a[inferred], 1:u32:timing_b[proved], 2:u32:timing_c[proved], 3:u8:discarded[proved]
- open: 三u32+discard u8; Item/Shield

### recv tcp 169 `object_path_sync_169` (name inferred, semantic inferred)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220070-220072 reads=u8 u32 u8 u8 u8 u8 u8 delegated=['sub_4F65C3 0x004F65C3 L219930'] strings=[]
- fields: 0:u8:object_type[unknown], 1:u32:tick[inferred], 2:u8:count[proved], 3:record_loop:per_entry_4xu8[proved]
- open: u8,u32 tick,count,4*u8*count

### recv tcp 170 `bomb_spawn_170` (name inferred, semantic inferred)
- pairing: send109?
- 0x004F672F L220020 CGameStage seg=220073-220075 reads=u8 u8 u32 u32 u8 u8 delegated=['sub_4EAA9C 0x004EAA9C L210500'] strings=[]
- fields: 0:u8:player_slot[inferred], 1:u8:object_type[inferred], 2:u32:x_or_param_u32[unknown], 3:u32:y_or_param_u32[unknown], 4:u8:tile_x[inferred], 5:u8:tile_y[inferred]
- open: u8,u8,u32,u32,u8,u8

### recv tcp 171 `bomb_spawn_tile_171` (name inferred, semantic inferred)
- pairing: send109/118?
- 0x004F672F L220020 CGameStage seg=220076-220078 reads=u8 u8 u8 u8 u8 u8 delegated=['sub_4EC561 0x004EC561 L212020'] strings=[]
- fields: 0:u8:player_packed[inferred], 1:u8:object_type[inferred], 2:u8:tile_x[proved], 3:u8:tile_y[proved], 4:u8:param_a[unknown], 5:u8:param_b[unknown]
- open: 六u8 tile座標

### recv tcp 173 `game_time_state_173` (name inferred, semantic unknown)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220079-220081 reads=u32 u32 u8 u8 u8 u8 delegated=['sub_4EE764 0x004EE764 L213679'] strings=[]
- fields: 0:u32:timing_a[proved], 1:u32:timing_b[proved], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown]
- open: 兩u32+四u8

### recv tcp 174 `value_174` (name unknown, semantic unknown)
- pairing: none proved
- 0x004F672F L220020 CGameStage seg=220082-220084 reads=(extractor empty; see corrected fields) delegated=['sub_4EA592 0x004EA592 L210122'] strings=[]
- fields: 0:u16:value_u16[proved]
- open: u16寫this+16117 (extractor漏讀)

### recv tcp 175 `sync_object_create_175` (name inferred, semantic inferred)
- pairing: send119/136?
- 0x0057B430 L338292 via 0x004F672F L220216 seg=338317-338368 reads=u16 u8 u16 bytes[0x14u] delegated=[] strings=[]
- fields: 0:u16:sync_object_id[proved], 1:u8:object_type[inferred], 2:u16:subtype_or_class[inferred], 3:bytes[20]:state_blob_20[inferred]
- open: u16 id,u8 type,u16 subtype,bytes[20]

### recv tcp 176 `sync_object_state_176` (name inferred, semantic unknown)
- pairing: send137?
- 0x0057B430 L338292 via 0x004F672F L220216 seg=338320-338324 reads=u16 u8 delegated=[] strings=[]
- fields: 0:u16:sync_object_id[proved], 1:u8:state_byte[unknown]
- open: u16 id,u8

### recv tcp 177 `sync_object_value_177` (name inferred, semantic unknown)
- pairing: send137?
- 0x0057B430 L338292 via 0x004F672F L220216 seg=338322-338326 reads=u16 u32 delegated=[] strings=[]
- fields: 0:u16:sync_object_id[proved], 1:u32:value_u32[unknown]
- open: u16 id,u32

### recv tcp 178 `bula_event_178` (name inferred, semantic unknown)
- pairing: send140?
- component dispatch opcode=178; see evidence/semantics-03-ingame.md
- fields: 0:u8:param_a[unknown], 1:u8:param_b[unknown], 2:u8:param_c[unknown], 3:u8:player_or_param[unknown]
- open: 四u8

### recv tcp 179 `bula_event_179` (name inferred, semantic unknown)
- pairing: send140?
- component dispatch opcode=179; see evidence/semantics-03-ingame.md
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u8:unknown_6[unknown], 7:u8:unknown_7[unknown], 8:u8:unknown_8[unknown], 9:u8:unknown_9[unknown]
- open: 條件loop u8

### recv tcp 180 `bomb_spawn_180` (name inferred, semantic unknown)
- pairing: send109?
- 0x004F672F L220020 CGameStage seg=220085-220087 reads=u8 u8 u8 u8 delegated=['sub_4EAC86 0x004EAC86 L210601'] strings=[]
- fields: 0:u8:object_type[inferred], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred], 3:u8:param[unknown]
- open: 四u8

### recv tcp 181 `bomb_spawn_181` (name inferred, semantic inferred)
- pairing: send109/118?
- 0x004F672F L220020 CGameStage seg=220088-220090 reads=u8 u8 u8 u8 delegated=['sub_4EEC85 0x004EEC85 L213965'] strings=[]
- fields: 0:u8:player_slot[inferred], 1:u8:object_type[inferred], 2:u8:tile_x[inferred], 3:u8:tile_y[inferred]
- open: 四u8

### recv tcp 182 `ack_request_182` (name inferred, semantic inferred)
- pairing: ->send145(1)
- 0x004F672F L220020 CGameStage seg=220091-220093 reads=(extractor empty; see corrected fields) delegated=[] strings=[]
- fields: (empty payload)
- open: 空讀取proved

### recv tcp 183 `PTimebombServer` (name proved, semantic inferred)
- pairing: send146 PTimebombClient
- 0x004379BA L53821 PTimebombServer seg=53821-53833 reads=bytes[4u] bytes[4u] delegated=[] strings=[]
- 0x00509765 L237114 CTimebombComponent seg=237114-237127 reads=(extractor empty; see corrected fields) delegated=[] strings=[]
- fields: 0:u32:state_u32[proved], 1:u32?:value_u32_if_state_2_or_3[proved]
- open: u32 state; state2/3加u32

### recv tcp 184 `admin_control_room_184` (name inferred, semantic inferred)
- pairing: send104?
- 0x004F672F L220020 CGameStage seg=220094-220096 reads=u8 delegated=['sub_4F1D1B 0x004F1D1B L216405'] strings=['AdminControlRoom%d']
- fields: 0:u8:admin_room_no[proved]
- open: u8 room no; AdminControlRoom%d

### recv tcp 190 `bad_network_notice_190` (name inferred, semantic inferred)
- pairing: none
- 0x004F672F L220020 CGameStage seg=220097-220099 reads=(extractor empty; see corrected fields) delegated=[] strings=[]
- fields: (empty payload)
- open: 空讀取; BadNetwork字串

### recv tcp 191 `banned_by_hack_191` (name inferred, semantic inferred)
- pairing: none
- 0x004F672F L220020 CGameStage seg=220100-220102 reads=u8 delegated=['sub_4F0621 0x004F0621 L215220'] strings=['BannedByHack', 'BannedByHack2']
- fields: 0:u8:player_slot[inferred]
- open: u8; BannedByHack字串

### recv tcp 266 `stageclear_report_trigger_266` (name inferred, semantic inferred)
- pairing: ->send153
- component dispatch opcode=266; see evidence/semantics-03-ingame.md
- fields: (empty payload)
- open: 空讀取; delegate送153

### send tcp 95 `itembox_item_state_report` (name inferred, semantic inferred)
- pairing: recv115?/141/142 item events (unproved)
- 0x004B1A3A L160256 void __thiscall sub_4B1A3A(_DWORD *this, int a2, int a3, int writes=u8(v7)@L160258; u8(a3)@L160259; u8(a4)@L160260; u16(a5)@L160261
- 0x004D2716 L188749 void __thiscall sub_4D2716(_DWORD *this, int a2, int a3, int writes=u8(v7)@L188751; u8(a3)@L188752; u8(a4)@L188753; u16(a5)@L188754
- 0x004EC003 L211793 CGameStage writes=u8(v25)@L211795; u8(v16)@L211797; u8(v17)@L211799; u16(v18)@L211801
- 0x004EF58C L214520 CGameStage writes=u8(a3)@L214522; u8(v12)@L214524; u8(v13)@L214526; u16(v14)@L214528
- 0x004F18E1 L216244 void __thiscall sub_4F18E1(int this, unsigned int n7, int a3 writes=u8(n7)@L216246; u8(v16)@L216248; u8(v17)@L216250; u16(v18)@L216252
- 0x00557C57 L308247 CExchangeStage writes=u8(v4)@L308249; u8(v11)@L308251; u8(v12)@L308253; u16(v13)@L308255
- fields: 0:u8:player_slot[inferred], 1:u8:tile_or_item_x[inferred], 2:u8:tile_or_item_y[inferred], 3:u16:item_attr_id[inferred]
- open: 欄位2/3為tile或item座標未分; u16是否item_id

### send tcp 104 `admin_control_value` (name inferred, semantic unknown)
- pairing: recv104/184 admin (unproved)
- 0x004BE3C5 L171456 void __thiscall sub_4BE3C5(int this, int a2) { writes=u16(*(unsigned __int16 *)(this + 520))@L171458; u32(*(_DWORD *)(this + 524))@L171459; u8(a2)@L171460
- fields: 0:u16:value_u16[unknown], 1:u32:value_u32[unknown], 2:u8:flag[unknown]
- open: CAdminControlRoom鄰接; 邊界 opcode,可能屬房間管理

### send tcp 105 `kickoff_command` (name inferred, semantic inferred)
- pairing: recv153 player leave? (unproved)
- 0x00476AD6 L110886 void __thiscall sub_476AD6(int this) { writes=str_u16len(this + 6284)@L110888; u16(n1021)@L110889; u8(n7)@L110890; str_u16len(v16)@L110892
- fields: 0:str_u16len:command_text[inferred], 1:u16:target_id[inferred], 2:u8:param[unknown], 3:str_u16len:reason_text[inferred]
- open: '/kickoff'字串; 邊界

### send tcp 106 `unknown_empty_signal_106` (name unknown, semantic unknown)
- pairing: none proved
- 0x0049DC34 L141647 void sub_49DC34() { writes=
- fields: (empty payload)
- open: 呼叫端sub_49DC34無脈絡; 空payload proved

### send tcp 107 `queued_game_message_type107` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8AEF L208385 int __userpurge sub_4E8AEF@<eax>(int this@<ecx>, int j@<edi> writes=u8(n0xBa, j)@L208386; u32(*((_DWORD *)v6 - 1))@L208387; u8(*v6)@L208388; u8(v6[4])@L208389; u8(v6[24])@L208390; u8()@L208406; u8(v6[28])@L208407; u8(v6[32])@L208408; u8(v6[36])@L208409; u16(*((unsigned __int16 *)v6 + 20))@L208410; u8()@L208415
- fields: 0:u8:player_slot[inferred], 1:u32:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u8:unknown_6[unknown], 7:u8:unknown_7[unknown], 8:u8:unknown_8[unknown], 9:u16:unknown_9[unknown], 10:u8:unknown_10[unknown]
- open: CGameMsgCache flush; queue entry來源欄位語意

### send tcp 108 `queued_game_message_type108` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8DC1 L208542 int __thiscall sub_4E8DC1(int *this, int n0xBa) { writes=u8(n0xBa & 0xF | (unsigned __int8)(16 * *((_BYTE *)v3 + 4)))@L208543; u16(*((unsigned __int16 *)v3 + 4))@L208544; u8(*((unsigned __int8 *)v3 + 12))@L208545; u8(*((unsigned __int8 *)v3 + 16))@L208546; u8(*((unsigned __int8 *)v3 + 20))@L208547; u8(*((unsigned __int8 *)v3 + 24))@L208548; u16(*((unsigned __int16 *)v3 + 14))@L208549
- fields: 0:u8:player_packed[inferred], 1:u16:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u16:unknown_6[unknown]
- open: 同107

### send tcp 109 `bomb_tile_event` (name inferred, semantic inferred)
- pairing: recv140/171/181 bomb/water spawn (unproved)
- 0x00443339 L65615 CGOBomb writes=u16(v14)@L65618; u8(v15)@L65620; u8(v16)@L65622; u16(0)@L65623
- 0x0044846F L70008 int __thiscall sub_44846F(char *this) { writes=u16(v10)@L70012; u8(v12)@L70015; u8(v14)@L70018; u16(v8)@L70019
- 0x0044B172 L72065 int __thiscall sub_44B172(void *this) { writes=u16(v14)@L72068; u8(v6)@L72069; u8(v4)@L72070; u16(v13)@L72071
- 0x004EE238 L213465 void __thiscall sub_4EE238(_DWORD *this, int a2, int a3, int writes=u16(v10)@L213468; u8(n0xC)@L213469; u8(n0xE)@L213470; u16(300)@L213471
- 0x004F0C84 L215796 int *__thiscall sub_4F0C84(_DWORD *this, int *p_n0xE_1) { writes=u16(v16)@L215799; u8(v17)@L215801; u8(v18)@L215803; u16(0)@L215804
- fields: 0:u16:object_or_tile_id[inferred], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred], 3:u16:param_0_or_300[inferred]
- open: u16 tile/object id?; 末u16 0/300/variable

### send tcp 110 `queued_game_message_type110` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8D41 L208517 int __thiscall sub_4E8D41(int *this, int n0xBa) { writes=u8(*((unsigned __int8 *)v3 + 4))@L208518; u8(*((unsigned __int8 *)v3 + 8))@L208519; u8(*((unsigned __int8 *)v3 + 12))@L208520; u8(*((unsigned __int8 *)v3 + 16))@L208521; u8(*((unsigned __int8 *)v3 + 20))@L208522; u8(n0xBa)@L208523
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown]
- open: 欄位逐一語意未證明

### send tcp 111 `queued_game_message_type111` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8BEA L208442 int __thiscall sub_4E8BEA(int *this, int n0xBa) { writes=u8(n0xBa)@L208443; u8(*((unsigned __int8 *)v4 - 8))@L208444; u8(*((unsigned __int8 *)v4 - 4))@L208445
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown]
- open: 欄位逐一語意未證明

### send tcp 112 `queued_game_message_type112` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8C5B L208467 int __thiscall sub_4E8C5B(int *this, int n0xBa) { writes=u8(n0xBa)@L208468; u8(*((unsigned __int8 *)v4 - 8))@L208469; u8(*((unsigned __int8 *)v4 - 4))@L208470
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown]
- open: 111/112僅queue來源不同

### send tcp 113 `bomber_state_sync` (name inferred, semantic inferred)
- pairing: recv144 bomber_state_sync (variant共用)
- 0x00449AAA L71010 BOOL __thiscall sub_449AAA(void *this, int a2) { writes=u8(n7 & 0xFFFFFF0F | 0xE0)@L71012; u16(v5)@L71014; u16(v6)@L71016; u8(v7)@L71018; u8(1)@L71019
- 0x00449DEF L71163 void __thiscall sub_449DEF(void *this, int a2) { writes=u8(v3 & 0xFFFFFF0F | 0x70)@L71166; u16(v4)@L71168; u16(v5)@L71170
- 0x0044B432 L72172 int __thiscall sub_44B432(_DWORD *this, int a2, int n3_2) { writes=u8(v12 & 0xFFFFFF0F | 0x90)@L72175; u16(v13)@L72177; u16(v14)@L72179; u8(n0xC)@L72180; u8(n0xE)@L72181; u8(n3_3)@L72184
- 0x0044E498 L74605 CGOBomber writes=u8(v14 & 0xFFFFFF0F)@L74608; u16(v15)@L74610; u16(v16)@L74612; u8(v29)@L74613; u8(a2)@L74614; u8(i)@L74615; u32(v17)@L74619
- 0x0044E8A1 L74772 void __thiscall sub_44E8A1(_DWORD *this, int a2) { writes=u8(v13 & 0xFFFFFF0F | 0xC0)@L74775; u16(v14)@L74777; u16(v15)@L74779; u8(n7)@L74780; u32(v17)@L74783
- 0x0044EB32 L74889 void __thiscall sub_44EB32(void *this, int a2, int a3) { writes=u8(v10 | 0xF0)@L74891; u16(v11)@L74893; u16(v12)@L74895; u8(n7)@L74896; u8(a2)@L74897; u8(v9)@L74898; u32(v14)@L74903; u8(v20)@L74912; str_u16len((int)v22)@L74915; u8(255)@L74921
- +11 more sites in analysis/c2s_packets.json opcode=113
- fields: 0:u8:player_low_variant_high[proved], 1:u16:x_pixel[proved], 2:u16:y_pixel[proved], 3:variant_payload:variant_payload[inferred]
- open: variant 0..15逐一語意; u32 tick vs id

### send tcp 114 `stageclear_object_list_report` (name inferred, semantic inferred)
- pairing: recv150 stageclear trigger
- 0x0050EA21 L242522 void __thiscall sub_50EA21(unsigned __int16 *this, int n43)  writes=u16(*(this + 186))@L242526; u16(*(this + 188))@L242527; u16(((char *)v7 - v6) >> 3)@L242531; u8(*v3)@L242539; u8(v4)@L242540
- fields: 0:u16:param_a[unknown], 1:u16:param_b[unknown], 2:u16:count[proved], 3:record_loop:tile_pairs_loop[inferred]
- open: count後(u8,u8)*count; 前兩u16

### send tcp 115 `npc_monster_event` (name inferred, semantic inferred)
- pairing: recv115 npc state
- 0x005193BA L252773 CGONpcAttackMon writes=u16(v3)@L252776; u16(a2)@L252777
- 0x0051A5D8 L253906 CGONpcBasicMon writes=u16(v3)@L253909; u16(a2)@L253910
- 0x0051B4A0 L254799 void __thiscall sub_51B4A0(void *this, int n32) { writes=u16(v3)@L254802; u16(n32)@L254803
- 0x0051C412 L255797 void __thiscall sub_51C412(int *this, int n32) { writes=u16(v3)@L255800; u16(n32)@L255801
- fields: 0:u16:npc_id[inferred], 1:u16:param[unknown]
- open: 兩u16: npc id + param?

### send tcp 116 `npc_attack_mon_event` (name inferred, semantic unknown)
- pairing: none proved
- 0x00518C4F L252165 CGONpcAttackMon writes=u8(v3)@L252168; u16(a2)@L252169
- fields: 0:u8:npc_param[unknown], 1:u16:npc_id[inferred]
- open: u8+u16

### send tcp 117 `npc_script_map_action` (name inferred, semantic inferred)
- pairing: recv175 sync-object create? (unproved)
- 0x0045B999 L86670 CGONpcObject writes=u16(v5)@L86673; u16(0)@L86674; str_u16len((int)v7)@L86675
- 0x0051B933 L255102 void __cdecl sub_51B933(int a1) { writes=u16(a1)@L255104; u16(v1)@L255106
- 0x0051BBDA L255251 CGONpcIceMon writes=u16(v3)@L255254; u16(v4)@L255256
- 0x0051C5C4 L255903 void __thiscall sub_51C5C4(int *this) { writes=u16(v2)@L255906; u16(v3)@L255908
- 0x0051C657 L255933 void __thiscall sub_51C657(int *this) { writes=u16(v2)@L255936; u16(v3)@L255938
- 0x0051D5C5 L256945 void __thiscall sub_51D5C5(int this, _DWORD *a2) { writes=u16(v15)@L256948; u16(2)@L256949; u32(dword_970B50)@L256950; u16(*(unsigned __int16 *)(this + 12))@L256951; u16(*(unsigned __int16 *)(this + 56))@L256954; u16(*(unsigned __int16 *)(this + 72))@L256955
- +5 more sites in analysis/c2s_packets.json opcode=117
- fields: 0:u16:npc_or_map_object_id[inferred], 1:u16:subtype[proved], 2:subtype_payload:subtype_payload[inferred]
- open: subtype u16:0=say(str),1,2,8,9,10

### send tcp 118 `tile_action_request` (name inferred, semantic inferred)
- pairing: recv140/141/142 (ack148 subtype2/3/4)
- 0x004EA34D L210037 void __thiscall sub_4EA34D(int *this, int a2, int a3, int a4 writes=u8(a2)@L210039; u8(1)@L210040; u8(a3)@L210041; u8(n2)@L210042; u8(a5)@L210043; u8(a4)@L210044
- 0x004EA3CD L210059 void __thiscall sub_4EA3CD(int *this, int a2, int a3, int a4 writes=u8(a2)@L210061; u8(4)@L210062; u8(a5)@L210063; u8(a4)@L210064; u8(a3)@L210065
- 0x004EA457 L210080 void __thiscall sub_4EA457(int *this, int a2, int a3, int a4 writes=u8(a2)@L210082; u8(2)@L210083; u8(a5)@L210084; u8(a4)@L210085; u8(a3)@L210086
- 0x004EA4E1 L210102 void __thiscall sub_4EA4E1(int *this, int a2, int n0xE, int  writes=u8(a2)@L210104; u8(3)@L210105; u8(n32_1 | 0x20)@L210109; u8(a6)@L210110; u8(a7)@L210111; u8(n3)@L210112; u16(n2000)@L210113; u8(n0xC)@L210114; u8(n0xE)@L210115
- fields: 0:u8:player_slot[inferred], 1:u8:subtype_1_to_4[proved], 2:u8:tile_x_or_y[inferred], 3:u8:tile_y_or_x[inferred], 4:u8:param[unknown]
- open: subtype1..4; 座標順序

### send tcp 119 `script_object_member_report` (name inferred, semantic inferred)
- pairing: recv175/176/177 sync object
- 0x00522107 L261485 int __thiscall sub_522107(int *this) { writes=u16(3)@L261486; u16(n2)@L261487; u32(v5)@L261490; u16(v6 / 40)@L261492; u16(v7 / 40)@L261494
- 0x00522252 L261573 int __thiscall sub_522252(int *this) { writes=u16(4)@L261574; u32(v4)@L261577; u16(v5 / 40)@L261579; u16(v6 / 40)@L261581
- 0x005222B5 L261594 int __thiscall sub_5222B5(int *this, int n0x28, int a3) { writes=u16(1)@L261595; u32(v6)@L261598; u16(n0x28)@L261599; u16(a3)@L261600
- 0x0052230E L261612 int __thiscall sub_52230E(int *this) { writes=u16(2)@L261613; u16(v4)@L261616
- 0x005223AF L261662 int __thiscall sub_5223AF(int *this, int a2) { writes=u16(0)@L261663; u16(1)@L261664; u32(v5)@L261667; u32(a2)@L261668; u16(v6 / 40)@L261670; u16(v7 / 40)@L261672
- fields: 0:u16:subtype_0_to_4[proved], 1:u32:object_id_or_param[inferred], 2:u16:tick_or_param[inferred], 3:u16:tile_x[inferred]
- open: subtype0..4; x/40,y/40 tile座標

### send tcp 120 `queued_game_message_type120` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8CCC L208491 DWORD __thiscall sub_4E8CCC(int *this, int n0xBa) { writes=u8(0)@L208492; u16(*((unsigned __int16 *)v3 + 2))@L208493; u16(*((unsigned __int16 *)v3 + 4))@L208494; u8(*((unsigned __int8 *)v3 + 12))@L208495; u16(*((unsigned __int16 *)v3 + 8))@L208496
- fields: 0:u8:unknown_0[unknown], 1:u16:unknown_1[unknown], 2:u16:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u16:unknown_4[unknown]
- open: 首u8恆0

### send tcp 121 `bomb_owner_tile_event` (name inferred, semantic unknown)
- pairing: recv146?
- 0x0044B89A L72350 int __thiscall sub_44B89A(_DWORD *this, char *n4, int a3, in writes=u8(a5)@L72352; u8(n0xC_1)@L72353; u8(n0xE_1)@L72354
- fields: 0:u8:player_or_type[unknown], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred]
- open: 三u8: player?,tile_x,tile_y?

### send tcp 122 `player_text_report` (name inferred, semantic unknown)
- pairing: recv21/23 chat?
- 0x0044E413 L74481 int __thiscall sub_44E413(void *this, char *a2) { writes=u8(v3)@L74484; str_u16len((int)v6)@L74487
- fields: 0:u8:player_slot[proved], 1:str_u16len:text[proved]
- open: player slot+string

### send tcp 123 `tile_event_123` (name inferred, semantic unknown)
- pairing: none proved
- 0x0044B65D L72230 int __thiscall sub_44B65D(void *this) { writes=u8(n0xC[0])@L72232; u8(p_n0xE)@L72233; u8(n3)@L72235
- fields: 0:u8:player_or_type[unknown], 1:u8:tile_x[inferred], 2:u8:tile_y[inferred]
- open: 三u8

### send tcp 125 `peer_slot_event_125` (name inferred, semantic unknown)
- pairing: recv125 peer mark
- 0x004EE3C0 L213514 void __thiscall sub_4EE3C0(_DWORD *this, int a2, int a3, int writes=u8(a2)@L213516; u8(a3)@L213517; u8(n0xB)@L213518; u8(a4)@L213519
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown]
- open: 四u8

### send tcp 126 `player_signal_126` (name unknown, semantic unknown)
- pairing: none proved
- 0x004F3D22 L218240 void __thiscall sub_4F3D22(_DWORD *this, int n7) { writes=u8(n7_6)@L218242
- fields: 0:u8:unknown_0[unknown]
- open: 單u8

### send tcp 127 `signal_127` (name unknown, semantic unknown)
- pairing: recv136?
- 0x004EA2F2 L210010 void __stdcall sub_4EA2F2(int a1) { writes=u8(a1)@L210012
- fields: 0:u8:unknown_0[unknown]
- open: 單u8; sub_4EA2F2

### send tcp 128 `water_trap_escape_report` (name inferred, semantic unknown)
- pairing: recv144 variant?
- 0x0044F803 L75484 int __thiscall sub_44F803(int *this, int n3, int p_p_n0xE, i writes=u8(v25)@L75487; u8(*((unsigned __int8 *)this + 50680))@L75488; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75489
- 0x0044FED9 L75808 int __thiscall sub_44FED9(int *this, int n3, int p_n0xE) { writes=u8(v30)@L75811; u8(*((unsigned __int8 *)this + 50680))@L75812; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75813
- 0x0044FED9 L75821 int __thiscall sub_44FED9(int *this, int n3, int p_n0xE) { writes=u8(v26)@L75824; u8(*((unsigned __int8 *)this + 50680))@L75825; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75826
- fields: 0:u8:player_or_type[unknown], 1:u8:tile_x[proved], 2:u8:tile_y_plus_1[proved]
- open: this+50680/50684欄位

### send tcp 129 `game_start_ack_129` (name inferred, semantic inferred)
- pairing: recv166 game setup -> send129/130
- 0x004F588D L219443 void __thiscall sub_4F588D(int this, __int16 j, int a3) { writes=u8(1)@L219445
- fields: 0:u8:ready_flag_1[proved]
- open: u8恆1

### send tcp 130 `game_start_ack_130` (name inferred, semantic inferred)
- pairing: recv166 -> send130
- 0x004F574C L219390 void __thiscall sub_4F574C(_DWORD *this, __int16 j, int a3,  writes=u8(1)@L219392
- fields: 0:u8:ready_flag_1[proved]
- open: u8恆1

### send tcp 131 `event2004_player_state` (name inferred, semantic unknown)
- pairing: recv131 event2004 string
- 0x004F1525 L216045 void __thiscall sub_4F1525(int *this) { writes=u8(i_1)@L216047; u8((unsigned __int8)v8[0][4 * i])@L216050; u8(*(unsigned __int8 *)(v9[0] + 8 * i + 4))@L216051; u8(*(unsigned __int8 *)(v9[0] + 8 * i))@L216052
- 0x004F17A1 L216159 void __thiscall sub_4F17A1(int *this, int i) { writes=u8(j_1)@L216161; u8((unsigned __int8)v9[0][4 * j])@L216164; u8(*(unsigned __int8 *)(v10[0] + 8 * j + 4))@L216165; u8(*(unsigned __int8 *)(v10[0] + 8 * j))@L216166
- fields: 0:u8:player_slot[inferred], 1:u8:param_a[unknown], 2:u8:param_b[unknown], 3:u8:param_c[unknown]
- open: loop per player三u8

### send tcp 132 `event_player_position` (name inferred, semantic unknown)
- pairing: none proved
- 0x004F165D L216096 void __thiscall sub_4F165D(int *this, int a2, int i, int a4, writes=u8(j_1)@L216098; u16(a5)@L216099; u16(a4)@L216100; u8(a2)@L216101; u16(a9)@L216102; u8(*(unsigned __int8 *)(v14[0] + 8 * j + 4))@L216105; u8(*(unsigned __int8 *)(v14[0] + 8 * j))@L216106
- fields: 0:u8:player_slot[inferred], 1:u16:x[inferred], 2:u16:y[inferred], 3:u8:param[unknown], 4:u16:param_u16[unknown], 5:u8:unknown_5[unknown], 6:u8:unknown_6[unknown]
- open: u16,u16座標?

### send tcp 133 `lucci_tile_pickup` (name inferred, semantic inferred)
- pairing: recv141 item pickup?
- 0x0050CC40 L240608 CGOTileStaticLucci writes=u8(v14)@L240610; u32(v7)@L240612; u32(v8)@L240614; u8(*(unsigned __int8 *)(v13[0] + 8 * i + 4))@L240617; u8(*(unsigned __int8 *)(v13[0] + 8 * i))@L240618
- fields: 0:u8:player_or_type[unknown], 1:u32:amount_or_id_a[unknown], 2:u32:amount_or_id_b[unknown], 3:u8:tile_x[inferred], 4:u8:tile_y[inferred]
- open: CGOTileStaticLucci; 兩u32

### send tcp 134 `queued_game_message_type134` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8E54 L208568 int __thiscall sub_4E8E54(int *this, int n0xBa) { writes=u8(n0xBa & 0xF | (unsigned __int8)(16 * *((_BYTE *)v3 + 4)))@L208569; u8(*((unsigned __int8 *)v3 + 8))@L208570; u8(*((unsigned __int8 *)v3 + 12))@L208571; u8(*((unsigned __int8 *)v3 + 16))@L208572; u8(*((unsigned __int8 *)v3 + 20))@L208573; u8(*((unsigned __int8 *)v3 + 24))@L208574; u16(*((unsigned __int16 *)v3 + 14))@L208575
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u16:unknown_6[unknown]
- open: 首u8 player|type<<4

### send tcp 135 `timing_stat_report` (name inferred, semantic inferred)
- pairing: recv135 timing sync
- 0x004EA8FA L210447 void sub_4EA8FA() { writes=u32((unsigned __int64)(*((double *)j + 1012) * 10000.0))@L210449; u32((unsigned __int64)(*((double *)j + 1013) * 10000.0))@L210450; u32((unsigned __int64)(*((double *)j + 1014) * 10000.0))@L210451; u32((unsigned __int64)(*((double *)j + 1015) * 10000.0))@L210452; u32((unsigned __int64)(*((double *)j + 1016) * 10000.0))@L210453
- fields: 0:u32:scaled_double_0[proved], 1:u32:scaled_double_1[proved], 2:u32:scaled_double_2[proved], 3:u32:scaled_double_3[proved], 4:u32:scaled_double_4[proved]
- open: 5個double*10000轉u32; 非float wire

### send tcp 136 `sync_object_blob_136` (name inferred, semantic unknown)
- pairing: recv136/175?
- 0x00578D03 L335319 void __stdcall sub_578D03(int a1, int a2) { writes=u16(a1)@L335321; bytes_raw(a2, 20)@L335322
- fields: 0:u16:sync_object_id[proved], 1:bytes_raw:state_blob_20[inferred]
- open: u16 id+bytes[20]

### send tcp 137 `sync_object_destroy` (name inferred, semantic inferred)
- pairing: recv176/177 object remove/update?
- 0x00579EE3 L336958 void __thiscall sub_579EE3(_DWORD *this, int a2, int a3) { writes=u16(a2)@L336960; u32(a3)@L336961
- fields: 0:u16:obj_id[proved], 1:u32:param[proved]
- open: objId u16,param u32; 字串proved

### send tcp 138 `queued_tile_message_138` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E9C99 L209433 void __thiscall sub_4E9C99(_DWORD *this, int n8) { writes=u8(n8)@L209436; u8(v3)@L209437; u8((unsigned __int8)(*v2)[v4 + 4])@L209440; u8((unsigned __int8)(*v2)[v4 + 8])@L209441
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown]
- open: 欄位逐一語意未證明

### send tcp 139 `queued_tile_message_139` (name inferred, semantic unknown)
- pairing: none proved
- 0x004FAF56 L224793 void __thiscall sub_4FAF56(_DWORD *this, int a2, int a3, int writes=u8(a6)@L224795; u8(v20)@L224797; u8((unsigned __int8)v24[8 * v7 + 4])@L224802; u8((unsigned __int8)v24[8 * v7++])@L224803; u8((v27[0] - (int)j_1) >> 4)@L224810; u8((unsigned __int8)j[8])@L224813; u8((unsigned __int8)*j)@L224814; u8((unsigned __int8)j[4])@L224815
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown], 4:u8:unknown_4[unknown], 5:u8:unknown_5[unknown], 6:u8:unknown_6[unknown], 7:u8:unknown_7[unknown]
- open: loop欄位

### send tcp 140 `bula_signal_140` (name inferred, semantic unknown)
- pairing: recv178/179 bula
- 0x004FB764 L225131 int __thiscall sub_4FB764(_DWORD *this) { writes=u8(0)@L225133
- fields: 0:u8:flag_0[proved]
- open: u8恆0; CBulaComponent鄰接

### send tcp 141 `signal_141` (name unknown, semantic unknown)
- pairing: none proved
- 0x0058585E L348526 void __stdcall sub_58585E(int a1, int a2, int a3) { writes=u8(a1)@L348528; u8(a2)@L348529; u8(a3)@L348530
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown]
- open: 三u8 stdcall

### send tcp 142 `queued_game_message_type142` (name inferred, semantic unknown)
- pairing: none proved
- 0x004E8A8A L208354 int __thiscall sub_4E8A8A(int *this, int n0xBa) { writes=u8(n0xBa)@L208355; u8(*((unsigned __int8 *)v3 + 4))@L208356; u8(*((unsigned __int8 *)v3 + 8))@L208357; u8(*((unsigned __int8 *)v3 + 12))@L208358
- fields: 0:u8:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown], 3:u8:unknown_3[unknown]
- open: 欄位逐一語意未證明

### send tcp 143 `item_name_event_143` (name inferred, semantic unknown)
- pairing: recv141?
- 0x00587967 L350529 void __stdcall sub_587967(int n0xF9, int a2) { writes=str_u16len((int)v3)@L350531; u8(n0xF9)@L350532; u8(a2)@L350533
- fields: 0:str_u16len:unknown_0[unknown], 1:u8:unknown_1[unknown], 2:u8:unknown_2[unknown]
- open: string由item id查表sub_449BE1

### send tcp 144 `player_signal_144` (name unknown, semantic unknown)
- pairing: recv144 (同號不同義,勿合併)
- 0x00506A9B L235111 int __thiscall sub_506A9B(_DWORD *this, unsigned int n7) { writes=u8(n7)@L235113
- 0x0050E5BE L242291 int __thiscall sub_50E5BE(_DWORD *this, unsigned int n7) { writes=u8(n7)@L242293
- fields: 0:u8:unknown_0[unknown]
- open: 單u8,兩呼叫端

### send tcp 145 `ack_145` (name inferred, semantic inferred)
- pairing: recv182 -> send145(1)
- 0x004EA141 L209896 void __stdcall sub_4EA141(int n8) { writes=u8(1)@L209898
- fields: 0:u8:ack_flag_1[proved]
- open: u8恆1

### send tcp 146 `PTimebombClient` (name proved, semantic inferred)
- pairing: recv183 PTimebombServer
- 0x0050977F L237135 void __stdcall sub_50977F(int a1) { writes=u8(3)@L237137; u8(a1)@L237138
- 0x00509822 L237176 void __stdcall sub_509822(int a1) { writes=u8(6)@L237178; str_u16len(a1)@L237179
- 0x0050AA67 L238325 void __thiscall sub_50AA67(int this) { writes=u8(4)@L238327
- 0x0050B6D7 L239076 int __thiscall sub_50B6D7(unsigned int *this) { writes=u8(5)@L239078; u32(*(this + 5))@L239079
- 0x0050B7D0 L239150 void __thiscall sub_50B7D0(unsigned int *this, unsigned int  writes=u8(4)@L239152
- 0x0050BA30 L239306 CTimebombDetermining writes=u8(2)@L239308
- +1 more sites in analysis/c2s_packets.json opcode=146
- fields: 0:u8:subtype_1_to_6[proved], 1:subtype_payload:subtype_payload[inferred]
- open: subtype1..6逐一語意

### send tcp 147 `udp_peer_timeout_report` (name inferred, semantic inferred)
- pairing: recv149?/125 peer state
- 0x0057BEF6 L339027 CUDPPeerMan writes=u8(n0xB)@L339029; u32(Time - *(_DWORD *)(this + 1904))@L339031; u8(*(unsigned __int8 *)(this + 1896))@L339032
- fields: 0:u8:peer_slot[proved], 1:u32:elapsed_ms[proved], 2:u8:own_slot[proved]
- open: slot u8, elapsed u32, own slot u8

### send tcp 148 `event_ack_148` (name inferred, semantic inferred)
- pairing: recv138/140/141/142 -> send148(subtype1..4)
- 0x004EAB99 L210557 void __stdcall sub_4EAB99(int a1, int a2) { writes=u8(a1)@L210559; u32(v2)@L210564; u8(a2)@L210565
- fields: 0:u8:player_slot[inferred], 1:u32:tick[inferred], 2:u8:ack_subtype[proved]
- open: u8 player,u32 tick?,u8 subtype

### send tcp 149 `udp_peer_register_report` (name inferred, semantic inferred)
- pairing: recv125 peer mark
- 0x0057BEF6 L339037 CUDPPeerMan writes=u8(n0xB)@L339039
- fields: 0:u8:peer_slot[proved]
- open: slot u8

### send tcp 150 `stageclear_signal_150` (name inferred, semantic unknown)
- pairing: recv150
- 0x004D18B3 L187801 void sub_4D18B3() { writes=
- fields: (empty payload)
- open: 空payload; Prepare鄰接邊界

### send tcp 153 `stageclear_player_report` (name inferred, semantic unknown)
- pairing: recv153/266
- 0x0050E705 L242374 void __stdcall sub_50E705(int n43) { writes=u8(v8)@L242376; u8(v4)@L242377; u8(v9)@L242379
- fields: 0:u8:param_a[unknown], 1:u8:param_b[unknown], 2:u8:param_c[unknown]
- open: 三u8

### recv udp 0 `udp_bomber_position_packed` (name inferred, semantic inferred)
- pairing: send udp0
- 0x004ECF93 L212578-212620 CGameStage UDP len=8
- fields: 0:u8:xor_tag[proved], 1:bytes[4]:packed_player_state_x_y[proved], 2:u8:seq_u8[proved]
- open: seq窗:舊seq差<10丟棄

### recv udp 1 `udp_bomber_position_extended` (name inferred, semantic inferred)
- pairing: send udp1
- 0x004ECF93 L212674-212703 len=13
- fields: 0:u8:own_tag[proved], 1:u8:player_slot[proved], 2:u8:peer_tag[proved], 3:u8:state[inferred], 4:u16:x_pixel[proved], 5:u16:y_pixel[proved], 6:u8:param_a[unknown], 7:u8:param_b[unknown], 8:u8:param_c[unknown]
- open: 無seq檢查

### recv udp 2 `udp_object_position` (name inferred, semantic inferred)
- pairing: send udp2
- 0x004ECF93 L212640-212660 len=9
- fields: 0:u8:own_tag[proved], 1:u8:player_high_param_low[proved], 2:u8:state[inferred], 3:u16:x_pixel[proved], 4:u16:y_pixel[proved]
- open: login stage同號=server discovery,不同義

### recv udp 3 `udp_bomber_position_extended_state` (name inferred, semantic inferred)
- pairing: send udp3
- 0x004ECF93 L212633-212639 len=26
- fields: 0:u8:xor_tag[proved], 1:bytes[4]:packed_player_state_x_y[proved], 2:bytes[16]:state_blob_16[inferred], 3:u8:param_a[unknown], 4:u8:param_b[unknown], 5:u8:seq_u8[proved]
- open: sub_448D9A消費blob

### recv udp 4 `udp_sync_object_state` (name inferred, semantic inferred)
- pairing: send udp4
- 0x004ECF93 L212629-212632 ->0x0057A288 L337207 ->0x00579EA0 L336921
- fields: 0:u8:own_tag[proved], 1:u16:sync_object_id[proved], 2:u8:direction_or_state[inferred], 3:u16:x_pixel[proved], 4:u16:y_pixel[proved]
- open: cursor reset重讀opcode

### recv udp 5 `udp_base_signal_5` (name inferred, semantic unknown)
- pairing: none (no send5)
- 0x004B9743 L167199-167203 CStage UDP
- fields: (empty payload)
- open: feature gate sub_5CEA88(32); sub_55F658

### send udp 0 `udp_bomber_position_packed` (name inferred, semantic inferred)
- pairing: recv udp0
- 0x004E9554 L209039-209093 sub_4E9554
- fields: 0:u8:xor_tag[proved], 1:bytes[4]:packed_player_state_x_y[proved], 2:u8:seq_u8[proved]
- open: byte_96EDC4全域seq; tag=own_byte^peer_byte

### send udp 1 `udp_bomber_position_extended` (name inferred, semantic inferred)
- pairing: recv udp1
- 0x004E9554 L209062-209093
- fields: 0:u8:own_tag[proved], 1:u8:player_slot[proved], 2:u8:peer_tag[proved], 3:u8:state[inferred], 4:u16:x_pixel[proved], 5:u16:y_pixel[proved], 6:u8:param_a[unknown], 7:u8:param_b[unknown], 8:u8:param_c[unknown]
- open: 末三u8語意

### send udp 2 `udp_object_position` (name inferred, semantic inferred)
- pairing: recv udp2 (game)
- 0x004E8FDD L208693-208700 sub_4E8FDD
- fields: 0:u8:own_tag[proved], 1:u8:player_high_param_low[proved], 2:u8:state[inferred], 3:u16:x_pixel[proved], 4:u16:y_pixel[proved]
- open: 物件種類:24-byte entry stride

### send udp 3 `udp_bomber_position_extended_state` (name inferred, semantic inferred)
- pairing: recv udp3
- 0x004E9554 L209051-209093
- fields: 0:u8:xor_tag[proved], 1:bytes[4]:packed_player_state_x_y[proved], 2:bytes[16]:state_blob_16[inferred], 3:u8:param_a[unknown], 4:u8:param_b[unknown], 5:u8:seq_u8[proved]
- open: bytes[16]=兩double? entry+48..63

### send udp 4 `udp_sync_object_state` (name inferred, semantic inferred)
- pairing: recv udp4
- 0x0057928D L336087-336092 sub_57928D; 0x00579AA2 L336725-336730
- fields: 0:u8:own_tag[proved], 1:u16:sync_object_id[proved], 2:u8:direction_or_state[inferred], 3:u16:x_pixel[proved], 4:u16:y_pixel[proved]
- open: vtable+136可被子類覆寫擴充欄位

## 未來升級信心需要什麼（非目前前置條件）

- 封包擷取：113→144 server 轉換、UDP2 index 分佈、Timebomb state 值、recv148 值域、peer relay 行為。
- Asset/item/map 表：item_attr_id、map_id、NPC/object class、tile type 值域。
- Runtime instrumentation：UDP4 子類覆寫枚舉、方向 enum、tick epoch。DLL 僅在證明跨邊界時需要。
## 第三階段證據（子任務 D caller/handler join）

### recv 104 `admin_slot_value_104` (inferred)
- Phase3 caller/handler join: 0x004EAA5E L210489; u8 slot + bytes[3], only byte0 used by sub_5A645F L210497
- open: bytes[3] 後兩 bytes 用途 unknown（client 忽略）；server-only 細節未證
- fields: u8:slot_index[inferred], bytes[3]:value_bytes_3[unknown]

### recv 137 `object_reposition_destroy_batch` (inferred)
- Phase3 caller/handler join: 0x004EC8CB L212187; u8 count loop L212216-212270, mode0 reads u32 and destroys via sub_4E6AB4, mode1 repositions
- open: mode 值域與 conditional u32 名稱 unknown
- fields: u8:record_count[inferred], record_loop:object_mode_records_u16_id_u8_mode[inferred], u32?:conditional_destroy_value_mode0[unknown]

### recv 139 `bomb_object_tile_event` (inferred)
- Phase3 caller/handler join: 0x004EC6AE L212077; player low nibble, high nibble type/direction, u16 object, tile row/col; sub_442542/sub_4425CF
- open: high nibble enum 逐值名稱 unknown
- fields: u8:player_low_type_direction_high[inferred], u16:object_id[inferred], u8:tile_row[inferred], u8:tile_col[inferred]

### recv 145 `thrown_dart_spawn` (inferred)
- Phase3 caller/handler join: 0x004EA9CC L210459; gate u8==0, CGODart spawn, x u16, y u16-20, state u8, param u16; Item/ThrownDart L55957
- open: state/param enum unknown
- fields: u8:gate_must_zero[inferred], u16:x_pixel[inferred], u16:y_pixel_minus_20[inferred], u8:dart_state[inferred], u16:dart_param[inferred]

### recv 146 `tile_bomb_trigger` (inferred)
- Phase3 caller/handler join: 0x004EEB75 L213905; packed player|0x40|sign, tile row/col, bomb trigger sub_45E46C; CPractice dual handler bounds row<=12 col<=14 L234533/L234564
- open: sign bit 與 player packing 細節 inferred
- fields: u8:player_packed_trigger[inferred], u8:tile_row[inferred], u8:tile_col[inferred]

### recv 149 `component_script_envelope` (inferred)
- Phase3 caller/handler join: 0x004EB0BB L210867; u16 component_type, vtable+104 type match, vtable+100(packet); type4 Rabbit sub_523BE5 L263247, type14 StageClear sub_50E3F0 L242135
- open: 各 component variant payload 欄位語意多 unknown；type5-9 無 component
- fields: u16:component_type[inferred], variant_payload:component_variant_payload[inferred]

### recv 154 `tile_state_mark` (inferred)
- Phase3 caller/handler join: 0x004ECD11 L212399; tile row/col + packed player<<4|(state+35)
- open: state enum unknown
- fields: u8:tile_row[inferred], u8:tile_col[inferred], u8:player_state_packed[inferred]

### recv 173 `rle_state_blob_173` (inferred)
- Phase3 caller/handler join: 0x004EE764 L213679; u32,u32,u8 flag,u8 count,count*(u8 value,u8 repeat) RLE into buf[100]
- open: 兩 u32、flag 與 RLE 解出狀態名稱 unknown
- fields: u32:timing_or_value_a[inferred], u32:timing_or_value_b[inferred], u8:flag[unknown], u8:rle_pair_count[inferred], rle_loop:value_repeat_pairs[inferred]

### recv 174 `bonus_enemy_value` (inferred)
- Phase3 caller/handler join: 0x004EA592 L210122; u16 written to CAlphabetHolder this+16117; init string Bonus/Enemy L219881
- open: 數值單位/顯示方式 unknown
- fields: u16:bonus_enemy_value[inferred]

### recv 176 `sync_object_visibility` (inferred)
- Phase3 caller/handler join: 0x0057A702 L337520; u16 sync object id + u8 compared with per-player values via sub_446354 to decide visibility/active
- open: u8 比較值名稱 unknown
- fields: u16:sync_object_id[proved], u8:visibility_compare_value[inferred]

### recv 177 `sync_object_reclassify` (inferred)
- Phase3 caller/handler join: 0x0057A653 L337477; u16 id + u32 via vtable+152 setter and map reclassification
- open: u32 分類值 enum unknown
- fields: u16:sync_object_id[proved], u32:reclassify_value[inferred]

### recv 178 `bula_tile_triplets` (inferred)
- Phase3 caller/handler join: 0x004F88AD L222110; CBula component vtable+36, u8 count + count*3*u8 L222120-222128
- open: triplet 三 u8 逐欄名稱 unknown
- fields: u8:triplet_count[inferred], record_loop:tile_triplets_3xu8[inferred]

### recv 179 `bula_score_spawn_batch` (inferred)
- Phase3 caller/handler join: 0x004F93D6 L222879; player,count,tile pairs,multiplier,score+=count*multiplier,sound49,count2,spawn quadruples L222903-222941
- open: spawn quadruple 逐欄名稱 unknown
- fields: u8:player_slot[inferred], u8:tile_count[inferred], tile_loop:tile_row_col_pairs[inferred], u8:score_multiplier[inferred], u8:spawn_count[inferred], record_loop:spawn_quadruples_4xu8[inferred]

### recv 180 `treasure_item_spawn` (inferred)
- Phase3 caller/handler join: 0x004EAC86 L210601; u8 type,u8 item_id via Lucci/Treasure table sub_4E49E2 L204587,tile row/col
- open: type/item_id 值域需 item 表對照
- fields: u8:spawn_type[inferred], u8:item_id[inferred], u8:tile_row[inferred], u8:tile_col[inferred]

### send 104 `admin_popup_choice` (inferred)
- Phase3 caller/handler join: CAdminPopupDlg click; sub_4BE5B7 L171645 -> sub_4BE3C5 L171450, u8 choice_index 0-3
- open: u16/u32 dialog 欄位 unknown
- fields: u16:choice_index_0_3[inferred], u32:dialog_value_u16[unknown], u8:dialog_value_u32[unknown]

### send 106 `unknown_empty_signal_106` (unknown)
- Phase3 residual: dead/no-caller 分類：sub_49DC34 L141641 空 payload，PE dword scan 0 references、無 caller；保留 unknown
- open: 分類：dead/no-caller + 無字串; dead/no-caller 分類：sub_49DC34 L141641 空 payload，PE dword scan 0 references、無 caller；保留 unknown
- fields: (empty)

### send 107 `queued_tile_event_107` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E8851 L208193 (also sub_4E87D8 L208154); flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:player_slot[inferred], u32:unknown_1[unknown], u8:unknown_2[unknown], u8:unknown_3[unknown], u8:unknown_4[unknown], u8:unknown_5[unknown], u8:unknown_6[unknown], u8:unknown_7[unknown], u8:unknown_8[unknown], u16:unknown_9[unknown], u8:unknown_10[unknown]

### send 108 `queued_tile_event_108` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E8968 L208266; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:player_packed[inferred], u16:unknown_1[unknown], u8:unknown_2[unknown], u8:unknown_3[unknown], u8:unknown_4[unknown], u8:unknown_5[unknown], u16:unknown_6[unknown]

### send 110 `queued_tile_event_110` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E88BC L208219; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u8:unknown_1[unknown], u8:unknown_2[unknown], u8:unknown_3[unknown], u8:unknown_4[unknown], u8:unknown_5[unknown]

### send 111 `queued_tile_event_111` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E91BC L208791; producer caller sub_4EF031 L214181; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u8:unknown_1[unknown], u8:unknown_2[unknown]

### send 112 `queued_tile_event_112` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E9236 L208826; producer caller sub_4EF031 L214181; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u8:unknown_1[unknown], u8:unknown_2[unknown]

### send 116 `npc_attack_mon_report` (inferred)
- Phase3 caller/handler join: CGONpcAttackMon virtual sub_518C4F L252157; u8 object id via vtable+160, u16 param
- open: u16 param 名稱 unknown
- fields: u8:npc_object_id[inferred], u16:attack_param[unknown]

### send 120 `queued_tile_event_120` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E8A2B L208322; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u16:unknown_1[unknown], u16:unknown_2[unknown], u8:unknown_3[unknown], u16:unknown_4[unknown]

### send 121 `bomb_trigger_report` (inferred)
- Phase3 caller/handler join: item type11 bomb trigger sub_44B89A L72289; packed player|0x80|0x40,tile row/col; mirrors recv146
- open: packed bits 細節 inferred
- fields: u8:player_packed_trigger[inferred], u8:tile_row[inferred], u8:tile_col[inferred]

### send 122 `item_name_announce` (inferred)
- Phase3 caller/handler join: item effect99 sub_44E413 L74469; u8 slot + item name string
- open: server 顯示/記錄用途 inferred
- fields: u8:player_slot[inferred], str_u16len:item_name[inferred]

### send 123 `item_tile_event_123` (inferred)
- Phase3 caller/handler join: item type28 sub_44B65D L72198; wire order tile row,tile col,player<<4|direction; sound34
- open: direction enum unknown
- fields: u8:tile_row[inferred], u8:tile_col[inferred], u8:player_direction_packed[inferred]

### send 125 `tile_object_destroy_report` (inferred)
- Phase3 caller/handler join: sub_4EE3C0 L213494; tile row,col,own slot,a4; callers sub_45DA62/sub_45DB25
- open: a4 為 -1 或 object 欄位，名稱 unknown
- fields: u8:tile_row[inferred], u8:tile_col[inferred], u8:own_player_slot[inferred], u8:object_value_or_minus1[unknown]

### send 126 `sync_object_collision_report` (inferred)
- Phase3 caller/handler join: sub_4F3D22 L218240; sync-object collision index
- open: index 對應物件表細節 unknown
- fields: u8:sync_object_collision_index[inferred]

### send 127 `water_escape_signal` (inferred)
- Phase3 caller/handler join: water-trap escape branch; callers sub_44F803/sub_44FED9, same branch as send128; u8 player slot
- open: 與 send128 分工 inferred
- fields: u8:player_slot[inferred]

### send 128 `water_escape_tile_report` (inferred)
- Phase3 caller/handler join: water-trap escape branch; player,tile row,col+1; callers sub_44F803/sub_44FED9
- open: col+1 原因 inferred
- fields: u8:player_slot[inferred], u8:tile_row[inferred], u8:tile_col_plus_1[inferred]

### send 131 `airplane_tile_batch` (inferred)
- Phase3 caller/handler join: sub_4F1525 L216001 / sub_4F17A1 L216117 CMapActionAirplane; u8 count + count*(u8 id,u8,u8 tile)
- open: record 後兩 u8 逐欄名稱 unknown
- fields: u8:record_count[inferred], record_loop:airplane_records_id_u8_u8[inferred]

### send 132 `bomb_tile_batch` (inferred)
- Phase3 caller/handler join: sub_4F165D L216065 CMapActionBomb; u8 count,u16,u16,u8,u16,count*tile pair
- open: header 數值欄名稱 unknown
- fields: u8:tile_count[inferred], u16:header_value_a[unknown], u16:header_value_b[unknown], u8:header_flag[unknown], u16:header_value_c[unknown], tile_loop:tile_row_col_pairs[inferred]

### send 134 `queued_tile_event_134` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E89E2 L208302; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u8:unknown_1[unknown], u8:unknown_2[unknown], u8:unknown_3[unknown], u8:unknown_4[unknown], u8:unknown_5[unknown], u16:unknown_6[unknown]

### send 136 `sync_object_create_blob` (inferred)
- Phase3 caller/handler join: sub_578D03 L335313; u16 sync object id (callers pass 1/2/9/10 etc) + bytes[20] state blob
- open: bytes[20] 內部欄位 unknown
- fields: u16:sync_object_id[inferred], bytes_raw:state_blob_20[inferred]

### send 138 `queued_tile_batch_138` (inferred)
- Phase3 caller/handler join: sub_4E9C99 L209422; u8 player slot,u8 count,count*tile pair, 100ms flush
- open: tile pair 是否 row/col 依全域慣例 inferred
- fields: u8:player_slot[inferred], u8:tile_count[inferred], tile_loop:tile_row_col_pairs[inferred]

### send 139 `bula_tile_batch_report` (inferred)
- Phase3 caller/handler join: sub_4FAF56 L224668 Bula; u8 player,u8 count,tiles,u8 count2,triples
- open: triple 逐欄名稱 unknown
- fields: u8:player_slot[inferred], u8:tile_count[inferred], tile_loop:tile_row_col_pairs[inferred], u8:triple_count[inferred], record_loop:triples_3xu8[inferred]

### send 140 `bula_init_signal` (inferred)
- Phase3 caller/handler join: sub_4FB764 L225092; one-time Bula init signal u8=0
- open: u8=0 是否 enum unknown
- fields: u8:init_value_zero[inferred]

### send 141 `soul_monster_tile_report` (inferred)
- Phase3 caller/handler join: sub_58585E L348520; player+tile; callers CGOInnerSoul/CGOOuterSoul/CGONpcBasicMon
- open: soul/monster 子類區分 unknown
- fields: u8:player_slot[inferred], u8:tile_row[inferred], u8:tile_col[inferred]

### send 142 `queued_tile_event_142` (inferred)
- Phase3 caller/handler join: CGameMsgCache enqueue sub_4E89B1 L208286; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs
- open: queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report
- fields: u8:unknown_0[unknown], u8:unknown_1[unknown], u8:unknown_2[unknown], u8:unknown_3[unknown]

### send 143 `gold_flag_item_report` (inferred)
- Phase3 caller/handler join: sub_587967 L350520; item name string + u8 item index + u8 flag/item id; caller sub_587EDD L350808 compares Item/ItemGoldFlag
- open: 末 u8 flag/item id 未分
- fields: str_u16len:item_name[inferred], u8:item_index[inferred], u8:flag_or_item_id[unknown]

### send 144 `player_timeout_report` (inferred)
- Phase3 caller/handler join: Survival sub_506A9B L235092 + StageClear sub_50E5BE L242274; u8 player slot timeout/death report
- open: timeout vs death 觸發條件 inferred
- fields: u8:player_slot[inferred]

### send 150 `prepare_stage_signal` (inferred)
- Phase3 caller/handler join: sub_4D18B3 L187795 CPrepareStage signal; caller sub_4D2D9E L189069
- open: server 後續狀態 inferred
- fields: (empty)

### send 153 `stageclear_player_report` (inferred)
- Phase3 caller/handler join: sub_50E705 L242335; three u8: player slot, sub_5A5A7A(j), sub_44525F(...); triggered by recv266 via StageClear component
- open: 後兩 u8 名稱 unknown
- fields: u8:player_slot[inferred], u8:stageclear_value_a[unknown], u8:stageclear_value_b[unknown]

### recv 5 `udp_base_signal_5` (unknown)
- Phase3 residual: UDP recv5：CStage::sub_4B9743 L167199，u16==5 + feature32 gate，counter dword_92E704+6 遞增、>=3 重置；vtable caller/channel 歸屬未追
- open: 分類：delegate/vtable caller 未追 + 無字串 + server-only 語意; UDP recv5：CStage::sub_4B9743 L167199，u16==5 + feature32 gate，counter dword_92E704+6 遞增、>=3 重置；vtable caller/channel 歸屬未追
- fields: (empty)
