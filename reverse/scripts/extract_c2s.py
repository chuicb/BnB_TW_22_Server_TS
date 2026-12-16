#!/usr/bin/env python3
"""Extract Client->Server packet construction sites from Hex-Rays export CA.exe_0_y06j.c.

Covers:
  - CSendPacket ctor variants _1/_2/_3 (+ default ctor, no opcode)
  - CSendPacketBase direct ctor _2 (inlined/degenerate construction, low opcodes)
  - CSendPacketUDP ctor _1 (+ default)
  - Reset/reuse helpers sub_57B68E (general), sub_57B69C (game), sub_57B72D (UDP)
  - CSendPacketConnect: searched, no call sites in export (definitions only)
  - Field writes: direct writer calls AND vtable-indirect writes (+32..+60),
    alias variables (vX = this+N / vX = vY), shared tails after LABEL_/goto.
Outputs analysis/c2s_packets.json, analysis/c2s_packets.csv,
        docs/03-client-to-server-packets.md, evidence/c2s-evidence.md
Primitive types were proved from vtable contents of CA.exe + impl bodies
(see evidence file); this script encodes that mapping.
"""
import csv, json, re, collections, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path.home() / "workspace/user/files/CA.exe_0_y06j.c"
if len(sys.argv) > 1:
    SRC = pathlib.Path(sys.argv[1])

# wrapper -> (vtable slot, impl VA, type label, fixed size or None)
PRIMITIVES = {
    "sub_695630": (32, "0x695FE0", "u8", 1),
    "sub_695650": (36, "0x696070", "u16", 2),
    "sub_695670": (40, "0x696100", "u32", 4),
    "sub_695690": (44, "0x696190", "u64", 8),
    "sub_6956C0": (48, "0x6979B0", "str_u16len", None),      # u16 len + bytes, cap 0x7FFF
    "sub_6956E0": (52, "0x697AD0", "str_keyed_u16len", None),# u16 len + key-transformed bytes
    "sub_695710": (56, "0x696210", "bytes_raw", None),       # ptr,len no prefix
    "sub_695740": (60, "0x6962A0", "cstr_obj", None),        # custom string obj; unused directly
}
SLOT2WRAP = {v[0]: k for k, v in PRIMITIVES.items()}
SENDS = {"sub_57B757": "send_tcp(57B757)", "sub_57B769": "send_tcp_alt(57B769)",
         "sub_57B792": "send_udp(57B792)", "sub_57B7A0": "send_udp_alt(57B7A0)",
         "sub_5D842A": "send_direct(5D842A)", "sub_5D8407": "send_direct_alt(5D8407)",
         "sub_5AA68F": "send_helper(5AA68F->vtable+96/queue)", "sub_5D8174": "send_throttled(5D8174,200ms)"}

# ctor/reset name -> (channel label, degree or 'argN', opcode arg index)
CTORS = {
    "CSendPacket::possible_ctor_or_dtor_2": ("general(ctor_2)", 2, 1),
    "CSendPacket::possible_ctor_or_dtor_3": ("game(ctor_3)", 2, 1),
    "CSendPacket::possible_ctor_or_dtor_1": ("general?(ctor_1,deg-arg)", "arg2", 1),
    "CSendPacketBase::possible_ctor_or_dtor_2": ("general?(base_direct)", "arg2", 1),
    "CSendPacketUDP::possible_ctor_or_dtor_1": ("udp", 0, 1),
    "CSendPacketConnect::possible_ctor_or_dtor_0": ("connect", 0, 1),
    "CSendPacketConnect::possible_ctor_or_dtor_1": ("connect", "arg2", 1),
    "sub_57B68E": ("general(reset_57B68E)", 2, 1),
    "sub_57B69C": ("game(reset_57B69C)", 2, 1),
    "sub_57B72D": ("udp(reset_57B72D)", 0, 1),
}
DEFAULT_CTORS = {"CSendPacket::possible_ctor_or_dtor", "CSendPacketUDP::possible_ctor_or_dtor",
                 "CSendPacketConnect::possible_ctor_or_dtor"}
