#!/usr/bin/env python3
"""source-check.py: blocks a push that adds a medical figure or phone number without a source.

The build withholds every unsourced article sentence (src/lib/source-gate.mjs) and lists
them in .source-gate.jsonl. The sentences already withheld when the gate was built are the
audit backlog, data/source-backlog.json. A sentence that is withheld and NOT in the backlog
is new, so somebody wrote a figure without a source: the push fails.

Also checked: every entry in src/data/medical-sources.json has an https page, the words
quoted from it, the publisher and the date checked.

  --check    exit 1 on a new unsourced sentence or an incomplete source
  --shrink   drop backlog entries that are no longer withheld (never adds any)
Needs a fresh build. Exit 2 if there is none.
"""
import json, pathlib, re, subprocess, sys

REPO = pathlib.Path(__file__).resolve().parent.parent
HIDDEN = REPO / ".source-gate.jsonl"
BACKLOG = REPO / "data/source-backlog.json"
SOURCES = REPO / "src/data/medical-sources.json"


def incomplete(sources):
    out = []
    for kind, need in (("numbers", ("number", "organisation")), ("claims", ("pages", "en", "xh", "zu"))):
        for i, e in enumerate(sources[kind]):
            missing = [k for k in (*need, "publisher", "url", "quote", "checked") if not e.get(k)]
            if not missing and not e["url"].startswith("https://"):
                missing.append("https url")
            if not missing and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", e["checked"]):
                missing.append("checked as YYYY-MM-DD")
            if missing:
                out.append(f"{kind}[{i}] {e.get('number') or e.get('en', '')[:70]!r}: {', '.join(missing)}")
    return out


def published_backlog():
    """The backlog on origin/master, or None before it was first published."""
    r = subprocess.run(["git", "-C", str(REPO), "show", "origin/master:data/source-backlog.json"],
                       capture_output=True, text=True)
    return set(json.loads(r.stdout)["sentences"]) if r.returncode == 0 else None


def main(argv):
    problems = [f"source incomplete: {p}" for p in incomplete(json.loads(SOURCES.read_text("utf-8")))]
    if not HIDDEN.exists():
        print("[SKIP] no .source-gate.jsonl; run astro build first", file=sys.stderr)
        return 1 if problems else 2
    hidden = {s for line in HIDDEN.read_text("utf-8").splitlines() for s in json.loads(line)["hidden"]}
    backlog = set(json.loads(BACKLOG.read_text("utf-8"))["sentences"])
    if "--shrink" in argv:
        kept = sorted(backlog & hidden)
        data = json.loads(BACKLOG.read_text("utf-8"))
        data["sentences"] = kept
        BACKLOG.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", "utf-8")
        print(f"[OK] backlog {len(backlog)} -> {len(kept)}")
        return 0
    before = published_backlog()
    if before is not None:
        problems += [f"added to the backlog: {s[:160]}" for s in sorted(backlog - before)]
    problems += [f"no source: {s[:160]}" for s in sorted(hidden - backlog)]
    if problems:
        print(f"[FAILED] source-check: {len(problems)} problem(s)", file=sys.stderr)
        for p in problems[:40]:
            print("  " + p, file=sys.stderr)
        print("  Add the source to src/data/medical-sources.json, or leave the claim out.\n"
              "  Do NOT add sentences to data/source-backlog.json. See CLAUDE.md.", file=sys.stderr)
        return 1
    print(f"[PASS] source-check: no new unsourced figures; {len(hidden)} withheld and awaiting a source")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
