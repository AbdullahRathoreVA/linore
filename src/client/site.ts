// Storefront entry: small, loaded on every page. Heavier features load only when used.
import { LS, lang, intl, cart, wish, consent, catalog, productHref, track, toast, loadT, esc } from './store.ts';
import { LANGS, negotiate } from '../core/i18n.ts';
import { eventOn } from '../config/events.ts';

// ---------- seasonal card: the first thing a visitor sees on the first page of a visit ----------
const qs = new URLSearchParams(location.search);
const localDay = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const real = document.documentElement.dataset.catalogue === 'real';
const evNow = real ? null : qs.get('event') || eventOn(qs.get('day') || localDay())?.id || null;
// "opening the site": a reload, a new tab, a typed address or a link from outside; not a click inside the site
const navType = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
const entry = !(document.referrer.startsWith(`${location.origin}/`) && navType !== 'reload') && !document.cookie.includes('linore_noev=1');
const noPoster = ['cart', 'checkout', 'account'].includes(document.documentElement.dataset.page || '');
let posterOpen = false;
function openPoster(w: HTMLElement, already = false) {
  posterOpen = true;
  if (!already) { w.hidden = false; requestAnimationFrame(() => w.classList.add('on')); }
  const last = document.activeElement as HTMLElement | null;
  const close = () => { w.classList.remove('on'); setTimeout(() => { w.hidden = true; }, 300); document.removeEventListener('keydown', key); posterOpen = false; last?.focus?.(); document.dispatchEvent(new Event('linore:poster-closed')); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  w.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-ev-close]')) close(); });
  w.querySelector<HTMLElement>('.ev-go')?.focus({ preventScroll: true });
  const tilt = w.querySelector<HTMLElement>('.ev-tilt');
  if (tilt && matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    w.addEventListener('pointermove', e => { const b = tilt.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5; tilt.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 10}deg)`; });
    w.addEventListener('pointerleave', () => { tilt.style.transform = ''; });
  }
}
const opened = document.querySelector<HTMLElement>('.ev-wrap.on');
if (opened) openPoster(opened, true);
else if (evNow && !noPoster && (qs.has('event') || entry)) {
  const pre = document.querySelector<HTMLElement>(`.ev-wrap[data-ev="${CSS.escape(evNow)}"]`);
  if (pre) openPoster(pre);
  else { posterOpen = true; import('./poster.ts').then(m => m.show()).catch(() => { posterOpen = false; }); } // an event the build did not foresee
}

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const page = document.documentElement.dataset.page || '';

// ---------- preferences ----------
document.addEventListener('click', e => {
  const a = (e.target as Element).closest('[data-setlang]');
  if (a) { const l = a.getAttribute('data-setlang'); LS.set('lang', l); document.cookie = `linore_lang=${l}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; }
});
function suggestLanguage() {
  const saved = LS.get<string>('lang', '');
  if (saved || LS.get('langbar', false)) return;
  const best = negotiate({ browser: navigator.languages });
  if (best === lang()) return;
  const alt = $<HTMLAnchorElement>(`[data-pick="lang"] a[data-setlang="${best}"]`);
  if (!alt) return;
  const bar = document.createElement('div');
  bar.className = 'suggest-lang';
  bar.innerHTML = `<div class="wrap"><span lang="${best}" dir="auto">${esc(LANGS[best].name)}?</span><a dir="auto" href="${alt.getAttribute('href')}" data-setlang="${best}" lang="${best}">${esc(LANGS[best].name)} →</a><button type="button" class="linklike" data-x>✕</button></div>`;
  bar.querySelector('[data-x]')!.addEventListener('click', () => { LS.set('langbar', true); bar.remove(); });
  document.querySelector('.site-header')?.before(bar);
}
// ---------- currency ----------
let rate = 0;
async function applyCurrency() {
  const cur = LS.get<'EUR' | 'USD'>('cur', 'EUR');
  $$('[data-cur-label]').forEach(e => (e.textContent = cur === 'USD' ? 'USD $' : 'EUR €'));
  if (cur === 'USD' && !rate) { try { rate = (await (await fetch('/data/rates.json')).json()).USD; } catch { rate = 1.0957; } }
  const f = new Intl.NumberFormat(intl(), { style: 'currency', currency: cur });
  $$('.price[data-eur]').forEach(el => {
    const eur = Number(el.dataset.eur);
    el.textContent = cur === 'USD' ? `≈ ${f.format(Math.round(eur * rate) / 100)}` : f.format(eur / 100);
  });
  document.documentElement.dataset.cur = cur;
}
export const refreshPrices = applyCurrency;
// ---------- header: pickers, mega menu, drawer ----------
function header() {
  $$('[data-pick]').forEach(p => {
    const b = $<HTMLButtonElement>('.pick-btn', p)!;
    b.addEventListener('click', () => { const open = !p.classList.contains('open'); $$('[data-pick]').forEach(x => { x.classList.remove('open'); $('.pick-btn', x)!.setAttribute('aria-expanded', 'false'); }); p.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); });
  });
  document.addEventListener('click', e => { if (!(e.target as Element).closest('[data-pick]')) $$('[data-pick]').forEach(x => x.classList.remove('open')); });
  $$('[data-setcur]').forEach(b => b.addEventListener('click', () => { LS.set('cur', b.dataset.setcur); applyCurrency(); b.closest('[data-pick]')?.classList.remove('open'); }));
  const mega = $('#mega-fabrics'), trig = $<HTMLAnchorElement>('.has-mega');
  if (mega && trig) {
    let timer = 0;
    const show = (on: boolean) => { mega.hidden = !on; trig.setAttribute('aria-expanded', String(on)); };
    const li = trig.parentElement!;
    for (const el of [li, mega]) { el.addEventListener('mouseenter', () => { clearTimeout(timer); if (matchMedia('(min-width:960px)').matches) show(true); }); el.addEventListener('mouseleave', () => { timer = window.setTimeout(() => show(false), 160); }); }
    trig.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); show(true); $<HTMLAnchorElement>('a', mega)?.focus(); } });
    mega.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); trig.focus(); } });
    document.addEventListener('focusin', e => { if (!mega.contains(e.target as Node) && e.target !== trig) show(false); });
  }
  const drawer = $('#drawer'), btn = $<HTMLButtonElement>('.menu-btn');
  if (drawer && btn) {
    const set = (on: boolean) => { drawer.hidden = !on; btn.setAttribute('aria-expanded', String(on)); document.body.style.overflow = on ? 'hidden' : ''; if (on) $<HTMLElement>('.drawer-close', drawer)?.focus(); else btn.focus(); };
    btn.addEventListener('click', () => set(true));
    $('.drawer-close', drawer)?.addEventListener('click', () => set(false));
    drawer.addEventListener('click', e => { if (e.target === drawer) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) set(false); });
  }
}
// ---------- counts and favourites ----------
function counts() {
  const c = cart.count(), w = wish.all();
  $$('[data-cart-count]').forEach(e => { e.textContent = String(c); e.hidden = !c; });
  $$('[data-wish-count]').forEach(e => { e.textContent = String(w.length); e.hidden = !w.length; });
  $$<HTMLButtonElement>('[data-wish]').forEach(b => b.setAttribute('aria-pressed', String(w.includes(b.dataset.wish!))));
}
document.addEventListener('click', async e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-wish]');
  if (!b) return;
  e.preventDefault();
  const on = wish.toggle(b.dataset.wish!);
  const t = await loadT();
  toast(on ? t('pdp.wished') : t('remove'));
});
document.addEventListener('linore:cart', counts);
document.addEventListener('linore:wish', counts);
// ---------- search suggestions ----------
function suggest() {
  const input = $<HTMLInputElement>('#q'), box = $('#suggest');
  if (!input || !box) return;
  const params = new URLSearchParams(location.search);
  if (page === 'search' && params.get('q')) input.value = params.get('q')!;
  let timer = 0, items: HTMLAnchorElement[] = [], sel = -1;
  const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); sel = -1; };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { close(); return; }
      const [{ suggest: sg }, cat, t] = await Promise.all([import('../core/search.js' as string), catalog(), loadT()]);
      const r = sg(cat.products, q, lang(), 5);
      const recent = LS.get<string[]>('recent', []);
      box.innerHTML = `${r.products.length ? `<p class="sg-h">${esc(t('search.products'))}</p>` : ''}${r.products.map((p: { id: string; name: Record<string, string>; variants: { id: string }[]; priceMinor: number; unit: string }) =>
        `<a role="option" href="${productHref(cat, p.id)}"><img src="/img/sw/${p.variants[0].id}.svg" alt="" width="44" height="44"><span>${esc(p.name[lang()] || p.name.fr)}<br><small>${new Intl.NumberFormat(intl(), { style: 'currency', currency: 'EUR' }).format(p.priceMinor / 100)}${p.unit === 'm' ? esc(t('card.perm')) : ''}</small></span></a>`).join('')}` +
        `${r.concepts.length ? `<p class="sg-h">${esc(t('search.ideas'))}</p>` : ''}${r.concepts.map((c: { id: string; kind: string }) => `<a role="option" href="/${lang()}/${document.querySelector('form.search')!.getAttribute('action')!.split('/')[2]}/?q=${encodeURIComponent(c.id)}">${esc(t(c.kind === 'material' ? `mat.${c.id}` : c.kind === 'colour' ? `col.${c.id}` : c.kind === 'pattern' ? `pat.${c.id}` : c.kind === 'use' ? `use.${c.id}` : c.kind === 'season' ? `season.${c.id}` : `prop.${c.id}`))}</a>`).join('')}` +
        `${!r.products.length && recent.length ? `<p class="sg-h">${esc(t('search.recent'))}</p>${recent.slice(0, 4).map(x => `<a role="option" href="${input.form!.action}?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join('')}` : ''}`;
      items = $$<HTMLAnchorElement>('a', box); sel = -1;
      box.hidden = !items.length; input.setAttribute('aria-expanded', String(!!items.length));
    }, 120);
  });
  input.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((a, i) => a.setAttribute('aria-selected', String(i === sel))); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); items[sel].click(); }
    else if (e.key === 'Escape') close();
  });
  input.form!.addEventListener('submit', () => { const q = input.value.trim(); if (q) { LS.set('recent', [q, ...LS.get<string[]>('recent', []).filter(x => x !== q)].slice(0, 8)); track('search', { query: q }, q); } });
  document.addEventListener('click', e => { if (!(e.target as Element).closest('form.search')) close(); });
}
// ---------- consent ----------
async function consentBanner(force = false) {
  if (consent.asked() && !force) return;
  // one overlay at a time: the seasonal card first, the privacy question right after it
  if (posterOpen && !force) { document.addEventListener('linore:poster-closed', () => consentBanner(), { once: true }); return; }
  const t = await loadT(), c = consent.get();
  const el = document.createElement('section');
  el.className = 'consent'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t('cc.title'));
  el.innerHTML = `<h2>${esc(t('cc.title'))}</h2><p>${esc(t('cc.text'))}</p><div class="row"><button type="button" class="btn btn-ghost" data-c="reject">${esc(t('cc.reject'))}</button><button type="button" class="btn btn-ghost" data-c="accept">${esc(t('cc.accept'))}</button></div>
<details><summary>${esc(t('cc.custom'))}</summary><label class="check"><input type="checkbox" data-k="analytics"${c.analytics ? ' checked' : ''}> <span>${esc(t('cc.analytics'))}</span></label><label class="check"><input type="checkbox" data-k="marketing"${c.marketing ? ' checked' : ''}> <span>${esc(t('cc.marketing'))}</span></label><button type="button" class="btn btn-ghost" data-c="save">${esc(t('cc.save'))}</button></details>`;
  el.addEventListener('click', e => {
    const k = (e.target as HTMLElement).dataset.c;
    if (!k) return;
    const a = k === 'accept' ? true : k === 'reject' ? false : $<HTMLInputElement>('[data-k=analytics]', el)!.checked;
    const m = k === 'accept' ? true : k === 'reject' ? false : $<HTMLInputElement>('[data-k=marketing]', el)!.checked;
    consent.set({ v: 1, analytics: a, marketing: m, at: new Date().toISOString() });
    el.remove(); document.body.classList.remove('cc-open'); document.dispatchEvent(new Event('linore:consent'));
    if (a) recordVisit();
  });
  document.body.append(el); document.body.classList.add('cc-open');
}
document.addEventListener('click', e => { if ((e.target as Element).closest('[data-open-consent]')) consentBanner(true); });
// ---------- newsletter ----------
function newsletter() {
  $$<HTMLFormElement>('[data-newsletter]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const t = await loadT(), email = $<HTMLInputElement>('input[type=email]', f)!.value;
    const list = LS.get<unknown[]>('newsletter', []);
    list.push({ email, at: new Date().toISOString(), wording: t('news.consent'), lang: lang(), source: 'home_form' });
    LS.set('newsletter', list);
    $('.form-msg', f)!.textContent = t('news.ok');
    f.reset();
  }));
}
// ---------- start ----------
header(); counts(); if (!real) { suggest(); newsletter(); suggestLanguage(); applyCurrency(); consentBanner(); }
// motion: ticker everywhere, 3D fabric on the home page, tilting cards, seasonal poster once per visit
import('./motion.ts').then(m => { m.ticker(); m.tilt(); const h = $('[data-drape-hero]'); if (h) { const go3d = () => void m.hero(h); if ('requestIdleCallback' in window) requestIdleCallback(go3d, { timeout: 1500 }); else setTimeout(go3d, 300); } });
// countdown card (Trendify style): after the big card and the privacy question, on every page, until closed
function startTimer() {
  const el = evNow && !noPoster ? document.querySelector<HTMLElement>(`.ev-timer[data-ev="${CSS.escape(evNow)}"]`) : null;
  if (!el || document.cookie.includes('linore_noev=1') || sessionStorage.getItem('linore.evt') === evNow) return;
  const end = Date.parse(el.dataset.deadline || '');
  if (!(end > Date.now())) return;
  const go = () => {
    if (posterOpen) { document.addEventListener('linore:poster-closed', go, { once: true }); return; }
    if (!consent.asked()) { document.addEventListener('linore:consent', go, { once: true }); return; }
    const box = (k: string) => el.querySelector<HTMLElement>(`[data-${k}]`)!, D = box('d'), H = box('h'), M = box('m'), S = box('s');
    let iv = 0;
    const stop = () => { clearInterval(iv); el.classList.remove('on'); setTimeout(() => { el.hidden = true; }, 300); document.body.classList.remove('has-timer'); };
    const tick = () => { const left = Math.floor((end - Date.now()) / 1000); if (left <= 0) return stop(); const p2 = (n: number) => String(n).padStart(2, '0'); D.textContent = p2(Math.floor(left / 86400)); H.textContent = p2(Math.floor(left / 3600) % 24); M.textContent = p2(Math.floor(left / 60) % 60); S.textContent = p2(left % 60); };
    tick(); iv = window.setInterval(() => { if (!document.hidden) tick(); }, 1000);
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); document.body.classList.add('has-timer');
    el.querySelector('[data-evt-close]')!.addEventListener('click', () => { sessionStorage.setItem('linore.evt', evNow || ''); stop(); });
  };
  go();
}
startTimer();
// festive particles: snow at Christmas, gold dust for Black Friday (skipped for reduced motion and in tests)
const fest = document.documentElement.className.match(/\bev-(christmas|blackfriday)\b/)?.[1] as 'christmas' | 'blackfriday' | undefined;
if (fest && !document.cookie.includes('linore_noev=1')) {
  const run = () => import('./festive.ts').then(m => m.festive(fest));
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2000 }); else setTimeout(run, 800);
}
if (!real) void import('./offers.ts').then(m => { void m.applyOffers(); void m.applyAvailability(); }).catch(() => {});
function recordVisit() {
  track('page_view', {}, document.title);
  if (LS.get('team', false) || sessionStorage.getItem('linore.city-counted')) return;
  sessionStorage.setItem('linore.city-counted', '1');
  void fetch('/api/analytics/visit', { method: 'POST', keepalive: true }).catch(() => {});
}
if (!real && consent.get().analytics) recordVisit();
$('[data-concierge]')?.addEventListener('click', async () => (await import('./concierge-ui.js' as string)).open());
const release = $('[data-design-release]');
if (release) void import('./design-store.ts').then(m => m.showPublishedDesigns(release, true));
const filterPanel = $('[data-filters]');
if (filterPanel) {
  void import('./listing.js' as string).then(m => m.init());
  if (!location.search && !document.querySelector('[data-collection]')) void import('./design-store.ts').then(m => m.showPublishedDesigns(filterPanel));
}
if (page === 'product' || page === 'product-notion') import('./pdp.js' as string).then(m => m.init());
if (['cart', 'checkout', 'account', 'wishlist', 'search'].includes(page)) import('./pages.js' as string).then(m => m.init(page));
if (page === 'product-app') import('./pages.js' as string).then(m => m.init('product'));
if (page === 'calc') import('./calc.js' as string).then(m => m.init());
if (page === 'studio') import('./studio.js' as string).then(m => m.init());
const finder = $<HTMLFormElement>('[data-finder]');
finder?.addEventListener('submit', () => { $$<HTMLInputElement>('input', finder).forEach(i => { if (i.checked && !i.value) i.disabled = true; }); });
