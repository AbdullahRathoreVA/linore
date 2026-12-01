// Basket, checkout, account, favourites, search results and admin-created product pages.
import { LS, lang, intl, cart, wish, catalog, productHref, track, toast, loadT, esc, attribution } from './store.ts';
import type { ProductPublic } from '../core/types.ts';
import { MARKETS, market } from '../config/markets.ts';
import { lineTotal, checkQty } from '../core/money.ts';

type T = Awaited<ReturnType<typeof loadT>>;
const $ = <E extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as E | null;
const root = () => $('[data-app-root]')!;
const eur = (m: number) => new Intl.NumberFormat(intl(), { style: 'currency', currency: 'EUR' }).format(m / 100);
const len = (cm: number) => new Intl.NumberFormat(intl(), { style: 'unit', unit: 'meter', maximumFractionDigits: 2 }).format(cm / 100);
const priceSpan = (m: number) => `<span class="price" data-eur="${m}">${eur(m)}</span>`;
const nm = (p: ProductPublic) => p.name[lang()] || p.name.fr || p.id;
const segOf = (k: string) => location.pathname.split('/')[2] && k;
async function refreshPrices() { (await import('./site.js' as string)).refreshPrices(); }

export async function init(page: string) {
  const t = await loadT();
  if (page === 'cart') return cartPage(t);
  if (page === 'checkout') return checkoutPage(t);
  if (page === 'account') return accountPage(t);
  if (page === 'wishlist') return wishPage(t);
  if (page === 'search') return searchPage(t);
  if (page === 'product') return dynamicProduct(t);
}
const links = () => { const n = document.querySelector('.tools')!; const a = [...n.querySelectorAll('a')]; return { account: a[0].getAttribute('href')!, wish: a[1].getAttribute('href')!, cart: a[2].getAttribute('href')! }; };
const checkoutHref = () => `/${lang()}/${{ fr: 'commande', en: 'checkout', es: 'pedido', de: 'kasse', it: 'ordine', ar: 'checkout' }[lang()]}/`;

