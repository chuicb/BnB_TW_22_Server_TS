# Transport Evidence Index

來源：`~/workspace/user/files/CA.exe` 與 `~/workspace/user/files/CA.exe_0_y06j.c`
（714,339 行）。下表由 `scripts/extract_transport.py` 萃取至
`analysis/transport.json` 後整理；VA 為 image base 0x400000 的虛擬位址，
L 為 C 匯出行號（函式 marker `//----- (VA)` 所在行）。

## 函式索引（VA + 行號 + 角色）

| VA | C 行號 | 角色 |
|---|---|---|
| 0x436763 | L52851 | CPacketCipherDegreeSelectorBase ctor(degree) |
| 0x436819 | L52874 | selector<enGameServerPacket> degree=3 |
| 0x4377A7 | L53687 | selector<enGameClientPacket> degree=3 |
| 0x5789C0 | L335084 | CClientSocket ctor |
| 0x578A59 | L335105 | CClientSocket recv game wrapper |
| 0x578A8C | L335122 | CClientSocket recv connect wrapper |
| 0x578B32 | L335174 | CClientSocket send game wrapper |
| 0x57B628 | L338421 | CSendPacket ctor (enum A, degree=2) |
| 0x57B65B | L338431 | CSendPacket ctor (enum B, degree=2) |
| 0x57B6FA | L338472 | CSendPacketUDP ctor (degree=0) |
| 0x57B757 | L338498 | CSendPacket::send via CNetworkFacade |
| 0x57B792 | L338522 | CSendPacketUDP::send via peer manager vtable+52 |
| 0x5A1E40 | L375877 | channel-enter handshake (degree switch to 3) |
| 0x5D82E1 | L425904 | CNetworkFacade connect |
| 0x5D86DD | L426131 | connect-response handler (degree=3, header key) |
| 0x5D8B10 | L426310 | wait connect packet |
| 0x5D8BD8 | L426350 | login packet opcode 2 |
| 0x668DE0 | L555770 | CRC32 table init poly 0x04C11DB7 |
| 0x668E80 | L555825 | CRC32 update |
| 0x668EF0 | L555862 | CRC8 table init poly 0x107 |
| 0x668F90 | L555915 | CRC8 update |
| 0x669010 | L555953 | write u8 plain |
| 0x669020 | L555960 | write u16 BE plain |
| 0x669030 | L555968 | write u32 BE plain |
| 0x669060 | L555978 | write u64 BE plain |
| 0x669120 | L556008 | read u16 BE plain |
| 0x669130 | L556018 | read u32 BE plain |
| 0x669150 | L556028 | read u64 BE plain (low dword in eax) |
| 0x669220 | L556050 | write u8 XOR 0x5A |
| 0x669230 | L556057 | write u16 BE XOR 0xA569 |
| 0x669250 | L556065 | write u32 BE XOR 0x96CA5395 |
| 0x669280 | L556075 | write u64 (hi plain, lo XOR 0x71B18589) |
| 0x6692F0 | L556089 | write bytes XOR-chunked |
| 0x6693B0 | L556147 | read u8 XOR 0x5A |
| 0x6693C0 | L556153 | read u16 XOR 0xA569 |
| 0x6693E0 | L556163 | read u32 XOR 0x96CA5395 |
| 0x669410 | L556173 | read u64 lo XOR 0x71B18589 |
| 0x669490 | L556180 | read bytes XOR-chunked |
| 0x693100 | L592822 | MTUDP sendto datagram [u8 len][payload][CRC8] |
| 0x695220 | L594410 | cQueueIn insert (reliable UDP reorder) |
| 0x695570 | L594620 | CSendPacketBase ctor |
| 0x6955B0 | L594642 | CSendPacketBase reset(opcode) |
| 0x6955F0 | L594656 | game wire size by degree |
| 0x695630 | L594685 | write wrapper u8 (vtable+64) |
| 0x695650 | L594696 | write wrapper u16 (vtable+68) |
| 0x695670 | L594707 | write wrapper u32 (vtable+72) |
| 0x695690 | L594718 | write wrapper u64 (vtable+76) |
| 0x6956C0 | L594729 | write wrapper string (vtable+80) |
| 0x6956E0 | L594740 | write wrapper encrypted string (vtable+84) |
| 0x695710 | L594751 | write wrapper bytes (vtable+88) |
| 0x695740 | L594762 | write wrapper smart-stream (vtable+92) |
| 0x695850 | L594807 | CReceivedPacketBase ctor |
| 0x695890 | L594830 | CReceivedPacketBase setDegree |
| 0x6958F0 | L594850 | CSendPacketConnect reset(opcode u8) |
| 0x695930 | L594864 | connect wire size by degree |
| 0x695970 | L594893 | connect write wrapper u8 |
| 0x695AA0 | L594981 | CReceivedPacketConnect ctor |
| 0x695B00 | L595015 | payload cipher encrypt |
| 0x695BA0 | L595077 | payload cipher decrypt |
| 0x695CF0 | L595187 | CSendPacketBase ctor(opcode) degree 0 |
| 0x695D70 | L595201 | CSendPacketBase ctor(opcode,degree) |
| 0x695DF0 | L595219 | CSendPacketBase reset(opcode,degree) |
| 0x695E20 | L595235 | game encode/framing |
| 0x695FE0 | L595313 | impl write u8 at pos |
| 0x696070 | L595346 | impl write u16 at pos |
| 0x696100 | L595379 | impl write u32 at pos |
| 0x696190 | L595412 | impl write u64 at pos |
| 0x696210 | L595450 | impl write bytes at pos |
| 0x6962A0 | L595483 | impl write smart-stream at pos |
| 0x696370 | L595534 | CReceivedPacketBase set raw buffer |
| 0x6963B0 | L595544 | game decode/deframing |
| 0x6965C0 | L595625 | game frame total length from header |
| 0x696670 | L595661 | read u8 at offset (game) |
| 0x6966B0 | L595678 | read u16 at offset (game) |
| 0x6966F0 | L595694 | read u32 at offset (game) |
| 0x696770 | L595710 | read bytes at offset (game) |
| 0x6967D0 | L595738 | read smart-stream at offset (game) |
| 0x6968C0 | L595790 | CSendPacketConnect ctor(opcode) degree 0 |
| 0x696940 | L595804 | CSendPacketConnect ctor(opcode,degree) |
| 0x6969F0 | L595838 | connect encode/framing |
| 0x696B90 | L595914 | connect impl write u8 |
| 0x696E50 | L596084 | connect impl write smart-stream |
| 0x696F60 | L596151 | connect decode/deframing |
| 0x697150 | L596229 | connect frame total length |
| 0x697280 | L596265 | read u32 at offset (connect) |
| 0x697420 | L596349 | CReceivedPacketConnect set raw buffer |
| 0x6974B0 | L596383 | cursor read i8 (game) |
| 0x697510 | L596417 | cursor read i16 (game) |
| 0x697580 | L596450 | cursor read u32 (game) |
| 0x6975E0 | L596483 | cursor read u64 (game) |
| 0x697640 | L596516 | cursor read bytes (game) |
| 0x697660 | L596526 | cursor read smart-stream (game) |
| 0x697680 | L596536 | cursor read 8xi16 |
| 0x6976F0 | L596550 | cursor read 6xi16+u32 |
| 0x6977E0 | L596597 | cursor read i8 (connect) |
| 0x697840 | L596631 | cursor read i16 (connect) |
| 0x6978B0 | L596664 | cursor read u32 (connect) |
| 0x697910 | L596697 | cursor read u64 (connect) |
| 0x6979B0 | L596730 | impl write string u16len (game) |
| 0x697AD0 | L596797 | impl write encrypted string (game) |
| 0x697BA0 | L596849 | impl write string (connect) |
| 0x697CC0 | L596916 | impl write encrypted string (connect) |
| 0x697D90 | L596968 | read string at offset (game) |
| 0x697EF0 | L597039 | read encrypted string at offset (game) |
| 0x698000 | L597097 | read string at offset (connect) |
| 0x698160 | L597168 | read encrypted string at offset (connect) |
| 0x698270 | L597226 | cursor read string (game) |
| 0x698330 | L597246 | cursor read string (connect) |
| 0x698980 | L597638 | COSmartStream length |
| 0x6989A0 | L597646 | COSmartStream data ptr |
| 0x6991E0 | L598131 | CISmartStream SetBuffer (magic 0x18) |
| 0x699890 | L598401 | CPacketSocket ctor |
| 0x6999F0 | L598447 | CPacketSocket setDegree |
| 0x699A10 | L598459 | CPacketSocket setHeaderKey (+known flag) |
| 0x699A30 | L598468 | set header constants 102/192/231 |
| 0x699A50 | L598478 | set cipher keys/increments 40/40/3/3 |
| 0x699AB0 | L598513 | recv header byte check/derive key |
| 0x699B20 | L598539 | send header byte write |
| 0x699B50 | L598557 | send game + flush on error |
| 0x699B80 | L598572 | send connect + flush on error |
| 0x699BE0 | L598603 | recv into buffer (select+recv) |
| 0x699C50 | L598629 | extract one game packet |
| 0x699D60 | L598669 | extract one connect packet |
| 0x699E70 | L598709 | enqueue game packet to send buffer |
| 0x699F40 | L598755 | enqueue connect packet |
| 0x69A010 | L598801 | enqueue raw bytes |
| 0x69A070 | L598819 | flush send buffer (send) |
| 0x69A0E0 | L598857 | header substitution enc table 0x923D10 |
| 0x69A100 | L598863 | header substitution dec table 0x924D10 |
| 0x69AEE0 | L599447 | CSocket create socket(AF_INET,SOCK_STREAM,0) |
| 0x69B020 | L599510 | CSocket connect |
| 0x69B060 | L599524 | CSocket select readable |
| 0x69B7F0 | L599800 | CSocket recv |
| 0x69B8F0 | L599832 | CSocket send |
| 0x69BC30 | L599985 | CMemBlock Alloc |
| 0x69BD40 | L600052 | CMemBlock ReAlloc |
| 0x69BE80 | L600109 | CMemBlock ctor(size) |

