# 03 Client→Server Packets (CSendPacket family)

來源：`CA.exe_0_y06j.c`（Hex-Rays）+ `CA.exe` vtable 實讀。由 `scripts/extract_c2s.py` 程式化萃取產生，可重跑。
`proved` = 由實作/vtable/RTTI 直接證明；`inferred` = 由呼叫脈絡推論；`unknown` = 未解。行號為 C 匯出行號，VA 為呼叫者函式 VA。

## 覆蓋總覽

- 有 opcode 的建構/重置 site：**320**；default ctor（無 opcode，之後以 reset 重用或為成員物件）：7。
- 唯一 (channel, opcode)：**189**；opcode 值域 0..338。
- `CSendPacket::possible_ctor_or_dtor`：6 sites
- `CSendPacket::possible_ctor_or_dtor_1`：1 sites
- `CSendPacket::possible_ctor_or_dtor_2`：48 sites
- `CSendPacket::possible_ctor_or_dtor_3`：237 sites
- `CSendPacketBase::possible_ctor_or_dtor_2`：6 sites
- `CSendPacketUDP::possible_ctor_or_dtor`：1 sites
- `CSendPacketUDP::possible_ctor_or_dtor_1`：3 sites
- `sub_57B68E`：2 sites
- `sub_57B69C`：20 sites
- `sub_57B72D`：3 sites
- `CSendPacketConnect`：匯出中**無任何呼叫點**（僅定義 L594843/L595792/L595806 與 vtable 0x7CE294）；proved 為未被此 client 直接使用或已 dead-code/inline 消失，unknown 其原本用途。
- README 初始數字 49/238 含定義行本身；實際呼叫點 ctor_2=48、ctor_3=237（proved，本萃取）。另有 reset/base-direct/_1/UDP 等間接路徑，README 未計。
- 變數 opcode：4 sites，皆可由同函式前置賦值解析（47@L133618、70@L158520/L158561、9@L318592）；無真正 runtime 變數 opcode（proved，限此匯出）。

## Primitive 型別（proved）

CSendPacket vtable 0x7BF714 / UDP 0x7BF784 / Base 0x7CE214 / Connect 0x7CE294 實讀 slot 對應；impl 皆為 **big-endian**，cipher degree（物件 +7 dword）1..3 時 XOR 混淆（u8^0x5A、u16^0xA569、u32^0x96CA5395、u64 低32^0x71B18589、bytes 逐 byte XOR，見 evidence），degree 0 為明文。ctor_2/ctor_3/reset_57B68E/57B69C degree=2；UDP degree=0。opcode 本身以 u16（sub_695650）寫入 payload 首 2 bytes。

| writer | vtable slot | impl VA | 型別 | 說明 |
|---|---|---|---|---|
| `sub_695630` | +32 | 0x695FE0 | u8 | 1B |
| `sub_695650` | +36 | 0x696070 | u16 | 2B BE |
| `sub_695670` | +40 | 0x696100 | u32 | 4B BE |
| `sub_695690` | +44 | 0x696190 | u64 | 8B BE（直接呼叫 0 sites） |
| `sub_6956C0` | +48 | 0x6979B0 | str_u16len | u16 len + bytes；len>0x7FFF 時只寫 len=0；arg 為 string 物件 |
| `sub_6956E0` | +52 | 0x697AD0 | str_keyed_u16len | u16 len + 以 key 參數變換的 bytes（key 常見 0x11223344/0x44332211/0xAABBCCDD） |
| `sub_695710` | +56 | 0x696210 | bytes_raw | ptr+len 原始 bytes，無長度前綴 |
| `sub_695740` | +60 | 0x6962A0 | cstr_obj | 自訂 string 物件；degree!=0 時 u32 len+bytes，degree=0 只寫 bytes（直接呼叫 0 sites） |

欄位 pattern 記號：`*`=迴圈內（heuristic 區塊追蹤）、`?`=條件區塊內；`fixed` = 含 opcode u16 的固定 payload 長度（僅全固定且無條件/迴圈時）。

## Channel 判定（inferred）

ctor_2（opcode 0..47）與 ctor_3（64..338）實作完全相同（皆 degree=2，L338423/L338433），差異僅在 C++ enum 型別 overload；依 opcode 值域與 PTimebombClient=enGameClientPacket/146 走 ctor_3，推論 ctor_2=general/login 類、ctor_3=game 類。reset_57B68E（opcode 16,40）↔general、reset_57B69C（68..314）↔game 同理。**未證明**對應不同 socket；send 皆經 sub_57B757→sub_5D842A(dword_92E2E8)。UDP 經 sub_57B792 另一路徑（proved 不同 send 函式）。

## Channel: general(ctor_2)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 0 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 3 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 4 | 2 | 2 | 2 |  | unknown（見下方呼叫脈絡） (unknown) |
| 5 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 6 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 7 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 8 | 2 | 2 | 0, 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 9 | 4 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 10 | 3 | 3 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 12 | 1 | 1 | 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 13 | 2 | 1 |  | CLobbyStage, CLobbyStageGuild | unknown（見下方呼叫脈絡） (unknown) |
| 14 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 16 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 20 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 21 | 4 | 2 |  | CChattingStage, CExchangeStage, CPrepareStageGuild | unknown（見下方呼叫脈絡） (unknown) |
| 22 | 7 | 2 |  | CChattingStage, CGameStage, CPrepareStageGuild | unknown（見下方呼叫脈絡） (unknown) |
| 27 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 28 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 29 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 32 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 34 | 2 | 1 | 0, 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 35 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 36 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 37 | 1 | 1 | 11 |  | unknown（見下方呼叫脈絡） (unknown) |
| 38 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 44 | 1 | 1 |  | CQuestWnd | unknown（見下方呼叫脈絡） (unknown) |
| 46 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 47 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |

### general(ctor_2) opcode 0（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u32,u32,u32,u32`×1
  - 0x005A1E40 L375888 `int sub_5A1E40() {` fixed=22 writes: u32((int)dword_92AAF8[2])@L375890; u32(*(_DWORD *)(dword_929D68 + 88))@L375891; u32(*(_DWORD *)(dword_92D9EC + 108))@L375892; u32(v0)@L375894; u32(*(_DWORD *)(dword_92D9EC + 112))@L375896 | send_tcp(57B757)@L375897

### general(ctor_2) opcode 3（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`str_u16len?,u8?`×1；`str_u16len?`×1
  - 0x00496AA6 L135966 `void __thiscall sub_496AA6(int this, int a2) {` fixed=None writes: str_u16len((int)v19)@L135968?; u8(v17)@L135969? | send_tcp(57B757)@L135970 | strings: ErrWrongId / DescID
  - 0x00498367 L137117 `void __thiscall sub_498367(_DWORD *this) {` fixed=None writes: str_u16len(v13)@L137120? | send_tcp(57B757)@L137121

### general(ctor_2) opcode 4（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,str_u16len?,str_u16len?,u8?,str_u16len?,str_u16len?,u8?,u8?,str_u16len?,u8?,str_u16len?,str_u16len?,u8?,str_u16len?,u8?,str_u16len?,u8?,str_u16len?`×1；`str_u16len?,str_u16len?,str_u16len?,str_u16len?,str_u16len?,u8?`×1
  - 0x00496D15 L136092 `void __thiscall sub_496D15(int this) {` fixed=None writes: u8(2)@L136098?; str_u16len(v13)@L136100?; str_u16len((int)v30)@L136104?; u8(v15)@L136108?; str_u16len(v16)@L136110?; str_u16len((int)v30)@L136114?; u8(v18)@L136121?; u8(1)@L136129?; str_u16len(v20)@L136131?; u8(0)@L136138?; str_u16len(v22)@L136140?; str_u16len((int)v30)@L136145?; u8(2)@L136153?; str_u16len(v24)@L136155?; u8(v25)@L136157?; str_u16len(v26)@L136159?; u8(*(_DWORD *)(this + 5144) != 0)@L136162?; str_u16len(v27)@L136164? | send_tcp(57B757)@L136122 | strings: DescID
  - 0x004985CD L137249 `void __thiscall sub_4985CD(_DWORD **this) {` fixed=None writes: str_u16len(v15)@L137252?; str_u16len(v16)@L137254?; str_u16len(v17)@L137256?; str_u16len(v18)@L137258?; str_u16len((int)(this + 1156))@L137259?; u8(v19)@L137261? | send_tcp(57B757)@L137262 | strings: NotValidPassword

### general(ctor_2) opcode 5（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?,u16?`×1
  - 0x0056AF39 L324963 `void __thiscall sub_56AF39(int this, int a2) {` fixed=None writes: u8(v67)@L324966?; u32(v68)@L324968?; u16(v73)@L324980? | send_tcp(57B757)@L324982

### general(ctor_2) opcode 6（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len*?,u32*?`×1
  - 0x004C55BA L178037 `void __thiscall sub_4C55BA(void *this, _DWORD *i) {` fixed=None writes: u8(v10)@L178040?; str_u16len((int)v18)@L178048*?; u32(v12)@L178052*? | send_tcp(57B757)@L178057

### general(ctor_2) opcode 7（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×2
  - 0x005A885A L381947 `void sub_5A885A() {` fixed=None writes: str_u16len((int)v2)@L381951? | send_tcp(57B757)@L381954 | strings: %s\\%s / CA_Crash_info.nfo / rt
  - 0x005D090B L419571 `void sub_5D090B() {` fixed=None writes: str_u16len((int)v1)@L419575? | send_tcp(57B757)@L419578 | strings: %s\\%s.log / Crash_CA.dmp

### general(ctor_2) opcode 8（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,u32?,bytes_raw?`×1；`u8?,u32?`×1
  - 0x005D06FA L419482 `HANDLE __stdcall sub_5D06FA(LONG lDistanceToMove) {` fixed=None writes: u8(1)@L419484?; u32(NumberOfBytesRead)@L419485?; bytes_raw((int)lpValueName, NumberOfBytesRead)@L419486? | send_tcp(57B757)@L419487 | strings: %s\\%s / Crash_CA.dmp
  - 0x005D137C L420066 `void sub_5D137C() {` fixed=None writes: u8(0)@L420068?; u32(v6)@L420069? | send_tcp(57B757)@L420070 | strings: %s\\%s / Crash_CA.dmp

### general(ctor_2) opcode 9（4 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×4
  - 0x004B94A6 L167037 `void __stdcall sub_4B94A6(int *a1) {` fixed=None writes: u32(v1)@L167040? | send_tcp(57B757)@L167041
  - 0x00563721 L318592 `void __thiscall sub_563721(int *this, int *a2) {` fixed=None writes: u32(v60)@L318595? | send_tcp(57B757)@L318596 | strings: ErrLoginUnknown
  - 0x00566E08 L320997 `void __thiscall sub_566E08(_DWORD *this, int *a2) {` fixed=None writes: u32(v50)@L321000? | send_tcp(57B757)@L321001 | strings: ErrLoginUnknown
  - 0x005B21B5 L390868 `void __thiscall sub_5B21B5(_DWORD *this, int *a2) {` fixed=None writes: u32(v30)@L390871? | send_tcp(57B757)@L390872

### general(ctor_2) opcode 10（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：3 種（分支/變體，見下）：`str_u16len*?`×1；`(no writes)`×1；`str_u16len?`×1
  - 0x00563721 L318383 `void __thiscall sub_563721(int *this, int *a2) {` fixed=None writes: str_u16len((int)v74)@L318389*? | send_tcp(57B757)@L318392 | strings: ReqDisconn
  - 0x00567400 L321320 `void __thiscall sub_567400(_DWORD *this, int *a2) {` fixed=2 writes: (no writes) | send_tcp(57B757)@L321322 | strings: ErrLoginAlready / ReqDisconn
  - 0x005B2878 L391084 `void __thiscall sub_5B2878(_DWORD *this, int *a2) {` fixed=None writes: str_u16len((int)v9)@L391089? | send_tcp(57B757)@L391092

### general(ctor_2) opcode 12（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?,str_u16len?,str_u16len?,str_u16len?,str_u16len?,u32?,u32?,u8?`×1
  - 0x004C667A L178848 `void sub_4C667A() {` fixed=None writes: u8(1)@L178882?; str_u16len((int)v14)@L178883?; str_u16len((int)v19)@L178884?; str_u16len((int)v20)@L178885?; str_u16len((int)v18)@L178886?; str_u16len((int)v17)@L178887?; u32(v5)@L178888?; u32(v2)@L178889?; u8(0)@L178893? | send_tcp(57B757)@L178895 | strings: %s%s%s%s%s

### general(ctor_2) opcode 13（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×2
  - 0x004BF661 L172741 `void CLobbyStageGuild::sub_4BF661() {` class=CLobbyStageGuild fixed=2 writes: (no writes) | send_tcp(57B757)@L172743
  - 0x004C1944 L174683 `void CLobbyStage::sub_4C1944() {` class=CLobbyStage fixed=2 writes: (no writes) | send_tcp(57B757)@L174685

### general(ctor_2) opcode 14（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u32`×1
  - 0x005AA9CC L383931 `void __thiscall sub_5AA9CC(_DWORD *this) {` fixed=10 writes: u32(Time)@L383933; u32(v3)@L383934 | send_tcp(57B757)@L383935; send_helper(5AA68F->vtable+96/queue)@L383938

### general(ctor_2) opcode 16（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×1
  - 0x004AD598 L156702 `void __thiscall sub_4AD598(int *this, _DWORD *n6_3) {` fixed=None writes: str_u16len((int)v52)@L156704? | send_throttled(5D8174,200ms)@L156739 | strings: ValentineEventHeart / DenyAllChatOn / %s\n

### general(ctor_2) opcode 20（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?`×1
  - 0x004AD598 L156522 `void __thiscall sub_4AD598(int *this, _DWORD *n6_3) {` fixed=None writes: str_u16len((int)(this_2 + 1959))@L156524?; str_u16len((int)n6)@L156525? | send_throttled(5D8174,200ms)@L156526

### general(ctor_2) opcode 21（4 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u16?,u32?,str_u16len?,u8?`×2；`u16?,u32?,str_u16len?`×2
  - 0x004B4F83 L163025 `int __thiscall CChattingStage::sub_4B4F83(int *this, _DWORD *a2) {` class=CChattingStage fixed=None writes: u16(v35)@L163028?; u32((int)j[92])@L163029?; str_u16len((int)v64)@L163030?; u8(1)@L163031? | send_throttled(5D8174,200ms)@L163032 | strings: CantInviteSelf / InviteUser
  - 0x004DB16C L195581 `int __thiscall CPrepareStage::sub_4DB16C(int *this, _DWORD *a2) {` class=CPrepareStageGuild fixed=None writes: u16(v31)@L195584?; u32((int)j[92])@L195585?; str_u16len((int)v60)@L195586? | send_throttled(5D8174,200ms)@L195587 | strings: CantInviteSelf / InviteUser
  - 0x0055AAF0 L310624 `int __thiscall CExchangeStage::sub_55AAF0(int *this, _DWORD *a2) {` class=CExchangeStage fixed=None writes: u16(v20)@L310627?; u32((int)j[92])@L310628?; str_u16len((int)v44)@L310629?; u8(0)@L310630? | send_throttled(5D8174,200ms)@L310631 | strings: CantInviteSelf / InviteUser
  - 0x005E9F86 L442184 `void __thiscall sub_5E9F86(int *this, int n2) {` fixed=None writes: u16(v8)@L442192?; u32((int)j[92])@L442193?; str_u16len((int)v39)@L442194? | send_throttled(5D8174,200ms)@L442195 | strings: InviteUser

