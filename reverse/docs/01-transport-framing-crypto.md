# 01 — Transport, Framing & Crypto

來源：`CA.exe`（PE32 x86）與 Hex-Rays 匯出 `CA.exe_0_y06j.c`（714,339 行）。
每項結論標 **proved**（底層實作直接證明）／**inferred**（由呼叫端推論）／**unknown**。
引用格式 `VA / L<行號>`；完整索引見 `evidence/transport-evidence.md`，機器可讀萃取見
`analysis/transport.json`（`scripts/extract_transport.py` 可重跑）。

## 0. 總覽（proved）

兩條 TCP 通道共用同一 `CPacketSocket` 引擎，只差 opcode 寬度與 framing 偏移 1 byte：

| 通道 | 送出類別 | 接收類別 | opcode | 典型 degree |
|---|---|---|---|---|
| Game | `CSendPacket`／`CSendPacketBase` | `CReceivedPacketBase` | u16，payload 首欄位 | client→server **2**；server→client 握手前 **0**、握手後 **3** |
| Connect | `CSendPacketConnect` | `CReceivedPacketConnect` | u8，payload 首欄位 | **0**（登入回應） |

另有 UDP peer 通道（`CSendPacketUDP`，degree 0，opcode u16 明文），見 §8。

「degree」（cipher degree，0–3）同時決定三件事：(a) payload 內欄位是否 XOR 混淆、
(b) payload 是否整體加密、(c) length 欄位寬度與 trailer CRC 種類。degree 不是 wire
上傳輸的欄位——收發雙方必須事先約定（packet 物件的 degree 決定送出格式；socket 的
degree 決定接收解析格式）。

## 1. 類別與物件佈局（proved）

### 1.1 Packet 物件（`CMemBlock` 基底）

`CSendPacketBase` ctor `0x695570/L594620`、`CReceivedPacketBase` ctor `0x695850/L594807`、
`CSendPacketConnect`／`CReceivedPacketConnect` 同構。欄位（dword 索引）：

| 索引 | byte offset | 意義 |
|---|---|---|
| +0 | 0 | vtable |
| +2 | 8 | buffer capacity（`CMemBlock`） |
| +3 | 12 | buffer ptr（`CMemBlock`） |
| +4 | 16 | buffer type（0=malloc，1=pool） |
| +5 | 20 | opcode（送出）／已解碼 opcode（接收） |
| +6 | 24 | 送出：已寫長度（write pos）；接收：payload 長度 |
| +7 | 28 | 送出：degree；接收：read cursor |
| +8 | 32 | 接收：degree（送出物件無此欄位） |

初始 capacity `0x40`（ctor 傳 `0x40u` 給 `CMemBlock`，`0x69BE80/L600109`）。

### 1.2 `CPacketSocket`（`0x699890/L598401`）

繼承 `CSocket`（欄位 +0..+7；+2 = SOCKET handle，+3..+6 = sockaddr_in 內容，
+7 = connected flag）。`CPacketSocket` 新增：

| 索引 | 意義 | 初值／設定者 |
|---|---|---|
| +8 | 接收 degree（0–3，`setDegree 0x6999F0/L598447`，≥4 忽略） | 0 |
| +9 | header key index `k`（見 §5） | 0；由首個接收封包推導或 `0x699A10/L598459` 設定 |
| +10 | header 常數（recv 方向） | 102（`0x699A30/L598468`） |
| +11 | header 常數（send 方向） | 192 |
| +12 | header 常數（mix） | 231 |
| +13 | recv cipher key（同時是 CRC seed） | 40（`0x699A50/L598478`） |
| +14 | send cipher key（同時是 CRC seed） | 40 |
| +15 | recv key 每包增量 | 3 |
| +16 | send key 每包增量 | 3 |
| +17 | recv buffer 上限 | `0x1FFFE`（`CClientSocket` ctor `0x5789C0/L335084`） |
| +18..+22 | recv `CMemBlock`（capacity +20、ptr +21） | `0x1FFFE` |
| +23..+27 | send `CMemBlock`（capacity +25、ptr +26） | `0xC000` |
| +28 | recv buffer 已填長度 | 0 |
| +29 | send buffer 已填長度 | 0 |
| +30 | header key 已知 flag | 0 |
| +31 | 最近一次接收的 header byte | -1 |

