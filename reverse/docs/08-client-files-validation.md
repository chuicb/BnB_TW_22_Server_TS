# 08 — 真實 client 檔案靜態驗證（.idx / .ssd / stringtable.ini）

日期：2026-12-16。方法：純靜態讀 bytes（Python），未執行任何 exe/dll、
未載入 dll（同目錄的 `nmco3.dll` 未碰）。樣本在 `~/workspace/bnb-client/`：
`CharTE.idx`、`EmoTE.idx`、`Fx.idx`、`csysstr.ssd`、`esfn.ssd`、
`filterstr.ssd`、`stringtable.ini`。可重跑腳本
`scripts/parse_client_files.py`（只讀），機器可讀摘要
`analysis/client_files.json`（目錄資訊與統計；字串表只存數量與少量樣本
key/id，不含 asset 內容、不整表複製）。對照文件：`docs/05-assets-and-data-formats.md`、
`docs/families/04-shop-avatar-inventory.md`（三表 recv 193/200/210）。

結論先行：**docs/05 的 .idx 與 SmartStream 格式描述全部被真實檔案證實**
（金鑰、XOR 鏈、version 15、entry 佈局、ssi1+adler(init=0)+0x18+zlib），
三個 .idx 與四個 SmartStream 檔皆「解析恰好耗盡全部 bytes、零尾隨」。
不一致處皆為文件未涵蓋/大小寫/統計口徑問題，逐項見 §4。
三表判定見 §5：stringtable 有真實快取、fxstock 與 packagemap 不在
任何 pack 內、必須另行取得快取檔。

## 1. `.idx` 解析結果

解密依 docs/05 §1.4：`plain[0]=cipher[0]^key`、`plain[i]=cipher[i]^plain[i-1]`
（u32 單位，尾端以最後明文 u32 低位元組 XOR）。金鑰 Fx=`0x719CAB30`、
CharTE/EmoTE=`0x5B201FC`，三者皆一次解出合理明文（用錯金鑰則全為垃圾，
已交叉驗證）。

| pack | .idx 大小 | header | entry 數 | 解析耗盡 | 推估 .idd 大小 |
|---|---|---|---|---|---|
| Fx.idx | 159,897 | first=0, ver=15, count=3,948 | 3,948 | 是，尾隨 0 | **92,957,278** |
| CharTE.idx | 153,659 | first=0, ver=15, count=3,046 | 3,046 | 是，尾隨 0 | **51,144,913** |
| EmoTE.idx | 134,829 | first=0, ver=15, count=3,005 | 3,005 | 是，尾隨 0 | **74,310,744** |

entry 佈局 `u32 name_len + name + u32 offset + u32 size + u32 mask + u32 crc`
（docs/05 §1.2）逐筆吻合。共同性質（三包皆然）：

- **全部 version 15**（有 crc 欄）；舊版格式（first≠0）無樣本，未能驗證。
- name_len 實際範圍 Fx 7–39、CharTE 11–45、EmoTE 11–36（文件上限 127 成立）；
  名稱全 ASCII、無 NUL、無重複（大小寫不敏感亦無重複）。
- 名稱依**大小寫不敏感**排序（ASCII 排序則否），與文件 `_mbsicmp` 二分搜尋一致。
- **offset 順序 = entry 順序 = 名稱排序順序**；entry 在 .idd 中**完全連續、
  無間隙、無重疊、無對齊 padding**（offset % 4 四種餘數皆有）。
  故 .idd 大小可由 idx 精確推估為 `max(offset+size)`（上表），
  前提是 .idd 無尾隨 padding——需實檔確認。
- entry size：Fx 87–1,077,815、CharTE 76–2,428,416、EmoTE 976–2,829,522；
  無 size=0 的 entry。
- **mask 與 crc 嚴格配對**：mask≠0 ⇔ crc≠0，三包零例外。
  mask 使用率極低且集中在「資料型」entry，圖/音/UI 全為明文：
  - Fx：323/3,948 masked = `Map/` 319 + `Attr/` 3 + `ObjectTable/` 1。
  - CharTE：1/3,046 = `ObjectTable/CharTEObjectTable`（186,756 B）。
  - EmoTE：1/3,005 = `ObjectTable/EmoTEObjectTable`（404,648 B）。
