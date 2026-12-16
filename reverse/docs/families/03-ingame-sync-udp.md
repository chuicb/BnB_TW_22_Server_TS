# 03 遊戲內同步與 UDP peer 同步（家族 3）

> 範圍：TCP send 95,104–123,125–150,153（48）；TCP recv CGameStage dispatch 41 個 + component/sync-object/Timebomb 14 個（55）；UDP send 0–4、recv 0–5（11）。合計 **114** entries。邊界 opcode（104/105 admin、106、150、21/23 chat、16/184/190/191 notice）保留並標邊界，避免靜默遺漏。同號不同 direction/channel/stage **不合併**（如 send146 PTimebombClient ≠ recv146 tile event；UDP2 game ≠ UDP2 login discovery）。
> 信心：`proved`=實作/註冊/呼叫端直接證據；`inferred`=caller/字串/寫入目標推論；`unknown`=證據不足。欄位型別為 wire 型別（BE primitive；bytes 為 raw）。完整逐欄位 VA+行號見 `analysis/semantics_03_ingame.json` 與 `evidence/semantics-03-ingame.md`。
> 量化：name proved 2 / inferred 106 / unknown 6；semantic inferred 70 / unknown 44（無 proved——除 RTTI 名稱外，整體語意均含未證欄位）；fields 415：proved 110 / inferred 111 / unknown 194。空 payload 8 個（send106/150、recv16/150/182/190/266、UDP recv5）。

## 遊戲狀態機

```mermaid
stateDiagram-v2
  [*] --> PeerRegister: UDP peer type0 [0][0/1][slot]
  PeerRegister --> PeerConnected: type1 data / state 2->3 (sub_5EC595)
  PeerConnected --> GameSetup: TCP recv166 map/session
  GameSetup --> ReadyAck: send129(1)+send130(1)
  ReadyAck --> InGame: recv135/138/153 player+timing init
  InGame --> InGame: UDP0/1/3 bomber, UDP2 object, UDP4 sync-obj
  InGame --> InGame: TCP send113 <-> recv144 variant0-15
  InGame --> BombWaterItem: send109/118, recv140/141/142/151/170/171/180/181
  BombWaterItem --> InGame: send148 ack subtype1-4
  InGame --> DeadGhost: recv144 v4 / recv157 / recv158 RebirthToGhost
  DeadGhost --> InGame: recv144 v5 respawn / v15 rescue / recv156/160/161
  InGame --> Timebomb: send146 subtype1-6 <-> recv183 state
  Timebomb --> InGame: state2/3 + u32
  InGame --> Result: recv167 bonus, recv148 game result
  Result --> [*]
  PeerConnected --> PeerTimeout: state2 >6000ms / state3 timeout
  PeerTimeout --> PeerRegister: retry / send147/149 report
```

邊線信心：peer/game-setup/ack/Timebomb 邊為 proved 呼叫關係；DeadGhost/Result 邊為 inferred（字串+variant 行為）。

## UDP 層專節（優先題結論）

### 封裝與 opcode 寬度不對稱：已解（proved）

- `CSendPacketUDP::send` 0x0057B792 L338522 → peer-man vtable+52 = `sub_5ECD4D` L444489 → vtable+44 broadcast `sub_5ECA87` L444330：前置 `[type u8=1][own_slot u8]`，payload ≤0xFE，廣播至 12 個 client peer（manager+128 起、stride 136、state≠0）。slot 12 = manager+1760 的 `CUDPPeerServer`，非越界。
- 接收 `sub_5EC943` L444246：讀 type/slot 兩 u8、slot≤12 檢查、type1 經 `sub_5EC595` 驗證後 `memcpy` 剝除 2-byte header；type0=register、type4=vtable+36、其他丟棄。
- 剝除後 game opcode 兩方向皆 **u16 BE**（send ctor 寫 u16；recv `CGameStage::sub_4ECF93` 0x004ECF93 L212578 `sub_697510`）。所謂「recv u8」是 peer header，非 opcode 不對稱。
- MTUDP frame `[len u8][payload][CRC8]`（len 含自身不含 CRC，payload≤254，CRC8 seed0 poly0x107）：send `sub_693100` L592823；recv `sub_5EBF73` L443601 / `sub_693D00` L593417，串接多 frame、CRC/截斷即停。

### 可靠層 / 序號 / ACK / 重送：live path 無（proved 無呼叫端；dead code 為 inferred）

- 入站 `sub_6943C0` L593693 → `sub_694530(host+204, seq=0, …)` L593765：host+204=`cUnreliableQueueIn`。seq 恆 0 使 `seq==0 || seq>=next` 恆真、next 恆設 1 → 無去重/重排。佇列 8192B、滿（used+len+2>0x2000）丟新包；消費者 `sub_694600` L593792 ← `sub_693030` L592781 ← peer-man `sub_5EC943`。
- 可靠層函數存在但 C export **無直接呼叫端**：`cQueueIn::sub_695220` L594411（seq 排序/去重）、`cQueueOut::sub_694EF0` L594276（seq 分配）、`sub_694BA0` L594102（逾時重送、retry++）、`sub_694C20` L594134（累積 ACK 候選）、`sub_694330` L593664（ACK RTT 統計+移除）。結論：本 build live peer 同步無 wire seq/ACK/重送/可靠排序；不排除間接呼叫（此等非 virtual，風險低）。
- 應用層 seq 僅 UDP0/3：全域 `byte_96EDC4++`（send `sub_4E9554` L209039）；recv per-slot 存 stage+64328，`seq<=last && last-seq<10` 丟棄（允許 wrap，亦誤放 ≥10 的舊包——靜態上限註記）。UDP1/2/4 無 seq。
- Peer NAT/relay（inferred）：每 peer 3 個候選位址（+28/+40/+52）、`sub_5EC496/4E0/595` 比對來源 IP 更新 port、state→3；`sub_5EC374` L443863 有 8-byte prefix relay 路徑。候選位址的 server 指派屬房間準備階段，非本家族證明範圍。
- 計時：`timeGetTime()` ms；send147 回報 elapsed ms；UDP4 per-object 50ms 節流（`sub_57928D` L336087）；cache flush 200ms（`sub_4E98FE`）；peer state2 >6000ms、keepalive 500ms。

