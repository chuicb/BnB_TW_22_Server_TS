# 09 高價值結構 usage join（第三階段 C）

> 只用 `CA.exe` + `CA.exe_0_y06j.c` 靜態分析。不寫 Server、不萃取素材。
> 機器可讀版：`analysis/structures.json`（structure/fields[]: index-or-offset/name/type/unit/usages[]/confidence/evidence）。
> 證據索引：`evidence/semantics-09-structures.md`。
> 本檔只提升級建議，**未改**既有 semantics JSON / registry / README / docs03/04/06/07，待 coordinator 合併。
> 信心：`proved`=usage/string/lookup 直接證明；`inferred`=多點交叉；`unknown`=僅 parse/copy 或標籤不可判。
> 命名率 = (proved+inferred)/欄位數。

## 0. 重大修正（先讀）

1. **`dword_929C70` 是 CUserItemMan，不是 CShopItemMan**（init L377614–L377618）。
   `sub_597E6F(dword_929C70,id)` 回傳 **UserItem（160B）**，不是 ShopItem（392B）。
   因此舊文件「ShopItem+104 = linked ShopItem ID」「ShopItem+32 以 Item/ItemSpeaker 比對」
   實際是 **ShopItem+104 = UserItem ID**、**UserItem+32 = internal path**。
   ShopItem 真正 lookup 是 `sub_58B7CE(p_n4,id)`（p_n4 = CShopItemMan singleton）。
2. **recv84 欄序舊表錯誤**：parser `sub_4C1C0A` VA004C1C0A L174848 實際為
   `u16 index, u32 session, string title, u8 locked, u8 mode, u8 current, u8 max, u8 badge(+96), u32 guild_id, u8 guild_flag`；
   playing=0、map=255 是本地預設，不是 wire。舊表把 current 誤作 playing、漏 +96。
3. **8760 檢查不在 ShopItem+212**：+212 是天數；8760 是 InventoryRecord+176 的剩餘小時門檻。
4. Inventory+0 是 **UserItem ID**（lookup CUserItemMan），不是 ShopItem ID。

## 1. ShopItem（fxstock，392B，21 wire 欄）

Parser `sub_588ED2` VA00588ED2 L351770；SmartStream 內部格式（recv193 / fxstock.ini；動態單筆 recv255/257）。
命名率：**前 9/21（43%，proved 4 + inferred 5）→ 後 17/21（81%，proved 15 + inferred 2 + unknown 4）**。

