# Audit Evidence — opcode registry 稽核原始證據

- CA.exe SHA-256 `8f137d31f95ca8db0d68eac308b81cf91b20a867089fa2471b1aad110095bb55`，size 5591040 bytes
- C export SHA-256 `cd755adf45ab49706eb11da0b0a08d0a9a9f0e6fa8612c66d6b42c9fe9976a7e`，714339 lines，28788 function markers
- 產生方式：`python3 scripts/extract_opcode_registry.py`（含 objdump -p/-d 與 binary RTTI 掃描）

## 1. objdump direct-call 計數 vs C 匯出 call sites

| target VA | 意義 | objdump calls | C call sites |
|---|---|---:|---:|
| 0x57b5f4 | CSendPacket ctor_1 | 1 | 1 |
| 0x57b628 | CSendPacket ctor_2 | 48 | 48 |
| 0x57b65b | CSendPacket ctor_3 | 237 | 237 |
| 0x57b6fa | CSendPacketUDP ctor_1 | 3 | 3 |
| 0x57b68e | setter small | 2 | 2 |
| 0x57b69c | setter large | 20 | 20 |
| 0x57b72d | setter UDP | 3 | 3 |
| 0x695d70 | CSendPacketBase ctor_2 (4 forwarding + 6 socket) | 10 | 10 |
| 0x697510 | read-i16 (C 提及 303 含定義) | 302 | 302 |
| 0x57b757 | TCP send | 237 | 237 |
| 0x57b792 | UDP send | 4 | 4 |

## 2. objdump push-immediate opcode 還原（ctor/setter 呼叫前 6 指令內）

- 0x57b5f4: imm sites 1, non-imm 0, unique [33]
- 0x57b628: imm sites 45, non-imm 3, unique [3, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 20, 21, 22, 27, 28, 29, 32, 34, 35, 36, 37, 38, 44, 46, 47]
- 0x57b65b: imm sites 235, non-imm 2, unique [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 103, 104, 105, 106, 109, 113, 114, 115, 116, 117, 118, 121, 122, 123, 125, 126, 127, 128, 129, 130, 131, 132, 133, 135, 136, 137, 138, 139, 140, 141, 143, 144, 145, 146, 147, 148, 149, 150, 153, 261, 269, 271, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 288, 289, 290, 294, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 310, 311, 312, 313, 315, 316, 317, 318, 320, 321, 322, 323, 324, 325, 326, 327, 328, 330, 332, 333, 337, 338]
- 0x57b6fa: imm sites 3, non-imm 0, unique [2, 4]
- 0x57b68e: imm sites 2, non-imm 0, unique [16, 40]
- 0x57b69c: imm sites 20, non-imm 0, unique [68, 107, 108, 110, 111, 112, 119, 120, 134, 142, 270, 292, 293, 295, 309, 314]
- 0x57b72d: imm sites 2, non-imm 1, unique [1, 3]

## 3. PE imports（DLL 清單）

KERNEL32.dll, USER32.dll, GDI32.dll, ADVAPI32.dll, SHELL32.dll, ole32.dll, OLEAUT32.dll, WS2_32.dll, WINMM.dll, urlmon.dll, WININET.dll, VERSION.dll, dbghelp.dll, binkw32.dll, nmco3.dll, DWK.dll, iphlpapi.dll, DINPUT8.dll, IMM32.dll, DDRAW.dll, imagehlp.dll, COMCTL32.dll, mss32.dll, ijl15.dll

### WS2_32.dll import 原文（objdump -p；多為 ordinal）
```
vma:  Hint/Ord Member-Name Bound-To
	80000007	    7  <none>
	80000012	   18  <none>
	8000000c	   12  <none>
	80000017	   23  <none>
	80000065	  101  <none>
	80000006	    6  <none>
	80000015	   21  <none>
	80000039	   57  <none>
	80000034	   52  <none>
	80000011	   17  <none>
	8000000b	   11  <none>
	80000009	    9  <none>
	8000006f	  111  <none>
	8000000f	   15  <none>
	8000000e	   14  <none>
	80000008	    8  <none>
	8000000d	   13  <none>
	80000010	   16  <none>
	510ff0	   57  WSASend
	80000001	    1  <none>
	80000014	   20  <none>
	80000002	    2  <none>
	80000003	    3  <none>
	80000073	  115  <none>
	80000074	  116  <none>
	80000013	   19  <none>
	80000004	    4  <none>
```

## 4. RTTI 字串（binary 直接掃描，含 Packet/enum）
```
.?AV?$CGameClientPacket@VPTimebombClient@@
.?AV?$CGameServerPacket@VPTimebombServer@@
.?AV?$CGameServerPacket@VPUserInfoResult@@
.?AV?$CGameServerPacketHandler@VPTimebombServer@@
.?AV?$CGameServerPacketHandler@VPUserInfoResult@@
.?AV?$CPacket@VPTimebombClient@@
.?AV?$CPacket@VPTimebombServer@@
.?AV?$CPacket@VPUserInfoResult@@
.?AV?$CPacketCipherDegreeSelector@W4enGameClientPacket@@
.?AV?$CPacketCipherDegreeSelector@W4enGameServerPacket@@
.?AV?$CPacketCreator@W4enGameServerPacket@@
.?AV?$CPacketCreatorImpl@VPTimebombServer@@
.?AV?$CPacketCreatorImpl@VPUserInfoResult@@
.?AV?$CPacketDispatcher@W4enGameServerPacket@@
.?AV?$CPacketDispatcher@W4enGeneralServerPacket@@
.?AV?$CPacketFactory@W4enGameServerPacket@@
.?AV?$CPacketFactory@W4enGeneralServerPacket@@
.?AV?$CPacketHandler@VPTimebombServer@@
.?AV?$CPacketHandler@VPUserInfoResult@@
.?AV?$CServerPacketHandler@VPTimebombServer@@
.?AV?$CServerPacketHandler@VPUserInfoResult@@
.?AV?$CTypedPacket@W4enGameClientPacket@@
.?AV?$CTypedPacket@W4enGameServerPacket@@
.?AV?$TSingleton@V?$CPacketDispatcher@W4enGameServerPacket@@
.?AV?$TSingleton@V?$CPacketDispatcher@W4enGeneralServerPacket@@
.?AVCPacketCipherDegreeSelectorBase@@
.?AVCPacketHeaderConverter@@
.?AVCPacketSocket@@
.?AVCReceivedPacketBase@@
.?AVCReceivedPacketConnect@@
.?AVCSendPacket@@
.?AVCSendPacketBase@@
.?AVCSendPacketConnect@@
.?AVCSendPacketUDP@@
.?AVCSetPlayerOnPreparePacket@@
.?AVCSetPlayerPacket@@
.?AVCSlotAccessoryPacket@@
.?AVcDataPacket@@
```

