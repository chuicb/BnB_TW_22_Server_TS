#!/usr/bin/env python3
"""
BnB CA.exe Server->Client packet extraction.

Sources (read-only):
  ~/workspace/user/files/CA.exe          (PE, for vtable slot resolution)
  ~/workspace/user/files/CA.exe_0_y06j.c  (Hex-Rays export)

Outputs:
  analysis/s2c_packets.json / .csv   one row per (channel, handler, opcode)
  docs/04-server-to-client-packets.md
  evidence/s2c-evidence.md

Method (all proved from code, see evidence file):
  * CMainWnd::sub_5AF822 (vtable+160) is the TCP entry: it first tries
    CPacketDispatcher<enGeneralServerPacket> (singleton dword_974D98,
    sub_5AF7F0), then CPacketDispatcher<enGameServerPacket>
    (singleton dword_92E708, sub_5AF7BE), then the current stage's
    virtual slot +184 with the read cursor reset to 0.
  * A typed dispatcher only succeeds when its CPacketFactory creator
    array has an entry for the u16 opcode.  In this binary the only
    creators are PUserInfoResult=70 and PTimebombServer=183
    (creator slot globals 0x92E828 / 0x92E9EC == array base 0x92E710
    + opcode*4).  The enGeneralServerPacket creator array
    (0x975868) has no creator registration at all, so that dispatcher
    always falls through in this build (proved by absence of any
    CPacketCreatorImpl<*,enGeneralServerPacket,*> RTTI / registration;
    see evidence).
  * Therefore the bulk of S2C opcodes are handled by per-stage
    slot+184 switch / if-chain handlers, chained to base-class
    handlers (cursor reset, base call) for unhandled opcodes.
  * UDP received packets go CMainWnd slot+164 -> stage slot+232.
  * Connect-channel received packet is parsed only during the
    connect handshake (sub_5D86DD).

The extractor parses each stage handler's opcode dispatch
(switch cases and the compiler's subtract-and-compare if-chains),
then, for every opcode segment, collects the read-primitive
sequence, expanding delegated sub-functions that receive the packet
cursor (bounded: depth<=4, packet-argument filter, opcode-dispatcher
skip, per-segment budget; virtual slot calls resolved through the
stage vtable near the handler), plus strings, reply-packet
constructions and notable calls.  Delegated reads are interleaved
at the call site; reads inside loops carry loop_hint in the JSON
(the sequence lists each primitive once per source line).
Semantics are *inferred* labels derived from those strings/calls and
are marked as such; structure/read order is proved.
"""
import csv
import json
import re
import struct
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_C = Path.home() / "workspace/user/files/CA.exe_0_y06j.c"
SRC_PE = Path.home() / "workspace/user/files/CA.exe"

# ---------------------------------------------------------------- PE
def load_pe():
    d = SRC_PE.read_bytes()
    pe = struct.unpack_from("<I", d, 0x3C)[0]
    nsec = struct.unpack_from("<H", d, pe + 6)[0]
    opt = struct.unpack_from("<H", d, pe + 20)[0]
    base = struct.unpack_from("<I", d, pe + 24 + 28)[0]
    secs = []
    off = pe + 24 + opt
    for _ in range(nsec):
        vs, va, rs, rp = struct.unpack_from("<IIII", d, off + 8)
        secs.append((va, vs, rp, rs))
        off += 40

    def r32(va):
        rva = va - base
        for sva, vs, rp, rs in secs:
            if sva <= rva < sva + rs:
                return struct.unpack_from("<I", d, rp + rva - sva)[0]
        return None

    return r32

# ---------------------------------------------------------------- C source
LINES = SRC_C.read_text(errors="ignore").splitlines()

FUNCS = {}          # va -> dict(start,end,name,cls)
_func_starts = []
for i, l in enumerate(LINES):
    m = re.match(r"//-+ \(([0-9A-Fa-f]{8})\)", l)
    if m:
        _func_starts.append((int(m.group(1), 16), i + 1))
_func_starts.sort(key=lambda x: x[1])
for idx, (va, ln) in enumerate(_func_starts):
    end = _func_starts[idx + 1][1] - 2 if idx + 1 < len(_func_starts) else len(LINES)
    sig = ""
    cls = ""
    for j in range(ln, min(ln + 4, len(LINES))):
        if "PyClassInformer" in LINES[j - 1]:
            m = re.search(r"(?:virtual method|possible constructor/destructor) of ([^(]+) \(", LINES[j - 1])
            if m:
                cls = m.group(1).strip()
        if "(" in LINES[j - 1] and "PyClassInformer" not in LINES[j - 1] and not LINES[j - 1].startswith("//"):
            sig = LINES[j - 1].strip()
            break
    FUNCS[va] = {"va": va, "start": ln, "end": end, "sig": sig, "cls": cls}

NAME2VA = {}
for va, f in FUNCS.items():
    m = re.search(r"\b(sub_[0-9A-Fa-f]{6})\s*\(", f["sig"])
    if m:
        NAME2VA.setdefault(m.group(1).lower(), va)
    m = re.search(r"\b(\w+::sub_[0-9A-Fa-f]{6})\s*\(", f["sig"])
    if m:
        NAME2VA.setdefault(m.group(1).lower(), va)

def func_body(va):
    f = FUNCS[va]
    return LINES[f["start"] - 1:f["end"]]

def va_str(va):
    return f"0x{va:08X}" if va else ""

# vftables from guessed-type comments: class -> {addrs}
VTABLES = defaultdict(set)
for l in LINES:
    m = re.search(r"// ([0-9A-Fa-f]+): using guessed type void \*(.+?)::`vftable'", l)
    if m:
        VTABLES[m.group(2)].add(int(m.group(1), 16))
# CChatStage primary vtable is named vtable__CChatStage (0x7B27AC, line 157894)
VTABLES["CChatStage"] = {0x7B27AC}

R32 = load_pe()

STAGES = [
    "CStage", "CTitleStage", "CCreditStage", "CChatStage", "CSessionStage",
    "CSlotStage", "CChattingStage", "CLobbyStage", "CLobbyStageGuild",
    "CPrepareStage", "CPrepareStageGuild", "CPrepareStagePractice",
    "CGameStage", "CExchangeStage", "CShopStageNew", "CUserMarketStage",
    "CLoginStage", "CLoginStageChina", "CSelectServerStage",
]

def primary_vtable(cls):
    # Primary vtable is the highest-addressed vftable of the class group;
    # secondary (handler/other base) vtables precede it.  Verified by
    # slot+184 landing on a packet-switch function for every stage.
    return max(VTABLES[cls])

def secondary_vtable(cls):
    vs = sorted(VTABLES[cls])
    return vs[0] if len(vs) > 1 else None

