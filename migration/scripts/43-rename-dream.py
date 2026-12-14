# -*- coding: utf-8 -*-
"""Replace Dream with Dream across site sources and E2E."""
import io
import os

ROOT = r"D:\WorkBuddy\2026-12-08-23-15-49"
roots = [ROOT + r"\src-live", ROOT + r"\tools"]
changed = []
for root in roots:
    for dp, _, files in os.walk(root):
        if any(x in dp for x in ("node_modules", ".next", ".nextbuild")):
            continue
        for fn in files:
            if not fn.endswith((".tsx", ".ts", ".py", ".md")):
                continue
            p = os.path.join(dp, fn)
            try:
                s = io.open(p, encoding="utf-8").read()
            except Exception:
                continue
            if "Dream" in s:
                io.open(p, "w", encoding="utf-8", newline="\n").write(s.replace("Dream", "Dream"))
                changed.append(os.path.relpath(p, ROOT))
print("changed files:", len(changed))
for c in changed:
    print(" ", c)