# definition-internal lines to exclude (ctor bodies forwarding to base)
DEF_VAS = {"0057B5A4", "0057B5D0", "0057B5F4", "0057B628", "0057B65B", "0057B68E", "0057B69C",
           "0057B6AA", "0057B6D6", "0057B6FA", "0057B72D", "00695570", "00695CF0", "00695D70",
           "006958E0", "006968C0", "00696940"}

SEMANTIC_OVERRIDES = {
    ("game(ctor_3)", 146): ("PTimebombClient (RTTI-proved name); u8 subcommand 1..6: "
        "1/2/4=no payload (timeout/state notices), 3=+u8, 5=+u32, 6=+str(log msg). "
        "Callers in CTimebomb* state classes.", "proved(name+subcmd)/inferred(meaning)"),
    ("game(ctor_3)", 113): ("Movement/position sync candidate: u8 packed flags/direction "
        "(low nibble kept, high nibble = variant 0x0..0xF), then u16,u16 coordinates, "
        "often u32 tick/time and loop of u32. Many call sites in game-object code.", "inferred-medium"),
    ("game(ctor_3)", 109): ("Position-related candidate: u16, u8, u8, u16 pattern near tile/coordinate code.", "inferred-low"),
    ("game(reset_57B69C)", 119): ("Script-object member packet (this+108): first u16 subcommand 0..4 with "
        "variant payloads (u16/u32/u16 x/40/u16 y/40 combos); position/state report candidate.", "inferred-low"),
    ("game(reset_57B69C)", 309): ("Shop/Nexon-pass related: payload written indirectly by helper sub_58B871 "
        "(vtable+48 str, +40 u32, +40 u32 @L355197), not visible at construction site.", "inferred-medium"),
    ("game(reset_57B69C)", 270): ("Shop related: payload partly via helper sub_58B130 (u32,u32 @L354773) "
        "plus conditional u32 / helper sub_58C84B str @L356150.", "inferred-medium"),
    ("udp", 2): ("UDP packet, degree 0 (plain BE). See site fields.", "unknown"),
    ("udp", 4): ("UDP packet, degree 0 (plain BE). See site fields.", "unknown"),
    ("udp(reset_57B72D)", 0): ("UDP movement/state candidate: u8 xor-obfuscated id/flags, bytes_raw[4] packed pos, u8 seq (shared tail).", "inferred-low"),
    ("udp(reset_57B72D)", 1): ("UDP movement/state candidate: u8,u8,u8,u8,u16,u16,u8,u8 + u8 seq (shared tail).", "inferred-low"),
    ("udp(reset_57B72D)", 3): ("UDP movement/state candidate: u8, bytes_raw[4], bytes_raw[16], u8,u8 + u8 seq (shared tail).", "inferred-low"),
}

def split_args(s):
    out, d, cur, instr = [], 0, "", False
    for ch in s:
        if ch == '"': instr = not instr
        if not instr:
            if ch in "([": d += 1
            elif ch in ")]": d -= 1
            elif ch == "," and d == 0:
                out.append(cur.strip()); cur = ""; continue
        cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

def norm_var(v):
    v = v.strip()
    v = re.sub(r"^\((?:unsigned int|int|_DWORD|void) \*\)\s*", "", v)
    v = re.sub(r"^\((?:int|unsigned int)\)\s*", "", v)
    v = v.lstrip("&").strip()
    v = re.sub(r"\s+", "", v)
    return v

def parse_int(s):
    s = s.strip().rstrip("uUlL")
    try: return int(s, 0)
    except ValueError: return None

lines = SRC.read_text(errors="replace").splitlines()

# ---- parse functions ----
funcs, cur = [], None
for i, l in enumerate(lines, 1):
    m = re.match(r"//----- \(([0-9A-F]+)\)", l)
    if m:
        if cur: cur["end"] = i - 1; funcs.append(cur)
        cur = {"va": m.group(1), "start": i}