# ---------------------------------------------------------------- read primitives
# name -> (type label, size bytes or None)
READS = {
    "sub_6974B0": ("u8", 1), "sub_697510": ("u16", 2),
    "sub_697580": ("u32", 4), "sub_6975E0": ("u64", 8),
    "sub_697640": ("bytes", None), "sub_697660": ("bytes_compressed", None),
    "sub_697680": ("u16[8]", 16), "sub_6976F0": ("u16[6]+u32", 16),
    "sub_698270": ("string", None), "sub_698290": ("string", None),
    # Connect-channel variants (CReceivedPacketConnect)
    "sub_6977E0": ("u8", 1), "sub_697840": ("u16", 2),
    "sub_6978B0": ("u32", 4), "sub_697910": ("u64", 8),
    "sub_698330": ("string", None), "sub_698350": ("string", None),
    # typed-packet deserialise helpers
    "sub_436747": ("bytes", None), "sub_43672B": ("string", None),
}
READ_RE = re.compile(r"\b(" + "|".join(READS) + r")\s*\(([^;]*?)\)\s*(?:;|,|\)|\]|&&|\|\||==|!=|<|>)")
CALL_RE = re.compile(r"\b((?:\w+::)?sub_[0-9A-Fa-f]{6})\s*\(")
STRING_RE = re.compile(r'"((?:[^"\\]|\\.){2,80})"')
SEND_RE = re.compile(r"CSendPacket::possible_ctor_or_dtor_(\d)\([^,]+,\s*(-?\d+)\)")
SENDUDP_RE = re.compile(r"CSendPacketUDP::\w+\([^,]+,\s*(-?\d+)\)")
SENDCONN_RE = re.compile(r"CSendPacketBase::possible_ctor_or_dtor_2\([^,]+,\s*(-?\d+),\s*(\d+)u?\)")

def extract_reads(lines, base_line):
    """Read-primitive occurrences in order: (line, type, expr)."""
    out = []
    for i, l in enumerate(lines):
        for m in re.finditer(r"\b(" + "|".join(READS) + r")\s*\(", l):
            name = m.group(1)
            typ, size = READS[name]
            detail = typ
            if name in ("sub_697640", "sub_436747"):
                # bytes(dst, n) / bytes(this, dst, n)
                args = l[m.end():]
                mm = re.search(r",\s*([0-9]+u?|0x[0-9A-Fa-f]+u?)\s*\)", args)
                if mm:
                    detail = f"bytes[{mm.group(1).strip()}]"
            # loop_hint: read is (probably) executed repeatedly; the
            # sequence records the primitive once per source line, so
            # loop-carried reads need this marker to not be read as a
            # single fixed field.  Heuristic only (for/while/do within
            # the 3 preceding non-empty lines).
            prev = [x.strip() for x in lines[max(0, i - 4):i] if x.strip()][-3:]
            loop_hint = any(re.match(r"(for|while|do)\b", x) for x in prev)
            out.append({"line": base_line + i, "prim": name, "type": detail,
                        "size": size, "expr": l.strip()[:160],
                        "loop_hint": loop_hint})
    return out

def extract_calls(lines):
    calls = []
    for l in lines:
        for m in CALL_RE.finditer(l):
            calls.append(m.group(1))
    return calls

def extract_strings(lines):
    out = []
    for l in lines:
        for m in STRING_RE.finditer(l):
            s = m.group(1)
            if not re.fullmatch(r"[%0-9\.\-\+ #\*lhudxXfFeEgGaAcspn\\]+", s):
                out.append(s)
    return out

def extract_sends(lines):
    out = []
    for l in lines:
        for m in SEND_RE.finditer(l):
            out.append(f"CSendPacket_v{m.group(1)}({m.group(2)})")
        for m in SENDUDP_RE.finditer(l):
            out.append(f"CSendPacketUDP({m.group(1)})")
        for m in SENDCONN_RE.finditer(l):
            out.append(f"CSendPacketConnect({m.group(1)},deg{m.group(2)})")
    return out

# Does a function read from a packet (directly or via a delegate)?
# Bounded DFS (depth<=6).  The previous version cached a provisional
# False before recursing and cached depth-truncated results, so a
# function first reached deep in one chain stayed "not a reader" for
# every later segment (order-dependent delegate misses).  Now only
# results computed without cycle/depth truncation are cached.
_reads_packet_cache = {}
def _reads_packet_dfs(va, depth, visiting):
    """Return (hit, truncated)."""
    if va in _reads_packet_cache:
        return _reads_packet_cache[va], False
    if va not in FUNCS:
        return False, False
    if va in visiting or depth > 6:
        return False, True
    body = func_body(va)
    if any(r in l for l in body for r in READS):
        _reads_packet_cache[va] = True
        return True, False
    visiting = visiting | {va}
    truncated = False
    for c in extract_calls(body):
        if c in READS:
            continue
        tva = NAME2VA.get(c.lower())
        if tva and tva != va:
            hit, trunc = _reads_packet_dfs(tva, depth + 1, visiting)
            truncated = truncated or trunc
            if hit:
                if not truncated:
                    _reads_packet_cache[va] = True
                return True, truncated
    if not truncated:
        _reads_packet_cache[va] = False
    return False, truncated

def function_reads_packet(va):
    return _reads_packet_dfs(va, 0, frozenset())[0]

# Re-dispatch skip: a call that re-offers the whole packet to another
# handler must not be followed as a delegate, or every opcode that
# handler handles aggregates into this row (the old extractor's
# opcode-32 row had 45 reads from the CStage-tail secondary
# handlers).  Two proved shapes: the target is a known stage/
# secondary handler entry (HANDLER_VAS, filled in main), or the call
# is preceded by a cursor reset (packet[7] = 0) and the target itself
# dispatches on a u16 (>=2 branches).  A plain sub-dispatcher on a
# u16 *subtype* field (cursor already past the opcode, no reset) is
# a legitimate delegate and is followed.
HANDLER_VAS = set()
_dispatcher_cache = {}
def is_dispatcher(va):
    if va not in _dispatcher_cache:
        try:
            segs, _lines, _base = parse_dispatch(va)
            ops = {seg["opcode"] for seg in segs if seg["opcode"] is not None}
            _dispatcher_cache[va] = len(ops) >= 2
        except Exception:
            _dispatcher_cache[va] = False
    return _dispatcher_cache[va]

def _preceded_by_cursor_reset(lines, i):
    prev = [x.strip() for x in lines[max(0, i - 4):i] if x.strip()][-3:]
    return any(re.search(r"\[7\] = 0;", x) for x in prev)

def _sig_param_vars(va):
    """Formal-parameter names of a function (packet is usually one of
    them; IDA names vary: i, a2, n8, ...).  Excludes `this`."""
    sig = FUNCS.get(va, {}).get("sig", "")
    m = re.search(r"\((.*)\)\s*$", sig)
    if not m:
        return set()
    names = set(re.findall(r"\b(a\d+|i|n\d+|packet)\b", m.group(1)))
    return names

MAX_DELEGATE_DEPTH = 4        # segment -> d1 -> d2 -> d3 -> d4
MAX_DELEGATE_EXPANSIONS = 32  # per top-level segment, anti-blowup
_PACKET_FALLBACK_VARS = {"i", "a1", "a2", "a3"}

def _packet_vars(lines):
    """Variables used as the packet argument of a read primitive in
    these lines, plus simple aliases (x = <packet var>;).  A delegate
    call is only followed when it receives one of these variables:
    handlers pass the packet cursor explicitly (sub_X(this, i),
    sub_X(i), vtable slot (this, a2), member packet *(a1+108), ...),
    while unrelated reader calls in the same segment do not."""
    vars_ = set()
    for l in lines:
        for m in re.finditer(r"\b(?:" + "|".join(READS) + r")\s*\(([^,)]*)", l):
            vars_.update(re.findall(r"[A-Za-z_]\w*", m.group(1)))
    vars_ -= set(READS)
    changed = True
    while changed:
        changed = False
        for l in lines:
            m = re.match(r"\s*(\w+) = \(?([A-Za-z_]\w*)\)?;", l)
            if m and m.group(2) in vars_ and m.group(1) not in vars_:
                vars_.add(m.group(1))
                changed = True
    return vars_

