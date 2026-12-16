#!/usr/bin/env python3
"""Phase-3 coordinator merge: fold variant corrections (semantics_08) and
structure usage-join expansions (structures.json upgrade_suggestions) into
the per-family semantics_0[1-7] entries. Idempotent: transformations key
on target (direction, opcode) and overwrite with the same values.
Run before scripts/apply_semantics.py (extract_opcode_registry calls it).
"""
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANALYSIS = os.path.join(ROOT, "analysis")


def nd(d):
    return "send" if d in ("send", "c2s", "send_tcp") else "recv"


def load(name):
    with open(os.path.join(ANALYSIS, name)) as f:
        return json.load(f)


def save(name, data):
    with open(os.path.join(ANALYSIS, name), "w") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")


def struct_fields(structures, idx, prefix=""):
    out = []
    for i, fl in enumerate(structures[idx]["fields"]):
        if "not wire" in fl["name"] or fl.get("wire") is False:
            continue
        out.append({
            "index": len(out),
            "type": prefix + str(fl["type"]).split(" (")[0],
            "name": fl["name"],
            "confidence": fl["confidence"],
            "evidence": "docs/families/09-structure-usage-joins.md "
                        f"offset {fl.get('offset', fl.get('index'))}",
        })
    return out


def main():
    files = {}
    for path in sorted(glob.glob(os.path.join(ANALYSIS, "semantics_0[1-7]_*.json"))):
        if "coverage" in path:
            continue
        files[os.path.basename(path)] = load(os.path.basename(path))

    def entries(direction, opcode):
        for name, data in files.items():
            for e in data:
                if nd(e["direction"]) == direction and e["opcode"] == opcode:
                    yield name, e

    # --- B: variant corrections (name/confidence; fields where better) ---
    replace_fields = {("send", 73), ("send", 148)}
    for v in load("semantics_08_variants.json")["entries"]:
        for _name, e in entries(nd(v["direction"]), v["opcode"]):
            e["name"] = v["name"]
            e["name_confidence"] = v["name_confidence"]
            e["semantic_confidence"] = v["semantic_confidence"]
            if (nd(v["direction"]), v["opcode"]) in replace_fields:
                e["fields"] = v["fields"]
            if "semantics-08" not in str(e.get("evidence_refs", "")):
                e["evidence_refs"] = (str(e.get("evidence_refs", "")) +
                                      "; evidence/semantics-08-variants.md").strip("; ")

    # --- C: structure expansions ---
    structures = load("structures.json")["structures"]
    # structures order: ShopItem, CGameSessionSlot, PUserInfoResult,
    # UserListEntry, UserItem, InventoryRecord, AvatarContext, DynamicMap, MapName
    for _n, e in entries("recv", 193):  # fxstock ShopItem records
        e["fields"] = ([{"index": 0, "type": "u16", "name": "record_count",
                         "confidence": "proved",
                         "evidence": "SmartStream count; docs/families/09"}] +
                       [dict(f, index=i + 1) for i, f in
                        enumerate(struct_fields(structures, 0, "repeat:"))])
    for _n, e in entries("recv", 70):  # PUserInfoResult 52 wire fields
        e["fields"] = struct_fields(structures, 2)
        e["semantic_confidence"] = "inferred"
    for opcode in (82, 85):  # room_badge_type
        for _n, e in entries("recv", opcode):
            for f in e["fields"]:
                if f["name"] == "field_u8_entry96":
                    f["name"] = "room_badge_type"
                    f["confidence"] = "inferred"
                    f["evidence"] += "; values 10-13 icon, docs/families/09"
    for _n, e in entries("recv", 84):  # corrected short-entry order
        order = ["room_list_index", "session_id", "room_title", "locked_flag",
                 "room_mode", "current_players", "max_players",
                 "room_badge_type", "guild_id", "guild_flag"]
        by_name = {f["name"]: f for f in e["fields"]}
        fields = []
        for i, nm in enumerate(order):
            if nm == "room_badge_type":
                fields.append({"index": i, "type": "u8", "name": nm,
                               "confidence": "inferred",
                               "evidence": "entry+96; docs/families/09 recv84 correction"})
            elif nm in by_name:
                f = dict(by_name[nm]); f["index"] = i; fields.append(f)
        e["fields"] = fields  # playing_flag/map_id are local defaults, not wire
    for _n, e in entries("recv", 63):  # UserItem list
        e["name"] = "user_item_list_63"
        e["semantic_confidence"] = "inferred"
        e["fields"] = ([{"index": 0, "type": "u16", "name": "count",
                         "confidence": "proved", "evidence": "docs/families/09"}] +
                       [dict(f, index=i + 1) for i, f in
                        enumerate(struct_fields(structures, 4, "repeat:"))])
    for _n, e in entries("recv", 194):  # inventory renames
        renames = {"shopItemId": ("user_item_id", "proved"),
                   "quantityOrInstance_+96": ("quantity", "inferred"),
                   "unknown_+176": ("remaining_period_hours", "proved"),
                   "unknownFlag_+200": ("state_flag", "proved")}
        for f in e["fields"]:
            if f["name"] in renames:
                f["name"], f["confidence"] = renames[f["name"]]
                f["evidence"] = str(f.get("evidence", "")) + "; docs/families/09"
    for opcode in (220, 221):  # avatar context 9 fields
        for _n, e in entries("recv", opcode):
            tail = [f for f in e["fields"] if f["name"].startswith("tail")]
            e["fields"] = struct_fields(structures, 6) + [
                dict(f, index=9 + i) for i, f in enumerate(tail)]
    # recv66/69 entries are room/user list pages: expand entry record only
    # for 69 (UserListEntry); 66 room entries already detailed via recv82.
    for _n, e in entries("recv", 69):
        head = [f for f in e["fields"] if f["name"] in ("page_index", "entry_count")]
        e["fields"] = head + [dict(f, index=len(head) + i) for i, f in
                              enumerate(struct_fields(structures, 3, "repeat:"))]

    for name, data in files.items():
        save(name, data)
    print("merged phase3 semantics into", ", ".join(sorted(files)))


if __name__ == "__main__":
    main()
