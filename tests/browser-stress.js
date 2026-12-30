/* Browser stress test: drives the standalone build with real clicks, keys and typing. */
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const results = []; let fails = 0; let last = '';
const errors = [];
async function step(name, fn) {
  const t0 = Date.now();
  try { const r = await fn(); const ok = r === true || r === undefined; results.push({ name, ok, detail: ok ? '' : String(r), ms: Date.now() - t0 }); if (!ok) fails++; }
  catch (e) { results.push({ name, ok: false, detail: 'THREW ' + (e.message || e).split('\n')[0] + ' [last: ' + last + ']', ms: Date.now() - t0 }); fails++; }
}
(async () => {
  /* Set SKETCHPAD_CHROME to a Chromium executable, or leave it unset to use the Playwright-managed browser (npx playwright install chromium). */
  const b = await chromium.launch({ executablePath: process.env.SKETCHPAD_CHROME || undefined, args: ['--no-sandbox'] });
  const context = await b.newContext({ viewport: { width: 1400, height: 900 } });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  for (const m of ['click', 'fill', 'selectOption', 'check', 'uncheck', 'press', 'dblclick']) { const orig = page[m].bind(page); page[m] = (sel, ...a) => { last = m + ' ' + sel; return orig(sel, ...a); }; }
  const openDet = async id => { const d = page.locator('#' + id); if (!(await d.count())) throw new Error(id + ' missing'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await page.waitForTimeout(60); } };
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|font|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', async d => { errors.push('dialog: ' + d.message()); await d.dismiss(); });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const nodeCount = () => ev(() => G.nodes.length);
  const status = () => page.locator('#statusBar').innerText();
  const nodeBox = async i => { const el = page.locator('[data-node]').nth(i); return el.boundingBox(); };
  const sleep = ms => page.waitForTimeout(ms);

  await page.goto(FILE);
  await sleep(700);

  await step('Loads with the example graph, status and hint chip', async () => {
    if (await nodeCount() !== 4) return 'nodes ' + await nodeCount();
    const s = await status(); if (!/Valid graph/.test(s)) return 'status: ' + s;
    if (await page.locator('#hintChip').isHidden()) return 'hint chip hidden';
    const t = await page.title(); if (!/Sketchpad/.test(t)) return 'title ' + t;
  });

  await step('Link preview (1.4.9): the head has a description and Open Graph tags, and docs/preview.png is 1200 x 627', async () => {
    const m = await ev(() => { const g = s => (document.head.querySelector(s) || {}).content || ''; return { d: g('meta[name="description"]'), t: g('meta[property="og:title"]'), od: g('meta[property="og:description"]'), u: g('meta[property="og:url"]'), i: g('meta[property="og:image"]'), c: g('meta[name="twitter:card"]') }; });
    if (!m.d || m.od !== m.d) return 'description ' + JSON.stringify(m);
    if (m.t !== 'Multiplicity Graph Sketchpad') return 'og:title ' + m.t;
    const site = 'https://niamhfitzgerald.github.io/multiplicity-graph-sketchpad/';
    if (m.u !== site || m.i !== site + 'docs/preview.png') return 'urls ' + m.u + ' ' + m.i;
    if (m.c !== 'summary_large_image') return 'twitter:card ' + m.c;
    const png = require('fs').readFileSync(path.join(path.dirname(FILE.replace('file://', '')), 'docs', 'preview.png'));
    const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
    if (w !== 1200 || h !== 627) return 'preview.png is ' + w + ' x ' + h;
  });

  await step('Every template loads from the toolbar select without errors', async () => {
    const opts = await page.locator('#templateSelect option').evaluateAll(os => os.map(o => o.value).filter(Boolean));
    for (const v of opts) {
      await page.selectOption('#templateSelect', v);
      await sleep(120);
      const n = await nodeCount(); if (n < 2) return `${v}: ${n} nodes`;
      const s = await status(); if (/Error/.test(s)) return `${v}: ${s}`;
      const sel = await page.locator('#templateSelect').inputValue(); if (sel !== '') return 'select did not reset';
    }
    /* the entangled templates come last; leave an ordinary graph for the steps that follow */
    await page.selectOption('#templateSelect', 'holm'); await sleep(120);
    /* 30 with Plain language off (the default): the five statistician-only templates are in (four up to 1.4.34) (21 up to 1.3.1, with Advanced off;
       25 up to 1.4.34; 1.4.35 adds the Xi and Brockmann (2026) Fig. 1, Huque, Alosh and Bhore (2011) Fig. 3,
       Cavender et al. (2027) Fig. 2 and Maher et al. (2026) supplemental Fig. 1b templates, and Procedure B2 of
       Dmitrienko and Paux (2017), which is statistician only) */
    return opts.length === 30 || 'expected 30 options, got ' + opts.length;
  });

  await step('Starter cards: clear graph, size buttons, each card, Import from R', async () => {
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(100);
    if (await nodeCount() !== 0) return 'clear failed';
    if (await page.locator('#starter').isHidden()) return 'starter hidden';
    await page.click('[data-size="1"]'); await page.click('[data-size="1"]');
    if ((await page.locator('#starterM').innerText()) !== '5') return 'size ' + await page.locator('#starterM').innerText();
    for (let i = 0; i < 10; i++) await page.click('[data-size="1"]');
    if ((await page.locator('#starterM').innerText()) !== '10') return 'size cap';
    await page.click('[data-start="holm"]'); await sleep(150);
    if (await nodeCount() !== 10) return 'holm 10 gave ' + await nodeCount();
    for (const k of ['fixed', 'fallback', 'parallel', 'bretz']) {
      await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(80);
      await page.click(`[data-start="${k}"]`); await sleep(120);
      if (await nodeCount() < 3) return k + ' card';
    }
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(80);
    await page.click('[data-start="import"]'); await sleep(150);
    if (await page.locator('#tab-matrix').isHidden()) return 'import card did not open the matrix tab';
    if (!(await page.locator('#det-import').evaluate(d => d.open))) return 'import details not open';
  });

  await step('Improved fallback I for any m: start card and toolbar entry take typed weights, refuse bad ones, Escape and Cancel close the box', async () => {
    if (await nodeCount()) { await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(80); }
    await page.click('#tabbtn-graph'); await sleep(60);
    for (let i = 0; i < 12; i++) await page.click('[data-size="-1"]');
    await page.click('[data-size="1"]'); await page.click('[data-size="1"]');
    await page.click('[data-start="improvedFallbackI"]'); await sleep(100);
    if (await page.locator('#starterWeights').isHidden()) return 'weights box hidden';
    if ((await page.inputValue('#starterW')) !== '1/4, 1/4, 1/4, 1/4') return 'prefill ' + await page.inputValue('#starterW');
    await page.click('[data-size="-1"]'); await sleep(60);
    if ((await page.inputValue('#starterW')) !== '1/3, 1/3, 1/3') return 'prefill after size change ' + await page.inputValue('#starterW');
    await page.fill('#starterW', '0.5, 0.6'); await page.press('#starterW', 'Enter'); await sleep(100);
    if (await nodeCount() !== 0) return 'bad weights made a graph';
    if (!/more than 1/.test(await page.locator('#starterWMsg').innerText())) return 'no message for bad weights';
    await page.press('#starterW', 'Escape'); await sleep(60);
    if (!(await page.locator('#starterWeights').isHidden())) return 'Escape did not close the start box';
    await page.click('[data-start="improvedFallbackI"]'); await sleep(60);
    await page.fill('#starterW', '1/2, 3/10, 1/5'); await page.click('#starterWBtn'); await sleep(200);
    if (await nodeCount() !== 3) return 'start card gave ' + await nodeCount() + ' nodes';
    const ret = await ev(() => G.edges.filter(e => e.from === G.nodes[2].id).map(e => Q.exact(e.g)).join(' '));
    if (ret !== '5/8 3/8') return 'return transitions ' + ret;
    if (!/alpha-exhaustive\./.test(await status())) return 'status: ' + await status();
    /* toolbar entry with a graph open */
    await page.selectOption('#templateSelect', 'improvedFallbackIAny'); await sleep(150);
    if (!(await page.locator('#tplW').count())) return 'Graph panel box missing';
    if ((await page.inputValue('#tplW')) !== '1/3, 1/3, 1/3') return 'panel prefill ' + await page.inputValue('#tplW');
    await page.fill('#tplW', 'a, b'); await page.click('[data-action="tpl-w-create"]'); await sleep(100);
    if (await nodeCount() !== 3) return 'bad panel weights changed the graph';
    if (!/Could not read/.test(await page.locator('#tplWMsg').innerText())) return 'no panel message';
    if ((await page.inputValue('#tplW')) !== 'a, b') return 'typed text lost on re-render';
    await page.click('[data-action="tpl-w-cancel"]'); await sleep(60);
    if (await page.locator('#tplW').count()) return 'Cancel left the box open';
    await page.selectOption('#templateSelect', 'improvedFallbackIAny'); await sleep(100);
    await page.fill('#tplW', 'c(0.4, 0.25, 0.25, 0.05, 0.05)'); await page.press('#tplW', 'Enter'); await sleep(250);
    if (await nodeCount() !== 5) return 'panel gave ' + await nodeCount() + ' nodes';
    const ret5 = await ev(() => G.edges.filter(e => e.from === G.nodes[4].id).map(e => Q.exact(e.g)).join(' '));
    if (ret5 !== '8/19 5/19 5/19 1/19') return 'm = 5 return transitions ' + ret5;
    if (await page.locator('#tplW').count()) return 'box still open after Create';
    await page.click('#undoBtn'); await sleep(150);
    if (await nodeCount() !== 3) return 'undo gave ' + await nodeCount();
    await page.selectOption('#templateSelect', 'improvedFallbackIAny'); await sleep(100);
    await page.press('#tplW', 'Escape'); await sleep(60);
    if (await page.locator('#tplW').count()) return 'Escape left the panel box open';
    /* leave the page as the previous step did: empty canvas, Import from R open */
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(80);
    await page.click('[data-start="import"]'); await sleep(150);
  });

  await step('Matrix import: R code builds a graph; bad input gives a readable message; fill in current graph', async () => {
    await page.fill('#imp-w', 'c(1/2, 1/2, 0, 0)');
    await page.fill('#imp-g', 'matrix(c(0, 1/2, 1/2, 0,\n 1/2, 0, 0, 1/2,\n 0, 1, 0, 0,\n 1, 0, 0, 0), nrow = 4, byrow = TRUE)');
    await page.fill('#imp-names', 'c("A", "B", "C", "D")');
    await page.click('[data-action="import"]'); await sleep(200);
    if (await nodeCount() !== 4) return 'import count';
    const msg = await page.locator('#imp-msg').innerText(); if (!/Built a graph with 4/.test(msg)) return msg;
    const labels = await ev(() => G.nodes.map(n => n.label).join()); if (labels !== 'A,B,C,D') return labels;
    await page.fill('#imp-g', 'matrix(c(0, 1, 1), nrow = 2)'); await page.click('[data-action="import"]'); await sleep(100);
    const bad = await page.locator('#imp-msg').innerText(); if (!/✕/.test(bad) || /undefined|TypeError/.test(bad)) return 'bad message: ' + bad;
    await page.fill('#imp-w', ''); await page.click('[data-action="import"]'); await sleep(100);
    if (!/weight vector first/.test(await page.locator('#imp-msg').innerText())) return 'empty weights message';
    await page.click('[data-action="import-current"]'); await sleep(50);
    const w = await page.inputValue('#imp-w'); if (!/c\(1\/2, 1\/2, 0, 0\)/.test(w)) return 'fill current: ' + w;
    await page.fill('#imp-w', 'c(1/3, 1/3, 1/3)'); await page.fill('#imp-g', '0 1 0\n0 0 1\n1 0 0'); await page.fill('#imp-names', ''); await page.click('[data-action="import"]'); await sleep(150);
    if (await nodeCount() !== 3) return 'plain import';
  });

  await step('Matrix cells: editing syncs to the canvas; bad values are flagged; diagonal is an error with a fix', async () => {
    const first = await page.locator('[data-mw]').first();
    await first.fill('1/2'); await first.press('Tab'); await sleep(150);
    const w = await ev(() => Q.exact(G.nodes[0].w)); if (w !== '1/2') return 'weight sync ' + w;
    const s = await status(); if (!/add up to 7\/6/.test(s)) return 'status after >1: ' + s;
    await page.click('#statusBar [data-fix]'); await sleep(150);
    if (!/Valid graph/.test(await status())) return 'fix did not work: ' + await status();
    const cell = page.locator('[data-mg]').first(); // diagonal 0,0
    await cell.fill('0.5'); await cell.press('Tab'); await sleep(150);
    if (!/Diagonal/.test(await status())) return 'diagonal not flagged';
    await page.click('#statusBar [data-fix]'); await sleep(150);
    if (/Diagonal/.test(await status())) return 'diagonal fix';
    const cell2 = page.locator('[data-mg]').nth(1);
    await cell2.fill('1/0'); await cell2.press('Tab'); await sleep(100);
    if (!(await cell2.evaluate(e => e.classList.contains('bad')))) return 'bad class missing';
    await cell2.fill('1'); await cell2.press('Tab'); await sleep(100);
  });

  await step('Canvas: double-click adds a hypothesis, drag moves it, drag handle creates a transition, inline edit, rename, delete, undo, redo', async () => {
    await page.selectOption('#templateSelect', 'holm'); await sleep(150);
    await page.click('#tabbtn-graph');
    const c = await page.locator('#canvas').boundingBox();
    await page.mouse.dblclick(c.x + 80, c.y + c.height - 80); await sleep(150);
    if (await nodeCount() !== 4) return 'dblclick add: ' + await nodeCount();
    if (!(await page.locator('#tab-graph h2').first().innerText()).includes('Hypothesis H4')) return 'new node not selected in panel';
    // drag the new node
    const b4 = await nodeBox(3);
    await page.mouse.move(b4.x + b4.width / 2, b4.y + b4.height / 2); await page.mouse.down(); await page.mouse.move(b4.x + 200, b4.y - 100, { steps: 8 }); await page.mouse.up(); await sleep(100);
    const b4b = await nodeBox(3); if (Math.abs(b4b.x - b4.x) < 50) return 'drag did not move node';
    // create a transition by dragging the handle of H4 onto H1
    await page.locator('[data-node]').nth(3).click(); await sleep(50);
    const h = await page.locator('[data-node]').nth(3).locator('.handle').boundingBox();
    const b1 = await nodeBox(0);
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2, { steps: 10 }); await page.mouse.up(); await sleep(150);
    if (await page.locator('#inlineEdit').isHidden()) return 'inline editor did not open after link';
    await page.fill('#inlineEdit', '1/2'); await page.keyboard.press('Enter'); await sleep(150);
    const e = await ev(() => { const n4 = G.nodes[3], n1 = G.nodes[0]; const ed = G.edges.find(x => x.from === n4.id && x.to === n1.id); return ed ? Q.exact(ed.g) : 'none'; });
    if (e !== '1/2') return 'edge weight ' + e;
    // rename by double-clicking the label area
    const nb = await nodeBox(3);
    await page.mouse.dblclick(nb.x + nb.width / 2, nb.y + nb.height / 2 - 12); await sleep(120);
    if (await page.locator('#inlineEdit').isHidden()) return 'rename editor did not open';
    await page.fill('#inlineEdit', 'Hnew'); await page.keyboard.press('Enter'); await sleep(100);
    if ((await ev(() => G.nodes[3].label)) !== 'Hnew') return 'rename failed: ' + await ev(() => G.nodes[3].label);
    // bad inline weight stays open with .bad
    await page.mouse.dblclick(nb.x + nb.width / 2, nb.y + nb.height / 2 + 14); await sleep(120);
    await page.fill('#inlineEdit', '1/0'); await page.keyboard.press('Enter'); await sleep(80);
    if (!(await page.locator('#inlineEdit').evaluate(e => e.classList.contains('bad')))) return 'bad inline weight not flagged';
    await page.keyboard.press('Escape'); await sleep(80);
    // delete with keyboard
    await page.locator('[data-node]').nth(3).click(); await page.keyboard.press('Delete'); await sleep(100);
    if (await nodeCount() !== 3) return 'delete failed';
    await page.keyboard.press('Control+z'); await sleep(100);
    if (await nodeCount() !== 4) return 'undo failed';
    await page.keyboard.press('Control+y'); await sleep(100);
    if (await nodeCount() !== 3) return 'redo failed';
    await page.click('#undoBtn'); await sleep(100); if (await nodeCount() !== 4) return 'undo button';
    await page.click('#redoBtn'); await sleep(100); if (await nodeCount() !== 3) return 'redo button';
  });

  await step('Graph panel: label, weight, p, description, group, colour, connect button, equal weights', async () => {
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
    await page.click('#tab-graph [data-action="select-node"]'); await sleep(100);
    await page.fill('#node-label', 'Dose A'); await page.press('#node-label', 'Tab'); await sleep(120);
    if ((await ev(() => G.nodes[0].label)) !== 'Dose A') return 'label';
    await page.fill('#node-w', '0.3'); await page.press('#node-w', 'Tab'); await sleep(120);
    if ((await ev(() => Q.exact(G.nodes[0].w))) !== '3/10') return 'weight';
    await page.fill('#node-w', 'x y'); await page.press('#node-w', 'Tab'); await sleep(80);
    if (!(await page.locator('#node-w').evaluate(e => e.classList.contains('bad')))) return 'bad weight not flagged';
    await page.fill('#node-w', '1/2'); await page.press('#node-w', 'Tab'); await sleep(120);
    await page.fill('#node-p', '0.5'); await page.press('#node-p', 'Tab'); await sleep(120);
    if ((await ev(() => G.nodes[0].p)) !== '0.5') return 'p';
    await page.click('#det-ndesc summary'); await page.fill('#node-desc', 'dose A, primary'); await page.press('#node-desc', 'Tab'); await sleep(120);
    await page.fill('#node-group', 'primary'); await page.press('#node-group', 'Tab'); await sleep(150);
    if ((await ev(() => G.nodes[0].group)) !== 'primary') return 'group';
    if (!(await page.locator('.band').count())) return 'group band not drawn';
    await page.click('.swatch[aria-label="Green"]'); await sleep(100);
    if ((await ev(() => G.nodes[0].color)) !== '#d3ecd4') return 'colour';
    await page.click('[data-action="color-all"]'); await sleep(100);
    if (!(await ev(() => G.nodes.every(n => n.color === '#d3ecd4')))) return 'colour all';
    await page.click('[data-action="deselect"]'); await sleep(80);
    await page.click('[data-action="equal-w"]'); await sleep(100);
    if (!(await ev(() => G.nodes.every(n => Q.exact(n.w) === '1/4')))) return 'equal weights';
    await page.click('#undoBtn'); await sleep(80);
    // connect button then click target
    await page.click('#tab-graph [data-action="select-node"]'); await sleep(80);
    const others = await page.locator('[data-action="connect"]').count(); if (!others) return 'connect button missing';
    await page.click('[data-action="connect"]'); await sleep(80);
    if (!/Click the hypothesis/.test(await page.locator('#hintText').innerText())) return 'linking hint';
    await page.keyboard.press('Escape'); await sleep(80);
    if (/Click the hypothesis/.test(await page.locator('#hintText').innerText())) return 'escape did not cancel linking';
  });

  await step('Variables: typing γ makes a variable; value edits re-evaluate; replace variables', async () => {
    await page.selectOption('#templateSelect', 'successive'); await sleep(150);
    await ev(() => setPlain(false)); await sleep(100);
    const vars = await ev(() => Object.keys(G.vars).sort().join()); if (vars !== 'γ,δ') return 'vars ' + vars;
    await page.click('#tabbtn-graph');
    if (!(await page.locator('#det-vars').evaluate(d => d.open))) await page.click('#det-vars summary');
    await page.fill('#var-γ', '1/4'); await page.press('#var-γ', 'Tab'); await sleep(150);
    const g = await ev(() => Q.exact(G.edges.find(e => e.expr === 'γ').g)); if (g !== '1/4') return 'gamma value ' + g;
    await page.fill('#var-γ', 'nope'); await page.press('#var-γ', 'Tab'); await sleep(80);
    if (!(await page.locator('#var-γ').evaluate(e => e.classList.contains('bad')))) return 'bad var not flagged';
    await page.fill('#var-γ', '1/4'); await page.press('#var-γ', 'Tab'); await sleep(80);
    await page.click('[data-action="vars-fix"]'); await sleep(120);
    if ((await ev(() => Object.keys(G.vars).length)) !== 0) return 'vars not replaced';
    if ((await ev(() => Q.exact(G.edges[0].g))) !== '1/4') return 'values lost after replace';
  });

  await step('Statistician-only templates (data-adv): in the picker with Plain language off, loaded with their variables, taken out with it on', async () => {
    const adv = await page.locator('#templateSelect option[data-adv]').evaluateAll(os => os.map(o => o.value));
    if (!adv.includes('hungWang') || !adv.includes('efficacySafety')) return 'statistician-only options: ' + adv.join(',');
    const full = await page.locator('#templateSelect option').evaluateAll(os => os.map(o => o.value));
    for (const v of adv) {
      await page.selectOption('#templateSelect', v); await sleep(150);
      const n = await nodeCount(); if (n < 2) return `${v}: ${n} nodes`;
    }
    await page.selectOption('#templateSelect', 'hungWang'); await sleep(150);
    const lab = await ev(() => G.nodes.map(n => n.label).join('|')); if (lab !== 'H1,NI|H1,S|H2,NI|H2,S') return 'labels ' + lab;
    const vars = await ev(() => Object.keys(G.vars).sort().join('')); if (vars !== 'ντω') return 'vars ' + vars;
    const s = await status(); if (!/H2,S has no outgoing/.test(s)) return 'status: ' + s;
    await page.check('#plainToggle'); await sleep(100);
    const simple = await page.locator('#templateSelect option').evaluateAll(os => os.map(o => o.value));
    if (adv.some(v => simple.includes(v))) return 'statistician-only options still listed with Plain language on';
    await page.uncheck('#plainToggle'); await sleep(100);
    const back = await page.locator('#templateSelect option').evaluateAll(os => os.map(o => o.value));
    if (!adv.every(v => back.includes(v))) return 'statistician-only options not restored';
    if (back.join() !== full.join()) return 'options not back in their places: ' + back.join(',');
  });

  await step('Test tab, Bonferroni: enter p-values, step, run, step back, redo, reset, what-if, order table, what would it take', async () => {
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
    await page.click('#tabbtn-test');
    const ps = ['0.004', '0.009', '0.011', '0.03'];
    const inputs = page.locator('[data-p]');
    for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); await sleep(60); }
    await page.click('[data-action="enter-test"]'); await sleep(150);
    if (!(await page.locator('.node.can-reject').count())) return 'no rejectable highlight';
    await page.click('[data-action="step"]'); await sleep(1600);
    if ((await ev(() => T.step)) !== 1) return 'step';
    await page.click('[data-action="step-back"]'); await sleep(150); if ((await ev(() => T.step)) !== 0) return 'step back';
    await page.click('[data-action="redo-step"]'); await sleep(1600); if ((await ev(() => T.step)) !== 1) return 'redo step';
    await page.click('[data-action="run"]'); await sleep(2500);
    const res = await page.locator('.result-card').innerText(); if (!/Rejected: H1, H2, H3/.test(res) || !/Not rejected: H4/.test(res)) return 'result: ' + res;
    if (!/3 steps/.test(await page.locator('#det-steps summary').innerText())) return 'step log summary';
    await page.click('[data-action="reset"]'); await sleep(100); if ((await ev(() => T.step)) !== 0) return 'reset';
    // click a non-rejectable node shows a message
    await page.locator('[data-node]').nth(3).click(); await sleep(100);
    if (!/can't be rejected yet/.test(await page.locator('#hintText').innerText())) return 'message for H4: ' + await page.locator('#hintText').innerText();
    // click rejectable H2 then H1
    await page.locator('[data-node]').nth(1).click(); await sleep(1500);
    await page.locator('[data-node]').nth(0).click(); await sleep(1500);
    await page.click('[data-action="run"]'); await sleep(2000);
    if (!(await page.locator('#det-order').count())) return 'order section missing';
    await openDet('det-order'); await sleep(50);
    const ord = await page.locator('#det-order').innerText(); if (!/different order/.test(ord) || !/same result|Same result/.test(ord)) return 'order text: ' + ord.slice(0, 300);
    await page.click('[data-action="try-order"]'); await sleep(100);
    // what if
    await page.click('[data-action="mode-whatif"]'); await sleep(100);
    await page.locator('[data-node]').nth(3).click(); await sleep(1500);
    if (!(await ev(() => T.whatIfUsed && T.step === 1))) return 'what if reject';
    await page.click('[data-action="mode-p"]'); await sleep(100);
    // what would it take
    if (!(await page.locator('#det-wit').count())) return 'WIT missing';
    await openDet('det-wit');
    const wit = await page.locator('#det-wit').innerText(); if (!/H4/.test(wit)) return 'wit text';
    const show = page.locator('[data-action="wit-show"]').first(); if (await show.count()) { await show.click(); await sleep(100); if (!(await page.locator('.wit-target').count())) return 'wit highlight'; await page.click('[data-action="wit-hide"]'); }
    await page.click('[data-action="exit-test"]'); await sleep(100);
    if ((await ev(() => mode)) !== 'design') return 'exit test';
  });

  await step('Test tab: bad p-values flagged; paste p-values; adjusted p-values section', async () => {
    await page.click('#tabbtn-test');
    const inp = page.locator('[data-p]').first();
    await inp.fill('1.5'); await inp.press('Tab'); await sleep(120);
    if (!/must be a number between 0 and 1/.test(await page.locator('#tab-test').innerText())) return 'bad p message';
    await inp.fill('abc'); await inp.press('Tab'); await sleep(120);
    if (!(await inp.evaluate(e => e.classList.contains('bad')))) return 'bad class';
    if (!(await page.locator('#det-paste').count())) return 'paste section missing (Plain language on?)';
    await openDet('det-paste');
    await page.fill('#pastePs', 'c(0.01, 0.02)'); await page.click('[data-action="paste-p"]'); await sleep(80);
    if (!/Found 2 values for 4/.test(await page.locator('#pasteMsg').innerText())) return 'paste count message';
    await page.fill('#pastePs', '0.004 0.009 0.011 0.03'); await page.click('[data-action="paste-p"]'); await sleep(150);
    if ((await ev(() => G.nodes.map(n => n.p).join())) !== '0.004,0.009,0.011,0.03') return 'paste values';
    if (!(await page.locator('#det-adj').count())) return 'adjusted p section missing';
    await openDet('det-adj');
    const adj = await page.locator('#det-adj').innerText(); if (!/0\.008/.test(adj) || !/0\.022/.test(adj)) return 'adjusted values: ' + adj.slice(0, 200);
  });

  await step('Closed tests through the UI: Simes, Simes within groups (no groups warning), parametric (fill, run, exact for a block of four with no SE, two-sided refused, incomplete block, clear)', async () => {
    if ((await ev(() => mode)) === 'test') { await page.click('[data-action="exit-test"]'); await sleep(100); }
    await openDet('det-testtype');
    await page.selectOption('#testType', 'simes'); await sleep(150);
    await page.click('[data-action="run"]'); await sleep(800);
    const r1 = await page.locator('.result-card').innerText(); if (!/Rejected: H1, H2, H3/.test(r1)) return 'simes result: ' + r1;
    if (!/Weighted Simes/.test(await page.locator('#det-adj').innerText())) return 'simes adj header';
    await page.click('[data-action="exit-test"]'); await sleep(100);
    await openDet('det-testtype');
    await page.selectOption('#testType', 'simes-groups'); await sleep(150);
    if (!/No groups are set|Groups: primary, secondary/.test(await page.locator('#det-testtype').innerText())) return 'groups note missing: open=' + await page.locator('#det-testtype').evaluate(x => x.open) + ' od=' + await ev(() => [...openDetails].join('|')) + ' mode=' + await ev(() => mode) + ' ' + (await page.locator('#det-testtype').innerText()).slice(0, 300);
    await page.selectOption('#testType', 'parametric'); await sleep(150);
    if (!/same as Bonferroni/.test(await page.locator('#det-testtype').innerText())) return 'no-correlation note missing';
    await page.fill('#tcFill', '0.5'); await page.click('[data-action="tc-fill"]'); await sleep(150);
    if ((await ev(() => Object.keys(G.test.corr).length)) !== 6) return 'fill count';
    await page.click('[data-action="run"]'); await sleep(200);
    await page.waitForFunction(() => CT && CT.type === 'parametric', null, { timeout: 20000 }); await sleep(300);
    const adj = await ev(() => CT.adj.map(x => x.toFixed(4)).join(' ')); if (adj !== '0.0076 0.0115 0.0205 0.0300') return 'parametric adj ' + adj;
    const sec = await page.locator('#det-adj').innerText(); if (!/exact numerical integration/.test(sec) || /largest Monte Carlo standard error/.test(sec) || (await ev(() => CT.se)) != null) return 'block of four should be exact with no SE: ' + sec.slice(0, 300);
    await page.click('[data-action="exit-test"]'); await sleep(100);
    await openDet('det-testtype');
    await page.selectOption('#sidedSelect', 'two'); await sleep(150);
    await page.click('[data-action="run"]'); await sleep(300);
    const hint = await page.locator('#hintText').innerText(); if (!/one-sided/.test(hint)) return 'two-sided not refused: ' + hint;
    await page.selectOption('#sidedSelect', 'one'); await sleep(100);
    const tc = page.locator('[data-tcorr]').first(); await tc.fill(''); await tc.press('Tab'); await sleep(150);
    if (!/complete within each block/.test(await page.locator('#det-testtype').innerText())) return 'incomplete block message';
    await tc.fill('2'); await tc.press('Tab'); await sleep(80); if (!(await tc.evaluate(e => e.classList.contains('bad')))) return 'corr > 1 not flagged';
    await page.click('[data-action="tc-clear"]'); await sleep(100); if ((await ev(() => Object.keys(G.test.corr).length)) !== 0) return 'clear';
    await page.click('[data-action="tc-from-sim"]'); await sleep(100); if ((await ev(() => Object.keys(G.test.corr).length)) !== 6) return 'from sim';
    await page.check('#upscaleToggle'); await sleep(100); if (!(await ev(() => G.test.upscale))) return 'upscale';
    await page.uncheck('#upscaleToggle'); await sleep(100);
    await page.selectOption('#testType', 'bonferroni'); await sleep(100);
  });

  await step('Power tab: run 2,000 simulations, keep, rename, compare, clear, R code, bad inputs, closed-test power', async () => {
    await page.click('#tabbtn-power'); await sleep(100);
    await page.selectOption('#sim-n', '2000');
    await page.click('[data-action="sim-run"]');
    await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 20000 }); await sleep(100);
    const t = await page.locator('#tab-power').innerText(); if (!/Results \(2,?000/i.test(t) || !/At least one rejected/.test(t)) return 'results: ' + t.slice(t.indexOf('Simulations') - 50, t.indexOf('Simulations') + 600);
    await page.click('[data-action="sim-keep"]'); await sleep(100);
    if (!/1 kept/.test(await page.locator('#det-runs summary').innerText())) return 'keep';
    const rn = page.locator('[data-runname]').first(); await rn.fill('Design A'); await rn.press('Tab'); await sleep(50);
    if ((await ev(() => SIM.runs[0].name)) !== 'Design A') return 'rename';
    await page.fill('#sim-rho', '0.9'); await page.press('#sim-rho', 'Tab'); await sleep(100);
    if (!(await page.locator('.stale').count())) return 'stale note missing: ' + await ev(() => [SIM.result && SIM.result.sig === simSig() + testType() + G.test.upscale, SIM.rho, SIM.useMatrix].join());
    await page.fill('#tab-power [data-pw]', '150'); await page.press('#tab-power [data-pw]', 'Tab'); await sleep(80);
    await page.click('[data-action="sim-run"]'); await sleep(100);
    if (!/percentage between 0 and 100/.test(await page.locator('#tab-power').innerText())) return 'bad power message';
    await page.fill('#tab-power [data-pw]', '80'); await page.press('#tab-power [data-pw]', 'Tab'); await sleep(80);
    await page.fill('#sim-rho', '1.5'); await page.press('#sim-rho', 'Tab'); await sleep(80);
    await page.click('[data-action="sim-run"]'); await sleep(100);
    if (!/between −1 and 1/.test(await page.locator('#tab-power').innerText())) return 'bad rho message';
    await page.fill('#sim-rho', '0.5'); await page.press('#sim-rho', 'Tab'); await sleep(80);
    await openDet('det-corr'); await page.check('#sim-usematrix'); await sleep(80);
    const sc = page.locator('#tab-power [data-corr]').first(); await sc.fill('-0.99'); await sc.press('Tab');
    const sc2 = page.locator('#tab-power [data-corr]').nth(1); await sc2.fill('0.99'); await sc2.press('Tab');
    const sc3 = page.locator('#tab-power [data-corr]').nth(3); await sc3.fill('0.99'); await sc3.press('Tab'); await sleep(50);
    await page.click('[data-action="sim-run"]'); await sleep(150);
    if (!/positive semi-definite/.test(await page.locator('#tab-power').innerText())) return 'non-PSD message';
    await page.uncheck('#sim-usematrix'); await sleep(80);
    // correlations entered as 1 are capped at 0.999999 and the result text says so (1.1.6)
    await page.fill('#sim-rho', '1'); await page.press('#sim-rho', 'Tab'); await sleep(80);
    await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 20000 }); await sleep(100);
    const capT = await page.locator('#tab-power').innerText();
    if (!/Correlation: 1 for every pair \(6 pairs entered as 1 were set to 0\.999999/.test(capT)) return 'cap notice: ' + capT.slice(capT.indexOf('Correlation:'), capT.indexOf('Correlation:') + 120);
    await page.fill('#sim-rho', '0.5'); await page.press('#sim-rho', 'Tab'); await sleep(80);
    await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 20000 }); await sleep(100);
    if (/set to 0\.999999/.test(await page.locator('#tab-power').innerText())) return 'cap notice shown without a cap';
    await openDet('det-success'); await page.locator('[data-succ]').first().check(); await page.locator('[data-succ]').nth(1).check(); await page.check('input[name="sim-rule"][value="all"]'); await sleep(80);
    await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 20000 }); await sleep(100);
    if (!/Success \(all of H1, H2\)/.test(await page.locator('#tab-power').innerText())) return 'success rule text';
    await openDet('det-simr'); const code = await page.locator('#simRCode').innerText(); if (!/graph_calculate_power/.test(code) || !/power_marginal = c\(0.8/.test(code)) return 'R code: ' + code.slice(0, 200);
    // closed-test power
    await page.click('#tabbtn-test'); await openDet('det-testtype'); await page.selectOption('#testType', 'simes'); await sleep(100);
    await page.click('#tabbtn-power'); await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 30000 }); await sleep(100);
    if (!/Weighted Simes closed test/.test(await page.locator('#tab-power').innerText())) return 'simes power note';
    await page.click('[data-action="sim-clear"]'); await sleep(50); if ((await ev(() => SIM.runs.length)) !== 0) return 'clear runs';
    await page.click('#tabbtn-test'); await openDet('det-testtype'); await page.selectOption('#testType', 'bonferroni'); await sleep(100);
  });

  await step('Optimise tab: shared inputs, quick rules, build from values (p. 8 numbers), write your own, refusals, gain table, expected gain, Power tab shows the gain, simple mode hides it', async () => {
    await ev(() => { loadGraph(templateJSON('parallel')); SIM.success = { ids: [], rule: 'any' }; SIM.rho = '0.5'; SIM.useMatrix = false; OPT.source = 'quick'; OPT.quick = 'any'; OPT.text = ''; OPT.values = { reg: [], rule: 'all', scores: {}, anchor: '150' }; OPT.result = null; renderAll(); });
    await page.click('#tabbtn-optimise'); await sleep(100);
    const txt = () => page.locator('#tab-optimise').innerText();
    if (!/Tick at least one hypothesis/.test(await txt())) return 'no-tick message';
    await page.locator('#tab-optimise [data-osucc]').nth(0).check(); await page.locator('#tab-optimise [data-osucc]').nth(1).check(); await sleep(100);
    if ((await page.locator('#optExpr').innerText()) !== 'r1 || r2') return 'quick any: ' + await page.locator('#optExpr').innerText();
    if (!(await page.locator('#tab-power [data-succ]').nth(1).isChecked())) return 'ticks not shared with the Power tab';
    await page.click('#tab-optimise [data-oseg="quick"][data-val="all"]'); await sleep(100);
    if ((await page.locator('#optExpr').innerText()) !== 'r1 && r2' || !/both H1 and H2 are rejected/.test(await txt())) return 'quick all';
    await page.click('#tab-optimise [data-oseg="quick"][data-val="average"]'); await sleep(100);
    if ((await page.locator('#optExpr').innerText()) !== '(r1 + r2 + r3 + r4) / 4') return 'average';
    const ids = await ev(() => G.nodes.map(n => n.id));
    await page.click('#tab-optimise [data-oseg="source"][data-val="values"]'); await sleep(100);
    if (!/Tick the hypotheses that make up regulatory success/.test(await txt())) return 'values: no reg message';
    await page.locator('#tab-optimise [data-oreg]').nth(0).check(); await sleep(100);
    if (!/Give H2, H3, H4 a score/.test(await txt())) return 'values: score message';
    for (const [k, v] of [[1, '90'], [2, '45'], [3, '0']]) { await page.fill('#opt-score-' + ids[k], v); await page.locator('#opt-score-' + ids[k]).dispatchEvent('change'); await sleep(60); }
    if ((await page.locator('#optExpr').innerText()) !== 'r1 * (0.6667 + 0.2222*r2 + 0.1111*r3)') return 'osteoporosis gain: ' + await page.locator('#optExpr').innerText();
    await page.fill('#opt-anchor', '90'); await page.locator('#opt-anchor').dispatchEvent('change'); await sleep(100);
    if (!/100 or more/.test(await txt())) return 'anchor message';
    await page.fill('#opt-anchor', '150'); await page.locator('#opt-anchor').dispatchEvent('change'); await sleep(100);
    await page.click('#tab-optimise [data-oseg="source"][data-val="own"]'); await sleep(100);
    if ((await page.locator('#opt-text').inputValue()) !== 'r1 * (0.6667 + 0.2222*r2 + 0.1111*r3)') return 'own box not prefilled';
    await page.fill('#opt-text', 'r1 && (r2 + r3)'); await sleep(400);
    if (!(await page.locator('#optExpr mark').count()) || !/can only join/.test(await txt())) return 'refusal not shown';
    await page.fill('#opt-text', 'r1 - r2'); await sleep(400);
    if (!/negative for some rejection sets/.test(await txt())) return 'negative warning';
    await page.fill('#opt-text', 'r5'); await sleep(400);
    if (!/r5 does not exist/.test(await txt())) return 'r5 message';
    await page.fill('#opt-text', ''); await page.locator('#opt-text').focus(); await page.click('#tab-optimise [data-ins="r1"]'); await page.click('#tab-optimise [data-ins="||"]'); await page.click('#tab-optimise [data-ins="r2"]'); await sleep(400);
    if ((await page.locator('#opt-text').inputValue()) !== 'r1 || r2') return 'insert buttons: ' + await page.locator('#opt-text').inputValue();
    await page.fill('#opt-text', 'r1*r2 || r3*r4'); await sleep(400);
    if (!/either \(both H1 and H2 are rejected\) or \(both H3 and H4 are rejected\)/.test(await txt())) return 'reading: ' + (await txt()).match(/In words: [^\n]*/);
    await openDet('det-gaintable'); if ((await page.locator('#det-gaintable tbody tr').count()) !== 16) return 'gain table rows';
    await page.selectOption('#opt-n', '2000'); await page.click('[data-action="opt-run"]'); await page.waitForFunction(() => OPT.result && !OPT.running, null, { timeout: 20000 }); await sleep(100);
    const r = await ev(() => { const t = OPT.result.tally; return { n: t.n, g: t.gain / t.n }; });
    if (r.n !== 2000 || !(r.g > 0.3 && r.g < 0.9)) return 'expected gain result ' + JSON.stringify(r);
    if (!/Expected gain\n0\.\d{3} ± 0\.\d{3}/.test(await txt())) return 'result text';
    await page.fill('#opt-sim-rho', '0.2'); await page.locator('#opt-sim-rho').dispatchEvent('change'); await sleep(100);
    if (!(await page.locator('#tab-optimise .stale').count())) return 'stale note';
    await page.click('#tabbtn-power'); await sleep(60);
    if ((await page.locator('#sim-rho').inputValue()) !== '0.2') return 'rho not shared';
    await page.selectOption('#sim-n', '2000'); await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 20000 }); await sleep(100);
    if (!/Expected gain\n0\.\d{3} ± 0\.\d{3} gain function from the Optimise tab/.test(await page.locator('#tab-power').innerText())) return 'Power tab gain missing';
    await page.fill('#sim-rho', '0.5'); await page.locator('#sim-rho').dispatchEvent('change'); await sleep(100);
    await page.click('#tabbtn-optimise'); await sleep(60);
    if ((await page.locator('#opt-sim-rho').inputValue()) !== '0.5') return 'rho edit in the Power tab not shown';
    await page.check('#plainToggle'); await sleep(100);
    if (await page.locator('#tabbtn-optimise').isVisible() || (await ev(() => activeTab)) !== 'graph' || await page.locator('#tab-optimise').isVisible() || !(await page.locator('#tab-graph').isVisible())) return 'Plain language on: Optimise tab or panel still shown';
    await page.uncheck('#plainToggle'); await sleep(100);
    await ev(() => { OPT.source = 'quick'; OPT.text = ''; SIM.success = { ids: [], rule: 'any' }; SIM.n = 10000; renderAll(); });
  });

  await step('Optimise tab, fixed and free parts: locks in the Matrix view, existing-edges shortcut, summary, constraint problems with one-click fixes, entangled graph note', async () => {
    await ev(() => { loadGraph(templateJSON('parallel')); OPT.lockW.clear(); OPT.lockG.clear(); OPT.existingOnly = false; OPT.showLocks = false; renderAll(); });
    await page.click('#tabbtn-optimise'); await sleep(100);
    const txt = () => page.locator('#tab-optimise').innerText();
    if (!/Free\n4 of 4 weights, 12 of 12 transitions\nLocked\nnone/.test(await txt())) return 'default summary: ' + (await txt()).match(/Free\n[^\n]*\nLocked\n[^\n]*/);
    await page.click('[data-action="opt-show-locks"]'); await sleep(100);
    if ((await ev(() => activeTab)) !== 'matrix' || !(await page.locator('#mx-locks').isChecked()) || (await page.locator('#tab-matrix .lock').count()) !== 16) return 'locks not shown in the Matrix tab';
    const ids = await ev(() => G.nodes.map(n => n.id));
    await page.click(`#tab-matrix [data-lockw="${ids[0]}"]`); await page.click(`#tab-matrix [data-lockg="${ids[0]}>${ids[2]}"]`); await sleep(100);
    if ((await page.locator('#tab-matrix .lock[aria-pressed="true"]').count()) !== 2 || (await page.locator('#tab-matrix input.locked').count()) !== 2) return 'lock toggles';
    await page.click('#tabbtn-optimise'); await sleep(60);
    if (!/Free\n3 of 4 weights, 11 of 12 transitions\nLocked\nw\(H1\) = 1\/2; H1 → H3: 1\/2/.test(await txt())) return 'summary after locks: ' + (await txt()).match(/Free\n[^\n]*\nLocked\n[^\n]*/);
    await page.check('#opt-existing'); await sleep(100);
    if (!/5 of 12 transitions/.test(await txt()) || !/Fixed at 0\n6 missing transitions/.test(await txt())) return 'existing-only summary';
    await page.click('#tabbtn-matrix'); await sleep(60);
    if ((await page.locator('#tab-matrix .lock:disabled').count()) !== 6 || (await page.locator('#tab-matrix .lock[aria-pressed="true"]').count()) !== 8) return 'forced locks in the matrix';
    await page.click('#tabbtn-optimise'); await page.uncheck('#opt-existing'); await sleep(60); await page.click('[data-action="opt-lock-w"]'); await sleep(60);
    if (/✕/.test(await txt())) return 'problem shown with all weights locked at a sum of 1: ' + ((await txt()).match(/✕[^\n]*/g) || []).join(' | ');
    await ev(() => { nodeById(G.nodes[0].id).w = Q.parse('1/4'); renderAll(); }); await sleep(60);
    if (!/add up to 0\.75, not 1/.test(await txt())) return 'weight-sum problem: ' + ((await txt()).match(/✕[^\n]*/) || 'none');
    await page.click('[data-action="opt-unlock-w"]'); await sleep(60);
    if (/✕/.test(await txt()) || !/Free\n4 of 4 weights/.test(await txt())) return 'unlock weights fix';
    await page.click('[data-action="opt-lock-g"]'); await sleep(60);
    if (!/0 of 12 transitions/.test(await txt()) || /✕/.test(await txt())) return 'lock all transitions';
    await ev(() => { setEdgeWeight(G.nodes[2].id, G.nodes[3].id, Q.parse('1/2')); renderAll(); }); await sleep(60);
    if (!/Every transition from H3 is fixed, but the row adds up to 0\.5, not 1/.test(await txt())) return 'row problem: ' + ((await txt()).match(/✕[^\n]*/) || 'none');
    await page.click('[data-action^="opt-free-row:"]'); await sleep(60);
    if (/✕/.test(await txt())) return 'row fix';
    await ev(() => { const ids = G.nodes.map(n => n.id); nodeById(ids[0]).w = Q.parse('1/2'); OPT.lockG.clear(); OPT.lockW.clear(); OPT.lockW.add(ids[0]); OPT.lockW.add(ids[1]); renderAll(); }); await sleep(60);
    if (!/locked weights already add up to 1/.test(await txt())) return 'incomplete weights at 1: ' + ((await txt()).match(/✕[^\n]*/) || 'none');
    await page.click('[data-action="opt-lock-w"]'); await sleep(60); if (/✕/.test(await txt())) return 'lock the free weights too';
    await ev(() => { OPT.lockW.clear(); OPT.freeRows.clear(); OPT.existingOnly = true; renderAll(); }); await sleep(60);
    if (!/Only one transition from H3 is free/.test(await txt()) || (await page.locator('#tab-optimise .msg').count()) !== 2) return 'single free transition (existing-only on parallel gatekeeping): ' + ((await txt()).match(/✕[^\n]*/g) || ['none']).join(' | ');
    await page.click('[data-action^="opt-free-row:"]'); await page.click('[data-action^="opt-free-row:"]'); await sleep(60);
    if (/✕/.test(await txt()) || !/rows kept free: H3, H4/.test(await txt())) return 'free-row fixes: ' + ((await txt()).match(/✕[^\n]*/g) || ['none']).join(' | ');
    await ev(() => { OPT.existingOnly = false; OPT.freeRows.clear(); const ids = G.nodes.map(n => n.id); for (const n of G.nodes) OPT.lockW.add(n.id); for (const a of G.nodes) for (const b of G.nodes) if (a !== b) OPT.lockG.add(gKey(a.id, b.id)); renderAll(); }); await sleep(60);
    if (!/nothing for multigrain to optimise/.test(await txt())) return 'nothing free';
    await page.click('[data-action="opt-unlock-all"]'); await sleep(60);
    if ((await ev(() => OPT.lockW.size + OPT.lockG.size)) !== 0) return 'unlock all';
    await ev(() => { loadGraph(entangledTemplateJSON('maurerFig2')); renderAll(); }); await sleep(60);
    if (!/multigrain optimises one graph, not an entangled graph/.test(await txt())) return 'entangled note';
    await page.click('#tabbtn-matrix'); await sleep(60);
    if (await page.locator('#mx-locks').count()) return 'locks offered for an entangled graph';
    await ev(() => { loadGraph(templateJSON('parallel')); OPT.existingOnly = false; OPT.showLocks = false; OPT.freeRows.clear(); renderAll(); });
  });

  await step('Optimise tab, R script: options, copy, the script text follows the inputs, the gain and the locks; refused without a gain or with a constraint problem', async () => {
    await ev(() => { loadGraph(templateJSON('parallel')); OPT.lockW.clear(); OPT.lockG.clear(); OPT.existingOnly = false; OPT.freeRows.clear(); OPT.source = 'quick'; OPT.quick = 'any'; OPT.text = ''; SIM.success = { ids: [], rule: 'any' }; SIM.rho = '0.5'; SIM.useMatrix = false; OPT.script = { nsim: 100000, global: true, threads: 1, start: true, file: 'optimised-graph.json' }; renderAll(); });
    await page.click('#tabbtn-optimise'); await sleep(100);
    const txt = () => page.locator('#tab-optimise').innerText();
    if (!/Give a gain function first/.test(await txt()) || (await page.locator('#optScript').count())) return 'script offered without a gain';
    await ev(() => { OPT.source = 'own'; OPT.text = 'r1*r2 || r3*r4'; renderOptimisePanel(); }); await sleep(60);
    let sc = await page.locator('#optScript').innerText();
    for (const t of ['library(multigrain)', 'set.seed(2009)', 'power_nominal <- c(0.8, 0.8, 0.8, 0.8)', 'nsim <- 100000', 'trial_success("((r1 * r2) || (r3 * r4))")', 'graph_constraint_free(4, names = hyp_names)', 'start_graph <- list(', 'hyp_weight = c(0.5, 0.5, 0, 0)', 'start_graph = list(start_graph)', 'global_search = TRUE', 'num_threads = 1L', 'inputs = list(power_nominal = power_nominal, corr_matrix = corr_matrix, nsim = nsim)', 'start = start_graph,', 'file = "optimised-graph.json"', 'sketchpad_json <- function']) if (!sc.includes(t)) return 'script missing: ' + t;
    await page.selectOption('#opt-snsim', '1000000'); await page.fill('#opt-threads', '4'); await page.locator('#opt-threads').dispatchEvent('change'); await page.uncheck('#opt-global'); await sleep(60); await page.uncheck('#opt-start'); await sleep(60); await page.fill('#opt-file', 'my/graph.json'); await page.locator('#opt-file').dispatchEvent('change'); await sleep(100);
    sc = await page.locator('#optScript').innerText();
    for (const t of ['nsim <- 1000000', 'num_threads = 4L', 'global_search = FALSE', 'file = "mygraph.json"']) if (!sc.includes(t)) return 'option not applied: ' + t;
    if (sc.includes('start_graph')) return 'start graph still written';
    await page.fill('#tab-optimise #opt-sp-' + (await ev(() => G.nodes[0].id)), '90'); await page.locator('#tab-optimise [data-pw]').first().dispatchEvent('change'); await sleep(100);
    if (!(await page.locator('#optScript').innerText()).includes('power_nominal <- c(0.9, 0.8, 0.8, 0.8)')) return 'power not applied';
    await ev(() => { const ids = G.nodes.map(n => n.id); OPT.lockW.add(ids[0]); for (const j of [1, 2, 3]) OPT.lockG.add(gKey(ids[0], ids[j])); renderAll(); }); await sleep(60);
    sc = await page.locator('#optScript').innerText();
    if (!sc.includes('hyp_constraint = c(0.5, NA, NA, NA)') || !/trans_constraint = matrix\(c\(\n\s+0, 0, 0\.5, 0\.5,\n\s+NA, 0, NA, NA,/.test(sc)) return 'constraint not written: ' + sc.slice(sc.indexOf('gc <-'), sc.indexOf('gc <-') + 200);
    await ev(() => { const ids = G.nodes.map(n => n.id); OPT.lockW.add(ids[1]); renderAll(); }); await sleep(60);
    if ((await page.locator('#optScript').count()) || !/Fix the fixed and free parts first/.test(await txt())) return 'script offered with a constraint problem';
    await ev(() => { OPT.lockW.clear(); OPT.lockG.clear(); renderAll(); }); await sleep(60);
    await page.click('[data-action="opt-copy-script"]'); await sleep(100);
    const bt = await page.locator('[data-action="opt-copy-script"]').innerText(); if (!/Copied|Selected/.test(bt)) return 'copy button: ' + bt;
    await ev(() => { OPT.source = 'quick'; OPT.text = ''; OPT.script = { nsim: 100000, global: true, threads: 1, start: true, file: 'optimised-graph.json' }; SIM.power = {}; renderAll(); });
  });

  await step('Optimise tab, result from multigrain: opening a file with the optimisation block shows the note, takes over the gain and inputs, estimates afresh, keeps the starting graph once in Compare, shows 0.001 as ε with the number on hover', async () => {
    const json = { format: 'multiplicity-graph', version: 1, source: 'multigrain 1.0.0', alpha: 0.025,
      hypotheses: [{ name: 'H1', weight: 0.5, label: 'Dose 1, primary', group: 'primary' }, { name: 'H2', weight: 0.3782 }, { name: 'H3', weight: 0.1218 }, { name: 'H4', weight: 0 }],
      transitions: [[0, 0, 0.5, 0.5], [0.547, 0, 0.452, 0.001], [0, 0, 0, 1], [0.4578, 0.5422, 0, 0]],
      optimisation: { package: 'multigrain 1.0.0', gain: '((r1 * r2) || (r3 * r4))', expected_gain: 0.693, local_power: [0.748, 0.72, 0.697, 0.65], expected_rejections: 2.81, disjunctive_power: 0.869, conjunctive_power: 0.531, opt_source: 'local', graph_valid: { local: true, global: null }, global_search: false,
        inputs: { power_nominal: [0.8, 0.8, 0.8, 0.8], corr_matrix: [[1, 0.5, 0.5, 0.5], [0.5, 1, 0.5, 0.5], [0.5, 0.5, 1, 0.5], [0.5, 0.5, 0.5, 1]], nsim: 1000000 },
        start: { weights: [0.5, 0.5, 0, 0], transitions: [[0, 0, 0.5, 0.5], [0, 0, 0.5, 0.5], [0, 0, 0, 1], [0, 0, 1, 0]] } } };
    await ev(() => { KEPT = []; saveKept(); OPT.imported = null; OPT.result = null; SIM.n = 2000; loadGraph(templateJSON('holm')); renderAll(); setTab('export'); showExport('load'); });
    for (let k = 0; k < 2; k++) { await ev(() => { setTab('export'); showExport('load'); }); await page.fill('#loadText', JSON.stringify(json)); await page.click('[data-action="load-text"]'); await page.waitForFunction(() => OPT.result && !OPT.running, null, { timeout: 30000 }); await sleep(100); }
    if ((await ev(() => activeTab)) !== 'optimise') return 'did not open the Optimise tab';
    if ((await ev(() => [OPT.source, OPT.text, SIM.rho, SIM.useMatrix, G.nodes.map(n => SIM.power[n.id]).join()].join('|'))) !== 'own|((r1 * r2) || (r3 * r4))|0.5|false|80,80,80,80') return 'gain or inputs not taken over: ' + await ev(() => [OPT.source, OPT.text, SIM.rho, SIM.useMatrix, G.nodes.map(n => SIM.power[n.id]).join()].join('|'));
    const t = await page.locator('#tab-optimise').innerText();
    if (!/Optimised with multigrain 1\.0\.0/.test(t) || !/multigrain 0\.693 on its own sample \(1,000,000 trials\)/.test(t) || !/Fresh sample here: 0\.\d{3} ± 0\.\d{3} \(2,000 trials/.test(t) || !/Difference [+-]0\.\d{3}: within simulation error/.test(t)) return 'note text: ' + t.slice(0, 600);
    if (!/H1 74\.8%, H2 72\.0%, H3 69\.7%, H4 65\.0%; any 86\.9%, all 53\.1%, expected number 2\.81/.test(t) || !/from the local search \(global search off\); valid graph: local yes, global not run/.test(t)) return 'powers or solution line';
    if ((await ev(() => KEPT.length)) !== 1 || (await ev(() => KEPT[0].name)) !== 'Starting graph (multigrain)' || (await ev(() => CMP.with)) !== 'kept:0') return 'starting graph not kept once: ' + await ev(() => KEPT.map(k => k.name).join());
    const eps = await ev(() => G.edges.filter(e => e.expr === 'ε').map(e => nodeById(e.from).label + '>' + nodeById(e.to).label + '=' + fmt(e.g)).join());
    if (eps !== 'H2>H4=0.001') return 'ε edge: ' + eps;
    if ((await ev(() => { const x = document.querySelector('.elabel title'); return x ? x.textContent : ''; })) !== 'ε = 0.001') return 'hover title';
    await page.click('[data-action="opt-compare-start"]'); await sleep(150);
    if ((await ev(() => activeTab)) !== 'compare' || !/Starting graph \(multigrain\)/.test(await page.locator('#tab-compare').innerText())) return 'compare with the starting graph';
    await page.click('#tabbtn-optimise'); await ev(() => { nodeById(G.nodes[1].id).w = Q.parse('1/3'); renderAll(); }); await sleep(80);
    if (!/has changed since it was opened/.test(await page.locator('#tab-optimise').innerText())) return 'changed note';
    await ev(() => { undo(); });
    await page.click('[data-action="opt-dismiss"]'); await sleep(60);
    if (/Optimised with multigrain/.test(await page.locator('#tab-optimise').innerText())) return 'dismiss';
    await ev(() => { OPT.imported = { sig: simSig(), when: '', keptIndex: -1, package: 'multigrain 1.0.0', gain: G.opt.gain }; });
    await page.click('#tabbtn-export'); await page.click('[data-export="sap"]'); await sleep(120);
    if ((await page.locator('#tab-export [data-optshare]').count()) !== 1) return 'sharing switch missing in the SAP view';
    let st = await page.locator('#sapText').innerText();
    if (!/Choice of the graph\. The initial weights and transition weights were chosen by gain-function optimisation/.test(st) || /ψ\(r\)/.test(st)) return 'SAP text with sharing off: ' + (st.match(/Choice of the graph\.[^\n]{0,120}/) || 'no paragraph');
    await page.check('#tab-export [data-optshare]'); await sleep(120);
    st = await page.locator('#sapText').innerText(); if (!/ψ\(r\) = \(\(r1 \* r2\) \|\| \(r3 \* r4\)\)/.test(st)) return 'SAP text with sharing on';
    await page.click('[data-export="json"]'); await sleep(100);
    if (!(await page.locator('#tab-export [data-optshare]').isChecked()) || !JSON.parse(await page.locator('#exportCode').innerText()).optimisation) return 'JSON with sharing on';
    await page.uncheck('#tab-export [data-optshare]'); await sleep(120);
    if (JSON.parse(await page.locator('#exportCode').innerText()).optimisation) return 'JSON with sharing off';
    await page.click('[data-export="link"]'); await sleep(100);
    if ((await page.locator('#exportCode').innerText()).includes('r1')) return 'link with sharing off';
    await page.click('#tabbtn-optimise'); await sleep(60);
    if ((await page.locator('#tab-optimise [data-optshare]').count()) !== 1) return 'switch missing in the Optimise note';
    await page.evaluate(() => { OPT.imported = null; });
    await ev(() => { KEPT = []; saveKept(); CMP.with = ''; OPT.source = 'quick'; OPT.text = ''; OPT.result = null; SIM.power = {}; SIM.n = 10000; loadGraph(templateJSON('parallel')); renderAll(); });
  });

  await step('Export tab: every export renders, download buttons, copy, SAP tables, load JSON / share link / share code / exchange format / garbage', async () => {
    await page.click('#tabbtn-export'); await sleep(100);
    for (const k of ['png', 'svg', 'tikz', 'graphicalmcp', 'gmcp', 'json', 'link', 'beamer', 'sap']) {
      await page.click(`[data-export="${k}"]`); await sleep(k === 'png' ? 600 : 150);
      const out = await page.locator('#exportOut').innerText();
      if (out.length < 40) return k + ': empty output';
      if (/✕|undefined|NaN/.test(out)) return k + ': ' + out.slice(0, 200);
      if (k !== 'png' && k !== 'sap' && k !== 'link' && !(await page.locator('[data-action="download"]').count())) return k + ': no download button';
      if (k === 'png' && !(await page.locator('#pngPreview').count())) return 'png preview missing';
    }
    await page.click('[data-export="sap"]'); await sleep(100);
    const sap = await page.locator('#sapText').innerText(); if (!/graphical approach of Bretz/.test(sap) || !/one-sided/.test(sap)) return 'sap text: ' + sap.slice(0, 200);
    if ((await page.locator('.sap-table').count()) !== 2) return 'sap tables';
    await page.click('[data-action="copy-sap-text"]'); await sleep(100);
    await page.click('[data-export="json"]'); await sleep(100); await page.click('[data-action="copy"]'); await sleep(100);
    const json = await ev(() => exportPayload);
    await page.click('[data-export="link"]'); await sleep(100); const link = await ev(() => exportPayload);
    if (!/#g1/.test(link)) return 'link ' + link.slice(0, 80);
    // load each form after clearing
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(100);
    await page.click('#tabbtn-export'); await page.click('[data-export="load"]'); await sleep(100);
    await page.fill('#loadText', json); await page.click('[data-action="load-text"]'); await sleep(150);
    if (await nodeCount() !== 4) return 'load json';
    if (!/Opened a graph with 4/.test(await page.locator('#loadMsg').innerText())) return 'load json message';
    await page.fill('#loadText', link); await page.click('[data-action="load-text"]'); await sleep(150);
    if (await nodeCount() !== 4) return 'load link';
    await page.fill('#loadText', link.split('#')[1]); await page.click('[data-action="load-text"]'); await sleep(150);
    if (await nodeCount() !== 4) return 'load code';
    await page.fill('#loadText', JSON.stringify({ format: 'multiplicity-graph', version: 1, source: 'multigrain 0.3.0', alpha: 0.05, hypotheses: [{ name: 'A', weight: 0.6, group: 'primary', p: 0.01 }, { name: 'B', weight: 0.4, group: 'secondary' }], transitions: [[0, 1], [1, 0]] }));
    await page.click('[data-action="load-text"]'); await sleep(150);
    if (await nodeCount() !== 2 || (await ev(() => G.alpha)) !== 0.05 || (await ev(() => G.nodes[0].p)) !== '0.01') return 'exchange format';
    for (const bad of ['{"nodes": "x"}', 'hello', '{broken', '#g1!!', 'g1' + Buffer.from('{"a":1}').toString('base64url')]) {
      await page.fill('#loadText', bad); await page.click('[data-action="load-text"]'); await sleep(100);
      const m = await page.locator('#loadMsg').innerText(); if (!/✕/.test(m) || /undefined|TypeError|Cannot read/.test(m)) return `bad "${bad}": ${m}`;
    }
    // file input
    const fs = require('fs'); const tmp = require('path').join(require('os').tmpdir(), 'graph-test.json'); fs.writeFileSync(tmp, json);
    await page.setInputFiles('#loadFile', tmp); await sleep(300);
    if (await nodeCount() !== 4) return 'file load';
  });

  await step('Download works in the standalone page (download event fires with the right name)', async () => {
    await page.click('[data-export="json"]'); await sleep(100);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('[data-action="download"]')]);
    return dl.suggestedFilename() === 'multiplicity-graph.json' || dl.suggestedFilename();
  });

  await step('Toolbar: alpha validation, sidedness in SAP and share link, decimals, snap, hints, theme, arrange, zoom, fit', async () => {
    await page.fill('#alphaInput', '2'); await page.press('#alphaInput', 'Tab'); await sleep(80);
    if (!(await page.locator('#alphaInput').evaluate(e => e.classList.contains('bad')))) return 'alpha 2 accepted';
    if ((await ev(() => G.alpha)) !== 0.025) return 'alpha changed';
    await page.fill('#alphaInput', '0.05'); await page.press('#alphaInput', 'Tab'); await sleep(120);
    if ((await ev(() => G.alpha)) !== 0.05) return 'alpha 0.05';
    await page.fill('#alphaInput', '1/40'); await page.press('#alphaInput', 'Tab'); await sleep(120);
    if ((await ev(() => G.alpha)) !== 0.025) return 'alpha fraction';
    await page.selectOption('#sidedSelect', 'two'); await sleep(100);
    const sap = await ev(() => sapText(G).paragraphs.join(' ')); if (!/two-sided/.test(sap)) return 'two-sided in SAP';
    const tok = await ev(() => encodeShare(G)); if (!/"s":2/.test(Buffer.from(tok.slice(2), 'base64url').toString())) return 'sided in link';
    await page.selectOption('#sidedSelect', 'one'); await sleep(50);
    await page.click('#moreMenu summary'); await page.check('#decToggle'); await sleep(100);
    if (!/0\.5/.test(await page.locator('.nweight').first().textContent())) return 'decimal display';
    await page.uncheck('#decToggle'); await page.check('#snapToggle'); await page.uncheck('#hintToggle'); await sleep(50);
    if (!(await page.locator('#hintChip').isHidden())) return 'hints still shown';
    await page.check('#hintToggle');
    await page.selectOption('#skinSelect', 'dark'); await sleep(50);
    if ((await ev(() => document.documentElement.dataset.skin)) !== 'dark') return 'skin';
    await page.selectOption('#skinSelect', 'cream'); await page.keyboard.press('Escape'); await sleep(50);
    for (const s of ['circle', 'tworows', 'line', 'grid', 'layers', 'column']) { await page.click('#arrangeMenu summary'); await page.click(`[data-shape="${s}"]`); await sleep(500); }
    await page.click('#arrangeMenu summary'); await page.click('[data-gap="wide"]'); await page.keyboard.press('Escape');
    const k0 = await ev(() => view.k); await page.click('#zoomIn'); if (!((await ev(() => view.k)) > k0)) return 'zoom in';
    await page.click('#zoomOut'); await page.click('#zoomFit'); await sleep(50);
    await page.mouse.move(400, 400); await page.mouse.wheel(0, -300); await sleep(50); if (!((await ev(() => view.k)) > 0)) return 'wheel';
    const notch = await ev(() => { const sv = document.querySelector('.canvas-wrap svg'); const r = sv.getBoundingClientRect(); const z = init => { view.k = 1; applyView(); sv.dispatchEvent(new WheelEvent('wheel', Object.assign({ clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true }, init))); return view.k; }; return [z({ deltaY: -100, deltaMode: 0 }), z({ deltaY: -3, deltaMode: 1 })]; });
    if (Math.abs(notch[0] - notch[1]) > 0.02 || notch[1] < 1.1) return 'wheel in line mode (Firefox): ' + notch.map(x => x.toFixed(3)).join(' vs ');
    // pan
    await page.mouse.move(300, 500); await page.mouse.down(); await page.mouse.move(400, 550, { steps: 5 }); await page.mouse.up();
  });

  await step('Presentation mode: enter, Next, Back, Reset, caption, Esc exits', async () => {
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
    await page.click('#tabbtn-test'); const inputs = page.locator('[data-p]'); const ps = ['0.004', '0.009', '0.011', '0.03'];
    for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); }
    await sleep(100);
    await page.click('#presentBtn'); await sleep(200);
    if (!(await ev(() => presenting && document.body.classList.contains('present')))) return 'present not entered';
    if (!/can be rejected now/.test(await page.locator('#presentCaption').innerText())) return 'caption: ' + await page.locator('#presentCaption').innerText();
    await page.click('[data-action="pres-next"]'); await sleep(1700);
    if ((await ev(() => T.step)) !== 1) return 'next';
    await page.keyboard.press('ArrowRight'); await sleep(1700); if ((await ev(() => T.step)) !== 2) return 'arrow next';
    await page.click('[data-action="pres-back"]'); await sleep(150); if ((await ev(() => T.step)) !== 1) return 'back';
    await page.click('[data-action="pres-reset"]'); await sleep(100); if ((await ev(() => T.step)) !== 0) return 'reset';
    await page.keyboard.press('Escape'); await sleep(100);
    if (await ev(() => presenting)) return 'esc did not exit';
  });

  await step('Help modal, self-test modal (More menu and Self-test button), close with Esc and backdrop', async () => {
    await page.click('#helpBtn'); await sleep(50);
    if (await page.locator('#modal').isHidden()) return 'help modal';
    if (!/What the guarantee rests on/.test(await page.locator('#modalBody').innerText())) return 'guarantee section missing';
    await page.keyboard.press('Escape'); if (!(await page.locator('#modal').isHidden())) return 'esc close';
    await page.keyboard.press('?'); await sleep(50); if (await page.locator('#modal').isHidden()) return '? shortcut';
    await page.click('#modal', { position: { x: 5, y: 5 } }); if (!(await page.locator('#modal').isHidden())) return 'backdrop close';
    /* 1.8.0: the dialog opens first and the result line replaces "Running the checks", so wait for the result. Playwright
       waits on the page after the click, and the checks keep it busy (1.8.1: on a slow machine past the 8 s default) */
    await page.click('#moreMenu summary'); await page.click('#selftestBtn', { timeout: 60000 });
    await page.waitForFunction(() => /checks passed/.test((document.querySelector('#modalBody p') || {}).textContent || ''), null, { timeout: 60000 }).catch(() => {});
    const st = await page.locator('#modalBody p').first().innerText(); const mm = /(\d+) of (\d+) checks passed/.exec(st); if (!mm || mm[1] !== mm[2] || +mm[2] < 110) return 'self-test: ' + st;
    await page.click('#modalClose');
    /* 1.4.10: the footer button reads "Self-test" (it read "debug" up to 1.4.9) */
    const fb = (await page.locator('#debugBtn').innerText()).trim(); if (fb !== 'Self-test') return 'footer button: ' + fb;
  });

  await step('Share link in the URL hash loads the graph; hashchange swaps it; bad hash falls back', async () => {
    const tok = await ev(() => encodeShare(deserializeGraph(templateJSON('bretz2011'), false, 1).G));
    await page.goto(FILE + '#' + tok); await sleep(600);
    if (await nodeCount() !== 6) return 'hash load ' + await nodeCount();
    const tok2 = await ev(() => encodeShare(deserializeGraph(generatedTemplate('holm', 3), false, 1).G));
    await ev(t => { location.hash = t; }, tok2); await sleep(300);
    if (await nodeCount() !== 3) return 'hashchange';
    await page.goto('about:blank'); await page.goto(FILE + '#g1garbage'); await sleep(600);
    if (await nodeCount() !== 4) return 'bad hash fallback';
    const h = await ev(() => location.hash); if (!/^#g1/.test(h)) return 'hash not rewritten after fallback: ' + h;
  });

  await step('Keyboard: Tab to a hypothesis, arrows move it, Enter selects, Delete removes, Escape deselects', async () => {
    await page.locator('[data-node]').first().focus();
    const x0 = await ev(() => G.nodes[0].x);
    await page.keyboard.press('ArrowRight'); await sleep(50);
    if ((await ev(() => G.nodes[0].x)) !== x0 + 20) return 'arrow move';
    await page.keyboard.press('Shift+ArrowLeft'); await sleep(50);
    if ((await ev(() => G.nodes[0].x)) !== x0 + 16) return 'shift arrow';
    await page.keyboard.press('Enter'); await sleep(50);
    if (!(await ev(() => sel && sel.type === 'node'))) return 'enter select';
    await page.keyboard.press('Escape'); await sleep(50); if (await ev(() => sel)) return 'escape deselect';
    const n = await nodeCount();
    await page.locator('[data-node]').first().focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Backspace'); await sleep(80);
    if (await nodeCount() !== n - 1) return 'backspace delete';
    await page.keyboard.press('Control+z'); await sleep(80);
  });

  await step('Settings persist across reload (decimals, theme, plain); both Plain language boxes agree; a stored mgs-adv is ignored', async () => {
    await page.click('#moreMenu summary'); await page.check('#decToggle'); await page.selectOption('#skinSelect', 'white'); await page.keyboard.press('Escape');
    await page.check('#plainToggle'); await sleep(100);
    if (!(await ev(() => $('plainMenuToggle').checked && document.body.classList.contains('clinician')))) return 'menu box or body class not in step with the switch';
    await ev(() => store.set('mgs-adv', '0')); /* a 1.3.0 browser with Advanced features off */
    await page.reload(); await sleep(600);
    if (!(await ev(() => numMode === 'dec' && plain && document.documentElement.dataset.skin === 'white' && $('plainToggle').checked && $('plainMenuToggle').checked))) return 'settings lost: ' + await ev(() => [numMode, plain, document.documentElement.dataset.skin].join());
    await page.click('#moreMenu summary'); await page.uncheck('#decToggle'); await page.selectOption('#skinSelect', 'auto'); await page.keyboard.press('Escape');
    await page.uncheck('#plainToggle'); await sleep(100);
    if (await ev(() => document.body.classList.contains('clinician') || $('plainMenuToggle').checked)) return 'menu box or body class still on after unticking';
    if (!(await page.locator('#tabbtn-matrix').isVisible())) return 'the stored mgs-adv = 0 still hides the Matrix tab';
    await ev(() => { localStorage.removeItem('mgs-adv'); });
  });

  await step('Plain-language mode reads sensibly in design and test', async () => {
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
    await page.click('#tabbtn-test'); { const inputs = page.locator('[data-p]'); const ps = ['0.004', '0.009', '0.011', '0.03']; for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); } } await page.check('#plainToggle'); await sleep(100);
    const t = await page.locator('#tab-test .plain').innerText();
    if (!/The trial asks 4 questions/.test(t) || !/at least one/.test(t)) return 'plain design text: ' + t.slice(0, 200);
    await page.click('[data-action="run"]'); await page.waitForFunction(() => T && T.done && !T.running, null, { timeout: 15000 }); await sleep(200);
    const t2 = await page.locator('#tab-test .plain').innerText();
    if (!/Result:/.test(t2) || !/claimed as successes/.test(t2)) return 'plain result: ' + t2.slice(-300);
    await page.click('[data-action="exit-test"]'); await page.uncheck('#plainToggle');
  });

  await step('Large graphs: 12-hypothesis cycle, Holm 10 closed Simes in the UI, 40-hypothesis import, WIT limits', async () => {
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(50);
    for (let i = 0; i < 9; i++) await page.click('[data-size="1"]');
    await page.selectOption('#templateSelect', 'cycle'); await sleep(200);
    if (await nodeCount() !== 10) return 'cycle 10: ' + await nodeCount();
    await page.click('#tabbtn-test'); await openDet('det-paste');
    await page.fill('#pastePs', Array.from({ length: 10 }, (_, i) => (0.001 * (i + 1)).toFixed(3)).join(', ')); await page.click('[data-action="paste-p"]'); await sleep(100);
    await openDet('det-testtype'); await page.selectOption('#testType', 'simes'); await sleep(100);
    const t0 = Date.now(); await page.click('[data-action="run"]');
    await page.waitForFunction(() => CT && CT.type === 'simes' && CT.adj.length === 10, null, { timeout: 30000 });
    const ms = Date.now() - t0; if (ms > 10000) return 'Simes m=10 took ' + ms;
    await page.click('[data-action="exit-test"]'); await openDet('det-testtype'); await page.selectOption('#testType', 'bonferroni'); await sleep(50);
    await ev(() => loadGraph(generatedTemplate('holm', 12))); await sleep(200); await openDet('det-wit');
    // WIT with 12 open hypotheses asks before enumerating
    const witTxt = await page.locator('#det-wit').innerText(); if (!/Work it out anyway|sets to check/.test(witTxt)) return 'WIT warning for m=10: ' + witTxt.slice(0, 150);
    await page.click('[data-action="wit-force"]'); await sleep(1500);
    if (!(await page.locator('.wit-card').count())) return 'WIT forced';
    // 40 hypotheses by import
    await page.click('#tabbtn-matrix'); if (!(await page.locator('#det-import').evaluate(d => d.open))) await page.click('#det-import summary');
    await page.fill('#imp-w', 'c(' + Array(40).fill('1/40').join(', ') + ')'); await page.fill('#imp-g', ''); await page.click('[data-action="import"]'); await sleep(400);
    if (await nodeCount() !== 40) return '40 import';
    await page.fill('#imp-w', 'c(' + Array(41).fill('1/41').join(', ') + ')'); await page.click('[data-action="import"]'); await sleep(100);
    if (!/more than 40/.test(await page.locator('#imp-msg').innerText())) return '41 message';
    await page.click('#tabbtn-test'); const st = await page.locator('#tab-test').innerText(); if (/closed test is available/.test(st)) return 'unexpected';
    const s = await status(); if (!/Valid|Warning/.test(s)) return 'status 40: ' + s;
    await page.click('#tabbtn-export'); await page.click('[data-export="png"]'); await sleep(1200); if (!(await page.locator('#pngPreview').count())) return 'png 40';
    await page.click('[data-export="tikz"]'); await sleep(200);
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
  });

  await step('Parametric closed test on 8 hypotheses finishes in the browser with a progress indicator', async () => {
    await page.click('#moreMenu summary'); await page.click('#clearBtn'); await page.click('#clearYes'); await sleep(50);
    for (let i = 0; i < 10; i++) await page.click('[data-size="-1"]');
    for (let i = 0; i < 6; i++) await page.click('[data-size="1"]');
    await page.click('[data-start="holm"]'); await sleep(150);
    if (await nodeCount() !== 8) return 'holm 8: ' + await nodeCount();
    await page.click('#tabbtn-test'); await openDet('det-paste');
    await page.fill('#pastePs', Array.from({ length: 8 }, (_, i) => (0.002 * (i + 1)).toFixed(3)).join(', ')); await page.click('[data-action="paste-p"]'); await sleep(100);
    await openDet('det-testtype'); await page.selectOption('#testType', 'parametric'); await sleep(100);
    if (!(await page.locator('#tcFill').count())) return 'tcFill missing; mode ' + await ev(() => mode) + ' type ' + await ev(() => G.test.type) + ' panel: ' + (await page.locator('#tab-test').innerText()).slice(0, 500);
    await page.fill('#tcFill', '0.4'); await page.click('[data-action="tc-fill"]'); await sleep(100);
    const t0 = Date.now(); await page.click('[data-action="run"]'); await sleep(400);
    const prog = await page.locator('#ctProgress').count();
    await page.waitForFunction(() => CT && CT.type === 'parametric' && CT.adj.length === 8, null, { timeout: 120000 });
    const ms = Date.now() - t0;
    console.log(`   parametric m=8 in browser: ${ms} ms, progress shown: ${!!prog}`);
    if (!prog && ms > 1500) return 'no progress indicator for a slow test';
    await page.click('[data-action="exit-test"]'); await openDet('det-testtype'); await page.selectOption('#testType', 'bonferroni');
    await page.selectOption('#templateSelect', 'bretz'); await sleep(100);
  });


  await step('Compare tab: keep, compare with a kept graph and a template, same p-values, paired power, stale notice, paste, load, remove', async () => {
    await page.selectOption('#templateSelect', 'bretz'); await sleep(150);
    await page.click('#tabbtn-test'); { const inputs = page.locator('[data-p]'); const ps = ['0.004', '0.009', '0.011', '0.03']; for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); } }
    await page.click('#tabbtn-compare'); await sleep(100);
    await page.fill('#cmpKeepName', 'Two doses'); await page.click('[data-action="cmp-keep"]'); await sleep(150);
    if ((await ev(() => KEPT.length)) !== 1) return 'keep';
    await page.selectOption('#templateSelect', 'successiveI'); await sleep(150);
    await page.click('#tabbtn-test'); { const inputs = page.locator('[data-p]'); const ps = ['0.004', '0.009', '0.011', '0.03']; for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); } }
    await page.click('#tabbtn-compare'); await page.selectOption('#cmpWith', 'kept:0'); await sleep(200);
    if ((await page.locator('.cmp-pic').count()) !== 2) return 'pictures';
    if (!/4 transitions differ/.test(await page.locator('#det-cmp-structure summary').innerText())) return 'structure summary: ' + await page.locator('#det-cmp-structure summary').innerText();
    await openDet('det-cmp-test'); await page.click('[data-action="cmp-test"]'); await page.waitForFunction(() => CMP.test && !CMP.running, null, { timeout: 10000 }); await sleep(100);
    const tt = await page.locator('#det-cmp-test').innerText(); if (!/Same result: H1, H2 and H3 rejected by both/.test(tt)) return 'test both: ' + tt.slice(0, 300);
    await openDet('det-cmp-power'); await page.click('#tabbtn-power'); await page.selectOption('#sim-n', '2000'); await page.click('#tabbtn-compare');
    await page.click('[data-action="cmp-power"]'); await page.waitForFunction(() => CMP.power && !CMP.running, null, { timeout: 30000 }); await sleep(100);
    const pt = await page.locator('#det-cmp-power').innerText(); if (!/B − A \(points\) ± SE/.test(pt) || !/At least one/.test(pt) || !/2,?000 simulated trials/.test(pt)) return 'power table: ' + pt.slice(0, 300);
    await page.click('[data-action="cmp-copy-power"]'); await sleep(50);
    await page.click('#tabbtn-graph'); await page.click('#tab-graph [data-action="select-node"]'); await page.fill('#node-w', '0.6'); await page.press('#node-w', 'Tab'); await sleep(150);
    await page.click('#tabbtn-compare'); await sleep(100);
    if ((await page.locator('#tab-compare .stale').count()) !== 2) return 'stale notices: ' + await page.locator('#tab-compare .stale').count();
    await page.selectOption('#cmpWith', 'tpl:holm'); await sleep(150);
    if (!/do not list the same hypotheses/.test(await page.locator('#tab-compare').innerText())) return 'mismatch message';
    await page.selectOption('#cmpWith', 'paste'); await sleep(100); await page.fill('#cmpPaste', 'nonsense'); await page.click('[data-action="cmp-use-paste"]'); await sleep(100);
    if (!/✕ Paste a saved JSON graph/.test(await page.locator('#tab-compare').innerText())) return 'paste error message';
    const link = await ev(() => encodeShare(deserializeGraph(templateJSON('bretz'), false, 1).G));
    await page.fill('#cmpPaste', link); await page.click('[data-action="cmp-use-paste"]'); await sleep(200);
    if ((await page.locator('.cmp-pic').count()) !== 2) return 'pasted graph not shown';
    await page.click('[data-action="cmp-load"]'); await sleep(200); if ((await ev(() => Q.exact(G.nodes[0].w))) !== '1/2') return 'load as A';
    await page.click('[data-action="cmp-remove"]'); await sleep(100); if ((await ev(() => KEPT.length)) !== 0) return 'remove';
    await page.click('#tabbtn-power'); await page.selectOption('#sim-n', '10000'); await page.click('#tabbtn-graph');
  });

  await step('Closed-test warnings in the Test tab: not alpha-exhaustive (with and without upscale), two-sided p-values; none for Bonferroni or an exhaustive graph', async () => {
    if ((await ev(() => mode)) === 'test') { await page.click('[data-action="exit-test"]'); await sleep(100); }
    const saved = await ev(() => ({ g: JSON.stringify(serializeGraph(G)), sided: G.sided, pl: plain }));
    const warns = async () => { await page.click('#tabbtn-test'); await sleep(120); return (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | '); };
    await ev(() => { setPlain(false, true); loadGraph(templateJSON('parallel')); G.test.type = 'simes'; G.test.upscale = false; renderAll(); });
    let w = await warns(); if (!/not α-exhaustive/.test(w) || /Upscaling/.test(w) || /Two-sided/.test(w)) return 'parallel simes: ' + w;
    await ev(() => { G.test.upscale = true; renderAll(); });
    w = await warns(); if (!/Upscaling the weights also changes/.test(w)) return 'upscale: ' + w;
    await ev(() => { G.test.upscale = false; renderAll(); });
    await page.selectOption('#sidedSelect', 'two'); await sleep(150);
    w = await warns(); if (!/one-sided rate of α\/2/.test(w)) return 'two-sided: ' + w;
    await ev(() => { G.test.type = 'bonferroni'; renderAll(); });
    w = await warns(); if (w) return 'Bonferroni should have no closed-test warning: ' + w;
    await page.selectOption('#sidedSelect', 'one'); await sleep(150);
    await ev(() => { loadGraph(templateJSON('improvedParallel')); G.test.type = 'simes'; renderAll(); });
    w = await warns(); if (w) return 'exhaustive one-sided graph should have no warning: ' + w;
    await ev(s => { loadGraph(JSON.parse(s.g)); G.sided = s.sided; setPlain(s.pl, true); renderAll(); }, saved);
    await page.selectOption('#sidedSelect', saved.sided === 'two' ? 'two' : 'one'); await sleep(100);
  });

  await step('Correlation checks: impossible block named in the Test tab and live in the Power tab; Simes warning for negative correlations (Simes within groups: same group only)', async () => {
    if ((await ev(() => mode)) === 'test') { await page.click('[data-action="exit-test"]'); await sleep(100); }
    const saved = await ev(() => ({ g: JSON.stringify(serializeGraph(G)), sided: G.sided, pl: plain, sim: JSON.stringify({ rho: SIM.rho, useMatrix: SIM.useMatrix, corr: SIM.corr }) }));
    const K = await ev(() => { setPlain(false, true); loadGraph(templateJSON('parallel')); const id = G.nodes.map(n => n.id), k = (i, j) => pairKey(id[i], id[j]); G.sided = 'one'; G.test.type = 'parametric'; G.test.corr = { [k(0, 1)]: 0.9, [k(0, 2)]: 0.9, [k(1, 2)]: -0.9 }; SIM.rho = '0.5'; SIM.useMatrix = false; SIM.corr = {}; setTab('test'); renderAll(); return { k01: k(0, 1), k02: k(0, 2), k12: k(1, 2) }; });
    await openDet('det-testtype');
    let t = await page.locator('#det-testtype').innerText(); if (!/between H1, H2 and H3 cannot all hold/.test(t)) return 'Test tab block message: ' + t.slice(0, 400);
    await ev(k => { G.test.corr = { [k]: 1 }; renderAll(); }, K.k01);
    t = await page.locator('#det-testtype').innerText(); if (!/between H1 and H2 must lie strictly between/.test(t)) return 'Test tab pair message: ' + t.slice(0, 400);
    await ev(() => { G.test.corr = {}; G.test.type = 'simes'; renderAll(); });
    await page.click('#tabbtn-power'); await sleep(100);
    if (await page.locator('#simCorrMsg').count()) return 'message shown for valid correlations';
    await openDet('det-corr'); await page.check('#sim-usematrix'); await sleep(100);
    const fill = async (sel, v) => { const c = page.locator(sel); await c.fill(v); await c.press('Tab'); await sleep(120); };
    await fill(`#tab-power [data-corr="${K.k01}"]`, '0.9'); await fill(`#tab-power [data-corr="${K.k02}"]`, '0.9'); await fill(`#tab-power [data-corr="${K.k12}"]`, '-0.9');
    let msg = await page.locator('#simCorrMsg').count() ? await page.locator('#simCorrMsg').innerText() : '';
    if (!/between H1, H2 and H3 cannot all hold/.test(msg)) return 'Power tab live message: ' + msg;
    await page.click('#tabbtn-test'); await sleep(150);
    let w = (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | ');
    if (!/H2 and H3, −0\.9 \(Power tab\)/.test(w) || !/Samuel-Cahn/.test(w)) return 'Simes warning (matrix): ' + w;
    await ev(() => { G.test.type = 'simes-groups'; G.nodes.forEach((n, i) => { n.group = i < 2 ? 'primary' : 'secondary'; }); renderAll(); });
    w = (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | ');
    if (/Negative correlation/.test(w)) return 'Simes within groups should ignore pairs across groups: ' + w;
    await page.click('#tabbtn-power'); await sleep(100);
    await fill(`#tab-power [data-corr="${K.k12}"]`, '0.5'); await fill(`#tab-power [data-corr="${K.k02}"]`, '0.2'); await fill(`#tab-power [data-corr="${K.k01}"]`, '-0.3');
    if (await page.locator('#simCorrMsg').count()) return 'message left after fixing';
    await page.click('#tabbtn-test'); await sleep(150);
    w = (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | ');
    if (!/H1 and H2, −0\.3/.test(w)) return 'Simes within groups, same group: ' + w;
    await ev(() => { G.test.type = 'simes'; SIM.useMatrix = false; SIM.rho = '-0.2'; renderAll(); });
    w = (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | ');
    if (!/−0\.2 for every pair/.test(w)) return 'Simes warning (single value): ' + w;
    await ev(() => { G.test.type = 'bonferroni'; renderAll(); });
    w = (await page.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | '); if (w) return 'Bonferroni warned: ' + w;
    await ev(s => { const o = JSON.parse(s.sim); SIM.rho = o.rho; SIM.useMatrix = o.useMatrix; SIM.corr = o.corr; loadGraph(JSON.parse(s.g)); G.sided = s.sided; setPlain(s.pl, true); renderAll(); }, saved);
  });

  await step('Singular correlations (1.4.0): full population, subgroup and complement (sqrt(1/2), sqrt(1/2), 0) accepted with a note in the Test and Power tabs; exact global adjusted p 0.04718 (Thomas et al., 2020) with no Monte Carlo error; the simulation runs', async () => {
    if ((await ev(() => mode)) === 'test') { await page.click('[data-action="exit-test"]'); await sleep(100); }
    const saved = await ev(() => ({ g: JSON.stringify(serializeGraph(G)), sided: G.sided, alpha: G.alpha, pl: plain, sim: JSON.stringify({ rho: SIM.rho, useMatrix: SIM.useMatrix, corr: SIM.corr }) }));
    await ev(() => { setPlain(false, true); loadGraph(generatedTemplate('holm', 3)); G.alpha = 0.05; G.sided = 'one'; const id = G.nodes.map(n => n.id), k = (i, j) => pairKey(id[i], id[j]); const h = '0.707107'; G.test.type = 'parametric'; G.test.corr = { [k(0, 1)]: +h, [k(0, 2)]: +h, [k(1, 2)]: 0 }; G.nodes.forEach((n, i) => { n.p = ['0.02', '0.03', '0.4'][i]; }); SIM.useMatrix = true; SIM.corr = { [k(0, 1)]: h, [k(0, 2)]: h, [k(1, 2)]: '0' }; setTab('test'); renderAll(); });
    await openDet('det-testtype');
    let t = await page.locator('#det-testtype').innerText();
    if (/cannot all hold|not positive/.test(t) || !/That is allowed/.test(t)) return 'Test tab note: ' + t.slice(0, 500);
    await page.click('[data-action="run"]');
    await page.waitForFunction(() => CT && CT.type === 'parametric', null, { timeout: 20000 }); await sleep(200);
    const r = await ev(() => ({ adj: CT.adj, se: CT.se, rej: CT.rejected }));
    if (Math.abs(r.adj[0] - 0.047180) > 2e-5 || r.se != null) return 'closed test: ' + JSON.stringify(r);
    await openDet('det-adj');
    t = await page.locator('#det-adj').innerText();
    if (!/exact numerical integration/.test(t) || /largest Monte Carlo standard error/.test(t)) return 'adjusted p text: ' + t.slice(0, 400);
    await page.click('[data-action="exit-test"]'); await sleep(100);
    await page.click('#tabbtn-power'); await sleep(150);
    if (await page.locator('#simCorrMsg').count()) return 'Power tab refused: ' + await page.locator('#simCorrMsg').innerText();
    if (!/That is allowed/.test(await page.locator('#tab-power').innerText())) return 'Power tab note missing';
    await page.click('[data-action="sim-run"]'); await page.waitForFunction(() => (SIM.result && !SIM.running) || SIM.error, null, { timeout: 30000 }); await sleep(100);
    const e = await ev(() => SIM.error); if (e) return 'simulation error: ' + e;
    await ev(s => { const o = JSON.parse(s.sim); SIM.rho = o.rho; SIM.useMatrix = o.useMatrix; SIM.corr = o.corr; loadGraph(JSON.parse(s.g)); G.sided = s.sided; G.alpha = s.alpha; setPlain(s.pl, true); setTab('graph'); renderAll(); }, saved);
  });

  await step('Phone-width layout: no horizontal overflow, tabs and toolbar usable at 390px; the hint box does not cover the graph; a zoomed view is kept on a resize within one layout', async () => {
    await page.setViewportSize({ width: 390, height: 800 }); await sleep(400);
    const over = await ev(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 2) return 'horizontal overflow ' + over + 'px';
    await page.click('#tabbtn-test'); await sleep(100); if (await page.locator('#tab-test').isHidden()) return 'tab hidden';
    const offs = await ev(() => [...document.querySelectorAll('.topbar .btn, .topbar select, .topbar input')].filter(e => e.offsetParent !== null && !e.closest('.menu-pop')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }).map(e => e.id || e.className));
    if (offs.length) return 'toolbar items off screen: ' + offs.join(',');
    await page.click('#tabbtn-graph');
    /* the hint box must not cover the graph: after a width change (view not moved), after loading, and in test mode */
    const saved = await ev(() => JSON.stringify(serializeGraph(G)));
    const overlap = () => ev(() => { const c = document.getElementById('hintChip'); if (c.hidden) return -999; const cb = c.getBoundingClientRect().bottom; return Math.max(...[...document.querySelectorAll('#canvas .node-body')].map(e => cb - e.getBoundingClientRect().top)); });
    await page.setViewportSize({ width: 1400, height: 900 }); await sleep(200);
    await ev(() => { loadGraph(templateJSON('bretz2011')); fitView(); }); await sleep(100);
    await page.setViewportSize({ width: 390, height: 800 }); await sleep(400);
    let o = await overlap(); if (o > 0) return 'after narrowing, the hint covers a hypothesis by ' + Math.round(o) + 'px';
    await ev(() => loadGraph(templateJSON('parallel'))); await sleep(200);
    o = await overlap(); if (o > 0) return 'after loading, the hint covers a hypothesis by ' + Math.round(o) + 'px';
    await ev(() => setMode('test')); await sleep(300);
    o = await overlap(); if (o > 0) return 'in test mode, the hint covers a hypothesis by ' + Math.round(o) + 'px';
    await ev(() => setMode('design')); await sleep(200);
    /* a view the user has zoomed is kept when the window changes width within one layout. From 1.4.4 a switch between
       the narrow and wide layouts (900px) refits instead; the 1.4.4 layout-switch check covers that. Up to 1.4.3 this
       step resized from 390 to 1400 wide and expected the zoom kept. */
    await page.click('#zoomIn'); await sleep(100);
    const k1 = await ev(() => view.k);
    await page.setViewportSize({ width: 600, height: 800 }); await sleep(300);
    if (Math.abs((await ev(() => view.k)) - k1) > 1e-9) return 'zoomed view was refitted on a resize within the narrow layout';
    await page.setViewportSize({ width: 1400, height: 900 }); await sleep(300);
    await ev(s => { loadGraph(JSON.parse(s)); }, saved); await sleep(100);
  });

  await step('Entangled graphs (design): template from the picker, component bar switches the component, c edited in the panel, add and remove a component, undo, make entangled and reduce, simple mode hides the editing buttons', async () => {
    await page.evaluate(() => { setMode('design', true); setPlain(false, true); setTab('graph'); });
    await page.selectOption('#templateSelect', 'ent:maurerFig2'); await sleep(250);
    let r = await ev(() => ({ ent: isEntangled(G), hidden: $('compBar').hidden, w: G.nodes.map(n => Q.exact(n.w)).join(), bar: $('compBar').innerText.replace(/\s+/g, ' ') }));
    if (!r.ent || r.hidden || r.w !== '1,0,0,0,0' || !/Graph 1.*Graph 2.*\+ Graph.*Remove Graph 1/.test(r.bar)) return 'template: ' + JSON.stringify(r);
    await page.click('#compBar [data-comp="1"]'); await sleep(150);
    r = await ev(() => ({ a: G.ent.active, w: G.nodes.map(n => Q.exact(n.w)).join(), e: G.edges.map(e => nodeById(e.from).label + '>' + nodeById(e.to).label + '=' + (e.expr || Q.exact(e.g))).sort().join(' '), panel: $('tab-graph').innerText }));
    if (r.a !== 1 || r.w !== '0,1,0,0,0' || r.e !== 'H1>H3=1 H2>H3=1 H3>H4=ε H3>H5=1-ε H5>H1=1' || !/Weight in Graph 2/.test(r.panel)) return 'switch: ' + JSON.stringify(r);
    await page.evaluate(() => { $('det-ent').open = true; });
    await page.fill('#cw-1', '1/4'); await page.press('#cw-1', 'Tab'); await sleep(120);
    r = await ev(() => ({ c: G.ent.c.map(Q.exact).join(), st: $('statusBar').innerText }));
    if (r.c !== '1/2,1/4' || !/add up to 3\/4/.test(r.st)) return 'c edit: ' + JSON.stringify(r);
    await page.click('#compBar [data-action="comp-add"]'); await sleep(120);
    r = await ev(() => ({ n: G.ent.comps.length, a: G.ent.active, c: G.ent.c.map(Q.exact).join(), w: G.nodes.map(n => Q.exact(n.w)).join() }));
    if (r.n !== 3 || r.a !== 2 || r.c !== '1/2,1/4,0' || r.w !== '0,1,0,0,0') return 'add: ' + JSON.stringify(r);
    await page.click('#compBar [data-action="comp-remove"]'); await sleep(120);
    r = await ev(() => ({ n: G.ent.comps.length, a: G.ent.active }));
    if (r.n !== 2 || r.a !== 1) return 'remove: ' + JSON.stringify(r);
    await page.click('#undoBtn'); await sleep(80); await page.click('#undoBtn'); await sleep(80); await page.click('#undoBtn'); await sleep(120);
    r = await ev(() => ({ n: G.ent.comps.length, c: G.ent.c.map(Q.exact).join() }));
    if (r.n !== 2 || r.c !== '1/2,1/2') return 'undo: ' + JSON.stringify(r);
    /* All view: every component overlaid with its own line style, weight vectors at the nodes, read only */
    await page.click('#compBar [data-comp="all"]'); await sleep(200);
    r = await ev(() => ({ all: allView, edges: document.querySelectorAll('#canvas .edge').length, c1: document.querySelectorAll('#canvas .edge.comp-1').length, hit: document.querySelectorAll('#canvas [data-edge]').length, wt: [...document.querySelectorAll('#canvas .nweight')].map(t => t.textContent).join('|'), key: /Graph 1.*Graph 2.*Read only/.test($('compBar').innerText.replace(/\s+/g, ' ')) }));
    if (!r.all || r.edges !== 10 || r.c1 !== 5 || r.hit !== 0 || r.wt !== '(1, 0)|(0, 1)|(0, 0)|(0, 0)|(0, 0)' || !r.key) return 'all view: ' + JSON.stringify(r);
    await page.click('[data-node]'); await sleep(150);
    r = await ev(() => ({ panel: $('tab-graph').innerText.replace(/\s+/g, ' '), inputs: document.querySelectorAll('#tab-graph input').length }));
    if (!/All components shown/.test(r.panel) || !/Graph 1 1 H3 \(1\) Graph 2 0 H3 \(1\)/.test(r.panel) || r.inputs !== 1) return 'all node panel: ' + JSON.stringify(r);
    await page.click('#compBar [data-comp="0"]'); await sleep(150);
    r = await ev(() => ({ all: allView, a: G.ent.active, edges: document.querySelectorAll('#canvas .edge').length, hit: document.querySelectorAll('#canvas [data-edge]').length }));
    if (r.all || r.a !== 0 || r.edges !== 5 || r.hit !== 5) return 'back to graph 1: ' + JSON.stringify(r);
    /* the procedure on the paper's p-values: all five rejected, H1 first (section 4, p. 1747); the All view follows the test */
    await page.evaluate(() => { const p = [0.01, 0.022, 0.005, 0.012, 0.001]; G.nodes.forEach((n, i) => { n.p = String(p[i]); }); setMode('test'); });
    /* Test mode opens on the All view (plan decision 9); the flow animation runs along the component edges */
    await sleep(150);
    r = await ev(() => ({ all: allView, pressed: $('compBar').querySelector('[data-comp="all"]').getAttribute('aria-pressed') }));
    if (!r.all || r.pressed !== 'true') return 'test should open on All: ' + JSON.stringify(r);
    const stepP = page.evaluate(() => stepOnce(false)); await sleep(250);
    r = await ev(() => ({ dots: document.querySelectorAll('#overlay .flow-dot').length, txt: [...document.querySelectorAll('#overlay .flow-text')].map(t => t.textContent).join('|') }));
    if (r.dots !== 1 || r.txt !== '+1/2') return 'flow animation: ' + JSON.stringify(r);
    await stepP; await page.evaluate(() => stepOnce(true)); await sleep(700);
    r = await ev(() => ({ order: T.order.map(id => nodeById(id).label).join(','), wt: [...document.querySelectorAll('#canvas .nweight')].map(t => t.textContent).join('|') }));
    if (r.order !== 'H1,H3' || r.wt !== '(1, 0)|(0, 1)|(1, 0)|(0.999, 0)|(0.001, 0)') return 'test all view (Fig. 3(c)): ' + JSON.stringify(r);
    await page.evaluate(() => runAllSteps()); await sleep(2600);
    r = await ev(() => ({ order: T.order.map(id => nodeById(id).label).join(','), done: T.done, log: T.log.filter(l => !l.stop).map(l => l.gave).join(' / '), orderTxt: ($('det-order') || { innerText: '' }).innerText.replace(/\s+/g, ' ') }));
    if (r.order !== 'H1,H3,H4,H2,H5') return 'test: ' + JSON.stringify(r);
    /* the step log gives the amounts passed on by component (Maurer and Bretz, 2013, Fig. 3): H2's level goes to H5 from both graphs */
    if (!/\+1\/2 to H3 \(Graph 1\)/.test(r.log) || !/\+0\.999 to H5 \(Graph 1 \+0\.4995, Graph 2 \+0\.4995\)/.test(r.log)) return 'step log: ' + r.log;
    if (!/with the same result/.test(r.orderTxt)) return 'order table: ' + r.orderTxt.slice(0, 160);
    await page.click('#compBar [data-comp="0"]'); await sleep(100);
    r = await ev(() => ({ all: allView, edges: document.querySelectorAll('#canvas .edge').length }));
    if (r.all || r.edges !== 0) return 'test, graph 1 after all rejected: ' + JSON.stringify(r);
    /* plain language describes every component; Design returns to the component view */
    await page.evaluate(() => { plain = true; renderAll(); }); await sleep(100);
    r = await ev(() => $('tab-test').innerText.replace(/\s+/g, ' '));
    if (!/split between 2 linked graphs/.test(r) || !/Graph 2: at the start, H2 holds 1\.25%/.test(r)) return 'plain text: ' + r.slice(0, 200);
    await page.evaluate(() => { plain = false; });
    await page.evaluate(() => { setMode('design', true); setTab('graph'); }); await sleep(50);
    r = await ev(() => ({ all: allView, a: G.ent.active }));
    if (r.all || r.a !== 0) return 'design after test: ' + JSON.stringify(r);
    await page.evaluate(() => { loadGraph(templateJSON('bretz')); $('det-ent').open = true; }); await sleep(120);
    await page.click('#tab-graph [data-action="make-ent"]'); await sleep(120);
    r = await ev(() => ({ ent: isEntangled(G), n: G.ent.comps.length, c: G.ent.c.map(Q.exact).join(), col: !!entCollapse(G), build: !!document.getElementById('det-build') }));
    if (!r.ent || r.n !== 2 || r.c !== '1/2,1/2' || !r.col || r.build) return 'make: ' + JSON.stringify(r);
    await page.evaluate(() => { $('det-ent').open = true; }); await page.click('#tab-graph [data-action="comp-collapse"]'); await sleep(120);
    r = await ev(() => ({ ent: isEntangled(G), w: G.nodes.map(n => Q.exact(n.w)).join(), hidden: $('compBar').hidden }));
    if (r.ent || r.w !== '1/2,1/2,0,0' || !r.hidden) return 'reduce: ' + JSON.stringify(r);
    await page.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig4')); setPlain(true); }); await sleep(120);
    r = await ev(() => ({ hidden: $('compBar').hidden, add: !!document.querySelector('#compBar [data-action="comp-add"]'), opt: !!document.querySelector('#templateSelect option[value="ent:maurerFig4"]'), ro: $('cw-0') ? $('cw-0').readOnly : null }));
    if (r.hidden || r.add || !r.opt || r.ro !== true) return 'simple: ' + JSON.stringify(r);
    /* Matrix view: c row, then w and G per component; a hidden component is editable there too; test mode shows each component's current state */
    await page.evaluate(() => { setPlain(false, true); loadGraph(entangledTemplateJSON('maurerFig2')); setTab('matrix'); }); await sleep(150);
    r = await ev(() => ({ mc: document.querySelectorAll('[data-mc]').length, mw: document.querySelectorAll('[data-mwk]').length, mg: document.querySelectorAll('[data-mgk]').length, txt: $('mx-dyn').innerText.replace(/\s+/g, ' ') }));
    if (r.mc !== 2 || r.mw !== 10 || r.mg !== 40 || !/COMPONENT WEIGHTS C/i.test(r.txt) || !/GRAPH 2/i.test(r.txt)) return 'matrix: ' + JSON.stringify(r);
    const ids = await ev(() => G.nodes.map(n => n.id));
    await page.fill('#mw-1-' + ids[1], '1/2'); await page.press('#mw-1-' + ids[1], 'Tab'); await sleep(120);
    await page.fill('#mg-1-' + ids[4] + '-' + ids[0], '1/2'); await page.press('#mg-1-' + ids[4] + '-' + ids[0], 'Tab'); await sleep(120);
    await page.fill('#mc-0', '1/3'); await page.press('#mc-0', 'Tab'); await sleep(120);
    r = await ev(() => { const v = entViewGraph(G, 1); return { w2: Q.exact(v.nodes[1].w), g51: Q.exact(v.edges.find(e => e.from === G.nodes[4].id && e.to === G.nodes[0].id).g), live: Q.exact(G.nodes[1].w), c: G.ent.c.map(Q.exact).join(), st: $('statusBar').innerText.replace(/\s+/g, ' ') }; });
    if (r.w2 !== '1/2' || r.g51 !== '1/2' || r.live !== '0' || r.c !== '1/3,1/2' || !/Graph 2: Initial weights add up to 1\/2/.test(r.st)) return 'matrix edits: ' + JSON.stringify(r);
    await page.click('#undoBtn'); await page.click('#undoBtn'); await page.click('#undoBtn'); await sleep(120);
    r = await ev(() => ({ c: G.ent.c.map(Q.exact).join(), w2: Q.exact(entViewGraph(G, 1).nodes[1].w) }));
    if (r.c !== '1/2,1/2' || r.w2 !== '1') return 'matrix undo: ' + JSON.stringify(r);
    await page.evaluate(() => { const p = [0.01, 0.022, 0.005, 0.012, 0.001]; G.nodes.forEach((n, i) => { n.p = String(p[i]); }); setMode('test'); setTab('matrix'); }); await sleep(150);
    await page.evaluate(() => stepOnce(true)); await sleep(500); await page.evaluate(() => stepOnce(true)); await sleep(500);
    r = await ev(() => $('mx-dyn').innerText.replace(/\s+/g, ' '));
    if (!/After 2 rejections/.test(r) || !/w – 0 – 0\.999 0\.001 1/.test(r)) return 'matrix in test: ' + r.slice(0, 300);
    await page.evaluate(() => { setMode('design', true); setTab('matrix'); });
    /* gMCP code import: the source of Entangled1Maurer2012() */
    await openDet('det-import');
    await page.fill('#imp-ent', ['m <- rbind(H1=c(0, 0, 1, 0, 0), H2=c(0, 0, 1, 0, 0), H3=c(0, 0, 0, "1-\\\\epsilon", "\\\\epsilon"), H4=c(0, 1, 0, 0, 0), H5=c(0, 0, 0, 0, 0))', 'weights <- c(1, 0, 0, 0, 0)', 'graph1 <- new("graphMCP", m=m, weights=weights)', 'm <- rbind(H1=c(0, 0, 1, 0, 0), H2=c(0, 0, 1, 0, 0), H3=c(0, 0, 0, "\\\\epsilon", "1-\\\\epsilon"), H4=c(0, 0, 0, 0, 0), H5=c(1, 0, 0, 0, 0))', 'weights <- c(0, 1, 0, 0, 0)', 'graph2 <- new("graphMCP", m=m, weights=weights)', 'graph <- new("entangledMCP", subgraphs=list(graph1,graph2), weights=c(0.5,0.5))'].join('\n'));
    await page.click('[data-action="import-ent"]'); await sleep(200);
    r = await ev(() => ({ msg: $('imp-ent-msg').innerText, ent: isEntangled(G), n: G.ent ? G.ent.comps.length : 0, c: G.ent ? G.ent.c.map(Q.exact).join() : '', eps: !!(G.vars || {})['ε'], e: entViewGraph(G, 0).edges.map(e => nodeById(e.from).label + '>' + nodeById(e.to).label + '=' + (e.expr || Q.exact(e.g))).sort().join(' ') }));
    if (!/Built an entangled graph with 5 hypotheses and 2 components/.test(r.msg) || !r.ent || r.n !== 2 || r.c !== '1/2,1/2' || !r.eps || r.e !== 'H1>H3=1 H2>H3=1 H3>H4=1-ε H3>H5=ε H4>H2=1') return 'gMCP import: ' + JSON.stringify(r);
    await page.fill('#imp-ent', 'x <- c(1, 2)'); await page.click('[data-action="import-ent"]'); await sleep(100);
    if (!/entangledMCP/.test(await page.locator('#imp-ent-msg').innerText())) return 'gMCP import refusal message';
    /* the other entangled templates and the k-of-m box */
    await page.evaluate(() => { setPlain(false, true); setTab('graph'); });
    await page.selectOption('#templateSelect', 'ent:maurerFig5'); await sleep(200);
    r = await ev(() => ({ n: G.ent.comps.length, vars: Object.keys(G.vars).sort().join(','), bar: !$('compBar').hidden }));
    if (r.n !== 2 || r.vars !== 'γ1,γ2,ε' || !r.bar) return 'Fig. 5 template: ' + JSON.stringify(r);
    await page.selectOption('#templateSelect', 'ent:truncatedHolmGate'); await sleep(200);
    r = await ev(() => ({ n: G.ent.comps.length, c: G.ent.cexpr.join(','), groups: G.nodes.map(n => n.group).join(',') }));
    if (r.n !== 2 || r.c !== 'γ,1-γ' || r.groups !== 'primary,primary,secondary,secondary') return 'truncated Holm gatekeeping template: ' + JSON.stringify(r);
    await page.selectOption('#templateSelect', 'entTruncatedHolmAny'); await sleep(200);
    r = await ev(() => ({ n: G.ent.comps.length, m: G.nodes.length, e2: entViewGraph(G, 1).edges.length }));
    if (r.n !== 2 || r.m < 2 || r.e2 !== 0) return 'truncated Holm any m: ' + JSON.stringify(r);
    await page.selectOption('#templateSelect', 'entKOfM'); await sleep(200);
    if (!(await page.locator('#tplW').count())) return 'k of m box did not open';
    await page.fill('#tplW', '2 of 3'); await page.click('#tab-graph [data-action="tpl-w-create"]'); await sleep(200);
    r = await ev(() => ({ n: G.ent ? G.ent.comps.length : 0, m: G.nodes.length, c: G.ent ? Q.exact(G.ent.c[0]) : '', note: G.note.slice(0, 40) }));
    if (r.n !== 3 || r.m !== 4 || r.c !== '1/3') return 'k of m: ' + JSON.stringify(r);
    await page.selectOption('#templateSelect', 'entKOfM'); await sleep(100); await page.fill('#tplW', '7 of 9'); await page.click('#tab-graph [data-action="tpl-w-create"]'); await sleep(100);
    if (!/2 to 6 primaries/.test(await page.locator('#tplWMsg').innerText())) return 'k of m refusal';
    await page.click('#tab-graph [data-action="tpl-w-cancel"]');
    await page.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('holm')); });
  });

  await step('Entangled graphs (exports): gMCP entangledMCP code with generateWeights and the weight table, graphicalMCP per component with the closed test by hand, Power tab calcPower code, SVG, PNG and TikZ of the All view with a key, beamer overlays with weight vectors, exports of one component view', async () => {
    await page.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.nodes.forEach((n, i) => { n.p = ['0.01', '0.022', '0.005', '0.012', '0.001'][i]; }); renderAll(); });
    await page.click('#tabbtn-export'); await sleep(100);
    await page.click('[data-export="gmcp"]'); await sleep(150);
    let out = await page.locator('#exportCode').innerText();
    if (!/new\("entangledMCP", subgraphs = list\(graph_1, graph_2\),\n  weights = c\(1\/2, 1\/2\)\)/.test(out)) return 'gmcp entangledMCP';
    if (!/matrix2graph\(m_2, weights_2\)/.test(out) || !/generateWeights\(graph\)/.test(out) || !/sketchpad_weights <- matrix/.test(out)) return 'gmcp parts';
    if (!/gMCP\(graph, pvalues = c\(0\.01, 0\.022, 0\.005, 0\.012, 0\.001\), alpha = 0\.025\)/.test(out)) return 'gmcp test call';
    if (!/0, 1, 0, 0, 0,  0, 0\.9995, 0, 0, 0,/.test(out)) return 'gmcp weight {H2} = 0.9995';
    if (!/Builds each component/.test(await page.locator('#exportOut p').first().innerText())) return 'gmcp desc';
    await page.click('[data-export="graphicalmcp"]'); await sleep(150);
    out = await page.locator('#exportCode').innerText();
    if (!/graph_1 <- graph_create\(/.test(out) || !/graph_2 <- graph_create\(/.test(out) || /graph_test_shortcut|graph_test_closure/.test(out)) return 'graphicalmcp parts';
    if (!/c_weights <- c\(1\/2, 1\/2\)/.test(out) || !/rej_int <- apply/.test(out) || !/names\(rejected\) <- hyp_names/.test(out)) return 'graphicalmcp by hand';
    if (/\$|@/.test(out)) return 'graphicalmcp guesses a field name';
    await page.click('[data-export="sap"]'); await sleep(150);
    out = await page.locator('#sapText').innerText();
    if (!/in its entangled form \(Maurer and Bretz, 2013\)/.test(out) || !/component weights c1 = 1\/2 and c2 = 1\/2/.test(out) || !/Algorithm 1, p\. 1743/.test(out)) return 'sap procedure';
    if (!/In component graph 1 \(c1 = 1\/2\), H1 has initial weight 1/.test(out) || !/Taken together/.test(out) || !/H1 and H2 will each initially be tested at one-sided level 0\.0125 \(weight 1\/2\)/.test(out)) return 'sap allocation';
    if (!/Initially, in component graph 2 \(c2 = 1\/2\), H1 passes all of its level to H3/.test(out) || !/removed from every component graph/.test(out)) return 'sap propagation';
    if (!/Memory and other properties/.test(await page.locator('#sapRefs').innerText())) return 'sap reference';
    if ((await page.locator('.sap-table').count()) !== 3) return 'sap tables ' + (await page.locator('.sap-table').count());
    if (!/Initial weight in component graph 2 \(c2 = 1\/2\)/.test(await page.locator('#sapTable0').innerText()) || !/Table \[X\.2b\]\. Transition weights of component graph 2/.test(await page.locator('#sapTable2').innerText())) return 'sap table headers';
    await page.click('#tabbtn-power'); await sleep(100); await openDet('det-simr');
    out = await page.locator('#simRCode').innerText();
    if (!/calcPower\(weights = getWeights\(graph\), alpha = 0\.025 \* graph@weights, G = getMatrices\(graph\),/.test(out) || !/n\.sim = 1e5/.test(out) || /graph_calculate_power/.test(out)) return 'power R code';
    if (!/Check it in R with gMCP/.test(await page.locator('#tab-power').innerText())) return 'power det title';
    /* All view pictures with the test two steps in */
    await page.evaluate(() => setMode('test')); await sleep(100);
    const s1 = page.evaluate(() => stepOnce(false)); await sleep(1300); await s1; const s2 = page.evaluate(() => stepOnce(false)); await sleep(1300); await s2;
    if (!(await ev(() => inAllView()))) return 'test not in All view';
    await page.click('#tabbtn-export'); await sleep(100);
    await page.click('[data-export="svg"]'); await sleep(150);
    out = await page.locator('#exportCode').innerText();
    if (!/\(0\.999, 0\)/.test(out) || !/\(0\.001, 0\)/.test(out) || !/stroke-dasharray="9 5"/.test(out) || !/Graph 2 \(c = 1\/2\)/.test(out)) return 'svg all view';
    if ((out.match(/marker-end/g) || []).length !== 6) return 'svg edges ' + (out.match(/marker-end/g) || []).length;
    await page.click('[data-export="png"]'); await sleep(900); if (!(await page.locator('#pngPreview').count())) return 'png all view';
    await page.click('[data-export="tikz"]'); await sleep(150);
    out = await page.locator('#exportCode').innerText();
    if (!/comp1\/\.style=\{dashed\}/.test(out) || !/\\draw\[trans, comp1\]/.test(out) || !/\{\\scriptsize \$\(\\frac\{999\}\{1000\}, 0\)\$\}/.test(out) || !/Graph 1 \(\$c = \\frac\{1\}\{2\}\$\)/.test(out)) return 'tikz all view';
    if (!/All view: one line style per component/.test(await page.locator('#exportOut p').first().innerText())) return 'tikz desc';
    await page.click('[data-export="beamer"]'); await sleep(200);
    out = await page.locator('#exportCode').innerText();
    if ((out.match(/\\only<\d>\{%/g) || []).length !== 3) return 'beamer overlays';
    if (!/\$\(1, 0\)\$/.test(out) || !/\$\(\\frac\{999\}\{1000\}, 0\)\$/.test(out) || !/comp1/.test(out)) return 'beamer vectors';
    if (!/Passed on: \+1\/2 to H3/.test(out) || !/\+0\.4995 to H4, \+0\.0005 to H5/.test(out)) return 'beamer captions';
    /* one component on the canvas: ordinary pictures of that component, with the current weights of the test */
    await page.click('#compBar .seg button[data-comp="0"]'); await sleep(150);
    await page.click('[data-export="svg"]'); await sleep(150);
    out = await page.locator('#exportCode').innerText();
    if (/stroke-dasharray="9 5"|Graph 2/.test(out) || (out.match(/marker-end/g) || []).length !== 3) return 'svg component view';
    /* design mode again: beamer runs the procedure on the p-values through all five rejections */
    await ev(() => setMode('design')); await sleep(200); await page.click('#tabbtn-export'); await sleep(100);
    await page.click('[data-export="beamer"]'); await sleep(200);
    out = await page.locator('#exportCode').innerText();
    if ((out.match(/\\only<\d>\{%/g) || []).length !== 6) return 'beamer design overlays ' + (out.match(/\\only<\d>\{%/g) || []).length;
    if (!/\+0\.999 to H5/.test(out) || !/all hypotheses rejected/.test(out)) return 'beamer design captions';
    await page.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('holm')); });
  });

  await step('Side by side (1.3.6): the "Graphs side by side" button is absent for Holm and present for Fig. 2 in both views; it gives a PNG preview of the panels; in the clinician view the SVG, TikZ and beamer buttons and the tick box are hidden while the button shows', async () => {
    await page.evaluate(() => { setMode('design', true); setPlain(false, true); loadGraph(templateJSON('holm')); setTab('export'); }); await sleep(100);
    const vis = sel => page.locator(sel).evaluate(e => e.getClientRects().length > 0).catch(() => false);
    if (await vis('[data-export="sbs"]') || await vis('#sbsRow') || await vis('#sbsNote')) return 'shown for an ordinary graph';
    await page.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); }); await sleep(100);
    if (!(await vis('[data-export="sbs"]')) || !(await vis('#sbsRow')) || !(await vis('#sbsNote'))) return 'not shown for Fig. 2';
    await page.click('[data-export="sbs"]'); await sleep(900);
    if (!(await page.locator('#pngPreview').count()) || !/component graphs side by side/i.test(await page.locator('#exportOut h3').innerText())) return 'no PNG preview of the panels';
    const img = await page.locator('#pngPreview').evaluate(i => ({ w: i.naturalWidth, h: i.naturalHeight }));
    if (!(img.w > 1.4 * img.h)) return 'the panel picture is not wide: ' + JSON.stringify(img);
    if (!/Download multiplicity-graph-components\.png/.test(await page.locator('#exportOut').innerText()) && (await ev(() => canDownload('x.png')))) return 'download name';
    await page.check('#plainToggle'); await sleep(150); await page.evaluate(() => setTab('export')); await sleep(80);
    const shown = await page.locator('#tab-export [data-export]').evaluateAll(es => es.filter(e => e.getClientRects().length).map(e => e.dataset.export).sort().join());
    /* 1.4.38: How to cite (cite) shows in both views (citing plan of 9 December) */
    if (shown !== 'cite,json,link,load,png,sbs') return 'clinician view exports: ' + shown;
    if (await vis('#sbsRow')) return 'tick box shown in the clinician view';
    await page.click('[data-export="sbs"]'); await sleep(900);
    if (!(await page.locator('#pngPreview').count())) return 'no preview in the clinician view';
    await page.uncheck('#plainToggle'); await sleep(150);
  });

  await step('Side by side (1.3.6): with the box ticked the SVG and TikZ exports hold two panels (Fig. 2 after two steps: panel 1 shows 0.999 and 0.001 at H4 and H5, panel 2 still 0) and the beamer frame has three overlays of panels with each graph\'s own levels; unticked, every export is as before', async () => {
    await page.evaluate(() => { setPlain(false, true); loadGraph(entangledTemplateJSON('maurerFig2')); G.nodes.forEach((n, i) => { n.p = ['0.01', '0.022', '0.005', '0.012', '0.001'][i]; }); renderAll(); setMode('test'); }); await sleep(150);
    const s1 = page.evaluate(() => stepOnce(false)); await sleep(1300); await s1; const s2 = page.evaluate(() => stepOnce(false)); await sleep(1300); await s2;
    await page.evaluate(() => setTab('export')); await sleep(80);
    const grab = async k => { await page.click(`[data-export="${k}"]`); await sleep(200); return page.locator('#exportCode').innerText(); };
    const before = { svg: await grab('svg'), tikz: await grab('tikz'), beamer: await grab('beamer') };
    if (/translate\(/.test(before.svg) || /name prefix/.test(before.tikz) || /name prefix/.test(before.beamer)) return 'panels drawn with the box unticked';
    await page.check('#sbsToggle'); await sleep(250);
    let out = await page.locator('#exportCode').innerText();
    if ((out.match(/\\only<\d>\{%/g) || []).length !== 3 || (out.match(/name prefix=g[12]-/g) || []).length !== 6) return 'beamer panel overlays: ' + (out.match(/name prefix/g) || []).length;
    if (!/level \$0\.01249\$/.test(out) || !/level \$0\.0000125\$/.test(out) || !/\\resizebox\{/.test(out)) return 'beamer panel levels';
    if (!/Passed on: \+1\/2 to H3/.test(out)) return 'beamer caption kept';
    if (!/Every overlay is the panel set/.test(await page.locator('#exportOut p').first().innerText()) || !/multiplicity-graph-components-steps\.tex/.test(await page.locator('#exportOut').innerText())) return 'beamer description or file name';
    out = await grab('svg');
    const panels = [...out.matchAll(/<g transform="translate\([^)]*\)">([\s\S]*?)<\/g>/g)].map(m => m[1]);
    if (panels.length !== 2) return 'svg panels ' + panels.length;
    const wts = g => [...g.matchAll(/font-size="1[13]" text-anchor="middle" fill="#[0-9a-f]+">([^<]*)<\/text>/g)].map(m => m[1]).join();
    if (wts(panels[0]) !== '1,0,1,0.999,0.001' || wts(panels[1]) !== '0,1,0,0,0') return 'svg panel weights: ' + wts(panels[0]) + ' | ' + wts(panels[1]);
    if (!/>Graph 2 \(c = 1\/2\)<\/text>/.test(out) || (out.match(/stroke="#9aa0a6" stroke-width="1.8"/g) || []).length !== 4) return 'svg labels or greyed hypotheses';
    if (!/multiplicity-graph-components\.svg/.test(await page.locator('#exportOut').innerText())) return 'svg file name';
    out = await grab('tikz');
    if ((out.match(/name prefix=g[12]-/g) || []).length !== 2 || !/\\draw\[trans, comp1\]/.test(out) || !/One scope per panel/.test(await page.locator('#exportOut p').first().innerText())) return 'tikz panels';
    await page.uncheck('#sbsToggle'); await sleep(250);
    const after = { tikz: await page.locator('#exportCode').innerText(), svg: await grab('svg'), beamer: await grab('beamer') };
    if (after.svg !== before.svg || after.tikz !== before.tikz || after.beamer !== before.beamer) return 'exports changed after unticking';
    /* the PNG button follows the current state too: the preview exists in Test mode */
    await page.click('[data-export="sbs"]'); await sleep(900); if (!(await page.locator('#pngPreview').count())) return 'no PNG in Test mode';
    await ev(() => setMode('design')); await sleep(200);
    await page.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('holm')); });
  });

  await step('Entangled graphs (Compare tab): All-view pictures, combined weights with the component vectors, transitions compared graph by graph against a kept copy with different c and against an ordinary graph, test both, paired power, entangled templates offered', async () => {
    await page.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.nodes.forEach((n, i) => { n.p = ['0.01', '0.022', '0.005', '0.012', '0.001'][i]; }); renderAll(); });
    await page.click('#tabbtn-compare'); await sleep(100);
    await page.fill('#cmpKeepName', 'Fig 2'); await page.click('[data-action="cmp-keep"]'); await sleep(150);
    if ((await ev(() => KEPT.length)) !== 1 || !(await ev(() => !!KEPT[0].graph.ent))) return 'keep entangled';
    await page.click('#tabbtn-graph'); await page.fill('#cw-0', '1/4'); await page.press('#cw-0', 'Tab'); await page.fill('#cw-1', '3/4'); await page.press('#cw-1', 'Tab'); await sleep(150);
    await page.click('#tabbtn-compare'); await page.selectOption('#cmpWith', 'kept:0'); await sleep(250);
    if ((await page.locator('.cmp-pic').count()) !== 2) return 'pictures';
    const pics = await page.locator('.cmp-pic').evaluateAll(els => els.map(e => e.outerHTML));
    if (!pics.every(p => /\(1, 0\)/.test(p) && /Graph 2 \(c = /.test(p) && /stroke-dasharray="9 5"/.test(p))) return 'All-view pictures';
    const structText = () => page.evaluate(() => { const d = $('det-cmp-structure'); d.open = true; return d.innerText; });
    let st = await structText();
    if (!/A is an entangled graph with 2 component graphs \(c = 1\/4, 3\/4\); B is an entangled graph with 2 component graphs \(c = 1\/2, 1\/2\)/.test(st)) return 'entangled note: ' + st.slice(0, 300);
    if (!/H1\s+1\/4 \(1, 0\)\s+1\/2 \(1, 0\)\s+\+1\/4/.test(st) || !/H2\s+3\/4 \(0, 1\)\s+1\/2 \(0, 1\)\s+-1\/4/.test(st)) return 'combined weights: ' + st.slice(0, 500);
    if (!/same transitions/.test(await page.locator('#det-cmp-structure summary').innerText())) return 'same transitions';
    await openDet('det-cmp-test'); await page.click('[data-action="cmp-test"]'); await page.waitForFunction(() => CMP.test && !CMP.running, null, { timeout: 10000 }); await sleep(100);
    const tt = await page.locator('#det-cmp-test').innerText(); if (!/A rejects 0, B rejects 5\./.test(tt)) return 'test both (H1 at α\/4 = 0.00625 and H2 at 3α\/4 = 0.01875 fail in A): ' + tt.slice(0, 300);
    await openDet('det-cmp-power'); await page.click('#tabbtn-power'); await page.selectOption('#sim-n', '2000'); await page.click('#tabbtn-compare');
    await page.click('[data-action="cmp-power"]'); await page.waitForFunction(() => CMP.power && !CMP.running, null, { timeout: 30000 }); await sleep(100);
    const pt = await page.locator('#det-cmp-power').innerText(); if (!/B − A \(points\) ± SE/.test(pt) || !/2,?000 simulated trials/.test(pt)) return 'power table: ' + pt.slice(0, 200);
    /* against an ordinary graph with the same labels: Graph 1 of the entangled graph is compared with it, Graph 2 has no counterpart */
    await page.selectOption('#cmpWith', 'tpl:bretz'); await sleep(200);
    if (!/do not list the same hypotheses/.test(await page.locator('#tab-compare').innerText())) return 'bretz has 4 hypotheses';
    const ord = await ev(() => { const o = entangledTemplateJSON('maurerFig2'); delete o.ent; o.version = 1; return encodeShare(deserializeGraph(o, false, 1).G); });
    await page.selectOption('#cmpWith', 'paste'); await sleep(100); await page.fill('#cmpPaste', ord); await page.click('[data-action="cmp-use-paste"]'); await sleep(250);
    st = await structText();
    if (!/B is an ordinary graph/.test(st) || !/an ordinary graph counting as Graph 1/.test(st)) return 'ordinary B note: ' + st.slice(0, 300);
    if (!/no such graph/.test(st) || !/Graph 2/.test(st)) return 'graph 2 rows: ' + st.slice(0, 600);
    const ent5 = await ev(() => { const o = Object.keys(ENTANGLED_TEMPLATES); return o.length; });
    if ((await page.locator('#cmpWith option[value^="tpl:ent:"]').count()) !== ent5) return 'entangled templates in the list';
    await page.selectOption('#cmpWith', 'tpl:ent:maurerFig5'); await sleep(250);
    if (!/B: Entangled/.test(await page.locator('#tab-compare').innerText()) || (await page.locator('.cmp-pic').count()) !== 2) return 'entangled template as B';
    await page.click('[data-action="cmp-remove"]'); await sleep(100);
    await page.click('#tabbtn-power'); await page.selectOption('#sim-n', '10000');
    await page.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('holm')); });
  });

  await step('Default-graph view (Matrix tab): Fig. 2 decomposes into the Fig. 4(a) chains plus ε-order sequences, hiding the small ones, copy as text, make an entangled graph of the sequences, the import box builds Fig. 4(a), Holm on 4 gives 24 sequences, 7 hypotheses refused', async () => {
    await page.evaluate(() => { setPlain(false, true); loadGraph(entangledTemplateJSON('maurerFig2')); setTab('matrix'); $('det-default').open = true; }); await sleep(250);
    let t = await page.locator('#dg-body').innerText();
    if (!/default graph of 4 fixed sequences/.test(t) || !/H1 > H3 > H4 > H2 > H5\s+0\.4995/.test(t) || !/H1 > H3 > H5 \*\s+0\.0005/.test(t) || !/Appendix A, pp\. 1752-1753/.test(t)) return 'fig 2 sequences: ' + t.slice(0, 600);
    if ((await page.locator('#dg-body svg circle').count()) !== 16) return 'picture circles ' + (await page.locator('#dg-body svg circle').count());
    await page.click('#dg-hide'); await sleep(200); t = await page.locator('#dg-body').innerText();
    if (!/2 sequences hidden \(total weight 0\.001\)/.test(t) || /H1 > H3 > H5/.test(t) || (await page.locator('#dg-body svg circle').count()) !== 10) return 'hide small: ' + t.slice(0, 400);
    await page.click('[data-action="dg-copy"]'); await sleep(100);
    const txt = await ev(() => defaultGraphText(defaultGraphOf(G).seqs.filter(s => Q.cmp(s.c, Q.parse('1/100')) >= 0)));
    if (txt !== 'H1 > H3 > H4 > H2 > H5 : 0.4995\nH2 > H3 > H5 > H1 > H4 : 0.4995') return 'copied text: ' + txt;
    await page.click('[data-action="dg-make"]'); await sleep(300);
    let r = await ev(() => ({ n: G.ent ? G.ent.comps.length : 0, c: G.ent ? G.ent.c.map(q => Q.exact(q)).join(',') : '', w: G.nodes.map(n => Q.exact(n.w)).join(','), e: G.edges.length, note: G.note }));
    if (r.n !== 2 || r.c !== '999/2000,999/2000' || r.w !== '1,0,0,0,0' || r.e !== 4 || !/Default graph: 2 fixed sequences/.test(r.note)) return 'make entangled: ' + JSON.stringify(r);
    t = await page.locator('#dg-body').innerText();
    if (!/default graph of 2 fixed sequences/.test(t) || !/add up to 0\.999/.test(t)) return 'view of the made graph: ' + t.slice(0, 300);
    /* import box */
    await page.evaluate(() => { $('det-import').open = true; });
    await page.fill('#imp-dg', '# Fig. 4(a)\nH1 > H3 > H4 > H2 > H5 : 1/2\nH2 → H3 → H5 → H1 → H4 : 1/2'); await page.click('[data-action="import-dg"]'); await sleep(300);
    if (!/✓ Built an entangled graph with 5 hypotheses and 2 component graphs/.test(await page.locator('#imp-dg-msg').innerText())) return 'import message: ' + await page.locator('#imp-dg-msg').innerText();
    r = await ev(() => ({ labels: G.nodes.map(n => n.label).join(','), n: G.ent.comps.length, ex: isAlphaExhaustive(G), c: G.ent.c.map(q => Q.exact(q)).join(',') }));
    if (r.labels !== 'H1,H3,H4,H2,H5' || r.n !== 2 || r.ex !== true || r.c !== '1/2,1/2') return 'imported graph: ' + JSON.stringify(r);
    await page.fill('#imp-dg', 'H1 > H1 : 1'); await page.click('[data-action="import-dg"]'); await sleep(100);
    if (!/appears twice/.test(await page.locator('#imp-dg-msg').innerText())) return 'import refusal';
    /* 1.3.7: labels with commas survive the round trip from "Copy as text" to the import box (Hung and Wang) */
    await page.evaluate(() => { loadGraph(templateJSON('hungWang')); $('det-default').open = true; $('det-import').open = true; }); await sleep(250);
    const hwText = await page.evaluate(() => defaultGraphText(defaultGraphOf(G).seqs));
    if (!/H1,NI > /.test(hwText)) return 'Hung and Wang copy text: ' + hwText.split('\n')[0];
    await page.fill('#imp-dg', hwText); await page.click('[data-action="import-dg"]'); await sleep(200);
    const hwMsg = await page.locator('#imp-dg-msg').innerText();
    r = await ev(() => ({ labels: G.nodes.map(n => n.label).sort().join('|'), ent: isEntangled(G) }));
    if (!/with 4 hypotheses/.test(hwMsg) || r.labels !== 'H1,NI|H1,S|H2,NI|H2,S' || !r.ent) return 'Hung and Wang round trip: ' + hwMsg + ' ' + JSON.stringify(r);
    /* Holm on 4 and a graph with 7 hypotheses */
    await page.evaluate(() => { loadGraph(cycleTemplate(4)); }); await sleep(250);
    t = await page.locator('#dg-body').innerText();
    if (!/default graph of 4 fixed sequences/.test(t) || !/H1 > H2 > H3 > H4\s+1\/4/.test(t)) return 'cycle 4: ' + t.slice(0, 300);
    await page.evaluate(() => { const o = cycleTemplate(4); o.edges = []; for (const a of o.nodes) for (const b of o.nodes) if (a !== b) o.edges.push({ from: a.id, to: b.id, weight: '1/3', bend: null }); loadGraph(o); }); await sleep(300);
    t = await page.locator('#dg-body').innerText();
    if (!/default graph of 24 fixed sequences/.test(t) || !/1\/24/.test(t)) return 'holm 4: ' + t.slice(0, 300);
    if (!(await page.locator('[data-action="dg-make"]').count()) || (await page.locator('[data-action="dg-make"]').isDisabled())) return 'make button for 24';
    await page.evaluate(() => { loadGraph(cycleTemplate(7)); }); await sleep(250);
    if (!/up to 6 hypotheses \(this graph has 7\)/.test(await page.locator('#dg-body').innerText())) return 'm = 7 message';
    await page.evaluate(() => { $('det-default').open = false; loadGraph(templateJSON('holm')); setTab('graph'); });
  });

  await step('Artifact build (iframe-like, non-top) hides the download buttons until the capability resolves and shows the share code', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', e => errors.push('artifact pageerror: ' + e.message));
    const wrapFile = require('path').join(require('os').tmpdir(), 'wrap.html');
    require('fs').writeFileSync(wrapFile, `<iframe id="f" src="${FILE}" style="width:1200px;height:800px"></iframe>`);
    await p2.goto('file://' + wrapFile);
    await p2.waitForTimeout(900);
    const fr = p2.frames().find(f => f !== p2.mainFrame());
    if (!fr) return 'no frame';
    const r = await fr.evaluate(() => { setPlain(false, true); setTab('export'); showExport('link'); return { isTop, txt: document.getElementById('exportOut').innerText.slice(0, 120), nodes: G.nodes.length }; });
    if (r.isTop) return 'isTop in frame';
    if (!/share code/i.test(r.txt)) return 'share code text: ' + r.txt;
    await p2.close();
  });

  /* Plain language (1.3.1). Each check runs in a fresh browser context, so settings from the steps above do not carry over. */
  const { capturePlain, oldWordsIn } = require('./plain-capture');
  const freshPage = async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); c.setDefaultTimeout(8000);
    const p = await c.newPage();
    p.on('pageerror', e => errors.push('plain pageerror: ' + e.message));
    await p.goto(FILE); await p.waitForTimeout(700);
    return { c, p };
  };
  await step('Plain language off: the Test tab, drawing, hint, toolbar and presentation mode show exactly the 1.3.0 text with Advanced on (clinician set-up)', async () => {
    const want = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'plain-off-1.3.0.json'), 'utf8')).text;
    const { c, p } = await freshPage();
    const got = await capturePlain(p, false);
    await c.close();
    /* planned exceptions: (1) the Plain language box left the Test tab heading for the switch at the foot of the panel
       (1.3.2); (2) presentation mode now shows the last step's own sentence ("Rejected H3: ...") before the "Stopped"
       caption, which 1.3.0 never showed (1.3.5), so that one caption is taken out before the comparison; (3) the Bonferroni
       line under the Test tab table gives the page of Algorithm 1 (Bretz et al., 2009, p. 591), which 1.3.0 did not (1.4.25);
       (4) the closed section "Simultaneous confidence intervals", last in the Test tab, with Plain language off only
       (1.5.0; Niamh's approval of the stage 4 plan, 10 December), so its title line, and any note beside it, is taken out */
    const noLabel = v => typeof v === 'string' ? v.replace(/^Test the graph\nPlain language\n/, 'Test the graph\n').replace('(Bretz et al., 2009, Algorithm 1, p. 591)', '(Bretz et al., 2009, Algorithm 1)').replace(/\nSimultaneous confidence intervals(?:[ \n](?:Bonferroni test only|one-sided p-values only|not for entangled graphs|\d+ of \d+ bounds?))?(?=\n|$)/, '') : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, noLabel(x)])) : v;
    const gc = got.present && got.present.captions;
    if (gc && gc.length === want.present.captions.length + 1 && /^Rejected H3: p = 0\.011 ≤ 1\/2 × 0\.025 = 0\.0125\. Passed on: \+1\/2 to H4\.$/.test(gc[gc.length - 2])) gc.splice(gc.length - 2, 1);
    for (const k of Object.keys(want)) {
      const a = JSON.stringify(noLabel(want[k])), g = JSON.stringify(noLabel(got[k]));
      if (a !== g) { let i = 0; while (i < a.length && a[i] === g[i]) i++; return `${k} differs at ${i}: 1.3.0 "${a.slice(Math.max(0, i - 40), i + 60)}" now "${(g || '').slice(Math.max(0, i - 40), i + 60)}"`; }
    }
    /* planned difference (3): wherever 1.3.0 cited Algorithm 1 under the table, the page is there now */
    const cites = JSON.stringify(want).split('(Bretz et al., 2009, Algorithm 1)').length - 1, pages = JSON.stringify(got).split('(Bretz et al., 2009, Algorithm 1, p. 591)').length - 1;
    if (!cites || pages !== cites) return `1.3.0 cites Algorithm 1 ${cites} times under the Test tab table; ${pages} now give p. 591`;
  });
  await step('Plain language on: no "rejected", "level", α, ≤, "hypothesis", "weight" or other statistician words in the clinician set-up (Test tab, drawing, Graph tab, status line, dots); the sums are behind "Show the sums"; What-if buttons read "Wait…" while a share moves; "step 2 of 3" while Run test runs; the description tip; the last step\'s sentence shows before "Finished" in presentation mode', async () => {
    const { c, p } = await freshPage();
    const got = await capturePlain(p, true);
    const hits = oldWordsIn(got);
    let sums = '';
    /* 1.3.5: the dots carry shares as percentages; the status line names the allowance; the presentation captions end
       with the last step's own sentence and then "Finished" (the last step was never shown up to 1.3.4) */
    if (!got.dots.length || got.dots.some(t => !/^\+\d[\d.]*%$/.test(t))) sums += 'dots: ' + got.dots.join(', ') + '. ';
    if (!/allowance/.test(got.graphDesign.status)) sums += 'status line: ' + got.graphDesign.status.slice(0, 120) + '. ';
    /* the toolbar (1.3.5): "= 2.5%" after the allowance box from 1440 wide, one row at 1366 and 1440, nothing with Plain language off */
    for (const [w, want] of [[1366, false], [1440, true]]) {
      await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(150);
      const r = await p.evaluate(() => ({ pct: $('alphaPct').textContent, shown: $('alphaPct').getClientRects().length > 0, h: Math.round(document.querySelector('.topbar').getBoundingClientRect().height) }));
      if (r.pct !== '= 2.5%' || r.shown !== want || r.h > 60) sums += `toolbar at ${w}: ${JSON.stringify(r)}. `;
    }
    await p.evaluate(() => setPlain(false)); await p.waitForTimeout(100);
    if (await p.evaluate(() => $('alphaPct').getClientRects().length > 0 || $('alphaPct').textContent !== '' || $('addNodeBtn').textContent !== '+ Hypothesis')) sums += 'toolbar with Plain language off: percentage shown or button renamed. ';
    await p.evaluate(() => setPlain(true)); await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(150);
    /* What-if (D5): "What would it take?" ignores the typed p-values in the clinician view */
    for (const k of ['whatIfStart', 'whatIfH1']) if (!/p-values are ignored in What if/.test(got[k].tab) || /p-value 0\.0/.test(got[k].tab) || !/The most it could ever hold: 2\.5%/.test(got[k].tab)) sums += `What-if cards (${k}): ` + got[k].tab.replace(/\s+/g, ' ').slice(-300) + '. ';
    const caps = got.present.captions;
    if (caps.length !== 5 || !/^H3 succeeded/.test(caps[3]) || !/^Finished/.test(caps[4])) sums += 'presentation captions: ' + caps.map(x => x.slice(0, 40)).join(' | ') + '. ';
    /* What-if: while a share moves, every button reads "Wait…" and is disabled; then "If it succeeds" again */
    await p.click('#tabbtn-test'); await p.click('[data-action="mode-whatif"]'); await p.waitForTimeout(150);
    const firstId = await p.evaluate(() => G.nodes[0].id);
    await p.click(`[data-action="reject"][data-id="${firstId}"]`); await p.waitForTimeout(250);
    const during = await p.evaluate(() => [...document.querySelectorAll('#tab-test [data-action="reject"]')].map(x => x.textContent + (x.disabled ? '/off' : '/on')));
    for (let i = 0; i < 200 && await p.evaluate(() => animating); i++) await p.waitForTimeout(50);
    const after = await p.evaluate(() => [...document.querySelectorAll('#tab-test [data-action="reject"]')].map(x => x.textContent + (x.disabled ? '/off' : '/on')));
    if (!during.length || during.some(x => x !== 'Wait…/off')) sums += 'during the move: ' + during.join(', ') + '. ';
    if (!after.length || after.some(x => x !== 'If it succeeds/on')) sums += 'after the move: ' + after.join(', ') + '. ';
    await p.click('[data-action="mode-p"]'); await p.waitForTimeout(150);
    /* Run test shows "step k of 3" while it runs, and the line goes when it ends */
    await p.click('[data-action="run"]');
    const seen = new Set();
    for (let i = 0; i < 200 && await p.evaluate(() => animating || (T && T.running)); i++) { const t = await p.evaluate(() => { const e = document.querySelector('[data-progress="run"]'); return e ? e.textContent : ''; }); if (t) seen.add(t); await p.waitForTimeout(40); }
    if (![...seen].some(t => /step 2 of 3/.test(t)) || [...seen].some(t => !/^Running the test: step [123] of 3\.$/.test(t))) sums += 'progress lines: ' + [...seen].join(' | ') + '. ';
    if (await p.locator('[data-progress="run"]').count()) sums += 'progress line left after the run. ';
    const d = p.locator('#det-sums');
    if (!(await d.count())) sums += 'no "Show the sums" section';
    else if (await d.evaluate(x => x.open)) sums += '"Show the sums" is open by default';
    else { await p.click('[data-action="show-sums"]'); await p.waitForTimeout(400); if (!(await d.evaluate(x => x.open))) sums += 'the Show the sums button did not open it'; const t = await d.innerText(); if (!/Rejected H1: p = 0\.004 ≤ 1\/2 × 0\.025 = 0\.0125\./.test(t)) sums += 'sums text: ' + t.slice(0, 200); }
    /* the description tip shows while every description is empty, and goes once one is filled in */
    if (!(await p.locator('#tab-test [data-hint="desc"]').count())) sums += 'no description tip. ';
    await p.evaluate(() => { G.nodes[0].desc = 'dose 1, main outcome'; renderAll(); }); await p.waitForTimeout(100);
    if (await p.locator('#tab-test [data-hint="desc"]').count()) sums += 'description tip still shown with a description. ';
    await c.close();
    if (hits.length || sums) return `${hits.length} old word${hits.length === 1 ? '' : 's'} left${hits.length ? ': ' + hits.slice(0, 6).join('; ') : ''}${sums ? '. ' + sums : ''}`;
  });

  /* One switch (after 1.3.1): Plain language on shows what 1.3.0 showed with Advanced off; off, what Advanced on showed */
  const { captureViews, diffViews } = require('./view-capture');
  await step('Plain language on hides exactly what 1.3.0 hid with Advanced off: tabs, templates, menu, sections and buttons; off shows what Advanced on showed', async () => {
    const views = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'views-1.3.0.json'), 'utf8'));
    /* planned differences: Import opens the Matrix tab, so it is hidden with the tab in the clinician view (1.3.2);
       1.3.6: the side-by-side export of an entangled graph (Maurer and Bretz 2013, Fig. 2): the "Graphs side by side"
       button and its note show in both views, the tick box for the SVG, TikZ and beamer exports with Plain language off only;
       1.4.12: "Download a picture (PNG)" in the More menu, in both views (Niamh's choice, 18 November). With
       Plain language on it shares the menu line with the 1.3.2 Import difference, so that line is listed whole.
       1.4.18: the Title box at the top of the Graph tab, in both views (Niamh's choice, 24 November). The Export tab's
       title tick shows only once a title is typed, so it is not in these views. The File name box at the top of the
       Export tab, in both views (Niamh's choice, 24 November); for an entangled graph it shares the export line with
       the 1.3.6 difference, so those two lines are listed whole.
       1.4.19: "Steps side by side (PNG)" in the Export tab for an ordinary graph with the Bonferroni step-through, in both
       views, and its tick box for the SVG and TikZ exports with Plain language off only (Niamh's approval of the A1 plan,
       24 November). They share the export line with the 1.4.18 File name box, so those lines are listed whole.
       1.4.21: the Export tab's tick that draws rejected hypotheses in green (#greenRow, #greenToggle), with Plain language
       off only (Niamh's D5, 25 November); the clinician view always draws its claims in green. It shares the export lines
       with plain language off above, so those lines are listed whole. The Graph tab's "Show descriptions on the drawing"
       tick (#descRow, #descToggle) and the Shape buttons (#shapeRow, action:shape), in both views, on the line of the
       1.4.18 Title box. */
    const planned = ['menu: only with 1.3.0 Advanced off: importBtn; only with Plain language on: downloadMenuBtn',
      'menu: only with Plain language off: downloadMenuBtn',
      'entangledDesign.export: only with Plain language on: #fileName, #sbsNote, export:cite, export:sbs',
      'entangledDesign.export: only with Plain language off: #fileName, #greenRow, #greenToggle, #sbsNote, #sbsRow, #sbsToggle, export:cite, export:sbs',
      ...['design', 'stepStart'].flatMap(v => [`${v}.export: only with Plain language on: #fileName, export:cite, export:steps`, `${v}.export: only with Plain language off: #fileName, #greenRow, #greenToggle, #stepsRow, #stepsToggle, export:cite, export:steps`]),
      /* 1.8.0: the "Keep circles round" tick and its hint (#roundRow, #roundToggle, #roundHint), in both views, on the same
         line, so that line is listed whole */
      ...['design', 'stepStart', 'entangledDesign'].flatMap(v => [`${v}.graph: only with Plain language on: #descRow, #descToggle, #graph-title, #roundHint, #roundRow, #roundToggle, #shapeRow, action:shape`, `${v}.graph: only with Plain language off: #descRow, #descToggle, #graph-title, #roundHint, #roundRow, #roundToggle, #shapeRow, action:shape`]),
      /* 1.4.35: templates from the literature check of 4 December 2026, in picker order, in both views; Procedure B2
         (dmitrienkoB2) with Plain language off only. 1.4.38: the Export tab's "How to cite" button (export:cite), in both
         views (Niamh's approval of the citing plan, 9 December); it shares the export lines above, so they are listed whole. */
      'templates: only with Plain language on: xiBrockmannFig1, huqueAloshBhoreFig3, cavenderFig2, maherSuppFig1b',
      'templates: only with Plain language off: xiBrockmannFig1, huqueAloshBhoreFig3, cavenderFig2, maherSuppFig1b, dmitrienkoB2',
      /* 1.5.0: the Test tab's "Simultaneous confidence intervals" section, with Plain language off only (decision H of the
         stage 4 plan, approved by Niamh on 10 December): its settings, its boxes for each hypothesis (n5 to n8 here) and
         its button. An entangled graph gets the section with a message only. */
      ...['design', 'stepStart'].map(v => `${v}.test: only with Plain language off: ${[...[5, 6, 7, 8].map(i => `#ci-delta-n${i}`), '#ci-dir', '#ci-dist', ...[5, 6, 7, 8].map(i => `#ci-est-n${i}`), ...[5, 6, 7, 8].map(i => `#ci-se-n${i}`), '#ciInputs', 'action:ci-use-p', 'details#det-ci'].join(', ')}`),
      'entangledDesign.test: only with Plain language off: details#det-ci'];
    let out = '';
    for (const on of [true, false]) {
      const { c, p } = await freshPage();
      await p.evaluate(on => setPlain(on), on); await p.waitForTimeout(100);
      const got = await captureViews(p);
      if (on) {
        /* the sentences that pointed to "advanced features" now point to the switch */
        await p.evaluate(() => setTab('export')); await p.waitForTimeout(60);
        const ex = await p.locator('#tab-export').innerText();
        if (!/for the statistician\. Untick Plain language to see them\./.test(ex) || /advanced/i.test(ex)) out += 'Export note: ' + ex.slice(0, 160).replace(/\s+/g, ' ') + '. ';
        await p.evaluate(() => { G.test.type = 'simes'; setTab('test'); }); await p.waitForTimeout(60);
        const tx = await p.locator('#tab-test').innerText();
        if (!/Test: Weighted Simes\. Untick Plain language to change it\./.test(tx) || /advanced/i.test(tx)) out += 'Test line: ' + tx.slice(0, 160).replace(/\s+/g, ' ') + '. ';
        if (await p.locator('#tab-test #testType').count()) out += 'Test type section shown in the clinician view. ';
        await p.evaluate(() => { G.test.type = 'bonferroni'; renderAll(); });
      }
      await c.close();
      const want = on ? views.advancedOff : views.advancedOn;
      const d = diffViews(want, got, `1.3.0 Advanced ${on ? 'off' : 'on'}`, `Plain language ${on ? 'on' : 'off'}`).filter(l => !planned.includes(l));
      if (d.length) out += `Plain language ${on ? 'on' : 'off'}: ${d.slice(0, 5).join(' | ')}${d.length > 5 ? ` (+${d.length - 5})` : ''}. `;
    }
    if (out) return out;
  });
  await step('Ticking Plain language on the Matrix, Power or Optimise tab moves to the Graph tab: only its panel and tab button show (the 1.3.0 Advanced-off bug)', async () => {
    const { c, p } = await freshPage();
    let out = '';
    for (const t of ['matrix', 'power', 'optimise']) {
      await p.evaluate(() => setPlain(false)); await p.evaluate(t => setTab(t), t); await p.waitForTimeout(80);
      await p.click('#plainToggle'); await p.waitForTimeout(120);
      const r = await p.evaluate(() => ({ active: activeTab, shown: TABS.filter(x => !$('tab-' + x).hidden), selected: TABS.filter(x => $('tabbtn-' + x).getAttribute('aria-selected') === 'true'), ticked: $('plainToggle').checked, plain }));
      if (!r.plain || !r.ticked || r.active !== 'graph' || r.shown.join() !== 'graph' || r.selected.join() !== 'graph') out += `${t}: ${JSON.stringify(r)}. `;
    }
    await c.close();
    if (out) return out;
  });
  /* 1.4.1: the transition panel's hint lost "(advanced)", which pointed to the Advanced features switch removed in 1.3.2.
     No snapshot holds the Graph tab, so this check keeps the word from coming back. Two doses, two endpoints: the first
     transition as drawn, then with ε typed into its weight, with Plain language off and on. */
  await step('Transition panel (1.4.1): never says "advanced". With Plain language off the hint reads "A letter such as ε or γ makes it a variable."; once ε is typed, both views say "Variables are set in the Graph tab."; with Plain language on there is no letter hint', async () => {
    let out = '';
    for (const on of [false, true]) {
      const { c, p } = await freshPage();
      await p.evaluate(on => setPlain(on), on); await p.waitForTimeout(100);
      await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(150);
      await p.evaluate(() => setTab('graph'));
      await p.evaluate(() => setSel({ type: 'edge', key: gKey(G.edges[0].from, G.edges[0].to) })); await p.waitForTimeout(80);
      const drawn = await p.locator('#tab-graph').innerText();
      await p.fill('#edge-g', 'ε'); await p.press('#edge-g', 'Tab'); await p.waitForTimeout(150);
      const typed = await p.evaluate(() => G.edges[0].expr === 'ε' && sel && sel.type === 'edge');
      const withVar = await p.locator('#tab-graph').innerText();
      await c.close();
      const view = `Plain language ${on ? 'on' : 'off'}`;
      for (const [when, t] of [['as drawn', drawn], ['with ε', withVar]]) {
        const m = t.match(/.{0,50}advanc.{0,20}/is);
        if (m) out += `${view}, ${when}: "${m[0].replace(/\s+/g, ' ')}". `;
      }
      if (!typed) out += `${view}: typing ε did not make a variable on the selected transition. `;
      if (on ? /A letter such as/.test(drawn) : !/A letter such as ε or γ makes it a variable\./.test(drawn)) out += `${view}, as drawn: letter hint ${on ? 'shown' : 'missing or changed'}. `;
      if (!/= 0\.001 now\. Variables are set in the Graph tab\./.test(withVar)) out += `${view}, with ε: no "= 0.001 now. Variables are set in the Graph tab." `;
    }
    if (out) return out;
  });

  /* 1.4.3: the clinician view hides the Power tab. So with Plain language on, the Compare tab's opening line names only
     the Test tab, and the power note adds a pointer. Plain language off keeps the 1.4.2 last sentence and power note. The
     opening line's first sentences are the 1.4.3 voice edit, the same in both views, and the check reads the whole line.
     Neither snapshot holds the Compare text, so this check guards both sentences. Two doses, two endpoints against
     parallel gatekeeping (the same labels), read before B is chosen and with the power section open. In the clinician
     view the box is then unticked and ticked again on the Compare tab. */
  await step('Compare tab (1.4.3): the whole opening line reads as in 1.4.3; with Plain language off it ends on the Test and Power tabs and the power note reads as in 1.4.2; with it on the opening line names only the Test tab and the power note adds "Untick Plain language to see them."; "Power tab" never shows without that pointer; the text follows the box on the Compare tab', async () => {
    const OPEN_START = 'A is the graph on the canvas. Keep a copy of it, change it, and compare the two. You can also compare it with a template or a pasted graph. ';
    const OPEN_OFF = 'Tests and power use the settings from the Test and Power tabs for both graphs.';
    const OPEN_ON = 'Tests use the settings from the Test tab for both graphs.';
    const NOTE = 'with the settings of the Power tab: marginal powers, correlation, success rule and number of simulations.';
    const POINTER = ' Untick Plain language to see them.';
    const AFTER = ' The difference B − A is shown with its standard error.';
    const read = p => p.locator('#tab-compare').innerText();
    /* what each view must show; the empty string when it does */
    const judge = (on, where, t, withB) => {
      let s = '';
      if (on) {
        if (!t.includes(OPEN_START + OPEN_ON) || t.includes(OPEN_OFF)) s += `${where}: opening line not the clinician one. `;
        if (withB && !t.includes(NOTE + POINTER + AFTER)) s += `${where}: power note without "Untick Plain language to see them." `;
        for (const line of t.split('\n')) if (/Power tab/.test(line) && !/Untick Plain language/.test(line)) s += `${where}: "Power tab" without the pointer in "${line.slice(0, 80)}". `;
      } else {
        if (!t.includes(OPEN_START + OPEN_OFF)) s += `${where}: opening line changed. `;
        if (withB && !t.includes(NOTE + AFTER)) s += `${where}: power note changed. `;
        if (/Untick Plain language/.test(t)) s += `${where}: shows "Untick Plain language". `;
      }
      return s;
    };
    let out = '';
    for (const on of [false, true]) {
      const { c, p } = await freshPage();
      const view = `Plain language ${on ? 'on' : 'off'}`;
      await p.evaluate(on => setPlain(on), on); await p.waitForTimeout(100);
      await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(150);
      await p.click('#tabbtn-compare'); await p.waitForTimeout(100);
      out += judge(on, `${view}, before B`, await read(p), false);
      await p.selectOption('#cmpWith', 'tpl:parallel'); await p.waitForTimeout(200);
      const d = p.locator('#det-cmp-power');
      if (!(await d.count())) out += `${view}: no power section with B chosen. `;
      else {
        if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p.waitForTimeout(80); }
        out += judge(on, `${view}, with B`, await read(p), true);
        if (on) {
          await p.uncheck('#plainToggle'); await p.waitForTimeout(150);
          if ((await p.evaluate(() => activeTab)) !== 'compare') out += 'Unticking the box left the Compare tab. ';
          out += judge(false, 'Unticked on the Compare tab', await read(p), true);
          await p.check('#plainToggle'); await p.waitForTimeout(150);
          out += judge(true, 'Ticked again on the Compare tab', await read(p), true);
        }
      }
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4: touch screens and phones. A fresh page at a given size, with options such as hasTouch. */
  const page144 = async (opts) => {
    const c = await b.newContext(Object.assign({ viewport: { width: 1400, height: 900 } }, opts)); c.setDefaultTimeout(8000);
    const p = await c.newPage();
    p.on('pageerror', e => errors.push('1.4.4 pageerror: ' + e.message));
    await p.goto(FILE); await p.waitForTimeout(700);
    return { c, p };
  };

  /* 1.4.4 fix 1: presentation mode on a phone. Up to 1.4.3 the caption shared one row with the four buttons, got about
     20 px of width at 390 px, and the bar grew taller than the drawing and hid every hypothesis. Example graph, both
     views, every step to the end and after Reset. On a desktop the view and the bar are as in 1.4.3. */
  await step('Presentation mode on a phone (1.4.4): the bar covers no hypothesis and stays on screen at every step, the caption has a row of its own below 640 px, and the desktop view is as in 1.4.3', async () => {
    let out = '';
    const states = async (p) => {
      const snap = () => p.evaluate(() => {
        const bar = $('presentBar').getBoundingClientRect(), cap = $('presentCaption').getBoundingClientRect();
        const nodes = [...document.querySelectorAll('#canvas [data-node] .node-body')].map(e => e.getBoundingClientRect());
        const covered = nodes.filter(n => Math.min(n.bottom, bar.bottom) - Math.max(n.top, bar.top) > 0 && Math.min(n.right, bar.right) - Math.max(n.left, bar.left) > 0).length;
        return { covered, barTop: bar.top, barBottom: bar.bottom, barH: bar.height, capW: cap.width, capTop: cap.top - bar.top, vh: innerHeight, k: view.k, cx: view.cx, cy: view.cy, caption: $('presentCaption').textContent.slice(0, 40) };
      });
      const got = [await snap()];
      for (let i = 0; i < 10; i++) {
        await p.waitForFunction(() => !animating, null, { timeout: 8000 });
        const more = await p.evaluate(() => { const nb = document.querySelector('[data-action="pres-next"]'); if (nb.disabled) return false; nb.click(); return true; });
        if (!more) break;
        await p.waitForTimeout(150); await p.waitForFunction(() => !animating, null, { timeout: 8000 }); await p.waitForTimeout(150);
        got.push(await snap());
      }
      await p.evaluate(() => document.querySelector('[data-action="pres-reset"]').click()); await p.waitForTimeout(500); got.push(await snap());
      return got;
    };
    for (const [w, h, minCap] of [[390, 664, 300], [320, 568, 250], [750, 342, 0]]) {
      for (const on of [false, true]) {
        const { c, p } = await page144({ viewport: { width: w, height: h } });
        if (on) { await p.evaluate(() => setPlain(true)); await p.waitForTimeout(100); }
        await p.evaluate(() => enterPresent()); await p.waitForTimeout(400);
        const got = await states(p);
        await c.close();
        got.forEach((s, i) => {
          const at = `${w} x ${h}, Plain language ${on ? 'on' : 'off'}, state ${i} ("${s.caption}")`;
          if (s.covered) out += `${at}: the bar covers ${s.covered} hypotheses. `;
          if (s.barTop < -0.5 || s.barBottom > s.vh + 0.5) out += `${at}: the bar runs off the screen (${Math.round(s.barTop)} to ${Math.round(s.barBottom)} of ${s.vh}). `;
          if (s.capTop < -0.5) out += `${at}: the caption starts above the bar. `;
          if (s.capW < minCap) out += `${at}: the caption is ${Math.round(s.capW)} px wide. `;
        });
        if (got.length < 6 || !/^(Stopped|Finished)/.test(got[got.length - 2].caption)) out += `${w} x ${h}, Plain language ${on ? 'on' : 'off'}: did not reach the end (${got.length - 2} steps, last caption "${got[got.length - 2].caption}"). `;
      }
    }
    { /* a caption that grows after the fit: the graph is fitted again, so the taller bar still covers no hypothesis */
      const { c, p } = await page144({ viewport: { width: 390, height: 664 } });
      await p.evaluate(() => enterPresent()); await p.waitForTimeout(400);
      await p.evaluate(() => { $('presentCaption').textContent = 'A much longer caption than usual. '.repeat(12); }); await p.waitForTimeout(400);
      const r = await p.evaluate(() => { const bar = $('presentBar').getBoundingClientRect(); const nodes = [...document.querySelectorAll('#canvas [data-node] .node-body')].map(e => e.getBoundingClientRect()); return { barH: Math.round(bar.height), covered: nodes.filter(n => Math.min(n.bottom, bar.bottom) - Math.max(n.top, bar.top) > 0 && Math.min(n.right, bar.right) - Math.max(n.left, bar.left) > 0).length }; });
      if (r.covered) out += `390 x 664, a longer caption (bar ${r.barH} px): the bar covers ${r.covered} hypotheses, so the graph was not fitted again. `;
      await c.close();
    }
    /* the desktop and a tablet in landscape keep the 1.4.3 view: k = 1.35, centre (140, 102.5), a one-row bar */
    for (const [w, h] of [[1400, 900], [1024, 768]]) {
      const { c, p } = await page144({ viewport: { width: w, height: h } });
      await p.evaluate(() => enterPresent()); await p.waitForTimeout(400);
      const got = await states(p);
      await c.close();
      got.forEach((s, i) => {
        if (Math.abs(s.k - 1.35) > 1e-9 || Math.abs(s.cx - 140) > 1e-9 || Math.abs(s.cy - 102.5) > 1e-9 || s.barH > 66.5 || s.covered) out += `${w} x ${h}, state ${i}: k ${s.k}, centre (${s.cx}, ${s.cy}), bar ${s.barH} px, ${s.covered} covered; 1.4.3 had k 1.35, (140, 102.5), at most 66 px. `;
      });
    }
    if (out) return out;
  });

  /* 1.4.4 fix 2: finger taps. Real touch events through Chromium's DevTools protocol, so the page gets pointer events
     with pointerType "touch". Up to 1.4.3 a wobble of 4 px made a tap a drag, and the taps of a double-tap had to land
     within 9 px. A mouse keeps both limits. */
  await step('Finger taps (1.4.4): a tap that wobbles 6 px claims H1 in Test mode and leaves it in place; two taps 20 px apart add a hypothesis, 60 px apart do not; an 8 px wobble on empty space leaves the view alone; a 20 px drag still moves; a mouse keeps 4 px and 9 px', async () => {
    let out = '';
    const touch = async (cdp, pts) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
      for (const q of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: q[0], y: q[1] }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const empty = p => p.evaluate(() => { const r = svg.getBoundingClientRect(); for (let y = r.bottom - 40; y > r.top + 120; y -= 15) for (let x = r.left + 30; x < r.right - 30; x += 15) { const e = document.elementFromPoint(x, y); if (e === svg || e === $('gridRect')) return [x, y]; } return null; });
    const centre = (p, i) => p.evaluate(i => { const r = document.querySelector(`#canvas [data-node="${G.nodes[i].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
    const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
    { /* Test mode: a tap with a 6 px wobble claims H1 (p = 0.004) */
      const { c, p } = await page144(phone); const cdp = await c.newCDPSession(p);
      await p.evaluate(() => setMode('test')); await p.waitForTimeout(500);
      const [x, y] = await centre(p, 0), at = await p.evaluate(() => [G.nodes[0].x, G.nodes[0].y]);
      await touch(cdp, [[x, y], [x + 3, y + 2], [x + 6, y + 1]]);
      await p.waitForFunction(() => !animating, null, { timeout: 8000 }); await p.waitForTimeout(100);
      const r = await p.evaluate(at => ({ claimed: T.rejected.has(G.nodes[0].id), moved: G.nodes[0].x !== at[0] || G.nodes[0].y !== at[1] }), at);
      if (!r.claimed || r.moved) out += `Test mode, a tap on H1 with a 6 px wobble: ${r.claimed ? 'claimed' : 'not claimed'}, ${r.moved ? 'moved' : 'not moved'}. `;
      await c.close();
    }
    for (const [gap, want] of [[20, 1], [60, 0]]) { /* double-tap on empty space */
      const { c, p } = await page144(phone); const cdp = await c.newCDPSession(p);
      const [x, y] = await empty(p), n0 = await p.evaluate(() => G.nodes.length);
      await touch(cdp, [[x, y]]); await p.waitForTimeout(120); await touch(cdp, [[x + gap, y]]); await p.waitForTimeout(250);
      const added = await p.evaluate(n0 => G.nodes.length - n0, n0);
      if (added !== want) out += `Two taps ${gap} px apart on empty space added ${added} hypotheses, not ${want}. `;
      await c.close();
    }
    { /* an 8 px wobble on empty space: no pan, the refit stays on */
      const { c, p } = await page144(phone); const cdp = await c.newCDPSession(p);
      const [x, y] = await empty(p), v0 = await p.evaluate(() => JSON.stringify(view));
      await touch(cdp, [[x, y], [x + 4, y + 3], [x + 8, y]]); await p.waitForTimeout(200);
      const r = await p.evaluate(v0 => ({ same: JSON.stringify(view) === v0, autoFit }), v0);
      if (!r.same || !r.autoFit) out += `A tap on empty space with an 8 px wobble ${r.same ? '' : 'moved the view'}${!r.same && !r.autoFit ? ' and ' : ''}${r.autoFit ? '' : 'switched off the refit'}. `;
      await c.close();
    }
    { /* a 20 px finger drag still moves H1 in Design mode */
      const { c, p } = await page144(phone); const cdp = await c.newCDPSession(p);
      const [x, y] = await centre(p, 0), at = await p.evaluate(() => [G.nodes[0].x, G.nodes[0].y]);
      await touch(cdp, [[x, y], [x + 10, y], [x + 20, y]]); await p.waitForTimeout(200);
      if (!(await p.evaluate(at => G.nodes[0].x !== at[0], at))) out += 'A 20 px finger drag did not move H1. ';
      await c.close();
    }
    { /* a mouse: 5 px still moves H1; two clicks 12 px apart are two clicks; a double-click adds a hypothesis */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      const [x, y] = await centre(p, 0), at = await p.evaluate(() => [G.nodes[0].x, G.nodes[0].y]);
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 5, y, { steps: 2 }); await p.mouse.up(); await p.waitForTimeout(150);
      if (!(await p.evaluate(at => G.nodes[0].x !== at[0], at))) out += 'Mouse: a 5 px drag did not move H1. ';
      const [ex, ey] = await empty(p), n0 = await p.evaluate(() => G.nodes.length);
      await p.mouse.click(ex, ey); await p.waitForTimeout(80); await p.mouse.click(ex + 12, ey); await p.waitForTimeout(250);
      if (await p.evaluate(n0 => G.nodes.length !== n0, n0)) out += 'Mouse: two clicks 12 px apart added a hypothesis. ';
      await p.waitForTimeout(500); await p.mouse.dblclick(ex, ey); await p.waitForTimeout(250);
      if (await p.evaluate(n0 => G.nodes.length !== n0 + 1, n0)) out += 'Mouse: a double-click did not add a hypothesis. ';
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 3: the More menu on a phone. Up to 1.4.3 the flipped menu ran off the left edge, so its Plain language box
     could not be reached; at 390 x 664 About sat 2 px from the bottom edge and Clear graph below it; at 320 x 568 all
     three buttons were below the screen. The menu now stays on screen and scrolls inside. */
  await step('More menu on a phone (1.4.4): the menu stays on screen on all four sides, its Plain language box can be tapped, every button can be scrolled into view inside it, a tap on About opens it, and Clear graph shows its question on screen; on a desktop the menu has no scroll bar and no inline position', async () => {
    let out = '';
    for (const [w, h] of [[390, 664], [320, 568]]) {
      for (const on of [false, true]) {
        const at = `${w} x ${h}, Plain language ${on ? 'on' : 'off'}`;
        const { c, p } = await page144({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
        if (on) { await p.evaluate(() => setPlain(true)); await p.waitForTimeout(100); }
        await p.tap('#moreMenu > summary'); await p.waitForTimeout(200);
        const r = await p.evaluate(() => {
          const pop = document.querySelector('#moreMenu .menu-pop'), pr = pop.getBoundingClientRect(), vh = innerHeight;
          const box = $('plainMenuToggle').getBoundingClientRect(), boxHit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          const btns = ['selftestBtn', 'aboutBtn', 'clearBtn'].map(id => {
            const el = $(id); el.scrollIntoView({ block: 'nearest' });
            const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return { id, ok: b.top >= pop.getBoundingClientRect().top - 0.5 && b.bottom <= vh - 6 && (hit === el || el.contains(hit)) };
          });
          return { open: $('moreMenu').open, popBottom: pr.bottom, popLeft: pr.left, popRight: pr.right, vw: innerWidth, vh, btns, plainBox: boxHit === $('plainMenuToggle') };
        });
        if (!r.open) out += `${at}: the menu did not open. `;
        if (r.popBottom > r.vh + 0.5) out += `${at}: the menu runs ${Math.round(r.popBottom - r.vh)} px below the screen. `;
        if (r.popLeft < -0.5 || r.popRight > r.vw + 0.5) out += `${at}: the menu runs off the side (${Math.round(r.popLeft)} to ${Math.round(r.popRight)} of ${r.vw}). `;
        if (!r.plainBox) out += `${at}: the menu's Plain language box cannot be tapped. `;
        r.btns.filter(x => !x.ok).forEach(x => { out += `${at}: ${x.id} cannot be brought into view. `; });
        await p.tap('#aboutBtn'); await p.waitForTimeout(250);
        if (!(await p.evaluate(() => !$('modal').hidden && /About/.test($('modalTitle').textContent)))) out += `${at}: a tap on About did not open it. `;
        await p.evaluate(() => closeModal()); await p.waitForTimeout(100);
        await p.tap('#moreMenu > summary'); await p.waitForTimeout(200);
        await p.evaluate(() => $('clearBtn').scrollIntoView({ block: 'nearest' }));
        await p.tap('#clearBtn'); await p.waitForTimeout(200);
        const q = await p.evaluate(() => { const b = $('clearYes').getBoundingClientRect(); return !$('clearConfirm').hidden && b.top >= 0 && b.bottom <= innerHeight - 6; });
        if (!q) out += `${at}: Clear graph's question is not on screen. `;
        await c.close();
      }
    }
    { /* a phone turned with the menu open: the menu is placed again and stays on the screen */
      const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
      await p.tap('#moreMenu > summary'); await p.waitForTimeout(200);
      await p.setViewportSize({ width: 664, height: 390 }); await p.waitForTimeout(400);
      const r = await p.evaluate(() => { const pr = document.querySelector('#moreMenu .menu-pop').getBoundingClientRect(); return { open: $('moreMenu').open, bottom: pr.bottom, left: pr.left, right: pr.right, vw: innerWidth, vh: innerHeight }; });
      if (r.open && (r.bottom > r.vh + 0.5 || r.left < -0.5 || r.right > r.vw + 0.5)) out += `Phone turned with the menu open: the menu runs off the screen (${Math.round(r.left)}-${Math.round(r.right)} of ${r.vw}, bottom ${Math.round(r.bottom)} of ${r.vh}). `;
      await c.close();
    }
    /* a desktop with a mouse, including short windows: no inline style, no scroll bar inside the menu, flipped as in 1.4.3 */
    for (const [w, h, on, clear] of [[1400, 900, false, false], [1400, 900, true, false], [1366, 638, false, true], [1400, 500, false, false], [1400, 500, true, true]]) {
      const { c, p } = await page144({ viewport: { width: w, height: h } });
      if (on) { await p.evaluate(() => setPlain(true)); await p.waitForTimeout(100); }
      await p.click('#moreMenu > summary'); await p.waitForTimeout(200);
      if (clear) { await p.click('#clearBtn'); await p.waitForTimeout(150); }
      const r = await p.evaluate(() => { const pop = document.querySelector('#moreMenu .menu-pop'); return { style: pop.getAttribute('style') || '', scroll: pop.scrollHeight > pop.clientHeight + 1, flip: pop.classList.contains('flip') }; });
      if (r.style || r.scroll || !r.flip) out += `${w} x ${h}, Plain language ${on ? 'on' : 'off'}${clear ? ', Clear graph pressed' : ''}: the menu has ${r.style ? 'the inline style "' + r.style + '"' : ''}${r.scroll ? ' a scroll bar' : ''}${r.flip ? '' : ' lost its flip'}. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 4: refit when the layout switches. Up to 1.4.3, after one wheel step the zoom was kept when the window
     went from 1400 to 850 px wide, and the hint box covered 2 items while 3 sat outside the drawing (release check 29).
     Within one layout a zoomed view is still kept. */
  await step('Layout switch (1.4.4): after a zoom, going from the wide layout to the narrow one (and back, and a tablet turned) refits the graph clear of the hint box and inside the drawing; within one layout the zoom is kept', async () => {
    let out = '';
    const look = p => p.evaluate(() => {
      const h = $('hintChip'), hr = h && !h.hidden ? h.getBoundingClientRect() : null, s = svg.getBoundingClientRect();
      const items = [...document.querySelectorAll('#canvas [data-node] .node-body, #canvas .elabel rect')].map(e => e.getBoundingClientRect());
      const under = hr ? items.filter(n => Math.min(n.bottom, hr.bottom) - Math.max(n.top, hr.top) > 0 && Math.min(n.right, hr.right) - Math.max(n.left, hr.left) > 0).length : 0;
      const outside = items.filter(n => n.left < s.left || n.right > s.right || n.top < s.top || n.bottom > s.bottom).length;
      return { under, outside, k: view.k, autoFit };
    });
    const wheel = async p => { const r = await p.evaluate(() => { const b = svg.getBoundingClientRect(); return [b.left + b.width / 2, b.bottom - 30]; }); await p.mouse.move(r[0], r[1]); await p.mouse.wheel(0, -100); await p.waitForTimeout(200); };
    { /* wide to narrow after a zoom */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      await wheel(p);
      await p.setViewportSize({ width: 850, height: 900 }); await p.waitForTimeout(500);
      const r = await look(p);
      if (r.under || r.outside || !r.autoFit) out += `1400 to 850 after a wheel step: ${r.under} under the hint, ${r.outside} outside the drawing, refit ${r.autoFit ? 'on' : 'off'}. `;
      await wheel(p); /* narrow to wide after a zoom */
      await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(500);
      const r2 = await look(p);
      if (r2.under || r2.outside || !r2.autoFit) out += `850 to 1400 after a wheel step: ${r2.under} under the hint, ${r2.outside} outside the drawing, refit ${r2.autoFit ? 'on' : 'off'}. `;
      await c.close();
    }
    { /* within the wide layout the zoom is kept */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      await wheel(p);
      const k0 = await p.evaluate(() => view.k);
      await p.setViewportSize({ width: 1200, height: 900 }); await p.waitForTimeout(500);
      const r = await look(p);
      if (Math.abs(r.k - k0) > 1e-9 || r.autoFit) out += `1400 to 1200 after a wheel step: zoom ${k0} became ${r.k}, refit ${r.autoFit ? 'on' : 'off'} (should be kept). `;
      await c.close();
    }
    { /* a tablet turned from landscape to portrait after a zoom with the + button */
      const { c, p } = await page144({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
      await p.tap('#zoomIn'); await p.waitForTimeout(200);
      await p.setViewportSize({ width: 768, height: 1024 }); await p.waitForTimeout(500);
      const r = await look(p);
      if (r.under || r.outside || !r.autoFit) out += `Tablet turned 1024 to 768 after a zoom: ${r.under} under the hint, ${r.outside} outside the drawing, refit ${r.autoFit ? 'on' : 'off'}. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 5: the Compare box. Up to 1.4.3 it was as wide as its longest entry, an entangled template name of 111
     characters (797 px in Chromium), so the Compare tab scrolled sideways on a desktop, a tablet and a phone. */
  await step('Compare box (1.4.4): the "Compare A with (B)" box ends inside the side panel and the Compare tab does not scroll sideways, before and after the longest entry is chosen as B, at 1400 x 900, 1024 x 768 and 390 x 664', async () => {
    let out = '';
    for (const [w, h] of [[1400, 900], [1024, 768], [390, 664]]) {
      const { c, p } = await page144({ viewport: { width: w, height: h } });
      await p.evaluate(() => setTab('compare')); await p.waitForTimeout(250);
      const look = () => p.evaluate(() => { const box = $('cmpWith').getBoundingClientRect(), panel = document.querySelector('.panel').getBoundingClientRect(), tp = $('tab-compare'); return { over: Math.round(box.right - panel.right), side: tp.scrollWidth - tp.clientWidth }; });
      const before = await look();
      const long = await p.evaluate(() => [...$('cmpWith').options].sort((a, b) => b.text.length - a.text.length)[0].value);
      await p.selectOption('#cmpWith', long); await p.waitForTimeout(600);
      const after = await look(), chosen = await p.evaluate(v => CMP.with === v, long);
      for (const [when, r] of [['before choosing', before], ['with the longest entry chosen', after]]) {
        if (r.over > 0) out += `${w} x ${h}, ${when}: the box runs ${r.over} px past the panel. `;
        if (r.side > 1) out += `${w} x ${h}, ${when}: the Compare tab scrolls ${r.side} px sideways. `;
      }
      if (!chosen) out += `${w} x ${h}: the longest entry could not be chosen as B. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 6: downloads. Up to 1.4.3 the file's address was dropped after 5 seconds, though Safari on an iPhone reads
     it only after the person taps Download, and a failed download said nothing. */
  await step('Downloads (1.4.4): the file stays readable after 6 seconds; on a touch screen a note says where it went and what to do if nothing was saved; a failed download says so; a desktop download shows no note', async () => {
    let out = '';
    const watch = p => p.evaluate(() => { const make = URL.createObjectURL.bind(URL); window.__lastBlobUrl = ''; URL.createObjectURL = b => (window.__lastBlobUrl = make(b)); });
    const note = p => p.evaluate(() => { const n = document.querySelector('#exportOut .dl-note'); return n ? n.textContent : ''; });
    { /* touch: the JSON file and the PNG picture */
      const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, acceptDownloads: true });
      await watch(p);
      await p.evaluate(() => { setTab('export'); showExport('json'); }); await p.waitForTimeout(250);
      const got = p.waitForEvent('download', { timeout: 5000 }).then(d => d.suggestedFilename(), () => '');
      await p.tap('#exportOut [data-action="download"]');
      if ((await got) !== 'multiplicity-graph.json') out += 'Touch: no download of multiplicity-graph.json. ';
      const t = await note(p);
      if (!/goes to Downloads \(on an iPhone or iPad, in the Files app\)\. If nothing was saved, use Copy instead\./.test(t)) out += `Touch, JSON: the note reads "${t}". `;
      await p.waitForTimeout(6000);
      if (!(await p.evaluate(async () => { try { return (await fetch(window.__lastBlobUrl)).ok; } catch (e) { return false; } }))) out += 'The file could not be read 6 seconds after Download (the address was dropped). ';
      await p.evaluate(() => showExport('png')); await p.waitForTimeout(600);
      const got2 = p.waitForEvent('download', { timeout: 5000 }).then(d => d.suggestedFilename(), () => '');
      await p.tap('#exportOut [data-action="download-png"]');
      if ((await got2) !== 'multiplicity-graph.png') out += 'Touch: no download of multiplicity-graph.png. ';
      const t2 = await note(p);
      if (!/If nothing was saved, touch and hold the picture to save it\./.test(t2)) out += `Touch, PNG: the note reads "${t2}". `;
      await c.close();
    }
    { /* desktop: no note; a failed download says so */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
      await p.evaluate(() => { setTab('export'); showExport('json'); }); await p.waitForTimeout(250);
      const got = p.waitForEvent('download', { timeout: 5000 }).then(d => d.suggestedFilename(), () => '');
      await p.click('#exportOut [data-action="download"]');
      if ((await got) !== 'multiplicity-graph.json') out += 'Desktop: no download of multiplicity-graph.json. ';
      const t = await note(p);
      if (t) out += `Desktop: a note shows after Download ("${t}"). `;
      await p.evaluate(() => { URL.createObjectURL = () => { throw new Error('blocked'); }; });
      await p.click('#exportOut [data-action="download"]'); await p.waitForTimeout(150);
      const t2 = await note(p);
      if (t2 !== 'The file could not be saved here. Use Copy instead.') out += `Desktop, failed download: the note reads "${t2}". `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 7: touch words and hover styles. On a touch screen the hint, the Graph tab's "How to edit", the Test tab's
     What-if line, the Help dialog, the presentation caption and the drawing's screen-reader label say tap, double-tap and
     touch and hold; every hover style sits inside @media (hover: hover), which a touch screen does not match. With a
     mouse the words are as in 1.4.3 and the hover styles apply. */
  await step('Touch words and hover (1.4.4): on a touch screen the help says "tap" and "double-tap", never "click", hypothesis labels are left alone, and no hover style applies; with a mouse the words are as in 1.4.3 and the hover styles apply', async () => {
    let out = '';
    const texts = async p => {
      const t = {};
      t.hint = await p.evaluate(() => $('hintText').textContent);
      await p.evaluate(() => setSel({ type: 'node', id: G.nodes[0].id })); await p.waitForTimeout(80);
      t.hintNode = await p.evaluate(() => $('hintText').textContent);
      await p.evaluate(() => setSel(null));
      t.howto = await p.evaluate(() => { const d = $('det-howto'); return d ? d.textContent : ''; });
      t.aria = await p.evaluate(() => svg.getAttribute('aria-label'));
      await p.evaluate(() => $('helpBtn').click()); await p.waitForTimeout(150);
      t.help = await p.evaluate(() => $('modal').textContent); await p.evaluate(() => closeModal());
      await p.evaluate(() => { setWhatIf(true); setTab('test'); }); await p.waitForTimeout(200);
      t.whatif = await p.evaluate(() => $('tab-test').textContent.match(/(Click|Tap) any [^.]*\./) ? $('tab-test').textContent.match(/(Click|Tap) any [^.]*\./)[0] : '');
      t.whatifHint = await p.evaluate(() => $('hintText').textContent);
      await p.evaluate(() => { setWhatIf(false); setMode('design'); enterPresent(); }); await p.waitForTimeout(300);
      t.caption = await p.evaluate(() => $('presentCaption').textContent);
      await p.evaluate(() => exitPresent());
      return t;
    };
    const starter = async (p, want, who) => {
      await p.evaluate(() => { setMode('design'); G = { nodes: [], edges: [], diag: {}, alpha: G.alpha, sided: G.sided, note: '', test: defaultTest() }; sel = null; afterChange(); }); await p.waitForTimeout(200);
      const st = await p.evaluate(() => $('starter').hidden ? '(hidden)' : document.querySelector('#starter .starter-box > p.muted').textContent);
      return want.test(st) ? '' : `${who}, starter box: "${st}". `;
    };
    const hoverRules = p => p.evaluate(() => {
      const bad = [], all = [];
      const walk = (rules, media) => { for (const r of rules) { if (r.cssRules && r.conditionText !== undefined) walk(r.cssRules, r.conditionText); else if (r.selectorText && /:hover/.test(r.selectorText)) { all.push(r.selectorText); if (media !== '(hover: hover)') bad.push(r.selectorText); } } };
      for (const s of document.styleSheets) { try { walk(s.cssRules, ''); } catch (e) { /* ignore */ } }
      return { bad, n: all.length, hover: matchMedia('(hover: hover)').matches };
    });
    { /* touch */
      const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
      const t = await texts(p);
      for (const [k, v] of Object.entries(t)) if (/click/i.test(v)) out += `Touch, ${k}: "${(v.match(/.{0,40}click.{0,20}/i) || [''])[0]}". `;
      if (!/^Double-tap empty space to add a hypothesis;/.test(t.hint)) out += `Touch, hint: "${t.hint.slice(0, 60)}". `;
      if (!/\(or tap the dot, then the target\)\. Double-tap to rename/.test(t.hintNode)) out += `Touch, hint with H1 selected: "${t.hintNode.slice(0, 120)}". `;
      if (!/double-tap empty space, or use \+ Hypothesis/.test(t.howto)) out += 'Touch: "How to edit" lacks "double-tap empty space". ';
      if (!/double-tap empty space to add a hypothesis/.test(t.help) || !/one-tap fix/.test(t.help)) out += 'Touch: the Help dialog lacks its tap words. ';
      if (!/^Tap any hypothesis on the canvas/.test(t.whatif)) out += `Touch, What if line: "${t.whatif}". `;
      if (!/press Next, or tap one\.$/.test(t.caption)) out += `Touch, presentation caption: "${t.caption}". `;
      if (t.aria !== 'Graph drawing area. Double-tap to add a hypothesis.') out += `Touch, drawing label: "${t.aria}". `;
      const h = await hoverRules(p);
      if (h.hover) out += 'Touch: (hover: hover) matches. ';
      if (h.bad.length || h.n < 12) out += `Hover rules outside (hover: hover): ${h.bad.join(', ') || 'none'}; ${h.n} hover rules found. `;
      /* a hypothesis label is never changed, and the starter box on an empty canvas says double-tap */
      await p.evaluate(() => { setMode('design'); G.nodes[0].label = 'click rate'; renderAll(); startLinking(G.nodes[0].id); }); await p.waitForTimeout(100);
      const link = await p.evaluate(() => $('hintText').textContent);
      if (link !== 'Tap the hypothesis that click rate should pass weight to. Press Esc to cancel.') out += `Touch, linking hint: "${link}". `;
      await p.evaluate(() => { linking = null; overlay.innerHTML = ''; enterPresent(); }); await p.waitForTimeout(300);
      const cap = await p.evaluate(() => $('presentCaption').textContent);
      if (!/click rate and H2 can be rejected now: press Next, or tap one\.$/.test(cap)) out += `Touch, caption with a label: "${cap}". `;
      await p.evaluate(() => exitPresent()); await p.waitForTimeout(100);
      out += await starter(p, /or double-tap anywhere on the canvas/, 'Touch');
      await c.close();
    }
    { /* mouse: the 1.4.3 words */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      const t = await texts(p);
      if (t.hint !== 'Double-click empty space to add a hypothesis; drag the blue dot to connect two. Press Test to see what gets rejected.') out += `Mouse, hint: "${t.hint}". `;
      if (!/\(or click the dot, then the target\)\. Double-click to rename/.test(t.hintNode)) out += 'Mouse: the hint with H1 selected changed. ';
      if (!/double-click empty space, or use \+ Hypothesis/.test(t.howto) || !/one-click fix/.test(t.help)) out += 'Mouse: "How to edit" or Help changed. ';
      if (!/^Click any hypothesis on the canvas/.test(t.whatif) || !/press Next, or click one\.$/.test(t.caption)) out += 'Mouse: the What if line or the caption changed. ';
      if (t.aria !== 'Graph drawing area. Double-click to add a hypothesis.') out += `Mouse, drawing label: "${t.aria}". `;
      if (!(await hoverRules(p)).hover) out += 'Mouse: (hover: hover) does not match. ';
      out += await starter(p, /or double-click anywhere on the canvas/, 'Mouse');
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.4 fix 8: the page no longer asks to run under an iPhone's notch and home bar (viewport-fit=cover), so Safari keeps
     it inside the safe area. Nothing in the CSS uses the safe-area insets, which a page with cover would need. */
  await step('Safe area (1.4.4): the viewport tag is "width=device-width, initial-scale=1" with no viewport-fit, and no CSS relies on the safe-area insets', async () => {
    const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    const r = await p.evaluate(() => ({ vp: (document.querySelector('meta[name="viewport"]') || {}).content || '', css: [...document.querySelectorAll('style')].some(s => /safe-area-inset/.test(s.textContent)) }));
    await c.close();
    let out = '';
    if (r.vp !== 'width=device-width, initial-scale=1') out += `The viewport tag reads "${r.vp}". `;
    if (r.css) out += 'The CSS uses safe-area insets, which only work with viewport-fit=cover. ';
    if (out) return out;
  });

  /* 1.4.5: presentation mode refits when the phone turns, even after a drag. In 1.4.4 a drag on empty drawing switched
     the refit off, and presentation mode has no Fit button, so on a real iPhone a drag sideways left the graph at its
     sideways size once the phone was turned upright. A resize that does not turn the screen keeps a moved view, and so
     does design mode, as in 1.4.4. */
  await step('Presentation mode, phone turned (1.4.5): after a drag the graph refits when the screen turns either way and the bar covers no hypothesis; a moved view is still kept on a resize that does not turn the screen, and in design mode', async () => {
    let out = '';
    const UP = { width: 390, height: 664 }, SIDE = { width: 750, height: 342 };
    const state = p => p.evaluate(() => {
      const bar = $('presentBar').getBoundingClientRect();
      const nodes = [...document.querySelectorAll('#canvas [data-node] .node-body')].map(e => e.getBoundingClientRect());
      const covered = presenting ? nodes.filter(n => Math.min(n.bottom, bar.bottom) - Math.max(n.top, bar.top) > 0 && Math.min(n.right, bar.right) - Math.max(n.left, bar.left) > 0).length : 0;
      return { k: view.k, cx: view.cx, cy: view.cy, autoFit, covered };
    });
    const drag = async p => { /* a drag on empty drawing near its top left corner */
      const s = await p.$eval('#canvas', e => { const r = e.getBoundingClientRect(); return { x: r.left + 30, y: r.top + 30 }; });
      await p.mouse.move(s.x, s.y); await p.mouse.down(); await p.mouse.move(s.x + 12, s.y + 30, { steps: 6 }); await p.mouse.up();
      await p.waitForTimeout(200);
      return (await state(p)).autoFit === false;
    };
    const present = async p => { await p.click('#presentBtn'); await p.waitForTimeout(400); };
    const fitted = async vp => { const { c, p } = await page144({ viewport: vp }); await present(p); const s = await state(p); await c.close(); return s; };
    const near = (a, b) => Math.abs(a.k - b.k) < 0.005 && Math.abs(a.cx - b.cx) < 1 && Math.abs(a.cy - b.cy) < 1;
    const fit = { up: await fitted(UP), side: await fitted(SIDE) };
    for (const [from, to, want, name] of [[SIDE, UP, fit.up, 'Sideways to upright'], [UP, SIDE, fit.side, 'Upright to sideways']]) {
      const { c, p } = await page144({ viewport: from });
      await present(p);
      if (!(await drag(p))) out += `${name}: the drag did not switch the refit off. `;
      await p.setViewportSize(to); await p.waitForTimeout(500);
      const s = await state(p);
      if (!near(s, want)) out += `${name} after a drag: zoom ${s.k.toFixed(3)}, centre (${s.cx.toFixed(1)}, ${s.cy.toFixed(1)}); fitted ${want.k.toFixed(3)}, (${want.cx.toFixed(1)}, ${want.cy.toFixed(1)}). `;
      if (s.covered) out += `${name}: ${s.covered} hypotheses under the bar. `;
      await c.close();
    }
    for (const [mode, from, to] of [['Presentation mode, 390 x 664 to 420 x 700', UP, { width: 420, height: 700 }], ['Design mode, upright to sideways', UP, SIDE]]) {
      const { c, p } = await page144({ viewport: from });
      if (mode.startsWith('Presentation')) await present(p);
      if (!(await drag(p))) out += `${mode}: the drag did not switch the refit off. `;
      const a = await state(p);
      await p.setViewportSize(to); await p.waitForTimeout(500);
      const b2 = await state(p);
      if (!near(a, b2) || b2.autoFit) out += `${mode} after a drag: the view changed (zoom ${a.k.toFixed(3)} to ${b2.k.toFixed(3)}). `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.7, change 1: the note under Copy tables names Pages, which takes the tab-separated text (release check 26 of
     1.4.3, real Safari and Firefox). Up to 1.4.6 it named Word, Excel and a text editor only. */
  await step('Copy tables note (1.4.7): the note under Copy tables and Copy everything names Pages with Excel and a text editor', async () => {
    const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
    await p.click('#tabbtn-export'); await p.click('[data-export="sap"]'); await p.waitForTimeout(150);
    const note = await p.evaluate(() => { const b = document.querySelector('[data-action="copy-sap-tables"]'); const n = b && b.closest('.row-actions').nextElementSibling; return n ? n.textContent : '(no note)'; });
    await c.close();
    if (note !== 'Copied tables paste into Word as real tables, and into Pages, Excel or a text editor as tab-separated text.') return `note: "${note}"`;
  });

  /* 1.4.7, change 3: on a touch screen the Help dialog's zoom line names the + and − buttons, since a phone has no scroll
     wheel. From 1.4.11 a pinch zooms the drawing and two fingers move it, so the line says so. With a mouse the line is as
     in 1.4.6. */
  await step('Help zoom line (1.4.7, 1.4.11): on a touch screen it says "Pinch or tap + or − to zoom, drag with two fingers to pan", with a mouse "Scroll to zoom"', async () => {
    let out = '';
    for (const [who, opts, want] of [['Touch', { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }, 'Pinch or tap + or − to zoom, drag with two fingers to pan, Fit re-centres.'], ['Mouse', { viewport: { width: 1400, height: 900 } }, 'Scroll to zoom, drag empty space to pan, Fit re-centres.']]) {
      const { c, p } = await page144(opts);
      await p.evaluate(() => $('helpBtn').click()); await p.waitForTimeout(150);
      const lines = await p.evaluate(() => [...$('modal').querySelectorAll('li')].map(li => li.textContent).filter(t => /zoom/.test(t)));
      await c.close();
      if (lines.length !== 1 || lines[0] !== want) out += `${who}: ${JSON.stringify(lines)}. `;
    }
    if (out) return out;
  });

  /* 1.4.7, change 4: in the clinician view Run test moves the shares at the pace of Step (dots over about 1 s), since the
     fast pace was too quick to read (Niamh, 3 November). The statistician view keeps the fast pace. Example graph,
     p = 0.004, 0.009, 0.011, 0.03: three steps. The pace passed to each animation is recorded, and the run is timed. */
  await step('Run test pace (1.4.7): with Plain language on, Run test moves the shares at the pace of Step; with it off, at the fast pace as in 1.4.6', async () => {
    let out = '';
    const ms = {};
    for (const on of [false, true]) {
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      if (on) { await p.evaluate(() => setPlain(true)); await p.waitForTimeout(100); }
      await p.click('#tabbtn-test');
      const inputs = p.locator('[data-p]'); const ps = ['0.004', '0.009', '0.011', '0.03'];
      for (let i = 0; i < 4; i++) { await inputs.nth(i).fill(ps[i]); await inputs.nth(i).press('Tab'); }
      await p.evaluate(() => { window.__paces = []; const f = animateFlow; window.animateFlow = (j, before, wj, fast) => { window.__paces.push(fast); return f(j, before, wj, fast); }; });
      const t0 = Date.now();
      await p.click('[data-action="run"]');
      await p.waitForFunction(() => T && T.done && !T.running && !animating, null, { timeout: 20000 });
      ms[on] = Date.now() - t0;
      const r = await p.evaluate(() => ({ paces: window.__paces, order: T.order.map(id => nodeById(id).label).join(',') }));
      await c.close();
      const who = on ? 'Plain language on' : 'Plain language off';
      if (r.order !== 'H1,H2,H3') out += `${who}: order ${r.order}. `;
      if (r.paces.length !== 3 || r.paces.some(x => x !== !on)) out += `${who}: paces ${JSON.stringify(r.paces)}. `;
    }
    /* Step's pace waits 420 ms and moves the dots for 950 ms, so three steps take at least 4.1 s */
    if (ms[true] < 4100 || ms[false] >= ms[true]) out += `run times: ${ms[false]} ms off, ${ms[true]} ms on. `;
    if (out) return out;
  });

  /* 1.4.7, change 5: on a touch screen the blue dot of the selected hypothesis has an invisible target at least 24 px across
     (WCAG 2.2, 2.5.8). Up to 1.4.6 the dot was about 6 px across on an iPhone held upright (example graph fitted, zoom 0.4).
     At 390 x 664 with touch. Taps on the circles are Playwright touch taps, so the check also runs in WebKit and Firefox.
     Chromium moves a finger tap within about 11 px onto the nearest small target (touch adjustment), so a real tap 9 px
     from the old dot reached it too. The tap and the drag beside the dot are therefore sent to the element at that exact
     point, as a browser without touch adjustment would. The target sits behind every hypothesis, so a tap on another
     circle still selects it. With a mouse nothing is added. */
  await step('Blue dot touch target (1.4.7): on a touch screen a tap or drag 9 px outside the dot of the selected hypothesis starts a transition, the target is at least 24 px across at any zoom and moves with the selection; with a mouse nothing is added', async () => {
    let out = '';
    /* a finger tap or drag at exact points: pointer events of type touch on the element under the first point, then on the drawing */
    const exact = (p, pts) => p.evaluate(pts => {
      const o = (x, y) => ({ bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y });
      document.elementFromPoint(pts[0][0], pts[0][1]).dispatchEvent(new PointerEvent('pointerdown', o(pts[0][0], pts[0][1])));
      for (const q of pts.slice(1)) svg.dispatchEvent(new PointerEvent('pointermove', o(q[0], q[1])));
      const z = pts[pts.length - 1]; svg.dispatchEvent(new PointerEvent('pointerup', o(z[0], z[1])));
    }, pts);
    const centre = (p, i) => p.evaluate(i => { const r = document.querySelector(`#canvas [data-node="${G.nodes[i].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
    /* a point 9 px beyond the dot, away from the centre of its hypothesis: outside the dot and outside the ring */
    const beyondDot = (p, i) => p.evaluate(i => { const g = document.querySelector(`#canvas [data-node="${G.nodes[i].id}"]`), d = g.querySelector('.handle').getBoundingClientRect(), b = g.querySelector('.node-body').getBoundingClientRect(); const dx = d.left + d.width / 2 - (b.left + b.width / 2), dy = d.top + d.height / 2 - (b.top + b.height / 2), L = Math.hypot(dx, dy); return [d.left + d.width / 2 + 9 * dx / L, d.top + d.height / 2 + 9 * dy / L]; }, i);
    const hit = p => p.evaluate(() => { const c = document.querySelector('#canvas .handle-hit'); if (!c) return null; const r = c.getBoundingClientRect(); return { id: c.dataset.hit, px: r.width, r: +c.getAttribute('r') }; });
    {
      const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
      const ids = await p.evaluate(() => G.nodes.map(n => n.id));
      await p.touchscreen.tap(...(await centre(p, 0))); await p.waitForTimeout(150);
      let h = await hit(p);
      if (!h || h.id !== ids[0] || h.px < 23.5) out += `Touch, H1 selected: target ${JSON.stringify(h)}. `;
      const [x, y] = await beyondDot(p, 0);
      const under = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.getAttribute('class') || e.tagName : ''; }, [x, y]);
      if (under !== 'handle-hit') out += `Touch: 9 px beyond the dot is "${under}". `;
      /* a tap there starts a transition from H1, as a tap on the dot does */
      await exact(p, [[x, y]]); await p.waitForTimeout(150);
      const from = await p.evaluate(() => linking ? linking.from : null);
      if (from !== ids[0]) out += `Touch: a tap 9 px beyond the dot gave linking ${JSON.stringify(from)}. `;
      await p.evaluate(() => cancelLinking()); await p.waitForTimeout(80);
      /* a drag from there to H4 makes (or opens) the transition H1 to H4 */
      const [tx, ty] = await centre(p, 3);
      await exact(p, [[x, y], [x + (tx - x) / 3, y + (ty - y) / 3], [x + 2 * (tx - x) / 3, y + 2 * (ty - y) / 3], [tx, ty]]); await p.waitForTimeout(200);
      const edge = await p.evaluate(ids => sel && sel.type === 'edge' && sel.key === gKey(ids[0], ids[3]) && !!edgeOf(ids[0], ids[3]), ids);
      if (!edge) out += 'Touch: a drag from 9 px beyond the dot to H4 did not make the transition H1 to H4. ';
      await p.evaluate(() => { closeInline(false); setSel({ type: 'node', id: G.nodes[0].id }); }); await p.waitForTimeout(100);
      /* a tap on H2 still selects H2, and the target moves to H2 */
      await p.touchscreen.tap(...(await centre(p, 1))); await p.waitForTimeout(150);
      h = await hit(p);
      if (!(await p.evaluate(id => sel && sel.type === 'node' && sel.id === id, ids[1])) || !h || h.id !== ids[1]) out += `Touch: a tap on H2 with H1 selected gave sel ${await p.evaluate(() => JSON.stringify(sel))}, target ${JSON.stringify(h)}. `;
      /* at least 24 px across, and never smaller than the dot with its outline, at every zoom */
      for (const b of ['#zoomIn', '#zoomIn', '#zoomIn', '#zoomOut', '#zoomOut', '#zoomOut', '#zoomOut', '#zoomOut']) {
        await p.click(b); await p.waitForTimeout(120);
        h = await hit(p);
        if (!h || h.px < 23.5 || h.r < 8) { out += `Touch, zoom ${await p.evaluate(() => view.k.toFixed(2))}: target ${JSON.stringify(h)}. `; break; }
      }
      /* none in Test mode, or while a transition is being drawn */
      await p.evaluate(() => startLinking(G.nodes[1].id)); await p.waitForTimeout(80);
      if (await hit(p)) out += 'Touch: a target while drawing a transition. ';
      await p.evaluate(() => { cancelLinking(); setMode('test'); }); await p.waitForTimeout(300);
      if (await hit(p)) out += 'Touch: a target in Test mode. ';
      await c.close();
    }
    { /* a mouse: H1 selected, no target and no extra group, the edges group followed by the nodes group as in 1.4.6 */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      await p.locator('#canvas [data-node]').first().click(); await p.waitForTimeout(150);
      const r = await p.evaluate(() => ({ sel: sel && sel.type, hits: document.querySelectorAll('#canvas .handle-hit, #canvas .handle-hits').length, next: world.querySelector('.edges').nextElementSibling.getAttribute('class') }));
      if (r.sel !== 'node' || r.hits || r.next !== 'nodes') out += `Mouse: ${JSON.stringify(r)}. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.8: scroll bars that take space (release check 20, real Safari, 3 November). On a Mac with a mouse plugged in, with
     "Show scroll bars" set to Always, and usually on Windows, the Test tab's scroll bar took 15 px from the side panel.
     After check 20 (Fig. 2, p = 0.01, 0.5, 0.01, 0.01, 0.001, Step to the end) the table, 365 px wide, then ran 8 px past
     the visible edge: the Status column was clipped and the tab scrolled 8 px sideways (4 px with Plain language on).
     Playwright hides scroll bars, so this check starts a second Chromium with them shown. There the side panel must grow by
     the scroll bar's width, keep 388 px inside the tab and show the whole table in both views. A style on the hidden probe
     changes the width of its scroll bar, as plugging in a mouse would, and the panel must follow. With hidden (overlay)
     scroll bars the side panel is 390 px wide, as in 1.4.7. */
  await step('Scroll bars that take space (1.4.8): after release check 20 the whole Test tab table shows in both views, nothing scrolls sideways, the side panel grows by the scroll bar\'s width and follows a change in it; with overlay scroll bars the panel is as in 1.4.7', async () => {
    let out = '';
    /* check 20: Fig. 2, the p-values, "Step through it", then Step to the end; then the Test tab against its visible edge */
    const check20 = async (p, plain) => {
      await p.evaluate(pl => { setPlain(pl, true); loadGraph(entangledTemplateJSON('maurerFig2')); }, plain); await p.waitForTimeout(150);
      await p.click('#tabbtn-test'); await p.waitForTimeout(150);
      const ps = ['0.01', '0.5', '0.01', '0.01', '0.001'];
      for (let i = 0; i < 5; i++) { const box = p.locator('#tab-test [data-p]').nth(i); await box.fill(ps[i]); await box.press('Tab'); }
      await p.click('#tab-test [data-action="enter-test"]'); await p.waitForTimeout(200);
      for (let k = 0; k < 8 && !(await p.evaluate(() => T && T.done)); k++) {
        await p.click('#tab-test [data-action="step"]');
        await p.waitForFunction(() => !animating, null, { timeout: 10000 }); await p.waitForTimeout(80);
      }
      await p.waitForTimeout(150);
      return p.evaluate(() => {
        const tab = $('tab-test'), t = tab.querySelector('table.t'), edge = tab.getBoundingClientRect().left + tab.clientLeft + tab.clientWidth;
        const right = Math.max(t.getBoundingClientRect().right, ...[...t.querySelectorAll('tbody tr > :last-child')].map(c => c.getBoundingClientRect().right));
        return { inside: tab.clientWidth, sideways: tab.scrollWidth - tab.clientWidth, past: Math.round(right - edge), panel: Math.round(document.querySelector('.panel').getBoundingClientRect().width),
          sbw: getComputedStyle(document.documentElement).getPropertyValue('--sbw').trim(), done: !!(T && T.done), order: T ? T.order.map(id => nodeById(id).label).join(',') : '' };
      });
    };
    /* With overlay scroll bars only the visible edge is checked: Firefox counts the tab's end padding in its scrollable width,
       so there the tab scrolls 9 px sideways with nothing hidden, as in 1.4.7 */
    const bad = (who, r, panel, noSideways) => (!r.done || r.order !== 'H1,H3,H4' || r.inside !== 388 || (noSideways && r.sideways !== 0) || r.past > 0 || r.panel !== panel) ? `${who}: ${JSON.stringify(r)}. ` : '';
    { /* scroll bars shown, so they take space */
      const sb = await chromium.launch({ executablePath: process.env.SKETCHPAD_CHROME || undefined, args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] });
      const c = await sb.newContext({ viewport: { width: 1400, height: 900 } }); c.setDefaultTimeout(8000);
      const p = await c.newPage(); p.on('pageerror', e => errors.push('1.4.8 pageerror: ' + e.message));
      await p.goto(FILE); await p.waitForTimeout(700);
      const w = await p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;top:0;width:100px;height:100px;overflow:scroll'; document.body.appendChild(d); const x = d.offsetWidth - d.clientWidth; d.remove(); return x; });
      if (w < 10) out += `Scroll bars shown: they take ${w} px, so this browser cannot show the fault. `;
      else {
        for (const plain of [false, true]) {
          const r = await check20(p, plain);
          out += bad(`Scroll bars of ${w} px, Plain language ${plain ? 'on' : 'off'}`, r, 390 + w, true);
          if (r.sbw !== `${w}px`) out += `Scroll bars of ${w} px: --sbw is "${r.sbw}". `;
        }
        /* a wider scroll bar on the probe, as when a mouse is plugged in, then back */
        const h = await p.addStyleTag({ content: '#sbProbe::-webkit-scrollbar { width: 22px; height: 22px; }' }); await p.waitForTimeout(200);
        const wide = await p.evaluate(() => Math.round(document.querySelector('.panel').getBoundingClientRect().width));
        await h.evaluate(e => e.remove()); await p.waitForTimeout(200);
        const back = await p.evaluate(() => Math.round(document.querySelector('.panel').getBoundingClientRect().width));
        if (wide !== 412 || back !== 390 + w) out += `A 22 px probe scroll bar: panel ${wide} px (want 412), then ${back} px (want ${390 + w}). `;
        const page = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (page > 0) out += `Scroll bars of ${w} px: the page scrolls ${page} px sideways. `;
      }
      await c.close(); await sb.close();
    }
    { /* hidden (overlay) scroll bars, as on a Mac with a trackpad, a phone or a tablet: nothing changes */
      const { c, p } = await page144({ viewport: { width: 1400, height: 900 } });
      for (const plain of [false, true]) {
        const r = await check20(p, plain);
        out += bad(`Overlay scroll bars, Plain language ${plain ? 'on' : 'off'}`, r, 390, false);
        if (r.sbw !== '0px') out += `Overlay scroll bars: --sbw is "${r.sbw}". `;
      }
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.10: up to 1.4.9 the Power tab's R code always gave Bonferroni power (graphicalMCP's default test_types) and left
     out the success rule, whatever the Test tab and "Define success" said. */
  await step('Power tab R code (1.4.10): it names the Test tab\'s test, groups and correlations, carries the success rule, is unchanged for Bonferroni, and for an entangled graph says when the tab runs a closed test', async () => {
    const { c, p } = await page144();
    const v = await p.evaluate(() => APP_VERSION);
    const rCode = async () => { await p.click('#tabbtn-power'); await p.waitForTimeout(80); if (!(await p.evaluate(() => $('det-simr').open))) { await p.locator('#det-simr summary').click(); await p.waitForTimeout(60); } return p.locator('#simRCode').innerText(); };
    const setTest = async (type, upscale) => {
      await p.click('#tabbtn-test'); await p.waitForTimeout(80);
      if (!(await p.evaluate(() => $('det-testtype').open))) { await p.locator('#det-testtype summary').click(); await p.waitForTimeout(60); }
      await p.selectOption('#testType', type); await p.waitForTimeout(100);
      if (upscale != null && (await p.isChecked('#upscaleToggle')) !== upscale) { await p.click('#upscaleToggle'); await p.waitForTimeout(80); }
    };
    const gmcp = () => p.evaluate(() => exportGraphicalMCP(G));
    const head = `# Written by Multiplicity Graph Sketchpad ${v}\nlibrary(graphicalMCP)\n\ngraph <- graph_create(\n  hypotheses = c(1/2, 1/2, 0, 0),\n  transitions = matrix(c(\n    0, 1/2, 1/2, 0,\n    1/2, 0, 0, 1/2,\n    0, 1, 0, 0,\n    1, 0, 0, 0\n  ), nrow = 4, byrow = TRUE),\n  hyp_names = c("H1", "H2", "H3", "H4")\n)\n`;
    const simCorr = '  sim_corr = matrix(c(\n    1, 0.5, 0.5, 0.5,\n    0.5, 1, 0.5, 0.5,\n    0.5, 0.5, 1, 0.5,\n    0.5, 0.5, 0.5, 1\n  ), nrow = 4, byrow = TRUE),\n';
    const call = test => `set.seed(2009)\ngraph_calculate_power(\n  graph,\n  alpha = 0.025,\n  power_marginal = c(0.8, 0.8, 0.8, 0.8),\n${test}${simCorr}  sim_n = 1e5\n)\n`;
    let out = '';
    /* a: Bonferroni, no success rule: the 1.4.9 text, word for word */
    let code = await rCode();
    if (code.trim() !== (head + '\n' + call('')).trim()) out += `a (Bonferroni) changed:\n${code}\n`;
    /* b: weighted Simes */
    await setTest('simes', false); code = await rCode();
    if (code.trim() !== (head + '\n' + call('  test_types = "simes",\n')).trim()) out += `b (weighted Simes):\n${code}\n`;
    if (!/test_types = "simes"\)/.test(await gmcp())) out += 'b: the Test tab export does not name the same test. ';
    /* f: upscale with a closed test: the Test tab export's comment after the call */
    await setTest('simes', true); code = await rCode();
    if (!code.trim().endsWith('  sim_n = 1e5\n)\n# The Sketchpad\'s "upscale" option (gMCP upscale = TRUE) has no graphicalMCP equivalent; results differ\n# for intersections whose weights sum to less than 1.')) out += `f (upscale): ${code.slice(-260)}\n`;
    await setTest('simes', false);
    /* c: Simes within groups, with the Test tab export's NOTE */
    await p.evaluate(() => { G.nodes.forEach((n, i) => { n.group = i < 2 ? 'Primary' : 'Secondary'; }); afterChange(); });
    await setTest('simes-groups'); code = await rCode();
    const note = '# NOTE: graphicalMCP applies the weighted Simes test within each test group and combines the\n';
    if (!code.includes(note) || !code.includes(call('  test_groups = list(c(1, 2), c(3, 4)),\n  test_types = c("simes", "simes"),\n'))) out += `c (Simes within groups):\n${code}\n`;
    if (!(await gmcp()).includes('test_groups = list(c(1, 2), c(3, 4)), test_types = c("simes", "simes"))')) out += 'c: the Test tab export names other groups. ';
    /* c, with H3 and H4 in no group: they form a Bonferroni group, since graphicalMCP needs every hypothesis in exactly one group */
    await p.evaluate(() => { G.nodes.forEach((n, i) => { n.group = i < 2 ? 'Primary' : ''; }); afterChange(); });
    code = await rCode();
    if (!code.includes(call('  test_groups = list(c(1, 2), c(3, 4)),\n  test_types = c("simes", "bonferroni"),\n'))) out += `c (H3, H4 in no group):\n${code}\n`;
    await p.evaluate(() => { G.nodes.forEach(n => { n.group = ''; }); afterChange(); });
    /* d: parametric, one block (H1, H2, H3) and H4 outside it; the test correlations come from the Test tab, sim_corr stays the Power tab's */
    await setTest('parametric');
    const ids = await p.evaluate(() => G.nodes.map(n => n.id));
    for (const [i, j, r] of [[0, 1, '0.5'], [0, 2, '0.5'], [1, 2, '0.25']]) { const box = p.locator(`#tc-${ids[i]}-${ids[j]}`); await box.fill(r); await box.press('Tab'); await p.waitForTimeout(60); }
    code = await rCode();
    if (!code.includes('corr_1 <- matrix(c(\n  1, 0.5, 0.5,\n  0.5, 1, 0.25,\n  0.5, 0.25, 1\n), nrow = 3, byrow = TRUE)\n') || !code.includes(call('  test_groups = list(c(1, 2, 3), c(4)),\n  test_types = c("parametric", "bonferroni"),\n  test_corr = list(corr_1, NA),\n'))) out += `d (parametric):\n${code}\n`;
    if (!(await gmcp()).includes('  test_groups = list(c(1, 2, 3), c(4)),\n  test_types = c("parametric", "bonferroni"),\n  test_corr = list(corr_1, NA))')) out += 'd: the Test tab export names other groups or correlations. ';
    /* d, with an incomplete block (H1-H2 and H2-H3 known, H1-H3 not): the tab will not simulate, and the code writes no call */
    await p.click('#tabbtn-test'); await p.waitForTimeout(60); await p.click('[data-action="tc-clear"]'); await setTest('parametric');
    for (const [i, j] of [[0, 1], [1, 2]]) { const box = p.locator(`#tc-${ids[i]}-${ids[j]}`); await box.fill('0.5'); await box.press('Tab'); await p.waitForTimeout(60); }
    code = await rCode();
    if (!code.includes('# The known correlations in the Test tab do not form complete blocks, so no power call can be written.') || code.includes('graph_calculate_power(')) out += `d (incomplete block):\n${code}\n`;
    await p.click('#tabbtn-test'); await p.waitForTimeout(60); await p.click('[data-action="tc-clear"]'); await setTest('bonferroni');
    /* e: the success rule, any and all of H1, H2 */
    await rCode();
    if (!(await p.evaluate(() => $('det-success').open))) { await p.locator('#det-success summary').click(); await p.waitForTimeout(60); }
    await p.locator('[data-succ]').nth(0).check(); await p.locator('[data-succ]').nth(1).check(); await p.check('input[name="sim-rule"][value="any"]'); await p.waitForTimeout(80);
    code = await rCode();
    if (!code.includes('# Success as defined in the Power tab: any of H1, H2.') || !code.includes(`${simCorr}  sim_n = 1e5,\n  sim_success = list("any of H1, H2" = function(x) any(x[c(1, 2)]))\n)\n`)) out += `e (any of H1, H2):\n${code}\n`;
    await p.check('input[name="sim-rule"][value="all"]'); await p.waitForTimeout(80);
    code = await rCode();
    if (!code.includes('  sim_success = list("all of H1, H2" = function(x) all(x[c(1, 2)]))\n)\n')) out += `e (all of H1, H2):\n${code}\n`;
    /* e, one hypothesis (H3): its position in the graph, counted from 1 */
    await p.locator('[data-succ]').nth(0).uncheck(); await p.locator('[data-succ]').nth(1).uncheck(); await p.locator('[data-succ]').nth(2).check(); await p.check('input[name="sim-rule"][value="any"]'); await p.waitForTimeout(80);
    code = await rCode();
    if (!code.includes('  sim_success = list("any of H3" = function(x) any(x[3]))\n)\n')) out += `e (any of H3):\n${code}\n`;
    /* g: an entangled graph keeps gMCP's calcPower(); with a closed test chosen the code says the tab's numbers can be higher */
    await p.evaluate(() => { SIM.success = { rule: 'any', ids: [] }; loadGraph(entangledTemplateJSON('maurerFig2')); });
    await setTest('bonferroni'); code = await rCode();
    if (!/calcPower\(weights = getWeights\(graph\)/.test(code) || /closed test, so its numbers/.test(code)) out += `g (Bonferroni): ${code.slice(-400)}\n`;
    await setTest('simes'); code = await rCode();
    if (!code.includes('# The Power tab is using the weighted Simes closed test, so its numbers can be higher than these.\nset.seed(2009)\ncalcPower(')) out += `g (weighted Simes): ${code.slice(-400)}\n`;
    for (const [type, words] of [['simes-groups', 'Simes within groups'], ['parametric', 'parametric']]) {
      await setTest(type); code = await rCode();
      if (!code.includes(`# The Power tab is using the ${words} closed test, so its numbers can be higher than these.\n`)) out += `g (${words}): ${code.slice(-400)}\n`;
    }
    /* g with a success rule: gMCP's f argument */
    if (!(await p.evaluate(() => $('det-success').open))) { await p.locator('#det-success summary').click(); await p.waitForTimeout(60); }
    await p.locator('[data-succ]').nth(0).check(); await p.locator('[data-succ]').nth(1).check(); await p.check('input[name="sim-rule"][value="all"]'); await p.waitForTimeout(80);
    code = await rCode();
    if (!code.includes('# Success as defined in the Power tab: all of H1, H2. Each function in f gets one simulated\n') || !code.includes('  n.sim = 1e5,\n  f = list("all of H1, H2" = function(x) all(x[c(1, 2)])))\n')) out += `g (all of H1, H2): ${code.slice(-500)}\n`;
    await c.close();
    if (out) return out;
  });

  /* 1.4.11, part 1: two fingers on the drawing. Up to 1.4.10 each finger started its own drag of the view, so a pinch threw
     the graph sideways and left the zoom alone, and two fingers landing close together could add a hypothesis. Now the
     two fingers move the graph together, and the distance between them sets the zoom (0.25 to 3, as + and −), with the
     point of the graph between them kept between them. Real finger input through Chromium's DevTools protocol, so this
     check throws in WebKit and Firefox, as the 1.4.4 finger-tap check does. In that protocol touchEnd lifts the fingers
     it lists, or every finger when it lists none. */
  await step('Two fingers and a pinch (1.4.11): a pinch zooms about the point between the fingers within 0.25 to 3, two fingers move the graph, a two-finger tap does nothing, a second finger during a hypothesis drag is left out, the last finger keeps moving the graph, and in presentation mode a pinch zooms and turning the phone refits; the wheel is as in 1.4.10', async () => {
    let out = '';
    const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
    const open = async (opts) => { const { c, p } = await page144(opts); const cdp = await c.newCDPSession(p); return { c, p, T: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q[0], y: q[1], id: q[2] })) }) }; };
    const st = p => p.evaluate(() => ({ k: view.k, cx: view.cx, cy: view.cy, autoFit, n: G.nodes.length, vv: visualViewport.scale, sy: scrollY, H1: [G.nodes[0].x, G.nodes[0].y] }));
    const worldAt = (p, x, y) => p.evaluate(([x, y]) => { const q = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse()); return [q.x, q.y]; }, [x, y]);
    /* a point with empty drawing at it and 60 px either side */
    const empty = p => p.evaluate(() => { const r = svg.getBoundingClientRect(); for (let y = r.top + r.height / 2; y < r.bottom - 30; y += 10) for (let x = r.left + 80; x < r.right - 80; x += 10) if ([x - 60, x, x + 60].every(u => { const el = document.elementFromPoint(u, y); return el === svg || el.id === 'gridRect'; })) return [x, y]; return null; });
    const centre = (p, i) => p.evaluate(i => { const r = document.querySelector(`#canvas [data-node="${G.nodes[i].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    /* a pinch from 80 px apart to 160 px apart doubles the zoom, keeps the graph point between the fingers, and does not zoom or scroll the page */
    { const { c, p, T } = await open(phone); const at = await empty(p);
      if (!at) out += 'no empty drawing found. ';
      else { const [x, y] = at; const w0 = await worldAt(p, x, y); const s0 = await st(p);
        await T('touchStart', [[x - 40, y, 1]]); await T('touchStart', [[x - 40, y, 1], [x + 40, y, 2]]);
        for (let i = 1; i <= 10; i++) await T('touchMove', [[x - 40 - 4 * i, y, 1], [x + 40 + 4 * i, y, 2]]);
        await T('touchEnd', []); await p.waitForTimeout(100);
        const s1 = await st(p), w1 = await worldAt(p, x, y);
        if (!near(s1.k / s0.k, 2, 0.04)) out += `pinch: zoom ${s0.k.toFixed(3)} to ${s1.k.toFixed(3)}, not doubled. `;
        if (Math.hypot((w1[0] - w0[0]) * s1.k, (w1[1] - w0[1]) * s1.k) > 2) out += `pinch: the point between the fingers moved ${Math.hypot((w1[0] - w0[0]) * s1.k, (w1[1] - w0[1]) * s1.k).toFixed(1)} px. `;
        if (s1.autoFit) out += 'pinch: the refit is still on. ';
        if (s1.vv !== 1 || s1.sy !== s0.sy) out += `pinch: the page zoomed or scrolled (scale ${s1.vv}, scroll ${s0.sy} to ${s1.sy}). `;
        if (s1.n !== s0.n) out += `pinch: ${s1.n - s0.n} hypothesis added. `;
        /* the limits, with every finger on the drawing: 120 px to 10 px apart stops at 0.25, and 10 px to 120 px apart, twice, at 3 */
        await T('touchStart', [[x - 60, y, 3], [x + 60, y, 4]]); for (let i = 1; i <= 11; i++) await T('touchMove', [[x - 60 + 5 * i, y, 3], [x + 60 - 5 * i, y, 4]]); await T('touchEnd', []); await p.waitForTimeout(100);
        const kIn = (await st(p)).k;
        for (let r = 0; r < 2; r++) { await T('touchStart', [[x - 5, y, 5 + 2 * r], [x + 5, y, 6 + 2 * r]]); for (let i = 1; i <= 11; i++) await T('touchMove', [[x - 5 - 5 * i, y, 5 + 2 * r], [x + 5 + 5 * i, y, 6 + 2 * r]]); await T('touchEnd', []); await p.waitForTimeout(100); }
        const kOut = (await st(p)).k;
        if (!near(kIn, 0.25, 1e-9) || !near(kOut, 3, 1e-9)) out += `limits: ${kIn} and ${kOut}, not 0.25 and 3. `;
      }
      await c.close(); }
    /* two fingers 100 px up move the graph 100 px up and keep the zoom; the last finger, once the other is lifted, keeps moving it */
    { const { c, p, T } = await open(phone); const [x, y] = await empty(p); const s0 = await st(p);
      await T('touchStart', [[x - 40, y, 1], [x + 40, y, 2]]); for (let i = 1; i <= 10; i++) await T('touchMove', [[x - 40, y - 10 * i, 1], [x + 40, y - 10 * i, 2]]);
      await p.waitForTimeout(100); /* Chromium hands finger moves to the page once a frame */
      const s1 = await st(p);
      if (!near((s1.cy - s0.cy) * s0.k, 100, 1) || !near(s1.cx, s0.cx, 0.01) || !near(s1.k, s0.k, 1e-9)) out += `two-finger move: ${((s1.cy - s0.cy) * s0.k).toFixed(1)} px up, ${((s1.cx - s0.cx) * s0.k).toFixed(1)} px across, zoom ${s0.k.toFixed(3)} to ${s1.k.toFixed(3)}. `;
      await T('touchEnd', [[x - 40, y - 100, 1]]);
      await T('touchMove', [[x + 46, y - 100, 2]]); await p.waitForTimeout(100);
      const sF = await st(p); /* the first move counts at once: no tap limit for a finger that was already moving the graph */
      for (let i = 2; i <= 5; i++) await T('touchMove', [[x + 40 + 6 * i, y - 100, 2]]);
      await p.waitForTimeout(100);
      const s2 = await st(p); await T('touchEnd', []);
      if (!near((s0.cx - sF.cx) * s0.k, 6, 1) || !near((s0.cx - s2.cx) * s0.k, 30, 1) || !near(s2.k, s0.k, 1e-9)) out += `last finger: moved the graph ${((s0.cx - sF.cx) * s0.k).toFixed(1)} px on its first 6 px and ${((s0.cx - s2.cx) * s0.k).toFixed(1)} px in all, not 6 and 30. `;
      await c.close(); }
    /* two fingers landing 20 px apart, twice, with a little wobble: no hypothesis, no change of view, the refit stays on.
       On the phone and on a tablet held sideways, where one finger on empty drawing acts as it lands. */
    for (const [size, opts] of [['phone', phone], ['tablet sideways', { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }]]) { const { c, p, T } = await open(opts); const [x, y] = await empty(p); const s0 = await st(p);
      await T('touchStart', [[x, y, 1]]); await T('touchStart', [[x, y, 1], [x + 20, y, 2]]); await T('touchEnd', [[x + 20, y, 2]]); await T('touchEnd', []); await p.waitForTimeout(600);
      await T('touchStart', [[x, y, 3], [x + 20, y, 4]]); await T('touchMove', [[x + 3, y + 2, 3], [x + 22, y, 4]]); await T('touchEnd', []); await p.waitForTimeout(120);
      /* and one tap right after, where the first of those fingers landed: not a double-tap with it */
      await T('touchStart', [[x, y, 5]]); await T('touchEnd', []); await p.waitForTimeout(500);
      const s1 = await st(p);
      if (s1.n !== s0.n || s1.k !== s0.k || s1.cx !== s0.cx || s1.cy !== s0.cy || !s1.autoFit) out += `${size}, two-finger taps: ${s1.n - s0.n} added, zoom ${s0.k} to ${s1.k}, refit ${s1.autoFit}. `;
      await c.close(); }
    /* a finger left out while H1 was dragged, and still down, takes no part in what follows: the next finger moves the graph on its own (tablet held sideways) */
    { const { c, p, T } = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }); const h = await centre(p, 0), [x, y] = await empty(p); const s0 = await st(p);
      await T('touchStart', [[h[0], h[1], 1]]); for (let i = 1; i <= 3; i++) await T('touchMove', [[h[0] + 10 * i, h[1], 1]]);
      await T('touchStart', [[h[0] + 30, h[1], 1], [x, y + 40, 2]]);
      await T('touchEnd', [[h[0] + 30, h[1], 1]]); await p.waitForTimeout(100);
      await T('touchStart', [[x, y + 40, 2], [x, y, 3]]); for (let i = 1; i <= 4; i++) await T('touchMove', [[x, y + 40, 2], [x, y - 10 * i, 3]]);
      await T('touchEnd', [[x, y + 40, 2]]); for (let i = 5; i <= 6; i++) await T('touchMove', [[x, y - 10 * i, 3]]); await p.waitForTimeout(100);
      const s1 = await st(p); await T('touchEnd', []);
      if (!near((s1.cy - s0.cy) * s0.k, 60, 1) || s1.k !== s0.k) out += `a left-out finger: the next finger moved the graph ${((s1.cy - s0.cy) * s0.k).toFixed(1)} px, not 60, zoom ${s0.k} to ${s1.k}. `;
      await c.close(); }
    /* a second finger while the first drags H1 is left out: H1 follows the first finger and the view stays */
    { const { c, p, T } = await open(phone); const h = await centre(p, 0), [x, y] = await empty(p); const s0 = await st(p);
      await T('touchStart', [[h[0], h[1], 1]]); for (let i = 1; i <= 3; i++) await T('touchMove', [[h[0] + 10 * i, h[1], 1]]);
      await T('touchStart', [[h[0] + 30, h[1], 1], [x, y, 2]]); for (let i = 1; i <= 5; i++) await T('touchMove', [[h[0] + 30 + 6 * i, h[1], 1], [x + 20 * i, y + 10 * i, 2]]);
      await T('touchEnd', [[x + 100, y + 50, 2]]); await T('touchEnd', []);
      const s1 = await st(p);
      if (!near((s1.H1[0] - s0.H1[0]) * s0.k, 60, 1) || !near(s1.H1[1], s0.H1[1], 0.01) || s1.k !== s0.k || s1.cx !== s0.cx || s1.cy !== s0.cy) out += `second finger during a drag: H1 moved ${((s1.H1[0] - s0.H1[0]) * s0.k).toFixed(1)} px, zoom ${s0.k} to ${s1.k}, view ${s0.cx},${s0.cy} to ${s1.cx},${s1.cy}. `;
      await c.close(); }
    /* presentation mode on a phone held sideways: a pinch zooms; turning the phone upright refits (1.4.5) */
    { const { c, p, T } = await open({ viewport: { width: 750, height: 342 }, hasTouch: true, isMobile: true });
      await p.evaluate(() => enterPresent()); await p.waitForTimeout(500);
      const [x, y] = await empty(p); const s0 = await st(p);
      await T('touchStart', [[x - 30, y, 1], [x + 30, y, 2]]); for (let i = 1; i <= 6; i++) await T('touchMove', [[x - 30 - 5 * i, y, 1], [x + 30 + 5 * i, y, 2]]); await T('touchEnd', []);
      const s1 = await st(p);
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(700);
      const s2 = await st(p), fitted = await p.evaluate(() => { const v = Object.assign({}, view); fitView(); const f = Object.assign({}, view); view = v; applyView(); return f.k; });
      if (!near(s1.k / s0.k, 2, 0.04)) out += `present: pinch zoom ${s0.k.toFixed(3)} to ${s1.k.toFixed(3)}, not doubled. `;
      if (!s2.autoFit || !near(s2.k, fitted, 1e-9)) out += `present: after turning, zoom ${s2.k.toFixed(3)}, fitted ${fitted.toFixed(3)}. `;
      await c.close(); }
    /* with a mouse at 1400 x 900 one wheel step zooms as in 1.4.10 */
    { const { c, p } = await page144({});
      const s0 = await st(p); const r = await p.evaluate(() => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await p.mouse.move(r[0], r[1]); await p.mouse.wheel(0, -100); await p.waitForTimeout(100);
      const s1 = await st(p);
      if (!near(s1.k, Math.min(3, s0.k * Math.exp(0.15)), 1e-9)) out += `wheel: zoom ${s0.k} to ${s1.k}. `;
      await c.close(); }
    if (out) return out;
  });

  /* 1.4.11, part 2: one finger scrolls the page. Up to 1.4.10 one finger on the drawing moved the graph, so on a phone a
     page scroll that started on the drawing moved the graph instead (found on Niamh's iPhone, 4 November). Now, on a touch
     screen in the narrow layout outside presentation mode, one finger on empty drawing or an arrow's line scrolls the
     page. A finger on a hypothesis, the blue dot's target or an arrow's label still drags it, whether or not it was
     selected first: that needs the redraw on selecting to wait until the browser has sent touchstart. A finger lifted
     without scrolling is a tap, as before. Real finger input through Chromium's DevTools protocol (throws in WebKit and
     Firefox). Phone 390 x 664 and tablet upright 768 x 1024; the tablet sideways (1024 x 768), presentation mode and a
     mouse keep one-finger moves. */
  await step('One finger scrolls the page (1.4.11): in the narrow layout on a touch screen one finger on empty drawing or an arrow\'s line scrolls the page and keeps the view and the selection; a finger on a hypothesis, the blue dot\'s target or a label drags it; a tap still selects, deselects and finishes a transition; two fingers never scroll; the tablet sideways, presentation mode and a mouse still move the graph with one finger', async () => {
    let out = '';
    const open = async (opts) => { const { c, p } = await page144(opts); const cdp = opts.hasTouch ? await c.newCDPSession(p) : null; return { c, p, T: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q[0], y: q[1], id: q[2] || 0 })) }) }; };
    const slide = async (p, T, from, d, n = 10) => { await T('touchStart', from); for (let i = 1; i <= n; i++) await T('touchMove', from.map(q => [q[0] + d[0] * i / n, q[1] + d[1] * i / n, q[2] || 0])); await p.waitForTimeout(100); await T('touchEnd', []); await p.waitForTimeout(500); };
    const tap = async (p, T, q) => { await T('touchStart', [q]); await T('touchEnd', []); await p.waitForTimeout(250); };
    const st = p => p.evaluate(() => ({ sy: scrollY, view: JSON.stringify(view), autoFit, n: G.nodes.length, e: G.edges.length, H1: [G.nodes[0].x, G.nodes[0].y], sel: sel ? (sel.id || sel.key) : null, linking: !!linking, bends: JSON.stringify(G.edges.map(e => e.bend || 0)), vv: visualViewport.scale }));
    const centre = (p, i) => p.evaluate(i => { const r = document.querySelector(`#canvas [data-node="${G.nodes[i].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
    const dotAt = p => p.evaluate(() => { const r = document.querySelector('#canvas .handle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const empty = p => p.evaluate(() => { const r = svg.getBoundingClientRect(); for (let y = r.top + r.height / 2; y < r.bottom - 30; y += 10) for (let x = r.left + 80; x < r.right - 80; x += 10) if ([x - 60, x, x + 60].every(u => { const el = document.elementFromPoint(u, y); return el === svg || el.id === 'gridRect'; })) return [x, y]; return null; });
    /* a point on the line of the arrow H1 to H2, away from its label */
    const onLine = p => p.evaluate(() => { const path = document.querySelector('#canvas [data-edge="n1>n2"] path, #canvas path[data-edge="n1>n2"]'); if (!path) return null; for (const f of [0.3, 0.25, 0.35, 0.7, 0.2]) { const pt = path.getPointAtLength(path.getTotalLength() * f), s = new DOMPoint(pt.x, pt.y).matrixTransform(path.getScreenCTM()), el = document.elementFromPoint(s.x, s.y); if (el && el.closest('[data-edge]') && !el.closest('[data-elabel]')) return [s.x, s.y]; } return null; });
    for (const [size, vp] of [['phone', { width: 390, height: 664 }], ['tablet upright', { width: 768, height: 1024 }]]) {
      const touch = { viewport: vp, hasTouch: true, isMobile: true };
      /* one finger up 150 px on empty drawing, with H1 selected: the page scrolls; the view, the refit and the selection stay */
      { const { c, p, T } = await open(touch); await tap(p, T, await centre(p, 0)); const at = await empty(p), s0 = await st(p);
        await slide(p, T, [at], [0, -150]); const s1 = await st(p);
        if (s1.sy - s0.sy < 100 || s1.view !== s0.view || !s1.autoFit || s1.sel !== 'n1' || s1.vv !== 1) out += `${size}, empty drawing: page scrolled ${s1.sy - s0.sy} px, view ${s1.view === s0.view ? 'kept' : 'moved'}, refit ${s1.autoFit}, selection ${s1.sel}. `;
        await c.close(); }
      /* one finger on H1, not selected, down 60 px; then selected, up 60 px: H1 moves, the page does not (down first, since the hint box sits above H1) */
      { const { c, p, T } = await open(touch); const s0 = await st(p), k = JSON.parse(s0.view).k;
        await slide(p, T, [await centre(p, 0)], [0, 60]); const s1 = await st(p);
        await slide(p, T, [await centre(p, 0)], [0, -60]); const s2 = await st(p);
        if (s1.sy !== s0.sy || Math.abs((s1.H1[1] - s0.H1[1]) * k - 60) >= 1 || s1.sel !== 'n1') out += `${size}, H1 not selected: H1 moved ${((s1.H1[1] - s0.H1[1]) * k).toFixed(1)} px down, page scrolled ${s1.sy - s0.sy} px, selection ${s1.sel}. `;
        if (s2.sy !== s0.sy || Math.abs((s1.H1[1] - s2.H1[1]) * k - 60) >= 1) out += `${size}, H1 selected: H1 moved ${((s1.H1[1] - s2.H1[1]) * k).toFixed(1)} px up, page scrolled ${s2.sy - s0.sy} px. `;
        await c.close(); }
      /* a drag from the blue dot's target, halfway between the edge of the dot and the edge of the target, to H4 makes the
         transition H1 to H4. The target is 24 px across at least, so it reaches past the dot on a phone; on the tablet,
         zoomed in, the dot is nearly as big, and the drag starts on the dot. */
      { const { c, p, T } = await open(touch); await tap(p, T, await centre(p, 0));
        const from = await p.evaluate(() => { const r = document.querySelector('#canvas .handle').getBoundingClientRect(), h = document.querySelector('#canvas .handle-hit').getBoundingClientRect(), d = h.width / 2 > r.width / 2 + 3 ? (h.width / 2 + r.width / 2) / 2 : 0, x = r.left + r.width / 2 + d * Math.SQRT1_2, y = r.top + r.height / 2 - d * Math.SQRT1_2, el = document.elementFromPoint(x, y); return el && (d ? el.classList.contains('handle-hit') : el.classList.contains('handle')) ? [x, y] : null; });
        if (!from) out += `${size}: no point on the blue dot's target. `;
        else { const h4 = await centre(p, 3), s0 = await st(p);
          await slide(p, T, [from], [h4[0] - from[0], h4[1] - from[1]]); const s1 = await st(p);
          if (s1.e !== s0.e + 1 || s1.sel !== 'n1>n4' || s1.sy !== s0.sy) out += `${size}, drag from the dot's target to H4: ${s1.e - s0.e} transition made, selection ${s1.sel}, page scrolled ${s1.sy - s0.sy} px. `; }
        await c.close(); }
      /* a finger on an arrow's label up 80 px bends the arrow; one on its line scrolls the page and selects nothing; a tap on the line selects it */
      { const { c, p, T } = await open(touch); const lab = await p.evaluate(() => { const r = document.querySelector('#canvas [data-elabel="n1>n2"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), s0 = await st(p);
        await slide(p, T, [lab], [0, -80]); const s1 = await st(p);
        if (s1.bends === s0.bends || s1.sy !== s0.sy) out += `${size}, arrow label: ${s1.bends === s0.bends ? 'no bend' : 'bent'}, page scrolled ${s1.sy - s0.sy} px. `;
        await p.evaluate(() => { undo(); setSel(null); }); await p.waitForTimeout(150);
        const line = await onLine(p);
        if (!line) out += `${size}: no point on the line of H1 to H2. `;
        else { const s2 = await st(p); await slide(p, T, [line], [0, -100]); const s3 = await st(p);
          if (s3.sy - s2.sy < 60 || s3.sel !== null || s3.view !== s2.view) out += `${size}, arrow line: page scrolled ${s3.sy - s2.sy} px, selection ${s3.sel}. `;
          await tap(p, T, [line[0], line[1] - (s3.sy - s2.sy)]); const s4 = await st(p);
          if (s4.sel !== 'n1>n2') out += `${size}, a tap on the arrow line selected ${s4.sel}. `;
          /* a double-tap on the line opens the weight box, and it stays open (no mouse events after the taps take its focus) */
          await p.evaluate(() => setSel(null)); await p.waitForTimeout(500);
          const q = [line[0], line[1] - (s3.sy - s2.sy)];
          await T('touchStart', [q]); await T('touchEnd', []); await p.waitForTimeout(150); await T('touchStart', [q]); await T('touchEnd', []); await p.waitForTimeout(400);
          if (!(await p.evaluate(() => !!inline && inline.key === 'n1>n2' && document.activeElement === inl))) out += `${size}, a double-tap on the arrow line did not leave its weight box open. `; }
        await c.close(); }
      /* a tap that wobbles 7 px on empty drawing is still a tap: it deselects */
      { const { c, p, T } = await open(touch); await tap(p, T, await centre(p, 0)); const [x, y] = await empty(p);
        await T('touchStart', [[x, y]]); await T('touchMove', [[x + 4, y + 3]]); await T('touchMove', [[x + 7, y + 1]]); await T('touchEnd', []); await p.waitForTimeout(300);
        if ((await st(p)).sel !== null) out += `${size}: a tap that wobbles 7 px on empty drawing did not deselect. `;
        await c.close(); }
      /* a double-tap is timed from the moments the finger went down, as before: a quick tap then a held one 280 ms later adds
         a hypothesis; a tap held 300 ms then a quick one 540 ms after the first went down does not */
      for (const [what, t1, t2, t3, want] of [['quick then held', 40, 280, 520, 1], ['held then quick', 300, 540, 580, 0]]) {
        const { c, p, T } = await open(touch); const [x, y] = await empty(p), n0 = (await st(p)).n, t0 = Date.now();
        await T('touchStart', [[x, y]]); await p.waitForTimeout(t1); await T('touchEnd', []);
        await p.waitForTimeout(Math.max(0, t2 - (Date.now() - t0))); await T('touchStart', [[x + 10, y]]);
        await p.waitForTimeout(Math.max(0, t3 - (Date.now() - t0))); await T('touchEnd', []); await p.waitForTimeout(500);
        const added = (await st(p)).n - n0;
        if (added !== want) out += `${size}, double-tap ${what}: ${added} added, not ${want}. `;
        await c.close(); }
      /* a tap on empty drawing deselects; a tap on the blue dot starts a transition, a scroll from empty drawing keeps it, and a tap on H4 finishes it */
      { const { c, p, T } = await open(touch); await tap(p, T, await centre(p, 0));
        await tap(p, T, await empty(p)); if ((await st(p)).sel !== null) out += `${size}: a tap on empty drawing did not deselect. `;
        await tap(p, T, await centre(p, 0)); await tap(p, T, await dotAt(p));
        const s0 = await st(p); await slide(p, T, [await empty(p)], [0, -120]); const s1 = await st(p);
        await tap(p, T, await centre(p, 3)); const s2 = await st(p);
        if (!s0.linking || !s1.linking || s1.sy === s0.sy || s2.e !== s0.e + 1 || s2.sel !== 'n1>n4') out += `${size}, transition from a tap on the dot: started ${s0.linking}, kept through a scroll of ${s1.sy - s0.sy} px ${s1.linking}, made ${s2.e - s0.e}. `;
        const box = await p.evaluate(() => { const a = inl.getBoundingClientRect(), l = document.querySelector('#canvas [data-elabel="n1>n4"]'); if (inl.hidden || !l) return null; const b = l.getBoundingClientRect(); return Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2); });
        if (box === null || box > 20) out += `${size}, the weight box of the new transition is ${box === null ? 'not shown' : Math.round(box) + ' px from its label'}. `;
        await c.close(); }
      /* Test mode: a tap on H1 claims it; a scroll from empty drawing then scrolls the page */
      { const { c, p, T } = await open(touch); await p.evaluate(() => setMode('test')); await p.waitForTimeout(500);
        await tap(p, T, await centre(p, 0)); await p.waitForFunction(() => !animating, null, { timeout: 8000 });
        const claimed = await p.evaluate(() => T.rejected.has(G.nodes[0].id)), s0 = await st(p);
        await slide(p, T, [await empty(p)], [0, -120]); const s1 = await st(p);
        if (!claimed || s1.sy - s0.sy < 60 || s1.view !== s0.view) out += `${size}, Test mode: H1 ${claimed ? '' : 'not '}claimed, page scrolled ${s1.sy - s0.sy} px. `;
        /* in Test mode labels are not dragged, so a finger on one scrolls the page too */
        await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200);
        const lab = await p.evaluate(() => { const l = document.querySelector('#canvas [data-elabel]'); if (!l) return null; const r = l.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        if (lab) { const s2 = await st(p); await slide(p, T, [lab], [0, -120]); const s3 = await st(p);
          if (s3.sy - s2.sy < 60 || s3.view !== s2.view) out += `${size}, Test mode: a finger on an arrow's label scrolled the page ${s3.sy - s2.sy} px. `; }
        await c.close(); }
      /* two fingers never scroll: a pinch, then the last finger up 50 px, move the graph and not the page */
      { const { c, p, T } = await open(touch); const [x, y] = await empty(p), s0 = await st(p);
        await T('touchStart', [[x - 40, y, 1]]); await T('touchStart', [[x - 40, y, 1], [x + 40, y, 2]]);
        for (let i = 1; i <= 10; i++) await T('touchMove', [[x - 40 - 4 * i, y - 3 * i, 1], [x + 40 + 4 * i, y - 3 * i, 2]]); await p.waitForTimeout(100);
        const s1 = await st(p);
        await T('touchEnd', [[x - 80, y - 30, 1]]); for (let i = 1; i <= 5; i++) await T('touchMove', [[x + 80, y - 30 - 10 * i, 2]]); await p.waitForTimeout(100);
        const s2 = await st(p); await T('touchEnd', []);
        const v0 = JSON.parse(s0.view), v1 = JSON.parse(s1.view), v2 = JSON.parse(s2.view);
        if (s1.sy !== s0.sy || s2.sy !== s0.sy || s1.vv !== 1 || v1.k / v0.k < 1.9 || Math.abs((v2.cy - v1.cy) * v1.k - 50) >= 1) out += `${size}, two fingers: page scrolled ${s1.sy - s0.sy} and ${s2.sy - s0.sy} px, zoom ${v0.k.toFixed(3)} to ${v1.k.toFixed(3)}, last finger moved the graph ${((v2.cy - v1.cy) * v1.k).toFixed(1)} px. `;
        await c.close(); }
    }
    /* one finger still moves the graph: tablet sideways (wide layout), presentation mode on a phone, a mouse at 390 px */
    for (const [who, opts, present] of [['tablet sideways', { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, false], ['presentation mode', { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }, true], ['mouse at 390 px', { viewport: { width: 390, height: 664 } }, false]]) {
      const { c, p, T } = await open(opts);
      if (present) { await p.evaluate(() => enterPresent()); await p.waitForTimeout(500); }
      const at = await empty(p), s0 = await st(p);
      if (opts.hasTouch) await slide(p, T, [at], [0, -60]);
      else { await p.mouse.move(at[0], at[1]); await p.mouse.down(); await p.mouse.move(at[0], at[1] - 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300); }
      const s1 = await st(p), v0 = JSON.parse(s0.view), v1 = JSON.parse(s1.view);
      if (s1.sy !== s0.sy || Math.abs((v1.cy - v0.cy) * v0.k - 60) >= 1) out += `${who}: the graph moved ${((v1.cy - v0.cy) * v0.k).toFixed(1)} px up, the page ${s1.sy - s0.sy} px. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.11: a pinch on a real iPhone. On Niamh's iPhone (13 November) the pinch of the first build, which followed pointer
     events, only moved the graph: Safari most likely ended one finger's pointer events as the second finger landed. The
     pinch now follows touch events. This check plays the events Safari may send, made in the page: the first finger's
     pointer cancelled as the second lands, the second finger with no pointer events at all, both pointers cancelled
     (in design mode, with the last finger then moving the graph, and in presentation mode), and a finger whose element a
     redraw has taken out of the page, so that its touch events reach that element only. Playwright's WebKit has no Touch
     constructor, so this check throws there; it runs in Chromium and Firefox. */
  await step('Two fingers when the browser drops pointer events (1.4.11): the pinch zooms when the first finger\'s pointer is cancelled, when the second finger sends no pointer events, and in presentation mode with both cancelled; the last finger then moves the graph; a finger whose element a redraw took out of the page still counts', async () => {
    let out = '';
    const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
    const st = p => p.evaluate(() => ({ k: view.k, cx: view.cx, cy: view.cy, sy: scrollY }));
    const empty = p => p.evaluate(() => { const r = svg.getBoundingClientRect(); for (let y = r.top + r.height / 2; y < r.bottom - 30; y += 10) for (let x = r.left + 80; x < r.right - 80; x += 10) if ([x - 60, x, x + 60].every(u => { const el = document.elementFromPoint(u, y); return el === svg || el.id === 'gridRect'; })) return [x, y]; return null; });
    /* ops: ['down', id, x, y, pointer events?], ['cancel', id], ['move', [[id, x, y], ...], pointer events?], ['up', [ids], pointer events?], ['wait', ms]
       Each touch event goes to the element the finger first touched and lists every finger still down. */
    const play = (p, ops) => p.evaluate(async ops => {
      const T = {}, P = {}, info = {};
      const touch = id => new Touch({ identifier: id, target: T[id].el, clientX: T[id].x, clientY: T[id].y });
      const fire = (type, ids) => {
        const changed = ids.map(touch), el = T[ids[0]].el;
        if (type === 'touchend') ids.forEach(id => { T[id].gone = true; });
        const all = Object.keys(T).filter(id => !T[id].gone).map(Number).map(touch);
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: all, targetTouches: all.filter(t => t.target === el), changedTouches: changed }));
        if (type === 'touchend') ids.forEach(id => delete T[id]);
      };
      /* a pointer keeps its last place after its touch has ended */
      const ptr = (type, id) => { if (T[id]) P[id] = { el: T[id].el, x: T[id].x, y: T[id].y }; (type === 'pointerdown' ? P[id].el : svg).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 100 + id, pointerType: 'touch', isPrimary: id === 1, clientX: P[id].x, clientY: P[id].y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0 })); };
      for (const op of ops) {
        if (op[0] === 'down') { const [, id, x, y, withPtr] = op; T[id] = { el: document.elementFromPoint(x, y), x, y }; info['el' + id] = T[id].el; if (withPtr) ptr('pointerdown', id); fire('touchstart', [id]); }
        else if (op[0] === 'cancel') ptr('pointercancel', op[1]);
        else if (op[0] === 'move') { for (const [id, x, y] of op[1]) { T[id].x = x; T[id].y = y; if (op[2]) ptr('pointermove', id); } fire('touchmove', op[1].map(q => q[0])); }
        else if (op[0] === 'up') { if (op[2]) op[1].forEach(id => ptr('pointerup', id)); fire('touchend', op[1]); }
        else if (op[0] === 'wait') await new Promise(r => setTimeout(r, op[1]));
      }
      return { detached1: info.el1 ? !info.el1.isConnected : null, pinch: !!pinch, last: typeof lastFinger !== 'undefined' && !!lastFinger, pointers: fingers.size };
    }, ops);
    /* two fingers 80 px apart spread to 160 px apart */
    const spread = (x, y, n, ptr) => Array.from({ length: n }, (_, i) => ['move', [[1, x - 40 - 4 * (i + 1), y], [2, x + 40 + 4 * (i + 1), y]], ptr]);
    for (const [label, opts, present, ops] of [
      ['first pointer cancelled', phone, false, (x, y) => [['down', 1, x - 40, y, true], ['wait', 20], ['down', 2, x + 40, y, true], ['cancel', 1], ...spread(x, y, 10, true), ['up', [1, 2], true]]],
      ['no pointer events for the second finger', phone, false, (x, y) => [['down', 1, x - 40, y, true], ['wait', 20], ['down', 2, x + 40, y, false], ...spread(x, y, 10, false), ['up', [1, 2], false], ['cancel', 1]]],
      ['present, both pointers cancelled', { viewport: { width: 750, height: 342 }, hasTouch: true, isMobile: true }, true, (x, y) => [['down', 1, x - 40, y, true], ['wait', 20], ['down', 2, x + 40, y, true], ['cancel', 1], ['cancel', 2], ...spread(x, y, 10, false), ['up', [1, 2], false]]]]) {
      const { c, p } = await page144(opts);
      if (present) { await p.evaluate(() => enterPresent()); await p.waitForTimeout(500); }
      const at = await empty(p);
      if (!at) { out += `${label}: no empty drawing found. `; await c.close(); continue; }
      const s0 = await st(p), r = await play(p, ops(...at)), s1 = await st(p);
      if (Math.abs(s1.k / s0.k - 2) > 0.04 || s1.sy !== s0.sy || r.pinch || r.last || r.pointers) out += `${label}: zoom ${s0.k.toFixed(3)} to ${s1.k.toFixed(3)}, not doubled; page scrolled ${s1.sy - s0.sy} px; left over: pinch ${r.pinch}, last finger ${r.last}, pointers ${r.pointers}. `;
      await c.close();
    }
    /* both pointers cancelled, then the first finger lifts and the last finger moves 30 px: the graph moves 30 px */
    { const { c, p } = await page144(phone); const [x, y] = await empty(p);
      await play(p, [['down', 1, x - 40, y, true], ['wait', 20], ['down', 2, x + 40, y, true], ['cancel', 1], ['cancel', 2], ...spread(x, y, 10, false), ['up', [1], false]]);
      const s1 = await st(p);
      const r = await p.evaluate(([x, y]) => {
        const el = document.elementFromPoint(x, y), t = q => new Touch({ identifier: 2, target: el, clientX: q, clientY: y });
        for (let i = 1; i <= 3; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(x + 10 * i)], targetTouches: [t(x + 10 * i)], changedTouches: [t(x + 10 * i)] }));
        const mid = { cx: view.cx, last: typeof lastFinger !== 'undefined' && !!lastFinger };
        el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t(x + 30)] }));
        return Object.assign(mid, { lastAfter: typeof lastFinger !== 'undefined' && !!lastFinger, panning: svg.classList.contains('panning') });
      }, [x + 80, y]);
      const moved = (s1.cx - r.cx) * s1.k;
      if (Math.abs(moved - 30) >= 1 || !r.last || r.lastAfter || r.panning) out += `last finger after cancelled pointers: the graph moved ${moved.toFixed(1)} px, not 30; last finger ${r.last} then ${r.lastAfter}, panning class left ${r.panning}. `;
      await c.close(); }
    /* the first finger on H1: selecting it redraws the drawing, which takes the finger's element out of the page. Only that finger then moves, 40 px further out */
    { const { c, p } = await page144(phone); const [x, y] = await empty(p);
      const h = await p.evaluate(() => { const r = document.querySelector(`#canvas [data-node="${G.nodes[0].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const d0 = Math.hypot(x - h[0], y - h[1]), ux = (h[0] - x) / d0, uy = (h[1] - y) / d0, k0 = (await st(p)).k;
      const r = await play(p, [['down', 1, h[0], h[1], true], ['wait', 30], ['down', 2, x, y, true], ...Array.from({ length: 4 }, (_, i) => ['move', [[1, h[0] + ux * 10 * (i + 1), h[1] + uy * 10 * (i + 1)]], true])]);
      const k1 = (await st(p)).k, want = Math.min(3, k0 * (d0 + 40) / d0);
      if (!r.detached1) out += 'the redraw did not take the first finger\'s element out of the page, so that case was not tested. ';
      else if (Math.abs(k1 / want - 1) > 0.02) out += `element redrawn away: zoom ${k0.toFixed(3)} to ${k1.toFixed(3)}, not ${want.toFixed(3)}. `;
      await c.close(); }
    if (out) return out;
  });

  /* 1.4.11: on Niamh's iPhone (13 November) a drag down on the drawing at the very top of the page started Safari's pull to
     refresh and reloaded the page. At the top of the page a single finger on the drawing whose first move is downward now
     does nothing: its touch moves are cancelled. Headless Chromium has no pull to refresh, so the check reads whether the
     moves were cancelled. */
  await step('At the top of the page a drag down on the drawing does nothing (1.4.11): its moves are cancelled and nothing moves or is added; a drag up from the top, a sideways drag at the top and a drag down when the page is scrolled still scroll as before; a finger on H1 still drags it; presentation mode is unchanged', async () => {
    let out = '';
    const open = async (vp) => { const { c, p } = await page144({ viewport: vp, hasTouch: true, isMobile: true }); const cdp = await c.newCDPSession(p);
      await p.evaluate(() => { window.__moves = []; window.addEventListener('touchmove', e => window.__moves.push(e.defaultPrevented)); });
      return { c, p, T: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q[0], y: q[1], id: q[2] || 0 })) }) }; };
    const slide = async (p, T, at, d, n = 8) => { await p.evaluate(() => { window.__moves = []; }); await T('touchStart', [at]); for (let i = 1; i <= n; i++) await T('touchMove', [[at[0] + d[0] * i / n, at[1] + d[1] * i / n]]); await p.waitForTimeout(100); await T('touchEnd', []); await p.waitForTimeout(350); return p.evaluate(() => window.__moves.slice()); };
    const st = p => p.evaluate(() => ({ sy: scrollY, view: JSON.stringify(view), n: G.nodes.length, H1: [G.nodes[0].x, G.nodes[0].y], sel: sel ? (sel.id || sel.key) : null }));
    const empty = p => p.evaluate(() => { const r = svg.getBoundingClientRect(); for (let y = r.top + r.height / 2; y < r.bottom - 30; y += 10) for (let x = r.left + 80; x < r.right - 80; x += 10) if ([x - 60, x, x + 60].every(u => { const el = document.elementFromPoint(u, y); return el === svg || el.id === 'gridRect'; })) return [x, y]; return null; });
    const all = (m, v) => m.length > 0 && m.every(x => x === v);
    for (const [size, vp] of [['phone', { width: 390, height: 664 }], ['tablet upright', { width: 768, height: 1024 }]]) {
      /* at the top, down 80 px on empty drawing: every move cancelled, nothing moves, nothing added, nothing selected */
      { const { c, p, T } = await open(vp); const at = await empty(p), s0 = await st(p);
        const m = await slide(p, T, at, [0, 80]); const s1 = await st(p);
        if (s0.sy !== 0 || !all(m, true) || s1.sy !== 0 || s1.view !== s0.view || s1.n !== s0.n || s1.sel !== s0.sel) out += `${size}, down at the top: start ${s0.sy} px, moves cancelled ${m.join(',')}, page ${s1.sy} px, view ${s1.view === s0.view ? 'kept' : 'moved'}, hypotheses ${s0.n} to ${s1.n}, selection ${s1.sel}. `;
        /* then a tap on empty drawing still works: a double-tap adds a hypothesis */
        await T('touchStart', [at]); await T('touchEnd', []); await p.waitForTimeout(120); await T('touchStart', [at]); await T('touchEnd', []); await p.waitForTimeout(400);
        const s2 = await st(p); if (s2.n !== s0.n + 1) out += `${size}, after the drag down a double-tap added ${s2.n - s0.n} hypotheses, not 1. `;
        await c.close(); }
      /* at the top, up 150 px: the page scrolls, nothing cancelled; then down 60 px: the page scrolls back, nothing cancelled */
      { const { c, p, T } = await open(vp); const at = await empty(p), s0 = await st(p);
        const m1 = await slide(p, T, at, [0, -150]); const s1 = await st(p);
        const m2 = await slide(p, T, [at[0], at[1] - 100], [0, 60]); const s2 = await st(p);
        if (s1.sy - s0.sy < 100 || m1.some(x => x)) out += `${size}, up from the top: page scrolled ${s1.sy - s0.sy} px, moves cancelled ${m1.join(',')}. `;
        if (s1.sy - s2.sy < 30 || m2.some(x => x)) out += `${size}, down when scrolled: page scrolled back ${s1.sy - s2.sy} px, moves cancelled ${m2.join(',')}. `;
        await c.close(); }
      /* at the top, sideways first: not cancelled */
      { const { c, p, T } = await open(vp); const at = await empty(p);
        const m = await slide(p, T, at, [60, 20]); if (m.some(x => x)) out += `${size}, sideways at the top: moves cancelled ${m.join(',')}. `;
        await c.close(); }
      /* at the top, a finger on H1 drags it down 60 px, as before */
      { const { c, p, T } = await open(vp); const s0 = await st(p), k = JSON.parse(s0.view).k;
        const h = await p.evaluate(() => { const r = document.querySelector(`#canvas [data-node="${G.nodes[0].id}"] .node-body`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await slide(p, T, h, [0, 60]); const s1 = await st(p);
        if (Math.abs((s1.H1[1] - s0.H1[1]) * k - 60) >= 1 || s1.sy !== 0) out += `${size}, H1 at the top: moved ${((s1.H1[1] - s0.H1[1]) * k).toFixed(1)} px down, not 60; page ${s1.sy} px. `;
        await c.close(); }
    }
    /* presentation mode on a phone: one finger down 60 px still moves the graph */
    { const { c, p, T } = await open({ width: 390, height: 664 }); await p.evaluate(() => enterPresent()); await p.waitForTimeout(500);
      const at = await empty(p), s0 = await st(p);
      if (!at) out += 'present: no empty drawing found. ';
      else { await slide(p, T, at, [0, 60]); const s1 = await st(p), v0 = JSON.parse(s0.view), v1 = JSON.parse(s1.view);
        if (Math.abs((v0.cy - v1.cy) * v1.k - 60) >= 1) out += `present: one finger down moved the graph ${((v0.cy - v1.cy) * v1.k).toFixed(1)} px, not 60. `; }
      await c.close(); }
    if (out) return out;
  });

  /* 1.4.12: a Download button for the PNG picture, after a visitor asked for a PNG export that the Export tab already had
     (Picture (PNG), then Download). Above 640 px it sits between Fit and Present; at 640 px and narrower, in the top bar
     beside More, since the drawing's toolbar has no room there. One press saves the file the Export tab saves, with no
     preview. The hint keeps 416 px free on its right (330 up to 1.4.11), so it does not run under the wider toolbar. */
  await step('Download button (1.4.12): one press, on the button or in the More menu, saves multiplicity-graph.png, byte for byte the Export tab\'s picture, in both views, in Test mode and for an entangled graph; it sits between Fit and Present above 640 px and beside More at 640 px and narrower; the hint keeps clear of it; no extra top bar row or sideways scroll on a phone; hidden in presentation mode', async () => {
    let out = '';
    const fs = require('fs');
    const shown = (p, id) => p.evaluate(id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, id);
    const grab = async (p, sel, tap) => {
      const got = p.waitForEvent('download', { timeout: 5000 }).then(async d => ({ name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) }), () => null);
      if (tap) await p.tap(sel); else await p.click(sel);
      return got;
    };
    /* the bytes the Export tab's Download multiplicity-graph.png would save, for the graph as it is now */
    const tabBytes = async p => {
      const u = await p.evaluate(async () => { const back = activeTab; setTab('export'); await showExport('png'); const u = exportPayload; setTab(back); return u; });
      return Buffer.from(u.split(',')[1], 'base64');
    };
    const same = async (p, sel, tap, what) => {
      if (!(await shown(p, sel.slice(1)))) { out += `${what}: ${sel} is not shown. `; return; }
      const d = await grab(p, sel, tap);
      if (!d) { out += `${what}: no download. `; return; }
      if (d.name !== 'multiplicity-graph.png') out += `${what}: the file is "${d.name}". `;
      const want = await tabBytes(p);
      if (!d.bytes.equals(want)) out += `${what}: the file differs from the Export tab's picture (${d.bytes.length} and ${want.length} bytes). `;
    };
    const hint = p => p.evaluate(() => $('hintChip').hidden ? '' : $('hintText').textContent);
    { /* desktop, 1280 x 800, with a mouse */
      const { c, p } = await page144({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
      if (await shown(p, 'downloadTopBtn')) out += 'Desktop: the top bar button shows. ';
      const r = await p.evaluate(() => { const b = $('downloadBtn'); return b ? { prev: b.previousElementSibling && b.previousElementSibling.id, next: b.nextElementSibling && b.nextElementSibling.id, name: b.getAttribute('aria-label') || b.textContent, text: b.textContent.trim() } : null; });
      if (!r) out += 'Desktop: no #downloadBtn. ';
      else {
        if (r.prev !== 'zoomFit' || r.next !== 'presentBtn') out += `Desktop: the button sits between #${r.prev} and #${r.next}. `;
        if (r.text !== 'Download' || !r.name.startsWith(r.text)) out += `Desktop: the button reads "${r.text}" with the name "${r.name}". `;
        await same(p, '#downloadBtn', false, 'Desktop, Design');
        await p.click('#moreMenu > summary'); await p.waitForTimeout(150);
        await same(p, '#downloadMenuBtn', false, 'Desktop, More menu');
        if (await p.evaluate(() => $('moreMenu').open)) out += 'Desktop: the More menu stays open after its Download item. ';
        if (/Downloads/.test(await hint(p))) out += 'Desktop: the touch-screen message shows after a mouse download. ';
        await p.evaluate(() => setPlain(true)); await p.waitForTimeout(200);
        await same(p, '#downloadBtn', false, 'Desktop, Plain language');
        await p.evaluate(() => setPlain(false)); await p.waitForTimeout(200);
        await p.evaluate(() => { const ps = [0.004, 0.009, 0.011, 0.03]; G.nodes.forEach((n, i) => { n.p = String(ps[i] || 0.5); }); setMode('test'); });
        await p.waitForTimeout(300);
        await p.evaluate(() => { const id = rejectableIds(T.st, pOf, G.alpha)[0]; if (id) tryReject(id); });
        await p.waitForTimeout(1800);
        if (!(await p.evaluate(() => T && T.st.ids.length < G.nodes.length))) out += 'Desktop, Test: nothing was rejected before the download. ';
        await same(p, '#downloadBtn', false, 'Desktop, Test mode');
        await p.evaluate(() => setMode('design')); await p.waitForTimeout(300);
        await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(400);
        await same(p, '#downloadBtn', false, 'Desktop, entangled graph');
        /* the hint and the toolbar never overlap */
        await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(300);
        for (const [w, h] of [[641, 900], [768, 1024], [1024, 768], [1280, 800], [1366, 768], [1440, 900], [1920, 1080]]) {
          await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
          const o = await p.evaluate(() => { const hc = $('hintChip'); if (hc.hidden) return 'hidden'; const a = hc.getBoundingClientRect(), z = document.querySelector('.zoom').getBoundingClientRect(); return !(a.right <= z.left || a.left >= z.right || a.bottom <= z.top || a.top >= z.bottom) ? `overlap (hint right ${Math.round(a.right)}, toolbar left ${Math.round(z.left)})` : ''; });
          if (o === 'hidden') out += `${w} px: the hint is hidden, so the overlap was not checked. `;
          else if (o) out += `${w} px: ${o}. `;
          if (!(await shown(p, 'downloadBtn'))) out += `${w} px: the toolbar button is hidden. `;
        }
        /* an empty drawing: no download, and a message */
        await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(200);
        await p.evaluate(() => { $('clearYes').click(); }); await p.waitForTimeout(300);
        const d = await (async () => { const got = p.waitForEvent('download', { timeout: 1500 }).then(() => true, () => false); await p.click('#downloadBtn'); return got; })();
        if (d) out += 'Empty drawing: a file was downloaded. ';
        if ((await hint(p)) !== 'Add some hypotheses first.') out += `Empty drawing: the hint reads "${await hint(p)}". `;
        await p.evaluate(() => loadGraph(templateJSON('holm'))); await p.waitForTimeout(300);
        await p.evaluate(() => enterPresent()); await p.waitForTimeout(400);
        if ((await shown(p, 'downloadBtn')) || (await shown(p, 'downloadTopBtn'))) out += 'Presentation mode: a Download button shows. ';
      }
      await c.close();
    }
    { /* phone held upright, 390 x 844, touch */
      const { c, p } = await page144({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true });
      if (await shown(p, 'downloadBtn')) out += 'Phone: the toolbar button shows. ';
      const prev = await p.evaluate(() => { const b = $('downloadTopBtn'); return b ? b.previousElementSibling && b.previousElementSibling.id : null; });
      if (prev !== 'moreMenu') out += `Phone: the top bar button comes after #${prev}. `;
      await same(p, '#downloadTopBtn', true, 'Phone');
      await p.tap('#moreMenu > summary'); await p.waitForTimeout(200);
      await same(p, '#downloadMenuBtn', true, 'Phone, More menu');
      const t = await hint(p);
      if (t !== 'Look for multiplicity-graph.png in Downloads (on an iPhone or iPad, in the Files app).') out += `Phone: the message reads "${t}". `;
      for (const w of [390, 375, 360, 320]) {
        await p.setViewportSize({ width: w, height: 740 }); await p.waitForTimeout(250);
        const r = await p.evaluate(() => { const tb = document.querySelector('.topbar'), b = $('downloadTopBtn'); if (!b) return { extra: 0, wide: document.documentElement.scrollWidth - innerWidth }; const h1 = tb.getBoundingClientRect().height; b.style.display = 'none'; const h0 = tb.getBoundingClientRect().height; b.style.display = ''; return { extra: Math.round(h1 - h0), wide: document.documentElement.scrollWidth - innerWidth }; });
        if (w >= 360 && r.extra) out += `${w} px: the button adds ${r.extra} px to the top bar. `;
        if (r.wide > 0) out += `${w} px: the page scrolls ${r.wide} px sideways. `;
      }
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
      if (await shown(p, 'downloadTopBtn')) {
        await p.evaluate(() => { URL.createObjectURL = () => { throw new Error('blocked'); }; });
        await p.tap('#downloadTopBtn'); await p.waitForTimeout(400);
        const t2 = await hint(p);
        if (t2 !== 'The picture could not be saved here. Open the Export tab, press Picture (PNG), then touch and hold the picture to save it.') out += `Phone, failed download: the message reads "${t2}". `;
      }
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.12, Niamh's choice D4 (b): with the Download button the toolbar is wider, so on a drawing narrower than 660 px the
     hint goes under the toolbar, across the drawing, as on a phone, and Fit leaves room for it. Beside the toolbar it would
     be under 244 px wide and cover H1 on an iPad held sideways. On a wider drawing it stays beside the toolbar. */
  await step('Hint on a narrow drawing (1.4.12): below 660 px of drawing the hint sits under the toolbar and covers no hypothesis, in Design and Test mode and after a resize; on a wider drawing it sits beside the toolbar; the toolbar and the hint never overlap', async () => {
    let out = '';
    const look = p => p.evaluate(() => {
      const hc = $('hintChip'), z = document.querySelector('.zoom').getBoundingClientRect(), a = hc.getBoundingClientRect();
      const covered = G.nodes.filter(n => { const r = document.querySelector(`#canvas [data-node="${n.id}"] .node-body`).getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el && el.closest('#hintChip'); }).map(n => n.label);
      return { hidden: hc.hidden, below: a.top >= z.bottom - 0.5, beside: Math.abs(a.top - z.top) < 2 && a.right <= z.left + 0.5, overlap: !(a.right <= z.left || a.left >= z.right || a.bottom <= z.top || a.top >= z.bottom), covered, drawW: Math.round(svg.getBoundingClientRect().width) };
    });
    const expect = async (p, what, wantBelow) => {
      const r = await look(p);
      if (r.hidden) { out += `${what}: the hint is hidden. `; return; }
      if (wantBelow && !r.below) out += `${what} (drawing ${r.drawW} px): the hint is not under the toolbar. `;
      if (!wantBelow && !r.beside) out += `${what} (drawing ${r.drawW} px): the hint is not beside the toolbar. `;
      if (r.overlap) out += `${what}: the hint and the toolbar overlap. `;
      if (wantBelow && r.covered.length) out += `${what}: the hint covers ${r.covered.join(', ')}. `;
    };
    for (const [w, h, touch, below] of [[1440, 900, false, false], [1280, 800, false, false], [1100, 800, false, false], [1024, 768, true, true], [1000, 800, false, true], [901, 800, false, true], [720, 900, false, false], [680, 900, false, true], [390, 844, true, true]]) {
      const { c, p } = await page144(Object.assign({ viewport: { width: w, height: h } }, touch ? { hasTouch: true, isMobile: true } : {}));
      await expect(p, `${w} px, Design`, below);
      if (w === 1024) {
        await p.evaluate(() => { const ps = [0.004, 0.009, 0.011, 0.03]; G.nodes.forEach((n, i) => { n.p = String(ps[i] || 0.5); }); setMode('test'); });
        await p.waitForTimeout(500);
        await expect(p, '1024 px, Test', true);
      }
      await c.close();
    }
    { /* a window narrowed from 1280 to 1000 px, then widened again: the hint moves under the toolbar and back */
      const { c, p } = await page144({ viewport: { width: 1280, height: 800 } });
      await p.setViewportSize({ width: 1000, height: 800 }); await p.waitForTimeout(400);
      await expect(p, 'narrowed to 1000 px', true);
      await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400);
      await expect(p, 'widened to 1280 px', false);
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.12, Niamh's choice D7: on the smallest phones the drawing's toolbar was 4 px wider than the drawing at 320 px (an
     iPhone SE, first generation), so the edge of Arrange was cut off (found while measuring for the Download button, 16
     November). Below 360 px the toolbar's gaps and side padding are smaller; 360 px and wider are as in 1.4.11.
     At 360 px and wider the check reads the gaps and the side padding, not the toolbar's width: the width depends on how
     each Chromium version measures text (285 px in Chromium 153, 290 px in Chromium 129 on the automatic checks). */
  await step('Toolbar on the smallest phones (1.4.12): at 320 to 359 px the drawing\'s toolbar fits inside the drawing on one row with every button at least 24 px wide; at 360 px and wider it is as in 1.4.11', async () => {
    let out = '';
    for (const w of [320, 340, 359, 360, 390]) {
      const { c, p } = await page144({ viewport: { width: w, height: 700 }, hasTouch: true, isMobile: true });
      const r = await p.evaluate(() => {
        const z = document.querySelector('.zoom'), zr = z.getBoundingClientRect(), wr = document.querySelector('.canvas-wrap').getBoundingClientRect();
        const bs = [...z.querySelectorAll(':scope > .btn, :scope > details > summary')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
        return { inside: zr.left >= wr.left + 1 && zr.right <= wr.right - 1, rows: new Set(bs.map(b => Math.round(b.top))).size, narrowest: Math.min(...bs.map(b => b.width)), gap: getComputedStyle(z).columnGap,
          pads: [...new Set([...z.querySelectorAll(':scope > .btn.small:not(.icon)')].filter(e => e.getClientRects().length).map(e => { const s = getComputedStyle(e); return s.paddingLeft + ' ' + s.paddingRight; }))].join(', ') };
      });
      if (!r.inside) out += `${w} px: the toolbar runs past the drawing's edge. `;
      if (r.rows !== 1) out += `${w} px: the toolbar takes ${r.rows} rows. `;
      if (r.narrowest < 24) out += `${w} px: a button is ${r.narrowest.toFixed(1)} px wide. `;
      if (w >= 360 && (r.gap !== '6px' || r.pads !== '9px 9px')) out += `${w} px: the toolbar has gaps of ${r.gap} and side padding of ${r.pads}, not 6px and 9px 9px as in 1.4.11. `;
      await c.close();
    }
    if (out) return out;
  });

  /* 1.4.13: accessibility fixes from the site audit of 13 November (axe-core 4.14.0, every tab, both views, light and dark).
     Contrast is worked out in the page: the text colour with its alpha and every ancestor's opacity, laid over the first
     background that is not transparent, then the WCAG 2.2 formula. */
  const contrastOf = (p, ids) => p.evaluate(ids => {
    const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    return ids.map(id => {
      const el = document.getElementById(id);
      let a = 1; for (let e = el; e; e = e.parentElement) a *= Number(getComputedStyle(e).opacity);
      const fg = rgb(getComputedStyle(el).color); if (fg.length > 3) a *= fg[3];
      let bg = null; for (let e = el; e && !bg; e = e.parentElement) { const v = rgb(getComputedStyle(e).backgroundColor); if (v.length === 3 || v[3] > 0) bg = v.slice(0, 3); }
      bg = bg || [255, 255, 255];
      const mix = fg.slice(0, 3).map((v, i) => a * v + (1 - a) * bg[i]), L1 = lum(mix), L2 = lum(bg);
      return [id, (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)];
    });
  }, ids);

  await step('Footer contrast (1.4.13): the version and Self-test buttons reach 4.5 to 1 in the cream, white and dark themes, and on Auto with the system set to light or dark', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    for (const skin of ['cream', 'white', 'dark']) {
      await p.evaluate(s => { document.documentElement.dataset.skin = s; }, skin); await p.waitForTimeout(50);
      for (const [id, cr] of await contrastOf(p, ['versionBtn', 'debugBtn'])) if (!(cr >= 4.5)) out += `${skin}: #${id} ${cr.toFixed(2)} to 1. `;
    }
    await p.evaluate(() => { delete document.documentElement.dataset.skin; });
    for (const scheme of ['light', 'dark']) {
      await p.emulateMedia({ colorScheme: scheme }); await p.waitForTimeout(50);
      for (const [id, cr] of await contrastOf(p, ['versionBtn', 'debugBtn'])) if (!(cr >= 4.5)) out += `Auto, system ${scheme}: #${id} ${cr.toFixed(2)} to 1. `;
    }
    await c.close();
    if (out) return out;
  });

  await step('Tab icon (1.4.13, 1.4.14): the head has an SVG icon and a 32 px PNG copy, both written into the page as data: addresses; from 1.4.14 also a 64 px favicon.png and a 180 px apple-touch-icon.png beside the page, since Safari does not use data: icons; every icon loads and draws the blue square with the white logo', async () => {
    const r = await ev(async () => {
      const links = [...document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')];
      const load = src => new Promise(res => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => res(null); im.src = src; });
      const out = [];
      for (const l of links) out.push({ rel: l.rel, type: l.type, sizes: l.getAttribute('sizes'), data: l.href.startsWith('data:'), href: l.href.startsWith('data:') ? 'data:' : l.getAttribute('href'), size: await load(l.href) });
      return out;
    });
    const icons = r.filter(x => x.rel === 'icon'), inPage = icons.filter(x => x.data);
    const svg = inPage.find(x => x.type === 'image/svg+xml'), png = inPage.find(x => x.type === 'image/png');
    if (inPage.length !== 2 || !svg || !png) return 'icons written into the page: ' + JSON.stringify(r);
    if (!svg.size || !svg.size[0]) return 'the SVG icon does not load';
    if (!png.size || png.size[0] !== 32 || png.size[1] !== 32 || png.sizes !== '32x32') return 'the PNG icon: ' + JSON.stringify(png);
    /* 1.4.14: the two files beside the page, for Safari */
    const fav = icons.filter(x => !x.data), touch = r.filter(x => x.rel === 'apple-touch-icon');
    if (fav.length !== 1 || fav[0].href !== 'favicon.png' || fav[0].type !== 'image/png' || fav[0].sizes !== '64x64') return 'the favicon.png link: ' + JSON.stringify(fav);
    if (touch.length !== 1 || touch[0].href !== 'apple-touch-icon.png' || touch[0].data) return 'the apple-touch-icon.png link: ' + JSON.stringify(touch);
    if (!fav[0].size || fav[0].size[0] !== 64 || fav[0].size[1] !== 64) return 'favicon.png does not load at 64 x 64: ' + JSON.stringify(fav[0].size);
    if (!touch[0].size || touch[0].size[0] !== 180 || touch[0].size[1] !== 180) return 'apple-touch-icon.png does not load at 180 x 180: ' + JSON.stringify(touch[0].size);
    /* the files are drawn from their bytes, since a file: picture would taint the canvas */
    const fsm = require('fs'), dir = path.dirname(FILE.replace('file://', '')), files = {};
    for (const f of ['favicon.png', 'apple-touch-icon.png']) {
      const fp = path.join(dir, f);
      if (!fsm.existsSync(fp)) return f + ' is missing beside the page';
      files[f] = 'data:image/png;base64,' + fsm.readFileSync(fp).toString('base64');
    }
    /* what each icon draws at 32 px: the page's blue near the top edge, and white lines (from 1.4.22 the three hypotheses and their arrows) */
    const px = await ev(async files => {
      const res = {};
      const all = [...document.head.querySelectorAll('link[rel="icon"]')].filter(l => l.href.startsWith('data:')).map(l => [l.type, l.href]).concat(Object.entries(files));
      for (const [name, src] of all) {
        const im = new Image(); await new Promise(r => { im.onload = r; im.onerror = r; im.src = src; });
        const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
        try {
          g.drawImage(im, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data;
          let white = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] > 230 && d[i + 2] > 230 && d[i + 3] > 230) white++;
          const k = (3 * 32 + 24) * 4; res[name] = { blue: [d[k], d[k + 1], d[k + 2], d[k + 3]], white };
        } catch (e) { res[name] = { err: String(e) }; }
      }
      return res;
    }, files);
    if (Object.keys(px).length !== 4) return 'icons drawn: ' + Object.keys(px).join(', ');
    let out = '';
    for (const [type, v] of Object.entries(px)) {
      if (v.err) { out += `${type}: ${v.err}. `; continue; }
      if (!(Math.abs(v.blue[0] - 0x1C) <= 6 && Math.abs(v.blue[1] - 0x5A) <= 6 && Math.abs(v.blue[2] - 0x88) <= 6 && v.blue[3] > 240)) out += `${type}: the pixel at (24, 3) is ${v.blue}, not the blue #1C5A88. `;
      if (!(v.white >= 30)) out += `${type}: only ${v.white} white pixels. `;
    }
    if (out) return out;
  });

  await step('Table corners (1.4.13): the top-left header cell of every matrix table has words for screen readers only and is no wider than the row labels below it, in the Matrix tab (an ordinary and an entangled graph), the Test tab with the parametric test, and the Power and Optimise tabs', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    /* wideBy: how much wider the first column is than its widest row label with padding and borders; hidden words must add nothing */
    const corners = tab => p.evaluate(tab => [...document.querySelectorAll(`#tab-${tab} table.mx`)].map(t => {
      const th = t.querySelector('thead tr').firstElementChild, sp = th.querySelector('.sr-only'), r = sp ? sp.getBoundingClientRect() : null;
      let need = 0;
      for (const tr of t.querySelectorAll('tbody tr')) {
        const cell = tr.firstElementChild, cs = getComputedStyle(cell), rg = document.createRange(); rg.selectNodeContents(cell);
        need = Math.max(need, rg.getBoundingClientRect().width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth));
      }
      return { tag: th.tagName, words: th.textContent.trim(), hidden: !!sp && sp.textContent.trim() === th.textContent.trim() && r.width <= 1 && r.height <= 1, wideBy: Math.round(th.getBoundingClientRect().width - need) };
    }), tab);
    const look = async (key, tab, want) => {
      const cs = await corners(tab);
      if (cs.length !== want.length) { out += `${key}: ${cs.length} matrix tables, not ${want.length}. `; return; }
      cs.forEach((x, i) => {
        if (x.tag !== 'TH' || x.words !== want[i] || !x.hidden) out += `${key} table ${i + 1}: ${JSON.stringify(x)}, not "${want[i]}" for screen readers only. `;
        if (x.wideBy > 2) out += `${key} table ${i + 1}: the first column is ${x.wideBy} px wider than its row labels need. `;
      });
    };
    await p.evaluate(() => setTab('matrix')); await p.waitForTimeout(150);
    await look('Matrix tab', 'matrix', ['Weights', 'From (rows), to (columns)']);
    await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(200);
    await p.evaluate(() => setTab('matrix')); await p.waitForTimeout(150);
    const ent = await corners('matrix');
    if (!ent.length || ent[0].words !== 'Component weights' || !ent[0].hidden) out += `entangled Matrix tab, first table: ${JSON.stringify(ent[0])}. `;
    if (ent.some(x => !x.words || !x.hidden)) out += `entangled Matrix tab: a corner without hidden words ${JSON.stringify(ent)}. `;
    await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(200);
    await p.evaluate(() => setTab('test')); await p.waitForTimeout(150);
    await p.evaluate(() => { const d = document.getElementById('det-testtype'); if (!d.open) d.querySelector('summary').click(); }); await p.waitForTimeout(100);
    await p.selectOption('#testType', 'parametric'); await p.waitForTimeout(200);
    await look('Test tab, parametric', 'test', ['Correlation']);
    await p.evaluate(() => setTab('power')); await p.waitForTimeout(200);
    await look('Power tab', 'power', ['Correlation']);
    await p.evaluate(() => setTab('optimise')); await p.waitForTimeout(200);
    await look('Optimise tab', 'optimise', ['Correlation']);
    await c.close();
    if (out) return out;
  });

  await step('Skip to the drawing (1.4.13): the first Tab press focuses the skip button and shows it, in every theme at 4.5 to 1 or more, and a second Tab hides it again; Enter (or Space) moves focus to the first hypothesis, or on an empty drawing to the first card of the start panel, and keeps the share address; hidden until focused and in presentation mode; the same words in both views; at 390 px it fits the screen beside the top bar\'s Download button and moves nothing', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(FILE); await p.waitForTimeout(500);
    const box = (pg = p) => pg.evaluate(() => { const e = document.getElementById('skipToDrawing'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, left: r.left, right: r.right, shown: e.getClientRects().length > 0, text: e.textContent.trim(), focused: document.activeElement === e }; });
    let out = '';
    const b0 = await box(); if (!b0) { await c.close(); return 'no #skipToDrawing'; }
    if (b0.w > 1 || b0.h > 1) out += `seen before any key: ${b0.w}x${b0.h}. `;
    const hash0 = await p.evaluate(() => location.hash);
    await p.keyboard.press('Tab'); await p.waitForTimeout(80);
    const b1 = await box();
    if (!b1.focused) out += `the first Tab focused ${await p.evaluate(() => document.activeElement.id || document.activeElement.tagName)}. `;
    if (!(b1.w > 60 && b1.h > 20 && b1.top >= 0 && b1.left >= 0 && b1.top + b1.h <= 900)) out += `on focus: ${JSON.stringify(b1)}. `;
    if (b1.text !== 'Skip to the drawing') out += `words "${b1.text}". `;
    for (const skin of ['cream', 'white', 'dark']) {
      await p.evaluate(s => { document.documentElement.dataset.skin = s; }, skin); await p.waitForTimeout(50);
      const [[, cr]] = await contrastOf(p, ['skipToDrawing']); if (!(cr >= 4.5)) out += `${skin}: contrast ${cr.toFixed(2)} to 1. `;
    }
    await p.evaluate(() => { delete document.documentElement.dataset.skin; });
    /* a second Tab moves on and hides it again */
    await p.keyboard.press('Tab'); await p.waitForTimeout(80);
    const bt = await box(); if (bt.focused || bt.w > 1 || bt.h > 1) out += `after a second Tab: ${JSON.stringify(bt)}. `;
    await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(80);
    if (!(await box()).focused) out += 'Shift+Tab did not come back to it. ';
    /* with a dialog open (Help), the focused button stays under the dialog's overlay */
    await p.evaluate(() => document.getElementById('helpBtn').click()); await p.waitForTimeout(150);
    await p.evaluate(() => document.getElementById('skipToDrawing').focus()); await p.waitForTimeout(50);
    const over = await p.evaluate(() => { const e = document.getElementById('skipToDrawing'), r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { modal: !document.getElementById('modal').hidden, onTop: top === e || e.contains(top) }; });
    if (!over.modal) out += 'Help did not open. '; else if (over.onTop) out += 'with Help open, the skip button shows on top of the dialog. ';
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    if (await p.evaluate(() => !document.getElementById('modal').hidden)) await p.evaluate(() => { const m = document.getElementById('modal'); const x = m.querySelector('button'); if (x) x.click(); });
    await p.evaluate(() => document.getElementById('skipToDrawing').focus()); await p.waitForTimeout(50);
    await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    const to = await p.evaluate(() => { const a = document.activeElement; return { first: a === document.querySelector('#world [data-node]'), node: a.dataset ? a.dataset.node || '' : '', hash: location.hash }; });
    if (!to.first) out += `Enter focused ${JSON.stringify(to.node)}, not the first hypothesis. `;
    if (!hash0.startsWith('#g1') || to.hash !== hash0) out += `share address ${hash0.slice(0, 8)}... became ${to.hash.slice(0, 8)}... `;
    const b2 = await box(); if (b2.w > 1 || b2.h > 1) out += `still seen after Enter: ${b2.w}x${b2.h}. `;
    /* an empty drawing: the first card of the start panel */
    await p.evaluate(() => document.getElementById('clearYes').click()); await p.waitForTimeout(150);
    await p.evaluate(() => document.getElementById('skipToDrawing').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    if (!(await p.evaluate(() => document.activeElement === document.querySelector('#starterGrid .start-card')))) out += `empty drawing: Enter focused ${await p.evaluate(() => document.activeElement.className || document.activeElement.tagName)}, not the first start card. `;
    /* presentation mode hides it; the clinician view keeps its words */
    await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(200);
    await p.evaluate(() => enterPresent()); await p.waitForTimeout(300);
    if ((await box()).shown) out += 'shown in presentation mode. ';
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.evaluate(() => setPlain(true)); await p.waitForTimeout(100);
    const b3 = await box(); if (b3.text !== 'Skip to the drawing' || !b3.shown) out += `clinician view: ${JSON.stringify(b3)}. `;
    await c.close();
    /* 390 px (1.4.12 top bar with its Download button): the focused button fits the screen and moves nothing */
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }); const q = await c2.newPage();
    q.on('pageerror', e => errs.push(e.message));
    await q.goto(FILE); await q.waitForTimeout(500);
    const bar = () => q.evaluate(() => { const t = document.querySelector('.topbar').getBoundingClientRect(), d = document.getElementById('downloadTopBtn').getBoundingClientRect(); return { h: Math.round(t.height), dl: [Math.round(d.left), Math.round(d.top)], dlShown: document.getElementById('downloadTopBtn').getClientRects().length > 0 }; });
    const before = await bar();
    await q.keyboard.press('Tab'); await q.waitForTimeout(80);
    const n1 = await box(q), after = await bar();
    if (!n1.focused || !(n1.w > 60 && n1.left >= 0 && n1.right <= 390 && n1.top >= 0)) out += `390 px, on focus: ${JSON.stringify(n1)}. `;
    if (!before.dlShown || JSON.stringify(before) !== JSON.stringify(after)) out += `390 px: the top bar moved, ${JSON.stringify(before)} to ${JSON.stringify(after)}. `;
    await q.keyboard.press('Space'); await q.waitForTimeout(100);
    if (!(await q.evaluate(() => document.activeElement === document.querySelector('#world [data-node]')))) out += '390 px: Space did not focus the first hypothesis. ';
    if (await q.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) out += '390 px: the page scrolls sideways. ';
    await c2.close();
    if (errs.length) out += `page errors: ${errs.join('; ')}. `;
    if (out) return out;
  });

  /* 1.4.15, fault 2 of the literature review of 20 November: with two-sided p-values the Bonferroni step-through rejects a
     small p-value whichever way the effect goes and passes its level on. Up to 1.4.14 the two-sided warning showed for closed
     tests only, and the plain-language opening spoke of "claiming at least one success" (W19). */
  await step('Two-sided p-values with the Bonferroni step-through (1.4.15): a warning line in the Test tab only for Bonferroni with two-sided p-values, in both views and in Test mode, not in What-if mode or for a closed test; the plain opening speaks of an effect in either direction only when two-sided', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    const warn = async () => { await p.click('#tabbtn-test'); await p.waitForTimeout(120); return (await p.locator('#tab-test [data-warn="two-sided"]').allInnerTexts()).join(' | '); };
    const opening = async () => (await p.locator('#tab-test .plain p').allInnerTexts()).find(t => t.startsWith('The trial asks')) || '';
    await p.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('holm')); G.nodes.forEach((n, i) => { n.p = ['0.01', '0.04', '0.03'][i] || '0.5'; }); renderAll(); });
    if (await warn()) out += 'one-sided Bonferroni shows the warning. ';
    await p.selectOption('#sidedSelect', 'two'); await p.waitForTimeout(150);
    let w = await warn();
    if (!/cannot see the direction of an effect/.test(w) || !/enter 1 for a hypothesis whose estimate does not favour treatment/.test(w)) out += `statistician view: "${w}". `;
    await p.click('#tab-test [data-action="enter-test"]'); await p.waitForTimeout(200);
    if (!/cannot see the direction/.test(await warn())) out += 'not shown in Test mode. ';
    await p.evaluate(() => { manual = true; renderAll(); }); await p.waitForTimeout(100);
    if (await warn()) out += 'shown in What-if mode. ';
    await p.evaluate(() => { manual = false; renderAll(); });
    await p.click('[data-action="exit-test"]'); await p.waitForTimeout(150);
    await p.evaluate(() => { G.test.type = 'simes'; renderAll(); });
    if (await warn()) out += 'shown for the closed Simes test. ';
    if (!(await p.locator('#tab-test [data-warn="closed"]').count())) out += 'the closed-test two-sided line is gone. ';
    await p.evaluate(() => { G.test.type = 'bonferroni'; setPlain(true, true); renderAll(); });
    w = await warn();
    if (!/either direction/.test(w) || !/"one direction"/.test(w) || /hypothes|reject|\blevel\b|α|alpha|two-sided p|one-sided p/i.test(w)) out += `clinician view: "${w}". `;
    const o2 = await opening();
    if (!/wrongly finding at least one effect, in either direction/.test(o2) || !/counts as a success only if its effect favours the treatment/.test(o2)) out += `two-sided opening: "${o2}". `;
    await p.selectOption('#sidedSelect', 'one'); await p.waitForTimeout(150);
    if (await warn()) out += 'clinician view, one-sided: still shown. ';
    const o1 = await opening();
    if (!/wrongly claiming at least one success across all of them/.test(o1) || /either direction/.test(o1)) out += `one-sided opening: "${o1}". `;
    await c.close();
    if (out) return out;
  });

  /* 1.4.15, fault 4 of the literature review of 20 November: with two-sided p-values the two-sided Simes test of two
     hypotheses controls the error rate at any correlation (Huque, 2016, section 5.2; Lawrence, 2019, p. 1335). Up to 1.4.14
     the negative-correlation warning showed for two-sided p-values too, with the one-sided words. */
  await step('Simes negative-correlation warning with two-sided p-values (1.4.15): none for two hypotheses or groups of two; a softer line for three or more; the one-sided warning unchanged', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    const warns = async () => { await p.click('#tabbtn-test'); await p.waitForTimeout(120); return (await p.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | '); };
    /* two hypotheses: Holm (2), weighted Simes, Power tab correlation -0.5 */
    await p.evaluate(() => { setPlain(false, true); loadGraph(generatedTemplate('holm', 2)); G.sided = 'two'; G.test.type = 'simes'; SIM.useMatrix = false; SIM.rho = '-0.5'; renderAll(); });
    let w = await warns(); if (/Negative correlation|correlation is/.test(w)) out += `two hypotheses, two-sided: "${w}". `;
    await p.evaluate(() => { G.sided = 'one'; renderAll(); });
    w = await warns(); if (!/Samuel-Cahn/.test(w) || !/needs non-negative correlations/.test(w)) out += `two hypotheses, one-sided: "${w}". `;
    /* three hypotheses */
    await p.evaluate(() => { loadGraph(generatedTemplate('holm', 3)); G.sided = 'two'; G.test.type = 'simes'; renderAll(); });
    w = await warns();
    if (!/−0\.5 for every pair/.test(w) || !/With two-sided p-values and three or more hypotheses, control under negative correlation is not proved in general\. No excess has been found for normal statistics\./.test(w) || /Samuel-Cahn|can exceed/.test(w)) out += `three hypotheses, two-sided: "${w}". `;
    /* Simes within groups: groups of two, then a group of three */
    await p.evaluate(() => { loadGraph(templateJSON('parallel')); G.sided = 'two'; G.test.type = 'simes-groups'; G.nodes.forEach((n, i) => { n.group = i < 2 ? 'primary' : 'secondary'; }); renderAll(); });
    w = await warns(); if (/Negative correlation|correlation is/.test(w)) out += `groups of two, two-sided: "${w}". `;
    await p.evaluate(() => { G.nodes.forEach((n, i) => { n.group = i < 3 ? 'primary' : 'secondary'; }); renderAll(); });
    w = await warns(); if (!/three or more hypotheses in a group, control under negative correlation is not proved/.test(w)) out += `group of three, two-sided: "${w}". `;
    await c.close();
    if (out) return out;
  });

  /* 1.4.16, optional wording fixes W7, W10, W12 and W13 of the literature review of 20 November: the About line on
     two-sided p-values (Asikanius et al., 2026, pp. 9-10), the correlation for two partly overlapping populations
     (Luschei and Brannath, 2026b, p. 3), the parametric line of the Help dialog (Xi et al., 2017, p. 920), and Hommel
     and Hochberg in the Simes help (Bretz et al., 2011, p. 906; Dmitrienko, Tamhane and Bretz, 2009, p. 67).
     1.4.17, review points 8 and 10: "centred at zero when the effects are zero" (Xi et al., 2017, p. 920), and the
     same ratio of treated to control patients in every part (Luschei and Brannath, 2026a, eq. 4, p. 3) */
  await step('Help lines from the literature review (1.4.16): About runs the graph twice for two-sided statements; the correlation note gives the overlap formula; Help says centred at zero; the Simes help names Hommel and Hochberg; the new references', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { setPlain(false, true); loadGraph(generatedTemplate('holm', 3)); G.test.type = 'simes'; renderAll(); });
    await p.click('#tabbtn-test'); await p.waitForTimeout(150);
    await p.evaluate(() => { const d = document.getElementById('det-testtype'); if (d) d.open = true; }); await p.waitForTimeout(100);
    const t = await p.locator('#tab-test').innerText();
    if (!/On an equal-weight Holm graph the closed Simes test is Hommel's procedure \(Hommel, 1988; Bretz et al\., 2011, p\. 906\)\. Hochberg's step-up procedure is not built in\. It equals Hommel's for two hypotheses and never rejects more \(Hochberg, 1988; Dmitrienko, Tamhane and Bretz, 2009, p\. 67\)\./.test(t)) out += 'Simes help: Hommel and Hochberg sentences missing. ';
    await p.click('#tabbtn-power'); await p.waitForTimeout(150);
    /* from 1.4.19 the correlation help sits in the closed section "What to enter" */
    await p.evaluate(() => { const d = document.getElementById('det-corrhelp'); if (d) d.open = true; }); await p.waitForTimeout(100);
    const pw = await p.locator('#tab-power').innerText();
    if (!/For the same test in two populations that partly overlap, with shares π₁ of the sample only in the first, π₂ only in the second and π₁₂ in both, it is π₁₂ \/ √\(\(π₁ \+ π₁₂\)\(π₂ \+ π₁₂\)\)\. This also assumes a common variance and the same ratio of treated to control patients in every part \(Luschei and Brannath, 2026a, eq\. 4, p\. 3; 2026b, p\. 3\)\./.test(pw)) out += 'correlation note: overlap sentence missing. ';
    if (!/before any adjustment \(Luschei and Brannath, 2026a\)/.test(pw)) out += 'correlation note: 2026a missing. ';
    await p.evaluate(() => document.getElementById('helpBtn').click()); await p.waitForTimeout(150);
    const h = await p.locator('#modalBody').innerText();
    if (!/needs one-sided p-values whose statistics are multivariate normal, centred at zero when the effects are zero, with the correlations you enter \(Xi et al\., 2017, p\. 920; gMCP manual\)/.test(h)) out += 'Help: parametric line. ';
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    await p.evaluate(() => document.getElementById('aboutBtn').click()); await p.waitForTimeout(150);
    const a = await p.locator('#modalBody').innerText();
    if (!/For two-sided statements, run the graph twice on one-sided p-values, once for benefit and once for harm, each at α\/2 \(Asikanius et al\., 2026, pp\. 9–10\)\./.test(a)) out += 'About: two-sided sentence. ';
    for (const r of ['Hommel G (1988). A stagewise rejective', 'Hochberg Y (1988). A sharper Bonferroni', 'Dmitrienko A, Tamhane AC, Bretz F, eds (2009)', 'Luschei R, Brannath W (2026a). Family-wise', 'Eq. 4 (p. 3) gives the correlation of the tests from the number of patients in each part and arm.', 'Luschei R, Brannath W (2026b). Multiple type I error concepts', 'Algorithm 1* (Fig. 1, p. 423), the sharper Rüger-based procedure (Remark 6, p. 424)']) if (!a.includes(r)) out += `About: reference "${r}" missing. `;
    await c.close();
    if (out) return out;
  });

  /* 1.4.16, optional wording fix W24 of the literature review of 20 November (Dmitrienko and Tamhane, 2007, p. 175), and
     the references that W22 to W24 cite */
  await step('Adjusted p-values help and references from the literature review (1.4.16): the Bonferroni adjusted p-values section warns about "modified" adjusted p-values; About lists the seven papers the template notes cite', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('parallel')); G.alpha = 0.05; G.nodes.forEach((n, i) => { n.w = Q.parse(['9/10', '1/10', '0', '0'][i]); n.p = ['0.048', '0.003', '0.026', '0.002'][i]; }); renderAll(); });
    await p.click('#tabbtn-test'); await p.waitForTimeout(150);
    if (!(await p.locator('#det-adj').count())) out += 'adjusted p-values section missing. ';
    else {
      await p.evaluate(() => { document.getElementById('det-adj').open = true; }); await p.waitForTimeout(100);
      const t = await p.locator('#det-adj').innerText();
      if (!/exactly when its adjusted p-value is at most α \(Bretz et al\., 2009\)\. Some gatekeeping papers print a “modified” adjusted p-value that is valid only at the stated α \(Dmitrienko and Tamhane, 2007, p\. 175\)\./.test(t)) out += `help: "${t.slice(0, 260)}". `;
      const h3 = await p.locator('#det-adj tbody tr').nth(2).innerText();
      if (!/^H3\s+0\.026\s+0\.05333\b/.test(h3.trim())) out += `S1 (H3) row: "${h3}". `;
    }
    await p.evaluate(() => document.getElementById('aboutBtn').click()); await p.waitForTimeout(150);
    const a = await p.locator('#modalBody').innerText();
    for (const r of ['Dmitrienko A, Tamhane AC (2007). Gatekeeping procedures with clinical trial applications', 'Ouyang J, Zhang P, Carroll KJ, Lee J, Koch G (2020)', 'Quan H, Luo X, Capizzi T (2005)', 'Kordzakhia G, Brechenmacher T, Ishida E, Dmitrienko A, Zheng WW, Li DF (2018)', 'Mielke J, Jones B, Posch M, König F (2021)', 'Guilbaud O (2022). Note on a stepwise procedure', 'Guilbaud O (2026). On a Holm-related MTP']) if (!a.includes(r)) out += `About: reference "${r}" missing. `;
    await c.close();
    if (out) return out;
  });

  /* 1.4.18, B2 of the improvements plan of 24 November: a title on the graph */
  await step('Title (1.4.18): typed in the Graph tab, drawn above the graph clear of the hint box and buttons, in the PNG, SVG and TikZ pictures and the side-by-side pictures (escaped, Greek letters as LaTeX maths) and as the beamer frame title, left out of the pictures with the Export tick (also by the Download button), kept through a file, a link, Join and undo, cleared by Clear, a title edit keeps the test, and an empty title changes nothing', async () => {
    /* 1280 x 800: the hint box sits beside the drawing's buttons and would cover a title above the graph without the refit */
    const c = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('bretz')); });
    await p.click('#tabbtn-graph'); await p.waitForTimeout(150);
    if (!(await p.locator('#graph-title').count())) { await c.close(); return 'no title box in the Graph tab'; }
    const noTitle = await p.evaluate(() => { const { vm, layout } = currentPicture(); return { a: exportSVG(vm, layout, fmt), b: exportSVG(vm, layout, fmt, { title: '' }), t: exportTikZ(vm, layout), u: exportTikZ(vm, layout, { title: '' }) }; });
    if (noTitle.a !== noTitle.b || noTitle.t !== noTitle.u) out += 'an empty title changed a picture. ';
    if (await p.locator('#canvas .gtitle').count()) out += 'title drawn with no title. ';
    await p.click('#tabbtn-export'); await p.waitForTimeout(100);
    if (!(await p.locator('#ptitleRow').isHidden())) out += 'title tick shown with no title. ';
    await p.click('#tabbtn-graph'); await p.waitForTimeout(100);
    const T = '  Doses & endpoints:   50% <A_1> ';
    await p.fill('#graph-title', T); await p.press('#graph-title', 'Enter'); await p.waitForTimeout(250);
    const want = 'Doses & endpoints: 50% <A_1>';
    if (await p.evaluate(() => G.title) !== want) out += `stored title "${await p.evaluate(() => G.title)}". `;
    const drawn = await p.locator('#canvas .gtitle text').allTextContents();
    if (drawn.join(' ') !== want) out += `drawn title "${drawn.join(' | ')}". `;
    /* above every hypothesis, and not under the hint box or the buttons on the drawing */
    const geo = await p.evaluate(() => { const t = document.querySelector('#canvas .gtitle').getBoundingClientRect(); const top = Math.min(...[...document.querySelectorAll('#canvas [data-node]')].map(n => n.getBoundingClientRect().top)); const chip = document.getElementById('hintChip').getBoundingClientRect(), fit = document.getElementById('zoomFit').getBoundingClientRect(); return { tb: t.bottom, tt: t.top, top, chip: chip.bottom, fit: fit.bottom }; });
    if (!(geo.tb <= geo.top)) out += `title not above the hypotheses (${JSON.stringify(geo)}). `;
    if (geo.tt < Math.max(geo.chip, geo.fit)) out += `title under the hint box or buttons (${JSON.stringify(geo)}). `;
    /* a title edit in Test mode keeps the test, and the longer Test hint still leaves the title clear */
    await p.evaluate(async () => { G.nodes.forEach((n, i) => { n.p = ['0.004', '0.009', '0.011', '0.03'][i]; }); setMode('test'); await stepOnce(true); });
    await p.waitForTimeout(300);
    const before = await p.evaluate(() => ({ mode, step: T.step, rej: [...T.rejected.keys()].join() }));
    await p.click('#tabbtn-graph'); await p.waitForTimeout(100);
    await p.fill('#graph-title', 'Doses & endpoints: 50% <A_1>, Test'); await p.press('#graph-title', 'Enter'); await p.waitForTimeout(400);
    const after = await p.evaluate(() => ({ mode, step: T.step, rej: [...T.rejected.keys()].join() }));
    if (JSON.stringify(before) !== JSON.stringify(after) || before.step !== 1) out += `title edit in Test mode: ${JSON.stringify([before, after])}. `;
    const geoT = await p.evaluate(() => { const t = document.querySelector('#canvas .gtitle').getBoundingClientRect(), chip = document.getElementById('hintChip').getBoundingClientRect(), fit = document.getElementById('zoomFit').getBoundingClientRect(); return { tt: t.top, chip: chip.bottom, fit: fit.bottom }; });
    if (geoT.tt < Math.max(geoT.chip, geoT.fit)) out += `Test mode: title under the hint box or buttons (${JSON.stringify(geoT)}). `;
    await p.evaluate(() => setMode('design')); await p.click('#tabbtn-graph'); await p.waitForTimeout(100);
    await p.fill('#graph-title', T); await p.press('#graph-title', 'Enter'); await p.waitForTimeout(250);
    await p.click('#tabbtn-export'); await p.waitForTimeout(150);
    if (await p.locator('#ptitleRow').isHidden()) out += 'title tick hidden. ';
    if (!(await p.locator('#ptitleToggle').isChecked())) out += 'title tick not ticked. ';
    await p.click('[data-export="svg"]'); await p.waitForTimeout(200);
    const svg = await p.evaluate(() => exportPayload);
    if (!svg.includes('font-weight="700" text-anchor="middle" fill="#1b1f23">Doses &amp; endpoints: 50% &lt;A_1&gt;</text>')) out += 'SVG title missing or not escaped. ';
    const h = s => +/height="(\d+)"/.exec(s)[1];
    if (!(h(svg) >= h(noTitle.a) + 30)) out += `SVG not taller with the title (${h(svg)} vs ${h(noTitle.a)}). `;
    await p.click('[data-export="tikz"]'); await p.waitForTimeout(200);
    const tex = await p.evaluate(() => exportPayload);
    if (!tex.includes('\\node[anchor=south, font=\\large\\bfseries, align=center] at ([yshift=6pt]current bounding box.north) {Doses \\& endpoints: 50\\% \\textless{}A\\_1\\textgreater{}};')) out += 'TikZ title missing or not escaped. ';
    await p.click('[data-export="beamer"]'); await p.waitForTimeout(200);
    if (!(await p.evaluate(() => exportPayload)).includes('\\begin{frame}{Doses \\& endpoints: 50\\% \\textless{}A\\_1\\textgreater{}}')) out += 'beamer frame title. ';
    /* Greek letters in the TikZ and beamer titles become LaTeX maths, so pdflatex does not stop on them; a backslash is written once */
    const greek = await p.evaluate(() => [tikzTitle(titleLines('γ = 1/2, ε, Ω, Β and ά', 400)), exportBeamer(stepFrames(false), 'Δ test \\ 5'), exportBeamer(stepFrames(false), 'Graphical multiple testing procedure')]);
    if (!greek[0].includes('{$\\gamma$ = 1/2, $\\epsilon$, $\\Omega$, B and $\\alpha$};')) out += `Greek in the TikZ title: ${greek[0]}. `;
    if (!greek[1].includes('\\begin{frame}{$\\Delta$ test \\textbackslash{} 5}')) out += 'Greek or backslash in the beamer frame title. ';
    if (!greek[2].includes('\\begin{frame}{Graphical multiple testing procedure}')) out += 'default beamer frame title. ';
    await p.click('[data-export="png"]'); await p.waitForTimeout(400);
    const imgH = () => p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalHeight); i.onerror = () => r(0); i.src = exportPayload; }));
    const dlH = async () => { const w = p.waitForEvent('download', { timeout: 5000 }).then(async d => require('fs').readFileSync(await d.path()).readUInt32BE(20), () => -1); await p.click('#downloadBtn'); return w; };
    const pngH = await imgH(), btnH = await dlH();
    /* untick: the pictures lose the title (the Download button's too), the beamer frame keeps it, the drawing keeps it */
    await p.uncheck('#ptitleToggle'); await p.waitForTimeout(400);
    const pngH0 = await imgH(), btnH0 = await dlH();
    if (!(pngH > pngH0 + 50)) out += `PNG height ${pngH} with the title, ${pngH0} without. `;
    if (btnH !== pngH || btnH0 !== pngH0) out += `Download button PNG heights ${btnH}, ${btnH0} against ${pngH}, ${pngH0}. `;
    await p.click('[data-export="svg"]'); await p.waitForTimeout(200);
    if ((await p.evaluate(() => exportPayload)) !== noTitle.a) out += 'SVG with the tick off differs from no title. ';
    await p.click('[data-export="tikz"]'); await p.waitForTimeout(200);
    if ((await p.evaluate(() => exportPayload)).includes('current bounding box')) out += 'TikZ title with the tick off. ';
    await p.click('[data-export="beamer"]'); await p.waitForTimeout(200);
    if (!(await p.evaluate(() => exportPayload)).includes('\\begin{frame}{Doses \\& endpoints')) out += 'beamer frame title with the tick off. ';
    if (!(await p.locator('#canvas .gtitle').count())) out += 'drawing lost the title with the tick off. ';
    if (await p.evaluate(() => localStorage.getItem('mgs-ptitle')) !== '0') out += 'tick not remembered. ';
    await p.check('#ptitleToggle'); await p.waitForTimeout(200);
    /* file, link, undo */
    const rt = await p.evaluate(() => {
      const f = JSON.stringify(serializeGraph(G)), l = encodeShare(G);
      const a = deserializeGraph(JSON.parse(f)).G.title, bb = deserializeGraph(decodeShare(l)).G.title;
      loadFromText(f); const c1 = G.title; loadFromText('#' + l); const c2 = G.title;
      return { a, bb, c1, c2, plain: JSON.parse(JSON.stringify(serializeGraph(Object.assign({}, G, { title: '' })))).title };
    });
    if (rt.a !== want || rt.bb !== want || rt.c1 !== want || rt.c2 !== want) out += `round trip ${JSON.stringify(rt)}. `;
    if (rt.plain !== undefined) out += 'a file without a title has a title field. ';
    /* Join with a template keeps the title */
    if (await p.evaluate(() => { loadGraph(joinGraphs(G, deserializeGraph(templateJSON('holm'), false, 1).G), { same: true }); return G.title; }) !== want) out += 'Join lost the title. ';
    await p.evaluate(() => { loadGraph(templateJSON('bretz')); }); await p.click('#tabbtn-graph'); await p.waitForTimeout(150);
    if (await p.evaluate(() => G.title) !== '') out += 'a template kept the old title. ';
    await p.fill('#graph-title', 'First'); await p.press('#graph-title', 'Enter'); await p.waitForTimeout(150);
    await p.fill('#graph-title', 'Second'); await p.press('#graph-title', 'Enter'); await p.waitForTimeout(150);
    await p.evaluate(() => undo()); await p.waitForTimeout(150);
    const u1 = await p.evaluate(() => G.title), box1 = await p.inputValue('#graph-title');
    await p.evaluate(() => redo()); await p.waitForTimeout(150);
    const r1 = await p.evaluate(() => G.title);
    if (u1 !== 'First' || box1 !== 'First' || r1 !== 'Second') out += `undo/redo ${u1}/${box1}/${r1}. `;
    /* an entangled graph drawn side by side keeps the title above the panels, from the Export tab */
    await p.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.title = 'Panels'; renderAll(); setTab('export'); }); await p.waitForTimeout(150);
    await p.check('#sbsToggle'); await p.waitForTimeout(100);
    await p.click('[data-export="svg"]'); await p.waitForTimeout(200);
    if (!/>Panels<\/text>/.test(await p.evaluate(() => exportPayload))) out += 'side-by-side SVG without the title. ';
    await p.click('[data-export="tikz"]'); await p.waitForTimeout(200);
    if (!(await p.evaluate(() => exportPayload)).includes('current bounding box.north) {Panels};')) out += 'side-by-side TikZ without the title. ';
    await p.click('[data-export="sbs"]'); await p.waitForTimeout(400);
    const sbsH = await imgH();
    await p.uncheck('#ptitleToggle'); await p.waitForTimeout(400);
    if (!(sbsH > (await imgH()) + 50)) out += 'side-by-side PNG without the title. ';
    await p.check('#ptitleToggle'); await p.uncheck('#sbsToggle');
    /* Clear removes the title and a typed file name */
    await p.evaluate(() => { fileNameTyped = 'typed'; $('clearYes').click(); }); await p.waitForTimeout(200);
    if (await p.evaluate(() => G.title + '|' + fileNameTyped) !== '|null') out += `Clear kept ${await p.evaluate(() => G.title + '|' + fileNameTyped)}. `;
    await c.close();
    if (out) return out;
  });

  /* 1.4.18, B1 of the improvements plan of 24 November: name the downloaded file (Niamh's choice D1) */
  await step('File name (1.4.18): the Export tab\'s box starts as multiplicity-graph, follows the title (letters, digits and hyphens, at most 60 characters), can be typed over (unsafe characters and a typed ending removed), is used by a Download press straight after typing, follows the title again when cleared, stays through Join, resets for a new graph, and names every download with its ending, in both views', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    const dl = async sel => { const w = p.waitForEvent('download', { timeout: 5000 }).then(d => d.suggestedFilename(), () => 'none'); await p.click(sel); return w; };
    const exportAs = async k => { await p.click(`[data-export="${k}"]`); await p.waitForTimeout(k === 'png' || k === 'sbs' ? 400 : 200); return dl(k === 'png' || k === 'sbs' ? '[data-action="download-png"]' : '[data-action="download"]'); };
    await p.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('bretz')); });
    await p.click('#tabbtn-export'); await p.waitForTimeout(150);
    if (!(await p.locator('#fileName').count())) { await c.close(); return 'no File name box in the Export tab'; }
    if (await p.inputValue('#fileName') !== 'multiplicity-graph') out += `box with no title: "${await p.inputValue('#fileName')}". `;
    if (await dl('#downloadBtn') !== 'multiplicity-graph.png') out += 'Download button with no title. ';
    if (await exportAs('json') !== 'multiplicity-graph.json') out += 'JSON with no title. ';
    /* from the title: accents dropped, other characters become hyphens */
    await p.evaluate(() => { G.title = readTitle('Café α-test: dose 1 & 2 / week 12'); renderAll(); });
    const slug = 'cafe-test-dose-1-2-week-12';
    if (await p.inputValue('#fileName') !== slug) out += `box from the title: "${await p.inputValue('#fileName')}". `;
    if (await dl('#downloadBtn') !== slug + '.png') out += 'Download button from the title. ';
    const want = { png: '.png', svg: '.svg', tikz: '.tex', beamer: '-steps.tex', graphicalmcp: '.R', gmcp: '-gMCP.R', json: '.json' };
    for (const [k, end] of Object.entries(want)) { const got = await exportAs(k); if (got !== slug + end) out += `${k}: ${got}. `; }
    /* a long title is cut at a hyphen, at most 60 characters */
    const long = await p.evaluate(() => { G.title = readTitle('A very long title for a graph that names the trial, both doses, both endpoints and the population'); renderAll(); return fileBase(); });
    if (long !== 'a-very-long-title-for-a-graph-that-names-the-trial-both') out += `long title: "${long}". `;
    /* one very long word after an early hyphen is cut at 60; letters with no accent split are spelt out */
    const edge = await p.evaluate(() => [fileSlug('abc-' + 'x'.repeat(70)), fileSlug('Ærø ß straße œuvre'), cleanFileName('report.png.'), cleanFileName(' R&D <plan> '), cleanFileName('a.png.json .'), cleanFileName(cleanFileName('a.png.json .'))]);
    if (edge.join('|') !== 'abc-' + 'x'.repeat(56) + '|aero-ss-strasse-oeuvre|report|R&D plan|a|a') out += `edge names ${JSON.stringify(edge)}. `;
    /* typed over: unsafe characters and a typed ending removed; kept when the title changes; cleared follows the title again */
    await p.fill('#fileName', 'Figure 2: final/v1.png'); await p.press('#fileName', 'Enter'); await p.waitForTimeout(150);
    if (await p.inputValue('#fileName') !== 'Figure 2 final v1') out += `typed name: "${await p.inputValue('#fileName')}". `;
    if (await exportAs('json') !== 'Figure 2 final v1.json') out += 'JSON with a typed name. ';
    if (await dl('#downloadBtn') !== 'Figure 2 final v1.png') out += 'Download button with a typed name. ';
    await p.evaluate(() => { G.title = 'Another title'; renderAll(); });
    if (await p.inputValue('#fileName') !== 'Figure 2 final v1') out += 'a typed name followed the title. ';
    await p.fill('#fileName', ''); await p.press('#fileName', 'Enter'); await p.waitForTimeout(150);
    if (await p.inputValue('#fileName') !== 'another-title') out += `cleared box: "${await p.inputValue('#fileName')}". `;
    /* typed and then a Download button pressed at once, without Enter: the first press saves the typed name */
    await p.click('[data-export="json"]'); await p.waitForTimeout(200);
    await p.click('#fileName'); await p.fill('#fileName', 'Straight away');
    if (await dl('[data-action="download"]') !== 'Straight away.json') out += 'first press after typing (JSON). ';
    if ((await p.locator('[data-action="download"]').innerText()) !== 'Download Straight away.json') out += 'button label after typing. ';
    await p.click('[data-export="png"]'); await p.waitForTimeout(400);
    await p.click('#fileName'); await p.fill('#fileName', 'Straight png');
    if (await dl('[data-action="download-png"]') !== 'Straight png.png') out += 'first press after typing (PNG). ';
    /* a name with & and angle brackets: the label shows it as typed (angle brackets removed) */
    await p.fill('#fileName', 'R&D <plan>'); await p.press('#fileName', 'Enter'); await p.waitForTimeout(100);
    if ((await p.locator('[data-action="download-png"]').innerText()) !== 'Download R&D plan.png') out += `label "${await p.locator('[data-action="download-png"]').innerText()}". `;
    /* Join rebuilds the same graph, so the typed name stays */
    await p.evaluate(() => { setTab('graph'); document.getElementById('det-build').open = true; }); await p.waitForTimeout(100);
    await p.selectOption('#joinSelect', 'holm'); await p.click('[data-action="join"]'); await p.waitForTimeout(200);
    if (await p.evaluate(() => fileBase()) !== 'R&D plan') out += 'Join forgot the typed name. ';
    await p.click('#tabbtn-export'); await p.waitForTimeout(100);
    await p.fill('#fileName', 'mine'); await p.press('#fileName', 'Enter'); await p.waitForTimeout(100);
    await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(200);
    if (await p.inputValue('#fileName') !== 'multiplicity-graph' || await p.evaluate(() => fileBase()) !== 'multiplicity-graph') out += 'a new graph kept the typed name. ';
    /* an entangled graph: the -components endings */
    await p.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.title = 'Memory'; renderAll(); setTab('export'); });
    await p.waitForTimeout(150);
    if (await exportAs('sbs') !== 'memory-components.png') out += 'side by side PNG. ';
    await p.check('#sbsToggle'); await p.waitForTimeout(100);
    if (await exportAs('svg') !== 'memory-components.svg') out += 'side by side SVG. ';
    if (await exportAs('beamer') !== 'memory-components-steps.tex') out += 'side by side beamer. ';
    if (await exportAs('tikz') !== 'memory-components.tex') out += 'side by side TikZ. ';
    await p.uncheck('#sbsToggle');
    /* the clinician view: the box shows, and names the picture */
    await p.evaluate(() => { setPlain(true); setTab('export'); }); await p.waitForTimeout(150);
    if (!(await p.locator('#fileName').isVisible())) out += 'box hidden in the clinician view. ';
    if (await exportAs('png') !== 'memory.png') out += 'clinician view PNG. ';
    await c.close();
    if (out) return out;
  });

  /* 1.4.19: the correlation help ("What to enter", about 275 words) is folded into a closed section in the Optimise
     and Power tabs and in the Test tab's parametric help, with the whole text kept. It stays open through a redraw. */
  await step('Correlation help (1.4.19): a closed "What to enter" section in the Optimise, Power and Test tabs, with the whole text inside; open, it stays open after the correlation changes', async () => {
    /* the 1.4.18 paragraph without its first words, "What to enter. ", which became the heading */
    const HELP = "For two doses compared with one control, the correlation of the two z statistics is √(n₁n₂ / ((n₁ + n₀)(n₂ + n₀))), so 0.5 with equal group sizes (Bretz et al., 2011, p. 904; Li, Deng and Ting, 2023, section 3.4). This assumes a common variance. For unequal variances, see Pigorsch, Hothorn and Konietschke (2025, eq. 4). For the same test in the full population and in a subgroup, it is about the square root of the subgroup's share γ of the sample (Zhao, Dmitrienko and Tamura, 2010, eq. 4). This assumes the outcome varies equally in the subgroup and in the rest of the population. With standard deviations σS in the subgroup and σC in the rest, it is σS√γ / √(γσS² + (1 − γ)σC²); the subgroup and the rest are uncorrelated (Thomas, Bornkamp, Posch and König, 2020, p. 58). For the same test in two populations that partly overlap, with shares π₁ of the sample only in the first, π₂ only in the second and π₁₂ in both, it is π₁₂ / √((π₁ + π₁₂)(π₂ + π₁₂)). This also assumes a common variance and the same ratio of treated to control patients in every part (Luschei and Brannath, 2026a, eq. 4, p. 3; 2026b, p. 3). These correlations assume each test is valid on its own. If subgroup effects can differ in sign, a pooled full-population test can exceed α before any adjustment (Luschei and Brannath, 2026a). For two endpoints measured on the same patients, it is the correlation between the endpoints. For binary endpoints, use the tetrachoric correlation, not the correlation of the 0/1 outcomes (Westfall et al., 2008, p. 620).";
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => setPlain(false, true));
    const read = (tab, id) => p.evaluate(([tab, id]) => {
      const d = document.getElementById(id), shown = document.getElementById('tab-' + tab).innerText;
      if (!d) return { missing: true };
      const pair = d.parentElement.querySelector('details[id$="det-corr"]');
      return { open: d.open, tag: d.tagName, summary: d.querySelector('summary').textContent.trim(), body: d.querySelector('.det-body').textContent.trim(),
        hiddenWhileClosed: !/tetrachoric|partly overlap/.test(shown), beforePairs: !pair || !!(d.compareDocumentPosition(pair) & Node.DOCUMENT_POSITION_FOLLOWING) };
    }, [tab, id]);
    const judge = (where, r) => {
      if (r.missing) { out += `${where}: no "What to enter" section. `; return; }
      if (r.tag !== 'DETAILS' || r.open) out += `${where}: not a closed section. `;
      if (r.summary !== 'What to enter') out += `${where}: heading "${r.summary}". `;
      if (!r.hiddenWhileClosed) out += `${where}: the help shows while the section is closed. `;
      if (r.body !== HELP) out += `${where}: the help inside differs from the 1.4.18 text. `;
      if (!r.beforePairs) out += `${where}: not above "Set each pair separately". `;
    };
    await p.click('#tabbtn-optimise'); await p.waitForTimeout(200);
    judge('Optimise', await read('optimise', 'opt-det-corrhelp'));
    await p.click('#tabbtn-power'); await p.waitForTimeout(200);
    judge('Power', await read('power', 'det-corrhelp'));
    /* opened, it stays open when the correlation is changed and the tab is drawn again */
    await p.click('#det-corrhelp > summary'); await p.waitForTimeout(150);
    await p.fill('#sim-rho', '0.3'); await p.press('#sim-rho', 'Tab'); await p.waitForTimeout(200);
    await p.evaluate(() => renderAll()); await p.waitForTimeout(150);
    const after = await p.evaluate(() => ({ open: document.getElementById('det-corrhelp').open, shown: /tetrachoric/.test(document.getElementById('tab-power').innerText) }));
    if (!after.open || !after.shown) out += 'Power: the opened section closed after the correlation changed. ';
    await p.evaluate(() => { G.test.type = 'parametric'; renderAll(); setTab('test'); const d = document.getElementById('det-testtype'); if (d) d.open = true; });
    await p.waitForTimeout(200);
    judge('Test (parametric)', await read('test', 'det-tcorrhelp'));
    await c.close();
    if (out) return out;
  });

  /* 1.4.19, A1 of the improvements plan: all the steps in one picture. Bretz et al. (2009), Fig. 4, p. 590: the Bonferroni-Holm
     procedure for three hypotheses at alpha = 0.05 with p = (0.02, 0.055, 0.012) rejects H3, then H1, and not H2; the figure
     draws the graph at each of the three steps. Captions (Niamh's choice D4): the p-value and level in the statistician view,
     plain words in the clinician view. */
  await step('Steps side by side (1.4.19): Bretz et al. (2009) Fig. 4 as three panels with the weights, transitions and captions of each step (plain words in the clinician view); the steps taken in Test mode in their order; What-if captions; -all-steps file names; SVG and TikZ with the tick, beamer unchanged; hidden for a closed test and an entangled graph; a note when there are no steps', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => setPlain(false, true));
    /* captions keep "p = 0.012 ≤ 0.01667" together with non-breaking spaces; compared here with plain spaces */
    const titles = () => p.evaluate(() => stepPanels().map(q => q.title.replace(/\u00a0/g, ' ')));
    const endOf = () => p.evaluate(() => { const x = document.querySelector('#exportOut button[data-end]'); return x ? x.dataset.end : ''; });
    await p.evaluate(() => { loadGraph(generatedTemplate('holm', 3)); G.alpha = 0.05; ['0.02', '0.055', '0.012'].forEach((v, i) => { G.nodes[i].p = v; }); G.title = 'Figure 4'; renderAll(); setTab('export'); });
    await p.waitForTimeout(200);
    if (!(await p.isVisible('[data-export="steps"]'))) { await c.close(); return 'no "Steps side by side (PNG)" button'; }
    if ((await p.locator('[data-export="steps"]').innerText()).trim() !== 'Steps side by side (PNG)') out += 'button text. ';
    await p.click('[data-export="steps"]'); await p.waitForTimeout(700);
    if (!(await p.isVisible('#pngPreview'))) out += 'no PNG preview. ';
    const lab = await p.locator('[data-action="download-png"]').innerText();
    if (lab !== 'Download figure-4-all-steps.png') out += `label "${lab}". `;
    const dlName = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).then(d => d.suggestedFilename(), () => 'none'), p.click('[data-action="download-png"]')]).then(r => r[0]);
    if (dlName !== 'figure-4-all-steps.png') out += `saved as "${dlName}". `;
    /* the title tick redraws the steps picture: unticked, the preview is shorter */
    const ph = () => p.evaluate(() => new Promise(r => { const i = document.getElementById('pngPreview'); if (!i) return r(0); if (i.complete && i.naturalHeight) return r(i.naturalHeight); i.onload = () => r(i.naturalHeight); i.onerror = () => r(0); }));
    const hWith = await ph();
    await p.uncheck('#ptitleToggle'); await p.waitForTimeout(600);
    const hWithout = await ph();
    if (!(hWithout > 0 && hWithout < hWith)) out += `title tick: preview ${hWith} then ${hWithout} px tall. `;
    await p.check('#ptitleToggle'); await p.waitForTimeout(400);
    /* weights: a rejected hypothesis (x) shows the weight it was rejected at, as on the Test-mode drawing */
    const fig = await p.evaluate(() => stepPanels().map(q => ({
      title: q.title.replace(/\u00a0/g, ' '),
      w: q.vm.nodes.map(n => (n.rejected ? 'x' + Q.exact(n.w) : Q.exact(n.w))).join(' '),
      e: q.vm.edges.map(e => `${G.nodes.findIndex(n => n.id === e.from) + 1}>${G.nodes.findIndex(n => n.id === e.to) + 1} ${Q.exact(e.g)}`).sort().join(', ')
    })));
    const want = [
      { title: 'Initial graph', w: '1/3 1/3 1/3', e: '1>2 1/2, 1>3 1/2, 2>1 1/2, 2>3 1/2, 3>1 1/2, 3>2 1/2' },
      { title: 'After H3 is rejected (p = 0.012 ≤ 0.01667)', w: '1/2 1/2 x1/3', e: '1>2 1, 2>1 1' },
      { title: 'After H1 is rejected (p = 0.02 ≤ 0.025)', w: 'x1/2 1 x1/3', e: '' }
    ];
    if (JSON.stringify(fig) !== JSON.stringify(want)) out += `Fig. 4 panels ${JSON.stringify(fig)}. `;
    const svg = await p.evaluate(() => exportSVGPanels(stepPanels(), fmt, { title: picTitle(), wrap: true }));
    const svgCaps = [...svg.matchAll(/font-size="14" font-weight="700"[^>]*>([^<]*)</g)].map(m => m[1].replace(/\u00a0/g, ' '));
    if (!/p\u00a0=\u00a00\.012\u00a0≤\u00a00\.01667/.test(svg)) out += 'no non-breaking spaces in the caption. ';
    if (svgCaps.join(' | ') !== want.map(x => x.title).join(' | ')) out += `SVG captions ${JSON.stringify(svgCaps)}. `;
    if (!/>Figure 4</.test(svg)) out += 'no title above the panels. ';
    /* a narrow panel: a long caption wraps onto more lines, and the picture grows to hold them */
    const wrap = await p.evaluate(() => { const q = stepPanels(); q[1].title = 'After H3 is rejected (p = 0.012 ≤ 0.01667) with a much longer caption that has to wrap'; return captionLines(q[1].title, 200).length; });
    if (wrap < 2) out += 'a long caption did not wrap. ';
    /* the clinician view */
    await p.evaluate(() => { setPlain(true); setTab('export'); }); await p.waitForTimeout(200);
    if (!(await p.isVisible('[data-export="steps"]'))) out += 'button hidden in the clinician view. ';
    const pl = await titles();
    if (pl.join(' | ') !== 'Starting shares | After H3 is claimed | After H1 is claimed') out += `clinician captions ${JSON.stringify(pl)}. `;
    await p.evaluate(() => { setPlain(false); setTab('export'); }); await p.waitForTimeout(200);
    /* SVG and TikZ with the tick; beamer keeps its own -steps ending */
    await p.check('#stepsToggle'); await p.waitForTimeout(100);
    await p.click('[data-export="svg"]'); await p.waitForTimeout(300);
    if (await endOf() !== '-all-steps.svg' || !/After H3 is rejected/.test(await p.evaluate(() => exportPayload))) out += 'SVG with the tick. ';
    await p.click('[data-export="tikz"]'); await p.waitForTimeout(300);
    const tk = await p.evaluate(() => exportPayload);
    if (await endOf() !== '-all-steps.tex' || !/% All the steps of the test side by side/.test(tk) || !/After H3 is rejected \(p~=~0\.012~\$\\le\$~0\.01667\)/.test(tk)) out += 'TikZ with the tick. ';
    await p.click('[data-export="beamer"]'); await p.waitForTimeout(300);
    if (await endOf() !== '-steps.tex') out += `beamer ending ${await endOf()}. `;
    await p.uncheck('#stepsToggle'); await p.waitForTimeout(100);
    await p.click('[data-export="svg"]'); await p.waitForTimeout(300);
    if (await endOf() !== '.svg') out += 'SVG without the tick. ';
    /* the steps taken in Test mode, in the order taken: on the example graph, H2 first and then H1 */
    await p.evaluate(() => { loadGraph(templateJSON('bretz')); ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setMode('test'); });
    await p.waitForTimeout(300);
    const stepDone = k => p.waitForFunction(k => T && T.step === k && !T.running, k, { timeout: 8000 }).catch(() => {});
    await p.locator('[data-node]').nth(1).click(); await stepDone(1);
    await p.locator('[data-node]').nth(0).click();
    /* during the animation the history already holds the new step and the log does not: no error, the steps so far */
    const during = await p.evaluate(() => { try { return String(stepPanels().length); } catch (e) { return 'threw ' + e.message; } });
    if (during !== '2' && during !== '3') out += `steps picture during an animation: ${during}. `;
    await stepDone(2);
    const mine = await titles();
    if (mine.join(' | ') !== 'Initial graph | After H2 is rejected (p = 0.009 ≤ 0.0125) | After H1 is rejected (p = 0.004 ≤ 0.01875)') out += `steps taken ${JSON.stringify(mine)}. `;
    /* What if: H1 rejected by hand */
    await p.evaluate(() => { T = newTest(); renderAll(); }); await p.waitForTimeout(150);
    await p.click('[data-action="mode-whatif"]'); await p.waitForTimeout(150);
    /* before any choice, What if has no steps (it ignores the p-values) */
    await p.evaluate(() => setTab('export')); await p.click('[data-export="steps"]'); await p.waitForTimeout(300);
    if ((await p.locator('#exportOut').innerText()).trim() !== 'In What if, click a hypothesis on the drawing to reject it first.') out += `What-if note "${(await p.locator('#exportOut').innerText()).trim()}". `;
    await p.locator('[data-node]').nth(0).click(); await stepDone(1);
    const wi = await titles();
    if (wi.join(' | ') !== 'Initial graph | After H1 is rejected (what if)') out += `What-if captions ${JSON.stringify(wi)}. `;
    await p.evaluate(() => setPlain(true)); await p.waitForTimeout(150);
    const wiPl = await titles();
    if (wiPl.join(' | ') !== 'Starting shares | If H1 succeeds') out += `What-if clinician captions ${JSON.stringify(wiPl)}. `;
    await p.evaluate(() => { setPlain(false); setMode('design'); }); await p.waitForTimeout(200);
    /* no steps to draw: no p-values, and p-values that reject nothing */
    await p.evaluate(() => { G.nodes.forEach(n => { n.p = ''; }); renderAll(); setTab('export'); }); await p.waitForTimeout(150);
    await p.click('[data-export="steps"]'); await p.waitForTimeout(300);
    if ((await p.locator('#exportOut').innerText()).trim() !== 'Type the p-values in the Test tab first.') out += 'no p-values note. ';
    await p.evaluate(() => { G.nodes.forEach(n => { n.p = '0.5'; }); renderAll(); }); await p.click('[data-export="steps"]'); await p.waitForTimeout(300);
    if (!/No hypothesis is rejected with these p-values/.test(await p.locator('#exportOut').innerText())) out += 'nothing-rejected note. ';
    /* a closed test: the button and tick hidden, one line says why; an entangled graph: hidden, no line */
    await p.evaluate(() => { G.test.type = 'simes'; renderAll(); setTab('export'); }); await p.waitForTimeout(150);
    if (await p.isVisible('[data-export="steps"]') || await p.isVisible('#stepsRow') || !(await p.isVisible('#stepsNote'))) out += 'closed test: button, tick or note. ';
    /* 1.4.20: the line also points to What if, where the steps picture is drawn under a closed test (check 84) */
    if ((await p.locator('#stepsNote').innerText()).trim() !== 'Steps side by side is for the Bonferroni step-through. A closed test has no steps to draw. In the Test tab, What if draws the hypotheses you reject by hand.') out += 'closed-test line. ';
    /* a narrow graph (a fixed sequence of four in one column): the app's own SVG and TikZ wrap the captions and make room */
    await p.evaluate(() => { loadGraph(generatedTemplate('fixed', 4)); G.nodes.forEach((n, i) => { n.x = 100; n.y = 100 + 130 * i; n.p = '0.001'; }); G.title = 'Narrow'; renderAll(); setTab('export'); });
    await p.waitForTimeout(150);
    await p.check('#stepsToggle'); await p.click('[data-export="svg"]'); await p.waitForTimeout(300);
    const nsvg = await p.evaluate(() => exportPayload);
    const capTexts = (nsvg.match(/font-size="14" font-weight="700"/g) || []).length;
    if (capTexts < 9) out += `narrow SVG: ${capTexts} caption lines for 5 panels (each rejection caption should take two). `;
    if (!/>Narrow</.test(nsvg)) out += 'narrow SVG: no title. ';
    await p.click('[data-export="tikz"]'); await p.waitForTimeout(300);
    const ntk = await p.evaluate(() => exportPayload);
    const rowShift = t => { const m = [...t.matchAll(/yshift=(-?[0-9.]+)cm/g)].map(x => Number(x[1])); return Math.min(0, ...m); };
    const oneLine = await p.evaluate(() => exportTikZPanels(stepPanels().map(q => Object.assign({}, q, { title: 'x' })), { captions: true }).text);
    if (!/text width=/.test(ntk) || !(rowShift(ntk) < rowShift(oneLine))) out += `narrow TikZ: row shift ${rowShift(ntk)} against ${rowShift(oneLine)} for one-line captions. `;
    /* each panel at least as wide as "(p = 0.001 ≤ 0.025)", which cannot break */
    const tw = Math.min(...[...ntk.matchAll(/text width=([0-9.]+)cm/g)].map(x => Number(x[1])));
    if (!(tw >= 3.5)) out += `narrow TikZ: caption width ${tw} cm. `;
    await p.uncheck('#stepsToggle');
    /* Holm for 10, eleven panels: the PNG stays under 16 million pixels (Safari's canvas limit on an iPhone or iPad) */
    await p.evaluate(() => { loadGraph(generatedTemplate('holm', 10)); G.nodes.forEach(n => { n.p = '0.001'; }); renderAll(); setTab('export'); });
    await p.waitForTimeout(150);
    await p.click('[data-export="steps"]'); await p.waitForTimeout(1500);
    const big = await p.evaluate(() => new Promise(r => { const i = document.getElementById('pngPreview'); if (!i) return r(-1); const f = () => r(i.naturalWidth * i.naturalHeight); if (i.complete && i.naturalWidth) f(); else { i.onload = f; i.onerror = () => r(-1); } }));
    if (!(big > 0 && big <= 16e6)) out += `Holm 10 PNG: ${big} pixels. `;
    await p.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); renderAll(); setTab('export'); }); await p.waitForTimeout(150);
    if (await p.isVisible('[data-export="steps"]') || await p.isVisible('#stepsNote') || !(await p.isVisible('[data-export="sbs"]'))) out += 'entangled graph: buttons or note. ';
    await c.close();
    if (out) return out;
  });

  await step('Beamer frames (1.4.20): a rejected hypothesis shows the weight it was rejected at, as on the Test-mode drawing and in the steps picture. Bretz et al. (2009) Fig. 4: in the last overlay H1 is at 1/2, the weight it was rejected at (its starting weight is 1/3); the same for the steps taken in Test mode and in What if; on every template, each caption\'s level is the rejected hypothesis\'s weight times alpha', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => setPlain(false, true));
    /* each overlay of a beamer export: the hypotheses with their weights, x for rejected */
    /* from 1.8.1 a frame too big for the slide keeps each overlay's picture as \\mgsPic1, \\mgsPic2, ... (this one is) */
    const overlays = tex => [...(/\\csname mgsPic\d+\\endcsname\{%/.test(tex) ? tex.matchAll(/\\csname mgsPic(\d+)\\endcsname\{%\n([\s\S]*?)\n\}%/g) : tex.matchAll(/\\only<(\d+)>\{%\n([\s\S]*?)\n\}/g))].map(m => [...m[2].matchAll(/\\node\[hyp(, rejected)?\] \(n\d+\) at \([^)]*\) \{\$H_\{(\d+)\}\$\\\\ \$([^$]*)\$\};/g)].map(x => (x[1] ? 'x' : '') + 'H' + x[2] + '=' + x[3]).join(' '));
    const fig4 = () => { loadGraph(generatedTemplate('holm', 3)); G.alpha = 0.05; ['0.02', '0.055', '0.012'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); };
    const third = '\\frac{1}{3}', half = '\\frac{1}{2}';
    /* the app's own export, from the Export tab's button */
    await p.evaluate(fig4); await p.evaluate(() => setTab('export')); await p.waitForTimeout(150);
    await p.click('[data-export="beamer"]'); await p.waitForTimeout(300);
    const auto = overlays(await p.evaluate(() => exportPayload));
    const wantAuto = [`H1=${third} H2=${third} H3=${third}`, `H1=${half} H2=${half} xH3=${third}`, `xH1=${half} H2=1 xH3=${third}`];
    if (JSON.stringify(auto) !== JSON.stringify(wantAuto)) out += `Fig. 4 overlays ${JSON.stringify(auto)}. `;
    /* the steps taken in Test mode (H3, then H1): the same overlays, and the drawing shows the same weights */
    const stepDone = k => p.waitForFunction(k => T && T.step === k && !T.running, k, { timeout: 8000 }).catch(() => {});
    await p.evaluate(() => { setMode('test'); }); await p.waitForTimeout(300);
    await p.locator('[data-node]').nth(2).click(); await stepDone(1);
    await p.locator('[data-node]').nth(0).click(); await stepDone(2);
    const taken = overlays(await p.evaluate(() => exportBeamer(stepFrames(false), 'x')));
    if (JSON.stringify(taken) !== JSON.stringify(wantAuto)) out += `Test-mode overlays ${JSON.stringify(taken)}. `;
    const drawn = await p.evaluate(() => buildVM().nodes.filter(n => n.rejected).map(n => n.label + '=' + Q.exact(n.w)).join(' '));
    if (drawn !== 'H1=1/2 H3=1/3') out += `Test-mode drawing ${drawn}. `;
    /* What if: H2, then H3 rejected by hand; H3 had 1/2 when it was rejected */
    await p.evaluate(() => { T = newTest(); renderAll(); }); await p.waitForTimeout(150);
    await p.click('[data-action="mode-whatif"]'); await p.waitForTimeout(150);
    await p.locator('[data-node]').nth(1).click(); await stepDone(1);
    await p.locator('[data-node]').nth(2).click(); await stepDone(2);
    const wi = overlays(await p.evaluate(() => exportBeamer(stepFrames(false), 'x')));
    const wantWi = [`H1=${third} H2=${third} H3=${third}`, `H1=${half} xH2=${third} H3=${half}`, `H1=1 xH2=${third} xH3=${half}`];
    if (JSON.stringify(wi) !== JSON.stringify(wantWi)) out += `What-if overlays ${JSON.stringify(wi)}. `;
    await p.evaluate(() => setMode('design')); await p.waitForTimeout(150);
    /* every template: the hypothesis rejected in an overlay has weight x alpha = the level in its caption */
    const bad = await p.evaluate(() => {
      const pv = ['0.004', '0.009', '0.011', '0.03', '0.02', '0.001', '0.04', '0.015'], miss = [];
      let n = 0;
      for (const key of Object.keys(TEMPLATES)) {
        loadGraph(templateJSON(key)); G.nodes.forEach((h, i) => { h.p = pv[i % pv.length]; });
        for (const f of stepFrames(false)) {
          if (!f.data) continue;
          const h = f.vm.nodes.find(v => v.label === f.data.label); n++;
          if (!h || !h.rejected || Math.abs(Q.toNum(h.w) * G.alpha - f.data.level) > 1e-12) miss.push(`${key} ${f.data.label}`);
        }
      }
      return n < 20 ? `only ${n} rejections` : miss.join(', ');
    });
    if (bad) out += `weight times alpha differs from the caption's level: ${bad}. `;
    await c.close();
    if (out) return out;
  });

  await step('Steps side by side in What if under a closed test (1.4.20): with Weighted Simes or the parametric test, the button and the SVG and TikZ tick show in What if (Bonferroni graph), and the picture draws the hypotheses rejected by hand with the graph\'s weights (the example graph: H2 3/4 and H3 1/4 after H1, H3 and H4 1/2 after H2), as the beamer frames do; in Design mode, after leaving What if and after the closed test has run, they are hidden and the line points to What if', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => setPlain(false, true));
    const line = 'Steps side by side is for the Bonferroni step-through. A closed test has no steps to draw. In the Test tab, What if draws the hypotheses you reject by hand.';
    const seen = () => p.evaluate(() => ({ btn: !!document.querySelector('[data-export="steps"]').offsetParent, tick: !!document.getElementById('stepsRow').offsetParent, note: document.getElementById('stepsNote').offsetParent ? document.getElementById('stepsNote').textContent.trim() : '' }));
    const hidden = async (where) => { const v = await seen(); if (v.btn || v.tick || v.note !== line) out += `${where}: ${JSON.stringify(v)}. `; };
    const stepDone = k => p.waitForFunction(k => T && T.step === k && !T.running, k, { timeout: 8000 }).catch(() => {});
    for (const type of ['simes', 'parametric']) {
      await p.evaluate(type => { loadGraph(templateJSON('bretz')); ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); G.test.type = type; if (type === 'parametric') G.nodes.forEach((a, i) => G.nodes.forEach((d, j) => { if (j > i) G.test.corr[a.id < d.id ? a.id + '|' + d.id : d.id + '|' + a.id] = 0.5; })); renderAll(); setTab('export'); }, type);
      await p.waitForTimeout(150);
      await hidden(`${type}, Design mode`);
      await p.evaluate(() => setTab('test')); await p.waitForTimeout(150);
      if ((await p.locator('[data-action="mode-whatif"]').innerText()).trim() !== 'What if (Bonferroni graph)') out += `${type}: What-if button text. `;
      await p.click('[data-action="mode-whatif"]'); await p.waitForTimeout(200);
      await p.evaluate(() => setTab('export')); await p.waitForTimeout(150);
      const v = await seen();
      if (!v.btn || !v.tick || v.note) out += `${type}, What if: ${JSON.stringify(v)}. `;
      if (!v.btn) { await p.evaluate(() => setMode('design')); continue; }
      if (type === 'simes') {
        await p.click('[data-export="steps"]'); await p.waitForTimeout(300);
        if ((await p.locator('#exportOut').innerText()).trim() !== 'In What if, click a hypothesis on the drawing to reject it first.') out += 'What-if note before any choice. ';
      }
      await p.locator('[data-node]').nth(0).click(); await stepDone(1);
      await p.locator('[data-node]').nth(1).click(); await stepDone(2);
      await p.click('[data-export="steps"]'); await p.waitForTimeout(700);
      const panels = await p.evaluate(() => stepPanels().map(q => q.title + ': ' + q.vm.nodes.map(n => (n.rejected ? 'x' : '') + n.label + '=' + Q.exact(n.w)).join(' ')));
      const want = ['Initial graph: H1=1/2 H2=1/2 H3=0 H4=0', 'After H1 is rejected (what if): xH1=1/2 H2=3/4 H3=1/4 H4=0', 'After H2 is rejected (what if): xH1=1/2 xH2=3/4 H3=1/2 H4=1/2'];
      if (JSON.stringify(panels) !== JSON.stringify(want)) out += `${type} panels ${JSON.stringify(panels)}. `;
      if (!(await p.isVisible('#pngPreview'))) out += `${type}: no PNG preview. `;
      const lab = await p.locator('[data-action="download-png"]').innerText();
      if (lab !== 'Download multiplicity-graph-all-steps.png') out += `${type}: label "${lab}". `;
      /* the same steps as the beamer frames */
      const bm = await p.evaluate(() => stepFrames(false).map(f => f.vm.nodes.map(n => (n.rejected ? 'x' : '') + n.label + '=' + Q.exact(n.w)).join(' ')));
      if (JSON.stringify(bm) !== JSON.stringify(want.map(t => t.split(': ')[1]))) out += `${type}: beamer frames ${JSON.stringify(bm)}. `;
      if (type === 'simes') {
        await p.check('#stepsToggle');
        await p.click('[data-export="svg"]'); await p.waitForTimeout(300);
        const nSvg = await p.evaluate(() => (exportPayload.match(/After H\d is rejected \(what if\)/g) || []).length);
        await p.click('[data-export="tikz"]'); await p.waitForTimeout(300);
        const nTex = await p.evaluate(() => (exportPayload.match(/name prefix=/g) || []).length);
        if (nSvg !== 2 || nTex !== 3) out += `SVG and TikZ with the tick: ${nSvg} what-if captions, ${nTex} panels. `;
        await p.uncheck('#stepsToggle');
      }
      /* leaving What if hides them again */
      await p.evaluate(() => setTab('test')); await p.waitForTimeout(150);
      await p.click('[data-action="mode-p"]'); await p.waitForTimeout(200);
      await p.evaluate(() => setTab('export')); await p.waitForTimeout(150);
      await hidden(`${type}, after leaving What if`);
      /* the steps picture shown last: its place is left empty, since the line under the buttons says why (1.4.20 review) */
      if (type === 'parametric' && (await p.locator('#exportOut').innerText()).trim() !== '') out += `after leaving What if, the Export tab shows "${(await p.locator('#exportOut').innerText()).trim().slice(0, 80)}". `;
      await p.evaluate(() => setMode('design')); await p.waitForTimeout(150);
    }
    /* the closed test itself has no steps */
    await p.evaluate(() => { G.test.type = 'simes'; renderAll(); setTab('test'); }); await p.waitForTimeout(150);
    await p.click('[data-action="run"]');
    await p.waitForFunction(() => T && T.closed && T.done, null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(150);
    await hidden('after the closed test ran');
    await c.close();
    if (out) return out;
  });

  await step('Green claims (1.4.21): in the clinician view a claimed hypothesis is drawn as a success (green fill and outline, a badge with a tick, no line through the label, a green caption), on the drawing and in its PNGs; a closed test keeps its grey there. In the statistician view the Export tab\'s tick, off by default and remembered, does the same on the drawing and in the PNG, SVG, TikZ and beamer exports, for every rejection', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { window.__png = []; const o = svgToPng; svgToPng = (svgStr, m) => { window.__png.push(svgStr); return o(svgStr, m); }; });
    /* the drawing: classes, badges, lines through labels and captions of the claimed (rejected) hypotheses */
    const drawn = () => p.evaluate(() => [...document.querySelectorAll('#world [data-node]')].map(g => ({ label: G.nodes.find(n => n.id === g.dataset.node).label, rejected: g.classList.contains('rejected'), claimed: g.classList.contains('claimed'), badge: !!g.querySelector('.okbadge'), strike: !!g.querySelector('.strike'), cap: (g.querySelector('.ncap.rej') || {}).className && g.querySelector('.ncap.rej').className.baseVal, fill: getComputedStyle(g.querySelector('.node-body')).fill })));
    const pic = async kind => p.evaluate(async k => { window.__png = []; exportPayload = null; await showExport(k); return ['png', 'steps', 'sbs'].includes(k) ? window.__png[0] || '' : exportPayload || ''; }, kind);
    const setup = async (plainOn, type) => {
      await p.evaluate(({ plainOn, type }) => { setPlain(plainOn); loadGraph(templateJSON('bretz')); ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); G.test.type = type; renderAll(); setTab('test'); }, { plainOn, type });
      await p.waitForTimeout(150);
      if (type === 'bonferroni') { await p.click('[data-action="enter-test"]'); await p.waitForTimeout(200); for (let k = 1; k <= 2; k++) { await p.click('[data-action="step"]'); await p.waitForFunction(k => T && T.step === k && !T.running && !animating, k, { timeout: 8000 }).catch(() => {}); } }
      else { await p.click('[data-action="run"]'); await p.waitForFunction(() => T && T.closed && T.done && !ctRunning, null, { timeout: 15000 }).catch(() => {}); }
      await p.waitForTimeout(150);
    };
    const greenSVG = s => /fill="#e1efdf" stroke="#2d6a39"/.test(s) && /<circle [^>]*r="9" fill="#2d6a39"/.test(s);
    const greyStrike = s => /stroke="#9aa0a6" stroke-width="2"\/>/.test(s);
    /* 1. Clinician view, the step-through: H1 and H2 claimed */
    await setup(true, 'bonferroni');
    let d = await drawn();
    for (const n of d.filter(x => x.rejected)) if (!n.claimed || !n.badge || n.strike || !/\bok\b/.test(n.cap || '')) out += `clinician ${n.label}: ${JSON.stringify(n)}. `;
    if (d.filter(x => x.claimed).map(x => x.label).join() !== 'H1,H2') out += `clinician claimed ${d.filter(x => x.claimed).map(x => x.label)}. `;
    const okSoft = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ok-soft').trim());
    if (d[0].fill !== 'rgb(225, 239, 223)' || okSoft.toUpperCase() !== '#E1EFDF') out += `clinician fill ${d[0].fill} (${okSoft}). `;
    if (await p.isVisible('#greenToggle')) out += 'the tick shows in the clinician view. ';
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(100);
    let png = await pic('png');
    if (!greenSVG(png) || greyStrike(png)) out += 'clinician PNG not green. ';
    let steps = await pic('steps');
    if ((steps.match(/fill="#e1efdf"/g) || []).length !== 3) out += `clinician steps picture: ${(steps.match(/fill="#e1efdf"/g) || []).length} green hypotheses (want 3: H1 in panel 2, H1 and H2 in panel 3). `;
    /* 2. Clinician view, weighted Simes: grey, as its words ("Rejected") */
    await setup(true, 'simes');
    d = await drawn();
    if (!d.some(x => x.rejected) || d.some(x => x.claimed || x.badge)) out += `clinician closed test: ${JSON.stringify(d.filter(x => x.rejected))}. `;
    /* 2b. Clinician view, an entangled graph (Maurer and Bretz, 2013, Fig. 2): the All view and Graphs side by side draw the claim in green */
    await p.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.test.type = 'bonferroni'; ['0.01', '0.022', '0.005', '0.012', '0.001'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setTab('test'); });
    await p.waitForTimeout(150);
    await p.click('[data-action="enter-test"]'); await p.waitForTimeout(200);
    await p.click('[data-action="step"]'); await p.waitForFunction(() => T && T.step === 1 && !T.running && !animating, null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(150);
    d = await drawn();
    if (d.filter(x => x.claimed && x.badge && !x.strike).length !== 1) out += `clinician, entangled All view: ${JSON.stringify(d.filter(x => x.rejected))}. `;
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(100);
    const sbs = await pic('sbs');
    if ((sbs.match(/fill="#e1efdf"/g) || []).length !== 2) out += `clinician Graphs side by side: ${(sbs.match(/fill="#e1efdf"/g) || []).length} green hypotheses (want 2, one in each graph). `;
    /* 3. Statistician view, tick off (the default): as 1.4.20 */
    await setup(false, 'bonferroni');
    d = await drawn();
    if (d.some(x => x.claimed || x.badge) || !d.filter(x => x.rejected).every(x => x.strike)) out += `statistician, tick off: ${JSON.stringify(d.filter(x => x.rejected))}. `;
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(100);
    if (!(await p.isVisible('#greenToggle')) || await p.isChecked('#greenToggle')) out += 'the tick is missing or ticked by default. ';
    const off = { png: await pic('png'), svg: await pic('svg'), tikz: await pic('tikz'), beamer: await pic('beamer') };
    if (Object.values(off).some(s => /#2d6a39|e1efdf|claimgreen/i.test(s))) out += 'green in the statistician exports with the tick off. ';
    /* 4. Statistician view, tick on: the drawing and every export; remembered in the browser */
    await p.check('#greenToggle'); await p.waitForTimeout(150);
    d = await drawn();
    if (d.filter(x => x.claimed && x.badge && !x.strike).map(x => x.label).join() !== 'H1,H2') out += `statistician, tick on: ${JSON.stringify(d.filter(x => x.rejected))}. `;
    if (await p.evaluate(() => localStorage.getItem('mgs-green')) !== '1') out += 'the tick is not remembered. ';
    const on = { png: await pic('png'), svg: await pic('svg'), tikz: await pic('tikz'), beamer: await pic('beamer') };
    if (!greenSVG(on.png) || !greenSVG(on.svg) || greyStrike(on.svg)) out += 'statistician PNG or SVG not green. ';
    if ((on.tikz.match(/draw=claimgreen, fill=claimfill/g) || []).length !== 2 || !/\\definecolor\{claimgreen\}\{HTML\}\{2D6A39\}/.test(on.tikz) || /rejected\] \(n[12]\)/.test(on.tikz)) out += 'statistician TikZ not green. ';
    /* the beamer frames: H1 green from the second overlay, H1 and H2 in the third */
    /* from 1.8.1 a frame too big for the slide keeps each overlay's picture as \\mgsPic1, \\mgsPic2, ... */
    const overlays = on.beamer.split(/\\csname mgsPic\d+\\endcsname\{%/.test(on.beamer) ? /\\csname mgsPic\d+\\endcsname\{%/ : /\\only<\d+>\{%/).slice(1).map(f => (f.match(/draw=claimgreen/g) || []).length);
    if (JSON.stringify(overlays) !== '[0,1,2]') out += `beamer overlays with green: ${JSON.stringify(overlays)}. `;
    /* every rejection with the tick: a closed test too */
    await setup(false, 'simes');
    d = await drawn();
    if (!d.some(x => x.rejected) || !d.filter(x => x.rejected).every(x => x.claimed && x.badge)) out += `statistician closed test with the tick: ${JSON.stringify(d.filter(x => x.rejected))}. `;
    /* a fresh page in the same browser keeps it ticked; unticking puts the grey back */
    const p2 = await c.newPage(); await p2.goto(FILE); await p2.waitForTimeout(500);
    if (!(await p2.evaluate(() => greenRejected))) out += 'not ticked on a fresh page. ';
    await p2.evaluate(() => setTab('export')); await p2.waitForTimeout(100);
    await p2.uncheck('#greenToggle'); await p2.waitForTimeout(100);
    if (await p2.evaluate(() => greenRejected || localStorage.getItem('mgs-green') !== '0')) out += 'unticking did not stick. ';
    await c.close();
    if (out) return out;
  });

  await step('Descriptions on the drawing (1.4.21): the Graph tab\'s tick, off by default and in both views, draws each description under its circle (at most two lines, cut with "…"; in full on hover and in the screen-reader label), with the test captions below it, and in the PNG, SVG, TikZ, beamer, steps and Compare pictures; it is saved in the file and the link and undone with Undo; a template switches it off', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { window.__png = []; const o = svgToPng; svgToPng = (svgStr, m) => { window.__png.push(svgStr); return o(svgStr, m); }; });
    const pic = async kind => p.evaluate(async k => { window.__png = []; exportPayload = null; await showExport(k); return ['png', 'steps'].includes(k) ? window.__png[0] || '' : exportPayload || ''; }, kind);
    const openDetIn = async (pg, id) => { const d = pg.locator('#' + id); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await pg.waitForTimeout(60); } };
    const D = ['Dose 1, primary endpoint', 'OS', 'Progression-free survival at 12 months in all patients', 'Safety <AE> & tolerability'];
    await p.evaluate(D => { setPlain(false); loadGraph(templateJSON('bretz')); setTab('graph'); renderAll(); }, D);
    await p.waitForTimeout(150);
    if (!(await p.isVisible('#descToggle')) || await p.isChecked('#descToggle')) out += 'the tick is missing or ticked at the start. ';
    /* ticked with every description empty: one line says where to add them */
    await p.check('#descToggle'); await p.waitForTimeout(150);
    const none = await p.locator('#descNone').count() ? (await p.locator('#descNone').innerText()).trim() : '';
    if (none !== 'No descriptions yet. Click a hypothesis and open Description and group.') out += `empty note "${none}". `;
    await p.evaluate(() => setPlain(true)); await p.waitForTimeout(150);
    const noneC = await p.locator('#descNone').count() ? (await p.locator('#descNone').innerText()).trim() : '';
    if (noneC !== 'No descriptions yet. Click a question and open Description and group.' || !(await p.isChecked('#descToggle'))) out += `clinician view: note "${noneC}". `;
    await p.evaluate(() => setPlain(false)); await p.waitForTimeout(100);
    /* Undo takes the tick back; then the descriptions are typed in each hypothesis's panel */
    await p.evaluate(() => undo()); await p.waitForTimeout(150);
    if (await p.evaluate(() => !!G.showDesc) || await p.isChecked('#descToggle')) out += 'Undo did not take the tick back. ';
    for (let i = 0; i < 4; i++) {
      await p.locator('[data-node]').nth(i).locator('.node-body').click(); await p.waitForTimeout(100);
      await openDetIn(p, 'det-ndesc');
      await p.fill('#node-desc', D[i]); await p.press('#node-desc', 'Tab'); await p.waitForTimeout(100);
    }
    await p.evaluate(() => setSel(null)); await p.waitForTimeout(100);
    if (await p.locator('#world .ndesc').count()) out += 'descriptions drawn with the tick off. ';
    const offSVG = await pic('svg'), offBeamer = await pic('beamer');
    if (/Dose 1, primary|Progression-free/.test(offSVG)) out += 'descriptions in the SVG with the tick off. ';
    /* beamer frames are scaled to fit only when they show descriptions (Niamh's option 3) */
    if (/mgsPic/.test(offBeamer)) out += 'beamer frames scaled with the tick off. ';
    await p.evaluate(() => setTab('graph')); await p.waitForTimeout(100);
    await p.check('#descToggle'); await p.waitForTimeout(200);
    if (await p.locator('#descNone').count()) out += 'empty note with descriptions. ';
    /* the drawing */
    const dr = await p.evaluate(() => [...document.querySelectorAll('#world [data-node]')].map(g => ({ lines: [...g.querySelectorAll('.ndesc')].map(t => t.textContent), ys: [...g.querySelectorAll('.ndesc')].map(t => +t.getAttribute('y')), tip: (g.querySelector(':scope > title') || {}).textContent || '', aria: g.getAttribute('aria-label') })));
    const want = [['Dose 1, primary', 'endpoint'], ['OS'], ['Progression-free', 'survival at 12 month…'], ['Safety <AE> &', 'tolerability']];
    if (JSON.stringify(dr.map(x => x.lines)) !== JSON.stringify(want)) out += `lines ${JSON.stringify(dr.map(x => x.lines))}. `;
    dr.forEach((x, i) => { if (x.tip !== D[i] || !x.aria.endsWith(', ' + D[i])) out += `H${i + 1} hover "${x.tip}", label "${x.aria}". `; if (x.ys[0] <= 36) out += `H${i + 1} description at y ${x.ys[0]}. `; });
    /* Test mode: the captions go below the description */
    await p.evaluate(() => { ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setTab('test'); }); await p.waitForTimeout(100);
    await p.click('[data-action="enter-test"]'); await p.waitForTimeout(150);
    await p.click('[data-action="step"]'); await p.waitForFunction(() => T && T.step === 1 && !T.running && !animating, null, { timeout: 8000 }).catch(() => {});
    const caps = await p.evaluate(() => [...document.querySelectorAll('#world [data-node]')].map(g => ({ d: Math.max(0, ...[...g.querySelectorAll('.ndesc')].map(t => +t.getAttribute('y'))), c: Math.min(...[...g.querySelectorAll('.ncap')].map(t => +t.getAttribute('y'))) })));
    caps.forEach((x, i) => { if (!(x.c > x.d + 10)) out += `H${i + 1}: caption at ${x.c}, description at ${x.d}. `; });
    /* the pictures */
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(100);
    const png = await pic('png'), svg = await pic('svg'), tikz = await pic('tikz'), beamer = await pic('beamer'), steps = await pic('steps');
    for (const [k, v] of Object.entries({ png, svg, steps })) if (!/>survival at 12 month…<\/text>/.test(v) || !/paint-order="stroke">Safety &lt;AE&gt; &amp;<\/text>/.test(v)) out += `${k} picture lacks the descriptions. `;
    if (!/\\node\[anchor=north, font=\\scriptsize, align=center, fill=white, inner sep=1pt, text=[a-z!0-9]+\] \(n1d\)/.test(tikz) || !/Safety \\textless\{\}AE\\textgreater\{\} \\&\\\\ tolerability/.test(tikz) || !/survival at 12 month\\dots\{\}/.test(tikz)) out += 'TikZ lacks the description nodes. ';
    if (!/below=1pt of n1d/.test(beamer) || /below=1pt of n1,/.test(beamer)) out += 'beamer captions not below the descriptions. ';
    if (!/\\edef\\mgsPicH\{/.test(beamer) || (beamer.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== (beamer.match(/\\only<\d+>\{%/g) || []).length) out += 'beamer frames with descriptions are not scaled to fit. ';
    /* the file and the link carry the tick; a Compare picture follows its own graph */
    const json = await pic('json');
    if (!/"showDesc": true/.test(json)) out += 'not in the file. ';
    const back = await p.evaluate(() => { const t = encodeShare(G); const o = decodeShare(t); return { link: o.showDesc === true, file: deserializeGraph(JSON.parse(exportPayload), false, 1).G.showDesc === true }; });
    if (!back.link || !back.file) out += `round trip ${JSON.stringify(back)}. `;
    const cmp = await p.evaluate(() => graphPicture(serializeGraph(G)));
    if (!/>Dose 1, primary<\/text>/.test(cmp)) out += 'the Compare picture lacks the descriptions. ';
    /* a template starts without them */
    await p.evaluate(() => { setMode('design'); loadGraph(templateJSON('holm')); setTab('graph'); }); await p.waitForTimeout(150);
    if (await p.evaluate(() => !!G.showDesc) || await p.isChecked('#descToggle')) out += 'a template kept the tick. ';
    await p.evaluate(() => { G.showDesc = true; renderAll(); document.getElementById('clearYes').click(); }); await p.waitForTimeout(150);
    if (await p.evaluate(() => !!G.showDesc)) out += 'Clear kept the tick. ';
    await c.close();
    if (out) return out;
  });

  await step('Node shapes (1.4.21): the Graph tab\'s Shape buttons, Circles by default and in both views, draw the hypotheses as rounded boxes (descriptions inside), with the arrows ending on the box edge, the blue dot on the corner and the whole box a target; the PNG, SVG, TikZ, beamer, steps and Compare pictures follow; the shape is saved in the file and the link, undone with Undo, and a template goes back to circles', async () => {
    const c = await b.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    let out = '';
    p.on('pageerror', e => { out += `page error: ${e.message}. `; });
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { window.__png = []; const o = svgToPng; svgToPng = (svgStr, m) => { window.__png.push(svgStr); return o(svgStr, m); }; });
    const pic = async kind => p.evaluate(async k => { window.__png = []; exportPayload = null; await showExport(k); return ['png', 'steps'].includes(k) ? window.__png[0] || '' : exportPayload || ''; }, kind);
    const pressed = () => p.evaluate(() => [...document.querySelectorAll('[data-action="shape"]')].map(x => x.dataset.shape + '=' + x.getAttribute('aria-pressed')).join(' '));
    await p.evaluate(() => { setPlain(false); loadGraph(templateJSON('bretz')); setTab('graph'); }); await p.waitForTimeout(150);
    if (await pressed() !== 'circle=true box=false') out += `buttons at the start: ${await pressed()}. `;
    if (await p.locator('#world [data-node] rect.node-body').count()) out += 'boxes before the button. ';
    await p.click('[data-action="shape"][data-shape="box"]'); await p.waitForTimeout(200);
    if (await pressed() !== 'circle=false box=true' || await p.evaluate(() => G.shape) !== 'box') out += `after Boxes: ${await pressed()}. `;
    if (await p.locator('#world [data-node] rect.node-body').count() !== 4 || await p.locator('#world [data-node] ellipse').count()) out += 'the drawing has not got four boxes. ';
    /* every arrow ends on the edge of its boxes: on a side, or on a rounded corner */
    const edgeOff = await p.evaluate(() => {
      const on = (n, q) => { const dx = Math.abs(q.x - n.x), dy = Math.abs(q.y - n.y), a = n.rx, b = n.ry, r = 8;
        if (dx > a - r && dy > b - r) return Math.abs(Math.hypot(dx - (a - r), dy - (b - r)) - r);
        return Math.min(Math.abs(dx - a) + (dy > b + 1e-6 ? 99 : 0), Math.abs(dy - b) + (dx > a + 1e-6 ? 99 : 0)); };
      const vm = buildVM(); return Math.max(...layoutEdges(vm).map(e => Math.max(on(e.a, e.s), on(e.b, e.e))));
    });
    if (!(edgeOff < 0.01)) out += `an arrow ends ${edgeOff} px off its box. `;
    /* descriptions go inside the box, which grows; the blue dot sits on its corner; a click near the corner selects it */
    await p.evaluate(() => { ['Dose 1, primary endpoint', 'OS', 'Progression-free survival at 12 months', 'Safety'].forEach((d, i) => { G.nodes[i].desc = d; }); G.showDesc = true; renderAll(); fitView(); }); await p.waitForTimeout(200);
    const inBox = await p.evaluate(() => { const g = document.querySelector('#world [data-node]'), body = g.querySelector('.node-body'), h = +body.getAttribute('height') / 2; return { h, ys: [...g.querySelectorAll('.ndesc')].map(t => +t.getAttribute('y')), w: +g.querySelector('.nweight').getAttribute('y') }; });
    if (!(inBox.h === 40 && inBox.ys.length === 2 && inBox.ys.every(y => y > -inBox.h && y < inBox.w) && inBox.w < inBox.h)) out += `description not inside the box: ${JSON.stringify(inBox)}. `;
    await p.locator('[data-node]').nth(0).locator('.node-body').click(); await p.waitForTimeout(150);
    const dot = await p.evaluate(() => { const n = buildVM().nodes[0], h = document.querySelector('#world [data-node] .handle'), a = handleAt(n); return Math.abs(+h.getAttribute('cx') - a.x) + Math.abs(+h.getAttribute('cy') - a.y) + Math.abs(a.x - (n.rx + 6.5 - 14.5 + 14.5 * Math.SQRT1_2)); });
    if (!(dot < 0.11)) out += `blue dot off the corner by ${dot}. `;
    await p.evaluate(() => setSel(null)); await p.waitForTimeout(100);
    const corner = await p.evaluate(() => { const n = buildVM().nodes[0], q = toClient(n.x + n.rx - 4, n.y + n.ry - 4); return { x: q.x, y: q.y, id: n.id, outsideEllipse: ((n.rx - 4) / (nodeRx(n.label) + 10)) ** 2 + ((n.ry - 4) / (NODE_R + 10)) ** 2 > 1 }; });
    await p.mouse.click(corner.x, corner.y); await p.waitForTimeout(150);
    if (!corner.outsideEllipse || await p.evaluate(() => sel && sel.id) !== corner.id) out += `a click in the box's corner did not select it (${JSON.stringify(corner)}). `;
    await p.evaluate(() => setSel(null));
    /* the pictures */
    await p.evaluate(() => { ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setTab('export'); }); await p.waitForTimeout(100);
    const boxSVG = s => (s.match(/<rect x="[-\d.]+" y="[-\d.]+" width="[\d.]+" height="[\d.]+" rx="8" fill=/g) || []).length;
    const png = await pic('png'), svg = await pic('svg'), tikz = await pic('tikz'), beamer = await pic('beamer');
    if (boxSVG(png) !== 4 || boxSVG(svg) !== 4 || /<ellipse/.test(svg)) out += `PNG or SVG boxes: ${boxSVG(png)}, ${boxSVG(svg)}. `;
    if (!/hypbox\/\.style=\{rectangle, rounded corners=0\.13cm/.test(tikz) || (tikz.match(/\\node\[hypbox, minimum width=/g) || []).length !== 4 || !/\{\\scriptsize OS\}\\\\ /.test(tikz)) out += 'TikZ not boxes. ';
    if ((beamer.match(/\\node\[hypbox/g) || []).length < 4) out += 'beamer not boxes. ';
    await p.evaluate(() => { setMode('test'); }); await p.waitForTimeout(100);
    await p.evaluate(() => setTab('test')); await p.click('[data-action="run"]'); await p.waitForFunction(() => T && T.done && !T.running && !animating, null, { timeout: 8000 }).catch(() => {});
    await p.evaluate(() => setTab('export')); await p.waitForTimeout(100);
    const steps = await pic('steps');
    if (boxSVG(steps) < 8) out += `steps picture boxes: ${boxSVG(steps)}. `;
    const capY = await p.evaluate(() => [...document.querySelectorAll('#world [data-node]')].map(g => ({ h: +g.querySelector('.node-body').getAttribute('height') / 2, c: Math.min(...[...g.querySelectorAll('.ncap')].map(t => +t.getAttribute('y'))) })));
    capY.forEach((x, i) => { if (!(x.c >= x.h + 21)) out += `H${i + 1}: Test-mode caption at ${x.c}, under a box ${x.h} px from its centre to its edge (want 21 px or more below). `; });
    await p.evaluate(() => setMode('design')); await p.waitForTimeout(100);
    /* the file, the link, the Compare picture, Undo, a template */
    const json = await pic('json');
    if (!/"shape": "box"/.test(json)) out += 'not in the file. ';
    const back = await p.evaluate(() => ({ link: deserializeGraph(decodeShare(encodeShare(G)), false, 1).G.shape, file: deserializeGraph(JSON.parse(exportPayload), false, 1).G.shape, cmp: (graphPicture(serializeGraph(G)).match(/rx="8" fill=/g) || []).length }));
    if (back.link !== 'box' || back.file !== 'box' || back.cmp !== 4) out += `round trip ${JSON.stringify(back)}. `;
    await p.evaluate(() => setTab('graph')); await p.waitForTimeout(100);
    await p.click('[data-action="shape"][data-shape="circle"]'); await p.waitForTimeout(150);
    if (await p.evaluate(() => G.shape) !== undefined || await p.locator('#world [data-node] ellipse.node-body').count() !== 4) out += 'Circles did not go back. ';
    await p.evaluate(() => undo()); await p.waitForTimeout(150);
    if (await p.evaluate(() => G.shape) !== 'box') out += 'Undo did not bring the boxes back. ';
    await p.evaluate(() => { loadGraph(templateJSON('holm')); setTab('graph'); }); await p.waitForTimeout(150);
    if (await p.evaluate(() => G.shape) === 'box' || await pressed() !== 'circle=true box=false') out += 'a template kept the boxes. ';
    await p.evaluate(() => { G.shape = 'box'; renderAll(); document.getElementById('clearYes').click(); }); await p.waitForTimeout(150);
    if (await p.evaluate(() => G.shape) === 'box') out += 'Clear kept the boxes. ';
    /* the clinician view has the buttons too */
    await p.evaluate(() => setPlain(true)); await p.waitForTimeout(150);
    const lab = await p.evaluate(() => (document.querySelector('#shapeRow .seg') || {}).getAttribute && document.querySelector('#shapeRow .seg').getAttribute('aria-label'));
    if (lab !== 'Shape of the questions on the drawing') out += `clinician view: "${lab}". `;
    await c.close();
    if (out) return out;
  });

  await step('Tab icon and logo (1.4.22): three hypotheses with arrows going round. The four icons (the SVG and the 32 px PNG written into the page, favicon.png and apple-touch-icon.png) each draw the same picture as the SVG at their own size, white at the three hypotheses and blue in the middle of the triangle; the top-bar logo has the same shapes as the icon, with the hypotheses in the page blue and the arrows in the text colour, in the cream and the dark page colours', async () => {
    const fsm = require('fs'), dir = path.dirname(FILE.replace('file://', '')), files = {};
    for (const f of ['favicon.png', 'apple-touch-icon.png']) {
      const fp = path.join(dir, f);
      if (!fsm.existsSync(fp)) return f + ' is missing beside the page';
      files[f] = 'data:image/png;base64,' + fsm.readFileSync(fp).toString('base64');
    }
    /* each icon against the SVG drawn at the icon's own size (32, 64 or 180 px), both on the blue, so the square corners of
       apple-touch-icon.png match: the mean colour difference; then, drawn at 32 px, the colour at the hypotheses and in the middle */
    const r = await ev(async files => {
      const links = [...document.head.querySelectorAll('link[rel="icon"]')].filter(l => l.href.startsWith('data:'));
      const svgLink = links.find(l => l.type === 'image/svg+xml'), pngLink = links.find(l => l.type === 'image/png');
      if (!svgLink || !pngLink) return { missing: links.map(l => l.type) };
      const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
      const draw = (im, n) => { const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'); g.fillStyle = '#1C5A88'; g.fillRect(0, 0, n, n); if (im) g.drawImage(im, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
      const svgIm = await load(svgLink.href);
      /* the icon's shapes and the hypotheses' centres, read from the SVG itself (units of its 32 by 32 box) */
      const svgText = decodeURIComponent(svgLink.href.slice(svgLink.href.indexOf(',') + 1));
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
      const shapes = [...doc.documentElement.children].filter(e => e.tagName !== 'rect').map(e => [e.tagName, ...['d', 'cx', 'cy', 'r', 'stroke-width'].map(a => e.getAttribute(a))].join('|'));
      const nodes = [...doc.querySelectorAll('circle')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]);
      const cx = nodes.reduce((a, q) => a + q[0], 0) / nodes.length, cy = nodes.reduce((a, q) => a + q[1], 0) / nodes.length;
      const out = { nodes, shapes, icons: {} };
      for (const [name, src, n] of [['image/svg+xml', svgLink.href, 32], ['image/png', pngLink.href, 32], ['favicon.png', files['favicon.png'], 64], ['apple-touch-icon.png', files['apple-touch-icon.png'], 180]]) {
        const im = await load(src);
        if (!im) { out.icons[name] = { err: 'does not load' }; continue; }
        if (n !== 32 && (im.naturalWidth !== n || im.naturalHeight !== n)) { out.icons[name] = { err: `is ${im.naturalWidth} x ${im.naturalHeight}, not ${n} x ${n}` }; continue; }
        const d = draw(im, n), ref = draw(svgIm, n);
        let diff = 0;
        for (let k = 0; k < d.length; k += 4) diff += Math.abs(d[k] - ref[k]) + Math.abs(d[k + 1] - ref[k + 1]) + Math.abs(d[k + 2] - ref[k + 2]);
        const s = draw(im, 32), px = (x, y) => { const k = (Math.floor(y) * 32 + Math.floor(x)) * 4; return [s[k], s[k + 1], s[k + 2]]; };
        out.icons[name] = { diff: diff / (n * n * 3), at: nodes.map(q => px(q[0], q[1])), mid: px(cx, cy) };
      }
      return out;
    }, files);
    if (r.missing) return 'icons written into the page: ' + r.missing.join(', ');
    let out = '';
    if (r.nodes.length !== 3) return `the SVG icon has ${r.nodes.length} hypotheses, not 3`;
    if (r.shapes.length !== 9) out += `the SVG icon has ${r.shapes.length} shapes besides its square, not 9 (three hypotheses, three arrow lines, three arrowheads). `;
    const white = c => c[0] > 230 && c[1] > 230 && c[2] > 230;
    const blue = c => Math.abs(c[0] - 0x1C) <= 8 && Math.abs(c[1] - 0x5A) <= 8 && Math.abs(c[2] - 0x88) <= 8;
    for (const [name, v] of Object.entries(r.icons)) {
      if (v.err) { out += `${name} ${v.err}. `; continue; }
      /* the right files give under 0.9 in Chromium, WebKit and Firefox; a whole arrow left out, or one pointing the wrong way,
         gives 1.8 or more */
      if (!(v.diff < 1.2)) out += `${name}: differs from the SVG icon by ${v.diff.toFixed(2)} on average. `;
      v.at.forEach((c, i) => { if (!white(c)) out += `${name}: hypothesis ${i + 1} is ${c}, not white. `; });
      if (!blue(v.mid)) out += `${name}: the middle of the triangle is ${v.mid}, not the blue #1C5A88. `;
    }
    /* the top-bar logo, in the cream and the dark page colours */
    for (const skin of ['cream', 'dark']) {
      const l = await ev(skin => {
        const was = document.documentElement.dataset.skin; document.documentElement.dataset.skin = skin;
        const svg = document.querySelector('.topbar .brand svg');
        const probe = document.createElement('span'); document.body.appendChild(probe);
        const colour = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
        const res = svg ? {
          box: [svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('viewBox'), svg.getAttribute('aria-hidden')],
          shapes: [...svg.children].map(e => [e.tagName, ...['d', 'cx', 'cy', 'r', 'stroke-width'].map(a => e.getAttribute(a))].join('|')),
          circles: [...svg.querySelectorAll('circle')].map(c => getComputedStyle(c).fill),
          shafts: [...svg.querySelectorAll('path[stroke-width]')].map(q => getComputedStyle(q).stroke),
          heads: [...svg.querySelectorAll('path:not([stroke-width])')].map(q => getComputedStyle(q).fill),
          accent: colour('--accent'), ink: colour('--ink')
        } : null;
        probe.remove();
        if (was === undefined) delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin = was;
        return res;
      }, skin);
      if (!l) { out += 'no logo in the top bar. '; break; }
      if (l.box.join(' ') !== '30 30 0 0 32 32 true') out += `${skin}: the logo's box is ${l.box.join(' ')}. `;
      if (l.shapes.join(' ; ') !== r.shapes.join(' ; ')) { out += `${skin}: the logo's shapes are not the icon's (${l.shapes.length} shapes; the first that differs is ${l.shapes.find((x, i) => x !== r.shapes[i]) || 'one missing'}). `; }
      if (l.circles.length !== 3 || l.shafts.length !== 3 || l.heads.length !== 3) out += `${skin}: the logo has ${l.circles.length} hypotheses, ${l.shafts.length} arrow lines and ${l.heads.length} arrowheads. `;
      l.circles.forEach((c, i) => { if (c !== l.accent) out += `${skin}: logo hypothesis ${i + 1} is ${c}, not the page blue ${l.accent}. `; });
      l.shafts.concat(l.heads).forEach((c, i) => { if (c !== l.ink) out += `${skin}: logo arrow part ${i + 1} is ${c}, not the text colour ${l.ink}. `; });
    }
    if (out) return out;
  });

  await step('Quick start (1.4.23): docs/quick-start.md is there, with the version the footer shows; every name in bold in it is the label of its control on the page, or for a name with no one place any button, menu item, tab or tick box (fresh page, Test tab, after Run test, Export tab); its two screenshots are there at 1200 x 720, each with alt text; from 1.8.0 its "How do I…?" section has a PNG picture for each of nine tasks, and each task\'s numbers run 1, 2, ... with a ring named for each in the picture\'s alt text; the README and the user guide link to it; the first line of Help links to it on the live site (the Open Graph address plus docs/quick-start.html), in a new tab', async () => {
    const fsm = require('fs'), dir = path.dirname(FILE.replace('file://', '')), qp = path.join(dir, 'docs', 'quick-start.md');
    if (!fsm.existsSync(qp)) return 'docs/quick-start.md is missing';
    const md = fsm.readFileSync(qp, 'utf8');
    let out = '';
    const ver = (await page.locator('#versionBtn').innerText()).trim().replace(/^v/, ''), vm = md.match(/· version (\S+)/);
    if (!vm || vm[1] !== ver) out += `the version line says ${vm ? vm[1] : 'nothing'}, the footer ${ver}. `;
    /* the two screenshots of 1.4.23 in markdown, and from 1.8.0 one picture for each task under "How do I…?", as an img tag
       with the width to show it at (its pictures are taken at twice that, or 1.35 times for the presentation view) */
    const IMG = /<img src="([^"]+)" width="(\d+)" alt="([^"]*)">/g;
    const pics = [...[...md.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map(m => [m[0], m[1], m[2], 0]), ...[...md.matchAll(IMG)].map(m => [m[0], m[3], m[1], +m[2]])];
    const HOW = ['template', 'add', 'arrow', 'weight', 'test', 'step', 'download', 'share', 'present'];
    if (pics.length !== 2 + HOW.length) out += `${pics.length} pictures, not ${2 + HOW.length}. `;
    for (const [, alt, src, shown] of pics) {
      if (!alt.trim()) out += `${src} has no alt text. `;
      const fp = path.join(dir, 'docs', src);
      if (!fsm.existsSync(fp)) { out += `${src} is missing. `; continue; }
      const png = fsm.readFileSync(fp), w = png.readUInt32BE(16), h = png.readUInt32BE(20);
      if (png.toString('latin1', 1, 4) !== 'PNG') out += `${src} is not a PNG. `;
      if (/^quick-start-how-/.test(src)) { if (w < 700 || w > 1700 || h > 1400) out += `${src} is ${w} x ${h}. `; if (!shown || shown > w || shown < w / 2.5) out += `${src} is shown ${shown || 'at its own'} width for ${w} px. `; }
      else if (w !== 1200 || h !== 720) out += `${src} is ${w} x ${h}. `;
    }
    for (const k of HOW) if (!pics.some(([, , src]) => src === `quick-start-how-${k}.png`)) out += `no picture quick-start-how-${k}.png. `;
    /* each "How do I…?" task: its numbers (1), (2), ... run in order from 1, and its picture's alt text names a ring for each */
    const how = md.split('## How do I…?')[1];
    if (!how) out += 'no "How do I…?" section. ';
    else for (const part of how.split('\n## ')[0].split('\n### ').slice(1)) {
      const title = part.split('\n')[0], im = part.match(/<img src="([^"]+)" width="(\d+)" alt="([^"]*)">/), pic = im && [im[0], im[3]];
      const text = part.replace(IMG, ''), nums = [...text.matchAll(/\((\d)\)/g)].map(m => +m[1]);
      if (!pic) { out += `"${title}" has no picture. `; continue; }
      if (!nums.length || nums.some((n, i) => n !== i + 1)) out += `"${title}": numbers ${nums.join(', ')}. `;
      for (const n of nums) if (!new RegExp(`\\b[Rr]ing ${n}\\b`).test(pic[1])) out += `"${title}": the alt text names no ring ${n}. `;
      if (new RegExp(`\\b[Rr]ing ${nums.length + 1}\\b`).test(pic[1])) out += `"${title}": the alt text names a ring the text does not. `;
    }
    if (!fsm.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('](docs/quick-start.md)')) out += 'the README does not link to it. ';
    if (!fsm.readFileSync(path.join(dir, 'docs', 'user-guide.md'), 'utf8').includes('](quick-start.md)')) out += 'the user guide does not link to it. ';
    /* the names in bold, against the labels on a fresh page, in the Test tab, after Run test and in the Export tab. A name
       the quick start ties to one place must be the label of that control; any other name may be any label on the page. */
    const names = [...new Set([...md.matchAll(/\*\*([^*]+)\*\*/g)].map(m => m[1].trim()))];
    if (names.length < 10) out += `only ${names.length} names in bold. `;
    const PLACE = {
      'Templates…': '#templateSelect option[value=""]', 'More': '#moreMenu > summary', 'Clear graph…': '#clearBtn',
      'Design': '#modeDesign', 'Test': '#tabbtn-test', 'Export': '#tabbtn-export',
      'Run test': '#tab-test [data-action="run"]', 'Step through it': '#tab-test [data-action="enter-test"]',
      'Step': '#tab-test [data-action="step"]', 'Reset': '#tab-test [data-action="reset"]',
      'Download': '#downloadBtn', 'Present': '#presentBtn', 'Plain language': 'label.plain-switch',
      'SAP / protocol text': '#tab-export [data-export="sap"]', 'Share link': '#tab-export [data-export="link"]', 'Save as a file': '#tab-export [data-export="json"]',
      /* 1.8.0, "How do I…?" */
      '+ Hypothesis': '#addNodeBtn', 'Step back': '#tab-test [data-action="step-back"]', 'Open a saved graph': '#tab-export [data-export="load"]',
      'Next →': '.present-bar .btn.primary', 'Exit': '.present-bar .btn:last-child'
    };
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    const labels = new Set(), placed = new Set();
    let help = null;
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (quick start): ' + e.message));
      p2.on('console', m => { if (m.type() === 'error' && !/fonts\.g|font|ERR_|net::/.test(m.text())) errors.push('console (quick start): ' + m.text()); });
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const grab = async () => {
        const r = await p2.evaluate(place => ({
          all: [...document.querySelectorAll('button, option, summary, label, a, [role="tab"]')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
          at: Object.entries(place).filter(([n, sel]) => { const e = document.querySelector(sel); return e && e.textContent.replace(/\s+/g, ' ').trim() === n; }).map(([n]) => n)
        }), PLACE);
        r.all.forEach(t => labels.add(t)); r.at.forEach(n => placed.add(n));
      };
      await grab();
      await p2.click('#tabbtn-test'); await p2.waitForTimeout(200); await grab();
      await p2.click('#tab-test [data-action="run"]');
      await p2.waitForFunction(() => document.querySelector('#tab-test .result-card'), null, { timeout: 30000 }); await grab();
      await p2.click('#tabbtn-export'); await p2.waitForTimeout(200); await grab();
      await p2.click('#helpBtn'); await p2.waitForTimeout(150);
      help = await p2.evaluate(() => {
        const first = document.querySelector('#modalBody p'), a = first && first.querySelector('a');
        const site = (document.querySelector('meta[property="og:url"]') || {}).content;
        return { first: first ? first.textContent.replace(/\s+/g, ' ').trim() : '', href: a ? a.getAttribute('href') : '', target: a ? a.target : '', rel: a ? a.rel : '', text: a ? a.textContent : '', site };
      });
    } finally { await ctx.close(); }
    const missing = names.filter(n => PLACE[n] ? !placed.has(n) : !labels.has(n));
    if (missing.length) out += `not the label in its place on the page: ${missing.join(', ')}. `;
    if (!help.href) out += `the first line of Help has no link (${help.first.slice(0, 60)}). `;
    else {
      if (help.href !== help.site + 'docs/quick-start.html') out += `the Help link goes to ${help.href}. `;
      if (help.target !== '_blank' || !/noopener/.test(help.rel)) out += `the Help link opens with target "${help.target}" and rel "${help.rel}". `;
      if (help.text !== 'quick start') out += `the Help link reads "${help.text}". `;
    }
    if (out) return out;
  });

  await step('Beamer captions (1.4.24): "Final result" only once the procedure has stopped (Bretz et al., 2009, Algorithm 1, p. 591). Bonferroni-Holm, p = 0.001, 0.01, 0.02: after one step the last caption ends "Still open: H2 and H3.", after Run to the end "Final result: all hypotheses rejected."; What if, H1 rejected by hand: "Still open: H2 and H3."; Weighted Simes, p = 0.01, 0.012, 0.015, not yet run: the initial graph only, captioned as a closed test, and a line to run the test, not the Bonferroni run; after Run test the result frame rejects H1, H2 and H3', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (beamer captions): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const load = (p, type) => p2.evaluate(([p, type]) => { const o = templateJSON('holm'); o.nodes.forEach((n, i) => { n.p = p[i]; }); if (type) o.test = { type, upscale: false, corr: {} }; loadGraph(o); setTab('test'); }, [p, type]);
      const beamer = async () => {
        const r = await p2.evaluate(() => { showExport('beamer'); const d = document.querySelector('#exportOut p'); return { tex: exportPayload, desc: d ? d.textContent : '' }; });
        /* a caption line ends in % when the frame is measured (frames too big for the slide, from 1.8.1) */
        r.caps = (r.tex.match(/\\only<\d+>\{\\small [^\n]*/g) || []).map(x => x.replace(/^\\only<\d+>\{\\small /, ''));
        r.last = r.caps[r.caps.length - 1] || '';
        return r;
      };
      await load(['0.001', '0.01', '0.02']);
      await p2.click('#tab-test [data-action="enter-test"]'); await p2.waitForTimeout(300);
      await p2.click('#tab-test [data-action="step"]');
      await p2.waitForFunction(() => T && T.log.some(l => l.data) && !T.running, null, { timeout: 15000 });
      let r = await beamer();
      if (r.caps.length !== 2 || !/Still open: H2 and H3\.\}%?$/.test(r.last) || /Final result/.test(r.tex)) out += `after one step: ${r.caps.length} captions, the last "${r.last}". `;
      await p2.click('#tab-test [data-action="run"]');
      await p2.waitForFunction(() => T && T.done && !T.running, null, { timeout: 20000 });
      r = await beamer();
      if (r.caps.length !== 4 || !/Final result: all hypotheses rejected\.\}%?$/.test(r.last) || /Still open/.test(r.tex)) out += `after Run to the end: ${r.caps.length} captions, the last "${r.last}". `;
      await load(['', '', '']);
      await p2.click('#tab-test [data-action="mode-whatif"]'); await p2.waitForTimeout(300);
      await p2.locator('#world [data-node]').first().click();
      await p2.waitForFunction(() => T && T.log.some(l => l.data) && !T.running, null, { timeout: 15000 });
      r = await beamer();
      if (r.caps.length !== 2 || !/^Rejected H1 \(what if\)/.test(r.last) || !/Still open: H2 and H3\.\}%?$/.test(r.last) || /Final result/.test(r.tex)) out += `What if: ${r.caps.length} captions, the last "${r.last}". `;
      await load(['0.01', '0.012', '0.015'], 'simes');
      await p2.evaluate(() => setMode('design')); await p2.waitForTimeout(200);
      r = await beamer();
      if (r.caps.length !== 1 || !/closed test with Weighted Simes tests/.test(r.caps[0])) out += `Simes, not run: ${r.caps.length} captions, the first "${r.caps[0]}". `;
      if (!/Run the test in the Test tab to add a frame with its result/.test(r.desc) || /Bonferroni/.test(r.desc)) out += `Simes, not run: the line under the button reads "${r.desc}". `;
      await p2.evaluate(() => setTab('test')); await p2.waitForTimeout(200);
      await p2.click('#tab-test [data-action="run"]');
      await p2.waitForFunction(() => T && T.closed && T.done, null, { timeout: 30000 });
      r = await beamer();
      if (r.caps.length !== 2 || !/rejected H1, H2 and H3/.test(r.last)) out += `Simes after Run test: ${r.caps.length} captions, the last "${r.last}". `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Greek letters in TikZ (1.4.24): a symbolic weight η, an edge weight 1/2·α (typed as alpha_), a label Hἀ and a group ά (Greek Extended letters), and a title with ϖ reach the TikZ picture and the beamer frame as LaTeX names (the beamer frame writes weights as numbers), with no Greek character left; both compile with pdflatex where it is installed', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '', tex = null;
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (Greek in TikZ): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      tex = await p2.evaluate(() => {
        const o = templateJSON('holm');
        o.nodes[0].wexpr = 'η'; o.nodes[1].label = 'Hἀ'; o.nodes[2].group = 'ά group'; o.edges[0].expr = '1/2*α'; o.title = 'Test ϖ';
        loadGraph(o);
        const grab = k => { showExport(k); return exportPayload; };
        return { tikz: grab('tikz'), beamer: grab('beamer'), w: G.nodes[0].wexpr, e: G.edges[0].expr };
      });
    } finally { await ctx.close(); }
    if (tex.w !== 'η' || tex.e !== '1/2*α') return `the graph did not load the symbolic weights (${tex.w}, ${tex.e})`;
    for (const [name, t] of [['TikZ', tex.tikz], ['beamer', tex.beamer]]) {
      const g = t.split('\n').find(l => /[Ͱ-Ͽἀ-῿]/.test(l));
      if (g) out += `${name}: a Greek character reaches LaTeX: ${g.slice(0, 120)}. `;
      /* the beamer frames write the weights as numbers, so only the TikZ picture has the symbolic ones */
      for (const want of [...(name === 'TikZ' ? ['$\\eta$', '$1/2\\cdot \\alpha$'] : []), 'H$\\alpha$', '$\\alpha$ group']) if (!t.includes(want)) out += `${name}: no ${want}. `;
    }
    if (!tex.tikz.includes('Test $\\varpi$')) out += 'TikZ: the title is not "Test $\\varpi$". ';
    if (!tex.beamer.includes('\\begin{frame}{Test $\\varpi$}')) out += 'beamer: the frame title is not "Test $\\varpi$". ';
    /* compile both where pdflatex is installed (not on the GitHub runner) */
    const cp = require('child_process'), fsm = require('fs'), os = require('os');
    let have = true; try { cp.execSync('pdflatex --version', { stdio: 'ignore' }); } catch (e) { have = false; }
    if (have) {
      const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-greek-'));
      const docs = {
        tikz: ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, positioning, fit}', '\\begin{document}', tex.tikz, '\\end{document}'],
        beamer: ['\\documentclass{beamer}', '\\usepackage{tikz}', '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, positioning, fit}', '\\begin{document}', tex.beamer, '\\end{document}']
      };
      for (const [k, lines] of Object.entries(docs)) {
        fsm.writeFileSync(path.join(dir, k + '.tex'), lines.join('\n'));
        try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${k}.tex`, { cwd: dir, stdio: 'ignore', timeout: 60000 }); }
        catch (e) { const log = fsm.existsSync(path.join(dir, k + '.log')) ? fsm.readFileSync(path.join(dir, k + '.log'), 'utf8') : ''; out += `${k} does not compile: ${(log.match(/^!.*$/m) || ['no log'])[0]}. `; }
      }
      fsm.rmSync(dir, { recursive: true, force: true });
    }
    if (out) return out;
  });

  await step('Rejected hypotheses (1.4.24): the label, weight and description of a rejected hypothesis reach 4.5 to 1 (WCAG 2.2, 1.4.3) on its fill and on the drawing in the cream, white and dark themes, and in the SVG picture on its fill and on white; TikZ writes their text in black!60 on a black!5 fill, not gray on no fill; the dashed outline keeps its grey', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (rejected grey): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      await p2.evaluate(() => { const o = templateJSON('holm'); o.showDesc = true; o.nodes.forEach((n, i) => { n.p = '0.001'; n.desc = 'Dose ' + (i + 1) + ' versus placebo'; }); loadGraph(o); setTab('test'); });
      await p2.click('#tab-test [data-action="run"]');
      await p2.waitForFunction(() => T && T.done && !T.running && document.querySelectorAll('#world .node.rejected').length === 3, null, { timeout: 20000 });
      for (const skin of ['cream', 'white', 'dark']) {
        /* the drawing's colours change with a transition, so let it end before reading them */
        await p2.evaluate(skin => { document.documentElement.dataset.skin = skin; }, skin); await p2.waitForTimeout(700);
        const r = await p2.evaluate(skin => {
          const root = document.documentElement;
          const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
          const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
          const n = document.querySelector('#world .node.rejected'), fill = getComputedStyle(n.querySelector('.node-body')).fill;
          const canvas = getComputedStyle(document.querySelector('.canvas-wrap')).backgroundColor;
          const t = sel => { const e = n.querySelector(sel); return e ? getComputedStyle(e).fill : null; };
          const res = { label: [t('.nlabel'), fill], weight: [t('.nweight'), fill], description: [t('.ndesc'), canvas], outline: getComputedStyle(n.querySelector('.node-body')).stroke };
          const o = {}; for (const k of ['label', 'weight', 'description']) o[k] = res[k][0] ? con(res[k][0], res[k][1]) : null;
          o.outline = res.outline; o.raw = res;
          return o;
        }, skin);
        for (const k of ['label', 'weight', 'description']) if (r[k] == null || !(r[k] >= 4.5)) out += `${skin}: the ${k} is ${r[k] == null ? 'missing' : r[k].toFixed(2) + ' to 1 (' + r.raw[k].join(' on ') + ')'}. `;
        if (skin !== 'dark' && r.outline !== 'rgb(139, 146, 153)') out += `${skin}: the outline is ${r.outline}, not the grey #8B9299. `;
      }
      const ex = await p2.evaluate(() => { const g = k => { showExport(k); return exportPayload; }; return { svg: g('svg'), tikz: g('tikz') }; });
      const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      /* every hypothesis is rejected and there are no arrows, groups or title, so every text in the picture is a rejected hypothesis's */
      const fills = [...new Set([...ex.svg.matchAll(/<text[^>]* fill="(#[0-9a-fA-F]{6})"/g)].map(m => m[1].toLowerCase()))];
      if (!fills.length) out += 'no text in the SVG picture. ';
      for (const f of fills) for (const bg of ['#f1f2f3', '#ffffff']) if (!(con(f, bg) >= 4.5)) out += `SVG: text ${f} is ${con(f, bg).toFixed(2)} to 1 on ${bg}. `;
      if ((ex.svg.match(/stroke="#9aa0a6" stroke-width="1.8" stroke-dasharray="4 3"/g) || []).length !== 3) out += 'SVG: the three dashed grey outlines changed. ';
      if (/text=gray\b/.test(ex.tikz)) out += 'TikZ: text=gray is still written. ';
      if (!/rejected\/\.style=\{draw=gray, dashed, text=black!60, fill=black!5\}/.test(ex.tikz)) out += 'TikZ: the rejected style is not draw=gray, dashed, text=black!60, fill=black!5 (5.2 to 1, on a coloured band too). ';
      if ((ex.tikz.match(/text=black!60\] \(n\dd\)/g) || []).length !== 3) out += 'TikZ: the three descriptions are not in black!60. ';
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Long labels (1.4.24): with no width limit, a label of 35 or 71 characters fits inside its circle and inside its box, with at least 4 px to spare each side, on the drawing and in the SVG picture, and in a circle the top corners of the label\'s box lie inside the ellipse; up to 1.4.23 a hypothesis was at most 220 px wide', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (long labels): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const labels = ['Dose 1, primary endpoint at week 52', 'Overall survival in the PD-L1 positive population at the final analysis'];
      for (const shape of ['circle', 'box']) {
        const r = await p2.evaluate(([labels, shape]) => {
          const o = templateJSON('holm');
          o.nodes = labels.map((l, i) => ({ id: String(i), label: l, weight: i ? '0' : '1', x: 0, y: i * 140, p: '', group: '' })); o.edges = [];
          if (shape === 'box') o.shape = 'box';
          loadGraph(o);
          /* [label width, shape width, the larger of the label box's two top corners in ellipse units (circles)] */
          const corner = (t, cx, cy, rx, ry) => Math.max(...[t.x, t.x + t.width].map(x => ((x - cx) / rx) ** 2 + ((t.y - cy) / ry) ** 2));
          const drawn = [...document.querySelectorAll('#world [data-node]')].map(g => { const t = g.querySelector('.nlabel').getBBox(), e = g.querySelector('.node-body').getBBox(); return [t.width, e.width, corner(t, e.x + e.width / 2, e.y + e.height / 2, e.width / 2, e.height / 2)]; });
          showExport('svg');
          const host = document.createElement('div'); host.innerHTML = exportPayload; document.body.appendChild(host);
          const pic = [...host.querySelectorAll('text[font-weight="700"]')].map((t, i) => { const tb = t.getBBox(), e = host.querySelectorAll('ellipse, rect[rx="8"]')[i]; if (!e) return [tb.width, 0, 9]; const eb = e.getBBox(); return [tb.width, eb.width, corner(tb, eb.x + eb.width / 2, eb.y + eb.height / 2, eb.width / 2, eb.height / 2)]; });
          host.remove();
          return { drawn, pic };
        }, [labels, shape]);
        for (const [where, list] of [['drawing', r.drawn], ['picture', r.pic]]) {
          if (list.length !== 2) { out += `${shape}, ${where}: ${list.length} labels found. `; continue; }
          list.forEach(([tw, sw, cn], i) => {
            if (!(tw + 8 <= sw)) out += `${shape}, ${where}: the ${labels[i].length}-character label is ${tw.toFixed(0)} px in a shape ${sw.toFixed(0)} px wide. `;
            if (shape === 'circle' && !(cn <= 1)) out += `${shape}, ${where}: a top corner of the ${labels[i].length}-character label is outside the ellipse (${cn.toFixed(3)}). `;
          });
        }
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('TikZ bands (1.4.24): a band round hypotheses with descriptions is a fit node round its hypotheses, their descriptions and its inner box, and the Needs line adds fit; with a description on one hypothesis only, the other band is written after it, so its name is not covered; where pdflatex is installed, every description in the TikZ picture lies inside its band with room to spare, in circles and in boxes, and in the steps picture neighbouring panels\' bands stay apart; a band with no descriptions is written as before, with no fit', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const tex = {};
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (TikZ bands): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      for (const [k, shape, desc] of [['circle', '', true], ['box', 'box', true], ['plain', '', false], ['mixed', '', 'one']]) {
        tex[k] = await p2.evaluate(([shape, desc]) => {
          const o = templateJSON('parallel');
          const d = ['Dose 1 versus placebo on the primary endpoint', 'Dose 2 versus placebo on the primary endpoint', 'Dose 1 on the key secondary endpoint at week 52', 'Dose 2 on the key secondary endpoint at week 52'];
          o.nodes.forEach((n, i) => { n.desc = desc === 'one' && i ? '' : d[i]; n.group = i < 2 ? 'Primary' : 'Secondary'; n.p = ['0.001', '0.01', '0.3', '0.4'][i]; });
          o.showDesc = !!desc; if (shape) o.shape = shape;
          loadGraph(o); showExport('tikz'); return exportPayload;
        }, [shape, desc]);
      }
      /* the steps picture of the circles graph: three panels side by side (the start, after H1, after H2) */
      await p2.evaluate(() => { const o = JSON.parse(JSON.stringify(serializeGraph(G))); o.nodes.forEach(n => { n.desc = { H1: 'Dose 1 versus placebo on the primary endpoint', H2: 'Dose 2 versus placebo on the primary endpoint', H3: 'Dose 1 on the key secondary endpoint at week 52', H4: 'Dose 2 on the key secondary endpoint at week 52' }[n.label]; }); loadGraph(o); setTab('test'); });
      await p2.click('#tab-test [data-action="run"]');
      await p2.waitForFunction(() => T && T.done && !T.running, null, { timeout: 20000 });
      tex.steps = await p2.evaluate(() => { const t = document.querySelector('#stepsToggle'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); showExport('tikz'); const r = exportPayload; t.checked = false; t.dispatchEvent(new Event('change', { bubbles: true })); return r; });
    } finally { await ctx.close(); }
    for (const k of ['circle', 'box']) {
      const t = tex[k];
      if (!/^% Needs: .*\\usetikzlibrary\{[^}]*\bfit\}/.test(t)) out += `${k}: the Needs line has no fit. `;
      const fits = [...t.matchAll(/\\node\[fit=\{([^}]*)\}[^\]]*\] \((band[A-Z])\) \{\};/g)];
      if (fits.length !== 2) { out += `${k}: ${fits.length} fit bands, not 2. `; continue; }
      const want = k === 'circle' ? [['(n1)', '(n2)', '(n1d)', '(n2d)'], ['(n3)', '(n4)', '(n3d)', '(n4d)']] : [['(n1)', '(n2)'], ['(n3)', '(n4)']];
      fits.forEach((f, i) => { for (const w of want[i]) if (!f[1].includes(w)) out += `${k}: ${f[2]} does not fit ${w}. `; });
      if (/rectangle \(/.test(t)) out += `${k}: a band is still a fixed rectangle. `;
    }
    if (/fit/.test(tex.plain) || !/\\draw\[fill=gray!12, draw=gray!40, rounded corners=6pt\] \([-\d.]+, [-\d.]+\) rectangle/.test(tex.plain)) out += 'without descriptions the bands are not written as before. ';
    {
      /* one description: the Primary band is sized by LaTeX, the Secondary band is fixed and written after it, after the hypotheses */
      const m = tex.mixed, fitAt = m.indexOf('\\node[fit='), secAt = m.indexOf('{Secondary};'), lastHyp = m.lastIndexOf('\\node[hyp');
      if (fitAt < 0 || secAt < 0 || !(secAt > fitAt) || !(fitAt > lastHyp)) out += `one description: the bands are not written after the hypotheses in their order (fit at ${fitAt}, Secondary at ${secAt}, last hypothesis at ${lastHyp}). `;
    }
    if ((tex.steps.match(/\\node\[fit=/g) || []).length !== 6 || (tex.steps.match(/name prefix=g\d-/g) || []).length !== 3) out += `the steps picture has ${(tex.steps.match(/\\node\[fit=/g) || []).length} fit bands in ${(tex.steps.match(/name prefix=g\d-/g) || []).length} panels, not 6 in 3. `;
    /* where pdflatex is installed: compile, and read each band's and each description's edges from the log */
    const cp = require('child_process'), fsm = require('fs'), os = require('os');
    let have = true; try { cp.execSync('pdflatex --version', { stdio: 'ignore' }); } catch (e) { have = false; }
    if (have && !out) {
      const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-bands-'));
      for (const k of ['circle', 'box', 'steps']) {
        const inner = k === 'circle' ? ['n1d', 'n2d', 'n3d', 'n4d'] : k === 'box' ? ['n1', 'n2', 'n3', 'n4'] : [];
        const probe = ['\\makeatletter'];
        const names = k === 'steps' ? ['g1-bandA', 'g2-bandA', 'g3-bandA', 'g1-bandB', 'g2-bandB', 'g3-bandB'] : ['bandA', 'bandB', ...inner];
        for (const nm of names) for (const a of ['west', 'east', 'south', 'north']) probe.push(`\\pgfextractx{\\mgsx}{\\pgfpointanchor{${nm}}{${a}}}\\pgfextracty{\\mgsy}{\\pgfpointanchor{${nm}}{${a}}}\\typeout{MGS ${nm} ${a} \\the\\mgsx\\space\\the\\mgsy}`);
        probe.push('\\makeatother');
        const body = tex[k].replace('\\end{tikzpicture}', probe.join('\n') + '\n\\end{tikzpicture}');
        fsm.writeFileSync(path.join(dir, k + '.tex'), ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, fit}', '\\newdimen\\mgsx \\newdimen\\mgsy', '\\begin{document}', body, '\\end{document}'].join('\n'));
        try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${k}.tex`, { cwd: dir, stdio: 'ignore', timeout: 60000 }); }
        catch (e) { out += `${k} does not compile. `; continue; }
        const log = fsm.readFileSync(path.join(dir, k + '.log'), 'utf8'), at = {};
        for (const m of log.matchAll(/MGS ([\w-]+) (\w+) ([-\d.]+)pt ([-\d.]+)pt/g)) (at[m[1]] = at[m[1]] || {})[m[2]] = [+m[3], +m[4]];
        if (k === 'steps') {
          /* at least 5 pt between neighbouring panels' bands */
          for (const bd of ['bandA', 'bandB']) for (const [l, r] of [['g1', 'g2'], ['g2', 'g3']]) {
            const L2 = at[`${l}-${bd}`], R2 = at[`${r}-${bd}`];
            if (!L2 || !R2) { out += `steps: no position for ${l}-${bd} or ${r}-${bd}. `; continue; }
            const g = R2.west[0] - L2.east[0];
            if (!(g >= 5)) out += `steps: ${l}-${bd} and ${r}-${bd} are ${g.toFixed(1)} pt apart. `;
          }
          continue;
        }
        inner.forEach((nm, i) => {
          const band = at[i < 2 ? 'bandA' : 'bandB'], d = at[nm];
          if (!band || !d) { out += `${k}: no position for ${nm}. `; return; }
          /* at least 5 pt (about 10 px on the drawing) between the text's box and the band's edge */
          const room = Math.min(d.west[0] - band.west[0], band.east[0] - d.east[0], d.south[1] - band.south[1]);
          if (!(room >= 5)) out += `${k}: ${nm} is ${room.toFixed(1)} pt from its band's edge. `;
        });
      }
      fsm.rmSync(dir, { recursive: true, force: true });
    }
    if (out) return out;
  });

  await step('Matrix tab grey (1.4.25): in Test mode, with Current graph, the dash of a rejected hypothesis reaches 4.5 to 1 (WCAG 2.2, 1.4.3) on the panel in the cream, white and dark themes, in the ordinary and the entangled Matrix view; up to 1.4.24 it was --rej, 3.1 to 1 in cream', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (Matrix grey): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      for (const kind of ['ordinary', 'entangled']) {
        await p2.evaluate(kind => { loadGraph(kind === 'entangled' ? entangledTemplateJSON('maurerFig2') : templateJSON('holm')); G.nodes.forEach((n, i) => { n.p = i ? '0.9' : '0.0001'; }); renderAll(); setTab('test'); }, kind);
        await p2.click('#tab-test [data-action="run"]');
        await p2.waitForFunction(() => T && T.done && !T.running && document.querySelectorAll('#world .node.rejected').length >= 1, null, { timeout: 20000 });
        for (const skin of ['cream', 'white', 'dark']) {
          await p2.evaluate(skin => { document.documentElement.dataset.skin = skin; setTab('matrix'); mxView = 'current'; renderMatrixPanel(); }, skin); await p2.waitForTimeout(400);
          const r = await p2.evaluate(() => {
            const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
            const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
            const bgOf = el => { let bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(.*, 0\)|transparent/.test(bg)) { bg = getComputedStyle(el).backgroundColor; el = el.parentElement; } return bg; };
            const dashes = [...document.querySelectorAll('#mx-dyn td')].filter(t => t.textContent.trim() === '–');
            return { n: dashes.length, worst: Math.min(...dashes.map(t => con(getComputedStyle(t).color, bgOf(t)))), fg: dashes.length ? getComputedStyle(dashes[0]).color : '', bg: dashes.length ? bgOf(dashes[0]) : '' };
          });
          if (!r.n) out += `${kind}, ${skin}: no dash for a rejected hypothesis. `;
          else if (!(r.worst >= 4.5)) out += `${kind}, ${skin}: the dash is ${r.worst.toFixed(2)} to 1 (${r.fg} on ${r.bg}). `;
        }
        await p2.evaluate(() => { document.documentElement.dataset.skin = 'cream'; setMode('design'); });
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Default-graph picture (1.4.25): the "* lost" note under a sequence that ends early (Maurer and Bretz, 2013, Fig. 2, with ε) reaches 4.5 to 1 (WCAG 2.2, 1.4.3) on the picture\'s white; up to 1.4.24 it was #9aa0a6, 2.6 to 1', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (lost note): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const r = await p2.evaluate(() => {
        loadGraph(entangledTemplateJSON('maurerFig2')); setTab('matrix'); $('det-default').open = true; renderDefaultGraph();
        const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const svg = document.querySelector('#dg-body svg');
        if (!svg) return { err: 'no default-graph picture' };
        const bg = (svg.querySelector('rect') || {}).getAttribute ? svg.querySelector('rect').getAttribute('fill') : '';
        const notes = [...svg.querySelectorAll('text')].filter(t => t.textContent === '* lost').map(t => t.getAttribute('fill'));
        return { bg, notes, worst: Math.min(...notes.map(f => con(f, bg))) };
      });
      if (r.err) return r.err;
      if (r.bg.toLowerCase() !== '#ffffff') out += `the picture's background is ${r.bg}, not white. `;
      if (!r.notes.length) out += 'no "* lost" note in the picture of Fig. 2. ';
      else if (!(r.worst >= 4.5)) out += `the "* lost" note is ${r.worst.toFixed(2)} to 1 (${r.notes[0]} on ${r.bg}). `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Non-Latin labels (1.4.25): labels in Greek, Cyrillic, Chinese, Japanese and Korean, lowercase and uppercase, fit inside their circle and their box with at least 4 px each side, on the drawing and in the SVG picture, and in a circle the top corners of the label\'s box lie inside the ellipse; a Chinese description wraps between characters onto two lines no wider than 130 px, inside its box too, and a longer one is cut with "…"; up to 1.4.24 every such letter counted as an average Latin letter', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (non-Latin labels): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const labels = ['Συνολική επιβίωση', 'ΣΥΝΟΛΙΚΗ ΕΠΙΒΙΩΣΗ', 'Общая выживаемость', 'ОБЩАЯ ВЫЖИВАЕМОСТЬ', '主要终点总生存期分析', '全生存期間の解析', '전체 생존 분석', 'OS 总生存期 (ITT)'];
      for (const shape of ['circle', 'box']) {
        const r = await p2.evaluate(([labels, shape]) => {
          const o = templateJSON('holm');
          o.nodes = labels.map((l, i) => ({ id: String(i), label: l, weight: i ? '0' : '1', x: (i % 2) * 420, y: Math.floor(i / 2) * 150, p: '', group: '' })); o.edges = [];
          if (shape === 'box') o.shape = 'box';
          loadGraph(o);
          const corner = (t, cx, cy, rx, ry) => Math.max(...[t.x, t.x + t.width].map(x => ((x - cx) / rx) ** 2 + ((t.y - cy) / ry) ** 2));
          const drawn = [...document.querySelectorAll('#world [data-node]')].map(g => { const t = g.querySelector('.nlabel').getBBox(), e = g.querySelector('.node-body').getBBox(); return [t.width, e.width, corner(t, e.x + e.width / 2, e.y + e.height / 2, e.width / 2, e.height / 2)]; });
          showExport('svg');
          const host = document.createElement('div'); host.innerHTML = exportPayload; document.body.appendChild(host);
          const pic = [...host.querySelectorAll('text[font-weight="700"]')].map((t, i) => { const tb = t.getBBox(), e = host.querySelectorAll('ellipse, rect[rx="8"]')[i]; if (!e) return [tb.width, 0, 9]; const eb = e.getBBox(); return [tb.width, eb.width, corner(tb, eb.x + eb.width / 2, eb.y + eb.height / 2, eb.width / 2, eb.height / 2)]; });
          host.remove();
          return { drawn, pic };
        }, [labels, shape]);
        for (const [where, list] of [['drawing', r.drawn], ['picture', r.pic]]) {
          if (list.length !== labels.length) { out += `${shape}, ${where}: ${list.length} labels found. `; continue; }
          list.forEach(([tw, sw, cn], i) => {
            if (!(tw + 8 <= sw)) out += `${shape}, ${where}: "${labels[i]}" is ${tw.toFixed(0)} px in a shape ${sw.toFixed(0)} px wide. `;
            if (shape === 'circle' && !(cn <= 1)) out += `${shape}, ${where}: a top corner of "${labels[i]}" is outside the ellipse (${cn.toFixed(3)}). `;
          });
        }
      }
      const descs = ['主要终点为意向治疗人群的总生存期', '主要终点为意向治疗人群的总生存期，按「研究者」评估的无进展生存期和客观缓解率'];
      for (const shape of ['circle', 'box']) {
        const d = await p2.evaluate(([descs, shape]) => {
          const o = templateJSON('holm');
          o.nodes = descs.map((t, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i ? '0' : '1', x: i * 420, y: 0, p: '', group: '', desc: t })); o.edges = [];
          o.showDesc = true; if (shape === 'box') o.shape = 'box';
          loadGraph(o);
          return [...document.querySelectorAll('#world [data-node]')].map(g => { const e = g.querySelector('.node-body').getBBox(); return { body: [e.x, e.x + e.width], lines: [...g.querySelectorAll('.ndesc')].map(t => { const b = t.getBBox(); return [t.textContent, b.width, b.x, b.x + b.width]; }) }; });
        }, [descs, shape]);
        if (d.length !== 2) { out += `${shape}: ${d.length} hypotheses with descriptions. `; continue; }
        d.forEach((n, i) => {
          if (n.lines.length !== 2) out += `${shape}: description ${i + 1} has ${n.lines.length} lines, not 2. `;
          for (const [txt, w, x0, x1] of n.lines) {
            if (!(w <= 132)) out += `${shape}: the line "${txt}" is ${w.toFixed(0)} px wide (wrap at 130). `;
            if (shape === 'box' && !(x0 >= n.body[0] + 4 && x1 <= n.body[1] - 4)) out += `${shape}: the line "${txt}" is not inside its box. `;
          }
        });
        if (d[0].lines.map(l => l[0]).join('') !== descs[0]) out += `${shape}: the short description lost characters (${d[0].lines.map(l => l[0]).join(' | ')}). `;
        if (!d[1].lines.length || !d[1].lines[d[1].lines.length - 1][0].endsWith('…')) out += `${shape}: the long description is not cut with "…". `;
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Room for wide hypotheses (1.4.25): after Arrange in every shape at every gap, and after Import from R and the default-graph text with long names (in two rows and on a circle), no two hypotheses (shape and description) overlap, two in the same row are at least 40 px apart, and on a circle or after an import every two are 40 px apart across or down (the space between rows: check "Room between rows (1.4.28)"); every template, ordinary and entangled, in circles and boxes, arranges exactly as with the 1.4.24 spacing, and an import of 1 to 40 hypotheses with no names or short names lands in the 1.4.24 places (a frozen copy of the 1.4.24 code); up to 1.4.24 the gap did not depend on how wide the hypotheses were', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (room): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      /* the closest pair, measured on the drawing: the shape and the description lines of each hypothesis, by bounding box */
      const closest = () => p2.evaluate(() => {
        const bx = G.nodes.map(n => { const g = document.querySelector(`#world [data-node="${n.id}"]`); const parts = [...g.querySelectorAll('.node-body, .ndesc')].map(e => e.getBBox()); return { x0: n.x + Math.min(...parts.map(b => b.x)), x1: n.x + Math.max(...parts.map(b => b.x + b.width)), y0: n.y + Math.min(...parts.map(b => b.y)), y1: n.y + Math.max(...parts.map(b => b.y + b.height)), label: n.label }; });
        /* d: how far apart across or down (negative: overlapping); row: the closest pair whose centres are level */
        let worst = { d: Infinity }, row = { d: Infinity };
        for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
          const a = bx[i], c = bx[j], level = Math.abs(G.nodes[i].y - G.nodes[j].y) < 1;
          const d = Math.max(Math.max(a.x0, c.x0) - Math.min(a.x1, c.x1), Math.max(a.y0, c.y0) - Math.min(a.y1, c.y1));
          const pair = a.label.slice(0, 12) + ' / ' + c.label.slice(0, 12);
          if (d < worst.d) worst = { d, pair };
          if (level && d < row.d) row = { d, pair };
        }
        return { ...worst, row };
      });
      /* 1. every template keeps the 1.4.24 spacing */
      const same = await p2.evaluate(() => {
        const moved = []; let n = 0;
        const graphs = [...Object.keys(TEMPLATES).map(k => ['t:' + k, () => templateJSON(k)]), ...Object.keys(ENTANGLED_TEMPLATES).map(k => ['e:' + k, () => entangledTemplateJSON(k)])];
        for (const [name, f] of graphs) for (const shape of ['circle', 'line', 'grid', 'tworows', 'column', 'layers']) for (const gap of Object.values(GAPS)) for (const box of [false, true]) {
          const Gt = deserializeGraph(f(), false, 1).G; if (box) Gt.shape = 'box';
          n++; if (JSON.stringify(arrangePositions(Gt, shape, gap, 0, 0)) !== JSON.stringify(arrangePositions(Gt, shape, gap, 0, 0, false))) moved.push(`${name} ${shape} ${gap}${box ? ' box' : ''}`);
        }
        return { n, moved };
      });
      if (same.n < 500 || same.moved.length) out += `templates: ${same.moved.length} of ${same.n} layouts moved (${same.moved.slice(0, 3).join('; ')}). `;
      /* 2. Arrange with long labels, with and without descriptions, in circles and boxes */
      const long = ['Overall survival in the full population', 'Progression-free survival at month 12', 'Objective response rate', 'Quality of life (EORTC QLQ-C30)', 'Overall survival, PD-L1 positive subgroup', 'H6'];
      for (const [shape, desc] of [['circle', false], ['circle', true], ['box', true]]) {
        await p2.evaluate(([long, shape, desc]) => {
          const o = templateJSON('holm');
          o.nodes = long.map((l, i) => ({ id: String(i), label: l, weight: i < 2 ? '1/2' : '0', x: i * 30, y: 0, p: '', group: '', desc: desc ? 'Endpoint ' + (i + 1) + ' in the full population at week 52' : '' }));
          o.edges = [['0', '2'], ['1', '3'], ['2', '4'], ['3', '5']].map(([a, c]) => ({ from: a, to: c, weight: '1', bend: null }));
          if (shape === 'box') o.shape = 'box'; if (desc) o.showDesc = true;
          loadGraph(o); setTab('graph');
        }, [long, shape, desc]);
        for (const gapName of Object.keys(await p2.evaluate(() => GAPS))) for (const arr of ['circle', 'line', 'grid', 'tworows', 'column', 'layers']) {
          await p2.evaluate(([g, a]) => { setGap(g); arrangeAs(a); }, [gapName, arr]); await p2.waitForTimeout(60);
          const w = await closest(), where = `Arrange ${arr}, ${gapName}, ${shape}${desc ? ' with descriptions' : ''}`;
          if (arr === 'circle' ? !(w.d >= 39.5) : !(w.d >= 0)) out += `${where}: ${w.pair} are ${w.d.toFixed(0)} px apart. `;
          if (!(w.row.d >= 39.5)) out += `${where}: ${w.row.pair}, in the same row, are ${w.row.d.toFixed(0)} px apart. `;
        }
      }
      await p2.evaluate(() => setGap('normal'));
      /* 3. Import from R and the default-graph text with long names */
      const names4 = long.slice(0, 4), names10 = Array.from({ length: 10 }, (_, i) => `${['Overall survival in the full population', 'Progression-free survival at month 12', 'Objective response rate at week 24'][i % 3]} ${i + 1}`);
      for (const [kind, names] of [['matrix 4', names4], ['matrix 10', names10]]) {
        const msg = await p2.evaluate(names => {
          setTab('matrix'); $('det-import').open = true;
          $('imp-w').value = 'c(' + names.map((_, i) => (i ? '0' : '1')).join(', ') + ')'; $('imp-g').value = ''; $('imp-names').value = 'c(' + names.map(n => JSON.stringify(n)).join(', ') + ')';
          doImport(); return $('imp-msg').textContent;
        }, names);
        if (!/Built a graph/.test(msg)) { out += `import ${kind}: ${msg}. `; continue; }
        await p2.waitForTimeout(100);
        const w = await closest();
        if (!(w.d >= 39.5)) out += `import ${kind}: ${w.pair} are ${w.d.toFixed(0)} px apart. `;
      }
      const dgMsg = await p2.evaluate(long => {
        setTab('matrix'); $('det-import').open = true;
        $('imp-dg').value = `${long[0]} > ${long[1]} > ${long[2]} : 1/2\n${long[1]} > ${long[0]} > ${long[3]} : 1/2`;
        doImportDefaultGraph(); return $('imp-dg-msg').textContent;
      }, long);
      if (!/Built an entangled graph/.test(dgMsg)) out += `default-graph text: ${dgMsg}. `;
      else { await p2.waitForTimeout(100); const w = await closest(); if (!(w.d >= 39.5)) out += `default-graph text: ${w.pair} are ${w.d.toFixed(0)} px apart. `; }
      /* 4. short names land where they did in 1.4.24 */
      const short = await p2.evaluate(() => {
        setTab('matrix'); $('det-import').open = true;
        $('imp-w').value = 'c(1/2, 1/2, 0, 0, 0)'; $('imp-g').value = ''; $('imp-names').value = '';
        doImport(); return G.nodes.map(n => [n.x, n.y]);
      });
      if (JSON.stringify(short) !== JSON.stringify([[0, 0], [240, 0], [480, 0], [0, 200], [240, 200]])) out += `import with short names: ${JSON.stringify(short)}. `;
      /* the places for 1 to 40 hypotheses with no names, H1 to Hm and short names, against a frozen copy of 1.4.24's autoPositions */
      const auto = await p2.evaluate(() => {
        const auto24 = m => { if (m > 8) return circlePositions(m); const pos = []; if (m <= 3) { for (let i = 0; i < m; i++) pos.push({ x: i * 240, y: 0 }); return pos; } const cols = Math.ceil(m / 2); for (let i = 0; i < m; i++) pos.push(i < cols ? { x: i * 240, y: 0 } : { x: (i - cols) * 240, y: 200 }); return pos; };
        const bad = [];
        for (let m = 1; m <= 40; m++) for (const names of [undefined, Array.from({ length: m }, (_, i) => 'H' + (i + 1)), Array.from({ length: m }, (_, i) => ['OS', 'PFS', 'ORR', 'QoL'][i % 4] + (i + 1))]) if (JSON.stringify(autoPositions(m, names)) !== JSON.stringify(auto24(m))) bad.push(m + (names ? ' ' + names[0] : ''));
        return bad;
      });
      if (auto.length) out += `import places differ from 1.4.24 for ${auto.slice(0, 5).join(', ')}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.27: the Arrange menu inside the drawing. Up to 1.4.26 the menu opened leftwards and downwards at 300 px, and the
     drawing (overflow: hidden) cut it off: at 390 x 664 Circle, Line, Order of testing, Compact, Normal and "Reset arrow
     curves" could not be pressed, at 320 x 568 eight controls (ten with an entangled graph), at 568 x 320 all ten, and at
     1400 x 500 "Reset arrow curves". A control counts as pressable when, brought into view by scrolling the menu itself,
     the point at its centre is the control and lies inside the drawing and on the screen. A finger cannot scroll the
     drawing, so the check never scrolls it, and checks that nothing else did. */
  await step('Arrange menu inside the drawing (1.4.27): with touch at 320 x 568, 390 x 664, 568 x 320, 750 x 342 and 1024 x 768, and with a mouse at 1024 x 768, 1280 x 600, 1400 x 500, 800 x 700 and 911 x 512, each with and without an entangled graph, and on a phone with the page already scrolled, the menu lies inside the drawing on all four sides and on the screen, the Arrange button stays on the screen, and every shape, every Spacing button and "Reset arrow curves" can be brought into view inside it and pressed; at 390 x 664 a tap on Compact and then on Circle arranges the graph; where it fitted in 1.4.26 (1400 x 900 with a mouse, 768 x 1024 with touch) it has no inline style and keeps its flip; a phone turned with the menu open keeps it open and places it again, inside; when the address bar shows (the screen 56 px shorter, same width) the page does not move and the menu stays inside the drawing, at least 160 px tall', async () => {
    let out = '';
    const open = async (p, touch) => { if (touch) await p.tap('#arrangeMenu > summary'); else await p.click('#arrangeMenu > summary'); await p.waitForTimeout(250); };
    const entangle = async p => { await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(250); };
    /* where the menu is, and which controls cannot be pressed; the menu's own scroll is put back to the top */
    const look = p => p.evaluate(() => {
      const menu = $('arrangeMenu'), pop = menu.querySelector('.menu-pop'), wrap = menu.closest('.canvas-wrap');
      const wr = wrap.getBoundingClientRect(), d = { left: wr.left + wrap.clientLeft, top: wr.top + wrap.clientTop };
      d.right = d.left + wrap.clientWidth; d.bottom = d.top + wrap.clientHeight;
      const vw = innerWidth, vh = innerHeight, pr = pop.getBoundingClientRect(), off = [];
      if (pr.left < d.left - 0.5) off.push(`${Math.round(d.left - pr.left)} px past the drawing's left side`);
      if (pr.right > d.right + 0.5) off.push(`${Math.round(pr.right - d.right)} px past its right side`);
      if (pr.top < d.top - 0.5) off.push(`${Math.round(d.top - pr.top)} px above its top`);
      if (pr.bottom > d.bottom + 0.5) off.push(`${Math.round(pr.bottom - d.bottom)} px below its foot`);
      if (pr.left < -0.5 || pr.right > vw + 0.5 || pr.top < -0.5 || pr.bottom > vh + 0.5) off.push('off the screen');
      const ctrls = [...document.querySelectorAll('#shapeGrid [data-shape]'), ...document.querySelectorAll('#gapSeg [data-gap]'), $('arrangeStraight').closest('label')];
      const bad = [];
      for (const el of ctrls) {
        let e = el.getBoundingClientRect(); const q = pop.getBoundingClientRect(), top = q.top + pop.clientTop, foot = top + pop.clientHeight;
        if (e.bottom > foot) pop.scrollTop += Math.ceil(e.bottom - foot); else if (e.top < top) pop.scrollTop -= Math.ceil(top - e.top);
        e = el.getBoundingClientRect();
        const x = e.left + e.width / 2, y = e.top + e.height / 2, hit = document.elementFromPoint(x, y);
        const ok = x > d.left && x < d.right && y > d.top && y < d.bottom && x > 0 && x < vw && y > 0 && y < vh && hit && (hit === el || el.contains(hit));
        if (!ok) bad.push(el.textContent.trim());
      }
      pop.scrollTop = 0;
      const sb = menu.querySelector('summary').getBoundingClientRect();
      return { open: menu.open, off, bad, style: pop.getAttribute('style') || '', flip: pop.classList.contains('flip'), drawingScrolled: wrap.scrollTop || wrap.scrollLeft, buttonOff: sb.top < -0.5 || sb.bottom > vh + 0.5, h: pr.height, roomDrawing: d.bottom - 8 - pr.top, y: scrollY };
    });
    const judge = (at, r) => {
      if (!r.open) { out += `${at}: the menu is not open. `; return; }
      if (r.off.length) out += `${at}: the menu runs ${r.off.join(', ')}. `;
      if (r.bad.length) out += `${at}: ${r.bad.join(', ')} cannot be pressed. `;
      if (r.drawingScrolled) out += `${at}: the drawing scrolled. `;
      if (r.buttonOff) out += `${at}: the Arrange button is off the screen. `;
    };
    const touch = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    for (const [at, opts, t] of [
      ['iPhone SE upright', touch(320, 568), true], ['iPhone 13 upright', touch(390, 664), true], ['iPhone SE sideways', touch(568, 320), true],
      ['iPhone 13 sideways', touch(750, 342), true], ['iPad sideways', touch(1024, 768), true], ['Mouse 1024 x 768', { viewport: { width: 1024, height: 768 } }, false],
      ['Mouse 1280 x 600', { viewport: { width: 1280, height: 600 } }, false], ['Mouse 1400 x 500', { viewport: { width: 1400, height: 500 } }, false],
      ['Mouse 800 x 700', { viewport: { width: 800, height: 700 } }, false], ['Mouse 911 x 512', { viewport: { width: 911, height: 512 } }, false]]) {
      for (const ent of [false, true]) {
        const { c, p } = await page144(opts);
        try { if (ent) await entangle(p); await open(p, t); judge(at + (ent ? ', entangled graph' : ''), await look(p)); } finally { await c.close(); }
      }
    }
    { /* a tap on Compact and then on Circle, at iPhone 13 size: the menu is scrolled to each, never the drawing */
      const { c, p } = await page144(touch(390, 664));
      try {
        await open(p, true);
        const want = await p.evaluate(() => { const cx = G.nodes.reduce((a, n) => a + n.x, 0) / G.nodes.length, cy = G.nodes.reduce((a, n) => a + n.y, 0) / G.nodes.length; return arrangePositions(G, 'circle', GAPS.compact, cx, cy).map(q => [Math.round(q.x), Math.round(q.y)]); });
        const centreOf = sel => p.evaluate(sel => {
          const el = document.querySelector(sel), pop = el.closest('.menu-pop'), q = pop.getBoundingClientRect(), top = q.top + pop.clientTop, foot = top + pop.clientHeight;
          let e = el.getBoundingClientRect();
          if (e.bottom > foot) pop.scrollTop += Math.ceil(e.bottom - foot); else if (e.top < top) pop.scrollTop -= Math.ceil(top - e.top);
          e = el.getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2];
        }, sel);
        let xy = await centreOf('#gapSeg [data-gap="compact"]'); await p.touchscreen.tap(xy[0], xy[1]); await p.waitForTimeout(150);
        if (!(await p.evaluate(() => arrGap === 'compact' && $('arrangeMenu').open))) out += 'iPhone 13 upright: a tap on Compact did not choose it, or closed the menu. ';
        xy = await centreOf('#shapeGrid [data-shape="circle"]'); await p.touchscreen.tap(xy[0], xy[1]); await p.waitForTimeout(800);
        const got = await p.evaluate(() => ({ at: G.nodes.map(n => [Math.round(n.x), Math.round(n.y)]), open: $('arrangeMenu').open, scrolled: document.querySelector('.canvas-wrap').scrollTop }));
        if (JSON.stringify(got.at) !== JSON.stringify(want)) out += `iPhone 13 upright: a tap on Circle did not arrange the graph in a compact circle (${JSON.stringify(got.at)}). `;
        if (got.open) out += 'iPhone 13 upright: the menu stayed open after Circle. ';
        if (got.scrolled) out += 'iPhone 13 upright: the drawing scrolled. ';
      } finally { await c.close(); }
    }
    /* where the menu fitted in 1.4.26 it is placed as then: no inline style, and flipped */
    for (const [at, opts, t] of [['Mouse 1400 x 900', { viewport: { width: 1400, height: 900 } }, false], ['iPad upright', touch(768, 1024), true]]) {
      for (const ent of [false, true]) {
        const { c, p } = await page144(opts);
        try {
          if (ent) await entangle(p); await open(p, t);
          const r = await look(p), where = at + (ent ? ', entangled graph' : '');
          judge(where, r);
          if (r.style || !r.flip) out += `${where}: the menu has ${r.style ? 'the inline style "' + r.style + '"' : ''}${r.flip ? '' : ' lost its flip'}. `;
        } finally { await c.close(); }
      }
    }
    { /* a phone turned with the menu open, both ways, with an entangled graph: the menu is placed again, inside */
      const { c, p } = await page144(touch(390, 664));
      try {
        await entangle(p); await open(p, true);
        for (const [w, h, at] of [[750, 342, 'turned sideways'], [390, 664, 'turned back upright']]) {
          await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400);
          judge(`iPhone 13 ${at} with the menu open`, await look(p));
        }
      } finally { await c.close(); }
    }
    { /* the page already scrolled by hand before the menu opens, on an iPhone SE held sideways with an entangled graph */
      for (const lift of [60, 160]) {
        const { c, p } = await page144(touch(568, 320));
        try {
          await entangle(p);
          await p.evaluate(lift => { const t = $('arrangeMenu').querySelector('summary').getBoundingClientRect().top; window.scrollBy(0, t - lift); }, lift);
          await p.waitForTimeout(100); await open(p, true);
          judge(`iPhone SE sideways, page scrolled to put Arrange ${lift} px from the top`, await look(p));
        } finally { await c.close(); }
      }
    }
    { /* the address bar shows with the menu open (same width, 56 px shorter): the page does not move, the menu keeps
         inside the drawing and at least 160 px tall; scrolled down to it by hand, every control can be pressed */
      const { c, p } = await page144(touch(320, 568));
      try {
        await entangle(p); await open(p, true);
        await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
        await p.setViewportSize({ width: 320, height: 512 }); await p.waitForTimeout(400);
        const r = await look(p), at = 'iPhone SE upright, address bar shown with the menu open';
        if (!r.open) out += `${at}: the menu closed. `;
        if (r.y > 0.5) out += `${at}: the page moved ${Math.round(r.y)} px. `;
        const sides = r.off.filter(x => x !== 'off the screen'); if (sides.length) out += `${at}: the menu runs ${sides.join(', ')}. `;
        if (r.h < Math.min(160, Math.floor(r.roomDrawing)) - 0.5) out += `${at}: the menu is ${Math.round(r.h)} px tall, under the 160 px floor. `;
        await p.evaluate(() => { const q = document.querySelector('#arrangeMenu .menu-pop').getBoundingClientRect(); window.scrollBy(0, Math.ceil(q.bottom - innerHeight + 8)); });
        await p.waitForTimeout(150);
        judge(`${at}, then scrolled down to it`, await look(p));
      } finally { await c.close(); }
    }
    if (out) return out;
  });

  /* 1.4.28: room between rows. Up to 1.4.27 rows were always 0.85 of the gap apart, and at Compact a two-line description
     under a circle came 37 px from the next row in Two rows, Grid and Column, and 38 px in Order of testing */
  await step('Room between rows (1.4.28): after Arrange in Two rows, Grid, Order of testing and Column, at Compact, Normal and Wide, with two-line descriptions under every circle, under the first two circles only, and inside boxes, two neighbouring rows (shape and description, measured on the drawing) are at least 40 px apart down and the rows are evenly spaced; where 1.4.27 already left the room (boxes, Normal, Wide, descriptions hidden) the rows are 0.85 of the gap apart, as in 1.4.27; up to 1.4.27 descriptions under circles came 37 px from the next row at Compact', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (rows): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const two = 'Endpoint in the full population at week 52';
      const looks = [
        ['circles, two-line descriptions under every one', Array(6).fill(two), false, true],
        ['circles, two-line descriptions under the first two only', [two, two, '', '', '', ''], false, true],
        ['boxes, two-line descriptions', Array(6).fill(two), true, true],
        ['circles, descriptions hidden', Array(6).fill(two), false, false]
      ];
      const gaps = await p2.evaluate(() => GAPS);
      for (const [look, descs, box, shown] of looks) {
        await p2.evaluate(([descs, box, shown]) => {
          const o = templateJSON('holm');
          o.nodes = descs.map((d, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < 2 ? '1/2' : '0', x: i * 30, y: 0, p: '', group: '', desc: d }));
          o.edges = [['0', '2'], ['1', '3'], ['2', '4'], ['3', '5']].map(([a, c]) => ({ from: a, to: c, weight: '1', bend: null }));
          if (box) o.shape = 'box'; o.showDesc = shown;
          loadGraph(o); setTab('graph');
        }, [descs, box, shown]);
        for (const gapName of Object.keys(gaps)) for (const arr of ['tworows', 'grid', 'layers', 'column']) {
          await p2.evaluate(([g, a]) => { setGap(g); arrangeAs(a); }, [gapName, arr]); await p2.waitForTimeout(60);
          const r = await p2.evaluate(() => {
            const bx = G.nodes.map(n => { const g = document.querySelector(`#world [data-node="${n.id}"]`); const parts = [...g.querySelectorAll('.node-body, .ndesc')].map(e => e.getBBox()); return { y: n.y, y0: n.y + Math.min(...parts.map(q => q.y)), y1: n.y + Math.max(...parts.map(q => q.y + q.height)) }; });
            const ys = [...new Set(bx.map(q => q.y))].sort((a, c) => a - c);
            let least = Infinity;
            for (let k = 1; k < ys.length; k++) least = Math.min(least, Math.min(...bx.filter(q => q.y === ys[k]).map(q => q.y0)) - Math.max(...bx.filter(q => q.y === ys[k - 1]).map(q => q.y1)));
            return { steps: ys.slice(1).map((y, k) => y - ys[k]), least };
          });
          const where = `Arrange ${arr}, ${gapName}, ${look}`;
          if (r.steps.length < 1) { out += `${where}: only one row. `; continue; }
          if (r.steps.some(d => d !== r.steps[0])) out += `${where}: rows unevenly spaced (${r.steps.join(', ')}). `;
          if (!(r.least >= 39.5)) out += `${where}: neighbouring rows are ${r.least.toFixed(1)} px apart. `;
          const keep = box || !shown || gapName !== 'compact', vgap = Math.round(gaps[gapName] * 0.85);
          if (keep && r.steps[0] !== vgap) out += `${where}: rows ${r.steps[0]} px apart, not ${vgap} as in 1.4.27. `;
          if (!keep && !(r.steps[0] > vgap)) out += `${where}: rows still ${r.steps[0]} px apart. `;
        }
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.28: emoji in labels. Up to 1.4.27 each code point counted as an average letter (0.54 of the font size) where an
     emoji is drawn 1.25 to 1.27: eight emoji were drawn 150 px wide in a 93 px circle, and a joined family counted 81 px
     for 38 px drawn */
  await step('Emoji in labels (1.4.28): labels of emoji (plain, joined, with a skin tone, flags, keycaps, pictographs such as 🕊) and of symbols such as ★ ✓ ♥ ☀ fit inside their circle and their box with at least 4 px each side, on the drawing and in the SVG picture, a circle\'s top corners inside the ellipse, and a label of joined emoji, skin tones, flags or keycaps gets the circle of the same number of plain emoji; a description with emoji keeps every emoji whole, on lines no wider than 130 px, and a longer one is cut with "…" after a whole emoji; up to 1.4.27 eight emoji ran 57 px past their circle', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (emoji labels): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const labels = ['😀😀😀😀', '😀😀😀😀😀😀😀😀', 'OS 🫀', '👍🏽👍🏽👍🏽', '🇬🇧🇫🇷🇩🇪', '👨‍👩‍👧👨‍👩‍👧', '1️⃣2️⃣3️⃣', '★✓♥☀', 'Dose 1 ✅', '☝🏽✌🏽', '😀😀😀', '😀😀', '🕊🕊🕊🕊🕊🕊🕊🕊'];
      for (const shape of ['circle', 'box']) {
        const r = await p2.evaluate(([labels, shape]) => {
          const o = templateJSON('holm');
          o.nodes = labels.map((l, i) => ({ id: String(i), label: l, weight: i ? '0' : '1', x: (i % 2) * 420, y: Math.floor(i / 2) * 150, p: '', group: '' })); o.edges = [];
          if (shape === 'box') o.shape = 'box';
          loadGraph(o);
          const corner = (t, cx, cy, rx, ry) => Math.max(...[t.x, t.x + t.width].map(x => ((x - cx) / rx) ** 2 + ((t.y - cy) / ry) ** 2));
          const drawn = [...document.querySelectorAll('#world [data-node]')].map(g => { const t = g.querySelector('.nlabel').getBBox(), e = g.querySelector('.node-body').getBBox(); return [t.width, e.width, corner(t, e.x + e.width / 2, e.y + e.height / 2, e.width / 2, e.height / 2)]; });
          showExport('svg');
          const host = document.createElement('div'); host.innerHTML = exportPayload; document.body.appendChild(host);
          const pic = [...host.querySelectorAll('text[font-weight="700"]')].map((t, i) => { const tb = t.getBBox(), e = host.querySelectorAll('ellipse, rect[rx="8"]')[i]; if (!e) return [tb.width, 0, 9]; const eb = e.getBBox(); return [tb.width, eb.width, corner(tb, eb.x + eb.width / 2, eb.y + eb.height / 2, eb.width / 2, eb.height / 2)]; });
          host.remove();
          return { drawn, pic };
        }, [labels, shape]);
        for (const [where, list] of [['drawing', r.drawn], ['picture', r.pic]]) {
          if (list.length !== labels.length) { out += `${shape}, ${where}: ${list.length} labels found. `; continue; }
          list.forEach(([tw, sw, cn], i) => {
            if (!(tw + 8 <= sw)) out += `${shape}, ${where}: "${labels[i]}" is ${tw.toFixed(0)} px in a shape ${sw.toFixed(0)} px wide. `;
            if (shape === 'circle' && !(cn <= 1)) out += `${shape}, ${where}: a top corner of "${labels[i]}" is outside the ellipse (${cn.toFixed(3)}). `;
          });
          /* an emoji made of several code points gets the circle of one plain emoji: three with a skin tone, three flags and
             three keycaps that of three plain emoji, two joined families that of two (how wide an emoji is drawn depends on
             the browser and its fonts: 1.04 to 1.27 of the font size) */
          if (shape === 'circle' && where === 'drawing') for (const [i, j] of [[3, 10], [4, 10], [6, 10], [5, 11]]) if (!(Math.abs(list[i][1] - list[j][1]) < 0.5)) out += `circle: "${labels[i]}" is in a circle ${list[i][1].toFixed(0)} px wide, "${labels[j]}" in one ${list[j][1].toFixed(0)} px wide. `;
        }
      }
      const descs = ['OS 👨‍👩‍👧 ☝🏽 in the full population 🇬🇧', 'Overall survival 👨‍👩‍👧 ☝🏽 in the full population 🇬🇧 and quality of life ✅ at week 52 😀😀😀😀😀😀😀😀😀😀 with more words'];
      for (const shape of ['circle', 'box']) {
        const d = await p2.evaluate(([descs, shape]) => {
          const o = templateJSON('holm');
          o.nodes = descs.map((t, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i ? '0' : '1', x: i * 420, y: 0, p: '', group: '', desc: t })); o.edges = [];
          o.showDesc = true; if (shape === 'box') o.shape = 'box';
          loadGraph(o);
          const seg = s => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), x => x.segment);
          return [...document.querySelectorAll('#world [data-node]')].map((g, i) => { const e = g.querySelector('.node-body').getBBox(), whole = new Set(seg(descs[i])); return { body: [e.x, e.x + e.width], lines: [...g.querySelectorAll('.ndesc')].map(t => { const b = t.getBBox(); return [t.textContent, b.width, b.x, b.x + b.width, seg(t.textContent.replace(/…$/, '')).filter(c => c !== ' ' && !whole.has(c))]; }) }; });
        }, [descs, shape]);
        if (d.length !== 2) { out += `${shape}: ${d.length} hypotheses with descriptions. `; continue; }
        d.forEach((n, i) => {
          if (!n.lines.length || n.lines.length > 2) out += `${shape}: description ${i + 1} has ${n.lines.length} lines. `;
          for (const [txt, w, x0, x1, split] of n.lines) {
            if (!(w <= 132)) out += `${shape}: the line "${txt}" is ${w.toFixed(0)} px wide (wrap at 130). `;
            if (split.length) out += `${shape}: the line "${txt}" holds a split character (${JSON.stringify(split[0])}). `;
            if (shape === 'box' && !(x0 >= n.body[0] + 4 && x1 <= n.body[1] - 4)) out += `${shape}: the line "${txt}" is not inside its box. `;
          }
        });
        if (d[0].lines.map(l => l[0]).join(' ') !== descs[0]) out += `${shape}: the short description changed (${d[0].lines.map(l => l[0]).join(' | ')}). `;
        if (!d[1].lines.length || !d[1].lines[d[1].lines.length - 1][0].endsWith('…')) out += `${shape}: the long description is not cut with "…". `;
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.29: R comments in the import boxes. Up to 1.4.28 the Names box was one line, so the browser took the line breaks out
     of pasted R code, and a comment in c(...) became part of a name with no message */
  await step('R comments in the import boxes (1.4.29): the Names box keeps line breaks; R code with comments pasted into Weights, Transition matrix and Names builds the graph the code describes (comments with quotes, brackets and #); a plain list such as H#1, H#2 still gives those names; a line break inside a quoted name becomes a space, in the Names box and, from 1.4.30, in named weights; up to 1.4.28 c("H1", # primary, a line break, "H2") gave the name \'# primary "H2\' with no message', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (R comments): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      await p2.evaluate(() => openImport()); await p2.waitForTimeout(150);
      const tag = await p2.evaluate(() => document.getElementById('imp-names').tagName);
      if (tag !== 'TEXTAREA') out += `the Names box is ${tag}, which takes line breaks out. `;
      /* typed as a person pastes: line breaks kept by the box itself */
      const put = async (sel, text) => { await p2.fill(sel, ''); await p2.focus(sel); await p2.keyboard.insertText(text); };
      await put('#imp-w', 'w <- c(1/2, # primary (OS)\n       1/2, 0) # "weights"');
      await put('#imp-g', 'm <- rbind(H1 = c(0, 1, 0), # H1 passes all (100%)\n           H2 = c(0, 0, 1),\n           H3 = c(1, 0, 0))');
      await put('#imp-names', 'c("OS, ITT", # it\'s primary\n  "H#2", "QoL (EORTC)")');
      const kept = await p2.evaluate(() => document.getElementById('imp-names').value);
      if (!kept.includes('\n')) out += `the Names box lost its line break: ${JSON.stringify(kept)}. `;
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(250);
      const msg = await p2.locator('#imp-msg').innerText();
      if (!/Built a graph with 3 hypotheses/.test(msg)) out += `message: ${msg}. `;
      const g = await p2.evaluate(() => ({ labels: G.nodes.map(n => n.label), w: G.nodes.map(n => Q.exact(n.w)), e: G.edges.map(e => `${G.nodes.findIndex(n => n.id === e.from)}>${G.nodes.findIndex(n => n.id === e.to)}=${Q.exact(e.g)}`).sort() }));
      if (JSON.stringify(g.labels) !== JSON.stringify(['OS, ITT', 'H#2', 'QoL (EORTC)'])) out += `names ${JSON.stringify(g.labels)}. `;
      if (g.w.join() !== '1/2,1/2,0') out += `weights ${g.w.join()}. `;
      if (g.e.join() !== '0>1=1,1>2=1,2>0=1') out += `transitions ${g.e.join()}. `;
      await put('#imp-w', '1/2 1/2'); await put('#imp-g', ''); await put('#imp-names', 'H#1, H#2');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(200);
      const plain = await p2.evaluate(() => G.nodes.map(n => n.label).join('|'));
      if (plain !== 'H#1|H#2') out += `the plain list H#1, H#2 gave ${plain}. `;
      /* a line break inside a quoted name becomes one space (the review of 1.4.29) */
      await put('#imp-w', 'c(1/2, 1/2)'); await put('#imp-g', ''); await put('#imp-names', 'c("Overall\n  survival", "PFS")');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(200);
      const lb = await p2.evaluate(() => G.nodes.map(n => n.label).join('|'));
      if (lb !== 'Overall survival|PFS') out += `a name with a line break gave ${JSON.stringify(lb)}. `;
      /* and in named weights in the Weights box (1.4.30); up to 1.4.29 the line break reached the label */
      await put('#imp-w', 'c("Overall\n  survival" = 1/2, PFS = 1/2)'); await put('#imp-g', ''); await put('#imp-names', '');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(200);
      const lbw = await p2.evaluate(() => G.nodes.map(n => n.label).join('|'));
      if (lbw !== 'Overall survival|PFS') out += `a named weight with a line break gave ${JSON.stringify(lbw)}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.29: the app's own gMCP export read back. Up to 1.4.28 it stopped at the first rownames() line */
  await step('gMCP export read back (1.4.29): for each entangled template, the R code for gMCP from the Export tab and the Power tab\'s gMCP code, pasted into "Entangled graph from gMCP code", build an entangled graph with the same names, component weights and transitions (ε as 1/1000)', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (gMCP read back): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const keys = await p2.evaluate(() => Object.keys(ENTANGLED_TEMPLATES));
      for (const key of keys) {
        const want = await p2.evaluate(k => { loadGraph(entangledTemplateJSON(k)); showExport('gmcp'); return { code: exportPayload, power: powerRCode(), sig: entSig() }; function entSig() { return JSON.stringify({ l: G.nodes.map(n => n.label), c: G.ent.c.map(q => Q.toNum(q)), g: G.ent.comps.map((_, h) => { const v = entViewGraph(G, h); return { w: v.nodes.map(n => Q.toNum(n.w)), r: matrixRows(v, q => Q.toNum(q)) }; }) }); } }, key);
        if (!/matrix2graph/.test(want.code) || !/calcPower/.test(want.power)) { out += `${key}: the Export or Power tab code is not gMCP code. `; continue; }
        for (const [what, code] of [['Export tab', want.code], ['Power tab', want.power]]) {
          await p2.evaluate(() => openImport()); await p2.waitForTimeout(100);
          await p2.fill('#imp-ent', code);
          await p2.click('[data-action="import-ent"]'); await p2.waitForTimeout(250);
          const msg = await p2.locator('#imp-ent-msg').innerText();
          if (!/Built an entangled graph/.test(msg)) { out += `${key}, ${what}: ${msg}. `; continue; }
          const got = await p2.evaluate(() => JSON.stringify({ l: G.nodes.map(n => n.label), c: G.ent.c.map(q => Q.toNum(q)), g: G.ent.comps.map((_, h) => { const v = entViewGraph(G, h); return { w: v.nodes.map(n => Q.toNum(n.w)), r: matrixRows(v, q => Q.toNum(q)) }; }) }));
          if (got !== want.sig) out += `${key}, ${what}: read back as ${got.slice(0, 200)}. `;
          await p2.evaluate(k => loadGraph(entangledTemplateJSON(k)), key);
        }
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.29: symbols drawn wider than 1.0 of the font size. Up to 1.4.28 each counted 1.0, so eight ➀ ran past their circle */
  await step('Wide symbols (1.4.29): a label of eight of each of the 39 symbols from U+2600 to U+27BF that are drawn wider than 1.0 (➀ to ➈, ☎ ☏ ☝ ✌ ✍ ⛹, ★ ☀ ♥ and the rest) fits inside its circle and its box with at least 4 px each side, on the drawing and in the SVG picture, with a circle\'s top corners inside the ellipse', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (wide symbols): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const all = await p2.evaluate(() => Object.keys(SYMBOL_WIDE));
      if (all.length !== 39) out += `${all.length} wide symbols. `;
      for (let k0 = 0; k0 < all.length; k0 += 13) {
        const labels = all.slice(k0, k0 + 13).map(ch => ch.repeat(8));
        for (const shape of ['circle', 'box']) {
          const r = await p2.evaluate(([labels, shape]) => {
            const o = templateJSON('holm');
            o.nodes = labels.map((l, i) => ({ id: String(i), label: l, weight: i ? '0' : '1', x: (i % 3) * 300, y: Math.floor(i / 3) * 130, p: '', group: '' })); o.edges = [];
            if (shape === 'box') o.shape = 'box';
            loadGraph(o);
            const corner = (t, cx, cy, rx, ry) => Math.max(...[t.x, t.x + t.width].map(x => ((x - cx) / rx) ** 2 + ((t.y - cy) / ry) ** 2));
            const drawn = [...document.querySelectorAll('#world [data-node]')].map(g => { const t = g.querySelector('.nlabel').getBBox(), e = g.querySelector('.node-body').getBBox(); return [t.width, e.width, corner(t, e.x + e.width / 2, e.y + e.height / 2, e.width / 2, e.height / 2)]; });
            showExport('svg');
            const host = document.createElement('div'); host.innerHTML = exportPayload; document.body.appendChild(host);
            const pic = [...host.querySelectorAll('text[font-weight="700"]')].map((t, i) => { const tb = t.getBBox(), e = host.querySelectorAll('ellipse, rect[rx="8"]')[i]; if (!e) return [tb.width, 0, 9]; const eb = e.getBBox(); return [tb.width, eb.width, corner(tb, eb.x + eb.width / 2, eb.y + eb.height / 2, eb.width / 2, eb.height / 2)]; });
            host.remove();
            return { drawn, pic };
          }, [labels, shape]);
          for (const [where, list] of [['drawing', r.drawn], ['picture', r.pic]]) {
            if (list.length !== labels.length) { out += `${shape}, ${where}: ${list.length} labels found. `; continue; }
            list.forEach(([tw, sw, cn], i) => {
              if (!(tw + 8 <= sw)) out += `${shape}, ${where}: "${labels[i]}" is ${tw.toFixed(0)} px in a shape ${sw.toFixed(0)} px wide. `;
              if (shape === 'circle' && !(cn <= 1)) out += `${shape}, ${where}: a top corner of "${labels[i]}" is outside the ellipse (${cn.toFixed(3)}). `;
            });
          }
        }
      }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  /* 1.4.30: code after the closing bracket stops with a message (up to 1.4.29 it was dropped, so w <- c(1, 0)/2 read as 1 and 0) */
  await step('Code after the closing bracket (1.4.30): w <- c(1, 0)/2 in the Weights box, weights = c(0, 2)/2 in the gMCP box and c(...)/2 in the Test tab\'s p-values box each show "The text "/2" after c(...) cannot be read." and leave the graph as it was; a comment and a right assignment (-> nm) after the bracket are read as before; up to 1.4.29 the /2 was dropped with no message', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (code after the bracket): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const MSG = 'The text "/2" after c(...) cannot be read. Write the values out in full inside the brackets.';
      const graph = () => p2.evaluate(() => JSON.stringify({ l: G.nodes.map(n => n.label), w: G.nodes.map(n => Q.exact(n.w)), p: G.nodes.map(n => n.p), ent: !!G.ent }));
      const before = await graph();
      await p2.evaluate(() => openImport()); await p2.waitForTimeout(150);
      const put = async (sel, text) => { await p2.fill(sel, ''); await p2.focus(sel); await p2.keyboard.insertText(text); };
      /* the Weights box */
      await put('#imp-w', 'w <- c(1, 0)/2'); await put('#imp-g', ''); await put('#imp-names', '');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(250);
      let msg = await p2.locator('#imp-msg').innerText();
      if (msg.trim() !== '✕ ' + MSG) out += `Weights box: ${msg}. `;
      if (await graph() !== before) out += 'the Weights box changed the graph. ';
      /* a comment and a right assignment are read as before */
      await put('#imp-w', 'w <- c(1/2, 1/2) # weights'); await put('#imp-names', 'c("A", "B") -> nm');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(250);
      msg = await p2.locator('#imp-msg').innerText();
      const ab = await p2.evaluate(() => G.nodes.map(n => n.label + ' ' + Q.exact(n.w)).join(', '));
      if (!/Built a graph with 2 hypotheses/.test(msg) || ab !== 'A 1/2, B 1/2') out += `a comment and -> nm: ${msg} (${ab}). `;
      /* the gMCP box */
      const before2 = await graph();
      await put('#imp-ent', 'm <- rbind(H1 = c(0, 1), H2 = c(1, 0))\ng1 <- new("graphMCP", m = m, weights = c(1, 0))\ng2 <- new("graphMCP", m = m, weights = c(0, 2)/2)\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = c(1/2, 1/2))');
      await p2.click('[data-action="import-ent"]'); await p2.waitForTimeout(300);
      msg = await p2.locator('#imp-ent-msg').innerText();
      if (!msg.includes(MSG)) out += `gMCP box: ${msg}. `;
      if (await graph() !== before2) out += 'the gMCP box changed the graph. ';
      /* the Test tab's p-values box */
      await p2.goto(FILE); await p2.waitForTimeout(700);
      const before3 = await graph();
      await p2.evaluate(() => setTab('test')); await p2.waitForTimeout(200);
      const paste = async text => { await p2.evaluate(t => { document.getElementById('pastePs').value = t; document.querySelector('[data-action="paste-p"]').click(); }, text); await p2.waitForTimeout(250); };
      await paste('c(0.004, 0.009, 0.011, 0.03)/2');
      msg = await p2.evaluate(() => { const m = document.getElementById('pasteMsg'); return m.hidden ? '' : m.textContent; });
      if (msg.trim() !== '✕ ' + MSG) out += `p-values box: ${JSON.stringify(msg)}. `;
      if (await graph() !== before3) out += 'the p-values box changed the graph. ';
      await paste('c(0.001, 0.002, 0.003, 0.004) # p');
      const ps = await p2.evaluate(() => G.nodes.map(n => n.p).join(' '));
      if (ps !== '0.001 0.002 0.003 0.004') out += `p-values with a comment: ${ps}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Assignments in the import boxes (1.4.31): w = c(1/2, 1/2) in the Weights box with "nm" <- c("A", "B") in the Names box, c(...) -> "w", nm <<- c(...) and c(1, 0) -> w -> v each build the graph; c(1, 0) -> names(w) shows "The text "-> names(w)" after c(...) cannot be read." and leaves the graph as it was; the gMCP box keeps c(1/4, 3/4) -> v and reads g2 <<- new(...)', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (assignments): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(700);
      await p2.evaluate(() => openImport()); await p2.waitForTimeout(150);
      const put = async (sel, text) => { await p2.fill(sel, ''); await p2.focus(sel); await p2.keyboard.insertText(text); };
      const labels = () => p2.evaluate(() => G.nodes.map(n => n.label + ' ' + Q.exact(n.w)).join(', '));
      for (const [w, nm, want] of [
        ['w = c(1/2, 1/2)', '"nm" <- c("A", "B")', 'A 1/2, B 1/2'],
        ['c(H1 = 1/4, H2 = 3/4) -> "w"', '', 'H1 1/4, H2 3/4'],
        ['c(1, 0) -> w -> v', 'nm <<- c("C", "D")', 'C 1, D 0'],
        ['`my w` <- c(0, 1)', 'c("E", "F") ->> `my names`', 'E 0, F 1']
      ]) {
        await put('#imp-w', w); await put('#imp-g', ''); await put('#imp-names', nm);
        await p2.click('[data-action="import"]'); await p2.waitForTimeout(250);
        const msg = await p2.locator('#imp-msg').innerText(), got = await labels();
        if (!/Built a graph with 2 hypotheses/.test(msg) || got !== want) out += `${JSON.stringify(w)} and ${JSON.stringify(nm)}: ${msg.slice(0, 60)} (${got}). `;
      }
      const before = await labels();
      await put('#imp-w', 'c(1, 0) -> names(w)'); await put('#imp-names', '');
      await p2.click('[data-action="import"]'); await p2.waitForTimeout(250);
      const msg = await p2.locator('#imp-msg').innerText();
      if (msg.trim() !== '✕ The text "-> names(w)" after c(...) cannot be read. Write the values out in full inside the brackets.') out += `-> names(w): ${msg}. `;
      if (await labels() !== before) out += '-> names(w) changed the graph. ';
      /* the gMCP box */
      await put('#imp-ent', 'm <- rbind(H1 = c(0, 1), H2 = c(1, 0))\ng1 <- new("graphMCP", m = m, weights = c(1, 0))\ng2 <<- new("graphMCP", m = m, weights = c(0, 1))\nc(1/4, 3/4) -> v\ngraph <- new("entangledMCP", subgraphs = list(g1, g2), weights = v)');
      await p2.click('[data-action="import-ent"]'); await p2.waitForTimeout(300);
      const emsg = await p2.locator('#imp-ent-msg').innerText();
      const ent = await p2.evaluate(() => G.ent ? G.ent.c.map(x => Q.exact(x)).join(' ') : 'no entangled graph');
      if (ent !== '1/4 3/4') out += `gMCP box: ${emsg.slice(0, 80)} (${ent}). `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Labels as text (1.4.32): a share link whose labels are "<img ...>" markup, "Dose<High>" and "A & B" opens with no element made from a label in the Test tab\'s "What would it take?" cards, in either view, in the Power tab\'s "Define success" summary once the three are ticked, or in the plain-language Result line after the step-through, and each label reads as typed there; up to 1.4.31 these three places wrote labels as markup, so the link ran the label\'s code (the summary after a tick)', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const PAY = '<img src=x data-pwn="1" onerror="window.__ran=(window.__ran||0)+1">', LABS = [PAY, 'Dose<High>', 'A & B'];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errors.push('pageerror (labels as text): ' + e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const token = await p2.evaluate(LABS => { const o = generatedTemplate('holm', 3); o.nodes.forEach((n, i) => { n.label = LABS[i]; n.p = '0.01'; }); return encodeShare(deserializeGraph(o).G); }, LABS);
      await p2.goto(FILE + '#' + token); await p2.waitForTimeout(700);
      const look = () => p2.evaluate(() => ({ made: document.querySelectorAll('[data-pwn]').length, ran: window.__ran || 0 }));
      const cards = () => p2.evaluate(() => [...document.querySelectorAll('#det-wit .wit-card')].map(c => ({ head: c.querySelector('p b').textContent, text: c.textContent })));
      if (JSON.stringify(await p2.evaluate(() => G.nodes.map(n => n.label))) !== JSON.stringify(LABS)) out += 'the link did not open the three labels. ';
      for (const plain of [false, true]) {
        await p2.evaluate(pl => { setPlain(pl, true); setTab('test'); renderAll(); }, plain); await p2.waitForTimeout(150);
        const l = await look(); if (l.made || l.ran) out += `plain ${plain}: ${l.made} element(s) made from a label, code ran ${l.ran} time(s). `;
        const c = await cards();
        if (c.length !== 3) out += `plain ${plain}: ${c.length} cards. `;
        c.forEach((x, i) => {
          if (x.head !== LABS[i]) out += `plain ${plain}: card ${i + 1} heading ${JSON.stringify(x.head)}. `;
          for (let j = 0; j < 3; j++) if (j !== i && !x.text.includes(LABS[j])) out += `plain ${plain}: card ${i + 1} does not name ${JSON.stringify(LABS[j])}. `;
        });
      }
      /* the Power tab: tick every hypothesis under "Define success" (found by the 1.4.32 review) */
      await p2.evaluate(() => { setPlain(false, true); setTab('power'); renderAll(); const d = document.getElementById('det-success'); if (d) d.open = true; });
      for (const id of await p2.evaluate(() => G.nodes.map(n => n.id))) { await p2.locator(`[data-succ="${id}"]`).check(); await p2.waitForTimeout(150); }
      { const l = await look(); if (l.made || l.ran) out += `Define success: ${l.made} element(s) made from a label, code ran ${l.ran} time(s). `; }
      const note = await p2.evaluate(() => { const n = document.querySelector('#det-success .sum-note'); return n ? n.textContent : ''; });
      if (!LABS.every(x => note.includes(x))) out += `Define success summary ${JSON.stringify(note)} does not show the labels as typed. `;
      await p2.evaluate(() => { SIM.success.ids = []; renderAll(); });
      /* plain view, the step-through to the end: H1 and H2 are claimed and H3 is not */
      await p2.evaluate(() => { setPlain(true, true); G.nodes.forEach((n, i) => (n.p = ['0.001', '0.01', '0.5'][i])); afterChange(); setTab('test'); renderAll(); });
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 100 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      const res = await p2.evaluate(() => { const p = [...document.querySelectorAll('#tab-test .plain p')].find(x => /^Result:/.test(x.textContent)); return p ? p.textContent : ''; });
      const want = `Result: ${LABS[0]} and ${LABS[1]} are claimed as successes; ${LABS[2]} is not.`;
      if (res !== want) out += `plain Result line ${JSON.stringify(res)}, expected ${JSON.stringify(want)}. `;
      const l = await look(); if (l.made || l.ran) out += `after the step-through: ${l.made} element(s) made from a label, code ran ${l.ran} time(s). `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('A new graph during a running test or Arrange (1.4.33): while Run test is moving, or a Step\'s dots, or a closed test is being worked out, a template, Compare\'s Load, Open a saved graph, a Matrix tab import and Clear graph leave the graph as it is, say "Wait until the test has finished, then try again." on the drawing, and the test ends as before; once it has finished, each works; a link entered in the address bar during Run test does not load, and the address shows the graph again afterwards; in a run longer than 6 seconds the message stays until the test has finished; a hypothesis added during Arrange keeps its place while the others finish moving, and a template chosen during Arrange keeps its own positions; up to 1.4.32 each of these threw, or the new graph took the old positions', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const WAIT = 'Wait until the test has finished, then try again.';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      const fresh = async () => { await p2.goto(FILE); await p2.waitForTimeout(500); };
      const ids = () => p2.evaluate(() => G.nodes.map(n => n.id).join(','));
      const hint = () => p2.evaluate(() => document.getElementById('hintText').textContent);
      const settle = async () => { for (let w = 0; w < 120 && await p2.evaluate(() => animating || !!(T && T.running) || !!ctRunning); w++) await p2.waitForTimeout(100); };
      const errCheck = where => { if (errs.length) { out += `${where}: page error ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `; errs.length = 0; } };
      await fresh();
      await p2.click('#tabbtn-compare'); await p2.click('#tab-compare [data-action="cmp-keep"]'); await p2.waitForTimeout(150);
      const holmCode = await p2.evaluate(() => encodeShare(deserializeGraph(templateJSON('holm')).G));
      const acts = {
        'a template': () => p2.selectOption('#templateSelect', 'holm'),
        "Compare's Load": () => p2.evaluate(() => { setTab('compare'); document.querySelector('#tab-compare [data-action="cmp-load"]').click(); }),
        'Open a saved graph': () => p2.evaluate(c => loadFromText(c), holmCode),
        'a Matrix tab import': () => p2.evaluate(() => { document.getElementById('imp-w').value = 'c(1/2, 1/2)'; document.getElementById('imp-g').value = 'matrix(c(0, 1, 1, 0), nrow = 2)'; document.querySelector('#mx-import [data-action="import"]').click(); }),
        'Clear graph': () => p2.evaluate(() => { document.getElementById('moreMenu').open = true; document.getElementById('clearYes').click(); })
      };
      for (const [name, act] of Object.entries(acts)) {
        for (const how of ['Run test', 'Step']) {
          if (how === 'Step' && name !== 'a template') continue;
          await fresh();
          const before = await ids();
          await p2.click('#tabbtn-test');
          if (how === 'Step') { await p2.locator('#tab-test [data-action="enter-test"]').first().click(); await p2.waitForTimeout(100); }
          await p2.locator(`#tab-test [data-action="${how === 'Step' ? 'step' : 'run'}"]`).first().click();
          await p2.waitForTimeout(120);
          const busy = await p2.evaluate(() => animating || !!(T && T.running));
          if (!busy) { out += `${name} during ${how}: the test was not running when tried. `; continue; }
          try { await act(); } catch (e) { out += `${name} during ${how}: threw ${e.message.split('\n')[0]}. `; }
          await p2.waitForTimeout(60);
          const h = await hint();
          if (await ids() !== before) out += `${name} during ${how}: the graph changed. `;
          if (h !== WAIT) out += `${name} during ${how}: the drawing says ${JSON.stringify(h)}. `;
          await settle();
          const st = await p2.evaluate(() => ({ mode, order: T ? T.order.map(id => (nodeById(id) || {}).label || '?').join(',') : '', done: !!(T && T.done) }));
          const wantOrder = how === 'Step' ? 'H1' : 'H1,H2,H3';
          if (st.mode !== 'test' || st.order !== wantOrder || (how === 'Run test' && !st.done)) out += `${name} during ${how}: the test ended as ${JSON.stringify(st)}. `;
          if (await hint() === WAIT) out += `${name} during ${how}: the message to wait stays after the test. `;
          errCheck(`${name} during ${how}`);
          /* once the test has finished the same action works */
          try { await act(); } catch (e) { out += `${name} after ${how}: threw ${e.message.split('\n')[0]}. `; }
          await p2.waitForTimeout(150);
          if (await ids() === before) out += `${name} after ${how}: nothing happened. `;
          if (name === 'Clear graph' ? await p2.evaluate(() => G.nodes.length) !== 0 : await p2.evaluate(() => mode) !== 'design') out += `${name} after ${how}: ${name === 'Clear graph' ? 'the graph is not empty' : 'still in Test mode'}. `;
          errCheck(`${name} after ${how}`);
        }
      }
      /* a closed test being worked out (Weighted Simes) */
      await fresh();
      await p2.click('#tabbtn-test');
      await p2.evaluate(() => { const t = document.getElementById('testType'); t.value = 'simes'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p2.waitForTimeout(100);
      const ct = await p2.evaluate(async () => {
        const before = G.nodes.map(n => n.id).join(',');
        document.querySelector('#tab-test [data-action="run"]').click();
        const busy = !!ctRunning;
        const sel = document.getElementById('templateSelect'); sel.value = 'holm'; sel.dispatchEvent(new Event('change', { bubbles: true }));
        const same = G.nodes.map(n => n.id).join(',') === before, h = document.getElementById('hintText').textContent;
        for (let w = 0; w < 100 && ctRunning; w++) await new Promise(r => setTimeout(r, 50));
        return { busy, same, h, rej: T && T.closed ? [...T.rejected.keys()].map(id => (nodeById(id) || {}).label || '?').join(',') : null };
      });
      if (!ct.busy) out += 'Weighted Simes: the closed test was not running when tried. ';
      else {
        if (!ct.same) out += 'a template while the closed test is worked out: the graph changed. ';
        if (ct.h !== WAIT) out += `a template while the closed test is worked out: the drawing says ${JSON.stringify(ct.h)}. `;
        if (ct.rej !== 'H1,H2,H3') out += `Weighted Simes ended rejecting ${JSON.stringify(ct.rej)}. `;
      }
      errCheck('a template while the closed test is worked out');
      /* a link entered in the address bar during Run test */
      await fresh();
      { const before = await ids();
        await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click(); await p2.waitForTimeout(120);
        if (!await p2.evaluate(() => animating || !!(T && T.running))) out += 'address bar: the test was not running when tried. ';
        await p2.evaluate(c => { location.hash = c; }, holmCode); await p2.waitForTimeout(150);
        if (await ids() !== before) out += 'a link in the address bar during Run test: the graph changed. ';
        if (await hint() !== WAIT) out += `a link in the address bar during Run test: the drawing says ${JSON.stringify(await hint())}. `;
        await settle(); await p2.waitForTimeout(700);
        if (await p2.evaluate(() => location.hash !== '#' + encodeShare(G))) out += 'a link in the address bar during Run test: the address does not show the graph afterwards. ';
        errCheck('a link in the address bar during Run test'); }
      /* a run longer than 6 seconds (Plain language, Holm with 8 hypotheses): the message stays until the test has finished */
      await fresh();
      { await p2.evaluate(() => { loadGraph(generatedTemplate('holm', 8)); G.nodes.forEach(n => { n.p = '0.0001'; }); afterChange(); setPlain(true, true); setTab('test'); renderAll(); });
        await p2.locator('#tab-test [data-action="run"]').first().click(); await p2.waitForTimeout(300);
        await p2.selectOption('#templateSelect', 'holm'); await p2.waitForTimeout(6800);
        const st = await p2.evaluate(() => ({ busy: animating || !!(T && T.running), h: document.getElementById('hintText').textContent }));
        if (!st.busy) out += 'long run: the test had finished before 7 seconds, so the check proves nothing. ';
        else if (st.h !== WAIT) out += `long run: after 7 seconds the drawing says ${JSON.stringify(st.h)}. `;
        await settle();
        if (await hint() === WAIT) out += 'long run: the message to wait stays after the test. ';
        await p2.evaluate(() => setPlain(false, true));
        errCheck('a long run'); }
      /* Arrange: where Circle puts the example graph, with nothing else done */
      await fresh();
      const pos = () => p2.evaluate(() => Object.fromEntries(G.nodes.map(n => [n.id, [n.x, n.y]])));
      const arrange = async () => { await p2.evaluate(() => { document.getElementById('arrangeMenu').open = true; }); await p2.click('#shapeGrid [data-shape="circle"]'); };
      await arrange(); await p2.waitForTimeout(700);
      const P1 = await pos();
      await p2.evaluate(() => undo()); await p2.waitForTimeout(100);
      const P0 = await pos();
      if (JSON.stringify(P0) === JSON.stringify(P1)) out += 'Circle did not move the example graph. ';
      /* a hypothesis added during the animation */
      await arrange(); await p2.waitForTimeout(90);
      await p2.click('#addNodeBtn');
      const added = await p2.evaluate(() => { const n = G.nodes[G.nodes.length - 1]; return { id: n.id, x: n.x, y: n.y }; });
      const mid = await pos();
      if (!Object.keys(P1).some(id => Math.hypot(mid[id][0] - P1[id][0], mid[id][1] - P1[id][1]) > 1)) out += 'the hypothesis was added after Arrange had finished, not during it. ';
      await p2.waitForTimeout(700);
      const P2 = await pos();
      for (const id of Object.keys(P1)) if (!P2[id] || Math.hypot(P2[id][0] - P1[id][0], P2[id][1] - P1[id][1]) > 0.01) out += `added during Arrange: ${id} ended at ${JSON.stringify(P2[id])}, not ${JSON.stringify(P1[id])}. `;
      if (!P2[added.id] || Math.hypot(P2[added.id][0] - added.x, P2[added.id][1] - added.y) > 0.01) out += `added during Arrange: the new hypothesis moved from ${added.x}, ${added.y} to ${JSON.stringify(P2[added.id])}. `;
      errCheck('a hypothesis added during Arrange');
      /* a template chosen during the animation keeps its own positions */
      await fresh();
      await p2.selectOption('#templateSelect', 'holm'); await p2.waitForTimeout(150);
      const byLabel = () => p2.evaluate(() => G.nodes.map(n => `${n.label} ${n.x.toFixed(2)} ${n.y.toFixed(2)}`).join('; '));
      const H = await byLabel();
      await fresh();
      await arrange(); await p2.waitForTimeout(90);
      await p2.selectOption('#templateSelect', 'holm');
      await p2.waitForTimeout(700);
      const H2 = await byLabel();
      if (H2 !== H) out += `a template chosen during Arrange is at ${JSON.stringify(H2)}, not ${JSON.stringify(H)}. `;
      errCheck('a template chosen during Arrange');
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('JavaScript names as weights (1.4.33): toString typed as H1\'s weight in the Graph tab and valueOf typed in the Matrix tab cell from H1 to H2 are ordinary variable names: each weight is 1/2, the variables list shows toString and valueOf, the graph is valid, and Run test rejects H1, H2 and H3 with no page error; up to 1.4.32 each weight became a JavaScript function, and every redraw threw', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const [h1, h2] = await p2.evaluate(() => [G.nodes[0].id, G.nodes[1].id]);
      await p2.locator(`[data-node="${h1}"]`).click(); await p2.waitForTimeout(150);
      await p2.click('#tabbtn-graph');
      await p2.fill('#node-w', 'toString'); await p2.press('#node-w', 'Enter'); await p2.waitForTimeout(200);
      await p2.click('#tabbtn-matrix'); await p2.waitForTimeout(150);
      await p2.fill(`#mg-${h1}-${h2}`, 'valueOf'); await p2.press(`#mg-${h1}-${h2}`, 'Enter'); await p2.waitForTimeout(250);
      const st = await p2.evaluate(([a, b2]) => {
        const isQ = q => !!q && typeof q === 'object' && typeof q.n === 'bigint';
        const n = nodeById(a), e = G.edges.find(x => x.from === a && x.to === b2);
        return { w: isQ(n.w) ? Q.exact(n.w) : typeof n.w, wexpr: n.wexpr || '', g: e && isQ(e.g) ? Q.exact(e.g) : typeof (e && e.g), expr: e ? e.expr || '' : '',
          own: ['toString', 'valueOf'].filter(k => Object.prototype.hasOwnProperty.call(G.vars, k)).join(','), errors: V.filter(m => m.level === 'error').length };
      }, [h1, h2]);
      if (st.w !== '1/2' || st.wexpr !== 'toString') out += `H1's weight ${st.w} (${st.wexpr}). `;
      if (st.g !== '1/2' || st.expr !== 'valueOf') out += `the arrow from H1 to H2 ${st.g} (${st.expr}). `;
      if (st.own !== 'toString,valueOf') out += `the graph's own variables: ${JSON.stringify(st.own)}. `;
      if (st.errors) out += `${st.errors} error(s) under the drawing. `;
      await p2.click('#tabbtn-graph'); await p2.evaluate(() => setSel(null)); await p2.waitForTimeout(150);
      const listed = await p2.evaluate(() => [...document.querySelectorAll('#tab-graph [data-var]')].map(i => i.dataset.var).sort().join(','));
      if (listed !== 'toString,valueOf') out += `the variables list shows ${JSON.stringify(listed)}. `;
      await p2.click('#tabbtn-test');
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 100 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      const rej = await p2.evaluate(() => (T ? T.order.map(id => (nodeById(id) || {}).label || '?').join(',') : ''));
      if (rej !== 'H1,H2,H3') out += `Run test rejected ${JSON.stringify(rej)}. `;
      if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Edits during a running test (1.4.34): while Run test is moving, or a Step\'s dots, a p-value typed in the Test tab or the Graph tab, Fill in p-values, α, one-sided or two-sided, the test type, upscale, a hypothesis\'s label and its group each leave the graph and the box as they were, say "Wait until the test has finished, then try again." on the drawing, and the test ends with the same log as with no edit; while a closed test is worked out, a p-value, a correlation and Clear all wait in the same way, and the closed test ends as with no edit; once the test has finished, each change works; the toolbar\'s Design button is greyed out while Run test or a closed test is running, and neither it nor "Weighted Holm (your weights)" leaves Test mode; a closed test whose graph is changed while it is worked out keeps no result; up to 1.4.33 the change went through and restarted the test, the step that was moving finished on the new test with the old values, and a closed test\'s result was filed under the graph as it was when the work ended', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const WAIT = 'Wait until the test has finished, then try again.';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      const fresh = async () => { await p2.goto(FILE); await p2.waitForTimeout(500); };
      const hint = () => p2.evaluate(() => document.getElementById('hintText').textContent);
      const busyNow = () => p2.evaluate(() => animating || !!(T && T.running) || !!ctRunning);
      const settle = async () => { for (let w = 0; w < 120 && await busyNow(); w++) await p2.waitForTimeout(100); };
      const errCheck = where => { if (errs.length) { out += `${where}: page error ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `; errs.length = 0; } };
      /* what the test reads, and the test's log */
      const model = () => p2.evaluate(() => JSON.stringify({ alpha: G.alpha, sided: G.sided || 'one', ps: G.nodes.map(n => n.p || ''), labels: G.nodes.map(n => n.label), groups: G.nodes.map(n => n.group || ''), test: serializeTest(G.test) || null }));
      const log = () => p2.evaluate(() => (T ? T.log.map(l => l.text + ' ' + (l.gave || '')).join(' | ') : ''));
      /* set a box as a person would: a new value, then the change event */
      const setBox = (sel, v) => p2.evaluate(([sel, v]) => { const el = document.querySelector(sel); if (!el) return false; if (el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [sel, v]);
      const boxValue = sel => p2.evaluate(sel => { const el = document.querySelector(sel); return !el ? null : el.type === 'checkbox' ? el.checked : el.value; }, sel);
      const selH1 = () => p2.evaluate(() => { setTab('graph'); setSel({ type: 'node', id: G.nodes[0].id }); });
      const h1 = await (async () => { await fresh(); return p2.evaluate(() => G.nodes[0].id); })();
      /* each edit: how to make it, the box to read back and its old value, and what the graph holds once it has gone through */
      const edits = {
        'a p-value in the Test tab': { act: () => p2.evaluate(() => setTab('test')).then(() => setBox(`#tp-${h1}`, '0.9')), box: `#tp-${h1}`, old: '0.004', done: m => m.ps[0] === '0.9' },
        'a p-value in the Graph tab': { act: () => selH1().then(() => setBox('#node-p', '0.9')), box: '#node-p', old: '0.004', done: m => m.ps[0] === '0.9' },
        'Fill in p-values': { act: () => p2.evaluate(() => { setTab('test'); document.getElementById('pastePs').value = 'c(0.9, 0.9, 0.9, 0.9)'; document.querySelector('#tab-test [data-action="paste-p"]').click(); }), box: null, done: m => m.ps.every(x => x === '0.9') },
        'α': { act: () => setBox('#alphaInput', '0.001'), box: '#alphaInput', old: '0.025', done: m => m.alpha === 0.001 },
        'two-sided p-values': { act: () => setBox('#sidedSelect', 'two'), box: '#sidedSelect', old: 'one', done: m => m.sided === 'two' },
        'the test type': { act: () => p2.evaluate(() => setTab('test')).then(() => setBox('#testType', 'simes')), box: '#testType', old: 'bonferroni', done: m => m.test && m.test.type === 'simes' },
        'upscale': { act: () => p2.evaluate(() => setTab('test')).then(() => setBox('#upscaleToggle', true)), box: '#upscaleToggle', old: false, done: m => m.test && m.test.upscale === true },
        "a hypothesis's label": { act: () => selH1().then(() => setBox('#node-label', 'Z')), box: '#node-label', old: 'H1', done: m => m.labels[0] === 'Z' },
        "a hypothesis's group": { act: () => selH1().then(() => p2.evaluate(() => { const d = document.getElementById('det-ndesc'); if (d) d.open = true; })).then(() => setBox('#node-group', 'g')), box: '#node-group', old: '', done: m => m.groups[0] === 'g' }
      };
      /* the logs with no edit */
      const want = {};
      for (const how of ['Run test', 'Step']) {
        await fresh();
        await p2.click('#tabbtn-test');
        if (how === 'Step') { await p2.locator('#tab-test [data-action="enter-test"]').first().click(); await p2.waitForTimeout(100); }
        await p2.locator(`#tab-test [data-action="${how === 'Step' ? 'step' : 'run'}"]`).first().click();
        await p2.waitForTimeout(120); await settle();
        want[how] = await log();
      }
      if (!/Rejected H1: p = 0\.004/.test(want['Run test']) || !/Rejected H3/.test(want['Run test'])) out += `with no edit, Run test logged ${JSON.stringify(want['Run test'])}. `;
      if (!/^Rejected H1: p = 0\.004/.test(want.Step) || /Rejected H2/.test(want.Step)) out += `with no edit, Step logged ${JSON.stringify(want.Step)}. `;
      for (const [name, ed] of Object.entries(edits)) {
        for (const how of ['Run test', 'Step']) {
          await fresh();
          const before = await model();
          await p2.click('#tabbtn-test');
          if (how === 'Step') { await p2.locator('#tab-test [data-action="enter-test"]').first().click(); await p2.waitForTimeout(100); }
          await p2.locator(`#tab-test [data-action="${how === 'Step' ? 'step' : 'run'}"]`).first().click();
          await p2.waitForTimeout(120);
          if (!await busyNow()) { out += `${name} during ${how}: the test was not running when tried. `; continue; }
          try { await ed.act(); } catch (e) { out += `${name} during ${how}: threw ${e.message.split('\n')[0]}. `; }
          await p2.waitForTimeout(40);
          const still = await busyNow(), bv = ed.box ? await boxValue(ed.box) : null, h = await hint();
          if (!still) out += `${name} during ${how}: the test had finished before the edit was checked, so the check proves nothing. `;
          if (await model() !== before) out += `${name} during ${how}: the graph changed to ${await model()}. `;
          if (ed.box && bv !== ed.old) out += `${name} during ${how}: the box shows ${JSON.stringify(bv)}, not ${JSON.stringify(ed.old)}. `;
          if (h !== WAIT) out += `${name} during ${how}: the drawing says ${JSON.stringify(h)}. `;
          await settle(); await p2.waitForTimeout(100);
          const got = await log(), m = await p2.evaluate(() => mode);
          if (m !== 'test' || got !== want[how]) out += `${name} during ${how}: the test ended in ${m} mode with the log ${JSON.stringify(got)}. `;
          if (await hint() === WAIT) out += `${name} during ${how}: the message to wait stays after the test. `;
          errCheck(`${name} during ${how}`);
          /* once the test has finished the same edit goes through */
          if (how === 'Run test') {
            try { await ed.act(); } catch (e) { out += `${name} after ${how}: threw ${e.message.split('\n')[0]}. `; }
            await p2.waitForTimeout(150);
            if (!ed.done(JSON.parse(await model()))) out += `${name} after ${how}: the graph is still ${await model()}. `;
            if (await hint() === WAIT) out += `${name} after ${how}: the drawing says to wait. `;
            errCheck(`${name} after ${how}`);
          }
        }
      }
      /* a closed test being worked out: Weighted Simes with a p-value typed, and the parametric test with a correlation typed and Clear all */
      const closed = async (type, edit) => {
        await fresh();
        await p2.click('#tabbtn-test');
        await setBox('#testType', type); await p2.waitForTimeout(100);
        if (type === 'parametric') { await p2.evaluate(() => { document.getElementById('tcFill').value = '0.5'; document.querySelector('#tab-test [data-action="tc-fill"]').click(); }); await p2.waitForTimeout(100); }
        return p2.evaluate(async ([edit, h1]) => {
          const snap = () => JSON.stringify({ ps: G.nodes.map(n => n.p || ''), test: serializeTest(G.test) || null });
          const before = snap();
          document.querySelector('#tab-test [data-action="run"]').click();
          const busy = !!ctRunning;
          let box = null;
          if (edit === 'p') { const el = document.getElementById('tp-' + h1); el.value = '0.9'; el.dispatchEvent(new Event('change', { bubbles: true })); box = el.value; }
          else if (edit === 'corr') { const el = document.querySelector('#tab-test [data-tcorr]'); el.value = '0.9'; el.dispatchEvent(new Event('change', { bubbles: true })); box = el.value; }
          else if (edit === 'clear') document.querySelector('#tab-test [data-action="tc-clear"]').click();
          const same = snap() === before, h = document.getElementById('hintText').textContent;
          for (let w = 0; w < 200 && ctRunning; w++) await new Promise(r => setTimeout(r, 50));
          await new Promise(r => setTimeout(r, 50));
          return { busy, same, box, h, closedNow: !!(T && T.closed), log: T ? T.log.map(l => l.text + ' ' + (l.gave || '')).join(' | ') : '' };
        }, [edit, h1]);
      };
      for (const [type, edit, name, old] of [['simes', 'none'], ['simes', 'p', 'a p-value', '0.004'], ['parametric', 'none'], ['parametric', 'corr', 'a correlation', '0.5'], ['parametric', 'clear', 'Clear all']]) {
        const r = await closed(type, edit);
        if (edit === 'none') { want[type] = r.log; if (!r.closedNow || !/closed test at/.test(r.log)) out += `${type} with no edit ended as ${JSON.stringify(r)}. `; continue; }
        const where = `${name} while the ${type === 'simes' ? 'Weighted Simes' : 'parametric'} closed test is worked out`;
        if (!r.busy) { out += `${where}: the closed test was not running when tried. `; continue; }
        if (!r.same) out += `${where}: the graph changed. `;
        if (old != null && r.box !== old) out += `${where}: the box shows ${JSON.stringify(r.box)}, not ${JSON.stringify(old)}. `;
        if (r.h !== WAIT) out += `${where}: the drawing says ${JSON.stringify(r.h)}. `;
        if (!r.closedNow || r.log !== want[type]) out += `${where}: the closed test ended with ${JSON.stringify(r.log)}, not ${JSON.stringify(want[type])}. `;
        if (await hint() === WAIT) out += `${where}: the message to wait stays after the test. `;
        errCheck(where);
      }
      /* the toolbar's Design button and "Weighted Holm (your weights)" while Run test is running (also between its steps) */
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click();
      { const seen = { busy: 0, between: 0, enabled: 0, left: 0 };
        for (let w = 0; w < 120 && await p2.evaluate(() => animating || !!(T && T.running)); w++) {
          /* tried only if the test is still running at that moment, in the same call as the click */
          const r = await p2.evaluate(() => { if (!(animating || (T && T.running))) return null; const between = !animating; const d = document.getElementById('modeDesign'); const en = !d.disabled; d.click(); setMode('design'); return { between, en, left: mode !== 'test' }; });
          if (!r) break;
          seen.busy++; if (r.between) seen.between++; if (r.en) seen.enabled++; if (r.left) seen.left++;
          if (r.left) break;
          await p2.waitForTimeout(25);
        }
        if (seen.busy < 3 || !seen.between) out += `Design during Run test: tried ${seen.busy} times while the test ran, ${seen.between} of them between its steps. `;
        if (seen.enabled) out += `Design during Run test: the Design button was not greyed out ${seen.enabled} of ${seen.busy} times. `;
        if (seen.left) out += 'Design during Run test: the page left Test mode. ';
        await settle(); await p2.waitForTimeout(100);
        const st = await p2.evaluate(() => ({ mode, log: T ? T.log.map(l => l.text + ' ' + (l.gave || '')).join(' | ') : '', dis: document.getElementById('modeDesign').disabled }));
        if (st.mode !== 'test' || st.log !== want['Run test']) out += `Design during Run test: the test ended as ${JSON.stringify(st)}. `;
        if (st.dis) out += 'Design after Run test: the Design button is still greyed out. ';
        errCheck('Design during Run test'); }
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click(); await p2.waitForTimeout(120);
      { if (!await busyNow()) out += 'Weighted Holm (your weights) during Run test: the test was not running when tried. ';
        await p2.evaluate(() => { const s = document.getElementById('templateSelect'); s.value = 'weightedHolmAny'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        const r = await p2.evaluate(() => ({ mode, box: !!tplW, h: document.getElementById('hintText').textContent }));
        if (r.mode !== 'test' || r.box) out += `Weighted Holm (your weights) during Run test: ${JSON.stringify(r)}. `;
        if (r.h !== WAIT) out += `Weighted Holm (your weights) during Run test: the drawing says ${JSON.stringify(r.h)}. `;
        await settle(); await p2.waitForTimeout(100);
        if (await log() !== want['Run test']) out += `Weighted Holm (your weights) during Run test: the test ended with ${JSON.stringify(await log())}. `;
        await p2.evaluate(() => { const s = document.getElementById('templateSelect'); s.value = 'weightedHolmAny'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        if (!await p2.evaluate(() => mode === 'design' && !!tplW)) out += 'Weighted Holm (your weights) after Run test: the weights box did not open. ';
        errCheck('Weighted Holm (your weights) during Run test'); }
      /* the same during a closed test (Weighted Simes) */
      await fresh();
      await p2.click('#tabbtn-test');
      await setBox('#testType', 'simes'); await p2.waitForTimeout(100);
      { const r = await p2.evaluate(async () => {
          document.querySelector('#tab-test [data-action="run"]').click();
          const busy = !!ctRunning, d = document.getElementById('modeDesign'), dis = d.disabled;
          d.click(); setMode('design'); const m1 = mode;
          const s = document.getElementById('templateSelect'); s.value = 'weightedHolmAny'; s.dispatchEvent(new Event('change', { bubbles: true }));
          const m2 = mode, box = !!tplW, h = document.getElementById('hintText').textContent;
          for (let w = 0; w < 200 && ctRunning; w++) await new Promise(res => setTimeout(res, 50));
          await new Promise(res => setTimeout(res, 50));
          return { busy, dis, m1, m2, box, h, closedNow: !!(T && T.closed), disAfter: document.getElementById('modeDesign').disabled, log: T ? T.log.map(l => l.text + ' ' + (l.gave || '')).join(' | ') : '' };
        });
        if (!r.busy) out += 'Design during a closed test: the closed test was not running when tried. ';
        else {
          if (!r.dis) out += 'Design during a closed test: the Design button was not greyed out. ';
          if (r.m1 !== 'test') out += 'Design during a closed test: the page left Test mode. ';
          if (r.m2 !== 'test' || r.box) out += `Weighted Holm (your weights) during a closed test: mode ${r.m2}, weights box ${r.box}. `;
          if (r.h !== WAIT) out += `Weighted Holm (your weights) during a closed test: the drawing says ${JSON.stringify(r.h)}. `;
          if (!r.closedNow || r.log !== want.simes) out += `Design during a closed test: the closed test ended with ${JSON.stringify(r.log)}. `;
          if (r.disAfter) out += 'Design after a closed test: the Design button is still greyed out. ';
        }
        errCheck('Design during a closed test'); }
      /* a closed test whose p-value is changed behind the page's back while it is worked out keeps no result */
      await fresh();
      await p2.click('#tabbtn-test');
      await setBox('#testType', 'simes'); await p2.waitForTimeout(100);
      { const r = await p2.evaluate(async () => {
          document.querySelector('#tab-test [data-action="run"]').click();
          const busy = !!ctRunning;
          G.nodes[0].p = '0.9';
          for (let w = 0; w < 200 && ctRunning; w++) await new Promise(res => setTimeout(res, 50));
          await new Promise(res => setTimeout(res, 50));
          return { busy, current: !!CT && CT.sig === testSig(), closed: !!(T && T.closed), table: !!document.querySelector('#det-adj') };
        });
        if (!r.busy) out += 'a p-value changed behind the page: the closed test was not running when tried. ';
        else if (r.current || r.closed || r.table) out += `a p-value changed behind the page while the closed test was worked out: the old result was kept (${JSON.stringify(r)}). `;
        errCheck('a p-value changed behind the page'); }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('A group changed after a test (1.4.34): with Simes within groups and the groups a, a, a, b on the example graph, a finished closed test shows H2\'s adjusted p-value as 0.012; moving H4 to group a in the Graph tab clears the result and starts the test again, and Run test then shows 0.011; a power run is marked out of date by the same change; with Weighted Simes, which reads no groups, the same change keeps the result, and so does a What if exploration (it reads no groups either); up to 1.4.33 the old result stayed as if it were for the new groups', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      const setup = async type => {
        await p2.goto(FILE); await p2.waitForTimeout(500);
        await p2.evaluate(type => { G.nodes.forEach((n, i) => { n.group = 'aaab'[i]; }); G.test.type = type; afterChange(); setTab('test'); renderAll(); }, type);
      };
      const runClosedTest = () => p2.evaluate(async () => { document.querySelector('#tab-test [data-action="run"]').click(); for (let w = 0; w < 200 && ctRunning; w++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 50)); });
      /* H2's row of the Adjusted p-values table in the Test tab, or null if there is no table */
      const h2Row = () => p2.evaluate(() => { setTab('test'); const t = document.querySelector('#det-adj tbody'); return t ? t.rows[1].textContent.replace(/\s+/g, ' ').trim() : null; });
      /* H4's group, typed in the Graph tab as a person would */
      const moveH4 = () => p2.evaluate(() => {
        setTab('graph'); setSel({ type: 'node', id: G.nodes[3].id });
        const d = document.getElementById('det-ndesc'); if (d) d.open = true;
        const el = document.getElementById('node-group'); el.value = 'a'; el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const testState = () => p2.evaluate(() => ({ mode, closed: !!(T && T.closed), rejected: T ? [...T.rejected.keys()].map(id => nodeById(id).label).join(',') : '' }));
      /* Simes within groups */
      await setup('simes-groups');
      await runClosedTest();
      const r0 = await h2Row(), s0 = await testState();
      if (!r0 || !/0\.012/.test(r0) || !s0.closed || s0.rejected !== 'H1,H2,H3') out += `before the change: H2's row ${JSON.stringify(r0)}, ${JSON.stringify(s0)}. `;
      await moveH4(); await p2.waitForTimeout(200);
      const s1 = await testState(), r1 = await h2Row();
      if (await p2.evaluate(() => G.nodes.map(n => n.group).join(',')) !== 'a,a,a,a') out += 'the group did not change. ';
      if (s1.closed || s1.rejected) out += `after the change the old test is still shown: ${JSON.stringify(s1)}. `;
      if (r1 && /0\.012/.test(r1)) out += `after the change the Test tab still shows H2's old adjusted p-value: ${JSON.stringify(r1)}. `;
      await runClosedTest();
      const r2 = await h2Row();
      if (!r2 || !/0\.011/.test(r2)) out += `Run test after the change shows H2's row as ${JSON.stringify(r2)}, not 0.011. `;
      /* the Power tab */
      await setup('simes-groups');
      await p2.evaluate(() => { setTab('power'); renderAll(); });
      await p2.selectOption('#sim-n', '2000');
      await p2.click('[data-action="sim-run"]');
      await p2.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 30000 }); await p2.waitForTimeout(100);
      const stale = () => p2.evaluate(() => { setTab('power'); renderPowerPanel(); return !!document.querySelector('#tab-power .stale'); });
      if (await stale()) out += 'the power run is marked out of date before any change. ';
      await moveH4(); await p2.waitForTimeout(200);
      if (!await stale()) out += 'the power run is not marked out of date after H4 moved to group a. ';
      /* Weighted Simes reads no groups: the same change keeps the result */
      await setup('simes');
      await runClosedTest();
      const w0 = await h2Row();
      await moveH4(); await p2.waitForTimeout(200);
      const w1 = await h2Row(), ws = await testState();
      if (!w0 || w1 !== w0 || !ws.closed) out += `Weighted Simes: the result changed with the group (${JSON.stringify({ before: w0, after: w1, state: ws })}). `;
      /* What if explores the Bonferroni graph, which reads no groups: a group change keeps its steps */
      await setup('simes-groups');
      await p2.evaluate(() => setWhatIf(true)); await p2.waitForTimeout(100);
      await p2.evaluate(id => { setTab('test'); document.querySelector(`#tab-test [data-action="reject"][data-id="${id}"]`).click(); }, await p2.evaluate(() => G.nodes[0].id));
      for (let w = 0; w < 100 && await p2.evaluate(() => animating); w++) await p2.waitForTimeout(50);
      const q0 = await p2.evaluate(() => ({ manual, step: T.step, rejected: [...T.rejected.keys()].map(id => nodeById(id).label).join(',') }));
      await moveH4(); await p2.waitForTimeout(200);
      const q1 = await p2.evaluate(() => ({ manual, step: T.step, rejected: [...T.rejected.keys()].map(id => nodeById(id).label).join(',') }));
      if (q0.step !== 1 || q0.rejected !== 'H1' || JSON.stringify(q1) !== JSON.stringify(q0)) out += `What if: before the group change ${JSON.stringify(q0)}, after it ${JSON.stringify(q1)}. `;
      if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Reset, Next and a just-typed change around a running test (1.4.34): while a step\'s dots move in presentation mode, the bar\'s Reset is greyed out and neither it nor the R key replaces the test; "Try another order" is greyed out during a Step and does nothing; Present opened between the steps of Run test, then Next, leaves Run test to finish, and the bar\'s Reset and Back work afterwards; α or a correlation typed and Run test clicked straight away (no Enter) runs the test with the new value to the end; α typed as 1/40 during Run test (the same value) shows no message; up to 1.4.33 the first three replaced or cut short the test, giving a wrong result, and a just-typed change restarted Run test part-way. Also (1.4.36): α, a p-value or a correlation typed, then Run test clicked as a person does (press, a tenth of a second, release), and α typed, then Step through it, each do what the click asks; up to 1.4.35 the redraw after the typed value replaced the button while it was held, so the first click was lost', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const WAIT = 'Wait until the test has finished, then try again.';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      const fresh = async () => { await p2.goto(FILE); await p2.waitForTimeout(500); };
      const busyNow = () => p2.evaluate(() => animating || !!(T && T.running) || !!ctRunning);
      const settle = async () => { for (let w = 0; w < 160 && await busyNow(); w++) await p2.waitForTimeout(50); await p2.waitForTimeout(100); };
      const errCheck = where => { if (errs.length) { out += `${where}: page error ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `; errs.length = 0; } };
      /* the test as it stands: rejected, open, any hypothesis in neither, and the log */
      const state = () => p2.evaluate(() => {
        const ids = G.nodes.map(n => n.id), open = T ? T.st.ids : [], rej = T ? [...T.rejected.keys()] : [];
        return { step: T ? T.step : null, done: !!(T && T.done), rejected: rej.map(id => nodeById(id).label).join(','), lost: ids.filter(id => !open.includes(id) && !rej.includes(id)).map(id => nodeById(id).label).join(','), log: T ? T.log.map(l => l.text).join(' | ') : '' };
      });
      /* the log of Run test with no interruption, and of its first two steps */
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click(); await settle();
      const full = await state();
      const two = full.log.split(' | ').slice(0, 2).join(' | ');
      if (full.rejected !== 'H1,H2,H3' || !full.done) out += `with no interruption Run test ended as ${JSON.stringify(full)}. `;
      /* presentation mode: Reset (the bar's button, then the R key) while the second step's dots move */
      for (const how of ['the Reset button', 'the R key']) {
        await fresh();
        await p2.click('#presentBtn'); await p2.waitForTimeout(150);
        await p2.keyboard.press('ArrowRight'); await settle();
        await p2.keyboard.press('ArrowRight'); await p2.waitForTimeout(80);
        if (!await p2.evaluate(() => animating)) { out += `${how} in presentation mode: the dots were not moving when tried. `; continue; }
        if (how === 'the Reset button') {
          const dis = await p2.evaluate(() => { const r = document.querySelector('#presentBar [data-action="pres-reset"]'); const d = r.disabled; r.click(); return d; });
          if (!dis) out += 'presentation mode: Reset is not greyed out while the dots move. ';
        } else await p2.keyboard.press('r');
        await settle();
        const st = await state();
        if (st.rejected !== 'H1,H2' || st.lost || st.log !== two) out += `${how} in presentation mode during a step: the test is ${JSON.stringify(st)}. `;
        if (how === 'the Reset button' && await p2.evaluate(() => document.querySelector('#presentBar [data-action="pres-reset"]').disabled)) out += 'presentation mode: Reset is still greyed out after the step. ';
        errCheck(`${how} in presentation mode`);
      }
      /* "Try another order" while a Step's dots move */
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click(); await settle();
      await p2.click('#tab-test [data-action="reset"]'); await p2.waitForTimeout(80);
      await p2.click('#tab-test [data-action="step"]'); await settle();
      await p2.click('#tab-test [data-action="step"]'); await p2.waitForTimeout(80);
      { const r = await p2.evaluate(() => { if (!animating) return null; const d = document.getElementById('det-order'); if (d) d.open = true; const b = document.querySelector('#tab-test [data-action="try-order"]'); if (!b) return 'absent'; const dis = b.disabled; b.click(); return dis ? 'disabled' : 'enabled'; });
        if (r === null) out += 'Try another order: the dots were not moving when tried. ';
        else if (r !== 'disabled') out += `Try another order is ${r} while the dots move. `;
        await settle();
        const st = await state();
        if (st.rejected !== 'H1,H2' || st.lost || st.log !== two) out += `Try another order during a Step: the test is ${JSON.stringify(st)}. `;
        errCheck('Try another order during a Step'); }
      /* Present between the steps of Run test, then Next */
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click();
      { let entered = false, pressed = 0;
        for (let w = 0; w < 200 && await busyNow(); w++) {
          const between = await p2.evaluate(() => !animating && !!(T && T.running));
          if (between && !entered) { await p2.click('#presentBtn'); entered = true; }
          /* two presses at most, so the test ends with no key pressed after it */
          if (entered && pressed < 2 && await p2.evaluate(() => !animating && !!(T && T.running))) { await p2.keyboard.press('ArrowRight'); pressed++; }
          await p2.waitForTimeout(20);
        }
        await settle();
        const st = await state();
        if (!entered || !pressed) out += `Present during Run test: could not try (entered ${entered}, Next pressed ${pressed} times). `;
        else if (!st.done || st.rejected !== 'H1,H2,H3' || st.log !== full.log) out += `Present and Next during Run test: the test ended as ${JSON.stringify(st)}. `;
        const bar = await p2.evaluate(() => ({ reset: document.querySelector('#presentBar [data-action="pres-reset"]').disabled, back: document.querySelector('#presentBar [data-action="pres-back"]').disabled }));
        if (bar.reset || bar.back) out += `Present during Run test: after the test the bar's ${bar.reset ? 'Reset' : ''}${bar.reset && bar.back ? ' and ' : ''}${bar.back ? 'Back' : ''} stayed greyed out. `;
        await p2.evaluate(() => exitPresent());
        errCheck('Present and Next during Run test'); }
      /* α typed and Run test clicked straight away, against α entered with Enter first */
      await fresh();
      await p2.click('#tabbtn-test');
      await p2.fill('#alphaInput', '0.05'); await p2.press('#alphaInput', 'Enter'); await p2.waitForTimeout(150);
      await p2.locator('#tab-test [data-action="run"]').first().click(); await settle();
      const wantA = await state();
      if (!wantA.done || wantA.rejected !== 'H1,H2,H3,H4') out += `α 0.05 with Enter, then Run test: ${JSON.stringify(wantA)}. `;
      await fresh();
      await p2.click('#tabbtn-test');
      await p2.fill('#alphaInput', '0.05');
      await p2.locator('#tab-test [data-action="run"]').first().click(); await settle();
      { const st = await state(), a = await p2.evaluate(() => G.alpha);
        if (a !== 0.05 || st.log !== wantA.log || !st.done) out += `α 0.05 typed, then Run test straight away: α ${a}, the test ended as ${JSON.stringify(st)}. `;
        errCheck('α typed, then Run test'); }
      /* a correlation typed and Run test clicked straight away (parametric) */
      await fresh();
      await p2.click('#tabbtn-test');
      await p2.evaluate(() => { const t = document.getElementById('testType'); t.value = 'parametric'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p2.waitForTimeout(100);
      await p2.evaluate(() => { document.getElementById('tcFill').value = '0.5'; document.querySelector('#tab-test [data-action="tc-fill"]').click(); }); await p2.waitForTimeout(100);
      await p2.evaluate(() => { const d = document.getElementById('det-testtype'); if (d) d.open = true; }); await p2.waitForTimeout(50);
      await p2.fill('#' + await p2.evaluate(() => document.querySelector('#tab-test [data-tcorr]').id), '0.3');
      await p2.locator('#tab-test [data-action="run"]').first().click(); await settle();
      { const r = await p2.evaluate(() => ({ corr: Object.values(G.test.corr).sort().join(','), closed: !!(T && T.closed), current: !!CT && CT.sig === testSig(), table: !!document.querySelector('#tab-test #det-adj') }));
        if (!/^0\.3,/.test(r.corr) || !r.closed || !r.current || !r.table) out += `a correlation typed, then Run test straight away: ${JSON.stringify(r)}. `;
        errCheck('a correlation typed, then Run test'); }
      /* the same, clicked as a person does: press, a tenth of a second, release (1.4.36). Playwright's own click presses
         and releases at once, so it usually got in before the redraw after the typed value; a person's did not, and up to
         1.4.35 that redraw replaced the button while it was held, so the release made no click */
      const personClick = async sel => {
        const el = p2.locator(sel).first(); await el.scrollIntoViewIfNeeded();
        const bb = await el.boundingBox(), x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
        if (!await p2.evaluate(([s, x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(s); }, [sel, x, y])) return false;
        await p2.mouse.move(x, y); await p2.mouse.down(); await p2.waitForTimeout(100); await p2.mouse.up();
        return true;
      };
      const RUN = '#tab-test [data-action="run"]';
      await fresh(); await p2.click('#tabbtn-test');
      await p2.fill('#alphaInput', '0.05');
      if (!await personClick(RUN)) out += 'α typed, then Run test as a person: Run test could not be clicked. ';
      await settle();
      { const st = await state(), a = await p2.evaluate(() => G.alpha);
        if (a !== 0.05 || st.log !== wantA.log || !st.done) out += `α 0.05 typed, then Run test clicked as a person does: α ${a}, the test ended as ${JSON.stringify(st)}. `;
        errCheck('α typed, then Run test clicked as a person does'); }
      await fresh(); await p2.click('#tabbtn-test');
      await p2.fill('#alphaInput', '0.05');
      if (!await personClick('#tab-test [data-action="enter-test"]')) out += 'α typed, then Step through it as a person: the button could not be clicked. ';
      await settle();
      { const r = await p2.evaluate(() => ({ mode, alpha: G.alpha, step: T ? T.step : null }));
        if (r.mode !== 'test' || r.alpha !== 0.05 || r.step !== 0) out += `α 0.05 typed, then Step through it clicked as a person does: ${JSON.stringify(r)}. `;
        errCheck('α typed, then Step through it clicked as a person does'); }
      /* H4's p-value 0.001: entered with Enter first, then typed and Run test clicked as a person does */
      const h4p = async () => '#' + await p2.evaluate(() => document.querySelectorAll('#tab-test input[data-p]')[3].id);
      await fresh(); await p2.click('#tabbtn-test');
      { const box = await h4p(); await p2.fill(box, '0.001'); await p2.press(box, 'Enter'); await p2.waitForTimeout(150); }
      await p2.locator(RUN).click(); await settle();
      const wantP = await state();
      if (!wantP.done || wantP.log === full.log) out += `H4's p 0.001 with Enter, then Run test: ${JSON.stringify(wantP)}. `;
      await fresh(); await p2.click('#tabbtn-test');
      await p2.fill(await h4p(), '0.001');
      if (!await personClick(RUN)) out += 'a p-value typed, then Run test as a person: Run test could not be clicked. ';
      await settle();
      { const st = await state();
        if (st.log !== wantP.log || !st.done) out += `H4's p 0.001 typed, then Run test clicked as a person does: the test ended as ${JSON.stringify(st)}. `;
        errCheck('a p-value typed, then Run test clicked as a person does'); }
      /* a correlation typed and Run test clicked as a person does (parametric) */
      await fresh();
      await p2.click('#tabbtn-test');
      await p2.evaluate(() => { const t = document.getElementById('testType'); t.value = 'parametric'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p2.waitForTimeout(100);
      await p2.evaluate(() => { document.getElementById('tcFill').value = '0.5'; document.querySelector('#tab-test [data-action="tc-fill"]').click(); }); await p2.waitForTimeout(100);
      await p2.evaluate(() => { const d = document.getElementById('det-testtype'); if (d) d.open = true; }); await p2.waitForTimeout(50);
      await p2.fill('#' + await p2.evaluate(() => document.querySelector('#tab-test [data-tcorr]').id), '0.3');
      if (!await personClick(RUN)) out += 'a correlation typed, then Run test as a person: Run test could not be clicked. ';
      await settle();
      { const r = await p2.evaluate(() => ({ corr: Object.values(G.test.corr).sort().join(','), closed: !!(T && T.closed), current: !!CT && CT.sig === testSig(), table: !!document.querySelector('#tab-test #det-adj') }));
        if (!/^0\.3,/.test(r.corr) || !r.closed || !r.current || !r.table) out += `a correlation typed, then Run test clicked as a person does: ${JSON.stringify(r)}. `;
        errCheck('a correlation typed, then Run test clicked as a person does'); }
      /* α typed as 1/40 during Run test: the same value, so no message */
      await fresh();
      await p2.click('#tabbtn-test'); await p2.locator('#tab-test [data-action="run"]').first().click(); await p2.waitForTimeout(120);
      { if (!await busyNow()) out += 'α 1/40 during Run test: the test was not running when tried. ';
        await p2.evaluate(() => { const a = document.getElementById('alphaInput'); a.value = '1/40'; a.dispatchEvent(new Event('change', { bubbles: true })); });
        const h = await p2.evaluate(() => document.getElementById('hintText').textContent);
        if (h === WAIT) out += 'α typed as 1/40 (the same value) during Run test says to wait. ';
        await settle();
        if (await p2.evaluate(() => G.alpha) !== 0.025 || (await state()).log !== full.log) out += `α 1/40 during Run test: α ${await p2.evaluate(() => G.alpha)}, log ${JSON.stringify((await state()).log)}. `;
        errCheck('α 1/40 during Run test'); }
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Very small p-values (1.4.36): p = 1e-20 typed for H1 in the Test tab is used as 1e-20, and Run test logs "Rejected H1: p = 1e-20"; up to 1.4.35 it was read as 0, and the log said "p = 0"', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const h1 = await p2.evaluate(() => G.nodes[0].id);
      await p2.click('#tabbtn-test');
      await p2.fill('#tp-' + h1, '1e-20'); await p2.press('#tp-' + h1, 'Enter'); await p2.waitForTimeout(200);
      const used = await p2.evaluate(id => parseP(nodeById(id).p), h1);
      if (used !== 1e-20) out += `the p-value is used as ${used}. `;
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 100 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      const first = await p2.evaluate(() => (T && T.log[0] ? T.log[0].text : ''));
      if (!/^Rejected H1: p = 1e-20 /.test(first)) out += `the first log line reads ${JSON.stringify(first)}. `;
      const rej = await p2.evaluate(() => (T ? T.order.map(id => (nodeById(id) || {}).label || '?').join(',') : ''));
      if (rej !== 'H1,H2,H3') out += `Run test rejected ${JSON.stringify(rej)}. `;
      if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('A damaged kept graph (1.4.36): with a kept graph in browser storage that has no list of hypotheses, between two good ones, the Compare tab opens with no page error and lists the two good ones; up to 1.4.35 it threw "Cannot read properties of undefined (reading \'length\')" each time it opened', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      await p2.evaluate(() => { const g = serializeGraph(G); localStorage.setItem('mgs-kept', JSON.stringify([{ name: 'Good A', graph: g, when: '2026-12-07' }, { name: 'Damaged', graph: { alpha: 0.025 }, when: '2026-12-07' }, { name: 'Good B', graph: g, when: '2026-12-07' }])); });
      await p2.reload(); await p2.waitForTimeout(500);
      await p2.click('#tabbtn-compare'); await p2.waitForTimeout(300);
      const listed = await p2.evaluate(() => [...document.querySelectorAll('#tab-compare option[value^="kept:"]')].map(o => o.textContent).join(' | '));
      if (listed !== 'Good A (4) | Good B (4)') out += `the kept graphs listed: ${JSON.stringify(listed)}. `;
      if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('A click straight after a typed value, in the other tabs (1.4.36): the title, a hypothesis\'s note, the Optimise tab\'s number of threads, the Power tab\'s target power and the Compare tab\'s kept name, each typed and followed by a button clicked as a person does (press, a tenth of a second, release), with no Enter; the click reaches its button. Up to 1.4.35 the redraw after the typed value replaced the button while it was held, so the click was lost', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    let out = '';
    const errs = [];
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      /* every click that reaches a button with an action is written down */
      const spy = () => p2.evaluate(() => { window.__hits = []; if (!window.__spy) { window.__spy = true; document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-action]'); if (a) window.__hits.push(a.dataset.action); }, true); } });
      /* the first visible button in the tab that changes nothing for good */
      const firstButton = tab => p2.evaluate(t => { const bs = [...document.querySelectorAll(`#tab-${t} button[data-action]`)].filter(x => x.offsetParent && !x.disabled && !/del|remove|clear|reset/i.test(x.dataset.action)); return bs.length ? bs[0].dataset.action : null; }, tab);
      const personClick = async sel => {
        const el = p2.locator(sel).first(); await el.scrollIntoViewIfNeeded();
        const bb = await el.boundingBox(), x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
        if (!await p2.evaluate(([s, x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(s); }, [sel, x, y])) return false;
        await p2.mouse.move(x, y); await p2.mouse.down(); await p2.waitForTimeout(100); await p2.mouse.up();
        return true;
      };
      const cases = [
        { what: 'the title', tab: 'graph', box: '#graph-title', value: 'A new title' },
        { what: 'a hypothesis\'s note', tab: 'graph', box: '#node-desc', value: 'A note', before: async () => { await p2.evaluate(() => { setSel({ type: 'node', id: G.nodes[0].id }); document.querySelectorAll('#tab-graph details').forEach(d => { d.open = true; }); }); } },
        { what: 'the number of threads', tab: 'optimise', box: '#opt-threads', value: '3', before: async () => { await p2.evaluate(() => document.querySelectorAll('#tab-optimise details').forEach(d => { d.open = true; })); } },
        { what: 'the target power', tab: 'power', box: '#tab-power input[data-pw]', value: '85', button: 'sim-run' },
        { what: 'the kept name', tab: 'compare', box: '#tab-compare input[data-cmp-name]', value: 'Renamed', button: 'cmp-keep', before: async () => { await p2.locator('#tab-compare [data-action="cmp-keep"]').first().click(); await p2.waitForTimeout(300); } },
      ];
      for (const c of cases) {
        await p2.goto(FILE); await p2.waitForTimeout(500);
        await p2.click('#tabbtn-' + c.tab); await p2.waitForTimeout(200);
        if (c.before) { await c.before(); await p2.waitForTimeout(150); }
        if (!await p2.locator(c.box).first().isVisible()) { out += `${c.what}: the box is not shown. `; continue; }
        const btn = c.button || await firstButton(c.tab);
        if (!btn) { out += `${c.what}: no button to click. `; continue; }
        await p2.locator(c.box).first().fill(c.value);
        await spy();
        if (!await personClick(`#tab-${c.tab} [data-action="${btn}"]`)) { out += `${c.what}: the button ${btn} could not be clicked. `; continue; }
        await p2.waitForTimeout(300);
        const hits = await p2.evaluate(() => window.__hits);
        if (!hits.includes(btn)) out += `${c.what} typed, then ${btn} clicked as a person does: the clicks that arrived were ${JSON.stringify(hits)}. `;
      }
      if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    } finally { await ctx.close(); }
    if (out) return out;
  });

  await step('Visitor count (1.4.36): a local copy fetches no counter and sends nothing. At the live address (served here from this build), GoatCounter\'s count.v5.js is fetched with its integrity hash and sends one count, with the path "/" and the fixed title and nothing from the graph in the address; editing the graph sends nothing more. A changed script does not run, and a browser marked skipgc = t does not fetch it', async () => {
    const fs = require('fs');
    const root = path.dirname(FILE.replace('file://', ''));
    const live = 'https://niamhfitzgerald.github.io/multiplicity-graph-sketchpad/';
    /* tests/goatcounter-count.v5.js is GoatCounter's own count.v5.js (ISC licence); its hash must be the one the page asks for */
    const gcFile = fs.readFileSync(path.join(__dirname, 'goatcounter-count.v5.js'));
    const want = 'sha384-' + require('crypto').createHash('sha384').update(gcFile).digest('base64');
    const html = fs.readFileSync(FILE.replace('file://', ''), 'utf8');
    if (!html.includes(`s.integrity = '${want}'`)) return `the page does not ask for the hash of tests/goatcounter-count.v5.js (${want})`;
    let out = '';
    const errs = [];
    /* a local copy: no counter script, no request beyond the page itself */
    {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      try {
        const p2 = await ctx.newPage(); const reqs = [];
        p2.on('pageerror', e => errs.push(e.message));
        p2.on('request', q => { if (!q.url().startsWith('data:')) reqs.push(q.url()); });
        await p2.goto(FILE); await p2.waitForTimeout(1500);
        if (await p2.evaluate(() => !!document.querySelector('script[data-goatcounter]'))) out += 'a local copy added the counter script. ';
        const other = reqs.filter(u => !u.startsWith('file:'));
        if (other.length) out += `a local copy made requests: ${JSON.stringify(other)}. `;
      } finally { await ctx.close(); }
    }
    /* the page as if on the live site: the page, its icons and the counter script are served here; counts are written down */
    const visit = async (url, opts = {}) => {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      const got = { scripts: 0, counts: [] };
      try {
        await ctx.route('https://niamhfitzgerald.github.io/**', r => {
          const u = new URL(r.request().url());
          const f = path.join(root, u.pathname.endsWith('/') ? path.basename(FILE) : u.pathname.split('/').pop());
          return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' });
        });
        await ctx.route('https://gc.zgo.at/**', r => {
          got.scripts++;
          const body = opts.changed ? Buffer.concat([gcFile, Buffer.from('\n// changed\n')]) : gcFile;
          return r.fulfill({ status: 200, body, headers: { 'content-type': 'application/javascript', 'access-control-allow-origin': '*' } });
        });
        await ctx.route('https://mgsketchpad.goatcounter.com/**', r => { got.counts.push({ url: r.request().url(), body: r.request().postData() }); return r.fulfill({ status: 204, body: '' }); });
        if (opts.skip) await ctx.addInitScript(() => { try { localStorage.setItem('skipgc', 't'); } catch (e) { /* none */ } });
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errs.push(e.message));
        await p2.goto(url); await p2.waitForTimeout(2500);
        if (opts.edit) { await p2.evaluate(() => { G.nodes[0].label = 'Edited'; renderAll(); scheduleHash(); }); await p2.waitForTimeout(1500); }
        got.label = await p2.evaluate(() => G.nodes[0].label);
      } finally { await ctx.close(); }
      return got;
    };
    /* a graph in the address, with a label to look for */
    const tok = await (async () => { const ctx = await b.newContext(); try { const p2 = await ctx.newPage(); await p2.goto(FILE); await p2.waitForTimeout(800); return await p2.evaluate(() => { G.nodes[0].label = 'LookForMe'; return encodeShare(G); }); } finally { await ctx.close(); } })();
    const a = await visit(live + '#' + tok, { edit: true });
    if (a.label !== 'Edited') out += `the graph in the address did not open (first label ${JSON.stringify(a.label)}). `;
    if (a.scripts !== 1) out += `the counter script was fetched ${a.scripts} times. `;
    if (a.counts.length !== 1) out += `${a.counts.length} counts were sent (one wanted). `;
    for (const c of a.counts) {
      const q = new URL(c.url).searchParams, keys = [...q.keys()];
      if (q.get('p') !== '/') out += `the count's path was ${JSON.stringify(q.get('p'))}. `;
      if (q.get('t') !== 'Multiplicity Graph Sketchpad') out += `the count's title was ${JSON.stringify(q.get('t'))}. `;
      if (keys.some(k => !['p', 't', 's', 'b', 'rnd'].includes(k))) out += `the count carried ${JSON.stringify(keys)}. `;
      if (/LookForMe|Edited/.test(decodeURIComponent(c.url)) || c.url.includes(tok.slice(0, 24)) || (c.body && c.body.length)) out += `the count carried something from the graph: ${c.url}. `;
    }
    const ch = await visit(live, { changed: true });
    if (ch.counts.length) out += `a changed counter script still counted: ${JSON.stringify(ch.counts)}. `;
    const sk = await visit(live, { skip: true });
    if (sk.scripts || sk.counts.length) out += `with skipgc = t the script was fetched ${sk.scripts} times and ${sk.counts.length} counts were sent. `;
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('A "What would it take?" highlight stays with its own test (1.4.37): with H1 0.03, H2 0.009, H3 0.004 and H4 0.02, Run test and "Show" under H3 put the highlight on the drawing. After What if and "If it succeeds" on H1, after Reset and Run test, and after a p-value edited and put back and Run test, the old highlight does not come back, with Plain language ticked and unticked; up to 1.4.36 it came back with a level that no longer applied', async () => {
    let out = '';
    const errs = [];
    for (const plain of [true, false]) {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      ctx.setDefaultTimeout(8000);
      try {
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errs.push(e.message));
        await p2.goto(FILE); await p2.waitForTimeout(500);
        if (plain) { await p2.check('#plainToggle'); await p2.waitForTimeout(200); }
        const tag = plain ? 'Plain language ticked: ' : 'Plain language unticked: ';
        const ids = await p2.evaluate(() => G.nodes.map(n => n.id));
        await p2.click('#tabbtn-test'); await p2.waitForTimeout(150);
        for (const [i, v] of [[0, '0.03'], [1, '0.009'], [2, '0.004'], [3, '0.02']]) { await p2.fill('#tp-' + ids[i], v); await p2.press('#tp-' + ids[i], 'Enter'); await p2.waitForTimeout(120); }
        const settle = async done => { for (let w = 0; w < 150 && await p2.evaluate(d => animating || !!(T && T.running) || (d && !(T && T.done)), done); w++) await p2.waitForTimeout(100); await p2.waitForTimeout(150); };
        const runTest = async () => { await p2.locator('#tab-test [data-action="run"]').first().click(); await settle(true); };
        /* the highlight: the dotted ring on H3 and the "share would be" or "level would be" line under it */
        const shown = () => p2.evaluate(id => ({ ring: !!document.querySelector(`#world [data-node="${id}"].wit-target`), label: /would be/.test(document.getElementById('world').textContent) }), ids[2]);
        const show = async () => {
          const d = p2.locator('#det-wit'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p2.waitForTimeout(150); }
          await p2.locator(`#det-wit [data-action="wit-show"][data-target="${ids[2]}"]`).first().click(); await p2.waitForTimeout(200);
        };
        await runTest(); await show();
        const s0 = await shown();
        if (!s0.ring || !s0.label) out += `${tag}"Show" under H3 did not put the highlight on the drawing (${JSON.stringify(s0)}). `;
        /* What if, then "If it succeeds" on H1 (the new test reaches step 1, the step the highlight was shown at) */
        await p2.click('[data-action="mode-whatif"]'); await p2.waitForTimeout(200);
        await p2.click(`#tab-test [data-action="reject"][data-id="${ids[0]}"]`); await settle(false);
        const s1 = await shown();
        if (s1.ring || s1.label) out += `${tag}after What if and "If it succeeds" on H1 the old highlight came back (${JSON.stringify(s1)}). `;
        /* Use p-values, Run test and Show again, then Reset and Run test */
        await p2.click('[data-action="mode-p"]'); await p2.waitForTimeout(200);
        await runTest(); await show();
        if (!(await shown()).label) out += `${tag}the second "Show" put nothing on the drawing. `;
        await p2.click('#tab-test [data-action="reset"]'); await p2.waitForTimeout(200);
        await runTest();
        const s2 = await shown();
        if (s2.ring || s2.label) out += `${tag}after Reset and Run test the old highlight came back (${JSON.stringify(s2)}). `;
        /* Show again, then a p-value edited and put back, and Run test */
        await show();
        if (!(await shown()).label) out += `${tag}the third "Show" put nothing on the drawing. `;
        await p2.fill('#tp-' + ids[3], '0.021'); await p2.press('#tp-' + ids[3], 'Enter'); await p2.waitForTimeout(200);
        await p2.fill('#tp-' + ids[3], '0.02'); await p2.press('#tp-' + ids[3], 'Enter'); await p2.waitForTimeout(200);
        await runTest();
        const s3 = await shown();
        if (s3.ring || s3.label) out += `${tag}after a p-value was edited and put back, and Run test, the old highlight came back (${JSON.stringify(s3)}). `;
      } finally { await ctx.close(); }
    }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Once the test has finished, the clinician view says "not claimed" (1.4.37): with Plain language ticked, "Where things stand" and "What would it take?" no longer say "cannot be claimed yet" or "It could be claimed if" after Run test (Task 2 and Task 3 values), and a question with no share reads "no share yet" under its circle while the test runs and "no share" once it has finished. While the test runs the panel words are as before, and with Plain language unticked nothing changes', async () => {
    let out = '';
    const errs = [];
    const run = async (plain, pv) => {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      ctx.setDefaultTimeout(8000);
      try {
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errs.push(e.message));
        await p2.goto(FILE); await p2.waitForTimeout(500);
        if (plain) { await p2.check('#plainToggle'); await p2.waitForTimeout(200); }
        const ids = await p2.evaluate(() => G.nodes.map(n => n.id));
        await p2.click('#tabbtn-test'); await p2.waitForTimeout(150);
        for (let i = 0; i < 4; i++) { await p2.fill('#tp-' + ids[i], pv[i]); await p2.press('#tp-' + ids[i], 'Enter'); await p2.waitForTimeout(100); }
        const grab = () => p2.evaluate(() => ({
          stand: [...document.querySelectorAll('#tab-test .plain ul.tips li')].map(l => l.textContent),
          heads: [...document.querySelectorAll('#det-wit .wit-card')].map(c => { const q = c.querySelectorAll('p')[1]; return q ? q.textContent : ''; }),
          caps: G.nodes.map(n => [...document.querySelectorAll(`#world [data-node="${n.id}"] .ncap`)].map(t => t.textContent).join(' | ')),
          text: document.getElementById('tab-test').innerText
        }));
        await p2.locator('#tab-test [data-action="enter-test"]').first().click(); await p2.waitForTimeout(300);
        const running = await grab();
        await p2.locator('#tab-test [data-action="run"]').first().click();
        for (let w = 0; w < 150 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
        await p2.waitForTimeout(200);
        return { running, done: await grab() };
      } finally { await ctx.close(); }
    };
    /* Task 2, Plain language ticked */
    const a = await run(true, ['0.004', '0.009', '0.011', '0.03']);
    if (a.running.caps[2] !== 'share 0% | p = 0.011, no share yet') out += `Task 2 while running: under H3 ${JSON.stringify(a.running.caps[2])}. `;
    if (!a.running.stand.some(l => l.startsWith('H3 has no share yet, so it cannot be claimed whatever its p-value (0.011).'))) out += `Task 2 while running: "Where things stand" changed: ${JSON.stringify(a.running.stand)}. `;
    if (JSON.stringify(a.done.stand) !== JSON.stringify(['H4 is not claimed: its p-value 0.03 is bigger than its share of 2.5%.'])) out += `Task 2 finished: "Where things stand" reads ${JSON.stringify(a.done.stand)}. `;
    if (a.done.caps[3] !== 'share 2.5% | p = 0.03, above its share') out += `Task 2 finished: under H4 ${JSON.stringify(a.done.caps[3])}. `;
    /* Task 3, Plain language ticked */
    const c = await run(true, ['0.03', '0.009', '0.004', '0.02']);
    const want3 = ['H1 is not claimed: its p-value 0.03 is bigger than its share of 1.875%. No other successes could have raised its share enough.',
      'H3 is not claimed: it had no share, so no p-value could be enough. It would have needed H1 to succeed first.',
      'H4 is not claimed: its p-value 0.02 is bigger than its share of 0.625%. It would have needed H1 and H3 to succeed first, which would have raised its share to 2.5%.'];
    if (JSON.stringify(c.done.stand) !== JSON.stringify(want3)) out += `Task 3 finished: "Where things stand" reads ${JSON.stringify(c.done.stand)}. `;
    if (!c.done.heads.includes('Not claimed: it had no share, so no p-value could be enough. It could have been claimed if:')) out += `Task 3 finished: no "Not claimed" card for H3 in "What would it take?" (${JSON.stringify(c.done.heads)}). `;
    if (!c.done.heads.includes('Not claimed: its p-value 0.02 is bigger than its share of 0.625%. It could have been claimed if:')) out += `Task 3 finished: no "Not claimed" card for H4. `;
    if (/cannot be claimed yet|It could be claimed if/i.test(c.done.text)) out += 'Task 3 finished: the Test tab still says "cannot be claimed yet" or "It could be claimed if". ';
    if (c.done.caps[2] !== 'share 0% | p = 0.004, no share') out += `Task 3 finished: under H3 ${JSON.stringify(c.done.caps[2])}. `;
    if (!c.running.heads.some(h => h.startsWith('Cannot be claimed yet: its p-value 0.004'))) out += `Task 3 while running: the H3 card changed (${JSON.stringify(c.running.heads)}). `;
    /* Task 3, Plain language unticked: as before */
    const d = await run(false, ['0.03', '0.009', '0.004', '0.02']);
    if (d.done.caps[2] !== 'level 0 | p = 0.004, above level') out += `Plain language unticked: under H3 ${JSON.stringify(d.done.caps[2])}. `;
    if (!d.done.heads.some(h => h.startsWith('Not rejectable yet: p = 0.004 is above its level 0. It becomes rejectable if:'))) out += `Plain language unticked: the H3 card changed (${JSON.stringify(d.done.heads)}). `;
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('"Not claimed" explained, and the "but" note as a sentence (1.4.37): with Plain language ticked and Task 3 values, a line under the Result says that Not claimed does not show the treatment has no effect, and each way in "What would it take?" ends "which is enough. With these p-values H1 does not succeed."; with Plain language unticked it ends "so p = 0.004 is enough. With these p-values H1 is not rejected." and there is no such line; with every question claimed the line is not shown', async () => {
    let out = '';
    const errs = [];
    const run = async (plain, pv) => {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      ctx.setDefaultTimeout(8000);
      try {
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errs.push(e.message));
        await p2.goto(FILE); await p2.waitForTimeout(500);
        if (plain) { await p2.check('#plainToggle'); await p2.waitForTimeout(200); }
        const ids = await p2.evaluate(() => G.nodes.map(n => n.id));
        await p2.click('#tabbtn-test'); await p2.waitForTimeout(150);
        for (let i = 0; i < 4; i++) { await p2.fill('#tp-' + ids[i], pv[i]); await p2.press('#tp-' + ids[i], 'Enter'); await p2.waitForTimeout(100); }
        await p2.locator('#tab-test [data-action="run"]').first().click();
        for (let w = 0; w < 150 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
        await p2.waitForTimeout(200);
        return await p2.evaluate(() => {
          const card = document.querySelector('#tab-test .result-card'), next = card && card.nextElementSibling;
          return { items: [...document.querySelectorAll('#det-wit .wit-card li')].map(l => l.textContent.replace(/\s+/g, ' ').trim()),
            note: next && next.dataset.note === 'not-claimed' ? next.textContent : null, notes: document.querySelectorAll('#tab-test [data-note="not-claimed"]').length };
        });
      } finally { await ctx.close(); }
    };
    const a = await run(true, ['0.03', '0.009', '0.004', '0.02']);
    if (a.note !== 'Not claimed means this plan cannot count it as a success with these results. It does not show that the treatment has no effect.') out += `Plain language ticked: the line under the Result is ${JSON.stringify(a.note)}. `;
    if (!a.items.includes('H1 succeeds first. Its share then becomes 1.25%, which is enough. With these p-values H1 does not succeed. Show')) out += `Plain language ticked: the ways in "What would it take?" read ${JSON.stringify(a.items)}. `;
    if (a.items.some(t => /\bbut\b/.test(t))) out += 'Plain language ticked: a way still has "but". ';
    const c = await run(false, ['0.03', '0.009', '0.004', '0.02']);
    if (!c.items.includes('If H1 is rejected, its level becomes 0.0125, so p = 0.004 is enough. With these p-values H1 is not rejected. Show')) out += `Plain language unticked: the ways read ${JSON.stringify(c.items)}. `;
    if (c.items.some(t => /\bbut\b/.test(t))) out += 'Plain language unticked: a way still has "but". ';
    if (c.notes) out += 'Plain language unticked: the line about Not claimed is shown. ';
    const d = await run(true, ['0.001', '0.001', '0.001', '0.001']);
    if (d.notes) out += 'Every question claimed: the line about Not claimed is shown. ';
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Where a share goes once a question has been claimed (1.4.37): with Plain language ticked and Task 2 values (0.004, 0.009, 0.011, 0.03), the plain-language text says the arrows are redrawn once a question is claimed, after the starting rules; after Run test the H2 and H3 steps say the arrows had been redrawn and the H1 step does not; the bar under the drawing says the arrows show the plan now, after H1, H2 and H3 were claimed. In What if, the step text and that line say "supposed" and "supposing". With Plain language unticked, or with a Simes closed test, none of this appears', async () => {
    let out = '';
    const errs = [];
    const run = async (plain, opts) => {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
      ctx.setDefaultTimeout(8000);
      try {
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errs.push(e.message));
        await p2.goto(FILE); await p2.waitForTimeout(500);
        if (plain) { await p2.check('#plainToggle'); await p2.waitForTimeout(200); }
        const ids = await p2.evaluate(() => G.nodes.map(n => n.id));
        await p2.click('#tabbtn-test'); await p2.waitForTimeout(150);
        /* the test type control sits in a panel the clinician view folds away: set it as its change handler does */
        if (opts.simes) { await p2.evaluate(() => { checkpoint(); G.test.type = 'simes'; CT = null; afterChange(); }); await p2.waitForTimeout(200); }
        const pv = ['0.004', '0.009', '0.011', '0.03'];
        for (let i = 0; i < 4; i++) { await p2.fill('#tp-' + ids[i], pv[i]); await p2.press('#tp-' + ids[i], 'Enter'); await p2.waitForTimeout(100); }
        const grab = () => p2.evaluate(() => ({
          paras: [...document.querySelectorAll('#tab-test .plain > p')].map(x => x.textContent),
          steps: [...document.querySelectorAll('#tab-test .plain ol.log li')].map(l => l.textContent),
          now: [...document.querySelectorAll('#statusBar [data-note="arrows-now"]')].map(x => x.textContent),
          text: document.getElementById('tab-test').innerText + '\n' + document.getElementById('statusBar').innerText
        }));
        await p2.locator('#tab-test [data-action="enter-test"]').first().click().catch(() => {}); await p2.waitForTimeout(300);
        const before = await grab();
        if (opts.whatIf) {
          await p2.locator('[data-action="mode-whatif"]').first().click(); await p2.waitForTimeout(300);
          for (const k of [0, 1]) { await p2.locator(`#world [data-node="${ids[k]}"]`).first().click(); for (let w = 0; w < 100 && await p2.evaluate(() => animating); w++) await p2.waitForTimeout(100); await p2.waitForTimeout(150); }
        } else {
          await p2.locator('#tab-test [data-action="run"]').first().click();
          for (let w = 0; w < 300 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
          await p2.waitForTimeout(200);
        }
        return { before, after: await grab() };
      } finally { await ctx.close(); }
    };
    const SENT = 'Once a question is claimed, it leaves the plan and the arrows are redrawn. A share that would have gone to it goes on along its arrows instead. If part of that would come straight back, it is shared out over the other arrows, in proportion to what they already carry.';
    /* Use p-values, Plain language ticked */
    const a = await run(true, {});
    const k = a.before.paras.indexOf(SENT);
    if (k < 1 || !a.before.paras[k - 1].startsWith('When H4 succeeds')) out += `Plain language ticked: the redrawn sentence is missing or not after the starting rules (${JSON.stringify(a.before.paras.slice(0, 8))}). `;
    if (a.before.now.length) out += `Before any claim: a line under the drawing (${JSON.stringify(a.before.now)}). `;
    if (a.after.steps.length !== 3) out += `Task 2: ${a.after.steps.length} steps. `;
    else {
      if (/redrawn/.test(a.after.steps[0])) out += `H1 step mentions redrawn arrows: ${JSON.stringify(a.after.steps[0])}. `;
      if (!a.after.steps[1].includes('Its share was handed on: H3 gained 0.625% and H4 gained 1.25%. H1 had already been claimed, so the arrows had been redrawn.')) out += `H2 step: ${JSON.stringify(a.after.steps[1])}. `;
      if (!a.after.steps[2].includes('H1 and H2 had already been claimed, so the arrows had been redrawn.')) out += `H3 step: ${JSON.stringify(a.after.steps[2])}. `;
    }
    if (JSON.stringify(a.after.now) !== JSON.stringify(['The arrows show the plan now, after H1, H2 and H3 were claimed.'])) out += `Task 2 finished: the line under the drawing reads ${JSON.stringify(a.after.now)}. `;
    /* What if, Plain language ticked: suppose H1, then H2 */
    const c = await run(true, { whatIf: true });
    if (c.after.steps.length !== 2 || !c.after.steps[1].includes('H1 was supposed to succeed first, so the arrows had been redrawn.')) out += `What if: steps ${JSON.stringify(c.after.steps)}. `;
    if (JSON.stringify(c.after.now) !== JSON.stringify(['The arrows show the plan now, supposing H1 and H2 succeed.'])) out += `What if: the line under the drawing reads ${JSON.stringify(c.after.now)}. `;
    /* Plain language unticked: none of it */
    const d = await run(false, {});
    if (/redrawn|show the plan now/.test(d.before.text + d.after.text)) out += 'Plain language unticked: the new wording appears. ';
    /* Simes closed test, Plain language ticked: none of it */
    const e = await run(true, { simes: true });
    if (/redrawn|show the plan now/.test(e.before.text + e.after.text)) out += 'Simes closed test: the new wording appears. ';
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Why the allowance is 2.5% (1.4.37): with Plain language ticked and "one direction" set, the Graph tab and the Test tab say, in a paragraph straight after the opening one, that regulators prefer half the allowance used for both directions, and that 2.5% in one direction matches 5% shared equally between both directions; at 0.05 the figures are 5% and 10%. With "both directions" set, or Plain language unticked, the line is not shown', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const WHY = 'For p-values in one direction, regulators prefer half the allowance usually used for both directions.';
      const openings = async () => {
        const o = {};
        /* the opening paragraph and the one after it */
        const two = async sel => { const ps = await p2.locator(sel).allInnerTexts(); const k = ps.findIndex(t => t.startsWith('The trial asks')); return k < 0 ? ['', ''] : [ps[k], ps[k + 1] || '']; };
        await p2.click('#tabbtn-graph'); await p2.waitForTimeout(150);
        [o.graph, o.graphNext] = await two('#tab-graph .plain p');
        await p2.click('#tabbtn-test'); await p2.waitForTimeout(150);
        [o.test, o.testNext] = await two('#tab-test .plain p');
        o.all = await p2.evaluate(() => document.body.innerText);
        return o;
      };
      const setAlpha = async v => { await p2.fill('#alphaInput', v); await p2.press('#alphaInput', 'Tab'); await p2.waitForTimeout(200); };
      await p2.check('#plainToggle'); await p2.waitForTimeout(200);
      /* one direction, 2.5% */
      let o = await openings();
      for (const k of ['graph', 'test']) {
        if (o[k + 'Next'] !== `${WHY} Here, 2.5% in one direction matches 5% shared equally between both directions.`) out += `${k} tab at 0.025, one direction: the paragraph after the opening reads "${o[k + 'Next']}". `;
        if (/regulators prefer/.test(o[k]) || !/That allowance is (shared out|split)/.test(o[k])) out += `${k} tab at 0.025: the opening paragraph changed ("${o[k]}"). `;
      }
      /* one direction, 5% */
      await setAlpha('0.05');
      o = await openings();
      for (const k of ['graph', 'test']) if (o[k + 'Next'] !== `${WHY} Here, 5% in one direction matches 10% shared equally between both directions.`) out += `${k} tab at 0.05, one direction: the paragraph after the opening reads "${o[k + 'Next']}". `;
      /* both directions, 5% */
      await p2.selectOption('#sidedSelect', 'two'); await p2.waitForTimeout(200);
      o = await openings();
      if (!/either direction/.test(o.test)) out += `0.05, both directions: the opening is not the both-directions sentence ("${o.test}"). `;
      if (/regulators prefer|shared equally between both directions/.test(o.all)) out += '0.05, both directions: the line is shown. ';
      /* one direction again, Plain language unticked */
      await p2.selectOption('#sidedSelect', 'one'); await p2.waitForTimeout(200);
      await p2.uncheck('#plainToggle'); await p2.waitForTimeout(200);
      o = await openings();
      if (/regulators prefer|shared equally between both directions/.test(o.all)) out += 'Plain language unticked: the line is shown. ';
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Supposed successes in What if (1.4.37): with Plain language ticked and Task 2 values, What if "If it succeeds" on H1 shows "✓ Supposed (step 1)" under the circle and in the table, still green, and the circle\'s spoken name says "supposed"; Use p-values and Run test still show "✓ Claimed (step 1)"; with Plain language unticked What if still shows "✓ Rejected (step 1)"', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      let h1 = '';
      const look = () => p2.evaluate(id => {
        const g = document.querySelector(`#world [data-node="${id}"]`);
        const row = [...document.querySelectorAll('#tab-test table tr')].find(tr => (tr.querySelector('th') || {}).textContent === G.nodes.find(n => n.id === id).label);
        return { cap: g ? (g.querySelector('.ncap.rej') || {}).textContent || '' : '', capClass: g ? (g.querySelector('.ncap.rej') || {}).className && g.querySelector('.ncap.rej').className.baseVal : '', green: g ? g.classList.contains('claimed') : false,
          aria: g ? g.getAttribute('aria-label') : '', cell: row ? (row.querySelector('.status-cell.rej') || {}).textContent || '' : '', page: document.getElementById('tab-test').innerText + ' ' + document.getElementById('world').textContent };
      }, h1);
      const setup = async (plainOn, whatIf) => {
        /* back to Design first: loading a graph keeps Test mode and What if */
        if (await p2.locator('[data-action="exit-test"]').count()) { await p2.locator('[data-action="exit-test"]').first().click(); await p2.waitForTimeout(200); }
        await p2.evaluate(on => { setPlain(on); loadGraph(templateJSON('bretz')); ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setTab('test'); }, plainOn);
        await p2.waitForTimeout(150);
        await p2.click('[data-action="enter-test"]'); await p2.waitForTimeout(200);
        /* What if stays on after Back to Design, so choose the mode each time */
        await p2.click(whatIf ? '[data-action="mode-whatif"]' : '[data-action="mode-p"]'); await p2.waitForTimeout(200);
        h1 = await p2.evaluate(() => G.nodes[0].id);
      };
      const waitIdle = async () => { for (let w = 0; w < 100 && await p2.evaluate(() => animating || (T && T.running)); w++) await p2.waitForTimeout(100); await p2.waitForTimeout(150); };
      /* What if, Plain language ticked: suppose H1 with "If it succeeds" */
      await setup(true, true);
      await p2.locator(`#tab-test [data-action="reject"][data-id="${h1}"]`).first().click(); await waitIdle();
      let o = await look();
      if (o.cap !== '✓ Supposed (step 1)') out += `What if: the caption under H1 reads "${o.cap}". `;
      if (o.cell !== '✓ Supposed (step 1)') out += `What if: the table reads "${o.cell}". `;
      if (!o.green || !/\bok\b/.test(o.capClass || '')) out += `What if: H1 is not drawn green (claimed class ${o.green}, caption class "${o.capClass}"). `;
      if (!/, supposed\b/.test(o.aria) || /, claimed\b/.test(o.aria)) out += `What if: the spoken name is "${o.aria}". `;
      if (/Claimed \(step/.test(o.page)) out += 'What if: "Claimed (step" still on the page. ';
      /* Use p-values, Plain language ticked: Run test */
      await setup(true, false);
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 300 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      await p2.waitForTimeout(200);
      o = await look();
      if (o.cap !== '✓ Claimed (step 1)' || o.cell !== '✓ Claimed (step 1)') out += `Use p-values: caption "${o.cap}", table "${o.cell}". `;
      if (!/, claimed\b/.test(o.aria) || /supposed/i.test(o.page + o.aria)) out += `Use p-values: spoken name "${o.aria}", or "supposed" on the page. `;
      /* What if, Plain language unticked */
      await setup(false, true);
      await p2.evaluate(id => tryReject(id), h1); await waitIdle();
      o = await look();
      if (o.cap !== '✓ Rejected (step 1)' || !/, rejected\b/.test(o.aria) || /Supposed|supposed\b/.test(o.page + o.aria)) out += `Plain language unticked, What if: caption "${o.cap}", spoken name "${o.aria}". `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Which p-values to enter (1.4.37): with Plain language ticked, the Test tab says "Enter one-direction p-values for each question, as set at the top, then press Run test", and "both-direction" once "both directions" is chosen at the top; with Plain language unticked the line is as before', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const line = async () => { await p2.click('#tabbtn-test'); await p2.waitForTimeout(150); return (await p2.locator('#tab-test p').allInnerTexts()).find(t => /^Enter /.test(t)) || ''; };
      await p2.check('#plainToggle'); await p2.waitForTimeout(200);
      let t = await line();
      if (t !== "Enter one-direction p-values for each question, as set at the top, then press Run test, or step through it yourself. The trial's allowance is 2.5%.") out += `one direction: "${t}". `;
      await p2.selectOption('#sidedSelect', 'two'); await p2.waitForTimeout(200);
      t = await line();
      if (!t.startsWith('Enter both-direction p-values for each question, as set at the top, then press Run test, or step through it yourself.')) out += `both directions: "${t}". `;
      await p2.selectOption('#sidedSelect', 'one'); await p2.waitForTimeout(200);
      t = await line();
      if (!t.startsWith('Enter one-direction p-values')) out += `back to one direction: "${t}". `;
      await p2.uncheck('#plainToggle'); await p2.waitForTimeout(200);
      t = await line();
      if (t !== 'Enter a p-value for each hypothesis, then run the test at α = 0.025, or step through it yourself.') out += `Plain language unticked: "${t}". `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('The drop-down\'s spoken name (1.4.37): with Plain language ticked, the p-value drop-down is a combo box named "Are the p-values for one direction or both directions?"; unticked, it goes back to "Are the p-values one-sided or two-sided"; ticked again, the plain name returns', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const PLAIN = 'Are the p-values for one direction or both directions?', STAT = 'Are the p-values one-sided or two-sided';
      /* the accessible name as a screen reader gets it, through Playwright's role query */
      const named = async n => p2.getByRole('combobox', { name: n, exact: true }).count();
      const now = () => p2.locator('#sidedSelect').getAttribute('aria-label');
      if (await named(STAT) !== 1) out += `at start (Plain language unticked): name "${await now()}". `;
      await p2.check('#plainToggle'); await p2.waitForTimeout(200);
      if (await named(PLAIN) !== 1 || await named(STAT)) out += `ticked: name "${await now()}". `;
      await p2.selectOption('#sidedSelect', 'two'); await p2.waitForTimeout(200);
      if (await named(PLAIN) !== 1) out += `ticked, both directions: name "${await now()}". `;
      await p2.uncheck('#plainToggle'); await p2.waitForTimeout(200);
      if (await named(STAT) !== 1 || await named(PLAIN)) out += `unticked: name "${await now()}". `;
      await p2.check('#plainToggle'); await p2.waitForTimeout(200);
      if (await named(PLAIN) !== 1) out += `ticked again: name "${await now()}". `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('The count beside "What would it take?" (1.4.37): with Plain language ticked and Task 2 values it reads "4 not claimed yet" before the test, "3 not claimed yet" after one step, "1 not claimed" once the test has finished, and "not claimed yet" in What if; with Plain language unticked it still reads "4 open" and "1 open"', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const note = () => p2.evaluate(() => { const n = document.querySelector('#tab-test #det-wit .sum-note'); return n ? n.textContent : '(none)'; });
      const waitIdle = async () => { for (let w = 0; w < 300 && await p2.evaluate(() => animating || (T && T.running)); w++) await p2.waitForTimeout(100); await p2.waitForTimeout(150); };
      const setup = async plainOn => {
        if (await p2.locator('[data-action="exit-test"]').count()) { await p2.locator('[data-action="exit-test"]').first().click(); await p2.waitForTimeout(200); }
        await p2.evaluate(on => { setPlain(on); loadGraph(templateJSON('bretz')); ['0.004', '0.009', '0.011', '0.03'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); setTab('test'); }, plainOn);
        await p2.waitForTimeout(200);
      };
      /* Plain language ticked */
      await setup(true);
      let t = await note();
      if (t !== '4 not claimed yet') out += `before the test: "${t}". `;
      await p2.click('[data-action="enter-test"]'); await p2.waitForTimeout(200);
      if (await p2.evaluate(() => manual)) { await p2.click('[data-action="mode-p"]'); await p2.waitForTimeout(200); }
      await p2.locator('#tab-test [data-action="step"]').first().click(); await waitIdle();
      t = await note();
      if (t !== '3 not claimed yet') out += `after one step: "${t}". `;
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 300 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      await p2.waitForTimeout(200);
      t = await note();
      if (t !== '1 not claimed') out += `finished: "${t}". `;
      await p2.click('[data-action="mode-whatif"]'); await p2.waitForTimeout(200);
      t = await note();
      if (t !== '4 not claimed yet') out += `What if, at the start: "${t}". `;
      const h1 = await p2.evaluate(() => G.nodes[0].id);
      await p2.locator(`#tab-test [data-action="reject"][data-id="${h1}"]`).click(); await waitIdle();
      t = await note();
      if (t !== '3 not claimed yet') out += `What if, after supposing H1: "${t}". `;
      /* Plain language unticked */
      await setup(false);
      t = await note();
      if (t !== '4 open') out += `unticked, before the test: "${t}". `;
      await p2.click('[data-action="enter-test"]'); await p2.waitForTimeout(200);
      if (await p2.evaluate(() => manual)) { await p2.click('[data-action="mode-p"]'); await p2.waitForTimeout(200); }
      await p2.locator('#tab-test [data-action="run"]').first().click();
      for (let w = 0; w < 300 && await p2.evaluate(() => animating || !(T && T.done)); w++) await p2.waitForTimeout(100);
      await p2.waitForTimeout(200);
      t = await note();
      if (t !== '1 open') out += `unticked, finished: "${t}". `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  /* 1.4.38, step B1 of the citing plan of 9 December: the citation is written in one place (citeText in core.js) */
  await step('The citation in About (1.4.38): with Plain language ticked and unticked, "How to cite" reads as in 1.4.37 with this version and the year of its release date, plus the DOI once APP_DOI is set', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const k = await p2.evaluate(() => ({ v: APP_VERSION, y: APP_DATE.slice(0, 4), doi: APP_DOI }));
      const want = `How to cite\nFitzgerald N (${k.y}). Multiplicity Graph Sketchpad, version ${k.v}. Newcastle University and GSK. https://github.com/niamhfitzgerald/multiplicity-graph-sketchpad${k.doi ? '. doi:' + k.doi : ''}`;
      for (const plainOn of [true, false]) {
        await p2.evaluate(on => setPlain(on), plainOn);
        await p2.evaluate(() => document.getElementById('aboutBtn').click()); await p2.waitForTimeout(150);
        const t = await p2.evaluate(() => { const q = [...document.querySelectorAll('#modalBody p')].find(x => x.textContent.startsWith('How to cite')); return q ? q.innerText.trim() : '(none)'; });
        if (t !== want) out += `${plainOn ? 'ticked' : 'unticked'}: "${t}". `;
        await p2.keyboard.press('Escape'); await p2.waitForTimeout(150);
      }
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  /* 1.4.38, step B2 of the citing plan of 9 December: How to cite in the Export tab */
  await step('How to cite (1.4.38): in both views the Export tab\'s How to cite shows the citation, the BibTeX entry, a sentence with its references (following the test type) and three ways to keep the graph; each Copy button copies its own text; the three buttons open Save as a file, the graphicalMCP code (Plain language unticked only) and the share link; About says where to find it', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      /* what each Copy button sends, recorded in place of the clipboard */
      await p2.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); } } }); });
      const vis = sel => p2.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
      const text = sel => p2.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.trim() : '(none)'; }, sel);
      const openCite = async () => { await p2.locator('#tab-export > .export-grid [data-export="cite"]').click(); await p2.waitForTimeout(150); };
      for (const plainOn of [true, false]) {
        const v = plainOn ? 'ticked' : 'unticked';
        await p2.evaluate(on => { setPlain(on); loadGraph(templateJSON('bretz')); renderAll(); setTab('export'); }, plainOn);
        await p2.waitForTimeout(200);
        if (!(await vis('#tab-export > .export-grid [data-export="cite"]'))) { out += `${v}: no How to cite button. `; continue; }
        await openCite();
        const want = await p2.evaluate(() => ({ text: citeText(), bib: citeBibTeX(), s: citeSentence(G), doi: APP_DOI }));
        if (await text('#citeText') !== want.text) out += `${v}: citation "${await text('#citeText')}". `;
        if (await text('#citeBib') !== want.bib) out += `${v}: BibTeX. `;
        if (await text('#citeSentence') !== want.s.text || !want.s.text.includes('(Bretz et al., 2009).')) out += `${v}: sentence "${await text('#citeSentence')}". `;
        /* innerText puts a blank line between the paragraphs of the .sap box */
        if ((await text('#citeRefs')).split('\n').filter(Boolean).join('\n') !== ['References', ...want.s.refs].join('\n')) out += `${v}: references "${await text('#citeRefs')}". `;
        if (await vis('#exportOut .muted .adv') === plainOn) out += `${v}: the SAP sentence is ${plainOn ? 'shown' : 'hidden'}. `;
        if (await vis('#exportOut .cite-keep [data-export="graphicalmcp"]') === plainOn) out += `${v}: the R code button is ${plainOn ? 'shown' : 'hidden'}. `;
        if (!(await vis('#exportOut .cite-keep [data-export="json"]')) || !(await vis('#exportOut .cite-keep [data-export="link"]'))) out += `${v}: Save as a file or Share link missing. `;
        if (((await text('#exportOut')).includes('Zenodo')) !== !!want.doi) out += `${v}: the Zenodo line ${want.doi ? 'is missing' : 'shows without a DOI'}. `;
        /* each Copy button */
        for (const [what, exp] of [['text', want.text], ['bib', want.bib], ['sentence', want.s.text], ['refs', want.s.refs.join('\n')]]) {
          await p2.locator(`#exportOut [data-action="copy-cite"][data-what="${what}"]`).click(); await p2.waitForTimeout(100);
          const got = await p2.evaluate(() => window.__copied[window.__copied.length - 1]);
          if (got !== exp) out += `${v}: Copy (${what}) gave "${String(got).slice(0, 80)}". `;
        }
        /* the sentence follows the test type: Simes, set in the Test tab, then back to Export */
        await p2.evaluate(() => { setTab('test'); G.test = { type: 'simes', upscale: false, corr: {} }; renderAll(); setTab('export'); });
        await p2.waitForTimeout(200);
        if (!(await text('#citeSentence')).includes('(Bretz et al., 2009, 2011).')) out += `${v}: after Simes, "${await text('#citeSentence')}". `;
        /* the three buttons open the exports */
        for (const [k, h] of [['json', ['Graph file (JSON)']], ['link', ['Share link', 'Share code']], ...(plainOn ? [] : [['graphicalmcp', ['R code for graphicalMCP']]])]) {
          await openCite();
          await p2.locator(`#exportOut .cite-keep [data-export="${k}"]`).click(); await p2.waitForTimeout(200);
          const h3 = await p2.evaluate(() => { const e = document.querySelector('#exportOut h3'); return e ? e.textContent : '(none)'; });
          if (!h.includes(h3) || await p2.evaluate(() => exportView) !== k) out += `${v}: ${k} opened "${h3}". `;
        }
        await p2.evaluate(() => document.getElementById('aboutBtn').click()); await p2.waitForTimeout(150);
        if (!(await text('#modalBody')).includes('For BibTeX and a sentence for a paper, open the Export tab and press How to cite.')) out += `${v}: About line. `;
        await p2.keyboard.press('Escape'); await p2.waitForTimeout(150);
      }
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  /* 1.4.38, step B3 of the citing plan of 9 December: the program's name and version inside the picture files */
  await step('Name and version in the downloaded pictures (1.4.38): the PNG from the Download button, from the Export tab\'s Download and in its preview each hold one text chunk, "Software", with this version and nothing from the graph, straight after IHDR; the SVG export holds the line once as <metadata>; the TikZ and beamer exports end with it', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const k = await p2.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('bretz')); G.title = 'Secret title'; ['0.0117', '0.0217', '0.0317', '0.0417'].forEach((v, i) => { G.nodes[i].p = v; }); renderAll(); return { v: APP_VERSION }; });
      const line = 'Written by Multiplicity Graph Sketchpad ' + k.v, secret = ['Secret title', '0.0117', '0.0217', 'H1', 'H2'];
      /* the text chunks of a PNG: [type, text] for tEXt, zTXt and iTXt, and whether tEXt follows IHDR */
      const textChunks = buf => {
        const found = []; let i = 8, firstAfterIhdr = '';
        while (i + 8 <= buf.length) {
          const n = buf.readUInt32BE(i), type = buf.toString('latin1', i + 4, i + 8);
          if (i === 33) firstAfterIhdr = type;
          if (['tEXt', 'zTXt', 'iTXt'].includes(type)) found.push([type, buf.toString('latin1', i + 8, i + 8 + n)]);
          i += 12 + n;
        }
        return { found, firstAfterIhdr };
      };
      const checkPng = (buf, where) => {
        if (!buf || buf.toString('latin1', 1, 4) !== 'PNG') { out += `${where}: not a PNG. `; return; }
        const t = textChunks(buf), want = 'Software\u0000Multiplicity Graph Sketchpad ' + k.v;
        if (t.found.length !== 1 || t.found[0][0] !== 'tEXt' || t.found[0][1] !== want) out += `${where}: text chunks ${JSON.stringify(t.found)}. `;
        if (t.firstAfterIhdr !== 'tEXt') out += `${where}: after IHDR comes ${t.firstAfterIhdr}. `;
        if (t.found.some(f => secret.some(x => f[1].includes(x)))) out += `${where}: the chunk holds something from the graph. `;
      };
      const readDl = async dl => require('fs').readFileSync(await dl.path());
      /* the Download button beside Fit */
      const [d1] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('#downloadBtn')]);
      checkPng(await readDl(d1), 'Download button');
      /* the Export tab: its preview, then its Download */
      await p2.evaluate(() => setTab('export'));
      await p2.click('#tab-export [data-export="png"]'); await p2.waitForSelector('#pngPreview');
      const src = await p2.getAttribute('#pngPreview', 'src');
      checkPng(Buffer.from(src.replace(/^data:image\/png;base64,/, ''), 'base64'), 'Export preview');
      /* the browser still reads the picture with the chunk in it */
      const nat = await p2.evaluate(async () => { const im = document.getElementById('pngPreview'); if (!im.complete) await new Promise(r => { im.onload = r; im.onerror = r; }); return [im.naturalWidth, im.naturalHeight]; });
      if (!(nat[0] > 100 && nat[1] > 100)) out += `Export preview: drawn ${nat.join(' x ')}. `;
      const [d2] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('#exportOut [data-action="download-png"]')]);
      checkPng(await readDl(d2), 'Export Download');
      /* SVG, TikZ, beamer as shown in the Export tab */
      for (const [kind, test] of [['svg', t => t.split(`<metadata>${line}</metadata>`).length === 2 && t.split('\n')[1] === `<metadata>${line}</metadata>`], ['tikz', t => t.trimEnd().split('\n').pop() === '% ' + line], ['beamer', t => t.trimEnd().split('\n').pop() === '% ' + line]]) {
        await p2.click(`#tab-export [data-export="${kind}"]`); await p2.waitForTimeout(200);
        const t = await p2.evaluate(() => document.getElementById('exportCode').textContent);
        if (!test(t)) out += `${kind}: ${JSON.stringify(t.slice(0, 160))} … ${JSON.stringify(t.slice(-120))}. `;
      }
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Simultaneous confidence intervals (1.5.0): with Schmidt and Brannath\'s fallback (2015, Tables 1 and 2) and Plain language unticked, the Test tab\'s new section shows the implied p-values, fills them in, and after Run test gives the bounds 0, -0.01179, 0 (Scenario 2) and 0.01138, 0, 0.1227 (Scenario 1, all rejected); it warns when the estimates disagree with the p-values; t with 9 df gives the gMCP vignette\'s -0.0076, and "smaller values" gives the mirror; Copy sends text and a Word table; other tests, two-sided p-values, What if, an entangled graph and Plain language each get their own message or none', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 2400 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      await p2.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied.push({ t }); return Promise.resolve(); }, write: async items => { for (const it of items) window.__copied.push({ t: await (await it.getType('text/plain')).text(), h: await (await it.getType('text/html')).text() }); } } }); });
      const load = (w, e) => p2.evaluate(([w, e]) => { const o = generatedTemplate('holm', w.length); o.nodes.forEach((n, i) => { n.weight = w[i]; }); if (e) o.edges = e.map(([a, c, g]) => ({ from: o.nodes[a].id, to: o.nodes[c].id, weight: g })); loadGraph(o); setTab('test'); }, [w, e]);
      const open = async () => { const d = p2.locator('#det-ci'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p2.waitForTimeout(80); } };
      const ids = () => p2.evaluate(() => G.nodes.map(n => n.id));
      const type = async (sel, v) => { await p2.fill(sel, v); await p2.press(sel, 'Tab'); await p2.waitForTimeout(80); };
      const fill = async (est, se) => { const id = await ids(); for (let i = 0; i < id.length; i++) { await type(`#ci-est-${id[i]}`, est[i]); if (se) await type(`#ci-se-${id[i]}`, se[i]); } };
      const implied = () => p2.locator('#ciInputs tbody td.num').allInnerTexts();
      const res = async () => (await p2.locator('#ciTable tbody tr').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
      const run = async () => { await p2.click('#tab-test [data-action="run"]'); await p2.waitForFunction(() => T && T.done && !T.running, null, { timeout: 15000 }); await p2.waitForTimeout(300); };
      const body = () => p2.locator('#det-ci .det-body').innerText();
      /* Scenario 2 */
      await load(['1/2', '1/4', '1/4'], [[0, 1, '1'], [1, 2, '1']]); await open();
      const se = ['0.102', '0.097', '0.105'];
      await fill(['0.300', '0.190', '0.385'], se);
      let t = (await implied()).join(' ');
      if (t !== '0.001635 0.02507 0.0001229') out += `implied p ${t}. `;
      if (!/No p-value entered for H1, H2 and H3/.test(await body())) out += 'no "No p-value entered" line. ';
      if (!/Run the test, or step through it to the end/.test(await body())) out += 'no "Run the test" line. ';
      await p2.click('[data-action="ci-use-p"]'); await p2.waitForTimeout(150);
      t = (await p2.evaluate(() => G.nodes.map(n => n.p))).join(' ');
      if (t !== '0.00163484104117 0.0250702787405 0.000122866400809') out += `p-values filled in ${t}. `;
      await p2.click('#tab-test [data-action="enter-test"]'); await p2.waitForTimeout(200);
      await p2.click('#tab-test [data-action="step"]'); await p2.waitForTimeout(900);
      if (!/The bounds appear when the test has finished/.test(await body())) out += 'part way: no "appear when" line. ';
      await run();
      t = (await res()).join(' | ');
      if (t !== 'H1 ✓ Rejected 0 | H2 ✕ Not rejected 0.01875 -0.01179 | H3 ✓ Rejected 0') out += `Scenario 2: ${t}. `;
      if ((await p2.locator('#det-ci summary').innerText()).replace(/\s+/g, ' ').trim() !== 'Simultaneous confidence intervals 3 of 3 bounds') out += 'summary note. ';
      if (!(await p2.locator('[data-note="ci-exhaustive"]').count())) out += 'no note that the fallback is not alpha-exhaustive. ';
      /* Copy */
      await p2.click('[data-action="ci-copy"]'); await p2.waitForTimeout(200);
      const cp = await p2.evaluate(() => window.__copied.pop());
      if (!cp || !cp.h || !/<table/.test(cp.h) || !cp.t.split('\n')[0].startsWith('Simultaneous one-sided 97.5% confidence bounds') || cp.t.split('\n')[1] !== 'Hypothesis\tEstimate\tSE\tNull value\tp-value\tImplied p-value\tResult\tLevel\tLower bound' || cp.t.split('\n')[3] !== 'H2\t0.190\t0.097\t0\t0.0250702787405\t0.02507\tNot rejected\t0.01875\t-0.01179') out += `copied ${JSON.stringify(cp && cp.t)}. `;
      /* Scenario 1 estimates with Scenario 2 p-values: the warning, and the bounds follow at once */
      const id = await ids();
      await type(`#ci-est-${id[0]}`, '0.240'); await type(`#ci-est-${id[1]}`, '0.210');
      t = await p2.locator('[data-warn="ci-disagree"]').innerText().catch(() => '');
      if (!/With the p-values entered, the test rejects H1 and H3\. With the implied p-values it would reject H1, H2 and H3\./.test(t)) out += `warning "${t}". `;
      await p2.click('[data-action="ci-use-p"]'); await p2.waitForTimeout(150);
      if (await p2.locator('[data-warn="ci-disagree"]').count()) out += 'warning stays after Use these p-values. ';
      await run();
      t = (await res()).join(' | ');
      if (t !== 'H1 ✓ Rejected 0.0125 0.01138 | H2 ✓ Rejected 0.00625 0 | H3 ✓ Rejected 0.00625 0.1227') out += `Scenario 1: ${t}. `;
      if (!(await p2.locator('[data-note="ci-all"]').count())) out += 'no "every hypothesis is rejected" note. ';
      /* the gMCP vignette: Holm(3), t with 9 df */
      await load(['1/3', '1/3', '1/3']); await open();
      const sq = Math.sqrt(10);
      await fill(['0.860382', '0.9161474', '0.9732953'], [0.8759528, 1.291310, 0.8570892].map(v => String(v / sq)));
      await p2.selectOption('#ci-dist', 't'); await p2.waitForTimeout(150);
      if (!(await p2.locator('[data-note="ci-df"]').count())) out += 'no note asking for the degrees of freedom. ';
      await type('#ci-df', '0');
      if (!/The degrees of freedom must be a number above 0/.test(await body())) out += 'df 0 accepted. ';
      await type('#ci-df', '9');
      await p2.click('[data-action="ci-use-p"]'); await p2.waitForTimeout(150);
      await run();
      t = (await res()).join(' | ');
      if (t !== 'H1 ✓ Rejected 0 | H2 ✕ Not rejected 0.025 -0.0076 | H3 ✓ Rejected 0') out += `vignette, t: ${t}. `;
      await fill(['-0.860382', '-0.9161474', '-0.9732953']);
      await p2.selectOption('#ci-dir', 'less'); await p2.waitForTimeout(150);
      t = (await res()).join(' | ');
      if (t !== 'H1 ✓ Rejected 0 | H2 ✕ Not rejected 0.025 0.0076 | H3 ✓ Rejected 0' || !/Upper bound/.test(await p2.locator('#ciTable thead').innerText())) out += `smaller values: ${t}. `;
      if (await p2.locator('[data-warn="ci-disagree"]').count()) out += 'mirror warns. ';
      /* What if: no bounds */
      await p2.click('#tab-test [data-action="mode-whatif"]'); await p2.waitForTimeout(200);
      if (!/What if has no bounds/.test(await body()) || await p2.locator('#ciTable').count()) out += 'What if. ';
      await p2.click('#tab-test [data-action="exit-test"]'); await p2.waitForTimeout(200);
      /* other tests and two-sided p-values */
      if (!(await p2.locator('#det-testtype').evaluate(x => x.open))) { await p2.locator('#det-testtype summary').click(); await p2.waitForTimeout(80); }
      await p2.selectOption('#testType', 'simes'); await p2.waitForTimeout(200);
      if (!/Available for the Bonferroni test only/.test(await body()) || await p2.locator('#ciInputs').count()) out += 'Simes. ';
      await p2.selectOption('#testType', 'bonferroni'); await p2.waitForTimeout(200);
      await p2.selectOption('#sidedSelect', 'two'); await p2.waitForTimeout(200);
      if (!/The bounds need one-sided p-values/.test(await body())) out += 'two-sided. ';
      await p2.selectOption('#sidedSelect', 'one'); await p2.waitForTimeout(200);
      if (!(await p2.locator('#ciInputs').count())) out += 'inputs not back after one-sided. ';
      /* Plain language: no section */
      await p2.check('#plainToggle'); await p2.waitForTimeout(200);
      if (await p2.locator('#det-ci').count()) out += 'shown with Plain language ticked. ';
      await p2.uncheck('#plainToggle'); await p2.waitForTimeout(200);
      /* an entangled graph */
      await p2.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); setTab('test'); }); await p2.waitForTimeout(200);
      if (!/Not available for entangled graphs/.test(await p2.locator('#det-ci').innerText().catch(() => ''))) { await open(); if (!/Not available for entangled graphs/.test(await body())) out += 'entangled. '; }
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Interval inputs kept (1.5.0): with Plain language unticked, the estimates, SEs, a null value and the t setting go into the saved file and the share link, and a fresh page opened from either shows them again with the same bounds; Undo takes back one typed estimate and Redo puts it back; an Undo of a graph edit keeps them (in step 2 it cleared them)', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 2400 } });
    ctx.setDefaultTimeout(8000);
    try {
      const fresh = async url => { const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(url); await q.waitForTimeout(500); return q; };
      const open = async q => { await q.evaluate(() => setTab('test')); await q.waitForTimeout(100); const d = q.locator('#det-ci'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await q.waitForTimeout(80); } };
      const type = async (q, sel, v) => { await q.fill(sel, v); await q.press(sel, 'Tab'); await q.waitForTimeout(80); };
      const boxes = q => q.evaluate(() => [...G.nodes.flatMap(n => ['est', 'se', 'delta'].map(k => document.getElementById(`ci-${k}-${n.id}`).value)), document.getElementById('ci-dir').value, document.getElementById('ci-dist').value, (document.getElementById('ci-df') || {}).value].join(' '));
      const run = async q => { await q.click('#tab-test [data-action="run"]'); await q.waitForFunction(() => T && T.done && !T.running, null, { timeout: 15000 }); await q.waitForTimeout(300); return (await q.locator('#ciTable tbody tr').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).join(' | '); };
      const p2 = await fresh(FILE);
      await p2.evaluate(() => { const o = generatedTemplate('holm', 3); o.nodes.forEach((n, i) => { n.weight = ['1/2', '1/4', '1/4'][i]; }); o.edges = [[0, 1], [1, 2]].map(([a, c]) => ({ from: o.nodes[a].id, to: o.nodes[c].id, weight: '1' })); loadGraph(o); });
      await open(p2);
      const id = await p2.evaluate(() => G.nodes.map(n => n.id));
      const est = ['0.300', '0.190', '0.385'], se = ['0.102', '0.097', '0.105'];
      for (let i = 0; i < 3; i++) { await type(p2, `#ci-est-${id[i]}`, est[i]); await type(p2, `#ci-se-${id[i]}`, se[i]); }
      await type(p2, `#ci-delta-${id[1]}`, '-0.05');
      await p2.selectOption('#ci-dist', 't'); await p2.waitForTimeout(150);
      await type(p2, '#ci-df', '30');
      const want = '0.300 0.102  0.190 0.097 -0.05 0.385 0.105  greater t 30';
      let t = await boxes(p2);
      if (t !== want) out += `typed: "${t}". `;
      /* Undo and Redo of one typed estimate */
      await type(p2, `#ci-est-${id[0]}`, '0.5');
      await p2.click('#undoBtn'); await p2.waitForTimeout(150);
      t = await boxes(p2); if (t !== want) out += `after Undo: "${t}". `;
      await p2.click('#redoBtn'); await p2.waitForTimeout(150);
      t = await boxes(p2); if (!t.startsWith('0.5 0.102 ')) out += `after Redo: "${t}". `;
      await p2.click('#undoBtn'); await p2.waitForTimeout(150);
      /* an Undo of a graph edit (a hypothesis moved) keeps the inputs */
      await p2.evaluate(() => { checkpoint(); G.nodes[0].x += 40; renderAll(); }); await p2.waitForTimeout(100);
      await p2.click('#undoBtn'); await p2.waitForTimeout(150);
      t = await boxes(p2); if (t !== want) out += `after Undo of a move: "${t}". `;
      await p2.click('[data-action="ci-use-p"]'); await p2.waitForTimeout(150);
      const rows = await run(p2);
      /* with the null value -0.05, H2's implied p (0.009616, t with 30 df) is small enough once H1 passes on its level, so all
         three are rejected: 0.300 - 0.102 qt(1 - 0.0125, 30) = 0.05932, max(-0.05, ...) = -0.05, 0.385 - 0.105 qt(1 - 0.00625, 30)
         = 0.106 (checked in R) */
      if (rows !== 'H1 ✓ Rejected 0.0125 0.05932 | H2 ✓ Rejected 0.00625 -0.05 | H3 ✓ Rejected 0.00625 0.106') out += `bounds: ${rows}. `;
      /* the saved file */
      await p2.click('#tabbtn-export'); await p2.click('[data-export="json"]'); await p2.waitForTimeout(150);
      const json = await p2.evaluate(() => exportPayload);
      const o = JSON.parse(json);
      /* a blank null value is left out of the file, not saved as "" */
      if (JSON.stringify(o.nodes.map(n => [n.est, n.se, 'delta' in n ? n.delta : 'absent'])) !== '[["0.300","0.102","absent"],["0.190","0.097","-0.05"],["0.385","0.105","absent"]]') out += `file nodes ${JSON.stringify(o.nodes.map(n => [n.est, n.se, n.delta]))}. `;
      if (JSON.stringify(o.ci) !== '{"dir":"greater","dist":"t","df":"30"}') out += `file ci ${JSON.stringify(o.ci)}. `;
      await p2.waitForTimeout(700);
      const hash = await p2.evaluate(() => location.hash);
      const tmp = require('path').join(require('os').tmpdir(), 'ci-inputs-test.json'); require('fs').writeFileSync(tmp, json);
      /* a fresh page from the file, and one from the link */
      const p3 = await fresh(FILE);
      await p3.click('#tabbtn-export'); await p3.click('[data-export="load"]'); await p3.waitForTimeout(150);
      await p3.setInputFiles('#loadFile', tmp); await p3.waitForTimeout(300);
      await open(p3);
      t = await boxes(p3); if (t !== want) out += `opened file: "${t}". `;
      t = await run(p3); if (t !== rows) out += `opened file, bounds: ${t}. `;
      const p4 = await fresh(FILE + hash);
      await open(p4);
      t = await boxes(p4); if (t !== want) out += `opened link: "${t}". `;
      t = await run(p4); if (t !== rows) out += `opened link, bounds: ${t}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Interval R code and SAP sentence (1.5.0): with Plain language unticked and Schmidt and Brannath\'s Scenario 2 typed into the Test tab, the Export tab\'s graphicalMCP code works the bounds out from res$outputs$rejected and res$outputs$graph$hypotheses, the gMCP code calls simConfint(), and both end with "The Sketchpad gives: H1 0, H2 -0.01179, H3 0"; with an SE taken out both give a note and no bounds; the SAP text\'s Reporting paragraph offers the compatible intervals with Strassburger and Bretz (2008) in its references, and not once the test is Simes', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      await p2.evaluate(() => { const o = generatedTemplate('holm', 3); o.nodes.forEach((n, i) => { n.weight = ['1/2', '1/4', '1/4'][i]; }); o.edges = [[0, 1], [1, 2]].map(([a, c]) => ({ from: o.nodes[a].id, to: o.nodes[c].id, weight: '1' })); loadGraph(o); setTab('test'); });
      await p2.waitForTimeout(150);
      const d = p2.locator('#det-ci'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p2.waitForTimeout(80); }
      const id = await p2.evaluate(() => G.nodes.map(n => n.id));
      const type = async (sel, v) => { await p2.fill(sel, v); await p2.press(sel, 'Tab'); await p2.waitForTimeout(80); };
      const est = ['0.300', '0.190', '0.385'], se = ['0.102', '0.097', '0.105'];
      for (let i = 0; i < 3; i++) { await type(`#ci-est-${id[i]}`, est[i]); await type(`#ci-se-${id[i]}`, se[i]); }
      await p2.click('[data-action="ci-use-p"]'); await p2.waitForTimeout(150);
      const view = async k => { await p2.click('#tabbtn-export'); await p2.click(`[data-export="${k}"]`); await p2.waitForTimeout(150); return p2.evaluate(() => exportPayload); };
      const gives = '# The Sketchpad gives: H1 0, H2 -0.01179, H3 0';
      let g = await view('graphicalmcp'), m = await view('gmcp');
      if (!g.includes('rejected <- res$outputs$rejected') || !g.includes('res$outputs$graph$hypotheses') || !g.includes(gives)) out += `graphicalMCP: ${JSON.stringify(g.slice(-500))}. `;
      if (!/simConfint\(graph, pvalues = /.test(m) || !m.includes(gives)) out += `gMCP: ${JSON.stringify(m.slice(-500))}. `;
      const sap = await view('sap'), sapShown = await p2.locator('#sapText').innerText();
      if (!/compatible with the testing procedure \(Strassburger and Bretz, 2008; Bretz et al\., 2009, section 3\.2\)/.test(sapShown) || !/Strassburger K, Bretz F \(2008\)\. Compatible simultaneous lower confidence bounds/.test(sap)) out += 'SAP text or its references. ';
      /* an SE taken out: a note, no bounds */
      await p2.evaluate(() => setTab('test')); await p2.waitForTimeout(100);
      await type(`#ci-se-${id[1]}`, '');
      g = await view('graphicalmcp'); m = await view('gmcp');
      if (!g.includes('missing or not a number') || !m.includes('missing or not a number') || /Sketchpad gives/.test(g + m)) out += 'missing SE. ';
      /* Simes: no compatible intervals in the SAP text */
      await p2.evaluate(() => { G.test.type = 'simes'; afterChange(); }); await p2.waitForTimeout(150);
      await view('sap');
      if (/Strassburger/.test(await p2.locator('#sapText').innerText())) out += 'Simes SAP names the compatible intervals. ';
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Upscale on the Bonferroni graph (1.5.1): on the fallback template with p = (0.015, 0.4, 0.001) and Plain language unticked, ticking "Upscale weights" leaves the test result as it was (H3 only); the Export tab\'s gMCP code says the box has no effect on the Bonferroni graph and has no upscale = TRUE, and is otherwise the same as unticked; the graphicalMCP code is the same; the SAP text ends its bracket "they may show more when every hypothesis is rejected"', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      await p2.selectOption('#templateSelect', 'fallback'); await p2.waitForTimeout(200);
      await p2.evaluate(() => { G.nodes.forEach((n, i) => { n.p = ['0.015', '0.4', '0.001'][i]; }); setTab('test'); renderAll(); }); await p2.waitForTimeout(150);
      const view = async k => { await p2.click('#tabbtn-export'); await p2.click(`[data-export="${k}"]`); await p2.waitForTimeout(150); return p2.evaluate(() => exportPayload); };
      const m0 = await view('gmcp'), g0 = await view('graphicalmcp');
      await p2.evaluate(() => setTab('test')); await p2.waitForTimeout(100);
      if (!(await p2.locator('#det-testtype').evaluate(x => x.open))) { await p2.locator('#det-testtype summary').click(); await p2.waitForTimeout(80); }
      await p2.check('#upscaleToggle'); await p2.waitForTimeout(200);
      if (!(await p2.evaluate(() => G.test.upscale))) out += 'the box did not tick. ';
      await p2.click('#tab-test [data-action="run"]'); await p2.waitForFunction(() => T && T.done && !T.running, null, { timeout: 15000 }); await p2.waitForTimeout(200);
      const rej = await p2.evaluate(() => G.nodes.filter(n => T.rejected.has(n.id)).map(n => n.label).join(','));
      if (rej !== 'H3') out += `rejected ${rej}. `;
      await p2.click('#tab-test [data-action="exit-test"]'); await p2.waitForTimeout(150);
      const line = '# "Upscale weights" is ticked, but it has no effect on the Bonferroni graph, so upscale = TRUE is left out.';
      const m1 = await view('gmcp'), g1 = await view('graphicalmcp');
      if (/upscale = TRUE\)/.test(m1) || !m1.includes(line + '\ngMCP(graph, pvalues = c(0.015, 0.4, 0.001), alpha = 0.025)') || m1.split('\n' + line).join('') !== m0) out += `gMCP: ${JSON.stringify(m1.slice(-260))}. `;
      if (g1 !== g0) out += 'graphicalMCP code changed. ';
      await view('sap');
      if (!/lies beyond its null value; they may show more when every hypothesis is rejected\]/.test(await p2.locator('#sapText').innerText())) out += 'SAP sentence. ';
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Undo after the interval boxes (1.5.2): on a fresh page with nothing to undo, typing H1\'s estimate turns Undo on; Undo takes it away and turns Undo off and Redo on; Redo brings it back and turns Redo off; Undo, then a new value, turns Redo off; the direction drop-down turns Undo on and Undo puts it back', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(8000);
    try {
      const p2 = await ctx.newPage();
      p2.on('pageerror', e => errs.push(e.message));
      await p2.goto(FILE); await p2.waitForTimeout(500);
      const st = () => p2.evaluate(() => ({ undo: !$('undoBtn').disabled, redo: !$('redoBtn').disabled, est: G.nodes[0].est || '', dir: (G.ci || {}).dir || '' }));
      const s0 = await st();
      if (s0.undo || s0.redo) out += `at the start ${JSON.stringify(s0)}. `;
      await p2.evaluate(() => setTab('test')); await p2.waitForTimeout(100);
      if (!(await p2.locator('#det-ci').evaluate(x => x.open))) { await p2.locator('#det-ci summary').click(); await p2.waitForTimeout(80); }
      const est = await p2.evaluate(() => '#ci-est-' + G.nodes[0].id);
      const type = async v => { await p2.fill(est, v); await p2.press(est, 'Tab'); await p2.waitForTimeout(150); };
      const want = async (label, w) => { const s = await st(); for (const k of Object.keys(w)) if (s[k] !== w[k]) { out += `${label}: ${JSON.stringify(s)}. `; return; } };
      await type('0.53');
      await want('typed', { undo: true, redo: false, est: '0.53' });
      await p2.click('#undoBtn'); await p2.waitForTimeout(200);
      await want('Undo', { undo: false, redo: true, est: '' });
      if ((await p2.locator(est).inputValue()) !== '') out += 'the box still shows the estimate after Undo. ';
      await p2.click('#redoBtn'); await p2.waitForTimeout(200);
      await want('Redo', { undo: true, redo: false, est: '0.53' });
      await p2.click('#undoBtn'); await p2.waitForTimeout(200);
      await type('0.7');
      await want('Undo, then a new value', { undo: true, redo: false, est: '0.7' });
      await p2.click('#undoBtn'); await p2.waitForTimeout(200);
      await want('Undo again', { undo: false, est: '' });
      await p2.selectOption('#ci-dir', 'less'); await p2.waitForTimeout(150);
      await want('direction', { undo: true, redo: false, dir: 'less' });
      await p2.click('#undoBtn'); await p2.waitForTimeout(200);
      await want('Undo of the direction', { undo: false, redo: true, dir: '' });
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Sample size section (1.6.0): the Power tab\'s closed section "Sample size" refuses a missing or negative effect and a share of 0 with a message; on the example graph with effects 0.3, 0.25, 0.2 and 0.15, 80% and 10,000 trials it finds the same n, power at n and n - 1 and range as the engine\'s sampleSizeRun() with the same inputs, and the summary names n; "Use in the Power tab" fills the power-alone boxes, and Run simulation then counts exactly as many trials with at least one rejection as the search did at n; a changed target marks the result as out of date and turns "Use" off; a ratio of 2 gives n on control and 2n on each treatment arm (1.6.1); a target that needs a hypothesis with no effect is not reached; Stop ends a weighted Simes search with 100,000 trials and leaves no result; the saved graph holds none of it', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      await q.evaluate(() => setTab('power')); await q.waitForTimeout(100);
      if (await q.locator('#det-ss').evaluate(x => x.open)) out += 'the section is open at the start. ';
      await q.locator('#det-ss > summary').click(); await q.waitForTimeout(100);
      const ids = await q.evaluate(() => G.nodes.map(n => n.id));
      const fill = async (sel, v) => { await q.fill(sel, v); await q.press(sel, 'Tab'); await q.waitForTimeout(120); };
      const errText = () => q.locator('#det-ss .err-text').textContent().catch(() => '');
      const run = async () => { await q.click('[data-action="ss-run"]'); await q.waitForFunction(() => !SS.run, null, { timeout: 120000 }); await q.waitForTimeout(100); };
      await run();
      if (!/Give each hypothesis an effect/.test(await errText())) out += `blank effects: "${await errText()}". `;
      const eff = ['0.3', '0.25', '0.2', '0.15'];
      for (let i = 0; i < ids.length; i++) await fill('#ssd-' + ids[i], eff[i]);
      await fill('#ssd-' + ids[0], '-0.1'); await run();
      if (!/0 or more/.test(await errText()) || !(await q.locator('#ssd-' + ids[0]).getAttribute('class')).includes('bad')) out += `negative effect: "${await errText()}". `;
      await fill('#ssd-' + ids[0], '0.3'); await fill('#sss-' + ids[1], '0'); await run();
      if (!/share of patients/.test(await errText())) out += `share 0: "${await errText()}". `;
      await fill('#sss-' + ids[1], '100');
      await run();
      const got = await q.evaluate(() => {
        const R = SS.result, r = R.r;
        const L = simCorrCheck().L, fg = floatGraph(G);
        const e = sampleSizeRun({ fg, alpha: G.alpha, L, tester: null, d: [0.3, 0.25, 0.2, 0.15], f: [0.5, 0.5, 0.5, 0.5], success: null, target: 0.8, nSim: 10000 });
        return { n: r.n, power: r.power, prev: r.prev, range: r.range, e: { n: e.n, power: e.power, prev: e.prev, range: e.range }, at: r.cum[r.n - r.lo],
          facts: document.querySelector('#det-ss .facts').innerText, sum: document.querySelector('#det-ss > summary').innerText, svg: !!document.querySelector('#det-ss svg.ss-curve[role=img]') };
      });
      if (JSON.stringify([got.n, got.power, got.prev, got.range]) !== JSON.stringify([got.e.n, got.e.power, got.e.prev, got.e.range])) out += `section ${JSON.stringify([got.n, got.power, got.prev, got.range])} against the engine ${JSON.stringify(got.e)}. `;
      if (!got.facts.includes(`${got.n} per group`) || !got.sum.includes(`${got.n} per group`) || !got.svg) out += `the result reads "${got.facts}", summary "${got.sum}", curve ${got.svg}. `;
      await q.click('[data-action="ss-use"]'); await q.waitForTimeout(150);
      await q.click('[data-action="sim-run"]'); await q.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 });
      const any = await q.evaluate(() => SIM.result.tally.any);
      if (any !== got.at) out += `the Power tab counts ${any} trials with a rejection at n, the search ${got.at}. `;
      await fill('#ss-target', '85');
      const stale = await q.evaluate(() => ({ stale: !!document.querySelector('#det-ss .stale'), use: document.querySelector('[data-action="ss-use"]').disabled }));
      if (!stale.stale || !stale.use) out += `after a new target: ${JSON.stringify(stale)}. `;
      await fill('#ss-target', '80'); await fill('#ss-ratio', '2'); await run();
      const two = await q.evaluate(() => ({ n: SS.result.r.n, t: document.querySelector('#det-ss .facts').innerText }));
      if (!two.t.includes(`${two.n} on control and ${Math.ceil(2 * two.n)} on each treatment arm`)) out += `ratio 2 reads "${two.t}". `;
      await fill('#ss-ratio', '1'); await fill('#ssd-' + ids[3], '0');
      await q.evaluate(() => { SIM.success = { ids: G.nodes.map(n => n.id), rule: 'all' }; renderPowerPanel(); });
      await run();
      if (!/is not reached/.test(await q.locator('#det-ss').innerText())) out += 'a target that cannot be reached gives no message. ';
      await q.evaluate(() => { SIM.success = { ids: [], rule: 'any' }; SIM.n = 100000; G.test = Object.assign(G.test || defaultTest(), { type: 'simes' }); renderAll(); setTab('power'); });
      await fill('#ssd-' + ids[3], '0.15');
      await q.evaluate(() => { SS.result = null; renderPowerPanel(); });
      await q.click('[data-action="ss-run"]'); await q.waitForTimeout(300);
      const mid = await q.evaluate(() => ({ running: !!SS.run, stop: !!document.querySelector('[data-action="ss-stop"]'), prog: document.querySelector('#ssProgress').textContent }));
      await q.click('[data-action="ss-stop"]'); await q.waitForTimeout(300);
      const after = await q.evaluate(() => ({ running: !!SS.run, result: !!SS.result, btn: document.querySelector('[data-action="ss-run"]').disabled, prog: document.querySelector('#ssProgress').textContent }));
      if (!mid.running || !mid.stop || !/Searching/.test(mid.prog) || after.running || after.result || after.btn || after.prog) out += `Stop: ${JSON.stringify(mid)} then ${JSON.stringify(after)}. `;
      const saved = await q.evaluate(() => JSON.stringify(serializeGraph(G)) + location.hash);
      if (/"ss[A-Za-z]*"\s*:|"ratio"|"target"|"effect"|"share"/.test(saved)) out += 'the saved graph or link holds sample size inputs. ';
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Sample size exports (1.6.0): with no result the Export tab\'s SAP text has no "Sample size" paragraph and the section has no R code; after a search on the example graph (Bonferroni) the closed section "Check it in R" holds graphicalMCP\'s graph_calculate_power() at n and n - 1 with d, share, ratio and f = share * ratio / (1 + ratio), and gMCP\'s sampSize() with esf = sqrt(f); Copy sends exactly that code; the SAP text gains a "Sample size" paragraph before "Conclusions" naming n, both group sizes at a ratio of 2, the target and the success rule, and Copy text includes it; a changed target hides the R code and removes the paragraph; with 100,000 trials at 1:1 the section, like the R code, shows 79.995% at 176, not 80.0%; with the weighted Simes test the R code passes test_types and has no sampSize(); the entangled example writes gMCP\'s calcPower() at n and n - 1', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      await q.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve(); }, write: async items => { for (const it of items) window.__copied.push(await (await it.getType('text/plain')).text()); } } }); });
      const sapHeads = async () => { await q.click('#tabbtn-export'); await q.click('[data-export="sap"]'); await q.waitForTimeout(120); return q.evaluate(() => [...document.querySelectorAll('#sapText p')].map(p => p.innerText)); };
      const before = await sapHeads();
      if (before.some(t => t.startsWith('Sample size'))) out += 'the SAP text has a Sample size paragraph before any search. ';
      await q.evaluate(() => setTab('power')); await q.waitForTimeout(100);
      await q.locator('#det-ss > summary').click(); await q.waitForTimeout(100);
      if (await q.locator('#det-ssr').count()) out += 'R code shown before any search. ';
      const ids = await q.evaluate(() => G.nodes.map(n => n.id));
      const fill = async (sel, v) => { await q.fill(sel, v); await q.press(sel, 'Tab'); await q.waitForTimeout(120); };
      const run = async () => { await q.click('[data-action="ss-run"]'); await q.waitForFunction(() => !SS.run, null, { timeout: 120000 }); await q.waitForTimeout(100); };
      const eff = ['0.3', '0.25', '0.2', '0.15'];
      for (let i = 0; i < ids.length; i++) await fill('#ssd-' + ids[i], eff[i]);
      await fill('#ss-ratio', '2');
      await run();
      const n = await q.evaluate(() => SS.result.r.n), prev = await q.evaluate(() => SS.result.r.prev && SS.result.r.prev.n);
      if (!(await q.locator('#det-ssr').count()) || await q.locator('#det-ssr').evaluate(x => x.open)) out += 'the R section is missing or open at the start. ';
      await q.locator('#det-ssr > summary').click(); await q.waitForTimeout(100);
      const code = await q.locator('#ssRCode').textContent();
      const want = ['library(graphicalMCP)', 'graph_calculate_power(', `power_at(${n})`, `power_at(${prev})`, 'd <- c(0.3, 0.25, 0.2, 0.15)', 'share <- c(1, 1, 1, 1)', 'ratio <- 2', 'f <- share * ratio / (1 + ratio)',
        'power_marginal = pmin(pnorm(d * sqrt(n * f) - qnorm(1 - alpha)), 1 - 1e-12)', 'set.seed(2009)', 'library(gMCP)', 'sampSize(graph, esf = sqrt(f), effSize = d', 'powerReqFunc = function(x) any(x)', 'target = 0.8'];
      for (const w of want) if (!code.includes(w)) out += `the R code lacks "${w}". `;
      if (/\u2014/.test(code)) out += 'the R code has a long dash. ';
      await q.click('[data-action="ss-copy-r"]'); await q.waitForTimeout(150);
      const copied = await q.evaluate(() => window.__copied.slice(-1)[0]);
      if (copied !== code) out += 'Copy does not send the R code shown. ';
      const paras = await sapHeads();
      const i = paras.findIndex(t => t.startsWith('Sample size'));
      const nT = Math.ceil(2 * n);
      if (i < 0 || !paras[i + 1].startsWith('Conclusions')) out += `SAP paragraphs: ${paras.map(t => t.slice(0, 14)).join(' | ')}. `;
      else if (!paras[i].includes(`With ${n} patients on control and ${nT.toLocaleString('en-GB')} on each treatment arm (allocation 2:1, treatment to control)`) || !paras[i].includes('against a target of 80%') || !paras[i].includes('rejecting at least one hypothesis')) out += `SAP paragraph: ${paras[i]}. `;
      await q.click('[data-action="copy-sap-text"]'); await q.waitForTimeout(150);
      const sapCopied = await q.evaluate(() => window.__copied.slice(-1)[0]);
      if (!sapCopied || !sapCopied.includes(`With ${n} patients on control`)) out += 'Copy text leaves out the Sample size paragraph. ';
      await q.evaluate(() => setTab('power')); await q.waitForTimeout(100);
      await fill('#ss-target', '85');
      if (await q.locator('#det-ssr').count()) out += 'the R code stays after the target changes. ';
      if ((await sapHeads()).some(t => t.startsWith('Sample size'))) out += 'the SAP paragraph stays after the target changes. ';
      await q.evaluate(() => setTab('power')); await q.waitForTimeout(100);
      await fill('#ss-target', '80'); await fill('#ss-ratio', '1');
      /* power just below the target keeps enough decimals (Niamh, 15 December): 177 per group, 79.995% at 176 */
      await q.evaluate(() => { SIM.n = 100000; renderPowerPanel(); });
      await run();
      const near = await q.evaluate(() => ({ n: SS.result.r.n, facts: document.querySelector('#det-ss .facts').innerText, code: ssRCode(SS.result) }));
      if (near.n !== 177 || !/With 176\s*79\.995%/.test(near.facts) || !near.code.includes('and 79.995% at 176')) out += `power below the target: n ${near.n}, "${near.facts.replace(/\s+/g, ' ')}". `;
      await q.evaluate(() => { SIM.n = 10000; G.test = Object.assign(G.test || defaultTest(), { type: 'simes' }); renderPowerPanel(); });
      await run();
      const simes = await q.evaluate(() => ssRCode(SS.result));
      if (!simes.includes('test_types = "simes"') || simes.includes('sampSize(') || !simes.includes('share <- c(1, 1, 1, 1)') || !simes.includes('ratio <- 1')) out += `Simes R code: ${simes.slice(0, 120)}. `;
      await q.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.nodes.forEach((x, k) => { SS.d[x.id] = String(0.35 - 0.05 * k); }); SS.ratio = '1'; SS.target = '80'; setTab('power'); });
      await q.waitForTimeout(150);
      await q.evaluate(() => runSampleSize());
      await q.waitForFunction(() => !SS.run, null, { timeout: 120000 });
      const ent = await q.evaluate(() => ({ n: SS.result.r.n, prev: SS.result.r.prev && SS.result.r.prev.n, code: ssRCode(SS.result) }));
      if (!ent.code.includes('library(gMCP)') || !ent.code.includes('calcPower(') || !ent.code.includes('mean = d * sqrt(n * f)') || !ent.code.includes(`power_at(${ent.n})`) || !ent.code.includes(`power_at(${ent.prev})`) || ent.code.includes('graph_calculate_power(') || ent.code.includes('sampSize(')) out += `entangled R code: ${ent.code.slice(0, 160)}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Sample size review points (1.6.0): Holm for two with "all of H1, H2" and effects 1.5 and 0.1, whose power alone for H1 rounds to 100%: "Use in the Power tab" writes a box the Power tab accepts (below 100), and Run simulation then counts exactly the successes the search did at n; the R code keeps power_marginal below 1 with pmin(); the result shows "± ... (1 SE)"; renaming a hypothesis marks the result as out of date and takes away its R code and SAP paragraph', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1400 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      await q.evaluate(() => { loadGraph(generatedTemplate('holm', 2)); SIM.n = 10000; SIM.success = { ids: G.nodes.map(n => n.id), rule: 'all' }; SS.d[G.nodes[0].id] = '1.5'; SS.d[G.nodes[1].id] = '0.1'; setTab('power'); });
      await q.waitForTimeout(150);
      await q.locator('#det-ss > summary').click(); await q.waitForTimeout(100);
      await q.click('[data-action="ss-run"]'); await q.waitForFunction(() => !SS.run, null, { timeout: 120000 }); await q.waitForTimeout(100);
      const got = await q.evaluate(() => ({ n: SS.result.r.n, alone: SS.result.r.alone, at: SS.result.r.cum[SS.result.r.n - SS.result.r.lo], facts: document.querySelector('#det-ss .facts').innerText, code: ssRCode(SS.result) }));
      if (!(got.alone[0] > 1 - 5e-13)) out += `the case no longer has a power alone near 1 (${got.alone[0]}). `;
      if (!/\(1 SE\)/.test(got.facts)) out += `no SE label: "${got.facts.replace(/\s+/g, ' ')}". `;
      if (!got.code.includes('power_marginal = pmin(pnorm(d * sqrt(n * f) - qnorm(1 - alpha)), 1 - 1e-12)')) out += 'the R code does not cap power_marginal. ';
      await q.click('[data-action="ss-use"]'); await q.waitForTimeout(150);
      const boxes = await q.evaluate(() => G.nodes.map(n => SIM.power[n.id]));
      if (!boxes.every(v => Number(v) > 0 && Number(v) < 100)) out += `boxes ${JSON.stringify(boxes)}. `;
      await q.click('[data-action="sim-run"]'); await q.waitForFunction(() => (SIM.result && !SIM.running) || SIM.error, null, { timeout: 60000 });
      const sim = await q.evaluate(() => ({ err: SIM.error, custom: SIM.result && SIM.result.tally.custom }));
      if (sim.err || sim.custom !== got.at) out += `Run simulation: ${sim.err || ''} counts ${sim.custom}, the search ${got.at}. `;
      await q.evaluate(() => { G.nodes[1].label = 'PFS'; renderAll(); setTab('power'); });
      await q.waitForTimeout(150);
      const after = await q.evaluate(() => ({ stale: !!document.querySelector('#det-ss .stale'), r: !!document.querySelector('#det-ssr'), sap: ssForSap() }));
      if (!after.stale || after.r || after.sap) out += `after a rename: ${JSON.stringify(after)}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Simes within groups, Bonferroni between (1.7.0): the Test type menu has it as the fourth of five entries, after Simes within groups; its help line cites Bretz et al. (2011, eq. 8, p. 907) and Lu (2016) and names the groups; on simple successive I with groups {H1, H2} and {H3, H4}, p = (0.012, 0.010, 0.001, 0.001) and alpha 0.015, Run test rejects all four with adjusted p 0.012 (Simes within groups rejects none); moving H2 into the second group clears the result, and Run test then rejects none, adjusted p 0.02 (H1 and H2 no longer share a group)', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      await q.evaluate(() => { loadGraph(templateJSON('successiveI')); G.alpha = 0.015; G.nodes.forEach((n, i) => { n.group = 'AABB'[i]; n.p = ['0.012', '0.010', '0.001', '0.001'][i]; }); afterChange(); setTab('test'); renderAll(); });
      await q.waitForTimeout(150);
      const d = q.locator('#det-testtype'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await q.waitForTimeout(80); }
      const opts = await q.evaluate(() => [...document.querySelectorAll('#testType option')].map(o => o.textContent));
      if (opts[3] !== 'Simes within groups, Bonferroni between' || opts[2] !== 'Simes within groups' || opts.length !== 5) out += `menu ${JSON.stringify(opts)}. `;
      const run = async () => { await q.evaluate(async () => { document.querySelector('#tab-test [data-action="run"]').click(); for (let w = 0; w < 200 && ctRunning; w++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 50)); }); };
      await q.selectOption('#testType', 'simes-groups'); await q.waitForTimeout(150);
      await run();
      const g = await q.evaluate(() => CT && { type: CT.type, rej: CT.rejected.join() });
      if (!g || g.type !== 'simes-groups' || g.rej !== 'false,false,false,false') out += `Simes within groups: ${JSON.stringify(g)}. `;
      await q.evaluate(() => { if (mode === 'test') document.querySelector('[data-action="exit-test"]').click(); });
      await q.waitForTimeout(100);
      const d2 = q.locator('#det-testtype'); if (!(await d2.evaluate(x => x.open))) { await d2.locator('summary').click(); await q.waitForTimeout(80); }
      await q.selectOption('#testType', 'simes-mixture'); await q.waitForTimeout(150);
      const help = await q.locator('#det-testtype').innerText();
      if (!/Bretz et al\., 2011, eq\. 8, p\. 907/.test(help) || !/Lu \(2016, eqs\. 2 and 3\)/.test(help) || !/Groups: A, B\./.test(help)) out += `help: ${help.replace(/\s+/g, ' ').slice(0, 300)}. `;
      await run();
      const m1 = await q.evaluate(() => CT && { type: CT.type, adj: CT.adj.map(x => x.toFixed(4)).join(' '), rej: CT.rejected.join(), card: (document.querySelector('.result-card') || {}).innerText || '' });
      if (!m1 || m1.type !== 'simes-mixture' || m1.adj !== '0.0120 0.0120 0.0120 0.0120' || m1.rej !== 'true,true,true,true') out += `eq. 8: ${JSON.stringify(m1)}. `;
      const da = q.locator('#det-adj'); if ((await da.count()) && !(await da.evaluate(x => x.open))) { await da.locator('summary').first().click(); await q.waitForTimeout(80); }
      if (m1 && !/Simes within groups, Bonferroni between closed test/.test(await da.innerText())) out += 'the adjusted p-values heading does not name the test. ';
      await q.evaluate(() => {
        setTab('graph'); setSel({ type: 'node', id: G.nodes[1].id });
        const dd = document.getElementById('det-ndesc'); if (dd) dd.open = true;
        const el = document.getElementById('node-group'); el.value = 'B'; el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await q.waitForTimeout(200);
      const st = await q.evaluate(() => ({ closed: !!(T && T.closed), ct: !!(CT && CT.sig === testSig()), groups: G.nodes.map(n => n.group).join('') }));
      if (st.groups !== 'ABBB' || st.closed || st.ct) out += `after moving H2: ${JSON.stringify(st)}. `;
      await q.evaluate(() => setTab('test')); await run();
      const m2 = await q.evaluate(() => CT && { adj: CT.adj.map(x => x.toFixed(4)).join(' '), rej: CT.rejected.join() });
      if (!m2 || m2.adj !== '0.0200 0.0200 0.0200 0.0200' || m2.rej !== 'false,false,false,false') out += `after moving H2, Run test: ${JSON.stringify(m2)}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Simes within groups, Bonferroni between (1.7.0), the exports: on simple successive I (H1, H2 primary, H3 secondary, H4 in no group) the Export tab\'s graphicalMCP code has test_groups list(c(1, 2), c(3), c(4)) with "simes", "simes", "bonferroni" and no NOTE, and its description names the new test; the gMCP code has no test call and says to use the graphicalMCP code; the SAP text describes eq. 8 and lists Lu (2016); How to cite gives (Bretz et al., 2009, 2011; Lu, 2016) from 1.8.0; the Power tab\'s R code has the same test groups; a saved file and a share link reopen with the test chosen; About gives the new notes; for an entangled graph the Power tab\'s R code names the test', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      await q.evaluate(() => { setPlain(false, true); loadGraph(templateJSON('successiveI')); G.nodes[3].group = ''; G.nodes.forEach((n, i) => { n.p = ['0.01', '0.005', '0.015', '0.022'][i]; }); afterChange(); setTab('test'); renderAll(); });
      await q.waitForTimeout(150);
      const d = q.locator('#det-testtype'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await q.waitForTimeout(80); }
      await q.selectOption('#testType', 'simes-mixture'); await q.waitForTimeout(150);
      const pv = await q.evaluate(() => pVector(G));
      const exportText = async kind => { await q.click('#tabbtn-export'); await q.waitForTimeout(80); await q.click(`#tab-export .export-grid [data-export="${kind}"]`); await q.waitForTimeout(200); return q.locator('#exportOut').innerText(); };
      /* graphicalMCP */
      const gr = await exportText('graphicalmcp');
      const call = `graph_test_closure(graph, p = ${pv}, alpha = 0.025,\n  test_groups = list(c(1, 2), c(3), c(4)), test_types = c("simes", "simes", "bonferroni"))`;
      if (!gr.includes(call)) out += `graphicalMCP code has no grouped call: ${gr.slice(-500)}. `;
      if (!gr.includes('# Simes within groups, Bonferroni between (Bretz et al. 2011, eq. 8; Lu 2016)')) out += 'graphicalMCP code has no comment naming the test. ';
      if (gr.includes('# NOTE: graphicalMCP applies')) out += 'graphicalMCP code has the Simes within groups NOTE. ';
      if (!gr.includes("The call uses test_groups, which is graphicalMCP's own Simes within groups, Bonferroni between test, so its results match the Sketchpad's.")) out += 'graphicalMCP description. ';
      /* Simes within groups keeps the description that points to the NOTE */
      await q.evaluate(() => { G.test.type = 'simes-groups'; afterChange(); });
      const grg = await exportText('graphicalmcp');
      if (!grg.includes("For Simes within groups, read the note in the code: graphicalMCP's grouped Simes test is the Sketchpad's Simes within groups, Bonferroni between, which can reject more.") || !grg.includes('# NOTE: graphicalMCP applies')) out += 'Simes within groups graphicalMCP description or NOTE. ';
      await q.evaluate(() => { G.test.type = 'simes-mixture'; afterChange(); });
      /* gMCP */
      const gm = await exportText('gmcp');
      if (!gm.includes('gMCP has no Simes within groups, Bonferroni between test, so there is no test call: use the graphicalMCP code for the test.')) out += 'gMCP description. ';
      if (!gm.includes('# No test call: gMCP 0.8-17 has no test for "Simes within groups, Bonferroni between"') || /gMCP\(graph, pvalues|gMCP\.extended\(/.test(gm)) out += `gMCP code: ${gm.slice(-500)}. `;
      /* SAP text */
      const sap = await exportText('sap');
      for (const w of ['with weighted Simes tests within groups of hypotheses, combined between groups by the Bonferroni inequality (Bretz et al., 2011, eq. 8; Lu, 2016)', 'The procedure assumes positively dependent test statistics within each group;', 'Each intersection hypothesis H_J will be tested with a Bonferroni mixture of weighted Simes tests (Bretz et al., 2011, section 3.3, eq. 8; Lu, 2016, section 2)', '(groups: primary; secondary); a hypothesis that belongs to no group forms a group of its own.', 'Lu K (2016). Graphical approaches using a Bonferroni mixture of weighted Simes tests.'])
        if (!sap.includes(w)) out += `SAP text lacks "${w.slice(0, 60)}". `;
      /* How to cite */
      await exportText('cite');
      const sent = await q.locator('#citeSentence').innerText();
      if (!sent.includes('(Bretz et al., 2009, 2011; Lu, 2016).')) out += `sentence for a paper: ${sent}. `;
      /* Power tab R code */
      await q.click('#tabbtn-power'); await q.waitForTimeout(100);
      const sr = q.locator('#det-simr'); if (!(await sr.evaluate(x => x.open))) { await sr.locator('summary').click(); await q.waitForTimeout(80); }
      const pr = await q.locator('#simRCode').innerText();
      if (!pr.includes('  test_groups = list(c(1, 2), c(3), c(4)),\n  test_types = c("simes", "simes", "bonferroni"),\n') || !pr.includes('# Simes within groups, Bonferroni between (Bretz et al. 2011, eq. 8; Lu 2016)') || pr.includes('# NOTE: graphicalMCP applies')) out += `Power tab R code: ${pr.slice(0, 900)}. `;
      /* a saved file and a share link */
      const rt = await q.evaluate(() => {
        const f = JSON.stringify(serializeGraph(G)), l = encodeShare(G);
        loadGraph(templateJSON('holm')); G.test = defaultTest(); loadFromText(f); const a = testType();
        loadGraph(templateJSON('holm')); G.test = defaultTest(); loadFromText('#' + l); const c2 = testType();
        setTab('test'); renderAll();
        return { a, c2, sel: document.getElementById('testType') ? document.getElementById('testType').value : '(closed)' };
      });
      if (rt.a !== 'simes-mixture' || rt.c2 !== 'simes-mixture') out += `reopened: ${JSON.stringify(rt)}. `;
      await q.waitForTimeout(100);
      const d3 = q.locator('#det-testtype'); if (!(await d3.evaluate(x => x.open))) { await d3.locator('summary').click(); await q.waitForTimeout(80); }
      if ((await q.locator('#testType').inputValue()) !== 'simes-mixture') out += 'the Test type menu after reopening. ';
      /* About */
      await q.evaluate(() => document.getElementById('aboutBtn').click()); await q.waitForTimeout(150);
      const ab = await q.locator('#modalBody').innerText();
      if (!ab.includes('Its Bonferroni mixture of Simes tests (eq. 8, p. 907) is the Simes within groups, Bonferroni between option here, and what graphicalMCP uses.') || !ab.includes('eqs. 2 and 3 (p. 4042), used by the Simes within groups, Bonferroni between option.')) out += 'About notes. ';
      await q.keyboard.press('Escape'); await q.waitForTimeout(150);
      /* an entangled graph: the Power tab's gMCP code names the test */
      await q.evaluate(() => { loadGraph(entangledTemplateJSON('maurerFig2')); G.test = { type: 'simes-mixture', upscale: false, corr: {} }; afterChange(); renderAll(); });
      await q.click('#tabbtn-power'); await q.waitForTimeout(100);
      const sr2 = q.locator('#det-simr'); if (!(await sr2.evaluate(x => x.open))) { await sr2.locator('summary').click(); await q.waitForTimeout(80); }
      const er = await q.locator('#simRCode').innerText();
      if (!er.includes('# The Power tab is using the Simes within groups, Bonferroni between closed test, so its numbers can be higher than these.\n')) out += `entangled Power tab R code: ${er.slice(-500)}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  await step('Simes within groups, Bonferroni between (1.7.0), the Power tab, Sample size, Compare and the warnings: a negative correlation warns only within a group, and the two-sided line says "in a group"; on the same simulated trials the Power tab rejects each hypothesis at least as often as Simes within groups and at most as often as weighted Simes, and names the test; a group change marks the run out of date; Sample size finds the engine\'s n and no more than Simes within groups needs; Compare tests and simulates both graphs with each graph\'s own groups', async () => {
    let out = '';
    const errs = [];
    const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 } });
    ctx.setDefaultTimeout(20000);
    try {
      const q = await ctx.newPage();
      q.on('pageerror', e => errs.push(e.message));
      await q.goto(FILE); await q.waitForTimeout(500);
      const setType = async t => {
        await q.evaluate(() => { if (mode === 'test') { const x = document.querySelector('[data-action="exit-test"]'); if (x) x.click(); } setTab('test'); renderAll(); }); await q.waitForTimeout(100);
        const d = q.locator('#det-testtype'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await q.waitForTimeout(80); }
        await q.selectOption('#testType', t); await q.waitForTimeout(120);
      };
      const warns = async () => { await q.evaluate(() => { setTab('test'); renderAll(); }); await q.waitForTimeout(100); return (await q.locator('#tab-test [data-warn="closed"]').allInnerTexts()).join(' | '); };
      await q.evaluate(() => { setPlain(false, true); KEPT = []; saveKept(); loadGraph(templateJSON('successiveI')); G.nodes.forEach((n, i) => { n.group = 'AABB'[i]; }); afterChange(); renderAll(); });
      await setType('simes-mixture');
      /* warnings, one-sided: a negative pair across the groups is not counted, one within a group is */
      await q.evaluate(() => { const id = G.nodes.map(n => n.id); SIM.useMatrix = true; SIM.rho = '0.3'; SIM.corr = {}; G.nodes.forEach((a, i) => G.nodes.forEach((b2, j) => { if (j > i) SIM.corr[pairKey(a.id, b2.id)] = '0.3'; })); SIM.corr[pairKey(id[0], id[2])] = '-0.3'; });
      let w = await warns();
      if (/Negative correlation/.test(w)) out += `a negative pair across groups warns: "${w}". `;
      await q.evaluate(() => { const id = G.nodes.map(n => n.id); SIM.corr[pairKey(id[0], id[2])] = '0.3'; SIM.corr[pairKey(id[0], id[1])] = '-0.3'; });
      w = await warns();
      if (!/H1 and H2, −0\.3 \(Power tab\)/.test(w) || !/needs non-negative correlations/.test(w)) out += `a negative pair within a group: "${w}". `;
      /* two-sided: groups of two give no line, a group of three gives the softer line with "in a group" */
      await q.evaluate(() => { SIM.useMatrix = false; SIM.rho = '-0.2'; G.sided = 'two'; afterChange(); });
      w = await warns(); if (/Negative correlation|correlation is/.test(w)) out += `two-sided, groups of two: "${w}". `;
      await q.evaluate(() => { G.nodes.forEach((n, i) => { n.group = 'AAAB'[i]; }); afterChange(); });
      w = await warns(); if (!/three or more hypotheses in a group, control under negative correlation is not proved/.test(w)) out += `two-sided, a group of three: "${w}". `;
      /* the Power tab: the same trials under the three Simes options */
      await q.evaluate(() => { G.sided = 'one'; G.nodes.forEach((n, i) => { n.group = 'AABB'[i]; SIM.power[n.id] = ['60', '60', '90', '90'][i]; }); SIM.rho = '0.3'; SIM.n = 20000; afterChange(); });
      const power = {};
      for (const t of ['simes-groups', 'simes-mixture', 'simes']) {
        await setType(t);
        await q.evaluate(() => setTab('power')); await q.waitForTimeout(80);
        await q.click('[data-action="sim-run"]'); await q.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 120000 }); await q.waitForTimeout(100);
        power[t] = await q.evaluate(() => ({ rej: SIM.result.tally.rej.slice(), any: SIM.result.tally.any, all: SIM.result.tally.all, text: document.getElementById('tab-power').innerText }));
      }
      const g = power['simes-groups'], x = power['simes-mixture'], sm = power.simes;
      if (!x.text.includes('Test: Simes within groups, Bonferroni between closed test.')) out += 'the Power tab does not name the test. ';
      for (let i = 0; i < 4; i++) if (!(g.rej[i] <= x.rej[i] && x.rej[i] <= sm.rej[i])) out += `H${i + 1}: ${g.rej[i]}, ${x.rej[i]}, ${sm.rej[i]} trials. `;
      if (!(g.any <= x.any && x.any <= sm.any && g.all <= x.all && x.all <= sm.all)) out += `at least one or all out of order: ${JSON.stringify([g.any, x.any, sm.any, g.all, x.all, sm.all])}. `;
      if (!x.rej.some((v, i) => v > g.rej[i])) out += 'the new test never rejects more than Simes within groups here. ';
      await setType('simes-mixture');
      await q.evaluate(() => setTab('power')); await q.click('[data-action="sim-run"]'); await q.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 120000 });
      if ((await q.evaluate(() => SIM.result.tally.rej.join())) !== x.rej.join()) out += 'a second run gives other numbers. ';
      await q.evaluate(() => { G.nodes[1].group = 'B'; afterChange(); renderAll(); setTab('power'); }); await q.waitForTimeout(100);
      if (!(await q.locator('#tab-power .stale').count())) out += 'a group change does not mark the Power tab run out of date. ';
      await q.evaluate(() => { G.nodes[1].group = 'A'; afterChange(); renderAll(); });
      /* Sample size */
      await q.evaluate(() => { SIM.n = 5000; G.nodes.forEach((n, i) => { SS.d[n.id] = ['0.3', '0.25', '0.2', '0.15'][i]; SS.share[n.id] = '100'; }); SS.ratio = '1'; SS.target = '80'; setTab('power'); renderAll(); });
      const ds = q.locator('#det-ss'); if (!(await ds.evaluate(x2 => x2.open))) { await ds.locator('summary').click(); await q.waitForTimeout(80); }
      await q.click('[data-action="ss-run"]'); await q.waitForFunction(() => !SS.run, null, { timeout: 180000 }); await q.waitForTimeout(100);
      const ss = await q.evaluate(() => {
        const R = SS.result; if (!R) return { err: SS.error };
        const L = simCorrCheck().L, fg = floatGraph(G), m = G.nodes.length, cx = testCtx();
        const tester = t => { const cr = closedTestCritical(fg, G.alpha, t, cx); return (p, o) => closedTestFast(m, cr.crit, p, G.alpha, t, cx, o); };
        const run = t => sampleSizeRun({ fg, alpha: G.alpha, L, tester: tester(t), d: [0.3, 0.25, 0.2, 0.15], f: [0.5, 0.5, 0.5, 0.5], success: null, target: 0.8, nSim: 5000 });
        const e = run('simes-mixture'), eg = run('simes-groups');
        return { n: R.r.n, power: R.r.power, e: e.n, ep: e.power, eg: eg.n, facts: document.querySelector('#det-ss').innerText };
      });
      if (ss.err || ss.n !== ss.e || ss.power !== ss.ep) out += `Sample size ${JSON.stringify(ss).slice(0, 300)}. `;
      else {
        if (!(ss.n <= ss.eg)) out += `Sample size: ${ss.n} with the new test, ${ss.eg} with Simes within groups. `;
        if (!ss.facts.includes('Test: Simes within groups, Bonferroni between closed test.')) out += 'Sample size does not name the test. ';
      }
      /* Compare: B is the same graph kept with groups {H1, H3} and {H2, H4}; A has {H1, H2} and {H3, H4} */
      await q.evaluate(() => { SIM.n = 2000; G.alpha = 0.015; G.nodes.forEach((n, i) => { n.group = 'ABAB'[i]; n.p = ['0.012', '0.010', '0.001', '0.001'][i]; }); afterChange(); setTab('compare'); renderAll(); });
      await q.waitForTimeout(100);
      await q.fill('#cmpKeepName', 'Groups across'); await q.click('[data-action="cmp-keep"]'); await q.waitForTimeout(150);
      await q.evaluate(() => { G.nodes.forEach((n, i) => { n.group = 'AABB'[i]; }); afterChange(); setTab('compare'); renderAll(); });
      await q.waitForTimeout(100);
      await q.selectOption('#cmpWith', 'kept:0'); await q.waitForTimeout(200);
      const dt = q.locator('#det-cmp-test'); if (!(await dt.evaluate(x2 => x2.open))) { await dt.locator('summary').click(); await q.waitForTimeout(80); }
      await q.click('[data-action="cmp-test"]'); await q.waitForFunction(() => CMP.test && !CMP.running, null, { timeout: 20000 }); await q.waitForTimeout(100);
      const ct = await q.locator('#det-cmp-test').innerText();
      if (!/A rejects 4, B rejects 0\./.test(ct) || !ct.includes('with the Simes within groups, Bonferroni between test')) out += `Compare, Test both: ${ct.slice(0, 400)}. `;
      const dp = q.locator('#det-cmp-power'); if (!(await dp.evaluate(x2 => x2.open))) { await dp.locator('summary').click(); await q.waitForTimeout(80); }
      await q.click('[data-action="cmp-power"]'); await q.waitForFunction(() => CMP.power && !CMP.running, null, { timeout: 60000 }); await q.waitForTimeout(100);
      const cpw = await q.locator('#det-cmp-power').innerText();
      if (!cpw.includes('Simes within groups, Bonferroni between closed test')) out += `Compare, power: ${cpw.slice(0, 400)}. `;
    } finally { await ctx.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });

  /* 1.7.1: the Test type menu on a phone. In 1.7.0 the menu had max-width:none, so it was as wide as its longest name,
     "Simes within groups, Bonferroni between", and ran past its box on a phone held upright (20 px in WebKit at iPhone 13
     size). Its label is a grid item of the section, so the label may shrink too (min-width:0). */
  await step('The Test type menu on a phone (1.7.1): at 390 x 664 (iPhone 13), 360 x 640 and 320 x 568 with touch, for each of the five test types, the menu stays inside its box and the Test tab, and nothing scrolls sideways; at 1400 x 900 and 1024 x 768 the menu is as wide as its names need, as in 1.7.0', async () => {
    let out = '';
    const look = async (p, at, phone) => {
      await p.evaluate(() => setTab('test')); await p.waitForTimeout(100);
      const d = p.locator('#det-testtype'); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p.waitForTimeout(100); }
      for (const v of await p.evaluate(() => [...document.querySelectorAll('#testType option')].map(o => o.value))) {
        await p.selectOption('#testType', v); await p.waitForTimeout(150);
        const d2 = p.locator('#det-testtype'); if (!(await d2.evaluate(x => x.open))) { await d2.locator('summary').click(); await p.waitForTimeout(100); }
        const r = await p.evaluate(() => {
          const s = document.getElementById('testType'), box = document.getElementById('det-testtype').getBoundingClientRect(), tab = document.getElementById('tab-test').getBoundingClientRect();
          const a = s.getBoundingClientRect(), w = a.width;
          const lab = s.closest('label'); s.style.maxWidth = 'none'; lab.style.minWidth = 'auto'; const natural = s.getBoundingClientRect().width; s.style.maxWidth = '100%'; lab.style.minWidth = '0';
          return { type: G.test.type, l: a.left, r: a.right, boxL: box.left, boxR: box.right, tabR: tab.right, w, natural, sideways: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        if (r.type !== v) out += `${at}: choosing ${v} gave ${r.type}. `;
        if (r.l < r.boxL - 0.5 || r.r > r.boxR + 0.5) out += `${at}, ${v}: the menu (${Math.round(r.l)} to ${Math.round(r.r)}) runs past its box (${Math.round(r.boxL)} to ${Math.round(r.boxR)}). `;
        if (r.r > r.tabR + 0.5) out += `${at}, ${v}: the menu runs past the Test tab. `;
        if (r.sideways) out += `${at}, ${v}: the page scrolls sideways. `;
        if (!phone && Math.abs(r.w - r.natural) > 0.5) out += `${at}, ${v}: the menu is ${Math.round(r.w)} px wide, not ${Math.round(r.natural)} px as its names need. `;
      }
    };
    const touch = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    for (const [at, opts, phone] of [['390 x 664 with touch', touch(390, 664), true], ['360 x 640 with touch', touch(360, 640), true], ['320 x 568 with touch', touch(320, 568), true],
      ['1400 x 900', { viewport: { width: 1400, height: 900 } }, false], ['1024 x 768', { viewport: { width: 1024, height: 768 } }, false]]) {
      const { c, p } = await page144(opts);
      try { await look(p, at, phone); } finally { await c.close(); }
    }
    if (out) return out;
  });

  /* 1.8.0: the self-test opens straight away. Up to 1.7.1 the checks ran before the dialog opened, so nothing showed for
     several seconds; on a phone the More menu stayed on screen, frozen, and a tap made meanwhile acted once the checks had
     finished (on the dialog's backdrop, it closed the results). A counter of animation frames shows that the browser drew at
     least one frame between the click and the start of the checks. */
  await step('The self-test opens straight away (1.8.0): from the footer button at 1400 x 900 and from the More menu at 390 x 664 with touch, the dialog shows "Running the checks" and a frame is drawn before the checks start; a backdrop click made while they run does not close the results (by its time stamp, or as it arrives within 600 ms of them); a second start while they run is ignored; the result line is a status region; a backdrop click a second later closes the dialog', async () => {
    let out = '';
    const touch = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
    for (const [at, opts, viaMenu] of [['1400 x 900, footer button', {}, false], ['390 x 664 with touch, More menu', touch, true]]) {
      const { c, p } = await page144(opts);
      try {
        await p.evaluate(() => {
          window.__frames = 0; (function f() { window.__frames++; requestAnimationFrame(f); })();
          window.__st = {}; window.__runs = 0;
          const snap = () => ({ frames: window.__frames, hidden: document.getElementById('modal').hidden, text: document.getElementById('modalBody').textContent, menuOpen: document.getElementById('moreMenu').open });
          for (const id of ['debugBtn', 'selftestBtn']) document.getElementById(id).addEventListener('click', () => { window.__st.click = snap(); }, true);
          const f = runAllSelfTests; window.runAllSelfTests = function () { window.__runs++; if (window.__runs === 1) { window.__st.start = snap(); showSelfTest(); } return f(); };
        });
        /* Playwright waits on the page after a click, and the checks keep it busy for several seconds */
        if (viaMenu) { await p.click('#moreMenu summary'); await p.click('#selftestBtn', { timeout: 60000 }); } else await p.click('#debugBtn', { timeout: 60000 });
        await new Promise(r => setTimeout(r, 400));
        await p.mouse.click(5, 5);
        await p.waitForFunction(() => /checks passed/.test(document.getElementById('modalBody').textContent), null, { timeout: 60000 }).catch(() => {});
        await p.waitForTimeout(300);
        const r = await p.evaluate(() => { const s = document.getElementById('selfTestStatus'); return { st: window.__st, runs: window.__runs, hidden: document.getElementById('modal').hidden, title: document.getElementById('modalTitle').textContent, status: s && s.textContent, role: s && s.getAttribute('role'), items: document.querySelectorAll('#selfTestList li').length }; });
        const { click, start } = r.st;
        if (!click || !start) out += `${at}: the click or the start of the checks was not seen. `;
        else {
          if (start.hidden || !/^Running the checks\./.test(start.text)) out += `${at}: when the checks started the dialog showed "${start.text.slice(0, 60)}" (hidden ${start.hidden}). `;
          if (!(start.frames > click.frames)) out += `${at}: no frame was drawn between the click and the start of the checks. `;
          if (start.menuOpen) out += `${at}: the More menu was still open when the checks started. `;
        }
        if (r.runs !== 1) out += `${at}: the checks ran ${r.runs} times; a second start while they ran should be ignored. `;
        if (r.hidden) out += `${at}: the backdrop click made while the checks ran closed the results. `;
        if (r.title !== 'Self-test' || !/^\d+ of \d+ checks passed\.$/.test(r.status || '') || r.role !== 'status' || r.items < 200) out += `${at}: the result reads "${r.status}" (role ${r.role}, ${r.items} items, title ${r.title}). `;
        /* 600 ms after the results a backdrop click closes the dialog again */
        await p.waitForTimeout(700); await p.mouse.click(5, 5); await p.waitForTimeout(150);
        if (!(await p.evaluate(() => document.getElementById('modal').hidden))) out += `${at}: a backdrop click after the results did not close the dialog. `;
      } finally { await c.close(); }
    }
    if (out) return out;
  });

  /* 1.8.0: "✓ Pass" on one line. Up to 1.7.1 each row was a flex row in which a long name squeezed the label, so it broke
     after the tick (176 of 202 rows at 1400 px, all at 390 px), and the names started at different places. Lines are
     counted from the label's text, since a flex item stretches to the row's height. */
  await step('Self-test rows (1.8.0): after the self-test, at 1400, 768, 390 and 320 px wide, no "✓ Pass" label breaks over two lines and every name starts at the same place; a "✕ Fail" row lines up with them too', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      await p.click('#debugBtn', { timeout: 60000 });
      await p.waitForFunction(() => /checks passed/.test(document.getElementById('modalBody').textContent), null, { timeout: 60000 });
      /* a Fail row, as the page writes one, so that its label is tested too */
      await p.evaluate(() => document.querySelector('.check-list').insertAdjacentHTML('beforeend', '<li id="fakeFail"><span class="fail">✕ Fail</span><span>A made-up failing check with a long name, to see that the label stays on one line beside it<br><span class="small muted">detail</span></span></li>'));
      for (const w of [1400, 768, 390, 320]) {
        await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(200);
        const r = await p.evaluate(() => {
          const lines = s => { const rg = document.createRange(); rg.selectNodeContents(s); return new Set([...rg.getClientRects()].map(x => Math.round(x.top))).size; };
          const lis = [...document.querySelectorAll('.check-list li')];
          const xs = lis.map(li => li.children[1].getBoundingClientRect().left);
          return { n: lis.length, wrapped: lis.filter(li => lines(li.firstElementChild) > 1).map(li => li.children[1].textContent.slice(0, 40)), minX: Math.min(...xs), maxX: Math.max(...xs), failX: document.querySelector('#fakeFail').children[1].getBoundingClientRect().left, sideways: document.getElementById('modalBody').scrollWidth > document.getElementById('modalBody').clientWidth + 1 };
        });
        if (r.n < 200) out += `${w} px: only ${r.n} rows. `;
        if (r.wrapped.length) out += `${w} px: ${r.wrapped.length} labels break over two lines, such as beside "${r.wrapped[0]}". `;
        if (r.maxX - r.minX > 1) out += `${w} px: the names start between ${Math.round(r.minX)} and ${Math.round(r.maxX)} px (the Fail row at ${Math.round(r.failX)}). `;
        if (r.sideways) out += `${w} px: the dialog scrolls sideways. `;
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.0: messages for weight boxes (Niamh's recording of 11 December: "ghh" typed as H1's weight became a variable at
     1/2 with no word, and the graph showed as valid). Up to 1.7.1 an empty weight box was read as 0 (an empty arrow weight
     deleted the arrow), and a value the page could not read only turned the box red. */
  await step('Weight boxes say what is wrong (1.8.0): an empty box is refused with "A value is required" and a value the page cannot read with "Could not read this", in the Graph tab, on the drawing, for an arrow, in the Matrix tab and for a variable, with the stored value kept; a word such as "ghh" becomes a variable with an amber line under the box and a warning under the drawing, a Greek name does not; α says why on the drawing, until a good value is typed; the clinician view says share and fraction', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = f => p.evaluate(f);
      const noteOf = sel => p.evaluate(s => { const i = document.querySelector(s); if (!i) return { note: 'no box' }; const id = (i.getAttribute('aria-describedby') || '').split(' ').filter(x => /^boxnote-/.test(x)).pop(); const d = id && document.getElementById(id); return { note: d ? d.textContent : null, cls: d ? d.className : '', inv: i.getAttribute('aria-invalid') === 'true', bad: i.classList.contains('bad') }; }, sel);
      const status = () => ev(() => document.getElementById('statusBar').innerText.replace(/\s+/g, ' '));
      const typeIn = async (sel, v) => { await p.fill(sel, v); await p.press(sel, 'Tab'); await p.waitForTimeout(300); };
      await p.locator('[data-node]').first().click(); await p.waitForTimeout(150);
      const w0 = await ev(() => Q.exact(G.nodes[0].w));
      /* Graph tab: empty, unreadable, a word, a Greek name, a number */
      await typeIn('#node-w', '');
      let r = await noteOf('#node-w');
      if (r.note !== 'A value is required. Type 0 for none.' || !r.inv || !r.bad || !/err/.test(r.cls)) out += `Graph tab, empty: ${JSON.stringify(r)}. `;
      if ((await ev(() => Q.exact(G.nodes[0].w))) !== w0) out += 'Graph tab, empty: the weight changed. ';
      await typeIn('#node-w', '1//2');
      r = await noteOf('#node-w');
      if (r.note !== 'Could not read this. Type a decimal or a fraction, such as 0.25 or 1/3.' || !r.inv) out += `Graph tab, unreadable: ${JSON.stringify(r)}. `;
      await typeIn('#node-w', 'ghh');
      r = await noteOf('#node-w');
      const word = '\u201cghh\u201d is not a number, so it is read as a variable, now 1/2. Change its value under Variables in the Graph tab, or type a number in its place.';
      if (r.note !== word || r.inv || r.bad || !/warn/.test(r.cls)) out += `Graph tab, word: ${JSON.stringify(r)}. `;
      if ((await ev(() => G.nodes[0].wexpr + ' ' + Q.exact(G.nodes[0].w))) !== 'ghh 1/2') out += 'Graph tab, word: not stored as the variable ghh at 1/2. ';
      if (!(await status()).includes('Warning: ' + word)) out += `Graph tab, word: the drawing says "${(await status()).slice(0, 120)}". `;
      /* the variable's own box: empty */
      await ev(() => setSel(null)); await p.waitForTimeout(150);
      if (await p.locator('#var-ghh').count()) {
        if (!(await ev(() => (document.getElementById('det-vars') || {}).open))) { await p.click('#det-vars > summary'); await p.waitForTimeout(100); }
        await typeIn('#var-ghh', '');
        r = await noteOf('#var-ghh');
        if (r.note !== 'A value is required, such as 1/2.' || !r.inv) out += `Variable, empty: ${JSON.stringify(r)}. `;
      } else out += 'No box for the variable ghh. ';
      await p.locator('[data-node]').first().click(); await p.waitForTimeout(150);
      await typeIn('#node-w', 'gamma');
      r = await noteOf('#node-w');
      if (r.note || /\u201cgamma\u201d/.test(await status())) out += `Graph tab, Greek name: a line was shown (${r.note}). `;
      await typeIn('#node-w', '1/2');
      if (!/^\u2713 Valid graph\./.test(await status())) out += `Graph tab, back to 1/2: the drawing says "${(await status()).slice(0, 80)}". `;
      /* the drawing's editor */
      const nb = await p.locator('[data-node]').first().boundingBox();
      await p.mouse.dblclick(nb.x + nb.width / 2, nb.y + nb.height / 2 + 14); await p.waitForTimeout(150);
      await p.fill('#inlineEdit', ''); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      r = await ev(() => ({ open: !document.getElementById('inlineEdit').hidden, note: (n => n && !n.hidden ? n.textContent : null)(document.getElementById('inlineNote')), inv: document.getElementById('inlineEdit').getAttribute('aria-invalid'), w: Q.exact(G.nodes[0].w) }));
      if (!r.open || r.note !== 'A value is required. Type 0 for none.' || r.inv !== 'true' || r.w !== '1/2') out += `Drawing, empty: ${JSON.stringify(r)}. `;
      await p.keyboard.press('Escape'); await p.waitForTimeout(120);
      if (!(await ev(() => (document.getElementById('inlineNote') || { hidden: true }).hidden))) out += 'Drawing: the line stayed after Esc. ';
      await p.mouse.dblclick(nb.x + nb.width / 2, nb.y + nb.height / 2 + 14); await p.waitForTimeout(150);
      await p.fill('#inlineEdit', 'ghh'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      if (!(await ev(() => document.getElementById('hintText').textContent)).includes('\u201cghh\u201d is not a number')) out += 'Drawing, word: the hint does not say so. ';
      await ev(() => { undo(); });
      await p.waitForTimeout(150);
      /* an arrow emptied keeps the arrow */
      const ne = await ev(() => G.edges.length);
      await ev(() => setSel({ type: 'edge', key: gKey(G.edges[0].from, G.edges[0].to) })); await p.waitForTimeout(100);
      await typeIn('#edge-g', '');
      r = await noteOf('#edge-g');
      if (r.note !== 'A value is required. Type 0 for none.' || !r.inv || (await ev(() => G.edges.length)) !== ne) out += `Arrow, empty: ${JSON.stringify(r)}, arrows ${await ev(() => G.edges.length)} of ${ne}. `;
      /* Matrix tab: the line under the table, the cell red */
      await ev(() => setSel(null)); await p.click('#tabbtn-matrix'); await p.waitForTimeout(150);
      const mw = await ev(() => 'mw-' + G.nodes[1].id);
      await typeIn('#' + mw, '');
      r = await noteOf('#' + mw);
      const under = await p.evaluate(id => { const i = document.getElementById(id), d = document.getElementById((i.getAttribute('aria-describedby') || '').split(' ').pop()); return !!d && d.previousElementSibling === i.closest('.mx-scroll'); }, mw);
      const red = await p.evaluate(id => { const n = document.querySelector('.box-note.err'); return !!n && getComputedStyle(document.getElementById(id)).borderTopColor === getComputedStyle(n).color; }, mw);
      if (r.note !== 'A value is required. Type 0 for none.' || !r.inv || !under || !red) out += `Matrix tab, empty: ${JSON.stringify(r)}, under the table ${under}, red ${red}. `;
      /* α */
      const a0 = await ev(() => G.alpha);
      await typeIn('#alphaInput', '');
      r = await ev(() => ({ bad: document.getElementById('alphaInput').classList.contains('bad'), inv: document.getElementById('alphaInput').getAttribute('aria-invalid'), hint: document.getElementById('hintText').textContent, alpha: G.alpha }));
      if (!r.bad || r.inv !== 'true' || r.hint !== '\u03b1 must be a number between 0 and 1, such as 0.025.' || r.alpha !== a0) out += `α, empty: ${JSON.stringify(r)}. `;
      await typeIn('#alphaInput', '0.025');
      if ((await ev(() => document.getElementById('hintText').textContent)).includes('must be a number')) out += 'α: the message stayed after a good value. ';
      /* the clinician view's words */
      await p.click('#tabbtn-graph'); await p.check('#plainToggle'); await p.waitForTimeout(150);
      await p.locator('[data-node]').first().click(); await p.waitForTimeout(150);
      await typeIn('#node-w', '');
      r = await noteOf('#node-w');
      if (r.note !== 'A share is required. Type 0 for none.') out += `Clinician view, empty share: "${r.note}". `;
      await ev(() => setSel({ type: 'edge', key: gKey(G.edges[0].from, G.edges[0].to) })); await p.waitForTimeout(100);
      await typeIn('#edge-g', '');
      r = await noteOf('#edge-g');
      if (r.note !== 'A fraction is required. Type 0 for none.') out += `Clinician view, empty fraction: "${r.note}". `;
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.0: Niamh's email, for anyone who wants to contact her (her choice of address, 18 December): the last line of the
     Help dialog, in both views and on a touch screen, and the last line of the quick start. The Help link fills in the
     subject with the version; the quick start's does not, so it needs no change at each release. */
  await step('Email in Help and the quick start (1.8.0): the last line of the Help dialog, with Plain language off and on and at 390 x 664 with touch, reads "Questions, or a fault to report? Email Niamh Fitzgerald at niamhfitzgerald@btinternet.com." and links to it with the subject "Multiplicity Graph Sketchpad" and the version, in the same tab; the last line of docs/quick-start.md says the same, with the subject "Multiplicity Graph Sketchpad"', async () => {
    let out = '';
    const line = 'Questions, or a fault to report? Email Niamh Fitzgerald at niamhfitzgerald@btinternet.com.';
    for (const [at, opts, plainOn] of [['1400 x 900', {}, false], ['1400 x 900, Plain language', {}, true], ['390 x 664 with touch', { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }, false]]) {
      const { c, p } = await page144(opts);
      try {
        if (plainOn) await p.evaluate(() => setPlain(true));
        await p.evaluate(() => document.getElementById('helpBtn').click()); await p.waitForTimeout(150);
        const r = await p.evaluate(() => { const ps = [...document.querySelectorAll('#modalBody > p')], last = ps[ps.length - 1], a = last && last.querySelector('a'); return { title: document.getElementById('modalTitle').textContent, text: last ? last.textContent.replace(/\s+/g, ' ').trim() : '', id: last && last.id, href: a && a.getAttribute('href'), target: a && a.getAttribute('target'), linkText: a && a.textContent, v: APP_VERSION }; });
        if (r.title !== 'Help and shortcuts' || r.id !== 'helpContact') out += `${at}: the last line of Help is not the contact line (${r.title}, ${r.id}). `;
        if (r.text !== line) out += `${at}: it reads "${r.text}". `;
        if (r.href !== 'mailto:niamhfitzgerald@btinternet.com?subject=' + encodeURIComponent('Multiplicity Graph Sketchpad ' + r.v) || r.linkText !== 'niamhfitzgerald@btinternet.com' || r.target) out += `${at}: the link is ${r.href} ("${r.linkText}", target ${r.target}). `;
      } finally { await c.close(); }
    }
    const fsm = require('fs'), qp = path.join(path.dirname(FILE.replace('file://', '')), 'docs', 'quick-start.md');
    const lastLine = fsm.readFileSync(qp, 'utf8').trim().split('\n').pop();
    if (lastLine !== 'Questions, or a fault to report? Email Niamh Fitzgerald at [niamhfitzgerald@btinternet.com](mailto:niamhfitzgerald@btinternet.com?subject=Multiplicity%20Graph%20Sketchpad).') out += `The quick start ends "${lastLine}". `;
    if (out) return out;
  });

  /* 1.8.0: keep circles round (Niamh's choice, 18 December). Ovals stay the standard: a long label widens its circle. With
     the tick, a label wraps onto up to three lines inside, and every circle has the radius the largest needs. Part 1 of
     step 5: the tick and the drawing (the pictures, TikZ and beamer follow). */
  await step('Keep circles round (1.8.0), the tick and the drawing: with it off, long labels make ovals, and the drawing is the same before and after the tick is used; with it on and short labels the drawing does not change; with long labels every circle has one radius, labels wrap (after a hyphen too), every label line lies inside its circle, and a rejected label is struck through line by line; the tick is saved with the graph (file, link, Undo), cleared by a template, hidden with boxes, and shown in the clinician view', async () => {
    let out = '';
    const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'H4'];
    const setLabels = (p, L) => p.evaluate(L => { G.nodes.forEach((n, i) => { n.label = L[i]; }); afterChange(); }, L);
    /* the drawing itself (#world); a refit moves the view and the grid, which are outside it */
    const svgNow = p => p.evaluate(() => document.getElementById('world').innerHTML);
    const { c, p } = await page144({});
    try {
      if (await p.locator('#roundToggle').count() !== 1) out += 'No "Keep circles round" tick in the Graph tab. ';
      const short = await svgNow(p);
      await setLabels(p, LONG); await p.waitForTimeout(100);
      const offLong = await svgNow(p);
      const ovals = await p.evaluate(() => G.nodes.map(n => { const k = nodeLook(n, G); return [k.rx, k.ry]; }));
      if (!(ovals[0][0] > 36 && ovals[0][1] === 36)) out += `Tick off: "Overall survival" is not an oval (${ovals[0]}). `;
      /* on, with short labels: nothing changes */
      await setLabels(p, ['H1', 'H2', 'H3', 'H4']); await p.waitForTimeout(100);
      await p.check('#roundToggle'); await p.waitForTimeout(300);
      if (!(await p.evaluate(() => G.round === true))) out += 'The tick did not set the graph\'s round. ';
      if (await svgNow(p) !== short) out += 'Tick on, short labels: the drawing changed. ';
      /* on, with long labels */
      await setLabels(p, LONG); await p.waitForTimeout(200);
      const r = await p.evaluate(() => {
        const res = { radii: [], lines: [], outside: [] };
        for (const n of G.nodes) {
          const k = nodeLook(n, G); res.radii.push(+k.rx.toFixed(3), +k.ry.toFixed(3)); res.lines.push(k.lines);
          const g = document.querySelector(`[data-node="${n.id}"]`), body = g.querySelector('.node-body');
          const R = +body.getAttribute('rx');
          const parts = [...g.querySelectorAll('.nlabel tspan')].filter(t => !t.getAttribute('font-size'));
          const boxes = parts.length ? parts.map(t => t.getBBox()) : [g.querySelector('.nlabel').getBBox()];
          for (const bb of boxes) for (const [x, y] of [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]]) if (Math.hypot(x, y) > R - 2) res.outside.push(`${n.label}: (${x.toFixed(1)}, ${y.toFixed(1)}) beyond ${R.toFixed(1)}`);
          if (+body.getAttribute('ry') !== R) res.outside.push(`${n.label}: not round`);
        }
        return res;
      });
      if (new Set(r.radii).size !== 1 || !(r.radii[0] > 36)) out += `Tick on: the radii are ${[...new Set(r.radii)]}. `;
      if (JSON.stringify(r.lines) !== JSON.stringify([['Overall', 'survival'], ['Progression-', 'free survival'], ['Quality', 'of life'], ['H4']])) out += `Tick on: the lines are ${JSON.stringify(r.lines)}. `;
      if (r.outside.length) out += `Tick on: ${r.outside.slice(0, 3).join('; ')}. `;
      /* struck through line by line in Test mode */
      await p.click('#modeTest'); await p.waitForTimeout(200);
      await p.evaluate(() => { for (const x of document.querySelectorAll('#tab-test button')) if (/^Run test$/.test(x.textContent.trim())) { x.click(); break; } });
      await p.waitForFunction(() => T && T.done, null, { timeout: 30000 }).catch(() => {});
      const strikes = await p.evaluate(() => G.nodes.map(n => document.querySelectorAll(`[data-node="${n.id}"] .strike`).length));
      if (JSON.stringify(strikes) !== '[2,2,2,0]') out += `Test mode: the strike lines per hypothesis are ${strikes}. `;
      await p.click('#modeDesign'); await p.waitForTimeout(150);
      await p.click('#tabbtn-graph'); await p.evaluate(() => setSel(null)); await p.waitForTimeout(150);
      /* saved with the graph: file, link, Undo */
      const saved = await p.evaluate(() => { const j = JSON.stringify(serializeGraph(G)); const fromFile = deserializeGraph(JSON.parse(j), true).G.round; const tok = encodeShare(G); const fromLink = deserializeGraph(decodeShare(tok), true).G.round; return { inFile: /"round":true/.test(j), fromFile, fromLink }; });
      if (!saved.inFile || saved.fromFile !== true || saved.fromLink !== true) out += `Saving: ${JSON.stringify(saved)}. `;
      await p.uncheck('#roundToggle'); await p.waitForTimeout(250);
      if (await svgNow(p) !== offLong) out += 'Tick off again: the drawing is not as before the tick was used. ';
      await p.evaluate(() => undo()); await p.waitForTimeout(250);
      if (!(await p.evaluate(() => G.round === true && document.getElementById('roundToggle').checked))) out += 'Undo did not bring the tick back. ';
      /* hidden with boxes; boxes are drawn as boxes */
      await p.evaluate(() => setSel(null)); await p.waitForTimeout(100);
      await p.click('#tab-graph [data-action="shape"][data-shape="box"]'); await p.waitForTimeout(250);
      if (await p.locator('#roundToggle').count()) out += 'With boxes the tick is still shown. ';
      if (await p.evaluate(() => nodeLook(G.nodes[0], G).shape !== 'box')) out += 'With boxes and the tick set, the hypotheses are not boxes. ';
      await p.click('#tab-graph [data-action="shape"][data-shape="circle"]'); await p.waitForTimeout(250);
      /* the clinician view has the tick too */
      await p.check('#plainToggle'); await p.waitForTimeout(150);
      if (await p.locator('#roundToggle').count() !== 1) out += 'The clinician view has no tick. ';
      await p.uncheck('#plainToggle'); await p.waitForTimeout(150);
      /* a template clears it */
      await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(250);
      if (await p.evaluate(() => !!G.round)) out += 'A template kept the tick. ';
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.0, step 5 part 2: the pictures with "Keep circles round". Every picture is SVG first (the PNG is drawn from it): the
     picture, the steps side by side and an entangled graph's components side by side. */
  await step('Keep circles round (1.8.0), the pictures: with the tick on, the SVG picture in Design and Test mode (grey and green), the steps picture and an entangled graph side by side have round circles of one radius, every label line inside its circle, and a line through each line of a rejected label; the PNG is made; with the tick off again the picture is as before the tick was used', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'H4', 'Time to hospital'];
      await p.evaluate(L => { G.nodes.forEach((n, i) => { n.label = L[i]; }); afterChange(); }, LONG);
      const before = await p.evaluate(() => { const { vm, layout } = currentPicture(); return exportSVG(vm, layout, fmt, {}); });
      await p.check('#roundToggle'); await p.waitForTimeout(300);
      const svgs = {};
      svgs.design = await p.evaluate(() => { const { vm, layout } = currentPicture(); return exportSVG(vm, layout, fmt, {}); });
      await p.click('#modeTest'); await p.waitForTimeout(200);
      await p.evaluate(() => { for (const x of document.querySelectorAll('#tab-test button')) if (/^Run test$/.test(x.textContent.trim())) { x.click(); break; } });
      await p.waitForFunction(() => T && T.done, null, { timeout: 30000 }).catch(() => {});
      svgs.grey = await p.evaluate(() => { const { vm, layout } = currentPicture(); return exportSVG(vm, layout, fmt, {}); });
      svgs.green = await p.evaluate(() => { const g0 = greenRejected; greenRejected = true; try { const { vm, layout } = currentPicture(); return exportSVG(vm, layout, fmt, {}); } finally { greenRejected = g0; } });
      svgs.steps = await p.evaluate(() => exportSVGPanels(stepPanels(), fmt, { wrap: true }));
      const png = await p.evaluate(async svg => { try { const u = await svgToPng(svg); return typeof u === 'string' ? u.slice(0, 22) : !!u; } catch (e) { return 'error ' + e.message; } }, svgs.steps);
      if (!(png === true || /^(data:image\/png|blob:)/.test(String(png)))) out += `The PNG was not made: ${png}. `;
      await p.click('#modeDesign'); await p.waitForTimeout(150);
      await p.click('#tabbtn-graph'); await p.evaluate(() => setSel(null)); await p.waitForTimeout(100);
      await p.uncheck('#roundToggle'); await p.waitForTimeout(250);
      if ((await p.evaluate(() => { const { vm, layout } = currentPicture(); return exportSVG(vm, layout, fmt, {}); })) !== before) out += 'Tick off again: the picture is not as before the tick was used. ';
      await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(200);
      await p.evaluate(L => { G.nodes.forEach((n, i) => { n.label = L[i % L.length]; }); G.round = true; afterChange(); }, LONG);
      svgs.sbs = await p.evaluate(() => exportSVGPanels(currentPanels(), fmt, {}));
      /* each picture on a page of its own, measured there */
      const want = { design: [4, 3, 0], grey: [4, 3, 6], green: [4, 3, 0], steps: [16, 12, 12], sbs: [10, 8, 0] };
      for (const [k, svg] of Object.entries(svgs)) {
        const q = await c.newPage();
        await q.setContent(`<!DOCTYPE html><body style="margin:0">${svg}</body>`);
        const r = await q.evaluate(() => {
          const els = [...document.querySelectorAll('ellipse')].map(e => ({ cx: +e.getAttribute('cx'), cy: +e.getAttribute('cy'), rx: +e.getAttribute('rx'), ry: +e.getAttribute('ry') }));
          const res = { circles: els.length, notRound: els.filter(e => e.rx !== e.ry).length, radii: [...new Set(els.map(e => e.rx))], multi: 0, outside: [], strikes: 0 };
          for (const t of document.querySelectorAll('text')) {
            const ts = [...t.querySelectorAll('tspan')].filter(x => x.getAttribute('y'));
            if (ts.length < 2) continue;
            res.multi++;
            const x = +ts[0].getAttribute('x'), y = +ts[0].getAttribute('y');
            const e = els.filter(z => Math.abs(z.cx - x) < 0.2).sort((a, b) => Math.abs(a.cy - y) - Math.abs(b.cy - y))[0];
            if (!e) { res.outside.push('no circle for ' + t.textContent); continue; }
            for (const s of ts) { const bb = s.getBBox(); for (const [px, py] of [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]]) if (Math.hypot(px - e.cx, py - e.cy) > e.rx - 1) res.outside.push(s.textContent); }
            /* lines through it: horizontal lines 5 px above a line's baseline, in the same panel (panels share coordinates) */
            res.strikes += [...t.parentNode.querySelectorAll(':scope > line')].filter(l => ts.some(s => Math.abs(+l.getAttribute('y1') - (+s.getAttribute('y') - 5)) < 0.06 && Math.abs((+l.getAttribute('x1') + +l.getAttribute('x2')) / 2 - x) < 0.2)).length;
          }
          return res;
        });
        await q.close();
        const [nc, nm, ns] = want[k];
        if (r.circles !== nc || r.notRound || r.radii.length !== 1 || !(r.radii[0] > 36)) out += `${k}: ${r.circles} circles, ${r.notRound} not round, radii ${r.radii}. `;
        if (r.multi !== nm) out += `${k}: ${r.multi} labels on more than one line (expected ${nm}). `;
        if (r.outside.length) out += `${k}: outside the circle: ${[...new Set(r.outside)].slice(0, 3).join(', ')}. `;
        if (r.strikes !== ns) out += `${k}: ${r.strikes} lines through label lines (expected ${ns}). `;
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  await step('Keep circles round (1.8.0), TikZ and beamer: with the tick on and short labels the TikZ picture, the steps picture and the beamer frames are as with it off; with long labels every hypothesis in them is a circle of the size LaTeX measures for the widest label (\\mgsRd), labels break where the drawing breaks them, a description hangs below its circle, and in the beamer frames no arrow weight sits on a circle or its level caption; with the tick off again all three are as before; where pdflatex is installed (not on the GitHub runner) they compile without errors or overfull boxes', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const tex = () => p.evaluate(() => { const { vm, layout } = currentPicture(); return { tikz: exportTikZ(vm, layout, {}), steps: exportTikZPanels(stepPanels(), { captions: true }).text, beamer: exportBeamer(stepFrames(false), 'T') }; });
      const same = (a, b2, what) => { for (const k of ['tikz', 'steps', 'beamer']) if (a[k] !== b2[k]) out += `${what}: the ${k} code changed. `; };
      /* short labels: the tick changes nothing in LaTeX */
      const shortOff = await tex();
      await p.check('#roundToggle'); await p.waitForTimeout(250);
      same(shortOff, await tex(), 'Tick on, short labels');
      await p.uncheck('#roundToggle'); await p.waitForTimeout(250);
      /* long labels, with a description on the first hypothesis */
      const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'H4', 'Time to hospital'];
      await p.evaluate(L => { G.nodes.forEach((n, i) => { n.label = L[i % L.length]; }); G.showDesc = true; G.nodes[0].desc = 'Primary endpoint, all patients'; afterChange(); }, LONG);
      const off = await tex();
      await p.check('#roundToggle'); await p.waitForTimeout(250);
      const on = await tex();
      const n = await p.evaluate(() => G.nodes.length);
      for (const k of ['tikz', 'steps', 'beamer']) {
        const t = on[k];
        const defs = (t.match(/\\def\\mgsRd\{[0-9.]+\}/g) || []).length, meas = (t.match(/\\pgfinterruptpicture\\setbox0=/g) || []).length;
        const hyp = t.split('\n').filter(l => /^\s*\\node\[hyp[^\]]*\] \(n\d+\)/.test(l));
        const sized = hyp.filter(l => l.includes('minimum size=\\mgsRd pt')).length;
        const pics = (t.match(/\\begin\{tikzpicture\}|\\begin\{scope\}/g) || []).length;
        if (!defs || meas !== defs * n) out += `${k}: ${defs} sizes and ${meas} label measures for ${n} hypotheses. `;
        if (!hyp.length || sized !== hyp.length) out += `${k}: ${sized} of ${hyp.length} hypotheses take the measured size. `;
        if (!/\{Overall\\\\ survival\\\\ /.test(t) || !/\{Progression-\\\\ free survival\\\\ /.test(t)) out += `${k}: a long label does not break as in the drawing. `;
        if (!/\(n1d\) at \(n1\.south\)/.test(t)) out += `${k}: the description does not hang below its circle. `;
        if (!pics) out += `${k}: no picture. `;
      }
      /* the beamer frames: no arrow weight on a circle or on the level caption under it, with the frame's circles */
      const bad = await p.evaluate(() => { const fr = stepFrames(false), kR = typeof beamerRoundScale === 'function' ? beamerRoundScale(fr.map(f => f.vm)) : undefined; return fr.flatMap((f, k) => {
        const c2 = beamerCaptioned(f.vm, kR), res = [];
        const obs = c2.vm.nodes.map(m => { const below = (m.capH || 0) + (m.descH || 0); return { id: m.id, x: m.x, y: m.y + below / 2, rx: m.rx, ry: m.ry + below / 2 }; });
        for (const e of c2.layout) {
          const r = e.label && e.label.r; if (!r) continue;
          const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y + r.h / 2]];
          for (const o of obs) if (pts.some(([x, y]) => ((x - o.x) / o.rx) ** 2 + ((y - o.y) / o.ry) ** 2 < 1)) res.push(`frame ${k + 1}, ${e.from} to ${e.to} on ${o.id}`);
        }
        return res;
      }); });
      if (bad.length) out += `Beamer: ${bad.length} arrow weights on a circle or caption: ${bad.slice(0, 3).join('; ')}. `;
      /* tick off again: as before */
      await p.uncheck('#roundToggle'); await p.waitForTimeout(250);
      same(off, await tex(), 'Tick off again');
      /* compile where pdflatex is installed (not on the GitHub runner) */
      const cp = require('child_process'), fsm = require('fs'), os = require('os');
      let have = true; try { cp.execSync('pdflatex --version', { stdio: 'ignore' }); } catch (e) { have = false; }
      if (have) {
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-round-'));
        const lib = '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, positioning, fit}';
        const docs = {
          tikz: ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', lib, '\\begin{document}', on.tikz, '\\end{document}'],
          steps: ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', lib, '\\begin{document}', on.steps, '\\end{document}'],
          beamer: ['\\documentclass{beamer}', '\\usepackage{tikz}', lib, '\\begin{document}', on.beamer, '\\end{document}'],
          beamer169: ['\\documentclass[aspectratio=169]{beamer}', '\\usepackage{tikz}', lib, '\\begin{document}', on.beamer, '\\end{document}']
        };
        for (const [k, lines] of Object.entries(docs)) {
          fsm.writeFileSync(path.join(dir, k + '.tex'), lines.join('\n'));
          let ok = true;
          try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${k}.tex`, { cwd: dir, stdio: 'ignore', timeout: 60000 }); } catch (e) { ok = false; }
          const log = fsm.existsSync(path.join(dir, k + '.log')) ? fsm.readFileSync(path.join(dir, k + '.log'), 'utf8') : '';
          if (!ok) out += `${k} does not compile: ${(log.match(/^!.*$/m) || ['no log'])[0]}. `;
          const over = (log.match(/^Overfull .*$/gm) || []);
          if (over.length) out += `${k}: ${over.length} overfull boxes (${over[0]}). `;
        }
        fsm.rmSync(dir, { recursive: true, force: true });
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  await step('Three small points (1.8.0): the user guide\'s Sample size and beamer lines name every closed test; with Simes within groups the SAP text assumes positive dependence within each group, and the Graph tab\'s plain-language text (Plain language ticked) checks only a combination in one group with a Simes test and asks for no negative relation within each group; weighted Simes keeps its sentences; How to cite adds Lu (2016) for Simes within groups, Bonferroni between, with its reference, and not for the other tests', async () => {
    let out = '';
    const fsm = require('fs');
    const guide = fsm.readFileSync(path.join(__dirname, '..', 'docs', 'user-guide.md'), 'utf8');
    for (const w of ['With a closed test (any Test type except Bonferroni), it works for up to 10 hypotheses.', 'With a closed test (any Test type except Bonferroni), press Run test in the Test tab first']) if (!guide.includes(w)) out += `The user guide lacks "${w.slice(0, 60)}". `;
    if (/With a closed test \(Simes/.test(guide)) out += 'The user guide still lists only some closed tests. ';
    const { c, p } = await page144({});
    try {
      const exportText = async kind => { await p.click('#tabbtn-export'); await p.waitForTimeout(80); await p.click(`#tab-export .export-grid [data-export="${kind}"]`); await p.waitForTimeout(200); return p.locator('#exportOut').innerText(); };
      const setTest = type => p.evaluate(type => { G.test = { type, upscale: false, corr: {} }; afterChange(); }, type);
      await p.selectOption('#templateSelect', 'successiveI'); await p.waitForTimeout(150);
      await p.evaluate(() => { G.nodes.forEach((n, i) => { n.group = ['A', 'A', 'B', ''][i]; n.p = ['0.01', '0.005', '0.015', '0.022'][i]; }); afterChange(); });
      const WITHIN = 'The procedure assumes positively dependent test statistics within each group;', ALL = 'The procedure assumes positively dependent test statistics;';
      const PLAIN_GROUPS = ['A combination whose questions are all in the same group is checked with a Simes test', 'Any other combination is confirmed only if at least one of its p-values is no bigger than its share.', 'This relies on the test results within each group not being negatively related to one another.'];
      const PLAIN_SIMES = 'Instead every combination of questions is checked together with a Simes test, which can confirm a combination';
      const LU = 'Lu K (2016). Graphical approaches using a Bonferroni mixture of weighted Simes tests. Statistics in Medicine 35(22):4041–4055.';
      const want = {
        'simes-groups': { sap: WITHIN, plain: 'groups', cite: '(Bretz et al., 2009, 2011).', lu: false },
        'simes-mixture': { sap: WITHIN, plain: 'mixture', cite: '(Bretz et al., 2009, 2011; Lu, 2016).', lu: true },
        simes: { sap: ALL, plain: 'simes', cite: '(Bretz et al., 2009, 2011).', lu: false }
      };
      for (const [type, w] of Object.entries(want)) {
        await setTest(type);
        /* SAP text and How to cite, with Plain language unticked */
        const sap = await exportText('sap');
        if (!sap.includes(w.sap)) out += `${type}: the SAP text lacks "${w.sap}". `;
        if (w.sap === ALL && sap.includes(WITHIN)) out += `${type}: the SAP text says "within each group". `;
        await exportText('cite');
        const sent = await p.locator('#citeSentence').innerText(), refs = await p.locator('#citeRefs').innerText();
        if (!sent.includes(w.cite)) out += `${type}: the sentence for a paper reads "${sent.slice(0, 120)}". `;
        if (refs.includes(LU) !== w.lu) out += `${type}: Lu (2016) ${w.lu ? 'missing from' : 'in'} the references. `;
        /* the plain-language text in the Graph tab, with Plain language ticked */
        await p.click('#tabbtn-graph'); await p.waitForTimeout(80);
        await p.check('#plainToggle'); await p.waitForTimeout(200);
        const plainText = (await p.locator('#tab-graph div.plain').innerText()).replace(/\s+/g, ' ');
        if (w.plain === 'groups') { for (const x of PLAIN_GROUPS) if (!plainText.includes(x)) out += `${type}: the plain text lacks "${x.slice(0, 60)}". `; if (plainText.includes(PLAIN_SIMES)) out += `${type}: the plain text has the weighted Simes sentence. `; }
        if (w.plain === 'mixture' && !plainText.includes('The questions in each group are checked with a Simes test')) out += `${type}: the plain text changed. `;
        if (w.plain === 'simes' && (!plainText.includes(PLAIN_SIMES) || !plainText.includes('This relies on the test results not being negatively related to one another.'))) out += `${type}: the plain text changed. `;
        if (w.plain !== 'groups' && plainText.includes(PLAIN_GROUPS[0])) out += `${type}: the plain text has the Simes within groups sentence. `;
        await p.uncheck('#plainToggle'); await p.waitForTimeout(200);
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* Review of 1.8.0 (Niamh's answers, 19 December): only a word typed in a box in this session is warned about; the
     variables of a template, a file or a link never are, and γ1, eps2 and gamma_1 count as Greek. A refused value adds no
     variable. Before the review, B2 (g1, g2) and Fig. 5 (γ1, γ2) were warned about and B2 lost its "Valid graph" line, and
     a refused "ghh+" left "ghh" behind, which a later redraw reported. */
  await step('Variable warnings after the review (1.8.0): no template shows an "is not a number" warning, with Plain language off or on, and B2 shows "Valid graph"; γ1, eps2 and gamma_1 typed in a box get no line, nor does B2\'s own g1; "ghh" typed gets the line, a graph rebuilt from it (as Join) keeps the warning for ghh only, and a loaded graph with a variable ghh shows none; a refused "ghh+" or "1e-3x" leaves the variables as they were, also after a redraw', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const status = () => ev(() => document.getElementById('statusBar').innerText.replace(/\s+/g, ' '));
      const typeIn = async (sel, v) => { await p.fill(sel, v); await p.press(sel, 'Tab'); await p.waitForTimeout(300); };
      const noteOf = sel => ev(s => { const i = document.querySelector(s); const id = i && (i.getAttribute('aria-describedby') || '').split(' ').filter(x => /^boxnote-/.test(x)).pop(); const d = id && document.getElementById(id); return d ? d.textContent : null; }, sel);
      const tpl = async v => { await p.selectOption('#templateSelect', v); await p.waitForTimeout(120); };
      const firstNode = async () => { await ev(() => setSel({ type: 'node', id: G.nodes[0].id })); await p.waitForTimeout(120); };
      /* every template, in both views */
      for (const plainOn of [false, true]) {
        if (plainOn) { await p.check('#plainToggle'); await p.waitForTimeout(150); }
        const opts = await ev(() => [...document.querySelectorAll('#templateSelect option')].map(o => o.value).filter(v => v && !/Any$|^cycle$|^entKOfM$/.test(v)));
        if (opts.length < (plainOn ? 8 : 25)) out += `only ${opts.length} templates${plainOn ? ' in the clinician view' : ''}. `;
        for (const v of opts) {
          await tpl(v);
          const s = await status();
          if (/is not a number/.test(s)) out += `${v}${plainOn ? ' (Plain language)' : ''}: "${s.slice(0, 90)}". `;
        }
      }
      await p.uncheck('#plainToggle'); await p.waitForTimeout(150);
      await tpl('dmitrienkoB2');
      if (!/^\u2713 Valid graph\./.test(await status())) out += `B2: the drawing says "${(await status()).slice(0, 90)}". `;
      await tpl('ent:maurerFig5');
      if (/is not a number/.test(await status())) out += 'Fig. 5 warns. ';
      /* B2's own g1 typed in another box: no line */
      await tpl('dmitrienkoB2'); await firstNode();
      await typeIn('#node-w', 'g1');
      if ((await noteOf('#node-w')) || /is not a number/.test(await status())) out += `B2, g1 typed: "${await noteOf('#node-w')}". `;
      /* Greek letters and names with a number */
      await tpl('holm'); await firstNode();
      for (const w of ['\u03b31', 'eps2', 'gamma_1']) {
        await typeIn('#node-w', w);
        const n = await noteOf('#node-w'), st = await status(), stored = await ev(() => G.nodes[0].wexpr || '');
        if (n || /is not a number/.test(st)) out += `${w}: a line was shown ("${n || st.slice(0, 80)}"). `;
        if (!stored) out += `${w}: not stored as a variable. `;
      }
      /* a typed word */
      await typeIn('#node-w', 'ghh');
      if (!/\u201cghh\u201d is not a number/.test((await noteOf('#node-w')) || '') || !/\u201cghh\u201d is not a number/.test(await status())) out += 'ghh typed: no warning. ';
      /* a graph rebuilt from this one keeps the warning for ghh only, not for a name it brings */
      await ev(() => { const o = serializeGraph(G); o.vars = Object.assign({}, o.vars, { g9: '1/2' }); o.edges[0].expr = 'g9'; loadGraph(o, { same: true }); });
      await p.waitForTimeout(200);
      let st = await status();
      if (!/\u201cghh\u201d is not a number/.test(st) || /\u201cg9\u201d/.test(st)) out += `Rebuilt graph: "${st.slice(0, 120)}". `;
      /* a loaded graph with a variable named ghh: no warning */
      await ev(() => { const o = serializeGraph(G); loadGraph(o); });
      await p.waitForTimeout(200);
      st = await status();
      if (/is not a number/.test(st)) out += `Loaded graph with ghh: "${st.slice(0, 120)}". `;
      if (!(await ev(() => Object.prototype.hasOwnProperty.call(G.vars, 'ghh')))) out += 'Loaded graph: ghh is not a variable. ';
      /* refused values leave the variables as they were */
      await tpl('holm'); await firstNode();
      for (const w of ['ghh+', '1e-3x', 'zz zz']) {
        const v0 = await ev(() => JSON.stringify(Object.keys(G.vars || {}).sort()));
        await typeIn('#node-w', w);
        const n = await noteOf('#node-w'), v1 = await ev(() => JSON.stringify(Object.keys(G.vars || {}).sort()));
        if (!/^Could not read this/.test(n || '')) out += `${w}: "${n}". `;
        if (v1 !== v0) out += `${w}: the variables went from ${v0} to ${v1}. `;
      }
      /* a redraw that does not evaluate the graph again, as the descriptions tick makes */
      await ev(() => { G.showDesc = true; renderAll(); }); await p.waitForTimeout(150);
      if (/is not a number/.test(await status())) out += `After a redraw: "${(await status()).slice(0, 90)}". `;
    } finally { await c.close(); }
    if (out) return out;
  });

  /* Review of 1.8.0 (Niamh's answers, 19 December): with Keep circles round, a description hangs from the foot of a circle
     LaTeX makes about 1.2 times as large, so with the drawing's places it could hide an arrow's weight, and a band sized
     round it could reach the next band. TikZ pictures with such circles and descriptions are now spread out k times, as
     beamer frames are. Also, "\\ [" is read by LaTeX as a line break with a length, so a wrapped line starting with "["
     stopped pdflatex; it now gets {} in front. */
  await step('TikZ after the review (1.8.0): with Keep circles round and descriptions, the TikZ picture, the steps picture and Fig. 2 side by side are spread out k times (k from 1.25 to 1.7), with no weight on a circle or its description and no two bands within 6 px by the layout\'s own model, and the Export tab says so; with the tick off, or on without descriptions, the places are the drawing\'s; a label or description line that starts with "[" gets {} in front, and the pictures compile where pdflatex is installed', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      if (!(await ev(() => typeof tikzSpreadScale === 'function'))) return 'no spread for TikZ pictures';
      /* the distance from the first to the second hypothesis in the first picture (or panel) of the code, in drawing px */
      const dist = t => { const at = id => { const m = t.match(new RegExp('\\\\node\\[[^\\]]*\\] \\(' + id + '\\) at \\((-?[0-9.]+), (-?[0-9.]+)\\)')); return m ? [+m[1], +m[2]] : null; }; const a = at('n1'), b2 = at('n2'); return a && b2 ? Math.hypot(a[0] - b2[0], a[1] - b2[1]) * 60 : null; };
      const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'H4', 'Time to hospital admission'];
      const setUp = (key, round, desc) => ev(([L, round, desc]) => { G.nodes.forEach((n, i) => { n.label = L[i % L.length]; n.desc = desc && i % 2 === 0 ? 'Primary endpoint, all patients randomised' : ''; n.p = String([0.001, 0.004, 0.009, 0.011, 0.002][i % 5]); }); G.showDesc = desc; G.round = round || undefined; afterChange(); }, [LONG, round, desc]);
      const pics = {};
      for (const [key, sbs] of [['successiveI', false], ['bretz', false], ['ent:maurerFig2', true]]) {
        for (const [round, desc] of [[true, true], [true, false], [false, true]]) {
          await ev(() => { if (mode !== 'design') setMode('design'); });
          await p.selectOption('#templateSelect', key); await p.waitForTimeout(150);
          await setUp(key, round, desc);
          const r = await ev(sbs => {
            const { vm, layout } = currentPicture(), d0 = Math.hypot(vm.nodes[1].x - vm.nodes[0].x, vm.nodes[1].y - vm.nodes[0].y);
            const vms = sbs ? currentPanels().map(q => q.vm) : [vm], k = tikzSpreadWanted(vms) ? tikzSpreadScale(vms) : 1;
            const faults = vms.reduce((s, v) => { const t = tikzSpread(v, k); return s + beamerCovered(t) + bandsTouching(t.vm); }, 0);
            return { d0, k, faults, tikz: sbs ? exportTikZPanels(currentPanels(), {}).text : exportTikZ(vm, layout, {}) };
          }, sbs);
          const tag = `${key}${sbs ? ' side by side' : ''}, tick ${round ? 'on' : 'off'}, ${desc ? 'descriptions' : 'none'}`;
          const want = round && desc ? r.k : 1, got = dist(r.tikz);
          if (round && desc && !(r.k >= 1.25 && r.k <= 1.7)) out += `${tag}: k ${r.k}. `;
          if (round && desc && r.faults) out += `${tag}: ${r.faults} weights covered or bands touching at k ${r.k}. `;
          if (got == null || Math.abs(got - want * r.d0) > 1.5) out += `${tag}: places ${got && got.toFixed(1)} px apart, want ${(want * r.d0).toFixed(1)}. `;
          if (round && desc) pics[key.replace(/\W/g, '')] = r.tikz;
          /* the Export tab says when a picture is spread out */
          if (!sbs) {
            await p.click('#tabbtn-export'); await p.waitForTimeout(100);
            await p.click('#tab-export [data-export="tikz"]'); await p.waitForTimeout(200);
            const said = await ev(() => document.getElementById('tab-export').innerText.includes('spread out a little'));
            if (said !== (round && desc)) out += `${tag}: the Export tab ${said ? 'says' : 'does not say'} the places are spread out. `;
          }
        }
      }
      /* the steps picture, with the tick and descriptions */
      await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(150);
      await setUp('bretz', true, true);
      await p.click('#modeTest'); await p.waitForTimeout(150);
      await ev(() => { for (const x of document.querySelectorAll('#tab-test button')) if (/^Run test$/.test(x.textContent.trim())) { x.click(); break; } });
      await p.waitForFunction(() => typeof T !== 'undefined' && T && T.done, null, { timeout: 30000 }).catch(() => {});
      await p.waitForTimeout(200);
      const st = await ev(() => { const sp = stepPanels(), vms = sp.map(q => q.vm), k = tikzSpreadScale(vms); return { n: sp.length, k, d0: Math.hypot(vms[0].nodes[1].x - vms[0].nodes[0].x, vms[0].nodes[1].y - vms[0].nodes[0].y), faults: vms.reduce((s, v) => { const t = tikzSpread(v, k); return s + beamerCovered(t) + bandsTouching(t.vm); }, 0), tikz: exportTikZPanels(sp, { captions: true }).text }; });
      if (st.n < 2) out += 'Steps: no steps. ';
      else {
        if (st.faults) out += `Steps: ${st.faults} faults at k ${st.k}. `;
        const got = dist(st.tikz);
        if (got == null || Math.abs(got - st.k * st.d0) > 1.5) out += `Steps: places ${got && got.toFixed(1)} px apart, want ${(st.k * st.d0).toFixed(1)}. `;
        pics.steps = st.tikz;
      }
      await ev(() => setMode('design'));
      /* lines that start with "[" */
      await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(150);
      const br = await ev(() => {
        const L = ['PFS [BICR]', 'Overall survival [ITT]', 'Quality of life'];
        G.nodes.forEach((n, i) => { n.label = L[i % 3]; n.desc = i === 2 ? 'Overall survival in all [ITT population]' : ''; n.p = '0.001'; }); G.showDesc = true; G.round = true; afterChange();
        const a = currentPicture(), on = { tikz: exportTikZ(a.vm, a.layout, {}), beamer: exportBeamer(stepFrames(false), 'Brackets') };
        G.round = undefined; afterChange();
        const b = currentPicture();
        return { on, off: exportTikZ(b.vm, b.layout, {}), lines: G.nodes.map(n => (nodeLook(n, Object.assign({}, G, { round: true })).lines || []).join('|')) };
      });
      if (br.lines[0] !== 'PFS|[BICR]') out += `"PFS [BICR]" wraps as ${br.lines[0]}, so the check does not test a line starting with "[". `;
      for (const [k, t] of [['tikz', br.on.tikz], ['beamer', br.on.beamer], ['tick off', br.off]]) {
        if (/\\\\\s*\[/.test(t)) out += `${k}: a line still starts with "[" after \\\\. `;
        if (k !== 'tick off' && !t.includes('\\\\ {}[BICR]')) out += `${k}: no {} before [BICR]. `;
        if (!t.includes('\\\\ {}[ITT population]')) out += `${k}: no {} before [ITT population]. `;
      }
      pics.bracket = br.on.tikz; pics.bracketOff = br.off;
      /* compile where pdflatex is installed (not on the GitHub runner) */
      const cp = require('child_process'), fsm = require('fs'), os = require('os');
      let have = true; try { cp.execSync('pdflatex --version', { stdio: 'ignore' }); } catch (e) { have = false; }
      if (have) {
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-review-'));
        const lib = '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, positioning, fit}';
        const docs = Object.fromEntries(Object.entries(pics).map(([k, t]) => [k, ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', '\\usepackage{amssymb}', lib, '\\begin{document}', t, '\\end{document}']]));
        docs.bracketBeamer = ['\\documentclass{beamer}', '\\usepackage{tikz}', '\\usepackage{amssymb}', lib, '\\begin{document}', br.on.beamer, '\\end{document}'];
        for (const [k, lines] of Object.entries(docs)) {
          fsm.writeFileSync(path.join(dir, k + '.tex'), lines.join('\n'));
          let ok = true;
          try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${k}.tex`, { cwd: dir, stdio: 'ignore', timeout: 60000 }); } catch (e) { ok = false; }
          const log = fsm.existsSync(path.join(dir, k + '.log')) ? fsm.readFileSync(path.join(dir, k + '.log'), 'utf8') : '';
          if (!ok) out += `${k} does not compile: ${(log.match(/^!.*$/m) || ['no log'])[0]}. `;
          const over = (log.match(/^Overfull .*$/gm) || []);
          if (over.length) out += `${k}: ${over.length} overfull boxes (${over[0]}). `;
        }
        fsm.rmSync(dir, { recursive: true, force: true });
      }
    } finally { await c.close(); }
    if (out) return out;
  });


  /* Review of 1.8.0 (Niamh's choices, 19 December): Enter or Esc pressed while the self-test runs no longer closes the results
     as they appear (the focus is on the first line, and an early Esc is ignored as an early backdrop click is), and the α
     message is in a hidden alert linked to the box, so a screen reader reads it. */
  await step('Self-test keys and the α message (1.8.0, review): Enter on the footer button, then Enter and Esc while the checks run, leave the results open with the focus on the first line, and Esc a second later closes them; a refused α puts its message in a hidden alert linked to the box, in both views, and a good value clears it', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      await p.focus('#debugBtn');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(300);
      await p.keyboard.press('Enter', { timeout: 60000 });
      await p.keyboard.press('Escape', { timeout: 60000 });
      await p.waitForFunction(() => /checks passed/.test((document.getElementById('selfTestStatus') || {}).textContent || ''), null, { timeout: 60000 }).catch(() => {});
      await p.waitForTimeout(1000);
      let r = await ev(() => ({ open: !document.getElementById('modal').hidden, text: (document.getElementById('selfTestStatus') || {}).textContent || '', focus: document.activeElement && document.activeElement.id }));
      if (!r.open || !/checks passed/.test(r.text)) out += `Keys pressed while the checks ran closed the results (${JSON.stringify(r)}). `;
      if (r.focus !== 'selfTestStatus') out += `The focus is on "${r.focus}", not the first line. `;
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      if (!(await ev(() => document.getElementById('modal').hidden))) out += 'Esc a second after the results did not close them. ';
      /* α */
      for (const plainOn of [false, true]) {
        if (plainOn) { await p.check('#plainToggle'); await p.waitForTimeout(150); }
        await p.fill('#alphaInput', 'abc'); await p.press('#alphaInput', 'Tab'); await p.waitForTimeout(200);
        r = await ev(() => { const i = document.getElementById('alphaInput'), n = document.getElementById('alphaNote'); return { note: n && n.textContent, role: n && n.getAttribute('role'), hidden: n && n.classList.contains('sr-only'), by: i.getAttribute('aria-describedby'), inv: i.getAttribute('aria-invalid') }; });
        const want = (plainOn ? 'The allowance' : '\u03b1') + ' must be a number between 0 and 1, such as 0.025.';
        if (r.note !== want || r.role !== 'alert' || !r.hidden || r.by !== 'alphaNote' || r.inv !== 'true') out += `α refused${plainOn ? ' (Plain language)' : ''}: ${JSON.stringify(r)}. `;
        await p.fill('#alphaInput', '0.025'); await p.press('#alphaInput', 'Tab'); await p.waitForTimeout(200);
        r = await ev(() => { const i = document.getElementById('alphaInput'), n = document.getElementById('alphaNote'); return { note: n ? n.textContent : null, by: i.getAttribute('aria-describedby'), inv: i.getAttribute('aria-invalid') }; });
        if (r.note || r.by || r.inv) out += `α good again${plainOn ? ' (Plain language)' : ''}: ${JSON.stringify(r)}. `;
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.1: a title that wraps onto a line starting with "[" stopped pdflatex in TikZ (since 1.4.18); the title's lines now get {}
     before such a line, as round labels and descriptions do from 1.8.0. */
  await step('A title with lines starting with "[" (1.8.1): the TikZ picture and Fig. 2 side by side, from the Export tab, wrap the title and write {} before every line that starts with "["; none of the three, the steps picture included (its title fits on one line), has "\\\\ [" in the title; where pdflatex is installed the three compile with no errors', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const title = '[Primary] [secondary] [ITT] [population] [randomised] [patients] [final] [analysis] [week] [fifty-two]';
      const titleLine = t => (t || '').split('\n').find(l => /font=\\large\\bfseries/.test(l)) || '';
      const setTitle = async () => { await p.click('#tabbtn-graph'); await p.waitForTimeout(100); await p.fill('#graph-title', title); await p.press('#graph-title', 'Tab'); await p.waitForTimeout(150); };
      const tikzNow = async () => { await p.click('#tabbtn-export'); await p.waitForTimeout(100); await p.click('#tab-export [data-export="tikz"]'); await p.waitForTimeout(250); return ev(() => exportPayload); };
      const pics = {};
      /* the TikZ picture */
      await p.selectOption('#templateSelect', 'bretz'); await p.waitForTimeout(150);
      await setTitle();
      pics.picture = await tikzNow();
      /* the steps picture */
      await ev(() => { stepsSideBySide = true; });
      await p.click('#tabbtn-test'); await p.waitForTimeout(150);
      for (const id of await ev(() => G.nodes.map(n => n.id))) { await p.fill('#tp-' + id, '0.001'); await p.press('#tp-' + id, 'Tab'); await p.waitForTimeout(60); }
      await p.click('#modeTest'); await p.waitForTimeout(150);
      await ev(() => { for (const x of document.querySelectorAll('#tab-test button')) if (/^Run test$/.test(x.textContent.trim())) { x.click(); break; } });
      await p.waitForFunction(() => typeof T !== 'undefined' && T && T.done, null, { timeout: 30000 }).catch(() => {});
      await p.waitForTimeout(200);
      pics.steps = await tikzNow();
      if (!/\[captions\]|text width=/.test(pics.steps) || (pics.steps.match(/\\begin\{scope\}/g) || []).length < 2) out += 'The steps picture was not drawn. ';
      await ev(() => { stepsSideBySide = false; setMode('design'); });
      /* Fig. 2 side by side */
      await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(200);
      await setTitle();
      await ev(() => { sideBySide = true; });
      pics.sideBySide = await tikzNow();
      await ev(() => { sideBySide = false; });
      for (const [k, t] of Object.entries(pics)) {
        const L = titleLine(t);
        if (!L) { out += `${k}: no title line. `; continue; }
        if (/\\\\ \s*\[/.test(L)) out += `${k}: "\\\\ [" in the title: ${L.slice(-120)}. `;
        /* the steps picture is wide enough for the title on one line; the other two wrap it */
        const breaks = (L.match(/ \\\\ /g) || []).length;
        if (!breaks && k !== 'steps') out += `${k}: the title did not wrap, so the check proves nothing: ${L.slice(-120)}. `;
        if (breaks && (L.match(/\\\\ \{\}\[/g) || []).length !== breaks) out += `${k}: not every title line after the first has {} before its "[": ${L.slice(-120)}. `;
        if (!/\{\[Primary\]/.test(L)) out += `${k}: the first line should start with "[Primary]" as typed: ${L.slice(0, 160)}. `;
      }
      /* compile where pdflatex is installed (not on the GitHub runner) */
      const cp = require('child_process'), fsm = require('fs'), os = require('os');
      let have = true; try { cp.execSync('pdflatex --version', { stdio: 'ignore' }); } catch (e) { have = false; }
      if (have) {
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-title-'));
        const lib = '\\usetikzlibrary{arrows.meta, shapes.geometric, backgrounds, positioning, fit}';
        for (const [k, t] of Object.entries(pics)) {
          fsm.writeFileSync(path.join(dir, k + '.tex'), ['\\documentclass[border=6pt]{standalone}', '\\usepackage{tikz}', '\\usepackage{amssymb}', lib, '\\begin{document}', t, '\\end{document}'].join('\n'));
          let ok = true;
          try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${k}.tex`, { cwd: dir, stdio: 'ignore', timeout: 60000 }); } catch (e) { ok = false; }
          const log = fsm.existsSync(path.join(dir, k + '.log')) ? fsm.readFileSync(path.join(dir, k + '.log'), 'utf8') : '';
          if (!ok) out += `${k} does not compile: ${(log.match(/^!.*$/m) || ['no log'])[0]}. `;
        }
        fsm.rmSync(dir, { recursive: true, force: true });
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.1: a value out of range in a matrix table never turned red (table.mx td input was more specific than td input.bad). */
  await step('Red for a value out of range (1.8.1): in the Matrix tab a weight of 1.5, a transition of 2, a diagonal of 1/2 and a locked weight of 1.5 or left empty; in the Power and Optimise tabs a correlation of 1.5; in the Test tab a parametric correlation of 1.5: each box has the red border and fill, and a good box beside it does not', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const red = await ev(() => { const d = document.createElement('div'); d.style.cssText = 'border:1px solid var(--err);background:var(--err-soft)'; document.body.appendChild(d); const s = getComputedStyle(d), r = { b: s.borderTopColor, f: s.backgroundColor }; d.remove(); return r; });
      const look = sel => ev(s => { const e = document.querySelector(s); if (!e) return null; const st = getComputedStyle(e); return { b: st.borderTopColor, f: st.backgroundColor, bad: e.classList.contains('bad') }; }, sel);
      const isRed = x => x && x.b === red.b && x.f === red.f;
      const typeIn = async (sel, v) => { await p.fill(sel, v); await p.press(sel, 'Tab'); await p.waitForTimeout(250); };
      const ids = await ev(() => G.nodes.map(n => n.id));
      /* the Matrix tab */
      await p.click('#tabbtn-matrix'); await p.waitForTimeout(200);
      await typeIn(`#mw-${ids[0]}`, '1.5');
      await typeIn(`#mg-${ids[0]}-${ids[2]}`, '2');
      await typeIn(`#mg-${ids[1]}-${ids[1]}`, '1/2');
      const cells = { 'weight 1.5': `#mw-${ids[0]}`, 'transition 2': `#mg-${ids[0]}-${ids[2]}`, 'diagonal 1/2': `#mg-${ids[1]}-${ids[1]}` };
      for (const [k, sel] of Object.entries(cells)) { const x = await look(sel); if (!x || !x.bad) out += `Matrix tab ${k}: not marked bad. `; else if (!isRed(x)) out += `Matrix tab ${k}: border ${x.b}, fill ${x.f}, not red. `; }
      const good = await look(`#mw-${ids[1]}`); if (!good || isRed(good)) out += 'Matrix tab: a good weight is red too. ';
      await ev(() => undo()); await ev(() => undo()); await ev(() => undo()); await p.waitForTimeout(200);
      /* a locked cell (locks shown from the Optimise tab): its blue border gave way to red neither for 1.5 nor for an empty box */
      await ev(id => { OPT.showLocks = true; OPT.lockW.add(id); afterChange(); }, ids[1]); await p.waitForTimeout(300);
      await typeIn(`#mw-${ids[1]}`, '1.5');
      { const x = await look(`#mw-${ids[1]}`); if (!x || !x.bad) out += 'Matrix tab locked weight 1.5: not marked bad. '; else if (!isRed(x)) out += `Matrix tab locked weight 1.5: border ${x.b}, fill ${x.f}, not red. `; }
      await typeIn(`#mw-${ids[1]}`, '');
      { const x = await look(`#mw-${ids[1]}`); if (!x || !isRed(x)) out += `Matrix tab locked weight left empty: border ${x && x.b}, not red. `; }
      await ev(() => undo()); await ev(id => { OPT.lockW.delete(id); OPT.showLocks = false; afterChange(); }, ids[1]); await p.waitForTimeout(300);
      /* the Power tab and the Optimise tab: Use the values below instead, then 1.5 */
      for (const [tab, label] of [['power', 'Power'], ['optimise', 'Optimise']]) {
        await ev(t => setTab(t), tab); await p.waitForTimeout(250);
        const pre = await ev(t => { const x = document.querySelector(`#tab-${t} input[data-usematrix]`); if (!x) return null; let d = x.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } return x.id.replace(/sim-usematrix$/, ''); }, tab);
        if (pre === null) { out += `${label} tab: no correlation table. `; continue; }
        if (!(await ev(id => document.getElementById(id).checked, pre + 'sim-usematrix'))) { await p.click('#' + pre + 'sim-usematrix'); await p.waitForTimeout(250); }
        await ev(t => { const x = document.querySelector(`#tab-${t} input[data-usematrix]`); let d = x.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } }, tab);
        const sel = `#${pre}sc-${ids[0]}-${ids[1]}`;
        if (!(await ev(s => !!document.querySelector(s), sel))) { out += `${label} tab: no box ${sel}. `; continue; }
        await typeIn(sel, '1.5');
        await ev(t => { const x = document.querySelector(`#tab-${t} input[data-usematrix]`); let d = x && x.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } }, tab);
        const x = await look(sel), g = await look(`#${pre}sc-${ids[0]}-${ids[2]}`);
        if (!x || !x.bad) out += `${label} tab correlation 1.5: not marked bad. `; else if (!isRed(x)) out += `${label} tab correlation 1.5: border ${x.b}, fill ${x.f}, not red. `;
        if (!g || isRed(g)) out += `${label} tab: a good correlation is red too. `;
        await typeIn(sel, '0.5');
      }
      /* the Test tab: parametric, then 1.5 in a correlation box */
      await ev(() => setTab('test')); await p.waitForTimeout(200);
      await ev(() => { const d = document.getElementById('det-testtype'); if (d) d.open = true; });
      await p.selectOption('#testType', 'parametric'); await p.waitForTimeout(300);
      const tsel = await ev(() => { const x = document.querySelector('#tab-test input[data-tcorr]'); if (!x) return null; let d = x.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } return '#' + x.id; });
      if (!tsel) out += 'Test tab: no correlation box. ';
      else {
        await typeIn(tsel, '1.5');
        const x = await look(tsel);
        if (!x || !x.bad) out += 'Test tab correlation 1.5: not marked bad. '; else if (!isRed(x)) out += `Test tab correlation 1.5: border ${x.b}, fill ${x.f}, not red. `;
        const other = await ev(s => { const a = [...document.querySelectorAll('#tab-test input[data-tcorr]')].find(e => '#' + e.id !== s); return a ? '#' + a.id : null; }, tsel);
        if (other) { const g = await look(other); if (!g || isRed(g)) out += 'Test tab: a good correlation box is red too. '; }
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.1: beamer frames without descriptions or round circles were written at the graph's own size, so large graphs ran off the slide. */
  await step('Beamer frames that fit the slide (1.8.1): from the Export tab, the frames of Cavender et al. Fig. 2, Maher et al. supplementary Fig. 1b, Xi and Brockmann Fig. 1, efficacy and safety, entangled Fig. 5 (All view) and entangled Fig. 2 side by side are measured and scaled by LaTeX; Holm, Bretz et al. Fig. 4, parallel gatekeeping and the fixed sequence are not; where pdflatex and Metropolis are installed, the six large frames compile on a 4:3 and a 16:9 slide with no overfull box, and simple successive I, measured but left at its own size, is centred as the unmeasured frame is', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const beamerOf = async (v, sbs) => {
        await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(120);
        if (v !== 'holm') { await p.selectOption('#templateSelect', v); await p.waitForTimeout(250); }
        await ev(s => { sideBySide = s; }, !!sbs);
        await p.click('#tabbtn-export'); await p.waitForTimeout(100);
        await p.click('#tab-export [data-export="beamer"]'); await p.waitForTimeout(250);
        const t = await ev(() => exportPayload);
        await ev(() => { sideBySide = false; });
        return t;
      };
      const big = { cavender: ['cavenderFig2'], maher: ['maherSuppFig1b'], xiBrockmann: ['xiBrockmannFig1'], efficacySafety: ['efficacySafety'], fig5All: ['ent:maurerFig5'], fig2SideBySide: ['ent:maurerFig2', true] };
      const fits = { holm: ['holm'], bretz: ['bretz'], parallel: ['parallel'], fixed: ['fixed'] };
      const texts = {};
      for (const [k, [v, sbs]] of Object.entries(big)) {
        const t = texts[k] = await beamerOf(v, sbs);
        const overlays = (t.match(/\\only<\d+>\{\\small /g) || []).length;
        if (!/\\begin\{frame\}/.test(t)) { out += `${k}: no beamer frame. `; continue; }
        if (!/\\edef\\mgsPicW/.test(t)) out += `${k}: not measured by LaTeX. `;
        else if ((t.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== overlays) out += `${k}: ${overlays} overlays, but not each one scaled to fit. `;
        if (/\\resizebox\{[\d.]+cm\}/.test(t)) out += `${k}: still scaled to an estimate. `;
      }
      for (const [k, [v]] of Object.entries(fits)) {
        const t = await beamerOf(v);
        if (!/\\begin\{frame\}/.test(t)) { out += `${k}: no beamer frame. `; continue; }
        if (/mgsPic|\\resizebox/.test(t)) out += `${k}: fits the slide, but is measured or scaled. `;
      }
      /* review of 1.8.1: a measured frame that LaTeX leaves at its own size is centred, where 1.8.0 drew it unmeasured:
         simple successive I, own labels, on 4:3, against the same frame with the estimate turned off */
      texts.successiveMeasured = await beamerOf('successiveI');
      if (!/\\edef\\mgsPicW/.test(texts.successiveMeasured)) out += 'successiveI: not measured (the check needs a measured frame that fits). ';
      const succPlain = await ev(() => { const keep = window.beamerTooBig, odd = window.beamerOddText; window.beamerTooBig = () => false; window.beamerOddText = () => false; const t = exportBeamer(stepFrames(false), G.title || 'Graphical multiple testing procedure'); window.beamerTooBig = keep; window.beamerOddText = odd; return t; });
      if (/mgsPic/.test(succPlain)) out += 'successiveI: the unmeasured copy is measured. ';
      /* compile where pdflatex and Metropolis are installed (not on the GitHub runner) */
      const cp = require('child_process'), fsm = require('fs'), os = require('os');
      let have = true; try { cp.execSync('kpsewhich beamerthememetropolis.sty', { stdio: 'pipe' }).toString().trim() || (have = false); } catch (e) { have = false; }
      if (have) {
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-beamer-'));
        for (const [k, t] of Object.entries(texts)) for (const ar of ['43', '169']) {
          const f = `${k}-${ar}`;
          fsm.writeFileSync(path.join(dir, f + '.tex'), [`\\documentclass[aspectratio=${ar}]{beamer}`, '\\usetheme{metropolis}', '\\usepackage{tikz}', '\\usepackage{amssymb}', '\\usetikzlibrary{arrows.meta, shapes.geometric, positioning, backgrounds, fit}', '\\begin{document}', t.split('\n').filter(l => !/^% Needs/.test(l)).join('\n'), '\\end{document}'].join('\n'));
          let ok = true;
          try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${f}.tex`, { cwd: dir, stdio: 'ignore', timeout: 120000 }); } catch (e) { ok = false; }
          const log = fsm.existsSync(path.join(dir, f + '.log')) ? fsm.readFileSync(path.join(dir, f + '.log'), 'utf8') : '';
          if (!ok) { out += `${f} does not compile: ${(log.match(/^!.*$/m) || ['no log'])[0]}. `; continue; }
          const over = log.match(/Overfull \\[hv]box \([\d.]+pt too (wide|high)\)/g) || [];
          if (over.length) out += `${f}: ${over.length} overfull boxes (${over[0]}). `;
        }
        let haveBbox = true; try { cp.execSync('pdftotext -v', { stdio: 'pipe' }); } catch (e) { haveBbox = false; }
        if (haveBbox) {
          const firstWord = (name, t) => {
            fsm.writeFileSync(path.join(dir, name + '.tex'), ['\\documentclass[aspectratio=43]{beamer}', '\\usetheme{metropolis}', '\\usepackage{tikz}', '\\usepackage{amssymb}', '\\usetikzlibrary{arrows.meta, shapes.geometric, positioning, backgrounds, fit}', '\\begin{document}', t.split('\n').filter(l => !/^% Needs/.test(l)).join('\n'), '\\end{document}'].join('\n'));
            try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${name}.tex`, { cwd: dir, stdio: 'ignore', timeout: 120000 }); cp.execSync(`pdftotext -bbox -f 1 -l 1 ${name}.pdf ${name}.html`, { cwd: dir, stdio: 'ignore' }); } catch (e) { return null; }
            /* the first word under the frame title: the group band's name */
            const m = [...fsm.readFileSync(path.join(dir, name + '.html'), 'utf8').matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>([^<]*)</g)].find(w => /primary/i.test(w[3]));
            return m ? [+m[1], +m[2]] : null;
          };
          const a1 = firstWord('succ-measured', texts.successiveMeasured), b1 = firstWord('succ-plain', succPlain);
          if (!a1 || !b1) out += 'successiveI: no PDF or no band name to compare. ';
          else if (Math.abs(a1[0] - b1[0]) > 0.5 || Math.abs(a1[1] - b1[1]) > 0.5) out += `successiveI measured but not scaled: its band name at (${a1.join(', ')}), not (${b1.join(', ')}) as unmeasured (not centred). `;
        }
        fsm.rmSync(dir, { recursive: true, force: true });
      }
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.1: with Keep circles round the drawing keeps its places, so group bands could touch or overlap with no sign of it. */
  await step('Group bands that overlap (1.8.1): Maher et al. supplementary Fig. 1b with long labels and descriptions shows no line with Keep circles round unticked; ticked, nothing moves and "Two group bands overlap." shows with a Spread out button; pressing it moves every hypothesis away from the centre by the smallest factor that clears the bands (1.2), the line goes and the tick has the focus; Undo brings back the places and the line, Redo spreads again; dragging a hypothesis towards the other band brings the line back; groups that lie between each other get "Drag the hypotheses apart" with no button, and "questions" in the clinician view; the tick is described by the line; in an entangled graph every component\'s bends are spread', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'Time to hospital admission', 'Pain score at week 12', 'Fatigue', 'Six-minute walk distance', 'Exacerbation rate'];
      const places = () => ev(() => G.nodes.map(n => [n.x, n.y]));
      const note = () => ev(() => { const e = document.getElementById('bandsNote'); return e ? { text: e.textContent.replace(/\s+/g, ' ').trim(), btn: !!e.querySelector('[data-action="spread-bands"]') } : null; });
      await p.selectOption('#templateSelect', 'maherSuppFig1b'); await p.waitForTimeout(300);
      await ev(L => { setSel(null); G.nodes.forEach((n, i) => { n.label = L[i % L.length]; n.desc = 'Key secondary endpoint, analysed in the full analysis set'; }); G.showDesc = true; afterChange(); }, LONG);
      await p.click('#tabbtn-graph'); await p.waitForTimeout(150);
      if (await note()) out += 'a line with the tick off. ';
      const p0 = await places();
      await p.click('#roundToggle'); await p.waitForTimeout(400);
      const n1 = await note();
      if (!n1 || !n1.btn || n1.text !== 'Two group bands overlap. Spread out') out += `tick on: line ${JSON.stringify(n1)}. `;
      if (!n1 || !n1.btn) return out;
      /* review of 1.8.1: the tick is described by the line too, for a screen reader */
      if (await ev(() => $('roundToggle').getAttribute('aria-describedby')) !== 'roundHint bandsNote') out += 'the tick is not described by the line. ';
      if (JSON.stringify(await places()) !== JSON.stringify(p0)) out += 'the tick moved the hypotheses. ';
      if (!(await ev(() => bandsTouching(buildVM())))) out += 'the bands do not touch with the tick on. ';
      /* press it as a keyboard user does */
      await p.focus('#bandsNote [data-action="spread-bands"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const p1 = await places();
      const r = await ev(p0 => {
        const cx = p0.reduce((a, q) => a + q[0], 0) / p0.length, cy = p0.reduce((a, q) => a + q[1], 0) / p0.length;
        const ks = G.nodes.map((n, i) => Math.hypot(p0[i][0] - cx, p0[i][1] - cy) > 1 ? Math.hypot(n.x - cx, n.y - cy) / Math.hypot(p0[i][0] - cx, p0[i][1] - cy) : null).filter(x => x != null);
        /* the factor just below would leave the bands touching */
        const vm = buildVM(), k = Math.max(...ks), kb = k - 0.05;
        const before = { nodes: vm.nodes.map((n, i) => Object.assign({}, n, { x: cx + (p0[i][0] - cx) * kb, y: cy + (p0[i][1] - cy) * kb })) };
        return { kmin: Math.min(...ks), kmax: k, touching: bandsTouching(vm), smaller: bandsTouching(before), focus: document.activeElement && document.activeElement.id };
      }, p0);
      if (Math.abs(r.kmin - 1.2) > 0.002 || Math.abs(r.kmax - 1.2) > 0.002) out += `spread by ${r.kmin.toFixed(3)} to ${r.kmax.toFixed(3)}, not 1.2 for all. `;
      if (r.touching) out += 'the bands still touch after Spread out. ';
      if (!r.smaller) out += '1.15 would have been enough. ';
      if (await note()) out += 'the line stays after Spread out. ';
      if (r.focus !== 'roundToggle') out += `focus on ${r.focus}, not the tick. `;
      await p.click('#undoBtn'); await p.waitForTimeout(300);
      if (JSON.stringify(await places()) !== JSON.stringify(p0)) out += 'Undo did not bring back the places. ';
      if (!(await note())) out += 'no line after Undo. ';
      await p.click('#redoBtn'); await p.waitForTimeout(300);
      if (JSON.stringify(await places()) !== JSON.stringify(p1)) out += 'Redo did not spread again. ';
      if (await note()) out += 'a line after Redo. ';
      /* drag Overall survival 50 px down, towards the secondary band, then press Escape: the line comes back */
      await p.click('#zoomFit'); await p.waitForTimeout(300);
      const at = await ev(() => { const r0 = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, s = r0.width / vb.width; const f = G.nodes.find(n => n.label === 'Overall survival'); return { from: [r0.left + (f.x - vb.x) * s, r0.top + (f.y - vb.y) * s], s }; });
      await p.mouse.move(at.from[0], at.from[1]); await p.mouse.down(); await p.mouse.move(at.from[0], at.from[1] + 10, { steps: 2 }); await p.mouse.move(at.from[0], at.from[1] + 50 * at.s, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
      await p.keyboard.press('Escape'); await p.waitForTimeout(250);
      const n2 = await note();
      if (!n2 || !n2.btn) out += `after a drag towards the other band: line ${JSON.stringify(n2)}. `;
      /* groups that lie between each other: no factor separates them */
      await ev(() => { loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: ['A', 'B', 'A', 'B'].map((g, i) => ({ id: 'n' + i, label: 'H' + (i + 1), weight: i ? '0' : '1', x: i * 150, y: 0, group: g })), edges: [{ from: 'n0', to: 'n1', weight: '1' }, { from: 'n1', to: 'n2', weight: '1' }, { from: 'n2', to: 'n3', weight: '1' }, { from: 'n3', to: 'n0', weight: '1' }] }); G.round = true; setSel(null); renderAll(); });
      await p.waitForTimeout(200);
      const n3 = await note();
      if (!n3 || n3.btn || n3.text !== 'Two group bands overlap. Drag the hypotheses apart to separate them.') out += `groups between each other: ${JSON.stringify(n3)}. `;
      await ev(() => { setPlain(true, true); renderAll(); }); await p.waitForTimeout(200);
      const n4 = await note();
      if (!n4 || n4.text !== 'Two group bands overlap. Drag the questions apart to separate them.') out += `clinician view: ${JSON.stringify(n4)}. `;
      await ev(() => { setPlain(false, true); renderAll(); });
      /* review of 1.8.1: an entangled graph (Maurer and Bretz Fig. 2, a group each side, long labels, descriptions): every
         component's arrows are bent out with the hypotheses, not only the shown one's */
      await p.selectOption('#templateSelect', 'ent:maurerFig2'); await p.waitForTimeout(300);
      await ev(L => { setSel(null); const cx = G.nodes.reduce((a, n) => a + n.x, 0) / G.nodes.length; G.nodes.forEach((n, i) => { n.label = L[i % L.length]; n.desc = 'Key secondary endpoint, analysed in the full analysis set'; n.group = n.x < cx ? 'Left' : 'Right'; }); G.showDesc = true; G.round = true; entSync(G); G.ent.comps.forEach(cs => { if (cs.edges[0]) cs.edges[0].bend = 40; }); entLoad(G, G.ent.active, true); afterChange(); }, LONG);
      const n5 = await note();
      if (!n5 || !n5.btn) out += `entangled Fig. 2: line ${JSON.stringify(n5)}. `;
      else {
        const k = await ev(() => spreadFactor());
        await p.click('#bandsNote [data-action="spread-bands"]'); await p.waitForTimeout(300);
        const bends = await ev(() => { entSync(G); return G.ent.comps.map(cs => cs.edges[0].bend); });
        if (bends.length < 2 || bends.some(x => Math.abs(x - Math.round(40 * k * 10) / 10) > 1e-9)) out += `entangled Fig. 2: bends ${JSON.stringify(bends)} after a spread of ${k}, not ${Math.round(40 * k * 10) / 10} in every component. `;
      }
      /* boxes: no tick, no line */
      await ev(() => { G.shape = 'box'; renderAll(); }); await p.waitForTimeout(150);
      if (await note()) out += 'a line with boxes. ';
    } finally { await c.close(); }
    if (out) return out;
  });

  /* 1.8.2: a beamer frame left room for a frame title of one line only, so with a long graph title (each further line of a
     Metropolis frame title takes 16.1 pt) a frame ran past the foot of the slide. */
  await step('Beamer frames with a long title (1.8.2): from the Export tab, with graph titles of 106 and 120 characters (two lines on both slides, and three on 4:3) typed in the Graph tab, the frames of Holm, Bretz et al. Fig. 4 and Hung and Wang with p-values, Bretz et al. Fig. 14 (left) and Huque, Alosh and Bhore Fig. 3 (frames 1.8.1 did not measure), simple successive I with long labels and p-values and entangled Fig. 2 side by side (measured in 1.8.1) are measured, with the frame title in the room; with the default title, Holm is not measured; where pdflatex and Metropolis are installed, the long-title frames compile on a 4:3 and a 16:9 slide with no overfull box, and a measured frame with the default title gives the same slide as 1.8.1\'s room line; the fixed sequence with p-values and a 106-character title is not measured and also compiles with no overfull box; simple successive I with the default title and again with the 120-character title in one document keep two scales and compile with no overfull box (review of 1.8.2)', async () => {
    let out = '';
    const { c, p } = await page144({});
    try {
      const ev = (f, a) => p.evaluate(f, a);
      const T3 = 'Two doses compared with placebo on the primary endpoint and two key secondary endpoints, full analysis set';
      const T4 = 'Primary endpoint and two key secondary endpoints for two doses compared with placebo in the full analysis set at week 52';
      const LONG = ['Overall survival', 'Progression-free survival', 'Quality of life', 'Time to hospital admission'];
      const ROOM = '\\setbox0=\\vbox{\\usebeamertemplate*{frametitle}}\\edef\\mgsTitleH';
      const ROOM181 = '\\edef\\mgsRoom{\\the\\dimexpr\\textheight-1.62cm-\\mgsCapH-0.5em\\relax}%';
      const beamerOf = async (v, o) => {
        await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(120);
        if (v !== 'holm') { await p.selectOption('#templateSelect', v); await p.waitForTimeout(250); }
        await ev(([o, LONG]) => { setSel(null); if (o.long) G.nodes.forEach((n, i) => { n.label = LONG[i % LONG.length]; }); if (o.p) G.nodes.forEach(n => { n.p = '0.0001'; }); renderAll(); }, [o, LONG]);
        await p.click('#tabbtn-graph'); await p.waitForTimeout(120);
        await p.fill('#graph-title', o.title || ''); await p.press('#graph-title', 'Tab'); await p.waitForTimeout(150);
        await ev(s => { sideBySide = s; }, !!o.sbs);
        await p.click('#tabbtn-export'); await p.waitForTimeout(100);
        await p.click('#tab-export [data-export="beamer"]'); await p.waitForTimeout(250);
        const t = await ev(() => exportPayload);
        await ev(() => { sideBySide = false; });
        return t;
      };
      const frames = { holm: ['holm', { p: true }], bretz: ['bretz', { p: true }], hungWang: ['hungWang', { p: true }], fig14Left: ['bretzFig14Left', {}], huque: ['huqueAloshBhoreFig3', {}], successiveLong: ['successiveI', { long: true, p: true }], fig2SideBySide: ['ent:maurerFig2', { sbs: true }] };
      const texts = {};
      for (const [title, tk] of [[T3, '106'], [T4, '120']]) for (const [k, [v, o]] of Object.entries(frames)) {
        const t = texts[`${k}-${tk}`] = await beamerOf(v, Object.assign({ title }, o));
        if (!t.includes(`\\begin{frame}{${title}}`)) { out += `${k}, ${tk} characters: no frame with that title. `; continue; }
        if (!t.includes(ROOM)) out += `${k}, ${tk} characters: not measured with its frame title. `;
        else if ((t.match(/\\resizebox\{!\}\{\\dimexpr/g) || []).length !== (t.match(/\\only<\d+>\{\\small /g) || []).length) out += `${k}, ${tk} characters: not every overlay scaled to fit. `;
      }
      /* review of 1.8.2: a frame the estimate leaves alone with a long title must fit too, so it is compiled below */
      texts['fixedP-106'] = await beamerOf('fixed', { title: T3, p: true });
      if (/mgsPic/.test(texts['fixedP-106'])) out += 'the fixed sequence with p-values and a 106-character title: measured (the check needs a frame that is not). ';
      const holmPlain = await beamerOf('holm', { p: true });
      if (/mgsPic/.test(holmPlain)) out += 'Holm with p-values and the default title: measured, as 1.8.1 did not. ';
      const succPlain = await beamerOf('successiveI', { long: true, p: true });
      if (!succPlain.includes(ROOM)) out += 'simple successive I with the default title: not measured with its frame title. ';
      /* compile where pdflatex and Metropolis are installed (not on the GitHub runner) */
      const cp = require('child_process'), fsm = require('fs'), os = require('os');
      let have = true; try { cp.execSync('kpsewhich beamerthememetropolis.sty', { stdio: 'pipe' }).toString().trim() || (have = false); } catch (e) { have = false; }
      if (have) {
        const dir = fsm.mkdtempSync(path.join(os.tmpdir(), 'mgs-title-'));
        const doc = (ar, t) => [`\\documentclass[aspectratio=${ar}]{beamer}`, '\\usetheme{metropolis}', '\\usepackage{tikz}', '\\usepackage{amssymb}', '\\usetikzlibrary{arrows.meta, shapes.geometric, positioning, backgrounds, fit}', '\\begin{document}', t, '\\end{document}'].join('\n');
        const run = (f, ar, t) => {
          fsm.writeFileSync(path.join(dir, f + '.tex'), doc(ar, t));
          try { cp.execSync(`pdflatex -interaction=nonstopmode -halt-on-error ${f}.tex`, { cwd: dir, stdio: 'ignore', timeout: 120000 }); } catch (e) { return { err: (fsm.existsSync(path.join(dir, f + '.log')) ? fsm.readFileSync(path.join(dir, f + '.log'), 'utf8').match(/^!.*$/m) || ['no log'] : ['no log'])[0] }; }
          return { log: fsm.readFileSync(path.join(dir, f + '.log'), 'utf8') };
        };
        for (const [k, t] of Object.entries(texts)) for (const ar of ['43', '169']) {
          const r = run(`${k}-${ar}`, ar, t);
          if (r.err) { out += `${k} on ${ar}: does not compile: ${r.err}. `; continue; }
          const over = r.log.match(/Overfull \\[hv]box \([\d.]+pt too (wide|high)\)/g) || [];
          if (over.length) out += `${k} on ${ar}: ${over.length} overfull boxes (${over[0]}). `;
        }
        /* review of 1.8.2: the same graph with two titles in one document keeps a scale for each (up to the candidate they shared one) */
        {
          const two = succPlain + '\n' + texts['successiveLong-120'];
          const ids = [...new Set(two.match(/mgsFit[0-9a-f]{8}/g) || [])];
          if (ids.length !== 2) out += `simple successive I with two titles: ${ids.length} names for the kept scale, not 2. `;
          for (const ar of ['43', '169']) {
            const r = run(`two-titles-${ar}`, ar, two);
            if (r.err) out += `two titles on ${ar}: does not compile: ${r.err}. `;
            else { const over = r.log.match(/Overfull \\[hv]box \([\d.]+pt too (wide|high)\)/g) || []; if (over.length) out += `two titles on ${ar}: ${over.length} overfull boxes (${over[0]}). `; }
          }
        }
        /* with the default title the room is 1.8.1's: the same slide as the frame with 1.8.1's room line */
        let haveBbox = true; try { cp.execSync('pdftotext -v', { stdio: 'pipe' }); } catch (e) { haveBbox = false; }
        if (haveBbox && succPlain.includes(ROOM)) {
          const room182 = succPlain.slice(succPlain.indexOf(ROOM)).split('\n').slice(0, 3).join('\n');
          const words = (name, t) => {
            const r = run(name, '43', t); if (r.err) return null;
            try { cp.execSync(`pdftotext -bbox ${name}.pdf ${name}.html`, { cwd: dir, stdio: 'ignore' }); } catch (e) { return null; }
            return [...fsm.readFileSync(path.join(dir, name + '.html'), 'utf8').matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</g)].map(w => w.slice(1).join(' '));
          };
          const a = words('succ-182', succPlain), b = words('succ-181', succPlain.replace(room182, ROOM181));
          if (!a || !b) out += 'simple successive I, default title: no PDF to compare. ';
          else if (a.length < 20 || a.join('\n') !== b.join('\n')) out += `simple successive I, default title: the slide differs from 1.8.1's room (${a.length} and ${b.length} words). `;
        }
        fsm.rmSync(dir, { recursive: true, force: true });
      }
    } finally { await c.close(); }
    if (out) return out;
  });
  /* 1.8.3: the size of ε. Families of 3, 3, 2 and 2 hypotheses tested in sequence with Holm inside each, as an ordinary
     graph with ε arrows (the structure of Grayling et al., 2027, Fig. 1E, p. 4). H4 is not significant. */
  await step('The size of ε (1.8.3): for families in sequence the Test tab names the hypothesis whose rejection depends on ε being 1/1000 (one, two, or one that is rejected only with a smaller ε), and the Power tab names the largest change, with the powers of 1.8.2 to the last trial; no line in What if, with Plain language, for a closed test, for a result that is out of date, when nothing depends on ε, with no ε, or once ε is set to 1/1000000000 under Variables, where the help says so', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const flat = t => t.replace(/\s+/g, ' ').replace(/^! /, '').trim();
    const line = async k => (await p.locator(`[data-warn="${k}"]`).allInnerTexts()).map(flat).join(' | ');
    const want = async (what, k, text) => { const got = await line(k); if (got !== text) out += `${what}: "${got}", not "${text}". `; };
    const tab = k => p.evaluate(x => setTab(x), k);
    const open = async id => { const d = p.locator('#' + id); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p.waitForTimeout(60); } };
    const runTest = async () => { await p.click('#tab-test [data-action="run"]'); await p.waitForFunction(() => T && T.done && !T.running && !animating && !ctRunning, null, { timeout: 60000 }); await p.waitForTimeout(100); };
    const pv = async (i, v) => { const box = '#tp-' + await p.evaluate(k => G.nodes[k].id, i); await p.fill(box, v); await p.press(box, 'Tab'); await p.waitForTimeout(80); };
    const rejected = async () => flat(await p.locator('#tab-test .r-ok').innerText()).replace(/^✓ Rejected: /, '');
    const runPower = async () => { await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 }); await p.waitForTimeout(60); };
    const setEps = async v => { await tab('graph'); await open('det-vars'); await p.fill('[data-var="ε"]', v); await p.press('[data-var="ε"]', 'Enter'); await p.waitForTimeout(150); };
    const TYPE = 'switch to Design mode and set ε to 1/1000000000 under Variables in the Graph tab.';
    const load = () => p.evaluate(() => {
      const fam = [[0, 1, 2], [3, 4, 5], [6, 7], [8, 9]], P = ['0.001', '0.002', '0.003', '0.2', '0.004', '0.005', '0.000002', '0.03', '0.04', '0.05'], edges = [];
      const nodes = P.map((q, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < 3 ? '1/3' : '0', x: 200 * (i % 3), y: 200 * Math.floor(i / 3), p: q, group: '' }));
      fam.forEach((A, k) => { const N = fam[k + 1]; for (const i of A) { for (const j of A) if (j !== i) edges.push(Object.assign({ from: String(i), to: String(j) }, N ? { weight: '0', expr: `(1-ε)/${A.length - 1}` } : { weight: `1/${A.length - 1}` })); if (N) for (const j of N) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${N.length}` }); } });
      loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges });
    });
    try {
      await load(); await p.waitForTimeout(200);
      /* the Variables help */
      const help = flat(await p.locator('#det-vars').textContent());
      if (!help.includes('For families tested in sequence, type a smaller ε, such as 1/1000000000.')) out += 'Variables: no sentence on families in sequence. ';
      /* the Test tab */
      await tab('test'); await want('Before the test', 'eps', ''); await runTest();
      if (await rejected() !== 'H1, H2, H3, H5, H6, H7') out += `ε = 1/1000 rejects ${await rejected()}. `;
      await want('One hypothesis', 'eps', `Warning: H7 is rejected only through the small share that ε passes on early. With a smaller ε it is not rejected. If H7 should wait for the hypotheses before it, ${TYPE}`);
      /* the box for ε is off in Test mode, so the line sends the user to Design first */
      await tab('graph'); await open('det-vars'); if (!(await p.locator('[data-var="ε"]').isDisabled())) out += 'The box for ε is on in Test mode. '; await tab('test');
      await p.check('#plainToggle'); await p.waitForTimeout(150); await want('Plain language', 'eps', '');
      await p.uncheck('#plainToggle'); await p.waitForTimeout(150); if (!(await line('eps')).includes('H7')) out += 'Plain language off again: no line. ';
      await pv(7, '0.000002'); await want('A p-value changed, no result yet', 'eps', ''); await runTest();
      await want('Two hypotheses', 'eps', `Warning: H7 and H8 are rejected only through the small share that ε passes on early. With a smaller ε they are not rejected. If they should wait for the hypotheses before them, ${TYPE}`);
      await pv(7, '0.03'); await pv(3, '0.02498'); await runTest();
      if (await rejected() !== 'H1, H2, H3, H5, H6, H7') out += `p = 0.02498 for H4 rejects ${await rejected()}. `;
      await want('The other way round', 'eps', `Warning: H4 is not rejected, but with a smaller ε it is. To treat ε as close to 0, ${TYPE}`);
      await pv(3, '0.2'); await pv(6, '0.01'); await runTest(); await want('Nothing depends on ε', 'eps', '');
      await pv(6, '0.000002');
      await p.click('[data-action="mode-whatif"]'); await p.waitForTimeout(150);
      for (let i = 0; i < 10; i++) { await p.locator('#tab-test [data-action="reject"]:not([disabled])').first().click(); await p.waitForFunction(() => !animating, null, { timeout: 8000 }); await p.waitForTimeout(40); }
      if (await p.evaluate(() => T.order.length) !== 10) out += 'What if did not reject all ten. ';
      await want('What if', 'eps', '');
      await p.click('[data-action="mode-p"]'); await p.waitForTimeout(150); await want('Use p-values again, no result yet', 'eps', '');
      await open('det-testtype'); await p.selectOption('#testType', 'simes'); await p.waitForTimeout(150); await runTest(); await want('Closed test with Simes', 'eps', '');
      await open('det-testtype'); await p.selectOption('#testType', 'bonferroni'); await p.waitForTimeout(150); await runTest(); if (!(await line('eps')).includes('H7')) out += 'Bonferroni again: no line. ';
      await p.click('#tab-test [data-action="exit-test"]'); await p.waitForTimeout(150);
      /* the Power tab: the counts are those of 1.8.2 (10,000 trials, seed 2009), and the line gives the largest change */
      await tab('power');
      await p.evaluate(() => { G.nodes.forEach((n, i) => { SIM.power[n.id] = i === 3 ? '50' : '90'; }); SIM.n = 10000; renderPowerPanel(); });
      await runPower();
      const was = { rej: [8656, 8621, 8664, 4373, 7030, 7039, 4527, 4519, 4063, 4064], any: 9484, all: 3947, total: 61556 };
      const got = await p.evaluate(() => { const t = SIM.result.tally; return { rej: [...t.rej], any: t.any, all: t.all, total: t.total }; });
      /* another browser's Math.log and Math.cos may move a trial or two */
      if (got.rej.some((x, i) => Math.abs(x - was.rej[i]) > 2) || Math.abs(got.any - was.any) > 2 || Math.abs(got.all - was.all) > 2 || Math.abs(got.total - was.total) > 10) out += `Powers changed: ${JSON.stringify(got)}. `;
      const power = async (what, name, now, small) => {
        const t = await line('eps-power'), m = t.match(/^Warning: The size of ε changes these powers\. (.+) has ([\d.]+)% now and about ([\d.]+)% with a smaller ε\. If ε stands for almost nothing, as for families tested in sequence, (switch to Design mode and )?set ε to 1\/1000000000 under Variables in the Graph tab\.$/);
        if (!m) out += `${what}: "${t}". `;
        else if (m[1] !== name || Math.abs(m[2] - now) > 0.11 || Math.abs(m[3] - small) > 0.11) out += `${what}: ${m[1]} ${m[2]} ${m[3]}, not ${name} ${now} ${small}. `;
        else if (!!m[4] !== await p.evaluate(() => mode === 'test')) out += `${what}: "${m[4] || 'set ε'}" is wrong for this mode. `;
      };
      await power('Power', 'H8', 45.2, 41.5);
      await p.click('#modeTest'); await p.waitForTimeout(150); await tab('power'); await power('Power in Test mode', 'H8', 45.2, 41.5); await p.click('#modeDesign'); await p.waitForTimeout(150); await tab('power');
      /* the success rule: any of H7 and H8, 42.5% in Table 1, p. 5 (its fourth strategy, H4 at 50% power) */
      await p.evaluate(() => { SIM.success = { rule: 'any', ids: [G.nodes[6].id, G.nodes[7].id] }; renderPowerPanel(); });
      await want('Power out of date', 'eps-power', ''); await runPower();
      await power('Power with a success rule', 'Success (any of H7, H8)', 48.4, 42.2);
      await p.evaluate(() => { SIM.success = { rule: 'any', ids: [] }; renderPowerPanel(); }); await runPower();
      /* ε set small under Variables: no lines, and H7 waits for H4 */
      await setEps('1/1000000000'); await tab('power'); await want('ε changed, power out of date', 'eps-power', ''); await runPower(); await want('Power with a small ε', 'eps-power', '');
      await tab('test'); await runTest(); await want('Test with a small ε', 'eps', '');
      if (await rejected() !== 'H1, H2, H3, H5, H6') out += `ε = 1/1000000000 rejects ${await rejected()}. `;
      await p.click('#tab-test [data-action="exit-test"]'); await p.waitForTimeout(150);
      /* a share of 1/2 called ε is a choice, not "close to 0" */
      await setEps('1/2'); await tab('power'); await runPower(); await want('Power with ε = 1/2', 'eps-power', '');
      if (await p.evaluate(() => SIM.result.eps) !== null) out += 'ε = 1/2 was compared with a small ε. ';
      /* templates: with ε but no change worth a line, and with no ε */
      for (const [k, has] of [['improvedParallel', true], ['holm', false]]) {
        await p.selectOption('#templateSelect', k); await p.waitForTimeout(200); await tab('power'); await runPower(); await want(`Template ${k}`, 'eps-power', '');
        const e = await p.evaluate(() => SIM.result.eps && SIM.result.eps.n); if (has ? !e : e !== null) out += `Template ${k}: ${e} trials compared. `;
      }
    } finally { await c.close(); }
    if (out) return out;
  });
  /* 1.8.3: graphicalMCP 0.3.1 (CRAN, 8 December 2026) */
  await step('graphicalMCP 0.3.1 (1.8.3): About gives version 0.3.1 (2026) in the reference and under "Not covered", and lists Grayling et al. (2027) with its doi; the Sample size R code says that before 0.3.1 graphicalMCP does not finish at a power of exactly 1, and still keeps the power below 1', async () => {
    const { c, p } = await page144({}); let out = '';
    try {
      await p.click('#versionBtn'); await p.waitForTimeout(150);
      const about = await p.evaluate(() => { const t = s => (document.querySelector(s) || { textContent: '' }).textContent.replace(/\s+/g, ' '); return { ref: t('#ref-graphicalMCP'), gray: t('#ref-Grayling2027'), tips: [...document.querySelectorAll('ul.tips li')].map(x => x.textContent).find(x => x.startsWith('Not covered')) || '' }; });
      if (!about.ref.includes('Brockmann E (2026)') || !about.ref.includes('R package version 0.3.1.')) out += `the reference: "${about.ref.slice(0, 160)}". `;
      if (!about.tips.includes('graphicalMCP (version 0.3.1) tests a graph at each look')) out += 'Not covered does not name 0.3.1. ';
      if (!/^Grayling M, Jörgens S, Li S, .*\(2027\)\. .*Pharmaceutical Statistics 26:e70164\. doi:10\.1002\/pst\.70164/.test(about.gray)) out += `Grayling et al.: "${about.gray.slice(0, 160)}". `;
      await p.keyboard.press('Escape'); await p.waitForTimeout(100);
      await p.evaluate(() => { loadGraph(generatedTemplate('holm', 2)); SIM.n = 2000; G.nodes.forEach(n => { SS.d[n.id] = '0.5'; }); setTab('power'); runSampleSize(); });
      await p.waitForFunction(() => !SS.run && SS.result, null, { timeout: 60000 });
      const code = await p.evaluate(() => ssRCode(SS.result));
      if (!code.includes('pmin() keeps it below 1:\n# before 0.3.1, graphicalMCP does not finish its Bonferroni test at exactly 1.\n') || !code.includes('power_marginal = pmin(pnorm(d * sqrt(n * f) - qnorm(1 - alpha)), 1 - 1e-12)')) out += `the R code: "${(code.match(/# graph_calculate_power\(\)[\s\S]{0,260}/) || [''])[0]}". `;
      if (/0\.3\.0/.test(code + about.ref + about.tips)) out += '0.3.0 is still named. ';
    } finally { await c.close(); }
    if (out) return out;
  });
  await step('The size of ε after the review (1.8.3): a p-value of 1e-20 is caught too, with 1e-30 as the value to set, and then the hypothesis waits; "Replace variables with their values" takes both lines away and Undo brings them back; a label with HTML is shown as typed in both lines and a new name shows at once; ε in an initial weight has its own sentence; with 1-ε on one arrow and 0.001 on another there is no line and no error; the Power line gives the largest change, a fall or a rise, from 0.5 points, and 100,000 trials compare the first 10,000; improved fallback II for four has the same powers at every size of ε, with no line, and with 15 hypotheses listed from last to first there is no line either', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const flat = t => t.replace(/\s+/g, ' ').replace(/^! /, '').trim();
    const line = async k => (await p.locator(`[data-warn="${k}"]`).allInnerTexts()).map(flat).join(' | ');
    const want = async (what, k, text) => { const got = await line(k); if (got !== text) out += `${what}: "${got}", not "${text}". `; };
    const tab = k => p.evaluate(x => setTab(x), k);
    const open = async id => { const d = p.locator('#' + id); if (!(await d.evaluate(x => x.open))) { await d.locator('summary').click(); await p.waitForTimeout(60); } };
    const runTest = async () => { await tab('test'); await p.click('#tab-test [data-action="run"]'); await p.waitForFunction(() => T && T.done && !T.running && !animating, null, { timeout: 60000 }); await p.waitForTimeout(80); };
    const design = async () => { await p.click('#modeDesign'); await p.waitForTimeout(100); };
    const runPower = async () => { await tab('power'); await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 }); await p.waitForTimeout(60); };
    const setEps = async v => { await tab('graph'); await open('det-vars'); await p.fill('[data-var="ε"]', v); await p.press('[data-var="ε"]', 'Enter'); await p.waitForTimeout(120); };
    const rejected = async () => flat(await p.locator('#tab-test .r-ok').innerText()).replace(/^✓ Rejected: /, '');
    const EARLY = (h, to) => `Warning: ${h} is rejected only through the small share that ε passes on early. With a smaller ε it is not rejected. If ${h} should wait for the hypotheses before it, switch to Design mode and set ε to ${to} under Variables in the Graph tab.`;
    const load = p7 => p.evaluate(p7 => {
      const fam = [[0, 1, 2], [3, 4, 5], [6, 7], [8, 9]], P = ['0.001', '0.002', '0.003', '0.2', '0.004', '0.005', p7, '0.03', '0.04', '0.05'], edges = [];
      const nodes = P.map((q, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < 3 ? '1/3' : '0', x: 200 * (i % 3), y: 200 * Math.floor(i / 3), p: q, group: '' }));
      fam.forEach((A, k) => { const N = fam[k + 1]; for (const i of A) { for (const j of A) if (j !== i) edges.push(Object.assign({ from: String(i), to: String(j) }, N ? { weight: '0', expr: `(1-ε)/${A.length - 1}` } : { weight: `1/${A.length - 1}` })); if (N) for (const j of N) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${N.length}` }); } });
      loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges });
      G.nodes.forEach((n, i) => { SIM.power[n.id] = i === 3 ? '50' : '90'; }); SIM.n = 10000;
    }, p7);
    const small = (nodes, edges, pw) => p.evaluate(([nodes, edges, pw]) => { loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: nodes.map(([label, w, q], i) => ({ id: String(i), label, weight: /ε/.test(w) ? '0' : w, wexpr: /ε/.test(w) ? w : undefined, p: q, x: 200 * i, y: 0 })), edges: edges.map(([a, b, x]) => Object.assign({ from: String(a), to: String(b) }, /ε/.test(x) ? { weight: '0', expr: x } : { weight: x })) }); G.nodes.forEach(n => { SIM.power[n.id] = pw; }); SIM.n = 10000; }, [nodes, edges, pw]);
    try {
      /* a p-value so small that ε = 1/1000000000 passes it early too */
      await load('1e-20'); await runTest(); await want('H7 at 1e-20', 'eps', EARLY('H7', '1e-30'));
      await design(); await setEps('1/1000000000'); await runTest(); await want('H7 at 1e-20 with ε at 1/1000000000', 'eps', EARLY('H7', '1e-30'));
      await design(); await setEps('1e-30'); await runTest(); await want('ε at 1e-30', 'eps', '');
      if (await rejected() !== 'H1, H2, H3, H5, H6') out += `ε = 1e-30 rejects ${await rejected()}. `;
      await design();
      /* Replace variables with their values, and Undo */
      await load('0.000002'); await runTest(); await want('Before Replace', 'eps', EARLY('H7', '1/1000000000'));
      await design(); await runPower(); const was = await line('eps-power'); if (!/^Warning: The size of ε changes these powers\. H8 has/.test(was)) out += `Power before Replace: "${was}". `;
      await tab('graph'); await open('det-vars'); await p.click('[data-action="vars-fix"]'); await p.waitForTimeout(150);
      await tab('power'); await want('Power after Replace', 'eps-power', ''); if (await p.locator('#tab-power .stale').count()) out += 'Replace made the powers out of date. ';
      await runTest(); await want('After Replace', 'eps', ''); if (await rejected() !== 'H1, H2, H3, H5, H6, H7') out += 'Replace changed the result. ';
      await design(); await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
      if (!(await p.evaluate(() => Object.keys(G.vars).join())).includes('ε')) out += 'Undo did not bring ε back. ';
      await tab('power'); await want('Power after Undo', 'eps-power', was); await runTest(); await want('After Undo', 'eps', EARLY('H7', '1/1000000000'));
      /* names: HTML as typed, and a new name at once */
      await p.evaluate(() => { G.nodes[6].label = '<b>x</b> & y'; G.nodes[7].label = '<i>z</i>'; renderAll(); }); await want('A new name with HTML', 'eps', EARLY('<b>x</b> & y', '1/1000000000'));
      if (await p.locator('[data-warn="eps"] b').count() !== 1) out += 'the label is written into the Test line as HTML. ';
      await design(); await runPower(); if (!/changes these powers\. <i>z<\/i> has/.test(await line('eps-power')) || await p.locator('[data-warn="eps-power"] i').count()) out += `Power line with an HTML label: "${await line('eps-power')}". `;
      /* 100,000 trials: the first 10,000 are compared, as with 10,000 trials */
      const e1 = await p.evaluate(() => JSON.stringify([SIM.result.eps.n, SIM.result.eps.at.map(a => [a.to, a.d])]));
      await p.evaluate(() => { SIM.n = 100000; renderPowerPanel(); }); await runPower();
      const e2 = await p.evaluate(() => JSON.stringify([SIM.result.eps.n, SIM.result.eps.at.map(a => [a.to, a.d])])); if (e1 !== e2 || !e1.startsWith('[10000,')) out += `100,000 trials compare ${e2.slice(0, 80)}, not ${e1.slice(0, 80)}. `;
      /* which change, and from what size: made-up results for the same graph */
      const made = (d9, d30, s) => p.evaluate(([d9, d30, s]) => epsPowerLine({ labels: ['A', 'B', 'C'], successText: 'any of A, B', tally: { n: 10000, rej: [5000, 6000, 7000], custom: 8000 }, eps: { n: 10000, success: s != null, sig: epsSig(), at: [{ to: '1/1000000000', d: d9, s: s || 0 }, { to: '1e-30', d: d30, s: s || 0 }] } }).replace(/<[^>]*>/g, ''), [d9, d30, s]);
      for (const [what, a, re] of [['a change of 0.49 points', [[49, 0, 0], [49, 0, 0]], /^$/], ['a change of 0.5 points', [[50, 0, 0], [50, 0, 0]], /A has 50\.0% now and about 49\.5% with a smaller ε.* set ε to 1\/1000000000 /], ['a rise larger than a fall', [[100, -300, 0], [100, -300, 0]], /B has 60\.0% now and about 63\.0% /], ['a fall larger than a rise', [[0, -100, 300], [0, -100, 300]], /C has 70\.0% now and about 67\.0% /], ['the success rule', [[60, 0, 0], [60, 0, 0], 400], /Success \(any of A, B\) has 80\.0% now and about 76\.0% /], ['1/1000000000 not small enough', [[100, 0, 0], [400, 0, 0]], /A has 50\.0% now and about 46\.0% .* set ε to 1e-30 /]]) { const t = await made(...a); if (!re.test(t)) out += `Power line for ${what}: "${t}". `; }
      /* ε in an initial weight: nothing is passed on early */
      await small([['H1', '1-ε', '0.5'], ['H2', 'ε', '0.00001']], [[1, 0, '1'], [0, 1, '1']], '80'); await runTest();
      await want('ε in an initial weight', 'eps', 'Warning: H2 is rejected, but with a smaller ε it is not. To treat ε as close to 0, switch to Design mode and set ε to 1/1000000000 under Variables in the Graph tab.'); await design();
      /* 1-ε on one arrow and the number 0.001 on another: with a smaller ε the row would add up to more than 1 */
      await small([['H1', '1', '0.001'], ['H2', '0', '0.03'], ['H3', '0', '0.00001']], [[0, 1, '1-ε'], [0, 2, '0.001'], [1, 2, '1'], [2, 1, '1']], '80'); await runTest(); await want('A number in place of ε', 'eps', ''); await design(); await runPower(); await want('A number in place of ε, power', 'eps-power', '');
      if (await p.evaluate(() => SIM.result.eps) !== null) out += 'the copy whose row adds up to more than 1 was used. ';
      /* improved fallback II for four: the level goes back to H1, and the powers do not depend on ε (review, finding 1) */
      const pw = {};
      for (const v of ['1/1000', '1/1000000000', '1e-30']) {
        await small([['H1', '1/4', ''], ['H2', '1/4', ''], ['H3', '1/4', ''], ['H4', '1/4', '']], [[0, 1, '1'], [1, 0, '1-ε'], [1, 2, 'ε'], [2, 0, '1-ε'], [2, 3, 'ε'], [3, 0, '1']], '80');
        if (v !== '1/1000') await setEps(v);
        await runPower(); await want(`Improved fallback II, ε = ${v}`, 'eps-power', ''); pw[v] = await p.evaluate(() => [...SIM.result.tally.rej].join());
      }
      if (new Set(Object.values(pw)).size !== 1 || Math.abs(pw['1/1000'].split(',')[3] - 6930) > 15) out += `Improved fallback II: ${JSON.stringify(pw)}. `;
      /* 15 hypotheses: at 1e-30 the quick arithmetic runs out of small numbers and loses 0.6 points. No line comes of that */
      const M = 15, back = i => M - 1 - i, chain = [[back(0), back(1), '1']]; for (let i = 1; i < M; i++) { chain.push([back(i), back(0), i === M - 1 ? '1' : '1-ε']); if (i < M - 1) chain.push([back(i), back(i + 1), 'ε']); }
      await small(Array.from({ length: M }, (_, i) => ['H' + (i + 1), '1/15', '']), chain, '80'); await runPower(); await want('Improved fallback II for 15, last to first', 'eps-power', '');
      if (await p.evaluate(() => { const a = SIM.result.eps.at; return a.map(x => String(x.to)).join() !== '1/1000000000,1e-30,null' || !a[1].d.some(x => x >= 50) || a[2].d.some(x => Math.abs(x) > 2); })) out += `15 hypotheses: ${await p.evaluate(() => JSON.stringify(SIM.result.eps.at.map(a => [a.to, a.d.join()])))}. `; /* 1.8.5 */
    } finally { await c.close(); }
    if (errs.length) out += `page errors ${JSON.stringify([...new Set(errs)].slice(0, 2))}. `;
    if (out) return out;
  });
  /* 1.8.4: the size of ε in the Sample size section. Families of 6, 2 and 2 hypotheses tested in sequence with Holm inside
     each (the third strategy in Grayling et al., 2027, Fig. 1, p. 4), effect 0.3 for each hypothesis and 0.2 for H4 */
  const ssEpsPage = async p => {
    const flat = t => t.replace(/\s+/g, ' ').replace(/^! /, '').trim(), x = { flat };
    x.line = async () => (await p.locator('[data-warn="eps-ss"]').allInnerTexts()).map(flat).join(' | ');
    x.tab = k => p.evaluate(v => setTab(v), k);
    x.open = async id => { const d = p.locator('#' + id); if (!(await d.evaluate(e => e.open))) { await d.locator('summary').first().click(); await p.waitForTimeout(60); } };
    x.box = async (sel, v) => { await p.fill(sel, v); await p.press(sel, 'Tab'); await p.waitForTimeout(60); };
    x.find = async () => { await p.click('#tab-power [data-action="ss-run"]'); await p.waitForFunction(() => !SS.run && (SS.result || SS.error), null, { timeout: 60000 }); await p.waitForTimeout(60); };
    x.eps = async v => { await x.tab('graph'); await x.open('det-vars'); await p.fill('[data-var="ε"]', v); await p.press('[data-var="ε"]', 'Enter'); await p.waitForTimeout(120); await x.tab('power'); };
    /* the families with the given sizes, their effects typed into the boxes, and success = any (or all) of the hypotheses at late */
    x.load = async (sizes, d, sims, late, rho = '0.5', rule = 'any') => {
      await p.evaluate(([sizes, sims, rho]) => {
        let k = 0; const fam = sizes.map(m => Array.from({ length: m }, () => k++)), edges = [], nodes = [];
        fam.forEach((A, f) => { A.forEach((i, j) => nodes.push({ id: String(i), label: 'H' + (i + 1), weight: f ? '0' : `1/${A.length}`, x: 160 * j, y: 200 * f })); const N = fam[f + 1]; for (const i of A) { for (const j of A) if (j !== i) edges.push(Object.assign({ from: String(i), to: String(j) }, N ? { weight: '0', expr: `(1-ε)/${A.length - 1}` } : { weight: `1/${A.length - 1}` })); if (N) for (const j of N) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${N.length}` }); } });
        loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes, edges }); SIM.n = sims; SIM.rho = rho; SS.ratio = '1'; SS.target = '80';
      }, [sizes, sims, rho]);
      await x.tab('power'); await x.open('det-ss'); await p.waitForTimeout(80);
      for (let i = 0; i < d.length; i++) await x.box('#ssd-' + await p.evaluate(k => G.nodes[k].id, i), d[i]);
      await p.evaluate(([late, rule]) => { SIM.success = { rule, ids: late.map(i => G.nodes[i].id) }; renderPowerPanel(); }, [late, rule]);
    };
    x.n = () => p.evaluate(() => SS.result && SS.result.r.n);
    return x;
  };
  const SIX = ['0.3', '0.3', '0.3', '0.2', '0.3', '0.3', '0.3', '0.3', '0.3', '0.3'];
  await step('The size of ε in the Sample size section (1.8.4): for families of 6, 2 and 2 in sequence, with 80% power to reject H7 or H8, it finds 340 per group and warns that a smaller ε gives 414; with ε set to 1/1000000000 it finds 414 and gives no warning; the warning sits between the facts and the table and fits a narrow screen; it says "on control" for unequal groups and "switch to Design mode" in Test mode; it goes when the result is out of date, for a closed test, after "Replace variables with their values" and when nothing depends on ε; the R code and the SAP text give the first number as before. Where effects differ it names the value that is small enough: 495, then 1,307 with 1e-30, also when 1/1000000000 is typed (957), and 458, then 883 with 1e-30 for 16 hypotheses. Where neither value is, it gives the number for "almost nothing" alone: 346, then 1,206 for 14 hypotheses, or a target that is never reached', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const x = await ssEpsPage(p), near = (a, n) => Math.abs(a - n) <= Math.max(1, 0.002 * n); /* another browser's Math.log and Math.cos may move a trial or two */
    const want = async (what, text) => { const got = await x.line(); if (got !== text) out += `${what}: "${got}", not "${text}". `; };
    /* the final warning: where = "per group" or "on control", set = the words before "set ε" */
    const num = v => +v.replace(/,/g, ''), both = async (what, a, b, where = 'per group', set = '', to = '1/1000000000') => {
      const t = await x.line(), m = t.match(/^Warning: The size of ε changes this number\. It is ([\d,]+) (per group|on control) now, and ([\d,]+) with a smaller ε\. If ε stands for almost nothing, as for families tested in sequence, (switch to Design mode and )?set ε to (\S+) under Variables in the Graph tab and search again\.$/), n = await x.n();
      if (!m || num(m[1]) !== n || !near(num(m[1]), a) || !near(num(m[3]), b) || m[2] !== where || (m[4] || '') !== set || m[5] !== to) out += `${what}: ${n} and "${t}". `;
    };
    /* no typed value is small enough: the number for "almost nothing", or null for a target that is not reached */
    const alone = async (what, a, b) => {
      const t = await x.line(), m = t.match(/^Warning: The size of ε changes this number\. It is ([\d,]+) per group now\. If ε stands for almost nothing, as for families tested in sequence, (?:it is ([\d,]+)|the target is not reached with up to 1,000,000)\.$/), n = await x.n();
      if (!m || num(m[1]) !== n || !near(n, a) || (b === null ? m[2] !== undefined : !m[2] || !near(num(m[2]), b))) out += `${what}: ${n} and "${t}". `;
    };
    try {
      await x.load([6, 2, 2], SIX, 10000, [6, 7]); await want('Before a search', ''); await x.find(); await both('ε = 1/1000', 340, 414);
      const place = await p.evaluate(() => { const w = document.querySelector('[data-warn="eps-ss"]').parentElement; return [w.previousElementSibling.tagName, w.nextElementSibling.tagName, w.closest('details').id].join(); });
      if (place !== 'DL,TABLE,det-ss') out += `the warning is at ${place}. `;
      /* the R code and the SAP text are about the graph as it is */
      const same = await p.evaluate(() => { const R = SS.result, S = Object.assign({}, R, { eps: null }), a = [ssRCode(R), JSON.stringify(ssForSap())]; SS.result = S; const b = [ssRCode(S), JSON.stringify(ssForSap())]; SS.result = R; return [a[0] === b[0], a[1] === b[1], JSON.parse(a[1]).n, JSON.stringify(sapText(G)).includes("smaller ε")]; });
      if (!same[0] || !same[1] || !near(same[2], 340) || same[3]) out += `R code and SAP text: ${JSON.stringify(same)}. `;
      await p.setViewportSize({ width: 360, height: 700 }); await p.waitForTimeout(150);
      const fits = await p.evaluate(() => { const w = document.querySelector('[data-warn="eps-ss"]'), a = w.getBoundingClientRect(), t = $('tab-power').getBoundingClientRect(); return a.width > 200 && a.left >= t.left - 0.5 && a.right <= t.right + 0.5 && document.documentElement.scrollWidth <= innerWidth + 1; });
      if (!fits) out += 'the warning does not fit at 360 px. ';
      await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(100);
      /* Test mode, where the box for ε is off */
      await p.click('#modeTest'); await p.waitForTimeout(150); await x.tab('power'); await both('Test mode', 340, 414, 'per group', 'switch to Design mode and '); await p.click('#modeDesign'); await p.waitForTimeout(150); await x.tab('power'); await both('Design mode again', 340, 414);
      /* out of date, and back */
      await x.box('#ss-target', '85'); await want('The target changed', ''); await x.box('#ss-target', '80'); await both('The target as it was', 340, 414);
      await x.box('#ss-ratio', '2'); await want('The ratio changed', ''); await x.find(); await both('Two on treatment for each on control', 255, 311, 'on control'); await x.box('#ss-ratio', '1');
      /* what the warning says to do */
      await x.eps('1/1000000000'); await want('ε changed, not searched again', ''); await x.find(); await want('ε = 1/1000000000', ''); if (!near(await x.n(), 414)) out += `ε = 1/1000000000 gives ${await x.n()}. `;
      await x.eps('1/1000'); await x.find(); await both('ε = 1/1000 again', 340, 414);
      /* Replace variables with their values: the numbers are the same, and there is no ε left to set */
      await x.tab('graph'); await x.open('det-vars'); await p.click('[data-action="vars-fix"]'); await p.waitForTimeout(150); await x.tab('power'); await want('After Replace', '');
      await x.find(); await want('A search after Replace', ''); if (!near(await x.n(), 340)) out += `after Replace ${await x.n()}. `;
      /* a closed test: no comparison */
      await x.load([2, 2], ['0.3', '0', '0.3', '0.3'], 2000, [2, 3]); await x.find(); if (!/^Warning: The size of ε changes this number\./.test(await x.line())) out += `families of 2 and 2: "${await x.line()}". `;
      await p.evaluate(() => { G.test.type = 'simes'; renderAll(); }); await want('The test changed', ''); await p.evaluate(() => { const own = sampleSizeEpsJob; window.sampleSizeEpsJob = (...a) => { window.least = a[2]; return own(...a); }; }); await x.find(); await want('Closed test with Simes', ''); if (await p.evaluate(() => SS.result.eps !== null || epsSmallGraphs().length || window.least !== null)) out += 'a closed test was compared. ';
      /* effects that differ (review of 1.8.4): the value named is small enough at the number it gives, and a search with it
         gives that number and no warning */
      await x.load([2, 2], ['0.4', '0.11', '0.38', '0.31'], 10000, [2, 3], '0.3', 'all'); await x.find(); await both('Effects that differ', 495, 1307, 'per group', '', '1e-30');
      await x.eps('1/1000000000'); await x.find(); await both('Effects that differ, ε = 1/1000000000', 957, 1307, 'per group', '', '1e-30');
      await x.eps('1e-30'); await x.find(); await want('Effects that differ, ε = 1e-30', ''); if (!near(await x.n(), 1307)) out += `ε = 1e-30 gives ${await x.n()}. `;
      /* 16 hypotheses: 1e-30 is tried here too. The Power tab compares with 1/1000000000 alone above 12 */
      await x.load([6, 5, 5], '0.17 0.18 0.28 0.28 0.28 0.31 0.25 0.15 0.29 0.4 0.18 0.19 0.24 0.37 0.38 0.37'.split(' '), 10000, [14, 15], '0.3'); await x.find(); await both('16 hypotheses', 458, 883, 'per group', '', '1e-30');
      /* 14 hypotheses: neither 1/1000000000 (687 per group) nor 1e-30 is small enough */
      await x.load([5, 5, 4], '0.34 0.27 0.39 0.16 0.18 0.44 0.13 0.14 0.33 0.22 0.39 0.3 0.45 0.41'.split(' '), 10000, [12, 13], '0'); await x.find(); await alone('14 hypotheses', 346, 1206);
      await x.eps('1/1000000000'); await x.find(); await alone('14 hypotheses, ε = 1/1000000000', 687, 1206);
      /* H3 has a tiny effect, and H1, before it, has none: only the share that ε passes on early can reach H3 */
      await x.load([2, 1], ['0', '0.3', '0.01'], 2000, [2]); await x.find(); if ((await x.n()) < 1e5) out += `a tiny effect: ${await x.n()}. `; await alone('No effect before', await x.n(), null);
      /* templates: with ε but no other number, and with no ε */
      for (const k of ['improvedParallel', 'holm']) {
        await p.selectOption('#templateSelect', k); await p.waitForTimeout(200); await p.evaluate(() => { G.nodes.forEach(n => { SS.d[n.id] = '0.3'; }); SIM.success = { rule: 'any', ids: [] }; SIM.n = 2000; setTab('power'); renderPowerPanel(); });
        await x.find(); await want(`Template ${k}`, ''); if (await p.evaluate(() => !SS.result.r.reached || SS.result.eps !== null)) out += `Template ${k}: ${await p.evaluate(() => JSON.stringify([SS.error, SS.result && SS.result.eps]))}. `;
      }
    } finally { await c.close(); }
    if (out) return out;
  });
  await step('The second search in the Sample size section (1.8.4), 100,000 trials: the number is on the page while the search with a smaller ε goes on, and the warning says so; a value being typed into a box then stays, with the focus, when that search ends, and is stored on Tab; a change of an input, or of the number of simulations, ends that search and brings the notice that the result is out of date; Stop keeps the number, and the warning says that the check or the search was stopped, also while a search for another target runs; a graph with no ε has one search only', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const x = await ssEpsPage(p), again = () => p.waitForFunction(() => SS.run && SS.run.job.phase === 'again' && SS.result && document.querySelector('[data-warn="eps-ss"]'), null, { timeout: 60000 });
    /* the page as it stands, in one go: the search is still running */
    const now = () => p.evaluate(() => ({ run: !!SS.run, n: SS.result && SS.result.r.n, facts: (document.querySelector('#det-ss dl.facts dd') || {}).textContent, line: ((document.querySelector('[data-warn="eps-ss"]') || {}).innerText || '').replace(/\s+/g, ' ').replace(/^! /, '').trim(), prog: $('ssProgress').textContent, title: document.querySelector('#det-ss > summary .sum-note').textContent, btn: [...document.querySelectorAll('#det-ss [data-action="ss-run"], #det-ss [data-action="ss-stop"]')].map(b => b.textContent + (b.disabled ? ' (off)' : '')).join() }));
    try {
      await x.load([6, 2, 2], SIX, 100000, [6, 7]); await p.click('#tab-power [data-action="ss-run"]');
      const first = await p.evaluate(() => $('ssProgress').textContent); if (!/^Searching: \d+% done$/.test(first)) out += `the first search says "${first}". `;
      await again(); let s = await now();
      if (!s.run || s.facts !== `${s.n} per group` || s.line !== `Warning: The size of ε can change this number. It is ${s.n} per group now. The number with a smaller ε is being worked out.` || !/^Searching with a smaller ε: \d+% done$/.test(s.prog) || s.btn !== 'Searching… (off),Stop' || s.title !== 'searching') out += `while the second search runs: ${JSON.stringify(s)}. `;
      /* type into a box, and wait for the end with the box open */
      const box = '#ssd-' + await p.evaluate(() => G.nodes[3].id); await p.focus(box); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('0.2');
      const typing = await p.evaluate(() => !!SS.run); await p.keyboard.type('75');
      await p.waitForFunction(() => !SS.run, null, { timeout: 60000 }); await p.waitForTimeout(60); s = await now();
      const kept = await p.evaluate(b => [document.activeElement === document.querySelector(b), document.querySelector(b).value], box);
      if (!typing) out += 'the second search ended before the typing: no test. ';
      if (!kept[0] || kept[1] !== '0.275') out += `what was typed: ${JSON.stringify(kept)}. `;
      if (!new RegExp(`^Warning: The size of ε changes this number\\. It is ${s.n} per group now, and 41[345] with a smaller ε\\.`).test(s.line) || s.prog !== '' || s.btn !== 'Find the sample size' || s.title !== `${s.n} per group`) out += `after both searches: ${JSON.stringify(s)}. `;
      await p.keyboard.press('Tab'); await p.waitForTimeout(100);
      if (await p.evaluate(() => SS.d[G.nodes[3].id]) !== '0.275' || await x.line() !== '' || !(await p.locator('#det-ss .stale').count())) out += 'the typed value is not stored, or the result is not out of date. ';
      /* the panel drawn afresh is the same as the one whose parts were changed one by one */
      await x.box(box, '0.2'); if (await x.line() !== s.line) out += `drawn afresh: "${await x.line()}", not "${s.line}". `;
      await p.click('#tab-power [data-action="ss-run"]'); await again(); await p.waitForFunction(() => !SS.run, null, { timeout: 60000 });
      const same = await p.evaluate(() => { const a = $('tab-power').innerHTML; renderPowerPanel(); const z = $('tab-power').innerHTML; if (a === z) return ''; let i = 0; while (a[i] === z[i]) i++; return `"${a.slice(i - 40, i + 60)}", drawn afresh "${z.slice(i - 40, i + 60)}"`; });
      if (same) out += `after the second search the panel is ${same}. `;
      /* another input changed during the second search: that search ends, the result is out of date, and typing goes on */
      const STOPPED = n => `Warning: The size of ε can change this number. It is ${n} per group now. The search with a smaller ε was stopped. Search again to see that number.`, stale = () => p.evaluate(() => document.querySelectorAll('#det-ss .stale').length), find = () => p.click('#tab-power [data-action="ss-run"]');
      for (const [what, change, back] of [['the target', () => x.box('#ss-target', '81'), () => x.box('#ss-target', '80')], ['Simulations', () => p.selectOption('#sim-n', '10000'), () => p.selectOption('#sim-n', '100000')]]) {
        await find(); await again(); const during = await p.evaluate(() => !!SS.run); await change(); await p.waitForFunction(() => !SS.run, null, { timeout: 1500 }).catch(() => { out += `${what} changed: the second search goes on. `; });
        await p.focus(box); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('0.4'); await p.waitForTimeout(150); s = await now();
        const still = await p.evaluate(b => [document.activeElement === document.querySelector(b), document.querySelector(b).value, SS.d[G.nodes[3].id]], box);
        if (!during || JSON.stringify(still) !== '[true,"0.4","0.2"]' || await stale() !== 1 || s.line !== '' || s.prog !== '' || s.btn !== 'Find the sample size' || s.title !== `${s.n} per group`) out += `${what} changed: ${JSON.stringify([during, still, await stale(), s])}. `;
        await x.box(box, '0.2'); await back(); await p.evaluate(() => renderPowerPanel()); s = await now(); if (await stale() !== 0 || s.line !== STOPPED(s.n)) out += `${what} as it was: ${JSON.stringify([await stale(), s.line])}. `;
      }
      /* Stop in the second search */
      await find(); await again(); await p.waitForTimeout(60); await p.click('#tab-power [data-action="ss-stop"]'); await p.waitForTimeout(150); s = await now();
      if (s.run || !s.n || s.facts !== `${s.n} per group` || s.line !== STOPPED(s.n) || s.prog !== '' || s.btn !== 'Find the sample size' || s.title !== `${s.n} per group`) out += `after Stop: ${JSON.stringify(s)}. `;
      /* Stop in the first search: the last result stays, as before */
      const was = JSON.stringify(s); await find(); await p.waitForTimeout(60); const early = await p.evaluate(() => SS.run && SS.run.job.phase); await p.click('#tab-power [data-action="ss-stop"]'); await p.waitForTimeout(100);
      if (early === 'search' && JSON.stringify(await now()) !== was) out += `Stop in the first search: ${JSON.stringify(await now())}. `;
      /* a search for another target runs, and then the target is as it was: the stopped search is not the one going on */
      await x.box('#ss-target', '85'); await find(); await x.box('#ss-target', '80'); s = await now(); if (!s.run || s.line !== STOPPED(s.n)) out += `while a search for 85% runs: ${JSON.stringify(s)}. `; await p.click('#tab-power [data-action="ss-stop"]'); await p.waitForTimeout(100);
      /* Stop in the check between the two searches: the number stays, and the warning says that the check was stopped */
      const mid = await p.evaluate(async () => { runSampleSize(); const seen = []; for (;;) { const k = SS.run && SS.run.job.phase; if (k !== seen[seen.length - 1]) seen.push(k); if (!SS.run || (k === 'check' && SS.result.of === SS.run)) break; await new Promise(r => setTimeout(r, 0)); } const say = () => [$('ssProgress').textContent, (document.querySelector('[data-warn="eps-ss"]') || { textContent: '' }).textContent.replace(/\s+/g, ' ')], a = say(); const b = document.querySelector('[data-action="ss-stop"]'); if (b) b.click(); return { seen, a, z: say(), n: SS.result.r.n, run: !!SS.run }; });
      if (mid.seen.join() !== 'search,check' || mid.a.join('|') !== 'Checking the size of ε|' || mid.run || !mid.z[1].endsWith(`It is ${mid.n} per group now. The check with a smaller ε was stopped. Search again to run it.`)) out += `Stop in the check: ${JSON.stringify(mid)}. `;
      /* no ε: one search */
      await p.selectOption('#templateSelect', 'holm'); await p.waitForTimeout(200);
      const phases = await p.evaluate(async () => { G.nodes.forEach(n => { SS.d[n.id] = '0.3'; }); SIM.success = { rule: 'any', ids: [] }; setTab('power'); renderPowerPanel(); const seen = new Set(); runSampleSize(); while (SS.run) { seen.add(SS.run.job.phase); if (seen.size > 1) break; await new Promise(r => setTimeout(r, 0)); } return [...seen].join(); });
      if (phases !== 'search' || await x.line() !== '') out += `Holm: ${phases}, "${await x.line()}". `;
    } finally { await c.close(); }
    if (out) return out;
  });
  await step('The Power tab with a gain function and no success rule (1.8.4): with "r1 * (0.6 + 0.4*r3)" written in the Optimise tab and no hypothesis ticked under Define success, the results give the expected gain (0.698) and no line on success, and a kept run has "–" under Success; up to 1.8.3 there was a line "Success (undefined of ) 0.0%", and 0.0% in the kept run. With H1 and H3 ticked the line is "Success (any of H1, H3)" with 75.0%, and the other numbers stay the same', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const flat = t => t.replace(/\s+/g, ' ').trim();
    /* the line of results, as term: value pairs, and then the Success cell of the run just kept */
    const run = async () => {
      await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 }); await p.waitForTimeout(80);
      const facts = await p.evaluate(() => [...document.querySelectorAll('#tab-power > dl.facts > dt')].map(t => [t.textContent, t.nextElementSibling.textContent]));
      const words = flat(await p.locator('#tab-power').textContent());
      await p.click('#tab-power [data-action="sim-keep"]'); await p.waitForTimeout(80);
      const kept = await p.evaluate(() => [...document.querySelectorAll('#det-runs tbody tr')].pop().lastElementChild.textContent);
      return { facts, terms: facts.map(f => f[0]).join(', '), get: t => flat((facts.find(f => f[0] === t) || ['', 'none'])[1]), undef: /undefined|NaN/.test(words), kept };
    };
    try {
      await p.click('#tabbtn-optimise'); await p.locator('#tab-optimise button', { hasText: 'Write your own' }).click(); await p.waitForTimeout(100);
      const box = p.locator('#tab-optimise textarea').first(); await box.fill('r1 * (0.6 + 0.4*r3)'); await box.press('Tab'); await p.waitForTimeout(100); await p.click('#tabbtn-power'); await p.waitForTimeout(100);
      const a = await run(), base = 'At least one rejected, All rejected, Expected number rejected';
      if (a.terms !== base + ', Expected gain' || a.undef || a.kept !== '–') out += `a gain function alone: ${a.terms}; undefined ${a.undef}; kept "${a.kept}". `;
      const gain = a.get('Expected gain'), g = gain.match(/^(0\.\d{3}) ± 0\.004 gain function from the Optimise tab$/); if (!g || Math.abs(g[1] - 0.698) > 0.0015) out += `the expected gain: "${gain}". `;
      await p.locator('#det-success summary').click(); for (const i of [0, 2]) { await p.locator('#det-success [data-succ]').nth(i).check(); await p.waitForTimeout(80); }
      const s = await run(), v = s.get('Success (any of H1, H3)');
      if (s.terms !== base + ', Success (any of H1, H3), Expected gain' || !/^\d+\.\d%$/.test(v) || Math.abs(parseFloat(v) - 75) > 0.11 || s.kept !== v || s.undef) out += `with H1 and H3 ticked: ${s.terms}; "${v}"; kept "${s.kept}". `;
      for (const t of base.split(', ').concat('Expected gain')) if (s.get(t) !== a.get(t)) out += `${t}: "${a.get(t)}" without a rule, "${s.get(t)}" with one. `;
      for (const i of [0, 2]) { await p.locator('#det-success [data-succ]').nth(i).uncheck(); await p.waitForTimeout(80); }
      const u = await run(); if (JSON.stringify(u.facts) !== JSON.stringify(a.facts) || u.kept !== '–') out += `unticked again: ${u.terms}; kept "${u.kept}". `;
      await p.click('#tabbtn-optimise'); await box.fill(''); await box.press('Tab'); await p.waitForTimeout(100); await p.click('#tabbtn-power'); await p.waitForTimeout(100);
      const n = await run(); if (n.terms !== base || n.undef || n.kept !== '–') out += `no gain function: ${n.terms}; kept "${n.kept}". `;
    } finally { await c.close(); }
    if (out) return out;
  });
  await step('The Status column on a phone (1.8.4): after Run test, on the example graph and every template, the Test tab\'s table fits its panel at 390 px (an iPhone 13) with each status on one line, and at 375 and 360 px, where a status may take two or three, in both languages; so does What if with one rejection. At 390 px it also fits with long names and with ten hypotheses H1 to H10 whose levels are long. Up to 1.8.3 the end of "Not rejected" was cut off. Before the first rejection the p-value boxes are no narrower than in 1.8.3, so that 0.00123 shows in full. The tab\'s other tables, and every table on a screen wider than 640 px, keep their space and text size', async () => {
    let out = '';
    for (const plainOn of [false, true]) {
      const { c, p } = await page144({ viewport: { width: 390, height: 664 }, hasTouch: true, reducedMotion: 'reduce' });
      await p.evaluate(() => { window.pTable = () => [...document.querySelectorAll('#tab-test table.t')].find(x => x.querySelector('[data-p]')); });
      /* how far a status goes past the edge of the panel, where it is cut off, and on how many lines it is, at each width */
      const look = async (what, lines = { 390: 1, 375: 2, 360: 3 }) => {
        for (const w of Object.keys(lines)) {
          await p.setViewportSize({ width: +w, height: 664 }); await p.waitForTimeout(25);
          const r = await p.evaluate(() => { const t = $('tab-test'), edge = t.getBoundingClientRect().left + t.clientLeft + t.clientWidth, s = [...pTable().querySelectorAll('.status-cell, [data-action="reject"]')]; return { past: Math.max(0, ...s.map(x => Math.round(x.getBoundingClientRect().right - edge))), lines: Math.max(0, ...s.map(x => x.getClientRects().length)), n: s.length }; });
          if (r.past > 0 || !r.n || r.lines > lines[w]) out += `${plainOn ? 'plain language, ' : ''}${what} at ${w} px: ${JSON.stringify(r)}. `;
        }
        await p.setViewportSize({ width: 390, height: 664 });
      };
      const press = a => p.evaluate(a => document.querySelector(`#tab-test [data-action="${a}"]`).click(), a), design = async () => { await p.evaluate(() => { const b = document.querySelector('#tab-test [data-action="exit-test"]'); if (b) b.click(); }); await p.waitForTimeout(30); };
      const runTest = P => p.evaluate(async P => { setTab('test'); G.nodes.forEach((n, i) => { n.p = String(P[i % P.length]); }); renderAll(); document.querySelector('#tab-test [data-action="run"]').click(); for (let i = 0; i < 1000 && !(T && T.done && !T.running && !animating && !ctRunning); i++) await new Promise(f => setTimeout(f, 10)); await new Promise(f => setTimeout(f, 20)); return !!(T && T.done); }, P || [0.004, 0.009, 0.011, 0.03, 0.02, 0.012, 0.001, 0.04, 0.002]);
      const oneRejected = async () => { await press('mode-whatif'); await p.waitForTimeout(60); await press('reject'); await p.waitForFunction(() => !animating && T.order.length === 1, null, { timeout: 8000 }); await p.waitForTimeout(40); };
      try {
        if (plainOn) { await p.evaluate(() => { const t = $('plainToggle'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150); }
        const example = await p.evaluate(() => serializeGraph(G));
        /* the p-value boxes before the first rejection (widths in 1.8.3: 70 and 104 px at 375 px) */
        await p.evaluate(() => { setTab('test'); G.nodes[0].p = '0.00123'; renderAll(); }); await p.setViewportSize({ width: 375, height: 664 }); await press('enter-test'); await p.waitForTimeout(80);
        const box = await p.evaluate(() => { const b = pTable().querySelector('[data-p]'); return [b.value, Math.round(b.getBoundingClientRect().width), b.scrollWidth <= b.clientWidth]; });
        if (box[0] !== '0.00123' || box[1] < (plainOn ? 104 : 70) || !box[2]) out += `${plainOn ? 'plain language, ' : ''}the p-value box at 375 px: ${JSON.stringify(box)}. `;
        await design(); await p.setViewportSize({ width: 390, height: 664 });
        if (!(await runTest())) out += 'the example graph: no result. '; await look('the example graph');
        if (!plainOn) {
          /* the tab's other tables are as they were, and so is this one from 641 px */
          const css = await p.evaluate(() => { document.querySelectorAll('#tab-test details').forEach(d => { d.open = true; }); const one = x => { const g = getComputedStyle(x); return [g.paddingLeft, g.paddingRight, g.fontSize, g.whiteSpace].join(' '); }; return { cell: one(pTable().rows[1].lastElementChild), status: one(pTable().querySelector('.status-cell')), other: [...new Set([...document.querySelectorAll('#det-adj table.t td, #det-ci table.t:not(:first-of-type) td')].map(one))].join(' / '), otherStatus: [...new Set([...document.querySelectorAll('#det-adj .status-cell, #det-ci .status-cell')].map(one))].join(' / ') }; });
          await p.setViewportSize({ width: 641, height: 664 }); await p.waitForTimeout(60);
          const wide = await p.evaluate(() => { const one = x => { const g = getComputedStyle(x); return [g.paddingLeft, g.paddingRight, g.fontSize, g.whiteSpace].join(' '); }; return { cell: one(pTable().rows[1].lastElementChild), status: one(pTable().querySelector('.status-cell')) }; });
          const want = { cell: '3px 0px 14px normal', status: '0px 0px 13px normal', other: '6px 6px 14px normal', otherStatus: '0px 0px 14px nowrap' };
          for (const k of Object.keys(want)) if (css[k] !== want[k]) out += `${k} at 390 px: ${css[k]}. `;
          if (wide.cell !== '6px 6px 14px normal' || wide.status !== '0px 0px 14px nowrap') out += `at 641 px: ${JSON.stringify(wide)}. `;
          await p.setViewportSize({ width: 390, height: 664 }); await p.evaluate(() => document.querySelectorAll('#tab-test details').forEach(d => { d.open = false; }));
        }
        await press('mode-whatif'); await p.waitForTimeout(80); await look('What if');
        await design(); await oneRejected(); await look('What if, one rejected', { 390: 2, 375: 2, 360: 2 }); await design();
        /* long names, and ten hypotheses with long levels */
        await p.evaluate(() => { ['Exacerbations', 'Hospitalisation', 'Lung function', 'Symptoms'].forEach((l, i) => { G.nodes[i].label = l; }); renderAll(); }); await runTest(); await look('long names', { 390: 3 }); await design();
        await p.evaluate(() => { const fam = [[0, 1, 2], [3, 4, 5], [6, 7], [8, 9]], edges = []; fam.forEach((A, k) => { const N = fam[k + 1]; for (const i of A) { for (const j of A) if (j !== i) edges.push(Object.assign({ from: String(i), to: String(j) }, N ? { weight: '0', expr: `(1-ε)/${A.length - 1}` } : { weight: `1/${A.length - 1}` })); if (N) for (const j of N) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${N.length}` }); } }); loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: 10 }, (_, i) => ({ id: String(i), label: 'H' + (i + 1), weight: i < 3 ? '1/3' : '0', x: 200 * (i % 3), y: 200 * Math.floor(i / 3) })), edges }); });
        await runTest(['0.001', '0.002', '0.003', '0.2', '0.004', '0.005', '0.000002', '0.03', '0.04', '0.05']); await look('ten hypotheses', { 390: 3, 375: 3 }); await design(); await p.evaluate(o => loadGraph(o), example);
        const keys = await p.evaluate(() => [...document.querySelectorAll('#templateSelect option')].filter(o => o.value && !o.disabled && !o.hidden).map(o => o.value)); let seen = 0;
        for (const k of keys) {
          await p.evaluate(() => setTab('graph')); await p.selectOption('#templateSelect', k); await p.waitForTimeout(50); const make = p.locator('.tpl-w button', { hasText: 'Create' }); if (await make.count()) { await make.first().click(); await p.waitForTimeout(50); }
          if (await runTest()) { seen++; await look(`template ${k}`, { 390: k === 'xiBrockmannFig1' ? 2 : 1, 360: 3 }); } await design();
        }
        if (seen < (plainOn ? 20 : 28) || seen !== keys.length) out += `${seen} of ${keys.length} templates tested. `;
      } finally { await c.close(); }
    }
    if (out) return out.slice(0, 1500);
  });
  await step('The notice after a change of Simulations (1.8.5): once a run has finished, another number brings the line "have changed since" at once, in the Power tab, in the Sample size section and in the Optimise tab, and the list keeps the focus. The R code of the sample size goes and its "Use in the Power tab" is off. The first number again takes the line away. Up to 1.8.4 the line waited for the next change somewhere else', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const lines = tab => p.evaluate(tab => [...document.querySelectorAll(`#tab-${tab} .stale`)].filter(x => x.getClientRects().length).map(x => (x.textContent.match(/have changed since this (run|search)/) || ['', x.textContent])[1]).join(', '), tab);
    const choose = async (id, v) => { await p.focus('#' + id); await p.selectOption('#' + id, v); await p.waitForTimeout(80); return p.evaluate(() => document.activeElement.id); };
    const see = async (what, tab, want, focus, id) => { const l = await lines(tab); if (l !== want) out += `${what}: "${l}" for "${want}". `; if (focus !== id) out += `${what}: the focus is on "${focus}". `; };
    try {
      await p.click('#tabbtn-power'); await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 }); await p.waitForTimeout(80);
      if (await lines('power')) out += `a finished run: "${await lines('power')}". `;
      await see('2,000 in the Power tab', 'power', 'run', await choose('sim-n', '2000'), 'sim-n');
      await see('10,000 again', 'power', '', await choose('sim-n', '10000'), 'sim-n');
      /* the Sample size section */
      await p.click('#det-ss > summary'); for (const [i, d] of ['0.3', '0.25', '0.2', '0.15'].entries()) { const b = p.locator('[data-ssd]').nth(i); await b.fill(d); await b.press('Tab'); await p.waitForTimeout(50); }
      await p.click('#tab-power [data-action="ss-run"]'); await p.waitForFunction(() => !SS.run && SS.result, null, { timeout: 60000 }); await p.waitForTimeout(80);
      const parts = () => p.evaluate(() => `${document.getElementById('ssRCode') ? 'R code' : 'no R code'}, ${document.querySelector('[data-action="ss-use"]').disabled ? 'off' : 'on'}`);
      if (await lines('power') || await parts() !== 'R code, on') out += `a finished search: "${await lines('power')}", ${await parts()}. `;
      await see('100,000 after a run and a search', 'power', 'run, search', await choose('sim-n', '100000'), 'sim-n'); if (await parts() !== 'no R code, off') out += `the section with 100,000: ${await parts()}. `;
      await see('10,000 after a search', 'power', '', await choose('sim-n', '10000'), 'sim-n'); if (await parts() !== 'R code, on') out += `the section with 10,000 again: ${await parts()}. `;
      /* the Optimise tab has the same list */
      await p.click('#tabbtn-optimise'); await p.locator('#tab-optimise [data-osucc]').first().check(); await p.waitForTimeout(80);
      await p.click('#tab-optimise [data-action="opt-run"]'); await p.waitForFunction(() => /±/.test(document.getElementById('tab-optimise').innerText) && !OPT.running, null, { timeout: 60000 }); await p.waitForTimeout(80);
      if (await lines('optimise')) out += `a finished estimate: "${await lines('optimise')}". `;
      await see('2,000 in the Optimise tab', 'optimise', 'run', await choose('opt-n', '2000'), 'opt-n');
      await see('10,000 again there', 'optimise', '', await choose('opt-n', '10000'), 'opt-n');
    } finally { await c.close(); }
    if (out) return out;
  });
  /* 1.8.5: the Power tab compares with ε infinitely small, for any number of hypotheses. Up to 1.8.4 it compared with
     1/1000000000 alone above 12. The reference tests the families strictly in sequence, Holm inside each, with no graph and no
     ε, on the page's own trials */
  await step('The size of ε in the Power tab for any number of hypotheses (1.8.5). Families of 6, 5 and 5 with 883 patients per group: with ε at 1/1000, and with ε at 1/1000000000, where 1.8.4 gave no line, it says that H15 has about 80.0% and names 1e-30, and then there is no line. That is the power when the families are tested strictly in sequence. The same for a success rule, and with 100,000 trials. Where no value is small enough (18 hypotheses, 14 of them in a long chain) it names none and gives the power for almost nothing; so it does at 1e-30, where the quick arithmetic loses power for H5. A change from 0.5 points up shows for five hypotheses too, where 1/1000000000 shows only part of it. It names 1e-30 as well where 1/1000000000 is not enough by 0.9 points, or not enough for the success rule alone. It rounds a power as the table above it does. The powers themselves are those of one pass through the trials', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const flat = s => s.replace(/\s+/g, ' ').trim(), line = async () => (await p.locator('[data-warn="eps-power"]').allInnerTexts()).map(t => flat(t).replace(/^! /, '')).join(' | ');
    /* families in sequence, their sizes first; chain: a further chain of so many hypotheses that passes level back (improved fallback II, last to first) */
    const load = (sizes, eps, chain = 0) => p.evaluate(([sizes, eps, chain]) => {
      let k = 0; const half = chain ? 2 : 1, F = sizes.map(m => Array.from({ length: m }, () => k++)), nodes = [], edges = [], add = (a, b, x) => edges.push(/ε/.test(x) ? { from: String(a), to: String(b), weight: '0', expr: x } : { from: String(a), to: String(b), weight: x });
      F.forEach((A, f) => { const N = F[f + 1]; for (const i of A) { nodes.push(f ? '0' : `1/${half * A.length}`); for (const j of A) if (j !== i) add(i, j, N ? `(1-ε)/${A.length - 1}` : `1/${A.length - 1}`); if (N) for (const j of N) add(i, j, `ε/${N.length}`); } });
      const back = i => k + chain - 1 - i; for (let i = 0; i < chain; i++) { nodes.push(`1/${2 * chain}`); if (!i) add(back(0), back(1), '1'); else { add(back(i), back(0), i === chain - 1 ? '1' : '1-ε'); if (i < chain - 1) add(back(i), back(i + 1), 'ε'); } }
      loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: nodes.map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w, x: 150 * (i % 6), y: 160 * Math.floor(i / 6) })), edges, vars: { 'ε': eps } }); setTab('power');
    }, [sizes, eps, chain]);
    /* the powers alone with n patients per group and these effects */
    const powers = (d, n, rho, sims = 10000, late = [], rule = 'any') => p.evaluate(([d, n, rho, sims, late, rule]) => {
      G.nodes.forEach((x, i) => { SIM.power[x.id] = String(Math.min(99.9999999999, +(100 * pnormUpper(qnorm(1 - G.alpha) - d[i] * Math.sqrt(n / 2))).toPrecision(12))); });
      SIM.rho = rho; SIM.n = sims; SIM.success = { rule, ids: late.map(i => G.nodes[i].id) }; renderPowerPanel();
    }, [d, n, rho, sims, late, rule]);
    const run = async () => { await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => (SIM.result && !SIM.running) || SIM.error, null, { timeout: 120000 }); await p.waitForTimeout(60); return line(); };
    /* the first 10,000 trials tested once more: { now: with the graph, strict: in sequence at α (half of it beside a chain), all: the graph on every trial } */
    const again = (sizes, half) => p.evaluate(([sizes, half]) => {
      const { mean, L } = simInputsCheck(), m = G.nodes.length, a = G.alpha / half, late = SIM.success.ids.map(id => G.nodes.findIndex(n => n.id === id)), success = late.length ? { idx: late, rule: SIM.success.rule } : null;
      const strict = (q, o) => { o.fill(0); let at = 0; for (const s of sizes) { const by = Array.from({ length: s }, (_, i) => at + i).sort((x, y) => q[x] - q[y]); let k = 0; while (k < s && q[by[k]] <= a / (s - k)) o[by[k++]] = 1; if (k < s) return; at += s; } };
      const pass = (n, test) => { const t = { n: 0, rej: Array(m).fill(0), any: 0, all: 0, total: 0, custom: 0 }; simulateChunk(floatGraph(G), mean, L, G.alpha, n, normalGen(mulberry32(2009)), t, success, test); return [...t.rej, t.custom]; };
      const T = SIM.result.tally; return { now: pass(10000), strict: pass(10000, strict), all: pass(T.n), shown: [...T.rej, T.custom], n: T.n, names: [...G.nodes.map(n => n.label), `Success (${SIM.success.rule} of ${late.map(i => G.nodes[i].label).join(', ')})`].slice(0, late.length ? m + 1 : m) };
    }, [sizes, half]);
    const pc = (x, n = 1) => (100 * x / n).toFixed(1) + '%', CHANGES = 'Warning: The size of ε changes these powers.', STANDS = 'If ε stands for almost nothing, as for families tested in sequence,';
    /* what the table above the line says for a hypothesis, or for the success rule */
    const above = name => p.evaluate(name => { const t = [...document.querySelectorAll('#tab-power h3')].find(x => /^Results/.test(x.textContent)).nextElementSibling, r = [...t.rows].find(x => x.cells[0].textContent === name); return (r ? r.cells[1] : [...document.querySelectorAll('#tab-power dl.facts dt')].find(x => x.textContent === name).nextElementSibling).textContent; }, name);
    /* the line in full: to = the value named, '' for none, null for no line. among: the hypotheses that the reference is for */
    const want = async (what, to, sizes, { half = 1, among = 99, name } = {}) => {
      const got = await run(), r = await again(sizes, half); let text = '';
      if (r.all.join() !== r.shown.join()) out += `${what}: the powers are not those of one pass. `;
      if (to !== null) {
        const w = r.names.map((l, i) => i).filter(i => i < among || i >= sizes.reduce((x, y) => x + y, 0) + 14).reduce((x, y) => (Math.abs(r.now[y] - r.strict[y]) > Math.abs(r.now[x] - r.strict[x]) ? y : x)), now = pc(r.shown[w], r.n), then = pc(r.shown[w] - (r.now[w] - r.strict[w]) * r.n / 10000, r.n);
        if (await above(r.names[w]) !== now) out += `${what}: the table says ${await above(r.names[w])} for ${now}. `;
        text = to ? `${CHANGES} ${r.names[w]} has ${now} now and about ${then} with a smaller ε. ${STANDS} set ε to ${to} under Variables in the Graph tab.` : `${CHANGES} ${r.names[w]} has ${now} now. ${STANDS} it has about ${then}.`;
        if (name && !new RegExp(name).test(text)) out += `${what}: the reference is "${text}". `;
      }
      if (got !== text) out += `${what}: "${got}", not "${text}". `;
    };
    const D16 = [0.17, 0.18, 0.28, 0.28, 0.28, 0.31, 0.25, 0.15, 0.29, 0.4, 0.18, 0.19, 0.24, 0.37, 0.38, 0.37], F = [6, 5, 5];
    try {
      await load(F, '1/1000'); await powers(D16, 883, '0.3'); await want('16 hypotheses, ε = 1/1000', '1e-30', F, { name: 'H15 has 99\\.\\d% now and about 80\\.0%' });
      await load(F, '1/1000000000'); await powers(D16, 883, '0.3'); await want('16 hypotheses, ε = 1/1000000000', '1e-30', F, { name: 'H15 has (89\\.\\d|90\\.0)% now and about 80\\.0%' });
      await powers(D16, 883, '0.3', 10000, [14, 15]); await want('A success rule', '1e-30', F, { name: 'Success \\(any of H15, H16\\) has 91\\.\\d% now and about 80\\.\\d%' });
      await powers(D16, 883, '0.3', 100000); await want('100,000 trials', '1e-30', F);
      await load(F, '1e-30'); await powers(D16, 883, '0.3'); await want('16 hypotheses, ε = 1e-30', null, F);
      /* five hypotheses: now to infinitely small 0.7 points, of which 1/1000000000 shows about half */
      await load([3, 2], '1e-7'); await powers([0.36, 0.24, 0.17, 0.27, 0.08], 1150, '0.3'); await want('Five hypotheses, ε = 1e-7', '1e-30', [3, 2], { name: 'H4 has 99\\.\\d% now and about 98\\.\\d%' });
      const part = await p.evaluate(() => SIM.result.eps.at.map(a => a.d[3])); if (!(part[0] > 0 && part[0] < 50 && part[2] >= 50)) out += `five hypotheses: ${part}. `;
      /* families of 2 and 2: 1/1000000000 is not enough by 0.9 points. Families of 2 and 3: it is enough for each hypothesis, but not for the success rule */
      await load([2, 2], '1/1000'); await powers([0.14, 0.28, 0.18, 0.27], 850, '0.3'); await want('Four hypotheses', '1e-30', [2, 2], { name: 'H4 has 96\\.\\d% now and about 82\\.\\d%' });
      await load([2, 3], '1/1000'); await powers([0.36, 0.16, 0.34, 0.32, 0.32], 400, '0.3', 10000, [2, 3, 4]); await want('Not enough for the success rule', '1e-30', [2, 3], { name: 'Success \\(any of H3, H4, H5\\) has 91\\.\\d% now and about 61\\.\\d%' });
      const far = await p.evaluate(() => { const [nine, , lim] = SIM.result.eps.at; return [Math.max(...nine.d.map((x, i) => Math.abs(x - lim.d[i]))), Math.abs(nine.s - lim.s)]; }); if (!(far[0] < 50 && far[1] >= 50)) out += `the success rule: ${far}. `;
      /* 5,095 of 10,000 is 51.0% in the table, and in the line too. Up to 1.8.4 the line said 50.9% */
      await load([2, 2], '1/1000'); await p.evaluate(() => { G.nodes.forEach((x, i) => { SIM.power[x.id] = ['75', '80', '80', '50'][i]; }); SIM.success = { rule: 'any', ids: [] }; renderPowerPanel(); }); await want('The rounding of the table', '1/1000000000', [2, 2], { name: 'H3 has 51\\.0% now' });
      /* families of 2 and 2 on half of α, beside a chain of 14 */
      const D18 = [0.4, 0.12, 0.38, 0.31, 0.12, ...Array(13).fill(0.3)], chain = { half: 2, among: 4 };
      await load([2, 2], '1/1000', 14); await powers(D18, 1314, '0.3'); await want('18 hypotheses, ε = 1/1000', '', [2, 2], { ...chain, name: 'H3 has (99\\.9|100\\.0)% now\\. If .* it has about 80\\.\\d%' }); const right = await p.evaluate(() => SIM.result.tally.rej[4] / 10000);
      await powers(D18, 1314, '0.3', 10000, [2, 3], 'all'); await want('18 hypotheses, a success rule', '', [2, 2], chain);
      await load([2, 2], '1/1000000000', 14); await powers(D18, 1314, '0.3'); await want('18 hypotheses, ε = 1/1000000000', '', [2, 2], chain);
      await load([2, 2], '1e-30', 14); await powers(D18, 1314, '0.3'); const least = await run(), low = await p.evaluate(() => SIM.result.tally.rej[4] / 10000);
      if (!(low < right - 0.2) || least !== `${CHANGES} H5 has ${pc(low)} now. ${STANDS} it has about ${pc(right)}.`) out += `18 hypotheses, ε = 1e-30: "${least}", with ${low} for ${right}. `;
    } finally { await c.close(); }
    if (out) return out;
  });
  /* 1.8.5: two ε variables whose values differ keep their ratio in the comparison, and the line names a value for each. Up to
     1.8.4 both were set to the same value, which changes the ratio of the shares too */
  await step('Two ε variables with different values (1.8.5): with ε1 = 1/1000 and ε2 = 1/500 the warnings in the Test tab, the Power tab and the Sample size section name a value for each, 1/2000000000 and 1/1000000000 (1/2e30 and 1e-30 for a p-value of 1e-20). Typed into the boxes under Variables as they stand, those values take the warning away: the hypothesis waits, and the power and the number of patients are the ones the warning gave. With equal values it says "set ε1 and ε2 to 1/1000000000". Where only the ratio of the two matters there is no line; 1.8.4 gave one in the Test tab and one in the Power tab', async () => {
    const { c, p } = await page144({ reducedMotion: 'reduce' }); let out = '';
    const x = await ssEpsPage(p), flat = s => s.replace(/\s+/g, ' ').replace(/^! /, '').trim(), line = async k => (await p.locator(`[data-warn="${k}"]`).allInnerTexts()).map(flat).join(' | '), want = async (what, k, text) => { const got = await line(k); if (got !== text) out += `${what}: "${got}", not "${text}". `; };
    /* a family of two, then H3 and H4 with the shares ε1 and ε2 */
    const load = (vars, P = []) => p.evaluate(([vars, P]) => {
      const edges = [], add = (a, b, x) => edges.push(/ε/.test(x) ? { from: String(a), to: String(b), weight: '0', expr: x } : { from: String(a), to: String(b), weight: x });
      for (const [a, b] of [[0, 1], [1, 0]]) { add(a, b, '1-ε1-ε2'); add(a, 2, 'ε1'); add(a, 3, 'ε2'); add(a + 2, b + 2, '1'); }
      loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: ['1/2', '1/2', '0', '0'].map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w, x: 200 * (i % 2), y: 200 * (i > 1 ? 1 : 0), p: P[i] || '' })), edges, vars: { 'ε1': vars[0], 'ε2': vars[1] } });
    }, [vars, P]);
    const type = async (...v) => { await p.click('#modeDesign'); await x.tab('graph'); await x.open('det-vars'); for (const [i, t] of v.entries()) { const b = `[data-var="ε${i + 1}"]`; await p.fill(b, t); await p.press(b, 'Enter'); await p.waitForTimeout(100); } };
    const test = async () => { await p.click('#modeTest'); await p.waitForTimeout(120); await x.tab('test'); await p.click('#tab-test [data-action="run"]'); await p.waitForFunction(() => T && T.done && !T.running && !animating, null, { timeout: 60000 }); await p.waitForTimeout(80); return p.evaluate(() => T.order.map(id => G.nodes.find(n => n.id === id).label).sort().join()); };
    const power = async () => { await x.tab('power'); await p.click('#tab-power [data-action="sim-run"]'); await p.waitForFunction(() => SIM.result && !SIM.running, null, { timeout: 60000 }); await p.waitForTimeout(60); return p.evaluate(() => SIM.result.tally.rej.map(k => k / SIM.result.tally.n)); };
    const EARLY = set => `Warning: H3 is rejected only through the small share that ε passes on early. With a smaller ε it is not rejected. If H3 should wait for the hypotheses before it, switch to Design mode and set ${set} under Variables in the Graph tab.`;
    const pc = v => (100 * v).toFixed(1) + '%';
    try {
      for (const [vars, small, set] of [[['1/1000', '1/500'], '0.00000001', ['1/2000000000', '1/1000000000']], [['1/1000', '1/500'], '1e-20', ['1/2e30', '1e-30']], [['1/1000', '1/1000'], '0.00000001', ['1/1000000000']]]) {
        await load(vars, ['0.001', '0.2', small, '0.3']); const text = set.length > 1 ? `ε1 to ${set[0]} and ε2 to ${set[1]}` : `ε1 and ε2 to ${set[0]}`, name = `${vars}, p = ${small}`;
        const first = await test(); if (first !== 'H1,H3') out += `${name}: ${first} rejected. `; await want(name, 'eps', EARLY(text));
        await type(set[0], set[1] || set[0]); const then = await test(); if (then !== 'H1') out += `${name}, then ${text}: ${then} rejected. `; await want(`${name}, then ${text}`, 'eps', '');
        await p.click('#modeDesign'); await p.waitForTimeout(100);
      }
      /* the Power tab */
      const powers = v => p.evaluate(v => { G.nodes.forEach((n, i) => { SIM.power[n.id] = v[i]; }); SIM.n = 10000; SIM.rho = '0.3'; SIM.success = { rule: 'any', ids: [] }; renderAll(); }, v);
      await load(['1/1000', '1/500']); await powers(['95', '70', '97', '90']); const now = await power(), t = await line('eps-power'), m = t.match(/^Warning: The size of ε changes these powers\. (H[34]) has ([\d.]+%) now and about ([\d.]+%) with a smaller ε\. If ε stands for almost nothing, as for families tested in sequence, set ε1 to 1\/2000000000 and ε2 to 1\/1000000000 under Variables in the Graph tab\.$/);
      if (!m || m[2] !== pc(now[+m[1][1] - 1])) out += `Power tab: "${t}", with ${now}. `;
      else { await type('1/2000000000', '1/1000000000'); const then = await power(); await want('Power tab, the values typed in', 'eps-power', ''); if (m[3] !== pc(then[+m[1][1] - 1])) out += `Power tab: ${then} with the values typed in, for "${t}". `; }
      /* the Sample size section */
      await load(['1/1000', '1/500']); await p.evaluate(() => { G.nodes.forEach((n, i) => { SS.d[n.id] = ['0.35', '0.2', '0.35', '0.3'][i]; }); SIM.success = { rule: 'any', ids: [G.nodes[2].id, G.nodes[3].id] }; SS.ratio = '1'; SS.target = '80'; renderAll(); }); await x.tab('power'); await x.open('det-ss'); await x.find();
      const s = await x.line(), k = s.match(/^Warning: The size of ε changes this number\. It is ([\d,]+) per group now, and ([\d,]+) with a smaller ε\. If ε stands for almost nothing, as for families tested in sequence, set ε1 to 1\/2000000000 and ε2 to 1\/1000000000 under Variables in the Graph tab and search again\.$/);
      if (!k || +k[1] !== await x.n()) out += `Sample size: "${s}", with ${await x.n()}. `;
      else { await type('1/2000000000', '1/1000000000'); await x.tab('power'); await x.find(); if (await x.line() !== '' || await x.n() !== +k[2]) out += `Sample size: ${await x.n()} and "${await x.line()}" with the values typed in, for "${s}". `; }
      /* H1 passes ε to H2, ten times as much to H3 and the rest to H4, which passes its level back: only the ratio matters */
      await p.evaluate(() => { const e = (a, b, x) => (/ε/.test(x) ? { from: a, to: b, weight: '0', expr: x } : { from: a, to: b, weight: x }); loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: ['1', '0', '0', '0'].map((w, i) => ({ id: String(i), label: 'H' + (i + 1), weight: w, x: 200 * (i % 2), y: 200 * (i > 1 ? 1 : 0), p: ['0.001', '0.01', '0.02', '0.001'][i] })), edges: [e('0', '3', '1-ε1-ε2'), e('0', '1', 'ε1'), e('0', '2', 'ε2'), e('3', '0', '1')], vars: { 'ε1': '1/100000', 'ε2': '1/10000' } }); });
      const only = await test(); if (only !== 'H1,H3,H4') out += `only the ratio matters: ${only} rejected. `; await want('Only the ratio matters, Test tab', 'eps', '');
      await p.click('#modeDesign'); await p.waitForTimeout(100); await powers(['95', '80', '80', '90']); await power(); await want('Only the ratio matters, Power tab', 'eps-power', '');
    } finally { await c.close(); }
    if (out) return out;
  });
  /* 1.8.5: a long name or a long level made the Test tab's table wider than the panel on a wide screen too */
  await step('The Test tab\'s tables fit the panel (1.8.5): at 1,400 px, with long names, long levels or both, every status and every line of text is inside the panel, the tab does not scroll sideways, no word of a name is broken and a status takes two lines at most. Up to 1.8.4 the end of "Not rejected" was cut off by 5 to 95 px. A table that fits has the look it had, on the example graph and every template: closer columns only when it would be cut off, and each name on a line of its own only when that is not enough. No word sits against the edge then, and it still is a table to a screen reader. The table of adjusted p-values does the same. The table of orders goes on to the next line when it has to, also after its section is opened again. The tables follow another window size and the way back from Present, the panel stays where it was scrolled to, and the same names fit on a phone of 360 px, where the page is never shorter while the tables are measured', async () => {
    let out = ''; const { c, p } = await page144({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
    /* what the panel looks like; natural: would the table be cut off without its new classes? */
    const see = () => p.evaluate(() => {
      const el = $('tab-test'), t = el.querySelector('table.t-status'), o = el.querySelector('#det-order table.t'), edge = el.getBoundingClientRect().left + el.clientLeft + el.clientWidth, g = document.createRange();
      const rects = (n, a, b) => { if (a === undefined) g.selectNodeContents(n); else { g.setStart(n, a); g.setEnd(n, b); } return [...g.getClientRects()].filter(r => r.width > 0.5); }, lines = r => r.map(x => x.top + x.bottom).sort((a, b) => a - b).filter((y, i, a) => !i || y - a[i - 1] > 16).length;
      const texts = root => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), a = []; let n; while ((n = w.nextNode())) if (n.textContent.trim() && !n.parentElement.closest('.mx-scroll, .sr-only, details:not([open]) > :not(summary)') && n.parentElement.getClientRects().length) a.push(n); return a; };
      const past = Math.max(0, ...texts(el).flatMap(n => rects(n).map(r => Math.round(10 * (r.right - edge)) / 10))), st = [...t.querySelectorAll('.status-cell, [data-action="reject"]')], broken = [];
      for (const n of [...el.querySelectorAll('table.t tbody th')].flatMap(texts)) for (const m of n.textContent.matchAll(/[^\s-]+/g)) if (lines(rects(n, m.index, m.index + m[0].length)) > 1) broken.push(m[0]);
      const looks = ['t-tight', 't-stack', 't-wrap', 't-any'], cls = x => looks.filter(k => x && x.classList.contains(k)).join(' '), was = [cls(t), cls(o)];
      t.classList.remove(...looks); const natural = t.rows[0].lastElementChild.getBoundingClientRect().right > edge + 0.5; t.classList.add(...was[0].split(' ').filter(Boolean));
      /* a table that got a new look: how far its last column goes past the end of the text */
      const beyond = Math.max(0, ...[t, el.querySelector('#det-adj[open] table.t')].filter(x => x && x.classList.contains('t-tight')).map(x => { const b = x.closest('details') || el, l = b.getBoundingClientRect().left + b.clientLeft, end = l + b.clientWidth - (x.getBoundingClientRect().left - l); return Math.max(...[...x.rows].flatMap(r => texts(r.lastElementChild).flatMap(n => rects(n).map(q => Math.round(10 * (q.right - end)) / 10)))); }));
      return { past, beyond, held: el.style.minHeight, sideways: el.scrollWidth - el.clientWidth, lines: Math.max(0, ...st.map(x => Math.max(1, lines(texts(x).flatMap(n => rects(n)))))), n: st.length, broken: broken.join(), table: was[0], order: was[1], natural };
    });
    const look = async (what, table, order, most = 2) => {
      await p.waitForTimeout(60); const r = await see();
      if (r.past > 0 || r.beyond > 0.5 || r.held || r.sideways > 0 || !r.n || r.lines > most || r.broken || r.natural !== !!r.table || (table !== undefined && r.table !== table) || (order !== undefined && r.order !== order)) out += `${what}: ${JSON.stringify(r)}. `;
      return r;
    };
    const design = async () => { await p.evaluate(() => { const b = document.querySelector('#tab-test [data-action="exit-test"]'); if (b) b.click(); }); await p.waitForTimeout(30); };
    const run = P => p.evaluate(async P => { setTab('test'); G.nodes.forEach((n, i) => { n.p = String(P[i % P.length]); }); renderAll(); document.querySelector('#tab-test [data-action="run"]').click(); for (let i = 0; i < 2000 && !(T && T.done && !T.running && !animating && !ctRunning); i++) await new Promise(f => setTimeout(f, 10)); await new Promise(f => setTimeout(f, 20)); }, P);
    const plain = on => p.evaluate(on => { const t = $('plainToggle'); if (t.checked !== on) { t.checked = on; t.dispatchEvent(new Event('change', { bubbles: true })); } }, on);
    const example = await p.evaluate(() => serializeGraph(G)), named = l => p.evaluate(([o, l]) => { loadGraph(o); l.forEach((x, i) => { G.nodes[i].label = x; }); renderAll(); }, [example, l]);
    /* families of 3, 3, 2 and 2 in sequence: long levels */
    const ten = (l = []) => p.evaluate(l => { const fam = [[0, 1, 2], [3, 4, 5], [6, 7], [8, 9]], edges = []; fam.forEach((A, k) => { const N = fam[k + 1]; for (const i of A) { for (const j of A) if (j !== i) edges.push(Object.assign({ from: String(i), to: String(j) }, N ? { weight: '0', expr: `(1-ε)/${A.length - 1}` } : { weight: `1/${A.length - 1}` })); if (N) for (const j of N) edges.push({ from: String(i), to: String(j), weight: '0', expr: `ε/${N.length}` }); } }); loadGraph({ format: 'multiplicity-graph', alpha: 0.025, nodes: Array.from({ length: 10 }, (_, i) => ({ id: String(i), label: l[i] || 'H' + (i + 1), weight: i < 3 ? '1/3' : '0', x: 200 * (i % 3), y: 200 * Math.floor(i / 3) })), edges }); }, l);
    const FOUR = ['0.004', '0.009', '0.03', '0.2'], TEN = ['0.001', '0.002', '0.003', '0.2', '0.004', '0.005', '0.000002', '0.03', '0.04', '0.05'], LONG = ['Overall survival', 'Progression-free survival', 'Response', 'Hospitalisation', 'Exacerbations', 'Symptoms', 'Cardiovascular death', 'Quality of life', 'Lung function', 'Safety'];
    const PFS = ['Progression-free survival', 'Overall survival', 'Response', 'Quality of life'], HOSP = ['Exacerbations', 'Hospitalisation', 'Lung function', 'Symptoms'], ONE = ['OS_ITT_population', 'PFS_BICR_ITT_population', 'ORR', 'QoL'];
    try {
      await run(FOUR); await look('the example graph', '', '', 1); await design();
      await named(PFS); await run(FOUR); await look('long names', 't-tight', undefined, 1); await design();
      await named(HOSP); await run(FOUR); await look('long words', 't-tight'); await design();
      await ten(); await run(TEN); await look('long levels', 't-tight', '', 1); await design();
      /* all ten rejected: the order in one line would be too long */
      await run(['0.0001']); const all = await look('ten rejected', undefined, 't-wrap'); if (await p.evaluate(() => T.order.length) !== 10) out += 'not all ten are rejected. ';
      await p.evaluate(() => { document.getElementById('det-order').open = false; }); await p.waitForTimeout(60); await p.evaluate(() => renderTestPanel()); await p.waitForTimeout(60); if (await p.evaluate(() => document.getElementById('det-order').open)) out += 'the section of orders is open again by itself. ';
      await p.evaluate(() => { document.getElementById('det-order').open = true; }); await p.waitForTimeout(100); await look('the section of orders opened again', all.table, 't-wrap'); await design();
      await named(ONE); await run(FOUR); await look('names of one long word', 't-tight t-stack', undefined, 1);
      const adj = on => p.evaluate(on => { document.getElementById('det-adj').open = on; }, on), adjLook = () => p.evaluate(() => ['t-tight', 't-stack'].filter(k => document.querySelector('#det-adj table.t').classList.contains(k)).join(' '));
      await adj(true); await p.waitForTimeout(60); await look('the adjusted p-values', 't-tight t-stack', undefined, 1); if (await adjLook() !== 't-tight') out += `the adjusted p-values: "${await adjLook()}". `; await design();
      /* closer columns alone would put "Not rejected" against the edge of the section */
      await named(['OS_ITT_population', 'PFS_BICR_ITT_population', 'Time_to_first_hospitalisation', 'QoL']); await run(FOUR); await look('the adjusted p-values, a longer name', 't-tight t-stack', undefined, 1); if (await adjLook() !== 't-tight t-stack') out += `the adjusted p-values, a longer name: "${await adjLook()}". `; await adj(false); await design();
      await ten(LONG); await run(TEN); await look('ten long names', 't-tight t-stack', 't-wrap', 1);
      /* a table to a screen reader, with each name above its row */
      const parts = await p.evaluate(() => { const t = document.querySelector('#tab-test table.t-status'), n = q => t.querySelectorAll(q).length, h = t.querySelector('tbody th').getBoundingClientRect(), d = t.querySelector('tbody td').getBoundingClientRect(); return [t.getAttribute('role'), n('[role="rowgroup"]'), n('[role="row"]'), n('[role="columnheader"]'), n('[role="rowheader"]'), n('[role="cell"]'), h.bottom <= d.top + 0.5].join(); });
      if (parts !== 'table,2,11,5,10,40,true') out += `the parts of the table: ${parts}. `;
      /* drawn again: the box keeps the focus, and the panel stays where it was scrolled to */
      const kept = await p.evaluate(async () => { const el = $('tab-test'), b = el.querySelector('[data-p]'), wait = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); document.activeElement.blur(); el.scrollTop = 1e6; const y = el.scrollTop; renderTestPanel(); await wait(); const one = el.scrollTop; if (typeof fitTestTable === 'function') fitTestTable(); await wait(); const two = el.scrollTop; $(b.id).focus(); renderTestPanel(); return [y > 300, one - y, two - y, document.activeElement.id === b.id].join(); });
      if (kept !== 'true,0,0,true') out += `drawn again: ${kept}. `;
      /* another window size, and back from Present */
      await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(150); await look('800 px', ''); await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(150); await look('1,400 px again', 't-tight t-stack', 't-wrap', 1);
      await p.click('#presentBtn'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.evaluate(() => { setTab('test'); }); await design(); await run(TEN); await look('after Present', 't-tight t-stack', 't-wrap', 1); await design();
      /* plain language, What if, and a closed test */
      await plain(true); await run(TEN); await look('plain language', 't-tight'); await design(); await plain(false);
      await named(ONE); await p.evaluate(() => { setTab('test'); document.querySelector('#tab-test [data-action="enter-test"]').click(); }); await p.waitForTimeout(80); await p.evaluate(() => document.querySelector('#tab-test [data-action="mode-whatif"]').click()); await look('What if', undefined, undefined, 1); await design();
      await named(ONE); await p.evaluate(() => { G.test.type = 'simes'; renderAll(); }); await run(FOUR); await look('Simes', 't-tight t-stack', undefined, 1); await design();
      /* the look of every template: closer columns only where the table would be cut off */
      await p.evaluate(o => loadGraph(o), example); const keys = await p.evaluate(() => [...document.querySelectorAll('#templateSelect option')].filter(o => o.value && !o.disabled && !o.hidden).map(o => o.value)); let same = 0;
      for (const k of keys) {
        await p.evaluate(() => setTab('graph')); await p.selectOption('#templateSelect', k); await p.waitForTimeout(50); const make = p.locator('.tpl-w button', { hasText: 'Create' }); if (await make.count()) { await make.first().click(); await p.waitForTimeout(50); }
        await run([0.004, 0.009, 0.011, 0.03, 0.02, 0.012, 0.001, 0.04, 0.002]); const r = await look(`template ${k}`); if (!r.table && !r.order) same++; await design();
      }
      if (same < keys.length - 6) out += `only ${same} of ${keys.length} templates have the look they had. `;
      /* a phone */
      await p.setViewportSize({ width: 360, height: 664 }); for (const [what, l] of [['long names', PFS], ['long words', HOSP], ['one long word', ONE]]) { await named(l); await run(FOUR); await look(`${what} at 360 px`, undefined, undefined, 3); await design(); }
      await named(ONE); await run(FOUR); await adj(true); await p.waitForTimeout(60); await look('the adjusted p-values at 360 px', 't-tight t-stack', undefined, 3); if (await adjLook() !== 't-tight t-stack') out += `the adjusted p-values at 360 px: "${await adjLook()}". `;
      /* on a phone the whole page scrolls: it is never shorter while the panel is written and measured, or Safari's engine moves it */
      const low = await p.evaluate(() => { const d = document.scrollingElement, H = d.scrollHeight, was = Element.prototype.getBoundingClientRect; let n = 0, least = H; Element.prototype.getBoundingClientRect = function () { if (this.closest('#tab-test')) { n++; least = Math.min(least, d.scrollHeight); } return was.call(this); }; try { renderTestPanel(); if (typeof fitTestTable === 'function') fitTestTable(); } finally { Element.prototype.getBoundingClientRect = was; } return [n > 5, least - H, d.scrollHeight - H].join(); });
      if (low !== 'true,0,0') out += `the page while the panel is measured: ${low}. `; await adj(false); await design();
      await ten(LONG); await run(TEN); await look('ten long names at 360 px', 't-tight t-stack', undefined, 3);
    } finally { await c.close(); }
    if (out) return out.slice(0, 2500);
  });
  for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + ` (${r.ms} ms)` + (r.ok ? '' : '\n      ' + r.detail));
  console.log(`\n${results.length - fails}/${results.length} browser checks passed`);
  console.log('page errors:', errors.length ? errors : 'none');
  await b.close();
  process.exit(fails || errors.length ? 1 : 0);
})();