`CClientSocket` ctor 明確呼叫 `setHeaderConstants(102,192,231)` 與
`setCipherKeys(40,40,3,3)`（L335090–335091）；`CNetworkFacade::connect`
`0x5D82E1/L425904` 建立 socket 後再設一次相同值。

### 1.3 vtable（proved，由 PE `.rdata` 直接讀出，見 transport.json）

`CClientSocket` vtable `0x7BF61C` 關鍵 slot：

| slot | offset | 目標 | 意義 |
|---|---|---|---|
| 3 | 12 | `0x69AEE0` | create socket |
| 4 | 16 | `0x69B190` | close |
| 5 | 20 | `0x69B7F0` | raw `recv` |
| 6 | 24 | `0x69B8F0` | raw `send` |
| 7 | 28 | `0x6999F0` | setDegree |
| 8 | 32 | `0x699A10` | setHeaderKey |
| 9 | 36 | `0x699A30` | setHeaderConstants |
| 10 | 40 | `0x699A50` | setCipherKeys |
| 11 | 44 | `0x699AB0` | check/derive recv header byte |
| 12 | 48 | `0x699B20` | write send header byte |
| 13 | 52 | `0x578A8C`→`0x699D60` | extract connect packet |
| 14 | 56 | `0x578A59`→`0x699C50` | extract game packet |
| 15 | 60 | `0x699F40` | enqueue connect packet |
| 16 | 64 | `0x578B32`→`0x699E70` | enqueue game packet |
| 17 | 68 | `0x69A010` | enqueue raw bytes |
| 18 | 72 | `0x69A070` | flush send buffer |
| 19 | 76 | `0x699B80` | send connect（失敗則 flush） |
| 20 | 80 | `0x699B50` | send game（失敗則 flush） |

## 2. TCP 底層（proved）

- `CSocket::create 0x69AEE0/L599447`：`socket(2, 1, 0)` = AF_INET / **SOCK_STREAM** / 預設協定。
- `connect 0x69B020/L599510`：sockaddr_in（family=2、port/IP 已由呼叫端 htons/htonl，
  `0x5D82E1`），成功設 connected=1。無 TLS、無額外握手 bytes。
- `recv 0x69B7F0/L599800`：`recv(handle, buf, len, 0)`；<0 時 log 並回 0
  （注意：peer 正常關閉 recv 回 0，與錯誤不可區分——上層以 0 處理）。
- `send 0x69B8F0/L599832`：`send(handle, buf, len, 0)`；==-1 時 log 並回 0。
- 可讀性：`select` timeout（`0x69B060/L599524`）；連線後改 `WSAAsyncSelect`
  （事件 33 = FD_READ|FD_CLOSE，`0x5D8B10/L426310`）。
- 接收迴圈 `0x699BE0/L598603`：connected 才收；`select(0ms)` 不可讀回 11；
  recv buffer 滿回 13；一次 `recv` 填入剩餘空間，累計 +28。回傳碼：1 未連線、
  10 recv 回 0、11 無資料、12 收到資料、13 overflow。
- 送出是 buffered：encode 後 append 到 send buffer（+29），`flush 0x69A070/L598819`
  一次 `send`，未送完的 memmove 保留。`CSendPacket::send 0x57B757/L338498` 經
  `CNetworkFacade`（global `dword_92E2E8`）→ socket slot 20；回傳是否成功。
  **注意**：enqueue 成功 ≠ 已送到 wire；flush 由主迴圈/`0x5D841B` 觸發（inferred 時機）。

## 3. Framing（proved）

設 payload `P` = packet buffer 內容（首欄位 opcode，其後各欄位；degree≥1 時欄位已
XOR 混淆，見 `02-serialization-primitives.md`），`n = len(P)`。

