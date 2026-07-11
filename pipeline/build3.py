"""Build atlas v3: unit-based geometry + per-snapshot ownership from agent assignments."""
import json, os, sys, difflib
from collections import defaultdict

BASE = os.path.dirname(os.path.abspath(__file__))
YEARS = [("bc123000","123,000 BCE"),("bc10000","10,000 BCE"),("bc8000","8000 BCE"),
         ("bc5000","5000 BCE"),("bc4000","4000 BCE"),("bc3000","3000 BCE"),
         ("bc2000","2000 BCE"),("bc1500","1500 BCE"),("bc1000","1000 BCE"),
         ("bc700","700 BCE"),("bc500","500 BCE"),("bc400","400 BCE"),
         ("bc323","323 BCE"),("bc300","300 BCE"),("bc200","200 BCE"),
         ("bc100","100 BCE"),("bc1","1 BCE"),("100","100 CE"),("200","200 CE"),
         ("300","300 CE"),("400","400 CE"),("500","500 CE"),("600","600 CE"),
         ("700","700 CE"),("800","800 CE"),("900","900 CE"),("1000","1000 CE"),
         ("1100","1100 CE"),("1200","1200 CE"),("1279","1279 CE"),("1300","1300 CE"),
         ("1400","1400 CE"),("1492","1492 CE"),("1500","1500 CE"),("1530","1530 CE"),
         ("1600","1600 CE"),("1650","1650 CE"),("1700","1700 CE"),("1715","1715 CE"),
         ("1783","1783 CE"),("1800","1800 CE"),("1815","1815 CE"),("1880","1880 CE"),
         ("1900","1900 CE"),("1914","1914 CE"),("1920","1920 CE"),("1930","1930 CE"),
         ("1938","1938 CE"),("1945","1945 CE"),("1960","1960 CE"),("1994","1994 CE"),
         ("2000","2000 CE"),("2010","Present")]
REGIONS = ["mideast","eastafrica","irancentral","southasia","eastasia","seasia"]
FAMS = {"neareast","nile","iranic","hellenistic","islamic","steppe","sinic",
        "tibetan","indic","seasia","austronesian","african","colonial","stateless"}

units = json.load(open(os.path.join(BASE,"units_geo.json"), encoding="utf-8"))
groups = json.load(open(os.path.join(BASE,"groups.json"), encoding="utf-8"))
gid_units = {g["gid"]: g["units"] for g in groups}
unit_idx = {u["u"]: i for i, u in enumerate(units)}
all_gids = set(gid_units)

problems = []
snapshots = []
STATELESS_TOKENS = {"stateless", "none", "unclaimed", "uninhabited"}

for y, label in YEARS:
    roster = json.load(open(os.path.join(BASE,"rosters",f"roster_{y}.json"), encoding="utf-8"))
    pol_info = {}                      # canonical name -> {family, blurb, capital?}
    for p in roster["polities"]:
        pol_info[p["name"]] = {"f": p["family"], "b": p.get("blurb",""), "c": p.get("capital")}
    # collect assignments + new polities from the 6 region files
    owner_by_gid = {}
    conf_by_gid = {}
    for r in REGIONS:
        fp = os.path.join(BASE,"assignments",f"assign_{r}_{y}.json")
        if not os.path.exists(fp):
            problems.append(f"{y}: MISSING {r}"); continue
        try:
            d = json.load(open(fp, encoding="utf-8"))
        except Exception as ex:
            problems.append(f"{y}/{r}: unparseable ({ex})"); continue
        for np_ in d.get("new_polities", []):
            nm = (np_.get("name") or "").strip()
            if not nm: continue
            fam = np_.get("family") if np_.get("family") in FAMS else "stateless"
            if nm not in pol_info:
                pol_info[nm] = {"f": fam, "b": np_.get("blurb",""), "c": np_.get("capital"), "new": True}
        for a in d.get("assignments", []):
            gid = a.get("gid")
            if gid in owner_by_gid: continue
            owner_by_gid[gid] = (a.get("owner") or "STATELESS").strip()
            conf_by_gid[gid] = a.get("conf","high")
    missing = all_gids - set(owner_by_gid)
    if missing:
        problems.append(f"{y}: {len(missing)} unassigned gids -> STATELESS")
        for g in missing: owner_by_gid[g] = "STATELESS"
    # canonicalize owner names
    names = list(pol_info)
    lower = {n.casefold(): n for n in names}
    def canon(nm):
        if nm.upper() == "STATELESS" or nm.casefold() in STATELESS_TOKENS: return None
        if nm in pol_info: return nm
        if nm.casefold() in lower: return lower[nm.casefold()]
        close = difflib.get_close_matches(nm, names, n=1, cutoff=0.86)
        if close:
            return close[0]
        pol_info[nm] = {"f": "stateless", "b": "", "unmatched": True}
        names.append(nm); lower[nm.casefold()] = nm
        problems.append(f"{y}: unmatched owner '{nm}' kept as-is")
        return nm
    canon_by_gid = {g: canon(nm) for g, nm in owner_by_gid.items()}
    # per-unit owner + polity area totals
    area_by_owner = defaultdict(float)
    owner_by_unit = {}
    for gid, owner in canon_by_gid.items():
        for u in gid_units[gid]:
            owner_by_unit[u] = owner
            if owner: area_by_owner[owner] += units[unit_idx[u]]["a"]
    pol_list = sorted(area_by_owner, key=lambda n: -area_by_owner[n])
    pidx = {n: i for i, n in enumerate(pol_list)}
    own = []
    for u in units:
        o = owner_by_unit.get(u["u"])
        own.append(pidx[o] if o else -1)
    pol_out = []
    for n in pol_list:
        pi = pol_info[n]
        e = {"d": n, "f": pi["f"] if pi["f"] in FAMS else "stateless", "b": pi.get("b","")}
        if pi.get("c"): e["c"] = pi["c"]
        pol_out.append(e)
    lowc = sum(1 for g, c in conf_by_gid.items() if c == "low")
    snapshots.append({"y": y, "label": label, "title": roster["era_title"],
                      "narrative": roster["era_narrative"], "pol": pol_out, "own": own,
                      "lowc": lowc})

base_layers = json.load(open(os.path.join(BASE,"clipped","base.json"), encoding="utf-8"))
units_out = [{"u":u["u"],"nm":u["nm"],"iso":u["iso"],"a":u["a"],"cx":u["cx"],"cy":u["cy"],"g":u["g"]} for u in units]
data = {"bbox":[32.0,-9.5,116.5,46.0], "base": base_layers, "units": units_out, "snapshots": snapshots}
data_js = json.dumps(data, separators=(",",":"), ensure_ascii=False).replace("</","<\\/")

tpl = open(os.path.join(BASE,"template3.html"), encoding="utf-8").read()
fonts = open(os.path.join(BASE,"fonts","fonts.css"), encoding="utf-8").read()
html = tpl.replace("/*__FONTS__*/", fonts).replace("/*__DATA__*/ null", data_js)
out = os.path.join(BASE,"atlas.html")
open(out,"w",encoding="utf-8").write(html)
print(f"snapshots: {len(snapshots)}/53, units: {len(units_out)}")
print(f"atlas.html: {os.path.getsize(out)//1024} KB")
print(f"PROBLEMS ({len(problems)}):" if problems else "no problems")
for p in problems[:50]: print(" -", p)