### UDP payload 要點

- UDP0（8B）/3（26B）：`xor_tag u8`（stage+64032 byte XOR player key）+ `bytes[4]` packed（bits0-3 slot、4-13 x 10bit、14-23 y 10bit、24-31 state；native LE raw，非 BE）+（3: `bytes[16]` 兩 native double 候選 + 兩 u8）+ `seq u8`。state 76–79 → direction 0–3（recv）。
- UDP1（13B）：own_tag、slot、peer_tag、state、x u16、y u16、三 param u8。無 seq。
- UDP2（9B）：own_tag、packed（send `(index<<4)|(b&0xF)` L208696；recv 取 **low nibble** `&0xF` 為 index L212640——**不對稱未解**，見未解清單）、state、x、y。物件 stride 2500（recv）vs cache stride 24（send）。
- UDP4：own_tag、object_id u16、vtable+136 序列化（base：state u8、x u16、y u16；子類可覆寫，payload 多型）。recv vtable+132 套用；target 插值、Manhattan ≥10*speed_step 快照（`sub_57B857`）。
- UDP recv5：base stage、feature gate、空讀取、無 send5 配對。

## 座標 / 方向 / 速度 / tick

- Tile=40px：send119 x/40、y/40；recv156/171 `40*tile_y`、`40*tile_x+39`。TCP x/y 為 u16 整數 pixel；recv144 v6 以 signed __int16 檢查 y≥0（負哨兵可能），其餘路徑無號。UDP packed x/y 為無號 10-bit（0–1023）。無 float primitive；send135 五個 double×10000→u32 fixed-point（proved）；UDP3 bytes[16] 為 raw native double 候選（inferred，未證語意）。
- 方向：UDP state 76–79→0–3；sync-object state u8（vtable+156/+88）；方向 enum 順序 unknown。
- 速度：base sync-object 無 velocity 欄位，本地插值（step×5/4）；send135 統計值可能含速度（unknown）。
- Tick：recv169 u32−stage time=delta（proved 運算）；send117 subtype2 u32 全域 tick 候選；send148 u32（`sub_5D92A8`）tick/checksum 未分；recv135/168/173 多 u32 timer，epoch/單位 unknown。

## 配對表（強配對與同號非配對）

| send | recv | 關係 | 信心 |
|---|---|---|---|
| UDP0/1/2/3/4 | UDP0/1/2/3/4 | 同 layout peer 同步（2 有 nibble 疑慮） | proved/inferred |
| TCP113 | TCP144 | bomber variant0–15 共用 header，server 轉換 payload | inferred（header proved） |
| TCP146 subtype1–6 | TCP183 state | Timebomb 狀態機（RTTI 名 proved） | inferred |
| TCP148 subtype1/2/3/4 | recv138/140/141/142 | 事件 ack | proved 呼叫 |
| TCP145(1) | recv182 | 訊號→ack | proved |
| TCP129/130(1) | recv166 | game setup ready ack | proved 呼叫 |
| TCP114 | recv150 | stageclear 觸發清單回報 | proved 呼叫 |
| TCP153 | recv266 | stageclear 回報觸發 | proved 呼叫 |
| TCP137 destroy | recv137/176/177 | sync-object 移除/更新候選 | inferred |
| TCP147/149 | recv125 | UDP peer 狀態回報/標記 | inferred |

同號非配對（勿合併）：104、115、125、131、136、138、144、145、146、148、149、150、153 各 send/recv layout 或語意不同，詳見 JSON pairing 欄。

## 逐 opcode / 欄位表

欄位信心縮寫 P=proved、I=inferred、U=unknown。代表 pattern：variant/loop/條件 payload 以 `*_payload`/`*_loop` 表示，逐 variant 明細見 evidence。

### TCP send（48）