if cur: cur["end"] = len(lines); funcs.append(cur)
for f in funcs:
    f["sig"], f["sigline"], f["comment"] = "", f["start"], ""
    for j in range(f["start"] + 1, min(f["start"] + 10, f["end"] + 1)):
        if lines[j - 1].startswith("// [PyClassInformer]"):
            f["comment"] = lines[j - 1]
        elif lines[j - 1].strip() and not lines[j - 1].startswith("//"):
            # signature may wrap: join until '{' or ';'
            sig, k = lines[j - 1].strip(), j
            while "{" not in sig and not sig.endswith(";") and k < f["end"]:
                k += 1; sig += " " + lines[k - 1].strip()
            f["sig"], f["sigline"] = sig, j
            break
    m = re.search(r"(?:of|method of) ([A-Za-z_][\w:<> ,]*) \(", f["comment"])
    f["rtti_class"] = m.group(1).strip() if m else ""
    m2 = re.search(r"([A-Za-z_]\w*)::\w+\s*\(", f["sig"])
    f["caller_class"] = f["rtti_class"] or (m2.group(1) if m2 else "")

CTOR_RE = re.compile(r"((?:CSendPacket\w*)::possible_ctor_or_dtor(?:_\d)?|sub_57B68E|sub_57B69C|sub_57B72D)\s*\((.*)\)\s*;?\s*$", re.S)
WRITER_RE = re.compile(r"(?:CSendPacket\w*)::(sub_695630|sub_695650|sub_695670|sub_695690|sub_6956C0|sub_6956E0|sub_695710|sub_695740)\s*\((.*)\)\s*;?\s*$", re.S)
SEND_RE = re.compile(r"\b(sub_57B757|sub_57B769|sub_57B792|sub_57B7A0|sub_5D842A|sub_5D8407|sub_5AA68F|sub_5D8174)\s*\((.*)\)\s*;?\s*$", re.S)
DTOR_RE = re.compile(r"(?:CSendPacket\w*)::possible_ctor_or_dtor_0\s*\((.*)\)")
VTABLE_RE = re.compile(r"\+ (32|36|40|44|48|52|56|60|96|100)\)\)\s*\((.*)\)\s*;?\s*$", re.S)
ASSIGN_RE = re.compile(r"^\s*([A-Za-z_]\w*)\s*=\s*(?:\([^)]*\)\s*)?(&?[A-Za-z_]\w*(?:\s*\+\s*\d+)?)\s*;")
STR_RE = re.compile(r'"((?:[^"\\]|\\.){2,80})"')
CTRL_RE = re.compile(r"^\s*(if|else if|else|for|while|do|switch)\b")