### 3.1 Game 通道（encode `0x695E20/L595235`、decode `0x6963B0/L595544`、
長度解析 `0x6965C0/L595625`、總長 `0x6955F0/L594656`）

| degree | wire 佈局 | 總長 |
|---|---|---|
| 0 | `[hdr][?][len u16 BE 明文][P 明文，opcode 經 substitution]` | n+4 |
| 1 | `[hdr][?][len u16 BE ^0xA569][cipher(P)][CRC32 BE 明文]` | n+8 |
| 2 | `[hdr][?][len u16 BE ^0xA569][cipher(P)][CRC8]` | n+5 |
| 3 | `[hdr][?][len u32 BE ^0x96CA5395][cipher(P)][CRC8]` | n+7 |

- `len` = **payload 長度 n**（不含 header/length/trailer）。
- byte[1]（表中 `?`）：encode 從不寫入、decode 從不讀取（objdump 核對
  `0x695E20` 只寫 offset ≥2 與 header byte 由 `0x699B20` 寫 offset 0）。
  **unknown**：保留欄位或未初始化殘值；server 實作應忽略接收值、送出填 0（inferred 安全）。
- degree 0 時 P 明文，但 opcode 兩 byte 經 header substitution 表變換（§5.2），
  且僅當 send cipher key ≠ 0 時（實務上 key 從 40 起、永不為 0，見 §6）。
- degree ≥1 時 P 整體經 payload cipher（§6.1），CRC 對**加密前**的 P 計算（§6.2）。

### 3.2 Connect 通道（encode `0x6969F0/L595838`、decode `0x696F60/L596151`、
長度解析 `0x697150/L596229`、總長 `0x695930/L594864`）

與 Game 完全相同，但**少 byte[1]**：length 在 offset 1、payload 緊接其後。

| degree | wire 佈局 | 總長 |
|---|---|---|
| 0 | `[hdr][len u16 BE][P，opcode u8 經 substitution]` | n+3 |
| 1 | `[hdr][len u16 ^0xA569][cipher(P)][CRC32 BE]` | n+7 |
| 2 | `[hdr][len u16 ^0xA569][cipher(P)][CRC8]` | n+4 |
| 3 | `[hdr][len u32 ^0x96CA5395][cipher(P)][CRC8]` | n+6 |

### 3.3 接收端切包（proved，`0x699C50/L598629` game／`0x699D60/L598669` connect）

1. 未連線回 1；buffer 空回 2。
2. 以 socket degree 設定 packet degree；取 buffer 首 byte 為 header byte，
   經 slot 11 檢查（§5.1），失敗回 6（**不消耗 buffer、不推進 key**——串流會卡死，
   實務上導致斷線處理，inferred）。
3. 由 length 欄位算總長：資料不足（< 最小 header）回 2 等待更多；
   degree 非法回 3；總長 > recv 上限 `0x1FFFE` 回 5（但仍嘗試 decode 已收部分）；
   總長 > 已收長度回 2。
4. decode + CRC 驗證，失敗回 7（同樣不消耗 buffer）。
5. 成功：memmove 移除該包，**recv key += 3**，回 0。

送出端 enqueue（`0x699E70/L598709`／`0x699F40/L598755`）：總長 ≤0 回 3；
send buffer 不足時倍增（最多嘗試 2 次倍增，仍不足回 14）；encode 失敗回 8；
寫 header byte；**send key += 3**；回 0。raw enqueue `0x69A010` 不做 framing、
不推進 key（用途 unknown，未見遊戲邏輯呼叫證據）。

## 4. Degree 的實際使用（proved）

