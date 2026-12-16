#!/usr/bin/env python3
"""Phase-2 semantics merge: fold analysis/semantics_*.json into the opcode registry.

Inputs (all under analysis/):
  opcode_registry.json            (from extract_opcode_registry.py)
  semantics_01..06_*.json         (per-family semantic entries; variants allowed)
  semantics_07_coordinator_gapfill.json (rows no family claimed)
  semantics_06_coverage_map.json  (suggested primary family per registry row)

Outputs:
  opcode_registry.json/.csv       (rows gain family/semantic_* columns)
  semantics_summary.json          (entry-level + primary-row-level counts)

Rules (no inflation):
  * Original RTTI `name`/`name_confidence` are never overwritten: only 3 packet
    names are proved. Family labels go in `semantic_name` with their own
    `semantic_name_confidence`.
  * One primary entry per registry row: prefer the coverage-map family, then
    higher semantic confidence, then more fields. All other entries for the
    same (direction, opcode) are listed in `cross_families`/`semantics_sources`
    (stage/strategy variants live in the family JSONs, not merged here).
  * Registry rows with no semantic entry keep family from the coverage map
    (or "unknown") and semantic_confidence="unknown", explicitly.
Idempotent: re-running produces identical output. extract_opcode_registry.py
calls apply() after writing, so the full pipeline stays re-runnable.
"""
import collections
import csv
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANALYSIS = os.path.join(ROOT, "analysis")
CONF_RANK = {"proved": 3, "inferred": 2, "unknown": 1}
FAMILY_NAMES = {
    "01": "01-login", "02": "02-lobby-room", "03": "03-ingame",
    "04": "04-shop", "05": "05-chat", "06": "06-misc", "07": "07-gapfill",
    "08": "08-variants",
}

# Phase 3 implementation-readiness rating (separate from semantic
# confidence; it does NOT lower the user's gate, it only quantifies it).
# Core flow = login -> channel -> lobby -> room -> game -> settlement.
# Families 01/02/03 are core by default minus explicit long-tail modes;
# shop/chat/misc are long-tail for the core-flow statistic.
CORE_FAMILIES = {"01-login": "login-channel", "02-lobby-room": "lobby-room",
                 "03-ingame": "game-settlement"}
LONGTAIL_KEYWORDS = (
    "china", "register", "recovery", "real_name", "ssn", "curse",
    "guild", "ladder", "admin", "practice", "chatting_room", "pc_room",
    "rabbit", "kart", "bula", "event2004", "timebomb", "invite",
    "stageclear", "npc", "mission",
)


def readiness(row, primary):
    """Return (core_flow, flow_stage, rating, assumptions)."""
    fam = row.get("family", "unknown")
    name = (row.get("semantic_name") or "").lower()
    stage = CORE_FAMILIES.get(fam)
    core = bool(stage) and not any(k in name for k in LONGTAIL_KEYWORDS)
    if not core:
        stage = "long-tail"
    fields = (primary or {}).get("fields", [])
    conditional = sum(1 for fl in fields
                      if "?" in str(fl.get("type", ""))
                      or "conditional" in str(fl.get("name", "")).lower())
    total = row.get("field_count", 0)
    unknown = row.get("fields_unknown", 0)
    ratio = (unknown / total) if total else 0.0
    assumptions = []
    if row.get("semantic_confidence_strict") == "proved" and unknown == 0 \
            and conditional == 0:
        rating = "ready"
    elif row.get("semantic_confidence") in ("proved", "inferred") \
            and ratio <= 0.5:
        rating = "ready-with-assumptions"
        if row.get("semantic_confidence") != "proved":
            assumptions.append("purpose/name inferred, not proved")
        if unknown:
            assumptions.append(
                f"{unknown}/{total} fields unknown: send zero/default, "
                "ignore on receive")
        if conditional:
            assumptions.append(
                f"{conditional} conditional field(s): default branch assumed")
        if total == 0:
            assumptions.append("empty layout assumed (signal-like)")
    else:
        rating = "blocked"
        if row.get("semantic_confidence") == "unknown":
            assumptions.append("packet purpose unknown")
        if ratio > 0.5:
            assumptions.append(
                f"{unknown}/{total} fields unknown (>50%)")
        if conditional:
            assumptions.append(
                f"{conditional} conditional field(s) unresolved")
    return core, stage, rating, "; ".join(assumptions)


