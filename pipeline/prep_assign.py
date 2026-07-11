"""Prepare per-region assignment inputs from groups.json."""
import json, os
BASE = os.path.dirname(os.path.abspath(__file__))
groups = json.load(open(os.path.join(BASE, "groups.json"), encoding="utf-8"))

REGIONS = {
  "mideast":     {"EGY","ISR","PSE","JOR","LBN","SYR","TUR","CYP","SAU","YEM","OMN","ARE","QAT","BHR","KWT","IRQ","GEO","ARM","AZE"},
  "eastafrica":  {"ERI","ETH","DJI","SOM","SDN","SSD","KEN","UGA","TZA","RWA","BDI","MWI","COD","ZMB","MOZ"},
  "irancentral": {"IRN","AFG","TKM","UZB","TJK","KGZ","KAZ","RUS"},
  "southasia":   {"PAK","IND","NPL","BTN","BGD","LKA","MDV"},
  "eastasia":    {"CHN","MNG","TWN","HKG","MAC","PRK","KOR","JPN"},
  "seasia":      {"MMR","THA","LAO","KHM","VNM","MYS","SGP","BRN","IDN","PHL","TLS","PNG","AUS"},
}

def region_of(g):
    for r, isos in REGIONS.items():
        if g["iso"] in isos:
            return r
    # fallback by centroid
    x, y = g["cx"], g["cy"]
    if x < 48: return "eastafrica" if y < 12 else "mideast"
    if x < 62: return "irancentral"
    if x < 92: return "southasia" if y < 37 else "irancentral"
    if y > 20: return "eastasia"
    return "seasia"

byr = {}
unmapped = set()
for g in groups:
    r = region_of(g)
    if g["iso"] not in {i for s in REGIONS.values() for i in s}:
        unmapped.add(g["iso"])
    byr.setdefault(r, []).append({"gid": g["gid"], "name": g["name"], "iso": g["iso"],
                                  "lon": g["cx"], "lat": g["cy"], "sqdeg": g["a"]})

os.makedirs(os.path.join(BASE, "assign_inputs"), exist_ok=True)
for r, items in byr.items():
    items.sort(key=lambda g: (g["iso"], -g["sqdeg"]))
    json.dump(items, open(os.path.join(BASE, "assign_inputs", f"units_{r}.json"), "w",
              encoding="utf-8"), ensure_ascii=False, indent=0)
    print(r, len(items))
if unmapped: print("unmapped ISOs (centroid fallback used):", unmapped)
os.makedirs(os.path.join(BASE, "assignments"), exist_ok=True)
print("prep done")
