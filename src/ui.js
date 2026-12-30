/* =====================================================================
   UI: canvas editing, side panels, test mode, power, exports.
   ===================================================================== */
const $ = id => document.getElementById(id);
const svg = $('canvas'), world = $('world'), overlay = $('overlay'), gridRect = $('gridRect');
const inl = $('inlineEdit');
const TABS = ['graph', 'matrix', 'test', 'power', 'optimise', 'compare', 'export'];

let G = { nodes: [], edges: [], diag: {}, alpha: 0.025, sided: 'one', note: '', title: '', test: defaultTest() };
let CT = null;        // last closed-test result: {sig, adj, subsets, rejected, type, ms}
let ctRunning = null; // {done, total} while a closed test is being computed
let nextId = 1;
let mode = 'design';
let T = null;
let sel = null;
let numMode = 'frac';
let snap = false;
let hints = true;
let manual = false;
let animating = false;
let activeTab = 'graph';
let view = { cx: 0, cy: 0, k: 1 };
let autoFit = true; /* true until the user pans or zooms; then a resize keeps their view */
const narrowScreen = () => window.matchMedia('(max-width: 640px)').matches;
/* the narrow layout: the side panel below the drawing (the 900px rule in the CSS) */
const narrowLayout = () => window.matchMedia('(max-width: 900px)').matches;
/* a touch screen as the main input (an iPad with a trackpad counts too) */
const touchScreen = () => window.matchMedia('(pointer: coarse)').matches;
/* Scroll bars that take space (1.4.8). On a Mac with a mouse plugged in, with "Show scroll bars" set to Always, and usually
   on Windows, a tab's scroll bar took about 15 px from the side panel. After release check 20 (Fig. 2, Step to the end) the
   Test tab's table then ran 8 px past the visible edge, the Status column was clipped and the tab scrolled sideways.
   The side panel now grows by the scroll bar's width (--sbw, read by .work in head.html), so the inside of every tab keeps
   the room it has with overlay scroll bars. A hidden probe with scroll bars measures the width, and its ResizeObserver
   measures again when the style changes (a mouse plugged in, a page zoom). With overlay scroll bars (a trackpad, a phone,
   a tablet) the width is 0 and nothing changes. */
const sbProbe = $('sbProbe');
function scrollbarRoom() { document.documentElement.style.setProperty('--sbw', Math.max(0, sbProbe.offsetWidth - sbProbe.clientWidth) + 'px'); }
scrollbarRoom();
new ResizeObserver(scrollbarRoom).observe(sbProbe);
/* On a touch screen the help speaks of taps (1.4.4), in the Apple Style Guide's terms: tap, double-tap, touch and hold.
   With a mouse the text is unchanged. */
function touchWords(t) {
  if (!touchScreen()) return t;
  return t.replace(/Right-click \(or long-press\)/g, 'Touch and hold').replace(/right-click/g, 'touch and hold')
    .replace(/Double-click/g, 'Double-tap').replace(/double-click/g, 'double-tap')
    .replace(/\bClick\b/g, 'Tap').replace(/\bclicking\b/g, 'tapping').replace(/\bclick\b/g, 'tap');
}
let drag = null;
let linking = null;
let inline = null;
let lastDown = { time: 0, x: 0, y: 0, kind: '', id: '' };
/* Two fingers on the drawing (1.4.11): every finger on it by pointer id and the pointers left out, the touches left out of a
   gesture, the pinch, the finger left down after it, and the number of fingers on the screen */
const fingers = new Map(), fingersIgnored = new Set(), touchIgnored = new Set();
let pinch = null, lastFinger = null, touchCount = 0;
/* One finger scrolls the page (1.4.11, part 2): whether this touch belongs to the page's script, and a redraw held back */
let fingersOwned = false, holdRender = false, heldRender = false;
let lastLayout = [];
let V = [];
let statusFixes = [];
let exportView = null;
let exportPayload = null;
let sapHTML = '';
let bendSliding = false;
let starterM = 3;
/* The "for any m" weights box (improved fallback I, weighted Holm): on the start panel (starterW) or in the Graph panel (tplW).
   starterWKey and tplW.key name the TEMPLATE_GEN generator the box builds. */
let starterWOpen = false, starterWFor = 0, starterWKey = 'improvedFallbackI';
let tplW = null;
const WEIGHT_GEN = {
  improvedFallbackI: { title: 'Improved fallback I', blurb: 'The number of weights sets the number of hypotheses. The last hypothesis returns its level to the others in proportion to these weights.' },
  weightedHolm: { title: 'Weighted Holm', blurb: 'The number of weights sets the number of hypotheses. The weights must add up to 1. Each hypothesis passes its level to the others in proportion to their weights (g<sub>ij</sub> = w<sub>j</sub>/(1 − w<sub>i</sub>)).' },
  /* kind 'kofm': the box takes "k of m" (or "k, m") and builds the entangled graph of Maurer and Bretz (2013), section 5.3.2 */
  kOfM: { title: 'At least k of m primaries', kind: 'kofm', prompt: 'Type how many of the primary hypotheses must be rejected and how many there are, such as <code>3 of 4</code> or <code>2, 3</code> (2 to 6 primaries).', blurb: 'The secondary hypothesis is tested only once at least k of the m primaries are rejected. There is one component graph per set of k primaries, with Holm within each set (Maurer and Bretz, 2013, section 5.3.2 and Fig. 6; Guilbaud, 2018, Fig. 5(b)).', text: '3 of 4' }
};
function parseKOfM(txt) {
  const m = /^\s*(\d+)\s*(?:of|,|\/|\s)\s*(\d+)\s*$/i.exec(String(txt || ''));
  if (!m) throw new Error('Type two numbers, such as 3 of 4.');
  return { k: +m[1], m: +m[2] };
}
let mxView = 'current';
let arrGap = 'normal';
const GAPS = { compact: 170, normal: 230, wide: 300 };
const PALETTE = [['Blue', '#cfe3f5'], ['Green', '#d3ecd4'], ['Yellow', '#fbe7a1'], ['Orange', '#f9d3b0'], ['Red', '#f6c6c2'], ['Purple', '#ded2f2'], ['Teal', '#c6e8e3'], ['Grey', '#dfe2e6'], ['Navy', '#1c5a88'], ['Forest', '#2d6a39'], ['Burgundy', '#8e2c3a'], ['Charcoal', '#3b444c']];
const SHAPES = [['circle', 'Circle'], ['tworows', 'Two rows'], ['line', 'Line'], ['grid', 'Grid'], ['layers', 'Order of testing'], ['column', 'Column']];
let dlCap; // undefined until resolved; null when this view cannot save files
const openDetails = new Set(['det-steps', 'det-order', 'det-wit']);
let wit = null;      // {target, set, level, step, sig, test}: a 'what would it take' set shown on the canvas
let witForce = false; // user asked to enumerate a large graph anyway
let plain = false;    // the clinician view: everyday words (plainWords), and the statistician's tabs, templates and sections hidden (body.clinician)
let presenting = false;
let allView = false;  // entangled graphs: show every component overlaid (read-only) instead of the active one
let sideBySide = false; // entangled graphs: the SVG, TikZ and beamer exports draw the component graphs side by side (Fig. 2 style)
let stepsSideBySide = false; // 1.4.19, an ordinary graph with the Bonferroni step-through (from 1.4.20 also What if under a closed test): the SVG and TikZ exports draw all the steps side by side
let titleOnPics = true; // the graph's title (1.4.18) above the PNG, SVG and TikZ pictures; the Export tab's tick turns it off
let greenRejected = false; // the statistician view (1.4.21): the Export tab's tick draws rejected hypotheses as successes, green with a tick
let fileNameTyped = null; // the Export tab's File name box (1.4.18): what the user typed, or null to follow the title
const hist = { past: [], future: [] };
const SIM = { power: {}, rho: '0.5', useMatrix: false, corr: {}, n: 10000, success: { ids: [], rule: 'any' }, running: null, result: null, runs: [], error: '' };
/* Sample size (1.6.0, stage 4 part B): the Power tab's section. Effects and shares by hypothesis id, as typed; the
   allocation ratio (treatment to control) and the target power (%). Session state only: not saved with the graph, like
   the Power tab's own inputs (decision K of plans/stage4-plan-2026-12-10.md). run: the search under way; result: the last one. */
const SS = { d: {}, share: {}, ratio: '1', target: '80', run: null, result: null, error: '', used: '' };
/* Optimise tab (multigrain stage): the gain function and its expected gain for the current graph. Session state only;
   the gain function is not saved with the graph (Spiers et al. 2026, p. 19: it may be commercially sensitive). */
const OPT = { source: 'quick', quick: 'any', values: { reg: [], rule: 'all', scores: {}, anchor: '150' }, text: '', running: null, result: null, error: '',
  /* Fixed and free parts: locked weights (node ids) and transitions (gKey) keep their current value;
     everything else is free. existingOnly fixes every missing transition at 0. showLocks shows the locks in the Matrix view. */
  lockW: new Set(), lockG: new Set(), existingOnly: false, showLocks: false,
  /* freeRows: node ids whose row stays free even with existingOnly (the fix for a row multigrain would refuse) */
  freeRows: new Set(),
  /* Script options */
  script: { nsim: 100000, global: true, threads: 1, start: true, file: 'optimised-graph.json' },
  /* The optimisation block of the file last opened (readOptimisationBlock), with the graph signature it belongs to */
  imported: null };
/* Help on what correlation to enter, shown in the Power and Optimise tabs and in the parametric help of the Test tab.
   From 1.4.19 it sits in a closed section, "What to enter" (corrHelpSection), since the paragraph is long. */
/* Result-text note for correlations entered as 1 and capped at 0.999999 so the matrix is positive definite (runSim and the Compare tab) */
function corrCapText(capped) { return capped ? ` (${capped} pair${capped > 1 ? 's' : ''} entered as 1 ${capped > 1 ? 'were' : 'was'} set to 0.999999 so that the matrix is positive definite)` : ''; }
const CORR_WHAT_TO_ENTER = 'For two doses compared with one control, the correlation of the two z statistics is &radic;(n&#8321;n&#8322; / ((n&#8321; + n&#8320;)(n&#8322; + n&#8320;))), so 0.5 with equal group sizes (Bretz et al., 2011, p. 904; Li, Deng and Ting, 2023, section 3.4). This assumes a common variance. For unequal variances, see Pigorsch, Hothorn and Konietschke (2025, eq. 4). For the same test in the full population and in a subgroup, it is about the square root of the subgroup\'s share &gamma; of the sample (Zhao, Dmitrienko and Tamura, 2010, eq. 4). This assumes the outcome varies equally in the subgroup and in the rest of the population. With standard deviations &sigma;<sub>S</sub> in the subgroup and &sigma;<sub>C</sub> in the rest, it is &sigma;<sub>S</sub>&radic;&gamma; / &radic;(&gamma;&sigma;<sub>S</sub>&sup2; + (1 &minus; &gamma;)&sigma;<sub>C</sub>&sup2;); the subgroup and the rest are uncorrelated (Thomas, Bornkamp, Posch and K&ouml;nig, 2020, p. 58). For the same test in two populations that partly overlap, with shares &pi;&#8321; of the sample only in the first, &pi;&#8322; only in the second and &pi;&#8321;&#8322; in both, it is &pi;&#8321;&#8322; / &radic;((&pi;&#8321; + &pi;&#8321;&#8322;)(&pi;&#8322; + &pi;&#8321;&#8322;)). This also assumes a common variance and the same ratio of treated to control patients in every part (Luschei and Brannath, 2026a, eq. 4, p. 3; 2026b, p. 3). These correlations assume each test is valid on its own. If subgroup effects can differ in sign, a pooled full-population test can exceed &alpha; before any adjustment (Luschei and Brannath, 2026a). For two endpoints measured on the same patients, it is the correlation between the endpoints. For binary endpoints, use the tetrachoric correlation, not the correlation of the 0/1 outcomes (Westfall et al., 2008, p. 620).';
const corrHelpSection = id => det(id, 'What to enter', `<p class="small muted">${CORR_WHAT_TO_ENTER}</p>`);

const fmt = q => Q.fmt(q, numMode);
const editVal = q => (numMode === 'dec' ? Q.dec(q) : (Q.isExactShort(q) ? Q.exact(q) : Q.dec(q)));
const nodeById = id => G.nodes.find(n => n.id === id);
const edgeOf = (a, b) => G.edges.find(e => e.from === a && e.to === b);
/* Transitions to draw for a test state: the active component's for an entangled graph (its combined weights are in st.w) */
const activeG = st => (st.ent ? st.ent.comps[G.ent.active].g : st.g);
const compName = k => `Graph ${k + 1}`;
const inAllView = () => allView && isEntangled(G);
const COMP_STYLE = ['solid', 'dashed', 'dotted', 'dash-dot'];
const compStyleName = k => COMP_STYLE[k % COMP_STYLE.length] + (k >= COMP_STYLE.length ? ' (again)' : '');
const compKeySVG = k => `<svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" stroke="currentColor" stroke-width="1.8" ${k % 4 === 1 ? 'stroke-dasharray="9 5"' : k % 4 === 2 ? 'stroke-dasharray="2.5 4" stroke-linecap="round"' : k % 4 === 3 ? 'stroke-dasharray="10 4 2.5 4"' : ''}/></svg>`;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
};
const isTop = (() => { try { return window.top === window; } catch (e) { return false; } })();
function det(id, summary, body, note) {
  return `<details class="more" id="${id}"${openDetails.has(id) ? ' open' : ''}><summary>${summary}${note ? ` <span class="sum-note">${note}</span>` : ''}</summary><div class="det-body">${body}</div></details>`;
}
document.addEventListener('toggle', e => {
  const d = e.target;
  if (d && d.matches && d.matches('details.more') && d.id) { if (d.open) openDetails.add(d.id); else openDetails.delete(d.id); }
  if (d && d.open && (d.id === 'det-order' || d.id === 'det-adj')) fitTestTable();
}, true);

/* ---------- history ---------- */
function snapshot() { return JSON.stringify(serializeGraph(G)); }
function checkpoint() {
  hist.past.push(snapshot());
  if (hist.past.length > 200) hist.past.shift();
  hist.future = [];
}
function restore(str) {
  const r = deserializeGraph(JSON.parse(str), true);
  G = r.G; nextId = Math.max(nextId, r.maxId + 1);
  if (sel && !(sel.type === 'node' ? nodeById(sel.id) : G.edges.some(e => gKey(e.from, e.to) === sel.key))) sel = null;
}
function undo() {
  if (mode === 'test') { stepBack(); return; }
  if (!hist.past.length || animating) return;
  closeInline(false); linking = null;
  hist.future.push(snapshot()); restore(hist.past.pop()); afterChange();
}
function redo() {
  if (mode === 'test') { redoStep(); return; }
  if (!hist.future.length || animating) return;
  closeInline(false); linking = null;
  hist.past.push(snapshot()); restore(hist.future.pop()); afterChange();
}

/* ---------- change plumbing ---------- */
function afterChange() {
  evaluateGraph(G);
  if (mode === 'test') resetTest();
  renderAll();
  scheduleHash();
}
/* A box's change event comes when the mouse button is pressed on something else. A redraw at that moment replaced the
   button under the mouse, so its release made no click: the first click on Run test, Step or any other button after a
   typed value was lost (1.4.33 to 1.4.35). The value is still stored at once; only the redraw waits until the button
   is released, for 2 seconds at most (1.4.36). A finger tap moves the focus only after the finger is lifted. */
let pointerHeld = false;
document.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { pointerHeld = false; }, true));
function whenReleased(fn) { let tries = 0; const go = () => { if (pointerHeld && tries++ < 100) { setTimeout(go, 20); return; } fn(); }; setTimeout(go, 0); }
function deferChange() { pendingChanges++; whenReleased(() => { if (pendingChanges > 0) { pendingChanges--; afterChange(); } }); }
/* A box's change event comes on blur, so a value typed just before a click on Run test, Step or a hypothesis is applied
   in the same moment, but deferChange() would only restart the test after the click had started it (1.4.34). Up to
   1.4.33 that stopped Run test part-way. So the change is applied first. */
let pendingChanges = 0;
function flushChange() { if (pendingChanges > 0) { pendingChanges = 0; afterChange(); } }
let hashTimer = null;
function scheduleHash() {
  if (!isTop) return;
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    try { history.replaceState(null, '', G.nodes.length ? '#' + encodeShare(G) : location.pathname + location.search); } catch (e) { /* ignore */ }
  }, 500);
}
/* A test is running (Run test, a step's moving dots, or a closed test being worked out). Up to 1.4.32 a new graph loaded
   then left the page in Test mode with the old test, which threw on the next step (1.4.33). Undo waits in the same way. */
function testBusy() { return animating || !!(T && T.running) || !!ctRunning; }
const WAIT_TEST = 'Wait until the test has finished, then try again.';
/* A p-value, a label or a test setting changed while a test is running waits too (1.4.34): the box gets back what it
   had (old), and the drawing says to wait. Up to 1.4.33 the change restarted the test, but the step that was moving
   finished on the new test with the old values. Returns true when the change has to wait. */
function testWaits(el, old) {
  if (!testBusy()) return false;
  if (el) { if (el.type === 'checkbox') el.checked = !!old; else el.value = old; }
  flashMessage(WAIT_TEST);
  return true;
}
/* opts.same (1.4.18): the graph is the current one rebuilt (join, keep only ticked, the entangled conversions), so a
   file name typed in the Export tab is kept; any other graph starts again from its title.
   Returns false, and loads nothing, while a test is running (1.4.33). */
function loadGraph(o, opts = {}) {
  if (testBusy()) { flashMessage(WAIT_TEST); return false; }
  const r = deserializeGraph(o, false, nextId);
  if (opts.checkpoint !== false) checkpoint();
  tplW = null; starterWOpen = false; if (!opts.same) fileNameTyped = null;
  if (mode === 'test') setMode('design', true);
  /* a loaded graph's variables are never warned about (review of 1.8.0); a graph rebuilt from the current one (opts.same,
     as Join) keeps the warnings for the words typed in it */
  const before = new Set(Object.keys(G.vars || {}));
  G = r.G; nextId = r.maxId + 1; sel = null; linking = null;
  evaluateGraph(G);
  for (const v of Object.keys(G.vars || {})) if (!opts.same || !before.has(v)) typedVars.delete(v);
  if (o.alpha == null) G.alpha = 0.025;
  afterChange();
  fitView();
  return true;
}

/* ---------- model edits ---------- */
function setEdgeWeight(a, b, q, expr) {
  const ex = edgeOf(a, b);
  if (Q.isZero(q) && !expr) { G.edges = G.edges.filter(e => e !== ex); return; }
  if (ex) { ex.g = q; ex.expr = expr || undefined; } else G.edges.push({ from: a, to: b, g: q, bend: null, expr: expr || undefined });
}
/* Reads a weight typed by the user: number or expression. Returns null when it cannot be read, and from 1.8.0 when the box
   is empty: up to 1.7.1 an empty box was read as 0, so clearing a weight set it to 0, and clearing an arrow's weight deleted
   the arrow, with no message. */
function readWeight(txt) {
  if ((txt || '').trim() === '') return null;
  const r = weightFromText(G, txt);
  /* a word this read made a new variable of, and not a Greek name: it is warned about while it is in use */
  if (r) for (const v of r.added || []) if (!isGreekName(v)) typedVars.add(v);
  return r;
}

/* ---------- messages for weight boxes (1.8.0) ----------
   A box that is empty, or holds what the page cannot read, keeps its red border and gets a red line under it saying why;
   the stored value is unchanged. A word that is not a Greek letter or a Greek letter's name (such as "ghh") is still read
   as a variable, as before, but gets an amber line under the box, and a warning under the drawing while it is in use
   (Niamh's choices, 18 December: "accept, but warn"; an empty box refused). Each line is linked to its box for screen
   readers. On the drawing the editor keeps the red line under it (inlineNote), and a word is told in the hint.
   From the review of 1.8.0 (Niamh's answers, 19 December): only a word typed in a box in this session is warned about
   (typedVars), as the plan said; a variable from a template, a file or a link never is. Up to the review, B2's g1 and g2
   and Fig. 5's γ1 and γ2 were warned about, and B2 lost its "Valid graph" line. A Greek letter or name followed by a
   number, such as γ1, eps2 or gamma_1, counts as Greek. */
const typedVars = new Set();
function isGreekName(v) { const b = String(v).replace(/_?\d+$/, ''); return ownKey(GREEK, b) || /^[\u0370-\u03ff]$/.test(b); }
function oddVars(expr) { return expr ? exprVars(expr).filter(v => typedVars.has(v)) : []; }
function oddVarText(v) { return `“${v}” is not a number, so it is read as a variable, now ${fmt(G.vars[v] || defaultVarValue(v))}. Change its value under Variables in the Graph tab, or type a number in its place.`; }
/* kind: 'node' (a hypothesis's weight, or c), 'edge' (an arrow's weight) or 'var' (a variable's value, a number only) */
function refusedWeightText(txt, kind) {
  if ((txt || '').trim() === '') {
    if (kind === 'var') return 'A value is required, such as 1/2.';
    return `A ${plain ? (kind === 'edge' ? 'fraction' : 'share') : 'value'} is required. Type 0 for none.`;
  }
  return kind === 'var' ? 'Could not read this. Type a number, such as 0.25 or 1/3.' : 'Could not read this. Type a decimal or a fraction, such as 0.25 or 1/3.';
}
let boxNoteSeq = 0, pendingBoxNote = null;
function clearBoxNote(input) {
  if (!input) return;
  input.classList.remove('bad');
  input.removeAttribute('aria-invalid');
  const d = input._boxNote;
  if (d) {
    d.remove(); input._boxNote = null;
    const rest = (input.getAttribute('aria-describedby') || '').split(' ').filter(x => x && x !== d.id).join(' ');
    if (rest) input.setAttribute('aria-describedby', rest); else input.removeAttribute('aria-describedby');
  }
}
function boxNote(input, text, level) {
  clearBoxNote(input);
  if (!input || !text || !input.isConnected) return;
  const d = document.createElement('div');
  d.className = 'box-note ' + (level === 'warn' ? 'warn' : 'err');
  d.id = 'boxnote-' + (++boxNoteSeq);
  d.setAttribute('role', level === 'warn' ? 'status' : 'alert');
  d.textContent = text;
  /* under the box's table (a Matrix tab table scrolls on its own), or under its label */
  const anchor = input.closest('.mx-scroll') || input.closest('table') || input.closest('label') || input;
  anchor.insertAdjacentElement('afterend', d);
  input.setAttribute('aria-describedby', ((input.getAttribute('aria-describedby') || '') + ' ' + d.id).trim());
  if (level !== 'warn') { input.classList.add('bad'); input.setAttribute('aria-invalid', 'true'); }
  input._boxNote = d;
}
function refuseBox(input, kind) { boxNote(input, refusedWeightText(input.value, kind), 'err'); }
/* A change that is stored is drawn again, which rebuilds the panel, so the amber line is put under the same box (by its id)
   once renderAll() has finished, if the same thing is still selected */
function selKeyNow() { return sel ? sel.type + ':' + (sel.id || sel.key || '') : ''; }
function noteOddVars(input, expr) {
  const odd = oddVars(expr);
  pendingBoxNote = odd.length && input && input.id ? { id: input.id, vars: odd, sel: selKeyNow() } : null;
}
function applyPendingBoxNote() {
  const p = pendingBoxNote; pendingBoxNote = null;
  if (!p || p.sel !== selKeyNow()) return;
  const el = document.getElementById(p.id);
  if (el) boxNote(el, p.vars.map(oddVarText).join(' '), 'warn');
}
function weightText(q, expr) { return expr ? exprDisplay(expr) : editVal(q); }
function rowSum(id) { let r = Q.ZERO; for (const e of G.edges) if (e.from === id) r = Q.add(r, e.g); return r; }
function weightSum() { let t = Q.ZERO; for (const n of G.nodes) t = Q.add(t, n.w); return t; }
function addNodeAt(x, y) {
  if (mode !== 'design') return null;
  if (snap) { x = Math.round(x / 20) * 20; y = Math.round(y / 20) * 20; }
  checkpoint();
  const used = new Set(G.nodes.map(n => n.label));
  let k = G.nodes.length + 1; while (used.has('H' + k)) k++;
  const rem = Q.sub(Q.ONE, weightSum());
  const n = { id: 'n' + (nextId++), label: 'H' + k, w: Q.cmp(rem, Q.ZERO) > 0 ? rem : Q.ZERO, x, y, p: '' };
  G.nodes.push(n);
  sel = { type: 'node', id: n.id };
  if (activeTab !== 'matrix') setTab('graph');
  afterChange();
  return n;
}
function freeSpot() {
  const c = { x: view.cx, y: view.cy };
  for (let r = 0; r < 1500; r += 60) {
    for (let a = 0; a < 360; a += (r ? 30 : 360)) {
      const x = c.x + r * Math.cos(a * Math.PI / 180), y = c.y + r * Math.sin(a * Math.PI / 180);
      if (G.nodes.every(n => Math.hypot(n.x - x, n.y - y) > 140)) return { x, y };
    }
  }
  return c;
}
function deleteSelection() {
  if (!sel || mode !== 'design') return;
  checkpoint();
  if (sel.type === 'node') {
    const id = sel.id;
    G.nodes = G.nodes.filter(n => n.id !== id);
    G.edges = G.edges.filter(e => e.from !== id && e.to !== id);
    delete G.diag[id];
  } else {
    G.edges = G.edges.filter(e => gKey(e.from, e.to) !== sel.key);
  }
  sel = null;
  afterChange();
}
function createLink(a, b) {
  const key = gKey(a, b);
  if (edgeOf(a, b)) { setSel({ type: 'edge', key }); openInline({ kind: 'edge', key }); return; }
  checkpoint();
  const rem = Q.sub(Q.ONE, rowSum(a));
  G.edges.push({ from: a, to: b, g: Q.cmp(rem, Q.ZERO) > 0 ? rem : Q.parse('1/2'), bend: null });
  sel = { type: 'edge', key };
  afterChange();
  openInline({ kind: 'edge', key, isNew: true });
}
function setColors(ids, c) {
  checkpoint();
  for (const id of ids) { const n = nodeById(id); if (n) n.color = c; }
  renderAll(); scheduleHash();
}
function shapeIcon(shape) {
  const fake = { nodes: Array.from({ length: 5 }, (_, i) => ({ id: 'i' + i, w: i < 2 ? Q.ONE : Q.ZERO })), edges: [[0, 2], [1, 3], [2, 4], [3, 4]].map(([a, b]) => ({ from: 'i' + a, to: 'i' + b, g: Q.ONE })) };
  const pts = arrangePositions(fake, shape, 100, 0, 0, false);
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const w = Math.max(1, Math.max(...xs) - Math.min(...xs)), h = Math.max(1, Math.max(...ys) - Math.min(...ys));
  const sc = Math.min(52 / w, 22 / h, 0.5);
  return `<svg viewBox="0 0 64 34" aria-hidden="true">${pts.map(p => `<circle cx="${(32 + (p.x - (Math.max(...xs) + Math.min(...xs)) / 2) * sc).toFixed(1)}" cy="${(17 + (p.y - (Math.max(...ys) + Math.min(...ys)) / 2) * sc).toFixed(1)}" r="4.2"/>`).join('')}</svg>`;
}
function arrangeAs(shape) {
  if (!G.nodes.length || animating) return;
  const cx = G.nodes.reduce((a, n) => a + n.x, 0) / G.nodes.length, cy = G.nodes.reduce((a, n) => a + n.y, 0) / G.nodes.length;
  const target = arrangePositions(G, shape, GAPS[arrGap], cx, cy);
  checkpoint();
  if ($('arrangeStraight').checked) G.edges.forEach(e => { e.bend = null; });
  /* positions are kept by hypothesis id, and the animation stops once the graph is replaced (1.4.33). Up to 1.4.32 they
     went by place in the list, so a hypothesis added during the animation threw, and a new graph took the old positions. */
  const g0 = G, from = new Map(), to = new Map();
  G.nodes.forEach((n, i) => { from.set(n.id, { x: n.x, y: n.y }); to.set(n.id, target[i]); });
  const place = ez => G.nodes.forEach(n => { const a = from.get(n.id), b = to.get(n.id); if (a && b) { n.x = a.x + (b.x - a.x) * ez; n.y = a.y + (b.y - a.y) * ez; } });
  const finish = () => { if (G !== g0) return; place(1); renderAll(); fitView(); scheduleHash(); };
  $('arrangeMenu').open = false;
  if (reduced()) { finish(); return; }
  const t0 = performance.now(), dur = 380;
  const frame = now => {
    if (G !== g0) return;
    const f = Math.min(1, (now - t0) / dur), ez = 1 - Math.pow(1 - f, 3);
    place(ez);
    renderCanvas();
    if (f < 1) requestAnimationFrame(frame); else finish();
  };
  requestAnimationFrame(frame);
}
/* Spread out (1.8.1; Niamh's choice on the 1.8.1 plan, option (a)). With Keep circles round the drawing keeps its places, so
   group bands can touch or overlap (8 of 10 grouped templates with long labels and descriptions; Arrange separates them
   only with Line and Column). When two bands are closer than BAND_APART on the drawing, a line under the tick says so.
   Its button moves every hypothesis away from the graph's centre by the smallest factor, 1.05, 1.1 and so on up to
   SPREAD_MAX, that leaves every two bands at least BAND_APART apart, the arrows' bends with them, as one Undo step.
   Nothing moves unless it is pressed. In an entangled graph every component's bends are scaled. Places are whole pixels and bends kept to 0.1 px, as a saved file keeps them. Where no factor separates the bands (a group lying
   between the hypotheses of another), the line says to drag them apart instead. */
const SPREAD_STEP = 0.05, SPREAD_MAX = 3;
const spreadAt = (v, c, k) => Math.round(c + (v - c) * k);
function spreadCentre() { return { x: G.nodes.reduce((a, n) => a + n.x, 0) / G.nodes.length, y: G.nodes.reduce((a, n) => a + n.y, 0) / G.nodes.length }; }
function bandsClash() { return !!(G.round && G.shape !== 'box' && mode === 'design' && !inAllView() && G.nodes.some(n => n.group) && bandsTouching(buildVM())); }
function spreadFactor() {
  const vm = buildVM(), c = spreadCentre();
  for (let i = 1; 1 + i * SPREAD_STEP <= SPREAD_MAX + 1e-9; i++) {
    const k = 1 + i * SPREAD_STEP;
    if (!bandsTouching({ nodes: vm.nodes.map(n => Object.assign({}, n, { x: spreadAt(n.x, c.x, k), y: spreadAt(n.y, c.y, k) })) })) return k;
  }
  return null;
}
function bandsNote(plain) {
  if (!bandsClash()) return '';
  return `<p class="box-note warn" id="bandsNote">Two group bands overlap. ${spreadFactor() ? '<button class="btn small" data-action="spread-bands">Spread out</button>' : `Drag the ${plain ? 'questions' : 'hypotheses'} apart to separate them.`}</p>`;
}
function spreadBands() {
  if (mode !== 'design' || animating || testBusy() || !bandsClash()) return;
  const k = spreadFactor();
  if (!k) return;
  const c = spreadCentre(), focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.action === 'spread-bands';
  checkpoint();
  G.nodes.forEach(n => { n.x = spreadAt(n.x, c.x, k); n.y = spreadAt(n.y, c.y, k); });
  const bend = e => { if (typeof e.bend === 'number') e.bend = Math.round(e.bend * k * 10) / 10; };
  G.edges.forEach(bend);
  /* an entangled graph (review of 1.8.1): the other components' arrows too; G.edges is the shown component's live copy */
  if (isEntangled(G)) G.ent.comps.forEach((cs, i) => { if (i !== G.ent.active) cs.edges.forEach(bend); });
  renderAll(); fitView(); scheduleHash();
  /* the button goes with the line, so a keyboard user is put back on the tick above it */
  if (focused && $('roundToggle')) $('roundToggle').focus();
}
function doFix(f) {
  if (!f || mode !== 'design') return;
  checkpoint();
  applyFix(G, f);
  afterChange();
}

/* ---------- view (pan / zoom) ---------- */
function canvasSize() { const r = svg.getBoundingClientRect(); return { W: r.width || 600, H: r.height || 400 }; }
function applyView() {
  const { W, H } = canvasSize();
  const w = W / view.k, h = H / view.k, x = view.cx - w / 2, y = view.cy - h / 2;
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  gridRect.setAttribute('x', x); gridRect.setAttribute('y', y);
  gridRect.setAttribute('width', w); gridRect.setAttribute('height', h);
  world.querySelectorAll('.handle-hit').forEach(c => c.setAttribute('r', handleHitR()));
  positionInline();
}
/* Where the hint box goes (1.4.12). On a drawing narrower than 660 px it goes under the toolbar, across the drawing, as on
   a phone since 1.1.5: beside the toolbar with the Download button it would be under 244 px wide and cover the top left
   of the graph (an iPad held sideways, a window about 900 to 1,080 px wide). Gives true when it is under the toolbar. */
const HINT_BELOW_W = 660;
function placeHint() {
  const below = narrowScreen() || svg.getBoundingClientRect().width < HINT_BELOW_W;
  svg.closest('.canvas-wrap').classList.toggle('hint-below', below);
  return below;
}
/* radius of the touch target round the blue dot (1.4.7): 12 px on the screen, and never smaller than the dot with its outline */
function handleHitR() { return Math.max(8, 12 / view.k).toFixed(1); }
function fitView() {
  if (!G.nodes.length) { view = { cx: 0, cy: 0, k: 1 }; applyView(); return; }
  const { W, H } = canvasSize();
  /* each hypothesis with its description (1.4.21) */
  const looks = G.nodes.map(n => nodeLook(n, G));
  const xs = G.nodes.map((n, i) => [n.x - Math.max(looks[i].rx, looks[i].descW / 2), n.x + Math.max(looks[i].rx, looks[i].descW / 2)]).flat();
  const ys = G.nodes.map((n, i) => [n.y - looks[i].ry, n.y + looks[i].ry + looks[i].descH]).flat();
  let minX = Math.min(...xs) - 80, maxX = Math.max(...xs) + 80, minY = Math.min(...ys) - 95;
  const maxY = Math.max(...ys) + 90;
  const tb = canvasTitle(buildVM());
  /* the title above the graph (1.4.18): fit it in too. The space for the hint box and buttons is kept below (top), so
     the margin above the title is small */
  if (tb) { minY = tb.top - 12; minX = Math.min(minX, tb.cx - tb.w / 2 - 24); maxX = Math.max(maxX, tb.cx + tb.w / 2 + 24); }
  /* On a phone, and on a drawing narrower than 660 px (1.4.12), the hint box spans the top of the canvas under the
     toolbar: fit the graph into the space below it */
  let top = 0;
  const chip = $('hintChip');
  if (placeHint() && chip && !chip.hidden && !presenting) top = Math.max(0, Math.min(H * 0.5, chip.getBoundingClientRect().bottom - svg.getBoundingClientRect().top + 6));
  /* Presentation mode in the narrow layout (1.4.4): fit the graph into the space above the bar, so the bar covers no hypothesis */
  let bottom = 0;
  const bar = $('presentBar');
  if (presenting && narrowLayout() && bar && !bar.hidden) bottom = Math.max(0, Math.min(H * 0.6, svg.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 6));
  /* With a title (1.4.18): fit the graph below the hint box and the buttons on the drawing, so neither covers the title */
  if (tb) {
    const st = svg.getBoundingClientRect().top;
    for (const el of [chip, $('zoomFit')]) { if (el && !el.hidden && el.offsetParent) top = Math.max(top, Math.min(H * 0.5, el.getBoundingClientRect().bottom - st + 6)); }
  }
  view.k = Math.max(0.3, Math.min(W / (maxX - minX), (H - top - bottom) / (maxY - minY), 1.35));
  view.cx = (minX + maxX) / 2; view.cy = (minY + maxY) / 2 - top / (2 * view.k) + bottom / (2 * view.k);
  autoFit = true;
  applyView();
}
function zoomBy(f) { view.k = Math.max(0.25, Math.min(3, view.k * f)); autoFit = false; applyView(); }
function toWorld(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return { x: pt.x, y: pt.y };
}
function toClient(x, y) { return new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); }

/* ---------- view model ---------- */
function buildVM() {
  if (inAllView()) return buildAllVM();
  const nodes = G.nodes.map(n => {
    const v = { id: n.id, label: n.label, x: n.x, y: n.y, ...nodeLook(n, G), p: n.p, w: n.w, color: n.color || '', group: n.group || '', wexpr: mode === 'test' ? '' : (n.wexpr || ''), rejected: false, capH: mode === 'test' ? (manual ? 24 : 40) : (witActive() ? 24 : 0) };
    if (mode === 'test' && T) {
      const r = T.rejected.get(n.id);
      if (r) { v.w = r.w; v.rejected = true; v.step = r.step; }
      else {
        v.w = T.st.w.get(n.id) || Q.ZERO;
        if (T.pending === n.id) { v.rejected = true; v.pending = true; }
      }
      if (v.rejected && showGreen()) v.claimed = true;
    }
    return v;
  });
  let edges;
  if (mode === 'test' && T) {
    edges = [];
    for (const [k, g] of activeG(T.st)) {
      if (Q.isZero(g)) continue;
      const [a, b] = k.split('>');
      const orig = edgeOf(a, b);
      edges.push({ from: a, to: b, g, bend: orig ? orig.bend : null, text: fmt(g) });
    }
  } else edges = G.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, expr: e.expr, text: e.expr ? exprDisplay(e.expr) : fmt(e.g) }));
  return { nodes, edges };
}

/* All view of an entangled graph (Maurer and Bretz, 2013, Fig. 3; Xi and Bretz, 2019, Fig. 5): every component's
   transitions overlaid with one line style each, and the vector of component weights at each hypothesis */
function buildAllVM() {
  const inTest = mode === 'test' && T, st = inTest ? T.st : stateFromGraph(G);
  const comps = st.ent.comps, n = comps.length;
  const nodes = G.nodes.map(nd => {
    const v = { id: nd.id, label: nd.label, x: nd.x, y: nd.y, ...nodeLook(nd, G), p: nd.p, w: st.w.get(nd.id) || Q.ZERO, color: nd.color || '', group: nd.group || '', wexpr: '', rejected: false, capH: inTest ? (manual ? 24 : 40) : (witActive() ? 24 : 0) };
    const r = inTest ? T.rejected.get(nd.id) : null;
    if (r) { v.w = r.w; v.rejected = true; v.step = r.step; if (r.wvec) v.wvec = r.wvec; }
    else {
      v.wvec = comps.map(cs => cs.w.get(nd.id) || Q.ZERO);
      if (inTest && T.pending === nd.id) { v.rejected = true; v.pending = true; }
    }
    if (v.rejected && showGreen()) v.claimed = true;
    return v;
  });
  const edges = [];
  comps.forEach((cs, k) => {
    const stored = inTest ? null : entViewGraph(G, k).edges;
    if (stored) stored.forEach(e => edges.push({ from: e.from, to: e.to, g: e.g, bend: e.bend, expr: e.expr, text: e.expr ? exprDisplay(e.expr) : fmt(e.g), comp: k }));
    else {
      const bends = new Map(entViewGraph(G, k).edges.map(e => [gKey(e.from, e.to), e.bend]));
      for (const [key, g] of cs.g) { if (Q.isZero(g)) continue; const [a, b] = key.split('>'); edges.push({ from: a, to: b, g, bend: bends.has(key) ? bends.get(key) : null, text: fmt(g), comp: k }); }
    }
  });
  return { nodes, edges, all: true, n, c: st.ent.c };
}
/* All view of an entangled graph object outside Test mode (the Compare tab's pictures) */
function designAllVM(Gx) {
  const views = Gx.ent.comps.map((_, k) => entViewGraph(Gx, k)), st = stateFromGraph(Gx);
  const nodes = Gx.nodes.map(nd => ({ id: nd.id, label: nd.label, x: nd.x, y: nd.y, ...nodeLook(nd, Gx), p: nd.p, w: st.w.get(nd.id) || Q.ZERO, color: nd.color || '', group: nd.group || '', wexpr: '', rejected: false, wvec: views.map(v => v.nodes.find(n => n.id === nd.id).w) }));
  const edges = [];
  views.forEach((v, k) => v.edges.forEach(e => edges.push({ from: e.from, to: e.to, g: e.g, bend: e.bend, expr: e.expr, text: e.expr ? exprDisplay(e.expr) : fmt(e.g), comp: k })));
  return { nodes, edges, all: true, n: views.length, c: Gx.ent.c };
}
/* ---------- canvas rendering ---------- */
/* Where the title goes on the drawing (1.4.18): as in the pictures, centred above the graph and wrapped to its width */
function canvasTitle(vm, layout) {
  if (!G.title || !vm.nodes.length) return null;
  const b = svgBounds(vm, layout || layoutEdges(vm)), lines = titleLines(G.title, b.maxX - b.minX);
  if (!lines.length) return null;
  return { lines, cx: (b.minX + b.maxX) / 2, top: b.minY - titleHeight(lines), w: titleWidth(lines) };
}
function renderCanvas() {
  if (holdRender) { heldRender = true; return; } /* see pointerdown (1.4.11) */
  const ae = document.activeElement;
  const focusedNode = ae && ae.closest && world.contains(ae) && ae.closest('[data-node]') ? ae.closest('[data-node]').getAttribute('data-node') : null;
  const vm = buildVM();
  const layout = layoutEdges(vm);
  lastLayout = layout;
  const errNodes = new Set(), errRows = new Set(), errEdges = new Set();
  if (mode === 'design') {
    for (const m of V) if (m.level === 'error') {
      (m.nodes || []).forEach(x => errNodes.add(x));
      (m.rows || []).forEach(x => errRows.add(x));
      (m.edges || []).forEach(x => errEdges.add(x));
    }
  }
  const P = [];
  P.push('<g class="bands">');
  for (const b of groupBoxes(vm)) {
    P.push(`<g class="band"><rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="10"${b.color ? ` style="fill:${b.color};stroke:${b.color};opacity:.35"` : ''}/><text x="${(b.x + 10).toFixed(1)}" y="${(b.y + 16).toFixed(1)}">${esc(b.group)}</text></g>`);
  }
  P.push('</g>');
  const tb = canvasTitle(vm, layout);
  if (tb) P.push(`<g class="gtitle" aria-hidden="true">${tb.lines.map((l, i) => `<text x="${tb.cx.toFixed(1)}" y="${(tb.top + TITLE_ASCENT + i * TITLE_LINE).toFixed(1)}">${esc(l)}</text>`).join('')}</g>`);
  P.push('<g class="edges">');
  for (const e of layout) {
    const isSel = mode === 'design' && sel && sel.type === 'edge' && sel.key === e.key;
    const isErr = errRows.has(e.from) || errEdges.has(e.key);
    const flash = T && T.flashEdges && T.flashEdges.has(e.key);
    const compCls = e.comp != null ? ` comp-${e.comp % 4}` : '';
    P.push(`<g class="edge${isSel ? ' sel' : ''}${isErr ? ' err' : ''}${flash ? ' flash' : ''}${compCls}"${vm.all ? '' : ` data-edge="${e.key}"`} data-flow="${e.key}"><path class="edge-hit" d="${e.d}"/><path class="edge-line" d="${e.d}" marker-end="url(#${isSel ? 'ahSel' : isErr ? 'ahErr' : 'ah'})"/></g>`);
  }
  /* Touch screens (1.4.7): an invisible target round the blue dot of the selected hypothesis, at least 24 px across on the
     screen at any zoom (WCAG 2.2, 2.5.8). It sits behind every hypothesis, so a tap on a circle still selects that circle.
     With a mouse nothing is drawn here. */
  const hitNode = touchScreen() && mode === 'design' && !vm.all && !linking && sel && sel.type === 'node' ? vm.nodes.find(n => n.id === sel.id) : null;
  P.push('</g>' + (hitNode ? `<g class="handle-hits"><circle class="handle-hit" data-hit="${hitNode.id}" cx="${(hitNode.x + handleAt(hitNode).x).toFixed(1)}" cy="${(hitNode.y + handleAt(hitNode).y).toFixed(1)}" r="${handleHitR()}"/></g>` : '') + '<g class="nodes">');
  for (const n of vm.nodes) {
    const isSel = sel && sel.type === 'node' && sel.id === n.id;
    const cls = ['node'];
    if (isSel) cls.push('sel');
    if (errNodes.has(n.id)) cls.push('err');
    if (n.rejected) cls.push('rejected');
    if (n.claimed) cls.push('claimed');
    if (n.shape === 'box') cls.push('box');
    if (linking && linking.from === n.id) cls.push('sel');
    if (witActive()) { if (wit.target === n.id) cls.push('wit-target'); else if (wit.set.includes(n.id)) cls.push('wit-set'); }
    const lp = labelParts(n.label);
    const colored = n.color && !n.rejected;
    const tcol = colored ? `fill:${textOnColor(n.color)};` : '';
    const ty = nodeTextY(n);
    /* a round circle (1.8.0) draws its label as up to three lines, one tspan each */
    const lab = lp ? `<text class="nlabel" y="${ty.label}" style="${tcol}">${esc(lp.base)}<tspan font-size="12" dy="5">${esc(lp.sub)}</tspan></text>`
      : n.lines && n.lines.length > 1 ? `<text class="nlabel" style="font-size:15px;${tcol}">${n.lines.map((l, i) => `<tspan x="0" y="${n.lineY[i]}">${esc(l)}</tspan>`).join('')}</text>`
      : `<text class="nlabel" y="${ty.label}" style="font-size:15px;${tcol}">${esc(n.label)}</text>`;
    const flash = T && T.flashNodes && T.flashNodes.has(n.id);
    const wt = n.wvec ? `(${n.wvec.map(q => fmt(q)).join(', ')})` : (mode !== 'test' && !n.rejected && (nodeById(n.id) || {}).wexpr) ? exprDisplay(nodeById(n.id).wexpr) : fmt(n.w);
    const pl = plainWords();
    /* screen readers: the share at the start as a percentage in the clinician view (1.3.5) */
    let aria = n.wvec ? `${n.label}, weights by component ${wt}` : plain && mode !== 'test' ? `${n.label}, share at the start ${pctWords(Q.toNum(n.w) * G.alpha)}` : pl ? n.label : `${n.label}, weight ${wt}`;
    /* What if (1.4.37, C6): a success that is only supposed is "supposed", not "claimed", in the clinician view */
    if (n.rejected) aria += pl ? (manual ? ', supposed' : ', claimed') : ', rejected';
    /* the description, when the graph shows descriptions (1.4.21): in the screen-reader label, in full on hover, and in up to
       two lines under the circle; the test captions go below it */
    const fullDesc = n.desc && n.desc.length ? ((nodeById(n.id) || {}).desc || '').trim() : '';
    if (fullDesc) aria += `, ${fullDesc}`;
    const dh = n.descH || 0;
    const tip = fullDesc ? `<title>${esc(fullDesc)}</title>` : '';
    /* inside a coloured box the description takes the label's colour (1.4.21) */
    const dcol = colored && n.shape === 'box' ? ` style="${tcol}opacity:.85"` : '';
    let extra = fullDesc ? n.desc.map((line, i) => `<text class="ndesc" y="${ty.desc(i)}"${dcol}>${esc(line)}</text>`).join('') : '';
    const bo = badgeOffset(n);
    /* a claimed hypothesis (1.4.21) has a green badge with a tick in place of the line through its label */
    if (n.claimed) extra += `<g class="okbadge" transform="translate(${bo.x.toFixed(1)},${bo.y.toFixed(1)})"><circle r="9"/><path d="M${OK_TICK.map(([x, y]) => `${x},${y}`).join(' L')}"/></g>`;
    else if (n.rejected) extra += !lp && n.lines && n.lines.length > 1
      ? n.lines.map((l, i) => { const h = Math.min(n.rx * 0.6, textWidth(l, 15) / 2 + 4); return `<line class="strike" x1="${(-h).toFixed(1)}" y1="${n.lineY[i] - 6}" x2="${h.toFixed(1)}" y2="${n.lineY[i] - 6}"/>`; }).join('')
      : `<line class="strike" x1="${(-n.rx * 0.6).toFixed(1)}" y1="${ty.label - 6}" x2="${(n.rx * 0.6).toFixed(1)}" y2="${ty.label - 6}"/>`;
    if (errNodes.has(n.id)) extra += `<g class="badge" transform="translate(${bo.x.toFixed(1)},${bo.y.toFixed(1)})"><circle r="9"/><text y="4">!</text></g>`;
    if (mode === 'test' && T) {
      /* a box's ring has a flat bottom, so its caption goes 4 px lower to keep clear of it (1.4.21) */
      const y1 = n.ry + 17 + dh + (n.shape === 'box' ? 4 : 0);
      const rc = n.claimed ? 'ncap rej ok' : 'ncap rej';
      if (n.rejected && !n.pending) extra += pl ? `<text class="${rc}" y="${y1}">\u2713 ${manual ? 'Supposed' : 'Claimed'} (step ${n.step})</text>` : `<text class="${rc}" y="${y1}">\u2713 Rejected${T.closed ? '' : ` (step ${n.step})`}</text>`;
      else if (T.closed) { const p = parseP(n.p); extra += `<text class="ncap" y="${y1}">${ctRunning ? 'testing\u2026' : '\u2715 not rejected'}</text><text class="ncap" y="${y1 + 16}">p = ${fmtNum(p)}</text>`; }
      else if (!n.pending) {
        const p = parseP(n.p);
        const lvl = Q.toNum(n.w) * G.alpha;
        const can = !manual && isBonf() && T.st.ids.includes(n.id) && isRejectable(T.st, n.id, pOf, G.alpha);
        if (can) { cls.push('can-reject'); aria += pl ? ', can be claimed now' : ', can be rejected now'; }
        aria += pl ? `, share ${pctWords(lvl)}` : `, local level ${fmtNum(lvl)}`;
        extra += pl ? `<text class="ncap lvl" y="${y1}">share ${pctWords(lvl)}</text>` : `<text class="ncap lvl" y="${y1}">level ${fmtNum(lvl)}</text>`;
        if (!manual) {
          if (p == null || Number.isNaN(p)) extra += `<text class="ncap" y="${y1 + 16}">no p-value</text>`;
          else if (can) extra += `<text class="ncap ok" y="${y1 + 16}">p = ${fmtNum(p)} \u2713 ${pl ? 'can claim' : 'can reject'}</text>`;
          /* a question with no share (1.4.37): "no share yet" while the test runs, "no share" once it has finished; up to
             1.4.36 it read "above its share" */
          else extra += `<text class="ncap" y="${y1 + 16}">p = ${fmtNum(p)}, ${pl ? (lvl === 0 ? (T.done ? 'no share' : 'no share yet') : 'above its share') : 'above level'}</text>`;
        }
      }
    }
    if (witActive() && !n.rejected) {
      const yw = n.ry + 17 + dh + (mode === 'test' ? 32 : 0);
      if (wit.target === n.id) extra += `<text class="ncap lvl" y="${yw}" style="fill:var(--accent)">\u2192 ${pl ? `share would be ${pctWords(wit.level)}` : `level would be ${fmtNum(wit.level)}`}</text>`;
      else if (wit.set.includes(n.id)) extra += `<text class="ncap lvl" y="${yw}" style="fill:var(--flow)">${pl ? 'if it succeeds' : 'if rejected'}</text>`;
    }
    const ha = handleAt(n), hx = ha.x.toFixed(1), hy = ha.y.toFixed(1);
    /* the ring (a target for drawing a transition) and the outline: ellipses, or rounded boxes (1.4.21) */
    const shapes = n.shape === 'box'
      ? `<rect class="node-ring" x="${-(n.rx + 6.5)}" y="${-(n.ry + 6.5)}" width="${2 * n.rx + 13}" height="${2 * n.ry + 13}" rx="${BOX_CORNER + 6.5}"/><rect class="node-body" x="${-n.rx}" y="${-n.ry}" width="${2 * n.rx}" height="${2 * n.ry}" rx="${BOX_CORNER}"${colored ? ` style="fill:${n.color}"` : ''}/>`
      : `<ellipse class="node-ring" rx="${n.rx + 6.5}" ry="${n.ry + 6.5}"/><ellipse class="node-body" rx="${n.rx}" ry="${n.ry}"${colored ? ` style="fill:${n.color}"` : ''}/>`;
    P.push(`<g class="${cls.join(' ')}" data-node="${n.id}" transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(aria)}">${tip}` +
      `${shapes}${lab}` +
      `<text class="nweight${flash ? ' flash' : ''}" y="${ty.weight}"${colored ? ` style="${tcol}opacity:.85"` : ''}${n.wvec && wt.length > 7 ? ' style="font-size:11px"' : ''}>${esc(wt)}</text>${extra}${vm.all ? '' : `<circle class="handle" cx="${hx}" cy="${hy}" r="7"><title>Drag to another hypothesis, or click then click the target, to add a transition</title></circle>`}</g>`);
  }
  P.push('</g><g class="labels">');
  for (const e of layout) {
    const l = e.label;
    const isSel = mode === 'design' && sel && sel.type === 'edge' && sel.key === e.key;
    const isErr = errRows.has(e.from) || errEdges.has(e.key);
    P.push(`<g class="elabel${isSel ? ' sel' : ''}${isErr ? ' err' : ''}${e.comp != null ? ` comp-${e.comp % 4}` : ''}"${vm.all ? '' : ` data-elabel="${e.key}"`} transform="translate(${l.x.toFixed(1)},${l.y.toFixed(1)})">${e.expr ? `<title>${esc(e.text)} = ${esc(fmt(e.g))}</title>` : ''}<rect x="${(-l.w / 2).toFixed(1)}" y="${(-l.h / 2).toFixed(1)}" width="${l.w.toFixed(1)}" height="${l.h}" rx="4"/><text y="4.4">${esc(e.text)}</text></g>`);
    if (isSel && Math.abs(l.t - 0.5) > 0.01) {
      const m = pointAt(e, 0.5);
      P.push(`<circle class="bend-handle" data-bend="${e.key}" cx="${m.x.toFixed(1)}" cy="${m.y.toFixed(1)}" r="6.5"/>`);
    }
  }
  P.push('</g>');
  world.innerHTML = P.join('');
  svg.classList.toggle('design', mode === 'design');
  svg.classList.toggle('test', mode === 'test');
  svg.classList.toggle('manual', mode === 'test' && manual);
  svg.classList.toggle('linking', !!linking);
  renderStarter();
  updateHint();
  if (focusedNode) {
    const el = world.querySelector(`[data-node="${focusedNode}"]`);
    if (el) el.focus({ preventScroll: true });
  }
}
function hintText() {
  /* touchWords goes on the Sketchpad's own sentences only, so a hypothesis label such as "click rate" is never changed (1.4.4) */
  if (linking) { const n = nodeById(linking.from); return `${touchWords('Click')} the hypothesis that ${n ? n.label : 'it'} should pass weight to. Press Esc to cancel.`; }
  if (designMessage && mode !== 'test') return designMessage;
  if (mode === 'test') {
    if (T && T.message) return T.message;
    if (T && T.closed) return `Closed test (${TEST_TYPES[testType()]}): rejected hypotheses are greyed out. Reset or Back to Design to change anything.`;
    if (!isBonf() && !manual) return `${TEST_TYPES[testType()]} test: press Run test in the Test panel. Step-by-step rejection applies to the Bonferroni test only.`;
    const pl = plainWords();
    if (manual) return touchWords(pl ? 'What if mode: click any question to suppose it succeeds and watch where its share goes. No p-values needed.' : 'What if mode: click any hypothesis to reject it and watch where its alpha goes. No p-values needed.');
    if (T && (T.done || !T.st.ids.length)) return 'Test finished. Step back or Reset to try a different order; the final result is always the same.';
    if (T && !rejectableIds(T.st, pOf, G.alpha).length) return pl ? 'No question can be claimed yet. Enter p-values in the Test panel, or switch on What if mode.' : 'No hypothesis can be rejected yet. Enter p-values in the Test panel, or switch on What if mode.';
    return touchWords(pl ? 'Questions outlined in green can be claimed now. Click one to claim it, in any order, or press Run test.' : 'Hypotheses outlined in green can be rejected now. Click one to reject it, in any order, or press Run test.');
  }
  if (!hints || !G.nodes.length) return '';
  if (inAllView()) return `All ${G.ent.comps.length} component graphs shown together, with the weights listed by component at each hypothesis. Pick a graph in the bar above to edit its weights and transitions.`;
  if (inline) return 'Type a number such as 0.5 or 1/2, then press Enter. Esc cancels.';
  if (sel && sel.type === 'node') return touchWords('Drag the blue dot onto another hypothesis to add a transition (or click the dot, then the target). Double-click to rename or change the weight.');
  if (sel && sel.type === 'edge') return touchWords('Click the weight label again to change it. Drag the label to bend the arrow. Delete removes it.');
  if (plain) return touchWords(G.nodes.some(n => n.p) ? `Double-click empty space to add a question; drag the blue dot to connect two. Press Test to see what gets ${plainWords() ? 'claimed' : 'rejected'}.` : 'Double-click empty space to add a question; drag the blue dot to connect two. Then enter p-values in the Test tab.');
  return touchWords(G.nodes.some(n => n.p) ? 'Double-click empty space to add a hypothesis; drag the blue dot to connect two. Press Test to see what gets rejected.' : 'Double-click empty space to add a hypothesis; drag the blue dot to connect two. Then enter p-values in the Test tab.');
}
function updateHint() {
  const chip = $('hintChip');
  const t = hintText();
  chip.hidden = !t;
  chip.classList.toggle('test', mode === 'test' || !!linking || !!designMessage);
  $('hintText').textContent = t;
  $('hintClose').hidden = mode === 'test' || !!linking || !!designMessage;
}
function miniSVG(o) {
  const xs = o.nodes.map(n => n.x), ys = o.nodes.map(n => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = 140, H = 58, pad = 9;
  const sc = Math.min((W - 2 * pad) / Math.max(1, maxX - minX), (H - 2 * pad) / Math.max(1, maxY - minY), 0.3);
  const ox = (W - (maxX - minX) * sc) / 2, oy = (H - (maxY - minY) * sc) / 2;
  const P = o.nodes.map(n => ({ x: ox + (n.x - minX) * sc, y: oy + (n.y - minY) * sc }));
  /* an edge that would run over another node is drawn as an arc above it (the return edges of improved fallback I) */
  const covers = (a, b) => P.some(p => p !== a && p !== b && Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y) < 4 && (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) < 0);
  const e = o.edges.map(r => {
    const a = P[+r.from], b = P[+r.to];
    if (!covers(a, b)) return `<line class="mini-e" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 - Math.min(22, Math.hypot(b.x - a.x, b.y - a.y) / 3);
    return `<path class="mini-e" d="M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none"/>`;
  }).join('');
  const nn = P.map(p => `<circle class="mini-n" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${e}${nn}</svg>`;
}
function renderStarter() {
  const show = !G.nodes.length && mode === 'design';
  $('starter').hidden = !show;
  if (!show) return;
  $('starterM').textContent = starterM;
  const cards = [
    ['holm', 'Bonferroni-Holm', 'Equal weights, shared out on rejection', generatedTemplate('holm', starterM)],
    ['weightedHolm', 'Weighted Holm', 'Your weights, shared out in proportion', generatedTemplate('weightedHolm', starterM)],
    ['fixed', 'Fixed sequence', 'Test in a set order', generatedTemplate('fixed', starterM)],
    ['fallback', 'Fallback', 'Split alpha, pass it down the line', generatedTemplate('fallback', starterM)],
    ['improvedFallbackI', 'Improved fallback I', 'Fallback that returns the last level', generatedTemplate('improvedFallbackI', starterM)],
    ['parallel', 'Parallel gatekeeping', 'Two primary, two secondary', templateJSON('parallel')],
    ['bretz', 'Two doses, two endpoints', 'Maurer et al. (2011)', templateJSON('bretz')]
  ];
  $('starterGrid').innerHTML = cards.map(c => `<button class="start-card" data-start="${c[0]}">${miniSVG(c[3])}<b>${c[1]}</b><span>${c[2]}</span></button>`).join('') +
    '<button class="start-card" data-start="import"><svg viewBox="0 0 140 58" aria-hidden="true"><text x="70" y="38" text-anchor="middle" font-size="22" font-family="monospace" fill="currentColor">c(&hellip;)</text></svg><b>Import from R</b><span>Paste weights and a matrix</span></button>';
  $('starterWeights').hidden = !starterWOpen;
  if (starterWOpen) $('starterWLabel').innerHTML = `<b>${WEIGHT_GEN[starterWKey].title}.</b> ${WEIGHT_GEN[starterWKey].prompt || 'Type the initial weights of H1, H2, &hellip; separated by commas.'} ${WEIGHT_GEN[starterWKey].blurb}`;
  if (starterWOpen && starterWFor !== starterM) { starterWFor = starterM; $('starterW').value = WEIGHT_GEN[starterWKey].text || equalWeightsText(starterM); $('starterWMsg').hidden = true; }
}
function equalWeightsText(m) { return Array.from({ length: m }, () => `1/${m}`).join(', '); }
/* Builds a "for any m" template (key in WEIGHT_GEN) from typed weights. Shows the problem in msgEl and returns false if the text is not usable. */
function createFromWeights(key, txt, msgEl) {
  try {
    let ok;
    if (WEIGHT_GEN[key].kind === 'kofm') { const r = parseKOfM(txt); ok = loadGraph(entangledKOfM(r.m, r.k, G.alpha)); }
    else { const w = parseWeightList(txt); ok = loadGraph(generatedTemplate(key, w.length, w)); }
    /* a test is running (1.4.33): the box stays open, so Create can be pressed again afterwards */
    if (!ok) return false;
    msgEl.hidden = true; starterWOpen = false; tplW = null;
    return true;
  } catch (err) { msgEl.hidden = false; msgEl.textContent = '✕ ' + err.message; return false; }
}
/* Opens the weights box for a generator: on the start panel when the canvas is empty, otherwise at the top of the Graph panel */
function openWeightsBox(key) {
  /* the weights box makes a new graph, so it waits while a test is running (1.4.34), as the templates do */
  if (testBusy()) { flashMessage(WAIT_TEST); return; }
  if (!G.nodes.length) {
    starterWOpen = true; starterWKey = key; starterWFor = starterM; $('starterW').value = WEIGHT_GEN[key].text || equalWeightsText(starterM); $('starterWMsg').hidden = true;
    if (mode === 'test') setMode('design', true);
    renderStarter(); $('starterW').focus(); $('starterW').select();
    return;
  }
  if (mode === 'test') setMode('design', true);
  tplW = { key, text: WEIGHT_GEN[key].text || equalWeightsText(G.nodes.length), msg: '' };
  setSel(null); setTab('graph'); renderGraphPanel();
  const el = $('tplW'); if (el) { el.focus(); el.select(); }
}

/* ---------- entangled graphs: component bar and actions ---------- */
function renderCompBar() {
  const bar = $('compBar'), wrap = bar.parentElement;
  if (!isEntangled(G) || presenting) { bar.hidden = true; wrap.style.setProperty('--comp-h', '0px'); return; }
  bar.hidden = false;
  const n = G.ent.comps.length, k = G.ent.active, design = mode === 'design';
  const all = allView;
  const btns = G.ent.comps.map((_, i) => `<button data-comp="${i}" aria-pressed="${!all && i === k}" title="Show and edit ${compName(i)}">${compName(i)}<span class="cw">c = ${esc(fmt(G.ent.c[i]))}</span></button>`).join('') +
    `<button data-comp="all" aria-pressed="${all}" title="Show every component at once">All</button>`;
  bar.innerHTML = `<span class="muted"><b>Entangled graph</b> (${n} component${n === 1 ? '' : 's'}):</span><div class="seg small" role="group" aria-label="Component graph">${btns}</div>` +
    (all ? `<span class="key muted small" aria-label="Line styles">${G.ent.comps.map((_, i) => `<span>${compKeySVG(i)} ${compName(i)}</span>`).join('')}</span><span class="muted small">Read only: pick a graph to edit it.</span>`
      : (!plain && design ? `<button class="btn small" data-action="comp-add" title="Add a component graph, starting as a copy of this one">+ Graph</button>${n > 1 ? `<button class="btn small" data-action="comp-remove" title="Remove ${compName(k)}">Remove ${compName(k)}</button>` : ''}` : '') +
    `<span class="muted small">Weights and transitions belong to ${compName(k)}; names, positions and p-values are shared.</span>`);
  /* the hint chip and zoom buttons sit below the bar */
  wrap.style.setProperty('--comp-h', bar.offsetHeight + 'px');
}
function switchComponent(k) {
  if (!isEntangled(G)) return;
  if (k === 'all') { if (allView) return; closeInline(false); linking = null; allView = true; if (sel && sel.type === 'edge') sel = null; renderAll(); return; }
  if (k === G.ent.active && !allView) return;
  closeInline(false); linking = null; allView = false;
  entLoad(G, k);
  if (sel && sel.type === 'edge' && !G.edges.some(e => gKey(e.from, e.to) === sel.key)) sel = null;
  renderAll(); scheduleHash();
}
/* Turns the current graph into an entangled graph of two identical components with c = 1/2 each: the same procedure
   (Maurer and Bretz, 2013, Appendix A), ready for the components to be edited apart */
function makeEntangled() {
  if (isEntangled(G) || !G.nodes.length) return;
  checkpoint();
  const cs = () => ({ w: Object.fromEntries(G.nodes.map(n => [n.id, n.w])), wexpr: Object.fromEntries(G.nodes.filter(n => n.wexpr).map(n => [n.id, n.wexpr])), edges: entCloneEdges(G.edges) });
  G.ent = { c: [Q.make(1n, 2n), Q.make(1n, 2n)], cexpr: [], active: 0, comps: [cs(), cs()] };
  G.diag = {};
  afterChange();
}
function addComponent() {
  if (!isEntangled(G)) return;
  checkpoint(); entSync(G);
  const src = G.ent.comps[G.ent.active];
  G.ent.comps.push({ w: Object.assign({}, src.w), wexpr: Object.assign({}, src.wexpr || {}), edges: entCloneEdges(src.edges) });
  G.ent.c.push(Q.ZERO); G.ent.cexpr = (G.ent.cexpr || []).concat([undefined]);
  entLoad(G, G.ent.comps.length - 1);
  afterChange();
}
function removeComponent() {
  if (!isEntangled(G) || G.ent.comps.length < 2) return;
  checkpoint(); entSync(G);
  const k = G.ent.active;
  G.ent.comps.splice(k, 1); G.ent.c.splice(k, 1); if (G.ent.cexpr) G.ent.cexpr.splice(k, 1);
  G.ent.active = Math.min(k, G.ent.comps.length - 1);
  entLoad(G, G.ent.active, true);
  afterChange();
}
/* Keeps one component as an ordinary graph (gMCP joinGraphs and subgraph do not take entangled graphs) */
function extractComponent(k) {
  if (!isEntangled(G)) return;
  const v = entViewGraph(G, k), o = serializeGraph(Object.assign({}, G, { ent: undefined, nodes: v.nodes, edges: v.edges, diag: {} }));
  o.note = (G.note ? G.note + ' ' : '') + `${compName(k)} of an entangled graph, kept as an ordinary graph.`;
  loadGraph(o, { same: true });
}
function entangledSection() {
  if (mode !== 'design' || !G.nodes.length) return '';
  if (!isEntangled(G)) {
    return !plain ? det('det-ent', 'Entangled graph', `<p class="small">An entangled graph (Maurer and Bretz, 2013) is several component graphs on the same hypotheses, each with a weight c. A hypothesis is tested at the sum of its levels across the components, and every component is updated separately after a rejection. Unlike a single graph, it can remember where a level came from.</p>
      <div class="row-actions"><button class="btn small" data-action="make-ent">Make this an entangled graph</button></div><p class="small muted">It starts with two copies of this graph, c = 1/2 each, which gives the same procedure until you edit them apart.</p>`) : '';
  }
  const n = G.ent.comps.length, k = G.ent.active, dis = mode === 'test' ? 'disabled' : '';
  let cs = Q.ZERO; for (const v of G.ent.c) cs = Q.add(cs, v);
  const st = sumStatus(cs);
  const rows = G.ent.comps.map((_, i) => `<tr><th scope="row">${i === k ? `<b>${compName(i)}</b> (shown)` : `<button class="btn small" data-comp="${i}">${compName(i)}</button>`}</th><td><input id="cw-${i}" data-cw="${i}" value="${esc(weightText(G.ent.c[i], (G.ent.cexpr || [])[i]))}" aria-label="Component weight c${i + 1}" ${!plain ? '' : 'readonly'} ${dis}></td></tr>`).join('');
  const col = entCollapse(G);
  return det('det-ent', 'Entangled graph', `<p class="small">${n} component graph${n === 1 ? '' : 's'} on the same hypotheses (Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753). Each hypothesis is tested at &alpha; times the sum over components of c &times; its weight there (Algorithm 1, p. 1743). Use the bar above the canvas to switch the component you are editing.</p>
    <table class="t"><thead><tr><th scope="col">Component</th><th scope="col">Weight c</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="small sum ${st.cls}">Component weights add up to <b>${esc(fmt(cs))}</b> ${st.text}</p>
    ${!plain ? `<div class="row-actions"><button class="btn small" data-action="comp-add">Add a component (copy of ${compName(k)})</button>${n > 1 ? `<button class="btn small" data-action="comp-remove">Remove ${compName(k)}</button>` : ''}<button class="btn small" data-action="comp-extract">Keep only ${compName(k)} as an ordinary graph</button>${col ? '<button class="btn small" data-action="comp-collapse">Reduce to a single graph</button>' : ''}</div>
    ${col ? '<p class="small muted">Every component has the same transition matrix, so this is one graph with the c-weighted average of the weights (Appendix A, p. 1752).</p>' : ''}
    <p class="small muted">Join and extract subgraph work on ordinary graphs only.</p>` : ''}`, `${n} components, c = ${G.ent.c.map(v => fmt(v)).join(', ')}`);
}

/* 1.4.37 (C4): in the clinician view, once the step-by-step test has claimed (or supposed) a question and another is
   still open, a line under the drawing says the arrows show the plan now, not the starting plan */
function arrowsNowLine() {
  if (!plain || mode !== 'test' || !T || T.closed || !isBonf() || !T.order.length || !T.st.ids.length || !graphHasArrows(G)) return '';
  const labs = T.order.map(id => { const n = nodeById(id); return n ? n.label : '?'; }), many = labs.length > 1;
  const t = manual ? `The arrows show the plan now, supposing ${joinWords(labs)} ${many ? 'succeed' : 'succeeds'}.` : `The arrows show the plan now, after ${joinWords(labs)} ${many ? 'were' : 'was'} claimed.`;
  return `<div class="msg" data-note="arrows-now"><span class="ic" aria-hidden="true"></span><span class="txt-part">${esc(t)}</span></div>`;
}
function renderStatus() {
  const el = $('statusBar');
  statusFixes = [];
  if (!G.nodes.length) { el.innerHTML = '<div class="msg"><span class="muted">No hypotheses yet.</span></div>'; return; }
  const nowLine = arrowsNowLine();
  /* 1.8.0: a word that is not a Greek letter's name, read as a variable, is a warning while it is in use */
  const odd = Object.keys(G.vars || {}).filter(v => typedVars.has(v)).map(v => ({ level: 'warn', text: oddVarText(v) }));
  const ordered = V.filter(m => m.level === 'error').concat(V.filter(m => m.level === 'warn'), odd);
  if (!ordered.length) {
    const ex = isAlphaExhaustive(G);
    /* the clinician view (1.3.5): the same three cases in everyday words; the errors and warnings below keep theirs */
    if (plain) { el.innerHTML = `<div class="msg ok"><span class="ic" aria-hidden="true">✓</span><span class="txt-part"><b>The drawing is complete.</b> ${ex === true ? `The whole ${pctWords(G.alpha)} allowance is in play, and every share is handed on when a question succeeds.` : ex === false ? 'Part of the allowance can be lost: some questions hand their shares only to each other, so what they hold is lost once they have all succeeded.' : 'The shares add up to the whole allowance.'}</span></div>` + nowLine; return; }
    el.innerHTML = `<div class="msg ok"><span class="ic" aria-hidden="true">✓</span><span class="txt-part"><b>Valid graph.</b> ${ex === true ? 'Every intersection hypothesis has weights summing to 1, so the procedure is alpha-exhaustive.' : ex === false ? 'The initial weights and rows of G sum to 1, but some intersection hypotheses have weights summing to less than 1, so the procedure is not alpha-exhaustive. This happens when some hypotheses pass level only among themselves: once all of that group is removed, the level it received cannot return to the other hypotheses. Examples are the secondary pair in truncated Holm, which pass their whole level to each other, and a secondary family that passes level only within itself.' : 'The weights and every row of G sum to 1, which makes the procedure alpha-exhaustive unless some hypotheses pass level only among themselves (such as two that exchange their whole level).'}</span></div>`;
    return;
  }
  el.innerHTML = ordered.map(m => {
    let fix = '';
    if (m.fix && mode === 'design') { statusFixes.push(m.fix); fix = `<button class="btn small fix" data-fix="${statusFixes.length - 1}">${esc(m.fix.label)}</button>`; }
    return `<div class="msg ${m.level}"><span class="ic" aria-hidden="true">${m.level === 'error' ? '✕' : '!'}</span><span class="txt-part"><b>${m.level === 'error' ? 'Error' : 'Warning'}:</b> ${esc(m.text)}</span>${fix}</div>`;
  }).join('') + nowLine;
}

/* ---------- panels ---------- */
function preserveFocus(container, fn) {
  const a = document.activeElement;
  let id = null, s = null, e2 = null;
  if (a && container.contains(a) && a.id) { id = a.id; try { s = a.selectionStart; e2 = a.selectionEnd; } catch (err) { /* no selection */ } }
  fn();
  if (id) {
    const el = document.getElementById(id);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      try { if (s != null) el.setSelectionRange(s, e2); } catch (err) { /* not a text field */ }
    }
  }
}
function sumStatus(q) {
  const c = Q.cmp(q, Q.ONE);
  if (c > 0) return { cls: 'error', text: '✕ more than 1' };
  if (c < 0) return { cls: 'warn', text: '! below 1' };
  return { cls: 'ok', text: '✓' };
}

/* The fraction of its share a hypothesis hands on, in words, for the clinician view: "all", "half", "nothing" */
function handsOnWords(r) { return Q.eq(r, Q.ONE) ? 'all' : Q.isZero(r) ? 'nothing' : shareWords(r); }
function overviewPanel() {
  const tot = weightSum();
  /* the line on overlapping bands (1.8.1), also read out with the tick by a screen reader (review of 1.8.1) */
  const bandsLine = bandsNote(plain);
  const ent = isEntangled(G), stAll = ent ? stateFromGraph(G) : null;
  /* the clinician view (1.3.5): no weight column (as in the Test tab, D1), the share as a percentage, and the row sum in
     words ("all", "half", "nothing"); every other string is as before */
  const rows = G.nodes.map(n => {
    const r = rowSum(n.id), st = sumStatus(r);
    const lvl = ent ? Q.toNum(stAll.w.get(n.id) || Q.ZERO) * G.alpha : Q.toNum(n.w) * G.alpha;
    return `<tr><td><button class="btn small" data-action="select-node" data-id="${n.id}">${n.color ? `<span class="dot" style="background:${n.color}"></span>` : ''}${esc(n.label)}</button></td>${plain ? '' : `<td>${esc(fmt(n.w))}</td>`}<td>${plain ? pctWords(lvl) : fmtNum(lvl)}</td><td class="sum ${st.cls}">${plain ? `${handsOnWords(r)} ${st.text.split(' ')[0]}` : `${esc(fmt(r))} ${st.text}`}</td></tr>`;
  }).join('');
  return `<h2>Graph</h2>
  <div class="form"><label for="graph-title">Title <span class="hint">Optional. Shown above the drawing and in the pictures.</span><input class="txt" id="graph-title" value="${esc(G.title || '')}" maxlength="${TITLE_MAX}" autocomplete="off" spellcheck="true"></label></div>
  <div class="row-actions" id="shapeRow"><span class="small">Shape</span><div class="seg" role="group" aria-label="Shape of the ${plain ? 'questions' : 'hypotheses'} on the drawing"><button data-action="shape" data-shape="circle" aria-pressed="${G.shape !== 'box'}">Circles</button><button data-action="shape" data-shape="box" aria-pressed="${G.shape === 'box'}">Boxes</button></div></div>
  ${G.shape !== 'box' ? `<label class="chk" id="roundRow"><input type="checkbox" id="roundToggle"${G.round ? ' checked' : ''} aria-describedby="roundHint${bandsLine ? ' bandsNote' : ''}"> Keep circles round</label><p class="small muted" id="roundHint" style="margin:-4px 0 10px">Long labels wrap inside, and every circle is the same size.</p>` : ''}
  ${bandsLine}
  <label class="chk" id="descRow"><input type="checkbox" id="descToggle"${G.showDesc ? ' checked' : ''}> Show descriptions on the drawing</label>
  ${G.showDesc && G.nodes.length && G.nodes.every(n => !(n.desc || '').trim()) ? `<p class="small muted" id="descNone">${touchWords(`No descriptions yet. Click a ${plain ? 'question' : 'hypothesis'} and open Description and group.`)}</p>` : ''}
  ${tplW && mode === 'design' ? `<div class="tpl-w"><p class="small"><b>${WEIGHT_GEN[tplW.key].title}${WEIGHT_GEN[tplW.key].kind === 'kofm' ? '' : ' for any m'}.</b> ${WEIGHT_GEN[tplW.key].prompt || 'Type the initial weights of H1, H2, &hellip; separated by commas.'} ${WEIGHT_GEN[tplW.key].blurb} This replaces the current graph (Undo brings it back).</p>
    <div class="row-actions"><input class="txt" id="tplW" value="${esc(tplW.text)}" aria-label="Initial weights" spellcheck="false"><button class="btn small primary" data-action="tpl-w-create">Create</button><button class="btn small" data-action="tpl-w-cancel">Cancel</button></div>
    <p class="err-text" id="tplWMsg"${tplW.msg ? '' : ' hidden'}>${esc(tplW.msg)}</p></div>` : ''}
  ${G.note ? `<p class="note">${esc(G.note)}</p>` : ''}
  ${plain && G.nodes.length ? `<div class="plain">${plainGraphText(G, plainName).map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
  ${G.nodes.length ? (plain ? `<table class="t"><thead><tr><th scope="col">Question</th><th scope="col">${ent ? 'Share at the start (all graphs)' : 'Share at the start'}</th><th scope="col">Hands on</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="small muted">${ent ? `In ${compName(G.ent.active)} the shares at the start add up to ${pctWords(Q.toNum(tot) * G.alpha)}` : Q.eq(tot, Q.ONE) ? `The shares at the start add up to ${pctWords(G.alpha)}, the whole allowance` : `The shares at the start add up to ${pctWords(Q.toNum(tot) * G.alpha)} of the ${pctWords(G.alpha)} allowance`}. ${touchWords('Click a question to edit it.')}</p>`
  : `<table class="t"><thead><tr><th scope="col">Hypothesis</th><th scope="col">Weight${ent ? ` in ${compName(G.ent.active)}` : ''}</th><th scope="col">${ent ? 'Level (all graphs)' : 'Level w&alpha;'}</th><th scope="col">Passed on</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="small muted">Total initial weight ${esc(fmt(tot))}${ent ? ` in ${compName(G.ent.active)}` : ''}, &alpha; = ${fmtNum(G.alpha)}. ${touchWords('Click a hypothesis to edit it.')}</p>`) : `<p class="muted">Add a ${plain ? 'question' : 'hypothesis'} to get started.</p>`}
  ${G.nodes.length > 1 && mode === 'design' ? `<div class="row-actions"><button class="btn small" data-action="equal-w">${plain ? 'Share the allowance equally' : 'Give every hypothesis equal weight'}</button></div>` : ''}
  ${varsSection()}
  ${entangledSection()}
  ${!plain && mode === 'design' && G.nodes.length && !isEntangled(G) ? det('det-build', 'Join or extract', `<p class="small"><b>Join with a template</b> (gMCP joinGraphs): adds a second graph below this one. Weights are rescaled if they then add up to more than 1.</p>
    <div class="row-actions"><select class="sel" id="joinSelect" aria-label="Template to join">${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join('')}</select><button class="btn small" data-action="join">Join</button></div>
    <p class="small"><b>Extract a subgraph</b> (gMCP subgraph): keep only the ticked hypotheses, with the transitions among them.</p>
    <div class="row-actions">${G.nodes.map(n => `<label class="chk"><input type="checkbox" data-keep="${n.id}" checked> ${esc(n.label)}</label>`).join('')}</div>
    <div class="row-actions"><button class="btn small" data-action="subgraph">Keep only ticked</button></div>`) : ''}
  ${det('det-howto', 'How to edit', touchWords(plain ? `<ul class="tips">
    <li><b>Add a question:</b> double-click empty space, or use + Question.</li>
    <li><b>Add an arrow:</b> drag the blue dot (or the ring) of a question onto another, or click the dot and then the target. Type the fraction handed on and press Enter.</li>
    <li><b>Edit:</b> click a question or arrow to edit it here. Double-click a question to rename it or change its share on the drawing; click a selected label to change it.</li>
    <li><b>Bend an arrow:</b> drag its label.</li>
    <li><b>Remove:</b> select, then press <span class="kbd">Delete</span>. Undo with <span class="kbd">Ctrl</span> <span class="kbd">Z</span>.</li>
  </ul>` : `<ul class="tips">
    <li><b>Add a hypothesis:</b> double-click empty space, or use + Hypothesis.</li>
    <li><b>Add a transition:</b> drag the blue dot (or the ring) of a hypothesis onto another, or click the dot and then the target. Type the weight and press Enter.</li>
    <li><b>Edit:</b> click a hypothesis or arrow to edit it here. Double-click a hypothesis to rename or reweight it on the canvas. Click a selected weight label to change it.</li>
    <li><b>Bend an arrow:</b> drag its weight label.</li>
    <li><b>Remove:</b> select, then press <span class="kbd">Delete</span>. Undo with <span class="kbd">Ctrl</span> <span class="kbd">Z</span>.</li>
  </ul>`))}`;
}
function varsSection() {
  const names = Object.keys(G.vars || {});
  if (!names.length && plain) return '';
  const dis = mode === 'test' ? 'disabled' : '';
  const rows = names.map(v => `<tr><th scope="row">${esc(v)}</th><td><input id="var-${esc(v)}" data-var="${esc(v)}" value="${esc(editVal(G.vars[v]))}" ${dis} aria-label="Value of ${esc(v)}"></td><td class="small muted">${esc([...G.nodes.filter(n => n.wexpr && exprVars(n.wexpr).includes(v)).map(n => n.label), ...G.edges.filter(e => e.expr && exprVars(e.expr).includes(v)).map(e => `${nodeById(e.from).label}→${nodeById(e.to).label}`)].join(', '))}</td></tr>`).join('');
  return det('det-vars', 'Variables', `<p class="small muted">Type a letter in any weight, such as <code>ε</code>, <code>1-ε</code> or <code>(1-γ)/2</code> (eps, gamma, delta, nu, tau and omega are recognised), and it becomes a variable listed here. Tests use the values below. ε is evaluated numerically, as 1/1000 unless you change it, as gMCP does by default (substituteEps). Bretz et al. (2009) treat ε symbolically, so here a small share, α/1000 by default, is carried along an ε edge instead of nothing. For families tested in sequence, type a smaller ε, such as 1/1000000000. Exports evaluate the variables too.</p>
    ${names.length ? `<table class="t"><thead><tr><th scope="col">Variable</th><th scope="col">Value</th><th scope="col">Used in</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="row-actions"><button class="btn small" data-action="vars-fix" ${dis}>Replace variables with their values</button></div>` : '<p class="small muted">No variables yet.</p>'}`, names.length ? names.map(v => `${v} = ${fmt(G.vars[v])}`).join(', ') : '');
}
/* Node panel in the All view of an entangled graph: read only, one row per component */
function nodePanelAll(n) {
  const st = (mode === 'test' && T) ? T.st : stateFromGraph(G);
  const rows = st.ent.comps.map((cs, k) => {
    const v = entViewGraph(G, k), outs = v.edges.filter(e => e.from === n.id).map(e => `${esc(nodeById(e.to).label)} (${esc(e.expr ? exprDisplay(e.expr) : fmt(e.g))})`);
    return `<tr><th scope="row"><button class="btn small" data-comp="${k}">${compName(k)}</button></th><td>${esc(fmt(cs.w.get(n.id) || Q.ZERO))}</td><td class="small">${outs.length ? outs.join(', ') : '<span class="muted">none</span>'}</td></tr>`;
  }).join('');
  return `<div class="row-actions" style="justify-content:space-between;align-items:center"><h2>Hypothesis ${esc(n.label)}</h2><button class="btn small" data-action="deselect">Done</button></div>
  <p class="small muted">All components shown. Level now: ${fmtNum(Q.toNum(st.w.get(n.id) || Q.ZERO) * G.alpha)} (&alpha; times the sum of c &times; weight over the components). Pick a graph to edit it.</p>
  <table class="t"><thead><tr><th scope="col">Component</th><th scope="col">Weight</th><th scope="col">Passes on to</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="form"><label for="node-p">p-value <span class="hint">Used when you test the graph</span><input class="txt" id="node-p" value="${esc(n.p || '')}" inputmode="decimal" autocomplete="off"></label></div>`;
}
function nodePanel(n) {
  if (inAllView()) return nodePanelAll(n);
  const dis = mode === 'test' ? 'disabled' : '';
  const outs = G.edges.filter(e => e.from === n.id);
  const r = rowSum(n.id), st = sumStatus(r);
  const others = G.nodes.filter(x => x.id !== n.id && !edgeOf(n.id, x.id));
  const rem = Q.sub(Q.ONE, r);
  const def = Q.cmp(rem, Q.ZERO) > 0 ? editVal(rem) : '1/2';
  /* pl: the clinician view (1.3.5) says question, share and arrow; the inputs still take the fractions */
  const pl = plain, word = pl ? 'question' : 'hypothesis';
  const table = outs.length ? `<table class="t"><thead><tr><th scope="col">To</th><th scope="col">${pl ? 'Fraction' : 'Weight'}</th><th scope="col"><span class="sr-only">Remove</span></th></tr></thead><tbody>${outs.map(e => {
    const to = nodeById(e.to);
    return `<tr><td>→ ${esc(to.label)}</td><td><input id="oe-${e.from}-${e.to}" data-edge-input="${gKey(e.from, e.to)}" value="${esc(weightText(e.g, e.expr))}" aria-label="${pl ? `Fraction handed on from ${esc(n.label)} to ${esc(to.label)}` : `Weight from ${esc(n.label)} to ${esc(to.label)}`}" ${dis}></td><td><button class="btn small" data-action="remove-edge" data-key="${gKey(e.from, e.to)}" aria-label="Remove ${pl ? 'arrow' : 'transition'} to ${esc(to.label)}" ${dis}>Remove</button></td></tr>`;
  }).join('')}</tbody></table>`
    : `<p class="muted small">None yet.</p>`;
  const design = mode === 'design';
  return `<div class="row-actions" style="justify-content:space-between;align-items:center"><h2>${pl ? 'Question' : 'Hypothesis'} ${esc(n.label)}</h2><button class="btn small" data-action="deselect">Done</button></div>
  ${design ? '' : `<p class="small muted">Switch to Design mode to change ${pl ? 'shares or arrows' : 'weights or transitions'}.</p>`}
  <div class="form">
    <label for="node-label">Label<input class="txt" id="node-label" value="${esc(n.label)}" autocomplete="off"></label>
    <label for="node-w">${pl ? 'Share at the start' : 'Initial weight'} <span class="hint">${pl ? `A fraction of the allowance, such as 1/2 or 0.25. 1/2 of ${pctWords(G.alpha)} is ${pctWords(G.alpha / 2)}.` : 'Decimal or fraction, such as 0.25 or 1/3. Local level = weight &times; &alpha;.'}</span><input class="txt" id="node-w" value="${esc(weightText(n.w, n.wexpr))}" autocomplete="off" ${dis}>${n.wexpr ? `<span class="hint">= ${esc(fmt(n.w))} with ${esc(Object.keys(G.vars).filter(v => exprVars(n.wexpr).includes(v)).map(v => `${v} = ${fmt(G.vars[v])}`).join(', '))}</span>` : ''}</label>
    <label for="node-p">p-value <span class="hint">Used when you test the graph</span><input class="txt" id="node-p" value="${esc(n.p || '')}" inputmode="decimal" autocomplete="off"></label>
  </div>
  ${det('det-ndesc', 'Description and group', `<div class="form">
    <label for="node-desc">Description <span class="hint">${pl ? 'Used in the plain-language text, such as "dose 1, main outcome"' : 'Used in plain-language and SAP text, such as "dose 1, primary endpoint"'}</span><input class="txt" id="node-desc" value="${esc(n.desc || '')}" autocomplete="off"></label>
    <label for="node-group">Group <span class="hint">Such as primary or secondary. ${pl ? 'Questions' : 'Hypotheses'} in a group are drawn together.</span><input class="txt" id="node-group" value="${esc(n.group || '')}" autocomplete="off"></label>
  </div>`, (n.desc || n.group) ? esc([n.desc, n.group].filter(Boolean).join(', ')) : '')}
  <div class="form"><span style="font-weight:700;font-size:14px">Colour</span>
    <div class="swatches" role="group" aria-label="Colour of ${esc(n.label)}">
      <button class="swatch none" data-color="" aria-label="No colour" title="No colour" aria-pressed="${!n.color}"></button>
      ${PALETTE.map(([nm, c]) => `<button class="swatch" data-color="${c}" style="background:${c}" aria-label="${nm}" title="${nm}" aria-pressed="${n.color === c}"></button>`).join('')}
      <label class="swatch custom" title="Pick any colour" aria-pressed="${!!n.color && !PALETTE.some(p => p[1] === n.color)}"><input type="color" id="node-color-custom" value="${n.color || '#cfe3f5'}" aria-label="Pick any colour"></label>
    </div>
    ${G.nodes.length > 1 ? `<div class="row-actions"><button class="btn small" data-action="color-all">Use ${n.color ? 'this colour' : 'no colour'} for every ${word}</button></div>` : ''}
  </div>
  <h3>${pl ? `When ${esc(n.label)} succeeds, its share goes to` : `When ${esc(n.label)} is rejected, its weight goes to`}</h3>
  ${table}
  <p class="small sum ${st.cls}">${pl ? `Handed on in total: <b>${handsOnWords(r)}</b> ${st.text.split(' ')[0]}` : `Total passed on: <b>${esc(fmt(r))}</b> ${st.text}`}</p>
  ${design ? `<div class="row-actions"><button class="btn primary small" data-action="connect" ${others.length ? '' : 'disabled'}>Connect to another ${word}</button>${outs.length > 1 ? '<button class="btn small" data-action="equal-row">Share equally</button>' : ''}</div>` : ''}
  ${!plain && design && others.length ? det('det-addlist', 'Add a transition from a list', `<div class="row-actions"><select class="sel" id="node-add-to" aria-label="Add a transition to">${others.map(o => `<option value="${o.id}">→ ${esc(o.label)}</option>`).join('')}</select><input class="txt" id="node-add-g" style="width:6em" value="${esc(def)}" aria-label="Weight of new transition"><button class="btn small" data-action="add-edge">Add</button></div><p id="node-add-msg" class="err-text" hidden></p>`) : ''}
  ${design ? `<div class="row-actions"><button class="btn danger" data-action="delete-node">Delete ${word}</button></div>` : ''}`;
}
function edgePanel(e) {
  const A = nodeById(e.from), B = nodeById(e.to);
  const lay = lastLayout.find(l => l.key === gKey(e.from, e.to));
  const bendNow = Math.round(e.bend != null ? e.bend : (lay ? lay.bend : 0));
  const rev = edgeOf(e.to, e.from);
  /* pl: the clinician view (1.3.5) says arrow and fraction handed on; the input still takes the fraction */
  const pl = plain;
  return `<div class="row-actions" style="justify-content:space-between;align-items:center"><h2>${pl ? 'Arrow' : 'Transition'} ${esc(A.label)} → ${esc(B.label)}</h2><button class="btn small" data-action="deselect">Done</button></div>
  <div class="form">
    <label for="edge-g">${pl ? 'Fraction handed on' : 'Weight'} <span class="hint">${pl ? `The fraction of ${esc(A.label)}'s share that goes to ${esc(B.label)} when ${esc(A.label)} succeeds` : `Share of ${esc(A.label)}'s level passed to ${esc(B.label)} when ${esc(A.label)} is rejected`}</span><input class="txt" id="edge-g" value="${esc(weightText(e.g, e.expr))}" autocomplete="off">${e.expr ? `<span class="hint">= ${esc(fmt(e.g))} now. Variables are set in the Graph tab.</span>` : pl ? '' : '<span class="hint">A letter such as ε or γ makes it a variable.</span>'}</label>
  </div>
  <p class="small muted">${pl ? `${esc(A.label)} hands on ${handsOnWords(rowSum(A.id))} of its share.` : `${esc(A.label)} passes on ${esc(fmt(rowSum(A.id)))} in total.`}</p>
  ${rev ? `<div class="row-actions"><button class="btn small" data-action="select-edge" data-key="${gKey(e.to, e.from)}">Go to ${esc(B.label)} → ${esc(A.label)}</button></div>` : ''}
  ${det('det-curve', 'Arrow shape', `<label for="edge-bend" class="small"><b>Curvature</b> (or drag the weight label on the canvas)<input type="range" id="edge-bend" min="-160" max="160" step="1" value="${Math.max(-160, Math.min(160, bendNow))}" style="width:100%"></label>
    <div class="row-actions"><button class="btn small" data-action="bend-auto">Automatic</button><button class="btn small" data-action="bend-straight">Straight</button></div>`)}
  <div class="row-actions"><button class="btn danger" data-action="delete-edge">Delete ${pl ? 'arrow' : 'transition'}</button></div>`;
}
function renderGraphPanel() {
  const el = $('tab-graph');
  preserveFocus(el, () => {
    if (sel && sel.type === 'node' && nodeById(sel.id)) el.innerHTML = nodePanel(nodeById(sel.id));
    else if (sel && sel.type === 'edge' && mode === 'design') {
      const [a, b] = sel.key.split('>');
      const e = edgeOf(a, b);
      el.innerHTML = e ? edgePanel(e) : overviewPanel();
    } else el.innerHTML = overviewPanel();
  });
}

/* ---------- matrix tab ---------- */
/* From 1.4.13 the top-left cell of each matrix table (here, the component weights, and the correlations in the Test, Power
   and Optimise tabs) holds words for screen readers only. Up to 1.4.12 it was an empty header cell, read out as a nameless column. */
function matrixTables(editable, labels, wCells, gCell, wSum, rowSums) {
  const head = labels.map(l => `<th scope="col">${esc(l)}</th>`).join('');
  return `<h3>Weights w</h3>
    <div class="mx-scroll"><table class="mx"><thead><tr><th scope="col"><span class="sr-only">Weights</span></th>${head}<th>Sum</th></tr></thead><tbody><tr><th scope="row">w</th>${wCells}<td class="sum ${wSum.cls}">${wSum.html}</td></tr></tbody></table></div>
    <h3>Transition matrix G <span style="text-transform:none;letter-spacing:0;font-weight:400">(row = from, column = to)</span></h3>
    <div class="mx-scroll"><table class="mx"><thead><tr><th scope="col"><span class="sr-only">From (rows), to (columns)</span></th>${head}<th>Sum</th></tr></thead><tbody>${labels.map((l, i) => `<tr><th scope="row">${esc(l)}</th>${labels.map((_, j) => gCell(i, j)).join('')}<td class="sum ${rowSums[i].cls}">${rowSums[i].html}</td></tr>`).join('')}</tbody></table></div>`;
}
/* Matrix view of an entangled graph: the component weights c, then w and G for each component (Maurer and Bretz,
   2013, section 3.2). Every component is editable here, whichever one the canvas shows. */
function renderMatrixEntangled(el) {
  const inTest = mode === 'test' && T, cur = inTest && mxView === 'current';
  const dis = inTest ? 'disabled' : '', ro = plain ? 'readonly' : '';
  const ids = G.nodes.map(n => n.id), labels = G.nodes.map(n => n.label);
  const st = inTest ? T.st : null;
  const live = id => !cur || st.ids.includes(id);
  /* a rejected hypothesis's dash in --rej-ink, 4.5 to 1 or more in every theme (1.4.25; up to 1.4.24 --rej, 3.1 to 1 in cream) */
  const cellTxt = (txt, muted) => `<td style="text-align:center;padding:6px 8px;${muted ? 'color:var(--rej-ink)' : ''}">${txt}</td>`;
  let cs = Q.ZERO; for (const v of G.ent.c) cs = Q.add(cs, v);
  const css = sumStatus(cs);
  const cRow = `<h3>Component weights c</h3><div class="mx-scroll"><table class="mx"><thead><tr><th scope="col"><span class="sr-only">Component weights</span></th>${G.ent.comps.map((_, k) => `<th scope="col">${compName(k)}</th>`).join('')}<th>Sum</th></tr></thead><tbody><tr><th scope="row">c</th>${G.ent.comps.map((_, k) => `<td><input id="mc-${k}" data-mc="${k}" value="${esc(weightText(G.ent.c[k], (G.ent.cexpr || [])[k]))}" aria-label="Component weight c${k + 1}" ${dis} ${ro}></td>`).join('')}<td class="sum ${css.cls}">${esc(fmt(cs))} ${css.text}</td></tr></tbody></table></div>`;
  const parts = G.ent.comps.map((comp, k) => {
    const v = entViewGraph(G, k);
    const wOf = id => v.nodes.find(n => n.id === id).w, wxOf = id => v.nodes.find(n => n.id === id).wexpr;
    const eOf = (a, b) => v.edges.find(e => e.from === a && e.to === b);
    let title = `<h3 style="margin-top:18px">${compName(k)}${k === G.ent.active && !allView ? ' <span style="text-transform:none;letter-spacing:0;font-weight:400">(shown on the canvas)</span>' : ''}</h3>`;
    if (cur) {
      const cw = st.ent.comps[k].w, cg = { g: st.ent.comps[k].g };
      let tw = Q.ZERO; for (const id of st.ids) tw = Q.add(tw, cw.get(id) || Q.ZERO);
      return title + matrixTables(false, labels,
        ids.map(id => live(id) ? cellTxt(esc(fmt(cw.get(id) || Q.ZERO))) : cellTxt('–', true)).join(''),
        (i, j) => (!live(ids[i]) || !live(ids[j])) ? cellTxt('–', true) : cellTxt(i === j ? '0' : esc(fmt(getg(cg, ids[i], ids[j])))),
        { cls: '', html: esc(fmt(tw)) },
        ids.map(id => { if (!live(id)) return { cls: '', html: '' }; let r = Q.ZERO; for (const q of st.ids) r = Q.add(r, getg(cg, id, q)); return { cls: '', html: esc(fmt(r)) }; }));
    }
    let tot = Q.ZERO; for (const id of ids) tot = Q.add(tot, wOf(id));
    const ts = sumStatus(tot);
    const wCells = ids.map(id => { const w = wOf(id), bad = Q.cmp(w, Q.ZERO) < 0 || Q.cmp(w, Q.ONE) > 0; return `<td><input id="mw-${k}-${id}" data-mwk="${k}:${id}" value="${esc(weightText(w, wxOf(id)))}" class="${bad ? 'bad' : ''}" aria-label="Initial weight of ${esc(labels[ids.indexOf(id)])} in ${compName(k)}" ${dis}></td>`; }).join('');
    const gCell = (i, j) => {
      if (i === j) return `<td><input value="0" class="diag" readonly aria-label="Diagonal entry for ${esc(labels[i])} (always 0)" ${dis}></td>`;
      const e = eOf(ids[i], ids[j]), bad = e && (Q.cmp(e.g, Q.ZERO) < 0 || Q.cmp(e.g, Q.ONE) > 0);
      return `<td><input id="mg-${k}-${ids[i]}-${ids[j]}" data-mgk="${k}:${gKey(ids[i], ids[j])}" value="${e ? esc(weightText(e.g, e.expr)) : '0'}" class="${bad ? 'bad' : ''}" aria-label="Transition from ${esc(labels[i])} to ${esc(labels[j])} in ${compName(k)}" ${dis}></td>`;
    };
    const rs = ids.map(id => { let r = Q.ZERO; for (const e of v.edges) if (e.from === id) r = Q.add(r, e.g); const sst = sumStatus(r); return { cls: sst.cls, html: `${esc(fmt(r))} ${sst.text}` }; });
    return title + matrixTables(true, labels, wCells, gCell, { cls: ts.cls, html: `${esc(fmt(tot))} ${ts.text}` }, rs);
  });
  el.innerHTML = `<h2>Matrix view</h2>
    ${inTest ? `<div class="seg small" role="group" aria-label="Which graph"><button data-action="mx-current" aria-pressed="${cur}">Current graph</button><button data-action="mx-initial" aria-pressed="${!cur}">Initial graph</button></div><p class="small muted">${cur ? `After ${T.step} rejection${T.step === 1 ? '' : 's'}. Each component is updated separately. Rejected hypotheses are shown as a dash.` : 'Switch to Design mode to edit.'}</p>` : `<p class="small muted">Entangled graph: ${G.ent.comps.length} components on the same hypotheses. Edits here and on the canvas stay in sync. Type 0 to remove a transition.</p>`}
    ${cRow}${parts.join('')}`;
}
/* Edits a component's stored weights and transitions; the active component is the live copy on the canvas */
function setCompWeight(k, id, q, expr) {
  if (k === G.ent.active) { const n = nodeById(id); if (n) { n.w = q; n.wexpr = expr || undefined; } return; }
  const cs = G.ent.comps[k]; cs.w[id] = q; cs.wexpr = cs.wexpr || {}; if (expr) cs.wexpr[id] = expr; else delete cs.wexpr[id];
}
function setCompEdge(k, a, b, q, expr) {
  if (k === G.ent.active) { setEdgeWeight(a, b, q, expr); return; }
  const cs = G.ent.comps[k], ex = cs.edges.find(e => e.from === a && e.to === b);
  if (Q.isZero(q) && !expr) { cs.edges = cs.edges.filter(e => e !== ex); return; }
  if (ex) { ex.g = q; ex.expr = expr || undefined; } else cs.edges.push({ from: a, to: b, g: q, bend: null, expr: expr || undefined });
}
function renderMatrixPanel() {
  const el = $('mx-dyn');
  renderDefaultGraph();
  preserveFocus(el, () => {
    if (!G.nodes.length) { el.innerHTML = '<h2>Matrix view</h2><p class="muted">Add hypotheses on the canvas, or import weights and a matrix below.</p>'; return; }
    if (isEntangled(G)) { entSync(G); renderMatrixEntangled(el); return; }
    if (mode === 'test' && T && mxView === 'current') {
      const ids = G.nodes.map(n => n.id), labels = G.nodes.map(n => n.label);
      const live = id => T.st.ids.includes(id);
      /* the dash of a rejected hypothesis in --rej-ink (1.4.25), as in the entangled view */
      const cellTxt = (txt, muted) => `<td style="text-align:center;padding:6px 8px;${muted ? 'color:var(--rej-ink)' : ''}">${txt}</td>`;
      let tw = Q.ZERO; for (const id of T.st.ids) tw = Q.add(tw, T.st.w.get(id));
      el.innerHTML = `<h2>Matrix view</h2>
        <div class="seg small" role="group" aria-label="Which graph"><button data-action="mx-current" aria-pressed="true">Current graph</button><button data-action="mx-initial" aria-pressed="false">Initial graph</button></div>
        <p class="small muted">After ${T.step} rejection${T.step === 1 ? '' : 's'}. Rejected hypotheses are shown as a dash.</p>` +
        matrixTables(false, labels,
          ids.map(id => live(id) ? cellTxt(esc(fmt(T.st.w.get(id)))) : cellTxt('–', true)).join(''),
          (i, j) => (!live(ids[i]) || !live(ids[j])) ? cellTxt('–', true) : cellTxt(i === j ? '0' : esc(fmt(getg({ g: activeG(T.st) }, ids[i], ids[j])))),
          { cls: '', html: esc(fmt(tw)) },
          ids.map(id => { if (!live(id)) return { cls: '', html: '' }; let r = Q.ZERO; for (const k of T.st.ids) r = Q.add(r, getg({ g: activeG(T.st) }, id, k)); return { cls: '', html: esc(fmt(r)) }; }));
      return;
    }
    const dis = mode === 'test' ? 'disabled' : '';
    const tot = weightSum(), ts = sumStatus(tot);
    const locks = !plain && mode === 'design' && OPT.showLocks;
    const lockBtn = (attr, key, on, forced) => `<button class="lock" ${attr}="${key}" aria-pressed="${on || forced}" title="${forced ? 'Fixed at 0: only transitions that already exist are optimised' : on ? 'Locked: keeps this value in the optimisation' : 'Free: multigrain may change this value'}" aria-label="${forced ? 'Fixed at 0' : on ? 'Locked' : 'Free'}" ${forced ? 'disabled' : ''}>${LOCK_SVG[on || forced ? 'closed' : 'open']}</button>`;
    const wCells = G.nodes.map(n => {
      const bad = Q.cmp(n.w, Q.ZERO) < 0 || Q.cmp(n.w, Q.ONE) > 0, on = locks && OPT.lockW.has(n.id);
      return `<td class="${locks ? 'lockcell' : ''}"><input id="mw-${n.id}" data-mw="${n.id}" value="${esc(weightText(n.w, n.wexpr))}" class="${bad ? 'bad' : ''}${on ? ' locked' : ''}" aria-label="Initial weight of ${esc(n.label)}" ${dis}>${locks ? lockBtn('data-lockw', n.id, on, false) : ''}</td>`;
    }).join('');
    const gCell = (i, j) => {
      const a = G.nodes[i], b = G.nodes[j];
      if (i === j) {
        const d = G.diag[a.id] || Q.ZERO;
        return `<td><input id="mg-${a.id}-${b.id}" data-mg="${gKey(a.id, b.id)}" value="${esc(editVal(d))}" class="diag${Q.isZero(d) ? '' : ' bad'}" aria-label="Diagonal entry for ${esc(a.label)} (must be 0)" ${dis}></td>`;
      }
      const e = edgeOf(a.id, b.id);
      const bad = e && (Q.cmp(e.g, Q.ZERO) < 0 || Q.cmp(e.g, Q.ONE) > 0);
      const key = gKey(a.id, b.id), on = locks && OPT.lockG.has(key), forced = locks && !on && OPT.existingOnly && !e && !OPT.freeRows.has(a.id);
      return `<td class="${locks ? 'lockcell' : ''}"><input id="mg-${a.id}-${b.id}" data-mg="${key}" value="${e ? esc(weightText(e.g, e.expr)) : '0'}" class="${bad ? 'bad' : ''}${on || forced ? ' locked' : ''}" aria-label="Transition from ${esc(a.label)} to ${esc(b.label)}" ${dis}>${locks ? lockBtn('data-lockg', key, on, forced) : ''}</td>`;
    };
    const rs = G.nodes.map(n => { const r = rowSum(n.id), st = sumStatus(r); return { cls: st.cls, html: `${esc(fmt(r))} ${st.text}` }; });
    el.innerHTML = `<h2>Matrix view</h2>
      ${mode === 'test' ? '<div class="seg small" role="group" aria-label="Which graph"><button data-action="mx-current" aria-pressed="false">Current graph</button><button data-action="mx-initial" aria-pressed="true">Initial graph</button></div><p class="small muted">Switch to Design mode to edit.</p>' : '<p class="small muted">Edits here and on the canvas stay in sync. Type 0 to remove a transition.</p>'}
      ${!plain && mode === 'design' ? `<label class="chk"><input type="checkbox" id="mx-locks" ${OPT.showLocks ? 'checked' : ''}> Show locks for the optimisation (Optimise tab)</label>${locks ? `<p class="small muted">A closed lock keeps the current value when multigrain optimises the graph. An open lock lets multigrain change it. ${OPT.existingOnly ? 'Missing transitions stay at 0 (set in the Optimise tab).' : ''}</p>` : ''}` : ''}` +
      matrixTables(true, G.nodes.map(n => n.label), wCells, gCell, { cls: ts.cls, html: `${esc(fmt(tot))} ${ts.text}` }, rs);
  });
}
function initMatrixStatic() {
  $('tab-matrix').innerHTML = `<div id="mx-dyn" class="form"></div>
  <details class="more" id="det-default"><summary>Default graph: the procedure as fixed sequences with weights</summary><div class="det-body" id="dg-body"></div></details>
  <details class="more" id="det-import"><summary>Import from R or plain numbers</summary><div class="det-body" id="mx-import">
    <p class="small muted">Paste R code such as <code>c(1/2, 1/2, 0, 0)</code> and <code>matrix(c(...), nrow = 4, byrow = TRUE)</code>, or plain numbers separated by commas or spaces with one matrix row per line. This replaces the current graph (Undo brings it back).</p>
    <label for="imp-w" class="small"><b>Weights</b><textarea class="txt" id="imp-w" rows="2" placeholder="c(1/2, 1/2, 0, 0)"></textarea></label>
    <label for="imp-g" class="small"><b>Transition matrix</b><textarea class="txt" id="imp-g" rows="5" placeholder="matrix(c(0, 1/2, 1/2, 0,&#10;  1/2, 0, 0, 1/2,&#10;  0, 1, 0, 0,&#10;  1, 0, 0, 0), nrow = 4, byrow = TRUE)"></textarea></label>
    <label for="imp-names" class="small"><b>Names</b> <span class="muted">(optional, such as c("H1", "H2", "H3", "H4"))</span><textarea class="txt" id="imp-names" rows="2" autocomplete="off"></textarea></label>
    <div class="row-actions"><button class="btn primary" data-action="import">Build graph</button><button class="btn" data-action="import-current">Fill in the current graph</button></div>
    <div id="imp-msg" aria-live="polite"></div>
    <hr>
    <label for="imp-ent" class="small"><b>Entangled graph from gMCP code</b> <span class="muted">(Maurer and Bretz, 2013)</span><textarea class="txt" id="imp-ent" rows="6" spellcheck="false" placeholder='m1 <- rbind(H1 = c(0, 1), H2 = c(1, 0))&#10;g1 <- new("graphMCP", m = m1, weights = c(1, 0))&#10;g2 <- new("graphMCP", m = m1, weights = c(0, 1))&#10;graph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(1/2, 1/2))'></textarea></label>
    <p class="small muted">Paste the R lines that build the components (rbind, matrix, c) and the final new("entangledMCP", subgraphs = list(...), weights = c(...)). Quoted expressions such as "1-\\epsilon" become symbolic weights.</p>
    <div class="row-actions"><button class="btn primary" data-action="import-ent">Build entangled graph</button></div>
    <div id="imp-ent-msg" aria-live="polite"></div>
    <hr>
    <label for="imp-dg" class="small"><b>Default graph: fixed sequences with weights</b> <span class="muted">(Burman, Sonesson and Guilbaud, 2009)</span><textarea class="txt" id="imp-dg" rows="4" spellcheck="false" placeholder="H1 > H3 > H4 > H2 > H5 : 1/2&#10;H2 > H3 > H5 > H1 > H4 : 1/2"></textarea></label>
    <p class="small muted">One sequence per line, most important hypothesis first, then a colon and its weight (a fraction, decimal or expression such as γ/2). The weights should add up to 1. Each sequence becomes one component graph of an entangled graph, with weight 1 on its first hypothesis and transitions of 1 along the chain (Maurer and Bretz, 2013, section 5.1, p. 1748).</p>
    <div class="row-actions"><button class="btn primary" data-action="import-dg">Build from sequences</button></div>
    <div id="imp-dg-msg" aria-live="polite"></div>
  </div></details>`;
  $('det-default').addEventListener('toggle', () => renderDefaultGraph());
}
/* The default-graph view (Maurer and Bretz, 2013, Appendix A): computed only while its section is
   open, for up to 6 hypotheses */
const DG = { hide: false };
function renderDefaultGraph() {
  const el = $('dg-body'), d = $('det-default');
  if (!el || !d) return;
  if (!d.open) { el.innerHTML = ''; return; }
  preserveFocus(el, () => {
    const m = G.nodes.length;
    if (!m) { el.innerHTML = '<p class="muted">Add hypotheses first.</p>'; return; }
    if (m > 6) { el.innerHTML = `<p class="small muted">The default-graph view is available for up to 6 hypotheses (this graph has ${m}). A graph on m hypotheses can need up to m! sequences.</p>`; return; }
    let dg;
    try { dg = defaultGraphOf(G); } catch (err) { el.innerHTML = `<p class="err-text">✕ ${esc(err.message)}</p>`; return; }
    const thr = Q.parse('1/100');
    const shown = DG.hide ? dg.seqs.filter(s => Q.cmp(s.c, thr) >= 0) : dg.seqs;
    const hidden = dg.seqs.length - shown.length;
    let hiddenW = Q.ZERO; for (const s of dg.seqs) if (Q.cmp(s.c, thr) < 0) hiddenW = Q.add(hiddenW, s.c);
    const small = dg.seqs.filter(s => Q.cmp(s.c, thr) < 0).length;
    const seqText = s => s.order.map(id => nodeById(id).label).join(' > ');
    const view = Object.assign({}, dg, { seqs: shown });
    const hasEps = Object.keys(G.vars || {}).includes('ε');
    const any = dg.seqs.length > 0;
    let h = `<p class="small">${any ? `This procedure equals a default graph of ${dg.seqs.length} fixed sequence${dg.seqs.length === 1 ? '' : 's'}. A hypothesis is tested at α times the sum of the weights of the sequences in which it comes first among the hypotheses not yet rejected (Maurer and Bretz, 2013, section 5.1, p. 1748; the sequences and weights follow the decomposition of Appendix A, pp. 1752-1753).` : 'No sequence has a positive weight: every initial weight is 0.'}${isEntangled(G) ? ' Each component graph is decomposed and weighted by its c (section 5.2, pp. 1749-1750).' : ''}${Object.keys(G.vars || {}).length ? ` Symbolic weights are evaluated with ${Object.keys(G.vars).map(v => `${v} = ${fmt(G.vars[v])}`).join(', ')}.` : ''}</p>`;
    if (small) h += `<label class="small"><input type="checkbox" id="dg-hide" ${DG.hide ? 'checked' : ''}> Hide the ${small} sequence${small === 1 ? '' : 's'} with weight below 1/100 (total ${esc(fmt(hiddenW))})${hasEps ? ', which carry the ε shares: the rest is the ε-free picture of Maurer and Bretz (2013), Fig. 4(a)' : ''}</label>`;
    if (any) {
      h += `<div class="mx-scroll">${defaultGraphSVG(G, view, fmt)}</div>`;
      if (shown.length > 24) h += `<p class="small muted">The picture shows the first 24 of ${shown.length} sequences; the table has them all.</p>`;
      if (dg.seqs.some(s => s.partial)) h += `<p class="small muted">* This sequence ends before every hypothesis. The weight left at its last hypothesis is lost, so the graph is not alpha-exhaustive.</p>`;
      h += `<div class="mx-scroll"><table class="t"><thead><tr><th scope="col">#</th><th scope="col">Sequence</th><th scope="col" class="num">Weight</th><th scope="col" class="num">Level (weight × α)</th></tr></thead><tbody>${shown.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(seqText(s))}${s.partial ? ' *' : ''}</td><td class="num">${esc(fmt(s.c))}</td><td class="num">${esc(fmtNum(Q.toNum(s.c) * G.alpha, 6))}</td></tr>`).join('')}</tbody></table></div>`;
      if (hidden) h += `<p class="small muted">${hidden} sequence${hidden === 1 ? '' : 's'} hidden (total weight ${esc(fmt(hiddenW))}). The shown weights add up to ${esc(fmt(Q.sub(dg.total, hiddenW)))}.</p>`;
      else if (!Q.eq(dg.total, Q.ONE)) h += `<p class="small muted">The weights add up to ${esc(fmt(dg.total))}, so the procedure does not use the full α.</p>`;
      h += `<div class="row-actions"><button class="btn small" data-action="dg-copy">Copy as text</button>${!plain && mode === 'design' ? `<button class="btn small" data-action="dg-make" ${shown.length > 24 ? 'disabled title="At most 24 sequences"' : ''}>Make this an entangled graph of ${shown.length === 1 ? 'this sequence' : `these ${shown.length} sequences`}</button>` : ''}</div>`;
      if (!plain && mode === 'design') h += `<p class="small muted">The entangled graph of fixed sequences has one component graph per sequence (weight 1 on its first hypothesis, transitions of 1 along the chain) with c = the weight, and runs the same test.${hidden ? ' The hidden sequences are left out, so it uses less than the full α.' : ''} Symbolic weights become numbers. The text copies in the format of the "Default graph" import box.</p>`;
    }
    el.innerHTML = h;
  });
}
function defaultGraphText(shown) {
  return shown.map(s => `${s.order.map(id => nodeById(id).label).join(' > ')} : ${Q.isExactShort(s.c) ? Q.exact(s.c) : Q.dec(s.c)}`).join('\n');
}
function doImportDefaultGraph() {
  const msg = $('imp-dg-msg');
  try {
    const parsed = parseDefaultGraph($('imp-dg').value);
    /* nothing is built while a test is running (1.4.33), so nothing is said here; the drawing says to wait */
    if (!loadGraph(defaultGraphJSON(parsed, autoPositions(parsed.names.length, parsed.names), G.alpha))) { msg.innerHTML = ''; return; }
    msg.innerHTML = `<p class="ok-text">✓ Built an entangled graph with ${parsed.names.length} hypotheses and ${parsed.seqs.length} component graph${parsed.seqs.length === 1 ? '' : 's'}, one per sequence.</p>`;
  } catch (err) {
    msg.innerHTML = `<p class="err-text" role="alert">✕ ${esc(err.message)}</p>`;
  }
}
/* places for an imported graph; with labels, long names get room (importPositions in core.js, 1.4.25) */
function autoPositions(m, labels) { return importPositions(m, labels); }
function doImport() {
  const msg = $('imp-msg');
  try {
    const wsrc = $('imp-w').value, gsrc = $('imp-g').value;
    if (!wsrc.trim()) throw new Error('Paste the weight vector first.');
    /* R comments are left out of R code in all three boxes (importText, 1.4.29) */
    const wv = importWeights(wsrc);
    const m = wv.values.length;
    if (!m) throw new Error('No weights found.');
    if (m > 40) throw new Error('That is more than 40 hypotheses. This tool is built for smaller graphs.');
    let rows, notes = [];
    if (gsrc.trim()) ({ rows, notes } = importMatrix(gsrc, m));
    else { rows = Array.from({ length: m }, () => Array(m).fill(Q.ZERO)); notes = ['No matrix given, so no transitions were added.']; }
    let names = wv.names;
    const nsrc = $('imp-names').value;
    if (nsrc.trim()) {
      names = importNames(nsrc);
      if (names.length !== m) throw new Error(`${names.length} names given for ${m} hypotheses.`);
    }
    if (!names) names = wv.values.map((_, i) => 'H' + (i + 1));
    const pos = autoPositions(m, names);
    const o = {
      alpha: G.alpha, note: '',
      nodes: names.map((nm, i) => ({ id: String(i), label: nm || 'H' + (i + 1), weight: Q.exact(wv.values[i]), x: pos[i].x, y: pos[i].y, p: '' })),
      edges: [], diag: []
    };
    rows.forEach((r, i) => r.forEach((v, j) => {
      if (Q.isZero(v)) return;
      if (i === j) o.diag.push({ id: String(i), weight: Q.exact(v) });
      else o.edges.push({ from: String(i), to: String(j), weight: Q.exact(v), bend: null });
    }));
    if (!loadGraph(o)) { msg.innerHTML = ''; return; }
    msg.innerHTML = `<p class="ok-text">✓ Built a graph with ${m} hypotheses. ${esc(notes.join(' '))}</p>`;
  } catch (err) {
    msg.innerHTML = `<p class="err-text" role="alert">✕ ${esc(err.message)}</p>`;
  }
}
function doImportEntangled() {
  const msg = $('imp-ent-msg');
  try {
    if (!$('imp-ent').value.trim()) throw new Error('Paste the gMCP code first.');
    const r = parseEntangledR($('imp-ent').value);
    const diag = r.comps.some(cs => cs.rows.some((row, i) => row[i] !== '0'));
    const pos = autoPositions(r.m, r.names);
    const o = entangledJSON({
      alpha: G.alpha, note: '',
      nodes: r.names.map((nm, i) => [nm || 'H' + (i + 1), pos[i].x, pos[i].y]),
      c: r.c,
      comps: r.comps.map(cs => ({ w: cs.w, edges: cs.rows.flatMap((row, i) => row.map((v, j) => (i !== j && v !== '0' ? [i, j, v] : null)).filter(Boolean)) }))
    });
    if (!loadGraph(o)) { msg.innerHTML = ''; return; }
    msg.innerHTML = `<p class="ok-text">✓ Built an entangled graph with ${r.m} hypotheses and ${r.comps.length} components.${diag ? ' Diagonal entries were ignored (a hypothesis cannot pass weight to itself).' : ''}</p>`;
  } catch (err) {
    msg.innerHTML = `<p class="err-text" role="alert">✕ ${esc(err.message)}</p>`;
  }
}
function openImport() {
  setTab('matrix');
  openDetails.add('det-import');
  $('det-import').open = true;
  $('imp-w').focus();
}

/* ---------- test mode ---------- */
/* Completed p-value runs, kept to show that the order of rejection does not
   change the result. Cleared whenever the graph, alpha or p-values change. */
let orderRuns = [];
let orderSig = '';
function testSig() { return simSig() + '|' + G.nodes.map(n => n.p || '').join(',') + '|' + JSON.stringify(serializeTest(G.test) || '') + groupSig(); }
/* the groups, for the two tests that read them: Simes within groups (1.4.34) and, from 1.7.0, Simes within groups,
   Bonferroni between. Up to 1.4.33 a group changed after a closed test or a power run left the old result as if it
   were for the new groups. */
function groupTest(t = testType()) { return t === 'simes-groups' || t === 'simes-mixture'; }
function groupSig() { return groupTest() ? '|' + JSON.stringify(G.nodes.map(n => n.group || '')) : ''; }
function testType() { return (G.test || defaultTest()).type; }
function isBonf() { return testType() === 'bonferroni'; }
function testCorrAt(i, j) { const a = G.nodes[i].id, b = G.nodes[j].id; const v = G.test.corr[a < b ? a + '|' + b : b + '|' + a]; return v == null ? null : v; }
function testCtx() {
  const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))].map(g => new Set(G.nodes.map((n, i) => (n.group === g ? i : -1)).filter(i => i >= 0)));
  return { upscale: !!G.test.upscale, corrAt: testCorrAt, groups, rand: mulberry32(2011), cache: new Map() };
}
/* 1.4.0: a note when a block of the parametric test's known correlations is singular but valid ('' otherwise) */
function corrSingularNote() {
  if (testType() !== 'parametric') return '';
  let blocks;
  try { blocks = corrBlocks(G.nodes.map((_, i) => i), testCorrAt); } catch (e) { return ''; }
  for (const b of blocks) { const s = corrSingular(b, testCorrAt); if (s) return corrSingularText(s.map(i => G.nodes[i].label)); }
  return '';
}
function corrProblem() {
  if (testType() !== 'parametric') return '';
  if (G.sided === 'two') return 'The parametric test needs one-sided p-values: it assumes that Φ⁻¹(1 − p) is multivariate normal, which does not hold for two-sided p-values (gMCP manual; Bretz et al., 2013, Biometrical Journal 55:266). Switch the p-values to one-sided in the toolbar, or choose another test.';
  let blocks;
  try { blocks = corrBlocks(G.nodes.map((_, i) => i), testCorrAt); } catch (e) { return e.message; }
  for (const b of blocks) { const bad = corrConflict(b, testCorrAt); if (bad) return corrConflictText(bad.map(i => G.nodes[i].label), bad.length === b.length); }
  const known = Object.keys(G.test.corr).length;
  if (!known) return 'No correlations are entered, so the parametric test is the same as Bonferroni. Enter the known correlations below.';
  return '';
}
function newTest() { return { st: stateFromGraph(G), rejected: new Map(), order: [], pending: null, step: 0, log: [], done: false, running: false, history: [], redo: [], message: '', whatIfUsed: false, picked: false }; }
function resetTest() { if (mode === 'test') T = newTest(); }
function setMode(m, silent) {
  /* not while a test is running (1.4.34): up to 1.4.33 the toolbar's Design button worked between the steps of Run test
     and while a closed test was worked out, and the closed test's result was then filed under a changed graph */
  if (testBusy() || m === mode) return;
  closeInline(false); linking = null; overlay.innerHTML = '';
  mode = m;
  if (isEntangled(G)) allView = m === 'test'; else allView = false;
  if (m === 'test') {
    T = newTest(); mxView = 'current'; tplW = null;
    if (sel) sel = null;
    if (activeTab !== 'matrix') setTab('test');
  } else { T = null; manual = false; if (presenting) { presenting = false; document.body.classList.remove('present'); $('presentBar').hidden = true; } }
  if (!silent) renderAll();
  /* the hint text changes with the mode; where the hint is under the toolbar (a phone, a narrow drawing), or the graph has a
     title (1.4.18), refit so the hint does not cover the graph or its title */
  if (autoFit && (placeHint() || G.title)) requestAnimationFrame(fitView);
}
function setWhatIf(on) {
  if (animating || (T && T.running)) return;
  manual = on;
  if (mode !== 'test') setMode('test', true);
  T = newTest();
  renderAll();
}
function pOf(id) { const n = nodeById(id); return n ? parseP(n.p) : null; }
function stopText() {
  const left = T.st.ids.map(id => nodeById(id));
  if (!left.length) return 'Stopped: every hypothesis is rejected.';
  const noP = left.filter(n => parseP(n.p) == null || Number.isNaN(parseP(n.p)));
  let s = `Stopped: no remaining hypothesis has p ≤ its local level. Not rejected: ${left.map(n => n.label).join(', ')}.`;
  if (noP.length) s += ` No valid p-value for ${noP.map(n => n.label).join(', ')}.`;
  return s;
}
function hasErrors() { return V.some(m => m.level === 'error'); }
function recordOrderRun() {
  if (!T || manual || T.whatIfUsed) return;
  if (orderSig !== testSig()) { orderRuns = []; orderSig = testSig(); }
  const key = T.order.join('>');
  if (orderRuns.some(r => r.key === key)) return;
  orderRuns.push({ key, order: T.order.slice(), final: T.order.slice().sort().join(','), how: T.picked ? 'your order' : 'Run test / Step' });
}
async function stepOnce(fast) {
  if (!(T && T.running)) flushChange();
  if (!T || animating || T.done || hasErrors() || manual || !isBonf() || T.closed) return false;
  const c = findCandidate(T.st, pOf, G.alpha);
  if (!c) { T.done = true; T.log.push({ stop: true, text: stopText() }); recordOrderRun(); renderAll(); return false; }
  await doReject(c.id, { p: c.p, level: c.level, how: 'auto' }, fast);
  return true;
}
async function runAllSteps() {
  flushChange();
  if (!isBonf()) { runClosed(); return; }
  if (mode !== 'test') setMode('test');
  if (!T || animating || hasErrors() || manual) return;
  /* runTotal: how many rejections this run will make, for the plain-language "Step 2 of 3" line (1.3.1) */
  T.running = true; T.runTotal = T.step + runProcedure(T.st, pOf, G.alpha).order.length; renderTestPanel();
  /* the clinician view runs at the pace of Step, so the moving shares can be read (1.4.7); the statistician view keeps the fast pace */
  const fast = !plainWords();
  while (T && !T.done && await stepOnce(fast)) await sleep(reduced() ? 0 : 140);
  /* the presentation bar too (1.4.34): Present may have been opened between the steps */
  if (T) { T.running = false; endWait(); renderTestPanel(); updateToolbar(); updatePresentBar(); updateHint(); }
}
let msgTimer = null;
let designMessage = ''; // a transient message shown on the canvas when there is no test in progress
function flashMessage(t) {
  if (T) T.message = t; else designMessage = t;
  updateHint();
  clearTimeout(msgTimer);
  /* the message to wait stays until the test has finished (1.4.33): endWait() takes it away */
  msgTimer = setTimeout(() => { if (T && T.message !== WAIT_TEST) T.message = ''; designMessage = ''; updateHint(); }, 6000);
}
/* A click on a hypothesis in Test mode: reject it if allowed, otherwise say why not */
function tryReject(id) {
  flushChange();
  if (!T || animating || T.running || !T.st.ids.includes(id)) return;
  if (manual) {
    if (T.done) { T.done = false; if (T.log.length && T.log[T.log.length - 1].stop) T.log.pop(); }
    doReject(id, { manual: true }, false);
    return;
  }
  if (hasErrors()) return;
  if (!isBonf()) { flashMessage(`${TEST_TYPES[testType()]} runs as a closed test: press Run test. Step-by-step rejection applies to the Bonferroni test.`); return; }
  const n = nodeById(id), p = parseP(n.p), lvl = Q.toNum(T.st.w.get(id) || Q.ZERO) * G.alpha;
  if (isRejectable(T.st, id, pOf, G.alpha)) { doReject(id, { p, level: lvl, how: 'click' }, false); return; }
  if (p == null || Number.isNaN(p)) flashMessage(`${n.label} has no p-value yet. Enter one in the Test panel, or switch on What if.`);
  else if (plainWords()) flashMessage(lvl === 0 ? `${n.label} cannot be claimed yet: it has no share at the moment. It only gets one when a question that hands its share on to ${n.label} succeeds.` : `${n.label} cannot be claimed yet: its p-value ${fmtNum(p)} is bigger than its share of ${pctWords(lvl)}. See "What would it take?" in the Test panel.`);
  else if (lvl === 0) flashMessage(`${n.label} can't be rejected yet: it has no alpha at the moment (level 0). It only gets some when a hypothesis that passes alpha to it is rejected.`);
  else flashMessage(`${n.label} can't be rejected yet: p = ${fmtNum(p)} is above its current level ${fmtNum(lvl)}. See "What would it take?" in the Test panel.`);
}
function stepBack() {
  if (!T || animating || T.running || !T.history.length) return;
  presentEndShown = false;
  const h = T.history.pop();
  T.redo.push({ id: h.id, info: h.info });
  Object.assign(T, { st: h.st, rejected: h.rejected, order: h.order, step: h.step, done: h.done, whatIfUsed: h.whatIfUsed, picked: h.picked, message: '' });
  T.log = T.log.slice(0, h.logLen);
  renderAll();
}
async function redoStep() {
  flushChange();
  if (!T || animating || T.running || !T.redo.length) return;
  const r = T.redo.pop();
  if (!T.st.ids.includes(r.id)) { T.redo = []; updateToolbar(); return; }
  await doReject(r.id, r.info, false, true);
}
async function doReject(id, info, fast, fromRedo) {
  /* the message to wait (1.4.33) stays until the test has finished */
  animating = true; if (T.message !== WAIT_TEST) T.message = '';
  presentEndShown = false;
  const before = T.st, after = rejectNode(before, id);
  T.history.push({ st: before, rejected: new Map(T.rejected), order: T.order.slice(), step: T.step, logLen: T.log.length, done: T.done, whatIfUsed: T.whatIfUsed, picked: T.picked, id, info });
  if (!fromRedo) T.redo = [];
  /* the presentation bar too (1.4.34), so its Next, Back and Reset are greyed out while the dots move */
  updateToolbar(); updatePresentBar(); renderTestPanel();
  const wj = before.w.get(id) || Q.ZERO;
  T.pending = id; T.flashEdges = null; T.flashNodes = null;
  renderCanvas();
  if (!reduced()) await animateFlow(id, before, wj, fast);
  if (!T) { animating = false; return; }
  T.step += 1;
  T.rejected.set(id, { step: T.step, w: wj, wvec: before.ent ? before.ent.comps.map(cs => cs.w.get(id) || Q.ZERO) : null });
  T.order.push(id);
  if (info.manual) T.whatIfUsed = true;
  if (info.how === 'click') T.picked = true;
  T.pending = null; T.st = after;
  T.flashNodes = new Set(after.ids.filter(l => !Q.eq(after.w.get(l), before.w.get(l))));
  const changed = (b, a) => [...a.keys()].filter(k => !b.get(k) || !Q.eq(b.get(k), a.get(k)));
  T.flashEdges = new Set(changed(before.g, after.g));
  if (before.ent) before.ent.comps.forEach((cs, h) => changed(cs.g, after.ent.comps[h].g).forEach(k => T.flashEdges.add(`${k}#${h}`)));
  const n = nodeById(id);
  const lvl = Q.toNum(wj) * G.alpha;
  /* what each open hypothesis receives: w_j g_jl for one graph; sum over components of c_h w_hj g_hjl for an
     entangled graph (Maurer and Bretz, 2013, Algorithm 1 step 3, p. 1743), listed by component when more than one gives */
  const flows = flowAmounts(before, id);
  const gave = flows.map(f => `+${fmt(f.total)} to ${nodeById(f.to).label}` + (f.parts && f.parts.filter(x => !Q.isZero(x)).length > 1 ? ` (${f.parts.map((x, h) => (Q.isZero(x) ? null : `${compName(h)} +${fmt(x)}`)).filter(Boolean).join(', ')})` : f.parts ? ` (${compName(f.parts.findIndex(x => !Q.isZero(x)))})` : ''));
  let text;
  if (info.manual) {
    const p = parseP(n.p);
    text = `What if: rejected ${n.label} (weight ${fmt(wj)}, level ${fmtNum(lvl)}${p != null && !Number.isNaN(p) ? `, p = ${fmtNum(p)}` : ''}).`;
  } else {
    text = `Rejected ${n.label}${info.how === 'click' ? ' (your choice)' : ''}: p = ${fmtNum(info.p)} ≤ ${fmt(wj)} × ${fmtNum(G.alpha)} = ${fmtNum(info.level)}.`;
  }
  const now = after.ids.length ? 'Weights now: ' + after.ids.map(l => `${nodeById(l).label} ${fmt(after.w.get(l))} (level ${fmtNum(Q.toNum(after.w.get(l)) * G.alpha)})`).join(', ') + '.' : '';
  /* 1.4.37 (C4): the questions claimed before this one, when they had redrawn its arrows (Bretz et al., 2009,
     Algorithm 1 step 3, p. 591), for the clinician view's step text */
  const earlier = T.order.slice(0, -1);
  const redrawn = earlier.length && arrowsRedrawn(stateFromGraph(G), before, id) ? earlier.map(x => nodeById(x).label) : null;
  T.log.push({ text, gave: gave.length ? 'Passed on: ' + gave.join(', ') + '.' : (Q.isZero(wj) ? '' : 'No outgoing arrows, so its weight is not passed on.'), now,
    data: { label: n.label, p: info.p, level: lvl, manual: !!info.manual, wj, gave: flows.map(f => [nodeById(f.to).label, f.total]), now: after.ids.map(l => [nodeById(l).label, Q.toNum(after.w.get(l)) * G.alpha]), ...(redrawn ? { redrawn } : {}) } });
  if (!T.st.ids.length) { T.done = true; T.log.push({ stop: true, text: 'Stopped: every hypothesis is rejected.' }); recordOrderRun(); }
  else if (!manual && !rejectableIds(T.st, pOf, G.alpha).length) { T.done = true; T.log.push({ stop: true, text: stopText() }); recordOrderRun(); }
  animating = false;
  if (!T.running) endWait();
  renderAll();
  if (T) { T.flashNodes = null; T.flashEdges = null; }
}
/* the test has finished: the message to wait goes (1.4.33) */
function endWait() { if (T && T.message === WAIT_TEST) T.message = ''; }
/* Weight that rejecting H_j passes to each open hypothesis: [{to, total, parts}] with parts per component
   (c_h w_hj g_hjl) for an entangled state, or parts = null for one graph */
function flowAmounts(st, j) {
  const out = [];
  for (const l of st.ids) {
    if (l === j) continue;
    if (st.ent) {
      const parts = st.ent.comps.map((cs, h) => Q.mul(st.ent.c[h], Q.mul(cs.w.get(j) || Q.ZERO, cs.g.get(gKey(j, l)) || Q.ZERO)));
      const total = parts.reduce((a, b) => Q.add(a, b), Q.ZERO);
      if (!Q.isZero(total)) out.push({ to: l, total, parts });
    } else {
      const total = Q.mul(st.w.get(j) || Q.ZERO, getg(st, j, l));
      if (!Q.isZero(total)) out.push({ to: l, total, parts: null });
    }
  }
  return out;
}
function animateFlow(j, before, wj, fast) {
  return new Promise(resolve => {
    const ns = 'http://www.w3.org/2000/svg';
    const items = [];
    const add = (sel, amount) => {
      const path = world.querySelector(`[data-flow="${sel}"] .edge-line`);
      if (!path) return;
      const c = document.createElementNS(ns, 'circle'); c.setAttribute('r', '7'); c.setAttribute('class', 'flow-dot'); c.style.opacity = '0';
      /* the clinician view shows the share handed on as a percentage of the allowance, as the step sentence does (1.3.5) */
      const t = document.createElementNS(ns, 'text'); t.setAttribute('class', 'flow-text'); t.textContent = '+' + (plainWords() ? pctWords(Q.toNum(amount) * G.alpha) : fmt(amount)); t.style.opacity = '0';
      overlay.append(c, t);
      items.push({ path, len: path.getTotalLength(), c, t });
    };
    for (const f of flowAmounts(before, j)) {
      /* All view: one dot per component edge with that component's share; one graph shown: the total along its edge */
      if (f.parts && inAllView()) f.parts.forEach((x, h) => { if (!Q.isZero(x)) add(`${j}>${f.to}#${h}`, x); });
      else add(`${j}>${f.to}`, f.total);
    }
    const wait = fast ? 180 : 420, dur = fast ? 520 : 950;
    const t0 = performance.now() + wait;
    if (!items.length) { setTimeout(resolve, wait + (fast ? 120 : 250)); return; }
    function frame(now) {
      const f = Math.max(0, Math.min(1, (now - t0) / dur));
      const ez = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      for (const it of items) {
        const p = it.path.getPointAtLength(ez * it.len);
        it.c.setAttribute('cx', p.x); it.c.setAttribute('cy', p.y);
        it.t.setAttribute('x', p.x + 11); it.t.setAttribute('y', p.y - 10);
        const op = now < t0 ? '0' : '1';
        it.c.style.opacity = op; it.t.style.opacity = op;
      }
      if (f < 1) requestAnimationFrame(frame);
      else setTimeout(() => { overlay.innerHTML = ''; resolve(); }, fast ? 60 : 150);
    }
    requestAnimationFrame(frame);
  });
}
function allPValid() { return G.nodes.length && G.nodes.every(n => { const p = parseP(n.p); return p != null && !Number.isNaN(p); }); }
/* ---------- closed test for Simes and parametric tests ---------- */
async function runClosed() {
  if (ctRunning || animating || hasErrors()) return;
  const prob = corrProblem();
  if (prob && !/same as Bonferroni/.test(prob)) { flashMessage(prob); renderTestPanel(); return; }
  const p = G.nodes.map(n => parseP(n.p));
  if (p.some(x => x == null || Number.isNaN(x))) { flashMessage('Enter a p-value for every hypothesis first: the closed test needs all of them.'); renderTestPanel(); return; }
  if (G.nodes.length > 12) { flashMessage('The closed test is available for up to 12 hypotheses.'); renderTestPanel(); return; }
  if (mode !== 'test') setMode('test', true);
  T = newTest(); T.closed = true;
  /* what the closed test reads: the graph, the p-values, α, the test settings and, for Simes within groups, the groups
     (testSig(), 1.4.34). Its result is kept only if these are the same when the work ends. Up to 1.4.33 it was filed
     under the graph as it was at the end. */
  const run = T, sig0 = testSig(), type0 = testType();
  ctRunning = { done: 0, total: 1 };
  renderAll();
  const t0 = performance.now();
  try {
    const r = await closedTestAsync(floatGraph(G), p, G.alpha, type0, testCtx(), (d, t) => { ctRunning = { done: d, total: t }; const el = $('ctProgress'); if (el) el.textContent = `Working out the closed test: ${Math.round(100 * d / t)}%`; });
    ctRunning = null; endWait();
    if (testSig() !== sig0) { if (T === run) T = newTest(); renderAll(); return; }
    CT = { sig: testSig(), adj: r.adj, subsets: r.subsets, rejected: r.rejected, type: type0, se: r.se, ms: performance.now() - t0 };
    if (!T || !T.closed) { updateToolbar(); updatePresentBar(); updateHint(); return; }
    const rej = G.nodes.filter((n, i) => r.rejected[i]);
    /* the initial graph with the rejected hypotheses greyed out (a closed test has no step-through); an entangled
       graph keeps its components so the All view can draw them */
    const st0 = stateFromGraph(G);
    rej.forEach(n => { T.rejected.set(n.id, { step: 1, w: st0.w.get(n.id) || n.w, wvec: st0.ent ? st0.ent.comps.map(cs => cs.w.get(n.id) || Q.ZERO) : null }); });
    T.st = Object.assign(st0, { ids: G.nodes.filter(n => !T.rejected.has(n.id)).map(n => n.id) });
    T.step = rej.length ? 1 : 0; T.done = true;
    T.log.push({ text: `${TEST_TYPES[testType()]} closed test at α = ${fmtNum(G.alpha)}: rejected ${rej.length ? rej.map(n => n.label).join(', ') : 'nothing'}.`, gave: `Adjusted p-values: ${G.nodes.map((n, i) => `${n.label} ${fmtNum(r.adj[i])}`).join(', ')}.` });
    renderAll();
  } catch (err) {
    ctRunning = null;
    if (T) T.closed = false;
    flashMessage('Closed test failed: ' + err.message);
    renderAll();
  }
}
function closedSection(inTest) {
  const m = G.nodes.length;
  if (!m) return '';
  if (CT && CT.sig === testSig()) {
    const adjRows = G.nodes.map((n, i) => `<tr><th scope="row">${esc(n.label)}</th><td class="num">${fmtNum(parseP(n.p))}</td><td class="num">${fmtNum(CT.adj[i])}</td><td>${CT.rejected[i] ? '<span class="status-cell rej">✓ Rejected</span>' : '✕ Not rejected'}</td></tr>`).join('');
    let h = det('det-adj', 'Adjusted p-values', `<p class="small muted">${TEST_TYPES[CT.type]} closed test. A hypothesis is rejected at level &alpha; exactly when its adjusted p-value is at most &alpha;.${CT.type === 'parametric' ? ` Parametric values for blocks of two to four correlated hypotheses are computed by exact numerical integration of the multivariate normal distribution (Genz, 2004; Genz and Bretz, 2009, section 2.1.2), with no Monte Carlo error. Blocks of five or more use randomised quasi-Monte Carlo integration (Genz and Bretz, 2009; 512 lattice points, 12 random shifts)${CT.se != null ? `; the largest Monte Carlo standard error of an intersection p-value in this run is ${fmtNum(CT.se, 2)}` : ''}.` : ''}</p>
      <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">p</th><th scope="col" class="num">Adjusted p</th><th scope="col">At &alpha; = ${fmtNum(G.alpha)}</th></tr></thead><tbody>${adjRows}</tbody></table>`);
    if (!plain && m <= 8) {
      const lab = mask => G.nodes.filter((_, i) => mask & (1 << i)).map(n => n.label).join(' ∩ ');
      const rows = CT.subsets.slice().sort((a, b) => popcount(b.mask) - popcount(a.mask) || a.mask - b.mask).map(sj => `<tr><td>${esc(lab(sj.mask))}</td><td class="num">${sj.w.map((w, i) => (sj.mask & (1 << i) ? fmtNum(w, 3) : '·')).join(' ')}</td><td class="num">${fmtNum(sj.adjP)}</td><td>${sj.adjP <= G.alpha * (1 + 1e-9) ? '✓' : '✕'}</td></tr>`).join('');
      h += det('det-closure', 'Closed test details', `<p class="small muted">Every intersection hypothesis with its weights (in hypothesis order) and the smallest level at which it is rejected. An elementary hypothesis is rejected when every intersection containing it is rejected.</p>
        <div class="mx-scroll"><table class="t"><thead><tr><th scope="col">Intersection</th><th scope="col" class="num">Weights</th><th scope="col" class="num">Adjusted p</th><th scope="col">At &alpha;</th></tr></thead><tbody>${rows}</tbody></table></div>`, `${CT.subsets.length} intersections`);
    }
    return h;
  }
  return '';
}
/* Warnings for closed tests (Simes, Simes within groups, parametric), shown above the p-value table. */
function closedWarnings() {
  const out = [];
  if (G.nodes.length > 1 && isAlphaExhaustive(G) === false) out.push(`This graph is not &alpha;-exhaustive. With a closed test, a hypothesis can then be rejected even when the hypotheses that pass &alpha; to it are not. The order of testing that the graph shows is not guaranteed.${G.test.upscale ? ' Upscaling the weights also changes the procedure from the one the graph shows.' : ''}`);
  if (G.sided === 'two' && testType() !== 'parametric') out.push('Two-sided p-values: the closed test controls the two-sided error rate, but not a one-sided rate of &alpha;/2 for claims of benefit. For claims of benefit, set the p-values to one-sided in the toolbar and halve &alpha;.');
  let neg = simesNegatives();
  /* Two-sided p-values (1.4.15): the two-sided Simes test of two hypotheses controls the error rate at any correlation
     (Huque, 2016, section 5.2; Lawrence, 2019, p. 1335). So only a Simes test over three or more hypotheses (for Simes
     within groups, a group of three or more) gets a line, and a softer one: no excess has been found for normal statistics. */
  const two = G.sided === 'two';
  if (two) neg = neg.filter(x => (testType() === 'simes' ? G.nodes.length : G.nodes.filter(n => n.group === x.g).length) >= 3);
  if (neg.length) {
    const fmtR = v => String(v).replace('-', '−');
    const allSame = !SIM.useMatrix && neg.length > 1 && neg.every(x => x.where === 'Power tab');
    const what = allSame ? `The Power tab correlation is ${fmtR(neg[0].v)} for every pair.` : `Negative correlation entered: ${neg.slice(0, 3).map(x => `${esc(x.a)} and ${esc(x.b)}, ${fmtR(x.v)} (${x.where})`).join('; ')}${neg.length > 3 ? `; and ${neg.length - 3} more` : ''}.`;
    if (two) out.push(`${what} With two-sided p-values and three or more hypotheses${groupTest() ? ' in a group' : ''}, control under negative correlation is not proved in general. No excess has been found for normal statistics.`);
    else out.push(`${what} The weighted Simes test needs non-negative correlations between the test statistics. With negative correlations it can exceed &alpha; (Samuel-Cahn, 1996; Block, Savits and Wang, 2008, Example 1). Check the values, or use the Bonferroni or parametric test.`);
  }
  return out.map(t => `<p class="warn-line" data-warn="closed"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> ${t}</span></p>`).join('');
}
/* Two-sided p-values with the Bonferroni step-through (1.4.15). The step-through cannot see the direction of an effect, so a
   small p-value in the harmful direction is rejected and its level passed on (Westfall, Bretz and Tobias, 2013, p. 346:
   Directional error rates of closed testing procedures, Statistics in Biopharmaceutical Research 5(4):345-355). */
function twoSidedBonfWarning(pl) {
  const t = pl
    ? 'Both directions: a small p-value can come from an effect in either direction, and the steps cannot tell which. A question counts as a success only if its result favours the treatment. Enter 1 for a question whose result does not, or choose "one direction" in the toolbar.'
    : 'Two-sided p-values: the step-through cannot see the direction of an effect, so it passes on the level of any small p-value, whichever way the effect goes. For claims of benefit, enter 1 for a hypothesis whose estimate does not favour treatment, or set the p-values to one-sided in the toolbar and halve &alpha;.';
  return `<p class="warn-line" data-warn="two-sided"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> ${t}</span></p>`;
}
/* The size of ε (1.8.3): when the Bonferroni test has finished and a rejection depends on ε being 1/1000, a line names the
   hypothesis (epsDecides in core.js). Statistician view only. The last answer is kept, since the panel is drawn often. */
let epsSeen = { sig: '', html: '' };
/* the graph with its symbols, which testSig() and powerSig() leave out: "Replace variables with their values" keeps every
   number, and then there is no ε to speak of */
function epsSig() {
  const o = serializeGraph(G), one = x => [x.nodes.map(n => n.wexpr), x.edges.map(e => [e.from, e.to, e.expr])];
  return JSON.stringify([o.vars, one(o), o.ent && [o.ent.cexpr, o.ent.comps.map(one)]]);
}
/* the boxes under Variables are off in Test mode, so the line sends the user to Design first */
/* what to set: "ε to 1/1000000000". Two ε variables keep their ratio: "ε1 to 1/2000000000 and ε2 to 1/1000000000" (1.8.5) */
const epsSet = to => {
  const by = new Map(); for (const [v, q] of epsAt(G, to)) { const t = epsText(q); by.set(t, [...(by.get(t) || []), esc(v)]); }
  return `${mode === 'test' ? 'switch to Design mode and ' : ''}set ${joinWords([...by].map(([t, vs]) => `${joinWords(vs)} to ${t}`))} under Variables in the Graph tab`;
};
const EPS_STANDS = 'If ε stands for almost nothing, as for families tested in sequence,';
function epsTestLine() {
  const sig = testSig() + '|' + T.order.slice().sort().join(',') + '|' + JSON.stringify(G.nodes.map(n => n.label)) + epsSig();
  if (epsSeen.sig === sig) return epsSeen.html;
  const r = epsDecides(G, pOf, T.order);
  let html = '';
  if (r) {
    const L = r.lost.map(esc), W = r.gained.map(esc), many = a => a.length > 1, is = a => (many(a) ? 'are' : 'is'), itIs = a => (many(a) ? 'they are' : 'it is'), out = [];
    /* with ε in an initial weight or a component weight, nothing is passed on early, so the plain sentence is used */
    const early = L.length && epsOnArrowsOnly(G);
    if (early) out.push(`${joinWords(L)} ${is(L)} rejected only through the small share that ε passes on early. With a smaller ε ${itIs(L)} not rejected.`);
    else if (L.length) out.push(`${joinWords(L)} ${is(L)} rejected, but with a smaller ε ${itIs(L)} not.`);
    if (W.length) out.push(`${joinWords(W)} ${is(W)} not rejected, but with a smaller ε ${itIs(W)}.`);
    out.push(early ? `If ${many(L) ? 'they' : L[0]} should wait for the hypotheses before ${many(L) ? 'them' : 'it'}, ${epsSet(r.to)}.` : `To treat ε as close to 0, ${epsSet(r.to)}.`);
    html = `<p class="warn-line" data-warn="eps"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> ${out.join(' ')}</span></p>`;
  }
  epsSeen = { sig, html };
  return html;
}
/* The same for the Power tab (1.8.3). runSim() tests the first EPS_TRIALS simulated trials again with ε at each of the two
   smaller values and, from 1.8.5, with ε infinitely small (to is null), the last in e.at. The line shows when an infinitely
   small ε moves the power of a hypothesis, or of the success rule, by 0.5 points or more. It gives the largest change with
   the first value in e.at that shows one and has every power within 0.5 points of those for an infinitely small ε. */
function epsPowerLine(R) {
  const e = R.eps;
  if (!e || !e.n || e.sig !== epsSig()) return '';
  const n = R.tally.n, lim = 0.005 * e.n, least = e.at[e.at.length - 1], close = a => a.d.every((x, i) => Math.abs(x - least.d[i]) < lim) && Math.abs(a.s - least.s) < lim;
  const most = a => {
    const all = R.labels.map((l, i) => ({ l, now: R.tally.rej[i], d: a.d[i] }));
    if (e.success) all.push({ l: `Success (${R.successText})`, now: R.tally.custom, d: a.s });
    return all.reduce((x, y) => (Math.abs(y.d) > Math.abs(x.d) ? y : x));
  };
  const moves = a => Math.abs(most(a).d) >= lim;
  if (!moves(least)) return '';
  /* pc: from a count, rounded as in the table above the line */
  const use = e.at.find(a => close(a) && moves(a)), w = most(use), pc = x => (100 * Math.min(n, Math.max(0, x)) / n).toFixed(1) + '%', then = pc(w.now - w.d * n / e.n);
  return `<p class="warn-line" data-warn="eps-power"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> The size of ε changes these powers. ${esc(w.l)} has ${pc(w.now)} now${use.to ? ` and about ${then} with a smaller ε. ${EPS_STANDS} ${epsSet(use.to)}` : `. ${EPS_STANDS} it has about ${then}`}.</span></p>`;
}
/* The graph with ε at each of the smaller values: Bonferroni test only. With many hypotheses, products of many ε at 1e-30
   can fall below the smallest number there is. The Power tab and the Sample size section therefore check a value against
   the graph with ε infinitely small before they name it. */
function epsSmallGraphs() {
  if (!isBonf()) return [];
  return EPS_SMALLER.map(to => ({ to, H: smallEpsGraph(G, to) })).filter(x => x.H).map(x => ({ to: x.to, fg: floatGraph(x.H) }));
}
/* The same for the Sample size section (1.8.4): the number of patients with a smaller ε, from sampleSizeEpsJob(). R.of is
   the run that gave R: a search for other settings, going on now, is not the one that R waits for. */
function epsSampleSizeLine(R) {
  const e = R.eps, on = SS.run === R.of;
  if (!e || R.epsSig !== epsSig() || (on && e.open === 'check')) return '';
  const num = n => n.toLocaleString('en-GB'), now = `It is ${num(R.r.n)} ${R.inp.ratio === 1 ? 'per group' : 'on control'} now`;
  let t;
  if (e.open) t = `The size of ε can change this number. ${now}. ` + (on ? 'The number with a smaller ε is being worked out.' : e.open === 'check' ? 'The check with a smaller ε was stopped. Search again to run it.' : 'The search with a smaller ε was stopped. Search again to see that number.');
  else if (e.to) t = `The size of ε changes this number. ${now}, and ${num(e.n)} with a smaller ε. ${EPS_STANDS} ${epsSet(e.to)} and search again.`;
  else t = `The size of ε changes this number. ${now}. ${EPS_STANDS} ${e.n === null ? `the target is not reached with up to ${num(SS_NMAX)}` : `it is ${num(e.n)}`}.`;
  return `<p class="warn-line" data-warn="eps-ss"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> ${t}</span></p>`;
}
function testTypeSection() {
  const t = G.test, type = t.type;
  const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))];
  let body = `<label for="testType" class="small" style="min-width:0"><b>Test for each intersection hypothesis</b><select class="sel" id="testType" style="max-width:100%">${Object.entries(TEST_TYPES).map(([k, v]) => `<option value="${k}" ${type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  if (type === 'bonferroni') body += '<p class="small muted">Weighted Bonferroni tests: the graph can be run step by step (the shortcut of Bretz et al., 2009). No assumption is made about the correlation between the tests. The p-values only need to be valid (one-sided or two-sided).</p>';
  else if (type === 'simes') body += '<p class="small muted">Weighted Simes test for every intersection (Bretz et al., 2011, section 3.3). It is never less powerful than Bonferroni, and it is guaranteed to control the error rate when the test statistics are positively regression dependent (PRDS), for example one-sided tests with multivariate normal statistics and non-negative correlations (Bretz et al., 2011, section 3.3; Benjamini and Heller, 2007). Under negative dependence it can exceed the level (Samuel-Cahn, 1996; Block, Savits and Wang, 2008, Example 1; Brannath et al., 2009). A weaker form of positive dependence is not always enough: Gou and Tamhane (2018, p. 361) give a positively quadrant dependent example in which the Simes test rejects with probability 0.07375 at α = 0.05. It runs as a closed test, since the closed Simes test is not consonant for more than two hypotheses (Hommel et al., 2007). So there is no step-by-step view. On an equal-weight Holm graph the closed Simes test is Hommel\'s procedure (Hommel, 1988; Bretz et al., 2011, p. 906). Hochberg\'s step-up procedure is not built in. It equals Hommel\'s for two hypotheses and never rejects more (Hochberg, 1988; Dmitrienko, Tamhane and Bretz, 2009, p. 67).</p>';
  else if (type === 'simes-groups') body += `<p class="small muted">Weighted Simes test when every hypothesis of an intersection belongs to the same group, plain weighted Bonferroni otherwise (gMCP's <code>simes.on.subsets.test</code>). This is weaker than Simes within each group with Bonferroni between groups (Bretz et al., 2011, eq. 8), which graphicalMCP uses. The Simes condition then only has to hold within a group. ${groups.length ? `Groups: ${groups.map(esc).join(', ')}.` : 'No groups are set: give each hypothesis a group in its panel.'}</p>`;
  else if (type === 'simes-mixture') body += `<p class="small muted">Weighted Simes test within each group of an intersection, with the groups combined by Bonferroni (Bretz et al., 2011, eq. 8, p. 907). The adjusted p-values follow Lu (2016, eqs. 2 and 3). The Simes condition only has to hold within each group. A hypothesis with no group is tested by Bonferroni. This test never rejects less than Simes within groups, and never more than the weighted Simes test. graphicalMCP runs it with <code>test_groups</code>; gMCP has no such test (Lu, 2016, p. 4041). ${groups.length ? `Groups: ${groups.map(esc).join(', ')}.` : 'No groups are set: give each hypothesis a group in its panel.'}</p>`;
  else {
    const prob = corrProblem();
    body += `<p class="small muted">Weighted parametric test (Xi et al., 2017, section 4.3, eq. 6). Within each block of hypotheses with known correlations, the test uses the multivariate normal distribution of the one-sided test statistics, with a separate constant for each block. Blocks are combined by Bonferroni. On an equally weighted Holm graph whose hypotheses form one block, this is the step-down Dunnett test (Koenig et al., 2025, p. 4). gMCP uses one common constant for all blocks instead (Bretz et al., 2011, eq. 3), so its results can differ slightly. It assumes that Φ⁻¹(1 − p) is multivariate normal under the null with the correlations entered here, so the p-values must be one-sided. Leave a pair blank when its correlation is unknown; known pairs must form complete blocks.</p>
      ${corrHelpSection('det-tcorrhelp')}
      ${prob ? `<p class="${/same as Bonferroni/.test(prob) ? 'small muted' : 'err-text'}">${/same as Bonferroni/.test(prob) ? '' : '✕ '}${esc(prob)}</p>` : ''}
      ${!prob && corrSingularNote() ? `<p class="small muted" data-note="singular">${esc(corrSingularNote())}</p>` : ''}
      <div class="mx-scroll"><table class="mx"><thead><tr><th scope="col"><span class="sr-only">Correlation</span></th>${G.nodes.map(n => `<th scope="col">${esc(n.label)}</th>`).join('')}</tr></thead><tbody>${G.nodes.map((a, i) => `<tr><th scope="row">${esc(a.label)}</th>${G.nodes.map((b, j) => j <= i ? `<td style="text-align:center;color:var(--muted)">${j === i ? '1' : ''}</td>` : `<td><input id="tc-${a.id}-${b.id}" data-tcorr="${a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id}" value="${testCorrAt(i, j) == null ? '' : esc(String(testCorrAt(i, j)))}" placeholder="?" aria-label="Correlation between ${esc(a.label)} and ${esc(b.label)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="row-actions" style="align-items:center"><label class="small" for="tcFill">Fill every pair with</label><input class="txt" id="tcFill" value="0.5" style="width:5em"><button class="btn small" data-action="tc-fill">Fill</button><button class="btn small" data-action="tc-clear">Clear all</button>${G.nodes.length > 1 ? '<button class="btn small" data-action="tc-from-sim">Copy from the power simulation</button>' : ''}</div>`;
  }
  body += `<label class="chk small" style="align-items:flex-start"><input type="checkbox" id="upscaleToggle" ${t.upscale ? 'checked' : ''}> <span>Upscale weights: test each intersection at the full &alpha; even when its weights sum to less than 1 (gMCP's upscale = TRUE; for the parametric test, Xi et al., 2017, section 4.2). Off, each intersection is tested at &alpha; times the sum of its weights (gMCP's default, and what Xi et al., 2017, recommend). On a graph that is not alpha-exhaustive, upscaling changes the procedure and can undo its gatekeeping. It applies only to the closed tests, and has no effect on the step-by-step Bonferroni graph.</span></label>`;
  return det('det-testtype', 'Test type', body, TEST_TYPES[type] + (t.upscale ? ', upscaled' : ''));
}
function orderSection() {
  if (orderSig !== testSig()) { orderRuns = []; orderSig = testSig(); }
  if (!orderRuns.length || manual) return '';
  const lab = id => (nodeById(id) || {}).label || '?';
  let analysis = '';
  if (G.nodes.length <= 14) {
    const r = orderAnalysis(stateFromGraph(G), pOf, G.alpha);
    if (!r.capped) {
      const fin = r.finals.map(f => f.map(lab).sort().join(', ') || 'none');
      analysis = r.finals.length === 1
        ? `<p>With these p-values the hypotheses can be rejected in <b>${r.orders} different order${r.orders === 1n ? '' : 's'}</b>, and ${r.orders === 1n ? 'it ends' : 'every one of them ends'} with the same result: <b>${esc(fin[0])}</b> rejected.</p>`
        : `<p class="err-text">✕ Different orders give different results (${fin.map(esc).join(' / ')}). This should not happen for a valid graph; please report it.</p>`;
    }
  }
  const same = orderRuns.every(r => r.final === orderRuns[0].final);
  return det('det-order', 'Does the order of rejection matter?', `<p class="small">No. Run test and Step choose, at each step, the hypothesis whose p-value is smallest compared with its level, but any order you choose ends with the same rejections (Bretz et al., 2009).</p>
    ${analysis}
    <table class="t"><thead><tr><th scope="col">Order tried</th><th scope="col">Rejected at the end</th></tr></thead><tbody>${orderRuns.map(r => `<tr><td>${r.order.map(lab).map(esc).join(' → ') || 'none'}<br><span class="small muted">${esc(r.how)}</span></td><td>${r.final ? r.final.split(',').map(lab).sort().map(esc).join(', ') : 'none'}</td></tr>`).join('')}</tbody></table>
    ${orderRuns.length > 1 ? `<p class="${same ? 'ok-text' : 'err-text'}">${same ? '✓ Same result every time.' : '✕ The results differ.'}</p>` : ''}
    <div class="row-actions"><button class="btn small" data-action="try-order" ${testBusy() ? 'disabled' : ''}>Try another order</button></div>`, `${orderRuns.length} tried`);
}
/* Plain language rewords the Test tab, the drawing, the hint and presentation mode for the Bonferroni step-through.
   Closed tests (Simes, parametric) keep the statistician's words. With plain off nothing changes from 1.3.0. */
function plainWords() { return plain && isBonf(); }
/* Rejected hypotheses drawn as successes, green with a tick (1.4.21; LaLonde and Nissen, 2025, Fig. 2). The clinician view:
   wherever the drawing says "claimed" (plainWords), so a closed test keeps its grey, as it keeps its words (D3 of 1.3.1).
   The statistician view: the Export tab's tick (Niamh's D5, 25 November), for every rejection. The drawing and every
   picture follow it. */
function showGreen() { return plain ? plainWords() : greenRejected; }
function plainName(id, full) { const n = nodeById(id); if (!n) return '?'; return full && n.desc ? `${n.label} (${n.desc})` : n.label; }
function plainSection() {
  if (!G.nodes.length) return '';
  const inTest = mode === 'test' && T;
  let body = plainGraphText(G, plainName).map(t => `<p>${esc(t)}</p>`).join('');
  /* without descriptions the questions are only H1, H2, ...: say where to name them (1.3.1) */
  if (G.nodes.every(n => !(n.desc || '').trim())) body = '<p class="small muted" data-hint="desc">Tip: give each question a description in the Graph tab, such as "dose 1, main outcome", so this text can name it.</p>' + body;
  if (inTest) {
    const steps = T.log.filter(l => l.data);
    if (steps.length) body += `<p><b>What has happened so far</b></p><ol class="log">${steps.map(l => `<li>${esc(plainStepText(l.data, G.alpha))}</li>`).join('')}</ol>${plainWords() ? '<div class="row-actions"><button class="btn small" data-action="show-sums">Show the sums</button></div>' : ''}`;
    const open = T.st.ids;
    if (T.closed) {
      const name = TEST_TYPES[testType()];
      body += `<p><b>How this was checked</b></p><p>${esc(ctRunning ? 'The closed test is still being worked out.' : `Every combination of questions was checked with the ${name} test, and a question is claimed only when every combination that includes it passes the check. The shares shown are the starting shares; they are not compared with the p-values one question at a time, so the step-by-step picture does not apply here.`)}</p>`;
    } else if (open.length && !(T.done && !open.length)) {
      const lines = open.map(id => {
        const n = nodeById(id), lvl = Q.toNum(T.st.w.get(id) || Q.ZERO) * G.alpha, p = parseP(n.p);
        if (manual) return `${n.label} has a share of ${pctWords(lvl)}.`;
        if (p == null || Number.isNaN(p)) return `${n.label} has a share of ${pctWords(lvl)}; no p-value has been entered for it.`;
        if (isRejectable(T.st, id, pOf, G.alpha)) return `${n.label} can be claimed now: its p-value ${fmtNum(p)} is within its share of ${pctWords(lvl)}.`;
        /* once the test has finished, say what happened, in the past (1.4.37); up to 1.4.36 it still said "cannot be
           claimed yet" and "It could be claimed if" */
        if (T.done) {
          let t = lvl === 0 ? `${n.label} is not claimed: it had no share, so no p-value could be enough.` : `${n.label} is not claimed: its p-value ${fmtNum(p)} is bigger than its share of ${pctWords(lvl)}.`;
          if (open.length <= 11) {
            const r = whatWouldItTake(T.st, id, pOf, G.alpha, 10);
            const who = r.minimal && r.minimal.length ? joinWords(r.minimal[0].set.map(j => nodeById(j).label)) : '';
            if (!r.tooMany && who) t += lvl === 0 ? ` It would have needed ${who} to succeed first.` : ` It would have needed ${who} to succeed first, which would have raised its share to ${pctWords(r.minimal[0].level)}.`;
            else if (!r.tooMany && r.minimal && (lvl === 0 || r.best.set.length)) t += ' No other successes could have raised its share enough.';
          }
          return t;
        }
        let t = lvl === 0 ? `${n.label} has no share yet, so it cannot be claimed whatever its p-value (${fmtNum(p)}).` : `${n.label} cannot be claimed yet: its p-value ${fmtNum(p)} is bigger than its share of ${pctWords(lvl)}.`;
        if (open.length <= 11) {
          const r = whatWouldItTake(T.st, id, pOf, G.alpha, 10);
          if (!r.tooMany && r.minimal && r.minimal.length) t += ` It could be claimed if ${joinWords(r.minimal[0].set.map(j => nodeById(j).label))} ${r.minimal[0].set.length > 1 ? 'succeed' : 'succeeds'} first, which would raise its share to ${pctWords(r.minimal[0].level)}.`;
          else if (!r.tooMany && r.minimal && !r.minimal.length) t += ` No other successes could raise its share enough.`;
        }
        return t;
      });
      body += `<p><b>Where things stand</b></p><ul class="tips">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
    }
    if (T.done || !open.length) {
      /* the labels are escaped (1.4.32; up to 1.4.31 they were written as markup) */
      const rej = G.nodes.filter(n => T.rejected.has(n.id)).map(n => n.label), not = G.nodes.filter(n => !T.rejected.has(n.id)).map(n => n.label);
      body += `<p><b>Result:</b> ${rej.length ? `${joinWords(rej.map(esc))} ${rej.length > 1 ? 'are' : 'is'} claimed as ${rej.length > 1 ? 'successes' : 'a success'}` : 'no question is claimed'}${not.length ? `; ${joinWords(not.map(esc))} ${not.length > 1 ? 'are' : 'is'} not` : ''}.</p>`;
    }
  }
  return `<div class="plain">${body}</div>`;
}
/* The highlight belongs to the test it was shown in (1.4.37). What if, Use p-values, Reset, Run again and an edited
   p-value each start a new test, so an old highlight never comes back when a new test reaches the same step. Up to
   1.4.36 only the step number and the signature were compared, so it came back with a level that no longer applied. */
function witActive() { return !!wit && wit.test === T && wit.sig === testSig() && wit.step === (T ? T.step : -1); }
function witSection() {
  const st = (mode === 'test' && T) ? T.st : stateFromGraph(G);
  if (!st.ids.length || hasErrors()) return '';
  /* labels are escaped here, as everywhere else they reach the page (1.4.32): up to 1.4.31 they were written as markup */
  const lab = id => esc((nodeById(id) || {}).label || '?');
  const list = ids => { const l = ids.map(lab); return l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; };
  const m = st.ids.length;
  /* pl: plain language (1.3.1); every 1.3.0 sentence is kept unchanged in the other branch */
  const pl = plainWords(), pc = x => pctWords(x);
  /* What-if in the clinician view ignores the typed p-values here too (decision D5, 1.3.5): each card gives the share
     now and the most it could ever hold, and nothing about p-values */
  const whatIf = pl && manual && mode === 'test' && !!T;
  const intro = whatIf ? '<p class="small muted">For each question not yet claimed: its share now, and the most it could ever hold. p-values are ignored in What if.</p>'
    : pl ? '<p class="small muted">For each question not yet claimed: its share now, the most it could ever hold, and which other successes would let it be claimed with its p-value.</p>'
    : '<p class="small muted">For each open hypothesis: its level now, the highest level it could reach, and the smallest sets of other rejections that would make it rejectable with its p-value.</p>';
  if (m - 1 > 13) return det('det-wit', 'What would it take?', intro + (pl ? `<p class="small">With ${m} questions still open there are too many combinations to check (more than 8,000 per question). This view works for up to 14 open questions.</p>`
    : `<p class="small">With ${m} hypotheses still open there are too many combinations to check (more than 8,000 per hypothesis). This view works for up to 14 open hypotheses.</p>`));
  if (m - 1 > 10 && !witForce) return det('det-wit', 'What would it take?', intro + `<p class="small">With ${m} ${pl ? 'questions' : 'hypotheses'} still open there are ${(2 ** (m - 1)).toLocaleString('en-GB')} sets to check for each one, which may take a few seconds.</p><div class="row-actions"><button class="btn small" data-action="wit-force">Work it out anyway</button></div>`);
  const final = manual ? null : new Set(runProcedure(st, pOf, G.alpha).order);
  /* the test has finished (1.4.37): the clinician view's cards say "Not claimed" and "could have been", not "yet" */
  const fin = !manual && mode === 'test' && !!T && T.done;
  /* the count beside the heading (1.4.37, C9): "3 not claimed yet", or "3 not claimed" once the test has finished, in the
     clinician view; "3 open" in the other */
  const succeed = set => (set.length > 1 ? 'succeed' : 'succeeds');
  const cards = st.ids.map(id => {
    const r = whatWouldItTake(st, id, whatIf ? () => null : pOf, G.alpha, 13);
    const p = r.p, hasP = p != null && Number.isFinite(p);
    const nowTxt = whatIf ? `share now <b>${pc(r.now.level)}</b>` : pl ? `share now <b>${pc(r.now.level)}</b>${hasP ? `, p-value <b>${fmtNum(p)}</b>` : ', no p-value'}`
      : `level now <b>${fmtNum(r.now.level)}</b>${hasP ? `, p = <b>${fmtNum(p)}</b>` : ', no p-value'}`;
    const bestTxt = pl ? (r.best.set.length === 0 ? 'It already holds the most it can.' : `The most it could ever hold: <b>${pc(r.best.level)}</b>, if ${list(r.best.set)} ${r.best.set.length > 2 ? 'all succeed' : r.best.set.length === 2 ? 'both succeed' : 'succeeds'}.`)
      : r.best.set.length === 0 ? 'It is already at its highest possible level.' : `Highest level it could reach: <b>${fmtNum(r.best.level)}</b>, if ${list(r.best.set)} ${r.best.set.length > 1 ? 'are' : 'is'} rejected.`;
    const showBtn = (set, label, level) => `<button class="btn small" data-action="wit-show" data-target="${id}" data-set="${set.join(',')}" data-level="${level}">${label}</button>`;
    const showWide = pl ? 'Show on the drawing' : 'Show on canvas';
    let body = '';
    if (whatIf) {
      body = `<p class="small">${bestTxt}</p>`;
      if (r.best.set.length) body += `<div class="row-actions">${showBtn(r.best.set, showWide, r.best.level)}</div>`;
    } else if (!hasP) {
      body = pl ? `<p class="small">It would need a p-value no bigger than its share: ${pc(r.now.level)} now${r.best.set.length ? `, or ${pc(r.best.level)} at most` : ''}. ${bestTxt}</p>`
        : `<p class="small">It would need p ≤ ${fmtNum(r.now.level)} now${r.best.set.length ? `, or p ≤ ${fmtNum(r.best.level)} at best` : ''}. ${bestTxt}</p>`;
      if (r.best.set.length) body += `<div class="row-actions">${showBtn(r.best.set, showWide, r.best.level)}</div>`;
    } else if (isRejectable(st, id, pOf, G.alpha)) {
      body = pl ? `<p class="small ok-text">✓ Can be claimed now: its p-value ${fmtNum(p)} is within its share of ${pc(r.now.level)}.</p>`
        : `<p class="small ok-text">✓ Can be rejected now: p = ${fmtNum(p)} ≤ level ${fmtNum(r.now.level)}.</p>`;
    } else if (r.minimal.length) {
      const shown = r.minimal.slice(0, 6);
      const items = shown.map(x => {
        const blocked = final ? x.set.filter(j => !final.has(j)) : [];
        let note = '';
        /* the note is a sentence of its own (1.4.37); up to 1.4.36 it ran on from "which is enough." as "but H1 does not
           succeed with these p-values" */
        if (final) note = pl ? (blocked.length ? `<span class="muted">With these p-values ${list(blocked)} ${blocked.length > 1 ? 'do' : 'does'} not succeed.</span>` : '<span class="ok-text">✓ This happens with these p-values</span>')
          : blocked.length ? `<span class="muted">With these p-values ${list(blocked)} ${blocked.length > 1 ? 'are' : 'is'} not rejected.</span>` : '<span class="ok-text">✓ possible with these p-values</span>';
        return pl ? `<li>${list(x.set)} ${succeed(x.set)} first. Its share then becomes <b>${pc(x.level)}</b>, which is enough. ${note} ${showBtn(x.set, 'Show', x.level)}</li>`
          : `<li>If ${list(x.set)} ${x.set.length > 1 ? 'are' : 'is'} rejected, its level becomes <b>${fmtNum(x.level)}</b>, so p = ${fmtNum(p)} is enough. ${note} ${showBtn(x.set, 'Show', x.level)}</li>`;
      }).join('');
      const more = r.minimal.length - 6;
      const head = !fin ? `Cannot be claimed yet: its p-value ${fmtNum(p)} is bigger than its share of ${pc(r.now.level)}. It could be claimed if:`
        : r.now.level === 0 ? 'Not claimed: it had no share, so no p-value could be enough. It could have been claimed if:'
        : `Not claimed: its p-value ${fmtNum(p)} is bigger than its share of ${pc(r.now.level)}. It could have been claimed if:`;
      body = pl ? `<p class="small">${head}</p><ul class="tips">${items}</ul>${more > 0 ? `<p class="small muted">and ${more} more way${more > 1 ? 's' : ''}.</p>` : ''}`
        : `<p class="small">Not rejectable yet: p = ${fmtNum(p)} is above its level ${fmtNum(r.now.level)}. It becomes rejectable if:</p><ul class="tips">${items}</ul>${r.minimal.length > 6 ? `<p class="small muted">and ${r.minimal.length - 6} more set${r.minimal.length - 6 > 1 ? 's' : ''}.</p>` : ''}`;
      if (final) body += pl ? (final.has(id) ? `<p class="small ok-text">✓ With these p-values this does happen: ${lab(id)} is claimed.</p>` : `<p class="small err-text">✕ With these p-values none of these happens, so ${lab(id)} is not claimed.</p>`)
        : final.has(id) ? `<p class="small ok-text">✓ With these p-values this does happen: ${lab(id)} ends up rejected.</p>` : `<p class="small err-text">✕ With these p-values none of these sets is fully rejected, so ${lab(id)} stays unrejected.</p>`;
    } else {
      body = pl ? `<p class="small">No other successes could raise its share enough for its p-value of ${fmtNum(p)}. ${bestTxt}</p>`
        : `<p class="small">No set of other rejections gets its level up to p = ${fmtNum(p)}. ${bestTxt}${r.best.set.length ? ` It would need p ≤ ${fmtNum(r.best.level)} even then.` : ''}</p>`;
      if (r.best.set.length) body += `<div class="row-actions">${showBtn(r.best.set, showWide, r.best.level)}</div>`;
    }
    return `<div class="wit-card"><p><b>${lab(id)}</b> <span class="small muted">${nowTxt}</span></p>${body}${hasP && !isRejectable(st, id, pOf, G.alpha) && r.minimal.length && r.best.set.length ? `<p class="small muted">${bestTxt}</p>` : ''}</div>`;
  }).join('');
  const hide = witActive() ? '<div class="row-actions"><button class="btn small" data-action="wit-hide">Clear highlight</button></div>' : '';
  return det('det-wit', 'What would it take?', intro + hide + cards + (mode !== 'test' ? (pl ? '<p class="small muted">Shown for the start of the trial. Once testing starts, it follows each step.</p>' : '<p class="small muted">Shown for the initial graph. In Test mode it follows the current step.</p>') : ''), pl ? `${m} not claimed${fin ? '' : ' yet'}` : `${m} open`);
}
/* ---------- 1.5.0: simultaneous confidence intervals for the Bonferroni graph ----------
   Bretz, Maurer, Brannath and Posch (2009), section 3.2, pp. 595-596; Strassburger and Bretz (2008), eq. (10), p. 4919.
   The p-values in the table above decide what is rejected; the estimates and standard errors give the bounds
   (simultaneousBounds in core.js). The inputs are kept as typed: on each hypothesis (est, se, delta) and in G.ci
   (dir 'greater' or 'less', dist 'normal' or 't', df). The bounds are shown once the test has finished. */
const CI_DEFAULT = { dir: 'greater', dist: 'normal', df: '' };
function ciSettings() { return G.ci || CI_DEFAULT; }
/* ciNum (a typed number) is in core.js, as the R exports use it too */
function ciUnavailable() {
  if (isEntangled(G)) return 'Not available for entangled graphs.';
  if (!isBonf()) return 'Available for the Bonferroni test only. Choose it above, under &ldquo;Test for each intersection hypothesis&rdquo;.';
  if (G.sided === 'two') return 'The bounds need one-sided p-values. Set the p-values to one-sided in the toolbar.';
  return '';
}
function ciState() {
  const s = ciSettings(), isT = s.dist === 't', df = ciNum(s.df), dfBad = isT && !(df > 0);
  const inputs = new Map(G.nodes.map(n => [n.id, { est: ciNum(n.est), se: ciNum(n.se), delta: ciNum(n.delta) }]));
  const r = dfBad ? null : simultaneousBounds(G, pOf, G.alpha, inputs, { direction: s.dir, df: isT ? df : null });
  return { s, less: s.dir === 'less', isT, df, dfBad, inputs, r: r && !r.error ? r : null };
}
/* Bounds only once the test has finished with p-values: not part way, not in What if */
function ciShown() { return mode === 'test' && !!T && T.done && !manual && !T.closed; }
function ciBoundText(b) { return b == null ? '' : b === -Infinity ? '−∞' : b === Infinity ? '∞' : fmtNum(b, 4); }
function ciImplied(c, id) { const x = c.r && c.r.rows.get(id); return x && x.implied != null ? x.implied : null; }
/* The results as one table, for Copy (text and Word) */
function ciTable(c) {
  return {
    title: `Simultaneous one-sided ${fmtNum(100 * (1 - G.alpha))}% confidence bounds compatible with the Bonferroni graph (alpha = ${fmtNum(G.alpha)}, ${c.isT ? `t distribution with ${fmtNum(c.df)} degrees of freedom` : 'normal distribution'}; Bretz et al., 2009, section 3.2)`,
    header: ['Hypothesis', 'Estimate', 'SE', 'Null value', 'p-value', 'Implied p-value', 'Result', 'Level', c.less ? 'Upper bound' : 'Lower bound'],
    rows: G.nodes.map(n => {
      const x = c.r.rows.get(n.id) || {}, imp = ciImplied(c, n.id);
      return [n.label, n.est || '', n.se || '', n.delta || '0', n.p || '', imp == null ? '' : fmtNum(imp, 4), c.r.rejected.has(n.id) ? 'Rejected' : 'Not rejected', x.kind && x.kind !== 'rejected' ? fmtNum(x.gamma) : '', ciBoundText(x.bound)];
    })
  };
}
function ciSection(inTest) {
  const title = 'Simultaneous confidence intervals';
  const why = ciUnavailable();
  if (why) return det('det-ci', title, `<p class="small muted">${why}</p>`, isEntangled(G) ? 'not for entangled graphs' : !isBonf() ? 'Bonferroni test only' : 'one-sided p-values only');
  if (hasErrors()) return det('det-ci', title, '<p class="small muted">Fix the errors shown under the canvas first.</p>');
  const c = ciState(), side = c.less ? 'upper' : 'lower', lab = id => esc(nodeById(id).label);
  const list = ids => { const l = ids.map(lab); return !l.length ? 'nothing' : l.length === 1 ? l[0] : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; };
  let h = `<p class="small muted">One-sided simultaneous ${side} confidence bounds that agree with the test&rsquo;s decisions (Bretz et al., 2009, section 3.2, pp. 595-596; Strassburger and Bretz, 2008). The p-values above decide what is rejected. The estimates and standard errors give the bounds. When the p-values are the ones the estimates and standard errors give, the bounds hold together with probability at least 1 &minus; &alpha; = ${fmtNum(100 * (1 - G.alpha))}%. A rejected hypothesis gets its null value as its bound, unless every hypothesis is rejected. A hypothesis not rejected gets its marginal bound at &alpha; times its weight in the final graph.</p>
    <div class="form">
      <label for="ci-dir">Which values favour treatment?<select class="sel" id="ci-dir" style="max-width:none"><option value="greater" ${c.less ? '' : 'selected'}>Larger values (lower bounds)</option><option value="less" ${c.less ? 'selected' : ''}>Smaller values (upper bounds)</option></select></label>
      <label for="ci-dist">Distribution of the test statistics<select class="sel" id="ci-dist" style="max-width:none"><option value="normal" ${c.isT ? '' : 'selected'}>Normal</option><option value="t" ${c.isT ? 'selected' : ''}>t</option></select></label>
      ${c.isT ? `<label for="ci-df">Degrees of freedom <span class="hint">One value for every hypothesis</span><input class="txt${c.dfBad && c.s.df !== '' ? ' bad' : ''}" id="ci-df" value="${esc(c.s.df || '')}" inputmode="decimal" autocomplete="off" style="max-width:8em"></label>` : ''}
    </div>`;
  const bad = [];
  const rows = G.nodes.map(n => {
    const x = c.inputs.get(n.id), estBad = Number.isNaN(x.est), seBad = x.se != null && !(x.se > 0), dBad = Number.isNaN(x.delta);
    if (estBad) bad.push(`${lab(n.id)}: the estimate must be a number.`);
    if (seBad) bad.push(`${lab(n.id)}: the standard error must be a number above 0.`);
    if (dBad) bad.push(`${lab(n.id)}: the null value must be a number.`);
    const imp = ciImplied(c, n.id);
    return `<tr><th scope="row">${esc(n.label)}</th><td><input id="ci-est-${n.id}" data-ci="est" data-id="${n.id}" value="${esc(n.est || '')}" class="${estBad ? 'bad' : ''}" autocomplete="off" aria-label="Estimate for ${esc(n.label)}"></td><td><input id="ci-se-${n.id}" data-ci="se" data-id="${n.id}" value="${esc(n.se || '')}" class="${seBad ? 'bad' : ''}" inputmode="decimal" autocomplete="off" aria-label="Standard error for ${esc(n.label)}"></td><td><input id="ci-delta-${n.id}" data-ci="delta" data-id="${n.id}" value="${esc(n.delta || '')}" class="${dBad ? 'bad' : ''}" autocomplete="off" placeholder="0" aria-label="Null value for ${esc(n.label)}"></td><td class="num">${imp == null ? '' : fmtNum(imp, 4)}</td></tr>`;
  }).join('');
  h += `<div class="mx-scroll"><table class="t" id="ciInputs"><thead><tr><th scope="col">Hyp.</th><th scope="col">Estimate</th><th scope="col">SE</th><th scope="col">Null value</th><th scope="col" class="num">Implied p</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="small muted">Null value: the effect under the null hypothesis, such as 0 or a non-inferiority margin. Blank means 0. Implied p: the one-sided p-value that the estimate and standard error give.</p>`;
  if (c.dfBad && c.s.df !== '') bad.unshift('The degrees of freedom must be a number above 0.');
  else if (c.dfBad) h += '<p class="small muted" data-note="ci-df">Enter the degrees of freedom for the t distribution.</p>';
  if (bad.length) h += `<p class="err-text">${bad.map(t => '✕ ' + t).join('<br>')}</p>`;
  const withImp = G.nodes.filter(n => ciImplied(c, n.id) != null);
  h += `<div class="row-actions"><button class="btn small" data-action="ci-use-p" ${withImp.length ? '' : 'disabled'}>Use these p-values in the test</button></div>`;
  if (c.r && withImp.length) {
    const noP = withImp.filter(n => { const p = parseP(n.p); return p == null || Number.isNaN(p); });
    if (noP.length) h += `<p class="small muted">No p-value entered for ${list(noP.map(n => n.id))}. &ldquo;Use these p-values in the test&rdquo; fills ${noP.length > 1 ? 'them' : 'it'} in from the estimate and standard error.</p>`;
    else {
      const pImp = id => { const v = ciImplied(c, id); return v != null ? v : pOf(id); };
      const rejI = new Set(runProcedure(stateFromGraph(G), pImp, G.alpha).order), rejE = c.r.rejected;
      const order = set => G.nodes.filter(n => set.has(n.id)).map(n => n.id);
      if (rejI.size !== rejE.size || [...rejE].some(id => !rejI.has(id))) h += `<p class="warn-line" data-warn="ci-disagree"><span class="ic" aria-hidden="true">!</span><span><b>Warning:</b> the estimates and standard errors do not agree with the p-values. With the p-values entered, the test rejects ${list(order(rejE))}. With the implied p-values it would reject ${list(order(rejI))}. A bound can then contradict a decision. Check the inputs, or press &ldquo;Use these p-values in the test&rdquo;.</span></p>`;
    }
  }
  let note;
  if (!ciShown()) {
    h += `<p class="small muted" data-note="ci-when">${inTest && manual ? 'What if has no bounds: they need the p-values.' : inTest ? 'The bounds appear when the test has finished.' : 'Run the test, or step through it to the end, to see the bounds.'}</p>`;
  } else if (c.r) {
    const r = c.r, m = G.nodes.length;
    const res = G.nodes.map(n => {
      const x = r.rows.get(n.id) || {};
      return `<tr><th scope="row">${esc(n.label)}</th><td>${r.rejected.has(n.id) ? '<span class="status-cell rej">✓ Rejected</span>' : '✕ Not rejected'}</td><td class="num">${x.kind && x.kind !== 'rejected' ? fmtNum(x.gamma) : ''}</td><td class="num">${ciBoundText(x.bound)}</td></tr>`;
    }).join('');
    h += `<div class="mx-scroll"><table class="t" id="ciTable"><thead><tr><th scope="col">Hyp.</th><th scope="col">Result</th><th scope="col" class="num">Level</th><th scope="col" class="num">${c.less ? 'Upper' : 'Lower'} bound</th></tr></thead><tbody>${res}</tbody></table></div>
      <p class="small muted">Level: the one-sided level of the marginal bound, &alpha; times the hypothesis&rsquo;s weight in the final graph, or in the initial graph when every hypothesis is rejected. A weight of 0 gives no bound (${c.less ? '∞' : '−∞'}).</p>`;
    if (r.all) h += `<p class="small muted" data-note="ci-all">Every hypothesis is rejected, so each bound is the ${c.less ? 'smaller' : 'larger'} of its null value and its marginal bound at &alpha; times its initial weight (Strassburger and Bretz, 2008, p. 4920).</p>`;
    const none = G.nodes.filter(n => (r.rows.get(n.id) || {}).bound == null);
    if (none.length) h += `<p class="small muted">No bound for ${list(none.map(n => n.id))}: enter ${none.length > 1 ? 'their estimates and standard errors' : 'its estimate and standard error'}.</p>`;
    if (G.nodes.length > 1 && isAlphaExhaustive(G) === false) h += `<p class="small muted" data-note="ci-exhaustive">This graph is not &alpha;-exhaustive. For such graphs Guilbaud (2009) can give sharper bounds for rejected hypotheses (Schmidt and Brannath, 2015, Table 2).</p>`;
    if (none.length < m) h += `<div class="row-actions"><button class="btn small" data-action="ci-copy">Copy table</button></div><p class="small muted">Copies the inputs and results as text, and as a table for Word.</p>`;
    if (none.length < m) note = `${m - none.length} of ${m} bound${m === 1 ? '' : 's'}`;
  }
  return det('det-ci', title, h, note);
}
function renderTestPanel() {
  const el = $('tab-test');
  preserveFocus(el, () => {
    const errs = hasErrors();
    const inTest = mode === 'test' && T;
    /* Plain language rewords the Bonferroni step-through only; closed tests keep the statistician's words (1.3.1) */
    const pl = plainWords();
    let h = `<div class="row-actions" style="justify-content:space-between;align-items:center"><h2>Test the graph</h2></div>`;
    if (plain) h += plainSection();
    /* 1.4.37 (C7): name the kind of p-value, as the toolbar's drop-down sets it */
    if (!inTest) h += pl ? `<p class="small muted" data-note="which-p">Enter ${G.sided === 'two' ? 'both-direction' : 'one-direction'} p-values for each question, as set at the top, then press Run test, or step through it yourself. The trial's allowance is ${pctWords(G.alpha)}.</p>`
      : `<p class="small muted">Enter a p-value for each hypothesis, then run the test at &alpha; = ${fmtNum(G.alpha)}${isBonf() ? ', or step through it yourself' : ''}.</p>`;
    if (!isBonf() && plain) h += `<p class="small muted">Test: ${TEST_TYPES[testType()]}. Untick Plain language to change it.</p>`;
    if (!isBonf() && !(inTest && manual)) h += closedWarnings();
    if (isBonf() && G.sided === 'two' && !manual) h += twoSidedBonfWarning(pl);
    if (errs) h += '<div class="blocked" role="alert">✕ Fix the errors shown under the canvas before testing.</div>';
    const busy = animating || (inTest && T.running);
    if (inTest && T.closed) {
      h += ctRunning ? `<p class="progress" id="ctProgress">Working out the closed test…</p>` : '';
    } else if (inTest) {
      h += `<div class="seg" role="group" aria-label="How hypotheses are rejected"><button data-action="mode-p" aria-pressed="${!manual}" ${busy ? 'disabled' : ''}>Use p-values</button><button data-action="mode-whatif" aria-pressed="${manual}" ${busy ? 'disabled' : ''}>What if (no p-values)</button></div>
        <p class="small muted">${touchWords(manual ? (pl ? 'Click any question on the drawing, or press "If it succeeds" below, to see where its share goes. p-values are ignored here.' : 'Click any hypothesis on the canvas, or Reject below, to see where its alpha goes. p-values are ignored.') : pl ? 'Questions outlined in green can be claimed now. Claim them in any order by clicking them, or let Run test choose.' : 'Hypotheses outlined in green can be rejected now. Reject them in any order by clicking them, or let Run test choose.')}</p>`;
    }
    const rejectable = inTest && !manual && !errs && !T.closed && isBonf() ? new Set(rejectableIds(T.st, pOf, G.alpha)) : new Set();
    let long = inTest && manual && pl ? 16 : 0; /* the longest status, in letters; 16 for the button "If it succeeds" */
    const rows = G.nodes.map(n => {
      let w = n.w, status = '';
      if (inTest) {
        const r = T.rejected.get(n.id);
        if (r) { w = r.w; status = pl ? `<span class="status-cell rej">✓ ${manual ? 'Supposed' : 'Claimed'} (step ${r.step})</span>` : `<span class="status-cell rej">✓ Rejected${T.closed ? '' : ` (${r.step})`}</span>`; }
        else if (T.closed) { status = ctRunning ? '<span class="muted">…</span>' : '<span class="status-cell">✕ Not rejected</span>'; }
        else {
          w = T.st.w.get(n.id) || Q.ZERO;
          /* plain language: "If it succeeds", and "Wait…" while a share is moving, so a quick second click is not mistaken for a fault */
          if (manual) status = pl ? `<button class="btn small" data-action="reject" data-id="${n.id}" ${busy ? 'disabled' : ''} aria-label="Suppose ${esc(n.label)} succeeds">${busy ? 'Wait…' : 'If it succeeds'}</button>` : `<button class="btn small" data-action="reject" data-id="${n.id}" ${busy ? 'disabled' : ''}>Reject</button>`;
          else if (rejectable.has(n.id)) status = pl ? `<button class="btn small primary" data-action="reject" data-id="${n.id}" ${busy ? 'disabled' : ''} aria-label="Claim ${esc(n.label)}">Claim</button>` : `<button class="btn small primary" data-action="reject" data-id="${n.id}" ${busy ? 'disabled' : ''} aria-label="Reject ${esc(n.label)}">Reject</button>`;
          else status = T.done ? (pl ? '<span class="status-cell">✕ Not claimed</span>' : '<span class="status-cell">✕ Not rejected</span>') : '<span class="muted">Not yet</span>';
        }
        if (status.includes('status-cell')) long = Math.max(long, status.replace(/<[^>]*>/g, '').length);
      }
      const p = parseP(n.p);
      const bad = Number.isNaN(p);
      const lvl = Q.toNum(w) * G.alpha;
      /* plain language: no weight column, the share as a percentage */
      return `<tr><th scope="row">${esc(n.label)}</th><td><input id="tp-${n.id}" data-p="${n.id}" value="${esc(n.p || '')}" class="${bad ? 'bad' : ''}" inputmode="decimal" autocomplete="off" aria-label="p-value for ${esc(n.label)}" placeholder="p"></td>${pl ? '' : `<td>${esc(fmt(w))}</td>`}<td>${pl ? pctWords(lvl) : fmtNum(lvl)}</td>${inTest ? `<td>${status}</td>` : ''}</tr>`;
    }).join('');
    /* 1.8.4: during a test the table has a status column, so on a phone it needs less space between its columns (t-status in
       head.html). --w is the length of the longest status, such as "✕ Not rejected": the column is that wide where there
       is room. */
    const tCls = inTest ? 't t-status' : 't', last = long ? ` style="--w:${long}"` : '';
    if (G.nodes.length) h += pl ? `<table class="${tCls}"><thead><tr><th scope="col">Question</th><th scope="col">p-value</th><th scope="col">${inTest ? 'Share now' : 'Share at the start'}</th>${inTest ? `<th scope="col"${last}>Result</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`
      : `<table class="${tCls}"><thead><tr><th scope="col">Hyp.</th><th scope="col">p-value</th><th scope="col">${inTest ? 'Weight now' : 'Weight'}</th><th scope="col">${inTest ? 'Level now' : 'Level'}</th>${inTest ? `<th scope="col"${last}>Status</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`;
    const badP = G.nodes.filter(n => Number.isNaN(parseP(n.p)));
    if (badP.length) h += `<p class="err-text">✕ ${badP.map(n => esc(n.label)).join(', ')}: a p-value must be a number between 0 and 1.</p>`;
    const missing = G.nodes.filter(n => parseP(n.p) == null);
    if (!manual && missing.length && missing.length < G.nodes.length) h += `<p class="small muted">No p-value yet for ${missing.map(n => esc(n.label)).join(', ')}; ${missing.length > 1 ? 'they' : 'it'} ${pl ? 'cannot be claimed' : 'will not be rejected'}.</p>`;
    if (isBonf() && !manual) h += pl ? '<p class="small muted">A question is claimed when its p-value is no bigger than its share at the time.</p>' : '<p class="small muted">A hypothesis is rejected when its p-value is at or below its level (Bretz et al., 2009, Algorithm 1, p. 591).</p>';
    if (!inTest) {
      const can = G.nodes.length && !errs && G.nodes.some(n => { const p = parseP(n.p); return p != null && !Number.isNaN(p); });
      h += `<div class="row-actions"><button class="btn primary" data-action="run" ${can ? '' : 'disabled'}>Run test</button>${isBonf() ? `<button class="btn" data-action="enter-test" ${G.nodes.length && !errs ? '' : 'disabled'}>Step through it</button><button class="btn" data-action="mode-whatif" ${G.nodes.length && !errs ? '' : 'disabled'}>What if (no p-values)</button>` : `<button class="btn" data-action="mode-whatif" ${G.nodes.length && !errs ? '' : 'disabled'}>What if (Bonferroni graph)</button>`}</div>`;
      if (!plain) h += testTypeSection();
      if (isBonf()) h += witSection(); else h += closedSection(false);
    } else {
      const done = T.done || !T.st.ids.length;
      if (!T.closed && !manual && !isBonf()) h += `<div class="row-actions"><button class="btn primary" data-action="run" ${busy || errs ? 'disabled' : ''}>Run test</button><button class="btn" data-action="exit-test" ${busy ? 'disabled' : ''}>Back to Design</button></div><p class="small muted">${esc(TEST_TYPES[testType()])} runs as a closed test, so there is no step-by-step rejection. Switch to What if to explore the Bonferroni graph by hand.</p>`;
      else if (T.closed) h += `<div class="row-actions"><button class="btn primary" data-action="run" ${ctRunning ? 'disabled' : ''}>Run again</button><button class="btn" data-action="reset" ${ctRunning ? 'disabled' : ''}>Reset</button><button class="btn" data-action="exit-test" ${ctRunning ? 'disabled' : ''}>Back to Design</button></div>`;
      else h += `<div class="row-actions">
        ${manual ? '' : `<button class="btn primary" data-action="run" ${busy || done || errs ? 'disabled' : ''}>${T.step ? 'Run to the end' : 'Run test'}</button>
        <button class="btn" data-action="step" ${busy || done || errs ? 'disabled' : ''}>Step</button>`}
        <button class="btn" data-action="step-back" ${busy || !T.history.length ? 'disabled' : ''}>Step back</button>
        <button class="btn" data-action="redo-step" ${busy || !T.redo.length ? 'disabled' : ''}>Redo</button>
        <button class="btn" data-action="reset" ${busy ? 'disabled' : ''}>Reset</button>
        <button class="btn" data-action="exit-test" ${busy ? 'disabled' : ''}>Back to Design</button>
      </div>`;
      if (pl && !manual && T.running && T.runTotal) h += `<p class="small muted" role="status" data-progress="run">Running the test: step ${Math.max(1, Math.min(T.runTotal, T.step + (animating ? 1 : 0)))} of ${T.runTotal}.</p>`;
      if (done && !manual && !ctRunning) {
        const rej = G.nodes.filter(n => T.rejected.has(n.id)), not = G.nodes.filter(n => !T.rejected.has(n.id));
        h += pl ? `<div class="result-card" role="status"><b>Result (allowance ${pctWords(G.alpha)})</b>
          <span class="r-ok">✓ Claimed as successes: ${rej.length ? rej.map(n => esc(n.label)).join(', ') : 'none'}</span>
          <span class="r-no">✕ Not claimed: ${not.length ? not.map(n => esc(n.label)).join(', ') : 'none'}</span></div>${not.length ? '<p class="small muted" data-note="not-claimed">Not claimed means this plan cannot count it as a success with these results. It does not show that the treatment has no effect.</p>' : ''}`
          : `<div class="result-card" role="status"><b>Result at &alpha; = ${fmtNum(G.alpha)}</b>
          <span class="r-ok">✓ Rejected: ${rej.length ? rej.map(n => esc(n.label)).join(', ') : 'none'}</span>
          <span class="r-no">✕ Not rejected: ${not.length ? not.map(n => esc(n.label)).join(', ') : 'none'}</span></div>`;
        /* 1.8.3: a rejection that depends on the size of ε */
        if (!plain && isBonf() && !T.closed) h += epsTestLine();
      }
      if (!plain) h += testTypeSection();
      if (T.closed) h += closedSection(true);
      else { if (!plain) h += orderSection(); h += witSection(); }
      /* plain language: the same step log, closed by default, for a statistician sitting beside the clinician */
      if (T.log.length) h += det(pl ? 'det-sums' : 'det-steps', pl ? 'Show the sums (for the statistician)' : 'Step log', `<ol class="log">${T.log.map(l => l.stop ? `<li class="stop">${esc(l.text)}</li>` : `<li>${esc(l.text)}${l.gave ? `<br><span class="small">${esc(l.gave)}</span>` : ''}${l.now ? `<br><span class="muted small">${esc(l.now)}</span>` : ''}</li>`).join('')}</ol>`, `${T.step} step${T.step === 1 ? '' : 's'}`);
      if (!plain) h += det('det-teach', 'Teaching tips', `<p class="small muted">The Matrix tab shows the current weights and transition matrix after each step. Step back and Redo (or Ctrl+Z and Ctrl+Y) move through the steps.</p>`);
    }
    if (!plain) h += det('det-paste', 'Paste all p-values at once', `<p class="small muted">In order (${G.nodes.map(n => esc(n.label)).join(', ')}), as <code>c(0.01, 0.02, ...)</code> or separated by commas or spaces.</p>
      <textarea class="txt" id="pastePs" rows="2" placeholder="c(0.004, 0.009, 0.011, 0.03)" aria-label="p-values for every hypothesis, in order"></textarea>
      <div class="row-actions"><button class="btn small" data-action="paste-p">Fill in p-values</button></div><p id="pasteMsg" class="err-text" hidden></p>`);
    if (!plain && isBonf() && allPValid() && !errs) {
      const adj = adjustedPValues(stateFromGraph(G), id => parseP(nodeById(id).p));
      h += det('det-adj', 'Adjusted p-values', `<p class="small muted">A hypothesis is rejected at level &alpha; exactly when its adjusted p-value is at most &alpha; (Bretz et al., 2009). Some gatekeeping papers print a &ldquo;modified&rdquo; adjusted p-value that is valid only at the stated &alpha; (Dmitrienko and Tamhane, 2007, p. 175).</p>
        <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">p</th><th scope="col" class="num">Adjusted p</th><th scope="col">At &alpha; = ${fmtNum(G.alpha)}</th></tr></thead><tbody>${G.nodes.map(n => { const a = adj.get(n.id); return `<tr><th scope="row">${esc(n.label)}</th><td class="num">${fmtNum(parseP(n.p))}</td><td class="num">${fmtNum(a)}</td><td>${a <= G.alpha * (1 + 1e-12) ? '<span class="status-cell rej">✓ Rejected</span>' : '✕ Not rejected'}</td></tr>`; }).join('')}</tbody></table>`);
    }
    /* 1.5.0: simultaneous confidence intervals, statistician view only */
    if (!plain && G.nodes.length) h += ciSection(inTest);
    const was = holdTest();
    el.innerHTML = h;
    fitTestTable(was);
  });
}
/* The Test tab's tables must fit the panel (1.8.5). Up to 1.8.4 a long name or a long level pushed the end of the Status column
   past the edge, where it was cut off. That table, and the one with the adjusted p-values, now get the closer columns of a
   phone (t-tight in head.html) and, if that is not enough, each name goes on a line of its own (t-stack). In the table of
   orders a long order goes on to the next line (t-wrap, t-any). A table that fits keeps its look.
   holdTest() comes first. A table can be lower for a moment, while its panel is written again or it is measured, and Safari
   then moves the panel, or on a phone the page. So the panel keeps its height until the tables fit, and was says where the
   panel and the page were scrolled to. */
function holdTest() {
  const el = $('tab-test'); el.style.minHeight = getComputedStyle(el).height;
  return [el, document.scrollingElement].map(x => [x, x.scrollTop]);
}
function fitTestTable(was = holdTest()) {
  const el = $('tab-test'), inner = x => x.getBoundingClientRect().left + x.clientLeft;
  /* too wide: past the edge of the panel or of the folding section. With t-tight: past the end of the text there, so that no
     word sits against the edge. Both have as much room on the right as on the left. */
  const wide = (t, look) => t.rows[0].lastElementChild.getBoundingClientRect().right > 2 * inner(el) + el.clientWidth - inner(look === 't-stack' ? t : t.closest('details') || el) + 0.5;
  if (el.clientWidth) for (const [q, looks] of [['table.t-status', ['t-tight', 't-stack']], ['#det-adj table.t', ['t-tight', 't-stack']], ['#det-order table.t', ['t-wrap', 't-any']]]) { /* clientWidth is 0 when hidden */
    const t = el.querySelector(q); if (!t) continue;
    t.classList.remove(...looks); for (const c of looks) { if (!wide(t, c)) break; t.classList.add(c); }
    /* rows laid out as a grid are no table to some screen readers, unless each part says what it is */
    if (t.classList.contains('t-stack')) for (const [k, r] of [['table', 'table'], ['thead, tbody', 'rowgroup'], ['tr', 'row'], ['thead th', 'columnheader'], ['tbody th', 'rowheader'], ['td', 'cell']]) [t, ...t.querySelectorAll('*')].filter(x => x.matches(k)).forEach(x => x.setAttribute('role', r));
  }
  el.style.minHeight = '';
  for (const [x, y] of was) if (x.scrollTop !== y) x.scrollTop = y;
}
new ResizeObserver(() => requestAnimationFrame(() => fitTestTable())).observe($('tab-test')); /* another width, or shown again */

/* ---------- power tab ---------- */
function simPower(id) { return SIM.power[id] != null ? SIM.power[id] : '80'; }
/* Everything a power result depends on: graph, alpha, test settings, marginal powers, correlations and the success rule */
function powerSig() { return simSig() + testType() + G.test.upscale + JSON.stringify(serializeTest(G.test) || '') + groupSig() + JSON.stringify([G.nodes.map(n => simPower(n.id)), SIM.rho, SIM.useMatrix, SIM.useMatrix ? G.nodes.map(a => G.nodes.map(b => corrOf(a.id, b.id))) : null, SIM.success, SIM.n, optGainText()]); }
function simSig() {
  if (isEntangled(G)) { const o = serializeGraph(G); return JSON.stringify({ a: G.alpha, ids: G.nodes.map(n => n.id), c: o.ent.c, k: o.ent.comps.map(cs => [cs.nodes.map(n => n.weight), cs.edges.map(e => [e.from, e.to, e.weight])]) }); }
  return JSON.stringify({ a: G.alpha, n: G.nodes.map(n => [n.id, Q.exact(n.w)]), e: G.edges.map(e => [e.from, e.to, Q.exact(e.g)]) });
}
const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
/* 1.4.0: a note when the Power tab correlations are singular but valid ('' otherwise) */
function simCorrSingularNote() {
  const m = G.nodes.length;
  if (m < 3) return '';
  const ids = G.nodes.map(n => n.id), val = (i, j) => Number(corrOf(ids[i], ids[j]));
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) { const v = val(i, j); if (!(v >= -1 && v <= 1)) return ''; }
  const s = corrSingular(ids.map((_, i) => i), (i, j) => Math.min(val(i, j), 0.999999));
  return s ? corrSingularText(s.map(i => G.nodes[i].label)) : '';
}
/* Live check of the Power tab correlations: '' when they are usable */
function simCorrProblem() {
  const m = G.nodes.length;
  if (m < 2) return '';
  const ids = G.nodes.map(n => n.id), val = (i, j) => Number(corrOf(ids[i], ids[j]));
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) { const v = val(i, j); if (!(v >= -1 && v <= 1)) return 'Correlations must be numbers between −1 and 1.'; }
  const bad = corrConflict(ids.map((_, i) => i), (i, j) => Math.min(val(i, j), 0.999999));
  return bad ? corrConflictText(bad.map(i => G.nodes[i].label), bad.length === m) : '';
}
/* Negative correlations that matter for a Simes test: from the Power tab and from the Test tab matrix. For Simes within groups,
   and from 1.7.0 for Simes within groups, Bonferroni between, only pairs in the same group: both use the Simes test only
   within a group (Bretz et al., 2011, p. 907, needs positive regression dependence only within each set). */
function simesNegatives() {
  const t = testType();
  if (t !== 'simes' && !groupTest(t)) return [];
  const out = [], seen = new Set();
  const counts = (a, b) => t === 'simes' || (a.group && a.group === b.group);
  G.nodes.forEach((a, i) => G.nodes.forEach((b, j) => {
    if (j <= i || !counts(a, b)) return;
    const k = pairKey(a.id, b.id);
    const v = Number(corrOf(a.id, b.id)), u = G.test.corr[k];
    if (v < 0 && !seen.has(k)) { seen.add(k); out.push({ a: a.label, b: b.label, g: a.group, v, where: 'Power tab' }); }
    else if (u != null && u < 0 && !seen.has(k)) { seen.add(k); out.push({ a: a.label, b: b.label, g: a.group, v: u, where: 'Test tab' }); }
  }));
  return out;
}
function corrOf(a, b) {
  if (SIM.useMatrix && SIM.corr[pairKey(a, b)] != null) return SIM.corr[pairKey(a, b)];
  return SIM.rho;
}
/* The power-alone table, the correlation box and the pair-by-pair table. Shared by the Power and Optimise tabs
   (same values, editable in either); pre keeps the element ids apart ('' in the Power tab, 'opt-' in the Optimise tab). */
function simInputsHTML(pre) {
  const za = qnorm(1 - G.alpha), m = G.nodes.length;
  const rows = G.nodes.map(n => {
    const v = simPower(n.id), x = Number(v);
    const ok = x > 0 && x < 100;
    return `<tr><th scope="row">${esc(n.label)}</th><td><input id="${pre}sp-${n.id}" data-pw="${n.id}" value="${esc(v)}" inputmode="decimal" class="${ok ? '' : 'bad'}" aria-label="Power of ${esc(n.label)} alone, percent"></td><td class="num">${ok ? (za + qnorm(x / 100)).toFixed(2) : ''}</td></tr>`;
  }).join('');
  const corrBad = (a, b) => { const v = Number(corrOf(a, b)); return !(v >= -1 && v <= 1); };
  const corrTable = `<label class="chk"><input type="checkbox" id="${pre}sim-usematrix" data-usematrix="1" ${SIM.useMatrix ? 'checked' : ''}> Use the values below instead</label>
    <div class="mx-scroll"><table class="mx"><thead><tr><th scope="col"><span class="sr-only">Correlation</span></th>${G.nodes.map(n => `<th scope="col">${esc(n.label)}</th>`).join('')}</tr></thead><tbody>${G.nodes.map((a, i) => `<tr><th scope="row">${esc(a.label)}</th>${G.nodes.map((b, j) => j <= i ? `<td style="text-align:center;color:var(--muted)">${j === i ? '1' : ''}</td>` : `<td><input id="${pre}sc-${a.id}-${b.id}" data-corr="${pairKey(a.id, b.id)}" value="${esc(String(corrOf(a.id, b.id)))}" class="${SIM.useMatrix && corrBad(a.id, b.id) ? 'bad' : ''}" aria-label="Correlation between ${esc(a.label)} and ${esc(b.label)}" ${SIM.useMatrix ? '' : 'disabled'}></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `<table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col">Power alone (%)</th><th scope="col" class="num">Mean z</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="form"><label for="${pre}sim-rho">Correlation between test statistics <span class="hint">The same value for every pair, between &minus;1 and 1</span><input class="txt" id="${pre}sim-rho" data-rho="1" value="${esc(String(SIM.rho))}" inputmode="decimal" style="max-width:8em" ${SIM.useMatrix ? 'disabled' : ''}></label></div>
      ${corrHelpSection(pre + 'det-corrhelp')}
      ${m > 1 ? det(pre + 'det-corr', 'Set each pair separately', corrTable) : ''}
      ${!SIM.error && simCorrProblem() ? `<p class="err-text" id="${pre}simCorrMsg">✕ ${esc(simCorrProblem())}</p>` : ''}
      ${!SIM.error && !simCorrProblem() && simCorrSingularNote() ? `<p class="small muted" data-note="singular">${esc(simCorrSingularNote())}</p>` : ''}`;
}
/* A change in one of the shared inputs, from either tab. Returns true when it was one of them. */
function simInputChange(t) {
  if (t.dataset.pw) SIM.power[t.dataset.pw] = t.value.trim();
  else if (t.dataset.rho) { SIM.rho = t.value.trim(); SIM.error = ''; }
  else if (t.dataset.usematrix) SIM.useMatrix = t.checked;
  else if (t.dataset.corr) { SIM.corr[t.dataset.corr] = t.value.trim(); SIM.error = ''; }
  else return false;
  whenReleased(() => { renderPowerPanel(); renderOptimisePanel(); });
  return true;
}
/* The simulation inputs as numbers: {pw, Rm, L, mean, capped}, or {error} */
function simInputsCheck() {
  const pw = G.nodes.map(n => Number(simPower(n.id)));
  if (pw.some(x => !(x > 0 && x < 100))) return { error: 'Each power must be a percentage between 0 and 100, such as 80.' };
  const c = simCorrCheck();
  if (c.error) return c;
  const za = qnorm(1 - G.alpha);
  return { pw, Rm: c.Rm, L: c.L, mean: pw.map(x => za + qnorm(x / 100)), capped: c.capped };
}
/* The Power tab's correlations as a matrix and its Cholesky factor: {Rm, L, capped}, or {error}. Shared by the power
   simulation and, from 1.6.0, the sample size search. */
function simCorrCheck() {
  const m = G.nodes.length;
  const Rm = new Float64Array(m * m);
  let capped = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const v = i === j ? 1 : Number(corrOf(G.nodes[i].id, G.nodes[j].id));
    if (!(v >= -1 && v <= 1)) return { error: 'Correlations must be numbers between −1 and 1.' };
    Rm[i * m + j] = i === j ? 1 : Math.min(v, 0.999999);
    if (i < j && v > 0.999999) capped++;
  }
  const L = cholesky(Rm, m, true);
  if (!L) return { error: 'Those correlations cannot all hold at once (the matrix is not positive semi-definite). Try values closer to 0. If one statistic is meant to be an exact combination of the others, as for a full population, a subgroup and its complement, enter the correlations to at least six decimal places.' };
  return { Rm, L, capped };
}
function renderPowerPanel() {
  const el = $('tab-power');
  preserveFocus(el, () => {
    if (!G.nodes.length) { el.innerHTML = '<h2>Power</h2><p class="muted">Add hypotheses first.</p>'; return; }
    const m = G.nodes.length, inp = simInputsHTML('');
    const succ = `<p class="small muted">Count a trial as a success when</p>
      <div class="row-actions"><label class="chk"><input type="radio" name="sim-rule" value="any" ${SIM.success.rule === 'any' ? 'checked' : ''}> any</label><label class="chk"><input type="radio" name="sim-rule" value="all" ${SIM.success.rule === 'all' ? 'checked' : ''}> all</label><span class="small muted" style="align-self:center">of these are rejected:</span></div>
      <div class="row-actions">${G.nodes.map(n => `<label class="chk"><input type="checkbox" data-succ="${n.id}" ${SIM.success.ids.includes(n.id) ? 'checked' : ''}> ${esc(n.label)}</label>`).join('')}</div>`;
    /* the Define success summary escapes the labels (1.4.32; up to 1.4.31 they were written as markup) */
    let h = `<h2>Power by simulation</h2>
      <p class="small muted">How often does the graph reject each hypothesis? Set the power each test would have on its own at the full &alpha;, and how correlated the test statistics are. The mean of each z statistic is then &Phi;&#8315;&sup1;(1 &minus; &alpha;) + &Phi;&#8315;&sup1;(power), with the trial\'s one-sided &alpha; (Xi and Chen, 2024, eq. 2). Power alone is the unadjusted power at the full &alpha;. Some papers call the power inside the procedure "marginal power"; that is the Power column in the results here. Enter a true null hypothesis as 100&alpha; (2.5 for &alpha; = 0.025). The simulation uses z-tests, so for a small trial analysed with t-tests the figures read a little high. One-sided z-tests, initial graph, &alpha; = ${fmtNum(G.alpha)}, ${esc(TEST_TYPES[testType()])} test (set in the Test tab).${G.sided === 'two' ? ' The p-values are set to two-sided in the toolbar, but the simulation is one-sided: read its &alpha; as a one-sided level.' : ''}</p>
      ${inp}
      ${det('det-success', 'Define success', succ, SIM.success.ids.length ? `${SIM.success.rule} of ${SIM.success.ids.map(id => (nodeById(id) || {}).label).filter(Boolean).map(esc).join(', ')}` : '')}
      <div class="row-actions" style="align-items:center"><label for="sim-n" class="small">Simulations</label><select class="sel" id="sim-n">${[2000, 10000, 100000].map(v => `<option value="${v}" ${SIM.n === v ? 'selected' : ''}>${v.toLocaleString('en-GB')}</option>`).join('')}</select>
      <button class="btn primary" data-action="sim-run" ${SIM.running || hasErrors() ? 'disabled' : ''}>${SIM.running ? 'Running…' : 'Run simulation'}</button></div>
      <div id="simProgress" class="progress">${SIM.running ? `${Math.round(100 * SIM.running.done / SIM.running.total)}% done` : ''}</div>`;
    if (hasErrors()) h += '<div class="blocked">✕ Fix the errors shown under the canvas first.</div>';
    if (SIM.error) h += `<p class="err-text" role="alert">✕ ${esc(SIM.error)}</p>`;
    const R = SIM.result;
    if (R) {
      const t = R.tally, n = t.n;
      const pct = x => (100 * x / n).toFixed(1) + '%';
      const se = x => { const p = x / n; return (100 * Math.sqrt(p * (1 - p) / n)).toFixed(1); };
      if (R.sig !== powerSig()) h += '<div class="stale">! The graph, &alpha;, test or simulation settings have changed since this run. Run it again to update.</div>';
      h += `<h3>Results (${n.toLocaleString('en-GB')} simulated trials)</h3>
        <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">Power</th><th scope="col" class="num">&plusmn; 1 SE</th><th scope="col" class="num">Alone</th></tr></thead><tbody>${R.labels.map((l, i) => `<tr><th scope="row">${esc(l)}</th><td class="num"><b>${pct(t.rej[i])}</b></td><td class="num muted">${se(t.rej[i])}</td><td class="num muted">${R.pw[i]}%</td></tr>`).join('')}</tbody></table>
        <dl class="facts"><dt>At least one rejected</dt><dd><b>${pct(t.any)}</b></dd><dt>All rejected</dt><dd>${pct(t.all)}</dd><dt>Expected number rejected</dt><dd>${(t.total / n).toFixed(2)}</dd>${R.successText ? `<dt>Success (${esc(R.successText)})</dt><dd><b>${pct(t.custom)}</b></dd>` : ''}${R.gainText ? `<dt>Expected gain</dt><dd><b>${gainMeanText(t.gain, t.gain2, n)}</b> <span class="small muted">gain function from the Optimise tab</span></dd>` : ''}</dl>
        ${R.sig === powerSig() ? epsPowerLine(R) : ''}
        <p class="small muted">Test: ${esc(R.testNote || 'Bonferroni')}. Correlation: ${esc(R.corrText)}. Seed 2009, so the same settings give the same numbers.</p>
        <div class="row-actions"><button class="btn small" data-action="sim-keep">Keep for comparison</button></div>`;
    }
    if (SIM.runs.length) {
      const labels = [...new Set(SIM.runs.flatMap(r => r.labels))];
      h += det('det-runs', 'Compare runs', `<p class="small muted">Change the graph, run again and keep each result to compare designs side by side. ${touchWords('Click a name to rename it.')}</p>
        <div class="mx-scroll"><table class="t"><thead><tr><th scope="col">Run</th>${labels.map(l => `<th scope="col" class="num">${esc(l)}</th>`).join('')}<th scope="col" class="num">Any</th><th scope="col" class="num">All</th><th scope="col" class="num">Success</th></tr></thead><tbody>${SIM.runs.map((r, k) => `<tr><td><input id="rn-${k}" data-runname="${k}" value="${esc(r.name)}" aria-label="Run name" style="min-width:6em"></td>${labels.map(l => { const i = r.labels.indexOf(l); return `<td class="num">${i < 0 ? '–' : r.power[i]}</td>`; }).join('')}<td class="num">${r.any}</td><td class="num">${r.all}</td><td class="num">${r.custom || '–'}</td></tr>`).join('')}</tbody></table></div>
        <div class="row-actions"><button class="btn small" data-action="sim-clear">Clear comparison</button></div>`, `${SIM.runs.length} kept`);
    }
    /* 1.6.0: the sample size section, closed by default */
    h += det('det-ss', 'Sample size', ssSectionHTML(), ssNote());
    h += det('det-simr', `Check it in R with ${isEntangled(G) ? 'gMCP' : 'graphicalMCP'}`, `<pre class="code" id="simRCode">${esc(powerRCode())}</pre><div class="row-actions"><button class="btn small" data-action="sim-copy-r">Copy</button></div><p class="small muted">Check the argument names with <code>?graph_calculate_power</code> for your installed version.</p>`);
    el.innerHTML = h;
  });
}
function powerRCode() {
  const m = G.nodes.length;
  const rows = G.nodes.map(a => '    ' + G.nodes.map(b => (a.id === b.id ? '1' : String(Number(corrOf(a.id, b.id))))).join(', ')).join(',\n');
  /* 1.4.10: the success rule ("Define success") as a named R function of one simulated trial's rejections, in the
     order of the graph: graphicalMCP's sim_success and gMCP's f take a list of these */
  const ids = G.nodes.map(n => n.id), sIdx = SIM.success.ids.map(id => ids.indexOf(id)).filter(i => i >= 0);
  let sName = '', sFn = '';
  if (sIdx.length) {
    const rule = SIM.success.rule === 'all' ? 'all' : 'any';
    sName = `${rule} of ${sIdx.map(i => G.nodes[i].label).join(', ')}`;
    sFn = `list(${rStr(sName)} = function(x) ${rule}(x[${sIdx.length > 1 ? `c(${sIdx.map(i => i + 1).join(', ')})` : String(sIdx[0] + 1)}]))`;
  }
  if (isEntangled(G)) {
    /* gMCP's calcPower (graphicalMCP has no entangled graph): z ~ N(mean, corr.sim), p = 1 - pnorm(z), tested with the
       Bonferroni shortcut of graphTest(); for an entangled graph alpha is the vector of partial levels alpha * c. */
    const base = exportGMCP(G).split('\ngraph\n')[0];
    const mean = G.nodes.map(n => fmtNum(qnorm(1 - G.alpha) + qnorm(Number(simPower(n.id)) / 100), 6)).join(', ');
    /* 1.4.10: say so when the Power tab is simulating a closed test, since these are Bonferroni numbers */
    const closedNote = isBonf() ? '' : `# The Power tab is using the ${{ simes: 'weighted Simes', 'simes-groups': 'Simes within groups', 'simes-mixture': 'Simes within groups, Bonferroni between', parametric: 'parametric' }[testType()]} closed test, so its numbers can be higher than these.\n`;
    const gSucc = sFn ? `\n# Success as defined in the Power tab: ${sName}. Each function in f gets one simulated\n# trial's results (1 for a rejected hypothesis, in the order of the graph).\n` : '';
    return `${base}\n\n# Bonferroni power with gMCP's calcPower(): z ~ N(mean, corr.sim) and p = 1 - pnorm(z), one-sided.\n# mean = qnorm(1 - alpha) + qnorm(power) gives each hypothesis its marginal power at level alpha.\n# gMCP rejects when p < level (strict); the Sketchpad uses p <= level. The closed tests of the Sketchpad\n# (Simes, parametric) have no calcPower() equivalent for an entangled graph.\n${closedNote}${gSucc}set.seed(2009)\ncalcPower(weights = getWeights(graph), alpha = ${fmtNum(G.alpha, 12)} * graph@weights, G = getMatrices(graph),\n  mean = c(${mean}),\n  corr.sim = matrix(c(\n${rows}\n  ), nrow = ${m}, byrow = TRUE),\n  n.sim = 1e5${sFn ? `,\n  f = ${sFn}` : ''})\n`;
  }
  const base = exportGraphicalMCP(G).split('\ngraph\n')[0];
  const pm = G.nodes.map(n => fmtNum(Number(simPower(n.id)) / 100, 6)).join(', ');
  /* 1.4.10: the test chosen in the Test tab (the same arguments as the Test tab export) and the success rule. The test
     correlations come from the Test tab, as there; sim_corr is the Power tab's. */
  const x = graphicalMCPTest(G);
  if (x.bad) return `${base}\n\n# The known correlations in the Test tab do not form complete blocks, so no power call can be written.\n# Fix the correlation matrix in the Test tab.\n`;
  const succ = sFn ? `# Success as defined in the Power tab: ${sName}. Each sim_success function gets one simulated\n# trial's results (TRUE for a rejected hypothesis, in the order of the graph).\n` : '';
  const succArg = sFn ? `,\n  sim_success = ${sFn}` : '';
  const test = x.type === 'bonferroni' ? '' : `${x.groups ? `  test_groups = ${x.groups},\n` : ''}  test_types = ${x.types},\n${x.corr ? `  test_corr = ${x.corr},\n` : ''}`;
  const lead = x.pre + (succ ? '\n' + succ : '');
  return `${base}\n${lead || '\n'}set.seed(2009)\ngraph_calculate_power(\n  graph,\n  alpha = ${fmtNum(G.alpha, 12)},\n  power_marginal = c(${pm}),\n${test}  sim_corr = matrix(c(\n${rows}\n  ), nrow = ${m}, byrow = TRUE),\n  sim_n = 1e5${succArg}\n)\n${x.post}`;
}
function runSim() {
  if (SIM.running || hasErrors()) return;
  SIM.error = '';
  const m = G.nodes.length;
  const chk = simInputsCheck();
  if (chk.error) { SIM.error = chk.error; renderPowerPanel(); return; }
  const { pw, L, mean, capped } = chk;
  const fg = floatGraph(G);
  const ids = G.nodes.map(n => n.id);
  const sIdx = SIM.success.ids.map(id => ids.indexOf(id)).filter(i => i >= 0);
  let success = sIdx.length ? { idx: sIdx, rule: SIM.success.rule } : null;
  /* With a gain function from the Optimise tab, its value is tallied too (Spiers et al. 2026, eq. 3) */
  const gp = optParsed(), gainText = gp && gp.ok ? optGainText() : '';
  if (gainText) success = Object.assign(success || {}, { gain: gp.fn });
  const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
  const norm = normalGen(mulberry32(2009));
  let tester = null, testNote = '';
  if (!isBonf()) {
    if (m > 10) { SIM.error = 'Power with a closed test is available for up to 10 hypotheses.'; renderPowerPanel(); return; }
    const prob = corrProblem();
    if (prob && !/same as Bonferroni/.test(prob)) { SIM.error = prob; renderPowerPanel(); return; }
    try {
      const ctx = testCtx(), cr = closedTestCritical(fg, G.alpha, testType(), ctx);
      tester = (p, out) => closedTestFast(m, cr.crit, p, G.alpha, testType(), ctx, out);
      testNote = TEST_TYPES[testType()] + ' closed test';
    } catch (err) { SIM.error = err.message; renderPowerPanel(); return; }
  } else testNote = 'Bonferroni' + (G.test.upscale ? ' (upscale is ignored in the step-by-step Bonferroni test)' : '');
  /* 1.8.3: with ε in the graph, the first EPS_TRIALS trials are tested again with ε at each of the two smaller values and,
     from 1.8.5, with ε infinitely small. The first test of each trial is the one runShortcut() did before, so the powers
     themselves do not change. */
  let eps = null;
  const small = epsSmallGraphs(), least = isBonf() ? epsLimitGraph(G) : null;
  if (least) small.push({ to: null, fg: least });
  if (small.length) {
    const o2 = new Uint8Array(m), rule = sIdx.length ? SIM.success.rule : '';
    const won = o => (rule === 'all' ? sIdx.every(i => o[i]) : sIdx.some(i => o[i])) ? 1 : 0;
    eps = { n: 0, success: !!rule, sig: epsSig(), at: small.map(g => ({ to: g.to, fg: g.fg, d: Array(m).fill(0), s: 0 })) };
    tester = (p, out) => {
      runShortcut(fg, p, G.alpha, out);
      if (eps.n >= EPS_TRIALS) return;
      eps.n++;
      for (const a of eps.at) {
        runShortcut(a.fg, p, G.alpha, o2);
        for (let i = 0; i < m; i++) a.d[i] += out[i] - o2[i];
        if (rule) a.s += won(out) - won(o2);
      }
    };
  }
  const total = SIM.n, sig = powerSig();
  const corrText = (SIM.useMatrix ? 'set pair by pair' : `${Number(SIM.rho)} for every pair`) + corrCapText(capped);
  /* only with hypotheses ticked under Define success: with a gain function alone there is no such rule (1.8.4) */
  const successText = sIdx.length ? `${success.rule} of ${sIdx.map(i => G.nodes[i].label).join(', ')}` : '';
  const labels = G.nodes.map(n => n.label), pwTxt = pw.map(x => fmtNum(x, 4));
  SIM.running = { done: 0, total };
  renderPowerPanel();
  const step = () => {
    const k = Math.min(eps && eps.n < EPS_TRIALS ? 1000 : 5000, total - tally.n); /* short parts while ε is looked at: that takes longer */
    simulateChunk(fg, mean, L, G.alpha, k, norm, tally, success, tester);
    SIM.running.done = tally.n;
    const pr = $('simProgress'); if (pr) pr.textContent = `${Math.round(100 * tally.n / total)}% done`;
    if (tally.n < total) setTimeout(step, 0);
    else { SIM.running = null; SIM.result = { tally, sig, labels, pw: pwTxt, corrText, successText, testNote, gainText, eps }; renderPowerPanel(); }
  };
  setTimeout(step, 0);
}

/* ---------- Sample size (1.6.0, stage 4 part B) ----------
   The section "Sample size" at the foot of the Power tab. It finds the smallest n with sampleSizeJob() in core.js, on the
   Power tab's simulated trials: its correlations, success rule and number of simulations, and the Test tab's test.
   Effects are standardised (decision G). n is the control group; each treatment group is the allocation ratio times n,
   so the factor of hypothesis i is share_i r / (1 + r) (decision F; Niamh, 15 December: the control group's n). */
const ssEffect = id => (SS.d[id] != null ? SS.d[id] : '');
const ssShare = id => (SS.share[id] != null ? SS.share[id] : '100');
/* The section's inputs as numbers: {d, f, share, ratio, target}, or {error} */
function ssInputs() {
  const d = G.nodes.map(n => ssEffect(n.id).trim()), sh = G.nodes.map(n => ssShare(n.id).trim());
  if (d.some(x => x === '')) return { error: 'Give each hypothesis an effect (0 for no effect).' };
  const dn = d.map(Number);
  if (dn.some(x => !(Number.isFinite(x) && x >= 0))) return { error: 'Each effect must be a number of 0 or more (0 for no effect).' };
  const sn = sh.map(Number);
  if (sn.some(x => !(x > 0 && x <= 100))) return { error: 'Each share of patients must be a percentage above 0 and at most 100.' };
  const r = Number(SS.ratio);
  if (!(r > 0 && Number.isFinite(r))) return { error: 'The allocation ratio must be a number above 0, such as 1 or 2.' };
  const t = Number(SS.target);
  if (!(t > 0 && t < 100)) return { error: 'The target power must be a percentage between 0 and 100, such as 80.' };
  return { d: dn, share: sn, ratio: r, target: t / 100, f: sn.map(x => (x / 100) * r / (1 + r)) };
}
/* Everything a sample size result depends on */
function ssSig() {
  /* the labels too, since the R code and the SAP paragraph name the hypotheses (1.6.0 review) */
  return JSON.stringify(G.nodes.map(n => n.label)) + simSig() + testType() + G.test.upscale + JSON.stringify(serializeTest(G.test) || '') + groupSig() + JSON.stringify([SIM.rho, SIM.useMatrix, SIM.useMatrix ? G.nodes.map(a => G.nodes.map(b => corrOf(a.id, b.id))) : null, SIM.success, SIM.n, G.nodes.map(n => [ssEffect(n.id), ssShare(n.id)]), SS.ratio, SS.target]);
}
/* The tester for the test chosen in the Test tab, with alpha and the test type fixed when the search starts */
function ssTester(fg, m, alpha) {
  if (isBonf()) return { tester: null, testNote: 'Bonferroni' + (G.test.upscale ? ' (upscale is ignored in the step-by-step Bonferroni test)' : '') };
  if (m > 10) return { error: 'The sample size with a closed test is available for up to 10 hypotheses.' };
  const prob = corrProblem();
  if (prob && !/same as Bonferroni/.test(prob)) return { error: prob };
  try {
    const type = testType(), ctx = testCtx(), cr = closedTestCritical(fg, alpha, type, ctx);
    return { tester: (p, out) => closedTestFast(m, cr.crit, p, alpha, type, ctx, out), testNote: TEST_TYPES[type] + ' closed test' };
  } catch (err) { return { error: err.message }; }
}
/* n as words: one number per group at 1:1, else the control group and each treatment arm (rounded up; "each" from 1.6.1, Niamh's choice) */
function ssGroups(n, ratio) {
  if (ratio === 1) return `<b>${n.toLocaleString('en-GB')}</b> per group`;
  return `<b>${n.toLocaleString('en-GB')}</b> on control and <b>${Math.ceil(ratio * n - 1e-9).toLocaleString('en-GB')}</b> on each treatment arm`;
}
function runSampleSize() {
  if (SS.run || hasErrors()) return;
  SS.error = ''; SS.used = '';
  const fail = msg => { SS.error = msg; renderPowerPanel(); };
  const inp = ssInputs(); if (inp.error) return fail(inp.error);
  const cc = simCorrCheck(); if (cc.error) return fail(cc.error);
  const m = G.nodes.length, fg = floatGraph(G), alpha = G.alpha;
  const tt = ssTester(fg, m, alpha); if (tt.error) return fail(tt.error);
  const ids = G.nodes.map(n => n.id), sIdx = SIM.success.ids.map(id => ids.indexOf(id)).filter(i => i >= 0);
  const success = sIdx.length ? { idx: sIdx, rule: SIM.success.rule } : null;
  let job;
  try { job = sampleSizeEpsJob({ fg, alpha, L: cc.L, tester: tt.tester, d: inp.d, f: inp.f, success, target: inp.target, nSim: SIM.n }, epsSmallGraphs(), isBonf() ? epsLimitGraph(G) : null); }
  catch (err) { return fail(err.message); }
  const run = {
    job, sig: ssSig(), epsSig: epsSig(), ids, labels: G.nodes.map(n => n.label), inp, alpha, nSim: SIM.n, testNote: tt.testNote, success,
    corr: SIM.useMatrix ? null : Number(SIM.rho), corrRows: G.nodes.map(x => G.nodes.map(y => (x.id === y.id ? 1 : Number(corrOf(x.id, y.id))))),
    successText: success ? `${success.rule} of ${sIdx.map(i => G.nodes[i].label).join(', ')}` : 'at least one rejected',
    corrText: (SIM.useMatrix ? 'set pair by pair' : `${Number(SIM.rho)} for every pair`) + corrCapText(cc.capped)
  };
  SS.run = run;
  renderPowerPanel();
  let drawn = ''; /* the phase that the page shows, once the number is there */
  const step = () => {
    if (SS.run !== run) return; /* stopped */
    const t0 = performance.now();
    let fin = false;
    while (!(fin = job.step(200)) && performance.now() - t0 < 40) { /* about 40 ms of work, then let the page answer */ }
    /* 1.8.4: the number is there as soon as the first search ends. What follows from the size of ε is worked out behind
       it, but not once an input has changed: the number is out of date then, and the second one would be too. */
    if (fin || (drawn && run.sig !== ssSig())) SS.run = null;
    if (job.result && (!SS.run || drawn !== job.phase)) {
      SS.result = Object.assign({}, run, { job: null, of: run, r: job.result, eps: job.eps });
      if (drawn) ssRefresh(); else renderPowerPanel();
      drawn = job.phase;
    }
    if (!SS.run) return;
    const pr = $('ssProgress'); if (pr) pr.textContent = ssProgressText(job);
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
/* The number is on the page already, and only what follows from the size of ε has changed: the warning, the buttons, the
   progress text and the note beside the section's title. Drawing the whole panel again would lose what is being typed into
   a box. When the result is out of date, all of it is drawn again, with the notice; there is no box in it. */
function ssRefresh() {
  const R = SS.result, cur = R.sig === ssSig(), at = $(cur ? 'ssEps' : 'ssResult'), row = $('ssButtons'), pr = $('ssProgress'), note = document.querySelector('#det-ss > summary .sum-note');
  if (!at || !row || !pr || !note) { renderPowerPanel(); return; }
  at.innerHTML = cur ? epsSampleSizeLine(R) : ssResultHTML();
  row.innerHTML = ssButtonsHTML(); pr.textContent = SS.run ? ssProgressText(SS.run.job) : ''; note.textContent = ssNote();
}
/* The note beside the section's title */
const ssNote = () => (SS.run ? 'searching' : SS.result && SS.result.r.reached ? `${SS.result.r.n.toLocaleString('en-GB')} per group${SS.result.inp.ratio !== 1 ? ' (control)' : ''}` : '');
const ssButtonsHTML = () => `<button class="btn primary" data-action="ss-run" ${SS.run || hasErrors() ? 'disabled' : ''}>${SS.run ? 'Searching…' : 'Find the sample size'}</button>${SS.run ? '<button class="btn" data-action="ss-stop">Stop</button>' : ''}`;
const ssProgressText = job => (job.phase === 'check' ? 'Checking the size of ε' : `${job.phase === 'again' ? 'Searching with a smaller ε' : 'Searching'}: ${Math.round(100 * job.progress())}% done`);
/* A small picture of power against n from lo to hi (exact for those trials at each n), with the target and n marked */
function ssCurveSVG(R) {
  const r = R.r, W = 360, H = 150, L = 46, Rt = 12, T = 10, B = 34;
  const span = r.hi - r.lo, k = Math.min(span, 120), ns = [];
  for (let j = 0; j <= k; j++) ns.push(r.lo + Math.round(j * span / Math.max(1, k)));
  if (!ns.includes(r.n)) { ns.push(r.n); ns.sort((a, b) => a - b); }
  const pw = ns.map(n => sampleSizePowerAt(r, n));
  const y0 = Math.max(0, Math.floor(Math.min(...pw, r.target) * 10) / 10), y1 = Math.min(1, Math.ceil(Math.max(...pw, r.target) * 10) / 10 || 1);
  const X = n => L + (span ? (n - r.lo) / span : 0.5) * (W - L - Rt), Y = v => T + (y1 > y0 ? (y1 - v) / (y1 - y0) : 0.5) * (H - T - B);
  const pts = ns.map((n, j) => `${X(n).toFixed(1)},${Y(pw[j]).toFixed(1)}`).join(' ');
  const pct = v => `${Math.round(100 * v)}%`;
  const lab = `Power against patients per group, from ${r.lo.toLocaleString('en-GB')} to ${r.hi.toLocaleString('en-GB')}. Power reaches the target of ${fmtNum(100 * r.target)}% at ${r.n.toLocaleString('en-GB')}.`;
  return `<svg class="ss-curve" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(lab)}" style="max-width:${W}px;display:block">
    <line x1="${L}" y1="${H - B}" x2="${W - Rt}" y2="${H - B}" style="stroke:var(--line-strong)"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" style="stroke:var(--line-strong)"/>
    <line x1="${L}" y1="${Y(r.target).toFixed(1)}" x2="${W - Rt}" y2="${Y(r.target).toFixed(1)}" style="stroke:var(--muted);stroke-dasharray:4 3"/>
    <line x1="${X(r.n).toFixed(1)}" y1="${T}" x2="${X(r.n).toFixed(1)}" y2="${H - B}" style="stroke:var(--muted);stroke-dasharray:2 3"/>
    <polyline points="${pts}" style="fill:none;stroke:var(--accent);stroke-width:2"/>
    <circle cx="${X(r.n).toFixed(1)}" cy="${Y(sampleSizePowerAt(r, r.n)).toFixed(1)}" r="3.5" style="fill:var(--accent)"/>
    <g style="fill:var(--muted);font-size:11px">
      <text x="${L - 4}" y="${(Y(y1) + 4).toFixed(1)}" text-anchor="end">${pct(y1)}</text><text x="${L - 4}" y="${(Y(y0) + 4).toFixed(1)}" text-anchor="end">${pct(y0)}</text>
      <text x="${L}" y="${H - B + 14}" text-anchor="start">${r.lo.toLocaleString('en-GB')}</text><text x="${W - Rt}" y="${H - B + 14}" text-anchor="end">${r.hi.toLocaleString('en-GB')}</text>
      <text x="${X(r.n).toFixed(1)}" y="${H - B + 14}" text-anchor="middle" style="fill:var(--ink)">${r.n.toLocaleString('en-GB')}</text>
      <text x="${((L + W - Rt) / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle">Patients per group (control)</text>
    </g></svg>`;
}
/* The section's body */
function ssSectionHTML() {
  const rows = G.nodes.map(n => {
    const d = ssEffect(n.id), sh = ssShare(n.id), dv = Number(d), sv = Number(sh);
    const dBad = d.trim() !== '' && !(Number.isFinite(dv) && dv >= 0), sBad = !(sv > 0 && sv <= 100);
    return `<tr><th scope="row">${esc(n.label)}</th><td><input id="ssd-${n.id}" data-ssd="${n.id}" value="${esc(d)}" inputmode="decimal" class="${dBad ? 'bad' : ''}" aria-label="Standardised effect of ${esc(n.label)}" placeholder="0.3"></td><td><input id="sss-${n.id}" data-sss="${n.id}" value="${esc(sh)}" inputmode="decimal" class="${sBad ? 'bad' : ''}" aria-label="Share of patients for ${esc(n.label)}, percent"></td></tr>`;
  }).join('');
  let h = `<p class="small muted">The smallest number of patients per group that gives the target power to succeed, with this graph and the test set in the Test tab. Give each hypothesis its standardised effect: the true difference divided by the standard deviation, 0 for no effect. Patients is the share of the trial's patients that a hypothesis is tested on, such as 50 for a subgroup of half. The correlations, the success rule and the number of simulations are the ones above. The same simulated trials are used at every n, so power never falls as n grows. The simulation uses z-tests, so for small groups analysed with t-tests a few more patients are needed.</p>
    <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col">Effect</th><th scope="col">Patients (%)</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="form"><label for="ss-ratio">Allocation ratio, treatment to control <span class="hint">1 for equal groups; 2 for two on treatment for each on control</span><input class="txt" id="ss-ratio" value="${esc(SS.ratio)}" inputmode="decimal" style="max-width:8em"></label>
    <label for="ss-target">Target power to succeed (%)<input class="txt" id="ss-target" value="${esc(SS.target)}" inputmode="decimal" style="max-width:8em"></label></div>
    <div class="row-actions" id="ssButtons" style="align-items:center">${ssButtonsHTML()}</div>
    <div id="ssProgress" class="progress" aria-live="polite">${SS.run ? ssProgressText(SS.run.job) : ''}</div>`;
  if (SS.error) h += `<p class="err-text" role="alert">✕ ${esc(SS.error)}</p>`;
  return h + `<div id="ssResult" class="as-is">${ssResultHTML()}</div>`;
}
/* The section's result, below its boxes and buttons */
function ssResultHTML() {
  const R = SS.result;
  let h = '';
  if (R) {
    const r = R.r, pc = x => (100 * x).toFixed(1) + '%', se = x => (100 * x).toFixed(1);
    if (R.sig !== ssSig()) h += '<div class="stale">! The graph, &alpha;, test, correlations, success rule or sample size settings have changed since this search. Search again to update.</div>';
    h += `<h3>Sample size (${R.nSim.toLocaleString('en-GB')} simulated trials)</h3>`;
    if (!r.reached) {
      h += `<p><b>The target of ${fmtNum(100 * r.target)}% is not reached</b> with up to ${r.nMax.toLocaleString('en-GB')} per group. Power there is ${ssPct(r.power, r.target)}. Check the effects and the success rule: a hypothesis with no effect can almost never be rejected.</p>`;
    } else {
      const [nL, nU] = r.range;
      h += `<dl class="facts"><dt>Patients</dt><dd>${ssGroups(r.n, R.inp.ratio)}</dd>
        <dt>Power to succeed</dt><dd><b>${ssPct(r.power, r.target)}</b> <span class="muted">&plusmn; ${se(r.se)} (1 SE)</span></dd>
        ${r.prev ? `<dt>With ${r.prev.n.toLocaleString('en-GB')}</dt><dd>${ssPct(r.prev.power, r.target)} <span class="muted">&plusmn; ${se(r.prev.se)} (1 SE)</span></dd>` : ''}
        <dt>Allowing for simulation error</dt><dd>${nL === nU && !r.rangeOpen[0] && !r.rangeOpen[1] ? nL.toLocaleString('en-GB') : `${r.rangeOpen[0] ? 'up to ' : ''}${nL.toLocaleString('en-GB')} to ${nU.toLocaleString('en-GB')}${r.rangeOpen[1] ? ' or more' : ''}`}</dd></dl>
        <div id="ssEps" class="as-is">${R.sig === ssSig() ? epsSampleSizeLine(R) : ''}</div>
        <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">Effect</th><th scope="col" class="num">Patients</th><th scope="col" class="num">Power alone at ${r.n.toLocaleString('en-GB')}</th></tr></thead><tbody>${R.labels.map((l, i) => `<tr><th scope="row">${esc(l)}</th><td class="num">${fmtNum(R.inp.d[i])}</td><td class="num">${fmtNum(R.inp.share[i])}%</td><td class="num">${pc(r.alone[i])}</td></tr>`).join('')}</tbody></table>
        ${ssCurveSVG(R)}
        <p class="small muted">Success: ${esc(R.successText)}. Test: ${esc(R.testNote)}. Correlation: ${esc(R.corrText)}. Seed 2009, the same trials at every n. The range is where power plus or minus 1.96 standard errors reaches the target.${R.inp.ratio !== 1 ? ' The treatment group is rounded up.' : ''}</p>
        <div class="row-actions"><button class="btn small" data-action="ss-use" ${R.sig !== ssSig() ? 'disabled' : ''}>Use in the Power tab</button></div>
        ${SS.used ? `<p class="small muted" role="status">${esc(SS.used)}</p>` : ''}
        ${R.sig === ssSig() ? det('det-ssr', 'Check it in R', `<pre class="code" id="ssRCode">${esc(ssRCode(R))}</pre><div class="row-actions"><button class="btn small" data-action="ss-copy-r">Copy</button></div><p class="small muted">The SAP text in the Export tab now has a Sample size paragraph with this result.</p>`) : ''}`;
    }
  }
  return h;
}
/* Fills the power-alone boxes with each hypothesis's power alone at the n found, so Run simulation shows the power of
   each hypothesis at that n on the same trials */
function ssUse() {
  const R = SS.result;
  if (!R || !R.r.reached || R.sig !== ssSig()) return;
  /* 12 significant figures; a power alone that would round to 100 is written as 99.9999999999, since the box takes
     values below 100 (1.6.0 review). Its mean is then still above 8.9, so the trials it changes are about 1 in 10^12. */
  R.ids.forEach((id, i) => { const v = +(100 * R.r.alone[i]).toPrecision(12); SIM.power[id] = String(v < 100 ? v : 99.9999999999); });
  SS.used = `The power-alone boxes now hold the values for ${R.r.n.toLocaleString('en-GB')} per group. Run the simulation to see each hypothesis's power there.`;
  renderPowerPanel(); renderOptimisePanel();
}
/* The SAP text's Sample size paragraph gets the current result only (1.6.0, step 3): none while it is out of date or
   was not reached */
function ssForSap() {
  const R = SS.result;
  if (!R || !R.r.reached || R.sig !== ssSig()) return null;
  const r = R.r, one = R.inp.ratio === 1;
  const pairs = []; R.labels.forEach((a, i) => R.labels.forEach((b, j) => { if (j > i) pairs.push({ a, b, v: R.corrRows[i][j] }); }));
  return {
    n: r.n, nTreat: one ? null : Math.ceil(R.inp.ratio * r.n - 1e-9), ratio: R.inp.ratio, power: r.power, target: r.target,
    prev: r.prev ? { n: r.prev.n, power: r.prev.power } : null, range: r.range, rangeOpen: r.rangeOpen,
    effects: R.labels.map((label, i) => ({ label, d: R.inp.d[i], share: R.inp.share[i] })),
    success: R.success ? { rule: R.success.rule, labels: R.success.idx.map(i => R.labels[i]) } : null,
    corr: R.corr != null ? R.corr : pairs, nSim: R.nSim
  };
}
/* A power as a percentage with one decimal, or more (up to four) when fewer would round a power below the target up to
   it (Niamh, 15 December), or one at or above the target down below it (1.6.0 review). Used for the power to succeed in
   the section and its R code; core.js has the same rule for the SAP paragraph (sapSampleSize). */
function ssPct(x, target) {
  let k = 1, t = (100 * x).toFixed(1);
  while (k < 4 && (x < target ? Number(t) >= 100 * target : Number(t) < 100 * target)) t = (100 * x).toFixed(++k);
  return t + '%';
}
/* R code to check a result (1.6.0, step 3): power at n and n - 1 with graphicalMCP's graph_calculate_power() (gMCP's
   calcPower() for an entangled graph), printed whole; for the Bonferroni test also gMCP's own search, sampSize(), whose
   argument names were read from the gMCP 0.8-17 source (R/sampSize.R) */
function ssRCode(R) {
  const r = R.r, m = G.nodes.length, a = fmtNum(R.alpha, 12), num = v => fmtNum(v, 12);
  const vec = xs => `c(${xs.map(num).join(', ')})`;
  const rows = R.corrRows.map(row => '    ' + row.map(v => String(v)).join(', ')).join(',\n');
  const corr = `matrix(c(\n${rows}\n  ), nrow = ${m}, byrow = TRUE)`;
  const sIdx = R.success ? R.success.idx : [], rule = R.success && R.success.rule === 'all' ? 'all' : 'any';
  const pick = sIdx.length > 1 ? `x[c(${sIdx.map(i => i + 1).join(', ')})]` : sIdx.length ? `x[${sIdx[0] + 1}]` : 'x';
  const sName = sIdx.length ? `${rule} of ${sIdx.map(i => R.labels[i]).join(', ')}` : '';
  const sFn = sIdx.length ? `list(${rStr(sName)} = function(x) ${rule}(${pick}))` : '';
  const unit = R.inp.ratio === 1 ? 'per group' : 'on control';
  const pc = x => ssPct(x, r.target);
  const head = `# Sample size check (Multiplicity Graph Sketchpad ${APP_VERSION}): power at the n found and at n - 1.
# The Sketchpad gives ${r.n} ${unit}: ${pc(r.power)}${r.prev ? `, and ${pc(r.prev.power)} at ${r.prev.n}` : ''} (${R.nSim.toLocaleString('en-GB')} simulated trials, seed 2009).
# R uses other random numbers, so its figures can differ by about two of the Sketchpad's standard errors
# (shown in the Sample size section)${testType() === 'simes-groups' && !isEntangled(G) ? ", and graphicalMCP's Simes within groups can reject more (see above)" : ''}.
# Each z statistic has mean d * sqrt(n * f): d is the standardised effect and f = share * ratio / (1 + ratio),
# with n the control group. A hypothesis with no effect has d = 0.
d <- ${vec(R.inp.d)}
share <- ${vec(R.inp.share.map(v => v / 100))}
ratio <- ${num(R.inp.ratio)}
f <- share * ratio / (1 + ratio)
alpha <- ${a}
`;
  const calls = `power_at(${r.n})\n${r.prev ? `power_at(${r.prev.n})\n` : ''}`;
  if (isEntangled(G)) {
    const base = exportGMCP(G).split('\ngraph\n')[0];
    return `${base}\n\n${head}# gMCP's calcPower() (graphicalMCP has no entangled graph), Bonferroni: p = 1 - pnorm(z), one-sided;\n# gMCP rejects when p < level (strict), the Sketchpad when p <= level.\n${isBonf() ? '' : `# The Sketchpad used the ${testType() === 'simes-mixture' ? TEST_TYPES[testType()] : TEST_TYPES[testType()].toLowerCase()} closed test, so its numbers can be higher than these.\n`}power_at <- function(n) {\n  set.seed(2009)\n  calcPower(weights = getWeights(graph), alpha = alpha * graph@weights, G = getMatrices(graph),\n    mean = d * sqrt(n * f),\n    corr.sim = ${corr.replace(/\n/g, '\n    ')},\n    n.sim = 1e5${sFn ? `,\n    f = ${sFn}` : ''})\n}\n${calls}`;
  }
  const base = exportGraphicalMCP(G).split('\ngraph\n')[0];
  const x = graphicalMCPTest(G);
  if (x.bad) return `${base}\n\n# The known correlations in the Test tab do not form complete blocks, so no power call can be written.\n# Fix the correlation matrix in the Test tab.\n`;
  const test = x.type === 'bonferroni' ? '' : `${x.groups ? `    test_groups = ${x.groups},\n` : ''}    test_types = ${x.types},\n${x.corr ? `    test_corr = ${x.corr},\n` : ''}`;
  let out = `${base}\n${x.pre || '\n'}${head}# graph_calculate_power() takes each hypothesis's power alone at the full alpha. pmin() keeps it below 1:\n# before 0.3.1, graphicalMCP does not finish its Bonferroni test at exactly 1.\npower_at <- function(n) {\n  set.seed(2009)\n  graph_calculate_power(\n    graph,\n    alpha = alpha,\n    power_marginal = pmin(pnorm(d * sqrt(n * f) - qnorm(1 - alpha)), 1 - 1e-12),\n${test}    sim_corr = ${corr.replace(/\n/g, '\n    ')},\n    sim_n = 1e5${sFn ? `,\n    sim_success = ${sFn}` : ''}\n  )\n}\n${calls}${x.post}`;
  if (x.type === 'bonferroni') {
    const g = exportGMCP(G).split('\ngraph\n')[0].split('\n').filter(l => !/^# Written by/.test(l)).join('\n').trim();
    out += `\n# gMCP's own search, sampSize() (gMCP 0.8-17; it needs Java). Its mean is effSize * sqrt(n) * esf,\n# so esf = sqrt(f). It uses its own random numbers and stops once power is within 0.001 of the target,\n# so its n can differ from the Sketchpad's by a few patients. Its help page marks its own example as\n# not yet working, so treat it as a rough check. This replaces graph above with gMCP's graph.\n${g}\nset.seed(2009)\nsampSize(graph, esf = sqrt(f), effSize = d,\n  powerReqFunc = function(x) ${rule}(${pick}),\n  target = ${num(r.target)},\n  corr.sim = ${corr},\n  alpha = alpha, n.sim = 1e5)\n`;
  }
  return out;
}
/* A change in one of the section's inputs. Returns true when it was one of them. */
function ssInputChange(t) {
  if (t.dataset.ssd) SS.d[t.dataset.ssd] = t.value.trim();
  else if (t.dataset.sss) SS.share[t.dataset.sss] = t.value.trim();
  else if (t.id === 'ss-ratio') SS.ratio = t.value.trim();
  else if (t.id === 'ss-target') SS.target = t.value.trim();
  else return false;
  SS.error = ''; SS.used = '';
  whenReleased(renderPowerPanel);
  return true;
}

/* ---------- Optimise tab (multigrain stage, Spiers et al. 2026) ---------- */
/* The gain function as text in multigrain's form, from whichever source is selected; '' when there is none yet */
function optGainText() {
  const ids = G.nodes.map(n => n.id), pos = id => ids.indexOf(id) + 1;
  if (OPT.source === 'own') return OPT.text.trim();
  if (OPT.source === 'quick') {
    if (OPT.quick === 'average') return ids.length ? `(${ids.map((_, i) => 'r' + (i + 1)).join(' + ')}) / ${ids.length}` : '';
    const picked = SIM.success.ids.map(pos).filter(k => k > 0).sort((a, b) => a - b);
    return picked.map(k => 'r' + k).join(OPT.quick === 'all' ? ' && ' : ' || ');
  }
  const e = optElicit();
  return e && e.ok ? e.expr : '';
}
/* Build from values: the elicitation inputs by node id, turned into positions for elicitGain() */
function optElicit() {
  const ids = G.nodes.map(n => n.id), pos = id => ids.indexOf(id) + 1, V = OPT.values;
  const reg = V.reg.map(pos).filter(k => k > 0).sort((a, b) => a - b);
  if (!reg.length) return { ok: false, msg: 'Tick the hypotheses that make up regulatory success.' };
  const scores = {}, missing = [];
  for (const n of G.nodes) {
    if (V.reg.includes(n.id)) continue;
    const t = V.scores[n.id] == null ? '' : String(V.scores[n.id]).trim();
    if (t === '') missing.push(n.label); else scores[pos(n.id)] = Number(t);
  }
  if (missing.length) return { ok: false, msg: `Give ${missing.join(', ')} a score from 0 to 100.` };
  return elicitGain(ids.length, reg, V.rule, scores, V.anchor === '' ? NaN : Number(V.anchor));
}
function optParsed() {
  const t = optGainText();
  return t ? parseGain(t, G.nodes.length) : null;
}
/* Plain-English reading of a parsed gain, with the hypothesis labels */
function gainEnglish(ast) {
  const L = k => (G.nodes[k - 1] || { label: 'H' + k }).label;
  const list = xs => (xs.length === 2 ? `${xs[0]} and ${xs[1]}` : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  const chain = (n, op) => (n.t === 'op' && n.op === op ? [...chain(n.a, op), ...chain(n.b, op)] : [n]);
  const allR = xs => xs.every(x => x.t === 'r');
  const num = n => (n.raw != null ? n.raw : fmtGainNum(n.v));
  /* a condition, as a clause */
  const cond = n => {
    if (n.t === 'r') return `${L(n.i)} is rejected`;
    if (n.type !== 'bool') return `${value(n, 'inner')} is not 0`;
    const andChain = x => (x.t === 'op' && (x.op === '&&' || (x.op === '*' && x.type === 'bool')) ? [...andChain(x.a), ...andChain(x.b)] : [x]);
    const andc = andChain(n), orc = chain(n, '||');
    if (andc.length > 1 && allR(andc)) return andc.length === 2 ? `both ${list(andc.map(x => L(x.i)))} are rejected` : `${list(andc.map(x => L(x.i)))} are all rejected`;
    if (orc.length > 1 && allR(orc)) return orc.length === 2 ? `${L(orc[0].i)} or ${L(orc[1].i)} is rejected` : `at least one of ${list(orc.map(x => L(x.i)))} is rejected`;
    const part = x => (x.t === 'r' ? cond(x) : '(' + cond(x) + ')');
    if (n.op === '||') return `either ${part(n.a)} or ${part(n.b)}`;
    return `${part(n.a)} and ${part(n.b)}`; /* && or a product of conditions */
  };
  /* one term of a sum */
  const term = n => {
    if (n.t === 'num') return num(n);
    if (n.type === 'bool') return `1 if ${cond(n)}`;
    if (n.t === 'op' && n.op === '*') {
      const [b, r] = n.a.type === 'bool' ? [n.a, n.b] : (n.b.type === 'bool' ? [n.b, n.a] : [null, null]);
      if (b && r.t === 'num') return `${num(r)} if ${cond(b)}`;
    }
    return value(n, 'inner');
  };
  const value = (n, where) => {
    if (n.t === 'num') return num(n);
    if (n.type === 'bool') return where === 'top' ? `1 if ${cond(n)}, otherwise 0` : `1 if ${cond(n)}`;
    if (n.op === '+') {
      const terms = chain(n, '+');
      if (allR(terms)) return `the number of ${list(terms.map(x => L(x.i)))} rejected`;
      return terms.map(term).join(', plus ');
    }
    if (n.op === '-') return `${value(n.a, 'inner')} minus ${value(n.b, 'inner')}`;
    if (n.op === '*') {
      const [b, r] = n.a.type === 'bool' ? [n.a, n.b] : (n.b.type === 'bool' ? [n.b, n.a] : [null, null]);
      if (b) return where === 'top' ? `If ${cond(b)}: ${value(r, 'inner')}. Otherwise 0` : `(${value(r, 'inner')}) if ${cond(b)}`;
      return `${value(n.a, 'inner')} times ${value(n.b, 'inner')}`;
    }
    if (n.op === '/') return `${value(n.a, 'inner')}, divided by ${value(n.b, 'inner')}`;
    return value(n.a, where);
  };
  const out = value(ast, 'top');
  return out.replace(/^./, c => c.toUpperCase()) + '.';
}
function gainMeanText(gain, gain2, n) {
  const mu = gain / n, v = Math.max(0, gain2 / n - mu * mu);
  return `${mu.toFixed(3)} <span class="muted">&plusmn; ${Math.sqrt(v / Math.max(1, n - 1)).toFixed(3)}</span>`;
}
/* Padlock icons (the embedded fonts have no lock glyphs) */
const LOCK_SVG = {
  closed: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 6V4.2a3 3 0 0 1 6 0V6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="2.5" y="6" width="9" height="6.5" rx="1.2" fill="currentColor"/></svg>',
  open: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 6V4.2a3 3 0 0 1 5.9-.6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="2.5" y="6" width="9" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>'
};
function toggleLock(set, key) { if (set.has(key)) set.delete(key); else set.add(key); }
/* The fixed and free parts of the current graph for the optimisation. A locked weight or
   transition keeps its current value; with existingOnly every missing transition is fixed at 0; the rest is free
   (NA in multigrain's graph_constraint()). problems: things to fix before a script can be written. */
function optConstraints() {
  const ids = G.nodes.map(n => n.id), m = ids.length, labels = G.nodes.map(n => n.label);
  const lockedW = ids.filter(id => OPT.lockW.has(id)), freeW = ids.filter(id => !OPT.lockW.has(id));
  const lockedG = [], fixedZero = [], freeG = [];
  const trans = ids.map(a => ids.map(b => {
    if (a === b) return 0;
    const key = gKey(a, b), e = edgeOf(a, b);
    if (OPT.lockG.has(key)) { lockedG.push(key); return e ? Q.toNum(e.g) : 0; }
    if (OPT.existingOnly && !e && !OPT.freeRows.has(a)) { fixedZero.push(key); return 0; }
    freeG.push(key); return null;
  }));
  const hyp = ids.map(id => (OPT.lockW.has(id) ? Q.toNum(nodeById(id).w) : null));
  /* With two hypotheses multigrain fixes free transitions at 1 (graph_constraint_free(2)); the script does the same */
  const two = m === 2 && freeG.length > 0;
  const problems = multigrainConstraintProblems(hyp, two ? [[0, 1], [1, 0]] : trans, labels).map(pr => {
    if (pr.what === 'all') return { text: pr.text, fixes: [['opt-unlock-all', 'Unlock everything']] };
    if (pr.what === 'w') return { text: pr.text, fixes: [['opt-unlock-w', 'Unlock the weights'], ...(freeW.length ? [['opt-lock-w', 'Lock the free weights too']] : [])] };
    const id = ids[pr.id], lab = labels[pr.id];
    return { text: pr.text, fixes: [['opt-free-row:' + id, `Free the row of ${lab}`], ...(trans[pr.id].some(x => x == null) ? [['opt-lock-row:' + id, `Lock the row of ${lab}`]] : [])] };
  });
  const symbolic = [...lockedW.filter(id => nodeById(id).wexpr).map(id => `w(${nodeById(id).label})`), ...lockedG.map(k => { const [a, b] = k.split('>'), e = edgeOf(a, b); return e && e.expr ? `${nodeById(a).label} → ${nodeById(b).label}` : null; }).filter(Boolean)];
  return { lockedW, freeW, lockedG, fixedZero, freeG, problems, symbolic, hyp, trans: two ? [[0, 1], [1, 0]] : trans, two };
}
/* The spec for optimiseRScript() from the current state, or {error} */
function optScriptSpec() {
  if (isEntangled(G)) return { error: 'multigrain optimises one graph, not an entangled graph.' };
  const gp = optParsed();
  if (!gp || !gp.ok) return { error: 'Give a gain function first (section 2).' };
  const chk = simInputsCheck();
  if (chk.error) return { error: chk.error };
  const C = optConstraints();
  if (C.problems.length) return { error: 'Fix the fixed and free parts first (section 3).' };
  const m = G.nodes.length, fg = floatGraph(G);
  const g = []; for (let i = 0; i < m; i++) g.push(Array.from(fg.g.slice(i * m, i * m + m)));
  const notes = [];
  if (G.sided === 'two') notes.push('The p-values are set to two-sided in the Sketchpad; multigrain simulates one-sided tests at alpha.');
  if (!isBonf()) notes.push(`The Test tab is set to ${TEST_TYPES[testType()]}; multigrain optimises the weighted Bonferroni graph (Spiers et al. 2026, p. 3).`);
  if (C.two) notes.push('With two hypotheses multigrain fixes the two transitions at 1.');
  return {
    labels: G.nodes.map(n => n.label), descs: G.nodes.map(n => n.desc || ''), groups: G.nodes.map(n => n.group || ''),
    alpha: G.alpha, powers: chk.pw.map(x => x / 100), corr: Array.from(chk.Rm), nsim: OPT.script.nsim,
    gainR: gainToR(gp.ast, m), hyp: C.hyp, trans: C.trans,
    start: OPT.script.start ? { w: Array.from(fg.w), g } : null,
    globalSearch: OPT.script.global, threads: OPT.script.threads, file: OPT.script.file || 'optimised-graph.json',
    note: notes.join('\n')
  };
}
/* Everything the Optimise tab's expected gain depends on */
function optSig() { return simSig() + JSON.stringify([G.nodes.map(n => simPower(n.id)), SIM.rho, SIM.useMatrix, SIM.useMatrix ? G.nodes.map(a => G.nodes.map(b => corrOf(a.id, b.id))) : null, SIM.n, optGainText()]); }
function renderOptimisePanel() {
  const el = $('tab-optimise');
  preserveFocus(el, () => {
    if (!G.nodes.length) { el.innerHTML = '<h2>Optimise</h2><p class="muted">Add hypotheses first.</p>'; return; }
    const m = G.nodes.length, ids = G.nodes.map(n => n.id);
    const seg = (name, opts, cur, label) => `<div class="seg small" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-oseg="${name}" data-val="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`;
    let h = `<h2>Optimise with multigrain</h2>${optImportedSection()}
      <p class="small muted">Choose the graph that gives the most value from the trial. Say what each set of claims is worth (the gain function), and multigrain (Spiers, Grayling, Wheeler and Mander, 2026) searches for the weights and transitions with the highest expected gain. The search runs in R. This tab writes the script and reads the result back. Weighted Bonferroni graphs only.</p>
      <h3>1. Power and correlation</h3>
      <p class="small muted">The same values as the Power tab. The mean of each z statistic is &Phi;&#8315;&sup1;(1 &minus; &alpha;) + &Phi;&#8315;&sup1;(power) (Spiers et al. 2026, eq. 9), with &alpha; = ${fmtNum(G.alpha)} one-sided.</p>
      ${simInputsHTML('opt-')}
      <h3>2. Gain function</h3>
      <p class="small muted">The gain is the value of the trial for each set of rejected hypotheses (Spiers et al. 2026, section 2.3.1). It must never be negative.</p>
      ${seg('source', [['quick', 'Quick rules'], ['values', 'Build from values'], ['own', 'Write your own']], OPT.source, 'How to give the gain function')}`;
    if (OPT.source === 'quick') {
      h += `<div class="form" style="margin-top:10px">${seg('quick', [['any', 'Any of the ticked'], ['all', 'All of the ticked'], ['average', 'Average power']], OPT.quick, 'Quick rule')}</div>`;
      if (OPT.quick === 'average') h += `<p class="small muted">The share of the ${m} hypotheses rejected (average power, p. 4).</p>`;
      else h += `<p class="small muted">${OPT.quick === 'any' ? 'Disjunctive power (p. 4): the gain is 1 when at least one ticked hypothesis is rejected.' : 'Conjunctive power (p. 4): the gain is 1 only when every ticked hypothesis is rejected.'} The ticks are shared with "Define success" in the Power tab.</p>
        <div class="row-actions">${G.nodes.map(n => `<label class="chk"><input type="checkbox" data-osucc="${n.id}" ${SIM.success.ids.includes(n.id) ? 'checked' : ''}> ${esc(n.label)}</label>`).join('')}</div>`;
    } else if (OPT.source === 'values') {
      const V = OPT.values, others = G.nodes.filter(n => !V.reg.includes(n.id));
      h += `<p class="small muted" style="margin-top:10px">The paper's elicitation (section 2.4, eq. 5 and p. 8). Regulatory success is worth 1 on its own. The other claims share the extra value.</p>
        <p class="small"><b>Regulatory success</b> needs ${seg('vrule', [['all', 'all'], ['any', 'any']], V.rule, 'All or any of the regulatory hypotheses')} of these:</p>
        <div class="row-actions">${G.nodes.map(n => `<label class="chk"><input type="checkbox" data-oreg="${n.id}" ${V.reg.includes(n.id) ? 'checked' : ''}> ${esc(n.label)}</label>`).join('')}</div>`;
      if (others.length) h += `<p class="small"><b>Score the other claims</b> from 0 to 100 (for example, the clinical team's median rating of each claim's importance).</p>
        <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col">Score</th></tr></thead><tbody>${others.map(n => { const t = V.scores[n.id] == null ? '' : String(V.scores[n.id]); const x = Number(t); return `<tr><th scope="row">${esc(n.label)}</th><td><input id="opt-score-${n.id}" data-oscore="${n.id}" value="${esc(t)}" inputmode="decimal" class="${t !== '' && (!(x >= 0 && x <= 100)) ? 'bad' : ''}" aria-label="Score of ${esc(n.label)}" style="max-width:6em"></td></tr>`; }).join('')}</tbody></table>
        <div class="form"><label for="opt-anchor"><b>Anchor question.</b> If regulatory success alone is worth 100, what is it worth together with every other claim? <span class="hint">100 or more. The paper's osteoporosis example answers 150 (p. 8).</span><input class="txt" id="opt-anchor" data-oanchor="1" value="${esc(V.anchor)}" inputmode="decimal" style="max-width:8em"></label></div>`;
      else h += `<p class="small muted">Every hypothesis is part of regulatory success, so the gain is 1 for success and 0 otherwise.</p>`;
      const e = optElicit();
      if (e && !e.ok) h += `<p class="err-text">✕ ${esc(e.msg)}</p>`;
      else if (e && Object.keys(e.v).length) h += `<p class="small muted">&kappa; = ${fmtGainNum(e.kappa)}; v<sub>base</sub> = ${fmtGainNum(e.vBase)}; ${others.map(n => `v(${esc(n.label)}) = ${fmtGainNum(e.v[ids.indexOf(n.id) + 1] || 0)}`).join(', ')}.</p>`;
    } else {
      h += `<p class="small muted" style="margin-top:10px">multigrain's form: r1, r2, ... mean "${esc(G.nodes[0].label)} rejected", "${esc((G.nodes[1] || G.nodes[0]).label)} rejected", ... Use numbers, + &minus; * /, &amp;&amp; (and), || (or) and brackets. For example <code>(r1 &amp;&amp; r2) * (0.7 + 0.3*r3)</code>.</p>
        <textarea class="txt" id="opt-text" rows="2" placeholder="r1 || r2" aria-label="Gain function" spellcheck="false">${esc(OPT.text)}</textarea>
        <div class="row-actions"><span class="small muted" style="align-self:center">Insert:</span>${G.nodes.map((n, i) => `<button class="btn small" data-ins="r${i + 1}" title="r${i + 1}: ${esc(n.label)} rejected">${esc(n.label)}</button>`).join('')}<button class="btn small" data-ins="&&" title="and">&amp;&amp;</button><button class="btn small" data-ins="||" title="or">||</button></div>`;
    }
    const txt = optGainText(), gp = txt ? parseGain(txt, m) : null;
    if (txt) {
      if (gp.ok) {
        h += `<p class="small" style="margin-top:12px"><b>Gain function</b> <span class="muted">(multigrain syntax)</span></p><div class="gain-expr" id="optExpr">${esc(txt)}</div>
          <div class="row-actions"><button class="btn small" data-action="opt-copy">Copy</button></div>
          <p class="small"><b>In words:</b> ${esc(gainEnglish(gp.ast))}</p>`;
        if (m <= 8) {
          const T = gainTable(gp.fn, m);
          if (T.notFinite) h += '<p class="err-text">✕ The gain divides by zero for some rejection sets.</p>';
          if (T.negative) h += '<p class="err-text">✕ The gain is negative for some rejection sets. multigrain needs a gain of 0 or more (Spiers et al. 2026, p. 4).</p>';
          const rows = T.rows.slice().sort((a, b) => b.v - a.v || a.k - b.k).map(r => `<tr><td>${r.k ? G.nodes.filter((_, i) => (r.k >> i) & 1).map(n => esc(n.label)).join(', ') : '<span class="muted">none</span>'}</td><td class="num">${Number.isFinite(r.v) ? fmtGainNum(r.v) : '∞'}</td></tr>`).join('');
          h += det('det-gaintable', 'Gain for every set of rejections', `<p class="small muted">Check it does what you meant. Highest first.</p><div class="mx-scroll"><table class="t"><thead><tr><th scope="col">Rejected</th><th scope="col" class="num">Gain</th></tr></thead><tbody>${rows}</tbody></table></div>`, `${T.rows.length} sets`);
        }
      } else {
        const pos = Math.min(gp.pos, txt.length);
        h += `<p class="small" style="margin-top:12px"><b>Gain function</b></p><div class="gain-expr" id="optExpr">${esc(txt.slice(0, pos))}<mark>${esc(txt.slice(pos, pos + 1) || ' ')}</mark>${esc(txt.slice(pos + 1))}</div><p class="err-text" role="alert">✕ ${esc(gp.msg)}</p>`;
      }
    } else if (OPT.source === 'quick' && OPT.quick !== 'average') h += '<p class="small muted" style="margin-top:12px">Tick at least one hypothesis.</p>';
    else if (OPT.source === 'own') h += '<p class="small muted" style="margin-top:12px">Write a gain function above.</p>';
    if (isEntangled(G)) h += `<h3>3. Fixed and free parts</h3><p class="small muted">multigrain optimises one graph, not an entangled graph. Keep one component as an ordinary graph (Graph tab) to optimise it.</p>`;
    else {
      const C = optConstraints(), lab = id => esc(nodeById(id).label), edgeLab = k => { const [a, b] = k.split('>'); return `${lab(a)} → ${lab(b)}`; };
      const edgeVal = k => { const [a, b] = k.split('>'), e = edgeOf(a, b); return e ? esc(fmt(e.g)) : '0'; };
      h += `<h3>3. Fixed and free parts</h3>
        <p class="small muted">multigrain changes every weight and transition unless it is locked. A locked cell keeps the value it has now. Lock cells in the Matrix tab, where each weight and transition has a lock.</p>
        <label class="chk"><input type="checkbox" id="opt-existing" ${OPT.existingOnly ? 'checked' : ''}> Only optimise transitions that already exist (missing ones stay at 0)</label>
        <p class="small muted">multigrain's rules (read from its validation code): every fixed row must add up to 1, a row cannot have exactly one free transition, and the same holds for the weights. Rows that break a rule are listed below with a one-click fix.</p>
        <div class="row-actions"><button class="btn small" data-action="opt-show-locks">Lock cells in the Matrix tab</button><button class="btn small" data-action="opt-lock-w" ${C.freeW.length ? '' : 'disabled'}>Lock all weights</button><button class="btn small" data-action="opt-lock-g" ${C.freeG.length ? '' : 'disabled'}>Lock all transitions</button><button class="btn small" data-action="opt-unlock-all" ${C.lockedW.length || C.lockedG.length ? '' : 'disabled'}>Unlock everything</button></div>
        <dl class="facts"><dt>Free</dt><dd>${C.freeW.length} of ${m} weight${m === 1 ? '' : 's'}, ${C.freeG.length} of ${m * (m - 1)} transitions</dd>
        <dt>Locked</dt><dd>${C.lockedW.length || C.lockedG.length ? [...C.lockedW.map(id => `w(${lab(id)}) = ${esc(fmt(nodeById(id).w))}`), ...C.lockedG.map(k => `${edgeLab(k)}: ${edgeVal(k)}`)].join('; ') : '<span class="muted">none</span>'}</dd>
        ${C.fixedZero.length ? `<dt>Fixed at 0</dt><dd>${C.fixedZero.length} missing transition${C.fixedZero.length === 1 ? '' : 's'}${[...OPT.freeRows].filter(id => nodeById(id)).length ? ` (rows kept free: ${[...OPT.freeRows].filter(id => nodeById(id)).map(id => esc(nodeById(id).label)).join(', ')})` : ''}</dd>` : ''}</dl>`;
      if (C.symbolic.length) h += `<p class="small muted">Locked cells with a symbolic weight (${C.symbolic.map(esc).join(', ')}) are fixed at their current number.</p>`;
      for (const pr of C.problems) h += `<div class="msg"><span class="txt-part err-text">✕ ${esc(pr.text)}</span>${pr.fixes.map(([act, t]) => `<button class="btn small" data-action="${act}">${esc(t)}</button>`).join('')}</div>`;
      if (C.two && C.freeG.length) h += '<p class="small muted">With two hypotheses multigrain fixes the two transitions at 1, so only the weights are optimised.</p>';
    }
    h += `<h3>4. Expected gain of this graph</h3>
      <p class="small muted">The average gain over simulated trials (Spiers et al. 2026, eq. 3), with the Bonferroni test the optimisation uses${!isBonf() ? ` (the Test tab is set to ${esc(TEST_TYPES[testType()])}; the Power tab shows the gain under that test)` : ''}. Seed 2009.</p>
      <div class="row-actions" style="align-items:center"><label for="opt-n" class="small">Simulations</label><select class="sel" id="opt-n">${[2000, 10000, 100000].map(v => `<option value="${v}" ${SIM.n === v ? 'selected' : ''}>${v.toLocaleString('en-GB')}</option>`).join('')}</select>
      <button class="btn primary" data-action="opt-run" ${OPT.running || hasErrors() || !(gp && gp.ok) ? 'disabled' : ''}>${OPT.running ? 'Running…' : 'Estimate expected gain'}</button></div>
      <div id="optProgress" class="progress">${OPT.running ? `${Math.round(100 * OPT.running.done / OPT.running.total)}% done` : ''}</div>`;
    if (hasErrors()) h += '<div class="blocked">✕ Fix the errors shown under the canvas first.</div>';
    if (OPT.error) h += `<p class="err-text" role="alert">✕ ${esc(OPT.error)}</p>`;
    const R = OPT.result;
    if (R) {
      const t = R.tally, n = t.n, pct = x => (100 * x / n).toFixed(1) + '%';
      if (R.sig !== optSig()) h += '<div class="stale">! The graph, &alpha;, gain function or simulation settings have changed since this run. Run it again to update.</div>';
      h += `<dl class="facts"><dt>Expected gain</dt><dd><b>${gainMeanText(t.gain, t.gain2, n)}</b> <span class="small muted">(${n.toLocaleString('en-GB')} trials, &plusmn; 1 SE)</span></dd><dt>Gain function</dt><dd><code>${esc(R.gainText)}</code></dd><dt>Power by hypothesis</dt><dd>${R.labels.map((l, i) => `${esc(l)} ${pct(t.rej[i])}`).join(', ')}</dd></dl>
        <p class="small muted">Correlation: ${esc(R.corrText)}.</p>`;
    }
    h += optScriptSection();
    el.innerHTML = h;
  });
}
/* An opened file carries multigrain's optimisation block: take over the gain function and the inputs,
   keep the starting graph in Compare, estimate the gain afresh and show the Optimise tab. */
function applyImportedOptimisation(b) {
  const m = G.nodes.length;
  OPT.imported = Object.assign({ sig: simSig(), when: new Date().toISOString().slice(0, 10), keptIndex: -1 }, b);
  if (b.gain && parseGain(b.gain, m).ok) { OPT.source = 'own'; OPT.text = b.gain; }
  if (b.inputs) {
    if (b.inputs.powerNominal) G.nodes.forEach((n, i) => { SIM.power[n.id] = fmtNum(100 * b.inputs.powerNominal[i], 6); });
    const R = b.inputs.corrMatrix;
    if (R) {
      const off = []; for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) off.push(R[i][j]);
      if (off.every(v => Math.abs(v - off[0]) < 1e-12)) { SIM.rho = off.length ? String(off[0]) : SIM.rho; SIM.useMatrix = false; }
      else { SIM.useMatrix = true; for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) SIM.corr[pairKey(G.nodes[i].id, G.nodes[j].id)] = String(R[i][j]); }
    }
  }
  if (b.start) {
    const o = serializeGraph(G);
    o.nodes.forEach((n, i) => { n.weight = Q.exact(Q.fromNumber(b.start.weights[i])); n.p = ''; delete n.wexpr; delete n.est; delete n.se; delete n.delta; });
    o.edges = []; o.diag = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j && b.start.transitions[i][j]) o.edges.push({ from: o.nodes[i].id, to: o.nodes[j].id, weight: Q.exact(Q.fromNumber(b.start.transitions[i][j])), bend: null });
    o.note = 'Starting graph given to multigrain.';
    const name = 'Starting graph (multigrain)';
    const key = g => { const ix = new Map(g.nodes.map((n, i) => [n.id, i])); return JSON.stringify([g.nodes.map(n => [n.label, n.weight]), g.edges.map(e => [ix.get(e.from), ix.get(e.to), e.weight]).sort()]); };
    const same = KEPT.findIndex(k => k.name === name && key(k.graph) === key(o));
    if (same >= 0) OPT.imported.keptIndex = same;
    else { KEPT.push({ name, graph: o, when: OPT.imported.when }); saveKept(); OPT.imported.keptIndex = KEPT.length - 1; }
    CMP.with = 'kept:' + OPT.imported.keptIndex; cmpInvalidate();
  }
  OPT.result = null; OPT.error = '';
  setTab('optimise');
  flashMessage(plain ? 'Optimised graph from multigrain opened. Untick Plain language for the Optimise tab\'s comparison of its expected gain with a fresh estimate.' : 'Optimised graph from multigrain opened. The Optimise tab compares its expected gain with a fresh estimate.');
  if (OPT.source === 'own' && OPT.text) runOptGain();
}
/* The note at the top of the Optimise tab for a graph opened from a multigrain result */
function optImportedSection() {
  const I = OPT.imported;
  if (!I) return '';
  const changed = I.sig !== simSig();
  const R = OPT.result, fresh = R && R.sig === optSig() && !changed ? R : null;
  const se = fresh ? Math.sqrt(Math.max(0, fresh.tally.gain2 / fresh.tally.n - (fresh.tally.gain / fresh.tally.n) ** 2) / Math.max(1, fresh.tally.n - 1)) : null;
  const mu = fresh ? fresh.tally.gain / fresh.tally.n : null;
  const gap = fresh && I.expectedGain != null ? mu - I.expectedGain : null;
  const pct = x => (100 * x).toFixed(1) + '%';
  const line = (label, body) => `<p class="small" style="margin:2px 0"><b>${label}.</b> ${body}</p>`;
  let h = `<div class="result-card" style="margin-bottom:12px"><div class="row-actions" style="justify-content:space-between;align-items:center"><b>Optimised with ${esc(I.package || 'multigrain')}</b><button class="btn small" data-action="opt-dismiss">Dismiss</button></div>`;
  if (changed) h += '<p class="small muted" style="margin:2px 0">The graph has changed since it was opened. The numbers below belong to the graph as opened.</p>';
  if (I.gain) h += line('Gain function', `<code>${esc(I.gain)}</code>`);
  let eg = '';
  if (I.expectedGain != null) eg += `multigrain <b>${I.expectedGain.toFixed(3)}</b> on its own sample${I.inputs && I.inputs.nsim ? ` (${I.inputs.nsim.toLocaleString('en-GB')} trials)` : ''}, which it also optimised on, so a little optimistic (Spiers et al. 2026, p. 20). `;
  eg += `Fresh sample here: ${fresh ? `<b>${mu.toFixed(3)}</b> &plusmn; ${se.toFixed(3)} (${fresh.tally.n.toLocaleString('en-GB')} trials, seed 2009).` : (OPT.running ? 'running…' : (changed ? 'not for the changed graph.' : 'not estimated yet; press "Estimate expected gain" below.'))}`;
  if (gap != null) {
    const big = Math.abs(gap) > 3 * se + 0.005;
    eg += ` Difference ${gap >= 0 ? '+' : ''}${gap.toFixed(3)}: ${big ? '<span class="err-text">larger than simulation error and the small expected optimism. Check that the power, correlation and gain function here match the script.</span>' : 'within simulation error.'}`;
  }
  h += line('Expected gain', eg);
  if (I.localPower) h += line('Power by hypothesis (multigrain)', G.nodes.map((n, i) => `${esc(n.label)} ${pct(I.localPower[i])}`).join(', ') + (I.disjunctivePower != null || I.conjunctivePower != null || I.expectedRejections != null ? `; ${[I.disjunctivePower != null ? `any ${pct(I.disjunctivePower)}` : '', I.conjunctivePower != null ? `all ${pct(I.conjunctivePower)}` : '', I.expectedRejections != null ? `expected number ${I.expectedRejections.toFixed(2)}` : ''].filter(Boolean).join(', ')}` : ''));
  if (I.optSource || I.graphValid) h += line('Solution', `${I.optSource ? `from the ${esc(I.optSource)} search` : ''}${I.globalSearch != null ? ` (global search ${I.globalSearch ? 'on' : 'off'})` : ''}${I.graphValid ? `; valid graph: local ${I.graphValid.local == null ? 'not run' : I.graphValid.local ? 'yes' : 'no'}, global ${I.graphValid.global == null ? 'not run' : I.graphValid.global ? 'yes' : 'no'}` : ''}`);
  if (I.start && I.keptIndex >= 0 && KEPT[I.keptIndex]) h += `<div class="row-actions" style="margin-top:4px"><button class="btn small" data-action="opt-compare-start">Compare with the starting graph</button><span class="small muted" style="align-self:center">kept in the Compare tab as "${esc(KEPT[I.keptIndex].name)}"</span></div>`;
  h += `<p class="small muted" style="margin:4px 0 0">multigrain's 0.001 weights are shown as ε.</p>${optShareSwitch('saved files, share links and the SAP text')}</div>`;
  return h;
}
/* Section 5: the R script for multigrain, with its options, Copy and Download */
function optScriptSection() {
  const O = OPT.script, spec = optScriptSpec();
  let h = `<h3>5. Write the R script</h3>
    <p class="small muted">The script simulates the p-values, builds the gain function and the constraints, runs multigrain's search and saves the optimised graph as a file. Run it in R (multigrain 1.0.0 from CRAN; no Java needed). Then open the file here: Export tab, "Open a saved graph".</p>
    <div class="row-actions" style="align-items:center">
      <label for="opt-snsim" class="small">Simulated trials</label><select class="sel" id="opt-snsim">${[10000, 100000, 1000000].map(v => `<option value="${v}" ${O.nsim === v ? 'selected' : ''}>${v.toLocaleString('en-GB')}${v === 1000000 ? ' (paper)' : ''}</option>`).join('')}</select>
    </div>
    <div class="row-actions" style="align-items:center">
      <label for="opt-threads" class="small">Threads</label><input class="txt" id="opt-threads" value="${O.threads}" inputmode="numeric" style="max-width:4em" aria-label="Number of threads"><span class="small muted">1 unless you know the machine has more to spare</span>
    </div>
    <label class="chk"><input type="checkbox" id="opt-global" ${O.global ? 'checked' : ''}> Global search first (genetic algorithm, slower and more thorough)</label>
    <label class="chk"><input type="checkbox" id="opt-start" ${O.start ? 'checked' : ''}> Start from the graph on the canvas as well as multigrain's own starting points</label>
    <div class="form"><label for="opt-file">File the script writes <input class="txt" id="opt-file" value="${esc(O.file)}" style="max-width:18em" autocomplete="off"></label></div>`;
  if (spec.error) h += `<p class="err-text">✕ ${esc(spec.error)}</p>`;
  else {
    const code = optimiseRScript(spec), file = 'optimise-graph.R';
    h += `<pre class="code" id="optScript">${esc(code)}</pre>
      <div class="row-actions"><button class="btn primary" data-action="opt-copy-script">Copy</button>${canDownload(file) ? `<button class="btn" data-action="opt-dl-script">Download ${file}</button>` : ''}</div>
      <p class="small muted">The script carries the gain function. Share the saved graph, not the script, if the gain function is confidential.</p>`;
  }
  return h;
}
function runOptGain() {
  if (OPT.running || hasErrors()) return;
  OPT.error = '';
  const gp = optParsed();
  if (!gp || !gp.ok) { OPT.error = 'Give a gain function first.'; renderOptimisePanel(); return; }
  const chk = simInputsCheck();
  if (chk.error) { OPT.error = chk.error; renderOptimisePanel(); return; }
  const { L, mean, capped } = chk, m = G.nodes.length;
  const fg = floatGraph(G), norm = normalGen(mulberry32(2009));
  const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
  const total = SIM.n, sig = optSig(), gainText = optGainText(), labels = G.nodes.map(n => n.label);
  const corrText = (SIM.useMatrix ? 'set pair by pair' : `${Number(SIM.rho)} for every pair`) + corrCapText(capped);
  OPT.running = { done: 0, total };
  renderOptimisePanel();
  const step = () => {
    const k = Math.min(5000, total - tally.n);
    simulateChunk(fg, mean, L, G.alpha, k, norm, tally, { gain: gp.fn });
    OPT.running.done = tally.n;
    const pr = $('optProgress'); if (pr) pr.textContent = `${Math.round(100 * tally.n / total)}% done`;
    if (tally.n < total) setTimeout(step, 0);
    else { OPT.running = null; OPT.result = { tally, sig, labels, gainText, corrText }; renderOptimisePanel(); }
  };
  setTimeout(step, 0);
}

/* ---------- presentation mode ---------- */
function enterPresent() {
  if (!G.nodes.length || animating) return;
  if (hasErrors()) { flashMessage('Fix the errors under the canvas before presenting.'); return; }
  presenting = true;
  document.body.classList.add('present');
  if (mode !== 'test') setMode('test', true);
  $('presentBar').hidden = false;
  renderAll();
  setTimeout(fitView, 30);
  $('canvas').focus({ preventScroll: true });
}
function exitPresent() {
  presenting = false;
  document.body.classList.remove('present');
  $('presentBar').hidden = true;
  renderAll();
  setTimeout(fitView, 30);
}
/* Presentation mode shows the end of the test in two presses of Next (1.3.5): the last step's own sentence first, then
   the "Stopped" or "Finished" caption. Up to 1.3.4 the stop entry, pushed in the same call as the last rejection,
   hid that sentence. presentEndShown is true once the end caption has been asked for; a step, Back or Reset clears it. */
let presentEndShown = false;
/* the stop entry is the last log entry and the step before it has a sentence of its own */
function presentEndPending() { return !!(T && T.log.length > 1 && T.log[T.log.length - 1].stop && T.log[T.log.length - 2].data && !presentEndShown); }
function presentCaption() {
  if (!T) return '';
  const last = T.log.length ? (presentEndPending() ? T.log[T.log.length - 2] : T.log[T.log.length - 1]) : null;
  const pl = plainWords();
  if (last && pl && last.stop) {
    /* plain language: the end of the test without "rejected" or "local level" */
    const left = T.st.ids.map(id => nodeById(id));
    if (!left.length) return 'Finished: every question is claimed.';
    const noP = left.filter(n => parseP(n.p) == null || Number.isNaN(parseP(n.p)));
    return `Finished: no question left can be claimed. Not claimed: ${joinWords(left.map(n => n.label))}.` + (noP.length ? ` No p-value for ${joinWords(noP.map(n => n.label))}.` : '');
  }
  if (last) return plain && last.data ? plainStepText(last.data, G.alpha) : (last.stop ? last.text : last.text + (last.gave ? ' ' + last.gave : ''));
  const R = rejectableIds(T.st, pOf, G.alpha).map(id => nodeById(id).label);
  if (manual) return touchWords(pl ? 'What if mode: click any question to suppose it succeeds.' : 'What if mode: click any hypothesis to reject it.');
  if (pl) return R.length ? `Each question is checked against its share. ${joinWords(R)} can be claimed now: ${touchWords('press Next, or click one.')}` : 'No question can be claimed with these p-values.';
  return R.length ? `Each hypothesis is tested at its level (weight × α). ${joinWords(R)} can be rejected now: ${touchWords('press Next, or click one.')}` : 'No hypothesis can be rejected with these p-values.';
}
function updatePresentBar() {
  if (!presenting) return;
  $('presentCaption').textContent = presentCaption();
  const busy = animating || (T && T.running), done = !T || T.done || !T.st.ids.length;
  $('presentBar').querySelector('[data-action="pres-next"]').disabled = busy || (done && !presentEndPending()) || manual || !T;
  $('presentBar').querySelector('[data-action="pres-back"]').disabled = busy || !T || !T.history.length;
  /* Reset waits for the test (1.4.34): up to 1.4.33 it replaced the test while a step's dots moved, and the step then
     finished on the new test, giving a wrong result */
  $('presentBar').querySelector('[data-action="pres-reset"]').disabled = testBusy();
}
/* Next and Back in presentation mode (the buttons and the arrow keys) */
function presentNext() {
  /* not while Run test is running (1.4.34): up to 1.4.33 Next between its steps started a second stepping */
  if (testBusy()) return;
  if (presenting && presentEndPending()) { presentEndShown = true; updatePresentBar(); return; }
  presentEndShown = false; stepOnce(false);
}
function presentBack() {
  if (presenting && presentEndShown) { presentEndShown = false; updatePresentBar(); return; }
  presentEndShown = false; stepBack();
}
$('presentBtn').addEventListener('click', enterPresent);
$('presentBar').addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const act = b.dataset.action;
  if (act === 'pres-next') presentNext();
  else if (act === 'pres-back') presentBack();
  else if (act === 'pres-reset') { if (testBusy()) return; presentEndShown = false; T = newTest(); renderAll(); }
  else if (act === 'pres-exit') exitPresent();
});

/* ---------- step-by-step beamer export ---------- */
function stepFrames(panels) {
  /* Use the steps taken in Test mode if there are any; otherwise run the procedure on the p-values.
     panels: an entangled graph drawn as side-by-side panels at every step instead of the All view */
  const states = [];
  let st = stateFromGraph(G), rejected = new Map(), caps = [];
  /* entangled graph: every frame is the All view (vector of component weights, one line style per component) */
  const rejVec = new Map();
  const bendsOf = st.ent ? st.ent.comps.map((_, k) => new Map(entViewGraph(G, k).edges.map(e => [gKey(e.from, e.to), e.bend]))) : null;
  /* rejected hypotheses with the component weights they had when rejected, for the panels */
  const rejWithVec = rej => new Map([...rej].map(([id, k]) => [id, { step: k, wvec: rejVec.get(id) }]));
  /* rejected hypotheses drawn as successes (1.4.21) */
  const green = showGreen();
  const entVM = (s, rej) => {
    const nodes = G.nodes.map(n => {
      const v = { id: n.id, label: n.label, x: n.x, y: n.y, ...nodeLook(n, G), p: n.p, group: n.group || '', color: n.color || '', w: s.w.get(n.id) || Q.ZERO, rejected: rej.has(n.id), claimed: green && rej.has(n.id) };
      v.wvec = rej.has(n.id) ? (rejVec.get(n.id) || s.ent.comps.map(cs => cs.w.get(n.id) || Q.ZERO)) : s.ent.comps.map(cs => cs.w.get(n.id) || Q.ZERO);
      return v;
    });
    const edges = [];
    s.ent.comps.forEach((cs, k) => { for (const [key, g] of cs.g) { if (Q.isZero(g)) continue; const [a, b] = key.split('>'); edges.push({ from: a, to: b, g, bend: bendsOf[k].has(key) ? bendsOf[k].get(key) : null, text: fmt(g), comp: k }); } });
    return { nodes, edges, all: true, n: s.ent.comps.length, c: s.ent.c };
  };
  const captionFor = (data) => data ? (plain ? plainStepText(data, G.alpha) : (data.manual ? `Rejected ${data.label} (what if).` : `Rejected ${data.label}: p = ${fmtNum(data.p)} ≤ ${fmtNum(data.level)}.`) + (data.gave.length ? ' Passed on: ' + data.gave.map(([to, q]) => `+${fmt(q)} to ${to}`).join(', ') + '.' : '')) : '';
  /* rejW (1.4.19): each rejected hypothesis's weight when it was rejected, for the steps picture and, from 1.4.20, the beamer frames */
  const rejW = new Map();
  const push = (s, rej, cap, data) => states.push({ st: s, rejected: new Map(rej), caption: cap, data: data || null, rejW: new Map(rejW) });
  push(st, rejected, 'Initial graph. Each hypothesis is tested at its level, weight × α.');
  if (mode === 'test' && T && T.closed && T.done) {
    /* A closed test has no rejection sequence: one overlay for the initial graph and one for the result. */
    const rej = G.nodes.filter(n => T.rejected.has(n.id)), not = G.nodes.filter(n => !T.rejected.has(n.id));
    rej.forEach((n, k) => { rejected.set(n.id, k + 1); const r = T.rejected.get(n.id); if (r && r.wvec) rejVec.set(n.id, r.wvec); });
    states[0].caption = `Initial graph (weights). Tested as a closed test with ${testType() === 'simes-mixture' ? 'weighted Simes tests within groups, combined by Bonferroni,' : TEST_TYPES[testType()] + ' tests'} for every intersection hypothesis.`;
    push(st, rejected, `${TEST_TYPES[testType()]} closed test at α = ${fmtNum(G.alpha)}: rejected ${rej.length ? joinWords(rej.map(n => n.label)) : 'nothing'}${not.length ? `; not rejected ${joinWords(not.map(n => n.label))}` : ''}.`);
    return states.map(({ st: s, rejected: rj, caption }) => {
      const vm = s.ent ? entVM(s, rj) : {
        nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, ...nodeLook(n, G), p: n.p, group: n.group || '', color: n.color || '', w: n.w, rejected: rj.has(n.id), claimed: green && rj.has(n.id) })),
        edges: [...s.g.entries()].filter(([, g]) => !Q.isZero(g)).map(([k, g]) => { const [a, b] = k.split('>'); const o = edgeOf(a, b); return { from: a, to: b, g, bend: o ? o.bend : null, text: fmt(g) }; })
      };
      return Object.assign({ vm, layout: layoutEdges(vm), caption, alpha: G.alpha }, panels && s.ent ? { panels: componentPanels(G, s, rejWithVec(rj), fmt, 0, green) } : {});
    });
  }
  const steps = (mode === 'test' && T && T.log.some(l => l.data)) ? T.log.filter(l => l.data) : null;
  if (steps) {
    let cur = stateFromGraph(G), k = 0;
    /* only the steps already in the log: during a rejection's animation the history holds one step more (1.4.19) */
    for (const h of T.history.slice(0, steps.length)) {
      const next = T.history[T.history.indexOf(h) + 1];
      const after = next ? next.st : T.st;
      k++; rejected.set(h.id, k);
      { const r = T.rejected.get(h.id); if (r && r.wvec) rejVec.set(h.id, r.wvec); if (r && r.w) rejW.set(h.id, r.w); }
      push(after, rejected, captionFor(steps[k - 1].data), steps[k - 1].data);
      cur = after;
    }
    void cur;
  } else if (!isBonf()) {
    /* A closed test that has not been run (Design mode, or Test mode before Run test): no frames follow the Bonferroni graph,
       since the result is the closed test's (1.4.24). Run test adds the frame with the result (the branch above). */
    /* What if explores the Bonferroni graph, so its first frame keeps that caption */
    if (!(mode === 'test' && manual)) states[0].caption = `Initial graph (weights). Tested as a closed test with ${testType() === 'simes-mixture' ? 'weighted Simes tests within groups, combined by Bonferroni,' : TEST_TYPES[testType()] + ' tests'} for every intersection hypothesis.`;
  } else {
    let k = 0;
    for (;;) {
      const c = findCandidate(st, pOf, G.alpha);
      if (!c) break;
      const before = st; st = rejectNode(st, c.id); k++; rejected.set(c.id, k); rejW.set(c.id, before.w.get(c.id) || Q.ZERO);
      const n = nodeById(c.id);
      if (before.ent) rejVec.set(c.id, before.ent.comps.map(cs => cs.w.get(c.id) || Q.ZERO));
      const gave = flowAmounts(before, c.id).map(f => [nodeById(f.to).label, f.total]);
      const d = { label: n.label, p: c.p, level: c.level, manual: false, wj: before.w.get(c.id), gave, now: st.ids.map(l => [nodeById(l).label, Q.toNum(st.w.get(l)) * G.alpha]) };
      push(st, rejected, captionFor(d), d);
    }
  }
  const rem = states.length > 1 ? G.nodes.filter(n => !states[states.length - 1].rejected.has(n.id)).map(n => n.label) : [];
  /* "Final result" only once the procedure has stopped (Bretz et al., 2009, Algorithm 1, p. 591, steps 2 and 4): after the automatic run, or after a
     step-through that has finished. Part way through a step-through, or in What if (rejections chosen by hand, nothing
     tested), the last caption names the hypotheses still open (1.4.24) */
  const finished = !steps || (T.done && !manual);
  if (states.length > 1) states[states.length - 1].caption += finished ? (rem.length ? ` Final result: ${joinWords(rem)} not rejected.` : ' Final result: all hypotheses rejected.') : (rem.length ? ` Still open: ${joinWords(rem)}.` : ' All hypotheses rejected.');
  return states.map(({ st: s, rejected: rej, caption, data, rejW: rw }) => {
    const vm = s.ent ? entVM(s, rej) : {
      nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, ...nodeLook(n, G), p: n.p, group: n.group || '', color: n.color || '', w: rej.has(n.id) ? Q.ZERO : (s.w.get(n.id) || Q.ZERO), rejected: rej.has(n.id), claimed: green && rej.has(n.id) })),
      edges: [...s.g.entries()].filter(([, g]) => !Q.isZero(g)).map(([k, g]) => { const [a, b] = k.split('>'); const o = edgeOf(a, b); return { from: a, to: b, g, bend: o ? o.bend : null, text: fmt(g) }; })
    };
    /* a rejected hypothesis shows the weight it was rejected at, as on the drawing in Test mode (up to 1.4.19 the beamer frames
       showed its starting weight) */
    if (!s.ent) for (const n of vm.nodes) if (n.rejected) { const r = G.nodes.find(x => x.id === n.id); n.w = rw.has(n.id) ? rw.get(n.id) : r ? r.w : Q.ZERO; }
    return Object.assign({ vm, layout: layoutEdges(vm), caption, alpha: G.alpha, data, rejW: rw }, panels && s.ent ? { panels: componentPanels(G, s, rejWithVec(rej), fmt, 0, green) } : {});
  });
}

/* All the steps in one picture (1.4.19): the graph at the start and after each rejection, as panels with a short caption
   under each. Captions (Niamh's choice D4): the p-value and the level in the statistician view, plain words in the clinician
   view. The steps are those of the beamer export: the ones taken in Test mode, or else the full run on the typed p-values. */
function stepCaption(d, pl) {
  if (!d) return pl ? 'Starting shares' : 'Initial graph';
  if (d.manual) return pl ? `If ${d.label} succeeds` : `After ${d.label} is rejected (what if)`;
  /* non-breaking spaces keep "p = 0.012 ≤ 0.01667" on one line when a caption wraps */
  return pl ? `After ${d.label} is claimed` : `After ${d.label} is rejected (p\u00a0=\u00a0${fmtNum(d.p)}\u00a0≤\u00a0${fmtNum(d.level)})`;
}
function stepPanels() {
  const pl = plainWords();
  let frames = stepFrames(false);
  /* What if ignores the p-values: until a hypothesis is rejected by hand there are no steps to draw */
  if (whatIfWaiting()) frames = frames.slice(0, 1);
  /* stepFrames already gives a rejected hypothesis the weight it was rejected at (1.4.20) */
  return frames.map(f => ({ vm: f.vm, layout: f.layout, title: stepCaption(f.data, pl) }));
}
function whatIfWaiting() { return mode === 'test' && manual && !(T && T.log.some(l => l.data)); }
/* The steps picture is drawn for the Bonferroni step-through and, from 1.4.20, for What if under a closed test: What if
   (Bonferroni graph) rejects by the graph's own update, which gives the weights of the hypotheses left whichever test is
   used (Bretz et al., 2011, section 2, Algorithm 1, p. 896), and the beamer frames already drew those steps */
function stepsAllowed() { return isBonf() || (mode === 'test' && manual && !!T && !T.closed); }
/* Why there is no steps picture: nothing to test, or nothing rejected */
function stepsMissingText() {
  if (whatIfWaiting()) return touchWords(plainWords() ? 'Click a question on the drawing to see what happens if it succeeds.' : 'In What if, click a hypothesis on the drawing to reject it first.');
  const anyP = G.nodes.some(n => { const v = parseP(n.p); return v != null && !Number.isNaN(v); });
  if (!anyP) return 'Type the p-values in the Test tab first.';
  return plainWords() ? 'No question is claimed with these p-values, so there are no steps to draw.' : 'No hypothesis is rejected with these p-values, so there are no steps to draw.';
}

/* ---------- export panel ---------- */
function initExportPanel() {
  $('tab-export').innerHTML = `<h2>Export and share</h2>
  <p class="small muted">Pictures and TikZ show the graph as it is on the canvas, including any test progress. R code describes the initial graph.<span id="sbsNote" hidden> For an entangled graph, "Graphs side by side" draws each component graph on its own, as Maurer and Bretz (2013) do in their Fig. 2.</span></p>
  <div class="form"><label for="fileName">File name <span class="hint">Used for the downloads in this tab and for the Download button. Filled in from the title until you change it. Clear it to follow the title again.</span><input class="txt" id="fileName" value="${DEFAULT_FILE}" maxlength="80" autocomplete="off" spellcheck="false"></label></div>
  <div class="export-grid">
    <button class="btn" data-export="png">Picture (PNG)</button>
    <button class="btn" data-export="sbs" hidden>Graphs side by side (PNG)</button>
    <button class="btn" data-export="steps" hidden>Steps side by side (PNG)</button>
    <button class="btn" data-export="link">Share link</button>
    <button class="btn" data-export="json">Save as a file</button>
    <button class="btn" data-export="load">Open a saved graph</button>
    <button class="btn" data-export="cite">How to cite</button>
  </div>
  <p class="small muted" id="stepsNote" hidden>Steps side by side is for the Bonferroni step-through. A closed test has no steps to draw. In the Test tab, What if draws the hypotheses you reject by hand.</p>
  <label class="chk" id="ptitleRow" hidden><input type="checkbox" id="ptitleToggle" checked> Put the title on the pictures (PNG, SVG and TikZ)</label>
  <label class="chk adv" id="greenRow"><input type="checkbox" id="greenToggle"> Draw rejected hypotheses in green, with a tick, on the drawing and in the pictures</label>
  <div class="adv">
  <h3>For documents and slides</h3>
  <div class="export-grid">
    <button class="btn" data-export="sap">SAP / protocol text</button>
    <button class="btn" data-export="beamer">Beamer: step by step</button>
    <button class="btn" data-export="tikz">LaTeX (TikZ)</button>
    <button class="btn" data-export="svg">Vector picture (SVG)</button>
  </div>
  <label class="chk" id="stepsRow" hidden><input type="checkbox" id="stepsToggle"> Draw the steps side by side in the SVG and TikZ exports</label>
  <label class="chk" id="sbsRow" hidden><input type="checkbox" id="sbsToggle"> Draw the component graphs side by side (Maurer and Bretz 2013, Fig. 2) in the SVG, TikZ and beamer exports</label>
  <h3>For R</h3>
  <div class="export-grid">
    <button class="btn" data-export="graphicalmcp">graphicalMCP</button>
    <button class="btn" data-export="gmcp">gMCP</button>
  </div>
  </div>
  <p class="small muted clinician-only">LaTeX, R code and SAP text are for the statistician. Untick Plain language to see them.</p>
  <div id="exportOut" class="form" aria-live="polite"></div>`;
}
/* The side-by-side button, note and tick box show for an entangled graph only. The steps picture, its tick box (1.4.19)
   show for an ordinary graph with the Bonferroni step-through, and from 1.4.20 in What if under a closed test
   (stepsAllowed); otherwise, for a closed test, a line says why they are missing. */
function updateExportPanel() {
  const ent = isEntangled(G), b = document.querySelector('#tab-export [data-export="sbs"]');
  if (b) b.hidden = !ent;
  const stp = !ent && stepsAllowed(), sb = document.querySelector('#tab-export [data-export="steps"]');
  if (sb) sb.hidden = !stp;
  const sr = $('stepsRow'); if (sr) sr.hidden = !stp;
  const sn = $('stepsNote'); if (sn) sn.hidden = ent || stepsAllowed();
  const st = $('stepsToggle'); if (st) st.checked = stepsSideBySide;
  const r = $('sbsRow'); if (r) r.hidden = !ent;
  const n = $('sbsNote'); if (n) n.hidden = !ent;
  const t = $('sbsToggle'); if (t) t.checked = sideBySide;
  const pr = $('ptitleRow'); if (pr) pr.hidden = !G.title;
  const pt = $('ptitleToggle'); if (pt) pt.checked = titleOnPics;
  const gt = $('greenToggle'); if (gt) gt.checked = greenRejected;
  /* the box follows the title; it is left alone only while the user is typing in it */
  const fn = $('fileName'); if (fn && (document.activeElement !== fn || fileNameTyped == null)) fn.value = fileBase();
  fileLabels();
}
/* The names on the Download buttons, updated in place as the File name box changes. The tab is not drawn again, and a label
   is rewritten only when it changes, so a press on a Download button that ends the typing lands on that button (WebKit drops
   a click whose button text was replaced between the press and the release). */
function fileLabels() { document.querySelectorAll('#tab-export button[data-end]').forEach(b => { const t = 'Download ' + fileFor(b.dataset.end); if (b.textContent !== t) b.textContent = t; }); }
/* The title for the PNG, SVG and TikZ pictures (1.4.18): empty when there is none or the Export tab's tick is off */
function picTitle() { return titleOnPics ? (G.title || '') : ''; }
/* File names (1.4.18). Up to 1.4.17 every download was multiplicity-graph with a fixed ending. Now the start of the name
   comes from the Export tab's File name box: the title as letters, digits and hyphens (at most 60 characters), or what the
   user typed there, or multiplicity-graph. The endings stay: -components, -steps, -gMCP and the file type (and from
   1.4.19 -all-steps for the steps picture). */
const DEFAULT_FILE = 'multiplicity-graph';
const FILE_LETTERS = { 'æ': 'ae', 'ø': 'o', 'ß': 'ss', 'œ': 'oe', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };
function fileSlug(title) {
  const s = readTitle(title).toLowerCase().replace(/[æøßœłđðþı]/g, c => FILE_LETTERS[c]).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  let t = s.slice(0, 60);
  /* cut at the last hyphen, unless that would leave less than 40 characters (one very long word) */
  if (s.length > 60 && s[60] !== '-' && t.lastIndexOf('-') >= 40) t = t.slice(0, t.lastIndexOf('-'));
  return t.replace(/-+$/, '');
}
/* A typed name: characters that file systems refuse become spaces, typed file endings are taken off, at most 80 characters.
   Cleaning a clean name changes nothing, so the label shown while typing is the one used after Enter. */
function cleanFileName(v) {
  let t = String(v || '').replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 80).replace(/^[.\s]+|[.\s]+$/g, '');
  while (/\.(png|svg|tex|r|json)$/i.test(t)) t = t.replace(/\.(png|svg|tex|r|json)$/i, '').replace(/[.\s]+$/, '');
  return t;
}
function fileBase() { return (fileNameTyped != null && cleanFileName(fileNameTyped)) || fileSlug(G.title) || DEFAULT_FILE; }
const fileFor = end => fileBase() + end;
/* The component graphs of the entangled graph on the canvas as side-by-side panels: the stored design graph with its
   symbolic labels, or in Test mode each component's current graph with the rejected hypotheses greyed */
function currentPanels() {
  const inTest = mode === 'test' && T;
  return componentPanels(G, inTest ? T.st : null, inTest ? T.rejected : null, fmt, 0, showGreen());
}
const SAVE_OK = ['png', 'svg', 'json', 'txt', 'md', 'html', 'csv'];
function canDownload(file) {
  const ext = file.split('.').pop().toLowerCase();
  if (dlCap) return SAVE_OK.includes(ext);
  if (dlCap === undefined) return isTop && !(window.claude && window.claude.use);
  return isTop;
}
async function resolveDownloads() {
  if (!(window.claude && typeof window.claude.use === 'function')) { dlCap = null; return; }
  try { dlCap = await window.claude.use('downloads'); } catch (e) { dlCap = null; }
  if (activeTab === 'export' && exportView && exportView !== 'load') showExport(exportView);
}
/* The sharing switch for a graph that came from multigrain: the gain function and multigrain's own
   numbers leave the app in a saved file, share link or SAP text only when it is on */
function optShareSwitch(what) {
  if (!G.opt || isEntangled(G)) return '';
  return `<label class="chk"><input type="checkbox" data-optshare="1" ${G.opt.share ? 'checked' : ''}> Include the gain function and multigrain's result in ${what}</label><p class="small muted">The gain function can encode commercially sensitive judgements and need not be disclosed (Spiers et al. 2026, p. 19). Off: ${what === 'the SAP text' ? 'the text says the graph was chosen by gain-function optimisation without giving the gain function' : 'only the graph is written'}.</p>`;
}
/* end: the file's ending (1.4.18), such as '.svg' or '-steps.tex'; null for no download. The name is read from the File
   name box when the button is pressed, so a name typed just before the press is used. */
function codeBlock(title, desc, code, end, mime) {
  const file = end ? fileFor(end) : null;
  const dl = file && canDownload(file);
  return `<h3>${esc(title)}</h3>${desc ? `<p class="small muted">${desc}</p>` : ''}
  <pre class="code" id="exportCode" tabindex="0">${esc(code)}</pre>
  <div class="row-actions"><button class="btn primary" data-action="copy">Copy</button>${dl ? `<button class="btn" data-action="download" data-end="${esc(end)}" data-mime="${mime}">Download ${esc(file)}</button>` : ''}</div>`;
}
function currentPicture() { const vm = buildVM(); return { vm, layout: layoutEdges(vm) }; }
/* maxPx (1.4.19, the steps picture): at most this many pixels, below twice screen resolution if need be, since Safari on an
   iPhone or iPad draws nothing on a canvas over about 16.7 million pixels. Without it, always twice screen resolution. */
function svgToPng(svgStr, maxPx) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = maxPx ? Math.min(2, Math.sqrt(maxPx / Math.max(1, img.naturalWidth * img.naturalHeight))) : 2, c = document.createElement('canvas');
      /* capped: rounded down, so the canvas stays within maxPx */
      const capped = maxPx && s < 2;
      c.width = capped ? Math.floor(img.naturalWidth * s) : Math.ceil(img.naturalWidth * s); c.height = capped ? Math.floor(img.naturalHeight * s) : Math.ceil(img.naturalHeight * s);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      /* with the program's name and version in a Software text chunk (1.4.38) */
      res(pngWithSoftware(c.toDataURL('image/png')));
    };
    img.onerror = () => rej(new Error('Could not draw the image.'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  });
}
function dataUrlToBlob(u) {
  const [head, b64] = u.split(',');
  const bin = atob(b64);
  return new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: head.slice(5).split(';')[0] });
}
/* After Download (1.4.4): on a touch screen, say where the file goes and what to do if nothing was saved, since a browser
   inside another app (a mail or chat app) can drop a download without a word. If the download throws, a note shows on
   any device; up to 1.4.3 nothing did. */
function downloadNote(btn, failed) {
  if (!btn || !(failed || touchScreen())) return;
  const row = btn.closest('.row-actions') || btn.parentElement;
  if (!row) return;
  const pic = btn.dataset.action === 'download-png';
  const other = pic ? (touchScreen() ? 'touch and hold the picture to save it.' : 'right-click the picture to save it.') : 'use Copy instead.';
  const text = failed ? `The file could not be saved here. ${other[0].toUpperCase()}${other.slice(1)}`
    : `On a phone or tablet the file goes to Downloads (on an iPhone or iPad, in the Files app). If nothing was saved, ${other}`;
  let p = row.nextElementSibling;
  if (!p || !p.classList.contains('dl-note')) { p = document.createElement('p'); p.className = 'small muted dl-note'; p.setAttribute('role', 'status'); row.after(p); }
  p.textContent = text;
}
/* Gives false when the download failed, so the Download button on the drawing, which has no note under it, can say so (1.4.12) */
async function download(name, mime, data, btn) {
  if (dlCap) {
    try { await dlCap.save({ filename: name, data }); }
    catch (err) {
      if (err && err.code === 'declined') return true;
      if (btn) btn.textContent = 'Saving is not available here: use Copy';
      return false;
    }
    return true;
  }
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    /* Safari on an iPhone or iPad asks before it downloads and reads the file only after the tap, so the file is kept
       for a minute (1.4.4; it was 5 seconds, and a slower tap saved nothing) */
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    downloadNote(btn, false);
    return true;
  } catch (e) { downloadNote(btn, true); return false; }
}
/* The Download button between Fit and Present, or beside More on a phone held upright (1.4.12). One press saves the
   picture that the Export tab's Picture (PNG) shows, the same file under the same name, with no preview first. On a
   touch screen a message on the drawing says where the file went, as the note under the Export tab's button does. Where
   this page cannot save files, the Export tab opens at the picture instead, with its note on saving it by hand. */
async function downloadPicture() {
  if (!G.nodes.length) { flashMessage('Add some hypotheses first.'); return; }
  if (!canDownload('x.png')) { setTab('export'); await showExport('png'); return; }
  const { vm, layout } = currentPicture();
  let url;
  try { url = await svgToPng(exportSVG(vm, layout, fmt, { title: picTitle() })); }
  catch (err) { flashMessage(err.message); return; }
  const name = fileFor('.png');
  const ok = await download(name, 'image/png', dataUrlToBlob(url), null);
  if (!ok) flashMessage(touchWords('The picture could not be saved here. Open the Export tab, press Picture (PNG), then right-click the picture to save it.'));
  else if (touchScreen()) flashMessage(`Look for ${name} in Downloads (on an iPhone or iPad, in the Files app).`);
}
async function showExport(kind) {
  exportView = kind;
  const out = $('exportOut');
  if (!out) return;
  if (!G.nodes.length && kind !== 'load') { out.innerHTML = '<p class="muted">Add some hypotheses first.</p>'; return; }
  const { vm, layout } = currentPicture();
  /* an entangled graph drawn as side-by-side panels: always for the "Graphs side by side" button, and for SVG, TikZ and beamer with the box ticked */
  const sbs = isEntangled(G) && (kind === 'sbs' || (sideBySide && (kind === 'svg' || kind === 'tikz' || kind === 'beamer')));
  const sbsDesc = 'Each component graph drawn on its own with the hypotheses in the same places, its name and share c underneath, in the style of Maurer and Bretz (2013), Fig. 2.';
  /* all the steps side by side (1.4.19): for the "Steps side by side" button, and for SVG and TikZ with its box ticked;
     only for an ordinary graph with the Bonferroni step-through or, from 1.4.20, What if under a closed test (stepsAllowed),
     and only when at least one hypothesis is rejected. Under a closed test outside What if the line under the buttons says
     why, so the picture's place is left empty (1.4.20); an entangled graph keeps the sentence. */
  const stepsWanted = !isEntangled(G) && stepsAllowed() && (kind === 'steps' || (stepsSideBySide && (kind === 'svg' || kind === 'tikz')));
  const stepP = stepsWanted ? stepPanels() : null, steps = !!(stepP && stepP.length > 1);
  if (kind === 'steps' && !steps) { out.innerHTML = stepsWanted ? `<p class="muted">${stepsMissingText()}</p>` : isEntangled(G) ? '<p class="muted">Steps side by side is for the Bonferroni step-through of an ordinary graph.</p>' : ''; return; }
  const stepsDesc = 'The graph at the start and after each rejection, in the order of the step-through, with the hypotheses in the same places (as in Bretz et al., 2009, Fig. 4).';
  if (kind === 'svg') {
    exportPayload = steps ? exportSVGPanels(stepP, fmt, { title: picTitle(), wrap: true }) : sbs ? exportSVGPanels(currentPanels(), fmt, { title: picTitle() }) : exportSVG(vm, layout, fmt, { title: picTitle() });
    out.innerHTML = codeBlock('SVG picture', (steps ? stepsDesc + ' ' : sbs ? sbsDesc + ' ' : stepsWanted ? stepsMissingText() + ' So this is the graph on its own. ' : '') + 'White background, no interface chrome. Scales to any size.', exportPayload, steps ? '-all-steps.svg' : sbs ? '-components.svg' : '.svg', 'image/svg+xml');
  } else if (kind === 'png' || kind === 'sbs' || kind === 'steps') {
    const s = steps ? exportSVGPanels(stepP, fmt, { title: picTitle(), wrap: true }) : sbs ? exportSVGPanels(currentPanels(), fmt, { title: picTitle() }) : exportSVG(vm, layout, fmt, { title: picTitle() });
    try {
      const url = await svgToPng(s, steps ? 16e6 : undefined);
      exportPayload = url;
      const dl = canDownload('x.png'), end = steps ? '-all-steps.png' : sbs ? '-components.png' : '.png';
      out.innerHTML = `<h3>${steps ? 'PNG picture: all the steps side by side' : sbs ? 'PNG picture: the component graphs side by side' : 'PNG picture'}</h3><p class="small muted">${steps ? stepsDesc + ' ' : sbs ? sbsDesc + ' ' : ''}Twice screen resolution, white background.${dl ? '' : ' ' + touchWords('Right-click (or long-press) the picture to save or copy it.')}</p>
        <img class="preview-img" id="pngPreview" alt="${steps ? 'All the steps of the test side by side as a PNG picture' : sbs ? 'The component graphs side by side as a PNG picture' : 'The graph as a PNG picture'}" src="${url}">
        ${dl ? `<div class="row-actions"><button class="btn primary" data-action="download-png" data-end="${end}">Download ${esc(fileFor(end))}</button></div>` : ''}`;
    } catch (err) { out.innerHTML = `<p class="err-text">✕ ${esc(err.message)}</p>`; }
  } else if (kind === 'tikz') {
    exportPayload = steps ? exportTikZPanels(stepP, { title: picTitle(), captions: true, comment: '% All the steps of the test side by side: the graph at the start and after each rejection.' }).text : sbs ? exportTikZPanels(currentPanels(), { title: picTitle() }).text : exportTikZ(vm, layout, { title: picTitle() });
    out.innerHTML = codeBlock('TikZ', (steps ? stepsDesc + ' One scope per panel. ' : sbs ? sbsDesc + ' One scope per panel. ' : stepsWanted ? stepsMissingText() + ' So this is the graph on its own. ' : '') + 'Same positions and curvature as the canvas (1 cm = 60 px). Paste into a LaTeX or beamer document.' + (!sbs && vm.all ? ' All view: one line style per component and a key below the picture.' : '') + (tikzSpreadWanted(steps ? stepP.map(p => p.vm) : sbs ? currentPanels().map(p => p.vm) : [vm]) ? ' With Keep circles round and descriptions, the places are spread out a little, so no weight is hidden under a description.' : ''), exportPayload, steps ? '-all-steps.tex' : sbs ? '-components.tex' : '.tex', 'text/x-tex');
  } else if (kind === 'graphicalmcp') {
    exportPayload = exportGraphicalMCP(G);
    out.innerHTML = codeBlock('R code for graphicalMCP', !isEntangled(G) && testType() === 'simes-mixture' ? 'Initial graph, plus the test call when every hypothesis has a p-value. The call uses test_groups, which is graphicalMCP\'s own Simes within groups, Bonferroni between test, so its results match the Sketchpad\'s.' : isEntangled(G) ? 'graphicalMCP has no entangled graph object. The code builds each component and gives the intersection weights of the whole procedure, with a Bonferroni closed test by hand when every hypothesis has a p-value.' : 'Initial graph, plus the test call when every hypothesis has a p-value. For the parametric test, each block of known correlations becomes a test group. For Simes within groups, read the note in the code: graphicalMCP\'s grouped Simes test is the Sketchpad\'s Simes within groups, Bonferroni between, which can reject more.', exportPayload, '.R', 'text/plain');
  } else if (kind === 'gmcp') {
    exportPayload = exportGMCP(G);
    out.innerHTML = codeBlock('R code for gMCP', isEntangled(G) ? 'Builds each component with matrix2graph() and joins them as an entangledMCP object. gMCP tests an entangled graph with Bonferroni only, so the code also prints the intersection weights to check a closed test by hand.' : testType() === 'simes-mixture' ? 'Builds the graph with matrix2graph(). gMCP has no Simes within groups, Bonferroni between test, so there is no test call: use the graphicalMCP code for the test.' : 'Builds the graph with matrix2graph(), and tests it when every hypothesis has a p-value.', exportPayload, '-gMCP.R', 'text/plain');
  } else if (kind === 'json') {
    exportPayload = JSON.stringify(G.opt && G.opt.share ? serializeGraph(G) : stripOptimisation(serializeGraph(G)), null, 2);
    out.innerHTML = optShareSwitch('the file') + codeBlock('Graph file (JSON)', 'Keeps labels, exact weights, positions, curvature, p-values, &alpha; and the Test tab&rsquo;s interval inputs. Open it again with "Open a saved graph".', exportPayload, '.json', 'application/json');
  } else if (kind === 'link') {
    const token = encodeShare(G);
    if (isTop) {
      exportPayload = location.href.split('#')[0] + '#' + token;
      out.innerHTML = optShareSwitch('the link') + codeBlock('Share link', 'The whole graph is stored in the link itself, so nothing is uploaded. Anyone opening it sees this graph.', exportPayload, null);
    } else {
      exportPayload = '#' + token;
      out.innerHTML = codeBlock('Share code', 'The whole graph is stored in this code, so nothing is uploaded. Add it to the end of this page\'s link (no spaces) to share the graph, or paste it into "Open a saved graph".', exportPayload, null);
    }
  } else if (kind === 'beamer') {
    const frames = stepFrames(sbs);
    exportPayload = exportBeamer(frames, G.title || 'Graphical multiple testing procedure');
    out.innerHTML = codeBlock('Beamer frame, one overlay per rejection', `${sbs ? sbsDesc + ' Every overlay is the panel set at that step, with each component graph\'s own level under its hypotheses. ' : ''}${frames.length} overlay${frames.length === 1 ? '' : 's'}: the initial graph${frames.length > 1 ? ` and ${frames.length - 1} rejection${frames.length > 2 ? 's' : ''}` : ''}. ${mode === 'test' && T && T.closed && T.done ? 'A closed test has no rejection order, so the second overlay shows the final result.' : mode === 'test' && T && T.step && !T.closed ? 'Follows the steps you have taken in Test mode.' : !isBonf() ? (mode === 'test' && manual ? touchWords('What if has no steps yet. Click a hypothesis on the drawing to reject it.') : mode === 'test' && T && T.closed && !T.done ? 'The closed test is still running. Export again when it has finished to add a frame with its result.' : 'A closed test has no rejection order. Run the test in the Test tab to add a frame with its result.') : 'Follows the automatic run of the Bonferroni graph on the entered p-values.'} ${G.title ? 'The frame title is the graph\'s title. ' : ''}Works with the Metropolis theme. Add the \\usetikzlibrary line to the preamble.`, exportPayload, sbs ? '-components-steps.tex' : '-steps.tex', 'text/x-tex');
  } else if (kind === 'sap') {
    const sap = sapText(G, { sampleSize: ssForSap() });
    const textAll = sapPlainText(sap) + '\n\n' + sap.tables.map(tableToTSV).join('\n\n') + '\n\n' + sapRefsText(sap);
    exportPayload = textAll;
    sapHTML = sapParasHTML(sap) + sap.tables.map(tableToHTML).join('') + sapRefsHTML(sap);
    out.innerHTML = optShareSwitch('the SAP text') + `<h3>Multiplicity strategy for a SAP or protocol</h3>
      <p class="small muted">Describes the initial graph with the test type${G.test && G.test.type !== 'bonferroni' ? ' (closed test)' : ''} and the ${G.sided === 'two' ? 'two' : 'one'}-sided &alpha; set in the toolbar. Edit the wording to suit the document. The descriptions and groups in each hypothesis's panel feed into it. Check the stated assumptions against the trial's test statistics before using it. Fill in the [square-bracket placeholders], and number the tables and figure to match your document. Figure [X] is the graph, which you can export as PNG or SVG from this tab.${G.sided === 'two' && G.test && G.test.type !== 'bonferroni' ? ' <b>Two-sided p-values with a closed test:</b> this controls the two-sided error rate, but not a one-sided rate of &alpha;/2 for claims of benefit, since an effect in the harmful direction can help other hypotheses to be rejected. For directional claims, set the toolbar to one-sided p-values and halve &alpha;.' : ''}</p>
      <div class="sap" id="sapText">${sapParasHTML(sap)}</div>
      <div class="row-actions"><button class="btn primary" data-action="copy-sap-text">Copy text</button></div>
      ${sap.tables.map((t, i) => `<div class="mx-scroll sap-table" id="sapTable${i}"><p class="small"><b>${esc(t.title)}</b></p><table class="t"><thead><tr>${t.header.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map((c, k) => k === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}
      <div class="sap" id="sapRefs">${sapRefsHTML(sap)}</div>
      <div class="row-actions"><button class="btn" data-action="copy-sap-tables">Copy tables</button><button class="btn" data-action="copy-sap-all">Copy everything</button></div>
      <p class="small muted">Copied tables paste into Word as real tables, and into Pages, Excel or a text editor as tab-separated text.</p>`;
  } else if (kind === 'cite') {
    /* How to cite (1.4.38; plan of 9 December): the Sketchpad's citation and BibTeX, a sentence for the paper with its
       references, and what to keep with the paper. The three buttons at the end open the exports above as they are. */
    const cs = citeSentence(G);
    exportPayload = citeText();
    out.innerHTML = `<h3>How to cite</h3>
      <p class="small muted">For a paper, a poster or a report. Copy what you need.</p>
      <p class="small"><b>The Sketchpad</b></p>
      <div class="sap" id="citeText"><p>${esc(citeText())}</p></div>
      <div class="row-actions"><button class="btn primary" data-action="copy-cite" data-what="text" aria-label="Copy the citation">Copy</button></div>
      <pre class="code" id="citeBib" tabindex="0">${esc(citeBibTeX())}</pre>
      <div class="row-actions"><button class="btn" data-action="copy-cite" data-what="bib" aria-label="Copy the BibTeX entry">Copy</button></div>
      <p class="small"><b>A sentence for the paper</b></p>
      <div class="sap" id="citeSentence"><p>${esc(cs.text)}</p></div>
      <div class="row-actions"><button class="btn" data-action="copy-cite" data-what="sentence" aria-label="Copy the sentence">Copy</button></div>
      <p class="small muted">Edit it to suit the paper.<span class="adv"> The SAP / protocol text describes the procedure in full.</span></p>
      <div class="sap" id="citeRefs"><p><b>References</b></p>${cs.refs.map(r => `<p class="small">${esc(r)}</p>`).join('')}</div>
      <div class="row-actions"><button class="btn" data-action="copy-cite" data-what="refs" aria-label="Copy the references">Copy</button></div>
      <p class="small"><b>Keep the graph with the paper</b></p>
      <p class="small muted">A share link is too long to print, and it always opens in the newest version of the Sketchpad. For the supplementary material, use one of these:</p>
      <ul class="cite-keep">
        <li><button class="btn small" data-export="json">Save as a file</button> The whole graph, with its note and the version that made it. Anyone can open it in the Sketchpad.</li>
        <li class="adv"><button class="btn small" data-export="graphicalmcp">R code for graphicalMCP</button> Rebuilds the graph in R without the Sketchpad.</li>
        <li><button class="btn small" data-export="link">Share link</button> For the online version of the paper, as a hyperlink.</li>
      </ul>${APP_DOI ? `
      <p class="small muted">Every version of the Sketchpad from 1.4.37 on is kept on Zenodo (<a class="ext" href="https://doi.org/${esc(APP_DOI)}" target="_blank" rel="noopener">doi:${esc(APP_DOI)}</a>). To open the graph in the version you used (${esc(APP_VERSION)}), download that version there and open index.html.</p>` : ''}`;
  } else if (kind === 'load') {
    out.innerHTML = `<h3>Open a saved graph</h3>
      <label for="loadFile" class="small"><b>From a JSON file</b><br><input type="file" id="loadFile" accept=".json,application/json"></label>
      <label for="loadText"><b class="small">Or paste JSON, a share link or a share code</b><textarea class="txt" id="loadText" rows="4"></textarea></label>
      <div class="row-actions"><button class="btn primary" data-action="load-text">Open</button></div>
      <div id="loadMsg" aria-live="polite"></div>
      ${det('det-xfmt', 'File format for R and multigrain', `<p class="small muted">Besides its own saved files, the Sketchpad opens this simple JSON. <code>label</code>, <code>group</code>, <code>p</code> and <code>source</code> are optional. Hypotheses in a group get matching colours. Rows of <code>transitions</code> are "from", columns are "to", in the same order as the hypotheses.</p>
<pre class="code" id="xfmtCode">${esc(JSON.stringify({ format: 'multiplicity-graph', version: 1, source: 'multigrain 1.0.0', alpha: 0.025, hypotheses: [{ name: 'H1', label: 'Dose 1, primary', weight: 0.5, group: 'primary' }, { name: 'H2', label: 'Dose 1, secondary', weight: 0.5, group: 'secondary' }], transitions: [[0, 1], [1, 0]] }, null, 2))}</pre>
<p class="small muted">The R function <code>sketchpad_json()</code> (supplied with the Sketchpad, and copied into the script the Optimise tab writes) writes this from a multigrain <code>graph_optimise()</code> result. Its file also carries an optional <code>optimisation</code> block (gain function, multigrain's expected gain and powers, the inputs and the starting graph). When it is present, the Optimise tab shows the result against a fresh estimate, and multigrain's 0.001 weights appear as ε.</p>`)}`;
  }
}
function loadFromText(txt) {
  const msg = $('loadMsg');
  try {
    txt = txt.trim();
    const m = /#?(g1[A-Za-z0-9_-]+)\s*$/.exec(txt);
    let o;
    if (txt.startsWith('{')) { o = JSON.parse(txt); if (isExchangeFormat(o)) o = fromExchangeFormat(o, autoPositions, i => PALETTE[i % 8][1]); }
    else if (m) o = decodeShare(m[1]);
    else throw new Error('Paste a saved JSON graph, a share link or a share code.');
    /* while a test is running nothing opens (1.4.33): no message here, and the old graph's optimisation is not applied again */
    if (!loadGraph(o)) { if (msg) msg.innerHTML = ''; return; }
    if (msg) msg.innerHTML = `<p class="ok-text">✓ Opened a graph with ${G.nodes.length} hypotheses.</p>`;
    if (G.opt) applyImportedOptimisation(G.opt);
  } catch (err) {
    if (msg) msg.innerHTML = `<p class="err-text" role="alert">✕ ${esc(err.message.startsWith('Unexpected') ? 'That text is not valid JSON.' : err.message)}</p>`;
  }
}
/* Copies text and an HTML version together, so Word gets a table and plain editors get tab-separated text */
function copyRich(text, html, btn, elId) {
  const done = () => { if (btn) { const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = t; }, 1400); } };
  const fallbackText = () => copyText(text, btn, elId);
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) });
      navigator.clipboard.write([item]).then(done, fallbackText);
    } else fallbackText();
  } catch (e) { fallbackText(); }
}
function copyText(text, btn, preId) {
  const done = () => { if (btn) { const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = t; }, 1400); } };
  const fallback = () => {
    const pre = $(preId || 'exportCode');
    if (pre) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    if (btn) { btn.textContent = 'Selected: press Ctrl+C'; setTimeout(() => { btn.textContent = 'Copy'; }, 2500); }
  };
  try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
}


/* ---------- Compare tab: the graph on the canvas (A) against a kept graph, a template or a pasted graph (B) ---------- */
let KEPT = [];
const CMP = { with: '', matchBy: 'label', pasted: '', pasteMsg: '', test: null, power: null, running: null, error: '' };
/* A kept graph needs a list of hypotheses (1.4.36, stress test F8): up to 1.4.35 one without it in browser storage broke the
   Compare tab each time it opened */
function loadKept() { try { const v = JSON.parse(store.get('mgs-kept') || '[]'); KEPT = Array.isArray(v) ? v.filter(k => k && k.graph && k.name && Array.isArray(k.graph.nodes)) : []; } catch (e) { KEPT = []; } }
function saveKept() { store.set('mgs-kept', JSON.stringify(KEPT)); }
/* Parses a pasted share link, share code, saved file or exchange file into a serialized graph */
function parseGraphText(txt) {
  txt = (txt || '').trim();
  const m = /#?(g1[A-Za-z0-9_-]+)\s*$/.exec(txt);
  let o;
  if (txt.startsWith('{')) { o = JSON.parse(txt); if (isExchangeFormat(o)) o = fromExchangeFormat(o, autoPositions, i => PALETTE[i % 8][1]); }
  else if (m) o = decodeShare(m[1]);
  else throw new Error('Paste a saved JSON graph, a share link or a share code.');
  return serializeGraph(deserializeGraph(o, false, 1).G);
}
/* The graph B as {name, graph (serialized)} or null */
function compareTarget() {
  const w = CMP.with;
  if (w.startsWith('kept:')) { const k = KEPT[+w.slice(5)]; return k ? { name: k.name, graph: k.graph } : null; }
  if (w.startsWith('tpl:')) {
    const key = w.slice(4);
    let o = null;
    if (key === 'cycle') o = cycleTemplate(Math.max(2, Math.min(12, starterM)));
    else if (key === 'truncatedHolm') o = truncatedHolmTemplate();
    else if (key.startsWith('ent:') && ENTANGLED_TEMPLATES[key.slice(4)]) o = entangledTemplateJSON(key.slice(4));
    else if (TEMPLATES[key]) o = templateJSON(key);
    if (!o) return null;
    const name = key === 'cycle' ? 'Cycle graph' : key === 'truncatedHolm' ? 'Truncated Holm' : key.startsWith('ent:') ? ENTANGLED_TEMPLATES[key.slice(4)].name : TEMPLATES[key].name;
    return { name, graph: serializeGraph(deserializeGraph(o, false, 1).G) };
  }
  if (w === 'paste' && CMP.pasted) { try { return { name: 'Pasted graph', graph: parseGraphText(CMP.pasted) }; } catch (e) { return null; } }
  return null;
}
function cmpSig() { const t = compareTarget(); return snapshot() + '|' + CMP.matchBy + '|' + (t ? JSON.stringify(t.graph) : ''); }
/* Picture of a serialized graph, as an inline SVG */
function graphPicture(S) {
  const Gx = deserializeGraph(S, false, 1).G;
  const vm = isEntangled(Gx) ? designAllVM(Gx) : {
    nodes: Gx.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, ...nodeLook(n, Gx), p: n.p, w: n.w, color: n.color || '', group: n.group || '', wexpr: n.wexpr || '', rejected: false })),
    edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, expr: e.expr, text: e.expr ? exprDisplay(e.expr) : fmt(e.g) }))
  };
  return exportSVG(vm, layoutEdges(vm), fmt).replace(/<svg /, '<svg class="cmp-pic" ').replace(/ width="[^"]*" height="[^"]*"/, '');
}
function cmpInvalidate() { CMP.test = null; CMP.power = null; CMP.error = ''; }
function renderComparePanel() {
  const el = $('tab-compare');
  if (!el) return;
  preserveFocus(el, () => {
    const A = serializeGraph(G);
    const T = compareTarget();
    const keptOpts = KEPT.map((k, i) => `<option value="kept:${i}" ${CMP.with === 'kept:' + i ? 'selected' : ''}>${esc(k.name)} (${k.graph.nodes.length})</option>`).join('');
    const tplOpts = Object.entries(TEMPLATES).map(([k, t]) => `<option value="tpl:${k}" ${CMP.with === 'tpl:' + k ? 'selected' : ''}>${esc(t.name)}</option>`).join('') + `<option value="tpl:truncatedHolm" ${CMP.with === 'tpl:truncatedHolm' ? 'selected' : ''}>Truncated Holm (γ)</option><option value="tpl:cycle" ${CMP.with === 'tpl:cycle' ? 'selected' : ''}>Cycle graph</option>`;
    /* The clinician view hides the Power tab (1.4.3). So with Plain language on, the opening line names only the Test tab,
       and the power note below says how to see the Power tab's settings. */
    let h = `<h2>Compare two graphs</h2>
      <p class="small muted">A is the graph on the canvas. Keep a copy of it, change it, and compare the two. You can also compare it with a template or a pasted graph. ${plain ? 'Tests use the settings from the Test tab for both graphs.' : 'Tests and power use the settings from the Test and Power tabs for both graphs.'}</p>
      <div class="row-actions" style="align-items:center"><input class="txt" id="cmpKeepName" placeholder="Name for the current graph" style="flex:1;min-width:10em" value="${esc(CMP.keepName || '')}" aria-label="Name for the kept copy"><button class="btn small primary" data-action="cmp-keep" ${G.nodes.length ? '' : 'disabled'}>Keep a copy of A</button></div>`;
    if (KEPT.length) h += `<table class="t"><thead><tr><th scope="col">Kept graph</th><th scope="col">Hyp.</th><th scope="col">Kept on</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${KEPT.map((k, i) => `<tr><td><input id="cmp-name-${i}" data-cmp-name="${i}" value="${esc(k.name)}" aria-label="Name of kept graph"></td><td>${k.graph.nodes.length}</td><td class="small muted">${esc(k.when || '')}</td><td style="white-space:nowrap"><button class="btn small" data-action="cmp-load" data-i="${i}" title="Put this graph on the canvas (A); undo brings the current one back">Load as A</button> <button class="btn small" data-action="cmp-remove" data-i="${i}" aria-label="Remove ${esc(k.name)}">Remove</button></td></tr>`).join('')}</tbody></table>`;
    /* the box is as wide as the panel (1.4.4); up to 1.4.3 "max-width:none" let the longest entangled template
       name push it to 912 px in a 390 px panel, so the tab scrolled sideways. "contain:paint" keeps a long chosen
       name inside the box in WebKit (Safari), which otherwise still lets the tab scroll sideways. */
    h += `<div class="form"><label for="cmpWith" class="small"><b>Compare A with (B)</b><select class="sel" id="cmpWith" style="width:100%;max-width:100%;contain:paint"><option value="">Choose a graph…</option>${keptOpts ? `<optgroup label="Kept graphs">${keptOpts}</optgroup>` : ''}<optgroup label="Templates">${tplOpts}</optgroup><optgroup label="Entangled graphs">${Object.entries(ENTANGLED_TEMPLATES).map(([k, t]) => `<option value="tpl:ent:${k}" ${CMP.with === 'tpl:ent:' + k ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup><option value="paste" ${CMP.with === 'paste' ? 'selected' : ''}>A pasted share link, share code or saved file</option></select></label>
      ${CMP.with === 'paste' ? `<textarea class="txt" id="cmpPaste" rows="3" placeholder="Paste a share link, share code or JSON" aria-label="Graph to compare with">${esc(CMP.pasted)}</textarea><div class="row-actions"><button class="btn small" data-action="cmp-use-paste">Use it</button></div>${CMP.pasteMsg ? `<p class="err-text">✕ ${esc(CMP.pasteMsg)}</p>` : ''}` : ''}
      <label class="small" for="cmpMatch">Match hypotheses <select class="sel" id="cmpMatch"><option value="label" ${CMP.matchBy === 'label' ? 'selected' : ''}>by label</option><option value="position" ${CMP.matchBy === 'position' ? 'selected' : ''}>by position</option></select></label></div>`;
    if (!T || !G.nodes.length) { el.innerHTML = h + (G.nodes.length ? '' : '<p class="muted">Add hypotheses to the canvas first.</p>'); return; }
    const B = T.graph;
    const mt = matchHypotheses(A, B, CMP.matchBy);
    const stale = (CMP.test && CMP.test.sig !== cmpSig()) || (CMP.power && CMP.power.sig !== cmpSig());
    h += `<div class="cmp-grid"><div><p class="small"><b>A: current graph</b> (${A.nodes.length} hypotheses, α = ${fmtNum(A.alpha)})</p>${graphPicture(A)}</div><div><p class="small"><b>B: ${esc(T.name)}</b> (${B.nodes.length} hypotheses${Math.abs(B.alpha - A.alpha) > 1e-12 ? `, saved with α = ${fmtNum(B.alpha)}; compared at α = ${fmtNum(A.alpha)}` : ''})</p>${graphPicture(B)}</div></div>`;
    if (!mt.same) h += `<p class="small err-text">✕ The two graphs do not list the same hypotheses${CMP.matchBy === 'label' ? ' (matching by label)' : ''}. Only the structure is compared below; rename the hypotheses to match, or match by position when both have ${A.nodes.length === B.nodes.length ? 'the same number' : 'the same number of hypotheses'}.</p>`;
    // structure
    const exA = isAlphaExhaustive(G), GB = deserializeGraph(B, false, 1).G, exB = isAlphaExhaustive(GB);
    const wq = s => Q.parse(String(s)) || Q.ZERO;
    /* An entangled graph (Maurer and Bretz, 2013) is compared on its combined weights c1 w1i + c2 w2i + …, which set the
       levels, with the vector of component weights alongside; transitions are compared component by component, an
       ordinary graph counting as one component with c = 1. */
    const compsOf = S => (S.ent ? { c: S.ent.c.map(wq), comps: S.ent.comps.map(cs => ({ nodes: cs.nodes, edges: cs.edges })) } : { c: [Q.ONE], comps: [{ nodes: S.nodes, edges: S.edges }] });
    const cA = compsOf(A), cB = compsOf(B), anyEnt = !!(A.ent || B.ent);
    const combW = (C, i) => C.comps.reduce((s, cs, k) => Q.add(s, Q.mul(C.c[k], wq(cs.nodes[i].weight))), Q.ZERO);
    const wCell = (S, C, i) => (i == null ? '–' : esc(fmt(combW(C, i))) + (S.ent ? ` <span class="small muted">(${C.comps.map(cs => esc(fmt(wq(cs.nodes[i].weight)))).join(', ')})</span>` : ''));
    const rows = mt.pairs.map(p => { const a = p.a != null ? combW(cA, p.a) : null, b = p.b != null ? combW(cB, p.b) : null; const diff = a && b ? (Q.eq(a, b) ? '' : (Q.cmp(b, a) > 0 ? '+' : '') + fmt(Q.sub(b, a))) : (a ? 'only in A' : 'only in B'); return `<tr><th scope="row">${esc(p.label)}</th><td class="num">${wCell(A, cA, p.a)}</td><td class="num">${wCell(B, cB, p.b)}</td><td class="num ${diff && !/only/.test(diff) ? 'cmp-diff' : 'muted'}">${esc(diff)}</td></tr>`; }).join('');
    const nK = Math.max(cA.comps.length, cB.comps.length);
    const tdiff = [];
    for (let k = 0; k < nK; k++) {
      const a = cA.comps[k], b = cB.comps[k];
      if (a && b) transitionDiffs(a, b, mt.pairs).forEach(d => tdiff.push(Object.assign({ comp: k }, d)));
      else { const S = a || b; for (const pf of mt.pairs) for (const pt of mt.pairs) { const i = a ? pf.a : pf.b, j = a ? pt.a : pt.b; if (pf === pt || i == null || j == null) continue; const e = S.edges.find(x => x.from === S.nodes[i].id && x.to === S.nodes[j].id); if (e && !Q.isZero(wq(e.weight))) tdiff.push({ comp: k, from: pf.label, to: pt.label, a: a ? wq(e.weight) : null, b: b ? wq(e.weight) : null, missing: a ? 'B' : 'A' }); } }
    }
    const entNote = anyEnt ? `<p class="small muted">${A.ent ? `A is an entangled graph with ${cA.comps.length} component graphs (c = ${cA.c.map(fmt).join(', ')})` : 'A is an ordinary graph'}; ${B.ent ? `B is an entangled graph with ${cB.comps.length} component graphs (c = ${cB.c.map(fmt).join(', ')})` : 'B is an ordinary graph'}. The weights compared are the combined weights c1 × w1i + c2 × w2i + …, which set the levels (Maurer and Bretz, 2013, Algorithm 1, p. 1743), with each component graph's weight in brackets. Transitions are compared graph by graph${A.ent && B.ent ? '' : ', an ordinary graph counting as Graph 1'}.</p>` : '';
    h += det('det-cmp-structure', 'Weights and transitions', `<p class="small muted">A is ${exA === true ? '' : 'not '}alpha-exhaustive; B is ${exB === true ? '' : 'not '}alpha-exhaustive.</p>${entNote}
      <table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">Weight A</th><th scope="col" class="num">Weight B</th><th scope="col" class="num">B − A</th></tr></thead><tbody>${rows}</tbody></table>
      ${tdiff.length ? `<p class="small"><b>Transitions that differ</b> (${tdiff.length})</p><div class="mx-scroll"><table class="t"><thead><tr>${anyEnt ? '<th scope="col">Graph</th>' : ''}<th scope="col">From → to</th><th scope="col" class="num">A</th><th scope="col" class="num">B</th></tr></thead><tbody>${tdiff.map(d => `<tr>${anyEnt ? `<td>Graph ${d.comp + 1}</td>` : ''}<td>${esc(d.from)} → ${esc(d.to)}</td><td class="num">${d.a ? esc(fmt(d.a)) : (d.missing === 'A' ? '<span class="muted">no such graph</span>' : '–')}</td><td class="num">${d.b ? esc(fmt(d.b)) : (d.missing === 'B' ? '<span class="muted">no such graph</span>' : '–')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small ok-text">✓ Every transition is the same.</p>'}`, tdiff.length ? `${tdiff.length} transition${tdiff.length === 1 ? '' : 's'} differ` : 'same transitions');
    if (mt.same) {
      // same p-values
      const haveP = allPValid();
      let body = `<p class="small muted">Both graphs are tested with the p-values entered in the Test tab (matched by hypothesis), at α = ${fmtNum(G.alpha)}, with the ${esc(TEST_TYPES[testType()])} test${G.test.upscale ? ', upscaled' : ''}.</p>`;
      if (!haveP) body += '<p class="small">Enter a p-value for every hypothesis in the Test tab first.</p>';
      else body += `<div class="row-actions"><button class="btn small primary" data-action="cmp-test" ${CMP.running ? 'disabled' : ''}>Test both</button></div>`;
      if (CMP.error) body += `<p class="err-text">✕ ${esc(CMP.error)}</p>`;
      if (CMP.test) {
        const r = CMP.test;
        body += (r.sig !== cmpSig() ? '<div class="stale">! Something changed since this run. Press Test both again.</div>' : '') +
          `<table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">p</th><th scope="col" class="num">Adj. p, A</th><th scope="col" class="num">Adj. p, B</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>${r.rows.map(x => `<tr><th scope="row">${esc(x.label)}</th><td class="num">${fmtNum(x.p)}</td><td class="num">${fmtNum(x.adjA)}</td><td class="num">${fmtNum(x.adjB)}</td><td>${x.rejA ? '<span class="status-cell rej">✓</span>' : '✕'}</td><td>${x.rejB ? '<span class="status-cell rej">✓</span>' : '✕'}</td></tr>`).join('')}</tbody></table>
          <p class="small"><b>${esc(r.summary)}</b></p>${r.se ? `<p class="small muted">Parametric values are Monte Carlo estimates. The standard error is up to ${fmtNum(r.se, 2)}.</p>` : ''}`;
      }
      h += det('det-cmp-test', 'Same p-values', body, CMP.test ? CMP.test.short : '');
      // power
      let pb = `<p class="small muted">Both graphs are simulated on the same trials (common random numbers) with the settings of the Power tab: marginal powers, correlation, success rule and number of simulations.${plain ? ' Untick Plain language to see them.' : ''} The difference B − A is shown with its standard error.</p>
        <div class="row-actions"><button class="btn small primary" data-action="cmp-power" ${CMP.running || hasErrors() ? 'disabled' : ''}>${CMP.running ? 'Running…' : 'Simulate both'}</button>${CMP.running ? `<span class="progress" id="cmpProgress">${Math.round(100 * CMP.running.done / CMP.running.total)}% done</span>` : ''}</div>`;
      if (CMP.power) {
        const r = CMP.power, t = r.tally, n = t.n, pct = x => (100 * x / n).toFixed(1) + '%';
        const dcell = (n10, n01) => { const d = pairedDiff(n01, n10, n); const s = (100 * d.d).toFixed(1), se = (100 * d.se).toFixed(1); return `<td class="num ${Math.abs(d.d) > 2 * d.se ? 'cmp-diff' : ''}">${d.d > 0 ? '+' : ''}${s} ± ${se}</td>`; };
        pb += (r.sig !== cmpSig() + '|' + powerSig() ? '<div class="stale">! The graphs or the simulation settings changed since this run. Simulate again to update.</div>' : '') +
          `<table class="t"><thead><tr><th scope="col">Hyp.</th><th scope="col" class="num">Power A</th><th scope="col" class="num">Power B</th><th scope="col" class="num">B − A (points) ± SE</th></tr></thead><tbody>${r.labels.map((l, i) => `<tr><th scope="row">${esc(l)}</th><td class="num">${pct(t.rejA[i])}</td><td class="num">${pct(t.rejB[i])}</td>${dcell(t.d10[i], t.d01[i])}</tr>`).join('')}
          <tr><th scope="row">At least one</th><td class="num">${pct(t.anyA)}</td><td class="num">${pct(t.anyB)}</td>${dcell(t.any10, t.any01)}</tr>
          <tr><th scope="row">All</th><td class="num">${pct(t.allA)}</td><td class="num">${pct(t.allB)}</td>${dcell(t.all10, t.all01)}</tr>
          ${r.successText ? `<tr><th scope="row">Success (${esc(r.successText)})</th><td class="num">${pct(t.customA)}</td><td class="num">${pct(t.customB)}</td>${dcell(t.custom10, t.custom01)}</tr>` : ''}
          <tr><th scope="row">Expected number rejected</th><td class="num">${(t.totalA / n).toFixed(2)}</td><td class="num">${(t.totalB / n).toFixed(2)}</td><td class="num">${((t.totalB - t.totalA) / n > 0 ? '+' : '')}${((t.totalB - t.totalA) / n).toFixed(2)}</td></tr></tbody></table>
          <p class="small muted">${n.toLocaleString('en-GB')} simulated trials, ${esc(r.testNote)}, correlation ${esc(r.corrText)}, seed 2009. Differences larger than twice their standard error are highlighted.</p>
          <div class="row-actions"><button class="btn small" data-action="cmp-copy-power">Copy table</button></div>`;
      }
      h += det('det-cmp-power', 'Power on the same trials', pb, CMP.power ? CMP.power.short : '');
    }
    el.innerHTML = h;
  });
}
/* Correlation for B's indices, from the correlations entered for A (a property of the test statistics, not the graph) */
function corrAtForB(mapB) {
  const inv = []; mapB.forEach((jB, iA) => { inv[jB] = iA; });
  return (i, j) => testCorrAt(inv[i], inv[j]);
}
function ctxForB(GB, mapB) {
  const groups = [...new Set(GB.nodes.map(n => n.group).filter(Boolean))].map(g => new Set(GB.nodes.map((n, i) => (n.group === g ? i : -1)).filter(i => i >= 0)));
  return { upscale: !!G.test.upscale, corrAt: corrAtForB(mapB), groups, rand: mulberry32(2011), cache: new Map() };
}
async function runCompareTest() {
  if (CMP.running) return;
  const T = compareTarget(); if (!T) return;
  const A = serializeGraph(G), B = T.graph, mt = matchHypotheses(A, B, CMP.matchBy);
  if (!mt.same || !allPValid()) return;
  const prob = corrProblem();
  if (prob && !/same as Bonferroni/.test(prob)) { CMP.error = prob; renderComparePanel(); return; }
  if (G.nodes.length > 12) { CMP.error = 'The closed test is available for up to 12 hypotheses.'; renderComparePanel(); return; }
  CMP.error = ''; CMP.running = { done: 0, total: 1 }; renderComparePanel();
  try {
    const GB = deserializeGraph(B, false, 1).G;
    const pA = G.nodes.map(n => parseP(n.p)), pB = []; mt.mapB.forEach((jB, iA) => { pB[jB] = pA[iA]; });
    const ctxA = testCtx(), ctxB = ctxForB(GB, mt.mapB);
    const rA = await closedTestAsync(floatGraph(G), pA, G.alpha, testType(), ctxA, () => {});
    const rB = await closedTestAsync(floatGraph(GB), pB, G.alpha, testType(), ctxB, () => {});
    const rows = G.nodes.map((n, i) => ({ label: n.label, p: pA[i], adjA: rA.adj[i], adjB: rB.adj[mt.mapB[i]], rejA: rA.rejected[i], rejB: rB.rejected[mt.mapB[i]] }));
    const onlyA = rows.filter(r => r.rejA && !r.rejB).map(r => r.label), onlyB = rows.filter(r => r.rejB && !r.rejA).map(r => r.label);
    const nA = rows.filter(r => r.rejA).length, nB = rows.filter(r => r.rejB).length;
    const summary = !onlyA.length && !onlyB.length ? `Same result: ${nA ? joinWords(rows.filter(r => r.rejA).map(r => r.label)) + ' rejected' : 'nothing rejected'} by both.` : `A rejects ${nA}, B rejects ${nB}.${onlyA.length ? ` Only A rejects ${joinWords(onlyA)}.` : ''}${onlyB.length ? ` Only B rejects ${joinWords(onlyB)}.` : ''}`;
    CMP.test = { sig: cmpSig(), rows, summary, short: `A ${nA}, B ${nB} rejected`, se: Math.max(rA.se || 0, rB.se || 0) };
  } catch (err) { CMP.error = err.message; }
  CMP.running = null;
  renderComparePanel();
}
function runComparePower() {
  if (CMP.running || hasErrors()) return;
  const T = compareTarget(); if (!T) return;
  const A = serializeGraph(G), B = T.graph, mt = matchHypotheses(A, B, CMP.matchBy);
  if (!mt.same) return;
  CMP.error = '';
  const m = G.nodes.length;
  const pw = G.nodes.map(n => Number(simPower(n.id)));
  if (pw.some(x => !(x > 0 && x < 100))) { CMP.error = 'Each power in the Power tab must be a percentage between 0 and 100.'; renderComparePanel(); return; }
  const Rm = new Float64Array(m * m);
  let capped = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const v = i === j ? 1 : Number(corrOf(G.nodes[i].id, G.nodes[j].id)); if (!(v >= -1 && v <= 1)) { CMP.error = 'Correlations in the Power tab must be numbers between −1 and 1.'; renderComparePanel(); return; } Rm[i * m + j] = i === j ? 1 : Math.min(v, 0.999999); if (i < j && v > 0.999999) capped++; }
  const L = cholesky(Rm, m, true);
  if (!L) { CMP.error = 'The correlations in the Power tab cannot all hold at once (the matrix is not positive semi-definite).'; renderComparePanel(); return; }
  const za = qnorm(1 - G.alpha), mean = pw.map(x => za + qnorm(x / 100));
  const GB = deserializeGraph(B, false, 1).G, fgA = floatGraph(G), fgB = floatGraph(GB);
  const ids = G.nodes.map(n => n.id), sIdx = SIM.success.ids.map(id => ids.indexOf(id)).filter(i => i >= 0);
  const success = sIdx.length ? { idx: sIdx, rule: SIM.success.rule } : null;
  let testerA = null, testerB = null, testNote = 'Bonferroni test';
  if (!isBonf()) {
    if (m > 10) { CMP.error = 'Power with a closed test is available for up to 10 hypotheses.'; renderComparePanel(); return; }
    const prob = corrProblem();
    if (prob && !/same as Bonferroni/.test(prob)) { CMP.error = prob; renderComparePanel(); return; }
    try {
      const ctxA = testCtx(), crA = closedTestCritical(fgA, G.alpha, testType(), ctxA);
      const ctxB = ctxForB(GB, mt.mapB), crB = closedTestCritical(fgB, G.alpha, testType(), ctxB);
      testerA = (p, out) => closedTestFast(m, crA.crit, p, G.alpha, testType(), ctxA, out);
      testerB = (p, out) => closedTestFast(m, crB.crit, p, G.alpha, testType(), ctxB, out);
      testNote = TEST_TYPES[testType()] + ' closed test';
    } catch (err) { CMP.error = err.message; renderComparePanel(); return; }
  }
  const total = SIM.n, tally = newPairedTally(m), norm = normalGen(mulberry32(2009));
  const sig = cmpSig() + '|' + powerSig();
  const corrText = (SIM.useMatrix ? 'set pair by pair' : `${Number(SIM.rho)} for every pair`) + corrCapText(capped);
  const successText = success ? `${success.rule} of ${sIdx.map(i => G.nodes[i].label).join(', ')}` : '';
  const labels = G.nodes.map(n => n.label);
  CMP.running = { done: 0, total }; renderComparePanel();
  const step = () => {
    const k = Math.min(5000, total - tally.n);
    simulatePairedChunk(fgA, fgB, mt.mapB, mean, L, G.alpha, k, norm, tally, success, testerA, testerB);
    CMP.running.done = tally.n;
    const pr = $('cmpProgress'); if (pr) pr.textContent = `${Math.round(100 * tally.n / total)}% done`;
    if (tally.n < total) setTimeout(step, 0);
    else {
      const dAny = pairedDiff(tally.any01, tally.any10, tally.n);
      CMP.running = null;
      CMP.power = { sig, tally, labels, corrText, successText, testNote, short: `at least one: ${(100 * dAny.d > 0 ? '+' : '')}${(100 * dAny.d).toFixed(1)} points` };
      renderComparePanel();
    }
  };
  setTimeout(step, 0);
}
function comparePowerTSV() {
  const r = CMP.power; if (!r) return '';
  const t = r.tally, n = t.n, pct = x => (100 * x / n).toFixed(2);
  const line = (l, a, b, n10, n01) => { const d = pairedDiff(n01, n10, n); return [l, pct(a), pct(b), (100 * d.d).toFixed(2), (100 * d.se).toFixed(2)].join('\t'); };
  const out = ['Hypothesis\tPower A (%)\tPower B (%)\tB − A (points)\tSE'];
  r.labels.forEach((l, i) => out.push(line(l, t.rejA[i], t.rejB[i], t.d10[i], t.d01[i])));
  out.push(line('At least one', t.anyA, t.anyB, t.any10, t.any01));
  out.push(line('All', t.allA, t.allB, t.all10, t.all01));
  if (r.successText) out.push(line('Success (' + r.successText + ')', t.customA, t.customB, t.custom10, t.custom01));
  return out.join('\n');
}
$('tab-compare').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'cmpWith') { CMP.with = t.value; cmpInvalidate(); renderComparePanel(); }
  else if (t.id === 'cmpMatch') { CMP.matchBy = t.value; cmpInvalidate(); renderComparePanel(); }
  else if (t.id === 'cmpPaste') { CMP.pasted = t.value; }
  else if (t.id === 'cmpKeepName') { CMP.keepName = t.value; }
  else if (t.dataset.cmpName != null) { const k = KEPT[+t.dataset.cmpName]; if (k) { k.name = t.value.trim() || k.name; saveKept(); whenReleased(renderComparePanel); } }
});
$('tab-compare').addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const act = b.dataset.action;
  if (act === 'cmp-keep') {
    const name = ($('cmpKeepName').value || '').trim() || `Graph ${KEPT.length + 1}`;
    KEPT.push({ name, graph: serializeGraph(G), when: new Date().toISOString().slice(0, 10) }); saveKept();
    CMP.keepName = ''; if (!CMP.with) CMP.with = 'kept:' + (KEPT.length - 1);
    cmpInvalidate(); renderComparePanel();
  } else if (act === 'cmp-remove') {
    const i = +b.dataset.i; KEPT.splice(i, 1); saveKept();
    if (CMP.with === 'kept:' + i) CMP.with = ''; else if (CMP.with.startsWith('kept:') && +CMP.with.slice(5) > i) CMP.with = 'kept:' + (+CMP.with.slice(5) - 1);
    cmpInvalidate(); renderComparePanel();
  } else if (act === 'cmp-load') {
    const k = KEPT[+b.dataset.i]; if (!k) return;
    if (!loadGraph(JSON.parse(JSON.stringify(k.graph)))) return;
    setTab('compare'); cmpInvalidate(); renderComparePanel();
  } else if (act === 'cmp-use-paste') {
    CMP.pasted = ($('cmpPaste').value || '').trim();
    try { parseGraphText(CMP.pasted); CMP.pasteMsg = ''; } catch (err) { CMP.pasteMsg = err.message.startsWith('Unexpected') ? 'That text is not valid JSON.' : err.message; }
    cmpInvalidate(); renderComparePanel();
  } else if (act === 'cmp-test') runCompareTest();
  else if (act === 'cmp-power') runComparePower();
  else if (act === 'cmp-copy-power') copyText(comparePowerTSV(), b);
});

/* ---------- toolbar, tabs, modal ---------- */
function updateToolbar() {
  const inT = mode === 'test' && T;
  $('undoBtn').disabled = animating || (inT ? !T.history.length || T.running : !hist.past.length);
  $('redoBtn').disabled = animating || (inT ? !T.redo.length || T.running : !hist.future.length);
  $('undoBtn').title = inT ? 'Step back (Ctrl+Z)' : 'Undo (Ctrl+Z)';
  $('redoBtn').title = inT ? 'Redo step (Ctrl+Y)' : 'Redo (Ctrl+Y)';
  $('modeDesign').setAttribute('aria-pressed', mode === 'design');
  $('modeTest').setAttribute('aria-pressed', mode === 'test');
  $('modeDesign').disabled = testBusy(); $('modeTest').disabled = animating;
  $('addNodeBtn').disabled = mode !== 'design';
  $('clearBtn').disabled = mode !== 'design' || !G.nodes.length;
  const a = $('alphaInput');
  if (document.activeElement !== a) { a.value = fmtNum(G.alpha, 12); a.classList.remove('bad'); a.removeAttribute('aria-invalid'); }
  const sd = $('sidedSelect');
  if (sd && sd.value !== (G.sided === 'two' ? 'two' : 'one')) sd.value = G.sided === 'two' ? 'two' : 'one';
  /* plain language: "Allowance", and the p-value directions in words (1.3.1). The toolbar has almost no spare width at
     1280 to 1600 pixels, so the percentage is given in the Test tab rather than here. */
  const pl = plainWords();
  $('alphaLabel').textContent = pl ? 'Allowance' : '\u03b1 =';
  /* the clinician view (1.3.5): the add button says question */
  $('addNodeBtn').textContent = plain ? '+ Question' : '+ Hypothesis';
  $('addNodeBtn').title = plain ? 'Add a question (or double-click the drawing)' : 'Add a hypothesis (or double-click the canvas)';
  $('alphaLabel').title = pl ? `The trial's allowance for wrongly claiming at least one success: ${pctWords(G.alpha)}` : 'Significance level';
  /* the percentage after the box, from 1440 pixels wide (CSS); hidden with Plain language off (1.3.5) */
  $('alphaPct').textContent = pl ? `= ${pctWords(G.alpha)}` : ''; $('alphaPct').hidden = !pl;
  a.setAttribute('aria-label', pl ? "The trial's allowance, as a decimal" : 'Significance level alpha');
  /* 1.4.37 (C8): the spoken name follows the words on the drop-down's options */
  if (sd) sd.setAttribute('aria-label', pl ? 'Are the p-values for one direction or both directions?' : 'Are the p-values one-sided or two-sided');
  if (sd) { sd.options[0].textContent = pl ? 'one direction' : 'one-sided p'; sd.options[1].textContent = pl ? 'both directions' : 'two-sided p'; sd.title = pl ? 'Whether the p-values you enter test for an effect in one direction (one-sided) or in both directions (two-sided).' : 'Whether the p-values you enter are one-sided or two-sided. The parametric test needs one-sided p-values; the SAP text says which you chose.'; }
}
/* Template picker entries marked data-adv are for the statistician. They are taken out of the select in the clinician view
   (Plain language on) and put back in their place when it is off (CSS display: none on an option is ignored by Safari). */
const ADV_OPTS = Array.from($('templateSelect').querySelectorAll('option[data-adv]')).map(o => { let next = o.nextElementSibling; while (next && next.dataset.adv) next = next.nextElementSibling; return { o, parent: o.parentNode, next }; });
function syncAdvOptions() {
  for (const r of ADV_OPTS) {
    if (!plain) { if (!r.o.isConnected) r.parent.insertBefore(r.o, r.next); }
    else if (r.o.isConnected) r.o.remove();
  }
}
/* Tabs the clinician view hides (class adv on their buttons) */
const STAT_TABS = ['matrix', 'power', 'optimise'];
/* The one switch. Plain language on is the clinician view: everyday words in the Test tab, on the drawing and in
   presentation mode, and the statistician's tabs, templates, sections and exports hidden. Off shows everything.
   (Until 1.3.1 this was two switches: Advanced features and Plain language. The stored key mgs-adv is no longer read.) */
function setPlain(on, silent) {
  plain = !!on;
  syncAdvOptions();
  store.set('mgs-plain', plain ? '1' : '0');
  document.body.classList.toggle('clinician', plain);
  $('plainToggle').checked = plain;
  $('plainMenuToggle').checked = plain;
  /* on a hidden tab, move to the Graph tab properly: setTab updates the panels and the tab buttons (the 1.3.0 bug set
     activeTab alone, so the panel stayed on screen) */
  if (plain && STAT_TABS.includes(activeTab)) setTab('graph');
  if (!silent) renderAll();
}
function setTab(name) {
  /* a hidden tab opened by code in the clinician view (Import, a multigrain result file): stay on the Graph tab */
  if (plain && STAT_TABS.includes(name)) { flashMessage(`The ${name[0].toUpperCase() + name.slice(1)} tab is shown with Plain language off.`); name = 'graph'; }
  activeTab = name;
  for (const t of TABS) {
    $('tab-' + t).hidden = t !== name;
    $('tabbtn-' + t).setAttribute('aria-selected', String(t === name));
    $('tabbtn-' + t).tabIndex = t === name ? 0 : -1;
  }
  if (name === 'export' && exportView && exportView !== 'load') showExport(exportView);
  if (name === 'power') renderPowerPanel();
  if (name === 'optimise') renderOptimisePanel();
  if (name === 'compare') renderComparePanel();
  if (name === 'test') renderTestPanel();
}
function renderAll() {
  V = validateGraph(G, fmt);
  renderCompBar();
  renderCanvas();
  renderGraphPanel();
  renderMatrixPanel();
  renderTestPanel();
  if (activeTab === 'power') renderPowerPanel();
  if (activeTab === 'optimise') renderOptimisePanel();
  if (activeTab === 'compare') renderComparePanel();
  renderStatus();
  updateToolbar();
  updatePresentBar();
  updateExportPanel();
  if (activeTab === 'export' && exportView && exportView !== 'load') showExport(exportView);
  applyPendingBoxNote();
}
function setSel(s) {
  sel = s;
  if (s && mode === 'design' && activeTab !== 'matrix') setTab('graph');
  renderCanvas();
  renderGraphPanel();
}
function openModal(title, html) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modal').hidden = false;
  $('modalClose').focus();
}
function closeModal() { $('modal').hidden = true; }
function closeMenu() { $('moreMenu').open = false; $('clearConfirm').hidden = true; }
function startLinking(from) {
  if (mode !== 'design') return;
  if (inAllView()) { flashMessage('Pick one graph in the bar above the canvas to add a transition to it.'); return; }
  linking = { from };
  renderCanvas();
}
function cancelLinking() { if (!linking) return; linking = null; overlay.innerHTML = ''; renderCanvas(); }

/* ---------- inline editor (transition weights, hypothesis labels and weights) ---------- */
function openInline(target) {
  if (mode !== 'design') return;
  if (inAllView() && target.kind !== 'nodelabel') { flashMessage('Pick one graph in the bar above the canvas to edit its weights.'); return; }
  let shown;
  if (target.kind === 'edge') {
    const [a, b] = target.key.split('>');
    const e = edgeOf(a, b);
    if (!e) return;
    shown = weightText(e.g, e.expr);
    inl.setAttribute('aria-label', 'Transition weight');
  } else {
    const n = nodeById(target.id);
    if (!n) return;
    shown = target.kind === 'nodew' ? weightText(n.w, n.wexpr) : n.label;
    inl.setAttribute('aria-label', target.kind === 'nodew' ? `Initial weight of ${n.label}` : 'Hypothesis label');
  }
  inline = Object.assign({ shown }, target);
  inl.value = shown;
  inl.style.width = target.kind === 'nodelabel' ? '120px' : '84px';
  inl.classList.remove('bad');
  hideInlineNote();
  inl.hidden = false;
  positionInline();
  inl.focus(); inl.select();
  updateHint();
}
function positionInline() {
  if (!inline) return;
  let x, y;
  if (inline.kind === 'edge') {
    const lay = lastLayout.find(l => l.key === inline.key);
    if (!lay) return;
    x = lay.label.x; y = lay.label.y;
  } else {
    const n = nodeById(inline.id);
    if (!n) return;
    const ty = nodeTextY(nodeLook(n, G));   /* over the label or the weight: in a box with descriptions they move apart */
    x = n.x; y = n.y + (inline.kind === 'nodew' ? ty.weight : ty.label) - 5;
  }
  const pt = toClient(x, y);
  const wr = svg.parentElement.getBoundingClientRect();
  const w = inline.kind === 'nodelabel' ? 120 : 84;
  inl.style.left = (pt.x - wr.left - w / 2) + 'px';
  inl.style.top = (pt.y - wr.top - 15) + 'px';
  /* the red line under the editor (1.8.0), kept inside the drawing */
  const note = $('inlineNote');
  if (!note.hidden) {
    note.style.left = Math.max(4, Math.min(wr.width - 204, pt.x - wr.left - 100)) + 'px';
    note.style.top = (pt.y - wr.top + 19) + 'px';
  }
}
function showInlineNote(text) {
  const note = $('inlineNote');
  note.textContent = text; note.hidden = false;
  inl.setAttribute('aria-invalid', 'true'); inl.setAttribute('aria-describedby', 'inlineNote');
  positionInline();
}
function hideInlineNote() {
  $('inlineNote').hidden = true;
  inl.removeAttribute('aria-invalid'); inl.removeAttribute('aria-describedby');
}
function commitInline() {
  if (!inline) return true;
  const cur = inline;
  const txt = inl.value.trim();
  if (txt === cur.shown && !cur.isNew) { closeInline(false); return true; }
  if (cur.kind === 'nodelabel') {
    const n = nodeById(cur.id);
    inline = null; inl.hidden = true;
    if (n && txt) { checkpoint(); n.label = txt; afterChange(); } else renderCanvas();
    return true;
  }
  const r = readWeight(txt);
  if (!r) { inl.classList.add('bad'); showInlineNote(refusedWeightText(txt, cur.kind === 'edge' ? 'edge' : 'node')); inl.focus(); return false; }
  const q = r.q;
  if (!cur.isNew) checkpoint();
  inline = null; inl.hidden = true; hideInlineNote();
  /* a word read as a variable is told in the hint on the drawing; the warning under the drawing stays while it is in use */
  const odd = oddVars(r.expr);
  if (odd.length) setTimeout(() => flashMessage(odd.map(oddVarText).join(' ')), 0);
  if (cur.kind === 'nodew') { const n = nodeById(cur.id); if (n) { n.w = q; n.wexpr = r.expr || undefined; } }
  else {
    const [a, b] = cur.key.split('>');
    setEdgeWeight(a, b, q, r.expr);
    if (Q.isZero(q) && !r.expr && sel && sel.key === cur.key) sel = null;
  }
  afterChange();
  return true;
}
function closeInline(cancel) {
  if (!inline) return;
  const cur = inline;
  inline = null; inl.hidden = true; hideInlineNote();
  if (cancel && cur.kind === 'edge' && cur.isNew) {
    G.edges = G.edges.filter(e => gKey(e.from, e.to) !== cur.key);
    hist.past.pop();
    sel = null;
    afterChange();
  } else updateHint();
}
inl.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); commitInline(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeInline(true); }
});
inl.addEventListener('blur', () => {
  if (!inline) return;
  if (inline.kind !== 'nodelabel' && !readWeight(inl.value)) closeInline(true);
  else commitInline();
});

/* ---------- pointer interaction ---------- */
function nodeAt(p, exclude) {
  for (let i = G.nodes.length - 1; i >= 0; i--) {
    const n = G.nodes[i];
    if (n.id === exclude) continue;
    if (insideNode(Object.assign({ x: n.x, y: n.y }, nodeLook(n, G)), p, 10)) return n;
  }
  return null;
}
function drawTempLink(fromId, p) {
  const a = nodeById(fromId);
  if (!a) return;
  const target = nodeAt(p, fromId);
  const end = target ? borderPoint(Object.assign({ x: target.x, y: target.y }, nodeLook(target, G)), a) : p;
  const src = borderPoint(Object.assign({ x: a.x, y: a.y }, nodeLook(a, G)), target ? target : p);
  overlay.innerHTML = `<path class="temp-link" d="M${src.x},${src.y} L${end.x},${end.y}" marker-end="url(#ahSel)"/>`;
  world.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
  if (target) { const el = world.querySelector(`[data-node="${target.id}"]`); if (el) el.classList.add('drop-target'); }
}
/* Two fingers on the drawing (1.4.11). A second finger starts a pinch: the two fingers move the graph together, and the
   distance between them sets the zoom, within the limits of + and - (0.25 to 3). The point of the graph between the
   fingers stays between them. The second finger is left out while the first is dragging a hypothesis, its blue dot or an
   arrow's label (moved past the tap limit), and a third finger always is. When one of the two is lifted, the other keeps
   moving the graph until it is lifted too.
   The pinch follows the fingers' touch events, which list every finger on the screen in each event. Safari on an iPhone
   ended one finger's pointer events as the second finger landed, so a pinch that followed pointer events only moved the
   graph. The pointer events of the fingers in a pinch are left out until they are lifted. */
function fingerDown(e) {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  /* a finger left out of an earlier gesture and still down takes no part: with it, this finger is the first */
  const active = [...fingers.keys()].filter(id => !fingersIgnored.has(id));
  if (active.length < 2 && !pinch && !lastFinger) return false;
  /* a second finger, or a finger during a pinch: the touch events decide what it does */
  e.preventDefault();
  fingersIgnored.add(e.pointerId);
  return true;
}
function fingerUp(e) {
  if (e.pointerType !== 'touch' || !fingers.has(e.pointerId)) return false;
  fingers.delete(e.pointerId);
  return fingersIgnored.delete(e.pointerId);
}
const touchOf = (e, id) => [...e.touches].find(t => t.identifier === id);
const onDrawing = t => svg.contains(t.target) || !t.target.isConnected;
function pinchStart(e) {
  const on = [...e.touches].filter(t => onDrawing(t) && !touchIgnored.has(t.identifier));
  if (on.length < 2) return;
  /* left out: a third finger, a finger that lands while the page scrolls, and a second finger while the first drags a
     hypothesis, its blue dot or a label */
  if (pinch || on.length > 2 || !e.cancelable || (drag && drag.moved && /^(move|link|bend)$/.test(drag.type))) {
    for (const t of e.changedTouches) if (on.some(o => o.identifier === t.identifier)) touchIgnored.add(t.identifier);
    return;
  }
  e.preventDefault();
  drag = null; lastFinger = null; svg.classList.remove('panning');
  for (const id of fingers.keys()) fingersIgnored.add(id);
  lastDown.time = 0; /* a later tap never makes a double-tap with these fingers */
  pinch = { ids: on.map(t => t.identifier), moved: false };
  const s = pinchSpan(e), r = svg.getBoundingClientRect();
  Object.assign(pinch, { mx: s.mx, my: s.my, d: s.d, k: view.k, wx: view.cx + (s.mx - r.left - r.width / 2) / view.k, wy: view.cy + (s.my - r.top - r.height / 2) / view.k });
}
function pinchSpan(e) {
  const [a, b] = pinch.ids.map(id => touchOf(e, id));
  if (!a || !b) return null;
  return { mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, d: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
}
function pinchMove(e) {
  const s = pinchSpan(e);
  if (!s) return;
  /* a two-finger tap does nothing: the fingers may wander 10 px, as a tap may (1.4.4) */
  if (!pinch.moved && Math.hypot(s.mx - pinch.mx, s.my - pinch.my) < 10 && Math.abs(s.d - pinch.d) < 10) return;
  pinch.moved = true;
  const r = svg.getBoundingClientRect(), k = Math.max(0.25, Math.min(3, pinch.k * s.d / pinch.d));
  view.k = k;
  view.cx = pinch.wx - (s.mx - r.left - r.width / 2) / k;
  view.cy = pinch.wy - (s.my - r.top - r.height / 2) / k;
  autoFit = false;
  applyView();
}
function lastFingerMove(e) {
  const t = touchOf(e, lastFinger.id);
  if (!t) return;
  if (!lastFinger.moved && Math.hypot(t.clientX - lastFinger.sx, t.clientY - lastFinger.sy) < 10) return;
  lastFinger.moved = true;
  svg.classList.add('panning');
  view.cx = lastFinger.cx - (t.clientX - lastFinger.sx) / view.k;
  view.cy = lastFinger.cy - (t.clientY - lastFinger.sy) / view.k;
  autoFit = false;
  applyView();
}
/* the pinch, or the finger left after it, loses the fingers no longer on the screen */
function touchesGone(e) {
  if (pinch && pinch.ids.some(id => !touchOf(e, id))) {
    const other = pinch.ids.find(id => touchOf(e, id)), t = other === undefined ? null : touchOf(e, other), moved = pinch.moved;
    pinch = null;
    if (t) lastFinger = { id: other, sx: t.clientX, sy: t.clientY, cx: view.cx, cy: view.cy, moved };
  }
  if (lastFinger && !touchOf(e, lastFinger.id)) { lastFinger = null; svg.classList.remove('panning'); }
}
/* One event can reach both the drawing and the element first touched (below), so each is handled once */
let touchSeen = null;
/* At the very top of the page, Safari reloads it when a finger drags down (pull to refresh). Since one finger on the drawing
   scrolls the page, a drag down on the drawing there would reload the page, and Test mode, the zoom and the undo history
   would be lost. So at the top of the page a single finger that starts on the drawing (not on a hypothesis or label) and
   first moves down does nothing: its moves are cancelled until it is lifted. A first move up (or sideways) scrolls the
   page as before. CSS (overscroll-behavior) does not stop Safari's pull to refresh. */
let topFinger = null;
function pullingDown(e) {
  if (!topFinger || e.touches.length !== 1 || e.touches[0].identifier !== topFinger.id) return false;
  if (topFinger.down === null) {
    const t = e.touches[0], dx = t.clientX - topFinger.x, dy = t.clientY - topFinger.y;
    if (!dx && !dy) return false;
    const top = (window.visualViewport ? visualViewport.pageTop : scrollY) <= 0;
    topFinger.down = top && dy > 0 && dy >= Math.abs(dx);
  }
  return topFinger.down;
}
function touchMove(e) {
  if (e === touchSeen) return;
  touchSeen = e;
  if ((fingersOwned || pinch || lastFinger || pullingDown(e)) && e.cancelable) e.preventDefault();
  touchesGone(e);
  if (pinch) pinchMove(e); else if (lastFinger) lastFingerMove(e);
}
function touchUp(e) {
  if (e === touchSeen) return;
  touchSeen = e;
  touchCount = e.touches.length;
  for (const t of e.changedTouches) touchIgnored.delete(t.identifier);
  touchesGone(e);
  /* no finger left on the screen: no finger's pointer is still down either */
  if (!e.touches.length) { fingers.clear(); fingersIgnored.clear(); touchIgnored.clear(); }
}
/* A touch keeps the element it first touched as its target, even after a redraw takes that element out of the page. Its
   later events then reach that element only, so the drawing listens there too. */
const touchWatched = new WeakSet();
function watchTouch(el) {
  if (touchWatched.has(el)) return;
  touchWatched.add(el);
  el.addEventListener('touchmove', touchMove, { passive: false });
  el.addEventListener('touchend', touchUp);
  el.addEventListener('touchcancel', touchUp);
}
/* One finger scrolls the page (1.4.11, part 2). On a touch screen in the narrow layout, outside presentation mode, the CSS
   lets the browser scroll the page with one finger on the drawing (touch-action: pan-x pan-y in head.html). The script
   claims a finger that starts on a hypothesis or the blue dot's target, or in design mode on an arrow's label or bend
   handle, and every finger once two are down, by cancelling their touch events. A finger (or pen) on empty drawing or on
   an arrow's line does nothing until it is lifted. If the page scrolled meanwhile, the browser cancels it; if not, it was a
   tap and acts as one. */
const pageScrolls = () => getComputedStyle(svg).touchAction !== 'none';
const claimsFinger = t => !!(t.closest('[data-node]') || t.classList.contains('handle-hit') || (mode === 'design' && (t.closest('[data-bend]') || t.closest('[data-elabel]'))));
/* fingers on the drawing: a finger resting elsewhere on the screen does not count. A target the drawing has just redrawn away is no longer in the page; it counts. */
const fingersOnDrawing = e => [...e.touches].filter(onDrawing).length;
svg.addEventListener('touchstart', e => {
  touchCount = e.touches.length;
  for (const t of e.changedTouches) if (onDrawing(t)) watchTouch(t.target);
  topFinger = null;
  if (pageScrolls()) {
    fingersOwned = fingersOnDrawing(e) > 1 || claimsFinger(e.target);
    if (fingersOwned && e.cancelable) e.preventDefault();
    else if (e.touches.length === 1) topFinger = { id: e.touches[0].identifier, x: e.touches[0].clientX, y: e.touches[0].clientY, down: null };
  }
  pinchStart(e);
}, { passive: false });
svg.addEventListener('touchmove', touchMove, { passive: false });
svg.addEventListener('touchend', touchUp);
svg.addEventListener('touchcancel', touchUp);
/* Safari's own pinch, while a finger is on the drawing (a pinch on a Mac's trackpad is left as it was) */
['gesturestart', 'gesturechange'].forEach(type => svg.addEventListener(type, e => { if (touchCount) e.preventDefault(); }));
svg.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch' && fingerDown(e)) return;
  const scrolls = (e.pointerType === 'touch' || e.pointerType === 'pen') && pageScrolls();
  if (scrolls && !claimsFinger(e.target)) {
    /* as before, no mouse events follow a tap on the drawing; and a double-tap is timed from the moments the finger went down */
    e.preventDefault();
    drag = { type: 'tap', pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, slop: 10, down: e, time: performance.now() };
    return;
  }
  if (scrolls || e.pointerType === 'touch') {
    /* Chromium sends touchstart after pointerdown, to the element first touched. A redraw now would take that element out
       of the page, the touchstart would not reach the drawing, the browser would scroll and the pinch would not see the
       finger. So the redraw waits a moment. */
    holdRender = true;
    setTimeout(() => { holdRender = false; if (heldRender) { heldRender = false; renderCanvas(); positionInline(); } }, 0);
  }
  press(e);
});
/* what a finger, pen or mouse does when it goes down on the drawing (for a finger in the narrow layout, on empty drawing or an arrow's line, when it is lifted) */
function press(e, now = performance.now()) {
  const ae = document.activeElement;
  if (ae && ae !== inl && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) ae.blur();
  closeMenu(); $('arrangeMenu').open = false;
  if (inline && !commitInline()) return;
  const p = toWorld(e), t = e.target;
  const nodeEl = t.closest('[data-node]'), bendEl = t.closest('[data-bend]'), labEl = t.closest('[data-elabel]'), edgeEl = t.closest('[data-edge]');
  /* the touch target round the blue dot (1.4.7) acts as the dot of its hypothesis */
  const hitId = t.classList.contains('handle-hit') ? t.dataset.hit : '';
  if (linking) {
    e.preventDefault();
    const from = linking.from;
    const target = nodeEl ? nodeEl.dataset.node : (nodeAt(p, from) || {}).id;
    linking = null; overlay.innerHTML = '';
    if (target && target !== from) createLink(from, target); else renderCanvas();
    return;
  }
  let kind = 'empty', id = '';
  if (nodeEl) { kind = 'node'; id = nodeEl.dataset.node; }
  else if (hitId) { kind = 'node'; id = hitId; }
  else if (bendEl) { kind = 'bend'; id = bendEl.dataset.bend; }
  else if (labEl) { kind = 'label'; id = labEl.dataset.elabel; }
  else if (edgeEl) { kind = 'edge'; id = edgeEl.dataset.edge; }
  /* A finger wobbles more than a mouse (1.4.4). For touch and pen, a tap may wander 10 px before it counts as a drag, and
     the two taps of a double-tap may land 30 px apart. A mouse keeps 4 px and 9 px. Android's defaults are 8 dp and 100 dp. */
  const finger = e.pointerType === 'touch' || e.pointerType === 'pen';
  const isDouble = now - lastDown.time < 420 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < (finger ? 30 : 9) && lastDown.kind === kind && lastDown.id === id;
  lastDown = { time: isDouble ? 0 : now, x: e.clientX, y: e.clientY, kind, id };
  const base = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, start: p, moved: false, isDouble, kind, id, slop: finger ? 10 : 4 };
  if (animating && kind !== 'empty') return;
  if (kind === 'node') {
    const n = nodeById(id);
    const onHandle = t.classList.contains('handle') || !!hitId, onRing = t.classList.contains('node-ring');
    drag = (onRing || onHandle) && mode === 'design' ? Object.assign(base, { type: 'link', from: id, handle: onHandle }) : Object.assign(base, { type: 'move', ox: n.x, oy: n.y });
    if (mode === 'design' && !(sel && sel.type === 'node' && sel.id === id)) setSel({ type: 'node', id });
  } else if ((kind === 'bend' || kind === 'label') && mode === 'design') {
    const wasSel = sel && sel.type === 'edge' && sel.key === id;
    if (!wasSel) setSel({ type: 'edge', key: id });
    const lay = lastLayout.find(l => l.key === id);
    drag = Object.assign(base, { type: 'bend', key: id, wasSel: wasSel && kind === 'label', t: kind === 'bend' ? 0.5 : (lay ? lay.label.t : 0.5) });
  } else if (kind === 'edge' && mode === 'design') {
    if (!(sel && sel.type === 'edge' && sel.key === id)) setSel({ type: 'edge', key: id });
    drag = Object.assign(base, { type: 'none' });
  } else {
    if (sel && kind === 'empty') setSel(null);
    drag = Object.assign(base, { type: 'pan', cx: view.cx, cy: view.cy });
  }
  try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  e.preventDefault();
}
svg.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingersIgnored.has(e.pointerId)) return;
  }
  if (!drag) {
    if (linking) drawTempLink(linking.from, toWorld(e));
    return;
  }
  if (e.pointerId !== drag.pid) return;
  const p = toWorld(e);
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.slop) return;
  const first = !drag.moved;
  drag.moved = true;
  if (drag.type === 'move') {
    const n = nodeById(drag.id);
    if (!n) return;
    if (first) checkpoint();
    let x = drag.ox + p.x - drag.start.x, y = drag.oy + p.y - drag.start.y;
    if (snap) { x = Math.round(x / 20) * 20; y = Math.round(y / 20) * 20; }
    n.x = x; n.y = y;
    renderCanvas();
  } else if (drag.type === 'link') {
    drawTempLink(drag.from, p);
  } else if (drag.type === 'bend') {
    const [ka, kb] = drag.key.split('>');
    const ed = edgeOf(ka, kb);
    if (!ed) return;
    if (first) checkpoint();
    const a = nodeById(ed.from), b = nodeById(ed.to);
    const t = Math.min(0.85, Math.max(0.15, drag.t));
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const qx = a.x + t * dx, qy = a.y + t * dy;
    let bend = ((p.x - qx) * nx + (p.y - qy) * ny) / (4 * t * (1 - t));
    if (Math.abs(bend) < 5) bend = 0;
    ed.bend = Math.max(-400, Math.min(400, bend));
    renderCanvas();
  } else if (drag.type === 'pan') {
    svg.classList.add('panning');
    view.cx = drag.cx - (e.clientX - drag.sx) / view.k;
    view.cy = drag.cy - (e.clientY - drag.sy) / view.k;
    autoFit = false;
    applyView();
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag; drag = null;
  /* a finger on empty drawing or an arrow's line in the narrow layout (1.4.11): lifted without the page scrolling, it was a tap */
  if (d.type === 'tap') { if (!cancelled && !d.moved) { press(d.down, d.time); endDrag(e, false); } return; }
  svg.classList.remove('panning');
  try { svg.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (cancelled) { overlay.innerHTML = ''; renderCanvas(); return; }
  const p = toWorld(e);
  if (d.type === 'link') {
    overlay.innerHTML = '';
    const target = d.moved ? nodeAt(p, d.from) : null;
    if (target) { createLink(d.from, target.id); return; }
    if (!d.moved && d.handle) { startLinking(d.from); drawTempLink(d.from, p); return; }
    renderCanvas();
    return;
  }
  if (d.type === 'move') {
    if (d.moved) { scheduleHash(); updateToolbar(); if (activeTab === 'export' && exportView && exportView !== 'load') showExport(exportView); return; }
    if (mode === 'test') { tryReject(d.id); return; }
    if (d.isDouble && mode === 'design') {
      const n = nodeById(d.id);
      if (n) openInline({ kind: d.start.y > n.y + 2 ? 'nodew' : 'nodelabel', id: n.id });
    }
    return;
  }
  if (d.type === 'bend') {
    if (d.moved) { renderGraphPanel(); scheduleHash(); updateToolbar(); return; }
    if (d.isDouble || d.wasSel) openInline({ kind: 'edge', key: d.key });
    return;
  }
  if (d.type === 'pan') {
    if (!d.moved && d.isDouble && mode === 'design') addNodeAt(p.x, p.y);
    return;
  }
  if (d.type === 'none' && d.isDouble && d.kind === 'edge') openInline({ kind: 'edge', key: d.id });
}
svg.addEventListener('pointerup', e => { if (!fingerUp(e)) endDrag(e, false); });
svg.addEventListener('pointercancel', e => { if (!fingerUp(e)) endDrag(e, true); });
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const p = toWorld(e);
  /* Firefox reports a mouse-wheel notch in lines (deltaMode 1, about 3 per notch) or pages (2), not pixels;
     convert so a notch zooms about as much as in Chrome and Safari (about 100 pixels per notch) */
  const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? (svg.clientHeight || 800) : 1);
  const k2 = Math.max(0.25, Math.min(3, view.k * Math.exp(-dy * 0.0015)));
  view.cx = p.x - (p.x - view.cx) * view.k / k2;
  view.cy = p.y - (p.y - view.cy) * view.k / k2;
  view.k = k2;
  autoFit = false;
  applyView();
}, { passive: false });
svg.addEventListener('keydown', e => {
  const nodeEl = e.target.closest && e.target.closest('[data-node]');
  if (!nodeEl) return;
  const id = nodeEl.dataset.node, n = nodeById(id);
  if (!n) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (linking && linking.from !== id) { const from = linking.from; linking = null; createLink(from, id); return; }
    if (mode === 'test') tryReject(id); else setSel({ type: 'node', id });
    return;
  }
  if (presenting) return;
  const st = e.shiftKey ? 4 : 20;
  const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if (d) {
    e.preventDefault();
    checkpoint();
    n.x += d[0]; n.y += d[1];
    if (!(sel && sel.id === id)) sel = { type: 'node', id };
    renderCanvas(); updateToolbar(); scheduleHash();
  }
});

/* ---------- panel events (delegated) ---------- */
$('tab-graph').addEventListener('change', e => {
  const t = e.target;
  const n = sel && sel.type === 'node' ? nodeById(sel.id) : null;
  if (t.id === 'node-label' && n) {
    const v = t.value.trim();
    if (!v || v === n.label) { t.value = n.label; return; }
    if (testWaits(t, n.label)) return;
    checkpoint(); n.label = v; deferChange();
  } else if (t.id === 'node-w' && n) {
    clearBoxNote(t);
    const r = readWeight(t.value);
    if (!r) { refuseBox(t, 'node'); return; }
    if (Q.eq(r.q, n.w) && (r.expr || '') === (n.wexpr || '')) return;
    checkpoint(); n.w = r.q; n.wexpr = r.expr || undefined; noteOddVars(t, r.expr); deferChange();
  } else if (t.dataset.var) {
    clearBoxNote(t);
    const q = Q.parse(t.value);
    if (!q) { refuseBox(t, 'var'); return; }
    if (G.vars[t.dataset.var] && Q.eq(q, G.vars[t.dataset.var])) return;
    checkpoint(); G.vars[t.dataset.var] = q; CT = null; deferChange();
  } else if (t.dataset.cw != null && isEntangled(G)) {
    clearBoxNote(t);
    const k = +t.dataset.cw, r = readWeight(t.value);
    if (!r) { refuseBox(t, 'node'); return; }
    if (Q.eq(r.q, G.ent.c[k]) && (r.expr || '') === ((G.ent.cexpr || [])[k] || '')) return;
    checkpoint(); G.ent.c[k] = r.q; G.ent.cexpr = G.ent.cexpr || []; G.ent.cexpr[k] = r.expr || undefined; CT = null; noteOddVars(t, r.expr); deferChange();
  } else if (t.id === 'node-color-custom' && n) {
    setColors([n.id], validColor(t.value));
  } else if (t.id === 'roundToggle') {
    /* keep circles round (1.8.0): saved with the graph, so it can be undone */
    if (t.checked === !!G.round) return;
    checkpoint(); G.round = t.checked || undefined; setTimeout(() => { renderAll(); if (autoFit) fitView(); }, 0); scheduleHash();
  } else if (t.id === 'descToggle') {
    /* descriptions on the drawing (1.4.21): saved with the graph, so it can be undone */
    if (t.checked === !!G.showDesc) return;
    checkpoint(); G.showDesc = t.checked; setTimeout(() => { renderAll(); if (autoFit) fitView(); }, 0); scheduleHash();
  } else if (t.id === 'graph-title') {
    const v = readTitle(t.value);
    if (v === (G.title || '')) { t.value = v; return; }
    checkpoint(); G.title = v; whenReleased(() => { renderAll(); if (autoFit) fitView(); }); scheduleHash();
  } else if (t.id === 'node-desc' && n) {
    if (t.value.trim() === (n.desc || '')) return;
    checkpoint(); n.desc = t.value.trim(); whenReleased(renderAll); scheduleHash();
  } else if (t.id === 'node-group' && n) {
    if (t.value.trim() === (n.group || '')) return;
    /* a group is read by Simes within groups, so it waits while a test is running too (1.4.34) */
    if (testWaits(t, n.group || '')) return;
    /* for Simes within groups a finished test starts again, as after a p-value (1.4.34); What if explores the Bonferroni
       graph, which reads no groups, so it is kept */
    checkpoint(); n.group = t.value.trim(); if (groupTest() && !manual) resetTest(); whenReleased(renderAll); scheduleHash();
  } else if (t.id === 'node-p' && n) {
    if (testWaits(t, n.p || '')) return;
    n.p = t.value.trim();
    resetTest(); whenReleased(renderAll); scheduleHash();
  } else if (t.dataset.edgeInput) {
    clearBoxNote(t);
    const [a, b] = t.dataset.edgeInput.split('>');
    const r = readWeight(t.value);
    if (!r) { refuseBox(t, 'edge'); return; }
    const ex = edgeOf(a, b);
    if (ex && Q.eq(ex.g, r.q) && (r.expr || '') === (ex.expr || '')) return;
    checkpoint(); setEdgeWeight(a, b, r.q, r.expr); noteOddVars(t, r.expr); deferChange();
  } else if (t.id === 'edge-g' && sel && sel.type === 'edge') {
    clearBoxNote(t);
    const [a, b] = sel.key.split('>');
    const r = readWeight(t.value);
    if (!r) { refuseBox(t, 'edge'); return; }
    const ex = edgeOf(a, b);
    if (ex && Q.eq(ex.g, r.q) && (r.expr || '') === (ex.expr || '')) return;
    checkpoint(); setEdgeWeight(a, b, r.q, r.expr);
    if (Q.isZero(r.q) && !r.expr) sel = null;
    noteOddVars(t, r.expr); deferChange();
  } else if (t.id === 'edge-bend') {
    bendSliding = false; renderGraphPanel(); scheduleHash();
  }
});
$('tab-graph').addEventListener('keydown', e => {
  if (e.target.id !== 'tplW' || !tplW) return;
  if (e.key === 'Enter') { e.preventDefault(); if (!createFromWeights(tplW.key, e.target.value, $('tplWMsg'))) tplW.msg = $('tplWMsg').textContent; }
  else if (e.key === 'Escape') { e.stopPropagation(); tplW = null; renderGraphPanel(); }
});
$('tab-graph').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'tplW' && tplW) { tplW.text = t.value; return; }
  if (t.id === 'edge-bend' && sel && sel.type === 'edge') {
    const [a, b] = sel.key.split('>');
    const ed = edgeOf(a, b);
    if (!ed) return;
    if (!bendSliding) { checkpoint(); bendSliding = true; updateToolbar(); }
    ed.bend = +t.value;
    renderCanvas();
  }
});
$('tab-graph').addEventListener('click', e => {
  const sw = e.target.closest('button[data-color]');
  if (sw && sel && sel.type === 'node') { setColors([sel.id], sw.dataset.color); return; }
  const cb = e.target.closest('[data-comp]');
  if (cb && !animating) { switchComponent(+cb.dataset.comp); return; }
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const act = b.dataset.action;
  if (act === 'select-node') setSel({ type: 'node', id: b.dataset.id });
  else if (act === 'select-edge') setSel({ type: 'edge', key: b.dataset.key });
  else if (act === 'deselect') setSel(null);
  else if (act === 'delete-node' || act === 'delete-edge') deleteSelection();
  else if (act === 'connect' && sel && sel.type === 'node') startLinking(sel.id);
  else if (act === 'color-all' && sel && sel.type === 'node') { const c = (nodeById(sel.id) || {}).color || ''; setColors(G.nodes.map(n => n.id), c); }
  else if (act === 'equal-row' && sel && sel.type === 'node') doFix({ act: 'equalRow', id: sel.id });
  else if (act === 'equal-w') doFix({ act: 'equalW' });
  /* the shape of the hypotheses (1.4.21): saved with the graph, so it can be undone */
  else if (act === 'spread-bands') spreadBands();
  else if (act === 'shape') { const v = b.dataset.shape === 'box' ? 'box' : undefined; if (v !== G.shape) { checkpoint(); G.shape = v; renderAll(); if (autoFit) fitView(); scheduleHash(); } }
  else if (act === 'make-ent') makeEntangled();
  else if (act === 'comp-add') addComponent();
  else if (act === 'comp-remove') removeComponent();
  else if (act === 'comp-extract' && isEntangled(G)) extractComponent(G.ent.active);
  else if (act === 'comp-collapse' && isEntangled(G)) { const o = entCollapse(G); if (o) loadGraph(o, { same: true }); }
  else if (act === 'tpl-w-create' && tplW) { const txt = $('tplW').value; if (!createFromWeights(tplW.key, txt, $('tplWMsg'))) tplW.msg = $('tplWMsg').textContent; }
  else if (act === 'tpl-w-cancel') { tplW = null; renderGraphPanel(); }
  else if (act === 'vars-fix') { checkpoint(); G.nodes.forEach(n => { delete n.wexpr; }); G.edges.forEach(e => { delete e.expr; }); G.vars = {}; afterChange(); }
  else if (act === 'join') { const k = $('joinSelect').value; if (TEMPLATES[k]) loadGraph(joinGraphs(G, deserializeGraph(templateJSON(k), false, 1).G), { same: true }); }
  else if (act === 'subgraph') {
    const keep = [...document.querySelectorAll('#tab-graph [data-keep]')].filter(c => c.checked).map(c => c.dataset.keep);
    if (!keep.length) return;
    if (keep.length < G.nodes.length) loadGraph(subgraphOf(G, keep), { same: true });
  }
  else if (act === 'remove-edge') {
    checkpoint(); G.edges = G.edges.filter(x => gKey(x.from, x.to) !== b.dataset.key); afterChange();
  } else if (act === 'add-edge' && sel && sel.type === 'node') {
    const to = $('node-add-to').value, q = Q.parse($('node-add-g').value);
    if (!q || Q.isZero(q)) { const m = $('node-add-msg'); m.hidden = false; m.textContent = '✕ Enter a weight above 0, such as 1/2.'; return; }
    checkpoint(); setEdgeWeight(sel.id, to, q); afterChange();
  } else if ((act === 'bend-auto' || act === 'bend-straight') && sel && sel.type === 'edge') {
    const [x, y] = sel.key.split('>');
    const ed = edgeOf(x, y);
    if (!ed) return;
    checkpoint(); ed.bend = act === 'bend-auto' ? null : 0; afterChange();
  }
});
$('tab-matrix').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'dg-hide') { DG.hide = t.checked; renderDefaultGraph(); return; }
  if (t.id === 'mx-locks') { OPT.showLocks = t.checked; renderMatrixPanel(); if (activeTab === 'optimise') renderOptimisePanel(); return; }
  if (t.dataset.mc != null && isEntangled(G)) {
    clearBoxNote(t);
    const k = +t.dataset.mc, r = readWeight(t.value);
    if (!r) { refuseBox(t, 'node'); return; }
    if (Q.eq(r.q, G.ent.c[k]) && (r.expr || '') === ((G.ent.cexpr || [])[k] || '')) return;
    checkpoint(); G.ent.c[k] = r.q; G.ent.cexpr = G.ent.cexpr || []; G.ent.cexpr[k] = r.expr || undefined; CT = null; noteOddVars(t, r.expr); deferChange();
  } else if (t.dataset.mwk && isEntangled(G)) {
    clearBoxNote(t);
    const [k, id] = t.dataset.mwk.split(':'), r = readWeight(t.value);
    if (!r) { refuseBox(t, 'node'); return; }
    const v = entViewGraph(G, +k), n = v.nodes.find(x => x.id === id);
    if (n && Q.eq(r.q, n.w) && (r.expr || '') === (n.wexpr || '')) return;
    checkpoint(); setCompWeight(+k, id, r.q, r.expr); noteOddVars(t, r.expr); deferChange();
  } else if (t.dataset.mgk && isEntangled(G)) {
    clearBoxNote(t);
    const [k, key] = t.dataset.mgk.split(':'), [a, b] = key.split('>'), r = readWeight(t.value);
    if (!r) { refuseBox(t, 'edge'); return; }
    const v = entViewGraph(G, +k), ex = v.edges.find(x => x.from === a && x.to === b);
    if ((ex && Q.eq(ex.g, r.q) && (r.expr || '') === (ex.expr || '')) || (!ex && Q.isZero(r.q) && !r.expr)) return;
    checkpoint(); setCompEdge(+k, a, b, r.q, r.expr); noteOddVars(t, r.expr); deferChange();
  } else if (t.dataset.mw) {
    const n = nodeById(t.dataset.mw);
    clearBoxNote(t);
    const r = readWeight(t.value);
    if (!r) { refuseBox(t, 'node'); return; }
    if (Q.eq(r.q, n.w) && (r.expr || '') === (n.wexpr || '')) return;
    checkpoint(); n.w = r.q; n.wexpr = r.expr || undefined; noteOddVars(t, r.expr); deferChange();
  } else if (t.dataset.mg) {
    const [a, b] = t.dataset.mg.split('>');
    clearBoxNote(t);
    const r = readWeight(t.value);
    if (!r) { refuseBox(t, 'edge'); return; }
    const q = r.q;
    if (a !== b) {
      const ex = edgeOf(a, b);
      if ((ex && Q.eq(ex.g, q) && (r.expr || '') === (ex.expr || '')) || (!ex && Q.isZero(q) && !r.expr)) return;
      checkpoint(); setEdgeWeight(a, b, q, r.expr); noteOddVars(t, r.expr); deferChange(); return;
    }
    if (a === b) {
      const old = G.diag[a] || Q.ZERO;
      if (Q.eq(old, q)) return;
      checkpoint();
      if (Q.isZero(q)) delete G.diag[a]; else G.diag[a] = q;
    } else {
      const ex = edgeOf(a, b);
      if ((ex && Q.eq(ex.g, q)) || (!ex && Q.isZero(q))) return;
      checkpoint(); setEdgeWeight(a, b, q);
    }
    deferChange();
  }
});
$('tab-matrix').addEventListener('click', e => {
  const lk = e.target.closest('[data-lockw],[data-lockg]');
  if (lk && !lk.disabled) {
    if (lk.dataset.lockw) toggleLock(OPT.lockW, lk.dataset.lockw); else toggleLock(OPT.lockG, lk.dataset.lockg);
    renderMatrixPanel(); return;
  }
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const act = b.dataset.action;
  if (act === 'import') doImport();
  else if (act === 'import-ent') doImportEntangled();
  else if (act === 'import-dg') doImportDefaultGraph();
  else if (act === 'dg-copy' || act === 'dg-make') {
    const dg = defaultGraphOf(G); if (!dg) return;
    const shown = DG.hide ? dg.seqs.filter(s => Q.cmp(s.c, Q.parse('1/100')) >= 0) : dg.seqs;
    if (act === 'dg-copy') copyText(defaultGraphText(shown), b);
    else if (shown.length && shown.length <= 24) { loadGraph(defaultGraphToEntangled(G, Object.assign({}, dg, { seqs: shown })), { same: true }); }
  }
  else if (act === 'mx-current' || act === 'mx-initial') { mxView = act === 'mx-current' ? 'current' : 'initial'; renderMatrixPanel(); }
  else if (act === 'import-current') {
    $('imp-w').value = `c(${G.nodes.map(n => rNum(n.w)).join(', ')})`;
    $('imp-g').value = `matrix(c(\n${matrixRows(G, rNum).map(r => '  ' + r.join(', ')).join(',\n')}\n), nrow = ${G.nodes.length}, byrow = TRUE)`;
    $('imp-names').value = `c(${G.nodes.map(n => rStr(n.label)).join(', ')})`;
  }
});
$('tab-test').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.p) {
    const n = nodeById(t.dataset.p);
    if (!n) return;
    if (testWaits(t, n.p || '')) return;
    n.p = t.value.trim();
    resetTest();
    whenReleased(renderAll);
    scheduleHash();
  } else if (t.id === 'testType') {
    if (testWaits(t, testType())) return;
    checkpoint(); G.test.type = t.value; CT = null; afterChange();
  } else if (t.id === 'upscaleToggle') {
    if (testWaits(t, !!G.test.upscale)) return;
    checkpoint(); G.test.upscale = t.checked; CT = null; afterChange();
  } else if (t.dataset.tcorr) {
    const was = G.test.corr[t.dataset.tcorr];
    if (testWaits(t, was == null ? '' : String(was))) return;
    const v = t.value.trim();
    if (v === '') { checkpoint(); delete G.test.corr[t.dataset.tcorr]; CT = null; deferChange(); return; }
    const x = Number(v);
    if (!(x >= -1 && x <= 1)) { t.classList.add('bad'); return; }
    checkpoint(); G.test.corr[t.dataset.tcorr] = x; CT = null; deferChange();
  } else if (t.id === 'manualToggle') {
    manual = t.checked;
    renderCanvas(); renderTestPanel();
  } else if (t.dataset.ci) {
    /* 1.5.0: the interval inputs change the bounds only, not the test. Each change is an undo step, as for a
       description, and goes into the share link. 1.5.2: only the Test tab is redrawn here, so the toolbar is
       updated too, or Undo and Redo would show the state before the change. */
    const n = nodeById(t.dataset.id);
    if (!n) return;
    const v = t.value.trim();
    if ((n[t.dataset.ci] || '') !== v) { checkpoint(); if (v) n[t.dataset.ci] = v; else delete n[t.dataset.ci]; updateToolbar(); }
    whenReleased(renderTestPanel); scheduleHash();
  } else if (t.id === 'ci-dir' || t.id === 'ci-dist' || t.id === 'ci-df') {
    const k = t.id.slice(3), v = t.value.trim();
    if ((ciSettings()[k] || '') !== v) { checkpoint(); G.ci = Object.assign({}, ciSettings(), { [k]: v }); updateToolbar(); }
    whenReleased(renderTestPanel); scheduleHash();
  }
});
$('tab-test').addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const act = b.dataset.action;
  /* the correlations and the pasted p-values wait while a test is running (1.4.34) */
  if (['tc-fill', 'tc-clear', 'tc-from-sim', 'paste-p', 'ci-use-p'].includes(act) && testWaits()) return;
  if (act === 'enter-test') { manual = false; setMode('test'); }
  else if (act === 'exit-test') { setMode('design'); setTab('test'); }
  else if (act === 'step') stepOnce(false);
  else if (act === 'run') runAllSteps();
  else if (act === 'reject') tryReject(b.dataset.id);
  else if (act === 'tc-fill') { const x = Number($('tcFill').value); if (!(x >= -1 && x <= 1)) return; checkpoint(); G.nodes.forEach((a, i) => G.nodes.forEach((c, j) => { if (j > i) G.test.corr[a.id < c.id ? a.id + '|' + c.id : c.id + '|' + a.id] = x; })); CT = null; afterChange(); }
  else if (act === 'tc-clear') { checkpoint(); G.test.corr = {}; CT = null; afterChange(); }
  else if (act === 'tc-from-sim') { checkpoint(); G.nodes.forEach((a, i) => G.nodes.forEach((c, j) => { if (j > i) { const v = Number(corrOf(a.id, c.id)); if (v >= -1 && v <= 1) G.test.corr[a.id < c.id ? a.id + '|' + c.id : c.id + '|' + a.id] = v; } })); CT = null; afterChange(); }
  else if (act === 'step-back') stepBack();
  else if (act === 'redo-step') redoStep();
  else if (act === 'mode-p') setWhatIf(false);
  else if (act === 'mode-whatif') setWhatIf(true);
  else if (act === 'reset') { T = newTest(); renderAll(); }
  else if (act === 'wit-show') { wit = { target: b.dataset.target, set: b.dataset.set ? b.dataset.set.split(',') : [], level: +b.dataset.level, step: T ? T.step : -1, sig: testSig(), test: T }; renderCanvas(); renderTestPanel(); }
  else if (act === 'wit-hide') { wit = null; renderCanvas(); renderTestPanel(); }
  else if (act === 'wit-force') { witForce = true; renderTestPanel(); }
  else if (act === 'show-sums') { const d = $('det-sums'); if (d) { d.open = true; openDetails.add('det-sums'); d.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } }
  else if (act === 'try-order') { if (testBusy()) return; T = newTest(); renderAll(); flashMessage(touchWords('Now reject the green hypotheses in a different order by clicking them. The result will be the same.')); }
  else if (act === 'paste-p') {
    const msg = $('pasteMsg');
    try {
      const v = parseVector($('pastePs').value).values;
      if (v.length !== G.nodes.length) throw new Error(`Found ${v.length} values for ${G.nodes.length} hypotheses.`);
      const xs = v.map(Q.toNum);
      if (xs.some(x => !(x >= 0 && x <= 1))) throw new Error('Every p-value must be between 0 and 1.');
      G.nodes.forEach((n, i) => { n.p = fmtNum(xs[i], 12); });
      resetTest(); renderAll(); scheduleHash();
    } catch (err) { msg.hidden = false; msg.textContent = '✕ ' + err.message; }
  }
  /* 1.5.0: the p-values implied by the estimates and standard errors go into the p-value table */
  else if (act === 'ci-use-p') {
    const c = ciState();
    let k = 0;
    G.nodes.forEach(n => { const v = ciImplied(c, n.id); if (v != null) { n.p = fmtNum(v, 12); k++; } });
    if (!k) return;
    resetTest(); renderAll(); scheduleHash();
  }
  else if (act === 'ci-copy') { const c = ciState(); if (c.r) copyRich(tableToTSV(ciTable(c)), tableToHTML(ciTable(c)), b, 'ciTable'); }
});
$('tab-power').addEventListener('change', e => {
  const t = e.target;
  if (simInputChange(t)) return;
  if (ssInputChange(t)) return;
  /* 1.8.5: the panel is drawn again, so the line "have changed since" shows at once, here and in the Sample size section */
  if (t.id === 'sim-n') { SIM.n = Number(t.value); whenReleased(renderPowerPanel); }
  else if (t.name === 'sim-rule') { SIM.success.rule = t.value; renderPowerPanel(); }
  else if (t.dataset.succ) {
    const id = t.dataset.succ;
    SIM.success.ids = t.checked ? [...new Set([...SIM.success.ids, id])] : SIM.success.ids.filter(x => x !== id);
    renderPowerPanel();
  } else if (t.dataset.runname) { SIM.runs[+t.dataset.runname].name = t.value.trim() || `Run ${+t.dataset.runname + 1}`; }
});
$('tab-power').addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const act = b.dataset.action;
  if (act === 'sim-run') runSim();
  else if (act === 'ss-run') runSampleSize();
  else if (act === 'ss-stop') { SS.run = null; renderPowerPanel(); }
  else if (act === 'ss-use') ssUse();
  else if (act === 'ss-copy-r' && SS.result) copyText(ssRCode(SS.result), b, 'ssRCode');
  else if (act === 'sim-keep' && SIM.result) {
    const t = SIM.result.tally, n = t.n, pct = x => (100 * x / n).toFixed(1) + '%';
    SIM.runs.push({ name: `Run ${SIM.runs.length + 1}`, labels: SIM.result.labels, power: t.rej.map(pct), any: pct(t.any), all: pct(t.all), custom: SIM.result.successText ? pct(t.custom) : '' });
    openDetails.add('det-runs');
    renderPowerPanel();
  } else if (act === 'sim-clear') { SIM.runs = []; renderPowerPanel(); }
  else if (act === 'sim-copy-r') copyText(powerRCode(), b, 'simRCode');
});
$('tab-optimise').addEventListener('change', e => {
  const t = e.target;
  if (simInputChange(t)) return;
  const V = OPT.values;
  if (t.dataset.osucc) { const id = t.dataset.osucc; SIM.success.ids = t.checked ? [...new Set([...SIM.success.ids, id])] : SIM.success.ids.filter(x => x !== id); }
  else if (t.dataset.oreg) { const id = t.dataset.oreg; V.reg = t.checked ? [...new Set([...V.reg, id])] : V.reg.filter(x => x !== id); }
  else if (t.dataset.oscore) V.scores[t.dataset.oscore] = t.value.trim();
  else if (t.dataset.oanchor) V.anchor = t.value.trim();
  else if (t.id === 'opt-existing') { OPT.existingOnly = t.checked; renderMatrixPanel(); }
  else if (t.id === 'opt-snsim') OPT.script.nsim = Number(t.value);
  else if (t.id === 'opt-global') OPT.script.global = t.checked;
  else if (t.id === 'opt-start') OPT.script.start = t.checked;
  else if (t.id === 'opt-threads') { const k = Math.floor(Number(t.value)); OPT.script.threads = k >= 1 ? k : 1; }
  else if (t.id === 'opt-file') OPT.script.file = t.value.trim().replace(/[\\/:*?"<>|]/g, '') || 'optimised-graph.json';
  else if (t.id === 'opt-n') SIM.n = Number(t.value); /* 1.8.5: drawn again below, as for sim-n in the Power tab */
  else return;
  OPT.error = '';
  whenReleased(renderOptimisePanel);
});
let optTextTimer = null;
$('tab-optimise').addEventListener('input', e => {
  const t = e.target;
  if (t.id !== 'opt-text') return;
  OPT.text = t.value; OPT.error = '';
  clearTimeout(optTextTimer); optTextTimer = setTimeout(renderOptimisePanel, 250);
});
$('tab-optimise').addEventListener('click', e => {
  const b = e.target.closest('[data-ins]');
  if (b) {
    const ta = $('opt-text'); if (!ta) return;
    const a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, z = ta.selectionEnd == null ? a : ta.selectionEnd;
    const before = ta.value.slice(0, a), after = ta.value.slice(z);
    const ins = (before && !/\s$/.test(before) ? ' ' : '') + b.dataset.ins + (after && !/^\s/.test(after) ? ' ' : '');
    ta.value = before + ins + after; OPT.text = ta.value; OPT.error = '';
    ta.focus(); ta.setSelectionRange(a + ins.length, a + ins.length);
    clearTimeout(optTextTimer); optTextTimer = setTimeout(renderOptimisePanel, 250);
    return;
  }
  const sg = e.target.closest('[data-oseg]');
  if (sg) {
    const v = sg.dataset.val;
    if (sg.dataset.oseg === 'source') { const prev = optGainText(); OPT.source = v; if (v === 'own' && !OPT.text.trim() && prev) OPT.text = prev; }
    else if (sg.dataset.oseg === 'quick') OPT.quick = v;
    else if (sg.dataset.oseg === 'vrule') OPT.values.rule = v;
    OPT.error = ''; renderOptimisePanel();
    return;
  }
  const c = e.target.closest('[data-action]');
  if (!c || c.disabled) return;
  const act = c.dataset.action;
  if (act === 'opt-run') runOptGain();
  else if (act === 'opt-copy') copyText(optGainText(), c, 'optExpr');
  else if (act === 'opt-show-locks') { OPT.showLocks = true; renderMatrixPanel(); setTab('matrix'); }
  else if (act === 'opt-lock-w') { for (const n of G.nodes) OPT.lockW.add(n.id); renderMatrixPanel(); renderOptimisePanel(); }
  else if (act === 'opt-lock-g') { for (const a of G.nodes) for (const b of G.nodes) if (a !== b) OPT.lockG.add(gKey(a.id, b.id)); renderMatrixPanel(); renderOptimisePanel(); }
  else if (act === 'opt-unlock-all' || act === 'opt-unlock-w') { OPT.lockW.clear(); if (act === 'opt-unlock-all') { OPT.lockG.clear(); OPT.freeRows.clear(); } renderMatrixPanel(); renderOptimisePanel(); }
  else if (act.startsWith('opt-free-row:')) { const a = act.slice(13); for (const n of G.nodes) OPT.lockG.delete(gKey(a, n.id)); OPT.freeRows.add(a); renderMatrixPanel(); renderOptimisePanel(); }
  else if (act.startsWith('opt-lock-row:')) { const a = act.slice(13); for (const n of G.nodes) if (n.id !== a) OPT.lockG.add(gKey(a, n.id)); OPT.freeRows.delete(a); renderMatrixPanel(); renderOptimisePanel(); }
  else if (act === 'opt-dismiss') { OPT.imported = null; renderOptimisePanel(); }
  else if (act === 'opt-compare-start') { if (OPT.imported && OPT.imported.keptIndex >= 0) { CMP.with = 'kept:' + OPT.imported.keptIndex; cmpInvalidate(); } setTab('compare'); }
  else if (act === 'opt-copy-script') { const sp = optScriptSpec(); if (!sp.error) copyText(optimiseRScript(sp), c, 'optScript'); }
  else if (act === 'opt-dl-script') { const sp = optScriptSpec(); if (!sp.error) download('optimise-graph.R', 'text/plain', optimiseRScript(sp), c); }
});
$('tab-export').addEventListener('click', e => {
  const ex = e.target.closest('[data-export]');
  if (ex) { showExport(ex.dataset.export); return; }
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const act = b.dataset.action;
  if (act === 'copy') copyText(exportPayload, b);
  else if (act === 'copy-cite') {
    const cs = citeSentence(G), what = { text: [citeText(), 'citeText'], bib: [citeBibTeX(), 'citeBib'], sentence: [cs.text, 'citeSentence'], refs: [cs.refs.join('\n'), 'citeRefs'] }[b.dataset.what];
    if (what) copyText(what[0], b, what[1]);
  }
  else if (act === 'copy-sap-text') { const sp = sapText(G, { sampleSize: ssForSap() }); copyRich(sapPlainText(sp) + '\n\n' + sapRefsText(sp), sapParasHTML(sp) + sapRefsHTML(sp), b, 'sapText'); }
  else if (act === 'copy-sap-tables') copyRich(sapText(G).tables.map(tableToTSV).join('\n\n'), sapText(G).tables.map(tableToHTML).join(''), b, 'sapTable0');
  else if (act === 'copy-sap-all') copyRich(exportPayload, sapHTML, b, 'sapText');
  else if (act === 'download') download(fileFor(b.dataset.end), b.dataset.mime, exportPayload, b);
  else if (act === 'download-png') download(fileFor(b.dataset.end || '.png'), 'image/png', dataUrlToBlob(exportPayload), b);
  else if (act === 'load-text') loadFromText($('loadText').value);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (!t || !t.dataset || !t.dataset.optshare || !G.opt) return;
  G.opt.share = t.checked; scheduleHash();
  if (activeTab === 'export' && exportView && exportView !== 'load') showExport(exportView);
  if (activeTab === 'optimise') renderOptimisePanel();
});
$('tab-export').addEventListener('change', e => {
  if (e.target.id === 'sbsToggle') {
    sideBySide = e.target.checked;
    if (exportView === 'svg' || exportView === 'tikz' || exportView === 'beamer') showExport(exportView);
    return;
  }
  if (e.target.id === 'stepsToggle') {
    stepsSideBySide = e.target.checked;
    if (exportView === 'svg' || exportView === 'tikz') showExport(exportView);
    return;
  }
  if (e.target.id === 'fileName') {
    const v = cleanFileName(e.target.value);
    fileNameTyped = v || null; e.target.value = fileBase(); fileLabels();
    return;
  }
  if (e.target.id === 'ptitleToggle') {
    titleOnPics = e.target.checked; store.set('mgs-ptitle', titleOnPics ? '1' : '0');
    if (['png', 'sbs', 'steps', 'svg', 'tikz'].includes(exportView)) showExport(exportView);
    return;
  }
  /* the statistician view's green tick (1.4.21): the drawing and every picture follow it; the browser remembers it */
  if (e.target.id === 'greenToggle') {
    greenRejected = e.target.checked; store.set('mgs-green', greenRejected ? '1' : '0');
    renderCanvas();
    if (['png', 'sbs', 'steps', 'svg', 'tikz', 'beamer'].includes(exportView)) showExport(exportView);
    return;
  }
  if (e.target.id !== 'loadFile') return;
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => loadFromText(String(r.result));
  r.onerror = () => { const m = $('loadMsg'); if (m) m.innerHTML = '<p class="err-text">✕ Could not read that file.</p>'; };
  r.readAsText(f);
});
$('tab-export').addEventListener('input', e => { if (e.target.id === 'fileName') { fileNameTyped = e.target.value; fileLabels(); } });
$('statusBar').addEventListener('click', e => {
  const b = e.target.closest('[data-fix]');
  if (b) doFix(statusFixes[+b.dataset.fix]);
});
$('starter').addEventListener('click', e => {
  const sz = e.target.closest('[data-size]');
  if (sz) { starterM = Math.max(2, Math.min(10, starterM + Number(sz.dataset.size))); renderStarter(); return; }
  const c = e.target.closest('[data-start]');
  if (!c) return;
  const k = c.dataset.start;
  if (k === 'import') openImport();
  else if (WEIGHT_GEN[k]) openWeightsBox(k);
  else if (TEMPLATE_GEN[k]) loadGraph(generatedTemplate(k, starterM));
  else loadGraph(templateJSON(k));
});
$('starterWBtn').addEventListener('click', () => createFromWeights(starterWKey, $('starterW').value, $('starterWMsg')));
$('starterW').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); createFromWeights(starterWKey, $('starterW').value, $('starterWMsg')); } else if (e.key === 'Escape') { starterWOpen = false; renderStarter(); } });

/* ---------- toolbar events ---------- */
$('modeDesign').addEventListener('click', () => setMode('design'));
$('modeTest').addEventListener('click', () => setMode('test'));
let alphaMessage = '';
$('alphaInput').addEventListener('change', e => {
  const q = Q.parse(e.target.value);
  const a = q ? Q.toNum(q) : NaN;
  /* 1.8.0: the reason is told on the drawing, as the toolbar has no room for a line under the box; a value that is then
     accepted takes the message away at once */
  /* review of 1.8.0 (Niamh's choice, 19 December): the message is also in a hidden line linked to the box (alphaNote, an
     alert), so a screen reader reads it at once and again on the box; up to the review it heard only "invalid" */
  if (!(a > 0 && a < 1)) {
    e.target.classList.add('bad'); e.target.setAttribute('aria-invalid', 'true');
    alphaMessage = `${plainWords() ? 'The allowance' : '\u03b1'} must be a number between 0 and 1, such as 0.025.`;
    $('alphaNote').textContent = alphaMessage; e.target.setAttribute('aria-describedby', 'alphaNote');
    flashMessage(alphaMessage);
    return;
  }
  e.target.classList.remove('bad'); e.target.removeAttribute('aria-invalid');
  $('alphaNote').textContent = ''; e.target.removeAttribute('aria-describedby');
  if (alphaMessage) {
    if (designMessage === alphaMessage) designMessage = '';
    if (T && T.message === alphaMessage) T.message = '';
    alphaMessage = ''; updateHint();
  }
  if (a === G.alpha) return;
  /* α and the sidedness wait while a test is running (1.4.34) */
  if (testWaits(e.target, fmtNum(G.alpha, 12))) return;
  checkpoint(); G.alpha = a; deferChange();
});
$('sidedSelect').addEventListener('change', e => {
  const v = e.target.value === 'two' ? 'two' : 'one';
  if (v === G.sided) return;
  if (testWaits(e.target, G.sided === 'two' ? 'two' : 'one')) return;
  checkpoint(); G.sided = v; CT = null; deferChange();
});
$('addNodeBtn').addEventListener('click', () => { const s = freeSpot(); addNodeAt(s.x, s.y); });
$('templateSelect').addEventListener('change', e => {
  const v = e.target.value;
  e.target.value = '';
  if (v === 'cycle') { const m = Math.max(2, Math.min(12, starterM)); loadGraph(cycleTemplate(m)); }
  else if (v === 'truncatedHolm') loadGraph(truncatedHolmTemplate());
  else if (v === 'improvedFallbackIAny') openWeightsBox('improvedFallbackI');
  else if (v === 'weightedHolmAny') openWeightsBox('weightedHolm');
  else if (v && TEMPLATES[v]) loadGraph(templateJSON(v));
  else if (v && v.startsWith('ent:') && ENTANGLED_TEMPLATES[v.slice(4)]) loadGraph(entangledTemplateJSON(v.slice(4)));
  else if (v === 'entTruncatedHolmAny') { const m = Math.max(2, Math.min(12, starterM)); loadGraph(entangledTruncatedHolm(m)); }
  else if (v === 'entKOfM') openWeightsBox('kOfM');
});
$('compBar').addEventListener('click', e => {
  const b = e.target.closest('[data-comp],[data-action]');
  if (!b || b.disabled || animating) return;
  if (b.dataset.comp != null) switchComponent(b.dataset.comp === 'all' ? 'all' : +b.dataset.comp);
  else if (b.dataset.action === 'comp-add') addComponent();
  else if (b.dataset.action === 'comp-remove') removeComponent();
});
$('undoBtn').addEventListener('click', undo);
$('redoBtn').addEventListener('click', redo);
$('snapToggle').addEventListener('change', e => { snap = e.target.checked; store.set('mgs-snap', snap ? '1' : '0'); });
$('decToggle').addEventListener('change', e => { numMode = e.target.checked ? 'dec' : 'frac'; store.set('mgs-num', numMode); renderAll(); });
$('plainToggle').addEventListener('change', e => setPlain(e.target.checked));
$('plainMenuToggle').addEventListener('change', e => setPlain(e.target.checked));
$('hintToggle').addEventListener('change', e => { hints = e.target.checked; store.set('mgs-hints', hints ? '1' : '0'); updateHint(); });
$('hintClose').addEventListener('click', () => { hints = false; $('hintToggle').checked = false; store.set('mgs-hints', '0'); updateHint(); });
function applySkin(v) {
  if (v === 'auto') delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin = v;
}
$('skinSelect').addEventListener('change', e => { applySkin(e.target.value); store.set('mgs-skin', e.target.value); });
$('importBtn').addEventListener('click', () => { closeMenu(); openImport(); });
/* the same one-press download as the Download button, from the More menu too (1.4.12) */
$('downloadMenuBtn').addEventListener('click', () => { closeMenu(); downloadPicture(); });
$('clearBtn').addEventListener('click', () => { $('clearConfirm').hidden = false; if (fitMenuHeight()) $('clearConfirm').scrollIntoView({ block: 'nearest' }); $('clearNo').focus(); });
$('clearNo').addEventListener('click', () => { $('clearConfirm').hidden = true; });
/* "Skip to the drawing" (1.4.13): moves keyboard focus past the toolbar to the first hypothesis or, on an empty drawing, to the
   first card of the start panel. A button, not a link: a link to #canvas would replace the share address (#g1...). */
$('skipToDrawing').addEventListener('click', () => {
  const to = document.querySelector('#world [data-node]') || (!$('starter').hidden && document.querySelector('#starterGrid .start-card'));
  if (to) to.focus();
});
$('clearYes').addEventListener('click', () => {
  /* not while a test is running (1.4.33): up to 1.4.32 the running test threw on the empty graph */
  if (testBusy()) { closeMenu(); flashMessage(WAIT_TEST); return; }
  checkpoint(); G = { nodes: [], edges: [], diag: {}, alpha: G.alpha, sided: G.sided, note: '', title: '', test: defaultTest() }; sel = null; fileNameTyped = null;
  closeMenu(); afterChange(); fitView();
});
$('moreMenu').addEventListener('toggle', () => { if ($('moreMenu').open) fitMenuHeight(); });
/* Place the More menu (1.4.4): flipped to end at the button's right edge when there is no room to the right, as before,
   then kept on the screen. Up to 1.4.3 on a phone the flipped menu ran off the left edge (the Plain language box could
   not be reached), and it ran off the bottom: on an iPhone 13 About sat 2 px from the bottom edge, where a tap brings up
   Safari's toolbar, and on an iPhone SE it was below the screen. Now it is at most as wide as the screen, and at most as
   tall as the space below its top, scrolling inside. Only on a touch screen or in the narrow layout: on a desktop with a
   mouse the menu is placed as in 1.4.3, even in a short window. Returns true when it placed the menu. */
function fitMenuHeight() {
  const menu = $('moreMenu'), pop = menu.querySelector('.menu-pop');
  pop.style.maxHeight = pop.style.overflowY = pop.style.left = pop.style.right = pop.style.width = '';
  const r = menu.getBoundingClientRect();
  pop.classList.toggle('flip', r.left + 300 > window.innerWidth);
  if (!narrowLayout() && !touchScreen()) return false;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  if (vw - 16 < pop.offsetWidth) pop.style.width = (vw - 16) + 'px';
  const pr = pop.getBoundingClientRect();
  const left = Math.min(Math.max(pr.left, 8), vw - 8 - pr.width);
  if (Math.abs(left - pr.left) > 0.5) { pop.style.left = (left - r.left) + 'px'; pop.style.right = 'auto'; }
  const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const room = Math.floor(bottom - pop.getBoundingClientRect().top - 12);
  if (pop.scrollHeight > room) { pop.style.maxHeight = Math.max(160, room) + 'px'; pop.style.overflowY = 'auto'; }
  return true;
}
/* a phone turned with the menu open: place it again (and clear the placement if the page is now wide, with a mouse) */
window.addEventListener('resize', () => { if ($('moreMenu').open && (narrowLayout() || touchScreen() || document.querySelector('#moreMenu .menu-pop').getAttribute('style'))) fitMenuHeight(); });
/* the menu's own tick boxes can change its height (Plain language hides Import) */
document.querySelector('#moreMenu .menu-pop').addEventListener('change', () => { if ($('moreMenu').open && (narrowLayout() || touchScreen())) fitMenuHeight(); });
document.addEventListener('click', e => { if ($('moreMenu').open && !$('moreMenu').contains(e.target)) closeMenu(); });
$('shapeGrid').innerHTML = SHAPES.map(([k, nm]) => `<button class="shape-btn" data-shape="${k}">${shapeIcon(k)}<span>${nm}</span></button>`).join('');
$('shapeGrid').addEventListener('click', e => { const b = e.target.closest('[data-shape]'); if (b) arrangeAs(b.dataset.shape); });
function setGap(g) { arrGap = g; store.set('mgs-gap', g); document.querySelectorAll('#gapSeg [data-gap]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gap === g))); }
$('gapSeg').addEventListener('click', e => { const b = e.target.closest('[data-gap]'); if (b) setGap(b.dataset.gap); });
document.addEventListener('click', e => { if ($('arrangeMenu').open && !$('arrangeMenu').contains(e.target)) $('arrangeMenu').open = false; });
$('arrangeMenu').addEventListener('toggle', () => { if ($('arrangeMenu').open) placeArrangeMenu(true); });
/* Place the Arrange menu (1.4.27). The menu sits inside the drawing, which hides anything that sticks out of it, and it
   opens leftwards and downwards at 300 px. Up to 1.4.26 a narrow or short drawing cut it off: on an iPhone 13 held
   upright Circle, Line, Order of testing, Compact, Normal and "Reset arrow curves" could not be pressed, and on an
   iPhone SE nearly every button. Where the whole menu lies inside the drawing and on the screen, nothing changes.
   Otherwise the menu is made no wider than the drawing less 16 px, moved to sit at least 8 px inside both its sides,
   and capped 8 px above the foot of the drawing or of the screen, whichever comes first; it then scrolls inside. Where
   under 160 px of screen is left below the menu and the drawing has more, the page first scrolls just far enough to
   show the menu, with the Arrange button kept on the screen. That scroll happens only when mayScroll is true: when the
   menu opens, or after a resize that changed the width. The cap is never below 160 px, unless the drawing has less
   room than that below the menu's top. Returns true when it placed the menu. */
let arrangeMenuVw = 0; /* the screen width the Arrange menu was last placed at */
function placeArrangeMenu(mayScroll) {
  const menu = $('arrangeMenu'), pop = menu.querySelector('.menu-pop'), wrap = menu.closest('.canvas-wrap');
  pop.style.maxHeight = pop.style.overflowY = pop.style.left = pop.style.right = pop.style.width = '';
  if (!menu.open || !wrap) return false;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  arrangeMenuVw = vw;
  const screenFoot = () => { const vv = window.visualViewport; return vv ? vv.offsetTop + vv.height : window.innerHeight; };
  const drawing = () => wrap.getBoundingClientRect();
  let d = drawing(), pr = pop.getBoundingClientRect();
  /* the drawing hides what lies past the inside of its 1 px border */
  const clip = { left: d.left + wrap.clientLeft, top: d.top + wrap.clientTop }; clip.right = clip.left + wrap.clientWidth; clip.bottom = clip.top + wrap.clientHeight;
  if (pr.left >= clip.left - 0.5 && pr.right <= clip.right + 0.5 && pr.top >= clip.top - 0.5 && pr.bottom <= clip.bottom + 0.5 &&
      pr.left >= -0.5 && pr.right <= vw + 0.5 && pr.bottom <= screenFoot() + 0.5) return false;
  /* sideways: narrower if need be, then at least 8 px inside both sides of the drawing (and of the screen) */
  const lo = Math.max(d.left, 0) + 8, hi = Math.min(d.right, vw) - 8;
  if (hi - lo < pop.offsetWidth) pop.style.width = Math.floor(hi - lo) + 'px';
  pr = pop.getBoundingClientRect();
  const left = Math.min(Math.max(pr.left, lo), hi - pr.width);
  if (Math.abs(left - pr.left) > 0.5) { pop.style.left = (left - menu.getBoundingClientRect().left) + 'px'; pop.style.right = 'auto'; }
  /* downwards: where the screen leaves under 160 px below the menu and the drawing has more, scroll the page first */
  const full = pop.offsetHeight;
  let roomScreen = screenFoot() - 8 - pr.top, roomDrawing = d.bottom - 8 - pr.top;
  if (mayScroll && roomScreen < Math.min(160, full) && roomDrawing > roomScreen) {
    const vv = window.visualViewport, screenTop = vv ? vv.offsetTop : 0;
    const keep = menu.querySelector('summary').getBoundingClientRect().top - screenTop - 8;
    const by = Math.floor(Math.min(Math.min(full, roomDrawing) - roomScreen, keep));
    if (by > 0) window.scrollBy(0, by);
    d = drawing(); pr = pop.getBoundingClientRect();
    roomScreen = screenFoot() - 8 - pr.top; roomDrawing = d.bottom - 8 - pr.top;
  }
  const room = Math.floor(Math.min(roomScreen, roomDrawing));
  if (full > room) { pop.style.maxHeight = Math.max(room, Math.min(160, Math.floor(roomDrawing))) + 'px'; pop.style.overflowY = 'auto'; }
  return true;
}
/* any resize with the menu open (a phone turned, a window resized, a phone's address bar shown or hidden): place it
   again. The page scrolls only when the width changed, so a toolbar that shows or hides as the page scrolls never
   moves the page. */
window.addEventListener('resize', () => { if ($('arrangeMenu').open) placeArrangeMenu((document.documentElement.clientWidth || window.innerWidth) !== arrangeMenuVw); });
$('zoomIn').addEventListener('click', () => zoomBy(1.25));
$('zoomOut').addEventListener('click', () => zoomBy(0.8));
$('zoomFit').addEventListener('click', fitView);
$('downloadBtn').addEventListener('click', downloadPicture);
$('downloadTopBtn').addEventListener('click', downloadPicture);
for (const t of TABS) $('tabbtn-' + t).addEventListener('click', () => setTab(t));
document.querySelector('.tabs').addEventListener('keydown', e => {
  const i = TABS.indexOf(activeTab);
  let j = null;
  if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
  if (e.key === 'ArrowLeft') j = (i + TABS.length - 1) % TABS.length;
  if (j != null) { e.preventDefault(); setTab(TABS[j]); $('tabbtn-' + TABS[j]).focus(); }
});
$('helpBtn').addEventListener('click', () => openModal('Help and shortcuts', touchWords(`
  <p><b>New here?</b> The one-page <a class="ext" href="${esc(QUICK_START_URL)}" target="_blank" rel="noopener">quick start</a> takes you from opening the page to a tested graph. It opens on the web, in a new tab.</p>
  <p><b>The basics</b></p>
  <ul class="tips">
    <li><b>Start:</b> pick a template, or double-click empty space to add a hypothesis.</li>
    <li><b>Connect:</b> drag the blue dot of a hypothesis onto another one (or click the dot, then the target). Type the weight and press <span class="kbd">Enter</span>.</li>
    <li><b>Change a number:</b> double-click a hypothesis to rename it or change its weight; click a selected arrow's label to change its weight.</li>
    <li><b>Fix problems:</b> anything wrong shows under the canvas, usually with a one-click fix.</li>
    <li><b>Test:</b> open the Test tab, enter p-values and press Run test.</li>
  </ul>
  <p><b>More</b></p>
  <ul class="tips">
    <li><b>Step through a test:</b> Step shows one rejection at a time, with the weight moving along the arrows. What if (no p-values) lets you reject any hypothesis by hand.</li>
    <li><b>Adjusted p-values</b> and <b>pasting all p-values at once</b> sit under the p-value table.</li>
    <li><b>Simultaneous confidence intervals</b> (shown with Plain language off, Bonferroni test only): last in the Test tab. Enter each hypothesis's estimate and standard error, then run the test to see bounds that agree with its decisions.</li>
    <li><b>Power:</b> the Power tab simulates how often each hypothesis is rejected, and lets you keep runs to compare designs.</li>
    <li><b>Sample size</b> (shown with Plain language off): near the foot of the Power tab, above Check it in R. Enter each hypothesis's standardised effect, the share of patients it is tested on, the allocation ratio and the target power, then press Find the sample size.</li>
    <li><b>Compare:</b> keep a copy of the graph, change it, and the Compare tab shows both pictures, the weights and transitions that differ, the test result on the same p-values and the power on the same simulated trials.</li>
    <li><b>Optimise</b> (shown with Plain language off): say what each set of claims is worth (a gain function: quick rules, build from values, or write your own), and lock the parts of the graph that must not change. The tab then writes an R script for the multigrain package. Run it in R, open the file it saves, and the tab compares multigrain's expected gain with a fresh estimate and the starting graph.</li>
    <li><b>Matrix tab:</b> edit w and G as numbers, or import R code. In Test mode it shows the graph after each step.</li>
    <li><b>Export:</b> picture (PNG or SVG), TikZ, beamer frames step by step, SAP or protocol text, R code for graphicalMCP or gMCP, a share link, or a saved file. The Download button, or Download a picture (PNG) in the More menu, saves the PNG picture in one press. Open a saved graph reads a saved file, a share link or code, or a multigrain result. Steps side by side draws the graph at the start and after each rejection of the step-through or of What if, and a tick box does the same for the SVG and TikZ exports. For an entangled graph, Graphs side by side draws each component graph on its own, and a tick box does the same for the SVG, TikZ and beamer exports.</li>
    <li><b>Plain language</b> (foot of the side panel, or the More menu): everyday words for a clinical team, and only the parts they need. Untick it to see every tab, template and export.</li>
  </ul>
  <p><b>Shortcuts</b></p>
  <ul class="tips">
    <li><span class="kbd">Delete</span> removes the selection. <span class="kbd">Esc</span> cancels or deselects.</li>
    <li><span class="kbd">Ctrl</span> <span class="kbd">Z</span> undo, <span class="kbd">Ctrl</span> <span class="kbd">Y</span> redo (<span class="kbd">Cmd</span> on a Mac).</li>
    <li><span class="kbd">Tab</span> moves between hypotheses, arrow keys move the focused one (<span class="kbd">Shift</span> for small steps), <span class="kbd">Enter</span> selects it.</li>
    <li>${touchScreen() ? 'Pinch or tap + or &minus; to zoom, drag with two fingers to pan' : 'Scroll to zoom, drag empty space to pan'}, Fit re-centres.</li>
  </ul>
  <p><b>What the guarantee rests on</b></p>
  <ul class="tips">
    <li><b>Bonferroni graph:</b> strong control of the familywise error rate at &alpha; for any dependence between the tests (Bretz et al., 2009). The p-values must be valid; say in the toolbar whether they are one-sided or two-sided.</li>
    <li><b>Weighted Simes:</b> is guaranteed to control the error rate with positively regression dependent (PRDS) test statistics, for example one-sided multivariate normal statistics with non-negative correlations (Bretz et al., 2011, section 3.3; Benjamini and Heller, 2007). Negative dependence can inflate the level (Samuel-Cahn, 1996; Block, Savits and Wang, 2008).</li>
    <li><b>Parametric:</b> needs one-sided p-values whose statistics are multivariate normal, centred at zero when the effects are zero, with the correlations you enter (Xi et al., 2017, p. 920; gMCP manual).</li>
    <li><b>Weights that sum to less than 1</b> are valid but waste alpha (Hommel et al., 2007). The FDA guidance makes a total of 1 a key requirement (FDA, 2022, Appendix, section 8). <b>&epsilon;</b> is evaluated numerically, as 1/1000 unless you change it under Variables.</li>
  </ul>
  <p class="small muted">Weights are kept as exact fractions and shown as fractions when the denominator is 100 or less. Type decimals (0.25) or fractions (1/3).</p>
  <p id="helpContact"><b>Questions, or a fault to report?</b> Email Niamh Fitzgerald at <a class="ext" href="mailto:${esc(AUTHOR_EMAIL)}?subject=${encodeURIComponent('Multiplicity Graph Sketchpad ' + APP_VERSION)}">${esc(AUTHOR_EMAIL)}</a>.</p>`)));
/* The self-test (1.8.0): the dialog opens at once with a line saying the checks are running, and the checks start once the
   browser has drawn it (a frame, then a task). Up to 1.7.1 the checks ran first, so nothing showed for several seconds after
   the click; on a phone the More menu stayed on screen, frozen. The checks still run in one go, so the page does not respond
   until they finish. A second click while they run is ignored (up to 1.7.1 it waited and ran them all again). A click or tap
   on the dialog's backdrop made while they ran waits too. So that it cannot close the results as they appear, a backdrop
   click is ignored if its time stamp is before the results (selfTestShownAt), or if it arrives within SELFTEST_GRACE ms of
   them: a tap on a touch screen may be stamped only when the page is free to handle it. The first line is a status region,
   so a screen reader reads the result.
   From the review of 1.8.0 (Niamh's choice, 19 December): Enter or Esc pressed while the checks run no longer closes the
   results as they appear. The focus goes to the first line, not to ×, so a key pressed while they run has nothing to press,
   and Esc is ignored as a backdrop click is (selfTestEarly). Up to the review, Enter pressed again on the Self-test button
   acted on × once the checks finished. */
let selfTestBusy = false, selfTestShownAt = -Infinity;
const SELFTEST_GRACE = 600;
function selfTestEarly(e) { return e.timeStamp < selfTestShownAt || performance.now() - selfTestShownAt < SELFTEST_GRACE; }
function showSelfTest() {
  if (selfTestBusy) return;
  selfTestBusy = true; selfTestShownAt = Infinity;
  openModal('Self-test', '<p id="selfTestStatus" role="status" tabindex="-1"><b>Running the checks.</b> This can take several seconds. The page will not respond until they finish.</p><div id="selfTestList"></div>');
  $('selfTestStatus').focus();
  requestAnimationFrame(() => setTimeout(() => {
    if (!$('selfTestStatus') || $('modal').hidden) { selfTestBusy = false; selfTestShownAt = -Infinity; return; }
    let r;
    try { r = runAllSelfTests().concat(runClosureSelfTests(), runLiteratureSelfTests(), runEntangledSelfTests(), runGainSelfTests()); }
    finally { selfTestBusy = false; selfTestShownAt = performance.now(); }
    const passed = r.filter(x => x.pass).length;
    $('selfTestStatus').innerHTML = `<b>${passed} of ${r.length} checks passed.</b>`;
    $('selfTestList').innerHTML = `<ul class="check-list">${r.map(x => `<li><span class="${x.pass ? 'pass' : 'fail'}">${x.pass ? '✓ Pass' : '✕ Fail'}</span><span>${esc(x.name)}${x.detail ? `<br><span class="small muted">${esc(x.detail)}</span>` : ''}</span></li>`).join('')}</ul>`;
  }, 0));
}
$('debugBtn').addEventListener('click', showSelfTest);
$('selftestBtn').addEventListener('click', () => { closeMenu(); showSelfTest(); });
/* ---------- About, references and licence ---------- */
const REFERENCES = [
  ['Bretz2009', 'Bretz F, Maurer W, Brannath W, Posch M (2009). A graphical approach to sequentially rejective multiple test procedures. Statistics in Medicine 28(4):586–604. doi:10.1002/sim.3495', 'The graphical approach: weights, transition matrix, the update algorithm and adjusted p-values. Everything in Design and the Bonferroni test. Section 3.2 (pp. 595–596): the simultaneous confidence bounds in the Test tab.'],
  ['MaurerBretzPosch2022', 'Maurer W, Bretz F, Posch M (2022). Rationale for the update algorithm of the graphical approach to sequentially rejective multiple test procedures. Pharmaceutical Statistics 21(4):757–763. doi:10.1002/pst.2227', 'Why the update rule (Algorithm 1 of Bretz et al., 2009) takes the form it does; the weights as absorption probabilities of a Markov chain (section 4.3).'],
  ['Bretz2011', 'Bretz F, Posch M, Glimm E, Klinglmüller F, Maurer W, Rohmeyer K (2011). Graphical approaches for multiple comparison procedures using weighted Bonferroni, Simes, or parametric tests. Biometrical Journal 53(6):894–913. doi:10.1002/bimj.201000239', 'Graph as the weighting strategy of a closed test; weighted Simes and parametric intersection tests; the free combination condition (p. 895). Its Bonferroni mixture of Simes tests (eq. 8, p. 907) is the Simes within groups, Bonferroni between option here, and what graphicalMCP uses. The Simes within groups option follows gMCP instead.'],
  ['Bretz2013', 'Bretz F, Posch M, Glimm E, Klinglmueller F, Maurer W, Rohmeyer K (2013). Author\'s reply. Biometrical Journal 55(2):266. doi:10.1002/bimj.201200256', 'Why the parametric test needs one-sided p-values: two-sided tests cannot be built from one-sided ones by halving the level.'],
  ['Westfall2013', 'Westfall PH, Bretz F, Tobias RD (2013). Directional error rates of closed testing procedures. Statistics in Biopharmaceutical Research 5(4):345–355. doi:10.1080/19466315.2013.818575', 'A rejection of a two-sided null hypothesis does not by itself give the direction of the effect: claiming it also needs control of sign errors, which closed tests do not always give (p. 346). Behind the Test tab warning on two-sided p-values with the Bonferroni step-through.'],
  ['Xi2017', 'Xi D, Glimm E, Maurer W, Bretz F (2017). A unified framework for weighted parametric multiple test procedures. Biometrical Journal 59(5):918–931. doi:10.1002/bimj.201600233', 'The parametric test used here: adjusted p-values within blocks of known correlation, Bonferroni between blocks.'],
  ['XiBrockmann2026', 'Xi D, Brockmann E (2026). Graphical approaches for multiple comparison procedures using mixed types of intersection tests. Biometrical Journal 68(6):e70205. doi:10.1002/bimj.70205', 'Fig. 1: the three doses, a primary and two secondary endpoints template, with self-tests from Tables 1 to 5. The parametric test with Bonferroni for blank correlations is the paper\'s parametric and Bonferroni mixed test (section 4.5). Its Simes group test is not offered.'],
  ['Koenig2025', 'Koenig F, Krasnozhon S, Bornkamp B, Bretz F, Glimm E, Graf A, Xi D (2025). Closed MCP-Mod for pairwise comparisons of several doses with a control. Statistics in Medicine 44(10-12):e70124. doi:10.1002/sim.70124', 'The parametric test on an equally weighted Holm graph is step-down Dunnett (p. 4); the efficacy and safety graph used for a primary and a secondary endpoint (Fig. 5, p. 10).'],
  ['BMH2011', 'Bretz F, Maurer W, Hommel G (2011). Test and power considerations for multiple endpoint analyses using sequentially rejective graphical procedures. Statistics in Medicine 30(13):1489–1501. doi:10.1002/sim.3988', 'Worked trial example (three doses, two endpoints template) and power measures.'],
  ['BMM2014', 'Bretz F, Maurer W, Maca J (2014). Graphical approaches to multiple testing. In: Young WR, Chen DG (eds), Clinical Trial Biostatistics and Biopharmaceutical Applications. CRC Press, Boca Raton, pp. 349–394.', 'Self-tests: Fig. 14.3; the diabetes case study (Figs. 14.5 and 14.8); the fallback family (Figs. 14.10 and 14.11); Fig. 14.13 with the parametric test.'],
  ['Maurer2011', 'Maurer W, Glimm E, Bretz F (2011). Multiple and repeated testing of primary, coprimary, and secondary hypotheses. Statistics in Biopharmaceutical Research 3(2):336–352. doi:10.1198/sbr.2010.10010', 'Successive procedures (the two doses, two endpoints and successive templates).'],
  ['Glimm2010', 'Glimm E, Maurer W, Bretz F (2010). Hierarchical testing of multiple endpoints in group-sequential trials. Statistics in Medicine 29(2):219–228. doi:10.1002/sim.3748', 'Why a secondary hypothesis must not be tested with the single-analysis critical value at α at the look where its primary is rejected. A group sequential boundary at overall level α, as if it were tested at every look, is valid (cited in the SAP interim analyses placeholder).'],
  ['MaurerBretz2013a', 'Maurer W, Bretz F (2013). Memory and other properties of multiple test procedures generated by entangled graphs. Statistics in Medicine 32(10):1739–1753. doi:10.1002/sim.5711', 'Entangled graphs: Algorithm 1 (p. 1743) for the step-through, Algorithm 2 (p. 1745) for the closed tests, the Fig. 2, Fig. 4(b) and Fig. 5 templates, truncated Holm and at least k of m (section 5.3), the default-graph view (section 5.1 and Appendix A); the definition of an alpha-exhaustive weighting scheme (eq. 3).'],
  ['MaurerBretz2013b', 'Maurer W, Bretz F (2013). Multiple testing in group sequential trials using graphical approaches. Statistics in Biopharmaceutical Research 5(4):311–320.', 'Group sequential use of a graph (not covered here): boundaries from the spending function at the local level, repeated p-values.'],
  ['Hommel2007', 'Hommel G, Bretz F, Maurer W (2007). Powerful short-cuts for multiple testing procedures with special reference to gatekeeping strategies. Statistics in Medicine 26(22):4063–4073. doi:10.1002/sim.2873', 'Why the step-by-step procedure equals the full closed test; improved parallel gatekeeping.'],
  ['Hommel2008', 'Hommel G, Bretz F (2008). Aesthetics and power considerations in multiple testing: a contradiction? Biometrical Journal 50(5):657–666. doi:10.1002/bimj.200710463', 'Shows the weakness of the fallback procedure that the improved fallback graphs address. The improved fallback II graph itself is Bretz et al. (2009), Fig. 11.'],
  ['Wiens2003', 'Wiens BL (2003). A fixed sequence Bonferroni procedure for testing multiple endpoints. Pharmaceutical Statistics 2(3):211–215. doi:10.1002/pst.64', 'The fallback procedure.'],
  ['Wiens2005', 'Wiens BL, Dmitrienko A (2005). The fallback procedure for evaluating a single family of hypotheses. Journal of Biopharmaceutical Statistics 15(6):929–942.', 'Improved fallback I.'],
  ['Westfall2001', 'Westfall PH, Krishen A (2001). Optimally weighted, fixed sequence, and gatekeeping multiple testing procedures. Journal of Statistical Planning and Inference 99(1):25–40.', 'Fixed-sequence testing.'],
  ['Zhang2015', 'Zhang Z, Wang C, Troendle JF (2015). Optimizing the order of hypotheses in serial testing of multiple endpoints in clinical trials. Statistics in Medicine 34(9):1467–1482.', 'Why the order of a fixed sequence matters, and when Holm is safer (fixed sequence template notes).'],
  ['Paux2018', 'Paux G, Dmitrienko A (2018). Penalty-based approaches to evaluating multiplicity adjustments in clinical trials: traditional multiplicity problems. Journal of Biopharmaceutical Statistics 28(1):146–168.', 'Fixed sequence lacks robustness when the effects are uncertain (fixed sequence template notes).'],
  ['DmitrienkoPaux2017', 'Dmitrienko A, Paux G (2017). Clinical trials with multiple objectives. In: Dmitrienko A, Pulkstenis E (eds), Clinical Trial Optimization Using R. CRC Press, Boca Raton, pp. 71–172.', 'Procedure B2 (Case study 2.2, Fig. 2.12 and T2, p. 128): the advanced chain procedure template, with the levels of Fig. 2.13 (p. 130) as a self-test.'],
  ['Dmitrienko2003', 'Dmitrienko A, Offen WW, Westfall PH (2003). Gatekeeping strategies for clinical trials that do not require all primary effects to be significant. Statistics in Medicine 22(15):2387–2400. doi:10.1002/sim.1526', 'Parallel gatekeeping.'],
  ['Chen2005', 'Chen X, Luo X, Capizzi T (2005). The application of enhanced parallel gatekeeping strategies. Statistics in Medicine 24(9):1385–1397. doi:10.1002/sim.2005', 'Parallel gatekeeping with the weighted Simes test: the published Simes columns (Tables I and IV) need upscaled weights.'],
  ['DmitrienkoTamhane2007', 'Dmitrienko A, Tamhane AC (2007). Gatekeeping procedures with clinical trial applications. Pharmaceutical Statistics 6(3):171–180. doi:10.1002/pst.291', 'Table II, p. 175: the "modified" adjusted p-value of the secondary family (0.026/0.1 = 0.260), valid only at the stated α. The usual adjusted p-value, which the Sketchpad gives, is 0.0533.'],
  ['Ouyang2020', 'Ouyang J, Zhang P, Carroll KJ, Lee J, Koch G (2020). Comparisons of global tests on intersection hypotheses and their application in matched parallel gatekeeping procedures. Journal of Biopharmaceutical Statistics 30(4):593–606. doi:10.1080/10543406.2019.1696355', 'Rules 1.1 and 2.1 (pp. 594–595): with Simes tests they are the weighted Simes test on the simple successive I template.'],
  ['Quan2005', 'Quan H, Luo X, Capizzi T (2005). Multiplicity adjustment for multiple endpoints in clinical trials with multiple doses of an active treatment. Statistics in Medicine 24(14):2151–2170. doi:10.1002/sim.2101', 'Procedure (1), p. 2153: Bonferroni chains from the higher to the lower dose on each endpoint, the shape of simple successive I without its two return edges.'],
  ['Wang2015', 'Wang D, Li Y, Wang X, Liu X, Fu B, Lin Y, Larsen L, Offen W (2015). Overview of multiple testing methodology and recent development in clinical trials. Contemporary Clinical Trials 45:13–20. doi:10.1016/j.cct.2015.07.014', 'Fig. 3, p. 18, and Table 1, p. 19: fixed sequences within dose, parallel and serial gatekeeping and a graph with no dead ends, worked with five sets of p-values (self-test).'],
  ['Kordzakhia2018', 'Kordzakhia G, Brechenmacher T, Ishida E, Dmitrienko A, Zheng WW, Li DF (2018). An enhanced mixture method for constructing gatekeeping procedures in clinical trials. Journal of Biopharmaceutical Statistics 28(1):113–128. doi:10.1080/10543406.2017.1399900', 'Table 1, p. 122: the enhanced Hochberg-based procedure is general successive with γ = δ under the Bretz et al. (2011) eq. 8 Simes test, which the Sketchpad does not offer.'],
  ['Li2023', 'Li X, Deng Q, Ting N (2023). Consistency based multiplicity adjustment approach: multiple doses in phase III studies. Statistics in Biopharmaceutical Research 15(4):748–754. doi:10.1080/19466315.2022.2127872', 'Section 3.4: the correlation between two dose-versus-control z statistics (correlation help in the Power and Test tabs).'],
  ['Pigorsch2025', 'Pigorsch M, Hothorn LA, Konietschke F (2025). Multiple contrast tests for count data: small sample approximations and their limitations. Biometrical Journal 67(6):e70098. doi:10.1002/bimj.70098', 'Eq. 4: the correlation of contrast tests with unequal variances (correlation help).'],
  ['Zhao2010', 'Zhao YD, Dmitrienko A, Tamura R (2010). Design and analysis considerations in clinical trials with a sensitive subpopulation. Statistics in Biopharmaceutical Research 2(1):72–83.', 'Eq. 4: the correlation between a full-population test and a subgroup test (correlation help).'],
  ['Thomas2020', 'Thomas M, Bornkamp B, Posch M, König F (2020). A multiple comparison procedure for dose-finding trials with subpopulations. Biometrical Journal 62(1):53–68. doi:10.1002/bimj.201800111', 'p. 58: the correlation of full-population and subgroup tests with unequal variances; the subgroup and its complement are uncorrelated (correlation help).'],
  ['Ondra2016', 'Ondra T, Jobjörnsson S, Beckman RA, Burman C-F, König F, Stallard N, Posch M (2016). Optimizing trial designs for targeted therapies. PLoS ONE 11(9):e0163726. doi:10.1371/journal.pone.0163726', 'Eq. 1, p. 3: the closed test of a full population and a subgroup, which is the parametric test on a Holm graph of two hypotheses. Its worst cases check the parametric constant (self-test).'],
  ['Westfall2008', 'Westfall PH, Tsai K, Ogenstad S, Tomoiaga A, Moseley S, Lu Y (2008). Clinical trials simulation: a statistical approach. Journal of Biopharmaceutical Statistics 18(4):611–630. doi:10.1080/10543400802071303', 'Binary endpoints need the tetrachoric correlation as the latent-normal input (correlation help).'],
  ['XiChen2024', 'Xi D, Chen Y (2024). Optimal weighted Bonferroni tests and their graphical extensions. Statistics in Medicine 43(3):475–500.', 'Eq. 2: the mean of a z statistic from its marginal power (Power tab).'],
  ['Dmitrienko2008', 'Dmitrienko A, Tamhane AC, Wiens BL (2008). General multistage gatekeeping procedures. Biometrical Journal 50(5):667–677.', 'Truncated Holm (the γ template).'],
  ['Huque2013', 'Huque MF, Dmitrienko A, D\'Agostino R (2013). Multiplicity issues in clinical trials with multiple objectives. Statistics in Biopharmaceutical Research 5(4):321–337. doi:10.1080/19466315.2013.807749', 'Fig. 4: the improved fallback graph with any split r of the last hypothesis\'s level between the earlier ones; also fixed sequence, fallback and truncated Holm drawn as graphs.'],
  ['HuqueAloshBhore2011', 'Huque MF, Alosh M, Bhore R (2011). Addressing multiplicity issues of a composite endpoint and its components in clinical trials. Journal of Biopharmaceutical Statistics 21(4):610–634. doi:10.1080/10543406.2011.551327', 'Fig. 3: the composite endpoint and death template (noninferiority, then superiority), with its update steps as a self-test.'],
  ['Holm1979', 'Holm S (1979). A simple sequentially rejective multiple test procedure. Scandinavian Journal of Statistics 6(2):65–70.', 'Bonferroni-Holm.'],
  ['Marcus1976', 'Marcus R, Peritz E, Gabriel KR (1976). On closed testing procedures with special reference to ordered analysis of variance. Biometrika 63(3):655–660.', 'The closure principle.'],
  ['Simes1986', 'Simes RJ (1986). An improved Bonferroni procedure for multiple tests of significance. Biometrika 73(3):751–754.', 'The Simes test.'],
  ['Gou2022', 'Gou J (2022). Quick multiple test procedures and p-value adjustments. Statistics in Biopharmaceutical Research 14(4):636–650. doi:10.1080/19466315.2021.1927825', 'p. 643: the closed Simes test on a Holm graph of three hypotheses, worked with p-values (self-test).'],
  ['Hommel1988', 'Hommel G (1988). A stagewise rejective multiple test procedure based on a modified Bonferroni test. Biometrika 75(2):383–386.', 'The closed Simes test with equal weights, which the closed Simes test of an equal-weight Holm graph gives (Bretz et al., 2011, p. 906).'],
  ['Hochberg1988', 'Hochberg Y (1988). A sharper Bonferroni procedure for multiple tests of significance. Biometrika 75(4):800–802.', 'The step-up procedure derived from the closed Simes test (p. 801). Not built in.'],
  ['DTB2009', 'Dmitrienko A, Tamhane AC, Bretz F, eds (2009). Multiple Testing Problems in Pharmaceutical Statistics. Chapman and Hall/CRC, Boca Raton. Chapter 2 by Dmitrienko A, Bretz F, Westfall PH, Troendle J, Wiens BL, Tamhane AC, Hsu JC, pp. 35–98.', 'The Hommel and Hochberg procedures (pp. 65–67; Hochberg never rejects more than Hommel, p. 67) and the Table 2.2 and 2.4 examples (self-tests).'],
  ['Sarkar1998', 'Sarkar SK (1998). Some probability inequalities for ordered MTP2 random variables: a proof of the Simes conjecture. Annals of Statistics 26(2):494–504.', 'The (unweighted) Simes inequality for MTP2 statistics.'],
  ['SamuelCahn1996', 'Samuel-Cahn E (1996). Is the Simes improved Bonferroni procedure conservative? Biometrika 83(4):928–933.', 'When the Simes test is not valid (negative dependence).'],
  ['Block2008', 'Block HW, Savits TH, Wang J (2008). Negative dependence and the Simes inequality. Journal of Statistical Planning and Inference 138:4107–4110. doi:10.1016/j.jspi.2008.03.026', 'The Simes inequality is reversed for a broad class of negatively dependent statistics, including normal statistics with non-positive correlations (Example 1, p. 4109).'],
  ['GouTamhane2018', 'Gou J, Tamhane AC (2018). Hochberg procedure under negative dependence. Statistica Sinica 28:339–362. doi:10.5705/ss.202016.0306', 'A positively quadrant dependent example in which the Simes test rejects with probability 0.07375 at α = 0.05 (Counterexample 3, Appendix D, p. 361).'],
  ['Lawrence2019', 'Lawrence J (2019). Truncated Simes tests. Biometrics 75(4):1334–1344. doi:10.1111/biom.13103', 'Two-sided p-values: the Simes test controls the error rate when the absolute statistics are positively dependent, which always holds for two normal statistics (p. 1335).'],
  ['DmitrienkoDAgostino2013', 'Dmitrienko A, D’Agostino RB Sr (2013). Traditional multiplicity adjustment methods in clinical trials. Statistics in Medicine 32(29):5172–5218. doi:10.1002/sim.5990', 'Simes-based tests under negative correlation: any inflation is typically trivial (p. 5191).'],
  ['Brannath2009', 'Brannath W, Bretz F, Maurer W, Sarkar S (2009). Trimmed weighted Simes’ test for two one-sided hypotheses with arbitrarily correlated test statistics. Biometrical Journal 51(6):885–898. doi:10.1002/bimj.200900132', 'A trimmed Simes test for two one-sided hypotheses with any correlation. Under arbitrary dependence the Simes test can reach 1.5α for two hypotheses. With normal statistics and negative correlation the excess is very small (Dmitrienko and D’Agostino, 2013, p. 5191); at most 0.02502 at α 0.025 (Lawrence, 2019, Fig. 1B, p. 1336). The trimmed test is not offered here.'],
  ['BH1997', 'Benjamini Y, Hochberg Y (1997). Multiple hypotheses testing with weights. Scandinavian Journal of Statistics 24(3):407–418.', 'The weighted Simes test.'],
  ['BY2001', 'Benjamini Y, Yekutieli D (2001). The control of the false discovery rate in multiple testing under dependency. Annals of Statistics 29(4):1165–1188.', 'Positive regression dependence (PRDS). One-sided multivariate normal statistics with non-negative correlations are PRDS.'],
  ['Kling2005', 'Kling Y (2005). Issues of multiple hypotheses testing in statistical process control. PhD thesis, Tel Aviv University.', 'The PRDS result for the weighted Simes test, as cited by Bretz et al. (2011, section 3.3). It is unpublished, so not checked here.'],
  ['BHeller2007', 'Benjamini Y, Heller R (2007). False discovery rates for spatial signals. Journal of the American Statistical Association 102(480):1272–1281.', 'The one-sided multivariate normal example (non-negative correlations) under which the weighted Simes test is valid, as cited by Bretz et al. (2011, section 3.3).'],
  ['BrannathBretz2010', 'Brannath W, Bretz F (2010). Shortcuts for locally consonant closed test procedures. Journal of the American Statistical Association 105(490):660–669.', 'Restricted hypotheses (when the free combination condition fails).'],
  ['Strassburger2008', 'Strassburger K, Bretz F (2008). Compatible simultaneous lower confidence bounds for the Holm procedure and other Bonferroni-based closed tests. Statistics in Medicine 27(24):4914–4927. doi:10.1002/sim.3338', 'Eq. (10), p. 4919: the simultaneous confidence bounds in the Test tab, for the Bonferroni graph. P. 4920: with every hypothesis rejected, the levels α times the initial weights.'],
  ['Guilbaud2008', 'Guilbaud O (2008). Simultaneous confidence regions corresponding to Holm’s step-down procedure and other closed-testing procedures. Biometrical Journal 50(5):678–692. doi:10.1002/bimj.200710449', 'Simultaneous confidence regions for Holm, fixed sequence, gatekeeping and fallback procedures (not computed here).'],
  ['Guilbaud2018', 'Guilbaud O (2018). Simultaneous confidence intervals compatible with sequentially rejective graphical procedures. Statistics in Biopharmaceutical Research 10(3):220–232. doi:10.1080/19466315.2018.1497532', 'Simultaneous confidence intervals for graphical procedures (not computed here); truncated Holm as a graph for two primary hypotheses only.'],
  ['Guilbaud2009', 'Guilbaud O (2009). Alternative confidence regions for Bonferroni-based closed-testing procedures that are not alpha-exhaustive. Biometrical Journal 51(4):721–735. doi:10.1002/bimj.200800113', 'For a graph that is not alpha-exhaustive, confidence regions that can be sharper for rejected hypotheses than the Test tab\'s bounds (not computed here).'],
  ['SchmidtBrannath2015', 'Schmidt S, Brannath W (2015). Informative simultaneous confidence intervals for the fallback procedure. Biometrical Journal 57(4):712–719. doi:10.1002/bimj.201400183', 'Table 2: the worked bounds for the fallback procedure that the self-tests reproduce, and where Guilbaud (2009) gives more.'],
  ['BrannathKlugeScharpenberg2026', 'Brannath W, Kluge L, Scharpenberg M (2026). Informative simultaneous confidence intervals for graphical test procedures. Statistical Methods in Medical Research 35(1):101–117. doi:10.1177/09622802251393666', 'Intervals that do not stick at the null value after a rejection, at the cost of slightly different decisions. Not covered here.'],
  ['SennBretz2007', 'Senn S, Bretz F (2007). Power and sample size when multiple endpoints are considered. Pharmaceutical Statistics 6(3):161–170. doi:10.1002/pst.301', 'Power to reject at least one hypothesis with several endpoints or doses. The sample size for two doses against a shared control (p. 169) checks the Power tab\'s sample size.'],
  ['LafayeDeMicheaux2014', 'Lafaye de Micheaux P, Liquet B, Marque S, Riou J (2014). Power and sample size determination in clinical trials with multiple primary continuous correlated endpoints. Journal of Biopharmaceutical Statistics 24(2):378–397. doi:10.1080/10543406.2013.860156', 'Sample sizes for three correlated endpoints with the Bonferroni and the parametric test (Table 1, p. 390), used to check the Power tab\'s sample size.'],
  ['XiBretz2019', 'Xi D, Bretz F (2019). Symmetric graphs for equally weighted tests, with application to the Hochberg procedure. Statistics in Medicine 38(27):5268–5282. doi:10.1002/sim.8375', 'Section 5.1 and Fig. 5: parallel gatekeeping with truncated Holm as an entangled graph (template). The paper tests it with the truncated Hochberg and Hochberg procedures, each a closed test with its own intersection test (p. 5271, eq. 1). The app\'s weighted Simes closure on the same graph is a Hommel-type test. It gives the paper\'s result for the section 5.1 example.'],
  ['XiTamhane2014', 'Xi D, Tamhane AC (2014). A general multistage procedure for k-out-of-n gatekeeping. Statistics in Medicine 33(8):1321–1335. doi:10.1002/sim.6028', 'The k-truncated Holm procedure for k-out-of-n gatekeeping (eqs. 6 and 8, p. 1324). The at least k of m template equals it for k = 1 and k = m − 1.'],
  ['Mielke2021', 'Mielke J, Jones B, Posch M, König F (2021). Testing procedures for claiming success on at least k out of m hypotheses with an application to biosimilar development. Statistics in Biopharmaceutical Research 13(1):106–112. doi:10.1080/19466315.2020.1730233', 'A Rüger-based stepwise procedure for at least k of m (not a graph).'],
  ['Guilbaud2022', 'Guilbaud O (2022). Note on a stepwise procedure for rejecting at least k out of m hypotheses: a simple Holm-type formulation and proof. Biometrical Journal 64(2):377–383. doi:10.1002/bimj.202000206', 'A Holm-type form of the Mielke et al. (2021) procedure (not a graph).'],
  ['Guilbaud2026', 'Guilbaud O (2026). On a Holm-related MTP for rejecting at least k hypotheses: general validity, optimality property, confidence regions, and applications. Journal of Biopharmaceutical Statistics 36(3):419–437. doi:10.1080/10543406.2024.2429478', 'Algorithm 1* (Fig. 1, p. 423), the sharper Rüger-based procedure (Remark 6, p. 424), and Table 1, p. 435: for 3 of 4 it reaches three rejections up to about 4 points more often than Holm, at correlation 0.99. Eqs. (19) and (20), p. 432 (self-test).'],
  ['Burman2009', 'Burman C-F, Sonesson C, Guilbaud O (2009). A recycling framework for the construction of Bonferroni-based multiple tests. Statistics in Medicine 28(5):739–761. doi:10.1002/sim.3513', 'Default graphs: the fixed sequences with weights of the Matrix tab\'s default-graph view and import.'],
  ['HungWang2010', 'Hung HMJ, Wang SJ (2010). Challenges to multiple testing in clinical trials. Biometrical Journal 52(6):747–756.', 'Fig. 1: the non-inferiority then superiority template with ν, τ and ω.'],
  ['Guilbaud2011', 'Guilbaud O (2011). Note on simultaneous inferences about non-inferiority and superiority for a primary and a secondary endpoint. Biometrical Journal 53(6):927–937. doi:10.1002/bimj.201000247', 'p. 930: in the Hung and Wang graph, H2,S can be rejected without H2,NI whenever ν > 0 and τ > 0 (template note).'],
  ['GuilbaudKarlsson2011', 'Guilbaud O, Karlsson P (2011). Confidence regions for Bonferroni-based closed tests extended to more general closed tests. Journal of Biopharmaceutical Statistics 21(4):682–707.', 'Example 2: Bretz et al. (2009) Fig. 14 left as the default graph of two sequences (the right graph is only close to its six-sequence default graph).'],
  ['LiZhou2021', 'Li H, Zhou H (2021). A new approach to address multiplicity in hypothesis testing with constraints. Communications in Statistics, Theory and Methods 50(1):35–60. doi:10.1080/03610926.2019.1628989', 'Fig. 7: p-value scenarios worked through the two Bretz et al. (2009) Fig. 14 graphs (self-tests).'],
  ['Minini2026', 'Minini P, Paux G, Dmitrienko A (2026). Comparison of multiple testing procedures for clinical trials with two doses and multiple ranked endpoints. Journal of Biopharmaceutical Statistics, published online 11 October 2026. doi:10.1080/10543406.2026.2741424', 'Figs. 4 and 5 are the two doses, three endpoints templates (Bretz et al., 2009, Fig. 14).'],
  ['Cavender2027', 'Cavender MA, Jastreboff AM, Cheng AYY, et al. (2027). Design and baseline characteristics of the CagriSema cardiovascular outcomes trial (REDEFINE 3). American Heart Journal 304:107626. doi:10.1016/j.ahj.2026.107626', 'Fig. 2 (p. 5): the noninferiority at two margins, then superiority on six endpoints template.'],
  ['Maher2026', 'Maher TM, Martinez F, Kreuter M, et al. (2026). Protocol and rationale for a randomised, double-blind, placebo-controlled phase 3 trial of admilparant (BMS-986278), an oral lysophosphatidic acid receptor 1 antagonist, in patients with idiopathic pulmonary fibrosis: ALOFT-IPF. BMJ Open Respiratory Research 13:e004324. doi:10.1136/bmjresp-2026-004324', 'Online supplemental figure 1b: the two doses, a primary and two key secondary endpoints template.'],
  ['Grayling2027', 'Grayling M, Jörgens S, Li S, Cresswell K, Hsu M-C, DeKlotz C, DeLozier AM, Ota T, Öhrn F (2027). A structured approach to optimizing multiple testing strategies: a case study of a psoriasis phase 3 program with a large number of hypotheses. Pharmaceutical Statistics 26:e70164. doi:10.1002/pst.70164', 'Table 1, p. 5: the power of families of hypotheses tested in sequence, used to check the warnings on the size of ε in the Test and Power tabs. Fig. 1E, p. 4: the graph of a self-test.'],
  ['Klinglmueller2014', 'Klinglmueller F, Posch M, Koenig F (2014). Adaptive graph-based multiple testing procedures. Pharmaceutical Statistics 13(6):345–356. doi:10.1002/pst.1640', 'Graphical procedures in adaptive designs with an interim analysis (not covered here).'],
  ['Lu2016', 'Lu K (2016). Graphical approaches using a Bonferroni mixture of weighted Simes tests. Statistics in Medicine 35(22):4041–4055. doi:10.1002/sim.6985', 'Adjusted p-values for the Bonferroni mixture of Simes tests (Bretz et al., 2011, eq. 8): eqs. 2 and 3 (p. 4042), used by the Simes within groups, Bonferroni between option. Its worked example (p. 4042) is a self-test. It notes that gMCP lacks this test (p. 4041).'],
  ['FDA2022', 'US Food and Drug Administration (2022). Multiple Endpoints in Clinical Trials: Guidance for Industry. October 2022.', 'Regulatory context; graphical approaches in the Appendix, section 8.'],
  ['EMA2002', 'European Medicines Agency, CPMP (2002). Points to consider on multiplicity issues in clinical trials. CPMP/EWP/908/99.', 'Regulatory context: strong control, prespecification in the protocol or analysis plan.'],
  ['EMA2017', 'European Medicines Agency, CHMP (2017). Guideline on multiplicity issues in clinical trials (draft). EMA/CHMP/44762/2017.', 'Draft to replace the 2002 Points to Consider. Hierarchical testing in sections 5.1 and 6.2. The procedure must be in the protocol. It does not name graphical approaches.'],
  ['DmitrienkoDAgostino2018', 'Dmitrienko A, D’Agostino RB Sr (2018). Multiplicity considerations in clinical trials. New England Journal of Medicine 378(22):2115–2122. doi:10.1056/NEJMra1709701', 'Co-primary endpoints: every endpoint must succeed, so no split of alpha is needed (p. 2116).'],
  ['LaLondeNissen2025', 'LaLonde A, Nissen SE (2025). Multiplicity control in clinical trials. NEJM Evidence 4(8):EVIDctw2400393. doi:10.1056/EVIDctw2400393', 'A guide for clinical readers: unadjusted and adjusted results reported side by side, and the local power of each hypothesis (p. 4).'],
  ['Asikanius2026', 'Asikanius E, Wolbers M, Akacha M, et al. (2026). Communicating results in trials with multiple hypotheses or adaptive design features. arXiv:2605.03554. doi:10.48550/arXiv.2605.03554', 'Two-sided p-values and claims of benefit (pp. 9, 11); results outside the family and at interim analyses.'],
  ['Scott2026', 'Scott M, Gsteiger S, Dohring O, Kupas K, Schlichting M (2026). Navigating priorities, statistical rigor, and decision-making on multiplicity questions in the context of the EU Joint Clinical Assessment. Statistics in Biopharmaceutical Research. doi:10.1080/19466315.2026.2677716', 'The estimand in each hypothesis (p. 4), and labelling every result as adjusted or not (Table 2).'],
  ['BretzMaurerXi2019', 'Bretz F, Maurer W, Xi D (2019). Replicability, reproducibility, and multiplicity in drug development. CHANCE 32(4):4–11. doi:10.1080/09332480.2019.1695432', 'Evidence combined across several trials (pp. 9–10). Not covered here.'],
  ['LuscheiBrannath2026a', 'Luschei R, Brannath W (2026a). Family-wise error rate control in clinical trials with overlapping populations. Statistics in Medicine 45(20–22):e70730. doi:10.1002/sim.70730', 'A pooled full-population test can exceed α when subgroup effects differ in sign, before any multiplicity adjustment (p. 8). Eq. 4 (p. 3) gives the correlation of the tests from the number of patients in each part and arm.'],
  ['LuscheiBrannath2026b', 'Luschei R, Brannath W (2026b). Multiple type I error concepts for clinical trials with overlapping populations. arXiv:2607.29528. doi:10.48550/arXiv.2607.29528', 'The correlation of the same test in two partly overlapping populations, with a common variance (p. 3; from Brannath, Hillner and Rohmeyer, 2023).'],
  ['Genz2004', 'Genz A (2004). Numerical computation of rectangular bivariate and trivariate normal and t probabilities. Statistics and Computing 14:251-260. doi:10.1023/B:STCO.0000035304.20635.31', 'The bivariate normal routine used for blocks of two correlated hypotheses in the parametric test (1.4.0), and inside the integration for blocks of three and four.'],
  ['Genz2009', 'Genz A, Bretz F (2009). Computation of Multivariate Normal and t Probabilities. Lecture Notes in Statistics 195. Springer. doi:10.1007/978-3-642-01689-9', 'The recursive conditioning used for blocks of three and four correlated hypotheses in the parametric test (section 2.1.2), the variable ordering (section 4.1.3), the treatment of singular correlation matrices (section 4.1.4) and the randomised lattice rule used for blocks of five or more.'],
  ['gMCP', 'Rohmeyer K, Klinglmüller F (2024). gMCP: Graph Based Multiple Comparison Procedures. R package version 0.8-17. https://github.com/kornl/gMCP', 'Templates, ε convention, upscale option, Simes within groups rule; R export.'],
  ['graphicalMCP', 'Xi D, Brockmann E (2026). graphicalMCP: Graphical Multiple Comparison Procedures. R package version 0.3.1. https://openpharma.github.io/graphicalMCP/', 'R export and the validation scripts.'],
  ['Spiers2026', 'Spiers ADV, Grayling MJ, Wheeler GM, Mander AP (2026). Gain-function optimisation of graphical multiple testing procedures for confirmatory clinical trials. arXiv:2609.19994. https://arxiv.org/abs/2609.19994', 'The Optimise tab: gain functions (section 2.3.1), the hurdle form and elicitation (section 2.4, eq. 5, p. 8), expected gain (eq. 3), the optimisation problem (eq. 6), noncentrality from nominal power (eq. 9), re-estimation on a fresh sample (p. 20) and the note that a gain function may be commercially sensitive (p. 19). Examples 3 and 4 are self-tests.'],
  ['multigrain', 'Spiers A, Moldovan-Grünfeld D (2026). multigrain: Optimise Graphical Approaches to Multiple Testing Procedures. R package version 1.0.0. https://CRAN.R-project.org/package=multigrain', 'The search the Optimise tab writes a script for: simulate_pvalues(), trial_success(), graph_constraint(), graph_optimise(). The app reads $hyp_weight, $trans_matrix, $power and $solution from the result and reimplements nothing from the package. Its constraint rules were checked against the package\'s own validation code. LGPL (>= 3).']
];
/* 1.4.35: works cited in the template notes, code comments and self-tests by author and year only (the literature check of
   4 December 2026, Appendix B). References only, taken from the PDFs; alphabetical. */
const REFERENCES_ALSO = [
  ['Brannath2023', 'Brannath W, Hillner C, Rohmeyer K (2023). The population-wise error rate for clinical trials with overlapping populations. Statistical Methods in Medical Research 32(2):334–352. doi:10.1177/09622802221135249'],
  ['BretzHothornWestfall2010', 'Bretz F, Hothorn T, Westfall P (2010). Multiple Comparisons Using R. Chapman & Hall/CRC, Boca Raton.'],
  ['Ding2025', 'Ding AA, Li Y, Wu SS (2025). Designing trials with multiple objectives with graphical approach for multiple scenarios. Contemporary Clinical Trials Communications 48:101569. doi:10.1016/j.conctc.2025.101569'],
  ['Dmitrienko2006', 'Dmitrienko A, Wiens B, Westfall P (2006). Fallback tests in dose-response clinical trials. Journal of Biopharmaceutical Statistics 16(5):745–755. doi:10.1080/10543400600860600'],
  ['DmitrienkoTamhane2011', 'Dmitrienko A, Tamhane AC (2011). Mixtures of multiple testing procedures for gatekeeping applications in clinical trials. Statistics in Medicine 30:1473–1488. doi:10.1002/sim.4008'],
  ['Dunnett1955', 'Dunnett CW (1955). A multiple comparison procedure for comparing several treatments with a control. Journal of the American Statistical Association 50(272):1096–1121.'],
  ['Giacalone2018', 'Giacalone M, Zirilli A, Cozzucoli PC, Alibrandi A (2018). Bonferroni-Holm and permutation tests to compare health data: methodological and applicative issues. BMC Medical Research Methodology 18:81. doi:10.1186/s12874-018-0540-8'],
  ['GoemanSolari2010', 'Goeman JJ, Solari A (2010). The sequential rejection principle of familywise error control. Annals of Statistics 38(6):3782–3810. doi:10.1214/10-AOS829'],
  ['Guilbaud2007', 'Guilbaud O (2007). Bonferroni parallel gatekeeping: transparent generalizations, adjusted p-values, and short direct proofs. Biometrical Journal 49(6):917–927. doi:10.1002/bimj.200610361'],
  ['Higham2002', 'Higham NJ (2002). Computing the nearest correlation matrix: a problem from finance. IMA Journal of Numerical Analysis 22(3):329–343. doi:10.1093/imanum/22.3.329'],
  ['Hommel1986', 'Hommel G (1986). Multiple test procedures for arbitrary dependence structures. Metrika 33:321–336.'],
  ['Huque2016', 'Huque MF (2016). Validity of the Hochberg procedure revisited for clinical trial applications. Statistics in Medicine 35:5–20. doi:10.1002/sim.6617'],
  ['HuqueMushtiAlosh2018', 'Huque M, Mushti S, Alosh M (2018). Recycling of significance levels in testing multiple hypotheses of confirmatory clinical trials. In: Peace KE, Chen DG, Menon S (eds), Biopharmaceutical Applied Statistics Symposium, Volume 3: Pharmaceutical Applications. ICSA Book Series in Statistics. Springer, Singapore, pp. 91–118. doi:10.1007/978-981-10-7820-0_6'],
  ['Kundu2026', 'Kundu MG, Deng Q, Chen C, Chowdhury NR (2026). Multiple testing, adaptive design, and seamless design. In: Kundu MG, Ghosh S (eds), Statistics in Clinical Development of Cancer Drugs. IISA Series on Statistics and Data Science. Springer, Singapore, pp. 239–275. doi:10.1007/978-981-95-9518-1_7'],
  ['Li2011', 'Li J (2011). A simple and flexible Holm gatekeeping procedure. Biometrical Journal 53(5):797–809. doi:10.1002/bimj.201000040'],
  ['Luo2013', 'Luo X, Chen G, Ouyang SP, Turnbull BW (2013). A multiple comparison procedure for hypotheses with gatekeeping structure. Biometrika 100(2):301–317. doi:10.1093/biomet/ass083'],
  ['MaurerBretzXun2023', 'Maurer W, Bretz F, Xun X (2023). Optimal test procedures for multiple hypotheses controlling the familywise expected loss. Biometrics 79(4):2781–2793. doi:10.1111/biom.13907'],
  ['MaurerHothornLehmacher1995', 'Maurer W, Hothorn LA, Lehmacher W (1995). Multiple comparisons in drug clinical trials and preclinical assays: a-priori ordered hypotheses. In: Vollmar J (ed.), Testing Principles in Clinical and Preclinical Trials. Biometrie in der chemisch-pharmazeutischen Industrie 6. Gustav Fischer, Stuttgart, pp. 3–18.'],
  ['Meijer2019', 'Meijer RJ, Krebs TJP, Goeman JJ (2019). Hommel\'s procedure in linear time. Biometrical Journal 61:73–82. doi:10.1002/bimj.201700316'],
  ['MillenDmitrienko2011', 'Millen BA, Dmitrienko A (2011). Chain procedures: a class of flexible closed testing procedures with clinical trial applications. Statistics in Biopharmaceutical Research 3(1):14–30. doi:10.1198/sbr.2010.09014'],
  ['Qiu2026', 'Qiu Z, Yu L, Guo W (2026). A graphical framework for testing hierarchically structured hypothesis families. Statistics in Biopharmaceutical Research, published online 15 June 2026. doi:10.1080/19466315.2026.2661386'],
  ['RauchBeyersmann2013', 'Rauch G, Beyersmann J (2013). Planning and evaluating clinical trials with composite time-to-first-event endpoints in a competing risk framework. Statistics in Medicine 32:3595–3608. doi:10.1002/sim.5798'],
  ['Ristl2016', 'Ristl R, Frommlet F, Koch A, Posch M (2016). Fallback tests for co-primary endpoints. Statistics in Medicine 35:2669–2686. doi:10.1002/sim.6911'],
  ['Ristl2024', 'Ristl R, Götte H, Schüler A, Posch M, König F (2024). Simultaneous inference procedures for the comparison of multiple characteristics of two survival functions. Statistical Methods in Medical Research 33(4):589–610. doi:10.1177/09622802241231497'],
  ['Robertson2020', 'Robertson DS, Wason JMS, Bretz F (2020). Graphical approaches for the control of generalized error rates. Statistics in Medicine 39:3135–3155. doi:10.1002/sim.8595'],
  ['Slepian1962', 'Slepian D (1962). The one-sided barrier problem for Gaussian noise. Bell System Technical Journal 41(2):463–501. doi:10.1002/j.1538-7305.1962.tb02419.x'],
  ['TamhaneGou2018', 'Tamhane AC, Gou J (2018). Advances in p-value based multiple test procedures. Journal of Biopharmaceutical Statistics 28(1):10–27. doi:10.1080/10543406.2017.1378666'],
  ['WangTing2014', 'Wang B, Ting N (2014). An application of graphical approach to construct multiple testing procedures in a hypothetical phase III design. Frontiers in Public Health 1:75. doi:10.3389/fpubh.2013.00075'],
  ['WiensDmitrienkoMarchenko2013', 'Wiens BL, Dmitrienko A, Marchenko O (2013). Selection of hypothesis weights and ordering when testing multiple hypotheses in clinical trials. Journal of Biopharmaceutical Statistics 23(6):1403–1419. doi:10.1080/10543406.2013.834920'],
  ['WolfZhou2021', 'Wolf J, Zhou H (2021). A simple data-driven fallback procedure for multiple comparisons. Communications in Statistics - Theory and Methods 50(13):3179–3197. doi:10.1080/03610926.2019.1691231'],
  ['Xie2012', 'Xie C (2012). Weighted multiple testing correction for correlated tests. Statistics in Medicine 31:341–352. doi:10.1002/sim.4434'],
  ['Zhan2022', 'Zhan T, Hartford A, Kang J, Offen W (2022). Optimizing graphical procedures for multiplicity control in a confirmatory clinical trial via deep learning. Statistics in Biopharmaceutical Research 14(1):92–102. doi:10.1080/19466315.2020.1799855'],
  ['Zhang1997', 'Zhang J, Quan H, Ng J, Stepanavage ME (1997). Some statistical methods for multiple endpoints in clinical trials. Controlled Clinical Trials 18:204–221.']
];
/* SAP text: paragraphs with their bold lead-ins, and the reference list (sapText in core.js) */
function sapPlainText(sap) { return sap.paragraphs.join('\n\n'); }
function sapParasHTML(sap) { return sap.paragraphs.map((t, i) => { const h = sap.heads && sap.heads[i]; return h && t.startsWith(h + '. ') ? `<p><b>${esc(h)}.</b> ${esc(t.slice(h.length + 2))}</p>` : `<p>${esc(t)}</p>`; }).join(''); }
function sapRefsText(sap) { return sap.refs && sap.refs.length ? 'References\n' + sap.refs.join('\n') : ''; }
function sapRefsHTML(sap) { return sap.refs && sap.refs.length ? `<p><b>References</b></p>${sap.refs.map(r => `<p class="small">${esc(r)}</p>`).join('')}` : ''; }
function aboutHTML() {
  const refs = REFERENCES.map(r => `<li id="ref-${r[0]}">${esc(r[1])}<br><span class="small muted">${esc(r[2])}</span></li>`).join('');
  const refsAlso = REFERENCES_ALSO.map(r => `<li id="ref-${r[0]}">${esc(r[1])}</li>`).join('');
  return `<p><b>Multiplicity Graph Sketchpad</b> version ${esc(APP_VERSION)} (${esc(APP_DATE)}). A single-page tool for drawing, testing and documenting graphical multiple comparison procedures. It runs entirely in your browser. Nothing you enter is sent anywhere. Visits to the live page are counted without cookies, by GoatCounter: it is sent only the page's fixed address and title, never your graph. A downloaded copy counts nothing.</p>
  <p><b>Author</b><br>Niamh Fitzgerald${AUTHOR_URL ? ` (<a class="ext" href="${esc(AUTHOR_URL)}" target="_blank" rel="noopener">LinkedIn</a>)` : ''}${AUTHOR_ORCID ? `<br>ORCID: <a class="ext" href="${esc(AUTHOR_ORCID)}" target="_blank" rel="noopener">${esc(AUTHOR_ORCID.replace('https://orcid.org/', ''))}</a>` : ''}</p>
  <p><b>How to cite</b><br>${esc(citeText())}</p>
  <p class="small muted">For BibTeX and a sentence for a paper, open the Export tab and press How to cite.</p>
  <p><b>Licence</b><br>MIT Licence. Copyright (c) 2026 Niamh Fitzgerald. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: the above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. The software is provided "as is", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement. In no event shall the authors or copyright holders be liable for any claim, damages or other liability, whether in an action of contract, tort or otherwise, arising from, out of or in connection with the software or the use or other dealings in the software.</p>
  <p class="small muted">Fonts: Atkinson Hyperlegible (Braille Institute of America) and JetBrains Mono (JetBrains), both under the SIL Open Font License 1.1, embedded in this file.</p>
  <p><b>Please check before relying on a result</b></p>
  <ul class="tips">
    <li>The Bonferroni procedure controls the familywise error rate in the strong sense for any dependence between the test statistics. The Simes options control the error rate with positively dependent (PRDS or MTP2) one-sided statistics. With two-sided p-values they do so when the absolute statistics are positively dependent, which always holds for two normal statistics (Lawrence, 2019). The parametric option needs one-sided p-values whose statistics are multivariate normal with the correlations you enter. The SAP text states the condition for the test you chose.</li>
    <li>Parametric adjusted p-values are exact for blocks of two to four correlated hypotheses. For blocks of five or more they are Monte Carlo estimates (512-point lattice, 12 random shifts), and the standard error is shown with the result. For a regulatory submission, confirm them in R with graphicalMCP or gMCP using the exported code.</li>
    <li>Closed tests are available for up to 12 hypotheses. The step-by-step view, adjusted p-values and power simulation for the Bonferroni graph have no such limit (power up to 10 for closed tests).</li>
    <li>Entangled graphs (Maurer and Bretz, 2013, Statistics in Medicine): gMCP tests them with Bonferroni only and rejects when p is strictly below the level, so a p-value equal to its level is the one case where the two differ. The Simes and parametric closed tests on an entangled graph follow p. 1746 of the paper (the full closure on the Algorithm 2 weights). gMCP does not run them, so confirm those by hand from the intersection weights in the exported code.</li>
    <li>Not covered: trimmed Simes tests, group sequential designs (Maurer and Bretz, 2013, Statistics in Biopharmaceutical Research), adaptive designs (Klinglmueller, Posch and Koenig, 2014) and simultaneous confidence intervals other than the Test tab&rsquo;s bounds for the Bonferroni graph (Guilbaud, 2008, 2009, 2018; Brannath, Kluge and Scharpenberg, 2026). Nor are co-primary endpoints, where every endpoint must succeed and no split of alpha is needed (Dmitrienko and D’Agostino, 2018, p. 2116), or evidence combined across several trials (Bretz, Maurer and Xi, 2019). graphicalMCP (version 0.3.1) tests a graph at each look of a group sequential design (<code>graph_test_shortcut_gsd</code>). gMCP has experimental functions for an adaptive interim analysis (<code>doInterim</code>, <code>secondStageTest</code>).</li>
    <li>Simultaneous confidence intervals (Test tab, Plain language off): one-sided bounds compatible with the Bonferroni graph (Strassburger and Bretz, 2008, eq. 10; Bretz et al., 2009, section 3.2). A rejected hypothesis&rsquo;s bound is its null value, unless every hypothesis is rejected. The p-values decide the test; the estimates and standard errors give the bounds. Not for the Simes or parametric tests, two-sided p-values or entangled graphs. For a graph that is not alpha-exhaustive, Guilbaud (2009) can give sharper bounds for rejected hypotheses (Schmidt and Brannath, 2015, Table 2). The exported R code uses gMCP&rsquo;s <code>simConfint</code> where it gives these bounds, and works them out by hand otherwise.</li>
    <li>Sample size (Power tab, Plain language off): the smallest number of patients per group whose simulated power to succeed reaches a target, with the test set in the Test tab and the Power tab&rsquo;s correlations, success rule and simulated trials. Effects are standardised. Each test statistic has mean d&radic;(n f), as in gMCP&rsquo;s <code>sampSize</code>, where f is the share of patients times r/(1 + r) for an allocation ratio r and n is the control group. The tests are z-tests (known variances), so with t-tests and small groups a few more patients are needed. Checked against Lafaye de Micheaux et al. (2014, Table 1) and Senn and Bretz (2007, p. 169). The exported R code gives the power at n and n &minus; 1 with graphicalMCP (gMCP&rsquo;s <code>calcPower</code> for an entangled graph), and for the Bonferroni test also gMCP&rsquo;s own search, <code>sampSize</code>.</li>
    <li>Two-sided p-values can be entered for the Bonferroni and Simes tests. The parametric test refuses them. For the Bonferroni graph, two-sided p-values with a check of the direction of the effect amount to one-sided testing at &alpha;/2. For the closed Simes test they do not. An effect in the harmful direction can help other hypotheses to be rejected, so use one-sided p-values for claims of benefit (Asikanius et al., 2026, p. 11). For two-sided statements, run the graph twice on one-sided p-values, once for benefit and once for harm, each at &alpha;/2 (Asikanius et al., 2026, pp. 9–10).</li>
    <li>With the Simes or parametric tests, a graph that is not alpha-exhaustive does not guarantee its order of testing. A hypothesis can be rejected while the hypotheses that pass weight to it are not.</li>
    <li>The hypotheses are assumed to satisfy the free combination condition (Holm, 1979). If some combinations of true and false hypotheses are impossible (restricted hypotheses), the procedures still control the familywise error rate but may be conservative (Bretz et al., 2011, p. 895; Brannath and Bretz, 2010). The tool does not exploit such restrictions.</li>
    <li>Optimised graphs (Optimise tab, Spiers et al., 2026): multigrain reports the expected gain on the same simulated sample it optimised on, which is a little optimistic. The app re-estimates it on a fresh sample when the result is opened, and flags a clear gap. The optimisation chooses the weights only. Error rate control does not depend on how they were chosen. The gain function may be commercially sensitive, so it leaves the app in a file, link or SAP text only when you switch that on.</li>
    <li>Regulatory context: the FDA guidance on multiple endpoints (2022, Appendix, section 8) describes graphical approaches, and the EMA points to consider on multiplicity (2002) ask for the procedure to be fully specified in the protocol or statistical analysis plan.</li>
  </ul>
  <p><b>Validation</b><br>The built-in self-test (More menu) checks the engine against worked examples from the papers below and against direct implementations of Holm, Hommel and the closed tests. Results were cross-checked against graphicalMCP for the Bonferroni, Simes and parametric tests. The Optimise tab's expected gain was cross-checked against Tables 4 and 5 of Spiers et al. (2026) and against a real multigrain run.${REPO_URL ? ' The source and the test scripts are in the repository.' : ''}</p>
  <p><b>References</b></p><ol class="refs">${refs}</ol>
  <p><b>Also cited in the template notes and self-tests</b></p><ol class="refs" start="${REFERENCES.length + 1}">${refsAlso}</ol>`;
}
function showAbout() { closeMenu(); openModal('About this tool', aboutHTML()); }
$('aboutBtn').addEventListener('click', showAbout);
$('versionBtn').textContent = 'v' + APP_VERSION;
$('versionBtn').addEventListener('click', showAbout);

$('modalClose').addEventListener('click', closeModal);
$('modal').addEventListener('click', e => { if (e.target.id === 'modal' && !selfTestEarly(e)) closeModal(); });

document.addEventListener('keydown', e => {
  if (!$('modal').hidden) { if (e.key === 'Escape' && !selfTestEarly(e)) closeModal(); return; }
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !typing && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && !typing && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); return; }
  if (presenting && !typing) {
    if (e.key === 'Escape') { exitPresent(); return; }
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); presentNext(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); presentBack(); return; }
    if (e.key === 'r' || e.key === 'R') { if (!testBusy()) { presentEndShown = false; T = newTest(); renderAll(); } return; }
  }
  if (e.key === 'Escape') {
    if ($('moreMenu').open) { closeMenu(); return; }
    if ($('arrangeMenu').open) { $('arrangeMenu').open = false; return; }
    if (linking) { cancelLinking(); return; }
    if (!typing && sel) setSel(null);
    return;
  }
  if (typing || mod) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && mode === 'design') { e.preventDefault(); deleteSelection(); return; }
  if (e.key === '?') $('helpBtn').click();
});

window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (!h.startsWith('g1') || (G.nodes.length && h === encodeShare(G))) return;
  /* a link entered while a test is running does not load (1.4.33), so the address goes back to the graph shown */
  try { if (!loadGraph(decodeShare(h))) scheduleHash(); } catch (err) { /* ignore bad links */ }
});
/* Refit when the canvas gets wider or narrower (window resized, phone turned), unless the user has moved the view.
   From 1.4.4 also refit, even after a zoom or pan, when the page switches between the wide layout and the narrow one
   (900px): the drawing changes shape completely, and a kept zoom left the graph under the hint box or outside the drawing
   (release check 29, and a tablet turned from landscape to portrait). Within one layout a moved view is kept, as before.
   From 1.4.5, in presentation mode also refit when the screen turns between upright and sideways, even after a drag:
   that mode has no Fit button, and on a real iPhone a drag sideways left the graph at its sideways size once turned
   upright. A resize that does not turn the screen keeps a moved view, and design mode is as in 1.4.4. */
const portraitView = () => window.matchMedia('(orientation: portrait)').matches;
let lastCanvasW = 0, lastNarrowLayout = narrowLayout(), lastPortrait = portraitView();
new ResizeObserver(() => {
  const w = Math.round(svg.getBoundingClientRect().width), nl = narrowLayout(), switched = nl !== lastNarrowLayout;
  const pv = portraitView(), turned = presenting && pv !== lastPortrait;
  placeHint(); /* the hint moves under the toolbar or back beside it as the drawing narrows or widens (1.4.12) */
  if (lastCanvasW && ((autoFit && Math.abs(w - lastCanvasW) > 2) || switched || turned)) fitView(); else applyView();
  lastCanvasW = w; lastNarrowLayout = nl; lastPortrait = pv;
}).observe(svg);
/* Presentation mode in the narrow layout (1.4.4): a longer caption makes the bar taller, so refit unless the presenter has zoomed */
let lastBarH = 0;
new ResizeObserver(() => {
  const h = Math.round($('presentBar').getBoundingClientRect().height);
  if (presenting && narrowLayout() && autoFit && lastBarH && Math.abs(h - lastBarH) > 4) fitView();
  lastBarH = h;
}).observe($('presentBar'));

/* ---------- start ---------- */
(function init() {
  svg.setAttribute('aria-label', touchWords(svg.getAttribute('aria-label'))); /* "Double-tap to add" on a touch screen (1.4.4) */
  const startHint = document.querySelector('#starter .starter-box > p.muted'); if (startHint) startHint.textContent = touchWords(startHint.textContent);
  const sk = store.get('mgs-skin');
  if (sk && ['auto', 'cream', 'white', 'dark'].includes(sk)) { $('skinSelect').value = sk; applySkin(sk); }
  if (store.get('mgs-num') === 'dec') { numMode = 'dec'; $('decToggle').checked = true; }
  if (store.get('mgs-snap') === '1') { snap = true; $('snapToggle').checked = true; }
  if (store.get('mgs-ptitle') === '0') titleOnPics = false;
  if (store.get('mgs-green') === '1') greenRejected = true;
  if (GAPS[store.get('mgs-gap')]) setGap(store.get('mgs-gap'));
  setPlain(store.get('mgs-plain') === '1', true);
  if (store.get('mgs-hints') === '0') { hints = false; $('hintToggle').checked = false; }
  initMatrixStatic();
  initExportPanel();
  loadKept();
  let loaded = false;
  const h = location.hash.slice(1);
  if (h.startsWith('g1')) { try { loadGraph(decodeShare(h), { checkpoint: false }); loaded = true; } catch (err) { /* fall back to the example */ } }
  if (!loaded) {
    loadGraph(templateJSON('bretz'), { checkpoint: false });
    const ps = ['0.004', '0.009', '0.011', '0.03'];
    G.nodes.forEach((n, i) => { n.p = ps[i] || ''; });
  }
  hist.past = []; hist.future = [];
  renderAll();
  requestAnimationFrame(fitView);
  resolveDownloads();
})();