| # | offset | 型別 | 名稱 [信心] | 單位/值域 | usage（VA+行號） |
|---|---|---|---|---|---|
|0|+8|u32|shop_item_id [proved]|map key，0 無效|insert L362442；buy send270|
|1|+20|u8|category [proved]|1–38,100,101|sub_588733 L351305、sub_588833 L351379 分類 switch|
|2|+32|string|display_name [proved]|商店槽顯示，截 ~18 字|sub_52DE32 VA0052DE32 L273714|
|3|+80|u16|description_stringtable_id [proved]|stringtable id，`*`→換行|sub_52EC36 VA0052EC36 L274339 經 sub_58C2B0 L355838 查表|
|4|+92|u16|unknown [unknown]|—|僅 copy sub_52C29A L272192；無 getter usage|
|5|+104|u32|user_item_id [proved]|UserItem namespace|sub_52A75A L270288 lookup CUserItemMan|
|6|+116|u32|piece_count_or_amount [proved]|個數；==1 為期間道具；cat100 為 Lucci 量|sub_48BC39 VA0048BC39 L127708 ItemDay/ItemPiece|
|7|+128|string|internal_item_path [proved]|如 `Item/Niddle`，icon fallback|sub_52DE32 L273810；sub_5890CC L351895|
|8|+152|u32|sale_price [proved]|貨幣量（見 +260）；回售 /2|sub_48BC39 L127930 ItemPrice；sub_58BFE0 L355737|
|9|+164|u32|list_price [proved]|原價；>sale 顯示折扣；優惠券 % 套此欄|sub_52DE32 L273746；sub_48B1F2 L127150|
|10|+176|u16|level_or_grade_limit_value [proved]|等級/階級門檻|sub_58AFD4 L354691；ShopLevel tooltip L274727|
|11|+188|u8|limit_direction [proved]|0=下限，1=上限|sub_58AFD4/B016 L354691/L354707|
|12|+200|u16|unknown [unknown]|—|僅 copy；+200 hits 皆 inventory state|
|13|+212|u16|period_days [proved]|天，0=無期間|>0 顯示 S_IconTime L273863；ItemDays L127725|
|14|+224|u16|unknown [unknown]|—|零 getter hits|
|15|+236|i32|display_z_order [proved]|排序鍵；負值分帶 -10000/-1000/0|sort sub_58AAA6 L354405；CZOrderDlg sub_52CD8E L272655；send288 上報|
|16|+248|u8|sale_type_or_free_flag [inferred]|101 且 price0 = 免費/特殊|sub_52B67E L271543 單一 predicate，enum 全貌 unknown|
|17|+260|u8|currency_type [proved]|0=Cash，非0=Lucci；兼商店 tab index|sub_48BC39 L127875；sub_593CA5 L362353|
|18|+272|u32→u8|purchasable_flag [inferred]|非0 可買（類別覆寫除外）|sub_58AD7E L354586 can-buy predicate；標籤 on-sale/visible 未分|
|19|+284|u16|unknown [unknown]|—|零 getter hits|
|20|+296|u32|flags [proved]|bit0 niddle-plus、bit1 limit、bit4 sold-out、bit6/8 lottery、bit7 impend、bit9 basket、bit2/3/5 分類|icons sub_52DE32 L273873–L273998；send288|

衍生欄（非 wire）：+56 string（parser 從不寫，疑 legacy，unknown）、+308 tab group / +320 subtab
（sub_588733/588833 由 category+flags+linked UserItem 推導，proved）、+332/+344（+344=z-order dirty）、
+356=+236 原值、+368、+380 icon handle/+384/+388 旗標（inferred）。
價格關係：**單一貨幣價**（+152 sale / +164 list，貨幣由 +260 決定），不是雙價。
期間關係：+116==1 時 +212 天數才顯示；+116>1 顯示個數。

## 2. CGameSessionSlot（房間列表 entry，180B）

Parser：recv82 `sub_4C1B1B` L174814、recv84 `sub_4C1C0A` L174848、recv85 delta `sub_4C32E4` L176115；
領頭 u16 為 list index（選槽，不存入 entry）。命名率：**前 13/14（+96 unknown）→ 後 14/14（+96 inferred）**；
wire 欄 11 個全命名。

| offset | 型別 | 名稱 [信心] | usage |
|---|---|---|---|
|+8|string|room_title [proved]|render sub_4BFCF6 L173100|
|+32|u32 protected|valid（本地）[proved]|joinable sub_4C2083 L175067|
|+44|u16 protected|list_index（本地衍生）[proved]|init L181651 `entry+44=i`；send67/76 首欄|
|+56|u16 protected|display_room_number（本地衍生）[proved]|i<50→i+16，否則 i-50（L181663）；房號搜尋 L175601|
|+68|u32 plain|session_id [proved]|delta 比對 L176115；send67/76/21|
|+72|u8|locked_flag [proved]|lock icon L173409、密碼對話框 L177566|
|+84|u8|room_mode [inferred]|icon frame L173417；enum 標籤 unknown|
|+96|u8→u32|room_badge_type [inferred]|值 10/11/12/13→icon frame 6/7/5/8（L173377）；語意標籤 unknown|
|+108|u8|playing_flag [proved]|joinable L175067；recv84 預設 0|
|+120|u16|map_id [inferred]|255=無（recv84 預設）；地圖名 join 未全追|
|+132|u8|current_players [proved]|`%d/%d` render、cur<max|
|+144|u8|max_players [proved]|同上|
|+156|u8|guild_room_flag [inferred]|render 分支 L173161|
|+168|u32|guild_id [proved]|公會 emblem/名、UnknownGuild fallback L173341|