| op | name | name/sem conf | fields (type:name[conf]) | pairing |
|---:|---|---|---|---|
| 95 | `itembox_item_state_report` | inferred/inferred | u8:player_slot[I], u8:tile_or_item_x[I], u8:tile_or_item_y[I], u16:item_attr_id[I] | recv115?/141/142 item events (unproved) |
| 104 | `admin_control_value` | inferred/unknown | u16:value_u16[U], u32:value_u32[U], u8:flag[U] | recv104/184 admin (unproved) |
| 105 | `kickoff_command` | inferred/inferred | str_u16len:command_text[I], u16:target_id[I], u8:param[U], str_u16len:reason_text[I] | recv153 player leave? (unproved) |
| 106 | `unknown_empty_signal_106` | unknown/unknown | (empty) | none proved |
| 107 | `queued_game_message_type107` | inferred/unknown | u8:player_slot[I], u32:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U], u8:unknown_6[U], u8:unknown_7[U], u8:unknown_8[U], u16:unknown_9[U], u8:unknown_10[U] | none proved |
| 108 | `queued_game_message_type108` | inferred/unknown | u8:player_packed[I], u16:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U], u16:unknown_6[U] | none proved |
| 109 | `bomb_tile_event` | inferred/inferred | u16:object_or_tile_id[I], u8:tile_x[I], u8:tile_y[I], u16:param_0_or_300[I] | recv140/171/181 bomb/water spawn (unproved) |
| 110 | `queued_game_message_type110` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U] | none proved |
| 111 | `queued_game_message_type111` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U] | none proved |
| 112 | `queued_game_message_type112` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U] | none proved |
| 113 | `bomber_state_sync` | inferred/inferred | u8:player_low_variant_high[P], u16:x_pixel[P], u16:y_pixel[P], variant_payload:variant_payload[I] | recv144 bomber_state_sync (variant共用) |
| 114 | `stageclear_object_list_report` | inferred/inferred | u16:param_a[U], u16:param_b[U], u16:count[P], record_loop:tile_pairs_loop[I] | recv150 stageclear trigger |
| 115 | `npc_monster_event` | inferred/inferred | u16:npc_id[I], u16:param[U] | recv115 npc state |
| 116 | `npc_attack_mon_event` | inferred/unknown | u8:npc_param[U], u16:npc_id[I] | none proved |
| 117 | `npc_script_map_action` | inferred/inferred | u16:npc_or_map_object_id[I], u16:subtype[P], subtype_payload:subtype_payload[I] | recv175 sync-object create? (unproved) |
| 118 | `tile_action_request` | inferred/inferred | u8:player_slot[I], u8:subtype_1_to_4[P], u8:tile_x_or_y[I], u8:tile_y_or_x[I], u8:param[U] | recv140/141/142 (ack148 subtype2/3/4) |
| 119 | `script_object_member_report` | inferred/inferred | u16:subtype_0_to_4[P], u32:object_id_or_param[I], u16:tick_or_param[I], u16:tile_x[I] | recv175/176/177 sync object |
| 120 | `queued_game_message_type120` | inferred/unknown | u8:unknown_0[U], u16:unknown_1[U], u16:unknown_2[U], u8:unknown_3[U], u16:unknown_4[U] | none proved |
| 121 | `bomb_owner_tile_event` | inferred/unknown | u8:player_or_type[U], u8:tile_x[I], u8:tile_y[I] | recv146? |
| 122 | `player_text_report` | inferred/unknown | u8:player_slot[P], str_u16len:text[P] | recv21/23 chat? |
| 123 | `tile_event_123` | inferred/unknown | u8:player_or_type[U], u8:tile_x[I], u8:tile_y[I] | none proved |
| 125 | `peer_slot_event_125` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U] | recv125 peer mark |
| 126 | `player_signal_126` | unknown/unknown | u8:unknown_0[U] | none proved |
| 127 | `signal_127` | unknown/unknown | u8:unknown_0[U] | recv136? |
| 128 | `water_trap_escape_report` | inferred/unknown | u8:player_or_type[U], u8:tile_x[P], u8:tile_y_plus_1[P] | recv144 variant? |
| 129 | `game_start_ack_129` | inferred/inferred | u8:ready_flag_1[P] | recv166 game setup -> send129/130 |
| 130 | `game_start_ack_130` | inferred/inferred | u8:ready_flag_1[P] | recv166 -> send130 |
| 131 | `event2004_player_state` | inferred/unknown | u8:player_slot[I], u8:param_a[U], u8:param_b[U], u8:param_c[U] | recv131 event2004 string |
| 132 | `event_player_position` | inferred/unknown | u8:player_slot[I], u16:x[I], u16:y[I], u8:param[U], u16:param_u16[U], u8:unknown_5[U], u8:unknown_6[U] | none proved |
| 133 | `lucci_tile_pickup` | inferred/inferred | u8:player_or_type[U], u32:amount_or_id_a[U], u32:amount_or_id_b[U], u8:tile_x[I], u8:tile_y[I] | recv141 item pickup? |
| 134 | `queued_game_message_type134` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U], u16:unknown_6[U] | none proved |
| 135 | `timing_stat_report` | inferred/inferred | u32:scaled_double_0[P], u32:scaled_double_1[P], u32:scaled_double_2[P], u32:scaled_double_3[P], u32:scaled_double_4[P] | recv135 timing sync |
| 136 | `sync_object_blob_136` | inferred/unknown | u16:sync_object_id[P], bytes_raw:state_blob_20[I] | recv136/175? |
| 137 | `sync_object_destroy` | inferred/inferred | u16:obj_id[P], u32:param[P] | recv176/177 object remove/update? |
| 138 | `queued_tile_message_138` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U] | none proved |
| 139 | `queued_tile_message_139` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U], u8:unknown_6[U], u8:unknown_7[U] | none proved |
| 140 | `bula_signal_140` | inferred/unknown | u8:flag_0[P] | recv178/179 bula |
| 141 | `signal_141` | unknown/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U] | none proved |
| 142 | `queued_game_message_type142` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U] | none proved |
| 143 | `item_name_event_143` | inferred/unknown | str_u16len:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U] | recv141? |
| 144 | `player_signal_144` | unknown/unknown | u8:unknown_0[U] | recv144 (同號不同義,勿合併) |
| 145 | `ack_145` | inferred/inferred | u8:ack_flag_1[P] | recv182 -> send145(1) |
| 146 | `PTimebombClient` | proved/inferred | u8:subtype_1_to_6[P], subtype_payload:subtype_payload[I] | recv183 PTimebombServer |
| 147 | `udp_peer_timeout_report` | inferred/inferred | u8:peer_slot[P], u32:elapsed_ms[P], u8:own_slot[P] | recv149?/125 peer state |
| 148 | `event_ack_148` | inferred/inferred | u8:player_slot[I], u32:tick[I], u8:ack_subtype[P] | recv138/140/141/142 -> send148(subtype1..4) |
| 149 | `udp_peer_register_report` | inferred/inferred | u8:peer_slot[P] | recv125 peer mark |
| 150 | `stageclear_signal_150` | inferred/unknown | (empty) | recv150 |
| 153 | `stageclear_player_report` | inferred/unknown | u8:param_a[U], u8:param_b[U], u8:param_c[U] | recv153/266 |

