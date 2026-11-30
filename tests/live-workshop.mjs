// The live workshop end to end, against the real worker (local: wrangler dev with a throwaway owner key and a local
// database). A staff code is created, a visitor orders in the shop, the order reaches the staff page and the TV (linked
// with its pairing code), staff move it along and the TV follows, a ticket prints with the design and colour numbers,
// revoked screens and removed staff are refused, and wrong codes are slowed down.
// Run: BASE=http://localhost:8787 KEY=<test owner key> PW_MODULE=.../playwright/index.mjs node tests/live-workshop.mjs
const BASE = process.env.BASE || 'http://localhost:8787', KEY = process.env.KEY;
const pw = await import(process.env.PW_MODULE || 'file:///D:/projects/gridline-sports/node_modules/playwright/index.mjs');
if (!KEY) throw new Error('KEY (the owner key of this worker) is needed');
const results = [];
const check = async (name, fn) => { try { const n = await fn(); results.push(`PASS ${name}${n ? ` · ${n}` : ''}`); } catch (e) { results.push(`FAIL ${name}: ${String(e.message || e).split('\n')[0]}`); } };
const api = async (path, { method = 'GET', body, auth } = {}) => {
  const r = await fetch(BASE + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const until = async (fn, ms = 25000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out'); await new Promise(r => setTimeout(r, 700)); } };

let pin = '', staffId = '', session = '';
const b = await pw.chromium.launch({ channel: 'msedge' });
const shop = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fr-FR' });
await shop.addInitScript(() => { document.cookie = 'linore_noev=1; path=/'; localStorage.setItem('linore.consent', '{"v":1,"analytics":false,"marketing":false,"at":"2026-11-30"}'); });

await check('worker and database up', async () => { const r = await api('/api/health'); if (!r.json.workshop) throw new Error(JSON.stringify(r.json)); return 'workshop on'; });
await check('owner creates a staff code; the PIN is shown once and never listed', async () => {
  const r = await api('/api/admin/staff', { method: 'POST', body: { name: 'Ali', role: 'staff' }, auth: KEY });
  if (r.status !== 200 || !/^\d{6}$/.test(r.json.pin)) throw new Error(JSON.stringify(r));
  pin = r.json.pin; staffId = r.json.id;
  const l = await api('/api/admin/staff', { auth: KEY });
  if (JSON.stringify(l.json).includes(pin) || JSON.stringify(l.json).includes('pin_hash')) throw new Error('code or hash listed');
  return `${l.json.staff.length} staff`;
});
await check('without the owner key nothing of the team is reachable', async () => {
  for (const [p, m] of [['/api/admin/staff', 'GET'], ['/api/admin/screens', 'GET'], ['/api/admin/screens/test', 'POST'], ['/api/staff/orders', 'GET'], ['/api/screen/orders', 'GET']]) {
    const r = await api(p, { method: m, ...(m === 'POST' ? { body: {} } : {}), auth: m === 'GET' && p.includes('staff/orders') ? 'not-a-real-session-token-123456' : undefined });
    if (r.status !== 401) throw new Error(`${p} → ${r.status}`);
  }
});
await check('staff sign in with their code and get their name', async () => {
  const r = await api('/api/staff/login', { method: 'POST', body: { pin } });
  if (r.status !== 200 || r.json.name !== 'Ali' || !r.json.token) throw new Error(JSON.stringify(r));
  session = r.json.token; return `${r.json.name} · ${r.json.role}`;
});
let number = '';
await check('a visitor orders in the shop; the order reaches the live workshop with design and colour numbers', async () => {
  const p = await shop.newPage();
  await p.goto(`${BASE}/fr/tissu/lin-lave-dune/`); await p.waitForSelector('[data-add]'); await p.click('[data-add]'); await p.waitForTimeout(400);
  await p.goto(await p.evaluate(() => document.querySelector('.cart-btn').href)); await p.click('.sum a.btn-wide'); await p.waitForSelector('[data-co]');
  for (const [k, v] of [['email', 'live@example.com'], ['first', 'Camille'], ['last', 'Test'], ['address', '5 rue du Tissu'], ['postcode', '69003'], ['city', 'Lyon'], ['phone', '0611223344']]) await p.fill(`#${k}`, v);
  await p.click('button[data-pay]'); await p.waitForSelector('.inv-sent', { timeout: 15000 });
  const shopNo = (await p.locator('[data-app-root] h2').innerText()).match(/LN-\d{4}-\d+/)[0];
  // the newest workshop order with that number (another demo browser may have used it: then it carries a suffix)
  const o = await until(async () => (await api('/api/staff/orders', { auth: session })).json.orders?.filter(x => x.number === shopNo || x.number.startsWith(`${shopNo}-`)).sort((a, c) => c.created_at.localeCompare(a.created_at))[0]);
  number = o.number;
  if (o.who !== 'Camille T.' || o.city !== 'Lyon' || !o.lines[0].design || !o.lines[0].colourNo) throw new Error(JSON.stringify(o).slice(0, 200));
  if (/live@example|0611223344|5 rue/.test(JSON.stringify(o))) throw new Error('private data stored');
  return `${number}${number !== shopNo ? ` (shop number ${shopNo} was taken)` : ''} · design ${o.lines[0].design} · colour ${o.lines[0].colourNo}`;
});
const tvCtx = await b.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
const tv = await tvCtx.newPage();
await check('the TV shows a code; typing it in the back office links the TV, which then shows the order', async () => {
  await tv.goto(`${BASE}/atelier/`); await tv.waitForSelector('.pair.on .code', { timeout: 15000 });
  const code = (await tv.locator('.pair .code').innerText()).replace(/\D/g, '');
  const r = await api('/api/admin/screens/pair', { method: 'POST', body: { code, name: 'Télé test' }, auth: KEY });
  if (r.status !== 200) throw new Error(JSON.stringify(r));
  await tv.waitForSelector('.lt .no b', { timeout: 20000 });
  const hasNo = await until(async () => (await tv.locator('#latest').innerText()).includes(number), 15000);
  return `code ${code} · ${hasNo ? 'order on TV' : ''}`;
});
await check('staff move the order to cutting: the TV follows by itself', async () => {
  const o = (await api('/api/staff/orders', { auth: session })).json.orders.find(x => x.number === number);
  const r = await api(`/api/staff/orders/${o.id}`, { method: 'POST', body: { status: 'cutting' }, auth: session });
  if (r.status !== 200) throw new Error(JSON.stringify(r));
  await until(async () => (await tv.locator('.t-cut b').innerText()) !== '0', 20000);
  const after = (await api('/api/staff/orders', { auth: session })).json.orders.find(x => x.number === number);
  if (after.done_by !== 'Ali') throw new Error(`done_by ${after.done_by}`);
  return 'TV counts it in cutting';
});
await check('the TV can only read', async () => {
  const token = await tv.evaluate(() => localStorage.getItem('linore.screenToken'));
  const o = (await api('/api/staff/orders', { auth: session })).json.orders[0];
  const r = await api(`/api/staff/orders/${o.id}`, { method: 'POST', body: { status: 'shipped' }, auth: token });
  if (r.status !== 401) throw new Error(`screen could move an order: ${r.status}`);
});
await check('back office: sign in with the personal code, name at the top, live tab, ticket with design number', async () => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/admin/`); await p.fill('input[name=pin]', pin); await p.locator('[data-login] button').click();
  await p.waitForSelector('.wk-o', { timeout: 20000 });
  const me = await p.locator('.me').innerText();
  if (!/Vous êtes : Ali/.test(me)) throw new Error(`top bar: ${me}`);
  if (!(await p.locator('main').innerText()).includes(number)) throw new Error('order not in the live tab');
  const card = p.locator('.wk-o').filter({ has: p.locator('header b', { hasText: new RegExp(`^${number}$`) }) });
  const [w] = await Promise.all([ctx.waitForEvent('page'), card.locator('[data-ticket]').click()]);
  await w.waitForLoadState(); const tk = await w.locator('.t').first().innerText();
  if (!/FICHE DE PRÉPARATION/.test(tk) || !/DESSIN \d+/.test(tk) || !/COLORIS \d+/.test(tk) || !/COUPER/.test(tk)) throw new Error(tk.slice(0, 160));
  await ctx.close(); return 'ticket ok';
});
await check('a screen linked by a one-time link works, and the link leaves the address bar', async () => {
  const r = await api('/api/admin/screens', { method: 'POST', body: { name: 'Ordinateur test' }, auth: KEY });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
  await p.goto(`${BASE}/atelier/#t=${r.json.token}`); await p.waitForSelector('.lt .no b', { timeout: 20000 });
  const url = p.url(); await ctx.close();
  if (url.includes(r.json.token)) throw new Error('token still in the URL');
  return 'link screen ok';
});
await check('revoking the TV stops it at its next refresh (it shows a new code)', async () => {
  const { json } = await api('/api/admin/screens', { auth: KEY });
  const s = json.screens.find(x => x.name === 'Télé test' && !x.revoked_at);
  await api(`/api/admin/screens/${s.id}`, { method: 'DELETE', auth: KEY });
  await tv.waitForSelector('.pair.on .code', { timeout: 25000 });
});
await check('a test order from the back office appears for staff', async () => {
  await api('/api/admin/screens/test', { method: 'POST', body: {}, auth: KEY });
  const o = await until(async () => (await api('/api/staff/orders', { auth: session })).json.orders.find(x => /^TEST-/.test(x.number)));
  return o.number;
});
await check('removing a staff member ends their session at once', async () => {
  await api(`/api/admin/staff/${staffId}`, { method: 'DELETE', auth: KEY });
  const r = await api('/api/staff/orders', { auth: session });
  if (r.status !== 401) throw new Error(`still ${r.status}`);
});
await check('wrong codes are slowed down (8 tries per 15 minutes)', async () => {
  let last = 0;
  for (let i = 0; i < 10; i++) last = (await api('/api/staff/login', { method: 'POST', body: { pin: String(100000 + i) } })).status;
  if (last !== 429) throw new Error(`after 10 wrong codes: ${last}`);
});
await b.close();
console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${results.length} passed`);
