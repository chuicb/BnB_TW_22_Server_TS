# 10 — UDP2 nibble objdump 核對 + general channel 最後靜態裁決（第三階段 E）

> 範圍：只用 `CA.exe` 與 `CA.exe_0_y06j.c` 靜態分析（C 匯出 + objdump 全 `.text` 絕對運算元掃描 + PE RTTI/vtable 實讀）。未寫 Server、未萃取素材。證據摘錄見 `evidence/udp2-general-evidence.md`，機器可讀結論見 `analysis/udp2_general.json`。
>
> 信心分級：`proved` = 指令/註冊/RTTI 直接證明；`inferred` = 脈絡推論；`unknown` = 無證據。

## 0. 裁決摘要

| 問題 | 裁決 | 信心 |
|---|---|---|
| UDP2 nibble 不對稱（send `(index<<4)\|(b&0xF)` vs recv low-nibble index） | **index 定義不同，不是 Hex-Rays 誤譯，也不是同 index 的協定 bug**。packed byte = `(owner_player_slot << 4) \| (ghost_index & 0xF)`；recv 只用 low nibble（ghost_index）選 ghost 物件，high nibble（player slot）不驗證、不使用 | proved（高） |
| General channel 是否存在 | **proved 不存在於本 build（作為可運作的 wire 通道）**。`CPacketDispatcher<enGeneralServerPacket>` 基礎設施存在且每包先被嘗試，但 creator 表在本 binary 內無任何寫入者、無 general creator/handler RTTI、無註冊呼叫，故 general dispatch 恆回 0（opcode 0 明確回 null；其餘讀到 BSS 零值）。小號 send 組與 game 組同 socket、同 Game framing、同 degree 2 | proved（高，範圍見 §2.5） |
| UDP recv opcode 集合 / peer header | 既有結論**不需修正**，僅 UDP2 欄位改名 `player_high_ghost_low`，並補 TCP 156 ghost 語意旁註（§3） | proved |

## 1. UDP2 nibble：objdump 逐指令核對

### 1.1 Send 端（`sub_4E8FDD`，0x004E8FDD，C L208684–208707）

Hex-Rays：`CSendPacketBase::sub_695630(v3, (unsigned __int8)(16 * n8) | v2[4] & 0xF);`
（`v2 = this + 24*n8 + 584`，cache entry stride 24）。

objdump 關鍵指令（完整摘錄見 evidence）：

```asm
4e901e: movzbl 0x4(%esi),%eax     ; esi = cache entry, +4 = low byte of stored n2
4e9022: and    $0xf,%al
4e9024: shl    $0x4,%bl           ; bl = low byte of n8 (cache index argument)
4e9027: or     %bl,%al
4e902c: push   %eax
4e902d: call   0x695630            ; write u8
```

與 Hex-Rays 逐項一致：mask 常數 `0xF`、shift 4、or、暫存器流（entry+4 → al，n8 → bl）皆無誤譯。唯一細節：n8 先取 low byte 再 `shl $4,%bl`，n8 ≥ 16 時高位在 byte 內回繞（實務 n8 ∈ 0..7，見 §1.3）。

封包其餘欄位亦核對：opcode 2（`push $0x2; call 0x57b6fa` CSendPacketUDP ctor，degree 0）、tag byte（`mov 0x929a7c,%eax; push 0xfa20(%eax)` = stage+64032）、state = entry+8 low byte、x = u16 entry+12、y = u16 entry+16。總長 9 byte（u16 opcode + tag + packed + state + x + y），與家族 03 一致。

### 1.2 Recv 端（`CGameStage::sub_4ECF93`，0x004ECF93，UDP2 分支 0x004ED10A，C L212675–212692）