def _call_args(lines, i, col):
    """Argument text of the call whose '(' is at/after col on line i,
    scanning forward with paren balancing (max 6 lines)."""
    text = "\n".join(lines[i:i + 6])
    j = text.find("(", col)
    if j < 0:
        return ""
    depth = 0
    for k in range(j, len(text)):
        if text[k] == "(":
            depth += 1
        elif text[k] == ")":
            depth -= 1
            if depth == 0:
                return text[j + 1:k]
    return text[j + 1:]

def expand_segment(lines, base_line, stage_cls, depth=0, seen=None,
                   _budget=None, packet_hint=None):
    """
    Collect reads/strings/sends/calls for a segment, expanding
    delegated calls that receive the packet cursor.

    Delegate following is bounded four ways: depth<=4 (the old
    depth<2 stopped one hop short of e.g. opcode 48's chain
    vtable+228 -> sub_4B1331 -> sub_4B71A3 -> sub_4B9CED ->
    sub_529E8D, leaving an empty read sequence), a per-segment
    expansion budget, a per-path cycle guard (the same delegate may
    still expand in sibling branches), and the packet-argument /
    dispatcher filters described above.  Delegated reads are
    interleaved at the call site instead of appended after all
    segment reads, so read_sequence preserves wire order.
    """
    seen = seen or set()          # VAs on the current delegate path
    if _budget is None:
        _budget = [MAX_DELEGATE_EXPANSIONS]
    strings = extract_strings(lines)
    sends = extract_sends(lines)
    calls = extract_calls(lines)
    delegated = []
    # events in source order: (line_idx, col, kind, payload)
    events = []
    for r in extract_reads(lines, base_line):
        events.append((r["line"] - base_line, 0, "read", r))
    # virtual slot calls: (*this + N)(this, packet) and cast variants
    virt = []
    virt_res = [
        re.compile(r"\(\*(?:\(_DWORD \*\)|\(int \*\)|\(void \*\*\)|_DWORD \*|int \*)?\s*(this|a1|a2|a3) \+ (\d+)\)\)\((?:this|a1|a2|a3),"),
        re.compile(r"\(\*\(int \(__thiscall \*\*\)\(int \*, int \*\)\)\(\*this \+ (\d+)\)\)"),
    ]
    for i, l in enumerate(lines):
        for rx in virt_res:
            for m in rx.finditer(l):
                slot = int(m.group(m.lastindex))
                virt.append((base_line + i, slot))
                events.append((i, m.start(), "virt",
                               (slot, l.rfind("(", m.start(), m.end()))))
        for m in CALL_RE.finditer(l):
            if m.group(1) not in READS:
                events.append((i, m.start(), "call", (m.group(1), m.end() - 1)))
    events.sort(key=lambda e: (e[0], e[1]))
    packet_vars = _packet_vars(lines)
    allowed = packet_vars | (packet_hint or set())
    if not packet_vars:
        # Wrapper with no direct reads: the packet formal may have
        # any IDA name, so also allow the common ones.
        allowed |= _PACKET_FALLBACK_VARS
    reads = []
    for i, _col, kind, payload in events:
        if kind == "read":
            reads.append(payload)
            continue
        if depth >= MAX_DELEGATE_DEPTH or _budget[0] <= 0:
            continue
        if kind == "call":
            c, col = payload
            va = NAME2VA.get(c.lower())
            label = c
        else:
            # Virtual slot resolution via the stage vtable is only
            # trustworthy near the handler (the object may not be the
            # stage deeper down); require the packet as an argument.
            if depth > 2 or not stage_cls or stage_cls not in VTABLES:
                continue
            slot, col = payload
            va = R32(primary_vtable(stage_cls) + slot)
            label = f"vtable+{slot}->{va_str(va)}"
            if not va or va not in FUNCS:
                continue
        if not va or va in seen or va in READS:
            continue
        args = _call_args(lines, i, col)
        if not (set(re.findall(r"[A-Za-z_]\w*", args)) & allowed):
            continue
        if not function_reads_packet(va):
            continue
        if va in HANDLER_VAS or (
                _preceded_by_cursor_reset(lines, i) and is_dispatcher(va)):
            # Record the re-dispatch so an empty read sequence is not
            # mistaken for a signal packet; the target has its own row.
            delegated.append({"call": label, "va": va_str(va),
                              "line": FUNCS[va]["start"],
                              "cls": FUNCS[va]["cls"],
                              "skipped": "redispatch"})
            continue
        _budget[0] -= 1
        sub = expand_segment(func_body(va), FUNCS[va]["start"], stage_cls,
                             depth + 1, seen | {va}, _budget,
                             packet_hint=_sig_param_vars(va))
        delegated.append({"call": label, "va": va_str(va),
                          "line": FUNCS[va]["start"],
                          "cls": FUNCS[va]["cls"]})
        reads.extend(sub["reads"])
        strings.extend(sub["strings"])
        sends.extend(sub["sends"])
        delegated.extend(sub["delegated"])
    return {"reads": reads, "strings": strings, "sends": sends,
            "calls": calls, "delegated": delegated, "virt": virt}

# ---------------------------------------------------------------- dispatch parsing
def parse_dispatch(va):
    """
    Return list of segments: {opcode|None, kind, cond_line, start, end}
    Handles switch/case and subtract-compare if-chains.
    Segment body = lines after the dispatch condition up to (but not
    including) the next dispatch point at any depth, the matching
    break/return handled by caller slicing; we slice to next segment
    start or function end, then trim trailing else/base-call tails in
    post-processing (recorded separately).
    """
    f = FUNCS[va]
    lines = func_body(va)
    base = f["start"]
    # opcode variable: first `X = (unsigned __int16)sub_697510(` or
    # `X = sub_697510(` ; also direct comparisons sub_697510(p)==N.
    env = {}   # var -> offset (var == opcode - offset)
    points = []  # (line_idx, opcode, kind)
    env_init_done = False
    depth = 0
    for i, l in enumerate(lines):
        s = l.strip()
        line_depth = depth
        depth += l.count("{") - l.count("}")
        m = re.search(r"\b(\w+) = .*sub_697510\([^)]*\)(?: - (\d+))?", s)
        if m and not env_init_done:
            env[m.group(1)] = int(m.group(2) or 0)
            env_init_done = True
            continue
        m = re.search(r"LOWORD\((\w+)\) = sub_697510\(", s)
        if m and not env_init_done:
            env[m.group(1)] = 0
            env_init_done = True
            continue
        m = re.search(r"--(\w+) (==|!=) 0", s)
        if m and m.group(1) in env:
            env[m.group(1)] += 1
            points.append((i, env[m.group(1)],
                           "if==0" if m.group(2) == "==" else "if!=0"))
            continue
        # derived: v = w - K ; v = w ; v = (unsigned __int16)w - K
        m = re.match(r"(\w+) = (?:\(unsigned __int16\))?(\w+)(?: - (\d+))?;$", s)
        if m and m.group(2) in env:
            env[m.group(1)] = env[m.group(2)] + int(m.group(3) or 0)
            continue
        m = re.match(r"(\w+) = \(unsigned __int16\)(\w+) - (\d+);$", s)
        if m and m.group(2) in env:
            env[m.group(1)] = env[m.group(2)] + int(m.group(3))
            continue
        m = re.match(r"(\w+) = (.+);$", s)
        if m and line_depth <= 1 and m.group(1) in env and m.group(2).strip() not in env \
                and not re.match(r"(?:\(unsigned __int16\))?\w+( - \d+)?$", m.group(2).strip()):
            del env[m.group(1)]
        # switch case
        m = re.match(r"case (\d+)u?:", s)
        if m:
            points.append((i, int(m.group(1)), "case"))
            continue
        if s.startswith("default:"):
            points.append((i, None, "default"))
            continue
        # direct: if ( sub_697510(x) == N ) / != N
        m = re.search(r"sub_697510\([^)]*\) (==|!=) (\d+)", s)
        if m:
            points.append((i, int(m.group(2)), "if==" if m.group(1) == "==" else "if!="))
            continue
        # var comparisons
        for var, off in list(env.items()):
            m = re.search(rf"\b{var} (==|!=) (\d+)u?\b", s)
            if m and ("if" in s or "while" in s):
                points.append((i, int(m.group(2)) + off,
                               "if==" if m.group(1) == "==" else "if!="))
                break
            m = re.search(rf"\(_WORD\){var} (==|!=) (\d+)", s)
            if m and "if" in s:
                points.append((i, int(m.group(2)) + off,
                               "if==" if m.group(1) == "==" else "if!="))
                break
            m = re.search(rf"\b{var} == nullptr\b", s)
            if m and "if" in s:
                points.append((i, off, "if==0"))
                break
    points = [pt for pt in points
              if not (pt[1] == 0 and pt[2] in ("if!=", "if!=0"))]
    # dedupe consecutive same opcode points (keep first)
    segs = []
    for idx, (i, op, kind) in enumerate(points):
        end = points[idx + 1][0] if idx + 1 < len(points) else len(lines)
        segs.append({"opcode": op, "kind": kind, "cond_idx": i,
                     "start_idx": i, "end_idx": end,
                     "cond_line": base + i, "cond": lines[i].strip()[:160]})
    return segs, lines, base