- `_mm` entry：僅 Fx 有 319 筆，全部 `Etc/<MapName>_mm`、全部 mask=0，
  且 319 個 base 名與 319 個 `Map/` 名稱**一一對應、無缺漏**
  （inferred：每張地圖的小地圖，內容依文件 §1.4 為 zlib 包裝）。
- 跨包同名（大小寫不敏感）僅 4 個：`Icon/Fanfare000`、`Icon/Set_defaulticon`
  （Fx+EmoTE）、`Icon/SuperUni`、`Icon/Thumbs`（CharTE+EmoTE）；
  依文件掛載序（Fx→CharTE→EmoTE，後掛覆蓋）EmoTE 版本生效。

路徑樣本（名稱 / offset / size / masked）：

| pack | 首筆 | 末筆 | 最大筆 |
|---|---|---|---|
| Fx | `AIaider/RedZone` / 0 / 4,613 / 否 | `XML/init` / 92,957,161 / 117 / 否 | `MP3/M_S_NormalStage` / — / 1,077,815 |
| CharTE | `AvatarDeco/A02_10_0001_0LayerAdjust` / 0 / 3,459 / 否 | `ObjectTable/CharTEObjectTable` / 50,958,157 / 186,756 / 是 | `Icon/Thumbs` / — / 2,428,416 |
| EmoTE | `Character/C00-EmotionA000LayerAdjust` / 0 / 2,235 / 否 | `Wave/Fanfare010` / 74,196,990 / 113,754 / 否 | `Icon/Thumbs` / — / 2,829,522 |

CharTE/EmoTE 的 LayerStatic/LayerAdjust entry 全 mask=0，與 docs/05 §2.2
「CDataI16Character 不經解密、預期 mask=0」的推論一致。

### 1.1 路徑分類統計（前綴 = 第一個 `/` 之前）

Fx（3,948）：Character 839、Etc 395、**Map 319**、**Item 209**、**Shop 184**、
Wave 157、Monster 141、Tile10 115、Game 103、Tile09 83、Tile07 77、
MyInfo 62、Tile05 62、Tile08 60、Tile12 56、Tile04 54、Ship 53、Tile16 50、
MP3 47、NM 45、Tile03 45、Lobby 44、Tile18 44、Theme 41、Tile17 41、
Tile01 39、Tile19 39、Prepare 38、Tile02 38、Tile06 38、SelectServerStage 37、
Tutorial 35、Tile15 31、GlobalUI 28、Tile00 24、UserMarket 22、LoginStage 21、
Couple 17、Dialog 17、Tile11 16、Tile13 16、TileConv 16、Exchange 13、
Bonus 12、Icon 12、SItem 11、StageClear 11、crocodile 10、StaticChar 10、
Bomb 9、Level 9、StageCredit 8、Ladder 7、MotionBlur 6、Speaker 5、
Chatting 4、MultiServer 4、**Attr 3**、PraticePrepare 3、WhisperLog 3、
AIaider 1、Banner 1、**ClientData 1**、ExtensionShadow 1、Help 1、
NoticeImg 1、**ObjectTable 1**、Shadow 1、TileInfo 1、**XML 1**。

以 bytes 計 Fx 前幾名：MP3 17,075,854、Monster 8,423,465、Wave 6,948,615、
Character 6,824,574、Map 6,803,463、Shop 5,521,510。

CharTE（3,046）：AvatarDeco 1,204、Icon 762、CharDeco 597、CharDecoAdj 338、
GradeDeco 84、BombDeco 36、IDDX 12、LadderDeco 10、Item 2、ObjectTable 1。
EmoTE（3,005）：Character 1,110、Icon 917、Slot 767、IDDeco 187、
Fanfare 12、Wave 11、ObjectTable 1。

### 1.2 xml / ini / map / item / shop 相關條目

關鍵字（名稱子字串，大小寫不敏感）命中數：

| 關鍵字 | Fx | CharTE | EmoTE | 說明 |
|---|---|---|---|---|
| xml | 1 | 0 | 0 | `XML/init`（117 B，mask=0，Fx 最末筆） |
| ini | 1 | 0 | 0 | 僅 `XML/init` 的 "ini" 子字串，非 .ini 檔 |
| stock | 0 | 0 | 0 | **無 fxstock 條目** |
| package | 1 | 0 | 0 | 僅 UI 圖 `Shop/S_DlgBuyPackage` |
| string | 1 | 0 | 0 | `ClientData/ClientString`（918,406 B，mask=0） |
| script | 0 | 0 | 0 | **無 mapscript 條目** |
| shop | 187 | 4 | 62 | 皆 UI/展示圖（見下） |
| attr | 3 | 0 | 0 | `Attr/BomberAttr`、`Attr/ItemAttr`、`Attr/MapGroup`，全 masked |
| objecttable | 1 | 1 | 1 | 每包一筆，全 masked |
| map/ | 319 | 0 | 0 | 全在 Fx、全 masked |
| item | 264 | 2 | 60 | 多為圖（`Item/` 209 在 Fx） |

