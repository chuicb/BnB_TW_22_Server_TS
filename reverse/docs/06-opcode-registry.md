# 06 — Opcode Registry（完整性稽核，獨立方法交叉核對）

> 來源：`~/workspace/user/files/CA.exe`（SHA-256 `8f137d31f95ca8db0d68eac308b81cf91b20a867089fa2471b1aad110095bb55`）與
> `~/workspace/user/files/CA.exe_0_y06j.c`（714339 行，SHA-256 `cd755adf45ab49706eb11da0b0a08d0a9a9f0e6fa8612c66d6b42c9fe9976a7e`）。
> 本文件由 `scripts/extract_opcode_registry.py` 的輸出整理；完整逐站證據在
> `analysis/opcode_registry.csv` / `analysis/opcode_registry.json`（434 rows）。
> **不寫 Server；channel/enum 只有 proved 才填，否則 `unknown`，候選另列並標 inferred。
> 同一數字在不同方向/機制不合併。**

## 0. 結論先行（proved / inferred / unknown）

- **proved**：send 端共有 **320** 個帶 opcode 的建構/設定站點，全部可還原為常數
  （含 4 個變數站點經同函數常數傳播還原，見 §2.3）；recv 端有 **37** 個 dispatch 函數、
  **245** 個不同 opcode（0..289）。RTTI 只證明 3 個具名 packet：
  `PUserInfoResult`=70 / `enGameServerPacket`（recv）、
  `PTimebombServer`=183 / `enGameServerPacket`（recv）、
  `PTimebombClient`=146 / `enGameClientPacket`（send）。
- **inferred**：`CSendPacket` ctor `_3` + setter `sub_57B69C` 屬 `enGameClientPacket`
  （因 146 在此組、且值域 64..338 與 `_2` 組 0..47 不重疊）；recv dispatch 屬
  `enGameServerPacket` 和/或 `enGeneralServerPacket`（兩種 dispatcher 都存在，
  但只有 game 組有註冊紀錄，見 §3.3）；`_2`/`_1`/base/setter `sub_57B68E` 的小號組
  可能對應一個 general-client 類 enum，但**該 enum 名稱不在 binary 內**，故 channel=unknown。
- **unknown**：除上述 3 個外，所有 opcode 的名稱/語意；general channel 的實際註冊；
  UDP recv opcode 分派；缺號是「未實作/已移除/只在 server 端/被本方法漏掉」中的哪一種。

## 1. 稽核方法（四條獨立證據鏈）

1. **(a) CSendPacket\* ctor sites**：掃描 C 匯出中所有帶 opcode 參數的
   `CSendPacket::possible_ctor_or_dtor_1/2/3`、`CSendPacketUDP::possible_ctor_or_dtor_1`、
   `CSendPacketBase::possible_ctor_or_dtor_2`（排除 ctor 定義內的轉呼叫），
   以及三個 opcode setter wrapper `sub_57B68E/69C/72D`
   （皆呼叫 `CSendPacketBase::sub_695DF0(this, opcode, cipher_degree)`，L338442–338485）。
   預設 ctor 後再 setter 的成員 packet 若漏掉 setter 會漏號——這是本稽核對 README
   初始盤點（只算 `_2`/`_3`）的主要補正。
2. **(b) dispatch switch/handler**：`sub_697510(pkt)` 是 read-i16（cursor=`pkt[7]`，
   長度=`pkt[6]`，cipher=`pkt[8]`；定義 L596418）。追蹤每個函數中**第一次**
   `sub_697510` 賦值的變數及其 `var-K` 衍生變數（Hex-Rays 把 switch 編譯成
   二元搜尋樹），收集 `case N` / `var==N` / `var!=N` / 直接 `sub_697510(x)==N`。
   函數須有 ≥2 個不同值、或經人工驗證（cursor reset `pkt[7]=0`、stage/component
   OnPacket override、新鮮 packet 序列檢查）才算 dispatch；其餘列為 rejected（§3.4）。
3. **(c) RTTI/enum 名稱**：直接掃描 PE binary 內的 MSVC RTTI 字串（不依賴 C 註解），
   再與 C 匯出的 template 名稱對照（§4）。
4. **(d) PE imports/strings/objdump**：`objdump -p/-d` 獨立計數每個 ctor/setter 的
   direct call 次數並還原 `push imm` opcode，與 C 匯出逐項對照（§5、evidence）。

重跑：`python3 scripts/extract_opcode_registry.py`（加 `--no-objdump` 可跳過反組譯）。

## 2. Send（client → server / peer）

### 2.1 機制總表

| mechanism | sites | unique opcodes | range |
|---|---:|---:|---|
| CSendPacketBase_ctor_2@00695D70 | 6 | 4 | 2..31 |
| CSendPacketUDP_ctor_1@0057B6FA | 3 | 2 | 2..4 |
| CSendPacket_ctor_1@0057B5F4 | 1 | 1 | 33..33 |
| CSendPacket_ctor_2@0057B628 | 48 | 28 | 0..47 |
| CSendPacket_ctor_3@0057B65B | 237 | 133 | 64..338 |
| setter_sub_57B68E | 2 | 2 | 16..40 |
| setter_sub_57B69C | 20 | 16 | 68..314 |
| setter_sub_57B72D_udp | 3 | 3 | 0..3 |

- ctor `_2`（VA 0057B628）與 `_3`（VA 0057B65B）函數體**完全相同**
  （都轉呼叫 base ctor，cipher degree=2，L338423–338441）；區別只在呼叫端值域與
  原始碼的 enum 型別（inferred）。UDP ctor `_1`（VA 0057B6FA）cipher degree=0。
  base ctor（VA 00695D70）把 opcode 存入 `this[5]` 並以 write-i16 寫入 buffer（L595203）。
- send 執行路徑：TCP 經 `CSendPacket::sub_57B757` → `sub_5D842A(dword_92E2E8, pkt)`
  （主 socket，L338500）；UDP 經 `CSendPacketUDP::sub_57B792` → peer manager vtable+52
  （L338524）。`CSendPacketConnect`/`CReceivedPacketConnect` 在 C 匯出中**沒有**
  帶 opcode 的呼叫站點（只有定義），列為 unknown（見 07）。

### 2.2 值域與覆蓋率（分母定義見 §6）

- 小號組候選（`_2`+`_1`+base+setter68E 聯集，**聯集本身是 inferred**）：
  33 個，值域 0..47；缺號：1, 15, 17, 18, 19, 23, 24, 25, 26, 30, 39, 41, 42, 43, 45。
- game-client 候選（`_3`+setter69C 聯集）：148 個，
  分兩段 64..153 與 261..338；段內缺號 64..153：85, 102, 124, 151, 152；
  261..338：262–268, 272, 287, 291, 319, 331, 334–336。
  154..260 整段無 send（該段 recv 密集，見 §3）——是設計上的方向分段或 enum 空洞，unknown。
- UDP send：0,1,2,3,4 全齊（ctor 給 2,4；setter 給 0,1,3）。

### 2.3 變數/間接 opcode（全部還原，無未解）

| site | 形式 | 還原 |
|---|---|---|
| L133618（VA 00493A3F） | `_2(v15, n47)` | `n47=47` @L133615 → 47 |
| L318592（VA 00563721） | `_2(v88, n9)` | `n9=9` @L318588 → 9 |
| L158520、L158561（VA 004AF840） | `_3(v90, n0x10000000)` | `n0x10000000=70` @L158516 → 70（兩站） |

