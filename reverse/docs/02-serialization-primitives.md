# 02 — Serialization Primitives

來源同 `01-transport-framing-crypto.md`。結論標 proved／inferred／unknown，
引用 `VA / L<行號>`。核心事實：**所有多 byte 整數為 big-endian**；degree 0 明文，
degree 1–3 欄位先 XOR 混淆（本文件），之後整體 cipher（01 文件 §6）。

## 1. 寫入 API：wrapper → vtable impl（proved）

`CSendPacket`／`CSendPacketUDP`／`CSendPacketBase` 共用 vtable 佈局
（`0x7BF714`／`0x7BF784`／`0x7CE214`，由 PE 讀出，見 transport.json）。
公開 wrapper（slot 8–15）以目前 write pos（欄位 +6）呼叫 impl（slot 16–23），
再把 impl 回傳的寫入長度加到 write pos：

| wrapper | slot | impl | 型別 | 呼叫點數* |
|---|---|---|---|---|
| `CSendPacketBase::sub_695630` `0x695630/L594685` | 8→16 | `0x695FE0/L595313` | **u8/i8/bool**（1 byte） | 395 |
| `CSendPacket::sub_695650` `0x695650/L594696` | 9→17 | `0x696070/L595346` | **u16/i16**（2 byte BE） | 131 |
| `CSendPacket::sub_695670` `0x695670/L594707` | 10→18 | `0x696100/L595379` | **u32/i32**（4 byte BE） | 119 |
| `CSendPacket::sub_695690` `0x695690/L594718` | 11→19 | `0x696190/L595412` | **u64/i64**（8 byte BE，兩 int 參數） | 1 |
| `CSendPacket::sub_6956C0` `0x6956C0/L594729` | 12→20 | `0x6979B0/L596730` | **string**（std::string，u16 長度前綴） | 169 |
| `CSendPacket::sub_6956E0` `0x6956E0/L594740` | 13→21 | `0x697AD0/L596797` | **encrypted string**（string + u32 key） | 10 |
| `CSendPacket::sub_695710` `0x695710/L594751` | 14→22 | `0x696210/L595450` | **bytes**（ptr + 長度） | 9 |
| `CSendPacket::sub_695740` `0x695740/L594762` | 15→23 | `0x6962A0/L595483` | **smart-stream blob**（COSmartStream） | 1 |

\* 呼叫點數為 C 匯出中該名稱出現次數（含定義），由萃取腳本統計。

其他 slot：6 = `reset(opcode,degree) 0x695DF0/L595219`（重寫 opcode、pos 歸零後
寫 opcode）；7 = `reset(opcode) 0x6955B0/L594642`（保留 degree）；
24 = send（TCP `0x57B757`／UDP `0x57B792`）；25 = 另一 send 入口
（TCP `0x57B769` 經 facade slot 16 直接 enqueue）。

`CSendPacketConnect`（vtable `0x7CE294`）slot 佈局相同，impl 為另一份複製：
u8 `0x696B90/L595914`、u16 `0x696C20`、u32 `0x696CB0`、u64 `0x696D40`、
string `0x697BA0/L596849`、enc-string `0x697CC0/L596916`、bytes `0x696DC0`、
smart-stream `0x696E50/L596084`；wrapper 為 `0x695970/L594893` 起每 0x20 一個。
行為與 Game 版逐項相同（proved 比對）。

**Opcode 寫入**：ctor/reset 把 opcode 當一般欄位寫入 buffer 首位——
Game/UDP 用 u16 wrapper（`CSendPacketBase` ctor `0x695D70/L595201` 呼叫
`sub_695650`），Connect 用 u8 wrapper（`0x696940/L595804` 呼叫 `sub_695970`）。
故 opcode 受 degree 混淆/cipher 影響與其他欄位無異（degree 0 例外：substitution，
見 01 §5.2）。

## 2. 底層 byte 寫入／讀取（proved）

| 型別 | degree 0 明文 | degree 1–3 混淆 | 讀取（明文／混淆） |
|---|---|---|---|
| u8 | `0x669010/L555953`：`*p=v` | `0x669220/L556050`：`*p=v^0x5A` | `0x669110`：`*p`／`0x6693B0/L556147`：`*p^0x5A` |
| u16 | `0x669020/L555960`：BE | `0x669230/L556057`：BE(v^0xA569) | `0x669120/L556008`／`0x6693C0/L556153` |
| u32 | `0x669030/L555968`：BE | `0x669250/L556065`：BE(v^0x96CA5395) | `0x669130/L556018`／`0x6693E0/L556163` |
| u64 | `0x669060/L555978`：BE 全 8 byte | `0x669280/L556075`：**高 32-bit 明文 BE，低 32-bit BE(v_lo^0x71B18589)** | `0x669150/L556028`／`0x669410/L556173` |
| bytes | `memcpy` | `0x6692F0/L556089` 分塊 XOR（下） | `memcpy`／`0x669490/L556180` |

