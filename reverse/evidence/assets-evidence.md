# Assets 證據索引（VA + C 匯出行號）

來源：`CA.exe_0_y06j.c`（714,339 行）。函式 VA 為 Hex-Rays marker；
行號為該函式 marker 起始行（除非另註）。完整萃取：`analysis/assets.json`。

## Pack 系統
- `0x005A3257` L376929 — 掛載 Fx(key 0x719CAB30)/CharTE/EmoTE(key 0x5B201FC)，失敗 throw（L376948–376957）
- `0x006749C0` L566784 — CPackSysMan::AttachPack：`%s.idd` mmap + `%s.idx` 讀取/解密/解析；header version 0/15、entry name_len 1..127、144B 記錄（L566862–566941）
- `0x00673F40` L566330 — CMemoryMappedFile open（"Can't open a packing file." L566350）
- `0x00673520` L565823 — FindEntry：pack 逆序 + `_mbsicmp` 二分搜尋
- `0x00673750` L565949 — CDataFile::Open（複製 144B 記錄至 +8）
- `0x00672D40` L565344 — CDataFile::Read（pos/size 檢查 + memcpy）
- `0x00673110` L565539 — .idx XOR 鏈解密
- `0x006731A0` L565600 — entry XOR 解密（常數 0x9C6C95CE、多項式 i*i*(i+966)*(i+2020)）
- `0x00674590` L566617 — CData::Load：mask==0 明文/`_mm` zlib（L566660 子字串、L566662–566673 u32×2+zlib）；mask!=0 解密+CRC 驗證（L566689–566710）
- `0x00668E80` L555825 — MSB-first CRC32（init=mask）
- `0x006558B0` L539408 — zlib 1.1.4 uncompress；`0x006557E0` L539371 — compress
- `0x00673B50` L566106 — CPackSysMan ctor（5 vector + CS@+68）；`0x00674170` L566415 dtor
- `0x00674320` L566497 — DetachPack（平行 vector 長度檢查）

## .pak / WDA
- `0x005DAAB1` L428194 — 打包 PACK0001（L428223）+ idx/idd 兩 chunk（u32 comp,u32 raw,zlib L428237–428245）
- `0x005DACA8` L428259 — 解包（magic 檢查 L428289）
- `0x005DAE90` L428322 — 讀 raw sizes
- `0x005DBFA4` L429387 — WDA 完成：idx/idd 存在直接掛載否則解 pak（L429441–429459）、ObjectTable 重載（L429466–429477）
- `0x005DC2C5` L429501 — 本機 pack 或 HTTP 下載；`0x005DC57C` L429668 — 邏輯名→.pak
- `0x005DBCDF` L429225 — CWDAAgent ctor（下載目錄建立、.pak 探測 L429258）