- `Shop/` 184 筆（Fx）全為商店 UI 素材：`bt*` 按鈕、`S_Dlg*` 對話框、
  `S_Ico*` 圖示、`S_Item*` 欄位底圖、`Emot*`、`TimeTable_01..03` 等；
  CharTE 的 4 筆、EmoTE 的 62 筆 shop 命中是 `GradeDeco/Shop_*`、
  `IDDeco/Shop_*` 展示圖。**沒有商店資料表**。
- `Item/` 209 筆（Fx）為道具圖（`Item/Airship`、`Item/Alphabet_01`…），
  另 `SItem/` 11 筆；CharTE `Item/` 2 筆、EmoTE item 命中為
  `Icon/ItemIDdeco_*` 圖示。道具**屬性資料**是 masked 的 `Attr/ItemAttr`
  （9,533 B），與 fxstock 是不同表（見 §5）。
- `Map/` 319 筆全在 Fx、全 masked，樣本 `Map/Bonus01`（5,133 B）、
  `Map/Bula00`、`Map/Camp01`…`Map/Xmas19`；名稱族群以 Monster（43）、
  MonPen/MonSeal（各 27）、Camp/Hidden/PangLand（各 15）為大宗。
  對應小地圖 `Etc/<name>_mm` 319 筆 mask=0。
- 特殊資料 entry（皆在 Fx）：`XML/init`（offset 92,957,161、117 B、mask=0）、
  `ClientData/ClientString`（offset 8,306,465、918,406 B、mask=0）、
  `Attr/BomberAttr`（4,613、627 B、masked）、`Attr/ItemAttr`（5,240、9,533 B、
  masked）、`Attr/MapGroup`（14,773、663 B、masked）、
  `ObjectTable/ObjectTable`（57,113,344、342,369 B、masked）。

## 2. SmartStream 檔案（.ssd / stringtable.ini）

四檔皆符合 docs/05 §5：`ssi1` + u32 adler + `0x18` + u32 body_len +
`u8 flag` +（flag=1 時 u32 raw_len + zlib）。逐項驗證：

- **adler 為 init=0 變體**（等同 `zlib.adler32(payload, 0)`）：四檔全吻合；
  標準 Adler-32（a=1 起始）四檔全不吻合。文件「Adler-32 變體 init=0」證實。
- body_len 欄位與實際 body 長度四檔全等；flag=1 的三檔 zlib 解壓長度
  與 raw_len 欄位全等；`stringtable.ini` 確為二進位 SmartStream、非文字 INI。

| 檔案 | 大小 | flag | raw 長 | 記錄形狀（解析恰好耗盡） | 筆數 |
|---|---|---|---|---|---|
| csysstr.ssd | 82,481 | 1 (zlib) | 226,599 | `u16 count + (string key, string value)*` | 5,335 |
| esfn.ssd | 39 | 0 (raw) | 25 | `u8 count + (string name, 12B tail)*`（暫定） | 1 |
| filterstr.ssd | 173 | 1 (zlib) | 410 | `u16 count + (u8, string, u32)*` | 30 |
| stringtable.ini | 3,961 | 1 (zlib) | 9,801 | `u16 count + (u32 id, string text)*` | 114 |

（string = `u32 len + bytes` 無 NUL，與文件一致。四種記錄形狀皆為
exact-fit：解析位置恰達 raw 結尾，強證據形狀正確；esfn 僅一筆，tail
切分無法由樣本定案。）

### 2.1 csysstr.ssd（5,335 筆 key→value）

- key 樣本：`?ChangeUserTitleFail`、`?UserTitleDlgExplain`、
  `2FreeNiddle`、`713`、`714`、`Above`、`AcceptFriend`…；
  key 長 2–37、無重複、5,334/5,335 為可印 ASCII
  （例外：一筆 key 帶 CRLF 結尾，屬資料瑕疵）。