注意 u64 混淆的不對稱：只有低半 XOR（proved；server 必須照此實作，不可「修正」）。
讀取 u64 的 Hex-Rays 簽名回傳 int（eax=低 32-bit），cursor 仍前進 8；
高半是否經 edx 回傳：**unknown**（呼叫點僅 1 處，`sub_6975E0`）。

**bytes 混淆分塊**（`0x6692F0`／`0x669490`）：由前向後，剩餘 ≥4 用 u32 混淆、
=2–3 用 u16、=1 用 u8；即 XOR keystream 依「剩餘長度」而非絕對位置決定，
同一 bytes 在不同總長下混淆結果不同（proved）。例：`"AB"`（2 byte）→
`41^A5, 42^69`；`"ABC"` → u16 塊 + u8 塊 `43^5A`。

**有號／無號**：wire 相同，僅截斷/擴展差異。寫入參數皆 int，取低位 byte
（u8 取低 8、u16 取低 16）。讀取回傳：i8 `char`（符號擴展）、i16 `__int16`、
u32 `unsigned int`（呼叫端自行 reinterpret 為 i32）。bool 以 u8 寫入
（呼叫端傳 `x!=0`，如 L136162），讀取以 u8 後 `!=0` 判斷——無獨立 bool 型別（proved）。

**float/double**：**無專用 primitive**（vtable 無此 slot，proved）；
是否以 u32 bits 傳遞：unknown（未找到明確呼叫證據）。

**複合讀取**：`0x697680/L596536` 連讀 8×i16；`0x6976F0/L596550` 連讀 6×i16+u32；
`0x695760/L594773`／`0x6957E0` 以 u16 wrapper 連寫多個值（Hex-Rays 參數還原
不可靠，僅知為 u16 序列，unknown 細節）。

## 3. String（proved 格式；編碼 unknown）

寫入 `0x6979B0/L596730`（Game）／`0x697BA0`（Connect），參數為 `std::string*`
（SSO 佈局：`a3[4]`=end、`a3[5]`=capacity/SSO 標記、`*a3`=heap ptr 或 inline buffer）：

```
len = str.size()
if len > 0x7FFF: 寫 u16(0)，結束（靜默截斷為空字串）
else: 寫 u16(len)（受 degree 混淆）；寫 len byte 原始內容（degree≥1 時 bytes 分塊混淆）
```
- **無 NUL 結尾、無編碼轉換**：原始 byte 直接上 wire。編碼推測為 ANSI/CP949
  （韓國遊戲、codepage 949 出現於 `0x5CD595`），但 string primitive 本身不證明
  編碼 → **inferred**。
- 長度上限 0x7FFF（32767），超過寫空字串而非截斷內容（proved）。

讀取 `0x697D90/L596968`（Game）／`0x698000/L597097`（Connect），cursor 版
`sub_698270/L597226`（Game，94 呼叫點）／`sub_698330/L597246`（Connect）：
讀 u16 len → 檢查 `pos+2+len ≤ payload_len`，不足回 0 且不前進 →
複製到 64KB stack buffer（解混淆）→ `std::string::assign(begin,end)`
（本地補 NUL）。len 為 u16 故 ≤65535 < 64KB buffer，安全（proved）。

**Encrypted string**：寫入 `0x697AD0`：u16 len（同上上限）+ payload cipher
（01 §6.1）加密的字串 bytes，key 由呼叫端傳入常數。已見 key：
`0x11223344`（帳號）、`0x44332211`（密碼）、`0xAABBCCDD`（另一密碼欄位）
（`0x5D8BD8/L426350`、`0x5D85A0`）。注意此層加密**不**做欄位 XOR 混淆，
直接對原始 bytes cipher；之後整包 degree≥1 時再 cipher 一次。
讀取 `0x697EF0/L597039`／`0x698160/L597168` 為其逆（需傳相同 key）。

## 4. Smart-stream blob（proved）

`sub_695740` 寫入的不是 string 而是 `COSmartStream` 序列化緩衝
（長度 `0x698980/L597638` 欄位 +6、ptr `0x6989A0/L597646` 欄位 +5）：

- degree ≥1：寫 **u32 長度**（混淆）+ bytes（分塊混淆）。
- degree 0：直接寫原始 bytes（無長度前綴）——緩衝本身以
  `[magic 0x18][u32 LE 長度][data]` 開頭（`CISmartStream::SetBuffer
  0x6991E0/L598131` 驗證 magic 24、讀 native LE u32 長度，總長 = len+5）。
  注意此內層長度是 **little-endian**，與 packet 層 BE 不同（proved）。

讀取 `0x6967D0/L595738`（offset 版）／cursor `sub_697660/L596526`（18 呼叫點）：
degree≥1 先讀 u32 長度、複製並解混淆、交 `SetBuffer` 驗證，長度不符回 0；
degree 0 直接以剩餘 buffer 交 `SetBuffer`，回傳其宣告總長（超出 payload 回 0）。

## 5. 讀取 API（proved）