### TCP recv（55）

| op | name | name/sem conf | fields (type:name[conf]) | pairing |
|---:|---|---|---|---|
| 16 | `game_stage_noop_16` | inferred/inferred | (empty) | none |
| 21 | `ingame_chat_21` | inferred/inferred | string:chat_text[I], u8:param[U] | send122? |
| 23 | `ingame_chat_23` | inferred/inferred | string:chat_text[I] | send122? |
| 104 | `admin_value_104` | inferred/unknown | u8:player_or_room[U], bytes[3]:flags_3[U] | send104? |
| 115 | `npc_state_115` | inferred/inferred | u8:npc_slot[I], u8:param_a[U], u8:discarded[P], u8:param_b[U], u16:param_u16[U], u8:state_byte[I] | send115 |
| 125 | `udp_peer_mark_125` | inferred/inferred | u8:peer_slot[P] | send149/147 |
| 131 | `event2004_name_131` | inferred/inferred | string:player_name[P] | send131 |
| 135 | `timing_sync_135` | inferred/inferred | u32:timing_a[I], u32:timing_b[P], u32:timing_c[P], u32:timing_d[P], u32:timing_e[P], u8:flag[U], u32:unknown_6[U], u16:unknown_7[U], u8:unknown_8[U], u8:unknown_9[U], u32:unknown_10[U], u16:unknown_11[U] | send135 |
| 136 | `player_flag_136` | inferred/inferred | u8:player_index[P] | send127? |
| 137 | `object_state_137` | inferred/unknown | u8:player[I], u16:object_id[P], u8:param_a[U], u32:param_u32[U] | send137 destroy? |
| 138 | `player_spawn_state_138` | inferred/inferred | u8:player_slot[P], u32:id_or_tick_a[U], u32:id_or_tick_b[U], u32:id_or_tick_c[U], u8:unknown_4[U], u8:unknown_5[U], u8:unknown_6[U], u8:unknown_7[U], u8:unknown_8[U], u8:unknown_9[U], u8:unknown_10[U], u16:unknown_11[U], u16:unknown_12[U], u8:unknown_13[U], u8:unknown_14[U], u8:unknown_15[U] | ->send148 subtype1 |
| 139 | `bomb_object_event_139` | inferred/unknown | u8:player_packed[P], u16:object_id[I], u8:tile_x[I], u8:tile_y[I] | send109? |
| 140 | `bomb_water_spawn_140` | inferred/inferred | u8:type_or_player[U], u8:tile_x[I], u8:tile_y[I], u8:param_a[U], u8:param_b[U], u8:ack_player[I] | send118? ->send148 subtype2 |
| 141 | `item_pickup_141` | inferred/inferred | u8:player_slot[I], u8:item_type[I], u8:param[U] | send118/133? ->send148 subtype3 |
| 142 | `item_remove_142` | inferred/inferred | u8:player_slot[I], u8:param_a[U], u8:param_b[U] | ->send148 subtype4 |
| 144 | `bomber_state_sync_144` | inferred/inferred | u8:player_low_variant_high[P], u16:x_pixel[P], u16:y_pixel[P], variant_payload:variant_payload[I] | send113 |
| 145 | `tile_object_spawn_145` | inferred/unknown | u8:unknown_0[U], u16:unknown_1[U], u16:unknown_2[U], u8:unknown_3[U], u16:unknown_4[U] | send109? |
| 146 | `tile_bomb_event_146` | inferred/unknown | u8:player_packed[P], u8:tile_x[I], u8:tile_y[I] | send121? (非Timebomb146) |
| 148 | `game_result_148` | inferred/inferred | u8:player_count_or_flag[U], record_loop:per_player_result_record[I] | send148 ack同號不同義 |
| 149 | `player_list_149` | inferred/unknown | u16:count_or_value[U] | send147/149? |
| 150 | `stageclear_trigger_150` | inferred/inferred | (empty) | ->send114 |
| 151 | `item_drop_batch_151` | inferred/inferred | u16:x_or_map_param[U], u16:y_or_map_param[U], u8:group_count[P], group_loop:item_group_loop[P] | send95? |
| 152 | `survival_score_152` | inferred/inferred | u8:player_a[I], u8:score_a[I], u8:param[U], u8:player_b[I], u8:score_b[I] | none proved |
| 153 | `player_enter_leave_153` | inferred/inferred | u8:player_slot[I], u8:state[U], u8:flag[U], bytes[3]:unknown_3[U], u32:unknown_4[U], bytes[3]:unknown_5[U], u8:unknown_6[U], string?:unknown_7[U], u32:unknown_8[U], user_info_subrecord:unknown_9[U] | send153? |
| 154 | `tile_object_remove_154` | inferred/unknown | u8:tile_x[I], u8:tile_y[I], u8:param[U] | none proved |
| 155 | `rabbit_catch_state_155` | inferred/inferred | u16:param_a[U], u16:param_b[U], u16:param_c[U], u16:threshold_a[I], u16:timer_or_score[I] | none proved |
| 156 | `player_respawn_156` | inferred/inferred | u8:player_packed[I], u8:tile_x[P], u8:tile_y[P], u8:param[U] | none proved |
| 157 | `player_remove_157` | inferred/inferred | u8:player_slot[P] | none proved |
| 158 | `rebirth_to_ghost_158` | inferred/inferred | u8:player_slot[I] | none proved |
| 159 | `survival_player_state_159` | inferred/inferred | u8:player_slot[P], u8:state_byte[P], u32:value_u32[P] | none proved |
| 160 | `stageclear_resurrection_160` | inferred/inferred | u8:player_slot[P], u8:param[U], u32:tick_or_value[I] | none proved |
| 161 | `stageclear_rescue_161` | inferred/inferred | u8:player_a[I], u8:player_b[I], u16:x[I], u16:y[I], u32:tick_or_value[I] | none proved |
| 164 | `kart_fast_state_164` | inferred/inferred | u8:param_a[U], u8:player_slot[I], u8:speed_param[I] | none proved |
| 165 | `player_position_165` | inferred/inferred | u8:player_slot[P], u16:x_pixel[I], u16:y_pixel[I] | UDP0/1/2 |
| 166 | `game_setup_166` | inferred/inferred | u8:mode_or_map_flag[U], u32:session_value[P], u16:map_id[I], u8_loop:player_flags_loop[I], u16:param_u16[U], u8:ready_flag[I] | ->send129/130 |
| 167 | `bonus_result_167` | inferred/inferred | u32:bonus_value[I], u8:count[P], u8_loop:player_bytes_loop[I] | none proved |
| 168 | `shield_timing_168` | inferred/inferred | u32:timing_a[I], u32:timing_b[P], u32:timing_c[P], u8:discarded[P] | send135? |
| 169 | `object_path_sync_169` | inferred/inferred | u8:object_type[U], u32:tick[I], u8:count[P], record_loop:per_entry_4xu8[P] | none proved |
| 170 | `bomb_spawn_170` | inferred/inferred | u8:player_slot[I], u8:object_type[I], u32:x_or_param_u32[U], u32:y_or_param_u32[U], u8:tile_x[I], u8:tile_y[I] | send109? |
| 171 | `bomb_spawn_tile_171` | inferred/inferred | u8:player_packed[I], u8:object_type[I], u8:tile_x[P], u8:tile_y[P], u8:param_a[U], u8:param_b[U] | send109/118? |
| 173 | `game_time_state_173` | inferred/unknown | u32:timing_a[P], u32:timing_b[P], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U] | none proved |
| 174 | `value_174` | unknown/unknown | u16:value_u16[P] | none proved |
| 175 | `sync_object_create_175` | inferred/inferred | u16:sync_object_id[P], u8:object_type[I], u16:subtype_or_class[I], bytes[20]:state_blob_20[I] | send119/136? |
| 176 | `sync_object_state_176` | inferred/unknown | u16:sync_object_id[P], u8:state_byte[U] | send137? |
| 177 | `sync_object_value_177` | inferred/unknown | u16:sync_object_id[P], u32:value_u32[U] | send137? |
| 178 | `bula_event_178` | inferred/unknown | u8:param_a[U], u8:param_b[U], u8:param_c[U], u8:player_or_param[U] | send140? |
| 179 | `bula_event_179` | inferred/unknown | u8:unknown_0[U], u8:unknown_1[U], u8:unknown_2[U], u8:unknown_3[U], u8:unknown_4[U], u8:unknown_5[U], u8:unknown_6[U], u8:unknown_7[U], u8:unknown_8[U], u8:unknown_9[U] | send140? |
| 180 | `bomb_spawn_180` | inferred/unknown | u8:object_type[I], u8:tile_x[I], u8:tile_y[I], u8:param[U] | send109? |
| 181 | `bomb_spawn_181` | inferred/inferred | u8:player_slot[I], u8:object_type[I], u8:tile_x[I], u8:tile_y[I] | send109/118? |
| 182 | `ack_request_182` | inferred/inferred | (empty) | ->send145(1) |
| 183 | `PTimebombServer` | proved/inferred | u32:state_u32[P], u32?:value_u32_if_state_2_or_3[P] | send146 PTimebombClient |
| 184 | `admin_control_room_184` | inferred/inferred | u8:admin_room_no[P] | send104? |
| 190 | `bad_network_notice_190` | inferred/inferred | (empty) | none |
| 191 | `banned_by_hack_191` | inferred/inferred | u8:player_slot[I] | none |
| 266 | `stageclear_report_trigger_266` | inferred/inferred | (empty) | ->send153 |

