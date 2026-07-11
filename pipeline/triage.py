"""Triage anomalies: auto-smooth stateless-zone noise, queue real-polity cases for agents.

Auto-fixes are applied directly to the assignment files (owner at year t := A for
A,B,A flip-flops where both A and B are stateless-family zones or STATELESS).
Remaining anomalies grouped into fixer batches.
"""
import json, os
from collections import defaultdict

BASE = os.path.dirname(os.path.abspath(__file__))
YEARS = ["bc123000","bc10000","bc8000","bc5000","bc4000","bc3000","bc2000","bc1500",
         "bc1000","bc700","bc500","bc400","bc323","bc300","bc200","bc100","bc1",
         "100","200","300","400","500","600","700","800","900","1000","1100","1200",
         "1279","1300","1400","1492","1500","1530","1600","1650","1700","1715",
         "1783","1800","1815","1880","1900","1914","1920","1930","1938","1945",
         "1960","1994","2000","2010"]
REGIONS = ["mideast","eastafrica","irancentral","southasia","eastasia","seasia"]

# owner -> family per year (roster + new polities in assignment files)
fam_by_year = {}
for y in YEARS:
    fam = {}
    roster = json.load(open(os.path.join(BASE,"rosters",f"roster_{y}.json"),encoding="utf-8"))
    for p in roster["polities"]: fam[p["name"]] = p["family"]
    for r in REGIONS:
        fp = os.path.join(BASE,"assignments",f"assign_{r}_{y}.json")
        if not os.path.exists(fp): continue
        d = json.load(open(fp,encoding="utf-8"))
        for np_ in d.get("new_polities",[]):
            if np_.get("name") and np_["name"] not in fam:
                fam[np_["name"]] = np_.get("family","stateless")
    fam_by_year[y] = fam

def fam_of(y, owner):
    if owner == "STATELESS": return "stateless"
    return fam_by_year[y].get(owner, "?")

anom = json.load(open(os.path.join(BASE,"anomalies.json"),encoding="utf-8"))
gid_region = {}
for r in REGIONS:
    for u in json.load(open(os.path.join(BASE,"assign_inputs",f"units_{r}.json"),encoding="utf-8")):
        gid_region[u["gid"]] = r

auto_fixed = 0
queue = []
edits = defaultdict(dict)   # (region, year) -> {gid: new_owner}
for y, items in anom.items():
    for a in items:
        if a["kind"] == "flipflop":
            # detail: "y0:A -> y1:B -> y2:C"
            parts = a["detail"].split(" -> ")
            y0o = parts[0].split(":",1)[1]
            cur = parts[1].split(":",1)[1]
            fa, fb = fam_of(y, y0o), fam_of(y, cur)
            if {fa, fb} <= {"stateless"} or (fa == fb and fa == "stateless"):
                edits[(gid_region[a["gid"]], y)][a["gid"]] = y0o
                auto_fixed += 1
            else:
                queue.append({**a, "year": y})
        else:  # teleport
            if fam_of(y, a["owner"]) == "stateless":
                continue   # scattered zone labels are fine, ignore
            queue.append({**a, "year": y})

for (r, y), fixes in edits.items():
    fp = os.path.join(BASE,"assignments",f"assign_{r}_{y}.json")
    d = json.load(open(fp,encoding="utf-8"))
    for a in d["assignments"]:
        if a["gid"] in fixes: a["owner"] = fixes[a["gid"]]
    json.dump(d, open(fp,"w",encoding="utf-8"), ensure_ascii=False)

# batch remaining by year ranges for fixer agents (~50 per batch)
queue.sort(key=lambda a: (YEARS.index(a["year"]), a["gid"]))
batches = [queue[i:i+50] for i in range(0, len(queue), 50)]
json.dump(batches, open(os.path.join(BASE,"fix_batches.json"),"w",encoding="utf-8"),
          ensure_ascii=False, indent=1)
print(f"auto-smoothed: {auto_fixed} | queued for agents: {len(queue)} in {len(batches)} batches")
kinds = defaultdict(int)
for q in queue: kinds[q["kind"]] += 1
print(dict(kinds))
