// Offers in the browser: a sale that starts or ends after the last build, or one just created in the admin
// (this browser's demo back office), shows at once on cards and in the menu, with the same rule as the basket
// and the books (core/offers.ts). When nothing changed since the build, nothing is redrawn.
import { catalog, loadT, lang, esc } from './store.ts';
import { refreshPrices } from './site.ts';
import { effective, running, shownOn } from '../core/offers.ts';
import type { Collection } from '../core/types.ts';

export const localDay = () => { const t = new Date(), q = new URLSearchParams(location.search).get('day'); if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q; return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
let cols: Promise<Collection[]> | null = null;
export const loadOffers = () => cols ||= (async () => {
  try { const s = localStorage.getItem('linore.offers'); if (s) return JSON.parse(s) as Collection[]; } catch { /* storage blocked */ }
  try { return await (await fetch('/data/offers.json')).json() as Collection[]; } catch { return []; }
})();
const priceHtml = (m: number, unit = '', per = '') => `<bdi><span class="price" data-eur="${m}"${unit ? ` data-unit="${unit}"` : ''}></span>${per ? `<span class="unit">${esc(per)}</span>` : ''}</bdi>`;

let done: Promise<void> | null = null;
export const applyOffers = () => done ||= (async () => {
  const all = await loadOffers(), day = localDay(), l = lang();
  // menu: only what is on today, under its own name; an offer made in the admin opens the fabric list filtered to it
  document.querySelectorAll<HTMLElement>('[data-promo]').forEach(li => { const c = all.find(x => x.id === li.dataset.promo); li.hidden = !c || !shownOn(c, day); });
  const list = document.querySelector<HTMLAnchorElement>('.nav a.has-mega')?.getAttribute('href') || `/${l}/`;
  for (const c of all.filter(x => x.nav && running(x, day) && !document.querySelector(`[data-promo="${CSS.escape(x.id)}"]`))) {
    const li = `<li data-promo="${esc(c.id)}"><a class="promo" href="${list}?offre=${encodeURIComponent(c.id)}">${esc(c.name[l] || c.name.fr || c.id)}</a></li>`;
    document.querySelectorAll('a[href$="/nouveautes/"]').forEach(a => a.closest('li')?.insertAdjacentHTML('afterend', li));
  }
  // prices on the product cards of this page
  const cards = [...document.querySelectorAll<HTMLElement>('article.card[data-id]')];
  const anyRunning = all.some(c => running(c, day)), anyBaked = cards.some(c => c.dataset.offer);
  if (!cards.length || (!anyRunning && !anyBaked)) return;
  const [cat, t] = await Promise.all([catalog(), loadT()]);
  for (const el of cards) {
    const p = cat.products.find(x => x.id === el.dataset.id);
    if (!p) continue;
    const e = effective(p, all, day);
    if (Number(el.dataset.price) === e.priceMinor && (el.dataset.offer || '') === (e.offer?.id || '')) continue;
    el.dataset.price = String(e.priceMinor); el.dataset.offer = e.offer?.id || '';
    const pr = el.querySelector('.card-price');
    if (pr) pr.innerHTML = `${priceHtml(e.priceMinor, p.unit, p.unit === 'm' ? t('card.perm') : t('card.piece'))}${e.compareAtMinor ? ` <s class="was" title="${esc(t('card.was'))}">${priceHtml(e.compareAtMinor)}</s>` : ''}`;
    const badges = el.querySelector('.card-badges');
    badges?.querySelector('.badge-offer')?.remove();
    if (badges && e.compareAtMinor) badges.insertAdjacentHTML('beforeend', `<span class="badge badge-offer">−${Math.round(100 - (e.priceMinor * 100) / e.compareAtMinor)} %</span>`);
  }
  refreshPrices();
})();