## Vtable（由 PE .rdata 直接讀出）

- **CSendPacketBase** vtable 0x7CE214: 0:0x695CC0, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x695DF0, 7:0x6955B0, 8:0x695630, 9:0x695650, 10:0x695670, 11:0x695690, 12:0x6956C0, 13:0x6956E0, 14:0x695710, 15:0x695740, 16:0x695FE0, 17:0x696070, 18:0x696100, 19:0x696190, 20:0x6979B0, 21:0x697AD0, 22:0x696210, 23:0x6962A0
- **CReceivedPacketBase** vtable 0x7CE278: 0:0x696340, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x8B8794
- **CSendPacketConnect** vtable 0x7CE294: 0:0x696890, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x6969C0, 7:0x6958F0, 8:0x695970, 9:0x695990, 10:0x6959B0, 11:0x6959D0, 12:0x695A00, 13:0x695A20, 14:0x695A50, 15:0x695A80, 16:0x696B90, 17:0x696C20, 18:0x696CB0, 19:0x696D40, 20:0x697BA0, 21:0x697CC0, 22:0x696DC0, 23:0x696E50
- **CReceivedPacketConnect** vtable 0x7CE2F8: 0:0x696EF0, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x8B8834
- **CPacketSocket** vtable 0x7CE454: 0:0x699BC0, 1:0x69A1D0, 2:0x69A1F0, 3:0x69AEE0, 4:0x69B190, 5:0x69B7F0, 6:0x69B8F0, 7:0x6999F0, 8:0x699A10, 9:0x699A30, 10:0x699A50, 11:0x699AB0, 12:0x699B20, 13:0x699D60, 14:0x699C50, 15:0x699F40, 16:0x699E70, 17:0x69A010, 18:0x69A070, 19:0x699B80, 20:0x699B50
- **CPacketHeaderConverter** vtable 0x7CE4AC: 0:0x69A120, 1:0x69A1D0, 2:0x69A1F0
- **CClientSocket** vtable 0x7BF61C: 0:0x578ACB, 1:0x69A1D0, 2:0x69A1F0, 3:0x69AEE0, 4:0x69B190, 5:0x69B7F0, 6:0x69B8F0, 7:0x6999F0, 8:0x699A10, 9:0x699A30, 10:0x699A50, 11:0x699AB0, 12:0x699B20, 13:0x578A8C, 14:0x578A59, 15:0x699F40, 16:0x578B32, 17:0x69A010, 18:0x69A070, 19:0x699B80, 20:0x699B50
- **CSendPacket** vtable 0x7BF714: 0:0x57B73B, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x695DF0, 7:0x6955B0, 8:0x695630, 9:0x695650, 10:0x695670, 11:0x695690, 12:0x6956C0, 13:0x6956E0, 14:0x695710, 15:0x695740, 16:0x695FE0, 17:0x696070, 18:0x696100, 19:0x696190, 20:0x6979B0, 21:0x697AD0, 22:0x696210, 23:0x6962A0, 24:0x57B757, 25:0x57B769
- **CSendPacketUDP** vtable 0x7BF784: 0:0x57B776, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40, 6:0x695DF0, 7:0x6955B0, 8:0x695630, 9:0x695650, 10:0x695670, 11:0x695690, 12:0x6956C0, 13:0x6956E0, 14:0x695710, 15:0x695740, 16:0x695FE0, 17:0x696070, 18:0x696100, 19:0x696190, 20:0x6979B0, 21:0x697AD0, 22:0x696210, 23:0x6962A0, 24:0x57B792, 25:0x57B7A0
- **CSocket** vtable 0x7CE620: 0:0x69B2F0, 1:0x69A1D0, 2:0x69A1F0, 3:0x69AEE0, 4:0x69B190, 5:0x69B7F0, 6:0x69B8F0
- **CMemBlock** vtable 0x7CE74C: 0:0x69BC10, 1:0x69A1D0, 2:0x69A1F0, 3:0x69BBA0, 4:0x69BC30, 5:0x69BD40

