# 07 — Coordinator coverage gapfill（27 列，Phase 3 深讀）

六家族 JSON 未收的 registry 列。Phase 3 子任務 A 已逐列深讀 recv delegate 本體與 send caller/caller-of-caller 上下文（只用 `CA.exe` + `CA.exe_0_y06j.c` 靜態證據），並修 `scripts/extract_s2c.py` 的 delegate following（見 `evidence/semantics-07-gapfill.md`）。信心誠實：`proved` 只用於分支對字串/對話框/陣列索引/連線呼叫直接證明者；名稱多為 inferred；欄位 unknown 由 62/62 降至 14/65。

## 總覽

| direction | opcode | name | semantic | fields (P/I/U) | pairing |
|---|---|---|---|---|---|
| recv_tcp | 29 | event_notice | inferred | 4 (0/1/3) | unknown (server push in lobby; no request found) |
| recv_tcp | 32 | notice_subtype_dialog | inferred | 2 (1/1/0) | unknown (server push; stage-dependent: lobby intercepts 1/3, other stages base subtype-0 only) |
| recv_tcp | 34 | nc_block_result | inferred | 1 (1/0/0) | unknown (only CExchangeStage dispatch found; request side not identified) |
| recv_tcp | 48 | shop_server_redirect | inferred | 5 (2/1/2) | shop-server connect redirect (client reconnects to given ip:port); request side is shop entry flow, exact send not pinned here |
| recv_tcp | 78 | slot_table_update_78 | inferred | 4 (2/0/2) | unknown (also embedded in larger handlers sub_54466F L291891 / L293740 after other reads; standalone opcode78 via sub_4B990D) |
| recv_tcp | 226 | zzang_notify | inferred | 3 (0/3/0) | unknown (zzang social push in CChatStage) |
| recv_tcp | 227 | change_zzang_id_result | inferred | 1 (0/1/0) | response to zzang-id change request (send side not in gapfill set) |
| recv_tcp | 228 | pm_changed_ongamenet_result | inferred | 2 (0/2/0) | response to PM (zzang mark) change request |
| recv_tcp | 229 | pm_changed_normal_from_zzang_result | inferred | 2 (0/2/0) | response to PM change request |
| recv_tcp | 230 | pm_changed_normal_result | inferred | 2 (0/2/0) | response to PM change request |
| recv_tcp | 233 | school_zzang_give_take_result | inferred | 3 (1/2/0) | response to school-zzang give/take request |
| recv_tcp | 234 | user_state_update_by_name_234 | inferred | 2 (0/1/1) | unknown (social/user state push in CChatStage) |
| recv_tcp | 250 | couple_list_anniversary | inferred | 6 (1/5/0) | couple state push; related sends 304-306 (inferred cluster, now dialog-proved couple family) |
| recv_tcp | 251 | couple_proposal_incoming | inferred | 4 (1/1/2) | answered by send 305 couple_proposal_response(slot, accept); auto-reject send305(slot,0) if sub_59EB02 L399115-399118 |
| recv_tcp | 252 | couple_propose_result | inferred | 5 (2/2/1) | result of couple proposal (send side propose request not in gapfill set; cf. recv251/send305) |
| recv_tcp | 253 | couple_result_notice | inferred | 3 (1/2/0) | couple result/notice variant of recv252 (no second string/level) |
| recv_tcp | 254 | couple_leave_notice | inferred | 1 (1/0/0) | counterpart notice to send 306 leave_couple (inferred) |
| recv_tcp | 267 | user_search_result | inferred | 4 (1/2/1) | response to user-id search request (send side not in gapfill set) |
| send_tcp | 69 | cache_miss_request_69 | inferred | 1 (0/1/0) | inferred response recv 65 (sub_4A03EB delegate fills same cache, key at obj+8 L144433) |
| send_tcp | 74 | item_category_toggle_74 | unknown | 2 (0/1/1) | unknown |
| send_tcp | 78 | same_channel_reselect_signal | inferred | 0 (0/0/0) | stage transition: recv99 u16==11 triggers it (sub_4B9D81 L167562); also direct stage-11 entries sub_5AAA5C(...,11)+sub_5AA580 e.g. L159915 |
| send_tcp | 296 | unknown_signal_296 | unknown | 0 (0/0/0) | unknown |
| send_tcp | 304 | couple_message | inferred | 3 (1/2/0) | couple message to partner slot; delivery side likely recv250/252 family (unproved) |
| send_tcp | 305 | couple_proposal_response | inferred | 2 (2/0/0) | answers recv 251 couple_proposal_incoming |
| send_tcp | 306 | leave_couple | inferred | 1 (1/0/0) | counterpart notice recv 254 couple_leave_notice (inferred) |
| send_tcp | 311 | unknown_signal_311 | unknown | 0 (0/0/0) | unknown |
| send_tcp | 323 | select_user_323 | inferred | 2 (0/1/1) | unknown (user selection in lobby/global-button flow) |