// ---------- basket ----------
async function cartPage(t: T) {
  const cat = await catalog(), lines = cart.all();
  if (!lines.length) { root().innerHTML = `<p>${esc(t('cart.empty'))}</p><p><a class="btn btn-primary" href="/${lang()}/">${esc(t('cart.continue'))}</a></p>`; return; }
  const { lineTotal } = await import('../core/money.ts');
  const quick = { ok: true, subtotalMinor: 0, lines: lines.map(l => {
    const p = cat.products.find(x => x.id === l.productId), v = p?.variants.find(x => x.id === l.variantId);
    if (!p || !v) return { totalMinor: 0, error: 'gone' };
    const error = v.stock === 'out' ? 'out' : p.unit === 'm' && !l.split && l.qty > v.maxCm ? 'no_continuous' : undefined;
    return { totalMinor: lineTotal(p.priceMinor, p.unit, l.qty), error };
  }) } as { ok: boolean; subtotalMinor: number; lines: { totalMinor: number; error?: string }[] };
  quick.subtotalMinor = quick.lines.reduce((a, x) => a + x.totalMinor, 0); quick.ok = quick.lines.every(x => !x.error);
  draw(quick);
  const { priceCart } = await import('./backend.js' as string);
  const real = await priceCart(lines);
  if (JSON.stringify(real.lines.map((x: { totalMinor: number; error?: string }) => [x.totalMinor, x.error || ''])) !== JSON.stringify(quick.lines.map(x => [x.totalMinor, x.error || ''])) || real.ok !== quick.ok) draw(real);
  function draw(priced: { ok: boolean; subtotalMinor: number; lines: { totalMinor: number; error?: string }[] }) {
  const rows = lines.map((l, i) => {
    const p = cat.products.find(x => x.id === l.productId), v = p?.variants.find(x => x.id === l.variantId), pr = priced.lines[i];
    if (!p || !v) return `<div class="line"><span></span><p>${esc(t('cart.changed', { msg: l.productId }))}</p><button class="icon-btn" data-rm="${i}" aria-label="${esc(t('remove'))}">✕</button></div>`;
    const err = pr.error ? `<small class="warn">${esc(t('cart.changed', { msg: pr.error === 'no_continuous' ? t('pdp.noCont', { len: len(l.qty), max: len(v.maxCm) }) : pr.error }))}</small>` : '';
    return `<div class="line"><img src="/img/sw/${v.id}.svg" alt="" width="64" height="64"><div><a href="${productHref(cat, p.id)}">${esc(nm(p))}</a><small>${esc(t(`cn.${v.colour}`))} · ${p.unit === 'm' ? esc(t('cart.line', { len: len(l.qty), price: eur(p.priceMinor) })) : `× ${l.qty}`}${l.split ? ` · ${esc(t('pdp.split'))}` : ''}</small>
<label class="sr" for="q${i}">${esc(t('pdp.length'))}</label><input id="q${i}" class="mini" data-q="${i}" value="${p.unit === 'm' ? (l.qty / 100).toString().replace('.', lang() === 'en' ? '.' : ',') : l.qty}" inputmode="decimal" size="5"> ${p.unit === 'm' ? 'm' : ''}${err}</div>
<div><strong>${priceSpan(pr.totalMinor)}</strong><br><button class="linklike" data-rm="${i}">${esc(t('remove'))}</button></div></div>`;
  }).join('');
  root().innerHTML = `<div class="two"><div class="panel">${rows}</div><aside class="panel sum"><p><span>${esc(t('cart.subtotal'))}</span><strong>${priceSpan(priced.subtotalMinor)}</strong></p><p><span>${esc(t('cart.shipping'))}</span><span>${esc(t('cart.shipLater'))}</span></p>
<p class="grand"><span>${esc(t('cart.total'))} <small>${esc(t('cart.vat'))}</small></span>${priceSpan(priced.subtotalMinor)}</p><p class="note">${esc(t('currency.note', { cur: LS.get('cur', 'EUR') }))}</p>
<a class="btn btn-primary btn-wide${priced.ok ? '' : ' disabled'}" href="${priced.ok ? checkoutHref() : '#'}" ${priced.ok ? '' : 'aria-disabled="true"'}>${esc(t('cart.checkout'))}</a><a href="/${lang()}/">${esc(t('cart.continue'))}</a></aside></div>`;
  root().addEventListener('click', e => { const i = (e.target as HTMLElement).dataset.rm; if (i !== undefined) { const ls = cart.all(); ls.splice(Number(i), 1); cart.save(ls); cartPage(t); } }, { once: true });
  root().querySelectorAll<HTMLInputElement>('[data-q]').forEach(inp => inp.addEventListener('change', () => {
    const i = Number(inp.dataset.q), ls = cart.all(), p = cat.products.find(x => x.id === ls[i].productId)!;
    const raw = parseFloat(inp.value.replace(',', '.'));
    ls[i].qty = p.unit === 'm' ? Math.round(raw * 10) * 10 : Math.max(1, Math.round(raw));
    cart.save(ls); cartPage(t);
  }));
  refreshPrices();
  }
}