- value 長 0–252、128 筆為空字串；編碼判定 **Big5**：
  Big5 可解 5,334/5,335，UTF-8 275、CP949 2,549、GBK 1,262。
  （唯一 Big5 不可解的 value 在 key `monseal14generala11`，疑資料瑕疵。）
- 與 families/01 記載一致：此為登入同步 recv 2 的 csysstr 字串表快取，
  key 為程式內字串 ID 名、value 為台版 Big5 顯示文字。

### 2.2 filterstr.ssd（30 筆）

- 形狀 `u16 count + (u8, string, u32)*` exact-fit；u8 與尾 u32 在
  30 筆中**全為 0**，角色 unknown（保留/分類欄 inferred）。
- string 長 2–6 bytes，Big5 可解 30/30（UTF-8 0/30），內容為
  髒話過濾詞，與 families/01「curse filter（recv 53）」對應。
  （依任務要求不複製詞表內容，JSON 只存統計。）

### 2.3 esfn.ssd（1 筆，暫定形狀）

- raw 25 bytes：`01 | 08 00 00 00 "Basket00" | 20 03 ff ff 01 00 00 00 3f ff ff 00`。
  暫定 `u8 count=1 + string name + 12 bytes tail`；
  tail 以 u16 看為 `[800, 65535, 1, 0, 0xff3f, 0x00ff]`、
  以 u32 看為 `[0xffff0320, 1, 0x00ffff3f]`，語意 unknown。
- flag=0（未壓縮）與文件「壓縮後明顯較小才用 flag=1」一致（小檔）。
- docs/05 僅列檔名、未述形狀；需更多筆的 esfn 樣本或靜態追 parser 定案。

### 2.4 stringtable.ini（114 筆 id→text）

- 形狀與 families/04 的 recv200 parser（`sub_594136`）完全一致：
  `u16 count + (u32 id, string)*`，exact-fit。
- id 1–115、遞增、唯一、**缺 50**；text 長 1–248 bytes、合計 8,887 bytes。
- 編碼判定 **Big5**：114/114 可解，UTF-8 3/114、CP949 11/114、GBK 3/114。
- 內容性質（不複製原文）：道具說明類長文字為主，id 1、2 為單字元 `*`。

## 3. 文件描述 vs 真實檔案：逐項對照

### 3.1 證實（proved by sample）

1. .idx XOR 鏈解密與兩把金鑰（Fx 專用、其餘共用）——§1.4。
2. .idx header（first=0 → ver 必須 15 → count）與 entry 佈局含 crc 欄——§1.2。
3. 邏輯路徑不含副檔名、大小寫不敏感排序/搜尋——§1.1/§1.2（例外見 §4.5）。
4. mask=0 明文、mask≠0 加密且必有 crc——§1.2/§1.4（配對零例外）。
5. `_mm` entry 存在且 mask=0（zlib 分支前提成立）——§1.4。
6. Character LayerStatic/LayerAdjust mask=0——§2.2 推論。
7. ObjectTable 每包一筆（`ObjectTable`/`CharTEObjectTable`/
   `EmoTEObjectTable`）——§6.4；且三者皆 masked（文件未述，新增事實）。
8. SmartStream 容器：ssi1、adler init=0 變體、0x18 magic byte、
   body_len、flag 0/1、zlib、string=`u32 len+bytes`——§5。
9. `stringtable.ini` 為二進位 SmartStream 且形狀同 recv200——§5/§6.1。
10. Map entry 以 `Map/` 前綴枚舉、全在單一 pack（Fx）——§4。
11. `Attr/ItemAttr`、`Attr/BomberAttr` 存在於 Fx 且 masked——§6.2。

### 3.2 文件 unknown 被樣本解開

1. **entry 對齊/間隙**（§1.3 unknown）：無間隙、無對齊、完全連續，
   offset 序=名稱序；.idd 大小可精確推估（§1 表）。
2. **version 分布**（§8 #1）：三包全 version 15。
3. **mask/crc 使用率**（§8 #1）：見 §1，僅資料型 entry masked。
4. **`_mm` 實際命名**（§8 #6）：`Etc/<MapName>_mm`，與 Map 一一對應。
5. **哪些素材在哪個 pack**（§1.5 unknown 的一部分）：三個常駐 pack
   的完整目錄已定（§1.1）；WDA 動態 pack 仍 unknown。
6. **stringtable 全表形狀與編碼**（§8 #4 的一部分）：114 筆、Big5（§2.4）；
   csysstr/filterstr 內部形狀（文件僅列檔名）已 exact-fit 定形（§2.1/§2.2）。