objdump `push imm` 交叉核對：`_2` 48 站中 45 站 immediate（含 47）、3 站 register
（0 與兩個 4，與 C 匯出一致）；`_3` 237 站中 235 站 immediate、2 站 register（即上表 70 兩站）。
README 初始數字（`_2`:49、`_3`:238）含 ctor 定義本身；實際 call sites 為 48 / 237，
與 objdump direct-call 計數完全一致。

## 3. Receive（server → client，TCP 主 socket）

### 3.1 Dispatch 架構（proved）

`DispatchMainSocket`（字串 @fileoff 0x3c1980；函數 VA 005AC8C7，L385582 起）以
`sub_5D83F3` 取 packet 後呼叫目前 stage 的 vtable+160（L385701）。
`CMainWnd::sub_5AF822`（L388460）先 reset cursor，依序試
general dispatcher（`dword_974D98`）→ game dispatcher（`dword_92E708`）→ stage vtable+184。
各 stage/component 的 OnPacket 先讀 opcode 分派，未處理時 `pkt[7]=0` 後委派基底/其他
handler（例：CExchangeStage L312117、CStage L171310–171330、CGameStage L220216–220231）——
這條 reset 鏈是「第一次 read-i16 = opcode」的證明依據。

### 3.2 Dispatch 函數清單（37）

| VA | start | values | function |
|---|---|---:|---|
| 0046C2AD | L101952 | 1 | __int16 __userpurge sub_46C2AD@<ax>(int a1@<ecx>, int a2@<ebp>, _DWORD *a3) |
| 00484668 | L121645 | 4 | void __thiscall sub_484668(_DWORD *this, int *a2) |
| 004944F3 | L134055 | 1 | void __thiscall sub_4944F3(_DWORD *this, int *a2) |
| 004B0A63 | L159103 | 28 | void __thiscall CChatStage::sub_4B0A63(int *this, int *i) |
| 004B6418 | L163937 | 19 | void __thiscall CChattingStage::sub_4B6418(int *this, int *i) |
| 004B65F9 | L164115 | 1 | void __userpurge CCreditStage::sub_4B65F9(_DWORD *a1@<ecx>, int a2@<ebp>, int *a3) |
| 004B7DF2 | L165404 | 8 | void __thiscall CSessionStage::sub_4B7DF2(int *this, int *i) |
| 004BDBF5 | L170958 | 65 | void __userpurge CStage::sub_4BDBF5(_DWORD *a1@<ecx>, int a2@<ebp>, int *a3) |
| 004C86A2 | L180323 | 22 | void __thiscall CLobbyStage::sub_4C86A2(_DWORD *this, int *i) |
| 004CFA4F | L186269 | 1 | void __userpurge CPrepareStageGuild::sub_4CFA4F(int *a1@<ecx>, int a2@<ebp>, int *i) |
| 004D0793 | L186872 | 5 | void __userpurge CPrepareStagePractice::sub_4D0793(int *a1@<ecx>, int a2@<ebp>, int *i) |
| 004DCF07 | L196834 | 22 | void __userpurge CPrepareStage::sub_4DCF07(int *this@<ecx>, int a2@<ebp>, int *i) |
| 004F672F | L220020 | 41 | void __thiscall CGameStage::sub_4F672F(int *this, int *n8) |
| 004F9765 | L223046 | 2 | void __thiscall CBulaComponent::sub_4F9765(int *this, _DWORD *a2) |
| 004FF201 | L228626 | 1 | void __thiscall CEvent2004Component::sub_4FF201(_BYTE *this, int *a2) |
| 00506274 | L234623 | 4 | char __thiscall CPracticeComponent::sub_506274(char *this, _DWORD *a2) |
| 00507451 | L235590 | 2 | unsigned int __thiscall CSurvivalComponent::sub_507451(_DWORD *this, _DWORD *a2) |
| 0050F105 | L242804 | 4 | void __thiscall CStageClearComponent::sub_50F105(unsigned __int16 *this, char *n43) |
| 00523C6A | L263283 | 1 | void __thiscall CRabbitCatchComponent::sub_523C6A(int *this, _DWORD *a2) |
| 0053C550 | L285310 | 13 | void __thiscall CShopStageNew::sub_53C550(int this, int *a2) |
| 0054055D | L288514 | 3 | void __thiscall sub_54055D(int *this, int *a2) |
| 005447F0 | L291954 | 1 | int __thiscall sub_5447F0(int *this, int *a2) |
| 00549E03 | L296357 | 7 | void __thiscall sub_549E03(int *this, int *a2) |
| 0054D634 | L298900 | 1 | void __thiscall sub_54D634(_DWORD *this, int *a2) |
| 00552332 | L302877 | 1 | void __thiscall sub_552332(_DWORD *this, int *a2) |
| 0055C714 | L311996 | 16 | void __userpurge CExchangeStage::sub_55C714(int *this@<ecx>, int a2@<ebp>, int *i) |
| 005616A5 | L316376 | 3 | void __thiscall sub_5616A5(void *this, _DWORD *a2) |
| 005654E8 | L319328 | 9 | void __userpurge CLoginStageChina::sub_5654E8(int a1@<ecx>, int a2@<ebp>, int *a3) |
| 00569420 | L322736 | 7 | void __userpurge CLoginStage::sub_569420(_DWORD *a1@<ecx>, int a2@<ebp>, int *a3) |
| 0056D2FB | L325905 | 4 | void __userpurge CSelectServerStage::sub_56D2FB(_DWORD *a1@<ecx>, int a2@<ebp>, int *a3) |
| 00574380 | L331698 | 13 | void __userpurge CUserMarketStage::sub_574380(int a1@<ecx>, int a2@<ebp>, int *a3) |
| 0057A288 | L337207 | 1 | char __thiscall sub_57A288(_DWORD *this, _DWORD *a2) |
| 0057B430 | L338292 | 3 | void __thiscall sub_57B430(int *this, int *n3) |
| 005A1E40 | L375877 | 4 | int sub_5A1E40() |
| 005B2B2D | L391194 | 5 | void __thiscall sub_5B2B2D(_DWORD *this, int *a2) |
| 005C279C | L406000 | 4 | void __thiscall sub_5C279C(int *this, int *a2) |
| 005E3AC9 | L436903 | 1 | void __thiscall sub_5E3AC9(_DWORD *this, int *a2) |

另有 RTTI 註冊型 recv：70（註冊 L170079、L170612）、183（註冊 L237355、L237429），
不以 switch 比較出現，故單獨成列（mechanism=`rtti_handler_registration`）。

### 3.3 general vs game channel（unknown）

`CPacketDispatcher<enGeneralServerPacket>`（VA 005A46EA，singleton `dword_974D98`）與
`CPacketDispatcher<enGameServerPacket>`（VA 005A35BB，singleton `dword_92E708`）都存在，
factory 以 opcode 為索引查 creator 表（`sub_5AF34A`/`sub_5AF30E`，L388094/L388076；
`v1==0` 直接回傳 null，故 opcode 0 不走 factory、走 stage dispatch）。
但 C 匯出中**只有** game 組的兩個註冊（70、183，經 `sub_4BB5FD/sub_4BD4BA`）；
general 組無任何 creator 註冊被找到。因此每個 recv opcode 究竟屬哪個 enum 無法逐一證明，
channel 一律 unknown，candidate 標 `enGameServerPacket_or_enGeneralServerPacket`（inferred）。