### general(ctor_2) opcode 22（7 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,str_u16len?`×6；`u8*?,str_u16len*?`×1
  - 0x0044E8A1 L74791 `void __thiscall sub_44E8A1(_DWORD *this, int a2) {` fixed=None writes: u8(v22)@L74794*?; str_u16len((int)v26)@L74797*? | send_tcp(57B757)@L74800
  - 0x004B2B37 L161049 `void __thiscall sub_4B2B37(_DWORD *this, int a2, int a3, int a4) {` fixed=None writes: u8(a2)@L161051?; str_u16len((int)v13)@L161054? | send_tcp(57B757)@L161057
  - 0x004B3EB0 L162135 `void __thiscall CChattingStage::sub_4B3EB0(int *this, int k) {` class=CChattingStage fixed=None writes: u8(v9)@L162137?; str_u16len((int)v16)@L162140? | send_tcp(57B757)@L162143
  - 0x004D3EED L189951 `void __thiscall sub_4D3EED(_DWORD *this, int a2, int a3, int a4) {` fixed=None writes: u8(a2)@L189953?; str_u16len((int)v13)@L189956? | send_tcp(57B757)@L189959
  - 0x004D9A28 L194437 `void __thiscall CPrepareStage::sub_4D9A28(int *this, int k_1) {` class=CPrepareStageGuild fixed=None writes: u8(v9)@L194439?; str_u16len((int)v24)@L194442? | send_tcp(57B757)@L194445
  - 0x004EF58C L214555 `int __thiscall CItemBoxOwner::sub_4EF58C(unsigned int *this, int a2, int a3, int a4) {` class=CGameStage fixed=None writes: u8(a2)@L214557?; str_u16len((int)v23)@L214560? | send_tcp(57B757)@L214563
  - 0x004F18E1 L216262 `void __thiscall sub_4F18E1(int this, unsigned int n7, int a3) {` fixed=None writes: u8(v27)@L216264?; str_u16len((int)v24)@L216270? | send_tcp(57B757)@L216273

### general(ctor_2) opcode 27（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u16`×1
  - 0x0059A700 L368617 `int __stdcall sub_59A700(int a1, int a2) {` fixed=8 writes: u32(a1)@L368619; u16(a2)@L368620 | no direct send; other_calls=L368624:(*(void (__thiscall **)(int, unsigned int *))(*(_DWORD *)v2 + 64))(v2, v4);

### general(ctor_2) opcode 28（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u16`×1
  - 0x0059B5A2 L369636 `void __stdcall sub_59B5A2(int a1, int a2) {` fixed=8 writes: u32(a1)@L369638; u16(a2)@L369639 | send_tcp(57B757)@L369640

### general(ctor_2) opcode 29（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?,str_u16len?`×1
  - 0x0046BABD L101522 `void __thiscall sub_46BABD(_DWORD **this) {` fixed=None writes: str_u16len(v2)@L101525?; str_u16len((int)v8)@L101536?; str_u16len(v4)@L101545? | send_tcp(57B757)@L101547

### general(ctor_2) opcode 32（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len*?,str_u16len*?,u8*?,u32*?`×1
  - 0x0055FB0B L314890 `void __thiscall sub_55FB0B(char *this, _DWORD *a2) {` fixed=None writes: u8(v3)@L314892?; str_u16len(v8)@L314903*?; str_u16len((int)v9)@L314910*?; u8((unsigned __int8)n3[v5])@L314914*?; u32(v12[v5++])@L314915*? | send_tcp(57B757)@L314920 | strings: 000000

### general(ctor_2) opcode 34（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?`×2
  - 0x0049A5CA L138626 `void __thiscall sub_49A5CA(int this) {` fixed=None writes: u8(0)@L138628?; str_u16len((int)v17)@L138629? | send_tcp(57B757)@L138630 | strings: ErrWrongId / DescID
  - 0x0049A7F4 L138747 `void __thiscall sub_49A7F4(int this) {` fixed=None writes: u8(1)@L138749?; str_u16len((int)v17)@L138750? | send_tcp(57B757)@L138751 | strings: ErrWrongId / DescPTID

### general(ctor_2) opcode 35（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len,str_u16len,str_u16len,str_u16len,str_u16len,u8,str_u16len,str_u16len`×1
  - 0x0049AB07 L138869 `void __thiscall sub_49AB07( int this, char *a2, int a3, int a4, int a5, int a6, int a7, char *a8, int a9, int ` fixed=None writes: str_u16len(v14)@L138872; str_u16len(v15)@L138874; str_u16len(v16)@L138876; str_u16len((int)&a2)@L138877; str_u16len((int)&a8)@L138878; u8(v17)@L138880; str_u16len((int)v20)@L138887; str_u16len((int)v21)@L138888 | send_tcp(57B757)@L138889

### general(ctor_2) opcode 36（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?,u8?`×1
  - 0x0049B6E4 L139449 `void __thiscall sub_49B6E4(int this) {` fixed=None writes: str_u16len(v22)@L139452?; str_u16len(v23)@L139454?; u8(v24)@L139456? | send_tcp(57B757)@L139457 | strings: DescPwdConfirm / DescPwd

### general(ctor_2) opcode 37（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?`×1
  - 0x00529AFB L269473 `int __thiscall sub_529AFB(int this, char n2, int a3) {` fixed=None writes: u8(11)@L269475?; u32(0)@L269476? | send_tcp(57B757)@L269477

### general(ctor_2) opcode 38（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8,str_u16len*?,u32*?,u8,u32`×1
  - 0x00529D8E L269623 `int __thiscall sub_529D8E(unsigned __int8 *this) {` fixed=None writes: u8(*(this + 8))@L269626; u8(v2)@L269627; str_u16len((int)v9)@L269635*?; u32(v5)@L269639*?; u8(*(this + 28))@L269644; u32(*(_DWORD *)(dword_92AAF4 + 8))@L269645 | send_helper(5AA68F->vtable+96/queue)@L269646

### general(ctor_2) opcode 44（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?,u32?`×1
  - 0x00551AE2 L302544 `void __thiscall CQuestWnd::sub_551AE2(int *this, int *n1002) {` class=CQuestWnd fixed=None writes: u8(*((unsigned __int8 *)this + 304))@L302546?; u32(v12)@L302547?; u32(n0x14)@L302548? | send_tcp(57B757)@L302549

### general(ctor_2) opcode 46（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?,str_u16len?,str_u16len?`×1
  - 0x00495C32 L135215 `void __thiscall sub_495C32(_DWORD **this) {` fixed=None writes: str_u16len(v3)@L135218?; str_u16len((int)v10)@L135229?; str_u16len(v5)@L135238?; str_u16len(v6)@L135241? | send_tcp(57B757)@L135242

### general(ctor_2) opcode 47（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?`×1
  - 0x00493A3F L133618 `void __thiscall sub_493A3F(int this) {` fixed=None writes: str_u16len((int)v19)@L133620?; str_u16len((int)v20)@L133621? | send_tcp(57B757)@L133622

## Channel: general?(ctor_1,deg-arg)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 33 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |

### general?(ctor_1,deg-arg) opcode 33（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,str_keyed_u16len*?,str_keyed_u16len*?,str_u16len*?,str_u16len*?,u8*?`×1
  - 0x00561394 L316310 `void __thiscall sub_561394(void *this, _DWORD *a2) {` fixed=None writes: u8(n2)@L316312?; u8(*(int *)v22)@L316314?; str_keyed_u16len((int)v15, 287454020)@L316323*?; str_keyed_u16len((int)v12, 1144201745)@L316329*?; str_u16len((int)v13)@L316339*?; str_u16len((int)v14)@L316347*?; u8(n0xB_0[n277])@L316352*? | send_tcp(57B757)@L316358

## Channel: general?(base_direct)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 2 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 6 | 3 | 3 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 11 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 31 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |

### general?(base_direct) opcode 2（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32*?,bytes_raw*?,str_keyed_u16len*?,str_keyed_u16len*?,str_keyed_u16len*?,str_u16len*?,u8*?,bytes_raw?,u32?`×1
  - 0x005D8BD8 L426384 `void __thiscall sub_5D8BD8(_DWORD *this, int a2, int a3, int a4) {` fixed=None writes: u8(v20)@L426386?; u32(v7)@L426395*?; bytes_raw(v8, v7)@L426397*?; str_keyed_u16len((int)v13, 287454020)@L426405*?; str_keyed_u16len((int)v16, 1144201745)@L426412*?; str_keyed_u16len((int)v14, 1144201745)@L426421*?; str_u16len((int)v23)@L426432*?; u8(*(_DWORD *)(n1108 + n0xB_0))@L426433*?; bytes_raw(v19, 16)@L426443?; u32(a3)@L426444? | send_direct(5D842A)@L426445 | strings: Invalid User Id and Password!

### general?(base_direct) opcode 6（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：3 種（分支/變體，見下）：`u8?,str_u16len?,u32?`×1；`u8?,str_u16len?,u32?,u32?,u8?,u32?,u32?`×1；`u8?,str_u16len?,u32?,u8?`×1
  - 0x005D8879 L426213 `void __thiscall sub_5D8879(int this) {` fixed=None writes: u8(v2)@L426216?; str_u16len((int)v7)@L426222?; u32(v5)@L426226? | send_direct(5D842A)@L426228
  - 0x005D893D L426248 `void __thiscall sub_5D893D(int this, int a2, int a3) {` fixed=None writes: u8(v4)@L426251?; str_u16len((int)v10)@L426257?; u32(v7)@L426261?; u32(v8)@L426263?; u8(*(unsigned __int8 *)(this + 8))@L426265?; u32(a2)@L426266?; u32(a3)@L426267? | send_direct(5D842A)@L426268
  - 0x005D8A3F L426288 `void __thiscall sub_5D8A3F(int this, int a2) {` fixed=None writes: u8(v3)@L426291?; str_u16len((int)v8)@L426297?; u32(v6)@L426301?; u8(a2)@L426303? | send_direct(5D842A)@L426304

### general?(base_direct) opcode 11（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_keyed_u16len?,str_keyed_u16len?,bytes_raw?,u32?`×1
  - 0x005D85A0 L426114 `void __thiscall sub_5D85A0(int this, char *a2, int a3, int a4) {` fixed=None writes: str_keyed_u16len((int)v11, 287454020)@L426116?; str_keyed_u16len((int)v12, -1430532899)@L426117?; bytes_raw(v9, 16)@L426118?; u32(a4)@L426119? | send_direct(5D842A)@L426120 | strings: GI=

### general?(base_direct) opcode 31（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_keyed_u16len?,str_keyed_u16len?`×1
  - 0x005D8494 L426041 `void __thiscall sub_5D8494(int this) {` fixed=None writes: u8(i_1)@L426043?; str_keyed_u16len((int)v7, 287454020)@L426049?; str_keyed_u16len((int)v6, 1144201745)@L426055? | send_direct(5D842A)@L426059

## Channel: general(reset_57B68E)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 16 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 40 | 1 | 1 | 0 |  | unknown（見下方呼叫脈絡） (unknown) |

### general(reset_57B68E) opcode 16（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len`×1
  - 0x004A3E36 L148054 `int __cdecl sub_4A3E36(int a1, void *a2, int a3, int a4, int a5, int a6, int a7, int a8, int a9) {` fixed=None writes: str_u16len((int)v24)@L148055 | send_tcp(57B757)@L148056

### general(reset_57B68E) opcode 40（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004A29A1 L146632 `void __thiscall sub_4A29A1(_DWORD *this) {` fixed=3 writes: u8(0)@L146633 | send_tcp(57B757)@L146634

## Channel: game(ctor_3)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 64 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 65 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 66 | 6 | 2 |  | CChatStage, CCoupleProposeMsgDlg, CCreditStage, CGameIdListDlg | unknown（見下方呼叫脈絡） (unknown) |
| 67 | 2 | 1 |  | CLobbyStageGuild | unknown（見下方呼叫脈絡） (unknown) |
| 68 | 3 | 1 |  | CChatStage | unknown（見下方呼叫脈絡） (unknown) |
| 69 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 70 | 6 | 2 | 0, 1, 2 | CChatStage | unknown（見下方呼叫脈絡） (unknown) |
| 71 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 72 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 73 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 74 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 75 | 5 | 4 | 0 |  | unknown（見下方呼叫脈絡） (unknown) |
| 76 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 77 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 78 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 79 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 80 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 81 | 1 | 1 |  | CNormalLobbyStrategy | unknown（見下方呼叫脈絡） (unknown) |
| 82 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 83 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 84 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 86 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 87 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 88 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 89 | 3 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 90 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 91 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 92 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 93 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 94 | 3 | 1 |  | CChattingStage, CExchangeStage, CPrepareStageGuild | unknown（見下方呼叫脈絡） (unknown) |
| 95 | 6 | 1 |  | CExchangeStage, CGameStage | unknown（見下方呼叫脈絡） (unknown) |
| 96 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 97 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 98 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 99 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 100 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 101 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 103 | 1 | 1 |  | CMyPageDialog | unknown（見下方呼叫脈絡） (unknown) |
| 104 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 105 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 106 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 109 | 5 | 2 |  | CGOBomb | Position-related candidate: u16, u8, u8, u16 pattern near tile/coordinate code. (inferred-low) |
| 113 | 17 | 12 |  | CGOBomber, CGOStageClearBomber, CGOSurvivalBomber, CGameStage | Movement/position sync candidate: u8 packed flags/direction (low nibble kept, high nibble = variant 0x0..0xF), then u16,u16 coordinates, often u32 tick/time and loop of u32. Many call sites in game-object code. (inferred-medium) |
| 114 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 115 | 4 | 2 |  | CGONpcAttackMon, CGONpcBasicMon | unknown（見下方呼叫脈絡） (unknown) |
| 116 | 1 | 1 |  | CGONpcAttackMon | unknown（見下方呼叫脈絡） (unknown) |
| 117 | 11 | 5 |  | CGONpcIceMon, CGONpcObject, CMapActionObjState, CMapActionSay | unknown（見下方呼叫脈絡） (unknown) |
| 118 | 4 | 3 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 121 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 122 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 123 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 125 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 126 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 127 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 128 | 3 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 129 | 1 | 1 | 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 130 | 1 | 1 | 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 131 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 132 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 133 | 1 | 1 |  | CGOTileStaticLucci | unknown（見下方呼叫脈絡） (unknown) |
| 135 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 136 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 137 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 138 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 139 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 140 | 1 | 1 | 0 |  | unknown（見下方呼叫脈絡） (unknown) |
| 141 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 143 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 144 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 145 | 1 | 1 | 1 |  | unknown（見下方呼叫脈絡） (unknown) |
| 146 | 7 | 4 | 1, 2, 3, 4, 5, 6 | CTimebombDetermining, CTimebombNondetermined | PTimebombClient (RTTI-proved name); u8 subcommand 1..6: 1/2/4=no payload (timeout/state notices), 3=+u8, 5=+u32, 6=+str(log msg). Callers in CTimebomb* state classes. (proved(name+subcmd)/inferred(meaning)) |
| 147 | 1 | 1 |  | CUDPPeerMan | unknown（見下方呼叫脈絡） (unknown) |
| 148 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 149 | 1 | 1 |  | CUDPPeerMan | unknown（見下方呼叫脈絡） (unknown) |
| 150 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 153 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 261 | 1 | 1 |  | CLobbyStage | unknown（見下方呼叫脈絡） (unknown) |
| 269 | 3 | 2 | 0, 1 | CShopStageNew | unknown（見下方呼叫脈絡） (unknown) |
| 271 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 273 | 6 | 3 | 0, 1, 2, 4 | CMyPageDialog, CShopStageNew | unknown（見下方呼叫脈絡） (unknown) |
| 274 | 4 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 275 | 1 | 1 |  | CShopTextDlg | unknown（見下方呼叫脈絡） (unknown) |
| 276 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 277 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 278 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 279 | 2 | 2 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 280 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 281 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 282 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 283 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 284 | 3 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 285 | 2 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 286 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 288 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 289 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 290 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 294 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 296 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 297 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 298 | 3 | 3 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 299 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 300 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 301 | 1 | 1 |  | CLobbyStage | unknown（見下方呼叫脈絡） (unknown) |
| 302 | 1 | 1 |  | CChatStage | unknown（見下方呼叫脈絡） (unknown) |
| 303 | 3 | 2 |  | CStage | unknown（見下方呼叫脈絡） (unknown) |
| 304 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 305 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 306 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 307 | 1 | 1 |  | CGachaponDlg | unknown（見下方呼叫脈絡） (unknown) |
| 308 | 2 | 1 |  | CGachaponDlg | unknown（見下方呼叫脈絡） (unknown) |
| 310 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 311 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 312 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 313 | 1 | 1 |  | CBasketDlg | unknown（見下方呼叫脈絡） (unknown) |
| 315 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 316 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 317 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 318 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 320 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 321 | 1 | 1 |  | CUserMarketStage | unknown（見下方呼叫脈絡） (unknown) |
| 322 | 1 | 1 |  | CChatStage | unknown（見下方呼叫脈絡） (unknown) |
| 323 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 324 | 1 | 1 |  | CUserMarketStage | unknown（見下方呼叫脈絡） (unknown) |
| 325 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 326 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 327 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 328 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 329 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 330 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 332 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 333 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 337 | 3 | 2 |  | CChatStage | unknown（見下方呼叫脈絡） (unknown) |
| 338 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |

