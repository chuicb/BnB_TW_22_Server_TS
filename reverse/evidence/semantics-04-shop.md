# Evidence — 04 shop/avatar/inventory

## 證據來源與可稽核性
- 唯一來源：CA.exe 與 CA.exe_0_y06j.c 靜態分析；每欄位 VA+行號見 docs/families/04-shop-avatar-inventory.md 表與 analysis/semantics_04_shop.json 的 evidence/evidence_refs。
- 量化：119 條目（send 58、recv 61）、321 欄位條目；name inferred 89/unknown 30/proved 0；semantic proved 25/inferred 81/unknown 13；field proved 81/inferred 110/unknown 130。
- Phase-1 analysis/s2c_packets.json 與 docs/04 僅作索引：dispatch 算術鏈、delegate 重置 cursor a2[7]=0 重讀 opcode、共用 parser 前綴欄位使抽取會漏欄/併字串；本家族結論皆回 C 匯出函式本體驗證。

## 關鍵證據鏈
- 三表：recv14/224 版本（sub_546C6B L293720-L293740 序 fx/string/package）→ send276/278/281 空請求 → recv193/200/210 SmartStream（dispatch L171105/L171005/L171020；delegate sub_4B95B0/4B95F7/4B966A L167087/L167101/L167139）→ parser sub_593FF6/594136/59426D 寫三個 .ini cache。
- ShopItem ID/category/路徑名/flags：lookup sub_597E6F L366091、名稱比對 sub_597E9B L366103、分類 bit 測試 sub_593CA5 L362351、回售 /2 sub_58BFE0 L355737、期限 8760 L355735。
- 購買/送禮：builder sub_58EAEF L358013、helper sub_58B130 L354772、cat36 string sub_58C84B L356149、cat38 u32 L358044、cat35 send309 sub_58B871 L355196、送禮 sub_52C5A2 L272282 與 code4 echo sub_58EBFE L358513（phase 旗標 proved）。
- 背包/avatar：inventory sub_594ECF L363342（OLE date L363361）、recv194 sub_595272 L363527、recv196 sub_597040 L365137、avatar sub_49D0A6 L141027、裝備 dirty list sub_5816F4 L344006（backpatch count）。
- 優惠券/扭蛋/籃子：send280 驗證 sub_492B09 L132716、recv204 sub_53A6F1 L283810、send307 CGachaponDlg::sub_5C3330 L406717、recv257 sub_5C23DB L405798（count-1 L405837）、recv255 sub_53BBD8 L284891（固定4對）、動態 ShopItem sub_5915C1 L360107。
- UserMarket：stage dispatch sub_574380 L331698、清單 sub_570D2A L329088、i16 負錯誤碼 sub_572AB2 L330443、結果 sub_5734F0/5736F5/57388F/573991、async 通知 sub_539A17/539C8B/572277。
- Exchange：dispatch sub_55C714 L311996、stock sub_55D805 L313039、共用狀態 sub_559DCC L309884（條件佈局未全解）。
- 貨幣：recv198 sub_53885C L282334（status0 重送 send269）、recv212 金額入帳 sub_546D3F L293855、recv214 Lucci 入帳 sub_5396F0 L283111、setter clamp sub_5ED522 L444985。

## 靜態上限與疑慮
- 無 RTTI packet 名；所有 name 為語意標籤。Server 權威規則（定價/機率/稅費/驗證/持久化）靜態不可證。
- Feature 旗標改變 wire 佈局；recv262 index 無 bounds check；讀後丟棄欄位與 recv188 全記錄日期更新是實作易錯點。
- 未來升級證據（非前置）：封包擷取、三表實檔、pack 樣本、相關 DLL、其他版本 client。