| 方向／情境 | degree | 證據 |
|---|---|---|
| client→server Game（`CSendPacket` 兩種 ctor） | **2** | `0x57B628/L338421`、`0x57B65B/L338431` 均傳 degree=2。兩 ctor 差異僅在 opcode enum 型別（呼叫端 opcode 範圍 0–46 vs 64–338，見 transport.json），wire 格式相同 |
| client→server 登入等 connect 階段封包（opcode 2/6/11/31…） | **2**，但走 **Game framing** | `CSendPacketBase(opcode,2)` + `sub_5D842A`→slot 20（game send），如 `0x5D8BD8/L426350`。即「connect 階段」≠ Connect 通道 |
| server→client 登入回應 | **0**，Connect framing（opcode u8） | socket degree 初值 0，`0x5D8B10` 以 connect 通道等待，handler `0x5D86DD/L426131` 以 u8 opcode + i16/i16/u32 解析 |
| server→client 握手後 Game | **3** | handler 內 `setDegree(3)`（L426171、L426191）；頻道進入流程 `0x5A1E40/L375877` 在收到 opcode 189、2 後 `setDegree(3)`，再收 opcode 1、53 |
| UDP peer | **0** | `CSendPacketUDP` ctor `0x57B6FA/L338472` 傳 degree=0 |
| `CTypedPacket<enGameServerPacket>`／`<enGameClientPacket>` | 3（型別標記） | selector ctor `0x436819/L52874`、`0x4377A7/L53687` 均 degree=3。**unknown**：此 typed layer 與 `CSendPacket` degree 2 的關係（僅見 PUserInfoResult/PTimebomb 等少數類別），不可據此推論一般 client→server degree |

Degree 1 在 client 送出路徑**未見使用**（無 ctor 傳 1）；僅引擎支援（CRC32 trailer）。
server→client 是否曾用 degree 1：unknown。

## 5. Header byte 與 opcode substitution（proved）

### 5.1 Header byte（每包 1 byte，位於 wire offset 0）

送出（`0x699B20/L598539`，objdump 核對）：
```
if sendKeyInc != 0: hdr = ((k + 231) ^ (192 + sendKey)) & 0xFF
else:               hdr = 192
```
接收檢查（`0x699AB0/L598513`）：
```
if k 已知:
    expected = ((k + 231) ^ (102 + recvKey)) & 0xFF   # recvKeyInc==0 時 expected=102
    接受 iff hdr == expected
else:
    k = ((hdr ^ (102 + recvKey)) - 231) & 0xFF;  k已知 = true;  接受
```
即 **首個 server→client 封包的 header byte 隱含傳遞 k**：server 選 k 後以
`hdr = ((k+231) ^ (102+40)) & 0xFF` 送出，client 反推 k，之後雙向 header byte
都由 k 與各自 key（每包 +3）決定，兼作串流同步／完整性檢查。
方向常數不對稱：server→client 用 102、client→server 用 192（client 送出時 k 可能
尚未知——登入封包在收到回應前送出，此時 k=0，hdr = ((0+231)^(192+40))&0xFF）。

k 的有效範圍：substitution 表只有 16 列（§5.2），故 **k ∈ [0,15]（inferred 上限）**；
client 反推不做範圍檢查，k≥16 時 degree-0 substitution 會讀到表外資料（proved 無檢查）。

### 5.2 `CPacketHeaderConverter` substitution（degree 0 專用）

- `0x69A0E0/L598857`：`enc[k][b] = byte_923D10[256*k + b]`
- `0x69A100/L598863`：`dec[k][b] = byte_924D10[256*k + b]`
- 兩表各 16×256 byte，位於 `.data`，每列皆為 0–255 的 permutation 且 dec 為 enc 的
  逆（萃取驗證：`dec_is_inverse_of_enc=true`，完整 hex 與 SHA-256 在 transport.json）。
  每列固定 enc[k][0]=0、enc[k][1]=1（觀察值，proved 由表內容）。
- 套用範圍：**僅 opcode byte**——Game 通道兩 byte 各自 substitution
  （encode `0x695E20` degree 0 分支；注意先取 opcode 低/高 byte 分別轉換後以
  u16 BE 寫回，淨效果為逐 byte 轉換）；Connect 通道一 byte。
  條件：對應方向 cipher key ≠ 0（encode 看 sendKey、decode 看 recvKey）。
- degree ≥1 時不套用（opcode 在 cipher 內）。

## 6. Payload cipher 與 CRC（proved）

### 6.1 Cipher（encrypt `0x695B00/L595015`、decrypt `0x695BA0/L595077`）