## 4. 不一致 / 需修正或補充之處

1. **docs/05 開頭「工作區沒有 .pak/.idx/.idd 樣本」已過時**：現有三個 .idx
   樣本（.idd/.pak 仍無）。§8 待辦表 #1 部分完成。
2. **`xml/init` 大小寫**：文件 §7 寫 `xml/init`，實際 entry 名為
   **`XML/init`**（117 B，Fx 末筆）。大小寫不敏感查詢下功能等價，
   但字面名稱應更正。同理文件 §3 的 `Mp3/Prepare`、`Mp3/StageChannel`
   實際為 **`MP3/Prepare`、`MP3/StageChannel`**（前綴全大寫 MP3，47 筆）。
3. **`Attr/MapGroup` 未記載**：Fx 有第三筆 Attr（663 B，masked），
   文件 §6.2 只述 ItemAttr/BomberAttr、§6.4 統計 Attr/2。語意待 .idd 樣本。
4. **`ClientData/ClientString` 未記載**：Fx 內 918,406 B、mask=0 的
   大型資料 entry，文件無此路徑。性質 unknown（名稱暗示 client 端字串
   資料），需 Fx.idd 該 entry 才能定案；大小遠超 stringtable raw（9,801 B），
   不是 stringtable 的另一份拷貝形狀所能直接斷言。
5. **「不含副檔名」有 2 筆例外**：CharTE 的 `Icon/SetCharDeco_0082icon.`
   與 `Icon/SetCharDeco_0083icon.` 名稱以 `.` 結尾（其餘 9,997 筆無副檔名）。
   若查詢名不帶點，精確比對將 miss，屬打包資料瑕疵。
6. **§6.4 前綴統計口徑**：該表是 exe 字串去重統計，非 pack 目錄；
   與真實目錄差距大（例：Icon 文件 13 vs 三包合計 1,691；Wave 145 vs
   168；Shop 126 vs 184；Tile00–19/Monster/Slot/AvatarDeco 等大宗前綴
   未列）。引用時不可當 pack census；真實統計見本文 §1.1。
7. **mapscript 無獨立 entry**：三包名稱含 `script` 者 0 筆。文件 §4 的
   mapscript XML 或內嵌於 masked 的 `Map/*` entry、或在 WDA 動態 pack、
   或為鬆散檔——由現有樣本只能排除「三常駐 pack 內獨立 entry」。
8. **Wave ID 表與 Wave entry 數**：文件 §3 的 ID 表 143 筆（0–142），
   真實 `Wave/` entry 合計 168（Fx 157 + EmoTE 11，後者全為 Fanfare）。
   非矛盾，但顯示並非所有 Wave entry 都經數字 ID 定址。
9. **csysstr 一筆 key 帶 CRLF、一筆 value 非 Big5**（§2.1）：官方資料
   本身的瑕疵，server 若重建此表應原樣保留或刻意清理並記錄。

## 5. 三表（fxstock 193 / stringtable 200 / packagemap 210）來源判定

| 表 | 真實內容在哪 | 證據 | 狀態 |
|---|---|---|---|
| stringtable（recv200） | **`stringtable.ini` 快取本身** | SmartStream 容器 + `u16+(u32 id,string)*` 與 parser 形狀完全一致、exact-fit、114 筆 id 1–115（缺 50）、Big5 | **已取得真實內容**（一份快取快照；是否為官方最新版無法由樣本證明） |
| fxstock（recv193） | **不在任何 pack**；應為 client 目錄的 `fxstock.ini` 快取 / server payload | 三包 `stock` 命中 0；`Shop/`184 全 UI 圖、`Item/`209 全道具圖、CharTE/EmoTE shop 命中全展示圖；無資料型 shop entry | **缺檔**，需 `fxstock.ini` |
| packagemap（recv210） | **不在任何 pack**；應為 `packagemap.ini` 快取 / server payload | `package` 命中僅 UI 圖 `Shop/S_DlgBuyPackage`；`Map/`319 是地圖資料、`Etc/*_mm` 是小地圖、`Attr/MapGroup` 是地圖分組，皆非 package id→3×u32 的 packagemap | **缺檔**，需 `packagemap.ini` |

補充判定：

