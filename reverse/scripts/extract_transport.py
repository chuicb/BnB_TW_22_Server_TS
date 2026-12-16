#!/usr/bin/env python3
"""Extract transport/serialization evidence from CA.exe + Hex-Rays C export.

Re-runnable:  python3 scripts/extract_transport.py
Outputs:      analysis/transport.json
Sources (read-only): ~/workspace/user/files/CA.exe{,_0_y06j.c}
No server code; pure static extraction (function markers, call counts,
PE vtable dwords, CPacketHeaderConverter substitution tables).
"""
import hashlib, json, re, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
C_SRC = Path.home() / "workspace/user/files/CA.exe_0_y06j.c"
EXE = Path.home() / "workspace/user/files/CA.exe"
OUT = ROOT / "analysis/transport.json"

# Functions of interest: VA -> role (role is our label; VA/line are extracted)
FUNCS = {
    0x57B628: "CSendPacket ctor (enum A, degree=2)", 0x57B65B: "CSendPacket ctor (enum B, degree=2)",
    0x57B6FA: "CSendPacketUDP ctor (degree=0)", 0x57B757: "CSendPacket::send via CNetworkFacade",
    0x57B792: "CSendPacketUDP::send via peer manager vtable+52",
    0x5789C0: "CClientSocket ctor", 0x578A59: "CClientSocket recv game wrapper",
    0x578A8C: "CClientSocket recv connect wrapper", 0x578B32: "CClientSocket send game wrapper",
    0x5A1E40: "channel-enter handshake (degree switch to 3)",
    0x5D82E1: "CNetworkFacade connect", 0x5D86DD: "connect-response handler (degree=3, header key)",
    0x5D8B10: "wait connect packet", 0x5D8BD8: "login packet opcode 2",
    0x668DE0: "CRC32 table init poly 0x04C11DB7", 0x668E80: "CRC32 update",
    0x668EF0: "CRC8 table init poly 0x107", 0x668F90: "CRC8 update",
    0x669010: "write u8 plain", 0x669020: "write u16 BE plain", 0x669030: "write u32 BE plain",
    0x669060: "write u64 BE plain", 0x669120: "read u16 BE plain", 0x669130: "read u32 BE plain",
    0x669150: "read u64 BE plain (low dword in eax)",
    0x669220: "write u8 XOR 0x5A", 0x669230: "write u16 BE XOR 0xA569",
    0x669250: "write u32 BE XOR 0x96CA5395", 0x669280: "write u64 (hi plain, lo XOR 0x71B18589)",
    0x6692F0: "write bytes XOR-chunked", 0x6693B0: "read u8 XOR 0x5A",
    0x6693C0: "read u16 XOR 0xA569", 0x6693E0: "read u32 XOR 0x96CA5395",
    0x669410: "read u64 lo XOR 0x71B18589", 0x669490: "read bytes XOR-chunked",
    0x693100: "MTUDP sendto datagram [u8 len][payload][CRC8]",
    0x695220: "cQueueIn insert (reliable UDP reorder)",
    0x695570: "CSendPacketBase ctor", 0x6955B0: "CSendPacketBase reset(opcode)",
    0x6955F0: "game wire size by degree", 0x695630: "write wrapper u8 (vtable+64)",
    0x695650: "write wrapper u16 (vtable+68)", 0x695670: "write wrapper u32 (vtable+72)",
    0x695690: "write wrapper u64 (vtable+76)", 0x6956C0: "write wrapper string (vtable+80)",
    0x6956E0: "write wrapper encrypted string (vtable+84)",
    0x695710: "write wrapper bytes (vtable+88)", 0x695740: "write wrapper smart-stream (vtable+92)",
    0x695850: "CReceivedPacketBase ctor", 0x695890: "CReceivedPacketBase setDegree",
    0x6958F0: "CSendPacketConnect reset(opcode u8)", 0x695930: "connect wire size by degree",
    0x695970: "connect write wrapper u8", 0x695AA0: "CReceivedPacketConnect ctor",
    0x695B00: "payload cipher encrypt", 0x695BA0: "payload cipher decrypt",
    0x695CF0: "CSendPacketBase ctor(opcode) degree 0", 0x695D70: "CSendPacketBase ctor(opcode,degree)",
    0x695DF0: "CSendPacketBase reset(opcode,degree)", 0x695E20: "game encode/framing",
    0x695FE0: "impl write u8 at pos", 0x696070: "impl write u16 at pos",
    0x696100: "impl write u32 at pos", 0x696190: "impl write u64 at pos",
    0x696210: "impl write bytes at pos", 0x6962A0: "impl write smart-stream at pos",
    0x696370: "CReceivedPacketBase set raw buffer", 0x6963B0: "game decode/deframing",
    0x6965C0: "game frame total length from header", 0x696670: "read u8 at offset (game)",
    0x6966B0: "read u16 at offset (game)", 0x6966F0: "read u32 at offset (game)",
    0x696770: "read bytes at offset (game)", 0x6967D0: "read smart-stream at offset (game)",
    0x6968C0: "CSendPacketConnect ctor(opcode) degree 0", 0x696940: "CSendPacketConnect ctor(opcode,degree)",
    0x6969F0: "connect encode/framing", 0x696B90: "connect impl write u8",
    0x696E50: "connect impl write smart-stream", 0x696F60: "connect decode/deframing",
    0x697150: "connect frame total length", 0x697280: "read u32 at offset (connect)",
    0x697420: "CReceivedPacketConnect set raw buffer", 0x6974B0: "cursor read i8 (game)",
    0x697510: "cursor read i16 (game)", 0x697580: "cursor read u32 (game)",
    0x6975E0: "cursor read u64 (game)", 0x697640: "cursor read bytes (game)",
    0x697660: "cursor read smart-stream (game)", 0x697680: "cursor read 8xi16",
    0x6976F0: "cursor read 6xi16+u32", 0x6977E0: "cursor read i8 (connect)",
    0x697840: "cursor read i16 (connect)", 0x6978B0: "cursor read u32 (connect)",
    0x697910: "cursor read u64 (connect)", 0x6979B0: "impl write string u16len (game)",
    0x697AD0: "impl write encrypted string (game)", 0x697BA0: "impl write string (connect)",
    0x697CC0: "impl write encrypted string (connect)", 0x697D90: "read string at offset (game)",
    0x697EF0: "read encrypted string at offset (game)", 0x698000: "read string at offset (connect)",
    0x698160: "read encrypted string at offset (connect)", 0x698270: "cursor read string (game)",
    0x698330: "cursor read string (connect)", 0x698980: "COSmartStream length",
    0x6989A0: "COSmartStream data ptr", 0x6991E0: "CISmartStream SetBuffer (magic 0x18)",
    0x699890: "CPacketSocket ctor", 0x6999F0: "CPacketSocket setDegree",
    0x699A10: "CPacketSocket setHeaderKey (+known flag)", 0x699A30: "set header constants 102/192/231",
    0x699A50: "set cipher keys/increments 40/40/3/3", 0x699AB0: "recv header byte check/derive key",
    0x699B20: "send header byte write", 0x699B50: "send game + flush on error",
    0x699B80: "send connect + flush on error", 0x699BE0: "recv into buffer (select+recv)",
    0x699C50: "extract one game packet", 0x699D60: "extract one connect packet",
    0x699E70: "enqueue game packet to send buffer", 0x699F40: "enqueue connect packet",
    0x69A010: "enqueue raw bytes", 0x69A070: "flush send buffer (send)",
    0x69A0E0: "header substitution enc table 0x923D10", 0x69A100: "header substitution dec table 0x924D10",
    0x69AEE0: "CSocket create socket(AF_INET,SOCK_STREAM,0)", 0x69B020: "CSocket connect",
    0x69B060: "CSocket select readable", 0x69B7F0: "CSocket recv", 0x69B8F0: "CSocket send",
    0x69BC30: "CMemBlock Alloc", 0x69BD40: "CMemBlock ReAlloc", 0x69BE80: "CMemBlock ctor(size)",
    0x436763: "CPacketCipherDegreeSelectorBase ctor(degree)",
    0x436819: "selector<enGameServerPacket> degree=3", 0x4377A7: "selector<enGameClientPacket> degree=3",
}