### game(ctor_3) opcode 64（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16`×1
  - 0x004A48F2 L148500 `int __thiscall sub_4A48F2(_DWORD *this, int a2) {` fixed=4 writes: u16(v3)@L148502 | send_tcp(57B757)@L148503

### game(ctor_3) opcode 65（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?,str_u16len?,u8?,str_u16len?,u8?,str_u16len?,u16?,str_u16len?,u8?`×1
  - 0x005495CD L296028 `int __thiscall sub_5495CD(int this) {` fixed=None writes: u8(*(unsigned __int8 *)(this + 59876))@L296030?; str_u16len((int)v17)@L296036?; str_u16len(v8)@L296040?; u8(v9)@L296042?; str_u16len(v10)@L296044?; u8(*(unsigned __int8 *)(this + 4056))@L296045?; str_u16len(v11)@L296047?; u16(0)@L296048?; str_u16len(v12)@L296050?; u8(v13)@L296052? | send_tcp(57B757)@L296053 | strings: IsModifyInfo

### game(ctor_3) opcode 66（6 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`str_u16len?,u8?`×4；`str_u16len?,u8?,u8?`×2
  - 0x00465373 L96444 `int __thiscall CGameIdListDlg::sub_465373(_DWORD *this, void *n514, int n514_1, int n514_2, int a5) {` class=CGameIdListDlg fixed=None writes: str_u16len((int)v7)@L96446?; u8(0)@L96447? | send_tcp(57B757)@L96448
  - 0x0047E9F0 L116781 `int __thiscall CRoomDetailInfoDialog::sub_47E9F0(_DWORD *this, void *n514, int n514_1, int n105, int a5) {` class=CRoomDetailInfoDialog fixed=None writes: str_u16len((int)v7)@L116783?; u8(0)@L116784? | send_tcp(57B757)@L116785
  - 0x004BABA0 L168515 `void __stdcall CStage::sub_4BABA0(_DWORD *a1, int a2) {` class=CCreditStage fixed=None writes: str_u16len((int)a1)@L168517?; u8(a2)@L168518? | send_tcp(57B757)@L168519
  - 0x004BC193 L169643 `void CStage::sub_4BC193() {` class=CChatStage fixed=None writes: str_u16len((int)v4)@L169648?; u8(1)@L169651?; u8(v1)@L169652? | send_tcp(57B757)@L169653
  - 0x004BC236 L169696 `void __thiscall CStage::sub_4BC236(_DWORD *this, int a2, int a3, int a4) {` class=CChatStage fixed=None writes: str_u16len((int)v10)@L169701?; u8(1)@L169704?; u8(v6)@L169705? | send_tcp(57B757)@L169706
  - 0x005BDD85 L401717 `void __thiscall CCoupleProposeMsgDlg::sub_5BDD85(int this, int n2) {` class=CCoupleProposeMsgDlg fixed=None writes: str_u16len(*(_DWORD *)(this + 2848) + 8)@L401720?; u8(0)@L401721? | send_tcp(57B757)@L401722

### game(ctor_3) opcode 67（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16?,u32?`×2
  - 0x004C266D L175381 `void __thiscall sub_4C266D(int *this, unsigned int n5) {` fixed=None writes: u16(v5)@L175387?; u32(*(_DWORD *)(v4 + 68))@L175388? | send_tcp(57B757)@L175389
  - 0x004C50C4 L177878 `int __thiscall CLobbyStage::sub_4C50C4(int *this, _DWORD *a2) {` class=CLobbyStageGuild fixed=None writes: u16(v10)@L177881?; u32(*(_DWORD *)(v9 + 68))@L177882? | send_tcp(57B757)@L177883 | strings: OtherRequest / EnterValidRoomNo

### game(ctor_3) opcode 68（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×3
  - 0x004AEB10 L157509 `void __thiscall CChatStage::sub_4AEB10(int *this, int a2) {` class=CChatStage fixed=None writes: str_u16len(a2)@L157511? | send_tcp(57B757)@L157512 | strings: WaitPlease
  - 0x0053DF86 L286702 `void __thiscall sub_53DF86(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2852))@L286704? | send_tcp(57B757)@L286705
  - 0x0054ABB7 L296911 `void __thiscall sub_54ABB7(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 1540))@L296913? | send_tcp(57B757)@L296914

### game(ctor_3) opcode 69（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x004A0321 L144387 `void __thiscall sub_4A0321(_DWORD *this, int a2) {` fixed=None writes: u32(a2)@L144389? | send_tcp(57B757)@L144390

### game(ctor_3) opcode 70（6 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,str_u16len?`×5；`u8,str_u16len`×1
  - 0x004ABBDE L154851 `void __thiscall CChatStage::sub_4ABBDE(int *this, int **a2) {` class=CChatStage fixed=None writes: u8(0)@L154853; str_u16len((int)a2)@L154854 | send_throttled(5D8174,200ms)@L154855 | strings: AskExWaitPlease
  - 0x004AF840 L158335 `void __thiscall CChatStage::sub_4AF840(int *this, int *a2) {` class=CChatStage fixed=None writes: u8(2)@L158337?; str_u16len((int)v74)@L158341? | send_tcp(57B757)@L158344 | strings: AskExIgnore
  - 0x004AF840 L158380 `void __thiscall CChatStage::sub_4AF840(int *this, int *a2) {` class=CChatStage fixed=None writes: u8(2)@L158382?; str_u16len((int)v70)@L158386? | send_tcp(57B757)@L158389 | strings: AskExIgnoreAll
  - 0x004AF840 L158477 `void __thiscall CChatStage::sub_4AF840(int *this, int *a2) {` class=CChatStage fixed=None writes: u8(1)@L158479?; str_u16len((int)v85)@L158484? | send_tcp(57B757)@L158487 | strings: AskExRespondYes
  - 0x004AF840 L158520 `void __thiscall CChatStage::sub_4AF840(int *this, int *a2) {` class=CChatStage fixed=None writes: u8(2)@L158522?; str_u16len((int)v83)@L158527? | send_tcp(57B757)@L158530 | strings: AskExRespondYes / AskExRespondNo
  - 0x004AF840 L158561 `void __thiscall CChatStage::sub_4AF840(int *this, int *a2) {` class=CChatStage fixed=None writes: u8(2)@L158563?; str_u16len((int)v81)@L158568? | send_tcp(57B757)@L158571 | strings: AskExRespondNo / AskExRespondDeny

### game(ctor_3) opcode 71（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004A63C9 L150364 `void __stdcall sub_4A63C9(int a1) {` fixed=3 writes: u8(a1)@L150366 | send_tcp(57B757)@L150367

### game(ctor_3) opcode 72（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8,str_u16len`×1
  - 0x004A3E36 L148048 `int __cdecl sub_4A3E36(int a1, void *a2, int a3, int a4, int a5, int a6, int a7, int a8, int a9) {` fixed=None writes: u8(a1)@L148050; u8(a8)@L148051; str_u16len((int)v24)@L148052 | send_tcp(57B757)@L148053

### game(ctor_3) opcode 73（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,u8*?`×1；`u8,u8`×1
  - 0x004BABFF L168540 `void sub_4BABFF() {` fixed=None writes: u8(v0)@L168542?; u8(v2)@L168548*? | send_tcp(57B757)@L168553
  - 0x0054728B L294058 `void __thiscall sub_54728B(int *this, unsigned __int8 n12) {` fixed=4 writes: u8(i_1)@L294061; u8(v6)@L294065 | send_tcp(57B757)@L294067

### game(ctor_3) opcode 74（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8`×1
  - 0x005ED25A L444779 `void __stdcall sub_5ED25A(int n0xB, int a2) {` fixed=4 writes: u8(n0xB)@L444781; u8(a2)@L444782 | send_tcp(57B757)@L444783

### game(ctor_3) opcode 75（5 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：4 種（分支/變體，見下）：`str_u16len?,str_u16len?,u8?,u8?,u8?,u8?,u32?`×2；`u8?,str_u16len?,str_u16len?,u8?,u8?,u8?,u8?`×1；`u8?,str_u16len?,u8?,u8?,u8?`×1；`str_u16len?,str_u16len?,u8?,u8?,u8?,u8?,u8?,u32?`×1
  - 0x004CAC9F L182156 `void __thiscall sub_4CAC9F(int this, char *a2, void **a3, int a4) {` fixed=None writes: u8(a4)@L182158?; str_u16len((int)v13)@L182159?; str_u16len((int)a3)@L182160?; u8(i_1)@L182161?; u8(v10)@L182167?; u8(12)@L182171?; u8(*(unsigned __int8 *)(this + 12))@L182174? | no direct send; other_calls=
  - 0x004CAC9F L182178 `void __thiscall sub_4CAC9F(int this, char *a2, void **a3, int a4) {` fixed=None writes: u8(0)@L182180?; str_u16len((int)v13)@L182181?; u8(j_1)@L182183?; u8(v11)@L182189?; u8(12)@L182193? | send_tcp(57B757)@L182197
  - 0x004CB60D L182635 `void __thiscall sub_4CB60D(_DWORD **this, char *a2, void **a3, int n2) {` fixed=None writes: str_u16len((int)v11)@L182637?; str_u16len((int)a3)@L182638?; u8(n2)@L182639?; u8(i_1)@L182640?; u8(v8)@L182646?; u8(12)@L182650?; u32(i)@L182660? | send_tcp(57B757)@L182661
  - 0x004CC28E L183277 `void __thiscall sub_4CC28E(_DWORD **this, char *a2, void **a3, int a4) {` fixed=None writes: str_u16len((int)v10)@L183279?; str_u16len((int)a3)@L183280?; u8(a4)@L183281?; u8(i_1)@L183282?; u8(v7)@L183288?; u8(12)@L183292?; u8(0)@L183295?; u32(0)@L183296? | send_tcp(57B757)@L183297
  - 0x004CD379 L184089 `void __thiscall sub_4CD379(_DWORD **this, char **Data, void **a3, int a4, int n14) {` fixed=None writes: str_u16len((int)v14)@L184091?; str_u16len((int)a3)@L184092?; u8(a4)@L184093?; u8(v7)@L184094?; u8(v12[i])@L184096?; u8(n14)@L184097?; u32(v9)@L184099? | send_tcp(57B757)@L184100

### game(ctor_3) opcode 76（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u16?,u32?,u8?,str_u16len?,u8?,u8*?`×1；`u16?,u32?,u8?,u8?,u8?`×1
  - 0x004C4D93 L177598 `void __thiscall sub_4C4D93(int *this, unsigned __int16 a2, char *n0x10000000) {` fixed=None writes: u16(v12)@L177601?; u32(*(_DWORD *)(v6 + 68))@L177602?; u8(1)@L177604?; str_u16len((int)v16)@L177607?; u8(v11)@L177610?; u8(n12)@L177619*? | send_tcp(57B757)@L177624
  - 0x004C7D37 L180093 `void __thiscall sub_4C7D37(int *this, int *i) {` fixed=None writes: u16(v28)@L180096?; u32((int)::j[92])@L180097?; u8(0)@L180098?; u8(j_1)@L180099?; u8(n0x10000000_2)@L180106? | send_tcp(57B757)@L180108

### game(ctor_3) opcode 77（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x004C83BA L180198 `void __thiscall sub_4C83BA(_DWORD *this, int *a2) {` fixed=None writes: u8((int)a2)@L180200?; u8(v10[v2++])@L180204?; u8(v6)@L180207? | send_tcp(57B757)@L180208 | strings: InvalidGradeJoin

### game(ctor_3) opcode 78（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x005AA580 L383669 `void sub_5AA580() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L383671

### game(ctor_3) opcode 79（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,u8?,u8?,u8?,u8?,u8?,u32?`×1
  - 0x004C070B L173640 `void __thiscall sub_4C070B(_DWORD *this, int a2, int a3, int a4) {` fixed=None writes: str_u16len(a2)@L173642?; u8(a3)@L173643?; u8(i_1)@L173644?; u8(v8)@L173650?; u8(12)@L173654?; u8(a4)@L173657?; u32(v7)@L173669? | send_tcp(57B757)@L173670

### game(ctor_3) opcode 80（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16`×1
  - 0x004A496F L148526 `int __thiscall sub_4A496F(_DWORD *this, int a2) {` fixed=4 writes: u16(v3)@L148528 | send_tcp(57B757)@L148529

### game(ctor_3) opcode 81（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8*?,u8*?,u32?`×1
  - 0x004CCCE2 L183805 `void __thiscall CNormalLobbyStrategy::sub_4CCCE2(_DWORD **this) {` class=CNormalLobbyStrategy fixed=None writes: u8(v3)@L183807?; u8(v6)@L183815*?; u8(12)@L183819*?; u32(v5)@L183829? | send_tcp(57B757)@L183830

### game(ctor_3) opcode 82（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16?,u32?`×2
  - 0x00536E2E L280916 `void __stdcall sub_536E2E(_DWORD *a1) {` fixed=None writes: u16(v2)@L280919?; u32((int)j[1970])@L280920? | send_tcp(57B757)@L280921
  - 0x0057271B L330264 `void __stdcall sub_57271B(_DWORD *a1) {` fixed=None writes: u16(v2)@L330267?; u32((int)j[1970])@L330268? | send_tcp(57B757)@L330269

### game(ctor_3) opcode 83（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004B94A6 L167045 `void __stdcall sub_4B94A6(int *a1) {` fixed=2 writes: (no writes) | send_tcp(57B757)@L167047

### game(ctor_3) opcode 84（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`str_u16len?,str_u16len?,u8?,u8?`×1；`str_u16len?,str_u16len?`×1
  - 0x004D688D L192240 `void __stdcall sub_4D688D(void **Data, int a2, int a3, int n2) {` fixed=None writes: str_u16len((int)v7)@L192242?; str_u16len(a2)@L192243?; u8(a3)@L192244?; u8(n2)@L192245? | send_tcp(57B757)@L192246
  - 0x004D696C L192282 `void __stdcall sub_4D696C(void **lpData, int a2) {` fixed=None writes: str_u16len((int)v5)@L192284?; str_u16len(a2)@L192285? | send_tcp(57B757)@L192286

### game(ctor_3) opcode 86（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?`×1；`u8*?,u32*?`×1
  - 0x004B2350 L160691 `void __thiscall sub_4B2350(int *this) {` fixed=None writes: u8(v9)@L160693? | send_throttled(5D8174,200ms)@L160694
  - 0x004D5B2F L191460 `void __thiscall sub_4D5B2F(int *this) {` fixed=None writes: u8(v18)@L191462*?; u32(*(_DWORD *)(dword_96EB20 + 136))@L191463*? | send_throttled(5D8174,200ms)@L191464 | strings: ToolTipMsg

### game(ctor_3) opcode 87（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u16?`×1；`u16?,u32?`×1
  - 0x004B247D L160718 `void __thiscall sub_4B247D(int *this, int a2) {` fixed=None writes: u16(a2)@L160720? | send_throttled(5D8174,200ms)@L160721
  - 0x004D1E59 L188212 `void __thiscall sub_4D1E59(int *this, int a2) {` fixed=None writes: u16(a2)@L188214?; u32(v3)@L188216? | send_throttled(5D8174,200ms)@L188217

### game(ctor_3) opcode 88（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×2
  - 0x004B8475 L165865 `void __thiscall sub_4B8475(_DWORD *this, int a2, char a3) {` fixed=None writes: u8(a3 & 0xF \| (unsigned __int8)(16 * a2))@L165867? | send_throttled(5D8174,200ms)@L165868
  - 0x004D2A67 L188906 `void __thiscall sub_4D2A67(int *this, int a2, char a3) {` fixed=None writes: u8(a3 & 0xF \| (unsigned __int8)(16 * a2))@L188908? | send_throttled(5D8174,200ms)@L188909

