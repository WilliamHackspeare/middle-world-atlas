const DATA = /*__DATA__*/ null;

/* ---------- constants ---------- */
const BB = DATA.bbox;
const K = 12;
const W = (BB[2]-BB[0])*K, H = (BB[3]-BB[1])*K;
const FAM = {
  neareast:     ["#a86f3f", "Ancient Near East"],
  nile:         ["#b3a45c", "Nile world"],
  iranic:       ["#c3543f", "Iranic"],
  hellenistic:  ["#9a63b4", "Greco-Roman"],
  islamic:      ["#3f9963", "Islamic"],
  steppe:       ["#5b9fd8", "Steppe & Turko-Mongol"],
  sinic:        ["#d9b13b", "Sinic"],
  tibetan:      ["#b0568f", "Tibetan & Himalayan"],
  indic:        ["#dd8033", "Indic"],
  seasia:       ["#25a08c", "Mainland SE Asia"],
  austronesian: ["#5878cc", "Maritime SE Asia"],
  african:      ["#8f7a52", "African"],
  colonial:     ["#8892a6", "Colonial"],
  stateless:    ["", "Sparsely settled"]
};
const SNAPS = DATA.snapshots;
const UNITS = DATA.units;
const $ = id => document.getElementById(id);
const svg = $("map");
const NS = "http://www.w3.org/2000/svg";

/* ---------- projection & paths ---------- */
const px = lon => (lon-BB[0])*K;
const py = lat => (BB[3]-lat)*K;
function pathFor(polys){
  let d = "";
  for(const poly of polys) for(const ring of poly){
    d += "M";
    for(let i=0;i<ring.length;i++){
      d += (i?"L":"") + px(ring[i][0]).toFixed(1) + " " + py(ring[i][1]).toFixed(1);
    }
    d += "Z";
  }
  return d;
}

/* ---------- color ---------- */
function hash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function hexToHsl(hex){
  const r=parseInt(hex.slice(1,3),16)/255, g=parseInt(hex.slice(3,5),16)/255, b=parseInt(hex.slice(5,7),16)/255;
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b); let h=0,s=0,l=(mx+mn)/2;
  if(mx!==mn){ const d=mx-mn; s=l>.5? d/(2-mx-mn): d/(mx+mn);
    h = mx===r? (g-b)/d+(g<b?6:0) : mx===g? (b-r)/d+2 : (r-g)/d+4; h*=60; }
  return [h,s*100,l*100];
}
const isLight = () => {
  const t = document.documentElement.getAttribute("data-theme");
  if(t) return t==="light";
  return window.matchMedia("(prefers-color-scheme: light)").matches;
};
function colorFor(name, fam){
  const base = FAM[fam] && FAM[fam][0] ? FAM[fam][0] : "#888888";
  const [h,s,l] = hexToHsl(base);
  const hs = hash(name);
  const dh = ((hs % 17) - 8);
  const dl = (((hs>>5) % 15) - 7);
  const dk = isLight()? -4 : 0;
  return `hsl(${(h+dh+360)%360} ${Math.max(18,Math.min(78,s+((hs>>9)%9)-4))}% ${Math.max(22,Math.min(68,l+dl+dk))}%)`;
}
function swatchFor(fam){ return FAM[fam] ? (FAM[fam][0] || "var(--stateless-bg)") : "#888"; }

/* ---------- svg scaffolding ---------- */
svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
svg.innerHTML = `
<defs>
  <pattern id="hatch" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
    <rect width="7" height="7" fill="var(--stateless-bg)"/>
    <line x1="0" y1="0" x2="0" y2="7" stroke="var(--stateless-line)" stroke-width="1.1"/>
  </pattern>
  <clipPath id="frame"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
</defs>
<rect x="0" y="0" width="${W}" height="${H}" fill="var(--sea)"/>
<g clip-path="url(#frame)">
  <g id="gland"></g>
  <g id="ggrat"></g>
  <g id="glakes"></g>
  <g id="grivers"></g>
  <g id="polities"></g>
  <g id="glabels"></g>
</g>`;

