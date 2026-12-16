# Evidence — semantics-08 variants

來源：`CA.exe` + `CA.exe_0_y06j.c`（714,339 行）靜態分析。行號為 C 匯出行號。

## 更正既有文件的證據

- send148 subtype 0–7（非 1–4）：建包 `sub_4EAB99` VA0x004EAB99 L210551-L210575；callers subtype0 L54916/L54953/L216738、1 L211972、2 L212183、3 L212352、4 L210863、5 L70080 起、6 L236522、7 L70097 起。語意為 NACK：1–4 皆在 recv138/140/141/142 驗證失敗時觸發。
- recv144 variant3：讀 u8 後 vtable+204 + `sub_4F18E1(...,4)`（L216984-L216988, L217107-L217109），非舊摘要的「u8+報告95」。
- recv144 variant12：本機 predicate 成立時直接讀 u32、無 flag byte（L217074-L217096, L217120-L217133）；variant15：flag u8 僅 predicate 成立時讀（短路，L217110-L217134）。
- send73 = count+grade list：`sub_4BABFF` VA0x004BABFF L168525、`sub_54728B` VA0x0054728B L294043；helper 與 join room 相同。exchange ask 為 send70（L154851, L158335, L158477）。
- send117 subtype 4–7 sites L255251/L255102/L255903/L255933（舊表只列 0,1,2,8,9,10）；subtype3 無 site。
- send119 逐 subtype：0 L261662、1 L261594、2 L261612（id 只寫 u16）、3 L261485、4 L261573。
- recv120 subtype9 第二欄 u16（L154078-L154093），與 2/5/7/8 的 u8 不同。
- recv126 prefix + 同 delegate：`sub_55C14B` VA0x0055C14B L311708；delegate `sub_559DCC` VA0x00559DCC L309884，switch L309960，subtype1–18。
- Timebomb state 物件順序：ctor L237456 起（0 Nondetermined/1 Determining/2 RouletteStopping/3 Determined）；deserializer `PTimebombServer::sub_4379BA` VA0x004379BA L53821；send146 subtype3 helper `sub_50977F` VA0x0050977F L237129 無 caller。
- Peek primitive `sub_696670` VA0x00696670 L595661（offset 讀不前進）；PE vtable 實讀確認 Pudadak/Seal/Rabbit handler 同為 primary vtable+48；外層 opcode 未證明。SealMon `sub_51CAEF` VA0x0051CAEF L256222 offset 讀不消費 cursor。
- send113 未觀測 variant 5/8/10/13：17 個 send sites 全掃（variant 0,1,2,3,4,6,7,9,11,12,14,15）；recv144 handler `sub_4F267E` VA0x004F267E L216890 起，16 variant 全處理。

## 掃描範圍

570 semantics entries 全掃（discriminator 欄位名、條件型別、多 entry 同 opcode、首欄整數型別），mandatory 家族與 recv120/exchange/send117-119/peek 直接深讀 C 匯出；B/C/D/F 次要家族引用既有 family docs/evidence 的 VA+行號並在 variants.json 逐條標 evidence。

## 產出統計

- 家族 86、subtype 條目 311、類別 {'A_subcommand_shape': 20, 'B_result_state_code': 53, 'E_peek_second_layer': 3, 'D_packed_mask': 4, 'C_context_variant': 3, 'F_polymorphic_delegate': 3}、欄位 unknown 140/365 = 38.4%。