### 3.4 Rejected candidates（不併入 registry）

| VA | start | values | 理由 |
|---|---|---|---|
| 004AE20E | L156971 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 004B9743 | L167199 | 5 | CStage virtual, direct ==5 but caller/cursor state unproved; ambiguous singleton (5 already proved via login dispatch). |
| 004B9D81 | L167554 | 11 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 004BA3ED | L168092 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005192CD | L252680 | 5 | ==5 comparison is preceded by other packet reads (field check). |
| 00522E6C | L262340 | 1, 2, 3, 4, 5, 6, 7 | CScriptObject handler, values 1..7: no direct caller (vtable), cannot prove cursor is at opcode; likely sub-type field of an already-dispatched packet. Ambiguous, excluded from proved set. |
| 00570D2A | L329088 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 00570E5B | L329144 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005734F0 | L330972 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005736F5 | L331075 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 0057388F | L331171 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 00573991 | L331228 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 00598BEC | L366792 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005AC731 | L385495 | 0 | direct ==0 but called mid-stream from sub_5AD559; cursor state unproved (0 already proved via CStage dispatch). |
| 005AF30E | L388076 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005AF34A | L388099 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |
| 005EF737 | L447011 | 0 | single-value comparison without reset/stage evidence; treated as field check, not dispatch |

另注意 sub-opcode 型讀取（packet 內欄位，非主 opcode）：`sub_696670` peek-u8 比較
（例 L255817 `-9`、L256236 `==7`），未列入主表，見 07。

### 3.5 Recv 值域

245 個不同 opcode，0..289；缺號（45 個）：
3, 8, 30, 35, 36, 37, 38, 39, 47, 51, 54, 56, 64, 68, 72, 74, 90, 91, 92, 94, 95, 96, 97, 98, 100, 101, 132, 143, 147, 162, 163, 172, 192, 195, 208, 209, 216, 217, 218, 219, 223, 225, 236, 247, 285。
其中 3 只出現在被排除的 CScriptObject 1..7（§3.4），故列缺號。

## 4. RTTI packet 類別 / enum（PE binary 直接掃描，proved）

Binary 內含 Packet/enum 的 RTTI 字串共 38 條
（全文見 evidence/audit-evidence.md）。具名 packet 只有三個：

| name | enum | opcode | 方向 | RTTI 字串證據 |
|---|---|---:|---|---|
| PUserInfoResult | enGameServerPacket | 70 | recv | `.?AV?$CPacket@VPUserInfoResult@@W4enGameServerPacket@@$0EG@@@` |
| PTimebombServer | enGameServerPacket | 183 | recv | `.?AV?$CPacket@VPTimebombServer@@W4enGameServerPacket@@$0LH@@@` |
| PTimebombClient | enGameClientPacket | 146 | send | `.?AV?$CPacket@VPTimebombClient@@W4enGameClientPacket@@$0JC@@@` |

其餘 RTTI 只有基礎設施類別（`CSendPacket(Base/UDP/Connect)`、`CReceivedPacketBase/Connect`、
`CPacketSocket`、`CPacketFactory/Dispatcher<enGameServerPacket|enGeneralServerPacket>`、
`CTypedPacket<...>`、`CPacketCipherDegreeSelector<...>`、`CSetPlayerPacket`、
`CSlotAccessoryPacket`、`CSetPlayerOnPreparePacket`、`cDataPacket`、`CPacketHeaderConverter`），
**沒有**其他具名 packet，也**沒有** `enGeneralClientPacket` / `enGameClientPacket` 的
dispatcher/factory——與 send 小號組 enum 名稱缺席互相印證（inferred）。

## 5. PE imports / strings / objdump（proved，摘要）

- PE32 GUI x86，ImageBase 0x400000，5 sections（.text/.rdata/.data/STLPORT_/.rsrc），
  timestamp 2008-06-04。Imports 共 24 個 DLL，含
  `WS2_32.dll`（多為 ordinal import，另有具名 `WSASend`）、`nmco3.dll`（NMCO/NMGS 社群功能）、
  `DWK.dll`、`binkw32.dll`、`mss32.dll`、`ijl15.dll`、`DDRAW.dll`、`DINPUT8.dll` 等。
  WS2_32 ordinal 對照與完整清單見 evidence。
- objdump direct-call 計數與 C 匯出 call sites **逐項相等**：
  ctor_1=1、ctor_2=48、ctor_3=237、UDP_ctor=3、setter68E=2、setter69C=20、
  setter72D=3、base_ctor=10（=4 轉呼叫+6 socket 層）、read-i16 `sub_697510`=302
  （C 匯出 303 次提及含定義）、TCP send `sub_57B757`=237、UDP send `sub_57B792`=4。
  這證明 C 匯出沒有漏掉 ctor/setter 站點（在 direct call 前提下；vtable 間接呼叫不在此列）。
- 字串證據：`DispatchMainSocket, GetPacket error = %d`、`Request to send too long udp packet`、
  `channel01.ini`、`channel02.ini`、`multisvr.ini`、Timebomb 狀態字串等（見 evidence）。

## 6. 覆蓋率與分母定義

覆蓋率**只能**以「觀測值域內的整數槽位」為分母，因為 enum 總大小未知
（factory 表大小被 IDA 猜測污染：`dword_92E710[70]`、`dword_975868[3914]` 皆不可信）。
缺號 ≠ 不存在（可能是 server-only、已移除、或本方法盲區）。

| 集合 | 分子 | 分母（觀測值域槽位） | 覆蓋率 |
|---|---:|---:|---:|
| send 小號組候選 | 33 | 0..47 = 48 | 68.8% |
| send game-client 候選（64..153 段） | 85 | 90 | 94.4% |
| send game-client 候選（261..338 段） | 63 | 78 | 80.8% |
| send UDP | 5 | 0..4 = 5 | 100% |
| recv TCP | 245 | 0..289 = 290 | 84.5% |
| 具名（RTTI proved） | 3 | 全部不同 (方向,opcode) = 431 | 0.7% |

## 7. 方向交叉（數字層面，不合併語意）

- send TCP 不同數字 181 個、recv TCP 245 個、
  兩邊都出現的數字 113 個——同一數字在兩方向大量重用
  （例 70：send `_3` 四站 + recv PUserInfoResult；146：send PTimebombClient + recv dispatch），
  證明**不可**用數字 alone 判方向/語意。
- 只見 send（TCP，68 個）：3, 8, 35, 36, 37, 38, 47, 64, 68, 72, 74, 90, 91, 92, 94, 95, 96, 97, 98, 100, 101, 132, 143, 147, 285, 290, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 332, 333, 337, 338
- 只見 recv（TCP，132 個）：1, 15, 17, 18, 19, 23, 24, 25, 26, 41, 42, 43, 45, 48, 49, 50, 52, 53, 55, 57, 58, 59, 60, 61, 62, 63, 85, 102, 124, 151, 152, 154, 155, 156, 157, 158, 159, 160, 161, 164, 165, 166, 167, 168, 169, 170, 171, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 193, 194, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 210, 211, 212, 213, 214, 215, 220, 221, 222, 224, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 262, 263, 264, 265, 266, 267, 268, 272, 287
- UDP 只見 send 0..4；UDP recv 分派未還原（unknown，見 07）。