def _stmt_range(lines, i):
    """Range [s,e) of the statement/block starting at or after line i."""
    n = len(lines)
    while i < n and lines[i].strip() == "":
        i += 1
    if i >= n:
        return (i, i)
    if lines[i].strip() == "{":
        depth = 0
        j = i
        while j < n:
            depth += lines[j].count("{") - lines[j].count("}")
            j += 1
            if depth <= 0:
                break
        return (i, j)
    # single statement; if it is an if/for/while without braces, include
    # its controlled statement (and else) recursively
    s0 = lines[i].strip()
    if re.match(r"(if|for|while)\b", s0) and "{" not in s0:
        # condition may span lines until ')'
        j = i
        while j < n and ")" not in lines[j]:
            j += 1
        j += 1
        ts, te = _stmt_range(lines, j)
        k = te
        while k < n and lines[k].strip() == "":
            k += 1
        if k < n and lines[k].strip().startswith("else"):
            es, ee = _else_range(lines, k)
            return (i, ee)
        return (i, te)
    j = i
    depth = 0
    while j < n:
        depth += lines[j].count("(") - lines[j].count(")")
        j += 1
        if depth <= 0 and lines[j - 1].rstrip().endswith(";"):
            break
    return (i, j)

def _else_range(lines, i):
    """lines[i] starts with else; return range of else body."""
    s0 = lines[i].strip()
    if s0 == "else":
        return _stmt_range(lines, i + 1)
    if s0.startswith("else if"):
        return _stmt_range(lines, i)  # whole else-if statement
    # else { ... } on same line or else stmt;
    if "{" in s0:
        depth = 0
        j = i
        while j < len(lines):
            depth += lines[j].count("{") - lines[j].count("}")
            j += 1
            if depth <= 0 and j > i:
                break
        return (i, j)
    return (i, i + 1)

def segment_body(lines, seg):
    i = seg["start_idx"]
    kind = seg["kind"]
    if kind in ("case", "default"):
        body = lines[i:seg["end_idx"]]
        out = []
        for l in body:
            out.append(l)
            if l.strip() == "break;":
                break
        return out
    # if-style: condition line i (may span to closing paren)
    j = i
    while j < len(lines) and ")" not in lines[j].split("if", 1)[-1]:
        j += 1
    ts, te = _stmt_range(lines, j + 1)
    if kind in ("if==", "if==0"):
        return lines[ts:te]
    # if!= / if!=0 : handler is the else body, or code after a guard
    k = te
    while k < len(lines) and lines[k].strip() == "":
        k += 1
    if k < len(lines) and lines[k].strip().startswith("else"):
        es, ee = _else_range(lines, k)
        return lines[es:ee]
    then_txt = "\n".join(lines[ts:te])
    if re.search(r"\b(return|goto)\b", then_txt):
        # guard: following statement(s) handle this opcode
        gs, ge = _stmt_range(lines, te)
        return lines[gs:ge]
    return []

# ---------------------------------------------------------------- semantics (inferred)
KEYWORD_SEMANTICS = [
    (r"err|Error|Cant|Fail", "error/failure notice (inferred from string)"),
    (r"Chat|Whisper|Msg|Message", "chat/message (inferred)"),
    (r"Login|LogIn|Auth", "login/auth (inferred)"),
    (r"Lobby|Room|Channel", "lobby/room/channel (inferred)"),
    (r"Shop|Item|Buy|Sell|Cash|Lucci|Money", "shop/item/currency (inferred)"),
    (r"Guild", "guild (inferred)"),
    (r"Friend|Buddy", "friend list (inferred)"),
    (r"Avatar|Character|UserInfo|Player", "player/avatar info (inferred)"),
    (r"Game|Stage|Map|Bomb|Result|Win|Lose", "in-game state/result (inferred)"),
    (r"Quest|Mission", "quest/mission (inferred)"),
    (r"Rank|Score|Exp|Level", "rank/score/exp (inferred)"),
    (r"Notice|Announce|Event", "notice/event (inferred)"),
    (r"Ping|Time|Sync", "time/sync (inferred)"),
]

def infer_semantics(strings, delegated, cls):
    for s in strings:
        for pat, label in KEYWORD_SEMANTICS:
            if re.search(pat, s):
                return label, "inferred"
    if strings:
        return f"uses string(s): {', '.join(strings[:3])}", "inferred"
    if delegated:
        d = delegated[0]
        return f"delegated to {d['call']} ({d['cls'] or '?'})", "inferred"
    return "unknown", "unknown"

# ---------------------------------------------------------------- build rows
def handler_rows(channel, stage_cls, va):
    rows = []
    segs, lines, base = parse_dispatch(va)
    f = FUNCS[va]
    # base-class fallthrough target(s): calls to other known handlers
    for seg in segs:
        body = segment_body(lines, seg)
        exp = expand_segment(body, base + seg["start_idx"],
                             stage_cls.split("/")[0],
                             packet_hint=_sig_param_vars(va))
        # drop the initial opcode u16 read from the read sequence
        reads = [r for r in exp["reads"]
                 if not (r["prim"] == "sub_697510" and r["line"] == seg["cond_line"])]
        # first read in handler head (opcode) may appear in first segment
        if reads and reads[0]["prim"] == "sub_697510" and seg["opcode"] is not None \
                and reads[0]["line"] < seg["cond_line"]:
            reads = reads[1:]
        strings = sorted(set(exp["strings"]))
        sem, conf = infer_semantics(strings, exp["delegated"], stage_cls)
        conds = []
        for l in body:
            s = l.strip()
            if re.match(r"(if|else if|while|for|do)\b", s) and len(conds) < 6:
                conds.append(s[:140])
        rows.append({
            "channel": channel,
            "stage": stage_cls,
            "handler_va": va_str(va),
            "handler_line": f["start"],
            "opcode": seg["opcode"],
            "dispatch_kind": seg["kind"],
            "dispatch_line": seg["cond_line"],
            "dispatch_cond": seg["cond"],
            "segment_lines": f"{base + seg['start_idx']}-{base + seg['start_idx'] + len(body) - 1}",
            "reads": reads,
            "read_sequence": " ".join(r["type"] for r in reads),
            "strings": strings,
            "reply_packets": sorted(set(exp["sends"])),
            "delegated": exp["delegated"],
            "segment_calls": sorted(set(exp["calls"])),
            "conditions_loops": conds,
            "semantics": sem,
            "confidence": "proved(structure)" if seg["opcode"] is not None else "proved(default)",
            "semantics_confidence": conf,
        })
    return rows, segs

