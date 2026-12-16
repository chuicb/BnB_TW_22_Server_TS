# 05 — Asset 與資料格式 / 相依

> **2026-12-16 更新**：完整 client 檔案已靜態解析驗證，見
> `08-client-files-validation.md`。本文中「沒有 .idx 樣本」、對齊 unknown、
> 名稱大小寫（`XML/init`、`MP3/Prepare`）、未記載 entry（`Attr/MapGroup`、
> `ClientData/ClientString`）等處以 08 為準。

來源：`CA.exe`（PE32 x86）與 Hex-Rays 匯出 `CA.exe_0_y06j.c`（714,339 行）。
證據索引見 `evidence/assets-evidence.md`；機器可讀萃取見
`analysis/assets.json`、`analysis/asset_strings.csv`（`scripts/extract_assets.py` 可重跑）。
本文只文件化格式與相依，不萃取/散布素材內容；工作區沒有 `.pak/.idx/.idd` 樣本。

標記：**proved** = 由程式碼直接證明；**inferred** = 由使用點推論；
**unknown** = 需實際樣本或更多交叉引用才能定案。所有整數皆 little-endian（x86 原生讀取，proved）。

## 0. 總覽：三套資料系統

| 系統 | 載體 | 用途 | 狀態 |
|---|---|---|---|
| Pack 檔案系統 | `<base>.idd`（資料，mmap）+ `<base>.idx`（XOR 加密索引）；傳輸/下載包裝為 `<base>.pak`（`PACK0001`） | 幾乎所有遊戲素材：I16 圖、Wave/Mp3、Map、Attr、ObjectTable、xml…以「邏輯路徑」定址 | proved |
| SmartStream 快取 | `*.ini` / `*.ssd`，內容為二進位 `ssi1` 格式（非文字 INI） | 伺服器推送的商店/字串/套裝表、頻道/多伺服器/動態地圖等快取 | proved |
| 鬆散檔案 | `I16\*.I16`、`*.xml`（TinyXML）、`*.fft` 字型、`%s\%d.jpg` 公會徽章等 | 動態圖、設定、快取圖 | proved（部分） |

`.dat`：**proved 不存在**——exe 字串中僅 PE section 名 `.data`，無 `.dat` 素材路徑。

## 1. Pack 檔案系統（CPackSysMan / CDataFile / CData）

### 1.1 掛載與搜尋順序（proved）

- 全域單例 `dword_9C79A8`（CPackSysMan，0x84 bytes）。啟動時依序掛載
  `Fx`（idx key `0x719CAB30`）、`CharTE`、`EmoTE`（key `0x5B201FC`）；
  任一失敗即 throw（`sub_5A3257`，L376929–376965）。即檔案為
  `Fx.idd/Fx.idx`、`CharTE.idd/.idx`、`EmoTE.idd/.idx`（相對工作目錄）。
- 之後由 WDA（§1.5）動態掛載下載的 pack（key 一律 `0x5B201FC`）。
- 查詢 `CPackSysMan::FindEntry`（`sub_673520`，L565823）：**由最後掛載的 pack
  往前找**（後掛載者覆蓋先掛載者）；pack 內以 `_mbsicmp` 對已排序的名稱做
  二分搜尋（大小寫不敏感、MBCS）。名稱即邏輯路徑，如 `Wave/BomberWalk`、
  `Map/<name>`、`Attr/ItemAttr`，**不含副檔名**（proved，由各使用點）。
- CPackSysMan 內部為 5 個平行 vector（mmap 物件、pack 名、refcount?、
  索引 vector 指標、版本）+ critical section（+68）；平行陣列長度不一致時
  查詢直接失敗（`sub_674320` detach 路徑，L566497）。

### 1.2 `.idx` 索引格式（proved，`sub_6749C0` L566784 + `sub_673110` L565539）

整個 `.idx` 先經 XOR 鏈解密（見 §1.4），明文佈局：

