# Evidence — semantics-09 structures（第三階段 C）

來源：`~/workspace/user/files/CA.exe_0_y06j.c`（行號皆指此檔）。交付：`docs/families/09-structure-usage-joins.md`、`analysis/structures.json`。

## 關鍵修正證據
- CUserItemMan singleton：init L377614–L377618（`dword_929C70`）；CShopItemMan init L377606（p_n4）。
- UserItem lookup `sub_597E6F` VA00597E6F L366091；find-by-path `sub_597E9B` L366103（+32）；find-by-name `sub_597EEB` L366123（+92）。
- recv84 parser `sub_4C1C0A` VA004C1C0A L174848–L174866。

## ShopItem
- Parser `sub_588ED2` VA00588ED2 L351770–L351846；ctor VA00588CDB L351690；copy `sub_52C29A` VA0052C29A L272183。
- 分類 `sub_588733` L351305、`sub_588833` L351379（用 linked UserItem+56/+68/+80）；icon `sub_5890CC` L351880。
- 名稱/價格/期間/貨幣 UI：`sub_48BC39` VA0048BC39 L127561（ItemName/ItemDay/ItemPiece/ItemPrice/Cash/Lucci）、
  商店槽 `sub_52DE32` VA0052DE32 L273497（+32 名、+164/+152 價、flags icons L273873 起）、
  tooltip `sub_52EC36` VA0052EC36 L274067（+80 stringtable、ShopLevel）、`sub_48B1F2` VA0048B1F2 L127109（+164 優惠券折扣）。
- 等級限制 predicates `sub_58AFD4/B016/B058/B09A` L354691–L354741；can-buy `sub_58AD7E` L354586；free `sub_52B67E` L271543。
- z-order：sort `sub_58AAA6` L354405、admin `sub_52CD8E` L272655（CZOrderDlg）、swap `sub_52A9AF` L270426、bands `sub_52B5B0/C8/F4` L271520。
- stringtable lookup `sub_58C2B0` VA0058C2B0 L355838。
- unknown 欄查核：+92/+200/+224/+284 全檔 getter 掃描（sub_43827E/sub_44525F/sub_4B1695 + offset）無 ShopItem 脈絡命中，僅 copy。

## CGameSessionSlot
- ctor VA004C30BD L176009；parsers L174814（82）/L174848（84）/L176115（85 delta）。
- joinable `sub_4C2083` VA004C2083 L175067；render `sub_4BFCF6` VA004BFCF6 L173100（badge +96 L173377、guild L173341、locked/mode L173409）。
- 本地衍生：list_index init L181651、display_room_number L181663–L181672；房號搜尋 L175601。

## UserInfo
- Deserializer `PUserInfoResult::sub_4368BF` VA004368BF L52925–L53017；ctor strings L53081。
- 消費端：`sub_548F22` VA00548F22 L295611（Private 遮罩、partner）、`sub_549904` VA00549904 L296107（Male/Female/Private）、
  `sub_54CA70` VA0054CA70 L298333（WinDrawLose/Grade/WinPoint/Rank）。
- UserListEntry parser `sub_4A4FBD` VA004A4FBD L148813；頁面 recv69 L148879、recv66 L148921。

## Avatar / Inventory
- UserItem parser `sub_597611` VA00597611 L365427；icon builder `sub_5971F6` VA005971F6 L365219；getter `sub_597509` L365379。
- Inventory parser `sub_594ECF` VA00594ECF L363342；重建 `sub_595272` VA00595272 L363550；expiry `sub_5953FE` L363606；
  copy `sub_58291F` VA0058291F L345291；剩餘期間/數量/上架 icon L290161、L341127、L341146。
- AvatarContext `sub_49BE1B` VA0049BE1B L139841、`sub_49D0A6` VA0049D0A6 L141027、分類 `sub_49CF2B` L140940、清單 B `sub_49D06F` L141017。

## Map
- DynamicMap parser `sub_4DFE20` VA004DFE20 L199509；filter `sub_4DFD98` L199492；getters L197760–L198100；Theme 載入 L199600。
- MapInfoList：docs/05 §4（`sub_4E8597` L207952、`sub_4EF35C` L214359）。

## 方法註記
- 以 offset 群聚掃描（getter 形式 `sub_43827E/sub_44525F/sub_4B1695(... + N)`）找候選函式，再逐一確認指標來源
  （map node i[5]=ShopItem、lookup 回傳=UserItem、inventory record 等），避免同 offset 不同結構誤歸。
- 未改既有 semantics JSON / registry / README / docs03/04/06/07；升級建議見 families/09 §6 與 structures.json `upgrade_suggestions`。
