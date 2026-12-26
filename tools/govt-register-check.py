#!/usr/bin/env python3
"""Compare ClinicFinder's facilities against the Department of Health's own facility list.

WHY THIS EXISTS
---------------
Every facility on clinicfinder.co.za comes from OpenStreetMap (OSM). `osm-drift-check.py`
re-asks OSM, but it can only see what OSM volunteers have edited. When the GOVERNMENT
closes, renames or re-registers a clinic, OSM may never hear about it, and nothing on
this site would notice.

The National Department of Health publishes its facility list (synced from the Master
Facility List) through the NDoH Data Dictionary at dd.dhmis.org, as a public CSV that
needs no login:

    https://dd.dhmis.org/data-dictionary/nidsintegrated/api/orgunit-hierarchy/5.csv

About 7.4 MB and ~17,000 rows (2026-12-20): every level-5 org unit (clinics, CHCs,
hospitals, GPs, pharmacies, ...) with province/district/municipality, `OU5uid` (the
facility's own id), opening and closing dates, coordinates, phone, address, ownership,
type and `lastupdated`. Columns OU2uid..OU4uid are the PARENT units (province, district,
local municipality); OU5uid is the facility itself and is the id this tool records.

WHAT IT DOES
------------
1. Pulls the CSV at most once per --max-age-days (default 30) into a gitignored cache.
   On other runs it re-reports the last capture (cheap enough for failure-watch's 2h
   cadence). A refusal to pull is not a pass: it prints the capture's age and verdict.
2. Matches each of our facilities to a government record by NAME + DISTANCE:
   the "core" name (province prefix and generic words like clinic/hospital/CHC removed)
   must be >= 0.95 similar within 5 km, or >= 0.90 within 1.5 km. An OPEN government
   record always wins over a CLOSED one, because the register closes an old record and
   opens a new one when a facility is re-registered.
3. Reports:
     MATCHED_OPEN    linked to an open government record (shown on the facility page)
     MATCHED_CLOSED  the only government record that matches is CLOSED. Possible closure.
                     Needs a by-hand verdict: a same-name facility nearby, an old record
                     the register never replaced, or a real closure all look the same.
     UNMATCHED       no confident match (many are private GPs/pharmacies, or OSM names
                     that differ from the register's).

READ-ONLY on facilities.json. It never edits a facility. `--write-site-data` writes
src/data/govt-register.json (the open-match map the pages use to link each facility to
its government record); nothing else is written outside data/capture/.

BASELINE. tools/govt-register-baseline.json holds MATCHED_CLOSED findings already seen,
keyed by IDENTITY (`slug|OU5uid`), never by count, for the reason osm-drift-check.py
gives: a count stays level when one finding is resolved and a new closure appears.

EXIT 0 = no NEW possible closure, 1 = a NEW one, 2 = soft skip (no network AND no cache).
Tests: tools/tests/test_govt_register_check.py (synthetic data only).
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import difflib
import gzip
import io
import json
import math
import re
import sys
import subprocess
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent.parent
FACILITIES = ROOT / "src" / "data" / "facilities.json"
SITE_DATA = ROOT / "src" / "data" / "govt-register.json"
REGISTER_PAGES = ROOT / "src" / "data" / "register-facilities.json"
CAPTURE_DIR = ROOT / "data" / "capture" / "govt-register"
CACHE = CAPTURE_DIR / "cache" / "ou5.csv"
BASELINE = ROOT / "tools" / "govt-register-baseline.json"
# The whole register, slimmed and gzipped (~1 MB), overwritten each pull. It is the
# "last month" side of the next pull's delta; git history holds the older months.
SNAPSHOT = CAPTURE_DIR / "register-latest.json.gz"

CSV_URL = "https://dd.dhmis.org/data-dictionary/nidsintegrated/api/orgunit-hierarchy/5.csv"
# The per-record API only answers field lists on its read-only allowlist; this is the
# exact list the dd.dhmis.org Organisational Units page itself requests.
RECORD_FIELDS = ("id,code,name,shortName,parent[id,name],level,openingDate,closedDate,"
                 "featureType,coordinates,lastUpdated,description,address,email,phoneNumber,"
                 "contactPerson,url,comment,geometry[type,coordinates],organisationUnitGroups[id,name]")
UA = "Mozilla/5.0 (clinicfinder govt-register-check)"

GENERIC = re.compile(
    r"\b(clinic|clinics|hospital|chc|community health cent(?:re|er)|health cent(?:re|er)|"
    r"centre|center|satellite|satelite|provincial|district|regional|day|phc|the|of|"
    r"and|st|saint)\b")


def norm(name: str) -> tuple[str, str]:
    """(full, core) normalised names. Government names carry a 2-letter province prefix."""
    n = name.lower()
    n = re.sub(r"^[a-z]{2} ", "", n)
    n = re.sub(r"[^a-z0-9 ]", " ", n)
    full = " ".join(n.split())
    core = " ".join(GENERIC.sub(" ", full).split())
    return full, core


def similarity(a: str, b: str) -> float:
    (af, ac), (bf, bc) = norm(a), norm(b)
    if ac and bc:
        return difflib.SequenceMatcher(None, ac, bc).ratio()
    return difflib.SequenceMatcher(None, af, bf).ratio()


def metres(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    return math.hypot((lat1 - lat2) * 111_000,
                      (lng1 - lng2) * 111_000 * math.cos(math.radians(lat1)))


def accepted(score: float, dist_m: float) -> bool:
    return (score >= 0.95 and dist_m <= 5000) or (score >= 0.90 and dist_m <= 1500)


# Register types that are never the place a facility page describes: teams, offices,
# depots and services that sit at or near a clinic and share its name
# ("Randfontein Mobile 1" beside Randfontein Hospital).
NEVER_MATCH_TYPES = {"Mobile Service", "EMS Station", "Laboratory", "Stock Distribution Point",
                     "Health sub-District Office", "Health District Office", "Home Based Care",
                     "EHS LG Service", "EHS Prov Service", "EHS DM Service",
                     "Environmental Health Service", "Forensic Pathology Service",
                     "High Transmission Area", "Malaria Unit", "Health Education Service",
                     "Province", "Quarantine Site", "Port health Land Border Post",
                     "Port health Airport", "Port health Seaport", "EHS Port Health Service",
                     "WC Pharmacy Depot", "University"}


def compatible(ours: str, theirs: str) -> bool:
    """Reject near-identical names that are different places.

    Numbers must agree when both names carry them ("8th Avenue" vs "4th Avenue",
    "Zone 1" vs "Zone 2"), and a hospital is not a clinic ("Bela Bela Hospital" vs
    "Bela-Bela Clinic").
    """
    a, b = norm(ours)[0], norm(theirs)[0]
    da, db = set(re.findall(r"\d+", a)), set(re.findall(r"\d+", b))
    if da and db and da != db:
        return False
    hosp = lambda n: "hospital" in n.split()
    clin = lambda n: bool({"clinic", "chc"} & set(n.split())) or "health centre" in n
    if (hosp(a) and clin(b) and not hosp(b)) or (hosp(b) and clin(a) and not hosp(a)):
        return False
    return True


def parse_rows(text: str) -> list[dict]:
    """Every register row. lat/lng are None when the register has no coordinates."""
    rows = []
    for r in csv.DictReader(io.StringIO(text)):
        try:
            lat, lng = float(r["latitude"]), float(r["longitude"])
        except (KeyError, ValueError, TypeError):
            lat = lng = None
        rows.append({
            "uid": r["OU5uid"], "name": r["OU5name"], "type": r.get("OrgUnitType", ""),
            "ownership": r.get("OrgUnitOwnership", ""), "closed": r.get("closeddate") or None,
            "lastupdated": (r.get("lastupdated") or "")[:10] or None, "lat": lat, "lng": lng,
            "phone": (r.get("phonenumber") or "").strip(), "address": (r.get("address") or "").strip(),
            "province": r.get("OU2short", ""), "district": r.get("OU3short", ""),
            "municipality": r.get("OU4short", ""), "opened": (r.get("openingdate") or "")[:10] or None,
        })
    return rows


# Register types a ClinicFinder reader would walk into for care. ADDED records of other
# types (GPs, pharmacies, labs, EMS stations, mobile services, ...) are counted, not listed.
CARE_TYPES = {"Clinic", "Community Health Centre", "Community Day Centre", "Satellite Clinic",
              "Health Post", "Specialised Clinic", "District Hospital", "Regional Hospital",
              "Provincial Tertiary Hospital", "National Central Hospital",
              "Specialised TB Hospital", "Specialised Psychiatric Hospital",
              "Specialised Hospital Other", "WC Midwife Obstetrics Unit", "WC Special Clinic",
              "WC Medical Centre", "WC Mental Health Centre"}
SNAPSHOT_FIELDS = ("name", "type", "ownership", "closed", "lat", "lng", "phone", "address",
                   "municipality", "opened", "lastupdated",
                   "province", "district")


def snapshot(rows: list[dict]) -> dict:
    return {r["uid"]: {k: r.get(k) for k in SNAPSHOT_FIELDS} for r in rows}


def delta(prev: dict | None, cur: dict, matched_uids: set[str]) -> dict | None:
    """Month-on-month changes in the register.

    ADDED   uid new this month and open.  CLOSED  open last month, closed or gone now.
    CHANGED a register record WE LINK TO changed name, phone, address or moved > 500 m.
    """
    if prev is None:
        return None
    added = [{"uid": u, **{k: r[k] for k in ("name", "type", "province", "district", "lat", "lng", "phone", "address")}}
             for u, r in cur.items() if u not in prev and not r["closed"]]
    closed = [{"uid": u, "name": p["name"], "type": p["type"],
               "closed": cur[u]["closed"] if u in cur else "REMOVED FROM REGISTER",
               "linked_to_our_page": u in matched_uids}
              for u, p in prev.items() if not p["closed"] and (u not in cur or cur[u]["closed"])]
    changed = []
    for u in sorted(matched_uids):
        if u not in prev or u not in cur:
            continue
        a, b = prev[u], cur[u]
        diffs = {k: [a[k], b[k]] for k in ("name", "phone", "address") if a[k] != b[k]}
        if None not in (a["lat"], b["lat"]) and metres(a["lat"], a["lng"], b["lat"], b["lng"]) > 500:
            diffs["coordinates"] = [[a["lat"], a["lng"]], [b["lat"], b["lng"]]]
        if diffs:
            changed.append({"uid": u, "name": b["name"], "changes": diffs})
    care_added = [a for a in added if a["type"] in CARE_TYPES]
    return {
        "added_total": len(added), "added_care": care_added,
        "added_other_by_type": dict(sorted(
            {t: sum(1 for a in added if a["type"] == t) for t in {a["type"] for a in added}
             if t not in CARE_TYPES}.items())),
        "closed": closed, "changed_linked": changed,
    }


def match(facilities: list[dict], rows: list[dict]) -> dict:
    """Return {facility_id: match-dict or None}. Open records beat closed ones."""
    out = {}
    for f in facilities:
        la, ln = f["coordinates"]["lat"], f["coordinates"]["lng"]
        best = None
        for r in rows:
            if r["lat"] is None or r["type"] in NEVER_MATCH_TYPES:
                continue
            if abs(r["lat"] - la) > 0.05 or abs(r["lng"] - ln) > 0.06:
                continue
            d = metres(la, ln, r["lat"], r["lng"])
            s = similarity(f["name"], r["name"])
            if not accepted(s, d) or not compatible(f["name"], r["name"]):
                continue
            key = (0 if r["closed"] else 1, s - d / 20000)
            if best is None or key > best[0]:
                best = (key, r, d, s)
        out[f["facility_id"]] = None if best is None else {
            **{k: best[1][k] for k in ("uid", "name", "type", "closed", "lastupdated", "phone", "address")},
            "distance_m": round(best[2]), "score": round(best[3], 3),
        }
    return out


def record_url(uid: str) -> str:
    from urllib.parse import quote
    return (f"https://dd.dhmis.org/data-dictionary/nidsintegrated/api/organisationUnits/"
            f"{uid}.json?fields={quote(RECORD_FIELDS, safe='')}")


def fetch_csv(timeout: int) -> str:
    # curl, not urllib: the python.org interpreter cron uses ships without a CA bundle
    # (CERTIFICATE_VERIFY_FAILED), and osm-drift-check.py uses curl for the same reason.
    out = subprocess.run(["curl", "-sS", "-f", "-L", "--max-time", str(timeout), "-A", UA, CSV_URL],
                         capture_output=True)
    if out.returncode != 0:
        raise RuntimeError(f"curl rc={out.returncode}: {out.stderr.decode(errors='replace').strip()}")
    return out.stdout.decode("utf-8")


def newest_capture() -> tuple[Path | None, dict | None]:
    caps = sorted(p for p in CAPTURE_DIR.glob("????-??-??.json"))
    if not caps:
        return None, None
    try:
        return caps[-1], json.loads(caps[-1].read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"[govt-register] unreadable capture {caps[-1]}: {e}")


def build_capture(facilities: list[dict], rows: list[dict], matches: dict, today: str,
                  prev_snapshot: dict | None = None) -> dict:
    by_id = {f["facility_id"]: f for f in facilities}
    closed = [{"slug": by_id[fid]["slug"], "ours": by_id[fid]["name"], **m}
              for fid, m in matches.items() if m and m["closed"]]
    lu = sorted(r["lastupdated"] for r in rows if r["lastupdated"])
    return {
        "captured_at": today, "source_url": CSV_URL,
        "register_rows": len(rows), "register_newest_update": lu[-1] if lu else None,
        "records_checked": len(facilities),
        "matched_open": sum(1 for m in matches.values() if m and not m["closed"]),
        "matched_closed": closed,
        "unmatched": sum(1 for m in matches.values() if m is None),
        "phone_enrichable": sum(1 for fid, m in matches.items()
                                if m and not m["closed"] and m["phone"]
                                and not by_id[fid]["contact"]["phone"]),
        "delta": delta(prev_snapshot, snapshot(rows),
                       {m["uid"] for m in matches.values() if m and not m["closed"]}),
        "matches": {fid: m for fid, m in matches.items() if m},
    }


def site_data(capture: dict) -> dict:
    return {
        "$comment": "Generated by tools/govt-register-check.py --write-site-data. Do not hand-edit.",
        "captured_at": capture["captured_at"],
        "source_url": CSV_URL,
        "source_csv_mb": 7.4,
        "matches": {fid: {"uid": m["uid"], "name": m["name"]}
                    for fid, m in sorted(capture["matches"].items()) if not m["closed"]},
    }


# Org units in the register that are not places a person can visit.
NOT_A_FACILITY_TYPES = {"Province"}


def display_name(name: str) -> str:
    """Register names carry a 2-letter province prefix ("gp Claremont Clinic")."""
    return re.sub(r"^[a-z]{2} ", "", name).strip()


def slugify(text: str) -> str:
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", text.lower())).strip("-")


def wrong_map_points(snap: dict, k: int = 10) -> set[str]:
    """Records whose map point cannot be trusted, so a page must not send anyone there.

    1. The point is outside South Africa (most have a missing minus sign or swapped values).
    2. A metro facility is more than 140 km from the middle of its metro. Metros are compact;
       four Durban mobile clinics are mapped together in the Eastern Cape.
    3. None of the k nearest register facilities is in the district the record names. A
       lone place more than 15 km from any other, with every neighbour in its own province,
       is kept: that is what a remote town (Stella) looks like.

    No boundary file is needed. A point that is wrong but still inside, or right beside, the
    correct district is not found.
    """
    cells: dict[tuple[int, int], list[str]] = {}
    metros: dict[str, list[dict]] = {}
    bad, inside = set(), {}
    for uid, r in snap.items():
        if r["lat"] is None or r["lng"] is None:
            continue
        if not (-35 < r["lat"] < -22 and 16 < r["lng"] < 33):
            bad.add(uid)
            continue
        inside[uid] = r
        cells.setdefault((int(r["lat"] * 2), int(r["lng"] * 2)), []).append(uid)
        if r["district"].endswith(" MM"):
            metros.setdefault(r["district"], []).append(r)
    middle = {d: (median(r["lat"] for r in rs), median(r["lng"] for r in rs)) for d, rs in metros.items()}
    for uid, r in inside.items():
        if r["district"] in middle and metres(r["lat"], r["lng"], *middle[r["district"]]) > 140_000:
            bad.add(uid)
            continue
        cy, cx = int(r["lat"] * 2), int(r["lng"] * 2)
        for n in range(1, 40):
            near = [u for y in range(cy - n, cy + n + 1) for x in range(cx - n, cx + n + 1)
                    for u in cells.get((y, x), []) if u != uid]
            if len(near) >= 3 * k:
                break
        near = sorted((metres(r["lat"], r["lng"], inside[u]["lat"], inside[u]["lng"]), u) for u in near)[:k]
        if len(near) < k or any(inside[u]["district"] == r["district"] for _, u in near):
            continue
        remote = near[0][0] > 15_000 and all(inside[u]["province"] == r["province"] for _, u in near)
        if not remote:
            bad.add(uid)
    return bad


def register_pages(capture: dict, snap: dict) -> dict:
    """Open register facilities that have no page of ours yet -> src/data/register-facilities.json.

    Served by the on-demand routes under /clinics/<province>/register/<slug>. A register
    record already linked to one of our OpenStreetMap pages is left out, so the same
    facility is not published twice under the same id.
    """
    linked = {m["uid"] for m in capture["matches"].values()}
    wrong = wrong_map_points(snap)
    out = []
    for uid, r in snap.items():
        if r["closed"] or uid in linked or r["type"] in NOT_A_FACILITY_TYPES:
            continue
        name = display_name(r["name"])
        out.append({
            "uid": uid, "slug": f"{slugify(name) or 'facility'}-{uid.lower()}", "name": name,
            "type": r["type"], "ownership": r["ownership"], "province": r["province"],
            "district": r["district"], "municipality": r.get("municipality", ""),
            "lat": None if uid in wrong else r["lat"], "lng": None if uid in wrong else r["lng"],
            **({"map_withheld": True} if uid in wrong else {}),
            "phone": r["phone"], "address": r["address"], "lastupdated": r.get("lastupdated"),
        })
    out.sort(key=lambda x: (x["province"], x["district"], x["name"].lower(), x["uid"]))
    return {"$comment": "Generated by tools/govt-register-check.py --write-site-data. Do not hand-edit.",
            "captured_at": capture["captured_at"], "source_url": CSV_URL, "facilities": out}


def load_baseline() -> set[str]:
    if not BASELINE.exists():
        return set()
    data = json.loads(BASELINE.read_text())
    return {e["key"] for e in data.get("accepted", [])}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--max-age-days", type=int, default=30)
    ap.add_argument("--force", action="store_true", help="pull regardless of capture age")
    ap.add_argument("--timeout", type=int, default=120)
    ap.add_argument("--write-site-data", action="store_true",
                    help="write src/data/govt-register.json from the capture")
    ap.add_argument("--write-baseline", action="store_true",
                    help="accept every current MATCHED_CLOSED finding into the baseline")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    today = dt.date.today().isoformat()
    cap_path, capture = newest_capture()
    age = (dt.date.today() - dt.date.fromisoformat(capture["captured_at"])).days if capture else None

    if args.force or capture is None or age >= args.max_age_days:
        try:
            text = fetch_csv(args.timeout)
            CACHE.parent.mkdir(parents=True, exist_ok=True)
            CACHE.write_text(text)
        except Exception as e:  # network down: fall back to cache, else soft skip
            if capture is None and not CACHE.exists():
                print(f"[govt-register] SKIP: cannot fetch {CSV_URL} ({e}) and no capture exists")
                return 2
            print(f"[govt-register] fetch failed ({e}); re-reporting last capture")
            text = CACHE.read_text() if CACHE.exists() and capture is None else None
        if text is not None:
            facilities = json.loads(FACILITIES.read_text())
            rows = parse_rows(text)
            if len(rows) < 5000:
                raise SystemExit(f"[govt-register] only {len(rows)} usable rows — refusing a "
                                 "truncated or changed download rather than reporting it as clean")
            prev = None
            if SNAPSHOT.exists():
                prev = json.loads(gzip.decompress(SNAPSHOT.read_bytes()))
            capture = build_capture(facilities, rows, match(facilities, rows), today, prev)
            CAPTURE_DIR.mkdir(parents=True, exist_ok=True)
            body = json.dumps(capture, indent=1, ensure_ascii=False) + "\n"
            (CAPTURE_DIR / f"{today}.json").write_text(body)
            (CAPTURE_DIR / "latest.json").write_text(body)
            SNAPSHOT.write_bytes(gzip.compress(
                json.dumps(snapshot(rows), separators=(",", ":"), ensure_ascii=False).encode(),
                mtime=0))
            age = 0
    else:
        print(f"[govt-register] capture {cap_path.name} is {age}d old (< {args.max_age_days}d); "
              "re-reporting it, not pulling")

    if args.write_site_data:
        SITE_DATA.write_text(json.dumps(site_data(capture), indent=1, ensure_ascii=False) + "\n")
        snap = json.loads(gzip.decompress(SNAPSHOT.read_bytes()))
        pages = register_pages(capture, snap)
        REGISTER_PAGES.write_text(json.dumps(pages, separators=(",", ":"), ensure_ascii=False) + "\n")
        print(f"[govt-register] wrote {REGISTER_PAGES.relative_to(ROOT)} ({len(pages['facilities'])} facilities)")
        print(f"[govt-register] wrote {SITE_DATA.relative_to(ROOT)}")

    closed = capture["matched_closed"]
    if args.write_baseline:
        BASELINE.write_text(json.dumps({
            "$comment": "MATCHED_CLOSED findings accepted for by-hand review. Key = slug|OU5uid.",
            "accepted": [{"key": f"{c['slug']}|{c['uid']}", "ours": c["ours"],
                          "register": c["name"], "closed": c["closed"],
                          "verdict": "PENDING — needs a by-hand check"} for c in closed],
        }, indent=1, ensure_ascii=False) + "\n")
        print(f"[govt-register] baseline written with {len(closed)} entries")

    base = load_baseline()
    new = [c for c in closed if f"{c['slug']}|{c['uid']}" not in base]

    if args.json:
        print(json.dumps({**{k: v for k, v in capture.items() if k != "matches"},
                          "new_closed": new}, indent=1, ensure_ascii=False))
    else:
        print(f"[govt-register] {capture['records_checked']} facilities vs "
              f"{capture['register_rows']} register rows (capture {capture['captured_at']}, "
              f"register newest update {capture['register_newest_update']})")
        print(f"  MATCHED_OPEN    {capture['matched_open']}")
        print(f"  MATCHED_CLOSED  {len(closed)}  ({len(closed) - len(new)} already in baseline)")
        print(f"  UNMATCHED       {capture['unmatched']}")
        print(f"  PHONE_ENRICHABLE {capture.get('phone_enrichable', 0)}  (register has a phone our page lacks)")
        d = capture.get("delta")
        if d is None:
            print("  DELTA           none — first pull, this capture is the baseline snapshot")
        else:
            print(f"  DELTA vs last pull: {d['added_total']} added ({len(d['added_care'])} care facilities), "
                  f"{len(d['closed'])} closed/removed "
                  f"({sum(1 for c in d['closed'] if c['linked_to_our_page'])} linked to our pages), "
                  f"{len(d['changed_linked'])} linked records changed")
        for c in closed:
            tag = "NEW" if c in new else "known"
            print(f"    [{tag}] {c['ours']} ({c['slug']}) -> register '{c['name']}' "
                  f"closed {c['closed']}, {c['distance_m']} m away, OU5uid {c['uid']}")
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