(function renderBase(){
  const land = document.createElementNS(NS,"path");
  land.setAttribute("d", pathFor(DATA.base.land));
  land.setAttribute("fill","var(--land)");
  land.setAttribute("stroke","var(--coast)");
  land.setAttribute("stroke-width",".5");
  land.setAttribute("fill-rule","evenodd");
  $("gland").appendChild(land);
  let g = "";
  for(let lon=Math.ceil(BB[0]/10)*10; lon<BB[2]; lon+=10) g += `M${px(lon)} 0V${H}`;
  for(let lat=Math.ceil(BB[1]/10)*10; lat<BB[3]; lat+=10) g += `M0 ${py(lat)}H${W}`;
  const gp = document.createElementNS(NS,"path");
  gp.setAttribute("d",g); gp.setAttribute("class","grat");
  $("ggrat").appendChild(gp);
  const lakes = document.createElementNS(NS,"path");
  lakes.setAttribute("d", pathFor(DATA.base.lakes));
  lakes.setAttribute("fill","var(--lake)");
  lakes.setAttribute("stroke","var(--coast)");
  lakes.setAttribute("stroke-width",".4");
  lakes.setAttribute("fill-rule","evenodd");
  $("glakes").appendChild(lakes);
  let rd = "";
  for(const line of DATA.base.rivers){
    rd += "M";
    for(let i=0;i<line.length;i++) rd += (i?"L":"") + px(line[i][0]).toFixed(1)+" "+py(line[i][1]).toFixed(1);
  }
  const rp = document.createElementNS(NS,"path");
  rp.setAttribute("d",rd); rp.setAttribute("class","river");
  $("grivers").appendChild(rp);
})();

/* ---------- unit layer (built once) ---------- */
const unitEls = [];
(function buildUnits(){
  const gp = $("polities");
  for(let i=0;i<UNITS.length;i++){
    const p = document.createElementNS(NS,"path");
    p.setAttribute("d", pathFor(UNITS[i].g));
    p.setAttribute("fill-rule","evenodd");
    p.setAttribute("class","polity");
    p.dataset.ui = i;
    gp.appendChild(p);
    unitEls.push(p);
  }
})();
const LAND_TOTAL = UNITS.reduce((t,u)=>t+u.a, 0);

/* ---------- presence index (display -> snapshot indices) ---------- */
const PRESENCE = new Map();
SNAPS.forEach((s,si)=>{
  for(const p of s.pol){
    if(!PRESENCE.has(p.d)) PRESENCE.set(p.d, []);
    const arr = PRESENCE.get(p.d);
    if(arr[arr.length-1] !== si) arr.push(si);
  }
});

/* ---------- view state ---------- */
let vx=0, vy=0, vw=W, vh=H;
function applyView(){
  svg.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
  renderLabels();
}
function zoomAt(cx, cy, factor){
  const nw = Math.max(W/60, Math.min(W, vw*factor));
  const nh = nw*(H/W);
  vx = cx - (cx-vx)*(nw/vw);
  vy = cy - (cy-vy)*(nh/vh);
  vw=nw; vh=nh;
  vx = Math.max(0, Math.min(W-vw, vx));
  vy = Math.max(0, Math.min(H-vh, vy));
  applyView();
}
function clientToMap(e){
  const r = svg.getBoundingClientRect();
  const scale = Math.max(vw/r.width, vh/r.height);
  const dispW = vw/scale, dispH = vh/scale;
  const ox = (r.width-dispW)/2, oy = (r.height-dispH)/2;
  return [vx + (e.clientX-r.left-ox)*scale, vy + (e.clientY-r.top-oy)*scale];
}

/* ---------- render a snapshot (recolor units) ---------- */
let cur = 0, selName = null, famFilter = null, hoveredPi = null;
let polMembers = [];   // per current snapshot: polity idx -> [unit indices]

function renderYear(i){
  cur = i;
  const s = SNAPS[i];
  polMembers = s.pol.map(()=>[]);
  for(let u=0;u<UNITS.length;u++){
    const o = s.own[u];
    const el = unitEls[u];
    if(o < 0){
      el.setAttribute("fill","url(#hatch)");
      el.setAttribute("stroke","var(--stateless-bg)");
      el.setAttribute("stroke-width","0.5");
      el.dataset.pi = -1;
      el.setAttribute("class","polity fam-stateless" + (famFilter==="stateless"?" fon":""));
    } else {
      const pol = s.pol[o];
      const c = colorFor(pol.d, pol.f);
      el.setAttribute("fill", c);
      el.setAttribute("stroke", c);
      el.setAttribute("stroke-width","0.7");
      el.dataset.pi = o;
      el.setAttribute("class","polity fam-"+pol.f
        + (famFilter===pol.f?" fon":"") + (selName===pol.d?" selected":""));
      polMembers[o].push(u);
    }
  }
  $("polities").classList.toggle("flt", !!famFilter);
  renderLabels();
  $("erayear").textContent = "Snapshot · " + s.label;
  $("eratitle").textContent = s.title;
  $("eranarr").textContent = s.narrative;
  $("yearbig").textContent = s.label;
  $("yearslider").value = i;
  document.querySelectorAll("#ticks span").forEach((el,ti)=>{
    el.style.color = ti===i ? "var(--gold)" : "";
  });
  if(selName) refreshDrawerYearChips();
}