sites, orphan_writes = [], []
for f in funcs:
    if f["va"] in DEF_VAS:
        continue
    # alias union-find from simple assignments in this function
    parent = {}
    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb: parent[rb] = ra
    for ln in range(f["sigline"], f["end"] + 1):
        m = ASSIGN_RE.match(lines[ln - 1])
        if m:
            union(norm_var(m.group(1)), norm_var(m.group(2)))
    # statements: join lines until ';' (brace/control lines handled separately)
    active = []          # sites in this function, in order
    block_stack = []     # control headers
    pending_ctrl = None
    stmt, stmt_start = "", None
    def context_flags():
        hdrs = [h for h in block_stack if h]
        return {
            "in_loop": any(re.match(r"(for|while|do)\b", h) for h in hdrs),
            "in_cond": any(re.match(r"(if|else|switch)\b", h) for h in hdrs),
            "block_headers": hdrs[-3:],
        }
    def find_site(var):
        nv = norm_var(var)
        for s in reversed(active):
            if norm_var(s["var"]) == nv or find(norm_var(s["var"])) == find(nv):
                return s
        return None
    def handle(stmt, ln):
        s = stmt.strip()
        if not s or "__thiscall" in s and "(" in s and s.endswith("{"):
            return
        m = CTOR_RE.search(s)
        if m and (m.group(1) in CTORS or m.group(1) in DEFAULT_CTORS):
            name, args = m.group(1), split_args(m.group(2))
            if name in DEFAULT_CTORS:
                channel, degree, opcode, opcode_raw = "default(no-opcode)", None, None, ""
            else:
                channel, degree, oi = CTORS[name]
                opcode_raw = args[oi] if len(args) > oi else ""
                opcode = parse_int(opcode_raw)
                if opcode is None and re.fullmatch(r"[A-Za-z_]\w*", opcode_raw or ""):
                    for bl in range(ln - 1, f["sigline"], -1):  # nearest preceding assignment
                        mm = re.search(rf"\b{re.escape(opcode_raw)}\s*=\s*(-?\d+)\s*;", lines[bl - 1])
                        if mm:
                            opcode = int(mm.group(1)); opcode_raw += f" (={opcode} @L{bl})"; break
                if degree == "arg2":
                    degree = parse_int(args[2]) if len(args) > 2 else None
            site = {"opcode": opcode, "opcode_raw": opcode_raw, "ctor": name, "channel": channel,
                    "degree": degree, "var": args[0] if args else "", "line": ln,
                    "caller_va": "0x" + f["va"], "caller_sig": f["sig"],
                    "caller_class": f["caller_class"], "rtti_comment": f["comment"][:300],
                    "writes": [], "sends": [], "other_calls": [], "dtor_line": None,
                    "context": context_flags(), "raw": s[:240]}
            # nearby strings +-30 lines
            strs = []
            for bl in range(max(f["start"], ln - 30), min(f["end"], ln + 30) + 1):
                for sm in STR_RE.finditer(lines[bl - 1]):
                    if sm.group(1) not in strs: strs.append(sm.group(1))
            site["nearby_strings"] = strs[:8]
            sites.append(site); active.append(site); return
        m = WRITER_RE.search(s)
        if m:
            args = split_args(m.group(2))
            site = find_site(args[0]) if args else None
            w = {"line": ln, "primitive": m.group(1), "type": PRIMITIVES[m.group(1)][2],
                 "args": args[1:], "via": "direct", **context_flags(), "raw": s[:240]}
            if site: site["writes"].append(w)
            else: orphan_writes.append({"line": ln, "caller_va": "0x" + f["va"], "raw": s[:200]})
            return
        if "__thiscall" in s:
            m = VTABLE_RE.search(s)
            if m:
                slot, args = int(m.group(1)), split_args(m.group(2))
                if args:
                    site = find_site(args[0])
                    if site:
                        if slot in SLOT2WRAP:
                            wrap = SLOT2WRAP[slot]
                            site["writes"].append({"line": ln, "primitive": wrap,
                                "type": PRIMITIVES[wrap][2], "args": args[1:],
                                "via": f"vtable+{slot}", **context_flags(), "raw": s[:240]})
                        else:
                            site["sends"].append({"line": ln, "kind": f"vtable+{slot} send",
                                                  "args": args, "raw": s[:200]})
                        return
        m = re.search(r"\b(sub_57B757|sub_57B769|sub_57B792|sub_57B7A0|sub_5D842A|sub_5D8407|sub_5AA68F|sub_5D8174)\s*\(", s)
        if m:
            # balanced-paren arg extraction (send may sit inside if(...) condition)
            i, d, instr = m.end(), 1, False
            while i < len(s) and d:
                if s[i] == '"': instr = not instr
                elif not instr and s[i] == "(": d += 1
                elif not instr and s[i] == ")": d -= 1
                i += 1
            args = split_args(s[m.end():i - 1])
            for a in args:
                site = find_site(a)
                if site:
                    site["sends"].append({"line": ln, "kind": SENDS[m.group(1)], "args": args, "raw": s[:200]})
                    return
        m = DTOR_RE.search(s)
        if m:
            site = find_site(split_args(m.group(1))[0])
            if site: site["dtor_line"] = ln
            return
        # escape: packet var passed to some other call
        if "(" in s and active:
            for site in reversed(active):
                nv = norm_var(site["var"])
                if re.search(rf"(?<![\w]){re.escape(nv)}(?![\w])", s.replace(" ", "")) or \
                   re.search(rf"\b{re.escape(nv)}\b", s):
                    if len(site["other_calls"]) < 6:
                        site["other_calls"].append({"line": ln, "raw": s[:200]})
                    break
    for ln in range(f["sigline"] + 1, f["end"] + 1):
        raw = lines[ln - 1]
        stripped = raw.strip()
        if stmt_start is None and CTRL_RE.match(raw) and ";" not in raw:
            pending_ctrl = stripped[:160]
            if re.search(r"sub_(57B757|57B769|57B792|5D842A|5D8407|5AA68F|5D8174|695630|695650|695670|6956C0|6956E0|695710)\b|possible_ctor_or_dtor", raw):
                handle(raw, ln)  # e.g. if (sub_5D8174(sock, pkt) != 0)
        # brace tracking (outside strings, approx)
        code = STR_RE.sub('""', raw)
        for ch in code:
            if ch == "{":
                block_stack.append(pending_ctrl); pending_ctrl = None
            elif ch == "}":
                if block_stack: block_stack.pop()
        if stmt_start is None:
            if not stripped or stripped in ("{", "}") or stripped.startswith("//") or stripped.startswith("LABEL_") \
               or (CTRL_RE.match(raw) and ";" not in raw) or stripped.endswith("{"):
                if stripped.startswith("LABEL_"):
                    for s in active: s.setdefault("labels_after", []).append(ln)
                continue
            stmt, stmt_start = raw, ln
        else:
            stmt += " " + stripped
        if ";" in raw or (stripped.endswith("{") and stmt_start == ln):
            if ";" in raw:
                handle(stmt, stmt_start)
            stmt, stmt_start = "", None

