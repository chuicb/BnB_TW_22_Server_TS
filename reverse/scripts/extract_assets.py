#!/usr/bin/env python3
"""Extract asset/data-format evidence from CA.exe + Hex-Rays C export.

Outputs (relative to repo root = parent of scripts/):
  analysis/assets.json
  analysis/asset_strings.csv

Only format/dependency metadata is extracted; no asset contents are unpacked
(there is no .pak/.idx/.idd sample in the workspace).
"""
import argparse, csv, hashlib, json, re, struct
from collections import Counter, defaultdict
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DEFAULT_EXE = Path.home() / "workspace/user/files/CA.exe"
DEFAULT_C = Path.home() / "workspace/user/files/CA.exe_0_y06j.c"

ASSET_CLASS_RE = re.compile(
    r"(Pack|Data|Image|Sound|Map|Item|Shop|Avatar|Fx|WDA|StringMan|Package|"
    r"Channel|MultiServer|Font|Icon|BomberAttr|Object|SmartStream|Xml|Jpg|I16)")
EXTS = [".pak", ".idx", ".idd", ".xml", ".ini", ".ssd", ".dat", ".wav",
        ".mp3", ".i16", ".jpg", ".fft", ".lua", ".lst"]
LOGICAL_PREFIXES = ("Wave/", "Mp3/", "Map/", "Item/", "Shop/", "Etc/", "Game/",
                    "Icon/", "Character/", "AvatarDeco/", "CharDeco/",
                    "BombDeco/", "IDDeco/", "ObjectTable/", "Attr/",
                    "Theme/", "Prepare/", "mapscript/", "xml/", "Shadow/",
                    "Ladder/", "Effect/", "Slot/", "Level/", "Tutorial/")
KEY_FUNCTIONS = {  # VA -> role (proved by reading the body; see docs/05)
    "0x005A3257": "attach Fx/CharTE/EmoTE packs",
    "0x005DAAB1": "pack .idx+.idd -> .pak (PACK0001)",
    "0x005DACA8": "unpack .pak -> .idx+.idd",
    "0x005DAE90": "read .pak raw sizes",
    "0x005DBFA4": "WDA: unpack-if-needed + attach pack + ObjectTable reload",
    "0x005DC2C5": "WDA: local pack or HTTP download",
    "0x005DC57C": "WDA: logical name -> .pak request",
    "0x0066A4D0": "CImageLib::GetI16 (cache)",
    "0x0066A6A0": "CImageLib::GetJpg (cache)",
    "0x0066A890": "CSoundMan ctor (Miles/AIL)",
    "0x0066AF20": "CSoundMan::PlayWaveById",
    "0x0066B360": "CSoundMan::PlayMp3ByName",
    "0x00674590": "CData::Load (raw/_mm-zlib/XOR+CRC)",
    "0x006749C0": "CPackSysMan::AttachPack (.idd mmap + .idx parse)",
    "0x00673520": "CPackSysMan::FindEntry (reverse pack order, binary search)",
    "0x00673750": "CDataFile::Open(logical name)",
    "0x00673110": "idx XOR-chain decrypt",
    "0x006731A0": "entry XOR-chain decrypt (mask)",
    "0x00678590": "CDataI16::Load",
    "0x00599344": "CDataI16Alpha::Load",
    "0x0059A093": "CDataI16Character::Load (LayerStatic/LayerAdjust)",
    "0x006989C0": "SmartStream save file (ssi1)",
    "0x00699410": "SmartStream load file (ssi1)",
    "0x00593FF6": "fxstock.ini payload -> ShopItem list",
    "0x00594136": "stringtable.ini payload -> id/string map",
    "0x0059426D": "packagemap.ini payload -> PackageMap list",
    "0x00588213": "Attr/ItemAttr parse",
    "0x005C6920": "Attr/BomberAttr parse",
    "0x004E8597": "CGameMapInfoList build from Map/* entries",
    "0x004DFE20": "CDynamicMapMan stream parse (fxdynmapinfo.ssd)",
}