def norm_direction(entry):
    d = entry.get("direction", "")
    ch = str(entry.get("channel", "")).lower()
    if "udp" in ch:
        return "send_udp" if d in ("send", "c2s", "send_tcp") else "recv_udp"
    if "connect" in ch:
        return "recv_connect" if d in ("recv", "s2c", "recv_tcp") else "send_connect"
    return "send_tcp" if d in ("send", "c2s", "send_tcp") else "recv_tcp"


def family_code(family):
    return str(family)[:2]


def load_entries():
    entries = []
    for path in sorted(glob.glob(os.path.join(ANALYSIS, "semantics_0[1-7]_*.json"))):
        if "coverage" in path:
            continue
        with open(path) as f:
            data = json.load(f)
        for e in data:
            e = dict(e)
            e["_source"] = os.path.basename(path)
            e["_nd"] = norm_direction(e)
            entries.append(e)
    return entries


def load_coverage():
    path = os.path.join(ANALYSIS, "semantics_06_coverage_map.json")
    cov = {}
    if os.path.exists(path):
        with open(path) as f:
            for c in json.load(f):
                cov[(c["direction"], c["opcode"], c.get("mechanism"))] = c
                cov.setdefault((c["direction"], c["opcode"], None), c)
    return cov


def pick_primary(candidates, suggested_code):
    def key(e):
        return (
            1 if family_code(e.get("family", "")) == suggested_code else 0,
            CONF_RANK.get(e.get("semantic_confidence"), 0),
            len(e.get("fields", [])),
        )
    return max(candidates, key=key)


