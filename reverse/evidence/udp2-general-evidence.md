# Evidence — UDP2 nibble + general channel（第三階段 E）

來源：`~/workspace/user/files/CA.exe`（objdump -d，GNU objdump）與 `CA.exe_0_y06j.c`（行號 L）。
全掃方法：`objdump -d CA.exe` 全 `.text` 輸出存檔後，以 Python regex 掃描指令運算元中的絕對位址（`0x[0-9a-f]{6,8}`）落在指定範圍者；另以 PE 結構解析（section/vtable/RTTI 字串）與全檔 dword 值掃描交叉核對。陽性對照：同一方法在 game 組找到 creator 寫入與註冊呼叫（§3），證明方法能偵測此類痕跡。

## 1. UDP2 send（sub_4E8FDD，C L208684）

```asm
004e8fdd <.text+0xe7fdd>:
  4e8fe9: mov    0x8(%ebp),%ebx        ; n8 cache index
  4e8fec: mov    %ebx,%eax
  4e8fee: imul   $0x18,%eax,%eax       ; *24
  4e8ff1: lea    0x248(%eax,%ecx,1),%esi ; entry = this + 24*n8 + 584
  4e8ff8: cmpl   $0x0,(%esi)           ; dirty flag
  4e8ffd: push   $0x2                  ; opcode 2
  4e9002: call   0x57b6fa              ; CSendPacketUDP ctor (degree 0)
  4e900b: mov    0x929a7c,%eax
  4e9010: push   0xfa20(%eax)          ; tag = stage+64032
  4e9019: call   0x695630              ; write u8
  4e901e: movzbl 0x4(%esi),%eax        ; entry+4 low byte
  4e9022: and    $0xf,%al
  4e9024: shl    $0x4,%bl             ; n8 low byte << 4
  4e9027: or     %bl,%al               ; packed
  4e902c: push   %eax
  4e902d: call   0x695630              ; write u8 packed
  4e9032: movzbl 0x8(%esi),%eax        ; state
  4e903a: call   0x695630
  4e903f: movzwl 0xc(%esi),%eax        ; x
  4e9047: call   0x695650              ; write u16
  4e904c: movzwl 0x10(%esi),%eax       ; y
  4e9054: call   0x695650
  4e905c: call   0x57b792              ; CSendPacketUDP::send
```

Hex-Rays 對照（L208693–208700）：`ctor(2); write_u8(this_6[16008]); write_u8((u8)(16*n8) | v2[4]&0xF); write_u8(v2[8]); write_u16(v2+12); write_u16(v2+16); send`。一致，無誤譯。

## 2. UDP2 recv（CGameStage::sub_4ECF93 UDP2 分支，C L212675）

分派 dec-chain（0x4ECFBF 起）：`call 0x697510` 讀 u16 opcode；`sub $0` je 0x4ED2C4（op0）；`dec` je 0x4ED199（op1）；`dec` je 0x4ED10A（op2）；`dec` je 0x4ECFFC（op3）；`dec` jne return；op4 落入 `call 0x57a288`。

```asm
  4ed10a: cmpl   $0x9,0x18(%esi)       ; payload len == 9
  4ed114: mov    %esi,%ecx
  4ed116: call   0x6974b0              ; read u8 tag
  4ed11b: cmp    0xfa20(%edi),%al      ; == stage+64032
  4ed121: jne    0x4ed3f9              ; drop
  4ed127: mov    %esi,%ecx
  4ed129: call   0x6974b0              ; read u8 packed
  4ed12e: mov    0x929a7c,%ecx
  4ed134: mov    0xfb7c(%ecx),%ecx     ; ghost base this_6[16095]
  4ed13a: and    $0xf,%eax             ; low nibble = ghost_index
  4ed13d: imul   $0x9c4,%eax,%eax      ; *2500
  4ed143: lea    0x8(%ecx,%eax,1),%edi ; ghost object
  4ed147: lea    0x8(%edi),%ecx
  4ed14a: call   0x43827e              ; protected ghost+8
  4ed14f: test   %eax,%eax
  4ed151: je     0x4ed3f9
  4ed157: lea    0x5c(%edi),%ecx
  4ed15a: call   0x43827e              ; protected ghost+92
  4ed15f: test   %eax,%eax
  4ed161: jge    0x4ed3f9              ; must be < 0
  4ed167: mov    %esi,%ecx
  4ed169: call   0x6974b0              ; state
  4ed170: movsbl %al,%ebx
  4ed173: call   0x697510              ; x u16
  4ed180: call   0x697510              ; y u16
  4ed18f: call   0x457a5b              ; apply(ghost, state, x, y)
```

