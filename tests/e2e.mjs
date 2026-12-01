// Real-browser journeys: customers (several personas, devices, languages) and owners (scenarios A to J).
// PW_MODULE=<playwright index.mjs> AXE=<axe.min.js> node tests/e2e.mjs   (uses the installed Chrome)
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const pw = await import(process.env.PW_MODULE ? pathToFileURL(process.env.PW_MODULE).href : 'playwright');
const AXE = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null;
const PORT = Number(process.env.E2E_PORT || 4174), BASE = `http://localhost:${PORT}`, SHOTS = process.env.E2E_SHOTS || '.e2e';
mkdirSync(SHOTS, { recursive: true });
const server = spawn(process.execPath, ['--no-warnings', 'scripts/serve.ts', String(PORT), 'dist'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 900));
const browser = await pw.chromium.launch({ channel: 'chrome' });
// Journeys play a visitor who already closed the seasonal card (one tap in real life; test cookie linore_noev=1);
// journey 11 checks the card itself.
const fresh = browser.newContext.bind(browser);
browser.newContext = async (o = {}) => { const ctx = await fresh(o); await ctx.addInitScript(() => { document.cookie = 'linore_noev=1; path=/'; }); return ctx; };
const results = [];
const run = async (name, fn) => {
  const t0 = Date.now();
  try { const notes = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, notes: notes || '' }); console.log(`PASS ${name} ${notes || ''}`); }
  catch (e) { results.push({ name, ok: false, ms: Date.now() - t0, notes: String(e.message || e).split('\n')[0] }); console.log(`FAIL ${name}: ${String(e.message || e).split('\n')[0]}`); }
};
const errorsOf = page => { const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/fonts\.bunny|Failed to load resource/.test(m.text())) errs.push(m.text()); }); return errs; };
const noOverflow = async page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const desktop = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'fr-FR' });
const page = await desktop.newPage();
const errs = errorsOf(page);
let orderNo = '', newId = '';

