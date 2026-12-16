# 04 商店 / Avatar / Inventory / Item / Character / 貨幣 / 禮物 / 優惠券

> 來源：`~/workspace/user/files/CA.exe` 與 `CA.exe_0_y06j.c`（714,339 行；行號皆指此檔）。
> 方法：只用現有檔案靜態分析（call graph/xref、RTTI/字串、send UI、recv 讀後寫入物件/UI、三表對應、配對與狀態機）。不寫 Server、不萃取素材。
> **信心定義**：`proved`=靜態證據直接證明（讀寫序列、lookup、UI 字串、數值使用）；`inferred`=多點交叉但仍有替代解釋；`unknown`=只有結構或位置證據。
> **重要**：本家族**沒有任何 RTTI 證明的原始 packet 名稱**（全域僅 recv70 `PUserInfoResult`、recv183 `PTimebombServer`、send146 `PTimebombClient`）。下表 name 全是語意標籤，name_confidence 因此最高只到 inferred。相同數字 opcode 在 send/recv 方向**不代表同義**（例 send270=買道具，recv270=UserMarket 數值）。

## 量化（不可灌水）

- 條目總數 **119**（send 58、recv 61），欄位條目 321。
- name_confidence：inferred 89、unknown 30、proved 0。
- semantic_confidence：proved 25、inferred 81、unknown 13。
- field confidence：proved 81、inferred 110、unknown 130。
- 邊界：含商店、背包、裝備 avatar、角色/MyPage、貨幣、禮物、優惠券、扭蛋/籃子、UserMarket、exchange（道具/Lucci 轉移）。相鄰但排除/僅交叉引用：recv70 `PUserInfoResult`（登入/使用者資訊家族，含角色/貨幣相鄰欄位）、send284 Nexon Club 註冊、recv116（shop stage 讀 u8 設旗標、其他 stage 為 chief/ban）、send316-318 已納入但語意未明、send337 僅 UpdateFxItem 站點相鄰。

## 流程（Mermaid）

```mermaid
flowchart TD
  A[recv14/224 三表版本+貨幣] -->|版本不符| B[send276 fxstock / 278 stringtable / 281 packagemap]
  B --> C[recv193 fxstock / 200 stringtable / 210 packagemap SmartStream]
  C --> D[寫 cache fxstock.ini/stringtable.ini/packagemap.ini 重建商店清單]
  E[大廳 send261] --> F[recv261 連商店結果 u8]
  F --> G[商店 send269 餘額查詢] --> H[recv198 餘額]
  G --> I[send270/309 購買] --> J[recv199 結果碼+OLE到期日]
  K[send279 送禮 phase0] --> L[recv199 code4 確認] --> M[send279 phase1 回送] --> N[recv199/238 送達] --> O[send310 ack]
  P[send280 優惠券] --> Q[recv204 獎品+到期日]
  R[send271 刪除] --> S[recv202]
  T[send283 回售] --> U[recv212 金額入帳]
  V[send273 裝備變更 dirty list + 274/275 文字] --> W[recv194 背包 / 196 deco文字 / 220-221 avatar]
  X[send307 扭蛋] --> Y[recv257/255 動態ShopItem+獎品對]
  Z[send321/325/328 市場] --> AA[recv272/275 清單]
  AB[send326 登錄/327 停售/329 換Lucci/330 購買] --> AC[recv273/274/276/277 i16結果碼]
  AC -.async.-> AD[recv278 過期 / 279 售出 / 280 清理]
  AE[send94/95/100 exchange] --> AF[recv115/126/127/128 狀態與stock]
```

## 配對表（證據強度）

| 請求 | 回應 | 證據 |
|---|---|---|
| send276/278/281（空） | recv193/200/210 | 版本觸發 sub_594353/59449A/5943FB；dispatch L171105/L171005/L171020；parser sub_593FF6/594136/59426D。**proved 結構** |
| send261（空） | recv261 u8 | CannotConnectToShopServer sub_52A129 L269817-L269833 |
| send269 u8 | recv198 | 商店進入/重試/買後刷新；recv198 status0 重送269 |
| send270/309 | recv199 | 共用 parser sub_58EBFE；category 條件尾欄 |
| send279 phase0 | recv199 code4 → send279 phase1 → recv199/238 | 回送欄位逐一 echo，phase 旗標 proved |
| send271 / 283 / 280 | recv202 / 212 / 204 | UI 字串與結果處理 |
| send273/274/275 | 無直接 ack；recv194/196/220/221 刷新 | 靜態未見 ack handler，不可假設有 |
| send307 | recv257（籃子）/255（商店） | 動態 ShopItem SmartStream；255 固定4對、257 count-1 對 |
| send308/313/314/312/315 | recv258/259 | 籃子清單刷新，精確對應 inferred |
| send321/325/328 | recv270/271/272/275 | UserMarket stage dispatch sub_574380 |
| send326/327/329/330 | recv273/274/276/277 | i16 結果碼、成功 UI、清單刷新 |
| send94/95/100 | recv73/114/115/126/127/128/130 | exchange stage dispatch sub_55C714；條件佈局未全解 |
| send65/292、68/289/290/293 | recv71/221/262（inferred） | MyPage/avatar 查詢多變體，未能一一對應 |

## 核心物件與三表

### ShopItem（fxstock，recv193）
- 解析 sub_593FF6 VA0x00593FF6 L362410-L362481：SmartStream `u16 count` + 記錄；每筆配置 0x188=392 bytes，sub_588ED2 VA0x00588ED2 L351770-L351846 讀欄、sub_5891E4 L351925 包裝；以 +8 為 map key；寫 cache `fxstock.ini` L362442。
- 欄位序列（SmartStream 內部格式，非 packet primitive）：u32→+8 **ShopItem ID proved**（lookup sub_597E6F VA0x00597E6F L366091）；u8→+20 **category proved**（switch 使用）；string→+32 **內部道具/路徑名 proved**（sub_597E9B L366103 比對 "Item/ItemSpeaker"）；u16→+80 unknown；u16→+92 unknown；u32→+104 linked/related ShopItem ID inferred（反覆 lookup）；u32→+116 unknown（category100 時作 Lucci 量）；string→+128 顯示名或 icon 路徑 inferred；u32→+152 **價格/價值 inferred 強**（回售顯示 /2，sub_58BFE0 L355737-L355758）；u32→+164 unknown；u16→+176 unknown；u8→+188 unknown；u16→+200 unknown；u16→+212 期限 inferred（回售資格 `<=0 || >8760`，8760=小時/年，L355735）；u16→+224 unknown；u32→+236 unknown（複製到 +356，send288 上報）；u8→+248 unknown；u8→+260 付款/貨幣型 inferred（送禮流程查 0/1 與 Lucci/cash 餘額 sub_52C5A2 L272395）；u32→+272 unknown；u16→+284 unknown；u32→+296 **flags bitfield proved**（bit0/2/3/5、0x40/0x100/0x200 分類 sub_593CA5 L362351-L362390）。
- 衍生：+308/+320 分類（sub_588733 L351305、sub_588833 L351379）、+356=+236、+380/+384 有效/icon 狀態。
- category 已證/強推：3 文字 deco、9 premium、13 背包/欄位擴充、16 角色相關、17 WP、20/32/33/2 avatar/deco 群、35 Nexon pass 特殊購買（send309）、36 使用者稱號（send270 附 string）、38 期限變更器（附目標 u32）、100 Lucci、101 Exp。值域至少 1-38、100、101。
- 動態 ShopItem：sub_5915C1 L360107-L360151 從 SmartStream 解析單筆、配合成高 ID（自 0x7FFFFFFF 遞減）插入 map；recv255/257 獎品用。