## 3. Index 定義鏈（C 匯出）

- Setter `sub_4E9121` 0x004E9121 L208756：`entry = this+24*n8; entry+588=n2; entry+592=a4; entry+596=a5; entry+600=a6; entry+584=1; if(a7){entry+604=a7; sub_4E8FDD(this,n8);}`（相對 entry 基址 584：+4=n2、+8=a4、+12=a5、+16=a6）。objdump 核對：`imul $0x18`、`mov %esi,0x24c(%eax)` 等偏移一致。
- 唯一呼叫端 `CGOGhost::sub_457856` L82464：`sub_4E9121(cache, ghost.field+104, ghost.field+80, *(ghost+20), x, y, immediate)`。objdump 0x45797F `call 0x4e9121`，參數 push 順序核對一致。
- Flush `sub_4E98FE` L209240 起：cache index 掃 0..7（8 格 = player 數）。
- Ghost 初始化 `sub_456811` L81478：`field+80=a2; field+104=a3; field+92=a4`（protected setter `sub_437FB8(this+20/26/23)`）。
- 唯一呼叫端 TCP recv 156 `sub_4ECDDB` L212442：首 byte v3 選 ghost（`ghost_base+2500*v3+8`）並傳為 a2；第二 byte low nibble v4 與 8 個 player 的 protected field+45900 比對、寫 player→ghost 對照（stage+64232+12*v4）、傳為 a3。`imul $0x9c4` 全 binary 只有 3 處：0x4ECE76（TCP156）、0x4ECF0C（TCP157 `sub_4ECEF0`）、0x4ED13D（UDP2 recv）——同一 ghost 陣列。

結論：packed = `(player_slot<<4)|(ghost_index&0xF)`；recv low nibble = ghost_index。index 定義不同，proved。

## 4. General channel 全掃結果

### 4.1 Creator 表絕對運算元掃描

```
general table 0x975868..0x989680 : 1 hit
  5af35b: mov 0x975868(,%eax,4),%ecx        ; factory read (sub_5AF34A)
game table    0x92e710..0x96e710 : 3 hits
  4b9f23: mov %esi,0x92e828                 ; creator write opcode 70
  509ab2: mov %esi,0x92e9ec                 ; creator write opcode 183
  5af31f: mov 0x92e710(,%eax,4),%ecx        ; factory read (sub_5AF30E)
```

表槽位址驗算：0x92E710+70*4=0x92E828；0x92E710+183*4=0x92E9EC。C 匯出對應 `this_8`（0x92E828，L167694 creator ctor）與 `this_7`（0x92E9EC，L237331）。

全檔 dword 值掃描（指向表範圍的常數）：general 只有 1 個（檔案 offset 0x1AF35E，即 factory 讀取指令編碼）；無 `lea/mov $0x975868` 基址載入。

### 4.2 Singleton / vtable / 註冊呼叫掃描

```
general singleton 0x974d98 : 8 hits
  5a1b89 mov 0x974d98,%eax     ; getter sub_5A1B89 (no callers)
  5a1b91 cmp %eax,0x974d98     ; exists sub_5A1B8F (no callers)
  5a1bf9 mov %ecx,0x974d98     ; TSingleton dtor helper
  5a1c00 andl $0,0x974d98      ; clear sub_5A1C00
  5a24aa mov 0x974d98,%ecx     ; cleanup delete
  5a4712 mov %eax,0x974d98     ; dispatcher ctor 0x5A46EA set
  5a4774 andl $0,0x974d98      ; dispatcher dtor clear
  5af830 mov 0x974d98,%ecx     ; dispatch use sub_5AF822
game singleton 0x92e708 : 12 hits (incl. 3 register/unregister loads:
  4bc9e7, 4bd556, 509b13, 509c48 + dispatch 5af843)

register   sub_4bd4ba direct calls: 2  (4bd55d opcode70, 509c4f opcode183)
unregister sub_4bb5fd direct calls: 3  (4bc9f5, 509b24 dtors; 4bd4d0 inside register)
general dispatch  sub_5af7f0 calls: 1  (5af837, from CMainWnd::sub_5AF822)
game dispatch     sub_5af7be calls: 1  (5af84a)
general factory   sub_5af34a calls: 1  (5af7fb)
game factory      sub_5af30e calls: 1  (5af7c9)
general dispatcher ctor 0x5a46ea calls: 1 (5a48ec, app init sub_5A47A8)
game dispatcher ctor    0x5a35bb calls: 1 (5a490c, app init)
general factory vtable    0x7c0c08 operands: 2 (own ctor/dtor 5a1bab/5a1c89)
general dispatcher vtable 0x7c1000 operands: 2 (own ctor/dtor 5a471b/5a474f)
```