## 呼叫點計數（C 匯出中名稱出現次數，含定義）

- `CSendPacket::possible_ctor_or_dtor_2`: 49
- `CSendPacket::possible_ctor_or_dtor_3`: 238
- `CSendPacketUDP::possible_ctor_or_dtor_1`: 4
- `CSendPacketBase::sub_695630`: 395
- `CSendPacket::sub_695650`: 131
- `CSendPacket::sub_695670`: 119
- `CSendPacket::sub_695690`: 1
- `CSendPacket::sub_6956C0`: 169
- `CSendPacket::sub_6956E0`: 10
- `CSendPacket::sub_695710`: 9
- `CSendPacket::sub_695740`: 1
- `sub_6974B0`: 608
- `sub_697510`: 303
- `sub_697580`: 316
- `sub_6975E0`: 1
- `sub_697640`: 25
- `sub_697660`: 18
- `sub_698270`: 94
- `sub_6977E0`: 8
- `sub_697840`: 4
- `sub_698330`: 2
- `sendto(`: 2
- `recvfrom(`: 3
- `socket(2, 1, 0)`: 1
- `socket(2, 2, 0)`: 3

## CSendPacket opcode 常數（ctor 呼叫端）

- variant `_2`（0x57B628）：數值呼叫點 46，
  unique opcode 27 個：
  [0, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 20, 21, 22, 27, 28, 29, 32, 34, 35, 36, 37, 38, 44, 46]