```
u32 first
if first != 0:  count = first; entries 起於 offset 4;  version = 0（舊版）
else:           u32 ver; 必須 == 15;  u32 count;  entries 起於 offset 12; version = 15
entry[count]:
  u32 name_len            # 1..127，否則整包掛載失敗
  u8  name[name_len]      # 無 NUL；邏輯路徑
  u32 offset              # 在 .idd 中的位移
  u32 size                # 資料長度
  u32 mask                # 0 = 未加密；非 0 = XOR 解密金鑰種子
  u32 crc                 # 僅 version 15 有此欄；舊版視為 0
```

記憶體中每筆展開為 144-byte 記錄：`char name[128]; void* data (= idd_mmap_base+offset);
u32 size; u32 mask; u32 crc;`。`CDataFile::Open`（`sub_673750`）把記錄複製到
物件 +8 起，之後以串流方式讀取（`sub_672D40`：pos+len ≤ size 才 memcpy）。

欄位語意佐證（`CData::Load` `sub_674590` L566617）：`size` 為配置/讀取長度；
`mask==0` 走明文分支；`mask!=0` 解密後以 `crc` 欄驗證（§1.4）。

### 1.3 `.idd` 資料檔（proved）

無檔頭、無目錄：純粹是各 entry 資料依 `offset/size` 切分的 blob 集合，
以 `CreateFileMappingA` + `MapViewOfFile` 唯讀映射（`sub_673F40` L566330，
錯誤字串 "Can't open a packing file."）。entry 間是否對齊/有間隙：unknown（需樣本）。

### 1.4 解密與校驗（proved）

- **`.idx` 解密** `sub_673110(src,dst,len,key)`：以 u32 為單位
  `plain[0] = cipher[0] ^ key`；`plain[i] = cipher[i] ^ plain[i-1]`；
  尾端不足 4 bytes 以最後一個明文 u32 的低位元組依序 XOR。
  key：Fx=`0x719CAB30`，其餘已知 pack=`0x5B201FC`。
- **entry 解密** `sub_6731A0(src,dst,len,mask)`（mask≠0 時）：
  `plain[0] = cipher[0] ^ mask ^ 0x9C6C95CE`；
  `plain[i] = cipher[i] ^ plain[i-1] ^ (i*i*(i+966)*(i+2020)) ^ 0x9C6C95CE`（i 從 1）；
  尾端同上以最後明文 u32 位元組 XOR。
- **校驗**：解密後 `sub_668E80(mask, data, size)` 必須等於 idx 的 `crc` 欄
  （crc==1 時容許結果 ≤1 的特例）。`sub_668E80` 為 MSB-first CRC32
  （table `dword_9BB538`，init=mask，`crc = table[(byte ^ (crc>>24))] ^ (crc<<8)`）；
  確切多項式需由 table 生成函式 `sub_668DE0` 或樣本確認（unknown 細節）。
- **`_mm` 壓縮分支**：mask==0 且邏輯名稱含子字串 `_mm`（VA 0x7AECB0 處字串，
  proved）時，entry 內容為 `u32 comp_len; u32 raw_len; zlib stream`
  （zlib 1.1.4 `uncompress`，`sub_6558B0` L539409）。其餘 mask==0 為原樣複製。
  注意：mask≠0 分支不做 zlib（proved）。

### 1.5 `.pak` 包裝與 WDA 按需下載（proved）

`.pak` 不是執行期直接讀取的格式，而是 `.idx+.idd` 的傳輸包裝：

```
char magic[8] = "PACK0001"
chunk[2]:  # 依序 .idx、.idd
  u32 comp_size; u32 raw_size; u8 zlib[comp_size]   # compress level 9
```

打包 `sub_5DAAB1`（L428194）、解包 `sub_5DACA8`（L428259）、只讀大小
`sub_5DAE90`（L428322）。解包後寫回 `<base>.idx/.idd`（可選擇刪除 `.pak`）。

WDA（CWDAAgent，`dword_929C74`）：素材缺失時（`sub_6739B0` 查無）依邏輯名稱
推導 pack 名並請求下載（`sub_5DC57C` L429668 → `sub_5DC2C5` L429501 →
HTTP 下載或本機已有 `.pak` → `sub_5DBFA4` L429387：若 `.idx/.idd` 已存在直接
掛載，否則先解 `.pak` 再掛載，key `0x5B201FC`；掛載後若含
`ObjectTable/<pack名>` 則重載物件表）。下載目錄前綴為全域字串
`dword_9B9180`（執行期設定，值 unknown）；`wda.lst` 字串存在（用途 inferred：
下載清單）。此機制使「哪些素材在哪個 pack」無法僅由 exe 定案（unknown，需樣本/清單）。