/* ---------- labels: computed per polity ---------- */
function renderLabels(){
  const gl = $("glabels");
  gl.textContent = "";
  const s = SNAPS[cur];
  const pxPerUnit = (svg.getBoundingClientRect().width || W) / vw;
  const zoom = W/vw;
  const placed = [];
  const cap = Math.round(26 + Math.min(48, (zoom-1)*7));
  const cands = [];
  for(let o=0;o<s.pol.length;o++){
    const mem = polMembers[o];
    if(!mem || !mem.length) continue;
    let a=0, sx=0, sy=0;
    for(const u of mem){ const un=UNITS[u]; a+=un.a; sx+=un.cx*un.a; sy+=un.cy*un.a; }
    const wx = sx/a, wy = sy/a;
    // snap to nearest member centroid so the label sits on the polity
    let bx=UNITS[mem[0]].cx, by=UNITS[mem[0]].cy, bd=1e9;
    for(const u of mem){
      const un=UNITS[u];
      const d=(un.cx-wx)*(un.cx-wx)+(un.cy-wy)*(un.cy-wy);
      if(d<bd){bd=d; bx=un.cx; by=un.cy;}
    }
    cands.push({d: s.pol[o].d, a, lon: bx, lat: by});
  }
  cands.sort((p,q)=>q.a-p.a);
  for(const c of cands){
    const cx = px(c.lon), cy = py(c.lat);
    if(cx<vx||cx>vx+vw||cy<vy||cy>vy+vh) continue;
    const screenSpan = Math.sqrt(c.a) * K * pxPerUnit;
    if(screenSpan < 30) continue;
    const targetPx = Math.max(10, Math.min(28, screenSpan * 0.14));
    const size = targetPx / pxPerUnit;
    let lines = [c.d];
    const words = c.d.split(" ");
    if(c.d.length > 13 && words.length > 1){
      let l1 = "", i = 0;
      while(i < words.length-1 && (l1.length + words[i].length) < c.d.length/2){ l1 += (l1?" ":"")+words[i]; i++; }
      lines = [l1 || words[0], words.slice(l1?i:1).join(" ")];
    }
    const imperial = screenSpan > 260 && c.d.length < 30;
    const maxLine = Math.max(...lines.map(l=>l.length));
    const wpx = maxLine * size * (imperial ? 0.66 : 0.52);
    const hpx = lines.length * size * 1.05;
    let lx = cx, ly = cy;
    if(wpx < vw){ lx = Math.max(vx + wpx/2 + 2, Math.min(vx + vw - wpx/2 - 2, lx)); }
    ly = Math.max(vy + hpx*0.8 + 2, Math.min(vy + vh - 4, ly));
    let clash = false;
    for(const pl of placed){
      if(Math.abs(pl.y-ly) < (hpx+pl.h)*0.62 && Math.abs(pl.x-lx) < (wpx+pl.w)*0.42){ clash=true; break; }
    }
    if(clash) continue;
    placed.push({x:lx,y:ly,h:hpx,w:wpx});
    const t = document.createElementNS(NS,"text");
    t.setAttribute("x",lx.toFixed(1)); t.setAttribute("y",ly.toFixed(1));
    t.setAttribute("text-anchor","middle");
    t.setAttribute("font-size", size.toFixed(1));
    t.setAttribute("class", "maplabel" + (imperial ? " imperial":""));
    if(imperial) t.setAttribute("letter-spacing", (size*0.12).toFixed(1));
    if(lines.length === 1){
      t.textContent = c.d;
    } else {
      lines.forEach((ln, li)=>{
        const ts = document.createElementNS(NS,"tspan");
        ts.setAttribute("x", lx.toFixed(1));
        ts.setAttribute("dy", li===0 ? (-(lines.length-1)*0.55*size).toFixed(1) : (size*1.05).toFixed(1));
        ts.textContent = ln;
        t.appendChild(ts);
      });
    }
    gl.appendChild(t);
    if(placed.length >= cap) break;
  }
}