# shared-tail flag: write after a LABEL_ that follows >=2 sites of same var in same function
by_func_var = collections.defaultdict(list)
for s in sites: by_func_var[(s["caller_va"], norm_var(s["var"]))].append(s)
for s in sites:
    s["pattern"] = ",".join(w["type"] + ("*" if w["in_loop"] else "") + ("?" if w["in_cond"] else "")
                            for w in s["writes"]) or "(no writes)"
    fixed = [PRIMITIVES[w["primitive"]][3] for w in s["writes"]]
    s["fixed_payload_bytes"] = (2 + sum(fixed)) if all(x is not None for x in fixed) and not any(
        w["in_loop"] or w["in_cond"] for w in s["writes"]) else None
    s["write_sequence"] = "; ".join(f"{w['type']}({', '.join(w['args'])})@L{w['line']}" for w in s["writes"])

real = [s for s in sites if s["channel"] != "default(no-opcode)"]
defaults = [s for s in sites if s["channel"] == "default(no-opcode)"]
summary = {
    "source": str(SRC), "total_sites_with_opcode": len(real),
    "default_ctor_sites_no_opcode": len(defaults),
    "by_ctor": dict(collections.Counter(s["ctor"] for s in sites)),
    "by_channel": dict(collections.Counter(s["channel"] for s in real)),
    "unique_channel_opcode": len({(s["channel"], s["opcode"]) for s in real}),
    "unique_opcode_values": sorted({s["opcode"] for s in real if s["opcode"] is not None}),
    "orphan_writes": orphan_writes,
    "sites_without_send": [s["line"] for s in real if not s["sends"]],
    "connect_call_sites": sum(1 for s in sites if "Connect" in s["ctor"]),
}
(ROOT / "analysis").mkdir(parents=True, exist_ok=True)
(ROOT / "analysis/c2s_packets.json").write_text(json.dumps(
    {"summary": summary, "primitives": {k: {"vtable_slot": v[0], "impl_va": v[1], "type": v[2],
     "fixed_size": v[3]} for k, v in PRIMITIVES.items()}, "sites": sites}, indent=1, ensure_ascii=False))