## 2. I16 影像（CDataI16 家族 / CImageLib / CFxImageLib）

### 2.1 格式（proved，`CDataI16::Load` `sub_678590` L570203）

經 CData 載入（即已解密/解壓的 entry 明文）後：

```
u32 frame_count
u32 version          # 必須 == 2，否則載入失敗
u32 image_count
image_desc[image_count]:  u32 width; u32 height   # 順序 inferred（見下）
frame[frame_count]:       48 bytes（見下）
per image: u32 data_len; u8 pixels[data_len]      # data_len==0 表示無資料
```

像素資料交給 `sub_672110(surface, src, desc[1], desc[0], 1)` 依顯示模式
（0..6）轉換；故 desc 為 (width,height) 為 inferred（參數順序與 Alpha 版一致）。
像素編碼本身（16-bit 色、RLE 與否）藏在 `sub_66C8F0` 等轉換函式中，
未逐一逆向：**unknown**，需樣本 + 該函式群分析。

frame 48 bytes（getter `sub_599242`–`sub_5992E8` L367139 起，proved 部分）：
`+0 i32, +4 i32`（origin/offset，可被 setter 改寫）、`+8 i32`（unknown）、
`+12 i32 image_index`、`+16..+31 RECT{left,top,right,bottom}`
（width=right-left、height=bottom-top）、`+32..+47` 4×i32 unknown。

### 2.2 變體（proved）

- `CDataI16Alpha`（`sub_599344` L367229）：檔頭多一個 u32（共 16 bytes，
  第 4 欄語意 unknown），其餘相同；像素走 alpha 轉換 `sub_672450`，
  參數含全域 `dword_9BB968` 與常數 94（inferred：透明色/alpha 值）。
- `CDataI16Character`（`sub_59A093` L368148）：以 `<base>LayerStatic` 必備 +
  `<base>LayerAdjust` 可選兩筆 entry 組合；第二層像素以色彩調整參數
  （`dbl_91C6D0` 9 組 × 3 double）疊加。注意它直接讀 CDataFile 原始資料、
  **不經 CData 解密**（proved）→ Character entry 預期 mask==0 且非 `_mm`
  （inferred，否則會讀到密文）。
- `CDataI16Item / CDataI16Avatar / CDataI16Shadow`：同基底格式，差異在
  載入路徑與繪製（Shadow 固定 `Shadow/Shadow`）。
- `CDataI16Dyn`：動態圖，鬆散檔案 `I16\<id>_<ver>.I16`（`sub_59D1E0`，
  L371450 起）：檔名以 `_` 與 `.` 切出 id 與版本，同一 id 只保留最高版本，
  舊檔刪除（proved）。其內容格式 inferred 同 I16（未逐字核對載入函式）。
- `CDataJpg`：JPEG entry（`CImageLib::GetJpg`），如 `MultiServer/CAStage`。

### 2.3 快取與分派（proved）

`CImageLib`（hash 表容量 400 I16 / 100 Jpg）以邏輯名稱為 key 快取；
`CFxImageLib` 另有專用表（400/100/500）與預載 `Etc/Cursor`、`Etc/LevelIcons`、
`Ladder/Small_LD`、`Ladder/Big_LD`、`Shadow/Shadow`（ctor L371522 起）。
取圖分派：一般 `sub_66A4D0`、描邊道具 `sub_59D5EB`（名稱加 `(Outlined)` 後綴
作 cache key，缺圖時 `Icon/` 前綴觸發 WDA）、Alpha `sub_59D7D5`、
Character `sub_59D8D4`（名稱格式 `%s/%d`）、Avatar `sub_59D9E5`
（`%s/%s/%d`，依名稱子字串查色彩表 `dword_91C838`）。

## 3. 音效（CSoundMan）

- Miles Sound System（AIL）：`AIL_open_digital_driver(22050,16,2,*)`，
  16 個 sample handle 播 Wave、1 個播 Mp3（ctor `sub_66A890` L557394，proved）。
