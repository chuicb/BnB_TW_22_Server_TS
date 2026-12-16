#!/usr/bin/env python3
"""Static, read-only parser for BnB (Taiwan client) pack indexes and caches.

Parses only directory/metadata information:
  - CharTE.idx / EmoTE.idx / Fx.idx  (XOR-chain encrypted pack indexes)
  - csysstr.ssd / esfn.ssd / filterstr.ssd / stringtable.ini
    (SmartStream "ssi1" containers)

It never executes or loads any client binary, never reads .idd payloads,
and the JSON output contains counts/statistics plus a few sample keys --
not asset contents and not a copy of any string table.

Format references: docs/05-assets-and-data-formats.md sections 1.2/1.4/5/6.1
and docs/families/04-shop-avatar-inventory.md (recv 193/200/210).

Usage:
    python3 parse_client_files.py [--client-dir DIR] [--out FILE]
Defaults: ~/workspace/bnb-client and
          ~/workspace/bnb-reverse/analysis/client_files.json
"""
from __future__ import annotations

import argparse
import collections
import json
import struct
import sys
import zlib
from pathlib import Path

IDX_KEYS = {
    "Fx.idx": 0x719CAB30,
    "CharTE.idx": 0x5B201FC,
    "EmoTE.idx": 0x5B201FC,
}
SSD_FILES = ["csysstr.ssd", "esfn.ssd", "filterstr.ssd", "stringtable.ini"]
ENCODINGS = ["big5", "utf-8", "cp949", "gbk"]


# --------------------------------------------------------------------------
# .idx
# --------------------------------------------------------------------------
def decrypt_idx(data: bytes, key: int) -> bytes:
    """XOR chain: plain[0]=cipher[0]^key; plain[i]=cipher[i]^plain[i-1].

    Tail bytes (<4) are XORed with the low bytes of the last plain u32.
    """
    out = bytearray(len(data))
    prev = key
    full = len(data) // 4
    for i in range(full):
        cipher = struct.unpack_from("<I", data, i * 4)[0]
        plain = cipher ^ prev
        struct.pack_into("<I", out, i * 4, plain)
        prev = plain
    tail_key = struct.pack("<I", prev)
    for j in range(len(data) % 4):
        out[full * 4 + j] = data[full * 4 + j] ^ tail_key[j]
    return bytes(out)


