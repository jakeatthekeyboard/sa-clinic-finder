#!/usr/bin/env python3
"""service-basis.py: which service claims have a source, and which facilities do we
have evidence are public? (Garth, 2026-12-26; replaces the private-only #2100 rule.)

The first import (merge_facilities.py in the pipeline repo) gave every clinic and
hospital a default set of services and called any plain "clinic" public. Neither was
evidence. This script compares every true service flag, and the public/private status,
with sources we hold for THAT facility, and writes src/data/service-basis.json.

EACH TRUE FLAG LANDS IN EXACTLY ONE BUCKET
  recorded   the facility's own OpenStreetMap record names the service
  inferred   no record, but we hold evidence the facility is public. Pages show it
             apart from recorded services, labelled as not confirmed
  withheld   no record, and no evidence the facility is public. Never shown

PUBLIC STATUS (`status`)
  public     OpenStreetMap operator:type or operator names government, or the Department
             of Health register gives government ownership
  private    our record says private, or the register does
  unknown    no evidence either way, or the two sources disagree
`operator_type: public` in facilities.json is NOT evidence: the import defaulted it.

No flag in facilities.json is edited. Withholding is not a denial.

MODES
  (default)  regenerate src/data/service-basis.json
  --check    exit 1 if the committed file differs from a fresh derivation. A source that
             exists but does not parse is a hard failure, never "absent".
"""
import argparse, gzip, json, pathlib, re, sys

REPO = pathlib.Path(__file__).resolve().parent.parent
FAC = REPO / "src/data/facilities.json"
OUT = REPO / "src/data/service-basis.json"
CAPS = REPO / "data/capture/osm-tags"
MATCHES = REPO / "src/data/govt-register.json"
REGISTER = REPO / "data/capture/govt-register/register-latest.json.gz"
ID_RE = re.compile(r"^zaf_(node|way|relation|nodes)_(\d+)$")

# flag -> pattern tested against each healthcare:speciality token. It must name the
# service itself: "general" or "infectious_diseases" evidences nothing here.
EVIDENCE = {
    "arv_treatment": r"\barvs?\b|anti-?retro",
    "hiv_testing": r"hiv (counselling and )?test|\bvct\b|\bhct\b",
    "tb_treatment": r"^tb\b(?! screening)|tubercul",
    "family_planning": r"family planning|contracep",
    "immunisation": r"vaccinat|immuni[sz]ation",
    "chronic_medication": r"^chronic",
    "maternity_antenatal": r"matern|obstet|antenatal|midwi",
    "dental": r"^dent|dental",
    "mental_health": r"psychiat|\bmental health",
    "child_health": r"paediat|pediat|child health",
    "emergency_24h": r"^emergency|casualty",
}
PUBLIC_OPERATOR = re.compile(
    r"department of health|dept\.? of health|government|municipal", re.I)
BUCKETS = ("recorded", "inferred", "withheld")


def osm_key(rec):
    m = ID_RE.match(rec.get("facility_id", "") or "")
    if not m:
        return None
    return f"{'node' if m.group(1) == 'nodes' else m.group(1)}:{m.group(2)}"


def newest_capture():
    caps = sorted(CAPS.glob("*.json")) if CAPS.exists() else []
    if not caps:
        print("[SKIP] no OSM tag capture under data/capture/osm-tags", file=sys.stderr)
        raise SystemExit(2)
    return caps[-1]


def read_json(path, gz=False):
    try:
        raw = path.read_bytes()
        return json.loads(gzip.decompress(raw) if gz else raw)
    except (OSError, ValueError) as e:
        print(f"[FAILED] {path.name} is missing or unreadable: {e}", file=sys.stderr)
        raise SystemExit(1)


def names_service(flag, tags):
    if flag == "emergency_24h" and (tags.get("emergency") or "").lower() == "yes":
        return True
    toks = [re.sub(r"[_\s]+", " ", t).strip().lower()
            for t in (tags.get("healthcare:speciality") or "").split(";")]
    return any(re.search(EVIDENCE[flag], t) for t in toks if t)


def status(rec, tags, ownership):
    if rec.get("operator_type") == "private":
        return "private"
    op_type = (tags.get("operator:type") or "").lower()
    osm_private = "private" in op_type
    osm_public = not osm_private and (
        "government" in op_type or "public" in op_type
        or bool(PUBLIC_OPERATOR.search(tags.get("operator") or "")))
    reg_public = ownership.startswith("Gov ")
    reg_private = ownership == "Private"
    if osm_public and reg_private or osm_private and reg_public:
        return "unknown"
    if osm_private or reg_private:
        return "private"
    return "public" if osm_public or reg_public else "unknown"


def derive():
    cap_path = newest_capture()
    cap = read_json(cap_path)
    if "tags" not in cap:
        print(f"[FAILED] {cap_path.name} has no tags", file=sys.stderr)
        raise SystemExit(1)
    matches = read_json(MATCHES)["matches"]
    register = read_json(REGISTER, gz=True)

    buckets = {b: {k: [] for k in EVIDENCE} for b in BUCKETS}
    statuses = {"public": [], "private": [], "unknown": []}
    for r in read_json(FAC):
        tags = cap["tags"].get(osm_key(r) or "", {})
        uid = matches.get(r["facility_id"], {}).get("uid")
        st = status(r, tags, (register.get(uid) or {}).get("ownership") or "")
        statuses[st].append(r["slug"])
        for flag, on in r["services"].items():
            if not on:
                continue
            if flag not in EVIDENCE:
                print(f"[FAILED] no evidence rule for service {flag!r}", file=sys.stderr)
                raise SystemExit(1)
            b = ("recorded" if names_service(flag, tags)
                 else "inferred" if st == "public" else "withheld")
            buckets[b][flag].append(r["slug"])

    return {
        "_comment": "GENERATED by tools/service-basis.py. Do not hand-edit. recorded: the "
                    "facility's own OpenStreetMap record names the service. inferred: no "
                    "record, but evidence the facility is public; shown as not confirmed. "
                    "withheld: neither; never shown. Withholding is not a denial.",
        "derived_from": cap_path.name,
        "counts": {
            "status": {k: len(v) for k, v in statuses.items()},
            **{b: {k: len(v) for k, v in buckets[b].items()} for b in BUCKETS},
        },
        "status": {k: sorted(v) for k, v in statuses.items()},
        **{b: {k: sorted(v) for k, v in buckets[b].items()} for b in BUCKETS},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    fresh = derive()
    if not a.check:
        OUT.write_text(json.dumps(fresh, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[OK] wrote {OUT.relative_to(REPO)}: {json.dumps(fresh['counts'])}")
        return 0
    have = read_json(OUT)
    problems = []
    for section in ("status", *BUCKETS):
        for key, want in fresh[section].items():
            moved = set(want) ^ set(have.get(section, {}).get(key, []))
            problems += [f"{section}.{key}: {s}" for s in sorted(moved)]
    if problems:
        print(f"[FAILED] service-basis: {len(problems)} entries differ from the sources",
              file=sys.stderr)
        for p in problems[:50]:
            print("  " + p, file=sys.stderr)
        print("  Regenerate with: python3 tools/service-basis.py", file=sys.stderr)
        return 1
    print(f"[PASS] service-basis matches {fresh['derived_from']} and the DoH register")
    return 0


if __name__ == "__main__":
    sys.exit(main())