with open(ROOT / "analysis/c2s_packets.csv", "w", newline="") as fh:
    wtr = csv.writer(fh)
    wtr.writerow(["opcode", "channel", "ctor", "degree", "caller_va", "line", "caller_class",
                  "caller_sig", "var", "pattern", "fixed_payload_bytes", "write_sequence_raw",
                  "sends", "nearby_strings"])
    for s in sorted(sites, key=lambda x: (x["channel"], x["opcode"] is None, x["opcode"] or 0, x["line"])):
        wtr.writerow([s["opcode"], s["channel"], s["ctor"], s["degree"], s["caller_va"], s["line"],
                      s["caller_class"], s["caller_sig"], s["var"], s["pattern"],
                      s["fixed_payload_bytes"], s["write_sequence"],
                      "; ".join(x["kind"] + "@L" + str(x["line"]) for x in s["sends"]),
                      " | ".join(s["nearby_strings"])])

# ---- docs ----
groups = collections.defaultdict(list)
for s in real: groups[(s["channel"], s["opcode"])].append(s)
chan_order = ["general(ctor_2)", "general?(ctor_1,deg-arg)", "general?(base_direct)",
              "general(reset_57B68E)", "game(ctor_3)", "game(reset_57B69C)", "udp", "udp(reset_57B72D)", "connect"]
def esc(t): return str(t).replace("|", "\\|").replace("\n", " ")
out = []
out.append("# 03 Client→Server Packets (CSendPacket family)\n")
out.append("來源：`CA.exe_0_y06j.c`（Hex-Rays）+ `CA.exe` vtable 實讀。由 `scripts/extract_c2s.py` 程式化萃取產生，可重跑。")
out.append("`proved` = 由實作/vtable/RTTI 直接證明；`inferred` = 由呼叫脈絡推論；`unknown` = 未解。行號為 C 匯出行號，VA 為呼叫者函式 VA。\n")
out.append("## 覆蓋總覽\n")
out.append(f"- 有 opcode 的建構/重置 site：**{len(real)}**；default ctor（無 opcode，之後以 reset 重用或為成員物件）：{len(defaults)}。")
out.append(f"- 唯一 (channel, opcode)：**{summary['unique_channel_opcode']}**；opcode 值域 {min(summary['unique_opcode_values'])}..{max(summary['unique_opcode_values'])}。")
for k, v in sorted(summary["by_ctor"].items()): out.append(f"- `{k}`：{v} sites")
out.append("- `CSendPacketConnect`：匯出中**無任何呼叫點**（僅定義 L594843/L595792/L595806 與 vtable 0x7CE294）；proved 為未被此 client 直接使用或已 dead-code/inline 消失，unknown 其原本用途。")
out.append("- README 初始數字 49/238 含定義行本身；實際呼叫點 ctor_2=48、ctor_3=237（proved，本萃取）。另有 reset/base-direct/_1/UDP 等間接路徑，README 未計。")
out.append("- 變數 opcode：4 sites，皆可由同函式前置賦值解析（47@L133618、70@L158520/L158561、9@L318592）；無真正 runtime 變數 opcode（proved，限此匯出）。\n")
out.append("## Primitive 型別（proved）\n")
out.append("CSendPacket vtable 0x7BF714 / UDP 0x7BF784 / Base 0x7CE214 / Connect 0x7CE294 實讀 slot 對應；impl 皆為 **big-endian**，cipher degree（物件 +7 dword）1..3 時 XOR 混淆（u8^0x5A、u16^0xA569、u32^0x96CA5395、u64 低32^0x71B18589、bytes 逐 byte XOR，見 evidence），degree 0 為明文。ctor_2/ctor_3/reset_57B68E/57B69C degree=2；UDP degree=0。opcode 本身以 u16（sub_695650）寫入 payload 首 2 bytes。\n")
out.append("| writer | vtable slot | impl VA | 型別 | 說明 |")
out.append("|---|---|---|---|---|")
desc = {"u8": "1B", "u16": "2B BE", "u32": "4B BE", "u64": "8B BE（直接呼叫 0 sites）",
        "str_u16len": "u16 len + bytes；len>0x7FFF 時只寫 len=0；arg 為 string 物件",
        "str_keyed_u16len": "u16 len + 以 key 參數變換的 bytes（key 常見 0x11223344/0x44332211/0xAABBCCDD）",
        "bytes_raw": "ptr+len 原始 bytes，無長度前綴",
        "cstr_obj": "自訂 string 物件；degree!=0 時 u32 len+bytes，degree=0 只寫 bytes（直接呼叫 0 sites）"}
