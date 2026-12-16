#!/usr/bin/env python3
"""Static-only PE analysis of nmco3.dll (read-only; never loads/executes the DLL).

Parses PE headers/sections/imports/exports with pure Python (no pefile),
extracts ASCII + UTF-16LE strings, classifies key strings, and optionally
cross-checks CA.exe's nmco3.dll import list against nmco3's export list.

Usage:
    python3 parse_nmco3.py [--dll PATH] [--ca PATH] [--out PATH]
Defaults: ~/workspace/bnb-client/nmco3.dll,
          ~/workspace/user/files/CA.exe (if present),
          ~/workspace/bnb-reverse/analysis/nmco3.json
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import struct
import sys

HOME = os.path.expanduser("~")


class PE:
    def __init__(self, path):
        self.path = path
        with open(path, "rb") as f:
            self.data = f.read()
        d = self.data
        if d[:2] != b"MZ":
            raise ValueError("not an MZ executable")
        pe_off = struct.unpack_from("<I", d, 0x3C)[0]
        if d[pe_off:pe_off + 4] != b"PE\0\0":
            raise ValueError("no PE signature")
        coff = pe_off + 4
        (self.machine, self.num_sections, self.timestamp,
         _symtab, _nsyms, opt_size, self.characteristics) = struct.unpack_from("<HHIIIHH", d, coff)
        opt = coff + 20
        self.magic = struct.unpack_from("<H", d, opt)[0]
        self.is_pe32_plus = self.magic == 0x20B
        self.linker_version = f"{d[opt + 2]}.{d[opt + 3]}"
        self.entry_rva, = struct.unpack_from("<I", d, opt + 16)
        if self.is_pe32_plus:
            self.image_base, = struct.unpack_from("<Q", d, opt + 24)
            dd_off = opt + 112
        else:
            self.image_base, = struct.unpack_from("<I", d, opt + 28)
            dd_off = opt + 96
        self.size_of_image, self.size_of_headers = struct.unpack_from("<II", d, opt + 56)
        self.subsystem, = struct.unpack_from("<H", d, opt + 68)
        self.dll_characteristics, = struct.unpack_from("<H", d, opt + 70)
        num_dirs, = struct.unpack_from("<I", d, dd_off - 4)
        self.data_dirs = []
        for i in range(min(num_dirs, 16)):
            rva, size = struct.unpack_from("<II", d, dd_off + i * 8)
            self.data_dirs.append((rva, size))
        sec_off = opt + opt_size
        self.sections = []
        for i in range(self.num_sections):
            o = sec_off + i * 40
            name = d[o:o + 8].split(b"\0")[0].decode("ascii", "replace")
            vsize, vaddr, raw_size, raw_ptr = struct.unpack_from("<IIII", d, o + 8)
            chars, = struct.unpack_from("<I", d, o + 36)
            self.sections.append({
                "name": name, "virtual_size": vsize, "virtual_address": vaddr,
                "raw_size": raw_size, "raw_ptr": raw_ptr, "characteristics": chars,
            })

    def rva_to_off(self, rva):
        for s in self.sections:
            span = max(s["virtual_size"], s["raw_size"])
            if s["virtual_address"] <= rva < s["virtual_address"] + span:
                return s["raw_ptr"] + (rva - s["virtual_address"])
        if rva < self.size_of_headers:
            return rva
        return None

    def cstr(self, off):
        end = self.data.find(b"\0", off)
        return self.data[off:end].decode("ascii", "replace")

    def imports(self):
        """Return [{dll, functions:[{name|ordinal, hint}]}]."""
        if len(self.data_dirs) < 2 or self.data_dirs[1][0] == 0:
            return []
        off = self.rva_to_off(self.data_dirs[1][0])
        out = []
        thunk_size = 8 if self.is_pe32_plus else 4
        ord_flag = 1 << (63 if self.is_pe32_plus else 31)
        fmt = "<Q" if self.is_pe32_plus else "<I"
        while True:
            oft, _ts, _fwd, name_rva, ft = struct.unpack_from("<IIIII", self.data, off)
            if oft == 0 and name_rva == 0 and ft == 0:
                break
            dll = self.cstr(self.rva_to_off(name_rva))
            thunk_rva = oft or ft
            funcs = []
            t = self.rva_to_off(thunk_rva)
            while True:
                val, = struct.unpack_from(fmt, self.data, t)
                if val == 0:
                    break
                if val & ord_flag:
                    funcs.append({"ordinal": val & 0xFFFF, "name": None})
                else:
                    noff = self.rva_to_off(val & 0x7FFFFFFF)
                    hint, = struct.unpack_from("<H", self.data, noff)
                    funcs.append({"ordinal": None, "name": self.cstr(noff + 2), "hint": hint})
                t += thunk_size
            out.append({"dll": dll, "functions": funcs})
            off += 20
        return out

    def exports(self):
        """Return dict with dll_name, base, functions:[{ordinal,name,rva,forwarder}]."""
        if not self.data_dirs or self.data_dirs[0][0] == 0:
            return None
        rva, size = self.data_dirs[0]
        off = self.rva_to_off(rva)
        (_chars, ts, _maj, _min, name_rva, base, nfuncs, nnames,
         addr_funcs, addr_names, addr_ordinals) = struct.unpack_from("<IIHHIIIIIII", self.data, off)
        dll_name = self.cstr(self.rva_to_off(name_rva)) if name_rva else None
        func_rvas = [struct.unpack_from("<I", self.data, self.rva_to_off(addr_funcs) + i * 4)[0]
                     for i in range(nfuncs)]
        names = {}
        for i in range(nnames):
            nrva, = struct.unpack_from("<I", self.data, self.rva_to_off(addr_names) + i * 4)
            idx, = struct.unpack_from("<H", self.data, self.rva_to_off(addr_ordinals) + i * 2)
            names[idx] = self.cstr(self.rva_to_off(nrva))
        funcs = []
        for i, frva in enumerate(func_rvas):
            fwd = None
            if rva <= frva < rva + size:  # forwarder string inside export dir
                fwd = self.cstr(self.rva_to_off(frva))
            funcs.append({"ordinal": base + i, "name": names.get(i),
                          "rva": frva, "forwarder": fwd})
        return {"dll_name": dll_name, "timestamp": ts, "ordinal_base": base,
                "num_functions": nfuncs, "num_names": nnames, "functions": funcs}


def extract_strings(data, min_len=4):
    ascii_strs = [m.group().decode("ascii") for m in
                  re.finditer(rb"[\x20-\x7e]{%d,}" % min_len, data)]
    utf16 = [m.group().decode("utf-16le") for m in
             re.finditer(rb"(?:[\x20-\x7e]\x00){%d,}" % min_len, data)]
    return ascii_strs, utf16


# --- key-string classification (curated keywords; not a full dump) ---
CATEGORIES = {
    "server_address_port": re.compile(
        r"(\b\d{1,3}(\.\d{1,3}){3}\b|localhost|\bport\b|server|connect|socket|"
        r"gethostby|inet_|WSA|bind|listen|accept|sendto|recvfrom|"
        r"ConMsg|NexonMessenger|_Event_|FileMapping|domain|gamania|\.exe\b|attach)", re.I),
    "protocol_packet": re.compile(
        r"(packet|protocol|opcode|session|NMCO|NMCS|NMGS|CNM|callback|"
        r"serialize|encrypt|decrypt|compress|header|checksum)", re.I),
    "feature_friend_chat_guild_report": re.compile(
        r"(friend|chat|guild|report|block|note|mail|message|invite|member|"
        r"online|status|room|channel|whisper|ignore|reject|memo|category)", re.I),
    "error_message": re.compile(
        r"(error|fail|invalid|unable|cannot|exception|assert|timeout|disconnect|denied)", re.I),
    "url": re.compile(r"(https?://|www\.|\.(com|net|co\.kr|org)\b)", re.I),
    "registry_file_path": re.compile(
        r"(HKEY|Software\\|registry|\.dll\b|\.ini\b|\.txt\b|\.dat\b|[A-Za-z]:\\|\\\\)", re.I),
}
# noise filters: mangled C++ names / RTTI kept only if they hit a category keyword above;
# pure punctuation / very long symbol soup dropped.
NOISE = re.compile(r"^[\W_]+$")


def classify(strings, cap=120):
    seen, out = set(), {k: [] for k in CATEGORIES}
    for s in strings:
        s = s.strip()
        if len(s) < 4 or len(s) > 200 or s in seen or NOISE.match(s):
            continue
        seen.add(s)
        for cat, rx in CATEGORIES.items():
            if rx.search(s) and len(out[cat]) < cap:
                out[cat].append(s)
    for cat in out:
        out[cat].sort(key=str.lower)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dll", default=os.path.join(HOME, "workspace/bnb-client/nmco3.dll"))
    ap.add_argument("--ca", default=os.path.join(HOME, "workspace/user/files/CA.exe"))
    ap.add_argument("--out", default=os.path.join(HOME, "workspace/bnb-reverse/analysis/nmco3.json"))
    args = ap.parse_args()

    pe = PE(args.dll)
    imports = pe.imports()
    exports = pe.exports()
    ascii_strs, utf16_strs = extract_strings(pe.data)
    key_strings = classify(ascii_strs + utf16_strs)

    result = {
        "file": {
            "path": args.dll,
            "size_bytes": len(pe.data),
            "sha256": hashlib.sha256(pe.data).hexdigest(),
            "md5": hashlib.md5(pe.data).hexdigest(),
            "machine": hex(pe.machine),
            "is_dll": bool(pe.characteristics & 0x2000),
            "characteristics": hex(pe.characteristics),
            "timestamp_unix": pe.timestamp,
            "timestamp_utc": datetime.datetime.fromtimestamp(
                pe.timestamp, datetime.timezone.utc).isoformat(),
            "linker_version": pe.linker_version,
            "image_base": hex(pe.image_base),
            "entry_rva": hex(pe.entry_rva),
            "size_of_image": pe.size_of_image,
            "subsystem": pe.subsystem,
            "dll_characteristics": hex(pe.dll_characteristics),
        },
        "sections": [{**s, "virtual_address": hex(s["virtual_address"]),
                      "characteristics": hex(s["characteristics"])} for s in pe.sections],
        "data_directories": [
            {"index": i, "rva": hex(rva), "size": size}
            for i, (rva, size) in enumerate(pe.data_dirs)],
        "imports": imports,
        "import_summary": {imp["dll"]: len(imp["functions"]) for imp in imports},
        "exports": exports,
        "strings": {
            "ascii_count": len(ascii_strs),
            "utf16le_count": len(utf16_strs),
            "note": "key strings only (keyword-classified, deduped, capped); "
                    "non-ASCII (e.g. CP949) text is not extracted",
            "key_by_category": key_strings,
        },
    }

    # Cross-check: CA.exe imports from nmco3.dll vs nmco3 exports (static read of CA.exe PE only)
    if args.ca and os.path.exists(args.ca):
        ca = PE(args.ca)
        ca_nmco = next((i for i in ca.imports() if i["dll"].lower() == "nmco3.dll"), None)
        exp_names = {f["name"] for f in (exports or {}).get("functions", []) if f["name"]}
        if ca_nmco:
            ca_names = [f["name"] for f in ca_nmco["functions"]]
            result["ca_exe_crosscheck"] = {
                "ca_path": args.ca,
                "ca_import_count_from_nmco3": len(ca_names),
                "ca_imports": ca_names,
                "all_present_in_nmco3_exports": all(n in exp_names for n in ca_names if n),
                "missing_from_exports": [n for n in ca_names if n and n not in exp_names],
                "exports_not_imported_by_ca": sorted(exp_names - set(ca_names)),
            }
        else:
            result["ca_exe_crosscheck"] = {"ca_path": args.ca, "ca_imports_from_nmco3": None}

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(f"wrote {args.out}")
    print(f"imports: {result['import_summary']}")
    if exports:
        print(f"exports: {exports['num_functions']} functions, {exports['num_names']} named, "
              f"base {exports['ordinal_base']}, dll_name={exports['dll_name']}")
    print(f"strings: ascii={len(ascii_strs)} utf16le={len(utf16_strs)}; key per category: "
          + ", ".join(f"{k}={len(v)}" for k, v in key_strings.items()))
    if "ca_exe_crosscheck" in result:
        cc = result["ca_exe_crosscheck"]
        print(f"CA.exe imports from nmco3: {cc.get('ca_import_count_from_nmco3')}, "
              f"all in exports: {cc.get('all_present_in_nmco3_exports')}, "
              f"exports not imported by CA: {len(cc.get('exports_not_imported_by_ca', []))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