def main():
    all_rows = []
    handler_info = []
    tcp_handlers = {}   # va -> [stages]
    udp_handlers = {}
    for cls in STAGES:
        vt = primary_vtable(cls)
        tcp = R32(vt + 184)
        udp = R32(vt + 232)
        tcp_handlers.setdefault(tcp, []).append(cls)
        udp_handlers.setdefault(udp, []).append(cls)
        handler_info.append({"stage": cls, "vtable": va_str(vt),
                             "tcp_handler": va_str(tcp),
                             "tcp_line": FUNCS.get(tcp, {}).get("start"),
                             "udp_handler": va_str(udp),
                             "udp_line": FUNCS.get(udp, {}).get("start")})
    # Secondary unconditional handlers: cursor reset + call with packet,
    # discovered recursively from stage handlers (e.g. CStage tail calls
    # sub_5E3AC9/sub_549E03/sub_5447F0/sub_46C2AD/sub_5C279C).
    known = set(tcp_handlers) | set(udp_handlers)
    queue = list(tcp_handlers)
    secondary = {}
    while queue:
        hva = queue.pop()
        if hva not in FUNCS:
            continue
        body = func_body(hva)
        for i, l in enumerate(body):
            cand = []
            if re.search(r"\[7\] = 0;", l) and i + 1 < len(body):
                cand = [(m, True) for m in CALL_RE.finditer(body[i + 1])]
            else:
                cand = [(m, False) for m in CALL_RE.finditer(l)]
            for m, caller_reset in cand:
                tva = NAME2VA.get(m.group(1).lower())
                if not tva or tva in known or tva not in FUNCS:
                    continue
                tbody = func_body(tva)
                if "sub_697510" not in "\n".join(tbody):
                    continue
                self_reset = any(re.search(r"\[7\] = 0;", x) for x in tbody[:12])
                if caller_reset or self_reset:
                    known.add(tva)
                    secondary[tva] = f"via {va_str(hva)} L{FUNCS[hva]['start'] + i}"
                    queue.append(tva)
    HANDLER_VAS.update(tcp_handlers)
    HANDLER_VAS.update(udp_handlers)
    HANDLER_VAS.update(secondary)
    for va, stages in sorted(tcp_handlers.items()):
        rows, _ = handler_rows("tcp_stage", "/".join(stages), va)
        all_rows.extend(rows)
    for va, via in sorted(secondary.items()):
        rows, _ = handler_rows("tcp_secondary", via, va)
        all_rows.extend(rows)
    for va, stages in sorted(udp_handlers.items()):
        rows, _ = handler_rows("udp_stage", "/".join(stages), va)
        # UDP handlers without explicit opcode dispatch (CGameStage):
        if not rows:
            body = func_body(va)
            exp = expand_segment(body, FUNCS[va]["start"], stages[0])
            strings = sorted(set(exp["strings"]))
            sem, conf = infer_semantics(strings, exp["delegated"], stages[0])
            rows = [{
                "channel": "udp_stage", "stage": "/".join(stages),
                "handler_va": va_str(va), "handler_line": FUNCS[va]["start"],
                "opcode": None, "dispatch_kind": "whole-function",
                "dispatch_line": FUNCS[va]["start"], "dispatch_cond": FUNCS[va]["sig"],
                "segment_lines": f"{FUNCS[va]['start']}-{FUNCS[va]['end']}",
                "reads": exp["reads"],
                "read_sequence": " ".join(r["type"] for r in exp["reads"]),
                "strings": strings, "reply_packets": sorted(set(exp["sends"])),
                "delegated": exp["delegated"], "conditions_loops": [],
                "semantics": sem, "confidence": "unknown(opcode split inside)",
                "semantics_confidence": conf,
            }]
        all_rows.extend(rows)

    # ---- typed packets 70 / 183
    typed = [
        {"opcode": 70, "name": "PUserInfoResult", "deser_va": 0x4368BF,
         "creator_slot": "0x92E828", "register_line": 170612,
         "unregister_line": 170079, "thunk_va": 0x4B92F3},
        {"opcode": 183, "name": "PTimebombServer", "deser_va": 0x4379BA,
         "creator_slot": "0x92E9EC", "register_line": 237429,
         "unregister_line": 237355, "thunk_va": 0x509870},
    ]
    # PUserInfoResult handler slot+12 per stage (secondary vtable)
    userinfo_handlers = {}
    for cls in STAGES:
        sv = secondary_vtable(cls)
        if sv:
            hva = R32(sv + 12)
            userinfo_handlers.setdefault(hva, []).append(cls)
    for t in typed:
        body = func_body(t["deser_va"])
        exp = expand_segment(body, FUNCS[t["deser_va"]]["start"], None, seen={t["deser_va"]})
        all_rows.append({
            "channel": "tcp_typed_enGameServerPacket", "stage": t["name"],
            "handler_va": va_str(t["deser_va"]),
            "handler_line": FUNCS[t["deser_va"]]["start"],
            "opcode": t["opcode"], "dispatch_kind": "typed-factory+handler-map",
            "dispatch_line": t["register_line"],
            "dispatch_cond": f"sub_4BD4BA(dword_92E708,this,{t['opcode']},sub_{t['thunk_va']:06X}); creator slot {t['creator_slot']}",
            "segment_lines": f"{FUNCS[t['deser_va']]['start']}-{FUNCS[t['deser_va']]['end']}",
            "reads": exp["reads"],
            "read_sequence": " ".join(r["type"] for r in exp["reads"]),
            "strings": [], "reply_packets": [], "delegated": [],
            "conditions_loops": [l.strip()[:140] for l in body
                                 if re.match(r"\s*(if|while|for|do)\b", l)][:8],
            "semantics": ("user-info result (proved name)" if t["opcode"] == 70
                          else "timebomb server state (proved name)"),
            "confidence": "proved",
            "semantics_confidence": "proved(name)",
        })
    # per-stage PUserInfoResult OnPacket (slot+12) usage rows
    for hva, stages in sorted(userinfo_handlers.items(), key=lambda kv: kv[0] or 0):
        if not hva or hva not in FUNCS:
            continue
        body = func_body(hva)
        exp = expand_segment(body, FUNCS[hva]["start"], stages[0])
        strings = sorted(set(exp["strings"]))
        all_rows.append({
            "channel": "tcp_typed_enGameServerPacket", "stage": "/".join(stages),
            "handler_va": va_str(hva), "handler_line": FUNCS[hva]["start"],
            "opcode": 70, "dispatch_kind": "typed-handler slot+12 (usage)",
            "dispatch_line": FUNCS[hva]["start"], "dispatch_cond": FUNCS[hva]["sig"],
            "segment_lines": f"{FUNCS[hva]['start']}-{FUNCS[hva]['end']}",
            "reads": exp["reads"],
            "read_sequence": " ".join(r["type"] for r in exp["reads"]),
            "strings": strings, "reply_packets": sorted(set(exp["sends"])),
            "delegated": exp["delegated"], "conditions_loops": [],
            "semantics": "PUserInfoResult consumption in stage (inferred)",
            "confidence": "proved(handler)", "semantics_confidence": "inferred",
        })
    # timebomb handler slot+12 = 0x509765 (CTimebombComponent secondary 0x7B70AC)
    tb_hva = R32(0x7B70AC + 12)
    if tb_hva in FUNCS:
        body = func_body(tb_hva)
        exp = expand_segment(body, FUNCS[tb_hva]["start"], None)
        all_rows.append({
            "channel": "tcp_typed_enGameServerPacket", "stage": "CTimebombComponent",
            "handler_va": va_str(tb_hva), "handler_line": FUNCS[tb_hva]["start"],
            "opcode": 183, "dispatch_kind": "typed-handler slot+12 (usage)",
            "dispatch_line": FUNCS[tb_hva]["start"], "dispatch_cond": FUNCS[tb_hva]["sig"],
            "segment_lines": f"{FUNCS[tb_hva]['start']}-{FUNCS[tb_hva]['end']}",
            "reads": exp["reads"],
            "read_sequence": " ".join(r["type"] for r in exp["reads"]),
            "strings": sorted(set(exp["strings"])),
            "reply_packets": sorted(set(exp["sends"])),
            "delegated": exp["delegated"], "conditions_loops": [],
            "semantics": "PTimebombServer consumption (inferred)",
            "confidence": "proved(handler)", "semantics_confidence": "inferred",
        })

    # ---- Connect handshake received (sub_5D86DD)
    va = 0x5D86DD
    body = func_body(va)
    exp = expand_segment(body, FUNCS[va]["start"], None, seen={va})
    all_rows.append({
        "channel": "connect_handshake", "stage": "-",
        "handler_va": va_str(va), "handler_line": FUNCS[va]["start"],
        "opcode": None, "dispatch_kind": "first-byte==0",
        "dispatch_line": 426152, "dispatch_cond": "if ( sub_6977E0(a2) == 0 )",
        "segment_lines": f"{FUNCS[va]['start']}-{FUNCS[va]['end']}",
        "reads": exp["reads"],
        "read_sequence": " ".join(r["type"] for r in exp["reads"]),
        "strings": sorted(set(exp["strings"])),
        "reply_packets": sorted(set(exp["sends"])),
        "delegated": exp["delegated"],
        "conditions_loops": [l.strip()[:140] for l in body
                             if re.match(r"\s*(if|while|for)\b", l)][:8],
        "semantics": "connect-server handshake reply: result codes, cipher seed, server string (inferred)",
        "confidence": "proved(structure)", "semantics_confidence": "inferred",
    })

    dedup = {}
    for r in all_rows:
        if r["opcode"] is None:
            dedup[id(r)] = r
            continue
        k = (r["channel"], r["handler_va"], r["opcode"], r["stage"])
        if k not in dedup or len(r["reads"]) > len(dedup[k]["reads"]):
            dedup[k] = r
    all_rows = list(dedup.values())

    # ---- write outputs
    (ROOT / "analysis").mkdir(exist_ok=True)
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "evidence").mkdir(exist_ok=True)
    payload = {"handlers": handler_info, "rows": all_rows}
    (ROOT / "analysis/s2c_packets.json").write_text(
        json.dumps(payload, indent=1, ensure_ascii=False))
    with open(ROOT / "analysis/s2c_packets.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["channel", "stage", "opcode", "handler_va", "handler_line",
                    "dispatch_kind", "dispatch_line", "segment_lines",
                    "read_sequence", "strings", "reply_packets", "delegated",
                    "semantics", "confidence", "semantics_confidence"])
        for r in all_rows:
            w.writerow([r["channel"], r["stage"], r["opcode"], r["handler_va"],
                        r["handler_line"], r["dispatch_kind"], r["dispatch_line"],
                        r["segment_lines"], r["read_sequence"],
                        ";".join(r["strings"]), ";".join(r["reply_packets"]),
                        ";".join(f"{d['call']}@{d['va']}:L{d['line']}"
                                 + (":redispatch" if d.get("skipped") else "")
                                 for d in r["delegated"]),
                        r["semantics"], r["confidence"], r["semantics_confidence"]])
    write_docs(all_rows, handler_info, tcp_handlers, udp_handlers)
    # summary
    from collections import Counter
    print("rows", len(all_rows), Counter(r["channel"] for r in all_rows))
    ops = sorted({r["opcode"] for r in all_rows
                  if r["channel"].startswith("tcp") and r["opcode"] is not None})
    print("tcp opcodes covered", len(ops), ops)
    print("udp opcodes", sorted({r["opcode"] for r in all_rows
                                 if r["channel"] == "udp_stage" and r["opcode"] is not None}))

