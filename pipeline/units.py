"""Build the unit layer from CGAZ ADM1: clip to frame, simplify, cluster fine countries.

Outputs:
  units_geo.json   - render layer: [{u (unit id), nm, iso, g:[polys]}]
  groups.json      - assignment layer: [{gid, name, iso, cx, cy, a, units:[u...]}]
"""
import json, math, os
from collections import defaultdict

BASE = os.path.dirname(os.path.abspath(__file__))
BBOX = (32.0, -9.5, 116.5, 46.0)
DP_TOL = 0.02
MIN_AREA = 0.008
ROUND = 2

import importlib.util
spec = importlib.util.spec_from_file_location("proc", os.path.join(BASE, "process.py"))
# reuse clip helpers without running the pipeline: copy the functions inline instead
def sh_clip(ring, bbox):
    xmin, ymin, xmax, ymax = bbox
    def clip_edge(pts, inside, intersect):
        out = []
        for i in range(len(pts)):
            cur, prv = pts[i], pts[i-1]
            ci, pi = inside(cur), inside(prv)
            if ci:
                if not pi: out.append(intersect(prv, cur))
                out.append(cur)
            elif pi:
                out.append(intersect(prv, cur))
        return out
    def ix_x(x0):
        return lambda a,b: (x0, a[1] + (x0-a[0])/(b[0]-a[0])*(b[1]-a[1]))
    def ix_y(y0):
        return lambda a,b: (a[0] + (y0-a[1])/(b[1]-a[1])*(b[0]-a[0]), y0)
    pts = [tuple(p) for p in ring]
    for f_in, f_ix in ((lambda p: p[0]>=xmin, ix_x(xmin)), (lambda p: p[0]<=xmax, ix_x(xmax)),
                       (lambda p: p[1]>=ymin, ix_y(ymin)), (lambda p: p[1]<=ymax, ix_y(ymax))):
        pts = clip_edge(pts, f_in, f_ix)
        if not pts: return []
    return pts

def dp(points, tol):
    if len(points) < 3: return points
    def perp(p, a, b):
        ax, ay = a; bx, by = b; px, py = p
        dx, dy = bx-ax, by-ay
        if dx == dy == 0: return math.hypot(px-ax, py-ay)
        t = max(0, min(1, ((px-ax)*dx + (py-ay)*dy) / (dx*dx + dy*dy)))
        return math.hypot(px-(ax+t*dx), py-(ay+t*dy))
    keep = [False]*len(points); keep[0]=keep[-1]=True
    stack=[(0,len(points)-1)]
    while stack:
        i0,i1=stack.pop()
        dmax,idx=0.0,-1
        a,b=points[i0],points[i1]
        for i in range(i0+1,i1):
            d=perp(points[i],a,b)
            if d>dmax: dmax,idx=d,i
        if dmax>tol and idx>0:
            keep[idx]=True; stack.append((i0,idx)); stack.append((idx,i1))
    return [p for p,k in zip(points,keep) if k]

def ring_area(ring):
    s=0.0
    for i in range(len(ring)):
        x0,y0=ring[i]; x1,y1=ring[(i+1)%len(ring)]
        s+=x0*y1-x1*y0
    return abs(s)/2.0

def process_ring(ring):
    c=sh_clip(ring,BBOX)
    if len(c)<3: return None
    s=dp(c,DP_TOL)
    if len(s)<3 or ring_area(s)<MIN_AREA: return None
    return [[round(x,ROUND),round(y,ROUND)] for x,y in s]

def polys_of(geom):
    t=geom.get("type")
    if t=="Polygon": yield geom["coordinates"]
    elif t=="MultiPolygon": yield from geom["coordinates"]

print("loading CGAZ ADM1 (this is large)...", flush=True)
d = json.load(open(os.path.join(BASE,"adm","cgaz_adm1.geojson"), encoding="utf-8"))
print("features:", len(d["features"]), flush=True)