for k, v in PRIMITIVES.items():
    out.append(f"| `{k}` | +{v[0]} | {v[1]} | {v[2]} | {desc[v[2]]} |")
out.append("\n欄位 pattern 記號：`*`=迴圈內（heuristic 區塊追蹤）、`?`=條件區塊內；`fixed` = 含 opcode u16 的固定 payload 長度（僅全固定且無條件/迴圈時）。\n")
out.append("## Channel 判定（inferred）\n")
out.append("ctor_2（opcode 0..47）與 ctor_3（64..338）實作完全相同（皆 degree=2，L338423/L338433），差異僅在 C++ enum 型別 overload；依 opcode 值域與 PTimebombClient=enGameClientPacket/146 走 ctor_3，推論 ctor_2=general/login 類、ctor_3=game 類。reset_57B68E（opcode 16,40）↔general、reset_57B69C（68..314）↔game 同理。**未證明**對應不同 socket；send 皆經 sub_57B757→sub_5D842A(dword_92E2E8)。UDP 經 sub_57B792 另一路徑（proved 不同 send 函式）。\n")

for chan in chan_order:
    keys = sorted([k for k in groups if k[0] == chan], key=lambda k: (k[1] is None, k[1] or 0))
    if not keys: continue
    out.append(f"## Channel: {chan}\n")
    out.append("| opcode | sites | patterns | first-u8 consts | caller classes | 語意 (confidence) |")
    out.append("|---|---|---|---|---|---|")
    for k in keys:
        ss = groups[k]
        pats = collections.Counter(s["pattern"] for s in ss)
        firsts = sorted({s["writes"][0]["args"][0] for s in ss if s["writes"] and s["writes"][0]["type"] == "u8"
                         and parse_int(s["writes"][0]["args"][0] if s["writes"][0]["args"] else "") is not None})
        classes = sorted({s["caller_class"] for s in ss if s["caller_class"]})
        sem, conf = SEMANTIC_OVERRIDES.get(k, ("unknown（見下方呼叫脈絡）", "unknown"))
        out.append(f"| {k[1]} | {len(ss)} | {len(pats)} | {esc(', '.join(firsts))} | {esc(', '.join(classes[:4]))} | {esc(sem)} ({conf}) |")
    out.append("")
    for k in keys:
        ss = sorted(groups[k], key=lambda x: x["line"])
        sem, conf = SEMANTIC_OVERRIDES.get(k, ("unknown", "unknown"))
        out.append(f"### {chan} opcode {k[1]}（{len(ss)} sites）")
        out.append(f"- 語意：{sem}；信心：{conf}。")
        pats = collections.Counter(s["pattern"] for s in ss)
        out.append(f"- 欄位 pattern 一致性：{len(pats)} 種" + ("（一致）" if len(pats) == 1 else "（分支/變體，見下）") +
                   "：" + "；".join(f"`{p}`×{c}" for p, c in pats.most_common()))
        for s in ss:
            ws = "; ".join(f"{w['type']}({esc(', '.join(w['args']))})@L{w['line']}" +
                           ("*" if w["in_loop"] else "") + ("?" if w["in_cond"] else "") +
                           (f"[{w['via']}]" if w["via"] != "direct" else "") for w in s["writes"]) or "(no writes)"
            sends = "; ".join(f"{x['kind']}@L{x['line']}" for x in s["sends"]) or \
                    ("no direct send; other_calls=" + "; ".join(f"L{x['line']}:{esc(x['raw'][:90])}" for x in s["other_calls"][:2]))
            out.append(f"  - {s['caller_va']} L{s['line']} `{esc(s['caller_sig'][:110])}`"
                       + (f" class={esc(s['caller_class'])}" if s["caller_class"] else "")
                       + f" fixed={s['fixed_payload_bytes']} writes: {ws} | {sends}"
                       + (f" | strings: {esc(' / '.join(s['nearby_strings'][:3]))}" if s["nearby_strings"] else ""))
        out.append("")
