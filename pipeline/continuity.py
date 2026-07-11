"""Detect suspicious assignment patterns across the unit x snapshot ownership matrix.

Flags:
  flipflop  - unit owned A,B,A across three consecutive snapshots (B differs)
  teleport  - unit belongs to a multi-unit polity but its nearest same-owner
              unit is > 6 degrees away (suspicious enclave)
Outputs anomalies.json: {year: [{gid, name, lon, lat, owner, kind, detail}]}
"""
import json, os, math
from collections import defaultdict

BASE = os.path.dirname(os.path.abspath(__file__))
YEARS = ["bc123000","bc10000","bc8000","bc5000","bc4000","bc3000","bc2000","bc1500",
         "bc1000","bc700","bc500","bc400","bc323","bc300","bc200","bc100","bc1",
         "100","200","300","400","500","600","700","800","900","1000","1100","1200",
         "1279","1300","1400","1492","1500","1530","1600","1650","1700","1715",
         "1783","1800","1815","1880","1900","1914","1920","1930","1938","1945",
         "1960","1994","2000","2010"]
REGIONS = ["mideast","eastafrica","irancentral","southasia","eastasia","seasia"]

groups = {g["gid"]: g for g in json.load(open(os.path.join(BASE,"groups.json"),encoding="utf-8"))}

own = defaultdict(dict)   # gid -> year -> owner (raw string, STATELESS normalized)
for y in YEARS:
    for r in REGIONS:
        fp = os.path.join(BASE,"assignments",f"assign_{r}_{y}.json")
        if not os.path.exists(fp): continue
        try: d = json.load(open(fp,encoding="utf-8"))
        except Exception: continue
        for a in d.get("assignments",[]):
            o = (a.get("owner") or "STATELESS").strip()
            own[a["gid"]][y] = "STATELESS" if o.upper()=="STATELESS" else o

anom = defaultdict(list)

# flip-flops
for gid, series in own.items():
    for i in range(1, len(YEARS)-1):
        y0,y1,y2 = YEARS[i-1],YEARS[i],YEARS[i+1]
        a,b,c = series.get(y0), series.get(y1), series.get(y2)
        if a and b and c and a==c and a!=b:
            g = groups[gid]
            anom[y1].append({"gid":gid,"name":g["name"],"lon":g["cx"],"lat":g["cy"],
                             "owner":b,"kind":"flipflop",
                             "detail":f"{y0}:{a} -> {y1}:{b} -> {y2}:{c}"})

# teleport enclaves
for y in YEARS:
    members = defaultdict(list)
    for gid, series in own.items():
        o = series.get(y)
        if o and o != "STATELESS": members[o].append(gid)
    for o, gids in members.items():
        if len(gids) < 2: continue
        for gid in gids:
            g = groups[gid]
            dmin = min(math.hypot(g["cx"]-groups[h]["cx"], g["cy"]-groups[h]["cy"])
                       for h in gids if h != gid)
            if dmin > 6.0:
                anom[y].append({"gid":gid,"name":g["name"],"lon":g["cx"],"lat":g["cy"],
                                "owner":o,"kind":"teleport",
                                "detail":f"nearest same-owner unit {dmin:.1f} deg away"})

total = sum(len(v) for v in anom.values())
json.dump(anom, open(os.path.join(BASE,"anomalies.json"),"w",encoding="utf-8"),
          ensure_ascii=False, indent=1)
print(f"anomalies: {total} across {len(anom)} snapshots")
for y in YEARS:
    if y in anom and anom[y]:
        kinds = defaultdict(int)
        for a in anom[y]: kinds[a["kind"]] += 1
        print(f"  {y}: {dict(kinds)}")