### UDP send（5）

| op | name | name/sem conf | fields (type:name[conf]) | pairing |
|---:|---|---|---|---|
| 0 | `udp_bomber_position_packed` | inferred/inferred | u8:xor_tag[P], bytes[4]:packed_player_state_x_y[P], u8:seq_u8[P] | recv udp0 |
| 1 | `udp_bomber_position_extended` | inferred/inferred | u8:own_tag[P], u8:player_slot[P], u8:peer_tag[P], u8:state[I], u16:x_pixel[P], u16:y_pixel[P], u8:param_a[U], u8:param_b[U], u8:param_c[U] | recv udp1 |
| 2 | `udp_object_position` | inferred/inferred | u8:own_tag[P], u8:player_high_param_low[P], u8:state[I], u16:x_pixel[P], u16:y_pixel[P] | recv udp2 (game) |
| 3 | `udp_bomber_position_extended_state` | inferred/inferred | u8:xor_tag[P], bytes[4]:packed_player_state_x_y[P], bytes[16]:state_blob_16[I], u8:param_a[U], u8:param_b[U], u8:seq_u8[P] | recv udp3 |
| 4 | `udp_sync_object_state` | inferred/inferred | u8:own_tag[P], u16:sync_object_id[P], u8:direction_or_state[I], u16:x_pixel[P], u16:y_pixel[P] | recv udp4 |