### game(ctor_3) opcode 89（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?`×3
  - 0x004B8065 L165639 `void __thiscall sub_4B8065(_DWORD *this, int a2, int n12) {` fixed=None writes: u8(a2)@L165641?; u8(n12)@L165642? | send_throttled(5D8174,200ms)@L165643
  - 0x004D0813 L186917 `void __thiscall sub_4D0813(int *this, int a2, int n12) {` fixed=None writes: u8(a2)@L186919?; u8(n12)@L186920? | send_throttled(5D8174,200ms)@L186921
  - 0x004D2AFD L188938 `void __thiscall sub_4D2AFD(int *this, int a2, int n12) {` fixed=None writes: u8(v4)@L188940?; u8(n12)@L188941? | send_throttled(5D8174,200ms)@L188942

### game(ctor_3) opcode 90（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×2
  - 0x004B84FF L165888 `void __thiscall sub_4B84FF(_DWORD *this, int a2, char a3) {` fixed=None writes: u8(a3 & 0xF \| (unsigned __int8)(16 * a2))@L165890? | send_throttled(5D8174,200ms)@L165891
  - 0x004D2BB8 L188967 `void __thiscall sub_4D2BB8(int *this, int a2, char a3) {` fixed=None writes: u8(a3 & 0xF \| (unsigned __int8)(16 * a2))@L188969? | send_throttled(5D8174,200ms)@L188970

### game(ctor_3) opcode 91（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?,u8?`×2
  - 0x004B4A3E L162688 `int __thiscall sub_4B4A3E(int *this, int a2, char *a3, int a4) {` fixed=None writes: u32(*(_DWORD *)&j[4 * a2 + 564])@L162690?; u8(v17)@L162692? | send_throttled(5D8174,200ms)@L162693 | strings: ProcessOther
  - 0x004DAE65 L195376 `int __thiscall sub_4DAE65(int *this, int a2, char *a3, int a4) {` fixed=None writes: u32((int)j[a2 + 141])@L195378?; u8(v17)@L195380? | send_throttled(5D8174,200ms)@L195381 | strings: ProcessOtherPrepare

### game(ctor_3) opcode 92（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u8`×2
  - 0x004B3310 L161518 `void __stdcall sub_4B3310(int *i) {` fixed=7 writes: u32(v12)@L161520; u8(v6)@L161521 | send_tcp(57B757)@L161522
  - 0x004D54B1 L191117 `void __stdcall sub_4D54B1(int *i) {` fixed=7 writes: u32(v12)@L191119; u8(v6)@L191120 | send_tcp(57B757)@L191121

### game(ctor_3) opcode 93（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x004D5DB1 L191583 `void __thiscall sub_4D5DB1(int *this) {` fixed=None writes: u32(dword_96EB20[34])@L191593? | send_throttled(5D8174,200ms)@L191594 | strings: InvalidGradeToStart

### game(ctor_3) opcode 94（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×3
  - 0x004B4F83 L163352 `int __thiscall CChattingStage::sub_4B4F83(int *this, _DWORD *a2) {` class=CChattingStage fixed=None writes: str_u16len((int)v64)@L163354? | send_throttled(5D8174,200ms)@L163355
  - 0x004DB16C L195911 `int __thiscall CPrepareStage::sub_4DB16C(int *this, _DWORD *a2) {` class=CPrepareStageGuild fixed=None writes: str_u16len((int)v60)@L195913? | send_throttled(5D8174,200ms)@L195914
  - 0x0055AAF0 L310790 `int __thiscall CExchangeStage::sub_55AAF0(int *this, _DWORD *a2) {` class=CExchangeStage fixed=None writes: str_u16len((int)v44)@L310792? | send_throttled(5D8174,200ms)@L310793

### game(ctor_3) opcode 95（6 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u16?`×6
  - 0x004B1A3A L160256 `void __thiscall sub_4B1A3A(_DWORD *this, int a2, int a3, int a4, int a5) {` fixed=None writes: u8(v7)@L160258?; u8(a3)@L160259?; u8(a4)@L160260?; u16(a5)@L160261? | send_tcp(57B757)@L160262
  - 0x004D2716 L188749 `void __thiscall sub_4D2716(_DWORD *this, int a2, int a3, int a4, int a5) {` fixed=None writes: u8(v7)@L188751?; u8(a3)@L188752?; u8(a4)@L188753?; u16(a5)@L188754? | send_tcp(57B757)@L188755
  - 0x004EC003 L211793 `BOOL __thiscall CItemBoxOwner::sub_4EC003(char *this, int a2, int a3) {` class=CGameStage fixed=None writes: u8(v25)@L211795?; u8(v16)@L211797?; u8(v17)@L211799?; u16(v18)@L211801? | send_tcp(57B757)@L211802
  - 0x004EF58C L214520 `int __thiscall CItemBoxOwner::sub_4EF58C(unsigned int *this, int a2, int a3, int a4) {` class=CGameStage fixed=None writes: u8(a3)@L214522?; u8(v12)@L214524?; u8(v13)@L214526?; u16(v14)@L214528? | send_tcp(57B757)@L214529
  - 0x004F18E1 L216244 `void __thiscall sub_4F18E1(int this, unsigned int n7, int a3) {` fixed=None writes: u8(n7)@L216246?; u8(v16)@L216248?; u8(v17)@L216250?; u16(v18)@L216252? | send_tcp(57B757)@L216253
  - 0x00557C57 L308247 `int __thiscall CItemBoxOwner::sub_557C57(_DWORD *this, int a2, int a3) {` class=CExchangeStage fixed=None writes: u8(v4)@L308249?; u8(v11)@L308251?; u8(v12)@L308253?; u16(v13)@L308255? | send_tcp(57B757)@L308256

### game(ctor_3) opcode 96（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?`×1
  - 0x004D0627 L186813 `void __thiscall sub_4D0627(int *this, int a2, int a3) {` fixed=None writes: u8(a2)@L186815?; u8(a3)@L186816? | send_throttled(5D8174,200ms)@L186817

### game(ctor_3) opcode 97（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×1
  - 0x004AD598 L156552 `void __thiscall sub_4AD598(int *this, _DWORD *n6_3) {` fixed=None writes: str_u16len((int)n6)@L156554? | send_throttled(5D8174,200ms)@L156555 | strings:    / ,  /  -> 

### game(ctor_3) opcode 98（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004B8E1D L166370 `void __stdcall sub_4B8E1D(int a1) {` fixed=3 writes: u8(a1)@L166372 | send_tcp(57B757)@L166373

### game(ctor_3) opcode 99（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u16?,u32?,u32?,u32?`×1
  - 0x004B24F6 L160774 `void __thiscall sub_4B24F6(_DWORD *this, int a2) {` fixed=None writes: u8(v15)@L160776?; u16((int)(i_2 - (_DWORD)i_1) / 12)@L160777?; u32(*i)@L160780?; u32(i[1])@L160781?; u32(i[2])@L160782? | send_tcp(57B757)@L160784

### game(ctor_3) opcode 100（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x00558142 L308489 `void __thiscall sub_558142(_DWORD *this, int n3) {` fixed=3 writes: u8(n3)@L308491 | send_tcp(57B757)@L308497

### game(ctor_3) opcode 101（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len`×1
  - 0x0055B5B0 L311062 `void __stdcall sub_55B5B0(char *a1) {` fixed=None writes: str_u16len((int)v2)@L311066 | send_tcp(57B757)@L311069

### game(ctor_3) opcode 103（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?`×1
  - 0x0054467A L291908 `void __thiscall CMyPageDialog::sub_54467A(unsigned int *this) {` class=CMyPageDialog fixed=None writes: u8(*((unsigned __int8 *)this + 59876))@L291910?; u8(v2)@L291912? | send_tcp(57B757)@L291913

### game(ctor_3) opcode 104（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16,u32,u8`×1
  - 0x004BE3C5 L171456 `void __thiscall sub_4BE3C5(int this, int a2) {` fixed=9 writes: u16(*(unsigned __int16 *)(this + 520))@L171458; u32(*(_DWORD *)(this + 524))@L171459; u8(a2)@L171460 | send_tcp(57B757)@L171461

### game(ctor_3) opcode 105（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,u16?,u8?,str_u16len?`×1
  - 0x00476AD6 L110886 `void __thiscall sub_476AD6(int this) {` fixed=None writes: str_u16len(this + 6284)@L110888?; u16(n1021)@L110889?; u8(n7)@L110890?; str_u16len(v16)@L110892? | send_tcp(57B757)@L110893 | strings: /kickoff

### game(ctor_3) opcode 106（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x0049DC34 L141647 `void sub_49DC34() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L141649

