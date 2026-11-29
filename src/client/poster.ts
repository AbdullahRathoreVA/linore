// Seasonal 3D poster, shown once per visit on the home page and the collections when an event is on
// (Black Friday, Christmas, winter sales, spring). Every figure on it comes from the catalogue: the discount
// is the largest real one, the fabrics are real products. `?event=christmas` previews another event.
import { lang, intl, catalog, loadT, esc, productHref } from './store.ts';
import { path } from '../config/routes.ts';
import { eventsOf, type EventId } from '../config/events.ts';
import { activeEvent, today } from './motion.ts';
import type { ProductPublic } from '../core/types.ts';

const COLL: Record<EventId, string | null> = { blackfriday: 'black-friday', christmas: 'fetes', sales: null, spring: null };

export async function show() {
  const id = activeEvent() as EventId | null;
  if (!id || !(id in COLL) || document.querySelector('.ev-wrap')) return;
  const [t, cat] = await Promise.all([loadT(), catalog()]);
  const l = lang(), ps = cat.products.filter(p => p.status === 'published');
  const sale = ps.filter(p => p.compareAtMinor && p.compareAtMinor > p.priceMinor);
  const pct = Math.max(0, ...sale.map(p => Math.round((1 - p.priceMinor / p.compareAtMinor!) * 100)));
  const pickFor: Record<EventId, () => ProductPublic[]> = {
    blackfriday: () => sale,
    christmas: () => ps.filter(p => (p.collections || []).includes('fetes') || /velvet|satin|wool/.test(p.material)),
    sales: () => sale.length ? sale : ps.filter(p => p.isNew),
    spring: () => ps.filter(p => /linen|cotton/.test(p.material)),
  };
  const items = pickFor[id]().slice(0, 3);
  if (id === 'blackfriday' && !items.length) return;
  const y = Number(today().slice(0, 4)), ev = eventsOf(y).find(e => e.id === id);
  const until = ev ? new Intl.DateTimeFormat(intl(), { day: 'numeric', month: 'long' }).format(new Date(`${ev.to}T12:00:00Z`)) : '';
  const k = id === 'blackfriday' ? 'bf' : id === 'christmas' ? 'xmas' : id;
  const href = COLL[id] ? path(l, 'collections', COLL[id]!) : path(l, 'fabrics');
  const fmt = (m: number) => new Intl.NumberFormat(intl(), { style: 'currency', currency: 'EUR' }).format(m / 100);
  const cards = items.map((p, i) => {
    const v = p.variants.find(x => x.stock !== 'out') || p.variants[0];
    const off = p.compareAtMinor ? Math.round((1 - p.priceMinor / p.compareAtMinor) * 100) : 0;
    return `<a class="ev-sw s${i + 1}" href="${productHref(cat, p.id)}" tabindex="-1"><img src="/img/sw/${v.id}.svg" alt="" width="200" height="200">${off ? `<b>−${off}%</b>` : ''}<span>${esc(p.name[l] || p.name.fr)}<br><strong>${fmt(p.priceMinor)}</strong></span></a>`;
  }).join('');
  const last = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.className = `ev-wrap ev-${id}`;
  wrap.innerHTML = `<div class="ev-backdrop" data-ev-close></div>
<section class="ev-dlg" role="dialog" aria-modal="true" aria-labelledby="ev-t" aria-describedby="ev-s"><div class="ev-tilt"><div class="ev-card">
<div class="ev-bg" aria-hidden="true"></div><svg class="ev-ribbons" viewBox="0 0 600 400" aria-hidden="true" preserveAspectRatio="none"><path d="M-20 300 C 120 180, 260 380, 420 220 S 640 120, 640 160" /><path d="M-20 340 C 160 230, 280 420, 460 260 S 640 200, 640 230" /></svg>
${id === 'christmas' ? '<div class="ev-snow" aria-hidden="true"></div>' : ''}
<div class="ev-copy"><p class="ev-kicker">Linoré</p><h2 id="ev-t" class="ev-title">${esc(t(`ev.${k}.t`))}</h2><p id="ev-s" class="ev-sub">${esc(t(`ev.${k}.s`, { p: pct, d: until }))}</p>
<p class="ev-cta"><a class="btn ev-go" href="${href}">${esc(t('ev.cta'))}</a><button type="button" class="btn ev-later" data-ev-close>${esc(t('ev.later'))}</button></p></div>
<div class="ev-sws" aria-hidden="true">${cards}</div><div class="ev-shine" aria-hidden="true"></div></div></div>
<button type="button" class="ev-x" data-ev-close aria-label="${esc(t('close'))}">✕</button></section>`;
  document.body.append(wrap);
  sessionStorage.setItem('linore.ev', id);
  requestAnimationFrame(() => wrap.classList.add('on'));
  const close = () => { wrap.classList.remove('on'); setTimeout(() => wrap.remove(), 350); document.removeEventListener('keydown', key); last?.focus?.(); document.dispatchEvent(new Event('linore:poster-closed')); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  wrap.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-ev-close]')) close(); });
  (wrap.querySelector('.ev-go') as HTMLElement).focus({ preventScroll: true });
  const tilt = wrap.querySelector<HTMLElement>('.ev-tilt')!;
  if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    wrap.addEventListener('pointermove', e => {
      const b = tilt.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, yy = (e.clientY - b.top) / b.height - .5;
      tilt.style.transform = `rotateY(${x * 14}deg) rotateX(${-yy * 10}deg)`;
    });
    wrap.addEventListener('pointerleave', () => { tilt.style.transform = ''; });
  }
}