### UDP recv（6）

| op | name | name/sem conf | fields (type:name[conf]) | pairing |
|---:|---|---|---|---|
| 0 | `udp_bomber_position_packed` | inferred/inferred | u8:xor_tag[P], bytes[4]:packed_player_state_x_y[P], u8:seq_u8[P] | send udp0 |
| 1 | `udp_bomber_position_extended` | inferred/inferred | u8:own_tag[P], u8:player_slot[P], u8:peer_tag[P], u8:state[I], u16:x_pixel[P], u16:y_pixel[P], u8:param_a[U], u8:param_b[U], u8:param_c[U] | send udp1 |
| 2 | `udp_object_position` | inferred/inferred | u8:own_tag[P], u8:player_high_param_low[P], u8:state[I], u16:x_pixel[P], u16:y_pixel[P] | send udp2 |
| 3 | `udp_bomber_position_extended_state` | inferred/inferred | u8:xor_tag[P], bytes[4]:packed_player_state_x_y[P], bytes[16]:state_blob_16[I], u8:param_a[U], u8:param_b[U], u8:seq_u8[P] | send udp3 |
| 4 | `udp_sync_object_state` | inferred/inferred | u8:own_tag[P], u16:sync_object_id[P], u8:direction_or_state[I], u16:x_pixel[P], u16:y_pixel[P] | send udp4 |
| 5 | `udp_base_signal_5` | inferred/unknown | (empty) | none (no send5) |

## 未解（靜態上限；外部證據僅作未來升級）

1. UDP2 nibble 不對稱：send high=index vs recv low=index——需 objdump 核對 `sub_4E8FDD` 表達式與 setter `sub_4E9121` 呼叫端（靜態可續查）；或封包擷取確認 index 分佈。
2. send113/recv144 variant0–15 逐一事件名與 u32（tick/id）——需更多 caller 語意或擷取對照 server 轉換。
3. recv148 result per-player record 完整欄位（exp/lucci/rank/kill/death/bonus）——delegate loop 條件多，靜態可續拆；擷取可驗值域。
4. Timebomb subtype1–6 / state0–3 名稱與 recv183 條件 u32——狀態物件 vtable+20 handler 靜態可續追。
5. UDP3 bytes[16]（velocity/interpolation?）、UDP1 末三 u8、UDP4 子類 vtable+136/+132 覆寫枚舉。
6. CGameMsgCache queue 型 send107/108/110–112/120/134/138/142 的 producer 欄位語意。
7. Item/bomb/NPC/map ID 值域需 asset/item 表（未來）；本文件僅證明 ID 欄位位置與查表呼叫。
8. 方向 enum 順序、tick epoch/單位、send148 u32 性質。
9. 可靠 UDP 層間接呼叫的完全排除（vtable 掃描可加強，仍屬靜態）。

**門檻評估**：本家族 framing/UDP 層/配對骨架已 proved；但 semantic unknown 44/114、field unknown 194/415，Server 門檻**未清**（且依硬門檻未寫 Server）。


## 第三階段 caller/handler join（子任務 D）

### 量化（前 → 後）

| 範圍 | unknown 列 | fields | proved/inferred/unknown fields |
|---|---:|---:|---|
| entry-level（114 entries） | 44 → 2 | 415 → 401 | 110/111/194 → 98/169/134 |
| primary strict 模擬（99 rows） | 42 → 1 | 369 → 355 | 88/98/183 → 76/155/124 |

欄位總數下降是 loop/variant 重構（count+record loop、component envelope、RLE、Bula/airplane/bomb batch），不是刪除 wire 欄位；proved 欄位數下降同因：多個逐筆欄位合併為 inferred loop 欄位，避免把未命名 record 內欄灌成 proved。升級原則：整體用途有 caller/handler/UI/字串/配對證據即 semantic `inferred`，逐欄 unknown 保留。Primary 數字為依 `apply_semantics.pick_primary` 規則的唯讀模擬，未執行合併、未改 registry。

### 升級清單（42 列 unknown→inferred）