def write_docs(rows, handler_info, tcp_handlers, udp_handlers):
    tcp = [r for r in rows if r["channel"].startswith("tcp")]
    udp = [r for r in rows if r["channel"] == "udp_stage"]
    ops = sorted({r["opcode"] for r in tcp if r["opcode"] is not None})
    by_op = defaultdict(list)
    for r in tcp:
        if r["opcode"] is not None:
            by_op[r["opcode"]].append(r)
    L = []
    L.append("# 04 — Server→Client packets (S2C)\n")
    L.append("Generated by `scripts/extract_s2c.py` (rerunnable). "
             "Structure/read-order = **proved** from code unless marked; "
             "semantic labels = **inferred** from strings/calls/delegation; "
             "`unknown` = no evidence yet. Line numbers refer to "
             "`CA.exe_0_y06j.c`; VAs are image VAs (base 0x400000).\n")
    L.append("## 1. Dispatch architecture (proved)\n")
    L.append("""
```
TCP socket(s) --GetPacket--> CMainWnd vtable+160  sub_5AF822 (L388458)
  1. CPacketDispatcher<enGeneralServerPacket>  singleton dword_974D98
       sub_5AF7F0 (L388443) -> factory sub_5AF34A (L388099),
       creator array 0x975868, handler multimap at dispatcher+8
  2. CPacketDispatcher<enGameServerPacket>     singleton dword_92E708
       sub_5AF7BE (L388428) -> factory sub_5AF30E (L388076),
       creator array 0x92E710, handler multimap at dispatcher+8
  3. current stage (CMainWnd+172) vtable+184, cursor packet[7] reset to 0
       before every attempt (L388464-388480)
UDP peer queue --sub_5AA5BF--> CMainWnd vtable+164 sub_5AEC9B (L387594)
  -> current stage vtable+232 (packet, peer-info)
Connect socket: only the handshake reply is parsed as a
  CReceivedPacketConnect (sub_5D8B10 L426310 -> sub_5D86DD L426131);
  after that the socket becomes the main TCP packet socket.
```

* Typed dispatch: factory reads the **u16 opcode** (`sub_697510`),
  looks up `creator_array[opcode]`; if present it constructs the typed
  packet, deserialises it (`CTypedPacket` vtable+12, cursor preset to 2,
  `sub_5AED13/sub_5AED35` L387645/L387665), then calls every handler
  registered in the dispatcher multimap for that opcode
  (`sub_5AF700/sub_5AF75F` L388372/L388400: `handler_fn(handler_this, typed_packet)`).
  Registration: `sub_4BD4BA` (L170579, register) / `sub_4BB5FD`
  (L169087, unregister), called from the `CServerPacketHandler<T>`
  ctor/dtor.
* **Only two typed S2C packets exist in this build**:
  `PUserInfoResult` = enGameServerPacket **70** and
  `PTimebombServer` = enGameServerPacket **183**.  Proof: creator-impl
  ctor stores `this` into the creator-array slot
  (70: `this_8` = 0x92E828 = 0x92E710+70*4, L167696;
  183: `this_7` = 0x92E9EC = 0x92E710+183*4, L237333);
  registration calls with literal 70 (L170612) / 183 (L237429);
  RTTI names `CPacket<PUserInfoResult,enum enGameServerPacket,70>`,
  `CPacket<PTimebombServer,enum enGameServerPacket,183>`.
* **enGeneralServerPacket dispatcher is dead in this build**: no
  `CPacketCreatorImpl<*,enGeneralServerPacket,*>` RTTI, no registration
  call against `dword_974D98`, creator array 0x975868 never written
  (only read at L388110).  It always falls through to the game
  dispatcher / stage handler.  (Channel enum still exists; the
  general-channel opcodes, if any on the wire, are handled by the
  stage switch below — see §4 unresolved.)
* Everything else is handled by the **current stage's slot+184**
  switch/if-chain.  Subclass handlers handle their opcode range and
  fall through to the base-class handler with cursor reset
  (e.g. CCreditStage L164125-164126).  The same opcode can therefore
  mean different things in different stages — rows below are per
  (handler, opcode); §3 gives the union.
* Read primitives on `CReceivedPacketBase` (cursor `packet[7]`,
  length `packet[6]`, buffer `packet[3]`, cipher degree `packet[8]`):
  `sub_6974B0`=u8, `sub_697510`=u16, `sub_697580`=u32, `sub_6975E0`=u64,
  `sub_697640`=bytes[n], `sub_697660`=compressed bytes (u32 length +
  inflate, via sub_6967D0), `sub_697680`=u16[8], `sub_6976F0`=u16[6]+u32,
  `sub_698270/sub_698290`=string (u16 length + bytes, sub_697D90).
  Connect variants: `sub_6977E0/697840/6978B0/697910`, string
  `sub_698330/sub_698350`.  Signedness/float-ness is **not** proved by
  the primitive; it depends on use.  Out-of-bounds reads return 0.
""")
    L.append("## 2. Stage handlers (vtable slot +184 TCP / +232 UDP)\n")
    L.append("| stage | primary vtable | TCP handler | UDP handler |")
    L.append("|---|---|---|---|")
    for h in handler_info:
        L.append(f"| {h['stage']} | {h['vtable']} | {h['tcp_handler']} L{h['tcp_line']} "
                 f"| {h['udp_handler']} L{h['udp_line']} |")
    L.append("")
    L.append("""
Handler chains (proved, cursor reset before base call): every stage
handler falls through to its base (CGameStage/CPrepareStage/
CExchangeStage -> CSessionStage -> CChatStage -> CStage;
CLobbyStage/CChattingStage -> CChatStage; CShopStageNew/
CUserMarketStage/CLoginStage*/CSelectServerStage/CCreditStage ->
CStage; CPrepareStageGuild/Practice -> CPrepareStage), and CStage's
tail unconditionally offers the packet to secondary handlers
sub_5E3AC9 (op 246, then sub_484668 ops 242-245), sub_549E03
(198,199,201,202,212,224,262; then sub_552332 op 248, sub_54055D
ops 71,221,222), sub_5447F0 (220; then sub_54D634 op 71, sub_54055D),
sub_46C2AD (34), sub_5C279C (199,257,258,259) — each only if its
manager object exists.  CGameStage also offers to sub_57B430
(175,176,177) and a virtual+36 object (unresolved).  Rows for these
are channel `tcp_secondary`.  Shared/fallthrough cases: switch cases
sharing a body and `goto LABEL` tails are recorded per opcode with
the same segment; default branches are in §5.
""")
    L.append(f"## 3. TCP opcode coverage\n\n"
             f"{len(ops)} distinct TCP opcodes have an explicit dispatch "
             f"branch: {ops}\n")
    missing = [o for o in range(0, max(ops) + 1) if o not in by_op]
    L.append(f"Opcodes in 0..{max(ops)} with **no** explicit branch "
             f"(fall to base/default, ignored, or handled only via a "
             f"range/default path): {missing}\n")
    L.append("## 4. Per-opcode detail (TCP)\n")
    for op in ops:
        L.append(f"### opcode {op}\n")
        for r in by_op[op]:
            L.append(f"- **{r['stage']}** handler {r['handler_va']} L{r['handler_line']}, "
                     f"dispatch {r['dispatch_kind']} L{r['dispatch_line']} "
                     f"`{r['dispatch_cond']}`, segment L{r['segment_lines']}")
            L.append(f"  - reads: `{r['read_sequence'] or '(none in segment/delegates)'}`")
            if r["delegated"]:
                L.append("  - delegated: " + ", ".join(
                    f"{d['call']} {d['va']} L{d['line']}"
                    + (" (redispatch, not followed)" if d.get("skipped") else "")
                    for d in r["delegated"][:8]))
            if r["strings"]:
                L.append(f"  - strings: {', '.join(repr(s) for s in r['strings'][:8])}")
            if r["reply_packets"]:
                L.append(f"  - reply/send constructions: {', '.join(r['reply_packets'])}")
            if r["conditions_loops"]:
                L.append(f"  - conditions/loops: {'; '.join(r['conditions_loops'][:4])}")
            L.append(f"  - semantics: {r['semantics']} "
                     f"[{r['confidence']}; semantics {r['semantics_confidence']}]")
        L.append("")
    # defaults
    L.append("## 5. Default / fallthrough branches\n")
    for r in tcp:
        if r["opcode"] is None:
            L.append(f"- {r['stage']} {r['handler_va']} {r['dispatch_kind']} "
                     f"L{r['dispatch_line']} `{r['dispatch_cond']}` segment "
                     f"L{r['segment_lines']} reads `{r['read_sequence']}` "
                     f"delegated {[d['call'] for d in r['delegated'][:4]]}")
    L.append("")
    L.append("## 6. UDP received (stage slot +232)\n")
    L.append("UDP payloads arrive via the MTUDP peer layer "
             "(`recvfrom` L386995/L443317 -> `sub_693D00` L593416, "
             "length-prefixed sub-packets with checksum) and "
             "`CUDPPeerManBase::sub_5EC943` (L444245), which strips a "
             "2-byte header `[type u8][player-slot u8<=12]` "
             "(type 0 = register peer, type 1 = game data, type 4 = "
             "virtual+36 callback) before the payload is queued; "
             "`sub_5AA5BF` (L383676) dequeues into a "
             "`CReceivedPacketBase` and CMainWnd+164 forwards to "
             "stage+232.  The u16 at payload offset 0 is the UDP opcode.\n")
    for r in udp:
        L.append(f"- opcode {r['opcode']} **{r['stage']}** {r['handler_va']} "
                 f"L{r['handler_line']} dispatch {r['dispatch_kind']} "
                 f"L{r['dispatch_line']} reads `{r['read_sequence']}` "
                 f"strings {r['strings'][:6]} sends {r['reply_packets']} "
                 f"semantics: {r['semantics']} [{r['semantics_confidence']}]")
    L.append("")
    L.append("""
CGameStage UDP (0x4ECF93 L212535, proved by reading): opcode u16, then
- 0: total length must be 8; `u8 sender-tag, bytes[4] packed
  (player:4, x:10, y:10, state:8 approx. from shifts L212588-212592),
  u8 seq` — position/state sync (inferred).
- 1: total length 13; `u8 tag, u8 player, u8 check, u8, u16, u16`
  (L212674-212703) — position sync variant (inferred).
- 2: total length 9; `u8 tag, u8, u16, u16` (L212640-212660).
- 3: total length 26; `u8 tag, bytes[4], bytes[16], u8, u8, u8`
  (L212633-212639) — extended state sync (inferred).
- 4: cursor reset, re-dispatch sub_57A288 (L337207) -> sub_579EA0.
Login stages UDP opcode 2 (0x565CC6 L319822 / 0x561E3C L316766):
no payload reads; checks peer ip/port == connect server +1, then
refreshes UDP peer (sub_693450) and UI — server-discovery reply
(inferred).  Base stage UDP opcode 5 (0x4B9743 L167199): no payload;
feature-gated sub_55F658 — keepalive/ping (inferred).
""")
    L.append("## 7. Connect-channel received\n")
    for r in rows:
        if r["channel"] == "connect_handshake":
            L.append(f"- {r['handler_va']} L{r['handler_line']} reads "
                     f"`{r['read_sequence']}` conditions "
                     f"{r['conditions_loops']} semantics: {r['semantics']}")
    L.append("""
Field order (proved, L426152-426185): `u8 tag==0, u16 result_a,
u16 result_b (-1/-2 = failure), u32 cipher_seed (socket vtable+32),
string, [if result_b ok: u8 flag; if flag==1: u8, string, u32,
u8 x3 (feature-gated), u8 bool, u16 (feature-gated)]]`.
No other CReceivedPacketConnect parse site exists; after the
handshake the same socket carries normal TCP packets.
""")
    L.append("## 8. Unresolved / unknown\n")
    L.append("""
- Semantic names for most stage-switch opcodes are inferred only;
  field-level meaning requires following each delegated handler's
  writes (segment + delegate VAs/lines are in the JSON for that).
- Read sequences follow packet-cursor delegates to depth 4 with a
  packet-argument filter and skip opcode dispatchers (secondary/base
  handlers have their own rows); conditional and loop-carried reads
  are flattened in source order (loop_hint in the JSON marks likely
  repeated reads), so a sequence is not by itself a fixed layout.
- enGeneralServerPacket: Phase 3 full .text/RTTI/vtable scan proved
  the general dispatcher can never fire in this build (factory table
  has zero writers; docs/families/10). External-DLL revival is not
  statically supported.
- Signedness/float interpretation of u16/u32 reads; exact meaning of
  feature gates `sub_5CDBF2(n)/sub_5CEA88(n)` that make some fields
  conditional (recorded per-row in conditions_loops).
- CGameStage UDP handler (0x4ECF93) dispatches internally without a
  single u16 switch at entry; its sub-opcode split is not yet mapped.
- Default-branch behaviour per handler (ignore vs base-class) is
  listed in §5 but not yet traced for every stage chain.

## 9. Phase 3 semantic corrections (2026-12-16)

See docs/families/08-variant-subtype-tables.md,
09-structure-usage-joins.md, 10-udp2-general-channel.md. Highlights:
recv144 variant layouts are asymmetric vs send113; recv73 is exchange
subtype 0-9 (send73 unrelated); recv84 short-entry field order
corrected (playing/map are local defaults, not wire); recv82/85
entry+96 = room_badge_type; recv70 expanded to 52 wire fields;
recv193 fxstock records expanded to 21 ShopItem fields; UDP2 nibble
asymmetry resolved as different index definitions (objdump-verified);
component vtable+36 and CStage secondary handlers fully scanned, no
registry opcode漏收; CScriptObject 1..7 are script subtypes, not opcodes.
""")
    (ROOT / "docs/04-server-to-client-packets.md").write_text("\n".join(L))

    E = []
    E.append("# S2C evidence\n")
    E.append("Generated by `scripts/extract_s2c.py`. Key proved facts:\n")
    E.append("""
- TCP entry CMainWnd slot+160 = sub_5AF822 L388458; order general
  dispatcher (dword_974D98, sub_5AF7F0 L388443) -> game dispatcher
  (dword_92E708, sub_5AF7BE L388428) -> stage slot+184, cursor reset
  packet[7]=0 before each (L388464-388480).
- Factory: sub_5AF30E L388076 (game, creator array 0x92E710) /
  sub_5AF34A L388099 (general, creator array 0x975868); opcode =
  sub_697510 u16; opcode 0 or null creator => fall through.
- Handler multimap dispatch: sub_5AF700 L388372 / sub_5AF75F L388400;
  register sub_4BD4BA L170579, unregister sub_4BB5FD L169087.
- PUserInfoResult=70: RTTI L52924, ctor opcode 70 L53053, creator slot
  0x92E828 L167696 (=0x92E710+70*4), register L170612, unregister
  L170079, deserialise sub_4368BF L52923, handler thunk sub_4B92F3
  L166903 -> handler vtable+12.
- PTimebombServer=183: RTTI (CPacket<...,183>), ctor opcode 183
  (sub_437A41 area L53856), creator slot 0x92E9EC L237333
  (=0x92E710+183*4), register L237429, unregister L237355,
  deserialise sub_4379BA L53822, thunk sub_509870 L237185,
  handler CTimebombComponent secondary vtable 0x7B70AC+12 = 0x509765.
- No enGeneralServerPacket creator/handler registration anywhere
  (grep CPacketCreatorImpl / dword_974D98): dispatcher dead.
- Stage primary vtables are the highest vftable address per class;
  slot+184 = TCP handler, slot+232 = UDP handler (table in docs §2,
  read from PE .rdata by the extractor).
- UDP: recvfrom L386995 (sub_5AE1B9) and L443317 (sub_5EBB03);
  MTUDP sub_693D00 L593416; CUDPPeerManBase::sub_5EC943 L444245 strips
  [type,slot]; dequeue sub_5AA5BF L383676; CMainWnd+164 sub_5AEC9B
  L387594 -> stage+232.
- Connect: CReceivedPacketConnect constructed L426322, parsed
  sub_5D86DD L426131; no other parse site.
- Read primitives: u8 sub_6974B0 L596383, u16 sub_697510 L596417,
  u32 sub_697580 L596450, u64 sub_6975E0 L596483, bytes sub_697640
  L596516, compressed sub_697660 L596526, u16[8] sub_697680 L596536,
  u16[6]+u32 sub_6976F0 L596550, string sub_698270 L597226 /
  sub_698290 L597236 (u16 len + bytes, sub_697D90 L596968);
  connect variants sub_6977E0 L596597, sub_697840 L596631,
  sub_6978B0 L596664, sub_697910 L596697, string sub_698330 L597246.
""")
    E.append(f"Rows: {len(rows)} total; TCP opcodes covered: "
             f"{len(ops)} {ops}\n")
    (ROOT / "evidence/s2c-evidence.md").write_text("\n".join(E))

if __name__ == "__main__":
    main()