out.append("## Default ctor sites（無 opcode）\n")
for s in defaults:
    out.append(f"- {s['caller_va']} L{s['line']} `{s['ctor']}({esc(s['var'])})` `{esc(s['caller_sig'][:110])}` — 成員/預建物件，之後以 reset 賦 opcode（inferred；逐站對應見 JSON other_calls）。")
out.append("\n## 方法限制與未解\n")
out.append("- 寫入歸屬以同函式變數名+簡單別名 union-find 追蹤；變數重用、goto 共享尾段（如 UDP opcode 0/1/3 共用 seq u8@L209093、113 多分支）可能使尾段寫入只歸到最後一個 site，需人工核對。")
out.append("- 條件/迴圈旗標為大括號區塊 heuristic，單行 if/else 與 goto 路徑不完全精確。")
out.append("- 經 helper 函式間接寫入（packet 以參數傳入）確實存在：opcode 309/270 經 sub_58B871/sub_58B130/sub_58C84B 以 vtable+40/+48 寫入（見該 opcode 語意欄），萃取器只記錄 other_calls，未自動展開 helper 內部寫入；其餘 site 未發現 orphan direct writer（除 base ctor 內部寫 opcode L595196/L595214）。")
out.append("- 無直接 send 歸屬的 site 僅 6 個：分支合併/共享尾段（game 75 L182156、UDP reset 3/1、game 113 L213250）、helper 封裝（309 L358030）、vtable+64 queue（general 27 L368617）；其餘 314 sites 皆有 send 證據（57B757×237、5AA68F helper×30、5D8174 throttled×26、vtable+100×8、5D842A×6、vtable+96×5、UDP 57B792×4；一 site 可多 send 記錄）。")
out.append("- 欄位語意多數 unknown：僅有 caller class/字串/pattern 脈絡，未與 Server→Client handler 或字串表交叉證明；channel↔socket 對應、framing/crypto 全貌屬其他子任務。")
out.append("- CSendPacketConnect 無呼叫點；其 opcode 空間 unknown。")
out.append("\n## Phase 3 語意修正（2026-12-16，詳見 docs/families/08..10）\n")
out.append("- send148 是 desync/NACK（subtype 0-7），不是 ack；recv148 是 game result，同號不同義。")
out.append("- send73 是 character count + grade list，不是 exchange、不是 subtype；recv73 才是 exchange ask/result subtype 0-9。")
out.append("- send113 variant 版面與 recv144 不對稱（server 剝除/轉換/補欄）；send 未觀測 variant 5/8/10/13 為 server-originated 候選。")
out.append("- Timebomb send146 subtype 1-6（3 無 caller）；general channel 經全掃裁決為本 build 不存在（docs/families/10），小號組與 game 組同一 framing/degree。")
out.append("- UDP2 packed byte = (owner_player_slot<<4)|(ghost_index&0xF)，objdump 已核對非誤譯。")
(ROOT / "docs").mkdir(parents=True, exist_ok=True)
(ROOT / "docs/03-client-to-server-packets.md").write_text("\n".join(out) + "\n")

ev = f"""# C2S Evidence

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
- {json.dumps(summary, ensure_ascii=False)}
- Orphan writer（無法歸屬 site）：僅 base ctor 內部寫 opcode 兩處，見 summary.orphan_writes（若有）。
- 無直接 send 的 site 列於 summary.sites_without_send；多為 helper/vtable 間接 send，raw 證據在 JSON other_calls/sends。

## 限制
同 docs/03「方法限制與未解」：別名 union-find、goto 共享尾段、區塊 heuristic、語意多 unknown、
channel↔socket 未證明、Connect opcode 空間 unknown。
"""
(ROOT / "evidence").mkdir(parents=True, exist_ok=True)
(ROOT / "evidence/c2s-evidence.md").write_text(ev)
print(json.dumps(summary, indent=1, ensure_ascii=False))