| direction | opcode | name | Phase3 證據 | 殘餘 open |
|---|---:|---|---|---|
| recv | 104 | `admin_slot_value_104` | 0x004EAA5E L210489; u8 slot + bytes[3], only byte0 used by sub_5A645F L210497 | bytes[3] 後兩 bytes 用途 unknown（client 忽略）；server-only 細節未證 |
| recv | 137 | `object_reposition_destroy_batch` | 0x004EC8CB L212187; u8 count loop L212216-212270, mode0 reads u32 and destroys via sub_4E6AB4, mode1 repositions | mode 值域與 conditional u32 名稱 unknown |
| recv | 139 | `bomb_object_tile_event` | 0x004EC6AE L212077; player low nibble, high nibble type/direction, u16 object, tile row/col; sub_442542/sub_4425CF | high nibble enum 逐值名稱 unknown |
| recv | 145 | `thrown_dart_spawn` | 0x004EA9CC L210459; gate u8==0, CGODart spawn, x u16, y u16-20, state u8, param u16; Item/ThrownDart L55957 | state/param enum unknown |
| recv | 146 | `tile_bomb_trigger` | 0x004EEB75 L213905; packed player|0x40|sign, tile row/col, bomb trigger sub_45E46C; CPractice dual handler bounds row<=12 col<=14 L234533/L234564 | sign bit 與 player packing 細節 inferred |
| recv | 149 | `component_script_envelope` | 0x004EB0BB L210867; u16 component_type, vtable+104 type match, vtable+100(packet); type4 Rabbit sub_523BE5 L263247, type14 StageClear sub_50E3F0 L242135 | 各 component variant payload 欄位語意多 unknown；type5-9 無 component |
| recv | 154 | `tile_state_mark` | 0x004ECD11 L212399; tile row/col + packed player<<4|(state+35) | state enum unknown |
| recv | 173 | `rle_state_blob_173` | 0x004EE764 L213679; u32,u32,u8 flag,u8 count,count*(u8 value,u8 repeat) RLE into buf[100] | 兩 u32、flag 與 RLE 解出狀態名稱 unknown |
| recv | 174 | `bonus_enemy_value` | 0x004EA592 L210122; u16 written to CAlphabetHolder this+16117; init string Bonus/Enemy L219881 | 數值單位/顯示方式 unknown |
| recv | 176 | `sync_object_visibility` | 0x0057A702 L337520; u16 sync object id + u8 compared with per-player values via sub_446354 to decide visibility/active | u8 比較值名稱 unknown |
| recv | 177 | `sync_object_reclassify` | 0x0057A653 L337477; u16 id + u32 via vtable+152 setter and map reclassification | u32 分類值 enum unknown |
| recv | 178 | `bula_tile_triplets` | 0x004F88AD L222110; CBula component vtable+36, u8 count + count*3*u8 L222120-222128 | triplet 三 u8 逐欄名稱 unknown |
| recv | 179 | `bula_score_spawn_batch` | 0x004F93D6 L222879; player,count,tile pairs,multiplier,score+=count*multiplier,sound49,count2,spawn quadruples L222903-222941 | spawn quadruple 逐欄名稱 unknown |
| recv | 180 | `treasure_item_spawn` | 0x004EAC86 L210601; u8 type,u8 item_id via Lucci/Treasure table sub_4E49E2 L204587,tile row/col | type/item_id 值域需 item 表對照 |
| send | 104 | `admin_popup_choice` | CAdminPopupDlg click; sub_4BE5B7 L171645 -> sub_4BE3C5 L171450, u8 choice_index 0-3 | u16/u32 dialog 欄位 unknown |
| send | 107 | `queued_tile_event_107` | CGameMsgCache enqueue sub_4E8851 L208193 (also sub_4E87D8 L208154); flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 108 | `queued_tile_event_108` | CGameMsgCache enqueue sub_4E8968 L208266; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 110 | `queued_tile_event_110` | CGameMsgCache enqueue sub_4E88BC L208219; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 111 | `queued_tile_event_111` | CGameMsgCache enqueue sub_4E91BC L208791; producer caller sub_4EF031 L214181; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 112 | `queued_tile_event_112` | CGameMsgCache enqueue sub_4E9236 L208826; producer caller sub_4EF031 L214181; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 116 | `npc_attack_mon_report` | CGONpcAttackMon virtual sub_518C4F L252157; u8 object id via vtable+160, u16 param | u16 param 名稱 unknown |
| send | 120 | `queued_tile_event_120` | CGameMsgCache enqueue sub_4E8A2B L208322; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 121 | `bomb_trigger_report` | item type11 bomb trigger sub_44B89A L72289; packed player|0x80|0x40,tile row/col; mirrors recv146 | packed bits 細節 inferred |
| send | 122 | `item_name_announce` | item effect99 sub_44E413 L74469; u8 slot + item name string | server 顯示/記錄用途 inferred |
| send | 123 | `item_tile_event_123` | item type28 sub_44B65D L72198; wire order tile row,tile col,player<<4|direction; sound34 | direction enum unknown |
| send | 125 | `tile_object_destroy_report` | sub_4EE3C0 L213494; tile row,col,own slot,a4; callers sub_45DA62/sub_45DB25 | a4 為 -1 或 object 欄位，名稱 unknown |
| send | 126 | `sync_object_collision_report` | sub_4F3D22 L218240; sync-object collision index | index 對應物件表細節 unknown |
| send | 127 | `water_escape_signal` | water-trap escape branch; callers sub_44F803/sub_44FED9, same branch as send128; u8 player slot | 與 send128 分工 inferred |
| send | 128 | `water_escape_tile_report` | water-trap escape branch; player,tile row,col+1; callers sub_44F803/sub_44FED9 | col+1 原因 inferred |
| send | 131 | `airplane_tile_batch` | sub_4F1525 L216001 / sub_4F17A1 L216117 CMapActionAirplane; u8 count + count*(u8 id,u8,u8 tile) | record 後兩 u8 逐欄名稱 unknown |
| send | 132 | `bomb_tile_batch` | sub_4F165D L216065 CMapActionBomb; u8 count,u16,u16,u8,u16,count*tile pair | header 數值欄名稱 unknown |
| send | 134 | `queued_tile_event_134` | CGameMsgCache enqueue sub_4E89E2 L208302; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 136 | `sync_object_create_blob` | sub_578D03 L335313; u16 sync object id (callers pass 1/2/9/10 etc) + bytes[20] state blob | bytes[20] 內部欄位 unknown |
| send | 138 | `queued_tile_batch_138` | sub_4E9C99 L209422; u8 player slot,u8 count,count*tile pair, 100ms flush | tile pair 是否 row/col 依全域慣例 inferred |
| send | 139 | `bula_tile_batch_report` | sub_4FAF56 L224668 Bula; u8 player,u8 count,tiles,u8 count2,triples | triple 逐欄名稱 unknown |
| send | 140 | `bula_init_signal` | sub_4FB764 L225092; one-time Bula init signal u8=0 | u8=0 是否 enum unknown |
| send | 141 | `soul_monster_tile_report` | sub_58585E L348520; player+tile; callers CGOInnerSoul/CGOOuterSoul/CGONpcBasicMon | soul/monster 子類區分 unknown |
| send | 142 | `queued_tile_event_142` | CGameMsgCache enqueue sub_4E89B1 L208286; flush sub_4E9399 L208939 (200ms), flush fns L208330-208650; producer params include tile coordinate pairs | queue entry 逐欄語意多 unknown；整體為 per-player queued tile-event report |
| send | 143 | `gold_flag_item_report` | sub_587967 L350520; item name string + u8 item index + u8 flag/item id; caller sub_587EDD L350808 compares Item/ItemGoldFlag | 末 u8 flag/item id 未分 |
| send | 144 | `player_timeout_report` | Survival sub_506A9B L235092 + StageClear sub_50E5BE L242274; u8 player slot timeout/death report | timeout vs death 觸發條件 inferred |
| send | 150 | `prepare_stage_signal` | sub_4D18B3 L187795 CPrepareStage signal; caller sub_4D2D9E L189069 | server 後續狀態 inferred |
| send | 153 | `stageclear_player_report` | sub_50E705 L242335; three u8: player slot, sub_5A5A7A(j), sub_44525F(...); triggered by recv266 via StageClear component | 後兩 u8 名稱 unknown |