def apply(analysis_dir=ANALYSIS):
    reg_path = os.path.join(analysis_dir, "opcode_registry.json")
    with open(reg_path) as f:
        doc = json.load(f)
    entries = load_entries()
    cov = load_coverage()
    by_key = collections.defaultdict(list)
    for e in entries:
        by_key[(e["_nd"], e["opcode"])].append(e)

    for row in doc["rows"]:
        c = cov.get((row["direction"], row["opcode"], row["mechanism"])) or \
            cov.get((row["direction"], row["opcode"], None))
        suggested = family_code(c["suggested_family"]) if c and c.get("suggested_family") != "unknown" else None
        cands = by_key.get((row["direction"], row["opcode"]), [])
        if cands:
            primary = pick_primary(cands, suggested)
            fam_src = primary.get("suggested_family") or primary.get("family", "")
            fam = FAMILY_NAMES.get(family_code(fam_src), str(fam_src or "unknown"))
            fields = primary.get("fields", [])
            fc = collections.Counter(fl.get("confidence", "unknown") for fl in fields)
            row["family"] = fam
            row["semantic_name"] = primary.get("name", "")
            row["semantic_name_confidence"] = primary.get("name_confidence", "unknown")
            row["semantic_confidence"] = primary.get("semantic_confidence", "unknown")
            row["field_count"] = len(fields)
            row["fields_proved"] = fc.get("proved", 0)
            row["fields_inferred"] = fc.get("inferred", 0)
            row["fields_unknown"] = fc.get("unknown", 0)
            row["semantics_sources"] = sorted(set(e["_source"] for e in cands))
            row["cross_families"] = sorted(set(
                FAMILY_NAMES.get(family_code(e.get("family", "")), str(e.get("family")))
                for e in cands) - {fam})
            row["semantic_entry_count"] = len(cands)
            # Strict normalization: families differed on "proved" (purpose
            # proved vs every field proved). Strict proved requires the
            # family verdict proved AND zero unknown fields.
            row["semantic_confidence_strict"] = (
                "proved" if row["semantic_confidence"] == "proved"
                and row["fields_unknown"] == 0 else
                "inferred" if row["semantic_confidence"] in ("proved", "inferred")
                else "unknown")
            (row["core_flow"], row["flow_stage"], row["readiness"],
             row["readiness_assumptions"]) = readiness(row, primary)
        else:
            row["family"] = FAMILY_NAMES.get(suggested, "unknown") if suggested else "unknown"
            row["semantic_name"] = ""
            row["semantic_name_confidence"] = "unknown"
            row["semantic_confidence"] = "unknown"
            row["field_count"] = 0
            row["fields_proved"] = row["fields_inferred"] = row["fields_unknown"] = 0
            row["semantics_sources"] = []
            row["cross_families"] = []
            row["semantic_entry_count"] = 0
            row["semantic_confidence_strict"] = "unknown"
            (row["core_flow"], row["flow_stage"], row["readiness"],
             row["readiness_assumptions"]) = readiness(row, None)

    summary = build_summary(doc["rows"], entries)
    doc["summary"]["semantics_coverage"] = summary["primary_rows"]
    with open(reg_path, "w") as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)

    csv_path = os.path.join(analysis_dir, "opcode_registry.csv")
    cols = ["direction", "channel", "channel_candidate", "channel_confidence",
            "mechanism", "opcode", "name", "name_confidence", "family",
            "semantic_name", "semantic_name_confidence", "semantic_confidence",
            "semantic_confidence_strict",
            "field_count", "fields_proved", "fields_inferred", "fields_unknown",
            "semantic_entry_count", "core_flow", "flow_stage", "readiness",
            "readiness_assumptions", "cross_families", "semantics_sources",
            "site_count", "evidence_va", "evidence_lines", "functions", "status"]
    with open(csv_path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in doc["rows"]:
            w.writerow([
                ";".join(r[c]) if isinstance(r.get(c), list) and c not in
                ("evidence_va", "evidence_lines", "functions")
                else ";".join(r["evidence_va"]) if c == "evidence_va"
                else ";".join(str(x) for x in r["evidence_lines"]) if c == "evidence_lines"
                else " | ".join(r["functions"]) if c == "functions"
                else r.get(c, "")
                for c in cols])

    with open(os.path.join(analysis_dir, "semantics_summary.json"), "w") as f:
        json.dump(summary, f, indent=1, ensure_ascii=False)
    return summary


def build_summary(rows, entries):
    def counter(items, key):
        return dict(sorted(collections.Counter(key(x) for x in items).items()))

    primary = {
        "registry_rows": len(rows),
        "rows_with_semantic_entry": sum(1 for r in rows if r["semantic_entry_count"] > 0),
        "rows_without_semantic_entry": sum(1 for r in rows if r["semantic_entry_count"] == 0),
        "by_direction_semantic_confidence": counter(
            rows, lambda r: f"{r['direction']}:{r['semantic_confidence']}"),
        "by_family": counter(rows, lambda r: r["family"]),
        "by_direction_semantic_confidence_strict": counter(
            rows, lambda r: f"{r['direction']}:{r['semantic_confidence_strict']}"),
        "by_family_semantic_confidence_strict": counter(
            rows, lambda r: f"{r['family']}:{r['semantic_confidence_strict']}"),
        "by_family_semantic_confidence": counter(
            rows, lambda r: f"{r['family']}:{r['semantic_confidence']}"),
        "primary_fields": {
            "total": sum(r["field_count"] for r in rows),
            "proved": sum(r["fields_proved"] for r in rows),
            "inferred": sum(r["fields_inferred"] for r in rows),
            "unknown": sum(r["fields_unknown"] for r in rows),
        },
        "rtti_proved_names": sum(1 for r in rows if r["name_confidence"] == "proved"),
        "readiness": {
            "all": counter(rows, lambda r: r.get("readiness", "blocked")),
            "core_flow": counter(
                [r for r in rows if r.get("core_flow")],
                lambda r: r.get("readiness", "blocked")),
            "core_flow_total": sum(1 for r in rows if r.get("core_flow")),
            "long_tail": counter(
                [r for r in rows if not r.get("core_flow")],
                lambda r: r.get("readiness", "blocked")),
            "long_tail_total": sum(1 for r in rows if not r.get("core_flow")),
            "by_stage": counter(
                rows, lambda r: f"{r.get('flow_stage')}:{r.get('readiness')}"),
            "by_family": counter(
                rows, lambda r: f"{r['family']}:{r.get('readiness')}"),
        },
    }
    entry_level = {
        "entries_total": len(entries),
        "unique_direction_opcode": len(set((e["_nd"], e["opcode"]) for e in entries)),
        "by_family_entries": counter(entries, lambda e: FAMILY_NAMES.get(
            family_code(e.get("family", "")), str(e.get("family")))),
        "by_direction_semantic_confidence": counter(
            entries, lambda e: f"{e['_nd']}:{e.get('semantic_confidence')}"),
        "fields_total": sum(len(e.get("fields", [])) for e in entries),
        "fields_by_confidence": counter(
            [fl for e in entries for fl in e.get("fields", [])],
            lambda fl: fl.get("confidence", "unknown")),
        "non_registry_entries": counter(
            [e for e in entries if e["_nd"] in ("recv_udp", "recv_connect")],
            lambda e: e["_nd"]),
    }
    return {"generated_by": "scripts/apply_semantics.py",
            "primary_rows": primary, "entry_level": entry_level}


if __name__ == "__main__":
    print(json.dumps(apply(), indent=1, ensure_ascii=False))