接收物件 cursor（欄位 +7）初始 0，**opcode 是第一個讀取欄位**
（dispatch 先讀 opcode 再讀其餘；如 `0x5A1E40` 連讀 i16 opcode 189/2/1/53）。
欄位 +5 的已解碼 opcode 僅供參考，cursor 不自動跳過。

| 型別 | Game cursor | Connect cursor | offset 版（不動 cursor） |
|---|---|---|---|
| i8 | `0x6974B0/L596383`（608） | `0x6977E0/L596597`（8） | `0x696670/L595661` |
| i16 | `0x697510/L596417`（303） | `0x697840/L596631`（4） | `0x6966B0/L595678` |
| u32 | `0x697580/L596450`（316） | `0x6978B0/L596664`（3） | `0x6966F0/L595694` |
| u64 | `0x6975E0/L596483`（1） | `0x697910/L596697`（1） | — |
| bytes | `0x697640/L596516`（25） | （同左，經 `0x696770`） | `0x696770/L595710` |
| string | `0x698270/L597226`（94） | `0x698330/L597246`（2） | `0x697D90`／`0x698000` |
| enc-string | 經 offset 版 `0x697EF0` | `0x698160` | 同左 |
| smart-stream | `0x697660/L596526`（18） | （同左） | `0x6967D0/L595738` |

所有讀取依 packet degree（欄位 +8）選明文/混淆底層函式；degree 非 1–3 時
（即 0 或非法值）走明文路徑（proved：條件為 `degree!=0 && degree-1<=2`）。

**越界行為**（proved）：固定寬度讀取若 `cursor+width > payload_len` 回 0 且
**cursor 不前進**；bytes/string/smart-stream 同理回 0。無例外、無錯誤旗標——
截斷封包與合法 0 值不可區分（server 產生封包時須保證完整）。

**Raw 灌入**：`0x696370/L595534`（Game）／`0x697420/L596349`（Connect）把任意
buffer 複製為 payload、cursor=0、opcode 取首 byte（degree≥1 時解混淆）；
UDP 接收用此路徑。注意 opcode 欄位 +5 永遠只取 **1 byte**（即使 Game 通道
opcode u16），與 dispatch 讀 i16 不一致——+5 不可作為 Game opcode 依據（proved）。

## 6. Buffer 成長與溢位（proved）

- 寫入 impl 統一模式：`need = pos + width`；若 `need > capacity`，
  新 capacity = `need>64 ? (need & ~63) + 64 : 64`（向上取 64 倍數），
  經 vtable slot 5 `CMemBlock::ReAlloc 0x69BD40/L600052`（realloc 或 pool）。
  初始 capacity 64。無上限檢查（32-bit `need` 溢位未防護，proved 無檢查）。
- `CMemBlock::Alloc 0x69BC30/L599985`：僅當需求 > capacity 才重新配置
  （釋放舊 buffer，**不保留內容**）；`ReAlloc` 保留內容。接收 decode 用
  Alloc 語意（slot 4）配置 payload 空間。
- 配置失敗擲 `CAppException("! CMemBlock can't handle memory")`。
- 寫入不檢查值範圍（截斷）；string >0x7FFF 靜默變空（§3）；
  bytes 長度由呼叫端負責，無上限。
- Wire 長度上限：length 欄位 u16（degree 0–2）→ payload ≤65535；
  degree 3 u32。但接收 buffer 上限 `0x1FFFE` 且 send buffer 倍增有限
  （01 §3.3），實務 payload 上限約 128KB（inferred）。

## 7. 對照表（server 實作速查）

```
writeU8(v)    : degree0 [v]                 degree>=1 [v^5A]
writeU16(v)   : BE16(v)                     BE16(v^A569)
writeU32(v)   : BE32(v)                     BE32(v^96CA5395)
writeU64(v)   : BE64(v)                     BE32(hi) || BE32(lo^71B18589)
writeBytes(b) : b                           chunkXor(b)   # 4/2/1 分塊，key 同上
writeString(s): u16(len)+bytes              # len>0x7FFF -> u16(0)；無 NUL
writeEncStr(s,key): u16(len)+cipher(bytes,key)
writeSmartStream(buf): degree0 raw buf      degree>=1 u32(len)+chunkXor(buf)
read*         : 上述逆操作；越界回 0 不前進
```
其中 u16/u32/u64/string 長度等「欄位」在 degree≥1 時混淆，cipher/CRC/framing
見 01 文件。測試向量見 01 §9。

## 8. 未解（unknown）

1. float/double 是否及如何傳遞（無 primitive）。
2. u64 讀取高半的回傳方式；u64 實際用途（呼叫點極少）。
3. 字串編碼（推測 CP949/ANSI，未證明）；是否允許內嵌 NUL（格式上允許，
   std::string assign 保留，proved 格式層面）。
4. `0x695760/0x6957E0` u16 序列寫入的確切簽名。
5. Encrypted string key 的完整清單（僅見 3 個常數）。