### 4.3 RTTI 字串（strings 全掃）

含 `General`：`.?AV?$CPacketDispatcher@W4enGeneralServerPacket@@@@`、`.?AV?$CPacketFactory@W4enGeneralServerPacket@@@@`、`.?AV?$TSingleton@V?$CPacketDispatcher@W4enGeneralServerPacket@@@@@@`、`.?AVCNMGSGeneralSession@@`（無關）、`general exception`。

Packet RTTI 全表（節錄對照）：game 組有 `CPacketCreator<enGameServerPacket>`、`CPacketCreatorImpl<PUserInfoResult,...,70>`、`CPacketCreatorImpl<PTimebombServer,...,183>`、`CPacketHandler<...>`、`CServerPacketHandler<...>`、`CTypedPacket<enGameServerPacket/enGameClientPacket>`、`CPacketCipherDegreeSelector<...>`；general 組只有 dispatcher/factory/singleton。`enGeneralClientPacket` 零命中（C 匯出亦零）。

### 4.4 Vtable 實讀（PE .rdata，VA→dword）

```
GeneralFactory    0x7C0C08: [0x5A1BC0, 0x69A1D0, 0x69A1F0, ...]  ; 3 valid slots
GameFactory       0x7C0C18: [0x5A1D2D, 0x69A1D0, 0x69A1F0, ...]
GeneralDispatcher 0x7C1000: [0x5A478C, 0x69A1D0, 0x69A1F0, ...]
GameDispatcher    0x7C0D68: [0x5A36A4, 0x69A1D0, 0x69A1F0, ...]
SendConnect       0x7CE294: [0x696890, 0x69A1D0, 0x69A1F0, 0x69BBA0, ...]
RecvConnect       0x7CE2F8: [0x696EF0, 0x69A1D0, 0x69A1F0, 0x69BBA0, ...]
```

PE sections：.text 0x401000、.rdata 0x7A2000、.data 0x912000（vsize 0xB9CB8 > raw 0x18000，表在 BSS 零初始化區）、STLPORT_、.rsrc。Export directory = 0（無匯出）。

### 4.5 Send 小號組 ctor objdump（0x57B628 vs 0x57B65B）

兩者逐指令相同：`push $4; mov $EH_state,%eax; call 0x626BFC; push $2; push opcode; call 0x695D70; movl $0x7BF714,(%esi); ret $4`。呼叫點計數：ctor_2（小號）48、ctor_3（game）237、reset 0x57B68E 2、0x57B69C 20。Degree 皆 2、同一 vtable、同一 send 路徑。

### 4.6 Connect 類別呼叫點全掃

```
CSendPacketConnect ctor 0x6958b0 / 0x6968c0 / 0x696940 : 0 direct calls each
CSendPacketConnect reset 0x6969c0                      : 0 direct calls
CSendPacketConnect vtable 0x7ce294 operands            : 5 (own ctor/dtor only)
CReceivedPacketConnect ctor 0x695aa0                   : 1 call (5d8b35, login version reply)
CReceivedPacketConnect dtor 0x695ad0                   : 3 calls (all in sub_5D8B10) + 1 thunk
socket enqueue-connect 0x699f40 / send-connect 0x699b80: 0 direct calls
socket extract-connect 0x699d60                        : 1 call (578a94 thunk, login flow)
```

C 匯出對照：`CSendPacketConnect` 54 處皆為類別自身方法定義；`CReceivedPacketConnect` 16 處，呼叫端只有 L426322–426344（sub_5D8B10）。

## 5. UDP peer header / recv 集合複核證據

- Send broadcast `sub_5ECA87` L444330：`[1][own_slot=manager+1900][payload≤0xFE]`，12 peer（manager+128 stride 136 state≠0）vtable+24 送出。
- Recv `sub_5EC943` L444246：type/slot 讀取、slot≤12；type0 register、type1 data（驗證後 `memcpy(a2,a2+2,v5-2)` 剝 header）、type4 vtable+36、其他丟棄。
- Game UDP dispatch dec-chain 見 §2；base stage opcode5 `sub_4B9743` L167199（feature 32 gate）；login stage opcode2 `sub_565CC6` L319824（discovery）。