信心變化（Phase 2 → Phase 3）：semantic inferred 14 → 24、unknown 13 → 3（send 74/296/311）；欄位 62 全 unknown → 65 欄（proved 18 / inferred 33 / unknown 14；欄位數增加因 loop/條件欄位展開，如 recv29 `u16[8]`、recv48 條件尾段、recv267 `string[count]`）。

## 逐列詳表

### recv_tcp 29 — event_notice [inferred; name inferred; suggested 02-lobby]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | string | unknown_string_a | unknown | sub_4C5EB3 0x004C5EB3 L178461 sub_698270(i,v6); no visible use except stack-adjacent CEventNoticeDlg construction L178469 |
| 1 | string | unknown_string_b | unknown | L178464 sub_698270(i,v5); role not proved (title/body guess only) |
| 2 | u16 | unknown_discarded | unknown | L178465 sub_697510(i) result discarded |
| 3 | u16[8] | dialog_values | inferred | L178467-178468 loop j<8 v2[j]=u16; L178471 sub_46D718(dlg,v2) stores to dlg+360..367 (0x0046D718 L103040-103048); per-value meaning unknown |

- pairing：unknown (server push in lobby; no request found)
- evidence：CLobbyStage/CLobbyStageGuild 0x004C86A2 case29 L180450-180452 -> sub_4C5EB3(i)
- evidence：delegate sub_4C5EB3 0x004C5EB3 L178446-178482; CEventNoticeDlg ctor L178469, sub_470938 show L178472
- evidence：phase-1 sequence string,string,u16,u16 undercounted the u16 loop (now u16[8])
- open：roles of the two strings and discarded u16 unknown
- open：meaning of the 8 dialog u16 values unknown

### recv_tcp 32 — notice_subtype_dialog [inferred; name inferred; suggested 02-lobby]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | subtype | proved | CLobbyStage::sub_4C5CD4 0x004C5CD4 L178357; 1=CPracticeDlg L178385, 3=DlgPcRoom (feature sub_5CDBF7(4), once) L178363-178373, else cursor reset+opcode re-read+base L178377-178379; base CStage::sub_4BBAE1 0x004BBAE1 L169349 re-reads subtype, 0=message |
| 1 | string | message_key_or_text | inferred | only subtype 0: sub_4BBAE1 L169354 sub_698270, stringtable lookup sub_5CFDA3(dword_929D68) L169357, dialog sub_46EF40 L169369 |

- pairing：unknown (server push; stage-dependent: lobby intercepts 1/3, other stages base subtype-0 only)
- evidence：CStage/CTitleStage 0x004BDBF5 opcode32 -> vtable+224, then LABEL_14 secondary re-offer L171304-171333 (extractor aggregation, not layout)
- evidence：CLobbyStage case32 L180453-180455 vtable+224 -> CLobbyStage::sub_4C5CD4 0x004C5CD4 L178345-178396
- evidence：base CStage::sub_4BBAE1 0x004BBAE1 L169336-169376
- open：subtype values other than 0/1/3 are ignored by both handlers; server-side meaning unknown
- open：whether string is a stringtable key or literal text (lookup suggests key)