### Component / CStage secondary 全掃裁決（無漏收）

- CGameStage dispatch `sub_4F672F` L220020；default LABEL_13 L220213-220228：先 `sub_57B430`（sync-object 175/176/177），再遍歷 component list `this+18948`，每 component 重置 cursor 後呼叫 vtable+36(packet)，最後 `CSessionStage::sub_4B7DF2`（103/7/21/48/102/133/134/187，皆已收）。
- 11 個 CComponent 子類 vtable+36（PE 實讀）：CBonus `0x7B588C`、CCaptain `0x7B5D04`、CHedgehog `0x7B6294`、CKart `0x7B6604` 為 base stub `0x4F8117`（`ret 4`）；CTimebomb `0x7B70AC/0x7B70C4` slot9 為 ret/ret4 stub（183 走 typed handler `sub_509765` L237114）；CBula `0x7B5924`→`sub_4F9765` L223046（178/179）；CEvent2004 `0x7B608C`→`sub_4FF201` L228626（131）；CPractice `0x7B6AD4`→`sub_506274` L234623（144/146/171/181，與主 dispatch 雙重 handling、欄位相同，另證明 tile row≤12、col≤14 L234564/L234533）；CRabbitCatch `0x7BA924`→`sub_523C6A` L263283（155）；CStageClear `0x7B7CBC`→`sub_50F105` L242804（150/160/161/266）；CSurvival `0x7B6B5C`→`sub_507451` L235590（152/159）。
- 上列 131/144/146/150/152/155/159/160/161/171/178/179/181/266 全部已在 registry；**無漏收 opcode、無漏欄位**。
- CStage secondary（`sub_4BDBF5` L170959，LABEL_14 L171307 起）：`sub_5E3AC9`（246→`sub_484668` 242/243/244/245）、shop `sub_549E03`（198/199/201/202/212/224/262，尾轉 `sub_552332` 248、`sub_54055D` 71/221/222）、`sub_5447F0`（220，尾轉 `sub_54D634` 71、`sub_54055D`）、NexonClub `sub_46C2AD`（34）、feature22 `sub_5C279C`（199/257/258/259）全部已收；**無漏收**。

### CScriptObject `sub_522E6C` 1..7 裁決：非 opcode（proved）

`sub_522E6C` L262340 首讀 u16 值 1..7，但 `this` 為 CNpcTrigger 子物件（`this-30` dwords 回主物件）；PE 掃描唯一參照在 CGORabbit 子物件 vtable `0x7BA604+0x30`。完整鏈：recv149 → u16 component_type → component vtable+104 比對、vtable+100(packet) → type4 CRabbitCatch `sub_523BE5` L263247 讀 u16 script-object id、查 CMapScriptRabbitCatch、呼叫物件 vtable+48(packet) → `sub_522E6C` 讀 u16 subtype。Cursor 已不在 opcode 位置；1..7 是 recv149 envelope 內 script subtype，**不新增 registry row**，recv 缺號 3 維持缺號。Component type：0 Bonus、1 Kart、2 Bula、3 Event2004、4 RabbitCatch、10 Survival、11 Hedgehog、12 Captain、13 Timebomb、14 StageClear、15 Practice（5-9 無）。

### 殘餘 unknown 分類（entry 2 列；primary 1 列）

| 列 | 分類 | 證據 |
|---|---|---|
| send106 | dead/no-caller + 無字串 | `sub_49DC34` L141641 空 payload；PE dword scan 0 references、無 caller |
| UDP recv5（非 primary） | delegate/vtable caller 未追 + 無字串 + server-only 語意 | `CStage::sub_4B9743` L167199，feature32 gate，counter `dword_92E704+6` 遞增、≥3 重置 |

Tile 座標慣例：pair 首值 row（≤12）、次值 col（≤14），map index `15*row+col`；本階段欄位名已改 row/col。同號不同 direction 不合併（send146 Timebomb≠recv146、send125≠recv125、send144≠recv144）。