## 8. 總表（逐列；完整證據見 CSV/JSON）

### 8.1 send_tcp

| opcode | name | channel | candidate | mechanism | sites | evidence VA | evidence lines |
|---:|---|---|---|---|---:|---|---|
| 2 | send_tcp_2 | unknown | unknown_tcp_small (inferred) | CSendPacketBase_ctor_2@00695D70 | 1 | 005D8BD8 | 426384 |
| 6 | send_tcp_6 | unknown | unknown_tcp_small (inferred) | CSendPacketBase_ctor_2@00695D70 | 3 | 005D8879, 005D893D, 005D8A3F | 426213, 426248, 426288 |
| 11 | send_tcp_11 | unknown | unknown_tcp_small (inferred) | CSendPacketBase_ctor_2@00695D70 | 1 | 005D85A0 | 426114 |
| 31 | send_tcp_31 | unknown | unknown_tcp_small (inferred) | CSendPacketBase_ctor_2@00695D70 | 1 | 005D8494 | 426041 |
| 33 | send_tcp_33 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_1@0057B5F4 | 1 | 00561394 | 316310 |
| 0 | send_tcp_0 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 005A1E40 | 375888 |
| 3 | send_tcp_3 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 00496AA6, 00498367 | 135966, 137117 |
| 4 | send_tcp_4 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 00496D15, 004985CD | 136092, 137249 |
| 5 | send_tcp_5 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0056AF39 | 324963 |
| 6 | send_tcp_6 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 004C55BA | 178037 |
| 7 | send_tcp_7 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 005A885A, 005D090B | 381947, 419571 |
| 8 | send_tcp_8 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 005D06FA, 005D137C | 419482, 420066 |
| 9 | send_tcp_9 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 4 | 004B94A6, 00563721, 00566E08, 005B21B5 | 167037, 318592, 320997, 390868 |
| 10 | send_tcp_10 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 3 | 00563721, 00567400, 005B2878 | 318383, 321320, 391084 |
| 12 | send_tcp_12 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 004C667A | 178848 |
| 13 | send_tcp_13 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 004BF661, 004C1944 | 172741, 174683 |
| 14 | send_tcp_14 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 005AA9CC | 383931 |
| 16 | send_tcp_16 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 004AD598 | 156702 |
| 20 | send_tcp_20 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 004AD598 | 156522 |
| 21 | send_tcp_21 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 4 | 004B4F83, 004DB16C, 0055AAF0, 005E9F86 | 163025, 195581, 310624, 442184 |
| 22 | send_tcp_22 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 7 | 0044E8A1, 004B2B37, 004B3EB0, 004D3EED | 74791, 161049, 162135, 189951, 194437, 214555 …(+1) |
| 27 | send_tcp_27 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0059A700 | 368617 |
| 28 | send_tcp_28 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0059B5A2 | 369636 |
| 29 | send_tcp_29 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0046BABD | 101522 |
| 32 | send_tcp_32 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0055FB0B | 314890 |
| 34 | send_tcp_34 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 2 | 0049A5CA, 0049A7F4 | 138626, 138747 |
| 35 | send_tcp_35 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0049AB07 | 138869 |
| 36 | send_tcp_36 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 0049B6E4 | 139449 |
| 37 | send_tcp_37 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 00529AFB | 269473 |
| 38 | send_tcp_38 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 00529D8E | 269623 |
| 44 | send_tcp_44 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 00551AE2 | 302544 |
| 46 | send_tcp_46 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 00495C32 | 135215 |
| 47 | send_tcp_47 | unknown | unknown_tcp_small (inferred) | CSendPacket_ctor_2@0057B628 | 1 | 00493A3F | 133618 |
| 64 | send_tcp_64 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A48F2 | 148500 |
| 65 | send_tcp_65 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005495CD | 296028 |
| 66 | send_tcp_66 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 6 | 00465373, 0047E9F0, 004BABA0, 004BC193 | 96444, 116781, 168515, 169643, 169696, 401718 |
| 67 | send_tcp_67 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004C266D, 004C50C4 | 175384, 177878 |
| 68 | send_tcp_68 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 004AEB10, 0053DF86, 0054ABB7 | 157509, 286702, 296911 |
| 69 | send_tcp_69 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A0321 | 144387 |
| 70 | send_tcp_70 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 6 | 004ABBDE, 004AF840 | 154851, 158335, 158380, 158477, 158520, 158561 |
| 71 | send_tcp_71 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A63C9 | 150364 |
| 72 | send_tcp_72 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A3E36 | 148048 |
| 73 | send_tcp_73 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004BABFF, 0054728B | 168540, 294058 |
| 74 | send_tcp_74 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005ED25A | 444779 |
| 75 | send_tcp_75 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 5 | 004CAC9F, 004CB60D, 004CC28E, 004CD379 | 182156, 182178, 182635, 183277, 184089 |
| 76 | send_tcp_76 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004C4D93, 004C7D37 | 177598, 180093 |
| 77 | send_tcp_77 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004C83BA | 180198 |
| 78 | send_tcp_78 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005AA580 | 383669 |
| 79 | send_tcp_79 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004C070B | 173640 |
| 80 | send_tcp_80 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A496F | 148526 |
| 81 | send_tcp_81 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004CCCE2 | 183805 |
| 82 | send_tcp_82 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 00536E2E, 0057271B | 280916, 330264 |
| 83 | send_tcp_83 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B94A6 | 167045 |
| 84 | send_tcp_84 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004D688D, 004D696C | 192240, 192282 |
| 86 | send_tcp_86 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B2350, 004D5B2F | 160691, 191460 |
| 87 | send_tcp_87 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B247D, 004D1E59 | 160718, 188212 |
| 88 | send_tcp_88 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B8475, 004D2A67 | 165865, 188906 |
| 89 | send_tcp_89 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 004B8065, 004D0813, 004D2AFD | 165639, 186917, 188938 |
| 90 | send_tcp_90 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B84FF, 004D2BB8 | 165888, 188967 |
| 91 | send_tcp_91 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B4A3E, 004DAE65 | 162688, 195376 |
| 92 | send_tcp_92 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004B3310, 004D54B1 | 161518, 191117 |
| 93 | send_tcp_93 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004D5DB1 | 191583 |
| 94 | send_tcp_94 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 004B4F83, 004DB16C, 0055AAF0 | 163352, 195911, 310790 |
| 95 | send_tcp_95 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 6 | 004B1A3A, 004D2716, 004EC003, 004EF58C | 160256, 188749, 211793, 214520, 216244, 308247 |
| 96 | send_tcp_96 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004D0627 | 186813 |
| 97 | send_tcp_97 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004AD598 | 156552 |
| 98 | send_tcp_98 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B8E1D | 166370 |
| 99 | send_tcp_99 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B24F6 | 160774 |
| 100 | send_tcp_100 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00558142 | 308489 |
| 101 | send_tcp_101 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0055B5B0 | 311062 |
| 103 | send_tcp_103 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0054467A | 291908 |
| 104 | send_tcp_104 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004BE3C5 | 171456 |
| 105 | send_tcp_105 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00476AD6 | 110886 |
| 106 | send_tcp_106 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0049DC34 | 141647 |
| 109 | send_tcp_109 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 5 | 00443339, 0044846F, 0044B172, 004EE238 | 65615, 70008, 72065, 213465, 215796 |
| 113 | send_tcp_113 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 17 | 00449AAA, 00449DEF, 0044B432, 0044E498 | 71010, 71163, 72172, 74605, 74772, 74889 …(+11) |
| 114 | send_tcp_114 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0050EA21 | 242522 |
| 115 | send_tcp_115 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 4 | 005193BA, 0051A5D8, 0051B4A0, 0051C412 | 252773, 253906, 254799, 255797 |
| 116 | send_tcp_116 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00518C4F | 252165 |
| 117 | send_tcp_117 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 11 | 0045B999, 0051B933, 0051BBDA, 0051C5C4 | 86670, 255102, 255251, 255903, 255933, 256945 …(+5) |
| 118 | send_tcp_118 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 4 | 004EA34D, 004EA3CD, 004EA457, 004EA4E1 | 210037, 210059, 210080, 210102 |
| 121 | send_tcp_121 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0044B89A | 72350 |
| 122 | send_tcp_122 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0044E413 | 74481 |
| 123 | send_tcp_123 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0044B65D | 72230 |
| 125 | send_tcp_125 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004EE3C0 | 213514 |
| 126 | send_tcp_126 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004F3D22 | 218240 |
| 127 | send_tcp_127 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004EA2F2 | 210010 |
| 128 | send_tcp_128 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 0044F803, 0044FED9 | 75484, 75808, 75821 |
| 129 | send_tcp_129 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004F588D | 219443 |
| 130 | send_tcp_130 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004F574C | 219390 |
| 131 | send_tcp_131 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 004F1525, 004F17A1 | 216045, 216159 |
| 132 | send_tcp_132 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004F165D | 216096 |
| 133 | send_tcp_133 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0050CC40 | 240608 |
| 135 | send_tcp_135 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004EA8FA | 210447 |
| 136 | send_tcp_136 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00578D03 | 335319 |
| 137 | send_tcp_137 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00579EE3 | 336958 |
| 138 | send_tcp_138 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004E9C99 | 209433 |
| 139 | send_tcp_139 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004FAF56 | 224793 |
| 140 | send_tcp_140 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004FB764 | 225131 |
| 141 | send_tcp_141 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0058585E | 348526 |
| 143 | send_tcp_143 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00587967 | 350529 |
| 144 | send_tcp_144 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 00506A9B, 0050E5BE | 235111, 242291 |
| 145 | send_tcp_145 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004EA141 | 209896 |
| 146 | PTimebombClient | enGameClientPacket | enGameClientPacket (proved) | CSendPacket_ctor_3@0057B65B | 7 | 0050977F, 00509822, 0050AA67, 0050B6D7 | 237135, 237176, 238325, 239076, 239150, 239306 …(+1) |
| 147 | send_tcp_147 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0057BEF6 | 339027 |
| 148 | send_tcp_148 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004EAB99 | 210557 |
| 149 | send_tcp_149 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0057BEF6 | 339037 |
| 150 | send_tcp_150 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004D18B3 | 187801 |
| 153 | send_tcp_153 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0050E705 | 242374 |
| 261 | send_tcp_261 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004C99DC | 181775 |
| 269 | send_tcp_269 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 00536555, 0053885C, 00589DB9 | 280326, 282367, 353391 |
| 271 | send_tcp_271 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0058013E | 342800 |
| 273 | send_tcp_273 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 6 | 00468FCA, 0053614A, 00536271, 005363A0 | 99377, 280161, 280189, 280216, 285380, 291917 |
| 274 | send_tcp_274 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 4 | 00541682, 00594F84, 005BA899, 005BBB54 | 289436, 363387, 399076, 400030 |
| 275 | send_tcp_275 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0048ED44 | 129823 |
| 276 | send_tcp_276 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00594353 | 362613 |
| 277 | send_tcp_277 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00589D78 | 353375 |
| 278 | send_tcp_278 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0059449A | 362675 |
| 279 | send_tcp_279 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 0052C5A2, 0058EBFE | 272432, 358524 |
| 280 | send_tcp_280 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 00492CD9, 00492E5C | 132863, 133015 |
| 281 | send_tcp_281 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005943FB | 362644 |
| 282 | send_tcp_282 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004DD5D3 | 197334 |
| 283 | send_tcp_283 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0058BFE0 | 355783 |
| 284 | send_tcp_284 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 004BCB70 | 170285, 170408, 170453 |
| 285 | send_tcp_285 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 00536DB3, 005B76C2 | 280894, 396313 |
| 286 | send_tcp_286 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005B621F | 395295 |
| 288 | send_tcp_288 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0053809C | 281986 |
| 289 | send_tcp_289 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00549904 | 296327 |
| 290 | send_tcp_290 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0053DEEA | 286676 |
| 294 | send_tcp_294 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004C135B | 174361 |
| 296 | send_tcp_296 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A49D8 | 148542 |
| 297 | send_tcp_297 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004810F3 | 119020 |
| 298 | send_tcp_298 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 0047F58F, 005E415C | 117320, 437238, 437256 |
| 299 | send_tcp_299 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0047FDCB | 117825 |
| 300 | send_tcp_300 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0047F5F7 | 117335 |
| 301 | send_tcp_301 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004C99DC | 181903 |
| 302 | send_tcp_302 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004BC236 | 169689 |
| 303 | send_tcp_303 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 004BB107, 005382EA, 0055195E | 168854, 282270, 302416 |
| 304 | send_tcp_304 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005BA82D | 398991 |
| 305 | send_tcp_305 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005B9FD6 | 398596 |
| 306 | send_tcp_306 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005BA899 | 399026 |
| 307 | send_tcp_307 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005C3330 | 406810 |
| 308 | send_tcp_308 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 2 | 005BF559, 005C2A43 | 403333, 406201 |
| 310 | send_tcp_310 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0058EBFE | 359785 |
| 311 | send_tcp_311 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004A4A0F | 148557 |
| 312 | send_tcp_312 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005C1CBD | 405457 |
| 313 | send_tcp_313 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005C0C05 | 404755 |
| 315 | send_tcp_315 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005BF4F8 | 403313 |
| 316 | send_tcp_316 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00529AFB | 269452 |
| 317 | send_tcp_317 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00529A40 | 269361 |
| 318 | send_tcp_318 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00529D8E | 269649 |
| 320 | send_tcp_320 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004BB408 | 168976 |
| 321 | send_tcp_321 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005723F6 | 330119 |
| 322 | send_tcp_322 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B0A63 | 159434 |
| 323 | send_tcp_323 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004BAC7B | 168594 |
| 324 | send_tcp_324 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005722B3 | 330062 |
| 325 | send_tcp_325 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00570B4D | 328992 |
| 326 | send_tcp_326 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 005753E3 | 332544 |
| 327 | send_tcp_327 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0056EE29 | 327446 |
| 328 | send_tcp_328 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 0056EF5B | 327473 |
| 329 | send_tcp_329 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00573F64 | 331586 |
| 330 | send_tcp_330 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 00577C7E | 334497 |
| 332 | send_tcp_332 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B8F3F | 166426 |
| 333 | send_tcp_333 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004BAE58 | 168661 |
| 337 | send_tcp_337 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 3 | 00476AD6, 004AEE8E, 0053809C | 110896, 157801, 282014 |
| 338 | send_tcp_338 | unknown | enGameClientPacket (inferred) | CSendPacket_ctor_3@0057B65B | 1 | 004B94A6 | 167050 |
| 16 | send_tcp_16 | unknown | unknown_tcp_small (inferred) | setter_sub_57B68E | 1 | 004A3E36 | 148054 |
| 40 | send_tcp_40 | unknown | unknown_tcp_small (inferred) | setter_sub_57B68E | 1 | 004A29A1 | 146632 |
| 68 | send_tcp_68 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 0053DEEA | 286680 |
| 107 | send_tcp_107 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8AEF | 208385 |
| 108 | send_tcp_108 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8DC1 | 208542 |
| 110 | send_tcp_110 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8D41 | 208517 |
| 111 | send_tcp_111 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8BEA | 208442 |
| 112 | send_tcp_112 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8C5B | 208467 |
| 119 | send_tcp_119 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 5 | 00522107, 00522252, 005222B5, 0052230E | 261485, 261573, 261594, 261612, 261662 |
| 120 | send_tcp_120 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8CCC | 208491 |
| 134 | send_tcp_134 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8E54 | 208568 |
| 142 | send_tcp_142 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 004E8A8A | 208354 |
| 270 | send_tcp_270 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 0058EAEF | 358041 |
| 292 | send_tcp_292 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 005495CD | 296056 |
| 293 | send_tcp_293 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 0053DEEA | 286685 |
| 295 | send_tcp_295 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 005365B3 | 280344 |
| 309 | send_tcp_309 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 0058EAEF | 358030 |
| 314 | send_tcp_314 | unknown | enGameClientPacket (inferred) | setter_sub_57B69C | 1 | 005C0C05 | 404758 |