```asm
4ed10a: cmpl   $0x9,0x18(%esi)     ; payload len must be 9
4ed116: call   0x6974b0            ; read u8 tag
4ed11b: cmp    0xfa20(%edi),%al    ; == stage+64032 ?
4ed129: call   0x6974b0            ; read u8 packed
4ed12e: mov    0x929a7c,%ecx
4ed134: mov    0xfb7c(%ecx),%ecx   ; ghost array base (this_6[16095])
4ed13a: and    $0xf,%eax           ; low nibble only
4ed13d: imul   $0x9c4,%eax,%eax    ; *2500
4ed143: lea    0x8(%ecx,%eax,1),%edi ; ghost object
4ed147: lea    0x8(%edi),%ecx
4ed14a: call   0x43827e            ; protected int ghost+8, must != 0
4ed157: lea    0x5c(%edi),%ecx
4ed15a: call   0x43827e            ; protected int ghost+92, must < 0
4ed169: call   0x6974b0            ; state (sign-extended)
4ed173: call   0x697510            ; x u16
4ed180: call   0x697510            ; y u16
4ed18f: call   0x457a5b            ; apply to ghost
```

與 Hex-Rays 一致：`2500 * (sub_6974B0(a2) & 0xF)`。high nibble 在指令層確實被丟棄（無 `shr $4`、無比較）。

### 1.3 兩個 index 的定義（裁決核心）

Send cache 的寫入者是 setter `sub_4E9121`（0x004E9121，C L208756），唯一呼叫端是 `CGOGhost::sub_457856`（C L82464）：

```c
v13 = sub_43827E(this + 104);   // ghost field +104 (protected int)
v2  = sub_43827E(this + 80);    // ghost field +80  (protected int)
sub_4E9121(cache, v13, v2, *(this+20), x, y, immediate);
```

setter 把 `v13` 當 cache index（stride 24，flush 迴圈 `sub_4E98FE` 只掃 0..7 共 8 個 entry），把 `v2` 存入 entry+4。Send 時 packed = `(v13<<4) | (v2&0xF)`。

兩個 ghost 欄位的設定者是 ghost 初始化 `sub_456811`（C L81478）：`field+80 = a2`、`field+104 = a3`、`field+92 = a4`。唯一呼叫端是 TCP recv 156 handler `sub_4ECDDB`（C L212442，`CGameStage::sub_4F6713` case 156）：

```c
v3 = read_u8();                 // first byte
v14 = read_u8(); v4 = v14 & 0xF;
v12 = sub_5A6B06(j, v4);
// 在 8 個 player 中找 protected field +45900 == v4 者
sub_437FB8(stage + 64232 + 12*v4, v3);        // player -> ghost 對照
v7 = ghost_base + 2500*v3 + 8;                // 以 v3 選 ghost 物件
if (v14 >= 0) { ghost.field+104 = v4; ghost.field+92 = v12; }
else sub_456811(v7, v3, v4, v12, 40*tile_b, 40*tile_a + 39);
```

即：

- **ghost field+80 = ghost_index**：TCP 156 首 byte，同時是 ghost 陣列（stride 2500）的索引。
- **ghost field+104 = owner player_slot**：TCP 156 第二 byte 的 low nibble（sign bit 表示初始化/更新），與 player 物件比對、cache 只有 8 格（player 數）。

因此 UDP2 packed byte 的正確解讀是：

```
packed = (owner_player_slot << 4) | (ghost_index & 0xF)
```

Recv 用 low nibble 以同一 stride-2500 陣列選 ghost，與 TCP 156 的 ghost_index 定義完全一致；high nibble 是冗餘的 owner 資訊（peer header 已帶 sender slot，見 §3），recv 不需要、也不驗證。這是**設計上的不對稱使用**，不是 bug：round-trip 時 ghost 選對，player 資訊只是被忽略。

### 1.4 邊界與相容注意事項（proved 行為）

- ghost_index 在 TCP 156/157 是完整 u8，但 UDP2 只傳 low nibble：ghost_index ≥ 16 時 UDP2 會選到 `ghost_index & 0xF` 的 ghost（截斷，proved 由 mask）。
- player_slot 實務 0..7；send 不 mask 再 shift，≥16 會在 byte 內回繞。
- Recv 不驗證 high nibble 是否等於 peer header slot 或 ghost 的 owner：只要 tag byte 等於 stage+64032、ghost+8 ≠ 0、ghost+92 < 0，任意 high nibble 都被接受並套用到 low-nibble ghost。Server/relay 若轉發 UDP2 應原樣保留 packed byte，不要「修正」nibble 順序。
- tag byte（stage+64032）既有文件稱 own_tag；本任務只證明 send/recv 等值檢查，其指派來源/語意（session tag 候選）仍 unknown，不影響 nibble 裁決。
- 旁註：家族 03 的 TCP recv 156 欄位表（`player_packed, tile_x, tile_y`）依本節證據應改讀為 `ghost_index u8, sign+player_slot u8, tile_y u8?, tile_x u8?`（x = 40*第二 tile byte、y = 40*第一 tile byte + 39，且 sign bit 決定是否續讀 tile）。本任務不改其他文件，僅在此記錄供後續修訂。