## I16 / ImageLib
- `0x00678590` L570203 — CDataI16::Load（version==2 L570252、desc 8B、frame 48B、u32 len+pixels L570294–570306）
- `0x00599344` L367229 — CDataI16Alpha::Load（檔頭 16B、sub_672450 alpha 轉換）
- `0x0059A093` L368148 — CDataI16Character::Load（LayerStatic/LayerAdjust L368204、直讀 CDataFile 不解密）
- `0x00599242`–`0x005992E8` L367139 起 — frame getter（RECT +16..31、image_index +12）
- `0x00672110` L564921 — 像素轉換分派（模式 0..6）
- `0x0066A350` L557170 — CImageLib ctor（hash 400/100）；`0x0066A4D0` L557232 GetI16；`0x0066A6A0` L557312 GetJpg
- `0x0059D3D7` L371522 起 — CFxImageLib ctor 預載 Shadow/Shadow、Etc/Cursor、Etc/LevelIcons、Ladder/*
- `0x0059D5EB` L371641 起 — (Outlined) 道具圖 + Icon/ WDA；`0x0059D7D5` Alpha；`0x0059D8D4` Character `%s/%d`；`0x0059D9E5` Avatar `%s/%s/%d`
- `0x0059D1E0` L371450 起 — `I16\*.I16` 鬆散動態圖掃描（id_ver 解析、保留最高版）

## Sound
- `0x0066A890` L557394 — CSoundMan ctor（AIL 22050/16/2、16+1 handles）
- `0x0066AF20` L557732 — PlayWaveById（表 off_917F70、".wav" L557767）
- `0x0066B360` L557892 — PlayMp3ByName（".mp3" L557933）；呼叫點 "Mp3/Prepare" L162352、"Mp3/StageChannel" L181687
- Wave 表 VA 0x917F70 共 143 筆（ID 0–142），萃取於 assets.json
- CSoundMan 初始化設表：L377851–377860（sub_66A9E0 設 Wave 表）

## Map
- `0x004E8597` L207952 — CGameMapInfoList 枚舉 Map/* entry 並解析檔頭
- `0x004EF35C` L214359 — map id→名→`Map/%s` 載入
- `0x004E6547` L206203 — CGameMap ctor（195 格陣列）
- `0x004DFE20` L199509 — CDynamicMapMan 串流解析；`0x004E00D9` L199625 起 fxdynmapinfo.ssd 讀（L199633）；寫回 L199664
- mapscript XML：`0x0046E589` 區外，解析點 L205352–205359（TiXmlDocument + "mapscript"）、XPath 使用點 L240116 起、L244148 起、L245420 起

## SmartStream / 商店三表
- `0x00699410` L598226 — 讀檔（"ssi1" L598243 + adler + payload）
- `0x006989C0` L597654 — 寫檔（"ssi1" L597668）
- `0x006991E0` L598131 — payload magic byte 24（"wrong magic number" L598142）
- `0x006984C0` L597333 — body flag 0 原始 / 1 zlib；`0x006985C0` L597394 — 編碼（壓縮門檻）
- `0x00658610` L541933 — Adler-32 變體（mod 0xFFF1）
- `0x005997B0`→`0x006997B0` L598367 — string = u32 len + bytes
- `0x00593FF6` L362410 — fxstock→ShopItem（寫回 L362442）；`0x00588ED2` L351770 — ShopItem 欄位序；`0x00588733` L351305 — category 值域
- `0x00594136` L362483 — stringtable（u32 id + string，寫回 L362530）
- `0x0059426D` L362543 — packagemap（寫回 L362578）；`0x005886A9` L351285 — 4×u32
- 版本比對/請求：fxstock opcode 276 L362613、packagemap 281 L362644、stringtable 278 L362675
- 快取版本讀取：`0x00589264` L351969 起（stringtable/fxstock/packagemap .ini）
- `0x005A97C7` L382837 — DeleteFile multisvr.ini/channel01.ini/channel02.ini（L382840–382842）

## Item / Bomber / Avatar ID
- `0x00588213` L350995 — Attr/ItemAttr 解析（L351044）；item 記錄上限 256、名稱反查 sub_58667F
- `0x005C6920` L409874 — Attr/BomberAttr 解析（L409913）
- `0x005876EA` L350355 — CItemResourceMan dtor（256×CItemAttr 244B + 256×CShipAttr 192B）
- `0x005934D0` L361870 — CShopItemMan（map<u32,ShopItem*>）
- `0x00440CB4` L63460 — CAvatarMan ctor/dtor（僅此）
- `0x00440DB3` L63566 — avatar code `A%02d_%1d{0|1}_%04d`；路徑組裝 L63879 Icon、L63901 ObjectTable、L63923 AvatarDeco、L65684 BombDeco、L77913 CharDeco、L78989 Character、L392467 IDDeco
- `0x0057C546` L339441 起 — Icon 格式字串群（Bomb/CharDeco/ItemIDdeco/Emotion/GradeDeco/LadderDeco）
- `0x00404820` L3925 — CNMAvatarItemInfo u8+u32；`0x0040D4E6` L14381 — FullInfo 追加欄位

## XML / 其他
- PopupEvent/config.xml L104083、xml/init 與 init.xml L418676、UserList.xml L548274、FileList.xml L549115
- .dat：exe 字串僅 `.data` section 名（assets.json exe_string_extension_counts）