/* ---------- hover: highlight the whole polity ---------- */
const tip = $("tip");
function setHover(pi){
  if(hoveredPi === pi) return;
  if(hoveredPi !== null && hoveredPi >= 0 && polMembers[hoveredPi])
    for(const u of polMembers[hoveredPi]) unitEls[u].classList.remove("hovered");
  hoveredPi = pi;
  if(pi !== null && pi >= 0 && polMembers[pi])
    for(const u of polMembers[pi]) unitEls[u].classList.add("hovered");
}
svg.addEventListener("pointermove", e=>{
  const el = e.target.closest ? e.target.closest(".polity") : null;
  if(el){
    const ui = +el.dataset.ui;
    const pi = +el.dataset.pi;
    setHover(pi >= 0 ? pi : null);
    const s = SNAPS[cur];
    const polName = pi >= 0 ? s.pol[pi].d : "Sparsely settled and stateless peoples";
    const fam = pi >= 0 ? s.pol[pi].f : "stateless";
    tip.style.display = "block";
    tip.innerHTML = "<b></b><span></span>";
    tip.querySelector("b").textContent = polName;
    tip.querySelector("span").textContent = (FAM[fam]?FAM[fam][1]:"") + " · " + UNITS[ui].nm;
    const tx = Math.min(e.clientX+14, innerWidth-tip.offsetWidth-8);
    const ty = Math.min(e.clientY+14, innerHeight-tip.offsetHeight-8);
    tip.style.left = tx+"px"; tip.style.top = ty+"px";
  } else { setHover(null); tip.style.display = "none"; }
});
svg.addEventListener("pointerleave", ()=>{ setHover(null); tip.style.display="none"; });

/* ---------- pan / zoom / click ---------- */
let downXY=null, moved=false, downEl=null;
svg.addEventListener("pointerdown", e=>{
  downXY=[e.clientX,e.clientY]; moved=false;
  downEl = e.target.closest ? e.target.closest(".polity") : null;
  svg.classList.add("dragging");
  if(svg.setPointerCapture) try { svg.setPointerCapture(e.pointerId); } catch(_) {}
});
svg.addEventListener("pointermove", e=>{
  if(!downXY) return;
  const dx=e.clientX-downXY[0], dy=e.clientY-downXY[1];
  if(Math.abs(dx)+Math.abs(dy)>3) moved=true;
  if(moved){
    const r = svg.getBoundingClientRect();
    const scale = Math.max(vw/r.width, vh/r.height);
    vx -= dx*scale; vy -= dy*scale;
    vx = Math.max(0, Math.min(W-vw, vx)); vy = Math.max(0, Math.min(H-vh, vy));
    svg.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
    downXY=[e.clientX,e.clientY];
  }
});
svg.addEventListener("pointerup", e=>{
  svg.classList.remove("dragging");
  if(downXY && !moved){
    if(downEl && +downEl.dataset.pi >= 0) openDrawer(+downEl.dataset.pi, +downEl.dataset.ui);
    else closeDrawer();
  }
  if(moved) renderLabels();
  downXY=null; downEl=null;
});
svg.addEventListener("wheel", e=>{
  e.preventDefault();
  const [mx,my] = clientToMap(e);
  zoomAt(mx,my, e.deltaY>0 ? 1.18 : 1/1.18);
},{passive:false});
svg.addEventListener("dblclick", ()=>{ vx=0;vy=0;vw=W;vh=H; applyView(); });
$("zin").onclick = ()=> zoomAt(vx+vw/2, vy+vh/2, 1/1.35);
$("zout").onclick = ()=> zoomAt(vx+vw/2, vy+vh/2, 1.35);
$("zreset").onclick = ()=>{ vx=0;vy=0;vw=W;vh=H; applyView(); };