// ---------- checkout ----------
async function checkoutPage(t: T) {
  const { shippingFor } = await import('../core/books.ts');
  const cat = await catalog(), lines = cart.all();
  if (!lines.length) return cartPage(t);
  const { priceCart, checkout } = await import('./backend.js' as string);
  const priced = await priceCart(lines);
  const draft = LS.get<Record<string, string>>('checkout', {});
  const countries = MARKETS.map(m => `<option value="${m.country}"${(draft.country || (lang() === 'fr' ? 'FR' : '')) === m.country ? ' selected' : ''}>${esc(m.name[lang()] || m.name.en)}${m.active ? '' : ' (—)'}</option>`).join('');
  const field = (id: string, label: string, type = 'text', ac = '', req = true) =>
    `<div class="field"><label for="${id}">${esc(label)}${req ? '' : ''}</label><input id="${id}" name="${id}" type="${type}" autocomplete="${ac}" ${req ? 'required aria-required="true"' : ''} value="${esc(draft[id] || '')}" aria-describedby="${id}-err"><span class="err" id="${id}-err"></span></div>`;
  root().innerHTML = `<p class="note">${esc(t('co.steps'))}</p><form class="two" data-co novalidate><div>
<section class="panel"><h2>${esc(t('co.contact'))}</h2><p class="note">${esc(t('co.guest'))}</p>${field('email', t('co.email'), 'email', 'email')}</section>
<section class="panel"><h2>${esc(t('co.delivery'))}</h2><div class="calc-fields">${field('first', t('co.first'), 'text', 'given-name')}${field('last', t('co.last'), 'text', 'family-name')}</div>${field('address', t('co.address'), 'text', 'street-address')}
<div class="calc-fields">${field('postcode', t('co.postcode'), 'text', 'postal-code')}${field('city', t('co.city'), 'text', 'address-level2')}</div>
<div class="field"><label for="country">${esc(t('co.country'))}</label><select id="country" name="country" autocomplete="country" aria-describedby="country-err">${countries}</select><span class="err" id="country-err"></span></div>${field('phone', t('co.phone'), 'tel', 'tel')}
<fieldset class="field"><legend>${esc(t('co.method'))}</legend><div class="ship-opts" data-methods></div><p class="note">${esc(t('co.shipSim'))}</p>${priced.freeShippingMinor > 0 ? `<p class="note">${esc(t('co.freePolicy', { total: eur(priced.freeShippingMinor) }))}</p>` : ''}</fieldset></section>
<section class="panel"><h2>${esc(t('co.payment'))}</h2><p class="demo-pay">${esc(t('co.demoPay'))}</p>
<label class="check"><input type="checkbox" name="account"> <span>${esc(t('co.account'))}</span></label><label class="check"><input type="checkbox" name="marketing"> <span>${esc(t('co.marketing'))}</span></label>
<p class="note">${esc(t('co.terms'))}</p><p class="note">${esc(t('co.reserved'))}</p><div class="pay-row"><button class="btn pay-apple" type="submit" name="pm" value="applepay" aria-label="Apple Pay"><span aria-hidden="true"></span> Pay</button><button class="btn btn-primary" type="submit" name="pm" value="card" data-pay></button></div><p class="err" data-form-err role="alert"></p></section></div>
<aside class="panel sum" data-summary></aside></form>`;
  const form = $<HTMLFormElement>('[data-co]')!;
  const methods = () => {
    const m = market(form.country.value), box = $('[data-methods]', form)!;
    box.innerHTML = m?.active ? m.methods.map((x, i) => `<label class="ship-opt"><input type="radio" name="method" value="${x.id}"${i === 0 ? ' checked' : ''}><span class="so-name">${esc(t(`co.ship.${x.id}`))}<small>${esc(t('co.days', { a: x.days[0], b: x.days[1] }))}</small></span><b class="so-price">${eur(shippingFor(m.country, x.minor, priced.freeShippingMinor, priced))}</b></label>`).join('') : `<p class="warn">${esc(t('co.noShip'))}</p>`;
    summary();
  };
  const summary = () => {
    const m = market(form.country.value), sel = (form.querySelector('input[name=method]:checked') as HTMLInputElement | null)?.value;
    const ship = m?.active ? shippingFor(m.country, (m.methods.find(x => x.id === sel) || m.methods[0]).minor, priced.freeShippingMinor, priced) : 0, total = priced.subtotalMinor + ship;
    const vat = m?.active ? Math.round(total * m.vatBp / (10000 + m.vatBp)) : 0;
    $('[data-summary]')!.innerHTML = `<h2>${esc(t('co.summary'))}</h2>${lines.map((l, i) => { const p = cat.products.find(x => x.id === l.productId), v = p?.variants.find(x => x.id === l.variantId); return p && v ? `<div class="line"><img src="/img/sw/${v.id}.svg" alt="" width="64" height="64"><div>${esc(nm(p))}<small>${esc(t(`cn.${v.colour}`))} · ${p.unit === 'm' ? len(l.qty) : `× ${l.qty}`}</small></div><strong>${priceSpan(priced.lines[i].totalMinor)}</strong></div>` : ''; }).join('')}
<p><span>${esc(t('cart.subtotal'))}</span>${priceSpan(priced.subtotalMinor)}</p><p><span>${esc(t('cart.shipping'))}</span>${m?.active ? priceSpan(ship) : '—'}</p><p class="grand"><span>${esc(t('cart.total'))}</span>${priceSpan(total)}</p><p class="note">${esc(t('co.vatIncl', { vat: eur(vat) }))} · ${esc(t('currency.note', { cur: LS.get('cur', 'EUR') }))}</p>`;
    $('[data-pay]', form)!.textContent = t('co.pay', { total: eur(total) });
    form.querySelectorAll<HTMLButtonElement>('button[name=pm]').forEach(b => { b.disabled = !m?.active || !priced.ok; });
    refreshPrices();
  };
  form.country.addEventListener('change', methods);
  form.addEventListener('change', e => { if ((e.target as HTMLInputElement).name === 'method') summary(); LS.set('checkout', Object.fromEntries(['email', 'first', 'last', 'address', 'postcode', 'city', 'country', 'phone'].map(k => [k, (form.elements.namedItem(k) as HTMLInputElement)?.value || '']))); });
  methods();
  track('begin_checkout', { ids: lines.map(l => cat.products.find(p => p.id === l.productId)?.variants.find(v => v.id === l.variantId)?.sku || l.variantId), valueMinor: priced.subtotalMinor, currency: 'EUR' });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const errs: [string, string][] = [];
    for (const k of ['email', 'first', 'last', 'address', 'postcode', 'city', 'phone']) {
      const el = form.elements.namedItem(k) as HTMLInputElement;
      el.removeAttribute('aria-invalid'); $(`#${k}-err`)!.textContent = '';
      if (!el.value.trim()) errs.push([k, t('co.req')]);
      else if (k === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value)) errs.push([k, t('co.badEmail')]);
      else if (k === 'phone' && el.value.replace(/\D/g, '').length < 8) errs.push([k, t('co.badPhone')]);
      else if (k === 'postcode' && !market(form.country.value)?.postcode.test(el.value.trim())) errs.push([k, t('co.badPost')]);
      else if (k === 'city' && !/\p{L}/u.test(el.value)) errs.push([k, t('co.badCity')]);
    }
    for (const [k, msg] of errs) { const el = form.elements.namedItem(k) as HTMLInputElement; el.setAttribute('aria-invalid', 'true'); $(`#${k}-err`)!.textContent = msg; }
    if (errs.length) { (form.elements.namedItem(errs[0][0]) as HTMLInputElement).focus(); return; }
    track('add_payment_info', { valueMinor: priced.subtotalMinor, currency: 'EUR' });
    try {
      const rates = await (await fetch('/data/rates.json')).json();
      const pm = ((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'card';
      const shipTo = { name: `${form.first.value.trim()} ${form.last.value.trim()}`, address: form.address.value.trim(), postcode: form.postcode.value.trim(), city: form.city.value.trim(), country: form.country.value, phone: form.phone.value.trim() };
      const o = await checkout(lines, { shipTo, payMethod: pm, email: form.email.value.trim(), name: `${form.first.value.trim()} ${form.last.value.trim().charAt(0)}.`, country: form.country.value,
        method: (form.querySelector('input[name=method]:checked') as HTMLInputElement)?.value || '', lang: lang(), currency: LS.get('cur', 'EUR'), usdRate: rates.USD,
        createAccount: form.account.checked, marketing: form.marketing.checked, marketingWording: t('co.marketing'), attribution: attribution() });
      track('purchase', { ids: o.lines.map((l: { variantId: string }) => cat.products.find(p => p.variants.some(v => v.id === l.variantId))?.variants.find(v => v.id === l.variantId)?.sku || l.variantId), valueMinor: o.totalMinor, currency: 'EUR' }, o.number);
      // the workshop screen shows the order within seconds: only what the team needs to cut and pack it
      // (first name, surname initial, town, postcode, country, delivery and the fabrics), never e-mail, phone, street or payment
      void fetch('/api/orders', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        number: o.number, method: (form.querySelector('input[name=method]:checked') as HTMLInputElement | null)?.value || '', country: form.country.value,
        city: form.city.value.trim(), postcode: form.postcode.value.trim(), first: form.first.value.trim(), last: form.last.value.trim().charAt(0),
        // the confirmed order lists what was bought; whether several pieces are fine is the customer's choice in the basket
        lines: o.lines.map((l: { variantId: string; qty: number }) => ({ v: l.variantId, q: l.qty, split: !!lines.find((c: { variantId: string; split?: boolean }) => c.variantId === l.variantId)?.split })),
      }) }).catch(() => { /* the shop never waits for the workshop screen */ });
      cart.clear(); LS.set('me', form.email.value.trim()); LS.del('checkout');
      const { invoiceNo, openInvoice } = await import('./invoice.ts');
      root().innerHTML = `<div class="panel"><h2>${esc(t('done.title', { n: o.number }))}</h2><p>${esc(t('done.text'))}</p><p class="inv-sent">${esc(t('inv.sent', { n: invoiceNo(o), e: o.email }))} <small>${esc(t('inv.sentDemo'))}</small></p><p><a class="btn btn-primary" href="${links().account}">${esc(t('done.track'))}</a> <button type="button" class="btn btn-ghost" data-inv>${esc(t('inv.pdf'))}</button> <a class="btn btn-ghost" href="/admin/#/orders/${o.id}">Admin (demo)</a></p></div>`;
      $('[data-inv]')!.addEventListener('click', () => openInvoice(o));
      window.scrollTo(0, 0);
    } catch (err) {
      const msg = (err as { code?: string; message: string }).code === 'cart_invalid' ? t('cart.changed', { msg: '' }) : (err as Error).message;
      $('[data-form-err]', form)!.textContent = msg;
    }
  });
}