## 2. General channel：最後靜態裁決

### 2.1 基礎設施存在且被優先嘗試（proved）

- `CPacketDispatcher<enGeneralServerPacket>` singleton 全域 `dword_974D98`，ctor 0x005A46EA（C L377931），物件 0x28 byte（vtable 0x7C1000、handler multimap +8、factory 子物件 +32，factory vtable 0x7C0C08）。
- App 初始化 `sub_5A47A8`（C L378035–378040）同時 malloc 並建構 general 與 game 兩個 dispatcher。
- 主 socket 分派 `CMainWnd::sub_5AF822`（0x005AF822，C L388460）：cursor reset → general dispatch `sub_5AF7F0(dword_974D98)` → 失敗才 game dispatch `sub_5AF7BE(dword_92E708)` → 再失敗才 stage vtable+184。
- General factory create `sub_5AF34A`（0x005AF34A，C L388104）：讀 u16 opcode，opcode==0 回 null，否則 `creator = dword_975868[opcode]`，creator 為 null 回 null，否則 creator vtable+12 建包、再以 `sub_5AED35` 解碼。Game 版 `sub_5AF30E` 同構，表為 `dword_92E710`。

### 2.2 Creator 表寫入者全掃（proved 無寫入者）

Game 組的註冊模式先被證明，作為對照組：creator 子物件 ctor 把自己寫入表槽——

```asm
4b9f23: mov %esi,0x92e828    ; 0x92E710 + 70*4  (PUserInfoResult creator)
509ab2: mov %esi,0x92e9ec    ; 0x92E710 + 183*4 (PTimebombServer creator)
5af31f: mov 0x92e710(,%eax,4),%ecx   ; game factory read
```

全 `.text` objdump 絕對運算元掃描（方法見 evidence）：

| 掃描範圍 | 命中 | 結果 |
|---|---|---|
| general 表 `0x975868 .. 0x989680`（至下一個已知全域符號，20,358 個槽位寬） | 1 | 只有 factory 讀取 `5af35b: mov 0x975868(,%eax,4),%ecx`，**零寫入** |
| game 表 `0x92E710 .. 0x96E710`（恰 65,536 個槽位） | 3 | 2 個 creator 寫入（70/183）+ 1 個 factory 讀取 |
| general singleton `0x974D98` | 8 | getter/exists（無呼叫端）、ctor 設定、dtor/atexit 清除、cleanup 刪除、dispatch 使用；**無註冊用途** |
| general vtable `0x7C0C08` / `0x7C1000` | 各 2 | 只在 factory/dispatcher 自己的 ctor/dtor 設定 |
| register handler `sub_4BD4BA` 直接呼叫 | 2 | 皆 game（70 @0x4BD55D、183 @0x509C4F） |
| unregister `sub_4BB5FD` 直接呼叫 | 3 | game dtor ×2 + register 內部去重 ×1 |

補強掃描：

- 二進位全檔 dword 掃描指向 general 表範圍的值只有 1 個，即 factory 讀取指令本身的位移編碼；沒有 `lea/mov $0x975868` 把表基址載入暫存器做計算寫入，也沒有指向表槽的指標常數。
- Singleton getter `sub_5A1B89`/exists `sub_5A1B8F` 無任何直接呼叫端；PE 無 export directory，外部 DLL 無法經匯出符號取得 singleton（proved PE 結構）。
- 表位於 `.data` BSS 區（virtual size 大於 raw size），loader 零初始化；無寫入者 ⇒ 每槽恆 0 ⇒ general factory 對所有 opcode 回 null ⇒ general dispatch 恆回 0，封包必然落到 game/stage 分派。

