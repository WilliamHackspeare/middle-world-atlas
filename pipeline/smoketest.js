// Headless smoke test of the built atlas: load in jsdom, exercise every snapshot + interactions.
const fs = require('fs');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync('atlas.html', 'utf8');
const errors = [];

const dom = new JSDOM(`<!doctype html><html><head></head><body></body></html>`, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole: new (require('jsdom').VirtualConsole)().on('jsdomError', e => errors.push('jsdomError: ' + e.message))
                                                          .on('error', (...a) => errors.push('console.error: ' + a.join(' '))),
});

const { window } = dom;
const doc = window.document;

// jsdom does not implement matchMedia (real browsers all do); polyfill before the page script runs
window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
// SVG measurement stubs, also needed before scripts execute
window.SVGElement.prototype.getBBox = function () { return { x: 0, y: 0, width: 10, height: 10 }; };
const origGBCR0 = window.Element.prototype.getBoundingClientRect;
window.Element.prototype.getBoundingClientRect = function () {
  if (this.id === 'map') return { x: 0, y: 0, left: 0, top: 0, width: 1400, height: 800, right: 1400, bottom: 800 };
  return origGBCR0.call(this);
};
// now inject the page (scripts run on insertion)
doc.body.innerHTML = html;
[...doc.body.querySelectorAll('script')].forEach(old => {
  const s = doc.createElement('script');
  s.textContent = old.textContent;
  old.replaceWith(s);
});

setTimeout(() => {
  const results = { errors: [], checks: {} };

  const svg = doc.getElementById('map');
  const paths = doc.querySelectorAll('.polity');
  results.checks.unitPaths = paths.length;
  results.checks.ticks = doc.querySelectorAll('#ticks span').length;
  results.checks.legendChips = doc.querySelectorAll('.chip').length;
  results.checks.eraTitle0 = doc.getElementById('eratitle').textContent;
  results.checks.yearLabel0 = doc.getElementById('yearbig').textContent;

  // sweep all snapshots via the slider
  const slider = doc.getElementById('yearslider');
  const seen = [];
  const nSnaps = +slider.max + 1;
  for (let i = 0; i < nSnaps; i++) {
    slider.value = String(i);
    slider.dispatchEvent(new window.Event('input', { bubbles: true }));
    const title = doc.getElementById('eratitle').textContent;
    const label = doc.getElementById('yearbig').textContent;
    const colored = [...doc.querySelectorAll('.polity')].filter(p => (p.getAttribute('fill') || '').startsWith('hsl')).length;
    const labels = doc.querySelectorAll('.maplabel').length;
    if (!title || !label) results.errors.push(`snapshot ${i}: missing title/label`);
    if (colored === 0) results.errors.push(`snapshot ${i} (${label}): zero colored units`);
    seen.push({ i, label, colored, labels });
  }
  results.checks.snapshotsSwept = seen.length;
  results.checks.minColored = Math.min(...seen.map(s => s.colored));
  results.checks.maxColored = Math.max(...seen.map(s => s.colored));
  results.checks.sample = [seen[0], seen[23], seen[30], seen[52]];

  // click a unit -> drawer opens
  slider.value = '23';
  slider.dispatchEvent(new window.Event('input', { bubbles: true }));
  const target = [...doc.querySelectorAll('.polity')].find(p => +p.dataset.pi >= 0);
  if (!target) {
    results.errors.push('no clickable unit found (pi>=0)');
    results.checks.polityGroupExists = !!doc.getElementById('polities');
    results.checks.svgChildren = svg ? svg.childNodes.length : 'no svg';
  } else {
    const PE = window.PointerEvent || window.MouseEvent;
    const opts = { bubbles: true, clientX: 500, clientY: 400, pointerId: 1 };
    target.dispatchEvent(new PE('pointerdown', opts));
    target.dispatchEvent(new PE('pointerup', opts));
    results.checks.drawerOpen = doc.getElementById('drawer').classList.contains('open');
    results.checks.drawerName = doc.getElementById('dname').textContent;
    results.checks.drawerMeta = doc.getElementById('dmeta').textContent.slice(0, 120);
    results.checks.drawerChips = doc.getElementById('dyears').children.length;
  }

  // legend filter
  const chip = doc.querySelector('.chip[data-fam="islamic"]');
  if (chip) {
    chip.dispatchEvent(new window.Event('click', { bubbles: true }));
    results.checks.filterApplied = doc.getElementById('polities').classList.contains('flt');
    results.checks.filterOnUnits = doc.querySelectorAll('.polity.fon').length;
    chip.dispatchEvent(new window.Event('click', { bubbles: true }));
    results.checks.filterCleared = !doc.getElementById('polities').classList.contains('flt');
  } else results.errors.push('legend chip missing');

  // theme switch re-render
  doc.documentElement.setAttribute('data-theme', 'light');

  results.errors.push(...errors);
  console.log(JSON.stringify(results, null, 1));
  process.exit(results.errors.length ? 1 : 0);
}, 2500);
