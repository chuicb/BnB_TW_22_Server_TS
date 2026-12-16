# C2S Evidence

## Primitive / vtable（proved）
- CA.exe PE 實讀（imagebase 0x400000）：CSendPacket vftable 0x7BF714、CSendPacketUDP 0x7BF784、
  CSendPacketBase 0x7CE214、CSendPacketConnect 0x7CE294；slot +32..+60 = wrapper
  sub_695630/650/670/690/6C0/6E0/710/740，+64..+92 = impl
  0x695FE0/696070/696100/696190/6979B0/697AD0/696210/6962A0（Connect 對應 0x696B90..0x696E50/0x697BA0/0x697CC0），
  +96 send（CSendPacket 0x57B757 / UDP 0x57B792）、+100 alt-send（0x57B769 / 0x57B7A0）。
- Impl bodies：u8 L595314(0x695FE0)、u16 L595347、u32 L595380、u64 L595413、bytes_raw L595451(0x696210)、
  cstr_obj L595484(0x6962A0)、str_u16len L596731(0x6979B0)、str_keyed L596798(0x697AD0)。
  皆 big-endian；degree(this+7) 1..3 時 XOR：u8^0x5A (sub_669220 L556051)、u16^0xA569 (L556058)、
  u32^0x96CA5395 (L556066)、u64 低32^0x71B18589 (L556076)、bytes sub_6692F0 (L556090)。
  degree 0 明文 BE：sub_669010/020/030/060 (L555954..L555989)。
- str_u16len：len = string 物件 end-begin，>0x7FFF 只寫 u16 0；否則 u16 len + bytes (L596731)。
  str_keyed：同 len 規則，bytes 經 sub_695B00 以 key 參數變換 (L596798)；key 實例
  287454020=0x11223344、1144201745=0x44332211、-1430532899=0xAABBCCDD (L316323/L426055/L426117)。
- cstr_obj：arg 物件 +5=data、+6=len (sub_698980/6989A0 L597639/L597647)；degree!=0 寫 u32 len+bytes，
  degree=0 只寫 bytes (L595484)。直接呼叫 0 sites；u64 writer sub_695690 直接呼叫亦 0 sites。

## Ctor / reset / send（proved）
- ctor_2 0x57B628 L338423、ctor_3 0x57B65B L338433：皆 CSendPacketBase::ctor_2(this,opcode,degree=2)。
  Base ctor_2 0x695D70 L595214：設 degree、this+5=opcode、以 sub_695650(u16) 寫 opcode。
- ctor_1 0x57B5F4 L338413：degree 為參數；唯一呼叫 L316310 opcode33 degree2。
- Base direct ctor_2 呼叫 6 sites：L426041(31)、L426114(11)、L426213/L426248/L426288(6)、L426384(2)，
  degree 皆 2，send 經 sub_5D842A 直接呼叫（如 L426059）。
- UDP ctor_1 0x57B6FA L338474：degree=0；sites L208693(2)、L336087(4)、L336725(4)。
- Reset：sub_57B68E L338444 / sub_57B69C L338450 → sub_695DF0(this,opcode,2) L595220（重置長度並重寫 opcode）；
  sub_57B72D L338485 → degree 0。57B68E sites L146632(40)、L148054(16)；57B69C 20 sites；57B72D 3 sites (L209051/209062/209086)。
- Send：sub_57B757 L338500 → sub_5D842A(dword_92E2E8,this)==0；alt sub_57B769 L338509 → sub_5D8407；
  UDP sub_57B792 L338524 → vtable+52 of Time_1。vtable+96/+100 間接 send 實例 L261520 附近（opcode119）。
- Connect：ctor_0 0x6968C0 L595792（degree0，opcode 以 u8 sub_695970 寫入！與 CSendPacket 的 u16 不同）、
  ctor_1 0x696940 L595806；全匯出無呼叫點（grep 僅定義）。
- 變數 opcode 解析：n47=47 L133616→L133618；n0x10000000=70 L158517→L158520/L158561；n9=9 L318590→L318592。

## PTimebombClient = 146（proved + inferred）
- RTTI：CPacket<PTimebombClient,enGameClientPacket,146> ctor L53741 (0x43786F)，CTypedPacket ctor 傳 146；
  PTimebombClient ctor 0x437946 L53797。無任何 PTimebombClient 物件建構呼叫點——實際送出走 CSendPacket ctor_3(146)。
- 7 sites：L237135 sub_50977F u8=3+u8；L237176 sub_509822 u8=6+str；L238325 u8=4；
  L239076 u8=5+u32；L239150 u8=4；L239306 CTimebombDetermining u8=2；L239414 CTimebombNondetermined u8=1。
  故首欄 u8 為 subcommand（proved by pattern），各 subcommand 語意 inferred。
- 對照 PTimebombServer=183 handler parse L53812 (0x4379BA)：讀 u32，值 2..3 時再讀 u32（屬 S2C，非本任務）。

## 萃取數字（script 輸出）
- {"source": "/home/hatch/workspace/user/files/CA.exe_0_y06j.c", "total_sites_with_opcode": 320, "default_ctor_sites_no_opcode": 7, "by_ctor": {"CSendPacket::possible_ctor_or_dtor_3": 237, "CSendPacket::possible_ctor_or_dtor_2": 48, "CSendPacket::possible_ctor_or_dtor": 6, "sub_57B68E": 2, "sub_57B69C": 20, "CSendPacketUDP::possible_ctor_or_dtor_1": 3, "CSendPacketUDP::possible_ctor_or_dtor": 1, "sub_57B72D": 3, "CSendPacket::possible_ctor_or_dtor_1": 1, "CSendPacketBase::possible_ctor_or_dtor_2": 6}, "by_channel": {"game(ctor_3)": 237, "general(ctor_2)": 48, "general(reset_57B68E)": 2, "game(reset_57B69C)": 20, "udp": 3, "udp(reset_57B72D)": 3, "general?(ctor_1,deg-arg)": 1, "general?(base_direct)": 6}, "unique_channel_opcode": 189, "unique_opcode_values": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 20, 21, 22, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 38, 40, 44, 46, 47, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 153, 261, 269, 270, 271, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 288, 289, 290, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 332, 333, 337, 338], "orphan_writes": [], "sites_without_send": [182156, 209051, 209062, 213250, 358030, 368617], "connect_call_sites": 0}
- Orphan writer（無法歸屬 site）：僅 base ctor 內部寫 opcode 兩處，見 summary.orphan_writes（若有）。
- 無直接 send 的 site 列於 summary.sites_without_send；多為 helper/vtable 間接 send，raw 證據在 JSON other_calls/sends。

## 限制
同 docs/03「方法限制與未解」：別名 union-find、goto 共享尾段、區塊 heuristic、語意多 unknown、
channel↔socket 未證明、Connect opcode 空間 unknown。