### 2.3 RTTI / vtable 全掃（proved）

PE 字串中含 `General` 的 RTTI 只有三個：`CPacketDispatcher<enGeneralServerPacket>`、`CPacketFactory<enGeneralServerPacket>`、`TSingleton<CPacketDispatcher<enGeneralServerPacket>>`（另有無關的 `CNMGSGeneralSession`）。

不存在：`CPacketCreator<enGeneralServerPacket>`、`CPacketCreatorImpl<*,enGeneralServerPacket,*>`、`CPacketHandler<*,enGeneralServerPacket>`、`CServerPacketHandler<*,enGeneralServerPacket>`、`CTypedPacket<enGeneralServerPacket>`、`CPacketCipherDegreeSelector<enGeneralServerPacket>`，以及任何 `enGeneralClientPacket`。對照 game 組上述每一類都有 RTTI（creator impl 恰 2 個：70 與 183，與表寫入掃描吻合）。

General factory/dispatcher vtable 實讀（PE `.rdata`）：各只有 3 個有效槽（scalar deleting dtor + 2 個 CObject 槽），create/dispatch/register 不是 virtual，而是模板自由函數實例化（`sub_5AF34A`/`sub_5AF75F`/`sub_5AF7F0`）；不存在 general register 實例化的呼叫證據（singleton 從未被傳給註冊函數）。

靜態初始化器：general dispatcher 不是靜態物件，而是 app 初始化時 heap 建構（§2.1）；全 `.text` 掃描已涵蓋 CRT 靜態初始化區（0x79xxxx–0x7Axxxx）的絕對運算元，沒有任何初始化器寫 general 表或註冊 general handler。Hex-Rays 把註冊併入其他函數的疑慮（docs/07 Q1 假設 a）被 objdump 全掃排除：寫入指令若存在，必然以絕對位址或表基址立即數出現，兩者皆無。

### 2.4 Send 小號組與 Connect 類別（proved 無差異/無使用）

- 小號組 ctor `CSendPacket::possible_ctor_or_dtor_2`（0x0057B628，48 個呼叫點）與 game 組 ctor_3（0x0057B65B，237 個呼叫點）objdump 逐指令相同（僅 EH 狀態常數位址不同）：皆 `push $2` degree、`call 0x695D70` 基底 ctor、同一 vtable 0x7BF714。Reset setter 0x57B68E/0x57B69C 亦相同（degree 2）。送出皆經 `CSendPacket::sub_57B757` → 同一 facade/socket、Game framing（u16 opcode）。**小號組沒有不同 socket/framing/degree**；它是同一 opcode 空間的低段（enum 名稱不在 binary，名稱本身 unknown，但 wire 行為 proved 相同）。
- `CSendPacketConnect`：ctor（0x6958B0 預設、0x6968C0 opcode、0x696940 opcode+degree）與 reset（0x6969C0）在 objdump 中**零直接呼叫端**，vtable 位址只在自身 ctor/dtor 出現。本 build 不存在 client→server Connect-u8 封包（proved）。
- `CReceivedPacketConnect`：ctor 只有 1 個呼叫端（`sub_5D8B10` 登入版本回應等待，0x5D8B35），dtor 3 處皆在同一函數。Connect 通道只有 server→client u8=0 版本回應一包（與家族 01 一致）。
- Socket 的 connect-enqueue slot（`sub_699F40`/`sub_699B80`）無直接呼叫端；extract-connect（`sub_699D60`）只有登入流程的 thunk 呼叫。

### 2.5 裁決與範圍（不把 absence of evidence 誤寫為 proof）

本裁決能升級為「proved 不存在於本 build」，是因為全掃方法對「若存在必然留下的痕跡」做了窮舉，且有 game 組作為陽性對照（同一方法在 game 組找到恰好 2 個 creator 寫入、2 個註冊呼叫、完整 RTTI 家族）：

