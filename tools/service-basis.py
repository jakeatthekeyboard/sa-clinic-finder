#!/usr/bin/env python3
"""service-basis.py — derive, and then GUARD, the basis of the public-programme
service flags, and withhold the type-inferred ones on PRIVATE facilities (#2100).

WHY
---
The original OSM import (projects/sa-clinic-finder-idea_2026_0257/data/scripts/
merge_facilities.py ~L120-L135, in the pipeline repo) set `immunisation`,
`family_planning` and `hiv_testing` on ANY `amenity=clinic`, and a hospital block
set `chronic_medication` and `immunisation`; ARV/TB come from the same type
defaults. Its own comment says why: "Public clinics in SA generally offer these
baseline services". That is defensible for the PUBLIC system, where the national
programmes put ARVs, TB care, HIV testing, contraception and the EPI schedule in
every clinic. It ran before `operator_type` was known, so the same defaults landed
on private pharmacies, day hospitals, a rehab and a GP practice, and those pages
listed them under /services/arv-treatment and friends beside public clinics where
the treatment is free. #2095 (Changes Addiction Rehab) was an owner-reported case.

WHAT THIS DOES, AND DELIBERATELY DOES NOT DO
--------------------------------------------
It does NOT edit `services` in facilities.json. Setting a flag false asserts the
facility does NOT offer the service, and we do not know that — a Clicks clinic may
well test for HIV. What we know is that the claim on a private record rests on a
default written for public clinics, so it is not ours to publish.

For each scoped flag it records the records whose OWN OpenStreetMap element names
that service in `healthcare:speciality` (`osm_confirmed`). Everything else holding
the flag is type-inferred. src/data/service-basis.ts reads this file and
src/data/helpers.ts `providesService` withholds an INFERRED flag on a record whose
`operator_type` is `private`, so the chip, the service listing and every count drop
it together. Public and unknown-operator records are untouched: the inference is
the national programme, and the 227 `unknown` records are mostly public clinics
whose operator OSM never recorded (#1150 made the same call for the type editorial).

THE MAPPING IS DELIBERATELY NARROW
----------------------------------
A token counts only when it names the service itself. `general`, `community`,
`primary_health_care` and `infectious_diseases` do NOT confirm ARVs or HIV testing
— nothing in OSM evidences those two, so on a private record they are always
withheld, which is the honest measurement rather than a defect of the map.
`emergency_24h` is out of scope: it has its own basis file and guard (#1349,
tools/emergency-basis.py), and a private hospital's casualty is a different claim.

MODES
-----
  (default)  regenerate src/data/service-basis.json from the newest capture
  --check    exit 1 if the committed file disagrees with a fresh derivation —
             i.e. facilities.json or the OSM capture moved and the withheld set
             was not re-derived. A capture that exists but does not parse is a
             hard failure, never "absent" (feedback_unreadable_is_not_absent).
"""
import argparse, json, pathlib, re, sys

REPO = pathlib.Path(__file__).resolve().parent.parent
FAC = REPO / "src/data/facilities.json"
OUT = REPO / "src/data/service-basis.json"
CAPS = REPO / "data/capture/osm-tags"
ID_RE = re.compile(r"^zaf_(node|way|relation|nodes)_(\d+)$")

# flag -> the healthcare:speciality tokens that name it. An EMPTY tuple is a
# decision, not an omission: no OSM token evidences the service.
EVIDENCE = {
    "arv_treatment": (),
    "hiv_testing": (),
    "tb_treatment": ("tb_treatment", "tb_hospital", "tuberculosis"),
    "family_planning": ("family_planning",),
    "immunisation": ("vaccination", "immunisation", "immunization"),
}
# `chronic_medication` is deliberately NOT in scope: a retail pharmacy dispensing
# chronic scripts (and acting as a CCMDD pickup point) is the one service the
# private records here most plausibly DO offer, and the #2100 defect is the five
# public-PROGRAMME flags above.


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


def derive():
    cap_path = newest_capture()
    try:
        cap = json.loads(cap_path.read_text(encoding="utf-8"))
        tags = cap["tags"]
    except (json.JSONDecodeError, KeyError) as e:
        print(f"[FAILED] {cap_path.name} exists but is unreadable: {e}", file=sys.stderr)
        raise SystemExit(1)
    facs = json.loads(FAC.read_text(encoding="utf-8"))

    confirmed = {k: [] for k in EVIDENCE}
    withheld = {k: [] for k in EVIDENCE}
    for r in facs:
        spec = (tags.get(osm_key(r) or "", {}).get("healthcare:speciality") or "")
        toks = {t.strip().lower() for t in spec.split(";") if t.strip()}
        for flag, words in EVIDENCE.items():
            if not r["services"].get(flag):
                continue
            if toks & set(words):
                confirmed[flag].append(r["slug"])
            elif r.get("operator_type") == "private":
                withheld[flag].append(r["slug"])

    return {
        "_comment": "GENERATED by tools/service-basis.py — do not hand-edit (#2100). "
                    "osm_confirmed: the record's own OSM healthcare:speciality names "
                    "the service. Every other true flag in scope rests on the import's "
                    "public-clinic type default; on operator_type=private records those "
                    "are WITHHELD from rendering (listed in withheld_private). No flag in "
                    "facilities.json is edited — withholding is not a denial.",
        "derived_from": cap_path.name,
        "captured_at": cap.get("captured_at"),
        "scope": sorted(EVIDENCE),
        "counts": {
            "osm_confirmed": {k: len(v) for k, v in confirmed.items()},
            "withheld_private": {k: len(v) for k, v in withheld.items()},
            "withheld_private_records": len({s for v in withheld.values() for s in v}),
        },
        "osm_confirmed": {k: sorted(v) for k, v in confirmed.items()},
        "withheld_private": {k: sorted(v) for k, v in withheld.items()},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    fresh = derive()

    if not a.check:
        OUT.write_text(json.dumps(fresh, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        c = fresh["counts"]
        print(f"[OK] wrote {OUT.relative_to(REPO)} — withheld on "
              f"{c['withheld_private_records']} private records: {c['withheld_private']}")
        return 0

    if not OUT.exists():
        print(f"[FAILED] {OUT.relative_to(REPO)} is missing — private records would "
              "publish public-clinic default services", file=sys.stderr)
        return 1
    try:
        have = json.loads(OUT.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        print(f"[FAILED] {OUT.relative_to(REPO)} exists but does not parse: {e}", file=sys.stderr)
        return 1

    problems = []
    for bucket in ("osm_confirmed", "withheld_private"):
        for flag in EVIDENCE:
            want, got = set(fresh[bucket][flag]), set(have.get(bucket, {}).get(flag, []))
            for s in sorted(want - got):
                problems.append(f"MISSING  {bucket}.{flag}: {s}")
            for s in sorted(got - want):
                problems.append(f"STALE    {bucket}.{flag}: {s}")
    if problems:
        print(f"[FAILED] service-basis: {len(problems)} entr(ies) disagree with a fresh "
              "derivation", file=sys.stderr)
        for p in problems:
            print("  " + p, file=sys.stderr)
        print("  Regenerate with: python3 tools/service-basis.py", file=sys.stderr)
        return 1
    print(f"[PASS] service-basis — matches {fresh['derived_from']}; "
          f"{fresh['counts']['withheld_private_records']} private records withhold "
          "type-inferred public-programme services")
    return 0


if __name__ == "__main__":
    sys.exit(main())
