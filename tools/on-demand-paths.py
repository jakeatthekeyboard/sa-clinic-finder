#!/usr/bin/env python3
"""Print every path this site renders ON REQUEST, one per line.

Read by product-pipeline-1/tools/dead-link-scan.py (the pre-push dead-link gate), which
otherwise sees only the static build. These are the Department of Health register
facility pages (src/data/register-facilities.ts) in all three locales, derived from the
same data file the route serves, so the list cannot drift from what is live.
"""
import json
from pathlib import Path

data = json.loads((Path(__file__).resolve().parent.parent / "src" / "data" /
                   "register-facilities.json").read_text())
for f in data["facilities"]:
    base = f"/clinics/{f['province'].lower().replace(' ', '-')}/register/{f['slug']}"
    for pre in ("", "/xh", "/zu"):
        print(pre + base)