1. 任何 general creator 註冊都必須寫 `dword_975868[opcode]`（絕對位址或表基址計算）——全掃為零。
2. 任何 general handler 都必須向 singleton 註冊（載入 `0x974D98` 或呼叫 getter）——singleton 8 處引用全部分類完畢，無註冊。
3. 任何 general packet/handler 類別（有 virtual 函數）都會留下 RTTI——只有 dispatcher/factory 本身。
4. Send 側 general 通道必須有不同 ctor/framing/degree 或 `enGeneralClientPacket` 型別——皆無，小號組 wire 行為與 game 組逐指令相同。

範圍與殘餘不確定（誠實上限）：

- 證明對象是**本 CA.exe build 內的程式碼**。外部 DLL 若被傳入指標或直接寫 process memory，理論上可復活 general 表；但 PE 無 export、getter 無呼叫端、singleton 未被傳出，靜態證據不支持此路徑存在（unknown，非 proved 不可能）。
- Factory 對 opcode 不做上界檢查：opcode 極大時 `dword_975868[opcode]` 會讀到表外相鄰全域，可能非零而誤作 creator 指標呼叫 vtable+12。這是 OOB 讀缺陷，不是 general 通道；server 不應送出超出已盤點範圍的 opcode 期待 general 處理。General 表的精確槽位數 unknown（下一個已知符號在 +81,432 byte 處；game 表恰 65,536 槽）。
- 其他版本 build 可能啟用 general channel；本裁決不外推。

對 Server 實作的影響（若將來開工）：**不需要實作 general channel**——所有 TCP 封包走單一 Game framing（send degree 2 / recv degree 3，登入回應 Connect degree 0 u8=0 一包例外）；小號 opcode 不要另開 socket/framing/degree；不要期待 client 處理任何 general-typed 封包，送了也只會落入 game/stage 分派以同號 game opcode 解讀。

## 3. UDP recv opcode 集合與 peer header 複核

既有結論不需修正，逐項複核如下：

- **Peer header**（proved）：send broadcast `sub_5ECA87`（C L444330）前置 `[type u8=1][own_slot u8]`（own_slot = manager+1900 byte）、payload ≤ 0xFE、廣播 12 個 client peer（manager+128、stride 136、state≠0）。Recv `sub_5EC943`（C L444246）：讀 type/slot、slot ≤ 12 檢查；type 0 = register、type 1 = data（`sub_5EC595` 驗證來源後 memcpy 剝除 2-byte header）、type 4 = vtable+36、其他丟棄。slot 12 對應 manager+1760 的 `CUDPPeerServer`。
- **Game stage UDP recv**（`sub_4ECF93` objdump dec-chain 複核）：u16 BE opcode 0/1/2/3/4 分派（0: len 8、1: len 13、2: len 9、3: len 26、4: 委派 sync-object `sub_57A288`），其餘 opcode 直接 return。與 send 0–4 對稱。
- **Base stage UDP recv 5**（`CStage::sub_4B9743`，C L167199）：u16 opcode==5 且 feature 32 開啟時呼叫 `sub_55F658`，無欄位讀取、無 send 5 配對。維持既有分類。
- **Login stage UDP recv 2**（`CLoginStage::sub_565CC6`，C L319824）：server discovery，與 game UDP2 同號不同 stage/語意。維持既有分類。
- 唯一修正：UDP2 packed 欄位名 `player_high_param_low` → `player_high_ghost_low`（§1.3）；其餘欄位/長度/seq 結論不變。

## 4. 對 Server 實作的影響彙總（若將來開工需相容什麼）

1. UDP2：packed byte 以 `(player_slot<<4)|(ghost_index&0xF)` 產生/轉發；解讀時 low nibble 才是 ghost，high nibble 不可當 ghost 高位、也不要驗證。ghost_index ≥ 16 的 ghost 無法以 UDP2 同步（client 設計限制）。
2. General channel：不實作（§2.5）。單一 TCP Game framing + 登入 Connect 回應一包；小號 opcode 與 game opcode 同等對待。
3. 不要送超出盤點範圍的巨大 opcode：client factory 表 OOB 讀可能崩潰，非相容行為。
4. UDP peer header `[type][slot]`、MTUDP frame、opcode 0–4（+recv 5 訊號）維持家族 03 結論。