- variant `_3`（0x57B65B）：數值呼叫點 232，
  unique opcode 133 個，範圍
  64–338
  （完整清單見 transport.json）

## Header substitution 表

- enc `0x923D10`、dec `0x924D10`，各 16 列 × 256 byte，位於 `.data`。
- 每列皆為 permutation：enc [True, True, True, True, True, True, True, True, True, True, True, True, True, True, True, True]；
  dec [True, True, True, True, True, True, True, True, True, True, True, True, True, True, True, True]。
- dec 為 enc 之逆（逐列驗證）：True。
- SHA-256 enc: `6eee0700c7096c57a992b1cf787e06d2b661cfb0fd8871c481e089c3a55fabfe`
- SHA-256 dec: `89a66b67ca44457bc782c85cffff41abb45930c723983fd03bd9f2bc20b331d7`
- 完整 hex 在 `analysis/transport.json` 的 `header_substitution_tables`。

## 關鍵呼叫端證據（人工核對）

| 結論 | 證據 |
|---|---|
| CClientSocket 初值 102/192/231、40/40/3/3、buffer 0x1FFFE/0xC000 | 0x5789C0 / L335084–335091 |
| 登入封包 opcode 2、degree 2、Game framing、enc-string key 0x11223344/0x44332211 | 0x5D8BD8 / L426350 起 |
| 登入回應 Connect degree 0、u8 opcode、u32 新 header key、setDegree(3) | 0x5D86DD / L426131 起；等待迴圈 0x5D8B10 / L426310 |
| 頻道進入：送 opcode 0、收 189/2、setDegree(3)、收 1/53 | 0x5A1E40 / L375877 起 |
| UDP opcode 2 位置同步 / opcode 4 週期封包 | 0x4E8FDD / L208693；0x57928D / L336087 |
| UDP datagram [len][payload][CRC8]、payload≤254 | 0x693100 / L592822 |
| MTUDP bind port rand()%799+9200、SO_RCVBUF 4096 | 0x692A60 / L592443；0x5CD3C2 / L416238 |
| bool 以 u8 寫入（`x!=0`） | L136162（CSendPacketBase::sub_695630 呼叫端） |
| Game framing byte[1] 不寫不讀 | 0x695E20 / L595235 + objdump 核對；header byte 僅寫 offset 0：0x699B20 / L598539 + objdump |
| Cipher/CRC 往返與測試向量 | Python 模擬（01 文件 §9），長度 0–19 roundtrip 通過 |