VTABLES = {  # name -> (VA, slots to dump)
    "CSendPacketBase": (0x7CE214, 24), "CReceivedPacketBase": (0x7CE278, 7),
    "CSendPacketConnect": (0x7CE294, 24), "CReceivedPacketConnect": (0x7CE2F8, 7),
    "CPacketSocket": (0x7CE454, 21), "CPacketHeaderConverter": (0x7CE4AC, 3),
    "CClientSocket": (0x7BF61C, 21), "CSendPacket": (0x7BF714, 26),
    "CSendPacketUDP": (0x7BF784, 26), "CSocket": (0x7CE620, 7), "CMemBlock": (0x7CE74C, 6),
}

CALL_PATTERNS = [
    "CSendPacket::possible_ctor_or_dtor_2", "CSendPacket::possible_ctor_or_dtor_3",
    "CSendPacketUDP::possible_ctor_or_dtor_1", "CSendPacketBase::sub_695630",
    "CSendPacket::sub_695650", "CSendPacket::sub_695670", "CSendPacket::sub_695690",
    "CSendPacket::sub_6956C0", "CSendPacket::sub_6956E0", "CSendPacket::sub_695710",
    "CSendPacket::sub_695740", "sub_6974B0", "sub_697510", "sub_697580", "sub_6975E0",
    "sub_697640", "sub_697660", "sub_698270", "sub_6977E0", "sub_697840", "sub_698330",
    "sendto(", "recvfrom(", "socket(2, 1, 0)", "socket(2, 2, 0)",
]