### stringtable（recv200）/ packagemap（recv210）
- stringtable sub_594136 L362483-L362541：u16 count；每筆 u32 id + string text；寫 `stringtable.ini` L362530。程式中 "BuyItem" 等是 lookup key，不是 wire 文字。
- packagemap sub_59426D L362543-L362586：u16 count；每筆 4×u32（sub_5886A9 L351285），首 u32 為 key；寫 `packagemap.ini` L362578。推論 package ID→組件/相關 ID，三個尾欄角色 unknown。

### Inventory 記錄（recv194/188）
- sub_594ECF VA0x00594ECF L363342-L363368：u32 shopItemId（proved，lookup L363567）→+0；u8 equipSlot/category→+84 inferred；u32 quantity/instance→+96 unknown；string customText→+108 inferred；bytes[8] OLE date 到期→+144 **proved 型別**（VariantTimeToSystemTime L363361）；u32→+176 unknown；u8→+200 unknown（市場過期時清 0，recv278 L283252）。記錄 212 bytes；每角色 inventory stride 69,976 bytes；recv194 重建 13 組×24 格。
- 注意 offset 混淆：send273 dirty 旗標在記錄 +132，非 +200；variant 包裝每 12 bytes，getter sub_43827E/sub_44525F 隱藏之。

### Avatar context（recv220/221）
- sub_49D0A6 VA0x0049D0A6 L141027-L141085：先 sub_49BE1B L139841：u8 count；重複 u8 slot（≤8 才存）+ u16 deco/avatar code（namespace unknown）；再 i16、u8 角色/性別/型別選擇器、u16 countA + 重複 u32 shopItemId（lookup 分類 sub_49CF2B L140940）、u16 countB + 重複 u32 shopItemId（sub_49D06F L141017）。countA/countB 區別 unknown。建 CGOAvatar、BomberAttr 408*characterId、AutoEmotion/Couple。
- NM 可序列化 avatar（CNMAvatarItemInfo u8+u32 等）與 game packet avatar 是不同結構，不可合併。

## 日期 / signed / 空讀取 / 條件欄位

- **bytes[8] OLE Variant date double**：inventory、recv199 成功、recv204、recv277 皆 VariantTimeToSystemTime 證明。wire 是去混淆後原始 8 bytes，client 以 x86 native double 讀；byte order 推論 little-endian bits，非 BE primitive，Server 必須逐 byte 重現。
- **bytes[16] SYSTEMTIME**：stock 記錄（recv128/211），傳入日期轉換；推論 8×u16 native 序。
- **signed**：UserMarket 結果 i16 負數錯誤碼 proved（-10 InvalidPrice、-11 InvalidUser、-12 FullMarketLucci、-14 InvalidItem、-15 NeedTicket、-21 InvalidSellingItem、-32 InsufficientLucci、-33 ExccedLucci[sic]、-41 InvalidSeller、-42 FullLucciBank、-43 NotEnoughLucci、-45 AlreadySoldOut、-47 AlreadyHaveItem、-48 FullItemBag、其他負數 SystemFailed；sub_572AB2 L330443-L330947）。多數 count 以 u32 primitive 讀但 signed `>0` 檢查（負數視為空/錯誤）。金額 u32 wire、常 signed 比較/減法；無負數 sentinel 證據時不標 i32。
- **空 payload（send 站點證明）**：261、276、278、281、282、285、303（一情境）、308、313、318。recv129、recv261 部分 stage 近空；抽取為空不等於證明空，逐項已查 delegate。
- **讀後丟棄**：recv201 兩 u32、recv202/212 各一 u32、recv214 一 u32、recv103 shop 情境首 u8。Server 仍須送，否則 cursor 錯位；同理 recv188 雖只複製日期，仍須送完整 inventory 記錄。
- **條件欄位**：feature/region 旗標 sub_5CDBF2/sub_5CDBD9/sub_5CEA88 改變 wire 佈局（send271 feature26 string、send279 feature1/64 第三 string 格式、recv198 feature4 尾、recv199 code4 feature1 string、recv14/224 feature23 區塊）。忠實 Server 需 build/region 設定，靜態 binary 不證明 server 端設定。另有 category 條件（send270 cat36/38）與 result 條件（recv199/204/255/257、市場、exchange）。
- **recv199 結果碼**：成功 0/2/22（附 OLE 到期日，依 pending ShopItem category 本地套用：9 premium、100 Lucci 量取 +116、17 WP、13 擴充、20/2/33 avatar/deco、35/38 特殊）；1/5 ErrorBuying、23 ErrorBuying2、11 附 u32 CantBuyExceed2、3 NotRegisteredUser、4 送禮確認附欄、6 附 u32 CantPresentExceed、7 GiftUnderAge、8 NotReadyFunction、12/13 SSNMismatched(2)、14 NexonPassMismatched、15 YouGotFreeItemAlready、16 附 shopItemId CannotPresentFor、17 CannotPresentForLevel、18 ThisMonthAdslLimitOver、20 QuestItemFail、21 CoupleBuyFail、24 ChangeUserTitleFail、19 附 shopItemId 送禮相依失敗（回傳 2 觸發後續流程）。
- **recv204 錯誤字串**（數值對應未全抽）：ErrorCoupon、UsedCoupon、ExpiredCoupon、WrongCouponNo、CantUseCoupon、NotRegisteredUser、CouponNotUsed、CantPresentExceed（附 u16）、CouponSNIsNotExist、CouponNotUsedForSomething、UsedCouponOrHack、InvalidForAWhileCoupon、InvalidIDCoupon、NotYetCoupon、UpdateAlreadyCoupon、UpdateInconsistentIDCoupon、UpdateNotYetCoupon。

## Send 逐 opcode / 欄位