Opcode 對應：recv82 全欄、recv84 短版（見 §0.2）、recv85 mask delta
（bit1 playing、bit2 map+guild、bit4 cur、bit8 max、bit5 locked、bit4? title、bit6 guild_flag、bit7 title+locked+badge+mode）、
recv66 頁面 entries（同 parser 家族，待 coordinator 確認）、send67/76/21 用 index+session_id。
Guild lobby 另有 212B 附加 entry（sub_4BF37C/485/48A，L172835 起）未深挖。

## 3. UserInfo

### 3.1 PUserInfoResult（recv70 typed，584B，52 wire 欄含條件陣列）

Deserializer `PUserInfoResult::sub_4368BF` VA004368BF L52925；消費端對話框
sub_548F22 VA00548F22、sub_549904 VA00549904、sub_54CA70 VA0054CA70。
命名率：**前 0/1（整包 unknown）→ 後 22/52（42%，proved 5 + inferred 17）**。
完整逐欄見 structures.json；關鍵欄：

- +36 has_user_info u32 [proved]（0 則其餘缺席）；+28 info_kind/self [inferred]（==1 附 +32 u8、且不遮 Private）
- +44 user_id string [proved]、+68 nickname [inferred]、+140 gender u8 [proved]（0 Male/非0 Female）
- +400 public_flag u8 [proved]（遮罩 +404/+428 profile、gender）；+404/+428 profile 文字 [inferred]
- +144/+148/+152 WinDrawLose 三元組 [inferred，順序待值驗證]；+200 rank [proved]（<=0 不顯示）
- +164/+168 分數對、+180..+212 grade/WinPoint 區塊、+184 grade_index [inferred，逐欄切分 unknown]
- +480 guild/couple gate u32 [inferred]（非0 附 4×u32）；+500/+508 partner flag/name [inferred]
- unknown：+32、+308（feature4 string）、+341/+344/+348/+372/+376、feature9 三陣列（10×u32+10×u8+10×u32）、
  +156/+160/+452/+476、+92/+116（標題/公會字串標籤未判）、+172/+176/+332/+336/+340、+484×4、+40、+504、+532/+536/+560。
  多為 parse 後僅存入對話框欄位、無字串標籤——靜態上限，非未讀完（消費端已定位）。

### 3.2 UserListEntry（368B，recv69/66）

Parser `sub_4A4FBD` VA004A4FBD L148813：string id、u8、u8、u32、u16、u32、u32、u32、u32、u8、u16、3×u16。
命名率 **1/12**（僅 user_id inferred）；render join 未做（未讀完，非靜態不可解）——列為後續。

## 4. Avatar / Inventory

### 4.1 UserItem（160B，recv63 記錄；ShopItem+104 與 Inventory+0 的定義表）

Parser `sub_597611` VA00597611 L365427。命名率 **前 0/10（recordVia597611 unknown）→ 後 7/10**。

+8 user_item_id [proved]、+20 category [proved]、+32 internal_item_path [proved]（Item/ItemSpeaker 比對）、
+56 character_id [proved]（與 avatar character 比對 sub_49CF2B L140940）、
+68 deco_code_a / +80 deco_code_b [inferred，icon 格式隨 category：sub_5971F6 L365219]、
+92 name_string [inferred]、+116 unknown u32、+128 unknown u8（avatar slot init）、+156 feature28 u8 unknown；
衍生 +132 icon_path [proved]（sub_597509 getter）。

### 4.2 InventoryRecord（212B，7 wire 欄；recv194/188）

Parser `sub_594ECF` VA00594ECF L363342；重建 `sub_595272` L363550 以 UserItem 補衍生欄。
命名率：**前 4/7 → 後 7/7（proved 4 + inferred 3）**。