def parse_idx(path: Path, key: int) -> dict:
    data = path.read_bytes()
    plain = decrypt_idx(data, key)
    first = struct.unpack_from("<I", plain, 0)[0]
    if first != 0:  # old format: count first, no crc field
        version, count, pos, has_crc = 0, first, 4, False
    else:  # versioned format
        version, count = struct.unpack_from("<II", plain, 4)
        pos, has_crc = 12, version == 15
    entries = []
    for _ in range(count):
        name_len = struct.unpack_from("<I", plain, pos)[0]
        pos += 4
        if not 1 <= name_len <= 127:
            raise ValueError(f"{path.name}: bad name_len {name_len} at {pos - 4}")
        name = plain[pos:pos + name_len].decode("ascii")
        pos += name_len
        offset, size, mask = struct.unpack_from("<III", plain, pos)
        pos += 12
        crc = 0
        if has_crc:
            crc = struct.unpack_from("<I", plain, pos)[0]
            pos += 4
        entries.append({"name": name, "offset": offset, "size": size,
                        "mask": mask, "crc": crc})

    names = [e["name"] for e in entries]
    by_offset = sorted(entries, key=lambda e: e["offset"])
    gaps = overlaps = contiguous = 0
    for a, b in zip(by_offset, by_offset[1:]):
        if b["offset"] == a["offset"] + a["size"]:
            contiguous += 1
        elif b["offset"] > a["offset"] + a["size"]:
            gaps += 1
        else:
            overlaps += 1

    prefix_count = collections.Counter(n.split("/")[0] for n in names)
    prefix_bytes = collections.Counter()
    for e in entries:
        prefix_bytes[e["name"].split("/")[0]] += e["size"]

    def sample(pred, limit=10):
        return [{"name": e["name"], "offset": e["offset"], "size": e["size"],
                 "masked": e["mask"] != 0}
                for e in entries if pred(e["name"])][:limit]

    keywords = {}
    for kw in ["xml", "ini", "stock", "package", "string", "shop",
               "attr", "objecttable", "clientdata", "map/", "item", "script"]:
        hits = [e for e in entries if kw in e["name"].lower()]
        keywords[kw] = {"count": len(hits),
                        "sample": [e["name"] for e in hits[:8]]}

    masked = [e for e in entries if e["mask"] != 0]
    mm = [e for e in entries if "_mm" in e["name"]]
    map_names = {e["name"][4:].lower() for e in entries
                 if e["name"].lower().startswith("map/")}
    mm_bases = {e["name"].split("/", 1)[1][:-3].lower() for e in mm
                if e["name"].endswith("_mm")}

    return {
        "file": path.name,
        "file_size": len(data),
        "idx_key": hex(key),
        "header": {"first_u32": first, "version": version, "count": count},
        "parse_consumed_exactly": pos == len(plain),
        "trailing_bytes": len(plain) - pos,
        "entry_count": len(entries),
        "name_len_min": min(map(len, names)),
        "name_len_max": max(map(len, names)),
        "all_names_ascii": all(all(32 <= ord(c) < 127 for c in n) for n in names),
        "duplicate_names": len(names) - len(set(names)),
        "duplicate_names_case_insensitive":
            len(names) - len({n.lower() for n in names}),
        "sorted_case_insensitive": [n.lower() for n in names]
                                   == sorted(n.lower() for n in names),
        "sorted_ascii": names == sorted(names),
        "names_with_extension": [n for n in names
                                 if "." in n.rsplit("/", 1)[-1]],
        "mask_nonzero": len(masked),
        "crc_nonzero": sum(e["crc"] != 0 for e in entries),
        "mask_crc_mismatch": sum((e["mask"] != 0) != (e["crc"] != 0)
                                 for e in entries),
        "masked_prefixes": dict(collections.Counter(
            e["name"].split("/")[0] for e in masked)),
        "masked_sample": [{"name": e["name"], "size": e["size"]}
                          for e in masked[:10]],
        "size_min": min(e["size"] for e in entries),
        "size_max": max(e["size"] for e in entries),
        "size_total": sum(e["size"] for e in entries),
        "inferred_idd_size": max(e["offset"] + e["size"] for e in entries),
        "offset_order_equals_entry_order":
            [e["offset"] for e in entries] == sorted(e["offset"] for e in entries),
        "contiguous_pairs": contiguous,
        "gap_pairs": gaps,
        "overlap_pairs": overlaps,
        "prefix_counts": dict(prefix_count.most_common()),
        "prefix_bytes": dict(prefix_bytes.most_common()),
        "keyword_hits": keywords,
        "mm_entries": {
            "count": len(mm),
            "masked": sum(e["mask"] != 0 for e in mm),
            "prefixes": dict(collections.Counter(
                e["name"].split("/")[0] for e in mm)),
            "bases_matching_map_names": len(mm_bases & map_names),
            "map_names_total": len(map_names),
        },
        "special_entries": sample(
            lambda n: n.split("/")[0] in
            ("Attr", "XML", "ClientData", "ObjectTable"), limit=20),
        "map_sample": sample(lambda n: n.lower().startswith("map/"), limit=10),
        "shop_sample": sample(lambda n: n.startswith("Shop/"), limit=10),
        "item_sample": sample(lambda n: n.startswith("Item/"), limit=10),
        "first_entries": sample(lambda n: True, limit=3),
        "last_entries": [{"name": e["name"], "offset": e["offset"],
                          "size": e["size"], "masked": e["mask"] != 0}
                         for e in entries[-3:]],
        "largest_entries": [{"name": e["name"], "size": e["size"]}
                            for e in sorted(entries,
                                            key=lambda e: -e["size"])[:5]],
    }


# --------------------------------------------------------------------------
# SmartStream (.ssd / stringtable.ini)
# --------------------------------------------------------------------------
def adler_variant(data: bytes) -> int:
    """Adler-32 variant with a=0 initial value (docs/05: init=0).

    Equivalent to zlib.adler32(data, 0). Standard Adler-32 starts a=1.
    """
    return zlib.adler32(data, 0) & 0xFFFFFFFF


