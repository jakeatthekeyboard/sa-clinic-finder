"""source-check.py must fail on a new unsourced sentence and on an incomplete source."""
import importlib.util
import json
import os

import pytest

_HERE = os.path.dirname(os.path.abspath(__file__))
_SPEC = importlib.util.spec_from_file_location("source_check", os.path.join(_HERE, "..", "source-check.py"))
sc = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(sc)

GOOD = {"number": "1", "organisation": "o", "publisher": "p", "url": "https://x", "quote": "q", "checked": "2026-12-26"}


@pytest.fixture
def repo(tmp_path, monkeypatch):
    def write(hidden, backlog, numbers=()):
        (tmp_path / "h").write_text(json.dumps({"page": "/", "hidden": hidden}) + "\n")
        (tmp_path / "b").write_text(json.dumps({"sentences": backlog}))
        (tmp_path / "s").write_text(json.dumps({"numbers": list(numbers), "claims": []}))
    monkeypatch.setattr(sc, "HIDDEN", tmp_path / "h")
    monkeypatch.setattr(sc, "BACKLOG", tmp_path / "b")
    monkeypatch.setattr(sc, "SOURCES", tmp_path / "s")
    monkeypatch.setattr(sc, "published_backlog", lambda: None)
    return write


def test_known_backlog_passes(repo):
    repo(["Old 5."], ["Old 5."], [GOOD])
    assert sc.main(["--check"]) == 0


def test_growing_the_backlog_fails(repo, monkeypatch):
    repo(["New 6."], ["New 6."])
    monkeypatch.setattr(sc, "published_backlog", lambda: {"Old 5."})
    assert sc.main(["--check"]) == 1


def test_new_unsourced_sentence_fails(repo):
    repo(["Old 5.", "New 6."], ["Old 5."])
    assert sc.main(["--check"]) == 1


@pytest.mark.parametrize("bad", [{"quote": ""}, {"url": "http://x"}, {"checked": "today"}])
def test_incomplete_source_fails(repo, bad):
    repo([], [], [{**GOOD, **bad}])
    assert sc.main(["--check"]) == 1


def test_shrink_never_adds(repo):
    repo(["New 6."], ["Old 5."])
    assert sc.main(["--shrink"]) == 0
    assert json.loads(sc.BACKLOG.read_text())["sentences"] == []


def test_no_build_is_a_skip(repo):
    repo([], [])
    sc.HIDDEN.unlink()
    assert sc.main(["--check"]) == 2
