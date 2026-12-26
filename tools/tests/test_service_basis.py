# -*- coding: utf-8 -*-
"""Unit tests for tools/service-basis.py (#2100, rewritten 2026-12-26).

Fixtures are synthesised in tmp_path; the live facilities.json and capture are
never read (#883). The RED case is a reconstruction of the live defect: a Clicks
pharmacy carrying the import's public-clinic defaults.
"""
import gzip
import importlib.util
import json
import os

import pytest

_HERE = os.path.dirname(os.path.abspath(__file__))
_SPEC = importlib.util.spec_from_file_location(
    'service_basis', os.path.join(_HERE, '..', 'service-basis.py'))
sb = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(sb)

DEFAULTS = {"arv_treatment": False, "tb_treatment": False, "hiv_testing": True,
            "family_planning": True, "immunisation": True,
            "chronic_medication": True, "emergency_24h": False}


def rec(slug, node, operator_type, **over):
    return {"slug": slug, "facility_id": f"zaf_node_{node}",
            "operator_type": operator_type, "services": {**DEFAULTS, **over}}


@pytest.fixture
def repo(tmp_path, monkeypatch):
    caps = tmp_path / "caps"
    caps.mkdir()
    facs = [
        rec("clicks-x", 1, "private"),
        rec("osm-public-x", 2, "public", arv_treatment=True),
        rec("defaulted-public-x", 3, "public", arv_treatment=True, emergency_24h=True),
        rec("gp-x", 4, "private", arv_treatment=True),
        rec("register-public-x", 5, "unknown"),
        rec("register-private-x", 6, "public"),
        rec("sources-disagree-x", 7, "public"),
        rec("env-health-x", 8, "unknown", mental_health=True, tb_treatment=True),
    ]
    tags = {"node:1": {"healthcare": "clinic;pharmacy"},
            "node:2": {"operator:type": "government"}, "node:3": {},
            "node:4": {"healthcare:speciality": "general;vaccination;infectious_diseases"},
            "node:7": {"operator": "Department of Health"},
            "node:8": {"healthcare:speciality": "environmental health;tb screening"}}
    register = {"u5": {"ownership": "Gov Province"}, "u6": {"ownership": "Private"},
                "u7": {"ownership": "Private"}}
    matches = {f"zaf_node_{n}": {"uid": f"u{n}"} for n in (5, 6, 7)}
    (tmp_path / "facilities.json").write_text(json.dumps(facs))
    (tmp_path / "matches.json").write_text(json.dumps({"matches": matches}))
    (tmp_path / "register.json.gz").write_bytes(gzip.compress(json.dumps(register).encode()))
    (caps / "2026-08-28.json").write_text(json.dumps({"captured_at": "x", "tags": tags}))
    monkeypatch.setattr(sb, "FAC", tmp_path / "facilities.json")
    monkeypatch.setattr(sb, "CAPS", caps)
    monkeypatch.setattr(sb, "MATCHES", tmp_path / "matches.json")
    monkeypatch.setattr(sb, "REGISTER", tmp_path / "register.json.gz")
    monkeypatch.setattr(sb, "OUT", tmp_path / "service-basis.json")
    monkeypatch.setattr(sb, "REPO", tmp_path)
    return tmp_path


def test_status_needs_a_source(repo):
    st = sb.derive()["status"]
    assert st["public"] == ["osm-public-x", "register-public-x"]
    assert st["private"] == ["clicks-x", "gp-x", "register-private-x"]
    # The import's own operator_type "public" is a default, so it proves nothing.
    assert st["unknown"] == ["defaulted-public-x", "env-health-x", "sources-disagree-x"]


def test_defaults_are_withheld_unless_known_public(repo):
    d = sb.derive()
    for slug in ("clicks-x", "defaulted-public-x", "register-private-x"):
        assert slug in d["withheld"]["hiv_testing"]
    assert "defaulted-public-x" in d["withheld"]["emergency_24h"]
    assert "osm-public-x" in d["inferred"]["arv_treatment"]
    assert "osm-public-x" not in d["recorded"]["arv_treatment"]


def test_speciality_token_confirms_only_its_own_service(repo):
    d = sb.derive()
    assert "gp-x" in d["recorded"]["immunisation"]
    # 'general' / 'infectious_diseases' must NOT evidence ARVs or HIV testing.
    assert "gp-x" in d["withheld"]["arv_treatment"]
    assert "gp-x" in d["withheld"]["hiv_testing"]


def test_lookalike_tokens_are_not_evidence(repo):
    d = sb.derive()
    assert "env-health-x" in d["withheld"]["mental_health"]
    assert "env-health-x" in d["withheld"]["tb_treatment"]


def test_every_true_flag_lands_in_exactly_one_bucket(repo):
    d = sb.derive()
    for r in json.loads((repo / "facilities.json").read_text()):
        for flag, on in r["services"].items():
            hits = sum(r["slug"] in d[b][flag] for b in sb.BUCKETS)
            assert hits == (1 if on else 0)


def test_check_goes_red_when_committed_file_is_stale(repo, capsys):
    import sys
    sys.argv = ["service-basis.py"]
    assert sb.main() == 0
    stale = json.loads((repo / "service-basis.json").read_text())
    stale["withheld"]["hiv_testing"] = []
    (repo / "service-basis.json").write_text(json.dumps(stale))
    sys.argv = ["service-basis.py", "--check"]
    assert sb.main() == 1
    sys.argv = ["service-basis.py"]
    assert sb.main() == 0
    sys.argv = ["service-basis.py", "--check"]
    assert sb.main() == 0


def test_unparseable_capture_is_a_hard_failure(repo):
    (repo / "caps" / "2026-08-28.json").write_text("{not json")
    with pytest.raises(SystemExit) as e:
        sb.derive()
    assert e.value.code == 1