def parse_smartstream(path: Path) -> tuple[dict, bytes]:
    data = path.read_bytes()
    magic = data[:4]
    stored_adler = struct.unpack_from("<I", data, 4)[0]
    payload = data[8:]
    magic_byte = payload[0]
    body_len = struct.unpack_from("<I", payload, 1)[0]
    body = payload[5:]
    flag = body[0]
    if flag == 1:
        raw_len_field = struct.unpack_from("<I", body, 1)[0]
        raw = zlib.decompress(body[5:])
    elif flag == 0:
        raw_len_field = None
        raw = body[1:]
    else:
        raise ValueError(f"{path.name}: unknown SmartStream flag {flag}")
    info = {
        "file": path.name,
        "file_size": len(data),
        "magic": magic.decode("ascii", "replace"),
        "stored_adler": hex(stored_adler),
        "adler_init0_matches": adler_variant(payload) == stored_adler,
        "adler_standard_matches":
            (zlib.adler32(payload) & 0xFFFFFFFF) == stored_adler,
        "magic_byte": magic_byte,
        "body_len_field": body_len,
        "body_len_actual": len(body),
        "compression_flag": flag,
        "raw_len_field": raw_len_field,
        "raw_len_actual": len(raw),
    }
    return info, raw


class Reader:
    def __init__(self, raw: bytes):
        self.raw, self.pos = raw, 0

    def u8(self) -> int:
        v = self.raw[self.pos]
        self.pos += 1
        return v

    def u16(self) -> int:
        v = struct.unpack_from("<H", self.raw, self.pos)[0]
        self.pos += 2
        return v

    def u32(self) -> int:
        v = struct.unpack_from("<I", self.raw, self.pos)[0]
        self.pos += 4
        return v

    def string(self) -> bytes:
        ln = self.u32()
        s = self.raw[self.pos:self.pos + ln]
        if len(s) != ln:
            raise ValueError("string overruns buffer")
        self.pos += ln
        return s

    @property
    def consumed_exactly(self) -> bool:
        return self.pos == len(self.raw)


def decode_counts(blobs: list[bytes]) -> dict:
    out = {}
    for enc in ENCODINGS:
        ok = 0
        for b in blobs:
            try:
                b.decode(enc)
                ok += 1
            except UnicodeDecodeError:
                pass
        out[enc] = ok
    return out


def parse_stringtable(raw: bytes) -> dict:
    """recv200 shape: u16 count + (u32 id, string text)*  (docs/05 6.1)."""
    r = Reader(raw)
    count = r.u16()
    ids, texts = [], []
    for _ in range(count):
        ids.append(r.u32())
        texts.append(r.string())
    return {
        "record_shape": "u16 count + (u32 id, string)*",
        "count": count,
        "consumed_exactly": r.consumed_exactly,
        "id_min": min(ids), "id_max": max(ids),
        "ids_unique": len(set(ids)),
        "ids_sorted": ids == sorted(ids),
        "missing_ids_in_range": [i for i in range(min(ids), max(ids) + 1)
                                 if i not in set(ids)],
        "sample_ids": ids[:10],
        "text_len_min": min(map(len, texts)),
        "text_len_max": max(map(len, texts)),
        "text_bytes_total": sum(map(len, texts)),
        "text_decode_ok": decode_counts(texts),
    }


def parse_csysstr(raw: bytes) -> dict:
    """u16 count + (string key, string value)* -- exact-fit parse."""
    r = Reader(raw)
    count = r.u16()
    keys, values = [], []
    for _ in range(count):
        keys.append(r.string())
        values.append(r.string())
    return {
        "record_shape": "u16 count + (string key, string value)*",
        "count": count,
        "consumed_exactly": r.consumed_exactly,
        "duplicate_keys": len(keys) - len(set(keys)),
        "keys_printable_ascii": sum(
            all(32 <= b < 127 for b in k) for k in keys),
        "sample_keys": [k.decode("ascii", "replace") for k in keys[:10]],
        "key_len_min": min(map(len, keys)),
        "key_len_max": max(map(len, keys)),
        "value_len_min": min(map(len, values)),
        "value_len_max": max(map(len, values)),
        "empty_values": sum(len(v) == 0 for v in values),
        "value_decode_ok": decode_counts(values),
    }


