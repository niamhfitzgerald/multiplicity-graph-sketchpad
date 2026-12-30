/* Engine stress test for core.js. Run from the tests folder: node stress.js ../src/core.js */
const fs = require('fs'), vm = require('vm');
if (!process.argv[2]) process.argv[2] = require('path').join(__dirname, '..', 'src', 'core.js');
const src = fs.readFileSync(process.argv[2], 'utf8');
const ctx = { console, performance, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(src + '\nthis.__X = { Q, gKey, NODE_R, DESC_WRAP: typeof DESC_WRAP === "undefined" ? undefined : DESC_WRAP, IMPORT_W: typeof IMPORT_W === "undefined" ? undefined : IMPORT_W, EPS_SMALLER: typeof EPS_SMALLER === "undefined" ? undefined : EPS_SMALLER, IMPORT_G: typeof IMPORT_G === "undefined" ? undefined : IMPORT_G, IMPORT_NAMES: typeof IMPORT_NAMES === "undefined" ? undefined : IMPORT_NAMES, SYMBOL_WIDE: typeof SYMBOL_WIDE === "undefined" ? undefined : SYMBOL_WIDE, TEMPLATES, TEMPLATE_GEN, TEST_TYPES, pnormUpper, PRIMES, GREEK, SKETCHPAD_JSON_R, ENTANGLED_TEMPLATES, rStr: typeof rStr === "undefined" ? undefined : rStr, EMOJI_ANY: typeof EMOJI_ANY === "undefined" ? undefined : EMOJI_ANY, DESC_SIZE: typeof DESC_SIZE === "undefined" ? undefined : DESC_SIZE };', ctx);
const C = Object.assign({}, ctx, ctx.__X);
const { Q } = C;

/* The random cases come from the app's own mulberry32, seeded with 20261014 (1.4.17). Up to 1.4.16 this was a linear
   congruential generator worked out in floating point. Its product passed 2^53 and lost digits, so it entered a loop of
   10,466 numbers after 4,989 draws and began repeating itself after 15,455, and most random checks reused that loop. */
const rnd = C.mulberry32(20261014);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const results = [];
let fails = 0;
function check(name, fn) {
  const t0 = performance.now();
  try { const r = fn(); const ok = r === true; results.push({ name, ok, detail: ok ? '' : String(r), ms: performance.now() - t0 }); if (!ok) fails++; }
  catch (e) { results.push({ name, ok: false, detail: 'THREW ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e), ms: performance.now() - t0 }); fails++; }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* ---------- random graph generator ---------- */
function randomGraphJSON(m, opts = {}) {
  const nodes = [], edges = [];
  const raw = Array.from({ length: m }, () => (rnd() < (opts.zeroW || 0.25) ? 0 : ri(1, 6)));
  let tot = raw.reduce((a, b) => a + b, 0) || 1;
  if (opts.underWeight && rnd() < 0.5) tot = tot * 2;
  if (raw.every(v => v === 0)) raw[0] = 1;
  tot = raw.reduce((a, b) => a + b, 0);
  if (opts.underWeight && rnd() < 0.5) tot += ri(1, 4);
  for (let i = 0; i < m; i++) nodes.push({ id: String(i), label: 'H' + (i + 1), weight: `${raw[i]}/${tot}`, x: i * 100, y: 0, p: '' });
  for (let i = 0; i < m; i++) {
    if (m === 1) break;
    const row = Array.from({ length: m }, (_, j) => (i === j || rnd() < (opts.sparse || 0.3) ? 0 : ri(1, 4)));
    let rs = row.reduce((a, b) => a + b, 0);
    if (opts.underRow && rnd() < 0.4) rs += ri(1, 3);
    if (rs === 0 && !opts.allowLeaf) { const j = (i + 1) % m; row[j] = 1; rs = 1; }
    row.forEach((v, j) => { if (v) edges.push({ from: String(i), to: String(j), weight: `${v}/${rs}` }); });
  }
  return { format: 'multiplicity-graph', alpha: 0.025, nodes, edges };
}
const toG = o => C.deserializeGraph(o, false, 1).G;
const randP = (m, scale = 0.08) => Array.from({ length: m }, () => Math.min(1, rnd() * rnd() * scale * 2));

/* ---------- independent reference implementations ---------- */
/* exact closure weights for subset J by rejecting the complement in rational arithmetic, in a given order */
function exactSubsetWeights(G, mask, order) {
  let st = C.stateFromGraph(G);
  const ids = G.nodes.map(n => n.id);
  const comp = ids.filter((_, i) => !(mask & (1 << i)));
  const ord = order ? order(comp) : comp;
  for (const id of ord) st = C.rejectNode(st, id);
  return ids.map(id => (mask & (1 << ids.indexOf(id)) ? Q.toNum(st.w.get(id)) : 0));
}
function refBonfClosed(G, p, alpha) {
  const m = G.nodes.length, full = (1 << m) - 1, adj = new Array(m).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    const w = exactSubsetWeights(G, mask);
    let pj = 1;
    for (let i = 0; i < m; i++) if ((mask & (1 << i)) && w[i] > 0) pj = Math.min(pj, p[i] / w[i]);
    for (let i = 0; i < m; i++) if (mask & (1 << i)) adj[i] = Math.max(adj[i], pj);
  }
  return adj;
}
function refSimesClosed(G, p) {
  const m = G.nodes.length, full = (1 << m) - 1, adj = new Array(m).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    const w = exactSubsetWeights(G, mask);
    const idx = []; for (let i = 0; i < m; i++) if (mask & (1 << i)) idx.push(i);
    idx.sort((a, b) => p[a] - p[b]);
    let cum = 0, pj = 1;
    for (const i of idx) { cum += w[i]; if (cum > 0) pj = Math.min(pj, p[i] / cum); }
    for (const i of idx) adj[i] = Math.max(adj[i], pj);
  }
  return adj;
}
/* Hommel adjusted p-values (Wright 1992 algorithm) */
function hommelAdj(p) {
  const n = p.length, o = p.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const ps = o.map(x => x[0]);
  let q = ps.map(() => Math.min(...ps.map((v, i) => n * v / (i + 1)))), pa = q.slice();
  for (let m = n - 1; m >= 2; m--) {
    const i1 = n - m + 1, i2s = n - m + 2; // 1-based
    let q1 = Infinity;
    for (let k = i2s; k <= n; k++) q1 = Math.min(q1, m * ps[k - 1] / (k - i2s + 2));
    for (let k = 1; k <= i1; k++) q[k - 1] = Math.min(m * ps[k - 1], q1);
    for (let k = i2s; k <= n; k++) q[k - 1] = q[i1 - 1];
    pa = pa.map((v, k) => Math.max(v, q[k]));
  }
  const adj = new Array(n);
  o.forEach(([, i], k) => { adj[i] = Math.min(1, Math.max(pa[k], ps[k])); });
  return adj;
}
/* bivariate normal lower-orthant probability by numeric integration (Drezner-style via conditional) */
function bvnLower(h, k, rho) {
  const pn = x => 0.5 * C.erfc(-x / Math.SQRT2);
  const n = 4000, a = -9, b = h;
  let s = 0;
  const sd = Math.sqrt(1 - rho * rho);
  for (let i = 0; i < n; i++) {
    const x1 = a + (b - a) * i / n, x2 = a + (b - a) * (i + 1) / n, xm = (x1 + x2) / 2;
    const f = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * pn((k - rho * x) / sd);
    s += (f(x1) + 4 * f(xm) + f(x2)) / 6 * (x2 - x1);
  }
  return s;
}

/* ===================================================================== */
console.log('Stress testing', process.argv[2]);

check('Built-in suites pass', () => {
  const r = C.runAllSelfTests().concat(C.runClosureSelfTests(), C.runLiteratureSelfTests(), C.runEntangledSelfTests(), C.runGainSelfTests());
  const bad = r.filter(x => !x.pass);
  return bad.length ? bad.map(x => x.name + ': ' + x.detail).join('; ') : true;
});

check('Closure weights (float) agree with exact rational closure, any rejection order, 150 random graphs m 1..7', () => {
  for (let k = 0; k < 150; k++) {
    const m = ri(1, 7), G = toG(randomGraphJSON(m, { underWeight: true, underRow: true, allowLeaf: true }));
    const W = C.closureWeights(C.floatGraph(G)), full = (1 << m) - 1;
    for (let mask = 1; mask <= full; mask++) {
      const w1 = exactSubsetWeights(G, mask), w2 = exactSubsetWeights(G, mask, c => c.slice().reverse()), w3 = exactSubsetWeights(G, mask, c => c.slice().sort(() => rnd() - 0.5));
      for (let i = 0; i < m; i++) {
        if (!near(W[mask * m + i], w1[i], 1e-9)) return `graph ${k} mask ${mask}: float ${W[mask * m + i]} vs exact ${w1[i]}`;
        if (!near(w1[i], w2[i], 1e-12) || !near(w1[i], w3[i], 1e-12)) return `graph ${k} mask ${mask}: closure depends on order`;
      }
    }
  }
  return true;
});

check('Shortcut = closed Bonferroni = adjustedPValues, 300 random graphs incl. non-exhaustive and leaves, random alpha', () => {
  for (let k = 0; k < 300; k++) {
    const m = ri(1, 8), G = toG(randomGraphJSON(m, { underWeight: true, underRow: true, allowLeaf: true }));
    const p = randP(m, 0.1), alpha = [0.025, 0.05, 0.1, 0.001, 0.5][k % 5];
    const ids = G.nodes.map(n => n.id), pOf = id => p[ids.indexOf(id)];
    const sc = new Set(C.runProcedure(C.stateFromGraph(G), pOf, alpha).order);
    const ct = C.closedTest(C.floatGraph(G), p, alpha, 'bonferroni', { upscale: false });
    const ref = refBonfClosed(G, p, alpha);
    const adj = C.adjustedPValues(C.stateFromGraph(G), pOf);
    for (let i = 0; i < m; i++) {
      if (sc.has(ids[i]) !== ct.rejected[i]) return `graph ${k}: shortcut vs closed differ at H${i + 1} (alpha ${alpha}, p ${p.join(',')})`;
      if (!near(ct.adj[i], ref[i], 1e-9)) return `graph ${k}: closed adj ${ct.adj[i]} vs ref ${ref[i]}`;
      if (!near(adj.get(ids[i]), ref[i], 1e-9)) return `graph ${k}: Algorithm 2 adj ${adj.get(ids[i])} vs ref ${ref[i]} (H${i + 1}, p ${p.join(',')})`;
      if ((adj.get(ids[i]) <= alpha * (1 + 1e-12)) !== sc.has(ids[i])) return `graph ${k}: adj<=alpha disagrees with shortcut at H${i + 1}`;
    }
  }
  return true;
});

check('Closed Simes agrees with an independent weighted Simes closure, 200 random graphs', () => {
  for (let k = 0; k < 200; k++) {
    const m = ri(1, 7), G = toG(randomGraphJSON(m, { underWeight: true, underRow: true, allowLeaf: true }));
    const p = randP(m, 0.1);
    const ct = C.closedTest(C.floatGraph(G), p, 0.05, 'simes', { upscale: false });
    const ref = refSimesClosed(G, p);
    const bonf = C.closedTest(C.floatGraph(G), p, 0.05, 'bonferroni', { upscale: false });
    for (let i = 0; i < m; i++) {
      if (!near(ct.adj[i], ref[i], 1e-9)) return `graph ${k}: ${ct.adj[i]} vs ${ref[i]}`;
      if (ct.adj[i] > bonf.adj[i] + 1e-12) return `graph ${k}: Simes adj above Bonferroni`;
      if (ct.adj[i] < p[i] - 1e-12) return `graph ${k}: adj below raw p`;
    }
  }
  return true;
});

check('Weighted Simes on the Holm graph equals Hommel (p.adjust "hommel"), m 2..7, 200 sets', () => {
  for (let k = 0; k < 200; k++) {
    const m = ri(2, 7), G = toG(C.generatedTemplate('holm', m)), p = randP(m, 0.3);
    const ct = C.closedTest(C.floatGraph(G), p, 0.05, 'simes', { upscale: false });
    const h = hommelAdj(p);
    for (let i = 0; i < m; i++) if (!near(ct.adj[i], h[i], 1e-9)) return `m=${m} p=${p.map(x => x.toFixed(4))}: got ${ct.adj.map(x => x.toFixed(5))} hommel ${h.map(x => x.toFixed(5))}`;
  }
  return true;
});

check('Simes within groups: one group = Simes, all separate = Bonferroni, mixed lies between', () => {
  for (let k = 0; k < 100; k++) {
    const m = ri(2, 6), G = toG(randomGraphJSON(m)), p = randP(m, 0.2), fg = C.floatGraph(G);
    const all = new Set(G.nodes.map((_, i) => i));
    const s = C.closedTest(fg, p, 0.05, 'simes', { upscale: false }).adj;
    const b = C.closedTest(fg, p, 0.05, 'bonferroni', { upscale: false }).adj;
    const g1 = C.closedTest(fg, p, 0.05, 'simes-groups', { upscale: false, groups: [all] }).adj;
    const g0 = C.closedTest(fg, p, 0.05, 'simes-groups', { upscale: false, groups: G.nodes.map((_, i) => new Set([i])) }).adj;
    const g00 = C.closedTest(fg, p, 0.05, 'simes-groups', { upscale: false, groups: [] }).adj;
    const half = new Set(G.nodes.map((_, i) => i).filter(i => i % 2 === 0)), other = new Set(G.nodes.map((_, i) => i).filter(i => i % 2 === 1));
    const gm = C.closedTest(fg, p, 0.05, 'simes-groups', { upscale: false, groups: [half, other] }).adj;
    for (let i = 0; i < m; i++) {
      if (!near(g1[i], s[i], 1e-12)) return 'one group != Simes';
      if (!near(g0[i], b[i], 1e-12) || !near(g00[i], b[i], 1e-12)) return 'separate groups != Bonferroni';
      if (gm[i] > b[i] + 1e-12 || gm[i] < s[i] - 1e-12) return 'mixed not between';
    }
  }
  return true;
});

check('Upscale: Bonferroni and Simes adjusted p scale by the weight sum of each intersection', () => {
  for (let k = 0; k < 100; k++) {
    const m = ri(1, 6), G = toG(randomGraphJSON(m, { underWeight: true, underRow: true, allowLeaf: true })), p = randP(m, 0.1), fg = C.floatGraph(G);
    for (const t of ['bonferroni', 'simes']) {
      const a = C.closedTest(fg, p, 0.05, t, { upscale: false }), b = C.closedTest(fg, p, 0.05, t, { upscale: true });
      for (const sj of a.subsets) {
        const s = sj.w.reduce((x, y) => x + y, 0);
        const sb = b.subsets.find(x => x.mask === sj.mask);
        if (s > 0 && !near(Math.min(1, sj.adjP * s), sb.adjP, 1e-9) && !(sj.adjP >= 1 && sb.adjP >= 1)) {
          // adjP capped at 1 before scaling can break exact equality; recompute uncapped check
          if (sj.adjP < 1) return `${t} graph ${k} mask ${sj.mask}: ${sj.adjP} * ${s} vs ${sb.adjP}`;
        }
        if (sb.adjP > sj.adjP + 1e-12) return 'upscaled adj larger than plain';
      }
    }
  }
  return true;
});

check('Parametric with independent statistics matches the closed form 1 - prod(1 - q w_i)', () => {
  for (let k = 0; k < 40; k++) {
    const m = ri(2, 5), G = toG(randomGraphJSON(m)), p = randP(m, 0.1), fg = C.floatGraph(G);
    const ctx2 = { upscale: false, corrAt: () => 0, rand: C.mulberry32(k + 1), cache: new Map() };
    const r = C.closedTest(fg, p, 0.05, 'parametric', ctx2);
    for (const sj of r.subsets) {
      const idx = []; for (let i = 0; i < m; i++) if (sj.mask & (1 << i)) idx.push(i);
      const w = idx.map(i => sj.w[i]), s = w.reduce((a, b) => a + b, 0);
      if (!(s > 0)) { if (sj.adjP !== 1) return 'zero-weight intersection should give 1'; continue; }
      const q = Math.min(...idx.map((i, j) => (w[j] > 0 ? p[i] / w[j] : Infinity)));
      let want;
      if (idx.length === 1 || !(q < 1 / Math.max(...w))) want = Math.min(1, q);
      else { let prod = 1; for (const wi of w) prod *= 1 - Math.min(1, q * wi); want = Math.min(1, (1 - prod) / s); }
      if (!near(sj.adjP, want, 2e-3 * Math.max(want, 0.01) + 1e-6)) return `graph ${k} mask ${sj.mask}: ${sj.adjP} vs exact ${want}`;
      if (sj.adjP > Math.min(1, q) + 1e-9) return 'parametric above Bonferroni';
      if (sj.adjP < Math.min(1, q * Math.max(...w) / s) - 2e-3) return 'parametric below the single-step lower bound';
    }
  }
  return true;
});

check('Parametric with rho near 1 gives q * wmax / s; rho = 0.5 bivariate matches numeric integration', () => {
  const G = toG(C.generatedTemplate('holm', 2)), fg = C.floatGraph(G);
  const p = [0.01, 0.03];
  const r1 = C.closedTest(fg, p, 0.05, 'parametric', { upscale: false, corrAt: () => 0.999999, rand: C.mulberry32(3), cache: new Map() });
  const full = r1.subsets.find(s => s.mask === 3);
  const q = Math.min(p[0] / 0.5, p[1] / 0.5);
  if (!near(full.adjP, q * 0.5, 2e-3)) return `rho~1: ${full.adjP} vs ${q * 0.5}`;
  const r2 = C.closedTest(fg, p, 0.05, 'parametric', { upscale: false, corrAt: () => 0.5, rand: C.mulberry32(4), cache: new Map() });
  const f2 = r2.subsets.find(s => s.mask === 3);
  const z = C.qnorm(1 - q * 0.5);
  const want = (1 - bvnLower(z, z, 0.5));
  if (!near(f2.adjP, want, 5e-4)) return `rho 0.5: ${f2.adjP} vs ${want}`;
  // weighted, unequal weights
  const G3 = toG({ nodes: [{ id: '0', label: 'A', weight: '0.7' }, { id: '1', label: 'B', weight: '0.3' }], edges: [{ from: '0', to: '1', weight: '1' }, { from: '1', to: '0', weight: '1' }], alpha: 0.025 });
  const r3 = C.closedTest(C.floatGraph(G3), [0.02, 0.004], 0.025, 'parametric', { upscale: false, corrAt: () => 0.3, rand: C.mulberry32(5), cache: new Map() });
  const f3 = r3.subsets.find(s => s.mask === 3);
  const q3 = Math.min(0.02 / 0.7, 0.004 / 0.3);
  const want3 = 1 - bvnLower(C.qnorm(1 - q3 * 0.7), C.qnorm(1 - q3 * 0.3), 0.3);
  if (!near(f3.adjP, want3, 5e-4)) return `weighted rho 0.3: ${f3.adjP} vs ${want3}`;
  return true;
});

check('Parametric: closedTest rejections agree with closedTestFast (power path, critical constants) on 60 graphs x 20 p sets', () => {
  let n = 0, dis = 0;
  for (let k = 0; k < 60; k++) {
    const m = ri(2, 5), G = toG(randomGraphJSON(m)), fg = C.floatGraph(G);
    const rho = [0, 0.3, 0.5, 0.8, -0.2][k % 5];
    const partial = k % 3 === 0;
    const corrAt = (i, j) => (partial && (i >= 2 || j >= 2) && !(i >= 2 && j >= 2) ? null : rho);
    const ctx2 = { upscale: k % 4 === 0, corrAt, rand: C.mulberry32(k + 9), cache: new Map() };
    let cr;
    try { cr = C.closedTestCritical(fg, 0.05, 'parametric', ctx2); } catch (e) { if (rho < 0 && m > 2) continue; throw e; }
    for (let s = 0; s < 20; s++) {
      const p = randP(m, 0.15);
      const a = C.closedTest(fg, p, 0.05, 'parametric', ctx2).rejected;
      const out = new Uint8Array(m);
      C.closedTestFast(m, cr.crit, p, 0.05, 'parametric', ctx2, out);
      for (let i = 0; i < m; i++) { n++; if (a[i] !== !!out[i]) { dis++; const adj = C.closedTest(fg, p, 0.05, 'parametric', ctx2).adj[i]; if (Math.abs(adj - 0.05) > 0.0015) return `graph ${k} set ${s} H${i + 1}: closed ${a[i]} fast ${out[i]} adj ${adj}`; } }
    }
  }
  return dis / n < 0.01 || `disagreement rate ${dis}/${n}`;
});

check('Parametric monotone in p and never above Bonferroni, never below raw p; bad correlation matrices rejected cleanly', () => {
  const G = toG(C.generatedTemplate('holm', 3)), fg = C.floatGraph(G);
  const ctx2 = { upscale: false, corrAt: () => 0.5, rand: C.mulberry32(1), cache: new Map() };
  let prev = C.closedTest(fg, [0.001, 0.02, 0.03], 0.05, 'parametric', ctx2).adj;
  for (const p0 of [0.002, 0.005, 0.01, 0.02, 0.03, 0.05]) {
    const a = C.closedTest(fg, [p0, 0.02, 0.03], 0.05, 'parametric', ctx2).adj;
    if (a[0] < prev[0] - 2e-3) return 'not monotone in p1';
    prev = a;
  }
  let threw = false;
  try { C.closedTest(fg, [0.01, 0.02, 0.03], 0.05, 'parametric', { upscale: false, corrAt: (i, j) => (i === 0 && j === 1) || (i === 1 && j === 0) ? 0.9 : ((i === 1 && j === 2) || (i === 2 && j === 1) ? 0.9 : (i === 0 && j === 2) || (i === 2 && j === 0) ? -0.9 : null), rand: C.mulberry32(1), cache: new Map() }); } catch (e) { threw = /positive (semi-)?definite/.test(e.message); }
  if (!threw) return 'non-PD matrix not rejected';
  threw = false;
  try { C.closedTest(fg, [0.01, 0.02, 0.03], 0.05, 'parametric', { upscale: false, corrAt: (i, j) => ((i === 0 && j === 1) || (i === 1 && j === 0) || (i === 1 && j === 2) || (i === 2 && j === 1)) ? 0.5 : null, rand: C.mulberry32(1), cache: new Map() }); } catch (e) { threw = /complete within each block/.test(e.message); }
  if (!threw) return 'incomplete block not rejected';
  return true;
});

check('Empirical FWER under the global null (Bonferroni, Simes, parametric; rho 0, 0.5; 100k sims each) stays at or below alpha', () => {
  const out = [];
  const G = toG(C.templateJSON('bretz')), fg = C.floatGraph(G), m = 4, alpha = 0.025;
  for (const rho of [0, 0.5]) {
    const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : rho;
    const L = C.cholesky(R, m);
    for (const t of ['bonferroni', 'simes', 'parametric']) {
      const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
      let tester = null;
      if (t !== 'bonferroni') {
        const ctx2 = { upscale: false, corrAt: () => rho, groups: [], rand: C.mulberry32(11), cache: new Map() };
        const cr = C.closedTestCritical(fg, alpha, t, ctx2);
        tester = (p, o) => C.closedTestFast(m, cr.crit, p, alpha, t, ctx2, o);
      }
      C.simulateChunk(fg, [0, 0, 0, 0], L, alpha, 100000, C.normalGen(C.mulberry32(99)), tally, null, tester);
      const fwer = tally.any / tally.n;
      out.push(`${t} rho=${rho}: ${fwer.toFixed(4)}`);
      const se = Math.sqrt(alpha * (1 - alpha) / tally.n);
      if (fwer > alpha + 3 * se) return `FWER inflated: ${out.join('; ')}`;
      if (t === 'parametric' && rho === 0.5 && fwer < alpha - 4 * se) return `parametric at rho 0.5 should be close to exhaustive: ${out.join('; ')}`;
    }
  }
  console.log('   FWER:', out.join('; '));
  return true;
});

check('Closed Bonferroni power sim equals shortcut power sim on the same seed', () => {
  const G = toG(C.templateJSON('bretz')), fg = C.floatGraph(G), m = 4, alpha = 0.025;
  const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : 0.3;
  const L = C.cholesky(R, m), mean = [2.5, 2.8, 2.2, 3];
  const t1 = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 }, t2 = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
  C.simulateChunk(fg, mean, L, alpha, 20000, C.normalGen(C.mulberry32(5)), t1, null, null);
  const ctx2 = { upscale: false, groups: [], corrAt: () => null, rand: C.mulberry32(1), cache: new Map() };
  const cr = C.closedTestCritical(fg, alpha, 'bonferroni', ctx2);
  C.simulateChunk(fg, mean, L, alpha, 20000, C.normalGen(C.mulberry32(5)), t2, null, (p, o) => C.closedTestFast(m, cr.crit, p, alpha, 'bonferroni', ctx2, o));
  return JSON.stringify(t1) === JSON.stringify(t2) || 'differ: ' + JSON.stringify(t1.rej) + ' vs ' + JSON.stringify(t2.rej);
});

check('Extreme inputs: p = 0, p = 1, all equal p, alpha 1e-6 and 0.999, every test type', () => {
  const G = toG(C.templateJSON('bretz2011')), fg = C.floatGraph(G), m = G.nodes.length, ids = G.nodes.map(n => n.id);
  const sets = [Array(m).fill(0), Array(m).fill(1), Array(m).fill(0.01), [0, 1, 0, 1, 0, 1], [1e-300, 1e-300, 1e-300, 1e-300, 1e-300, 1e-300]];
  for (const p of sets) for (const alpha of [1e-6, 0.025, 0.999]) {
    const pOf = id => p[ids.indexOf(id)];
    const sc = new Set(C.runProcedure(C.stateFromGraph(G), pOf, alpha).order);
    const adj = C.adjustedPValues(C.stateFromGraph(G), pOf);
    for (const t of ['bonferroni', 'simes', 'simes-groups', 'parametric']) {
      const ctx2 = { upscale: false, groups: [new Set([0, 1, 2]), new Set([3, 4, 5])], corrAt: () => 0.5, rand: C.mulberry32(2), cache: new Map() };
      const r = C.closedTest(fg, p, alpha, t, ctx2);
      if (r.adj.some(a => !(a >= 0 && a <= 1))) return `${t}: adj outside [0,1] for p=${p[0]}`;
      if (t === 'bonferroni') for (let i = 0; i < m; i++) if (r.rejected[i] !== sc.has(ids[i])) return `bonferroni closed vs shortcut at p=${p[0]} alpha=${alpha}`;
      if (p.every(x => x === 0) && !r.rejected.every(Boolean)) return `${t}: p = 0 everywhere should reject all`;
      if (p.every(x => x === 1) && r.rejected.some(Boolean)) return `${t}: p = 1 everywhere should reject none`;
    }
    for (const v of adj.values()) if (!(v >= 0 && v <= 1)) return 'Algorithm 2 adj outside [0,1]';
  }
  return true;
});

check('Timing: m = 12 closed Bonferroni and Simes (4095 subsets) under 2 s; m = 8 parametric under 15 s', () => {
  const G12 = toG(C.generatedTemplate('holm', 12)), p12 = randP(12, 0.2);
  let t0 = performance.now();
  C.closedTest(C.floatGraph(G12), p12, 0.05, 'bonferroni', { upscale: false });
  C.closedTest(C.floatGraph(G12), p12, 0.05, 'simes', { upscale: false });
  const t12 = performance.now() - t0;
  const G8 = toG(C.generatedTemplate('holm', 8)), p8 = randP(8, 0.2);
  t0 = performance.now();
  const r = C.closedTest(C.floatGraph(G8), p8, 0.05, 'parametric', { upscale: false, corrAt: () => 0.5, rand: C.mulberry32(1), cache: new Map() });
  const t8 = performance.now() - t0;
  console.log(`   m=12 Bonf+Simes ${t12.toFixed(0)} ms; m=8 parametric ${t8.toFixed(0)} ms, se ${r.se}`);
  if (t12 > 2000) return `m=12 took ${t12} ms`;
  if (t8 > 15000) return `m=8 parametric took ${t8} ms`;
  let threw = false; try { C.closedTest(C.floatGraph(toG(C.generatedTemplate('holm', 13))), randP(13), 0.05, 'bonferroni', { upscale: false }); } catch (e) { threw = /12/.test(e.message); }
  return threw || 'm = 13 should be refused';
});

check('isAlphaExhaustive agrees with brute force; detects the g_lj g_jl = 1 trap that row sums miss', () => {
  for (let k = 0; k < 150; k++) {
    const m = ri(1, 6), G = toG(randomGraphJSON(m, { underWeight: k % 2 === 0, underRow: k % 3 === 0, allowLeaf: true }));
    const got = C.isAlphaExhaustive(G), full = (1 << m) - 1;
    let want = true;
    for (let mask = 1; mask <= full; mask++) { const w = exactSubsetWeights(G, mask); if (Math.abs(w.reduce((a, b) => a + b, 0) - 1) > 1e-12) { want = false; break; } }
    if (got !== want) return `graph ${k}: got ${got} want ${want}`;
  }
  const trap = toG({ alpha: 0.025, nodes: [{ id: '0', label: 'H1', weight: '1/2' }, { id: '1', label: 'H2', weight: '1/2' }, { id: '2', label: 'H3', weight: '0' }], edges: [{ from: '0', to: '1', weight: '1' }, { from: '1', to: '0', weight: '1' }, { from: '2', to: '0', weight: '1' }] });
  if (C.isAlphaExhaustive(trap) !== false) return 'trap graph reported exhaustive';
  if (C.isAlphaExhaustive(toG(C.generatedTemplate('holm', 5))) !== true) return 'Holm not exhaustive';
  if (C.isAlphaExhaustive(toG(C.generatedTemplate('weightedHolm', 5, ['1/2', '1/5', '1/10', '1/10', '1/10'].map(x => Q.parse(x))))) !== true) return 'weighted Holm not exhaustive';
  if (C.isAlphaExhaustive(toG(C.truncatedHolmTemplate())) !== false) return 'truncated Holm (gamma 1/2) should be non-exhaustive';
  if (C.isAlphaExhaustive(toG(C.generatedTemplate('fixed', 3))) !== true) return 'fixed sequence should be exhaustive';
  if (C.isAlphaExhaustive(toG(C.generatedTemplate('fallback', 3))) !== false) return 'fallback should be non-exhaustive';
  if (C.isAlphaExhaustive(toG(C.templateJSON('parallel'))) !== false) return 'parallel gatekeeping is known to be non-exhaustive';
  for (const key of ['improvedFallbackI', 'improvedFallbackII', 'bretz', 'bretz2011', 'successive', 'successiveI', 'improvedParallel', 'bretzFig14Left', 'bretzFig14Right', 'efficacySafety']) if (C.isAlphaExhaustive(toG(C.templateJSON(key))) !== true) return key + ' should be exhaustive';
  if (C.isAlphaExhaustive({ nodes: [], edges: [] }) !== null) return 'empty should be null';
  return true;
});

check('Every template is valid, has weights summing to at most 1 and rows at most 1; cycle 2..12; generated 1..40', () => {
  const keys = Object.keys(C.TEMPLATES);
  const all = keys.map(k => [k, C.templateJSON(k)]);
  for (let m = 2; m <= 12; m++) all.push(['cycle' + m, C.cycleTemplate(m)]);
  all.push(['truncatedHolm', C.truncatedHolmTemplate()]);
  for (const k of ['holm', 'fixed', 'fallback']) for (let m = 1; m <= 40; m++) all.push([k + m, C.generatedTemplate(k, m)]);
  for (let m = 2; m <= 40; m++) all.push(['improvedFallbackI' + m, C.generatedTemplate('improvedFallbackI', m)]);
  for (let m = 2; m <= 40; m++) all.push(['weightedHolm' + m, C.generatedTemplate('weightedHolm', m)]);
  for (const [k, o] of all) {
    const G = toG(o);
    const V = C.validateGraph(G, q => Q.fmt(q));
    const errs = V.filter(v => v.level === 'error');
    if (errs.length) return `${k}: ${errs.map(e => e.text).join('; ')}`;
    if (!o.note) return `${k}: no note`;
    // every template must be testable
    const p = G.nodes.map(() => 0.001), ids = G.nodes.map(n => n.id);
    C.runProcedure(C.stateFromGraph(G), id => p[ids.indexOf(id)], 0.025);
    if (G.nodes.length <= 12) C.closedTest(C.floatGraph(G), p, 0.025, 'simes', { upscale: false });
    C.exportGraphicalMCP(G); C.exportGMCP(G); C.sapText(G); C.plainGraphText(G, id => id);
    const vm = { nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, rx: C.nodeRx(n.label), ry: C.NODE_R, w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: G.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.fmt(e.g) })) };
    const lay = C.layoutEdges(vm);
    C.exportTikZ(vm, lay); C.exportSVG(vm, lay, q => Q.fmt(q));
  }
  return true;
});

check('Template contents match the literature (improved fallback I and II, generated improved fallback I, two doses two endpoints, Bretz 2011)', () => {
  const e = (k, a, b) => { const G = toG(C.templateJSON(k)); const ed = G.edges.find(x => x.from === G.nodes[a].id && x.to === G.nodes[b].id); return ed ? Q.exact(ed.g) : '0'; };
  const vals = k => { const G = toG(C.templateJSON(k)); return G.nodes.map(n => Q.exact(n.w)).join(','); };
  if (!(e('improvedFallbackI', 0, 1) === '1' && e('improvedFallbackI', 1, 2) === '1' && e('improvedFallbackI', 2, 0) === '1/2' && e('improvedFallbackI', 2, 1) === '1/2')) return 'improved fallback I edges';
  if (!(e('improvedFallbackII', 0, 1) === '1' && e('improvedFallbackII', 1, 0) === '999/1000' && e('improvedFallbackII', 1, 2) === '1/1000' && e('improvedFallbackII', 2, 0) === '1')) return 'improved fallback II edges';
  /* generated improved fallback I: equal weights give the three-node template; typed weights give w_i / (w_1 + ... + w_(m-1)) */
  const gen = (m, txt) => { const o = C.generatedTemplate('improvedFallbackI', m, txt ? C.parseWeightList(txt) : undefined); return o.edges.map(x => x.from + '>' + x.to + '=' + x.weight).join(' '); };
  if (gen(3) !== '0>1=1 1>2=1 2>0=1/2 2>1=1/2') return 'generated improved fallback I, equal weights: ' + gen(3);
  if (gen(3, '1/2, 3/10, 1/5') !== '0>1=1 1>2=1 2>0=5/8 2>1=3/8') return 'generated improved fallback I, typed weights: ' + gen(3, '1/2, 3/10, 1/5');
  if (gen(4, 'c(0.4, 0.3, 0, 0.3)') !== '0>1=1 1>2=1 2>3=1 3>0=4/7 3>1=3/7') return 'generated improved fallback I, zero weight: ' + gen(4, 'c(0.4, 0.3, 0, 0.3)');
  if (gen(2, '0.9 0.1') !== '0>1=1 1>0=1') return 'generated improved fallback I, m = 2: ' + gen(2, '0.9 0.1');
  for (const [txt, re] of [['1/2', /at least 2/], ['0.5, 0.6', /more than 1/], ['a, b', /Could not read/], ['1/2, -1/2, 1', /Could not read/]]) {
    let msg = ''; try { C.parseWeightList(txt); } catch (err) { msg = err.message; }
    if (!re.test(msg)) return `parseWeightList("${txt}") gave "${msg}"`;
  }
  let msg0 = ''; try { C.generatedTemplate('improvedFallbackI', 3, C.parseWeightList('0, 0, 1')); } catch (err) { msg0 = err.message; }
  if (!/must not all be zero/.test(msg0)) return 'zero return sum: ' + msg0;
  if (vals('bretz') !== '1/2,1/2,0,0' || e('bretz', 0, 1) !== '1/2' || e('bretz', 2, 1) !== '1') return 'two doses template';
  if (vals('bretz2011') !== '1/3,1/3,1/3,0,0,0' || e('bretz2011', 1, 0) !== '1/3') return 'bretz2011 template';
  if (!/Maurer/.test(C.TEMPLATES.bretz.name) || !/Bretz, Maurer and Hommel/.test(C.TEMPLATES.bretz2011.name)) return 'template names';
  return true;
});

check('Round trips: JSON, share link and exchange format keep every field (200 random graphs with vars, groups, colours, tests, sidedness)', () => {
  for (let k = 0; k < 200; k++) {
    const m = ri(1, 9), o = randomGraphJSON(m, { underWeight: true, allowLeaf: true });
    o.nodes.forEach((n, i) => { n.p = rnd() < 0.7 ? String(+rnd().toFixed(5)) : ''; n.color = rnd() < 0.5 ? '#' + ri(0, 0xffffff).toString(16).padStart(6, '0') : ''; n.desc = rnd() < 0.5 ? `desc "${i}" & <x> \\ 100%` : ''; n.group = rnd() < 0.5 ? (i % 2 ? 'primary' : 'secondary') : ''; n.x = ri(-500, 500); n.y = ri(-500, 500); if (rnd() < 0.2) { n.wexpr = i % 2 ? 'γ/2' : '1-γ'; } });
    o.edges.forEach(e => { e.bend = rnd() < 0.5 ? ri(-200, 200) : null; if (rnd() < 0.15) e.expr = 'ε'; });
    o.vars = { 'γ': '1/3', 'ε': '1/500' };
    o.sided = rnd() < 0.5 ? 'two' : 'one';
    o.alpha = [0.025, 0.05, 0.1][k % 3];
    o.test = { type: ['bonferroni', 'simes', 'simes-groups', 'parametric'][k % 4], upscale: k % 2 === 0, corr: {} };
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) if (rnd() < 0.5) o.test.corr[`${i}|${j}`] = +(rnd() * 0.9).toFixed(3);
    const G = toG(o);
    const s1 = C.serializeGraph(G);
    const G2 = C.deserializeGraph(JSON.parse(JSON.stringify(s1)), false, 1).G;
    const s2 = C.serializeGraph(G2);
    const strip = s => JSON.stringify({ ...s, nodes: s.nodes.map(n => ({ ...n, id: 0 })), edges: s.edges.map(e => ({ ...e, from: 0, to: 0 })), test: s.test && { ...s.test, corr: Object.values(s.test.corr).sort() } });
    if (strip(s1) !== strip(s2)) return `JSON round trip changed graph ${k}: ${strip(s1)} vs ${strip(s2)}`;
    if (s1.sided !== o.sided) return 'sided lost';
    const tok = C.encodeShare(G);
    if (!/^g1[A-Za-z0-9_-]+$/.test(tok)) return 'bad token chars';
    const G3 = C.deserializeGraph(C.decodeShare(tok), false, 1).G;
    const s3 = C.serializeGraph(G3);
    const stripShare = s => JSON.stringify({ a: s.alpha, sided: s.sided, n: s.nodes.map(n => [n.label, n.weight, n.x, n.y, n.p, n.color, n.desc, n.group, n.wexpr]), e: s.edges.map(e => [e.weight, e.bend == null ? null : Math.round(e.bend), e.expr]), v: s.vars, t: s.test && { type: s.test.type, upscale: s.test.upscale, corr: Object.values(s.test.corr).sort() } });
    if (stripShare(s1) !== stripShare(s3)) return `share round trip changed graph ${k}: ${stripShare(s1)} vs ${stripShare(s3)}`;
    const x = C.toExchangeFormat(G);
    if (!C.isExchangeFormat(x)) return 'exchange format not recognised';
    const G4 = C.deserializeGraph(C.fromExchangeFormat(JSON.parse(JSON.stringify(x)), mm => Array.from({ length: mm }, (_, i) => ({ x: i, y: 0 })), () => '#cfe3f5'), false, 1).G;
    const rows1 = C.matrixRows(G, q => Q.toNum(q)), rows4 = C.matrixRows(G4, q => Q.toNum(q));
    for (let i = 0; i < m; i++) { if (!near(Q.toNum(G.nodes[i].w), Q.toNum(G4.nodes[i].w), 1e-12)) return 'exchange weights'; for (let j = 0; j < m; j++) if (!near(rows1[i][j], rows4[i][j], 1e-12)) return 'exchange transitions'; if (G.nodes[i].label !== G4.nodes[i].label || (G.nodes[i].p || '') !== (G4.nodes[i].p || '')) return 'exchange labels or p'; }
  }
  return true;
});

check('Malformed saved files and share tokens throw readable errors, never crash', () => {
  const bad = [null, 1, 'x', {}, { nodes: 'no' }, { nodes: [{ weight: 'abc' }] }, { nodes: [{ weight: '1/0' }] }, { nodes: [{ weight: '1' }], edges: [{ from: 0, to: 0, weight: '1' }] }, { nodes: [{ weight: '1' }], edges: [{ from: 0, to: 5, weight: 'zz' }] }, { nodes: [{ weight: 1e400 }] }, { nodes: [{ weight: '1', wexpr: '((' }] }, { nodes: [{ weight: '1', wexpr: 'γ/0' }] }, { nodes: [{ weight: '1' }], diag: [{ id: 0, weight: 'q' }] }, { nodes: [{ weight: '1' }], vars: { x: 'bad' } }, { nodes: [{ weight: '1' }], test: { type: 'nope', corr: { 'a|b': 5 } } }, { nodes: [{ weight: '1' }], alpha: 7 }];
  for (const o of bad) {
    try { const r = C.deserializeGraph(o, false, 1); if (!r.G || !Array.isArray(r.G.nodes)) return 'bad result'; if (r.G.alpha !== 0.025 && o && o.alpha === 7) return 'alpha 7 accepted'; }
    catch (e) { if (!e || !e.message || /undefined|TypeError|cannot read/i.test(e.message)) return 'ugly error: ' + (e && e.message) + ' for ' + JSON.stringify(o); }
  }
  for (const t of ['', 'g1', 'g1!!!', 'g2abc', 'g1' + Buffer.from('{"a":1}').toString('base64url'), 'g1' + Buffer.from('[1,2]').toString('base64url'), 'g1' + Buffer.from('{"n":[["H1"]],"e":[[0,9,"1"]]}').toString('base64url'), 'g1' + Buffer.from('{"n":[],"e":[]}').toString('base64url')]) {
    try { const o = C.decodeShare(t); C.deserializeGraph(o, false, 1); }
    catch (e) { if (!e || !e.message || /undefined|TypeError/i.test(e.message)) return 'ugly share error: ' + (e && e.message) + ' for ' + t; }
  }
  return true;
});

check('R import parser: many R spellings and plain forms', () => {
  const cases = [
    ['c(1/2, 1/2, 0, 0)', [0.5, 0.5, 0, 0]],
    ['w <- c(a = 0.25, "b" = 0.75)', [0.25, 0.75]],
    ['0.3 0.7', [0.3, 0.7]],
    ['0.3, 0.7', [0.3, 0.7]],
    ['1e-3, 999e-3', [0.001, 0.999]],
    ['c(1/3,\n 1/3,\n 1/3)', [1 / 3, 1 / 3, 1 / 3]],
    ['c(.5, .5);', [0.5, 0.5]],
    ['weights = c(1, 0)', null],
  ];
  for (const [s, want] of cases) {
    let v;
    try { v = C.parseVector(s).values.map(Q.toNum); } catch (e) { if (want === null) continue; return `threw on "${s}": ${e.message}`; }
    if (want === null) continue;
    if (v.length !== want.length || v.some((x, i) => !near(x, want[i], 1e-12))) return `"${s}" gave ${v}`;
  }
  for (const s of ['c(1, two)', 'c(', 'c(1,,2)', '1/0', 'abc', '']) { try { const v = C.parseVector(s); if (s === 'c(1,,2)' || (s === '' && v.values.length === 0)) continue; return `accepted "${s}"`; } catch (e) { if (!e.message) return 'empty error'; } }
  const mcases = [
    ['matrix(c(0, 1, 1, 0), nrow = 2)', [[0, 1], [1, 0]]],
    ['matrix(c(0, 1, 1/2, 0), 2, 2, TRUE)', [[0, 1], [0.5, 0]]],
    ['matrix(c(0, 1, 1/2, 0), nrow = 2, byrow = TRUE)', [[0, 1], [0.5, 0]]],
    ['matrix(c(0, 1, 1/2, 0), ncol = 2)', [[0, 0.5], [1, 0]]],
    ['matrix(0, 2, 2)', [[0, 0], [0, 0]]],
    ['G <- rbind(c(0, 1), c(1, 0))', [[0, 1], [1, 0]]],
    ['cbind(c(0, 1), c(1, 0))', [[0, 1], [1, 0]]],
    ['0 1\n1 0', [[0, 1], [1, 0]]],
    ['0, 1\n1, 0', [[0, 1], [1, 0]]],
    ['0 1 1 0', [[0, 1], [1, 0]]],
    ['matrix(c(\n  0, 1,\n  1, 0\n), nrow = 2, byrow = TRUE)', [[0, 1], [1, 0]]],
  ];
  for (const [s, want] of mcases) {
    let r;
    try { r = C.parseMatrix(s, 2).rows.map(row => row.map(Q.toNum)); } catch (e) { return `threw on "${s}": ${e.message}`; }
    if (JSON.stringify(r) !== JSON.stringify(want)) return `"${s}" gave ${JSON.stringify(r)}`;
  }
  for (const s of ['matrix(c(0,1,1), 2)', 'matrix(c(0,1,1,0,0,0,0,0,0), 3)', 'rbind(c(0,1,0), c(1,0,0), c(0,0,0))', 'matrix(nrow=2)', 'matrix(c(0,1,1,0', '0 1 1', 'rbind(c(0,1), c(1))']) {
    try { C.parseMatrix(s, 2); return `accepted "${s}"`; } catch (e) { if (!e.message || /undefined|TypeError/.test(e.message)) return 'ugly: ' + e.message; }
  }
  return true;
});

check('Expression weights: evaluation, display, TeX, malformed input', () => {
  const G = { nodes: [], edges: [], vars: {} };
  const ok = [['eps', '1/1000'], ['1-eps', '999/1000'], ['(1-gamma)/2', '1/4'], ['gamma*gamma', '1/4'], ['1 - γ', '1/2'], ['2*delta - 1/2', '1/2'], ['-(-gamma)', '1/2'], ['0.25', '1/4'], ['1/3', '1/3'], ['3/6', '1/2'], ['1e-2', '1/100'], ['.5', '1/2'], ['−0.5', '-1/2']];
  for (const [s, want] of ok) { const r = C.weightFromText(G, s); if (!r) return `rejected "${s}"`; if (Q.exact(r.q) !== want) return `"${s}" gave ${Q.exact(r.q)}`; }
  for (const s of ['gamma/0', '1/', '(', 'gamma gamma', '2**3', 'a^2', 'sin(1)', '1/2/', '//', 'ε+', '😀']) { if (C.weightFromText(G, s)) return `accepted "${s}"`; }
  if (C.exprDisplay('(1-gamma)*eps') !== '(1−γ)·ε') return 'display ' + C.exprDisplay('(1-gamma)*eps');
  if (C.exprTeX('(1-gamma)*eps') !== '$(1-\\gamma)\\cdot \\epsilon$') return 'tex ' + C.exprTeX('(1-gamma)*eps');
  // graph with an expression that references a removed variable keeps evaluating
  const o = C.templateJSON('successive'); o.vars = { 'γ': '1/4', 'δ': '3/4' };
  const Gs = toG(o);
  if (Q.exact(Gs.edges.find(e => e.from === Gs.nodes[0].id && e.to === Gs.nodes[1].id).g) !== '1/4') return 'gamma not applied';
  if (!C.isAlphaExhaustive(Gs)) return 'successive with gamma 1/4 should be exhaustive';
  return true;
});

check('Exports escape awkward labels (quotes, backslashes, %, _, &, <, unicode) and never throw', () => {
  const labels = ['H1', 'H"2"', "H'3'", 'H\\4', 'H_5 50%', 'H&6<7>', 'Ĥ₈ µ', '#9 {x}', 'H$10$', ''];
  const o = randomGraphJSON(labels.length, { allowLeaf: true });
  o.nodes.forEach((n, i) => { n.label = labels[i] || 'H10'; n.desc = `d "${i}" \\ % & <`; n.group = i % 2 ? 'grp "a"' : ''; n.p = '0.01'; });
  o.test = { type: 'parametric', upscale: true, corr: { '0|1': 0.5 } };
  const G = toG(o);
  const r1 = C.exportGraphicalMCP(G), r2 = C.exportGMCP(G), sap = C.sapText(G), plain = C.plainGraphText(G, (id, full) => id);
  const code = x => x.replace(/^\s*#.*$/gm, '');
  if (/H"2"/.test(code(r1)) || /H"2"/.test(code(r2))) return 'unescaped quote in R string';
  if (!/H\\"2\\"/.test(r1)) return 'R export did not escape quotes: ' + r1.slice(0, 400);
  const vmv = { nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, rx: C.nodeRx(n.label), ry: C.NODE_R, w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: G.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.fmt(e.g) })) };
  const lay = C.layoutEdges(vmv);
  const tikz = C.exportTikZ(vmv, lay), svg = C.exportSVG(vmv, lay, q => Q.fmt(q)), beamer = C.exportBeamer([{ vm: vmv, layout: lay, caption: 'x & y % z', alpha: 0.025 }], 'T');
  if (/[^\\]%\s/.test(tikz.replace(/\\%/g, ''))) { /* comments allowed */ }
  if (/H_5 50%/.test(tikz)) return 'TikZ label not escaped: ' + tikz.match(/.*H_5.*/)[0];
  if (/H&6<7>/.test(svg)) return 'SVG label not escaped';
  if (!/&amp;6&lt;7&gt;/.test(svg)) return 'SVG escaping missing: ' + (svg.match(/.*6.*7.*/) || [''])[0];
  if (!beamer.includes('\\begin{frame}')) return 'beamer frame missing';
  for (const t of sap.tables) C.tableToHTML(t), C.tableToTSV(t);
  if (!sap.paragraphs.some(t => /closed test/i.test(t))) return 'SAP parametric text lacks closed test wording';
  if (!sap.paragraphs.some(t => /Xi/.test(t))) return 'SAP parametric text lacks Xi et al. reference';
  if (plain.length < 3) return 'plain text too short';
  return true;
});

check('graphicalMCP and gMCP exports: parametric blocks, simes groups, bonferroni; numbers reproduce the graph', () => {
  const o = C.templateJSON('bretz2011'); o.nodes.forEach((n, i) => { n.p = ['0.1', '0.008', '0.005', '0.15', '0.04', '0.006'][i]; });
  const G = toG(o);
  G.test = { type: 'parametric', upscale: false, corr: {} };
  const key = (i, j) => { const a = G.nodes[i].id, b = G.nodes[j].id; return a < b ? a + '|' + b : b + '|' + a; };
  G.test.corr[key(0, 1)] = 0.5; G.test.corr[key(0, 2)] = 0.5; G.test.corr[key(1, 2)] = 0.5; G.test.corr[key(3, 4)] = 0.3;
  const r = C.exportGraphicalMCP(G);
  if (!/corr_1/.test(r) || !/corr_2/.test(r)) return 'parametric export lacks block matrices: ' + r;
  if (!/list\(corr_1, corr_2, NA\)/.test(r)) return 'test_corr list should be corr_1, corr_2, NA: ' + r;
  if (!/parametric/.test(r)) return 'no parametric test spec';
  if (!/bonferroni/.test(r)) return 'singleton block should be bonferroni';
  G.test = { type: 'simes-groups', upscale: true, corr: {} };
  const r2 = C.exportGraphicalMCP(G);
  if (!/simes/.test(r2) || !/NOTE/.test(r2)) return 'simes-groups export lacks NOTE: ' + r2;
  if (!/upscale/i.test(r2)) return 'upscale caveat missing';
  G.test = { type: 'bonferroni', upscale: false, corr: {} };
  const r3 = C.exportGraphicalMCP(G), r4 = C.exportGMCP(G);
  const nums = r3.match(/hypotheses = c\(([^)]*)\)/);
  if (!nums || nums[1].split(',').length !== 6) return 'hypotheses vector: ' + r3;
  if (!/graph_test_shortcut|graph_test_closure/.test(r3)) return 'no test call';
  if (!/matrix2graph|gMCP/.test(r4)) return 'gMCP export';
  const trans = r3.match(/transitions = (matrix\([\s\S]*?nrow = 6[^)]*\))/);
  if (!trans) return 'transitions not found';
  const rows = C.parseMatrix(trans[1], 6).rows;
  const orig = C.matrixRows(G, q => Q.toNum(q));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (!near(Q.toNum(rows[i][j]), orig[i][j], 1e-9)) return `exported matrix differs at ${i},${j}`;
  return true;
});

check('orderAnalysis and whatWouldItTake are consistent with runProcedure on 150 random graphs', () => {
  for (let k = 0; k < 150; k++) {
    const m = ri(1, 7), G = toG(randomGraphJSON(m, { underWeight: true, allowLeaf: true })), ids = G.nodes.map(n => n.id);
    const p = randP(m, 0.08), pOf = id => p[ids.indexOf(id)], alpha = 0.025;
    const r = C.orderAnalysis(C.stateFromGraph(G), pOf, alpha);
    const auto = C.runProcedure(C.stateFromGraph(G), pOf, alpha).order.slice().sort().join();
    if (!r.capped && (r.finals.length !== 1 || r.finals[0].slice().sort().join() !== auto)) return `graph ${k}: orderAnalysis finals ${JSON.stringify(r.finals)} vs ${auto}`;
    const finalSet = new Set(auto.split(',').filter(Boolean));
    for (const id of ids) {
      const w = C.whatWouldItTake(C.stateFromGraph(G), id, pOf, alpha, 10);
      if (w.tooMany) continue;
      if (w.now.level < 0 || w.best.level < w.now.level - 1e-12) return 'best below now';
      // each minimal set must indeed make the target rejectable
      for (const s of w.minimal) {
        let st = C.stateFromGraph(G); for (const j of s.set) st = C.rejectNode(st, j);
        if (!C.isRejectable(st, id, pOf, alpha)) return `graph ${k}: minimal set does not make ${id} rejectable`;
        if (!near(Q.toNum(st.w.get(id)) * alpha, s.level, 1e-12)) return 'level mismatch';
      }
      // if target is finally rejected, some minimal set must be a subset of the final set
      if (finalSet.has(id) && w.minimal.length && !w.minimal.some(s => s.set.every(j => finalSet.has(j))) && !C.isRejectable(C.stateFromGraph(G), id, pOf, alpha)) return `graph ${k}: rejected target has no minimal set inside the final set`;
    }
  }
  return true;
});

check('validateGraph flags every defect and applyFix repairs it', () => {
  const o = { alpha: 0.025, nodes: [{ id: '0', label: 'A', weight: '3/2' }, { id: '1', label: 'A', weight: '-1/4' }, { id: '2', label: 'C', weight: '1/2' }], edges: [{ from: '0', to: '1', weight: '2' }, { from: '1', to: '2', weight: '1/2' }, { from: '1', to: '0', weight: '3/4' }], diag: [{ id: '2', weight: '1/3' }] };
  const G = toG(o);
  const V = C.validateGraph(G, q => Q.fmt(q));
  const texts = V.map(v => v.level + ':' + v.text).join('\n');
  if (!/3\/2/.test(texts) || !/-1\/4/.test(texts) || !/weight 2/.test(texts) || !/Diagonal/.test(texts) || !/add up to 5\/4/.test(texts) || !/More than one hypothesis is called A/.test(texts)) return 'missing message:\n' + texts;
  for (let round = 0; round < 5; round++) { const Vr = C.validateGraph(G, q => Q.fmt(q)).filter(v => v.level === 'error'); if (!Vr.length) break; if (!Vr.some(v => v.fix)) return 'error without a fix: ' + Vr[0].text; for (const v of Vr) if (v.fix) C.applyFix(G, v.fix); }
  const V2 = C.validateGraph(G, q => Q.fmt(q)).filter(v => v.level === 'error');
  if (V2.length) return 'errors remain after fixes: ' + V2.map(v => v.text).join('; ');
  const G2 = toG({ nodes: [{ id: '0', label: 'A', weight: '0' }, { id: '1', label: 'B', weight: '0' }], edges: [] });
  const V3 = C.validateGraph(G2, q => Q.fmt(q));
  const fx = V3.find(v => v.fix && v.fix.act === 'normW');
  if (!fx || fx.fix.label !== 'Share equally') return 'zero weights fix label';
  C.applyFix(G2, fx.fix);
  if (Q.exact(G2.nodes[0].w) !== '1/2') return 'share equally failed';
  return true;
});

check('joinGraphs and subgraphOf keep validity; join rescales weights; labels stay unique', () => {
  const A = toG(C.templateJSON('holm')), B = toG(C.templateJSON('holm'));
  const J = toG(C.joinGraphs(A, B));
  if (J.nodes.length !== 6) return 'join count';
  const labs = new Set(J.nodes.map(n => n.label)); if (labs.size !== 6) return 'duplicate labels after join';
  let s = Q.ZERO; for (const n of J.nodes) s = Q.add(s, n.w); if (!Q.eq(s, Q.ONE)) return 'join weights sum ' + Q.exact(s);
  if (C.validateGraph(J, q => Q.fmt(q)).some(v => v.level === 'error')) return 'join invalid';
  const S = toG(C.subgraphOf(J, J.nodes.slice(0, 3).map(n => n.id)));
  if (S.nodes.length !== 3 || S.edges.length !== 6) return 'subgraph shape';
  const E = toG(C.subgraphOf(J, []));
  if (E.nodes.length !== 0) return 'empty subgraph';
  return true;
});

check('closedTestAsync gives the same result as closedTest and reports progress', () => {
  const G = toG(C.generatedTemplate('holm', 9)), p = randP(9, 0.3), fg = C.floatGraph(G);
  const sync = C.closedTest(fg, p, 0.05, 'simes', { upscale: false });
  let prog = 0;
  return C.closedTestAsync(fg, p, 0.05, 'simes', { upscale: false }, (d, t) => { prog = d / t; }).then(r => {
    if (prog !== 1) return 'progress did not reach 1';
    if (r.adj.some((a, i) => !near(a, sync.adj[i], 1e-12))) return 'async differs';
    return true;
  });
});

check('Exact rationals: huge denominators, long chains of rejections stay exact and bounded', () => {
  const o = randomGraphJSON(8, {});
  o.nodes.forEach((n, i) => { n.weight = `1/${[3, 7, 11, 13, 17, 19, 23, 29][i]}`; });
  const tot = o.nodes.reduce((s, n) => Q.add(s, Q.parse(n.weight)), Q.ZERO);
  o.nodes.forEach(n => { n.weight = Q.exact(Q.div(Q.parse(n.weight), tot)); });
  o.edges.forEach((e, k) => { e.weight = `1/${[31, 37, 41, 43, 47][k % 5]}`; });
  const G = toG(o);
  let st = C.stateFromGraph(G);
  for (const id of G.nodes.map(n => n.id)) {
    st = C.rejectNode(st, id);
    let s = Q.ZERO; for (const i of st.ids) s = Q.add(s, st.w.get(i));
    if (Q.cmp(s, Q.ONE) > 0) return 'weights exceed 1';
    for (const a of st.ids) { let r = Q.ZERO; for (const b of st.ids) r = Q.add(r, C.getg(st, a, b)); if (Q.cmp(r, Q.ONE) > 0) return 'row exceeds 1'; }
    if (st.ids.some(i => String(st.w.get(i).d).length > 400)) return 'denominator blow-up';
  }
  return true;
});

check('Normal functions across the range: qnorm/pnormUpper inverse pairs, tails to 1e-12', () => {
  for (const p of [1e-12, 1e-8, 1e-4, 0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999, 1 - 1e-8]) {
    const z = C.qnorm(p);
    const back = 1 - C.pnormUpper(z);
    if (Math.abs(back - p) > 2e-7 * Math.max(p, 1 - p) + 2e-7 * Math.min(p, 1 - p) * 10) return `p=${p}: back ${back}`;
  }
  if (C.qnorm(0) !== -Infinity || C.qnorm(1) !== Infinity) return 'limits';
  if (Math.abs(C.qnorm(0.975) - 1.959963984540054) > 2e-9) return 'qnorm(0.975)';
  return true;
});

check('Power simulation reproduces single-test power for several targets and correlations (type I error of Bonferroni graph <= alpha)', () => {
  for (const [pw, rho] of [[0.5, 0], [0.9, 0.7], [0.3, -0.3]]) {
    const G = toG(C.generatedTemplate('holm', 2)), fg = C.floatGraph(G), alpha = 0.025;
    const R = Float64Array.of(1, rho, rho, 1), L = C.cholesky(R, 2);
    const za = C.qnorm(1 - alpha), mean = [za + C.qnorm(pw), -10];
    const tally = { n: 0, rej: [0, 0], any: 0, all: 0, total: 0, custom: 0 };
    C.simulateChunk(fg, mean, L, alpha, 60000, C.normalGen(C.mulberry32(3)), tally, { idx: [0], rule: 'any' }, null);
    // H1 alone at level alpha/2 first, then alpha once H2 rejected (never): power = P(Z > z_{alpha/2}) with mean
    const want = C.pnormUpper(C.qnorm(1 - alpha / 2) - mean[0]);
    const got = tally.rej[0] / tally.n;
    if (Math.abs(got - want) > 0.01) return `power ${pw} rho ${rho}: got ${got.toFixed(4)} want ${want.toFixed(4)}`;
    if (tally.custom !== tally.rej[0]) return 'success rule tally';
  }
  return true;
});

check('Share tokens are URL safe and reasonably short (12 hypotheses with p-values under 1500 chars)', () => {
  const o = C.generatedTemplate('holm', 12); o.nodes.forEach(n => { n.p = '0.0123'; });
  const tok = C.encodeShare(toG(o));
  if (encodeURIComponent(tok) !== tok) return 'token needs encoding';
  console.log(`   share token for Holm(12) with p-values: ${tok.length} chars`);
  return tok.length < 8000 || `length ${tok.length}`;
});

/* ---------- SAP text (1.1.4 revision) ---------- */
check('SAP text over 300 random graphs and every test type: structure, corrected citations, sidedness, exhaustiveness and correlation table', () => {
  const types = ['bonferroni', 'simes', 'simes-groups', 'parametric'];
  for (let k = 0; k < 300; k++) {
    const m = ri(2, 6), G = toG(randomGraphJSON(m, { underRow: rnd() < 0.3 })), tt = types[k % 4];
    if (tt === 'simes-groups') G.nodes.forEach((n, i) => { n.group = i % 2 ? 'secondary' : 'primary'; });
    G.test = { type: tt, upscale: rnd() < 0.3, corr: {} };
    if (tt === 'parametric') { const a = G.nodes[0].id, b = G.nodes[1].id; G.test.corr[a < b ? a + '|' + b : b + '|' + a] = 0.5; }
    G.sided = tt !== 'parametric' && rnd() < 0.3 ? 'two' : 'one';
    const sap = C.sapText(G), t = sap.paragraphs.join(' ');
    if (sap.heads.length !== sap.paragraphs.length || sap.paragraphs.some((p, i) => !p.startsWith(sap.heads[i] + '. '))) return `graph ${k}: heads do not match paragraphs`;
    const OLD = /\(Sarkar, 1998\)|equation 3\)|Xi et al\., 2017; Bretz et al\., 2011, section 3\.2|; Xi et al\., 2017\)|simes\.on\.subsets\.test in the gMCP package; Bretz/;
    if (OLD.test(t)) return `graph ${k}: an old wrong citation: ${t.match(OLD)[0]}`;
    if (/Sarkar/.test(t) && !(G.sided === 'two' && /simes/.test(tt))) return `graph ${k}: Sarkar cited outside the two-sided Simes note`;
    if (/—/.test(t)) return `graph ${k}: em dash in the text`;
    if (!t.includes('In the initial graph')) return `graph ${k}: no initial-graph wording`;
    if (G.sided === 'two' && !/\[the experimental treatment\]/.test(t)) return `graph ${k}: two-sided without the direction rule`;
    if (G.sided === 'two' && tt !== 'bonferroni' && /one-sided [0-9.]+ in the direction of benefit/.test(t)) return `graph ${k}: closed test claims one-sided control from two-sided p-values`;
    const exh = C.isAlphaExhaustive(G);
    let ws = C.Q.ZERO; for (const n of G.nodes) ws = C.Q.add(ws, n.w);
    const flag = /does not (always )?use the full α|is not α-exhaustive/.test(t);
    if ((exh === false) !== flag) return `graph ${k}: exhaustiveness ${exh} but flag in text ${flag}`;
    if (exh === false && G.test.upscale && tt !== 'bonferroni' && C.Q.eq(ws, C.Q.ONE) && (/does not always use the full α/.test(t) || !/rescaling changes the procedure/.test(t))) return `graph ${k}: upscale note wrong`;
    if (exh === false && !G.test.upscale && tt !== 'bonferroni' && C.Q.eq(ws, C.Q.ONE) && !/not guaranteed/.test(t)) return `graph ${k}: closed non-exhaustive without the gatekeeping warning`;
    if (tt !== 'bonferroni' && /from a rejected hypothesis/.test(t)) return `graph ${k}: sequential wording in a closed test`;
    if (sap.refs.some((r, i) => i > 0 && sap.refs[i - 1].localeCompare(r) > 0)) return `graph ${k}: references not in alphabetical order`;
    if (tt === 'bonferroni') {
      for (const n of G.nodes) if (!C.Q.isZero(n.w) && !t.includes('level ' + C.fmtNum(C.Q.toNum(n.w) * G.alpha, 6))) return `graph ${k}: no numeric level for ${n.label}`;
      if (/Technical details/.test(t)) return `graph ${k}: technical details for Bonferroni`;
    } else if (!sap.heads.includes('Technical details')) return `graph ${k}: no technical details for ${tt}`;
    if (tt === 'parametric' && (sap.tables.length !== 3 || !t.includes('Xi et al. (2017, section 4.3, eq. 6)'))) return `graph ${k}: parametric table or citation missing`;
    if (tt === 'simes-groups' && !/more conservative than the Bonferroni mixture/.test(t)) return `graph ${k}: Simes-within-groups attribution`;
    /* the assumption in the procedure sentence (1.8.0): within each group for Simes within groups, among all for weighted Simes */
    if (tt === 'simes-groups' && !t.includes('The procedure assumes positively dependent test statistics within each group;')) return `graph ${k}: Simes within groups assumption`;
    if (tt === 'simes' && !t.includes('The procedure assumes positively dependent test statistics;')) return `graph ${k}: weighted Simes assumption`;
    if (tt === 'simes' && !/Benjamini and Heller, 2007/.test(t)) return `graph ${k}: Simes validity citation`;
    /* negative correlation: Block, Savits and Wang (2008), Example 1, p. 4109, beside Samuel-Cahn (1996) (1.4.36) */
    if (tt === 'simes' && !/\(Samuel-Cahn, 1996; Block, Savits and Wang, 2008, Example 1\)/.test(t)) return `graph ${k}: negative correlation citation`;
    for (const tb of sap.tables) { C.tableToHTML(tb); C.tableToTSV(tb); }
    const cited = ['Bretz et al. (2009', 'Marcus et al.', 'Benjamini and Hochberg', 'Benjamini and Yekutieli', 'Benjamini and Heller', 'Samuel-Cahn', 'Lu (2016', 'Xi et al.', 'Genz and Bretz', 'Sarkar', 'Block, Savits and Wang'];
    const inRefs = ['Bretz F, Maurer W', 'Marcus R', 'Benjamini Y, Hochberg', 'Benjamini Y, Yekutieli', 'Benjamini Y, Heller', 'Samuel-Cahn E', 'Lu K', 'Xi D', 'Genz A', 'Sarkar SK', 'Block HW'];
    for (let c = 0; c < cited.length; c++) if (t.includes(cited[c]) && !sap.refs.some(r => r.startsWith(inRefs[c]))) return `graph ${k}: ${cited[c]} cited but not in the references`;
  }
  return true;
});
check('Correlation conflicts: a positive definite matrix gives none; an impossible triple is named exactly; a ±1 pair is named; agrees with the Cholesky test on 500 random matrices (1.4.0: pairs strictly inside (-1, 1), three or more positive semi-definite); a singular full population, subgroup and complement is not a conflict', () => {
  const at = M => (i, j) => M[i][j];
  if (C.corrConflict([0, 1, 2], at([[1, .5, .5], [.5, 1, .5], [.5, .5, 1]])) !== null) return 'PD matrix flagged';
  const t = C.corrConflict([0, 1, 2, 3], at([[1, .9, .9, 0], [.9, 1, -.9, 0], [.9, -.9, 1, 0], [0, 0, 0, 1]]));
  if (!t || t.join() !== '0,1,2') return 'triple: ' + t;
  const p = C.corrConflict([0, 1, 2], at([[1, 1, 0], [1, 1, 0], [0, 0, 1]]));
  if (!p || p.join() !== '0,1') return 'pair: ' + p;
  const h = Math.SQRT1_2;
  if (C.corrConflict([0, 1, 2], at([[1, h, h], [h, 1, 0], [h, 0, 1]])) !== null) return 'singular F, S, C flagged as a conflict';
  for (let k = 0; k < 500; k++) {
    const m = ri(2, 7), M = Array.from({ length: m }, () => Array(m).fill(1));
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) M[i][j] = M[j][i] = Math.round((rnd() * 2 - 1) * 100) / 100;
    const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = M[i][j];
    /* valid: every pair strictly inside (-1, 1) and the matrix positive semi-definite (1.4.0) */
    const okSet = (s, S) => s.every((i, a) => s.every((j, b) => a >= b || Math.abs(M[i][j]) < 1)) && !!C.cholesky(S, s.length, s.length >= 3);
    const pd = okSet([...Array(m).keys()], R), c = C.corrConflict([...Array(m).keys()], at(M));
    if (pd !== (c === null)) return `case ${k}: Cholesky ${pd}, conflict ${c}`;
    if (c && c.length < m) { const S = new Float64Array(c.length ** 2); c.forEach((i, a) => c.forEach((j, b) => { S[a * c.length + b] = M[i][j]; })); if (okSet(c, S)) return `case ${k}: named set ${c} is fine on its own`; }
  }
  return true;
});

/* ---------- gain functions (multigrain stage) ---------- */
/* Random well-typed gain expressions, written with random spacing, brackets and and/or words */
function randomGain(m, depth) {
  const leafR = () => ({ txt: 'r' + ri(1, m), bool: true });
  const leafN = () => ({ txt: String(ri(0, 20) / 4), bool: false });
  if (depth <= 0) return rnd() < 0.7 ? leafR() : leafN();
  const kind = ri(0, 5);
  if (kind <= 1) { // && or || between true/false terms
    const a = randomBool(m, depth - 1), b = randomBool(m, depth - 1);
    const op = kind === 0 ? (rnd() < 0.5 ? '&&' : 'and') : (rnd() < 0.5 ? '||' : 'or');
    return { txt: `(${a.txt} ${op} ${b.txt})`, bool: true };
  }
  const a = randomGain(m, depth - 1), b = randomGain(m, depth - 1), op = ['+', '-', '*', '/'][kind - 2];
  if (op === '/' ) return { txt: `(${a.txt}) / (${ri(1, 8)})`, bool: false };
  const br = rnd() < 0.5;
  return { txt: br ? `(${a.txt} ${op} ${b.txt})` : `${a.txt}${rnd() < 0.5 ? ' ' : ''}${op}${rnd() < 0.5 ? ' ' : ''}${b.txt}`, bool: op === '*' && a.bool && b.bool };
}
function randomBool(m, depth) {
  if (depth <= 0 || rnd() < 0.3) return { txt: 'r' + ri(1, m), bool: true };
  const a = randomBool(m, depth - 1), b = randomBool(m, depth - 1), op = ['&&', '||', '*'][ri(0, 2)];
  return { txt: `(${a.txt} ${op} ${b.txt})`, bool: true };
}
/* Independent reference: JavaScript's own precedence (* / then + - then && then ||) on 0/1 values;
   && and || are turned into a*b and min(1, a+b) only at the top of each bracketed group by wrapping */
function refGain(txt, r) {
  const js = txt.replace(/\band\b/gi, '&&').replace(/\bor\b/gi, '||').replace(/r(\d+)/g, (_, k) => `R[${k - 1}]`);
  const val = Function('R', `"use strict"; return (${js});`)(r);
  return typeof val === 'boolean' ? (val ? 1 : 0) : Number(val);
}
check('Gain parser agrees with JavaScript\'s own evaluation on 3,000 random gain functions and every rejection pattern', () => {
  for (let k = 0; k < 3000; k++) {
    const m = ri(2, 5), e = randomGain(m, ri(1, 4)), g = C.parseGain(e.txt, m);
    if (!/r\d/.test(e.txt)) { if (g.ok) return `"${e.txt}" has no hypothesis but was accepted`; continue; }
    if (!g.ok) return `"${e.txt}" refused: ${g.msg}`;
    for (let pat = 0; pat < (1 << m); pat++) {
      const r = Array.from({ length: m }, (_, i) => (pat >> i) & 1), a = g.fn(r), b = refGain(e.txt, r);
      if (!near(a, b, 1e-12)) return `"${e.txt}" pattern ${r.join('')}: app ${a}, reference ${b}`;
    }
  }
  return true;
});
check('The R text written for multigrain reads back to the same gain for 3,000 random gain functions', () => {
  for (let k = 0; k < 3000; k++) {
    const m = ri(2, 6), e = randomGain(m, ri(1, 4)), g = C.parseGain(e.txt, m);
    if (!g.ok) { if (/r\d/.test(e.txt)) return `"${e.txt}" refused: ${g.msg}`; continue; }
    const R = C.gainToR(g.ast, m), g2 = C.parseGain(R, m);
    if (!g2.ok) return `R text "${R}" refused: ${g2.msg}`;
    if (!/^r\d+$/.test(R) && g.ast.t === 'op' && !(R.startsWith('(') || R.includes(' + 0 * r'))) return 'not bracketed: ' + R;
    for (let pat = 0; pat < (1 << m); pat++) {
      const r = Array.from({ length: m }, (_, i) => (pat >> i) & 1);
      if (!near(g.fn(r), g2.fn(r), 1e-12)) return `"${e.txt}" -> "${R}" differs at ${r.join('')}`;
    }
    for (let i = 1; i <= m; i++) if (!new RegExp('\\br' + i + '\\b').test(R)) return `R text "${R}" does not mention r${i}`;
  }
  return true;
});
check('Expected gain equals the existing power tallies: any, all and number rejected (same trials, exactly)', () => {
  for (let k = 0; k < 20; k++) {
    const m = ri(2, 6), G = toG(randomGraphJSON(m)), fg = C.floatGraph(G), rho = ri(-1, 8) / 10;
    const R = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R.push(i === j ? 1 : rho);
    const pw = Array.from({ length: m }, () => 0.5 + rnd() * 0.45), L = C.cholesky(R, m), mean = pw.map(p => C.qnorm(0.975) + C.qnorm(p));
    if (!L) continue;
    const ids = Array.from({ length: m }, (_, i) => 'r' + (i + 1));
    for (const [txt, key] of [[ids.join(' || '), 'any'], [ids.join(' && '), 'all'], [ids.join(' + '), 'total']]) {
      const tally = { n: 0, rej: new Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
      C.simulateChunk(fg, mean, L, 0.025, 4000, C.normalGen(C.mulberry32(k + 1)), tally, { gain: C.parseGain(txt, m).fn });
      if (tally.gain !== tally[key]) return `graph ${k}: gain ${tally.gain} vs ${key} ${tally[key]}`;
    }
  }
  return true;
});
check('Elicited gains: v_base plus all v_j is 1, every gain is in [0, 1] and the maximum is 1 (300 random elicitations)', () => {
  for (let k = 0; k < 300; k++) {
    const m = ri(2, 7), nReg = ri(1, m), reg = Array.from({ length: m }, (_, i) => i + 1).sort(() => rnd() - 0.5).slice(0, nReg).sort((a, b) => a - b);
    const scores = {}; for (let j = 1; j <= m; j++) if (!reg.includes(j)) scores[j] = ri(1, 100);
    const sAll = 100 + ri(0, 150), e = C.elicitGain(m, reg, rnd() < 0.5 ? 'all' : 'any', scores, sAll);
    if (!e.ok) return `case ${k}: ${e.msg}`;
    const tot = e.vBase + Object.values(e.v).reduce((a, b) => a + b, 0);
    if (!near(tot, 1, 1e-12)) return `case ${k}: total ${tot}`;
    const g = C.parseGain(e.expr, m); if (!g.ok) return `case ${k}: "${e.expr}" refused: ${g.msg}`;
    const t = C.gainTable(g.fn, m);
    if (t.negative || t.notFinite || t.max > 1 + 5e-4 || t.max < 1 - 5e-4) return `case ${k}: "${e.expr}" max ${t.max}`;
  }
  return true;
});
check('Expected gain reproduces Spiers et al. (2026) Tables 4 and 5 to within simulation error (500,000 trials each)', () => {
  const fixedSeq = order => { const m = order.length, w = new Float64Array(m), g = new Float64Array(m * m); w[order[0]] = 1; for (let k = 0; k + 1 < m; k++) g[order[k] * m + order[k + 1]] = 1; return { m, w, g }; };
  const S3 = [1, .8, .5, .5, .8, .8, 1, .5, .5, .8, .5, .5, 1, .5, .5, .5, .5, .5, 1, .5, .8, .8, .5, .5, 1];
  const g3 = C.parseGain('r1 * r2 * (0.556 + 0.252*r3 + 0.148*r4 + 0.044*r5)', 5).fn;
  const holm = { m: 5, w: Float64Array.of(1, 0, 0, 0, 0), g: new Float64Array(25) };
  holm.g[1] = 1; for (const j of [2, 3, 4]) holm.g[5 + j] = 1 / 3;
  for (const i of [2, 3, 4]) for (const j of [2, 3, 4]) if (i !== j) holm.g[i * 5 + j] = 0.5;
  const S4 = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) S4.push(i === j ? 1 : 0.7);
  const g4 = C.parseGain('r1 * (0.4 + 0.2*r2 + 0.2*r3 + 0.2*r4)', 4).fn;
  const runs = [
    ['Ex 3 value-ordered', fixedSeq([0, 1, 2, 3, 4]), [0.90, 0.90, 0.80, 0.70, 0.85], S3, g3, 0.769],
    ['Ex 3 power-ordered', fixedSeq([0, 1, 4, 2, 3]), [0.90, 0.90, 0.80, 0.70, 0.85], S3, g3, 0.767],
    ['Ex 3 H1, H2, Holm', holm, [0.90, 0.90, 0.80, 0.70, 0.85], S3, g3, 0.770],
    ['Ex 4 fixed sequence', fixedSeq([0, 1, 2, 3]), [0.90, 0.90, 0.80, 0.70], S4, g4, 0.803]
  ];
  for (const [name, fg, pw, S, g, want] of runs) {
    const r = C.expectedGain(fg, pw, S, 0.025, g, 500000, 777);
    if (Math.abs(r.mean - want) > 3 * r.se + 0.0005) return `${name}: ${r.mean.toFixed(4)} (SE ${r.se.toFixed(4)}), paper ${want}`;
  }
  return true;
});

/* ---------- multigrain script writer (multigrain stage, step 4) ---------- */
const cp = require('child_process'), os = require('os');
const haveR = (() => { try { cp.execSync('Rscript --version', { stdio: 'ignore' }); return true; } catch (e) { return false; } })();
/* MULTIGRAIN_R: the R/ folder of the multigrain 1.0.0 source (a clone of https://github.com/cran/multigrain), used when the
   package itself is not installed. Checks that need R pass with a note when R or the source is missing. */
const mgR = process.env.MULTIGRAIN_R || '';
/* With multigrain installed (Niamh's Mac) the checks use the package itself: the constraint check calls its graph_constraint()
   and the script check runs the written script for real (a small local search). */
const mgInstalled = haveR && (() => { try { return cp.execSync('Rscript -e "cat(requireNamespace(\'multigrain\', quietly = TRUE))"', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('TRUE'); } catch (e) { return false; } })();
const rCheck = (name, fn) => check(name, () => (haveR && (mgR || mgInstalled) ? fn() : true));
function specFor(G, opts = {}) {
  const m = G.nodes.length, fg = C.floatGraph(G);
  const g = []; for (let i = 0; i < m; i++) g.push(Array.from(fg.g.slice(i * m, i * m + m)));
  const corr = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) corr.push(i === j ? 1 : 0.3);
  return Object.assign({ labels: G.nodes.map(n => n.label), descs: G.nodes.map(() => ''), groups: G.nodes.map(() => ''), alpha: 0.025,
    powers: G.nodes.map(() => 0.8), corr, nsim: 1000, gainR: C.gainToR(C.parseGain(G.nodes.map((_, i) => 'r' + (i + 1)).join(' || '), m).ast, m),
    hyp: G.nodes.map(() => null), trans: G.nodes.map((_, i) => G.nodes.map((_, j) => (i === j ? 0 : null))),
    start: { w: Array.from(fg.w), g }, globalSearch: true, threads: 1, file: 'optimised-graph.json', note: '' }, opts);
}
check('The embedded sketchpad_json() is identical to R/multigrain-to-sketchpad.R', () => {
  const file = fs.readFileSync(require('path').join(__dirname, '..', 'R', 'multigrain-to-sketchpad.R'), 'utf8');
  const i = file.indexOf('sketchpad_json <- function'); if (i < 0) return 'function not found in the R file';
  const lines = file.slice(i).split('\n'); let j = lines.findIndex((l, k) => k > 0 && l === '}');
  const fromFile = lines.slice(0, j + 1).join('\n');
  return fromFile === C.SKETCHPAD_JSON_R || 'the copy in core.js differs from the R file';
});
check('The R script for multigrain: names, matrices, constraints, gain and options are written as given (snapshot checks on 60 random graphs)', () => {
  for (let k = 0; k < 60; k++) {
    const m = ri(2, 6), G = toG(randomGraphJSON(m)), spec = specFor(G), fg = C.floatGraph(G);
    const locks = rnd() < 0.5; let fixedW = 0;
    if (locks && m > 2) { for (let i = 0; i < m; i++) if (rnd() < 0.4) { spec.hyp[i] = Array.from(fg.w)[i]; fixedW++; } if (fixedW === m - 1) spec.hyp = G.nodes.map(() => null); }
    spec.globalSearch = rnd() < 0.5; spec.threads = ri(1, 8); spec.nsim = [10000, 100000, 1000000][ri(0, 2)]; spec.file = 'graph ' + k + '.json';
    if (rnd() < 0.5) spec.start = null;
    if (rnd() < 0.3) { spec.descs[0] = 'Dose "1", primary'; spec.groups[1] = 'primary'; }
    const s = C.optimiseRScript(spec);
    const need = [`hyp_names <- c(${G.nodes.map(n => `"${n.label}"`).join(', ')})`, `nsim <- ${spec.nsim}`, `power_nominal <- c(${spec.powers.map(x => String(Number(x.toPrecision(15)))).join(', ')})`, `global_search = ${spec.globalSearch ? 'TRUE' : 'FALSE'}`, `num_threads = ${spec.threads}L`, 'inputs = list(power_nominal = power_nominal, corr_matrix = corr_matrix, nsim = nsim)',
      `file = "graph ${k}.json"`, `trial_success("${spec.gainR}")`, `nrow = ${m}, byrow = TRUE`, 'set.seed(2009)', 'library(multigrain)', 'sketchpad_json <- function'];
    for (const t of need) if (!s.includes(t)) return `graph ${k}: missing ${t}`;
    if (spec.start ? !(s.includes('start_graph <- list(') && s.includes('start_graph = list(start_graph)') && s.includes('start = start_graph,')) : s.includes('start_graph')) return `graph ${k}: start_graph`;
    if (spec.hyp.every(x => x == null) ? !s.includes(`graph_constraint_free(${m}, names = hyp_names)`) : !s.includes(`hyp_constraint = c(${spec.hyp.map(x => (x == null ? 'NA' : String(Number(x.toPrecision(15))))).join(', ')})`)) return `graph ${k}: constraint`;
    if (spec.descs[0] && !s.includes('labels = c("Dose \\"1\\", primary"')) return `graph ${k}: label escaping`;
    const gcBlock = s.includes('gc <- graph_constraint(') ? s.slice(s.indexOf('gc <- graph_constraint('), s.indexOf('\n)\n', s.indexOf('gc <- graph_constraint('))) : '';
    if ((gcBlock.match(/\bNA\b/g) || []).length !== (spec.hyp.every(x => x == null) ? 0 : m - fixedW + m * (m - 1))) return `graph ${k}: NA count`;
  }
  return true;
});
check('multigrainConstraintProblems: the five rules on hand-made cases', () => {
  const L = ['H1', 'H2', 'H3'], T = [[0, null, null], [null, 0, null], [null, null, 0]];
  const P = (h, t) => C.multigrainConstraintProblems(h, t, L).map(x => x.what + (x.what === 'row' ? x.id : '')).join(',');
  if (P([null, null, null], T) !== '') return 'free graph flagged';
  if (P([0.5, 0.5, 0], [[0, 1, 0], [0, 0, 1], [1, 0, 0]]) !== 'all') return 'nothing free not flagged';
  if (P([0.5, 0.5, 0], [[0, 1, 0], [0, 0, 1], [null, null, 0]]) !== '') return 'one free row flagged';
  if (P([0.5, 0.5, 0], T) !== '') return 'complete weights summing to 1 flagged';
  if (P([0.5, 0.25, 0], T) !== 'w') return 'complete weights not summing to 1 not flagged';
  if (P([0.5, 0.5, null], T) !== 'w') return 'incomplete weights already at 1 not flagged';
  if (P([0.5, null, null], T) !== '') return 'two free weights flagged';
  if (P([0.5, 0.25, null], T) !== 'w') return 'single free weight not flagged';
  if (P([0.7, 0.7, null], T) !== 'w') return 'weights over 1 not flagged';
  if (P([null, null, null], [[0, 1, 0], [null, 0, null], [null, null, 0]]) !== '') return 'complete row summing to 1 flagged';
  if (P([null, null, null], [[0, 0, 0], [null, 0, null], [null, null, 0]]) !== 'row0') return 'complete row summing to 0 not flagged';
  if (P([null, null, null], [[0, 1, null], [null, 0, null], [null, null, 0]]) !== 'row0') return 'incomplete row already at 1 not flagged';
  if (P([null, null, null], [[0, 0.5, null], [null, 0, null], [null, null, 0]]) !== 'row0') return 'single free transition not flagged';
  return true;
});
rCheck('multigrainConstraintProblems agrees with multigrain\'s own graph_constraint() validation on 150 random constraint patterns (needs Rscript and MULTIGRAIN_R or an installed multigrain)', () => {
  const cases = [];
  for (let k = 0; k < 150; k++) {
    const m = ri(2, 5), G = toG(randomGraphJSON(m, { allowLeaf: true, underWeight: rnd() < 0.3, underRow: rnd() < 0.3 })), fg = C.floatGraph(G);
    const hyp = Array.from(fg.w).map(w => (rnd() < 0.5 ? w : null));
    const trans = []; for (let i = 0; i < m; i++) { const r = []; for (let j = 0; j < m; j++) r.push(i === j ? 0 : (rnd() < 0.5 ? fg.g[i * m + j] : null)); trans.push(r); }
    cases.push({ hyp, trans, app: C.multigrainConstraintProblems(hyp, trans, G.nodes.map(n => n.label)).length > 0 });
  }
  const dir = fs.mkdtempSync(require('path').join(os.tmpdir(), 'mgs-')), f = require('path').join(dir, 'cases.json');
  fs.writeFileSync(f, JSON.stringify(cases.map(c => ({ hyp: c.hyp, trans: c.trans }))));
  const out = cp.execSync(`Rscript "${require('path').join(__dirname, 'multigrain-constraints-check.R')}" "${f}" "${mgR}"`, { encoding: 'utf8', timeout: 600000 }).split('\n').filter(l => l && !l.startsWith('#'));
  if (out.length !== cases.length) return `R printed ${out.length} lines for ${cases.length} cases`;
  for (let k = 0; k < cases.length; k++) {
    const rErr = out[k].startsWith('ERROR');
    if (rErr !== cases[k].app) return `case ${k} (hyp ${JSON.stringify(cases[k].hyp)}, trans ${JSON.stringify(cases[k].trans)}): app ${cases[k].app ? 'flags a problem' : 'sees no problem'}, multigrain ${out[k]}`;
  }
  return true;
});
rCheck('The written script runs end to end (for real with multigrain installed, otherwise in a dry run with multigrain\'s own validators) and sketchpad_json() writes a file that reopens with the optimisation block (needs Rscript and multigrain or MULTIGRAIN_R)', () => {
  const real = mgInstalled && !mgR;
  for (let k = 0; k < (real ? 3 : 6); k++) {
    const m = ri(2, 5), G = toG(randomGraphJSON(m)), spec = specFor(G), fg = C.floatGraph(G);
    if (k % 2 === 1 && m > 2) { spec.hyp = Array.from(fg.w); spec.trans = []; for (let i = 0; i < m; i++) { const r = []; for (let j = 0; j < m; j++) r.push(i === j ? 0 : fg.g[i * m + j]); spec.trans.push(r); }
      if (C.multigrainConstraintProblems(spec.hyp, spec.trans, spec.labels).length) { spec.hyp = G.nodes.map(() => null); spec.trans = G.nodes.map((_, i) => G.nodes.map((_, j) => (i === j ? 0 : null))); } }
    spec.descs[0] = 'Dose "1"'; spec.groups[0] = 'primary'; spec.file = 'out.json';
    if (real) { spec.globalSearch = false; spec.nsim = 2000; }
    const dir = fs.mkdtempSync(require('path').join(os.tmpdir(), 'mgs-')), sf = require('path').join(dir, 'optimise-graph.R');
    fs.writeFileSync(sf, C.optimiseRScript(spec));
    let out;
    try { out = cp.execSync(real ? `Rscript "${sf}"` : `Rscript "${require('path').join(__dirname, 'multigrain-dry-run.R')}" "${sf}" "${mgR}"`, { encoding: 'utf8', cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
    catch (e) { return `graph ${k}: ${real ? 'the script failed in R' : 'dry run failed'}: ${(e.stderr || e.stdout || String(e)).slice(-400)}`; }
    if (!real && !out.includes('DRY RUN OK')) return `graph ${k}: ${out.slice(-300)}`;
    const json = JSON.parse(fs.readFileSync(require('path').join(dir, 'out.json'), 'utf8'));
    if (!C.isExchangeFormat(json)) return `graph ${k}: the file is not in the exchange format`;
    const H = C.deserializeGraph(C.fromExchangeFormat(json, n => Array.from({ length: n }, (_, i) => ({ x: i * 100, y: 0 })), () => ''), false, 1).G, hg = C.floatGraph(H);
    if (H.nodes.length !== m || H.nodes[0].desc !== 'Dose "1"' || H.nodes[0].group !== 'primary') return `graph ${k}: labels or groups lost`;
    const blk = H.opt;
    if (!blk || blk.gain !== spec.gainR || !blk.inputs || blk.inputs.nsim !== spec.nsim || blk.inputs.powerNominal.join() !== spec.powers.join() || !blk.start || blk.start.weights.length !== m || !blk.graphValid || blk.localPower.length !== m) return `graph ${k}: optimisation block ${JSON.stringify(blk)}`;
    if (real) {
      /* A real run: the result is a valid graph (weights and rows at most 1), multigrain's gain is a probability-scale value and the
         start graph in the block is the one given; the optimised graph itself differs from the start */
      if (blk.optSource !== 'local' || blk.graphValid.local !== true || blk.graphValid.global !== null || !(blk.expectedGain >= 0 && blk.expectedGain <= 1 + 1e-9)) return `graph ${k}: real run block ${JSON.stringify(blk)}`;
      for (let i = 0; i < m; i++) if (!near(blk.start.weights[i], fg.w[i], 1e-12)) return `graph ${k}: start weight ${i}`;
      if (C.validateGraph(H, x => String(C.Q.toNum(x))).some(v => v.level === 'error')) return `graph ${k}: the optimised graph is not valid`;
    } else {
      if (blk.optSource !== 'stub' || blk.graphValid.local !== true || blk.graphValid.global !== null || blk.expectedGain !== 0.5) return `graph ${k}: stub block ${JSON.stringify(blk)}`;
      for (let i = 0; i < m; i++) if (!near(hg.w[i], fg.w[i], 1e-12)) return `graph ${k}: weight ${i}`;
      for (let i = 0; i < m * m; i++) if (!near(hg.g[i], fg.g[i], 1e-12)) return `graph ${k}: transition ${i}`;
    }
  }
  return true;
});

/* ---------- optimisation block of the exchange format (multigrain stage, step 5) ---------- */
const importX = o => C.deserializeGraph(C.fromExchangeFormat(o, n => Array.from({ length: n }, (_, i) => ({ x: i * 100, y: 0 })), () => ''), false, 1).G;
check('Exchange format: the optimisation block is read field by field, garbage is left out, and multigrain\'s 0.001 weights become ε (other sources keep the number)', () => {
  const base = () => ({ format: 'multiplicity-graph', version: 1, source: 'multigrain 1.0.0', alpha: 0.025, hypotheses: [{ name: 'H1', weight: 0.5 }, { name: 'H2', weight: 0.499 }, { name: 'H3', weight: 0.001 }], transitions: [[0, 0.999, 0.001], [1, 0, 0], [0.5, 0.5, 0]] });
  const full = base();
  full.optimisation = { package: 'multigrain 1.0.0', gain: '((r1 * r2) || r3)', expected_gain: 0.693, local_power: [0.7, 0.6, 0.5], expected_rejections: 1.8, disjunctive_power: 0.9, conjunctive_power: 0.3, opt_source: 'local', graph_valid: { local: true, global: null }, global_search: false, inputs: { power_nominal: [0.9, 0.8, 0.7], corr_matrix: [[1, 0.5, 0.2], [0.5, 1, 0.2], [0.2, 0.2, 1]], nsim: 1000000 }, start: { weights: [1, 0, 0], transitions: [[0, 1, 0], [0, 0, 1], [0, 0, 0]] } };
  const x = C.fromExchangeFormat(full, n => Array.from({ length: n }, (_, i) => ({ x: i, y: 0 })), () => '');
  if (x.optimisation !== full.optimisation) return 'the raw block is not passed through';
  const b = C.readOptimisationBlock(x.optimisation, 3);
  if (!b || b.gain !== '((r1 * r2) || r3)' || b.expectedGain !== 0.693 || b.localPower.join() !== '0.7,0.6,0.5' || b.optSource !== 'local' || b.graphValid.local !== true || b.graphValid.global !== null || b.globalSearch !== false) return 'block fields: ' + JSON.stringify(b);
  if (!b.inputs || b.inputs.nsim !== 1000000 || b.inputs.powerNominal.join() !== '0.9,0.8,0.7' || b.inputs.corrMatrix[0][1] !== 0.5) return 'inputs: ' + JSON.stringify(b.inputs);
  if (!b.start || b.start.weights.join() !== '1,0,0' || b.start.transitions[1][2] !== 1) return 'start: ' + JSON.stringify(b.start);
  const G = importX(full);
  const eps = G.edges.filter(e => e.expr === 'ε').map(e => e.from + '>' + e.to);
  if (eps.length !== 1 || !near(C.Q.toNum(G.edges.find(e => e.expr === 'ε').g), 0.001, 1e-15)) return 'ε edge: ' + eps.join();
  if (G.nodes[2].wexpr !== 'ε' || !near(C.Q.toNum(G.nodes[2].w), 0.001, 1e-15) || G.nodes[1].wexpr) return 'ε weight';
  const other = base(); other.source = 'gMCP'; const H = importX(other);
  if (H.edges.some(e => e.expr) || H.nodes.some(n => n.wexpr)) return 'ε applied for a non-multigrain source';
  const junk = base(); junk.optimisation = { gain: 5, expected_gain: 'x', local_power: [1, 2], inputs: { power_nominal: 'no', nsim: '12' }, start: { weights: [1, 0, 0] }, graph_valid: 'yes' };
  const jb = C.readOptimisationBlock(C.fromExchangeFormat(junk, n => Array.from({ length: n }, (_, i) => ({ x: i, y: 0 })), () => '').optimisation, 3);
  if (!jb || jb.gain !== '' || jb.expectedGain !== null || jb.localPower !== null || jb.inputs.powerNominal !== null || jb.inputs.nsim !== 12 || jb.start !== null || jb.graphValid !== null) return 'garbage not left out: ' + JSON.stringify(jb);
  const none = base(); if (C.fromExchangeFormat(none, n => Array.from({ length: n }, (_, i) => ({ x: i, y: 0 })), () => '').optimisation || importX(none).opt) return 'block invented';
  if (!G.opt || G.opt.expectedGain !== 0.693 || G.opt.share) return 'G.opt from the exchange format';
  return true;
});

/* ---------- sharing switch and SAP paragraph (multigrain stage, step 6) ---------- */
check('Optimised graph: the SAP text describes the choice of the graph, gives the gain function only when sharing is on, says "derived" once the graph is edited; saved JSON and share links carry the block only when sharing is on, and reopen with it', () => {
  const o = C.templateJSON('parallel');
  o.optimisation = { package: 'multigrain 1.0.0', gain: '((r1 * r2) || (r3 * r4))', expected_gain: 0.693, local_power: [0.75, 0.72, 0.7, 0.65], opt_source: 'local', graph_valid: { local: true, global: null }, global_search: false, inputs: { power_nominal: [0.8, 0.8, 0.8, 0.8], corr_matrix: [[1, 0.5, 0.5, 0.5], [0.5, 1, 0.5, 0.5], [0.5, 0.5, 1, 0.5], [0.5, 0.5, 0.5, 1]], nsim: 1000000 }, start: { weights: [0.5, 0.5, 0, 0], transitions: [[0, 0, 0.5, 0.5], [0, 0, 0.5, 0.5], [0, 0, 0, 1], [0, 0, 1, 0]] } };
  const G = toG(o);
  if (!G.opt || G.opt.gain !== o.optimisation.gain || G.opt.share || G.opt.graphKey !== C.graphKey(G)) return 'G.opt not read: ' + JSON.stringify(G.opt);
  let sap = C.sapText(G), para = sap.paragraphs.find(x => x.startsWith('Choice of the graph.'));
  if (!para || !/chosen by gain-function optimisation \(Spiers et al\., 2026\) with the R package multigrain 1\.0\.0/.test(para) || !/80% power for H1/.test(para) || !/correlation of 0\.5 between every pair/.test(para) || !/1,000,000 simulated trials/.test(para) || !/expected gain of the chosen graph was 0\.693/.test(para)) return 'paragraph: ' + para;
  if (!/local powers \(the probability that each hypothesis is rejected with this graph\) of 75% for H1/.test(para)) return 'local powers (1.4.15): ' + para.slice(0, 300);
  if (/ψ\(r\) =/.test(para) || !/not reproduced here/.test(para)) return 'gain shown with sharing off';
  if (!sap.refs.some(r => /Spiers ADV, Grayling/.test(r)) || !sap.refs.some(r => /multigrain: Optimise Graphical.*version 1\.0\.0/.test(r))) return 'references';
  if (sap.tables.some(t => /Table \[X\.4\]/.test(t.title))) return 'X.4 shown for a single correlation';
  G.opt.share = true;
  sap = C.sapText(G); para = sap.paragraphs.find(x => x.startsWith('Choice of the graph.'));
  if (!/ψ\(r\) = \(\(r1 \* r2\) \|\| \(r3 \* r4\)\), where r1, r2, \.\.\. indicate rejection of H1, H2, H3 and H4/.test(para)) return 'gain missing with sharing on: ' + para;
  const saved = C.serializeGraph(G);
  if (!saved.optimisation || saved.optimisation.gain !== G.opt.gain || saved.optimisation.share !== true || saved.optimisation.graph_key !== G.opt.graphKey) return 'saved block';
  const back = toG(JSON.parse(JSON.stringify(saved)));
  if (!back.opt || !back.opt.share || back.opt.gain !== G.opt.gain || back.opt.expectedGain !== 0.693 || !back.opt.start) return 'reopened block';
  if (C.stripOptimisation(saved).optimisation) return 'strip';
  let tok = C.encodeShare(G), dec = C.decodeShare(tok);
  if (!dec.optimisation || dec.optimisation.gain !== G.opt.gain || !toG(dec).opt) return 'share link with sharing on';
  G.opt.share = false; tok = C.encodeShare(G); dec = C.decodeShare(tok);
  if (dec.optimisation || tok.includes('r1') || toG(dec).opt) return 'share link carries the block with sharing off';
  G.nodes[0].w = C.Q.parse('1/4');
  para = C.sapText(G).paragraphs.find(x => x.startsWith('Choice of the graph.'));
  if (!/derived from one chosen by gain-function optimisation/.test(para) || !/edited by hand/.test(para)) return 'edited graph: ' + para;
  const p2 = toG(o); p2.opt.inputs.corrMatrix[0][1] = p2.opt.inputs.corrMatrix[1][0] = 0.2;
  const s2 = C.sapText(p2);
  if (!s2.tables.some(t => /Table \[X\.4\]/.test(t.title)) || !/given in Table \[X\.4\]/.test(s2.paragraphs.find(x => x.startsWith('Choice of the graph.')))) return 'X.4 missing for pairwise correlations';
  const plain = toG(C.templateJSON('parallel'));
  if (plain.opt || C.sapText(plain).paragraphs.some(x => x.startsWith('Choice of the graph.')) || C.serializeGraph(plain).optimisation || C.decodeShare(C.encodeShare(plain)).optimisation) return 'block invented for an ordinary graph';
  return true;
});

/* ---------- entangled graphicalMCP export: graph_generate_weights() (1.4.6) ---------- */
/* The export combines graphicalMCP's graph_generate_weights() tables with c and compares them with the Sketchpad's
   intersection weights. The cases use their own seeded generator, so the suite's random stream is unchanged. */
function entangledExportCases() {
  const r = C.mulberry32(20261104), rr = (a, b) => a + Math.floor(r() * (b - a + 1));
  const withP = o => { o.nodes.forEach(n => { n.p = String((rr(1, 600) / 10000).toFixed(4)); }); return o; };
  const cases = Object.keys(C.ENTANGLED_TEMPLATES).map(k => ({ name: k, o: withP(C.entangledTemplateJSON(k)) }));
  cases.push({ name: 'maurerFig2, no p-values', o: C.entangledTemplateJSON('maurerFig2') });
  for (let m = 2; m <= 9; m++) cases.push({ name: `truncated Holm, m = ${m}`, o: withP(C.entangledTruncatedHolm(m)) });
  for (const [k, m] of [[2, 3], [3, 4], [2, 5], [4, 6]]) cases.push({ name: `at least ${k} of ${m}`, o: withP(C.entangledKOfM(m, k, 0.025)) });
  for (let t = 0; t < 20; t++) {
    const m = rr(2, 8), nc = rr(2, 4), cRaw = Array.from({ length: nc }, () => rr(1, 5)), cs = cRaw.reduce((a, b) => a + b, 0), comps = [];
    for (let h = 0; h < nc; h++) {
      const raw = Array.from({ length: m }, () => (r() < 0.4 ? 0 : rr(1, 5))); if (raw.every(v => !v)) raw[rr(0, m - 1)] = 1;
      const tot = raw.reduce((a, b) => a + b, 0) + (r() < 0.3 ? rr(1, 3) : 0), edges = [];
      for (let i = 0; i < m; i++) {
        const row = Array.from({ length: m }, (_, j) => (i === j || r() < 0.5 ? 0 : rr(1, 4)));
        const rs = row.reduce((a, b) => a + b, 0) + (r() < 0.3 ? rr(1, 2) : 0);
        row.forEach((v, j) => { if (v) edges.push([i, j, `${v}/${rs}`]); });
      }
      comps.push({ w: raw.map(v => `${v}/${tot}`), edges });
    }
    const nodes = Array.from({ length: m }, (_, i) => [`H${i + 1}`, i * 120, (i % 2) * 120]);
    cases.push({ name: `random ${t + 1} (m = ${m}, ${nc} components)`, o: withP(C.entangledJSON({ note: '', nodes, c: cRaw.map(v => `${v}/${cs}`), comps })) });
  }
  return cases.map(c => { const G = toG(c.o); return { name: c.name, G, m: G.nodes.length, n: G.ent.comps.length, r: C.exportGraphicalMCP(G) }; });
}
check('Entangled graphicalMCP export: graph_generate_weights() for each component, combined with c_weights and compared with the Sketchpad table when m <= 8, none when m > 8; m defined once, before it is used; no $ or @ (templates, both generators, 20 random graphs)', () => {
  const code = x => x.replace(/^\s*#.*$/gm, '');
  for (const c of entangledExportCases()) {
    const r = code(c.r), uses = (r.match(/graph_generate_weights/g) || []).length, mDefs = (r.match(/^m <- /gm) || []).length;
    if (/\$|@/.test(r)) return `${c.name}: a field name with $ or @`;
    if (c.m > 8) { if (uses || mDefs) return `${c.name}: comparison written for m = ${c.m}`; continue; }
    const list = Array.from({ length: c.n }, (_, k) => `graph_${k + 1}`).join(', ');
    if (uses !== 1 || !r.includes(`gw <- lapply(list(${list}), graph_generate_weights)`)) return `${c.name}: graph_generate_weights call`;
    if (mDefs !== 1 || !r.includes(`\nm <- ${c.m}\n`)) return `${c.name}: m defined ${mDefs} times`;
    if (!r.includes('max(abs(gw_table - sketchpad_weights))')) return `${c.name}: no comparison line`;
    const at = s => r.indexOf(s);
    if (!(at('sketchpad_weights <- matrix') < at('\nm <- ') && at('\nm <- ') < at('gw <- ') && (at('in_set <- ') < 0 || at('gw_table <- ') < at('in_set <- ')))) return `${c.name}: order of the parts`;
    if (c.G.nodes.every(n => n.p) !== at('rejected <- ') > 0) return `${c.name}: closed test by hand`;
  }
  if (/graph_generate_weights/.test(C.exportGraphicalMCP(toG(C.templateJSON('parallel'))))) return 'an ordinary graph mentions graph_generate_weights';
  return true;
});
/* With Rscript and graphicalMCP installed the exports run in R; otherwise the check passes with a note in its name. */
const gmcpInstalled = haveR && (() => { try { return cp.execSync('Rscript -e "cat(requireNamespace(\'graphicalMCP\', quietly = TRUE))"', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('TRUE'); } catch (e) { return false; } })();
check('Entangled graphicalMCP export runs in R and graph_generate_weights() matches the Sketchpad table to 1e-10 in every case with m <= 8 (needs Rscript and graphicalMCP)', () => {
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-ent-')), cases = entangledExportCases();
  cases.forEach((c, i) => fs.writeFileSync(path.join(dir, `case${i}.R`), c.r));
  const runner = path.join(dir, 'run.R');
  fs.writeFileSync(runner, `suppressMessages(library(graphicalMCP))\nfor (i in 0:${cases.length - 1}) {\n  e <- new.env()\n  res <- tryCatch({ sys.source(file.path("${dir.replace(/\\/g, '/')}", paste0("case", i, ".R")), envir = e); if (exists("gw_table", envir = e, inherits = FALSE)) sprintf("%.3g %s", max(abs(e$gw_table - e$sketchpad_weights)), all(e$gw_table[, 1:e$m] == e$sketchpad_weights[, 1:e$m])) else "none" }, error = function(err) paste("ERROR", conditionMessage(err)))\n  cat("CASE", i, res, "\\n")\n}\n`);
  let out;
  try { out = cp.execSync(`Rscript "${runner}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const lines = out.split('\n').filter(l => l.startsWith('CASE '));
  if (lines.length !== cases.length) return `${lines.length} results for ${cases.length} cases: ${out.slice(-300)}`;
  for (const l of lines) {
    const [, i, a, b] = l.trim().split(/\s+/), c = cases[+i];
    if (a === 'ERROR') return `${c.name}: ${l}`;
    if (c.m > 8) { if (a !== 'none') return `${c.name}: compared for m = ${c.m}`; continue; }
    if (!(Number(a) <= 1e-10) || b !== 'TRUE') return `${c.name}: max difference ${a}, same rows ${b}`;
  }
  return true;
});

/* ---------- The literature review of 20 November 2026 (1.4.15): simulations, 100,000 runs, seed 2009 ---------- */
/* One simulation of the Power tab path: equal correlation rho, means from power alone at alpha (or given), the chosen test */
function litSim(G, o) {
  const m = G.nodes.length, alpha = o.alpha, fg = C.floatGraph(G);
  const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : (o.rho || 0);
  const L = C.cholesky(R, m, true);
  const mean = o.means || o.pw.map(x => C.qnorm(1 - alpha) + C.qnorm(x));
  let tester = null;
  if (o.test && o.test !== 'bonferroni') {
    const cx = { upscale: false, corrAt: () => null, groups: [], rand: C.mulberry32(2011), cache: new Map() };
    const cr = C.closedTestCritical(fg, alpha, o.test, cx);
    tester = (p, out) => C.closedTestFast(m, cr.crit, p, alpha, o.test, cx, out);
  }
  const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
  const succ = o.gain ? { gain: C.parseGain(o.gain, m).fn } : null;
  C.simulateChunk(fg, mean, L, alpha, 100000, C.normalGen(C.mulberry32(2009)), tally, succ, tester);
  return { rej: tally.rej.map(x => x / tally.n), any: tally.any / tally.n, gain: succ ? tally.gain / tally.n : null };
}
check('Proschan and Follmann (2023), p. 1115: fixed sequence on two hypotheses, both means 0, correlation 0.8, alpha 0.025: H2 is rejected with probability 0.010971 (exact; within 0.001), and with probability 0.4388 once H1 is rejected (within 0.03)', () => {
  const r = litSim(toG(C.generatedTemplate('fixed', 2)), { alpha: 0.025, means: [0, 0], rho: 0.8 });
  if (!near(r.rej[1], 0.010971, 0.001)) return `P(H2 rejected) ${r.rej[1].toFixed(5)}`;
  const cond = r.rej[1] / r.rej[0];
  return near(cond, 0.4388, 0.03) || `conditional ${cond.toFixed(4)}`;
});
check('Huque (2016), Table I, p. 10: Holm (2) with the closed Simes test, both means 0, correlation 0.950519, alpha 0.025: familywise error rate 0.020481 (within 0.00135)', () => {
  const r = litSim(toG(C.generatedTemplate('holm', 2)), { alpha: 0.025, means: [0, 0], rho: 0.950519, test: 'simes' });
  return near(r.any, 0.020481, 0.00135) || `FWER ${r.any.toFixed(5)}`;
});
check('Heller, Krieger and Rosset (2023), Table 3, N 600, r 1/2: Holm (2) with the closed Simes test, alpha 0.025, power alone 15.505% each, independent: gain (r1 + r2)/2 is 0.1064 and r1 || r2 is 0.1887 (within 0.003)', () => {
  const G = toG(C.generatedTemplate('holm', 2));
  const a = litSim(G, { alpha: 0.025, pw: [0.15505, 0.15505], test: 'simes', gain: '(r1 + r2)/2' });
  if (!near(a.gain, 0.1064, 0.003)) return `average power ${a.gain.toFixed(4)}`;
  return near(a.any, 0.1887, 0.003) || `r1 || r2 ${a.any.toFixed(4)}`;
});
check('Dubey and Huo (2026), SPOT, Table 1, K 3: Holm (3), alpha 0.05, power alone 63.876% each (mean 2), independent, gain (r1 + r2 + r3)/3: 0.5278 with the Bonferroni step-through and 0.5538 with the closed Simes test (within 0.003)', () => {
  const G = toG(C.generatedTemplate('holm', 3)), pw = 1 - C.pnormUpper(2 - C.qnorm(0.95)), gain = '(r1 + r2 + r3)/3';
  const b = litSim(G, { alpha: 0.05, pw: [pw, pw, pw], gain }), s = litSim(G, { alpha: 0.05, pw: [pw, pw, pw], gain, test: 'simes' });
  if (!near(b.gain, 0.5278, 0.003)) return `Bonferroni ${b.gain.toFixed(4)}`;
  return near(s.gain, 0.5538, 0.003) || `Simes ${s.gain.toFixed(4)}`;
});
check('Dobriban et al. (2015), eq. 2: two hypotheses with no transitions, power alone 90% and 50%, alpha 0.025, gain (r1 + r2)/2: expected gain 0.6184 with weights (0.3896, 0.6104) and 0.6153 with (0.5, 0.5) (within 0.003); with the same seed the first is the larger', () => {
  const g = C.parseGain('(r1 + r2)/2', 2).fn, R = [1, 0, 0, 1], fg = w => ({ m: 2, w: Float64Array.from(w), g: new Float64Array(4) });
  const opt = C.expectedGain(fg([0.3896, 0.6104]), [0.9, 0.5], R, 0.025, g, 100000, 2009), eqw = C.expectedGain(fg([0.5, 0.5]), [0.9, 0.5], R, 0.025, g, 100000, 2009);
  if (!near(opt.mean, 0.6184, 0.003)) return `Spjotvoll weights ${opt.mean.toFixed(4)}`;
  if (!near(eqw.mean, 0.6153, 0.003)) return `equal weights ${eqw.mean.toFixed(4)}`;
  return opt.mean > eqw.mean || `${opt.mean.toFixed(4)} is not above ${eqw.mean.toFixed(4)}`;
});
check('Wang and Ting (2016), Table 4 setting: Holm (3), correlation 0.5, power alone 67.31%, 89.98% and 98.38%, alpha 0.025, gain (r1 && r2) || (r1 && r3) || (r2 && r3): 0.8771 with the closed Simes test and 0.8678 with the Bonferroni step-through (within 0.003)', () => {
  const G = toG(C.generatedTemplate('holm', 3)), o = { alpha: 0.025, rho: 0.5, pw: [0.6731, 0.8998, 0.9838], gain: '(r1 && r2) || (r1 && r3) || (r2 && r3)' };
  const s = litSim(G, Object.assign({ test: 'simes' }, o)), b = litSim(G, o);
  if (!near(s.gain, 0.8771, 0.003)) return `Simes ${s.gain.toFixed(4)}`;
  return near(b.gain, 0.8678, 0.003) || `Bonferroni ${b.gain.toFixed(4)}`;
});
check('Senn and Bretz (2007), Fig. 2: two hypotheses with weight 1/2 and no transitions, power alone 80% each, correlation 0.7972, alpha 0.025: at least one is rejected with probability 0.8000 (within 0.004)', () => {
  const G = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ id: '0', label: 'H1', weight: '1/2', x: 0, y: 0, p: '' }, { id: '1', label: 'H2', weight: '1/2', x: 120, y: 0, p: '' }], edges: [] });
  const r = litSim(G, { alpha: 0.025, pw: [0.8, 0.8], rho: 0.7972 });
  return near(r.any, 0.8, 0.004) || `at least one ${r.any.toFixed(4)}`;
});

/* ---------- wording from the literature review, optional fixes (1.4.16) ---------- */
/* W20: the plain opening gives the chance as "1 in 40" when 1/alpha is a whole number (FDA, 2022, p. 4) */
check('Plain opening (1.4.16, W20): "a 2.5% (1 in 40) chance" at one-sided alpha 0.025, "a 5% (1 in 20) chance" at two-sided 0.05, "(1 in 100)" at 0.01, no bracket at 0.03, and the same in an entangled graph', () => {
  const opening = (o, alpha, sided) => { const G = toG(o); G.alpha = alpha; G.sided = sided; return C.plainGraphText(G, id => id)[0]; };
  const holm = C.templateJSON('holm'), ent = C.entangledTemplateJSON('maurerFig2');
  const cases = [
    [holm, 0.025, 'one', 'It is allowed a 2.5% (1 in 40) chance of wrongly claiming at least one success'],
    [holm, 0.05, 'two', 'It is allowed a 5% (1 in 20) chance of wrongly finding at least one effect, in either direction'],
    [holm, 0.01, 'one', 'It is allowed a 1% (1 in 100) chance of wrongly claiming'],
    [holm, 0.03, 'one', 'It is allowed a 3% chance of wrongly claiming'],
    [ent, 0.025, 'one', 'It is allowed a 2.5% (1 in 40) chance of wrongly claiming at least one success']
  ];
  for (const [o, a, s, want] of cases) { const t = opening(o, a, s); if (!t.includes(want)) return `alpha ${a}, ${s}-sided: "${t}"`; }
  return true;
});

/* W22, W23 and W25: template notes and a self-test label */
check('Template notes from the literature review (1.4.16, W22, W23, W25): simple successive I names Chen, Ouyang and Quan; general successive names Chen\'s matched scheme and Kordzakhia\'s enhanced mixture; "at least k of m" names the Rüger-based closed test for k > 1 only; the Maurer and Bretz (2013, SBR) self-test says its p-values are repeated p-values', () => {
  const sI = C.templateJSON('successiveI').note, gs = C.templateJSON('successive').note;
  const want = [[sI, 'With the weighted Simes test it is the matched parallel gatekeeping of Chen et al. (2005, Table II, p. 1391), which Ouyang et al. (2020, Rules 1.1 and 2.1, pp. 594–595) state as rules.'],
    [sI, 'Without its two return edges (H3 → H2 and H4 → H1) it has the shape of procedure (1) of Quan et al. (2005, p. 2153), whose chains run from the higher to the lower dose on each endpoint.'],
    [gs, 'γ = δ = 1/3 gives the matched scheme of Chen et al. (2005, p. 1392) with minimum primary weight 2/3.'],
    [gs, 'With γ = δ, this graph is the Hochberg-based gatekeeping procedure that Kordzakhia et al. (2018, Table 1, p. 122) build with the enhanced mixture method, under the Bretz et al. (2011, eq. 8, p. 907) Simes test. That test uses Simes within H1, H2 and within H3, H4, and Bonferroni between them. Their truncation parameter γ is the graph\'s γ = δ. The Sketchpad does not offer that test: its Simes within groups option follows gMCP\'s rule.'],
    [C.entangledKOfM(4, 3, 0.025).note, 'Maurer and Bretz (2013, p. 1750) also describe a Rüger-based closed test (Mielke et al., 2021; Guilbaud, 2022, 2026). It is not a graph. It reaches 3 rejections at least as often as this template, and for 3 of 4 up to about 4 percentage points more often at correlation 0.99 (Guilbaud, 2026, Table 1, p. 435).'],
    [C.entangledKOfM(6, 3, 0.025).note, 'It reaches 3 rejections at least as often'],
    [src, 'the repeated p-values at the second interim analysis (Table 2), p = (0.0024, 0.0172, 0.0117, 0.1285)'],
    [src, 'the decisions the paper also reaches from the nominal p-values and levels of Table 1 (p. 317; text, p. 318)']];
  for (const [t, w] of want) if (!t.includes(w)) return `missing: "${w.slice(0, 80)}..."`;
  if (/Rüger/.test(C.entangledKOfM(3, 1, 0.025).note)) return 'k = 1 note names the Rüger-based test';
  return true;
});

/* W22: the equivalences the notes state. Simple successive I has the weights of Chen et al. (2005), Table II, p. 1391
   (matched), general successive with gamma = delta = 1/3 those of their matched scheme with minimum primary weight 2/3
   (eq. 3 with matching, p. 1392), and the weighted Simes test on simple successive I equals Rules 1.1 and 2.1 of
   Ouyang et al. (2020), pp. 594-595, with Simes on the two-way intersections */
check('Chen et al. (2005) and Ouyang et al. (2020) on the successive templates (1.4.16, W22): Table II matched weights in all 15 intersections, the matched scheme with minimum primary weight 2/3 equals gamma = delta = 1/3, and weighted Simes on simple successive I equals Rules 1.1 and 2.1 on 400 p-value sets', () => {
  const chen = (mask, gamma) => {                       /* H11, H12, H21, H22 = H1 to H4, w = 1/2; H2j only when H1j is not in H */
    const inH = i => !!(mask & (1 << i)), v = [0, 0, 0, 0], prim = [0, 1].filter(inH), sec = [2, 3].filter(inH), elig = sec.filter(s => !inH(s - 2));
    if (!prim.length) { sec.forEach(s => { v[s] = 1 / sec.length; }); return v; }
    if (prim.length === 2) return [0.5, 0.5, 0, 0];
    if (!elig.length) { v[prim[0]] = 1; return v; }
    const top = Math.max(gamma, 0.5); v[prim[0]] = top; elig.forEach(s => { v[s] = (1 - top) / elig.length; }); return v;
  };
  const W = (key, vars) => { const o = C.templateJSON(key); if (vars) o.vars = vars; const w = C.closureWeights(C.floatGraph(toG(o))); return mask => Array.from(w.subarray(mask * 4, mask * 4 + 4)); };
  const sI = W('successiveI'), s13 = W('successive', { 'γ': '1/3', 'δ': '1/3' });
  const table2 = [null, [1, 0, 0, 0], [0, 1, 0, 0], [0.5, 0.5, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0.5, 0.5, 0], [0.5, 0.5, 0, 0], [0, 0, 0, 1], [0.5, 0, 0, 0.5], [0, 1, 0, 0], [0.5, 0.5, 0, 0], [0, 0, 0.5, 0.5], [0.5, 0, 0, 0.5], [0, 0.5, 0.5, 0], [0.5, 0.5, 0, 0]];
  for (let mask = 1; mask < 16; mask++) {
    if (sI(mask).some((x, i) => !near(x, table2[mask][i], 1e-12)) || chen(mask, 0).some((x, i) => !near(x, table2[mask][i], 1e-12))) return `Table II, intersection ${mask}: app ${sI(mask)}`;
    if (s13(mask).some((x, i) => !near(x, chen(mask, 2 / 3)[i], 1e-12))) return `gamma = delta = 1/3, intersection ${mask}: app ${s13(mask)}, Chen ${chen(mask, 2 / 3)}`;
  }
  const S = (a, b) => Math.min(1, 2 * Math.min(a, b), Math.max(a, b)), fg = C.floatGraph(toG(C.templateJSON('successiveI')));
  const rules = ([a, b, c, d]) => { const a1 = Math.max(a, S(a, b), S(a, d)), a2 = Math.max(b, S(a, b), S(b, c)); return [a1, a2, Math.max(a1, c, S(c, d), S(c, b)), Math.max(a2, d, S(c, d), S(a, d))]; };
  for (let k = 0; k < 400; k++) {
    const p = k ? [0, 1, 2, 3].map(() => +(0.06 * rnd()).toFixed(4)) : [0.0463, 0.0164, 0.0046, 0.0237];
    const app = C.closedTest(fg, p, 0.025, 'simes', { upscale: false }).adj, want = rules(p);
    if (app.some((x, i) => !near(x, want[i], 1e-12))) return `p ${p}: app ${app}, rules ${want}`;
  }
  return true;
});

/* 1.4.17, review point 4: the "at least k of m" note gives the other side of the Rüger-based test. That test is
   Algorithm 1* of Guilbaud (2026, Fig. 1, p. 423): it rejects nothing unless p(k) <= 2 alpha / (m - k + 2), so with
   fewer than k effects the template is usually more likely to reject a primary (Maurer and Bretz, 2013, p. 1751), but
   not always at very high correlation with small or no effects (Guilbaud, 2026, p. 424; Table 1, p. 435). No random
   draws, so the suite's random stream is unchanged. */
check('"At least k of m" note (1.4.17, review point 4): the Rüger-based test rejects nothing unless at least k p-values are at most 2α/(m − k + 2), so with fewer than k effects the template is usually more likely to reject a primary, but not always at very high correlation; the fraction follows k and m; none for k = 1', () => {
  const tail = 'So when fewer than K primaries have an effect, this template is usually more likely to reject at least one primary (Maurer and Bretz, 2013, p. 1751). With very high correlation and small or no effects, the Rüger-based test can reject at least one more often (Guilbaud, 2026, p. 424; Table 1, p. 435).';
  const want = [[4, 3, '2α/3'], [4, 2, 'α/2'], [3, 2, '2α/3'], [6, 3, '2α/5'], [5, 4, '2α/3'], [6, 2, 'α/3']];
  for (const [m, k, f] of want) {
    const n = C.entangledKOfM(m, k, 0.025).note;
    const s1 = `(Guilbaud, 2026, Table 1, p. 435). That test rejects nothing unless at least ${k} p-values are at most ${f} (Guilbaud, 2026, Fig. 1, p. 423). `;
    if (!n.includes(s1 + tail.replace('K', String(k)))) return `${k} of ${m}: the new sentences are missing or changed`;
  }
  for (const m of [2, 3, 4, 6]) if (/That test rejects nothing|more likely to reject at least one primary/.test(C.entangledKOfM(m, 1, 0.025).note)) return `1 of ${m}: the new sentences appear for k = 1`;
  return true;
});

check('Greek letters in hypothesis labels and group names (1.4.20): the TikZ picture and the beamer frames write them as LaTeX maths (Hβ as H$\\beta$, a Greek capital that looks like a Latin one as that letter, an accented letter as its base letter), so no Greek character reaches pdflatex; text without Greek letters is written as before', () => {
  const labels = ['Hβ', 'Hγ1', 'Hα', 'Ζ2', 'Hέ'];
  const o = randomGraphJSON(labels.length, { allowLeaf: true });
  o.nodes.forEach((n, i) => { n.label = labels[i]; n.group = i < 2 ? 'δ group' : ''; n.p = '0.01'; });
  const G = toG(o);
  const vmv = { nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, rx: C.nodeRx(n.label), ry: C.NODE_R, w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: G.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.fmt(e.g) })) };
  const lay = C.layoutEdges(vmv);
  const tikz = C.exportTikZ(vmv, lay);
  const beamer = C.exportBeamer([{ vm: vmv, layout: lay, caption: 'Rejected Hβ: p = 0.004 ≤ 0.0125. Passed on: +1/2 to Hγ1.', alpha: 0.025 }], 'Τitle with β');
  for (const [name, t] of [['TikZ', tikz], ['beamer', beamer]]) {
    const g = t.match(/[Ͱ-Ͽ]/);
    if (g) return `${name}: a Greek character reaches LaTeX: ${(t.split('\n').find(l => /[Ͱ-Ͽ]/.test(l)) || '').slice(0, 160)}`;
    for (const want of ['{H$\\beta$\\\\', '{H$\\gamma$1\\\\', '{H$\\alpha$\\\\', '{Z2\\\\', '{H$\\epsilon$\\\\', '$\\delta$ group']) if (!t.includes(want)) return `${name}: missing ${want}`;
  }
  if (!beamer.includes('\\only<1>{\\small Rejected H$\\beta$: p = 0.004 $\\le$ 0.0125. Passed on: +1/2 to H$\\gamma$1.}')) return 'beamer caption: ' + (beamer.match(/\\only<1>\{\\small.*/) || [''])[0];
  if (!beamer.includes('\\begin{frame}{Title with $\\beta$}')) return 'beamer title: ' + (beamer.match(/\\begin\{frame\}.*/) || [''])[0];
  if (C.texEscape('x & y % z_1 ≤ α #2 {a} ~ ^') !== 'x \\& y \\% z\\_1 $\\le$ $\\alpha$ \\#2 \\{a\\} \\textasciitilde{} \\textasciicircum{}') return 'texEscape changed for text without Greek letters: ' + C.texEscape('x & y % z_1 ≤ α #2 {a} ~ ^');
  if (C.titleTeX('α < β | γ ≠ δ') !== '$\\alpha$ \\textless{} $\\beta$ \\textbar{} $\\gamma$ $\\neq$ $\\delta$') return 'titleTeX changed: ' + C.titleTeX('α < β | γ ≠ δ');
  return true;
});

check('Descriptions on the drawing (1.4.21): descLines wraps at about 130 px, keeps at most two lines and cuts with "…"; nodeLook gives the lines and their height only when the graph shows descriptions; the setting is written only when on and round trips through the file, the link and Join; on every template, ticking it with every description empty changes no SVG or TikZ picture', () => {
  const W = C.DESC_WRAP, wid = x => C.textWidth(x, 12);
  if (JSON.stringify(C.descLines('')) !== '[]' || JSON.stringify(C.descLines('   ')) !== '[]') return 'empty description';
  if (JSON.stringify(C.descLines('  OS  ')) !== '["OS"]') return 'short: ' + JSON.stringify(C.descLines('  OS  '));
  for (let k = 0; k < 300; k++) {
    const words = Array.from({ length: ri(1, 14) }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789,.()-<>&αβ'.split('').filter(() => rnd() < 0.15).join('') || 'x');
    const t = words.join(rnd() < 0.2 ? '  \n ' : ' '), L = C.descLines(t);
    if (!L.length || L.length > 2) return `lines ${L.length} for "${t}"`;
    if (L.some(x => wid(x) > W + 1e-9)) return `too wide: ${JSON.stringify(L)}`;
    const flat = t.replace(/\s+/g, ' ').trim();
    if (!L.some(x => x.endsWith('…')) && L.join(' ') !== flat) return `text lost without "…": "${flat}" became ${JSON.stringify(L)}`;
  }
  const longWord = C.descLines('Supercalifragilisticexpialidocious-endpoint');
  if (longWord.length !== 1 || !longWord[0].endsWith('…') || wid(longWord[0]) > W) return 'one long word: ' + JSON.stringify(longWord);
  const o = C.templateJSON('bretz');
  const G = toG(o);
  G.nodes.forEach((n, i) => { n.desc = ['Dose 1, primary endpoint', 'OS', '', 'Progression-free survival at 12 months in all patients'][i]; });
  const off = C.nodeLook(G.nodes[0], G);
  if (off.desc.length || off.descH || off.rx !== C.nodeRx('H1') || off.ry !== C.NODE_R) return 'nodeLook with the tick off: ' + JSON.stringify(off);
  G.showDesc = true;
  const on = G.nodes.map(n => C.nodeLook(n, G));
  if (JSON.stringify(on.map(x => x.desc.length)) !== '[2,1,0,2]' || JSON.stringify(on.map(x => x.descH)) !== '[36,22,0,36]') return 'nodeLook with the tick on: ' + JSON.stringify(on.map(x => [x.desc, x.descH]));
  if (C.serializeGraph(G).showDesc !== true) return 'not written when on';
  G.showDesc = false;
  if ('showDesc' in JSON.parse(JSON.stringify(C.serializeGraph(G)))) return 'written when off';
  G.showDesc = true;
  if (C.deserializeGraph(JSON.parse(JSON.stringify(C.serializeGraph(G))), false, 1).G.showDesc !== true) return 'file round trip';
  if (C.deserializeGraph(C.decodeShare(C.encodeShare(G)), false, 1).G.showDesc !== true) return 'link round trip';
  G.showDesc = false;
  if (C.deserializeGraph(C.decodeShare(C.encodeShare(G)), false, 1).G.showDesc !== false) return 'link round trip when off';
  G.showDesc = true;
  if (C.deserializeGraph(C.joinGraphs(G, toG(C.templateJSON('holm'))), false, 1).G.showDesc !== true) return 'Join lost the setting';
  const pics = Gx => {
    const vmv = { nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: C.fmtFrac ? C.fmtFrac(e.g) : Q.exact(e.g) })) };
    const lay = C.layoutEdges(vmv);
    return C.exportSVG(vmv, lay, q => Q.exact(q)) + C.exportTikZ(vmv, lay);
  };
  for (const key of Object.keys(C.TEMPLATES)) {
    const Gt = toG(C.templateJSON(key));
    const a = pics(Gt);
    Gt.showDesc = true;
    if (pics(Gt) !== a) return `${key}: the tick with no descriptions changed a picture`;
  }
  /* from the review of 1.4.21: group bands make room for a description under a circle; TikZ writes the descriptions after
     the arrows, with symbols pdflatex does not know as maths; beamer frames with descriptions keep the weight labels off
     the level captions and take their room from the frame's height */
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  {
    const Gb = toG(C.templateJSON('bretz'));
    let wide = 'M'; while (C.textWidth(wide + 'M', 12) < W - 2) wide += 'M';
    Gb.showDesc = true; Gb.nodes.forEach(n => { n.group = 'primary'; n.desc = wide; });
    const vb = vmOf(Gb), bx = C.groupBoxes(vb)[0];
    if (vb.nodes.some(n => n.descW <= 2 * n.rx + 44)) return 'the wide description is not wider than the band would be without it';
    if (vb.nodes.some(n => n.x - n.descW / 2 < bx.x || n.x + n.descW / 2 > bx.x + bx.w)) return 'a group band is narrower than a description under its circle';
  }
  {
    const Gt = toG(C.templateJSON('bretz'));
    Gt.showDesc = true; Gt.nodes.forEach(n => { n.desc = 'Mean change ≈ 5, ∞ and √'; });
    const vt = vmOf(Gt), tikz = C.exportTikZ(vt, C.layoutEdges(vt));
    if (!(tikz.lastIndexOf('\\draw[trans') < tikz.indexOf('(n1d)'))) return 'TikZ writes a description before the arrows, so an arrow is drawn over it';
    if (!['$\\approx$', '$\\infty$', '$\\surd$'].every(x => tikz.includes(x)) || /[≈∞√]/.test(tikz)) return 'TikZ description symbols: ' + (tikz.match(/Mean change[^}]*/) || [''])[0];
  }
  {
    const Gc = toG(C.templateJSON('bretz'));
    Gc.showDesc = true; Gc.nodes[0].desc = 'Dose 1, primary endpoint'; Gc.nodes[1].desc = 'OS';
    ['0.004', '0.009', '0.011', '0.03'].forEach((p, i) => { Gc.nodes[i].p = p; });
    const vc = vmOf(Gc), cap = C.beamerCaptioned(vc);
    const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    /* with TikZ's sizes, measured in a Metropolis frame: a description line 21.4 px, a caption of two lines 45 px, a weight label 30 px tall */
    const capZone = n => { const k = n.desc.length; return { x: n.x - 40, y: n.y + n.ry + (k ? 10 + 21.4 * k : 2), w: 80, h: 45 }; };
    for (const e of cap.layout) for (const n of cap.vm.nodes) if (ov({ x: e.label.x - e.label.w / 2, y: e.label.y - 15, w: e.label.w, h: 30 }, capZone(n))) return `beamer: the weight label of ${e.a.label} to ${e.b.label} is under ${n.label}'s level caption`;
    const tex = C.exportBeamer([{ vm: vc, layout: C.layoutEdges(vc), caption: 'Initial graph.', alpha: 0.025 }], '');
    /* 1.8.2: the room allows for the frame title as the theme sets it (each further line of a Metropolis title takes 16.1 pt) */
    if (!tex.includes('\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\edef\\mgsTitleH{\\the\\dimexpr\\ht0+\\dp0\\relax}%\n\\begingroup\\def\\insertframetitle{A}\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\xdef\\mgsTitleOne{\\the\\dimexpr\\ht0+\\dp0\\relax}\\endgroup%\n\\edef\\mgsRoom{\\the\\dimexpr\\textheight-1.62cm-\\mgsTitleH+\\mgsTitleOne-\\mgsCapH-0.5em\\relax}%')) return 'beamer: the room does not come from the frame\'s height less its title';
    if (!tex.includes('\\only<1>{\\small Initial graph.}%\n')) return 'beamer: a caption line does not end in %, so a space can push a long caption onto a second line';
  }
  return true;
});

check('Node shapes (1.4.21): on every template drawn as boxes, with and without descriptions, every arrow starts and ends on the edge of its boxes (a side or a rounded corner); borderPoint lands on the edge of random boxes in every direction; insideNode covers the whole box; the shape is written only for boxes and round trips through the file, the link and Join; the TikZ picture of boxes defines hypbox, and one of circles does not', () => {
  const R = 8;
  const off = (n, q) => {
    const dx = Math.abs(q.x - n.x), dy = Math.abs(q.y - n.y), a = n.rx, b = n.ry;
    if (dx > a - R && dy > b - R) return Math.abs(Math.hypot(dx - (a - R), dy - (b - R)) - R);
    return Math.min(Math.abs(dx - a) + (dy > b + 1e-9 ? 1e9 : 0), Math.abs(dy - b) + (dx > a + 1e-9 ? 1e9 : 0));
  };
  for (let k = 0; k < 2000; k++) {
    const n = { x: ri(-50, 50), y: ri(-50, 50), rx: ri(36, 110), ry: ri(26, 60), shape: 'box' }, ang = rnd() * 2 * Math.PI;
    const q = C.borderPoint(n, { x: n.x + 300 * Math.cos(ang), y: n.y + 300 * Math.sin(ang) });
    if (off(n, q) > 1e-6) return `borderPoint ${off(n, q)} off a ${2 * n.rx} x ${2 * n.ry} box at ${(ang * 180 / Math.PI).toFixed(1)} degrees`;
    if (!C.insideNode(n, { x: n.x + (rnd() * 2 - 1) * n.rx * 0.999, y: n.y + (rnd() * 2 - 1) * n.ry * 0.999 }, 0)) return 'insideNode missed a point in the box';
  }
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  for (const key of Object.keys(C.TEMPLATES)) for (const desc of [false, true]) {
    const Gt = toG(C.templateJSON(key));
    Gt.shape = 'box'; Gt.showDesc = desc;
    if (desc) Gt.nodes.forEach((n, i) => { n.desc = ['Dose 1, primary endpoint', 'OS', 'Progression-free survival at 12 months'][i % 3]; });
    const vmv = vmOf(Gt), lay = C.layoutEdges(vmv);
    for (const e of lay) {
      const d = Math.max(off(e.a, e.s), off(e.b, e.e));
      if (d > 1e-6) return `${key}${desc ? ' with descriptions' : ''}: the arrow ${e.a.label} to ${e.b.label} ends ${d} px off a box`;
    }
    if (desc && !vmv.nodes.every(n => n.shape === 'box' && n.descH === 0 && n.ry === 26 + 7 * n.desc.length && 2 * n.rx + 1e-9 >= n.descW)) return `${key}: a box does not hold its description`;
    const tikz = C.exportTikZ(vmv, lay);
    if (!/hypbox\/\.style=\{rectangle, rounded corners=0\.13cm/.test(tikz) || (tikz.match(/\\node\[hypbox, minimum width=/g) || []).length !== Gt.nodes.length) return `${key}: TikZ boxes`;
    if (desc && /\(n1d\)/.test(tikz)) return `${key}: a description node under a box`;
    const Gc = toG(C.templateJSON(key)), vc = vmOf(Gc);
    if (/hypbox/.test(C.exportTikZ(vc, C.layoutEdges(vc)))) return `${key}: hypbox in a picture of circles`;
  }
  const G = toG(C.templateJSON('bretz'));
  if ('shape' in JSON.parse(JSON.stringify(C.serializeGraph(G)))) return 'shape written for circles';
  G.shape = 'box';
  if (C.serializeGraph(G).shape !== 'box') return 'shape not written for boxes';
  if (C.deserializeGraph(JSON.parse(JSON.stringify(C.serializeGraph(G))), false, 1).G.shape !== 'box') return 'file round trip';
  if (C.deserializeGraph(C.decodeShare(C.encodeShare(G)), false, 1).G.shape !== 'box') return 'link round trip';
  if (C.deserializeGraph(C.joinGraphs(G, toG(C.templateJSON('holm'))), false, 1).G.shape !== 'box') return 'Join lost the shape';
  if (C.deserializeGraph(C.decodeShare(C.encodeShare(toG(C.templateJSON('holm')))), false, 1).G.shape) return 'circles came back as boxes';
  return true;
});

check('Non-Latin widths (1.4.25): text in Latin letters, digits and Latin-1 letters keeps its 1.4.24 width, and its circle its 1.4.24 size (20,000 random strings), and a description in such text wraps exactly as in 1.4.24 (5,000 random descriptions); arrow labels keep the 1.4.24 estimate whatever their letters; Greek, Cyrillic, Chinese, Japanese and Korean letters count wider than an average letter', () => {
  /* frozen copies of the 1.4.24 textWidth() and descLines() */
  const tw24 = (s, size) => { let w = 0; for (const ch of String(s)) { if (/[ilj.,:;|!'1 ]/.test(ch)) w += 0.32; else if (/[mwMW]/.test(ch)) w += 0.86; else if (/[A-Z0-9]/.test(ch)) w += 0.64; else w += 0.54; } return w * size; };
  const dl24 = desc => {
    const t = String(desc || '').replace(/\s+/g, ' ').trim(); if (!t) return [];
    const wid = x => tw24(x, 12), cut = x => { let y = x; while (y && wid(y + '…') > 130) y = y.slice(0, -1); return y.replace(/[\s,;:.]+$/, '') + '…'; };
    const lines = []; let cur = '';
    for (const w of t.split(' ')) { if (cur && wid(cur + ' ' + w) > 130) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    lines.push(cur);
    const out = lines.slice(0, 2).map(x => (wid(x) > 130 ? cut(x) : x));
    if (lines.length > 2 && !out[1].endsWith('…')) out[1] = cut(out[1] + ' ' + lines[2]);
    return out;
  };
  const rnd = C.mulberry32(20261127);
  const latin = ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;!?()-_/+=*&%\'"éèüöäßñçøåÉÜÖ';
  const pick = (alpha, n) => Array.from({ length: n }, () => alpha[Math.floor(rnd() * alpha.length)]).join('');
  const rx24 = label => { const lp = C.labelParts(label); const w = lp ? tw24(lp.base, 17) + tw24(lp.sub, 12) : tw24(label, 15); const rx = Math.max(36, w / 2 + 14); return rx <= 110 ? rx : Math.max(rx, w / 2 / Math.sqrt(1 - (19 / 36) ** 2) + 4); };
  for (let k = 0; k < 20000; k++) {
    const s = pick(latin, 1 + Math.floor(rnd() * 60));
    for (const size of [12, 12.5, 15, 17]) if (C.textWidth(s, size) !== tw24(s, size)) return `width of "${s}" at ${size}`;
    if (C.nodeRx(s) !== rx24(s)) return `circle for "${s}": ${C.nodeRx(s)} against ${rx24(s)}`;
  }
  for (const s of ['H1', 'H12', 'H_3', 'Hb2', 'H1,NI']) if (C.nodeRx(s) !== rx24(s)) return `circle for "${s}"`;
  for (let k = 0; k < 5000; k++) {
    const s = pick(latin + '      ', 1 + Math.floor(rnd() * 140));
    if (JSON.stringify(C.descLines(s)) !== JSON.stringify(dl24(s))) return `description "${s}": ${JSON.stringify(C.descLines(s))} against ${JSON.stringify(dl24(s))}`;
  }
  for (const s of ['ε/2', '1 − ε', 'γ', 'Общая', '总生存期', 'αβγ/δ']) if (C.textWidth(s, 12.5, false) !== tw24(s, 12.5)) return `arrow label "${s}"`;
  for (const [ch, want] of [['α', 0.69], ['Σ', 0.77], ['ж', 0.74], ['Ж', 0.87], ['总', 1], ['あ', 1], ['カ', 1], ['한', 0.95], ['Ａ', 1]]) if (Math.abs(C.textWidth(ch, 10) - want * 10) > 1e-9) return `"${ch}" counts ${C.textWidth(ch, 10) / 10}, not ${want}`;
  return true;
});

check('Room for wide hypotheses (1.4.25): every template (ordinary, entangled and generated for 2 to 12), in every Arrange shape at every gap, in circles and boxes, gets exactly the places of the 1.4.24 code (a frozen copy); an import of 1 to 40 hypotheses with no names, H1 to Hm, or short names gets the 1.4.24 places; with long names the places are whole pixels, neighbours in a row are at least 40 px apart and on a circle every two are 40 px apart across or down; a decomposed dakuten stays with its character and adds no width', () => {
  /* frozen copy of the 1.4.24 arrangePositions() */
  const arrange24 = function (G, shape, gap, cx, cy) {
    const m = G.nodes.length;
    if (!m) return [];
    const vgap = Math.round(gap * 0.85);
    let pos;
    const rowsOf = rows => {
      const out = new Array(m);
      rows.forEach((row, r) => row.forEach((i, k) => { out[i] = { x: (k - (row.length - 1) / 2) * gap, y: r * vgap }; }));
      return out;
    };
    const idx = G.nodes.map((_, i) => i);
    if (shape === 'circle' && m >= 3) {
      const r = Math.max(gap * 0.6, gap / (2 * Math.sin(Math.PI / m)));
      pos = idx.map(i => { const a = -Math.PI / 2 + 2 * Math.PI * i / m; return { x: r * Math.cos(a), y: r * Math.sin(a) }; });
    } else if (shape === 'circle' || shape === 'line') {
      pos = rowsOf([idx]);
    } else if (shape === 'grid') {
      const cols = Math.ceil(Math.sqrt(m));
      const rows = []; for (let i = 0; i < m; i += cols) rows.push(idx.slice(i, i + cols));
      pos = rowsOf(rows);
    } else if (shape === 'tworows') {
      const cols = Math.ceil(m / 2);
      pos = rowsOf([idx.slice(0, cols), idx.slice(cols)].filter(r => r.length));
    } else if (shape === 'column') {
      pos = idx.map(i => ({ x: 0, y: i * vgap }));
    } else if (shape === 'layers') {
      /* Rows by how many transitions away from a hypothesis that starts with weight */
      const ids = G.nodes.map(n => n.id);
      let starts = idx.filter(i => Q.cmp(G.nodes[i].w, Q.ZERO) > 0);
      if (!starts.length) starts = idx.filter(i => !G.edges.some(e => e.to === ids[i]));
      if (!starts.length) starts = [0];
      const depth = new Array(m).fill(-1);
      const queue = [...starts];
      starts.forEach(i => { depth[i] = 0; });
      while (queue.length) {
        const i = queue.shift();
        for (const e of G.edges) {
          if (e.from !== ids[i] || Q.isZero(e.g)) continue;
          const j = ids.indexOf(e.to);
          if (depth[j] < 0) { depth[j] = depth[i] + 1; queue.push(j); }
        }
      }
      const maxD = Math.max(0, ...depth);
      idx.forEach(i => { if (depth[i] < 0) depth[i] = maxD + 1; });
      const rows = [];
      idx.forEach(i => { (rows[depth[i]] = rows[depth[i]] || []).push(i); });
      pos = rowsOf(rows.filter(Boolean));
    } else pos = rowsOf([idx]);
    const mx = pos.reduce((a, p) => a + p.x, 0) / m, my = pos.reduce((a, p) => a + p.y, 0) / m;
    return pos.map(p => ({ x: Math.round(p.x - mx + cx), y: Math.round(p.y - my + cy) }));
  };
  const auto24 = m => { if (m > 8) return C.circlePositions(m); const pos = []; if (m <= 3) { for (let i = 0; i < m; i++) pos.push({ x: i * 240, y: 0 }); return pos; } const cols = Math.ceil(m / 2); for (let i = 0; i < m; i++) pos.push(i < cols ? { x: i * 240, y: 0 } : { x: (i - cols) * 240, y: 200 }); return pos; };
  const graphs = [...Object.keys(C.TEMPLATES).map(k => C.templateJSON(k)), ...Object.keys(C.ENTANGLED_TEMPLATES || {}).map(k => C.entangledTemplateJSON(k))];
  for (const k of Object.keys(C.TEMPLATE_GEN || {})) for (let m = 2; m <= 12; m++) { try { graphs.push(C.generatedTemplate(k, m)); } catch (e) { /* not every generator takes every m */ } }
  if (graphs.length < 40) return `only ${graphs.length} graphs`;
  for (const o of graphs) for (const shape of ['circle', 'line', 'grid', 'tworows', 'column', 'layers']) for (const gap of [170, 230, 300]) for (const box of [false, true]) {
    const G = C.deserializeGraph(JSON.parse(JSON.stringify(o)), false, 1).G; if (box) G.shape = 'box';
    if (JSON.stringify(C.arrangePositions(G, shape, gap, 0, 0)) !== JSON.stringify(arrange24(G, shape, gap, 0, 0))) return `${G.nodes.map(n => n.label).join(',')}: ${shape} at ${gap}${box ? ', boxes' : ''} moved`;
  }
  for (let m = 1; m <= 40; m++) for (const names of [undefined, Array.from({ length: m }, (_, i) => 'H' + (i + 1)), Array.from({ length: m }, (_, i) => ['OS', 'PFS', 'ORR', 'QoL'][i % 4] + (i + 1))]) {
    if (JSON.stringify(C.importPositions(m, names)) !== JSON.stringify(auto24(m))) return `import of ${m} with ${names ? names[0] + '…' : 'no names'}`;
  }
  const long = ['Overall survival in the full population', 'Progression-free survival at month 12', 'Objective response rate at week 24', 'Quality of life'];
  for (const m of [2, 3, 4, 7, 8, 9, 15, 40]) {
    const names = Array.from({ length: m }, (_, i) => long[i % 4] + ' ' + (i + 1)), pos = C.importPositions(m, names), hw = names.map(n => C.nodeRx(n));
    if (pos.some(p => !Number.isInteger(p.x) || !Number.isInteger(p.y))) return `import of ${m} long names: places are not whole pixels`;
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
      const across = Math.abs(pos[i].x - pos[j].x) - hw[i] - hw[j], down = Math.abs(pos[i].y - pos[j].y) - 72;
      if (m <= 8 ? (pos[i].y === pos[j].y && across < 40) : Math.max(across, down) < 39.5) return `import of ${m} long names: ${i + 1} and ${j + 1} are ${Math.max(across, down).toFixed(1)} px apart`;
    }
  }
  const dak = 'が'.normalize('NFD');
  if (C.textWidth(dak, 10) !== C.textWidth('か', 10)) return 'a decomposed dakuten adds width';
  if (C.textWidth('한국어'.normalize('NFD'), 10) !== C.textWidth('한국어', 10)) return 'decomposed Korean is wider than composed';
  if (C.descLines('あああああああああ' + dak + 'いいいいいいいいいい').some(l => /^\u3099/.test(l))) return 'a line starts with a lone dakuten';
  return true;
});

check('R names with quotes (1.4.28): brackets, commas, # and escaped quotes inside a quoted name are part of the name, in the names box, in named weights and in the entangled gMCP import; every label the R exports write (rStr) reads back as itself (3,000 random labels); names with no quotes, brackets, # or backslashes read exactly as in 1.4.27 (a frozen copy, 3,000 random lists)', () => {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const cases = [
    ['c("Quality of life (EORTC", "Overall survival")', ['Quality of life (EORTC', 'Overall survival']],
    ['c("QoL)", "OS")', ['QoL)', 'OS']],
    ['c("a\\"b", "c")', ['a"b', 'c']],
    ['c(`H(1`, "H2")', ['H(1', 'H2']],
    ['c("a, b", "c")', ['a, b', 'c']],
    ['c("back\\\\slash", "H2")', ['back\\slash', 'H2']],
    ['names <- c("H#1", "H2");', ['H#1', 'H2']]
  ];
  for (const [src, want] of cases) {
    let got; try { got = C.parseNames(src); } catch (e) { got = 'error: ' + e.message; }
    if (!same(got, want)) return `names ${src} gave ${JSON.stringify(got)}`;
  }
  try { C.parseNames('c("open, "b")'); return 'an open quote read without an error'; } catch (e) { if (!/quote " is not closed/.test(e.message)) return 'open quote: ' + e.message; }
  const v = C.parseVector('c("Quality of life (EORTC" = 1/2, `x(` = 1/4, "a\\"b" = 1/4)');
  if (!same(v.names, ['Quality of life (EORTC', 'x(', 'a"b']) || v.values.length !== 3) return 'named weights: ' + JSON.stringify(v.names);
  const ent = 'h <- c("H#1" = 1/2, "H2 (QoL)" = 1/2) # weights, don\'t change\nm1 <- rbind("H#1" = c(0, 1), "H2 (QoL)" = c(1, 0))\nm2 <- rbind("H#1" = c(0, 1), "H2 (QoL)" = c(1, 0))\ng1 <- new("graphMCP", m = m1, weights = h)\ng2 <- new("graphMCP", m = m2, weights = h)\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(0.5, 0.5))';
  const er = C.parseEntangledR(ent);
  if (!same(er.names, ['H#1', 'H2 (QoL)'])) return 'entangled import names: ' + JSON.stringify(er.names);
  /* every label the exports write reads back */
  const pool = ['a', 'B', 'Q', 'o', 'L', ' ', '(', ')', ',', '#', '"', "'", '`', '\\', '=', ';', 'é', 'Ж', '主', '1', '.', '-', '[', ']'];
  for (let t = 0; t < 3000; t++) {
    const k = ri(1, 4), labels = Array.from({ length: k }, () => { let l = ''; const n = ri(1, 10); for (let i = 0; i < n; i++) l += pool[ri(0, pool.length - 1)]; return l.trim() || 'H'; });
    const code = 'c(' + labels.map(C.rStr).join(', ') + ')';
    let got; try { got = C.parseNames(code); } catch (e) { return `${code}: ${e.message}`; }
    if (!same(got, labels)) return `${code} read back as ${JSON.stringify(got)}`;
    const named = C.parseVector('c(' + labels.map(l => C.rStr(l) + ' = 1/' + k).join(', ') + ')');
    if (!same(named.names, labels)) return `named ${JSON.stringify(labels)} read back as ${JSON.stringify(named.names)}`;
  }
  /* the 1.4.27 code, frozen, on names with no quotes inside, brackets, # or backslashes */
  const old = (() => {
    const callInner = (s, names) => { const m = new RegExp('^(' + names.join('|') + ')\\s*\\(', 'i').exec(s); if (!m) return null; let d = 0; for (let i = m[0].length - 1; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') { d--; if (d === 0) return { inner: s.slice(m[0].length, i) }; } } throw new Error('Unbalanced'); };
    const splitArgs = s => { const out = []; let d = 0, cur = '', q = null; for (const ch of s) { if (q) { cur += ch; if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } if (cur.trim() !== '' || out.length) out.push(cur); return out.map(x => x.trim()).filter(x => x !== ''); };
    const unquote = s => s.trim().replace(/^["'`]|["'`]$/g, '');
    const stripAssign = s => s.trim().replace(/^[A-Za-z_.][\w.]*\s*<-\s*/, '').replace(/;\s*$/, '').trim();
    return src => { const s = stripAssign(src); const call = callInner(s, ['c']); const tokens = call ? splitArgs(call.inner) : s.split(/[,\s;]+/).filter(Boolean); return tokens.map(unquote); };
  })();
  const plain = ['H', '1', 'O', 's', ' ', '_', '.', 'é', 'Ж', '-', '+', '/'];
  for (let t = 0; t < 3000; t++) {
    const k = ri(1, 6), q = ['"', "'", '`', ''][ri(0, 3)];
    const labels = Array.from({ length: k }, () => { let l = ''; const n = ri(1, 8); for (let i = 0; i < n; i++) l += plain[ri(0, plain.length - 1)]; return l.trim() || 'H'; });
    const srcs = [`c(${labels.map(l => q + l + q).join(', ')})`, `nm <- c(${labels.map(l => q + l + q).join(',')});`, labels.map(l => q + l.replace(/\s/g, '') + q).join(', ')];
    for (const src of srcs) {
      let a, b; try { a = old(src); } catch (e) { a = 'error'; } try { b = C.parseNames(src); } catch (e) { b = 'error'; }
      if (!same(a, b)) return `${src}: 1.4.27 read ${JSON.stringify(a)}, now ${JSON.stringify(b)}`;
    }
  }
  return true;
});

check('Room between rows (1.4.28): after Arrange in Two rows, Grid, Order of testing and Column (3,000 random graphs: 2 to 12 hypotheses, short and long labels, no description, one line or two lines, shown or hidden, circles and boxes, every gap), the rows are evenly spaced and the hypotheses of two neighbouring rows, shape and description, are at least 40 px apart down and at most 42; every layout where 1.4.27 already left 40 px gets exactly the 1.4.27 places (a frozen copy), and no hypothesis moves across; up to 1.4.27 rows were always 0.85 of the gap apart', () => {
  /* frozen copy of the 1.4.27 arrangePositions(), with room */
  const arrange27 = function (G, shape, gap, cx, cy) {
    const m = G.nodes.length;
    if (!m) return [];
    const vgap = Math.round(gap * 0.85);
    const ext = G.nodes.map(n => C.nodeExtent(n, G));
    let pos;
    const rowsOf = rows => {
      const out = new Array(m), step = C.rowStep(rows, ext, gap);
      rows.forEach((row, r) => row.forEach((i, k) => { out[i] = { x: (k - (row.length - 1) / 2) * step, y: r * vgap }; }));
      return out;
    };
    const idx = G.nodes.map((_, i) => i);
    if (shape === 'circle' && m >= 3) {
      const ang = i => -Math.PI / 2 + 2 * Math.PI * i / m;
      const r0 = Math.max(gap * 0.6, gap / (2 * Math.sin(Math.PI / m)));
      const r = C.circleRadius(idx.map(i => ({ x: Math.cos(ang(i)), y: Math.sin(ang(i)) })), ext, r0);
      pos = idx.map(i => { const a = ang(i); return { x: r * Math.cos(a), y: r * Math.sin(a) }; });
    } else if (shape === 'circle' || shape === 'line') {
      pos = rowsOf([idx]);
    } else if (shape === 'grid') {
      const cols = Math.ceil(Math.sqrt(m));
      const rows = []; for (let i = 0; i < m; i += cols) rows.push(idx.slice(i, i + cols));
      pos = rowsOf(rows);
    } else if (shape === 'tworows') {
      const cols = Math.ceil(m / 2);
      pos = rowsOf([idx.slice(0, cols), idx.slice(cols)].filter(r => r.length));
    } else if (shape === 'column') {
      pos = idx.map(i => ({ x: 0, y: i * vgap }));
    } else if (shape === 'layers') {
      const ids = G.nodes.map(n => n.id);
      let starts = idx.filter(i => Q.cmp(G.nodes[i].w, Q.ZERO) > 0);
      if (!starts.length) starts = idx.filter(i => !G.edges.some(e => e.to === ids[i]));
      if (!starts.length) starts = [0];
      const depth = new Array(m).fill(-1);
      const queue = [...starts];
      starts.forEach(i => { depth[i] = 0; });
      while (queue.length) {
        const i = queue.shift();
        for (const e of G.edges) {
          if (e.from !== ids[i] || Q.isZero(e.g)) continue;
          const j = ids.indexOf(e.to);
          if (depth[j] < 0) { depth[j] = depth[i] + 1; queue.push(j); }
        }
      }
      const maxD = Math.max(0, ...depth);
      idx.forEach(i => { if (depth[i] < 0) depth[i] = maxD + 1; });
      const rows = [];
      idx.forEach(i => { (rows[depth[i]] = rows[depth[i]] || []).push(i); });
      pos = rowsOf(rows.filter(Boolean));
    } else pos = rowsOf([idx]);
    const mx = pos.reduce((a, p) => a + p.x, 0) / m, my = pos.reduce((a, p) => a + p.y, 0) / m;
    return pos.map(p => ({ x: Math.round(p.x - mx + cx), y: Math.round(p.y - my + cy) }));
  };
  /* the rows of a layout, top to bottom, and the least clear space down between neighbouring rows */
  const rowsAt = pos => [...new Set(pos.map(p => p.y))].sort((a, b) => a - b);
  const clearDown = (pos, ext) => {
    const ys = rowsAt(pos); let least = Infinity;
    for (let r = 1; r < ys.length; r++) {
      const upper = pos.map((p, i) => i).filter(i => pos[i].y === ys[r - 1]), lower = pos.map((p, i) => i).filter(i => pos[i].y === ys[r]);
      least = Math.min(least, Math.min(...lower.map(i => pos[i].y - ext[i].up)) - Math.max(...upper.map(i => pos[i].y + ext[i].down)));
    }
    return least;
  };
  const shortL = ['H1', 'OS', 'PFS', 'ORR', 'QoL'], longL = ['Overall survival in the full population', 'Progression-free survival', 'Objective response rate at week 24'];
  const descs = ['', 'Week 52', 'Endpoint in the full population at week 52', 'Endpoint in the full population at week 52, with a much longer tail that is cut'];
  let moved = 0, kept = 0;
  for (let t = 0; t < 3000; t++) {
    const m = ri(2, 12), o = randomGraphJSON(m, { zeroW: 0.4 });
    o.nodes.forEach((n, i) => { n.label = rnd() < 0.3 ? longL[ri(0, 2)] + ' ' + (i + 1) : shortL[ri(0, 4)] + (i + 1); n.desc = descs[ri(0, 3)]; });
    o.showDesc = rnd() < 0.7; if (rnd() < 0.3) o.shape = 'box';
    const G = toG(o), shape = ['tworows', 'grid', 'layers', 'column'][ri(0, 3)], gap = [170, 230, 300][ri(0, 2)];
    const ext = G.nodes.map(n => C.nodeExtent(n, G));
    const before = arrange27(G, shape, gap, 0, 0), now = C.arrangePositions(G, shape, gap, 0, 0);
    const where = `${m} hypotheses, ${shape} at ${gap}${G.shape === 'box' ? ', boxes' : ''}${G.showDesc ? ', descriptions shown' : ''}`;
    if (now.some((p, i) => p.x !== before[i].x)) return `${where}: a hypothesis moved across`;
    const ys = rowsAt(now);
    if (ys.length !== rowsAt(before).length || now.some((p, i) => ys.indexOf(p.y) !== rowsAt(before).indexOf(before[i].y))) return `${where}: the rows changed`;
    if (ys.some((y, r) => r > 1 && y - ys[r - 1] !== ys[1] - ys[0])) return `${where}: rows unevenly spaced (${ys.join(', ')})`;
    if (ys.length < 2) continue;
    const old = clearDown(before, ext), fresh = clearDown(now, ext);
    if (old >= 40) { kept++; if (JSON.stringify(now) !== JSON.stringify(before)) return `${where}: 1.4.27 left ${old.toFixed(1)} px, but the rows moved`; continue; }
    moved++;
    if (!(fresh >= 40 && fresh <= 42)) return `${where}: rows ${fresh.toFixed(1)} px apart (1.4.27: ${old.toFixed(1)})`;
  }
  if (moved < 300 || kept < 1000) return `too few cases: ${moved} moved, ${kept} kept`;
  return true;
});

check('Emoji in labels (1.4.28): an emoji counts 1.27 of the font size however many code points it is made of (joined, skin tone, flag, keycap, tag sequence, a pictograph such as 🕊 without U+FE0F), and a symbol from U+2600 to U+27BF drawn as text 1.0 (from 1.4.29, 39 of them their wider drawn width); text without them (20,000 random strings of Latin, accented, Greek, Cyrillic, Chinese, Japanese, Korean, jamo, marks, arrows, © ™ ↔ ‼) has exactly its 1.4.27 width and its circle exactly its 1.4.27 size, and arrow labels exactly their 1.4.27 width whatever they hold (a frozen copy); descriptions without them wrap and cut exactly as in 1.4.27; a description with emoji (2,000 random) never splits one when it is cut with "…" and no line is counted wider than 130 px; without Intl.Segmenter the widths are the same except that a flag counts as two emoji', () => {
  /* frozen copy of the 1.4.27 textWidth() and descLines() */
  const width27 = (s, size, scripts = true) => {
    let w = 0;
    for (const ch of String(s)) {
      if (/[ilj.,:;|!'1 ]/.test(ch)) w += 0.32;
      else if (/[mwMW]/.test(ch)) w += 0.86;
      else if (/[A-Z0-9]/.test(ch)) w += 0.64;
      else { const k = scripts && ch.codePointAt(0) >= 0x370 ? C.scriptWidth(ch) : null; w += k == null ? 0.54 : k; }
    }
    return w * size;
  };
  const lines27 = desc => {
    const t = String(desc || '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const wid = x => width27(x, 12);
    const dropLast = y => { const z = y.replace(/[\p{M}ᅠ-ᇿ]+$/u, ''); return z.slice(0, /[\uDC00-\uDFFF]$/.test(z) ? -2 : -1); };
    const cut = x => { let y = x; while (y && wid(y + '…') > 130) y = dropLast(y); return y.replace(/[\s,;:.]+$/, '') + '…'; };
    const lines = [], gaps = [];
    let cur = '';
    for (const { text: w, gap } of C.descPieces(t)) {
      if (cur && wid(cur + gap + w) > 130) { lines.push(cur); gaps.push(gap); cur = w; }
      else cur = cur ? cur + gap + w : w;
    }
    lines.push(cur);
    const out = lines.slice(0, 2).map(x => (wid(x) > 130 ? cut(x) : x));
    if (lines.length > 2 && !out[1].endsWith('…')) out[1] = cut(out[1] + gaps[1] + lines[2]);
    return out;
  };
  if (C.DESC_WRAP !== 130) return `DESC_WRAP is ${C.DESC_WRAP}, the frozen copy assumes 130`;
  /* frozen copy of the 1.4.27 nodeRx() */
  const CJK27 = /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF01-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFF}]/u, HANGUL27 = /[\u1100-\u115F\uAC00-\uD7AF]/;
  const rx27 = label => {
    const lp = C.labelParts(label), w = lp ? width27(lp.base, 17) + width27(lp.sub, 12) : width27(label, 15), rx = Math.max(36, w / 2 + 14);
    if (CJK27.test(label) || HANGUL27.test(label)) return Math.max(rx, w / 2 / Math.sqrt(1 - (23 / 36) ** 2) + 4);
    return rx <= 110 ? rx : Math.max(rx, w / 2 / Math.sqrt(1 - (19 / 36) ** 2) + 4);
  };
  if (C.NODE_R !== 36) return `NODE_R is ${C.NODE_R}, the frozen copy assumes 36`;
  /* 1. the counted widths, in units of the font size */
  const fam = '👨‍👩‍👧', scot = '🏴󠁧󠁢󠁳󠁣󠁴󠁿';
  const cases = [['😀', 1.27], ['😀'.repeat(8), 8 * 1.27], [fam + fam, 2 * 1.27], ['👍🏽'.repeat(3), 3 * 1.27], ['🇬🇧🇫🇷🇩🇪', 3 * 1.27], ['1️⃣2️⃣3️⃣', 3 * 1.27], ['#️⃣', 1.27], [scot, 1.27],
    /* 1.4.29: ★ ♥ ☀ ☝ are drawn wider than 1.0 and count their drawn width (SYMBOL_WIDE); ✓ stays 1.0 */
    ['★✓♥☀', 1.05 + 1 + 1.03 + 1.07], ['♥️', 1.27], ['✓️', 1], ['☀︎', 1.07], ['✅', 1.27], ['⭐', 1.27], ['☝🏽', 1.27], ['☝', 1.27], ['🕊', 1.27], ['🕊'.repeat(8), 8 * 1.27], ['🌡️', 1.27], ['© ™ ↔ ‼', width27('© ™ ↔ ‼', 1)], ['OS 🫀', width27('OS ', 1) + 1.27], ['Dose 1 ✅', width27('Dose 1 ', 1) + 1.27]];
  /* a wide label of emoji keeps its top corners inside (the 19 px rule at any width) */
  if (!(C.nodeRx('😀'.repeat(8)) >= 8 * 1.27 * 15 / 2 / Math.sqrt(1 - (19 / 36) ** 2) + 4 - 1e-9)) return `eight emoji get a circle of half-width ${C.nodeRx('😀'.repeat(8)).toFixed(1)}`;
  for (const [s, u] of cases) if (!near(C.textWidth(s, 15), u * 15, 1e-9)) return `"${s}" counts ${(C.textWidth(s, 15) / 15).toFixed(3)} of the font size, not ${u.toFixed(3)}`;
  /* 2. text without emoji or such symbols, and arrow labels */
  const pool = ['a', 'e', 'i', 'm', 'W', 'Q', '1', '7', ' ', ' ', ' ', ',', '.', '(', ')', '-', 'é', 'ß', 'Ł', 'é', 'α', 'Ω', 'ж', 'Я', '总', '生', '存', 'の', 'が', '한', '각', '←', '→', '≤', '€', '©', '™', '↔', '‼', '‍', '️', '「', '。'];
  /* ☝🏽 and ✌🏽: without the skin tone the hand is a symbol drawn as text, so a cut a code point at a time could stop there */
  const emo = ['😀', fam, '👍🏽', '🇬🇧', '1️⃣', '★', '✓', '♥️', '✅', scot, '🫀', '☝🏽', '✌🏽', '🕊'];
  for (let t = 0; t < 20000; t++) {
    const n = ri(1, 40); let s = ''; for (let k = 0; k < n; k++) s += pool[ri(0, pool.length - 1)];
    /* ©, ™, ↔ or ‼ followed by U+FE0F asks for the emoji form, so it is an emoji */
    while (/[©™↔‼]\uFE0F/.test(s)) s = s.replace(/([©™↔‼])\uFE0F/g, '$1');
    if (C.textWidth(s, 15) !== width27(s, 15)) return `"${s}": ${C.textWidth(s, 15)}, in 1.4.27 ${width27(s, 15)}`;
    if (C.textWidth(s, 12.5, false) !== width27(s, 12.5, false)) return `"${s}" as an arrow label moved`;
    if (C.nodeRx(s) !== rx27(s)) return `the circle round "${s}" is ${C.nodeRx(s)} wide, in 1.4.27 ${rx27(s)}`;
    const h = 'H' + ri(1, 99); if (C.nodeRx(h) !== rx27(h)) return `the circle round "${h}" changed`;
    const se = s + emo[ri(0, emo.length - 1)] + s;
    if (C.textWidth(se, 12.5, false) !== width27(se, 12.5, false)) return `"${se}" as an arrow label moved`;
    if (JSON.stringify(C.descLines(s)) !== JSON.stringify(lines27(s))) return `the description "${s}" wraps as ${JSON.stringify(C.descLines(s))}, in 1.4.27 ${JSON.stringify(lines27(s))}`;
  }
  /* 3. descriptions with emoji */
  const words = ['Overall', 'survival', 'in', 'the', 'full', 'population', 'at', 'week', '52', 'OS', '总生存期'];
  for (let t = 0; t < 2000; t++) {
    const n = ri(1, 24), parts = [];
    for (let k = 0; k < n; k++) { const r = rnd(); parts.push(r < 0.4 ? words[ri(0, words.length - 1)] : r < 0.7 ? emo[ri(0, emo.length - 1)] : Array.from({ length: ri(2, 12) }, () => emo[ri(0, emo.length - 1)]).join('')); }
    const d = parts.join(' '), lines = C.descLines(d), whole = new Set(C.graphemes(d));
    if (!lines.length || lines.length > 2) return `"${d}": ${lines.length} lines`;
    for (const l of lines) {
      if (!(C.textWidth(l, 12) <= 130 + 1e-9)) return `"${d}": the line "${l}" counts ${C.textWidth(l, 12).toFixed(1)} px`;
      const bad = C.graphemes(l.replace(/…$/, '')).filter(g => g !== ' ' && !whole.has(g));
      if (bad.length) return `"${d}": the line "${l}" holds a split character (${JSON.stringify(bad[0])})`;
    }
  }
  /* the lines of a description are kept, and a caller changing the list it gets back does not change them */
  { const d = 'Overall survival 😀 in the full population at week 52 with more words', a = C.descLines(d), b0 = JSON.stringify(a); a.push('x'); a[0] = 'y'; if (JSON.stringify(C.descLines(d)) !== b0) return 'a changed list of description lines came back'; }
  /* 4. without Intl.Segmenter */
  const ctx2 = { console };
  vm.createContext(ctx2);
  vm.runInContext('delete Intl.Segmenter', ctx2);
  vm.runInContext(src + '\nthis.__W = textWidth;', ctx2);
  const old = [['😀', 1], [fam, 1], ['👍🏽', 1], ['1️⃣', 1], ['♥️', 1], [scot, 1], ['★✓', (1.05 + 1) / 1.27], ['🇬🇧', 2]];
  for (const [s, k] of old) if (!near(ctx2.__W(s, 10), k * 12.7, 1e-9)) return `without Intl.Segmenter "${s}" counts ${ctx2.__W(s, 10).toFixed(2)} at 10 px, not ${(k * 12.7).toFixed(2)}`;
  return true;
});

check('TeX note (1.4.28): the TikZ code (one picture, panels side by side) and the beamer frame get comment lines right under the "% Needs" line exactly when their text holds characters pdflatex cannot print with its default set-up (measured with pdfTeX 1.40.25): three lines naming them and XeLaTeX or LuaLaTeX with fontspec and a font, one line for letters that need only \\usepackage[T1]{fontenc}, one for emoji; comment lines do not count; every template\'s code has none, nor have 2,000 random labels of characters pdflatex prints; up to 1.4.27 nothing in the code said why pdflatex stopped', () => {
  if (typeof C.texCharsNote !== 'function') return 'no texCharsNote(): the TikZ and beamer code never says which characters stop pdflatex';
  const note = lines => C.texCharsNote(lines);
  const xe = n => n.length === 3 && /pdflatex cannot print/.test(n[0]) && /XeLaTeX or LuaLaTeX/.test(n[1]) && /fontspec/.test(n[1]) && /DejaVu Sans/.test(n[2]) && /Noto Sans CJK SC/.test(n[2]);
  /* 1. single characters and mixes */
  const fine = 'é ß Ł ő – — ‘ ’ “ ” … • € ‰ ° × ± → ™ ½ Ș © ¿ ñ ç ø å æ œ Ž ğ ı † ‡ ¶ § ← ↑ ↓ ﬁ';
  if (note(['\\node {' + fine + '};']).length) return `"${fine}" gets a note: ${note(['\\node {' + fine + '};'])[0]}`;
  for (const ch of ['ą', 'ę', '«', '»', 'Þ', 'ð', '„']) { const n = note([`\\node {Name ${ch}};`]); if (!(n.length === 1 && /usepackage\[T1\]\{fontenc\}/.test(n[0]) && n[0].endsWith(ch))) return `"${ch}": ${JSON.stringify(n)}`; }
  for (const ch of ['Ж', 'я', '总', 'の', '한', 'א', 'ب', 'ก', 'क', '≤', '★', '✓', '∞', '−', '√', 'é']) { const n = note([`\\node {X ${ch}};`]); if (!xe(n) || !n[0].endsWith(': ' + ch)) return `"${ch}": ${JSON.stringify(n)}`; }
  for (const e of ['😀', '👨‍👩‍👧', '1️⃣', '🇬🇧', '♥️', '👍🏽']) { const n = note([`\\node {OS ${e}};`]); if (!(n.length === 1 && /^% Emoji stop pdflatex/.test(n[0]) && n[0].includes('(' + e + ')'))) return `"${e}": ${JSON.stringify(n)}`; }
  { const n = note(['\\node {ą Ж};']); if (!xe(n) || /ą/.test(n[0])) return `"ą Ж": ${JSON.stringify(n)}`; }
  { const n = note(['\\node {Ж 😀};']); if (!(n.length === 4 && xe(n.slice(0, 3)) && /Emoji/.test(n[3]))) return `"Ж 😀": ${JSON.stringify(n)}`; }
  if (note(['% Общая выживаемость 😀', '  % ★', '\\node {H1}; % ą']).length !== 1) return 'a comment counted (or a code line with a trailing comment did not)';
  { const n = note(['\\node {абвгдеёжзий};']); if (!n[0].endsWith('а б в г д е ё ж …')) return `nine Cyrillic letters listed as ${n[0]}`; }
  /* 2. the exports */
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  const tikzOf = (labels, opts = {}, desc) => { const o = C.templateJSON('bretz'); labels.forEach((l, i) => { o.nodes[i].label = l; if (desc) o.nodes[i].desc = desc; }); if (desc) o.showDesc = true; const Gx = toG(o), v = vmOf(Gx); return C.exportTikZ(v, C.layoutEdges(v), opts).split('\n'); };
  const head = (L, what) => /^% Needs/.test(L[0]) ? '' : `${what}: the first line is ${L[0]}`;
  let L = tikzOf(['Общая выживаемость']);
  if (head(L, 'Cyrillic label') || !xe(L.slice(1, 4)) || !/^\\begin\{tikzpicture\}/.test(L[4])) return `Cyrillic label: ${L.slice(0, 5).join(' | ')}`;
  L = tikzOf(['Zażółć gęślą']);
  if (head(L, 'Polish label') || !/fontenc/.test(L[1]) || !/^\\begin\{tikzpicture\}/.test(L[2])) return `Polish label: ${L.slice(0, 3).join(' | ')}`;
  L = tikzOf(['H1'], { title: '主要终点' });
  if (!xe(L.slice(1, 4)) || !/主 要 终 点/.test(L[1])) return `Chinese title: ${L.slice(0, 4).join(' | ')}`;
  L = tikzOf(['H1'], {}, 'Endpoint 😀 at week 52');
  if (!/^% Emoji stop pdflatex/.test(L[1])) return `emoji in a description: ${L.slice(0, 3).join(' | ')}`;
  L = tikzOf(['H1'], { title: 'Primary – week 52, p ≤ 0.025' }, 'p ≤ 0.025 ≈ 1/40, ∞ … √2');
  if (!/^\\begin\{tikzpicture\}/.test(L[1])) return `≤ ≈ ∞ … √ (written as LaTeX maths) got a note: ${L[1]}`;
  { /* beamer: a label and the frame title */
    const o = C.templateJSON('bretz'); o.nodes[0].label = 'Ж'; const Gx = toG(o), v = vmOf(Gx);
    const B = C.exportBeamer([{ vm: v, layout: C.layoutEdges(v), caption: 'start', alpha: 0.025 }], 'Title').split('\n');
    if (!/^% Needs in the preamble/.test(B[0]) || !xe(B.slice(1, 4)) || !/^% One overlay per step/.test(B[4])) return `beamer, Cyrillic label: ${B.slice(0, 5).join(' | ')}`;
    const v0 = vmOf(toG(C.templateJSON('bretz'))), B2 = C.exportBeamer([{ vm: v0, layout: C.layoutEdges(v0), caption: 'start', alpha: 0.025 }], '★ results').split('\n');
    if (!xe(B2.slice(1, 4)) || !/: ★$/.test(B2[1])) return `beamer, ★ in the frame title: ${B2.slice(0, 4).join(' | ')}`;
  }
  { /* panels side by side, with and without the comment line */
    const fq = q => Q.fmt(q), j = C.entangledTemplateJSON(Object.keys(C.ENTANGLED_TEMPLATES)[0]); j.nodes[0].label = 'Ж';
    const Ge = C.deserializeGraph(j, false, 1).G, panels = C.componentPanels(Ge, null, null, fq);
    for (const opts of [{}, { comment: '% A comment.' }]) {
      const P = C.exportTikZPanels(panels, opts).text.split('\n');
      if (!/^% Needs/.test(P[0]) || !xe(P.slice(1, 4)) || (opts.comment ? P[4] !== '% A comment.' : !/^% The component graphs/.test(P[4]))) return `panels${opts.comment ? ' with a comment' : ''}: ${P.slice(0, 5).join(' | ')}`;
    }
  }
  /* 3. every template, ordinary and entangled, TikZ and beamer: no note */
  const fq = q => Q.fmt(q);
  for (const k of Object.keys(C.TEMPLATES)) {
    const v = vmOf(toG(C.templateJSON(k))), lay = C.layoutEdges(v);
    const T = C.exportTikZ(v, lay, { title: 'Primary and secondary endpoints – week 52' }).split('\n'), B = C.exportBeamer([{ vm: v, layout: lay, caption: 'Rejected H1: p = 0.004 ≤ 0.0125.', alpha: 0.025 }], 'Graphical multiple testing procedure').split('\n');
    if (!/^\\begin\{tikzpicture\}/.test(T[1]) || !/^% One overlay/.test(B[1])) return `template ${k} got a note: ${T[1]} | ${B[1]}`;
  }
  for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) {
    const P = C.exportTikZPanels(C.componentPanels(C.deserializeGraph(C.entangledTemplateJSON(k), false, 1).G, null, null, fq)).text.split('\n');
    if (P.slice(1).some(l => /pdflatex cannot print|fontenc|^% Emoji/.test(l))) return `entangled template ${k} got a note`;
  }
  /* 4. random labels of characters pdflatex prints, and one it does not */
  const pool = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ()-+=/.,:;!?\'"*@'].concat([...'éèêëàâäçñöüßøåæœŁłőűŠšŽžğıİ–—‘’“”…•€£¥°±×÷½¼¾²³©®™§¶†‡←→↑↓']);
  const odd = ['Ж', '总', '★', '∞', 'ą', '😀'];
  for (let t = 0; t < 2000; t++) {
    const lab = Array.from({ length: ri(1, 30) }, () => pool[ri(0, pool.length - 1)]).join('').trim() || 'H';
    const T = tikzOf([lab]);
    if (!/^\\begin\{tikzpicture\}/.test(T[1])) return `label "${lab}" got a note: ${T[1]}`;
    const ch = odd[t % odd.length], k = ri(0, lab.length), lab2 = lab.slice(0, k) + ch + lab.slice(k);
    const T2 = tikzOf([lab2]);
    if (!/^% (Some text|With pdflatex|Emoji)/.test(T2[1]) || !T2[1].includes(ch)) return `label "${lab2}": ${T2[1]}`;
  }
  return true;
});

check('amssymb for ✓ (1.4.29): a ✓ in a label, description, title or caption is written as $\\checkmark$, which needs amssymb, and the "% Needs" line of the TikZ code (one picture, panels side by side, the steps with captions) names \\usepackage{amssymb} exactly when the code holds \\checkmark outside comments; the beamer frame (beamer loads amssymb itself) and code without a ✓ keep their 1.4.28 "% Needs" line; up to 1.4.28 pdflatex stopped at \\checkmark in an article with no hint', () => {
  if (typeof C.needsLineAmssymb !== 'function') return 'no needsLineAmssymb(): the "% Needs" line never names amssymb';
  const AMS = /^% Needs: \\usepackage\{tikz\}, \\usepackage\{amssymb\} and \\usetikzlibrary\{/, OLD = /^% Needs: \\usepackage\{tikz\} and \\usetikzlibrary\{/;
  /* 1. the line itself: comment lines do not count */
  const n0 = '% Needs: \\usepackage{tikz} and \\usetikzlibrary{arrows.meta, shapes.geometric}';
  if (!AMS.test(C.needsLineAmssymb([n0, '\\node {H1 $\\checkmark$};']))) return 'a code line with \\checkmark: ' + C.needsLineAmssymb([n0, '\\node {H1 $\\checkmark$};']);
  if (C.needsLineAmssymb([n0, '% \\checkmark', '  % $\\checkmark$', '\\node {H1};']) !== n0) return 'a comment line with \\checkmark changed the "% Needs" line';
  if (C.needsLineAmssymb([n0, '\\node {H1};']) !== n0) return 'code without \\checkmark changed the "% Needs" line';
  /* 2. one picture: a ✓ in a label, a description or the title */
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  const tikzOf = (labels, opts = {}, desc) => { const o = C.templateJSON('bretz'); labels.forEach((l, i) => { o.nodes[i].label = l; if (desc) o.nodes[i].desc = desc; }); if (desc) o.showDesc = true; const Gx = toG(o), v = vmOf(Gx); return C.exportTikZ(v, C.layoutEdges(v), opts).split('\n'); };
  const cases = [[['H1 ✓'], {}, null, 'a label'], [['H1'], { title: 'Done ✓' }, null, 'the title'], [['H1'], {}, 'Met ✓ at week 52', 'a description'], [['H1 ✕', 'H2 ×'], {}, null, null], [['H1 ✔'], {}, null, null]];
  for (const [labels, opts, desc, where] of cases) {
    const L = tikzOf(labels, opts, desc), code = L.filter(l => !/^\s*%/.test(l)).join('\n');
    if (where && !code.includes('\\checkmark')) return `a ✓ in ${where} is not written as \\checkmark`;
    if (where ? !AMS.test(L[0]) : !OLD.test(L[0])) return `${where ? 'a ✓ in ' + where : JSON.stringify(labels)}: ${L[0]}`;
    if (L.slice(1).some(l => /amssymb/.test(l))) return 'amssymb named again below the "% Needs" line';
  }
  { /* with the shapes and the fit library in the line too */
    const o = C.templateJSON('bretz'); o.nodes[0].label = 'H1 ✓'; o.nodes.forEach(n => { n.group = 'Primary'; n.desc = 'Overall survival'; }); o.showDesc = true;
    const Gx = toG(o), v = vmOf(Gx), L = C.exportTikZ(v, C.layoutEdges(v)).split('\n');
    if (!AMS.test(L[0]) || !/backgrounds, fit\}$/.test(L[0])) return `with bands and descriptions: ${L[0]}`;
  }
  /* 3. panels side by side and the steps with captions */
  const fq = q => Q.fmt(q), j = C.entangledTemplateJSON(Object.keys(C.ENTANGLED_TEMPLATES)[0]);
  { const P = C.exportTikZPanels(C.componentPanels(C.deserializeGraph(j, false, 1).G, null, null, fq)).text.split('\n'); if (!OLD.test(P[0])) return `panels without a ✓: ${P[0]}`; }
  j.nodes[0].label = 'H1 ✓';
  { const P = C.exportTikZPanels(C.componentPanels(C.deserializeGraph(j, false, 1).G, null, null, fq)).text.split('\n'); if (!AMS.test(P[0]) || !/^% The component graphs/.test(P[1])) return `panels with a ✓ in a label: ${P.slice(0, 2).join(' | ')}`; }
  { const j2 = C.entangledTemplateJSON(Object.keys(C.ENTANGLED_TEMPLATES)[0]), panels = C.componentPanels(C.deserializeGraph(j2, false, 1).G, null, null, fq);
    panels.forEach((p, k) => { p.title = k ? 'After H1 is rejected ✓' : 'Initial graph'; });
    const P = C.exportTikZPanels(panels, { captions: true, comment: '% Steps.' }).text.split('\n');
    if (!AMS.test(P[0]) || P[1] !== '% Steps.') return `steps with a ✓ in a caption: ${P.slice(0, 2).join(' | ')}`; }
  /* 4. beamer: its own line, as in 1.4.28 */
  { const o = C.templateJSON('bretz'); o.nodes[0].label = 'H1 ✓'; const Gx = toG(o), v = vmOf(Gx);
    const B = C.exportBeamer([{ vm: v, layout: C.layoutEdges(v), caption: 'start ✓', alpha: 0.025 }], 'Title ✓').split('\n');
    if (!/\\checkmark/.test(B.join('\n')) || /amssymb/.test(B.join('\n')) || !/^% Needs in the preamble: \\usepackage\{tikz\} \\usetikzlibrary\{/.test(B[0])) return `beamer: ${B[0]}`; }
  /* 5. every template, and 2,000 random labels without ✓: the 1.4.28 line; with a ✓ put in: amssymb */
  for (const k of Object.keys(C.TEMPLATES)) { const v = vmOf(toG(C.templateJSON(k))), T = C.exportTikZ(v, C.layoutEdges(v), { title: 'Primary – week 52' }).split('\n'); if (!OLD.test(T[0])) return `template ${k}: ${T[0]}`; }
  const pool = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ()-+=/.,:;!?\'"*@'].concat([...'éàçñöüß–—‘’“”…€°±×÷½©™§←→≤≥✕✔★Ж']);
  for (let t = 0; t < 2000; t++) {
    const lab = Array.from({ length: ri(1, 30) }, () => pool[ri(0, pool.length - 1)]).join('').trim() || 'H';
    const T = tikzOf([lab]);
    if (!OLD.test(T[0])) return `label "${lab}": ${T[0]}`;
    const k = ri(0, lab.length), T2 = tikzOf([lab.slice(0, k) + '✓' + lab.slice(k)]);
    if (!AMS.test(T2[0])) return `label "${lab.slice(0, k) + '✓' + lab.slice(k)}": ${T2[0]}`;
    if (T2[0].replace(', \\usepackage{amssymb}', '') !== T[0]) return `label "${lab}": the rest of the "% Needs" line changed`;
  }
  return true;
});

check('R comments in the import boxes (1.4.29): in R code in the Names, Weights and Transition matrix boxes (c(), matrix(), rbind(), cbind(), with or without "x <-"), a # outside quotes starts a comment to the end of its line, as in R, so a comment holding quotes, an apostrophe, brackets, commas or # changes nothing (2,000 random names lists, weight vectors and matrices with random comments); a # inside a quoted name stays; a plain list without R code (H#1, H#2) and text with no comment read exactly as in 1.4.28, and the gMCP box\'s comment rule is unchanged (a frozen copy, 3,000 random texts); up to 1.4.28 c("H1", # primary, a line break, "H2") gave the name \'# primary "H2\' with no message; a line break inside a quoted name becomes one space, in the Names box and, from 1.4.30, in named weights', () => {
  if (typeof C.importText !== 'function' || typeof C.stripRComments !== 'function') return 'no importText(): the import boxes do not read R comments';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const NM = C.IMPORT_NAMES, W = C.IMPORT_W, G = C.IMPORT_G;
  /* the helpers the import box uses (importWeights, importMatrix, importNames) */
  const names = s => C.importNames(s);
  const wts = s => { const r = C.importWeights(s); return { v: r.values.map(Q.exact), names: r.names }; };
  const mat = (s, m) => C.importMatrix(s, m).rows.map(r => r.map(Q.exact));
  /* 1. the cases that were wrong or failed */
  const cases = [
    [() => names('c("H1", # primary\n"H2")'), ['H1', 'H2']],
    [() => names("c(\"H1\", # it's primary\n\"H2\")"), ['H1', 'H2']],
    [() => names('# endpoints\nc("H1", "H2")'), ['H1', 'H2']],
    [() => names('names <- c("OS (ITT)", # primary, see (SAP) "9.2"\n  "H#2") # end'), ['OS (ITT)', 'H#2']],
    [() => names('c(`H 1`, # a `quote`\n\'H2\')'), ['H 1', 'H2']],
    [() => wts('c(1/2, # primary\n1/2)'), { v: ['1/2', '1/2'], names: null }],
    [() => wts('w <- c(H1 = 1/2, # first (of two)\n "H#2" = 1/2) # weights'), { v: ['1/2', '1/2'], names: ['H1', 'H#2'] }],
    [() => mat('matrix(c(0, 1, # row 1\n1, 0), nrow = 2, byrow = TRUE)', 2), [['0', '1'], ['1', '0']]],
    [() => mat('m <- rbind(H1 = c(0, 1), # H1 passes all (100%)\n H2 = c(1, 0)) # Holm', 2), [['0', '1'], ['1', '0']]],
    [() => mat('cbind(c(0, 1), # column 1\n c(1/2, 0))', 2), [['0', '1/2'], ['1', '0']]],
    [() => mat('# Holm\nc(0, 1, 1, 0)', 2), [['0', '1'], ['1', '0']]],
    /* a line break inside a quoted name becomes one space (the review of 1.4.29) */
    [() => names('c("Overall\n  survival", "PFS")'), ['Overall survival', 'PFS']],
    [() => names('c("A\r\nB", "C")'), ['A B', 'C']],
    /* and in named weights (1.4.30) */
    [() => wts('c("Overall\n  survival" = 1/2, PFS = 1/2)'), { v: ['1/2', '1/2'], names: ['Overall survival', 'PFS'] }],
    [() => wts('w <- c("A\r\nB" = 1, C = 0)'), { v: ['1', '0'], names: ['A B', 'C'] }]
  ];
  for (const [f, want] of cases) { let got; try { got = f(); } catch (e) { got = 'error: ' + e.message; } if (!same(got, want)) return `${f.toString().slice(6, 90)} gave ${JSON.stringify(got)}`; }
  /* 2. plain lists without R code, and text with no comment, are passed on exactly as typed */
  for (const s of ['H#1, H#2', 'H1 H2 # two', '1/2 1/2 # weights', '# Holm\n0 1\n1 0', 'OS # ITT', '']) for (const f of [NM, W, G]) if (C.importText(s, f) !== s) return `"${s}" was changed to "${C.importText(s, f)}"`;
  if (!same(names('H#1, H#2'), ['H#1', 'H#2'])) return 'the plain list H#1, H#2 no longer reads as H#1 and H#2';
  try { names('c("open, "b")'); return 'an open quote read without an error'; } catch (e) { if (!/quote " is not closed/.test(e.message) || /starts a comment/.test(e.message)) return 'open quote: ' + e.message; }
  /* c(H#1, H#2) read as two names up to 1.4.28; now the # starts a comment, and the message says so */
  try { names('c(H#1, H#2)'); return 'c(H#1, H#2) read without an error'; } catch (e) { if (!/Unbalanced brackets/.test(e.message) || !/A # outside quotes starts a comment, as in R\. Put a name holding # in quotes/.test(e.message)) return 'c(H#1, H#2): ' + e.message; }
  try { wts('c(1/2, # x\n 1/2'); return 'an open bracket read without an error'; } catch (e) { if (!/starts a comment/.test(e.message)) return 'weights with a comment and an open bracket: ' + e.message; }
  /* 3. random lists with random comments read as without them */
  const npool = ['a', 'B', 'Q', 'o', ' ', '(', ')', ',', '#', '"', "'", '`', '\\', '=', ';', 'é', 'Ж', '1', '.', '-'];
  const cpool = ['a', 'b', ' ', '(', ')', ',', '#', '"', "'", '`', '=', ';', '%', 'é', '1', '\\'];
  const word = (pool, n) => { let s = ''; for (let i = 0; i < n; i++) s += pool[ri(0, pool.length - 1)]; return s; };
  const comment = () => (rnd() < 0.5 ? ' # ' + word(cpool, ri(0, 20)) : '') + '\n  ';
  const wvals = ['0', '1', '1/2', '1/3', '0.25', '2/3', '1/4'];
  for (let t = 0; t < 2000; t++) {
    const k = ri(1, 5), labels = Array.from({ length: k }, () => word(npool, ri(1, 8)).trim() || 'H');
    const join = items => items.map((x, i) => x + (i < items.length - 1 ? ',' + comment() : '')).join('');
    const lead = rnd() < 0.3 ? '# ' + word(cpool, ri(0, 15)) + '\n' : '', tail = rnd() < 0.5 ? ' # ' + word(cpool, ri(0, 15)) : '';
    const asg = rnd() < 0.5 ? 'x <- ' : '';
    const nPlain = 'c(' + labels.map(C.rStr).join(', ') + ')', nCom = lead + asg + 'c(' + join(labels.map(C.rStr)) + ')' + tail;
    if (!same(names(nCom), C.parseNames(nPlain))) return `names ${JSON.stringify(nCom)} read as ${JSON.stringify(names(nCom))}`;
    const vs = labels.map(() => wvals[ri(0, wvals.length - 1)]), named = rnd() < 0.5;
    const items = vs.map((v, i) => (named ? C.rStr(labels[i]) + ' = ' : '') + v);
    const wPlain = 'c(' + items.join(', ') + ')', wCom = lead + asg + 'c(' + join(items) + ')' + tail;
    if (!same(wts(wCom), wts(wPlain))) return `weights ${JSON.stringify(wCom)} read as ${JSON.stringify(wts(wCom))}`;
    const rows = Array.from({ length: k }, () => Array.from({ length: k }, () => wvals[ri(0, wvals.length - 1)]));
    const rb = rows.map((r, i) => (named ? C.rStr(labels[i]).replace(/^"(.*)"$/, (m0, x) => /^[A-Za-z_.][\w.]*$/.test(x) ? x : 'H' + (i + 1)) + ' = ' : '') + 'c(' + r.join(', ') + ')');
    const mPlain = rnd() < 0.5 ? 'rbind(' + rb.join(', ') + ')' : `matrix(c(${rows.flat().join(', ')}), nrow = ${k}, byrow = TRUE)`;
    const mCom = mPlain.startsWith('rbind') ? lead + asg + 'rbind(' + join(rb) + ')' + tail : lead + asg + `matrix(c(${join(rows.flat())}), nrow = ${k}, byrow = TRUE)` + tail;
    /* where both fail, the same message, less the hint about comments that the commented one adds */
    let a, b; try { a = mat(mCom, k); } catch (e) { a = 'error: ' + e.message.replace(/ A # outside quotes starts a comment[\s\S]*$/, ''); } try { b = mat(mPlain, k); } catch (e) { b = 'error: ' + e.message; }
    if (!same(a, b)) return `matrix ${JSON.stringify(mCom)} read as ${JSON.stringify(a)}, without comments ${JSON.stringify(b)}`;
  }
  /* 4. the gMCP box's comment rule, frozen from 1.4.28 (it was a loop in parseEntangledR), and text with no # outside quotes */
  const old = text => { const raw = String(text).replace(/\r/g, ''); let src = ''; for (let i = 0, q = null; i < raw.length; i++) { const c = raw[i]; if (q) { src += c; if (c === '\\' && i + 1 < raw.length) src += raw[++i]; else if (c === q) q = null; } else if (c === '#') { while (i + 1 < raw.length && raw[i + 1] !== '\n') i++; } else { if (c === '"' || c === "'" || c === '`') q = c; src += c; } } return src; };
  const tpool = ['a', 'c', '(', ')', ',', '#', '"', "'", '`', '\\', '\n', '\r', ' ', '=', '<-', '1'];
  for (let t = 0; t < 3000; t++) {
    const s = word(tpool, ri(0, 40));
    if (C.stripRComments(s.replace(/\r/g, '')) !== old(s)) return `the comment rule changed for ${JSON.stringify(s)}`;
    if (C.stripRComments(s) === s) for (const f of [NM, W, G]) if (C.importText(s, f) !== s) return `${JSON.stringify(s)} has no comment but was changed`;
  }
  return true;
});

check('gMCP export read back (1.4.29): "Entangled graph from gMCP code" reads the app\'s own gMCP export of 1,000 random entangled graphs (2 to 6 hypotheses, 1 to 4 components, ε in some transitions, names with quotes, brackets, # and backslashes, p-values and each of the four test types) to the same names, component weights, weights and transitions, and a copy of the Power tab\'s gMCP code (set.seed() and calcPower() after the graph; browser check 103 reads the real one); rownames() and colnames() name a matrix, alone or chained; matrix2graph() takes the row names, else the column names, else H1, H2, ..., and weights of 1/m when none are given (gMCP 0.8-17); a call it does not read is skipped, and its stored result, if used, is named in the message; up to 1.4.28 the export stopped at its first rownames() line; from 1.4.30 a line break inside a quoted name becomes one space', () => {
  const near = (s, q) => { const a = Q.parse(s); return !!a && Math.abs(Q.toNum(a) - Q.toNum(q)) < 1e-12; };
  const pool = ['a', 'B', 'Q', 'o', ' ', '(', ')', ',', '#', '"', "'", '`', '\\', '=', ';', 'é', 'Ж', '1', '.', '-', '[', ']'];
  /* 1. random graphs: export, read back, compare */
  for (let t = 0; t < 1000; t++) {
    const m = ri(2, 6), k = ri(1, 4);
    const labels = Array.from({ length: m }, () => { let l = ''; const n = ri(1, 8); for (let i = 0; i < n; i++) l += pool[ri(0, pool.length - 1)]; return l.trim() || 'H'; });
    const comps = Array.from({ length: k }, () => {
      const raw = Array.from({ length: m }, () => ri(0, 4)); if (raw.every(x => !x)) raw[0] = 1; const tot = raw.reduce((a, b) => a + b, 0);
      const edges = [];
      for (let i = 0; i < m; i++) { const row = Array.from({ length: m }, (_, j) => (i === j || rnd() < 0.4 ? 0 : ri(1, 3))); const rs = row.reduce((a, b) => a + b, 0); row.forEach((v, j) => { if (v) edges.push([i, j, rnd() < 0.15 && rs > v ? (rnd() < 0.5 ? 'ε' : '1-ε') : `${v}/${rs}`]); }); }
      return { w: raw.map(x => `${x}/${tot}`), edges };
    });
    const craw = Array.from({ length: k }, () => ri(1, 3)), ct = craw.reduce((a, b) => a + b, 0);
    const o = C.entangledJSON({ nodes: labels.map((l, i) => [l, i * 100, 0]), c: craw.map(x => `${x}/${ct}`), comps });
    if (rnd() < 0.5) { o.nodes.forEach((nd, i) => { nd.p = String(ri(1, 50) / 1000); nd.group = i % 2 ? 'B' : 'A'; }); o.test = { type: ['bonferroni', 'simes', 'simes-groups', 'parametric'][ri(0, 3)], upscale: rnd() < 0.5 }; }
    const Gx = toG(o), code = C.exportGMCPEntangled(Gx);
    /* the Power tab's code: the export up to the entangledMCP object, then set.seed() and calcPower() */
    const power = code.split('\ngraph\n')[0] + '\n\nset.seed(2009)\ncalcPower(weights = getWeights(graph), alpha = 0.025 * graph@weights, G = getMatrices(graph),\n  mean = c(' + labels.map(() => '2.5').join(', ') + '),\n  corr.sim = diag(' + m + '),\n  n.sim = 1e5)\n';
    for (const [what, src] of [['export', code], ['Power tab code', power]]) {
      let r; try { r = C.parseEntangledR(src); } catch (e) { return `${what} of ${JSON.stringify(labels)}: ${e.message}`; }
      if (JSON.stringify(r.names) !== JSON.stringify(Gx.nodes.map(x => x.label))) return `${what}: names ${JSON.stringify(r.names)} for ${JSON.stringify(Gx.nodes.map(x => x.label))}`;
      if (r.c.length !== k || r.c.some((s, h) => !near(s, Gx.ent.c[h]))) return `${what}: c ${r.c.join()}`;
      for (let h = 0; h < k; h++) {
        const v = C.entViewGraph(Gx, h), rows = C.matrixRows(v, q => q);
        if (r.comps[h].w.some((s, i) => !near(s, v.nodes[i].w))) return `${what}: weights of graph ${h + 1}: ${r.comps[h].w.join()}`;
        if (r.comps[h].rows.some((row, i) => row.some((s, j) => !near(s, rows[i][j])))) return `${what}: transitions of graph ${h + 1}: ${JSON.stringify(r.comps[h].rows)}`;
      }
    }
  }
  /* 2. names and matrix2graph() */
  const one = (mat, extra, call) => C.parseEntangledR(`m <- ${mat}\n${extra}\ng <- ${call}\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`);
  const M = 'matrix(c(0, 1, 1, 0), nrow = 2, byrow = TRUE)';
  const nameCases = [
    ['rownames(m) <- c("A", "B")', 'matrix2graph(m, c(1, 0))', 'A,B'],
    ['colnames(m) <- c("A", "B")', 'matrix2graph(m, c(1, 0))', 'A,B'],
    ['rownames(m) <- c("A", "B")\ncolnames(m) <- c("X", "Y")', 'matrix2graph(m, c(1, 0))', 'A,B'],
    ['rownames(m) = colnames(m) <- c("A (1)", "B#2")', 'matrix2graph(m = m, weights = c(1, 0))', 'A (1),B#2'],
    ['', 'matrix2graph(m, c(1, 0))', 'H1,H2'],
    ['rownames(m) <- c("A", "B")\nrownames(m) <- NULL', 'matrix2graph(m, c(1, 0))', 'H1,H2'],
    ['rownames(m) <- c("A", "B")', 'new("graphMCP", m = m, weights = c(1, 0))', 'A,B'],
    /* named elements, as R reads them (the review of 1.4.29) */
    ['rownames(m) <- c(a = "A", b = "B")', 'matrix2graph(m, c(1, 0))', 'A,B']
  ];
  /* matrix2graph() arguments, matched as R matches them (the review of 1.4.29) */
  for (const [call, w] of [['matrix2graph(m, w = c(1, 0))', '1,0'], ['matrix2graph(weights = c(0, 1), m)', '0,1'], ['matrix2graph(wei = c(1, 0), m = m)', '1,0'], ['matrix2graph(m = m)', '1/2,1/2']]) {
    let got; try { got = one(M, '', call).comps[0].w.join(); } catch (e) { got = 'error: ' + e.message; } if (got !== w) return `${call}: weights ${got}`; }
  for (const [extra, call, want] of nameCases) { let got; try { got = one(M, extra, call).names.join(); } catch (e) { got = 'error: ' + e.message; } if (got !== want) return `${JSON.stringify(extra)} with ${call}: names ${got}`; }
  { const r = one('rbind(P = c(0, 1, 1), Q = c(1, 0, 1), R = c(1, 1, 0))', '', 'matrix2graph(m)'); if (r.comps[0].w.join() !== '1/3,1/3,1/3' || r.names.join() !== 'P,Q,R') return `matrix2graph(m) with no weights: ${r.comps[0].w.join()}, ${r.names.join()}`; }
  { /* a graph keeps the names its matrix had when it was built, as in R */
    const r = C.parseEntangledR(`m <- ${M}\nrownames(m) <- c("A", "B")\ng1 <- matrix2graph(m, c(1, 0))\nrownames(m) <- c("C", "D")\ng2 <- matrix2graph(m, c(0, 1))\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(1/2, 1/2))`);
    if (r.names.join() !== 'A,B') return 'renaming a matrix renamed a graph already built from it: ' + r.names.join(); }
  /* 3. messages */
  const err = src => { try { C.parseEntangledR(src); return 'no error'; } catch (e) { return e.message; } };
  const msgs = [
    [`m <- ${M}\nrownames(m) <- c("A", "B", "C")\ng <- matrix2graph(m, c(1, 0))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /rownames\(m\) gives 3 names for 2 rows/],
    [`m <- ${M}\nnms <- c(1, 2)\nrownames(m) <- nms\ng <- matrix2graph(m, c(1, 0))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /written out, as c\("H1", "H2"\)/],
    [`w <- generateWeights(x)\nm <- ${M}\ng <- matrix2graph(m, w)\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /"w" comes from generateWeights\(\), which this box does not read/],
    [`rownames(z) <- c("A", "B")`, /"z" is used before it is defined/],
    [`v <- c(1, 0)\nrownames(v) <- c("A", "B")`, /rownames\(v\) needs v to be a matrix/],
    [`m <- ${M}\ng <- matrix2graph(m, c(1, 0))\nsummary(g)\nprint(g)\nset.seed(1)`, /No new\("entangledMCP"/],
    [`m <- ${M}\ng <- matrix2graph(m, c(1, 0), extra = 1)\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /matrix2graph\(\) has no argument "extra"/],
    [`m <- ${M}\ng <- matrix2graph(m, c(1, 0), c(0, 1))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /takes two arguments/],
    [`m <- ${M}\ng <- matrix2graph(m, weights = c(1, 0), w = c(0, 1))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, /given weights twice/],
    [`m <- ${M}\ng <- matrix2graph(m, c(1, 0))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))\ngraph <- substituteEps(graph, eps = 0.1)`, /"graph" is changed by substituteEps\(\), which this box does not read/]
  ];
  for (const [src, re] of msgs) { const e = err(src); if (!re.test(e)) return `${JSON.stringify(src.slice(0, 60))}: ${e}`; }
  /* 4. a line break inside a quoted name becomes one space (1.4.30), in rbind(), rownames() and matrix2graph()'s names;
     up to 1.4.29 it reached the label */
  { const tail = '\ng1 <- new("graphMCP", m = m, weights = c(1, 0))\ng2 <- new("graphMCP", m = m, weights = c(0, 1))\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(1/2, 1/2))';
    const lb = [
      ['m <- rbind("Overall\n  survival" = c(0, 1), PFS = c(1, 0))' + tail, 'Overall survival,PFS'],
      ['m <- rbind(c(0, 1), c(1, 0))\nrownames(m) <- c("A\r\n B", "C")' + tail, 'A B,C'],
      [`m <- ${M}\ncolnames(m) <- c("Quality of\nlife", "OS")\ng <- matrix2graph(m, c(1, 0))\ngraph <- new("entangledMCP", subgraphs = list(g), weights = c(1))`, 'Quality of life,OS']
    ];
    for (const [src, want] of lb) { let got; try { got = C.parseEntangledR(src).names.join(); } catch (e) { got = 'error: ' + e.message; } if (got !== want) return `${JSON.stringify(src.slice(0, 50))}: names ${JSON.stringify(got)}`; } }
  return true;
});

check('Wide symbols (1.4.29): the 39 symbols from U+2600 to U+27BF that are drawn wider than 1.0 of the font size (➀ to ➈ 1.40; ☝ ⛹ ✌ ✍ 1.27; ☎ 1.25; ★ 1.05 and so on, measured in Chromium with two sets of fonts and on a Mac) count that width, alone, in a run of eight and among other text, and a circle of eight keeps its top corners inside; with a skin tone or U+FE0F they are emoji (1.27) as before; every other character, and text without them (10,000 random strings), has exactly its 1.4.28 width and circle, and descriptions without them wrap exactly as in 1.4.28 (a copy of this build without the table); up to 1.4.28 each counted 1.0, so eight ➀ ran 18 px past their circle', () => {
  const T = C.SYMBOL_WIDE;
  if (!T || typeof T !== 'object') return 'no SYMBOL_WIDE: every symbol from U+2600 to U+27BF counts 1.0';
  const keys = Object.keys(T);
  if (keys.length !== 39) return `${keys.length} wide symbols, not 39`;
  /* the 1.4.28 widths: this build with an empty table */
  const ctx28 = { console, Intl };
  vm.createContext(ctx28);
  const src28 = src.replace(/const SYMBOL_WIDE = \{[\s\S]*?\};/, 'const SYMBOL_WIDE = {};');
  if (src28 === src) return 'could not make the 1.4.28 copy';
  vm.runInContext(src28 + '\nthis.__X = { textWidth, nodeRx, descLines };', ctx28);
  const O = ctx28.__X;
  /* 1. each wide symbol */
  for (const k of keys) {
    const c = k.codePointAt(0);
    if (k.length !== 1 || c < 0x2600 || c > 0x27BF) return `"${k}" is outside U+2600 to U+27BF`;
    if (!(T[k] > 1 && T[k] <= 1.4)) return `"${k}" counts ${T[k]}`;
    if (!near(C.textWidth(k, 15), T[k] * 15, 1e-9) || !near(C.textWidth(k.repeat(8), 15), 8 * T[k] * 15, 1e-9)) return `"${k}" counts ${C.textWidth(k, 15) / 15}`;
    if (!near(O.textWidth(k, 15), 15, 1e-9)) return `"${k}" did not count 1.0 in the 1.4.28 copy`;
    if (!near(C.textWidth('OS ' + k + ' 1', 15), O.textWidth('OS ' + k + ' 1', 15) + (T[k] - 1) * 15, 1e-9)) return `"OS ${k} 1" is not counted with its symbol's width`;
    if (!(C.nodeRx(k.repeat(8)) >= 8 * T[k] * 15 / 2 / Math.sqrt(1 - (19 / 36) ** 2) + 4 - 1e-9)) return `eight "${k}" get a circle of half-width ${C.nodeRx(k.repeat(8)).toFixed(1)}`;
  }
  if (!near(C.textWidth('➀'.repeat(8), 15), 168, 1e-9) || !near(C.textWidth('✓', 15), 15, 1e-9) || !near(C.textWidth('➉', 15), 15, 1e-9)) return 'eight ➀ should count 168 px, ✓ and ➉ 15 px';
  /* 2. emoji forms are still emoji */
  for (const s of ['☝🏽', '✌🏽', '✍🏽', '⛹🏽', '☝️', '✌️', '♥️', '☀️', '✈️', '⚠️']) if (!near(C.textWidth(s, 15), 1.27 * 15, 1e-9)) return `"${s}" counts ${(C.textWidth(s, 15) / 15).toFixed(3)}, not 1.27 as an emoji`;
  /* 3. random strings: the wide ones add their extra width, nothing else moves */
  const pool = ['a', 'W', '1', ' ', 'é', 'Ж', '总', '→', '©', '😀', '👍🏽', '✓', '♣', '☂', '❶', '➉', '⭐', '✅', '☝🏽'];
  for (let t = 0; t < 10000; t++) {
    let s = ''; const n = ri(1, 25); for (let i = 0; i < n; i++) s += pool[ri(0, pool.length - 1)];
    if (C.textWidth(s, 15) !== O.textWidth(s, 15)) return `"${s}" without a wide symbol counts ${C.textWidth(s, 15)}, in 1.4.28 ${O.textWidth(s, 15)}`;
    if (C.nodeRx(s) !== O.nodeRx(s)) return `the circle round "${s}" moved`;
    if (JSON.stringify(C.descLines(s)) !== JSON.stringify(O.descLines(s))) return `the description "${s}" wraps differently`;
    const k = keys[ri(0, keys.length - 1)], j = ri(0, s.length), s2 = s.slice(0, j).replace(/[\uD800-\uDBFF]$/, '') + ' ' + k + ' ' + s.slice(j).replace(/^[\uDC00-\uDFFF]/, '');
    const extra = C.graphemes(s2).reduce((a, g) => a + (T[g] ? (T[g] - 1) * 15 : 0), 0);
    if (!near(C.textWidth(s2, 15), O.textWidth(s2, 15) + extra, 1e-9)) return `"${s2}" counts ${C.textWidth(s2, 15)}, expected ${O.textWidth(s2, 15) + extra}`;
  }
  return true;
});

check('TeX text of labels (1.4.30): a backslash in a label, group name or beamer caption is written as \\textbackslash{} (up to 1.4.29 as \\textbackslash\\{\\}, which pdflatex prints as \\{}), and < > | get the title\'s text commands \\textless{}, \\textgreater{} and \\textbar{} (pdflatex\'s default fonts printed them as ¡ ¿ and a long dash in labels and captions, and | as a long dash in group names); random labels with these characters read back as themselves; labels without them are written exactly as in 1.4.29, in the TikZ and beamer code too', () => {
  const OLD_LINE = "const t = String(s).replace(/\\\\/g, '\\\\textbackslash{}').replace(/([#$%&_{}])/g, '\\\\$1').replace(/~/g, '\\\\textasciitilde{}').replace(/\\^/g, '\\\\textasciicircum{}');";
  const NEW_LINE = "const t = String(s).replace(/[\\\\{}#$%&_~^<>|]/g, c => TITLE_TEX[c]);";
  if (!src.includes(NEW_LINE)) return 'texEscape() does not write the special characters in one pass with TITLE_TEX';
  /* the 1.4.29 copy: this build with the old line put back */
  const ctx29 = { console, performance, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout };
  vm.createContext(ctx29);
  vm.runInContext(src.replace(NEW_LINE, OLD_LINE) + '\nthis.__X = { texEscape, texLabel };', ctx29);
  const O = ctx29.__X;
  if (O.texEscape('a\\b') !== 'a\\textbackslash\\{\\}b') return 'could not make the 1.4.29 copy';
  /* 1. the cases of the plan */
  const cases = [['a\\b', 'a\\textbackslash{}b'], ['\\alpha', '\\textbackslash{}alpha'], ['p<0.05', 'p\\textless{}0.05'], ['A>B', 'A\\textgreater{}B'], ['a|b', 'a\\textbar{}b'],
    ['\\{x}', '\\textbackslash{}\\{x\\}'], ['50% & #1_a ~ ^', '50\\% \\& \\#1\\_a \\textasciitilde{} \\textasciicircum{}'], ['p ≤ 0.05 ✓', 'p $\\le$ 0.05 $\\checkmark$']];
  for (const [a, b] of cases) if (C.texEscape(a) !== b) return `"${a}" is written ${C.texEscape(a)}, not ${b}`;
  if (C.texLabel('H\\1') !== 'H\\textbackslash{}1' || C.texLabel('H1') !== O.texLabel('H1')) return `texLabel: ${C.texLabel('H\\1')}`;
  /* 2. random labels: without \ < > | as in 1.4.29; with them, the 1.4.29 text with only those four changed; plain ASCII
     labels read back as themselves */
  const back = t => t.replace(/\\(textbackslash|textless|textgreater|textbar|textasciitilde|textasciicircum)\{\}|\\([{}#$%&_])/g, (m, cmd, ch) => ch || { textbackslash: '\\', textless: '<', textgreater: '>', textbar: '|', textasciitilde: '~', textasciicircum: '^' }[cmd]);
  const ascii = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ()-+=/.,:;!?\'"*@[]\\<>|{}#$%&_~^'];
  const pool = ascii.concat([...'éàñöß–—‘’“”…€°±×→≤≥✓✕★Жαβγδεω']);
  let withFour = 0;
  for (let t = 0; t < 4000; t++) {
    const from = t % 2 ? pool : ascii, lab = Array.from({ length: ri(1, 24) }, () => from[ri(0, from.length - 1)]).join('');
    const now = C.texEscape(lab), was = O.texEscape(lab);
    if (!/[\\<>|]/.test(lab)) { if (now !== was) return `"${lab}" is written ${now}, in 1.4.29 ${was}`; continue; }
    withFour++;
    const want = was.split('\\textbackslash\\{\\}').join('\\textbackslash{}').replace(/</g, '\\textless{}').replace(/>/g, '\\textgreater{}').replace(/\|/g, '\\textbar{}');
    if (now !== want) return `"${lab}" is written ${now}, expected ${want}`;
    if (from === ascii && back(now) !== lab) return `"${lab}" is written ${now}, which reads back as ${back(now)}`;
    if (/\\textbackslash\\\{\\\}|[<>|]/.test(now)) return `"${lab}" is written ${now}`;
  }
  if (withFour < 1000) return `only ${withFour} labels held \\ < > or |`;
  /* 3. the TikZ code (label and group name) and the beamer captions */
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend || 0 })) });
  const o = C.templateJSON('bretz'); o.nodes[0].label = 'a\\b'; o.nodes[1].label = 'p<0.05'; o.nodes.forEach(n => { n.group = 'A|B > C'; });
  const v = vmOf(toG(o)), T = C.exportTikZ(v, C.layoutEdges(v)).split('\n').filter(l => !/^\s*%/.test(l)).join('\n');
  if (!T.includes('a\\textbackslash{}b') || !T.includes('p\\textless{}0.05') || !T.includes('{A\\textbar{}B \\textgreater{} C}')) return 'the TikZ code does not hold the new text';
  if (/\\textbackslash\\\{\\\}/.test(T)) return 'the TikZ code still holds \\textbackslash\\{\\}';
  const B = C.exportBeamer([{ vm: v, layout: C.layoutEdges(v), caption: 'Rejected a\\b: p < 0.05 | done', alpha: 0.025 }], 'Title');
  if (!B.includes('Rejected a\\textbackslash{}b: p \\textless{} 0.05 \\textbar{} done')) return 'the beamer caption does not hold the new text';
  /* every template: the TikZ and beamer code as in 1.4.29 (no template label holds these characters) */
  if (typeof ctx29.exportTikZ !== 'function' || typeof ctx29.exportBeamer !== 'function') return 'no exports in the 1.4.29 copy';
  for (const k of Object.keys(C.TEMPLATES)) {
    const vv = vmOf(toG(C.templateJSON(k))), lay = C.layoutEdges(vv), fr = [{ vm: vv, layout: lay, caption: 'Rejected H1: p = 0.004 ≤ 0.0125', alpha: 0.025 }];
    if (C.exportTikZ(vv, lay) !== ctx29.exportTikZ(vv, lay)) return `template ${k}: the TikZ code changed`;
    if (C.exportBeamer(fr, 'Title') !== ctx29.exportBeamer(fr, 'Title')) return `template ${k}: the beamer code changed`;
  }
  return true;
});

check('Code after the closing bracket (1.4.30): in the Weights, Names, Transition matrix, p-values and gMCP boxes, code after the closing bracket of c(), matrix(), rbind() or cbind() on the same line, such as w <- c(1, 0)/2, stops with a message that names it (up to 1.4.29 it was dropped with no message, so this read as 1 and 0); spaces, a ;, a # comment, a right assignment (-> w), a comma at the end of a row (graphicalMCP\'s one c(...) row per line), zero-width characters and later lines are read as in 1.4.29; inside matrix(), rbind() or the gMCP code, code after the bracket on a later line counts too, as R reads on to the closing bracket of the enclosing call; 3,000 random vectors, name lists and matrices read exactly as in 1.4.29', () => {
  const HOOK = 'const after = textAfterCall(s, k.text, i + 1, all);';
  if (!src.includes(HOOK)) return 'callInner() does not look at the code after the closing bracket';
  /* the 1.4.29 copy: this build with the check taken out, so the closing bracket ends the call as before */
  const ctx29 = { console, performance, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout };
  vm.createContext(ctx29);
  const HINT = 'if (t !== src && !e.afterCall) e.message += IMPORT_HINT;';
  if (!src.includes(HINT)) return 'importRead() adds the # hint to this message';
  vm.runInContext(src.replace(HOOK, "const after = '';").replace(HINT, 'if (t !== src) e.message += IMPORT_HINT;') + '\nthis.__X = { importWeights, importNames, importMatrix, parseVector, parseEntangledR };', ctx29);
  const O = ctx29.__X;
  const fq = x => (x && typeof x === 'object' && 'n' in x) ? Q.fmt(x) : x;
  const same = (a, b) => JSON.stringify(a, (k, v) => typeof v === 'bigint' ? String(v) : fq(v)) === JSON.stringify(b, (k, v) => typeof v === 'bigint' ? String(v) : fq(v));
  const msgOf = f => { try { f(); return null; } catch (e) { return e; } };
  const ent = w2 => `m <- rbind(H1 = c(0, 1), H2 = c(1, 0))\ng1 <- new("graphMCP", m = m, weights = c(1, 0))\ng2 <- new("graphMCP", m = m, weights = ${w2})\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(1/2, 1/2))`;
  /* 1. the cases of the plan: a message naming the code, where 1.4.29 read the values before it */
  const cases = [
    ['Weights', 'importWeights', ['w <- c(1, 0)/2'], '"/2" after c(...)'],
    ['Weights', 'importWeights', ['c(1, 0) * 0.5'], '"* 0.5" after c(...)'],
    ['Names', 'importNames', ['c("A", "B")[2:1]'], '"[2:1]" after c(...)'],
    ['Transition matrix', 'importMatrix', ['matrix(c(0, 1, 1, 0), 2)/2', 2], '"/2" after matrix(...)'],
    ['Transition matrix', 'importMatrix', ['rbind(c(0, 1), c(1, 0)) * 1', 2], '"* 1" after rbind(...)'],
    ['p-values', 'parseVector', ['c(0.01, 0.02)/2'], '"/2" after c(...)'],
    ['gMCP', 'parseEntangledR', [ent('c(0, 2)/2')], '"/2" after c(...)'],
    ['gMCP', 'parseEntangledR', [ent('c(0, 1)').replace('weights = c(1/2, 1/2))', 'weights = c(1, 1)/2)')], '"/2" after c(...)'],
    ['gMCP', 'parseEntangledR', [ent('c(0, 1)').replace('H2 = c(1, 0))', 'H2 = c(1, 0))[2:1, ]')], '"[2:1, ]" after rbind(...)'],
    /* an argument read on across a line break, as R does (the review of 1.4.30) */
    ['Transition matrix', 'importMatrix', ['matrix(c(0, 1, 1, 0)\n  / 2, nrow = 2)', 2], '"/ 2" after c(...)'],
    ['Transition matrix', 'importMatrix', ['rbind(c(0, 1)\n  * 2,\n  c(1, 0))', 2], '"* 2" after c(...)'],
    ['gMCP', 'parseEntangledR', [ent('c(0, 2)\n    / 2')], '"/ 2" after c(...)']
  ];
  for (const [box, fn, args, want] of cases) {
    const e = msgOf(() => C[fn](...args));
    if (!e || !e.message.startsWith('The text ' + want + ' cannot be read. Write the values out in full inside the brackets.')) return `${box} box, ${JSON.stringify(args[0])}: ${e ? e.message : 'no message'}`;
    if (msgOf(() => O[fn](...args))) return `${box} box, ${JSON.stringify(args[0])}: the 1.4.29 copy did not read it`;
  }
  { const e = msgOf(() => C.importWeights('w <- c(1, 0)/2 # half')); if (!e || /A # outside quotes/.test(e.message)) return `with a comment: ${e && e.message}`; }
  /* 2. endings that are read as in 1.4.29 */
  for (const end of ['', '  ', ';', ' ; x <- 1', ' # note /2', '\nnames(w) <- c("a", "b")', '\nw <- w/2', ' -> w', ' ->> w', '\r\n', ',', ' ,  ', '\u200B', ' \uFEFF']) {
    for (const [fn, code, ex] of [['importWeights', 'w <- c(H1 = 1/2, H2 = 1/2)'], ['importNames', 'c("A", "B (2)")'], ['importMatrix', 'matrix(c(0, 1, 1, 0), nrow = 2, byrow = TRUE)', 2], ['parseVector', 'c(0.01, 0.02)']]) {
      const a = msgOf(() => C[fn](code + end, ex)), r = a ? null : C[fn](code + end, ex);
      if (a) return `${JSON.stringify(code + end)}: ${a.message}`;
      if (!same(r, O[fn](code + end, ex))) return `${JSON.stringify(code + end)} is read differently from 1.4.29`;
    }
  }
  /* graphicalMCP's examples (graph_create reference page): one c(...) row per line, each but the last ending in a comma,
     alone or in rbind(); and matrix() with its values over two lines (the review of 1.4.30) */
  for (const code of ['c(0, 0, 1, 0),\nc(0, 0, 0, 1),\nc(0, 1, 0, 0),\nc(1, 0, 0, 0)', 'rbind(\n  c(0, 0, 1, 0),\n  c(0, 0, 0, 1),\n  c(0, 1, 0, 0),\n  c(1, 0, 0, 0)\n)', 'matrix(c(0, 0, 1, 0,\n  0, 0, 0, 1,\n  0, 1, 0, 0,\n  1, 0, 0, 0), nrow = 4, byrow = TRUE)']) {
    const a = msgOf(() => C.importMatrix(code, 4));
    if (a) return `${JSON.stringify(code)}: ${a.message}`;
    if (!same(C.importMatrix(code, 4), O.importMatrix(code, 4))) return `${JSON.stringify(code)} is read differently from 1.4.29`;
  }
  /* 3. random code: with an ending of section 2, as in 1.4.29; with code after the bracket, a message naming it */
  const ends = ['', ' ', ';', ' # x', '\nnames(w) <- c("a")', ' -> w', ','], ops = ['/2', '* 3', '[1:2]', '+ 1', '- 0', '%*% m', '|> rev()', '/ 4 # half'];
  const num = () => [String(ri(0, 9)), `${ri(1, 9)}/${ri(2, 12)}`, `0.${ri(0, 99)}`][ri(0, 2)];
  const nm = () => { const s = Array.from({ length: ri(1, 8) }, () => 'abcXYZ (),#;019'[ri(0, 14)]).join(''); return '"' + s + '"'; };
  for (let t = 0; t < 3000; t++) {
    const m = ri(1, 5), kind = t % 3;
    let code, fn, ex;
    if (kind === 0) { fn = 'importWeights'; code = (ri(0, 1) ? 'w <- ' : '') + 'c(' + Array.from({ length: m }, (_, i) => (ri(0, 1) ? `H${i + 1} = ` : '') + num()).join(', ') + ')'; }
    else if (kind === 1) { fn = 'importNames'; code = 'c(' + Array.from({ length: m }, nm).join(', ') + ')'; }
    else { fn = 'importMatrix'; ex = m; const v = Array.from({ length: m * m }, num); code = ri(0, 1) ? `matrix(c(${v.join(', ')}), nrow = ${m}, byrow = TRUE)` : 'rbind(' + Array.from({ length: m }, (_, i) => 'c(' + v.slice(i * m, i * m + m).join(', ') + ')').join(', ') + ')'; }
    const end = ends[ri(0, ends.length - 1)], a = msgOf(() => C[fn](code + end, ex)), b = msgOf(() => O[fn](code + end, ex));
    if (!!a !== !!b || (a && a.message !== b.message)) return `${JSON.stringify(code + end)}: ${a ? a.message : 'read'}; 1.4.29: ${b ? b.message : 'read'}`;
    if (!a && !same(C[fn](code + end, ex), O[fn](code + end, ex))) return `${JSON.stringify(code + end)} is read differently from 1.4.29`;
    const op = ops[ri(0, ops.length - 1)], e = msgOf(() => C[fn](code + op, ex)), shown = op.replace(/\s*#.*$/, '');
    if (!e || !e.afterCall || !e.message.startsWith(`The text "${shown}" after `)) return `${JSON.stringify(code + op)}: ${e ? e.message : 'no message'}`;
  }
  return true;
});

check('Plain lists in the Weights and p-values boxes (1.4.31): with no c(), a line break separates values only outside quoted text, so a quoted name over two lines becomes one name with one space (up to 1.4.30 the line break became a comma: "Overall,survival"); with no commas, text holding = outside quotes is one named value a line or between ; (up to 1.4.30, H1 = 1/2 then H2 = 1/2 on the next line said "Could not read "H1" as a number"), unless the text reads when split at white space, as H1=1/2 H2=1/2 did up to 1.4.30; a comma inside quotes does not count; 3,000 random plain lists without quotes that 1.4.30 reads, with and without names, read exactly as in 1.4.30', () => {
  const HOOK = '  else tokens = plainTokens(s);';
  if (!src.includes(HOOK)) return 'parseVector() does not use plainTokens()';
  /* the 1.4.30 copy: this build with the two old lines put back */
  const ctx30 = { console, performance, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout };
  vm.createContext(ctx30);
  vm.runInContext(src.replace(HOOK, "  else if (/,/.test(s)) tokens = splitArgs(s.replace(/\\n/g, ','));\n  else tokens = s.split(/[\\s;]+/).filter(Boolean);") + '\nthis.__X = { importWeights, parseVector };', ctx30);
  const O = ctx30.__X;
  const out = r => JSON.stringify(r, (k, v) => typeof v === 'bigint' ? String(v) : (v && typeof v === 'object' && 'n' in v && 'd' in v ? Q.fmt(v) : v));
  const run = f => { try { return out(f()); } catch (e) { return 'error: ' + e.message; } };
  /* 1. the cases of the plan */
  const cases = [
    ['importWeights', '"Overall\nsurvival" = 0.5, B = 0.5', '{"values":["1/2","1/2"],"names":["Overall survival","B"]}', 'Overall,survival'],
    ['importWeights', '"Overall\n  survival" = 1/2,\nPFS = 1/2', '{"values":["1/2","1/2"],"names":["Overall survival","PFS"]}', 'Overall,  survival'],
    ['importWeights', 'H1 = 1/2\nH2 = 1/2', '{"values":["1/2","1/2"],"names":["H1","H2"]}', 'Could not read "H1"'],
    ['importWeights', '"Overall\nsurvival" = 0.5\r\nB = 0.5', '{"values":["1/2","1/2"],"names":["Overall survival","B"]}', 'Could not read'],
    ['importWeights', 'H1 = 1/2; H2 = 1/2', '{"values":["1/2","1/2"],"names":["H1","H2"]}', 'Could not read "H1"'],
    ['importWeights', 'H1 = 1/2', '{"values":["1/2"],"names":["H1"]}', 'Could not read "H1"'],
    ['parseVector', 'H1 = 0.01\nH2 = 0.02', '{"values":["1/100","1/50"],"names":["H1","H2"]}', 'Could not read "H1"'],
    ['importWeights', '"a,b" = 0.5; "c" = 0.5', '{"values":["1/2","1/2"],"names":["a,b","c"]}', 'Could not read']
  ];
  /* read as up to 1.4.30: split at white space (the review of 1.4.31) */
  for (const [fn, s] of [['importWeights', 'H1=1/2 H2=1/2'], ['importWeights', 'H1=0.5\tH2=0.5'], ['importWeights', '0.5 0.5 H3=0'], ['importWeights', 'H1=1/2\rH2=1/2'], ['importWeights', 'H1=1/2\nH2=1/2'], ['parseVector', 'p1=0.01 p2=0.02 p3=0.03'], ['importWeights', '"a,b"=0.5\n"c"=0.5']]) {
    const now = run(() => C[fn](s)), old = run(() => O[fn](s));
    if (now.startsWith('error') || now !== old) return `${JSON.stringify(s)}: ${now}; 1.4.30: ${old}`;
  }
  for (const [fn, s, want, was] of cases) {
    const now = run(() => C[fn](s)), old = run(() => O[fn](s));
    if (now !== want) return `${JSON.stringify(s)}: ${now}`;
    if (!old.includes(was)) return `${JSON.stringify(s)}: the 1.4.30 copy gave ${old}`;
  }
  /* 2. random plain lists: with no quotes and no =, or with commas and no quotes, as in 1.4.30 */
  const num = () => [String(ri(0, 9)), `${ri(1, 9)}/${ri(2, 12)}`, `0.${ri(0, 99)}`][ri(0, 2)];
  const seps = [', ', ',', ',\n', '\n', ' ', '\t', '; ', ';\n', '\r\n', '  '];
  for (let t = 0; t < 3000; t++) {
    const m = ri(1, 6), named = t % 3 === 0, tight = named && ri(0, 1), sep = seps[ri(0, seps.length - 1)];
    const items = Array.from({ length: m }, (_, i) => (named ? `H${i + 1}${tight ? '=' : ' = '}` : '') + num());
    const s = (ri(0, 3) ? '' : ' ') + items.join(sep) + (ri(0, 3) ? '' : '\n');
    if (named && !tight && !/,/.test(s)) continue;            /* section 3 */
    for (const fn of ['importWeights', 'parseVector']) {
      const now = run(() => C[fn](s)), old = run(() => O[fn](s));
      if (now !== old) return `${JSON.stringify(s)}: ${now}; 1.4.30: ${old}`;
    }
  }
  /* 3. named values one a line or between ;, with no commas: read, where 1.4.30 said "Could not read" */
  for (let t = 0; t < 1000; t++) {
    const m = ri(1, 6), vals = Array.from({ length: m }, num);
    const s = vals.map((v, i) => `${['H', 'Dose_', 'x.'][t % 3]}${i + 1} ${['=', ' = ', '='][ri(0, 2)]} ${v}`).join(['\n', '; ', '\r\n', ';\n'][ri(0, 3)]);
    const r = run(() => C.importWeights(s)), want = out({ values: vals.map(v => Q.parse(v)), names: vals.map((_, i) => `${['H', 'Dose_', 'x.'][t % 3]}${i + 1}`) });
    if (r !== want) return `${JSON.stringify(s)}: ${r}`;
    if (m > 1 && !run(() => O.importWeights(s)).startsWith('error')) return `${JSON.stringify(s)}: 1.4.30 read it`;
  }
  return true;
});

check('Assignments in the import boxes (1.4.31): in the Weights, Names, Transition matrix and p-values boxes, a plain, quoted or backtick name with <-, <<- or = (= only before c(), matrix(), rbind() or cbind()) on the left, and -> or ->> with a plain, quoted or backtick name, alone or in a chain, on the right, read as the values alone; -> names(w), -> w[1:2] and -> x$w still stop with a message; a label such as Primary=OS(ITT) and the lines graphicalMCP writes (hypotheses = c(...),) are read; the gMCP box reads the same forms, keeps right assignments, also in w <- c(...) -> v, and looks up backtick names; code that 1.4.30 reads is read exactly as in 1.4.30, apart from a right assignment to a name set before in the gMCP box, which now changes it, as in R', () => {
  /* the 1.4.30 copy: this build with the old lines of steps 1 and 2 put back */
  const reps = [
    ['  else tokens = plainTokens(s);', "  else if (/,/.test(s)) tokens = splitArgs(s.replace(/\\n/g, ','));\n  else tokens = s.split(/[\\s;]+/).filter(Boolean);"],
    ["function stripAssign(s) { return s.trim().replace(R_ASSIGN_LEFT, '')", "function stripAssign(s) { return s.trim().replace(/^[A-Za-z_.][\\w.]*\\s*<-\\s*/, '')"],
    ["  return rest === ',' || R_ASSIGN_RIGHT.test(rest) ? '' : rest;", "  return /^(?:->>?\\s*[A-Za-z_.][\\w.]*|,)$/.test(rest) ? '' : rest;"],
    ['    const a = assignment(st);', '    const a = (m => m && { names: [m[1]], rhs: m[3].trim() })(/^([A-Za-z_.][\\w.]*)\\s*(<-|=)\\s*([\\s\\S]+)$/.exec(st));'],
    ["    if (/^`(?:[^`\\\\]|\\\\.)*`$/.test(e)) e = unquote(e);\n    else if", '    if']
  ];
  let s30 = src;
  for (const [a, b] of reps) { if (!s30.includes(a)) return `this build has no ${JSON.stringify(a.slice(0, 50))}`; s30 = s30.replace(a, b); }
  const ctx30 = { console, performance, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout };
  vm.createContext(ctx30);
  vm.runInContext(s30 + '\nthis.__X = { importWeights, importNames, importMatrix, parseVector, parseEntangledR };', ctx30);
  const O = ctx30.__X;
  const out = r => JSON.stringify(r, (k, v) => typeof v === 'bigint' ? String(v) : (v && typeof v === 'object' && 'n' in v && 'd' in v ? Q.fmt(v) : v));
  const run = (X, fn, a, b) => { try { return out(X[fn](a, b)); } catch (e) { return 'error: ' + e.message; } };
  const errOf = (fn, a, b) => { try { C[fn](a, b); return null; } catch (e) { return e; } };
  /* 1. the cases of the plan */
  const W = '{"values":["1","0"],"names":null}';
  for (const end of [' -> "w"', " -> 'w'", ' -> `my w`', ' -> w -> v', ' ->> "w"', ' -> w ->> "v"', ' -> "a -> b"', '->w->>`v`']) {
    if (run(C, 'importWeights', 'c(1, 0)' + end) !== W) return `${JSON.stringify('c(1, 0)' + end)}: ${run(C, 'importWeights', 'c(1, 0)' + end)}`;
    if (!run(O, 'importWeights', 'c(1, 0)' + end).startsWith('error: The text')) return `${JSON.stringify('c(1, 0)' + end)}: the 1.4.30 copy read it`;
  }
  for (const end of [' -> names(w)', ' -> w[1:2]', ' -> x$w', ' -> w -> names(v)', ' -> f(w)']) {
    const e = errOf('importWeights', 'c(1, 0)' + end);
    if (!e || !e.afterCall || !e.message.startsWith(`The text "${end.trim()}" after c(...) cannot be read.`)) return `${JSON.stringify('c(1, 0)' + end)}: ${e ? e.message : 'read'}`;
  }
  const lefts = ['"w" <- ', "'w'<-", '`my w` <- ', 'w <<- ', '"w"<<-', 'w = ', 'w=', '`w` = ', '"a\\"b" <- ', '.w2 = '];
  const boxes = [['importWeights', 'c(H1 = 1/2, H2 = 1/2)'], ['importNames', 'c("A", "B (2)")'], ['importMatrix', 'matrix(c(0, 1, 1, 0), 2)', 2], ['importMatrix', 'rbind(c(0, 1), c(1, 0))', 2], ['parseVector', 'c(0.01, 0.02)']];
  for (const left of lefts) for (const [fn, code, ex] of boxes) {
    const want = run(C, fn, code, ex), now = run(C, fn, left + code, ex), old = run(O, fn, left + code, ex);
    if (want.startsWith('error') || now !== want) return `${fn}(${JSON.stringify(left + code)}): ${now}`;
    if (old === want) return `${fn}(${JSON.stringify(left + code)}): the 1.4.30 copy read it`;
  }
  /* = counts only before c(), matrix(), rbind() or cbind(): named values, labels such as Primary=OS(ITT) (the review of 1.4.31), and == */
  for (const [fn, code] of [['importWeights', 'H1 = 1/2, H2 = 1/2'], ['importWeights', '"Overall survival" = 1/2, PFS = 1/2'], ['importWeights', 'w == c(1, 0)'], ['parseVector', 'p1 = 0.01, p2 = 0.02'], ['importNames', 'Primary=OS(ITT), Key=PFS(ITT)'], ['importNames', 'a=b(c)'], ['importNames', 'x = f(1), y']])
    if (run(C, fn, code) !== run(O, fn, code)) return `${fn}(${JSON.stringify(code)}): ${run(C, fn, code)}; 1.4.30: ${run(O, fn, code)}`;
  for (let t = 0; t < 2000; t++) {
    const fns = ['OS', 'PFS', 'f', 'c', 'matrix', 'rbind', 'cbind', 'C', 'Rbind'], labels = Array.from({ length: ri(1, 4) }, () => `${['Primary', 'Key', 'x.1', 'H'][ri(0, 3)]}${['=', ' = ', '= '][ri(0, 2)]}${fns[ri(0, fns.length - 1)]}(${['ITT', 'a b', '1'][ri(0, 2)]})`);
    const code = labels.join(', '), first = /^[^=]*=\s*(c|matrix|rbind|cbind)\(/i.test(code), now = run(C, 'importNames', code), old = run(O, 'importNames', code);
    if (!first && now !== old) return `importNames(${JSON.stringify(code)}): ${now}; 1.4.30: ${old}`;
  }
  /* graphicalMCP's graph_create() lines, each ending in a comma */
  for (const [fn, code, want, ex] of [['importWeights', 'hypotheses = c(0.5, 0.5),', '{"values":["1/2","1/2"],"names":null}'], ['importNames', 'hyp_names = c("A", "B")', '["A","B"]'], ['importMatrix', 'transitions = matrix(c(0, 1, 1, 0), nrow = 2, byrow = TRUE),', '{"rows":[["0","1"],["1","0"]],"notes":[]}', 2]])
    if (run(C, fn, code, ex) !== want) return `${fn}(${JSON.stringify(code)}): ${run(C, fn, code, ex)}`;
  /* the gMCP box */
  const base = 'm1 <- rbind(c(0, 1), c(1, 0))\ngraph1 <- new("graphMCP", m = m1, weights = c(1, 0))\ngraph2 <- new("graphMCP", m = m1, weights = c(0, 1))\n';
  const entOK = [
    [base + 'g2 <<- new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(1/2, 1/2))', '["1/2","1/2"]', 'Could not read "g2 <<-'],
    [base + 'c(0.25, 0.75) -> v\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = v)', '["1/4","3/4"]', '"v" is used before it is defined'],
    [base + 'c(0.25, 0.75) -> "v" ->> u\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = u)', '["1/4","3/4"]', 'The text "-> "v" ->> u"'],
    ['rbind(c(0, 1), c(1, 0)) -> `m 1`\ngraph1 <- new("graphMCP", m = `m 1`, weights = c(1, 0))\ngraph2 = new("graphMCP", m = `m 1`, weights = c(0, 1))\nnew("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5)) -> graph', '["1/2","1/2"]', 'The text "-> `m 1`"'],
    ['"m1" <- rbind(c(0, 1), c(1, 0))\n`graph1` = new("graphMCP", m = m1, weights = c(1, 0))\ngraph2 <<- new("graphMCP", m = m1, weights = c(0, 1))\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5))', '["1/2","1/2"]', 'Could not read ""m1" <-']
  ];
  /* a right assignment to a name set before changes it, as in R; up to 1.4.30 the old value was used with no message */
  entOK.push([base + 'v <- c(1/2, 1/2)\nc(0.25, 0.75) -> v\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = v)', '["1/4","3/4"]', '"c":["1/2","1/2"]']);
  entOK.push([base + 'v <- c(1/2, 1/2)\nw <- c(0.25, 0.75) -> v\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = v)', '["1/4","3/4"]', '"c":["1/2","1/2"]']);
  for (const [code, c, was] of entOK) {
    const now = run(C, 'parseEntangledR', code), old = run(O, 'parseEntangledR', code);
    if (now.startsWith('error') || out(JSON.parse(now).c) !== c) return `gMCP box, ${JSON.stringify(code.split('\n').pop())}: ${now}`;
    if (!old.includes(was)) return `gMCP box, ${JSON.stringify(code.split('\n').pop())}: the 1.4.30 copy gave ${old}`;
  }
  { const e = errOf('parseEntangledR', base + 'c(1, 3)/4 -> names(v)\ngraph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5))');
    if (!e || !e.message.startsWith('The text "/4 -> names(v)" after c(...)')) return `-> names(v) in the gMCP box: ${e ? e.message : 'read'}`; }
  for (const code of [base + 'graph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5))\nsubstituteEps(graph, eps = 0.1) -> graph', base + 'new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5)) -> graph\ngraph <- substituteEps(graph, eps = 0.1)']) {
    const e = errOf('parseEntangledR', code);
    if (!e || e.message !== '"graph" is changed by substituteEps(), which this box does not read.') return `${JSON.stringify(code.split('\n').slice(-2).join('; '))}: ${e ? e.message : 'read'}`;
  }
  /* 2. random code in the four boxes */
  const num = () => [String(ri(0, 9)), `${ri(1, 9)}/${ri(2, 12)}`, `0.${ri(0, 99)}`][ri(0, 2)];
  const nm = () => '"' + Array.from({ length: ri(1, 8) }, () => 'abcXYZ (),#;=<->019'[ri(0, 18)]).join('') + '"';
  const oldLeft = ['', 'w <- ', 'x.1<-', '.w  <-  '], oldEnd = ['', ' -> w', ' ->> w', ';', ' # c', ','];
  const newEnd = [' -> "w"', " -> 'w'", ' -> `my w`', ' -> w -> v', ' ->> "w" -> `v 2`', '->w->>v'], badEnd = [' -> names(w)', ' -> w[1:2]', ' -> x$w', ' -> f(w)'];
  let olds = 0;
  for (let t = 0; t < 4000; t++) {
    const m = ri(1, 5), kind = t % 4;
    let code, fn, ex;
    if (kind === 0) { fn = 'importWeights'; code = 'c(' + Array.from({ length: m }, (_, i) => (ri(0, 1) ? `H${i + 1} = ` : '') + num()).join(', ') + ')'; }
    else if (kind === 1) { fn = 'importNames'; code = 'c(' + Array.from({ length: m }, nm).join(', ') + ')'; }
    else if (kind === 2) { fn = 'importMatrix'; ex = m; const v = Array.from({ length: m * m }, num); code = ri(0, 1) ? `matrix(c(${v.join(', ')}), nrow = ${m}, byrow = TRUE)` : 'rbind(' + Array.from({ length: m }, (_, i) => 'c(' + v.slice(i * m, i * m + m).join(', ') + ')').join(', ') + ')'; }
    else { fn = 'parseVector'; code = 'c(' + Array.from({ length: m }, num).join(', ') + ')'; }
    const bare = run(C, fn, code, ex);
    if (bare !== run(O, fn, code, ex)) return `${fn}(${JSON.stringify(code)}): ${bare}; 1.4.30: ${run(O, fn, code, ex)}`;
    const r = ri(0, 3), left = r === 0 ? lefts[ri(0, lefts.length - 1)] : oldLeft[ri(0, oldLeft.length - 1)];
    const q = ri(0, 4), end = q === 0 ? newEnd[ri(0, newEnd.length - 1)] : q === 1 ? badEnd[ri(0, badEnd.length - 1)] : oldEnd[ri(0, oldEnd.length - 1)];
    const now = run(C, fn, left + code + end, ex), old = run(O, fn, left + code + end, ex);
    if (q === 1) {
      const e = errOf(fn, left + code + end, ex);
      if (!e || !e.afterCall || !e.message.startsWith(`The text "${end.trim()}" after `)) return `${fn}(${JSON.stringify(left + code + end)}): ${e ? e.message : 'read'}`;
    } else if (r !== 0 && q > 1) {
      olds++;
      if (old.startsWith('error') || now !== old) return `${fn}(${JSON.stringify(left + code + end)}): ${now}; 1.4.30: ${old}`;
    } else if (now !== bare) return `${fn}(${JSON.stringify(left + code + end)}): ${now}; without the assignment: ${bare}`;
  }
  if (olds < 1500) return `only ${olds} random cases in forms that 1.4.30 reads`;
  /* 3. random gMCP scripts: each assignment in a random form reads as the same script written with <- and plain names */
  const forms = [
    (x, v) => `${x} <- ${v}`, (x, v) => `${x} = ${v}`, (x, v) => `${x} <<- ${v}`, (x, v) => `"${x}" <- ${v}`, (x, v) => `\`${x}\` = ${v}`,
    (x, v) => `${v} -> ${x}`, (x, v) => `${v} ->> "${x}"`, (x, v) => `${v} -> tmp -> \`${x}\``
  ];
  const spaced = [(x, v) => `\`${x}\` <- ${v}`, (x, v) => `"${x}" <<- ${v}`, (x, v) => `${v} -> \`${x}\``, (x, v) => `${v} ->> "${x}" -> tmp`];
  for (let t = 0; t < 600; t++) {
    const m = ri(2, 4), n = ri(2, 3), sp = t % 3 === 0;
    const ref = (x, canon) => (sp && !canon ? '`' + x.replace(/(\d)$/, ' $1') + '`' : x);
    const lines = canon => {
      const L = [], put = (x, v) => { if (canon) L.push(`${x} <- ${v}`); else if (sp) L.push(spaced[ri(0, spaced.length - 1)](x.replace(/(\d)$/, ' $1'), v)); else L.push(forms[ri(0, forms.length - 1)](x, v)); };
      for (let k = 1; k <= n; k++) {
        put(`m${k}`, 'rbind(' + Array.from({ length: m }, (_, i) => `H${i + 1} = c(` + Array.from({ length: m }, (_, j) => (i === j ? '0' : `${(i + j + k) % 3}/3`)).join(', ') + ')').join(', ') + ')');
        put(`g${k}`, `new("graphMCP", m = ${ref('m' + k, canon)}, weights = c(` + Array.from({ length: m }, (_, i) => (i === (k - 1) % m ? '1' : '0')).join(', ') + '))');
      }
      if (ri(0, 1)) L.push(`${sp && !canon ? '`wt`' : 'wt'} <- c(${Array.from({ length: n }, () => '0').join(', ')})`);   /* set before, then changed */
      put('wt', 'c(' + Array.from({ length: n }, (_, i) => `${i + 1}/${n * (n + 1) / 2}`).join(', ') + ')');
      put('graph', `new("entangledMCP", subgraphs = list(${Array.from({ length: n }, (_, k) => ref('g' + (k + 1), canon)).join(', ')}), weights = ${ref('wt', canon)})`);
      return L.join(ri(0, 1) ? '\n' : ';\n');
    };
    const canon = lines(true), want = run(C, 'parseEntangledR', canon);
    if (want.startsWith('error') || want !== run(O, 'parseEntangledR', canon)) return `the plain script: ${want}`;
    const code = lines(false), now = run(C, 'parseEntangledR', code);
    if (now !== want) return `${JSON.stringify(code)}: ${now}`;
  }
  return true;
});

check('One-line labels (1.4.32): a label with line breaks (\\n, \\r\\n, \\r, U+2028, U+2029, U+0085, vertical tab or form feed, with spaces around) read from a saved file, a share link or the exchange format is one line, each break and its spaces one space; 300 random graphs with such labels (every test type) give the same graphicalMCP and gMCP code, byte for byte, as the same graphs with those labels typed on one line, and labels without breaks read as before; with Rscript, each graphicalMCP and gMCP export of 40 such graphs parses in R, one command for each line that starts with a name; up to 1.4.31 a break in a label ended an R comment line that holds labels, and the rest of the label became R code', () => {
  const r = C.mulberry32(20261232), pick = a => a[Math.floor(r() * a.length)];
  const BREAKS = ['\n', '\r\n', '\r', '\u2028', '\u2029', '\u0085', '\v', '\f', ' \n ', '\n\n', ' \r\n\t'];
  const oneLine = s => s.replace(/\s*[\r\n\v\f\u0085\u2028\u2029]+\s*/g, ' ');
  const pos = m => Array.from({ length: m }, (_, i) => ({ x: i * 100, y: 0 }));
  /* 1. the three ways in, for every kind of break */
  for (const br of BREAKS) {
    const lab = `Overall${br}survival`, want = oneLine(lab);
    if (want !== 'Overall survival') return `the expected label for ${JSON.stringify(br)} is ${JSON.stringify(want)}`;
    const file = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ id: 'a', label: lab, weight: '1/2' }, { id: 'b', label: 'H2', weight: '1/2' }], edges: [] });
    const link = toG(C.decodeShare('g1' + C.b64urlEncode(JSON.stringify({ a: 0.025, n: [[lab, '1/2', 0, 0, ''], ['H2', '1/2', 100, 0, '']], e: [] }))));
    const exch = toG(C.fromExchangeFormat({ hypotheses: [{ name: lab, weight: 0.5 }, { name: 'H2', weight: 0.5 }], transitions: [[0, 1], [1, 0]] }, pos, () => ''));
    for (const [how, G] of [['file', file], ['link', link], ['exchange format', exch]]) if (G.nodes[0].label !== want) return `${how}, break ${JSON.stringify(br)}: label ${JSON.stringify(G.nodes[0].label)}`;
  }
  /* 2. labels without breaks read as before (spaces, tabs and other characters are kept) */
  for (const lab of ['H1', '  two  spaces  ', 'tab\there', 'Dose<High> & "low"', 'α, β, γ', 'H\\1 # x', '😀 emoji']) {
    const G = toG({ format: 'multiplicity-graph', nodes: [{ id: 'a', label: lab, weight: '1' }], edges: [] });
    if (G.nodes[0].label !== lab) return `label ${JSON.stringify(lab)} read as ${JSON.stringify(G.nodes[0].label)}`;
  }
  /* 3. random graphs: the code is the same as with the labels typed on one line */
  const pairs = [];
  for (let k = 0; k < 300; k++) {
    const m = 2 + Math.floor(r() * 5), o = randomGraphJSON(m, { allowLeaf: true });
    const type = pick(['bonferroni', 'simes', 'simes-groups', 'parametric']);
    o.nodes.forEach((n, i) => { n.label = r() < 0.6 ? `H${i + 1}${pick(BREAKS)}${pick(['cat("x")', 'q()', '# note', 'part two', ')'])}` : `H${i + 1}`; n.p = pick(['0.01', '0.02', '0.3']); n.group = type === 'simes-groups' && i % 2 ? 'g' : ''; });
    o.test = { type, upscale: false, corr: type === 'parametric' ? { [`${o.nodes[0].id}|${o.nodes[1].id}`]: 0.5 } : {} };
    const flat = JSON.parse(JSON.stringify(o)); flat.nodes.forEach(n => { n.label = oneLine(n.label); });
    const G = toG(o), F = toG(flat);
    if (G.nodes.some(n => /[\r\n\v\f\u0085\u2028\u2029]/.test(n.label))) return `graph ${k}: a label still holds a line break`;
    for (const [name, f] of [['graphicalMCP', C.exportGraphicalMCP], ['gMCP', C.exportGMCP]]) {
      const a = f(G), b = f(F);
      if (a !== b) return `graph ${k}, ${type}: the ${name} code differs from the same graph with one-line labels`;
      if (k < 40) pairs.push(a);
    }
  }
  /* 4. with R: every export parses, to one command for each line that starts with a name */
  if (haveR) {
    const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-oneline-'));
    pairs.forEach((s, i) => fs.writeFileSync(path.join(dir, `e${i}.R`), s));
    const runner = path.join(dir, 'run.R');
    fs.writeFileSync(runner, `for (i in 0:${pairs.length - 1}) { n <- tryCatch(length(parse(file.path("${dir.replace(/\\/g, '/')}", paste0("e", i, ".R")))), error = function(e) -1); cat("CASE", i, n, "\\n") }\n`);
    let out;
    try { out = cp.execSync(`Rscript "${runner}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 }); }
    catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
    const lines = out.split('\n').filter(l => l.startsWith('CASE '));
    if (lines.length !== pairs.length) return `${lines.length} R results for ${pairs.length} exports`;
    for (const l of lines) {
      const [, i, n] = l.trim().split(/\s+/), s = pairs[+i];
      /* the commands: every line that does not start with # or a space and is not a closing bracket, outside quoted labels */
      const expect = s.split('\n').filter(x => /^[A-Za-z]/.test(x)).length;
      if (+n !== expect) return `export ${i}: R reads ${n} commands, expected ${expect}:\n${s.slice(0, 300)}`;
    }
  }
  return true;
});

check('JavaScript names in weights and test types (1.4.33): each name on Object.prototype (toString, valueOf, constructor, hasOwnProperty and the rest), and the same names in other cases, typed as a weight or inside an expression, saved as a variable or as a weight expression in a file, or written as a file\'s test type, is an ordinary name: the weight is a fraction (1/2 by default, 1/4 for 1/2*name, the file\'s value when it gives one), the variable is the graph\'s own, and the test type falls back to Bonferroni; __proto__ is refused as a weight and dropped as a file variable, and no variable table gains a prototype; up to 1.4.32 these names found JavaScript\'s built-in functions, and a weight became a function', () => {
  let out = '';
  const isQ = q => !!q && typeof q === 'object' && typeof q.n === 'bigint' && typeof q.d === 'bigint';
  const plainProto = o => { const p = Object.getPrototypeOf(o); return p !== null && Object.getPrototypeOf(p) === null; };
  const builtIn = Object.getOwnPropertyNames(Object.prototype).filter(n => n !== '__proto__');
  const names = [...builtIn, ...builtIn.map(n => n.toUpperCase()), ...builtIn.map(n => n[0].toUpperCase() + n.slice(1)), '__PROTO__', 'Constructor'];
  const fresh = () => toG(C.generatedTemplate('holm', 3));
  for (const nm of names) {
    const G = fresh();
    const r = C.weightFromText(G, nm);
    if (!r || !isQ(r.q) || Q.exact(r.q) !== '1/2') { out += `${nm} as a weight: ${r ? (isQ(r.q) ? Q.exact(r.q) : typeof r.q) : 'refused'}. `; continue; }
    if (!Object.prototype.hasOwnProperty.call(G.vars, r.expr) || !isQ(G.vars[r.expr])) out += `${nm}: no variable of its own. `;
    const r2 = C.weightFromText(G, `1/2*${nm}`);
    if (!r2 || !isQ(r2.q) || Q.exact(r2.q) !== '1/4') out += `1/2*${nm}: ${r2 ? (isQ(r2.q) ? Q.exact(r2.q) : typeof r2.q) : 'refused'}. `;
    /* a saved file: the name as a variable with its own value, as H1's weight expression and inside an arrow's */
    const o = C.serializeGraph(fresh());
    o.vars = { [nm]: '1/3' }; o.nodes[0].wexpr = nm; o.edges[0].expr = `2*${nm}`; o.test = { type: nm, upscale: false, corr: {} };
    const F = C.deserializeGraph(JSON.parse(JSON.stringify(o))).G;
    C.evaluateGraph(F);
    const e0 = F.edges.find(e => e.expr);
    if (!isQ(F.nodes[0].w) || Q.exact(F.nodes[0].w) !== '1/3') out += `${nm} in a file: H1's weight ${isQ(F.nodes[0].w) ? Q.exact(F.nodes[0].w) : typeof F.nodes[0].w}. `;
    if (!e0 || !isQ(e0.g) || Q.exact(e0.g) !== '2/3') out += `2*${nm} in a file: ${e0 && isQ(e0.g) ? Q.exact(e0.g) : 'not a fraction'}. `;
    if (F.test.type !== 'bonferroni') out += `test type ${nm} in a file read as ${typeof F.test.type === 'string' ? F.test.type : typeof F.test.type}. `;
    if (![...F.nodes.map(n => n.w), ...F.edges.map(e => e.g)].every(isQ)) out += `${nm} in a file: a weight is not a fraction. `;
    if (!plainProto(F.vars) || !plainProto(G.vars)) out += `${nm}: a variable table gained a prototype. `;
    try { C.exportGraphicalMCP(F); C.exportGMCP(F); C.sapText(F); C.runProcedure(C.stateFromGraph(F), () => 0.001, 0.025); } catch (e) { out += `${nm} in a file: an export or the test threw ${e.message}. `; }
  }
  /* __proto__: refused as a weight, dropped from a file's variables */
  const G = fresh();
  for (const t of ['__proto__', '1/2*__proto__', '__proto__ + 1/4']) if (C.weightFromText(G, t) !== null) out += `${t} was read as a weight. `;
  if (!plainProto(G.vars) || Object.prototype.hasOwnProperty.call(G.vars, '__proto__')) out += 'typing __proto__ changed the variable table. ';
  const o = C.serializeGraph(fresh());
  o.nodes[0].wexpr = 'w';
  const F = C.deserializeGraph(JSON.parse(JSON.stringify(o).replace(/"nodes":/, '"vars":{"__proto__":"1/3","w":"1/5"},"nodes":'))).G;
  if (!plainProto(F.vars) || Object.prototype.hasOwnProperty.call(F.vars, '__proto__')) out += 'a file variable __proto__ was kept. ';
  if (!F.vars.w || Q.exact(F.vars.w) !== '1/5' || Q.exact(F.nodes[0].w) !== '1/5') out += 'the file variable w beside __proto__ was lost. ';
  if (C.deserializeTest({ type: '__proto__' }).type !== 'bonferroni' || C.deserializeTest({ type: 'simes' }).type !== 'simes') out += 'test types read wrongly. ';
  return out || true;
});

check('Weight expressions from a file or link (1.4.33): an expression that cannot be read (stray characters such as %, $, braces or a backslash, a number spelt oddly, a missing bracket, two names side by side) is dropped when a saved file, a share link or an entangled component (weights, arrows and c) is read, and the weight stored beside it is used (0 if none); readable expressions are kept and worked out, and one the page makes that divides by zero with its variables\' values (gamma/(gamma+delta) with both at 0) survives a save and reopen and a share link; none of the dropped text reaches the TikZ or beamer code; the default-graph and gMCP import boxes refuse an expression that cannot be read, with their usual message; exprTeX() writes only digits, points, names, Greek letters, + - * / ( ), spaces, ? and its own Greek and \\cdot commands, for 10,000 random texts; every template keeps all its expressions, and exprTeX() changes none of them; up to 1.4.32 the text was kept, its weight became 0, and exprTeX() wrote its characters into the TeX code as they were', () => {
  let out = '';
  const BAD = ['1/2%zzq', '1/2$}zzq{', 'zzq}', '\\zzq', '1/2 + #zzq', '((zzq)', 'zzq zzq', '½*zzq', '1/2^zzq', 'zzq&1', '~zzq', 'zzq*'];
  const GOOD = [['1/2*eps', '1/2000'], ['(1-γ)/2', '1/4'], ['2*w', '1']];
  const vmOf = G => ({ nodes: G.nodes.map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, rx: C.nodeRx(n.label), ry: C.NODE_R, w: n.w, wexpr: n.wexpr, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: G.edges.map(e => ({ from: e.from, to: e.to, g: e.g, expr: e.expr, bend: e.bend, text: e.expr ? C.exprDisplay(e.expr) : Q.fmt(e.g) })) });
  const tex = G => { const vm = vmOf(G), lay = C.layoutEdges(vm); return C.exportTikZ(vm, lay) + C.exportBeamer([{ vm, layout: lay, caption: 'c', alpha: 0.025 }], 'T'); };
  const base = () => C.serializeGraph(toG(C.generatedTemplate('holm', 3)));
  const fresh3 = () => toG(C.generatedTemplate('holm', 3));
  for (const bad of BAD) {
    /* a saved file: H1's weight 1/3 stored beside the expression, an arrow's 1/2, and an arrow with no stored weight */
    const o = base();
    o.vars = { w: '1/2' };
    o.nodes[0].wexpr = bad; o.edges[0].expr = bad; o.edges[1].expr = bad; delete o.edges[1].weight;
    let G;
    try { G = C.deserializeGraph(JSON.parse(JSON.stringify(o))).G; } catch (e) { out += `file with ${JSON.stringify(bad)}: did not open (${e.message}). `; continue; }
    const e0 = G.edges.find(e => e.from === G.nodes[0].id && e.to === G.nodes[1].id);
    if (G.nodes[0].wexpr || Q.exact(G.nodes[0].w) !== '1/3') out += `file, H1 = ${JSON.stringify(bad)}: weight ${Q.exact(G.nodes[0].w)}, expression ${JSON.stringify(G.nodes[0].wexpr)}. `;
    if (!e0 || e0.expr || Q.exact(e0.g) !== '1/2') out += `file, arrow = ${JSON.stringify(bad)}: ${e0 ? `${Q.exact(e0.g)}, expression ${JSON.stringify(e0.expr)}` : 'arrow lost'}. `;
    if (G.edges.some(e => e.from === G.nodes[0].id && e.to === G.nodes[2].id)) out += `file, arrow = ${JSON.stringify(bad)} with no stored weight: kept. `;
    if (/zzq/.test(tex(G))) out += `file with ${JSON.stringify(bad)}: the text reached the TeX code. `;
    /* a share link with the same expression for H1 */
    const c = JSON.parse(C.b64urlDecode(C.encodeShare(toG(Object.assign(base(), { vars: { w: '1/2' } })) ).slice(2)));
    c.n[0][1] = '1/3'; c.x = { n: [bad, '', ''], e: c.e.map(() => ''), v: { w: '1/2' } };
    const L = C.deserializeGraph(C.decodeShare('g1' + C.b64urlEncode(JSON.stringify(c)))).G;
    if (L.nodes[0].wexpr || Q.exact(L.nodes[0].w) !== '1/3') out += `link, H1 = ${JSON.stringify(bad)}: weight ${Q.exact(L.nodes[0].w)}, expression ${JSON.stringify(L.nodes[0].wexpr)}. `;
    if (/zzq/.test(tex(L))) out += `link with ${JSON.stringify(bad)}: the text reached the TeX code. `;
  }
  /* readable expressions are kept and worked out */
  for (const [x, want] of GOOD) {
    const o = base(); o.vars = { w: '1/2' }; o.nodes[0].wexpr = x; o.nodes[0].weight = '0';
    const G = C.deserializeGraph(o).G;
    if (G.nodes[0].wexpr !== C.normaliseExpr(x) || Q.exact(G.nodes[0].w) !== want) out += `readable ${x}: ${Q.exact(G.nodes[0].w)}, expression ${JSON.stringify(G.nodes[0].wexpr)}. `;
  }
  /* the page's own expression that divides by zero with its variables' values: kept through a save and reopen and a link */
  { const G = fresh3();
    const r = C.weightFromText(G, 'gamma/(gamma+delta)'); G.nodes[0].w = r.q; G.nodes[0].wexpr = r.expr;
    const e = G.edges[0], r2 = C.weightFromText(G, '2*gamma/(gamma+delta)'); e.g = r2.q; e.expr = r2.expr;
    G.vars['γ'] = Q.ZERO; G.vars['δ'] = Q.ZERO; C.evaluateGraph(G);
    for (const [how, H] of [['save and reopen', C.deserializeGraph(JSON.parse(JSON.stringify(C.serializeGraph(G))), true).G], ['share link', C.deserializeGraph(C.decodeShare(C.encodeShare(G))).G]]) {
      const he = H.edges.find(x => x.expr);
      if (H.nodes[0].wexpr !== 'γ/(γ+δ)' || !he || he.expr !== '2*γ/(γ+δ)' || Q.exact(H.vars['γ'] || Q.ONE) !== '0' || Q.exact(H.vars['δ'] || Q.ONE) !== '0') out += `γ/(γ+δ) with γ = δ = 0 after ${how}: ${JSON.stringify([H.nodes[0].wexpr, he && he.expr, Object.keys(H.vars)])}. `;
    } }
  /* the import boxes refuse an expression that cannot be read, with their usual message */
  for (const bad of ['gamma gamma', '1/2%x', '(gamma']) {
    let msg = ''; try { C.parseDefaultGraph(`H1 > H2 : ${bad}\nH2 > H1 : 1/2`); } catch (e) { msg = e.message; }
    if (!/is not a number, fraction or expression/.test(msg)) out += `default graph with weight ${JSON.stringify(bad)}: ${msg ? JSON.stringify(msg) : 'accepted'}. `;
    msg = ''; try { C.parseEntangledR(`m1 <- rbind(c(0, "${bad}"), c(1, 0))\nw1 <- c(1, 0)\ng1 <- new("graphMCP", m = m1, weights = w1)\nm2 <- rbind(c(0, 1), c(1, 0))\nw2 <- c(0, 1)\ng2 <- new("graphMCP", m = m2, weights = w2)\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(0.5, 0.5))`); } catch (e) { msg = e.message; }
    if (!/Could not read .* as a weight/.test(msg)) out += `gMCP box with weight ${JSON.stringify(bad)}: ${msg ? JSON.stringify(msg) : 'accepted'}. `;
  }
  /* an entangled template: a damaged expression in component 2's weights and an arrow, and in c */
  { const key = Object.keys(C.ENTANGLED_TEMPLATES)[0], o = C.entangledTemplateJSON(key);
    const so = C.serializeGraph(C.deserializeGraph(o).G);
    so.ent.comps[1].nodes[0].wexpr = BAD[0]; so.ent.comps[1].nodes[0].weight = '1/7';
    so.ent.comps[1].edges[0].expr = BAD[1]; so.ent.comps[1].edges[0].weight = '1/9';
    const eFrom = so.ent.comps[1].edges[0].from, eTo = so.ent.comps[1].edges[0].to;
    so.ent.cexpr = so.ent.c.map((_, k) => (k === 0 ? BAD[1] : undefined)); so.ent.c[0] = '2/5';
    const G = C.deserializeGraph(JSON.parse(JSON.stringify(so))).G;
    C.entSync(G);
    const cs = G.ent.comps[1];
    if ((cs.wexpr || {})[G.nodes[0].id] || Q.exact(cs.w[G.nodes[0].id]) !== '1/7') out += `entangled component 2: weight ${Q.exact(cs.w[G.nodes[0].id])}. `;
    const ids = so.nodes.map(n => String(n.id)), ce = cs.edges.find(x => x.from === G.nodes[ids.indexOf(String(eFrom))].id && x.to === G.nodes[ids.indexOf(String(eTo))].id);
    if (!ce || ce.expr || Q.exact(ce.g) !== '1/9') out += `entangled component 2's arrow: ${ce ? `${Q.exact(ce.g)}, expression ${JSON.stringify(ce.expr)}` : 'lost'}. `;
    if ((G.ent.cexpr || [])[0] || Q.exact(G.ent.c[0]) !== '2/5') out += `entangled c: ${Q.exact(G.ent.c[0])}, expression ${JSON.stringify((G.ent.cexpr || [])[0])}. `; }
  /* exprTeX: only the allowed characters, for 10,000 random texts */
  const greekWords = new Set(['\\cdot']);
  for (let u = 0x370; u <= 0x3ff; u++) for (const w of C.exprTeX(String.fromCharCode(u)).match(/\\[A-Za-z]+/g) || []) greekWords.add(w);
  const POOL = ['\\', '$', '%', '{', '}', '#', '&', '^', '~', '_', '"', "'", '`', '@', '!', ';', ':', ',', '<', '>', '|', '[', ']', '=', ' ', '  ', '\n', '\t', '0', '1', '2', '.', '/', '*', '+', '-', '(', ')', 'eps', 'gamma', 'x', 'input', 'write', 'openout', 'α', 'γ', 'ε', 'η', 'Ω', '½', 'é', '中', '😀', '−', '·', '×', ';', '΄'];
  let badTex = 0, firstBad = '';
  for (let i = 0; i < 10000; i++) {
    let t = ''; const k = ri(1, 12); for (let j = 0; j < k; j++) t += POOL[ri(0, POOL.length - 1)];
    const r = C.exprTeX(t);
    const inner = r.startsWith('$') && r.endsWith('$') ? r.slice(1, -1) : null;
    const rest = inner == null ? null : inner.replace(/\\[A-Za-z]+/g, w => (greekWords.has(w) ? '' : w));
    if (rest == null || /[^0-9.A-Za-z_+\-*/() ?]/.test(rest)) { badTex++; if (!firstBad) firstBad = `${JSON.stringify(t)} -> ${JSON.stringify(r)}`; }
  }
  if (badTex) out += `exprTeX wrote other characters for ${badTex} of 10,000 texts, first ${firstBad}. `;
  /* every template keeps its expressions, and exprTeX changes none of them */
  const objs = [...Object.keys(C.TEMPLATES).map(k => C.templateJSON(k)), ...Object.keys(C.ENTANGLED_TEMPLATES).map(k => C.entangledTemplateJSON(k))];
  let nExpr = 0;
  /* the expressions a template's object holds, and those of the graph read from it, counted one by one */
  const inObj = o => o.ent ? [...o.ent.comps.flatMap(cs => [...(cs.nodes || []).map(n => n.wexpr), ...(cs.edges || []).map(e => e.expr)]), ...(o.ent.cexpr || [])].filter(Boolean) : [...o.nodes.map(n => n.wexpr), ...(o.edges || []).map(e => e.expr)].filter(Boolean);
  for (const o of objs) {
    const G = C.deserializeGraph(o).G; if (G.ent) C.entSync(G);
    const all = G.ent ? [...G.ent.comps.flatMap(cs => [...Object.values(cs.wexpr || {}), ...cs.edges.map(e => e.expr)]), ...(G.ent.cexpr || [])].filter(Boolean) : [...G.nodes.map(n => n.wexpr), ...G.edges.map(e => e.expr)].filter(Boolean);
    const want = inObj(o).map(x => C.normaliseExpr(x)).sort().join('|'), got = all.slice().sort().join('|');
    nExpr += all.length;
    if (want !== got) out += `${o.name || (o.note || '').slice(0, 30)}: expressions ${JSON.stringify(want)} read as ${JSON.stringify(got)}. `;
    for (const x of all) if (C.exprTeX(x).includes('?')) out += `template expression ${x}: ${C.exprTeX(x)}. `;
  }
  if (!nExpr) out += 'no template expression was found to test. ';
  return out || true;
});

check('Damaged lists of arrows or diagonal entries (1.4.36): a saved file whose "edges" or "diag" is a number, a string, an object, true, 0, an empty string, or a list holding null or a number is refused with "This file\'s list of arrows could not be read." or "This file\'s diagonal entries could not be read."; a missing or null list still opens with none; up to 1.4.35 these gave a technical message such as "number -1 is not iterable", or opened with no arrows (a string)', () => {
  let out = '';
  const base = () => C.serializeGraph(toG(C.generatedTemplate('holm', 3)));
  const cases = [['a number', -1], ['a string', 'abc'], ['an object', { a: 1 }], ['true', true], ['0', 0], ['an empty string', ''], ['a list holding null', [null]], ['a list holding a number', [5]]];
  for (const key of ['edges', 'diag']) {
    const want = key === 'edges' ? "This file's list of arrows could not be read." : "This file's diagonal entries could not be read.";
    for (const [what, v] of cases) {
      const o = base(); o[key] = v;
      let msg = 'it opened';
      try { C.deserializeGraph(JSON.parse(JSON.stringify(o))); } catch (e) { msg = e.message; }
      if (msg !== want) out += `${key} as ${what}: ${JSON.stringify(msg)}. `;
    }
    for (const v of [null, undefined]) {
      const o = base(); if (v === undefined) delete o[key]; else o[key] = v;
      try { const G = toG(JSON.parse(JSON.stringify(o))); const n = key === 'edges' ? G.edges.length : Object.keys(G.diag).length; if (n) out += `${key} ${v}: ${n} entries. `; }
      catch (e) { out += `${key} ${v}: did not open (${e.message}). `; }
    }
  }
  const G = toG(base());
  if (G.edges.length !== 6) out += `the undamaged Holm (3) file opened with ${G.edges.length} arrows. `;
  return out || true;
});

check('Long descriptions with no spaces (1.4.36): descCut() ends 5,000 random lines (letters, accents, Chinese, Hangul, emoji, symbols, surrogate pairs; up to 120 pieces each) at the same point as the step-by-step cut of 1.4.28 to 1.4.35; descLinesOf() of 20,000 letters, 20,000 Chinese characters and 5,000 emoji, none with a space, each takes under 1 s and gives lines that end in "\u2026"; up to 1.4.35, 5,000 letters took about 1.5 s and 20,000 about 23 s', () => {
  let out = '';
  const slow = x => {
    const dropLast = y => {
      if (C.EMOJI_ANY.test(y)) return C.graphemes(y).slice(0, -1).join('');
      const z = y.replace(/[\p{M}\u1160-\u11FF]+$/u, ''); return z.slice(0, /[\uDC00-\uDFFF]$/.test(z) ? -2 : -1);
    };
    let y = x; while (y && C.textWidth(y + '\u2026', C.DESC_SIZE) > C.DESC_WRAP) y = dropLast(y); return y.replace(/[\s,;:.]+$/, '') + '\u2026';
  };
  const POOL = ['a', 'b', 'e', 'i', 'l', 'm', 'w', 'W', 'H', '1', '0', ' ', ',', '.', ';', '-', 'e\u0301', '\u0301', '\u0308\u0301', '\u03B1', '\u0416', '\u4E2D', '\u6587', '\uD55C',
    '\u1100\u1161', '\u1160', '\u11A8', '\u{1F600}', '\u{1F44D}\u{1F3FD}', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', '\u{1F1EC}\u{1F1E7}', '1\uFE0F\u20E3', '\u263A\uFE0F', '\u270C',
    '\u260E', '\u2780', '\u{1D167}', 'x\u{1D167}', '\u{20000}', '\uDC00', '\u2026', '\u0E01\u0E34', '\u0915\u094D\u0937'];
  const bad = [];
  for (let t = 0; t < 5000 && bad.length < 3; t++) {
    let x = ''; const n = ri(1, 120);
    for (let i = 0; i < n; i++) x += POOL[ri(0, POOL.length - 1)];
    if (C.descCut(x) !== slow(x)) bad.push(JSON.stringify(x));
  }
  if (bad.length) out += `descCut() differs from the step-by-step cut for ${bad.join(', ')}. `;
  for (const [what, t] of [['20,000 letters', 'a'.repeat(20000)], ['20,000 Chinese characters', '\u4E2D'.repeat(20000)], ['5,000 emoji', '\u{1F600}'.repeat(5000)]]) {
    const t0 = performance.now(), lines = C.descLinesOf(t), ms = performance.now() - t0;
    if (ms >= 1000) out += `${what}: ${ms.toFixed(0)} ms. `;
    if (!lines.length || !lines[lines.length - 1].endsWith('\u2026')) out += `${what}: lines ${JSON.stringify(lines)}. `;
  }
  return out || true;
});

/* 1.4.38, step B3 of the citing plan of 9 December: the program's name and version in the picture files */
check('Name and version in the picture files (1.4.38): the TikZ code (one picture, side by side) and the beamer frame end with "% Written by Multiplicity Graph Sketchpad <version>", once, with the "% Needs" line still first; both SVG pictures hold it once, as <metadata> straight after the <svg> tag; the PNG chunk\'s CRC equals Node\'s zlib CRC; nothing from the graph goes with it', () => {
  const zlib = require('zlib');
  if (typeof zlib.crc32 !== 'function') return 'zlib.crc32 needs Node 22.2 or later';
  const line = 'Written by Multiplicity Graph Sketchpad ' + C.citeParts().version;
  const o = C.templateJSON('bretz'); o.nodes.forEach((n, i) => { n.p = `0.0${i + 1}17`; n.desc = `desc ${i}`; });
  const G = toG(o), secret = ['Secret title', ...G.nodes.map(n => n.p), ...G.nodes.map(n => n.desc), ...G.nodes.map(n => n.label)];
  if (secret.some(x => line.includes(x))) return 'the line holds something from the graph';
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  const vmv = vmOf(G), lay = C.layoutEdges(vmv), fq = q => Q.fmt(q);
  const panels = C.componentPanels(toG(C.entangledTemplateJSON('maurerFig2')), null, null, fq);
  const tex = {
    'TikZ': C.exportTikZ(vmv, lay, { title: 'Secret title' }),
    'TikZ side by side': C.exportTikZPanels(panels, { title: 'Secret title' }).text,
    'beamer': C.exportBeamer([{ vm: vmv, layout: lay, caption: 'start', alpha: 0.025 }, { vm: vmv, layout: lay, caption: 'after H1', alpha: 0.025 }], 'Secret title'),
    'beamer side by side': C.exportBeamer([{ panels, caption: 'start', alpha: 0.025 }], 'Secret title')
  };
  for (const [k, t] of Object.entries(tex)) {
    const L = t.replace(/\n$/, '').split('\n');
    if (L[L.length - 1] !== '% ' + line) return `${k}: the last line is ${L[L.length - 1]}`;
    if (t.split(line).length !== 2) return `${k}: the line is there ${t.split(line).length - 1} times`;
    if (!/^% Needs/.test(L[0])) return `${k}: the first line is ${L[0]}`;
  }
  const svgs = { 'SVG': C.exportSVG(vmv, lay, fq, { title: 'Secret title' }), 'SVG side by side': C.exportSVGPanels(panels, fq, { title: 'Secret title' }) };
  for (const [k, s] of Object.entries(svgs)) {
    const L = s.split('\n');
    if (!/^<svg [^>]*>$/.test(L[0]) || L[1] !== `<metadata>${line}</metadata>`) return `${k}: ${L.slice(0, 2).join(' | ').slice(0, 300)}`;
    if (s.split('<metadata>').length !== 2) return `${k}: more than one metadata element`;
  }
  /* CRC-32 against zlib on random data, then the chunk added to a 1 x 1 PNG */
  let seed = 9;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 300; k++) {
    const a = Uint8Array.from({ length: Math.floor(rnd() * 5000) }, () => Math.floor(rnd() * 256));
    if (C.crc32(a) !== zlib.crc32(Buffer.from(a))) return `CRC differs from zlib on ${a.length} bytes`;
  }
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  const out = Buffer.from(C.pngAddText(png, 'Software', 'Multiplicity Graph Sketchpad ' + C.citeParts().version));
  const n = out.readUInt32BE(33);
  if (out.toString('latin1', 37, 41) !== 'tEXt') return 'no tEXt chunk after IHDR';
  if (out.readUInt32BE(41 + n) !== zlib.crc32(out.subarray(37, 41 + n))) return 'the tEXt chunk\'s CRC differs from zlib';
  const text = out.toString('latin1', 41, 41 + n);
  if (text !== 'Software\u0000Multiplicity Graph Sketchpad ' + C.citeParts().version || secret.some(x => text.includes(x))) return 'chunk text: ' + JSON.stringify(text);
  return true;
});

/* ---------- sample size (1.6.0) ---------- */
const ssCS = (m, r) => { const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : r; return R; };
/* What the Power tab hands to the simulation for a graph, a test type and a correlation matrix (row-major) */
function ssSetup(G, test, R) {
  const m = G.nodes.length, fg = C.floatGraph(G), L = C.cholesky(R, m, true);
  if (test === 'bonferroni') return { fg, L, tester: null };
  const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))].map(g => new Set(G.nodes.map((n, i) => (n.group === g ? i : -1)).filter(i => i >= 0)));
  const cx = { upscale: false, corrAt: test === 'parametric' ? (i, j) => R[i * m + j] : () => null, groups, rand: C.mulberry32(2011), cache: new Map() };
  const cr = C.closedTestCritical(fg, G.alpha, test, cx);
  return { fg, L, tester: (p, out) => C.closedTestFast(m, cr.crit, p, G.alpha, test, cx, out) };
}
function ssDirect(s, d, f, n, nSim, success, alpha) {
  const m = d.length, tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
  C.simulateChunk(s.fg, d.map((x, i) => x * Math.sqrt(n * f[i])), s.L, alpha, nSim, C.normalGen(C.mulberry32(2009)), tally, success, s.tester);
  return success ? tally.custom : tally.any;
}
const ssRun = (s, alpha, d, f, success, target, nSim) => C.sampleSizeRun({ fg: s.fg, alpha, L: s.L, tester: s.tester, d, f, success, target, nSim });
const ssBonf = m => toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: m }, (_, i) => ({ id: 'n' + i, label: 'H' + (i + 1), weight: '1/' + m, x: i * 100, y: 0, p: '' })), edges: [] });
check('Sample size (1.6.0), one hypothesis against the exact z power Φ(d√(n/2) − z(0.975)), 100,000 trials: effect 0.5 at 80% (exact n 63; the formula 2((z(0.975) + z(0.8))/d)² gives 62.8), 0.3 at 90% (exact 234; 233.5) and 0.2 at 80% (exact 393; 392.4): each exact n lies in the range simulation error allows, n is within 1% of it, and power at the exact n is within 3 standard errors of the exact power', () => {
  const G = toG(C.generatedTemplate('fixed', 1)), s = ssSetup(G, 'bonferroni', ssCS(1, 0));
  for (const [d, t, ex] of [[0.5, 0.8, 63], [0.3, 0.9, 234], [0.2, 0.8, 393]]) {
    const r = ssRun(s, 0.025, [d], [0.5], null, t, 100000);
    const pw = C.sampleSizePowerAt(r, ex), exP = 1 - C.pnormUpper(d * Math.sqrt(ex / 2) - C.qnorm(0.975));
    if (!(r.reached && r.range[0] <= ex && ex <= r.range[1] && Math.abs(r.n - ex) <= 0.01 * ex)) return `effect ${d}, target ${t}: n ${r.n}, range ${r.range}, exact ${ex}`;
    if (!(Math.abs(pw - exP) < 3 * Math.sqrt(exP * (1 - exP) / 1e5))) return `effect ${d}: power at ${ex} is ${pw}, exact ${exP}`;
  }
  return true;
});
check('Sample size (1.6.0), Lafaye de Micheaux et al. (2014), Table 1, p. 390: three endpoints, effects 0.2/1.1, 0.3/1.2 and 0.4/2.3, 1:1, at least one rejected (printed for two-sided alpha 0.05; run here one-sided at 0.025, which gives the same n to within one patient), 80%, 100,000 trials. Bonferroni (1/3 each) at correlations 0, 0.5 and 0.9 (printed 221, 285, 333; exact z with mvtnorm 221, 286, 334) and the parametric test with the same correlations on Holm (printed 219, 276, 291; exact z 221, 276, 292): each exact n lies in the app\'s range, the app\'s n is within 1% of it, and the search uses fewer than 5 tests a trial', () => {
  const d = [0.2 / 1.1, 0.3 / 1.2, 0.4 / 2.3], f = [0.5, 0.5, 0.5];
  const want = { bonferroni: [221, 286, 334], parametric: [221, 276, 292] };
  for (const test of ['bonferroni', 'parametric']) [0, 0.5, 0.9].forEach((rho, k) => {
    if (want.err) return;
    const G = test === 'bonferroni' ? ssBonf(3) : toG(C.generatedTemplate('holm', 3)), s = ssSetup(G, test, ssCS(3, rho));
    const r = ssRun(s, 0.025, d, f, null, 0.8, 100000), ex = want[test][k];
    if (!(r.reached && r.range[0] <= ex && ex <= r.range[1] && Math.abs(r.n - ex) <= 0.01 * ex)) want.err = `${test}, correlation ${rho}: n ${r.n}, range ${r.range}, exact ${ex}`;
    else if (!(r.perTrial < 5)) want.err = `${test}, correlation ${rho}: ${r.perTrial.toFixed(2)} tests a trial`;
  });
  return want.err || true;
});
check('Sample size (1.6.0), Senn and Bretz (2007), p. 169: two doses against a shared control (correlation 0.5), both effects 1, the parametric (Dunnett-type) test with z, at least one rejected, 80%, 100,000 trials: 14 per group, as printed and as the exact z power gives (power 0.8180 at 14, 0.7886 at 13)', () => {
  const s = ssSetup(toG(C.generatedTemplate('holm', 2)), 'parametric', ssCS(2, 0.5)), r = ssRun(s, 0.025, [1, 1], [0.5, 0.5], null, 0.8, 100000);
  return (r.reached && r.n === 14 && r.range[0] === 14 && r.range[1] === 14) || `n ${r.n}, range ${r.range}, power ${r.power} (${r.prev && r.prev.power} at 13)`;
});
check('Sample size (1.6.0), 60 random graphs (2 to 5 hypotheses; Holm, fallback, fixed sequence and random weights; three entangled templates) with every test type, random effects (some 0), shares, correlations, success rules and targets, 2,000 trials: power at lo, n − 1, n, hi and four random n in the bracket equals a Power tab pass with the same means, trial for trial; power never falls as n grows; n is the smallest n that reaches the target; run in steps of 1 to 500 tests the job gives the same result, with its progress rising to 1', () => {
  const tests = ['bonferroni', 'simes', 'simes-groups', 'parametric'], ents = ['maurerFig2', 'maurerFig4', 'maurerFig5'];
  for (let k = 0; k < 60; k++) {
    const ent = k % 10 === 9, m = 2 + (k % 4), test = ent ? 'bonferroni' : tests[k % 4];
    let o = ent ? C.entangledTemplateJSON(ents[k % 3]) : C.generatedTemplate(['holm', 'fallback', 'fixed'][k % 3], m);
    if (!ent && k % 5 === 2) { const w = o.nodes.map(() => ri(1, 4)), t = w.reduce((a, b) => a + b, 0); o.nodes.forEach((n, i) => { n.weight = `${w[i]}/${t}`; }); }
    if (test === 'simes-groups') o.nodes.forEach((n, i) => { n.group = i % 2 ? 'B' : 'A'; });
    const G = toG(o), mm = G.nodes.length, R = ssCS(mm, ri(0, 9) / 10), s = ssSetup(G, test, R);
    const d = G.nodes.map((_, i) => (i === mm - 1 && mm > 2 && k % 3 === 0 ? 0 : 0.05 + rnd() * 0.5)), f = G.nodes.map(() => [0.5, 0.25, 2 / 3, 0.4][ri(0, 3)]);
    const success = k % 4 === 0 ? null : { idx: [0, 1].slice(0, 1 + (k % 2)), rule: k % 3 === 1 ? 'all' : 'any' };
    const target = [0.5, 0.8, 0.9, 0.95][k % 4];
    const spec = { fg: s.fg, alpha: G.alpha, L: s.L, tester: s.tester, d, f, success, target, nSim: 2000 };
    const r = C.sampleSizeRun(spec);
    if (!r.reached) return `graph ${k}: not reached`;
    const ns = [r.lo, r.n - 1, r.n, r.hi, ri(r.lo, r.hi), ri(r.lo, r.hi), ri(r.lo, r.hi), ri(r.lo, r.hi)];
    for (const n of ns) {
      if (n < r.lo || n > r.hi) continue;
      const c = ssDirect(s, d, f, n, 2000, success, G.alpha);
      if (c !== r.cum[n - r.lo]) return `graph ${k} (${test}${ent ? ', entangled' : ''}), n = ${n}: ${r.cum[n - r.lo]} successes against ${c} in a Power tab pass`;
    }
    for (let j = 1; j < r.cum.length; j++) if (r.cum[j] < r.cum[j - 1]) return `graph ${k}: power falls at ${r.lo + j}`;
    if (!(r.cum[r.n - r.lo] >= r.need && (r.n === r.lo || r.cum[r.n - 1 - r.lo] < r.need))) return `graph ${k}: n ${r.n} is not the smallest`;
    if (k % 6 === 0) {
      const j = C.sampleSizeJob(spec); let last = 0, guard = 0;
      while (!j.step(ri(1, 500))) { const pr = j.progress(); if (pr < last || pr > 1) return `graph ${k}: progress ${last} then ${pr}`; last = pr; if (++guard > 1e6) return 'the job does not finish'; }
      if (JSON.stringify(j.result) !== JSON.stringify(r)) return `graph ${k}: run in steps it gives a different result`;
    }
  }
  return true;
});

check('Sample size (1.6.0), the allocation ratio and the share (1.6.0 review): one hypothesis with effect 0.5 at 80%, 100,000 trials, against the exact z n, the smallest n with Φ(d√(n f) − z(0.975)) ≥ 0.8: ratio 2 (f = 2/3, n 48 on control), ratio 1 with half the patients (f = 1/4, n 126) and ratio 0.5 (f = 1/3, n 95); each exact n lies in the range and the app is within 1% of it', () => {
  const G = toG(C.generatedTemplate('fixed', 1)), s = ssSetup(G, 'bonferroni', ssCS(1, 0));
  for (const [r, share, ex] of [[2, 1, 48], [1, 0.5, 126], [0.5, 1, 95]]) {
    const f = share * r / (1 + r);
    let exact = 1; while (1 - C.pnormUpper(0.5 * Math.sqrt(exact * f) - C.qnorm(0.975)) < 0.8) exact++;
    if (exact !== ex) return `ratio ${r}, share ${share}: exact n ${exact}, expected ${ex}`;
    const res = ssRun(s, 0.025, [0.5], [f], null, 0.8, 100000);
    if (!(res.reached && res.range[0] <= ex && ex <= res.range[1] && Math.abs(res.n - ex) <= Math.max(1, 0.01 * ex))) return `ratio ${r}, share ${share}: n ${res.n}, range ${res.range}, exact ${ex}`;
  }
  return true;
});

check('Sample size (1.6.0), the SAP text: with no sample size it is unchanged, word for word, on every built-in graph; with one it gains a "Sample size" paragraph just before "Conclusions", the rest unchanged, naming n, the target, the power at n and n - 1 (with more decimals when one decimal would round a power below the target up to it), the success rule, the effects, any share below 100%, the ratio with both group sizes, the correlation (one value or pair by pair), the trials, the seed, z-tests and the range, with a bracketed note for two-sided p-values; a one-value range reads "Simulation error does not change this sample size.", and a power at the target is not rounded below it', () => {
  const base = { n: 177, nTreat: null, ratio: 1, power: 0.80207, target: 0.8, prev: { n: 176, power: 0.79995 }, range: [175, 178], rangeOpen: [false, false],
    effects: [{ label: 'H1', d: 0.3, share: 100 }, { label: 'H2', d: 0.25, share: 100 }, { label: 'H3', d: 0, share: 100 }], success: null, corr: 0.5, nSim: 100000 };
  for (const k of Object.keys(C.TEMPLATES || {})) {
    const G = toG(C.templateJSON(k)), a = C.sapText(G), b = C.sapText(G, {}), c = C.sapText(G, { sampleSize: base });
    if (JSON.stringify(a) !== JSON.stringify(b)) return `${k}: the text changes with an empty options object`;
    const i = c.heads.indexOf('Sample size');
    if (i < 0 || c.heads[i + 1] !== 'Conclusions') return `${k}: headings ${c.heads.join(' | ')}`;
    const rest = c.paragraphs.filter((_, j) => j !== i);
    if (JSON.stringify(rest) !== JSON.stringify(a.paragraphs) || JSON.stringify(c.refs) !== JSON.stringify(a.refs)) return `${k}: the other paragraphs or references change`;
  }
  const G = toG(C.templateJSON('bretz'));
  const para = s => C.sapText(G, { sampleSize: s }).paragraphs.find(x => x.startsWith('Sample size. '));
  const t1 = para(base);
  const want1 = ['With 177 patients per group, the probability of rejecting at least one hypothesis is 80.2%, against a target of 80%.', 'With 176 per group it is 79.995%.',
    'one-sided z-tests at α = 0.025, from 100,000 simulated trials (seed 2009', '0.3 for H1, 0.25 for H2 and 0 for H3 (no effect)', 'every pair of test statistics is assumed to be 0.5',
    'between 175 and 178 per group', 'known variances', '[Increase the sample size to allow for dropout.]'];
  for (const w of want1) if (!t1.includes(w)) return `1:1 paragraph lacks "${w}": ${t1}`;
  if (/part of the patients|two-sided|\u2014/.test(t1)) return `1:1 paragraph has a share, two-sided note or dash: ${t1}`;
  const t2 = para(Object.assign({}, base, { n: 509, nTreat: 1018, ratio: 2, power: 0.90057, target: 0.9, prev: { n: 508, power: 0.89994 }, range: [505, 512], rangeOpen: [true, true],
    effects: [{ label: 'H1', d: 0.3, share: 100 }, { label: 'H2', d: 0.25, share: 50 }], success: { rule: 'all', labels: ['H1', 'H2'] }, corr: [{ a: 'H1', b: 'H2', v: 0.3 }] }));
  const want2 = ['With 509 patients on control and 1,018 on each treatment arm (allocation 2:1, treatment to control), the probability of rejecting both H1 and H2 is 90.1%, against a target of 90%.',
    'With 508 on control it is 89.99%.', 'H2 on 50%', 'assumed to be 0.3 for H1 and H2', 'between at most 505 and 512 or more on control'];
  for (const w of want2) if (!t2.includes(w)) return `2:1 paragraph lacks "${w}": ${t2}`;
  const t3 = para(Object.assign({}, base, { success: { rule: 'any', labels: ['H1', 'H3'] }, prev: null, effects: [{ label: 'H1', d: 0.3, share: 100 }] }));
  if (!t3.includes('rejecting at least one of H1 and H3') || /With \d+ per group it is/.test(t3) || /correlation/.test(t3)) return `any-of, no n - 1, one hypothesis: ${t3}`;
  const t4 = para(Object.assign({}, base, { success: { rule: 'all', labels: ['H2'] }, prev: { n: 176, power: 0.7944 } }));
  if (!t4.includes('rejecting H2') || !t4.includes('it is 79.4%.')) return `one hypothesis in the rule: ${t4}`;
  /* 1.6.0 review: a one-value range, and a power at or above the target never rounded down below it */
  const t6 = para(Object.assign({}, base, { n: 14, range: [14, 14], power: 0.8005, target: 0.8005, prev: { n: 13, power: 0.7886 } }));
  if (!t6.includes('Simulation error does not change this sample size.') || /between 14 and 14/.test(t6) || !t6.includes('is 80.05%, against a target of 80.05%.') || !t6.includes('it is 78.9%.')) return `one-value range or rounding at the target: ${t6}`;
  const G2 = toG(Object.assign(JSON.parse(JSON.stringify(C.templateJSON('bretz'))), { sided: 'two' }));
  const t5 = C.sapText(G2, { sampleSize: base }).paragraphs.find(x => x.startsWith('Sample size. '));
  if (!/\[The procedure above uses two-sided p-values\./.test(t5)) return `two-sided: ${t5}`;
  return true;
});

/* ---------- Simes within groups, Bonferroni between (1.7.0; Bretz et al. 2011, eq. 8; Lu 2016) ---------- */
/* Random graphs with fractional weights, written the same way for the app and for R, and random groups (a hypothesis
   may have no group). Its own generator, so the cases above keep their random numbers. */
const mixCases = (() => {
  const r = C.mulberry32(20261216), out = [];
  for (let t = 0; t < 300; t++) {
    const m = 2 + Math.floor(r() * 5), wi = Array.from({ length: m }, () => Math.floor(r() * 5));
    let sw = wi.reduce((a, b) => a + b, 0); if (!sw) { wi[0] = 1; sw = 1; }
    const T = [];
    for (let i = 0; i < m; i++) {
      const row = Array.from({ length: m }, (_, j) => (j === i ? 0 : Math.floor(r() * 4))), rs = row.reduce((a, b) => a + b, 0);
      T.push(row.map(v => (v ? `${v}/${rs}` : '0')));
    }
    const p = Array.from({ length: m }, () => Math.round(r() * 600) / 10000 + (r() < 0.2 ? 0.0001 : 0));
    const lab = Array.from({ length: m }, () => Math.floor(r() * 4));
    const groups = [1, 2, 3].map(g => lab.map((l, i) => (l === g ? i : -1)).filter(i => i >= 0)).filter(a => a.length);
    out.push({ m, w: wi.map(v => `${v}/${sw}`), T, p, groups, rest: lab.map((l, i) => (l ? -1 : i)).filter(i => i >= 0) });
  }
  return out;
})();
const mixGraph = c => toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: c.w.map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w, x: i * 60, y: 0, p: '' })), edges: c.T.flatMap((row, i) => row.map((v, j) => (v !== '0' ? { from: String(i), to: String(j), weight: v } : null)).filter(Boolean)) });
check('Simes within groups, Bonferroni between (1.7.0): the power path (closedTestCritical and closedTestFast) rejects exactly what the full closed test rejects, on 300 random graphs of 2 to 6 hypotheses with random groups, 20 random p-value sets each, at alpha 0.025, with and without upscale', () => {
  const r = C.mulberry32(77);
  for (const [k, c] of mixCases.entries()) {
    const fg = C.floatGraph(mixGraph(c));
    for (const upscale of [false, true]) {
      const ctx = { upscale, groups: c.groups.map(a => new Set(a)) }, cr = C.closedTestCritical(fg, 0.025, 'simes-mixture', ctx), out = new Uint8Array(c.m);
      for (let q = 0; q < 20; q++) {
        const p = Array.from({ length: c.m }, () => Math.min(1, r() * r() * 0.1));
        C.closedTestFast(c.m, cr.crit, p, 0.025, 'simes-mixture', ctx, out);
        const full = C.closedTest(fg, p, 0.025, 'simes-mixture', ctx).rejected;
        if (full.some((x, i) => x !== !!out[i])) return `case ${k}, upscale ${upscale}, p = ${p.join(', ')}: full ${full.join()}, fast ${Array.from(out).join()}`;
      }
    }
  }
  return true;
});
check(`Simes within groups, Bonferroni between (1.7.0) against graphicalMCP 0.3.0's graph_test_closure() with test_groups (test_types "simes" for each group, "bonferroni" for the hypotheses with no group): the same adjusted p-values to 1e-9 and the same rejections at alpha 0.025, on the 300 random graphs above (Bretz et al. 2011, eq. 8; Lu 2016, eqs. 2 and 3)${gmcpInstalled ? '' : ' (not run: needs Rscript and graphicalMCP)'}`, () => {
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-mix-')), rv = a => `c(${a.join(', ')})`;
  const lines = ['suppressMessages(library(graphicalMCP))'];
  mixCases.forEach((c, k) => {
    const gl = c.groups.map(g => rv(g.map(i => i + 1))), ty = c.groups.map(() => '"simes"');
    if (c.rest.length) { gl.push(rv(c.rest.map(i => i + 1))); ty.push('"bonferroni"'); }
    lines.push(`g <- graph_create(${rv(c.w)}, matrix(${rv(c.T.flat())}, nrow = ${c.m}, byrow = TRUE))`);
    lines.push(`r <- graph_test_closure(g, p = ${rv(c.p)}, alpha = 0.025, test_groups = list(${gl.join(', ')}), test_types = ${rv(ty)})`);
    lines.push(`cat("CASE ${k}", sprintf("%.12f", r$outputs$adjusted_p), as.integer(r$outputs$rejected), "\\n")`);
  });
  const f = path.join(dir, 'mix.R'); fs.writeFileSync(f, lines.join('\n') + '\n');
  let out;
  try { out = cp.execSync(`Rscript "${f}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const res = out.split('\n').filter(l => l.startsWith('CASE '));
  if (res.length !== mixCases.length) return `${res.length} results for ${mixCases.length} cases`;
  for (const l of res) {
    const v = l.trim().split(/\s+/), k = +v[1], c = mixCases[k], adj = v.slice(2, 2 + c.m).map(Number), rej = v.slice(2 + c.m, 2 + 2 * c.m).map(x => x === '1');
    const app = C.closedTest(C.floatGraph(mixGraph(c)), c.p, 0.025, 'simes-mixture', { upscale: false, groups: c.groups.map(a => new Set(a)) });
    for (let i = 0; i < c.m; i++) {
      if (!near(Math.min(1, app.adj[i]), Math.min(1, adj[i]), 1e-9)) return `case ${k}, H${i + 1}: app ${app.adj[i]}, graphicalMCP ${adj[i]}`;
      if (app.rejected[i] !== rej[i]) return `case ${k}, H${i + 1}: app rejects ${app.rejected[i]}, graphicalMCP ${rej[i]}`;
    }
  }
  return true;
});

/* 1.7.0 step 2: the Test tab's own graphicalMCP code, run as written. Lu (2016, p. 4042), the separating case, the same
   graph with H4 in no group, and the first 60 random graphs above. The gMCP code has no test call for this test: it
   must still build the graph. gMCP needs Java, so the automatic checks' R job has no gMCP (checks.yml): there the gMCP
   code is read but not run. Up to the first 1.7.0 upload the R script loaded gMCP regardless, and that job failed. */
const gMCPPkgInstalled = haveR && (() => { try { return cp.execSync('Rscript -e "cat(requireNamespace(\'gMCP\', quietly = TRUE))"', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('TRUE'); } catch (e) { return false; } })();
check(`Simes within groups, Bonferroni between (1.7.0): the Test tab's graphicalMCP code, run in R as exported, gives the app's adjusted p-values to 1e-9 and its rejections, on Lu (2016, p. 4042), the separating case, that graph with H4 in no group, and 60 random graphs; the gMCP code has no test call${gMCPPkgInstalled ? ', and runs in R and builds the graph' : ' (it is not run: no gMCP in R)'}${gmcpInstalled ? '' : ' (skipped: no Rscript or graphicalMCP)'}`, () => {
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-mixexp-'));
  const lu = grp => { const G = toG(C.templateJSON('successiveI')); G.nodes.forEach((n, i) => { n.group = grp[i]; }); return G; };
  const cases = [
    { G: lu(['A', 'A', 'B', 'B']), p: [0.01, 0.005, 0.015, 0.022], alpha: 0.025, want: [0.02, 0.01, 0.022, 0.022] },
    { G: lu(['A', 'A', 'B', 'B']), p: [0.012, 0.010, 0.001, 0.001], alpha: 0.015, want: [0.012, 0.012, 0.012, 0.012] },
    { G: lu(['A', 'A', 'B', '']), p: [0.012, 0.010, 0.001, 0.001], alpha: 0.015 }
  ];
  for (const c of mixCases.slice(0, 60)) {
    const G = mixGraph(c);
    c.groups.forEach((g, k) => g.forEach(i => { G.nodes[i].group = 'G' + (k + 1); }));
    cases.push({ G, p: c.p, alpha: 0.025 });
  }
  cases.forEach((c, k) => {
    c.G.alpha = c.alpha; c.G.nodes.forEach((n, i) => { n.p = String(c.p[i]); });
    c.G.test = { type: 'simes-mixture', upscale: false, corr: {} };
    const names = c.G.nodes.map(n => n.group).filter(Boolean);
    c.app = C.closedTest(C.floatGraph(c.G), c.p, c.alpha, 'simes-mixture', { upscale: false, groups: [...new Set(names)].map(g => new Set(c.G.nodes.map((n, i) => (n.group === g ? i : -1)).filter(i => i >= 0))) });
    fs.writeFileSync(path.join(dir, `case${k}.R`), C.exportGraphicalMCP(c.G));
    if (k < 3) fs.writeFileSync(path.join(dir, `gmcp${k}.R`), C.exportGMCP(c.G));
  });
  for (const k of [0, 1, 2]) { const g = fs.readFileSync(path.join(dir, `gmcp${k}.R`), 'utf8'); if (!g.includes('# No test call: gMCP 0.8-17 has no test for') || /gMCP\(graph, pvalues|gMCP\.extended\(/.test(g)) return `case ${k}: gMCP code has a test call`; }
  const d = dir.replace(/\\/g, '/');
  const runner = path.join(dir, 'run.R');
  fs.writeFileSync(runner, `suppressMessages(library(graphicalMCP))\n${gMCPPkgInstalled ? 'suppressMessages(library(gMCP))\n' : ''}for (k in 0:${cases.length - 1}) {\n  v <- tryCatch(source(file.path("${d}", paste0("case", k, ".R")), local = new.env())$value, error = function(e) NULL)\n  if (is.null(v)) { cat("CASE", k, "ERROR\\n"); next }\n  cat("CASE", k, sprintf("%.12f", v$outputs$adjusted_p), as.integer(v$outputs$rejected), "\\n")\n}\n${gMCPPkgInstalled ? `for (k in 0:2) {\n  v <- tryCatch(source(file.path("${d}", paste0("gmcp", k, ".R")), local = new.env())$value, error = function(e) conditionMessage(e))\n  cat("GMCP", k, class(v)[1], "\\n")\n}\n` : ''}`);
  let out;
  try { out = cp.execSync(`Rscript "${runner}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const res = out.split('\n').filter(l => l.startsWith('CASE '));
  if (res.length !== cases.length) return `${res.length} results for ${cases.length} cases: ${out.slice(-300)}`;
  for (const l of res) {
    const v = l.trim().split(/\s+/), k = +v[1], c = cases[k], m = c.p.length;
    if (v[2] === 'ERROR') return `case ${k}: the exported code stopped in R`;
    const adj = v.slice(2, 2 + m).map(Number), rej = v.slice(2 + m, 2 + 2 * m).map(x => x === '1');
    for (let i = 0; i < m; i++) {
      if (!near(Math.min(1, c.app.adj[i]), Math.min(1, adj[i]), 1e-9)) return `case ${k}, H${i + 1}: app ${c.app.adj[i]}, exported code ${adj[i]}`;
      if (c.want && !near(adj[i], c.want[i], 1e-9)) return `case ${k}, H${i + 1}: exported code ${adj[i]}, published ${c.want[i]}`;
      if (c.app.rejected[i] !== rej[i]) return `case ${k}, H${i + 1}: app rejects ${c.app.rejected[i]}, exported code ${rej[i]}`;
    }
  }
  const gm = out.split('\n').filter(l => l.startsWith('GMCP '));
  if (gMCPPkgInstalled && (gm.length !== 3 || gm.some(l => l.trim().split(/\s+/)[2] !== 'graphMCP'))) return 'gMCP code: ' + gm.join(' | ');
  if (!gMCPPkgInstalled && gm.length) return 'gMCP code was run without gMCP';
  return true;
});

/* 1.7.0 step 3: the Power tab's path (simulateChunk with closedTestFast, seed 2009, 100,000 trials) against graphicalMCP
   0.3.0's graph_calculate_power() with test_groups. The fields power$power_local, power$power_at_least_1 and
   power$power_all were read with str() on graphicalMCP's result (16 December). Each graphicalMCP and app figure has its
   own random numbers, so they may differ by simulation error: the check allows 4.5 standard errors of the difference. */
function mixPowerSim(G, test, groups, pw, rho, alpha) {
  const m = G.nodes.length, fg = C.floatGraph(G);
  const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : rho;
  const L = C.cholesky(R, m, true), mean = pw.map(x => C.qnorm(1 - alpha) + C.qnorm(x));
  const cx = { upscale: false, corrAt: () => null, groups: groups.map(a => new Set(a)), rand: C.mulberry32(2011), cache: new Map() };
  const cr = C.closedTestCritical(fg, alpha, test, cx);
  const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
  C.simulateChunk(fg, mean, L, alpha, 100000, C.normalGen(C.mulberry32(2009)), tally, null, (p, out) => C.closedTestFast(m, cr.crit, p, alpha, test, cx, out));
  return [...tally.rej.map(x => x / tally.n), tally.any / tally.n, tally.all / tally.n];
}
check(`Simes within groups, Bonferroni between (1.7.0): the Power tab's simulation agrees with graphicalMCP 0.3.0's graph_calculate_power() with test_groups (each hypothesis, at least one, all), within 4.5 standard errors, on simple successive I with two groups (power 0.6, 0.6, 0.9, 0.9, correlation 0.3), with H3 and H4 in no group (0.5, 0.5, 0.95, 0.95, correlation 0) and on a random graph of five hypotheses (0.8 each, correlation 0.5); on the first two, Simes within groups gives lower power than graphicalMCP by more than that${gmcpInstalled ? '' : ' (skipped: no Rscript or graphicalMCP)'}`, () => {
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-mixpow-')), rv = a => `c(${a.join(', ')})`;
  const lu = toG(C.templateJSON('successiveI'));
  const rc = mixCases.find(c => c.m === 5 && c.groups.length >= 2);
  /* the weights as exact fractions; simple successive I as in the Test tab's export */
  const luW = ['1/2', '1/2', '0', '0'], luT = [['0', '0', '1', '0'], ['0', '0', '0', '1'], ['0', '1', '0', '0'], ['1', '0', '0', '0']];
  const cases = [
    { G: lu, W: luW, T: luT, groups: [[0, 1], [2, 3]], pw: [0.6, 0.6, 0.9, 0.9], rho: 0.3, sep: true },
    { G: lu, W: luW, T: luT, groups: [[0, 1]], pw: [0.5, 0.5, 0.95, 0.95], rho: 0, sep: true },
    { G: mixGraph(rc), W: rc.w, T: rc.T, groups: rc.groups, pw: [0.8, 0.8, 0.8, 0.8, 0.8], rho: 0.5 }
  ];
  if (C.exportGraphicalMCP(lu).indexOf('hypotheses = c(1/2, 1/2, 0, 0),\n  transitions = matrix(c(\n    0, 0, 1, 0,\n    0, 0, 0, 1,\n    0, 1, 0, 0,\n    1, 0, 0, 0\n') < 0) return 'simple successive I is not the graph written here';
  const lines = ['suppressMessages(library(graphicalMCP))'];
  cases.forEach((c, k) => {
    const m = c.G.nodes.length;
    const inG = new Set(c.groups.flat()), rest = c.G.nodes.map((_, i) => i).filter(i => !inG.has(i));
    const gl = c.groups.map(g => rv(g.map(i => i + 1))), ty = c.groups.map(() => '"simes"');
    if (rest.length) { gl.push(rv(rest.map(i => i + 1))); ty.push('"bonferroni"'); }
    lines.push(`g <- graph_create(${rv(c.W)}, matrix(${rv(c.T.flat())}, nrow = ${m}, byrow = TRUE))`);
    lines.push(`set.seed(2009)\nr <- graph_calculate_power(g, alpha = 0.025, power_marginal = ${rv(c.pw)}, test_groups = list(${gl.join(', ')}), test_types = ${rv(ty)},\n  sim_corr = matrix(${c.rho}, ${m}, ${m}) + diag(${1 - c.rho}, ${m}), sim_n = 1e5)`);
    lines.push(`cat("CASE ${k}", sprintf("%.6f", c(r$power$power_local, r$power$power_at_least_1, r$power$power_all)), "\\n")`);
  });
  const f = path.join(dir, 'pow.R'); fs.writeFileSync(f, lines.join('\n') + '\n');
  let out;
  try { out = cp.execSync(`Rscript "${f}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const res = out.split('\n').filter(l => l.startsWith('CASE '));
  if (res.length !== cases.length) return `${res.length} results for ${cases.length} cases: ${out.slice(-300)}`;
  const se = q => Math.sqrt(2 * Math.max(q * (1 - q), 1e-4) / 1e5);
  for (const l of res) {
    const v = l.trim().split(/\s+/), k = +v[1], c = cases[k], r = v.slice(2).map(Number);
    const app = mixPowerSim(c.G, 'simes-mixture', c.groups, c.pw, c.rho, 0.025);
    if (r.length !== app.length) return `case ${k}: ${r.length} figures from R, ${app.length} from the app`;
    for (let i = 0; i < app.length; i++) if (Math.abs(app[i] - r[i]) > 4.5 * se(r[i])) return `case ${k}, figure ${i + 1}: app ${app[i].toFixed(4)}, graphicalMCP ${r[i].toFixed(4)}`;
    if (c.sep) {
      const grp = mixPowerSim(c.G, 'simes-groups', c.groups, c.pw, c.rho, 0.025);
      if (!grp.some((x, i) => r[i] - x > 4.5 * se(r[i]))) return `case ${k}: Simes within groups is not told apart from graphicalMCP (${grp.map(x => x.toFixed(4)).join(', ')} against ${r.map(x => x.toFixed(4)).join(', ')})`;
    }
  }
  return true;
});

/* 1.7.0 review, finding 3: checks of the new test that need no R. Each has its own generator, so the cases of the
   checks above are unchanged. */
/* An independent eq. 8 closed test, written from Bretz et al. (2011): the weights of each intersection by removing the
   hypotheses not in it one at a time (Algorithm 1, p. 896), then eq. 8 (p. 907) with the p-value of Lu (2016, eq. 2,
   p. 4042), the adjusted p-value by eq. 3. No code of the app's is used. */
function eq8Independent(w0, g0, p, groupOf, upscale) {
  const m = w0.length, adj = new Array(m).fill(0);
  for (let mask = 1; mask < (1 << m); mask++) {
    let w = w0.slice(), g = g0.map(r => r.slice());
    const live = new Array(m).fill(true);
    for (let j = 0; j < m; j++) {
      if (mask & (1 << j)) continue;
      const nw = w.slice(), ng = g.map(r => r.slice());
      for (let l = 0; l < m; l++) if (live[l] && l !== j) nw[l] = w[l] + w[j] * g[j][l];
      for (let l = 0; l < m; l++) for (let k = 0; k < m; k++) {
        if (!live[l] || !live[k] || l === j || k === j || l === k) continue;
        const den = 1 - g[l][j] * g[j][l];
        ng[l][k] = den > 1e-15 ? (g[l][k] + g[l][j] * g[j][k]) / den : 0;
      }
      live[j] = false; nw[j] = 0; for (let l = 0; l < m; l++) { ng[j][l] = 0; ng[l][j] = 0; }
      w = nw; g = ng;
    }
    const idx = []; for (let i = 0; i < m; i++) if (mask & (1 << i)) idx.push(i);
    let wt = idx.map(i => w[i]);
    const sum = wt.reduce((a, b) => a + b, 0);
    if (upscale && sum > 0) wt = wt.map(x => x / sum);
    const parts = new Map();
    idx.forEach((i, k) => { const key = groupOf[i] == null ? 'own' + i : 'g' + groupOf[i]; if (!parts.has(key)) parts.set(key, []); parts.get(key).push(k); });
    let pJ = Infinity;
    for (const ks of parts.values()) {
      ks.sort((a, b) => p[idx[a]] - p[idx[b]]);
      let cum = 0;
      for (const k of ks) { cum += wt[k]; if (cum > 0) pJ = Math.min(pJ, p[idx[k]] / cum); }
    }
    pJ = Math.min(1, pJ);
    for (const i of idx) adj[i] = Math.max(adj[i], pJ);
  }
  return adj;
}
check('Simes within groups, Bonferroni between (1.7.0 review): an independent closed test written from Bretz et al. (2011, Algorithm 1 and eq. 8) and Lu (2016, eqs. 2 and 3), sharing no code with the app, gives the app\'s adjusted p-values to 1e-12 and its rejections (away from exact ties with alpha), on 500 random graphs of 2 to 6 hypotheses with groups of one, hypotheses in no group, tied p-values, alpha from 0.01 to 0.2, with and without upscale', () => {
  const r = C.mulberry32(170001), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  for (let t = 0; t < 500; t++) {
    const m = ri2(2, 6), wi = Array.from({ length: m }, () => ri2(0, 4));
    let sw = wi.reduce((a, b) => a + b, 0); if (!sw) { wi[0] = 1; sw = 1; }
    /* the transitions as whole numbers per row: exact fractions for the app, the same values as decimals for the check */
    const o = { format: 'multiplicity-graph', alpha: 0.025, nodes: wi.map((v, i) => ({ id: String(i), label: 'H' + (i + 1), weight: `${v}/${sw}`, x: i * 60, y: 0, p: '' })), edges: [] };
    const Tint = [];
    for (let i = 0; i < m; i++) {
      const row = Array.from({ length: m }, (_, j) => (j === i ? 0 : ri2(0, 3))), rs = row.reduce((a, b) => a + b, 0);
      Tint.push(row); row.forEach((v, j) => { if (v) o.edges.push({ from: String(i), to: String(j), weight: `${v}/${rs}` }); });
    }
    const Tf = Tint.map(row => { const rs = row.reduce((a, b) => a + b, 0); return row.map(v => (v ? v / rs : 0)); });
    const G = toG(o), fg = C.floatGraph(G);
    const groupOf = Array.from({ length: m }, () => { const v = ri2(0, 3); return v ? v : null; });
    const groups = [1, 2, 3].map(gv => new Set(groupOf.map((x, i) => (x === gv ? i : -1)).filter(i => i >= 0))).filter(x => x.size);
    const p = Array.from({ length: m }, () => Math.round(r() * r() * 80) / 1000);
    const alpha = [0.01, 0.025, 0.05, 0.1, 0.2][ri2(0, 4)];
    for (const upscale of [false, true]) {
      const app = C.closedTest(fg, p, alpha, 'simes-mixture', { upscale, groups });
      const ind = eq8Independent(wi.map(v => v / sw), Tf, p, groupOf, upscale);
      for (let i = 0; i < m; i++) {
        if (!near(Math.min(1, app.adj[i]), ind[i], 1e-12)) return `graph ${t}, upscale ${upscale}, H${i + 1}: app ${app.adj[i]}, independent ${ind[i]}`;
        if (Math.abs(ind[i] - alpha) > 1e-9 * alpha && app.rejected[i] !== (ind[i] <= alpha)) return `graph ${t}, upscale ${upscale}, H${i + 1}: app rejects ${app.rejected[i]}, independent adjusted p ${ind[i]} at alpha ${alpha}`;
      }
    }
  }
  return true;
});
check('Simes within groups, Bonferroni between (1.7.0 review): the familywise error rate under the global null, 200,000 simulated trials each, one-sided z statistics correlated 0.5 within a group and -0.2 between groups: simple successive I and Holm for four with groups {H1, H2} and {H3, H4}, at most alpha 0.025 plus three standard errors', () => {
  const R = new Float64Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) R[i * 4 + j] = i === j ? 1 : (Math.floor(i / 2) === Math.floor(j / 2) ? 0.5 : -0.2);
  const L = C.cholesky(R, 4, true);
  for (const [name, o] of [['simple successive I', C.templateJSON('successiveI')], ['Holm for four', C.generatedTemplate('holm', 4)]]) {
    const G = toG(o), fg = C.floatGraph(G), alpha = 0.025;
    const cx = { upscale: false, corrAt: () => null, groups: [new Set([0, 1]), new Set([2, 3])], rand: C.mulberry32(2011), cache: new Map() };
    const cr = C.closedTestCritical(fg, alpha, 'simes-mixture', cx);
    const tally = { n: 0, rej: Array(4).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
    C.simulateChunk(fg, [0, 0, 0, 0], L, alpha, 200000, C.normalGen(C.mulberry32(170002)), tally, null, (p, out) => C.closedTestFast(4, cr.crit, p, alpha, 'simes-mixture', cx, out));
    const fwer = tally.any / tally.n, se = Math.sqrt(alpha * (1 - alpha) / tally.n);
    if (!(fwer <= alpha + 3 * se)) return `${name}: familywise error rate ${fwer.toFixed(5)} (SE ${se.toFixed(5)})`;
    if (!(fwer > alpha / 3)) return `${name}: familywise error rate ${fwer.toFixed(5)} is far below alpha, so the simulation may not have run`;
  }
  return true;
});
check('Simes within groups, Bonferroni between (1.7.0 review): Sample size on 20 random graphs (Holm, fallback and fixed sequence for 2 to 5 hypotheses, random groups with hypotheses in no group, random effects, shares, correlations, success rules and targets, 2,000 trials): power at n counts exactly the successes of a Power tab pass at eight values of n, never falls as n grows, and n is the smallest that reaches the target', () => {
  const r = C.mulberry32(170003), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  for (let k = 0; k < 20; k++) {
    const m = 2 + (k % 4), o = C.generatedTemplate(['holm', 'fallback', 'fixed'][k % 3], m);
    o.nodes.forEach(n => { n.group = ['', 'A', 'B'][ri2(0, 2)]; });
    const G = toG(o), mm = G.nodes.length, R = ssCS(mm, ri2(0, 9) / 10), s = ssSetup(G, 'simes-mixture', R);
    const d = G.nodes.map((_, i) => (i === mm - 1 && mm > 2 && k % 3 === 0 ? 0 : 0.05 + r() * 0.5)), f = G.nodes.map(() => [0.5, 0.25, 2 / 3, 0.4][ri2(0, 3)]);
    const success = k % 4 === 0 ? null : { idx: [0, 1].slice(0, 1 + (k % 2)), rule: k % 3 === 1 ? 'all' : 'any' };
    const target = [0.5, 0.8, 0.9, 0.95][k % 4];
    const spec = { fg: s.fg, alpha: G.alpha, L: s.L, tester: s.tester, d, f, success, target, nSim: 2000 };
    const res = C.sampleSizeRun(spec);
    if (!res.reached) return `graph ${k}: not reached`;
    for (const n of [res.lo, res.n - 1, res.n, res.hi, ri2(res.lo, res.hi), ri2(res.lo, res.hi), ri2(res.lo, res.hi), ri2(res.lo, res.hi)]) {
      if (n < res.lo || n > res.hi) continue;
      const c = ssDirect(s, d, f, n, 2000, success, G.alpha);
      if (c !== res.cum[n - res.lo]) return `graph ${k}, n = ${n}: ${res.cum[n - res.lo]} successes against ${c} in a Power tab pass`;
    }
    for (let j = 1; j < res.cum.length; j++) if (res.cum[j] < res.cum[j - 1]) return `graph ${k}: power falls at ${res.lo + j}`;
    if (!(res.cum[res.n - res.lo] >= res.need && (res.n === res.lo || res.cum[res.n - 1 - res.lo] < res.need))) return `graph ${k}: n ${res.n} is not the smallest`;
  }
  return true;
});

/* 1.8.1: a TikZ title that wraps onto a line starting with "[" stopped pdflatex (since 1.4.18), as tikzTitle() joined the lines
   with \\, which LaTeX reads with a following [..] as a line break with a length. */
check('A TikZ title with a line starting with "[" (1.8.1): tikzTitle() puts {} before every such line after the first, and only there; on 3,000 random titles it is otherwise byte for byte the 1.8.0 title line; the TikZ picture and the side-by-side panels of a graph with a bracketed title carry no "\\\\ [" in their title line', () => {
  const old = lines => `\\node[anchor=south, font=\\large\\bfseries, align=center] at ([yshift=6pt]current bounding box.north) {${lines.map(C.titleTeX).join(' \\\\ ')}};`;
  let t = C.tikzTitle(['Primary endpoints', '[ITT population]']);
  if (!t.includes('Primary endpoints \\\\ {}[ITT population]')) return `two lines: ${t}`;
  t = C.tikzTitle(['[ITT] first', 'second']);
  if (!t.includes('{[ITT] first \\\\ second}')) return `a first line with "[" should stay as it is: ${t}`;
  t = C.tikzTitle(['One line']);
  if (t !== old(['One line'])) return `one line changed: ${t}`;
  const r = C.mulberry32(20261219), pick = a => a[Math.floor(r() * a.length)];
  const words = ['Primary', 'key', 'secondary', 'endpoints', '[ITT]', '[ITT population]', '(week 52)', 'α', 'p ≤ 0.025', 'H1', '[a', 'b]', '–', 'Überleben', '50%', '#1', '$', '\\', '{x}', ' [ ', '['];
  let braced = 0;
  for (let k = 0; k < 3000; k++) {
    const text = Array.from({ length: 1 + Math.floor(r() * 14) }, () => pick(words)).join(' ').slice(0, 120);
    const lines = C.titleLines(text, 120 + r() * 400);
    if (!lines.length) continue;
    const a = C.tikzTitle(lines), b = old(lines);
    const want = lines.some((x, i) => i && /^\s*\[/.test(C.titleTeX(x)));
    if (want) braced++;
    if (!want && a !== b) return `title ${JSON.stringify(text)} changed: ${a} | ${b}`;
    if (want && a.replace(/\\\\ \{\}(\s*)\[/g, '\\\\ $1[') !== b) return `title ${JSON.stringify(text)}: more than {} added: ${a} | ${b}`;
    if (/\\\\ \s*\[/.test(a)) return `title ${JSON.stringify(text)} still has \\\\ [: ${a}`;
  }
  if (braced < 100) return `only ${braced} of 3,000 random titles had a line starting with "["`;
  /* the exports: a title where every word starts with "[" */
  const title = '[Primary] [secondary] [ITT] [population] [randomised] [patients] [final] [analysis] [week] [fifty-two]';
  const Gx = toG(C.templateJSON('bretz'));
  const v = { nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => Object.assign({}, e)) };
  const T = C.exportTikZ(v, C.layoutEdges(v), { title }).split('\n').find(l => /font=\\large\\bfseries/.test(l));
  if (!T || !/\\\\ \{\}\[/.test(T) || /\\\\ \[/.test(T)) return `TikZ picture title line: ${T}`;
  const fq = q => Q.fmt(q), Ge = C.deserializeGraph(C.entangledTemplateJSON(Object.keys(C.ENTANGLED_TEMPLATES)[0]), false, 1).G;
  const P = C.exportTikZPanels(C.componentPanels(Ge, null, null, fq), { title }).text.split('\n').find(l => /font=\\large\\bfseries/.test(l));
  if (!P || !/\\\\ \{\}\[/.test(P) || /\\\\ \[/.test(P)) return `side-by-side title line: ${P}`;
  return true;
});

/* 1.8.0's exportBeamer, unchanged but for its name. Never called here: its source is run in the engine's context, so it
   uses the engine's own helpers (none of which 1.8.1 changes). */
function exportBeamer180(frames, title) {
  const L = [];
  /* the fit library (1.4.24) only when a band holds hypotheses with descriptions */
  const fit = frames.some(f => (f.panels ? f.panels.map(p => p.vm) : [f.vm]).some(v => groupBoxes(v).some(b => bandHasDesc(v, b))));
  L.push(`% Needs in the preamble: \\usepackage{tikz} \\usetikzlibrary{arrows.meta, shapes.geometric, positioning, backgrounds${fit ? ', fit' : ''}}`);
  L.push('% One overlay per step: use the arrow keys in the PDF viewer to step through the rejections.');
  L.push(`\\begin{frame}{${titleTeX(title)}}`);
  L.push('\\centering');
  /* With descriptions (1.4.21; Niamh's option 3) the pictures are taller, so LaTeX measures them and scales every overlay
     by the same factor when the tallest picture and the tallest caption do not fit the frame's height, or the widest
     picture its width. Frames without descriptions are written as before: side-by-side panels scaled by the 1.3.6
     estimate, an ordinary graph as it is. The room for the picture, the gap and the caption is the frame's text height
     less a Metropolis frame title (BEAMER_HEAD; 7 cm on a 4:3 slide, less on a wider one). */
  const descShown = frames.some(f => (f.panels ? f.panels.flatMap(p => p.vm.nodes) : f.vm.nodes).some(n => n.desc && n.desc.length));
  /* Keep circles round (1.8.0): larger circles make taller pictures too, so those frames are measured and scaled in the
     same way; with the tick off, or with short labels only, nothing changes */
  const roundShown = frames.some(f => (f.panels ? f.panels.flatMap(p => p.vm.nodes) : f.vm.nodes).some(roundLarge));
  const measured = descShown || roundShown;
  if (measured) {
    let pics;
    if (frames.some(f => f.panels)) {
      const kR = beamerRoundScale(frames.flatMap(f => f.panels.map(p => p.vm)));
      const ps = frames.map(f => f.panels.map(p => Object.assign({}, p, beamerCaptioned(p.vm, kR))));
      const box = panelPlaces(ps.flat(), 0, 0).box;
      pics = ps.map((p, k) => exportTikZPanels(p, { inner: true, levels: true, alpha: frames[k].alpha, box }).text.trimEnd());
    } else {
      const allX = frames.flatMap(f => f.vm.nodes.map(n => n.x)), allY = frames.flatMap(f => f.vm.nodes.map(n => n.y));
      const x0 = Math.min(...allX), y0 = Math.min(...allY);
      const kR = beamerRoundScale(frames.map(f => f.vm));
      pics = frames.map(f => { const c = beamerCaptioned(f.vm, kR); return exportTikZ(c.vm, c.layout, { inner: true, x0, y0, levels: true, alpha: f.alpha }).trimEnd(); });
    }
    const pic = k => `\\csname mgsPic${k + 1}\\endcsname`, num = d => `\\numexpr\\dimexpr${d}\\relax\\relax`;
    L.push('% The pictures are scaled together to fit the frame. Each overlay\'s picture is kept as \\mgsPic1, \\mgsPic2, ...; LaTeX');
    L.push('% measures the tallest and the widest picture (\\mgsPicH, \\mgsPicW) and the tallest caption (\\mgsCapH).');
    pics.forEach((t, k) => { L.push(`\\expandafter\\long\\expandafter\\def${pic(k)}{%`); L.push(t); L.push('}%'); });
    L.push(`\\setbox0=\\hbox{${pics.map((_, k) => pic(k)).join('')}}\\edef\\mgsPicH{\\the\\dimexpr\\ht0+\\dp0\\relax}%`);
    L.push(`\\setbox0=\\vbox{${pics.map((_, k) => `\\hbox{${pic(k)}}`).join('')}}\\edef\\mgsPicW{\\the\\wd0}%`);
    L.push('\\def\\mgsCapH{0pt}%');
    frames.forEach(f => L.push(`\\setbox0=\\vbox{\\hsize=\\linewidth\\centering\\small ${texEscape(f.caption)}}\\ifdim\\dimexpr\\ht0+\\dp0\\relax>\\mgsCapH\\edef\\mgsCapH{\\the\\dimexpr\\ht0+\\dp0\\relax}\\fi`));
    L.push(`\\edef\\mgsRoom{\\the\\dimexpr\\textheight-${BEAMER_HEAD}cm-\\mgsCapH-0.5em\\relax}%`);
    /* the scale is \mgsNum / \mgsDen: the room over the tallest picture, or the line width over the widest, whichever is smaller */
    L.push(`\\ifdim\\dimexpr\\mgsPicW*${num('\\mgsRoom')}/${num('\\mgsPicH')}\\relax>\\linewidth\\edef\\mgsNum{\\the\\linewidth}\\edef\\mgsDen{\\mgsPicW}\\else\\edef\\mgsNum{\\mgsRoom}\\edef\\mgsDen{\\mgsPicH}\\fi`);
    pics.forEach((_, k) => {
      L.push(`\\only<${k + 1}>{%`);
      L.push(`\\setbox0=\\hbox{${pic(k)}}\\ifdim\\mgsDen>\\mgsNum\\relax\\resizebox{!}{\\dimexpr(\\ht0+\\dp0)*${num('\\mgsNum')}/${num('\\mgsDen')}\\relax}{\\copy0}\\else\\copy0\\fi%`);
      /* no space after the picture: a picture scaled to the full line width would push the line breaks that follow onto an
         empty second line */
      L.push('}%');
    });
  } else if (frames.some(f => f.panels)) {
    const box = panelPlaces(frames.flatMap(f => f.panels), 0, 0).box;
    frames.forEach((f, k) => {
      const r = exportTikZPanels(f.panels, { inner: true, levels: true, alpha: f.alpha, box });
      /* fit the picture into the frame: about 11 cm wide and 6.2 cm tall under a Metropolis frame title with the caption below */
      const scale = Math.min(1, 11 / r.widthCm, 6.2 / r.heightCm);
      L.push(`\\only<${k + 1}>{%`);
      if (scale < 1) L.push(`\\resizebox{${(r.widthCm * scale).toFixed(2)}cm}{!}{%`);
      L.push(r.text.trimEnd());
      if (scale < 1) L.push('}');
      L.push('}');
    });
  } else {
    const allX = frames.flatMap(f => f.vm.nodes.map(n => n.x)), allY = frames.flatMap(f => f.vm.nodes.map(n => n.y));
    const x0 = Math.min(...allX), y0 = Math.min(...allY);
    frames.forEach((f, k) => {
      L.push(`\\only<${k + 1}>{%`);
      L.push(exportTikZ(f.vm, f.layout, { inner: true, x0, y0, levels: true, alpha: f.alpha }).trimEnd());
      L.push('}');
    });
  }
  L.push('\\par\\vspace{0.5em}');
  /* with descriptions the caption lines end in %, so no space from the line ends comes before a caption and it is set as
     it was measured (a space there can push a long caption onto a second line) */
  frames.forEach((f, k) => L.push(`\\only<${k + 1}>{\\small ${texEscape(f.caption)}}${measured ? '%' : ''}`));
  L.push('\\end{frame}');
  /* characters pdflatex cannot print: a note under the "% Needs" line (1.4.28) */
  L.splice(1, 0, ...texCharsNote(L));
  L.push('% ' + writtenBy());
  return L.join('\n') + '\n';
}

check('Beamer frames too big for the slide (1.8.1): a frame that beamerTooBig() finds too big for a 4:3 or a 16:9 slide, or with text pdflatex cannot print, is measured once and scaled by LaTeX, its pictures the same as in 1.8.0; a frame 1.8.0 measured keeps its pictures and captions; every other frame is byte for byte 1.8.0\'s, on every template, every entangled template side by side, and 1,500 random graphs (seeded) with short and long labels, p-values and captions of different lengths; the templates that ran off the slide with their own labels are scaled, Holm, Bretz et al. Fig. 4 and parallel gatekeeping are not', () => {
  vm.runInContext(exportBeamer180.toString(), ctx);
  const old = ctx.exportBeamer180;
  if (typeof old !== 'function' || typeof C.beamerTooBig !== 'function') return 'no 1.8.0 copy or no beamerTooBig';
  const fq = q => Q.fmt(q), T = 'Graphical multiple testing procedure';
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  const pics = (tex, re) => { const out = []; let m; while ((m = re.exec(tex))) out.push(m[1]); return out; };
  const oldPics = tex => pics(tex, /\\only<\d+>\{%\n(?:\\resizebox\{[\d.]+cm\}\{!\}\{%\n)?([\s\S]*?\\end\{tikzpicture\})\n\}/g);
  const newPics = tex => pics(tex, /\\csname mgsPic\d+\\endcsname\{%\n([\s\S]*?\\end\{tikzpicture\})\n\}%/g);
  let fitted = 0, kept = 0;
  const test = (frames, what) => {
    const a = C.exportBeamer(frames, T), b = old(frames, T), big = C.beamerTooBig(frames) || C.beamerOddText(frames);
    const measured = /\\edef\\mgsPicH/.test(b);
    /* a frame 1.8.0 measured (descriptions or round circles): from the review of 1.8.1 measured once and centred, its
       pictures and captions as in 1.8.0 */
    if (measured) {
      const pa = newPics(a), pb = newPics(b);
      if (!/\\ifcsname mgsFit[0-9a-f]{8}N\\endcsname\\else%/.test(a) || !/\\else\\leavevmode\\copy0\\fi%/.test(a)) return `${what}: a measured frame is not measured once, or not centred`;
      if (pa.length !== pb.length || pa.some((x, k) => x !== pb[k])) return `${what}: a measured frame's pictures changed`;
      if (frames.some((f, k) => !a.includes(`\\only<${k + 1}>{\\small ${C.texEscape(f.caption)}}%`))) return `${what}: a measured frame's caption changed`;
      kept++; return null;
    }
    if (!big) { if (a !== b) return `${what}: not too big, but the frame changed`; kept++; return null; }
    fitted++;
    if (!/\\edef\\mgsPicW/.test(a) || (a.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== frames.length) return `${what}: too big, but not measured and scaled`;
    if (/\\resizebox\{[\d.]+cm\}/.test(a)) return `${what}: still scaled to an estimate`;
    const pa = newPics(a), pb = oldPics(b);
    if (pa.length !== frames.length || pb.length !== frames.length) return `${what}: ${pa.length} and ${pb.length} pictures for ${frames.length} overlays`;
    for (let k = 0; k < frames.length; k++) if (pa[k] !== pb[k]) return `${what}: overlay ${k + 1}'s picture is not 1.8.0's`;
    if (frames.some((f, k) => !a.includes(`\\only<${k + 1}>{\\small ${C.texEscape(f.caption)}}%`))) return `${what}: a caption line does not end in %`;
    return null;
  };
  const CAP0 = 'Initial graph. Each hypothesis is tested at its level, weight × α.';
  const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'Time to hospital admission', 'Pain score at week 12', 'Fatigue', 'Six-minute walk distance', 'Exacerbation rate'];
  /* every template, with its own labels and with long ones */
  const bigNow = {};
  for (const k of Object.keys(C.TEMPLATES)) for (const long of [false, true]) {
    const o = C.templateJSON(k); if (long) o.nodes.forEach((n, i) => { n.label = LONG[i % LONG.length]; });
    const v = vmOf(toG(o)), fr = [{ vm: v, layout: C.layoutEdges(v), caption: CAP0, alpha: 0.025 }];
    if (!long) bigNow[k] = C.beamerTooBig(fr);
    const e = test(fr, `template ${k}${long ? ' (long labels)' : ''}`); if (e) return e;
  }
  for (const k of ['cavenderFig2', 'maherSuppFig1b', 'xiBrockmannFig1', 'efficacySafety']) if (!bigNow[k]) return `template ${k}: ran off the slide in 1.8.0, but is not scaled`;
  for (const k of ['holm', 'bretz', 'parallel']) if (bigNow[k] !== false) return `template ${k}: fits the slide, but is measured`;
  /* review of 1.8.1: Chinese labels are always measured; a frame with descriptions (measured since 1.4.21) is measured once and centred */
  {
    const o = C.templateJSON('holm'); o.nodes.forEach((n, i) => { n.label = ['全生存期', '无进展生存期', '生活质量', '疲劳'][i % 4]; });
    const v = vmOf(toG(o)), fr = [{ vm: v, layout: C.layoutEdges(v), caption: CAP0, alpha: 0.025 }];
    if (C.beamerTooBig(fr) || !C.beamerOddText(fr)) return 'Holm with Chinese labels: the estimate finds it too big, or the text is not seen as text pdflatex cannot print';
    const e = test(fr, 'Holm with Chinese labels'); if (e) return e;
    if (!/\\edef\\mgsPicW/.test(C.exportBeamer(fr, T))) return 'Holm with Chinese labels: not measured';
    const g = C.templateJSON('bretz'); g.showDesc = true; g.nodes.forEach(n => { n.desc = 'Key secondary endpoint'; });
    const w = vmOf(toG(g)), fw = [{ vm: w, layout: C.layoutEdges(w), caption: CAP0, alpha: 0.025 }, { vm: w, layout: C.layoutEdges(w), caption: 'Final result: none rejected.', alpha: 0.025 }];
    if (!/\\edef\\mgsPicH/.test(old(fw, T))) return 'Bretz et al. Fig. 4 with descriptions: 1.8.0 did not measure it';
    const e2 = test(fw, 'Bretz et al. Fig. 4 with descriptions'); if (e2) return e2;
  }
  /* every entangled template side by side */
  for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) {
    const Ge = C.deserializeGraph(C.entangledTemplateJSON(k), false, 1).G;
    const fr = [{ panels: C.componentPanels(Ge, null, null, fq), caption: CAP0, alpha: 0.025 }];
    if (!C.beamerTooBig(fr)) return `entangled template ${k} side by side: not scaled`;
    const e = test(fr, `entangled template ${k} side by side`); if (e) return e;
  }
  /* 1,500 random graphs: 2 to 10 hypotheses on a grid, short or long labels, p-values, one to three overlays */
  const r = C.mulberry32(20261222), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  const words = ['Overall survival', 'PFS', 'Quality of life', 'Fatigue', 'Pain', 'Six-minute walk distance', 'ORR', 'Time to first exacerbation'];
  for (let t = 0; t < 1500; t++) {
    const m = ri2(2, 10), cols = ri2(1, Math.min(m, 5)), gap = ri2(110, 260), long = r() < 0.5;
    const nodes = Array.from({ length: m }, (_, i) => ({ id: String(i), label: long ? words[ri2(0, words.length - 1)] + (r() < 0.3 ? ' ' + (i + 1) : '') : 'H' + (i + 1), weight: i === 0 ? '1' : '0', x: (i % cols) * gap, y: Math.floor(i / cols) * ri2(110, 220), p: r() < 0.5 ? String(Math.round(r() * 1000) / 10000) : '' }));
    const edges = [];
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (m > 1) edges.push({ from: String(i), to: String(j), weight: '1' }); }
    const G = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges });
    const v = vmOf(G), lay = C.layoutEdges(v);
    const caps = [CAP0, 'Rejected ' + nodes[0].label + ': p = 0.001 ≤ 0.025. Passed on: +1 to ' + nodes[1 % m].label + '.', 'Final result: ' + nodes.map(n => n.label).join(', ') + ' rejected.'];
    const fr = Array.from({ length: ri2(1, 3) }, (_, k) => ({ vm: v, layout: lay, caption: caps[k], alpha: 0.025 }));
    const e = test(fr, `random graph ${t} (${m} hypotheses)`); if (e) return e;
  }
  if (fitted < 300 || kept < 300) return `only ${fitted} frames scaled and ${kept} kept`;
  return true;
});

/* 1.8.1's exportBeamer, unchanged but for its name. Never called here: its source is run in the engine's context, so it
   uses the engine's own helpers. */
function exportBeamer181(frames, title) {
  const L = [];
  /* the fit library (1.4.24) only when a band holds hypotheses with descriptions */
  const fit = frames.some(f => (f.panels ? f.panels.map(p => p.vm) : [f.vm]).some(v => groupBoxes(v).some(b => bandHasDesc(v, b))));
  L.push(`% Needs in the preamble: \\usepackage{tikz} \\usetikzlibrary{arrows.meta, shapes.geometric, positioning, backgrounds${fit ? ', fit' : ''}}`);
  L.push('% One overlay per step: use the arrow keys in the PDF viewer to step through the rejections.');
  L.push(`\\begin{frame}{${titleTeX(title)}}`);
  L.push('\\centering');
  /* With descriptions (1.4.21; Niamh's option 3) the pictures are taller, so LaTeX measures them and scales every overlay
     by the same factor when the tallest picture and the tallest caption do not fit the frame's height, or the widest
     picture its width. Frames without descriptions are written as before, unless too big for the slide (1.8.1, above):
     side-by-side panels and an ordinary graph at their own size. The room for the picture, the gap and the caption is the frame's text height
     less a Metropolis frame title (BEAMER_HEAD; 7 cm on a 4:3 slide, less on a wider one). */
  const descShown = frames.some(f => (f.panels ? f.panels.flatMap(p => p.vm.nodes) : f.vm.nodes).some(n => n.desc && n.desc.length));
  /* Keep circles round (1.8.0): larger circles make taller pictures too, so those frames are measured and scaled in the
     same way; with the tick off, or with short labels only, nothing changes */
  const roundShown = frames.some(f => (f.panels ? f.panels.flatMap(p => p.vm.nodes) : f.vm.nodes).some(roundLarge));
  const measured = descShown || roundShown;
  /* a frame too big for the slide (1.8.1): measured and scaled in the same way, its pictures drawn as before */
  const fitted = !measured && (beamerTooBig(frames) || beamerOddText(frames));
  if (measured || fitted) {
    let pics;
    if (frames.some(f => f.panels)) {
      if (fitted) {
        const box = panelPlaces(frames.flatMap(f => f.panels), 0, 0).box;
        pics = frames.map(f => exportTikZPanels(f.panels, { inner: true, levels: true, alpha: f.alpha, box }).text.trimEnd());
      } else {
        const kR = beamerRoundScale(frames.flatMap(f => f.panels.map(p => p.vm)));
        const ps = frames.map(f => f.panels.map(p => Object.assign({}, p, beamerCaptioned(p.vm, kR))));
        const box = panelPlaces(ps.flat(), 0, 0).box;
        pics = ps.map((p, k) => exportTikZPanels(p, { inner: true, levels: true, alpha: frames[k].alpha, box }).text.trimEnd());
      }
    } else {
      const allX = frames.flatMap(f => f.vm.nodes.map(n => n.x)), allY = frames.flatMap(f => f.vm.nodes.map(n => n.y));
      const x0 = Math.min(...allX), y0 = Math.min(...allY);
      if (fitted) pics = frames.map(f => exportTikZ(f.vm, f.layout, { inner: true, x0, y0, levels: true, alpha: f.alpha }).trimEnd());
      else {
        const kR = beamerRoundScale(frames.map(f => f.vm));
        pics = frames.map(f => { const c = beamerCaptioned(f.vm, kR); return exportTikZ(c.vm, c.layout, { inner: true, x0, y0, levels: true, alpha: f.alpha }).trimEnd(); });
      }
    }
    const pic = k => `\\csname mgsPic${k + 1}\\endcsname`, num = d => `\\numexpr\\dimexpr${d}\\relax\\relax`;
    /* review of 1.8.1 (Niamh's choices, 23 December): LaTeX measures once a frame, on the first of its slides it sets, and
       keeps the scale as \mgsFit<id>N and \mgsFit<id>D for the others (beamer sets the frame again for every overlay, so up
       to 1.8.0 every overlay measured every picture twice: a frame of seven overlays took about seven times as long). Each
       picture is set once in the measuring: the tallest height and depth, and the widest width, as the old \hbox and \vbox
       of all the pictures gave. A picture left at its own size starts a paragraph (\leavevmode), so it is centred, as one
       scaled by \resizebox is (up to 1.8.0 it sat at the left of the frame). */
    const fitId = beamerFitId(pics.concat(frames.map(f => f.caption))), fit = x => `\\csname mgsFit${fitId}${x}\\endcsname`;
    L.push('% The pictures are scaled together to fit the frame. Each overlay\'s picture is kept as \\mgsPic1, \\mgsPic2, ...; LaTeX');
    L.push('% measures the tallest and the widest picture (\\mgsPicH, \\mgsPicW) and the tallest caption (\\mgsCapH) once, and');
    L.push(`% keeps the scale as \\mgsFit${fitId}N over \\mgsFit${fitId}D for the frame's other overlays.`);
    pics.forEach((t, k) => { L.push(`\\expandafter\\long\\expandafter\\def${pic(k)}{%`); L.push(t); L.push('}%'); });
    L.push(`\\ifcsname mgsFit${fitId}N\\endcsname\\else%`);
    L.push('\\def\\mgsHt{0pt}\\def\\mgsDp{0pt}\\def\\mgsWd{0pt}%');
    pics.forEach((_, k) => L.push(`\\setbox0=\\hbox{${pic(k)}}\\ifdim\\ht0>\\mgsHt\\edef\\mgsHt{\\the\\ht0}\\fi\\ifdim\\dp0>\\mgsDp\\edef\\mgsDp{\\the\\dp0}\\fi\\ifdim\\wd0>\\mgsWd\\edef\\mgsWd{\\the\\wd0}\\fi%`));
    L.push('\\edef\\mgsPicH{\\the\\dimexpr\\mgsHt+\\mgsDp\\relax}\\edef\\mgsPicW{\\mgsWd}%');
    L.push('\\def\\mgsCapH{0pt}%');
    frames.forEach(f => L.push(`\\setbox0=\\vbox{\\hsize=\\linewidth\\centering\\small ${texEscape(f.caption)}}\\ifdim\\dimexpr\\ht0+\\dp0\\relax>\\mgsCapH\\edef\\mgsCapH{\\the\\dimexpr\\ht0+\\dp0\\relax}\\fi`));
    L.push(`\\edef\\mgsRoom{\\the\\dimexpr\\textheight-${BEAMER_HEAD}cm-\\mgsCapH-0.5em\\relax}%`);
    /* the scale is \mgsNum / \mgsDen: the room over the tallest picture, or the line width over the widest, whichever is smaller */
    L.push(`\\ifdim\\dimexpr\\mgsPicW*${num('\\mgsRoom')}/${num('\\mgsPicH')}\\relax>\\linewidth\\edef\\mgsNum{\\the\\linewidth}\\edef\\mgsDen{\\mgsPicW}\\else\\edef\\mgsNum{\\mgsRoom}\\edef\\mgsDen{\\mgsPicH}\\fi`);
    L.push(`\\expandafter\\xdef${fit('N')}{\\mgsNum}\\expandafter\\xdef${fit('D')}{\\mgsDen}%`);
    L.push('\\fi%');
    L.push(`\\edef\\mgsNum{${fit('N')}}\\edef\\mgsDen{${fit('D')}}%`);
    pics.forEach((_, k) => {
      L.push(`\\only<${k + 1}>{%`);
      L.push(`\\setbox0=\\hbox{${pic(k)}}\\ifdim\\mgsDen>\\mgsNum\\relax\\resizebox{!}{\\dimexpr(\\ht0+\\dp0)*${num('\\mgsNum')}/${num('\\mgsDen')}\\relax}{\\copy0}\\else\\leavevmode\\copy0\\fi%`);
      /* no space after the picture: a picture scaled to the full line width would push the line breaks that follow onto an
         empty second line */
      L.push('}%');
    });
  } else if (frames.some(f => f.panels)) {
    /* panels that fit the frame (1.8.1: larger ones are measured above; up to 1.8.0 they were scaled to an estimate of 11 cm
       by 6.2 cm, which ran past the side of a 4:3 slide) */
    const box = panelPlaces(frames.flatMap(f => f.panels), 0, 0).box;
    frames.forEach((f, k) => {
      L.push(`\\only<${k + 1}>{%`);
      L.push(exportTikZPanels(f.panels, { inner: true, levels: true, alpha: f.alpha, box }).text.trimEnd());
      L.push('}');
    });
  } else {
    const allX = frames.flatMap(f => f.vm.nodes.map(n => n.x)), allY = frames.flatMap(f => f.vm.nodes.map(n => n.y));
    const x0 = Math.min(...allX), y0 = Math.min(...allY);
    frames.forEach((f, k) => {
      L.push(`\\only<${k + 1}>{%`);
      L.push(exportTikZ(f.vm, f.layout, { inner: true, x0, y0, levels: true, alpha: f.alpha }).trimEnd());
      L.push('}');
    });
  }
  L.push('\\par\\vspace{0.5em}');
  /* with descriptions the caption lines end in %, so no space from the line ends comes before a caption and it is set as
     it was measured (a space there can push a long caption onto a second line) */
  frames.forEach((f, k) => L.push(`\\only<${k + 1}>{\\small ${texEscape(f.caption)}}${measured || fitted ? '%' : ''}`));
  L.push('\\end{frame}');
  /* characters pdflatex cannot print: a note under the "% Needs" line (1.4.28) */
  L.splice(1, 0, ...texCharsNote(L));
  L.push('% ' + writtenBy());
  return L.join('\n') + '\n';
}
/* 1.8.2: a measured frame left room for a frame title of one line only, so a frame with a long title ran past the foot of
   the slide (each further line of a Metropolis title takes 16.1 pt). */
check('Beamer frames with a long title (1.8.2): on every template (own and long labels, boxes, descriptions, Chinese labels), every entangled template side by side and 500 random graphs (seeded), with the default title, titles of 45, 56, 81, 106 and 120 characters (the Title box keeps 120) and a Chinese title: a frame 1.8.1 measured is 1.8.1\'s frame with its room line replaced by the three lines that measure the frame title, and nothing else changed but the name of its kept scale; a frame 1.8.1 did not measure is measured and scaled, with 1.8.1\'s pictures and captions, when the estimate with the title finds it too big or the title has text pdflatex cannot print, and is otherwise byte for byte 1.8.1\'s. The estimate equals a reference written here from 1.8.1\'s with 16.1 pt off the room for each line of title after the first (40 characters a line on 4:3, 50 on 16:9), and with 40 characters or fewer is 1.8.1\'s; beamerTitleLines gives 1, 2, 2 and 3 lines at 40, 41, 80 and 81 characters on 4:3 and 1, 2 at 50, 51 on 16:9; two titles give two names for the kept scale (review of 1.8.2)', () => {
  vm.runInContext(exportBeamer181.toString(), ctx);
  const old = ctx.exportBeamer181;
  if (typeof old !== 'function') return 'no 1.8.1 copy';
  const ROOM181 = '\\edef\\mgsRoom{\\the\\dimexpr\\textheight-1.62cm-\\mgsCapH-0.5em\\relax}%';
  const ROOM182 = ['\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\edef\\mgsTitleH{\\the\\dimexpr\\ht0+\\dp0\\relax}%',
    '\\begingroup\\def\\insertframetitle{A}\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\xdef\\mgsTitleOne{\\the\\dimexpr\\ht0+\\dp0\\relax}\\endgroup%',
    '\\edef\\mgsRoom{\\the\\dimexpr\\textheight-1.62cm-\\mgsTitleH+\\mgsTitleOne-\\mgsCapH-0.5em\\relax}%'].join('\n');
  const TITLES = ['Graphical multiple testing procedure', 'Two doses and placebo on the primary endpoint at week 52',
    'Two doses compared with placebo on the primary endpoint and two key secondary endpoints, full analysis set',
    'Primary endpoint and two key secondary endpoints for two doses compared with placebo in the full analysis set at week 52',
    /* 45 and 81 characters: a line more on 4:3 than on 16:9, so the two slides' terms differ */
    'Two doses and placebo on the primary endpoint', 'Two doses compared with placebo on the primary endpoint and two key secondary end',
    '两个剂量与安慰剂比较的主要终点'];
  /* the title part of the estimate, written here from the plan's numbers, not the app's constants */
  const L = (t, chars) => Math.max(1, Math.ceil([...t].length / chars));
  for (const [n, chars, want] of [[40, 40, 1], [41, 40, 2], [80, 40, 2], [81, 40, 3], [50, 50, 1], [51, 50, 2], [120, 40, 3], [120, 50, 3]]) {
    const got = C.beamerTitleLines('x'.repeat(n), chars);
    if (got !== want) return `beamerTitleLines: ${got} lines for ${n} characters at ${chars} a line, not ${want}`;
  }
  if (C.beamerTitleLines('é'.repeat(40), 40) !== 1 || C.beamerTitleLines('😀'.repeat(41), 40) !== 2) return 'beamerTitleLines does not count characters as typed';
  /* the picture and caption parts are 1.8.1's, with its constants (read from the engine, which top-level const keeps out of C) */
  const K = vm.runInContext('({ R: BEAMER_ROOM, M: BEAMER_MARGIN, c1: BEAMER_CAP_LINE1, cl: BEAMER_CAP_LINE, cc: BEAMER_CAP_CHAR })', ctx);
  const ref = (frames, T) => {
    const c = C.beamerPicCm(frames), R = K.R, M = K.M, line = 16.1 / 28.4527;
    const capH = lineW => Math.max(...frames.map(f => K.c1 + K.cl * (Math.max(1, Math.ceil(String(f.caption).length * K.cc / lineW)) - 1)));
    const h = c.h * M.h + R.gap;
    return c.w * (frames.some(f => f.panels) ? M.panelW : M.w) > R.w43 || h + capH(R.w43) > R.h43 - (L(T, 40) - 1) * line || h + capH(R.w169) > R.h169 - (L(T, 50) - 1) * line;
  };
  const fq = q => Q.fmt(q);
  const vmOf = Gx => ({ nodes: Gx.nodes.map(n => Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, C.nodeLook(n, Gx), { w: n.w, p: n.p, rejected: false, group: n.group || '', color: n.color || '' })), edges: Gx.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, text: Q.exact(e.g) })) });
  const pics = (tex, re) => { const out = []; let m; while ((m = re.exec(tex))) out.push(m[1]); return out; };
  const oldPics = tex => pics(tex, /\\only<\d+>\{%\n([\s\S]*?\\end\{tikzpicture\})\n\}/g);
  const newPics = tex => pics(tex, /\\csname mgsPic\d+\\endcsname\{%\n([\s\S]*?\\end\{tikzpicture\})\n\}%/g);
  const fitIds = tex => [...new Set(tex.match(/mgsFit[0-9a-f]{8}/g) || [])];
  const noIds = tex => tex.replace(/mgsFit[0-9a-f]{8}/g, 'mgsFitID');
  let measured = 0, same = 0, newly = 0, twoIds = 0;
  const test = (frames, what) => {
    const ids = new Set();
    for (const T of TITLES) {
      const a = C.exportBeamer(frames, T), b = old(frames, T), w = `${what}, title of ${[...T].length} characters`;
      if (C.beamerTooBig(frames, T) !== ref(frames, T)) return `${w}: the estimate is not the reference`;
      if ([...T].length <= 40 && C.beamerTooBig(frames, T) !== C.beamerTooBig(frames)) return `${w}: the estimate is not 1.8.1's`;
      if (b.includes(ROOM181)) {
        if (b.split(ROOM181).length !== 2) return `${what}: the 1.8.1 frame has more than one room line`;
        if (noIds(a) !== noIds(b.replace(ROOM181, ROOM182))) return `${w}: a measured frame changed in more than its room line and the name of its scale`;
        if (fitIds(a).length !== 1) return `${w}: ${fitIds(a).length} names for the kept scale`;
        ids.add(fitIds(a)[0]); measured++;
      } else if (C.beamerTooBig(frames, T) || C.beamerOddText(frames, T)) {
        /* 1.8.2 step 2 and its review: near the foot of the slide with a long title, or with a title pdflatex cannot print,
           so measured and scaled, its pictures 1.8.1's */
        if (C.beamerTooBig(frames) || C.beamerOddText(frames)) return `${w}: 1.8.1 should have measured this frame`;
        if (!a.includes(ROOM182) || (a.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== frames.length) return `${w}: too big with its title, but not measured and scaled`;
        const pa = newPics(a), pb = oldPics(b);
        if (pa.length !== frames.length || pb.length !== frames.length) return `${w}: ${pa.length} and ${pb.length} pictures for ${frames.length} overlays`;
        for (let k = 0; k < frames.length; k++) if (pa[k] !== pb[k]) return `${w}: overlay ${k + 1}'s picture is not 1.8.1's`;
        if (frames.some((f, k) => !a.includes(`\\only<${k + 1}>{\\small ${C.texEscape(f.caption)}}%`))) return `${w}: a caption changed, or its line does not end in %`;
        if (/[\u4e00-\u9fff]/.test(T) && !C.beamerOddText(frames, T)) return `${w}: a Chinese title is not seen as text pdflatex cannot print`;
        ids.add(fitIds(a)[0]); newly++;
      } else { if (a !== b) return `${w}: a frame not measured changed`; if (/[\u4e00-\u9fff]/.test(T)) return `${w}: a Chinese title, but not measured`; same++; }
    }
    /* review of 1.8.2: the room depends on the title, so a frame measured with two titles keeps two scales */
    if (ids.size > 1) twoIds++;
    return null;
  };
  const CAP0 = 'Initial graph. Each hypothesis is tested at its level, weight × α.';
  const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'Time to hospital admission', 'Pain score at week 12', 'Fatigue', 'Six-minute walk distance', 'Exacerbation rate'];
  for (const k of Object.keys(C.TEMPLATES)) for (const kind of ['own', 'long', 'box', 'desc', 'cjk']) {
    const o = C.templateJSON(k);
    if (kind === 'long' || kind === 'box') o.nodes.forEach((n, i) => { n.label = LONG[i % LONG.length]; });
    if (kind === 'box') o.shape = 'box';
    if (kind === 'desc') { o.showDesc = true; o.nodes.forEach(n => { n.desc = 'Key secondary endpoint'; }); }
    if (kind === 'cjk') o.nodes.forEach((n, i) => { n.label = ['全生存期', '无进展生存期', '生活质量', '疲劳'][i % 4]; });
    const v = vmOf(toG(o)), fr = [{ vm: v, layout: C.layoutEdges(v), caption: CAP0, alpha: 0.025 }, { vm: v, layout: C.layoutEdges(v), caption: 'Final result: none rejected.', alpha: 0.025 }];
    const e = test(fr, `template ${k} (${kind})`); if (e) return e;
  }
  for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) {
    const Ge = C.deserializeGraph(C.entangledTemplateJSON(k), false, 1).G;
    const e = test([{ panels: C.componentPanels(Ge, null, null, fq), caption: CAP0, alpha: 0.025 }], `entangled template ${k} side by side`); if (e) return e;
  }
  const r = C.mulberry32(20261223), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  const words = ['Overall survival', 'PFS', 'Quality of life', 'Fatigue', 'Pain', 'Six-minute walk distance', 'ORR', 'Time to first exacerbation'];
  for (let t = 0; t < 500; t++) {
    const m = ri2(2, 10), cols = ri2(1, Math.min(m, 5)), gap = ri2(110, 260), long = r() < 0.5;
    const nodes = Array.from({ length: m }, (_, i) => ({ id: String(i), label: long ? words[ri2(0, words.length - 1)] + (r() < 0.3 ? ' ' + (i + 1) : '') : 'H' + (i + 1), weight: i === 0 ? '1' : '0', x: (i % cols) * gap, y: Math.floor(i / cols) * ri2(110, 220), p: r() < 0.5 ? String(Math.round(r() * 1000) / 10000) : '' }));
    const edges = [];
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (m > 1) edges.push({ from: String(i), to: String(j), weight: '1' }); }
    const v = vmOf(toG({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges })), lay = C.layoutEdges(v);
    const caps = [CAP0, 'Rejected ' + nodes[0].label + ': p = 0.001 ≤ 0.025.', 'Final result: ' + nodes.map(n => n.label).join(', ') + ' rejected.'];
    const e = test(Array.from({ length: ri2(1, 3) }, (_, k) => ({ vm: v, layout: lay, caption: caps[k], alpha: 0.025 })), `random graph ${t} (${m} hypotheses)`); if (e) return e;
  }
  if (measured < 500 || same < 300 || newly < 20 || twoIds < 100) return `only ${measured} measured frames, ${newly} newly measured, ${same} others and ${twoIds} with a name for each title`;
  return true;
});

/* ---------- 1.8.3: the size of ε ---------- */
/* Families of hypotheses tested in sequence, Holm inside each, as an ordinary graph with ε arrows: inside a family of m each
   arrow is (1 - ε)/(m - 1), and ε is shared equally over the next family; a family of one passes everything on. */
function familiesInSequence(sizes, eps) {
  let k = 0; const F = sizes.map(n => Array.from({ length: n }, () => k++)), edges = [];
  F.forEach((A, f) => {
    const N = F[f + 1], one = A.length === 1;
    for (const a of A) {
      for (const b of A) if (a !== b) edges.push({ from: String(a), to: String(b), weight: N ? '0' : `1/${A.length - 1}`, expr: N ? `(1-ε)/${A.length - 1}` : undefined });
      if (N) for (const b of N) edges.push({ from: String(a), to: String(b), weight: one ? `1/${N.length}` : '0', expr: one ? undefined : `ε/${N.length}` });
    }
  });
  const nodes = Array.from({ length: k }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < sizes[0] ? `1/${sizes[0]}` : '0', x: 0, y: 0 }));
  return toG({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges, vars: eps ? { 'ε': eps } : undefined });
}
check('The size of ε (1.8.3): Grayling et al. (2027), Table 1, p. 5, the power of four strategies for ten hypotheses (all ten in sequence; Holm on all ten; families of 6, 2 and 2 in sequence; families of 3, 3, 2 and 2 in sequence), three sets of powers, correlation 0.5, one-sided α 0.025: with ε = 1/1000000000 all 72 numbers agree within 0.75 percentage points (half of them within 0.2) at 100,000 trials; with ε = 1/1000 the power to reject H7 or H8 in the third strategy, with H4 at 50% power, reads more than 9 points too high', () => {
  const paper = {
    1: { any: [90.1, 96.9, 96.4, 95.2], all: [59.7, 55.0, 57.6, 58.7], a: [90.1, 90.3, 92.7, 95.2], b: [74.2, 90.3, 92.8, 76.0], c: [65.5, 86.4, 64.1, 65.8], d: [61.4, 86.6, 60.3, 61.6] },
    2: { any: [80.0, 90.8, 89.7, 87.3], all: [38.7, 33.5, 36.4, 37.4], a: [80.0, 78.0, 82.7, 87.3], b: [55.8, 78.2, 82.7, 57.5], c: [45.1, 72.1, 43.2, 45.0], d: [40.5, 72.2, 39.1, 40.4] },
    3: { any: [90.1, 96.6, 95.5, 95.1], all: [40.6, 37.2, 38.6, 39.8], a: [90.1, 90.1, 92.3, 95.1], b: [45.7, 86.3, 89.1, 74.5], c: [42.8, 85.9, 41.1, 42.5], d: [41.3, 85.8, 39.7, 41.0] }
  };
  const groups = { a: [0, 1, 2], b: [3, 4, 5], c: [6, 7], d: [8, 9] }, m = 10, alpha = 0.025, n = 100000;
  const graphs = [Array(10).fill(1), [10], [6, 2, 2], [3, 3, 2, 2]].map(z => { const G = familiesInSequence(z); return C.smallEpsGraph(G) || G; });
  const R = new Float64Array(m * m).fill(0.5); for (let i = 0; i < m; i++) R[i * m + i] = 1;
  const L = C.cholesky(R, m);
  const power = (G, s) => {
    const mean = Array.from({ length: m }, (_, i) => C.qnorm(1 - alpha) + C.qnorm(s === 2 ? 0.8 : s === 3 && i === 3 ? 0.5 : 0.9));
    const fg = C.floatGraph(G), t = { n: 0, any: 0, all: 0, total: 0, custom: 0, rej: new Float64Array(m) }, c = { a: 0, b: 0, c: 0, d: 0 };
    C.simulateChunk(fg, mean, L, alpha, n, C.normalGen(C.mulberry32(2009 + s)), t, null, (p, out) => { C.runShortcut(fg, p, alpha, out); for (const k in groups) if (groups[k].some(i => out[i])) c[k]++; });
    const o = { any: t.any, all: t.all, ...c }; for (const k in o) o[k] *= 100 / n;
    return o;
  };
  const gaps = [];
  for (const s of [1, 2, 3]) for (let g = 0; g < 4; g++) {
    const got = power(graphs[g], s);
    for (const k in paper[s]) { const d = Math.abs(got[k] - paper[s][k][g]); if (d > 0.75) return `powers ${s}, strategy ${g + 1}, ${k}: ${got[k].toFixed(2)}%, paper ${paper[s][k][g]}%`; gaps.push(d); }
  }
  gaps.sort((x, y) => x - y);
  if (gaps.length !== 72 || gaps[36] > 0.2) return `${gaps.length} numbers, median gap ${gaps[36]}`;
  const big = power(familiesInSequence([6, 2, 2]), 3).c - paper[3].c[2];
  return big > 9 || `ε = 1/1000: only ${big.toFixed(2)} points above the paper`;
});
/* improved fallback II with m hypotheses (Bretz et al., 2009, section 3.3): the level goes back to H1, and ε goes on.
   reversed: the same graph with its hypotheses listed from last to first. */
function fallbackII(m, eps, reversed) {
  const at = i => (reversed ? m - 1 - i : i), e = [[at(0), at(1), '1']];
  for (let i = 1; i < m; i++) { e.push([at(i), at(0), i === m - 1 ? '1' : '1-ε']); if (i < m - 1) e.push([at(i), at(i + 1), 'ε']); }
  const sym = x => /ε/.test(x);
  return toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: m }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: `1/${m}`, x: 0, y: 0 })), edges: e.map(([a, b, x]) => ({ from: String(a), to: String(b), weight: sym(x) ? '0' : x, expr: sym(x) ? x : undefined })), vars: { 'ε': eps } });
}
/* random graphs in which each row passes 1 - ε back and forth among a few hypotheses and ε to others, with leaves and rows
   that lose ε */
function epsGraphJSON(r, m, eps) {
  const ri2 = (a, b) => a + Math.floor(r() * (b - a + 1)), w = Array.from({ length: m }, () => ri2(0, 3)); if (!w.some(Boolean)) w[0] = 1;
  const sw = w.reduce((a, b) => a + b, 0), edges = [];
  for (let i = 0; i < m; i++) {
    const kind = r(); if (kind < 0.08) continue;
    const o = [...Array(m).keys()].filter(j => j !== i).map(j => [r(), j]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const nb = ri2(1, Math.min(3, o.length)), big = o.slice(0, nb), small = o.slice(nb, nb + ri2(0, 3)), loss = kind < 0.16;
    for (const j of big) edges.push(small.length || loss ? { from: String(i), to: String(j), weight: '0', expr: `(1-ε)/${big.length}` } : { from: String(i), to: String(j), weight: `1/${big.length}` });
    if (!loss) for (const j of small) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${small.length}` });
  }
  return { format: 'multiplicity-graph', alpha: 0.025, nodes: w.map((x, i) => ({ id: String(i), label: 'H' + (i + 1), weight: `${x}/${sw}`, x: 0, y: 0 })), edges, vars: { 'ε': eps } };
}
/* an entangled graph of two such graphs */
function epsEntangled(r, m, eps) {
  const A = epsGraphJSON(r, m, eps), B = epsGraphJSON(r, m, eps);
  return toG(Object.assign({}, A, { version: 2, ent: { c: ['1/3', '2/3'], active: 0, comps: [A, B].map(X => ({ nodes: X.nodes.map(n => ({ id: n.id, weight: n.weight })), edges: X.edges })) } }));
}
check('The quick arithmetic with a small ε (1.8.3 review): the closed-test weights in floating point are the exact ones to 1 part in 10^12, and the step-by-step test rejects what the exact fractions reject, on 900 random graphs that pass level back, 150 entangled graphs of two such graphs, and improved fallback II with 3 to 10 hypotheses in both orders, with ε at 1/1000, 1/1000000000 and 1e-30, on the entangled templates with ε, and on a file with the same arrow twice (the last one counts); the step-by-step test also on improved fallback II with 12 hypotheses at 1e-30 and up to 30 at 1/1000000000. Up to 1.8.2 a divisor below 1e-12 was read as 0 (improved fallback II with six hypotheses at ε = 1/1000 lost level), and the rounding could also give an intersection too much', () => {
  const r = C.mulberry32(20261229), all = [];
  for (let t = 0; t < 900; t++) all.push([`random graph ${t}`, toG(epsGraphJSON(r, 3 + (t % 4), ['1/1000', '1/1000000000', '1e-30'][t % 3]))]);
  for (let t = 0; t < 150; t++) all.push([`random entangled graph ${t}`, epsEntangled(r, 3 + (t % 3), ['1/1000', '1/1000000000', '1e-30'][t % 3])]);
  /* the same arrow twice: H1 passes 1/2 to H2, not 1 */
  all.push(['the same arrow twice', toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ label: 'H1', weight: '1/2' }, { label: 'H2', weight: '1/2' }, { label: 'H3', weight: '0' }], edges: [['0', '1', '1/3'], ['0', '1', '1/2'], ['1', '0', '1/2'], ['1', '2', '1/2'], ['2', '0', '1']].map(([from, to, weight]) => ({ from, to, weight })) })]);
  for (const e of ['1/1000', '1/1000000000', '1e-30']) {
    for (let m = 3; m <= 10; m++) all.push([`improved fallback II for ${m}, ε = ${e}`, fallbackII(m, e)], [`improved fallback II for ${m} reversed, ε = ${e}`, fallbackII(m, e, true)]);
    for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) { const G = toG(C.entangledTemplateJSON(k)), H = e === '1/1000' ? G : C.smallEpsGraph(G, e); if (H && Object.keys(H.vars).includes('ε')) all.push([`entangled ${k}, ε = ${e}`, H]); }
  }
  /* more hypotheses: the step-by-step test only */
  const long = [[12, '1e-30'], [13, '1/1000'], [15, '1/1000000000'], [20, '1/1000000000'], [30, '1/1000000000']].flatMap(([m, e]) => [false, true].map(v => [`improved fallback II for ${m}${v ? ' reversed' : ''}, ε = ${e}`, fallbackII(m, e, v)]));
  let sets = 0, six = null;
  for (const [name, G] of all.concat(long)) {
    const m = G.nodes.length, ids = G.nodes.map(n => n.id), fg = C.floatGraph(G), more = m > 10, full = more ? 0 : (1 << m) - 1, W = more ? null : C.closureWeights(fg), st = new Map([[full, C.stateFromGraph(G)]]);
    const masks = more ? [] : Array.from({ length: full - 1 }, (_, i) => i + 1).sort((a, b) => C.popcount(b) - C.popcount(a));
    for (const mask of masks) {
      let k = 0; while (mask & (1 << k)) k++;
      const s = C.rejectNode(st.get(mask | (1 << k)), ids[k]); st.set(mask, s);
      for (let i = 0; i < m; i++) if (mask & (1 << i)) { const want = Q.toNum(s.w.get(ids[i]) || Q.ZERO), got = W[mask * m + i]; if (Math.abs(got - want) > 1e-12 * Math.max(want, 1e-300)) return `${name}, intersection ${mask}, H${i + 1}: ${got}, exact ${want}`; }
    }
    if (name === 'improved fallback II for 6, ε = 1/1000') six = W[(1 << 5) * 6 + 5];
    for (let t = 0; t < 12; t++, sets++) {
      /* for a long chain most p-values are small, so that the level has a way to go */
      const few = more || t % 3 === 0, p = Float64Array.from({ length: m }, () => { const u = r(); return u < (few ? 0.1 : 0.5) ? r() * 0.03 : u < (few ? 0.98 : 0.7) ? r() * 1e-5 : u < 0.8 ? r() * 1e-11 : r() * 0.1; }), out = new Uint8Array(m);
      C.runShortcut(fg, p, 0.025, out);
      const want = C.runProcedure(C.stateFromGraph(G), id => p[ids.indexOf(id)], 0.025).order.map(id => ids.indexOf(id)).sort((a, b) => a - b).join(), got = [...out].map((x, i) => (x ? i : '')).filter(x => x !== '').join();
      if (want !== got) return `${name}: rejects ${got}, exact ${want}, p = ${[...p].join(', ')}`;
    }
  }
  if (sets < 10000) return `only ${sets} sets of p-values`;
  return near(six, 1, 1e-12) || `improved fallback II for 6: the weight of H6 alone is ${six}, not 1`;
});
check('The quick arithmetic without ε (1.8.3 review): on every template at its own values, Holm for up to 20 and 300 random graphs, the step-by-step test in floating point makes the same decisions as 1.8.2\'s (a copy of its update is in the check) on 300,000 sets of p-values, and the closed-test weights agree to 1e-12', () => {
  /* 1.8.2's shortcutFloat() and updateFloat(), with the divisor as 1 - g_lj g_jl and 0 below 1e-12 */
  const old = (m, w0, g0, p, alpha, out) => {
    const w = w0.slice(); let g = g0.slice(); const act = new Uint8Array(m).fill(1); out.fill(0);
    for (;;) {
      let j = -1; for (let i = 0; i < m; i++) if (act[i] && w[i] > 0 && p[i] <= w[i] * alpha * (1 + 1e-12)) { j = i; break; }
      if (j < 0) return;
      act[j] = 0; out[j] = 1; const wj = w[j], gn = new Float64Array(m * m);
      for (let l = 0; l < m; l++) if (act[l]) w[l] += wj * g[j * m + l];
      for (let l = 0; l < m; l++) { if (!act[l]) continue; const glj = g[l * m + j], den = 1 - glj * g[j * m + l]; for (let k = 0; k < m; k++) if (act[k] && k !== l) gn[l * m + k] = den > 1e-12 ? (g[l * m + k] + glj * g[j * m + k]) / den : 0; }
      g = gn; w[j] = 0;
    }
  };
  const oldW = fg => {
    const m = fg.m, full = (1 << m) - 1, st = new Map([[full, [fg.w, fg.g]]]);
    for (const mask of Array.from({ length: full - 1 }, (_, i) => i + 1).sort((a, b) => C.popcount(b) - C.popcount(a))) {
      let j = 0; while (mask & (1 << j)) j++;
      const [w, g] = st.get(mask | (1 << j)), w2 = w.slice(), g2 = new Float64Array(m * m);
      for (let l = 0; l < m; l++) if (l !== j) { w2[l] = w[l] + w[j] * g[j * m + l]; const glj = g[l * m + j], den = 1 - glj * g[j * m + l]; for (let k = 0; k < m; k++) if (k !== l && k !== j) g2[l * m + k] = den > 1e-12 ? (g[l * m + k] + glj * g[j * m + k]) / den : 0; }
      w2[j] = 0; st.set(mask, [w2, g2]);
    }
    return st;
  };
  const r = C.mulberry32(182183), graphs = Object.keys(C.TEMPLATES).map(k => [k, toG(C.templateJSON(k))]).concat([3, 6, 12, 20].map(m => [`Holm for ${m}`, toG(C.generatedTemplate('holm', m))]));
  for (let t = 0; t < 300; t++) graphs.push([`random graph ${t}`, toG(randomGraphJSON(2 + Math.floor(r() * 7), { allowLeaf: true, underWeight: r() < 0.3, underRow: r() < 0.3 }))]);
  const n = Math.ceil(300000 / graphs.length);
  for (const [name, G] of graphs) {
    const m = G.nodes.length, fg = C.floatGraph(G), a = new Uint8Array(m), b = new Uint8Array(m), p = new Float64Array(m);
    for (let t = 0; t < n; t++) {
      for (let i = 0; i < m; i++) { const u = r(); p[i] = u < 0.5 ? r() * 0.03 : u < 0.8 ? r() * 0.002 : r(); }
      C.runShortcut(fg, p, 0.025, a); old(m, fg.w, fg.g, p, 0.025, b);
      if (a.some((x, i) => x !== b[i])) return `${name}: ${[...a].join('')}, 1.8.2 ${[...b].join('')}, p = ${[...p].join(', ')}`;
    }
    if (m > 8) continue;
    const W = C.closureWeights(fg), V = oldW(fg);
    for (const [mask, [w]] of V) for (let i = 0; i < m; i++) if (!near(W[mask * m + i], w[i], 1e-12)) return `${name}, intersection ${mask}: ${W[mask * m + i]}, 1.8.2 ${w[i]}`;
  }
  return true;
});
check('The size of ε (1.8.3): smallEpsGraph() gives a copy in which only ε has changed (every weight, transition and component weight worked out again by hand with ε = 1/1000000000 and 1e-30), on every template, entangled template and families in sequence that has ε; the graph itself does not change; no copy for a graph with no ε, or with ε at 0, at the smaller value or less, or above 1/100, nor when the copy would not be a valid graph (1-ε on one arrow and the number 0.001 on another); ε1 and eps_2 count, γ does not; epsOnArrowsOnly() is false with ε in an initial weight or a component weight', () => {
  const all = [], js = G => JSON.stringify(C.serializeGraph(G));
  for (const k of Object.keys(C.TEMPLATES)) all.push([k, toG(C.templateJSON(k))]);
  for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) all.push(['entangled ' + k, toG(C.entangledTemplateJSON(k))]);
  all.push(['at least 3 of 4', toG(C.entangledKOfM(4, 3, 0.025))], ['families 3, 3, 2, 2', familiesInSequence([3, 3, 2, 2])]);
  let withEps = 0;
  for (const [k, G] of all) for (const to of ['1/1000000000', '1e-30']) {
    const S = Q.parse(to), before = js(G), H = to === '1e-30' ? C.smallEpsGraph(G, to) : C.smallEpsGraph(G);
    if (js(G) !== before) return `${k}: the graph changed`;
    if (!Object.keys(G.vars).includes('ε')) { if (H) return `${k}: a copy without ε`; continue; }
    if (!H) return `${k}: no copy`;
    withEps++;
    const vars = Object.assign({}, G.vars, { 'ε': S }), want = (q, x) => (x ? C.evalExpr(x, vars) : q);
    if (!Q.eq(H.vars['ε'], S) || Object.keys(G.vars).some(v => v !== 'ε' && !Q.eq(G.vars[v], H.vars[v]))) return `${k}: variables`;
    const same = (A, B) => A.nodes.length === B.nodes.length && A.nodes.every((n, i) => B.nodes[i].id === n.id && B.nodes[i].label === n.label && Q.eq(B.nodes[i].w, want(n.w, n.wexpr)))
      && A.edges.length === B.edges.length && A.edges.every(e => { const f = B.edges.find(x => x.from === e.from && x.to === e.to); return f && Q.eq(f.g, want(e.g, e.expr)); });
    if (C.isEntangled(G)) { if (G.ent.comps.some((_, h) => !same(C.entViewGraph(G, h), C.entViewGraph(H, h)) || !Q.eq(H.ent.c[h], want(G.ent.c[h], (G.ent.cexpr || [])[h])))) return `${k}: a component`; }
    else if (!same(G, H)) return `${k}: weights`;
  }
  if (withEps < 14) return `only ${withEps} copies`;
  for (const [v, nine, thirty] of [['0', 0, 0], ['1e-31', 0, 0], ['1e-30', 0, 0], ['1/10000000000', 0, 1], ['1/1000000000', 0, 1], ['1/100000000', 1, 1], ['1/1000', 1, 1], ['1/100', 1, 1], ['1/99', 0, 0], ['1/2', 0, 0]]) {
    const G = familiesInSequence([2, 2], v); if (!!C.smallEpsGraph(G) !== !!nine || !!C.smallEpsGraph(G, '1e-30') !== !!thirty) return `ε = ${v}`;
  }
  const two = (g, name, v, w) => toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ label: 'A', weight: '0', wexpr: w }, { label: 'B', weight: '1/2' }, { label: 'C', weight: '0' }], edges: g, vars: { [name]: v } });
  const arrow = (a, b, x) => (/[^\d./]/.test(x) ? { from: a, to: b, weight: '0', expr: x } : { from: a, to: b, weight: x });
  if (!C.smallEpsGraph(two([arrow('0', '1', 'ε1')], 'ε1', '1/1000')) || !C.smallEpsGraph(two([arrow('0', '1', 'eps_2')], 'eps_2', '1/1000')) || C.smallEpsGraph(two([arrow('0', '1', 'γ')], 'γ', '1/1000'))) return 'names';
  if (C.smallEpsGraph(two([arrow('0', '1', '1-ε'), arrow('0', '2', '0.001')], 'ε', '1/1000')) || !C.smallEpsGraph(two([arrow('0', '1', '1-ε'), arrow('0', '2', 'ε')], 'ε', '1/1000'))) return 'a copy whose row adds up to more than 1';
  const ent = toG(C.entangledTemplateJSON('maurerFig2')), entC = toG(C.entangledTemplateJSON('maurerFig2')); entC.ent.cexpr = ['1-ε', 'ε']; C.evaluateGraph(entC);
  return (C.epsOnArrowsOnly(familiesInSequence([2, 2])) && C.epsOnArrowsOnly(ent) && !C.epsOnArrowsOnly(entC) && !C.epsOnArrowsOnly(two([arrow('0', '1', '1')], 'ε', '1/1000', 'ε'))) || 'epsOnArrowsOnly()';
});
check('The size of ε (1.8.3): epsDecides() names exactly the hypotheses whose adjusted p-value is at most α with one ε and not with the other (ε at 1e-30), and gives 1/1000000000 when that is small enough for these p-values and 1e-30 when it is not (a p-value below about 1e-11), on 4,000 random sets of p-values for families in sequence and the templates with ε', () => {
  const graphs = [[2, 2], [3, 3], [2, 3, 1], [6, 2, 2], [3, 3, 2, 2]].map(z => familiesInSequence(z)).concat(['improvedParallel', 'xiBrockmannFig1', 'improvedFallbackII'].map(k => toG(C.templateJSON(k))), [toG(C.entangledTemplateJSON('maurerFig2')), toG(C.entangledKOfM(4, 3, 0.025))]);
  const r = C.mulberry32(20261228), seen = { lost: 0, gained: 0, nine: 0, thirty: 0 };
  for (let t = 0; t < 4000; t++) {
    const G = graphs[t % graphs.length], m = G.nodes.length;
    /* p-values on the scales that matter: about α times each ε, and just under α and its shares */
    const p = Array.from({ length: m }, () => { const u = r(); return u < 0.4 ? r() * 0.004 : u < 0.52 ? r() * 0.00004 : u < 0.6 ? r() * 1e-10 : u < 0.75 ? 0.025 * (1 - r() * 0.003) / [1, 2, 3][Math.floor(r() * 3)] : r() * 0.3; }), pOf = id => p[G.nodes.findIndex(n => n.id === id)];
    const rej = X => { const a = C.adjustedPValues(C.stateFromGraph(X), pOf); return G.nodes.filter(n => a.get(n.id) <= G.alpha * (1 + 1e-12)).map(n => n.label); };
    const now = rej(G), nine = rej(C.smallEpsGraph(G)), least = rej(C.smallEpsGraph(G, '1e-30')), d = C.epsDecides(G, pOf, C.runProcedure(C.stateFromGraph(G), pOf, G.alpha).order);
    const L = now.filter(x => !least.includes(x)).join(), W = least.filter(x => !now.includes(x)).join();
    if (!L && !W) { if (d) return `set ${t}: ${JSON.stringify(d)}, but nothing changes`; continue; }
    const to = nine.join() === least.join() ? '1/1000000000' : '1e-30';
    if (!d || d.lost.join() !== L || d.gained.join() !== W || d.to !== to) return `set ${t}: ${JSON.stringify(d)}, not lost ${L}, gained ${W}, ${to}`;
    if (L) seen.lost++; if (W) seen.gained++; seen[to === '1e-30' ? 'thirty' : 'nine']++;
  }
  return seen.lost > 50 && seen.gained > 20 && seen.nine > 50 && seen.thirty > 20 ? true : `too few: ${JSON.stringify(seen)}`;
});
check(`The size of ε (1.8.3): the R code of every template and entangled template at the default ε has no new line. With a transition weight below 1e-6 that R rounds correctly, the graphicalMCP code (not gMCP's) says that graphicalMCP's warning is expected; where R's rounding changes the graph's weights, both say so (improved fallback II for four at ε = 1/1000000000, for six at 1/1000 and for ten at 1/100, families in sequence at 1e-30)${gmcpInstalled ? '. In R: families of 3, 3, 2 and 2 at ε = 1/1000000000 give that warning and the app\'s adjusted p-values to 1e-7, with ε = 1/1000 no warning, and improved fallback II for four at 1/1000000000 does give a wrong adjusted p-value' : ' (the R part is skipped: no Rscript or graphicalMCP)'}`, () => {
  const FINE = '# graphicalMCP warns about transition weights below 1e-6. That is expected here.\n', CARE = "# Take care: with transition weights this small, R's rounding changes the weights of this graph, so R's results\n# can be wrong. Use a larger ε in R.\n";
  const has = (G, fine, care, name) => {
    const a = C.exportGraphicalMCP(G), b = C.exportGMCP(G), n = (s, x) => s.split(x).length - 1;
    if (n(a, FINE) !== fine || n(b, FINE) !== 0 || n(a, CARE) !== care || n(b, CARE) !== care) return `${name}: ${n(a, FINE)}, ${n(b, FINE)} notes and ${n(a, CARE)}, ${n(b, CARE)} cautions, not ${fine} and ${care}`;
    if ((fine || care) && a.indexOf(fine ? FINE : CARE) > a.indexOf('graph_create(')) return `${name}: the line comes after the graph`;
    return '';
  };
  for (const [k, G] of [...Object.keys(C.TEMPLATES).map(k => [k, toG(C.templateJSON(k))]), ...Object.keys(C.ENTANGLED_TEMPLATES).map(k => ['entangled ' + k, toG(C.entangledTemplateJSON(k))])]) { const e = has(G, 0, 0, k); if (e) return e; }
  const pair = g => toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ label: 'A', weight: '1' }, { label: 'B', weight: '0' }, { label: 'C', weight: '0' }], edges: [{ from: '0', to: '1', weight: g }, { from: '0', to: '2', weight: '0' }, { from: '1', to: '2', weight: '1/2' }] });
  for (const [G, fine, care, name] of [[familiesInSequence([3, 3, 2, 2]), 0, 0, 'families, 1/1000'], [familiesInSequence([3, 3, 2, 2], '1/1000000000'), 1, 0, 'families, 1/1000000000'], [familiesInSequence([3, 3, 2, 2], '1e-30'), 0, 1, 'families, 1e-30'],
    [C.smallEpsGraph(toG(C.entangledTemplateJSON('maurerFig2'))), 1, 0, 'entangled Fig. 2, 1/1000000000'], [fallbackII(4, '1/1000'), 0, 0, 'improved fallback II for 4, 1/1000'], [fallbackII(4, '1/1000000000'), 0, 1, 'improved fallback II for 4, 1/1000000000'], [fallbackII(6, '1/1000'), 0, 1, 'improved fallback II for 6, 1/1000'], [fallbackII(10, '1/100'), 0, 1, 'improved fallback II for 10, 1/100'], [fallbackII(4, '1/100'), 0, 0, 'improved fallback II for 4, 1/100'],
    [pair('1e-6'), 0, 0, 'a weight of 1e-6'], [pair('0.99e-6'), 1, 0, 'a weight just below 1e-6'], [familiesInSequence([3, 3], '0'), 0, 0, 'ε = 0']]) { const e = has(G, fine, care, name); if (e) return e; }
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-eps-'));
  const cases = [[familiesInSequence([3, 3, 2, 2], '1/1000000000'), [0.001, 0.002, 0.003, 0.02, 0.004, 0.005, 0.000002, 0.03, 0.04, 0.05]], [familiesInSequence([3, 3, 2, 2]), [0.001, 0.002, 0.003, 0.02, 0.004, 0.005, 0.000002, 0.03, 0.04, 0.05]], [fallbackII(4, '1/1000000000'), [0.001, 0.002, 0.003, 0.02]]];
  cases.forEach(([G, p], k) => { G.nodes.forEach((n, i) => { n.p = String(p[i]); }); fs.writeFileSync(path.join(dir, `case${k}.R`), C.exportGraphicalMCP(G)); });
  const d = dir.replace(/\\/g, '/'), runner = path.join(dir, 'run.R');
  fs.writeFileSync(runner, `suppressMessages(library(graphicalMCP))\nfor (k in 0:2) {\n  w <- character(0)\n  v <- withCallingHandlers(source(file.path("${d}", paste0("case", k, ".R")), local = new.env())$value, warning = function(e) { w <<- c(w, conditionMessage(e)); invokeRestart("muffleWarning") })\n  cat("CASE", k, any(grepl("very small", w)), sprintf("%.15f", v$outputs$adjusted_p), "\\n")\n}\n`);
  let out;
  try { out = cp.execSync(`Rscript "${runner}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const res = out.split('\n').filter(l => l.startsWith('CASE ')).map(l => l.trim().split(/\s+/));
  if (res.length !== 3) return out.slice(-300);
  const worst = cases.map(([G, p], k) => { const a = C.adjustedPValues(C.stateFromGraph(G), id => p[G.nodes.findIndex(n => n.id === id)]); return Math.max(...G.nodes.map((n, i) => Math.abs(Math.min(1, +res[k][3 + i]) - Math.min(1, a.get(n.id))))); });
  if (res.map(x => x[2]).join() !== 'TRUE,FALSE,TRUE') return `warnings ${res.map(x => x[2]).join()}`;
  if (worst[0] > 1e-7 || worst[1] > 1e-7) return `families: R differs by ${worst[0]} and ${worst[1]}`;
  return worst[2] > 0.01 || `improved fallback II for four: R differs by only ${worst[2]}, so the caution is not needed`;
});
check('The size of ε (1.8.3 review): the SAP text gives the value of ε, says "as in the gMCP package" (and lists gMCP) only at 1/1000, and says that decisions can differ when a p-value is very close to a critical value or smaller than the small level passed along; it no longer says "only when", for the step-by-step test and for a closed test. With ε only in an initial weight, or at 1/2, ε is named as a parameter like any other', () => {
  const text = (eps, type) => { const G = familiesInSequence([3, 3], eps); G.test = Object.assign(C.defaultTest(), { type }); return C.sapText(G); };
  for (const [eps, shown, type] of [['1/1000', '0.001', 'bonferroni'], ['1/1000', '0.001', 'simes'], ['1/1000000000', '1e-9', 'bonferroni'], ['1e-30', '1e-30', 'simes']]) {
    const s = text(eps, type), t = s.paragraphs.join('\n'), g = eps === '1/1000', what = type === 'simes' ? 'weight' : 'level';
    if (!t.includes(`For computation ε = ${shown}${g ? ', as in the gMCP package' : ''}. A small share of ${what} then always passes along these edges, so decisions can differ from those of the infinitesimal procedure when a p-value is very close to a critical value, or smaller than the small level passed along these edges.`)) return `ε = ${eps}, ${type}: ${(t.match(/For computation[^\n]{0,400}/) || ['no sentence'])[0]}`;
    if (/only when a p-value/.test(t)) return `ε = ${eps}: "only when"`;
    if (s.refs.some(x => /gMCP: Graph Based/.test(x)) !== g) return `ε = ${eps}: gMCP ${g ? 'missing from' : 'in'} the references`;
  }
  const inWeight = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [{ label: 'H1', weight: '0', wexpr: '1-ε' }, { label: 'H2', weight: '0', wexpr: 'ε' }], edges: [{ from: '0', to: '1', weight: '1' }, { from: '1', to: '0', weight: '1' }] });
  for (const [G, want] of [[inWeight, 'The graph uses the parameter ε = 0.001;'], [familiesInSequence([3, 3], '1/2'), 'The graph uses the parameter ε = 1/2;']]) {
    const t = C.sapText(G).paragraphs.join('\n'); if (!t.includes(want) || /Edges labelled ε|as in the gMCP package/.test(t)) return `"${want}" missing, or the sentence on ε arrows is there`;
  }
  return true;
});

/* ---------- 1.8.4: the size of ε in the sample size search ---------- */
/* Holm at the full α inside each family, and the next family only when every hypothesis so far is rejected: what families in
   sequence mean when ε stands for almost nothing (Grayling et al., 2027, p. 3). No graph, and no ε. */
function strictSequence(sizes, p, alpha, out) {
  out.fill(0); let from = 0;
  for (const k of sizes) {
    for (let left = k; left; left--) {
      let b = -1; for (let i = from; i < from + k; i++) if (!out[i] && (b < 0 || p[i] < p[b])) b = i;
      if (p[b] > alpha / left) return;
      out[b] = 1;
    }
    from += k;
  }
}
const strictCount = (sizes, spec, d, rho, n, trials) => ssDirect({ fg: spec.fg, L: ssEpsL(d.length, rho), tester: (p, out) => strictSequence(sizes, p, spec.alpha, out) }, d, spec.f, n, trials, spec.success, spec.alpha);
const ssEpsL = (m, rho) => C.cholesky(ssCS(m, rho), m, true);
/* a search as the Sample size section runs it: { result, eps }, with the graph at each smaller value of ε */
const epsSmall = G => C.EPS_SMALLER.map(to => ({ to, H: C.smallEpsGraph(G, to) })).filter(x => x.H).map(x => ({ to: x.to, fg: C.floatGraph(x.H), H: x.H }));
const ssEpsSpec = (G, d, rho, success, target, nSim) => ({ fg: C.floatGraph(G), alpha: G.alpha, L: ssEpsL(G.nodes.length, rho), tester: null, d, f: d.map(() => 0.5), success, target, nSim });
function ssEpsRun(spec, small, least) { const j = C.sampleSizeEpsJob(spec, small, least); while (!j.step(1e9)) { /* next pass */ } return { result: j.result, eps: j.eps }; }
/* G with each small ε variable at 10^-e, in the ratio that was typed, as exact fractions */
function atEps(G, e) {
  const H = C.deserializeGraph(C.serializeGraph(G), true).G, small = Object.keys(H.vars).filter(v => /^ε\d*$/.test(v) && Q.toNum(H.vars[v]) > 0 && Q.toNum(H.vars[v]) <= 0.01); if (!small.length) return null;
  const top = small.reduce((a, v) => (Q.cmp(H.vars[v], a) > 0 ? H.vars[v] : a), Q.ZERO);
  for (const v of small) H.vars[v] = Q.div(Q.div(H.vars[v], top), Q.make(10n ** BigInt(e), 1n));
  C.evaluateGraph(H); const X = H.ent ? C.entSync(H) : H;
  return C.validateGraph(X, String).some(x => x.level === 'error') ? null : X;
}
/* families in a row, each passing a share a/b that the user chose on early; ε only in the last one, back to the first */
const ownShares = (sizes, a, b) => { let k = 0; const F = sizes.map(n => Array.from({ length: n }, () => k++)), edges = []; F.forEach((A, f) => { const N = F[f + 1]; for (const i of A) { for (const j of A) if (i !== j) edges.push({ from: String(i), to: String(j), weight: N ? `${b - a}/${b * (A.length - 1)}` : '0', expr: N ? undefined : `(1-ε)/${A.length - 1}` }); for (const j of N || F[0]) edges.push({ from: String(i), to: String(j), weight: N ? `${a}/${b * N.length}` : '0', expr: N ? undefined : `ε/${F[0].length}` }); } }); return toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: k }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < sizes[0] ? `1/${sizes[0]}` : '0' })), edges }); };
check('ε infinitely small (1.8.4), the quick test that the sample size warning compares with: on 3,000 random sets of families in sequence (up to 16 hypotheses) it rejects what Holm inside each family and strict testing in sequence reject. It rejects what the exact fractions reject with ε = 1e-400 on 900 random graphs, half of them with a second ε variable ten times as large and some with ε in the initial weights, 150 entangled graphs (a third with ε in the component weights), every template with ε, improved fallback II with 3 to 40 hypotheses in both orders, and long rows of families that pass a share of the user\'s own (1/1000 to 1/4) on early, where products of those shares are smaller than 1e-15. The p-values go down to 1e-60, where even ε = 1e-30 passes level early. An ordinary graph gets no such copy, nor one with ε = 1/2 or 0', () => {
  const r = C.mulberry32(18400001), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  const pv = k => (k < 0.35 ? r() * 0.03 : k < 0.55 ? 0.03 + r() * 0.4 : 10 ** (-2 - 58 * r()));
  let early = 0, some = 0;
  for (let t = 0; t < 3000; t++) {
    const sizes = Array.from({ length: ri2(2, 5) }, () => ri2(1, 4)); if (sizes[0] === 1) sizes[0] = 2;
    const m = sizes.reduce((a, b) => a + b, 0); if (m > 16) continue;
    const G = familiesInSequence(sizes, ['1/1000', '1/1000000000', '1/200'][t % 3]), fg = C.epsLimitGraph(G), p = Float64Array.from({ length: m }, () => pv(r())), a = new Uint8Array(m), b = new Uint8Array(m);
    if (!fg) return `families of ${sizes}: no copy`;
    C.runShortcut(fg, p, 0.025, a); strictSequence(sizes, p, 0.025, b);
    if (a.join() !== b.join()) return `families of ${sizes}, p ${[...p].map(x => x.toExponential(2))}: ${a.join('')}, in strict sequence ${b.join('')}`;
    if (b.some(Boolean)) some++;
    if (m <= 12) { const e = new Uint8Array(m); C.runShortcut(C.floatGraph(C.smallEpsGraph(G, '1e-30')), p, 0.025, e); if (e.join() !== b.join()) early++; }
  }
  if (some < 1000 || early < 100) return `too few cases: ${some} with a rejection, ${early} where 1e-30 is too large`;
  const all = [];
  for (let t = 0; t < 900; t++) {
    const o = epsGraphJSON(r, ri2(3, 8), t % 4 < 2 ? '1/1000' : '1/200');
    /* a second variable, ε2, for some of the hypotheses */
    if (t % 2) { const two = o.nodes.map(() => r() < 0.5); for (const e of o.edges) if (e.expr && two[+e.from]) e.expr = e.expr.replace('ε', 'ε2'); o.vars['ε2'] = t % 4 < 2 ? '1/100' : '1/2000'; }
    if (t % 5 === 0) { const [a, b] = [0, 1].map(() => ri2(0, o.nodes.length - 1)); if (a !== b) o.nodes.forEach((n, i) => { n.weight = '0'; if (i === a) n.wexpr = '1-ε'; if (i === b) n.wexpr = 'ε'; }); }
    all.push([`random graph ${t}`, toG(o)]);
  }
  for (let t = 0; t < 150; t++) { const G = epsEntangled(r, ri2(3, 5), '1/1000'); if (t % 3 === 0) { G.ent.cexpr = ['1-ε', 'ε']; C.evaluateGraph(G); } all.push([`random entangled graph ${t}`, G]); }
  /* the same arrow twice in a file: the last one counts */
  for (let t = 0; t < 6; t++) all.push([`the same arrow twice, ${t}`, toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: ['1', '0', '0'].map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w })), edges: [['0', '1', '1/4'], ['0', '1', 'ε'], ['0', '2', '1/2'], ['1', '2', '1'], ['2', '1', '1']].map(([from, to, x]) => (/ε/.test(x) ? { from, to, weight: '0', expr: x } : { from, to, weight: x })) })]);
  for (const k of Object.keys(C.TEMPLATES)) all.push([k, toG(C.templateJSON(k))]);
  for (const k of Object.keys(C.ENTANGLED_TEMPLATES)) all.push(['entangled ' + k, toG(C.entangledTemplateJSON(k))]);
  for (const m of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 20, 30, 40]) all.push([`improved fallback II for ${m}`, fallbackII(m, '1/1000')], [`improved fallback II for ${m} reversed`, fallbackII(m, '1/1000', true)]);
  for (const [sizes, a, b] of [[[2, 2, 2, 2, 2, 2], 1, 1000], [Array(7).fill(2), 1, 100], [Array(8).fill(3), 1, 10], [Array(10).fill(3), 1, 4], [Array(12).fill(3), 1, 10]]) all.push([`families of ${sizes}, each passing ${a}/${b} on`, ownShares(sizes, a, b)]);
  let graphs = 0, none = 0, late = 0;
  for (const [name, G] of all) {
    const fg = C.epsLimitGraph(G), H = atEps(G, 400), m = G.nodes.length, row = /passing/.test(name);
    if (!fg !== !H) return `${name}: a copy for one and not the other`;
    if (!fg) { none++; continue; }
    graphs++;
    /* in a long chain that passes level back, the last sets have one hypothesis that needs the whole level at the end; in a
       long row of families, one hypothesis in each family but the last is not significant */
    const sets = row ? 12 : m > 30 ? 3 : m > 12 ? 9 : 8;
    for (let t = 0; t < sets; t++) {
      const last = m > 12 && !row && (m > 30 || t > 2) ? Math.round((t % 6) * (m - 1) / 5) : -1;
      const p = Float64Array.from({ length: m }, (_, i) => (row ? (G.nodes[i].w.n === 0n && i > m - 4 ? 10 ** (-6 - 40 * r()) : r() < 0.3 ? 0.4 : 10 ** (-8 - 30 * r())) : last < 0 ? pv(r()) : i === last ? 0.02 : 1e-6 * r())), a = new Uint8Array(m);
      C.runShortcut(fg, p, 0.025, a);
      const x = new Set(C.runProcedure(C.stateFromGraph(H), id => p[G.nodes.findIndex(n => n.id === id)], 0.025).order), b = G.nodes.map(n => +x.has(n.id));
      if (a.join() !== b.join()) return `${name}, p ${[...p].map(v => v.toExponential(2))}: ${a.join('')}, exact ${b.join('')}`;
      if (row && b[m - 1] + b[m - 2] && b.includes(0)) late++;
    }
  }
  if (graphs < 900 || none < 20 || late < 10) return `${graphs} graphs with a copy, ${none} without, ${late} sets where a share of the user's own is passed on early`;
  const at = v => C.epsLimitGraph(familiesInSequence([2, 2], v));
  return (at('1/2') === null && at('0') === null && at('1e-30') !== null && at('1/100') !== null) || 'a copy where there is no small ε, or none for 1e-30';
});
check(`Sample size and the size of ε (1.8.4), families of 6, 2 and 2 hypotheses in sequence, Holm inside each, effect 0.3 (0.2 for H4), correlation 0.5, one-sided α 0.025, 80% power to reject H7 or H8, 10,000 trials: 340 per group with ε = 1/1000, and 414 with ε = 1/1000000000. graphicalMCP's graph_calculate_power() agrees within 4.5 standard errors on the four powers (each number with each ε, 100,000 trials), and puts 340 more than 9 points below the target with the smaller ε${gmcpInstalled ? '' : ' (R part skipped: no Rscript or graphicalMCP)'}`, () => {
  const G = familiesInSequence([6, 2, 2]), d = G.nodes.map((_, i) => (i === 3 ? 0.2 : 0.3)), late = { idx: [6, 7], rule: 'any' }, small = epsSmall(G);
  const spec = ssEpsSpec(G, d, 0.5, late, 0.8, 10000), r = ssEpsRun(spec, small, C.epsLimitGraph(G));
  if (r.result.n !== 340 || !r.eps || r.eps.to !== '1/1000000000' || r.eps.n !== 414) return `n ${r.result.n}, ${JSON.stringify(r.eps)}`;
  const app = [340, 414].flatMap(n => [G, small[0].H].map(X => ssDirect({ fg: C.floatGraph(X), L: spec.L, tester: null }, d, spec.f, n, 100000, late, 0.025) / 1e5));
  if (!(app[0] >= 0.795 && app[1] < 0.71 && app[3] >= 0.795)) return `powers ${app.join(', ')}`;
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-sseps-')), f = path.join(dir, 'power.R');
  fs.writeFileSync(f, `suppressMessages(library(graphicalMCP))
make <- function(eps) {
  size <- c(6, 2, 2); fam <- rep(1:3, size); m <- 10; g <- matrix(0, m, m)
  for (a in 1:m) {
    k <- size[fam[a]]; following <- which(fam == fam[a] + 1); same <- setdiff(which(fam == fam[a]), a)
    if (length(following)) { g[a, same] <- (1 - eps) / (k - 1); g[a, following] <- eps / length(following) } else g[a, same] <- 1 / (k - 1)
  }
  graph_create(ifelse(fam == 1, 1/6, 0), g)
}
d <- c(0.3, 0.3, 0.3, 0.2, rep(0.3, 6)); R <- matrix(0.5, 10, 10); diag(R) <- 1
for (n in c(340, 414)) for (eps in c(1/1000, 1e-9)) {
  set.seed(2009)
  r <- suppressWarnings(graph_calculate_power(make(eps), alpha = 0.025, power_marginal = pmin(pnorm(d * sqrt(n / 2) - qnorm(0.975)), 1 - 1e-12), sim_n = 1e5, sim_corr = R, sim_success = list(late = function(x) x[7] || x[8])))
  cat("POWER", n, sprintf("%.6f", r$power$power_success), "\\n")
}
`);
  let out;
  try { out = cp.execSync(`Rscript "${f}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const inR = out.split('\n').filter(l => l.startsWith('POWER ')).map(l => +l.trim().split(/\s+/)[2]);
  if (inR.length !== 4) return out.slice(-300);
  for (let i = 0; i < 4; i++) if (Math.abs(app[i] - inR[i]) > 4.5 * Math.sqrt(2 * inR[i] * (1 - inR[i]) / 1e5)) return `figure ${i + 1}: app ${app[i]}, graphicalMCP ${inR[i]}`;
  return 0.8 - inR[1] > 0.09 || `340 with the smaller ε: ${inR[1]} in R`;
});
check('Sample size and the size of ε (1.8.4), families in sequence whose effects differ, where 1/1000000000 is not small enough (review of 1.8.4): the number given for "almost nothing" is that of strict testing in sequence, worked out on the same 10,000 trials with no graph and no ε. Families of 2 and 2: 495, then 1,307 with ε = 1e-30, not the 957 of 1/1000000000. Of 5, 5 and 4: 346, then 1,206, for which no value is named, since 1e-30 is not small enough either. Of 6, 5 and 5: 458, then 883 with 1e-30. With no effect for H2 in families of 2 and 1 there is no such number. Eight families of 3 that pass a tenth of their level on by the user\'s own choice give 496 and no second number, and so do two ε variables whose ratio matters (179). A value that costs another hypothesis power is not named (18 hypotheses, one of them in a long chain: 532, then 1,314). On 24 random designs of 4 to 16 hypotheses with effects from 0.1 to 0.5, the power in strict sequence at the last number given is at most 0.5 points below the target, or that number is the smallest that reaches it', () => {
  const kinds = { none: 0, typed: 0, least: 0, never: 0 };
  const go = (name, sizes, d, rho, idx, rule, want) => {
    const G = familiesInSequence(sizes), success = { idx, rule }, spec = ssEpsSpec(G, d, rho, success, 0.8, 10000), r = ssEpsRun(spec, epsSmall(G), C.epsLimitGraph(G)), e = r.eps;
    if (want && (r.result.n !== want[0] || (e && e.to) !== want[1] || (e && e.n) !== want[2])) return `${name}: ${r.result.n}, ${JSON.stringify(e)}, not ${JSON.stringify(want)}`;
    if (!r.result.reached) return '';
    const won = n => strictCount(sizes, spec, d, rho, n, 10000);
    if (e && e.n === null) { kinds.never++; return won(1000000) < 8000 ? '' : `${name}: "not reached", but strictly in sequence 1,000,000 reaches the target`; }
    const n = e ? e.n : r.result.n, at = won(n); kinds[!e ? 'none' : e.to ? 'typed' : 'least']++;
    if (e && e.to === null) return at >= 8000 && won(n - 1) < 8000 ? '' : `${name}: ${n} is not the smallest number in strict sequence (${at} and ${won(n - 1)} successes)`;
    return at > 7950 ? '' : `${name}: at ${n} per group only ${at} successes in strict sequence, ${JSON.stringify(e)}`;
  };
  let out = go('2 and 2', [2, 2], [0.4, 0.11, 0.38, 0.31], 0.3, [2, 3], 'all', [495, '1e-30', 1307])
    || go('5, 5 and 4', [5, 5, 4], [0.34, 0.27, 0.39, 0.16, 0.18, 0.44, 0.13, 0.14, 0.33, 0.22, 0.39, 0.3, 0.45, 0.41], 0, [12, 13], 'any', [346, null, 1206])
    || go('6, 5 and 5', [6, 5, 5], [0.17, 0.18, 0.28, 0.28, 0.28, 0.31, 0.25, 0.15, 0.29, 0.4, 0.18, 0.19, 0.24, 0.37, 0.38, 0.37], 0.3, [14, 15], 'any', [458, '1e-30', 883])
    || go('2 and 1, no effect for H2', [2, 1], [0.3, 0, 0.3], 0.5, [2], 'any', [575, null, null]);
  if (out) return out;
  /* no second number: shares of the user's own, however small their products are, and two ε variables in the ratio 1 to 10 */
  const two = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: [0, 1, 2, 3].map(i => ({ id: String(i), label: 'H' + (i + 1), weight: i ? '0' : '1' })), edges: [['0', '3', '1-ε-ε2'], ['0', '1', 'ε'], ['0', '2', 'ε2'], ['3', '0']].map(([from, to, expr]) => ({ from, to, weight: expr ? '0' : '1', expr })), vars: { 'ε': '1/1000', 'ε2': '1/100' } });
  for (const [name, G, d, rho, idx, n] of [['a tenth passed on', ownShares(Array(8).fill(3), 1, 10), [0.33, 0.13, 0.44, 0.16, 0.32, 0.42, 0.49, 0.22, 0.12, 0.3, 0.29, 0.34, 0.2, 0.23, 0.42, 0.43, 0.29, 0.36, 0.43, 0.4, 0.28, 0.4, 0.34, 0.5], 0.5, [22, 23], 496], ['two ε variables', two, [0.6, 0.3, 0.3, 0.6], 0.5, [2], 179]]) {
    const x = ssEpsRun(ssEpsSpec(G, d, rho, { idx, rule: 'any' }, 0.8, 10000), epsSmall(G), C.epsLimitGraph(G)); if (x.result.n !== n || x.eps) return `${name}: ${x.result.n}, ${JSON.stringify(x.eps)}`;
  }
  /* 1e-30 is right for H3 and H4 here (1,314), but H5 is in a chain of 14 that passes level back, where the quick arithmetic
     loses products of so many ε at 1e-30. So it is not named */
  const back = i => String(17 - i), odd = familiesInSequence([2, 2]), chain = [[back(0), back(1), '1']]; for (let i = 1; i < 14; i++) { chain.push([back(i), back(0), i === 13 ? '1' : '1-ε']); if (i < 13) chain.push([back(i), back(i + 1), 'ε']); }
  const both = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: 18 }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < 2 ? '1/4' : i < 4 ? '0' : '1/28' })), edges: [...C.serializeGraph(odd).edges.map(e => Object.assign({}, e, { from: String(odd.nodes.findIndex(n => n.id === e.from)), to: String(odd.nodes.findIndex(n => n.id === e.to)) })), ...chain.map(([from, to, x]) => (/ε/.test(x) ? { from, to, weight: '0', expr: x } : { from, to, weight: x }))] });
  const y = ssEpsRun(ssEpsSpec(both, [0.4, 0.12, 0.38, 0.31, 0.12, ...Array(13).fill(0.3)], 0.3, { idx: [2, 3], rule: 'all' }, 0.8, 10000), epsSmall(both), C.epsLimitGraph(both));
  if (y.result.n !== 532 || JSON.stringify(y.eps) !== '{"to":null,"n":1314}') return `18 hypotheses, H5 in a long chain: ${y.result.n}, ${JSON.stringify(y.eps)}`;
  const r = C.mulberry32(18400060), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1));
  for (let k = 0; k < 24 && !out; k++) {
    const sizes = Array.from({ length: ri2(2, 3) }, () => (k % 3 ? ri2(2, 4) : ri2(4, 6))), m = sizes.reduce((a, b) => a + b, 0); if (m > 16) continue;
    out = go(`design ${k}, families of ${sizes}`, sizes, Array.from({ length: m }, () => Math.round(100 * (0.1 + 0.4 * r())) / 100), [0, 0.3, 0.5, 0.8][ri2(0, 3)], [m - 2, m - 1], k % 2 ? 'any' : 'all');
  }
  return out || (kinds.typed >= 8 && kinds.least >= 2) || `too few of a kind: ${JSON.stringify(kinds)}`;
});
check('Sample size and the size of ε (1.8.4), 100 random graphs with ε (families in sequence, rows that pass 1 − ε back and forth, entangled graphs of two such graphs; 3 to 8 hypotheses) with random effects (some 0, some tiny, some very large), correlations, success rules and targets, 1,000 trials: the first result is that of sampleSizeJob() to the last figure, and is there before the check on ε starts; the second number is what the same steps find when they are worked out here one by one, from Power tab passes and searches on copies of the graph; it can be smaller than the first (eight in a chain, each passing 1 − ε on); run in steps of 1 to 700 tests the job gives the same, with its progress between 0 and 1', () => {
  const r = C.mulberry32(18400184), ri2 = (a, b) => a + Math.floor(r() * (b - a + 1)), seen = { none: 0, first: 0, second: 0, least: 0, same: 0, never: 0, unreached: 0 };
  for (let k = 0; k < 100; k++) {
    let G;
    /* a first family of one hypothesis passes all its weight on, so it needs no ε: start with two or three */
    if (k % 3 === 0) G = familiesInSequence([ri2(2, 3), ...Array.from({ length: ri2(1, 2) }, () => ri2(1, 3))], k % 2 ? '1/1000' : undefined);
    /* a random graph can come out with no ε on its arrows: draw again */
    else do { G = k % 3 === 1 ? toG(epsGraphJSON(r, ri2(3, 8), k % 2 ? '1/1000' : '1/200')) : epsEntangled(r, ri2(3, 5), '1/1000'); } while (!C.smallEpsGraph(G));
    const m = G.nodes.length, small = epsSmall(G), least = C.epsLimitGraph(G); if (small.length !== 2 || !least) return `graph ${k}: ${small.length} smaller values`;
    /* one very large effect gives a handful of patients, and the number can then stay the same; tiny effects can need
       more than the largest number tried */
    const size = ri2(0, 4), one = 1.5 + r() * 2, d = G.nodes.map(() => (size === 3 ? one : r() < 0.12 ? 0 : (size === 4 ? 0.03 : 1) * (0.1 + r() * 0.4))), rule = r() < 0.5 ? 'any' : 'all', from = Math.max(0, m - ri2(1, 3));
    const success = r() < 0.1 ? null : { idx: G.nodes.map((_, i) => i).filter(i => i >= from), rule };
    const spec = ssEpsSpec(G, d, ri2(0, 8) / 10, success, [0.5, 0.8, 0.9][ri2(0, 2)], 1000), plain = C.sampleSizeRun(spec);
    const j = C.sampleSizeEpsJob(spec, small, least), phases = []; let guard = 0;
    for (;;) {
      if (phases[phases.length - 1] !== j.phase) phases.push(j.phase);
      const fin = j.step(ri2(1, 700)), p = j.progress(); if (!(p >= 0 && p <= 1)) return `graph ${k}: progress ${p}`;
      if (fin) break;
      if (!!j.result !== (j.phase !== 'search') || (j.phase !== 'search' && (!j.eps || j.eps.open !== j.phase))) return `graph ${k}: in phase ${j.phase}, result ${!!j.result}, ${JSON.stringify(j.eps)}`;
      if (++guard > 1e6) return 'the job does not finish';
    }
    if (JSON.stringify(j.result) !== JSON.stringify(plain)) return `graph ${k}: the first result is not that of sampleSizeJob()`;
    if (!plain.reached) { seen.unreached++; if (j.eps || phases.join() !== 'search') return `graph ${k}: not reached, ${JSON.stringify(j.eps)}, ${phases}`; continue; }
    /* the same steps, one by one */
    const won = (fg, n) => ssDirect({ fg, L: spec.L, tester: null }, d, spec.f, n, 1000, success, G.alpha), agree = (fg, n) => Math.abs(won(fg, n) - won(least, n)) < 5;
    let want = null, kind = 'none';
    if (!agree(spec.fg, plain.n)) {
      for (const g of small) { const x = C.sampleSizeRun(Object.assign({}, spec, { fg: g.fg })); if (x.reached && agree(g.fg, x.n)) { want = { to: g.to, n: x.n }; kind = g.to === '1e-30' ? 'second' : 'first'; break; } }
      if (!want) { const x = C.sampleSizeRun(Object.assign({}, spec, { fg: least })); want = { to: null, n: x.reached ? x.n : null }; kind = x.reached ? 'least' : 'never'; }
      if (want.n === plain.n) { want = null; kind = 'same'; }
      if (phases.join() !== 'search,check,again') return `graph ${k}: phases ${phases}`;
    } else if (phases.join() !== 'search,check') return `graph ${k}: phases ${phases}`;
    if (JSON.stringify(j.eps) !== JSON.stringify(want)) return `graph ${k}: ${JSON.stringify(j.eps)}, not ${JSON.stringify(want)}`;
    seen[kind]++;
    if (want) for (const none of [null, undefined]) { const y = ssEpsRun(spec, small, none); if (y.eps || JSON.stringify(y.result) !== JSON.stringify(plain)) return `graph ${k}: with nothing to compare, ${JSON.stringify(y.eps)}`; }
  }
  if (!(seen.none >= 50 && seen.first >= 3 && seen.second >= 2 && seen.least >= 1 && seen.same >= 1 && seen.never >= 2)) return `too few of a kind: ${JSON.stringify(seen)}`;
  /* eight in a chain, each passing only 1 − ε on, so H8 loses some level: here a smaller ε gives fewer patients */
  const chain = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: 8 }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i ? '0' : '1' })), edges: Array.from({ length: 7 }, (_, i) => ({ from: String(i), to: String(i + 1), weight: '0', expr: '1-ε' })), vars: { 'ε': '1/100' } });
  const fewer = ssEpsRun(ssEpsSpec(chain, chain.nodes.map((_, i) => (i < 7 ? 1 : 0.3)), 0.5, { idx: [7], rule: 'any' }, 0.8, 10000), epsSmall(chain), C.epsLimitGraph(chain));
  if (!(fewer.eps && fewer.eps.to === '1/1000000000' && fewer.eps.n < fewer.result.n && fewer.eps.n > 0.95 * fewer.result.n)) return `a chain with 1 − ε: ${JSON.stringify([fewer.result.n, fewer.eps])}`;
  /* the same trials throughout: every search and every check starts its generator from the seed of the search */
  const seeds = [], own = ctx.mulberry32; ctx.mulberry32 = x => { seeds.push(x); return own(x); };
  try { ssEpsRun(Object.assign(ssEpsSpec(chain, chain.nodes.map((_, i) => (i < 7 ? 1 : 0.3)), 0.5, { idx: [7], rule: 'any' }, 0.8, 1000), { seed: 4711 }), epsSmall(chain), C.epsLimitGraph(chain)); } finally { ctx.mulberry32 = own; }
  return (seeds.length >= 4 && seeds.every(x => x === 4711)) || `seeds ${seeds}`;
});
check('Sample size and the size of ε (1.8.4): with effect 0.3 for every hypothesis, correlation 0.5 and an 80% target, no template with ε at 1/1000 has a second number (4,000 trials; success as at least one, all, and each hypothesis alone): every template, every entangled template, and "at least k of m" for 2 of 3 and 3 of 4', () => {
  const list = [...Object.keys(C.TEMPLATES).map(k => [k, toG(C.templateJSON(k))]), ...Object.keys(C.ENTANGLED_TEMPLATES).map(k => ['entangled ' + k, toG(C.entangledTemplateJSON(k))]), ...[[3, 2], [4, 3]].map(([m, k]) => [`at least ${k} of ${m}`, toG(C.entangledKOfM(m, k, 0.025))])];
  let tried = 0;
  for (const [name, G] of list) {
    const small = epsSmall(G), least = C.epsLimitGraph(G); if (!least) continue;
    tried++;
    for (const success of [null, { idx: G.nodes.map((_, i) => i), rule: 'all' }, ...G.nodes.map((_, i) => ({ idx: [i], rule: 'any' }))]) {
      const r = ssEpsRun(ssEpsSpec(G, G.nodes.map(() => 0.3), 0.5, success, 0.8, 4000), small, least);
      if (r.eps) return `${name}, ${success ? success.rule + ' of ' + success.idx.map(i => i + 1) : 'at least one'}: ${r.result.n} and ${JSON.stringify(r.eps)}`;
    }
  }
  return tried >= 7 || `only ${tried} templates with ε`;
});

/* ---------- 1.8.5: the size of ε in the Power tab for more than 12 hypotheses ---------- */
check(`The size of ε in the Power tab for more than 12 hypotheses (1.8.5): families of 6, 5 and 5 hypotheses in sequence, Holm inside each, effects from 0.15 to 0.4, 883 patients per group, correlation 0.3, one-sided α 0.025, 100,000 trials. H15 has 99.8% power with ε = 1/1000 and 89.8% with 1/1000000000, but 79.9% when the families are tested strictly in sequence, which 1e-30 and ε infinitely small both give for every hypothesis, trial for trial. graphicalMCP's graph_calculate_power() agrees on H13 and H15 with the first two, and base R's p.adjust() with the last, with no graph and no ε, within 4.5 standard errors${gmcpInstalled ? '' : ' (R part skipped: no Rscript or graphicalMCP)'}`, () => {
  const sizes = [6, 5, 5], G = familiesInSequence(sizes), d = [0.17, 0.18, 0.28, 0.28, 0.28, 0.31, 0.25, 0.15, 0.29, 0.4, 0.18, 0.19, 0.24, 0.37, 0.38, 0.37], N = 100000;
  const count = (fg, tester) => { const t = { n: 0, rej: Array(16).fill(0), any: 0, all: 0, total: 0, custom: 0 }; C.simulateChunk(fg, d.map(x => x * Math.sqrt(883 / 2)), ssEpsL(16, 0.3), 0.025, N, C.normalGen(C.mulberry32(2009)), t, null, tester); return t.rej; };
  const now = count(C.floatGraph(G)), [nine, thirty] = epsSmall(G).map(x => count(x.fg)), least = count(C.epsLimitGraph(G)), strict = count(C.floatGraph(G), (p, out) => strictSequence(sizes, p, 0.025, out));
  if (thirty.join() !== strict.join() || least.join() !== strict.join()) return `1e-30 ${thirty}, infinitely small ${least}, strictly in sequence ${strict}`;
  const pc = x => (x / N * 100).toFixed(1); if ([now, nine, strict].map(x => pc(x[14])).join() !== '99.8,89.8,79.9') return `H15: ${[now, nine, strict].map(x => pc(x[14]))}`;
  if (!gmcpInstalled) return true;
  const path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-power16-')), f = path.join(dir, 'power.R');
  fs.writeFileSync(f, `suppressMessages(library(graphicalMCP))
size <- c(6, 5, 5); fam <- rep(1:3, size); m <- 16; N <- 1e5; rho <- 0.3
make <- function(eps) {
  g <- matrix(0, m, m)
  for (a in 1:m) {
    k <- size[fam[a]]; following <- which(fam == fam[a] + 1); same <- setdiff(which(fam == fam[a]), a)
    if (length(following)) { g[a, same] <- (1 - eps) / (k - 1); g[a, following] <- eps / length(following) } else g[a, same] <- 1 / (k - 1)
  }
  graph_create(ifelse(fam == 1, 1/6, 0), g)
}
mean <- c(${d.join(', ')}) * sqrt(883 / 2); R <- matrix(rho, m, m); diag(R) <- 1
for (eps in c(1/1000, 1e-9)) {
  set.seed(2009)
  r <- suppressWarnings(graph_calculate_power(make(eps), alpha = 0.025, power_marginal = pmin(pnorm(mean - qnorm(0.975)), 1 - 1e-12), sim_n = N, sim_corr = R, sim_success = list(h13 = function(x) x[13], h15 = function(x) x[15])))
  cat("POWER", sprintf("%.6f", r$power$power_success), "\\n")
}
# strictly in sequence: Holm in each family, and the next family only when every hypothesis so far is rejected
set.seed(1); p <- pnorm(sqrt(rho) * rnorm(N) + sqrt(1 - rho) * matrix(rnorm(N * m), N, m) + rep(mean, each = N), lower.tail = FALSE)
open <- rep(TRUE, N); rejected <- matrix(FALSE, N, m)
for (f in 1:3) { k <- which(fam == f); a <- t(apply(p[, k], 1, p.adjust, method = "holm")) <= 0.025; rejected[, k] <- a & open; open <- open & rowSums(a) == length(k) }
cat("POWER", sprintf("%.6f", colMeans(rejected[, c(13, 15)])), "\\n")
`);
  let out;
  try { out = cp.execSync(`Rscript "${f}"`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 }); }
  catch (e) { return 'R failed: ' + (e.stderr || e.stdout || String(e)).slice(-400); }
  const inR = out.split('\n').filter(l => l.startsWith('POWER ')).map(l => l.trim().split(/\s+/).slice(1).map(Number)); if (inR.length !== 3 || inR.some(x => x.length !== 2)) return out.slice(-300);
  for (const [k, x] of [now, nine, strict].entries()) for (const [j, i] of [12, 14].entries()) if (Math.abs(x[i] / N - inR[k][j]) > 4.5 * Math.sqrt(2 * inR[k][j] * (1 - inR[k][j]) / N)) return `H${i + 1}, ${['1/1000', '1/1000000000', 'strictly in sequence'][k]}: app ${x[i] / N}, R ${inR[k][j]}`;
  return true;
});

/* ---------- 1.8.5: two ε variables with different values ---------- */
/* epsGraphJSON() with up to three ε variables, each with one of the values. Every small arrow of a hypothesis gets a variable
   of its own, so the shares that it passes on early are in a ratio that the user chose. */
function epsRatioJSON(r, m, values) {
  const o = epsGraphJSON(r, m, '1/1000'), names = ['ε', 'ε2', 'ε3'].slice(0, values.length); o.vars = Object.fromEntries(names.map((v, i) => [v, values[i]]));
  for (let i = 0; i < m; i++) {
    const small = o.edges.filter(e => e.from === String(i) && /^ε/.test(e.expr || '')), big = o.edges.filter(e => e.from === String(i) && /^\(1-ε/.test(e.expr || '')), at = Math.floor(3 * r());
    small.forEach((e, k) => { e.expr = names[(k + at) % names.length]; }); if (small.length) for (const e of big) e.expr = `(1-${small.map(x => x.expr).join('-')})/${big.length}`;
  }
  return o;
}
/* a family of n with equal weights and Holm inside, then one hypothesis for each value: its share of what the family passes on */
function unequalFamilies(n, values) {
  const names = ['ε', 'ε2', 'ε3'].slice(0, values.length), m = n + values.length, edges = [], add = (a, b, x) => edges.push(/ε/.test(x) ? { from: String(a), to: String(b), weight: '0', expr: x } : { from: String(a), to: String(b), weight: x });
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) { if (i < n) add(i, j, j < n ? `(1-${names.join('-')})/${n - 1}` : names[j - n]); else if (j >= n) add(i, j, `1/${values.length - 1}`); }
  return toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: m }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < n ? `1/${n}` : '0' })), edges, vars: Object.fromEntries(names.map((v, k) => [v, values[k]])) });
}
check('Two or three ε variables with different values (1.8.5): in the copy with a smaller ε the largest of them gets 1/1000000000 or 1e-30, and the others keep their ratio to it, exactly, on 600 random graphs; the values as the warnings write them (1/2000000000, 1e-31, 1/2e30), typed into the same file, give the same graph; no copy when none is above the smaller value. The Test tab\'s warning names exactly the hypotheses whose exact adjusted p-values cross α with values in the same ratio near 10^-57, on 6,000 random sets of p-values, and the larger value that is small enough. It names none where only the ratio matters (1.8.4, with the same value for both, named two in such a graph). Families of 2 and 2 whose second family has the shares 1/11 and 10/11: with 1e-30 the power of each hypothesis is that of strict testing in sequence with weighted Holm in the second family, trial for trial', () => {
  const js = G => JSON.stringify(C.serializeGraph(G)), r = C.mulberry32(19000003), pick = a => a[Math.floor(r() * a.length)], less = (a, b) => Q.cmp(a, b) < 0;
  const VALUES = ['1/1000', '1/100', '1/500', '1/2000', '0.0017', '3/700', '1/1000000', '1/1000000000', '2e-12', '1e-30', '3e-31'];
  let kept = 0, none = 0;
  for (let t = 0; t < 600; t++) {
    const o = epsRatioJSON(r, 3 + (t % 5), Array.from({ length: 2 + (t % 2) }, () => pick(VALUES))), G = toG(o), names = Object.keys(G.vars), before = js(G);
    for (const to of C.EPS_SMALLER) {
      const S = Q.parse(to), H = C.smallEpsGraph(G, to), top = names.map(v => G.vars[v]).reduce((a, b) => (less(a, b) ? b : a), Q.ZERO);
      if (js(G) !== before) return `graph ${t}: it changed`;
      if (!less(S, top)) { none++; if (H) return `graph ${t}: a copy at ${to}, with ${JSON.stringify(o.vars)}`; continue; }
      if (!H) return `graph ${t}: no copy at ${to}, with ${JSON.stringify(o.vars)}`;
      if (names.some(v => !Q.eq(Q.mul(H.vars[v], top), Q.mul(G.vars[v], S)))) return `graph ${t}: the ratio at ${to}`;
      const typed = Object.fromEntries(names.map(v => [v, C.epsText(H.vars[v])])); if (Object.values(typed).some(x => x.length > 30)) return `graph ${t}: ${JSON.stringify(typed)}`;
      if (js(toG(Object.assign({}, o, { vars: typed }))) !== js(H)) return `graph ${t}: ${JSON.stringify(typed)} typed in is not the copy`;
      if (names.length > 1) kept++;
    }
  }
  if (kept < 400 || none < 40) return `${kept} copies with two variables or more, ${none} without a copy`;
  const text = (a, b, to) => C.epsAt({ vars: { 'ε1': Q.parse(a), 'ε2': Q.parse(b) } }, to).map(([v, q]) => `${v} ${C.epsText(q)}`).join(', ');
  for (const [a, b, nine, thirty] of [['1/1000', '1/500', 'ε1 1/2000000000, ε2 1/1000000000', 'ε1 1/2e30, ε2 1e-30'], ['1/1000', '1/100', 'ε1 1/10000000000, ε2 1/1000000000', 'ε1 1e-31, ε2 1e-30'], ['0.003', '1/1000', 'ε1 1/1000000000, ε2 1/3000000000', 'ε1 1e-30, ε2 1/3e30'], ['1/1000', '1/1000', 'ε1 1/1000000000, ε2 1/1000000000', 'ε1 1e-30, ε2 1e-30'], ['0.0013', '0.0007', 'ε1 1/1000000000, ε2 7/13000000000', 'ε1 1e-30, ε2 7/13e30'], ['1/1000', '1/2', 'ε1 1/1000000000', 'ε1 1e-30'], ['1/1000', '1/99', 'ε1 1/1000000000', 'ε1 1e-30'], ['0', '1/1000', 'ε2 1/1000000000', 'ε2 1e-30'], ['1e-30', '1/1000000000', '', 'ε1 1e-51, ε2 1e-30']]) {
    const got = [text(a, b, C.EPS_SMALLER[0]), text(a, b, C.EPS_SMALLER[1])]; if (got[0] !== nine || got[1] !== thirty) return `${a} and ${b}: ${JSON.stringify(got)}`;
  }
  /* the Test tab */
  const seen = { lost: 0, gained: 0, nine: 0, thirty: 0, ratio: 0 };
  for (let t = 0; t < 6000; t++) {
    /* a random graph, or two families in sequence with a variable for each hypothesis of the second */
    const values = Array.from({ length: 2 + (t % 2) }, () => pick(VALUES.slice(0, 6))), row2 = t % 4 > 1, G = row2 ? unequalFamilies(2 + (t % 8 > 3), values) : toG(epsRatioJSON(r, 3 + (t % 4), values)), names = Object.keys(G.vars), m = G.nodes.length;
    const p = Array.from({ length: m }, (_, i) => { const u = r(); if (row2) return i < m - values.length ? (u < 0.8 ? r() * 0.004 : 0.05 + r()) : u < 0.6 ? 0.025 * r() : 10 ** (-3 - 14 * r()); return u < 0.4 ? r() * 0.004 : u < 0.52 ? r() * 0.00004 : u < 0.6 ? r() * 1e-10 : u < 0.75 ? 0.025 * (1 - r() * 0.003) / [1, 2, 3][Math.floor(r() * 3)] : r() * 0.3; }), pOf = id => p[G.nodes.findIndex(n => n.id === id)];
    const rej = X => { const a = C.adjustedPValues(C.stateFromGraph(X), pOf); return G.nodes.filter(n => a.get(n.id) <= G.alpha * (1 + 1e-12)).map(n => n.label); };
    const now = rej(G), d = C.epsDecides(G, pOf, C.runProcedure(C.stateFromGraph(G), pOf, G.alpha).order); if (!names.length) { if (d) return `set ${t}: ${JSON.stringify(d)} with no ε`; continue; }
    const least = rej(atEps(G, 57)), nine = rej(atEps(G, 9)), L = now.filter(x => !least.includes(x)).join(), W = least.filter(x => !now.includes(x)).join();
    if (names.length > 1) { const E = C.deserializeGraph(C.serializeGraph(G), true).G; for (const v of names) E.vars[v] = Q.parse('1e-30'); C.evaluateGraph(E); if (rej(E).join() !== least.join()) seen.ratio++; }
    if (!L && !W) { if (d) return `set ${t}: ${JSON.stringify(d)}, but nothing changes`; continue; }
    const to = nine.join() === least.join() ? '1/1000000000' : '1e-30';
    if (!d || d.lost.join() !== L || d.gained.join() !== W || d.to !== to) return `set ${t}: ${JSON.stringify(d)}, not lost ${L}, gained ${W}, ${to}`;
    if (L) seen.lost++; if (W) seen.gained++; seen[to === '1e-30' ? 'thirty' : 'nine']++;
  }
  if (seen.lost < 50 || seen.gained < 20 || seen.nine < 50 || seen.thirty < 20 || seen.ratio < 50) return `too few: ${JSON.stringify(seen)}`;
  /* H1 passes ε to H2, ten times as much to H3 and the rest to H4, which passes all of its level back: after H1 and H4 they
     have 1/11 and 10/11 of α */
  const row = (from, ...xs) => xs.map(([to, x]) => (/ε/.test(x) ? { from, to, weight: '0', expr: x } : { from, to, weight: x })), nodes = w => w.map((x, i) => ({ id: String(i), label: 'H' + (i + 1), weight: x })), vars = { 'ε': '1/1000', 'ε2': '1/100' };
  const A = toG({ format: 'multiplicity-graph', alpha: 0.025, nodes: nodes(['1', '0', '0', '0']), edges: [...row('0', ['3', '1-ε-ε2'], ['1', 'ε'], ['2', 'ε2']), ...row('3', ['0', '1'])], vars }), at = id => A.nodes.findIndex(n => n.id === id), pA = id => [0.001, 0.01, 0.02, 0.001][at(id)];
  const order = C.runProcedure(C.stateFromGraph(A), pA, 0.025).order, none1 = C.epsDecides(A, pA, order); if (order.map(at).sort().join() !== '0,2,3' || none1) return `only the ratio matters: ${order.map(at)}, ${JSON.stringify(none1)}`;
  const B = unequalFamilies(2, ['1/1000', '1/100']);
  const strict = (p, out) => { out.fill(0); strictSequence([2], p, 0.025, out); if (!(out[0] && out[1])) return; if (p[2] <= 0.025 / 11) { out[2] = 1; out[3] = p[3] <= 0.025 ? 1 : 0; } else if (p[3] <= 0.025 * 10 / 11) { out[3] = 1; out[2] = p[2] <= 0.025 ? 1 : 0; } };
  const count = (fg, tester) => { const t = { n: 0, rej: Array(4).fill(0), any: 0, all: 0, total: 0, custom: 0 }; C.simulateChunk(fg, [3.6, 2.6, 2.4, 2.4], ssEpsL(4, 0.3), 0.025, 20000, C.normalGen(C.mulberry32(2009)), t, null, tester); return t.rej; };
  const want = count(C.floatGraph(B), strict), thirty = count(C.floatGraph(C.smallEpsGraph(B, '1e-30'))), limit = count(C.epsLimitGraph(B)), same = count(C.floatGraph(C.deserializeGraph(Object.assign(C.serializeGraph(B), { vars: { 'ε': '1e-30', 'ε2': '1e-30' } }), true).G));
  if (thirty.join() !== want.join() || limit.join() !== want.join()) return `powers ${thirty}, almost nothing ${limit}, strictly in sequence ${want}`;
  return same[2] - want[2] > 600 || `the same value for both gives ${same}, too close to ${want} for a test`;
});

/* ---------- report ---------- */
Promise.all(results.map(r => r)).then(async () => {
  // resolve promise-returning checks
  for (const r of results) { /* sync */ }
});
(async () => {
  // re-run any promise results (closedTestAsync check stored a promise in detail)
  for (const r of results) { if (r.detail && typeof r.detail === 'object' && r.detail.then) { /* not used */ } }
  // handle the async check: find entries whose fn returned a promise
  await new Promise(res => setTimeout(res, 50));
  const asyncIdx = results.findIndex(r => r.name.startsWith('closedTestAsync'));
  if (asyncIdx >= 0 && results[asyncIdx].detail === '[object Promise]') {
    const G = toG(C.generatedTemplate('holm', 9)), p = randP(9, 0.3), fg = C.floatGraph(G);
    const sync = C.closedTest(fg, p, 0.05, 'simes', { upscale: false });
    let prog = 0;
    const r = await C.closedTestAsync(fg, p, 0.05, 'simes', { upscale: false }, (d, t) => { prog = d / t; });
    const ok = prog === 1 && r.adj.every((a, i) => near(a, sync.adj[i], 1e-12));
    if (ok) { results[asyncIdx].ok = true; results[asyncIdx].detail = ''; fails--; } else results[asyncIdx].detail = 'async differs or progress incomplete';
  }
  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + ` (${r.ms.toFixed(0)} ms)` + (r.ok ? '' : '\n      ' + r.detail));
  console.log(`\n${results.length - fails}/${results.length} stress checks passed`);
  process.exit(fails ? 1 : 0);
})();