- stringtable 的版本值（recv14/224 比對用）推定為快取檔的 SmartStream
  adler 欄（本樣本 `0x4463b8c9`）；csysstr/filterstr 同理
  （`0xc240d0ce` / `0x76064a25`），與 families/01「送本機快取 adler」一致。
  server 實作可直接以此 adler 作為版本、payload 用同一 SmartStream 形狀。
- `Attr/ItemAttr`（masked，9,533 B）是道具屬性表（item id=索引），
  與 fxstock ShopItem 記錄是**不同表、不同 parser**，不能替代 fxstock；
  但它在 Fx.idd 內，取得 Fx.idd 即可解密解析（mask/crc 已知）。
- `ClientData/ClientString`（918,406 B）與三表的關係 unknown；
  在取得 Fx.idd 前不應假設它含 fxstock/packagemap 內容。
- map 相關資料位置已定：地圖本體 `Map/*`（Fx，masked）、小地圖
  `Etc/*_mm`（Fx，zlib）、地圖分組 `Attr/MapGroup`（Fx，masked）。

## 6. 待下載清單（依優先序）

1. **`fxstock.ini`、`packagemap.ini`**（client 目錄的 SmartStream 快取；
   大小無法由 idx 推估）——定案 recv193/210 的真實欄位值域與筆數，
   是三表僅剩的缺口。替代來源：擷取 recv193/210 payload。
2. **`Fx.idd`（推估 92,957,278 B ≈ 88.7 MiB）**——解析
   `XML/init`@92,957,161（117 B）、`ClientData/ClientString`@8,306,465
   （918,406 B）、`Attr/ItemAttr`/`BomberAttr`/`MapGroup`（masked，
   驗 entry 解密+CRC 多項式）、`Map/*` 樣本（欄位語意、mapscript 是否
   內嵌）、`Etc/*_mm`（驗 zlib 包裝）、`ObjectTable/ObjectTable`、
   I16/Wave/MP3 樣本（驗像素/音訊格式）。
3. **`CharTE.idd`（推估 51,144,913 B ≈ 48.8 MiB）**——主要為
   `ObjectTable/CharTEObjectTable`@50,958,157（186,756 B，masked）
   與 AvatarDeco/Icon I16 樣本。
4. **`EmoTE.idd`（推估 74,310,744 B ≈ 70.9 MiB）**——主要為
   `ObjectTable/EmoTEObjectTable`@44,308,635（404,648 B，masked）。
5. （次要）其餘 .ssd 快取（`fxdynmapinfo.ssd`、`fxdynimginfo.ssd`、
   `multisvr.ssd`、`channel2_*.ssd`、`qmarksfn.ssd`）與 `wda.lst`，
   以及多筆版 `esfn.ssd`（定案 tail 切分）。

註：.idd 推估大小 = idx entry 覆蓋範圍 `[0, max(offset+size))`；
若實檔較大，差額即尾隨 padding，屆時修正 §1 結論。

## 9. Fx.idd 條目抽查（2026-12-16，HTTP Range 靜態下載，未執行）

自 `forfun5134/BnB_TW_22` 以 Range 請求只取三段 bytes（未下載整包、未執行/載入任何程式）：

- `XML/init`@92,957,161（117 B，mask=0）明文證實：
  `<nation name="taiwan"/>`、`<info name="couple" attr0="1"/>`、`<info name="quest" attr0="1"/>`
  → 台版 region 與 couple/quest 啟用由 client 本機 pack 決定，server 不需下發（與 profile 一致）。
- `Attr/BomberAttr`/`Attr/ItemAttr`/`Attr/MapGroup`（offset 4,613 起 10,823 B）：
  以 docs/05 §1.4 entry 解密公式（mask + 多項式項 + `0x9C6C95CE`）解密成功，
  首 u32 分別為 13 / 60 / 3（疑似筆數），ItemAttr 內含可讀字串；
  → entry 解密公式經真實檔案驗證。Attr 內容為 client 本機屬性表，非 fxstock，不能替代三表。
- `ClientData/ClientString`@8,306,465 前 1,000 B：4 B 前綴後為 XML DataSet
  （`<LangID>1042</LangID>` 韓文 key/string），與 recv200 stringtable 無關。
- 倉庫根目錄清單（GitHub API 查證）**沒有** `fxstock.ini` / `packagemap.ini`，
  故三表中 fxstock/packagemap 真實內容仍缺來源；stringtable 來源為本機 `stringtable.ini`（114 筆 id 1–115 缺 50，Big5）。