def parse_filterstr(raw: bytes) -> dict:
    """u16 count + (u8, string, u32)* -- exact-fit parse; field roles unknown."""
    r = Reader(raw)
    count = r.u16()
    flags, words, tails = [], [], []
    for _ in range(count):
        flags.append(r.u8())
        words.append(r.string())
        tails.append(r.u32())
    return {
        "record_shape": "u16 count + (u8, string, u32)* (roles inferred)",
        "count": count,
        "consumed_exactly": r.consumed_exactly,
        "flag_values": dict(collections.Counter(flags)),
        "tail_values": dict(collections.Counter(tails)),
        "word_len_min": min(map(len, words)),
        "word_len_max": max(map(len, words)),
        "word_decode_ok": decode_counts(words),
    }


def parse_esfn(raw: bytes) -> dict:
    """Tentative: u8 count + (string name, 12 opaque bytes)*.

    Only one record is present, so the tail layout cannot be determined
    from this sample alone.
    """
    r = Reader(raw)
    count = r.u8()
    records = []
    for _ in range(count):
        name = r.string()
        tail = raw[r.pos:]
        records.append({
            "name": name.decode("ascii", "replace"),
            "tail_len": len(tail),
            "tail_hex": tail.hex(),
            "tail_as_u16": list(struct.unpack(
                "<" + "H" * (len(tail) // 2), tail[:len(tail) // 2 * 2])),
            "tail_as_u32": list(struct.unpack(
                "<" + "I" * (len(tail) // 4), tail[:len(tail) // 4 * 4])),
        })
        r.pos = len(raw)
    return {
        "record_shape": "u8 count + (string name, opaque tail)* (tentative)",
        "count": count,
        "consumed_exactly": r.consumed_exactly,
        "records": records,
    }


SSD_PARSERS = {
    "stringtable.ini": parse_stringtable,
    "csysstr.ssd": parse_csysstr,
    "filterstr.ssd": parse_filterstr,
    "esfn.ssd": parse_esfn,
}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--client-dir", type=Path,
                    default=Path.home() / "workspace" / "bnb-client")
    ap.add_argument("--out", type=Path,
                    default=Path.home() / "workspace" / "bnb-reverse"
                    / "analysis" / "client_files.json")
    args = ap.parse_args()

    result: dict = {"packs": {}, "smartstream": {}}
    for name, key in IDX_KEYS.items():
        result["packs"][name] = parse_idx(args.client_dir / name, key)
    # cross-pack duplicate logical names (case-insensitive)
    seen: dict[str, list[str]] = collections.defaultdict(list)
    # duplicate detection needs full name lists; recompute cheaply
    name_lists = {}
    for name, key in IDX_KEYS.items():
        plain = decrypt_idx((args.client_dir / name).read_bytes(), key)
        count = struct.unpack_from("<I", plain, 8)[0]
        pos, names = 12, []
        for _ in range(count):
            nl = struct.unpack_from("<I", plain, pos)[0]
            pos += 4
            names.append(plain[pos:pos + nl].decode("ascii").lower())
            pos += nl + 16
        name_lists[name] = names
        for n in names:
            seen[n].append(name)
    result["cross_pack_duplicate_names"] = {
        n: packs for n, packs in seen.items() if len(packs) > 1}

    for name in SSD_FILES:
        info, raw = parse_smartstream(args.client_dir / name)
        info.update(SSD_PARSERS[name](raw))
        result["smartstream"][name] = info

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2)
                        + "\n", encoding="utf-8")
    for name, info in result["packs"].items():
        print(f"{name}: {info['entry_count']} entries, "
              f"inferred .idd {info['inferred_idd_size']} bytes, "
              f"masked {info['mask_nonzero']}")
    for name, info in result["smartstream"].items():
        print(f"{name}: count={info.get('count')} "
              f"adler_ok={info['adler_init0_matches']} "
              f"exact={info.get('consumed_exactly')}")
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