// ---------- account ----------
async function accountPage(t: T) {
  const me = LS.get<string>('me', '');
  const { ordersFor, customerFor, setMarketing, exportData, requestDeletion } = await import('./backend.js' as string);
  if (!me) {
    root().innerHTML = `<div class="two acc-start"><form class="panel signup" id="signup" data-signup><h2>${esc(t('su.title'))}</h2><p class="lead">${esc(t('su.why'))}</p>
<div class="field"><label for="su-n">${esc(t('co.first'))}</label><input id="su-n" required autocomplete="given-name"></div><div class="field"><label for="su-e">${esc(t('acc.email'))}</label><input id="su-e" type="email" required autocomplete="email"></div>
<label class="check"><input type="checkbox" id="su-m"> <span>${esc(t('co.marketing'))}</span></label><button class="btn btn-primary">${esc(t('su.go'))}</button><p class="note">${esc(t('acc.demo'))}</p></form>
<form class="panel" data-signin><h2>${esc(t('acc.signin'))}</h2><div class="field"><label for="se">${esc(t('acc.email'))}</label><input id="se" type="email" required autocomplete="email"></div><button class="btn btn-ghost">${esc(t('acc.link'))}</button></form></div>`;
    $('[data-signin]')!.addEventListener('submit', e => { e.preventDefault(); LS.set('me', $<HTMLInputElement>('#se')!.value.trim()); accountPage(t); });
    $('[data-signup]')!.addEventListener('submit', async e => {
      e.preventDefault();
      const email = $<HTMLInputElement>('#su-e')!.value.trim(), name = $<HTMLInputElement>('#su-n')!.value.trim();
      const { signup } = await import('./backend.js' as string);
      await signup({ email, name, country: document.cookie.match(/(?:^|; )linore_country=([A-Z]{2})/)?.[1] || 'FR', lang: lang(), marketing: $<HTMLInputElement>('#su-m')!.checked, wording: t('co.marketing') });
      LS.set('me', email); toast(t('su.ok', { n: name })); track('sign_up' as never, {}); accountPage(t);
    });
    if (location.hash === '#signup') { $('#signup')!.scrollIntoView({ block: 'start' }); if (matchMedia('(hover: hover)').matches) $<HTMLInputElement>('#su-n')!.focus(); }
    return;
  }
  const [orders, cust] = await Promise.all([ordersFor(me), customerFor(me)]);
  root().innerHTML = `<div class="two"><section class="panel"><h2>${esc(t('acc.orders'))}</h2>${orders.length ? orders.map((o: { number: string; date: string; status: string; totalMinor: number; lines: { name: string; qty: number; unit: string }[]; tracking?: string }) =>
    `<div class="line"><span></span><div><strong>${esc(o.number)}</strong> · ${new Date(o.date).toLocaleDateString(intl())}<small>${esc(t(`status.${o.status}`))}${o.tracking ? ` · ${esc(o.tracking)}` : ''} · ${o.lines.map(l => `${esc(l.name)} (${l.unit === 'm' ? len(l.qty) : `× ${l.qty}`})`).join(', ')}</small><button type="button" class="linklike" data-reorder="${esc(JSON.stringify(o.lines.map(l => ({ productId: l.productId, variantId: l.variantId, qty: l.qty }))))}">${esc(t('acc.reorder'))}</button> · <button type="button" class="linklike" data-inv="${esc(o.number)}">${esc(t('inv.pdf'))}</button></div><strong>${priceSpan(o.totalMinor)}</strong></div>`).join('') : `<p>${esc(t('acc.noOrders'))}</p>`}</section>
<aside><section class="panel"><h2>${esc(t('acc.prefs'))}</h2><p>${esc(me)}</p><label class="check"><input type="checkbox" data-mk${cust?.marketing === 'opted_in' ? ' checked' : ''}> <span>${esc(t('acc.marketing'))}</span></label></section>
<section class="panel"><h2>${esc(t('acc.privacy'))}</h2><p><button class="btn btn-ghost" data-export>${esc(t('acc.export'))}</button></p><p><button class="linklike" data-delete>${esc(t('acc.delete'))}</button></p><p><button class="linklike" data-out>${esc(t('acc.signout'))}</button></p></section></aside></div>`;
  root().querySelectorAll<HTMLButtonElement>('[data-inv]').forEach(b => b.addEventListener('click', async () => { const o = orders.find((x: { number: string }) => x.number === b.dataset.inv); if (o) (await import('./invoice.ts')).openInvoice(o); }));
  root().querySelectorAll<HTMLButtonElement>('[data-reorder]').forEach(b => b.addEventListener('click', async () => {
    const cat = await catalog();
    const lines = JSON.parse(b.dataset.reorder!) as { productId: string; variantId: string; qty: number }[];
    let added = 0;
    for (const l of lines) { const v = cat.products.find(p => p.id === l.productId)?.variants.find(x => x.id === l.variantId); if (v && v.stock !== 'out') { cart.add({ ...l, split: l.qty > v.maxCm }); added++; } }
    toast(added ? t('pdp.added') : t('pdp.stock.out'), added ? { href: links().cart, label: t('cart.title') } : undefined);
  }));
  $('[data-mk]')!.addEventListener('change', async e => { await setMarketing(me, (e.target as HTMLInputElement).checked, t('acc.marketing')); toast(t('acc.saved')); });
  $('[data-export]')!.addEventListener('click', async () => { const blob = new Blob([JSON.stringify(await exportData(me), null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'linore-my-data.json'; a.click(); });
  $('[data-delete]')!.addEventListener('click', async () => { await requestDeletion(me); toast(t('acc.deleted')); });
  $('[data-out]')!.addEventListener('click', () => { LS.del('me'); accountPage(t); });
  refreshPrices();
}

// ---------- favourites ----------
async function wishPage(t: T) {
  const cat = await catalog(), ids = wish.all(), ps = cat.products.filter(p => ids.includes(p.id));
  root().innerHTML = ps.length ? `<div class="grid">${ps.map(p => miniCard(p, cat, t)).join('')}</div>` : `<p>${esc(t('wish.empty'))}</p>`;
  refreshPrices();
}
export function miniCard(p: ProductPublic, cat: { paths: Record<string, string>; fabricSeg: Record<string, string> }, t: T) {
  return `<article class="card"><a class="card-media pinked" href="${productHref(cat, p.id)}" tabindex="-1" aria-hidden="true"><img src="/img/sw/${p.variants[0].id}.svg" alt="" width="400" height="400" loading="lazy"></a><div class="card-body"><h3 class="card-title"><a href="${productHref(cat, p.id)}">${esc(nm(p))}</a></h3><p class="card-price">${priceSpan(p.priceMinor)}<span class="unit">${esc(t(p.unit === 'm' ? 'card.perm' : 'card.piece'))}</span></p><p class="card-meta">${esc(t('card.colours', { n: p.variants.length }))}</p></div><button class="heart" type="button" data-wish="${p.id}" aria-pressed="${wish.all().includes(p.id)}" aria-label="${esc(t('pdp.wish'))}"><svg class="ic" aria-hidden="true"><use href="#i-heart"/></svg></button></article>`;
}

// ---------- search results ----------
async function searchPage(t: T) {
  const q = new URLSearchParams(location.search).get('q') || '';
  const out = $('[data-search-results]')!;
  const [cat, S, rates] = await Promise.all([catalog(), import('../core/search.js' as string), fetch('/data/rates.json').then(r => r.json()).catch(() => ({ USD: 1.1 }))]);
  const photo = $<HTMLInputElement>('[data-photo]');
  const go = async () => { const f = photo?.files?.[0]; if (f) (await import('./visual.js' as string)).run(f, cat, t); };
  photo?.addEventListener('change', go);
  if (photo?.files?.length) go();
  document.documentElement.dataset.ready = '1';
  if (!q) { out.innerHTML = ''; return; }
  const r = S.search(cat.products, q, { usdRate: rates.USD });
  const chips = r.parsed.concepts.map((c: { id: string; kind: string }) => t(c.kind === 'material' ? `mat.${c.id}` : c.kind === 'colour' ? `col.${c.id}` : c.kind === 'pattern' ? `pat.${c.id}` : c.kind === 'use' ? `use.${c.id}` : c.kind === 'season' ? `season.${c.id}` : `prop.${c.id}`));
  if (r.parsed.priceMax) chips.push(`≤ ${eur(r.parsed.priceMax)}${t('card.perm')}`);
  if (r.parsed.widthMin) chips.push(`≥ ${r.parsed.widthMin} cm`);
  track('search', { query: q }, q);
  out.innerHTML = `<p class="lead">${esc(t('search.for', { q }))}</p>${chips.length ? `<p class="note">${esc(t('search.understood'))} ${chips.map((c: string) => `<span class="badge">${esc(c)}</span>`).join(' ')}</p>` : ''}
${r.relaxed.length ? `<p class="note">${esc(t('relaxed', { c: r.relaxed.join(', ') }))}</p>` : ''}${r.matches.length ? `<div class="grid">${r.matches.slice(0, 24).map((m: { product: ProductPublic }) => miniCard(m.product, cat, t)).join('')}</div>` : `<div class="empty"><h2>${esc(t('empty.title'))}</h2><p>${esc(t('empty.text'))}</p></div>`}`;
  refreshPrices();
}

// ---------- product created in the back office (not in the static build) ----------
async function dynamicProduct(t: T) {
  const params = new URLSearchParams(location.search), preview = params.get('preview'), design = params.get('design');
  if (preview || design) return (await import('./design-store.ts')).renderDesign(root(), (preview || design)!, !!preview);
  if (document.documentElement.dataset.catalogue === 'real') { root().textContent = t('notfound.text'); return; }
  const id = params.get('id');
  const cat = await catalog(), p = cat.products.find(x => x.id === id);
  if (!p) { root().innerHTML = `<p>${esc(t('notfound.text'))}</p>`; return; }
  const V = await import('../views/site.js' as string);
  const ctx = { lang: lang(), t, mode: 'demo', base: location.origin, products: cat.products, now: new Date().toISOString().slice(0, 10), collections: [], productPath: (x: ProductPublic) => productHref(cat, x.id), version: '' };
  const html = V.product(p, ctx, {}, cat.products.filter(x => x.id !== p.id && x.material === p.material).slice(0, 4));
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const main = document.getElementById('main')!;
  main.innerHTML = doc.getElementById('main')!.innerHTML;
  document.title = doc.title;
  (await import('./pdp.js' as string)).init();
  refreshPrices();
}
void segOf; void checkQty; void lineTotal;