def sha256(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def pe_sections(data):
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    nsec = struct.unpack_from("<H", data, pe + 6)[0]
    opt = struct.unpack_from("<H", data, pe + 20)[0]
    base = struct.unpack_from("<I", data, pe + 24 + 28)[0]
    secs = []
    for i in range(nsec):
        off = pe + 24 + opt + i * 40
        vs, va, rs, rp = struct.unpack_from("<IIII", data, off + 8)
        secs.append((va, rs, rp))
    return base, secs

def va_off(data, base, secs, v):
    r = v - base
    for va, rs, rp in secs:
        if va <= r < va + rs:
            return rp + r - va
    return None

def cstr_at(data, base, secs, v):
    o = va_off(data, base, secs, v)
    if o is None: return None
    e = data.find(b"\0", o)
    return data[o:e].decode("ascii", "replace")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--exe", default=str(DEFAULT_EXE))
    ap.add_argument("--c", default=str(DEFAULT_C))
    ap.add_argument("--out-dir", default=str(REPO / "analysis"))
    a = ap.parse_args()
    exe, cfile = Path(a.exe), Path(a.c)
    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True)
    data = exe.read_bytes()
    lines = cfile.read_text(errors="ignore").splitlines()

    # function markers: line -> VA, and VA -> (start_line, end_line, signature)
    marks = []
    for i, l in enumerate(lines):
        m = re.match(r"//----- \(([0-9A-Fa-f]{8})\)", l)
        if m: marks.append((i + 1, int(m.group(1), 16)))
    funcs = {}
    for idx, (ln, va) in enumerate(marks):
        end = marks[idx + 1][0] - 1 if idx + 1 < len(marks) else len(lines)
        sig = ""
        for j in range(ln, min(ln + 3, len(lines))):
            if "(" in lines[j] and "PyClassInformer" not in lines[j]:
                sig = lines[j].strip()[:200]; break
        funcs[va] = {"va": f"0x{va:08X}", "line_start": ln, "line_end": end,
                     "signature": sig}
    def enclosing(ln):
        prev = None
        for mln, va in marks:
            if mln > ln: break
            prev = va
        return f"0x{prev:08X}" if prev else ""

    # asset-relevant classes from PyClassInformer comments
    classes = {}
    for i, l in enumerate(lines):
        for m in re.finditer(r"\[PyClassInformer\][^\n]*? of ([A-Za-z_][\w:]*)\s*\(([^)]*)\)", l):
            name, bases = m.group(1), m.group(2)
            if ASSET_CLASS_RE.search(name):
                e = classes.setdefault(name, {"name": name, "bases": bases,
                                              "mentions": 0, "first_line": i + 1,
                                              "first_va": enclosing(i + 1)})
                e["mentions"] += 1

    # string literals in C export (with line + enclosing VA)
    lit_re = re.compile(r'"([^"\\]*(?:\\.[^"\\]*)*)"')
    csv_rows, seen = [], set()
    def add_row(s, source, line, va, cat):
        key = (s, source, line)
        if key in seen or not s: return
        seen.add(key)
        csv_rows.append({"string": s, "source": source, "line": line,
                         "enclosing_va": va, "category": cat})
    for i, l in enumerate(lines):
        for m in lit_re.finditer(l):
            s = m.group(1)
            low = s.lower()
            if any(e in low for e in EXTS):
                add_row(s, "c_export", i + 1, enclosing(i + 1), "extension")
            elif s.startswith(LOGICAL_PREFIXES):
                add_row(s, "c_export", i + 1, enclosing(i + 1), "logical_path")

    # ASCII strings in exe (file offset only; VA via sections when in image)
    base, secs = pe_sections(data)
    exe_strings = []
    for m in re.finditer(rb"[\x20-\x7e]{4,}", data):
        s = m.group().decode()
        low = s.lower()
        cat = None
        if any(e in low for e in EXTS) and " " not in s:
            cat = "extension"
        elif s.startswith(LOGICAL_PREFIXES) and " " not in s:
            cat = "logical_path"
        if cat:
            exe_strings.append(s)
            add_row(s, "exe_strings", "", f"fileoff:0x{m.start():X}", cat)

    # Wave ID table: pointer array at VA 0x917F70 (set in CSoundMan init)
    wave = []
    o = va_off(data, base, secs, 0x917F70)
    for i in range(512):
        p = struct.unpack_from("<I", data, o + 4 * i)[0]
        s = cstr_at(data, base, secs, p) if p else None
        if not s or not s.startswith("Wave/"):
            break
        wave.append({"id": i, "logical_name": s})

    # pack attach call sites + keys, and shop-cache request opcodes
    attach = []
    for i, l in enumerate(lines):
        m = re.search(r'sub_6749C0\([^,]+,\s*("[^"]+"|[^,]+?),\s*(0x[0-9A-Fa-f]+)u?\)', l)
        if m and "int __thiscall sub_6749C0" not in l:
            attach.append({"line": i + 1, "va": enclosing(i + 1),
                           "base": m.group(1).strip(), "idx_key": m.group(2)})
    ext_counts = Counter()
    for s in exe_strings:
        for e in EXTS:
            if e in s.lower(): ext_counts[e] += 1

    result = {
        "sources": {"exe": str(exe), "exe_sha256": sha256(exe),
                    "c_export": str(cfile), "c_sha256": sha256(cfile),
                    "c_lines": len(lines), "functions": len(marks)},
        "classes": sorted(classes.values(), key=lambda x: x["name"]),
        "key_functions": [dict(funcs.get(int(k, 16), {"va": k}), role=v)
                          for k, v in KEY_FUNCTIONS.items()],
        "pack_attach_sites": attach,
        "wave_id_table": wave,
        "exe_string_extension_counts": dict(ext_counts),
        "logical_prefix_counts": dict(Counter(
            s.split("/")[0] + "/" for s in set(exe_strings)
            if s.startswith(LOGICAL_PREFIXES))),
        "csv_rows": len(csv_rows),
    }
    (out / "assets.json").write_text(json.dumps(result, indent=1, ensure_ascii=False, sort_keys=True))
    with open(out / "asset_strings.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["string", "source", "line",
                                          "enclosing_va", "category"])
        w.writeheader(); w.writerows(sorted(csv_rows,
                              key=lambda r: (r["category"], r["string"], str(r["line"]))))
    print(f"classes={len(classes)} wave_ids={len(wave)} csv_rows={len(csv_rows)} "
          f"attach_sites={len(attach)} -> {out}/assets.json, {out}/asset_strings.csv")

if __name__ == "__main__":
    main()
