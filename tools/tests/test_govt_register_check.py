"""Unit tests for tools/govt-register-check.py. Synthetic data only, never the live files."""

import importlib.util
import sys
from pathlib import Path

MOD_PATH = Path(__file__).resolve().parent.parent / "govt-register-check.py"
spec = importlib.util.spec_from_file_location("govt_register_check", MOD_PATH)
grc = importlib.util.module_from_spec(spec)
sys.modules["govt_register_check"] = grc
spec.loader.exec_module(grc)


def fac(fid, name, lat=-26.0, lng=28.0, phone=""):
    return {"facility_id": fid, "slug": fid, "name": name,
            "coordinates": {"lat": lat, "lng": lng}, "contact": {"phone": phone}}


def row(uid, name, lat=-26.0, lng=28.0, closed=None, type_="Clinic", phone=""):
    return {"uid": uid, "name": name, "type": type_, "ownership": "Gov Province",
            "closed": closed, "lastupdated": "2026-11-01", "lat": lat, "lng": lng,
            "phone": phone, "address": "", "province": "Gauteng", "district": "X"}


HEADER = ("OU2uid,OU2name,OU2code,OU2short,OU3uid,OU3name,OU3code,OU3short,OU4uid,OU4name,OU4code,"
          "OU4short,OU5uid,OU5name,OU5code,OU5short,openingdate,closeddate,coordinates,geometry,"
          "longitude,latitude,phonenumber,contactperson,address,OrgUnitOwnership,OrgUnitRuralUrban,"
          "OrgUnitType,lastupdated")


def test_parse_takes_facility_id_from_ou5uid_not_ou2uid():
    line = ("PROV1,gp Gauteng,1,Gauteng,D1,d,2,D,M1,m,3,M,FAC1,gp Test Clinic,4,Test,2000-01-01,,"
            "x,y,28.0,-26.0,0111234567,,1 Main Rd,Gov Province,Urban,Clinic,2026-11-01 10:00")
    rows = grc.parse_rows(HEADER + "\n" + line + "\n")
    assert rows[0]["uid"] == "FAC1"
    assert rows[0]["phone"] == "0111234567"


def test_parse_keeps_rows_without_coordinates_for_the_snapshot():
    line = ("P,p,1,P,D,d,2,D,M,m,3,M,FAC2,gp No Coords Clinic,4,N,2000-01-01,,,,,,,,,"
            "Gov Province,Urban,Clinic,2026-11-01")
    rows = grc.parse_rows(HEADER + "\n" + line + "\n")
    assert rows[0]["lat"] is None


def test_province_prefix_and_generic_words_do_not_block_a_match():
    m = grc.match([fac("f1", "Ocean View Clinic")], [row("u1", "wc Ocean View Clinic", lat=-26.0005)])
    assert m["f1"]["uid"] == "u1"


def test_open_record_beats_closer_closed_record():
    """The register closes an old record and opens a new one on re-registration."""
    m = grc.match([fac("f1", "Ocean View Clinic")],
                  [row("old", "wc Ocean View Clinic", closed="2011-02-28"),
                   row("new", "wc Ocean View Clinic", lat=-26.003)])
    assert m["f1"]["uid"] == "new"


def test_different_numbers_are_different_places():
    m = grc.match([fac("f1", "8th Avenue Clinic")], [row("u1", "gp 4th Avenue Clinic")])
    assert m["f1"] is None


def test_hospital_is_not_a_clinic():
    m = grc.match([fac("f1", "Bela Bela Hospital")], [row("u1", "lp Bela-Bela Clinic")])
    assert m["f1"] is None


def test_mobile_team_never_matches_the_facility_it_serves():
    m = grc.match([fac("f1", "Randfontein Hospital")],
                  [row("u1", "gp Randfontein Mobile 1", type_="Mobile Service")])
    assert m["f1"] is None


def test_too_far_is_unmatched():
    m = grc.match([fac("f1", "Test Clinic")], [row("u1", "gp Test Clinic", lat=-26.1)])
    assert m["f1"] is None


def test_closed_only_match_is_reported_and_not_put_on_pages():
    facs = [fac("f1", "FOSA TB Hospital")]
    rows = [row("u1", "kz FOSA TB Hospital", closed="2015-07-31", type_="Specialised TB Hospital")]
    cap = grc.build_capture(facs, rows, grc.match(facs, rows), "2026-12-20")
    assert [c["uid"] for c in cap["matched_closed"]] == ["u1"]
    assert grc.site_data(cap)["matches"] == {}


def test_first_pull_has_no_delta():
    facs = [fac("f1", "Test Clinic")]
    rows = [row("u1", "gp Test Clinic")]
    assert grc.build_capture(facs, rows, grc.match(facs, rows), "2026-12-20")["delta"] is None


def test_delta_reports_added_closed_removed_and_changed():
    prev = grc.snapshot([row("keep", "gp Test Clinic", phone="011"),
                         row("shut", "gp Shut Clinic"), row("gone", "gp Gone Clinic")])
    cur = grc.snapshot([row("keep", "gp Test Clinic", phone="012"),
                        row("shut", "gp Shut Clinic", closed="2026-12-01"),
                        row("newc", "gp New Clinic"), row("newp", "gp New Pharm", type_="Pharmacy")])
    d = grc.delta(prev, cur, {"keep", "shut"})
    assert [a["uid"] for a in d["added_care"]] == ["newc"]
    assert d["added_other_by_type"] == {"Pharmacy": 1}
    closed = {c["uid"]: c for c in d["closed"]}
    assert closed["shut"]["closed"] == "2026-12-01" and closed["shut"]["linked_to_our_page"]
    assert closed["gone"]["closed"] == "REMOVED FROM REGISTER"
    assert d["changed_linked"] == [{"uid": "keep", "name": "gp Test Clinic",
                                    "changes": {"phone": ["011", "012"]}}]


def _at(lat, lng, district, province):
    return {"lat": lat, "lng": lng, "district": district, "province": province}


def test_wrong_map_points_are_found_and_remote_towns_kept():
    snap = {f"a{i}": _at(-26 - i / 100, 28.0, "A MM", "P") for i in range(12)}
    snap |= {f"b{i}": _at(-30 - i / 100, 30.0, "B DM", "Q") for i in range(12)}
    snap["swapped"] = _at(28.2, -26.3, "A MM", "P")
    snap["elsewhere"] = _at(-30.05, 30.01, "C DM", "Q")
    snap |= {f"group{i}": _at(-30.05, 30.02 + i / 100, "A MM", "P") for i in range(3)}
    snap["remote"] = _at(-30.5, 30.5, "C DM", "Q")
    snap["none"] = _at(None, None, "A MM", "P")
    assert grc.wrong_map_points(snap) == {"swapped", "elsewhere", "group0", "group1", "group2"}