def pe_sections(data):
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    nsec = struct.unpack_from("<H", data, pe + 6)[0]
    opt = struct.unpack_from("<H", data, pe + 20)[0]
    base = struct.unpack_from("<I", data, pe + 24 + 28)[0]
    secs = []
    for i in range(nsec):
        off = pe + 24 + opt + i * 40
        name = data[off:off + 8].rstrip(b"\0").decode("ascii", "replace")
        vs, va, rs, rp = struct.unpack_from("<IIII", data, off + 8)
        secs.append({"name": name, "rva": va, "vsize": vs, "raw_ptr": rp, "raw_size": rs})
    return base, secs

def va_off(base, secs, va):
    rva = va - base
    for s in secs:
        if s["rva"] <= rva < s["rva"] + max(s["vsize"], s["raw_size"]):
            return s["raw_ptr"] + (rva - s["rva"])
    raise ValueError(hex(va))

def main():
    lines = C_SRC.read_text(errors="ignore").splitlines()
    markers, sigs = {}, {}
    for i, l in enumerate(lines, 1):
        m = re.match(r"//----- \(([0-9A-Fa-f]+)\)", l)
        if m:
            va = int(m.group(1), 16)
            markers[va] = i
            sigs[va] = " | ".join(x.strip() for x in lines[i:i + 4] if x.strip())[:240]
    funcs = []
    for va, role in sorted(FUNCS.items()):
        funcs.append({"va": f"0x{va:X}", "c_line": markers.get(va), "role": role,
                      "signature": sigs.get(va)})
    counts = {p: sum(p in l for l in lines) for p in CALL_PATTERNS}
    # opcode constants at CSendPacket ctor call sites
    opcodes = {}
    for variant in ("_2", "_3"):
        vals = []
        for l in lines:
            m = re.search(rf"CSendPacket::possible_ctor_or_dtor{variant}\(\w+, (\d+)\)", l)
            if m:
                vals.append(int(m.group(1)))
        opcodes[variant] = {"sites_numeric": len(vals), "unique": sorted(set(vals))}
    data = EXE.read_bytes()
    base, secs = pe_sections(data)
    vtables = {}
    for name, (va, n) in VTABLES.items():
        o = va_off(base, secs, va)
        vtables[name] = {"va": f"0x{va:X}", "slots": [
            {"slot": i, "offset": i * 4,
             "target": f"0x{struct.unpack_from('<I', data, o + 4 * i)[0]:X}"}
            for i in range(n)]}
    # header substitution tables: 16 rows x 256 at 0x923D10 (enc) / 0x924D10 (dec)
    tables = {}
    for label, va in (("enc_0x923D10", 0x923D10), ("dec_0x924D10", 0x924D10)):
        o = va_off(base, secs, va)
        rows = [data[o + r * 256:o + (r + 1) * 256] for r in range(16)]
        tables[label] = {
            "rows": 16, "row_is_permutation": [sorted(r) == list(range(256)) for r in rows],
            "sha256": hashlib.sha256(b"".join(rows)).hexdigest(),
            "hex": b"".join(rows).hex(),
        }
    enc = bytes.fromhex(tables["enc_0x923D10"]["hex"])
    dec = bytes.fromhex(tables["dec_0x924D10"]["hex"])
    tables["dec_is_inverse_of_enc"] = all(
        dec[r * 256 + enc[r * 256 + i]] == i for r in range(16) for i in range(256))
    out = {
        "source": {"exe": str(EXE), "c_export": str(C_SRC), "c_lines": len(lines),
                   "image_base": f"0x{base:X}", "sections": secs},
        "functions": funcs, "call_site_counts": counts,
        "csendpacket_opcodes": opcodes, "vtables": vtables,
        "header_substitution_tables": tables,
        "constants": {
            "xor_u8": "0x5A", "xor_u16": "0xA569", "xor_u32": "0x96CA5395",
            "xor_u64_low": "0x71B18589", "cipher_key_xor": "0x53351D9C",
            "cipher_key_step_sub": "0x63CAAC E3".replace(" ", ""),
            "crc32_poly": "0x04C11DB7", "crc8_poly": "0x107",
            "header_const_recv": 102, "header_const_send": 192, "header_const_mix": 231,
            "cipher_key_init_recv": 40, "cipher_key_init_send": 40,
            "cipher_key_step_recv": 3, "cipher_key_step_send": 3,
            "recv_buffer_size": "0x1FFFE", "send_buffer_size": "0xC000",
            "packet_buffer_init": "0x40", "smartstream_magic": "0x18",
            "encrypted_string_keys_seen": ["0x11223344", "0x44332211", "0xAABBCCDD"],
        },
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT}: {len(funcs)} functions, "
          f"missing lines: {[f['va'] for f in funcs if f['c_line'] is None]}")

if __name__ == "__main__":
    main()