| opcode | name（語意標籤，非原始 enum） | name conf | semantic conf | fields（type name [conf] — evidence） | pairing | open |
|---|---|---|---|---|---|---|
| 21 | ExchangeInviteGeneral | inferred | inferred | 0. `u16` stageOrRoomId [unknown] — CExchangeStage::sub_55AAF0 VA0x0055AAF0 L310624<br>1. `u32` targetOrRoomKey [unknown] — L310626<br>2. `string` targetUserId [inferred] — L310628<br>3. `u8` flag0 [unknown] — L310630 | recv73/114 (adjacent, general channel) | channel/field roles unproved; adjacent to game exchange |
| 65 | ModifyMyInfo | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_5495CD VA0x005495CD L296030<br>1. `string` profileTextA [unknown] — L296036<br>2. `string` profileTextB [unknown] — L296040<br>3. `u8` flagNot4 [unknown] — L296041-L296042<br>4. `string` profileTextC [unknown] — L296044<br>5. `u8` publicFlag [inferred] — L296045; cf recv71 Private/Male/Female<br>6. `string` profileTextD [unknown] — L296047<br>7. `u16` reserved0 [unknown] — L296048<br>8. `string` profileTextE [unknown] — L296050<br>9. `u8` flagE [unknown] — L296051-L296052 | none proved | exact profile field names |
| 66 | UserInfoQueryById | inferred | inferred | 0. `string` userId [inferred] — multiple send sites phase-1 index<br>1. `u8` queryMode [unknown] — phase-1 index | recv66/69/71 by mode (unproved) | mode mapping; family boundary with profile/chat |
| 68 | AvatarInfoQueryById | inferred | inferred | 0. `string` userId [inferred] — sub_53DEEA VA0x0053DEEA L286680-L286682; sub_54ABB7 L296911 | recv221 (inferred) | which recv answers 68 vs 290/293 |
| 71 | AvatarOrUserInfoQuery | unknown | unknown | 0. `u8` queryArg [unknown] — sub_4A63C9 VA0x004A63C9 L150364-L150366 | recv71 (numeric coincidence only) | semantics |
| 73 | CharacterSlotSelect | unknown | unknown | 0. `u8` argA [unknown] — sub_4BABFF L168540; sub_54728B L294058<br>1. `u8` argB [unknown] — L168548/L294065 | none proved | semantics |
| 82 | StageSessionAck | inferred | inferred | 0. `u16` stageOrSessionId [unknown] — sub_536E2E L280916-L280920<br>1. `u32` sessionKey [unknown] — L280920 | recv99 (inferred) | field roles; not shop-item data |
| 89 | CurrencyOrCharacterValueQuery | unknown | unknown | 0. `u8` argA [unknown] — chat/prepare send sites<br>1. `u8` argB [unknown] — chat/prepare send sites | recv89 (inferred) | semantics |
| 94 | ExchangeInviteByName | inferred | inferred | 0. `string` userIdOrRoomName [inferred] — sub_55AAF0 L310790-L310792 | recv73/114/126 | exact target namespace |
| 95 | ExchangePutItem | inferred | inferred | 0. `u8` characterOrSlotA [unknown] — CExchangeStage::sub_557C57 VA0x00557C57 L308213-L308258<br>1. `u8` slotB [unknown] — L308240s<br>2. `u8` slotC [unknown] — category3 gate L308233<br>3. `u16` quantityOrItemIndex [unknown] — L308250s | recv115/128 | field roles |
| 100 | ExchangeAction | inferred | inferred | 0. `u8` action [inferred] — sub_558142 VA0x00558142 L308483-L308499<br>1. `conditional:stockOffer` offerBlobIfAction3 [unknown] — helper sub_55CF70 L308495 | recv126/127 | action enum; sub_55CF70 layout not fully traced |
| 101 | ExchangeText | unknown | unknown | 0. `string` textOrUserId [unknown] — sub_55B5B0 VA0x0055B5B0 L311056-L311071 | none proved | chat/password/id? |
| 103 | SetMainCharacter | inferred | inferred | 0. `u8` characterIndex [inferred] — CMyPageDialog::sub_54467A L291908-L291913<br>1. `u8` value [unknown] — sub_5ED23E L291910 | recv103 | second value |
| 106 | AvatarRefreshRequest | unknown | unknown | （空 payload） | recv220/221 (guessed) | caller may be vtable; semantics unknown |
| 261 | EnterShopServerRequest | inferred | inferred | （空 payload） | recv261 | empty payload proved at site; name inferred |
| 269 | CurrencyBalanceQuery | inferred | inferred | 0. `u8` balanceKindOrRefreshFlag [unknown] — sub_536555 L280326 flag1; sub_589DB9 L353391 flag0 | recv198 | flag 0/1 = cash/Lucci or refresh mode? |
| 270 | BuyItem | inferred | proved | 0. `u32` shopItemId [proved] — sub_58B130 VA0x0058B130 L354772-L354781; ShopItem+8<br>1. `u32` existingInventoryOrTargetId [inferred] — sub_58AF54 L354659-L354681<br>2. `conditional:u32` periodChangerTargetId_cat38 [inferred] — sub_58EAEF L358044-L358047<br>3. `conditional:string` userTitle_cat36 [inferred] — sub_58C84B L356149-L356176 | recv199 | second u32 exact namespace |
| 271 | DeleteInventoryItem | inferred | proved | 0. `u32` inventoryKeyOrShopItemId [inferred] — sub_58013E VA0x0058013E L342802<br>1. `conditional:string` nexonPass_feature26 [inferred] — L342804-L342805<br>2. `u32` itemOrSlotId [unknown] — L342806 | recv202 | two u32 namespaces |
| 273 | SubmitEquipChanges | inferred | proved | 0. `u8` subtype_0_1_2_4 [proved] — sites L280148,L280204,L285380,L291898<br>1. `u8` characterIndex [inferred] — L280210s<br>2. `u16` dirtyCount_backpatched [proved] — sub_5816F4 VA0x005816F4 L344006-L344065<br>3. `repeat:u8` equipSlotOrCategory_rec+84 [inferred] — L344030s<br>4. `repeat:u32` shopItemId_rec+0 [proved] — L344030s<br>5. `conditional:u8` characterCount_subtype1or4 [unknown] — L280221/L291917<br>6. `conditional:u8` tailFlag_1or0 [unknown] — L280223/L291924 | no direct ack; recv194/196/220 refresh | subtype enum names; tail |
| 274 | SetDecoSlotText | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_594F84 VA0x00594F84 L363370-L363401<br>1. `u8` decoSlot0to7 [proved] — loop 8 slots L363380s<br>2. `u32` shopItemIdOr0Clear [inferred] — L363395<br>3. `string` customText [inferred] — L363397 | recv196 | id namespace |
| 275 | SetShopTextItems | inferred | inferred | 0. `u8` characterIndex [inferred] — CShopTextDlg::sub_48ED44 VA0x0048ED44 L129792-L129878<br>1. `u8` changedCount [proved] — 24 entries scanned L129820s<br>2. `repeat:u32` inventoryOrShopItemId [inferred] — L129852<br>3. `repeat:string` text_rec+108 [inferred] — local write L129852-L129859 | recv196/194 refresh (inferred) | id namespace |
| 276 | RequestFxstockTable | inferred | proved | （空 payload） | recv193 | empty proved; pairing via recv193 parser |
| 277 | ShopOrderUnknown | unknown | unknown | （空 payload） | unknown | semantics unknown |
| 278 | RequestStringtable | inferred | proved | （空 payload） | recv200 | empty proved |
| 279 | PresentItem | inferred | proved | 0. `u32` shopItemId [proved] — sub_52C5A2 VA0x0052C5A2 L272282-L272486<br>1. `string` recipientId [inferred] — CShopPresentDlg L272400s<br>2. `string` messageOrSenderText [unknown] — L272440s<br>3. `conditional:string` passwordOrMd5_feature1or64 [inferred] — MD5 transform L272454-L272467<br>4. `u8` phase_0init_1confirm [proved] — confirm echo sub_58EBFE L358513-L358557 | recv199 code4 then success; recv238 | second string role |
| 280 | UseOrPresentCoupon | inferred | proved | 0. `string` couponSerial [proved] — sub_492B09 L132716-L132803 validation/uppercase<br>1. `string` recipientIdOrEmpty [inferred] — sub_492CD9 L132840 self; sub_492E5C L132918 present | recv204 | serial format segments |
| 281 | RequestPackagemap | inferred | proved | （空 payload） | recv210 | empty proved |
| 282 | UnknownEmpty282 | unknown | unknown | （空 payload） | unknown | semantics/caller unknown |
| 283 | ResellItemToShop | inferred | proved | 0. `u32` shopItemId [proved] — sub_58BFE0 VA0x0058BFE0 L355696-L355830<br>1. `u32` inventoryOrTargetId [unknown] — caller L342560 | recv212 | second u32 namespace |
| 285 | LeaveShopOrStopState | unknown | inferred | （空 payload） | unknown | exact semantics |
| 286 | DeleteDcItem | inferred | inferred | 0. `u32` itemOrInventoryId [unknown] — sub_5B621F VA0x005B621F L395295-L395297 | unknown | DC meaning; id namespace |
| 288 | ReportShopItemDynamicFields | inferred | inferred | 0. `u32` characterIndex [inferred] — sub_53809C VA0x0053809C L281970-L282032<br>1. `u32` count [proved] — L281990s<br>2. `repeat:u32` shopItemId_+8 [proved] — L282000s<br>3. `repeat:u32` shopItemField+236 [unknown] — L282005<br>4. `repeat:u32` shopItemFlags+296 [inferred] — bit tests elsewhere | send337 UpdateFxItem follows | server trust/authority; +236 meaning |
| 289 | ProfileQueryByName | inferred | inferred | 0. `string` userName [inferred] — sub_549904 VA0x00549904 L296327-L296336 | recv71/221 (inferred) | which recv |
| 290 | AvatarQueryVariantA | unknown | inferred | 0. `string` userId [inferred] — sub_53DEEA L286676-L286679 | unknown | difference vs 68/293 |
| 292 | ModifyProfileDecoText | unknown | inferred | 0. `u8` characterIndex [inferred] — sub_5495CD L296056-L296059<br>1. `string` text [unknown] — sub_53E0C4 L296058 | none proved | semantics |
| 293 | AvatarQueryVariantB | unknown | inferred | 0. `string` userId [inferred] — sub_53DEEA L286685-L286687 | unknown | difference vs 68/290 |
| 295 | InventoryAvatarRefresh | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_5365B3 L280336-L280349 after buy success | recv194/220 (inferred) | exact refresh scope |
| 303 | EventDecoActivateOrRefresh | unknown | inferred | 0. `conditional:u8` characterOrEventArg [unknown] — sub_55195E L302416-L302418; empty site sub_5382EA L282268 | unknown | two contexts may differ |
| 307 | GachaponRoll | inferred | proved | 0. `u32` couponOrShopItemId [inferred] — CGachaponDlg::sub_5C3330 VA0x005C3330 L406810-L406813 | recv257 | id namespace |
| 308 | BasketGachaponInfoRequest | inferred | inferred | （空 payload） | recv258/259 | which recv |
| 309 | BuyItemWithNexonPass_cat35 | inferred | proved | 0. `string` nexonPassCredential [inferred] — sub_58B871 VA0x0058B871 L355196-L355230<br>1. `u32` shopItemId [proved] — L355220<br>2. `u32` existingInventoryOrTargetId [inferred] — L355225 | recv199 | credential handling server-side unknown |
| 310 | GiftDeliveredAckOrRefresh | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_58EBFE L359785-L359790 near GiveDelivered | none proved | ack vs refresh |
| 312 | BasketBreakEgg | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_5C1CBD VA0x005C1CBD L405411-L405504<br>1. `u32` basketRecordField+8 [unknown] — L405480s<br>2. `u32` basketRecordField+4 [unknown] — L405480s<br>3. `u32` basketRecordField+0 [unknown] — L405480s<br>4. `u32` remainingCount_5minusType5 [inferred] — computed L405490s | recv258/259 | basket record fields; client-reported remaining count trust |
| 313 | BasketOpenRequest | inferred | inferred | （空 payload） | recv258/259 | empty proved at site |
| 314 | BasketCharacterRefreshOrThrowAway | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_5C0C05 L404758-L404760 | recv258/259 | exact semantics |
| 315 | BasketCompleteClaim | inferred | inferred | 0. `u32` basketRecordId [unknown] — sub_5BF4F8 L403307-L403320<br>1. `u8` characterIndex [inferred] — L403315 | recv258/259 | record id namespace |
| 316 | ShopServerConnectVariant | unknown | inferred | 0. `u8` connectArg [unknown] — sub_529AFB VA0x00529AFB L269452-L269455 | recv261 (inferred) | semantics |
| 317 | ShopConnectionArg | unknown | unknown | 0. `u8` arg [unknown] — sub_529A40 VA0x00529A40 L269361-L269364 | unknown | semantics |
| 318 | ShopConnectConfirmEmpty | unknown | inferred | （空 payload） | recv261 (inferred) | semantics |
| 321 | EnterUserMarketOrList | inferred | inferred | 0. `u8` mode [unknown] — CUserMarketStage::sub_5723F6 L330110-L330124<br>1. `u8` characterIndex [inferred] — L330120 | recv261/270/271/272 | mode enum |
| 324 | UserMarketRefreshOwn | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_5722B3 L330053-L330067 dirty flag | recv272 (inferred) | scope |
| 325 | UserMarketListPage | inferred | inferred | 0. `u8` categoryOrFilterA [unknown] — sub_570B4D VA0x00570B4D L328975-L329040<br>1. `u8` categoryOrFilterB [unknown] — L329010<br>2. `u16` pageOrSortKey [unknown] — obj+22840 L329020<br>3. `u8` characterOrFilter [unknown] — obj+22844 L329025 | recv272 | filter/page semantics |
| 326 | UserMarketRegisterItem | inferred | inferred | 0. `u32` shopItemOrInventoryId [unknown] — sub_5753E3 VA0x005753E3 L332463-L332551<br>1. `u32` priceOrTicketId [unknown] — UMConfirmUseMarketTicket | recv273 | field order/roles need UI trace |
| 327 | UserMarketStopSelling | inferred | proved | 0. `u32` marketListingId [inferred] — sub_56EE29 VA0x0056EE29 L327391-L327451 UMConfirmStopSelling | recv274 | id namespace |
| 328 | UserMarketSearchText | inferred | inferred | 0. `string` searchText [proved] — sub_56EF5B VA0x0056EF5B L327463-L327480<br>1. `u16` pageOrSortKey [unknown] — L327475<br>2. `u8` characterOrFilter [unknown] — L327478 | recv275 | page/filter |
| 329 | UserMarketChangeLucci | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_573F64 VA0x00573F64 L331550-L331592 CChangeLucciDlg<br>1. `u32` amount [inferred] — L331580; UI balance compare | recv276 | direction deposit/withdraw encoded where? |
| 330 | UserMarketBuyListing | inferred | proved | 0. `u32` marketListingId [inferred] — sub_577C7E VA0x00577C7E L334482-L334502 UMErrNotEnoughLucci | recv277 | id namespace |
| 337 | AdminChatCommand_UpdateFxItemSite | inferred | inferred | 0. `string` command_/sc [proved] — sub_53809C after send288<br>1. `string` arg_UpdateFxItem [proved] — sub_53809C L282030s | none; adjacent admin | generic opcode also chat/kick; not core shop |