- **Wave 以數字 ID 定址**：`sub_66AF20(id, ...)` 查表 `off_917F70`
  （143 筆，ID 0–142，如 0=`Wave/BomberWalk`、22=`Wave/Win`；完整表在
  `analysis/assets.json:wave_id_table`），再以邏輯名稱經 CData 載入，
  以 `AIL_set_named_sample_file(handle, ".wav", data, size, 0)` 播放
  （proved）。即 entry 內容為完整 WAV 檔（inferred：AIL 依副檔名提示解析）。
- **Mp3 以邏輯名稱定址**：`sub_66B360("Mp3/Prepare" 等)`，同理 `.mp3`
  （proved）。已知名稱：`Mp3/Prepare`、`Mp3/StageChannel`，其餘由
  mapscript `BackMp3/@name` 等提供。
- 音量：BGM/SFX 各一 float（0–127 初始，`percent/100` 設定，proved）。

## 4. 地圖（CGameMap / CDynamicMapMan / mapscript）

- 地圖清單 `CGameMapInfoList::Build`（`sub_4E8597` L207952）**枚舉所有 pack
  entry**，取名稱以 `Map/` 開頭者逐一載入解析，名稱去前綴即 map 名；
  執行期以數字 map id 查名後組 `Map/%s` 載入（`sub_4EF35C` L214359，proved）。
  即 **map id = 清單索引**（順序依 pack 枚舉順序，inferred 需樣本確認穩定性）。
- Map entry 格式（部分 proved，由上述解析器）：一連串 u32：
  首欄 `<1000` 視為舊版（預設 1000/8/1），否則依序為
  `f0(≥1000), f1, f2, f3, f4, skip8, f5, skip5, f6, …` 其後為巢狀
  count + (len+bytes / 固定欄位) 區塊（物件/字串表）。各欄語意（寬高、
  tile、物件數…）**unknown**，需樣本對照 CGameMap 載入函式 `sub_4E5845`。
  CGameMap 本體含 195 格 tile/item/flame 陣列（ctor L206204，proved 規模）。
- `mapscript` 為 XML（TinyXML 解析，`sub_70D294`）：根 `mapscript`，含
  `StageInfo/TotalTime, BackMp3/@name, BackExtensionMp3[]`、
  `MapObject/ScriptObject[]`（InitInfo、ActionList、Talk、TimeActionTable…）、
  `time[]`（airplane/bomb/state/ground/wave/mp3 事件，`@ms/30` 換算 tick）。
  完整 XPath 清單在 `asset_strings.csv`（99 筆 `mapscript/`，proved 存在；
  各屬性語意多為 inferred）。mapscript entry 的邏輯名稱 unknown（需樣本）。
- 動態地圖 `CDynamicMapMan`：快取檔 `fxdynmapinfo.ssd`（SmartStream，§5），
  payload：`u16 count` 後每筆記錄（`sub_4DFE20` L199509）：
  `u32, u8, str, str, u8, u8, str, str, u8, u8, u32, u8, u8, u8, u32, u8, u32`
  （str = u32 len + bytes），其中一字串組 `Theme/%s` 取圖；串流版本欄
  （`sub_6984B0`）須等於預期值才接受。記錄在記憶體中 236 bytes。
  同類 `fxdynimginfo.ssd` 為動態圖資訊（L141939）。
  伺服器推送新版後寫回快取（`sub_4E0131`，proved 流程）。

## 5. SmartStream（`*.ini` / `*.ssd` 共通格式，proved）

`CISmartStream/COSmartStream` 序列化格式，檔案層（`sub_699410` L598226 /
`sub_6989C0` L597654）：

```
char magic[4] = "ssi1"
u32  adler    # Adler-32 變體 sub_658610(init=0) 對其後全部 bytes
payload:
  u8  24 (0x18)          # magic byte，錯誤即 throw "wrong magic number"
  u32 body_len           # 其後 body 長度
  body:
    u8 flag              # 0 = 原始資料；1 = zlib
    if flag==1: u32 raw_len; u8 zlib[body_len-5]
    else:       u8 raw[body_len-1]
```