### 8.2 send_udp

| opcode | name | channel | candidate | mechanism | sites | evidence VA | evidence lines |
|---:|---|---|---|---|---:|---|---|
| 2 | send_udp_2 | unknown | unknown_udp (inferred) | CSendPacketUDP_ctor_1@0057B6FA | 1 | 004E8FDD | 208693 |
| 4 | send_udp_4 | unknown | unknown_udp (inferred) | CSendPacketUDP_ctor_1@0057B6FA | 2 | 0057928D, 00579AA2 | 336087, 336725 |
| 0 | send_udp_0 | unknown | unknown_udp (inferred) | setter_sub_57B72D_udp | 1 | 004E9554 | 209086 |
| 1 | send_udp_1 | unknown | unknown_udp (inferred) | setter_sub_57B72D_udp | 1 | 004E9554 | 209062 |
| 3 | send_udp_3 | unknown | unknown_udp (inferred) | setter_sub_57B72D_udp | 1 | 004E9554 | 209051 |

### 8.3 recv_tcp

| opcode | name | channel | candidate | mechanism | sites | evidence VA | evidence lines |
|---:|---|---|---|---|---:|---|---|
| 0 | recv_tcp_0 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171257 |
| 1 | recv_tcp_1 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005A1E40 | 375916 |
| 2 | recv_tcp_2 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005A1E40 | 375906 |
| 4 | recv_tcp_4 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 005654E8, 00569420, 0057A288, 005B2B2D | 319377, 322748, 337213, 391203 |
| 5 | recv_tcp_5 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 005654E8, 00569420 | 319380, 322751 |
| 6 | recv_tcp_6 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 005654E8, 00569420 | 319383, 322754 |
| 7 | recv_tcp_7 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 6 | 004B6418, 004B65F9, 004B7DF2, 004C86A2 | 164060, 164119, 165420, 180440, 312101, 325914 |
| 9 | recv_tcp_9 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171260 |
| 10 | recv_tcp_10 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 005B2B2D | 171263, 391206 |
| 11 | recv_tcp_11 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 005654E8, 00569420, 005B2B2D | 319385, 322757, 391209 |
| 12 | recv_tcp_12 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 5 | 004BDBF5, 005654E8, 00569420, 0056D2FB | 171265, 319370, 322760, 325917, 391212 |
| 13 | recv_tcp_13 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171253 |
| 14 | recv_tcp_14 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171235 |
| 15 | recv_tcp_15 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004C86A2, 0056D2FB | 180443, 325920 |
| 16 | recv_tcp_16 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 004F672F | 171238, 220188 |
| 17 | recv_tcp_17 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171240 |
| 18 | recv_tcp_18 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171223 |
| 19 | recv_tcp_19 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171286 |
| 20 | recv_tcp_20 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171292 |
| 21 | recv_tcp_21 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B0A63, 004B7DF2, 004F672F, 0055C714 | 159225, 165423, 220191, 312104 |
| 22 | recv_tcp_22 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171298 |
| 23 | recv_tcp_23 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B0A63, 004F672F | 159228, 220194 |
| 24 | recv_tcp_24 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159235 |
| 25 | recv_tcp_25 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180446 |
| 26 | recv_tcp_26 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159238 |
| 27 | recv_tcp_27 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159241 |
| 28 | recv_tcp_28 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159244 |
| 29 | recv_tcp_29 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180450 |
| 31 | recv_tcp_31 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159246 |
| 32 | recv_tcp_32 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 004C86A2 | 171304, 180453 |
| 33 | recv_tcp_33 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171336 |
| 34 | recv_tcp_34 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 0046C2AD, 0055C714 | 101958, 312107 |
| 40 | recv_tcp_40 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005654E8 | 319344 |
| 41 | recv_tcp_41 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005616A5 | 316383 |
| 42 | recv_tcp_42 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005616A5 | 316386 |
| 43 | recv_tcp_43 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005616A5 | 316388 |
| 44 | recv_tcp_44 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005654E8 | 319347 |
| 45 | recv_tcp_45 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005654E8 | 319350 |
| 46 | recv_tcp_46 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005654E8 | 319352 |
| 48 | recv_tcp_48 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004B7DF2, 004C86A2, 004DCF07 | 164063, 165426, 180437, 196978 |
| 49 | recv_tcp_49 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159219 |
| 50 | recv_tcp_50 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171342 |
| 52 | recv_tcp_52 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0056D2FB | 325923 |
| 53 | recv_tcp_53 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005A1E40 | 375922 |
| 55 | recv_tcp_55 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171347 |
| 57 | recv_tcp_57 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159178 |
| 58 | recv_tcp_58 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159184 |
| 59 | recv_tcp_59 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00569420 | 322763 |
| 60 | recv_tcp_60 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171216 |
| 61 | recv_tcp_61 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00569420 | 322765 |
| 62 | recv_tcp_62 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004944F3 | 134058 |
| 63 | recv_tcp_63 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 005B2B2D | 171167, 391214 |
| 65 | recv_tcp_65 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171174 |
| 66 | recv_tcp_66 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171180 |
| 67 | recv_tcp_67 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180414 |
| 69 | recv_tcp_69 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171183 |
| 71 | recv_tcp_71 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004B0A63, 0054055D, 0054D634 | 159187, 288524, 298906 |
| 73 | recv_tcp_73 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159190 |
| 75 | recv_tcp_75 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171186 |
| 76 | recv_tcp_76 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171189 |
| 77 | recv_tcp_77 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159193 |
| 78 | recv_tcp_78 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171191 |
| 79 | recv_tcp_79 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180417 |
| 80 | recv_tcp_80 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180420 |
| 81 | recv_tcp_81 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180423 |
| 82 | recv_tcp_82 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180426 |
| 83 | recv_tcp_83 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180406 |
| 84 | recv_tcp_84 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180386 |
| 85 | recv_tcp_85 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180389 |
| 86 | recv_tcp_86 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180392 |
| 87 | recv_tcp_87 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004CFA4F | 186273 |
| 88 | recv_tcp_88 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180395 |
| 89 | recv_tcp_89 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171160 |
| 93 | recv_tcp_93 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196984 |
| 99 | recv_tcp_99 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004BDBF5, 0053C550, 00574380 | 171113, 285343, 331723 |
| 102 | recv_tcp_102 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004B7DF2, 004D0793, 0055C714 | 164066, 165429, 186896, 312110 |
| 103 | recv_tcp_103 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004B7DF2, 0053C550, 0055C714 | 164068, 165417, 285349, 312094 |
| 104 | recv_tcp_104 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 5 | 004B6418, 004D0793, 004DCF07, 004F672F | 164053, 186881, 196987, 220197, 312074 |
| 105 | recv_tcp_105 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004B6418, 004DCF07, 0055C714 | 164027, 196990, 312077 |
| 106 | recv_tcp_106 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004D0793, 004DCF07, 0055C714 | 164030, 186884, 196992, 312079 |
| 107 | recv_tcp_107 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004B6418, 004D0793, 004DCF07 | 164033, 186887, 196971 |
| 108 | recv_tcp_108 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004D0793 | 186890 |
| 109 | recv_tcp_109 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B6418, 004DCF07 | 164035, 196937 |
| 110 | recv_tcp_110 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B6418, 004DCF07 | 164020, 196940 |
| 111 | recv_tcp_111 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B6418, 004DCF07 | 163993, 196943 |
| 112 | recv_tcp_112 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196946 |
| 113 | recv_tcp_113 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196948 |
| 114 | recv_tcp_114 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004B6418, 004DCF07, 0055C714 | 163996, 196930, 312067 |
| 115 | recv_tcp_115 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004DCF07, 004F672F, 0055C714 | 163999, 196895, 220202, 312014 |
| 116 | recv_tcp_116 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004DCF07, 0053C550, 0055C714 | 164001, 196898, 285355, 312017 |
| 117 | recv_tcp_117 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B6418, 004DCF07 | 163986, 196901 |
| 118 | recv_tcp_118 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196904 |
| 119 | recv_tcp_119 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196906 |
| 120 | recv_tcp_120 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159195 |
| 121 | recv_tcp_121 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B6418 | 163961 |
| 122 | recv_tcp_122 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171119 |
| 123 | recv_tcp_123 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171122 |
| 124 | recv_tcp_124 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196888 |
| 125 | recv_tcp_125 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220180 |
| 126 | recv_tcp_126 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0055C714 | 312020 |
| 127 | recv_tcp_127 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0055C714 | 312023 |
| 128 | recv_tcp_128 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0055C714 | 312026 |
| 129 | recv_tcp_129 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0055C714 | 312029 |
| 130 | recv_tcp_130 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0055C714 | 312031 |
| 131 | recv_tcp_131 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004FF201 | 228630 |
| 133 | recv_tcp_133 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B7DF2 | 165438 |
| 134 | recv_tcp_134 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B7DF2 | 165441 |
| 135 | recv_tcp_135 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220155 |
| 136 | recv_tcp_136 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220161 |
| 137 | recv_tcp_137 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220167 |
| 138 | recv_tcp_138 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220172 |
| 139 | recv_tcp_139 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220146 |
| 140 | recv_tcp_140 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220115 |
| 141 | recv_tcp_141 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220118 |
| 142 | recv_tcp_142 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220121 |
| 144 | recv_tcp_144 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004F672F, 00506274 | 220124, 234633 |
| 145 | recv_tcp_145 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220127 |
| 146 | recv_tcp_146 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004F672F, 00506274 | 220130, 234636 |
| 148 | recv_tcp_148 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220133 |
| 149 | recv_tcp_149 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220136 |
| 150 | recv_tcp_150 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0050F105 | 242813 |
| 151 | recv_tcp_151 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220139 |
| 152 | recv_tcp_152 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00507451 | 235598 |
| 153 | recv_tcp_153 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220107 |
| 154 | recv_tcp_154 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220043 |
| 155 | recv_tcp_155 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00523C6A | 263301 |
| 156 | recv_tcp_156 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220046 |
| 157 | recv_tcp_157 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220049 |
| 158 | recv_tcp_158 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220052 |
| 159 | recv_tcp_159 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00507451 | 235601 |
| 160 | recv_tcp_160 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0050F105 | 242816 |
| 161 | recv_tcp_161 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0050F105 | 242819 |
| 164 | recv_tcp_164 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220055 |
| 165 | recv_tcp_165 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004DCF07, 004F672F | 196861, 220058 |
| 166 | recv_tcp_166 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220061 |
| 167 | recv_tcp_167 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220064 |
| 168 | recv_tcp_168 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220067 |
| 169 | recv_tcp_169 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220070 |
| 170 | recv_tcp_170 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220073 |
| 171 | recv_tcp_171 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004F672F, 00506274 | 220076, 234639 |
| 173 | recv_tcp_173 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220079 |
| 174 | recv_tcp_174 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220082 |
| 175 | recv_tcp_175 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0057B430 | 338317 |
| 176 | recv_tcp_176 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0057B430 | 338320 |
| 177 | recv_tcp_177 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0057B430 | 338322 |
| 178 | recv_tcp_178 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F9765 | 223053 |
| 179 | recv_tcp_179 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F9765 | 223055 |
| 180 | recv_tcp_180 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220085 |
| 181 | recv_tcp_181 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004F672F, 00506274 | 220088, 234642 |
| 182 | recv_tcp_182 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220091 |
| 184 | recv_tcp_184 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004B6418, 004DCF07, 004F672F | 163964, 196864, 220094 |
| 185 | recv_tcp_185 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B6418, 004BDBF5 | 163970, 171125 |
| 186 | recv_tcp_186 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171131 |
| 187 | recv_tcp_187 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B7DF2 | 165443 |
| 188 | recv_tcp_188 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171134 |
| 189 | recv_tcp_189 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 005A1E40 | 171139, 375902 |
| 190 | recv_tcp_190 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004F672F | 220097 |
| 191 | recv_tcp_191 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004B0A63, 004F672F | 159170, 220100 |
| 193 | recv_tcp_193 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171103 |
| 194 | recv_tcp_194 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 170997 |
| 196 | recv_tcp_196 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171000 |
| 197 | recv_tcp_197 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171003 |
| 198 | recv_tcp_198 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 0053C550, 00549E03 | 285361, 296370 |
| 199 | recv_tcp_199 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 0053C550, 00549E03, 005C279C | 285364, 296373, 406008 |
| 200 | recv_tcp_200 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171005 |
| 201 | recv_tcp_201 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 0053C550, 00549E03 | 285366, 296376 |
| 202 | recv_tcp_202 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00549E03 | 296384 |
| 203 | recv_tcp_203 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171008 |
| 204 | recv_tcp_204 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0053C550 | 285336 |
| 205 | recv_tcp_205 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171011 |
| 206 | recv_tcp_206 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171014 |
| 207 | recv_tcp_207 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171017 |
| 210 | recv_tcp_210 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171020 |
| 211 | recv_tcp_211 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171023 |
| 212 | recv_tcp_212 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00549E03 | 296390 |
| 213 | recv_tcp_213 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171026 |
| 214 | recv_tcp_214 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0053C550 | 285403 |
| 215 | recv_tcp_215 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0053C550 | 285409 |
| 220 | recv_tcp_220 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005447F0 | 291958 |
| 221 | recv_tcp_221 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0054055D | 288527 |
| 222 | recv_tcp_222 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0054055D | 288529 |
| 224 | recv_tcp_224 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 00549E03 | 171029, 296396 |
| 226 | recv_tcp_226 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159284 |
| 227 | recv_tcp_227 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159287 |
| 228 | recv_tcp_228 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159290 |
| 229 | recv_tcp_229 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159293 |
| 230 | recv_tcp_230 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159296 |
| 231 | recv_tcp_231 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004DCF07 | 196870 |
| 232 | recv_tcp_232 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171032 |
| 233 | recv_tcp_233 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159298 |
| 234 | recv_tcp_234 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159277 |
| 235 | recv_tcp_235 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171035 |
| 237 | recv_tcp_237 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171038 |
| 238 | recv_tcp_238 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0053C550 | 285412 |
| 239 | recv_tcp_239 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180398 |
| 240 | recv_tcp_240 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171041 |
| 241 | recv_tcp_241 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180383 |
| 242 | recv_tcp_242 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00484668 | 121653 |
| 243 | recv_tcp_243 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00484668 | 121656 |
| 244 | recv_tcp_244 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00484668 | 121659 |
| 245 | recv_tcp_245 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00484668 | 121661 |
| 246 | recv_tcp_246 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005E3AC9 | 436906 |
| 248 | recv_tcp_248 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 2 | 004BDBF5, 00552332 | 171044, 302886 |
| 249 | recv_tcp_249 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159329 |
| 250 | recv_tcp_250 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171047 |
| 251 | recv_tcp_251 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171050 |
| 252 | recv_tcp_252 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171053 |
| 253 | recv_tcp_253 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171056 |
| 254 | recv_tcp_254 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171059 |
| 255 | recv_tcp_255 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0053C550 | 285418 |
| 256 | recv_tcp_256 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171062 |
| 257 | recv_tcp_257 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005C279C | 406011 |
| 258 | recv_tcp_258 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005C279C | 406014 |
| 259 | recv_tcp_259 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 005C279C | 406016 |
| 260 | recv_tcp_260 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171065 |
| 261 | recv_tcp_261 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 4 | 004B6418, 004C86A2, 004DCF07, 00574380 | 163975, 180354, 196872, 331729 |
| 262 | recv_tcp_262 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00549E03 | 296398 |
| 263 | recv_tcp_263 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004C86A2 | 180360 |
| 264 | recv_tcp_264 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159332 |
| 265 | recv_tcp_265 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171070 |
| 266 | recv_tcp_266 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 0050F105 | 242821 |
| 267 | recv_tcp_267 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159342 |
| 268 | recv_tcp_268 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171073 |
| 269 | recv_tcp_269 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171076 |
| 270 | recv_tcp_270 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331735 |
| 271 | recv_tcp_271 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331741 |
| 272 | recv_tcp_272 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331747 |
| 273 | recv_tcp_273 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331752 |
| 274 | recv_tcp_274 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331717 |
| 275 | recv_tcp_275 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331760 |
| 276 | recv_tcp_276 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331763 |
| 277 | recv_tcp_277 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331766 |
| 278 | recv_tcp_278 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004C86A2, 0053C550, 00574380 | 180368, 285424, 331769 |
| 279 | recv_tcp_279 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 3 | 004C86A2, 0053C550, 00574380 | 180373, 285429, 331772 |
| 280 | recv_tcp_280 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 00574380 | 331774 |
| 281 | recv_tcp_281 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171079 |
| 282 | recv_tcp_282 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171082 |
| 283 | recv_tcp_283 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171085 |
| 284 | recv_tcp_284 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171088 |
| 286 | recv_tcp_286 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159417 |
| 287 | recv_tcp_287 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159420 |
| 288 | recv_tcp_288 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004B0A63 | 159453 |
| 289 | recv_tcp_289 | unknown | enGameServerPacket_or_enGeneralServerPacket (inferred) | dispatch_first_read_i16 | 1 | 004BDBF5 | 171091 |
| 70 | PUserInfoResult | enGameServerPacket | enGameServerPacket (proved) | rtti_handler_registration | 1 | 004BC9CC | 170079 |
| 183 | PTimebombServer | enGameServerPacket | enGameServerPacket (proved) | rtti_handler_registration | 1 | 00509AF8 | 237355 |

