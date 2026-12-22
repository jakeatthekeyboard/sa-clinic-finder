# -*- coding: utf-8 -*-
"""Unit tests for tools/service-basis.py (#2100).

Fixtures are synthesised in tmp_path; the live facilities.json and capture are
never read (#883). The RED case is a reconstruction of the live defect: a Clicks
pharmacy carrying the import's public-clinic defaults.
"""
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
        rec("public-clinic-x", 2, "public", arv_treatment=True),
        rec("unknown-clinic-x", 3, "unknown", arv_treatment=True),
        rec("gp-x", 4, "private", arv_treatment=True),
    ]
    tags = {"node:1": {"healthcare": "clinic;pharmacy"},
            "node:2": {}, "node:3": {},
            "node:4": {"healthcare:speciality": "general;vaccination;infectious_diseases"}}
    (tmp_path / "facilities.json").write_text(json.dumps(facs))
    (caps / "2026-08-28.json").write_text(json.dumps({"captured_at": "x", "tags": tags}))
    monkeypatch.setattr(sb, "FAC", tmp_path / "facilities.json")
    monkeypatch.setattr(sb, "CAPS", caps)
    monkeypatch.setattr(sb, "OUT", tmp_path / "service-basis.json")
    monkeypatch.setattr(sb, "REPO", tmp_path)
    return tmp_path


def test_private_type_defaults_are_withheld(repo):
    d = sb.derive()
    for flag in ("hiv_testing", "family_planning", "immunisation"):
        assert "clicks-x" in d["withheld_private"][flag]


def test_public_and_unknown_records_never_withheld(repo):
    d = sb.derive()
    held = {s for v in d["withheld_private"].values() for s in v}
    assert "public-clinic-x" not in held and "unknown-clinic-x" not in held


def test_speciality_token_confirms_only_its_own_service(repo):
    d = sb.derive()
    assert "gp-x" in d["osm_confirmed"]["immunisation"]
    assert "gp-x" not in d["withheld_private"]["immunisation"]
    # 'general' / 'infectious_diseases' must NOT evidence ARVs or HIV testing.
    assert "gp-x" in d["withheld_private"]["arv_treatment"]
    assert "gp-x" in d["withheld_private"]["hiv_testing"]


def test_out_of_scope_flags_untouched(repo):
    d = sb.derive()
    assert "chronic_medication" not in d["withheld_private"]
    assert "emergency_24h" not in d["withheld_private"]


def test_check_goes_red_when_committed_file_is_stale(repo, capsys):
    import sys
    sys.argv = ["service-basis.py"]
    assert sb.main() == 0
    stale = json.loads((repo / "service-basis.json").read_text())
    stale["withheld_private"]["hiv_testing"] = []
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