units = []
uid = 0
for f in d["features"]:
    p = f.get("properties") or {}
    name = p.get("shapeName") or p.get("shapeID") or "?"
    iso = p.get("shapeGroup") or "?"
    g = []
    for poly in polys_of(f.get("geometry") or {}):
        outer = process_ring(poly[0])
        if not outer: continue
        rings=[outer]
        for h in poly[1:]:
            hh=process_ring(h)
            if hh: rings.append(hh)
        g.append(rings)
    if not g: continue
    area = sum(ring_area(poly[0]) for poly in g)
    if area < 0.02: continue
    # centroid of largest ring
    best = max(g, key=lambda poly: ring_area(poly[0]))[0]
    a2=0; cx=0; cy=0
    for i in range(len(best)):
        x0,y0=best[i]; x1,y1=best[(i+1)%len(best)]
        cr=x0*y1-x1*y0; a2+=cr; cx+=(x0+x1)*cr; cy+=(y0+y1)*cr
    if abs(a2)>1e-9: cx/=3*a2; cy/=3*a2
    else: cx,cy=best[0]
    units.append({"u":uid,"nm":name,"iso":iso,"g":g,"a":round(area,2),
                  "cx":round(cx,2),"cy":round(cy,2)})
    uid+=1

print("in-frame units:", len(units), flush=True)
by_iso = defaultdict(list)
for u in units: by_iso[u["iso"]].append(u)
print({k:len(v) for k,v in sorted(by_iso.items(), key=lambda kv:-len(kv[1]))}, flush=True)

# ---- cluster countries with many units (k-means on centroids, k for ~<=18 groups) ----
def kmeans(pts, k, iters=40):
    import random
    random.seed(11)
    cents = random.sample(pts, k)
    for _ in range(iters):
        buckets=[[] for _ in range(k)]
        for i,(x,y) in enumerate(pts):
            j=min(range(k), key=lambda c:(x-cents[c][0])**2+(y-cents[c][1])**2)
            buckets[j].append(i)
        newc=[]
        for j in range(k):
            if buckets[j]:
                newc.append((sum(pts[i][0] for i in buckets[j])/len(buckets[j]),
                             sum(pts[i][1] for i in buckets[j])/len(buckets[j])))
            else: newc.append(cents[j])
        if newc==cents: break
        cents=newc
    return buckets

MAXU = 40         # countries above this get clustered
TARGET = 18       # groups per big country target
groups=[]
gid=0
for iso, us in sorted(by_iso.items()):
    if len(us) <= MAXU:
        for u in us:
            groups.append({"gid":gid,"name":u["nm"],"iso":iso,"cx":u["cx"],"cy":u["cy"],
                           "a":u["a"],"units":[u["u"]]})
            gid+=1
    else:
        k=min(TARGET, max(6, round(len(us)/6)))
        pts=[(u["cx"],u["cy"]) for u in us]
        buckets=kmeans(pts,k)
        for b in buckets:
            if not b: continue
            mem=[us[i] for i in b]
            big=max(mem,key=lambda u:u["a"])
            others=len(mem)-1
            nm = big["nm"] + (f" area (+{others} provinces)" if others else "")
            groups.append({"gid":gid,"name":nm,"iso":iso,
                           "cx":round(sum(u["cx"]*u["a"] for u in mem)/sum(u["a"] for u in mem),2),
                           "cy":round(sum(u["cy"]*u["a"] for u in mem)/sum(u["a"] for u in mem),2),
                           "a":round(sum(u["a"] for u in mem),2),
                           "units":[u["u"] for u in mem]})
            gid+=1

print("assignment groups:", len(groups), flush=True)
json.dump(units, open(os.path.join(BASE,"units_geo.json"),"w",encoding="utf-8"),
          separators=(",",":"), ensure_ascii=False)
json.dump(groups, open(os.path.join(BASE,"groups.json"),"w",encoding="utf-8"),
          separators=(",",":"), ensure_ascii=False)
print("units_geo.json:", os.path.getsize(os.path.join(BASE,"units_geo.json"))//1024, "KB")
print("DONE")