## Recv 逐 opcode / 欄位

| opcode | name（語意標籤，非原始 enum） | name conf | semantic conf | fields（type name [conf] — evidence） | pairing | open |
|---|---|---|---|---|---|---|
| 14 | SessionInitCurrencyAndTableVersions | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_4BB82A via CStage::sub_4BDBF5 VA0x004BDBF5 L170958<br>1. `u8` currencyFlag [unknown] — setter sub_5ED2DC<br>2. `u32` currencyValue [unknown] — setter sub_5ED2F2<br>3. `u32` lucciBalance [inferred] — setter sub_5ED522 clamp>=0 L444985<br>4. `u32` fxstockVersion [proved] — sub_594353 call<br>5. `u32` stringtableVersion [proved] — sub_59449A call<br>6. `u32` packagemapVersion [proved] — sub_5943FB call<br>7. `string` globalString_971D10 [unknown] — stored dword_971D10<br>8. `conditional:u8` hasExtra_feature23 [inferred] — sub_5B988A/sub_5B994E<br>9. `tail:u32+repeat(u8,u32,string)` titleDecoList [inferred] — sub_5935DC VA0x005935DC L361918-L361956 | triggers send276/278/281 on version mismatch | wire order fx/string/package verified in 224 handler; currency fields |
| 63 | ShopItemRelatedList63 | unknown | unknown | 0. `u16` count [proved] — sub_598BEC VA0x00598BEC L366803<br>1. `repeat:record` recordVia597611 [unknown] — L366818; key rec+8 L366819 | unknown | record layout/semantics |
| 71 | AvatarUserInfoResult | inferred | inferred | 0. `u8` successOrHasUser [proved] — sub_5403BB VA0x005403BB L288422-L288513<br>1. `conditional:string` userId [inferred] — L288450s<br>2. `conditional:u8` characterIndexOrType [unknown] — L288460<br>3. `conditional:u32` discardedOrId [unknown] — L288465<br>4. `conditional:string` profileA [unknown] — L288470<br>5. `conditional:u16` value [unknown] — L288480<br>6. `conditional:string` profileB [unknown] — L288490 | send68/71/289 (inferred) | field names |
| 73 | ExchangeRequestOrAnswer | inferred | inferred | 0. `u8` resultOrState [unknown] — exchange adjacent; phase-1 index | send94/21 | layout not re-traced; boundary chat/lobby |
| 89 | CharacterCurrencyValueUpdate | inferred | inferred | 0. `u8` characterIndex [inferred] — sub_4B992F L167321-L167330<br>1. `u32` value_div24Stored [unknown] — setter sub_5ED327 L444855-L444861 stores a3 and a3/24 | send89 (inferred) | value meaning (hours? WP?) |
| 99 | ShopMarketStageTransition | unknown | inferred | 0. `u16` stageOrSessionId [unknown] — sub_536E2E L280916<br>1. `u32` sessionKey [unknown] — echoed send82 | send82 | not shop semantics proper |
| 103 | MainCharacterResult_ShopContext | inferred | inferred | 0. `u8` discarded [proved] — sub_53660B L280352-L280376<br>1. `u32` characterId [inferred] — compared to character list L280365 | send103 | other stages read extra u8 ban/leave; context-dependent |
| 104 | ExchangePeerAvatarCode | unknown | inferred | 0. `u8` slotOrUser [unknown] — sub_5587CA VA0x005587CA L308790-L308850<br>1. `bytes[3]` avatarDecoCode [unknown] — L308810s | send95 (inferred) | bytes meaning |
| 105 | ExchangeState105 | unknown | unknown | 0. `u8` state [unknown] — delegate sub_4B858E via sub_55C714 L311996 | unknown | semantics |
| 106 | ExchangeSlotState | unknown | inferred | 0. `u8` argA [unknown] — sub_557D5E L308263-L308297<br>1. `u8` argB [unknown] — L308280 | unknown | semantics |
| 114 | ExchangePeerUserId | inferred | inferred | 0. `string` userId [inferred] — sub_559947 L309620-L309646 len<=0x16 UI | send94 | exact role |
| 115 | ExchangeSlotItemState | unknown | inferred | 0. `u8` a [unknown] — sub_557A68 L308114-L308127<br>1. `u8` b [unknown] — L308120<br>2. `u8` c [unknown] — L308122<br>3. `u8` d [unknown] — L308124<br>4. `u16` quantityOrIndex [unknown] — L308126 | send95 | field roles |
| 122 | CharacterTitleDecoUpdate122 | unknown | unknown | 0. `u8` argA [unknown] — sub_4BB3AE L168945-L168960<br>1. `u32` argB [unknown] — L168952<br>2. `string` text [unknown] — vtable+188 L168958 | unknown | semantics |
| 123 | PerCharacterCurrencyFlagList | inferred | inferred | 0. `u8` count [proved] — sub_4B956B VA0x004B956B L167063-L167084<br>1. `repeat:u8` characterIndex [inferred] — L167080<br>2. `repeat:i8` flagValue [inferred] — setter sub_5ED2DC L167082 | none proved | flag meaning |
| 126 | ExchangeStateWithPrefix | inferred | inferred | 0. `u8` prefixState [inferred] — sub_55C14B L311708-L311715<br>1. `conditional:u8` resultOrState [inferred] — shared sub_559DCC VA0x00559DCC L309884-L310463<br>2. `conditional:string` userId [unknown] — sub_559DCC branches<br>3. `conditional:stock` stockContainer [inferred] — sub_55D805 L313039-L313065<br>4. `conditional:string+u32+u32` lucciTaxLimitError [unknown] — sub_559DCC branches | send100 | exact conditional layout by state |
| 127 | ExchangeState | inferred | inferred | 0. `u8` resultOrState [inferred] — sub_559DCC L309884-L310463<br>1. `conditional:string` userId [unknown] — branches<br>2. `conditional:stock` stockContainer [inferred] — sub_55D805<br>3. `conditional:string+u32+u32` lucciTaxLimitError [unknown] — branches | send100 | exact conditional layout |
| 128 | ExchangePeerStock | inferred | inferred | 0. `u8` userSlot [inferred] — sub_5578FF L307996-L308002<br>1. `u32` stockTotal [inferred] — sub_55D805 L313039<br>2. `u8` recordCount [proved] — L313050<br>3. `repeat:u32` amountOrId [unknown] — L313055<br>4. `repeat:bytes[16]` systemtimeDate [inferred] — CStockInfo ctor L411180 | send95/100 | record fields |
| 129 | ExchangeSignal129 | unknown | unknown | （空 payload） | unknown | empty in extraction; semantics unknown |
| 130 | ExchangeIdentityCheckResult | inferred | inferred | 0. `u8` success [inferred] — sub_55B611 L311074-L311108; 0=SSNMismatched | send100 (inferred) | exact flow |
| 186 | CurrencyPairUpdate | unknown | inferred | 0. `u32` valueA [unknown] — sub_4B93FD L166972-L166981 setter sub_5ED36F<br>1. `u32` valueB [unknown] — L166978 | none proved | Lucci/cash/balance/cap? |
| 188 | InventoryExpiryUpdate | inferred | proved | 0. `u8` characterCount [proved] — sub_5953FE VA0x005953FE L363606-L363646<br>1. `perChar:u32` recordCount [proved] — L363620<br>2. `repeat:inventoryRecord` fullRecord_dateOnlyCopied [proved] — sub_594ECF; copy +148..163 L363632-L363639 | none proved | why full records for date only |
| 193 | FxstockTablePayload | inferred | proved | 0. `smartstream` fxstockStream_u16count+ShopItemRecords [proved] — sub_4B95B0 VA0x004B95B0 L167087-L167098; sub_593FF6 L362410-L362481 | send276 | ShopItem numeric columns |
| 194 | FullInventoryList | inferred | proved | 0. `u8` characterCount [proved] — sub_595272 VA0x00595272 L363527-L363604<br>1. `perChar:u32` recordCount_signedCheck [proved] — L363545<br>2. `repeat:u32` shopItemId [proved] — lookup sub_597E6F L363567<br>3. `repeat:u8` equipSlotOrCategory_+84 [inferred] — sub_594ECF L363342-L363368<br>4. `repeat:u32` quantityOrInstance_+96 [unknown] — L363350<br>5. `repeat:string` customText_+108 [inferred] — L363353<br>6. `repeat:bytes[8]` oleDateExpiry_+144 [proved] — VariantTimeToSystemTime L363361-L363363<br>7. `repeat:u32` unknown_+176 [unknown] — L363365<br>8. `repeat:u8` unknownFlag_+200 [unknown] — L363367 | send273/295 refresh (inferred) | +96/+176/+200 |
| 196 | EquippedDecoTextList | inferred | proved | 0. `u8` characterCount [proved] — sub_597040 VA0x00597040 L365137-L365189<br>1. `perChar8:u32` shopItemId [proved] — 8 slots L365155<br>2. `perChar8:string` customText [inferred] — L365160 | send274/275 | zero/unknown id clears slot |
| 198 | CurrencyBalanceResult | inferred | inferred | 0. `u32` balanceOrValue [inferred] — sub_53885C VA0x0053885C L282334-L282376 setter sub_5ED358<br>1. `conditional:u8` hasText_feature4 [inferred] — L282350<br>2. `conditional:string` text_feature4 [unknown] — L282355<br>3. `conditional:u8` status_elseRetryIf0 [inferred] — resend269 L282367-L282373 | send269 | which currency; feature4 tail |
| 199 | BuyPresentResult | inferred | proved | 0. `u8` resultCode [proved] — sub_58EBFE VA0x0058EBFE L358066-L359848<br>1. `conditional:bytes[8]` oleDateExpiry_success0_2_22 [proved] — L359061 VariantTimeToSystemTime<br>2. `conditional:u32` limit_code11_6 [inferred] — CantBuyExceed2/CantPresentExceed<br>3. `conditional:u32+string+string` presentConfirm_code4 [proved] — echo send279 flag1 L358513<br>4. `conditional:string` password_code4_feature1 [inferred] — L358540<br>5. `conditional:u32` shopItemId_code16_19 [inferred] — CannotPresentFor L358700s | send270/279/309 | codes enumerated in doc; server rules unknown |
| 200 | StringtablePayload | inferred | proved | 0. `smartstream` stringtable_u16count+u32id+string [proved] — sub_4B95F7 VA0x004B95F7 L167101-L167112; sub_594136 L362483-L362541 | send278 | string id namespace |
| 201 | NexonPassExternalUrlResult | inferred | inferred | 0. `u8` resultOrFlag [unknown] — sub_58C8EA VA0x0058C8EA L356209<br>1. `u32` discardedA [proved] — read+discard L356210<br>2. `u32` discardedB [proved] — read+discard L356211 | send309 (inferred) | fields discarded; URL built from local data |
| 202 | DeleteItemResult | inferred | inferred | 0. `u8` resultCode [inferred] — sub_547038 VA0x00547038 L293933; SSN/NexonPass strings<br>1. `conditional:u32` deletedId_success [inferred] — L293997 sub_583E41<br>2. `conditional:u32` discarded [proved] — L293998 | send271 | code mapping |
| 203 | GiftEventRewardNotices | inferred | inferred | 0. `u8` groupCount [inferred] — sub_5954D2 VA0x005954D2 L363648-L364823<br>1. `perGroup:u8` recordCount [unknown] — complex loop L363700s<br>2. `repeat:u8` giftType_200_201_203_204 [inferred] — L363800s<br>3. `repeat:u32` shopItemId [proved] — category100 Lucci/101 Exp/17 WP/9 premium<br>4. `repeat:u32` amountOrRelatedId [unknown] — L363850<br>5. `repeat:u8` flag [unknown] — L363860<br>6. `repeat:u16` value [unknown] — L363865<br>7. `repeat:string` senderOrTextA [unknown] — L363870<br>8. `repeat:string` senderOrTextB [unknown] — L363875 | send310 ack (inferred) | group/record loop exact; field roles |
| 204 | CouponResult | inferred | inferred | 0. `u8` resultCode [proved] — sub_53A6F1 VA0x0053A6F1 L283810-L284520<br>1. `conditional:u32` prizeCount_successFeature8Code1 [inferred] — L284000s<br>2. `conditional:bytes[8]` oleDateExpiry [proved] — VariantTimeToSystemTime<br>3. `repeat:u32` prizeShopItemId [proved] — UI prize name<br>4. `repeat:u32` amountOrRelated [unknown] — UI quantity/each<br>5. `repeat:u32` validDaysOrAmount [inferred] — UI valid days<br>6. `repeat:u32` unknown [unknown] — L284100s<br>7. `conditional:u16` limit_CantPresentExceed [inferred] — L284373 | send280 | exact error code mapping incomplete |
| 210 | PackagemapPayload | inferred | proved | 0. `smartstream` packagemap_u16count+4xu32 [proved] — sub_4B966A VA0x004B966A L167139-L167150; sub_59426D L362543-L362586 | send281 | 3 trailing u32 roles |
| 211 | StockLucciContainerUpdate | inferred | inferred | 0. `stock` containerA [inferred] — sub_4B987B L167276; sub_55D805 L313039<br>1. `stock` containerB [inferred] — delta computed L167290s<br>2. `stock:u32` totalOrBalance [inferred] — signed compare/subtract<br>3. `stock:u8` recordCount [proved] — sub_55D805<br>4. `repeat:u32` amountOrId [unknown] — L313055<br>5. `repeat:bytes[16]` systemtimeDate [inferred] — CStockInfo L411180 | none proved | container A/B roles |
| 212 | ResellItemResult | inferred | proved | 0. `u8` resultCode_0success_1fail_2close [proved] — sub_546D3F VA0x00546D3F L293781-L293900<br>1. `conditional:string` itemName_success [inferred] — L293845<br>2. `conditional:u32` deletedId [inferred] — L293846 sub_583E41<br>3. `conditional:u32` discarded [proved] — L293847<br>4. `conditional:u32` lucciAmountAdded [proved] — L293848; balance+= L293855-L293856 | send283 | none major |
| 214 | QMarkCouponResult | inferred | inferred | 0. `u32` resultOrType [inferred] — sub_5396F0 VA0x005396F0 L283103<br>1. `conditional:u32` lucciAmount_type1 [proved] — balance+= L283111-L283116 QMarkSysMsgGetLucci<br>2. `conditional:u32` discarded_type1 [proved] — L283112<br>3. `conditional:u32+u32+u32` itemTriple_else [unknown] — L283157-L283159; shopItem lookup L283160 | none proved | branch mapping/triple roles |
| 215 | ShopComponentValue215 | unknown | unknown | 0. `u32` value [unknown] — shop dispatch L285437-L285442 sub_58225F | unknown | semantics |
| 220 | AvatarFullInfoMyPage | inferred | inferred | 0. `avatar` avatarContext [inferred] — sub_544049 L291565; sub_49D0A6 VA0x0049D0A6 L141027-L141085 | send295/106 (inferred) | avatar subfields; see doc |
| 221 | AvatarFullInfoWithTail | inferred | inferred | 0. `avatar` avatarContext [inferred] — sub_53E0E5 L286758-L286776; sub_49D0A6<br>1. `u32` tailA [unknown] — stored display<br>2. `u32` tailB [unknown] — stored display | send68/289 (inferred) | tail roles |
| 222 | AvatarFileNameString | unknown | inferred | 0. `string` filePathOrName [inferred] — sub_53EC90 L287273-L287302 lookup/format | unknown | semantics |
| 224 | TableVersionsUpdate224 | inferred | proved | 0. `u8` flagMust1 [proved] — sub_5493B7 L295864-L295867<br>1. `u32` fxstockVersion [proved] — sub_546C6B L293720-L293721<br>2. `u32` stringtableVersion [proved] — L293722-L293723<br>3. `u32` packagemapVersion [proved] — L293724-L293725<br>4. `string` globalString_971D10 [unknown] — L293728-L293732<br>5. `conditional:u8` hasExtra_feature23 [inferred] — L293735<br>6. `tail:titleList` titleDecoList [inferred] — sub_5935DC L293740 | triggers send276/278/281 | same tail as recv14 minus currency |
| 238 | GiftDeliveredBuyResult | inferred | inferred | 0. `string` senderOrMessage [unknown] — sub_537B1C VA0x00537B1C L281651-L281695<br>1. `u32` shopItemId [inferred] — L281665<br>2. `bytes[8]` dateOrOpaque [unknown] — L281670<br>3. `buyResult` shared199Body [proved] — sub_58EBFE call L281680 | send279; then send310 | prefix roles; date conversion in shared parser |
| 248 | CharacterStockLikeList248 | unknown | inferred | 0. `u8` characterIndex [inferred] — sub_552332 L302877-L302905<br>1. `u32` perCharacterValue [unknown] — stored<br>2. `u32` recordCount [proved] — L302890<br>3. `repeat:bytes[28]` opaqueRecord [unknown] — sub_5C649C L409637-L409656 sorted sub_5C58AA | unknown | record layout |
| 255 | GachaponPrizeResultShop | inferred | inferred | 0. `u8` success [proved] — sub_53BBD8 VA0x0053BBD8 L284891-L285035<br>1. `conditional:u32` consumedCouponOrItemId [inferred] — L284930<br>2. `conditional:string` prizeNameOrMessage [unknown] — L284940<br>3. `conditional:smartstream` dynamicShopItemRecord [proved] — sub_5915C1 L360107-L360151 synthetic id<br>4. `repeat4:u32` prizeShopItemId [inferred] — exactly 4 pairs<br>5. `repeat4:u32` amountOrCount [unknown] — 4 pairs | send307/270 | pair roles |
| 257 | GachaponPrizeResultBasket | inferred | inferred | 0. `u8` success [proved] — sub_5C23DB VA0x005C23DB L405798-L405910<br>1. `conditional:u32` consumedCouponOrItemId [inferred] — L405820<br>2. `conditional:string` prizeNameOrMessage [unknown] — L405825<br>3. `conditional:smartstream` dynamicShopItemRecord [proved] — sub_5915C1<br>4. `conditional:i32` pairCountPlusOne [proved] — read u32 minus1 L405837<br>5. `repeat:u32` prizeShopItemId [inferred] — pairs<br>6. `repeat:u32` amountOrCount [unknown] — pairs | send307 | pair roles; count-1 encoding |
| 258 | BasketInfoList | inferred | inferred | 0. `i32` count_signed [proved] — sub_5C261E VA0x005C261E L405915-L405995; 0=ErrorBasketInfoEmpty<br>1. `repeat:u32` fieldA [unknown] — L405950<br>2. `repeat:u32` fieldB [unknown] — L405955<br>3. `repeat:u32` fieldC [unknown] — L405960<br>4. `repeat:string` name [inferred] — L405965 | send308/313 | record fields |
| 259 | BasketEggPrizeList | inferred | inferred | 0. `i32` count_signed [proved] — sub_5C0289 VA0x005C0289 L404173-L404198<br>1. `repeat:u32` itemOrBasketId [unknown] — L404185<br>2. `repeat:u32` countOrState [unknown] — L404190 | send308/312/315 | field roles |
| 261 | ShopServerConnectResult | inferred | proved | 0. `u8` success [proved] — sub_52A129 VA0x0052A129 L269817; 0=CannotConnectToShopServer L269833 | send261/316/318 | success side-effects state machine |
| 262 | TitleDecoStringList | inferred | inferred | 0. `u32` count [proved] — sub_5935DC VA0x005935DC L361918-L361956<br>1. `repeat:u8` index_noBoundsCheck [proved] — 28*index into 12-entry array<br>2. `repeat:u32` id [unknown] — L361940<br>3. `repeat:string` text [inferred] — L361945 | send292 (inferred) | index domain; robustness |
| 268 | PerCharacterInventoryTriples | unknown | inferred | 0. `u8` characterCount [proved] — sub_4B9E20 VA0x004B9E20 L167603-L167622<br>1. `perChar:i32` recordCount_signed [proved] — sub_5832DB VA0x005832DB L345838<br>2. `repeat:u32` fieldA [unknown] — L345844 sub_582E93<br>3. `repeat:u32` fieldB [unknown] — L345845<br>4. `repeat:u32` fieldC [unknown] — L345846 | unknown | triple semantics |
| 269 | UserMarketConnectFail | inferred | inferred | 0. `u8` flag [unknown] — sub_4BC642 VA0x004BC642 L169904; UMCannotConnectToUserMarket | send321 | flag values |
| 270 | UserMarketValueA | unknown | inferred | 0. `u32` balanceOrCountA [unknown] — sub_5725C0 L330211-L330217 stage+34322 | send321 | meaning |
| 271 | UserMarketValueB | unknown | inferred | 0. `u32` balanceOrCountB [unknown] — sub_5725A4 L330202-L330208 stage+34319 | send321 | meaning |
| 272 | UserMarketListingList | inferred | inferred | 0. `u16` count [proved] — sub_570D2A VA0x00570D2A L329088-L329145<br>1. `repeat:u32` listingId [inferred] — L329110<br>2. `repeat:u32` shopItemId [proved] — lookup filters invalid<br>3. `repeat:string` sellerName [inferred] — L329120<br>4. `repeat:u32` price [inferred] — L329125<br>5. `repeat:u16` quantityOrRemainingDays [unknown] — L329130 | send321/325 | last u16 |
| 273 | UserMarketRegisterResult | inferred | proved | 0. `i16` resultCode_negativeErrors [proved] — sub_5734F0 VA0x005734F0 L330972-L331076; error table sub_572AB2 L330443<br>1. `u32` shopItemId [inferred] — L331000 | send326 | id namespace |
| 274 | UserMarketStopSellingResult | inferred | proved | 0. `i16` resultCode [proved] — sub_5736F5 VA0x005736F5 L331075-L331158<br>1. `u32` shopItemId [inferred] — L331100 | send327 | id namespace |
| 275 | UserMarketSearchList | inferred | inferred | 0. `u16` count [proved] — sub_570E5B VA0x00570E5B L329145-L329235<br>1. `repeat:record` sameAs272 [inferred] — listing/shopItem/seller/price/u16 | send328 | last u16 |
| 276 | UserMarketChangeLucciResult | inferred | inferred | 0. `i16` resultCode [proved] — sub_57388F VA0x0057388F L331171-L331228<br>1. `u32` amountOrBalanceA [unknown] — L331200<br>2. `u32` amountOrBalanceB [unknown] — L331205 | send329 | A/B roles |
| 277 | UserMarketBuyResult | inferred | inferred | 0. `i16` resultCode [proved] — sub_573991 VA0x00573991 L331228-L331355<br>1. `u32` shopItemId [inferred] — L331260<br>2. `u32` amountOrInventoryId [unknown] — L331265<br>3. `bytes[8]` oleDateExpiry [proved] — VariantTimeToSystemTime | send330 | second u32 |
| 278 | UserMarketItemsExpiredNotice | inferred | inferred | 0. `string` sellerOrMessage [unknown] — sub_539A17 VA0x00539A17 L283211-L283351<br>1. `i32` count_signed [proved] — L283240<br>2. `repeat:u32` shopItemId [inferred] — marks rec+200=0 L283252-L283255 | async | string role |
| 279 | UserMarketItemsSoldNotice | inferred | inferred | 0. `string` buyerOrMessage [unknown] — sub_539C8B VA0x00539C8B L283356-L283462<br>1. `i32` count_signed [proved] — L283390<br>2. `repeat:u32` shopItemId [inferred] — sub_5947BB update<br>3. `repeat:u32` priceOrAmount [inferred] — L283410 | async | string role |
| 280 | UserMarketCleanupIdList | inferred | inferred | 0. `i32` count_signed [proved] — sub_572277 VA0x00572277 L330029-L330048<br>1. `repeat:u32` shopItemOrListingId [unknown] — sub_5981AE remove/mark | async | id namespace |