寫入時僅在壓縮後明顯較小（`comp+4 < raw`）才用 flag=1（`sub_6985C0`）。
串流內部型別：u8/u16/u32 原生讀取；string = `u32 len + bytes`（無 NUL，
`sub_6997B0`）。同一格式也用於網路推送的 payload（inferred：商店三表
由封包 payload 直接餵入同一解析器並寫回快取，proved 寫回行為）。

已知快取檔：`stringtable.ini`、`fxstock.ini`、`packagemap.ini`（§6）、
`fxdynmapinfo.ssd`、`fxdynimginfo.ssd`、`multisvr.ssd`/`multisvrn.ssd`、
`channel2_%03d%s.ssd`、`qmarksfn.ssd`、`esfn.ssd`、`filterstr.ssd`、
`csysstr.ssd`。`multisvr.ini`、`channel01.ini`、`channel02.ini` 僅見
啟動時 `DeleteFileA`（`sub_5A97C7` L382837）——為舊版遺留清理，
現行格式已改 `.ssd`（inferred）。

## 6. 商店 / 道具 / Avatar 資料與 ID 對應

### 6.1 商店三表（CShopItemMan，proved 流程）

三表皆為伺服器權威資料：本機快取版本（串流 adler，`sub_6984B0`）與伺服器
告知值不符或無快取時，送出請求封包（CSendPacket opcode）：
**fxstock=276、stringtable=278、packagemap=281**（L362613/362675/362644）；
收到 payload 後解析並寫回對應 `.ini` 快取。payload 皆 `u16 count + 記錄[]`：

- **stringtable**（`sub_594136`）：`u32 id; string text` → id→字串 map。
  字串 ID 語意由使用點決定（unknown 全表，需樣本）。
- **packagemap**（`sub_59426D` + `sub_5886A9`）：每筆 4×u32，
  以第 1 欄為 key（inferred：package id → 其餘 3 欄為組成/對應 id）。
- **fxstock / ShopItem**（`sub_593FF6` + `sub_588ED2` L351770）：欄位序
  `u32 id, u8 category, string, u16, u16, u32, u32, string, u32, u32,
   u16, u8, u16, u16, u16, u32, u8, u8, u32, u16, u32`；
  以 `id` 為 map key（`map<u32, ShopItem*>`）。category 已知值域
  1–38 與 100（分類函式 `sub_588733` 的 switch，proved 值域）；
  兩字串 inferred 為名稱與圖示/路徑，其餘數值（價格、期間、限制…）
  語意 unknown，需樣本 + UI 使用點交叉。

### 6.2 道具/角色屬性表（pack 內 Attr，proved 格式）

- `Attr/ItemAttr`（`sub_588213` L350995）：檔頭 3×u32（前二欄存全域、
  第三欄 ship 數）；ship 記錄：`u32, u32, string<64, u32, 2×u32, 5×u32`；
  之後至檔尾為 item 記錄（上限 256）：`string<64 name, string<64 name2,
  u32 weight?, u32, u32, 5×u32`。**item id = 記錄索引**（0-based），
  名稱如 `Item/ItemSensor` 可反查索引（`sub_58667F`）；`weight` 欄用於
  32768 格機率表（proved 用途，名稱 inferred）。欄位其餘語意 unknown。
- `Attr/BomberAttr`（`sub_5C6920` L409874）：記錄至檔尾：
  `string≤53 name, 9×u32`（其中一欄 clamp ≤10）；name 衍生
  `Prepare/<後段>`、`<name>_Emotion/_Display/_Portrait` 圖名；
  依一欄值分兩組（各上限 32，proved）。**character id = 記錄索引**
  （inferred，由 `408*id` 定址與名稱字元推導 avatar 圖名，見下）。

### 6.3 Avatar / 裝飾 ID → 圖名（proved 格式字串）

- Avatar 裝飾：`AvatarDeco/<code>`、`CharDeco/<code>`、`BombDeco/<code>`、
  `IDDeco/<code>`、`ObjectTable/<code>`，其中 `<code>` 由
  `sub_440DB3` 組成：`A%02d_%1d{0|1}_%04d`（首欄由 BomberAttr 名稱
  第 55/56 字元算出，proved 公式；其餘欄位來源因 Hex-Rays varargs
  遺失而 unknown）。
