"""Apply adjudicator decisions (action=fix) to the assignment files.

Usage: python apply_fixes.py <decisions.json> [<decisions2.json> ...]
Each file is either {"decisions":[...]} or a workflow output containing result.decisions.
"""
import json, os, sys
from collections import defaultdict

BASE = os.path.dirname(os.path.abspath(__file__))
REGIONS = ["mideast","eastafrica","irancentral","southasia","eastasia","seasia"]

gid_region = {}
for r in REGIONS:
    for u in json.load(open(os.path.join(BASE,"assign_inputs",f"units_{r}.json"),encoding="utf-8")):
        gid_region[u["gid"]] = r

def extract(obj):
    if isinstance(obj, dict):
        if "decisions" in obj and isinstance(obj["decisions"], list):
            return obj["decisions"]
        for k in ("result","value"):
            if k in obj:
                d = extract(obj[k])
                if d: return d
    return []

decisions = []
for fp in sys.argv[1:]:
    raw = json.load(open(fp, encoding="utf-8"))
    decisions.extend(extract(raw))

edits = defaultdict(dict)
n_fix = 0
for d in decisions:
    if d.get("action") != "fix": continue
    owner = (d.get("owner") or "").strip()
    if not owner: continue
    gid = d["gid"]; y = d["year"]
    r = gid_region.get(gid)
    if not r: continue
    edits[(r, y)][gid] = owner
    n_fix += 1

applied = 0
for (r, y), fixes in edits.items():
    fp = os.path.join(BASE,"assignments",f"assign_{r}_{y}.json")
    if not os.path.exists(fp): continue
    d = json.load(open(fp, encoding="utf-8"))
    for a in d["assignments"]:
        if a["gid"] in fixes:
            a["owner"] = fixes[a["gid"]]
            applied += 1
    json.dump(d, open(fp,"w",encoding="utf-8"), ensure_ascii=False)

print(f"decisions read: {len(decisions)} | fixes requested: {n_fix} | applied: {applied}")