/* ---------- drawer ---------- */
function esc(s){ const d=document.createElement("i"); d.textContent=s; return d.innerHTML; }
function openDrawer(pi, ui){
  const s = SNAPS[cur];
  const pol = s.pol[pi];
  selName = pol.d;
  document.querySelectorAll(".polity.selected").forEach(p=>p.classList.remove("selected"));
  for(const u of polMembers[pi]) unitEls[u].classList.add("selected");
  $("dname").textContent = pol.d;
  $("dfamname").textContent = FAM[pol.f] ? FAM[pol.f][1] : pol.f;
  document.querySelector("#dfam .sw").style.background = swatchFor(pol.f);
  $("dblurb").textContent = pol.b || "";
  let area = 0;
  for(const u of polMembers[pi]) area += UNITS[u].a;
  let meta = "";
  if(pol.c) meta += `<div class="dmeta"><b>Chief city:</b> ${esc(pol.c)}</div>`;
  if(ui !== undefined) meta += `<div class="dmeta"><b>Clicked province:</b> ${esc(UNITS[ui].nm)}</div>`;
  meta += `<div class="dmeta"><b>Share of frame:</b> ${(100*area/LAND_TOTAL).toFixed(1)}% of mapped land · ${polMembers[pi].length} units</div>`;
  $("dmeta").innerHTML = meta;
  refreshDrawerYearChips();
  $("drawer").classList.add("open");
}
function refreshDrawerYearChips(){
  const idx = PRESENCE.get(selName) || [];
  const dy = $("dyears");
  dy.textContent = "";
  for(const si of idx){
    const b = document.createElement("button");
    b.textContent = SNAPS[si].label;
    if(si===cur) b.className="cur";
    b.onclick = ()=>{ stopPlay(); renderYear(si); };
    dy.appendChild(b);
  }
  $("dspan").style.display = idx.length ? "" : "none";
}
function closeDrawer(){
  $("drawer").classList.remove("open"); selName=null;
  document.querySelectorAll(".polity.selected").forEach(p=>p.classList.remove("selected"));
}
$("dclose").onclick = closeDrawer;

/* ---------- legend ---------- */
const chipsBox = $("famchips");
for(const key in FAM){
  const chip = document.createElement("button");
  chip.className = "chip"; chip.dataset.fam = key;
  const sw = document.createElement("span"); sw.className="sw";
  sw.style.background = key==="stateless" ? "var(--stateless-bg)" : FAM[key][0];
  chip.appendChild(sw);
  chip.appendChild(document.createTextNode(FAM[key][1]));
  chip.onclick = ()=>{
    famFilter = famFilter===key ? null : key;
    document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("on", c.dataset.fam===famFilter));
    renderYear(cur);
  };
  chipsBox.appendChild(chip);
}

/* ---------- timeline ---------- */
const slider = $("yearslider");
slider.max = SNAPS.length-1;
const ticks = $("ticks");
SNAPS.forEach((s,i)=>{
  const sp = document.createElement("span");
  sp.textContent = (i%4===1 || i===SNAPS.length-1) ? s.label : "·";
  sp.title = s.label; sp.style.cursor="pointer";
  sp.onclick = ()=>{ stopPlay(); renderYear(i); };
  ticks.appendChild(sp);
});
slider.addEventListener("input", ()=>{ stopPlay(); renderYear(+slider.value); });

let playing = null;
function stopPlay(){
  if(playing){ clearInterval(playing); playing=null;
    $("playicon").innerHTML = '<path d="M3 1.5 L12 7 L3 12.5 Z" fill="currentColor"/>';
    $("playbtn").setAttribute("aria-label","Play animation");
  }
}
function startPlay(){
  if(cur >= SNAPS.length-1) renderYear(0);
  playing = setInterval(()=>{
    if(cur >= SNAPS.length-1) stopPlay();
    else renderYear(cur+1);
  }, 1500);
  $("playicon").innerHTML = '<rect x="2.5" y="1.5" width="3.2" height="11" fill="currentColor"/><rect x="8.3" y="1.5" width="3.2" height="11" fill="currentColor"/>';
  $("playbtn").setAttribute("aria-label","Pause animation");
}
$("playbtn").onclick = ()=> playing ? stopPlay() : startPlay();

document.addEventListener("keydown", e=>{
  if(e.target.tagName==="INPUT" && e.key!==" ") return;
  if(e.key==="ArrowRight"){ stopPlay(); renderYear(Math.min(SNAPS.length-1, cur+1)); }
  else if(e.key==="ArrowLeft"){ stopPlay(); renderYear(Math.max(0, cur-1)); }
  else if(e.key===" "){
    if(document.activeElement === $("playbtn")) return;
    e.preventDefault(); playing ? stopPlay() : startPlay();
  }
  else if(e.key==="Escape") closeDrawer();
});

$("narrToggle").onclick = ()=>{
  const c = $("cartouche");
  c.classList.toggle("exp");
  const on = c.classList.contains("exp");
  $("narrToggle").textContent = on ? "Hide era summary" : "Show era summary";
  $("narrToggle").setAttribute("aria-expanded", on);
};

document.querySelector("#cartouche .eyebrow").textContent = `An atlas in ${SNAPS.length} snapshots`;

new MutationObserver(()=>renderYear(cur)).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", ()=>renderYear(cur));
window.addEventListener("resize", ()=>renderLabels());

renderYear(0);