- Icon：`Icon/Bomb%03dicon`、`Icon/CharDeco_%c%04dIcon`（%c = 類別+ 'A'）、
  `Icon/ItemIDdeco_C%03d`、`Icon/Emotion_%c%03dIcon`、
  `Icon/GradeDeco_S%03dicon`、`Icon/LadderDeco_%c%03dicon`（%c = id/1000+'@'）、
  `Icon/<name>icon`、`Icon/Slot000`（預設）（`sub_57C546` 起，L339441，proved）。
- 網路側 avatar 資訊 `CNMAvatarItemInfo`：`u8 + u32`（`sub_404820`）；
  `CNMAvatarFullInfo` 再加 `u8, u16, u16, 38×(u32,u32)`（proved 序列化序；
  欄位語意屬 packet 任務範圍，此處僅記 ID 對應：u32 推定為 shop/avatar
  item id，inferred）。
- `CAvatarMan` 本體僅 ctor/dtor 被標記（L63461），實際邏輯在
  CAvatarContext*/CGOAvatar（inferred）。

### 6.4 其他邏輯路徑命名（proved 存在，見 csv）

前綴統計（exe 字串去重）：`Wave/`145、`Shop/`126、`Item/`118、`Etc/`80、
`Game/`79、`Tutorial/`35、`Prepare/`19、`Effect/`19、`Icon/`13、
`ObjectTable/`5、`Mp3/`5、`Character/`3、`Theme/`3、`Map/`2、`Attr/`2 等。
`ObjectTable/ObjectTable`、`ObjectTable/CharTEObjectTable`、
`ObjectTable/EmoTEObjectTable` 為物件模板表（格式 unknown，需樣本）。

## 7. XML / 其他鬆散檔案（proved）

- TinyXML 解析：`PopupEvent/config.xml`（邏輯名稱經 pack? inferred；
  元素 PopupEvent/EventType/Dialog/MainImage…）、`xml/init` 與 `init.xml`
  （`sub_5CF579`：名稱補 `.xml`）、mapscript（§4）。
- `UserList.xml` / `FileList.xml`：以 `%s\%s` 組本機路徑（L548274/L549115），
  inferred 為下載/更新清單（屬 patcher/WDA 範疇）。
- 字型 `CxUni.fft` 等 4 個 `.fft`（CFxFontReal，格式 unknown）。
- 公會徽章 `%s\%d.jpg` 本機快取 + 遠端 URL 模板（L24044）。

## 8. 未解與所需樣本

| # | 未解 | 需要 |
|---|---|---|
| 1 | `.idx/.idd` 實際 entry 清單、名稱排序、offset 對齊、version 0 vs 15 分布、mask/crc 使用率 | 任一 pack 的 `.idx+.idd`（或 `.pak`）樣本 |
| 2 | I16 像素編碼（16-bit/RLE/alpha）、frame +32..47、Alpha 檔頭第 4 欄、desc 寬高順序確認 | 一筆 I16 entry 明文（或含 I16 的 pack） |
| 3 | Map entry 欄位語意、mapscript 邏輯名稱、map id 順序穩定性 | 一筆 `Map/*` entry + 對應 mapscript |
| 4 | ShopItem 數值欄語意、stringtable 全表、packagemap 後 3 欄 | 三表任一快取檔（`*.ini`）或伺服器 payload |
| 5 | ItemAttr/BomberAttr 數值欄語意、ObjectTable 格式 | pack 樣本（同 #1） |
| 6 | CRC32 多項式（`sub_668DE0` table 生成）、`_mm` entry 實際命名 | 靜態分析可解 / pack 樣本 |
| 7 | WDA 下載目錄前綴、pack 名推導規則全貌、`wda.lst` 格式 | 執行期設定/清單檔樣本 |
| 8 | `.fft` 字型格式、Dyn I16 內容是否同 I16 | 對應鬆散檔樣本 |

伺服器實作相依結論（inferred）：Server 需能提供商店三表 payload
（SmartStream 格式 + 版本 adler）並回應 opcode 276/278/281 請求；
素材本體（pack）由 patcher/WDA HTTP 下載分發，不經遊戲封包
（proved 分發路徑存在；伺服器是否需自架下載站屬部署決策）。