對 P 以 **little-endian u32** 為單位（注意與欄位 BE 不同）：
```
k0 = key ^ 0x53351D9C
C[0] = P[0] ^ k0
k_i = k_{i-1} - 1674226915        # 0x63CAAC E3，mod 2^32
C[i] = P[i] ^ P[i-1] ^ k_i        # i>=1，P 為明文（已混淆的欄位 bytes）
尾端不足 4 byte：逐 byte XOR 最後一個明文 u32 的低→高 byte
                   （無完整 u32 時用 k0 的低→高 byte）
```
Decrypt 為其逆：`P[0]=C[0]^k0; P[i]=C[i]^P[i-1]^k_i;` 尾端同法。
已用 Python 往返驗證長度 0–19（見 §9 測試向量）。

key 演進：每成功送/收一包，`key += 3`（32-bit 有號溢位行為未定義，實務上
40+3n 不會溢位；header byte 與 CRC seed 只取低 byte）。key 不重置於頻道切換
（切換是新連線，見 §7）；同一連線內 degree 切換不重置 key（`0x5A1E40` 證據）。

### 6.2 CRC（對加密前的 P、seed = 當前 key）

- degree 1：CRC32（`0x668E80/L555825`，表 init `0x668DE0/L555770`）：
  MSB-first，poly `0x04C11DB7`，`crc = table[((crc>>24)^b)&0xFF] ^ (crc<<8)`，
  seed=key（全 32-bit），無 final XOR；trailer 以 **u32 BE 明文**寫入。
- degree 2/3：CRC8（`0x668F90/L555915`，表 init `0x668EF0/L555862`）：
  poly `0x107`（x^8+x^2+x+1），`crc = table[(crc^b)&0xFF]`，seed=key&0xFF；
  trailer 1 byte 明文。
- decode 比對失敗回 0 → 上層回 7（§3.3）。

### 6.3 欄位層 XOR 混淆（degree ≥1）

P 內每個欄位寫入時即 XOR（u8^0x5A、u16^0xA569、u32^0x96CA5395、u64 低半
^0x71B18589、bytes 分塊），然後整體再 cipher。詳見 `02-serialization-primitives.md`。
即 degree 2/3 的 wire 是「欄位混淆 + 整體 cipher + CRC」三層。

## 7. 握手與頻道切換（proved 流程骨架；封包語意屬其他子任務）

1. **連線**：`CNetworkFacade::connect 0x5D82E1` 建 `CClientSocket`
   （degree 0、keys 40/40、增量 3/3、k 未知），TCP connect。
2. **登入送出**：opcode 2 等封包以 Game framing degree 2 送出
   （`0x5D8BD8`；帳號/密碼為 encrypted string，key `0x11223344`/`0x44332211`，
   見 02 文件）。此時 k=0（未知），header byte 以 k=0 計算。
3. **登入回應**：以 Connect framing degree 0 等待（timeout 10s、100ms 輪詢，
   `0x5D80A7`→slot 13）。首包 header byte 定義 k（§5.1）。
   Handler `0x5D86DD`：u8 opcode（須為 0）→ i16、i16（結果碼）、u32（**新 k**，
   經 slot 8 `setHeaderKey` 寫入並設已知 flag——覆蓋步驟 3 推導值）、
   string；成功時再讀若干欄位並 `setDegree(3)`。
   **注意**：u32 k 若 ≥16，後續 degree-0 substitution 越界；但 degree 切 3 後
   substitution 不再使用（inferred server 送小值）。
4. **之後**：server→client Game degree 3；client→server Game degree 2（不變）。
   改 `WSAAsyncSelect(FD_READ|FD_CLOSE)` 非同步收包。
5. **頻道切換**（`0x5A1E40/L375877`，同一連線）：送 opcode 0（degree 2）→
   收 Game 封包 opcode 189 → 收 opcode 2 → `setDegree(3)` → 收 opcode 1 →
   收 opcode 53。切換前該連線接收 degree 為何（可能已是 3、此為冪等設定）：
   **unknown**；opcode 語意屬封包盤點子任務。