### recv_tcp 34 — nc_block_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | result_code | proved | sub_55B6DB 0x0055B6DB L311161 code-1 chain: 1=NCNotExistUser L311408, 2=NCPWNotMatch L311371, 3=NCBlackByFail L311334, 4=NCBlockByWarning L311297, 5=NCBlockByParentAuthen L311260, 6=NCStolenSSN L311223, 7=NCFailed L311186; 0/other=no dialog |

- pairing：unknown (only CExchangeStage dispatch found; request side not identified)
- evidence：CExchangeStage 0x0055C714 L312107-312109 -> sub_55B6DB(a2,i); packet via *(a1+108) L311161
- evidence：delegate sub_55B6DB 0x0055B6DB L311118-311445, dialog sub_46EF40 per code
- open：what NC operation this answers (login/auth block?) and why only exchange stage handles it
- open：code 0 meaning (silent success?) unproved

### recv_tcp 48 — shop_server_redirect [inferred; name inferred; suggested 04-shop]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | success_flag | inferred | sub_529E8D 0x00529E8D L269686; 0=CannotConnectToShopServer dialog only, no further reads L269758-269787 |
| 1 | u8 | unknown_discarded | unknown | only if flag!=0: L269688 sub_6974B0 discarded |
| 2 | u32 | unknown_discarded | unknown | only if flag!=0: L269689 sub_697580 discarded |
| 3 | u32 | shop_server_ipv4 | proved | L269690 hostlong passed to connect sub_5AA410(dword_929D6C,hostlong,hostshort) L269694 |
| 4 | u16 | shop_server_port | proved | L269691 hostshort, same connect call L269694; zero ip/port = error dialog L269727-269756 |