### game(ctor_3) opcode 109（5 sites）
- 語意：Position-related candidate: u16, u8, u8, u16 pattern near tile/coordinate code.；信心：inferred-low。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u16?,u8?,u8?,u16?`×4；`u16*?,u8*?,u8*?,u16*?`×1
  - 0x00443339 L65615 `int __thiscall CGOBomb::sub_443339(int this) {` class=CGOBomb fixed=None writes: u16(v14)@L65618?; u8(v15)@L65620?; u8(v16)@L65622?; u16(0)@L65623? | send_tcp(57B757)@L65624
  - 0x0044846F L70008 `int __thiscall sub_44846F(char *this) {` fixed=None writes: u16(v10)@L70012*?; u8(v12)@L70015*?; u8(v14)@L70018*?; u16(v8)@L70019*? | send_tcp(57B757)@L70020
  - 0x0044B172 L72065 `int __thiscall sub_44B172(void *this) {` fixed=None writes: u16(v14)@L72068?; u8(v6)@L72069?; u8(v4)@L72070?; u16(v13)@L72071? | send_tcp(57B757)@L72072
  - 0x004EE238 L213465 `void __thiscall sub_4EE238(_DWORD *this, int a2, int a3, int n0xC, int n0xE, int n3) {` fixed=None writes: u16(v10)@L213468?; u8(n0xC)@L213469?; u8(n0xE)@L213470?; u16(300)@L213471? | send_tcp(57B757)@L213472
  - 0x004F0C84 L215796 `int *__thiscall sub_4F0C84(_DWORD *this, int *p_n0xE_1) {` fixed=None writes: u16(v16)@L215799?; u8(v17)@L215801?; u8(v18)@L215803?; u16(0)@L215804? | send_tcp(57B757)@L215805

### game(ctor_3) opcode 113（17 sites）
- 語意：Movement/position sync candidate: u8 packed flags/direction (low nibble kept, high nibble = variant 0x0..0xF), then u16,u16 coordinates, often u32 tick/time and loop of u32. Many call sites in game-object code.；信心：inferred-medium。
- 欄位 pattern 一致性：12 種（分支/變體，見下）：`u8?,u16?,u16?`×3；`u8?,u16?,u16?,u8?,u8?`×2；`u8?,u16?,u16?,u32?,u32?`×2；`u8,u16,u16,u8,u8,u8,u32?`×2；`u8?,u16?,u16?,u8?,u8?,u8?`×1；`u8?,u16?,u16?,u8?,u8?,u8?,u32?`×1；`u8*?,u16*?,u16*?,u8*?,u32*?`×1；`u8?,u16?,u16?,u8?,u8?,u8?,u32?,u8?,str_u16len?,u8?`×1；`u8,u16,u16,u32,u32`×1；`u8,u16,u16,u8,u8?`×1；`u8,u16,u16,u8,u8`×1；`u8?,u16?,u16?,u8?`×1
  - 0x00449AAA L71010 `BOOL __thiscall sub_449AAA(void *this, int a2) {` fixed=None writes: u8(n7 & 0xFFFFFF0F \| 0xE0)@L71012?; u16(v5)@L71014?; u16(v6)@L71016?; u8(v7)@L71018?; u8(1)@L71019? | send_tcp(57B757)@L71020
  - 0x00449DEF L71163 `void __thiscall sub_449DEF(void *this, int a2) {` fixed=None writes: u8(v3 & 0xFFFFFF0F \| 0x70)@L71166?; u16(v4)@L71168?; u16(v5)@L71170? | send_tcp(57B757)@L71171
  - 0x0044B432 L72172 `int __thiscall sub_44B432(_DWORD *this, int a2, int n3_2) {` fixed=None writes: u8(v12 & 0xFFFFFF0F \| 0x90)@L72175?; u16(v13)@L72177?; u16(v14)@L72179?; u8(n0xC)@L72180?; u8(n0xE)@L72181?; u8(n3_3)@L72184? | send_tcp(57B757)@L72185
  - 0x0044E498 L74605 `void __thiscall CGOBomber::sub_44E498(int this, int a2, int a3) {` class=CGOBomber fixed=None writes: u8(v14 & 0xFFFFFF0F)@L74608?; u16(v15)@L74610?; u16(v16)@L74612?; u8(v29)@L74613?; u8(a2)@L74614?; u8(i)@L74615?; u32(v17)@L74619? | send_tcp(57B757)@L74621 | strings: Item/Niddle
  - 0x0044E8A1 L74772 `void __thiscall sub_44E8A1(_DWORD *this, int a2) {` fixed=None writes: u8(v13 & 0xFFFFFF0F \| 0xC0)@L74775*?; u16(v14)@L74777*?; u16(v15)@L74779*?; u8(n7)@L74780*?; u32(v17)@L74783*? | send_tcp(57B757)@L74784
  - 0x0044EB32 L74889 `void __thiscall sub_44EB32(void *this, int a2, int a3) {` fixed=None writes: u8(v10 \| 0xF0)@L74891?; u16(v11)@L74893?; u16(v12)@L74895?; u8(n7)@L74896?; u8(a2)@L74897?; u8(v9)@L74898?; u32(v14)@L74903?; u8(v20)@L74912?; str_u16len((int)v22)@L74915?; u8(255)@L74921? | send_tcp(57B757)@L74924
  - 0x004EDB76 L213234 `int __thiscall sub_4EDB76(void *this, int *n7) {` fixed=None writes: u8(v43 & 0xFFFFFF0F \| 0xB0)@L213236?; u16(v20)@L213238?; u16(v21)@L213240? | send_tcp(57B757)@L213242
  - 0x004EDB76 L213250 `int __thiscall sub_4EDB76(void *this, int *n7) {` fixed=None writes: u8(v43 & 0xFFFFFF0F \| 0x10)@L213252?; u16(v22)@L213254?; u16(v23)@L213256?; u32(v42)@L213257?; u32(v24)@L213259? | no direct send; other_calls=
  - 0x004EDB76 L213263 `int __thiscall sub_4EDB76(void *this, int *n7) {` fixed=15 writes: u8(v43 & 0xFFFFFF0F \| 0x20)@L213265; u16(v25)@L213267; u16(v26)@L213269; u32(v42)@L213270; u32(v27)@L213272 | send_tcp(57B757)@L213273
  - 0x004EDF1F L213340 `void __thiscall CGameStage::sub_4EDF1F(_DWORD *this, int *a2) {` class=CGameStage fixed=None writes: u8(v16 & 0xFFFFFF0F \| 0x60)@L213342?; u16(v12)@L213344?; u16(v13)@L213346? | send_tcp(57B757)@L213347
  - 0x004EE839 L213748 `void __thiscall sub_4EE839(_DWORD *this, unsigned int n7, int a3) {` fixed=None writes: u8(n7 & 0xF \| 0x40)@L213750; u16(v4)@L213752; u16(v5)@L213754; u8(255)@L213755; u8(0)@L213763? | send_tcp(57B757)@L213765
  - 0x004F3C7B L218006 `void __thiscall sub_4F3C7B(void *this, int thisa) {` fixed=9 writes: u8(n7 & 0xFFFFFF0F \| 0x30)@L218008; u16(v5)@L218010; u16(v6)@L218012; u8(255)@L218013; u8(1)@L218014 | send_tcp(57B757)@L218015
  - 0x004F3D22 L218254 `void __thiscall sub_4F3D22(_DWORD *this, int n7) {` fixed=None writes: u8(n7_2 & 0xFFFFFF0F \| 0x20)@L218256?; u16(v18)@L218258?; u16(v19)@L218260?; u32(n7)@L218261?; u32(v20)@L218263? | send_tcp(57B757)@L218264
  - 0x004F3D22 L218288 `void __thiscall sub_4F3D22(_DWORD *this, int n7) {` fixed=None writes: u8(n7_2 & 0xF \| 0x40)@L218290?; u16(v36)@L218292?; u16(v37)@L218294?; u8(n7_6)@L218295? | send_tcp(57B757)@L218297
  - 0x004F3D22 L218307 `void __thiscall sub_4F3D22(_DWORD *this, int n7) {` fixed=None writes: u8(n7_2 & 0xFFFFFF0F \| 0x30)@L218309?; u16(v38)@L218311?; u16(v39)@L218313?; u8(n7_5)@L218314?; u8(0)@L218315? | send_tcp(57B757)@L218316
  - 0x00508BE0 L236565 `int __thiscall CGOSurvivalBomber::sub_508BE0(int this, int a2, int a3) {` class=CGOSurvivalBomber fixed=None writes: u8(v13 & 0xFFFFFF0F)@L236568; u16(v14)@L236570; u16(v15)@L236572; u8(i_1)@L236573; u8(a2)@L236574; u8(i_5)@L236575; u32(v16)@L236579? | send_tcp(57B757)@L236581
  - 0x0051D02B L256611 `int __thiscall CGOStageClearBomber::sub_51D02B(int this, int a2, int a3) {` class=CGOStageClearBomber fixed=None writes: u8(v13 & 0xFFFFFF0F)@L256614; u16(v14)@L256616; u16(v15)@L256618; u8(i_1)@L256619; u8(a2)@L256620; u8(i_5)@L256621; u32(v16)@L256625? | send_tcp(57B757)@L256627

### game(ctor_3) opcode 114（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16?,u16?,u16?,u8*?,u8*?`×1
  - 0x0050EA21 L242522 `void __thiscall sub_50EA21(unsigned __int16 *this, int n43) {` fixed=None writes: u16(*(this + 186))@L242526?; u16(*(this + 188))@L242527?; u16(((char *)v7 - v6) >> 3)@L242531?; u8(*v3)@L242539*?; u8(v4)@L242540*? | send_tcp(57B757)@L242545

### game(ctor_3) opcode 115（4 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u16?,u16?`×2；`u16,u16`×2
  - 0x005193BA L252773 `void __thiscall CGONpcAttackMon::sub_5193BA(_DWORD *this, int a2) {` class=CGONpcAttackMon fixed=None writes: u16(v3)@L252776?; u16(a2)@L252777? | send_tcp(57B757)@L252778
  - 0x0051A5D8 L253906 `void __thiscall CGONpcBasicMon::sub_51A5D8(_DWORD *this, int a2) {` class=CGONpcBasicMon fixed=None writes: u16(v3)@L253909?; u16(a2)@L253910? | send_tcp(57B757)@L253911
  - 0x0051B4A0 L254799 `void __thiscall sub_51B4A0(void *this, int n32) {` fixed=6 writes: u16(v3)@L254802; u16(n32)@L254803 | send_tcp(57B757)@L254804
  - 0x0051C412 L255797 `void __thiscall sub_51C412(int *this, int n32) {` fixed=6 writes: u16(v3)@L255800; u16(n32)@L255801 | send_tcp(57B757)@L255802

### game(ctor_3) opcode 116（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u16`×1
  - 0x00518C4F L252165 `void __thiscall CGONpcAttackMon::sub_518C4F(void *this, int a2) {` class=CGONpcAttackMon fixed=5 writes: u8(v3)@L252168; u16(a2)@L252169 | send_tcp(57B757)@L252170

### game(ctor_3) opcode 117（11 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：5 種（分支/變體，見下）：`u16,u16`×4；`u16?,u16?,u16?,u16?`×3；`u16?,u16?,str_u16len?`×2；`u16,u16,u32,u16,u16?,u16?`×1；`u16?,u16?,u8?`×1
  - 0x0045B999 L86670 `void __thiscall CScriptObject::sub_45B999(_DWORD *this, int *a2) {` class=CGONpcObject fixed=None writes: u16(v5)@L86673?; u16(0)@L86674?; str_u16len((int)v7)@L86675? | send_tcp(57B757)@L86676
  - 0x0051B933 L255102 `void __cdecl sub_51B933(int a1) {` fixed=6 writes: u16(a1)@L255104; u16(v1)@L255106 | send_tcp(57B757)@L255107
  - 0x0051BBDA L255251 `void __thiscall CGONpcIceMon::sub_51BBDA(int *this, int a2) {` class=CGONpcIceMon fixed=6 writes: u16(v3)@L255254; u16(v4)@L255256 | send_tcp(57B757)@L255257
  - 0x0051C5C4 L255903 `void __thiscall sub_51C5C4(int *this) {` fixed=6 writes: u16(v2)@L255906; u16(v3)@L255908 | send_tcp(57B757)@L255909
  - 0x0051C657 L255933 `void __thiscall sub_51C657(int *this) {` fixed=6 writes: u16(v2)@L255936; u16(v3)@L255938 | send_tcp(57B757)@L255939
  - 0x0051D5C5 L256945 `void __thiscall sub_51D5C5(int this, _DWORD *a2) {` fixed=None writes: u16(v15)@L256948; u16(2)@L256949; u32(dword_970B50)@L256950; u16(*(unsigned __int16 *)(this + 12))@L256951; u16(*(unsigned __int16 *)(this + 56))@L256954?; u16(*(unsigned __int16 *)(this + 72))@L256955? | send_tcp(57B757)@L256957
  - 0x0051F5CD L258782 `int __thiscall CMapActionObjState::sub_51F5CD(int this, int a2) {` class=CMapActionObjState fixed=None writes: u16(v4)@L258785?; u16(1)@L258786?; u8(*(unsigned __int8 *)(this + 16))@L258787? | send_tcp(57B757)@L258788
  - 0x0051F5CD L258810 `int __thiscall CMapActionObjState::sub_51F5CD(int this, int a2) {` class=CMapActionObjState fixed=None writes: u16(v7)@L258813?; u16(9)@L258814?; u16(*(unsigned __int16 *)(this + 32))@L258815?; u16(*(unsigned __int16 *)(this + 36))@L258816? | send_tcp(57B757)@L258817
  - 0x0051F5CD L258825 `int __thiscall CMapActionObjState::sub_51F5CD(int this, int a2) {` class=CMapActionObjState fixed=None writes: u16(v8)@L258828?; u16(8)@L258829?; u16(*(unsigned __int16 *)(this + 40))@L258830?; u16(*(unsigned __int16 *)(this + 44))@L258831? | send_tcp(57B757)@L258832
  - 0x0051F5CD L258840 `int __thiscall CMapActionObjState::sub_51F5CD(int this, int a2) {` class=CMapActionObjState fixed=None writes: u16(v9)@L258843?; u16(10)@L258844?; u16(*(unsigned __int16 *)(this + 48))@L258845?; u16(*(unsigned __int16 *)(this + 52))@L258846? | send_tcp(57B757)@L258847
  - 0x0051FFA0 L259398 `int __thiscall CMapActionSay::sub_51FFA0(int *this, int a2) {` class=CMapActionSay fixed=None writes: u16(v6)@L259401?; u16(0)@L259402?; str_u16len(*(this + 3) + v5)@L259403? | send_tcp(57B757)@L259404

### game(ctor_3) opcode 118（4 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：3 種（分支/變體，見下）：`u8?,u8?,u8?,u8?,u8?`×2；`u8?,u8?,u8?,u8?,u8?,u8?`×1；`u8?,u8?,u8?,u8?,u8?,u8?,u16?,u8?,u8?`×1
  - 0x004EA34D L210037 `void __thiscall sub_4EA34D(int *this, int a2, int a3, int a4, int a5, int n2) {` fixed=None writes: u8(a2)@L210039?; u8(1)@L210040?; u8(a3)@L210041?; u8(n2)@L210042?; u8(a5)@L210043?; u8(a4)@L210044? | send_tcp(57B757)@L210045
  - 0x004EA3CD L210059 `void __thiscall sub_4EA3CD(int *this, int a2, int a3, int a4, int a5) {` fixed=None writes: u8(a2)@L210061?; u8(4)@L210062?; u8(a5)@L210063?; u8(a4)@L210064?; u8(a3)@L210065? | send_tcp(57B757)@L210066
  - 0x004EA457 L210080 `void __thiscall sub_4EA457(int *this, int a2, int a3, int a4, int a5) {` fixed=None writes: u8(a2)@L210082?; u8(2)@L210083?; u8(a5)@L210084?; u8(a4)@L210085?; u8(a3)@L210086? | send_tcp(57B757)@L210087
  - 0x004EA4E1 L210102 `void __thiscall sub_4EA4E1(int *this, int a2, int n0xE, int n0xC, int n32, int a6, int a7, int n3, int n2000) ` fixed=None writes: u8(a2)@L210104?; u8(3)@L210105?; u8(n32_1 \| 0x20)@L210109?; u8(a6)@L210110?; u8(a7)@L210111?; u8(n3)@L210112?; u16(n2000)@L210113?; u8(n0xC)@L210114?; u8(n0xE)@L210115? | send_tcp(57B757)@L210116

### game(ctor_3) opcode 121（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x0044B89A L72350 `int __thiscall sub_44B89A(_DWORD *this, char *n4, int a3, int a4, int a5) {` fixed=None writes: u8(a5)@L72352?; u8(n0xC_1)@L72353?; u8(n0xE_1)@L72354? | send_tcp(57B757)@L72355

### game(ctor_3) opcode 122（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?`×1
  - 0x0044E413 L74481 `int __thiscall sub_44E413(void *this, char *a2) {` fixed=None writes: u8(v3)@L74484?; str_u16len((int)v6)@L74487? | send_tcp(57B757)@L74490

### game(ctor_3) opcode 123（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x0044B65D L72230 `int __thiscall sub_44B65D(void *this) {` fixed=None writes: u8(n0xC[0])@L72232?; u8(p_n0xE)@L72233?; u8(n3)@L72235? | send_tcp(57B757)@L72236

### game(ctor_3) opcode 125（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?`×1
  - 0x004EE3C0 L213514 `void __thiscall sub_4EE3C0(_DWORD *this, int a2, int a3, int a4) {` fixed=None writes: u8(a2)@L213516?; u8(a3)@L213517?; u8(n0xB)@L213518?; u8(a4)@L213519? | send_tcp(57B757)@L213520

### game(ctor_3) opcode 126（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×1
  - 0x004F3D22 L218240 `void __thiscall sub_4F3D22(_DWORD *this, int n7) {` fixed=None writes: u8(n7_6)@L218242? | send_tcp(57B757)@L218243

### game(ctor_3) opcode 127（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004EA2F2 L210010 `void __stdcall sub_4EA2F2(int a1) {` fixed=3 writes: u8(a1)@L210012 | send_tcp(57B757)@L210013

### game(ctor_3) opcode 128（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×3
  - 0x0044F803 L75484 `int __thiscall sub_44F803(int *this, int n3, int p_p_n0xE, int *a4, _BYTE *a5) {` fixed=None writes: u8(v25)@L75487?; u8(*((unsigned __int8 *)this + 50680))@L75488?; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75489? | send_tcp(57B757)@L75490
  - 0x0044FED9 L75808 `int __thiscall sub_44FED9(int *this, int n3, int p_n0xE) {` fixed=None writes: u8(v30)@L75811?; u8(*((unsigned __int8 *)this + 50680))@L75812?; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75813? | send_tcp(57B757)@L75814
  - 0x0044FED9 L75821 `int __thiscall sub_44FED9(int *this, int n3, int p_n0xE) {` fixed=None writes: u8(v26)@L75824?; u8(*((unsigned __int8 *)this + 50680))@L75825?; u8((unsigned __int8)(*((_BYTE *)this + 50684) + 1))@L75826? | send_tcp(57B757)@L75827

### game(ctor_3) opcode 129（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004F588D L219443 `void __thiscall sub_4F588D(int this, __int16 j, int a3) {` fixed=3 writes: u8(1)@L219445 | send_tcp(57B757)@L219446

### game(ctor_3) opcode 130（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004F574C L219390 `void __thiscall sub_4F574C(_DWORD *this, __int16 j, int a3, void *a4, _DWORD *n8) {` fixed=3 writes: u8(1)@L219392 | send_tcp(57B757)@L219393

### game(ctor_3) opcode 131（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?`×2
  - 0x004F1525 L216045 `void __thiscall sub_4F1525(int *this) {` fixed=None writes: u8(i_1)@L216047?; u8((unsigned __int8)v8[0][4 * i])@L216050?; u8(*(unsigned __int8 *)(v9[0] + 8 * i + 4))@L216051?; u8(*(unsigned __int8 *)(v9[0] + 8 * i))@L216052? | send_tcp(57B757)@L216054
  - 0x004F17A1 L216159 `void __thiscall sub_4F17A1(int *this, int i) {` fixed=None writes: u8(j_1)@L216161?; u8((unsigned __int8)v9[0][4 * j])@L216164?; u8(*(unsigned __int8 *)(v10[0] + 8 * j + 4))@L216165?; u8(*(unsigned __int8 *)(v10[0] + 8 * j))@L216166? | send_tcp(57B757)@L216168

### game(ctor_3) opcode 132（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u16?,u16?,u8?,u16?,u8?,u8?`×1
  - 0x004F165D L216096 `void __thiscall sub_4F165D(int *this, int a2, int i, int a4, int a5, int a6, signed int n0xE, int n2, int a9) ` fixed=None writes: u8(j_1)@L216098?; u16(a5)@L216099?; u16(a4)@L216100?; u8(a2)@L216101?; u16(a9)@L216102?; u8(*(unsigned __int8 *)(v14[0] + 8 * j + 4))@L216105?; u8(*(unsigned __int8 *)(v14[0] + 8 * j))@L216106? | send_tcp(57B757)@L216108

### game(ctor_3) opcode 133（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?,u32?,u8?,u8?`×1
  - 0x0050CC40 L240608 `int __thiscall CGOTileStaticLucci::sub_50CC40(int *this) {` class=CGOTileStaticLucci fixed=None writes: u8(v14)@L240610?; u32(v7)@L240612?; u32(v8)@L240614?; u8(*(unsigned __int8 *)(v13[0] + 8 * i + 4))@L240617?; u8(*(unsigned __int8 *)(v13[0] + 8 * i))@L240618? | send_tcp(57B757)@L240620

### game(ctor_3) opcode 135（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u32,u32,u32,u32`×1
  - 0x004EA8FA L210447 `void sub_4EA8FA() {` fixed=22 writes: u32((unsigned __int64)(*((double *)j + 1012) * 10000.0))@L210449; u32((unsigned __int64)(*((double *)j + 1013) * 10000.0))@L210450; u32((unsigned __int64)(*((double *)j + 1014) * 10000.0))@L210451; u32((unsigned __int64)(*((double *)j + 1015) * 10000.0))@L210452; u32((unsigned __int64)(*((double *)j + 1016) * 10000.0))@L210453 | send_tcp(57B757)@L210454

### game(ctor_3) opcode 136（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16,bytes_raw`×1
  - 0x00578D03 L335319 `void __stdcall sub_578D03(int a1, int a2) {` fixed=None writes: u16(a1)@L335321; bytes_raw(a2, 20)@L335322 | send_tcp(57B757)@L335323

### game(ctor_3) opcode 137（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u16?,u32?`×1
  - 0x00579EE3 L336958 `void __thiscall sub_579EE3(_DWORD *this, int a2, int a3) {` fixed=None writes: u16(a2)@L336960?; u32(a3)@L336961? | send_tcp(57B757)@L336962 | strings: Destroyed object called destroy again, objId = %d, nParam = %d\n

### game(ctor_3) opcode 138（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8,u8,u8`×1
  - 0x004E9C99 L209433 `void __thiscall sub_4E9C99(_DWORD *this, int n8) {` fixed=6 writes: u8(n8)@L209436; u8(v3)@L209437; u8((unsigned __int8)(*v2)[v4 + 4])@L209440; u8((unsigned __int8)(*v2)[v4 + 8])@L209441 | send_tcp(57B757)@L209444

### game(ctor_3) opcode 139（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8*?,u8*?,u8?,u8?,u8?,u8?`×1
  - 0x004FAF56 L224793 `void __thiscall sub_4FAF56(_DWORD *this, int a2, int a3, int a4, int a5, int a6) {` fixed=None writes: u8(a6)@L224795?; u8(v20)@L224797?; u8((unsigned __int8)v24[8 * v7 + 4])@L224802*?; u8((unsigned __int8)v24[8 * v7++])@L224803*?; u8((v27[0] - (int)j_1) >> 4)@L224810?; u8((unsigned __int8)j[8])@L224813?; u8((unsigned __int8)*j)@L224814?; u8((unsigned __int8)j[4])@L224815? | send_tcp(57B757)@L224817

### game(ctor_3) opcode 140（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×1
  - 0x004FB764 L225131 `int __thiscall sub_4FB764(_DWORD *this) {` fixed=None writes: u8(0)@L225133? | send_tcp(57B757)@L225134

### game(ctor_3) opcode 141（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8,u8`×1
  - 0x0058585E L348526 `void __stdcall sub_58585E(int a1, int a2, int a3) {` fixed=5 writes: u8(a1)@L348528; u8(a2)@L348529; u8(a3)@L348530 | send_tcp(57B757)@L348531

### game(ctor_3) opcode 143（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len,u8,u8`×1
  - 0x00587967 L350529 `void __stdcall sub_587967(int n0xF9, int a2) {` fixed=None writes: str_u16len((int)v3)@L350531; u8(n0xF9)@L350532; u8(a2)@L350533 | send_tcp(57B757)@L350534

### game(ctor_3) opcode 144（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×2
  - 0x00506A9B L235111 `int __thiscall sub_506A9B(_DWORD *this, unsigned int n7) {` fixed=None writes: u8(n7)@L235113? | send_tcp(57B757)@L235114
  - 0x0050E5BE L242291 `int __thiscall sub_50E5BE(_DWORD *this, unsigned int n7) {` fixed=None writes: u8(n7)@L242293? | send_tcp(57B757)@L242294

### game(ctor_3) opcode 145（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x004EA141 L209896 `void __stdcall sub_4EA141(int n8) {` fixed=3 writes: u8(1)@L209898 | send_tcp(57B757)@L209899

### game(ctor_3) opcode 146（7 sites）
- 語意：PTimebombClient (RTTI-proved name); u8 subcommand 1..6: 1/2/4=no payload (timeout/state notices), 3=+u8, 5=+u32, 6=+str(log msg). Callers in CTimebomb* state classes.；信心：proved(name+subcmd)/inferred(meaning)。
- 欄位 pattern 一致性：4 種（分支/變體，見下）：`u8?`×4；`u8,u8`×1；`u8,str_u16len`×1；`u8?,u32?`×1
  - 0x0050977F L237135 `void __stdcall sub_50977F(int a1) {` fixed=4 writes: u8(3)@L237137; u8(a1)@L237138 | send_tcp(57B757)@L237139
  - 0x00509822 L237176 `void __stdcall sub_509822(int a1) {` fixed=None writes: u8(6)@L237178; str_u16len(a1)@L237179 | send_tcp(57B757)@L237180
  - 0x0050AA67 L238325 `void __thiscall sub_50AA67(int this) {` fixed=None writes: u8(4)@L238327? | send_tcp(57B757)@L238328
  - 0x0050B6D7 L239076 `int __thiscall sub_50B6D7(unsigned int *this) {` fixed=None writes: u8(5)@L239078?; u32(*(this + 5))@L239079? | send_tcp(57B757)@L239080
  - 0x0050B7D0 L239150 `void __thiscall sub_50B7D0(unsigned int *this, unsigned int n7) {` fixed=None writes: u8(4)@L239152? | send_tcp(57B757)@L239153 | strings: Timebomb's gone away. Require new timebomb.
  - 0x0050BA30 L239306 `void __thiscall CTimebombDetermining::sub_50BA30(_DWORD *this) {` class=CTimebombDetermining fixed=None writes: u8(2)@L239308? | send_tcp(57B757)@L239309
  - 0x0050BBF1 L239414 `void __thiscall CTimebombNondetermined::sub_50BBF1(_DWORD *this) {` class=CTimebombNondetermined fixed=None writes: u8(1)@L239416? | send_tcp(57B757)@L239417

### game(ctor_3) opcode 147（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?,u8?`×1
  - 0x0057BEF6 L339027 `void __thiscall CUDPPeerMan::sub_57BEF6(int this, int a2, unsigned int n0xB) {` class=CUDPPeerMan fixed=None writes: u8(n0xB)@L339029?; u32(Time - *(_DWORD *)(this + 1904))@L339031?; u8(*(unsigned __int8 *)(this + 1896))@L339032? | send_tcp(57B757)@L339033

### game(ctor_3) opcode 148（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u32,u8`×1
  - 0x004EAB99 L210557 `void __stdcall sub_4EAB99(int a1, int a2) {` fixed=8 writes: u8(a1)@L210559; u32(v2)@L210564; u8(a2)@L210565 | send_tcp(57B757)@L210566

### game(ctor_3) opcode 149（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×1
  - 0x0057BEF6 L339037 `void __thiscall CUDPPeerMan::sub_57BEF6(int this, int a2, unsigned int n0xB) {` class=CUDPPeerMan fixed=None writes: u8(n0xB)@L339039? | send_tcp(57B757)@L339040

### game(ctor_3) opcode 150（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004D18B3 L187801 `void sub_4D18B3() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L187803

### game(ctor_3) opcode 153（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x0050E705 L242374 `void __stdcall sub_50E705(int n43) {` fixed=None writes: u8(v8)@L242376?; u8(v4)@L242377?; u8(v9)@L242379? | send_tcp(57B757)@L242380

### game(ctor_3) opcode 261（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004C99DC L181775 `int __thiscall CLobbyStage::sub_4C99DC(int this) {` class=CLobbyStage fixed=2 writes: (no writes) | send_tcp(57B757)@L181777 | strings: BannedWhileShop

### game(ctor_3) opcode 269（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8`×2；`u8?`×1
  - 0x00536555 L280326 `int __thiscall CShopStageNew::sub_536555(_DWORD *this, int *a2) {` class=CShopStageNew fixed=3 writes: u8(1)@L280328 | send_helper(5AA68F->vtable+96/queue)@L280329
  - 0x0053885C L282367 `void __thiscall sub_53885C(int this, int *a2) {` fixed=None writes: u8(1)@L282369? | send_helper(5AA68F->vtable+96/queue)@L282370
  - 0x00589DB9 L353391 `int sub_589DB9() {` fixed=3 writes: u8(0)@L353393 | send_helper(5AA68F->vtable+96/queue)@L353394

### game(ctor_3) opcode 271（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?,str_u16len?,u32?`×1
  - 0x0058013E L342800 `void __thiscall sub_58013E(int this, int a2) {` fixed=None writes: u32(v22)@L342803?; str_u16len((int)v35)@L342805?; u32(a2)@L342806? | send_helper(5AA68F->vtable+96/queue)@L342808

### game(ctor_3) opcode 273（6 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：3 種（分支/變體，見下）：`u8?,u8?`×4；`u8?,u8?,u8?,u8?`×1；`u8,u8,u8,u8`×1
  - 0x00468FCA L99377 `void __thiscall sub_468FCA(void *this) {` fixed=None writes: u8(0)@L99379?; u8(v1)@L99380? | send_tcp(57B757)@L99382
  - 0x0053614A L280161 `void __fastcall sub_53614A(int a1, int a2) {` fixed=None writes: u8(0)@L280163?; u8(*(unsigned __int8 *)(a1 + 112664))@L280164? | send_tcp(57B757)@L280166
  - 0x00536271 L280189 `void __fastcall sub_536271(int a1, int a2) {` fixed=None writes: u8(0)@L280191?; u8(*(unsigned __int8 *)(a1 + 112664))@L280192? | send_tcp(57B757)@L280194
  - 0x005363A0 L280216 `void __thiscall CShopStageNew::sub_5363A0(int this) {` class=CShopStageNew fixed=None writes: u8(1)@L280218?; u8(*(unsigned __int8 *)(this + 112664))@L280219?; u8(v2)@L280222?; u8(1)@L280223? | send_tcp(57B757)@L280224
  - 0x0053C550 L285380 `void __thiscall CShopStageNew::sub_53C550(int this, int *a2) {` class=CShopStageNew fixed=None writes: u8(2)@L285382?; u8(*(unsigned __int8 *)(this + 112664))@L285383? | send_tcp(57B757)@L285385
  - 0x0054467A L291917 `void __thiscall CMyPageDialog::sub_54467A(unsigned int *this) {` class=CMyPageDialog fixed=6 writes: u8(4)@L291919; u8(*((unsigned __int8 *)this + 59876))@L291920; u8(v3)@L291923; u8(0)@L291924 | send_tcp(57B757)@L291925

### game(ctor_3) opcode 274（4 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,u8?,u32?,str_u16len?`×3；`u8*?,u8*?,u32*?,str_u16len*?`×1
  - 0x00541682 L289436 `void __thiscall sub_541682(char *this) {` fixed=None writes: u8((unsigned __int8)*(this + 3248))@L289438?; u8((unsigned __int8)*(this + 3244))@L289439?; u32(*((_DWORD *)this + 814))@L289440?; str_u16len((int)v14)@L289446? | send_tcp(57B757)@L289449 | strings: CurseWarnMsg
  - 0x00594F84 L363387 `void __thiscall sub_594F84(int *this, int n2) {` fixed=None writes: u8(n2)@L363389*?; u8(n8)@L363390*?; u32(0)@L363391*?; str_u16len((int)(v4 + 6))@L363392*? | send_tcp(57B757)@L363393
  - 0x005BA899 L399076 `void __thiscall sub_5BA899(void **this, int n2) {` fixed=None writes: u8(n2)@L399078?; u8(7)@L399079?; u32(0)@L399080?; str_u16len((int)v11)@L399083? | send_tcp(57B757)@L399086
  - 0x005BBB54 L400030 `void __thiscall sub_5BBB54(void **this, int n0xB) {` fixed=None writes: u8(n0xB)@L400032?; u8(7)@L400033?; u32(0)@L400034?; str_u16len((int)v13)@L400037? | send_tcp(57B757)@L400040

### game(ctor_3) opcode 275（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8,u32?,str_u16len?`×1
  - 0x0048ED44 L129823 `void __thiscall CShopTextDlg::sub_48ED44(int this) {` class=CShopTextDlg fixed=None writes: u8(v2)@L129825; u8((int)v18)@L129842; u32(v9)@L129857?; str_u16len(v10)@L129859? | send_tcp(57B757)@L129866

### game(ctor_3) opcode 276（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x00594353 L362613 `void __thiscall sub_594353(_DWORD *this, int a2) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L362615 | strings: fxstock.ini

### game(ctor_3) opcode 277（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x00589D78 L353375 `int sub_589D78() {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L353377

### game(ctor_3) opcode 278（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x0059449A L362675 `void __thiscall sub_59449A(_DWORD *this, int a2) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L362677 | strings: stringtable.ini

### game(ctor_3) opcode 279（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u32?,str_u16len?,str_u16len?,str_u16len?,str_u16len?,u8?`×1；`u32?,str_u16len?,str_u16len?,str_u16len?,u8?`×1
  - 0x0052C5A2 L272432 `void __thiscall sub_52C5A2(int *this, int *n0x10000000, int *a3) {` fixed=None writes: u32(v22)@L272435?; str_u16len((int)v23)@L272440?; str_u16len((int)v24)@L272445?; str_u16len((int)v25)@L272452?; str_u16len((int)v46)@L272467?; u8(0)@L272473? | send_helper(5AA68F->vtable+96/queue)@L272474
  - 0x0058EBFE L358524 `int __thiscall sub_58EBFE(void **this, int *a2, int a3, unsigned int n0xB, int n0x10000000, int a6) {` fixed=None writes: u32(v20)@L358526?; str_u16len((int)v220)@L358532?; str_u16len((int)v220)@L358540?; str_u16len((int)v220)@L358550?; u8(1)@L358554? | send_helper(5AA68F->vtable+96/queue)@L358555

### game(ctor_3) opcode 280（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?`×2
  - 0x00492CD9 L132863 `void __thiscall sub_492CD9(_DWORD *this) {` fixed=None writes: str_u16len(v7)@L132867?; str_u16len((int)v10)@L132872? | send_helper(5AA68F->vtable+96/queue)@L132875 | strings: NoEmptyItemSlotForCoupon
  - 0x00492E5C L133015 `void __thiscall sub_492E5C(int *this) {` fixed=None writes: str_u16len(v12)@L133020?; str_u16len((int)n43_6)@L133027? | send_helper(5AA68F->vtable+96/queue)@L133028 | strings: CantPresentSelf

### game(ctor_3) opcode 281（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x005943FB L362644 `void __thiscall sub_5943FB(_DWORD *this, int a2) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L362646 | strings: packagemap.ini

### game(ctor_3) opcode 282（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004DD5D3 L197334 `void sub_4DD5D3() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L197336

### game(ctor_3) opcode 283（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?,u32?`×1
  - 0x0058BFE0 L355783 `void __stdcall sub_58BFE0(int a1, int a2, int a3) {` fixed=None writes: u32(v13)@L355786?; u32(a2)@L355787? | send_helper(5AA68F->vtable+96/queue)@L355788 | strings: CantSellOverLucci

### game(ctor_3) opcode 284（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?,str_u16len?`×3
  - 0x004BCB70 L170285 `int __fastcall sub_4BCB70(int a1, int a2, int n0xB, int this) {` fixed=None writes: u8(n0xB)@L170291?; str_u16len((int)v64)@L170297?; str_u16len((int)v64)@L170305? | send_tcp(57B757)@L170308 | strings: http://www.boom.com.vn / open / iexplore.exe
  - 0x004BCB70 L170408 `int __fastcall sub_4BCB70(int a1, int a2, int n0xB, int this) {` fixed=None writes: u8(n0xB)@L170410?; str_u16len((int)v61)@L170416?; str_u16len((int)v61)@L170424? | send_tcp(57B757)@L170427
  - 0x004BCB70 L170453 `int __fastcall sub_4BCB70(int a1, int a2, int n0xB, int this) {` fixed=None writes: u8(n0xB)@L170457?; str_u16len((int)v64)@L170463?; str_u16len((int)v64)@L170471? | send_tcp(57B757)@L170474

### game(ctor_3) opcode 285（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×2
  - 0x00536DB3 L280894 `void __thiscall sub_536DB3(int *this) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L280896
  - 0x005B76C2 L396313 `void __thiscall sub_5B76C2(int this) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L396315 | strings: Shop/S_BtStopAni

### game(ctor_3) opcode 286（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x005B621F L395295 `void __stdcall sub_5B621F(int *a1) {` fixed=None writes: u32(v19)@L395297? | send_helper(5AA68F->vtable+96/queue)@L395298

### game(ctor_3) opcode 288（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u32,u32*?,u32*?,u32*?`×1
  - 0x0053809C L281986 `void __thiscall sub_53809C(int *this) {` fixed=None writes: u32(*(this + 28166))@L281991; u32((v11 - v10) >> 2)@L281992; u32(v4)@L282001*?; u32(v5)@L282003*?; u32(v6)@L282005*? | send_helper(5AA68F->vtable+96/queue)@L282013 | strings: /sc

### game(ctor_3) opcode 289（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len`×1
  - 0x00549904 L296327 `void __thiscall sub_549904(int this, int a2) {` fixed=None writes: str_u16len((int)v28)@L296333 | send_tcp(57B757)@L296336 | strings: %d

### game(ctor_3) opcode 290（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×1
  - 0x0053DEEA L286676 `void __thiscall sub_53DEEA(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2852))@L286678? | send_tcp(57B757)@L286679

### game(ctor_3) opcode 294（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004C135B L174361 `void sub_4C135B() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L174363

### game(ctor_3) opcode 296（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004A49D8 L148542 `void sub_4A49D8() {` fixed=2 writes: (no writes) | send_tcp(57B757)@L148544

### game(ctor_3) opcode 297（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?,str_u16len?`×1
  - 0x004810F3 L119020 `void __thiscall sub_4810F3(int this) {` fixed=None writes: str_u16len(this + 9360)@L119022?; str_u16len((int)v24)@L119023?; str_u16len((int)v25)@L119024? | send_tcp(57B757)@L119025 | strings: CurseWarnMsg / MsgLengthTooLong

### game(ctor_3) opcode 298（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：3 種（分支/變體，見下）：`str_u16len,u8`×1；`str_u16len?,u8?`×1；`str_u16len*?,u8*?`×1
  - 0x0047F58F L117320 `void __thiscall sub_47F58F(void *this) {` fixed=None writes: str_u16len((int)this + 9360)@L117322; u8(0)@L117323 | send_tcp(57B757)@L117324
  - 0x005E415C L437238 `void sub_5E415C() {` fixed=None writes: str_u16len((int)v5)@L437243?; u8(1)@L437246? | send_tcp(57B757)@L437247
  - 0x005E415C L437256 `void sub_5E415C() {` fixed=None writes: str_u16len((int)v5)@L437261*?; u8(1)@L437264*? | send_tcp(57B757)@L437265

### game(ctor_3) opcode 299（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len,u32`×1
  - 0x0047FDCB L117825 `void __thiscall sub_47FDCB(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2340))@L117827; u32(*(_DWORD *)(80 * v5 + *(this + 2337)))@L117828 | send_tcp(57B757)@L117829

### game(ctor_3) opcode 300（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len`×1
  - 0x0047F5F7 L117335 `void __thiscall sub_47F5F7(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2340))@L117337 | send_tcp(57B757)@L117338

### game(ctor_3) opcode 301（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004C99DC L181903 `int __thiscall CLobbyStage::sub_4C99DC(int this) {` class=CLobbyStage fixed=2 writes: (no writes) | send_tcp(57B757)@L181905 | strings: LoadingChannelInfo

### game(ctor_3) opcode 302（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004BC236 L169689 `void __thiscall CStage::sub_4BC236(_DWORD *this, int a2, int a3, int a4) {` class=CChatStage fixed=2 writes: (no writes) | send_tcp(57B757)@L169691

### game(ctor_3) opcode 303（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?`×2；`(no writes)`×1
  - 0x004BB107 L168854 `int __thiscall CStage::sub_4BB107(_DWORD *this) {` class=CStage fixed=None writes: u8(i)@L168856? | send_tcp(57B757)@L168857 | strings: GlobalUI/Glob_EventToolTip
  - 0x005382EA L282270 `void __thiscall sub_5382EA(int this, int *a2) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L282272 | strings: Item/NiddlePlus
  - 0x0055195E L302416 `void __thiscall sub_55195E(int *this, int a2, char *n0x1324, char *thisa) {` fixed=None writes: u8(a2)@L302418? | send_tcp(57B757)@L302420; send_helper(5AA68F->vtable+96/queue)@L302422 | strings: MyInfo/MP_Back_EventDeco / MyInfo/EventSelImg_Loading / MyInfo/Event_Back

### game(ctor_3) opcode 304（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,str_u16len,str_u16len`×1
  - 0x005BA82D L398991 `void __thiscall sub_5BA82D(void **this, int a2, void **a3, int a4) {` fixed=None writes: u8(a2)@L398993; str_u16len((int)a3)@L398994; str_u16len(a4)@L398995 | send_tcp(57B757)@L398996

### game(ctor_3) opcode 305（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8`×1
  - 0x005B9FD6 L398596 `void __thiscall sub_5B9FD6(char *this, int a2, int a3) {` fixed=4 writes: u8(a2)@L398598; u8(a3)@L398599 | send_tcp(57B757)@L398600

### game(ctor_3) opcode 306（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x005BA899 L399026 `void __thiscall sub_5BA899(void **this, int n2) {` fixed=3 writes: u8(n2)@L399028 | send_tcp(57B757)@L399029 | strings: LeaveCouple

### game(ctor_3) opcode 307（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32`×1
  - 0x005C3330 L406810 `void __thiscall CGachaponDlg::sub_5C3330(int this, int a2) {` class=CGachaponDlg fixed=6 writes: u32(v10)@L406813 | send_helper(5AA68F->vtable+96/queue)@L406814 | strings: ItemBagLimitOver / RollingGachaponCard%d

### game(ctor_3) opcode 308（2 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×2
  - 0x005BF559 L403333 `void __thiscall sub_5BF559(unsigned int *this) {` fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L403335
  - 0x005C2A43 L406201 `void __thiscall CGachaponDlg::sub_5C2A43(_DWORD *this) {` class=CGachaponDlg fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L406203

### game(ctor_3) opcode 310（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8*?`×1
  - 0x0058EBFE L359785 `int __thiscall sub_58EBFE(void **this, int *a2, int a3, unsigned int n0xB, int n0x10000000, int a6) {` fixed=None writes: u8(n0xB)@L359787*? | send_tcp(57B757)@L359788 | strings: GiveDelivered

### game(ctor_3) opcode 311（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004A4A0F L148557 `int __thiscall sub_4A4A0F(_DWORD *this) {` fixed=2 writes: (no writes) | send_tcp(57B757)@L148559

### game(ctor_3) opcode 312（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?,u32?,u32?,u32?`×1
  - 0x005C1CBD L405457 `void __thiscall sub_5C1CBD(int this, int a2) {` fixed=None writes: u8(*(unsigned __int8 *)(this + 172))@L405459?; u32(*(_DWORD *)(v14 + 8))@L405461?; u32(*(_DWORD *)(v15 + 4))@L405463?; u32(*v16)@L405465?; u32(5 - v17)@L405467? | send_helper(5AA68F->vtable+96/queue)@L405468 | strings: BasketDlgBreakingEgg

### game(ctor_3) opcode 313（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x005C0C05 L404755 `void __thiscall CBasketDlg::sub_5C0C05(int this) {` class=CBasketDlg fixed=2 writes: (no writes) | send_helper(5AA68F->vtable+96/queue)@L404757 | strings: Shop/S_DlgBasketThrowAway / ThrowAway Button / Etc/BtClose

### game(ctor_3) opcode 315（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,u8`×1
  - 0x005BF4F8 L403313 `void __thiscall sub_5BF4F8(int this) {` fixed=7 writes: u32(*v2)@L403316; u8(*(unsigned __int8 *)(this + 172))@L403317 | send_helper(5AA68F->vtable+96/queue)@L403318

### game(ctor_3) opcode 316（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×1
  - 0x00529AFB L269452 `int __thiscall sub_529AFB(int this, char n2, int a3) {` fixed=None writes: u8(*(unsigned __int8 *)(this + 28))@L269454? | send_tcp(57B757)@L269455

### game(ctor_3) opcode 317（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x00529A40 L269361 `void __stdcall sub_529A40(int a1) {` fixed=3 writes: u8(a1)@L269363 | send_tcp(57B757)@L269364

### game(ctor_3) opcode 318（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x00529D8E L269649 `int __thiscall sub_529D8E(unsigned __int8 *this) {` fixed=2 writes: (no writes) | send_tcp(57B757)@L269651

### game(ctor_3) opcode 320（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32,str_u16len,u32`×1
  - 0x004BB408 L168976 `void __stdcall sub_4BB408(int *a1) {` fixed=None writes: u32(v1)@L168978; str_u16len((int)v4)@L168979; u32(v2)@L168980 | send_tcp(57B757)@L168981

### game(ctor_3) opcode 321（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?`×1
  - 0x005723F6 L330119 `void __thiscall CUserMarketStage::sub_5723F6(int this) {` class=CUserMarketStage fixed=None writes: u8(v2)@L330122?; u8(*(unsigned __int8 *)(this + 112664))@L330123? | send_tcp(57B757)@L330124

### game(ctor_3) opcode 322（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?,str_u16len?`×1
  - 0x004B0A63 L159434 `void __thiscall CChatStage::sub_4B0A63(int *this, int *i) {` class=CChatStage fixed=None writes: str_u16len((int)v45)@L159439?; str_u16len((int)v56)@L159442? | send_tcp(57B757)@L159443 | strings: On

### game(ctor_3) opcode 323（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8,u8`×1
  - 0x004BAC7B L168594 `int __stdcall sub_4BAC7B(char *a1) {` fixed=4 writes: u8((int)v4)@L168596; u8(dword_929C70[2])@L168597 | send_tcp(57B757)@L168598 | strings: ��ȯ�߿��� ������ �̵��� �� �����ϴ�.

### game(ctor_3) opcode 324（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?`×1
  - 0x005722B3 L330062 `int __thiscall CUserMarketStage::sub_5722B3(_DWORD *this, int a2) {` class=CUserMarketStage fixed=None writes: u8(*((unsigned __int8 *)this + 112664))@L330064? | send_tcp(57B757)@L330065

### game(ctor_3) opcode 325（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u16?,u8?`×1
  - 0x00570B4D L328992 `void __thiscall sub_570B4D(int this, int n3_1) {` fixed=None writes: u8(n3)@L329034?; u8(n3_2)@L329035?; u16(*(unsigned __int16 *)(this + 22840))@L329036?; u8(*(unsigned __int8 *)(this + 22844))@L329037? | send_tcp(57B757)@L329038

### game(ctor_3) opcode 326（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?,u32?`×1
  - 0x005753E3 L332544 `void __thiscall sub_5753E3(int *this) {` fixed=None writes: u32(v9)@L332547?; u32(v4)@L332548? | send_tcp(57B757)@L332549 | strings: UserMarketTicket

### game(ctor_3) opcode 327（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x0056EE29 L327446 `void __thiscall sub_56EE29(_DWORD *this, int a2) {` fixed=None writes: u32((int)v14[0])@L327448? | send_tcp(57B757)@L327449 | strings: UMConfirmStopSelling

### game(ctor_3) opcode 328（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len,u16,u8`×1
  - 0x0056EF5B L327473 `void __thiscall sub_56EF5B(int this, void **a2) {` fixed=None writes: str_u16len((int)v3)@L327475; u16(*(unsigned __int16 *)(this + 22840))@L327476; u8(*(unsigned __int8 *)(this + 22844))@L327477 | send_tcp(57B757)@L327478

### game(ctor_3) opcode 329（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u32?`×1
  - 0x00573F64 L331586 `void __thiscall sub_573F64(int *this) {` fixed=None writes: u8(*((unsigned __int8 *)this + 112664))@L331588?; u32(v6)@L331589? | send_tcp(57B757)@L331590

### game(ctor_3) opcode 330（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x00577C7E L334497 `int __thiscall sub_577C7E(int *this) {` fixed=None writes: u32(*(this + 547))@L334499? | send_tcp(57B757)@L334500 | strings: UMErrNotEnoughLucci

### game(ctor_3) opcode 332（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32`×1
  - 0x004B8F3F L166426 `void sub_4B8F3F() {` fixed=6 writes: u32(v0)@L166429 | send_tcp(57B757)@L166430

### game(ctor_3) opcode 333（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u32`×1
  - 0x004BAE58 L168661 `void __stdcall sub_4BAE58(int a1) {` fixed=6 writes: u32(v1)@L168664 | send_tcp(57B757)@L168665

### game(ctor_3) opcode 337（3 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`str_u16len?,str_u16len?`×2；`str_u16len,str_u16len`×1
  - 0x00476AD6 L110896 `void __thiscall sub_476AD6(int this) {` fixed=None writes: str_u16len((int)v20)@L110900?; str_u16len(this + 6284)@L110903? | send_tcp(57B757)@L110904 | strings: /kickoff / InsertReason
  - 0x004AEE8E L157795 `void __thiscall CChatStage::sub_4AEE8E(int *this, _DWORD *a2) {` class=CChatStage fixed=None writes: str_u16len((int)v11)@L157803?; str_u16len((int)n2)@L157804? | send_tcp(57B757)@L157805
  - 0x0053809C L282014 `void __thiscall sub_53809C(int *this) {` fixed=None writes: str_u16len((int)v9)@L282018; str_u16len((int)v9)@L282023 | send_tcp(57B757)@L282026 | strings: /sc / UpdateFxItem

### game(ctor_3) opcode 338（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x004B94A6 L167050 `void __stdcall sub_4B94A6(int *a1) {` fixed=2 writes: (no writes) | send_tcp(57B757)@L167052

## Channel: game(reset_57B69C)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 68 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 107 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 108 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 110 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 111 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 112 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 119 | 5 | 4 |  |  | Script-object member packet (this+108): first u16 subcommand 0..4 with variant payloads (u16/u32/u16 x/40/u16 y/40 combos); position/state report candidate. (inferred-low) |
| 120 | 1 | 1 | 0 |  | unknown（見下方呼叫脈絡） (unknown) |
| 134 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 142 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 270 | 1 | 1 |  |  | Shop related: payload partly via helper sub_58B130 (u32,u32 @L354773) plus conditional u32 / helper sub_58C84B str @L356150. (inferred-medium) |
| 292 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 293 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 295 | 1 | 1 |  |  | unknown（見下方呼叫脈絡） (unknown) |
| 309 | 1 | 1 |  |  | Shop/Nexon-pass related: payload written indirectly by helper sub_58B871 (vtable+48 str, +40 u32, +40 u32 @L355197), not visible at construction site. (inferred-medium) |
| 314 | 1 | 1 |  | CBasketDlg | unknown（見下方呼叫脈絡） (unknown) |

### game(reset_57B69C) opcode 68（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×1
  - 0x0053DEEA L286680 `void __thiscall sub_53DEEA(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2852))@L286681? | send_tcp(57B757)@L286682

### game(reset_57B69C) opcode 107（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8*?,u32*?,u8*?,u8*?,u8*?,u8*?,u8*?,u8*?,u8*?,u16*?,u8*?`×1
  - 0x004E8AEF L208385 `int __userpurge sub_4E8AEF@<eax>(int this@<ecx>, int j@<edi>, int n0xBa) {` fixed=None writes: u8(n0xBa, j)@L208386*?[vtable+32]; u32(*((_DWORD *)v6 - 1))@L208387*?[vtable+40]; u8(*v6)@L208388*?[vtable+32]; u8(v6[4])@L208389*?[vtable+32]; u8(v6[24])@L208390*?[vtable+32]; u8()@L208406*?[vtable+32]; u8(v6[28])@L208407*?[vtable+32]; u8(v6[32])@L208408*?[vtable+32]; u8(v6[36])@L208409*?[vtable+32]; u16(*((unsigned __int16 *)v6 + 20))@L208410*?[vtable+36]; u8()@L208415*?[vtable+32] | vtable+100 send@L208417

### game(reset_57B69C) opcode 108（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u16?,u8?,u8?,u8?,u8?,u16?`×1
  - 0x004E8DC1 L208542 `int __thiscall sub_4E8DC1(int *this, int n0xBa) {` fixed=None writes: u8(n0xBa & 0xF \| (unsigned __int8)(16 * *((_BYTE *)v3 + 4)))@L208543?[vtable+32]; u16(*((unsigned __int16 *)v3 + 4))@L208544?[vtable+36]; u8(*((unsigned __int8 *)v3 + 12))@L208545?[vtable+32]; u8(*((unsigned __int8 *)v3 + 16))@L208546?[vtable+32]; u8(*((unsigned __int8 *)v3 + 20))@L208547?[vtable+32]; u8(*((unsigned __int8 *)v3 + 24))@L208548?[vtable+32]; u16(*((unsigned __int16 *)v3 + 14))@L208549?[vtable+36] | vtable+100 send@L208550

### game(reset_57B69C) opcode 110（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?,u8?,u8?`×1
  - 0x004E8D41 L208517 `int __thiscall sub_4E8D41(int *this, int n0xBa) {` fixed=None writes: u8(*((unsigned __int8 *)v3 + 4))@L208518?[vtable+32]; u8(*((unsigned __int8 *)v3 + 8))@L208519?[vtable+32]; u8(*((unsigned __int8 *)v3 + 12))@L208520?[vtable+32]; u8(*((unsigned __int8 *)v3 + 16))@L208521?[vtable+32]; u8(*((unsigned __int8 *)v3 + 20))@L208522?[vtable+32]; u8(n0xBa)@L208523?[vtable+32] | vtable+100 send@L208524

### game(reset_57B69C) opcode 111（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x004E8BEA L208442 `int __thiscall sub_4E8BEA(int *this, int n0xBa) {` fixed=None writes: u8(n0xBa)@L208443?[vtable+32]; u8(*((unsigned __int8 *)v4 - 8))@L208444?[vtable+32]; u8(*((unsigned __int8 *)v4 - 4))@L208445?[vtable+32] | vtable+100 send@L208446

### game(reset_57B69C) opcode 112（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?`×1
  - 0x004E8C5B L208467 `int __thiscall sub_4E8C5B(int *this, int n0xBa) {` fixed=None writes: u8(n0xBa)@L208468?[vtable+32]; u8(*((unsigned __int8 *)v4 - 8))@L208469?[vtable+32]; u8(*((unsigned __int8 *)v4 - 4))@L208470?[vtable+32] | vtable+100 send@L208471

### game(reset_57B69C) opcode 119（5 sites）
- 語意：Script-object member packet (this+108): first u16 subcommand 0..4 with variant payloads (u16/u32/u16 x/40/u16 y/40 combos); position/state report candidate.；信心：inferred-low。
- 欄位 pattern 一致性：4 種（分支/變體，見下）：`u16,u32,u16,u16`×2；`u16,u16,u32,u16,u16`×1；`u16,u16`×1；`u16,u16,u32,u32,u16,u16`×1
  - 0x00522107 L261485 `int __thiscall sub_522107(int *this) {` fixed=14 writes: u16(3)@L261486[vtable+36]; u16(n2)@L261487[vtable+36]; u32(v5)@L261490[vtable+40]; u16(v6 / 40)@L261492[vtable+36]; u16(v7 / 40)@L261494[vtable+36] | vtable+96 send@L261495
  - 0x00522252 L261573 `int __thiscall sub_522252(int *this) {` fixed=12 writes: u16(4)@L261574[vtable+36]; u32(v4)@L261577[vtable+40]; u16(v5 / 40)@L261579[vtable+36]; u16(v6 / 40)@L261581[vtable+36] | vtable+96 send@L261582
  - 0x005222B5 L261594 `int __thiscall sub_5222B5(int *this, int n0x28, int a3) {` fixed=12 writes: u16(1)@L261595[vtable+36]; u32(v6)@L261598[vtable+40]; u16(n0x28)@L261599[vtable+36]; u16(a3)@L261600[vtable+36] | vtable+96 send@L261601
  - 0x0052230E L261612 `int __thiscall sub_52230E(int *this) {` fixed=6 writes: u16(2)@L261613[vtable+36]; u16(v4)@L261616[vtable+36] | vtable+96 send@L261617
  - 0x005223AF L261662 `int __thiscall sub_5223AF(int *this, int a2) {` fixed=18 writes: u16(0)@L261663[vtable+36]; u16(1)@L261664[vtable+36]; u32(v5)@L261667[vtable+40]; u32(a2)@L261668[vtable+40]; u16(v6 / 40)@L261670[vtable+36]; u16(v7 / 40)@L261672[vtable+36] | vtable+96 send@L261673

### game(reset_57B69C) opcode 120（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u16?,u16?,u8?,u16?`×1
  - 0x004E8CCC L208491 `DWORD __thiscall sub_4E8CCC(int *this, int n0xBa) {` fixed=None writes: u8(0)@L208492?[vtable+32]; u16(*((unsigned __int16 *)v3 + 2))@L208493?[vtable+36]; u16(*((unsigned __int16 *)v3 + 4))@L208494?[vtable+36]; u8(*((unsigned __int8 *)v3 + 12))@L208495?[vtable+32]; u16(*((unsigned __int16 *)v3 + 8))@L208496?[vtable+36] | vtable+100 send@L208497

### game(reset_57B69C) opcode 134（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?,u8?,u8?,u16?`×1
  - 0x004E8E54 L208568 `int __thiscall sub_4E8E54(int *this, int n0xBa) {` fixed=None writes: u8(n0xBa & 0xF \| (unsigned __int8)(16 * *((_BYTE *)v3 + 4)))@L208569?[vtable+32]; u8(*((unsigned __int8 *)v3 + 8))@L208570?[vtable+32]; u8(*((unsigned __int8 *)v3 + 12))@L208571?[vtable+32]; u8(*((unsigned __int8 *)v3 + 16))@L208572?[vtable+32]; u8(*((unsigned __int8 *)v3 + 20))@L208573?[vtable+32]; u8(*((unsigned __int8 *)v3 + 24))@L208574?[vtable+32]; u16(*((unsigned __int16 *)v3 + 14))@L208575?[vtable+36] | vtable+100 send@L208576

### game(reset_57B69C) opcode 142（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?`×1
  - 0x004E8A8A L208354 `int __thiscall sub_4E8A8A(int *this, int n0xBa) {` fixed=None writes: u8(n0xBa)@L208355?[vtable+32]; u8(*((unsigned __int8 *)v3 + 4))@L208356?[vtable+32]; u8(*((unsigned __int8 *)v3 + 8))@L208357?[vtable+32]; u8(*((unsigned __int8 *)v3 + 12))@L208358?[vtable+32] | vtable+100 send@L208359

### game(reset_57B69C) opcode 270（1 sites）
- 語意：Shop related: payload partly via helper sub_58B130 (u32,u32 @L354773) plus conditional u32 / helper sub_58C84B str @L356150.；信心：inferred-medium。
- 欄位 pattern 一致性：1 種（一致）：`u32?`×1
  - 0x0058EAEF L358041 `int __thiscall sub_58EAEF(int *this, void *n0x10000000, _DWORD *a3, int n0x10000000a, int a5) {` fixed=None writes: u32(*(this + 52))@L358047? | send_helper(5AA68F->vtable+96/queue)@L358054

### game(reset_57B69C) opcode 292（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,str_u16len?`×1
  - 0x005495CD L296056 `int __thiscall sub_5495CD(int this) {` fixed=None writes: u8(*(unsigned __int8 *)(this + 59876))@L296057?; str_u16len(v14)@L296059? | send_tcp(57B757)@L296060

### game(reset_57B69C) opcode 293（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`str_u16len?`×1
  - 0x0053DEEA L286685 `void __thiscall sub_53DEEA(_DWORD *this) {` fixed=None writes: str_u16len((int)(this + 2852))@L286686? | send_tcp(57B757)@L286687

### game(reset_57B69C) opcode 295（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x005365B3 L280344 `void __thiscall sub_5365B3(unsigned __int8 *this) {` fixed=3 writes: u8(*(this + 112664))@L280345 | send_helper(5AA68F->vtable+96/queue)@L280346

### game(reset_57B69C) opcode 309（1 sites）
- 語意：Shop/Nexon-pass related: payload written indirectly by helper sub_58B871 (vtable+48 str, +40 u32, +40 u32 @L355197), not visible at construction site.；信心：inferred-medium。
- 欄位 pattern 一致性：1 種（一致）：`(no writes)`×1
  - 0x0058EAEF L358030 `int __thiscall sub_58EAEF(int *this, void *n0x10000000, _DWORD *a3, int n0x10000000a, int a5) {` fixed=2 writes: (no writes) | no direct send; other_calls=L358031:sub_58B871((int)v11, (int)n0x10000000, a3, n0x10000000a);

### game(reset_57B69C) opcode 314（1 sites）
- 語意：unknown；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8`×1
  - 0x005C0C05 L404758 `void __thiscall CBasketDlg::sub_5C0C05(int this) {` class=CBasketDlg fixed=3 writes: u8(*(unsigned __int8 *)(this + 172))@L404759 | send_helper(5AA68F->vtable+96/queue)@L404760 | strings: Shop/S_DlgBasketThrowAway / ThrowAway Button / Etc/BtClose

## Channel: udp

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 2 | 1 | 1 |  |  | UDP packet, degree 0 (plain BE). See site fields. (unknown) |
| 4 | 2 | 2 |  |  | UDP packet, degree 0 (plain BE). See site fields. (unknown) |

### udp opcode 2（1 sites）
- 語意：UDP packet, degree 0 (plain BE). See site fields.；信心：unknown。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u16?,u16?`×1
  - 0x004E8FDD L208693 `void __thiscall sub_4E8FDD(char *this, int n8) {` fixed=None writes: u8(this_6[16008])@L208695?; u8((unsigned __int8)(16 * n8) \| v2[4] & 0xF)@L208696?; u8((unsigned __int8)v2[8])@L208697?; u16(*((unsigned __int16 *)v2 + 6))@L208698?; u16(*((unsigned __int16 *)v2 + 8))@L208699? | send_udp(57B792)@L208700

### udp opcode 4（2 sites）
- 語意：UDP packet, degree 0 (plain BE). See site fields.；信心：unknown。
- 欄位 pattern 一致性：2 種（分支/變體，見下）：`u8?,u16?`×1；`u8*?,u16*?`×1
  - 0x0057928D L336087 `void __stdcall sub_57928D(int a1) {` fixed=None writes: u8(this_6[16008])@L336089?; u16(*(_DWORD *)(a1 + 104))@L336090? | send_udp(57B792)@L336092
  - 0x00579AA2 L336725 `bool __thiscall sub_579AA2(_DWORD *this) {` fixed=None writes: u8(this_6[16008])@L336727*?; u16(v3[26])@L336728*? | send_udp(57B792)@L336730

## Channel: udp(reset_57B72D)

| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |
|---|---|---|---|---|---|
| 0 | 1 | 1 |  |  | UDP movement/state candidate: u8 xor-obfuscated id/flags, bytes_raw[4] packed pos, u8 seq (shared tail). (inferred-low) |
| 1 | 1 | 1 |  |  | UDP movement/state candidate: u8,u8,u8,u8,u16,u16,u8,u8 + u8 seq (shared tail). (inferred-low) |
| 3 | 1 | 1 |  |  | UDP movement/state candidate: u8, bytes_raw[4], bytes_raw[16], u8,u8 + u8 seq (shared tail). (inferred-low) |

### udp(reset_57B72D) opcode 0（1 sites）
- 語意：UDP movement/state candidate: u8 xor-obfuscated id/flags, bytes_raw[4] packed pos, u8 seq (shared tail).；信心：inferred-low。
- 欄位 pattern 一致性：1 種（一致）：`u8?,bytes_raw?,u8?`×1
  - 0x004E9554 L209086 `void __thiscall sub_4E9554(void *this, unsigned int n0xB) {` fixed=None writes: u8(n0xB)@L209087?; bytes_raw((int)v10, 4)@L209088?; u8(v6)@L209092? | send_udp(57B792)@L209093

### udp(reset_57B72D) opcode 1（1 sites）
- 語意：UDP movement/state candidate: u8,u8,u8,u8,u16,u16,u8,u8 + u8 seq (shared tail).；信心：inferred-low。
- 欄位 pattern 一致性：1 種（一致）：`u8?,u8?,u8?,u8?,u16?,u16?,u8?,u8?`×1
  - 0x004E9554 L209062 `void __thiscall sub_4E9554(void *this, unsigned int n0xB) {` fixed=None writes: u8(this_6[16008])@L209063?; u8(n0xB)@L209064?; u8(v8)@L209069?; u8(*(unsigned __int8 *)(v3 + 4))@L209070?; u16(*(unsigned __int16 *)(v3 + 8))@L209071?; u16(*(unsigned __int16 *)(v3 + 12))@L209072?; u8(*(unsigned __int8 *)(v3 + 28))@L209073?; u8(*(unsigned __int8 *)(v3 + 32))@L209074? | no direct send; other_calls=

### udp(reset_57B72D) opcode 3（1 sites）
- 語意：UDP movement/state candidate: u8, bytes_raw[4], bytes_raw[16], u8,u8 + u8 seq (shared tail).；信心：inferred-low。
- 欄位 pattern 一致性：1 種（一致）：`u8?,bytes_raw?,bytes_raw?,u8?,u8?`×1
  - 0x004E9554 L209051 `void __thiscall sub_4E9554(void *this, unsigned int n0xB) {` fixed=None writes: u8(n0xB)@L209052?; bytes_raw((int)v10, 4)@L209053?; bytes_raw(v3 + 48, 16)@L209054?; u8(*(unsigned __int8 *)(v3 + 64))@L209055?; u8(*(unsigned __int8 *)(v3 + 68))@L209056? | no direct send; other_calls=

## Default ctor sites（無 opcode）

- 0x0045BFD7 L87147 `CSendPacket::possible_ctor_or_dtor(this + 108)` `_DWORD *__thiscall CScriptObject::possible_ctor_or_dtor_0(_DWORD *this) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x004A29A1 L146630 `CSendPacket::possible_ctor_or_dtor(v1)` `void __thiscall sub_4A29A1(_DWORD *this) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x004E9554 L209039 `CSendPacketUDP::possible_ctor_or_dtor(v9)` `void __thiscall sub_4E9554(void *this, unsigned int n0xB) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x004E9ABC L209368 `CSendPacket::possible_ctor_or_dtor(a1 + 13006)` `_DWORD *__fastcall CGameMsgCache::possible_ctor_or_dtor_0(_DWORD *a1) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x00517EC7 L251483 `CSendPacket::possible_ctor_or_dtor(this + 9)` `_BYTE **__thiscall sub_517EC7(_BYTE **this) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x005365B3 L280342 `CSendPacket::possible_ctor_or_dtor(v2)` `void __thiscall sub_5365B3(unsigned __int8 *this) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。
- 0x0058EAEF L358026 `CSendPacket::possible_ctor_or_dtor(v11)` `int __thiscall sub_58EAEF(int *this, void *n0x10000000, _DWORD *a3, int n0x10000000a, int a5) {` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。

## 方法限制與未解

- 寫入歸屬以同函式變數名+簡單別名 union-find 追蹤；變數重用、goto 共享尾段（如 UDP opcode 0/1/3 共用 seq u8@L209093、113 多分支）可能使尾段寫入只歸到最後一個 site，需人工核對。
- 條件/迴圈旗標為大括號區塊 heuristic，單行 if/else 與 goto 路徑不完全精確。
- 經 helper 函式間接寫入（packet 以參數傳入）確實存在：opcode 309/270 經 sub_58B871/sub_58B130/sub_58C84B 以 vtable+40/+48 寫入（見該 opcode 語意欄），萃取器只記錄 other_calls，未自動展開 helper 內部寫入；其餘 site 未發現 orphan direct writer（除 base ctor 內部寫 opcode L595196/L595214）。
- 無直接 send 歸屬的 site 僅 6 個：分支合併/共享尾段（game 75 L182156、UDP reset 3/1、game 113 L213250）、helper 封裝（309 L358030）、vtable+64 queue（general 27 L368617）；其餘 314 sites 皆有 send 證據（57B757×237、5AA68F helper×30、5D8174 throttled×26、vtable+100×8、5D842A×6、vtable+96×5、UDP 57B792×4；一 site 可多 send 記錄）。
- 欄位語意多數 unknown：僅有 caller class/字串/pattern 脈絡，未與 Server→Client handler 或字串表交叉證明；channel↔socket 對應、framing/crypto 全貌屬其他子任務。
- CSendPacketConnect 無呼叫點；其 opcode 空間 unknown。

## Phase 3 語意修正（2026-12-16，詳見 docs/families/08..10）

- send148 是 desync/NACK（subtype 0-7），不是 ack；recv148 是 game result，同號不同義。
- send73 是 character count + grade list，不是 exchange、不是 subtype；recv73 才是 exchange ask/result subtype 0-9。
- send113 variant 版面與 recv144 不對稱（server 剝除/轉換/補欄）；send 未觀測 variant 5/8/10/13 為 server-originated 候選。
- Timebomb send146 subtype 1-6（3 無 caller）；general channel 經全掃裁決為本 build 不存在（docs/families/10），小號組與 game 組同一 framing/degree。
- UDP2 packed byte = (owner_player_slot<<4)|(ghost_index&0xF)，objdump 已核對非誤譯。