## 未解與靜態上限

1. ShopItem 數值欄 +80/+92/+116/+164/+176/+188/+200/+224/+236/+248/+272/+284 與 string +128 未逐一 getter 追蹤；價格是 Lucci 價、cash 價或雙價未分。
2. Inventory +96/+176/+200、avatar u16 code namespace、countA/countB、角色 index vs character ID vs BomberAttr index 未分。
3. 貨幣 setter 群（sub_5ED2DC/2F2/327/358/36F/50F/522）對應 Lucci/cash/WP/premium 未全命名；send269 旗標、recv186/270/271 數值未明。
4. exchange recv126/127 條件佈局、send95/100 欄位、sub_55CF70 offer 佈局未全抽；recv73 未重追。
5. 籃子記錄欄位（send312/315、recv258/259）、市場 send326 欄序、recv272 尾 u16、send329 存/提方向編碼未明。
6. send277/282/285/303/316/317、recv63/105/122/215/222/248 記錄佈局、recv204 錯誤碼數值對應未明。
7. 靜態不能證明 server 權威規則：定價、優惠券驗證、扭蛋機率、市場稅費、送禮上限、持久化 schema、反作弊。client 上報值若 server 照單全收有信任疑慮（send288 ShopItem 動態欄/flags、send273 dirty list、send274/275 自訂文字、send312 剩餘數、send326 價格/ticket）——此為疑慮推論，非已證漏洞。
8. Robustness：recv262 index 進 12 筆陣列未見 bounds check；count/string 長度依賴 primitive overrun 回 0；未知 ShopItem ID 解析後丟棄，表與背包不一致時 client 狀態可能錯位。
9. 未來升級信心需要（非目前前置）：封包擷取驗配對與 feature 變體、fxstock/stringtable/packagemap 實檔驗欄位語意、pack 樣本驗 avatar/icon ID、nmco3.dll 等 DLL 驗 NM 邊界、其他 client 版本比對缺漏 opcode。
10. **門檻結論**：本家族結構（讀寫序列、條件、配對主幹）大多可稽核，但欄位語意 unknown 仍多（見量化），單憑本家族**不**宣告可開始寫 Server。
