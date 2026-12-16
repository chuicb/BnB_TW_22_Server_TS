#!/usr/bin/env python3
"""Independent opcode-registry audit for BnB CA.exe.

Sources (read-only):
  ~/workspace/user/files/CA.exe            (PE32, objdump/strings cross-check)
  ~/workspace/user/files/CA.exe_0_y06j.c   (Hex-Rays 9.5 export)

Outputs:
  analysis/opcode_registry.csv / .json   (next to this script's parent dir)

Method summary (see docs/06-opcode-registry.md for the full audit):
  SEND  - every CSendPacket* ctor call site that takes an opcode argument,
          plus the three opcode-setter wrappers sub_57B68E/69C/72D and the
          direct CSendPacketBase ctor sites in the socket layer.  Variable
          arguments are resolved by simple constant propagation inside the
          containing function.  Call-site counts are cross-checked against
          `objdump -d` direct-call counts in the PE.
  RECV  - dispatch functions are found by tracking the variable assigned
          from the FIRST sub_697510() (read-i16) call in a function, its
          derived `var - K` binary-search-tree variables, and collecting
          `case N:` / `var == N` / `var != N` / direct `sub_697510(x)==N`
          comparisons.  A function counts as dispatch only if it yields
          >=2 distinct values or is in RECV_SINGLETON_INCLUDE (manually
          verified: cursor reset `pkt[7]=0` before/at entry, stage or
          component OnPacket override, or fresh-packet sequence check).
          Everything else is reported as a rejected candidate, not merged.
  RTTI  - packet template names are scanned from the PE binary itself
          (MSVC RTTI strings), not only from the C export comments.

Channel/enum is only filled when proved (RTTI template argument);
otherwise channel="unknown" and the candidate goes in channel_candidate
with channel_confidence="inferred".  Same numeric opcode in different
direction/mechanism is never merged into one row.
"""
import argparse
import bisect
import collections
import csv
import hashlib
import json
import os
import re
import subprocess
import sys

HOME = os.path.expanduser("~")
DEFAULT_C = os.path.join(HOME, "workspace/user/files/CA.exe_0_y06j.c")
DEFAULT_EXE = os.path.join(HOME, "workspace/user/files/CA.exe")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CAST = r"(?:\([^)]*\)\s*)?"

# Manually verified single-opcode dispatch functions (VA -> reason).
RECV_SINGLETON_INCLUDE = {
    "0046C2AD": "called from CStage dispatch after a3[7]=0 reset; checks ==34",
    "004944F3": "called from CLoginStageChina after a3[7]=0 reset; checks ==62",
    "004B65F9": "CCreditStage OnPacket override; direct ==7, else delegates to CStage after reset",
    "004CFA4F": "CPrepareStageGuild OnPacket override; direct ==87, else delegates after reset",
    "004FF201": "CEvent2004Component packet filter; direct ==131",
    "00523C6A": "CRabbitCatchComponent packet filter; direct ==155",
    "005382EA": "reads u8, resets a2[7]=0, re-reads opcode; checks ==199",
    "005447F0": "called from CStage dispatch after reset; resets again, checks ==220",
    "0054D634": "resets a2[7]=0 at entry; checks ==71",
    "00552332": "called from sub_549E03 after a2[7]=0 reset; checks ==248",
    "0057A288": "called from CGameStage handler after a2[7]=0 reset; checks ==4",
    "005E3AC9": "called from CStage dispatch after a3[7]=0 reset; checks ==246",
}
# Multi-value functions that are NOT main-opcode dispatch (VA -> reason).
RECV_EXCLUDE = {
    "00522E6C": "CScriptObject handler, values 1..7: no direct caller (vtable), "
                "cannot prove cursor is at opcode; likely sub-type field of an "
                "already-dispatched packet. Ambiguous, excluded from proved set.",
    "00561394": "first packet read is u8 (sub_6974B0); the i16 compared to "
                "1024/1025 is a field, not the opcode.",
    "005192CD": "==5 comparison is preceded by other packet reads (field check).",
    "004B9743": "CStage virtual, direct ==5 but caller/cursor state unproved; "
                "ambiguous singleton (5 already proved via login dispatch).",
    "005AC731": "direct ==0 but called mid-stream from sub_5AD559; cursor state "
                "unproved (0 already proved via CStage dispatch).",
}