6. **新連線**（換 server/頻道需重連時）：重建 socket，key/k/degree 全部重置，
   回到步驟 1（`0x5D82E1` 先關舊 socket）。

## 8. UDP（proved 部分）

- `CSendPacketUDP`：degree 0、opcode u16 明文、欄位明文 BE（與 Game degree 0
  相同序列化，但**無** framing/header/CRC——packet buffer 直接交給 peer manager）。
  `send 0x57B792/L338522` 呼叫 global peer manager vtable+52，傳 packet 物件指標。
  **unknown**：peer manager 如何從 packet 取 buffer/length 並封裝（疑似讀 +3/+6，
  未追蹤該 vtable 實作）。
- 呼叫端 opcode 見 2 與 4（如 `0x4E8FDD/L208693` 位置同步、`0x57928D/L336087`
  週期性封包）；接收端以 `sub_697420` 把 datagram payload 灌入
  `CReceivedPacketConnect` 物件再以 cursor reader 解析（opcode u8 讀法，
  `0x5A2042/L375959`）——注意送出 opcode 是 u16、接收以 u8 讀首 byte 的不對稱
  為**觀察事實**，語意 unknown。
- MTUDP 層（`MTUDPClient`/`MTUDPPeer`，socket(2,2,0)=SOCK_DGRAM）：
  - bind 本地 port：`rand()%799+9200` 重試（`0x692A60/L592443`）；
    `SO_RCVBUF=4096`（setsockopt 0xFFFF/4098）；`WSAAsyncSelect(FD_READ)`。
  - datagram 格式（`0x693100/L592822`）：`[len u8][payload][CRC8]`，
    `len = payload_len+1`（含 len byte、不含 CRC），payload ≤254 byte，
    CRC8 seed 0、poly 0x107、涵蓋 `[len]+payload`。一 datagram 可串接多個
    這種 frame（接收 `MTUDPPeer::sub_5EBF73/L443601` 逐 frame 驗 CRC，
    `crc8(0, frame)==0` 為通過條件）。
  - 可靠層：`cQueueIn 0x695220/L594410` 以序號（cDataPacket +4108）重排、
    去重、依序交付；`cDataPacket` buffer 4096 byte。序號在 payload 內的
    位置/寬度與 ACK 格式：**unknown**（未深追 `sub_6943C0` 等）。
  - `recvfrom` buffer 4096。

## 9. 測試向量（由上述演算法計算，供 server 實作對照）

Game degree 2、sendKey=40、k=0、opcode=109、欄位：u8=1、string="AB"：
```
P（欄位混淆後） = a5 04 5b a5 6b e4 2b        # opcode^A569, 1^5A, len2^A569, 'A'^A5 'B'^69
cipher(P,40)    = 11 19 6e f6 ce e0 70
CRC8(seed=40,P) = 0x75
len field       = 7 ^ 0xA569 = 0xA56E (BE)
hdr             = ((0+231) ^ (192+40)) & 0xFF = 0x0F
wire = 0f ?? a5 6e 11 19 6e f6 ce e0 70 75     # ?? = byte[1] 未定義
# 2026-12-16 更正：原向量 hdr 誤寫 0xAB；231^232=0x0F，實作與測試依公式。
```
CRC32(seed=40, 同 P) = `0x4B5AD365`（degree 1 trailer 為 `4b 5a d3 65`）。

## 10. 未解（unknown）

1. Game framing byte[1] 的用途（encode 不寫、decode 不讀）。
2. k 的 server 選擇方式與保證範圍（表僅 16 列）。
3. Degree 1 是否曾在任一方向使用；typed packet degree 3 與 `CSendPacket`
   degree 2 的分工。
4. UDP peer manager 封裝 `CSendPacketUDP` 的方式、可靠層序號/ACK 格式、
   UDP opcode u16 送／u8 收的不對稱語意。
5. Raw enqueue（slot 17）用途；send buffer flush 的確切時機。
6. Header check/CRC 失敗後上層的確切處置（buffer 不消耗，推測斷線）。
7. 字串編碼（見 02 文件；疑似 CP949/ANSI，未證明）。