## 5. 相關字串（binary 掃描）
```
.?AV?$CGameClientPacket@VPTimebombClient@@$0JC@@@
.?AV?$CGameServerPacket@VPTimebombServer@@$0LH@@@
.?AV?$CGameServerPacketHandler@VPTimebombServer@@@@
.?AV?$CPacket@VPTimebombClient@@W4enGameClientPacket@@$0JC@@@
.?AV?$CPacket@VPTimebombServer@@W4enGameServerPacket@@$0LH@@@
.?AV?$CPacketCreatorImpl@VPTimebombServer@@W4enGameServerPacket@@$0LH@@@
.?AV?$CPacketHandler@VPTimebombServer@@W4enGameServerPacket@@@@
.?AV?$CServerPacketHandler@VPTimebombServer@@W4enGameServerPacket@@@@
.?AVCGOTimebombBomber@@
.?AVCGOTimebombDisplay@@
.?AVCTimebombComponent@@
.?AVCTimebombDetermined@@
.?AVCTimebombDetermining@@
.?AVCTimebombNondetermined@@
.?AVCTimebombRoulette@@
.?AVCTimebombRouletteStopping@@
.?AVCTimebombState@@
.?AVPTimebombClient@@
.?AVPTimebombServer@@
Cannot open a file called as 'multisvr.ssd' with a write right.
Dialog/DlgMissionTimebomb
DispatchMainSocket, GetPacket error = %d
Etc/Dlg_CreateBt_Timebomb
Etc/Dlg_Create_TimebombImg
Game/TimebombIndicator
Game/TimebombRoulette
Game/TimebombSlot
GameTypeTimebomb
Request to send too long udp packet
Timebomb's gone away. Require new timebomb.
Timebomb: Nondetermined State, packet error = %d
Timebomb: determining State, packet error = %d, this is unpredicted condition. but go ahead!-_-;
Timebomb:Determined State, packet error = %d
Wave/TimebombCaution
Wave/TimebombExplode
Wave/TimebombRoulette
Wave/TimebombTouch
channel01.ini
channel02.ini
multisvr.ini
multisvr.ssd
multisvrn.ssd
```

## 6. Recv rejected candidates（全文理由見 JSON summary.recv_rejected_candidates）

- 004AE20E L156971 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 004B9743 L167199 values=[5] — CStage virtual, direct ==5 but caller/cursor state unproved; ambiguous singleton (5 already proved via login dispatch).
- 004B9D81 L167554 values=[11] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 004BA3ED L168092 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005192CD L252680 values=[5] — ==5 comparison is preceded by other packet reads (field check).
- 00522E6C L262340 values=[1, 2, 3, 4, 5, 6, 7] — CScriptObject handler, values 1..7: no direct caller (vtable), cannot prove cursor is at opcode; likely sub-type field of an already-dispatched packet. Ambiguous, excluded from proved set.
- 00570D2A L329088 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 00570E5B L329144 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005734F0 L330972 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005736F5 L331075 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 0057388F L331171 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 00573991 L331228 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 00598BEC L366792 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005AC731 L385495 values=[0] — direct ==0 but called mid-stream from sub_5AD559; cursor state unproved (0 already proved via CStage dispatch).
- 005AF30E L388076 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005AF34A L388099 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch
- 005EF737 L447011 values=[0] — single-value comparison without reset/stage evidence; treated as field check, not dispatch

## 7. 關鍵 C 匯出錨點

- CSendPacket ctor_1/2/3 定義（_2/_3 函數體相同）：L338413 / L338423 / L338433
- CSendPacketUDP ctor_1 定義（cipher 0）：L338474
- setter sub_57B68E/69C/72D 定義：L338442 / L338448 / L338483
- CSendPacketBase ctor_2（opcode 存 this[5]）：L595203
- read-i16 sub_697510 定義：L596418
- CStage dispatch（65 values）：L170958，opcode read L170992
- CGameStage dispatch（41 values）：L220020，opcode read L220038
- CMainWnd general→game→stage 分派：L388460
- factory 查表 sub_5AF30E / sub_5AF34A：L388076 / L388094
- PUserInfoResult 70 註冊：L170079、L170612
- PTimebombServer 183 註冊：L237355、L237429
- DispatchMainSocket 函數：VA 005AC8C7，marker L385582，stage vtable+160 @L385701
- 變數 opcode 站點：L133618 (47)、L318592 (9)、L158520/L158561 (70)