+0 user_item_id [proved，namespace 修正]、+84 equip_slot_or_category u8 [inferred]、
+96 quantity [inferred，`%d` 顯示 L341127]、+108 custom_text [inferred]、
+144 expiry OLE date [proved]、+176 remaining_period_hours [proved]
（/24 天、%24 時 L290161；>240000 近永久；回售門檻 8760）、
+200 state_flag [proved]（2=UserMarket 上架中，UM_IconSale L341146，其餘值 unknown）。
衍生：+12 category、+24 path、+48 character、+60/+72 deco codes（皆源自 UserItem）、+132 dirty、+164/+188 unknown。

### 4.3 AvatarContext（recv220/221，9 欄）

Parser `sub_49BE1B` L139841 + `sub_49D0A6` VA0049D0A6 L141027。命名率 **前 0/9（整包 inferred）→ 後 7/9**。
deco_count u8 + (slot u8, code u16) 對 [code namespace unknown]、unknown u16、
character_id u8 [proved]、countA + UserItem ids（依 character match 分 equipped/owned，sub_49CF2B）[inferred]、
countB + UserItem ids（排序清單 sub_49D06F）[inferred；A/B 精確區別仍 inferred]。

## 5. Map entry

### 5.1 DynamicMapEntry（fxdynmapinfo.ssd，236B，18 欄）

Parser `sub_4DFE20` VA004DFE20 L199509（SmartStream，u16 count，adler 版本門檻）；
getters L197760–L198100。命名率 **5/18（28%）**。
+0 map_id [proved]、+4 category filter [inferred]、+8/+80 加密字串（名稱/說明候選）[unknown]、
+152 map_type u8（1–7 分支）[inferred]、+153 subtype/flags（0xFE/FC/F8 特殊）[unknown]、
+156/+180 字串（其一為 Theme/%s 圖名）[inferred]、+208 theme_color_rgb [proved，BGR→RGB 轉換 L199595]、
其餘 u8/u32（+204/+205/+212/+213/+214/+216/+220/+224/+228）僅 getter、標籤 unknown。
與 opcode：map_id 對應 recv82/85、send87/recv109；本結構本身走快取同步，非直接 packet 欄。

### 5.2 MapInfoList（pack Map/*）

map_id = 清單索引 [inferred]（docs/05 §4）；entry 內部欄 unknown，需 pack 樣本（靜態不可解）。

## 6. 升級建議（coordinator 合併，勿直接改既有檔）

| 目標 | 建議 |
|---|---|
| semantics_01/04 recv193 | 單一 blob 欄展開為 ShopItem 21 欄；unknown 僅 +92/+200/+224/+284 |
| semantics_02 recv70 | user_info_payload unknown → 52 欄（22 命名） |
| semantics_02 recv82#9 / recv85#13 | field_u8_entry96 unknown → room_badge_type inferred |
| semantics_02 recv84 | **修正欄序**（§0.2），playing/map 改本地預設、補 badge |
| semantics_04 recv63 | recordVia597611 unknown → UserItem 10 欄 |
| semantics_04 recv194 | shopItemId→user_item_id；+96→quantity；+176→remaining_period_hours proved；+200→state_flag proved |
| semantics_04 recv220/221 | avatarContext → 9 欄 |
| semantics_02 recv66/69 | entries → UserListEntry 12 欄（多 unknown，待 render join） |
| families/04 ShopItem 段 | +104/+32 證據改歸 UserItem；+212 單位改天；補 +80/+164/+176/+188/+236 |

## 7. 仍 unknown 與原因

- **靜態不可解（client 從不讀/不命名）**：ShopItem +92/+200/+224/+284（僅 parse+copy，零 getter）、
  PUserInfoResult 多數尾欄與 feature9 陣列、DynamicMapEntry 多數 u8/u32、Map pack entry 內部。
  需 fxstock/三表實檔、封包擷取或 pack 樣本才能命名（docs/07 §5.5 升級路徑）。
- **未讀完（靜態可解）**：UserListEntry render join、Guild lobby 212B 附加 entry、
  PUserInfoResult +92/+116/+348 字串標籤、DynamicMap +156/+180 何者為 Theme、
  UserItem +116 寬度複核（匯出顯示 sub_697510）、room_mode enum 標籤、map_id→地圖名 render join。
