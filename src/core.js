'use strict';
/* Version shown in About, the footer and the exports. Bump on every published change. */
const APP_VERSION = '1.8.5';
const APP_DATE = '2026-12-30';
/* Public home of the source; shown in About when set. Repository name: multiplicity-graph-sketchpad. */
const REPO_URL = 'https://github.com/niamhfitzgerald/multiplicity-graph-sketchpad';
/* The author's LinkedIn profile; the header byline and About link to it. */
const AUTHOR_URL = 'https://www.linkedin.com/in/niamh-fitzgerald-59481422a';
/* The author's ORCID iD; About links to it, and CITATION.cff lists it. */
const AUTHOR_ORCID = 'https://orcid.org/0009-0006-2866-2892';
/* The author's email (1.8.0, Niamh's choice, 18 December): the last line of the Help dialog and of the quick start. The
   Help link fills in the subject with the version. */
const AUTHOR_EMAIL = 'niamhfitzgerald@btinternet.com';
/* The one-page quick start (docs/quick-start.md) as GitHub Pages shows it; the Help dialog links to it. */
const QUICK_START_URL = 'https://niamhfitzgerald.github.io/multiplicity-graph-sketchpad/docs/quick-start.html';
/* The concept DOI on Zenodo, which stands for every version and leads to the newest (1.4.38). Zenodo archived v1.4.37, the
   first GitHub release after Niamh switched it on (9 December 2026), as 10.5281/zenodo.25021295; this DOI leads there. When
   it is empty the citation has no DOI. Written without "https://doi.org/", for example 10.5281/zenodo.1234567. */
const APP_DOI = '10.5281/zenodo.25021294';
/* The citation (1.4.38), in one place for About and the Export tab. The year is the year of this version's release date
   (APP_DATE), so a version released in 2027 is cited as 2027 (Niamh's choice, 9 December 2026). o.version, o.date and
   o.doi stand in for APP_VERSION, APP_DATE and APP_DOI in the self-tests. */
function citeParts(o = {}) {
  const version = o.version != null ? o.version : APP_VERSION, date = o.date != null ? o.date : APP_DATE;
  return { version, year: String(date).slice(0, 4), doi: o.doi != null ? o.doi : APP_DOI };
}
function citeText(o) {
  const c = citeParts(o);
  return `Fitzgerald N (${c.year}). Multiplicity Graph Sketchpad, version ${c.version}. Newcastle University and GSK.${REPO_URL ? ' ' + REPO_URL : ''}${c.doi ? (REPO_URL ? '.' : '') + ' doi:' + c.doi : ''}`;
}
/* BibTeX: @misc, which every BibTeX style knows (@software is biblatex only). The title has a second pair of braces so
   that styles which lower-case titles keep the name as it is written. */
function citeBibTeX(o) {
  const c = citeParts(o);
  const f = [['author', 'Fitzgerald, Niamh'], ['title', '{Multiplicity Graph Sketchpad}'], ['year', c.year], ['note', `Version ${c.version}. Newcastle University and GSK`]];
  if (REPO_URL) f.push(['url', REPO_URL]);
  if (c.doi) f.push(['doi', c.doi]);
  return `@misc{fitzgerald${c.year}sketchpad,\n${f.map(([k, v]) => `  ${k.padEnd(6)} = {${v}}`).join(',\n')}\n}`;
}
/* Which program wrote a picture file (1.4.38, step B3 of the citing plan): the words that start the R code, in the TikZ,
   beamer and SVG exports. Nothing from the graph goes with it (no title, labels or p-values). */
const writtenBy = () => `Written by Multiplicity Graph Sketchpad ${APP_VERSION}`;
/* The PNG pictures (1.4.38, step B3) carry the program's name and version in a "Software" text chunk, a keyword the PNG
   specification defines for the program that made the image (W3C PNG, 3rd edition: keywords in section 11.3.3.1, the tEXt
   chunk in 11.3.3.2, chunk layout in 5.3, the CRC in 5.5, and in 5.6, Table 7, tEXt has no ordering constraint). Some
   journal systems and image editors drop such chunks. */
let CRC32_TABLE = null;
function crc32(bytes) {
  if (!CRC32_TABLE) {
    CRC32_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC32_TABLE[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/* bytes with a tEXt chunk (keyword, a zero byte, text; both plain ASCII here) straight after the IHDR chunk. Anything that
   is not a PNG with an IHDR chunk first comes back unchanged. */
function pngAddText(bytes, keyword, text) {
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  /* ArrayBuffer.isView, not instanceof, so that bytes made in another realm (a test runner) are read too */
  if (!ArrayBuffer.isView(bytes) || bytes.length < 33 || SIG.some((v, i) => bytes[i] !== v)) return bytes;
  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return bytes;
  const ihdrEnd = 8 + 12 + ((bytes[8] << 24 | bytes[9] << 16 | bytes[10] << 8 | bytes[11]) >>> 0);
  if (ihdrEnd > bytes.length) return bytes;
  const body = Uint8Array.from(`tEXt${keyword}\u0000${text}`, ch => ch.charCodeAt(0) & 0xFF), n = body.length - 4;
  const crc = crc32(body), chunk = new Uint8Array(body.length + 8);
  chunk.set([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], 0); chunk.set(body, 4); chunk.set([crc >>> 24 & 255, crc >>> 16 & 255, crc >>> 8 & 255, crc & 255], 4 + body.length);
  const out = new Uint8Array(bytes.length + chunk.length);
  out.set(bytes.subarray(0, ihdrEnd), 0); out.set(chunk, ihdrEnd); out.set(bytes.subarray(ihdrEnd), ihdrEnd + chunk.length);
  return out;
}
/* A PNG data address with the Software chunk added; any other address comes back unchanged */
function pngWithSoftware(url) {
  const m = /^data:image\/png;base64,/.exec(url || '');
  if (!m) return url;
  let bin;
  try { bin = atob(url.slice(m[0].length)); } catch (e) { return url; }
  const out = pngAddText(Uint8Array.from(bin, ch => ch.charCodeAt(0)), 'Software', 'Multiplicity Graph Sketchpad ' + APP_VERSION);
  let s = '';
  for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
  return m[0] + btoa(s);
}
/* =====================================================================
   CORE: exact rational arithmetic, graph model, the sequentially
   rejective update (Bretz et al., 2009), parsers, exporters, self-test.
   Nothing in this section touches the DOM, so it can be reused or
   extended (e.g. weighted Simes / parametric tests) without UI changes.
   ===================================================================== */

/* ---------- Exact rationals (BigInt) ---------- */
const Q = (() => {
  const abs = x => (x < 0n ? -x : x);
  function gcd(a, b) { a = abs(a); b = abs(b); while (b) { [a, b] = [b, a % b]; } return a; }
  function make(n, d) {
    if (d === 0n) throw new Error('Division by zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    return Object.freeze({ n: n / g, d: d / g });
  }
  const ZERO = make(0n, 1n), ONE = make(1n, 1n);
  const add = (a, b) => make(a.n * b.d + b.n * a.d, a.d * b.d);
  const sub = (a, b) => make(a.n * b.d - b.n * a.d, a.d * b.d);
  const mul = (a, b) => make(a.n * b.n, a.d * b.d);
  const div = (a, b) => make(a.n * b.d, a.d * b.n);
  const cmp = (a, b) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; };
  const eq = (a, b) => a.n === b.n && a.d === b.d;
  const isZero = a => a.n === 0n;
  /* Larger parts (1.4.36): both are divided as numbers, which keeps about 16 significant figures however small the value.
     Up to 1.4.35 the result kept 18 decimal places, so p = 1e-20 read as 0 (stress test F6). Parts too large for a number
     (above about 2^1000) are first shifted down by the same number of bits. */
  function toNum(a) {
    if (abs(a.n) < 9007199254740992n && a.d < 9007199254740992n) return Number(a.n) / Number(a.d);
    let n = a.n, d = a.d;
    const k = Math.max(abs(n).toString(2).length, d.toString(2).length) - 1000;
    if (k > 0) { const s = BigInt(k); n >>= s; d >>= s; if (d === 0n) return n === 0n ? 0 : n > 0n ? Infinity : -Infinity; }
    return Number(n) / Number(d);
  }
  function parseDec(s) {
    const m = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
    if (!m) return null;
    const ip = m[2] || '', fp = m[3] || '';
    if (ip === '' && fp === '') return null;
    let n = BigInt((ip + fp) || '0');
    let d = 10n ** BigInt(fp.length);
    const e = m[4] ? parseInt(m[4], 10) : 0;
    if (Math.abs(e) > 300) return null;
    if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
    if (m[1] === '-') n = -n;
    return make(n, d);
  }
  function parse(str) {
    if (str == null) return null;
    let s = String(str).replace(/[\u2212\u2013]/g, '-').trim().replace(/\s*\/\s*/g, '/').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
    while (s.startsWith('(') && s.endsWith(')')) s = s.slice(1, -1).trim();
    if (s === '' || /\s/.test(s)) return null;
    const parts = s.split('/');
    if (parts.length === 1) return parseDec(parts[0]);
    if (parts.length === 2) {
      const a = parseDec(parts[0]), b = parseDec(parts[1]);
      if (!a || !b || isZero(b)) return null;
      return div(a, b);
    }
    return null;
  }
  function fromNumber(x) { return Number.isFinite(x) ? parse(String(x)) : null; }
  const exact = a => (a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`);
  function dec(a) {
    const x = toNum(a);
    if (x === 0) return '0';
    if (Math.abs(x) >= 0.001) return String(Number(x.toFixed(4)));
    return String(Number(x.toPrecision(3)));
  }
  /* Display: exact fraction when the denominator is small, else a decimal. */
  function fmt(a, mode) {
    if (a.d === 1n) return `${a.n}`;
    if (mode !== 'dec' && a.d <= 100n) return `${a.n}/${a.d}`;
    return dec(a);
  }
  const isExactShort = a => a.d <= 100n;
  return { make, ZERO, ONE, add, sub, mul, div, cmp, eq, isZero, toNum, parse, fromNumber, exact, fmt, dec, isExactShort };
})();

/* Plain number display (alpha, local levels, p-values) to 4 significant figures */
function fmtNum(x, sig = 4) {
  if (x == null || !Number.isFinite(x)) return '';
  if (x === 0) return '0';
  return String(Number(x.toPrecision(sig)));
}

/* p-values: decimals, scientific notation or fractions; must lie in [0, 1] */
function parseP(s) {
  if (s == null || String(s).trim() === '') return null;
  const q = Q.parse(s);
  if (!q) return NaN;
  const x = Q.toNum(q);
  return x >= 0 && x <= 1 ? x : NaN;
}

/* ---------- Symbolic weights: expressions in variables such as epsilon, gamma ---------- */
/* Names are looked up only among a table's own entries (1.4.33). Up to 1.4.32 a name such as toString, valueOf or
   constructor found JavaScript's built-in function of that name in the plain tables (G.vars, GREEK, TEST_TYPES), and a
   weight became a function. */
const ownKey = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const GREEK = { eps: 'ε', epsilon: 'ε', gamma: 'γ', delta: 'δ', nu: 'ν', tau: 'τ', omega: 'ω', theta: 'θ', lambda: 'λ', beta: 'β', rho: 'ρ', phi: 'φ', psi: 'ψ', kappa: 'κ', mu: 'μ', sigma: 'σ', alpha_: 'α' };
function normaliseExpr(s) {
  /* Spaces are dropped except between two names or numbers ("gamma gamma", "1 2"), where they stay and make the tokenizer report an error */
  const t = String(s).replace(/[−–]/g, '-').replace(/·|×/g, '*').trim().replace(/\s+/g, ' ');
  const word = /[A-Za-z_0-9.Ͱ-Ͽ]/;
  let out = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === ' ' && !(i > 0 && word.test(t[i - 1]) && i + 1 < t.length && word.test(t[i + 1]))) continue;
    out += t[i];
  }
  return out.replace(/[A-Za-z_][A-Za-z_0-9]*/g, w => (ownKey(GREEK, w.toLowerCase()) ? GREEK[w.toLowerCase()] : w));
}
/* Returns {vars: [names]} or throws; tokens: numbers, names, + - * / ( ) */
function tokenizeExpr(src) {
  const out = []; let i = 0;
  const s = normaliseExpr(src);
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; out.push({ t: 'num', v: s.slice(i, j) }); i = j; }
    else if (/[A-Za-z_Ͱ-Ͽ]/.test(ch)) {
      let j = i; while (j < s.length && /[A-Za-z_0-9Ͱ-Ͽ]/.test(s[j])) j++;
      /* a JavaScript object cannot keep __proto__ as an ordinary name, so it is refused (1.4.33), as before */
      if (s.slice(i, j) === '__proto__') throw new Error('__proto__ cannot be used as a name in a weight.');
      out.push({ t: 'var', v: s.slice(i, j) }); i = j;
    }
    else if ('+-*/()'.includes(ch)) { out.push({ t: ch }); i++; }
    else throw new Error(`Unexpected character "${ch}" in a weight.`);
  }
  return out;
}
function exprVars(src) { try { return [...new Set(tokenizeExpr(src).filter(t => t.t === 'var').map(t => t.v))]; } catch (e) { return []; } }
function isExpr(src) { return /[A-Za-z_Ͱ-Ͽ]/.test(String(src)); }
/* Evaluates an expression exactly (Q) with variable values vars: {name: Q}. Throws on unknown variables.
   With readOnly (1.4.33) a division by zero is passed over, so only whether the expression can be read is tested. */
function evalExpr(src, vars, readOnly) {
  const T = tokenizeExpr(src); let k = 0;
  const peek = () => T[k], next = () => T[k++];
  function atom() {
    const t = next();
    if (!t) throw new Error('A weight ended unexpectedly.');
    if (t.t === 'num') { const q = Q.parse(t.v); if (!q) throw new Error(`Could not read "${t.v}".`); return q; }
    if (t.t === 'var') { if (!ownKey(vars, t.v) || !vars[t.v]) throw new Error(`Unknown variable ${t.v}.`); return vars[t.v]; }
    if (t.t === '(') { const v = sum(); if (!peek() || peek().t !== ')') throw new Error('Missing ).'); next(); return v; }
    if (t.t === '-') return Q.sub(Q.ZERO, atom());
    if (t.t === '+') return atom();
    throw new Error(`Unexpected "${t.t}" in a weight.`);
  }
  function prod() { let v = atom(); while (peek() && (peek().t === '*' || peek().t === '/')) { const op = next().t; const r = atom(); if (op === '/' && Q.isZero(r)) { if (readOnly) continue; throw new Error('Division by zero in a weight.'); } v = op === '*' ? Q.mul(v, r) : Q.div(v, r); } return v; }
  function sum() { let v = prod(); while (peek() && (peek().t === '+' || peek().t === '-')) { const op = next().t; const r = prod(); v = op === '+' ? Q.add(v, r) : Q.sub(v, r); } return v; }
  const v = sum();
  if (k < T.length) throw new Error('Could not read the whole weight.');
  return v;
}
function exprDisplay(src) { return normaliseExpr(src).replace(/-/g, '−').replace(/\*/g, '·'); }
function exprTeX(src) {
  const names = { 'ε': '\\epsilon', 'γ': '\\gamma', 'δ': '\\delta', 'ν': '\\nu', 'τ': '\\tau', 'ω': '\\omega', 'θ': '\\theta', 'λ': '\\lambda', 'β': '\\beta', 'ρ': '\\rho', 'φ': '\\phi', 'ψ': '\\psi', 'κ': '\\kappa', 'μ': '\\mu', 'σ': '\\sigma' };
  /* Any other Greek letter (1.4.24; up to 1.4.23 it stopped pdflatex, among them α typed as alpha_ and η typed straight in):
     its LaTeX name from the title's table, a capital that looks like a Latin one as that letter, anything else as ?. A name
     followed by a letter, once mapped, gets a space, so \eta x and ηο are not read as \etax and \etao. */
  const one = c => { if (names[c]) return names[c]; const b = c.normalize('NFD')[0]; return TITLE_GREEK[b] ? '\\' + TITLE_GREEK[b] : TITLE_GREEK_LATIN[b] || '?'; };
  /* only what an expression can hold reaches the TeX code (1.4.33): digits, points, names, Greek letters, + - * / ( ) and
     a space; anything else is written as ?. Up to 1.4.32 an expression read from a file or link went in as it was. */
  const t = [...normaliseExpr(src)].map(c => (/[Ͱ-Ͽ]/.test(c) ? one(c) : /[0-9.A-Za-z_+\-*/() ]/.test(c) ? c : '?'));
  return '$' + t.map((x, i) => (/^\\[A-Za-z]+$/.test(x) && /^[A-Za-z]/.test(t[i + 1] || '') ? x + ' ' : x)).join('').replace(/\*/g, '\\cdot ') + '$';
}
/* Default value for a new variable: epsilon is tiny, anything else is 1/2 */
function defaultVarValue(name) { return name === 'ε' ? Q.make(1n, 1000n) : Q.make(1n, 2n); }
/* Whether an expression from a file or link can be read (1.4.33): its characters, brackets and names. One that cannot
   is dropped and the weight stored beside it is used: up to 1.4.32 it was kept as text, its weight became 0, and its
   characters went into the TikZ and beamer code as they were. A division by zero with the variables' values counts as
   readable, as the page makes such expressions (gamma/(gamma+delta) with both at 0) and keeps them, with weight 0. */
function readableExpr(src, vars) {
  try {
    const v = Object.assign({}, vars);
    for (const name of exprVars(src)) if (!ownKey(v, name) || !v[name]) v[name] = defaultVarValue(name);
    evalExpr(src, v, true);
    return true;
  } catch (e) { return false; }
}
/* Re-evaluates every symbolic weight in G from G.vars. Returns a list of problems (unknown variables get defaults). */
function evaluateGraph(G) {
  G.vars = G.vars || {};
  const problems = [];
  const items = [...G.nodes.filter(n => n.wexpr).map(n => ({ obj: n, key: 'w', src: n.wexpr })), ...G.edges.filter(e => e.expr).map(e => ({ obj: e, key: 'g', src: e.expr }))];
  /* Entangled graphs: the stored copies of the other components and the component weights c_h are symbolic too */
  if (G.ent) {
    G.ent.comps.forEach((cs, k) => {
      if (k === G.ent.active) return;
      for (const id of Object.keys(cs.wexpr || {})) if (cs.wexpr[id]) items.push({ obj: cs.w, key: id, src: cs.wexpr[id] });
      for (const e of cs.edges) if (e.expr) items.push({ obj: e, key: 'g', src: e.expr });
    });
    (G.ent.cexpr || []).forEach((src, k) => { if (src) items.push({ obj: G.ent.c, key: k, src }); });
  }
  for (const it of items) for (const v of exprVars(it.src)) if (!ownKey(G.vars, v) || !G.vars[v]) G.vars[v] = defaultVarValue(v);
  for (const it of items) {
    try { it.obj[it.key] = evalExpr(it.src, G.vars); }
    catch (e) { problems.push(e.message); it.obj[it.key] = Q.ZERO; }
  }
  const used = new Set(items.flatMap(it => exprVars(it.src)));
  for (const v of Object.keys(G.vars)) if (!used.has(v)) delete G.vars[v];
  return problems;
}
/* The size of ε (1.8.3). ε stands for a weight close to 0, and the app works with a number, 1/1000 unless the user changes
   it, as gMCP does. A hypothesis at the end of an ε arrow then has a small level before its turn. For families tested in
   sequence that can decide a result: a p-value below that level is rejected although the family before is not complete,
   and with high power it often is (Grayling et al., 2027, Table 1, p. 5: up to 10.7 points of power).
   EPS_SMALLER: the two values that the warnings can name, as the user would type them. The first is enough for
   most p-values, and R's packages can work with it. A p-value below about 1e-11 passes it early too, so then the second
   counts. A value above EPS_LARGEST, such as 1/2, is a share the user chose, not "close to 0", so it is left alone. */
const EPS_SMALLER = ['1/1000000000', '1e-30'], EPS_LARGEST = Q.make(1n, 100n), EPS_TRIALS = 10000;
/* The ε variables of G (ε, or ε with a number) with a small value: above 0 and at most EPS_LARGEST */
function epsNames(G) { return Object.keys(G.vars || {}).filter(v => /^(ε|eps|epsilon)(_?\d+)?$/.test(v) && Q.cmp(G.vars[v], Q.ZERO) > 0 && Q.cmp(G.vars[v], EPS_LARGEST) <= 0); }
/* Smaller values for them, as [[name, value], ...]: the largest gets the value to, and the others stay in proportion to it,
   as in epsLimitGraph() (1.8.5). With ε1 = 1/1000 and ε2 = 1/100 one hypothesis gets ten times the share of the other, and
   that is the user's choice. Up to 1.8.4 each got the value to. [] when there are none, or none is larger than to. */
function epsAt(G, to) {
  const names = epsNames(G), q = Q.parse(to);
  if (!names.some(v => Q.cmp(G.vars[v], q) > 0)) return [];
  const f = Q.div(q, names.map(v => G.vars[v]).reduce((a, b) => (Q.cmp(a, b) < 0 ? b : a)));
  return names.map(v => [v, Q.mul(G.vars[v], f)]);
}
/* Such a value as the user would type it: 1/2000000000, 1e-30 or 1/2e30 */
function epsText(q) {
  const [, c, zeros] = /^(\d*?[1-9])(0*)$/.exec(String(q.d)), long = c.length + zeros.length > 15;
  return !long ? `${q.n}/${q.d}` : c === '1' ? `${q.n}e-${zeros.length}` : `${q.n}/${c}e${zeros.length}`;
}
/* G with those smaller values, as a copy. null when there are none, or when the copy is not a valid graph: with 1-ε on one
   arrow and the number 0.001 on another, a smaller ε makes the row add up to more than 1. */
function smallEpsGraph(G, to = EPS_SMALLER[0]) { const at = new Map(epsAt(G, to)); return epsCopy(G, [...at.keys()], v => at.get(v)); }
/* The copy itself: valueOf gives the new value of each variable in names */
function epsCopy(G, names, valueOf) {
  if (!names.length) return null;
  let H = deserializeGraph(serializeGraph(G), true).G;
  for (const v of names) H.vars[v] = valueOf(v);
  evaluateGraph(H);
  if (isEntangled(H)) H = entSync(H);
  return validateGraph(H, Q.fmt).some(x => x.level === 'error') ? null : H;
}
/* Is ε only on arrows? Not in an initial weight, nor in a component weight c */
function epsOnArrowsOnly(G) {
  const names = epsNames(G), uses = e => !!e && exprVars(e).some(v => names.includes(v));
  if (!isEntangled(G)) return !G.nodes.some(n => uses(n.wexpr));
  return !(G.ent.cexpr || []).some(uses) && !G.ent.comps.some((_, k) => entViewGraph(G, k).nodes.some(n => uses(n.wexpr)));
}
/* The Bonferroni test's final rejections that depend on the size of ε: { lost, gained, to }, the hypotheses rejected now
   and not with a smaller ε, and the other way round, in the order of the graph, and the larger of the two smaller values
   that gives that result. null when nothing changes. Exact fractions, so any size of ε is right. The final set does not
   depend on the order of rejection (Bretz et al., 2009), so rejected can come from any run of the test that has finished. */
function epsDecides(G, pOf, rejected) {
  const run = to => { const H = smallEpsGraph(G, to); return H && new Set(runProcedure(stateFromGraph(H), pOf, G.alpha).order); };
  const now = new Set(rejected), least = run(EPS_SMALLER[1]);
  if (!least) return null;
  const pick = f => G.nodes.filter(n => f(n.id)).map(n => n.label);
  const lost = pick(id => now.has(id) && !least.has(id)), gained = pick(id => !now.has(id) && least.has(id));
  if (!lost.length && !gained.length) return null;
  const first = run(EPS_SMALLER[0]), enough = first && G.nodes.every(n => first.has(n.id) === least.has(n.id));
  return { lost, gained, to: EPS_SMALLER[enough ? 0 : 1] };
}
/* Sets a weight from user text: a number, or an expression that becomes symbolic */
function weightFromText(G, txt) {
  const q = Q.parse(txt);
  if (q) return { q, expr: null };
  if (!isExpr(txt)) return null;
  /* 1.8.0 (review of 1.8.0): a new name is added to G.vars only once the text has been read, so a refused value leaves
     no variable behind. Up to 1.7.1 "ghh+" left "ghh" in the Variables list and in saved files. added: the new names. */
  const vars = { ...(G.vars || {}) }, added = [];
  for (const v of exprVars(txt)) if (!ownKey(vars, v) || !vars[v]) { vars[v] = defaultVarValue(v); added.push(v); }
  let r;
  try { r = { q: evalExpr(txt, vars), expr: normaliseExpr(txt), added }; } catch (e) { return null; }
  G.vars = G.vars || {};
  for (const v of added) G.vars[v] = vars[v];
  return r;
}

/* ---------- Graph model ---------- */
const NODE_R = 36;
/* Widths of letters outside the Latin alphabet, as a share of the font size (1.4.25). Measured in bold on the drawing's
   font and on the pictures' Helvetica, in Chromium with the fonts of Claude's workspace and of a Mac, and the widest taken:
   Chinese and Japanese characters and full-width forms are square in every font (1.0), Korean syllables 0.87 to 0.92
   (0.95). Greek and Cyrillic follow DejaVu Sans Bold, the widest font that drew them: Linux falls back to it, GitHub's
   automatic checks among them (1.4.26; in 1.4.25 Greek 0.63 and 0.72 and Cyrillic 0.66 and 0.78, from narrower fonts, so
   a Cyrillic label could still run past its shape there). Greek 0.58 to 0.69 lowercase and 0.68 to 0.76 uppercase (0.69,
   0.77); Cyrillic 0.63 to 0.74 lowercase and 0.75 to 0.87 uppercase (0.74, 0.87). Up to 1.4.24 every one counted as an
   average letter (0.54), so such labels ran past their shape. A combining dakuten or handakuten, and a Hangul vowel or final consonant written as a
   separate jamo, add nothing: they are drawn with the character before them. Returns null for any other character. */
const CJK_WIDE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF01-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFF}]/u;
const HANGUL = /[\u1100-\u115F\uAC00-\uD7AF]/;
function scriptWidth(ch) {
  const c = ch.codePointAt(0);
  if (c < 0x370) return null;
  if ((c >= 0x3099 && c <= 0x309A) || (c >= 0x1160 && c <= 0x11FF)) return 0;
  const upper = ch !== ch.toLowerCase();
  if ((c <= 0x3FF) || (c >= 0x1F00 && c <= 0x1FFF)) return upper ? 0.77 : 0.69;
  if (c >= 0x400 && c <= 0x52F) return upper ? 0.87 : 0.74;
  if (HANGUL.test(ch)) return 0.95;
  if (CJK_WIDE.test(ch)) return 1;
  return null;
}
/* Emoji and symbols (1.4.28). An emoji is drawn 1.25 to 1.27 times the font size, however many code points it is made
   of (joined as in a family, with a skin tone, a flag, a keycap): Apple Color Emoji on a Mac and Noto Color Emoji on
   Linux, in Chromium, WebKit and Firefox. Some are narrower where another font draws them (1.04 in Chromium 129 with
   the fonts of GitHub's automatic checks), so 1.27, the widest seen, keeps every emoji inside its shape. A symbol from
   the Miscellaneous Symbols and Dingbats blocks (U+2600 to U+27BF) drawn as text, such as ★ ✓ ♥ ☀, is about 1.0 (0.98
   to 1.07; a few rare ones wider, such as ☎ at 1.25 and ➀ at 1.39). Up to 1.4.27 each code point counted as an average
   letter (0.54), so eight emoji were drawn 150 px wide in a 93 px circle, and a joined family counted 81 px for 38 px
   drawn. EMOJI_ANY: text that may hold an emoji or such a symbol; any other text (© ™ ↔ included) is counted, and cut,
   exactly as up to 1.4.27, and as fast. EMOJI_ONE: a character as seen that is an emoji: drawn in colour by default,
   asked to be with U+FE0F, a keycap, or a pictograph from U+1F000 up, which browsers draw from an emoji font even
   without U+FE0F (🕊 🌡). */
const EMOJI_W = 1.27, SYMBOL_W = 1.0;
/* Symbols from U+2600 to U+27BF drawn wider than 1.0 (1.4.29), each with the widest width measured, rounded up to the next
   0.01: bold at 15 px, alone and in a run of eight, in the drawing's font and the pictures' font, by layout and by canvas, in Chromium with the fonts of
   Claude's workspace and with DejaVu Sans as on GitHub's runner, and on a Mac (the Claude app's built-in browser, Chrome
   156, Apple's fonts). Up to 1.4.28 each counted 1.0, so eight ➀ ran 18 px past their circle. Every other symbol keeps 1.0 */
const SYMBOL_WIDE = {
  '➀': 1.40, '➁': 1.40, '➂': 1.40, '➃': 1.40, '➄': 1.40, '➅': 1.40, '➆': 1.40, '➇': 1.40, '➈': 1.40,
  '☝': 1.27, '⛹': 1.27, '✌': 1.27, '✍': 1.27, '☏': 1.26, '⛟': 1.26, '☎': 1.25,
  '⚤': 1.18, '⚯': 1.12, '⛴': 1.12, '⚣': 1.09, '☀': 1.07, '☼': 1.07,
  '❖': 1.07, '⚮': 1.06, '☻': 1.06, '⛮': 1.06, '★': 1.05, '☆': 1.05, '☹': 1.05, '☺': 1.05,
  '⛍': 1.04, '✈': 1.04, '⚠': 1.04, '♡': 1.03, '♥': 1.03, '❤': 1.03, '⛒': 1.03, '☍': 1.02, '⚢': 1.01
};
const EMOJI_ANY = /[\p{Emoji_Presentation}\u20E3\u2600-\u27BF\u{1F000}-\u{1FAFF}]|\p{Extended_Pictographic}\uFE0F/u;
const EMOJI_ONE = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|^[#*0-9]\uFE0F?\u20E3$|(?=\p{Extended_Pictographic})[\u{1F000}-\u{1FAFF}]/u;
/* The characters as seen (grapheme clusters), from the browser's own splitter (Intl.Segmenter: Chrome 87, Safari 14.1,
   Firefox 125). Without it, a character takes with it the marks, variation selectors, skin tones and tag letters after it,
   and whatever a zero-width joiner joins; the two letters of a flag then count as two emoji */
const GRAPHEMES = typeof Intl === 'object' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
function graphemes(s) {
  return GRAPHEMES ? Array.from(GRAPHEMES.segment(String(s)), x => x.segment) : String(s).match(/[\s\S](?:[\p{M}\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]|\u200D[\s\S])*/gu) || [];
}
/* scripts false: the 1.4.24 estimate, every character outside these classes an average letter. Arrow labels use it, so no
   arrow label moves (1.4.25) */
function charWidth(ch, scripts) {
  if (/[ilj.,:;|!'1 ]/.test(ch)) return 0.32;
  if (/[mwMW]/.test(ch)) return 0.86;
  if (/[A-Z0-9]/.test(ch)) return 0.64;
  const k = scripts && ch.codePointAt(0) >= 0x370 ? scriptWidth(ch) : null; return k == null ? 0.54 : k;
}
/* text holding an emoji, or a symbol from U+2600 to U+27BF */
const hasEmoji = s => EMOJI_ANY.test(String(s)) && graphemes(s).some(g => EMOJI_ONE.test(g) || /^[\u2600-\u27BF]/.test(g));
function textWidth(s, size, scripts = true) {
  const str = String(s);
  let w = 0;
  if (scripts && EMOJI_ANY.test(str)) {
    for (const g of graphemes(str)) {
      if (EMOJI_ONE.test(g)) w += EMOJI_W;
      else if (/^[\u2600-\u27BF]/.test(g)) w += SYMBOL_WIDE[g[0]] || SYMBOL_W;
      else for (const ch of g) w += charWidth(ch, true);
    }
  } else for (const ch of str) w += charWidth(ch, scripts);
  return w * size;
}
/* "H12" renders as H with subscript 12, so it is narrower than plain text */
function labelParts(label) {
  const m = /^([A-Za-z]{1,3})_?(\d{1,3})$/.exec(String(label));
  return m ? { base: m[1], sub: m[2] } : null;
}
function nodeRx(label) {
  const lp = labelParts(label);
  const w = lp ? textWidth(lp.base, 17) + textWidth(lp.sub, 12) : textWidth(label, 15);
  const rx = Math.max(NODE_R, w / 2 + 14);
  /* Above 1.4.23's limit (110) the ellipse is flat, so a long label's top corners must sit inside it too (1.4.24). The
     label's box reaches about 17 px above the centre in Chromium and 19 px with other browsers' fonts; at 19 px the ellipse
     is sqrt(1 - (19/36)^2) = 0.85 of its full width */
  /* Chinese, Japanese and Korean text stands taller: its box reaches about 21 px above the centre in Firefox and in WebKit's
     pictures, so a circle holding such a label always keeps its top corners inside, allowing 23 px (1.4.25) */
  if (CJK_WIDE.test(label) || HANGUL.test(label)) return Math.max(rx, w / 2 / Math.sqrt(1 - (23 / NODE_R) ** 2) + 4);
  /* Emoji are counted almost exactly as drawn, so a label of them has none of the slack a Latin label has, and in WebKit's
     and Firefox's pictures its box reaches 20 px above the centre: its top corners must sit inside at any width (1.4.28).
     Up to 1.4.27 eight emoji ran past their circle; with this rule their circle is 7 px wider than without it */
  return rx <= 110 && !hasEmoji(label) ? rx : Math.max(rx, w / 2 / Math.sqrt(1 - (19 / NODE_R) ** 2) + 4);
}
/* Round circles (1.8.0; Niamh's choice, 18 December: a tick "Keep circles round", then wrap and grow, all the same size).
   With the graph's round set and its shape circles, a label too wide for its circle wraps onto two or three lines, at the
   places a description may break (descPieces: between words, and between characters in Chinese, Japanese and Korean) and
   after a hyphen inside a word, and
   every circle of the graph has one radius: the one the hypothesis needing most room needs, at least NODE_R. Each label's
   lines are the split that needs the smallest circle (fewer lines on a tie). Label lines are ROUND_STEP apart and the weight
   is 19 px below the last, as below a single label (-3 and 16), with the block centred where a single label and weight are.
   A line's box reaches 16 px above its baseline (20 with Chinese, Japanese, Korean or emoji, as in nodeRx) and 5 below, and
   keeps ROUND_PAD clear of the circle; the weight is allowed ROUND_WEIGHT_W wide. A label such as H12 (labelParts) stays on
   one line. With round unset, or with boxes, nothing changes: a long label widens its circle into an oval, as up to 1.7.1. */
const ROUND_STEP = 18, ROUND_MAX = 3, ROUND_PAD = 6, ROUND_WEIGHT_W = 30;
const ROUND_KEPT = new Map();
function roundLayout(label) {
  const key = String(label);
  if (ROUND_KEPT.has(key)) return ROUND_KEPT.get(key);
  const asc = t => (CJK_WIDE.test(t) || HANGUL.test(t) || hasEmoji(t)) ? 20 : 16;
  const fit = (widths, ascs) => {
    const k = widths.length, y0 = 6.5 - ((k - 1) * ROUND_STEP + 19) / 2;
    const ys = widths.map((_, i) => y0 + i * ROUND_STEP), wy = ys[k - 1] + 19;
    let r = Math.max(NODE_R, Math.hypot(ROUND_WEIGHT_W / 2 + ROUND_PAD, wy + 5));
    widths.forEach((w, i) => { r = Math.max(r, Math.hypot(w / 2 + ROUND_PAD, Math.max(ascs[i] - ys[i], ys[i] + 5))); });
    return { ys, wy, r };
  };
  let best = null;
  const lp = labelParts(key);
  if (lp) best = Object.assign({ lines: [key] }, fit([textWidth(lp.base, 17) + textWidth(lp.sub, 12)], [16]));
  else {
    /* a label may also break after a hyphen inside a word ("Progression-" "free"), which a description does not */
    const pieces = descPieces(key.replace(/\s+/g, ' ').trim()).flatMap(pc => pc.text.split(/(?<=[^-\s]-)(?=[^-])/).map((t, i) => ({ text: t, gap: i ? '' : pc.gap }))), n = pieces.length;
    const join = (a, b) => pieces.slice(a, b).map((pc, i) => (i ? pc.gap : '') + pc.text).join('');
    const tries = [[]];
    for (let i = 1; i < n; i++) tries.push([i]);
    if (ROUND_MAX > 2) for (let i = 1; i < n; i++) for (let j = i + 1; j < n; j++) tries.push([i, j]);
    for (const br of tries) {
      const cuts = [0, ...br, n];
      const lines = cuts.slice(0, -1).map((a, i) => join(a, cuts[i + 1]));
      const f = fit(lines.map(l => textWidth(l, 15)), lines.map(asc));
      if (!best || f.r < best.r - 0.01) best = Object.assign({ lines }, f);
    }
  }
  ROUND_KEPT.set(key, best);
  return best;
}
/* A hypothesis drawn as a kept-round circle larger than the usual one, or with its label on more than one line */
const roundLarge = n => n.round && n.shape !== 'box' && ((n.lines && n.lines.length > 1) || n.rx > NODE_R + 1e-9);
function roundRadius(Gx) { let r = NODE_R; for (const m of Gx.nodes) r = Math.max(r, roundLayout(m.label).r); return r; }
/* Descriptions on the drawing (1.4.21): with the graph's showDesc ticked, each description is drawn in 12 px text under its
   circle, wrapped at about 130 px (about 20 characters) and cut with "…" after two lines. */
const DESC_SIZE = 12, DESC_LINE = 14, DESC_WRAP = 130, DESC_GAP = 8, DESC_MAX = 2;
/* The pieces a description may break between (1.4.25): words, and in Chinese, Japanese and Korean text each character, as
   those languages are written without spaces. Closing punctuation stays with the character before it and opening
   punctuation with the one after, so no line starts with "。" or ends with "「". A combining mark (such as a decomposed
   dakuten) and a Hangul vowel or final consonant written as a separate jamo stay with the character before them. gap: the
   space before a piece ('' inside a word). Text with no such characters gives one piece per word, as up to 1.4.24. */
const CJK_OPEN = /[「『（〔【〈《〖〘〚（［｛]/, CJK_CLOSE = /[、。，．！？：；」』）〕】〉》〗〙〛）］｝・ー々〜]/, JOINS_PREV = /[\p{M}\u1160-\u11FF]/u;
function descPieces(t) {
  const out = [];
  t.split(' ').forEach(word => {
    const segs = [], wide = c => CJK_WIDE.test(c) || HANGUL.test(c);
    let lastCh = '';
    for (const ch of word) {
      if (!segs.length) segs.push(ch);
      else if (CJK_OPEN.test(lastCh) || CJK_CLOSE.test(ch) || JOINS_PREV.test(ch)) segs[segs.length - 1] += ch;
      else if (wide(ch) || wide(lastCh)) segs.push(ch);
      else segs[segs.length - 1] += ch;
      if (!JOINS_PREV.test(ch)) lastCh = ch;
    }
    segs.forEach((text, i) => out.push({ text, gap: i ? '' : ' ' }));
  });
  if (out.length) out[0].gap = '';
  return out;
}
/* The lines of each description are kept once worked out (1.4.28): they depend only on its text, and descLines runs for
   every hypothesis at every redraw and on every pointer move while a hypothesis is dragged. With emoji, splitting lines into
   characters as seen made that 3 to 4 times slower without it. */
const DESC_KEPT = new Map();
function descLines(desc) {
  const key = String(desc || ''), kept = DESC_KEPT.get(key);
  if (kept) return kept.slice();
  const out = descLinesOf(key);
  if (DESC_KEPT.size >= 1000) DESC_KEPT.clear();
  DESC_KEPT.set(key, out);
  return out.slice();
}
/* A line that is too wide loses characters from its end until it fits with "…": a whole character each time, with any
   combining marks after it and both halves of a character outside the Basic Multilingual Plane; with emoji or symbols in it,
   a whole character as seen, so an emoji is never split (1.4.28).
   From 1.4.36 (stress test F9) the points where the line can end are listed once, from the end, by the same rules, and the
   first that fits is found by halving. The width only falls as characters go, so this is the point the step-by-step loop
   of 1.4.28 to 1.4.35 stopped at, with a few dozen width measurements in place of one per character: 20,000 characters with
   no space took about 23 s. The emoji rule holds while the text left still has an emoji, that is, while it reaches the end
   of the first one (emojiEnd). */
const DESC_MARK = /^[\p{M}\u1160-\u11FF]$/u;
function descCutPoints(x) {
  const m = EMOJI_ANY.exec(x), emojiEnd = m ? m.index + m[0].length : Infinity;
  const starts = [0]; for (const g of graphemes(x)) starts.push(starts[starts.length - 1] + g.length);
  const pts = [x.length];
  let p = x.length, k = starts.length - 1;
  while (p > 0) {
    if (p >= emojiEnd) { while (k > 0 && starts[k] >= p) k--; p = starts[k]; }
    else {
      let q = p;
      while (q > 0) {
        const two = q >= 2 && /[\uDC00-\uDFFF]/.test(x[q - 1]) && /[\uD800-\uDBFF]/.test(x[q - 2]);
        if (!DESC_MARK.test(x.slice(q - (two ? 2 : 1), q))) break;
        q -= two ? 2 : 1;
      }
      p = q === 0 ? 0 : /[\uDC00-\uDFFF]/.test(x[q - 1]) ? Math.max(0, q - 2) : q - 1;
    }
    pts.push(p);
  }
  return pts;
}
function descCut(x) {
  const pts = descCutPoints(x), fits = i => pts[i] === 0 || textWidth(x.slice(0, pts[i]) + '…', DESC_SIZE) <= DESC_WRAP;
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (fits(mid)) hi = mid; else lo = mid + 1; }
  return x.slice(0, pts[lo]).replace(/[\s,;:.]+$/, '') + '…';
}
function descLinesOf(desc) {
  const t = String(desc || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const wid = x => textWidth(x, DESC_SIZE);
  const cut = descCut;
  const lines = [], gaps = [];
  let cur = '';
  for (const { text: w, gap } of descPieces(t)) {
    if (cur && wid(cur + gap + w) > DESC_WRAP) { lines.push(cur); gaps.push(gap); cur = w; }
    else cur = cur ? cur + gap + w : w;
  }
  lines.push(cur);
  const out = lines.slice(0, DESC_MAX).map(x => (wid(x) > DESC_WRAP ? cut(x) : x));
  if (lines.length > DESC_MAX && !out[DESC_MAX - 1].endsWith('…')) out[DESC_MAX - 1] = cut(out[DESC_MAX - 1] + gaps[DESC_MAX - 1] + lines[DESC_MAX]);
  return out;
}
/* How a hypothesis is drawn (1.4.21): its half-width rx and half-height ry, as up to 1.4.20, and with the graph's showDesc
   its description lines (desc), how far they reach below the circle (descH) and their widest line (descW). Gx: the graph
   the hypothesis belongs to. With the graph's shape 'box' (B4) the hypothesis is a rounded rectangle (shape: 'box'), at
   least 72 x 52 px, as wide as its label or its description needs, with the description inside (descH 0). */
const BOX_RY = 26, BOX_PAD = 12, BOX_CORNER = 8;
function nodeLook(n, Gx) {
  const desc = Gx && Gx.showDesc ? descLines(n.desc) : [];
  const descW = desc.length ? Math.max(...desc.map(x => textWidth(x, DESC_SIZE))) : 0;
  if (Gx && Gx.shape === 'box') {
    const lp = labelParts(n.label);
    const lw = lp ? textWidth(lp.base, 17) + textWidth(lp.sub, 12) : textWidth(n.label, 15);
    return { rx: Math.max(NODE_R, Math.max(lw, descW) / 2 + BOX_PAD), ry: BOX_RY + desc.length * DESC_LINE / 2, shape: 'box', desc, descH: 0, descW };
  }
  if (Gx && Gx.round) {
    const L = roundLayout(n.label), R = roundRadius(Gx);
    return { rx: R, ry: R, round: true, lines: L.lines, lineY: L.ys, weightY: L.wy, desc, descH: desc.length ? DESC_GAP + desc.length * DESC_LINE : 0, descW };
  }
  return { rx: nodeRx(n.label), ry: NODE_R, desc, descH: desc.length ? DESC_GAP + desc.length * DESC_LINE : 0, descW };
}
/* Where the text of a hypothesis goes, about its centre: the label's and the weight's baselines, and each description
   line's (under a circle; inside a box, between the label and the weight). A box without a description puts the label and
   the weight where a circle does. */
function nodeTextY(n) {
  /* a round circle (1.8.0): its label lines and weight; label is the first line's baseline */
  if (n.round && n.lineY) return { label: n.lineY[0], weight: n.weightY, desc: i => n.ry + DESC_GAP + 10 + i * DESC_LINE };
  if (n.shape !== 'box') return { label: -3, weight: 16, desc: i => n.ry + DESC_GAP + 10 + i * DESC_LINE };
  const l = -n.ry + 23;
  return { label: l, weight: n.ry - 10, desc: i => l + 15 + i * DESC_LINE };
}
/* The badges (the error badge on the drawing, the tick of a claimed hypothesis): on the circle's edge at the top right, or
   on a box's top right corner */
function badgeOffset(n) { return n.shape === 'box' ? { x: n.rx - 3, y: -n.ry + 3 } : { x: n.rx * 0.78, y: -n.ry * 0.8 }; }
/* The blue dot (and its touch target), about the centre: on the ring 6.5 px outside the circle at 45 degrees, or at the
   middle of the ring's top right corner round a box */
function handleAt(n) {
  if (n.shape !== 'box') return { x: (n.rx + 6.5) * Math.SQRT1_2, y: -(n.ry + 6.5) * Math.SQRT1_2 };
  const r = BOX_CORNER + 6.5;
  return { x: n.rx + 6.5 - r + r * Math.SQRT1_2, y: -(n.ry + 6.5 - r + r * Math.SQRT1_2) };
}
const gKey = (a, b) => `${a}>${b}`;

/* ---------- The sequentially rejective update ---------- */
/* state: { ids: [remaining ids], w: Map id->Q, g: Map 'a>b'->Q } */
function getg(st, a, b) { return st.g.get(gKey(a, b)) || Q.ZERO; }

function rejectNode(st, j) {
  if (st.ent) return rejectNodeEntangled(st, j);
  const rem = st.ids.filter(x => x !== j);
  const wj = st.w.get(j) || Q.ZERO;
  const w = new Map();
  for (const l of rem) w.set(l, Q.add(st.w.get(l) || Q.ZERO, Q.mul(wj, getg(st, j, l))));
  const g = new Map();
  for (const l of rem) {
    const glj = getg(st, l, j), gjl = getg(st, j, l);
    const prod = Q.mul(glj, gjl);
    for (const k of rem) {
      if (l === k) continue;
      let v = Q.ZERO;
      if (Q.cmp(prod, Q.ONE) < 0) {
        v = Q.div(Q.add(getg(st, l, k), Q.mul(glj, getg(st, j, k))), Q.sub(Q.ONE, prod));
      }
      if (!Q.isZero(v)) g.set(gKey(l, k), v);
    }
  }
  return { ids: rem, w, g };
}

/* ---------------------------------------------------------------------
   PLUG-IN POINT for group sequential designs (out of scope for now).
   A GSD extension would replace the single comparison p_j <= w_j * alpha
   in isRejectable() below with a stage-wise boundary check (e.g. the
   local level w_j * alpha spent through an alpha-spending function at the
   current analysis), and keep rejectNode() unchanged: the graph update
   after a rejection is the same. Test mode would also need a "current
   analysis" control.
   --------------------------------------------------------------------- */
function isRejectable(st, id, pOf, alpha) {
  const p = pOf(id);
  if (p == null || !Number.isFinite(p)) return false;
  const level = Q.toNum(st.w.get(id) || Q.ZERO) * alpha;
  /* A hypothesis with no level cannot be rejected, even at p = 0: this matches the closed test and
     Algorithm 2, where p_j / w_j is taken as infinite when w_j = 0. */
  return level > 0 && p <= level * (1 + 1e-12);
}
function rejectableIds(st, pOf, alpha) { return st.ids.filter(id => isRejectable(st, id, pOf, alpha)); }

/* Every order in which the procedure could reject, explored over sets of
   rejected hypotheses (the graph after rejecting a set does not depend on
   the order). Returns the number of possible orders and every final set. */
function orderAnalysis(st0, pOf, alpha, maxStates = 20000) {
  const memo = new Map(), finals = new Set();
  let states = 0, capped = false;
  const realVisit = (rej, st) => {
    const key = rej.slice().sort().join(',');
    if (memo.has(key)) return memo.get(key);
    if (++states > maxStates) { capped = true; return 0n; }
    const R = rejectableIds(st, pOf, alpha);
    let count = 0n;
    if (!R.length) { finals.add(key); count = 1n; }
    else for (const j of R) count += realVisit(rej.concat(j), rejectNode(st, j));
    memo.set(key, count);
    return count;
  };
  const orders = realVisit([], st0);
  return { orders, finals: [...finals].map(k => k ? k.split(',') : []), capped };
}

/* "What would it take": for one hypothesis, look at every set of OTHER open
   hypotheses that could be rejected, and the level the target would then
   have. The graph after rejecting a set does not depend on the order, so
   each set is visited once. Subsets are enumerated, so the caller limits m. */
function whatWouldItTake(st, target, pOf, alpha, maxOthers = 10) {
  const others = st.ids.filter(i => i !== target);
  const m = others.length;
  if (m > maxOthers) return { tooMany: true, m };
  const memo = new Map([['', st]]);
  const stateFor = key => {
    if (memo.has(key)) return memo.get(key);
    const ids = key.split(',');
    const s = rejectNode(stateFor(ids.slice(0, -1).join(',')), ids[ids.length - 1]);
    memo.set(key, s);
    return s;
  };
  const all = [];
  for (let mask = 0; mask < (1 << m); mask++) {
    const set = others.filter((_, i) => mask & (1 << i));
    const s = stateFor(set.join(','));
    const w = s.w.get(target) || Q.ZERO;
    all.push({ set, mask, w, level: Q.toNum(w) * alpha });
  }
  const now = all[0];
  let best = now;
  for (const r of all) if (r.level > best.level + 1e-15 || (Math.abs(r.level - best.level) <= 1e-15 && r.set.length < best.set.length)) best = r;
  const p = pOf(target);
  let minimal = null;
  if (p != null && Number.isFinite(p)) {
    const ok = all.filter(r => r.level > 0 && p <= r.level * (1 + 1e-12));
    minimal = ok.filter(r => !ok.some(q => q.mask !== r.mask && (q.mask & r.mask) === q.mask))
      .sort((a, b) => a.set.length - b.set.length || b.level - a.level);
  }
  return { tooMany: false, others, now, best, minimal, p, sets: all.length };
}

/* Any H_j with p_j <= w_j * alpha. If several qualify, take the smallest p/(w alpha). */
function findCandidate(st, pOf, alpha) {
  let best = null;
  for (const id of st.ids) {
    const p = pOf(id);
    if (p == null || !Number.isFinite(p)) continue;
    const level = Q.toNum(st.w.get(id) || Q.ZERO) * alpha;
    if (level > 0 && p <= level * (1 + 1e-12)) {
      const r = p / level;
      if (!best || r < best.r) best = { id, p, level, r };
    }
  }
  return best;
}

function runProcedure(st, pOf, alpha, pick = findCandidate) {
  const order = [];
  let c;
  while (st.ids.length && (c = pick(st, pOf, alpha))) {
    order.push(c.id);
    st = rejectNode(st, c.id);
  }
  return { order, final: st };
}

function stateFromGraph(G) {
  if (G.ent) return stateFromEntangled(G);
  return {
    ids: G.nodes.map(n => n.id),
    w: new Map(G.nodes.map(n => [n.id, n.w])),
    g: new Map(G.edges.filter(e => !Q.isZero(e.g)).map(e => [gKey(e.from, e.to), e.g]))
  };
}

/* ---------- Entangled graphs (Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753) ----------
   An entangled graph is n component graphs G_h = (w_h, G_h) on the same m hypotheses, each meeting the usual
   rules (section 3.2, p. 1743, eq. 1), with component weights c_h >= 0 summing to at most 1 (section 3.3,
   p. 1744; gMCP: the weights slot of entangledMCP). H_i is tested at alpha * sum_h c_h w_hi. After a rejection
   every component is updated separately with the Bretz et al. (2009) step (Algorithm 1, p. 1743). The closed
   test uses the convex combination of the components' closure weights (Algorithm 2, p. 1745).

   Model: G.ent = { c: [Q], cexpr: [string | undefined], active: k, comps: [component] } with
   component = { w: { id: Q }, wexpr: { id: string | undefined }, edges: [{ from, to, g, bend, expr }] }.
   The active component is the live copy in G.nodes[].w / wexpr and G.edges, so every existing editor path keeps
   working; entSync(G) writes it back into G.ent.comps[active] and is called before any computation. */
function isEntangled(G) { return !!(G && G.ent && Array.isArray(G.ent.comps) && G.ent.comps.length > 0); }
function entCloneEdges(edges) { return edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend == null ? null : e.bend, expr: e.expr || undefined })); }
/* Writes the live copy (G.nodes, G.edges) back into the active component */
function entSync(G) {
  if (!isEntangled(G)) return G;
  const cs = G.ent.comps[G.ent.active];
  cs.w = {}; cs.wexpr = {};
  for (const n of G.nodes) { cs.w[n.id] = n.w; if (n.wexpr) cs.wexpr[n.id] = n.wexpr; }
  cs.edges = entCloneEdges(G.edges);
  return G;
}
/* Loads component k into the live copy. Hypotheses the component has not seen get weight 0. */
function entLoad(G, k, noSync) {
  if (!isEntangled(G)) return G;
  if (!noSync) entSync(G);
  k = Math.max(0, Math.min(G.ent.comps.length - 1, k | 0));
  const cs = G.ent.comps[k], ids = new Set(G.nodes.map(n => n.id));
  for (const n of G.nodes) { n.w = cs.w[n.id] || Q.ZERO; n.wexpr = (cs.wexpr || {})[n.id] || undefined; }
  G.edges = entCloneEdges(cs.edges.filter(e => ids.has(e.from) && ids.has(e.to) && e.from !== e.to));
  G.ent.active = k;
  return G;
}
/* Component k as an ordinary graph object sharing the node records' labels, positions and colours (a view for
   validation, exhaustiveness and float arrays). Not for editing. */
function entViewGraph(G, k) {
  entSync(G);
  const cs = G.ent.comps[k], ids = new Set(G.nodes.map(n => n.id));
  return {
    nodes: G.nodes.map(n => Object.assign({}, n, { w: cs.w[n.id] || Q.ZERO, wexpr: (cs.wexpr || {})[n.id] || undefined })),
    edges: cs.edges.filter(e => ids.has(e.from) && ids.has(e.to) && e.from !== e.to && (e.expr || !Q.isZero(e.g))),
    diag: {}, alpha: G.alpha, sided: G.sided, vars: G.vars, test: G.test, note: G.note
  };
}
/* Exact state for the step-through: per-component states plus the combined levels. st.g shows the active
   component's transitions (the picture), st.w the combined weights sum_h c_h w_h (the test). */
function stateFromEntangled(G) {
  entSync(G);
  const ids = G.nodes.map(n => n.id);
  const comps = G.ent.comps.map((cs, k) => {
    const v = entViewGraph(G, k);
    return { w: new Map(v.nodes.map(n => [n.id, n.w])), g: new Map(v.edges.filter(e => !Q.isZero(e.g)).map(e => [gKey(e.from, e.to), e.g])) };
  });
  return entCombine({ ids, ent: { c: G.ent.c.slice(), comps, active: G.ent.active } });
}
function entCombine(st) {
  const w = new Map();
  for (const id of st.ids) {
    let s = Q.ZERO;
    st.ent.comps.forEach((cs, h) => { s = Q.add(s, Q.mul(st.ent.c[h], cs.w.get(id) || Q.ZERO)); });
    w.set(id, s);
  }
  st.w = w;
  st.g = st.ent.comps[st.ent.active].g;
  return st;
}
/* Algorithm 1, step 3 (p. 1743): remove H_j from every component with the Bretz et al. (2009) update */
function rejectNodeEntangled(st, j) {
  const rem = st.ids.filter(x => x !== j);
  const comps = st.ent.comps.map(cs => { const r = rejectNode({ ids: st.ids, w: cs.w, g: cs.g }, j); return { w: r.w, g: r.g }; });
  return entCombine({ ids: rem, ent: { c: st.ent.c, comps, active: st.ent.active } });
}
/* Appendix A, p. 1752: components with one and the same transition matrix are a single graph with weights
   sum_h c_h w_h. Returns that graph as a saved-file object, or null when the matrices differ. */
function entCollapse(G) {
  if (!isEntangled(G)) return null;
  entSync(G);
  const key = cs => cs.edges.filter(e => !Q.isZero(e.g)).map(e => `${e.from}>${e.to}=${Q.exact(e.g)}`).sort().join(';');
  const k0 = key(G.ent.comps[0]);
  if (!G.ent.comps.every(cs => key(cs) === k0)) return null;
  const o = serializeGraph(G);
  const nodes = o.nodes.map((n, i) => {
    let s = Q.ZERO; G.ent.comps.forEach((cs, h) => { s = Q.add(s, Q.mul(G.ent.c[h], cs.w[G.nodes[i].id] || Q.ZERO)); });
    return Object.assign({}, n, { weight: Q.exact(s), wexpr: undefined });
  });
  const edges = G.ent.comps[0].edges.filter(e => e.expr || !Q.isZero(e.g)).map(e => ({ from: e.from, to: e.to, weight: Q.exact(e.g), bend: e.bend, expr: e.expr }));
  return Object.assign({}, o, { version: 1, nodes, edges, ent: undefined, note: (o.note ? o.note + ' ' : '') + 'Reduced from an entangled graph whose components shared one transition matrix (Maurer and Bretz, 2013, Appendix A).' });
}
/* Entangled templates. Each returns a version 2 saved-file object. Node positions follow the papers' figures. */
const ENTANGLED_TEMPLATES = {
  maurerFig2: {
    name: 'Entangled: two doses with memory (Maurer and Bretz, 2013, Fig. 2)',
    build() {
      const nodes = [['H1', 0, 0], ['H2', 300, 0], ['H3', 150, 190], ['H4', 0, 380], ['H5', 300, 380]];
      return entangledJSON({
        note: 'Maurer and Bretz (2013, Statistics in Medicine 32:1739-1753), Figure 2, p. 1747, and section 4. H1, H2: primary hypotheses for the low and high dose (alpha/2 each). H3: a later primary hypothesis, tested once H1 or H2 is rejected. H4, H5: secondary hypotheses paired with H1 and H2. Graph 1 carries the level of H1 and sends it through H3 to H4 (the pair {H1, H4}). Graph 2 does the same for H2 and H5. Each component weight c is 1/2. A single graph (Fig. 1, the "two primary then secondary" shape) forgets where the level of H3 came from and can reject H5 without H2. The entangled graph remembers where that level came from (requirement (III), p. 1741). gMCP: Entangled1Maurer2012.',
        nodes,
        c: ['1/2', '1/2'],
        comps: [
          { w: ['1', '0', '0', '0', '0'], edges: [[0, 2, '1'], [1, 2, '1'], [2, 3, '1-ε'], [2, 4, 'ε'], [3, 1, '1', -140]] },
          { w: ['0', '1', '0', '0', '0'], edges: [[0, 2, '1'], [1, 2, '1'], [2, 4, '1-ε'], [2, 3, 'ε'], [4, 0, '1', 140]] }
        ]
      });
    }
  },
  maurerFig4: {
    name: 'Entangled: the same procedure as two fixed sequences (Maurer and Bretz, 2013, Fig. 4)',
    build() {
      const nodes = [['H1', 0, 0], ['H2', 300, 0], ['H3', 150, 190], ['H4', 0, 380], ['H5', 300, 380]];
      return entangledJSON({
        note: 'Maurer and Bretz (2013, Statistics in Medicine 32:1739-1753), Figure 4, p. 1748, and section 5.1. The Fig. 2 procedure written without ε edges: graph 1 is the fixed sequence H1, H3, H4, H2, H5 and graph 2 the fixed sequence H2, H3, H5, H1, H4, each with component weight c = 1/2. This is also the Burman, Sonesson and Guilbaud (2009) default graph with those two sequences (Fig. 4(a)). It gives the same rejections as the Fig. 2 entangled graph. The levels equal the Fig. 2 levels with ε set to 0. gMCP: Entangled2Maurer2012.',
        nodes,
        c: ['1/2', '1/2'],
        comps: [
          { w: ['1', '0', '0', '0', '0'], edges: [[0, 2, '1'], [2, 3, '1'], [3, 1, '1', -140], [1, 4, '1']] },
          { w: ['0', '1', '0', '0', '0'], edges: [[1, 2, '1'], [2, 4, '1'], [4, 0, '1', 140], [0, 3, '1']] }
        ]
      });
    }
  },
  maurerFig5: {
    name: 'Entangled: two doses with memory and recycling between the doses (Maurer and Bretz, 2013, Fig. 5; γ1, γ2)',
    build() {
      const nodes = [['H1', 0, 0], ['H2', 300, 0], ['H3', 150, 190], ['H4', 0, 380], ['H5', 300, 380]];
      return entangledJSON({
        note: 'Maurer and Bretz (2013, Statistics in Medicine 32:1739-1753), Figure 5, p. 1749. As Fig. 2, but after a primary hypothesis is rejected, its level is split. In graph 1 a share γ1 goes to H3 and 1 − γ1 to the other primary H2. In graph 2 a share γ2 goes to H3 and 1 − γ2 to H1. With γ1 = γ2 = 1 this is the Fig. 2 graph. The paper excludes γ = 0, which would make both primaries a fixed sequence before H3. Guilbaud (2018, Fig. 4(b), p. 230) draws the same graph with one γ. The defaults here are γ1 = γ2 = 1/2.',
        nodes,
        c: ['1/2', '1/2'],
        comps: [
          { w: ['1', '0', '0', '0', '0'], edges: [[0, 1, '1-γ1'], [0, 2, 'γ1'], [1, 2, '1'], [2, 3, '1-ε'], [2, 4, 'ε'], [3, 1, '1', -140]] },
          { w: ['0', '1', '0', '0', '0'], edges: [[1, 0, '1-γ2'], [1, 2, 'γ2'], [0, 2, '1'], [2, 4, '1-ε'], [2, 3, 'ε'], [4, 0, '1', 140]] }
        ]
      });
    }
  },
  truncatedHolmGate: {
    name: 'Entangled: parallel gatekeeping with truncated Holm on two primaries (Maurer and Bretz, 2013, section 5.3.1; γ)',
    build() {
      return entangledJSON({
        note: 'Parallel gatekeeping with a truncated Holm procedure for the primary family (Maurer and Bretz, 2013, section 5.3.1, p. 1750; drawn as in Xi and Bretz, 2019, Fig. 5, pp. 5275-5276). Graph 1 (weight γ) is serial gatekeeping: Holm on H1 and H2, and the secondary pair H3, H4 is reached only once both primaries are rejected (the ε edges). Graph 2 (weight 1 − γ) is a single-step Bonferroni test on the primaries that passes a rejected primary\'s level to the secondaries at once. The entangled graph tests the primaries with truncated Holm (share γ kept in the pair, 1 − γ passed on) and the secondaries with Holm. γ = 1 is serial gatekeeping, and γ = 0 is Bonferroni on the primaries with parallel gatekeeping. The single-graph truncated Holm template in the picker is the same procedure for two primaries (Bretz et al., 2011, section 4.1). More primaries need this entangled form.',
        nodes: [['H1', 0, 0], ['H2', 300, 0], ['H3', 0, 220], ['H4', 300, 220]],
        groups: ['primary', 'primary', 'secondary', 'secondary'],
        c: ['γ', '1-γ'],
        comps: [
          { w: ['1/2', '1/2', '0', '0'], edges: [[0, 1, '1-ε'], [0, 2, 'ε/2'], [0, 3, 'ε/2'], [1, 0, '1-ε'], [1, 2, 'ε/2'], [1, 3, 'ε/2'], [2, 3, '1'], [3, 2, '1']] },
          { w: ['1/2', '1/2', '0', '0'], edges: [[0, 2, '1/2'], [0, 3, '1/2'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 3, '1'], [3, 2, '1']] }
        ]
      });
    }
  }
};
/* Truncated Holm for m hypotheses as an entangled graph (Maurer and Bretz, 2013, section 5.3.1, p. 1750): Holm with
   weight γ and single-step Bonferroni with weight 1 − γ. For m = 2 the single-graph template does the same. */
function entangledTruncatedHolm(m) {
  const pos = circlePositions(m);
  const holm = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) holm.push([i, j, m === 2 ? '1' : `1/${m - 1}`]);
  return entangledJSON({
    note: `Truncated Holm on ${m} hypotheses as an entangled graph (Maurer and Bretz, 2013, section 5.3.1, p. 1750; the procedure is from Dmitrienko, Tamhane and Wiens, 2008). Graph 1 is Bonferroni-Holm with weight γ, and graph 2 the single-step Bonferroni test (equal weights, no transitions) with weight 1 − γ. A rejected hypothesis passes on a share γ of its level and keeps 1 − γ unspent, so the procedure stops short of full Holm and the unspent part can be given to a later family. γ = 1 is Holm, and γ = 0 is Bonferroni. The paper notes that for two hypotheses a single graph suffices (Bretz et al., 2011).`,
    nodes: pos.map((p, i) => [`H${i + 1}`, p.x, p.y]),
    c: ['γ', '1-γ'],
    comps: [
      { w: Array.from({ length: m }, () => `1/${m}`), edges: holm },
      { w: Array.from({ length: m }, () => `1/${m}`), edges: [] }
    ]
  });
}
/* At least k of m primaries before one secondary (Maurer and Bretz, 2013, section 5.3.2, pp. 1750-1751, and Fig. 6,
   p. 1751; Guilbaud, 2018, Fig. 5(b), p. 230, for 2 of 3): one component per k-subset of the primaries, c = 1/C(m,k).
   In each component the subset is tested with Holm; its highest-index member sends ε to the secondary and the rest of
   that share to the lowest-index member, so the secondary is reached only once the whole subset is rejected; the other
   primaries are isolated with weight 0. Taken together (p. 1751, m = 4, k = 3): Holm on the primaries until three are
   rejected, the fourth at 3α/4, the secondary at α/4 if the fourth is retained and at α if it is rejected. */
function entangledKOfM(m, k, alpha) {
  if (!(m >= 2 && m <= 6 && k >= 1 && k < m)) throw new Error('At least k of m needs 2 to 6 primaries and k between 1 and m − 1.');
  const subsets = []; const rec = (start, cur) => { if (cur.length === k) { subsets.push(cur.slice()); return; } for (let i = start; i < m; i++) { cur.push(i); rec(i + 1, cur); cur.pop(); } }; rec(0, []);
  const nodes = Array.from({ length: m }, (_, i) => [`H${i + 1}`, i * 200, 0]).concat([[`H${m + 1}`, (m - 1) * 100, 230]]);
  const share = k > 1 ? `1/${k - 1}` : '1';
  const comps = subsets.map(J => {
    const w = Array(m + 1).fill('0'); J.forEach(i => { w[i] = `1/${k}`; });
    const edges = [], top = J[J.length - 1], low = J[0];
    for (const a of J) for (const b of J) { if (a === b) continue; edges.push(a === top && b === low && k > 1 ? [a, b, `${share}-ε`] : [a, b, share]); }
    edges.push(k > 1 ? [top, m, 'ε'] : [top, m, '1']);
    return { w, edges };
  });
  /* Levels once k primaries are rejected (checked against the engine for every m <= 6 and k, rejecting in index order, 28 October 2026; in other orders they hold up to terms in ε):
     H(m+1) at alpha/C(m,k); each remaining primary at (1 - 1/C(m,k)) alpha/(m - k); after r >= k rejections H(m+1)
     holds C(r,k)/C(m,k) of alpha. Maurer and Bretz (2013), p. 1751, give the 3 of 4 case: 3 alpha/4 and alpha/4. */
  const nC = subsets.length, gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const aFrac = (num, den) => { const g = gcd(num, den); num /= g; den /= g; return den === 1 ? (num === 1 ? 'α' : `${num}α`) : `${num === 1 ? '' : num}α/${den}`; };
  const pFrac = (num, den) => { const g = gcd(num, den); return den / g === 1 ? `${num / g}` : `${num / g}/${den / g}`; };
  const xt = k === 1 ? ' With k = 1 this is the k-out-of-n gatekeeping procedure of Xi and Tamhane (2014) with γ = 0.'
    : k === m - 1 ? ` With k = m − 1 this is the k-out-of-n gatekeeping procedure of Xi and Tamhane (2014) with γ = 1 − 2/m = ${pFrac(m - 2, m)}.`
    : ' It is not the k-out-of-n gatekeeping procedure of Xi and Tamhane (2014), whose secondary level rises in equal steps. Both control the familywise error rate.';
  /* for k > 1: the Rueger-based closed test of Maurer and Bretz (2013, p. 1750), with (k' of m') Rueger tests and
     k' = m' - (m - k), rejects the same hypotheses as Algorithm 1* of Guilbaud (2026, Fig. 1, p. 423), the sharper test of
     Hommel (1986, p. 331) (Remark 6, p. 424). Checked on 200,000 p-value sets, m 3 to 6, 2 <= k < m: no difference
     (23 November 2026). It rejects nothing unless p(k) <= 2 alpha / (m - k + 2) (step 0 of Fig. 1), and that bound is
     sharp. Algorithm 1 (Guilbaud, 2022; Mielke et al., 2021) is the other Rueger-based procedure: it rejects k hypotheses
     or none at first (p. 420). Both have the same chance of k rejections (p. 435), and Table 1 (p. 435) gives the gap to
     Holm (1.4.16). With fewer than k effects the template is usually more likely to reject a primary (p. 1751), but
     not always: for at least one rejection neither test dominates (Guilbaud, 2026, p. 424), and with no effects at
     correlation 0.99 the Rueger-based test rejects more often (Table 1, p. 435) (1.4.17) */
  const rg = k > 1 ? ' Maurer and Bretz (2013, p. 1750) also describe a Rüger-based closed test (Mielke et al., 2021; Guilbaud, 2022, 2026). It is not a graph. It reaches ' + k + ' rejections at least as often as this template, and for 3 of 4 up to about 4 percentage points more often at correlation 0.99 (Guilbaud, 2026, Table 1, p. 435). That test rejects nothing unless at least ' + k + ' p-values are at most ' + aFrac(2, m - k + 2) + ' (Guilbaud, 2026, Fig. 1, p. 423). So when fewer than ' + k + ' primaries have an effect, this template is usually more likely to reject at least one primary (Maurer and Bretz, 2013, p. 1751). With very high correlation and small or no effects, the Rüger-based test can reject at least one more often (Guilbaud, 2026, p. 424; Table 1, p. 435).' : '';
  return entangledJSON({
    alpha, nodes, groups: Array.from({ length: m }, () => 'primary').concat(['secondary']),
    note: `At least ${k} of ${m} primary hypotheses (H1 to H${m}) must be rejected before the secondary hypothesis H${m + 1} is tested (Maurer and Bretz, 2013, section 5.3.2, pp. 1750-1751, and Fig. 6; Guilbaud, 2018, Example 11 and Fig. 5(b), for 2 of 3). One component graph per set of ${k} primaries (${nC} in all, c = 1/${nC} each): Holm within the set, and only the last of the set to be rejected hands its level to H${m + 1} (the ε edge). The other primaries are isolated with weight 0. Taken together, ignoring terms in ε, this is Holm on the primaries until ${k === 1 ? 'one is' : `${k} are`} rejected. Then H${m + 1} is at α/C(${m}, ${k}) = ${aFrac(1, nC)} and each remaining primary at (1 − 1/C(${m}, ${k}))α/(${m} − ${k}) = ${aFrac(nC - 1, nC * (m - k))}. Each further primary rejection raises the level of H${m + 1}. After r rejections it is C(r, ${k})/C(${m}, ${k}) of α, so α once all ${m} are rejected.${xt}${rg}`,
    c: subsets.map(() => `1/${subsets.length}`),
    comps
  });
}
/* Builds a version 2 saved-file object from short lists: nodes [label, x, y], comps [{ w: [...], edges: [[from, to, weight, bend?]] }] */
function entangledJSON(spec) {
  const wt = v => (isExpr(v) ? { weight: '0', wexpr: v } : { weight: v });
  const comps = spec.comps.map(cs => ({
    nodes: spec.nodes.map((r, i) => Object.assign({ id: String(i) }, wt(cs.w[i]))),
    edges: cs.edges.map(r => Object.assign({ from: String(r[0]), to: String(r[1]), bend: r[3] == null ? null : r[3] }, isExpr(r[2]) ? { weight: '0', expr: r[2] } : { weight: r[2] }))
  }));
  const cw = spec.c.map(v => (isExpr(v) ? { c: '0', cexpr: v } : { c: v }));
  return {
    format: 'multiplicity-graph', version: 2, alpha: spec.alpha || 0.025, note: spec.note || '',
    nodes: spec.nodes.map((r, i) => Object.assign({ id: String(i), label: r[0], x: r[1], y: r[2], p: '', group: spec.groups ? spec.groups[i] : '' }, comps[0].nodes[i])),
    edges: comps[0].edges,
    ent: { c: cw.map(x => x.c), cexpr: cw.some(x => x.cexpr) ? cw.map(x => x.cexpr) : undefined, active: 0, comps }
  };
}
function entangledTemplateJSON(key) { return ENTANGLED_TEMPLATES[key].build(); }

/* ---------- Validation ---------- */
function validateGraph(G, fmt) {
  const out = [];
  const name = id => (G.nodes.find(n => n.id === id) || {}).label || '?';
  const list = ids => ids.map(name).join(', ');
  if (!G.nodes.length) return out;
  if (isEntangled(G)) {
    /* Each component must be a valid graph on its own (eq. 1, p. 1743); the component weights c_h lie in [0, 1]
       and sum to at most 1 (p. 1744). Messages are prefixed with the component; one-click fixes apply to the
       active component only, since the others are not on the canvas. */
    entSync(G);
    G.ent.comps.forEach((cs, k) => {
      for (const v of validateGraph(entViewGraph(G, k), fmt)) {
        v.text = `Graph ${k + 1}: ${v.text}`;
        if (k !== G.ent.active) v.fix = null;
        out.push(v);
      }
    });
    const c = G.ent.c;
    let cs = Q.ZERO;
    c.forEach((v, k) => { if (Q.cmp(v, Q.ZERO) < 0 || Q.cmp(v, Q.ONE) > 0) out.push({ level: 'error', text: `Component weight c${k + 1} is ${fmt(v)}. Component weights must be between 0 and 1.` }); cs = Q.add(cs, v); });
    if (Q.cmp(cs, Q.ONE) > 0) out.push({ level: 'error', text: `The component weights add up to ${fmt(cs)}, which is more than 1.` });
    else if (Q.cmp(cs, Q.ONE) < 0) out.push({ level: 'warn', text: `The component weights add up to ${fmt(cs)}, so the procedure does not use all of alpha. Valid, but not alpha-exhaustive.` });
    return out;
  }

  const badW = G.nodes.filter(n => Q.cmp(n.w, Q.ZERO) < 0 || Q.cmp(n.w, Q.ONE) > 0);
  for (const n of badW) out.push({ level: 'error', nodes: [n.id], fix: { act: 'clampW', id: n.id, label: 'Clamp to [0, 1]' }, text: `${n.label} has initial weight ${fmt(n.w)}. Weights must be between 0 and 1.` });

  let sum = Q.ZERO; for (const n of G.nodes) sum = Q.add(sum, n.w);
  if (Q.cmp(sum, Q.ONE) > 0 && !badW.length) out.push({ level: 'error', nodes: G.nodes.map(n => n.id), fix: { act: 'normW', label: 'Rescale so they sum to 1' }, text: `Initial weights add up to ${fmt(sum)}, which is more than 1.` });

  for (const e of G.edges) {
    if (Q.cmp(e.g, Q.ZERO) < 0 || Q.cmp(e.g, Q.ONE) > 0)
      out.push({ level: 'error', edges: [gKey(e.from, e.to)], fix: { act: 'clampE', key: gKey(e.from, e.to), label: 'Clamp to [0, 1]' }, text: `Transition ${name(e.from)} \u2192 ${name(e.to)} has weight ${fmt(e.g)}. Transition weights must be between 0 and 1.` });
  }
  for (const id of Object.keys(G.diag || {})) {
    const v = G.diag[id];
    if (v && !Q.isZero(v)) out.push({ level: 'error', nodes: [id], diag: id, fix: { act: 'zeroDiag', id, label: 'Set to 0' }, text: `Diagonal entry for ${name(id)} is ${fmt(v)}. A hypothesis cannot pass weight to itself, so it must be 0.` });
  }
  const under = [], leaves = [];
  for (const n of G.nodes) {
    let r = Q.ZERO;
    const outs = G.edges.filter(e => e.from === n.id);
    for (const e of outs) r = Q.add(r, e.g);
    if (Q.cmp(r, Q.ONE) > 0) out.push({ level: 'error', nodes: [n.id], rows: [n.id], fix: outs.every(e => Q.cmp(e.g, Q.ZERO) >= 0) ? { act: 'normRows', ids: [n.id], label: 'Rescale so they sum to 1' } : null, text: `Transitions out of ${n.label} add up to ${fmt(r)}, which is more than 1.` });
    else if (Q.cmp(r, Q.ONE) < 0) (outs.length ? under : leaves).push(n.id);
  }

  const labels = G.nodes.map(n => n.label.trim());
  const dup = [...new Set(labels.filter((l, i) => labels.indexOf(l) !== i))];
  if (dup.length) out.push({ level: 'warn', text: `More than one hypothesis is called ${dup.join(', ')}. Unique labels keep the exports unambiguous.` });

  if (Q.cmp(sum, Q.ONE) < 0) out.push({ level: 'warn', fix: { act: 'normW', label: Q.isZero(sum) ? 'Share equally' : 'Scale up to 1' }, text: `Initial weights add up to ${fmt(sum)}, so the procedure does not use all of alpha. Valid, but not alpha-exhaustive.` });
  if (under.length) out.push({ level: 'warn', nodes: under, fix: { act: 'normRows', ids: under, label: 'Scale up to 1' }, text: `Transitions out of ${list(under)} add up to less than 1, so ${under.length > 1 ? 'their' : 'its'} level is not fully passed on after rejection. Valid, but not alpha-exhaustive.` });
  if (leaves.length) out.push({ level: 'warn', nodes: leaves, text: `${list(leaves)} ${leaves.length > 1 ? 'have' : 'has'} no outgoing transitions, so ${leaves.length > 1 ? 'their' : 'its'} level is lost whenever ${leaves.length > 1 ? 'one of them' : 'it'} is rejected while other hypotheses are still open. Harmless only for the last hypothesis of a fixed sequence; otherwise add a transition (compare the fallback and improved fallback templates).` });
  return out;
}
/* Alpha-exhaustive: every intersection hypothesis has weights summing to 1 (Xi et al., 2017; Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753, eq. 3).
   Checked on the generated closure for m <= 12; for larger graphs falls back to the row-sum rule, which can
   overstate it when two hypotheses exchange their whole level (g_lj g_jl = 1). Returns true, false or null (unknown). */
function isAlphaExhaustive(G) {
  const m = G.nodes.length;
  if (!m) return null;
  if (isEntangled(G)) {
    /* The convex combination is exhaustive exactly when the component weights sum to 1 and every component
       with positive weight is exhaustive (Maurer and Bretz, 2013, p. 1745). */
    let cs = Q.ZERO; for (const v of G.ent.c) cs = Q.add(cs, v);
    if (!Q.eq(cs, Q.ONE)) return false;
    let unknown = false;
    for (let k = 0; k < G.ent.comps.length; k++) {
      if (Q.isZero(G.ent.c[k])) continue;
      const r = isAlphaExhaustive(entViewGraph(G, k));
      if (r === false) return false;
      if (r === null) unknown = true;
    }
    return unknown ? null : true;
  }
  let sum = Q.ZERO; for (const n of G.nodes) sum = Q.add(sum, n.w);
  if (!Q.eq(sum, Q.ONE)) return false;
  if (m > 12) {
    for (const n of G.nodes) { let r = Q.ZERO; for (const e of G.edges) if (e.from === n.id) r = Q.add(r, e.g); if (!Q.eq(r, Q.ONE)) return false; }
    return null;
  }
  const fg = floatGraph(G), W = closureWeights(fg), full = (1 << m) - 1;
  for (let mask = 1; mask <= full; mask++) {
    let s = 0; for (let i = 0; i < m; i++) if (mask & (1 << i)) s += W[mask * m + i];
    if (Math.abs(s - 1) > 1e-9) return false;
  }
  return true;
}

/* ---------- Parsing R-style and plain input ---------- */
/* Quoted text in R code (1.4.28). R reads "...", '...' and `...` as text, and inside them a backslash keeps the next
   character, so a name may hold brackets, commas, # or an escaped quote: c("Quality of life (EORTC", "OS") and
   c("a\"b") are two names and one. maskQuotes() gives s with every character of quoted text, the quotes included, as
   '_', and the same length, so a bracket, comma or # found in the mask is one in the code, at the same place. open: the
   quote still open at the end, if any. Up to 1.4.27 brackets were counted inside quotes: "Quality of life (EORTC" gave
   "Unbalanced brackets", "QoL)" ended the list there, and an escaped quote ran on into the next name. */
function maskQuotes(s) {
  let out = '', q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { out += '_'; if (c === '\\' && i + 1 < s.length) { out += '_'; i++; } else if (c === q) q = null; }
    else if (c === '"' || c === "'" || c === '`') { q = c; out += '_'; }
    else out += c;
  }
  return { text: out, open: q };
}
/* A name as R writes it before "=": quoted (with escapes) or bare */
const R_NAME = '"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`|[A-Za-z_.][\\w.]*';
/* Assignments as R writes them (1.4.31). On the left: a plain, quoted or backtick name, then <-, <<- or =; the = form only
   when c(), matrix(), rbind() or cbind() follows, such as w = c(1, 0), so named values such as H1 = 1/2, H2 = 1/2 and a
   label such as Primary=OS(ITT) are read as before. On the right (after a closing bracket, in textAfterCall): -> or ->> and
   a plain, quoted or backtick name, alone or in a chain such as -> w -> v. In R all of these put the values into the name.
   Up to 1.4.30 only name <- ... was read on the left, and only -> or ->> with a plain name on the right: w = c(1, 0),
   w <<- c(1, 0) and "w" <- c(1, 0) said "Could not read" in the Weights, Transition matrix and p-values boxes, and in the
   Names box gave extra names (nm, =) and so a wrong count, or wrong names when the count happened to fit; c(1, 0) -> "w"
   stopped. A right assignment to part of something, such as -> names(w), -> w[1:2] or -> x$w, still stops with a message:
   there the values become the names of w, or go into part of w or x, so they are not the weights themselves. */
const R_ASSIGN_LEFT = new RegExp('^(' + R_NAME + ')\\s*(?:<<-|<-|=(?=\\s*(?:c|matrix|rbind|cbind)\\s*\\())\\s*', 'i');
const R_ASSIGN_RIGHT = new RegExp('^(?:->>?\\s*(?:' + R_NAME + ')\\s*)+$');
function stripAssign(s) { return s.trim().replace(R_ASSIGN_LEFT, '').replace(/;\s*$/, '').trim(); }
/* Code after the closing bracket (1.4.30). For a whole statement, up to a line break, a ; or a # outside quoted text, as R
   ends a top-level statement or starts a comment there. For an argument of another call (all), everything after the
   bracket, since R reads on across line breaks until the enclosing call closes: matrix(c(0, 1, 1, 0) followed by / 2 on
   the next line is c(0, 1, 1, 0) / 2. A right assignment such as -> w (R_ASSIGN_RIGHT) and a comma at the end of a row, as in
   graphicalMCP's examples with one c(...) row per line, do not change the values, so they are left out, and so are
   zero-width characters. Up to 1.4.29 this text was dropped with no message, so w <- c(1, 0)/2 read as 1 and 0 */
function textAfterCall(s, mask, from, all) {
  let end = from;
  if (all) end = s.length;
  else while (end < s.length && mask[end] !== '\n' && mask[end] !== ';' && mask[end] !== '#') end++;
  const rest = s.slice(from, end).replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim();
  return rest === ',' || R_ASSIGN_RIGHT.test(rest) ? '' : rest;
}
function callInner(s, names, all = false) {
  const re = new RegExp('^(' + names.join('|') + ')\\s*\\(', 'i');
  const m = re.exec(s);
  if (!m) return null;
  const k = maskQuotes(s);
  let depth = 0;
  for (let i = m[0].length - 1; i < s.length; i++) {
    if (k.text[i] === '(') depth++;
    else if (k.text[i] === ')') {
      depth--;
      if (depth > 0) continue;
      const after = textAfterCall(s, k.text, i + 1, all);
      if (after) {
        const e = new Error(`The text "${after.length > 30 ? after.slice(0, 30) + '…' : after}" after ${m[1]}(...) cannot be read. Write the values out in full inside the brackets.`);
        e.afterCall = true;
        throw e;
      }
      return { fn: m[1].toLowerCase(), inner: s.slice(m[0].length, i) };
    }
  }
  throw new Error(k.open ? `A quote ${k.open} is not closed after ${m[1]}(.` : `Unbalanced brackets after ${m[1]}(.`);
}
function splitArgs(s) {
  const k = maskQuotes(s).text, out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if (k[i] === '(') depth++;
    else if (k[i] === ')') depth--;
    else if (k[i] === ',' && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  const rest = s.slice(start);
  if (rest.trim() !== '' || out.length) out.push(rest);
  return out.map(x => x.trim()).filter(x => x !== '');
}
/* A quoted name loses its quotes, and \", \', \` and \\ inside become ", ', ` and \ (1.4.28). Anything else as up to 1.4.27 */
const unquote = s => {
  const t = s.trim(), m = /^(["'`])([\s\S]*)\1$/.exec(t);
  return m && t.length >= 2 ? m[2].replace(/\\(["'`\\])/g, '$1') : t.replace(/^["'`]|["'`]$/g, '');
};
/* R comments (1.4.29): a # outside quoted text starts a comment, to the end of its line, as in R; the line break stays.
   From 1.4.28 "Entangled graph from gMCP code" read comments this way (the loop was in parseEntangledR). */
function stripRComments(text) {
  const raw = String(text);
  let out = '';
  for (let i = 0, q = null; i < raw.length; i++) {
    const c = raw[i];
    if (q) { out += c; if (c === '\\' && i + 1 < raw.length) out += raw[++i]; else if (c === q) q = null; }
    else if (c === '#') { while (i + 1 < raw.length && raw[i + 1] !== '\n') i++; }
    else { if (c === '"' || c === "'" || c === '`') q = c; out += c; }
  }
  return out;
}
/* The text of an import box (Names, Weights, Transition matrix) with its comments left out, when what is left is an R
   call to one of fns, with or without an assignment such as "x <-" in front (stripAssign); otherwise the text as it is, so a plain list such as H#1, H#2 reads
   as before (1.4.29). Up to 1.4.28 these boxes did not read comments: c("H1", # primary, a line break, then "H2") gave a
   second name '# primary "H2' with no message, and a comment in the weights or the matrix gave "Could not read". The
   p-values box keeps its own reading. */
function importText(src, fns) {
  const t = stripRComments(src);
  return new RegExp('^(' + fns.join('|') + ')\\s*\\(', 'i').test(stripAssign(t)) ? t : src;
}
const IMPORT_W = ['c'], IMPORT_G = ['matrix', 'rbind', 'cbind', 'c'], IMPORT_NAMES = ['c'];
/* The three boxes as doImport reads them (1.4.29). When comments were left out and the code then cannot be read, the
   message says why, since c(H#1, H#2) read as two names up to 1.4.28 and now stops at the first # */
const IMPORT_HINT = ' A # outside quotes starts a comment, as in R. Put a name holding # in quotes, such as "H#1".';
function importRead(src, fns, parse) {
  const t = importText(src, fns);
  /* not for code after a closing bracket (1.4.30): the message says what was not read */
  try { return parse(t); } catch (e) { if (t !== src && !e.afterCall) e.message += IMPORT_HINT; throw e; }
}
/* A line break inside a quoted name, with the white space round it, becomes one space: the Names box keeps line breaks
   from 1.4.29, and a label holding one broke the comment lines of the R exports. From 1.4.30 also for named weights in
   the Weights box and for the names in the gMCP box (parseEntangledR); up to 1.4.29 the line break reached the label */
const oneLineName = n => (typeof n === 'string' ? n.replace(/\s*[\r\n]+\s*/g, ' ') : n);
/* Labels read from a saved file, a share link or the exchange format are one line too (1.4.32): each line break, with the
   white space round it, becomes one space, as above, and so do the rarer line breaks (U+2028, U+2029, U+0085, vertical tab,
   form feed). Up to 1.4.31 a line break there reached the R comment lines that hold labels (the graphicalMCP export of a
   parametric test, the Power tab's R code), and the rest of the label became R code. */
const oneLineLabel = s => s.replace(/\s*[\r\n\v\f\u0085\u2028\u2029]+\s*/g, ' ');
function importWeights(src) { const r = importRead(src, IMPORT_W, parseVector); if (r.names) r.names = r.names.map(oneLineName); return r; }
function importMatrix(src, m) { return importRead(src, IMPORT_G, t => parseMatrix(t, m)); }
function importNames(src) { return importRead(src, IMPORT_NAMES, parseNames).map(oneLineName); }
/* A plain list, with no c(), in the Weights and p-values boxes and in each plain row of the Transition matrix box (1.4.31).
   A line break separates values only outside quoted text, so a name in quotes may run over two lines (importWeights then
   makes the break one space). Text with no comma outside quotes but with = outside quotes is split at white space, as up to
   1.4.30, when every piece then reads as a value (H1=1/2 H2=1/2); otherwise it is one named value a line, or between ;
   (H1 = 1/2 on one line and H2 = 1/2 on the next). Up to 1.4.30, text holding a comma had every line break made a comma,
   inside quotes too, so "Overall<line break>survival" = 0.5, B = 0.5 named the first weight "Overall,survival"; text with
   no comma was split at white space only, so H1 = 1/2<line break>H2 = 1/2 said "Could not read "H1" as a number". Text
   with no quotes and no =, text that reads when split at white space, and text with a quote left open are read as before. */
function plainTokens(s) {
  const mq = maskQuotes(s), k = mq.text;
  if (mq.open) return /,/.test(s) ? splitArgs(s.replace(/\n/g, ',')) : s.split(/[\s;]+/).filter(Boolean);
  if (/,/.test(k)) { let t = ''; for (let i = 0; i < s.length; i++) t += k[i] === '\n' ? ',' : s[i]; return splitArgs(t); }
  if (/=/.test(k)) {
    const ws = s.split(/[\s;]+/).filter(Boolean);
    if (ws.every(t => { const m = new RegExp('^(' + R_NAME + ')\\s*=\\s*(.+)$').exec(t); return Q.parse(m ? m[2] : t); })) return ws;
    const out = []; let from = 0;
    for (let i = 0; i <= s.length; i++) if (i === s.length || k[i] === '\n' || k[i] === ';') { out.push(s.slice(from, i).trim()); from = i + 1; }
    return out.filter(Boolean);
  }
  return s.split(/[\s;]+/).filter(Boolean);
}
function parseVector(src, all = false) {
  let s = stripAssign(src);
  const call = callInner(s, ['c'], all);
  let tokens;
  if (call) tokens = splitArgs(call.inner);
  else tokens = plainTokens(s);
  const values = [], names = [];
  for (const t of tokens) {
    let v = t, nm = null;
    const m = new RegExp('^(' + R_NAME + ')\\s*=\\s*(.+)$').exec(t);
    if (m) { nm = unquote(m[1]); v = m[2]; }
    const q = Q.parse(v);
    if (!q) throw new Error(`Could not read "${t}" as a number. Use decimals such as 0.25 or fractions such as 1/3.`);
    values.push(q); names.push(nm);
  }
  return { values, names: names.some(Boolean) ? names : null };
}
function parseNames(src) {
  let s = stripAssign(src);
  const call = callInner(s, ['c']);
  const tokens = call ? splitArgs(call.inner) : s.split(/[,\s;]+/).filter(Boolean);
  return tokens.map(unquote);
}
function parseMatrix(src, m) {
  let s = stripAssign(src);
  const notes = [];
  const call = callInner(s, ['matrix', 'rbind', 'cbind']);
  let rows;
  if (call && call.fn === 'matrix') {
    const args = splitArgs(call.inner);
    let data = null, nrow = null, ncol = null, byrow = false, pos = 0;
    for (const a of args) {
      const nm = /^(\w+)\s*=\s*([\s\S]+)$/.exec(a);
      const key = nm ? nm[1].toLowerCase() : ['data', 'nrow', 'ncol', 'byrow'][pos++];
      const val = nm ? nm[2] : a;
      if (key === 'data') data = parseVector(val, true).values;
      else if (key === 'nrow') nrow = parseInt(val, 10);
      else if (key === 'ncol') ncol = parseInt(val, 10);
      else if (key === 'byrow') byrow = /^(T|TRUE)$/i.test(val.trim());
    }
    if (!data) throw new Error('matrix() needs its values, for example matrix(c(0, 1, 1, 0), nrow = 2).');
    const len = data.length;
    if (!nrow && !ncol) { nrow = m; ncol = Math.round(len / m); }
    else if (!nrow) nrow = Math.round(len / ncol);
    else if (!ncol) ncol = Math.round(len / nrow);
    if (len === 1) data = Array(nrow * ncol).fill(data[0]);
    if (data.length !== nrow * ncol) throw new Error(`matrix() has ${data.length} values, which does not fill ${nrow} \u00d7 ${ncol}.`);
    rows = [];
    for (let i = 0; i < nrow; i++) {
      rows.push([]);
      for (let j = 0; j < ncol; j++) rows[i].push(byrow ? data[i * ncol + j] : data[j * nrow + i]);
    }
    if (!byrow) notes.push('Read column by column, as R does when byrow = TRUE is not given.');
  } else if (call) {
    const vecs = splitArgs(call.inner).map(a => parseVector(a.replace(/^\w+\s*=\s*/, ''), true).values);
    if (call.fn === 'rbind') rows = vecs;
    else rows = vecs[0].map((_, i) => vecs.map(v => v[i]));
  } else {
    const lines = s.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const lineVals = lines.map(l => parseVector(l.replace(/^c\(/, 'c(')).values);
    if (lineVals.length === 1) {
      const v = lineVals[0];
      if (v.length !== m * m) throw new Error(`Found ${v.length} values on one line; a ${m} \u00d7 ${m} matrix needs ${m * m}. Put one row per line or give exactly ${m * m} values.`);
      rows = []; for (let i = 0; i < m; i++) rows.push(v.slice(i * m, i * m + m));
      notes.push('Read row by row.');
    } else rows = lineVals;
  }
  if (rows.some(r => r.length !== rows.length)) throw new Error('The transition matrix must be square, with one row and one column per hypothesis.');
  if (rows.length !== m) throw new Error(`The weights describe ${m} hypotheses but the matrix is ${rows.length} \u00d7 ${rows.length}.`);
  return { rows, notes };
}

/* ---------- gMCP code for entangled graphs ----------
   Reads a script such as
     m1 <- rbind(H1 = c(0, 0, 1, 0, 0), H2 = c(0, 0, 1, 0, 0), H3 = c(0, 0, 0, "1-\\epsilon", "\\epsilon"), ...)
     graph1 <- new("graphMCP", m = m1, weights = c(1, 0, 0, 0, 0))
     ...
     graph <- new("entangledMCP", subgraphs = list(graph1, graph2), weights = c(0.5, 0.5))
   Values may be numbers, fractions or gMCP's quoted expressions ("1-\\epsilon"). Variables are resolved from
   earlier assignments. Returns { m, names, c: [string], comps: [{ w: [string], rows: [[string]] }] } or throws. */
function parseEntangledR(text) {
  /* a # outside quoted text starts a comment, to the end of its line (1.4.28: a # inside quotes is part of a name) */
  const src = stripRComments(String(text).replace(/\r/g, ''));
  /* statements: top-level, split at newlines or semicolons when brackets are balanced, outside quoted text */
  const k = maskQuotes(src).text, stmts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = k[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    if (ch === ')' || ch === ']' || ch === '}') depth--;
    if ((ch === '\n' || ch === ';') && depth <= 0) { const t = src.slice(start, i).trim(); if (t) stmts.push(t); start = i + 1; depth = 0; }
  }
  { const t = src.slice(start).trim(); if (t) stmts.push(t); }
  const vars = new Map();
  let result = null;
  const value = tok => {
    const t = tok.trim();
    const q = Q.parse(unquote(t));
    if (q) return Q.exact(q);
    /* a quoted expression must be one that can be read (1.4.33), as it is dropped when the graph is built */
    if (/^["']/.test(t)) { const x = normaliseExpr(unquote(t).replace(/\\\\/g, '').replace(/\\/g, '')); if (readableExpr(x, {})) return x; }
    throw new Error(`Could not read "${t}" as a weight. Numbers, fractions and quoted expressions such as "1-\\\\epsilon" are understood.`);
  };
  const resolve = expr => {
    let e = expr.trim();
    /* a backtick name, such as `m 1`, is a name in R too (1.4.31) */
    if (/^`(?:[^`\\]|\\.)*`$/.test(e)) e = unquote(e);
    else if (!/^[A-Za-z_.][\w.]*$/.test(e)) return evalR(e);
    if (!vars.has(e)) throw new Error(`"${e}" is used before it is defined.`);
    const v = vars.get(e);
    if (v.kind === 'skip') throw new Error(`"${e}" comes from ${v.fn}(), which this box does not read.`);
    return v;
  };
  const vecOf = call => { const toks = splitArgs(call.inner); const names = [], values = []; for (const t of toks) { const m = new RegExp('^(' + R_NAME + ')\\s*=\\s*([\\s\\S]+)$').exec(t); names.push(m ? unquote(m[1]) : null); values.push(value(m ? m[2] : t)); } return { kind: 'vec', values, names: names.some(Boolean) ? names : null }; };
  const evalR = e => {
    let call;
    if ((call = callInner(e, ['c'], true))) return vecOf(call);
    if ((call = callInner(e, ['rbind'], true))) {
      const rows = [], names = [];
      for (const a of splitArgs(call.inner)) { const m = new RegExp('^(' + R_NAME + ')\\s*=\\s*([\\s\\S]+)$').exec(a); names.push(m ? unquote(m[1]) : null); const v = resolve(m ? m[2] : a); if (v.kind !== 'vec') throw new Error('rbind() needs vectors.'); rows.push(v.values); }
      return { kind: 'mat', rows, names: names.some(Boolean) ? names : null };
    }
    if ((call = callInner(e, ['matrix'], true))) {
      const args = splitArgs(call.inner); let data = null, nrow = null, ncol = null, byrow = false, pos = 0;
      for (const a of args) { const nm = /^(\w+)\s*=\s*([\s\S]+)$/.exec(a); const key = nm ? nm[1].toLowerCase() : ['data', 'nrow', 'ncol', 'byrow'][pos++]; const val = nm ? nm[2] : a; if (key === 'data') data = resolve(val).values; else if (key === 'nrow') nrow = parseInt(val, 10); else if (key === 'ncol') ncol = parseInt(val, 10); else if (key === 'byrow') byrow = /^(T|TRUE)$/i.test(val.trim()); }
      if (!data) throw new Error('matrix() needs its values.');
      if (!nrow && !ncol) nrow = ncol = Math.round(Math.sqrt(data.length)); else if (!nrow) nrow = Math.round(data.length / ncol); else if (!ncol) ncol = Math.round(data.length / nrow);
      if (data.length !== nrow * ncol) throw new Error(`matrix() has ${data.length} values, which does not fill ${nrow} × ${ncol}.`);
      const rows = []; for (let i = 0; i < nrow; i++) { rows.push([]); for (let j = 0; j < ncol; j++) rows[i].push(byrow ? data[i * ncol + j] : data[j * nrow + i]); }
      return { kind: 'mat', rows, names: null };
    }
    if ((call = callInner(e, ['list'], true))) return { kind: 'list', items: splitArgs(call.inner).map(resolve) };
    /* matrix2graph(m, weights) (1.4.29), as the app's own gMCP export writes each component. As in gMCP 0.8-17 (reference
       manual, matrix2graph): weights default to 1/m each; the names are the row names, else the column names, else H1,
       H2, ...; the weights' names are not used */
    if ((call = callInner(e, ['matrix2graph'], true))) {
      /* arguments matched as R matches them: an exact name, then a unique start of one (w = for weights), then by position;
         any other name, or a third argument, stops with a message, as R does */
      const formals = ['m', 'weights'], named = {}, loose = [];
      for (const a of splitArgs(call.inner)) {
        const nm = /^([A-Za-z_.][\w.]*)\s*=(?!=)\s*([\s\S]+)$/.exec(a);
        if (!nm) { loose.push(a); continue; }
        const hits = formals.includes(nm[1]) ? [nm[1]] : formals.filter(f => f.startsWith(nm[1]));
        if (hits.length !== 1) throw new Error(`matrix2graph() has no argument "${nm[1]}": it takes m and weights.`);
        if (named[hits[0]] != null) throw new Error(`matrix2graph() is given ${hits[0]} twice.`);
        named[hits[0]] = nm[2];
      }
      for (const a of loose) { const f = formals.find(x => named[x] == null); if (!f) throw new Error('matrix2graph() takes two arguments, m and weights.'); named[f] = a; }
      if (named.m == null) throw new Error('matrix2graph() needs the transition matrix.');
      const m = resolve(named.m);
      if (m.kind !== 'mat') throw new Error('In matrix2graph(), the first argument must be a matrix.');
      const n = m.rows.length;
      const w = named.weights != null ? resolve(named.weights) : { kind: 'vec', values: m.rows.map(() => Q.exact(Q.make(1n, BigInt(n)))) };
      if (w.kind !== 'vec') throw new Error('In matrix2graph(), weights must be a vector.');
      return { kind: 'graph', rows: m.rows, w: w.values, names: m.names || m.colnames || null };
    }
    if ((call = callInner(e, ['new'], true))) {
      const args = splitArgs(call.inner); const cls = unquote(args[0] || ''); const named = {}; let pos = 0;
      const order = cls === 'graphMCP' ? ['m', 'weights'] : ['subgraphs', 'weights'];
      for (const a of args.slice(1)) { const nm = /^(\w+)\s*=\s*([\s\S]+)$/.exec(a); named[nm ? nm[1] : order[pos++]] = nm ? nm[2] : a; }
      if (cls === 'graphMCP') {
        if (named.m == null || named.weights == null) throw new Error('new("graphMCP") needs m (the transition matrix) and weights.');
        const m = resolve(named.m), w = resolve(named.weights);
        if (m.kind !== 'mat' || w.kind !== 'vec') throw new Error('In new("graphMCP"), m must be a matrix and weights a vector.');
        return { kind: 'graph', rows: m.rows, w: w.values, names: m.names || w.names };
      }
      if (cls === 'entangledMCP') {
        if (named.subgraphs == null) throw new Error('new("entangledMCP") needs subgraphs = list(...).');
        const l = resolve(named.subgraphs); if (l.kind !== 'list' || !l.items.length || l.items.some(x => x.kind !== 'graph')) throw new Error('subgraphs must be a list of graphMCP objects.');
        const c = named.weights != null ? resolve(named.weights) : { kind: 'vec', values: l.items.map(() => Q.exact(Q.make(1n, BigInt(l.items.length)))) };
        if (c.kind !== 'vec' || c.values.length !== l.items.length) throw new Error('weights of the entangledMCP must give one number per subgraph.');
        return { kind: 'ent', comps: l.items, c: c.values };
      }
      throw new Error(`new("${cls}") is not understood; only graphMCP and entangledMCP are.`);
    }
    throw new Error(`Could not read "${e.slice(0, 40)}${e.length > 40 ? '…' : ''}".`);
  };
  /* A statement that is one call and nothing else, such as generateWeights(graph): its function's name, or null (1.4.29) */
  const bareCall = st => {
    const m = /^([A-Za-z_.][\w.]*)\s*\(/.exec(st);
    if (!m) return null;
    const k = maskQuotes(st).text;
    let depth = 0;
    for (let i = m[0].length - 1; i < st.length; i++) {
      if (k[i] === '(') depth++;
      else if (k[i] === ')') { depth--; if (depth === 0) return st.slice(i + 1).trim() === '' ? m[1] : null; }
    }
    return null;
  };
  const READ = ['c', 'rbind', 'matrix', 'list', 'new', 'matrix2graph'];
  /* rownames(x) <- c(...) and colnames(x) <- c(...), on their own or chained (1.4.29): the app's own gMCP export names each
     matrix so. Up to 1.4.28 these lines stopped the import with "Could not read" */
  const DIMNAMES = /^((?:(?:rownames|colnames)\s*\(\s*[A-Za-z_.][\w.]*\s*\)\s*(?:<-|=)\s*)+)([\s\S]+)$/;
  /* An assignment (1.4.31): a plain, quoted or backtick name, then <-, <<- or =, on the left; or -> or ->> and one name or a
     chain of them, on the right, after the value, as in rbind(...) -> m1 or c(0.5, 0.5) -> w -> v; or both, as in
     w <- c(1, 0) -> v. Gives the names, without their quotes, and the value's code; null for any other statement. The value
     is kept under every name, as R keeps it. Up to 1.4.30 only a plain name with <- or = was read: w <<- c(...) stopped with
     "Could not read"; a right assignment was read but not kept, so after c(0, 1) -> v a later weights = v said "v" is used
     before it is defined, and if v had been set before, the old v was used with no message. From 1.4.31 a right assignment
     follows the same rules as a left one, so new(...) -> graph followed by graph <- substituteEps(graph, ...) stops with a
     message, as it already did when the first line was graph <- new(...). */
  const LEFT = new RegExp('^(' + R_NAME + ')\\s*(?:<<-|<-|=)\\s*([\\s\\S]+)$');
  const right = st => {
    const k = maskQuotes(st).text;
    let depth = 0;
    for (let i = 0; i < st.length - 1; i++) {
      if ('([{'.includes(k[i])) depth++;
      else if (')]}'.includes(k[i])) depth--;
      else if (depth === 0 && k[i] === '-' && k[i + 1] === '>') {
        const rhs = st.slice(0, i).trim(), tail = st.slice(i).replace(/[​-‍⁠﻿]/g, '').trim();
        if (!rhs || !R_ASSIGN_RIGHT.test(tail)) return null;
        return { names: [...tail.matchAll(new RegExp('->>?\\s*(' + R_NAME + ')', 'g'))].map(x => unquote(x[1])), rhs };
      }
    }
    return null;
  };
  const assignment = st => {
    const l = LEFT.exec(st);
    const r = right(l ? l[2].trim() : st);
    if (!l) return r;
    return r ? { names: [unquote(l[1]), ...r.names], rhs: r.rhs } : { names: [unquote(l[1])], rhs: l[2].trim() };
  };
  for (const st of stmts) {
    const dn = DIMNAMES.exec(st);
    if (dn) {
      const rhs = dn[2].trim(), call = callInner(rhs, ['c'], true);
      if (!call && rhs !== 'NULL') throw new Error('rownames() and colnames() are read when the names are written out, as c("H1", "H2").');
      /* c(a = "H1", b = "H2") gives the names H1 and H2, as in R */
      const names = call ? splitArgs(call.inner).map(t => { const nm = new RegExp('^(' + R_NAME + ')\\s*=\\s*([\\s\\S]+)$').exec(t); return unquote(nm ? nm[2] : t); }) : null;
      for (const [, fn, x] of dn[1].matchAll(/(rownames|colnames)\s*\(\s*([A-Za-z_.][\w.]*)\s*\)/g)) {
        const v = resolve(x);
        if (v.kind !== 'mat') throw new Error(`${fn}(${x}) needs ${x} to be a matrix.`);
        const len = fn === 'rownames' ? v.rows.length : (v.rows[0] || []).length;
        if (names && names.length !== len) throw new Error(`${fn}(${x}) gives ${names.length} names for ${len} ${fn === 'rownames' ? 'rows' : 'columns'}.`);
        vars.set(x, Object.assign({}, v, fn === 'rownames' ? { names } : { colnames: names }));
      }
      continue;
    }
    const a = assignment(st);
    if (a) {
      /* a value from a function this box does not read is kept as such, and named if it is used (1.4.29) */
      const fn = bareCall(a.rhs);
      if (fn && !READ.includes(fn.toLowerCase())) {
        /* such a line may change the entangled graph itself, as graph <- substituteEps(graph, eps = 0.1) does */
        for (const x of a.names) {
          if (vars.has(x) && vars.get(x).kind === 'ent') throw new Error(`"${x}" is changed by ${fn}(), which this box does not read.`);
          vars.set(x, { kind: 'skip', fn });
        }
        continue;
      }
      const v = evalR(a.rhs); for (const x of a.names) vars.set(x, v); if (v.kind === 'ent') result = v;
    }
    else if (/^(library|require|print|plot|gMCP|graphGUI)\b/.test(st) || /^[A-Za-z_.][\w.]*$/.test(st)) continue;
    /* a call that only shows something, such as generateWeights(graph) or max(abs(...)) in the app's own export (1.4.29) */
    else if (bareCall(st) && !READ.includes(bareCall(st).toLowerCase())) continue;
    else { const v = evalR(st); if (v.kind === 'ent') result = v; }
  }
  if (!result) { const ents = [...vars.values()].filter(v => v.kind === 'ent'); if (ents.length) result = ents[ents.length - 1]; }
  if (!result) throw new Error('No new("entangledMCP", subgraphs = list(...), weights = c(...)) found in the code.');
  const m = result.comps[0].w.length;
  for (const g of result.comps) {
    if (g.w.length !== m) throw new Error('Every component must have the same number of hypotheses.');
    if (g.rows.length !== m || g.rows.some(r => r.length !== m)) throw new Error(`Each transition matrix must be ${m} × ${m}.`);
  }
  if (m > 40) throw new Error('That is more than 40 hypotheses. This tool is built for smaller graphs.');
  const names = (result.comps.map(g => g.names).find(Boolean) || Array.from({ length: m }, (_, i) => 'H' + (i + 1))).map(oneLineName);
  return { m, names, c: result.c, comps: result.comps.map(g => ({ w: g.w, rows: g.rows })) };
}

/* ---------- Node colours ---------- */
function validColor(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : ''; }
/* Dark text on light fills, white text on dark fills (WCAG relative luminance) */
function textOnColor(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  const L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#1b1f23' : '#ffffff';
}

/* ---------- Room for wide hypotheses (1.4.25) ---------- */
/* Arrange and the imports keep their gap as the least distance between centres, and widen it only where two hypotheses
   would come closer than ROOM_CLEAR px edge to edge (enough for an arrow and its weight). So a graph whose hypotheses fit
   is laid out as up to 1.4.24, when the gap did not depend on how wide the hypotheses were and wide ones overlapped. A
   hypothesis's extent: its half-width (a description under a circle counts) and how far it reaches above and below its
   centre. Rows stay the 1.4.24 distance apart, unless that leaves less than ROOM_CLEAR between them (1.4.28). */
const ROOM_CLEAR = 40;
function nodeExtent(n, Gx) { const k = nodeLook(n, Gx); return { hw: Math.max(k.rx, k.descW / 2), up: k.ry, down: k.ry + k.descH }; }
/* One step between centres for every row, so rows and columns stay even: the gap, or the widest pair of neighbours in a
   row plus the clear space. A widened step is a whole number of pixels with 1 px more, as the places are rounded */
function rowStep(rows, ext, gap) {
  let s = gap;
  for (const row of rows) for (let k = 1; k < row.length; k++) s = Math.max(s, ext[row[k - 1]].hw + ext[row[k]].hw + ROOM_CLEAR);
  return s > gap ? Math.ceil(s) + 1 : gap;
}
/* One step down between rows, so the rows stay even (1.4.28): 0.85 of the gap, as up to 1.4.27, or the deepest pair of
   neighbouring rows plus the clear space. A pair's depth: the furthest any hypothesis in the upper row reaches below its
   centre (a description under a circle counts) and the furthest any in the lower row reaches above its centre. Up to
   1.4.27 the step was always 0.85 of the gap, and two-line descriptions under circles came 37 px from the next row at
   Compact. A widened step is a whole number of pixels with 1 px more, as in rowStep */
function rowStepDown(rows, ext, vgap) {
  let s = vgap;
  for (let r = 1; r < rows.length; r++) s = Math.max(s, Math.max(...rows[r - 1].map(i => ext[i].down)) + Math.max(...rows[r].map(i => ext[i].up)) + ROOM_CLEAR);
  return s > vgap ? Math.ceil(s) + 1 : vgap;
}
/* The least radius, from r0 up, at which every two hypotheses on a circle (unit: their places on the unit circle) are the
   clear space apart across or down, that is, their bounding boxes do not come closer than ROOM_CLEAR */
function circleRadius(unit, ext, r0) {
  let r = r0;
  for (let i = 0; i < unit.length; i++) for (let j = i + 1; j < unit.length; j++) {
    const dx = Math.abs(unit[i].x - unit[j].x), dy = Math.abs(unit[i].y - unit[j].y);
    const [a, b] = unit[i].y <= unit[j].y ? [i, j] : [j, i];
    const needX = ext[i].hw + ext[j].hw + ROOM_CLEAR, needY = ext[a].down + ext[b].up + ROOM_CLEAR;
    r = Math.max(r, Math.min(dx > 1e-9 ? needX / dx : Infinity, dy > 1e-9 ? needY / dy : Infinity));
  }
  /* 1 px more when widened, as the places are rounded */
  return r > r0 ? r + 1 : r0;
}

/* ---------- Arrange: snap the whole graph into a fixed shape ---------- */
/* Returns new {x, y} per node (same order), centred on (cx, cy). room false: the 1.4.24 spacing, for the menu's small
   pictures of each shape. */
function arrangePositions(G, shape, gap, cx, cy, room = true) {
  const m = G.nodes.length;
  if (!m) return [];
  const vgap = Math.round(gap * 0.85);
  const ext = room ? G.nodes.map(n => nodeExtent(n, G)) : null;
  let pos;
  const rowsOf = rows => {
    const out = new Array(m), step = room ? rowStep(rows, ext, gap) : gap, down = room ? rowStepDown(rows, ext, vgap) : vgap;
    rows.forEach((row, r) => row.forEach((i, k) => { out[i] = { x: (k - (row.length - 1) / 2) * step, y: r * down }; }));
    return out;
  };
  const idx = G.nodes.map((_, i) => i);
  if (shape === 'circle' && m >= 3) {
    const ang = i => -Math.PI / 2 + 2 * Math.PI * i / m;
    const r0 = Math.max(gap * 0.6, gap / (2 * Math.sin(Math.PI / m)));
    const r = room ? circleRadius(idx.map(i => ({ x: Math.cos(ang(i)), y: Math.sin(ang(i)) })), ext, r0) : r0;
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
    /* each hypothesis a row of its own (1.4.28) */
    pos = rowsOf(idx.map(i => [i]));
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
}

/* ---------- Edge geometry (shared by canvas, SVG/PNG and TikZ) ---------- */
function borderPoint(n, toward) {
  const dx = toward.x - n.x, dy = toward.y - n.y, L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const t = n.shape === 'box' ? boxBorderT(n, ux, uy) : 1 / Math.sqrt((ux / n.rx) ** 2 + (uy / n.ry) ** 2);
  return { x: n.x + ux * t, y: n.y + uy * t, ang: Math.atan2(-uy, ux) * 180 / Math.PI };
}
/* How far from a box's centre a ray (ux, uy) leaves it (1.4.21): at a side, or on a rounded corner */
function boxBorderT(n, ux, uy) {
  const a = n.rx, b = n.ry, r = BOX_CORNER;
  let t = Math.min(Math.abs(ux) > 1e-12 ? a / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-12 ? b / Math.abs(uy) : Infinity);
  if (Math.abs(ux * t) > a - r && Math.abs(uy * t) > b - r) {
    const cx = Math.sign(ux) * (a - r), cy = Math.sign(uy) * (b - r), d = ux * cx + uy * cy;
    t = d + Math.sqrt(Math.max(0, d * d - (cx * cx + cy * cy) + r * r));
  }
  return t;
}
function curveGeom(a, b, bend) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const c = { x: m.x + 2 * bend * nx, y: m.y + 2 * bend * ny };
  const straight = Math.abs(bend) < 0.5;
  const s = borderPoint(a, straight ? b : c), e = borderPoint(b, straight ? a : c);
  const d = straight ? `M${s.x.toFixed(2)},${s.y.toFixed(2)} L${e.x.toFixed(2)},${e.y.toFixed(2)}`
    : `M${s.x.toFixed(2)},${s.y.toFixed(2)} Q${c.x.toFixed(2)},${c.y.toFixed(2)} ${e.x.toFixed(2)},${e.y.toFixed(2)}`;
  return { s, e, c, m, n: { x: nx, y: ny }, L, straight, d };
}
function pointAt(geo, t) {
  if (geo.straight) return { x: geo.s.x + (geo.e.x - geo.s.x) * t, y: geo.s.y + (geo.e.y - geo.s.y) * t };
  const u = 1 - t;
  return { x: u * u * geo.s.x + 2 * u * t * geo.c.x + t * t * geo.e.x, y: u * u * geo.s.y + 2 * u * t * geo.c.y + t * t * geo.e.y };
}
function insideNode(n, p, pad) {
  if (n.shape === 'box') return Math.abs(p.x - n.x) < n.rx + pad && Math.abs(p.y - n.y) < n.ry + pad;
  return ((p.x - n.x) / (n.rx + pad)) ** 2 + ((p.y - n.y) / (n.ry + pad)) ** 2 < 1;
}
function autoBend(a, b, bidir, nodes) {
  const cands = bidir ? [24, 46, 72, 104] : [0, 42, -42, 72, -72, 104, -104];
  for (const bend of cands) {
    const g = curveGeom(a, b, bend);
    let ok = true;
    for (const n of nodes) {
      if (n.id === a.id || n.id === b.id) continue;
      for (let t = 0.06; t < 0.95 && ok; t += 0.06) if (insideNode(n, pointAt(g, t), 10)) ok = false;
      if (!ok) break;
    }
    if (ok) return bend;
  }
  return cands[0];
}
function rectHitsNode(r, n, pad) {
  const qx = Math.max(r.x, Math.min(n.x, r.x + r.w)), qy = Math.max(r.y, Math.min(n.y, r.y + r.h));
  return insideNode(n, { x: qx, y: qy }, pad);
}
const rectsOverlap = (a, b, pad) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/* Where along an arrow its weight label may go, tried in this order */
const LABEL_TS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73, 0.2, 0.8];
/* vm: { nodes: [{id,x,y,rx,ry}], edges: [{from,to,bend,text}] }; ts: the label places to try */
function layoutEdges(vm, ts = LABEL_TS) {
  const byId = new Map(vm.nodes.map(n => [n.id, n]));
  /* captions under a node (test mode) count as part of the obstacle */
  const obstacles = vm.nodes.map(n => { const below = (n.capH || 0) + (n.descH || 0); return below ? Object.assign({}, n, { y: n.y + below / 2, ry: n.ry + below / 2 }) : n; });
  const keys = new Set(vm.edges.map(e => gKey(e.from, e.to)));
  const out = [];
  /* the same transition in several components (an entangled graph's All view, e.comp set) is drawn as separate
     curves spread apart, keyed by component */
  const seen = new Map();
  for (const e of vm.edges) {
    const a = byId.get(e.from), b = byId.get(e.to);
    if (!a || !b || a === b) continue;
    const bidir = keys.has(gKey(e.to, e.from));
    const base = gKey(e.from, e.to), dup = seen.get(base) || 0; seen.set(base, dup + 1);
    const spread = dup ? (dup % 2 ? 1 : -1) * Math.ceil(dup / 2) * 30 : 0;
    const bend = (e.bend == null ? autoBend(a, b, bidir, obstacles) : e.bend) + spread;
    out.push(Object.assign({}, e, { key: e.comp == null ? base : `${base}#${e.comp}`, a, b, bend, auto: e.bend == null }, curveGeom(a, b, bend)));
  }
  const placed = [];
  const ordered = out.slice().sort((x, y) => (x.key < y.key ? -1 : 1));
  /* keep a label off other arrows so it is clear which arrow it belongs to */
  const crossesOther = (e, r) => out.some(o => {
    if (o === e) return false;
    for (let t = 0.03; t < 0.98; t += 0.025) {
      const p = pointAt(o, t);
      if (p.x > r.x - 2 && p.x < r.x + r.w + 2 && p.y > r.y - 2 && p.y < r.y + r.h + 2) return true;
    }
    return false;
  });
  for (const e of ordered) {
    const w = textWidth(e.text, 12.5, false) + 14, h = 21;
    let chosen = null, fallback = null;
    for (const t of ts) {
      const p = pointAt(e, t);
      const r = { x: p.x - w / 2, y: p.y - h / 2, w, h };
      if (obstacles.some(n => rectHitsNode(r, n, 3))) continue;
      if (placed.some(q => rectsOverlap(q, r, 2))) continue;
      const c = { x: p.x, y: p.y, w, h, t, r };
      if (!fallback) fallback = c;
      if (crossesOther(e, r)) continue;
      chosen = c;
      break;
    }
    if (!chosen) chosen = fallback;
    if (!chosen) { const p = pointAt(e, 0.5); chosen = { x: p.x, y: p.y, w, h, t: 0.5, r: { x: p.x - w / 2, y: p.y - h / 2, w, h } }; }
    placed.push(chosen.r);
    e.label = chosen;
  }
  return out;
}

/* ---------- Exports (pure string builders) ---------- */
function rNum(q) {
  if (q.d === 1n) return `${q.n}`;
  if (q.d <= 1000n) return `${q.n}/${q.d}`;
  return String(Number(Q.toNum(q).toPrecision(15)));
}
const rStr = s => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
function matrixRows(G, num) {
  return G.nodes.map(a => G.nodes.map(b => {
    if (a.id === b.id) return num((G.diag && G.diag[a.id]) || Q.ZERO);
    const e = G.edges.find(x => x.from === a.id && x.to === b.id);
    return num(e ? e.g : Q.ZERO);
  }));
}
function pVector(G) {
  const ps = G.nodes.map(n => parseP(n.p));
  if (!ps.length || ps.some(p => p == null || Number.isNaN(p))) return null;
  return `c(${G.nodes.map(n => String(n.p).trim()).join(', ')})`;
}
/* Do R's packages round this graph's weights away? graphicalMCP (graph_update() and graph_generate_weights(), 0.3.1) and
   gMCP (graphproc() in src/mcp.c, 0.8-17) work out the divisor of the update as 1 - g_lj g_jl, as the app did up to 1.8.2
   (see dropFloat). Here their arithmetic is done beside the app's, for every intersection of up to 12 hypotheses, or for a
   larger graph along one order, first to last and last to first. true when a weight is out by more than 1e-6. The last
   answers are kept, since the page writes the R code each time a panel is drawn (0.1 s for 12 hypotheses). */
const rRoundsSeen = new Map();
function rRoundsWrong(G) {
  const key = JSON.stringify([G.nodes.map(n => [n.id, Q.exact(n.w)]), G.edges.map(e => [e.from, e.to, Q.exact(e.g)])]);
  if (!rRoundsSeen.has(key)) {
    if (rRoundsSeen.size >= 30) rRoundsSeen.clear();
    rRoundsSeen.set(key, rRoundsWork(G));
  }
  return rRoundsSeen.get(key);
}
function rRoundsWork(G) {
  const fg = floatGraph(G), m = fg.m, full = m <= 12 ? (1 << m) - 1 : 0;
  const theirs = (s, j) => {
    const w = s.w.slice(), g = new Float64Array(m * m);
    for (let l = 0; l < m; l++) {
      if (l === j) continue;
      w[l] += s.w[j] * s.g[j * m + l];
      const den = 1 - s.g[l * m + j] * s.g[j * m + l];
      if (den > 0) for (let k = 0; k < m; k++) if (k !== l && k !== j) g[l * m + k] = (s.g[l * m + k] + s.g[l * m + j] * s.g[j * m + k]) / den;
    }
    w[j] = 0;
    return { w, g };
  };
  const first = { r: { w: fg.w, g: fg.g }, a: { w: fg.w, g: fg.g, d: fg.d } };
  const next = (s, act, j) => ({ r: theirs(s.r, j), a: updateFloat(m, s.a.w, s.a.g, s.a.d, act, j) });
  const out = s => s.a.w.some((x, i) => Math.abs(x - s.r.w[i]) > 1e-6);
  for (const last of [false, true]) {
    const order = Array.from({ length: m }, (_, i) => (last ? m - 1 - i : i));
    if (!full) {
      const act = new Uint8Array(m).fill(1);
      let s = first;
      for (const j of order) { act[j] = 0; s = next(s, act, j); if (out(s)) return true; }
      continue;
    }
    const at = new Map([[full, first]]), masks = Array.from({ length: full - 1 }, (_, i) => i + 1).sort((a, b) => popcount(b) - popcount(a));
    for (const mask of masks) {
      const j = order.find(i => !(mask & (1 << i)));
      const s = next(at.get(mask | (1 << j)), Uint8Array.from({ length: m }, (_, i) => (mask >> i) & 1), j);
      if (out(s)) return true;
      at.set(mask, s);
    }
  }
  return false;
}
/* 1.8.3: a line in the R code for a graph with a very small ε. Where R's rounding changes the graph's weights, both packages'
   code says so (looked at when a transition weight is below 0.1). graph_create() in graphicalMCP warns about a transition
   weight between 0 and 1e-6; where R's results are right all the same, its code says that the warning is expected. */
function tinyWeightComment(Gs, pkg) {
  const least = Math.min(...Gs.flatMap(G => G.edges.map(e => Q.toNum(e.g)).filter(g => g > 0)));
  if (!(least < 0.1)) return '';
  if (Gs.some(rRoundsWrong)) return "# Take care: with transition weights this small, R's rounding changes the weights of this graph, so R's results\n# can be wrong. Use a larger ε in R.\n";
  return least < 1e-6 && pkg === 'graphicalMCP' ? '# graphicalMCP warns about transition weights below 1e-6. That is expected here.\n' : '';
}
function varsComment(G) { const v = Object.keys(G.vars || {}); return v.length ? `# Symbolic weights evaluated with ${v.map(k => `${k} = ${rNum(G.vars[k])}`).join(', ')}\n` : ''; }
/* Entangled graphs (Maurer and Bretz, 2013). gMCP: one matrix2graph() per component joined as an entangledMCP
   object; gMCP() tests it with Bonferroni only (gMCP 0.8-17 stops for Simes and for the parametric test).
   graphicalMCP has no entangled graph object, so that export builds each component and gives the Sketchpad's
   intersection weights v_i(J) = sum_h c_h w_hi(J) (Algorithm 2, p. 1745) for a closed test by hand. */
function entCompR(G, k, indent) {
  const v = entViewGraph(G, k);
  return { rows: matrixRows(v, rNum).map(r => indent + r.join(', ')), weights: v.nodes.map(n => rNum(n.w)).join(', ') };
}
function entCompComment(G, k) { return `# Graph ${k + 1} (c = ${G.ent.cexpr && G.ent.cexpr[k] ? exprDisplay(G.ent.cexpr[k]) + ' = ' : ''}${rNum(G.ent.c[k])})`; }
/* The intersection weights as R code in the layout of gMCP's generateWeights(): one row per non-empty
   intersection, the first m columns say which hypotheses are in it (1 = in), the next m give the weights.
   Rows run in gMCP's order (H1 the most significant bit). */
function entWeightTableR(G) {
  const m = G.nodes.length;
  if (m > 8) return `# The intersection weight table is written for up to 8 hypotheses (this graph has ${m}).\n`;
  const fg = floatGraph(G), W = closureWeights(fg);
  const lines = [];
  for (let r = 1; r < (1 << m); r++) {
    let mask = 0; const mem = [];
    for (let j = 0; j < m; j++) { const b = (r >> (m - 1 - j)) & 1; mem.push(b); if (b) mask |= 1 << j; }
    const ws = []; for (let i = 0; i < m; i++) ws.push(mem[i] ? String(Number(W[mask * m + i].toPrecision(12))) : '0');
    lines.push('  ' + mem.join(', ') + ',  ' + ws.join(', '));
  }
  return `# Intersection weights of the whole procedure (Maurer and Bretz, 2013, Algorithm 2, p. 1745):\n# one row per intersection hypothesis; columns 1 to ${m} say which hypotheses it contains (1 = in),\n# columns ${m + 1} to ${2 * m} give the weights. Same layout and row order as gMCP's generateWeights().\nsketchpad_weights <- matrix(c(\n${lines.join(',\n')}\n), ncol = ${2 * m}, byrow = TRUE)\n`;
}
function exportGMCPEntangled(G) {
  const m = G.nodes.length, n = G.ent.comps.length, pv = pVector(G), t = G.test || defaultTest();
  const names = `c(${G.nodes.map(x => rStr(x.label)).join(', ')})`;
  let s = `# Written by Multiplicity Graph Sketchpad ${APP_VERSION}\nlibrary(gMCP)\n# Entangled graph (Maurer and Bretz, 2013): ${n} component graphs on the same hypotheses, joined with the\n# component weights c. Each hypothesis is tested at alpha * sum_h c_h w_hi (Algorithm 1, p. 1743).\n${varsComment(G)}${tinyWeightComment(G.ent.comps.map((_, k) => entViewGraph(G, k)), 'gMCP')}`;
  for (let k = 0; k < n; k++) {
    const c = entCompR(G, k, '  ');
    s += `\n${entCompComment(G, k)}\nm_${k + 1} <- matrix(c(\n${c.rows.join(',\n')}\n), nrow = ${m}, byrow = TRUE)\nweights_${k + 1} <- c(${c.weights})\nrownames(m_${k + 1}) <- colnames(m_${k + 1}) <- ${names}\ngraph_${k + 1} <- matrix2graph(m_${k + 1}, weights_${k + 1})\n`;
  }
  s += `\ngraph <- new("entangledMCP", subgraphs = list(${G.ent.comps.map((_, k) => `graph_${k + 1}`).join(', ')}),\n  weights = c(${G.ent.c.map(rNum).join(', ')}))\ngraph\n`;
  s += `\n# Intersection weights of the whole procedure (Algorithm 2, p. 1745); the Sketchpad's table is below for comparison\ngenerateWeights(graph)\n${entWeightTableR(G)}max(abs(generateWeights(graph) - sketchpad_weights))\n`;
  if (pv) {
    if (t.type === 'bonferroni') s += `\n# NOTE: for an entangled graph gMCP rejects when p < level (strict), the Sketchpad when p <= level; they differ\n# only if a p-value equals its level exactly. gMCP gives no adjusted p-values for entangled graphs${t.upscale ? ',\n# and ignores upscale = TRUE for them' : ''}.\ngMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)})\n`;
    else if (t.type === 'simes-mixture') s += `\n# No test call: gMCP 0.8-17 has no Simes within groups, Bonferroni between test (Lu 2016, p. 4041), and it\n# tests an entangled graph with Bonferroni only. The Sketchpad runs the closed test on the intersection weights\n# above (Maurer and Bretz, 2013, p. 1745); check it by hand with sketchpad_weights, or test the Bonferroni\n# version with gMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}).\n`;
    else if (t.type === 'simes' || t.type === 'simes-groups') s += `\n# No test call: gMCP 0.8-17 stops with "Simes test is not yet supported for entangled graphs". The Sketchpad\n# runs the closed test on the intersection weights above (Maurer and Bretz, 2013, p. 1745); check it by hand\n# with sketchpad_weights, or test the Bonferroni version with gMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}).\n`;
    else s += `\n# No test call: gMCP's parametric test does not support entangled graphs ("parametric case does not support\n# multiple graphs yet"). Check the closed test by hand with sketchpad_weights, or test the Bonferroni version\n# with gMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}).\n`;
  }
  return s;
}
function exportGraphicalMCPEntangled(G) {
  const m = G.nodes.length, n = G.ent.comps.length, pv = pVector(G), t = G.test || defaultTest();
  const names = `c(${G.nodes.map(x => rStr(x.label)).join(', ')})`;
  let s = `# Written by Multiplicity Graph Sketchpad ${APP_VERSION}\nlibrary(graphicalMCP)\n# Entangled graph (Maurer and Bretz, 2013): ${n} component graphs on the same hypotheses, joined with the\n# component weights c. graphicalMCP has no object for an entangled graph, so this file builds each component\n# and gives the intersection weights of the whole procedure for a closed test by hand. To test the whole\n# procedure in R use the gMCP export instead.\n${varsComment(G)}${tinyWeightComment(G.ent.comps.map((_, k) => entViewGraph(G, k)), 'graphicalMCP')}`;
  for (let k = 0; k < n; k++) {
    const c = entCompR(G, k, '    ');
    s += `\n${entCompComment(G, k)}\ngraph_${k + 1} <- graph_create(\n  hypotheses = c(${c.weights}),\n  transitions = matrix(c(\n${c.rows.join(',\n')}\n  ), nrow = ${m}, byrow = TRUE),\n  hyp_names = ${names}\n)\n`;
  }
  s += `\nc_weights <- c(${G.ent.c.map(rNum).join(', ')})\nhyp_names <- ${names}\n\n${entWeightTableR(G)}`;
  /* graph_generate_weights() layout, read from the graphicalMCP 0.3.0.9000 source and checked with str() on the Fig. 2
     export (4 November 2026): a numeric matrix, 2^m - 1 rows and 2m columns, membership (1 = in) then weights; the
     hypothesis names twice as column names; rows in the reverse of gMCP's order (the whole set first). */
  if (m <= 8) s += `\n# The same weights from graphicalMCP. graph_generate_weights() gives one table per component graph, and the code\n# combines them with c_weights as for the table above. Each table is a numeric matrix. Columns 1 to m say which\n# hypotheses are in the intersection (1 = in), and columns m + 1 to 2m give the weights. Its rows run in the reverse\n# order of the table above. Both halves of its column names are the hypothesis names, so the code indexes by position.\n# max(abs(gw_table - sketchpad_weights)) should print 0, up to rounding.\nm <- ${m}\ngw <- lapply(list(${G.ent.comps.map((_, k) => `graph_${k + 1}`).join(', ')}), graph_generate_weights)\ngw_weights <- Reduce(\`+\`, Map(function(g, ch) ch * g[, m + (1:m)], gw, c_weights))\ngw_table <- unname(cbind(gw[[1]][, 1:m], gw_weights))[(2^m - 1):1, ]\nmax(abs(gw_table - sketchpad_weights))\n`;
  if (pv && m <= 8) {
    s += `\np <- ${pv}\nalpha <- ${fmtNum(G.alpha, 12)}\nin_set <- sketchpad_weights[, 1:m] == 1\nw <- sketchpad_weights[, m + (1:m)]\n`;
    s += `# Bonferroni closed test: an intersection is rejected when some member has p <= weight * alpha; H_i is rejected\n# when every intersection containing it is rejected. This equals the step-by-step procedure (Maurer and Bretz,\n# 2013, p. 1745).\nrej_int <- apply(in_set & (matrix(p, nrow(w), m, byrow = TRUE) <= w * alpha), 1, any)\nrejected <- sapply(1:m, function(i) all(rej_int[in_set[, i]]))\nnames(rejected) <- hyp_names\nrejected\n`;
    if (t.type !== 'bonferroni') s += `# The Sketchpad's test type here is ${t.type === 'parametric' ? 'parametric' : t.type === 'simes-mixture' ? 'Simes within groups, Bonferroni between' : 'Simes'}: replace the Bonferroni test of each intersection with that test on the same weights.\n`;
  } else if (pv) s += `\n# Enter up to 8 hypotheses to get the closed test by hand here.\n`;
  else s += `\n# Enter a p-value for every hypothesis to add the closed test by hand here.\n`;
  return s;
}
/* The Test tab's test as graphicalMCP arguments (1.4.10: shared by the Test tab export and the Power tab's R code, so
   the two always name the same test). Returns {type} plus, for a closed test: pre (comment and correlation
   matrices to write before the call), groups, types and corr (argument values, null when not needed), bad (the
   known correlations do not form complete blocks, so no call can be written) and post (a comment for after the call). */
function graphicalMCPTest(G) {
  const t = G.test || defaultTest();
  const out = { type: t.type, pre: '', groups: null, types: null, corr: null, bad: false, post: '' };
  if (t.type === 'bonferroni') return out;
  if (t.type === 'simes') out.types = '"simes"';
  else if (t.type === 'simes-groups' || t.type === 'simes-mixture') {
    /* 1.7.0: "Simes within groups, Bonferroni between" is the test graphicalMCP runs with these arguments (Bretz et al.
       2011, eq. 8; Lu 2016), so it gets the same call without the NOTE */
    const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))];
    const gl = groups.map(g => `c(${G.nodes.map((n, i) => (n.group === g ? i + 1 : null)).filter(Boolean).join(', ')})`);
    const rest = G.nodes.map((n, i) => (n.group ? null : i + 1)).filter(Boolean);
    const types = groups.map(() => '"simes"');
    if (rest.length) { gl.push(`c(${rest.join(', ')})`); types.push('"bonferroni"'); }
    if (t.type === 'simes-groups') out.pre = `\n# NOTE: graphicalMCP applies the weighted Simes test within each test group and combines the\n# groups by Bonferroni (Bretz et al. 2011, eq. 8; Lu 2016). The Sketchpad's "Simes within groups"\n# follows gMCP's simes.on.subsets.test instead: Simes only when every hypothesis of an intersection\n# is in one group, plain Bonferroni otherwise. graphicalMCP's test is at least as powerful, so it can\n# reject more than the Sketchpad; the two agree whenever every intersection lies within one group.\n`;
    else out.pre = `\n# Simes within groups, Bonferroni between (Bretz et al. 2011, eq. 8; Lu 2016): the weighted Simes test\n# within each test group, with the groups combined by Bonferroni. A hypothesis with no group is tested\n# by Bonferroni.\n`;
    out.groups = `list(${gl.join(', ')})`; out.types = `c(${types.join(', ')})`;
  } else {
    /* graphicalMCP wants one parametric test group per block of known correlations, each with its own
       (complete) correlation matrix, and Bonferroni for the hypotheses whose correlations are unknown. */
    const corrAt = (i, j) => { const a = G.nodes[i].id, b = G.nodes[j].id; const v = t.corr[a < b ? a + '|' + b : b + '|' + a]; return v == null ? null : v; };
    let blocks;
    try { blocks = corrBlocks(G.nodes.map((_, i) => i), corrAt); } catch (e) { blocks = null; }
    if (!blocks) { out.bad = true; out.pre = `\n# The known correlations do not form complete blocks, so no test call can be written. Fix the correlation matrix in the Test tab.\n`; }
    else {
      const para = blocks.filter(b => b.length > 1), single = blocks.filter(b => b.length === 1).map(b => b[0]);
      const gl = [], types = [], corrs = [];
      para.forEach((b, k) => {
        gl.push(`c(${b.map(i => i + 1).join(', ')})`); types.push('"parametric"');
        const rows = b.map(i => '  ' + b.map(j => (i === j ? '1' : String(corrAt(i, j)))).join(', '));
        out.pre += `\n# Correlation of the test statistics for ${b.map(i => G.nodes[i].label).join(', ')} (one-sided tests, multivariate normal)\ncorr_${k + 1} <- matrix(c(\n${rows.join(',\n')}\n), nrow = ${b.length}, byrow = TRUE)\n`;
        corrs.push(`corr_${k + 1}`);
      });
      if (single.length) { gl.push(`c(${single.map(i => i + 1).join(', ')})`); types.push('"bonferroni"'); corrs.push('NA'); }
      out.pre += `\n# Parametric test within each block of known correlations, Bonferroni between blocks (Xi et al. 2017)\n`;
      out.groups = `list(${gl.join(', ')})`; out.types = `c(${types.join(', ')})`; out.corr = `list(${corrs.join(', ')})`;
    }
  }
  if (t.upscale) out.post = `# The Sketchpad's "upscale" option (gMCP upscale = TRUE) has no graphicalMCP equivalent; results differ\n# for intersections whose weights sum to less than 1.\n`;
  return out;
}
function exportGraphicalMCP(G) {
  if (isEntangled(G)) return exportGraphicalMCPEntangled(G);
  const m = G.nodes.length;
  const rows = matrixRows(G, rNum).map(r => '    ' + r.join(', '));
  const pv = pVector(G);
  let s = `# Written by Multiplicity Graph Sketchpad ${APP_VERSION}\nlibrary(graphicalMCP)\n${varsComment(G)}${tinyWeightComment([G], 'graphicalMCP')}\ngraph <- graph_create(\n  hypotheses = c(${G.nodes.map(n => rNum(n.w)).join(', ')}),\n  transitions = matrix(c(\n${rows.join(',\n')}\n  ), nrow = ${m}, byrow = TRUE),\n  hyp_names = c(${G.nodes.map(n => rStr(n.label)).join(', ')})\n)\ngraph\n`;
  const x = graphicalMCPTest(G), call = `graph_test_closure(graph, p = ${pv}, alpha = ${fmtNum(G.alpha, 12)}`;
  if (pv) {
    /* 1.5.0: with the Test tab's interval inputs, the test result is kept and the simultaneous bounds follow */
    const ci = x.type === 'bonferroni' ? ciExport(G) : null;
    if (ci && !ci.partial) s += ciGraphicalMCP(G, ci, pv);
    else if (x.type === 'bonferroni') s += `\ngraph_test_shortcut(graph, p = ${pv}, alpha = ${fmtNum(G.alpha, 12)})\n${ci ? CI_PARTIAL_R : ''}`;
    else if (x.type === 'simes') s += `\n${call}, test_types = ${x.types})\n`;
    else if (x.type === 'simes-groups' || x.type === 'simes-mixture') s += `${x.pre}${call},\n  test_groups = ${x.groups}, test_types = ${x.types})\n`;
    else if (x.bad) s += x.pre;
    else s += `${x.pre}${call},\n  test_groups = ${x.groups},\n  test_types = ${x.types},\n  test_corr = ${x.corr})\n`;
    s += x.post;
  } else s += `\n# Enter a p-value for every hypothesis to add the test call here.\n`;
  return s;
}
function corrRowsR(G) {
  const t = G.test || defaultTest();
  return G.nodes.map(a => G.nodes.map(b => {
    if (a.id === b.id) return '1';
    const v = t.corr[a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id];
    return v == null ? 'NA' : String(v);
  }));
}
/* 1.5.1: "Upscale weights" has no effect on the Bonferroni graph (the Test tab says so), and graphicalMCP has no such option.
   Up to 1.5.0 the gMCP code still passed upscale = TRUE, so on a graph that is not alpha-exhaustive gMCP could reject more
   than the app and graphicalMCP (independent review, 10 December). It is left out, with this line (Niamh's choice). */
const GMCP_BONF_UPSCALE = '\n# "Upscale weights" is ticked, but it has no effect on the Bonferroni graph, so upscale = TRUE is left out.';
const GMCP_EXTENDED_NOTE = `# Read the adjusted p-values: a hypothesis is rejected when its adjusted p-value is at most alpha.\n# When the graph is not alpha-exhaustive and upscale = FALSE, the rejected flags of gMCP.extended()\n# can miss a rejection.\n`;
function exportGMCP(G) {
  if (isEntangled(G)) return exportGMCPEntangled(G);
  const m = G.nodes.length;
  const rows = matrixRows(G, rNum).map(r => '  ' + r.join(', '));
  const pv = pVector(G);
  let s = `# Written by Multiplicity Graph Sketchpad ${APP_VERSION}\nlibrary(gMCP)\n${varsComment(G)}${tinyWeightComment([G], 'gMCP')}\nm <- matrix(c(\n${rows.join(',\n')}\n), nrow = ${m}, byrow = TRUE)\nweights <- c(${G.nodes.map(n => rNum(n.w)).join(', ')})\nrownames(m) <- colnames(m) <- c(${G.nodes.map(n => rStr(n.label)).join(', ')})\n\ngraph <- matrix2graph(m, weights)\ngraph\n`;
  const t = G.test || defaultTest();
  if (pv) {
    const ci = t.type === 'bonferroni' ? ciExport(G) : null, up = t.type === 'bonferroni' && t.upscale ? GMCP_BONF_UPSCALE : '';
    if (ci && !ci.partial) s += up + ciGMCP(G, ci, pv);
    else if (t.type === 'bonferroni') s += `${up}\ngMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)})\n${ci ? CI_PARTIAL_R : ''}`;
    else if (t.type === 'simes' && !t.upscale) s += `\ngMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}, test = "Simes")\n`;
    else if (t.type === 'simes') s += `\n# gMCP(test = "Simes") ignores upscale = TRUE, so the weighted Simes test with upscale uses gMCP.extended().\n${GMCP_EXTENDED_NOTE}gMCP.extended(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}, test = simes.test, upscale = TRUE)\n`;
    else if (t.type === 'simes-groups') {
      const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))];
      s += `\n${GMCP_EXTENDED_NOTE}gMCP.extended(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}, test = simes.on.subsets.test,\n  subsets = list(${groups.map(g => `c(${G.nodes.map((n, i) => (n.group === g ? i + 1 : null)).filter(Boolean).join(', ')})`).join(', ')})${t.upscale ? ', upscale = TRUE' : ''})\n`;
    } else if (t.type === 'simes-mixture') {
      /* 1.7.0 (Niamh's choice, 16 December): gMCP 0.8-17 has no such test (Lu, 2016, p. 4041), so no test call */
      s += `\n# No test call: gMCP 0.8-17 has no test for "Simes within groups, Bonferroni between" (Bretz et al.\n# 2011, eq. 8; Lu 2016, p. 4041). Its simes.on.subsets.test uses the Simes test only when every hypothesis\n# of an intersection is in one group, so it can reject less. Use the graphicalMCP code, which runs this test\n# with test_groups. The graph above can still be checked here, for example with generateWeights(graph).\n`;
    } else {
      s += `\n# Parametric test. NA marks an unknown correlation.\n# NOTE: gMCP finds one constant for all blocks of known correlation in an intersection (Bretz et al. 2011,\n# eq. 3; w.dunnet in gMCP). The Sketchpad, like graphicalMCP, finds a separate constant for each block\n# (Xi et al. 2017, eq. 6). Results can differ slightly when an intersection has two or more blocks with weight.\ncorrelation <- matrix(c(\n${corrRowsR(G).map(r => '  ' + r.join(', ')).join(',\n')}\n), nrow = ${m}, byrow = TRUE)\ngMCP(graph, pvalues = ${pv}, alpha = ${fmtNum(G.alpha, 12)}, test = "parametric", correlation = correlation, upscale = ${t.upscale ? 'TRUE' : 'FALSE'})\n`;
    }
  }
  return s;
}
/* Text for LaTeX: hypothesis labels, group names and the beamer captions. From 1.4.20 every Greek letter is written as
   LaTeX maths, with the title's table (greekTeX), since pdflatex stops on a Greek character in the text; up to 1.4.19 only
   α was. From 1.4.30 the special characters are written in one pass with the title's table (TITLE_TEX), so a backslash
   is \textbackslash{} and < > | get their text commands. Up to 1.4.29 the braces of \textbackslash{} were escaped in a
   second pass, so a\b printed as a\{}b, and pdflatex's default fonts printed < > | in labels and captions as ¡ ¿ and a
   long dash (in group names, set in small capitals, < and > were right and | was a long dash). Other characters are as
   before. */
function texEscape(s) {
  const t = String(s).replace(/[\\{}#$%&_~^<>|]/g, c => TITLE_TEX[c]);
  const sym = { '\u03b1': '$\\alpha$', '\u2264': '$\\le$', '\u2265': '$\\ge$', '\u00d7': '$\\times$', '\u2192': '$\\to$', '\u2013': '--', '\u2014': '---', '\u2713': '$\\checkmark$', '\u2715': '$\\times$', '\u1d62': '$_i$' };
  return t.replace(/[\u03b1\u2264\u2265\u00d7\u2192\u2013\u2014\u2713\u2715\u1d62]/g, c => sym[c]).replace(/[\u0370-\u03ff\u1f00-\u1fff]/g, greekTeX);
}
function texLabel(label) {
  const lp = labelParts(label);
  return lp ? `$${lp.base}_{${lp.sub}}$` : texEscape(label);
}
/* vector of component weights, e.g. $(1, 0)$, in the All view of an entangled graph */
function texVec(v) { return `{\\scriptsize $(${v.map(q => texNum(q).slice(1, -1)).join(', ')})$}`; }
function texNum(q) {
  if (q.d === 1n) return `$${q.n}$`;
  if (q.d <= 1000n) return `$${q.n < 0n ? '-' : ''}\\frac{${q.n < 0n ? -q.n : q.n}}{${q.d}}$`;
  return `$${Q.dec(q)}$`;
}
/* vm nodes carry x, y, rx, ry, label, w (Q), rejected; layout from layoutEdges */
/* Bounding boxes of the groups (primary, secondary, ...) for shaded bands behind the nodes */
const BAND_PAD = 22;
/* A band whose hypotheses carry descriptions (1.4.24): TikZ sizes it round them with the fit library (tikzBody) */
function bandHasDesc(vm, b) { return vm.nodes.some(n => n.group === b.group && n.desc && n.desc.length); }
function groupBoxes(vm, pad = BAND_PAD) {
  const groups = [...new Set(vm.nodes.map(n => n.group).filter(Boolean))];
  return groups.map(g => {
    const ns = vm.nodes.filter(n => n.group === g);
    /* half the width of the hypothesis, or of its description under a circle (1.4.21), whichever is wider */
    const hw = n => Math.max(n.rx, n.descH ? (n.descW || 0) / 2 : 0);
    const x1 = Math.min(...ns.map(n => n.x - hw(n))) - pad, x2 = Math.max(...ns.map(n => n.x + hw(n))) + pad;
    const y1 = Math.min(...ns.map(n => n.y - n.ry)) - pad - 16, y2 = Math.max(...ns.map(n => n.y + n.ry + (n.capH || 0) + (n.descH || 0))) + pad;
    const colored = ns.find(n => n.color);
    return { group: g, x: x1, y: y1, w: x2 - x1, h: y2 - y1, color: colored ? colored.color : '' };
  });
}
const TIKZ_S = 60; // pixels per cm
/* The style lines of a picture; withComp adds one line style per component (All view and side-by-side panels) */
function tikzStyles(withComp, withBox) {
  const L = ['\\begin{tikzpicture}['];
  L.push('  hyp/.style={circle, draw, thick, minimum size=1.2cm, inner sep=1pt, outer sep=0pt, align=center, font=\\small},');
  L.push('  hypwide/.style={ellipse, draw, thick, inner sep=1pt, outer sep=0pt, align=center, font=\\small},');
  /* boxes (1.4.21): written only when the picture has them, so a picture of circles is as before */
  if (withBox) L.push(`  hypbox/.style={rectangle, rounded corners=${(BOX_CORNER / TIKZ_S).toFixed(2)}cm, draw, thick, inner sep=1pt, outer sep=0pt, align=center, font=\\small},`);
  /* the text of a rejected hypothesis in black!60 on a light fill, as in the pictures (1.4.24): 5.2 to 1 on black!5 wherever
     it sits, a coloured band included (up to 1.4.23 gray on no fill, 4.0 to 1 on white and less on a band) */
  L.push('  rejected/.style={draw=gray, dashed, text=black!60, fill=black!5},');
  L.push('  trans/.style={-{Stealth[length=2.2mm]}, semithick},');
  L.push('  wt/.style={fill=white, draw, rounded corners=1pt, inner sep=1.5pt, font=\\scriptsize}' + (withComp ? ',' : ''));
  if (withComp) {
    /* entangled graph: one line style per component (Maurer and Bretz, 2013, Fig. 2, p. 1746, and Fig. 3, p. 1747) */
    L.push('  comp1/.style={dashed},');
    L.push('  comp2/.style={dotted, line cap=round},');
    L.push('  comp3/.style={dash pattern=on 5pt off 2pt on 1pt off 2pt}');
  }
  L.push(']');
  return L;
}
/* The bands, nodes, edges, key and level captions of one picture. cx, cy map pixels to cm. opts.cScale (a Q):
   the level under a node is c x w x alpha, the component's own level in a side-by-side panel (Algorithm 1, p. 1743). */
/* Lines of a node's text joined by \\ (review of 1.8.0): LaTeX reads "\\ [" as \\ with a length, so a line that starts with
   "[" gets {} in front of it. Up to the review a round label that wrapped as "PFS" and "[BICR]" stopped pdflatex, and so,
   since 1.4.21, did a description line starting with "[". Every other text is written as before. From 1.8.1 the title of a
   TikZ picture uses it too, with its own separator ' \\ ' (since 1.4.18 a title line starting with "[" stopped pdflatex). */
function texLines(lines, sep = '\\\\ ') { return lines.map((x, i) => (i && /^\s*\[/.test(x) ? '{}' + x : x)).join(sep); }
function tikzBody(vm, layout, opts, cx, cy) {
  const S = TIKZ_S;
  const id = n => 'n' + (vm.nodes.indexOf(n) + 1);
  const L = [];
  const boxes = opts.bands === false ? [] : groupBoxes(vm);
  const cols = [...new Set(vm.nodes.filter(n => n.color && !n.rejected).map(n => n.color.toUpperCase()))];
  cols.forEach((c, i) => L.push(`\\definecolor{hypfill${String.fromCharCode(65 + i)}}{HTML}{${c.slice(1)}}`));
  /* rejected hypotheses drawn as successes (1.4.21): green outline and fill, and a badge with a tick after the arrows */
  const claimed = vm.nodes.filter(n => n.rejected && n.claimed);
  if (claimed.length) L.push('\\definecolor{claimgreen}{HTML}{2D6A39}', '\\definecolor{claimfill}{HTML}{E1EFDF}');
  /* Bands round hypotheses with descriptions are drawn at the end (1.4.24), sized by LaTeX: TikZ's \scriptsize text is about
     1.4 times as wide as the drawing's, so up to 1.4.23 a long description line could pass the band's edge. Every other
     band is written here, as before. */
  const anyFit = boxes.some(b => bandHasDesc(vm, b));
  /* a fixed band, as up to 1.4.23 */
  const plainBand = (b, i) => {
    if (b.color) L.push(`\\definecolor{band${String.fromCharCode(65 + i)}}{HTML}{${b.color.slice(1).toUpperCase()}}`);
    const col = b.color ? `band${String.fromCharCode(65 + i)}!35` : 'gray!12';
    L.push(`\\draw[fill=${col}, draw=${b.color ? `band${String.fromCharCode(65 + i)}!70` : 'gray!40'}, rounded corners=6pt] (${cx(b.x)}, ${cy(b.y)}) rectangle (${cx(b.x + b.w)}, ${cy(b.y + b.h)}) node[anchor=north west, inner sep=4pt, font=\\scriptsize\\scshape, text=black!70] at (${cx(b.x)}, ${cy(b.y)}) {${texEscape(b.group)}};`);
  };
  if (boxes.length && !anyFit) {
    L.push('\\begin{scope}[on background layer]');
    boxes.forEach(plainBand);
    L.push('\\end{scope}');
  }
  /* Keep circles round (1.8.0): every circle takes one size, the largest any label needs in LaTeX. TikZ's text is about 1.4
     times as large against the drawing as the drawing's own, so LaTeX measures: each label's lines over a wide fraction
     standing for the weight, in a tabular (at least as tall as the node's own lines), and \mgsRd keeps the largest diagonal
     with the node's inner sep, at least the drawing's diameter. Every round node then has that as its minimum size. In a
     panel's scope the measure is local, so each panel measures its own. Only when a label wraps or the circles are larger
     than usual: otherwise the code is as up to 1.7.1. roundLabel: a round circle's label lines, joined by \\. */
  const rounds = vm.nodes.filter(n => n.round && n.shape !== 'box');
  const roundOn = rounds.some(roundLarge);
  const roundLabel = n => (n.lines && n.lines.length > 1 && !labelParts(n.label) ? texLines(n.lines.map(texLabel)) : texLabel(n.label));
  if (roundOn) {
    L.push('% Keep circles round: LaTeX measures each label, and every circle takes the size the widest needs');
    L.push(`\\def\\mgsRd{${(2 * (rounds[0].roundR || rounds[0].rx) / S * 28.45274).toFixed(2)}}`);
    /* inside a tikzpicture text outside a node is set in the null font, so the measure is taken in \pgfinterruptpicture */
    for (const n of rounds) L.push(`\\pgfinterruptpicture\\setbox0=\\hbox{\\small\\begin{tabular}{@{}c@{}}${roundLabel(n)}\\\\ $\\frac{999}{999}$\\end{tabular}}\\pgfmathsetmacro\\mgsRt{veclen(\\wd0 + 2pt, \\ht0 + \\dp0 + 2pt)}\\xdef\\mgsRt{\\mgsRt}\\endpgfinterruptpicture\\pgfmathsetmacro\\mgsRd{max(\\mgsRd, \\mgsRt)}`);
  }
  for (const n of vm.nodes) {
    const wide = Math.abs(n.rx - n.ry) > 0.5, box = n.shape === 'box';
    let style = box ? `hypbox, minimum width=${(2 * n.rx / S).toFixed(2)}cm, minimum height=${(2 * n.ry / S).toFixed(2)}cm` : wide ? `hypwide, minimum width=${(2 * n.rx / S).toFixed(2)}cm, minimum height=${(2 * n.ry / S).toFixed(2)}cm` : 'hyp';
    if (roundOn && n.round && !box) style += ', minimum size=\\mgsRd pt';
    if (n.rejected && n.claimed) style += ', draw=claimgreen, fill=claimfill, very thick';
    else if (n.rejected) style += ', rejected';
    else if (n.color) { const k = cols.indexOf(n.color.toUpperCase()); style += `, fill=hypfill${String.fromCharCode(65 + k)}${textOnColor(n.color) === '#ffffff' ? ', text=white' : ''}`; }
    /* a box (1.4.21) has its description inside, between the label and the weight */
    const inner = box && n.desc && n.desc.length ? n.desc.map(x => `{\\scriptsize ${descTeX(x)}}\\\\ `).join('') : '';
    L.push(`\\node[${style}] (${id(n)}) at (${cx(n.x)}, ${cy(n.y)}) {${roundOn && n.round && !box ? roundLabel(n) : texLabel(n.label)}\\\\ ${inner}${n.wvec ? texVec(n.wvec) : n.wexpr && !n.rejected ? exprTeX(n.wexpr) : texNum(n.w)}};${n.rejected ? ' % rejected' : ''}`);
  }
  const compOf = e => (vm.all && e.comp != null ? e.comp : vm.comp != null ? vm.comp : 0);
  for (const e of layout) {
    const A = id(e.a), B = id(e.b);
    const lab = `node[wt, pos=${e.label.t.toFixed(2)}] {${e.expr ? exprTeX(e.expr) : texNum(e.g)}}`;
    const st = 'trans' + (compOf(e) % 4 ? `, comp${compOf(e) % 4}` : '');
    if (e.straight) L.push(`\\draw[${st}] (${A}) -- ${lab} (${B});`);
    else {
      const c1 = { x: e.s.x + 2 / 3 * (e.c.x - e.s.x), y: e.s.y + 2 / 3 * (e.c.y - e.s.y) };
      const c2 = { x: e.e.x + 2 / 3 * (e.c.x - e.e.x), y: e.e.y + 2 / 3 * (e.c.y - e.e.y) };
      L.push(`\\draw[${st}] (${A}.${e.s.ang.toFixed(1)}) .. controls (${cx(c1.x)}, ${cy(c1.y)}) and (${cx(c2.x)}, ${cy(c2.y)}) .. ${lab} (${B}.${e.e.ang.toFixed(1)});`);
    }
  }
  /* the description under each circle (1.4.21), named nKd so the beamer level caption can go below it. Written after the
     arrows, with white behind it as behind the level captions, so an arrow leaving the circle downwards runs under the
     text. descTeX, since pdflatex's default font prints < and > as other characters. */
  /* under a round circle (1.8.0) the description hangs from the circle's foot, as LaTeX may make the circle larger */
  for (const n of vm.nodes) if (n.shape !== 'box' && n.desc && n.desc.length) L.push(roundOn && n.round
    ? `\\node[anchor=north, yshift=-${(DESC_GAP / S).toFixed(2)}cm, font=\\scriptsize, align=center, fill=white, inner sep=1pt, text=${n.rejected && !n.claimed ? 'black!60' : 'black!70'}] (${id(n)}d) at (${id(n)}.south) {${texLines(n.desc.map(descTeX))}};`
    : `\\node[anchor=north, font=\\scriptsize, align=center, fill=white, inner sep=1pt, text=${n.rejected && !n.claimed ? 'black!60' : 'black!70'}] (${id(n)}d) at (${cx(n.x)}, ${cy(n.y + n.ry + DESC_GAP)}) {${texLines(n.desc.map(descTeX))}};`);
  for (const n of claimed) {
    const b = okBadgeAt(n), pt = ([x, y]) => `(${cx(b.x + x)}, ${cy(b.y + y)})`;
    L.push(`\\fill[claimgreen, draw=white, line width=0.6pt] ${pt([0, 0])} circle (0.15);`);
    L.push(`\\draw[white, line width=1.1pt, line cap=round, line join=round] ${OK_TICK.map(pt).join(' -- ')};`);
  }
  if (vm.all) {
    /* key: one short line per component below the picture */
    const kx = Math.min(...vm.nodes.map(n => n.x - n.rx)), ky = Math.max(...vm.nodes.map(n => n.y + n.ry + (n.capH || 0) + (n.descH || 0))) + (opts.levels ? 60 : 36);
    for (let k = 0; k < vm.n; k++) {
      const st = 'semithick' + (k % 4 ? `, comp${k % 4}` : '');
      L.push(`\\draw[${st}] (${cx(kx)}, ${cy(ky + 18 * k)}) -- ++(0.7, 0) node[right, font=\\scriptsize] {Graph ${k + 1}${vm.c ? ` ($c = ${texNum(vm.c[k]).slice(1, -1)}$)` : ''}};`);
    }
  }
  if (opts.levels && opts.alpha != null) {
    for (const n of vm.nodes) {
      const lv = opts.cScale ? Q.toNum(Q.mul(n.w, opts.cScale)) * opts.alpha : Q.toNum(n.w) * opts.alpha;
      const under = n.shape !== 'box' && n.desc && n.desc.length ? id(n) + 'd' : id(n);
      /* named (nKc) in a band sized by LaTeX, so the band holds it too */
      const nm = boxes.some(b => b.group === n.group && bandHasDesc(vm, b)) ? ` (${id(n)}c)` : '';
      if (n.rejected) L.push(`\\node[below=1pt of ${under}, font=\\scriptsize, text=${n.claimed ? 'claimgreen' : 'black!60'}, fill=white, inner sep=1pt]${nm} {rejected};`);
      else L.push(`\\node[below=1pt of ${under}, font=\\scriptsize, align=center, fill=white, inner sep=1pt]${nm} {level $${fmtNum(lv)}$${n.p != null && Number.isFinite(parseP(n.p)) ? `\\\\ $p = ${fmtNum(parseP(n.p))}$` : ''}};`);
    }
  }
  /* The bands round hypotheses with descriptions (1.4.24), on the background layer: a fit node round the band's inner box
     (the drawing's band less its padding), the hypotheses, their descriptions and level captions, padded as on the drawing.
     It is the drawing's band when everything fits inside, and grows to hold TikZ's text when not. */
  /* every band of such a picture is written here, in the original order, so a band sized by LaTeX does not cover a fixed
     band, or its name, drawn before it */
  if (anyFit) {
    L.push('\\begin{scope}[on background layer]');
    boxes.forEach((b, i) => {
      if (!bandHasDesc(vm, b)) { plainBand(b, i); return; }
      const ch = String.fromCharCode(65 + i), P = BAND_PAD;
      if (b.color) L.push(`\\definecolor{band${ch}}{HTML}{${b.color.slice(1).toUpperCase()}}`);
      const col = b.color ? `band${ch}!35` : 'gray!12';
      const ns = vm.nodes.filter(n => n.group === b.group);
      const pts = [`(${cx(b.x + P)}, ${cy(b.y + P)})`, `(${cx(b.x + b.w - P)}, ${cy(b.y + b.h - P)})`, ...ns.map(n => `(${id(n)})`), ...ns.filter(n => n.shape !== 'box' && n.desc && n.desc.length).map(n => `(${id(n)}d)`), ...(opts.levels && opts.alpha != null ? ns.map(n => `(${id(n)}c)`) : [])];
      L.push(`\\node[fit={${pts.join(' ')}}, inner sep=${(P / S).toFixed(3)}cm, fill=${col}, draw=${b.color ? `band${ch}!70` : 'gray!40'}, rounded corners=6pt] (band${ch}) {};`);
      L.push(`\\node[anchor=north west, inner sep=4pt, font=\\scriptsize\\scshape, text=black!70] at (band${ch}.north west) {${texEscape(b.group)}};`);
    });
    L.push('\\end{scope}');
  }
  return L;
}
function exportTikZ(vm, layout, opts = {}) {
  const S = TIKZ_S;
  if (!opts.inner && tikzSpreadWanted([vm])) ({ vm, layout } = tikzSpread(vm, tikzSpreadScale([vm])));
  const xs = vm.nodes.map(n => n.x), ys = vm.nodes.map(n => n.y);
  const x0 = opts.x0 != null ? opts.x0 : Math.min(...xs), y0 = opts.y0 != null ? opts.y0 : Math.min(...ys);
  const cx = x => ((x - x0) / S).toFixed(2), cy = y => (-(y - y0) / S).toFixed(2);
  const L = [];
  const boxes = opts.bands === false ? [] : groupBoxes(vm);
  if (!opts.inner) L.push(`% Needs: \\usepackage{tikz} and \\usetikzlibrary{arrows.meta, shapes.geometric${boxes.length ? ', backgrounds' : ''}${boxes.some(b => bandHasDesc(vm, b)) ? ', fit' : ''}}`);
  L.push(...tikzStyles(!!vm.all, vm.nodes.some(n => n.shape === 'box')));
  L.push(...tikzBody(vm, layout, opts, cx, cy));
  /* opts.title (1.4.18): a node above the picture, wrapped as in the SVG picture */
  if (opts.title) { const b = svgBounds(vm, layout), lines = titleLines(opts.title, b.maxX - b.minX); if (lines.length) L.push(tikzTitle(lines)); }
  L.push('\\end{tikzpicture}');
  /* amssymb in the "% Needs" line when the code holds \checkmark (1.4.29) */
  if (!opts.inner) L[0] = needsLineAmssymb(L);
  /* characters pdflatex cannot print: a note under the "% Needs" line (1.4.28) */
  if (!opts.inner) L.splice(1, 0, ...texCharsNote(L));
  /* the last line, so the "% Needs" line stays first (1.4.38) */
  if (!opts.inner) L.push('% ' + writtenBy());
  return L.join('\n') + '\n';
}
/* The component graphs side by side (Fig. 2, p. 1746): one tikzpicture, one scope per panel with a name prefix so
   node names stay unique, and the component's name and c under each panel. opts.box: a common box across several
   pictures (the beamer overlays), so the panels keep their places from frame to frame. */
function exportTikZPanels(panels, opts = {}) {
  /* opts.captions (1.4.19, the steps picture): each panel's own caption (p.title) under it, wrapped to the panel's width,
     in place of "Graph k (c = ...)"; opts.comment replaces the line that says what the picture is */
  const S = TIKZ_S;
  if (!opts.inner && tikzSpreadWanted(panels.map(p => p.vm))) { const k = tikzSpreadScale(panels.map(p => p.vm)); panels = panels.map(p => Object.assign({}, p, tikzSpread(p.vm, k))); }
  /* With bands sized by LaTeX (1.4.24) a band may reach up to a quarter of its widest description further out on each side
     than on the drawing (TikZ's text is about 1.4 times as wide), so the gap between panels grows by that much on both
     sides, and neighbouring bands stay apart. Without them the gap is 0.8 cm, as before. */
  const fitW = Math.max(0, ...panels.flatMap(p => groupBoxes(p.vm).filter(b => bandHasDesc(p.vm, b)).flatMap(b => p.vm.nodes.filter(n => n.group === b.group).map(n => n.descW || 0))));
  const gap = 0.8 + (fitW ? 2 * 0.25 * fitW / S : 0);
  const P = panelPlaces(panels, 0, 0);
  const box = opts.box || P.box;
  const bw0 = (box.maxX - box.minX) / S, bh = (box.maxY - box.minY) / S + (opts.levels ? 0.6 : 0);
  /* with captions, a panel is at least as wide as the longest piece of a caption that cannot break (at 0.353 cm an em, less
     the 0.2 cm the caption may reach past each side), the graph centred in it */
  const bw = opts.captions ? Math.max(bw0, Math.max(0, ...panels.map(p => captionWordWidth(p.title))) / CAP_SIZE * 0.353 - 0.4) : bw0;
  const inset = bw - bw0 > 0 ? (bw - bw0) / 2 : 0;
  /* the caption is set in \small (at most 10 pt, so 0.353 cm an em) in a box bw + 0.4 cm wide; captionLines measures 14 px an em */
  const capW = (bw + 0.4) / 0.353 * CAP_SIZE;
  const capLines = opts.captions ? Math.max(1, ...panels.map(p => captionLines(p.title, capW).length)) : 1;
  const labelCm = 0.55 + (capLines - 1) * 0.45;
  const cols = P.cols;
  const L = [];
  const bands = panels.some(p => groupBoxes(p.vm).length), fit = panels.some(p => groupBoxes(p.vm).some(b => bandHasDesc(p.vm, b)));
  if (!opts.inner) L.push(`% Needs: \\usepackage{tikz} and \\usetikzlibrary{arrows.meta, shapes.geometric, positioning${bands ? ', backgrounds' : ''}${fit ? ', fit' : ''}}`);
  if (!opts.inner) L.push(opts.comment || `% The component graphs of an entangled graph drawn side by side (Maurer and Bretz, 2013, Fig. 2).`);
  L.push(...tikzStyles(true, panels.some(p => p.vm.nodes.some(n => n.shape === 'box'))));
  panels.forEach((p, k) => {
    const dx = (k % cols) * (bw + gap), dy = -Math.floor(k / cols) * (bh + labelCm + gap);
    const cx = x => ((x - box.minX) / S + inset).toFixed(2), cy = y => (-(y - box.minY) / S).toFixed(2);
    L.push(`\\begin{scope}[xshift=${dx.toFixed(2)}cm, yshift=${dy.toFixed(2)}cm, name prefix=g${k + 1}-]`);
    L.push(...tikzBody(p.vm, p.layout, Object.assign({}, opts, { cScale: p.c }), cx, cy));
    if (opts.captions) L.push(`\\node[font=\\small\\bfseries, anchor=north, text width=${(bw + 0.4).toFixed(2)}cm, align=center] at (${(bw / 2).toFixed(2)}, ${(-bh - 0.2).toFixed(2)}) {${titleTeX(p.title).replace(/\u00a0/g, '~')}};`);
    else L.push(`\\node[font=\\small\\bfseries, anchor=north] at (${(bw / 2).toFixed(2)}, ${(-bh - 0.2).toFixed(2)}) {Graph ${k + 1}${p.c ? ` ($c = ${texNum(p.c).slice(1, -1)}$)` : ''}};`);
    L.push('\\end{scope}');
  });
  if (opts.title) { const lines = titleLines(opts.title, P.W - 2 * P.pad); if (lines.length) L.push(tikzTitle(lines)); }
  L.push('\\end{tikzpicture}');
  if (!opts.inner) L[0] = needsLineAmssymb(L);
  if (!opts.inner) L.splice(1, 0, ...texCharsNote(L));
  if (!opts.inner) L.push('% ' + writtenBy());
  const rows = Math.ceil(panels.length / cols);
  return { text: L.join('\n') + '\n', widthCm: cols * bw + (cols - 1) * gap, heightCm: rows * (bh + labelCm + 0.45) + (rows - 1) * gap, box };
}
/* Beamer frame with one overlay per step. frames: [{vm, layout, caption, alpha}], or [{panels, caption, alpha}]
   for an entangled graph drawn side by side (every overlay is the panel set at that step, the panels keeping
   their places; a picture too wide or too tall for the frame is scaled down with \resizebox). */
/* a Metropolis frame title and the space round it: 245.23 pt of text height less 7 cm on a 4:3 slide (measured) */
const BEAMER_HEAD = 1.62;
/* Beamer frames with descriptions (1.4.21): the level captions sit below the descriptions, so the arrows and the weight
   labels are laid out round them too. The heights are TikZ's, measured in a Metropolis frame: a caption of two lines
   about 47 px, each description line about 7 px taller than on the drawing, and a weight label about 8 px taller. Labels
   may also go nearer the ends of an arrow (LABEL_TS_NEAR), as the captions leave less room in the middle. */
const BEAMER_CAP = 53, BEAMER_DESC_LINE = 8, LABEL_TS_NEAR = [0.86, 0.14, 0.9, 0.1];
/* Keep circles round (1.8.0): in a beamer frame TikZ's round circles come out about 1.2 times as wide as the drawing's
   (68.5 pt where the drawing's size is 57.4 pt, on the example with long labels in Metropolis 4:3). With the drawing's
   places, an arrow between two such circles had no room left for its weight beside the level captions, which hid it. So a
   frame with such circles is the drawing enlarged k times: places, bends and circles (the arrows' labels are placed round
   the enlarged circles), and LaTeX then scales the whole picture to fit the frame. k is the first of BEAMER_ROUND that
   leaves every weight clear of the circles and captions in every overlay (a description under a circle needs more room),
   or else the one that leaves the fewest covered; beamerRoundScale chooses it once for all the overlays. LaTeX still
   starts the circles from the drawing's size (roundR) and sets their size itself. Frames without such circles are as
   before (k = 1). */
const BEAMER_ROUND = [1.25, 1.4, 1.55, 1.7];
function beamerCaptioned(vm, k) {
  if (k == null) k = vm.nodes.some(roundLarge) ? BEAMER_ROUND[0] : 1;
  const v = Object.assign({}, vm, { nodes: vm.nodes.map(n => Object.assign({}, n, { capH: BEAMER_CAP + BEAMER_DESC_LINE * (n.desc ? n.desc.length : 0) }, k !== 1 ? { x: n.x * k, y: n.y * k } : {}, k !== 1 && roundLarge(n) ? { rx: n.rx * k, ry: n.ry * k, roundR: n.rx } : {})) });
  if (k !== 1) v.edges = vm.edges.map(e => (typeof e.bend === 'number' ? Object.assign({}, e, { bend: e.bend * k }) : e));
  return { vm: v, layout: layoutEdges(v, LABEL_TS.concat(LABEL_TS_NEAR)) };
}
/* How many arrow weights in a captioned picture sit on a circle or on the caption under it (the caption taken, as the
   label layout takes it, as part of an ellipse reaching down from the circle) */
function beamerCovered(c) {
  const obs = c.vm.nodes.map(m => { const below = (m.capH || 0) + (m.descH || 0); return { x: m.x, y: m.y + below / 2, rx: m.rx, ry: m.ry + below / 2 }; });
  let k = 0;
  for (const e of c.layout) {
    const r = e.label && e.label.r;
    if (!r) continue;
    const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y + r.h / 2]];
    if (obs.some(o => pts.some(([x, y]) => ((x - o.x) / o.rx) ** 2 + ((y - o.y) / o.ry) ** 2 < 1))) k++;
  }
  return k;
}
function beamerRoundScale(vms) {
  if (!vms.some(v => v.nodes.some(roundLarge))) return 1;
  let best = null;
  for (const k of BEAMER_ROUND) {
    const n = vms.reduce((s, v) => s + beamerCovered(beamerCaptioned(v, k)), 0);
    if (!best || n < best.n) best = { k, n };
    if (!n) break;
  }
  return best.k;
}
/* Keep circles round with descriptions, in TikZ outside beamer (review of 1.8.0). LaTeX's round circles come out about 1.2
   times as wide as the drawing's, and a description hangs from the foot of its circle, so with the drawing's places a
   description could hide the weight of an arrow leaving its circle, and a band sized round it could reach over the next
   band. So such a picture is spread out k times as a beamer frame is (places, bends and circles, the arrows' labels placed
   round the enlarged circles), with each description line taken as TikZ sets it (BEAMER_DESC_LINE taller than on the
   drawing). k is the first of BEAMER_ROUND that leaves every weight clear and every two group bands at least BAND_APART
   apart, or else the one that leaves the fewest such faults, one k for all the panels of a picture. Pictures without round
   circles larger than usual, or without descriptions, are as before. */
const BAND_APART = 6;
function bandsTouching(vm) {
  const bx = groupBoxes(vm), h = BAND_APART / 2;
  let k = 0;
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
    const a = bx[i], c = bx[j];
    if (a.x - h < c.x + c.w + h && c.x - h < a.x + a.w + h && a.y - h < c.y + c.h + h && c.y - h < a.y + a.h + h) k++;
  }
  return k;
}
function tikzSpreadWanted(vms) { return vms.some(v => v.nodes.some(roundLarge) && v.nodes.some(n => n.shape !== 'box' && n.desc && n.desc.length)); }
function tikzSpread(vm, k) {
  const v = Object.assign({}, vm, { nodes: vm.nodes.map(n => Object.assign({}, n, { capH: (n.capH || 0) + (n.shape !== 'box' && n.desc ? BEAMER_DESC_LINE * n.desc.length : 0), x: n.x * k, y: n.y * k }, roundLarge(n) ? { rx: n.rx * k, ry: n.ry * k, roundR: n.rx } : {})) });
  v.edges = vm.edges.map(e => (typeof e.bend === 'number' ? Object.assign({}, e, { bend: e.bend * k }) : e));
  return { vm: v, layout: layoutEdges(v, LABEL_TS.concat(LABEL_TS_NEAR)) };
}
function tikzSpreadScale(vms) {
  let best = null;
  for (const k of BEAMER_ROUND) {
    const n = vms.reduce((s, v) => { const t = tikzSpread(v, k); return s + beamerCovered(t) + bandsTouching(t.vm); }, 0);
    if (!best || n < best.n) best = { k, n };
    if (!n) break;
  }
  return best.k;
}
/* Frames too big for the slide (1.8.1). Frames without descriptions or round circles were written at the graph's own size
   (an ordinary graph), or scaled to an estimate of 11 cm by 6.2 cm (side-by-side panels). So a large graph ran off the
   slide: with their own labels, the frames of 10 of 27 templates on a 4:3 or a 16:9 slide, and side-by-side panels 5.7 pt
   past the side of a 4:3 slide. A frame whose picture and caption an estimate finds too big for either slide is now
   measured and scaled by LaTeX as above, with its pictures drawn as before; any other frame is written byte for byte as
   before. The room, in Metropolis, in cm: the line width of a 4:3 slide (307.29 pt) and of a 16:9 slide (398.34 pt), and
   their text heights (245.23 pt and 228.16 pt) less the frame title (BEAMER_HEAD). The picture is estimated from svgBounds,
   with TikZ's wider labels and the level captions; the caption from its length. Checked against LaTeX on 192 frames (every
   template, short and long labels, three sets of p-values, side by side): the estimate was at most 3.1% short of LaTeX's
   width (8.7% for side-by-side panels) and 1% short of its height, so BEAMER_MARGIN. A frame near the edge may be measured
   though it fits; LaTeX then leaves it at its own size. */
const BEAMER_ROOM = { w43: 10.8, h43: 8.62 - BEAMER_HEAD, w169: 14.0, h169: 8.02 - BEAMER_HEAD, gap: 0.2 };
const BEAMER_MARGIN = { w: 1.04, panelW: 1.1, h: 1.03 };
/* a hypothesis's label in TikZ is in \small, wider than on the drawing: an ellipse reaches about 0.8 of the drawing's label
   width and 8 px more either side of its centre */
const BEAMER_LABEL_W = 0.8, BEAMER_LABEL_PAD = 8;
/* a level caption in TikZ, in the drawing's pixels (TIKZ_S to the cm): \scriptsize, about 4 pt a character and 10 pt a line */
const BEAMER_LEVEL_CHAR = 8.5, BEAMER_LEVEL_LINE = 20, BEAMER_LEVEL_GAP = 6;
/* the caption under the picture, in \small: about 0.16 cm a character (no line too few on the 140 captions of those frames,
   one too many on 26 of 280), 0.31 cm for its first line and 0.47 cm for each other */
const BEAMER_CAP_CHAR = 0.16, BEAMER_CAP_LINE1 = 0.31, BEAMER_CAP_LINE = 0.47;
function beamerPicCm(frames) {
  if (frames.some(f => f.panels)) {
    const box = panelPlaces(frames.flatMap(f => f.panels), 0, 0).box;
    return frames.reduce((m, f) => { const r = exportTikZPanels(f.panels, { inner: true, levels: true, alpha: f.alpha, box }); return { w: Math.max(m.w, r.widthCm), h: Math.max(m.h, r.heightCm) }; }, { w: 0, h: 0 });
  }
  return frames.reduce((m, f) => {
    const b = svgBounds(f.vm, f.layout);
    let x0 = b.minX, x1 = b.maxX, y1 = b.maxY;
    for (const n of f.vm.nodes) {
      const lp = labelParts(n.label), lw = lp ? textWidth(lp.base, 17) + textWidth(lp.sub, 12) : textWidth(n.label, 15);
      /* the level caption: "level $x$" and "$p = y$" (or "rejected") in \scriptsize under the hypothesis */
      const pv = n.p != null && Number.isFinite(parseP(n.p)) ? fmtNum(parseP(n.p)) : null;
      const chars = n.rejected ? 8 : Math.max(6 + fmtNum(Q.toNum(n.w) * (f.alpha || 0)).length, pv ? 4 + pv.length : 0);
      const hw = Math.max(n.shape === 'box' ? n.rx : Math.max(n.rx, BEAMER_LABEL_W * lw + BEAMER_LABEL_PAD), BEAMER_LEVEL_CHAR * chars / 2);
      x0 = Math.min(x0, n.x - hw); x1 = Math.max(x1, n.x + hw);
      y1 = Math.max(y1, n.y + n.ry + (n.descH || 0) + BEAMER_LEVEL_GAP + BEAMER_LEVEL_LINE * (n.rejected || !pv ? 1 : 2));
    }
    return { w: Math.max(m.w, (x1 - x0) / TIKZ_S), h: Math.max(m.h, (y1 - b.minY) / TIKZ_S) };
  }, { w: 0, h: 0 });
}
/* Review of 1.8.1 (Niamh's choice, 23 December): a frame with text pdflatex cannot print, such as Chinese, Japanese or
   Korean, is always measured. That text is set with XeLaTeX or LuaLaTeX in another font (the "% Needs" note says so), whose
   widths the estimate does not know: with Noto Sans CJK, four templates' frames ran up to 16 pt off a 16:9 slide. The text
   is read as the frame writes it (texEscape), so Greek letters, written as LaTeX maths, do not count. */
/* title (review of 1.8.2, Niamh's choice): the frame title counts too, as the frame writes it (titleTeX). Chinese, Japanese
   or Korean wraps at about 29 characters a line on 4:3, so the estimate's 40 would miss it. With no title given, as 1.8.1. */
function beamerOddText(frames, title) {
  const vms = frames.flatMap(f => f.panels ? f.panels.map(p => p.vm) : [f.vm]);
  return texCharsNote(frames.map(f => texEscape(f.caption)).concat(vms.flatMap(v => v.nodes.flatMap(n => [n.label, ...(n.desc || []), n.group || ''].map(texEscape))), title == null ? [] : [titleTeX(title)])).length > 0;
}
/* a short name for a frame's measured scale (review of 1.8.1): FNV-1a of its pictures and captions, in hex */
function beamerFitId(texts) {
  let h = 0x811c9dc5;
  for (const t of texts) for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
/* A long frame title (1.8.2): each line of a Metropolis frame title after the first takes 16.1 pt, on a 4:3 and a 16:9 slide
   alike (measured). Titles of ordinary words wrap from 52 characters on 4:3 and 67 on 16:9; all capitals from 44 and 53;
   Greek letters from 62 and 77. The estimate counts a line as 40 characters on 4:3 and 50 on 16:9 (Niamh's choice,
   23 December: cautious, so all-capital titles are allowed for), with the title's characters as typed. */
const BEAMER_TITLE_CHARS = { w43: 40, w169: 50 }, BEAMER_TITLE_LINE = 16.1 / 28.4527;
function beamerTitleLines(title, chars) { return Math.max(1, Math.ceil([...String(title || '')].length / chars)); }
/* title (1.8.2): the frame title. Each further line the estimate expects comes off the room; with none given, a title of one
   line, as up to 1.8.1 */
function beamerTooBig(frames, title) {
  const c = beamerPicCm(frames), R = BEAMER_ROOM, M = BEAMER_MARGIN;
  const capH = lineW => Math.max(...frames.map(f => BEAMER_CAP_LINE1 + BEAMER_CAP_LINE * (Math.max(1, Math.ceil(String(f.caption).length * BEAMER_CAP_CHAR / lineW)) - 1)));
  const extra = chars => title == null ? 0 : (beamerTitleLines(title, chars) - 1) * BEAMER_TITLE_LINE;
  const h = c.h * M.h + R.gap;
  return c.w * (frames.some(f => f.panels) ? M.panelW : M.w) > R.w43 || h + capH(R.w43) > R.h43 - extra(BEAMER_TITLE_CHARS.w43) || h + capH(R.w169) > R.h169 - extra(BEAMER_TITLE_CHARS.w169);
}
function exportBeamer(frames, title) {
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
  /* 1.8.2: with the frame title, so a frame near the foot of the slide with a title of two or more lines is measured too */
  const fitted = !measured && (beamerTooBig(frames, title) || beamerOddText(frames, title));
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
    /* review of 1.8.2 (Niamh's choice): the title is in the name too, since the room now depends on it; up to the 1.8.2
       candidate two frames with the same pictures and captions and different titles shared one scale */
    const fitId = beamerFitId(pics.concat(frames.map(f => f.caption), [titleTeX(title)])), fit = x => `\\csname mgsFit${fitId}${x}\\endcsname`;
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
    /* 1.8.2: the room allows for the frame title as the theme sets it. Up to 1.8.1 it allowed for a title of one line
       (BEAMER_HEAD), and each further line of a Metropolis title takes 16.1 pt, on a 4:3 and a 16:9 slide alike (measured),
       so a frame with a long title ran past the foot of the slide: with a title of two lines, 53 of 132 frames of the
       templates on a 4:3 slide and 102 on a 16:9 slide, up to 15.8 pt. LaTeX now measures the frame title, and a title of
       one line ("A"), each as the theme's frametitle template sets it, and takes the difference off the room. With a title
       of one line the difference is 0, so the room is 1.8.1's. In a theme whose template does not use \insertframetitle
       the difference is 0 too. */
    L.push('\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\edef\\mgsTitleH{\\the\\dimexpr\\ht0+\\dp0\\relax}%');
    L.push('\\begingroup\\def\\insertframetitle{A}\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\xdef\\mgsTitleOne{\\the\\dimexpr\\ht0+\\dp0\\relax}\\endgroup%');
    L.push(`\\edef\\mgsRoom{\\the\\dimexpr\\textheight-${BEAMER_HEAD}cm-\\mgsTitleH+\\mgsTitleOne-\\mgsCapH-0.5em\\relax}%`);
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
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function svgLabelText(label, x, y, size, attrs) {
  const lp = labelParts(label);
  if (lp) return `<text x="${x}" y="${y}" font-size="${size}" ${attrs}>${xmlEsc(lp.base)}<tspan font-size="${(size * 0.7).toFixed(1)}" dy="${(size * 0.28).toFixed(1)}">${xmlEsc(lp.sub)}</tspan></text>`;
  return `<text x="${x}" y="${y}" font-size="${size - 2}" ${attrs}>${xmlEsc(label)}</text>`;
}
/* A hypothesis's label in a picture (1.8.0): a round circle's two or three lines, one tspan each, at 15 px as on the drawing
   (svgLabelText writes a plain label at size - 2, 15 px); any other label exactly as before. svgStrike: the line through a
   rejected label, one per line of a round circle's label, each as wide as its line (at most 0.62 of the radius). */
function svgNodeLabel(n, attrs) {
  if (n.lines && n.lines.length > 1 && !labelParts(n.label)) return `<text x="${n.x.toFixed(1)}" font-size="15" ${attrs}>${n.lines.map((l, i) => `<tspan x="${n.x.toFixed(1)}" y="${(n.y + n.lineY[i]).toFixed(1)}">${xmlEsc(l)}</tspan>`).join('')}</text>`;
  return svgLabelText(n.label, n.x.toFixed(1), (n.y + nodeTextY(n).label).toFixed(1), 17, attrs);
}
function svgStrike(n, colour) {
  const at = (h, y) => `<line x1="${(n.x - h).toFixed(1)}" y1="${(n.y + y - 5).toFixed(1)}" x2="${(n.x + h).toFixed(1)}" y2="${(n.y + y - 5).toFixed(1)}" stroke="${colour}" stroke-width="2"/>`;
  if (n.lines && n.lines.length > 1 && !labelParts(n.label)) return n.lines.map((l, i) => at(Math.min(n.rx * 0.62, textWidth(l, 15) / 2 + 4), n.lineY[i])).join('');
  return at(n.rx * 0.62, nodeTextY(n).label);
}
/* The title above a picture and above the drawing (1.4.18): bold, 18 px, centred, wrapped to the graph's width or 480 px,
   whichever is wider. core.js has no page to measure text on, so each character's width is estimated from Helvetica
   Bold's widths (in ems, rounded up a little); a picture narrower than its longest title line is widened to fit it. */
const TITLE_SIZE = 18, TITLE_LINE = 23, TITLE_ASCENT = 14, TITLE_GAP = 16, TITLE_WRAP = 480;
function titleCharEm(c) {
  if (c === ' ') return 0.28;
  if ("ijlI.,:;'!|".includes(c)) return 0.3;
  if ('ftr()[]-/'.includes(c)) return 0.4;
  if (c === 'm' || c === 'M') return 0.89;
  if (c === 'w') return 0.78;
  if (c === 'W') return 0.95;
  if (/[A-Z]/.test(c)) return 0.73;
  if (/[0-9]/.test(c)) return 0.56;
  return 0.62;
}
function titleTextWidth(line) { let w = 0; for (const c of line) w += titleCharEm(c); return w * TITLE_SIZE; }
function titleLines(title, widthPx) {
  const t = readTitle(title);
  if (!t) return [];
  const max = Math.max(widthPx || 0, TITLE_WRAP);
  const lines = [];
  let cur = '';
  for (const w of t.split(' ')) {
    if (cur && titleTextWidth(cur + ' ' + w) > max) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}
function titleWidth(lines) { return lines.reduce((m, l) => Math.max(m, titleTextWidth(l)), 0); }
/* Panel captions of the steps picture (1.4.19): bold 14 px, wrapped at spaces to widthPx with the same width estimate
   as the title; a word longer than the width keeps a line of its own */
const CAP_SIZE = 14, CAP_LINE = 18;
/* the widest piece of a caption between ordinary spaces (non-breaking spaces hold a piece together), in px at 14 px */
function captionWordWidth(text) { return Math.max(0, ...String(text || '').split(/[ \t\r\n]+/).map(w => titleTextWidth(w) * CAP_SIZE / TITLE_SIZE)); }
function captionLines(text, widthPx) {
  const t = String(text || '').replace(/[ \t\r\n]+/g, ' ').trim();
  if (!t) return [''];
  const wid = line => titleTextWidth(line) * CAP_SIZE / TITLE_SIZE;
  const lines = [];
  let cur = '';
  for (const w of t.split(' ')) {
    if (cur && wid(cur + ' ' + w) > widthPx) { lines.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  lines.push(cur);
  return lines;
}
/* From the top of the title to the top of the graph below it */
function titleHeight(lines) { return lines.length ? TITLE_ASCENT + (lines.length - 1) * TITLE_LINE + TITLE_GAP : 0; }
/* The title lines as SVG text, centred on cx, the first line's top at top */
function svgTitle(lines, cx, top) {
  return lines.map((l, i) => `<text x="${cx.toFixed(1)}" y="${(top + TITLE_ASCENT + i * TITLE_LINE).toFixed(1)}" font-size="${TITLE_SIZE}" font-weight="700" text-anchor="middle" fill="${SVG_INK}">${xmlEsc(l)}</text>`).join('\n');
}
/* The title as LaTeX text (1.4.18), in one pass so nothing is escaped twice. Greek letters become LaTeX maths, as in the
   weight labels (exprTeX), since pdflatex stops on a Greek character in the text; an accented Greek letter (ά) is written
   as its base letter, and Greek capitals that look like Latin ones as those letters. < > | and the backslash get their
   text commands, since pdflatex's default fonts print the characters as other symbols. Used for the TikZ title and the
   beamer frame title, and from 1.4.30 for the special characters of labels, group names and captions (texEscape). */
const TITLE_GREEK = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'π': 'pi', 'ρ': 'rho', 'ς': 'varsigma', 'σ': 'sigma', 'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega', 'ϵ': 'epsilon', 'ϑ': 'vartheta', 'ϕ': 'phi', 'ϱ': 'varrho', 'ϖ': 'varpi', 'Γ': 'Gamma', 'Δ': 'Delta', 'Θ': 'Theta', 'Λ': 'Lambda', 'Ξ': 'Xi', 'Π': 'Pi', 'Σ': 'Sigma', 'Υ': 'Upsilon', 'Φ': 'Phi', 'Ψ': 'Psi', 'Ω': 'Omega' };
const TITLE_GREEK_LATIN = { 'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Χ': 'X', 'ο': 'o' };
const TITLE_TEX = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '#': '\\#', '$': '\\$', '%': '\\%', '&': '\\&', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}', '≤': '$\\le$', '≥': '$\\ge$', '≠': '$\\neq$', '−': '$-$', '×': '$\\times$', '→': '$\\to$', '–': '--', '—': '---', '✓': '$\\checkmark$', '✕': '$\\times$', 'ᵢ': '$_i$' };
/* One Greek character as LaTeX: the letter as maths, an accented letter as its base letter, a capital that looks like a
   Latin one as that letter, anything else left out (1.4.18 for the title; from 1.4.20 also for texEscape). From 1.4.24 also
   Greek Extended letters (U+1F00 to U+1FFF, for example ἀ or ά written as U+1F71), as their base letter, and ϱ and ϖ. */
function greekTeX(ch) {
  const c = ch.normalize('NFD')[0];
  return TITLE_GREEK[c] ? `$\\${TITLE_GREEK[c]}$` : TITLE_GREEK_LATIN[c] || '';
}
function titleTeX(line) {
  return String(line).replace(/[\\{}#$%&_~^<>|≤≥≠−×→–—✓✕ᵢ\u0370-\u03ff\u1f00-\u1fff]/g, ch => TITLE_TEX[ch] || greekTeX(ch));
}
/* A description in TikZ (1.4.21): as the title, and a few more symbols that stop pdflatex's default set-up; … as \dots */
const DESC_TEX = { '≈': '$\\approx$', '∞': '$\\infty$', '√': '$\\surd$', '∼': '$\\sim$', '≪': '$\\ll$', '≫': '$\\gg$', '′': '$^\\prime$', '″': '$^{\\prime\\prime}$', '…': '\\dots{}' };
function descTeX(line) { return titleTeX(line).replace(/[≈∞√∼≪≫′″…]/g, ch => DESC_TEX[ch]); }
/* Characters pdflatex can print (1.4.28). PDFLATEX_OK: besides plain ASCII, what pdflatex prints in an article with no font
   packages; PDFLATEX_T1: what it prints only with \usepackage[T1]{fontenc}. Both measured with pdfTeX 1.40.25 (TeX Live
   2023) on every code point from U+00A0 to U+2BFF and samples of other scripts, one per line. Up to 1.4.27 a label,
   description or title in Cyrillic, Chinese, Japanese or Korean, an emoji, or a symbol such as ★ or ∞ stopped pdflatex,
   and nothing in the code said why or what to use instead. */
const PDFLATEX_OK = /[\u00A0-\u00AA\u00AC-\u00BA\u00BC-\u00CF\u00D1-\u00DD\u00DF-\u00EF\u00F1-\u00FD\u00FF-\u0103\u0106-\u010F\u0112-\u0117\u011A-\u0125\u0128-\u012D\u0130-\u0137\u0139-\u013E\u0141-\u0148\u014C-\u0165\u0168-\u0171\u0174-\u017E\u0192\u01C4-\u01D4\u01E2-\u01E3\u01E6-\u01E9\u01F0\u01F4-\u01F5\u0218-\u021B\u0232-\u0233\u0237\u02C6-\u02C7\u02D8-\u02D9\u02DC-\u02DD\u0E3F\u1E02-\u1E03\u1E0D\u1E1E-\u1E21\u1E25\u1E30-\u1E31\u1E37\u1E43\u1E45\u1E47\u1E5B\u1E63\u1E6D\u1E8E-\u1E91\u1E9E\u1EF2-\u1EF3\u200C\u2010-\u2016\u2018-\u2019\u201C-\u201D\u2020-\u2022\u2026\u2030-\u2031\u203B\u203D\u2044\u204E\u2052\u20A1\u20A4\u20A6\u20A9\u20AB-\u20AC\u20B1\u2103\u2116-\u2117\u211E\u2120\u2122\u2126-\u2127\u212E\u2190-\u2193\u2329-\u232A\u2422-\u2423\u25E6\u25EF\u266A\u27E8-\u27E9\u3008-\u3009\uFB00-\uFB06]/;
const PDFLATEX_T1 = /[\u00AB\u00BB\u00D0\u00DE\u00F0\u00FE\u0104-\u0105\u0110-\u0111\u0118-\u0119\u012E-\u012F\u014A-\u014B\u0172-\u0173\u01EA-\u01EB\u02DB\u201A\u201E\u2039-\u203A]/;
/* The comment lines a picture's TeX code gets under its "% Needs" line when its text (comment lines aside) holds characters
   pdflatex cannot print: which ones, and what to compile with. None when it holds none, so that code is as in 1.4.27.
   lines: the code, as the list of lines (or groups of lines) it is built from */
function texCharsNote(lines) {
  const other = [], t1 = [], emoji = [];
  const add = (list, g) => { if (!list.includes(g)) list.push(g); };
  for (const line of lines.flatMap(x => String(x).split('\n'))) {
    if (/^\s*%/.test(line) || !/[^\x00-\x7E]/.test(line)) continue;
    for (const g of graphemes(line)) {
      if (!/[^\x00-\x7E]/.test(g)) continue;
      if (EMOJI_ONE.test(g)) { add(emoji, g); continue; }
      const bad = [...g].filter(ch => ch.codePointAt(0) > 0x7E && !PDFLATEX_OK.test(ch));
      if (bad.some(ch => !PDFLATEX_T1.test(ch))) add(other, g);
      else if (bad.length) add(t1, g);
    }
  }
  const show = list => list.slice(0, 8).join(' ') + (list.length > 8 ? ' …' : '');
  const out = [];
  if (other.length) {
    out.push(`% Some text in this picture holds characters pdflatex cannot print: ${show(other)}`);
    out.push('% Compile with XeLaTeX or LuaLaTeX instead, with \\usepackage{fontspec} and a font that has them, for example');
    out.push('% \\setmainfont{DejaVu Sans} (Latin, Greek, Cyrillic and many symbols) or \\setmainfont{Noto Sans CJK SC} (Chinese, Japanese, Korean).');
  } else if (t1.length) out.push(`% With pdflatex, some letters here need \\usepackage[T1]{fontenc}: ${show(t1)}`);
  if (emoji.length) out.push(`% Emoji stop pdflatex, and XeLaTeX leaves them out with the usual fonts: replace them with words (${show(emoji)}).`);
  return out;
}
/* A ✓ in a label, description, title or caption is written as $\checkmark$ (since 1.4.20), which comes from the amssymb
   package. beamer loads amssymb itself, but an article does not: up to 1.4.28 pdflatex stopped there with "Undefined
   control sequence", and the "% Needs" line did not say why. lines: the code, as for texCharsNote; its first line is the
   "% Needs" line. Returns that line, naming amssymb too when the code (comment lines aside) holds \checkmark (1.4.29) */
function needsLineAmssymb(lines) {
  const ams = lines.slice(1).some(x => String(x).split('\n').some(l => !/^\s*%/.test(l) && l.includes('\\checkmark')));
  return ams ? lines[0].replace('\\usepackage{tikz} and ', '\\usepackage{tikz}, \\usepackage{amssymb} and ') : lines[0];
}
function tikzTitle(lines) {
  return `\\node[anchor=south, font=\\large\\bfseries, align=center] at ([yshift=6pt]current bounding box.north) {${texLines(lines.map(titleTeX), ' \\\\ ')}};`;
}
/* Unpadded bounds of a picture: nodes, group bands, every curve and its label, and the All view's key */
function svgBounds(vm, layout) {
  const pts = [];
  for (const n of vm.nodes) pts.push([n.x - n.rx, n.y - n.ry], [n.x + n.rx, n.y + n.ry]);
  /* descriptions under the circles (1.4.21) */
  for (const n of vm.nodes) if (n.descH) pts.push([n.x - n.descW / 2, n.y + n.ry + n.descH], [n.x + n.descW / 2, n.y + n.ry + n.descH]);
  for (const b of groupBoxes(vm)) pts.push([b.x, b.y], [b.x + b.w, b.y + b.h]);
  for (const e of layout) {
    for (let t = 0; t <= 1; t += 0.1) { const p = pointAt(e, t); pts.push([p.x, p.y]); }
    pts.push([e.label.r.x, e.label.r.y], [e.label.r.x + e.label.r.w, e.label.r.y + e.label.r.h]);
  }
  const key = vm.all ? { x: Math.min(...vm.nodes.map(n => n.x - n.rx)), y: Math.max(...vm.nodes.map(n => n.y + n.ry + (n.capH || 0) + (n.descH || 0))) + 30 } : null;
  if (key) { pts.push([key.x, key.y - 8], [key.x + 160, key.y + 18 * vm.n]); }
  if (!pts.length) pts.push([0, 0], [100, 100]);
  return { key, minX: Math.min(...pts.map(p => p[0])), minY: Math.min(...pts.map(p => p[1])), maxX: Math.max(...pts.map(p => p[0])), maxY: Math.max(...pts.map(p => p[1])) };
}
const SVG_INK = '#1b1f23', SVG_GREY = '#9aa0a6', SVG_FONT = 'Helvetica, Arial, sans-serif';
/* The text of a rejected hypothesis in a picture (1.4.24): 4.5 to 1 on its fill #f1f2f3 (WCAG 2.2, 1.4.3; up to 1.4.23 it
   was SVG_GREY, 2.4 to 1). The outline and the line through the label keep SVG_GREY. */
const SVG_REJ_INK = '#6b6f74';
const SVG_DASH = ['', ' stroke-dasharray="9 5"', ' stroke-dasharray="2.5 4" stroke-linecap="round"', ' stroke-dasharray="10 4 2.5 4"'];
const SVG_LDASH = ['', ' stroke-dasharray="4 3"', ' stroke-dasharray="1.5 3"', ' stroke-dasharray="5 3 1.5 3"'];
/* The elements of a picture (no <svg> wrapper, no background). vm.all: the All view, one line style per
   component (e.comp); vm.comp: one component drawn on its own in that component's line style (a side-by-side panel). */
function svgBody(vm, layout, fmt, key) {
  const ink = SVG_INK, grey = SVG_GREY;
  const o = [];
  for (const b of groupBoxes(vm)) {
    o.push(`<rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="10" fill="${b.color || '#e9ebee'}" fill-opacity="${b.color ? 0.35 : 0.6}" stroke="${b.color || '#c4c9d0'}" stroke-opacity="0.7"/>`);
    o.push(`<text x="${(b.x + 10).toFixed(1)}" y="${(b.y + 16).toFixed(1)}" font-size="12" letter-spacing="1" fill="#5a6470">${xmlEsc(String(b.group).toUpperCase())}</text>`);
  }
  const compOf = e => (vm.all && e.comp != null ? e.comp : vm.comp != null ? vm.comp : null);
  const dashOf = e => (compOf(e) != null ? SVG_DASH[compOf(e) % 4] : '');
  for (const e of layout) o.push(`<path d="${e.d}" fill="none" stroke="${ink}" stroke-width="1.6"${dashOf(e)} marker-end="url(#ah)"/>`);
  for (const e of layout) {
    const l = e.label;
    o.push(`<rect x="${l.r.x.toFixed(1)}" y="${l.r.y.toFixed(1)}" width="${l.w.toFixed(1)}" height="${l.h}" rx="3" fill="#ffffff" stroke="${ink}" stroke-width="0.8"${compOf(e) != null ? SVG_LDASH[compOf(e) % 4] : ''}/>`);
    o.push(`<text x="${l.x.toFixed(1)}" y="${(l.y + 4.3).toFixed(1)}" font-size="12.5" text-anchor="middle" fill="${ink}">${xmlEsc(e.text)}</text>`);
  }
  for (const n of vm.nodes) {
    /* n.claimed (1.4.21): a rejected hypothesis drawn as a success, green with a tick (svgClaimed) */
    if (n.rejected && n.claimed) { o.push(...svgClaimed(n, fmt)); continue; }
    const col = n.rejected ? grey : (n.color ? textOnColor(n.color) : ink), txt = n.rejected ? SVG_REJ_INK : col, ty = nodeTextY(n);
    o.push(svgShape(n, `fill="${n.rejected ? '#f1f2f3' : (n.color || '#ffffff')}" stroke="${col}" stroke-width="1.8"${n.rejected ? ' stroke-dasharray="4 3"' : ''}`));
    o.push(svgNodeLabel(n, `text-anchor="middle" font-weight="700" fill="${txt}"`));
    const wt = n.wvec ? `(${n.wvec.map(q => fmt(q)).join(', ')})` : n.wexpr && !n.rejected ? exprDisplay(n.wexpr) : fmt(n.w);
    o.push(`<text x="${n.x.toFixed(1)}" y="${(n.y + ty.weight).toFixed(1)}" font-size="${n.wvec && wt.length > 7 ? 11 : 13}" text-anchor="middle" fill="${txt}">${xmlEsc(wt)}</text>`);
    if (n.rejected) o.push(svgStrike(n, grey));
    /* inside a coloured box the description takes the label's colour */
    o.push(...svgDesc(n, n.rejected ? SVG_REJ_INK : n.shape === 'box' && n.color ? col : SVG_MUTED));
  }
  if (key) {
    for (let k = 0; k < vm.n; k++) {
      const y = key.y + 18 * k;
      o.push(`<line x1="${key.x.toFixed(1)}" y1="${y}" x2="${(key.x + 34).toFixed(1)}" y2="${y}" stroke="${ink}" stroke-width="1.6"${SVG_DASH[k % 4]}/>`);
      o.push(`<text x="${(key.x + 42).toFixed(1)}" y="${y + 4}" font-size="12" fill="${ink}">Graph ${k + 1}${vm.c ? ` (c = ${fmt(vm.c[k])})` : ''}</text>`);
    }
  }
  return o;
}
/* A rejected hypothesis drawn as a success (1.4.21; LaLonde and Nissen, 2025, Fig. 2): light green fill, a solid green
   outline, the label and weight in ink with no line through them, and a green badge with a white tick at the top right,
   where the error badge sits on the drawing. Colour plus the tick, so colour is not the only sign (WCAG 2.2, 1.4.1). */
const SVG_OK = '#2d6a39', SVG_OK_FILL = '#e1efdf';
/* the tick inside the badge, about its centre (y down) */
const OK_TICK = [[-4, 0], [-1.2, 3], [4.2, -3.2]];
function okBadgeAt(n) { const b = badgeOffset(n); return { x: n.x + b.x, y: n.y + b.y }; }
/* The outline of a hypothesis in a picture: an ellipse (a circle for short labels), or a rounded box (1.4.21) */
function svgShape(n, attrs) {
  if (n.shape === 'box') return `<rect x="${(n.x - n.rx).toFixed(1)}" y="${(n.y - n.ry).toFixed(1)}" width="${(2 * n.rx).toFixed(1)}" height="${(2 * n.ry).toFixed(1)}" rx="${BOX_CORNER}" ${attrs}/>`;
  return `<ellipse cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" rx="${n.rx.toFixed(1)}" ry="${n.ry.toFixed(1)}" ${attrs}/>`;
}
function svgClaimed(n, fmt) {
  const ink = SVG_INK, o = [];
  const ty = nodeTextY(n);
  o.push(svgShape(n, `fill="${SVG_OK_FILL}" stroke="${SVG_OK}" stroke-width="2.6"`));
  o.push(svgNodeLabel(n, `text-anchor="middle" font-weight="700" fill="${ink}"`));
  const wt = n.wvec ? `(${n.wvec.map(q => fmt(q)).join(', ')})` : fmt(n.w);
  o.push(`<text x="${n.x.toFixed(1)}" y="${(n.y + ty.weight).toFixed(1)}" font-size="${n.wvec && wt.length > 7 ? 11 : 13}" text-anchor="middle" fill="${ink}">${xmlEsc(wt)}</text>`);
  const b = okBadgeAt(n);
  o.push(`<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="9" fill="${SVG_OK}" stroke="#ffffff" stroke-width="1.5"/>`);
  o.push(`<path d="M${OK_TICK.map(([x, y]) => `${(b.x + x).toFixed(1)},${(b.y + y).toFixed(1)}`).join(' L')}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
  o.push(...svgDesc(n, SVG_MUTED));
  return o;
}
/* The description lines under a circle (1.4.21), in col */
const SVG_MUTED = '#55606a';
function svgDesc(n, col) {
  const ty = nodeTextY(n);
  /* a white edge round the letters under a circle, as on the drawing, so an arrow leaving the circle downwards does not run
     through the text; inside a box none is needed */
  const halo = n.shape === 'box' ? '' : ' stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"';
  return (n.desc || []).map((line, i) => `<text x="${n.x.toFixed(1)}" y="${(n.y + ty.desc(i)).toFixed(1)}" font-size="${DESC_SIZE}" text-anchor="middle" fill="${col}"${halo}>${xmlEsc(line)}</text>`);
}
const svgArrowDef = () => `<defs><marker id="ah" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${SVG_INK}"/></marker></defs>`;
/* opts.title (1.4.18): drawn above the graph, the picture widened if the title is wider than the graph */
function exportSVG(vm, layout, fmt, opts = {}) {
  const b = svgBounds(vm, layout);
  const pad = 24;
  const lines = titleLines(opts.title, b.maxX - b.minX);
  let minX = b.minX - pad, W = b.maxX + pad - minX;
  const tw = titleWidth(lines) + 2 * pad;
  if (tw > W) { minX -= (tw - W) / 2; W = tw; }
  const minY = b.minY - pad - titleHeight(lines);
  const H = b.maxY + pad - minY;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${Math.ceil(H)}" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${W.toFixed(1)} ${H.toFixed(1)}" font-family="${SVG_FONT}">`);
  o.push(`<metadata>${writtenBy()}</metadata>`);
  o.push(svgArrowDef());
  o.push(`<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="#ffffff"/>`);
  o.push(...svgBody(vm, layout, fmt, b.key));
  if (lines.length) o.push(svgTitle(lines, minX + W / 2, minY + pad));
  o.push('</svg>');
  return o.join('\n');
}

/* ---------- Side by side: the component graphs of an entangled graph as separate panels ----------
   Maurer and Bretz (2013), Fig. 2, p. 1746, draws the two component graphs next to each other with the
   hypotheses in the same places; Fig. 3, p. 1747, overlays them (the app's All view). Here every component is
   drawn as an ordinary graph in that component's line style, with its name and share c under the panel. */
/* Panels in a row: two or three side by side; four as a 2 x 2 grid; more in rows of three */
function panelColumns(n) { return n <= 3 ? n : n === 4 ? 2 : 3; }
/* One view model per component, nodes in the shared positions. G: the entangled graph. st: an entangled state
   (stateFromGraph, or the test's current state) for the current weights and transitions; null for the stored
   design graph with its symbolic labels. rejected: Map id -> { wvec } (or any Map or Set of ids) for the
   hypotheses already rejected; a rejected hypothesis shows the component weight it had when rejected (wvec[k])
   when given. green (1.4.21): draw the rejected hypotheses as successes. Returns [{ vm, layout, title, c }]. */
function componentPanels(G, st, rejected, fmt, capH, green) {
  entSync(G);
  const rej = rejected || new Map();
  const info = id => (rej.has(id) && typeof rej.get === 'function' ? rej.get(id) : null);
  return G.ent.comps.map((_, k) => {
    const v = entViewGraph(G, k), cs = st ? st.ent.comps[k] : null;
    const nodes = v.nodes.map(n => {
      const r = info(n.id), isRej = rej.has(n.id);
      const w = isRej && r && r.wvec ? (r.wvec[k] || Q.ZERO) : cs ? (cs.w.get(n.id) || Q.ZERO) : n.w;
      return Object.assign({ id: n.id, label: n.label, x: n.x, y: n.y }, nodeLook(n, G), { p: n.p, color: n.color || '', group: n.group || '', wexpr: st ? '' : (n.wexpr || ''), w, rejected: isRej, claimed: !!(isRej && green), capH: capH || 0 });
    });
    const edges = cs
      ? [...cs.g.entries()].filter(([, g]) => !Q.isZero(g)).map(([key, g]) => { const [a, b] = key.split('>'); const o = v.edges.find(e => e.from === a && e.to === b); return { from: a, to: b, g, bend: o ? o.bend : null, text: fmt(g) }; })
      : v.edges.map(e => ({ from: e.from, to: e.to, g: e.g, bend: e.bend, expr: e.expr, text: e.expr ? exprDisplay(e.expr) : fmt(e.g) }));
    const vm = { nodes, edges, comp: k };
    return { vm, layout: layoutEdges(vm), title: `Graph ${k + 1} (c = ${fmt(G.ent.c[k])})`, c: G.ent.c[k] };
  });
}
/* The common box of a set of panels (so every panel is the same size) and where each panel goes */
function panelPlaces(panels, gap, labelH, minW) {
  const bs = panels.map(p => svgBounds(p.vm, p.layout));
  const box = { minX: Math.min(...bs.map(b => b.minX)), minY: Math.min(...bs.map(b => b.minY)), maxX: Math.max(...bs.map(b => b.maxX)), maxY: Math.max(...bs.map(b => b.maxY)) };
  /* minW (1.4.19, the steps picture): a panel at least this wide, the graph centred in it (inset) */
  const pad = 24, pw0 = box.maxX - box.minX + 2 * pad, pw = Math.max(pw0, minW || 0), inset = (pw - pw0) / 2, ph = box.maxY - box.minY + 2 * pad;
  const cols = panelColumns(panels.length), rows = Math.ceil(panels.length / cols);
  const at = panels.map((_, k) => ({ dx: (k % cols) * (pw + gap), dy: Math.floor(k / cols) * (ph + labelH + gap) }));
  return { box, pad, pw, ph, inset, cols, rows, at, W: cols * pw + (cols - 1) * gap, H: rows * (ph + labelH) + (rows - 1) * gap };
}
/* One SVG with every panel: the picture of each component translated into place and its title underneath.
   opts.wrap (1.4.19, the steps picture): captions wrap to the panel's width, each further line 18 px lower. Without it
   every caption is one line, as in 1.3.6. */
function exportSVGPanels(panels, fmt, opts = {}) {
  const gap = 48;
  /* with wrap, a panel is at least as wide as the longest piece of a caption that cannot break */
  const minW = opts.wrap ? Math.max(0, ...panels.map(p => captionWordWidth(p.title))) + 16 : 0;
  const pw0 = Math.max(panelPlaces(panels, gap, 28).pw, minW);
  const caps = panels.map(p => (opts.wrap ? captionLines(p.title, pw0 - 16) : [p.title]));
  const labelH = 28 + (Math.max(1, ...caps.map(c => c.length)) - 1) * CAP_LINE;
  const P = panelPlaces(panels, gap, labelH, minW);
  /* opts.title (1.4.18): above the panels, which move down (and right, if the title is wider than the panels) */
  const lines = titleLines(opts.title, P.W - 2 * P.pad);
  const top = lines.length ? 8 + titleHeight(lines) : 0, ox = Math.max(0, (titleWidth(lines) + 48 - P.W) / 2);
  const W = P.W + 2 * ox, H = P.H + top;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${Math.ceil(H)}" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" font-family="${SVG_FONT}">`);
  o.push(`<metadata>${writtenBy()}</metadata>`);
  o.push(svgArrowDef());
  o.push(`<rect x="0" y="0" width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="#ffffff"/>`);
  if (lines.length) { o.push(svgTitle(lines, W / 2, 8)); o.push(`<g transform="translate(${ox.toFixed(1)}, ${top.toFixed(1)})">`); }
  panels.forEach((p, k) => {
    const { dx, dy } = P.at[k];
    o.push(`<g transform="translate(${(dx + P.pad + P.inset - P.box.minX).toFixed(1)}, ${(dy + P.pad - P.box.minY).toFixed(1)})">`);
    o.push(...svgBody(p.vm, p.layout, fmt, null));
    o.push('</g>');
    caps[k].forEach((line, i) => o.push(`<text x="${(dx + P.pw / 2).toFixed(1)}" y="${(dy + P.ph + 18 + i * CAP_LINE).toFixed(1)}" font-size="14" font-weight="700" text-anchor="middle" fill="${SVG_INK}">${xmlEsc(line)}</text>`));
  });
  if (lines.length) o.push('</g>');
  o.push('</svg>');
  return o.join('\n');
}

/* ---------- Serialisation and share links ---------- */
/* The graph's title (1.4.18): one line of plain text, spaces collapsed, at most TITLE_MAX characters */
const TITLE_MAX = 120;
function readTitle(t) { return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) : ''; }
/* 1.5.0: the Test tab's simultaneous interval inputs, kept as typed: on each hypothesis (est, se, delta) and in G.ci
   (dir, dist, df). They are saved only when they are not blank, and the settings only when they are not the defaults
   (larger values, normal), so a graph without them saves exactly as before. Older versions ignore them. */
const CI_KEYS = ['est', 'se', 'delta'];
/* A typed number: null when blank, NaN when not a number. A typographic minus is read as a minus. */
function ciNum(s) { const t = String(s == null ? '' : s).trim().replace(/−/g, '-'); if (t === '') return null; const x = Number(t); return Number.isFinite(x) ? x : NaN; }
/* The interval inputs for the R exports (1.5.0). null when the exports have no bounds to give: not the Bonferroni test, two-sided
   p-values, an entangled graph, a p-value missing, or no interval input at all (so those exports are as before).
   {partial: true} when an estimate, SE, null value or the degrees of freedom are missing or not numbers. Otherwise the numbers,
   the settings and the Sketchpad's own bounds (simultaneousBounds), for a comment to compare with. */
function ciExport(G) {
  if (isEntangled(G) || (G.test || defaultTest()).type !== 'bonferroni' || G.sided === 'two' || !pVector(G)) return null;
  if (!G.nodes.some(n => CI_KEYS.some(k => n[k]))) return null;
  const s = ciSettingsOut(G.ci) || { dir: 'greater', dist: 'normal', df: '' };
  const est = G.nodes.map(n => ciNum(n.est)), se = G.nodes.map(n => ciNum(n.se)), delta = G.nodes.map(n => { const v = ciNum(n.delta); return v == null ? 0 : v; });
  const df = s.dist === 't' ? ciNum(s.df) : null;
  if (est.some(x => !Number.isFinite(x)) || se.some(x => !(x > 0)) || delta.some(x => !Number.isFinite(x)) || (s.dist === 't' && !(df > 0))) return { partial: true };
  const r = simultaneousBounds(G, id => parseP(G.nodes.find(n => n.id === id).p), G.alpha, new Map(G.nodes.map((n, i) => [n.id, { est: est[i], se: se[i], delta: delta[i] }])), { direction: s.dir, df });
  return { est, se, delta, df, less: s.dir === 'less', r, sameDelta: delta.every(d => d === delta[0]) };
}
const CI_PARTIAL_R = '\n# Simultaneous confidence bounds: an estimate, standard error, null value or the degrees of freedom in the\n# Test tab is missing or not a number, so they are left out here.\n';
/* The R lines shared by the graphicalMCP and gMCP exports (1.5.0) */
function ciRHead(G, c, how) {
  return `\n# Simultaneous one-sided ${c.less ? 'upper' : 'lower'} confidence bounds compatible with the test, ${fmtNum(100 * (1 - G.alpha), 12)}% together\n# (Bretz et al. 2009, section 3.2; Strassburger and Bretz 2008, eq. 10).\n# ${how}\n`;
}
function ciRVec(xs) { return `c(${xs.map(x => String(x)).join(', ')})`; }
function ciRCrit(c) { return c.df == null ? 'qnorm(level, lower.tail = FALSE)' : `qt(level, df = ${String(c.df)}, lower.tail = FALSE)`; }
function ciRGives(G, c) { return `# The Sketchpad gives: ${G.nodes.map(n => { const b = c.r.rows.get(n.id).bound; return `${n.label} ${b === -Infinity ? '-Inf' : b === Infinity ? 'Inf' : fmtNum(b, 4)}`; }).join(', ')}\n`; }
/* The bounds written out from the test's rejections and final weights: rej and fin are the R expressions for them */
function ciRByHand(G, c, rej, fin) {
  const lab = c.less ? 'upper_bound' : 'lower_bound';
  return `est <- ${ciRVec(c.est)}\nse <- ${ciRVec(c.se)}\ndelta <- ${ciRVec(c.delta)}  # null values\nw <- c(${G.nodes.map(n => rNum(n.w)).join(', ')})  # initial weights\n` +
    `crit <- function(level) ${ciRCrit(c)}\nrejected <- ${rej}\nlevel <- ${fmtNum(G.alpha, 12)} * (if (all(rejected)) w else ${fin})\n` +
    `marginal <- est ${c.less ? '+' : '-'} se * crit(level)  # ${c.less ? 'Inf' : '-Inf'} where the level is 0\n` +
    `bound <- if (all(rejected)) ${c.less ? 'pmin' : 'pmax'}(delta, marginal) else ifelse(rejected, delta, marginal)\n` +
    `data.frame(hypothesis = c(${G.nodes.map(n => rStr(n.label)).join(', ')}), rejected, level, ${lab} = bound, row.names = NULL)\n` + ciRGives(G, c);
}
function ciGraphicalMCP(G, c, pv) {
  return `\nres <- graph_test_shortcut(graph, p = ${pv}, alpha = ${fmtNum(G.alpha, 12)})\nres\n` +
    ciRHead(G, c, 'graphicalMCP has no function for them, so they are worked out here from the test\'s\n# rejections and final graph.') +
    ciRByHand(G, c, 'res$outputs$rejected', 'res$outputs$graph$hypotheses');
}
/* gMCP: simConfint() when it gives the paper's bounds: a function of the standard errors for confint (with "normal" or "t"
   it works them out from the p-values as if the null value were 0), one null value for all, and not every hypothesis
   rejected (its function branch then gives every rejected hypothesis the null value, where the paper takes the larger of
   the null value and the marginal bound). From 1.5.1 the Bonferroni graph's gMCP code never upscales (GMCP_BONF_UPSCALE),
   so the bounds are given with "Upscale weights" ticked too. Otherwise the bounds written out with getRejected() and getWeights(), which
   simConfint() itself uses. gMCP 0.8-17, R/graphMCP.R. */
function ciGMCP(G, c, pv) {
  const a = fmtNum(G.alpha, 12);
  if (c.sameDelta && !c.r.all) {
    const q = c.df == null ? 'qnorm(alpha, lower.tail = FALSE)' : `qt(alpha, df = ${String(c.df)}, lower.tail = FALSE)`;
    return `\ngMCP(graph, pvalues = ${pv}, alpha = ${a})\n` +
      ciRHead(G, c, 'With gMCP\'s simConfint(). The bounds come from a function of the standard errors: with\n# confint = "normal" or "t", simConfint() would work them out from the p-values as if the null\n# value were 0.') +
      `est <- ${ciRVec(c.est)}\nse <- ${ciRVec(c.se)}\nnames(est) <- names(se) <- c(${G.nodes.map(n => rStr(n.label)).join(', ')})\n` +
      `bound <- function(node, alpha) ${c.less ? `c(-Inf, est[[node]] + se[[node]] * ${q})` : `c(est[[node]] - se[[node]] * ${q}, Inf)`}\n` +
      `simConfint(graph, pvalues = ${pv}, confint = bound, alternative = "${c.less ? 'less' : 'greater'}", estimates = est,\n  alpha = ${a}, mu = ${String(c.delta[0])})\n` + ciRGives(G, c);
  }
  const why = [];
  if (c.r.all) why.push(`with every hypothesis rejected, its function branch gives each the null value, where\n# the paper takes the ${c.less ? 'smaller' : 'larger'} of the null value and the marginal bound`);
  if (!c.sameDelta) why.push('it takes one null value for all hypotheses');
  return `\nresult <- gMCP(graph, pvalues = ${pv}, alpha = ${a})\nresult\n` +
    ciRHead(G, c, `Worked out here from the test's rejections and final weights, not with simConfint():\n# ${why.join(';\n# ')}.`) +
    ciRByHand(G, c, 'getRejected(result)', 'getWeights(result)');
}
/* From a file or link: a string or a number, else blank */
function ciText(v) { return typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''; }
/* The settings to save, or undefined for the defaults */
function ciSettingsOut(ci) {
  if (!ci || typeof ci !== 'object') return undefined;
  const o = { dir: ci.dir === 'less' ? 'less' : 'greater', dist: ci.dist === 't' ? 't' : 'normal', df: ciText(ci.df) };
  return o.dir === 'greater' && o.dist === 'normal' && !o.df ? undefined : o;
}
function serializeGraph(G) {
  const ent = isEntangled(G);
  if (ent) entSync(G);
  /* Version 2 (entangled): the top-level hypotheses and transitions hold component 1, so an older version of the
     app opens the file as that one graph; "ent" holds every component and the component weights. */
  const v0 = ent ? entViewGraph(G, 0) : G;
  const edgeOut = e => ({ from: e.from, to: e.to, weight: Q.exact(e.g), bend: e.bend == null ? null : Math.round(e.bend * 10) / 10, expr: e.expr || undefined });
  return {
    format: 'multiplicity-graph', version: ent ? 2 : 1, generator: 'Multiplicity Graph Sketchpad ' + APP_VERSION, alpha: G.alpha, sided: G.sided === 'two' ? 'two' : 'one', note: G.note || '', title: G.title || undefined, showDesc: G.showDesc ? true : undefined, shape: G.shape === 'box' ? 'box' : undefined, round: G.round ? true : undefined,
    nodes: v0.nodes.map(n => ({ id: n.id, label: n.label, weight: Q.exact(n.w), x: Math.round(n.x), y: Math.round(n.y), p: n.p || '', color: n.color || '', desc: n.desc || '', group: n.group || '', wexpr: n.wexpr || undefined, est: n.est || undefined, se: n.se || undefined, delta: n.delta || undefined })),
    edges: v0.edges.map(edgeOut),
    vars: Object.keys(G.vars || {}).length ? Object.fromEntries(Object.entries(G.vars).map(([k, v]) => [k, Q.exact(v)])) : undefined,
    diag: ent ? [] : Object.keys(G.diag || {}).filter(k => G.diag[k] && !Q.isZero(G.diag[k])).map(k => ({ id: k, weight: Q.exact(G.diag[k]) })),
    test: serializeTest(G.test),
    ci: ciSettingsOut(G.ci),
    optimisation: !ent && G.opt ? writeOptimisationBlock(G.opt) : undefined,
    ent: ent ? {
      c: G.ent.c.map(v => Q.exact(v)),
      cexpr: (G.ent.cexpr || []).some(Boolean) ? G.ent.comps.map((_, k) => (G.ent.cexpr || [])[k] || undefined) : undefined,
      active: G.ent.active,
      comps: G.ent.comps.map((cs, k) => { const v = entViewGraph(G, k); return { nodes: v.nodes.map(n => ({ id: n.id, weight: Q.exact(n.w), wexpr: n.wexpr || undefined })), edges: v.edges.map(edgeOut) }; })
    } : undefined
  };
}
function defaultTest() { return { type: 'bonferroni', upscale: false, corr: {} }; }
function serializeTest(t) {
  if (!t || (t.type === 'bonferroni' && !t.upscale && !Object.keys(t.corr || {}).length)) return undefined;
  return { type: t.type, upscale: !!t.upscale, corr: Object.assign({}, t.corr) };
}
function deserializeTest(t, map) {
  const out = defaultTest();
  if (!t || typeof t !== 'object') return out;
  if (ownKey(TEST_TYPES, t.type)) out.type = t.type;
  out.upscale = !!t.upscale;
  for (const k of Object.keys(t.corr || {})) {
    const [a, b] = k.split('|'), ia = map ? map.get(a) : a, ib = map ? map.get(b) : b;
    const v = Number(t.corr[k]);
    if (ia && ib && Number.isFinite(v) && v >= -1 && v <= 1) out.corr[ia < ib ? ia + '|' + ib : ib + '|' + ia] = v;
  }
  return out;
}
/* Returns {G, maxId}. keepIds keeps node ids (used by undo); otherwise ids are renumbered. */
function deserializeGraph(o, keepIds, startId) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.nodes)) throw new Error('This file does not look like a saved graph (no list of hypotheses found).');
  const map = new Map(); let next = startId || 1; let maxId = 0;
  const num = (v, what) => {
    const q = typeof v === 'number' ? Q.fromNumber(v) : Q.parse(v);
    if (!q) throw new Error(`Could not read ${what} "${v}".`);
    return q;
  };
  const vars = {};
  /* __proto__ is not kept as a name (1.4.33): a weight cannot use it */
  for (const [k, v] of Object.entries(o.vars || {})) { const q = typeof v === 'number' ? Q.fromNumber(v) : Q.parse(v), name = normaliseExpr(k); if (q && name !== '__proto__') vars[name] = q; }
  /* an expression is kept only if it can be worked out (1.4.33); otherwise the stored weight stands (0 if there is none) */
  const keepExpr = x => { if (!x) return undefined; const s = normaliseExpr(x); return readableExpr(s, vars) ? s : undefined; };
  const stored = v => (v == null ? Q.ZERO : (typeof v === 'number' ? Q.fromNumber(v) : Q.parse(v)) || Q.ZERO);
  /* A list of arrows or of diagonal entries that is there but is not a list of entries refuses the file with a readable
     message (1.4.36, stress test F7). Up to 1.4.35 it gave a technical one, such as "number -1 is not iterable", or opened
     with no arrows (a string). A missing or null list still means none. */
  const listOf = (v, what) => {
    if (v == null) return [];
    if (!Array.isArray(v) || v.some(x => !x || typeof x !== 'object')) throw new Error(`This file's ${what} could not be read.`);
    return v;
  };
  const nodes = o.nodes.map((n, i) => {
    const oldId = n.id != null ? String(n.id) : 'i' + i;
    let id;
    if (keepIds) { id = oldId; const k = parseInt(String(id).replace(/\D/g, ''), 10); if (k > maxId) maxId = k; }
    else id = 'n' + (next++);
    map.set(oldId, id); map.set(String(i), id);
    const node = { id, label: oneLineLabel(String(n.label != null ? n.label : 'H' + (i + 1))), w: num(n.weight != null ? n.weight : 0, 'the weight'), x: +n.x || 0, y: +n.y || 0, p: n.p != null ? String(n.p) : '', color: validColor(n.color), desc: n.desc != null ? String(n.desc) : '', group: n.group != null ? String(n.group) : '', wexpr: keepExpr(n.wexpr) };
    for (const k of CI_KEYS) { const v = ciText(n[k]); if (v) node[k] = v; }
    return node;
  });
  const edges = [];
  for (const e of listOf(o.edges, 'list of arrows')) {
    const a = map.get(String(e.from)), b = map.get(String(e.to));
    if (!a || !b || a === b) continue;
    const ex = keepExpr(e.expr);
    const g = ex ? Q.ZERO : e.expr ? stored(e.weight) : num(e.weight, 'a transition weight');
    if (Q.isZero(g) && !ex) continue;
    edges.push({ from: a, to: b, g, bend: e.bend == null ? null : +e.bend, expr: ex });
  }
  const diag = {};
  for (const d of listOf(o.diag, 'diagonal entries')) { const id = map.get(String(d.id)); if (id) diag[id] = num(d.weight, 'a diagonal entry'); }
  const alpha = Number(o.alpha);
  const Gout = { nodes, edges, diag, alpha: alpha > 0 && alpha < 1 ? alpha : 0.025, sided: o.sided === 'two' ? 'two' : 'one', note: String(o.note || ''), title: readTitle(o.title), showDesc: o.showDesc === true, shape: o.shape === 'box' ? 'box' : undefined, round: o.round === true ? true : undefined, test: deserializeTest(o.test, map), vars };
  const ci = ciSettingsOut(o.ci); if (ci) Gout.ci = ci;
  /* Version 2: entangled components. A file with a damaged "ent" block falls back to the top-level graph. */
  if (o.ent && typeof o.ent === 'object' && Array.isArray(o.ent.comps) && o.ent.comps.length) {
    const comps = o.ent.comps.map(cs => {
      const w = {}, wexpr = {};
      for (const n of (cs && Array.isArray(cs.nodes)) ? cs.nodes : []) {
        const id = map.get(String(n.id)); if (!id) continue;
        w[id] = num(n.weight != null ? n.weight : 0, 'a component weight');
        const we = keepExpr(n.wexpr); if (we) wexpr[id] = we;
      }
      const ce = [];
      for (const e of (cs && Array.isArray(cs.edges)) ? cs.edges : []) {
        const a = map.get(String(e.from)), b = map.get(String(e.to));
        if (!a || !b || a === b) continue;
        const ex = keepExpr(e.expr);
        const g = ex ? Q.ZERO : e.expr ? stored(e.weight) : num(e.weight, 'a transition weight');
        if (Q.isZero(g) && !ex) continue;
        ce.push({ from: a, to: b, g, bend: e.bend == null ? null : +e.bend, expr: ex });
      }
      return { w, wexpr, edges: ce };
    });
    const c = comps.map((_, k) => num(Array.isArray(o.ent.c) && o.ent.c[k] != null ? o.ent.c[k] : 0, 'a component weight c'));
    const cexpr = Array.isArray(o.ent.cexpr) ? comps.map((_, k) => keepExpr(o.ent.cexpr[k])) : [];
    Gout.ent = { c, cexpr, active: 0, comps };
    const active = Math.max(0, Math.min(comps.length - 1, (+o.ent.active) | 0));
    entLoad(Gout, active, true);
  }
  evaluateGraph(Gout);
  Gout.edges = Gout.edges.filter(e => e.expr || !Q.isZero(e.g));
  if (Gout.ent) entSync(Gout);
  if (!Gout.ent && o.optimisation) { const opt = readOptimisationBlock(o.optimisation, Gout.nodes.length); if (opt) { opt.share = !!(o.optimisation && o.optimisation.share); if (!opt.graphKey) opt.graphKey = graphKey(Gout); Gout.opt = opt; } }
  return { G: Gout, maxId: keepIds ? maxId : next - 1 };
}
function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
/* Compact form so links stay short: g1 + base64url(JSON) uses only link-safe characters */
function encodeShare(G) {
  const idx = new Map(G.nodes.map((n, i) => [n.id, i]));
  const c = {
    a: G.alpha,
    n: G.nodes.map(n => { const r = [n.label, Q.exact(n.w), Math.round(n.x), Math.round(n.y), n.p || '', n.color ? n.color.slice(1) : '']; if (n.desc || n.group) r.push(n.desc || '', n.group || ''); while (r.length > 5 && r[r.length - 1] === '') r.pop(); return r; }),
    e: G.edges.map(e => [idx.get(e.from), idx.get(e.to), Q.exact(e.g), e.bend == null ? null : Math.round(e.bend)])
  };
  if (G.nodes.some(n => n.wexpr) || G.edges.some(e => e.expr)) {
    c.x = { n: G.nodes.map(n => n.wexpr || ''), e: G.edges.map(e => e.expr || ''), v: Object.fromEntries(Object.entries(G.vars || {}).map(([k, v]) => [k, Q.exact(v)])) };
  }
  const t = serializeTest(G.test);
  if (t) c.t = { type: t.type, upscale: t.upscale, corr: Object.fromEntries(Object.entries(t.corr).map(([k, v]) => [k.split('|').map(id => idx.get(id)).join('|'), v])) };
  if (G.sided === 'two') c.s = 2;
  if (G.title) c.T = G.title;
  if (G.showDesc) c.D = 1;
  if (G.shape === 'box') c.B = 1;
  if (G.round) c.R = 1;
  if (G.opt && G.opt.share && !isEntangled(G)) c.o = writeOptimisationBlock(G.opt);
  /* 1.5.0: the interval inputs, per hypothesis [estimate, SE, null value] without trailing blanks, and the settings */
  const ciRows = G.nodes.map(n => { const r = CI_KEYS.map(k => n[k] || ''); while (r.length && r[r.length - 1] === '') r.pop(); return r; }), ciSet = ciSettingsOut(G.ci);
  if (ciRows.some(r => r.length) || ciSet) { c.I = {}; if (ciRows.some(r => r.length)) c.I.n = ciRows; if (ciSet) c.I.c = ciSet; }
  if (isEntangled(G)) {
    /* Entangled components: c (component weights), a (active), k (per component: w, e and optional expressions) */
    const o = serializeGraph(G);
    c.E = {
      c: o.ent.c, a: o.ent.active,
      k: o.ent.comps.map(cs => {
        const r = { w: cs.nodes.map(n => n.weight), e: cs.edges.map(e => [idx.get(e.from), idx.get(e.to), e.weight, e.bend == null ? null : Math.round(e.bend)]) };
        if (cs.nodes.some(n => n.wexpr) || cs.edges.some(e => e.expr)) r.x = { n: cs.nodes.map(n => n.wexpr || ''), e: cs.edges.map(e => e.expr || '') };
        return r;
      })
    };
    if (o.ent.cexpr) c.E.cx = o.ent.cexpr.map(x => x || '');
    if (!c.x && Object.keys(G.vars || {}).length) c.x = { n: G.nodes.map(() => ''), e: G.edges.map(() => ''), v: Object.fromEntries(Object.entries(G.vars).map(([k, v]) => [k, Q.exact(v)])) };
  }
  return 'g1' + b64urlEncode(JSON.stringify(c));
}
function decodeShare(token) {
  if (!/^g1[A-Za-z0-9_-]+$/.test(token)) throw new Error('Not a graph link.');
  let c;
  try { c = JSON.parse(b64urlDecode(token.slice(2))); } catch (e) { throw new Error('This link or share code is damaged: it does not decode to a graph.'); }
  if (!c || typeof c !== 'object' || !Array.isArray(c.n) || !Array.isArray(c.e) || c.n.some(r => !Array.isArray(r)) || c.e.some(r => !Array.isArray(r))) throw new Error('This link or share code is damaged: it does not decode to a graph.');
  const out = {
    format: 'multiplicity-graph', alpha: c.a, test: c.t, sided: c.s === 2 ? 'two' : 'one', title: typeof c.T === 'string' ? c.T : undefined, showDesc: c.D === 1 ? true : undefined, shape: c.B === 1 ? 'box' : undefined, round: c.R === 1 ? true : undefined,
    nodes: c.n.map((r, i) => ({ id: String(i), label: r[0], weight: r[1], x: r[2], y: r[3], p: r[4], color: r[5] ? '#' + r[5] : '', desc: r[6] || '', group: r[7] || '', wexpr: c.x && c.x.n[i] ? c.x.n[i] : undefined })),
    edges: c.e.map((r, k) => ({ from: String(r[0]), to: String(r[1]), weight: r[2], bend: r[3], expr: c.x && c.x.e[k] ? c.x.e[k] : undefined })),
    vars: c.x ? c.x.v : undefined,
    optimisation: c.o && typeof c.o === 'object' ? c.o : undefined,
    ci: c.I && typeof c.I === 'object' ? c.I.c : undefined
  };
  const ciRows = c.I && typeof c.I === 'object' && Array.isArray(c.I.n) ? c.I.n : null;
  if (ciRows) out.nodes.forEach((n, i) => { const r = ciRows[i]; if (Array.isArray(r)) CI_KEYS.forEach((k, j) => { if (r[j] != null) n[k] = r[j]; }); });
  if (c.E && typeof c.E === 'object' && Array.isArray(c.E.k) && c.E.k.length) {
    out.version = 2;
    out.ent = {
      c: Array.isArray(c.E.c) ? c.E.c : [], cexpr: Array.isArray(c.E.cx) ? c.E.cx.map(x => x || undefined) : undefined, active: c.E.a | 0,
      comps: c.E.k.map(r => ({
        nodes: (Array.isArray(r.w) ? r.w : []).map((w, i) => ({ id: String(i), weight: w, wexpr: r.x && r.x.n[i] ? r.x.n[i] : undefined })),
        edges: (Array.isArray(r.e) ? r.e : []).map((e, k) => ({ from: String(e[0]), to: String(e[1]), weight: e[2], bend: e[3], expr: r.x && r.x.e[k] ? r.x.e[k] : undefined }))
      }))
    };
  }
  return out;
}

/* ---------- Templates ---------- */
const TEMPLATES = {
  holm: {
    name: 'Bonferroni-Holm (3 hypotheses)',
    note: 'Bonferroni-Holm with three hypotheses: equal weights of 1/3, and each hypothesis passes its level equally to the other two.',
    nodes: [['H1', '1/3', 0, 0], ['H2', '1/3', 260, 0], ['H3', '1/3', 130, 210]],
    edges: [[0, 1, '1/2'], [0, 2, '1/2'], [1, 0, '1/2'], [1, 2, '1/2'], [2, 0, '1/2'], [2, 1, '1/2']]
  },
  fixed: {
    name: 'Fixed sequence (3 hypotheses)',
    note: 'Fixed-sequence (hierarchical) testing (Maurer, Hothorn and Lehmacher, 1995; Westfall and Krishen, 2001; graph as in Bretz et al., 2009, Fig. 6): H1 gets all of alpha, and each later hypothesis is tested only after the one before it is rejected. The order is the whole design, since a hypothesis placed after one that fails can never be tested, whatever its p-value. Choose the order from clinical priority and expected effect sizes, and check it by simulation in the Power tab. With poor estimates of the effects, a Holm graph is often safer (Zhang, Wang and Troendle, 2015, section 4; Paux and Dmitrienko, 2018, section 4.2).',
    nodes: [['H1', '1', 0, 0], ['H2', '0', 220, 0], ['H3', '0', 440, 0]],
    edges: [[0, 1, '1'], [1, 2, '1']]
  },
  fallback: {
    name: 'Fallback (3 hypotheses)',
    note: 'Fallback procedure (Wiens, 2003, who called it the fixed sequence Bonferroni procedure; named and proved for any number of hypotheses by Wiens and Dmitrienko, 2005; graph as in Bretz et al., 2009, section 2.3). Alpha is split across the hypotheses up front, and a rejected hypothesis passes its level to the next one in the sequence. The level of the last hypothesis is lost if it is rejected while earlier ones are still open. See the improved fallback templates.',
    nodes: [['H1', '1/3', 0, 0], ['H2', '1/3', 220, 0], ['H3', '1/3', 440, 0]],
    edges: [[0, 1, '1'], [1, 2, '1']]
  },
  parallel: {
    name: 'Two primary + two secondary (parallel gatekeeping)',
    note: 'Parallel gatekeeping (Dmitrienko, Offen and Westfall, 2003, Table I; drawn as in Bretz et al., 2009, Fig. 2; gMCP: parallelGatekeeping): H1 and H2 are the primary family, H3 and H4 the secondary family. The secondary hypotheses get weight only once a primary hypothesis is rejected. This graph is not alpha-exhaustive. See the improved version with ε edges. Published power comparisons labelled "Bonferroni gatekeeping" often use that ε-improved version (Bretz et al., 2009, Fig. 12), which is the improved parallel gatekeeping template here, so their numbers can differ from this graph\'s. With the weighted Simes test, the Simes columns of Dmitrienko, Offen and Westfall (2003, Table III) and Chen et al. (2005, Tables I and IV) need Upscale on, or the improved parallel template with a small ε. The Bonferroni columns need neither.',
    nodes: [['H1', '1/2', 0, 0], ['H2', '1/2', 280, 0], ['H3', '0', 0, 210], ['H4', '0', 280, 210]],
    edges: [[0, 2, '1/2'], [0, 3, '1/2'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 3, '1'], [3, 2, '1']]
  },
  bretz: {
    name: 'Two doses, two endpoints (Maurer et al., 2011, simple successive II)',
    note: 'Two doses compared with control on a primary and a secondary endpoint. H1, H2: dose 1 and dose 2 on the primary endpoint. H3, H4: the same doses on the secondary endpoint. Each secondary hypothesis is tested only after its own dose succeeds on the primary endpoint. Figure 2(b) of Maurer, Glimm and Bretz (2011), also Figure 6 of Bretz, Maurer and Hommel (2011) with γ₁ = γ₂ = 1/2 (gMCP: simpleSuccessiveII).',
    nodes: [['H1', '1/2', 0, 0], ['H2', '1/2', 280, 0], ['H3', '0', 0, 210], ['H4', '0', 280, 210]],
    edges: [[0, 1, '1/2'], [0, 2, '1/2'], [1, 0, '1/2'], [1, 3, '1/2'], [2, 1, '1'], [3, 0, '1']]
  },
  bretzFig14Left: {
    name: 'Two doses, three endpoints: each dose in sequence (Bretz et al., 2009, Fig. 14 left)',
    note: 'Two doses compared with control on three ordered endpoints (Bretz et al., 2009, Fig. 14 left, p. 600, their multiple sclerosis example). H11, H12, H13: dose 1 on endpoints 1, 2 and 3. H21, H22, H23: dose 2 on the same endpoints. Each dose starts with alpha/2 on its first endpoint, and the three endpoints are tested in a fixed sequence within the dose. When a dose\'s last hypothesis is rejected, its level passes to the first hypothesis of the other dose. Alpha-exhaustive. The same graph is Fig. 4 of Minini, Paux and Dmitrienko (2026). Li and Zhou (2021, Fig. 7) work both Fig. 14 graphs through with p-values. Guilbaud and Karlsson (2011, Example 2) show that this one is the default graph of the two sequences 123456 and 456123 with weight 1/2 each.',
    nodes: [['H11', '1/2', 0, 0], ['H12', '0', 260, 0], ['H13', '0', 520, 0], ['H21', '1/2', 520, 230], ['H22', '0', 260, 230], ['H23', '0', 0, 230]],
    edges: [[0, 1, '1'], [1, 2, '1'], [2, 3, '1'], [3, 4, '1'], [4, 5, '1'], [5, 0, '1']]
  },
  bretzFig14Right: {
    name: 'Two doses, three endpoints: shared between doses (Bretz et al., 2009, Fig. 14 right)',
    note: 'Two doses compared with control on three ordered endpoints (Bretz et al., 2009, Fig. 14 right, p. 600, their multiple sclerosis example). H11, H12, H13: dose 1 on endpoints 1, 2 and 3. H21, H22, H23: dose 2 on the same endpoints. Each dose starts with alpha/2 on its first endpoint. A rejected hypothesis passes half its level to the next endpoint of its own dose and half to the first open hypothesis of the other dose (H11 and H12 to H21; H21 and H22 to H11). A dose\'s last hypothesis passes everything to the other dose. Alpha-exhaustive. The same graph is Fig. 5 of Minini, Paux and Dmitrienko (2026). Li and Zhou (2021, Fig. 7) work both Fig. 14 graphs through with p-values. It is close to, but not the same as, the six-sequence default graph of Guilbaud and Karlsson (2011, Example 2). Four of the 63 intersections differ.',
    nodes: [['H11', '1/2', 0, 0], ['H12', '0', 260, 0], ['H13', '0', 520, 0], ['H21', '1/2', 520, 230], ['H22', '0', 260, 230], ['H23', '0', 0, 230]],
    edges: [[0, 1, '1/2'], [0, 3, '1/2'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 3, '1'], [3, 0, '1/2'], [3, 4, '1/2'], [4, 5, '1/2'], [4, 0, '1/2'], [5, 0, '1']]
  }
};
Object.assign(TEMPLATES, {
  improvedParallel: {
    name: 'Improved parallel gatekeeping (Bretz et al., 2009, Fig. 12)',
    note: 'Improved parallel gatekeeping with ε edges (Bretz et al., 2009, Fig. 12; the improvement itself is from Hommel, Bretz and Maurer, 2007, and Guilbaud, 2007). As parallel gatekeeping, but a rejected secondary hypothesis passes a small share ε back to the primary family, so a primary hypothesis can still be rejected once both secondaries are (gMCP: improvedParallelGatekeeping).',
    nodes: [['H1', '1/2', 0, 0], ['H2', '1/2', 280, 0], ['H3', '0', 0, 210], ['H4', '0', 280, 210]],
    edges: [[0, 2, '1/2'], [0, 3, '1/2'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 3, '1-ε'], [2, 0, 'ε'], [3, 2, '1-ε'], [3, 1, 'ε']], groups: ['primary', 'primary', 'secondary', 'secondary']
  },
  bretz2011: {
    name: 'Bretz, Maurer and Hommel (2011): three doses, two endpoints',
    note: 'Three doses on a primary endpoint (H11, H21, H31, weights 1/3) and a secondary endpoint (H12, H22, H32). Figure 2 of Bretz, Maurer and Hommel (2011), Statistics in Medicine 30:1489-1501; gMCP: BretzEtAl2011. Their section 3.3 works through p = 0.1, 0.008, 0.005, 0.15, 0.04, 0.006 at one-sided α = 0.025 and rejects H31, H21 and H32.',
    nodes: [['H11', '1/3', 0, 0], ['H21', '1/3', 260, 0], ['H31', '1/3', 520, 0], ['H12', '0', 0, 220], ['H22', '0', 260, 220], ['H32', '0', 520, 220]],
    edges: [[0, 1, '1/2'], [0, 3, '1/2'], [1, 0, '1/3'], [1, 2, '1/3'], [1, 4, '1/3'], [2, 1, '1/2'], [2, 5, '1/2'], [3, 1, '1'], [4, 0, '1/2'], [4, 2, '1/2'], [5, 1, '1']], groups: ['primary', 'primary', 'primary', 'secondary', 'secondary', 'secondary']
  },
  xiBrockmannFig1: {
    name: 'Three doses, a primary and two secondary endpoints (Xi and Brockmann, 2026, Fig. 1)',
    note: 'Three doses compared with placebo on a primary endpoint and two secondary endpoints: the graph of a published cardiovascular outcomes trial (Xi and Brockmann, 2026, Biometrical Journal 68(6):e70205, Fig. 1, p. 3). H1, H2, H3: the primary endpoint for the highest, middle and lowest dose, with weights 0.2, 0.4 and 0.4. H4 and H5, H6 and H7, H8 and H9: the first and second secondary endpoints of each dose, in the same order; they start at 0. A rejected primary hypothesis passes most of its level to the other two doses and the rest to its own secondaries. Within a dose, the first secondary passes everything to the second, and the second passes 1 − ε back and ε to a primary hypothesis (for the lowest dose these two edges are the other way round). The trial tested H1, H2 and H3 with the weighted parametric test and all other hypotheses with the weighted Bonferroni test (p. 2). To do the same, choose the parametric test in the Test tab and enter only the correlations between H1, H2 and H3. With n₀ patients on placebo and nᵢ on dose i, the correlation of two dose comparisons is √(nᵢ/(nᵢ + n₀)) · √(nⱼ/(nⱼ + n₀)); with n₀ = 3344 and 2263, 2284 and 2170 on the doses it is about 0.40 (p. 6). The paper uses one-sided α = 0.0245 (p. 2). It also proposes a weighted Simes test within each secondary endpoint, one for H4, H6 and H8 and one for H5, H7 and H9 (pp. 2-3; section 5.3, p. 7). The Sketchpad cannot use that together with the parametric test in one graph.',
    nodes: [['H1', '0.2', 140, 0], ['H2', '0.4', 440, 0], ['H3', '0.4', 740, 0], ['H4', '0', 40, 280], ['H5', '0', 220, 280], ['H6', '0', 350, 280], ['H7', '0', 530, 280], ['H8', '0', 660, 280], ['H9', '0', 840, 280]],
    edges: [[0, 1, '0.45'], [0, 2, '0.25', -90], [0, 3, '0.27'], [0, 4, '0.03'], [1, 0, '0.07'], [1, 2, '0.63'], [1, 5, '0.27'], [1, 6, '0.03'], [2, 0, '0.07', -90], [2, 1, '0.13'], [2, 7, '0.72'], [2, 8, '0.08'],
      [3, 4, '1'], [4, 3, '1-ε'], [4, 1, 'ε'], [5, 6, '1'], [6, 5, '1-ε'], [6, 2, 'ε'], [7, 8, '1-ε'], [8, 7, '1'], [7, 1, 'ε']],
    groups: ['primary', 'primary', 'primary', 'secondary', 'secondary', 'secondary', 'secondary', 'secondary', 'secondary']
  },
  huqueAloshBhoreFig3: {
    name: 'Composite endpoint and death: noninferiority, then superiority (Huque, Alosh and Bhore, 2011, Fig. 3)',
    note: 'Noninferiority and superiority on a composite endpoint of death or hospitalisation, and on death alone (Huque, Alosh and Bhore, 2011, Journal of Biopharmaceutical Statistics 21(4):610-634, Fig. 3(a), p. 620). H1: noninferiority on the composite. H2: superiority on the composite. H3: noninferiority on death. H4: superiority on death. H1 is tested first at the full level. If it is rejected, its level is split equally between H2 and H3, since it is not known which is easier to reject (p. 620). H2 passes everything to H3. H3 passes half to H2 and half to H4. H4 passes everything back to H2. So superiority on death is tested only after noninferiority on death. After H1 and H3 are rejected, H2 has 3/4 and H4 1/4, with weight 1 each way between them (Fig. 3(d), p. 621). The figure also draws an edge from H2 to H4 with weight 0, which is left out here.',
    nodes: [['H1', '1', 0, 0], ['H2', '0', 300, 0], ['H3', '0', 0, 230], ['H4', '0', 300, 230]],
    edges: [[0, 1, '1/2'], [0, 2, '1/2'], [1, 2, '1'], [2, 1, '1/2'], [2, 3, '1/2'], [3, 1, '1']]
  },
  cavenderFig2: {
    name: 'Noninferiority at two margins, then superiority on six endpoints (Cavender et al., 2027, Fig. 2)',
    note: 'Noninferiority and then superiority in a published cardiovascular outcomes trial (Cavender et al., 2027, American Heart Journal 304:107626, Fig. 2, p. 5). H1 and H2: noninferiority on the three-point major adverse cardiovascular events (MACE) composite, with hazard ratio margins 1.8 and 1.3. H3: superiority on a four-point MACE composite that adds coronary revascularisation. H4: superiority on the three-point composite. H5: superiority on a composite of three-point MACE and heart failure events. H1 holds all of α, and H1 to H5 form a fixed sequence. When H5 is rejected, half its level goes to H6 (superiority on death from any cause) and half to H7 (superiority on a composite of cardiovascular death and heart failure events). H6 passes everything to H7. H7 passes 0.999 to H6 and 0.001 to H8 (superiority on cardiovascular death), which passes everything to H6. The weights 0.999 and 0.001 are kept as printed; they work like 1 − ε and ε. The paper uses the weighted Bonferroni-based closed test at one-sided α = 0.025 (p. 6).',
    nodes: [['H1', '1', 0, 0], ['H2', '0', 200, 0], ['H3', '0', 400, 0], ['H4', '0', 600, 0], ['H5', '0', 800, 0], ['H6', '0', 620, 220], ['H7', '0', 980, 220], ['H8', '0', 800, 380]],
    edges: [[0, 1, '1'], [1, 2, '1'], [2, 3, '1'], [3, 4, '1'], [4, 5, '1/2'], [4, 6, '1/2'], [5, 6, '1'], [6, 5, '0.999'], [6, 7, '0.001'], [7, 5, '1']]
  },
  maherSuppFig1b: {
    name: 'Two doses, a primary and two key secondary endpoints (Maher et al., 2026, supplemental Fig. 1b)',
    note: 'Two doses compared with placebo on a primary endpoint and two key secondary endpoints (Maher et al., 2026, BMJ Open Respiratory Research 13:e004324, online supplemental figure 1b; protocol p. 5). This is the graph for EU submissions. H1, H2: the primary endpoint (change in forced vital capacity) for the high and the low dose, with weights 2/3 and 1/3. H3, H4: a disease progression composite for the high and the low dose. H7, H8: the 6-minute walk distance for the high and the low dose. The labels follow the figure, which numbers the hypotheses to match its graph for other regions (supplemental figure 1a, which adds two more endpoints). H1 passes 1/4 to H2 and 3/4 to H3. H2 passes 1/2 to H3 and 1/2 to H4. H3 passes 1/2 to H2 and 1/2 to H7. H4 passes 1 to H8. H7 passes 1 to H2, and H8 passes 1 to H1. The protocol controls the familywise one-sided type I error at α = 0.025 with this graph (p. 5).',
    nodes: [['H1', '2/3', 0, 0], ['H2', '1/3', 300, 0], ['H3', '0', 0, 190], ['H4', '0', 300, 190], ['H7', '0', 0, 400], ['H8', '0', 300, 400]],
    edges: [[0, 1, '1/4'], [0, 2, '3/4'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 1, '1/2'], [2, 4, '1/2'], [3, 5, '1'], [4, 1, '1'], [5, 0, '1']],
    groups: ['primary', 'primary', 'secondary', 'secondary', 'secondary', 'secondary']
  },
  dmitrienkoB2: {
    name: 'Two doses, two endpoints: advanced chain procedure B2 (Dmitrienko and Paux, 2017, Fig. 2.12)',
    note: 'Advanced Bonferroni-based chain procedure, Procedure B2 (Dmitrienko and Paux, 2017, chapter 2 of Dmitrienko and Pulkstenis (eds), Clinical Trial Optimization Using R, Case study 2.2, Fig. 2.12 and the transition matrix T2, p. 128). Two doses compared with placebo on a primary and a key secondary endpoint. H1, H2: the primary endpoint for the high and the low dose. H3, H4: the secondary endpoint for the high and the low dose (p. 124). H1 holds all of α. It passes g1 to H2 and 1 − g1 to H3. H2 passes g2 to H3 and 1 − g2 to H4. H3 passes 1 to H2, and H4 passes 1 to H3. A secondary hypothesis can be rejected only after the primary hypothesis for the same dose (p. 129). Fig. 2.13 (p. 130) gives the levels for the testing order H1, H2, H4, H3. The defaults here are g1 = g2 = 1/2. Under the case study\'s main data model, the book\'s weighted criteria are largest at g1 = 1 and g2 = 0 (p. 142), which makes B2 the fixed sequence H1, H2, H4, H3 (Fig. 2.20, p. 144).',
    nodes: [['H1', '1', 0, 0], ['H2', '0', 300, 0], ['H3', '0', 0, 220], ['H4', '0', 300, 220]],
    edges: [[0, 1, 'g1'], [0, 2, '1-g1'], [1, 2, 'g2'], [1, 3, '1-g2'], [2, 1, '1'], [3, 2, '1']], groups: ['primary', 'primary', 'secondary', 'secondary']
  },
  successive: {
    name: 'General successive (Maurer et al., 2011)',
    note: 'Two doses and two hierarchical endpoints with free parameters γ and δ (written γ₁ and γ₂ in Maurer, Glimm and Bretz, 2011, Fig. 5, and in Bretz, Maurer and Hommel, 2011, Fig. 6; gMCP uses gamma and delta). H1 passes γ to H2 and 1−γ to its own secondary H3. H2 passes δ to H1 and 1−δ to H4. γ = δ = 1/2 gives the two doses, two endpoints template (simple successive II), and γ = δ = 0 gives simple successive I (gMCP: generalSuccessive). γ = δ = 1/3 gives the matched scheme of Chen et al. (2005, p. 1392) with minimum primary weight 2/3. With γ = δ, this graph is the Hochberg-based gatekeeping procedure that Kordzakhia et al. (2018, Table 1, p. 122) build with the enhanced mixture method, under the Bretz et al. (2011, eq. 8, p. 907) Simes test. That test uses Simes within H1, H2 and within H3, H4, and Bonferroni between them. Their truncation parameter γ is the graph\'s γ = δ. The Sketchpad does not offer that test: its Simes within groups option follows gMCP\'s rule.',
    nodes: [['H1', '1/2', 0, 0], ['H2', '1/2', 280, 0], ['H3', '0', 0, 210], ['H4', '0', 280, 210]],
    edges: [[0, 1, 'γ'], [0, 2, '1-γ'], [1, 0, 'δ'], [1, 3, '1-δ'], [2, 1, '1'], [3, 0, '1']], groups: ['primary', 'primary', 'secondary', 'secondary']
  },
  successiveI: {
    name: 'Simple successive I (Maurer et al., 2011)',
    note: 'Each primary hypothesis passes everything to its own secondary. A rejected secondary passes everything to the other primary (Maurer, Glimm and Bretz, 2011, Fig. 2(a); the same graph is Example 1 of Bretz et al., 2011; gMCP: simpleSuccessiveI). With the weighted Simes test it is the matched parallel gatekeeping of Chen et al. (2005, Table II, p. 1391), which Ouyang et al. (2020, Rules 1.1 and 2.1, pp. 594–595) state as rules. Without its two return edges (H3 → H2 and H4 → H1) it has the shape of procedure (1) of Quan et al. (2005, p. 2153), whose chains run from the higher to the lower dose on each endpoint.',
    nodes: [['H1', '1/2', 0, 0], ['H2', '1/2', 280, 0], ['H3', '0', 0, 210], ['H4', '0', 280, 210]],
    edges: [[0, 2, '1'], [1, 3, '1'], [2, 1, '1'], [3, 0, '1']], groups: ['primary', 'primary', 'secondary', 'secondary']
  },
  improvedFallbackI: {
    name: 'Improved fallback I (Wiens and Dmitrienko, 2005)',
    note: 'Alpha-exhaustive fallback (Wiens and Dmitrienko, 2005, section 3.2; Bretz et al., 2009, Fig. 7). The level of the last hypothesis is returned to the earlier ones in proportion to their initial weights (r = α₂/(α₁ + α₂) to H2 and 1 − r to H1, so 1/2 each here), so no alpha is lost. The two return transitions are stored as 1/2 and do not follow the weights. If you change the weights, re-enter the transitions as w₁/(w₁ + w₂) and w₂/(w₁ + w₂), or choose "Improved fallback I for any m" in the template picker, which works them out from the weights you type. gMCP\'s improvedFallbackI also keeps 1/2, 1/2, and graphicalMCP\'s fallback_improved_1 works them out. Any split 0 ≤ r ≤ 1 keeps the procedure valid (Huque, Dmitrienko and D\'Agostino, 2013, Fig. 4). This r is the choice of Wiens and Dmitrienko (2005).',
    nodes: [['H1', '1/3', 0, 0], ['H2', '1/3', 220, 0], ['H3', '1/3', 440, 0]],
    edges: [[0, 1, '1'], [1, 2, '1'], [2, 0, '1/2', -60], [2, 1, '1/2']]
  },
  efficacySafety: {
    name: 'Efficacy and safety for three treatments (Bretz et al., 2009, Fig. 8)',
    note: 'Three treatments, each with an efficacy hypothesis and a safety hypothesis (Bretz et al., 2009, Fig. 8, p. 594). HE1, HE2, HE3 (efficacy) share alpha equally. HS1, HS2, HS3 (safety) start at 0. A treatment\'s safety hypothesis is tested only once its efficacy hypothesis is rejected, which passes it the whole level. A rejected safety hypothesis passes its level equally to the efficacy hypotheses of the other two treatments. Alpha-exhaustive. The paper gives the graph only, with no worked numbers. Koenig et al. (2025, Fig. 5, p. 10, and Table 7, p. 11) use the same graph for a primary and a secondary endpoint with three doses against placebo.',
    nodes: [['HE1', '1/3', 0, 0], ['HE2', '1/3', 260, 0], ['HE3', '1/3', 520, 0], ['HS1', '0', 0, 230], ['HS2', '0', 260, 230], ['HS3', '0', 520, 230]],
    edges: [[0, 3, '1'], [1, 4, '1'], [2, 5, '1'], [3, 1, '1/2'], [3, 2, '1/2'], [4, 0, '1/2'], [4, 2, '1/2'], [5, 0, '1/2'], [5, 1, '1/2']], groups: ['efficacy', 'efficacy', 'efficacy', 'safety', 'safety', 'safety']
  },
  hungWang: {
    name: 'Hung and Wang (2010): non-inferiority then superiority, two endpoints',
    note: 'Non-inferiority and superiority on a primary and a secondary endpoint (Hung and Wang, 2010, Biometrical Journal 52:747-756, Fig. 1, p. 751; section 7, p. 754). H1,NI (non-inferiority on the primary endpoint) holds all of alpha. When it is rejected, a share ν goes to superiority on the primary endpoint (H1,S) and 1−ν to non-inferiority on the secondary endpoint (H2,NI). H1,S passes τ to H2,S and 1−τ to H2,NI. H2,NI passes ω to H1,S and 1−ω to H2,S. H2,S (superiority on the secondary endpoint) passes nothing on, so the graph is not alpha-exhaustive and validation shows that one warning. The paper warns (p. 754) that τ = ω = 1 lets H2,S be tested without H2,NI having been rejected, and then H2,S can never be tested unless H1,S is. More generally, H2,S can be rejected without H2,NI whenever ν > 0 and τ > 0 (Guilbaud, 2011, Biometrical Journal 53:927-937, p. 930). The defaults here are ν = τ = ω = 1/2. gMCP\'s HungEtWang2010(nu, tau, omega) has the same nodes in the same order, but puts its tau on the H1,S → H2,NI edge, the other way round from the figure. So this graph is HungEtWang2010(nu = ν, tau = 1 − τ, omega = ω). The gMCP export writes the matrix in full.',
    nodes: [['H1,NI', '1', 0, 0], ['H1,S', '0', 300, 0], ['H2,NI', '0', 0, 220], ['H2,S', '0', 300, 220]],
    edges: [[0, 1, 'ν'], [0, 2, '1-ν'], [1, 3, 'τ'], [1, 2, '1-τ'], [2, 1, 'ω'], [2, 3, '1-ω']]
  },
  improvedFallbackII: {
    name: 'Improved fallback II (Bretz et al., 2009, Fig. 11)',
    note: 'Fallback that returns a rejected level to the first hypothesis still open in the hierarchy (Bretz et al., 2009, Fig. 11, answering the criticism in Hommel and Bretz, 2008). H2 passes 1 − ε back to H1 and only ε onward to H3, so H3 receives H2\'s level only once H1 is rejected. H3 returns everything to H1 (gMCP: improvedFallbackII; graphicalMCP: fallback_improved_2).',
    nodes: [['H1', '1/3', 0, 0], ['H2', '1/3', 220, 0], ['H3', '1/3', 440, 0]],
    edges: [[0, 1, '1'], [1, 0, '1-ε'], [1, 2, 'ε'], [2, 0, '1', -60]]
  }
});
function templateJSON(key) {
  const t = TEMPLATES[key];
  return {
    format: 'multiplicity-graph', alpha: 0.025, note: t.note,
    nodes: t.nodes.map((r, i) => ({ id: String(i), label: r[0], weight: isExpr(r[1]) ? '0' : r[1], wexpr: isExpr(r[1]) ? r[1] : undefined, x: r[2], y: r[3], p: '', group: t.groups ? t.groups[i] : '' })),
    edges: t.edges.map(r => ({ from: String(r[0]), to: String(r[1]), weight: isExpr(r[2]) ? '0' : r[2], expr: isExpr(r[2]) ? r[2] : undefined, bend: r[3] == null ? null : r[3] }))
  };
}
/* Cycle graph (gMCP: cycleGraph): node i passes everything to node i + 1, the last to the first */
function cycleTemplate(m) {
  const pos = circlePositions(m);
  return {
    format: 'multiplicity-graph', alpha: 0.025, note: `Cycle graph with ${m} hypotheses: equal weights, and each hypothesis passes its whole level to the next one round the circle (gMCP: cycleGraph).`,
    nodes: pos.map((p, i) => ({ id: String(i), label: 'H' + (i + 1), weight: `1/${m}`, x: p.x, y: p.y, p: '' })),
    edges: Array.from({ length: m }, (_, i) => ({ from: String(i), to: String((i + 1) % m), weight: '1', bend: null }))
  };
}
/* Truncated Holm (gMCP: truncatedHolm): Holm on H1, H2 with a share 1 - gamma passed to the secondary pair */
function truncatedHolmTemplate() {
  return {
    format: 'multiplicity-graph', alpha: 0.025, note: 'Truncated Holm (Dmitrienko, Tamhane and Wiens, 2008, eq. 6; Bretz et al., 2011, section 4.1; gMCP: truncatedHolm). The primary pair is tested with a truncated Holm procedure that keeps a share γ within the pair and passes 1−γ to the secondary pair. The secondary pair is then tested with Holm at (1−γ)α/2 or at α. γ = 0 is Bonferroni on the primaries. Dmitrienko et al. define it for γ < 1. At γ = 1 the two primaries exchange their whole level and the secondaries can never be tested, so use γ = 1−ε for Holm on the primaries. A single graph represents truncated Holm for two primary hypotheses only. More primary hypotheses need entangled graphs (Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753).',
    nodes: [{ id: '0', label: 'H1', weight: '1/2', x: 0, y: 0, p: '', group: 'primary' }, { id: '1', label: 'H2', weight: '1/2', x: 280, y: 0, p: '', group: 'primary' }, { id: '2', label: 'H3', weight: '0', x: 0, y: 210, p: '', group: 'secondary' }, { id: '3', label: 'H4', weight: '0', x: 280, y: 210, p: '', group: 'secondary' }],
    edges: [{ from: '0', to: '1', weight: '0', expr: 'γ' }, { from: '0', to: '2', weight: '0', expr: '(1-γ)/2' }, { from: '0', to: '3', weight: '0', expr: '(1-γ)/2' }, { from: '1', to: '0', weight: '0', expr: 'γ' }, { from: '1', to: '2', weight: '0', expr: '(1-γ)/2' }, { from: '1', to: '3', weight: '0', expr: '(1-γ)/2' }, { from: '2', to: '3', weight: '1' }, { from: '3', to: '2', weight: '1' }]
  };
}
/* joinGraphs: appends graph B below graph A; renames clashing labels; rescales weights if they sum to more than 1 */
function joinGraphs(A, B) {
  const a = serializeGraph(A), b = serializeGraph(B);
  const ay = a.nodes.length ? Math.max(...a.nodes.map(n => n.y)) : 0, by = b.nodes.length ? Math.min(...b.nodes.map(n => n.y)) : 0;
  const ax = a.nodes.length ? Math.min(...a.nodes.map(n => n.x)) : 0, bx = b.nodes.length ? Math.min(...b.nodes.map(n => n.x)) : 0;
  const labels = new Set(a.nodes.map(n => n.label));
  const idMap = new Map();
  b.nodes.forEach((n, i) => { const id = 'b' + i; idMap.set(n.id, id); n.id = id; n.y = n.y - by + ay + 230; n.x = n.x - bx + ax; while (labels.has(n.label)) n.label += "'"; labels.add(n.label); });
  b.edges.forEach(e => { e.from = idMap.get(e.from); e.to = idMap.get(e.to); });
  const out = { format: 'multiplicity-graph', alpha: a.alpha, note: [a.note, b.note].filter(Boolean).join(' Joined with: '), title: a.title, showDesc: a.showDesc, shape: a.shape, round: a.round, nodes: a.nodes.concat(b.nodes), edges: a.edges.concat(b.edges), diag: [], vars: Object.assign({}, b.vars || {}, a.vars || {}) };
  const tot = out.nodes.reduce((s, n) => Q.add(s, Q.parse(n.weight) || Q.ZERO), Q.ZERO);
  if (Q.cmp(tot, Q.ONE) > 0) out.nodes.forEach(n => { if (!n.wexpr) n.weight = Q.exact(Q.div(Q.parse(n.weight), tot)); });
  return out;
}
/* subgraph: keeps only the given node ids, with their weights and the transitions among them */
function subgraphOf(G, keep) {
  const o = serializeGraph(G), set = new Set(keep);
  o.nodes = o.nodes.filter(n => set.has(n.id));
  o.edges = o.edges.filter(e => set.has(e.from) && set.has(e.to));
  o.diag = (o.diag || []).filter(d => set.has(d.id));
  return o;
}

/* ---------- Built-in self-test ---------- */
function runSelfTest() {
  const res = [];
  const check = (name, fn) => {
    try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); }
    catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); }
  };
  const q = s => Q.parse(s);
  const st = (ws, edges) => ({
    ids: ws.map((_, i) => 'h' + i),
    w: new Map(ws.map((w, i) => ['h' + i, q(w)])),
    g: new Map(edges.map(([a, b, v]) => [gKey('h' + a, 'h' + b), q(v)]))
  });
  const pFrom = arr => id => arr[+id.slice(1)];
  const holmGraph = m => {
    const e = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) e.push([i, j, `1/${m - 1}`]);
    return st(Array(m).fill(`1/${m}`), e);
  };
  const holmDirect = (p, alpha) => {
    const ord = p.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const rej = new Set();
    for (let k = 0; k < ord.length; k++) { if (ord[k][0] <= alpha / (ord.length - k)) rej.add(ord[k][1]); else break; }
    return rej;
  };
  const setOf = order => new Set(order.map(id => +id.slice(1)));
  const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

  check('Fractions parse and reduce (0.25, 1/3, 2/6, 1e-3)', () =>
    Q.exact(q('0.25')) === '1/4' && Q.exact(q('1/3')) === '1/3' && Q.exact(q('2/6')) === '1/3' && Q.exact(q('1e-3')) === '1/1000' && q('abc') === null || 'parse mismatch');
  check('Exact arithmetic: 1/3 + 1/6 = 1/2', () => Q.exact(Q.add(q('1/3'), q('1/6'))) === '1/2' || 'got ' + Q.exact(Q.add(q('1/3'), q('1/6'))));
  check('Very small values and very large parts become the right number (1.4.36): 1e-20, 1.5e-18, about 1/3 and 1/30', () => {
    const near = (x, y) => Math.abs(x - y) <= 1e-14 * Math.abs(y);
    const cases = [[Q.toNum(q('1e-20')), 1e-20], [Q.toNum(q('1.5e-18')), 1.5e-18], [parseP('1e-20'), 1e-20],
      [Q.toNum(Q.make(10n ** 20n + 1n, 3n * 10n ** 20n)), 1 / 3], [Q.toNum(Q.make(-(10n ** 400n) - 1n, 3n * 10n ** 401n + 7n)), -1 / 30]];
    const bad = cases.filter(([x, y]) => !near(x, y));
    return !bad.length || 'got ' + bad.map(([x, y]) => x + ' for ' + y).join(', ');
  });
  check('Long descriptions are cut where they were before (1.4.36): 300 random lines of letters, accents, Chinese, Hangul, emoji, symbols and surrogate pairs end at the same point as with the step-by-step cut of 1.4.28 to 1.4.35', () => {
    const slow = x => {
      const dropLast = y => {
        if (EMOJI_ANY.test(y)) return graphemes(y).slice(0, -1).join('');
        const z = y.replace(/[\p{M}\u1160-\u11FF]+$/u, ''); return z.slice(0, /[\uDC00-\uDFFF]$/.test(z) ? -2 : -1);
      };
      let y = x; while (y && textWidth(y + '\u2026', DESC_SIZE) > DESC_WRAP) y = dropLast(y); return y.replace(/[\s,;:.]+$/, '') + '\u2026';
    };
    const POOL = ['a', 'b', 'e', 'i', 'l', 'm', 'w', 'W', 'H', '1', '0', ' ', ',', '.', ';', '-', 'e\u0301', '\u0301', '\u0308\u0301', '\u03B1', '\u0416', '\u4E2D', '\u6587', '\uD55C',
      '\u1100\u1161', '\u1160', '\u11A8', '\u{1F600}', '\u{1F44D}\u{1F3FD}', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', '\u{1F1EC}\u{1F1E7}', '1\uFE0F\u20E3', '\u263A\uFE0F', '\u270C',
      '\u260E', '\u2780', '\u{1D167}', 'x\u{1D167}', '\u{20000}', '\uDC00', '\u2026'];
    const r = mulberry32(20261207), bad = [];
    for (let t = 0; t < 300 && bad.length < 3; t++) {
      let x = ''; const n = 1 + Math.floor(r() * 60);
      for (let i = 0; i < n; i++) x += POOL[Math.floor(r() * POOL.length)];
      if (descCut(x) !== slow(x)) bad.push(JSON.stringify(x));
    }
    return !bad.length || 'differ for ' + bad.join(', ');
  });

  check('Holm (3): weights after rejecting H1 are 1/2, 1/2', () => {
    const s2 = rejectNode(holmGraph(3), 'h0');
    return (Q.exact(s2.w.get('h1')) === '1/2' && Q.exact(s2.w.get('h2')) === '1/2') || `got ${Q.exact(s2.w.get('h1'))}, ${Q.exact(s2.w.get('h2'))}`;
  });
  check('Holm (3): transitions after rejecting H1 are g23 = g32 = 1', () => {
    const s2 = rejectNode(holmGraph(3), 'h0');
    return (Q.exact(getg(s2, 'h1', 'h2')) === '1' && Q.exact(getg(s2, 'h2', 'h1')) === '1') || 'unexpected transitions';
  });
  check('Holm (3), alpha 0.05, p = (0.01, 0.04, 0.03): rejects H1 only', () => {
    const r = runProcedure(holmGraph(3), pFrom([0.01, 0.04, 0.03]), 0.05);
    return (r.order.length === 1 && r.order[0] === 'h0') || 'rejected ' + r.order.join(', ');
  });
  check('Holm (3), alpha 0.05, p = (0.01, 0.02, 0.04): rejects all three', () => {
    const r = runProcedure(holmGraph(3), pFrom([0.01, 0.02, 0.04]), 0.05);
    return r.order.length === 3 || 'rejected ' + r.order.length;
  });
  check('Holm boundary: p exactly equal to the local level is rejected', () => {
    const r = runProcedure(holmGraph(2), pFrom([0.0125, 0.9]), 0.025);
    return (r.order.length === 1 && r.order[0] === 'h0') || 'rejected ' + r.order.join(', ');
  });
  check('Graph matches direct Holm on 500 random p-value sets (m = 2 to 6)', () => {
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 500; k++) {
      const m = 2 + (k % 5), alpha = [0.025, 0.05, 0.1][k % 3];
      const p = Array.from({ length: m }, () => rnd() * rnd() * 0.12);
      const r = runProcedure(holmGraph(m), pFrom(p), alpha);
      if (!same(setOf(r.order), holmDirect(p, alpha))) return `mismatch at m = ${m}, p = ${p.map(x => x.toFixed(4)).join(', ')}`;
    }
    return true;
  });
  const fixed = () => st(['1', '0', '0'], [[0, 1, '1'], [1, 2, '1']]);
  check('Fixed sequence, p = (0.01, 0.03, 0.001), alpha 0.025: rejects H1 only', () => {
    const r = runProcedure(fixed(), pFrom([0.01, 0.03, 0.001]), 0.025);
    return (r.order.join() === 'h0') || 'rejected ' + r.order.join(', ');
  });
  check('Fixed sequence, p = (0.02, 0.01, 0.024), alpha 0.025: rejects all, in order', () => {
    const r = runProcedure(fixed(), pFrom([0.02, 0.01, 0.024]), 0.025);
    return (r.order.join() === 'h0,h1,h2') || 'order ' + r.order.join(', ');
  });
  check('Fixed sequence: H1 not rejected blocks everything after it', () => {
    const r = runProcedure(fixed(), pFrom([0.03, 0.0001, 0.0001]), 0.025);
    return r.order.length === 0 || 'rejected ' + r.order.join(', ');
  });
  check('Fixed sequence: weight moves fully to H2 after rejecting H1', () => {
    const s2 = rejectNode(fixed(), 'h0');
    return (Q.exact(s2.w.get('h1')) === '1' && Q.exact(s2.w.get('h2')) === '0' && Q.exact(getg(s2, 'h1', 'h2')) === '1') || 'unexpected update';
  });
  check('Two doses, two endpoints: update after rejecting H1 matches hand calculation', () => {
    const s = st(['1/2', '1/2', '0', '0'], [[0, 1, '1/2'], [0, 2, '1/2'], [1, 0, '1/2'], [1, 3, '1/2'], [2, 1, '1'], [3, 0, '1']]);
    const s2 = rejectNode(s, 'h0');
    const got = [Q.exact(s2.w.get('h1')), Q.exact(s2.w.get('h2')), Q.exact(getg(s2, 'h1', 'h2')), Q.exact(getg(s2, 'h1', 'h3')), Q.exact(getg(s2, 'h3', 'h1')), Q.exact(getg(s2, 'h3', 'h2')), Q.exact(getg(s2, 'h2', 'h1'))].join(' ');
    return got === '3/4 1/4 1/3 2/3 1/2 1/2 1' || 'got ' + got;
  });
  check('Rejected set does not depend on rejection order (300 random graphs)', () => {
    let seed = 99; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 300; k++) {
      const m = 2 + (k % 4);
      const w = Array.from({ length: m }, () => Math.floor(rnd() * 4));
      const tot = w.reduce((a, b) => a + b, 0) || 1;
      const edges = [];
      for (let i = 0; i < m; i++) {
        const raw = Array.from({ length: m }, (_, j) => (i === j ? 0 : Math.floor(rnd() * 3)));
        const rs = raw.reduce((a, b) => a + b, 0);
        raw.forEach((v, j) => { if (v) edges.push([i, j, `${v}/${rs}`]); });
      }
      const s = st(w.map(v => `${v}/${tot}`), edges);
      const p = Array.from({ length: m }, () => rnd() * 0.06);
      const first = (s0, pOf, a) => { for (const id of s0.ids) { const lv = Q.toNum(s0.w.get(id)) * a; if (pOf(id) <= lv) return { id }; } return null; };
      const last = (s0, pOf, a) => { for (const id of s0.ids.slice().reverse()) { const lv = Q.toNum(s0.w.get(id)) * a; if (pOf(id) <= lv) return { id }; } return null; };
      const A = setOf(runProcedure(s, pFrom(p), 0.05, first).order), B = setOf(runProcedure(s, pFrom(p), 0.05, last).order);
      if (!same(A, B)) return `order changed the result for graph ${k}`;
    }
    return true;
  });
  check('Updated graphs stay valid (weights sum and row sums at most 1)', () => {
    let s = holmGraph(4);
    for (const j of ['h2', 'h0']) {
      s = rejectNode(s, j);
      let tot = Q.ZERO; for (const id of s.ids) tot = Q.add(tot, s.w.get(id));
      if (Q.cmp(tot, Q.ONE) > 0) return 'weights exceed 1';
      for (const a of s.ids) { let r = Q.ZERO; for (const b of s.ids) r = Q.add(r, getg(s, a, b)); if (Q.cmp(r, Q.ONE) > 0) return 'row exceeds 1'; }
    }
    return true;
  });
  check('R import: matrix(c(...), nrow = 2, byrow = TRUE) and column-major default', () => {
    const a = parseMatrix('matrix(c(0, 1, 1/2, 0), nrow = 2, byrow = TRUE)', 2).rows;
    const b = parseMatrix('matrix(c(0, 1, 1/2, 0), nrow = 2)', 2).rows;
    return (Q.exact(a[0][1]) === '1' && Q.exact(b[0][1]) === '1/2') || 'byrow handling wrong';
  });
  check('Share link round trip keeps weights, transitions and labels', () => {
    const o = templateJSON('bretz');
    const { G } = deserializeGraph(o, false, 1);
    G.alpha = 0.025;
    const back = deserializeGraph(decodeShare(encodeShare(G)), false, 1).G;
    return (JSON.stringify(serializeGraph(back).edges) === JSON.stringify(serializeGraph(G).edges) && back.nodes.map(n => n.label + Q.exact(n.w)).join() === G.nodes.map(n => n.label + Q.exact(n.w)).join()) || 'round trip changed the graph';
  });
  check('Interval inputs (1.5.0): the estimates, SEs, null values and settings come back from the saved file, the share link and the undo copy; a graph without them saves and links exactly as before; odd values in a file are read as blank or as the defaults', () => {
    const { G } = deserializeGraph(generatedTemplate('holm', 3), false, 1);
    const bare = JSON.stringify(serializeGraph(G)), link0 = b64urlDecode(encodeShare(G).slice(2));
    if (/"(est|se|delta|ci)"/.test(bare) || /"I"/.test(link0)) return 'a graph without inputs gained fields';
    G.nodes[0].est = '0.3'; G.nodes[0].se = '0.102'; G.nodes[1].delta = '-0.1'; G.nodes[2].se = '1e-3';
    G.ci = { dir: 'less', dist: 't', df: '9' };
    const pick = g => JSON.stringify([g.nodes.map(n => [n.est || '', n.se || '', n.delta || '']), g.ci || null]);
    const want = pick(G);
    const viaFile = deserializeGraph(JSON.parse(JSON.stringify(serializeGraph(G))), false, 1).G;
    const viaLink = deserializeGraph(decodeShare(encodeShare(G)), false, 1).G;
    const viaUndo = deserializeGraph(JSON.parse(JSON.stringify(serializeGraph(G))), true).G;
    for (const [k, g] of [['file', viaFile], ['link', viaLink], ['undo', viaUndo]]) if (pick(g) !== want) return k + ': ' + pick(g);
    const o = JSON.parse(bare); o.nodes[0].est = 0.25; o.nodes[1].se = { x: 1 }; o.nodes[2].delta = ['0']; o.ci = { dir: 'up', dist: 'cauchy', df: 9 };
    const g = deserializeGraph(o, false, 1).G;
    return pick(g) === JSON.stringify([[['0.25', '', ''], ['', '', ''], ['', '', '']], { dir: 'greater', dist: 'normal', df: '9' }]) || 'odd values: ' + pick(g);
  });
  check('Interval R code (1.5.0, 1.5.1): Schmidt and Brannath (2015) Scenario 2 gives graphicalMCP code from res$outputs$rejected and res$outputs$graph$hypotheses, and gMCP simConfint() with mu = 0; Scenario 1 (all rejected) gives gMCP code written out with getRejected() and getWeights(); each names the Sketchpad\'s bounds; a missing SE gives a note instead; without inputs, with Simes or with two-sided p-values the code is as before; the SAP text names the compatible intervals for the one-sided Bonferroni graph only; from 1.5.1, with Upscale ticked the Bonferroni graph\'s gMCP code leaves upscale = TRUE out, with one comment line', () => {
    const sb = est => {
      const o = generatedTemplate('holm', 3); o.nodes.forEach((n, i) => { n.weight = ['1/2', '1/4', '1/4'][i]; });
      o.edges = [[0, 1], [1, 2]].map(([a, b]) => ({ from: o.nodes[a].id, to: o.nodes[b].id, weight: '1' }));
      const G = deserializeGraph(o, false, 1).G, se = [0.102, 0.097, 0.105];
      G.nodes.forEach((n, i) => { n.est = String(est[i]); n.se = String(se[i]); n.p = String(pnormUpper(est[i] / se[i])); });
      return G;
    };
    const copy = G => { const H = deserializeGraph(JSON.parse(JSON.stringify(serializeGraph(G))), false, 1).G; return H; };
    const strip = G => { const H = copy(G); H.nodes.forEach(n => { delete n.est; delete n.se; delete n.delta; }); delete H.ci; return H; };
    const G2 = sb([0.300, 0.190, 0.385]), G1 = sb([0.240, 0.210, 0.385]);
    const g2 = exportGraphicalMCP(G2), m2 = exportGMCP(G2), m1 = exportGMCP(G1);
    if (!g2.includes('rejected <- res$outputs$rejected\n') || !g2.includes('else res$outputs$graph$hypotheses)') || !g2.includes('# The Sketchpad gives: H1 0, H2 -0.01179, H3 0')) return 'graphicalMCP, Scenario 2';
    if (!/simConfint\(graph, pvalues = .*confint = bound, alternative = "greater"/.test(m2) || !m2.includes('mu = 0)') || !m2.includes('# The Sketchpad gives: H1 0, H2 -0.01179, H3 0')) return 'gMCP, Scenario 2';
    if (/simConfint\(graph/.test(m1) || !m1.includes('rejected <- getRejected(result)') || !m1.includes('# The Sketchpad gives: H1 0.01138, H2 0, H3 0.1227')) return 'gMCP, Scenario 1';
    const Gp = copy(G2); delete Gp.nodes[1].se;
    if (!exportGraphicalMCP(Gp).includes('missing or not a number') || /res <- |result <- /.test(exportGraphicalMCP(Gp) + exportGMCP(Gp))) return 'a missing SE';
    const B2 = strip(G2);
    if (/Simultaneous|res <- |result <- /.test(exportGraphicalMCP(B2) + exportGMCP(B2))) return 'without inputs';
    /* 1.5.1: "Upscale weights" ticked on the Bonferroni graph leaves upscale = TRUE out of the gMCP code, with one comment line;
       otherwise the code is the same as unticked, bounds included, and the graphicalMCP code is the same */
    for (const H of [G2, B2]) {
      const U = copy(H); U.test.upscale = true;
      if (/upscale = TRUE\)/.test(exportGMCP(U)) || exportGMCP(U).split(GMCP_BONF_UPSCALE).join('') !== exportGMCP(copy(H)) || exportGMCP(U).split(GMCP_BONF_UPSCALE).length !== 2 || exportGraphicalMCP(U) !== exportGraphicalMCP(copy(H))) return 'upscale';
    }
    for (const f of [G => { G.test.type = 'simes'; }, G => { G.sided = 'two'; }]) {
      const A = copy(G2), B = strip(G2); f(A); f(B);
      if (exportGraphicalMCP(A) !== exportGraphicalMCP(B) || exportGMCP(A) !== exportGMCP(B)) return 'Simes or two-sided';
      if (/Strassburger/.test(sapText(A).paragraphs.join(' '))) return 'SAP text: compatible intervals named for Simes or two-sided';
    }
    return /compatible with the testing procedure \(Strassburger and Bretz, 2008/.test(sapText(B2).paragraphs.join(' ')) || 'SAP text: no compatible intervals';
  });
  return res;
}

/* ---------- One-click fixes for validation messages ---------- */
function applyFix(G, f) {
  const clamp = q => (Q.cmp(q, Q.ZERO) < 0 ? Q.ZERO : Q.cmp(q, Q.ONE) > 0 ? Q.ONE : q);
  if (f.act === 'normW') {
    let s = Q.ZERO; for (const n of G.nodes) s = Q.add(s, n.w);
    if (Q.isZero(s)) { const eq = Q.make(1n, BigInt(G.nodes.length)); G.nodes.forEach(n => { n.w = eq; }); }
    else G.nodes.forEach(n => { n.w = Q.div(n.w, s); });
  } else if (f.act === 'clampW') {
    const n = G.nodes.find(x => x.id === f.id); if (n) n.w = clamp(n.w);
  } else if (f.act === 'clampE') {
    const e = G.edges.find(x => gKey(x.from, x.to) === f.key);
    if (e) { e.g = clamp(e.g); if (Q.isZero(e.g)) G.edges = G.edges.filter(x => x !== e); }
  } else if (f.act === 'zeroDiag') {
    delete G.diag[f.id];
  } else if (f.act === 'normRows') {
    for (const id of f.ids) {
      const outs = G.edges.filter(e => e.from === id);
      let r = Q.ZERO; for (const e of outs) r = Q.add(r, e.g);
      if (!Q.isZero(r)) outs.forEach(e => { e.g = Q.div(e.g, r); });
    }
  } else if (f.act === 'equalW') {
    const eq = Q.make(1n, BigInt(Math.max(1, G.nodes.length)));
    G.nodes.forEach(n => { n.w = eq; });
  } else if (f.act === 'equalRow') {
    const outs = G.edges.filter(e => e.from === f.id);
    if (outs.length) { const eq = Q.make(1n, BigInt(outs.length)); outs.forEach(e => { e.g = eq; }); }
  }
}

/* ---------- Adjusted p-values (Bretz et al., 2009, Algorithm 2) ---------- */
/* H_j is rejected at level alpha exactly when its adjusted p-value is <= alpha. */
function adjustedPValues(st, pOf) {
  const adj = new Map();
  let prev = 0;
  while (st.ids.length) {
    let best = null, br = Infinity;
    for (const id of st.ids) {
      const w = Q.toNum(st.w.get(id) || Q.ZERO), p = pOf(id);
      const r = w > 0 ? p / w : Infinity;
      if (best === null || r < br) { best = id; br = r; }
    }
    if (!Number.isFinite(br)) { for (const id of st.ids) adj.set(id, 1); break; }
    const q = Math.max(Math.min(br, 1), prev);
    adj.set(best, q); prev = q;
    st = rejectNode(st, best);
  }
  return adj;
}

/* ---------- Power simulation (one-sided z-tests, multivariate normal) ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normalGen(rand) {
  let spare = null;
  return function () {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u, v, s;
    do { u = rand() * 2 - 1; v = rand() * 2 - 1; s = u * u + v * v; } while (s === 0 || s >= 1);
    const f = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * f;
    return u * f;
  };
}
/* Complementary error function, fractional error below 1.2e-7 everywhere (Numerical Recipes) */
function erfc(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
const pnormUpper = z => 0.5 * erfc(z / Math.SQRT2);
/* Standard normal quantile (Acklam's algorithm, relative error about 1e-9) */
function qnorm(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const pl = 0.02425;
  let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
/* ---------- The t distribution (1.5.0, for the simultaneous confidence bounds) ----------
   lnGamma: Lanczos approximation (g = 7, nine coefficients), relative error about 1e-15 for x > 0.
   betaInc: the regularised incomplete beta function I_x(a, b) by its continued fraction (modified Lentz), as in Press,
   Teukolsky, Vetterling and Flannery (2007), Numerical Recipes, 3rd edition, section 6.4.
   ptUpper(t, df) = P(T > t) for T with df degrees of freedom (df > 0, not only whole numbers); qtUpper(g, df) is the t with
   P(T > t) = g, found by Newton's method inside a bracket. Both are checked against R's pt() and qt() in the self-tests.
   Above 1e7 degrees of freedom the normal distribution is used. */
function lnGamma(x) {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betaCF(a, b, x) {
  const tiny = 1e-300, eps = 1e-16;
  let c = 1, d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 5000; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}
function betaInc(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? front * betaCF(a, b, x) / a : 1 - front * betaCF(b, a, 1 - x) / b;
}
function ptUpper(t, df) {
  if (Number.isNaN(t)) return NaN;
  if (!(df <= 1e7)) return pnormUpper(t);
  if (t === Infinity) return 0;
  if (t === -Infinity) return 1;
  /* P(|T| > |t|) = I_x(df/2, 1/2) with x = df/(df + t^2) */
  const both = betaInc(df / 2, 0.5, df / (df + t * t));
  return t > 0 ? both / 2 : 1 - both / 2;
}
function dt(t, df) {
  return Math.exp(lnGamma((df + 1) / 2) - lnGamma(df / 2) - 0.5 * Math.log(df * Math.PI) - (df + 1) / 2 * Math.log1p(t * t / df));
}
function qtUpper(g, df) {
  if (!(g > 0)) return Infinity;
  if (g >= 1) return -Infinity;
  if (!(df <= 1e7)) return -qnorm(g);
  if (g > 0.5) return -qtUpper(1 - g, df);
  if (g === 0.5) return 0;
  /* bracket [lo, hi] with ptUpper(lo) >= g > ptUpper(hi), then Newton steps kept inside it, else bisection */
  let lo = 0, hi = Math.max(1, -qnorm(g));
  while (ptUpper(hi, df) >= g) { lo = hi; hi *= 2; if (hi > 1e300) return Infinity; }
  let t = Math.min(hi, Math.max(lo, -qnorm(g)));
  for (let it = 0; it < 200; it++) {
    const f = ptUpper(t, df) - g;
    if (f > 0) lo = t; else hi = t;
    let next = t + f / dt(t, df);
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    if (Math.abs(next - t) <= 1e-15 * Math.max(1, Math.abs(t))) return next;
    t = next;
    if (hi - lo <= 1e-15 * Math.max(1, hi)) return t;
  }
  return t;
}
/* ---------- Simultaneous confidence bounds for the Bonferroni graph (1.5.0) ----------
   Bretz, Maurer, Brannath and Posch (2009), section 3.2, pp. 595-596, from Strassburger and Bretz (2008), eq. (10),
   p. 4919. For one-sided H_i: theta_i <= delta_i, the marginal lower bound at level 1 - gamma is
   L_i(gamma) = est_i - se_i q(gamma), with q(gamma) the upper gamma quantile of the normal or t distribution. The
   Bonferroni graph is run at alpha on the p-values pOf (the Test tab's decisions):
     H_i not rejected:                L_i(alpha w_i), with w_i its weight in the final graph (a weight of 0 gives -Infinity);
     H_i rejected, not all rejected:  delta_i;
     every hypothesis rejected:       max(delta_i, L_i(alpha w_i)), with w_i the initial weight. Strassburger and Bretz
                                      (2008, p. 4920) allow any levels fixed in advance here; alpha w_i is their natural
                                      choice, and gMCP 0.8-17's. Kluge and Brannath (2026, eq. 2) state the same
                                      three cases, with any levels fixed in advance that sum to alpha (independent
                                      review, 10 December: arXiv 2605.12103v1).
   gMCP's simConfint() follows the same rule in its "normal" and "t" branch (its function branch gives every rejected
   hypothesis mu even when all are rejected). With smaller values favouring treatment (H_i: theta_i >= delta_i) the
   bounds are upper bounds, est_i + se_i q(gamma), with min in place of max.
   inputs: Map id -> { est, se, delta }, numbers; a hypothesis whose est or se is missing gets bound null.
   opts: { direction: 'greater' (default) or 'less', df: null for the normal distribution, or a number above 0 }.
   Returns { rejected: Set, all, rows: Map id -> { bound, gamma, kind, implied, beyond } }: gamma is the level used,
   kind is 'open', 'rejected' or 'all', implied is the one-sided p-value the estimate and SE give, and beyond is true when
   the bound lies strictly beyond delta (above it for 'greater'). The bounds agree with the test when beyond holds only
   for rejected hypotheses; beyond on an open hypothesis means the estimate and SE disagree with its p-value.
   Not for entangled graphs: returns { error }. */
function simultaneousBounds(G, pOf, alpha, inputs, opts = {}) {
  if (isEntangled(G)) return { error: 'Simultaneous confidence bounds are not available for entangled graphs.' };
  const less = opts.direction === 'less', df = opts.df == null ? null : Number(opts.df);
  if (df != null && !(df > 0)) return { error: 'The degrees of freedom must be a number above 0.' };
  const q = g => (df == null ? -qnorm(g) : qtUpper(g, df));
  const r = runProcedure(stateFromGraph(G), pOf, alpha);
  const rejected = new Set(r.order), all = rejected.size === G.nodes.length && G.nodes.length > 0;
  const rows = new Map();
  for (const n of G.nodes) {
    const x = inputs.get(n.id) || {}, est = Number(x.est), se = Number(x.se), delta = x.delta == null || x.delta === '' ? 0 : Number(x.delta);
    if (x.est == null || x.est === '' || x.se == null || x.se === '' || !Number.isFinite(est) || !(se > 0) || !Number.isFinite(delta)) { rows.set(n.id, { bound: null }); continue; }
    const kind = all ? 'all' : rejected.has(n.id) ? 'rejected' : 'open';
    const w = kind === 'all' ? Q.toNum(n.w) : kind === 'open' ? Q.toNum(r.final.w.get(n.id) || Q.ZERO) : 0;
    const gamma = kind === 'rejected' ? null : alpha * w;
    const marginal = gamma == null ? null : (gamma > 0 ? (less ? est + se * q(gamma) : est - se * q(gamma)) : (less ? Infinity : -Infinity));
    const bound = kind === 'rejected' ? delta : kind === 'all' ? (less ? Math.min(delta, marginal) : Math.max(delta, marginal)) : marginal;
    const zv = (est - delta) / se, tail = v => (df == null ? pnormUpper(v) : ptUpper(v, df));
    const implied = less ? tail(-zv) : tail(zv);
    rows.set(n.id, { bound, gamma, kind, implied, beyond: less ? bound < delta : bound > delta });
  }
  return { rejected, all, rows };
}
/* Lower Cholesky factor of R (row-major, m x m), or null when R is not positive definite.
   psd (1.4.0): also accept a singular but valid (positive semi-definite) matrix, as for a full population, a
   subgroup and its complement (Thomas, Bornkamp, Posch and König, 2020, p. 58). A positive definite R is factored as
   before. Otherwise R is first replaced by psdRepair(R) (null when R is not valid), and a pivot of that matrix below
   1e-10 is taken as 0: that statistic is an exact combination of the earlier ones, its column of L is 0. */
function cholesky(R, m, psd = false) {
  const L = cholRaw(R, m, false);
  if (L || !psd) return L;
  const Rp = psdRepair(R, m);
  return Rp ? cholRaw(Rp, m, true) : null;
}
function cholRaw(R, m, psd) {
  const L = new Float64Array(m * m);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j <= i; j++) {
      let s = R[i * m + j];
      for (let k = 0; k < j; k++) s -= L[i * m + k] * L[j * m + k];
      if (i === j) {
        if (s > 1e-10) L[i * m + i] = Math.sqrt(s);
        else if (psd && s >= -1e-8) L[i * m + i] = 0;
        else return null;
      } else if (L[j * m + j] > 0) L[i * m + j] = s / L[j * m + j];
      else if (Math.abs(s) <= 1e-4) L[i * m + j] = 0;
      else return null;
    }
  }
  return L;
}
/* Eigenvalues and eigenvectors of a symmetric m x m matrix (row-major) by cyclic Jacobi rotations. Returns
   {val, vec} with vec[k * m + i] the i-th entry of the k-th eigenvector. */
function symEigen(A, m) {
  const a = Float64Array.from(A), v = new Float64Array(m * m);
  for (let i = 0; i < m; i++) v[i * m + i] = 1;
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) off += a[p * m + q] * a[p * m + q];
    if (off < 1e-30) break;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) {
      const apq = a[p * m + q];
      if (Math.abs(apq) < 1e-300) continue;
      const th = (a[q * m + q] - a[p * m + p]) / (2 * apq);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
      for (let k = 0; k < m; k++) {
        const akp = a[k * m + p], akq = a[k * m + q];
        a[k * m + p] = c * akp - sn * akq; a[k * m + q] = sn * akp + c * akq;
      }
      for (let k = 0; k < m; k++) {
        const apk = a[p * m + k], aqk = a[q * m + k];
        a[p * m + k] = c * apk - sn * aqk; a[q * m + k] = sn * apk + c * aqk;
      }
      for (let k = 0; k < m; k++) {
        const vpk = v[p * m + k], vqk = v[q * m + k];
        v[p * m + k] = c * vpk - sn * vqk; v[q * m + k] = sn * vpk + c * vqk;
      }
    }
  }
  return { val: Array.from({ length: m }, (_, i) => a[i * m + i]), vec: v };
}
/* 1.4.0: the valid correlation matrix nearest a nearly singular R. Correlations rounded to six decimals move the
   eigenvalues of R by at most (m - 1) * 5e-7 (Weyl), so a singular R entered that way can have a smallest eigenvalue
   a little below 0. When the smallest eigenvalue is at least -1e-5, negative eigenvalues are set to 0 and the result
   is rescaled to a unit diagonal (Higham, 2002, IMA J Numer Anal 22:329, one projection step); below -1e-5 R is
   not valid and null is returned. R itself is returned when it is positive definite. The test does not depend on
   the order of the statistics, and every subset of a block that passes also passes (Cauchy interlacing). */
const PSD_TOL = 1e-5;
function psdRepair(R, m) {
  if (cholRaw(R, m, false)) return R;
  const { val, vec } = symEigen(R, m);
  if (!(Math.min(...val) >= -PSD_TOL)) return null;
  const P = new Float64Array(m * m);
  for (let k = 0; k < m; k++) { const l = Math.max(0, val[k]); if (l > 0) for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) P[i * m + j] += l * vec[k * m + i] * vec[k * m + j]; }
  const d = Array.from({ length: m }, (_, i) => Math.sqrt(P[i * m + i]));
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) P[i * m + j] = i === j ? 1 : Math.max(-1, Math.min(1, P[i * m + j] / (d[i] * d[j])));
  return P;
}
/* Smallest eigenvalue of a symmetric matrix */
const minEigen = (R, m) => Math.min(...symEigen(R, m).val);
/* True when L (from cholesky with psd) has a zero pivot: one statistic is an exact combination of the others */
const cholSingular = (L, m) => { for (let i = 0; i < m; i++) if (!(L[i * m + i] > 0)) return true; return false; };
function floatGraph(G) {
  const m = G.nodes.length, idx = new Map(G.nodes.map((n, i) => [n.id, i]));
  /* d: the share of its level that each hypothesis passes to nobody, 1 minus its row sum, from the exact weights (1.8.3).
     A file can hold the same arrow twice; the last one counts, as in stateFromGraph(). */
  const arrays = H => {
    const w = Float64Array.from(H.nodes.map(n => Q.toNum(n.w)));
    const g = new Float64Array(m * m), left = H.nodes.map(() => Q.ONE), last = new Map(H.edges.map(e => [idx.get(e.from) * m + idx.get(e.to), e.g]));
    for (const [at, q] of last) { const i = Math.floor(at / m); g[at] = Q.toNum(q); left[i] = Q.sub(left[i], q); }
    return { w, g, d: Float64Array.from(left.map(Q.toNum)) };
  };
  if (!isEntangled(G)) return Object.assign({ m }, arrays(G));
  /* Entangled: one array pair per component, the component weights c, and the combined weights sum_h c_h w_h
     (the active component's transitions in g, for display only) */
  const comps = G.ent.comps.map((_, k) => arrays(entViewGraph(G, k))), c = G.ent.c.map(v => Q.toNum(v));
  const w = new Float64Array(m);
  comps.forEach((cs, h) => { for (let i = 0; i < m; i++) w[i] += c[h] * cs.w[i]; });
  return { m, w, g: comps[G.ent.active].g, comps, c };
}
/* The transition matrix after H_j goes, on float arrays (Bretz et al., 2009, Algorithm 1, step 3, p. 591):
   g'_lk = (g_lk + g_lj g_jk) / (1 - g_lj g_jl). g and d (what each row passes to nobody) are changed to the new values; act
   says which hypotheses are still in, and act[j] is already 0.
   1.8.3: the divisor is added up instead. The new row, and what it passes to nobody, share out the same amount, so
   1 - g_lj g_jl = sum_k (g_lk + g_lj g_jk) + d_l + g_lj d_j, over the k that are still in, apart from l. Every term is 0 or
   more, so nothing cancels, however small ε is. Up to 1.8.2 the divisor was worked out as 1 - g_lj g_jl and read as 0 below
   1e-12. With a small ε in a graph that passes level back, such as improved fallback II, g_lj g_jl is so close to 1 that
   the difference has no correct digit, and level was lost (review of 1.8.3). */
function dropFloat(m, g, d, act, j) {
  const jm = j * m;
  for (let l = 0; l < m; l++) {
    if (!act[l]) continue;
    const lm = l * m, glj = g[lm + j], rest = d[l] + glj * d[j];
    let den = rest;
    if (glj !== 0) for (let k = 0; k < m; k++) if (act[k] && k !== l) den += (g[lm + k] += glj * g[jm + k]);
    if (glj !== 0) {
      if (den > 0) { for (let k = 0; k < m; k++) if (act[k] && k !== l) g[lm + k] /= den; d[l] = rest / den; }
      else { for (let k = 0; k < m; k++) g[lm + k] = 0; d[l] = 1; }
    }
    g[lm + j] = 0; g[lm + l] = 0;
  }
  for (let k = 0; k < m; k++) g[jm + k] = 0;
}
/* d for arrays that come without it: from the row sums, so only as exact as they are */
function leftFloat(m, g) { return Float64Array.from({ length: m }, (_, l) => { let s = 0; for (let k = 0; k < m; k++) s += g[l * m + k]; return 1 - s; }); }
/* Shortcut on float arrays for either kind of graph, or for ε infinitely small (epsLimitGraph); out[i] = 1 if H_i is rejected */
function runShortcut(fg, p, alpha, out) {
  if (fg.limit) shortcutLimit(fg, p, alpha, out);
  else if (fg.comps) shortcutFloatEntangled(fg.m, fg.comps, fg.c, p, alpha, out); else shortcutFloat(fg.m, fg.w, fg.g, p, alpha, out, fg.d);
}
/* Algorithm 1 of Maurer and Bretz (2013, p. 1743) on float arrays: test at sum_h c_h w_hi alpha, then update every
   component separately after each rejection */
function shortcutFloatEntangled(m, comps, c, p, alpha, out) {
  const n = comps.length;
  const w = comps.map(cs => cs.w.slice()), g = comps.map(cs => cs.g.slice()), d = comps.map(cs => (cs.d || leftFloat(m, cs.g)).slice());
  const act = new Uint8Array(m).fill(1), lv = new Float64Array(m);
  out.fill(0);
  for (;;) {
    for (let i = 0; i < m; i++) { let s = 0; for (let h = 0; h < n; h++) s += c[h] * w[h][i]; lv[i] = s * alpha; }
    let j = -1;
    for (let i = 0; i < m; i++) if (act[i] && lv[i] > 0 && p[i] <= lv[i] * (1 + 1e-12)) { j = i; break; }
    if (j < 0) return;
    act[j] = 0; out[j] = 1;
    for (let h = 0; h < n; h++) {
      const wj = w[h][j], gh = g[h];
      for (let l = 0; l < m; l++) if (act[l]) w[h][l] += wj * gh[j * m + l];
      dropFloat(m, gh, d[h], act, j); w[h][j] = 0;
    }
  }
}
/* Fast floating-point version of the shortcut procedure; out[i] = 1 if H_i is rejected */
function shortcutFloat(m, w0, g0, p, alpha, out, d0) {
  const w = w0.slice(), g = g0.slice(), d = (d0 || leftFloat(m, g0)).slice();
  const act = new Uint8Array(m).fill(1);
  out.fill(0);
  for (;;) {
    let j = -1;
    for (let i = 0; i < m; i++) if (act[i] && w[i] > 0 && p[i] <= w[i] * alpha * (1 + 1e-12)) { j = i; break; }
    if (j < 0) return;
    act[j] = 0; out[j] = 1;
    const wj = w[j];
    for (let l = 0; l < m; l++) if (act[l]) w[l] += wj * g[j * m + l];
    dropFloat(m, g, d, act, j); w[j] = 0;
  }
}
/* ---------- ε infinitely small (1.8.4) ----------
   ε stands for an infinitely small weight (Bretz et al., 2009, section 3.3): level passes along an ε edge only when no other
   route is open. Any number typed for ε is too large for a p-value that is small enough, and p-values fall fast as the
   number of patients grows. So the Sample size section compares with the procedure for every ε that is small enough.
   Each weight is kept as its first term, c times ε to the power k, in two arrays: 1 - ε is 1, and ε/3 is a third of ε. The
   update of the graph, added up as in dropFloat(), only adds, multiplies and divides numbers of 0 or more. Nothing cancels,
   so the first terms are enough: in a sum the lower power wins, and at equal powers the numbers add; in a product the
   powers add. A hypothesis whose weight has a power above 0 holds only what ε edges passed on early. It cannot be rejected,
   however small its p-value is. A weight of 0 has the power Infinity. */
/* G in this form, for runShortcut(). Several ε variables (ε, ε1, ...) become small in proportion, so the shares they give stay
   in the ratio that the user typed. null when G has no small ε, or when it is not valid with a smaller one, as in
   smallEpsGraph(). The first term of a weight is read off its exact values with ε at 1e-20 and at 1e-40. */
function epsLimitGraph(G) {
  const names = epsNames(G), m = G.nodes.length, pow = e => Q.make(10n ** BigInt(e), 1n);
  if (!names.length) return null;
  const top = names.map(v => G.vars[v]).reduce((a, b) => (Q.cmp(a, b) < 0 ? b : a));
  const at = e => epsCopy(G, names, v => Q.div(G.vars[v], Q.mul(top, pow(e)))), A = at(20), B = at(40);
  if (!A || !B) return null;
  const put = (x, name, i, a, b) => {
    if (Q.isZero(a) || Q.isZero(b)) return;
    const k = Math.round(Math.log10(Q.toNum(Q.div(a, b))) / 20);
    x[name][i] = Q.toNum(Q.mul(a, pow(20 * k))); x[name + 'k'][i] = k;
  };
  const exact = H => {
    const idx = new Map(H.nodes.map((n, i) => [n.id, i])), g = Array(m * m).fill(Q.ZERO), d = Array(m).fill(Q.ONE);
    for (const e of H.edges) g[idx.get(e.from) * m + idx.get(e.to)] = e.g; /* the same arrow twice: the last one counts */
    g.forEach((q, k) => { if (!Q.isZero(q)) { const i = Math.floor(k / m); d[i] = Q.sub(d[i], q); } });
    return { w: H.nodes.map(n => n.w), g, d };
  };
  const views = H => (isEntangled(H) ? H.ent.comps.map((_, k) => entViewGraph(H, k)) : [H]), VB = views(B);
  const comps = views(A).map((X, h) => {
    const x = {}, a = exact(X), b = exact(VB[h]);
    for (const n of ['w', 'g', 'd']) { x[n] = new Float64Array(a[n].length); x[n + 'k'] = new Float64Array(a[n].length).fill(Infinity); a[n].forEach((q, i) => put(x, n, i, q, b[n][i])); }
    return x;
  });
  const cs = { c: new Float64Array(comps.length), ck: new Float64Array(comps.length).fill(Infinity) };
  comps.forEach((_, h) => (isEntangled(G) ? put(cs, 'c', h, A.ent.c[h], B.ent.c[h]) : put(cs, 'c', h, Q.ONE, Q.ONE)));
  return { m, limit: true, comps, c: cs.c, ck: cs.ck };
}
/* dropFloat() on first terms: x is a component, { g, gk, d, dk } */
function dropLimit(m, x, act, j) {
  const { g, gk, d, dk } = x, jm = j * m;
  for (let l = 0; l < m; l++) {
    if (!act[l]) continue;
    const lm = l * m, a = g[lm + j], ak = gk[lm + j];
    if (a > 0) {
      let r = d[l], rk = dk[l];
      if (d[j] > 0) { const k = ak + dk[j]; if (k < rk) { r = a * d[j]; rk = k; } else if (k === rk) r += a * d[j]; }
      let den = r, denk = rk;
      for (let k = 0; k < m; k++) {
        if (!act[k] || k === l) continue;
        const at = lm + k, b = g[jm + k];
        if (b > 0) { const q = ak + gk[jm + k]; if (q < gk[at]) { g[at] = a * b; gk[at] = q; } else if (q === gk[at]) g[at] += a * b; }
        if (g[at] > 0) { if (gk[at] < denk) { den = g[at]; denk = gk[at]; } else if (gk[at] === denk) den += g[at]; }
      }
      if (den > 0) {
        for (let k = 0; k < m; k++) if (act[k] && k !== l && g[lm + k] > 0) { g[lm + k] /= den; gk[lm + k] -= denk; }
        d[l] = r / den; dk[l] = r > 0 ? rk - denk : Infinity;
      } else { for (let k = 0; k < m; k++) { g[lm + k] = 0; gk[lm + k] = Infinity; } d[l] = 1; dk[l] = 0; }
    }
    g[lm + j] = 0; gk[lm + j] = Infinity; g[lm + l] = 0; gk[lm + l] = Infinity;
  }
  for (let k = 0; k < m; k++) { g[jm + k] = 0; gk[jm + k] = Infinity; }
}
/* The shortcut on first terms, for either kind of graph */
function shortcutLimit(fg, p, alpha, out) {
  const { m, c, ck } = fg, act = new Uint8Array(m).fill(1);
  const comps = fg.comps.map(x => ({ w: x.w.slice(), wk: x.wk.slice(), g: x.g.slice(), gk: x.gk.slice(), d: x.d.slice(), dk: x.dk.slice() }));
  out.fill(0);
  for (;;) {
    let j = -1;
    for (let i = 0; i < m && j < 0; i++) {
      if (!act[i]) continue;
      let s = 0; /* what is left of its weight when ε goes to 0 */
      for (let h = 0; h < comps.length; h++) if (ck[h] + comps[h].wk[i] === 0) s += c[h] * comps[h].w[i];
      if (s > 0 && p[i] <= s * alpha * (1 + 1e-12)) j = i;
    }
    if (j < 0) return;
    act[j] = 0; out[j] = 1;
    for (const x of comps) {
      const { w, wk, g, gk } = x, jm = j * m;
      if (w[j] > 0) for (let l = 0; l < m; l++) if (act[l] && g[jm + l] > 0) { const k = wk[j] + gk[jm + l]; if (k < wk[l]) { w[l] = w[j] * g[jm + l]; wk[l] = k; } else if (k === wk[l]) w[l] += w[j] * g[jm + l]; }
      w[j] = 0; wk[j] = Infinity;
      dropLimit(m, x, act, j);
    }
  }
}
/* Runs n simulations and adds to tallies; success: {idx: [...], rule: 'any'|'all'} or null. If success.gain is a
   compiled gain function (compileGain), its value for each trial is added to tally.gain and its square to tally.gain2. */
function simulateChunk(fg, mean, L, alpha, n, norm, tally, success, tester) {
  const m = fg.m, z = new Float64Array(m), e = new Float64Array(m), p = new Float64Array(m), out = new Uint8Array(m);
  for (let s = 0; s < n; s++) {
    for (let i = 0; i < m; i++) e[i] = norm();
    for (let i = 0; i < m; i++) {
      let v = mean[i];
      for (let k = 0; k <= i; k++) v += L[i * m + k] * e[k];
      z[i] = v; p[i] = pnormUpper(v);
    }
    if (tester) tester(p, out); else runShortcut(fg, p, alpha, out);
    let cnt = 0;
    for (let i = 0; i < m; i++) { if (out[i]) { tally.rej[i]++; cnt++; } }
    if (cnt > 0) tally.any++;
    if (cnt === m) tally.all++;
    tally.total += cnt;
    if (success && success.idx && success.idx.length) {
      const ok = success.rule === 'all' ? success.idx.every(i => out[i]) : success.idx.some(i => out[i]);
      if (ok) tally.custom++;
    }
    if (success && success.gain) { const g = success.gain(out); tally.gain = (tally.gain || 0) + g; tally.gain2 = (tally.gain2 || 0) + g * g; }
    tally.n++;
  }
}

/* ---------- Comparing two graphs ---------- */
/* Paired power simulation: the same simulated trials are tested with graph A and graph B (common random
   numbers), so the difference in power is estimated with far less noise than two separate runs. Both graphs
   must list the same hypotheses; mapB[i] gives B's index of A's hypothesis i. tally: n, rejA, rejB, d10 (A rejects,
   B does not), d01 (B rejects, A does not), and the same four counts for "any", "all" and the success rule. */
function simulatePairedChunk(fgA, fgB, mapB, mean, L, alpha, n, norm, tally, success, testerA, testerB) {
  const m = fgA.m, e = new Float64Array(m), p = new Float64Array(m), pB = new Float64Array(m), outA = new Uint8Array(m), outB = new Uint8Array(m);
  for (let s = 0; s < n; s++) {
    for (let i = 0; i < m; i++) e[i] = norm();
    for (let i = 0; i < m; i++) {
      let v = mean[i];
      for (let k = 0; k <= i; k++) v += L[i * m + k] * e[k];
      p[i] = pnormUpper(v);
    }
    for (let i = 0; i < m; i++) pB[mapB[i]] = p[i];
    if (testerA) testerA(p, outA); else runShortcut(fgA, p, alpha, outA);
    if (testerB) testerB(pB, outB); else runShortcut(fgB, pB, alpha, outB);
    let cA = 0, cB = 0;
    for (let i = 0; i < m; i++) {
      const a = outA[i], b = outB[mapB[i]];
      if (a) { tally.rejA[i]++; cA++; }
      if (b) { tally.rejB[i]++; cB++; }
      if (a && !b) tally.d10[i]++; else if (b && !a) tally.d01[i]++;
    }
    const pair = (key, a, b) => { if (a) tally[key + 'A']++; if (b) tally[key + 'B']++; if (a && !b) tally[key + '10']++; else if (b && !a) tally[key + '01']++; };
    pair('any', cA > 0, cB > 0);
    pair('all', cA === m, cB === m);
    if (success && success.idx.length) {
      const okA = success.rule === 'all' ? success.idx.every(i => outA[i]) : success.idx.some(i => outA[i]);
      const okB = success.rule === 'all' ? success.idx.every(i => outB[mapB[i]]) : success.idx.some(i => outB[mapB[i]]);
      pair('custom', okA, okB);
    }
    tally.totalA += cA; tally.totalB += cB;
    tally.n++;
  }
}
function newPairedTally(m) {
  const t = { n: 0, rejA: Array(m).fill(0), rejB: Array(m).fill(0), d10: Array(m).fill(0), d01: Array(m).fill(0), totalA: 0, totalB: 0 };
  for (const k of ['any', 'all', 'custom']) { t[k + 'A'] = 0; t[k + 'B'] = 0; t[k + '10'] = 0; t[k + '01'] = 0; }
  return t;
}
/* Difference of two paired proportions, first minus second, with its standard error: d = (n10 - n01) / n,
   Var(d) = (n10 + n01) / n^2 - d^2 / n, where n10 counts trials where only the first rejects and n01 only the second. */
function pairedDiff(n10, n01, n) {
  if (!n) return { d: 0, se: 0 };
  const d = (n10 - n01) / n;
  return { d, se: Math.sqrt(Math.max(0, (n10 + n01) / (n * n) - d * d / n)) };
}
/* Matches the hypotheses of two serialized graphs by label (or by position). Returns
   { pairs: [{label, a: index or null, b: index or null}], same: every hypothesis matched both ways, mapB } */
function matchHypotheses(A, B, by = 'label') {
  const pairs = [];
  if (by === 'position') {
    const m = Math.max(A.nodes.length, B.nodes.length);
    for (let i = 0; i < m; i++) pairs.push({ label: (A.nodes[i] || B.nodes[i]).label, a: i < A.nodes.length ? i : null, b: i < B.nodes.length ? i : null });
  } else {
    const used = new Set();
    A.nodes.forEach((n, i) => { const j = B.nodes.findIndex((x, k) => !used.has(k) && x.label.trim() === n.label.trim()); if (j >= 0) used.add(j); pairs.push({ label: n.label, a: i, b: j >= 0 ? j : null }); });
    B.nodes.forEach((n, j) => { if (!used.has(j)) pairs.push({ label: n.label, a: null, b: j }); });
  }
  const same = pairs.every(p => p.a != null && p.b != null) && A.nodes.length === B.nodes.length;
  const mapB = same ? A.nodes.map((_, i) => pairs.find(p => p.a === i).b) : null;
  return { pairs, same, mapB };
}
/* Transition entries that differ between two serialized graphs, over matched hypotheses. num: Q -> number */
function transitionDiffs(A, B, pairs) {
  const q = s => (s == null ? Q.ZERO : (Q.parse(String(s)) || Q.ZERO));
  const at = (S, i, j) => { if (i == null || j == null) return null; const e = S.edges.find(x => x.from === S.nodes[i].id && x.to === S.nodes[j].id); return e ? q(e.weight) : Q.ZERO; };
  const out = [];
  for (const pf of pairs) for (const pt of pairs) {
    if (pf === pt) continue;
    const a = at(A, pf.a, pt.a), b = at(B, pf.b, pt.b);
    if (a == null || b == null) { if ((a && !Q.isZero(a)) || (b && !Q.isZero(b))) out.push({ from: pf.label, to: pt.label, a, b }); continue; }
    if (!Q.eq(a, b)) out.push({ from: pf.label, to: pt.label, a, b });
  }
  return out;
}

/* ---------- Default graphs: fixed sequences with weights (Burman, Sonesson and Guilbaud, 2009) ---------- */
/* Decomposition of a graph into fixed sequences, Maurer and Bretz (2013), Appendix A, pp. 1752-1753: a single
   graph G(w, G) equals the entangled graph E(c = w; G_h(e_h, G)), one quasi-hierarchical component per hypothesis
   with weight 1 on H_h; after H_h is rejected that component has weights g_hk with the updated transition matrix,
   and the decomposition repeats, so a sequence r = (r1, r2, ...) gets the weight w_r1 × g_r1r2 × g'_r2r3 × ...,
   the transition weights being those of the graph as updated along the sequence. The hypotheses then are tested
   at the sum of the weights of the sequences in which they come first among the unrejected ones (section 5.1,
   p. 1748), which is the default graph of Burman et al. An entangled graph decomposes component by component,
   each sequence weighted by c_h (section 5.2, pp. 1749-1750). A sequence stops early when the hypotheses after
   it would all have weight 0; its weight is then lost at its last hypothesis (the graph is not alpha-exhaustive).
   Returns { m, seqs: [{ order: [ids], c: Q, partial }], total } with the sequences sorted by weight, or null when
   m > maxM (the number of sequences is at most m!). */
function defaultGraphOf(G, maxM = 6) {
  const m = G.nodes.length;
  if (!m || m > maxM) return null;
  const st0 = stateFromGraph(G);
  const parts = st0.ent ? st0.ent.comps.map((cs, h) => ({ c: st0.ent.c[h], st: { ids: st0.ids, w: cs.w, g: cs.g } })) : [{ c: Q.ONE, st: st0 }];
  const acc = new Map();
  const emit = (order, c, partial) => {
    if (Q.isZero(c)) return;
    const key = order.join('>');
    const cur = acc.get(key);
    if (cur) cur.c = Q.add(cur.c, c); else acc.set(key, { order: order.slice(), c, partial });
  };
  const walk = (st, prefix, factor) => {
    let sum = Q.ZERO;
    for (const h of st.ids) {
      const wh = st.w.get(h) || Q.ZERO;
      if (Q.cmp(wh, Q.ZERO) <= 0) continue;
      sum = Q.add(sum, wh);
      const f = Q.mul(factor, wh), order = prefix.concat(h);
      if (st.ids.length === 1) { emit(order, f, false); continue; }
      const unit = new Map(st.ids.map(id => [id, id === h ? Q.ONE : Q.ZERO]));
      walk(rejectNode({ ids: st.ids, w: unit, g: st.g }, h), order, f);
    }
    if (prefix.length && Q.cmp(sum, Q.ONE) < 0) emit(prefix, Q.mul(factor, Q.sub(Q.ONE, sum)), true);
  };
  for (const p of parts) { if (Q.cmp(p.c, Q.ZERO) > 0) walk(p.st, [], p.c); }
  const idx = new Map(G.nodes.map((n, i) => [n.id, i]));
  const seqs = [...acc.values()].sort((a, b) => {
    const d = Q.cmp(b.c, a.c); if (d) return d;
    for (let i = 0; i < Math.min(a.order.length, b.order.length); i++) { const e = idx.get(a.order[i]) - idx.get(b.order[i]); if (e) return e; }
    return a.order.length - b.order.length;
  });
  let total = Q.ZERO; for (const s of seqs) total = Q.add(total, s.c);
  return { m, seqs, total };
}
/* The default graph as an entangled graph of fixed sequences (one component per sequence, c = its weight), keeping
   the labels, positions, colours, groups, descriptions, p-values and settings of G. Symbolic weights become numbers. */
function defaultGraphToEntangled(G, dg) {
  if (!dg || !dg.seqs.length) throw new Error('No sequence has a positive weight, so there is nothing to build.');
  const o = serializeGraph(G);
  const ids = G.nodes.map(n => n.id);
  const comps = dg.seqs.map(s => ({
    nodes: ids.map(id => ({ id, weight: id === s.order[0] ? '1' : '0' })),
    edges: s.order.slice(0, -1).map((id, k) => ({ from: id, to: s.order[k + 1], weight: '1', bend: null }))
  }));
  o.version = 2;
  o.nodes = o.nodes.map((n, i) => Object.assign({}, n, { weight: comps[0].nodes[i].weight, wexpr: undefined }));
  o.edges = comps[0].edges;
  o.vars = undefined; o.diag = [];
  o.ent = { c: dg.seqs.map(s => Q.exact(s.c)), cexpr: undefined, active: 0, comps };
  o.note = (o.note ? o.note + ' ' : '') + `Default graph: ${dg.seqs.length} fixed sequence${dg.seqs.length === 1 ? '' : 's'} with weights, from the decomposition of Maurer and Bretz (2013), Appendix A.`;
  return o;
}
/* Parses a default graph typed as one sequence per line, e.g. "H1 > H3 > H4 > H2 > H5 : 1/2" (also → or -> between
   the hypotheses, and = before the weight). Lines starting with # are ignored. Returns { names, seqs: [{ order:
   [indices], c: string }] }; the weights may be fractions, decimals or expressions such as γ/2. */
function parseDefaultGraph(text) {
  const names = [], seqs = [];
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  if (!lines.length) throw new Error('Type one sequence per line, such as "H1 > H2 > H3 : 1/2".');
  for (const line of lines) {
    const m = /^(.*?)\s*[:=]\s*([^:=]+)$/.exec(line);
    if (!m) throw new Error(`"${line}": write the weight after a colon, such as "H1 > H2 : 1/2".`);
    /* With arrows on the line, only the arrows separate the hypotheses, so labels such as "H1,NI" (Hung and Wang)
       survive the round trip from "Copy as text". Commas separate them only on a line without arrows (1.3.7). */
    const sep = /[>→]/.test(m[1]) ? /\s*(?:>|→|->|-->)\s*/ : /\s*,\s*/;
    const labels = m[1].split(sep).map(s => s.trim()).filter(Boolean);
    if (labels.length < 1) throw new Error(`"${line}": no hypotheses before the colon.`);
    const order = labels.map(l => { let i = names.indexOf(l); if (i < 0) { names.push(l); i = names.length - 1; } return i; });
    if (new Set(order).size !== order.length) throw new Error(`"${line}": a hypothesis appears twice in one sequence.`);
    const c = m[2].trim();
    /* an expression must be one that can be read (1.4.33), as it is dropped when the graph is built */
    if (!(Q.parse(c) || (isExpr(c) && readableExpr(normaliseExpr(c), {})))) throw new Error(`"${line}": the weight "${c}" is not a number, fraction or expression.`);
    if (Q.parse(c) && (Q.cmp(Q.parse(c), Q.ZERO) < 0 || Q.cmp(Q.parse(c), Q.ONE) > 0)) throw new Error(`"${line}": the weight must be between 0 and 1.`);
    seqs.push({ order, c });
  }
  if (names.length > 30) throw new Error('At most 30 hypotheses.');
  return { names, seqs };
}
/* Builds the version 2 JSON of an entangled graph of fixed sequences from parseDefaultGraph's result */
function defaultGraphJSON(parsed, positions, alpha) {
  const m = parsed.names.length;
  return entangledJSON({
    alpha, note: `Default graph (Burman, Sonesson and Guilbaud, 2009): ${parsed.seqs.length} fixed sequence${parsed.seqs.length === 1 ? '' : 's'} with weights, as an entangled graph of hierarchical components (Maurer and Bretz, 2013, section 5.1, p. 1748).`,
    nodes: parsed.names.map((nm, i) => [nm, positions[i].x, positions[i].y]),
    c: parsed.seqs.map(s => s.c),
    comps: parsed.seqs.map(s => ({ w: Array.from({ length: m }, (_, i) => (i === s.order[0] ? '1' : '0')), edges: s.order.slice(0, -1).map((i, k) => [i, s.order[k + 1], '1']) }))
  });
}
/* Picture of a default graph in the style of Maurer and Bretz (2013), Fig. 4(a), p. 1748: one column per sequence,
   its weight on top, the hypotheses from the most important (top) to the least important (bottom). */
function defaultGraphSVG(G, dg, fmt, maxCols = 24) {
  const ink = '#1b1f23', font = 'Helvetica, Arial, sans-serif';
  const lab = id => (G.nodes.find(n => n.id === id) || {}).label || '?';
  const seqs = dg.seqs.slice(0, maxCols), colW = 96, rowH = 62, r = 22, top = 34;
  const rows = Math.max(...seqs.map(s => s.order.length), 1);
  const W = Math.max(1, seqs.length) * colW, H = top + rows * rowH + 10;
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${font}" role="img" aria-label="Default graph: ${seqs.length} fixed sequence${seqs.length === 1 ? '' : 's'}">`];
  o.push(`<defs><marker id="dgah" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ink}"/></marker></defs>`);
  o.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  seqs.forEach((s, k) => {
    const cx = k * colW + colW / 2;
    o.push(`<text x="${cx}" y="18" font-size="13" text-anchor="middle" fill="${ink}">${xmlEsc(fmt(s.c))}${s.partial ? ' *' : ''}</text>`);
    s.order.forEach((id, j) => {
      const cy = top + j * rowH + r + 4;
      const n = G.nodes.find(x => x.id === id);
      o.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${n && n.color ? n.color : '#ffffff'}" stroke="${ink}" stroke-width="1.6"/>`);
      o.push(svgLabelText(lab(id), cx, cy + 5, 15, `text-anchor="middle" font-weight="700" fill="${n && n.color ? textOnColor(n.color) : ink}"`));
      if (j < s.order.length - 1) o.push(`<line x1="${cx}" y1="${cy + r}" x2="${cx}" y2="${cy + rowH - r}" stroke="${ink}" stroke-width="1.6" marker-end="url(#dgah)"/>`);
      /* the "* lost" note in the pictures' muted text colour, 6.4 to 1 on white (1.4.25; up to 1.4.24 #9aa0a6, 2.6 to 1) */
      else if (s.partial) o.push(`<text x="${cx}" y="${cy + r + 14}" font-size="11" text-anchor="middle" fill="${SVG_MUTED}">* lost</text>`);
    });
  });
  o.push('</svg>');
  return o.join('\n');
}

/* ---------- Template generators (any number of hypotheses) ---------- */
/* Places for an imported graph (Import from R, the default-graph text, a file from multigrain without places): up to 3 in
   a row and up to 8 in two rows, 240 px apart and 200 px between the rows, more on a circle. labels: the hypotheses'
   names; a long name widens the step, or the circle, so no two come closer than ROOM_CLEAR (1.4.25). Imported
   hypotheses are circles with no description shown. */
function importPositions(m, labels) {
  const ext = Array.from({ length: m }, (_, i) => { const l = labels && labels[i] ? String(labels[i]) : 'H' + (i + 1); return { hw: nodeRx(l), up: NODE_R, down: NODE_R }; });
  if (m > 8) {
    const ang = i => -Math.PI / 2 + 2 * Math.PI * i / m, idx = Array.from({ length: m }, (_, i) => i);
    const r = circleRadius(idx.map(i => ({ x: Math.cos(ang(i)), y: Math.sin(ang(i)) })), ext, 110 + 32 * m);
    return idx.map(i => ({ x: Math.round(r * Math.cos(ang(i))), y: Math.round(r * Math.sin(ang(i))) }));
  }
  const cols = m <= 3 ? m : Math.ceil(m / 2), idx = Array.from({ length: m }, (_, i) => i);
  const step = rowStep([idx.slice(0, cols), idx.slice(cols)], ext, 240);
  return idx.map(i => (i < cols ? { x: i * step, y: 0 } : { x: (i - cols) * step, y: 200 }));
}
function circlePositions(m) {
  if (m <= 2) return Array.from({ length: m }, (_, i) => ({ x: i * 260, y: 0 }));
  const r = 110 + 32 * m;
  return Array.from({ length: m }, (_, i) => {
    const a = -Math.PI / 2 + 2 * Math.PI * i / m;
    return { x: Math.round(r * Math.cos(a)), y: Math.round(r * Math.sin(a)) };
  });
}
function rowPositions(m) {
  const perRow = 5;
  return Array.from({ length: m }, (_, i) => ({ x: (i % perRow) * 220, y: Math.floor(i / perRow) * 190 }));
}
const TEMPLATE_GEN = {
  holm: m => ({
    note: `Bonferroni-Holm with ${m} hypotheses: equal weights of 1/${m}, and each hypothesis passes its level equally to the other ${m - 1 === 1 ? 'one' : m - 1}.`,
    pos: circlePositions(m),
    w: () => `1/${m}`,
    edges: () => { const e = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) e.push([i, j, m === 2 ? '1' : `1/${m - 1}`]); return e; }
  }),
  /* Weighted Holm for any m, built from typed initial weights w_1 ... w_m that add up to 1:
     g_ij = w_j / (1 - w_i) (Bretz et al., 2009, p. 594; Wiens, Dmitrienko and Marchenko, 2013, p. 1412).
     The graph is the weighted Holm procedure of Holm (1979) with the typed weights. At least two weights
     must be positive, since a hypothesis with weight 1 has 1 - w_i = 0. A zero-weight hypothesis is allowed:
     no edge leads into it, but it still passes on any level it is given. The gMCP helper BonferroniHolm(n,
     weights) and graphicalMCP's bonferroni_holm_weighted() keep equal transitions 1/(m - 1) whatever the
     weights are (read in both sources), so they are different graphs; both R exports write this matrix
     explicitly. `weights` is an array of m exact rationals; equal weights when it is missing. */
  weightedHolm: (m, weights) => {
    const w = weights && weights.length === m ? weights : Array.from({ length: m }, () => Q.make(1n, BigInt(m)));
    const tot = w.reduce((a, q) => Q.add(a, q), Q.ZERO);
    if (Q.cmp(tot, Q.ONE) !== 0) throw new Error(`The weights add up to ${Q.exact(tot)}. Weighted Holm needs them to add up to exactly 1.`);
    if (w.filter(q => !Q.isZero(q)).length < 2) throw new Error('At least two weights must be positive: a hypothesis with weight 1 would have nowhere to pass its level.');
    const g = (i, j) => Q.div(w[j], Q.sub(Q.ONE, w[i]));
    const list = w.map(q => Q.exact(q)).join(', ');
    return {
      note: `Weighted Holm with ${m} hypotheses (Holm, 1979; as a graph in Bretz et al., 2009, p. 594): the initial weights ${list}, and each hypothesis passes its level to the others in proportion to their initial weights, gᵢⱼ = wⱼ/(1 − wᵢ). The procedure tests the smallest pᵢ/wᵢ first and is alpha-exhaustive. These transitions do not follow the weights if you edit them later, so create the template again instead. The weighted Holm helpers in gMCP (BonferroniHolm with weights) and graphicalMCP (bonferroni_holm_weighted) keep equal transitions of 1/(m − 1) whatever the weights, which is a different graph, so the R exports write this matrix out in full.`,
      pos: circlePositions(m), w: i => Q.exact(w[i]),
      edges: () => { const e = []; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j && !Q.isZero(w[j])) e.push([i, j, Q.exact(g(i, j))]); return e; }
    };
  },
  fixed: m => ({
    note: `Fixed-sequence (hierarchical) testing with ${m} hypotheses (Maurer, Hothorn and Lehmacher, 1995; Westfall and Krishen, 2001; Bretz et al., 2009, Fig. 6): H1 gets all of alpha, and each later hypothesis is tested only after the one before it is rejected. The order is the whole design, since a hypothesis placed after one that fails can never be tested, whatever its p-value. Choose the order from clinical priority and expected effect sizes, and check it by simulation in the Power tab. With poor estimates of the effects, a Holm graph is often safer (Zhang, Wang and Troendle, 2015, section 4; Paux and Dmitrienko, 2018, section 4.2).`,
    pos: rowPositions(m), w: i => (i === 0 ? '1' : '0'),
    edges: () => Array.from({ length: m - 1 }, (_, i) => [i, i + 1, '1'])
  }),
  fallback: m => ({
    note: `Fallback procedure (Wiens, 2003; named and proved for any number of hypotheses by Wiens and Dmitrienko, 2005) with ${m} hypotheses: alpha is split equally up front, and a rejected hypothesis passes its level to the next one in the sequence. The last hypothesis's level is lost if it is rejected while earlier ones are open. The improved fallback templates return it.`,
    pos: rowPositions(m), w: () => `1/${m}`,
    edges: () => Array.from({ length: m - 1 }, (_, i) => [i, i + 1, '1'])
  }),
  /* Improved fallback I for any m, built from the initial weights: the fallback chain, with the last
     hypothesis returning its level to H1 ... H(m-1) in proportion to their initial weights,
     g(m, i) = w_i / (w_1 + ... + w_(m-1)) (Wiens and Dmitrienko, 2005, section 3.2, p. 934, for m = 3;
     Bretz et al., 2009, Fig. 7). The same rule for any m is graphicalMCP's fallback_improved_1. gMCP's
     improvedFallbackI has three hypotheses and keeps the return edges at 1/2, 1/2 whatever the weights
     are, like the three-node template above. `weights` is an array of m exact rationals; equal weights
     when it is missing. */
  improvedFallbackI: (m, weights) => {
    const w = weights && weights.length === m ? weights : Array.from({ length: m }, () => Q.make(1n, BigInt(m)));
    const S = w.slice(0, m - 1).reduce((a, q) => Q.add(a, q), Q.ZERO);
    if (Q.isZero(S)) throw new Error(`The weights of H1 to H${m - 1} must not all be zero: the last hypothesis would have nowhere to return its level.`);
    const ret = w.slice(0, m - 1).map(q => Q.div(q, S));
    const list = w.map(q => Q.exact(q)).join(', '), rets = ret.map(q => Q.exact(q)).join(', ');
    return {
      note: `Improved fallback I with ${m} hypotheses (Wiens and Dmitrienko, 2005, section 3.2; Bretz et al., 2009, Fig. 7). It is the fallback chain, with the level of the last hypothesis returned to the earlier ones in proportion to their initial weights, wᵢ/(w₁ + … + wₘ₋₁), so no alpha is lost. Built from the weights ${list}, which give return transitions ${rets}. These transitions do not follow the weights if you edit them later, so create the template again instead. For three hypotheses this is the paper's graph. For any number it is graphicalMCP's fallback_improved_1 (gMCP's improvedFallbackI has three hypotheses and keeps 1/2, 1/2 whatever the weights are).`,
      pos: rowPositions(m), w: i => Q.exact(w[i]),
      edges: () => Array.from({ length: m - 1 }, (_, i) => [i, i + 1, '1']).concat(ret.map((q, i) => [m - 1, i, Q.exact(q)]).filter(r => r[2] !== '0'))
    };
  }
};
function generatedTemplate(key, m, weights) {
  const t = TEMPLATE_GEN[key](m, weights);
  return {
    format: 'multiplicity-graph', alpha: 0.025, note: t.note,
    nodes: t.pos.map((p, i) => ({ id: String(i), label: 'H' + (i + 1), weight: t.w(i), x: p.x, y: p.y, p: '' })),
    edges: t.edges().map(r => ({ from: String(r[0]), to: String(r[1]), weight: r[2], bend: null }))
  };
}
/* Reads a list of initial weights typed by the user ("1/2, 3/10, 1/5", "0.5 0.3 0.2" or "c(1/2, 3/10, 1/5)").
   Returns an array of exact rationals, or throws an Error with a message for the user. For the improved
   fallback I generator the weights of all but the last hypothesis must not all be zero. */
function parseWeightList(txt, minCount) {
  const s = String(txt || '').trim().replace(/^c\s*\(/, '').replace(/\)\s*$/, '');
  const parts = s.split(/[\s,;]+/).filter(Boolean);
  if (parts.length < (minCount || 2)) throw new Error(`Type at least ${minCount || 2} weights, separated by commas, such as 1/2, 3/10, 1/5.`);
  const w = parts.map(p => { const q = Q.parse(p); if (!q || q.n < 0n) throw new Error(`Could not read "${p}" as a weight. Use fractions or decimals from 0 to 1.`); return q; });
  const tot = w.reduce((a, q) => Q.add(a, q), Q.ZERO);
  if (Q.cmp(tot, Q.ONE) > 0) throw new Error(`The weights add up to ${Q.exact(tot)}, which is more than 1.`);
  return w;
}

/* ---------- Extra self-tests for adjusted p-values and simulation ---------- */
function runAllSelfTests() {
  const res = runSelfTest();
  const check = (name, fn) => {
    try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); }
    catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); }
  };
  let seed = 4242; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const holmState = m => {
    const g = new Map(); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) g.set(gKey('h' + i, 'h' + j), Q.make(1n, BigInt(m - 1)));
    return { ids: Array.from({ length: m }, (_, i) => 'h' + i), w: new Map(Array.from({ length: m }, (_, i) => ['h' + i, Q.make(1n, BigInt(m))])), g };
  };
  check('Adjusted p-values equal Holm adjusted p-values (300 random sets)', () => {
    for (let k = 0; k < 300; k++) {
      const m = 2 + (k % 4), p = Array.from({ length: m }, () => rnd() * 0.2);
      const adj = adjustedPValues(holmState(m), id => p[+id.slice(1)]);
      const ord = p.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
      let prev = 0;
      for (let r = 0; r < m; r++) {
        const want = Math.max(prev, Math.min(1, ord[r][0] * (m - r))); prev = want;
        if (Math.abs(adj.get('h' + ord[r][1]) - want) > 1e-12) return `mismatch at m = ${m}`;
      }
    }
    return true;
  });
  const bretz = () => {
    const { G } = deserializeGraph(templateJSON('bretz'), false, 1);
    return G;
  };
  check('Adjusted p <= alpha exactly when the test rejects (two doses, two endpoints)', () => {
    const G = bretz();
    for (let k = 0; k < 300; k++) {
      const p = G.nodes.map(() => rnd() * 0.05), pOf = id => p[G.nodes.findIndex(n => n.id === id)];
      const rej = new Set(runProcedure(stateFromGraph(G), pOf, 0.025).order);
      const adj = adjustedPValues(stateFromGraph(G), pOf);
      for (const n of G.nodes) if ((adj.get(n.id) <= 0.025) !== rej.has(n.id)) return `disagreement at set ${k}`;
    }
    return true;
  });
  check('Fast simulation procedure matches the exact one (500 random cases)', () => {
    const G = bretz(), fg = floatGraph(G), out = new Uint8Array(4);
    for (let k = 0; k < 500; k++) {
      const p = Array.from({ length: 4 }, () => rnd() * 0.04);
      shortcutFloat(4, fg.w, fg.g, Float64Array.from(p), 0.025, out);
      const rej = new Set(runProcedure(stateFromGraph(G), id => p[G.nodes.findIndex(n => n.id === id)], 0.025).order);
      for (let i = 0; i < 4; i++) if (!!out[i] !== rej.has(G.nodes[i].id)) return `mismatch at case ${k}`;
    }
    return true;
  });
  check('Normal functions: qnorm(0.975) = 1.95996, upper tail at 1.95996 = 0.025', () =>
    (Math.abs(qnorm(0.975) - 1.959964) < 1e-5 && Math.abs(pnormUpper(1.959964) - 0.025) < 1e-6) || `got ${qnorm(0.975)}, ${pnormUpper(1.959964)}`);
  check('Simulated power of a single test at 80% comes out at 80% (40,000 runs)', () => {
    const G = { nodes: [{ id: 'a', w: Q.ONE }], edges: [] };
    const tally = { n: 0, rej: [0], any: 0, all: 0, total: 0, custom: 0 };
    simulateChunk(floatGraph(G), [qnorm(0.975) + qnorm(0.8)], Float64Array.of(1), 0.025, 40000, normalGen(mulberry32(7)), tally, null);
    const pw = tally.rej[0] / tally.n;
    return Math.abs(pw - 0.8) < 0.01 || 'got ' + pw.toFixed(4);
  });
  check('Graph after rejecting a set is the same whatever the order (two doses, two endpoints)', () => {
    const G = bretz(), st = stateFromGraph(G), [a, b, c] = G.nodes.map(n => n.id);
    const s1 = rejectNode(rejectNode(rejectNode(st, a), b), c), s2 = rejectNode(rejectNode(rejectNode(st, c), a), b);
    const dump = s => s.ids.map(i => Q.exact(s.w.get(i))).join() + '|' + [...s.g.entries()].sort().map(([k, v]) => k + '=' + Q.exact(v)).join();
    return dump(s1) === dump(s2) || 'states differ';
  });
  check('Every rejection order ends with the same set (200 random p-value sets, all orders explored)', () => {
    const G = bretz();
    for (let k = 0; k < 200; k++) {
      const p = G.nodes.map(() => rnd() * 0.03), pOf = id => p[G.nodes.findIndex(n => n.id === id)];
      const r = orderAnalysis(stateFromGraph(G), pOf, 0.025);
      if (r.finals.length !== 1) return `${r.finals.length} different final sets at case ${k}`;
      const auto = runProcedure(stateFromGraph(G), pOf, 0.025).order.slice().sort().join(',');
      if (r.finals[0].slice().sort().join(',') !== auto) return `final set differs from the automatic run at case ${k}`;
    }
    return true;
  });
  check('Validation cases shared with the graphicalMCP script give the expected rejections and adjusted p-values', () => {
    const cases = [
      [generatedTemplate('holm', 3), [0.005, 0.03, 0.011], [1, 0, 1], [0.015, 0.03, 0.022]],
      [generatedTemplate('fixed', 3), [0.01, 0.03, 0.001], [1, 0, 0], [0.01, 0.03, 0.03]],
      [templateJSON('bretz'), [0.004, 0.009, 0.011, 0.03], [1, 1, 1, 0], [0.008, 0.012, 0.022, 0.03]],
      [templateJSON('bretz'), [0.02, 0.008, 0.0014, 0.001], [1, 1, 1, 1], [0.02, 0.016, 0.02, 0.016]]
    ];
    for (const [o, p, rej, adj] of cases) {
      const G = deserializeGraph(o, false, 1).G, i = id => G.nodes.findIndex(n => n.id === id), pOf = id => p[i(id)];
      const r = new Set(runProcedure(stateFromGraph(G), pOf, 0.025).order), a = adjustedPValues(stateFromGraph(G), pOf);
      if (G.nodes.some((n, k) => r.has(n.id) !== !!rej[k] || Math.abs(a.get(n.id) - adj[k]) > 1e-12)) return 'mismatch for p = ' + p.join(', ');
    }
    return true;
  });
  check('SAP text (two doses, two endpoints): numeric initial levels, initial-graph wording, gatekeeping sentence, no wrong citations', () => {
    const G = bretz(); G.nodes.forEach((n, i) => { n.desc = ['Dose 1, primary', 'Dose 2, primary', 'Dose 1, secondary', 'Dose 2, secondary'][i]; });
    const sap = sapText(G), t = sap.paragraphs.join(' ');
    const want = ['H1 and H2 will each initially be tested at one-sided level 0.0125 (weight 1/2)', 'In the initial graph, H1 passes 1/2 of its level to H2 and 1/2 to H3', 'H3 and H4 receive no initial significance level (weight 0)', 'Algorithm 1 of Bretz et al. (2009)', 'Figure [X]', 'No confirmatory conclusion will be drawn', 'labelled nominal, meaning not adjusted for multiplicity', 'Unadjusted p-values will be reported for every hypothesis', 'with the single-analysis critical value at α at the look where its primary hypothesis is rejected', 'definition of the information fraction'];
    for (const w of want) if (!t.includes(w)) return 'missing: ' + w;
    /* without descriptions the hypotheses placeholder names the estimand attributes (1.4.15) */
    if (!sapText(bretz()).paragraphs.join(' ').includes('handling of intercurrent events, summary measure and direction (the estimand, ICH E9(R1))')) return 'missing: the estimand in the hypotheses placeholder';
    /* 1.1.4 corrected "Bretz et al., 2011, section 3.2" for the parametric test. From 1.5.0 the Reporting paragraph rightly
       cites Bretz et al. (2009), section 3.2, for the compatible intervals, so the guard names the 2011 paper. */
    if (/Sarkar|equation 3|2011, section 3\.2/.test(t)) return 'a corrected citation came back';
    /* Bretz et al. (2009) plus the three references cited inside the interim analyses placeholder (1.1.6), and from 1.5.0
       Strassburger and Bretz (2008) for the compatible intervals in the Reporting paragraph */
    if (!/Glimm, Maurer and Bretz, 2010; Maurer, Glimm and Bretz, 2011, section 3\.1/.test(t) || !/Maurer and Bretz, 2013, section 4/.test(t)) return 'interim analyses placeholder';
    if (!/compatible with the testing procedure \(Strassburger and Bretz, 2008; Bretz et al\., 2009, section 3\.2\), will also be presented\. The compatible intervals show only that the effect of a rejected hypothesis lies beyond its null value; they may show more when every hypothesis is rejected\]/.test(t)) return 'the compatible intervals in Reporting';
    return (sap.heads.length === sap.paragraphs.length && sap.refs.length === 5) || 'heads or references wrong';
  });
  check('What would it take: H3 (p = 0.0014) needs H1; with p = 0.01 it needs H1 and H2; best level 0.025', () => {
    const G = bretz(), ids = G.nodes.map(n => n.id), lab = id => G.nodes[ids.indexOf(id)].label;
    const r1 = whatWouldItTake(stateFromGraph(G), ids[2], id => [0.02, 0.008, 0.0014, 0.001][ids.indexOf(id)], 0.025);
    const r2 = whatWouldItTake(stateFromGraph(G), ids[2], id => [0.02, 0.008, 0.01, 0.001][ids.indexOf(id)], 0.025);
    const s1 = r1.minimal.map(x => x.set.map(lab).join('+')).join(' '), s2 = r2.minimal.map(x => x.set.map(lab).join('+')).join(' ');
    if (s1 !== 'H1') return 'p = 0.0014 gave ' + s1;
    if (s2 !== 'H1+H2') return 'p = 0.01 gave ' + s2;
    if (Math.abs(r1.best.level - 0.025) > 1e-12 || r1.best.set.length !== 3) return 'best level ' + r1.best.level + ' with ' + r1.best.set.map(lab).join('+');
    if (Math.abs(r1.now.level) > 0) return 'level now should be 0';
    return true;
  });
  check('Clinician step text for the test pack\'s Task 2 (1.4.37): with p = 0.004, 0.009, 0.011, 0.03, H2\'s arrows become one third to H3 and two thirds to H4 once H1 is claimed (Bretz et al., 2009, Algorithm 1 step 3, p. 591); the H2 and H3 steps say the arrows had been redrawn, the H1 step does not; What if says "supposed"; the redrawn sentence follows the starting rules for Bonferroni only', () => {
    const G = bretz(), ids = G.nodes.map(n => n.id), lab = id => G.nodes[ids.indexOf(id)].label, start = stateFromGraph(G);
    const texts = manual => {
      let st = stateFromGraph(G); const order = [], out = [];
      for (const id of ids.slice(0, 3)) {
        const wj = st.w.get(id) || Q.ZERO, after = rejectNode(st, id);
        const gave = st.ids.filter(l => l !== id).map(l => [lab(l), Q.mul(wj, getg(st, id, l))]).filter(([, q]) => !Q.isZero(q));
        const data = { label: lab(id), p: [0.004, 0.009, 0.011, 0.03][ids.indexOf(id)], level: Q.toNum(wj) * 0.025, manual, wj, gave, now: after.ids.map(l => [lab(l), Q.toNum(after.w.get(l)) * 0.025]) };
        if (order.length && arrowsRedrawn(start, st, id)) data.redrawn = order.map(lab);
        out.push(plainStepText(data, 0.025)); order.push(id);
        if (id === ids[0] && (Q.exact(getg(after, ids[1], ids[2])) !== '1/3' || Q.exact(getg(after, ids[1], ids[3])) !== '2/3')) out.push('BAD: after H1, H2 hands ' + Q.exact(getg(after, ids[1], ids[2])) + ' to H3 and ' + Q.exact(getg(after, ids[1], ids[3])) + ' to H4');
        st = after;
      }
      return out;
    };
    const t = texts(false), w = texts(true);
    if (t.some(x => x.startsWith('BAD'))) return t.find(x => x.startsWith('BAD'));
    if (/redrawn/.test(t[0])) return 'H1 step mentions redrawn arrows: ' + t[0];
    if (!t[1].includes('Its share was handed on: H3 gained 0.625% and H4 gained 1.25%. H1 had already been claimed, so the arrows had been redrawn. Shares now: H3 1.25% and H4 1.25%.')) return 'H2 step: ' + t[1];
    if (!t[2].includes('H1 and H2 had already been claimed, so the arrows had been redrawn.')) return 'H3 step: ' + t[2];
    if (!w[1].startsWith('Suppose H2 succeeds.') || !w[1].includes('H1 was supposed to succeed first, so the arrows had been redrawn.')) return 'What if H2 step: ' + w[1];
    if (!w[2].includes('H1 and H2 were supposed to succeed first, so the arrows had been redrawn.')) return 'What if H3 step: ' + w[2];
    /* no redrawn note when nothing was handed on and the question held no share */
    if (/redrawn/.test(plainStepText({ label: 'H4', p: 0, level: 0, manual: true, wj: Q.ZERO, gave: [], now: [], redrawn: ['H1'] }, 0.025))) return 'redrawn note without any handing on';
    const pg = plainGraphText(G, id => lab(id)), k = pg.findIndex(x => x.startsWith('Once a question is claimed, it leaves the plan and the arrows are redrawn.'));
    if (k < 0 || !pg[k - 1].startsWith('When H4 succeeds')) return 'redrawn sentence missing or not after the starting rules: ' + JSON.stringify(pg);
    const Gs = bretz(); Gs.test = { type: 'simes' };
    if (plainGraphText(Gs, id => lab(id)).some(x => /redrawn/.test(x))) return 'the redrawn sentence appears for a Simes closed test';
    return true;
  });
  check('Fix "rescale weights" makes the weights sum to exactly 1', () => {
    const G = { nodes: [{ id: 'a', w: Q.parse('1/2') }, { id: 'b', w: Q.parse('3/4') }], edges: [], diag: {} };
    applyFix(G, { act: 'normW' });
    return Q.exact(Q.add(G.nodes[0].w, G.nodes[1].w)) === '1' || 'sum not 1';
  });
  check('Greek letters in symbolic weights reach TikZ as LaTeX names (1.4.24): every Greek letter a weight accepts, η and alpha_ among them; the 15 letters known before as before', () => {
    for (let c = 0x370; c <= 0x3ff; c++) {
      const ch = String.fromCharCode(c);
      if (!/\p{L}/u.test(ch)) continue;
      let ok = true; try { tokenizeExpr('2*' + ch + 'x'); } catch (e) { ok = false; }
      if (!ok) continue;
      /* followed by a Latin letter, and by a Greek letter that is written as a Latin one (ο) */
      for (const t of [exprTeX('2*' + ch + 'x'), exprTeX('2*' + ch + 'ο')]) {
        if (/[\u0370-\u03ff]/.test(t)) return `${ch} (U+${c.toString(16).toUpperCase()}) reaches LaTeX: ${t}`;
        if (Object.values(TITLE_GREEK).some(nm => t.includes('\\' + nm + 'x') || t.includes('\\' + nm + 'o'))) return `${ch}: no space before the next letter: ${t}`;
      }
    }
    const want = { 'ηο': '$\\eta o$', 'εΟ': '$\\epsilon O$', 'η': '$\\eta$', '1/2*alpha_': '$1/2\\cdot \\alpha$', '(1-gamma)*eps': '$(1-\\gamma)\\cdot \\epsilon$', 'nu*(1-tau)': '$\\nu\\cdot (1-\\tau)$', 'ϱ+Ω': '$\\varrho+\\Omega$' };
    for (const [k, v] of Object.entries(want)) if (exprTeX(k) !== v) return `${k} gave ${exprTeX(k)}, not ${v}`;
    return true;
  });
  /* The citation (1.4.38): without a DOI, About's wording is that of 1.4.37 word for word */
  check('Citation (1.4.38): the 1.4.37 wording without a DOI; the year follows the release date; the DOI is added when set', () => {
    const old = 'Fitzgerald N (2026). Multiplicity Graph Sketchpad, version 1.4.37. Newcastle University and GSK. https://github.com/niamhfitzgerald/multiplicity-graph-sketchpad';
    if (citeText({ version: '1.4.37', date: '2026-12-09', doi: '' }) !== old) return 'without a DOI: ' + citeText({ version: '1.4.37', date: '2026-12-09', doi: '' });
    if (citeText() !== citeText({ version: APP_VERSION, date: APP_DATE, doi: APP_DOI })) return 'the defaults are not APP_VERSION, APP_DATE and APP_DOI';
    if (!citeText().startsWith(`Fitzgerald N (${APP_DATE.slice(0, 4)}). Multiplicity Graph Sketchpad, version ${APP_VERSION}.`)) return 'this version: ' + citeText();
    const y = citeText({ date: '2027-01-15', doi: '' });
    if (!y.startsWith('Fitzgerald N (2027).') || y.includes('2026')) return 'a 2027 release: ' + y;
    const d = citeText({ version: '1.4.37', date: '2026-12-09', doi: '10.5281/zenodo.1234567' });
    if (d !== old + '. doi:10.5281/zenodo.1234567') return 'with a DOI: ' + d;
    return true;
  });
  check('Citation as BibTeX (1.4.38): an @misc entry whose braces balance; year, key and version follow the release; doi only when set', () => {
    const balanced = s => { let k = 0; for (const ch of s) { if (ch === '{') k++; else if (ch === '}' && --k < 0) return false; } return k === 0; };
    const b = citeBibTeX({ version: '1.4.37', date: '2026-12-09', doi: '' });
    const want = '@misc{fitzgerald2026sketchpad,\n  author = {Fitzgerald, Niamh},\n  title  = {{Multiplicity Graph Sketchpad}},\n  year   = {2026},\n  note   = {Version 1.4.37. Newcastle University and GSK},\n  url    = {https://github.com/niamhfitzgerald/multiplicity-graph-sketchpad}\n}';
    if (b !== want) return 'without a DOI:\n' + b;
    const d = citeBibTeX({ version: '1.4.37', date: '2026-12-09', doi: '10.5281/zenodo.1234567' });
    if (d !== want.replace(/\n}$/, ',\n  doi    = {10.5281/zenodo.1234567}\n}')) return 'with a DOI:\n' + d;
    const y = citeBibTeX({ version: '1.5.0', date: '2027-03-01', doi: '' });
    if (!y.startsWith('@misc{fitzgerald2027sketchpad,') || !y.includes('year   = {2027}') || !y.includes('Version 1.5.0.')) return 'a 2027 release:\n' + y;
    for (const s of [b, d, y, citeBibTeX()]) if (!balanced(s)) return 'braces do not balance:\n' + s;
    return true;
  });
  check('Sentence for a paper (1.4.38): the method papers by test type, for an entangled graph and for a graph from multigrain; each is one the SAP text cites for that graph', () => {
    const tail = ' It was drawn with the Multiplicity Graph Sketchpad, version 1.5.0 (Fitzgerald, 2027). The graph file is in the supplementary material.';
    const o = { version: '1.5.0', date: '2027-01-02', doi: '' };
    const ord = () => deserializeGraph(templateJSON('bretz'), false, 1).G, ent = () => deserializeGraph(entangledTemplateJSON('maurerFig2'), false, 1).G;
    const cases = [
      ['bonferroni', ord, '(Bretz et al., 2009).', ['bretz2009']],
      ['simes', ord, '(Bretz et al., 2009, 2011).', ['bretz2009', 'bretz2011']],
      ['simes-groups', ord, '(Bretz et al., 2009, 2011).', ['bretz2009', 'bretz2011']],
      ['simes-mixture', ord, '(Bretz et al., 2009, 2011; Lu, 2016).', ['bretz2009', 'bretz2011', 'lu2016']],
      ['parametric', ord, '(Bretz et al., 2009, 2011; Xi et al., 2017).', ['bretz2009', 'bretz2011', 'xi2017']],
      ['bonferroni', ent, '(Bretz et al., 2009; Maurer and Bretz, 2013).', ['bretz2009', 'maurerbretz2013a']],
      ['simes', ent, '(Bretz et al., 2009, 2011; Maurer and Bretz, 2013).', ['bretz2009', 'bretz2011', 'maurerbretz2013a']],
      ['simes-mixture', ent, '(Bretz et al., 2009, 2011; Maurer and Bretz, 2013; Lu, 2016).', ['bretz2009', 'bretz2011', 'maurerbretz2013a', 'lu2016']]
    ];
    for (const [type, make, cites, keys] of cases) {
      const G = make(); G.test = { type, upscale: false, corr: {} };
      const s = citeSentence(G, o), want = `Figure [X] shows the graph of the multiple testing procedure ${cites}` + tail;
      if (s.text !== want) return `${type}${isEntangled(G) ? ', entangled' : ''}: ${s.text}`;
      const refs = [...keys.map(k => SAP_REF[k]), citeText(o)].sort((x, y) => x.localeCompare(y));
      if (JSON.stringify(s.refs) !== JSON.stringify(refs)) return `${type}: references ${JSON.stringify(s.refs)}`;
      const sap = sapText(G).refs;
      for (const k of keys) if (!sap.includes(SAP_REF[k])) return `${type}: the SAP text does not cite ${k}`;
    }
    const G = ord(); G.opt = { graphKey: graphKey(G) };
    let s = citeSentence(G, o);
    if (!s.text.includes('procedure (Bretz et al., 2009). The graph was chosen by gain-function optimisation (Spiers et al., 2026). It was drawn') || !s.refs.includes(SAP_REF.spiers2026)) return 'multigrain graph: ' + s.text;
    G.opt.graphKey = 'edited';
    s = citeSentence(G, o);
    if (!s.text.includes('The graph was derived from one chosen by gain-function optimisation (Spiers et al., 2026) and then edited by hand. It was drawn')) return 'edited multigrain graph: ' + s.text;
    const E = ent(); E.opt = { graphKey: graphKey(E) };
    if (citeSentence(E, o).text.includes('Spiers')) return 'an entangled graph cites Spiers et al.';
    if (!citeSentence(ord()).text.includes(`version ${APP_VERSION} (Fitzgerald, ${APP_DATE.slice(0, 4)})`)) return 'this version: ' + citeSentence(ord()).text;
    return true;
  });
  /* 1.4.38, step B3: the Software chunk in the PNG pictures */
  check('PNG Software chunk (1.4.38): CRC-32 gives the known values; one tEXt chunk "Software", this version and nothing else, goes straight after IHDR with a correct CRC; taking it out gives the picture back byte for byte; other addresses are left alone', () => {
    const bytesOf = s => Uint8Array.from(s, ch => ch.charCodeAt(0));
    if (crc32(bytesOf('123456789')) !== 0xCBF43926) return 'CRC of 123456789: ' + crc32(bytesOf('123456789')).toString(16);
    if (crc32(bytesOf('IEND')) !== 0xAE426082) return 'CRC of IEND: ' + crc32(bytesOf('IEND')).toString(16);
    /* a 1 x 1 PNG: IHDR, IDAT, IEND */
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const png = bytesOf(atob(b64)), url = pngWithSoftware('data:image/png;base64,' + b64);
    if (!url.startsWith('data:image/png;base64,')) return 'not a PNG address: ' + url.slice(0, 40);
    const out = bytesOf(atob(url.slice(22)));
    const chunks = [];
    for (let i = 8; i < out.length;) {
      const n = (out[i] << 24 | out[i + 1] << 16 | out[i + 2] << 8 | out[i + 3]) >>> 0, type = String.fromCharCode(...out.slice(i + 4, i + 8));
      const crc = (out[i + 8 + n] << 24 | out[i + 9 + n] << 16 | out[i + 10 + n] << 8 | out[i + 11 + n]) >>> 0;
      chunks.push({ type, at: i, len: 12 + n, data: String.fromCharCode(...out.slice(i + 8, i + 8 + n)), ok: crc === crc32(out.slice(i + 4, i + 8 + n)) });
      i += 12 + n;
    }
    if (chunks.map(c => c.type).join() !== 'IHDR,tEXt,IDAT,IEND') return 'chunks: ' + chunks.map(c => c.type).join();
    const t = chunks[1];
    if (t.data !== 'Software\u0000Multiplicity Graph Sketchpad ' + APP_VERSION) return 'tEXt: ' + JSON.stringify(t.data);
    if (chunks.some(c => !c.ok)) return 'bad CRC in ' + chunks.filter(c => !c.ok).map(c => c.type).join();
    const back = new Uint8Array(out.length - t.len); back.set(out.subarray(0, t.at)); back.set(out.subarray(t.at + t.len), t.at);
    if (back.length !== png.length || back.some((v, i) => v !== png[i])) return 'the picture changed';
    for (const u of ['data:image/svg+xml;charset=utf-8,%3Csvg%3E', 'data:image/png;base64,AAAA', '']) if (pngWithSoftware(u) !== u) return 'changed ' + JSON.stringify(u);
    return true;
  });
  return res;
}

/* ---------- Exchange format (for R, multigrain and other tools) ----------
   {
     "format": "multiplicity-graph", "version": 1, "source": "multigrain 1.0.0",
     "alpha": 0.025,
     "hypotheses": [ {"name": "H1", "label": "Dose 1, primary endpoint", "weight": 0.5, "group": "primary"}, ... ],
     "transitions": [[0, 0.9, 0.1, 0], ...]      rows = from, columns = to, same order as hypotheses
   }
   "label", "group" and "source" are optional. Weights may be numbers or strings such as "1/3".
   An optional "optimisation" block (written by sketchpad_json() for a graph_optimise() result) is read by
   readOptimisationBlock() below and carried through for the Optimise tab. */
function isExchangeFormat(o) { return o && typeof o === 'object' && Array.isArray(o.hypotheses) && Array.isArray(o.transitions); }
function fromExchangeFormat(o, positionsFor, colorFor) {
  const m = o.hypotheses.length;
  if (!m) throw new Error('The file lists no hypotheses.');
  if (o.transitions.length !== m || o.transitions.some(r => !Array.isArray(r) || r.length !== m)) throw new Error(`"transitions" must be a ${m} × ${m} matrix (one row per hypothesis, in the same order).`);
  const num = (v, what) => { const q = typeof v === 'number' ? Q.fromNumber(v) : Q.parse(v); if (!q) throw new Error(`Could not read ${what} "${v}".`); return q; };
  const names = o.hypotheses.map((h, i) => (h && h.name != null ? String(h.name) : 'H' + (i + 1)));
  const groups = [...new Set(o.hypotheses.map(h => (h && h.group ? String(h.group) : '')).filter(Boolean))];
  const pos = positionsFor(m, names);
  /* multigrain sets weights and transitions between 1e-4 and 1e-3 to exactly 0.001 after pruning (its R/post_optim_processing.R);
     the Sketchpad shows those as ε (= 1/1000 by default), the number on hover and in the Graph tab */
  const fromMg = /^multigrain/i.test(String(o.source || ''));
  const isEps = v => fromMg && typeof v === 'number' && Math.abs(v - 0.001) < 1e-12;
  const nodes = o.hypotheses.map((h, i) => ({
    id: String(i), label: names[i], weight: Q.exact(num(h && h.weight != null ? h.weight : 0, `the weight of ${names[i]}`)),
    x: pos[i].x, y: pos[i].y, p: h && h.p != null ? String(h.p) : '',
    desc: h && h.label ? String(h.label) : '', group: h && h.group ? String(h.group) : '',
    color: h && h.group ? colorFor(groups.indexOf(String(h.group))) : '',
    wexpr: h && isEps(h.weight) ? 'ε' : undefined
  }));
  const edges = [], diag = [];
  o.transitions.forEach((row, i) => row.forEach((v, j) => {
    const q = num(v, `transition ${names[i]} → ${names[j]}`);
    if (Q.isZero(q)) return;
    if (i === j) diag.push({ id: String(i), weight: Q.exact(q) }); else edges.push({ from: String(i), to: String(j), weight: Q.exact(q), bend: null, expr: isEps(v) ? 'ε' : undefined });
  }));
  const alpha = Number(o.alpha);
  const note = [o.source ? `Imported from ${o.source}.` : 'Imported.', groups.length ? `Groups: ${groups.join(', ')}.` : ''].filter(Boolean).join(' ');
  const out = { format: 'multiplicity-graph', alpha: alpha > 0 && alpha < 1 ? alpha : undefined, note, nodes, edges, diag };
  if (o.optimisation && typeof o.optimisation === 'object') out.optimisation = o.optimisation;
  return out;
}
/* A key for "the same weights and transitions": the SAP text and the Optimise tab use it to tell whether the graph is still
   the one multigrain returned */
function graphKey(G) {
  const ix = new Map(G.nodes.map((n, i) => [n.id, i]));
  return JSON.stringify([G.nodes.map(n => Q.exact(n.w)), G.edges.map(e => [ix.get(e.from), ix.get(e.to), Q.exact(e.g)]).sort()]);
}
/* The block as written to a file, share link or the exchange format (snake_case, as sketchpad_json() writes it) */
function writeOptimisationBlock(opt) {
  const b = { package: opt.package || '', gain: opt.gain || '' };
  if (opt.expectedGain != null) b.expected_gain = opt.expectedGain;
  if (opt.localPower) b.local_power = opt.localPower;
  if (opt.expectedRejections != null) b.expected_rejections = opt.expectedRejections;
  if (opt.disjunctivePower != null) b.disjunctive_power = opt.disjunctivePower;
  if (opt.conjunctivePower != null) b.conjunctive_power = opt.conjunctivePower;
  if (opt.optSource) b.opt_source = opt.optSource;
  if (opt.graphValid) b.graph_valid = { local: opt.graphValid.local, global: opt.graphValid.global };
  if (opt.globalSearch != null) b.global_search = opt.globalSearch;
  if (opt.inputs) { b.inputs = {}; if (opt.inputs.powerNominal) b.inputs.power_nominal = opt.inputs.powerNominal; if (opt.inputs.corrMatrix) b.inputs.corr_matrix = opt.inputs.corrMatrix; if (opt.inputs.nsim != null) b.inputs.nsim = opt.inputs.nsim; }
  if (opt.start) b.start = { weights: opt.start.weights, transitions: opt.start.transitions };
  if (opt.graphKey) b.graph_key = opt.graphKey;
  if (opt.share) b.share = true;
  return b;
}
/* The block without the gain function and multigrain's own numbers: what leaves the app when sharing is off */
function stripOptimisation(o) {
  if (!o || !o.optimisation) return o;
  const c = Object.assign({}, o); delete c.optimisation; return c;
}
/* The optional "optimisation" block written by sketchpad_json() for a graph_optimise() result (R/multigrain-to-sketchpad.R).
   Returns a checked copy, or null when there is no usable block. Numbers that are missing or malformed are left out. */
function readOptimisationBlock(b, m) {
  if (!b || typeof b !== 'object') return null;
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null));
  const vec = v => (Array.isArray(v) && v.length === m && v.every(x => num(x) != null) ? v.map(num) : null);
  const mat = v => (Array.isArray(v) && v.length === m && v.every(r => vec(r)) ? v.map(vec) : null);
  const out = { package: b.package != null ? String(b.package) : '', gain: typeof b.gain === 'string' ? b.gain : '' };
  out.expectedGain = num(b.expected_gain); out.localPower = vec(b.local_power);
  out.expectedRejections = num(b.expected_rejections); out.disjunctivePower = num(b.disjunctive_power); out.conjunctivePower = num(b.conjunctive_power);
  out.optSource = b.opt_source != null ? String(b.opt_source) : '';
  out.graphValid = b.graph_valid && typeof b.graph_valid === 'object' ? { local: b.graph_valid.local == null ? null : !!b.graph_valid.local, global: b.graph_valid.global == null ? null : !!b.graph_valid.global } : null;
  out.globalSearch = typeof b.global_search === 'boolean' ? b.global_search : null;
  const inp = b.inputs && typeof b.inputs === 'object' ? b.inputs : null;
  out.inputs = inp ? { powerNominal: vec(inp.power_nominal), corrMatrix: mat(inp.corr_matrix), nsim: num(inp.nsim) } : null;
  out.start = b.start && typeof b.start === 'object' && vec(b.start.weights) && mat(b.start.transitions) ? { weights: vec(b.start.weights), transitions: mat(b.start.transitions) } : null;
  out.graphKey = typeof b.graph_key === 'string' ? b.graph_key : '';
  return out;
}
function toExchangeFormat(G) {
  return {
    format: 'multiplicity-graph', version: 1, source: 'Multiplicity Graph Sketchpad', alpha: G.alpha,
    hypotheses: G.nodes.map(n => { const h = { name: n.label, weight: Q.toNum(n.w) }; if (n.desc) h.label = n.desc; if (n.group) h.group = n.group; if (n.p) h.p = n.p; return h; }),
    transitions: matrixRows(G, q => Q.toNum(q))
  };
}

/* ---------- Plain-language description (for clinicians) ---------- */
function pctWords(x) { const v = x * 100; return +v.toPrecision(4) + '%'; }
function shareWords(q) {
  const words = { '1/2': 'half', '1/3': 'a third', '2/3': 'two thirds', '1/4': 'a quarter', '3/4': 'three quarters', '1/5': 'a fifth', '1/6': 'a sixth', '1/8': 'an eighth' };
  return words[Q.exact(q)] || pctWords(Q.toNum(q));
}
function joinWords(arr) { return arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]; }
/* " (1 in 40)" after a percentage when 1/x is a whole number, as the FDA guidance writes it (FDA, 2022, p. 4:
   "2.5%, or 1 chance in 40"); empty otherwise (1.4.16) */
function oneInWords(x) { const k = 1 / x, r = Math.round(k); return r >= 2 && Math.abs(k - r) < 1e-9 ? ` (1 in ${r})` : ''; }
/* Sentences describing the graph as a whole. nameOf(id, full) gives "H1" or "H1 (dose 1, primary endpoint)".
   For the closed tests (Simes, parametric) the claim rule and the order sentence do not apply, so the text says so. */
/* Where a share goes once a question has been claimed (1.4.37, C4). Algorithm 1, step 3, of Bretz et al. (2009,
   p. 591) redraws every arrow g_lk as (g_lk + g_lj g_jk) / (1 - g_lj g_jl) when H_j is rejected: the part of H_l's
   share that went to H_j goes on along H_j's arrows (the numerator), and the part that would come straight back to
   H_l is shared out over H_l's other arrows in proportion (the denominator; the "loose" arrows of p. 592, rescaled
   to meet the conditions of eq. (1), p. 590). For the step-by-step test only: a closed test redraws no arrows. */
const REDRAWN_WORDS = where => `Once a question is claimed, it leaves the plan and the arrows${where} are redrawn. A share that would have gone to it goes on along its arrows instead. If part of that would come straight back, it is shared out over the other arrows, in proportion to what they already carry.`;
function graphHasArrows(G) {
  if (isEntangled(G)) return G.ent.comps.some((_, k) => entViewGraph(G, k).edges.some(e => !Q.isZero(e.g)));
  return G.edges.some(e => !Q.isZero(e.g));
}
/* Does H_id hand its share on differently from the starting rules? True when its arrows in state st differ from
   those in the starting state, counting only the graphs in which it holds a share (one graph, or each component
   of an entangled graph with c_h w_h,id > 0). An arrow to a question already claimed counts as a difference. */
function arrowsRedrawn(start, st, id) {
  const row = g => { const r = new Map(); for (const [k, v] of g) { const i = k.indexOf('>'); if (k.slice(0, i) === id && !Q.isZero(v)) r.set(k.slice(i + 1), v); } return r; };
  const differs = (g0, g1) => { const a = row(g0), b = row(g1); if (a.size !== b.size) return true; for (const [k, v] of a) if (!b.has(k) || !Q.eq(b.get(k), v)) return true; return false; };
  if (st.ent && start.ent) return st.ent.comps.some((cs, h) => !Q.isZero(Q.mul(st.ent.c[h], cs.w.get(id) || Q.ZERO)) && differs(start.ent.comps[h].g, cs.g));
  return differs(start.g, st.g);
}
/* Simes within groups in plain words (1.8.0): the gMCP simes.on.subsets.test rule. A combination whose questions are all in
   one group is checked with the weighted Simes test, any other with Bonferroni. So the Simes condition (PRDS; Bretz et al.,
   2011, section 3.3) is needed only within a group, as the SAP text's Technical details already say. Up to 1.7.1 this view
   used the weighted Simes test's sentence, which asked for it among all the results. */
const PLAIN_SIMES_GROUPS = 'These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together. A combination whose questions are all in the same group is checked with a Simes test, which can confirm it when all of its p-values are fairly small even if none is below its own share. Any other combination is confirmed only if at least one of its p-values is no bigger than its share. A question is claimed only when every combination that includes it passes the check. This relies on the test results within each group not being negatively related to one another.';
function plainGraphText(G, nameOf) {
  const out = [];
  const m = G.nodes.length;
  if (!m) return out;
  const tt = (G.test || defaultTest()).type;
  const closed = tt !== 'bonferroni';
  /* With two-sided p-values a rejection can be an effect in either direction (FDA, 2022, p. 4; Asikanius et al., 2026, p. 11) */
  const allowed = G.sided === 'two'
    ? `It is allowed a ${pctWords(G.alpha)}${oneInWords(G.alpha)} chance of wrongly finding at least one effect, in either direction, across all of them, whichever of the questions truly have no effect. A claimed question counts as a success only if its effect favours the treatment.`
    : `It is allowed a ${pctWords(G.alpha)}${oneInWords(G.alpha)} chance of wrongly claiming at least one success across all of them, whichever of the questions truly have no effect.`;
  /* 1.4.37 (C5): why 2.5%, as its own paragraph after the opening one, so the opening's "That allowance" still
     means the trial's allowance. ICH E9 (1998), section 5.5, p. 24: a one-sided test at half the conventional
     two-sided type I error is "preferable in regulatory settings", consistent with two-sided confidence intervals.
     The line claims no more than that; the figures follow the allowance set. One direction only, below 50%. */
  const why = G.sided !== 'two' && G.alpha < 0.5 ? `For p-values in one direction, regulators prefer half the allowance usually used for both directions. Here, ${pctWords(G.alpha)} in one direction matches ${pctWords(2 * G.alpha)} shared equally between both directions.` : '';
  if (isEntangled(G)) {
    /* Entangled graph (Maurer and Bretz, 2013): the allowance is split across linked graphs; a question's share is
       the sum of its shares in all of them, and each graph hands its part on in its own way */
    const n = G.ent.comps.length;
    out.push(`The trial asks ${m} question${m > 1 ? 's' : ''} (${joinWords(G.nodes.map(nd => nameOf(nd.id, true)))}). ${allowed} That allowance is split between ${n} linked graphs (${joinWords(G.ent.comps.map((_, k) => `graph ${k + 1} holds ${pctWords(Q.toNum(G.ent.c[k]) * G.alpha)}`))}). A question's share at any time is the sum of its shares in all the graphs${closed ? '.' : ', and it can only be claimed as a success if its p-value is no bigger than that sum.'} When a question succeeds, each graph hands its part of the share on in its own way, so a share remembers which graph it came from.`);
    if (why) out.push(why);
    G.ent.comps.forEach((cs, k) => {
      const v = entViewGraph(G, k), ck = Q.toNum(G.ent.c[k]) * G.alpha;
      const withW = v.nodes.filter(nd => !Q.isZero(nd.w));
      let t = `Graph ${k + 1}: at the start, ${joinWords(withW.map(nd => `${nameOf(nd.id)} holds ${pctWords(Q.toNum(nd.w) * ck)}`)) || 'no question holds anything'}.`;
      const passes = v.nodes.map(nd => {
        const outs = v.edges.filter(e => e.from === nd.id && !Q.isZero(e.g));
        if (!outs.length) return null;
        if (outs.length === 1) return Q.eq(outs[0].g, Q.ONE) ? `When ${nameOf(nd.id)} succeeds, its whole share in this graph passes to ${nameOf(outs[0].to)}.` : `When ${nameOf(nd.id)} succeeds, it hands ${shareWords(outs[0].g)} of its share in this graph to ${nameOf(outs[0].to)}.`;
        return `When ${nameOf(nd.id)} succeeds, it hands ${joinWords(outs.map(e => `${shareWords(e.g)} of its share in this graph to ${nameOf(e.to)}`))}.`;
      }).filter(Boolean);
      out.push(t + (passes.length ? ' ' + passes.join(' ') : ''));
    });
    if (!closed && graphHasArrows(G)) out.push(REDRAWN_WORDS(' in each graph'));
    if (!closed) out.push('Handing allowance on is what lets a question with a very small p-value be claimed later, even though it started with no share. The order in which successes are found makes no difference to the final answer.');
    else if (tt === 'simes-mixture') out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together. The questions in each group are checked with a Simes test, using that group\'s part of the shares, and the combination is confirmed if any group passes. A Simes test can confirm a group when all of its p-values are fairly small even if none is below its own share. A question is claimed only when every combination that includes it passes the check. This relies on the test results within each group not being negatively related to one another.');
    else if (tt === 'parametric') out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together, using how strongly the test results are correlated to make the shares go further, and a question is claimed only when every combination that includes it passes the check. This needs the stated correlations to be right and the p-values to be one-sided.');
    else if (tt === 'simes-groups') out.push(PLAIN_SIMES_GROUPS);
    else out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together with a Simes test, which can confirm a combination when all of its p-values are fairly small even if none is below its own share, and a question is claimed only when every combination that includes it passes the check. This relies on the test results not being negatively related to one another.');
    return out;
  }
  out.push(`The trial asks ${m} question${m > 1 ? 's' : ''} (${joinWords(G.nodes.map(n => nameOf(n.id, true)))}). ${allowed} That allowance is shared out${closed ? ' as described below.' : ', and a question can only be claimed as a success if its p-value is no bigger than its share at the time.'}`);
  if (why) out.push(why);
  const withW = G.nodes.filter(n => !Q.isZero(n.w)), noW = G.nodes.filter(n => Q.isZero(n.w));
  const starts = withW.map(n => `${nameOf(n.id)} starts with ${pctWords(Q.toNum(n.w) * G.alpha)}`);
  let s = `At the start, ${joinWords(starts) || 'no question has a share'}.`;
  if (noW.length) s += ` ${joinWords(noW.map(n => nameOf(n.id)))} ${noW.length > 1 ? 'start' : 'starts'} with nothing, so ${noW.length > 1 ? 'they' : 'it'} cannot succeed until another question hands some allowance on.`;
  out.push(s);
  const passes = G.nodes.map(n => {
    const outs = G.edges.filter(e => e.from === n.id && !Q.isZero(e.g));
    if (!outs.length) return `${nameOf(n.id)} keeps its share: once it succeeds, nothing is handed on.`;
    if (outs.length === 1) return Q.eq(outs[0].g, Q.ONE) ? `When ${nameOf(n.id)} succeeds, its whole share passes to ${nameOf(outs[0].to)}.` : `When ${nameOf(n.id)} succeeds, it hands ${shareWords(outs[0].g)} of its share to ${nameOf(outs[0].to)}.`;
    return `When ${nameOf(n.id)} succeeds, it hands ${joinWords(outs.map(e => `${shareWords(e.g)} of its share to ${nameOf(e.to)}`))}.`;
  });
  out.push(...passes);
  if (!closed && graphHasArrows(G)) out.push(REDRAWN_WORDS(''));
  if (!closed) out.push('Handing allowance on is what lets a question with a very small p-value be claimed later, even though it started with no share. The order in which successes are found makes no difference to the final answer.');
  else if (tt === 'simes-mixture') out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together. The questions in each group are checked with a Simes test, using that group\'s part of the shares, and the combination is confirmed if any group passes. A Simes test can confirm a group when all of its p-values are fairly small even if none is below its own share. A question is claimed only when every combination that includes it passes the check. This relies on the test results within each group not being negatively related to one another.');
  else if (tt === 'parametric') out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together, using how strongly the test results are correlated to make the shares go further, and a question is claimed only when every combination that includes it passes the check. This needs the stated correlations to be right and the p-values to be one-sided.');
  else if (tt === 'simes-groups') out.push(PLAIN_SIMES_GROUPS);
  else out.push('These shares are not compared with the p-values one question at a time. Instead every combination of questions is checked together with a Simes test, which can confirm a combination when all of its p-values are fairly small even if none is below its own share, and a question is claimed only when every combination that includes it passes the check. This relies on the test results not being negatively related to one another.');
  return out;
}
/* One sentence per rejection. step: {label, p, level, manual, gave: [[toLabel, amountQ]], now: [[label, levelNumber]], redrawn?: [label]} */
function plainStepText(st, alpha) {
  let s = st.manual ? `Suppose ${st.label} succeeds.` : `${st.label} succeeded: its p-value ${fmtNum(st.p)} is within its share of ${pctWords(st.level)}.`;
  let handed = true;
  if (st.gave.length) s += ` Its share was handed on: ${joinWords(st.gave.map(([to, q]) => `${to} gained ${pctWords(Q.toNum(q) * alpha)}`))}.`;
  else if (st.wj !== undefined && !Q.isZero(st.wj)) s += ' Nothing was handed on.';
  else handed = false;
  /* 1.4.37 (C4): say why the split differs from the starting rules. redrawn: labels of the questions claimed
     (or supposed) before this one, set only when this question's arrows had been redrawn (arrowsRedrawn) */
  if (handed && st.redrawn && st.redrawn.length) {
    const many = st.redrawn.length > 1;
    s += st.manual ? ` ${joinWords(st.redrawn)} ${many ? 'were' : 'was'} supposed to succeed first, so the arrows had been redrawn.` : ` ${joinWords(st.redrawn)} had already been claimed, so the arrows had been redrawn.`;
  }
  if (st.now.length) s += ` Shares now: ${joinWords(st.now.map(([l, lv]) => `${l} ${pctWords(lv)}`))}.`;
  return s;
}

/* ---------- SAP / protocol text ---------- */
/* Bonferroni: the sequentially rejective procedure of Bretz et al. (2009). Simes, Simes within groups and
   parametric: a closed test (Bretz et al., 2011; Xi et al., 2017) whose intersection weights come from the graph;
   those paragraphs must not describe the step-by-step rejection rule, which does not apply to them.
   SAP / protocol text for the multiplicity strategy (revised in 1.1.4 after a review against the primary papers,
   the FDA guidance Multiple Endpoints in Clinical Trials (2022, Appendix 8) and real SAPs).
   Returns {paragraphs, heads, tables, refs}: heads[i] is the bold lead-in of paragraphs[i] (the paragraph text
   starts with it, so plain copies read naturally); refs is the reference list, kept separate from the text.
   Facts the graph cannot hold (success criterion, justifications, software) are left as [square-bracket
   placeholders] for the statistician to complete. */
/* The references of the SAP text (from 1.4.38 outside sapText(), so that the Export tab's How to cite uses the same
   strings). The multigrain entry depends on the graph, so it is added in sapText(). */
const SAP_REF = {
  bretz2009: 'Bretz F, Maurer W, Brannath W, Posch M (2009). A graphical approach to sequentially rejective multiple test procedures. Statistics in Medicine 28(4):586–604.',
  bretz2011: 'Bretz F, Posch M, Glimm E, Klinglmueller F, Maurer W, Rohmeyer K (2011). Graphical approaches for multiple comparison procedures using weighted Bonferroni, Simes, or parametric tests. Biometrical Journal 53(6):894–913.',
  marcus1976: 'Marcus R, Peritz E, Gabriel KR (1976). On closed testing procedures with special reference to ordered analysis of variance. Biometrika 63(3):655–660.',
  bh1997: 'Benjamini Y, Hochberg Y (1997). Multiple hypotheses testing with weights. Scandinavian Journal of Statistics 24(3):407–418.',
  by2001: 'Benjamini Y, Yekutieli D (2001). The control of the false discovery rate in multiple testing under dependency. Annals of Statistics 29(4):1165–1188.',
  bheller2007: 'Benjamini Y, Heller R (2007). False discovery rates for spatial signals. Journal of the American Statistical Association 102(480):1272–1281.',
  samuelcahn1996: 'Samuel-Cahn E (1996). Is the Simes improved Bonferroni procedure conservative? Biometrika 83(4):928–933.',
  block2008: 'Block HW, Savits TH, Wang J (2008). Negative dependence and the Simes inequality. Journal of Statistical Planning and Inference 138:4107–4110. doi:10.1016/j.jspi.2008.03.026',
  lu2016: 'Lu K (2016). Graphical approaches using a Bonferroni mixture of weighted Simes tests. Statistics in Medicine 35(22):4041–4055.',
  xi2017: 'Xi D, Glimm E, Maurer W, Bretz F (2017). A unified framework for weighted parametric multiple test procedures. Biometrical Journal 59(5):918–931.',
  genz2004: 'Genz A (2004). Numerical computation of rectangular bivariate and trivariate normal and t probabilities. Statistics and Computing 14:251-260.',
  genz2009: 'Genz A, Bretz F (2009). Computation of Multivariate Normal and t Probabilities. Lecture Notes in Statistics 195. Springer.',
  gmcp: 'Rohmeyer K, Klinglmueller F (2024). gMCP: Graph Based Multiple Comparison Procedures. R package version 0.8-17.',
  sarkar1998: 'Sarkar SK (1998). Some probability inequalities for ordered MTP2 random variables: a proof of the Simes conjecture. Annals of Statistics 26(2):494–504.',
  maurerbretz2013a: 'Maurer W, Bretz F (2013). Memory and other properties of multiple test procedures generated by entangled graphs. Statistics in Medicine 32(10):1739–1753.',
  maurerbretz2013b: 'Maurer W, Bretz F (2013). Multiple testing in group sequential trials using graphical approaches. Statistics in Biopharmaceutical Research 5(4):311–320.',
  glimm2010: 'Glimm E, Maurer W, Bretz F (2010). Hierarchical testing of multiple endpoints in group-sequential trials. Statistics in Medicine 29(2):219–228. doi:10.1002/sim.3748',
  maurer2011: 'Maurer W, Glimm E, Bretz F (2011). Multiple and repeated testing of primary, coprimary, and secondary hypotheses. Statistics in Biopharmaceutical Research 3(2):336–352.',
  strassburger2008: 'Strassburger K, Bretz F (2008). Compatible simultaneous lower confidence bounds for the Holm procedure and other Bonferroni-based closed tests. Statistics in Medicine 27(24):4914–4927.',
  spiers2026: 'Spiers ADV, Grayling MJ, Wheeler GM, Mander AP (2026). Gain-function optimisation of graphical multiple testing procedures for confirmatory clinical trials. arXiv:2609.19994.'
};
/* The sentence for a paper in the Export tab's How to cite (1.4.38; plan of 9 December, Niamh's choice "Sketchpad and
   methods"). It cites the method papers the plan lists from the SAP text's "Error rate and procedure" section: Bretz et al.
   (2009); for a closed test Bretz et al. (2011) too, Xi et al. (2017) for the parametric test, and from 1.8.0 Lu (2016) for
   Simes within groups, Bonferroni between; Maurer and Bretz (2013) for
   an entangled graph; and Spiers et al. (2026) for a graph from multigrain, worded as in the SAP text's "Choice of the graph"
   (chosen, or derived and then edited by hand). Returns the text and its references, with the Sketchpad's own, sorted as the
   SAP text sorts them. o is passed to citeParts() for the self-tests. */
function citeSentence(G, o) {
  const c = citeParts(o);
  const tt = (G.test || defaultTest()).type, closed = tt !== 'bonferroni', ent = isEntangled(G);
  const inText = ['Bretz et al., 2009' + (closed ? ', 2011' : '')], keys = closed ? ['bretz2009', 'bretz2011'] : ['bretz2009'];
  if (ent) { inText.push('Maurer and Bretz, 2013'); keys.push('maurerbretz2013a'); }
  if (tt === 'parametric') { inText.push('Xi et al., 2017'); keys.push('xi2017'); }
  /* 1.8.0 (Niamh's yes, 18 December): the adjusted p-values of this test are Lu's (2016, eqs. 2 and 3, p. 4042) */
  if (tt === 'simes-mixture') { inText.push('Lu, 2016'); keys.push('lu2016'); }
  let text = `Figure [X] shows the graph of the multiple testing procedure (${inText.join('; ')}).`;
  if (!ent && G.opt) {
    const same = !G.opt.graphKey || G.opt.graphKey === graphKey(G);
    text += same ? ' The graph was chosen by gain-function optimisation (Spiers et al., 2026).' : ' The graph was derived from one chosen by gain-function optimisation (Spiers et al., 2026) and then edited by hand.';
    keys.push('spiers2026');
  }
  text += ` It was drawn with the Multiplicity Graph Sketchpad, version ${c.version} (Fitzgerald, ${c.year}). The graph file is in the supplementary material.`;
  return { text, refs: [...keys.map(k => SAP_REF[k]), citeText(o)].sort((x, y) => x.localeCompare(y)) };
}
/* The SAP text's "Sample size" paragraph (1.6.0), from a result of the Power tab's Sample size section.
   s: { n, nTreat (null at 1:1), ratio, power, target, prev: { n, power } or null, range: [low, high], rangeOpen: [bool, bool],
   effects: [{ label, d, share }], success: null (at least one rejected) or { rule: 'any' or 'all', labels },
   corr: a number for every pair, or [{ a, b, v }] pair by pair, nSim }. a: alpha as text; two: two-sided p-values. The power
   is always for one-sided z-tests at alpha, as in the Power tab. */
function sapSampleSize(s, a, two) {
  /* one decimal, or more (up to four) when fewer would round a power below the target up to it, or one at or above
     the target down below it (as ssPct in ui.js) */
  const pc = x => { let k = 1, t = (100 * x).toFixed(1); while (k < 4 && (x < s.target ? Number(t) >= 100 * s.target : Number(t) < 100 * s.target)) t = (100 * x).toFixed(++k); return t + '%'; };
  const num = k => k.toLocaleString('en-GB');
  const goal = !s.success ? 'rejecting at least one hypothesis'
    : s.success.labels.length === 1 ? `rejecting ${s.success.labels[0]}`
    : s.success.rule === 'all' ? `rejecting ${s.success.labels.length === 2 ? 'both ' : 'all of '}${joinWords(s.success.labels)}`
    : `rejecting at least one of ${joinWords(s.success.labels)}`;
  const who = s.nTreat == null ? `${num(s.n)} patients per group` : `${num(s.n)} patients on control and ${num(s.nTreat)} on each treatment arm (allocation ${fmtNum(s.ratio, 6)}:1, treatment to control)`;
  const unit = s.nTreat == null ? 'per group' : 'on control';
  let t = `With ${who}, the probability of ${goal} is ${pc(s.power)}, against a target of ${fmtNum(100 * s.target, 6)}%.`;
  if (s.prev) t += ` With ${num(s.prev.n)} ${unit} it is ${pc(s.prev.power)}.`;
  t += ` The power was estimated by simulating the procedure above with one-sided z-tests at α = ${a}, from ${num(s.nSim)} simulated trials (seed 2009; the same trials at every sample size).${two ? ' [The procedure above uses two-sided p-values. Check that one-sided tests at this α match the planned analysis.]' : ''}`;
  t += ` The assumed standardised effects (the true difference divided by the standard deviation) are ${joinWords(s.effects.map(e => `${fmtNum(e.d, 6)} for ${e.label}${e.d === 0 ? ' (no effect)' : ''}`))}.`;
  const part = s.effects.filter(e => e.share !== 100);
  if (part.length) t += ` Some hypotheses are tested on part of the patients: ${joinWords(part.map(e => `${e.label} on ${fmtNum(e.share, 6)}%`))}.`;
  if (s.effects.length > 1) t += typeof s.corr === 'number' ? ` The correlation between every pair of test statistics is assumed to be ${fmtNum(s.corr, 6)}.` : ` The correlations between the test statistics are assumed to be ${joinWords(s.corr.map(c => `${fmtNum(c.v, 6)} for ${c.a} and ${c.b}`))}.`;
  const [lo, hi] = s.range, open = s.rangeOpen || [false, false];
  t += lo === hi && !open[0] && !open[1] ? ' Simulation error does not change this sample size.'
    : ` Allowing for simulation error, the sample size lies between ${open[0] ? 'at most ' : ''}${num(lo)} and ${num(hi)}${open[1] ? ' or more' : ''} ${unit}.`;
  t += ' The calculation assumes known variances; with t-tests and small groups a few more patients are needed. [Increase the sample size to allow for dropout.]';
  return t;
}
function sapText(G, opts = {}) {
  const fmtW = q => (Q.isExactShort(q) ? Q.exact(q) : Q.dec(q));
  const nm = n => (n.desc ? `${n.label} (${n.desc})` : n.label);
  const lab = id => (G.nodes.find(x => x.id === id) || {}).label;
  const m = G.nodes.length, aNum = G.alpha, a = fmtNum(aNum, 6);
  const two = G.sided === 'two';
  const sided = two ? 'two-sided' : 'one-sided';
  const tt = (G.test || defaultTest()).type;
  const closed = tt !== 'bonferroni';
  const upscale = closed && !!(G.test && G.test.upscale);
  const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))];
  const NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const count = k => (k < NUMW.length ? NUMW[k] : String(k));
  const REF = Object.assign({}, SAP_REF, {
    multigrain: `Spiers A, Moldovan-Grünfeld D (2026). multigrain: Optimise Graphical Approaches to Multiple Testing Procedures. R package${G.opt && /^multigrain \S/.test(G.opt.package || '') ? ' version ' + G.opt.package.replace(/^multigrain\s+/, '') : ''}. https://CRAN.R-project.org/package=multigrain`
  });
  const refs = [];
  const cite = (...keys) => { for (const k of keys) if (!refs.includes(REF[k])) refs.push(REF[k]); };
  const P = [], H = [];
  const add = (head, text) => { H.push(head); P.push(head + '. ' + text); };
  const lvl = x => fmtNum(x * aNum, 6);
  /* Entangled graph (Maurer and Bretz, 2013): the text describes each component graph and the combined rule
     level_i = α Σ_h c_h w_hi (Algorithm 1, p. 1743); closed tests use the Algorithm 2 weights (p. 1745). */
  const ent = isEntangled(G);
  const views = ent ? G.ent.comps.map((_, k) => entViewGraph(G, k)) : null;
  const nComp = ent ? views.length : 1;
  const cText = k => (G.ent.cexpr && G.ent.cexpr[k] ? `${exprDisplay(G.ent.cexpr[k])} = ${fmtW(G.ent.c[k])}` : fmtW(G.ent.c[k]));
  const compW = (k, id) => views[k].nodes.find(n => n.id === id).w;
  const combW = id => (ent ? views.reduce((s, v, k) => Q.add(s, Q.mul(G.ent.c[k], compW(k, id))), Q.ZERO) : G.nodes.find(n => n.id === id).w);
  const compTitle = k => `component graph ${k + 1} (c${k + 1} = ${cText(k)})`;

  /* 1. Hypotheses */
  const anyDesc = G.nodes.some(n => n.desc);
  let hyp = `The confirmatory family consists of the ${count(m)} null hypotheses in Table [X.1]: ${joinWords(G.nodes.map(nm))}.`;
  if (!G.nodes.every(n => n.desc)) hyp += ` [State each null hypothesis${anyDesc ? ' that has no description' : ''}: endpoint, comparison, population, handling of intercurrent events, summary measure and direction (the estimand, ICH E9(R1)).]`;
  if (groups.length) hyp += ' ' + groups.map(g => { const h = G.nodes.filter(n => n.group === g).map(n => n.label); return `The ${g} hypotheses ${h.length > 1 ? 'are' : 'is'} ${joinWords(h)}.`; }).join(' ');
  hyp += ' No multiplicity adjustment will be made for endpoints outside this family. [Their p-values will be labelled nominal, meaning not adjusted for multiplicity, and no confirmatory conclusion will be drawn from them.]';
  add('Hypotheses', hyp);

  /* 2. Error rate and procedure */
  const rate = two
    ? (closed
      ? `The family-wise error rate for these hypotheses will be controlled in the strong sense at two-sided α = ${a}, with two-sided p-values in every intersection test`
      : `The family-wise error rate for these hypotheses will be controlled in the strong sense at two-sided α = ${a}, that is, one-sided ${fmtNum(aNum / 2, 6)} in the direction of benefit`)
    : `The family-wise error rate for these hypotheses will be controlled in the strong sense at one-sided α = ${a}`;
  let proc;
  const entIntro = ent ? ` The testing strategy is an entangled graph (Maurer and Bretz, 2013): ${count(nComp)} component graphs on the same hypotheses, shown in Figure [X], with component weights ${joinWords(views.map((_, k) => `c${k + 1} = ${cText(k)}`))}${Q.eq(views.reduce((s, _, k) => Q.add(s, G.ent.c[k]), Q.ZERO), Q.ONE) ? '' : ' (the component weights add up to less than 1, so the procedure does not use the full α)'}.` : '';
  if (!closed && ent) {
    proc = `${rate}, using the graphical approach of Bretz et al. (2009) in its entangled form (Maurer and Bretz, 2013).${entIntro} Each hypothesis H_i will be tested at the local significance level α × (c1 × w1i + c2 × w2i${nComp > 2 ? ' + …' : ''}), the sum over the component graphs of the component weight times the current weight of H_i in that component graph (Maurer and Bretz, 2013, Algorithm 1, p. 1743). The procedure is equivalent to a closed testing procedure with weighted Bonferroni tests whose weights are the same sums over the component graphs (Maurer and Bretz, 2013, Algorithm 2, p. 1745), and controls the family-wise error rate for any dependence between the test statistics.`;
    cite('bretz2009', 'maurerbretz2013a');
  } else if (!closed) {
    proc = `${rate}, using the graphical approach of Bretz et al. (2009). The testing strategy is shown in Figure [X]. The procedure is equivalent to a closed testing procedure with weighted Bonferroni tests, and controls the family-wise error rate for any dependence between the test statistics.`;
    cite('bretz2009');
  } else {
    const what = tt === 'parametric' ? 'weighted parametric tests (Xi et al., 2017)' : tt === 'simes' ? 'weighted Simes tests (Benjamini and Hochberg, 1997)' : tt === 'simes-mixture' ? 'weighted Simes tests within groups of hypotheses, combined between groups by the Bonferroni inequality (Bretz et al., 2011, eq. 8; Lu, 2016)' : 'weighted Simes tests within groups of hypotheses and weighted Bonferroni tests otherwise';
    proc = `${rate}, using a closed testing procedure (Marcus et al., 1976) with ${what}, with weights defined by the ${ent ? 'entangled graph (Bretz et al., 2009, 2011; Maurer and Bretz, 2013, p. 1746)' : 'graph (Bretz et al., 2009, 2011)'}.${ent ? entIntro : ' The testing strategy is shown in Figure [X].'} ${tt === 'parametric' ? 'The procedure assumes that the test statistics are multivariate normal within blocks of hypotheses with known correlations' : tt === 'simes-mixture' || tt === 'simes-groups' ? 'The procedure assumes positively dependent test statistics within each group' : 'The procedure assumes positively dependent test statistics'}; the assumptions and the test of each intersection hypothesis are given under Technical details.`;
    cite('bretz2009', 'bretz2011', 'marcus1976');
    if (ent) cite('maurerbretz2013a');
    if (tt === 'parametric') cite('xi2017'); else cite('bh1997');
    if (tt === 'simes-mixture') cite('lu2016');
  }
  add('Error rate and procedure', proc);

  /* 3. Initial allocation */
  const nodesW = ent ? G.nodes.map(n => Object.assign({}, n, { w: combW(n.id), wexpr: undefined })) : G.nodes;
  const withW = nodesW.filter(n => !Q.isZero(n.w)), noW = nodesW.filter(n => Q.isZero(n.w));
  const byW = [];
  for (const n of withW) { const k = byW.find(x => Q.eq(x.w, n.w)); if (k) k.ns.push(n); else byW.push({ w: n.w, ns: [n] }); }
  let alloc = byW.map(x => {
    const wtxt = x.ns[0].wexpr ? exprDisplay(x.ns[0].wexpr) + ' = ' + fmtW(x.w) : fmtW(x.w);
    return closed
      ? `${joinWords(x.ns.map(n => n.label))} ${x.ns.length > 1 ? 'each have' : 'has'} initial weight ${wtxt}`
      : `${joinWords(x.ns.map(n => n.label))} will ${x.ns.length > 1 ? 'each ' : ''}initially be tested at ${sided} level ${lvl(Q.toNum(x.w))} (weight ${wtxt})`;
  });
  alloc = alloc.length ? alloc.join('; ') + '.' : '';
  if (ent) {
    /* the weights in each component graph first, then the combined weights */
    const perComp = views.map((v, k) => {
      const wn = v.nodes.filter(n => !Q.isZero(n.w));
      return `In ${compTitle(k)}, ${wn.length ? joinWords(wn.map(n => `${n.label} has initial weight ${n.wexpr ? exprDisplay(n.wexpr) + ' = ' + fmtW(n.w) : fmtW(n.w)}`)) : 'every hypothesis has initial weight 0'}${wn.length < v.nodes.length ? ` and ${joinWords(v.nodes.filter(n => Q.isZero(n.w)).map(n => n.label))} ${v.nodes.length - wn.length > 1 ? 'have' : 'has'} weight 0` : ''}.`;
    }).join(' ');
    alloc = `${perComp} Taken together (combined weight c1 × w1i + c2 × w2i${nComp > 2 ? ' + …' : ''}, Table [X.1]): ${alloc}`;
  }
  let wsum = Q.ZERO; for (const n of nodesW) wsum = Q.add(wsum, n.w);
  if (!Q.eq(wsum, Q.ONE)) alloc += ` The initial ${ent ? 'combined ' : ''}weights add up to ${fmtW(wsum)}, so the procedure does not use the full α.`;
  if (noW.length) {
    const anyEdgeTo = id => (ent ? views.some(v => v.edges.some(e => e.to === id && !Q.isZero(e.g))) : G.edges.some(e => e.to === id && !Q.isZero(e.g)));
    const reach = noW.filter(n => anyEdgeTo(n.id));
    const never = noW.filter(n => !reach.includes(n));
    if (reach.length && !closed) alloc += ` ${joinWords(reach.map(n => n.label))} ${reach.length > 1 ? 'receive' : 'receives'} no initial significance level (weight 0): ${reach.length > 1 ? 'each' : 'it'} can be tested only after significance level has been passed to it from a rejected hypothesis.`;
    if (reach.length && closed) alloc += ` ${joinWords(reach.map(n => n.label))} ${reach.length > 1 ? 'have' : 'has'} weight 0 in the global intersection hypothesis and ${reach.length > 1 ? 'receive' : 'receives'} weight only in intersection hypotheses that leave out the hypotheses passing weight to ${reach.length > 1 ? 'them' : 'it'}.`;
    if (never.length) alloc += ` ${joinWords(never.map(n => n.label))} ${never.length > 1 ? 'have' : 'has'} weight 0 and no transition weight leads to ${never.length > 1 ? 'them' : 'it'}, so ${never.length > 1 ? 'they' : 'it'} can never be rejected.`;
  }
  add('Initial allocation', alloc.trim());

  /* 4. Propagation */
  const unit = closed ? 'weight' : 'level';
  const passesOf = (nodes, edges) => nodes.map(n => {
    const outs = edges.filter(e => e.from === n.id && !Q.isZero(e.g));
    if (!outs.length) return `${n.label} passes nothing on`;
    if (outs.length === 1 && !outs[0].expr && Q.eq(outs[0].g, Q.ONE)) return `${n.label} passes all of its ${unit} to ${lab(outs[0].to)}`;
    return `${n.label} passes ${joinWords(outs.map((e, k) => `${e.expr ? exprDisplay(e.expr) : fmtW(e.g)}${k === 0 ? ` of its ${unit}` : ''} to ${lab(e.to)}`))}`;
  });
  const listPasses = p => (p.length > 1 ? p.slice(0, -1).join('; ') + '; and ' + p[p.length - 1] : p[0]);
  const initial = ent
    ? views.map((v, k) => `Initially, in ${compTitle(k)}, ${listPasses(passesOf(v.nodes, v.edges))}.`).join(' ')
    : `In the initial graph, ${listPasses(passesOf(G.nodes, G.edges))}.`;
  const dir = two ? ' and the estimated effect favours [the experimental treatment]' : '';
  let prop;
  if (!closed && ent) {
    prop = `A hypothesis will be rejected if its ${sided} p-value is at most its current local significance level${dir}. When a hypothesis is rejected, it will be removed from every component graph with the update of Bretz et al. (2009), its weight in each component graph being passed on according to that component graph's transition weights (Table [X.2]), and the local level of each remaining hypothesis will be recomputed as α times the sum over the component graphs of the component weight times its current weight (Maurer and Bretz, 2013, Algorithm 1, p. 1743). ${initial} After each rejection the weights and transition weights are updated, so later proportions can differ from these. Testing will continue until no further hypothesis can be rejected. The final set of rejected hypotheses does not depend on the order in which hypotheses are tested.`;
  } else if (!closed) {
    prop = `A hypothesis will be rejected if its ${sided} p-value is at most its current local significance level${dir}. When a hypothesis is rejected, its local level will be passed on according to the transition weights in Table [X.2], and the graph will be updated with Algorithm 1 of Bretz et al. (2009). ${initial} After each rejection the weights and transition weights are updated, so later proportions can differ from these. Testing will continue until no further hypothesis can be rejected. The final set of rejected hypotheses does not depend on the order in which hypotheses are tested.`;
  } else {
    prop = `The weights of each intersection hypothesis will be derived from the initial weights (Table [X.1]) and the transition weights (Table [X.2]) by removing the hypotheses not in the intersection one at a time with Algorithm 1 of Bretz et al. (2011)${ent ? ', in every component graph, the weight of a hypothesis in the intersection being the sum over the component graphs of the component weight times its weight there (Maurer and Bretz, 2013, Algorithm 2, p. 1745)' : ''}; the result does not depend on the order of removal. ${initial} After each removal the weights and transition weights are updated, so later proportions can differ from these. An elementary hypothesis will be rejected if and only if every intersection hypothesis containing it is rejected (closure principle). With ${tt === 'parametric' ? 'parametric' : 'Simes'} tests the graph defines the weights of the intersection hypotheses; it is not a sequence of tests, and the closed test is not consonant in general, so it is not carried out step by step (Bretz et al., 2011, ${tt === 'parametric' ? 'eq. 4, p. 901' : 'section 3.3, p. 906'}).${two ? ' A hypothesis rejected with an estimated effect that does not favour [the experimental treatment] will not be claimed as a benefit.' : ''}`;
  }
  /* Not alpha-exhaustive: say so, with an example from the closure */
  const exh = isAlphaExhaustive(G);
  let lowest = null;
  if (exh === false && m >= 2 && m <= 12) {
    const W = closureWeights(floatGraph(G));
    let best = -1, bw = 1;
    for (let i = 0; i < m; i++) { const w = W[(1 << i) * m + i]; if (w < bw - 1e-9) { bw = w; best = i; } }
    if (best >= 0) lowest = { label: G.nodes[best].label, w: bw };
  }
  if (exh === false && Q.eq(wsum, Q.ONE) && !upscale) {
    if (!closed) prop += ` In some rejection sequences, significance level is not passed on${lowest ? `; for example, if all other hypotheses are rejected, ${lowest.label} is tested at ${sided} level ${fmtNum(lowest.w * aNum, 6)}` : ''}. The procedure therefore does not always use the full α.`;
    else prop += ` The graph is not α-exhaustive: in some intersection hypotheses the weights sum to less than 1${lowest ? `; for example, the intersection hypothesis consisting of ${lowest.label} alone has weight ${fmtNum(lowest.w, 6)} and is tested at level ${fmtNum(lowest.w * aNum, 6)}` : ''}. As a result, a hypothesis can be rejected even when the hypotheses that pass weight to it are not, so the order of testing suggested by the graph is not guaranteed.`;
  }
  /* Symbolic weights */
  const vnames = Object.keys(G.vars || {});
  /* ε stands for the infinitesimal weights only on an arrow, and only when it is small; otherwise it is a parameter like
     any other (1.8.3) */
  const hasEps = vnames.includes('ε') && Q.cmp(G.vars['ε'], EPS_LARGEST) <= 0 && (ent ? G.ent.comps.map((_, k) => entViewGraph(G, k)) : [G]).some(X => X.edges.some(e => e.expr && exprVars(e.expr).includes('ε')));
  const epsAsGMCP = hasEps && Q.eq(G.vars['ε'], Q.make(1n, 1000n));
  if (hasEps) prop += ` Edges labelled ε are the infinitesimal weights of Bretz et al. (2009, section 3.3): ${closed ? 'weight' : 'level'} passes along them only when no other route is open. For computation ε = ${fmtW(G.vars['ε'])}${epsAsGMCP ? ', as in the gMCP package' : ''}. A small share of ${closed ? 'weight' : 'level'} then always passes along these edges, so decisions can differ from those of the infinitesimal procedure when a p-value is very close to a critical value, or smaller than the small level passed along these edges.`;
  const others = vnames.filter(v => v !== 'ε' || !hasEps);
  if (others.length) prop += ` The graph uses the parameter${others.length > 1 ? 's' : ''} ${joinWords(others.map(v => `${v} = ${fmtW(G.vars[v])}`))}; the tables give the resulting numeric weights.`;
  if (epsAsGMCP) cite('gmcp');
  add('Propagation', prop);

  /* 4b. Choice of the graph, when it came from multigrain: the gain function only when sharing is on */
  if (!ent && G.opt) {
    const O = G.opt, same = !O.graphKey || O.graphKey === graphKey(G);
    const inp = O.inputs || {};
    const assume = inp.powerNominal ? ` under the planning assumptions of ${joinWords(G.nodes.map((n, i) => `${fmtNum(100 * inp.powerNominal[i], 4)}% power for ${n.label}`))}${inp.corrMatrix ? (() => { const off = []; for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) off.push(inp.corrMatrix[i][j]); return off.length && off.every(v => Math.abs(v - off[0]) < 1e-12) ? ` and a correlation of ${fmtNum(off[0], 4)} between every pair of test statistics` : ' and the correlations between the test statistics given in Table [X.4]'; })() : ''}` : '';
    let txt = same
      ? `The initial weights and transition weights were chosen by gain-function optimisation (Spiers et al., 2026)${O.package ? ` with the R package ${O.package}` : ''}: among the graphs allowed by the prespecified constraints, the one maximising the expected gain${assume}${inp.nsim ? `, estimated over ${inp.nsim.toLocaleString('en-GB')} simulated trials` : ''}.${O.expectedGain != null ? ` The expected gain of the chosen graph was ${fmtNum(O.expectedGain, 4)} on the simulated sample used for the optimisation${O.localPower ? `, with local powers (the probability that each hypothesis is rejected with this graph) of ${joinWords(G.nodes.map((n, i) => `${fmtNum(100 * O.localPower[i], 4)}% for ${n.label}`))}` : ''}.` : ''}`
      : `The graph was derived from one chosen by gain-function optimisation (Spiers et al., 2026)${O.package ? ` with the R package ${O.package}` : ''}${assume} and then edited by hand. [State what was changed and why.]`;
    txt += O.share && O.gain ? ` The gain function was ψ(r) = ${O.gain}, where r1, r2, ... indicate rejection of ${joinWords(G.nodes.map(n => n.label))}.` : ' [The gain function is not reproduced here. Spiers et al. (2026) note that it may encode commercially sensitive judgements and need not be disclosed; only the resulting graph is prespecified.]';
    txt += ' The optimisation chose the weights only; the error rate control stated above does not depend on how they were chosen.';
    add('Choice of the graph', txt);
    cite('spiers2026', 'multigrain');
  }

  /* 4c. Sample size (1.6.0): only when the page passes a current result from the Power tab's Sample size section */
  if (opts.sampleSize) add('Sample size', sapSampleSize(opts.sampleSize, a, two));

  /* 5. Conclusions, interim analyses, reporting */
  add('Conclusions', 'A hypothesis rejected by this procedure will be declared statistically significant. No confirmatory conclusion will be drawn for a hypothesis that is not rejected. [The study will be considered positive if ...]');
  add('Interim analyses', 'Each hypothesis will be tested once, at the final analysis. [Or, for a group sequential design: state the spending function and the definition of the information fraction for each hypothesis. The boundary for a hypothesis at each look will be computed from its spending function at its current local level, not by scaling a boundary computed at the full α (Maurer and Bretz, 2013, section 4). When a hypothesis gains level after a rejection, its boundaries will be computed again at the new level. A hypothesis rejected at one look stays rejected at later looks. State whether a hypothesis may be rejected on the evidence of an earlier look (sequential p-values) or only on the current look (repeated p-values). A secondary hypothesis will not be tested with the single-analysis critical value at α at the look where its primary hypothesis is rejected; that strategy can raise the family-wise error rate above α (Glimm, Maurer and Bretz, 2010; Maurer, Glimm and Bretz, 2011, section 3.1). Its boundary will come from its own spending function, as if it were tested at every look. State how treatment effects will be estimated if the trial stops early, since unadjusted estimates tend to run high after early stopping.]');
  cite('maurerbretz2013b', 'glimm2010', 'maurer2011');
  /* 1.5.0: for the Bonferroni graph with one-sided p-values, the bracket also offers the compatible simultaneous intervals of
     the Test tab (Strassburger and Bretz, 2008, eq. (10), p. 4919; Bretz et al., 2009, section 3.2, pp. 595-596) */
  const sci = !closed && !ent && !two;
  if (sci) cite('strassburger2008');
  add('Reporting', `Unadjusted p-values will be reported for every hypothesis, [together with multiplicity-adjusted p-values (${closed ? 'for each hypothesis, the largest p-value of the intersection hypotheses containing it, where the p-value of an intersection hypothesis is the smallest level at which it can be rejected; Bretz et al., 2011, section 3.2' : 'Bretz et al., 2009, section 3.1'})], each labelled as unadjusted or adjusted. Confidence intervals will be presented at the nominal [95%] level and are not adjusted for multiplicity${sci ? `[; Bonferroni-adjusted confidence intervals, or one-sided simultaneous confidence intervals compatible with the testing procedure (Strassburger and Bretz, 2008; Bretz et al., 2009, section 3.2), will also be presented. The compatible intervals show only that the effect of a rejected hypothesis lies beyond its null value; they may show more when every hypothesis is rejected]` : '[; Bonferroni-adjusted confidence intervals will also be presented]'}. Conclusions about the hypotheses will be based on the testing procedure above. Analyses will use [software and version].`);

  /* 6. Technical details (closed tests only) */
  const tables = [];
  if (closed) {
    const scale = upscale
      ? (tt === 'parametric'
        ? ' The weights of each intersection hypothesis will first be increased proportionally so that they sum to 1 (Xi et al., 2017, section 4.2).'
        : ' The weights of each intersection hypothesis will first be increased proportionally so that they sum to 1 (as with upscale = TRUE in the gMCP package).')
      : '';
    if (upscale && tt !== 'parametric') cite('gmcp');
    const upNote = upscale && exh === false ? ` The graph is not α-exhaustive, so rescaling changes the procedure: some intersection hypotheses are tested at the full α rather than at α times the sum of their weights${lowest ? `; for example, ${lowest.label} alone is tested at level ${a} rather than ${fmtNum(lowest.w * aNum, 6)}` : ''}. The procedure therefore does not keep the gatekeeping property that the graph suggests.` : '';
    let tech;
    if (tt === 'parametric') {
      tech = `Each intersection hypothesis H_J will be tested with the weighted parametric test of Xi et al. (2017, section 4.3, eq. 6).${scale} The hypotheses in J are split into blocks: the correlations are known within a block (Table [X.3]) and not between blocks. Within each block B, H_J is rejected if p_i ≤ c_{J,B} w_i(J) α for some i in B, where w_i(J) are the ${upscale ? 'rescaled ' : ''}weights and the constant c_{J,B} ≥ 1 is chosen so that, under H_J, this event has probability α times the sum of w_i(J) over B. The blocks are combined by the Bonferroni inequality, so H_J is tested at level ${upscale ? 'α' : 'α times the sum of its weights'}; because each block has its own constant, a block with one hypothesis has c = 1. This differs from the single common constant for all blocks of Bretz et al. (2011, eq. 3), used by the gMCP package. Within each block, the one-sided test statistics are assumed to be multivariate normal with the correlations in Table [X.3]; [the test statistics are z statistics / are treated as approximately normal]. Multivariate normal probabilities are computed by numerical integration: for blocks of up to four hypotheses exactly, by the bivariate routine of Genz (2004) and recursive conditioning (Genz and Bretz, 2009, section 2.1.2); for larger blocks by a randomised quasi-Monte Carlo lattice rule (Genz and Bretz, 2009) with a fixed random seed, so that results can be reproduced, and a reported Monte Carlo standard error.${upNote}`;
      cite('genz2004', 'genz2009', 'gmcp');
    } else {
      const simesRule = 'p_j is at most α times the sum of w_k(J) over the hypotheses k in J with p_k ≤ p_j';
      const cond = `The weighted Simes test controls its level when the test statistics are positively regression dependent on the subset of true null hypotheses (PRDS; Bretz et al., 2011, section 3.3, citing Kling, 2005). This holds, for example, for one-sided tests whose statistics are multivariate normal with non-negative correlations (Benjamini and Yekutieli, 2001, section 3.1; Benjamini and Heller, 2007). For one-sided tests it may exceed its level under negative correlation (Samuel-Cahn, 1996; Block, Savits and Wang, 2008, Example 1).${two ? ' The p-values here are two-sided, so the condition concerns the absolute values of the test statistics. It holds for two normal statistics with any correlation (Samuel-Cahn, 1996) and for equicorrelated normal statistics (Sarkar, 1998, Proposition 3.2), but is not established for general correlation matrices.' : ''} The assumption is considered to hold here because [justification].`;
      if (two) cite('sarkar1998');
      cite('by2001', 'bheller2007', 'samuelcahn1996', 'block2008');
      if (tt === 'simes-mixture') {
        /* 1.7.0: Bretz et al. (2011, section 3.3, eq. 8, p. 907) and Lu (2016, section 2, eqs. 1 to 3, p. 4042). Both
           need the Simes conditions only within each set of the partition. */
        tech = `Each intersection hypothesis H_J will be tested with a Bonferroni mixture of weighted Simes tests (Bretz et al., 2011, section 3.3, eq. 8; Lu, 2016, section 2), using the weights w_j(J) derived from the graph.${scale} The hypotheses in J are split by group (${groups.length ? 'groups: ' + groups.join('; ') : '[no groups are defined]'}); a hypothesis that belongs to no group forms a group of its own. Write J_h for the hypotheses of J in group h. H_J is rejected if, for some group h and some j in J_h, p_j is at most α times the sum of w_k(J) over the hypotheses k in J_h with p_k ≤ p_j. Each group is thus tested with the weighted Simes test at level α times the sum of its weights, and the groups are combined by the Bonferroni inequality, so ${upscale ? 'with rescaled weights H_J is tested at level α' : 'H_J is tested at level α times the sum of its weights'}. The adjusted p-values are computed as in Lu (2016, eqs. 2 and 3). The test needs no assumption about the dependence between groups. ${cond.replace('when the test statistics are', 'when the test statistics within each group are')}${upNote}`;
      } else if (tt === 'simes') {
        tech = `Each intersection hypothesis H_J will be tested with the weighted Simes test (Benjamini and Hochberg, 1997; Bretz et al., 2011, section 3.3, eqs. 5 and 6), using the weights w_j(J) derived from the graph.${scale} H_J is rejected if, for some j in J, ${simesRule}; ${upscale ? 'with rescaled weights this test has level α' : 'this test has level α times the sum of the weights'}. ${cond}${upNote}`;
      } else {
        tech = `Each intersection hypothesis H_J will be tested with the weighted Simes test when all of its hypotheses belong to the same group (${groups.length ? 'groups: ' + groups.join('; ') : '[no groups are defined]'}), and with the weighted Bonferroni test otherwise, as in the function simes.on.subsets.test of the gMCP package (Rohmeyer and Klinglmueller, 2024).${scale} The weighted Simes test rejects H_J if, for some j in J, ${simesRule}. This rule is more conservative than the Bonferroni mixture of weighted Simes tests of Bretz et al. (2011, eq. 8) and Lu (2016), which applies the Simes test within each group of an intersection. ${cond.replace('when the test statistics are', 'when the test statistics within each group are')}${upNote}`;
        cite('gmcp', 'lu2016');
      }
    }
    add('Technical details', tech);
  }

  /* Tables */
  const labels = G.nodes.map(n => n.label);
  const transRows = (nodes, edges, diag) => nodes.map(x => nodes.map(y => {
    if (x.id === y.id) return fmtW((diag && diag[x.id]) || Q.ZERO);
    const e = edges.find(z => z.from === x.id && z.to === y.id);
    return e ? (e.expr ? `${exprDisplay(e.expr)} = ${fmtW(e.g)}` : fmtW(e.g)) : '0';
  }));
  const wCell = n => (n.wexpr ? `${exprDisplay(n.wexpr)} = ${fmtW(n.w)}` : fmtW(n.w));
  if (ent) {
    const h1 = ['Hypothesis', 'Description', ...views.map((_, k) => `Initial weight in component graph ${k + 1} (c${k + 1} = ${cText(k)})`), 'Combined initial weight', closed ? `Combined weight × α (α = ${a})` : `Initial ${sided} level (α = ${a})`];
    if (groups.length) h1.push('Group');
    tables.push({ title: 'Table [X.1]. Hypotheses, initial weights in each component graph, combined weights and levels', header: h1, rows: G.nodes.map(n => { const cw = combW(n.id); const r = [n.label, n.desc || '[description]', ...views.map(v => wCell(v.nodes.find(x => x.id === n.id))), fmtW(cw), fmtNum(Q.toNum(cw) * aNum, 6)]; if (groups.length) r.push(n.group || ''); return r; }) });
    views.forEach((v, k) => { const rows = transRows(v.nodes, v.edges, null); tables.push({ title: `Table [X.2${nComp > 1 ? String.fromCharCode(97 + k) : ''}]. Transition weights of component graph ${k + 1} (c${k + 1} = ${cText(k)}; row: from, column: to)`, header: ['From \\ To', ...labels], rows: labels.map((l, i) => [l, ...rows[i]]) }); });
  } else {
    const rows = transRows(G.nodes, G.edges, G.diag);
    const h1 = ['Hypothesis', 'Description', 'Initial weight', closed ? `Initial weight × α (α = ${a})` : `Initial ${sided} level (α = ${a})`];
    if (groups.length) h1.push('Group');
    tables.push({ title: 'Table [X.1]. Hypotheses, initial weights and levels', header: h1, rows: G.nodes.map(n => { const r = [n.label, n.desc || '[description]', wCell(n), fmtNum(Q.toNum(n.w) * aNum, 6)]; if (groups.length) r.push(n.group || ''); return r; }) });
    tables.push({ title: 'Table [X.2]. Transition weights (row: from, column: to)', header: ['From \\ To', ...labels], rows: labels.map((l, i) => [l, ...rows[i]]) });
  }
  if (tt === 'parametric') {
    const corr = (G.test && G.test.corr) || {};
    const at = (i, j) => { if (i === j) return 1; const p = G.nodes[i].id, q = G.nodes[j].id; const v = corr[p < q ? p + '|' + q : q + '|' + p]; return v == null ? null : v; };
    let blockTxt = '';
    try { const B = corrBlocks(G.nodes.map((_, i) => i), at); blockTxt = B.map(b => '{' + b.map(i => labels[i]).join(', ') + '}').join(', '); } catch (e) { blockTxt = '[the correlations do not form complete blocks]'; }
    tables.push({ title: `Table [X.3]. Correlations between the test statistics under the null hypotheses (blank: unknown). Blocks: ${blockTxt}`, header: ['', ...labels], rows: labels.map((l, i) => [l, ...labels.map((_, j) => { const v = at(i, j); return v == null ? '' : String(v); })]) });
  }
  if (!ent && G.opt && G.opt.inputs && G.opt.inputs.corrMatrix) {
    const R = G.opt.inputs.corrMatrix, off = []; for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) off.push(R[i][j]);
    if (off.length && !off.every(v => Math.abs(v - off[0]) < 1e-12)) tables.push({ title: 'Table [X.4]. Correlations between the test statistics assumed for the gain-function optimisation', header: ['', ...labels], rows: labels.map((l, i) => [l, ...labels.map((_, j) => fmtNum(R[i][j], 4))]) });
  }
  refs.sort((x, y) => x.localeCompare(y));
  return { paragraphs: P, heads: H, tables, refs };
}
function tableToTSV(t) { return [t.title, t.header.join('\t'), ...t.rows.map(r => r.join('\t'))].join('\n'); }
function tableToHTML(t) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<p><b>${esc(t.title)}</b></p><table border="1" cellpadding="4" style="border-collapse:collapse"><tr>${t.header.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${t.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
}

/* =====================================================================
   CLOSED TESTING (Bretz et al., 2011): weighted Bonferroni, Simes and
   parametric tests for every intersection hypothesis.
   Subsets are bitmasks over hypothesis indices 0..m-1 (bit i set = H_i in J).
   ===================================================================== */
const TEST_TYPES = { bonferroni: 'Bonferroni', simes: 'Weighted Simes', 'simes-groups': 'Simes within groups', 'simes-mixture': 'Simes within groups, Bonferroni between', parametric: 'Parametric (correlated statistics)' };
function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

/* One rejection step on float arrays (same algorithm as rejectNode); act: the hypotheses still in after H_j has gone */
function updateFloat(m, w, g, d, act, j) {
  const w2 = w.slice(), g2 = g.slice(), d2 = d.slice();
  const wj = w[j];
  for (let l = 0; l < m; l++) if (l !== j) w2[l] = w[l] + wj * g[j * m + l];
  w2[j] = 0;
  dropFloat(m, g2, d2, act, j);
  return { w: w2, g: g2, d: d2 };
}
/* Weights of every intersection hypothesis: W[mask * m + i] (generateWeights). m <= 12. */
function closureWeights(fg) {
  if (fg.comps) {
    /* Algorithm 2 of Maurer and Bretz (2013, p. 1745): v_i(J) = sum_h c_h w_hi(J), each component's closure
       weights from the ordinary generateWeights step */
    const m = fg.m, W = new Float64Array((1 << m) * m);
    fg.comps.forEach((cs, h) => { const Wh = closureWeights({ m, w: cs.w, g: cs.g, d: cs.d }); for (let i = 0; i < W.length; i++) W[i] += fg.c[h] * Wh[i]; });
    return W;
  }
  const m = fg.m, full = (1 << m) - 1;
  const W = new Float64Array((1 << m) * m);
  const gs = new Map(), act = new Uint8Array(m);
  W.set(fg.w, full * m); gs.set(full, { g: fg.g, d: fg.d || leftFloat(m, fg.g) });
  const masks = []; for (let k = 1; k <= full; k++) masks.push(k);
  masks.sort((a, b) => popcount(b) - popcount(a));
  for (const mask of masks) {
    if (mask === full) continue;
    let k = 0; while (mask & (1 << k) || !(full & (1 << k))) k++;
    const parent = mask | (1 << k), from = gs.get(parent);
    for (let i = 0; i < m; i++) act[i] = (mask >> i) & 1;
    const r = updateFloat(m, W.subarray(parent * m, parent * m + m), from.g, from.d, act, k);
    W.set(r.w, mask * m); gs.set(mask, r);
  }
  return W;
}

/* ---- Standard normal and multivariate normal (Genz, randomised Richtmyer lattice) ---- */
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53];
/* P(Z_i < b_i for all i), Z ~ N(0, R), L = chol(R) lower: randomised quasi-Monte Carlo (Genz and Bretz, 2009,
   section 4.2.2): a Richtmyer lattice (square roots of primes) with the baker transform, averaged over nShift
   random shifts. Returns {p, se}, where se is the standard error across the shifts (Genz's error estimate).
   shifts (optional, 1.4.0): the shifts to use, one array of m - 1 numbers per shift, so that repeated calls with
   different bounds use the same points (a smooth function of the bounds, for the bisection in paramConstant). */
function mvnLowerSE(b, L, m, rand, nPts = 512, nShift = 6, shifts = null) {
  if (m === 1) return { p: pnormUpper(-b[0]), se: 0 };
  if (cholSingular(L, m)) return mvnLowerSingularSE(b, L, m, rand, nPts, nShift, shifts);
  const sq = PRIMES.slice(0, m - 1).map(Math.sqrt);
  let total = 0, total2 = 0;
  const y = new Float64Array(m);
  if (shifts) nShift = shifts.length;
  for (let s = 0; s < nShift; s++) {
    const shift = shifts ? shifts[s] : Array.from({ length: m - 1 }, () => rand());
    let sum = 0;
    for (let k = 1; k <= nPts; k++) {
      let f = pnormUpper(-b[0] / L[0]);
      let e = f;
      for (let i = 1; i < m && f > 0; i++) {
        const u = (k * sq[i - 1] + shift[i - 1]) % 1;
        const ui = Math.abs(2 * u - 1); // antithetic fold
        y[i - 1] = qnorm(Math.max(1e-300, Math.min(1 - 1e-16, ui * e)));
        let t = b[i];
        for (let j = 0; j < i; j++) t -= L[i * m + j] * y[j];
        e = pnormUpper(-t / L[i * m + i]);
        f *= e;
      }
      sum += f;
    }
    const est = sum / nPts;
    total += est; total2 += est * est;
  }
  const p = total / nShift;
  const v = Math.max(0, total2 / nShift - p * p);
  return { p, se: nShift > 1 ? Math.sqrt(v / (nShift - 1)) : 0 };
}
function mvnLower(b, L, m, rand, nPts = 512, nShift = 6, shifts = null) { return mvnLowerSE(b, L, m, rand, nPts, nShift, shifts).p; }
/* The same lattice rule for a singular L (1.4.0). A statistic with a zero pivot is fixed by the earlier ones:
   Z_d = sum_j L_dj y_j. Its limit Z_d < b_d becomes a limit on the last variable it depends on, which is then drawn
   from a normal truncated on both sides (Genz and Bretz, 2009, section 4.1.4, singular covariance matrices). The
   lattice has one dimension per non-zero pivot. */
function mvnLowerSingularSE(b, L, m, rand, nPts, nShift, shifts) {
  const act = [], deps = new Map();
  for (let i = 0; i < m; i++) {
    if (L[i * m + i] > 0) { act.push(i); continue; }
    let j = -1;
    for (let k = i - 1; k >= 0; k--) if (Math.abs(L[i * m + k]) > 1e-12) { j = k; break; }
    if (j < 0) { if (!(b[i] > 0)) return { p: 0, se: 0 }; continue; }
    if (!deps.has(j)) deps.set(j, []);
    deps.get(j).push(i);
  }
  const r = act.length, sq = PRIMES.slice(0, Math.max(0, r - 1)).map(Math.sqrt), y = new Float64Array(m);
  if (shifts) nShift = shifts.length;
  let total = 0, total2 = 0;
  for (let s = 0; s < nShift; s++) {
    const shift = shifts ? shifts[s] : Array.from({ length: Math.max(0, r - 1) }, () => rand());
    let sum = 0;
    for (let k = 1; k <= nPts; k++) {
      let f = 1;
      for (let t = 0; t < r && f > 0; t++) {
        const i = act[t];
        let tt = b[i];
        for (let j = 0; j < i; j++) tt -= L[i * m + j] * y[j];
        let hi = tt / L[i * m + i], lo = -Infinity;
        for (const d of deps.get(i) || []) {
          let td = b[d];
          for (let j = 0; j < i; j++) td -= L[d * m + j] * y[j];
          const cf = L[d * m + i], lim = td / cf;
          if (cf > 0) hi = Math.min(hi, lim); else lo = Math.max(lo, lim);
        }
        const plo = lo === -Infinity ? 0 : pnormUpper(-lo), e = Math.max(0, pnormUpper(-hi) - plo);
        f *= e;
        if (t < r - 1 && f > 0) {
          const u = (k * sq[t] + shift[t]) % 1, ui = Math.abs(2 * u - 1);
          y[i] = qnorm(Math.max(1e-300, Math.min(1 - 1e-16, plo + ui * e)));
        }
      }
      sum += f;
    }
    const est = sum / nPts;
    total += est; total2 += est * est;
  }
  const p = total / nShift, v = Math.max(0, total2 / nShift - p * p);
  return { p, se: nShift > 1 ? Math.sqrt(v / (nShift - 1)) : 0 };
}
/* Gauss-Legendre points and weights on (0, 1), n points (cached) */
const GL_CACHE = new Map();
function glPoints(n) {
  if (GL_CACHE.has(n)) return GL_CACHE.get(n);
  const x = [], w = [];
  for (let i = 1; i <= n; i++) {
    let z = Math.cos(Math.PI * (i - 0.25) / (n + 0.5)), pp = 1;
    for (let it = 0; it < 100; it++) {
      let p1 = 1, p2 = 0;
      for (let j = 1; j <= n; j++) { const p3 = p2; p2 = p1; p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j; }
      pp = n * (z * p1 - p2) / (z * z - 1);
      const z1 = z; z = z1 - p1 / pp;
      if (Math.abs(z - z1) < 1e-15) break;
    }
    x.push((1 - z) / 2); w.push(1 / ((1 - z * z) * pp * pp));
  }
  const out = { x, w };
  GL_CACHE.set(n, out);
  return out;
}
/* P(Z < b) for three or four statistics (1.4.0), by conditioning: given Z_1 = x the others are normal with means
   r_i1 x, variances s_i^2 = 1 - r_i1^2 and their partial correlations, so P = integral over x < b_1 of phi(x) times a
   probability one dimension lower, down to the exact bivariate routine (Genz and Bretz, 2009, section 2.1.2, recursive
   conditioning). No random numbers, so no Monte Carlo error. The integral is taken in x from -8.5 (below which phi
   holds less than 1e-17) in panels of width at most COND_W, each with COND_N-point Gauss-Legendre. A conditional bound
   (b_i - r_i1 x) / s_i passes 0 at x = b_i / r_i1 over a width of about s_i / |r_i1|; where that width is below
   COND_W the panels are also cut at COND_STEPS widths either side, so the step is followed. A statistic fixed by Z_1
   (s_i^2 below 1e-12, from a singular R) becomes a limit on x; one nearly fixed is a steep step, followed by the cuts. R: correlation matrix as an array of rows.
   Checked against mvtnorm (TVPACK, Miwa with 4096 steps, and an exact integral for singular matrices) on 180 random
   matrices: largest error in P below 1e-8. Lighter panels at the four-statistic level (6 points, width 1.5) keep a
   four-statistic probability to about 30 ms. */
let COND_N = 8, COND_W = 1.25, COND_N4 = 6, COND_W4 = 1.5, COND_STEPS = [-6, -2, -0.5, 0.5, 2, 6];
const COND_XMIN = -8.5;
function mvnCondLower(b, R) {
  const m = b.length;
  if (m === 0) return 1;
  if (m === 1) return pnormUpper(-b[0]);
  if (m === 2) return bvnLower(b[0], b[1], Math.max(-1, Math.min(1, R[0][1])));
  let lo = COND_XMIN, hi = b[0];
  const keep = [];
  for (let i = 1; i < m; i++) {
    const r = R[i][0];
    if (1 - r * r <= 1e-12) { const lim = b[i] / r; if (r > 0) hi = Math.min(hi, lim); else lo = Math.max(lo, lim); }
    else keep.push(i);
  }
  if (hi > 8.5) hi = 8.5;
  if (!(hi > lo)) return 0;
  if (!keep.length) return Math.max(0, pnormUpper(-hi) - pnormUpper(-lo));
  const s = keep.map(i => Math.sqrt(1 - R[i][0] * R[i][0]));
  const Rc = keep.map((i, a) => keep.map((j, c) => (a === c ? 1 : Math.max(-1, Math.min(1, (R[i][j] - R[i][0] * R[j][0]) / (s[a] * s[c]))))));
  const NQ = m >= 4 ? COND_N4 : COND_N, WP = m >= 4 ? COND_W4 : COND_W;
  const cuts = [lo, hi];
  const np = Math.ceil((hi - lo) / WP);
  for (let k = 1; k < np; k++) cuts.push(lo + (hi - lo) * k / np);
  keep.forEach((i, a) => {
    const r = R[i][0];
    if (!(Math.abs(r) > 1e-12) || !Number.isFinite(b[i])) return;
    const x0 = b[i] / r, wd = s[a] / Math.abs(r);
    if (!(wd < WP)) return;
    for (const k of COND_STEPS) { const x = x0 + k * wd; if (x > lo && x < hi) cuts.push(x); }
  });
  /* a pair left perfectly correlated given x (singular R) gives an inner probability with a kink where its two
     bounds cross: cut there too. A pair strongly correlated (a singular R rounded to six decimals leaves |rho| just
     below 1) bends over a width of about sqrt(2 (1 - |rho|)) in the bounds: where that width in x is below the panel
     width, cut at COND_STEPS widths either side, so the bend is followed (1.4.0, after the independent review) */
  keep.forEach((i, a) => keep.forEach((j, c) => {
    if (c <= a || Math.abs(Rc[a][c]) < 0.5 || !Number.isFinite(b[i]) || !Number.isFinite(b[j])) return;
    const sg = Rc[a][c] > 0 ? 1 : -1, den = R[i][0] / s[a] - sg * R[j][0] / s[c];
    if (!(Math.abs(den) > 1e-12)) return;
    const x0 = (b[i] / s[a] - sg * b[j] / s[c]) / den, wd = Math.sqrt(2 * Math.max(0, 1 - Math.abs(Rc[a][c]))) / Math.abs(den);
    if (x0 > lo && x0 < hi) cuts.push(x0);
    if (wd > 0 && wd < WP) for (const k of COND_STEPS) { const x = x0 + k * wd; if (x > lo && x < hi) cuts.push(x); }
  }));
  /* the same for three statistics left (nearly) singular given x, with no pair at +-1: the plane they lie on passes
     through the corner of the bounds where v . u(x) = 0, v the unit eigenvector of the smallest eigenvalue lambda of
     Rc, and the bend has a width of about sqrt(lambda) / |v . u'(x)| (for a pair this is the rule above) */
  if (keep.length >= 3 && keep.every(i => Number.isFinite(b[i]))) {
    const n = keep.length, { val, vec } = symEigen(Float64Array.from(Rc.flat()), n);
    const k0 = val.indexOf(Math.min(...val)), lam = Math.max(0, val[k0]);
    if (lam < 0.25) {
      const v = keep.map((_, a) => vec[k0 * n + a]);
      const num = keep.reduce((t, i, a) => t + v[a] * b[i] / s[a], 0), den = keep.reduce((t, i, a) => t + v[a] * R[i][0] / s[a], 0);
      if (Math.abs(den) > 1e-12) {
        const x0 = num / den, wd = Math.sqrt(lam) / Math.abs(den);
        if (x0 > lo && x0 < hi) cuts.push(x0);
        if (wd > 0 && wd < WP) for (const k of COND_STEPS) { const x = x0 + k * wd; if (x > lo && x < hi) cuts.push(x); }
      }
    }
  }
  cuts.sort((x, y) => x - y);
  const q = glPoints(NQ), SQ = 1 / Math.sqrt(2 * Math.PI);
  let tot = 0;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const x0 = cuts[k], dx = cuts[k + 1] - x0;
    if (!(dx > 1e-12)) continue;
    let part = 0;
    for (let t = 0; t < NQ; t++) {
      const x = x0 + q.x[t] * dx;
      part += q.w[t] * SQ * Math.exp(-x * x / 2) * mvnCondLower(keep.map((i, a) => (b[i] - R[i][0] * x) / s[a]), Rc);
    }
    tot += part * dx;
  }
  return Math.max(0, Math.min(1, tot));
}
/* Largest block integrated by conditioning; larger blocks use the lattice rule */
let COND_MAX = 4;
/* P(Z < b) for one block of known correlation (1.4.0): exact for two statistics (bvnLower), by conditioning for three
   or four (mvnCondLower), by the lattice rule for five or more. R: row-major Float64Array; L: its Cholesky factor
   (cholesky with psd). The lattice arguments apply to five or more only. Returns {p, se}. */
function blockLowerSE(b, R, L, m, rand, nPts, nShift, shifts) {
  if (m === 1) return { p: pnormUpper(-b[0]), se: 0 };
  if (m === 2) return { p: bvnLower(b[0], b[1], Math.max(-1, Math.min(1, R[1]))), se: 0 };
  if (m <= COND_MAX) return { p: mvnCondLower(b, Array.from({ length: m }, (_, i) => Array.from(R.subarray(i * m, i * m + m)))), se: 0 };
  return mvnLowerSE(b, L, m, rand, nPts, nShift, shifts);
}
/* ---- Bivariate normal (1.4.0): Genz (2004), Numerical computation of rectangular bivariate and trivariate normal
   and t probabilities, Statistics and Computing 14:251-260, the BVND routine (Drezner and Wesolowsky's method with
   Gauss-Legendre points; the routine mvtnorm uses for two dimensions). Accurate to about 1e-15 with an exact normal
   function; here the error is set by pnormUpper (relative error below 1.2e-7), about 4e-8 at most against mvtnorm. */
const BVN_GL = [
  { w: [0.1713244923791705, 0.3607615730481384, 0.4679139345726904], x: [0.9324695142031522, 0.6612093864662647, 0.2386191860831970] },
  { w: [0.04717533638651177, 0.1069393259953183, 0.1600783285433464, 0.2031674267230659, 0.2334925365383547, 0.2491470458134029], x: [0.9815606342467191, 0.9041172563704750, 0.7699026741943050, 0.5873179542866171, 0.3678314989981802, 0.1252334085114692] },
  { w: [0.01761400713915212, 0.04060142980038694, 0.06267204833410906, 0.08327674157670475, 0.1019301198172404, 0.1181945319615184, 0.1316886384491766, 0.1420961093183821, 0.1491729864726037, 0.1527533871307259], x: [0.9931285991850949, 0.9639719272779138, 0.9122344282513259, 0.8391169718222188, 0.7463319064601508, 0.6360536807265150, 0.5108670019508271, 0.3737060887154196, 0.2277858511416451, 0.07652652113349733] }
];
/* P(X > h, Y > k) for a standard bivariate normal with correlation r, -1 <= r <= 1 */
function bvnUpper(h, k, r) {
  if (h === Infinity || k === Infinity) return 0;
  if (h === -Infinity) return k === -Infinity ? 1 : pnormUpper(k);
  if (k === -Infinity) return pnormUpper(h);
  const g = Math.abs(r) < 0.3 ? BVN_GL[0] : Math.abs(r) < 0.75 ? BVN_GL[1] : BVN_GL[2];
  let hk = h * k, bvn = 0;
  if (Math.abs(r) < 0.925) {
    const hs = (h * h + k * k) / 2, asr = Math.asin(r);
    for (let i = 0; i < g.w.length; i++) for (const s of [-1, 1]) {
      const sn = Math.sin(asr * (s * g.x[i] + 1) / 2);
      bvn += g.w[i] * Math.exp((sn * hk - hs) / (1 - sn * sn));
    }
    return Math.max(0, Math.min(1, bvn * asr / (4 * Math.PI) + pnormUpper(h) * pnormUpper(k)));
  }
  if (r < 0) { k = -k; hk = -hk; }
  if (Math.abs(r) < 1) {
    const as = (1 - r) * (1 + r), bs = (h - k) * (h - k), c = (4 - hk) / 8, d = (12 - hk) / 16;
    let a = Math.sqrt(as);
    bvn = a * Math.exp(-(bs / as + hk) / 2) * (1 - c * (bs - as) * (1 - d * bs / 5) / 3 + c * d * as * as / 5);
    if (hk > -160) { const bb = Math.sqrt(bs); bvn -= Math.exp(-hk / 2) * Math.sqrt(2 * Math.PI) * pnormUpper(bb / a) * bb * (1 - c * bs * (1 - d * bs / 5) / 3); }
    a /= 2;
    for (let i = 0; i < g.w.length; i++) for (const s of [-1, 1]) {
      const xs = (a * (s * g.x[i] + 1)) ** 2, rs = Math.sqrt(1 - xs), e = -(bs / xs + hk) / 2;
      if (e > -100) bvn += a * g.w[i] * Math.exp(e) * (Math.exp(-hk * xs / (2 * (1 + rs) ** 2)) / rs - (1 + c * xs * (1 + d * xs)));
    }
    bvn = -bvn / (2 * Math.PI);
  }
  if (r > 0) bvn += pnormUpper(Math.max(h, k));
  else bvn = -bvn + Math.max(0, pnormUpper(h) - pnormUpper(k));
  return Math.max(0, Math.min(1, bvn));
}
/* P(Z1 < b1, Z2 < b2), correlation r */
const bvnLower = (b1, b2, r) => bvnUpper(-b1, -b2, r);
/* Correlation blocks: connected components of known (non-null) correlations. Throws if a block is incomplete. */
function corrBlocks(idx, corrAt) {
  const n = idx.length, seen = new Array(n).fill(false), blocks = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const comp = [s]; seen[s] = true;
    for (let q = 0; q < comp.length; q++) for (let t = 0; t < n; t++) if (!seen[t] && corrAt(idx[comp[q]], idx[t]) != null) { seen[t] = true; comp.push(t); }
    for (const a of comp) for (const b of comp) if (a !== b && corrAt(idx[a], idx[b]) == null) throw new Error('The correlation matrix must be complete within each block of known correlations (if two statistics are each correlated with a third, their own correlation must be given too).');
    blocks.push(comp.map(q => idx[q]));
  }
  return blocks;
}
/* Smallest set of statistics whose correlations cannot all hold at once (null when they can). Looks at pairs, then
   triples (blocks of up to 20), then gives the whole block. 1.4.0: a pair must still have a correlation strictly between
   -1 and 1, but a block of three or more may be singular (positive semi-definite), as for a full population, a
   subgroup and its complement; corrSingular names such a set. */
function corrMatrix(s, corrAt) { const n = s.length, R = new Float64Array(n * n); s.forEach((i, a) => s.forEach((j, c) => { R[a * n + c] = i === j ? 1 : corrAt(i, j); })); return R; }
function corrConflict(block, corrAt) {
  const ok = s => !!cholesky(corrMatrix(s, corrAt), s.length, s.length >= 3);
  const n = block.length;
  if (n < 2) return null;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (!ok([block[a], block[b]])) return [block[a], block[b]];
  if (ok(block)) return null;
  if (n <= 20) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) if (!ok([block[a], block[b], block[c]])) return [block[a], block[b], block[c]];
  return block.slice();
}
/* A smallest set of statistics in a valid block that is singular (one an exact combination of the others, so the
   smallest eigenvalue is within 1e-5 of 0), or null. Triples first (blocks of up to 20), then the whole block. */
function corrSingular(block, corrAt) {
  const sing = s => { const e = minEigen(corrMatrix(s, corrAt), s.length); return e >= -PSD_TOL && e <= PSD_TOL; };
  const n = block.length;
  if (n < 3 || !sing(block)) return null;
  if (n <= 20) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) if (sing([block[a], block[b], block[c]])) return [block[a], block[b], block[c]];
  return block.slice();
}
/* Plain-English message for a conflicting set of hypothesis labels */
function corrConflictText(labels, whole) {
  if (labels.length === 2) return `The correlation between ${labels[0]} and ${labels[1]} must lie strictly between −1 and 1.`;
  const list = labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1];
  const tail = ' Try values closer to 0. If one statistic is meant to be an exact combination of the others, as for a full population, a subgroup and its complement, enter the correlations to at least six decimal places.';
  return (whole && labels.length > 3 ? 'These correlations cannot all hold at once (the matrix is not positive semi-definite).' : `The correlations between ${list} cannot all hold at once (the matrix is not positive semi-definite).`) + tail;
}
/* Note for a singular set that is accepted (1.4.0) */
function corrSingularText(labels) {
  const list = labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1];
  return `The correlations between ${list} make one of them an exact combination of the others (or within rounding of one), as for a full population, a subgroup and its complement. That is allowed: the test and the simulation use it.`;
}
/* Lattice size for the parametric constant of a block of five or more (Power tab, expected gain). 1024 points and 8
   shifts, the same at every root-finding step: about 2.5 times the time of 1.3.7 for these blocks (rare). */
let PARAM_PTS = 1024, PARAM_SHIFTS = 8;
/* c such that P(some Z_i >= z_{1 - c w_i a}) = level, for a block with known correlation. Cached per call context.
   1.4.0: two statistics use the exact bivariate routine and three or four the conditioning rule (blockLowerSE), with
   no Monte Carlo error; five or more use the lattice rule with the same shifts at every root-finding step, so the
   probability is a smooth function of c. In every case the largest weight comes first (Genz and Bretz, 2009,
   section 4.1.3, variable ordering; the order is the same for every c, since each bound falls as its weight rises).
   Up to 1.3.7 every step drew new shifts with 512 points and 4 shifts, which left the constant up to 0.5% out for two
   statistics and 2.6% for three (methods check of 27 October 2026, section 5.2; Ondra et al., 2016, Optimizing trial
   designs for targeted therapies, PLoS ONE 11(9):e0163726, eq. 1, p. 3). cholL may be singular
   (cholesky with psd): R = L L' is rebuilt from it in the new order. */
function paramConstant(block, w, a, level, cholL, rand, cache) {
  const m = block.length;
  if (m === 1) return 1;
  const wmax = Math.max(...w);
  if (!(wmax > 0)) return 1;
  const key = cache ? block.join(',') + '|' + w.map(x => x.toPrecision(6)).join(',') + '|' + a.toPrecision(6) + '|' + level.toPrecision(6) : null;
  if (cache && cache.has(key)) return cache.get(key);
  const ord = w.map((_, i) => i).sort((i, j) => w[j] - w[i]);
  const Rr = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const oi = ord[i], oj = ord[j]; let s = 0; for (let k = 0; k <= Math.min(oi, oj); k++) s += cholL[oi * m + k] * cholL[oj * m + k]; Rr[i * m + j] = i === j ? 1 : s; }
  const Lr = m >= 5 ? cholesky(Rr, m, true) : null, wo = ord.map(i => w[i]);
  if (m >= 5 && !Lr) throw new Error('The correlation matrix is not positive semi-definite.');
  const shifts = m >= 5 ? Array.from({ length: PARAM_SHIFTS }, () => Array.from({ length: m - 1 }, () => rand())) : null;
  const prob = c => 1 - blockLowerSE(wo.map(wi => (wi > 0 ? qnorm(1 - Math.min(1, c * wi * a)) : Infinity)), Rr, Lr, m, rand, PARAM_PTS, PARAM_SHIFTS, shifts).p;
  /* Root of prob(c) = level on log c: Illinois regula falsi (1.4.0), to a relative error of 2e-5 in c. prob rises with
     c; it is smooth (exact integration, or the same lattice points at every step), so about 6 to 10 evaluations do,
     against about 30 for plain bisection. */
  let lo = 1, hi = Math.min(1 / (wmax * a), 1e6), out;
  let flo = prob(lo) - level;
  if (flo >= 0) out = 1;
  else {
    let fhi = prob(hi) - level;
    if (fhi <= 0) out = hi;
    else {
      let xl = Math.log(lo), xh = Math.log(hi), side = 0;
      for (let it = 0; it < 60; it++) {
        const xm = (xl * fhi - xh * flo) / (fhi - flo);
        const fm = prob(Math.exp(xm)) - level;
        if (fm > 0) { xh = xm; fhi = fm; if (side === -1) flo /= 2; side = -1; }
        else { xl = xm; flo = fm; if (side === 1) fhi /= 2; side = 1; }
        if (xh - xl < 2e-5 || Math.abs(fm) < 1e-12) break;
      }
      out = Math.exp(Math.abs(fhi) < Math.abs(flo) ? xh : xl);
    }
  }
  if (cache) cache.set(key, out);
  return out;
}
/* 1.7.0: the parts of an intersection for "Simes within groups, Bonferroni between" (Bretz et al., 2011, eq. 8, p. 907):
   positions k in idx, one array per group that has a hypothesis in J. A hypothesis with no group is a part of its own,
   as eq. 8's partition of I needs (and as graphicalMCP's test_groups, where it is tested by Bonferroni). */
function groupParts(idx, groups) {
  const parts = [], used = new Array(idx.length).fill(false);
  for (const gset of groups || []) {
    const ks = []; idx.forEach((i, k) => { if (!used[k] && gset.has(i)) { ks.push(k); used[k] = true; } });
    if (ks.length) parts.push(ks);
  }
  idx.forEach((i, k) => { if (!used[k]) parts.push([k]); });
  return parts;
}
/* Adjusted p-value of one intersection hypothesis J (mask) */
function intersectionAdjP(mask, m, W, p, test, ctx) {
  const idx = []; for (let i = 0; i < m; i++) if (mask & (1 << i)) idx.push(i);
  let w = idx.map(i => W[mask * m + i]);
  const s = w.reduce((a, b) => a + b, 0);
  if (!(s > 0)) return 1;
  if (ctx.upscale) w = w.map(x => x / s);
  const bonf = (ii, ww) => { let best = 1; ii.forEach((i, k) => { if (ww[k] > 0) best = Math.min(best, p[i] / ww[k]); }); return Math.min(1, best); };
  const simes = (ii, ww) => {
    const order = ii.map((i, k) => k).sort((a, b) => p[ii[a]] - p[ii[b]]);
    let cum = 0, best = 1;
    for (const k of order) { cum += ww[k]; if (cum > 0) best = Math.min(best, p[ii[k]] / cum); }
    return Math.min(1, best);
  };
  if (test === 'bonferroni') return bonf(idx, w);
  if (test === 'simes') return simes(idx, w);
  if (test === 'simes-groups') {
    const inOne = ctx.groups.some(gset => idx.every(i => gset.has(i)));
    return inOne ? simes(idx, w) : bonf(idx, w);
  }
  if (test === 'simes-mixture') {
    /* 1.7.0: Bretz et al. (2011, eq. 8, p. 907), with the p-value of H_J from Lu (2016, eq. 2, p. 4042): the smallest,
       over the groups h of J, of the weighted Simes p-value of J_h, whose weights are the w_k(J) of J (not rescaled
       within the group). Each group's test has level alpha times the sum of its weights, so Bonferroni between the
       groups gives level alpha for H_J. */
    let best = 1;
    for (const ks of groupParts(idx, ctx.groups)) best = Math.min(best, simes(ks.map(k => idx[k]), ks.map(k => w[k])));
    return best;
  }
  if (test === 'parametric') {
    const blocks = corrBlocks(idx, ctx.corrAt);
    if (blocks.every(b => b.length === 1)) return bonf(idx, w);
    const wOf = i => w[idx.indexOf(i)];
    const chols = blocks.map(b => {
      if (b.length === 1) return null;
      const R = new Float64Array(b.length * b.length);
      b.forEach((i, a) => b.forEach((j, c) => { R[a * b.length + c] = i === j ? 1 : ctx.corrAt(i, j); }));
      /* 1.4.0: a singular but valid block is accepted (psdRepair, cholesky with psd) */
      const Rp = psdRepair(R, b.length), L = Rp && cholesky(Rp, b.length, true);
      if (!L) throw new Error('The correlation matrix is not positive semi-definite.');
      return { R: Rp, L };
    });
    /* Xi, Glimm, Maurer and Bretz (2017), eq. (2) and (7): for each block B with weights w_i (summing to s_B) and
       q_B = min_i p_i / w_i, the p-value of H_J restricted to B is min(1, P_H(min_i P_i / w_i <= q_B) / s_B), where
       P(min_i P_i / w_i <= q) = 1 - P(Z_i < z_{1 - q w_i} for all i in B). The p-value of H_J is the minimum over
       blocks (Bonferroni between blocks). This is the smallest a at which p_i <= c_B(a) w_i a for some i in B, with
       c_B(a) the constant of the weighted parametric test at level a s_B. One MVN probability per block, with the
       Monte Carlo standard error from the random shifts recorded in ctx.se (largest over all intersections). */
    let best = 1;
    blocks.forEach((b, k) => {
      const wb = b.map(wOf), sb = wb.reduce((x, y) => x + y, 0);
      if (!(sb > 0)) return;
      const q = Math.min(...b.map((i, j) => (wb[j] > 0 ? p[i] / wb[j] : Infinity)));
      let a;
      if (b.length === 1 || !(q < 1 / Math.max(...wb))) a = Math.min(1, q);
      else {
        const bnd = wb.map(wi => (wi > 0 ? qnorm(1 - Math.min(1, q * wi)) : Infinity));
        /* 1.4.0: blocks of two to four are integrated exactly (blockLowerSE: no Monte Carlo error); five or more by
           the lattice rule with 512 points and 12 random shifts, as before */
        const r = blockLowerSE(bnd, chols[k].R, chols[k].L, b.length, ctx.rand, 512, 12);
        /* Exact bounds: q w_max / s_B <= p_B <= q (Bonferroni inequality), so Monte Carlo noise never makes the
           parametric test look weaker than Bonferroni or stronger than a single test. */
        a = Math.min(1, Math.max(q * Math.max(...wb) / sb, Math.min(q, (1 - r.p) / sb)));
        const se = r.se / sb;
        if (ctx && b.length >= 5 && (ctx.se == null || se > ctx.se)) ctx.se = se;
      }
      best = Math.min(best, a);
    });
    return best;
  }
  throw new Error('Unknown test ' + test);
}
/* Full closed test. Returns {adj: adjusted p per hypothesis, subsets: [{mask, w, adjP}], rejected} */
function closedTest(fg, p, alpha, test, ctx) {
  const m = fg.m;
  if (m > 12) throw new Error('The closed test is available for up to 12 hypotheses.');
  const W = closureWeights(fg);
  const full = (1 << m) - 1;
  const subsets = [];
  const adj = new Array(m).fill(0);
  if (ctx) ctx.se = null;
  for (let mask = 1; mask <= full; mask++) {
    const a = intersectionAdjP(mask, m, W, p, test, ctx);
    subsets.push({ mask, w: Array.from(W.subarray(mask * m, mask * m + m)), adjP: a });
    for (let i = 0; i < m; i++) if (mask & (1 << i)) adj[i] = Math.max(adj[i], a);
  }
  return { adj, subsets, rejected: adj.map(a => a <= alpha * (1 + 1e-9)), W, se: ctx ? ctx.se : null };
}
/* Rejection constants for the parametric test at level alpha (generateBounds): c per block of each subset */
function closedTestCritical(fg, alpha, test, ctx) {
  const m = fg.m, W = closureWeights(fg), full = (1 << m) - 1;
  const crit = []; // per mask: array of {idx:[i], c}
  for (let mask = 1; mask <= full; mask++) {
    const idx = []; for (let i = 0; i < m; i++) if (mask & (1 << i)) idx.push(i);
    let w = idx.map(i => W[mask * m + i]);
    const s = w.reduce((a, b) => a + b, 0);
    if (ctx.upscale && s > 0) w = w.map(x => x / s);
    const wOf = i => w[idx.indexOf(i)];
    let entry = { idx, w, blocks: null };
    if (test === 'simes-mixture') entry.parts = groupParts(idx, ctx.groups);
    if (test === 'parametric' && s > 0) {
      const blocks = corrBlocks(idx, ctx.corrAt);
      entry.blocks = blocks.map(b => {
        const wb = b.map(wOf), sb = wb.reduce((x, y) => x + y, 0);
        if (b.length === 1 || !(sb > 0)) return { b, c: 1 };
        const R = new Float64Array(b.length * b.length);
        b.forEach((i, a) => b.forEach((j, q) => { R[a * b.length + q] = i === j ? 1 : ctx.corrAt(i, j); }));
        const L = cholesky(R, b.length, true);
        if (!L) throw new Error('The correlation matrix is not positive semi-definite.');
        return { b, c: paramConstant(b, wb, alpha, alpha * sb, L, ctx.rand, ctx.cache) };
      });
    }
    crit[mask] = entry;
  }
  return { W, crit };
}
/* Closed test on one p-value vector using precomputed constants (fast path for power simulation) */
function closedTestFast(m, crit, p, alpha, test, ctx, out) {
  const full = (1 << m) - 1;
  const rejJ = new Uint8Array(full + 1);
  for (let mask = 1; mask <= full; mask++) {
    const e = crit[mask];
    let rej = false;
    if (test === 'parametric' && e.blocks) {
      for (const blk of e.blocks) { for (const i of blk.b) { const wi = e.w[e.idx.indexOf(i)]; if (wi > 0 && p[i] <= blk.c * wi * alpha) { rej = true; break; } } if (rej) break; }
    } else if (test === 'simes-mixture') {
      /* 1.7.0: eq. 8 of Bretz et al. (2011): the weighted Simes test within each group part, Bonferroni between */
      for (const ks of e.parts) {
        const order = ks.slice().sort((a, b) => p[e.idx[a]] - p[e.idx[b]]);
        let cum = 0;
        for (const k of order) { cum += e.w[k]; if (cum > 0 && p[e.idx[k]] <= cum * alpha) { rej = true; break; } }
        if (rej) break;
      }
    } else if (test === 'simes' || (test === 'simes-groups' && ctx.groups.some(gset => e.idx.every(i => gset.has(i))))) {
      const order = e.idx.map((i, k) => k).sort((a, b) => p[e.idx[a]] - p[e.idx[b]]);
      let cum = 0;
      for (const k of order) { cum += e.w[k]; if (cum > 0 && p[e.idx[k]] <= cum * alpha) { rej = true; break; } }
    } else {
      for (let k = 0; k < e.idx.length; k++) if (e.w[k] > 0 && p[e.idx[k]] <= e.w[k] * alpha) { rej = true; break; }
    }
    rejJ[mask] = rej ? 1 : 0;
  }
  for (let i = 0; i < m; i++) {
    let all = 1;
    for (let mask = 1; mask <= full && all; mask++) if ((mask & (1 << i)) && !rejJ[mask]) all = 0;
    out[i] = all;
  }
}
/* Self-tests for the closed test */
function runClosureSelfTests() {
  const res = [];
  const check = (name, fn) => { try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); } catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); } };
  const holm = m => { const G = deserializeGraph(generatedTemplate('holm', m), false, 1).G; return floatGraph(G); };
  const ctxB = { upscale: false };
  check('Closed Bonferroni test equals the shortcut on Holm (gMCP example: adjusted p = 0.05, 0.08, 0.12, 0.12, 0.7)', () => {
    const r = closedTest(holm(5), [0.01, 0.02, 0.04, 0.04, 0.7], 0.05, 'bonferroni', ctxB);
    const want = [0.05, 0.08, 0.12, 0.12, 0.7];
    return r.adj.every((a, i) => Math.abs(a - want[i]) < 1e-12) || 'got ' + r.adj.map(x => x.toFixed(4)).join(', ');
  });
  check('Closed Bonferroni test matches the shortcut on 200 random graphs and p-value sets', () => {
    let seed = 77; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 200; k++) {
      const m = 2 + (k % 4), o = generatedTemplate('holm', m);
      o.nodes.forEach(n => { n.weight = String(Math.floor(rnd() * 3)); });
      const tot = o.nodes.reduce((a, n) => a + +n.weight, 0) || 1; o.nodes.forEach(n => { n.weight = `${n.weight}/${tot}`; });
      o.edges = []; for (let i = 0; i < m; i++) { const raw = Array.from({ length: m }, (_, j) => (i === j ? 0 : Math.floor(rnd() * 3))); const rs = raw.reduce((a, b) => a + b, 0); raw.forEach((v, j) => { if (v) o.edges.push({ from: String(i), to: String(j), weight: `${v}/${rs}` }); }); }
      const G = deserializeGraph(o, false, 1).G, p = G.nodes.map(() => rnd() * 0.08);
      const sc = new Set(runProcedure(stateFromGraph(G), id => p[G.nodes.findIndex(n => n.id === id)], 0.05).order);
      const ct = closedTest(floatGraph(G), p, 0.05, 'bonferroni', ctxB);
      if (G.nodes.some((n, i) => sc.has(n.id) !== ct.rejected[i])) return 'mismatch at graph ' + k;
    }
    return true;
  });
  check('Weighted Simes on Holm (Hommel procedure): p = (0.01, 0.02, 0.04, 0.04, 0.7) rejects H1 only, adjusted p(H1) = 0.05', () => {
    const r = closedTest(holm(5), [0.01, 0.02, 0.04, 0.04, 0.7], 0.05, 'simes', ctxB);
    return (r.rejected.join() === 'true,false,false,false,false' && Math.abs(r.adj[0] - 0.05) < 1e-12) || 'got ' + r.rejected.join() + ' adj ' + r.adj[0];
  });
  check('Weighted Simes, two hypotheses: p = (0.03, 0.04), weights 1/2: both rejected at 0.05 (Bonferroni rejects neither)', () => {
    const G = deserializeGraph(generatedTemplate('holm', 2), false, 1).G;
    const rs = closedTest(floatGraph(G), [0.03, 0.04], 0.05, 'simes', ctxB), rb = closedTest(floatGraph(G), [0.03, 0.04], 0.05, 'bonferroni', ctxB);
    return (rs.rejected.every(Boolean) && !rb.rejected.some(Boolean)) || 'simes ' + rs.rejected.join() + ' bonf ' + rb.rejected.join();
  });
  check('Simes adjusted p-values are never larger than Bonferroni ones (100 random sets)', () => {
    let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 100; k++) {
      const p = Array.from({ length: 4 }, () => rnd() * 0.2);
      const a = closedTest(holm(4), p, 0.05, 'bonferroni', ctxB).adj, b = closedTest(holm(4), p, 0.05, 'simes', ctxB).adj;
      if (b.some((x, i) => x > a[i] + 1e-12)) return 'Simes larger at set ' + k;
    }
    return true;
  });
  check('Bivariate normal probability: P(Z1 < 1.96, Z2 < 1.96) with rho = 0.5 is 0.95462 (within 0.001)', () => {
    const L = cholesky(Float64Array.of(1, 0.5, 0.5, 1), 2);
    const v = mvnLower([1.959964, 1.959964], L, 2, mulberry32(1));
    return Math.abs(v - 0.954622) < 0.001 || 'got ' + v.toFixed(5);
  });
  check('Parametric constant for two statistics with rho = 0.5, weights 1/2, alpha 0.05: c = 1.1065 (within 0.01)', () => {
    const L = cholesky(Float64Array.of(1, 0.5, 0.5, 1), 2);
    const c = paramConstant([0, 1], [0.5, 0.5], 0.05, 0.05, L, mulberry32(2));
    return Math.abs(c - 1.1065) < 0.01 || 'got ' + c.toFixed(4);
  });
  check('Parametric constant: two independent statistics with weights 1/2 give c = 1.0127 (Dunnett-type), within 0.005', () => {
    const L = cholesky(Float64Array.of(1, 0, 0, 1), 2);
    const c = paramConstant([0, 1], [0.5, 0.5], 0.05, 0.05, L, mulberry32(2));
    /* exact: 1 - (1 - 0.025 c)^2 = 0.05 -> c = (1 - sqrt(0.95)) / 0.025 = 1.01268 */
    return Math.abs(c - 1.01268) < 0.005 || 'got ' + c.toFixed(4);
  });
  check('Parametric test with all correlations unknown equals Bonferroni', () => {
    const p = [0.012, 0.03, 0.009, 0.02];
    const a = closedTest(holm(4), p, 0.05, 'bonferroni', ctxB).adj;
    const b = closedTest(holm(4), p, 0.05, 'parametric', { upscale: false, corrAt: () => null, rand: mulberry32(3) }).adj;
    return a.every((x, i) => Math.abs(x - b[i]) < 1e-12) || 'differ';
  });
  check('Parametric test with rho = 0.9 everywhere rejects at least what Bonferroni does and no more than the single-step bound', () => {
    const p = [0.02, 0.03, 0.009, 0.02];
    const a = closedTest(holm(4), p, 0.05, 'bonferroni', ctxB).adj;
    const b = closedTest(holm(4), p, 0.05, 'parametric', { upscale: false, corrAt: () => 0.9, rand: mulberry32(4) }).adj;
    if (b.some((x, i) => x > a[i] + 1e-3)) return 'parametric larger than Bonferroni';
    if (b.some((x, i) => x < p[i] - 1e-9)) return 'adjusted p below raw p';
    return true;
  });
  return res;
}

/* ---------- Self-tests against worked examples in the literature ---------- */
function runLiteratureSelfTests() {
  const res = [];
  const check = (name, fn) => { try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); } catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); } };
  const load = o => deserializeGraph(o, false, 1).G;
  const pOfG = (G, p) => id => p[G.nodes.findIndex(n => n.id === id)];
  const labels = (G, ids) => ids.map(id => G.nodes.find(n => n.id === id).label).sort().join(',');
  check('Bretz et al. (2009) Fig. 4: Holm(3), alpha 0.05, p = (0.02, 0.055, 0.012) gives adjusted p = (0.04, 0.055, 0.036)', () => {
    const G = load(generatedTemplate('holm', 3)), adj = adjustedPValues(stateFromGraph(G), pOfG(G, [0.02, 0.055, 0.012]));
    const got = G.nodes.map(n => adj.get(n.id)), want = [0.04, 0.055, 0.036];
    return got.every((x, i) => Math.abs(x - want[i]) < 1e-9) || 'got ' + got.map(x => x.toFixed(4)).join(', ');
  });
  check('Bretz et al. (2009) section 3.3: improved parallel gatekeeping, alpha 0.05, p = (0.02, 0.04, 0.01, 0.015) rejects all four; plain gatekeeping rejects three', () => {
    const Gi = load(templateJSON('improvedParallel')), Gp = load(templateJSON('parallel'));
    const ri = runProcedure(stateFromGraph(Gi), pOfG(Gi, [0.02, 0.04, 0.01, 0.015]), 0.05).order.length;
    const rp = labels(Gp, runProcedure(stateFromGraph(Gp), pOfG(Gp, [0.02, 0.04, 0.01, 0.015]), 0.05).order);
    return (ri === 4 && rp === 'H1,H3,H4') || `improved ${ri}, plain ${rp}`;
  });
  check('Bretz, Maurer and Hommel (2011) section 3.3: three-dose template, alpha 0.025, p = (0.1, 0.008, 0.005, 0.15, 0.04, 0.006) rejects H21, H31, H32', () => {
    const G = load(templateJSON('bretz2011'));
    const r = labels(G, runProcedure(stateFromGraph(G), pOfG(G, [0.1, 0.008, 0.005, 0.15, 0.04, 0.006]), 0.025).order);
    return r === 'H21,H31,H32' || 'rejected ' + r;
  });
  check('Wiens and Dmitrienko (2005) section 3.2: improved fallback I returns H3\'s level to H1 and H2 in proportion (1/2 each with equal weights)', () => {
    const G = load(templateJSON('improvedFallbackI')), s2 = rejectNode(stateFromGraph(G), G.nodes[2].id);
    const got = [Q.exact(s2.w.get(G.nodes[0].id)), Q.exact(s2.w.get(G.nodes[1].id))].join(' ');
    return got === '1/2 1/2' || 'got ' + got;
  });
  check('Wiens and Dmitrienko (2005) Table 1, p. 934 (alpha-exhaustive version) and Guilbaud (2018) Example 6, p. 225: improved fallback I for any m built from weights (1/2, 3/10, 1/5) has return transitions 5/8, 3/8 and gives the intersection {H1, H2} the weights (5/8, 3/8); the graph is alpha-exhaustive, and the three-node template with the same weights gives (3/5, 2/5) instead', () => {
    const w = parseWeightList('1/2, 3/10, 1/5'), o = generatedTemplate('improvedFallbackI', 3, w);
    const ret = o.edges.filter(e => e.from === '2').map(e => e.to + ':' + e.weight).join(' ');
    if (ret !== '0:5/8 1:3/8') return 'return transitions ' + ret;
    const G = load(o), s2 = rejectNode(stateFromGraph(G), G.nodes[2].id);
    const got = [Q.exact(s2.w.get(G.nodes[0].id)), Q.exact(s2.w.get(G.nodes[1].id))].join(' ');
    if (got !== '5/8 3/8') return 'generated {H1, H2} ' + got;
    if (isAlphaExhaustive(G) !== true) return 'generated graph not alpha-exhaustive';
    const t = templateJSON('improvedFallbackI'); t.nodes[0].weight = '1/2'; t.nodes[1].weight = '3/10'; t.nodes[2].weight = '1/5';
    const G2 = load(t), s3 = rejectNode(stateFromGraph(G2), G2.nodes[2].id);
    const got2 = [Q.exact(s3.w.get(G2.nodes[0].id)), Q.exact(s3.w.get(G2.nodes[1].id))].join(' ');
    if (got2 !== '3/5 2/5') return 'three-node template {H1, H2} ' + got2;
    /* five hypotheses: the same rule as graphicalMCP fallback_improved_1 (R/example_graphs.R), w_i / (w_1 + ... + w_4) */
    const o5 = generatedTemplate('improvedFallbackI', 5, parseWeightList('2/5, 1/4, 1/4, 1/20, 1/20'));
    const ret5 = o5.edges.filter(e => e.from === '4').map(e => e.weight).join(' ');
    return ret5 === '8/19 5/19 5/19 1/19' || 'm = 5 return transitions ' + ret5;
  });
  check('Wiens and Dmitrienko (2005) Example 1: fallback(2) with weights 0.8, 0.2 at alpha 0.05, p = (0.044, 0.003): plain fallback rejects H2 only, alpha-exhaustive fallback rejects both', () => {
    const plain = { ids: ['a', 'b'], w: new Map([['a', Q.parse('4/5')], ['b', Q.parse('1/5')]]), g: new Map([[gKey('a', 'b'), Q.ONE]]) };
    const impr = { ids: ['a', 'b'], w: new Map([['a', Q.parse('4/5')], ['b', Q.parse('1/5')]]), g: new Map([[gKey('a', 'b'), Q.ONE], [gKey('b', 'a'), Q.ONE]]) };
    const pf = id => ({ a: 0.044, b: 0.003 })[id];
    const r1 = runProcedure(plain, pf, 0.05).order.join(), r2 = runProcedure(impr, pf, 0.05).order.sort().join();
    return (r1 === 'b' && r2 === 'a,b') || `plain ${r1}, improved ${r2}`;
  });
  check('Hommel and Bretz (2008) section 4, Table 1 (p. 662) and the numerical example (p. 662): fallback(3) with weights 1/3 has the printed intersection weights for all seven index sets ({1,2}, {1} and {2} not exhausting alpha); improved fallback I has them divided by their sum (the Wiens and Dmitrienko improvement, WD); alpha 0.05, p = (0.02, 0.015, 0.06) rejects H2 only and p = (0.06, 0.015, 0.02) rejects H2 and H3 for both, while Holm rejects two in both; for n = 2 (pp. 661 to 662) fallback(2) with w = (1/2, 1/2), p = (0.04, 0.02) rejects H2 only and weighted Holm (= WD) both', () => {
    const Gf = load(templateJSON('fallback')), Gi = load(templateJSON('improvedFallbackI'));
    /* the weights of an index set are the state after rejecting the hypotheses outside it; exact rationals */
    const wOf = (G, keep) => { let st = stateFromGraph(G); G.nodes.forEach((n, i) => { if (!keep.includes(i)) st = rejectNode(st, n.id); }); return keep.map(i => Q.exact(st.w.get(G.nodes[i].id))).join(' '); };
    /* Table 1 with w1 = w2 = w3 = 1/3: index set -> weights of its members in order */
    const table = [[[0, 1, 2], '1/3 1/3 1/3'], [[0, 1], '1/3 1/3'], [[0, 2], '1/3 2/3'], [[1, 2], '2/3 1/3'], [[0], '1/3'], [[1], '2/3'], [[2], '1']];
    for (const [keep, want] of table) { const got = wOf(Gf, keep); if (got !== want) return `fallback {${keep.map(i => i + 1).join(',')}}: ${got}, Table 1 ${want}`; }
    /* WD: each row of Table 1 divided by its sum */
    const wd = [[[0, 1, 2], '1/3 1/3 1/3'], [[0, 1], '1/2 1/2'], [[0, 2], '1/3 2/3'], [[1, 2], '2/3 1/3'], [[0], '1'], [[1], '1'], [[2], '1']];
    for (const [keep, want] of wd) { const got = wOf(Gi, keep); if (got !== want) return `WD {${keep.map(i => i + 1).join(',')}}: ${got}, want ${want}`; }
    if (isAlphaExhaustive(Gf) === true || isAlphaExhaustive(Gi) !== true) return 'exhaustiveness: fallback ' + isAlphaExhaustive(Gf) + ', WD ' + isAlphaExhaustive(Gi);
    /* the numerical example: p(1) = 0.015 is p2; p2 < p1 < p3, then p2 < p3 < p1 */
    const Gh = load(generatedTemplate('holm', 3));
    for (const [p, want] of [[[0.02, 0.015, 0.06], 'H2'], [[0.06, 0.015, 0.02], 'H2,H3']]) {
      const rf = labels(Gf, runProcedure(stateFromGraph(Gf), pOfG(Gf, p), 0.05).order);
      const ri = labels(Gi, runProcedure(stateFromGraph(Gi), pOfG(Gi, p), 0.05).order);
      const ci = closedTest(floatGraph(Gi), p, 0.05, 'bonferroni', { upscale: false }).rejected.map((r, i) => r ? Gi.nodes[i].label : '').filter(Boolean).sort().join(',');
      const rh = runProcedure(stateFromGraph(Gh), pOfG(Gh, p), 0.05).order.length;
      if (rf !== want || ri !== want || ci !== want || rh !== 2) return `p = (${p.join(', ')}): fallback ${rf}, WD ${ri}, WD closed ${ci}, Holm rejects ${rh}`;
    }
    /* n = 2: weighted Holm rejects H1 when p2 <= w2 alpha and w1 alpha < p1 <= alpha; the fallback does not */
    const f2 = load(generatedTemplate('fallback', 2)), h2 = load(generatedTemplate('holm', 2));
    const r2f = labels(f2, runProcedure(stateFromGraph(f2), pOfG(f2, [0.04, 0.02]), 0.05).order), r2h = labels(h2, runProcedure(stateFromGraph(h2), pOfG(h2, [0.04, 0.02]), 0.05).order);
    return (r2f === 'H2' && r2h === 'H1,H2') || `n = 2: fallback ${r2f}, weighted Holm ${r2h}`;
  });
  check('Bretz et al. (2009) Fig. 11: improved fallback II passes H2\'s level to H1 first, and H3 gets everything once H1 and H2 are both rejected', () => {
    const G = load(templateJSON('improvedFallbackII')), [h1, h2, h3] = G.nodes.map(n => n.id);
    const s2 = rejectNode(stateFromGraph(G), h2), s3 = rejectNode(s2, h1);
    const w1 = Q.exact(s2.w.get(h1)), w3 = Q.exact(s2.w.get(h3)), e13 = Q.exact(getg(s2, h1, h3)), w3b = Q.exact(s3.w.get(h3));
    return (w1 === '1999/3000' && w3 === '1001/3000' && e13 === '1' && w3b === '1') || `got w1 ${w1}, w3 ${w3}, H1 to H3 ${e13}, then w3 ${w3b}`;
  });
  check('Hommel et al. (2007) Remark 3: Holm(3) with Simes, alpha 0.05, p = (0.03, 0.03, 0.9): the global intersection is rejected but no elementary hypothesis', () => {
    const G = load(generatedTemplate('holm', 3));
    const r = closedTest(floatGraph(G), [0.03, 0.03, 0.9], 0.05, 'simes', { upscale: false });
    const global = r.subsets.find(x => x.mask === 7).adjP;
    return (global <= 0.05 && r.rejected.every(x => !x)) || `global ${global}, rejected ${r.rejected.join()}`;
  });
  check('Bretz et al. (2011) Example 2 and section 4.2: parametric test with rho = 0.5 in {H1, H2} and {H3, H4}, alpha 0.025, p = (0.0131, 0.1, 0.012, 0.01): rejects H1 and H3, adjusted p(H1) = 0.02431856 (within 0.0005)', () => {
    const G = load(templateJSON('successiveI'));
    const corrAt = (i, j) => ((i < 2) === (j < 2) ? 0.5 : null);
    const r = closedTest(floatGraph(G), [0.0131, 0.1, 0.012, 0.01], 0.025, 'parametric', { upscale: false, corrAt, rand: mulberry32(2011), cache: new Map() });
    if (r.rejected.join() !== 'true,false,true,false') return 'rejected ' + r.rejected.join();
    return Math.abs(r.adj[0] - 0.02431856) < 5e-4 || 'adjusted p(H1) = ' + r.adj[0].toFixed(5);
  });
  check('Bretz et al. (2009) Fig. 9, pp. 596-597: Holm with an ε edge to H3, alpha 0.05, p = (0.04, 0.01, 0.03): rejects H2, H1, H3 in that order; after H2 the edge H1 to H3 is exactly 1', () => {
    const e = Q.parse('1/1000'), h = Q.parse('1/2');
    const s = { ids: ['1', '2', '3'], w: new Map([['1', h], ['2', h], ['3', Q.ZERO]]), g: new Map([[gKey('1', '2'), Q.ONE], [gKey('2', '1'), Q.sub(Q.ONE, e)], [gKey('2', '3'), e]]) };
    const p = { 1: 0.04, 2: 0.01, 3: 0.03 }, order = runProcedure(s, id => p[id], 0.05).order.join(), e13 = Q.exact(getg(rejectNode(s, '2'), '1', '3'));
    return (order === '2,1,3' && e13 === '1') || `order ${order}, H1 to H3 ${e13}`;
  });
  check('Bretz et al. (2009) Fig. 10, p. 597: two Holm pairs joined by ε edges (r = 0.8, 0.2), alpha 0.05, p = (0.04, 0.01, 0.03, 0.04): after H2 the edge H1 to H3 is 0.8; after H1, H3 and H4 get levels 0.04 and 0.01; all four rejected', () => {
    const e = Q.parse('1/1000'), h = Q.parse('1/2'), r1 = Q.parse('4/5'), r2 = Q.parse('1/5');
    const s = { ids: ['1', '2', '3', '4'], w: new Map([['1', h], ['2', h], ['3', Q.ZERO], ['4', Q.ZERO]]), g: new Map([[gKey('1', '2'), Q.ONE], [gKey('2', '1'), Q.sub(Q.ONE, e)], [gKey('2', '3'), Q.mul(r1, e)], [gKey('2', '4'), Q.mul(r2, e)], [gKey('3', '4'), Q.ONE], [gKey('4', '3'), Q.ONE]]) };
    const p = { 1: 0.04, 2: 0.01, 3: 0.03, 4: 0.04 }, n = runProcedure(s, id => p[id], 0.05).order.length;
    const s2 = rejectNode(s, '2'), s3 = rejectNode(s2, '1');
    const got = [Q.exact(getg(s2, '1', '3')), Q.toNum(s3.w.get('3')) * 0.05, Q.toNum(s3.w.get('4')) * 0.05];
    return (n === 4 && got[0] === '4/5' && Math.abs(got[1] - 0.04) < 1e-12 && Math.abs(got[2] - 0.01) < 1e-12) || `rejected ${n}, H1 to H3 ${got[0]}, levels ${got[1]}, ${got[2]}`;
  });
  check('Bretz et al. (2011) Example 1 and Table 1, pp. 897-898: the weights of all 15 intersection hypotheses', () => {
    const G = load(templateJSON('successiveI')), W = closureWeights(floatGraph(G));
    /* Table 1, rows as H1 H2 H3 H4 ('-' = not in the intersection) */
    const T = ['.5 .5 0 0', '.5 .5 0 -', '.5 .5 - 0', '.5 .5 - -', '.5 - 0 .5', '1 - 0 -', '.5 - - .5', '1 - - -', '- .5 .5 0', '- .5 .5 -', '- 1 - 0', '- 1 - -', '- - .5 .5', '- - 1 -', '- - - 1'];
    const bad = [];
    for (const row of T) {
      const v = row.split(' '), mask = v.reduce((a, x, i) => (x === '-' ? a : a | (1 << i)), 0);
      v.forEach((x, i) => { if (x !== '-' && Math.abs(W[mask * 4 + i] - Number(x)) > 1e-12) bad.push(`row ${row}: H${i + 1} ${W[mask * 4 + i]}`); });
    }
    return !bad.length || bad.join('; ');
  });
  check('Bretz et al. (2011) section 3.1, p. 899 (Fig. 3): same graph, alpha 0.025, p = (0.01, 0.005, 0.1, 0.5): rejects H1 and H2 only', () => {
    const G = load(templateJSON('successiveI')), r = labels(G, runProcedure(stateFromGraph(G), pOfG(G, [0.01, 0.005, 0.1, 0.5]), 0.025).order);
    return r === 'H1,H2' || 'rejected ' + r;
  });
  check('Bretz et al. (2011) section 3.3, p. 907: same graph, alpha 0.025, p = (0.01, 0.005, 0.015, 0.022): closed Simes rejects all four, closed Bonferroni only H1 and H2', () => {
    const fg = floatGraph(load(templateJSON('successiveI'))), p = [0.01, 0.005, 0.015, 0.022];
    const s = closedTest(fg, p, 0.025, 'simes', { upscale: false }).rejected.join(), b = closedTest(fg, p, 0.025, 'bonferroni', { upscale: false }).rejected.join();
    return (s === 'true,true,true,true' && b === 'true,true,false,false') || `Simes ${s}; Bonferroni ${b}`;
  });
  check('Bretz et al. (2011) section 3.2, p. 903, and the gMCP parametric vignette: c = 1.0783 for two statistics with rho = 0.5, weights 1/2, alpha 0.025 (within 0.003; Monte Carlo)', () => {
    const c = paramConstant([0, 1], [0.5, 0.5], 0.025, 0.025, cholesky(Float64Array.of(1, 0.5, 0.5, 1), 2), mulberry32(2011));
    return Math.abs(c - 1.078306) < 0.003 || 'got ' + c.toFixed(4);
  });
  check('Bretz et al. (2011) section 4.1, p. 908: truncated Holm with gamma 1/2, alpha 0.05, p = (0.0121, 0.0337, 0.0084, 0.0160): adjusted p = 0.024, 0.045, 0.045, 0.045 (to 3 decimal places)', () => {
    const o = truncatedHolmTemplate(); o.vars = { 'γ': '1/2' };
    const G = load(o), adj = adjustedPValues(stateFromGraph(G), pOfG(G, [0.0121, 0.0337, 0.0084, 0.0160]));
    const got = G.nodes.map(n => adj.get(n.id).toFixed(3)).join(' ');
    return got === '0.024 0.045 0.045 0.045' || 'got ' + got;
  });
  check('Bretz, Maurer and Hommel (2011) section 3.3, p. 1495, and Appendix: after rejecting H31, H21 and H32, H11 and H22 are left at levels 2α/3 and α/3, with the final edges of the paper\'s SAS output', () => {
    const G = load(templateJSON('bretz2011')), id = l => G.nodes.find(n => n.label === l).id;
    let st = stateFromGraph(G);
    for (const l of ['H31', 'H21', 'H32']) st = rejectNode(st, id(l));
    const got = [Q.exact(st.w.get(id('H11'))), Q.exact(st.w.get(id('H22'))), Q.exact(st.w.get(id('H12'))), ...[['H11', 'H12'], ['H11', 'H22'], ['H12', 'H11'], ['H12', 'H22'], ['H22', 'H11']].map(([a, b]) => Q.exact(getg(st, id(a), id(b))))].join(' ');
    return got === '2/3 1/3 0 2/3 1/3 1/2 1/2 1' || 'got ' + got;
  });
  check('gMCP vignette "Weighted parametric tests defined by graphs", pp. 6-7: z = (2.24, 2.24, 2.24, 2.3): Bonferroni adjusted p = 0.02509 for all four; at alpha 0.025 Bonferroni rejects none, the parametric test (rho = 0.5 within each endpoint) rejects H1 only', () => {
    const G = load(templateJSON('successiveI')), fg = floatGraph(G), p = [2.24, 2.24, 2.24, 2.3].map(pnormUpper);
    const adj = adjustedPValues(stateFromGraph(G), pOfG(G, p)), a = G.nodes.map(n => adj.get(n.id).toFixed(5)).join(' ');
    const b = closedTest(fg, p, 0.025, 'bonferroni', { upscale: false }).rejected.join();
    const corrAt = (i, j) => ((i < 2) === (j < 2) ? 0.5 : null);
    const r = closedTest(fg, p, 0.025, 'parametric', { upscale: false, corrAt, rand: mulberry32(2011), cache: new Map() }).rejected.join();
    return (a === '0.02509 0.02509 0.02509 0.02509' && b === 'false,false,false,false' && r === 'true,false,false,false') || `adjusted ${a}; Bonferroni ${b}; parametric ${r}`;
  });
  check('graphicalMCP vignette "Graphical multiple comparison procedures based on the closure principle": six hypotheses, alpha 0.025: Bonferroni adjusted p = (0.026, 0.026, 0.028, 0.028, 0.1, 0.028), none rejected; parametric on H1, H2 (rho = 0.5) rejects H1 and H2, adjusted p 0.02413846 (within 0.0005)', () => {
    const T = [[0, '1/2', '1/4', 0, '1/4', 0], ['1/2', 0, 0, '1/4', 0, '1/4'], [0, 0, 0, 0, '1', 0], ['0.00001', 0, 0, 0, 0, '0.99999'], [0, '0.00001', '0.99999', 0, 0, 0], [0, 0, 0, '1', 0, 0]];
    const o = { format: 'multiplicity-graph', alpha: 0.025, nodes: ['1/2', '1/2', '0', '0', '0', '0'].map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w, x: i * 60, y: 0, p: '' })), edges: [] };
    T.forEach((row, i) => row.forEach((v, j) => { if (v !== 0) o.edges.push({ from: String(i), to: String(j), weight: v }); }));
    const fg = floatGraph(load(o)), p = [0.015, 0.013, 0.01, 0.007, 0.1, 0.0124];
    const b = closedTest(fg, p, 0.025, 'bonferroni', { upscale: false }), ba = b.adj.map(x => x.toFixed(3)).join(' ');
    const corrAt = (i, j) => (i < 2 && j < 2 ? 0.5 : null);
    const r = closedTest(fg, p, 0.025, 'parametric', { upscale: false, corrAt, rand: mulberry32(2011), cache: new Map() });
    const ok = ba === '0.026 0.026 0.028 0.028 0.100 0.028' && b.rejected.every(x => !x) && r.rejected.join() === 'true,true,false,false,false,false' && Math.abs(r.adj[0] - 0.02413846) < 5e-4;
    return ok || `Bonferroni ${ba}; parametric ${r.rejected.join()}, adjusted p(H1) ${r.adj[0].toFixed(6)}`;
  });
  check('Genz and Bretz (2009) section 5.5.1: trivariate normal probability 0.8279847 (within 0.001)', () => {
    const R = Float64Array.of(1, 0.6, 1 / 3, 0.6, 1, 11 / 15, 1 / 3, 11 / 15, 1);
    const v = mvnLowerSE([1, 4, 2], cholesky(R, 3), 3, mulberry32(9), 512, 12);
    return Math.abs(v.p - 0.8279847) < 1e-3 || `got ${v.p.toFixed(5)} (se ${v.se.toExponential(1)})`;
  });

  /* ---- Added in 1.1.6 from the methods check of 22 October 2026 (24 examples). Graphs not in TEMPLATES are built
     inline from exact fractions with mk(); every number comes from the app's own functions. ---- */
  const byLabel = (G, l) => G.nodes.find(n => n.label === l).id;
  /* graph from exact weights and a transition matrix of exact fractions (strings; expressions such as 'ε' or '1-ε' allowed) */
  const mk = (w, Gm, lab, alpha, vars) => {
    const o = { format: 'multiplicity-graph', alpha: alpha || 0.025, nodes: w.map((x, i) => ({ id: String(i), label: lab ? lab[i] : 'H' + (i + 1), weight: isExpr(String(x)) ? '0' : String(x), wexpr: isExpr(String(x)) ? String(x) : undefined, x: i * 120, y: 0, p: '' })), edges: [], vars };
    Gm.forEach((row, i) => row.forEach((v, j) => { if (i !== j && v !== 0 && v !== '0') o.edges.push(isExpr(String(v)) ? { from: String(i), to: String(j), weight: '0', expr: String(v) } : { from: String(i), to: String(j), weight: String(v) }); }));
    return load(o);
  };
  /* weighted Holm transition matrix g_ij = w_j / (1 - w_i) (Bretz et al., 2009, p. 594; Wiens et al., 2013, p. 1412) */
  const wHolm = ws => { const q = ws.map(x => Q.parse(x)); return q.map((_, i) => q.map((wj, j) => (i === j ? '0' : Q.exact(Q.div(wj, Q.sub(Q.ONE, q[i])))))); };
  const order = (G, p, alpha) => runProcedure(stateFromGraph(G), pOfG(G, p), alpha).order.map(id => G.nodes.find(n => n.id === id).label).join(',');
  const after = (G, labs) => { let st = stateFromGraph(G); for (const l of labs) st = rejectNode(st, byLabel(G, l)); return st; };
  const wOf = (G, st, l) => { const q = st.w.get(byLabel(G, l)); return q ? Q.exact(q) : '-'; };
  const gOf = (G, st, a, b) => Q.exact(getg(st, byLabel(G, a), byLabel(G, b)));
  const closedAdj = (G, p, alpha, test, opts = {}) => closedTest(floatGraph(G), p, alpha, test, { upscale: !!opts.upscale, groups: (opts.groups || []).map(a => new Set(a)), corrAt: opts.corr ? (i, j) => (opts.corr[i][j] == null ? null : opts.corr[i][j]) : () => null, rand: mulberry32(opts.seed || 2011), cache: new Map() });
  const near = (got, want, tol) => got.length === want.length && got.every((x, i) => Math.abs(x - want[i]) <= tol);
  const f5 = a => a.map(x => x.toFixed(5)).join(' ');

  /* Batch 1: Bonferroni step-through and templates */
  check('Ding, Li and Wu (2025) pp. 2-3, graph GA2: six hypotheses, w = (1/4, 1/4, 1/4, 1/4, 0, 0), alpha 0.025, p = (0.0071, 0.7638, 0.0095, 0.005, 0.0075, 0.4512): rejects H4, H1, H3, H5 in that order; after H4 the first row of G is (0, 8/35, 13/35, 0, 12/35, 2/35) and the levels are (7/960, 1/120, 7/960, 0, 0, 1/480); final levels (0, 1/60, 0, 0, 0, 1/120)', () => {
    const G = mk(['1/4', '1/4', '1/4', '1/4', '0', '0'], [['0', '1/6', '1/3', '1/6', '1/3', '0'], ['1/6', '0', '1/6', '1/3', '0', '1/3'], ['1/3', '1/6', '0', '1/6', '1/3', '0'], ['1/6', '1/3', '1/6', '0', '0', '1/3'], ['1/3', '0', '1/3', '0', '0', '1/3'], ['0', '1/3', '0', '1/3', '1/3', '0']]);
    const p = [0.0071, 0.7638, 0.0095, 0.005, 0.0075, 0.4512], a = Q.parse('1/40');
    const o = order(G, p, 0.025); if (o !== 'H4,H1,H3,H5') return 'order ' + o;
    const s4 = after(G, ['H4']);
    const row = ['H2', 'H3', 'H5', 'H6'].map(l => gOf(G, s4, 'H1', l)).join(' '); if (row !== '8/35 13/35 12/35 2/35') return 'row 1 after H4: ' + row;
    const lv = st => G.nodes.map(n => (st.w.has(n.id) ? Q.exact(Q.mul(st.w.get(n.id), a)) : '0')).join(' ');
    if (lv(s4) !== '7/960 1/120 7/960 0 0 1/480') return 'levels after H4: ' + lv(s4);
    const sf = after(G, ['H4', 'H1', 'H3', 'H5']);
    return lv(sf) === '0 1/60 0 0 0 1/120' || 'final levels: ' + lv(sf);
  });
  check('Dmitrienko, Wiens and Westfall (2006) Table 1, p. 747: fallback with w = (2/5, 1/4, 1/4, 1/10), alpha 0.05. Scenario 1, p = (0.0036, 0.0240, 0.0394, 0.1962): rejects H1, H2, H3 at levels 0.02, 0.0325, 0.045, then H4 at 0.05. Scenario 2, p = (0.0562, 0.0106, 0.0232, 0.0196): rejects H2, H3, H4 at 0.0125, 0.025, 0.03. The weighted Holm graph (g_ij = w_j/(1 - w_i), p. 748) rejects H1 only (H2, H3 then at 1/48) and H2 only (H3 at 1/60)', () => {
    const w = ['2/5', '1/4', '1/4', '1/10'], a = Q.parse('1/20');
    const fb = mk(w, [['0', '1', '0', '0'], ['0', '0', '1', '0'], ['0', '0', '0', '1'], ['0', '0', '0', '0']], null, 0.05), wh = mk(w, wHolm(w), null, 0.05);
    const lvl = (G, st, l) => Q.exact(Q.mul(st.w.get(byLabel(G, l)), a));
    const p1 = [0.0036, 0.0240, 0.0394, 0.1962], p2 = [0.0562, 0.0106, 0.0232, 0.0196];
    let o = order(fb, p1, 0.05); if (o !== 'H1,H2,H3') return 'scenario 1 order ' + o;
    let got = [lvl(fb, after(fb, []), 'H1'), lvl(fb, after(fb, ['H1']), 'H2'), lvl(fb, after(fb, ['H1', 'H2']), 'H3'), lvl(fb, after(fb, ['H1', 'H2', 'H3']), 'H4')].join(' ');
    if (got !== '1/50 13/400 9/200 1/20') return 'scenario 1 levels ' + got;
    o = order(fb, p2, 0.05); if (o !== 'H2,H3,H4') return 'scenario 2 order ' + o;
    got = [lvl(fb, after(fb, []), 'H2'), lvl(fb, after(fb, ['H2']), 'H3'), lvl(fb, after(fb, ['H2', 'H3']), 'H4')].join(' ');
    if (got !== '1/80 1/40 3/100') return 'scenario 2 levels ' + got;
    o = order(wh, p1, 0.05); if (o !== 'H1') return 'weighted Holm scenario 1 ' + o;
    got = [lvl(wh, after(wh, ['H1']), 'H2'), lvl(wh, after(wh, ['H1']), 'H3')].join(' '); if (got !== '1/48 1/48') return 'weighted Holm after H1: ' + got;
    o = order(wh, p2, 0.05); if (o !== 'H2') return 'weighted Holm scenario 2 ' + o;
    got = lvl(wh, after(wh, ['H2']), 'H3'); return got === '1/60' || 'weighted Holm after H2: ' + got;
  });
  check('Weighted Holm for any m (Bretz et al., 2009, p. 594; Holm, 1979), built from typed weights. With w = (2/5, 1/4, 1/4, 1/10) every transition is w_j/(1 - w_i) exactly (rows 5/12, 5/12, 1/6; 8/15, 1/3, 2/15; 8/15, 1/3, 2/15; 4/9, 5/18, 5/18), the graph validates clean and is alpha-exhaustive, and the Dmitrienko, Wiens and Westfall (2006) Table 1 scenarios (p. 747) reject H1 only and H2 only. With w = (1/2, 3/10, 1/5) the closure weights are w_j divided by the sum over the intersection, as in Guilbaud (2018) Example 6, p. 225. A zero weight is allowed (no edge leads into it); weights not adding up to 1, or fewer than two positive weights, are refused', () => {
    const w = ['2/5', '1/4', '1/4', '1/10'].map(x => Q.parse(x));
    const G = load(generatedTemplate('weightedHolm', 4, w));
    const want = [['0', '5/12', '5/12', '1/6'], ['8/15', '0', '1/3', '2/15'], ['8/15', '1/3', '0', '2/15'], ['4/9', '5/18', '5/18', '0']];
    const got = G.nodes.map(a => G.nodes.map(b => { if (a.id === b.id) return '0'; const e = G.edges.find(x => x.from === a.id && x.to === b.id); return e ? Q.exact(e.g) : '0'; }));
    if (JSON.stringify(got) !== JSON.stringify(want)) return 'transitions ' + JSON.stringify(got);
    if (G.nodes.map(n => Q.exact(n.w)).join(' ') !== '2/5 1/4 1/4 1/10') return 'weights ' + G.nodes.map(n => Q.exact(n.w)).join(' ');
    const v = validateGraph(G, q => Q.fmt(q)); if (v.length) return 'validation: ' + v.map(x => x.text).join('; ');
    if (isAlphaExhaustive(G) !== true) return 'not exhaustive';
    let o = order(G, [0.0036, 0.0240, 0.0394, 0.1962], 0.05); if (o !== 'H1') return 'scenario 1 ' + o;
    o = order(G, [0.0562, 0.0106, 0.0232, 0.0196], 0.05); if (o !== 'H2') return 'scenario 2 ' + o;
    const w3 = ['1/2', '3/10', '1/5'].map(x => Q.parse(x)), G3 = load(generatedTemplate('weightedHolm', 3, w3));
    for (let mask = 1; mask < 8; mask++) {
      const keep = [0, 1, 2].filter(i => mask & (1 << i)), st = after(G3, [0, 1, 2].filter(i => !(mask & (1 << i))).map(i => 'H' + (i + 1)));
      const S = keep.reduce((a, i) => Q.add(a, w3[i]), Q.ZERO);
      for (const i of keep) if (wOf(G3, st, 'H' + (i + 1)) !== Q.exact(Q.div(w3[i], S))) return `intersection ${keep.map(i => 'H' + (i + 1)).join(',')}: ${wOf(G3, st, 'H' + (i + 1))}`;
    }
    const Gz = load(generatedTemplate('weightedHolm', 3, ['1/2', '1/2', '0'].map(x => Q.parse(x))));
    const z = Gz.nodes[2].id;
    if (Gz.edges.some(e => e.to === z)) return 'edge into a zero-weight hypothesis';
    if (Gz.edges.filter(e => e.from === z).map(e => Q.exact(e.g)).join(' ') !== '1/2 1/2') return 'zero-weight hypothesis edges ' + Gz.edges.filter(e => e.from === z).map(e => Q.exact(e.g)).join(' ');
    let threw = 0;
    try { generatedTemplate('weightedHolm', 2, ['1/2', '1/4'].map(x => Q.parse(x))); } catch (e) { threw += /add up to 3\/4/.test(e.message) ? 1 : 0; }
    try { generatedTemplate('weightedHolm', 2, ['1', '0'].map(x => Q.parse(x))); } catch (e) { threw += /two weights/.test(e.message) ? 1 : 0; }
    return threw === 2 || 'refusals: ' + threw;
  });
  check('Guilbaud (2018) Examples 4 and 5, p. 224: weights (1/2, 1/4, 1/4), alpha 0.05, p = (0.03, 0.01, 0.04). Fallback rejects H2 only and then tests H3 at 0.025. Improved fallback II rejects H2, H1, H3 in that order, with H1 tested at (1/2 + (1 - ε)/4) alpha and H3 at alpha', () => {
    const w = ['1/2', '1/4', '1/4'], p = [0.03, 0.01, 0.04];
    const fb = mk(w, [['0', '1', '0'], ['0', '0', '1'], ['0', '0', '0']], null, 0.05);
    let o = order(fb, p, 0.05); if (o !== 'H2') return 'fallback order ' + o;
    let got = wOf(fb, after(fb, ['H2']), 'H3'); if (got !== '1/2') return 'fallback H3 weight after H2: ' + got;
    const t = templateJSON('improvedFallbackII'); t.alpha = 0.05; t.nodes.forEach((n, i) => { n.weight = w[i]; });
    const G = load(t);
    o = order(G, p, 0.05); if (o !== 'H2,H1,H3') return 'improved fallback II order ' + o;
    got = wOf(G, after(G, ['H2']), 'H1'); if (got !== '2999/4000') return 'H1 weight after H2: ' + got;
    got = wOf(G, after(G, ['H2', 'H1']), 'H3'); return got === '1' || 'H3 weight after H2, H1: ' + got;
  });
  check('Guilbaud (2018) section 4.3.4, p. 229: truncated Holm with gamma 1/2, alpha 0.025, p = (0.01, 0.02, 0.003, 0.006): rejects H1, H3 and H4; H2 is held at 3 alpha/4', () => {
    const o = truncatedHolmTemplate(); o.vars = { 'γ': '1/2' };
    const G = load(o), p = [0.01, 0.02, 0.003, 0.006];
    const r = labels(G, runProcedure(stateFromGraph(G), pOfG(G, p), 0.025).order); if (r !== 'H1,H3,H4') return 'rejected ' + r;
    const got = wOf(G, runProcedure(stateFromGraph(G), pOfG(G, p), 0.025).final, 'H2');
    return got === '3/4' || 'H2 weight ' + got;
  });
  check('Hung and Wang (2010) Fig. 1, p. 751, and section 7, p. 754: the template has H1,NI at weight 1, the other three at 0, and transitions ν, 1 - ν (from H1,NI), τ, 1 - τ (from H1,S), ω, 1 - ω (from H2,NI); at ν = τ = ω = 1/2 every transition is 1/2, the graph is not alpha-exhaustive and validation gives the one warning that H2,S passes nothing on. With τ = ω = 1 and alpha 0.025, p = (0.01, 0.01, 0.5, 0.01) rejects H1,NI, H1,S and H2,S without H2,NI, and p = (0.01, 0.5, 0.001, 0.001) rejects H1,NI and H2,NI while H2,S is never tested (p. 754). At 1/2, 1/2, 1/2, p = (0.01, 0.02, 0.005, 0.02) rejects H1,NI and H2,NI and leaves H1,S at weight 3/4 (level 3/160)', () => {
    const o = templateJSON('hungWang');
    const G = load(o);
    const L = ['H1,NI', 'H1,S', 'H2,NI', 'H2,S'];
    if (G.nodes.map(n => n.label).join('|') !== L.join('|')) return 'labels ' + G.nodes.map(n => n.label).join('|');
    if (G.nodes.map(n => Q.exact(n.w)).join(' ') !== '1 0 0 0') return 'weights ' + G.nodes.map(n => Q.exact(n.w)).join(' ');
    const ex = (a, b) => { const e = G.edges.find(x => x.from === byLabel(G, a) && x.to === byLabel(G, b)); return e ? (e.expr || Q.exact(e.g)) : '0'; };
    const want = { 'H1,NI': ['0', 'ν', '1-ν', '0'], 'H1,S': ['0', '0', '1-τ', 'τ'], 'H2,NI': ['0', 'ω', '0', '1-ω'], 'H2,S': ['0', '0', '0', '0'] };
    for (const a of L) { const got = L.map(b => ex(a, b)).join(' '); if (got !== want[a].join(' ')) return `${a}: ${got}`; }
    if (Object.keys(G.vars).sort().join('') !== 'ντω' || Object.values(G.vars).some(v => Q.exact(v) !== '1/2')) return 'variables ' + JSON.stringify(Object.fromEntries(Object.entries(G.vars).map(([k, v]) => [k, Q.exact(v)])));
    const num = L.map(a => L.map(b => Q.exact(getg(stateFromGraph(G), byLabel(G, a), byLabel(G, b)))).join(' '));
    if (num.join('|') !== '0 1/2 1/2 0|0 0 1/2 1/2|0 1/2 0 1/2|0 0 0 0') return 'numeric transitions ' + num.join('|');
    if (isAlphaExhaustive(G) !== false) return 'should not be exhaustive';
    const v = validateGraph(G, q => Q.fmt(q)); if (v.length !== 1 || v[0].level !== 'warn' || !/H2,S/.test(v[0].text)) return 'validation: ' + JSON.stringify(v.map(x => x.level + ': ' + x.text));
    const o1 = templateJSON('hungWang'); o1.vars = { 'ν': '1/2', 'τ': '1', 'ω': '1' };
    const G1 = load(o1);
    let r = order(G1, [0.01, 0.01, 0.5, 0.01], 0.025); if (r !== 'H1,NI,H1,S,H2,S') return 'tau = omega = 1, first run: ' + r;
    const run2 = runProcedure(stateFromGraph(G1), pOfG(G1, [0.01, 0.5, 0.001, 0.001]), 0.025);
    r = run2.order.map(id => G1.nodes.find(n => n.id === id).label).join(','); if (r !== 'H1,NI,H2,NI') return 'tau = omega = 1, second run: ' + r;
    if (wOf(G1, run2.final, 'H2,S') !== '0') return 'H2,S should still have weight 0, got ' + wOf(G1, run2.final, 'H2,S');
    const run3 = runProcedure(stateFromGraph(G), pOfG(G, [0.01, 0.02, 0.005, 0.02]), 0.025);
    r = run3.order.map(id => G.nodes.find(n => n.id === id).label).join(','); if (r !== 'H1,NI,H2,NI') return 'third run: ' + r;
    const w = wOf(G, run3.final, 'H1,S'); return w === '3/4' || 'H1,S weight ' + w;
  });
  check('Li and Zhou (2021) Fig. 7, pp. 52 and 54, on Bretz et al. (2009) Fig. 14, p. 600 (left and right), alpha 0.05. Scenario 1, p = (0.024, 0.024, 0.024, 0.04, 0.04, 0.04): the left graph rejects all six, the right graph H11 only. Scenario 2, p = (0.0374, 0.024, 0.024, 0.024, 0.04, 0.024): left H21 only, right H11, H12 and H21', () => {
    const L = ['H11', 'H12', 'H13', 'H21', 'H22', 'H23'], w = ['1/2', '0', '0', '1/2', '0', '0'];
    const left = mk(w, [['0', '1', '0', '0', '0', '0'], ['0', '0', '1', '0', '0', '0'], ['0', '0', '0', '1', '0', '0'], ['0', '0', '0', '0', '1', '0'], ['0', '0', '0', '0', '0', '1'], ['1', '0', '0', '0', '0', '0']], L, 0.05);
    const right = mk(w, [['0', '1/2', '0', '1/2', '0', '0'], ['0', '0', '1/2', '1/2', '0', '0'], ['0', '0', '0', '1', '0', '0'], ['1/2', '0', '0', '0', '1/2', '0'], ['1/2', '0', '0', '0', '0', '1/2'], ['1', '0', '0', '0', '0', '0']], L, 0.05);
    const s1 = [0.024, 0.024, 0.024, 0.04, 0.04, 0.04], s2 = [0.0374, 0.024, 0.024, 0.024, 0.04, 0.024];
    const rej = (G, p) => labels(G, runProcedure(stateFromGraph(G), pOfG(G, p), 0.05).order);
    const got = [rej(left, s1), rej(right, s1), rej(left, s2), rej(right, s2)];
    const want = ['H11,H12,H13,H21,H22,H23', 'H11', 'H21', 'H11,H12,H21'];
    return got.join(' | ') === want.join(' | ') || 'got ' + got.join(' | ');
  });
  check('Bretz et al. (2009) Fig. 14, p. 600, as templates (also Minini, Paux and Dmitrienko, 2026, Figs. 4 and 5): each equals its transcribed matrix exactly, with weights (1/2, 0, 0, 1/2, 0, 0); both validate with no message and are alpha-exhaustive; the Li and Zhou (2021) Fig. 7 scenarios (pp. 52 and 54, alpha 0.05) give all six and H11 only (scenario 1), and H21 only and H11, H12, H21 (scenario 2); after H11 the right graph holds H12 at 1/4 and H21 at 3/4 (Guilbaud and Karlsson, 2011, p. 689)', () => {
    const L = ['H11', 'H12', 'H13', 'H21', 'H22', 'H23'];
    const want = {
      bretzFig14Left: [['0', '1', '0', '0', '0', '0'], ['0', '0', '1', '0', '0', '0'], ['0', '0', '0', '1', '0', '0'], ['0', '0', '0', '0', '1', '0'], ['0', '0', '0', '0', '0', '1'], ['1', '0', '0', '0', '0', '0']],
      bretzFig14Right: [['0', '1/2', '0', '1/2', '0', '0'], ['0', '0', '1/2', '1/2', '0', '0'], ['0', '0', '0', '1', '0', '0'], ['1/2', '0', '0', '0', '1/2', '0'], ['1/2', '0', '0', '0', '0', '1/2'], ['1', '0', '0', '0', '0', '0']]
    };
    const Gs = {};
    for (const k of Object.keys(want)) {
      const o = templateJSON(k); o.alpha = 0.05; const G = load(o); Gs[k] = G;
      if (G.nodes.map(n => n.label).join(',') !== L.join(',')) return k + ' labels ' + G.nodes.map(n => n.label).join(',');
      if (G.nodes.map(n => Q.exact(n.w)).join(' ') !== '1/2 0 0 1/2 0 0') return k + ' weights ' + G.nodes.map(n => Q.exact(n.w)).join(' ');
      const got = G.nodes.map(a => G.nodes.map(b => { if (a.id === b.id) return '0'; const e = G.edges.find(x => x.from === a.id && x.to === b.id); return e ? Q.exact(e.g) : '0'; }));
      if (JSON.stringify(got) !== JSON.stringify(want[k])) return k + ' transitions ' + JSON.stringify(got);
      const v = validateGraph(G, q => Q.fmt(q)); if (v.length) return k + ' validation: ' + v.map(x => x.text).join('; ');
      if (isAlphaExhaustive(G) !== true) return k + ' not exhaustive';
    }
    const s1 = [0.024, 0.024, 0.024, 0.04, 0.04, 0.04], s2 = [0.0374, 0.024, 0.024, 0.024, 0.04, 0.024];
    const rej = (G, p) => labels(G, runProcedure(stateFromGraph(G), pOfG(G, p), 0.05).order);
    const got = [rej(Gs.bretzFig14Left, s1), rej(Gs.bretzFig14Right, s1), rej(Gs.bretzFig14Left, s2), rej(Gs.bretzFig14Right, s2)];
    const wantR = ['H11,H12,H13,H21,H22,H23', 'H11', 'H21', 'H11,H12,H21'];
    if (got.join(' | ') !== wantR.join(' | ')) return 'scenarios: ' + got.join(' | ');
    const st = after(Gs.bretzFig14Right, ['H11']);
    const w = [wOf(Gs.bretzFig14Right, st, 'H12'), wOf(Gs.bretzFig14Right, st, 'H21')].join(' ');
    return w === '1/4 3/4' || 'after H11: ' + w;
  });
  check('Bretz et al. (2009) Fig. 8, p. 594, as a template: HE1, HE2, HE3 at 1/3 and HS1, HS2, HS3 at 0; HEi passes 1 to HSi and HSi passes 1/2 to each other HEj, exactly; validates with no message; alpha-exhaustive. With p = (0.01, 0.02, 0.2, 0.03, 0.5, 0.01) at alpha 0.05 only HE1 is rejected and HS1 is then held at 1/3 (level 1/60); after HE1 and HS1 the other two efficacy hypotheses hold 1/2 each', () => {
    const o = templateJSON('efficacySafety'); o.alpha = 0.05; const G = load(o);
    const L = ['HE1', 'HE2', 'HE3', 'HS1', 'HS2', 'HS3'];
    if (G.nodes.map(n => n.label).join(',') !== L.join(',')) return 'labels ' + G.nodes.map(n => n.label).join(',');
    if (G.nodes.map(n => Q.exact(n.w)).join(' ') !== '1/3 1/3 1/3 0 0 0') return 'weights ' + G.nodes.map(n => Q.exact(n.w)).join(' ');
    if (G.nodes.map(n => n.group).join(',') !== 'efficacy,efficacy,efficacy,safety,safety,safety') return 'groups ' + G.nodes.map(n => n.group).join(',');
    const want = [['0', '0', '0', '1', '0', '0'], ['0', '0', '0', '0', '1', '0'], ['0', '0', '0', '0', '0', '1'], ['0', '1/2', '1/2', '0', '0', '0'], ['1/2', '0', '1/2', '0', '0', '0'], ['1/2', '1/2', '0', '0', '0', '0']];
    const got = G.nodes.map(a => G.nodes.map(b => { if (a.id === b.id) return '0'; const e = G.edges.find(x => x.from === a.id && x.to === b.id); return e ? Q.exact(e.g) : '0'; }));
    if (JSON.stringify(got) !== JSON.stringify(want)) return 'transitions ' + JSON.stringify(got);
    const v = validateGraph(G, q => Q.fmt(q)); if (v.length) return 'validation: ' + v.map(x => x.text).join('; ');
    if (isAlphaExhaustive(G) !== true) return 'not exhaustive';
    const run = runProcedure(stateFromGraph(G), pOfG(G, [0.01, 0.02, 0.2, 0.03, 0.5, 0.01]), 0.05);
    const r = run.order.map(id => G.nodes.find(n => n.id === id).label).join(','); if (r !== 'HE1') return 'rejected ' + r;
    if (wOf(G, run.final, 'HS1') !== '1/3') return 'HS1 weight ' + wOf(G, run.final, 'HS1');
    const st = after(G, ['HE1', 'HS1']);
    const w = [wOf(G, st, 'HE2'), wOf(G, st, 'HE3'), wOf(G, st, 'HS2'), wOf(G, st, 'HS3')].join(' ');
    return w === '1/2 1/2 0 0' || 'after HE1, HS1: ' + w;
  });
  check('Maurer, Glimm and Bretz (2011) section 4.2, p. 344: simple successive I and II (Fig. 2a, 2b), alpha 0.05, p = (0.01, 0.03, 0.02, 0.08): both reject exactly H1, H2 and H3, in the orders H1, H3, H2 and H1, H2, H3, and every rejection order ends with the same set. Section 4.3, p. 347: the two uncoupled chains of Quan et al. (H1 to H3, H2 to H4) reject H1 and H3 only', () => {
    const p = [0.01, 0.03, 0.02, 0.08];
    const sI = load(templateJSON('successiveI')), sII = load(templateJSON('bretz'));
    const oI = order(sI, p, 0.05), oII = order(sII, p, 0.05);
    if (oI !== 'H1,H3,H2' || oII !== 'H1,H2,H3') return `orders ${oI} and ${oII}`;
    for (const G of [sI, sII]) { const r = orderAnalysis(stateFromGraph(G), pOfG(G, p), 0.05); if (r.finals.length !== 1 || labels(G, r.finals[0]) !== 'H1,H2,H3') return 'order analysis gave ' + r.finals.length + ' final sets'; }
    const chains = mk(['1/2', '1/2', '0', '0'], [['0', '0', '1', '0'], ['0', '0', '0', '1'], ['0', '0', '0', '0'], ['0', '0', '0', '0']], null, 0.05);
    const oc = labels(chains, runProcedure(stateFromGraph(chains), pOfG(chains, p), 0.05).order);
    return oc === 'H1,H3' || 'chains rejected ' + oc;
  });
  check('Maurer and Bretz (2013, Statistics in Biopharmaceutical Research 5:311-320) Fig. 1, p. 317, and Table 2, p. 318: two doses, two endpoints template, alpha 0.025, the repeated p-values at the second interim analysis (Table 2), p = (0.0024, 0.0172, 0.0117, 0.1285): rejects H1, H2, H3 at levels 1/80, 3/160, 1/80, with H4 retained at 1/40, the decisions the paper also reaches from the nominal p-values and levels of Table 1 (p. 317; text, p. 318). After H1 the weights are (3/4, 1/4, 0) with H2 to H3 1/3, H2 to H4 2/3, H3 to H2 1, H4 to H2 1/2, H4 to H3 1/2; after H1 and H2 they are (1/2, 1/2) with H3 and H4 linked by 1', () => {
    const G = load(templateJSON('bretz')), p = [0.0024, 0.0172, 0.0117, 0.1285], a = Q.parse('1/40');
    const o = order(G, p, 0.025); if (o !== 'H1,H2,H3') return 'order ' + o;
    const lvl = (st, l) => Q.exact(Q.mul(st.w.get(byLabel(G, l)), a));
    const got = [lvl(after(G, []), 'H1'), lvl(after(G, ['H1']), 'H2'), lvl(after(G, ['H1', 'H2']), 'H3'), lvl(after(G, ['H1', 'H2', 'H3']), 'H4')].join(' ');
    if (got !== '1/80 3/160 1/80 1/40') return 'levels ' + got;
    const s1 = after(G, ['H1']);
    const mid = [wOf(G, s1, 'H2'), wOf(G, s1, 'H3'), wOf(G, s1, 'H4'), gOf(G, s1, 'H2', 'H3'), gOf(G, s1, 'H2', 'H4'), gOf(G, s1, 'H3', 'H2'), gOf(G, s1, 'H4', 'H2'), gOf(G, s1, 'H4', 'H3')].join(' ');
    if (mid !== '3/4 1/4 0 1/3 2/3 1 1/2 1/2') return 'after H1: ' + mid;
    const s2 = after(G, ['H1', 'H2']);
    const right = [wOf(G, s2, 'H3'), wOf(G, s2, 'H4'), gOf(G, s2, 'H3', 'H4'), gOf(G, s2, 'H4', 'H3')].join(' ');
    return right === '1/2 1/2 1 1' || 'after H1, H2: ' + right;
  });
  check('Maurer and Bretz (2013, Statistics in Medicine 32:1739-1753) Fig. 1(a), p. 1743, and section 3.1, p. 1742: five hypotheses, w = (1/2, 1/2, 0, 0, 0), H1 to H3 1, H2 to H3 1, H3 to H4 1/2, H3 to H5 1/2, alpha 0.025, p = (0.01, 0.022, 0.005, 0.012, 0.001): rejects H1, H3, H5 in that order, H5 at 1/160; H2 and H4 are retained', () => {
    const G = mk(['1/2', '1/2', '0', '0', '0'], [['0', '0', '1', '0', '0'], ['0', '0', '1', '0', '0'], ['0', '0', '0', '1/2', '1/2'], ['0', '0', '0', '0', '0'], ['0', '0', '0', '0', '0']]);
    const o = order(G, [0.01, 0.022, 0.005, 0.012, 0.001], 0.025); if (o !== 'H1,H3,H5') return 'order ' + o;
    const got = Q.exact(Q.mul(after(G, ['H1', 'H3']).w.get(byLabel(G, 'H5')), Q.parse('1/40')));
    return got === '1/160' || 'H5 level ' + got;
  });
  check('Wiens and Dmitrienko (2005) section 4, p. 937, and Wolf and Zhou (2021) section 3.2, p. 3187: fallback with five endpoints, w = (4/5, 1/10, 1/25, 1/25, 1/50), alpha 0.05, p = (0.010, 0.060, 0.0002, 0.0004, 0.0268): rejects exactly H1, H3 and H4; the levels are 0.04, 0.045 (H2 retained), 0.002, 0.004 and 0.005 (H5 retained)', () => {
    const w = ['4/5', '1/10', '1/25', '1/25', '1/50'], a = Q.parse('1/20');
    const G = mk(w, [['0', '1', '0', '0', '0'], ['0', '0', '1', '0', '0'], ['0', '0', '0', '1', '0'], ['0', '0', '0', '0', '1'], ['0', '0', '0', '0', '0']], null, 0.05);
    const p = [0.010, 0.060, 0.0002, 0.0004, 0.0268], r = runProcedure(stateFromGraph(G), pOfG(G, p), 0.05);
    const set = labels(G, r.order); if (set !== 'H1,H3,H4') return 'rejected ' + set;
    const lvl = (st, l) => Q.exact(Q.mul(st.w.get(byLabel(G, l)), a));
    const got = [lvl(after(G, []), 'H1'), lvl(r.final, 'H2'), lvl(after(G, []), 'H3'), lvl(after(G, ['H3']), 'H4'), lvl(r.final, 'H5')].join(' ');
    return got === '1/25 9/200 1/500 1/250 1/200' || 'levels ' + got;
  });
  check('Wolf and Zhou (2021) Example 2, p. 3186: weights (4/5, 3/20, 1/20), alpha 0.05, p = (0.042, 0.001, 0.0002): the fallback rejects H2 and H3 with H1 retained at 0.04; the weighted Holm graph rejects H3, H2, H1 in that order, with H2 tested at 3/380 = 0.007895', () => {
    const w = ['4/5', '3/20', '1/20'], p = [0.042, 0.001, 0.0002], a = Q.parse('1/20');
    const fb = mk(w, [['0', '1', '0'], ['0', '0', '1'], ['0', '0', '0']], null, 0.05), wh = mk(w, wHolm(w), null, 0.05);
    const rf = runProcedure(stateFromGraph(fb), pOfG(fb, p), 0.05);
    const sf = labels(fb, rf.order); if (sf !== 'H2,H3') return 'fallback rejected ' + sf;
    let got = Q.exact(Q.mul(rf.final.w.get(byLabel(fb, 'H1')), a)); if (got !== '1/25') return 'fallback H1 level ' + got;
    const o = order(wh, p, 0.05); if (o !== 'H3,H2,H1') return 'weighted Holm order ' + o;
    got = Q.exact(Q.mul(after(wh, ['H3']).w.get(byLabel(wh, 'H2')), a));
    return got === '3/380' || 'weighted Holm H2 level after H3: ' + got;
  });
  check('Wiens, Dmitrienko and Marchenko (2013) p. 1412: the weighted Holm graph with g_ij = w_j / (sum of the other weights) gives the same rejections as an independent weighted Holm shortcut (order p_i/w_i, reject while p_(j)/w_(j) <= alpha / sum of the remaining weights) on 200 seeded random cases with unequal weights, m = 3 to 6', () => {
    const rand = mulberry32(12345);
    for (let t = 0; t < 200; t++) {
      const m = 3 + (t % 4), alpha = t % 2 ? 0.025 : 0.05;
      const raw = Array.from({ length: m }, () => 1 + Math.floor(rand() * 9)), s = raw.reduce((x, y) => x + y, 0);
      const w = raw.map(x => `${x}/${s}`), wn = raw.map(x => x / s);
      const p = Array.from({ length: m }, () => +(rand() * (t % 3 ? 0.08 : 0.5)).toFixed(4));
      const G = mk(w, wHolm(w), null, alpha);
      const app = new Set(runProcedure(stateFromGraph(G), pOfG(G, p), alpha).order.map(id => G.nodes.findIndex(n => n.id === id)));
      /* independent shortcut, not the engine */
      const rej = new Set(); let rem = p.map((_, i) => i);
      while (rem.length) {
        let best = rem[0]; for (const i of rem) if (p[i] / wn[i] < p[best] / wn[best]) best = i;
        const sumW = rem.reduce((x, i) => x + wn[i], 0);
        if (p[best] / wn[best] <= alpha / sumW + 1e-15) { rej.add(best); rem = rem.filter(i => i !== best); } else break;
      }
      if (app.size !== rej.size || [...rej].some(i => !app.has(i))) return `mismatch at case ${t}: w = (${w.join(', ')}), p = (${p.join(', ')})`;
    }
    return true;
  });
  check('Guilbaud and Karlsson (2011) Example 2, p. 688: the closure weights of Bretz et al. (2009) Fig. 14 left equal those of the default graph with the sequences 123456 and 456123 at 1/2 each, for all 63 intersections (the paper\'s rule (i) to (iii), p. 689)', () => {
    const L = ['H11', 'H12', 'H13', 'H21', 'H22', 'H23'];
    const G = mk(['1/2', '0', '0', '1/2', '0', '0'], [['0', '1', '0', '0', '0', '0'], ['0', '0', '1', '0', '0', '0'], ['0', '0', '0', '1', '0', '0'], ['0', '0', '0', '0', '1', '0'], ['0', '0', '0', '0', '0', '1'], ['1', '0', '0', '0', '0', '0']], L, 0.05);
    const seqs = [[0, 1, 2, 3, 4, 5], [3, 4, 5, 0, 1, 2]], half = Q.parse('1/2');
    for (let mask = 1; mask < 64; mask++) {
      let st = stateFromGraph(G);
      for (let i = 0; i < 6; i++) if (!(mask & (1 << i))) st = rejectNode(st, G.nodes[i].id);
      const want = Array(6).fill(Q.ZERO);
      for (const sq of seqs) { const red = sq.filter(i => mask & (1 << i)); want[red[0]] = Q.add(want[red[0]], half); }
      for (let i = 0; i < 6; i++) if ((mask & (1 << i)) && !Q.eq(st.w.get(G.nodes[i].id), want[i])) return `intersection ${mask}: ${L[i]} ${Q.exact(st.w.get(G.nodes[i].id))} versus ${Q.exact(want[i])}`;
    }
    return true;
  });

  /* Batch 2: closed tests */
  check('Lu (2016) section 2, p. 4042: simple successive I, alpha 0.025, p = (0.01, 0.005, 0.015, 0.022), families {H1, H2} and {H3, H4}: Simes within groups and the full weighted Simes test both give adjusted p = (0.02, 0.01, 0.022, 0.022), closed Bonferroni (0.02, 0.01, 0.03, 0.03), and the 15 intersection p-values in the order of Bretz et al. (2011) Table 1 are 0.01, 0.01, 0.01, 0.01, 0.02, 0.01, 0.02, 0.01, 0.01, 0.01, 0.005, 0.005, 0.022, 0.015, 0.022', () => {
    const G = load(templateJSON('successiveI')), p = [0.01, 0.005, 0.015, 0.022], groups = [[0, 1], [2, 3]];
    const rg = closedAdj(G, p, 0.025, 'simes-groups', { groups }), rs = closedAdj(G, p, 0.025, 'simes'), rb = closedAdj(G, p, 0.025, 'bonferroni');
    if (!near(rg.adj, [0.02, 0.01, 0.022, 0.022], 1e-9)) return 'Simes within groups ' + f5(rg.adj);
    if (!near(rs.adj, [0.02, 0.01, 0.022, 0.022], 1e-9)) return 'Simes ' + f5(rs.adj);
    if (!near(rb.adj, [0.02, 0.01, 0.03, 0.03], 1e-9)) return 'Bonferroni ' + f5(rb.adj);
    const masks = [15, 7, 11, 3, 13, 5, 9, 1, 14, 6, 10, 2, 12, 4, 8], want = [0.01, 0.01, 0.01, 0.01, 0.02, 0.01, 0.02, 0.01, 0.01, 0.01, 0.005, 0.005, 0.022, 0.015, 0.022];
    const got = masks.map(mk => rg.subsets.find(s => s.mask === mk).adjP);
    return near(got, want, 1e-9) || 'intersections ' + f5(got);
  });
  check('Lu (2016) graph, a case that separates the two Simes rules: p = (0.012, 0.010, 0.001, 0.001), alpha 0.015, families {H1, H2} and {H3, H4}: Simes within groups (the gMCP simes.on.subsets.test rule used here) gives adjusted p = 0.02 for all four and rejects none; the full weighted Simes test gives 0.012 for all four; closed Bonferroni 0.02. The Bretz et al. (2011) eq. 8 mixture used by graphicalMCP would give 0.012 for all four', () => {
    const G = load(templateJSON('successiveI')), p = [0.012, 0.010, 0.001, 0.001], groups = [[0, 1], [2, 3]];
    const rg = closedAdj(G, p, 0.015, 'simes-groups', { groups }), rs = closedAdj(G, p, 0.015, 'simes'), rb = closedAdj(G, p, 0.015, 'bonferroni');
    if (!near(rg.adj, [0.02, 0.02, 0.02, 0.02], 1e-9) || rg.rejected.some(Boolean)) return 'Simes within groups ' + f5(rg.adj) + ' rejected ' + rg.rejected.join();
    if (!near(rs.adj, [0.012, 0.012, 0.012, 0.012], 1e-9)) return 'Simes ' + f5(rs.adj);
    return near(rb.adj, [0.02, 0.02, 0.02, 0.02], 1e-9) || 'Bonferroni ' + f5(rb.adj);
  });
  /* 1.7.0: Simes within groups, Bonferroni between (Bretz et al., 2011, eq. 8; Lu, 2016) */
  check('Bretz et al. (2011), eq. 8, p. 907, and Lu (2016), eqs. 2 and 3, p. 4042 (1.7.0): Simes within groups, Bonferroni between, on simple successive I (Bretz et al., 2011, Example 1 and Table 1, pp. 897-898), alpha 0.025, p = (0.01, 0.005, 0.015, 0.022), groups {H1, H2} and {H3, H4}: the 15 intersection p-values in the order of Table 1 are 0.01, 0.01, 0.01, 0.01, 0.02, 0.01, 0.02, 0.01, 0.01, 0.01, 0.005, 0.005, 0.022, 0.015 and 0.022, and the adjusted p-values 0.02, 0.01, 0.022 and 0.022, as Lu prints', () => {
    const G = load(templateJSON('successiveI')), p = [0.01, 0.005, 0.015, 0.022];
    const r = closedAdj(G, p, 0.025, 'simes-mixture', { groups: [[0, 1], [2, 3]] });
    if (!near(r.adj, [0.02, 0.01, 0.022, 0.022], 1e-9)) return 'adjusted ' + f5(r.adj);
    const masks = [15, 7, 11, 3, 13, 5, 9, 1, 14, 6, 10, 2, 12, 4, 8], want = [0.01, 0.01, 0.01, 0.01, 0.02, 0.01, 0.02, 0.01, 0.01, 0.01, 0.005, 0.005, 0.022, 0.015, 0.022];
    const got = masks.map(mk => r.subsets.find(x => x.mask === mk).adjP);
    return near(got, want, 1e-9) || 'intersections ' + f5(got);
  });
  check('Simes within groups, Bonferroni between (1.7.0), on the case that separates it from Simes within groups: simple successive I, p = (0.012, 0.010, 0.001, 0.001), alpha 0.015, groups {H1, H2} and {H3, H4}: adjusted p = 0.012 for all four and all four rejected, as graphicalMCP 0.3.0 gives with test_groups and test_types "simes"; Simes within groups (the gMCP rule) rejects none', () => {
    const G = load(templateJSON('successiveI')), p = [0.012, 0.010, 0.001, 0.001], groups = [[0, 1], [2, 3]];
    const r = closedAdj(G, p, 0.015, 'simes-mixture', { groups }), rg = closedAdj(G, p, 0.015, 'simes-groups', { groups });
    if (!near(r.adj, [0.012, 0.012, 0.012, 0.012], 1e-9) || !r.rejected.every(Boolean)) return 'eq. 8 ' + f5(r.adj) + ' rejected ' + r.rejected.join();
    return rg.rejected.every(x => !x) || 'Simes within groups rejected ' + rg.rejected.join();
  });
  check('Simes within groups, Bonferroni between (1.7.0 review), a case that separates all four tests: Holm for four, alpha 0.025, groups {H1, H2} and {H3, H4}, p = (0.0154, 0.0307, 0.0092, 0.0083): the new test rejects H4 only, adjusted p = (0.0307, 0.0307, 0.0276, 0.0249); weighted Simes rejects H3 and H4, (0.0307, 0.0307, 0.0231, 0.0231); Simes within groups and Bonferroni reject none, 0.0332 each. graphicalMCP 0.3.0 gives the same with test_groups', () => {
    const G = load(generatedTemplate('holm', 4)), p = [0.0154, 0.0307, 0.0092, 0.0083], groups = [[0, 1], [2, 3]];
    const x = closedAdj(G, p, 0.025, 'simes-mixture', { groups }), sm = closedAdj(G, p, 0.025, 'simes'), gr = closedAdj(G, p, 0.025, 'simes-groups', { groups }), bo = closedAdj(G, p, 0.025, 'bonferroni');
    if (!near(x.adj, [0.0307, 0.0307, 0.0276, 0.0249], 1e-12) || x.rejected.join() !== 'false,false,false,true') return 'new test ' + f5(x.adj) + ' ' + x.rejected.join();
    if (!near(sm.adj, [0.0307, 0.0307, 0.0231, 0.0231], 1e-12) || sm.rejected.join() !== 'false,false,true,true') return 'weighted Simes ' + f5(sm.adj);
    for (const [name, r] of [['Simes within groups', gr], ['Bonferroni', bo]]) if (!near(r.adj, [0.0332, 0.0332, 0.0332, 0.0332], 1e-12) || r.rejected.some(Boolean)) return name + ' ' + f5(r.adj);
    return true;
  });
  check('Simes within groups, Bonferroni between (1.7.0), on 100 random graphs of 2 to 6 hypotheses with random groups and p-values (seed 20261216): for every intersection, weighted Simes <= this test <= Simes within groups <= Bonferroni; with one group holding every hypothesis it equals the weighted Simes test, and with no groups the closed Bonferroni test', () => {
    const rnd = mulberry32(20261216);
    for (let t = 0; t < 100; t++) {
      const m = 2 + Math.floor(rnd() * 5), wi = Array.from({ length: m }, () => Math.floor(rnd() * 5)), sw = wi.reduce((a, b) => a + b, 0);
      if (!sw) wi[0] = 1;
      const o = { format: 'multiplicity-graph', alpha: 0.025, nodes: wi.map((v, i) => ({ id: String(i), label: 'H' + (i + 1), weight: `${v}/${sw || 1}`, x: i * 60, y: 0, p: '' })), edges: [] };
      for (let i = 0; i < m; i++) {
        const row = Array.from({ length: m }, (_, j) => (j === i ? 0 : Math.floor(rnd() * 4))), rs = row.reduce((a, b) => a + b, 0);
        row.forEach((v, j) => { if (v) o.edges.push({ from: String(i), to: String(j), weight: `${v}/${rs}` }); });
      }
      const G = load(o), p = Array.from({ length: m }, () => Math.round(rnd() * 500) / 10000);
      const lab = Array.from({ length: m }, () => Math.floor(rnd() * 4)), groups = [1, 2, 3].map(g => lab.map((l, i) => (l === g ? i : -1)).filter(i => i >= 0)).filter(a => a.length);
      const x = closedAdj(G, p, 0.025, 'simes-mixture', { groups }), sm = closedAdj(G, p, 0.025, 'simes'), gr = closedAdj(G, p, 0.025, 'simes-groups', { groups }), bo = closedAdj(G, p, 0.025, 'bonferroni');
      for (let k = 0; k < x.subsets.length; k++) {
        const a = sm.subsets[k].adjP, b = x.subsets[k].adjP, c = gr.subsets[k].adjP, d = bo.subsets[k].adjP;
        if (!(a <= b + 1e-12 && b <= c + 1e-12 && c <= d + 1e-12)) return `graph ${t}, intersection ${x.subsets[k].mask}: ${a}, ${b}, ${c}, ${d}`;
      }
      const one = closedAdj(G, p, 0.025, 'simes-mixture', { groups: [Array.from({ length: m }, (_, i) => i)] }), none = closedAdj(G, p, 0.025, 'simes-mixture', { groups: [] });
      if (!near(one.adj, sm.adj, 1e-12)) return `graph ${t}: one group ${f5(one.adj)} versus Simes ${f5(sm.adj)}`;
      if (!near(none.adj, bo.adj, 1e-12)) return `graph ${t}: no groups ${f5(none.adj)} versus Bonferroni ${f5(bo.adj)}`;
    }
    return true;
  });
  check('Simes within groups, Bonferroni between (1.7.0), the exports, on simple successive I with H1 and H2 in group A, H3 in group B and H4 in no group, p = (0.01, 0.005, 0.015, 0.022): the graphicalMCP code calls graph_test_closure() with test_groups list(c(1, 2), c(3), c(4)) and test_types "simes", "simes", "bonferroni", with a comment and without the Simes within groups NOTE; the gMCP code has no test call and points to the graphicalMCP code; the SAP text describes eq. 8 and cites Lu (2016); a saved file and a share link keep the test; Simes within groups keeps its NOTE and its gMCP call; for an entangled graph the gMCP code has no test call and the graphicalMCP code names the test', () => {
    const G = load(templateJSON('successiveI'));
    G.nodes.forEach((n, i) => { n.group = ['A', 'A', 'B', ''][i]; n.p = ['0.01', '0.005', '0.015', '0.022'][i]; });
    G.test = { type: 'simes-mixture', upscale: false, corr: {} };
    const pv = pVector(G), r = exportGraphicalMCP(G), gm = exportGMCP(G);
    const call = `graph_test_closure(graph, p = ${pv}, alpha = 0.025,\n  test_groups = list(c(1, 2), c(3), c(4)), test_types = c("simes", "simes", "bonferroni"))\n`;
    if (!r.includes('# Simes within groups, Bonferroni between (Bretz et al. 2011, eq. 8; Lu 2016): the weighted Simes test\n' + '# within each test group, with the groups combined by Bonferroni. A hypothesis with no group is tested\n# by Bonferroni.\n' + call)) return 'graphicalMCP:\n' + r;
    if (r.includes('# NOTE: graphicalMCP applies')) return 'graphicalMCP code has the Simes within groups NOTE';
    if (!gm.includes('# No test call: gMCP 0.8-17 has no test for "Simes within groups, Bonferroni between"') || /gMCP\.extended\(|gMCP\(graph, pvalues/.test(gm)) return 'gMCP:\n' + gm;
    const sap = sapText(G), para = sap.paragraphs.join('\n');
    for (const w of ['with weighted Simes tests within groups of hypotheses, combined between groups by the Bonferroni inequality (Bretz et al., 2011, eq. 8; Lu, 2016)', 'The procedure assumes positively dependent test statistics within each group;', 'a Bonferroni mixture of weighted Simes tests (Bretz et al., 2011, section 3.3, eq. 8; Lu, 2016, section 2)', '(groups: A; B); a hypothesis that belongs to no group forms a group of its own.', 'H_J is tested at level α times the sum of its weights.', 'The adjusted p-values are computed as in Lu (2016, eqs. 2 and 3). The test needs no assumption about the dependence between groups.', 'when the test statistics within each group are positively regression dependent'])
      if (!para.includes(w)) return 'SAP text lacks: ' + w;
    if (!sap.refs.includes(SAP_REF.lu2016) || !sap.refs.includes(SAP_REF.bretz2011)) return 'SAP references: ' + sap.refs.join(' | ');
    if (/simes\.on\.subsets\.test|more conservative than the Bonferroni mixture/.test(para)) return 'SAP text describes the gMCP rule';
    if (!plainGraphText(G, id => id).some(x => x.includes('The questions in each group are checked with a Simes test') && x.includes('within each group not being negatively related'))) return 'plain-language text: ' + plainGraphText(G, id => id).join(' | ');
    const G0 = load(templateJSON('successiveI')); G0.nodes.forEach(n => { n.group = ''; }); G0.test = { type: 'simes-mixture', upscale: true, corr: {} };
    const p0 = sapText(G0).paragraphs.join('\n');
    if (!p0.includes('[no groups are defined]') || !p0.includes('with rescaled weights H_J is tested at level α')) return 'SAP text with no groups and upscale';
    if (deserializeGraph(JSON.parse(JSON.stringify(serializeGraph(G))), false, 1).G.test.type !== 'simes-mixture') return 'a saved file loses the test';
    if (deserializeGraph(decodeShare(encodeShare(G)), false, 1).G.test.type !== 'simes-mixture') return 'a share link loses the test';
    G.test.type = 'simes-groups';
    if (!exportGraphicalMCP(G).includes('# NOTE: graphicalMCP applies the weighted Simes test within each test group') || !exportGMCP(G).includes('test = simes.on.subsets.test,')) return 'Simes within groups exports changed';
    const E = deserializeGraph(entangledTemplateJSON('maurerFig2'), false, 1).G;
    E.nodes.forEach((n, i) => { n.p = String(0.001 * (i + 1)); });
    E.test = { type: 'simes-mixture', upscale: false, corr: {} };
    if (!exportGMCP(E).includes('# No test call: gMCP 0.8-17 has no Simes within groups, Bonferroni between test (Lu 2016, p. 4041), and it\n# tests an entangled graph with Bonferroni only.')) return 'entangled gMCP:\n' + exportGMCP(E);
    if (!exportGraphicalMCP(E).includes("# The Sketchpad's test type here is Simes within groups, Bonferroni between: replace")) return 'entangled graphicalMCP:\n' + exportGraphicalMCP(E);
    return true;
  });
  check('Kundu et al. (2026) chapter 7, Tables 2 and 3, pp. 245-246: Holm(3), alpha 0.025, p = (0.0019, 0.0564, 0.0024): Simes intersection p-values p123 = 0.0036, p12 = 0.0038, p13 = 0.0024, p23 = 0.0048 and adjusted p = (0.0038, 0.0564, 0.0048); Bonferroni p123 = 0.0057, p12 = 0.0038, p13 = 0.0038, p23 = 0.0048 and adjusted p = (0.0057, 0.0564, 0.0057)', () => {
    const G = load(generatedTemplate('holm', 3)), p = [0.0019, 0.0564, 0.0024];
    const rs = closedAdj(G, p, 0.025, 'simes'), rb = closedAdj(G, p, 0.025, 'bonferroni');
    const inter = r => [7, 3, 5, 6].map(mk => r.subsets.find(s => s.mask === mk).adjP);
    if (!near(inter(rs), [0.0036, 0.0038, 0.0024, 0.0048], 1e-9)) return 'Simes intersections ' + f5(inter(rs));
    if (!near(rs.adj, [0.0038, 0.0564, 0.0048], 1e-9)) return 'Simes adjusted ' + f5(rs.adj);
    if (!near(inter(rb), [0.0057, 0.0038, 0.0038, 0.0048], 1e-9)) return 'Bonferroni intersections ' + f5(inter(rb));
    return near(rb.adj, [0.0057, 0.0564, 0.0057], 1e-9) || 'Bonferroni adjusted ' + f5(rb.adj);
  });
  check('Hommel (1988) section 4, p. 385: Holm(10), alpha 0.05, the ten ordered p-values (0.0021, 0.0074, 0.0093, 0.0106, 0.0121, 0.0218, 0.0238, 0.0352, 0.0466, 0.0605): the Simes closure (Hommel procedure) rejects exactly H1, H2, H3 with adjusted p = (0.021, 0.0444, 0.0476, 0.053, 0.05825, then 0.0605); the Bonferroni closure (Holm) rejects H1 only; the m = 10 closure runs in under a second', () => {
    const G = load(generatedTemplate('holm', 10)), p = [0.0021, 0.0074, 0.0093, 0.0106, 0.0121, 0.0218, 0.0238, 0.0352, 0.0466, 0.0605];
    const t0 = performance.now(), rs = closedAdj(G, p, 0.05, 'simes'), ms = performance.now() - t0;
    if (rs.rejected.join() !== 'true,true,true,false,false,false,false,false,false,false') return 'Simes rejected ' + rs.rejected.join();
    if (!near(rs.adj, [0.021, 0.0444, 0.0476, 0.053, 0.05825, 0.0605, 0.0605, 0.0605, 0.0605, 0.0605], 5e-4)) return 'Simes adjusted ' + f5(rs.adj);
    const rb = closedAdj(G, p, 0.05, 'bonferroni');
    if (rb.rejected.join() !== 'true,false,false,false,false,false,false,false,false,false') return 'Bonferroni rejected ' + rb.rejected.join();
    return ms < 1000 || `closure took ${ms.toFixed(0)} ms`;
  });
  check('Meijer, Krebs and Goeman (2019) Fig. 1, p. 76: Holm(7), p = (0, 0.01, 0.08, 0.1, 0.5, 0.7, 0.9): Simes closure adjusted p = (0, 0.06, 0.32, 0.4, 0.9, 0.9, 0.9); p. 75: Holm(4), alpha 0.05, p = (0.02, 0.02, 0.03, 0.9): rejects H1 and H2 with adjusted p = (0.045, 0.045, 0.06, 0.9)', () => {
    const r7 = closedAdj(load(generatedTemplate('holm', 7)), [0, 0.01, 0.08, 0.1, 0.5, 0.7, 0.9], 0.05, 'simes');
    if (!near(r7.adj, [0, 0.06, 0.32, 0.4, 0.9, 0.9, 0.9], 1e-9)) return 'm = 7 adjusted ' + f5(r7.adj);
    const r4 = closedAdj(load(generatedTemplate('holm', 4)), [0.02, 0.02, 0.03, 0.9], 0.05, 'simes');
    if (r4.rejected.join() !== 'true,true,false,false') return 'm = 4 rejected ' + r4.rejected.join();
    return near(r4.adj, [0.045, 0.045, 0.06, 0.9], 1e-9) || 'm = 4 adjusted ' + f5(r4.adj);
  });
  check('Tamhane and Gou (2018) section 5.3, p. 21: truncated Holm with gamma 1/2, alpha 0.05, p = (0.031, 0.013, 0.039, 0.027): the step-through rejects H2 then H1 and leaves H3 and H4 at 0.025 each; Simes within groups with the secondary family {H3, H4} rejects all four, adjusted p = (0.041333, 0.026, 0.041333, 0.041333); with gamma 0 the step-through rejects H2 only and the secondary family is not rejected', () => {
    const o = truncatedHolmTemplate(); o.vars = { 'γ': '1/2' }; o.alpha = 0.05;
    const G = load(o), p = [0.031, 0.013, 0.039, 0.027];
    const r = runProcedure(stateFromGraph(G), pOfG(G, p), 0.05);
    const od = r.order.map(id => G.nodes.find(n => n.id === id).label).join(','); if (od !== 'H2,H1') return 'order ' + od;
    const fin = [wOf(G, r.final, 'H3'), wOf(G, r.final, 'H4')].join(' '); if (fin !== '1/2 1/2') return 'final weights ' + fin;
    const rg = closedAdj(G, p, 0.05, 'simes-groups', { groups: [[2, 3]] });
    if (!rg.rejected.every(Boolean)) return 'gamma 1/2 rejected ' + rg.rejected.join();
    if (!near(rg.adj, [0.041333, 0.026, 0.041333, 0.041333], 1e-6)) return 'adjusted ' + f5(rg.adj);
    const o0 = truncatedHolmTemplate(); o0.vars = { 'γ': '0' }; o0.alpha = 0.05;
    const G0 = load(o0), od0 = order(G0, p, 0.05); if (od0 !== 'H2') return 'gamma 0 order ' + od0;
    const rg0 = closedAdj(G0, p, 0.05, 'simes-groups', { groups: [[2, 3]] });
    return (!rg0.rejected[2] && !rg0.rejected[3]) || 'gamma 0 rejected ' + rg0.rejected.join();
  });
  check('Xi and Bretz (2019) Fig. 6A and 6B, p. 5277, with the section 5.2 p-values, p. 5278, alpha 0.025. Fig. 6B (six hypotheses, ε = 1/1000), p = (0.01, 0.02, 0.002, 0.01, 0.02, 0.03), Simes within the families {H31, H32} and {H41, H42}: rejects H1 and H31 only, adjusted p = (0.02, 0.026667, 0.02, 0.026667, 0.03, 0.03); the intersection {H2, H31, H32, H41, H42} has weights (3/4, 1/8, 1/8, 0, 0). Fig. 6A (two doses, two endpoints), p = (0.01, 0.02, 0.01, 0.02): rejects H1 only, leaving H2 at 0.01875 and H3 at 0.00625', () => {
    const L = ['H1', 'H2', 'H31', 'H32', 'H41', 'H42'];
    const G = mk(['1/2', '1/2', '0', '0', '0', '0'], [['0', '1/2', '1/4', '1/4', '0', '0'], ['1/2', '0', '0', '0', '1/4', '1/4'], ['0', '0', '0', '1', '0', '0'], ['0', 'ε', '1-ε', '0', '0', '0'], ['ε', '0', '0', '0', '0', '1-ε'], ['0', '0', '0', '0', '1', '0']], L);
    const p = [0.01, 0.02, 0.002, 0.01, 0.02, 0.03];
    const rg = closedAdj(G, p, 0.025, 'simes-groups', { groups: [[2, 3], [4, 5]] });
    if (rg.rejected.join() !== 'true,false,true,false,false,false') return 'rejected ' + rg.rejected.join();
    if (!near(rg.adj, [0.02, 0.026667, 0.02, 0.026667, 0.03, 0.03], 1e-6)) return 'adjusted ' + f5(rg.adj);
    const s1 = after(G, ['H1']), got = ['H2', 'H31', 'H32', 'H41', 'H42'].map(l => wOf(G, s1, l)).join(' ');
    if (got !== '3/4 1/8 1/8 0 0') return 'weights after H1: ' + got;
    const A = load(templateJSON('bretz')), rA = runProcedure(stateFromGraph(A), pOfG(A, [0.01, 0.02, 0.01, 0.02]), 0.025);
    const oA = labels(A, rA.order); if (oA !== 'H1') return 'Fig. 6A rejected ' + oA;
    const fA = [wOf(A, rA.final, 'H2'), wOf(A, rA.final, 'H3'), wOf(A, rA.final, 'H4')].join(' ');
    return fA === '3/4 1/4 0' || 'Fig. 6A final weights ' + fA;
  });

  /* Batch 3: parametric test and the multivariate normal routine */
  check('Millen and Dmitrienko (2011) pp. 21-22, Table 3: cyclical chain (Holm(3) with transitions 1/2), rho 0.5 for every pair, alpha 0.025, parametric test: the levels c w alpha are 0.009413 for the full intersection, 0.013479 for each pair and 0.025 for a single hypothesis (within 0.00005; Monte Carlo); p = (0.0093, 0.5, 0.5) rejects H1, (0.0095, 0.5, 0.5) rejects none, (0.001, 0.0134, 0.5) rejects H1 and H2, (0.001, 0.0136, 0.5) rejects H1 only', () => {
    const G = load(generatedTemplate('holm', 3)), corr = [[1, 0.5, 0.5], [0.5, 1, 0.5], [0.5, 0.5, 1]];
    const cr = closedTestCritical(floatGraph(G), 0.025, 'parametric', { upscale: false, corrAt: (i, j) => corr[i][j], rand: mulberry32(2011), cache: new Map() });
    const lvl = mask => { const e = cr.crit[mask], b = e.blocks[0]; return b.c * e.w[0] * 0.025; };
    const got = [lvl(7), lvl(3), lvl(5), lvl(6), lvl(1)];
    if (!near(got, [0.009413, 0.013479, 0.013479, 0.013479, 0.025], 5e-5)) return 'levels ' + got.map(x => x.toFixed(6)).join(' ');
    const want = [[[0.0093, 0.5, 0.5], 'true,false,false'], [[0.0095, 0.5, 0.5], 'false,false,false'], [[0.001, 0.0134, 0.5], 'true,true,false'], [[0.001, 0.0136, 0.5], 'true,false,false']];
    for (const [p, rj] of want) { const r = closedAdj(G, p, 0.025, 'parametric', { corr }); if (r.rejected.join() !== rj) return `p = (${p.join(', ')}) rejected ${r.rejected.join()}`; }
    return true;
  });
  check('Zhao, Dmitrienko and Tamura (2010) p. 74, Fig. 1 and Table 1, p. 75: H0 (full population) and H+ (subgroup), weights 1/2, transitions 1 both ways, rho 0.5, alpha 0.025, parametric test: the intersection level is 0.013479 (within 0.00005); p = (0.02, 0.01) rejects both, (0.03, 0.01) rejects H+ only, (0.02, 0.02) rejects neither, (0.0134, 0.5) rejects H0 and (0.0136, 0.5) neither', () => {
    const G = mk(['1/2', '1/2'], [['0', '1'], ['1', '0']], ['H0', 'H+']), corr = [[1, 0.5], [0.5, 1]];
    const cr = closedTestCritical(floatGraph(G), 0.025, 'parametric', { upscale: false, corrAt: (i, j) => corr[i][j], rand: mulberry32(2011), cache: new Map() });
    const e = cr.crit[3], lvl = e.blocks[0].c * e.w[0] * 0.025;
    if (Math.abs(lvl - 0.013479) > 5e-5) return 'intersection level ' + lvl.toFixed(6);
    const want = [[[0.02, 0.01], 'true,true'], [[0.03, 0.01], 'false,true'], [[0.02, 0.02], 'false,false'], [[0.0134, 0.5], 'true,false'], [[0.0136, 0.5], 'false,false']];
    for (const [p, rj] of want) { const r = closedAdj(G, p, 0.025, 'parametric', { corr }); if (r.rejected.join() !== rj) return `p = (${p.join(', ')}) rejected ${r.rejected.join()}`; }
    return true;
  });
  check('Slepian (1962) eqs (6) and (7), p. 467: orthant probabilities from the lattice rule (512 points, 12 shifts): P(Z1 < 0, Z2 < 0) = 1/3 and P(Z1 < 0, Z2 < 0, Z3 < 0) = 1/4 at rho 0.5, each within 3 standard errors; at rho 0 the rule gives 1/4 and 1/8 within 1e-6', () => {
    const cs = (m, rho) => { const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : rho; return cholesky(R, m); };
    const bad = [];
    for (const [m, rho, want, tolFixed] of [[2, 0.5, 1 / 3, 0], [3, 0.5, 1 / 4, 0], [2, 0, 1 / 4, 1e-6], [3, 0, 1 / 8, 1e-6]]) {
      const r = mvnLowerSE(new Array(m).fill(0), cs(m, rho), m, mulberry32(2011), 512, 12);
      const tol = tolFixed || Math.max(3 * r.se, 1e-6);
      if (Math.abs(r.p - want) > tol) bad.push(`m = ${m}, rho ${rho}: ${r.p.toFixed(7)} (se ${r.se.toExponential(1)}) versus ${want.toFixed(7)}`);
    }
    return !bad.length || bad.join('; ');
  });
  /* 1.4.0: exact multivariate normal routines (reference values from mvtnorm 1.x: TVPACK with abseps 1e-14 for two and
     three statistics, Miwa with 4096 steps for four; the singular value from an exact one-dimensional integral) */
  check('Bivariate normal (Genz, 2004, BVND): P(Z1 < b1, Z2 < b2) for ten (b1, b2, rho), rho from -0.999 to 0.999, within 1e-7 of mvtnorm (TVPACK); rho = 1 and -1 give Phi(min(b1, b2)) and Phi(b1) + Phi(b2) - 1 exactly', () => {
    const cases = [[1.96, 1.96, 0.5, 0.954625949406414], [2.24, -0.5, 0.95, 0.308537538725987], [-1, 1, -0.95, 0.030525233099347], [0.3, 2.1, -0.3, 0.602537170900885], [1.5, 1.5, 0.999, 0.930882284854364],
      [2, 2.5, -0.999, 0.971040202726045], [0, 0, 0.5, 1 / 3], [3, -3, 0.8, 0.001349898031630], [1.2, 0.4, 0.93, 0.654787862409304], [2.5, 1, -0.6, 0.835138007971852]];
    for (const [b1, b2, r, want] of cases) { const got = bvnLower(b1, b2, r); if (!(Math.abs(got - want) < 1e-7)) return `(${b1}, ${b2}, ${r}): ${got} versus ${want}`; }
    const Phi = x => pnormUpper(-x);
    if (Math.abs(bvnLower(1.2, 0.7, 1) - Phi(0.7)) > 1e-15 || Math.abs(bvnLower(1.2, 0.7, -1) - (Phi(1.2) + Phi(0.7) - 1)) > 1e-15) return 'rho = 1 or -1';
    return true;
  });
  check('Recursive conditioning (Genz and Bretz, 2009, section 2.1.2): P(Z < b) for two trivariate and one four-variate case within 1e-7 of mvtnorm (TVPACK, Miwa); a singular full population, subgroup and complement (Thomas et al., 2020, p. 58: corr sqrt(1/2), sqrt(1/2), 0) gives 0.952820218 at b = z(0.98) for all three, the exact integral', () => {
    const R3 = [[1, .8, .6], [.8, 1, .7], [.6, .7, 1]], R3b = [[1, -.5, .3], [-.5, 1, .2], [.3, .2, 1]], R4 = [[1, .25, .31, .24], [.25, 1, .42, .43], [.31, .42, 1, .67], [.24, .43, .67, 1]];
    for (const [b, R, want] of [[[2, 2.2, 1.8], R3, 0.944837842454616], [[1.5, 2, 2.5], R3b, 0.906235464865990], [[2.4, 2.2, 2, 1.9], R4, 0.939546731148063]]) {
      const got = mvnCondLower(b, R); if (!(Math.abs(got - want) < 1e-7)) return `${b.join(', ')}: ${got} versus ${want}`;
    }
    const h = Math.SQRT1_2, z = qnorm(0.98), Rs = [[1, h, h], [h, 1, 0], [h, 0, 1]];
    const got = mvnCondLower([z, z, z], Rs);
    if (!(Math.abs(got - 0.952820217599207) < 1e-7)) return 'singular F, S, C: ' + got;
    return true;
  });
  check('Parametric constant (1.4.0): exact for two statistics with weights 0.2 and 0.8 at rho sqrt(0.5) and sqrt(0.75), the worst cases of the 27 October methods check (Ondra et al., 2016, PLoS ONE, eq. 1, p. 3), and for three with weights 0.1, 0.1, 0.8 at rho 0.9 (2.6% out in 1.3.7): c = 1.1120821, 1.1909560 and 1.2332754 within 0.01% (mvtnorm), the same for any seed', () => {
    const ch = (m, r) => { const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : r; return cholesky(R, m); };
    for (const [w, r, want] of [[[0.2, 0.8], Math.SQRT1_2, 1.1120820789], [[0.2, 0.8], Math.sqrt(0.75), 1.1909559806], [[0.1, 0.1, 0.8], 0.9, 1.2332753933]]) {
      for (const seed of [2011, 7]) {
        const c = paramConstant(w.map((_, i) => i), w, 0.025, 0.025, ch(w.length, r), mulberry32(seed));
        if (!(Math.abs(c / want - 1) < 1e-4)) return `weights ${w.join(', ')}, rho ${r.toFixed(4)}, seed ${seed}: ${c} versus ${want}`;
      }
    }
    return true;
  });
  check('Singular correlation (1.4.0; Thomas et al., 2020, p. 58): a full population F, a subgroup S and its complement C with gamma 1/2 (corr(F, S) = corr(F, C) = sqrt(1/2), corr(S, C) = 0) is accepted as singular, a pair at 1 and a matrix that is not positive semi-definite are still refused; Holm(3), alpha 0.05, p = (0.02, 0.03, 0.4): global adjusted p 0.04718 (exact 0.047179782), H1 rejected, H2 adjusted p 0.05910 (mvtnorm); the same with correlations rounded to six decimals, in all six orders, within 1e-5; two nearly singular blocks give the same adjusted p in every order, within 1e-8 of mvtnorm (TVPACK)', () => {
    const h = Math.SQRT1_2, R = [[1, h, h], [h, 1, 0], [h, 0, 1]], corrAt = (i, j) => R[i][j];
    const L = cholesky(Float64Array.from(R.flat()), 3, true);
    if (!L || !cholSingular(L, 3) || cholesky(Float64Array.from(R.flat()), 3)) return 'factor: singular not recognised';
    if (corrConflict([0, 1, 2], corrAt) || (corrSingular([0, 1, 2], corrAt) || []).join() !== '0,1,2') return 'conflict or singular check';
    if ((corrConflict([0, 1], () => 1) || []).join() !== '0,1') return 'a pair at 1 must still be refused';
    if (!corrConflict([0, 1, 2], (i, j) => (i + j === 3 ? -0.9 : 0.9))) return 'a matrix that is not positive semi-definite must be refused';
    const G = load(generatedTemplate('holm', 3));
    const r = closedTest(floatGraph(G), [0.02, 0.03, 0.4], 0.05, 'parametric', { upscale: false, corrAt, rand: mulberry32(2011), cache: new Map() });
    if (!(Math.abs(r.adj[0] - 0.047179782401) < 1e-7) || !r.rejected[0] || r.rejected[1] || r.rejected[2]) return 'closed test: ' + r.adj.join(', ');
    if (!(Math.abs(r.adj[1] - 0.0591) < 2e-5)) return 'H2 adjusted p ' + r.adj[1];
    /* the same correlations rounded to six decimals (0.707107), in every order of the three statistics: accepted as
       singular, with the global adjusted p within 1e-5 of the exact value */
    const perm3 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const pm of perm3) {
      const inv = [0, 1, 2].map(i => pm.indexOf(i)), Rr = (i, j) => { const x = R[pm[i]][pm[j]]; return i === j ? 1 : Math.round(x * 1e6) / 1e6; };
      if (corrConflict([0, 1, 2], Rr) || !corrSingular([0, 1, 2], Rr)) return 'six decimals, order ' + pm.join('') + ': not accepted as singular';
      const rr = closedTest(floatGraph(G), inv.map(i => [0.02, 0.03, 0.4][i]).map((_, k) => [0.02, 0.03, 0.4][pm[k]]), 0.05, 'parametric', { upscale: false, corrAt: Rr, rand: mulberry32(2011), cache: new Map() });
      if (!(Math.abs(rr.adj[inv[0]] - 0.047179782401) < 1e-5)) return 'six decimals, order ' + pm.join('') + ': ' + rr.adj.join(', ');
    }
    /* nearly singular blocks (independent review, 29 October): the same answer in every order, to 1e-8 of mvtnorm's
       TVPACK. (a) prevalence 0.248 rounded to six decimals, corr(F, S) = 0.497996, corr(F, C) = 0.867179,
       p = (0.0101, 0.012, 0.0105), alpha 0.025: 0.0241573267 for all three. (b) two statistics correlated 0.9999995,
       each 0.5 with a third, p = (0.01, 0.01, 0.2): 0.0187157554 for the pair */
    const h3 = floatGraph(load(generatedTemplate('holm', 3)));
    const near = [[[[1, 0.497996, 0.867179], [0.497996, 1, 0], [0.867179, 0, 1]], [0.0101, 0.012, 0.0105], [0.0241573267, 0.0241573267, 0.0241573267]],
      [[[1, 0.9999995, 0.5], [0.9999995, 1, 0.5], [0.5, 0.5, 1]], [0.01, 0.01, 0.2], [0.0187157554, 0.0187157554, 0.2]]];
    for (const [Rn, pn, want] of near) for (const pm of perm3) {
      const rr = closedTest(h3, pm.map(i => pn[i]), 0.025, 'parametric', { upscale: false, corrAt: (i, j) => Rn[pm[i]][pm[j]], rand: mulberry32(2011), cache: new Map() });
      if (!pm.every((i, k) => Math.abs(rr.adj[k] - want[i]) < 1e-8)) return `nearly singular, order ${pm.join('')}: ${rr.adj.join(', ')}`;
    }
    return true;
  });

  /* Batch 4: power simulation (the Power tab's own code path: seed 2009, one-sided z-tests, mean = qnorm(1 - alpha) + qnorm(power)) */
  const power = (G, opts) => {
    const m = G.nodes.length, alpha = opts.alpha || 0.025, Rm = new Float64Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) Rm[i * m + j] = i === j ? 1 : Math.min(opts.corr[i][j], 0.999999);
    const L = cholesky(Rm, m), za = qnorm(1 - alpha), mean = opts.means || opts.pw.map(x => za + qnorm(x / 100));
    const fg = floatGraph(G), tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 }, norm = normalGen(mulberry32(2009)), n = opts.n || 100000;
    while (tally.n < n) simulateChunk(fg, mean, L, alpha, Math.min(5000, n - tally.n), norm, tally, opts.success || null, null);
    return { rej: tally.rej.map(x => x / n), any: tally.any / n, all: tally.all / n, custom: tally.custom / n, means: mean };
  };
  const cs = (m, rho) => Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i === j ? 1 : rho)));
  check('Bretz, Maurer and Hommel (2011) Table I, p. 1497: general successive graph (Fig. 6), corr(Z1, Z2) = 1/2, corr(Z1, Z3) = corr(Z2, Z4) = rho, cross pairs rho/2, 100,000 runs with seed 2009: pi (H1 or H2 rejected) and pi1 to pi4 within 0.01 of the printed values for cases 8, 11 and 13 (all 14 cases are in the code; the full run takes about 13 s and every case is within 0.009)', () => {
    /* Columns: alpha1, alpha2, gamma1, gamma2, rho, theta1 to theta4, [pi, pi1, pi2, pi3, pi4] as printed. The app's values at seed 2009
       (100,000 runs) differ from the printed ones by at most 0.009 (case 10) over all 14 cases; run all of them with `run = cases.keys()`. */
    const cases = [
      [.0125, .0125, '1/2', '1/2', .5, 0, 0, 0, 0, [.025, .015, .014, .002, .001]],
      [.0125, .0125, '1/2', '1/2', .5, 3, 0, 0, 0, [.773, .773, .018, .006, .003]],
      [.0125, .0125, '1/2', '1/2', .5, 3, 0, 3, 0, [.774, .774, .022, .596, .003]],
      [.0125, .0125, '1/2', '1/2', .5, 3, 0, 3, 3, [.78, .78, .026, .606, .025]],
      [.0125, .0125, '1/2', '1/2', .5, 2, 0, 3, 3, [.404, .403, .023, .351, .022]],
      [.0125, .0125, '1/2', '1/2', .5, 1, 0, 3, 3, [.111, .108, .018, .102, .017]],
      [.0125, .0125, '1/2', '1/2', .5, 3, 3, 0, 0, [.897, .806, .806, .014, .015]],
      [.0125, .0125, '1/2', '1/2', .5, 3, 3, 2, 2, [.896, .808, .809, .409, .402]],
      [.0125, .0125, '1/2', '1/2', 0, 3, 3, 2, 2, [.899, .812, .81, .359, .353]],
      [.0125, .0125, '1/2', '1/2', .99, 3, 3, 2, 2, [.897, .812, .812, .448, .44]],
      [.0125, .0125, '1-ε', '1-ε', .5, 3, 0, 3, 0, [.774, .774, .024, .131, .004]],
      [.0125, .0125, '0', '0', .5, 3, 0, 3, 0, [.779, .779, .026, .663, .005]],
      [.025, 0, '0', '0', .5, 3, 0, 3, 0, [.85, .85, .023, .759, .004]],
      [.025, 0, '0', '0', .5, 0, 3, 3, 0, [.025, .025, .024, .024, .002]]];
    const run = [7, 10, 12]; /* cases 8, 11 and 13 */
    const oneMinus = g => (g === '1-ε' ? 'ε' : Q.exact(Q.sub(Q.ONE, Q.parse(g))));
    const bad = [];
    for (const k of run) {
      const [a1, a2, g1, g2, rho, t1, t2, t3, t4, want] = cases[k];
      const G = mk([Q.exact(Q.parse(String(a1 / 0.025))), Q.exact(Q.parse(String(a2 / 0.025))), '0', '0'], [['0', g1, oneMinus(g1), '0'], [g2, '0', '0', oneMinus(g2)], ['0', '1', '0', '0'], ['1', '0', '0', '0']]);
      const R = [[1, .5, rho, rho / 2], [.5, 1, rho / 2, rho], [rho, rho / 2, 1, .5], [rho / 2, rho, .5, 1]];
      const r = power(G, { alpha: 0.025, n: 100000, means: [t1, t2, t3, t4], corr: R, success: { idx: [0, 1], rule: 'any' } });
      const got = [r.custom, ...r.rej];
      if (!near(got, want, 0.01)) bad.push(`case ${k + 1}: app ${got.map(x => x.toFixed(3)).join(' ')} versus ${want.join(' ')}`);
    }
    return !bad.length || bad.join('; ');
  });
  check('Xi and Chen (2024) eq. (2), p. 477, Table 1, p. 479, and Table C2, p. 498; Zhan et al. (2022) Table 3, p. 100: 100,000 runs with seed 2009, alpha 0.025. Three independent tests at powers 90% (weights 1/3, no edges) have means 3.2415 and disjunctive power 0.99220 and conjunctive power 0.51518 (exact formulas); two tests with weights (0.404, 0.596) at powers (90, 80) have conjunctive power 0.60361; the FNN graph of Zhan et al., Fig. 5(a), rho 0.5, powers (95, 90, 85, 65, 60), gives (95.0, 86.7, 78.4, 54.6, 48.5) percent, all within 0.005', () => {
    const none = m => Array.from({ length: m }, () => Array(m).fill('0'));
    const G3 = mk(['1/3', '1/3', '1/3'], none(3)), r3 = power(G3, { pw: [90, 90, 90], corr: cs(3, 0), success: { idx: [0, 1, 2], rule: 'all' } });
    if (Math.abs(r3.means[0] - 3.2415) > 1e-4) return 'mean z ' + r3.means[0].toFixed(5);
    if (Math.abs(r3.any - 0.99220) > 0.005) return 'disjunctive ' + r3.any.toFixed(5);
    if (Math.abs(r3.custom - 0.51518) > 0.005 || r3.custom !== r3.all) return 'conjunctive ' + r3.custom.toFixed(5);
    const G2 = mk(['0.404', '0.596'], none(2)), r2 = power(G2, { pw: [90, 80], corr: cs(2, 0), success: { idx: [0, 1], rule: 'all' } });
    if (Math.abs(r2.custom - 0.60361) > 0.005) return 'two tests conjunctive ' + r2.custom.toFixed(5);
    /* Zhan et al. (2022) Fig. 5(a), transitions read from the figure */
    const Z = mk(['1', '0', '0', '0', '0'], [['0', '0.962', '0.038', '0', '0'], ['0', '0', '0.975', '0.023', '0.002'], ['0', '0.844', '0', '0.096', '0.06'], ['0', '0.597', '0.353', '0', '0.05'], ['0', '0.309', '0.564', '0.127', '0']]);
    const rz = power(Z, { pw: [95, 90, 85, 65, 60], corr: cs(5, 0.5) });
    return near(rz.rej, [0.950, 0.867, 0.784, 0.546, 0.485], 0.005) || 'Zhan powers ' + rz.rej.map(x => (100 * x).toFixed(2)).join(' ');
  });
  /* 1.3.4: worked examples from the methods check of 27 October 2026 */
  check('Wang and Ting (2014), Figs. 2 to 4 (pp. 4 to 6) and Table 1 (p. 5): two doses, non-inferiority H1, H2 and superiority on the primary and secondary endpoints (H3, H4 for the high dose; H5, H6 for the low dose), α 0.05, p = (0.005, 0.027, 0.020, 0.009, 0.133, 0.018). Gatekeeping (Fig. 2) rejects H1, H3, H4; Fig. 3 rejects H1, H2, H4, with H3 at 3α/8 and H2 at 5α/8 after H1 and H4; Fig. 4 (ε edges) rejects H1, H2, H3, H4, H6', () => {
    const L6 = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'], p = [0.005, 0.027, 0.020, 0.009, 0.133, 0.018], w = ['1/2', '1/2', '0', '0', '0', '0'];
    const z = () => Array.from({ length: 6 }, () => Array(6).fill('0'));
    const f2 = z(); f2[0][2] = f2[0][3] = f2[1][4] = f2[1][5] = '1/2'; f2[2][3] = f2[3][2] = f2[4][5] = f2[5][4] = '1';
    const f3 = z(); f3[0][2] = f3[0][3] = f3[1][4] = f3[1][5] = '1/2'; f3[2][3] = f3[2][1] = f3[3][2] = f3[3][1] = f3[4][5] = f3[4][0] = f3[5][4] = f3[5][0] = '1/2';
    const f4 = z(); f4[0][2] = f4[0][3] = f4[1][4] = f4[1][5] = '1/2'; f4[2][3] = f4[3][2] = f4[4][5] = f4[5][4] = '1-ε'; f4[2][1] = f4[3][1] = f4[4][0] = f4[5][0] = 'ε';
    const G2 = mk(w, f2, L6, 0.05), G3 = mk(w, f3, L6, 0.05), G4 = mk(w, f4, L6, 0.05);
    const rj = G => labels(G, runProcedure(stateFromGraph(G), pOfG(G, p), 0.05).order);
    if (rj(G2) !== 'H1,H3,H4') return 'Fig. 2 rejects ' + rj(G2);
    if (rj(G3) !== 'H1,H2,H4') return 'Fig. 3 rejects ' + rj(G3);
    const s = after(G3, ['H1', 'H4']);
    if (wOf(G3, s, 'H3') !== '3/8' || wOf(G3, s, 'H2') !== '5/8') return `Fig. 3 after H1, H4: H3 ${wOf(G3, s, 'H3')}, H2 ${wOf(G3, s, 'H2')}`;
    return rj(G4) === 'H1,H2,H3,H4,H6' || 'Fig. 4 rejects ' + rj(G4);
  });
  check('Wang et al. (2015, Contemporary Clinical Trials), Fig. 3 (p. 18) and Table 1 (p. 19): primaries H1, H2 and secondaries H3, H4, α 0.05, five p-value rows under within-dose fixed sequences (Fig. 3(a)), Bonferroni parallel gatekeeping, serial gatekeeping with Holm in each family (ε edges) and the "no-dead-end" graph (Fig. 3(b)). All 20 printed results match except row 5 under serial gatekeeping, printed as H1 only: Holm rejects H1 then H2 (0.02 ≤ 0.025, 0.04 ≤ 0.05), then H3 and H4 (0.024 ≤ 0.025, 0.04 ≤ 0.05), so all four', () => {
    const L4 = ['H1', 'H2', 'H3', 'H4'], w = ['1/2', '1/2', '0', '0'];
    const fixed = mk(w, [[0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]], L4, 0.05);
    const par = mk(w, [[0, 0, '1/2', '1/2'], [0, 0, '1/2', '1/2'], [0, 0, 0, 1], [0, 0, 1, 0]], L4, 0.05);
    const ser = mk(w, [[0, '1-ε', 'ε', 0], ['1-ε', 0, 0, 'ε'], [0, 0, 0, 1], [0, 0, 1, 0]], L4, 0.05);
    const nde = mk(w, [[0, 0, 1, 0], [0, 0, 0, 1], [0, 1, 0, 0], [1, 0, 0, 0]], L4, 0.05);
    const rows = [
      [[0.02, 0.015, 0.012, 0.04], 'H1,H2,H3', 'H1,H2,H3,H4', 'H1,H2,H3,H4', 'H1,H2,H3,H4'],
      [[0.02, 0.04, 0.012, 0.024], 'H1,H3', 'H1,H3,H4', 'H1,H2,H3,H4', 'H1,H2,H3,H4'],
      [[0.02, 0.06, 0.012, 0.024], 'H1,H3', 'H1,H3,H4', 'H1', 'H1,H3'],
      [[0.02, 0.04, 0.04, 0.024], 'H1', 'H1', 'H1,H2,H3,H4', 'H1'],
      [[0.02, 0.04, 0.024, 0.04], 'H1,H3', 'H1', 'H1,H2,H3,H4', 'H1,H2,H3,H4']];
    const names = ['fixed sequence', 'parallel gatekeeping', 'serial gatekeeping', 'no-dead-end'];
    for (let r = 0; r < rows.length; r++) [fixed, par, ser, nde].forEach((G, k) => {
      const got = labels(G, runProcedure(stateFromGraph(G), pOfG(G, rows[r][0]), 0.05).order);
      if (got !== rows[r][k + 1]) throw new Error(`row ${r + 1}, ${names[k]}: ${got}`);
    });
    return true;
  });
  check('Koenig et al. (2025), Table 6 (p. 10): step-down Dunnett for three doses against placebo is the parametric test on an equally weighted Holm graph with correlation 1/2; p = (0.3492, 0.0247, 0.0065) gives adjusted p (0.3492, 0.0449, 0.0176), tolerance 0.0002', () => {
    const r = closedAdj(load(generatedTemplate('holm', 3)), [0.3492, 0.0247, 0.0065], 0.025, 'parametric', { corr: cs(3, 0.5) });
    return near(r.adj, [0.3492, 0.0449, 0.0176], 0.0002) || 'adjusted ' + r.adj.map(x => x.toFixed(5)).join(', ');
  });
  check('Koenig et al. (2025), Fig. 5 (p. 10) and Table 7 (p. 11): the efficacy and safety template is their graph for a primary (HE) and a secondary (HS) endpoint with three doses; the local levels of all seven printed intersections match exactly', () => {
    const G = load(templateJSON('efficacySafety')), labs = G.nodes.map(n => n.label);
    const want = { 'HE1,HE2,HE3,HS1,HS2,HS3': '1/3 1/3 1/3 0 0 0', 'HS1,HS2,HS3': '1/3 1/3 1/3', 'HE1,HE2,HS1,HS2,HS3': '1/3 1/3 0 0 1/3', 'HE1,HE2,HS1,HS2': '1/2 1/2 0 0', 'HE1,HS1,HS2,HS3': '1/3 0 1/3 1/3', 'HE1,HS1,HS3': '1/2 0 1/2', 'HE1,HS3': '1/2 1/2' };
    for (const [set, w] of Object.entries(want)) {
      const keep = set.split(','), st = after(G, labs.filter(l => !keep.includes(l)));
      const got = keep.map(l => wOf(G, st, l)).join(' ');
      if (got !== w) return `${set}: ${got}`;
    }
    return true;
  });
  check('Ristl et al. (2024), p. 606: the closed max-type test of two survival summaries is the parametric test on Holm(2) with the estimated correlation 0.87; p = (0.0100, 0.0053) gives adjusted p (0.0100, 0.0082), tolerance 0.0002', () => {
    const r = closedAdj(load(generatedTemplate('holm', 2)), [0.0100, 0.0053], 0.025, 'parametric', { corr: cs(2, 0.87) });
    return near(r.adj, [0.0100, 0.0082], 0.0002) || 'adjusted ' + r.adj.map(x => x.toFixed(5)).join(', ');
  });
  check('Guilbaud (2011), Fig. 1 (p. 928): the Hung and Wang template with ν = 1/5, τ = 3/10, ω = 1/2 has the default graph of four sequences with weights ντ = 3/50, ν(1 − τ) = 7/50, (1 − ν)ω = 2/5 and (1 − ν)(1 − ω) = 2/5. Example 1 and Table 1 (pp. 929, 933), Fig. 2A (τ = 0 and an edge of 1 from H2,S to H1,S): after H1,NI, H1,S holds ν and H2,NI 1 − ν; after H1,NI and H2,NI, H1,S holds ν + (1 − ν)ω and H2,S (1 − ν)(1 − ω)', () => {
    const G = load(templateJSON('hungWang'));
    G.vars = Object.assign({}, G.vars || {}, { 'ν': Q.parse('1/5'), 'τ': Q.parse('3/10'), 'ω': Q.parse('1/2') }); evaluateGraph(G);
    const lab = id => G.nodes.find(n => n.id === id).label, dg = defaultGraphOf(G);
    const got = dg.seqs.map(s => s.order.map(lab).join('>') + ':' + Q.exact(s.c)).sort().join(' ');
    const want = ['H1,NI>H1,S>H2,S:3/50', 'H1,NI>H1,S>H2,NI>H2,S:7/50', 'H1,NI>H2,NI>H1,S>H2,S:2/5', 'H1,NI>H2,NI>H2,S:2/5'].sort().join(' ');
    if (got !== want) return 'default graph ' + got;
    const A = mk(['1', '0', '0', '0'], [['0', '1/5', '4/5', '0'], ['0', '0', '1', '0'], ['0', '1/2', '0', '1/2'], ['0', '1', '0', '0']], ['H1,NI', 'H1,S', 'H2,NI', 'H2,S'], 0.025);
    let s = after(A, ['H1,NI']);
    if (wOf(A, s, 'H1,S') !== '1/5' || wOf(A, s, 'H2,NI') !== '4/5') return `Fig. 2A after H1,NI: ${wOf(A, s, 'H1,S')}, ${wOf(A, s, 'H2,NI')}`;
    s = after(A, ['H1,NI', 'H2,NI']);
    return (wOf(A, s, 'H1,S') === '3/5' && wOf(A, s, 'H2,S') === '2/5') || `Fig. 2A after H1,NI and H2,NI: ${wOf(A, s, 'H1,S')}, ${wOf(A, s, 'H2,S')}`;
  });
  check('Zhang, Quan, Ng and Stepanavage (1997), Table 6 and text (p. 218): weighted Holm with weights 1, 1, 2, 1 (here 1/5, 1/5, 2/5, 1/5), α 0.05, p = (0.0037, 0.0077, 0.0274, 0.0369) tests the endpoints at 0.0100, 0.0125, 0.0333 and 0.0500 in turn and rejects all four; equally weighted Holm rejects the first two; the closed Simes test rejects all four', () => {
    const w = ['1/5', '1/5', '2/5', '1/5'], G = mk(w, wHolm(w), null, 0.05), p = [0.0037, 0.0077, 0.0274, 0.0369];
    const r = runProcedure(stateFromGraph(G), pOfG(G, p), 0.05);
    if (r.order.map(id => G.nodes.find(n => n.id === id).label).join(',') !== 'H1,H2,H3,H4') return 'weighted Holm order ' + order(G, p, 0.05);
    let st = stateFromGraph(G); const lv = [];
    for (const id of r.order) { lv.push(Q.toNum(st.w.get(id)) * 0.05); st = rejectNode(st, id); }
    if (!near(lv, [0.01, 0.0125, 0.05 * 2 / 3, 0.05], 1e-12)) return 'levels ' + lv.map(x => x.toFixed(4)).join(', ');
    const Hm = load(generatedTemplate('holm', 4));
    if (order(Hm, p, 0.05) !== 'H1,H2') return 'Holm rejected ' + order(Hm, p, 0.05);
    const s = closedAdj(Hm, p, 0.05, 'simes');
    return s.rejected.every(Boolean) || 'closed Simes rejected ' + s.rejected.map(Number).join('');
  });
  check('Xi and Tamhane (2014), section 6 and Table III (pp. 1328 to 1329): at least 3 of 4 primaries (their γ = 1/2), α 0.05, p = (0.01, 0.02, 0.024, 0.04, 0.01) rejects H1 only; the adjusted p-values are 0.040 for H1 and 0.060 for H2 to H5 (T-HOLM), tolerance 0.0001 for ε = 1/1000', () => {
    const G = load(entangledKOfM(4, 3, 0.05)), p = [0.01, 0.02, 0.024, 0.04, 0.01];
    if (order(G, p, 0.05) !== 'H1') return 'rejected ' + order(G, p, 0.05);
    const a = adjustedPValues(stateFromGraph(G), pOfG(G, p)), got = G.nodes.map(n => a.get(n.id));
    return near(got, [0.04, 0.06, 0.06, 0.06, 0.06], 0.0001) || 'adjusted ' + got.map(x => x.toFixed(5)).join(', ');
  });
  check('Rauch and Beyersmann (2013), Figs. 2 and 3 (p. 3603): a composite CE and its component EP1 at α/2 each pass 1 − ε to each other and ε/2 to each of EP2 and EP3, which pass 1 to each other. After CE is rejected, EP1 holds 1 − ε/2 and EP2, EP3 ε/4 each (ε = 1/1000), with EP1 passing 1/2 to each, the ε → 0 graph of Fig. 3 (left); after CE and EP1, EP2 and EP3 hold 1/2 each and pass 1 to each other (Fig. 3, right)', () => {
    const G = mk(['1/2', '1/2', '0', '0'], [['0', '1-ε', 'ε/2', 'ε/2'], ['1-ε', '0', 'ε/2', 'ε/2'], ['0', '0', '0', '1'], ['0', '0', '1', '0']], ['CE', 'EP1', 'EP2', 'EP3'], 0.025);
    let s = after(G, ['CE']);
    const w1 = ['EP1', 'EP2', 'EP3'].map(l => wOf(G, s, l)).join(' ');
    if (w1 !== '1999/2000 1/4000 1/4000') return 'after CE: ' + w1;
    if (gOf(G, s, 'EP1', 'EP2') !== '1/2' || gOf(G, s, 'EP1', 'EP3') !== '1/2' || gOf(G, s, 'EP2', 'EP3') !== '1') return 'after CE, transitions ' + [gOf(G, s, 'EP1', 'EP2'), gOf(G, s, 'EP1', 'EP3'), gOf(G, s, 'EP2', 'EP3')].join(' ');
    s = after(G, ['CE', 'EP1']);
    return (wOf(G, s, 'EP2') === '1/2' && wOf(G, s, 'EP3') === '1/2' && gOf(G, s, 'EP2', 'EP3') === '1' && gOf(G, s, 'EP3', 'EP2') === '1') || `after CE and EP1: ${wOf(G, s, 'EP2')}, ${wOf(G, s, 'EP3')}`;
  });
  check('Giacalone et al. (2018), Tables 1 and 2 (pp. 5 to 6): Holm on 22 raw p-values at α 0.05 rejects nine hypotheses and gives the printed adjusted p-values to four decimals. The follow-up time p-value is 0.0577 as in Table 1 (Table 2 prints 0.0567 beside the adjusted 0.5770, a misprint); the paper caps adjusted p-values at 0.9999', () => {
    const p = [0.0281, 0.0019, 0.0001, 0.0002, 0.0032, 0.0004, 0.0053, 0.0008, 0.0007, 0.6274, 0.2755, 0.0006, 0.7376, 0.9852, 0.5074, 0.1553, 0.8858, 0.6075, 0.0316, 0.0003, 0.6643, 0.0577];
    const want = [0.3372, 0.0285, 0.0022, 0.0042, 0.0448, 0.0076, 0.0689, 0.0128, 0.0119, 0.9999, 0.9999, 0.0108, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.3476, 0.0060, 0.9999, 0.5770];
    const G = load(generatedTemplate('holm', 22)), a = adjustedPValues(stateFromGraph(G), pOfG(G, p)), got = G.nodes.map(n => Math.min(a.get(n.id), 0.9999));
    if (!near(got, want, 5e-5)) return 'adjusted ' + got.map(x => x.toFixed(4)).join(', ');
    const n = runProcedure(stateFromGraph(G), pOfG(G, p), 0.05).order.length;
    return n === 9 || 'rejected ' + n;
  });
  check('Maurer, Bretz and Posch (2022), Algorithm 1 (p. 759), the "otherwise 0" case: with w = (1/3, 1/3, 1/3), g12 = g21 = 1 and g31 = g32 = 1/2, removing H2 gives H1 the weight 2/3 and no outgoing edge (g13 = 0) and makes g31 = 1; after H1 and H2 are removed, in either order, H3 keeps 1/3', () => {
    const G = mk(['1/3', '1/3', '1/3'], [['0', '1', '0'], ['1', '0', '0'], ['1/2', '1/2', '0']], null, 0.05);
    const s = after(G, ['H2']);
    if (wOf(G, s, 'H1') !== '2/3' || gOf(G, s, 'H1', 'H3') !== '0' || gOf(G, s, 'H3', 'H1') !== '1') return `after H2: ${wOf(G, s, 'H1')}, g13 ${gOf(G, s, 'H1', 'H3')}, g31 ${gOf(G, s, 'H3', 'H1')}`;
    const a = after(G, ['H1', 'H2']), b = after(G, ['H2', 'H1']);
    return (wOf(G, a, 'H3') === '1/3' && wOf(G, b, 'H3') === '1/3') || `H3 ${wOf(G, a, 'H3')} and ${wOf(G, b, 'H3')}`;
  });

  /* Batch 6: the literature review of 20 November 2026 (1.4.15) */
  check('Chen, Luo and Capizzi (2005), Table I, p. 1389: parallel gatekeeping with w = (9/10, 1/10, 0, 0), closed weighted Simes with Upscale, alpha 0.05. p = (0.048, 0.003, 0.026, 0.002) gives adjusted p = (0.048, 0.03, 0.048, 0.04); (0.048, 0.003, 0.060, 0.002) gives (0.053333, 0.03, 0.06, 0.04); (0.048, 0.030, 0.060, 0.002) gives (0.053333, 0.06, 0.06, 0.048), where the paper prints 0.056 for H12. The gMCP export writes gMCP.extended() with simes.test, since gMCP(test = "Simes") ignores upscale = TRUE', () => {
    const G = mk(['9/10', '1/10', '0', '0'], [['0', '0', '1/2', '1/2'], ['0', '0', '1/2', '1/2'], ['0', '0', '0', '1'], ['0', '0', '1', '0']], ['H11', 'H12', 'H21', 'H22'], 0.05);
    const ps = [[0.048, 0.003, 0.026, 0.002], [0.048, 0.003, 0.060, 0.002], [0.048, 0.030, 0.060, 0.002]];
    const want = [[0.048, 0.03, 0.048, 0.04], [0.16 / 3, 0.03, 0.06, 0.04], [0.16 / 3, 0.06, 0.06, 0.048]];
    for (let k = 0; k < 3; k++) { const r = closedAdj(G, ps[k], 0.05, 'simes', { upscale: true }); if (!near(r.adj, want[k], 1e-9)) return `scenario ${k + 1}: ` + f5(r.adj); }
    G.test = { type: 'simes', upscale: true, corr: {} };
    G.nodes.forEach((n, i) => { n.p = String(ps[0][i]); });
    const code = exportGMCP(G);
    if (!code.includes('gMCP.extended(graph, pvalues = c(0.048, 0.003, 0.026, 0.002), alpha = 0.05, test = simes.test, upscale = TRUE)')) return 'export: ' + code.slice(-200);
    if (!code.includes('the rejected flags of gMCP.extended()\n# can miss a rejection')) return 'export: no comment on the rejected flags';
    if (!/the Simes columns of Dmitrienko, Offen and Westfall \(2003, Table III\) and Chen et al\. \(2005, Tables I and IV\) need Upscale on/.test(templateJSON('parallel').note)) return 'the parallel gatekeeping note does not say Upscale';
    return !/^gMCP\(graph.*test = "Simes"/m.test(code) || 'export still calls gMCP(test = "Simes")';
  });
  /* Dmitrienko, Tamhane and Bretz (2009), Table 2.2, p. 69: the printed adjusted p-values (D1 to D4) of four rows, three scenarios */
  const TABLE22_DTB2009 = [
    { Holm: [0.0304, 0.0304, 0.0213, 0.0172], fixed: [0.0228, 0.0152, 0.0071, 0.0043], fallback: [0.0228, 0.0203, 0.0172, 0.0172], Hommel: [0.0228, 0.0228, 0.0213, 0.0142] },
    { Holm: [0.0594, 0.0594, 0.028, 0.028], fixed: [0.0364, 0.0297, 0.0088, 0.007], fallback: [0.0396, 0.0396, 0.028, 0.028], Hommel: [0.0364, 0.0364, 0.0264, 0.021] },
    { Holm: [0.0324, 0.0315, 0.022, 0.0329], fixed: [0.0329, 0.0329, 0.0329, 0.0329], fallback: [0.022, 0.022, 0.022, 0.1316], Hommel: [0.0324, 0.0243, 0.021, 0.0329] }
  ];
  /* Helpers for batch 6 */
  const PAR = [['0', '0', '1/2', '1/2'], ['0', '0', '1/2', '1/2'], ['0', '0', '0', '1'], ['0', '0', '1', '0']];
  const adjOf = (G, p) => { const a = adjustedPValues(stateFromGraph(G), pOfG(G, p)); return G.nodes.map(n => a.get(n.id)); };
  const rejSet = (G, p, alpha) => order(G, p, alpha).split(',').filter(Boolean).sort().join(',');
  const zeroM = m => Array.from({ length: m }, () => Array(m).fill('0'));
  const link = (Gm, from, to, g) => { for (const i of from) for (const j of to) if (i !== j) Gm[i][j] = g; return Gm; };
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
  const rejLabels = (G, r) => G.nodes.filter((_, i) => r.rejected[i]).map(n => n.label).join(',');
  const eq = (m, rho) => Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i === j ? 1 : rho)));
  check('Dmitrienko and Tamhane (2007), Table II, p. 175: parallel gatekeeping with w = (9/10, 1/10, 0, 0), alpha 0.05, p = (0.048, 0.003, 0.026, 0.002): adjusted p = (0.053333, 0.03, 0.053333, 0.04), rejecting H2 and H4. The paper prints 0.260 for H1, a "modified" adjusted p-value valid only at the stated alpha', () => {
    const G = mk(['9/10', '1/10', '0', '0'], PAR, null, 0.05), p = [0.048, 0.003, 0.026, 0.002];
    const a = adjOf(G, p); if (!near(a, [0.16 / 3, 0.03, 0.16 / 3, 0.04], 1e-12)) return 'adjusted ' + f5(a);
    return rejSet(G, p, 0.05) === 'H2,H4' || 'rejected ' + rejSet(G, p, 0.05);
  });
  check('Dmitrienko and Tamhane (2007), Table III, p. 176: truncated Holm transitions (H1 to H2 gamma, to H3 and H4 (1 - gamma)/2; the same from H2) with w = (9/10, 1/10, 0, 0), alpha 0.05, p = (0.048, 0.003, 0.026, 0.002): gamma 0 rejects H2 and H4; gamma 1/2 rejects H2; gamma 9/10 rejects all four, adjusted p = (0.0485, 0.03, 0.0485, 0.0485)', () => {
    const TH = [['0', 'γ', '(1-γ)/2', '(1-γ)/2'], ['γ', '0', '(1-γ)/2', '(1-γ)/2'], ['0', '0', '0', '1'], ['0', '0', '1', '0']], p = [0.048, 0.003, 0.026, 0.002];
    const want = { '0': 'H2,H4', '1/2': 'H2', '9/10': 'H1,H2,H3,H4' };
    for (const g of Object.keys(want)) { const G = mk(['9/10', '1/10', '0', '0'], TH, null, 0.05, { 'γ': g }); if (rejSet(G, p, 0.05) !== want[g]) return `gamma ${g}: rejected ` + rejSet(G, p, 0.05); }
    const a = adjOf(mk(['9/10', '1/10', '0', '0'], TH, null, 0.05, { 'γ': '9/10' }), p);
    return near(a, [0.0485, 0.03, 0.0485, 0.0485], 1e-4) || 'gamma 9/10 adjusted ' + f5(a);
  });
  check('Dmitrienko and Tamhane (2011), p. 1481: parallel gatekeeping template, alpha 0.025, p = (0.021, 0.007, 0.013, 0.004): adjusted p = (0.042, 0.014, 0.026, 0.016). The paper\'s 0.027 for H3 comes from unrounded p-values', () => {
    const G = load(templateJSON('parallel')), a = adjOf(G, [0.021, 0.007, 0.013, 0.004]);
    return near(a, [0.042, 0.014, 0.026, 0.016], 1e-12) || 'adjusted ' + f5(a);
  });
  check('Kordzakhia et al. (2018), p. 122: two doses, two endpoints, p = (0.02, 0.002, 0.001, 0.005): adjusted p = (0.02, 0.004, 0.02, 0.02) with the closed Bonferroni test, the weighted Simes test and Simes within groups {H1, H2}, {H3, H4}', () => {
    const G = load(templateJSON('bretz')), p = [0.02, 0.002, 0.001, 0.005];
    for (const [t, o] of [['bonferroni', {}], ['simes', {}], ['simes-groups', { groups: [[0, 1], [2, 3]] }]]) { const r = closedAdj(G, p, 0.025, t, o); if (!near(r.adj, [0.02, 0.004, 0.02, 0.02], 1e-12)) return `${t}: ` + f5(r.adj); }
    return true;
  });
  check('A case that separates the tests of the Kordzakhia et al. (2018) graph: two doses, two endpoints, p = (0.02, 0.02, 0.001, 0.005): the weighted Simes test gives adjusted p = 0.02 for all four; Simes within groups {H1, H2}, {H3, H4} and the closed Bonferroni test give 0.04 for all four', () => {
    const G = load(templateJSON('bretz')), p = [0.02, 0.02, 0.001, 0.005];
    const s = closedAdj(G, p, 0.025, 'simes'), g = closedAdj(G, p, 0.025, 'simes-groups', { groups: [[0, 1], [2, 3]] }), b = closedAdj(G, p, 0.025, 'bonferroni');
    if (!near(s.adj, [0.02, 0.02, 0.02, 0.02], 1e-12)) return 'Simes ' + f5(s.adj);
    if (!near(g.adj, [0.04, 0.04, 0.04, 0.04], 1e-12)) return 'Simes within groups ' + f5(g.adj);
    return near(b.adj, [0.04, 0.04, 0.04, 0.04], 1e-12) || 'Bonferroni ' + f5(b.adj);
  });
  check('Ouyang et al. (2020), pp. 600-601: simple successive I, alpha 0.025, p = (0.0463, 0.0164, 0.0046, 0.0237): weighted Simes adjusted p = (0.0463, 0.0328, 0.0463, 0.0463) and closed Bonferroni (0.0474, 0.0328, 0.0474, 0.0474); neither test rejects', () => {
    const G = load(templateJSON('successiveI')), p = [0.0463, 0.0164, 0.0046, 0.0237];
    const s = closedAdj(G, p, 0.025, 'simes'), b = closedAdj(G, p, 0.025, 'bonferroni');
    if (!near(s.adj, [0.0463, 0.0328, 0.0463, 0.0463], 1e-12)) return 'Simes ' + f5(s.adj);
    if (!near(b.adj, [0.0474, 0.0328, 0.0474, 0.0474], 1e-12)) return 'Bonferroni ' + f5(b.adj);
    return (!s.rejected.some(Boolean) && !b.rejected.some(Boolean)) || 'something was rejected';
  });
  check('Chen, Luo and Capizzi (2005), Table IV, p. 1395, ordinary column: ten hypotheses, weight 1/5 on H11 to H15, each H1j passing 1/5 to each H2i and each H2j 1/4 to each other H2i; closed weighted Simes with Upscale, alpha 0.05, p = (0.0194, 0.0306, 0.0002, 0.0004, 0.0268, 0.0100, 0.06, 0.0002, 0.0004, 0.0268): adjusted p = (0.06, 0.06, 0.001, 0.002, 0.06, 0.0382, 0.06, 0.0025, 0.004, 0.0536)', () => {
    const Gm = link(link(zeroM(10), range(0, 5), range(5, 10), '1/5'), range(5, 10), range(5, 10), '1/4');
    const G = mk([...Array(5).fill('1/5'), ...Array(5).fill('0')], Gm, ['H11', 'H12', 'H13', 'H14', 'H15', 'H21', 'H22', 'H23', 'H24', 'H25'], 0.05);
    const r = closedAdj(G, [0.0194, 0.0306, 0.0002, 0.0004, 0.0268, 0.0100, 0.06, 0.0002, 0.0004, 0.0268], 0.05, 'simes', { upscale: true });
    return near(r.adj, [0.06, 0.06, 0.001, 0.002, 0.06, 0.0382, 0.06, 0.0025, 0.004, 0.0536], 1e-4) || 'adjusted ' + f5(r.adj);
  });
  check('Dmitrienko et al. (2007), Table IV, p. 2475: three families of three; weight 1/3 on each of F1; each F1 hypothesis passes 1/3 to each of F2, each F2 hypothesis 1/3 to each of F3; F3 is Holm (1/2); alpha 0.05, p = (0.005, 0.011, 0.018, 0.009, 0.026, 0.013, 0.010, 0.006, 0.051): adjusted p = (0.015, 0.033, 0.054, 0.0405, 0.078, 0.054, 0.054, 0.054, 0.0765)', () => {
    const Gm = link(link(link(zeroM(9), range(0, 3), range(3, 6), '1/3'), range(3, 6), range(6, 9), '1/3'), range(6, 9), range(6, 9), '1/2');
    const a = adjOf(mk([...Array(3).fill('1/3'), ...Array(6).fill('0')], Gm, null, 0.05), [0.005, 0.011, 0.018, 0.009, 0.026, 0.013, 0.010, 0.006, 0.051]);
    return near(a, [0.015, 0.033, 0.054, 0.0405, 0.078, 0.054, 0.054, 0.054, 0.0765], 1e-12) || 'adjusted ' + f5(a);
  });
  check('Qiu, Yu and Guo (2026), Procedure 1, Table 1: nine hypotheses, w = 4/5 on H11 and 1/10 on H21 and H31; H11 to H12 to H13 (1 each), H13 to H21 and H31 (1/2 each), H21 to H22 to H23 and H31 to H32 to H33 (1 each); alpha 0.05, p = (0.005, 0.011, 0.018, 0.009, 0.026, 0.013, 0.010, 0.006, 0.051): adjusted p = (0.00625, 0.01375, 0.0225, 0.0225, 0.052, 0.052, 0.0225, 0.0225, 0.102)', () => {
    const Gm = zeroM(9); [[0, 1, '1'], [1, 2, '1'], [2, 3, '1/2'], [2, 6, '1/2'], [3, 4, '1'], [4, 5, '1'], [6, 7, '1'], [7, 8, '1']].forEach(([i, j, g]) => { Gm[i][j] = g; });
    const G = mk(['4/5', '0', '0', '1/10', '0', '0', '1/10', '0', '0'], Gm, ['H11', 'H12', 'H13', 'H21', 'H22', 'H23', 'H31', 'H32', 'H33'], 0.05);
    const a = adjOf(G, [0.005, 0.011, 0.018, 0.009, 0.026, 0.013, 0.010, 0.006, 0.051]);
    return near(a, [0.00625, 0.01375, 0.0225, 0.0225, 0.052, 0.052, 0.0225, 0.0225, 0.102], 1e-12) || 'adjusted ' + f5(a);
  });
  check('Dmitrienko et al. (2006), Table 1, p. 988: three families; weight 1/2 on each of F1 (two hypotheses); each F1 hypothesis passes 1/2 to each of F2 (two), each F2 hypothesis 1/4 to each of F3 (four); F3 is Holm (1/3); alpha 0.05, p = (0.0008, 0.0135, 0.0197, 0.7237, 0.0003, 0.2779, 0.0054, 0.8473): adjusted p = (0.0016, 0.027, 0.0394, 1, 0.0394, 1, 0.0394, 1); the five rejections happen at levels 0.025, 0.025, 0.025, 0.00625 and 0.008333', () => {
    const Gm = link(link(link(zeroM(8), range(0, 2), range(2, 4), '1/2'), range(2, 4), range(4, 8), '1/4'), range(4, 8), range(4, 8), '1/3');
    const G = mk(['1/2', '1/2', '0', '0', '0', '0', '0', '0'], Gm, null, 0.05), p = [0.0008, 0.0135, 0.0197, 0.7237, 0.0003, 0.2779, 0.0054, 0.8473];
    const a = adjOf(G, p).map(x => Math.min(x, 1)); if (!near(a, [0.0016, 0.027, 0.0394, 1, 0.0394, 1, 0.0394, 1], 1e-12)) return 'adjusted ' + f5(a);
    const ord = runProcedure(stateFromGraph(G), pOfG(G, p), 0.05).order; let st = stateFromGraph(G); const lv = [];
    for (const id of ord) { lv.push(Q.toNum(st.w.get(id)) * 0.05); st = rejectNode(st, id); }
    return near(lv, [0.025, 0.025, 0.025, 0.00625, 0.05 / 6], 1e-12) || 'levels ' + lv.map(x => x.toFixed(6)).join(' ');
  });
  check('Li (2011), Table 1, p. 803, WB column: weight 1/3 on each of three primaries, each primary passing 1/3 to each of three secondaries, the secondaries Holm (1/2); alpha 0.05, p = (0.132, 0.001, 0.016, 0.057, 0.001, 0.008): adjusted p = (0.396, 0.003, 0.048, 0.0855, 0.009, 0.048)', () => {
    const Gm = link(link(zeroM(6), range(0, 3), range(3, 6), '1/3'), range(3, 6), range(3, 6), '1/2');
    const a = adjOf(mk(['1/3', '1/3', '1/3', '0', '0', '0'], Gm, null, 0.05), [0.132, 0.001, 0.016, 0.057, 0.001, 0.008]);
    return near(a, [0.396, 0.003, 0.048, 0.0855, 0.009, 0.048], 1e-12) || 'adjusted ' + f5(a);
  });
  check('Li (2011), Table 1, THGP column, as an entangled graph with c = (1/4, 3/4) and epsilon 1e-9: graph 1 is Holm on the three primaries with (1 - epsilon)/2 to each other primary and epsilon/3 to each secondary; graph 2 passes 1/3 from each primary to each secondary; the secondaries are Holm (1/2) in both; alpha 0.05, p = (0.132, 0.001, 0.016, 0.057, 0.001, 0.008): adjusted p = (0.264, 0.003, 0.042667, 0.114, 0.012, 0.042667)', () => {
    const e1 = [], e2 = [];
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) if (i !== j) e1.push([i, j, '999999999/2000000000']); for (let j = 3; j < 6; j++) { e1.push([i, j, '1/3000000000']); e2.push([i, j, '1/3']); } }
    for (let i = 3; i < 6; i++) for (let j = 3; j < 6; j++) if (i !== j) { e1.push([i, j, '1/2']); e2.push([i, j, '1/2']); }
    const w = ['1/3', '1/3', '1/3', '0', '0', '0'];
    const G = load(entangledJSON({ alpha: 0.05, nodes: range(0, 6).map(i => ['H' + (i + 1), i * 120, 0]), c: ['1/4', '3/4'], comps: [{ w, edges: e1 }, { w, edges: e2 }] }));
    const a = adjOf(G, [0.132, 0.001, 0.016, 0.057, 0.001, 0.008]);
    return near(a, [0.264, 0.003, 0.128 / 3, 0.114, 0.012, 0.128 / 3], 1e-6) || 'adjusted ' + f5(a);
  });
  check('Quan, Luo and Capizzi (2005), Table II, p. 2158: four chains, weight 1/4 on each H1j and H1j passing 1 to H2j; alpha 0.05, p (H11 to H14) = (0.005, 0.014, 0.011, 0.060) and (H21 to H24) = (0.006, 0.018, 0.009, 0.130): rejects H11, H13, H21 and H23', () => {
    const Gm = zeroM(8); for (let j = 0; j < 4; j++) Gm[j][j + 4] = '1';
    const G = mk(['1/4', '1/4', '1/4', '1/4', '0', '0', '0', '0'], Gm, ['H11', 'H12', 'H13', 'H14', 'H21', 'H22', 'H23', 'H24'], 0.05);
    const r = rejSet(G, [0.005, 0.014, 0.011, 0.060, 0.006, 0.018, 0.009, 0.130], 0.05);
    return r === 'H11,H13,H21,H23' || 'rejected ' + r;
  });
  check('Ristl et al. (2016), section 4.1, p. 2677: p = (0.01, 0.02, 0.03), alpha 0.025: Holm (3) rejects none, adjusted p = (0.03, 0.04, 0.04); the closed Simes test on Holm (3) rejects none; the fixed sequence rejects H1 and H2', () => {
    const H = load(generatedTemplate('holm', 3)), p = [0.01, 0.02, 0.03];
    const a = adjOf(H, p); if (!near(a, [0.03, 0.04, 0.04], 1e-12) || rejSet(H, p, 0.025)) return 'Holm ' + f5(a) + ' rejected ' + rejSet(H, p, 0.025);
    if (closedAdj(H, p, 0.025, 'simes').rejected.some(Boolean)) return 'Simes rejected something';
    const F = load(generatedTemplate('fixed', 3));
    return rejSet(F, p, 0.025) === 'H1,H2' || 'fixed sequence ' + rejSet(F, p, 0.025);
  });
  check('Luo et al. (2013), Table 2, p. 315: the Bretz, Maurer and Hommel (2011) template, alpha 0.025, p in app order (0.003, 0.001, 0.001, 0.032, 0.001, 0.001): rejects every hypothesis but H12, adjusted p = (0.00375, 0.003, 0.003, 0.032, 0.00375, 0.00375); H12 ends at level 0.025, where the paper prints 2.49%', () => {
    const G = load(templateJSON('bretz2011')), p = [0.003, 0.001, 0.001, 0.032, 0.001, 0.001];
    if (G.nodes[3].label !== 'H12') return 'node order ' + G.nodes.map(n => n.label).join(' ');
    const r = rejSet(G, p, 0.025); if (r !== 'H11,H21,H22,H31,H32') return 'rejected ' + r;
    const a = adjOf(G, p); if (!near(a, [0.00375, 0.003, 0.003, 0.032, 0.00375, 0.00375], 1e-12)) return 'adjusted ' + f5(a);
    const st = after(G, ['H11', 'H21', 'H31', 'H22', 'H32']);
    return Math.abs(Q.toNum(st.w.get(G.nodes[3].id)) * 0.025 - 0.025) < 1e-12 || 'H12 level ' + Q.toNum(st.w.get(G.nodes[3].id)) * 0.025;
  });
  check('Huque et al. (2018), Fig. 6.9 and p. 113, general successive template: (a) w = (4/5, 1/5), gamma 1/4, delta 3/4: after H1, H2 holds 2/5 and H3 3/5, with H2 to H3 9/13 and H2 to H4 4/13; after H1 and H2, H3 holds 57/65 and H4 8/65. (b) w = (3/4, 1/4), gamma 3/4, delta 1/2: after H1 and H2, H3 holds 7/20 and H4 13/20, where the book prints 1/4 and 3/4', () => {
    const make = (w1, w2, g, d) => { const o = templateJSON('successive'); o.nodes[0].weight = w1; o.nodes[1].weight = w2; o.vars = { 'γ': g, 'δ': d }; return load(o); };
    const A = make('4/5', '1/5', '1/4', '3/4');
    let s = after(A, ['H1']);
    const a1 = [wOf(A, s, 'H2'), wOf(A, s, 'H3'), gOf(A, s, 'H2', 'H3'), gOf(A, s, 'H2', 'H4')].join(' ');
    if (a1 !== '2/5 3/5 9/13 4/13') return '(a) after H1: ' + a1;
    s = after(A, ['H1', 'H2']); if (wOf(A, s, 'H3') !== '57/65' || wOf(A, s, 'H4') !== '8/65') return `(a) after H1, H2: ${wOf(A, s, 'H3')} ${wOf(A, s, 'H4')}`;
    const B = make('3/4', '1/4', '3/4', '1/2'); s = after(B, ['H1', 'H2']);
    return (wOf(B, s, 'H3') === '7/20' && wOf(B, s, 'H4') === '13/20') || `(b) after H1, H2: ${wOf(B, s, 'H3')} ${wOf(B, s, 'H4')}`;
  });
  check('Qiu, Guo and Sarkar, p. 13: w = (2/5, 2/5, 1/10, 1/10) on P1, P2, S1, S2; each P passes 1/2 to each S and each S 1/2 to each P; alpha 0.05, p = (0.010, 0.029, 0.001, 0.019): rejects all four; after P1, S1 is at level 0.015 and passes 2/3 to P2; after P1 and S1, P2 is at 0.03 and S2 at 0.02; adjusted p = (1/45, 0.0475, 0.01, 0.0475)', () => {
    const Gm = [['0', '0', '1/2', '1/2'], ['0', '0', '1/2', '1/2'], ['1/2', '1/2', '0', '0'], ['1/2', '1/2', '0', '0']];
    const G = mk(['2/5', '2/5', '1/10', '1/10'], Gm, ['P1', 'P2', 'S1', 'S2'], 0.05), p = [0.010, 0.029, 0.001, 0.019];
    if (rejSet(G, p, 0.05) !== 'P1,P2,S1,S2') return 'rejected ' + rejSet(G, p, 0.05);
    const lvl = (st, l) => Q.toNum(st.w.get(byLabel(G, l))) * 0.05;
    let s = after(G, ['P1']); if (Math.abs(lvl(s, 'S1') - 0.015) > 1e-12 || gOf(G, s, 'S1', 'P2') !== '2/3') return `after P1: S1 ${lvl(s, 'S1')}, S1 to P2 ${gOf(G, s, 'S1', 'P2')}`;
    s = after(G, ['P1', 'S1']); if (Math.abs(lvl(s, 'P2') - 0.03) > 1e-12 || Math.abs(lvl(s, 'S2') - 0.02) > 1e-12) return `after P1, S1: P2 ${lvl(s, 'P2')}, S2 ${lvl(s, 'S2')}`;
    const a = adjOf(G, p); return near(a, [1 / 45, 0.0475, 0.01, 0.0475], 1e-12) || 'adjusted ' + f5(a);
  });
  check('Huque et al. (2018), Example 1, pp. 103-104, parametric test with correlation 0.5, alpha 0.025: (a) two hypotheses with equal weights, p = (0.013479, 0.9): the pair has adjusted p 0.025; (b) weighted Holm (0.6, 0.2, 0.2), p = (0.010, 0.013, 0.034): rejects H1 and H2, adjusted p = (0.01532, 0.02414, 0.034)', () => {
    const A = load(generatedTemplate('holm', 2)), ra = closedAdj(A, [0.013479, 0.9], 0.025, 'parametric', { corr: eq(2, 0.5) });
    const pair = ra.subsets.find(s => s.mask === 3).adjP; if (Math.abs(pair - 0.025) > 1e-4) return '(a) pair ' + pair.toFixed(6);
    const w = ['3/5', '1/5', '1/5'], B = mk(w, wHolm(w), null, 0.025), rb = closedAdj(B, [0.010, 0.013, 0.034], 0.025, 'parametric', { corr: eq(3, 0.5) });
    if (rejLabels(B, rb) !== 'H1,H2') return '(b) rejected ' + rejLabels(B, rb);
    return near(rb.adj, [0.01532, 0.02414, 0.034], 1e-4) || '(b) adjusted ' + f5(rb.adj);
  });
  check('Gou (2022), p. 643: Holm (3), alpha 0.05, p = (0.060, 0.031, 0.018): the closed Simes test gives adjusted p = (0.06, 0.06, 0.0465) and rejects H3 only; closed Bonferroni gives (0.062, 0.062, 0.054) and rejects none', () => {
    const G = load(generatedTemplate('holm', 3)), p = [0.060, 0.031, 0.018];
    const s = closedAdj(G, p, 0.05, 'simes'), b = closedAdj(G, p, 0.05, 'bonferroni');
    if (!near(s.adj, [0.06, 0.06, 0.0465], 1e-12) || rejLabels(G, s) !== 'H3') return 'Simes ' + f5(s.adj) + ' rejected ' + rejLabels(G, s);
    return (near(b.adj, [0.062, 0.062, 0.054], 1e-12) && !b.rejected.some(Boolean)) || 'Bonferroni ' + f5(b.adj);
  });
  check('Goeman and Solari (2010), p. 3800: parallel gatekeeping template, after removing any set R of hypotheses, a primary that is left holds alpha/|G1| and a secondary that is left holds alpha |R and G1| / (|G2 not in R| |G1|), with G1 = {H1, H2} and G2 = {H3, H4}', () => {
    const G = load(templateJSON('parallel')), labs = ['H1', 'H2', 'H3', 'H4'];
    for (let mask = 0; mask < 15; mask++) {
      const R = labs.filter((_, i) => mask & (1 << i)), s = after(G, R), rG1 = R.filter(l => l === 'H1' || l === 'H2').length, leftG2 = 2 - R.filter(l => l === 'H3' || l === 'H4').length;
      for (const l of labs) {
        if (R.includes(l)) continue;
        const want = l === 'H1' || l === 'H2' ? '1/2' : Q.exact(Q.parse(`${rG1}/${2 * leftG2}`));
        if (wOf(G, s, l) !== want) return `R = {${R.join(', ')}}: ${l} holds ${wOf(G, s, l)}, want ${want}`;
      }
    }
    return true;
  });
  check('Guilbaud (2026), eqs. (19) and (20), p. 432: the "at least k of m" template with k = 1 and k = m - 1, m = 2 to 6, epsilon 1e-9, rejecting the primaries in index order: after every rejection the next primary\'s level and the secondary\'s level equal the equations (with gamma 0 for k = 1 and 1 - 2/m for k = m - 1)', () => {
    const prim = (m, k, g, s) => (s <= k ? 1 / (m - s + 1) : g / (m - s + 1) + (1 - g) / (m - k + 1));
    const sec = (m, k, g, r) => (r === m ? 1 : r >= k ? (1 - g) * (r - k + 1) / (m - k + 1) : 0);
    for (let m = 2; m <= 6; m++) for (const k of [...new Set([1, m - 1])]) {
      const G = load(entangledKOfM(m, k, 1)); G.vars = Object.assign({}, G.vars || {}, { 'ε': Q.parse('1/1000000000') }); evaluateGraph(G);
      const g = k === 1 ? 0 : 1 - 2 / m;
      let st = stateFromGraph(G);
      for (let r = 0; r <= m; r++) {
        const lv = i => Q.toNum(st.w.get(G.nodes[i].id) || Q.ZERO);
        if (r < m && Math.abs(lv(r) - prim(m, k, g, r + 1)) > 1e-9) return `m ${m}, k ${k}, after ${r}: next primary ${lv(r)}, want ${prim(m, k, g, r + 1)}`;
        if (Math.abs(lv(m) - sec(m, k, g, r)) > 1e-9) return `m ${m}, k ${k}, after ${r}: secondary ${lv(m)}, want ${sec(m, k, g, r)}`;
        if (r < m) st = rejectNode(st, G.nodes[r].id);
      }
    }
    return true;
  });
  check('Mielke et al. (2021), section 3.3: at least 3 of 6 primaries, alpha 0.05, p = (0.2, 0.001, 0.014, 0.002, 0.009, 0.15) and 1 for the secondary: the graph rejects H2, H4, H5 and H3 in that order, and the secondary is then at level 0.01; Holm (6) on the six primaries rejects the same four, with adjusted p = (0.3, 0.006, 0.042, 0.01, 0.036, 0.3)', () => {
    const G = load(entangledKOfM(6, 3, 0.05)), p = [0.2, 0.001, 0.014, 0.002, 0.009, 0.15, 1];
    const o = order(G, p, 0.05); if (o !== 'H2,H4,H5,H3') return 'order ' + o;
    const s = after(G, ['H2', 'H4', 'H5', 'H3']), sl = Q.toNum(s.w.get(G.nodes[6].id)) * 0.05;
    if (Math.abs(sl - 0.01) > 1e-4) return 'secondary level ' + sl;
    const Hm = load(generatedTemplate('holm', 6)), ph = p.slice(0, 6); if (rejSet(Hm, ph, 0.05) !== 'H2,H3,H4,H5') return 'Holm rejected ' + rejSet(Hm, ph, 0.05);
    const a = adjOf(Hm, ph); return near(a, [0.3, 0.006, 0.042, 0.01, 0.036, 0.3], 1e-4) || 'Holm adjusted ' + f5(a);
  });
  check('Dmitrienko, Tamhane and Bretz (2009), Table 2.2, p. 69, alpha 0.025, the raw p-values of Table 2.1 (D1 to D4): the 48 printed cells of the Holm, fixed sequence, fallback (both testing D4, D3, D2, D1) and Hommel rows; Hommel is the closed Simes test on Holm (4). Scenario 1 Hommel: (0.0228, 0.0228, 0.0213, 0.0142)', () => {
    const sc = [[0.0228, 0.0152, 0.0071, 0.0043], [0.0364, 0.0297, 0.0088, 0.0070], [0.0162, 0.0105, 0.0055, 0.0329]];
    const want = TABLE22_DTB2009, rev = a => [a[3], a[2], a[1], a[0]];
    const H = load(generatedTemplate('holm', 4)), F = load(generatedTemplate('fixed', 4)), B = load(generatedTemplate('fallback', 4));
    for (let s = 0; s < 3; s++) {
      const p = sc[s], rows = { Holm: adjOf(H, p), fixed: rev(adjOf(F, rev(p))), fallback: rev(adjOf(B, rev(p))), Hommel: closedAdj(H, p, 0.025, 'simes').adj };
      for (const k of Object.keys(rows)) if (!near(rows[k], want[s][k], 5e-5)) return `scenario ${s + 1}, ${k}: ` + rows[k].map(x => x.toFixed(4)).join(' ');
    }
    return true;
  });
  check('Dmitrienko, Tamhane and Bretz (2009), Table 2.4, scenario 1: Holm (4), parametric test with correlation 0.5, p = (0.0228, 0.0152, 0.0071, 0.0043), alpha 0.025: adjusted p = (0.028087, 0.028087, 0.019095, 0.015127); H3 and H4 rejected', () => {
    const G = load(generatedTemplate('holm', 4)), r = closedAdj(G, [0.0228, 0.0152, 0.0071, 0.0043], 0.025, 'parametric', { corr: eq(4, 0.5) });
    if (rejLabels(G, r) !== 'H3,H4') return 'rejected ' + rejLabels(G, r);
    return near(r.adj, [0.028087, 0.028087, 0.019095, 0.015127], 2e-6) || 'adjusted ' + r.adj.map(x => x.toFixed(6)).join(' ');
  });
  check('Bretz, Hothorn and Westfall (2010), Example 2.4: Holm (4), alpha 0.05, p = (0.022, 0.02, 0.01, 0.09): the closed Simes test gives adjusted p = (0.044, 0.040, 0.030, 0.090)', () => {
    const r = closedAdj(load(generatedTemplate('holm', 4)), [0.022, 0.02, 0.01, 0.09], 0.05, 'simes');
    return near(r.adj, [0.044, 0.040, 0.030, 0.090], 1e-12) || 'adjusted ' + f5(r.adj);
  });
  check('Bretz, Hothorn and Westfall (2010), p. 38: Holm (3), alpha 0.05, p = (0.024, 0.032, 0.5): the closed Simes test gives adjusted p = (0.048, 0.064, 0.5) and rejects H1', () => {
    const G = load(generatedTemplate('holm', 3)), r = closedAdj(G, [0.024, 0.032, 0.5], 0.05, 'simes');
    return (near(r.adj, [0.048, 0.064, 0.5], 1e-12) && rejLabels(G, r) === 'H1') || 'adjusted ' + f5(r.adj) + ' rejected ' + rejLabels(G, r);
  });
  check('Bretz, Hothorn and Westfall (2010), recovery data, pp. 80-82: Holm (3), parametric test with correlations 0.130435 (H1, H2) and 0.236433 (the other two pairs), p = Phi(-1.33), Phi(-4.656), Phi(-1.884), alpha 0.05: adjusted p = (0.091759, 0.000005, 0.057075), rejecting H2 only (z statistics here; the book uses t)', () => {
    const corr = [[1, 0.130435, 0.236433], [0.130435, 1, 0.236433], [0.236433, 0.236433, 1]], G = load(generatedTemplate('holm', 3));
    const r = closedAdj(G, [pnormUpper(1.33), pnormUpper(4.656), pnormUpper(1.884)], 0.05, 'parametric', { corr });
    if (rejLabels(G, r) !== 'H2') return 'rejected ' + rejLabels(G, r);
    return near(r.adj, [0.091759, 0.000005, 0.057075], 2e-6) || 'adjusted ' + r.adj.map(x => x.toFixed(6)).join(' ');
  });
  check('Dunnett (1955), Tables 1a and 1b, pp. 1117-1118: the parametric constant c for k = 3 and 4 equally weighted hypotheses with correlation 0.5 gives the one-sided critical values d = z(1 - c alpha / k): 2.062084 and 2.160333 at alpha 0.05, 2.684853 and 2.771565 at alpha 0.01', () => {
    const want = { '3,0.05': 2.062084, '4,0.05': 2.160333, '3,0.01': 2.684853, '4,0.01': 2.771565 };
    for (const key of Object.keys(want)) {
      const [k, a] = key.split(',').map(Number), R = eq(k, 0.5);
      const cr = closedTestCritical(floatGraph(load(generatedTemplate('holm', k))), a, 'parametric', { upscale: false, corrAt: (i, j) => R[i][j], rand: mulberry32(2011), cache: new Map() });
      const d = qnorm(1 - cr.crit[(1 << k) - 1].blocks[0].c * a / k);
      if (Math.abs(d - want[key]) > 1e-5) return `k ${k}, alpha ${a}: d ${d.toFixed(6)}`;
    }
    return true;
  });
  check('Xie (2012), section 4, one-sided analogue: weighted Holm (1/2, 2/5, 1/10), p = (0.015, 0.013, 0.0005), alpha 0.025, parametric test: with correlation 0.7, adjusted p = (0.023178, 0.023178, 0.004341); with correlation 0.99, (0.015796, 0.015796, 0.002694)', () => {
    const w = ['1/2', '2/5', '1/10'], G = mk(w, wHolm(w), null, 0.025), p = [0.015, 0.013, 0.0005];
    const r7 = closedAdj(G, p, 0.025, 'parametric', { corr: eq(3, 0.7) }); if (!near(r7.adj, [0.023178, 0.023178, 0.004341], 2e-6)) return 'rho 0.7: ' + r7.adj.map(x => x.toFixed(6)).join(' ');
    const r9 = closedAdj(G, p, 0.025, 'parametric', { corr: eq(3, 0.99) });
    return near(r9.adj, [0.015796, 0.015796, 0.002694], 2e-6) || 'rho 0.99: ' + r9.adj.map(x => x.toFixed(6)).join(' ');
  });
  check('Lawrence (2019), p. 1341: Holm (2) with two-sided p-values, alpha 0.05, closed Simes test (Hommel): p = (0.04, 0.04) rejects both; p = (0.04, 0.06) rejects neither', () => {
    const G = load(generatedTemplate('holm', 2)), a = closedAdj(G, [0.04, 0.04], 0.05, 'simes'), b = closedAdj(G, [0.04, 0.06], 0.05, 'simes');
    return (a.rejected.every(Boolean) && !b.rejected.some(Boolean)) || `rejected ${a.rejected.join()} and ${b.rejected.join()}`;
  });
  check('Maurer, Bretz and Xun (2023), p. 2791: parametric test on two hypotheses with equal weights and correlation 0, p = (0.012579, 0.9), alpha 0.025: the intersection has adjusted p 0.025000', () => {
    const r = closedAdj(load(generatedTemplate('holm', 2)), [0.012579, 0.9], 0.025, 'parametric', { corr: eq(2, 0) });
    const v = r.subsets.find(s => s.mask === 3).adjP; return Math.abs(v - 0.025) <= 1e-5 || 'intersection ' + v.toFixed(6);
  });
  /* 1.4.35: worked examples from the literature check of 4 December 2026 */
  const xbG = () => load(templateJSON('xiBrockmannFig1'));
  const xbCorr = () => {
    const n0 = 3344, n = [2263, 2284, 2170], r = (i, j) => Math.sqrt(n[i] / (n[i] + n0)) * Math.sqrt(n[j] / (n[j] + n0));
    return Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => (i === j ? 1 : (i < 3 && j < 3 ? r(i, j) : null))));
  };
  check('Xi and Brockmann (2026), Table 1 (p. 4): the template from their Fig. 1 (p. 3) gives the weights of the five intersections printed, to 3 decimals: I (0.2, 0.4, 0.4, then 0); without H2 (H1 0.228, H3 0.652, H6 0.108, H7 0.012); without H2 and H6 (0.228, 0.652, H7 0.12); without H2, H6 and H7 (0.228, 0.772); without H1 and H2 (H3 0.778, H4 0.064, H5 0.007, H6 0.137, H7 0.015); every other weight 0', () => {
    const G = xbG(), rows = [[[], [0.2, 0.4, 0.4, 0, 0, 0, 0, 0, 0]], [['H2'], [0.228, null, 0.652, 0, 0, 0.108, 0.012, 0, 0]], [['H2', 'H6'], [0.228, null, 0.652, 0, 0, null, 0.12, 0, 0]], [['H2', 'H6', 'H7'], [0.228, null, 0.772, 0, 0, null, null, 0, 0]], [['H1', 'H2'], [null, null, 0.778, 0.064, 0.007, 0.137, 0.015, 0, 0]]];
    for (const [out, want] of rows) {
      const st = after(G, out);
      for (let i = 0; i < 9; i++) {
        const q = st.w.get(G.nodes[i].id);
        if (want[i] === null ? q != null : !(q != null && Math.abs(Q.toNum(q) - want[i]) <= 0.0005)) return `without ${out.join(', ') || 'none'}: H${i + 1} ${q == null ? 'rejected' : Q.toNum(q).toFixed(4)}`;
      }
    }
    return true;
  });
  check('Xi and Brockmann (2026), Table 2 (p. 6), upper panel, and Table 4 (p. 7): one-sided α 0.0245; the parametric test on H1, H2 and H3 with correlation √(nᵢ/(nᵢ + n₀))·√(nⱼ/(nⱼ + n₀)), n₀ = 3344 and n = (2263, 2284, 2170) (p. 6), and Bonferroni on H4 to H9 (no correlation entered for them): the local levels of the five intersections match to 5 decimals (I: 0.00529, 0.01058, 0.01058; without H2: 0.00580, 0.01658, 0.00265, 0.00029; without H2 and H6: 0.00580, 0.01658, 0.00294; without H2, H6 and H7: 0.00579, 0.01962; without H1 and H2: 0.01905, 0.00156, 0.00017, 0.00335, 0.00037), and c = 1.03781 without H2', () => {
    const G = xbG(), corr = xbCorr(), a = 0.0245;
    const cr = closedTestCritical(floatGraph(G), a, 'parametric', { upscale: false, corrAt: (i, j) => corr[i][j], rand: mulberry32(2011), cache: new Map() });
    const lev = out => {
      let mask = 511; for (const k of out) mask &= ~(1 << (k - 1));
      const e = cr.crit[mask], v = Array(9).fill(0);
      for (const b of e.blocks) for (const i of b.b) v[i] = b.c * e.w[e.idx.indexOf(i)] * a;
      return { v, c: e.blocks.filter(b => b.b.length > 1).map(b => b.c) };
    };
    const rows = [[[], { 0: 0.00529, 1: 0.01058, 2: 0.01058 }], [[2], { 0: 0.00580, 2: 0.01658, 5: 0.00265, 6: 0.00029 }], [[2, 6], { 0: 0.00580, 2: 0.01658, 6: 0.00294 }], [[2, 6, 7], { 0: 0.00579, 2: 0.01962 }], [[1, 2], { 2: 0.01905, 3: 0.00156, 4: 0.00017, 5: 0.00335, 6: 0.00037 }]];
    for (const [out, want] of rows) {
      const { v } = lev(out);
      for (let i = 0; i < 9; i++) if (!out.includes(i + 1) && Math.abs(v[i] - (want[i] || 0)) > 5e-6) return `without ${out.map(k => 'H' + k).join(', ') || 'none'}: H${i + 1} ${v[i].toFixed(6)}`;
    }
    const c = lev([2]).c;
    return (c.length === 1 && Math.abs(c[0] - 1.03781) <= 5e-6) || 'c without H2: ' + c.join(', ');
  });
  check('Xi and Brockmann (2026), Tables 3 and 4 (pp. 6-7): the same tests with p = (0.01570, 0.010375, 0.15000, 0.00200, 0.00300, 0.00250, 0.01000, 0.06000, 0.03500) give adjusted p = (0.06489, 0.02405, 0.15000, 0.06489, 0.06489, 0.02405, 0.06483, 0.15000, 0.15000) to 5 decimals, and H2 and H6 are rejected', () => {
    const G = xbG(), p = [0.01570, 0.010375, 0.15, 0.002, 0.003, 0.0025, 0.01, 0.06, 0.035];
    const r = closedAdj(G, p, 0.0245, 'parametric', { corr: xbCorr() });
    if (rejLabels(G, r) !== 'H2,H6') return 'rejected ' + rejLabels(G, r);
    return near(r.adj, [0.06489, 0.02405, 0.15, 0.06489, 0.06489, 0.02405, 0.06483, 0.15, 0.15], 5e-6) || 'adjusted ' + f5(r.adj);
  });
  check('Xi and Brockmann (2026), Table 5 (p. 8), Bonferroni on the secondaries: marginal power 85% for H1 to H3, 75% for H4, H6 and H8, and 65% for H5, H7 and H9; correlation 0.4 between doses on the same endpoint, 0.3 between endpoints of the same dose and 0.12 otherwise; the parametric test on H1 to H3 with correlation 0.4 (p. 7); 100,000 runs with seed 2009: the local power of each hypothesis is within 0.006 of the printed value (0.72320, 0.79011, 0.80355, 0.40527, 0.27995, 0.49630, 0.35593, 0.57658, 0.43457, from 10⁶ runs)', () => {
    const G = xbG(), m = 9, a = 0.0245, ep = [0, 0, 0, 1, 2, 1, 2, 1, 2], dose = [0, 1, 2, 0, 0, 1, 1, 2, 2], R = new Float64Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : ep[i] === ep[j] ? 0.4 : dose[i] === dose[j] ? 0.3 : 0.12;
    const mean = Float64Array.from([85, 85, 85, 75, 65, 75, 65, 75, 65], x => qnorm(1 - a) + qnorm(x / 100));
    const ctx = { upscale: false, corrAt: (i, j) => (i < 3 && j < 3 && i !== j ? 0.4 : null), rand: mulberry32(2011), cache: new Map() };
    const fg = floatGraph(G), cr = closedTestCritical(fg, a, 'parametric', ctx), L = cholesky(R, m), norm = normalGen(mulberry32(2009)), n = 100000;
    const tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
    while (tally.n < n) simulateChunk(fg, mean, L, a, Math.min(5000, n - tally.n), norm, tally, null, (pp, out) => closedTestFast(m, cr.crit, pp, a, 'parametric', ctx, out));
    const got = tally.rej.map(x => x / n);
    return near(got, [0.72320, 0.79011, 0.80355, 0.40527, 0.27995, 0.49630, 0.35593, 0.57658, 0.43457], 0.006) || 'power ' + got.map(x => x.toFixed(4)).join(' ');
  });
  check('Huque, Alosh and Bhore (2011), Fig. 3 (pp. 620-621): the template of Fig. 3(a) updates as printed. After H1: H2 1/2, H3 1/2, H4 0 (Fig. 3(b)). After H1 and H2: H3 has all of α and passes 1 to H4 (Fig. 3(c)). After H1 and H3: H2 3/4 and H4 1/4, with weight 1 each way between them (Fig. 3(d))', () => {
    const G = load(templateJSON('huqueAloshBhoreFig3'));
    const b = after(G, ['H1']), c = after(G, ['H1', 'H2']), d = after(G, ['H1', 'H3']);
    const got = [wOf(G, b, 'H2'), wOf(G, b, 'H3'), wOf(G, b, 'H4'), wOf(G, c, 'H3'), wOf(G, c, 'H4'), gOf(G, c, 'H3', 'H4'), wOf(G, d, 'H2'), wOf(G, d, 'H4'), gOf(G, d, 'H2', 'H4'), gOf(G, d, 'H4', 'H2')].join(' ');
    return got === '1/2 1/2 0 1 0 1 3/4 1/4 1 1' || got;
  });
  const ordOf = (G, p, a) => runProcedure(stateFromGraph(G), pOfG(G, p), a).order.map(id => G.nodes.find(n => n.id === id).label).join(',');
  check('Bretz, Maurer and Maca (2014), Fig. 14.3 (p. 358) and pp. 358-359: α 0.025, weights (1/2, 1/2, 0); H1 and H2 each pass 1/2 to the other and 1/2 to H3, which passes nothing on; p = (0.015, 0.001, 0.1): H2 is rejected, then H1; adjusted p = (0.02, 0.002, 0.1)', () => {
    const G = mk(['1/2', '1/2', '0'], [[0, '1/2', '1/2'], ['1/2', 0, '1/2'], [0, 0, 0]], ['H1', 'H2', 'H3'], 0.025), p = [0.015, 0.001, 0.1];
    const ord = ordOf(G, p, 0.025), adj = closedAdj(G, p, 0.025, 'bonferroni').adj;
    if (ord !== 'H2,H1') return 'order ' + ord;
    return near(adj, [0.02, 0.002, 0.1], 1e-12) || 'adjusted ' + f5(adj);
  });
  check('Bretz, Maurer and Maca (2014), diabetes case study: the graph of Fig. 14.5 (p. 364) with g12 = g21 = 1/2, as in the transition matrix on p. 368; α 0.025, weights (1/2, 1/2, 0, 0); H1 passes 1/2 to H2 and to H3, H2 passes 1/2 to H1 and to H4, H3 passes 1 to H2, H4 passes 1 to H1; p = (0.1, 0.001, 0.0001, 0.005): only H2 and H4 are rejected, although p3 = 0.0001 (Fig. 14.8, p. 369); adjusted p = (0.1, 0.002, 0.1, 0.02) (p. 369)', () => {
    const G = mk(['1/2', '1/2', '0', '0'], [[0, '1/2', '1/2', 0], ['1/2', 0, 0, '1/2'], [0, 1, 0, 0], [1, 0, 0, 0]], ['H1', 'H2', 'H3', 'H4'], 0.025), p = [0.1, 0.001, 0.0001, 0.005];
    const ord = ordOf(G, p, 0.025), r = closedAdj(G, p, 0.025, 'bonferroni');
    if (ord !== 'H2,H4' || rejLabels(G, r) !== 'H2,H4') return `step-through ${ord}, closed test ${rejLabels(G, r)}`;
    return near(r.adj, [0.1, 0.002, 0.1, 0.02], 1e-12) || 'adjusted ' + f5(r.adj);
  });
  check('Bretz, Maurer and Maca (2014), pp. 372-373, Figs. 14.10 and 14.11: α 0.025, weights 1/3 each, p = (0.015, 0.001, 0.02). The fallback template gives adjusted p (0.045, 0.003, 0.03); the improved fallback I template, which is Fig. 14.11(a) with γ = 1/2 (Wiens and Dmitrienko, 2005), gives (0.03, 0.003, 0.03); the improved fallback II template, which is Fig. 14.11(b) (Hommel and Bretz, 2008), gives (0.0225, 0.003, 0.0225) as ε goes to 0 (ε = 10⁻⁹ here) and rejects all three', () => {
    const p = [0.015, 0.001, 0.02], run = (key, eps) => {
      const G = load(templateJSON(key));
      if (eps) { G.vars = Object.assign({}, G.vars || {}, { 'ε': Q.parse('1/1000000000') }); evaluateGraph(G); }
      return { G, r: closedAdj(G, p, 0.025, 'bonferroni') };
    };
    const want = [['fallback', [0.045, 0.003, 0.03], 'H2'], ['improvedFallbackI', [0.03, 0.003, 0.03], 'H2'], ['improvedFallbackII', [0.0225, 0.003, 0.0225], 'H1,H2,H3']];
    for (const [key, adj, rej] of want) {
      const { G, r } = run(key, key === 'improvedFallbackII');
      if (!near(r.adj, adj, 1e-6) || rejLabels(G, r) !== rej) return `${key}: adjusted ${f5(r.adj)}, rejected ${rejLabels(G, r)}`;
    }
    return true;
  });
  check('Bretz, Maurer and Maca (2014), Fig. 14.13 and p. 379: noninferiority (H1, H2) and then superiority (H3, H4) for a low and a high dose; weights (1/2, 1/2, 0, 0); H1 passes 1 to H3, H2 to H4, H3 to H2 and H4 to H1; the parametric test with correlation 1 between the two hypotheses of a dose (entered as 0.999999; the app takes no ±1) and 0.5 otherwise; p = (0.01, 0.02, 0.005, 0.5): H1 is rejected (0.01 ≤ 1.0783 × 0.0125 = 0.0135), then H3 and H2; H4 is not', () => {
    const G = mk(['1/2', '1/2', '0', '0'], [[0, 0, 1, 0], [0, 0, 0, 1], [0, 1, 0, 0], [1, 0, 0, 0]], ['H1', 'H2', 'H3', 'H4'], 0.025);
    const r1 = 0.999999, corr = [[1, 0.5, r1, 0.5], [0.5, 1, 0.5, r1], [r1, 0.5, 1, 0.5], [0.5, r1, 0.5, 1]];
    const r = closedAdj(G, [0.01, 0.02, 0.005, 0.5], 0.025, 'parametric', { corr });
    return rejLabels(G, r) === 'H1,H2,H3' || 'rejected ' + rejLabels(G, r) + ', adjusted ' + f5(r.adj);
  });
  /* every weight, then every nonzero edge, of a loaded template, exactly */
  const drawn = G => {
    const st = stateFromGraph(G), L = G.nodes.map(n => n.label);
    const edges = G.nodes.flatMap((a, i) => G.nodes.map((b, j) => { const q = getg(st, a.id, b.id); return i !== j && !Q.isZero(q) ? `${L[i]}>${L[j]} ${Q.exact(q)}` : ''; })).filter(Boolean);
    return G.nodes.map((n, i) => `${L[i]} ${Q.exact(st.w.get(n.id))}`).join(', ') + '; ' + edges.join(', ');
  };
  check('Cavender et al. (2027), Fig. 2 (p. 5): every weight and edge of the template is as printed. H1 has weight 1, the rest 0; H1 to H5 is a fixed sequence; H5 passes 1/2 to H6 and 1/2 to H7; H6 passes 1 to H7; H7 passes 0.999 to H6 and 0.001 to H8; H8 passes 1 to H6', () => {
    const got = drawn(load(templateJSON('cavenderFig2')));
    return got === 'H1 1, H2 0, H3 0, H4 0, H5 0, H6 0, H7 0, H8 0; H1>H2 1, H2>H3 1, H3>H4 1, H4>H5 1, H5>H6 1/2, H5>H7 1/2, H6>H7 1, H7>H6 999/1000, H7>H8 1/1000, H8>H6 1' || got;
  });
  check('Maher et al. (2026), online supplemental figure 1b: every weight and edge of the template is as printed. H1 2/3 and H2 1/3; H1 passes 1/4 to H2 and 3/4 to H3; H2 passes 1/2 to H3 and 1/2 to H4; H3 passes 1/2 to H2 and 1/2 to H7; H4 passes 1 to H8; H7 passes 1 to H2; H8 passes 1 to H1', () => {
    const got = drawn(load(templateJSON('maherSuppFig1b')));
    return got === 'H1 2/3, H2 1/3, H3 0, H4 0, H7 0, H8 0; H1>H2 1/4, H1>H3 3/4, H2>H3 1/2, H2>H4 1/2, H3>H2 1/2, H3>H7 1/2, H4>H8 1, H7>H2 1, H8>H1 1' || got;
  });
  check('Dmitrienko and Paux (2017), Procedure B2: the template has the weights W2 = (1, 0, 0, 0) and the transition matrix T2 of p. 128 (Fig. 2.12), with g1 = g2 = 1/2 by default. Its levels follow Fig. 2.13 (p. 130), checked at the defaults and at g1 = 1/4, g2 = 1/3: after H1, H2 has αg1 and H3 α(1 − g1); after H1 and H2, H4 has αg1(1 − g2) and H3 α(1 − g1 + g1g2); after H1, H2 and H4, H3 has α; after H1 and H3, H2 has α; after H1, H3 and H2, H4 has α', () => {
    const G = load(templateJSON('dmitrienkoB2')), lab = id => G.nodes.find(n => n.id === id).label;
    const exprs = G.edges.map(e => `${lab(e.from)}>${lab(e.to)} ${e.expr || Q.exact(e.g)}`).sort().join(', ');
    if (exprs !== 'H1>H2 g1, H1>H3 1-g1, H2>H3 g2, H2>H4 1-g2, H3>H2 1, H4>H3 1') return 'edges ' + exprs;
    const defs = ['g1', 'g2'].map(v => G.vars && G.vars[v] ? Q.exact(G.vars[v]) : '-').join(' ');
    if (defs !== '1/2 1/2') return 'defaults ' + defs;
    for (const [g1, g2, want] of [['1/2', '1/2', '1, 0, 0, 0; 1/2 1/2 0; 3/4 1/4; 1; 1 0; 1'], ['1/4', '1/3', '1, 0, 0, 0; 1/4 3/4 0; 5/6 1/6; 1; 1 0; 1']]) {
      G.vars = Object.assign({}, G.vars, { g1: Q.parse(g1), g2: Q.parse(g2) }); evaluateGraph(G);
      const st0 = stateFromGraph(G), b = after(G, ['H1']), c = after(G, ['H1', 'H2']), d = after(G, ['H1', 'H2', 'H4']), e = after(G, ['H1', 'H3']), f = after(G, ['H1', 'H3', 'H2']);
      const got = [G.nodes.map(n => Q.exact(st0.w.get(n.id))).join(', '), [wOf(G, b, 'H2'), wOf(G, b, 'H3'), wOf(G, b, 'H4')].join(' '), [wOf(G, c, 'H3'), wOf(G, c, 'H4')].join(' '), wOf(G, d, 'H3'), [wOf(G, e, 'H2'), wOf(G, e, 'H4')].join(' '), wOf(G, f, 'H4')].join('; ');
      if (got !== want) return `g1 = ${g1}, g2 = ${g2}: ${got}`;
    }
    return true;
  });
  /* ---------- Simultaneous confidence bounds (1.5.0, stage 4) ---------- */
  check('t distribution: upper quantiles match R qt() to a relative 1e-9 (df 1, 2, 3, 5, 9, 30 and 200; upper tail 0.25, 0.025, 0.0125, 0.001 and 1e-6), and the lower tail follows by symmetry', () => {
    const R = { 1: [1, 12.7062047362, 25.4516995794, 318.308838986, 318309.886174], 2: [0.816496580928, 4.30265272975, 6.20534681657, 22.3271247701, 707.105720516],
      3: [0.764892328404, 3.18244630528, 4.1765348461, 10.2145318524, 103.299467779], 5: [0.7266868438, 2.57058183564, 3.16338144975, 5.89342953136, 24.7710297204],
      9: [0.702722146751, 2.2621571628, 2.68501084682, 4.29680566273, 10.7201604099], 30: [0.682755693321, 2.0422724563, 2.3595624587, 3.38518486683, 5.87111712041],
      200: [0.675718411404, 1.97189622363, 2.25840318393, 3.13147981422, 4.89730210282] };
    const g = [0.25, 0.025, 0.0125, 0.001, 1e-6];
    for (const df of Object.keys(R)) for (let i = 0; i < g.length; i++) {
      const got = qtUpper(g[i], +df), want = R[df][i];
      if (Math.abs(got - want) > 1e-9 * want) return `df ${df}, upper tail ${g[i]}: ${got} against ${want}`;
      if (Math.abs(qtUpper(1 - g[i], +df) + got) > 1e-9 * want) return `df ${df}: lower tail ${1 - g[i]} is not minus the upper`;
    }
    return true;
  });
  check('t distribution: tail probabilities match R pt(lower.tail = FALSE) to a relative 1e-10, from 0.88 down to 1.2e-19', () => {
    const cases = [[2.5, 9, 0.0169309138415], [0.3, 1, 0.407226420922], [4, 3, 0.0140042280051], [-1.2, 30, 0.880234824555], [10, 200, 1.18874157221e-19]];
    for (const [t, df, want] of cases) { const got = ptUpper(t, df); if (Math.abs(got - want) > 1e-10 * want) return `t ${t}, df ${df}: ${got} against ${want}`; }
    return true;
  });
  const sbGraph = (w, edges) => {
    const o = generatedTemplate('holm', w.length);
    o.nodes.forEach((n, i) => { n.weight = w[i]; });
    o.edges = edges.map(([a, b, g]) => ({ from: o.nodes[a].id, to: o.nodes[b].id, weight: g }));
    return load(o);
  };
  const sbRun = (G, p, alpha, est, se, opts = {}, delta) => {
    const inp = new Map(G.nodes.map((n, i) => [n.id, { est: est[i], se: se[i], delta: delta ? delta[i] : 0 }]));
    const r = simultaneousBounds(G, pOfG(G, p), alpha, inp, opts);
    return { r, rej: G.nodes.map(n => (r.rejected.has(n.id) ? 1 : 0)).join(''), rows: G.nodes.map(n => r.rows.get(n.id)) };
  };
  const sbSE = [0.102, 0.097, 0.105];
  check('Schmidt and Brannath (2015), Tables 1 and 2, pp. 715-716, Scenario 1: fallback (1/2, 1/4, 1/4), alpha 0.025, estimates (0.240, 0.210, 0.385), SE (0.102, 0.097, 0.105): all rejected, simultaneous lower bounds (0.0114, 0, 0.1227)', () => {
    const est = [0.240, 0.210, 0.385], o = sbRun(sbGraph(['1/2', '1/4', '1/4'], [[0, 1, '1'], [1, 2, '1']]), est.map((e, i) => pnormUpper(e / sbSE[i])), 0.025, est, sbSE);
    const got = o.rows.map(x => x.bound), want = [0.0114, 0, 0.1227];
    return (o.rej === '111' && got.every((x, i) => Math.abs(x - want[i]) < 5e-5)) || `rejected ${o.rej}, bounds ${got.map(x => x.toFixed(4)).join(', ')}`;
  });
  check('Schmidt and Brannath (2015), Scenario 2: estimates (0.300, 0.190, 0.385), same SE: H1 and H3 rejected, H2 open at level 0.01875, bounds (0, -0.0118, 0)', () => {
    const est = [0.300, 0.190, 0.385], o = sbRun(sbGraph(['1/2', '1/4', '1/4'], [[0, 1, '1'], [1, 2, '1']]), est.map((e, i) => pnormUpper(e / sbSE[i])), 0.025, est, sbSE);
    const got = o.rows.map(x => x.bound), want = [0, -0.0118, 0];
    return (o.rej === '101' && Math.abs(o.rows[1].gamma - 0.01875) < 1e-12 && got.every((x, i) => Math.abs(x - want[i]) < 1e-4)) || `rejected ${o.rej}, H2 level ${o.rows[1].gamma}, bounds ${got.map(x => x.toFixed(4)).join(', ')}`;
  });
  check('Bretz et al. (2009), section 3.2 and Fig. 4, pp. 595-596: Holm(3), alpha 0.05, p = (0.02, 0.055, 0.012): H1 and H3 get the bound 0, and H2 its marginal bound at level 0.05', () => {
    const G = load(generatedTemplate('holm', 3)), p = [0.02, 0.055, 0.012], est = p.map(x => -qnorm(x)), o = sbRun(G, p, 0.05, est, [1, 1, 1]);
    const h2 = est[1] + qnorm(0.05);
    return (o.rej === '101' && o.rows[0].bound === 0 && o.rows[2].bound === 0 && Math.abs(o.rows[1].bound - h2) < 1e-12 && o.rows[1].gamma === 0.05) || `rejected ${o.rej}, bounds ${o.rows.map(x => x.bound).join(', ')}`;
  });
  check('Fixed sequence of two, alpha 0.025, p = (0.03, 0.001): nothing rejected; H1 gets its marginal bound at level 0.025 and H2, with no level left, minus infinity', () => {
    const G = load(generatedTemplate('fixed', 2)), p = [0.03, 0.001], est = p.map(x => -qnorm(x)), o = sbRun(G, p, 0.025, est, [1, 1]);
    return (o.rej === '00' && Math.abs(o.rows[0].bound - (est[0] + qnorm(0.025))) < 1e-12 && o.rows[1].bound === -Infinity) || `rejected ${o.rej}, bounds ${o.rows.map(x => x.bound).join(', ')}`;
  });
  check('gMCP vignette, section 3.1, and the simConfint example: Holm(3), alpha 0.025, t with 9 df, p = (0.0063, 0.02577, 0.01062): bounds (0, -0.0076001, 0) with SE = SD/sqrt(10); with the SE worked out from the p-values, as gMCP\'s second call does, (0, -0.007581, 0) as printed', () => {
    const G = load(generatedTemplate('holm', 3)), est = [0.860382, 0.9161474, 0.9732953], sd = [0.8759528, 1.291310, 0.8570892], p = [0.01260, 0.05154, 0.02124].map(x => x / 2);
    const a = sbRun(G, p, 0.025, est, sd.map(x => x / Math.sqrt(10)), { df: 9 }), b = sbRun(G, p, 0.025, est, est.map((e, i) => Math.abs(e / qtUpper(p[i], 9))), { df: 9 });
    const ok = (o, h2, tol) => o.rej === '101' && o.rows[0].bound === 0 && o.rows[2].bound === 0 && Math.abs(o.rows[1].bound - h2) < tol;
    return (ok(a, -0.0076001, 1e-7) && ok(b, -0.007581, 5e-7)) || `SE given ${a.rows.map(x => x.bound.toFixed(7)).join(', ')}; SE from p ${b.rows.map(x => x.bound.toFixed(7)).join(', ')}`;
  });
  check('Simultaneous bounds on 300 random graphs (normal and t): a bound lies beyond its null value only for a rejected hypothesis; a rejected one gets its null value, an open one its marginal bound at its final level, and all rejected the larger of the null value and the marginal bound at the initial level; smaller-is-better gives the mirror image', () => {
    let seed = 515; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 300; k++) {
      const m = 2 + (k % 4), o = generatedTemplate('holm', m);
      o.nodes.forEach(n => { n.weight = String(Math.floor(rnd() * 3)); });
      const tot = o.nodes.reduce((a, n) => a + +n.weight, 0) || 1; o.nodes.forEach(n => { n.weight = `${n.weight}/${tot}`; });
      o.edges = []; for (let i = 0; i < m; i++) { const raw = Array.from({ length: m }, (_, j) => (i === j ? 0 : Math.floor(rnd() * 3))); const rs = raw.reduce((a, b) => a + b, 0); raw.forEach((v, j) => { if (v) o.edges.push({ from: o.nodes[i].id, to: o.nodes[j].id, weight: `${v}/${rs}` }); }); }
      const G = load(o), alpha = k % 2 ? 0.05 : 0.025, df = k % 3 === 0 ? 3 + (k % 20) : null;
      const est = G.nodes.map(() => rnd() * 5 - 1), se = G.nodes.map(() => 0.3 + rnd() * 1.2), delta = G.nodes.map(() => rnd() - 0.5);
      const tail = v => (df == null ? pnormUpper(v) : ptUpper(v, df)), qu = g => (df == null ? -qnorm(g) : qtUpper(g, df));
      const p = est.map((e, i) => tail((e - delta[i]) / se[i]));
      const a = sbRun(G, p, alpha, est, se, { df }, delta), b = sbRun(G, p, alpha, est.map(x => -x), se, { df, direction: 'less' }, delta.map(x => -x));
      const fin = runProcedure(stateFromGraph(G), pOfG(G, p), alpha).final, all = a.r.all;
      for (let i = 0; i < m; i++) {
        const x = a.rows[i], rej = a.r.rejected.has(G.nodes[i].id);
        if (x.beyond && !rej) return `graph ${k}: an open hypothesis has a bound beyond its null value`;
        if (Math.abs(x.implied - p[i]) > 1e-12) return `graph ${k}: implied p differs`;
        const want = all ? Math.max(delta[i], est[i] - se[i] * qu(alpha * Q.toNum(G.nodes[i].w)))
          : rej ? delta[i] : (Q.toNum(fin.w.get(G.nodes[i].id) || Q.ZERO) > 0 ? est[i] - se[i] * qu(alpha * Q.toNum(fin.w.get(G.nodes[i].id))) : -Infinity);
        if (!(x.bound === want || Math.abs(x.bound - want) < 1e-12)) return `graph ${k}, hypothesis ${i + 1}: bound ${x.bound} against ${want}`;
        if (!(b.rows[i].bound === -x.bound || Math.abs(b.rows[i].bound + x.bound) < 1e-12) || b.rows[i].beyond !== x.beyond) return `graph ${k}: smaller-is-better is not the mirror image`;
      }
    }
    return true;
  });

  /* ---------- Sample size (1.6.0) ---------- */
  const ssCS = (m, r) => { const R = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) R[i * m + j] = i === j ? 1 : r; return R; };
  /* The pieces the Power tab hands to the simulation: float graph, Cholesky factor and tester (null for Bonferroni) */
  const ssSetup = (G, test, R) => {
    const m = G.nodes.length, fg = floatGraph(G), L = cholesky(R, m, true);
    if (test === 'bonferroni') return { fg, L, tester: null };
    const groups = [...new Set(G.nodes.map(n => n.group).filter(Boolean))].map(g => new Set(G.nodes.map((n, i) => (n.group === g ? i : -1)).filter(i => i >= 0)));
    const ctx = { upscale: false, corrAt: test === 'parametric' ? (i, j) => R[i * m + j] : () => null, groups, rand: mulberry32(2011), cache: new Map() };
    const cr = closedTestCritical(fg, G.alpha, test, ctx);
    return { fg, L, tester: (p, out) => closedTestFast(m, cr.crit, p, G.alpha, test, ctx, out) };
  };
  /* Successes at n in a Power tab pass: the same generator, seed and sum as the search, run straight through */
  const ssDirect = (s, d, f, n, nSim, success, alpha) => {
    const m = d.length, tally = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 };
    simulateChunk(s.fg, d.map((x, i) => x * Math.sqrt(n * f[i])), s.L, alpha, nSim, normalGen(mulberry32(2009)), tally, success, s.tester);
    return success ? tally.custom : tally.any;
  };
  check('Sample size (1.6.0), one hypothesis: effect 0.5, 1:1, alpha 0.025, target 80%, 10,000 trials. The range allowed by simulation error holds 63, the smallest n from the exact power Φ(0.5√(n/2) − z(0.975)) (2((z(0.975) + z(0.8))/0.5)² = 62.8), and power at 63 is within 3 standard errors of 0.8013; power at lo, n − 1, n and hi equals a Power tab pass with the same means, trial for trial', () => {
    const G = load(generatedTemplate('fixed', 1)), s = ssSetup(G, 'bonferroni', ssCS(1, 0));
    const r = sampleSizeRun({ fg: s.fg, alpha: 0.025, L: s.L, tester: null, d: [0.5], f: [0.5], success: null, target: 0.8, nSim: 10000 });
    if (!r.reached || !(r.range[0] <= 63 && 63 <= r.range[1])) return `n ${r.n}, range ${r.range}`;
    const p63 = sampleSizePowerAt(r, 63), ex = 1 - pnormUpper(0.5 * Math.sqrt(31.5) - qnorm(0.975));
    if (!(Math.abs(p63 - ex) < 3 * Math.sqrt(ex * (1 - ex) / 10000))) return `power at 63: ${p63} against ${ex}`;
    for (const n of [r.lo, r.n - 1, r.n, r.hi]) { const c = ssDirect(s, [0.5], [0.5], n, 10000, null, 0.025); if (c !== r.cum[n - r.lo]) return `at n = ${n}: ${r.cum[n - r.lo]} successes against ${c} in a Power tab pass`; }
    return (r.power >= 0.8 && r.prev && r.prev.power < 0.8) || `power ${r.power} at ${r.n}, ${r.prev && r.prev.power} at ${r.n - 1}`;
  });
  check('Sample size (1.6.0): on 16 graphs (Holm, fallback, random weights, an entangled graph, 2 to 4 hypotheses) with each test type (Bonferroni, weighted Simes, Simes within groups, parametric), random effects (some 0), shares, correlations and success rules (at least one; any or all of a chosen set), 1,000 trials: power at lo, the middle, n − 1, n and hi equals a Power tab pass with the same means, trial for trial; n is the smallest n in the bracket that reaches the target', () => {
    let seed = 1606; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const tests = ['bonferroni', 'simes', 'simes-groups', 'parametric'];
    for (let k = 0; k < 16; k++) {
      const m = 2 + (k % 3), test = tests[k % 4];
      let o = k === 15 ? entangledTemplateJSON('maurerFig2') : generatedTemplate(k % 2 ? 'fallback' : 'holm', m);
      if (k % 5 === 4) { const w = o.nodes.map(() => 1 + Math.floor(rnd() * 3)), t = w.reduce((a, b) => a + b, 0); o.nodes.forEach((n, i) => { n.weight = `${w[i]}/${t}`; }); }
      if (test === 'simes-groups') o.nodes.forEach((n, i) => { n.group = i < 2 ? 'A' : 'B'; });
      const G = load(o), mm = G.nodes.length, R = ssCS(mm, Math.round(rnd() * 8) / 10);
      const s = ssSetup(G, k === 15 ? 'bonferroni' : test, R);
      const d = G.nodes.map((_, i) => (i === mm - 1 && mm > 2 && k % 4 === 3 ? 0 : 0.1 + rnd() * 0.4)), f = G.nodes.map(() => [0.5, 0.25, 2 / 3][Math.floor(rnd() * 3)]);
      const success = k % 3 === 0 ? null : { idx: [0, 1].slice(0, 1 + (k % 2)), rule: k % 2 ? 'all' : 'any' };
      const target = [0.6, 0.8, 0.9][k % 3];
      const r = sampleSizeRun({ fg: s.fg, alpha: G.alpha, L: s.L, tester: s.tester, d, f, success, target, nSim: 1000 });
      if (!r.reached) return `graph ${k}: target not reached by ${r.nMax}`;
      for (const n of [r.lo, Math.floor((r.lo + r.hi) / 2), r.n - 1, r.n, r.hi]) {
        if (n < r.lo || n > r.hi) continue;
        const c = ssDirect(s, d, f, n, 1000, success, G.alpha);
        if (c !== r.cum[n - r.lo]) return `graph ${k} (${test}), n = ${n}: ${r.cum[n - r.lo]} successes against ${c} in a Power tab pass`;
      }
      if (!(r.cum[r.n - r.lo] >= target * 1000 && (r.n === r.lo || r.cum[r.n - 1 - r.lo] < target * 1000))) return `graph ${k}: n ${r.n} is not the smallest`;
      for (let j = 1; j < r.cum.length; j++) if (r.cum[j] < r.cum[j - 1]) return `graph ${k}: power falls between ${r.lo + j - 1} and ${r.lo + j}`;
    }
    return true;
  });
  check('Sample size (1.6.0): a target that cannot be reached (success needs every hypothesis and one has no effect) gives no n and the power at 1,000,000 per group; with large effects n is 1 and there is no n − 1; a negative effect, a share of 0 and targets of 0% and 100% are refused with a message', () => {
    const G = load(generatedTemplate('holm', 2)), s = ssSetup(G, 'bonferroni', ssCS(2, 0.5));
    const base = { fg: s.fg, alpha: 0.025, L: s.L, tester: null, f: [0.5, 0.5], nSim: 2000 };
    const r = sampleSizeRun(Object.assign({}, base, { d: [0.5, 0], success: { idx: [0, 1], rule: 'all' }, target: 0.8 }));
    if (r.reached || r.nMax !== 1000000 || !(r.power < 0.05)) return `reached ${r.reached}, nMax ${r.nMax}, power ${r.power}`;
    const b = sampleSizeRun(Object.assign({}, base, { d: [8, 8], success: null, target: 0.9 }));
    if (!(b.reached && b.n === 1 && b.prev === null)) return `large effects: n ${b.n}, prev ${JSON.stringify(b.prev)}`;
    const refused = sp => { try { sampleSizeJob(Object.assign({}, base, sp)); return false; } catch (err) { return /effect|share|target/.test(err.message); } };
    return (refused({ d: [-0.1, 0.5], target: 0.8 }) && refused({ d: [0.5, 0.5], f: [0.5, 0], target: 0.8 }) && refused({ d: [0.5, 0.5], target: 0 }) && refused({ d: [0.5, 0.5], target: 1 })) || 'a bad input was not refused';
  });
  /* 1.8.3: the size of ε. Families tested in sequence with Holm inside each, written as an ordinary graph with ε arrows:
     inside a family of m each arrow is (1 − ε)/(m − 1), and ε is shared equally over the next family. */
  const inSequence = sizes => {
    let k = 0; const fam = sizes.map(m => Array.from({ length: m }, () => k++)), edges = [];
    fam.forEach((A, f) => {
      const N = fam[f + 1];
      for (const a of A) {
        for (const b of A) if (a !== b) edges.push({ from: String(a), to: String(b), weight: N ? '0' : `1/${A.length - 1}`, expr: N ? `(1-ε)/${A.length - 1}` : undefined });
        if (N) for (const b of N) edges.push({ from: String(a), to: String(b), weight: '0', expr: `ε/${N.length}` });
      }
    });
    return deserializeGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: k }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < sizes[0] ? `1/${sizes[0]}` : '0', x: 0, y: 0 })), edges }, true).G;
  };
  check('Families of 3, 3, 2 and 2 hypotheses in sequence, Holm inside each, as an ordinary graph with ε arrows (the structure of Grayling et al., 2027, Fig. 1E, p. 4), α 0.025, p = (0.001, 0.002, 0.003; 0.2, 0.004, 0.005; 0.000002, 0.03; 0.04, 0.05). H4 keeps the second family open. With ε = 1/1000, H7 still has level 0.00001665 and is rejected; with ε = 1/1000000000 it is not, and the Test tab says so. With p = 0.02498 for H4 (above its level 0.024967 with ε = 1/1000, below 0.025) H4 is the one that changes', () => {
    const G = inSequence([3, 3, 2, 2]);
    const p = [0.001, 0.002, 0.003, 0.2, 0.004, 0.005, 0.000002, 0.03, 0.04, 0.05], pOf = id => p[+id];
    const labels = ids => ids.slice().sort((a, b) => a - b).map(id => 'H' + (+id + 1)).join(' ');
    const now = runProcedure(stateFromGraph(G), pOf, 0.025).order, H = smallEpsGraph(G);
    if (labels(now) !== 'H1 H2 H3 H5 H6 H7') return `ε = 1/1000 rejects ${labels(now)}`;
    if (!H || labels(runProcedure(stateFromGraph(H), pOf, 0.025).order) !== 'H1 H2 H3 H5 H6') return 'ε = 1/1000000000 does not reject H1 H2 H3 H5 H6';
    let st = stateFromGraph(G); for (const id of ['0', '1', '2', '4', '5']) st = rejectNode(st, id);
    const l7 = Q.toNum(st.w.get('6')) * 0.025, l4 = Q.toNum(st.w.get('3')) * 0.025;
    if (Math.abs(l7 - 0.00001665) > 1e-9 || Math.abs(l4 - 0.0249667) > 1e-8) return `levels of H7 and H4 ${l7}, ${l4}`;
    if (Q.exact(G.vars['ε']) !== '1/1000') return 'the graph itself changed';
    const d = epsDecides(G, pOf, now);
    if (!d || d.lost.join() !== 'H7' || d.gained.length) return `depends on ε: ${JSON.stringify(d)}`;
    p[3] = 0.02498;
    if (!(l4 < p[3] && p[3] < 0.025)) return `level of H4 ${l4}`;
    const e = epsDecides(G, pOf, runProcedure(stateFromGraph(G), pOf, 0.025).order);
    if (!e || e.gained.join() !== 'H4' || e.lost.length) return `with p = 0.02498 for H4: ${JSON.stringify(e)}`;
    p[3] = 0.2; p[6] = 0.01;
    return epsDecides(G, pOf, runProcedure(stateFromGraph(G), pOf, 0.025).order) === null || 'a line although nothing depends on ε';
  });
  /* 1.8.4: the sample size depends on the size of ε in the same way */
  check('Sample size and the size of ε (1.8.4), families of hypotheses in sequence with Holm inside each, 80% power, α 0.025, 10,000 trials. Families of 6, 2 and 2, effect 0.3 (0.2 for H4), correlation 0.5, H7 or H8: 340 per group with ε = 1/1000, but with ε = 1/1000000000 the power there is 69.8%, and 414 are needed. Families of 2 and 2, effects 0.4, 0.11, 0.38 and 0.31, correlation 0.3, H3 and H4: 495, and ε has to be 1e-30 to give the 1,307 of testing strictly in sequence. With no effect for H2 in families of 2 and 1, H3 has no such number. On improved parallel gatekeeping the size of ε makes no difference', () => {
    const run = (G, d, rho, success, nSim) => {
      const m = G.nodes.length, j = sampleSizeEpsJob({ fg: floatGraph(G), alpha: 0.025, L: cholesky(ssCS(m, rho), m, true), tester: null, d, f: d.map(() => 0.5), success, target: 0.8, nSim }, EPS_SMALLER.map(to => ({ to, fg: floatGraph(smallEpsGraph(G, to)) })), epsLimitGraph(G));
      while (!j.step(1e9)) { /* next pass */ }
      return j;
    };
    /* another browser's Math.log and Math.cos may move a trial or two */
    const about = (x, n) => Math.abs(x - n) <= Math.max(1, 0.002 * n), P = load(templateJSON('improvedParallel'));
    const a = run(inSequence([6, 2, 2]), Array.from({ length: 10 }, (_, i) => (i === 3 ? 0.2 : 0.3)), 0.5, { idx: [6, 7], rule: 'any' }, 10000);
    if (!about(a.result.n, 340) || !a.eps || a.eps.to !== '1/1000000000' || !about(a.eps.n, 414)) return `6, 2 and 2: ${a.result.n}, ${JSON.stringify(a.eps)}`;
    const b = run(inSequence([2, 2]), [0.4, 0.11, 0.38, 0.31], 0.3, { idx: [2, 3], rule: 'all' }, 10000);
    if (!about(b.result.n, 495) || !b.eps || b.eps.to !== '1e-30' || !about(b.eps.n, 1307)) return `2 and 2: ${b.result.n}, ${JSON.stringify(b.eps)}`;
    const c = run(inSequence([2, 1]), [0.3, 0, 0.3], 0.5, { idx: [2], rule: 'any' }, 2000), d = run(P, P.nodes.map(() => 0.3), 0.5, null, 2000);
    return (c.result.reached && c.eps && c.eps.to === null && c.eps.n === null && d.result.reached && d.eps === null) || `no effect for H2: ${JSON.stringify(c.eps)}; improved parallel gatekeeping: ${JSON.stringify(d.eps)}`;
  });
  return res;
}

/* Closed test in chunks so the page stays responsive; onProgress(done, total) */
/* Self-tests for entangled graphs (Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753), with the worked
   examples of the paper, Xi and Bretz (2019) and Guilbaud (2018). Levels are exact rationals; ε = 1/1000 throughout,
   so where the paper writes the ε → 0 limit (α/2 at step 3 of Fig. 3) the app shows (1 − ε)α/2. */
function runEntangledSelfTests() {
  const res = [];
  const check = (name, fn) => { try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); } catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); } };
  const load = o => deserializeGraph(o, false, 1).G;
  const byLabel = (G, l) => G.nodes.find(n => n.label === l).id;
  const pOfG = (G, p) => id => p[G.nodes.findIndex(n => n.id === id)];
  const lab = (G, ids) => ids.map(id => G.nodes.find(n => n.id === id).label).join(',');
  const lv = (G, st, l) => Q.toNum(st.w.get(byLabel(G, l)) || Q.ZERO) * G.alpha;
  const near = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol;
  /* Runs the procedure and records the combined levels before each rejection */
  const trace = (G, p) => {
    let st = stateFromGraph(G); const steps = [];
    for (;;) { const c = findCandidate(st, pOfG(G, p), G.alpha); const levels = Object.fromEntries(G.nodes.filter(n => st.ids.includes(n.id)).map(n => [n.label, lv(G, st, n.label)])); steps.push({ levels, reject: c ? G.nodes.find(n => n.id === c.id).label : null }); if (!c) break; st = rejectNode(st, c.id); }
    return steps;
  };
  const levelsAre = (got, want) => Object.keys(want).every(k => near(got[k], want[k], 1e-12)) || `levels ${JSON.stringify(got)}`;
  const F = () => load(entangledTemplateJSON('maurerFig2'));
  const pSec3 = [0.01, 0.022, 0.005, 0.012, 0.001];

  check('Maurer and Bretz (2013) Fig. 2 template loads as two components with c = (1/2, 1/2); G1 is their matrix on p. 1746', () => {
    const G = F(); if (!isEntangled(G) || G.ent.comps.length !== 2) return 'not two components';
    if (G.ent.c.map(Q.exact).join() !== '1/2,1/2') return 'c = ' + G.ent.c.map(Q.exact).join();
    const st = stateFromGraph(G), g1 = st.ent.comps[0].g, id = l => byLabel(G, l);
    const g = (a, b) => Q.exact(g1.get(gKey(id(a), id(b))) || Q.ZERO);
    const want = [['H1', 'H3', '1'], ['H2', 'H3', '1'], ['H3', 'H4', '999/1000'], ['H3', 'H5', '1/1000'], ['H4', 'H2', '1'], ['H5', 'H1', '0']];
    for (const [a, b, v] of want) if (g(a, b) !== v) return `${a} to ${b} is ${g(a, b)}`;
    const w1 = st.ent.comps[0].w, w2 = st.ent.comps[1].w;
    return (Q.exact(w1.get(id('H1'))) === '1' && Q.exact(w2.get(id('H2'))) === '1' && Q.exact(st.w.get(id('H1'))) === '1/2' && Q.exact(st.w.get(id('H3'))) === '0') || 'weights wrong';
  });
  check('Self-test B. Maurer and Bretz (2013) Fig. 3, p. 1747: the section 3.1 p-values on the entangled graph reject H1, H3, H4, H2, H5 in that order, all five, at levels 0.0125, 0.0125, (1−ε)0.0125, 0.0249875, 0.0249875', () => {
    const G = F(), t = trace(G, pSec3);
    if (t.map(x => x.reject).join(',') !== 'H1,H3,H4,H2,H5,') return 'order ' + t.map(x => x.reject).join(',');
    let r;
    if ((r = levelsAre(t[0].levels, { H1: 0.0125, H2: 0.0125, H3: 0, H4: 0, H5: 0 })) !== true) return 'step 0 ' + r;
    if ((r = levelsAre(t[1].levels, { H2: 0.0125, H3: 0.0125, H4: 0, H5: 0 })) !== true) return 'step 1 ' + r;
    if ((r = levelsAre(t[2].levels, { H2: 0.0125, H4: 0.0124875, H5: 0.0000125 })) !== true) return 'step 2 ' + r;
    if ((r = levelsAre(t[3].levels, { H2: 0.0249875, H5: 0.0000125 })) !== true) return 'step 3 ' + r;
    if ((r = levelsAre(t[4].levels, { H5: 0.0249875 })) !== true) return 'step 4 ' + r;
    const oa = orderAnalysis(stateFromGraph(G), pOfG(G, pSec3), 0.025);
    return (oa.finals.length === 1 && oa.finals[0].length === 5) || 'final set depends on the order';
  });
  check('Self-test B (contrast). The Fig. 1(a) single graph on the same p-values rejects only H1, H3, H5: the memory of the pairing {H1, H4} is what the entangled graph adds', () => {
    const o = { format: 'multiplicity-graph', alpha: 0.025, nodes: ['H1', 'H2', 'H3', 'H4', 'H5'].map((l, i) => ({ id: String(i), label: l, weight: i < 2 ? '1/2' : '0', x: 0, y: 0 })), edges: [[0, 2, '1'], [1, 2, '1'], [2, 3, '1/2'], [2, 4, '1/2']].map(r => ({ from: String(r[0]), to: String(r[1]), weight: r[2] })) };
    const G = load(o), r = runProcedure(stateFromGraph(G), pOfG(G, pSec3), 0.025);
    return lab(G, r.order) === 'H1,H3,H5' || 'rejected ' + lab(G, r.order);
  });
  check('Self-test C. Maurer and Bretz (2013) Fig. 4(b), p. 1748: the two fixed sequences (H1 H3 H4 H2 H5 and H2 H3 H5 H1 H4, c = 1/2 each) reject the same five in the same order at levels 1/80, 1/80, 1/80, 1/40, 1/40 (the Fig. 2 levels with ε = 0)', () => {
    const G = load(entangledTemplateJSON('maurerFig4')), t = trace(G, pSec3);
    if (t.map(x => x.reject).join(',') !== 'H1,H3,H4,H2,H5,') return 'order ' + t.map(x => x.reject).join(',');
    const got = t.slice(0, 5).map(x => x.levels[x.reject]);
    return got.every((v, k) => near(v, [1 / 80, 1 / 80, 1 / 80, 1 / 40, 1 / 40][k])) || 'levels ' + got.join(' ');
  });
  check('Self-test D. Maurer and Bretz (2013) Fig. 5, p. 1749, with γ1 = γ2 = 1/2: rejects H1 at 1/80, then H3 at 0.00625; H2 stays at 0.01875 and H4 at (1−ε)0.00625, so only H1 and H3 are rejected. With γ1 = γ2 = 1 it is the Fig. 2 graph again', () => {
    /* γ is a symbolic weight; a new variable defaults to 1/2 */
    const fig5 = () => entangledJSON({ nodes: [['H1', 0, 0], ['H2', 300, 0], ['H3', 150, 190], ['H4', 0, 380], ['H5', 300, 380]], c: ['1/2', '1/2'], comps: [
      { w: ['1', '0', '0', '0', '0'], edges: [[0, 1, '1-γ'], [0, 2, 'γ'], [1, 2, '1'], [2, 3, '1-ε'], [2, 4, 'ε'], [3, 1, '1']] },
      { w: ['0', '1', '0', '0', '0'], edges: [[1, 0, '1-γ'], [1, 2, 'γ'], [0, 2, '1'], [2, 4, '1-ε'], [2, 3, 'ε'], [4, 0, '1']] }] });
    const G = load(fig5()); if (Q.exact(G.vars['γ']) !== '1/2') return 'γ default ' + Q.exact(G.vars['γ']);
    const t = trace(G, pSec3);
    if (t.map(x => x.reject).join(',') !== 'H1,H3,') return 'order ' + t.map(x => x.reject).join(',');
    let r;
    if ((r = levelsAre(t[1].levels, { H2: 0.01875, H3: 0.00625, H4: 0, H5: 0 })) !== true) return 'step 1 ' + r;
    if ((r = levelsAre(t[2].levels, { H2: 0.01875, H4: 0.00624375, H5: 0.00000625 })) !== true) return 'step 2 ' + r;
    const G1 = load(fig5()); G1.vars['γ'] = Q.ONE; evaluateGraph(G1);
    const t1 = trace(G1, pSec3);
    return t1.map(x => x.reject).join(',') === 'H1,H3,H4,H2,H5,' || 'gamma = 1 order ' + t1.map(x => x.reject).join(',');
  });
  const kOfM = entangledKOfM;
  check('Self-test E. Maurer and Bretz (2013) section 5.3.2 and Fig. 6, p. 1751, at least 3 of 4 primaries, α 0.05: Holm on the primaries until three are rejected, the fourth at 3α/4, H5 at α/4 if the fourth is retained and at α if rejected', () => {
    const G = load(kOfM(4, 3, 0.05));
    if (G.ent.comps.length !== 4) return 'components ' + G.ent.comps.length;
    let t = trace(G, [0.01, 0.01, 0.01, 0.04, 0.01]), r;
    if (t.map(x => x.reject).join(',') !== 'H1,H2,H3,H5,') return 'case 1 order ' + t.map(x => x.reject).join(',');
    if ((r = levelsAre(t[0].levels, { H1: 0.0125, H2: 0.0125, H3: 0.0125, H4: 0.0125, H5: 0 })) !== true) return 'case 1 step 0 ' + r;
    if ((r = levelsAre(t[1].levels, { H2: 0.05 / 3, H3: 0.05 / 3, H4: 0.05 / 3, H5: 0 })) !== true) return 'case 1 step 1 ' + r;
    if ((r = levelsAre(t[2].levels, { H3: 0.025, H4: 0.025, H5: 0 })) !== true) return 'case 1 step 2 ' + r;
    if ((r = levelsAre(t[3].levels, { H4: 0.0375, H5: 0.0125 })) !== true) return 'case 1 step 3 ' + r;
    t = trace(G, [0.01, 0.01, 0.01, 0.03, 0.04]);
    if (t.map(x => x.reject).join(',') !== 'H1,H2,H3,H4,H5,') return 'case 2 order ' + t.map(x => x.reject).join(',');
    if ((r = levelsAre(t[4].levels, { H5: 0.05 })) !== true) return 'case 2 step 4 ' + r;
    t = trace(G, [0.01, 0.01, 0.03, 0.03, 0.001]);
    if (t.map(x => x.reject).join(',') !== 'H1,H2,') return 'case 3 order ' + t.map(x => x.reject).join(',');
    return levelsAre(t[2].levels, { H3: 0.025, H4: 0.025, H5: 0 });
  });
  check('Self-test F. Maurer and Bretz (2013) Appendix A, p. 1752: Holm on three hypotheses as the six fixed sequences with c = 1/6 matches the Holm graph step for step; two components with one transition matrix reduce to the single graph with weights sum of c_h w_h', () => {
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const six = entangledJSON({ alpha: 0.05, nodes: [['H1', 0, 0], ['H2', 200, 0], ['H3', 400, 0]], c: perms.map(() => '1/6'), comps: perms.map(pm => { const w = ['0', '0', '0']; w[pm[0]] = '1'; return { w, edges: [[pm[0], pm[1], '1'], [pm[1], pm[2], '1']] }; }) });
    const G = load(six), H = load(generatedTemplate('holm', 3)); H.alpha = 0.05;
    const p = [0.01, 0.02, 0.03], a = trace(G, p), b = trace(H, p);
    if (a.map(x => x.reject).join() !== b.map(x => x.reject).join()) return 'orders differ';
    for (let k = 0; k < a.length; k++) for (const l of Object.keys(a[k].levels)) if (!near(a[k].levels[l], b[k].levels[l])) return `step ${k} level of ${l}: ${a[k].levels[l]} vs ${b[k].levels[l]}`;
    if (isAlphaExhaustive(G) !== true) return 'six sequences not exhaustive';
    const W1 = closureWeights(floatGraph(G)), W2 = closureWeights(floatGraph(H));
    for (let i = 0; i < W1.length; i++) if (!near(W1[i], W2[i], 1e-12)) return 'closure weights differ at ' + i;
    const same = load(entangledJSON({ nodes: [['H1', 0, 0], ['H2', 200, 0], ['H3', 400, 0]], c: ['1/2', '1/2'], comps: [{ w: ['1', '0', '0'], edges: [[0, 1, '1/2'], [0, 2, '1/2'], [1, 2, '1'], [2, 1, '1']] }, { w: ['0', '1', '0'], edges: [[0, 1, '1/2'], [0, 2, '1/2'], [1, 2, '1'], [2, 1, '1']] }] }));
    const col = entCollapse(same); if (!col) return 'collapse refused';
    if (col.nodes.map(n => n.weight).join() !== '1/2,1/2,0' || col.ent) return 'collapsed weights ' + col.nodes.map(n => n.weight).join();
    const Gc = load(col), q = [0.011, 0.012, 0.001];
    if (lab(same, runProcedure(stateFromGraph(same), pOfG(same, q), 0.025).order) !== lab(Gc, runProcedure(stateFromGraph(Gc), pOfG(Gc, q), 0.025).order)) return 'collapsed graph rejects differently';
    const different = F();
    return entCollapse(different) === null || 'Fig. 2 should not collapse';
  });
  check('Self-test G. Guilbaud (2018) Example 11 and Fig. 5(b), p. 230, at least 2 of 3 primaries, α 0.05: p = (0.01, 0.02, 0.04, 0.015) rejects H1, H2 and H4 with H3 retained at 1/30; (0.01, 0.01, 0.01, 0.04) rejects all four, H4 at 1/20; (0.01, 0.03, 0.04, 0.001) rejects H1 only', () => {
    const G = load(kOfM(3, 2, 0.05));
    if (G.ent.comps.length !== 3) return 'components ' + G.ent.comps.length;
    let t = trace(G, [0.01, 0.02, 0.04, 0.015]), r;
    if (t.map(x => x.reject).join(',') !== 'H1,H2,H4,') return 'case 1 order ' + t.map(x => x.reject).join(',');
    if ((r = levelsAre(t[0].levels, { H1: 1 / 60, H2: 1 / 60, H3: 1 / 60, H4: 0 })) !== true) return 'case 1 step 0 ' + r;
    if ((r = levelsAre(t[1].levels, { H2: 1 / 40, H3: 1 / 40, H4: 0 })) !== true) return 'case 1 step 1 ' + r;
    if ((r = levelsAre(t[2].levels, { H3: 1 / 30, H4: 1 / 60 })) !== true) return 'case 1 step 2 ' + r;
    t = trace(G, [0.01, 0.01, 0.01, 0.04]);
    if (t.map(x => x.reject).join(',') !== 'H1,H2,H3,H4,') return 'case 2 order ' + t.map(x => x.reject).join(',');
    if ((r = levelsAre(t[3].levels, { H4: 1 / 20 })) !== true) return 'case 2 step 3 ' + r;
    t = trace(G, [0.01, 0.03, 0.04, 0.001]);
    return t.map(x => x.reject).join(',') === 'H1,' || 'case 3 order ' + t.map(x => x.reject).join(',');
  });
  check('Self-test H. Xi and Bretz (2019) section 5.1 and Fig. 5, pp. 5275-5276: closed weighted Simes on the entangled parallel gatekeeping graph (γ = 1/2) with p = (0.01, 0.015, 0.011, 0.03) at α 0.025 rejects H1, H2, H3 but not H4; the intersection weights are those of their Table 3 shape, {H2, H3, H4} = (3/4, 1/8, 1/8)', () => {
    const o = entangledJSON({ nodes: [['H1', 0, 0], ['H2', 300, 0], ['H3', 0, 220], ['H4', 300, 220]], c: ['1/2', '1/2'], comps: [
      { w: ['1/2', '1/2', '0', '0'], edges: [[0, 1, '1'], [1, 0, '1-ε'], [1, 2, 'ε/2'], [1, 3, 'ε/2'], [2, 3, '1'], [3, 2, '1']] },
      { w: ['1/2', '1/2', '0', '0'], edges: [[0, 2, '1/2'], [0, 3, '1/2'], [1, 2, '1/2'], [1, 3, '1/2'], [2, 3, '1'], [3, 2, '1']] }] });
    const G = load(o), p = [0.01, 0.015, 0.011, 0.03];
    const r = closedTest(floatGraph(G), p, 0.025, 'simes', { upscale: false });
    if (r.rejected.join() !== 'true,true,true,false') return 'rejected ' + r.rejected.join();
    const W = r.W, m = 4, wOf = (mask, i) => W[mask * m + i];
    const full = 15, m234 = 14, m134 = 13, m34 = 12;
    if (!near(wOf(full, 0), 0.5) || !near(wOf(full, 1), 0.5) || !near(wOf(full, 2), 0) || !near(wOf(full, 3), 0)) return 'full set weights';
    if (!near(wOf(m234, 1), 0.75) || !near(wOf(m234, 2), 0.125) || !near(wOf(m234, 3), 0.125)) return '{H2,H3,H4} weights ' + [1, 2, 3].map(i => wOf(m234, i)).join();
    if (!near(wOf(m134, 0), 0.74975) || !near(wOf(m134, 2), 0.125125)) return '{H1,H3,H4} weights ' + [0, 2, 3].map(i => wOf(m134, i)).join();
    if (!near(wOf(m34, 2), 0.5) || !near(wOf(m34, 3), 0.5)) return '{H3,H4} weights';
    const b = runProcedure(stateFromGraph(G), pOfG(G, p), 0.025);
    return lab(G, b.order.slice().sort()) === 'H1,H2,H3' || 'Bonferroni rejected ' + lab(G, b.order);
  });
  check('Self-test I. At least k of m (Maurer and Bretz, 2013, section 5.3.2, p. 1751; Robertson, Wason and Bretz, 2020, Table 4, p. 3148): after H1 to Hk are rejected the secondary holds 1/C(m, k) and each remaining primary (1 − 1/C(m, k))/(m − k); after r ≥ k rejections the secondary holds C(r, k)/C(m, k); the template note states the same levels (3 of 4: 3α/4 and α/4)', () => {
    const choose = (n, r) => { let x = 1; for (let i = 1; i <= r; i++) x = (x * (n - r + i)) / i; return x; };
    const said = { '4,3': ['α/4', '3α/4'], '4,2': ['α/6', '5α/12'], '3,2': ['α/3', '2α/3'], '4,1': ['α/4', 'α/4'], '6,3': ['α/20', '19α/60'] };
    for (const [m, k] of [[3, 1], [3, 2], [4, 1], [4, 2], [4, 3], [5, 2], [6, 3], [6, 5]]) {
      const o = kOfM(m, k, 0.025), G = load(o), ids = G.nodes.map(n => n.id), sec = ids[m], C = choose(m, k);
      let st = stateFromGraph(G);
      for (let r = 1; r <= m; r++) {
        st = rejectNode(st, ids[r - 1]);
        if (r < k) continue;
        if (!near(Q.toNum(st.w.get(sec)), choose(r, k) / C)) return `${k} of ${m}, r = ${r}: secondary ${Q.exact(st.w.get(sec))}`;
        if (r === k) for (let i = k; i < m; i++) if (!near(Q.toNum(st.w.get(ids[i])), (1 - 1 / C) / (m - k))) return `${k} of ${m}: H${i + 1} ${Q.exact(st.w.get(ids[i]))}`;
      }
      const s = said[m + ',' + k];
      if (s && !(o.note.includes(`= ${s[0]} and each remaining primary`) && o.note.includes(`= ${s[1]}. Each further`))) return `${k} of ${m}: the note does not state ${s.join(' and ')}`;
    }
    return true;
  });
  check('Entangled JSON (version 2) and the share link round-trip every component, c, ε expressions and the active component; the top-level graph is component 1', () => {
    const G = F(); entLoad(G, 1);
    const o = serializeGraph(G);
    if (o.version !== 2 || !o.ent || o.ent.active !== 1 || o.ent.comps.length !== 2) return 'serialise';
    if (o.nodes[0].weight !== '1' || o.nodes[1].weight !== '0') return 'top level is not component 1';
    const back = load(o);
    if (!isEntangled(back) || back.ent.active !== 1) return 'active lost';
    if (JSON.stringify(serializeGraph(back).ent) !== JSON.stringify(o.ent)) return 'JSON round trip changed the components';
    const link = load(decodeShare(encodeShare(G)));
    if (JSON.stringify(serializeGraph(link).ent) !== JSON.stringify(o.ent)) return 'share link changed the components';
    if (JSON.stringify(serializeGraph(link).edges) !== JSON.stringify(o.edges)) return 'share link changed the edges';
    const r1 = lab(G, runProcedure(stateFromGraph(G), pOfG(G, pSec3), 0.025).order), r2 = lab(link, runProcedure(stateFromGraph(link), pOfG(link, pSec3), 0.025).order);
    if (r1 !== r2) return 'link rejects differently';
    const v1 = load(Object.assign({}, o, { ent: undefined }));
    return (!isEntangled(v1) && v1.nodes.map(n => Q.exact(n.w)).join() === '1,0,0,0,0') || 'older reader would not get component 1';
  });
  check('Entangled validation and exhaustiveness: Fig. 2 gets only the two leaf warnings (H5 in graph 1, H4 in graph 2). With ε = 1/1000 it is not exactly alpha-exhaustive (the intersection {H2} of graph 1 has weight 1 − ε, the ε share lost at the leaf H5); the ε-free Fig. 4(b) form is. c summing to more than 1 is an error; a component with weights summing to less than 1 is reported with its number', () => {
    const G = F();
    const v0 = validateGraph(G, q => Q.fmt(q));
    if (v0.length !== 2 || !v0.every(x => x.level === 'warn') || !/^Graph 1: H5 has no outgoing/.test(v0[0].text) || !/^Graph 2: H4 has no outgoing/.test(v0[1].text)) return 'Fig. 2 validation: ' + v0.map(v => v.text).join('; ');
    if (isAlphaExhaustive(G) !== false) return 'Fig. 2 with a real ε should not be exhaustive';
    const W1 = closureWeights(floatGraph(entViewGraph(G, 0))), i2 = G.nodes.findIndex(n => n.label === 'H2');
    if (!near(W1[(1 << i2) * 5 + i2], 0.999, 1e-12)) return '{H2} weight in graph 1 is ' + W1[(1 << i2) * 5 + i2];
    const G4 = load(entangledTemplateJSON('maurerFig4'));
    if (isAlphaExhaustive(G4) !== true) return 'Fig. 4(b) not exhaustive';
    const v4 = validateGraph(G4, q => Q.fmt(q));
    if (v4.length !== 2 || !v4.every(x => x.level === 'warn' && /no outgoing/.test(x.text))) return 'Fig. 4(b) validation: ' + v4.map(v => v.text).join('; ');
    G.ent.c = [Q.parse('3/4'), Q.parse('1/2')];
    const v = validateGraph(G, q => Q.fmt(q)); if (!v.some(x => x.level === 'error' && /add up to 5\/4/.test(x.text))) return 'c sum not reported';
    if (isAlphaExhaustive(G) !== false) return 'c sum 5/4 called exhaustive';
    const H = F(); H.ent.comps[1].w[H.nodes[1].id] = Q.parse('1/2');
    const vh = validateGraph(H, q => Q.fmt(q));
    if (!vh.some(x => /^Graph 2: Initial weights add up to 1\/2/.test(x.text))) return 'component 2 shortfall not reported: ' + vh.map(x => x.text).join('; ');
    return isAlphaExhaustive(H) === false || 'shortfall called exhaustive';
  });
  check('Float shortcut, exact step-through and closed Bonferroni agree on 200 random entangled graphs (m 2 to 5, 2 or 3 components); the final set does not depend on the rejection order', () => {
    let seed = 2013; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    for (let t = 0; t < 200; t++) {
      const m = ri(2, 5), n = ri(2, 3), alpha = 0.05;
      const comps = Array.from({ length: n }, () => {
        const raw = Array.from({ length: m }, () => (rnd() < 0.3 ? 0 : ri(1, 5))); if (raw.every(v => !v)) raw[ri(0, m - 1)] = 1;
        const tot = raw.reduce((a, b) => a + b, 0);
        const edges = [];
        for (let i = 0; i < m; i++) { const row = Array.from({ length: m }, (_, j) => (i === j || rnd() < 0.3 ? 0 : ri(1, 4))); const rs = row.reduce((a, b) => a + b, 0) || 1; row.forEach((v, j) => { if (v) edges.push([i, j, `${v}/${rs}`]); }); }
        return { w: raw.map(v => `${v}/${tot}`), edges };
      });
      const cr = Array.from({ length: n }, () => ri(1, 4)), ct = cr.reduce((a, b) => a + b, 0);
      const G = load(entangledJSON({ alpha, nodes: Array.from({ length: m }, (_, i) => [`H${i + 1}`, i * 100, 0]), c: cr.map(v => `${v}/${ct}`), comps }));
      const p = Array.from({ length: m }, () => rnd() * 0.08), pOf = pOfG(G, p);
      const exact = new Set(runProcedure(stateFromGraph(G), pOf, alpha).order.map(id => G.nodes.findIndex(x => x.id === id)));
      const out = new Uint8Array(m); runShortcut(floatGraph(G), Float64Array.from(p), alpha, out);
      for (let i = 0; i < m; i++) if (!!out[i] !== exact.has(i)) return `float vs exact at graph ${t}`;
      const ct2 = closedTest(floatGraph(G), p, alpha, 'bonferroni', { upscale: false });
      for (let i = 0; i < m; i++) if (ct2.rejected[i] !== exact.has(i)) return `closed test vs exact at graph ${t}`;
      const oa = orderAnalysis(stateFromGraph(G), pOf, alpha);
      if (oa.finals.length !== 1) return `order-dependent final set at graph ${t}`;
      const adj = adjustedPValues(stateFromGraph(G), pOf);
      for (let i = 0; i < m; i++) if ((adj.get(G.nodes[i].id) <= alpha * (1 + 1e-9)) !== exact.has(i)) return `adjusted p vs exact at graph ${t}`;
    }
    return true;
  });
  check('gMCP code import: the source of Entangled1Maurer2012() (rbind with "1-\\epsilon", reused variables m and weights, new("graphMCP"), new("entangledMCP")) parses to the Fig. 2 template; an inline new("entangledMCP") works; code without one is refused', () => {
    const code = ['library(gMCP)', 'm <- rbind(H1=c(0, 0, 1, 0, 0), H2=c(0, 0, 1, 0, 0), H3=c(0, 0, 0, "1-\\epsilon", "\\epsilon"), H4=c(0, 1, 0, 0, 0), H5=c(0, 0, 0, 0, 0))', 'weights <- c(1, 0, 0, 0, 0)', 'graph1 <- new("graphMCP", m=m, weights=weights)',
      'm <- rbind(H1=c(0, 0, 1, 0, 0), H2=c(0, 0, 1, 0, 0), H3=c(0, 0, 0, "\\epsilon", "1-\\epsilon"), H4=c(0, 0, 0, 0, 0), H5=c(1, 0, 0, 0, 0))', 'weights <- c(0, 1, 0, 0, 0)', 'graph2 <- new("graphMCP", m=m, weights=weights)',
      'graph <- new("entangledMCP", subgraphs=list(graph1,graph2), weights=c(0.5,0.5))'].join('\n');
    const r = parseEntangledR(code);
    if (r.m !== 5 || r.names.join() !== 'H1,H2,H3,H4,H5' || r.c.join() !== '1/2,1/2' || r.comps.length !== 2) return 'shape ' + JSON.stringify([r.m, r.names, r.c]);
    if (r.comps[0].rows[2].join() !== '0,0,0,1-ε,ε' || r.comps[1].rows[4].join() !== '1,0,0,0,0' || r.comps[1].w.join() !== '0,1,0,0,0') return 'values ' + JSON.stringify(r.comps);
    const o = entangledJSON({ nodes: r.names.map((nm, i) => [nm, i * 100, 0]), c: r.c, comps: r.comps.map(cs => ({ w: cs.w, edges: cs.rows.flatMap((row, i) => row.map((v, j) => (i !== j && v !== '0' ? [i, j, v] : null)).filter(Boolean)) })) });
    const G = load(o), t = trace(G, pSec3);
    if (t.map(x => x.reject).join(',') !== 'H1,H3,H4,H2,H5,') return 'imported graph rejects ' + t.map(x => x.reject).join(',');
    const r2 = parseEntangledR('new("entangledMCP", subgraphs = list(new("graphMCP", m = matrix(c(0, 1, 1, 0), nrow = 2), weights = c(1, 0)), new("graphMCP", m = matrix(c(0, 1, 1, 0), nrow = 2), weights = c(0, 1))), weights = c(1/2, 1/2))');
    if (r2.m !== 2 || r2.comps[1].w.join() !== '0,1') return 'inline form';
    try { parseEntangledR('x <- c(1, 2)'); return 'no entangledMCP should be refused'; } catch (e) { if (!/entangledMCP/.test(e.message)) return 'wrong message: ' + e.message; }
    return true;
  });
  check('gMCP code import of the app\'s own export (1.4.29): the gMCP export of each entangled template (rownames and colnames, matrix2graph(), generateWeights()) reads back to the same names, component weights, weights and transitions, ε as 1/1000, and the Fig. 2 graph read back rejects H1, H3, H4, H2, H5 as the template does', () => {
    for (const key of Object.keys(ENTANGLED_TEMPLATES)) {
      const G = load(entangledTemplateJSON(key)), r = parseEntangledR(exportGMCPEntangled(G));
      if (r.names.join() !== G.nodes.map(n => n.label).join()) return `${key}: names ${r.names.join()}`;
      if (r.c.some((s, h) => !Q.eq(Q.parse(s), G.ent.c[h]))) return `${key}: c ${r.c.join()}`;
      for (let h = 0; h < G.ent.comps.length; h++) {
        const v = entViewGraph(G, h), rows = matrixRows(v, q => q);
        if (r.comps[h].w.some((s, i) => !Q.eq(Q.parse(s), v.nodes[i].w))) return `${key}, graph ${h + 1}: weights ${r.comps[h].w.join()}`;
        if (r.comps[h].rows.some((row, i) => row.some((s, j) => !Q.eq(Q.parse(s), rows[i][j])))) return `${key}, graph ${h + 1}: transitions ${JSON.stringify(r.comps[h].rows)}`;
      }
    }
    const r = parseEntangledR(exportGMCPEntangled(load(entangledTemplateJSON('maurerFig2'))));
    const o = entangledJSON({ nodes: r.names.map((nm, i) => [nm, i * 100, 0]), c: r.c, comps: r.comps.map(cs => ({ w: cs.w, edges: cs.rows.flatMap((row, i) => row.map((v, j) => (i !== j && v !== '0' ? [i, j, v] : null)).filter(Boolean)) })) });
    const t = trace(load(o), pSec3);
    if (t.map(x => x.reject).join(',') !== 'H1,H3,H4,H2,H5,') return 'the Fig. 2 graph read back rejects ' + t.map(x => x.reject).join(',');
    return true;
  });
  check('Templates: Fig. 5 (γ1 = γ2 = 1/2 by default) matches self-test D and equals Fig. 2 at γ1 = γ2 = 1; the truncated Holm gatekeeping template is the Xi and Bretz (2019) Fig. 5 graph (closed Simes rejects H1, H2, H3); entangled truncated Holm on 3 hypotheses at γ = 1/2 tests at α/3, then (γ/2 + (1 − γ)/3)α, then (γ + (1 − γ)/3)α (Dmitrienko, Tamhane and Wiens, 2008)', () => {
    const G5 = load(entangledTemplateJSON('maurerFig5'));
    if (Q.exact(G5.vars['γ1']) !== '1/2' || Q.exact(G5.vars['γ2']) !== '1/2') return 'γ defaults';
    if (trace(G5, pSec3).map(x => x.reject).join(',') !== 'H1,H3,') return 'Fig. 5 default rejects ' + trace(G5, pSec3).map(x => x.reject).join(',');
    G5.vars['γ1'] = Q.ONE; G5.vars['γ2'] = Q.ONE; evaluateGraph(G5);
    const a = trace(G5, pSec3), b = trace(F(), pSec3);
    for (let k = 0; k < b.length; k++) for (const l of Object.keys(b[k].levels)) if (!near(a[k].levels[l], b[k].levels[l])) return `Fig. 5 at γ = 1 differs from Fig. 2 at step ${k}, ${l}`;
    const Gt = load(entangledTemplateJSON('truncatedHolmGate'));
    if (Q.exact(Gt.ent.c[0]) !== '1/2' || Gt.ent.cexpr.join() !== 'γ,1-γ') return 'gatekeeping c: ' + Gt.ent.c.map(Q.exact).join() + ' ' + Gt.ent.cexpr.join();
    const rs = closedTest(floatGraph(Gt), [0.01, 0.015, 0.011, 0.03], 0.025, 'simes', { upscale: false });
    if (rs.rejected.join() !== 'true,true,true,false') return 'gatekeeping Simes rejected ' + rs.rejected.join();
    const Gh = load(entangledTruncatedHolm(3)); Gh.alpha = 0.05;
    const t = trace(Gh, [0.01, 0.02, 0.03]);
    if (t.map(x => x.reject).join(',') !== 'H1,H2,H3,') return 'truncated Holm order ' + t.map(x => x.reject).join(',');
    const want = [0.05 / 3, (0.25 + 1 / 6) * 0.05, (0.5 + 1 / 6) * 0.05];
    for (let k = 0; k < 3; k++) if (!near(t[k].levels[t[k].reject], want[k], 1e-12)) return `truncated Holm step ${k}: ${t[k].levels[t[k].reject]} vs ${want[k]}`;
    Gh.vars['γ'] = Q.ONE; evaluateGraph(Gh);
    const th = trace(Gh, [0.01, 0.02, 0.03]);
    return (near(th[1].levels.H2, 0.025) && near(th[2].levels.H3, 0.05)) || 'γ = 1 is not Holm';
  });
  check('Switching the active component keeps every component intact; a hypothesis added later has weight 0 in the other components; symbolic ε in a hidden component follows the variables panel', () => {
    const G = F();
    const sum = () => stateFromGraph(G).ent.comps.map(cs => [...cs.w.values()].reduce((a, b) => Q.add(a, b), Q.ZERO)).map(Q.exact).join();
    if (sum() !== '1,1') return 'sums ' + sum();
    entLoad(G, 1); if (Q.exact(G.nodes[1].w) !== '1' || !G.edges.some(e => e.expr === '1-ε' && e.from === byLabel(G, 'H3') && e.to === byLabel(G, 'H5'))) return 'component 2 not loaded';
    entLoad(G, 0); if (Q.exact(G.nodes[0].w) !== '1' || sum() !== '1,1') return 'component 1 not restored';
    G.nodes.push({ id: 'n99', label: 'H6', w: Q.ZERO, x: 0, y: 0, p: '', color: '', desc: '', group: '' });
    const st = stateFromGraph(G);
    if (Q.exact(st.ent.comps[1].w.get('n99')) !== '0' || st.ids.length !== 6) return 'new hypothesis missing from component 2';
    G.vars['ε'] = Q.parse('1/10'); evaluateGraph(G);
    const g2 = stateFromGraph(G).ent.comps[1].g.get(gKey(byLabel(G, 'H3'), byLabel(G, 'H5')));
    return Q.exact(g2) === '9/10' || 'hidden component kept the old ε: ' + Q.exact(g2);
  });
  check('Default graph (Appendix A, pp. 1752-1753): Holm on m hypotheses is all m! sequences at 1/m! (p. 1753); Fig. 5 is the four hierarchies of p. 1749 and at γ1 = γ2 = 1 the two of Fig. 4(a); Fig. 2 with ε = 1/1000 gives the Fig. 4(a) chains at (1 − ε)/2 plus ε-order sequences; 100 random graphs (ordinary and entangled) reproduce the Algorithm 2 weights, and the entangled form of the sequences does too; the text import round trip', () => {
    const seqText = (G, s) => s.order.map(id => G.nodes.find(n => n.id === id).label).join('>');
    for (const m of [3, 4]) {
      const H = load(templateJSON('holm'));
      while (H.nodes.length < m) { const id = 'x' + H.nodes.length; H.nodes.push({ id, label: 'H' + (H.nodes.length + 1), w: Q.ZERO, x: 0, y: 0, p: '', color: '', desc: '', group: '' }); }
      const ids = H.nodes.map(n => n.id);
      for (const n of H.nodes) n.w = Q.make(1n, BigInt(m));
      H.edges = []; for (const a of ids) for (const b of ids) if (a !== b) H.edges.push({ from: a, to: b, g: Q.make(1n, BigInt(m - 1)), bend: null });
      const dg = defaultGraphOf(H);
      const fact = [1, 1, 2, 6, 24][m];
      if (dg.seqs.length !== fact || !dg.seqs.every(s => Q.exact(s.c) === `1/${fact}` && s.order.length === m && !s.partial)) return `Holm m = ${m}: ${dg.seqs.length} sequences, first ${dg.seqs.length ? Q.exact(dg.seqs[0].c) : '-'}`;
      if (Q.exact(dg.total) !== '1') return 'Holm total ' + Q.exact(dg.total);
    }
    const F5 = load(entangledTemplateJSON('maurerFig5'));
    /* with ε = 1/1000 the four hierarchies of p. 1749 carry the factor 1 − ε, and ε-order sequences end early (an ε
       share reaches a leaf); at ε = 0 exactly the two-cycle H3 <-> H4 has product 1 and the update gives 0, so the
       paper's ε-free reading is the limit, not the value at 0 */
    const bigOnes = dg => dg.seqs.filter(s => Q.cmp(s.c, Q.parse('1/100')) >= 0);
    F5.vars['γ1'] = Q.parse('1/3'); F5.vars['γ2'] = Q.parse('1/5'); evaluateGraph(F5);
    const d5 = defaultGraphOf(F5), b5 = bigOnes(d5);
    const want5 = { 'H1>H2>H3>H4>H5': '333/1000', 'H1>H3>H4>H2>H5': '333/2000', 'H2>H1>H3>H5>H4': '999/2500', 'H2>H3>H5>H1>H4': '999/10000' };
    if (b5.length !== 4 || !b5.every(s => want5[seqText(F5, s)] === Q.exact(s.c) && !s.partial) || !d5.seqs.slice(4).every(s => s.partial) || Q.exact(d5.total) !== '1') return 'Fig. 5 at γ1 = 1/3, γ2 = 1/5: ' + d5.seqs.map(s => seqText(F5, s) + ' ' + Q.exact(s.c) + (s.partial ? '*' : '')).join('; ');
    F5.vars['γ1'] = Q.ONE; F5.vars['γ2'] = Q.ONE; evaluateGraph(F5);
    const b5b = bigOnes(defaultGraphOf(F5));
    if (b5b.length !== 2 || b5b.map(s => seqText(F5, s) + ' ' + Q.exact(s.c)).sort().join('; ') !== 'H1>H3>H4>H2>H5 999/2000; H2>H3>H5>H1>H4 999/2000') return 'Fig. 4(a): ' + b5b.map(s => seqText(F5, s) + ' ' + Q.exact(s.c)).join('; ');
    const F2 = F(); const d2 = defaultGraphOf(F2);
    const big = d2.seqs.filter(s => Q.cmp(s.c, Q.parse('1/100')) >= 0);
    if (big.length !== 2 || big.map(s => seqText(F2, s) + ' ' + Q.exact(s.c)).sort().join('; ') !== 'H1>H3>H4>H2>H5 999/2000; H2>H3>H5>H1>H4 999/2000') return 'Fig. 2 main chains: ' + big.map(s => seqText(F2, s) + ' ' + Q.exact(s.c)).join('; ');
    if (!d2.seqs.some(s => s.partial) || Q.exact(d2.total) !== '1') return 'Fig. 2 ε sequences: partial ' + d2.seqs.filter(s => s.partial).length + ', total ' + Q.exact(d2.total);
    /* random graphs: the hypotheses are tested, for every intersection J, at the sum of the weights of the sequences
       in which they come first among J (section 5.1, p. 1748), which must equal v_i(J) of Algorithm 2 */
    const rnd = mulberry32(2013);
    const randomGraph = (m, ent) => {
      const o = { format: 'multiplicity-graph', version: ent ? 2 : 1, alpha: 0.025, nodes: [], edges: [] };
      const mk = () => {
        const w = Array.from({ length: m }, () => Math.floor(rnd() * 3)); if (!w.some(Boolean)) w[0] = 1; const sw = w.reduce((a, b) => a + b, 0);
        const nodes = w.map((x, i) => ({ id: String(i), weight: `${x}/${sw}` }));
        const edges = [];
        for (let i = 0; i < m; i++) { const g = Array.from({ length: m }, (_, j) => (j === i ? 0 : Math.floor(rnd() * 3))); const sg = g.reduce((a, b) => a + b, 0) + (rnd() < 0.3 ? 1 : 0); if (!sg) continue; g.forEach((x, j) => { if (x) edges.push({ from: String(i), to: String(j), weight: `${x}/${sg}`, bend: null }); }); }
        return { nodes, edges };
      };
      const c1 = mk();
      o.nodes = c1.nodes.map((n, i) => Object.assign({ label: 'H' + (i + 1), x: 0, y: 0, p: '' }, n)); o.edges = c1.edges;
      if (ent) { const c2 = mk(); o.ent = { c: ['1/3', '2/3'], active: 0, comps: [c1, c2] }; }
      return load(o);
    };
    for (let t = 0; t < 100; t++) {
      const m = 2 + Math.floor(rnd() * 4), ent = t % 2 === 1, Gr = randomGraph(m, ent);
      const dg = defaultGraphOf(Gr); if (!dg) return 'no decomposition';
      const W = closureWeights(floatGraph(Gr)), ids = Gr.nodes.map(n => n.id);
      for (let mask = 1; mask < (1 << m); mask++) {
        const v = new Array(m).fill(0);
        for (const s of dg.seqs) { const first = s.order.find(id => mask & (1 << ids.indexOf(id))); if (first != null) v[ids.indexOf(first)] += Q.toNum(s.c); }
        for (let i = 0; i < m; i++) if (mask & (1 << i) && !near(v[i], W[mask * m + i], 1e-9)) return `random ${t} (m = ${m}${ent ? ', entangled' : ''}): J = ${mask}, H${i + 1}: sequences give ${v[i]}, Algorithm 2 gives ${W[mask * m + i]}`;
      }
      const E = load(defaultGraphToEntangled(Gr, dg)), WE = closureWeights(floatGraph(E));
      for (let i = 0; i < W.length; i++) if (!near(W[i], WE[i], 1e-9)) return `random ${t}: entangled form of the sequences differs at ${i}`;
      if (E.ent.comps.length !== dg.seqs.length) return 'component count';
    }
    const parsed = parseDefaultGraph('# Fig. 4(a)\nH1 > H3 > H4 > H2 > H5 : 1/2\nH2 → H3 → H5 → H1 → H4 = 1/2');
    const P = load(defaultGraphJSON(parsed, Array.from({ length: 5 }, (_, i) => ({ x: i * 100, y: 0 })), 0.025));
    const F4 = load(entangledTemplateJSON('maurerFig4')), W4 = closureWeights(floatGraph(F4)), WP = closureWeights(floatGraph(P));
    if (P.nodes.map(n => n.label).join(',') !== 'H1,H3,H4,H2,H5' || P.ent.comps.length !== 2) return 'import shape';
    const perm = P.nodes.map(n => F4.nodes.findIndex(x => x.label === n.label));
    for (let mask = 1; mask < 32; mask++) { let mask4 = 0; for (let i = 0; i < 5; i++) if (mask & (1 << i)) mask4 |= 1 << perm[i]; for (let i = 0; i < 5; i++) if (mask & (1 << i) && !near(WP[mask * 5 + i], W4[mask4 * 5 + perm[i]], 1e-12)) return 'imported Fig. 4(a) differs from the Fig. 4(b) template'; }
    let bad = null; try { parseDefaultGraph('H1 > H1 : 1'); } catch (e) { bad = e.message; }
    if (!/appears twice/.test(bad || '')) return 'duplicate not refused';
    return true;
  });
  check('Default graph, labels with commas (1.3.7): the Hung and Wang (2010) template\'s sequences, written as "Copy as text" writes them ("H1,NI > H1,S > H2,NI > H2,S : 1/4"), read back with the labels H1,NI, H1,S, H2,NI and H2,S and give the same intersection weights; a line without arrows ("H1, H2, H3 : 1/2") still splits on commas', () => {
    const G = load(templateJSON('hungWang')), dg = defaultGraphOf(G);
    if (!dg) return 'no decomposition';
    const lab = id => G.nodes.find(n => n.id === id).label;
    const text = dg.seqs.map(s => `${s.order.map(lab).join(' > ')} : ${Q.isExactShort(s.c) ? Q.exact(s.c) : Q.dec(s.c)}`).join('\n');
    if (!/H1,NI > /.test(text)) return 'copy text: ' + text.split('\n')[0];
    const parsed = parseDefaultGraph(text);
    if ([...parsed.names].sort().join('|') !== 'H1,NI|H1,S|H2,NI|H2,S') return 'labels read back: ' + parsed.names.join('|');
    const P = load(defaultGraphJSON(parsed, Array.from({ length: 4 }, (_, i) => ({ x: i * 100, y: 0 })), 0.025));
    const WG = closureWeights(floatGraph(G)), WP = closureWeights(floatGraph(P));
    const perm = P.nodes.map(n => G.nodes.findIndex(x => x.label === n.label));
    for (let mask = 1; mask < 16; mask++) { let maskG = 0; for (let i = 0; i < 4; i++) if (mask & (1 << i)) maskG |= 1 << perm[i]; for (let i = 0; i < 4; i++) if (mask & (1 << i) && !near(WP[mask * 4 + i], WG[maskG * 4 + perm[i]], 1e-12)) return `round trip differs at J = ${mask}, ${P.nodes[i].label}`; }
    const plainCommas = parseDefaultGraph('H1, H2, H3 : 1/2\nH3, H1 : 1/2');
    if (plainCommas.names.join() !== 'H1,H2,H3' || plainCommas.seqs[1].order.join() !== '2,0') return 'comma-only lines: ' + JSON.stringify(plainCommas);
    return true;
  });
  /* Side by side (Maurer and Bretz, 2013, Fig. 2, p. 1746): one panel per component with the hypotheses in the same places */
  const fq = q => Q.fmt(q);
  const panelNodes = svg => [...svg.matchAll(/<g transform="translate\(([-\d.]+), ([-\d.]+)\)">([\s\S]*?)<\/g>/g)].map(m => ({ dx: +m[1], dy: +m[2], ellipses: [...m[3].matchAll(/<ellipse cx="([-\d.]+)" cy="([-\d.]+)"/g)].map(e => [+e[1], +e[2]]), edges: (m[3].match(/marker-end/g) || []).length, dashed: (m[3].match(/<path [^>]*stroke-dasharray="9 5"/g) || []).length, weights: [...m[3].matchAll(/<text x="[-\d.]+" y="[-\d.]+" font-size="1[13]" text-anchor="middle" fill="#[0-9a-f]+">([^<]*)<\/text>/g)].map(e => e[1]), grey: (m[3].match(/stroke="#9aa0a6" stroke-width="1.8"/g) || []).length }));
  check('Side by side, Fig. 2 (p. 1746): the SVG has two panels, every hypothesis of panel 2 at panel 1\'s place plus one offset, five transitions each (panel 2 dashed), the weights (1, 0, 0, 0, 0) and (0, 1, 0, 0, 0), labels "Graph 1 (c = 1/2)" and "Graph 2 (c = 1/2)"; the TikZ has two scopes with a name prefix and unique node names', () => {
    const G = F(), panels = componentPanels(G, null, null, fq);
    if (panels.length !== 2 || panels[0].title !== 'Graph 1 (c = 1/2)' || panels[1].title !== 'Graph 2 (c = 1/2)') return 'titles ' + panels.map(p => p.title).join(' | ');
    const svg = exportSVGPanels(panels, fq), P = panelNodes(svg);
    if (P.length !== 2) return 'panels in the SVG: ' + P.length;
    if (P[0].ellipses.length !== 5 || P[1].ellipses.length !== 5) return 'hypotheses per panel';
    /* same places inside each panel (the panel is translated as a whole) */
    for (let i = 0; i < 5; i++) if (P[0].ellipses[i][0] !== P[1].ellipses[i][0] || P[0].ellipses[i][1] !== P[1].ellipses[i][1]) return `H${i + 1} moved between the panels`;
    if (!(P[1].dx > P[0].dx && P[1].dy === P[0].dy)) return 'panel 2 is not to the right of panel 1';
    if (P[0].edges !== 5 || P[1].edges !== 5) return `transitions ${P[0].edges}, ${P[1].edges}`;
    if (P[0].dashed !== 0 || P[1].dashed !== 5) return `dashed ${P[0].dashed}, ${P[1].dashed}`;
    if (P[0].weights.join() !== '1,0,0,0,0' || P[1].weights.join() !== '0,1,0,0,0') return 'weights ' + P.map(p => p.weights.join()).join(' | ');
    if (!/>Graph 1 \(c = 1\/2\)<\/text>/.test(svg) || !/>Graph 2 \(c = 1\/2\)<\/text>/.test(svg)) return 'labels missing';
    const tex = exportTikZPanels(panels).text;
    if ((tex.match(/\\begin\{scope\}\[xshift=[-\d.]+cm, yshift=[-\d.]+cm, name prefix=g[12]-\]/g) || []).length !== 2) return 'scopes';
    if ((tex.match(/\\node\[hyp[^\]]*\] \(n\d\)/g) || []).length !== 10 || !/\\draw\[trans, comp1\]/.test(tex) || (tex.match(/\\draw\[trans\]/g) || []).length !== 5) return 'tikz nodes or styles';
    if (!/\{Graph 1 \(\$c = \\frac\{1\}\{2\}\$\)\}/.test(tex) || !/\{Graph 2 \(\$c = \\frac\{1\}\{2\}\$\)\}/.test(tex)) return 'tikz labels';
    return true;
  });
  check('Side by side, layout: three components in one row, "3 of 4" (four components) as a 2 x 2 grid, six in two rows of three; Fig. 5 keeps the symbolic labels 1−γ1, γ1, 1−γ2 and γ2 in its two panels', () => {
    const grid = svg => { const P = panelNodes(svg); return { n: P.length, cols: new Set(P.map(p => p.dx)).size, rows: new Set(P.map(p => p.dy)).size }; };
    const G3 = load(entangledKOfM(3, 2, 0.05)), g3 = grid(exportSVGPanels(componentPanels(G3, null, null, fq), fq));
    if (g3.n !== 3 || g3.cols !== 3 || g3.rows !== 1) return '2 of 3: ' + JSON.stringify(g3);
    const G4 = load(entangledKOfM(4, 3, 0.05)), g4 = grid(exportSVGPanels(componentPanels(G4, null, null, fq), fq));
    if (g4.n !== 4 || g4.cols !== 2 || g4.rows !== 2) return '3 of 4: ' + JSON.stringify(g4);
    const G6 = load(entangledKOfM(4, 2, 0.05)), g6 = grid(exportSVGPanels(componentPanels(G6, null, null, fq), fq));
    if (g6.n !== 6 || g6.cols !== 3 || g6.rows !== 2) return '2 of 4: ' + JSON.stringify(g6);
    if (panelColumns(2) !== 2 || panelColumns(5) !== 3 || panelColumns(7) !== 3) return 'panelColumns';
    const G5 = load(entangledTemplateJSON('maurerFig5')), s5 = exportSVGPanels(componentPanels(G5, null, null, fq), fq);
    for (const t of ['1−γ1', 'γ1', '1−γ2', 'γ2', '1−ε', 'ε']) if (!s5.includes(`>${t}</text>`)) return 'Fig. 5 label missing: ' + t;
    const t5 = exportTikZPanels(componentPanels(G5, null, null, fq)).text;
    if (!/\$1-\\gamma1\$/.test(t5) || !/\$\\gamma2\$/.test(t5)) return 'Fig. 5 TikZ symbols';
    return true;
  });
  check('Side by side in Test mode, Fig. 3(c) (p. 1747) drawn apart: after rejecting H1 and H3 on the section 3.1 p-values, panel 1 shows H4 at 0.999 and H5 at 0.001, panel 2 still (0, 1, 0, 0, 0) since H1 and H3 carried no weight there (Fig. 3(c): α_24 = α_25 = 0), H1 and H3 greyed in both panels with the component weights they had when rejected (H3: 1 in graph 1, 0 in graph 2); the beamer frames carry each panel\'s own level (c × w × α) under the hypotheses', () => {
    const G = F(), id = l => byLabel(G, l);
    let st = stateFromGraph(G); const rej = new Map();
    for (const l of ['H1', 'H3']) { rej.set(id(l), { wvec: st.ent.comps.map(cs => cs.w.get(id(l)) || Q.ZERO) }); st = rejectNode(st, id(l)); }
    const panels = componentPanels(G, st, rej, fq), svg = exportSVGPanels(panels, fq), P = panelNodes(svg);
    if (P.length !== 2) return 'panels ' + P.length;
    if (P[0].weights.join() !== '1,0,1,0.999,0.001') return 'panel 1 weights ' + P[0].weights.join();
    if (P[1].weights.join() !== '0,1,0,0,0') return 'panel 2 weights ' + P[1].weights.join();
    if (P[0].grey !== 2 || P[1].grey !== 2) return `greyed ${P[0].grey}, ${P[1].grey}`;
    if (P[0].edges !== 3 || P[1].edges !== 3) return `transitions ${P[0].edges}, ${P[1].edges}`; /* H4 → H2, H2 → H4, H2 → H5; H2 → H5, H2 → H4, H5 → H4 (the loop through H1 and H3 closes to 1) */
    const tex = exportBeamer([{ panels: componentPanels(G, stateFromGraph(G), null, fq), caption: 'start', alpha: 0.025 }, { panels, caption: 'two steps', alpha: 0.025 }], 'T');
    if ((tex.match(/\\only<\d>\{%/g) || []).length !== 2 || (tex.match(/name prefix=g[12]-/g) || []).length !== 4) return 'beamer overlays';
    /* second overlay, panel 1: H4 at level 1/2 × 999/1000 × 0.025 = 0.0124875 and H5 at 1/2 × 1/1000 × 0.025 = 0.0000125; panel 2: H4 and H5 at level 0 */
    /* the second overlay's picture: from 1.8.1 this frame is too big for the slide, so its pictures are kept as \mgsPic1 and \mgsPic2 */
    const second = tex.split('\\csname mgsPic2\\endcsname{%')[1] || '';
    if (!/level \$0\.01249\$/.test(second)) return 'panel 1 level of H4: ' + (second.match(/level \$[^$]*\$/g) || []).join(' ');
    if (!/level \$0\.0000125\$/.test(second)) return 'panel 1 level of H5: ' + (second.match(/level \$[^$]*\$/g) || []).join(' ');
    if ((second.match(/level \$0\$/g) || []).length !== 3) return 'panel 2 levels of H2, H4 and H5 should be 0, 0.0125 and 0: ' + (second.match(/level \$[^$]*\$/g) || []).join(' ');
    /* too big for the frame: measured and scaled by LaTeX (1.8.1; up to 1.8.0 scaled to an estimate of 11 cm with \resizebox{…cm}{!}) */
    if (!/\\edef\\mgsPicW/.test(tex) || (tex.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== 2) return 'no scaling for a picture too big for the frame';
    return true;
  });
  return res;
}

function closedTestAsync(fg, p, alpha, test, ctx, onProgress) {
  return new Promise((resolve, reject) => {
    const m = fg.m;
    if (m > 12) { reject(new Error('The closed test is available for up to 12 hypotheses.')); return; }
    let W;
    try { W = closureWeights(fg); } catch (e) { reject(e); return; }
    const full = (1 << m) - 1, subsets = [], adj = new Array(m).fill(0);
    if (ctx) ctx.se = null;
    let mask = 1;
    const step = () => {
      const t0 = performance.now();
      try {
        while (mask <= full && performance.now() - t0 < 60) {
          const a = intersectionAdjP(mask, m, W, p, test, ctx);
          subsets.push({ mask, w: Array.from(W.subarray(mask * m, mask * m + m)), adjP: a });
          for (let i = 0; i < m; i++) if (mask & (1 << i)) adj[i] = Math.max(adj[i], a);
          mask++;
        }
      } catch (e) { reject(e); return; }
      if (onProgress) onProgress(mask - 1, full);
      if (mask <= full) setTimeout(step, 0);
      else resolve({ adj, subsets, rejected: adj.map(a => a <= alpha * (1 + 1e-9)), W, se: ctx ? ctx.se : null });
    };
    setTimeout(step, 0);
  });
}

/* ---------- Gain functions (Spiers, Grayling, Wheeler and Mander, 2026, arXiv:2609.19994) ----------
   A gain function psi scores each rejection pattern r (section 2.3.1, p. 4). It is written the way multigrain's
   trial_success() takes it: r1, r2, ... for "H1 rejected", "H2 rejected", ..., numbers, + - * /, && and ||
   (or the words and, or) and brackets.
   Precedence here is the usual one, as in R and C: * and / before + and -, then &&, then ||.
   multigrain 1.0.0 reads && and || before * and + (it turns them into %AND% and %OR%), so r1*r2 || r3*r4 would
   mean r1 * (r2 or r3) * r4 there. gainToR() therefore brackets every operation, and the script means exactly
   what the app evaluates. As in multigrain, && and || may only join true/false terms: r1, r2, ..., other && and
   || terms, and products of these. && is a * b and || is min(1, a + b), the values multigrain uses. */
function parseGain(text, m) {
  const src = String(text == null ? '' : text), toks = [];
  const fail = (msg, pos) => { const e = new Error(msg); e.gainPos = pos == null ? src.length : pos; throw e; };
  try {
    for (let i = 0; i < src.length;) {
      const rest = src.slice(i), c = src[i];
      let mm;
      if (/\s/.test(c)) { i++; continue; }
      if ((mm = /^(\d+(\.\d*)?|\.\d+)/.exec(rest))) {
        if (/^[eE]/.test(rest.slice(mm[0].length))) fail('Write numbers as plain decimals, such as 0.001, not with e.', i);
        toks.push({ k: 'num', v: Number(mm[0]), raw: mm[0], s: i }); i += mm[0].length; continue;
      }
      if ((mm = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest))) {
        const w = mm[0];
        if (/^r\d+$/.test(w)) toks.push({ k: 'r', i: parseInt(w.slice(1), 10), raw: w, s: i });
        else if (/^and$/i.test(w)) toks.push({ k: 'op', v: '&&', raw: w, s: i });
        else if (/^or$/i.test(w)) toks.push({ k: 'op', v: '||', raw: w, s: i });
        else if (/^R\d+$/.test(w)) fail(`Write "${w}" in lower case: r${w.slice(1)}.`, i);
        else fail(`"${w}" is not a hypothesis. Use r1, r2, ... for "H1 rejected", "H2 rejected", and so on.`, i);
        i += w.length; continue;
      }
      if (rest.startsWith('&&') || rest.startsWith('||')) { toks.push({ k: 'op', v: rest.slice(0, 2), raw: rest.slice(0, 2), s: i }); i += 2; continue; }
      if ('+-*/()'.includes(c)) { toks.push({ k: 'op', v: c, raw: c, s: i }); i++; continue; }
      fail(`"${c}" cannot be used. Use numbers, r1, r2, ..., + - * /, && (and), || (or) and brackets.`, i);
    }
    if (!toks.length) fail('Write a gain function, for example r1 || r2.', 0);
    let p = 0;
    const isOp = (t, v) => t && t.k === 'op' && t.v === v;
    const node = (op, a, b, tok) => {
      if ((op === '&&' || op === '||') && (a.type !== 'bool' || b.type !== 'bool'))
        fail(`"${op === '&&' ? 'and' : 'or'}" can only join r1, r2, ... and other and/or terms. Put numbers and sums outside it, for example (r1 && r2) * (1 + r3).`, tok.s);
      const bool = op === '&&' || op === '||' || (op === '*' && a.type === 'bool' && b.type === 'bool');
      return { t: 'op', op, a, b, type: bool ? 'bool' : 'real' };
    };
    const level = (ops, next) => () => {
      let a = next();
      while (toks[p] && toks[p].k === 'op' && ops.includes(toks[p].v)) { const tok = toks[p++]; a = node(tok.v, a, next(), tok); }
      return a;
    };
    const primary = () => {
      const t = toks[p];
      if (!t) fail('The expression stops too early. A term is missing at the end.');
      if (t.k === 'num') { p++; return { t: 'num', v: t.v, raw: t.raw, type: 'real' }; }
      if (t.k === 'r') {
        p++;
        if (t.i < 1) fail('Hypotheses are numbered from r1.', t.s);
        if (m && t.i > m) fail(`${t.raw} does not exist: the graph has ${m} hypotheses.`, t.s);
        return { t: 'r', i: t.i, type: 'bool' };
      }
      if (isOp(t, '(')) {
        p++;
        const e = orLevel();
        if (!isOp(toks[p], ')')) fail('A bracket is opened here but not closed.', t.s);
        p++;
        return e;
      }
      if (isOp(t, '-') || isOp(t, '+')) fail(`A ${t.v === '-' ? 'minus' : 'plus'} sign must come between two terms. multigrain cannot read a sign at the start of a term.`, t.s);
      fail(`"${t.raw}" is in the wrong place. A term (a number or r1, r2, ...) should come here.`, t.s);
    };
    const mulLevel = level(['*', '/'], primary), addLevel = level(['+', '-'], mulLevel);
    const andLevel = level(['&&'], addLevel), orLevel = level(['||'], andLevel);
    const ast = orLevel();
    if (p < toks.length) fail(isOp(toks[p], ')') ? 'This bracket closes but none was opened.' : `"${toks[p].raw}" is in the wrong place. An operator such as + or * may be missing before it.`, toks[p].s);
    const used = new Set();
    (function walk(n) { if (n.t === 'r') used.add(n.i); else if (n.t === 'op') { walk(n.a); walk(n.b); } })(ast);
    if (!used.size) fail('The gain must use at least one hypothesis (r1, r2, ...).', 0);
    return { ok: true, ast, used: [...used].sort((a, b) => a - b), fn: compileGain(ast) };
  } catch (e) {
    if (e.gainPos == null) throw e;
    return { ok: false, msg: e.message, pos: e.gainPos };
  }
}
/* Compiles a parsed gain into a function of the rejection indicators (out[i] = 1 if H_{i+1} is rejected) */
function compileGain(n) {
  if (n.t === 'num') { const v = n.v; return () => v; }
  if (n.t === 'r') { const k = n.i - 1; return r => (r[k] ? 1 : 0); }
  const A = compileGain(n.a), B = compileGain(n.b);
  switch (n.op) {
    case '+': return r => A(r) + B(r);
    case '-': return r => A(r) - B(r);
    case '*': return r => A(r) * B(r);
    case '/': return r => A(r) / B(r);
    case '&&': return r => A(r) * B(r);
    case '||': return r => Math.min(1, A(r) + B(r));
  }
  throw new Error('Unknown operator ' + n.op);
}
/* The gain as text for multigrain's trial_success(): every operation in brackets (see the note above parseGain),
   and "+ 0 * rk" for each of r1 ... rm the gain does not use, since graph_optimise() needs the highest index
   in the gain to equal the number of hypotheses (multigrain 1.0.0, R/optimisation.R). */
function gainToR(ast, m) {
  const used = new Set();
  const w = n => {
    if (n.t === 'num') return n.raw != null ? n.raw : fmtGainNum(n.v);
    if (n.t === 'r') { used.add(n.i); return 'r' + n.i; }
    return '(' + w(n.a) + ' ' + n.op + ' ' + w(n.b) + ')';
  };
  let s = w(ast);
  for (let k = 1; k <= (m || 0); k++) if (!used.has(k)) s += ' + 0 * r' + k;
  return s;
}
/* Plain decimal for a gain value, at most 4 decimal places, never in e-notation */
function fmtGainNum(v) {
  const s = (Math.round(v * 1e4) / 1e4).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}
/* Gain for every rejection pattern (m up to 8). Pattern k has H_{i+1} rejected when bit i of k is set. */
function gainTable(fn, m) {
  if (m > 8) throw new Error('The table of gains is shown for up to 8 hypotheses.');
  const rows = [], r = new Uint8Array(m);
  let negative = false, notFinite = false, max = -Infinity;
  for (let k = 0; k < (1 << m); k++) {
    for (let i = 0; i < m; i++) r[i] = (k >> i) & 1;
    const v = fn(r);
    if (!Number.isFinite(v)) notFinite = true; else { if (v < 0) negative = true; if (v > max) max = v; }
    rows.push({ k, v });
  }
  return { rows, negative, notFinite, max };
}
/* Gain from elicited values (Spiers et al. 2026, section 2.4, eq. 5 and p. 8).
   reg: the hypotheses (numbered from 1) that define regulatory success; regRule: 'all' or 'any' of them.
   scores: {j: median direct-rating score} for the other hypotheses (0 to 100).
   sAll: the anchor answer, the value of regulatory success plus every other claim when success alone is 100.
   kappa = (sAll - 100) / 100, v_base = 1 / (1 + kappa), v_j = kappa / (1 + kappa) * s_j / sum(s). */
function elicitGain(m, reg, regRule, scores, sAll) {
  const err = msg => ({ ok: false, msg });
  if (!Array.isArray(reg) || !reg.length) return err('Tick at least one hypothesis for regulatory success.');
  if (reg.some(i => !Number.isInteger(i) || i < 1 || i > m)) return err('A regulatory hypothesis is not in the graph.');
  if (regRule !== 'all' && regRule !== 'any') return err('Choose whether all or any of the regulatory hypotheses are needed.');
  const inc = [];
  for (let j = 1; j <= m; j++) if (!reg.includes(j)) inc.push(j);
  const s = inc.map(j => Number(scores && scores[j] != null ? scores[j] : 0));
  if (s.some(x => !Number.isFinite(x) || x < 0 || x > 100)) return err('Each score must be between 0 and 100.');
  const S = s.reduce((a, b) => a + b, 0), A = Number(sAll);
  if (!Number.isFinite(A) || A < 100) return err('The anchor answer must be 100 or more (100 means the other claims add nothing).');
  /* With no other hypotheses the gain is regulatory success alone (value 1), and the anchor answer is not used */
  const kappa = inc.length ? (A - 100) / 100 : 0, vBase = 1 / (1 + kappa), v = {};
  if (kappa > 0 && S === 0) return err('Give at least one of the other hypotheses a score above 0.');
  inc.forEach((j, k) => { v[j] = kappa > 0 && S > 0 ? kappa / (1 + kappa) * s[k] / S : 0; });
  const regExpr = reg.map(i => 'r' + i).join(regRule === 'all' ? ' && ' : ' || ');
  const terms = inc.filter(j => v[j] > 0);
  let expr;
  if (!terms.length) expr = regExpr;
  else {
    const I = reg.length > 1 ? '(' + regExpr + ')' : regExpr;
    expr = I + ' * (' + [fmtGainNum(vBase), ...terms.map(j => fmtGainNum(v[j]) + '*r' + j)].join(' + ') + ')';
  }
  return { ok: true, kappa, vBase, v, expr };
}
/* Expected gain U(w, G; theta) by simulation (Spiers et al. 2026, eq. 3, p. 5): one-sided z-tests with means
   Delta_i = qnorm(1 - alpha) + qnorm(power_i) (eq. 9, p. 10) and correlation matrix R (m x m, row-major).
   fg: a float graph (floatGraph). Returns the mean gain, its Monte Carlo standard error and the local powers. */
function expectedGain(fg, powers, R, alpha, gain, n, seed = 2009) {
  const m = fg.m, L = cholesky(R, m, true);
  if (!L) throw new Error('The correlation matrix is not positive semi-definite.');
  const mean = powers.map(p => qnorm(1 - alpha) + qnorm(p));
  const tally = { n: 0, rej: new Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0, gain: 0, gain2: 0 };
  simulateChunk(fg, mean, L, alpha, n, normalGen(mulberry32(seed)), tally, { gain });
  const mu = tally.gain / n, v = Math.max(0, tally.gain2 / n - mu * mu);
  return { mean: mu, se: Math.sqrt(v / Math.max(1, n - 1)), local: tally.rej.map(x => x / n), n };
}

/* ---------- Sample size (1.6.0; stage 4 plan, part B) ----------
   The smallest number of patients per group, n, whose simulated power to succeed reaches the target. The mean of
   each z statistic is d_i sqrt(n f_i): d_i is the standardised effect (0 for a true null) and f_i the factor that the
   allocation ratio and the share of patients give (1:1 with every patient: 1/2). This is the mean of gMCP 0.8-17's
   sampSize() (R/sampSize.R: mean = effSize * sqrt(n) * esf), with esf = sqrt(f_i). The trials are the Power tab's:
   the same generator, seed and order of draws, and the same sum for each z statistic (simulateChunk), so a Power tab
   run with these means at any n counts the same trials as successes.
   Each test here (the graph's shortcut, Simes, parametric, Simes within groups, from 1.7.0 Simes within groups, Bonferroni
   between, entangled graphs) rejects at least as
   much when p-values fall, and with every d_i >= 0 the p-values can only fall as n grows. So each simulated trial has
   a threshold: the smallest n at which it succeeds, or none up to nMax. Power at n is the share of trials whose
   threshold is at most n, exactly, for every n at once, and it never falls as n grows.
   A pilot of the first trials (up to 1,000) finds each threshold over 1 to nMax, by doubling or halving n from the
   median so far and then bisection. Its quantiles, at the target minus 0.2 and plus 0.1, each widened by four
   standard errors of the pilot, set a bracket [lo, hi] round the answer. Every trial is then tried at lo, then at hi,
   and bisected only when it fails at lo and succeeds at hi, so power is exact at each n in [lo, hi]: about four tests
   per trial in all. If the answer falls outside, the pass is repeated over 1 to nMax. spec: { fg, alpha, L (Cholesky factor, m x m), tester (null: the graph's shortcut), d[], f[],
   success: { idx, rule } or null (at least one rejected), target, nSim, seed (2009), nMax (SS_NMAX) }.
   step(budget) does about budget tests and returns true when finished; result is then set. */
const SS_NMAX = 1000000;
function sampleSizeJob(spec) {
  const { fg, alpha, L, d, f } = spec, m = fg.m, tester = spec.tester || null;
  const target = spec.target, N = spec.nSim, seed = spec.seed == null ? 2009 : spec.seed, nMax = spec.nMax || SS_NMAX;
  if (!(target > 0 && target < 1)) throw new Error('The target power must be more than 0% and less than 100%.');
  if (!(Number.isInteger(N) && N > 0)) throw new Error('The number of simulations must be a whole number above 0.');
  if (!d || !f || d.length !== m || f.length !== m) throw new Error('Give an effect and a factor for each hypothesis.');
  for (let i = 0; i < m; i++) {
    if (!(Number.isFinite(d[i]) && d[i] >= 0)) throw new Error('Each standardised effect must be a number of 0 or more (0 for no effect).');
    if (!(Number.isFinite(f[i]) && f[i] > 0)) throw new Error('Each share of patients must be a number above 0.');
  }
  const idx = spec.success && spec.success.idx && spec.success.idx.length ? spec.success.idx.slice() : null;
  const all = !!(idx && spec.success.rule === 'all');
  const need = Math.ceil(target * N - 1e-9);
  const e = new Float64Array(m), p = new Float64Array(m), out = new Uint8Array(m);
  let probes = 0;
  /* Does the trial in e succeed with n patients per group? The z statistics are summed as in simulateChunk. */
  const succeeds = n => {
    probes++;
    for (let i = 0; i < m; i++) {
      let v = d[i] * Math.sqrt(n * f[i]);
      for (let k = 0; k <= i; k++) v += L[i * m + k] * e[k];
      p[i] = pnormUpper(v);
    }
    if (tester) tester(p, out); else runShortcut(fg, p, alpha, out);
    if (!idx) { for (let i = 0; i < m; i++) if (out[i]) return true; return false; }
    if (all) { for (const i of idx) if (!out[i]) return false; return true; }
    for (const i of idx) if (out[i]) return true;
    return false;
  };
  /* Bisection between lo (fails, or 0) and hi (succeeds) */
  const bisect = (lo, hi) => {
    while (hi - lo > 1) { const mid = lo + Math.floor((hi - lo) / 2); if (succeeds(mid)) hi = mid; else lo = mid; }
    return hi;
  };
  /* The trial's threshold, censored to [a, b]: a when it succeeds at a, b + 1 when it fails at b */
  const threshold = (a, b) => {
    if (succeeds(a)) return a;
    if (a === b || !succeeds(b)) return b + 1;
    return bisect(a, b);
  };
  /* The exact threshold over 1 to nMax (nMax + 1 when the trial never succeeds), found by doubling or halving from
     the guess g and then bisection */
  const thresholdFrom = g => {
    if (succeeds(g)) {
      let hi = g, a = Math.floor(g / 2);
      while (a >= 1 && succeeds(a)) { hi = a; a = Math.floor(a / 2); }
      return bisect(a, hi);
    }
    let lo = g, b = Math.min(nMax, 2 * g);
    while (b > lo && !succeeds(b)) { lo = b; b = Math.min(nMax, 2 * b); }
    return b > lo ? bisect(lo, b) : nMax + 1;
  };
  const P = Math.min(N, 1000), pilot = new Int32Array(P);
  let phase = 'pilot', done = 0, norm = normalGen(mulberry32(seed)), lo = 1, hi = nMax, hist = null, retried = false, guess = 1;
  const job = { result: null, get probes() { return probes; }, get phase() { return phase; } };
  const startMain = (a, b) => {
    lo = a; hi = b; hist = new Int32Array(b - a + 2); done = 0; norm = normalGen(mulberry32(seed)); phase = 'main';
  };
  /* After the pilot: the bracket from its quantiles, widened by four standard errors of the pilot */
  const bracket = () => {
    const s = Array.from(pilot).sort((x, y) => x - y), sep = Math.sqrt(target * (1 - target) / P);
    const q = lev => (lev <= 0 ? 1 : lev >= 1 ? s[P - 1] : s[Math.max(0, Math.ceil(lev * P) - 1)]);
    let a = Math.max(1, q(target - 0.2 - 4 * sep) - 1), b = Math.min(nMax, q(target + 0.1 + 4 * sep));
    if (b < a) b = a;
    startMain(a, b);
  };
  const finish = () => {
    const cum = new Int32Array(hi - lo + 1);
    let c = 0;
    for (let k = 0; k <= hi - lo; k++) { c += hist[k]; cum[k] = c; }
    const at = n => cum[n - lo];
    if (at(hi) < need && hi < nMax && !retried) { retried = true; startMain(1, nMax); return false; }
    if (at(lo) >= need && lo > 1 && !retried) { retried = true; startMain(1, nMax); return false; }
    const za = qnorm(1 - alpha), se = x => Math.sqrt(x * (1 - x) / N);
    const meansAt = n => d.map((di, i) => di * Math.sqrt(n * f[i]));
    const base = { target, nSim: N, need, lo, hi, cum: Array.from(cum), probes, perTrial: probes / (N + P) };
    if (at(hi) < need) {
      const pw = at(hi) / N;
      job.result = Object.assign(base, { reached: false, nMax: hi, power: pw, se: se(pw) });
      return true;
    }
    let n = lo; while (at(n) < need) n++;
    const pw = at(n) / N, prev = n > lo ? { n: n - 1, power: at(n - 1) / N, se: se(at(n - 1) / N) } : null;
    /* The n that simulation error allows: from where power plus 1.96 standard errors reaches the target to where
       power minus 1.96 standard errors does */
    let nL = lo; while (nL < hi && at(nL) / N + 1.96 * se(at(nL) / N) < target) nL++;
    let nU = n; while (nU < hi && at(nU) / N - 1.96 * se(at(nU) / N) < target) nU++;
    const mean = meansAt(n);
    job.result = Object.assign(base, {
      reached: true, n, power: pw, se: se(pw), prev, range: [nL, nU],
      rangeOpen: [nL === lo && lo > 1, nU === hi && at(hi) / N - 1.96 * se(at(hi) / N) < target],
      mean, alone: mean.map(x => pnormUpper(za - x))
    });
    return true;
  };
  job.step = budget => {
    const stop = probes + Math.max(1, budget || Infinity);
    while (probes < stop) {
      if (phase === 'pilot') {
        if (done >= P) { bracket(); continue; }
        for (let i = 0; i < m; i++) e[i] = norm();
        pilot[done] = thresholdFrom(guess);
        done++;
        /* The next guess: the median of the thresholds so far, renewed after 1, 2, 4, ..., 64 trials and then every 64 */
        if ((done & (done - 1)) === 0 || done % 64 === 0) {
          const s = Array.from(pilot.subarray(0, done)).sort((x, y) => x - y), med = s[Math.floor((done - 1) / 2)];
          guess = Math.max(1, Math.min(nMax, med));
        }
      } else if (phase === 'main') {
        if (done >= N) { if (finish()) { phase = 'done'; return true; } continue; }
        for (let i = 0; i < m; i++) e[i] = norm();
        let t;
        if (done < P && !retried) t = Math.min(Math.max(pilot[done], lo), hi + 1);
        else if (done < P && retried) t = pilot[done];
        else t = threshold(lo, hi);
        hist[t - lo]++;
        done++;
      } else return true;
    }
    return phase === 'done';
  };
  job.progress = () => (phase === 'pilot' ? done : phase === 'main' ? P + done : P + N) / (P + N);
  return job;
}
/* Runs a sample size job to the end (Node, self-tests and the stress suite) */
function sampleSizeRun(spec) { const j = sampleSizeJob(spec); while (!j.step(1e9)) { /* next pass */ } return j.result; }
/* Power at n from a finished job's result, exact for lo <= n <= hi */
function sampleSizePowerAt(r, n) {
  if (n < r.lo || n > r.hi) return null;
  return r.cum[n - r.lo] / r.nSim;
}
/* The search with the size of ε in mind (1.8.4), for the Bonferroni test. For families tested in sequence, ε = 1/1000 can
   give too few patients. small: the graph with ε at each smaller value, as [{ to, fg }], the larger value first. least:
   the graph with ε infinitely small (epsLimitGraph), or null when there is no ε to look at; then this is sampleSizeJob().
   1. The search itself. result is set as soon as it ends, and is what sampleSizeJob() gives.
   2. The check: the first EPS_TRIALS trials are tested again at that n with least. When the power to succeed moves by less
      than 0.5 points (the limit of the Power tab's warning), there is nothing to say, and eps is null.
   3. The search with each value in small in turn, until the check passes at the n it finds. eps is then { to, n }: the
      trials are the same, so a user who sets ε to that value and searches again finds that n, with no warning. As n grows
      the p-values fall, so a value that is small enough at one n may not be at another (review of 1.8.4).
   4. When no value in small will do, the search with least: eps is { to: null, n }, with n null when the target is not
      reached by nMax. That happens when an earlier family is unlikely ever to be complete, as with an effect of 0.
   phase is 'search', 'check' (step 2) or 'again' (steps 3 and 4). While steps 2 to 4 go on, eps is { open: phase }, and
   progress() starts from 0 at each search. eps is null at the end when the number stays the same. */
function sampleSizeEpsJob(spec, small, least) {
  const m = spec.fg.m, K = Math.min(spec.nSim, EPS_TRIALS), lim = 0.005 * K, set = !!(spec.success && spec.success.idx && spec.success.idx.length);
  const queue = least ? [...(small || []), { to: null, fg: least }] : [];
  let now = { fg: spec.fg }, job = sampleSizeJob(spec), check = null;
  const out = { result: null, eps: null, phase: 'search', progress: () => job.progress() };
  const next = () => { now = queue.shift(); job = sampleSizeJob(Object.assign({}, spec, { fg: now.fg })); check = null; return false; };
  const end = eps => { out.eps = eps && eps.n === out.result.n ? null : eps; return true; };
  out.step = budget => {
    if (!check) {
      if (!job.step(budget)) return false;
      const r = job.result, first = !out.result;
      if (first) { out.result = r; if (!r.reached || !queue.length) return true; out.phase = 'check'; out.eps = { open: 'check' }; }
      if (now.to === null) return end({ to: null, n: r.reached ? r.n : null });
      if (!r.reached) return next();
      /* a Power tab pass at n for each graph: the same generator, seed and means as the search */
      check = [now.fg, least].map(fg => ({ fg, norm: normalGen(mulberry32(spec.seed == null ? 2009 : spec.seed)), tally: { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 } }));
      return false;
    }
    for (const g of check) simulateChunk(g.fg, job.result.mean, spec.L, spec.alpha, Math.min(100, K - g.tally.n), g.norm, g.tally, spec.success);
    if (check[0].tally.n < K) return false;
    const won = check.map(g => (set ? g.tally.custom : g.tally.any)), same = Math.abs(won[0] - won[1]) < lim;
    /* With more than 12 hypotheses the quick arithmetic can lose products of many ε at 1e-30. Some hypothesis is then
       rejected less often, so that value is not one to type (review of 1.8.4). */
    const lost = !!now.to && check[1].tally.rej.some((x, i) => x - check[0].tally.rej[i] >= lim);
    if (same && !lost) return end(now.to ? { to: now.to, n: job.result.n } : null);
    out.phase = 'again'; out.eps = { open: 'again' };
    return next();
  };
  return out;
}

/* ---------- multigrain script writer ----------
   optimiseRScript(spec) writes a complete R script that calls multigrain 1.0.0 and prints the optimised graph as the
   app's exchange JSON. Argument names were read from the package source (R/sim_pvals.R, R/trial_success.R,
   R/graph_constraint.R, R/optimisation.R), not guessed. spec:
     labels[]      hypothesis names in order (H1, H2, ...)
     descs[]       descriptions, '' when none; groups[] likewise
     alpha         one-sided level
     powers[]      power alone of each hypothesis, as proportions
     corr[]        m x m correlation matrix, row-major
     nsim          simulated trials for the p-value matrix
     gainR         the gain in multigrain's form, already bracketed by gainToR()
     hyp[]         weight constraints: a number (fixed) or null (free)
     trans[][]     transition constraints: a number or null; the diagonal is 0
     start         {w[], g[][]} the current graph as a starting point, or null
     globalSearch, threads, file
   Fixed values are written as plain numbers (rNum of a rational, or a decimal). */
function optimiseRScript(spec) {
  const m = spec.labels.length, pad = '    ';
  const num = v => (typeof v === 'string' ? v : (v != null && v.n !== undefined ? rNum(v) : String(Number(v.toPrecision ? v.toPrecision(15) : v))));
  const vec = xs => 'c(' + xs.map(num).join(', ') + ')';
  const mat = rows => `matrix(c(\n${rows.map(r => pad + r.map(num).join(', ')).join(',\n')}\n  ), nrow = ${m}, byrow = TRUE)`;
  const cvec = xs => xs.map(x => (x == null ? 'NA' : num(x)));
  const names = 'c(' + spec.labels.map(rStr).join(', ') + ')';
  const allFree = spec.hyp.every(x => x == null) && spec.trans.every((r, i) => r.every((x, j) => (i === j ? true : x == null)));
  const corrRows = []; for (let i = 0; i < m; i++) corrRows.push(spec.corr.slice(i * m, i * m + m));
  const hasDesc = spec.descs.some(Boolean), hasGroup = spec.groups.some(Boolean);
  let s = `# Optimise a graphical multiple testing procedure with multigrain
# Written by Multiplicity Graph Sketchpad ${APP_VERSION} (Niamh Fitzgerald)
# Method: Spiers ADV, Grayling MJ, Wheeler GM, Mander AP (2026). Gain-function optimisation of graphical
#   multiple testing procedures for confirmatory clinical trials. arXiv:2609.19994.
# Package: multigrain 1.0.0 (Spiers A, Moldovan-Grunfeld D; LGPL >= 3). Install once with install.packages("multigrain").
#
# This script contains the gain function, which can encode commercially sensitive judgements. The graph it
# produces can be shared without it (Spiers et al. 2026, p. 19).
#
# How to use: run the whole script in R. It prints the optimised graph and saves it as ${rStr(spec.file)}.
# Open that file in the Sketchpad: Export tab, "Open a saved graph".

library(multigrain)
library(jsonlite)   # used by sketchpad_json() below

alpha <- ${num(spec.alpha)}
hyp_names <- ${names}

# 1. Simulated p-values: one-sided z-tests with mean qnorm(1 - alpha) + qnorm(power) (eq. 9, p. 10) and the
#    correlation matrix below. set.seed() makes the p-values, and the search that uses them, repeatable.${spec.note ? '\n' + spec.note.split('\n').map(l => '# ' + l).join('\n') : ''}
power_nominal <- ${vec(spec.powers)}
corr_matrix <- ${mat(corrRows)}
nsim <- ${spec.nsim}
set.seed(2009)
pvals <- simulate_pvalues(power_nominal = power_nominal, alpha = alpha, corr_matrix = corr_matrix, nsim = nsim)

# 2. Gain function psi (section 2.3.1, p. 4): r1, r2, ... mean "H1 rejected", "H2 rejected", ...
#    Every operation is bracketed because multigrain 1.0.0 reads && and || before * and +.
ts <- trial_success(${rStr(spec.gainR)})

# 3. Fixed and free parts. NA is free; a number is fixed at that value (a locked cell in the Sketchpad).
`;
  if (allFree) s += `gc <- graph_constraint_free(${m}, names = hyp_names)   # everything free\n`;
  else s += `gc <- graph_constraint(
  hyp_constraint = c(${cvec(spec.hyp).join(', ')}),
  trans_constraint = matrix(c(
${spec.trans.map(r => pad + cvec(r).join(', ')).join(',\n')}
  ), nrow = ${m}, byrow = TRUE),
  names = hyp_names
)
`;
  s += `
# 4. Optimise (eq. 6, p. 9). multigrain starts from its own graphs (a Holm-type graph and a fixed sequence)${spec.start ? '\n#    and from the graph drawn in the Sketchpad,' : ','} and keeps the best result. global_search = TRUE runs a genetic
#    algorithm before the local search (slower, more thorough).
${spec.start ? `start_graph <- list(
  hyp_weight = ${vec(spec.start.w)},
  trans_matrix = ${mat(spec.start.g)}
)
` : ''}res <- graph_optimise(
  pvals = pvals,
  graph_constraint = gc,
  trial_success = ts,
  alpha = alpha,${spec.start ? `
  start_graph = list(start_graph),` : ''}
  global_search = ${spec.globalSearch ? 'TRUE' : 'FALSE'},
  num_threads = ${spec.threads}L
)
print(res)

# 5. Write the graph for the Sketchpad. sketchpad_json() is copied from R/multigrain-to-sketchpad.R in the
#    Sketchpad repository, so no other file is needed. It reads $hyp_weight and $trans_matrix from the result, and
#    $power, $solution and the gain for the "optimisation" block, which lets the Sketchpad re-estimate the gain on
#    a fresh sample and compare the optimised graph with the starting graph.
${SKETCHPAD_JSON_R}

json <- sketchpad_json(res, alpha = alpha, names = hyp_names,${hasDesc ? `\n  labels = c(${spec.descs.map(rStr).join(', ')}),` : ''}${hasGroup ? `\n  groups = c(${spec.groups.map(rStr).join(', ')}),` : ''}
  inputs = list(power_nominal = power_nominal, corr_matrix = corr_matrix, nsim = nsim),${spec.start ? '\n  start = start_graph,' : ''}
  file = ${rStr(spec.file)})
cat(json)
`;
  return s;
}
/* sketchpad_json() as text, kept identical to R/multigrain-to-sketchpad.R (the engine stress suite checks this) */
const SKETCHPAD_JSON_R = `sketchpad_json <- function(graph, alpha = 0.025, names = NULL, labels = NULL,
                           groups = NULL, file = NULL, inputs = NULL, start = NULL,
                           source = paste("multigrain", tryCatch(as.character(utils::packageVersion("multigrain")), error = function(e) ""))) {
  if (inherits(graph, "graphMCP")) {
    # A gMCP graph: numeric matrix (variables such as epsilon are replaced by 0.001)
    if (requireNamespace("gMCP", quietly = TRUE) && is.character(graph@m)) graph <- gMCP::substituteEps(gMCP::replaceVariables(graph, ask = FALSE, partial = TRUE), eps = 0.001)
    w <- graph@weights
    G <- graph@m
    if (is.character(G)) stop("The gMCP graph still contains variables; give them values with replaceVariables() first.")
    if (is.null(names)) names <- rownames(G)
  } else {
    w <- if (!is.null(graph$hyp_weight)) graph$hyp_weight else graph$w
    G <- if (!is.null(graph$trans_matrix)) graph$trans_matrix else graph$G
  }
  if (is.null(w) || is.null(G)) stop("Expected a graph_optimise() result with $hyp_weight and $trans_matrix, a list(w = , G = ), or a gMCP graphMCP object.")
  w <- as.numeric(w); G <- as.matrix(G)
  m <- length(w)
  if (!all(dim(G) == c(m, m))) stop("The transition matrix must be ", m, " x ", m, ".")
  if (is.null(names)) {
    names <- if (!is.null(names(graph$hyp_weight))) names(graph$hyp_weight)
             else if (!is.null(rownames(G))) rownames(G)
             else paste0("H", seq_len(m))
  }
  if (length(names) != m) stop("\`names\` must have one entry per hypothesis.")
  if (!is.null(labels) && length(labels) != m) stop("\`labels\` must have one entry per hypothesis.")
  if (!is.null(groups) && length(groups) != m) stop("\`groups\` must have one entry per hypothesis.")

  hyps <- lapply(seq_len(m), function(i) {
    h <- list(name = names[i], weight = unname(w[i]))
    if (!is.null(labels)) h$label <- labels[i]
    if (!is.null(groups)) h$group <- groups[i]
    h
  })
  obj <- list(format = "multiplicity-graph", version = 1L, source = trimws(source),
              alpha = alpha, hypotheses = hyps,
              transitions = lapply(seq_len(m), function(i) unname(G[i, ])))

  # The optional optimisation block, from a graph_optimise() result (fields missing in older versions are left out)
  pw <- if (is.list(graph) && !inherits(graph, "graphMCP")) graph$power else NULL
  sol <- if (is.list(graph) && !inherits(graph, "graphMCP")) graph$solution else NULL
  if (!is.null(pw) || !is.null(sol) || !is.null(inputs) || !is.null(start)) {
    num1 <- function(x) if (is.null(x) || length(x) != 1 || is.na(x)) NULL else unname(as.numeric(x))
    opt <- list(package = trimws(source))
    gain <- graph$trial_success$objective
    if (!is.null(gain) && is.character(gain)) opt$gain <- gain[1]
    if (!is.null(pw)) {
      opt$expected_gain <- num1(pw$trial_success)
      if (!is.null(pw$local_power)) opt$local_power <- unname(as.numeric(pw$local_power))
      opt$expected_rejections <- num1(pw$exp_rejections)
      opt$disjunctive_power <- num1(pw$disj_power)
      opt$conjunctive_power <- num1(pw$conj_power)
    }
    if (!is.null(sol)) {
      if (!is.null(sol$opt_source)) opt$opt_source <- as.character(sol$opt_source)[1]
      gv <- sol$graph_valid
      if (!is.null(gv)) opt$graph_valid <- lapply(stats::setNames(as.list(gv), names(gv)), function(v) if (is.na(v)) NULL else as.logical(v))
    }
    if (!is.null(graph$global_search) && !is.na(graph$global_search)) opt$global_search <- as.logical(graph$global_search)
    if (!is.null(inputs)) {
      inp <- list()
      if (!is.null(inputs$power_nominal)) inp$power_nominal <- unname(as.numeric(inputs$power_nominal))
      if (!is.null(inputs$corr_matrix)) { cm <- as.matrix(inputs$corr_matrix); inp$corr_matrix <- lapply(seq_len(nrow(cm)), function(i) unname(cm[i, ])) }
      if (!is.null(inputs$nsim)) inp$nsim <- num1(inputs$nsim)
      opt$inputs <- inp
    }
    if (!is.null(start) && !is.null(start$hyp_weight) && !is.null(start$trans_matrix)) {
      sm <- as.matrix(start$trans_matrix)
      opt$start <- list(weights = unname(as.numeric(start$hyp_weight)), transitions = lapply(seq_len(nrow(sm)), function(i) unname(sm[i, ])))
    }
    obj$optimisation <- opt
  }
  txt <- jsonlite::toJSON(obj, auto_unbox = TRUE, digits = NA, pretty = TRUE, null = "null")
  if (!is.null(file)) writeLines(txt, file)
  invisible(txt)
}`;
/* multigrain 1.0.0's rules for a graph constraint, read from R/graph_constraint_validation.R,
   R/hyp_constraint_validation.R and R/trans_constraint_validation.R: something must be free; fixed parts add up to at
   most 1; a complete vector or row must add up to exactly 1; an incomplete one must not already add up to 1; and no
   vector or row may have exactly one free value. hyp: numbers or null (free); trans: m x m, diagonal 0.
   Returns [{what: 'all' | 'w' | 'row', id?, text}] with id the row index. */
function multigrainConstraintProblems(hyp, trans, labels) {
  const m = hyp.length, tol = 1e-9, out = [];
  if (hyp.every(x => x != null) && trans.every((r, i) => r.every((x, j) => i === j || x != null))) out.push({ what: 'all', text: 'Everything is locked, so there is nothing for multigrain to optimise.' });
  const near1 = x => Math.abs(x - 1) <= tol;
  const show = x => fmtNum(x, 6);
  const check = (xs, what, i) => {
    const fixed = xs.filter(x => x != null), free = xs.length - fixed.length, sum = fixed.reduce((a, b) => a + b, 0);
    const who = what === 'w' ? 'weights' : `transitions from ${labels[i]}`;
    if (sum - 1 > tol) out.push({ what, id: i, text: `The locked ${who} add up to ${show(sum)}, more than 1.` });
    else if (!free && !near1(sum)) out.push({ what, id: i, text: what === 'w' ? `Every weight is locked, but they add up to ${show(sum)}, not 1.` : `Every transition from ${labels[i]} is fixed, but the row adds up to ${show(sum)}, not 1 (multigrain needs every fixed row to add up to 1).` });
    else if (free && near1(sum)) out.push({ what, id: i, text: `The locked ${who} already add up to 1, so the free ${what === 'w' ? 'weights' : 'ones'} could only be 0. Lock them too, or unlock one.` });
    else if (free === 1) out.push({ what, id: i, text: what === 'w' ? 'Only one weight is free, so its value is forced (weights add up to 1). multigrain needs at least two free weights, or none.' : `Only one transition from ${labels[i]} is free, so its value is forced (rows add up to 1). multigrain needs at least two free transitions in a row, or none.` });
  };
  check(hyp, 'w');
  for (let i = 0; i < m; i++) check(trans[i].filter((_, j) => j !== i), 'row', i);
  return out;
}

/* ---------- Self-tests for gain functions ---------- */
function runGainSelfTests() {
  const res = [];
  const check = (name, fn) => { try { const r = fn(); res.push({ name, pass: r === true, detail: r === true ? '' : String(r) }); } catch (err) { res.push({ name, pass: false, detail: 'Threw: ' + err.message }); } };
  const pattern = (k, m) => Uint8Array.from({ length: m }, (_, i) => (k >> i) & 1);
  const agrees = (text, m, ref) => {
    const g = parseGain(text, m);
    if (!g.ok) return `"${text}" was refused: ${g.msg}`;
    for (let k = 0; k < (1 << m); k++) { const r = pattern(k, m), a = g.fn(r), b = ref(r); if (Math.abs(a - b) > 1e-12) return `"${text}" gives ${a} for pattern ${[...r].join('')}, expected ${b}`; }
    return true;
  };
  check('Gain functions from the multigrain help page give the right value for every rejection pattern', () => {
    const cases = [
      ['r1 + r2 + r3 + r4', r => r[0] + r[1] + r[2] + r[3]],
      ['r1 || r2 || r3 || r4', r => (r[0] || r[1] || r[2] || r[3] ? 1 : 0)],
      ['r1 && r2 && r3 && r4', r => (r[0] && r[1] && r[2] && r[3] ? 1 : 0)],
      ['(r1 && r2) * (r3 + r4)', r => r[0] * r[1] * (r[2] + r[3])],
      ['2*r1 + r2 + r3', r => 2 * r[0] + r[1] + r[2]],
      ['r1 and r2 OR r3', r => ((r[0] && r[1]) || r[2] ? 1 : 0)]
    ];
    for (const [t, f] of cases) { const a = agrees(t, 4, f); if (a !== true) return a; }
    return true;
  });
  check('Gain precedence: r1*r2 || r3*r4 means "H1 and H2, or H3 and H4" (Spiers et al. 2026, eq. 10); the R text is fully bracketed', () => {
    const a = agrees('r1*r2 || r3*r4', 4, r => (r[0] * r[1] + r[2] * r[3] >= 1 ? 1 : 0));
    if (a !== true) return a;
    const R = gainToR(parseGain('r1*r2 || r3*r4', 4).ast, 4);
    return R === '((r1 * r2) || (r3 * r4))' || 'R text ' + R;
  });
  check('Hypotheses the gain does not use are added to the R text as 0 * rk, so multigrain counts all of them', () => {
    const R = gainToR(parseGain('r1 || r3', 5).ast, 5);
    return R === '(r1 || r3) + 0 * r2 + 0 * r4 + 0 * r5' || 'R text ' + R;
  });
  check('Gain functions multigrain cannot read are refused with a message', () => {
    const bad = ['', 'r1 && (r2 + r3)', '-r1 + r2', 'r5', 'R1', 'x1 + r2', '(r1 + r2', 'r1 + r2)', 'r1 r2', '2r1', 'r1 && 0.5', 'r1 ^ 2', '1e-3 * r1', 'r0', '3 + 4'];
    for (const t of bad) { const g = parseGain(t, 4); if (g.ok) return `"${t}" was accepted`; if (!g.msg) return `"${t}" gave no message`; }
    return true;
  });
  check('Elicited gain, osteoporosis example (Spiers et al. 2026, p. 8): v_base 0.667, v_2 0.222, v_3 0.111', () => {
    const e = elicitGain(3, [1], 'all', { 2: 90, 3: 45 }, 150);
    if (!e.ok) return e.msg;
    const got = [e.vBase, e.v[2], e.v[3]], want = [0.667, 0.222, 0.111];
    if (got.some((x, i) => Math.abs(x - want[i]) > 5e-4)) return 'got ' + got.map(x => x.toFixed(4)).join(', ');
    return e.expr === 'r1 * (0.6667 + 0.2222*r2 + 0.1111*r3)' || 'expression ' + e.expr;
  });
  check('Elicited gain, Example 3 (Spiers et al. 2026, p. 14): v_base 0.556; v_3, v_4, v_5 = 0.252, 0.148, 0.044', () => {
    const e = elicitGain(5, [1, 2], 'all', { 3: 85, 4: 50, 5: 15 }, 180);
    if (!e.ok) return e.msg;
    const got = [e.vBase, e.v[3], e.v[4], e.v[5]], want = [0.556, 0.252, 0.148, 0.044];
    if (got.some((x, i) => Math.abs(x - want[i]) > 5e-4)) return 'got ' + got.map(x => x.toFixed(4)).join(', ');
    return parseGain(e.expr, 5).ok || 'the elicited expression does not parse: ' + e.expr;
  });
  const fixedSeq = order => {
    const m = order.length, w = new Float64Array(m), g = new Float64Array(m * m);
    w[order[0]] = 1;
    for (let k = 0; k + 1 < m; k++) g[order[k] * m + order[k + 1]] = 1;
    return { m, w, g };
  };
  const near = (r, want) => Math.abs(r.mean - want) <= 3 * r.se + 0.0005;
  check('Expected gain, Spiers et al. (2026) Example 3 (Table 4, p. 16): H1, H2, then Holm on H3 to H5 gives 0.770 (20,000 trials)', () => {
    const S = [1, .8, .5, .5, .8, .8, 1, .5, .5, .8, .5, .5, 1, .5, .5, .5, .5, .5, 1, .5, .8, .8, .5, .5, 1];
    const g = parseGain('r1 * r2 * (0.556 + 0.252*r3 + 0.148*r4 + 0.044*r5)', 5).fn;
    const holm = { m: 5, w: Float64Array.of(1, 0, 0, 0, 0), g: new Float64Array(25) };
    holm.g[1] = 1; for (const j of [2, 3, 4]) holm.g[5 + j] = 1 / 3;
    for (const i of [2, 3, 4]) for (const j of [2, 3, 4]) if (i !== j) holm.g[i * 5 + j] = 0.5;
    const r = expectedGain(holm, [0.90, 0.90, 0.80, 0.70, 0.85], S, 0.025, g, 20000);
    return near(r, 0.770) || `${r.mean.toFixed(4)} (SE ${r.se.toFixed(4)}), paper 0.770`;
  });
  check('Expected gain, Spiers et al. (2026) Example 4 (Table 5, p. 16): fixed sequence gives 0.803 (20,000 trials)', () => {
    const S = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) S.push(i === j ? 1 : 0.7);
    const g = parseGain('r1 * (0.4 + 0.2*r2 + 0.2*r3 + 0.2*r4)', 4).fn;
    const r = expectedGain(fixedSeq([0, 1, 2, 3]), [0.90, 0.90, 0.80, 0.70], S, 0.025, g, 20000);
    return near(r, 0.803) || `${r.mean.toFixed(4)} (SE ${r.se.toFixed(4)}), paper 0.803`;
  });
  return res;
}