# Proved RTTI packet identities: (direction, opcode) -> (name, enum)
RTTI_PROVED = {
    ("recv_tcp", 70): ("PUserInfoResult", "enGameServerPacket"),
    ("recv_tcp", 183): ("PTimebombServer", "enGameServerPacket"),
    ("send_tcp", 146): ("PTimebombClient", "enGameClientPacket"),
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class CExport:
    def __init__(self, path):
        with open(path, errors="ignore") as f:
            self.lines = f.read().splitlines()
        self.funcs = []  # (start_line, va_str)
        for i, l in enumerate(self.lines, 1):
            m = re.match(r"^//----- \(([0-9A-Fa-f]+)\)", l)
            if m:
                self.funcs.append((i, m.group(1).upper()))
        self.starts = [f[0] for f in self.funcs]

    def func_idx(self, line):
        return bisect.bisect_right(self.starts, line) - 1

    def va(self, line):
        idx = self.func_idx(line)
        return self.funcs[idx][1] if idx >= 0 else "????????"

    def func_range(self, idx):
        start = self.funcs[idx][0]
        end = self.funcs[idx + 1][0] if idx + 1 < len(self.funcs) else len(self.lines) + 1
        return start, end

    def signature(self, idx):
        start, end = self.func_range(idx)
        for j in range(start, min(start + 10, end)):
            l = self.lines[j - 1]
            if "(" in l and "PyClassInformer" not in l and not l.startswith("//"):
                return l.strip()
        return ""


def resolve_const(c, func_idx, var, before_line):
    """Last simple `var = <int>;` assignment in the function before the site."""
    start, _ = c.func_range(func_idx)
    found = None
    pat = re.compile(r"(?<![\w.])" + re.escape(var) + r"\s*=\s*(-?\d+|0x[0-9A-Fa-f]+)\s*;")
    for ln in range(start, before_line):
        m = pat.search(c.lines[ln - 1])
        if m:
            found = (int(m.group(1), 0), ln)
    return found


SEND_MECHANISMS = [
    # (regex, mechanism, direction, channel_candidate)
    (re.compile(r"CSendPacket::possible_ctor_or_dtor_2\(([^;]*)\)"),
     "CSendPacket_ctor_2@0057B628", "send_tcp", "unknown_tcp_small"),
    (re.compile(r"CSendPacket::possible_ctor_or_dtor_3\(([^;]*)\)"),
     "CSendPacket_ctor_3@0057B65B", "send_tcp", "enGameClientPacket"),
    (re.compile(r"CSendPacket::possible_ctor_or_dtor_1\(([^;]*)\)"),
     "CSendPacket_ctor_1@0057B5F4", "send_tcp", "unknown_tcp_small"),
    (re.compile(r"CSendPacketUDP::possible_ctor_or_dtor_1\(([^;]*)\)"),
     "CSendPacketUDP_ctor_1@0057B6FA", "send_udp", "unknown_udp"),
    (re.compile(r"CSendPacketBase::possible_ctor_or_dtor_2\(([^;]*)\)"),
     "CSendPacketBase_ctor_2@00695D70", "send_tcp", "unknown_tcp_small"),
    (re.compile(r"(?<![\w:])sub_57B68E\(([^;]*)\)"),
     "setter_sub_57B68E", "send_tcp", "unknown_tcp_small"),
    (re.compile(r"(?<![\w:])sub_57B69C\(([^;]*)\)"),
     "setter_sub_57B69C", "send_tcp", "enGameClientPacket"),
    (re.compile(r"(?<![\w:])sub_57B72D\(([^;]*)\)"),
     "setter_sub_57B72D_udp", "send_udp", "unknown_udp"),
]
# Functions whose CSendPacketBase ctor call is just forwarding from a
# CSendPacket/CSendPacketUDP ctor definition (not an independent site).
FORWARDING_VAS = {"0057B5F4", "0057B628", "0057B65B", "0057B6FA"}


def extract_send(c):
    sites = []
    for i, l in enumerate(c.lines, 1):
        if "__thiscall" in l and ("possible_ctor_or_dtor" in l or "sub_57B6" in l or "sub_57B72D" in l):
            continue  # definition, not a call site
        for pat, mech, direction, candidate in SEND_MECHANISMS:
            for m in pat.finditer(l):
                va = c.va(i)
                if mech.startswith("CSendPacketBase") and va in FORWARDING_VAS:
                    continue
                args = [a.strip() for a in m.group(1).split(",")]
                if len(args) < 2:
                    continue
                raw = args[1]
                opcode, how = None, "literal"
                if re.fullmatch(r"-?\d+|0x[0-9A-Fa-f]+", raw):
                    opcode = int(raw, 0)
                elif re.fullmatch(r"[A-Za-z_]\w*", raw):
                    got = resolve_const(c, c.func_idx(i), raw, i)
                    if got:
                        opcode, assign_line = got
                        how = f"const-prop {raw}={opcode} @L{assign_line}"
                    else:
                        how = f"unresolved variable {raw}"
                else:
                    how = f"expression {raw}"
                sites.append({
                    "direction": direction, "mechanism": mech,
                    "channel_candidate": candidate, "opcode": opcode,
                    "raw_arg": raw, "resolution": how, "line": i, "va": va,
                    "function": c.signature(c.func_idx(i)),
                    "text": l.strip(),
                })
    return sites


def extract_recv(c):
    """Return (dispatch_hits, rejected) where hits are per-comparison dicts."""
    hits, rejected = [], []
    for idx, (start, va) in enumerate(c.funcs):
        _, end = c.func_range(idx)
        body = c.lines[start - 1:end - 1]
        first_var, first_line, offset0 = None, None, 0
        first_read_kind = None
        for off, l in enumerate(body):
            if "sub_697510(" in l and "__thiscall sub_697510" not in l:
                m = re.search(r"([A-Za-z_]\w*)\s*=\s*" + CAST +
                              r"sub_697510\([^)]*\)\s*(?:-\s*(\d+))?", l)
                if m:
                    first_var, first_line = m.group(1), start + off
                    offset0 = int(m.group(2) or 0)
                break
            if re.search(r"sub_6974B0\(|sub_697580\(|sub_6975E0\(", l):
                first_read_kind = "non-i16-first-read"
                break
        direct = []
        for off, l in enumerate(body):
            for m in re.finditer(r"sub_697510\([^)]*\)\s*(==|!=)\s*(\d+)", l):
                direct.append((start + off, int(m.group(2))))
        if not first_var and not direct:
            continue
        varbase = {first_var: offset0} if first_var else {}
        fhits = [(ln, v, "direct_eq") for ln, v in direct]
        cur = None
        for off, l in enumerate(body):
            ln = start + off
            if first_line and ln < first_line:
                continue
            m = re.search(r"(?:^|\s)([A-Za-z_]\w*)\s*=\s*" + CAST +
                          r"([A-Za-z_]\w*)\s*-\s*(\d+)\s*;", l)
            if m and m.group(2) in varbase:
                varbase[m.group(1)] = varbase[m.group(2)] + int(m.group(3))
            else:
                m2 = re.search(r"(?:^|\s)([A-Za-z_]\w*)\s*=\s*" + CAST +
                               r"([A-Za-z_]\w*)\s*;", l)
                if m2 and m2.group(2) in varbase and m2.group(1) != m2.group(2):
                    varbase.setdefault(m2.group(1), varbase[m2.group(2)])
            ms = re.search(r"switch\s*\(\s*" + CAST + r"([A-Za-z_]\w*)", l)
            if ms:
                cur = ms.group(1) if ms.group(1) in varbase else None
            mc = re.match(r"\s*case\s+(\d+)u?\s*:", l)
            if mc and cur:
                fhits.append((ln, int(mc.group(1)) + varbase[cur], "case"))
            for var, offset in list(varbase.items()):
                for m in re.finditer(r"(?<![\w.])" + re.escape(var) +
                                     r"\s*(==|!=)\s*(\d+)", l):
                    fhits.append((ln, int(m.group(2)) + offset, "eq_tree"))
                for m in re.finditer(r"(?<![\w])(\d+)\s*(==|!=)\s*" + CAST +
                                     re.escape(var) + r"(?![\w])", l):
                    fhits.append((ln, int(m.group(1)) + offset, "eq_tree"))
        if not fhits:
            continue
        vals = sorted(set(v for _, v, _ in fhits))
        rec = {"va": va, "start_line": start, "function": c.signature(idx),
               "first_var": first_var, "first_line": first_line,
               "values": vals, "hits": fhits}
        if va in RECV_EXCLUDE:
            rec["reason"] = RECV_EXCLUDE[va]
            rejected.append(rec)
        elif len(vals) >= 2 and first_read_kind is None:
            hits.append(rec)
        elif va in RECV_SINGLETON_INCLUDE:
            rec["reason"] = RECV_SINGLETON_INCLUDE[va]
            hits.append(rec)
        else:
            rec["reason"] = ("single-value comparison without reset/stage evidence; "
                             "treated as field check, not dispatch")
            rejected.append(rec)
    return hits, rejected


def pe_evidence(exe, run_objdump=True):
    ev = {}
    data = open(exe, "rb").read()
    ev["size"] = len(data)
    # RTTI strings straight from the binary
    rtti = sorted(set(m.group(0).decode() for m in
                      re.finditer(rb"\.\?AV[ -~]{3,120}?@@", data)
                      if b"Packet" in m.group(0) or b"enGame" in m.group(0)
                      or b"enGeneral" in m.group(0)))
    ev["rtti_packet_strings"] = rtti
    strings = sorted(set(m.group(0).decode(errors="ignore") for m in
                         re.finditer(rb"[ -~]{4,}", data)))
    ev["interesting_strings"] = [s for s in strings if re.search(
        r"DispatchMainSocket|channel0|multisvr|Timebomb|too long udp", s)]
    if run_objdump:
        try:
            hdr = subprocess.run(["objdump", "-p", exe], capture_output=True,
                                 text=True, timeout=120).stdout
            ev["dlls"] = re.findall(r"DLL Name: (\S+)", hdr)
            ws2 = re.search(r"DLL Name: WS2_32\.dll(.*?)(?:\n\n|\Z)", hdr, re.S)
            ev["ws2_32_imports_raw"] = ws2.group(1).strip().splitlines() if ws2 else []
            dis = subprocess.run(["objdump", "-d", "--no-show-raw-insn", exe],
                                 capture_output=True, text=True, timeout=600).stdout
            counts = {}
            for target in ["57b5f4", "57b628", "57b65b", "57b6fa", "57b68e",
                           "57b69c", "57b72d", "695d70", "697510", "57b757",
                           "57b792"]:
                counts[target] = len(re.findall(
                    r"call\s+0x" + target + r"\s*$", dis, re.M))
            ev["objdump_direct_call_counts"] = counts
            # push-immediate opcode cross-check for ctor/setter calls
            lines = dis.splitlines()
            imm = {}
            for target in ["57b5f4", "57b628", "57b65b", "57b6fa", "57b68e",
                           "57b69c", "57b72d"]:
                vals, nonimm = [], 0
                pat = re.compile(r"call\s+0x" + target + r"\s*$")
                for i, l in enumerate(lines):
                    if pat.search(l):
                        found = None
                        for j in range(i - 1, max(i - 7, 0), -1):
                            m = re.search(r"push\s+\$0x([0-9a-f]+)", lines[j])
                            if m:
                                found = int(m.group(1), 16)
                                break
                            if re.search(r"push\s+%e\w+", lines[j]):
                                found = "reg"
                                break
                        if isinstance(found, int):
                            vals.append(found)
                        else:
                            nonimm += 1
                imm[target] = {"imm_sites": len(vals),
                               "unique": sorted(set(vals)),
                               "non_imm_sites": nonimm}
            ev["objdump_push_imm"] = imm
        except Exception as e:  # objdump unavailable: audit still valid from C
            ev["objdump_error"] = str(e)
    return ev


def build_rows(send_sites, recv_funcs):
    rows = {}

    def add(direction, mechanism, candidate, opcode, site):
        key = (direction, mechanism, opcode)
        row = rows.setdefault(key, {
            "direction": direction, "mechanism": mechanism,
            "channel_candidate": candidate, "opcode": opcode, "sites": [],
        })
        row["sites"].append(site)

    for s in send_sites:
        if s["opcode"] is None:
            continue
        add(s["direction"], s["mechanism"], s["channel_candidate"], s["opcode"],
            {"line": s["line"], "va": s["va"], "function": s["function"],
             "resolution": s["resolution"], "text": s["text"]})
    for rec in recv_funcs:
        seen = set()
        for ln, val, kind in rec["hits"]:
            if (ln, val) in seen:
                continue
            seen.add((ln, val))
            add("recv_tcp", "dispatch_first_read_i16",
                "enGameServerPacket_or_enGeneralServerPacket", val,
                {"line": ln, "va": rec["va"], "function": rec["function"],
                 "resolution": kind, "text": ""})
    # RTTI-proved receive registrations (70 / 183): handler registration
    # call sites, which do not appear as dispatch comparisons.
    add("recv_tcp", "rtti_handler_registration", "enGameServerPacket", 70,
        {"line": 170079, "va": "004BC9CC",
         "function": "sub_4BB5FD(dword_92E708, this, 70, sub_4B92F3) registration",
         "resolution": "RTTI CPacket<PUserInfoResult,enGameServerPacket,70>",
         "text": ""})
    add("recv_tcp", "rtti_handler_registration", "enGameServerPacket", 183,
        {"line": 237355, "va": "00509AF8",
         "function": "sub_4BB5FD(dword_92E708, this, 183, sub_509870) registration",
         "resolution": "RTTI CPacket<PTimebombServer,enGameServerPacket,183>",
         "text": ""})

    out = []
    for row in rows.values():
        direction, opcode = row["direction"], row["opcode"]
        proved = RTTI_PROVED.get((direction, opcode))
        # 146 also appears via setter etc.; only the ctor_3 row is the proved
        # client packet identity, other mechanisms stay candidate-level.
        if proved and direction == "send_tcp" and "ctor_3" not in row["mechanism"]:
            proved = None
        name = proved[0] if proved else f"{direction}_{opcode}"
        channel = proved[1] if proved else "unknown"
        out.append({
            "direction": direction,
            "channel": channel,
            "channel_candidate": proved[1] if proved else row["channel_candidate"],
            "channel_confidence": "proved" if proved else "inferred",
            "mechanism": row["mechanism"],
            "opcode": opcode,
            "name": name,
            "name_confidence": "proved" if proved else "unknown",
            "site_count": len(row["sites"]),
            "evidence_va": sorted(set(s["va"] for s in row["sites"])),
            "evidence_lines": sorted(set(s["line"] for s in row["sites"])),
            "functions": sorted(set(s["function"] for s in row["sites"] if s["function"])),
            "status": "proved_opcode;name_" + ("proved" if proved else "unknown"),
            "sites": sorted(row["sites"], key=lambda s: s["line"]),
        })
    out.sort(key=lambda r: (r["direction"], r["mechanism"], r["opcode"]))
    return out


def gaps(vals):
    if not vals:
        return []
    s = set(vals)
    return [n for n in range(min(s), max(s) + 1) if n not in s]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--c", default=DEFAULT_C)
    ap.add_argument("--exe", default=DEFAULT_EXE)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "analysis"))
    ap.add_argument("--no-objdump", action="store_true")
    args = ap.parse_args()

    c = CExport(args.c)
    send_sites = extract_send(c)
    recv_funcs, rejected = extract_recv(c)
    rows = build_rows(send_sites, recv_funcs)
    pe = pe_evidence(args.exe, run_objdump=not args.no_objdump)

    def uniq(direction, mechanisms=None):
        return sorted(set(r["opcode"] for r in rows
                          if r["direction"] == direction
                          and (mechanisms is None or r["mechanism"] in mechanisms)))

    mech = lambda *names: [r["mechanism"] for r in rows if any(n in r["mechanism"] for n in names)]
    summary = {
        "send_sites_total": len(send_sites),
        "send_sites_unresolved": [s for s in send_sites if s["opcode"] is None],
        "send_by_mechanism": {
            m: {"sites": sum(1 for s in send_sites if s["mechanism"] == m),
                "unique_opcodes": uniq("send_tcp" if "udp" not in m.lower() else "send_udp", [m])}
            for m in sorted(set(s["mechanism"] for s in send_sites))},
        "recv_dispatch_functions": [
            {"va": r["va"], "start_line": r["start_line"],
             "function": r["function"], "values": r["values"],
             "reason": r.get("reason", ">=2 distinct first-read values")}
            for r in sorted(recv_funcs, key=lambda r: r["va"])],
        "recv_rejected_candidates": [
            {"va": r["va"], "start_line": r["start_line"],
             "function": r["function"], "values": r["values"],
             "reason": r["reason"]}
            for r in sorted(rejected, key=lambda r: r["va"])],
        "unique_opcodes": {
            "send_tcp_all_mechanisms": uniq("send_tcp"),
            "send_tcp_small_candidate": sorted(set(
                uniq("send_tcp", mech("ctor_2", "ctor_1", "Base_ctor", "57B68E")))),
            "send_tcp_game_client_candidate": sorted(set(
                uniq("send_tcp", mech("ctor_3", "57B69C")))),
            "send_udp": uniq("send_udp"),
            "recv_tcp": uniq("recv_tcp"),
        },
    }
    u = summary["unique_opcodes"]
    summary["gaps_in_observed_range"] = {k: gaps(v) for k, v in u.items()}
    summary["only_send_tcp_not_recv"] = sorted(
        set(u["send_tcp_all_mechanisms"]) - set(u["recv_tcp"]))
    summary["only_recv_tcp_not_send"] = sorted(
        set(u["recv_tcp"]) - set(u["send_tcp_all_mechanisms"]))
    summary["both_send_and_recv_tcp_numbers"] = sorted(
        set(u["send_tcp_all_mechanisms"]) & set(u["recv_tcp"]))

    doc = {
        "generated_by": "scripts/extract_opcode_registry.py",
        "sources": {
            "c_export": {"path": args.c, "lines": len(c.lines),
                         "sha256": sha256(args.c),
                         "function_markers": len(c.funcs)},
            "exe": {"path": args.exe, "sha256": sha256(args.exe)},
        },
        "pe_evidence": pe,
        "summary": summary,
        "rows": rows,
        "send_sites": send_sites,
    }
    os.makedirs(args.out_dir, exist_ok=True)
    with open(os.path.join(args.out_dir, "opcode_registry.json"), "w") as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
    with open(os.path.join(args.out_dir, "opcode_registry.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["direction", "channel", "channel_candidate",
                    "channel_confidence", "mechanism", "opcode", "name",
                    "name_confidence", "site_count", "evidence_va",
                    "evidence_lines", "functions", "status"])
        for r in rows:
            w.writerow([r["direction"], r["channel"], r["channel_candidate"],
                        r["channel_confidence"], r["mechanism"], r["opcode"],
                        r["name"], r["name_confidence"], r["site_count"],
                        ";".join(r["evidence_va"]),
                        ";".join(str(x) for x in r["evidence_lines"]),
                        " | ".join(r["functions"]), r["status"]])
    # Phase 2: fold family semantics into the registry (idempotent).
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import apply_semantics
        apply_semantics.apply(args.out_dir)
        print("semantics applied")
    except Exception as e:  # semantics files absent -> phase-1 output stands
        print("semantics not applied:", e)
    print(json.dumps({k: (len(v) if isinstance(v, list) else v)
                      for k, v in u.items()}, indent=1))
    print("send sites", len(send_sites), "recv dispatch funcs", len(recv_funcs),
          "rejected", len(rejected), "rows", len(rows))
    print("gaps", summary["gaps_in_observed_range"])
    print("only_send", summary["only_send_tcp_not_recv"])
    print("only_recv", summary["only_recv_tcp_not_send"])


if __name__ == "__main__":
    main()