- pairing：shop-server connect redirect (client reconnects to given ip:port); request side is shop entry flow, exact send not pinned here
- evidence：vtable+228 chains: CChattingStage L164063-164065, CSessionStage L165426-165428, CLobbyStage L180437-180439, CPrepareStage L196978-196981
- evidence：CLobbyStage::sub_4C1314 0x004C1314 L174338 -> CStage::sub_4B9CED 0x004B9CED L167517 -> sub_529E8D((_DWORD*)dword_92E6F4,pkt)
- evidence：delegate sub_529E8D 0x00529E8D L269662-269794; extractor now follows the 4-hop chain (was empty-read)
- open：discarded u8/u32 before ip:port unknown (maybe server id / channel)
- open：byte order of ipv4 as stored by server (hostlong naming is IDA's)

### recv_tcp 78 — slot_table_update_78 [inferred; name inferred; suggested 04-shop]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u32 | entry_count | proved | sub_5935DC 0x005935DC L361935 count; loop L361941-361954; table reset to 12 entries L361938 sub_59331B(v,0xC) |
| 1 | u8 | slot_index | proved | per entry L361945; entry stride 28 bytes at index*28 L361947 |
| 2 | u32 | entry_value | unknown | per entry L361948 stored entry+0; meaning unknown |
| 3 | string | entry_text | unknown | per entry L361949-361951 sub_698290 stored entry+4 (std::string); meaning unknown |

- pairing：unknown (also embedded in larger handlers sub_54466F L291891 / L293740 after other reads; standalone opcode78 via sub_4B990D)
- evidence：CStage/CTitleStage opcode78 L171191 -> sub_4B990D 0x004B990D L167307 -> sub_5935DC(p_n4,pkt)
- evidence：delegate sub_5935DC 0x005935DC L361918-361956; p_n4 singleton getter sub_46D76C L103062
- open：identity of p_n4 object / 12-slot table (userinfo/shop guess unproved)
- open：entry_value/entry_text semantics; index >=12 would write out of the 12-entry table (server must bound it)

### recv_tcp 226 — zzang_notify [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | notify_flag | inferred | sub_4A83B3 0x004A83B3 L152186; 0=vtable+244 handler(this,name) L152211, !=0=CNotifyZzangDlg L152194 |
| 1 | string | user_id_or_name | inferred | L152187 sub_698270; stored sub_4372D5(this+60) L152189 and shown in dialog L152200-152202 |
| 2 | u32 | count_or_duration | inferred | L152188 sub_697580; clamped >=1 L152196-152197; stored dlg+1416 via sub_47E26D 0x0047E26D L116383 |

- pairing：unknown (zzang social push in CChatStage)
- evidence：CChatStage 0x004B0A63 L159284-159286 -> sub_4A83B3 0x004A83B3 L152171-152216
- evidence：CNotifyZzangDlg ctor L152194, dialog result 3 stores j[2012] L152203-152204
- open：exact meaning of u32 (zzang count vs duration) and flag values >1
- open：vtable+244 handler identity for flag 0

### recv_tcp 227 — change_zzang_id_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | error_flag | inferred | sub_4A7C9F 0x004A7C9F L151870; 0=return silently (success), !=0=CantChangeZzangId dialog L151878-151898 |

- pairing：response to zzang-id change request (send side not in gapfill set)
- evidence：CChatStage L159287-159289 -> sub_4A7C9F 0x004A7C9F L151860-151901
- open：whether 0 is success or no-op; error values >1 unmapped

### recv_tcp 228 — pm_changed_ongamenet_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | error_flag | inferred | sub_4A7DA0 0x004A7DA0 L151922; 0=PmChangedOngameNet L151960, !=0=DbErrOrNotExistId L151931 |
| 1 | string | target_id | inferred | L151925 sub_698270; %s argument of both messages L151945/L151974 |

- pairing：response to PM (zzang mark) change request
- evidence：CChatStage L159290-159292 -> sub_4A7DA0 0x004A7DA0 L151903-151990
- open：PM expansion / exact operation distinction vs 229/230 beyond message keys

### recv_tcp 229 — pm_changed_normal_from_zzang_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | error_flag | inferred | sub_4A7F72 0x004A7F72 L152011; 0=PmChangedNormalFromZzang L152049, !=0=DbErrOrNotExistId L152020 |
| 1 | string | target_id | inferred | L152014 sub_698270; %s argument L152034/L152063 |

- pairing：response to PM change request
- evidence：CChatStage L159293-159295 -> sub_4A7F72 0x004A7F72 L151992-152079
- open：exact operation distinction vs 228/230 beyond message keys

### recv_tcp 230 — pm_changed_normal_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | error_flag | inferred | sub_4A8144 0x004A8144 L152100; 0=PmChangedNormal L152138, !=0=NotHaveMark L152109 |
| 1 | string | target_id | inferred | L152103 sub_698270; %s argument L152123/L152152 |

- pairing：response to PM change request
- evidence：CChatStage L159296-159298 -> sub_4A8144 0x004A8144 L152081-152169
- open：exact operation distinction vs 228/229 beyond message keys

### recv_tcp 233 — school_zzang_give_take_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | string | target_id | inferred | sub_4A8CBB 0x004A8CBB L152709 sub_698270; first %s of result messages |
| 1 | u8 | result_code | proved | L152710; 0=SchoolZzangNonexistentId L152719, 1=AlreadyHas L152750, 2=DoesntHave L152784, 3=GiveSuccess L152818, 4=TakeSuccess L152852, 5=GiveFail L152886, 6=TakeFail L152919; other=no message |
| 2 | u8 | zzang_type | inferred | L152711; sub_4A8B52 0x004A8B52 L152589 maps 1/2/4 to legacy-encoded names, else empty; second %s |

- pairing：response to school-zzang give/take request
- evidence：CChatStage L159298 -> sub_4A8CBB 0x004A8CBB L152657-152960
- open：zzang_type names are legacy-encoded strings in export (1/2/4 only)
- open：give vs take request distinction is in result code, not a separate field

### recv_tcp 234 — user_state_update_by_name_234 [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | string | target_id_or_name | inferred | sub_4A84B5 0x004A84B5 L152231 sub_698270; matched against objects j[153..160] by name sub_460316 L152233-152240 |
| 1 | u32 | value_low_byte | unknown | L152232 sub_697580 truncated to char v1; sub_4A43F7 0x004A43F7 L148225 setter sub_437FB8(obj+45,v1); meaning unknown |

- pairing：unknown (social/user state push in CChatStage)
- evidence：CChatStage L159277-159279 -> sub_4A84B5 0x004A84B5 L152218-152246
- open：what state byte is set on the matched object; why u32 on wire for a byte value
- open：identity of j[153..160] objects

### recv_tcp 250 — couple_list_anniversary [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_count | proved | sub_5BBF91 0x005BBF91 L400229 count; loop L400236-400284 |
| 1 | u8 | present_flag | inferred | per slot L400238; 0=skip level/name, !=0=read them L400240-400255 |
| 2 | u8 | couple_level_or_grade | inferred | only present: L400242, clamped 1..6 L400244-400247, stored slot + global byte table L400253 |
| 3 | string | partner_name | inferred | only present: L400248 sub_698290 stored slot string L400250 |
| 4 | u16 | anniversary_value | inferred | per slot only if feature sub_5CEA88(30): L400258-400261; 0=no dialog; passed to CCoupleAnniversaryCongratulateDlg via sub_5BC41C L400272 |
| 5 | string | anniversary_message | inferred | only feature30 and anniversary_value!=0: L400270 sub_698290 |

- pairing：couple state push; related sends 304-306 (inferred cluster, now dialog-proved couple family)
- evidence：CStage/CTitleStage L171047-171049 -> sub_5BBF91 0x005BBF91 L400205-400287
- evidence：CCoupleAnniversaryCongratulateDlg ctor L400267
- open：feature-30 gate is client-side: server layout depends on enabled feature set
- open：anniversary u16 unit (days?) and level/grade exact meaning

### recv_tcp 251 — couple_proposal_incoming [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BAA90 0x005BAA90 L399109; 60-byte entry at this+60*slot L399121, stored entry+20 L399125 |
| 1 | string | proposer_name | inferred | L399110 sub_698290 stored entry+24 L399126; CCoupleProposeMsgDlg built from entry L398611 |
| 2 | string | message_or_second_name | unknown | L399112 sub_698290 stored entry+48 L399127; dialog use not pinned |
| 3 | u8 | unknown_flag | unknown | L399114 stored entry+72 L399128 |

- pairing：answered by send 305 couple_proposal_response(slot, accept); auto-reject send305(slot,0) if sub_59EB02 L399115-399118
- evidence：CStage/CTitleStage L171050-171052 -> sub_5BAA90 0x005BAA90 L399099-399139
- evidence：sub_5BA046 0x005BA046 L398605-398617 shows CCoupleProposeMsgDlg unless stage 13
- open：second string and trailing u8 semantics
- open：sub_59EB02 auto-reject condition meaning

### recv_tcp 252 — couple_propose_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BBD3E 0x005BBD3E L400069; indexes slot arrays L400078-400086 |
| 1 | u8 | result_code | proved | L400070; 12=success/store L400075, else dialog sub_5BAE51 0x005BAE51 L399361 switch: 1 SystemChecking,3 CanNotPropose,4 InvalidID,5 CanNotProposeSelf,6/8 NotSameChennel,7 AlreadyCouple,9 CoupleRingNeeded,10 CanNotCoupleCouple,11 CanNotProposeCouple,13 SystemError,14 ProposeRejected,15 SystemError2,16 ChangeCoupleGrade |
| 2 | string | name_a | inferred | L400071 sub_698290; stored slot string on success L400085, dialog %s otherwise |
| 3 | string | name_b | unknown | L400073 sub_698290; stored second slot string on success L400086 |
| 4 | u8 | couple_level_or_grade | inferred | only result==12: L400077, clamped 1..6 L400080-400083 |

- pairing：result of couple proposal (send side propose request not in gapfill set; cf. recv251/send305)
- evidence：CStage/CTitleStage L171053-171055 -> sub_5BBD3E 0x005BBD3E L400054-400119
- evidence：stage-13 branch stores result+name instead of dialog L400100-400104
- open：result 2 is not in sub_5BAE51 switch (handled by recv253 shape); codes 0/17+ unmapped
- open：name_a/name_b roles

### recv_tcp 253 — couple_result_notice [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BBAA7 0x005BBAA7 L399927; indexes slot arrays L399935-399942 |
| 1 | u8 | result_code | inferred | L399928; 2=clear slot (this[slot+2]=1, sub_5BA1CC 0x005BA1CC L398673-398679 clears name/level) L399931-399936, else same sub_5BAE51 dialog table as recv252 L399949 |
| 2 | string | name | inferred | L399929 sub_698290; dialog/stored name L399942-399949 |

- pairing：couple result/notice variant of recv252 (no second string/level)
- evidence：CStage/CTitleStage L171056-171058 -> sub_5BBAA7 0x005BBAA7 L399912-399955
- open：why two result shapes (252 vs 253) and which request each answers
- open：result 2 exact meaning beyond slot clear

### recv_tcp 254 — couple_leave_notice [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BC155 0x005BC155 L400294; stage13: slot state=2 L400296, else sub_5BBB54 0x005BBB54 L399990 LeaveCouple2 dialog + slot clear |

- pairing：counterpart notice to send 306 leave_couple (inferred)
- evidence：CStage/CTitleStage L171059-171061 -> sub_5BC155 0x005BC155 L400289-400299
- open：whether sender also receives 254 or only the partner

### recv_tcp 267 — user_search_result [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | success_flag | inferred | CChatStage segment L159342: 0=DbErrOrNotExistId dialog, !=0=read count |
| 1 | u32 | result_count | proved | only success: L159345 sub_697580; 0=NoSearchResult dialog; >0=CGameIdListDlg + sub_465521 |
| 2 | string | search_title_or_query | unknown | only count>0: sub_465521 0x00465521 L96511 sub_698290 stored dlg+1240; role not pinned |
| 3 | string[result_count] | result_ids | inferred | sub_465521 L96520-96530 loop count strings stored dlg list (count clamped to 1024 L96509-96510); CGameIdListDlg shown L159350-159352 |

- pairing：response to user-id search request (send side not in gapfill set)
- evidence：CChatStage 0x004B0A63 segment L159342-159414 (phase-1 segment aggregated the dialog branches)
- evidence：delegate sub_465521 0x00465521 L96495-96543 (count passed as argument, not read there)
- open：first string role (query echo vs title)
- open：count>1024: client reads only 1024 strings, leaving cursor mid-packet (server must bound)

### send_tcp 69 — cache_miss_request_69 [inferred; name inferred; suggested 04-shop]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u32 | cache_key_id | inferred | sub_4A0321 0x004A0321 L144387-144389 send69 u32(a2) only on cache miss sub_49F796 L144384-144385, then insert sub_4A02E9 L144391; caller sub_4A0389 0x004A0389 L144409-144420 TTL 600000ms L144419 |

- pairing：inferred response recv 65 (sub_4A03EB delegate fills same cache, key at obj+8 L144433)
- evidence：caller sub_4A0321 0x004A0321 L144374-144395; cache lookup sub_4A0389 L144398-144423
- open：what entity the u32 key identifies (shop suggestion unproved)
- open：recv65 pairing is cache-join inference, not proved

### send_tcp 74 — item_category_toggle_74 [unknown; name inferred; suggested 06-misc]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | category_or_slot | unknown | sub_5ED25A 0x005ED25A L444781 u8(a1); callers pass a byte field this[28166] L284032 / *(this+59876) L292170 |
| 1 | u8 | enable_flag | inferred | L444782 u8(a2); 1 from item type-9 branch sub_44525F(obj+20)==9 L284032/L359084/L364209, 0 from shop-stage init L292170 |

- pairing：unknown
- evidence：caller sub_5ED25A 0x005ED25A L444773-444786; call sites L284032, L292170, L359084, L364209
- open：purpose of the toggle (premium/item activation guess only); first u8 domain unknown

### send_tcp 78 — same_channel_reselect_signal [inferred; name inferred; suggested 01-login]

欄位：無（empty payload，caller/delegate 本體證明）。

- pairing：stage transition: recv99 u16==11 triggers it (sub_4B9D81 L167562); also direct stage-11 entries sub_5AAA5C(...,11)+sub_5AA580 e.g. L159915
- evidence：caller sub_5AA580 0x005AA580 L383662-383674: session state reset sub_5A77C7(j) L383668 then empty send78 L383669
- evidence：many call sites (L159915, L160656, L161360, L167562, ...) all after stage-11 transition
- open：exact server expectation (channel reselect vs lobby re-entry) inferred from family01/06 joins

### send_tcp 296 — unknown_signal_296 [unknown; name unknown; suggested 06-misc]

欄位：無（empty payload，caller/delegate 本體證明）。

- pairing：unknown
- evidence：caller sub_4A49D8 0x004A49D8 L148536-148547 empty send296; sole caller lobby init L181699 gated !sub_59DC48() && sub_59DC29(), next to send311 caller L181694
- open：purpose unknown; SMS cluster adjacency (297-300) is not evidence of function
- open：gate functions sub_59DC48/sub_59DC29 meaning unknown

### send_tcp 304 — couple_message [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BA82D 0x005BA82D L398993 u8(a2); stored name at this+15*slot+6 L398997 |
| 1 | string | partner_name | inferred | L398994 str(a3); caller passes dlg name field this+356 L401479 and stores it per slot |
| 2 | string | message_text | inferred | L398995 str(a4); caller input text, InputCoupleMessage/CurseWarningCoupleMessage checks L401446-401487 |

- pairing：couple message to partner slot; delivery side likely recv250/252 family (unproved)
- evidence：caller sub_5BA82D 0x005BA82D L398985-399000; UI caller L401479
- open：whether partner_name is redundant routing or display name
- open：receiving opcode for the message unproved

### send_tcp 305 — couple_proposal_response [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5B9FD6 0x005B9FD6 L398598 u8(a2); recv251 auto-reject passes its slot L399117 |
| 1 | u8 | accept_flag | proved | L398599 u8(a3); CCoupleProposeMsgDlg button 10000->1, 10001->0 via sub_5BDD63 L401697/L401709-401716; auto-reject passes 0 L399117 |

- pairing：answers recv 251 couple_proposal_incoming
- evidence：caller sub_5B9FD6 0x005B9FD6 L398583-398603; dialog CCoupleProposeMsgDlg::sub_5BDD85 L401709-401716
- open：accept side effects on server (couple creation) not visible statically

### send_tcp 306 — leave_couple [inferred; name inferred; suggested 05-chat]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | slot_index | proved | sub_5BA899 0x005BA899 L399028 u8(n2); slot cleared sub_5BA1CC L399072, name lookup sub_5BA251 L399048 |

- pairing：counterpart notice recv 254 couple_leave_notice (inferred)
- evidence：caller sub_5BA899 0x005BA899 L399002-399097 LeaveCouple message L399035; CoupleDivorce confirm caller L288339
- open：whether server replies to sender or only notifies partner (recv254)

### send_tcp 311 — unknown_signal_311 [unknown; name unknown; suggested 06-misc]

欄位：無（empty payload，caller/delegate 本體證明）。

- pairing：unknown
- evidence：caller sub_4A4A0F 0x004A4A0F L148549-148564 empty send311 once-flag this+2491 L148555-148560; sole caller lobby init L181694 on dword_92DBEC
- open：purpose unknown; once-per-session lobby-init signal, adjacent send296 gate differs

### send_tcp 323 — select_user_323 [inferred; name inferred; suggested 06-misc]

| # | type | field | confidence | evidence (VA+line) |
|---|---|---|---|---|
| 0 | u8 | user_index | inferred | sub_4BAC7B 0x004BAC7B L168596 u8(v4); -1 opens CSelectUserDlg sub_4B9956 0x004B9956 L167342, stored j[1750] L168593, stage gates L168574-168590 |
| 1 | u8 | global_flag | unknown | L168597 u8(dword_929C70[2]); global object field, meaning unknown |

- pairing：unknown (user selection in lobby/global-button flow)
- evidence：caller sub_4BAC7B 0x004BAC7B L168561-168605; callers CGlobalButtonDlg case8 L100905, lobby L174267/L191805
- open：what selecting the user requests from server; dword_929C70[2] semantics
- open：legacy-encoded dialog string L168580 undeciphered

機器可讀：`analysis/semantics_07_coordinator_gapfill.json`（schema 不變）。Extractor 差異與 empty-read 統計：`evidence/semantics-07-gapfill.md`。