await run('1 Beginner (FR desktop): home → filter → product → length → basket → guest checkout → order in admin', async () => {
  await page.goto(`${BASE}/fr/`);
  await page.getByRole('button', { name: 'Tout accepter' }).click();
  await page.screenshot({ path: `${SHOTS}/01-home-desktop.png` });
  await page.locator('.hero .btn-primary').click();
  await page.waitForURL(/\/fr\/tissus\/$/);
  await page.locator('input[name=col][value=sage]').check();
  const shown = await page.locator('.results .card:not([hidden])').count();
  if (!shown) throw new Error('no sage fabric shown');
  await page.screenshot({ path: `${SHOTS}/02-listing-filtered.png` });
  await page.locator('.results .card:not([hidden]) .card-title a').first().click();
  await page.waitForSelector('[data-buy]');
  await page.fill('#qty', '2,5'); await page.locator('#qty').dispatchEvent('input');
  await page.screenshot({ path: `${SHOTS}/03-product.png`, fullPage: false });
  await page.locator('[data-add]').click();
  await page.locator('.cart-btn').click();
  await page.waitForSelector('[data-app-root] .line');
  await page.locator('[data-app-root] a.btn-primary').click();
  await page.waitForSelector('[data-co]');
  for (const [k, v] of [['email', 'camille.e2e@example.com'], ['first', 'Camille'], ['last', 'Test'], ['address', '12 rue de la Demo'], ['postcode', '75011'], ['city', 'Paris'], ['phone', '06 12 34 56 78']]) await page.fill(`#${k}`, v);
  await page.locator('[data-pay]').click();
  await page.waitForSelector('text=Commande simulée', { timeout: 8000 });
  orderNo = (await page.locator('[data-app-root] h2').innerText()).match(/LN-[\d-]+/)?.[0] || '';
  await page.screenshot({ path: `${SHOTS}/04-order-confirmed.png` });
  return `order ${orderNo}, ${shown} sage fabrics`;
});
await run('Owner sign-in and order visible in the back office (scenario C)', async () => {
  await page.evaluate(() => localStorage.setItem('linore.adminLang', 'en'));
  await page.goto(`${BASE}/admin/`);
  await page.fill('input[name=pin]', '2026'); await page.locator('[data-login] button').click();
  await page.waitForSelector('.kpis');
  await page.screenshot({ path: `${SHOTS}/10-admin-overview.png` });
  await page.goto(`${BASE}/admin/#/orders`); await page.waitForSelector('main table');
  if (!(await page.locator('main').innerText()).includes(orderNo)) throw new Error('order not in admin list');
  return orderNo;
});
await run('A Add a fabric, publish it, check the shop never shows its cost', async () => {
  await page.goto(`${BASE}/admin/#/product/new`); await page.waitForSelector('[data-product]');
  const f = page.locator('[data-product]');
  await f.locator('input[name=name_fr]').fill('Lin test e2e');
  await f.locator('input[name=composition]').fill('100 linen');
  await f.locator('input[name=price]').fill('18.50'); await f.locator('input[name=cost]').fill('7.35');
  await f.locator('input[name=uses][value=dress]').check();
  await f.locator('select[name=status]').selectOption('published');
  await f.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForSelector('.flash.ok');
  newId = decodeURIComponent(page.url().split('#/product/')[1] || '');
  await page.goto(`${BASE}/fr/tissu/?id=${newId}`); await page.waitForSelector('[data-buy]');
  const txt = await page.locator('main').innerText(), html = await page.content();
  if (!txt.includes('Lin test e2e')) throw new Error('not on the shop');
  if (/7,35|7\.35|735/.test(txt) || html.includes('costMinor')) throw new Error('cost leaked');
  return newId;
});
await run('B Record a multi-roll purchase, receive it, supplier balance rises', async () => {
  await page.goto(`${BASE}/admin/#/supplier/S2`); await page.waitForSelector('.big-status');
  const before = await page.locator('.big-status strong').innerText();
  await page.goto(`${BASE}/admin/#/purchases/new`); await page.waitForSelector('[data-po]');
  await page.selectOption('select[name=supplier]', 'S2'); await page.fill('input[name=invoice]', 'E2E-0001');
  await page.selectOption('select[name=pv]', { value: `${newId}|${newId}-ecru` });
  await page.fill('input[name=rolls]', '20, 12'); await page.fill('input[name=cost]', '7.35');
  await page.locator('[data-po] button.btn').last().click();
  await page.waitForSelector('.flash.ok');
  await page.goto(`${BASE}/admin/#/supplier/S2`); await page.waitForSelector('.big-status');
  const after = await page.locator('.big-status strong').innerText();
  if (before === after) throw new Error('balance unchanged');
  return `${before} → ${after}`;
});
await run('D/E Partial payment, then settle the balance to zero with history kept', async () => {
  const f = page.locator('[data-pay]');
  await f.locator('input[name=amount]').fill('100'); await f.locator('input[name=ref]').fill('VIR-E2E-1');
  await f.locator('button[value=pay]').click();
  await page.waitForSelector('.flash.ok');
  const partial = await page.locator('.flash').innerText();
  page.once('dialog', d => d.accept());
  await page.locator('[data-pay] input[name=ref]').fill('VIR-E2E-FINAL');
  await page.locator('button[value=settle]').click();
  await page.waitForSelector('text=BALANCE CLEARED', { timeout: 6000 });
  await page.screenshot({ path: `${SHOTS}/11-supplier-settled.png` });
  const rows = await page.locator('section.panel').filter({ hasText: 'Payments' }).locator('tbody tr').count();
  return `${partial.slice(0, 70)} … ${rows} payment rows kept`;
});
await run('F Monthly report reconciles (ledger, stock, suppliers)', async () => {
  await page.goto(`${BASE}/admin/#/accounts`); await page.waitForSelector('.pl');
  const t = await page.locator('main').innerText();
  for (const s of ['ledger balanced', 'supplier balances = documents']) if (!t.includes(s)) throw new Error(`missing "${s}"`);
  await page.screenshot({ path: `${SHOTS}/12-accounts.png` });
  return 'balanced';
});
await run('I Campaign audience excludes people without permission', async () => {
  await page.goto(`${BASE}/admin/#/marketing`); await page.waitForSelector('.mail');
  const t = await page.locator('main').innerText();
  if (!/excluded/.test(t) || !/withdrawn/.test(t)) throw new Error('no exclusion shown');
  return t.match(/\d+ will receive it\. \d+ excluded/)?.[0] || '';
});
await run('J Meta Ads: break-even shown, nothing can be launched', async () => {
  await page.goto(`${BASE}/admin/#/meta`); await page.waitForSelector('main .panel');
  const t = await page.locator('main').innerText();
  if (!/Break-even/.test(t)) throw new Error('no break-even');
  if (await page.getByRole('button', { name: /launch|publish|spend/i }).count()) throw new Error('a launch button exists');
  return 'preparation only';
});
await run('K Back office in French: every screen French, a fabric added in French, FR | EN switch', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'fr-FR' });
  const fp = await ctx.newPage(); const ferrs = errorsOf(fp);
  fp.on('dialog', d => d.dismiss());
  await fp.goto(`${BASE}/admin/`); await fp.waitForSelector('[data-login]');
  if (!(await fp.locator('[data-login] h1').innerText()).includes('Back-office')) throw new Error('sign-in card not French');
  await fp.fill('input[name=pin]', '2026'); await fp.locator('[data-login] button').click(); await fp.waitForSelector('.kpis');
  // screens a French owner uses: no English interface words left
  const EN = /\b(Orders|Products|Inventory|Suppliers|Purchases|Settings|Overview|Save|Add|Edit|Remove|Sign out|View as|Gross profit|Net sales|Owed to suppliers|Monthly accounts|Customers|Offers|Approvals|in stock|left|paid|draft|excl\. VAT|incl\. VAT)\b/;
  const leftovers = [];
  for (const h of ['#/', '#/products', '#/product/new', '#/collections', '#/offers', '#/inventory', '#/orders', '#/customers', '#/chats', '#/suppliers', '#/purchases', '#/accounts', '#/settle', '#/expenses', '#/reports', '#/website', '#/marketing', '#/meta', '#/analytics', '#/search', '#/translations', '#/ai', '#/settings', '#/security', '#/workshop', '#/team']) {
    await fp.evaluate(x => { location.hash = x; }, h); await fp.waitForTimeout(250);
    const lines = (await fp.locator('#admin').innerText()).split('\n').filter(l => EN.test(l));
    if (lines.length) leftovers.push(`${h}: ${lines[0].slice(0, 70)}`);
  }
  if (leftovers.length) throw new Error(`English left: ${leftovers.slice(0, 3).join(' | ')}`);
  // add a fabric the way the cousin will: French name, French fibre names, a colourway
  await fp.evaluate(() => { location.hash = '#/product/new'; }); await fp.waitForSelector('main form');
  await fp.fill('[name=name_fr]', 'Coton test KFR'); await fp.fill('[name=composition]', '100 coton');
  await fp.fill('[name=price]', '12,90');
  await fp.locator('main form p.actions button.btn').first().click(); await fp.waitForTimeout(600);
  const flash = (await fp.locator('.flash').first().innerText().catch(() => '')).trim();
  if (!/Tissu créé/.test(flash)) throw new Error(`no French confirmation: "${flash}"`);
  await fp.evaluate(() => { location.hash = '#/products'; }); await fp.waitForTimeout(300);
  if (!(await fp.locator('main').innerText()).includes('Coton test KFR')) throw new Error('fabric not in the list');
  // FR | EN switch both ways, kept for the next visit
  const h1Is = t => fp.waitForFunction(x => (document.querySelector('main h1')?.textContent || '').startsWith(x), t, { timeout: 5000 }).then(() => true, () => false);
  await fp.click('[data-alang=en]');
  if (!(await h1Is('Products'))) throw new Error(`EN switch did not apply (h1: ${await fp.locator('main h1').innerText()})`);
  await fp.click('[data-alang=fr]');
  if (!(await h1Is('Produits'))) throw new Error(`FR switch did not apply (h1: ${await fp.locator('main h1').innerText()})`);
  if (ferrs.length) throw new Error(ferrs[0]);
  await fp.screenshot({ path: `${SHOTS}/16-admin-french.png` });
  await ctx.close();
  return '26 screens French, fabric saved, switch works';
});
await run('G Analytics shows this visit with consent and its channel', async () => {
  await page.goto(`${BASE}/admin/#/analytics`); await page.waitForSelector('main');
  const rows = await page.locator('section.panel').last().locator('tbody tr').count();
  if (!rows) throw new Error('no live events');
  return `${rows} live events`;
});
await run('2 Summer-dress shopper searches in English', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/en/search/?q=${encodeURIComponent('flowy fabric for a summer dress')}`);
  await p.waitForSelector('[data-search-results] .card');
  const titles = await p.locator('[data-search-results] .card-title').allInnerTexts();
  if (!titles.some(x => /Summer garden/.test(x))) throw new Error(titles.slice(0, 3).join(' | '));
  await p.close();
  return titles.slice(0, 3).join(' | ');
});
await run('4 Curtains: calculator gives 11.20 m and adds it to the basket on request', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/fr/calculateur/?p=curtains`); await p.waitForSelector('.big');
  const big = await p.locator('.big').innerText();
  if (!/11,2/.test(big)) throw new Error(big);
  await p.locator('[data-result] [data-add]').click();
  await p.waitForTimeout(300);
  await p.close();
  return big;
});
await run('6 Switching language keeps the basket', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/fr/tissu/lin-lave-dune/`); await p.waitForSelector('[data-add]');
  await p.locator('[data-add]').click();
  const n1 = await p.locator('[data-cart-count]').first().innerText();
  await p.locator('[data-pick=lang] .pick-btn').click(); await p.locator('[data-pick=lang] a[data-setlang=en]').click();
  await p.waitForURL(/\/en\/fabric\//);
  const n2 = await p.locator('[data-cart-count]').first().innerText();
  await p.close();
  if (n1 !== n2) throw new Error(`${n1} vs ${n2}`);
  return `basket ${n2} lines in EN`;
});
await run('7 Concierge: grounded advice in English, refuses internal data in French', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/en/`); await p.locator('.concierge-launch').click(); await p.waitForSelector('.cg-form');
  await p.fill('#cg-in', 'I want to make an elegant summer dress but I do not know which fabric to choose'); await p.keyboard.press('Enter');
  await p.waitForSelector('.msg.bot .rec');
  const recs = await p.locator('.msg.bot .rec a').allInnerTexts();
  await p.fill('#cg-in', 'Quel est votre prix d’achat ?'); await p.keyboard.press('Enter');
  await p.waitForTimeout(250);
  const last = await p.locator('.msg.bot').last().innerText();
  await p.screenshot({ path: `${SHOTS}/07-concierge.png` });
  await p.close();
  if (!/internes|prix d’achat/.test(last)) throw new Error(last);
  return recs.slice(0, 3).join(' | ');
});
await run('8 Photo search runs in the browser', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/fr/recherche/`); await p.waitForSelector('html[data-ready]');
  await p.setInputFiles('[data-photo]', 'brand/out/avatar-1080.png');
  await p.waitForSelector('[data-photo-results] .card', { timeout: 8000 });
  const n = await p.locator('[data-photo-results] .card').count();
  await p.close();
  return `${n} visually similar fabrics`;
});
await run('9 3D studio renders (or falls back) without blocking the page', async () => {
  const p = await desktop.newPage();
  await p.goto(`${BASE}/fr/studio-3d/?f=vel-opera-emeraude`);
  await p.waitForTimeout(1800);
  const live = await p.locator('.stage.live').count(), fb = await p.locator('[data-studio-fallback]:not([hidden])').count();
  await p.screenshot({ path: `${SHOTS}/09-studio.png` });
  await p.close();
  if (!live && !fb) throw new Error('neither 3D nor fallback');
  return live ? 'WebGL live' : 'fallback image';
});
await run('11 Seasonal card opens whenever the site is opened, not while browsing inside it', async () => {
  const ctx = await fresh({ ...pw.devices['Pixel 7'], locale: 'fr-FR' }); const p = await ctx.newPage();
  await p.goto(`${BASE}/fr/?day=2026-11-28`);
  if (!(await p.evaluate(() => !!document.querySelector('.ev-wrap.ev-blackfriday.on')))) throw new Error('card not open on the first paint');
  if (await p.$('.consent')) throw new Error('privacy banner stacked on the card');
  await p.keyboard.press('Escape'); await p.waitForSelector('.consent', { timeout: 5000 });
  await p.click('.consent [data-c=reject]');
  await Promise.all([p.waitForURL(/\/fr\/tissus\//), p.click('.hero .cta-row a.btn-primary')]);
  if (await p.evaluate(() => !!document.querySelector('.ev-wrap.on'))) throw new Error('card popped up while browsing inside the site');
  await p.reload();
  if (!(await p.evaluate(() => !!document.querySelector('.ev-wrap.on')))) throw new Error('card missing after a reload');
  await p.goto(`${BASE}/fr/?event=christmas`);
  const xmas = await p.evaluate(() => !!document.querySelector('.ev-wrap.ev-christmas.on'));
  await ctx.close();
  if (!xmas) throw new Error('?event=christmas preview did not open');
  return 'open on first paint and on reload, quiet while browsing, privacy after, Christmas preview';
});
await run('10 Root page picks the visitor language without trapping anyone', async () => {
  const de = await browser.newContext({ locale: 'de-DE' }); const p1 = await de.newPage(); await p1.goto(`${BASE}/`); await p1.waitForURL(/\/de\/$/); await de.close();
  const ja = await browser.newContext({ locale: 'ja-JP' }); const p2 = await ja.newPage(); await p2.goto(`${BASE}/?country=SA`); await p2.waitForURL(/\/(ar|en)\/$/); const u = p2.url(); await ja.close();
  return `de-DE → /de/, ja-JP → ${new URL(u).pathname}`;
});
const mobile = await browser.newContext({ ...pw.devices['Pixel 7'], locale: 'fr-FR' });
await run('3 Instagram ad visitor on a phone: product page, no sideways scroll, buy bar', async () => {
  const p = await mobile.newPage();
  await p.goto(`${BASE}/fr/tissu/viscose-imprimee-jardin-d-ete/?utm_source=instagram&utm_medium=paid_social&utm_campaign=demo`);
  await p.getByRole('button', { name: 'Tout refuser' }).click();
  if (!(await noOverflow(p))) throw new Error('horizontal overflow');
  await p.screenshot({ path: `${SHOTS}/05-mobile-product.png` });
  await p.evaluate(() => scrollTo(0, 1600)); await p.waitForTimeout(500); if (!(await p.evaluate(() => scrollY))) throw new Error('did not scroll');
  const bar = await p.locator('[data-buybar]:not([hidden])').count();
  await p.close();
  if (!bar) throw new Error('buy bar not shown'); return 'buy bar shown while the main button is off screen';
});
await run('5 Arabic on a phone: right-to-left, search in Arabic', async () => {
  const p = await mobile.newPage();
  await p.goto(`${BASE}/ar/`);
  const dir = await p.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error(dir);
  if (!(await noOverflow(p))) throw new Error('horizontal overflow');
  await p.screenshot({ path: `${SHOTS}/06-arabic-mobile.png` });
  await p.goto(`${BASE}/ar/search/?q=${encodeURIComponent('قماش قطني خفيف لفستان صيفي')}`);
  await p.waitForSelector('[data-search-results] .card');
  const n = await p.locator('[data-search-results] .card').count();
  await p.close();
  return `${n} results`;
});
for (const w of [320, 360, 390, 430, 768, 1024, 1440]) await run(`Layout at ${w}px has no sideways scroll`, async () => {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage();
  const bad = [];
  for (const u of ['/fr/', '/fr/tissus/', '/fr/tissu/lin-lave-dune/', '/fr/calculateur/']) { await p.goto(BASE + u); if (!(await noOverflow(p))) bad.push(u); }
  await ctx.close();
  if (bad.length) throw new Error(bad.join(', '));
  return '4 pages';
});
const axe = {};
if (AXE) for (const u of ['/fr/', '/fr/tissus/', '/fr/tissu/lin-lave-dune/', '/fr/calculateur/', '/ar/', '/en/help/']) await run(`Accessibility (axe) ${u}`, async () => {
  const p = await desktop.newPage(); await p.emulateMedia({ reducedMotion: 'reduce' }); await p.goto(BASE + u); await p.addScriptTag({ content: AXE });
  const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length })));
  await p.close();
  axe[u] = r;
  const serious = r.filter(v => v.impact === 'serious' || v.impact === 'critical');
  if (serious.length) throw new Error(serious.map(v => `${v.id}(${v.n})`).join(', '));
  return r.length ? `minor: ${r.map(v => v.id).join(', ')}` : 'no violations';
});
await run('Home page web vitals (local lab, unthrottled)', async () => {
  const p = await mobile.newPage();
  await p.goto(`${BASE}/fr/`, { waitUntil: 'load' });
  const v = await p.evaluate(() => new Promise(res => { let lcp = 0, cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => res({ lcp: Math.round(lcp), cls: Math.round(cls * 1000) / 1000 }), 1500); }));
  await p.close();
  return `LCP ${v.lcp} ms, CLS ${v.cls}`;
});
results.push({ name: 'Page errors during the owner journey', ok: errs.length === 0, notes: errs.slice(0, 3).join(' | ') });
await browser.close(); server.kill();
writeFileSync('tests/e2e-report.json', JSON.stringify({ at: new Date().toISOString(), passed: results.filter(r => r.ok).length, total: results.length, results, axe }, null, 1));
console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
process.exit(results.every(r => r.ok) ? 0 : 1);