## Phase 2 semantics merge (2026-12-16, static-only)

`scripts/apply_semantics.py` folds `analysis/semantics_01..07_*.json`
(570 entries incl. stage/strategy variants, Connect recv, UDP recv 0–5)
into this registry; `scripts/extract_opcode_registry.py` re-applies it after
extraction. Verified: full extractor re-run + apply re-run are byte-identical
(md5) for registry JSON/CSV and `analysis/semantics_summary.json`.

New per-row columns: `family`, `semantic_name`,
`semantic_name_confidence` (label confidence — original RTTI `name` unchanged,
still proved for only 70/183/146), `semantic_confidence` (family verdict),
`semantic_confidence_strict` (proved only if verdict proved and zero unknown
fields; normalizes differing family standards), field counts by confidence,
`semantic_entry_count`, `cross_families`, `semantics_sources`.
Primary entry = coverage-map family preferred, then confidence, then field
count; variants/cross-family entries remain in the family JSONs.

Coverage: 434/434 registry rows now have a semantic entry (27 via coordinator
gapfill `docs/families/07-coverage-gapfill.md`, honestly mostly unknown).
Primary rows by family: 01-login 46, 02-lobby-room 76, 03-ingame 99,
04-shop 88, 05-chat 46, 06-misc 79.
Strict semantic confidence: proved 21 (4.8%), inferred 282 (65.0%),
unknown 131 (30.2%). Primary fields 1,296: proved 198 (15.3%),
inferred 425 (32.8%), unknown 673 (51.9%).
By direction (strict): send_tcp 12/115/57, recv_tcp 9/162/74, send_udp 0/5/0
(proved/inferred/unknown). Entry-level fields 1,643: proved 276,
inferred 551, unknown 816. See `analysis/semantics_summary.json`.

## Phase 3 semantics + readiness merge (2026-12-16, static-only)

`scripts/merge_phase3_semantics.py` folds variant corrections
(`analysis/semantics_08_variants.json`, families/08) and structure
usage-join expansions (`analysis/structures.json`, families/09) into
the per-family semantics entries; `scripts/apply_semantics.py` then
merges into the registry and computes per-row implementation readiness
(`core_flow`, `flow_stage`, `readiness`, `readiness_assumptions`).
Pipeline re-run verified byte-identical (see docs/07 §6).

Strict semantic confidence: proved 23 (5.3%), inferred 376 (86.6%),
unknown 35 (8.1%) — down from unknown 131 in Phase 2. Primary fields
1,388: proved 240 / inferred 595 / unknown 553 (39.8%).
Readiness: core flow (174 rows) ready 1 / ready-with-assumptions 125 /
blocked 48; long-tail (260) ready 15 / ready-with-assumptions 179 /
blocked 66. General channel proved absent in this build and UDP2
nibble resolved (families/10); component/CStage handler scan found no
漏收 opcode. Gate still NOT cleared (docs/07 §6.4).
