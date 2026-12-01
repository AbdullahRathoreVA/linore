// Page templates: pure functions from data to HTML strings, used by the static build.
import type { Lang, ProductPublic } from '../core/types.ts';
import { LANGS, LANG_LIST, pick } from '../core/i18n.ts';
import { money, metres } from '../core/money.ts';
import { family, FAMILY_SWATCH } from '../core/colour.ts';
import { weightClass } from '../core/catalog.ts';
import { path, seg, MAT_SLUG, USE_SLUG, MATERIALS, USES, type RouteKey } from '../config/routes.ts';
import { BRAND } from '../config/brand.ts';
import { eventsOf } from '../config/events.ts';
import { shownOn } from '../core/offers.ts';
const buildDay = new Date().toISOString().slice(0, 10);
import { MARKETS } from '../config/markets.ts';
import { horizontal, LIGHT, flower } from '../core/logo.ts';
import { GUIDES, type Guide } from '../data/guides.ts';
import { PROJECTS } from '../core/calculator.ts';

export type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface Ctx {
  lang: Lang; t: Tf; mode: 'demo' | 'production'; realCatalogue?: boolean; base: string; products: ProductPublic[]; now: string;
  collections: { id: string; name: Partial<Record<Lang, string>>; nav: boolean }[]; productPath: (p: ProductPublic, l: Lang) => string; version: string;
}
export interface PageMeta { title: string; desc: string; path: string; alternates: Partial<Record<Lang, string>>; xdefault?: string; jsonld?: unknown[]; noindex?: boolean; page: string; og?: string; extraHead?: string }

export const clip = (s: string, n = 158, pad = '') => { if (pad && s.length < 70) s = `${s} ${pad}`; s = s.replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:·-]+$/, '') + '…'; };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const intl = (l: Lang) => LANGS[l].intl;
export const price = (minor: number, c: Ctx, unit?: 'm' | 'piece') =>
  `<bdi><span class="price" data-eur="${minor}"${unit ? ` data-unit="${unit}"` : ''}>${esc(money(minor, 'EUR', intl(c.lang)))}</span>${unit ? `<span class="unit">${c.t(unit === 'm' ? 'card.perm' : 'card.piece')}</span>` : ''}</bdi>`;
export const comp = (p: ProductPublic, c: Ctx) => p.composition.map(([f, n]) => `${new Intl.NumberFormat(intl(c.lang)).format(n)} % ${c.t(`fib.${f}`)}`).join(', ');
export const swatchUrl = (variantId: string) => `/img/sw/${variantId}.svg`;
const icon = (name: string) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
// the icon set itself, once per page (set by the build): works on every browser, no extra request
let SPRITE = '';
export const setSprite = (svg: string) => { SPRITE = svg; };
export const nameOf = (p: ProductPublic, l: Lang) => pick(p.name, l);

export function selvedge(p: ProductPublic, c: Ctx): string {
  const parts = p.material === 'notions' ? [c.t(`type.${p.type}`)] : [comp(p, c), p.widthCm ? `${p.widthCm} cm` : '', p.gsm ? `${p.gsm} g/m²` : ''].filter(Boolean);
  return `<p class="selvedge" aria-label="${esc(c.t('pdp.facts'))}"><span class="dots" aria-hidden="true">${p.variants.slice(0, 6).map(v => `<i style="--c:${v.hex2 || v.hex}"></i>`).join('')}</span><span>${esc(parts.join(' · '))}</span></p>`;
}
export function card(p: ProductPublic, c: Ctx, opts: { eager?: boolean } = {}): string {
  const v = p.variants[0], href = c.productPath(p, c.lang), name = nameOf(p, c.lang);
  const stock = p.variants.every(x => x.stock === 'out') ? 'out' : p.variants.some(x => x.stock === 'low') ? 'low' : 'in';
  const fams = [...new Set(p.variants.map(x => family(x.hex2 && x.hex2 !== '#FFFFFF' && family(x.hex) === 'white' ? x.hex2 : x.hex)))];
  const data = `data-id="${p.id}" data-mat="${p.material}" data-pat="${p.pattern}" data-uses="${p.uses.join(' ')}" data-col="${fams.join(' ')}" data-price="${p.priceMinor}" data-offer="${p.offer?.id || ''}" data-gsm="${p.gsm}" data-w="${p.widthCm}" data-st="${p.stretchPct > 0 ? 1 : 0}" data-op="${p.opacity}" data-season="${p.seasons.join(' ')}" data-new="${p.isNew ? 1 : 0}" data-drape="${p.drape}" data-stock="${stock}" data-created="${p.createdAt}"`;
  return `<article class="card" ${data}>
<a class="card-media pinked" href="${href}" tabindex="-1" aria-hidden="true"><img src="${swatchUrl(v.id)}" alt="" width="400" height="400" ${opts.eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}></a>
<div class="card-body"><div class="card-badges">${p.isNew ? `<span class="badge">${esc(c.t('card.new'))}</span>` : ''}${p.compareAtMinor ? `<span class="badge badge-offer">−${Math.round(100 - p.priceMinor * 100 / p.compareAtMinor)} %</span>` : ''}${stock === 'low' ? `<span class="badge badge-low">${esc(c.t('card.low'))}</span>` : ''}${stock === 'out' ? `<span class="badge badge-out">${esc(c.t(p.comingBack ? 'card.soon' : 'card.out'))}</span>` : ''}</div>
<h3 class="card-title"><a href="${href}">${esc(name)}</a></h3>
<p class="card-price">${price(p.priceMinor, c, p.unit)}${p.compareAtMinor ? ` <s class="was" title="${esc(c.t('card.was'))}">${price(p.compareAtMinor, c)}</s>` : ''}</p>
<p class="card-meta">${esc(c.t('card.colours', { n: p.variants.length }))}</p>${selvedge(p, c)}</div>
<button class="heart" type="button" data-wish="${p.id}" aria-pressed="false" aria-label="${esc(c.t('pdp.wish'))}: ${esc(name)}">${icon('heart')}</button>
</article>`;
}
export const grid = (ps: ProductPublic[], c: Ctx, eagerFirst = false) => `<div class="grid">${ps.map((p, i) => card(p, c, { eager: eagerFirst && i < 2 })).join('')}</div>`;

function head(m: PageMeta, c: Ctx): string {
  const l = c.lang, abs = (p: string) => `${c.base}${p}`;
  const alts = Object.entries(m.alternates).map(([k, v]) => `<link rel="alternate" hreflang="${k}" href="${abs(v!)}">`).join('');
  const robots = c.mode === 'demo' || m.noindex ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="robots" content="index, follow, max-image-preview:large">';
  const fonts = `https://fonts.bunny.net/css?family=cormorant-garamond:500,500i,600|figtree:400,500,600${l === 'ar' ? '|noto-naskh-arabic:400,600' : ''}&display=swap`;
  const ld = (m.jsonld || []).map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('');
  return `<!doctype html><html lang="${l}" dir="${LANGS[l].dir}" data-page="${m.page}"${c.realCatalogue ? ' data-catalogue="real"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(m.title)}</title><meta name="description" content="${esc(m.desc)}">${robots}<link rel="canonical" href="${abs(m.path)}">${alts}${m.xdefault ? `<link rel="alternate" hreflang="x-default" href="${abs(m.xdefault)}">` : ''}
<meta property="og:type" content="${m.page === 'product' ? 'product' : 'website'}"><meta property="og:site_name" content="${BRAND.name}"><meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(m.desc)}"><meta property="og:url" content="${abs(m.path)}"><meta property="og:locale" content="${LANGS[l].og}"><meta property="og:image" content="${abs(m.og || '/brand/og-default.png')}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F6F1E7"><link rel="icon" href="/brand/favicon.svg" type="image/svg+xml"><link rel="icon" href="/brand/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin><link rel="stylesheet" href="${fonts}"><link rel="stylesheet" href="/css/site.css?v=${c.version}">
<link rel="modulepreload" href="/js/client/site.js?v=${c.version}">${m.extraHead || ''}${ld}<script type="module" src="/js/client/site.js?v=${c.version}"></script></head>`;
}
function langMenu(m: PageMeta, c: Ctx): string {
  return `<div class="pick" data-pick="lang"><button type="button" class="pick-btn" aria-haspopup="true" aria-expanded="false" aria-label="${esc(c.t('lang'))}">${icon('globe')}<span>${c.lang.toUpperCase()}</span></button>
<ul class="pick-list" role="list">${LANG_LIST.map(l => `<li><a href="${m.alternates[l] || path(l)}" hreflang="${l}" lang="${l}" data-setlang="${l}"${l === c.lang ? ' aria-current="true"' : ''}>${LANGS[l].name}${LANGS[l].status === 'draft' ? ' <small>β</small>' : ''}</a></li>`).join('')}</ul></div>
<div class="pick" data-pick="cur"><button type="button" class="pick-btn" aria-haspopup="true" aria-expanded="false" aria-label="${esc(c.t('currency'))}"><span data-cur-label>EUR €</span></button>
<ul class="pick-list" role="list"><li><button type="button" data-setcur="EUR">EUR €</button></li><li><button type="button" data-setcur="USD">USD $</button></li></ul></div>`;
}
// what the shop really sells: the menus, the drawer and the colour row are built from the products themselves
const matsOf = (c: Ctx) => MATERIALS.filter(m => c.products.some(p => p.material === m));
const usesOf = (c: Ctx) => USES.filter(u => c.products.some(p => p.uses.includes(u)));
const familiesOf = (c: Ctx) => Object.keys(FAMILY_SWATCH).filter(f => c.products.some(p => p.variants.some(v => family(v.hex) === f)));
function megaMenu(c: Ctx): string {
  const l = c.lang, t = c.t;
  const mats = matsOf(c);
  return `<div class="mega" id="mega-fabrics" hidden><div class="mega-inner">
<div><p class="mega-h">${esc(t('nav.materials'))}</p><ul role="list">${mats.map(m => `<li><a href="${path(l, 'fabrics', MAT_SLUG[m][l])}">${esc(t(`mat.${m}`))}</a></li>`).join('')}</ul></div>
<div><p class="mega-h">${esc(t('nav.projects'))}</p><ul role="list">${usesOf(c).map(u => `<li><a href="${path(l, 'projects', USE_SLUG[u][l])}">${esc(t(`use.${u}`))}</a></li>`).join('')}</ul></div>
<div><p class="mega-h">${esc(t('nav.colours'))}</p><ul class="mega-colours" role="list">${familiesOf(c).map(f => `<li><a href="${path(l, 'fabrics')}?col=${f}"><i style="--c:${FAMILY_SWATCH[f]}"></i>${esc(t(`col.${f}`))}</a></li>`).join('')}</ul></div>
<div class="mega-feature"><p class="mega-h">${esc(t('nav.studio'))}</p><p>${esc(t('home.studio.text'))}</p><a class="btn btn-ghost" href="${path(l, 'studio')}">${esc(t('home.studio.cta'))}</a></div>
</div></div>`;
}
// Moving announcement line on every page. Event lines are all rendered and hidden; the browser shows
// the one that is on today, so a static build never shows an expired offer.
function ticker(c: Ctx): string {
  const t = c.t, l = c.lang;
  const disc = Math.max(0, ...c.products.filter(p => p.compareAtMinor && p.compareAtMinor > p.priceMinor).map(p => Math.round((1 - p.priceMinor / p.compareAtMinor!) * 100)));
  const ev = ([['blackfriday', t('tick.bf', { p: disc }), path(l, 'collections', 'black-friday')], ['christmas', t('tick.xmas'), path(l, 'collections', 'fetes')],
    ['sales', t('tick.sales'), path(l, 'fabrics')], ['spring', t('tick.spring'), path(l, 'fabrics')]] as const)
    .map(([id, s, href]) => `<a class="tick-item ev" data-ev="${id}" href="${href}" hidden>${esc(s)}</a>`).join('');
  const fr = MARKETS.find(m => m.country === 'FR')!, cheap = fr.methods.reduce((a, b) => (a.minor <= b.minor ? a : b));
  const shipLine = `<span class="tick-item">${esc(t('tick.ship', { d: `${cheap.days[0]}–${cheap.days[1]}`, p: money(cheap.minor, 'EUR', intl(l)) }))}</span>`;
  const items = `${ev}${shipLine}${c.mode === 'demo' ? `<span class="tick-item">${esc(t('demo'))}</span>` : ''}${[1, 2, 3, 4].map(i => `<span class="tick-item">${esc(t(`promise.${i}`))}</span>`).join('')}<span class="tick-item">${esc(t('tick.lina'))}</span>`;
  return `<div class="ticker" role="region" aria-label="${esc(t('tick.label'))}"><div class="ticker-track"><div class="tick-set">${items}</div><div class="tick-set" aria-hidden="true">${items.replace(/<a /g, '<a tabindex="-1" ')}</div></div></div>`;
}
function header(m: PageMeta, c: Ctx): string {
  const l = c.lang, t = c.t;
  if (c.realCatalogue) return `<a class="skip" href="#main">${esc(t('skip'))}</a><header class="site-header real-header"><div class="wrap"><a class="logo" href="${path(l)}" aria-label="${BRAND.name}">${horizontal(LIGHT)}</a><a href="${path(l,'fabrics')}">${esc(t('nav.fabrics'))}</a><nav aria-label="${esc(t('lang'))}">${LANG_LIST.map(x => `<a href="${m.alternates[x] || path(x)}" hreflang="${x}" lang="${x}" data-setlang="${x}"${x === l ? ' aria-current="page"' : ''}>${x.toUpperCase()}</a>`).join('')}</nav></div></header>`;
  const promos = c.collections.filter(x => x.nav && x.id !== 'nouveautes' && x.id !== 'maison');
  return `<a class="skip" href="#main">${esc(t('skip'))}</a>
${ticker(c)}
<header class="site-header"><div class="hdr wrap">
<button type="button" class="icon-btn menu-btn" aria-controls="drawer" aria-expanded="false" aria-label="${esc(t('menu'))}">${icon('menu')}</button>
<a class="logo" href="${path(l)}" aria-label="${BRAND.name}, ${esc(t('home'))}">${horizontal(LIGHT)}</a>
<form class="search" role="search" action="${path(l, 'search')}" method="get"><label class="sr" for="q">${esc(t('search.label'))}</label>
<input id="q" name="q" type="search" autocomplete="off" placeholder="${esc(t('search.ph'))}" aria-controls="suggest" aria-autocomplete="list" enterkeyhint="search">
<button type="submit" class="icon-btn" aria-label="${esc(t('search.go'))}">${icon('search')}</button><a class="icon-btn photo-btn" href="${path(l, 'search')}#photo" aria-label="${esc(t('search.photo'))}">${icon('camera')}</a>
<div id="suggest" class="suggest" role="listbox" hidden></div></form>
<nav class="tools" aria-label="${esc(t('account'))}">${langMenu(m, c)}
<a class="icon-btn acc-btn" href="${path(l, 'account')}" aria-label="${esc(t('account'))}">${icon('user')}</a>
<a class="icon-btn wish-btn" href="${path(l, 'wishlist')}" aria-label="${esc(t('wishlist'))}">${icon('heart')}<span class="count" data-wish-count hidden>0</span></a>
<a class="icon-btn cart-btn" href="${path(l, 'cart')}" aria-label="${esc(t('cart'))}">${icon('bag')}<span class="count" data-cart-count hidden>0</span></a>
<a class="join" href="${path(l, 'account')}#signup" data-join>${icon('user')}<span class="j-long">${esc(t('join'))}</span><span class="j-short">${esc(t('join.s'))}</span></a></nav>
</div>
<nav class="nav wrap" aria-label="${esc(t('nav.fabrics'))}"><ul role="list">
<li><a href="${path(l, 'fabrics')}" class="has-mega" aria-controls="mega-fabrics" aria-expanded="false">${esc(t('nav.fabrics'))}</a></li>
<li><a href="${path(l, 'collections', 'nouveautes')}">${esc(t('nav.new'))}</a></li>
${promos.map(p => `<li data-promo="${p.id}"${shownOn(p, buildDay) ? '' : ' hidden'}><a class="promo" href="${path(l, 'collections', p.id)}">${esc(pick(p.name, l))}</a></li>`).join('')}
<li><a href="${path(l, 'fabrics', MAT_SLUG.home[l])}">${esc(t('nav.home'))}</a></li>
<li><a href="${path(l, 'studio')}">${esc(t('nav.studio'))}</a></li><li><a href="${path(l, 'calc')}">${esc(t('nav.calc'))}</a></li>
<li><a href="${path(l, 'guides')}">${esc(t('nav.guides'))}</a></li></ul></nav>${megaMenu(c)}
</header>
<div class="drawer" id="drawer" hidden><div class="drawer-panel" role="dialog" aria-modal="true" aria-label="${esc(t('menu'))}"><button type="button" class="icon-btn drawer-close" aria-label="${esc(t('close'))}">${icon('close')}</button>
<div class="drawer-prefs"><p class="mega-h">${esc(t('lang'))}</p><div class="chips">${LANG_LIST.map(x => `<a href="${m.alternates[x] || path(x)}" hreflang="${x}" lang="${x}" data-setlang="${x}"${x === c.lang ? ' aria-current="true"' : ''}>${LANGS[x].name}</a>`).join('')}</div><p class="mega-h">${esc(t('currency'))}</p><div class="chips"><button type="button" data-setcur="EUR">EUR €</button><button type="button" data-setcur="USD">USD $</button></div><p><a href="${path(l, 'account')}">${esc(t('account'))}</a> · <a href="${path(l, 'wishlist')}">${esc(t('wishlist'))}</a></p></div>
<p class="mega-h">${esc(t('nav.materials'))}</p><ul role="list">${matsOf(c).map(x => `<li><a href="${path(l, 'fabrics', MAT_SLUG[x][l])}">${esc(t(`mat.${x}`))}</a></li>`).join('')}</ul>
<p class="mega-h">${esc(t('nav.projects'))}</p><ul role="list">${usesOf(c).map(u => `<li><a href="${path(l, 'projects', USE_SLUG[u][l])}">${esc(t(`use.${u}`))}</a></li>`).join('')}</ul>
<p class="mega-h">${esc(BRAND.name)}</p><ul role="list"><li><a href="${path(l, 'collections', 'nouveautes')}">${esc(t('nav.new'))}</a></li>${promos.map(p => `<li data-promo="${p.id}"${shownOn(p, buildDay) ? '' : ' hidden'}><a href="${path(l, 'collections', p.id)}">${esc(pick(p.name, l))}</a></li>`).join('')}<li><a href="${path(l, 'studio')}">${esc(t('nav.studio'))}</a></li><li><a href="${path(l, 'calc')}">${esc(t('nav.calc'))}</a></li><li><a href="${path(l, 'guides')}">${esc(t('nav.guides'))}</a></li><li><a href="${path(l, 'help')}">${esc(t('foot.help'))}</a></li></ul>
</div></div>`;
}
function footer(c: Ctx): string {
  const l = c.lang, t = c.t;
  if (c.realCatalogue) return `<footer class="site-footer real-footer"><div class="wrap"><p>${esc(BRAND.name)} · ${esc(pick(BRAND.tagline,l))}</p><a href="${path(l,'legal')}">${esc(t('foot.privacy'))}</a></div></footer>`;
  return `<footer class="site-footer"><div class="wrap foot">
<div class="foot-brand">${horizontal({ ink: '#F6F1E7', petal: '#9DB4CF', heart: '#C9A45C' })}<p>${esc(t('foot.tagline'))}</p><p class="tagline">${esc(pick(BRAND.tagline, l))}</p></div>
<div><p class="foot-h">${esc(t('foot.shop'))}</p><ul role="list"><li><a href="${path(l, 'fabrics')}">${esc(t('nav.all'))}</a></li><li><a href="${path(l, 'collections', 'nouveautes')}">${esc(t('nav.new'))}</a></li><li><a href="${path(l, 'fabrics', MAT_SLUG.notions[l])}">${esc(t('nav.notions'))}</a></li><li><a href="${path(l, 'studio')}">${esc(t('nav.studio'))}</a></li><li><a href="${path(l, 'calc')}">${esc(t('nav.calc'))}</a></li></ul></div>
<div><p class="foot-h">${esc(t('foot.help'))}</p><ul role="list"><li><a href="${path(l, 'help')}#delivery">${esc(t('foot.delivery'))}</a></li><li><a href="${path(l, 'help')}#returns">${esc(t('foot.returns'))}</a></li><li><a href="${path(l, 'help')}#contact">${esc(t('foot.contact'))}</a></li><li><a href="${path(l, 'guides')}">${esc(t('nav.guides'))}</a></li></ul></div>
<div><p class="foot-h">${esc(t('foot.about'))}</p><ul role="list"><li><a href="${path(l, 'about')}">${esc(t('about.title'))}</a></li><li><a href="${path(l, 'legal')}">${esc(t('foot.legal'))}</a></li><li><a href="${path(l, 'legal')}#privacy">${esc(t('foot.privacy'))}</a></li><li><button type="button" class="linklike" data-open-consent>${esc(t('foot.cookies'))}</button></li></ul></div>
</div><div class="wrap foot-base"><p>${c.mode === 'demo' ? esc(t('foot.demo')) : `© ${c.now.slice(0, 4)} ${BRAND.name}`}</p><p class="langs">${LANG_LIST.map(x => `<a href="${path(x)}" hreflang="${x}" lang="${x}">${LANGS[x].name}</a>`).join(' · ')}</p></div></footer>
<button type="button" class="concierge-launch" data-concierge aria-haspopup="dialog">${icon('chat')}<span>${esc(t('c.open'))}</span></button>
<div id="toast" class="toast" role="status" aria-live="polite"></div>`;
}
// Seasonal cards for the events that are on now or start within 3 weeks of the build, hidden until the
// browser opens the one that is on today. Same look as client/poster.ts (kept for an event the build missed).
function posters(c: Ctx): string {
  const l = c.lang, t = c.t, today = new Date().toISOString().slice(0, 10), soon = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);
  const y = Number(today.slice(0, 4)), recent = new Date(Date.parse(today) - 45 * 864e5).toISOString().slice(0, 10);
  const evs = [...eventsOf(y - 1), ...eventsOf(y), ...eventsOf(y + 1)].filter(e => e.to >= recent && e.from <= soon);
  const ps = c.products.filter(p => p.status === 'published' && p.material !== 'notions');
  const sale = ps.filter(p => p.compareAtMinor && p.compareAtMinor > p.priceMinor);
  const pct = Math.max(0, ...sale.map(p => Math.round((1 - p.priceMinor / p.compareAtMinor!) * 100)));
  const pick: Record<string, ProductPublic[]> = { blackfriday: sale, christmas: ['vel-opera', 'sat-gala', 'lai-refuge', 'vel-salon', 'soie-aube'].map(id => ps.find(p => p.id === id)).filter((p): p is ProductPublic => !!p), sales: sale.length ? sale : ps.filter(p => p.isNew), spring: ps.filter(p => /linen|cotton/.test(p.material)) };
  const coll: Record<string, string | null> = { blackfriday: 'black-friday', christmas: 'fetes', sales: null, spring: null };
  // Christmas: last order day for delivery in France by 23 December (slowest French method + 1 day to cut and pack)
  const workBack = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); for (let k = n; k > 0;) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) k--; } return d.toISOString().slice(0, 10); };
  const frMax = Math.max(...(MARKETS.find(m => m.country === 'FR')?.methods.map(x => x.days[1]) || [4]));
  const fmtDay = (iso: string) => new Intl.DateTimeFormat(intl(l), { day: 'numeric', month: 'long' }).format(new Date(`${iso}T12:00:00Z`));
  return evs.map(e => {
    const k = e.id === 'blackfriday' ? 'bf' : e.id === 'christmas' ? 'xmas' : e.id;
    const until = new Intl.DateTimeFormat(intl(l), { day: 'numeric', month: 'long' }).format(new Date(`${e.to}T12:00:00Z`));
    const cards = (pick[e.id] || []).slice(0, 3).map((p, i) => {
      const rich = e.id === 'christmas' ? p.variants.find(x => x.stock !== 'out' && ['bordeaux', 'emeraude', 'sapin', 'canard', 'nuit'].includes(x.colour)) : undefined;
      const v = rich || p.variants.find(x => x.stock !== 'out') || p.variants[0], off = p.compareAtMinor ? Math.round((1 - p.priceMinor / p.compareAtMinor) * 100) : 0;
      return `<a class="ev-sw s${i + 1}" href="${c.productPath(p, l)}" tabindex="-1"><img src="${swatchUrl(v.id)}" alt="" width="200" height="200">${off ? `<b>−${off}%</b>` : ''}<span>${esc(nameOf(p, l))}<br><strong>${price(p.priceMinor, c)}</strong></span></a>`;
    }).join('');
    return `<div class="ev-wrap ev-${e.id}" data-ev="${e.id}" data-from="${e.from}" data-to="${e.to}" hidden><div class="ev-backdrop" data-ev-close></div>
<section class="ev-dlg" role="dialog" aria-modal="true" aria-labelledby="ev-t-${e.id}"><div class="ev-tilt"><div class="ev-card"><div class="ev-bg" aria-hidden="true"></div><svg class="ev-ribbons" viewBox="0 0 600 400" aria-hidden="true" preserveAspectRatio="none"><path d="M-20 300 C 120 180, 260 380, 420 220 S 640 120, 640 160" /><path d="M-20 340 C 160 230, 280 420, 460 260 S 640 200, 640 230" /></svg>${e.id === 'christmas' ? '<div class="ev-snow" aria-hidden="true"></div>' : ''}
<div class="ev-copy"><p class="ev-kicker">Linoré</p><h2 id="ev-t-${e.id}" class="ev-title">${esc(t(`ev.${k}.t`))}</h2><p class="ev-sub">${esc(t(`ev.${k}.s`, { p: pct, d: until }))}</p>
<p class="ev-cta"><a class="btn ev-go" href="${coll[e.id] ? path(l, 'collections', coll[e.id]!) : path(l, 'fabrics')}">${esc(t('ev.cta'))}</a><button type="button" class="btn ev-later" data-ev-close>${esc(t('ev.later'))}</button></p></div>
<div class="ev-sws" aria-hidden="true">${cards}</div><div class="ev-shine" aria-hidden="true"></div></div></div><button type="button" class="ev-x" data-ev-close aria-label="${esc(t('close'))}">✕</button></section></div>${timerCard(e, k)}`;
  }).join('');
  function timerCard(e: { id: string; from: string; to: string }, k: string) {
    const orderBy = e.id === 'christmas' ? workBack(`${e.from.slice(0, 4)}-12-23`, frMax + 1) : e.to;
    const title = e.id === 'blackfriday' ? t('tm.bf', { p: pct }) : t(`ev.${k}.t`);
    const line = e.id === 'christmas' ? t('tm.xmas', { d: fmtDay(orderBy) }) : t('tm.ends');
    const href = coll[e.id] ? path(l, 'collections', coll[e.id]!) : path(l, 'fabrics');
    return `<aside class="ev-timer ev-timer-${e.id}" data-ev="${e.id}" data-deadline="${orderBy}T23:59:59" aria-label="${esc(title)}" hidden><button type="button" class="evt-x" data-evt-close aria-label="${esc(t('close'))}">✕</button><p class="evt-t">${esc(title)}</p><p class="evt-s">${esc(line)}</p><div class="evt-clock" role="timer">${([['d', 'tm.d'], ['h', 'tm.h'], ['m', 'tm.m'], ['s', 'tm.s']] as const).map(([x, lab]) => `<span><b data-${x}>00</b><small>${esc(t(lab))}</small></span>`).join('')}</div><a class="btn evt-go" href="${href}">${esc(t('ev.cta'))}</a></aside>`;
  }
}
const NO_POSTER = ['cart', 'checkout', 'account'];
// Runs while the page is still being read, so the card is already open on the first paint (no file to wait for).
// It opens whenever someone opens the site (reload, new tab, typed address, a link from outside), not while they
// click from page to page inside it. ?event=<id> always shows it; the cookie linore_noev=1 hides it (browser tests).
// The script's hash is allowed in the Content-Security-Policy.
export const POSTER_JS = "(function(){try{var q=location.search,f=(q.match(/[?&]event=([a-z]+)/)||[])[1],t=new Date(),d=(q.match(/[?&]day=(\\d{4}-\\d{2}-\\d{2})/)||[])[1]||t.getFullYear()+'-'+('0'+(t.getMonth()+1)).slice(-2)+'-'+('0'+t.getDate()).slice(-2),w=document.querySelectorAll('.ev-wrap'),e=null;for(var i=0;i<w.length;i++){var x=w[i];if(f?x.getAttribute('data-ev')===f:d>=x.getAttribute('data-from')&&d<=x.getAttribute('data-to')){e=x;break}}if(!e)return;document.documentElement.className+=' ev-'+e.getAttribute('data-ev');if(document.cookie.indexOf('linore_noev=1')>-1)return;var n=performance.getEntriesByType?performance.getEntriesByType('navigation')[0]:null,r=document.referrer,inside=!!r&&r.indexOf(location.origin+'/')===0;if(!f&&inside&&!(n&&n.type==='reload'))return;e.hidden=false;e.className+=' on';}catch(err){}})();";
export function page(m: PageMeta, c: Ctx, body: string): string {
  const ev = c.realCatalogue || NO_POSTER.includes(m.page || '') ? '' : posters(c);
  return `${head(m, c)}<body>${SPRITE}${header(m, c)}<main id="main" tabindex="-1">${body}</main>${footer(c)}${ev}${ev ? `<script>${POSTER_JS}</script>` : ''}</body></html>`;
}
const crumbs = (items: [string, string?][], c: Ctx) =>
  `<nav class="crumbs wrap" aria-label="breadcrumb"><ol>${items.map(([name, href], i) => `<li>${href && i < items.length - 1 ? `<a href="${href}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`}</li>`).join('')}</ol></nav>`;
export const crumbLd = (items: [string, string][], c: Ctx) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${c.base}${href}` })) });
export const orgLd = (c: Ctx) => ({ '@context': 'https://schema.org', '@type': 'OnlineStore', '@id': `${c.base}/#org`, name: BRAND.name, url: `${c.base}/`, logo: `${c.base}/brand/logo-horizontal.png`,
  description: pick(BRAND.descriptor, c.lang), slogan: pick(BRAND.tagline, c.lang), email: BRAND.email, knowsLanguage: LANG_LIST,
  ...(c.mode === 'demo' ? { disambiguatingDescription: 'Demonstration website with fictional products' } : {}) });

// ---------- real catalogue preview ----------
const realText = {
  fr: ['Tissus d’habillement au mètre', 'Notre première collection se prépare.', 'Choisissez le tissu. À vous de créer.', 'Le catalogue ouvrira après vérification des références et des stocks.', 'Les commandes ne sont pas encore ouvertes.', 'Nous ne proposons aucun formulaire de commande ou d’inscription pendant la préparation du catalogue. Le site mémorise votre choix de langue sur votre appareil. Le service d’hébergement traite les informations techniques nécessaires à l’affichage des pages.'],
  en: ['Clothing fabrics by the metre', 'Our first collection is taking shape.', 'Choose the fabric. Yours to make.', 'The catalogue will open after the fabric details and stock are verified.', 'Ordering opens later.', 'There are no order or sign-up forms while the catalogue is in preparation. The site saves your language choice on your device. The hosting service processes technical information needed to deliver the pages.'],
  es: ['Telas de moda por metros', 'Estamos preparando la primera colección.', 'Elige tu tela. Te toca crear.', 'El catálogo abrirá después de comprobar las referencias y las existencias.', 'Los pedidos abrirán más adelante.', 'Durante la preparación del catálogo no hay formularios de pedido ni de registro. El sitio guarda tu idioma en el dispositivo. El servicio de alojamiento procesa los datos técnicos para mostrar las páginas.'],
  de: ['Bekleidungsstoffe als Meterware', 'Unsere erste Kollektion entsteht.', 'Wähle deinen Stoff. Gestalte dein eigenes Stück.', 'Der Katalog öffnet nach Prüfung der Stoffdetails und Bestände.', 'Bestellungen sind zu einem späteren Zeitpunkt möglich.', 'Während der Katalog vorbereitet wird, sind Bestell- und Anmeldeformulare geschlossen. Die Spracheinstellung wird auf deinem Gerät gespeichert. Der Hostingdienst verarbeitet die technischen Daten für die Seitenauslieferung.'],
  it: ['Tessuti per abbigliamento al metro', 'La nostra prima collezione prende forma.', 'Scegli il tessuto. Sta a te creare.', 'Il catalogo aprirà dopo la verifica dei dati dei tessuti e delle disponibilità.', 'Gli ordini apriranno più avanti.', 'Durante la preparazione del catalogo non sono disponibili moduli d’ordine o iscrizione. Il sito salva la lingua sul dispositivo. Il servizio di hosting elabora i dati tecnici per mostrare le pagine.'],
  ar: ['أقمشة للملابس بالمتر', 'نعمل على إعداد مجموعتنا الأولى.', 'اختر قماشك وأبدع بلمستك.', 'سنفتح الكتالوج بعد التحقق من مواصفات الأقمشة والمخزون.', 'الطلبات ستفتح لاحقًا.', 'لا توجد نماذج طلب أو تسجيل أثناء إعداد الكتالوج. يحفظ الموقع اللغة على جهازك. تعالج خدمة الاستضافة المعلومات التقنية اللازمة لعرض الصفحات.'],
};
export function realLanding(c: Ctx, alternates: PageMeta['alternates'], list: boolean) {
  const [title, intro, line, empty, closed] = realText[c.lang], href = path(c.lang,'fabrics');
  const body = list ? `<section class="wrap section real-list"><h1>${esc(title)}</h1><div data-design-release><p>${esc(empty)}</p></div><p class="note">${esc(closed)}</p></section>` :
    `<section class="hero wrap real-hero"><div class="hero-copy"><p class="kicker">${esc(title)}</p><h1>${esc(intro)}</h1><p class="lead">${esc(line)}</p><p><a class="btn btn-primary" href="${href}">${esc(c.t('hero.cta'))}</a></p></div><div class="real-weave" aria-hidden="true"><span></span><span></span><span></span></div></section><section class="wrap" data-design-release></section>`;
  return page({ title: BRAND.name + ' · ' + title, desc: intro + ' ' + line, path: list ? href : path(c.lang), alternates, noindex: true, page: list ? 'real-catalogue' : 'real-home' }, c, body);
}
export function realPrivacy(c: Ctx, alternates: PageMeta['alternates']) {
  const title = c.t('foot.privacy');
  return page({ title: title + ' · ' + BRAND.name, desc: realText[c.lang][5], path: path(c.lang, 'legal'), alternates, noindex: true, page: 'real-privacy' }, c, `<section class="wrap section"><h1>${esc(title)}</h1><p class="lead">${esc(realText[c.lang][5])}</p></section>`);
}

// ---------- home ----------
// Hero: a real piece of fabric hanging from a brass rail, in WebGL (see client/drape.ts). Until the 3D is
// ready, and on devices without WebGL, the same fabric shows as a still image with folds, so nothing jumps.
const HERO_FABRICS: [string, string][] = [['sat-gala', 'emeraude'], ['vis-jardin', 'terracotta'], ['vel-opera', 'bordeaux'], ['lin-dune', 'terracotta'], ['soie-aube', 'champagne'], ['vel-salon', 'canard'], ['cot-prairie', 'rose'], ['lai-refuge', 'camel']];
function drapeHero(c: Ctx): string {
  const l = c.lang, t = c.t;
  const want = new Map(HERO_FABRICS);
  const ps = HERO_FABRICS.map(([id]) => c.products.find(p => p.id === id)).filter((p): p is ProductPublic => !!p);
  const vOf = (p: ProductPublic) => p.variants.find(v => v.colour === want.get(p.id) && v.stock !== 'out') || p.variants.find(v => v.stock !== 'out') || p.variants[0];
  const info = (p: ProductPublic) => `<span class="dh-name">${esc(nameOf(p, l))}</span><span class="dh-price">${p.compareAtMinor && p.compareAtMinor > p.priceMinor ? `<s>${price(p.compareAtMinor, c)}</s> ` : ''}${price(p.priceMinor, c, p.unit)}</span><small>${esc(t('hero.see'))}</small>`;
  const p0 = ps[0];
  return `<div class="hero-art drape-hero" data-drape-hero>
<div class="dh-stage"><span class="dh-rail" aria-hidden="true"></span><img class="dh-still" src="${swatchUrl(vOf(p0).id)}" alt="" width="400" height="400" fetchpriority="high"><span class="dh-folds" aria-hidden="true"></span><canvas class="dh-canvas" aria-hidden="true"></canvas><p class="dh-hint" aria-hidden="true">${icon('cube')} ${esc(t('hero.hint'))}</p></div>
<div class="dh-tag"><button type="button" class="dh-btn" data-dh-prev aria-label="${esc(t('hero.prev'))}">‹</button><a class="dh-info" href="${c.productPath(p0, l)}">${info(p0)}</a><button type="button" class="dh-btn" data-dh-next aria-label="${esc(t('hero.next'))}">›</button></div>
<template data-dh-items>${ps.map(p => `<span data-id="${p.id}" data-href="${c.productPath(p, l)}" data-src="${swatchUrl(vOf(p).id)}" data-sheen="${Math.min(1, (p.sheen || 0) / 3).toFixed(2)}"${p.material === 'velvet' ? ' data-velvet' : ''}>${info(p)}</span>`).join('')}</template></div>`;
}
function picksRow(c: Ctx): string {
  const sale = c.products.filter(p => p.compareAtMinor && p.compareAtMinor > p.priceMinor && p.status === 'published');
  const more = ['sat-gala', 'vel-opera', 'soie-aube', 'jer-mariniere', 'vel-sillon', 'cot-prairie', 'lai-refuge', 'jac-losange'].map(id => c.products.find(p => p.id === id)).filter((p): p is ProductPublic => !!p && !sale.includes(p));
  const ps = [...sale, ...more].slice(0, 10);
  return `<section class="picks-band" aria-labelledby="picks-h"><div class="wrap section-head"><h2 id="picks-h">${esc(c.t('home.picks'))}</h2><a class="more" href="${path(c.lang, 'fabrics')}">${esc(c.t('all'))}</a></div>
<div class="picks wrap" role="list">${ps.map((p, i) => `<div role="listitem">${card(p, c, { eager: i < 2 })}</div>`).join('')}</div></section>`;
}
export function home(c: Ctx, alternates: PageMeta['alternates']): string {
  const l = c.lang, t = c.t, ps = c.products;
  const newIn = ps.filter(p => p.isNew).slice(0, 8);
  const projects = ['dress', 'curtains', 'kids', 'evening', 'cushions', 'beginner'];
  const projImg: Record<string, string> = { dress: 'vis-jardin-sauge', curtains: 'lin-lumiere-blanc', kids: 'cot-confettis-ocre', evening: 'vel-opera-emeraude', cushions: 'jac-losange-or', beginner: 'cot-guinguette-bleu' };
  const mats = ['cotton', 'linen', 'viscose', 'jersey', 'silk', 'velvet', 'wool', 'home'];
  const matImg: Record<string, string> = { cotton: 'cot-prairie-ecru', linen: 'lin-dune-naturel', viscose: 'vis-ondine-canard', jersey: 'jer-essentiel-marine', silk: 'soie-aube-champagne', velvet: 'vel-sillon-camel', wool: 'lai-refuge-camel', home: 'vel-salon-sauge' };
  const body = `<section class="hero wrap">
<div class="hero-copy"><p class="kicker">${esc(t('hero.kicker'))}</p><h1>${esc(t('hero.title'))}</h1><p class="lead">${esc(t('hero.text'))}</p>
<p class="cta-row"><a class="btn btn-primary" href="${path(l, 'fabrics')}">${esc(t('hero.cta'))}</a><a class="btn btn-ghost" href="#finder">${esc(t('hero.cta2'))}</a></p></div>
${drapeHero(c)}
</section>
${picksRow(c)}
<ul class="promise wrap ruler" role="list">${[1, 2, 3, 4].map(i => `<li>${icon(['selvedge', 'scissors', 'calc', 'cube'][i - 1])}<span>${esc(t(`promise.${i}`))}</span></li>`).join('')}</ul>
<section class="wrap section"><div class="section-head"><h2>${esc(t('home.projects'))}</h2><p>${esc(t('home.projects.sub'))}</p></div>
<ul class="tiles" role="list">${projects.map(u => `<li><a class="tile" href="${path(l, 'projects', USE_SLUG[u][l])}"><img src="${swatchUrl(projImg[u])}" alt="" width="400" height="400" loading="lazy"><span>${esc(t(`use.${u}`))}</span></a></li>`).join('')}</ul></section>
<section class="wrap section"><div class="section-head"><h2>${esc(t('home.materials'))}</h2></div>
<ul class="materials" role="list">${mats.map(m => `<li><a href="${path(l, 'fabrics', MAT_SLUG[m][l])}"><img class="pinked" src="${swatchUrl(matImg[m])}" alt="" width="400" height="400" loading="lazy"><strong>${esc(t(`mat.${m}`))}</strong><span>${esc(t(`mat.${m}.d`))}</span></a></li>`).join('')}</ul></section>
<section class="finder-band" id="finder"><div class="wrap finder"><h2>${esc(t('finder.title'))}</h2>
<form class="finder-form" action="${path(l, 'fabrics')}" method="get" data-finder>
<fieldset><legend>${esc(t('finder.q1'))}</legend><div class="chips">${['dress', 'top', 'trousers', 'curtains', 'cushions', 'kids', 'evening'].map((u, i) => `<label class="chip"><input type="radio" name="use" value="${u}"${i === 0 ? ' checked' : ''}><span>${esc(t(`use.${u}`))}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>${esc(t('finder.q2'))}</legend><div class="chips">${[['any', ''], ['flowy', 'flowy'], ['crisp', 'crisp'], ['stretch', 'stretch'], ['warm', 'warm']].map(([k, v], i) => `<label class="chip"><input type="radio" name="feel" value="${v}"${i === 0 ? ' checked' : ''}><span>${esc(t(`feel.${k}`))}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>${esc(t('finder.q3'))}</legend><div class="chips">${[['any', ''], ['lt', '0-1200'], ['mid', '1200-2000'], ['gt', '2000-']].map(([k, v], i) => `<label class="chip"><input type="radio" name="price" value="${v}"${i === 0 ? ' checked' : ''}><span data-budget="${k}">${esc(t(`budget.${k}`, { p: money(k === 'lt' ? 1200 : 2000, 'EUR', intl(l)), a: money(1200, 'EUR', intl(l)), b: money(2000, 'EUR', intl(l)) }))}</span></label>`).join('')}</div></fieldset>
<button class="btn btn-primary" type="submit">${esc(t('finder.go'))}</button></form></div></section>
<section class="wrap section"><div class="section-head"><h2>${esc(t('home.new'))}</h2><a class="more" href="${path(l, 'collections', 'nouveautes')}">${esc(t('all'))}</a></div>${grid(newIn, c)}</section>
<section class="wrap section"><div class="section-head"><h2>${esc(t('home.colours'))}</h2></div><ul class="colour-row" role="list">${familiesOf(c).map(f => `<li><a href="${path(l, 'fabrics')}?col=${f}"><i style="--c:${FAMILY_SWATCH[f]}"></i><span>${esc(t(`col.${f}`))}</span></a></li>`).join('')}</ul></section>
<section class="wrap split section"><div class="split-card studio-card"><div><h2>${esc(t('home.studio'))}</h2><p>${esc(t('home.studio.text'))}</p><a class="btn btn-primary" href="${path(l, 'studio')}">${esc(t('home.studio.cta'))}</a><p class="note">${esc(t('studio.note'))}</p></div><img src="/img/studio-poster.svg" alt="" width="560" height="420" loading="lazy"></div>
<div class="split-card calc-card"><div><h2>${esc(t('home.calc'))}</h2><p>${esc(t('home.calc.text'))}</p><a class="btn btn-ghost" href="${path(l, 'calc')}">${esc(t('home.calc.cta'))}</a></div><div class="tape" aria-hidden="true"></div></div></section>
${['fr', 'en', 'es'].includes(l) ? `<section class="wrap section"><div class="section-head"><h2>${esc(t('home.guides'))}</h2><a class="more" href="${path(l, 'guides')}">${esc(t('all'))}</a></div><ul class="guides" role="list">${GUIDES.slice(0, 3).map(g => guideCard(g, c)).join('')}</ul></section>` : ''}
<section class="wrap section trust"><h2>${esc(t('home.trust'))}</h2><ul role="list">${[1, 2, 3, 4].map(i => `<li>${esc(t(`home.trust.${i}`))}</li>`).join('')}</ul></section>
<section class="news-band"><form class="wrap news" data-newsletter><div><h2>${esc(t('news.title'))}</h2><p>${esc(t('news.text'))}</p></div><div class="news-fields"><label class="sr" for="news-email">${esc(t('news.email'))}</label><input id="news-email" type="email" required placeholder="${esc(t('news.email'))}" autocomplete="email"><label class="check"><input type="checkbox" required> <span>${esc(t('news.consent'))}</span></label><button class="btn btn-primary" type="submit">${esc(t('news.cta'))}</button><p class="form-msg" role="status"></p></div></form></section>`;
  return page({ title: t('meta.home.title'), desc: t('meta.home.desc'), path: path(l), alternates, xdefault: '/', page: 'home', jsonld: [orgLd(c), { '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND.name, url: `${c.base}${path(l)}`, inLanguage: l, potentialAction: { '@type': 'SearchAction', target: `${c.base}${path(l, 'search')}?q={q}`, 'query-input': 'required name=q' } }] }, c, body);
}
const guideCard = (g: Guide, c: Ctx) => `<li><a class="guide-card" href="${path(c.lang, 'guides', g.slug[c.lang])}"><span class="guide-kicker">${esc(c.t('guide.min', { n: g.minutes }))}</span><strong>${esc(g.title[c.lang])}</strong><span>${esc(g.desc[c.lang])}</span></a></li>`;

// ---------- listing ----------
export interface ListingDef { kind: 'all' | 'material' | 'use' | 'collection'; key: string; title: string; intro: string; products: ProductPublic[]; path: string; alternates: PageMeta['alternates'] }
function related(d: ListingDef, c: Ctx): string {
  const t = c.t, l = c.lang, count = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  if (d.kind === 'material' && d.key !== 'notions') {
    const uses = count(d.products.flatMap(p => p.uses)).slice(0, 3);
    return uses.length ? `<section class="wrap section"><div class="section-head"><h2>${esc(t('home.projects'))}</h2></div><ul class="guides" role="list">${uses.map(u => `<li><a class="guide-card" href="${path(l, 'projects', USE_SLUG[u][l])}"><strong>${esc(t(`use.${u}`))}</strong><span>${esc(t(`use.${u}.d`))}</span></a></li>`).join('')}</ul></section>` : '';
  }
  if (d.kind === 'use' || d.key === 'notions') {
    const mats = d.key === 'notions' ? ['cotton', 'linen', 'viscose'] : count(d.products.map(p => p.material)).slice(0, 3);
    return `<section class="wrap section"><div class="section-head"><h2>${esc(t('home.materials'))}</h2></div><ul class="guides" role="list">${mats.map(m => `<li><a class="guide-card" href="${path(l, 'fabrics', MAT_SLUG[m][l])}"><strong>${esc(t(`mat.${m}`))}</strong><span>${esc(t(`mat.${m}.d`))}</span></a></li>`).join('')}</ul></section>`;
  }
  return '';
}
export function listing(d: ListingDef, c: Ctx): string {
  const t = c.t, l = c.lang;
  const facet = (name: string, label: string, values: [string, string][]) => values.length < 2 ? '' :
    `<fieldset class="facet"><legend>${esc(label)}</legend>${values.map(([v, txt]) => `<label class="check"><input type="checkbox" name="${name}" value="${v}"> <span>${esc(txt)}</span> <small data-count="${name}:${v}"></small></label>`).join('')}</fieldset>`;
  const has = (fn: (p: ProductPublic) => string[]) => [...new Set(d.products.flatMap(fn))];
  const filters = `<form class="filters" data-filters aria-label="${esc(t('list.filters'))}">
${d.kind !== 'material' ? facet('mat', t('f.material'), has(p => [p.material]).map(m => [m, t(`mat.${m}`)])) : ''}
${facet('col', t('f.colour'), has(p => p.variants.map(v => family(v.hex2 && family(v.hex) === 'white' ? v.hex2 : v.hex))).map(f => [f, t(`col.${f}`)]))}
${facet('pat', t('f.pattern'), has(p => [p.pattern]).map(x => [x, t(`pat.${x}`)]))}
${d.kind !== 'use' ? facet('use', t('f.use'), has(p => p.uses).map(u => [u, t(`use.${u}`)])) : ''}
${facet('w', t('f.weight'), has(p => p.gsm ? [weightClass(p.gsm)] : []).map(x => [x, t(`w.${x}`)]))}
${facet('st', t('f.stretch'), has(p => [p.stretchPct > 0 ? '1' : '0']).map(x => [x, t(x === '1' ? 'st.yes' : 'st.none')]))}
${facet('op', t('f.opacity'), has(p => [p.opacity]).map(x => [x, `${t(`opac.${x}`)}`]))}
${facet('season', t('f.season'), has(p => p.seasons).map(x => [x, t(`season.${x}`)]))}
<fieldset class="facet"><legend>${esc(t('f.price'))}</legend><label class="range"><span class="sr">max</span><input type="range" name="pmax" min="200" max="5000" step="100" value="5000"><output data-pmax></output></label></fieldset>
<label class="check"><input type="checkbox" name="stock" value="1"> <span>${esc(t('f.stock'))}</span></label>
<button type="button" class="btn btn-ghost filters-close">${esc(t('list.show', { n: d.products.length }))}</button></form>`;
  const body = `${crumbs([[t('home'), path(l)], [t('nav.fabrics'), path(l, 'fabrics')], ...(d.kind === 'all' ? [] : [[d.title] as [string]])], c)}
<header class="wrap list-head"><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p></header>
<div class="wrap list-bar"><button type="button" class="btn btn-ghost filters-open">${icon('filter')} ${esc(t('list.filters'))}</button><p class="result-count" data-result-count aria-live="polite">${esc(t('list.count', { n: d.products.length }))}</p>
<label class="sort">${esc(t('list.sort'))} <select data-sort><option value="rel">${esc(t('sort.relevance'))}</option><option value="new">${esc(t('sort.new'))}</option><option value="asc">${esc(t('sort.priceAsc'))}</option><option value="desc">${esc(t('sort.priceDesc'))}</option><option value="light">${esc(t('sort.light'))}</option></select></label></div>
<div class="wrap chips-applied" data-applied aria-label="${esc(t('f.applied'))}"></div>
<div class="wrap list-layout">${filters}<div class="results">${grid(d.products, c, true)}<div class="empty" data-empty hidden><h2>${esc(t('empty.title'))}</h2><p>${esc(t('empty.text'))}</p><button class="btn btn-ghost" type="button" data-clear>${esc(t('list.clear'))}</button></div></div></div>${related(d, c)}`;
  const ld = [crumbLd([[t('home'), path(l)], [t('nav.fabrics'), path(l, 'fabrics')], ...(d.kind === 'all' ? [] : [[d.title, d.path] as [string, string]])], c),
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: d.title, description: d.intro, inLanguage: l, url: `${c.base}${d.path}`,
      mainEntity: { '@type': 'ItemList', numberOfItems: d.products.length, itemListElement: d.products.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${c.base}${c.productPath(p, l)}` })) } }];
  return page({ title: `${d.title} · ${BRAND.name}`, desc: clip(d.kind === 'collection' ? `${d.title}. ${t('meta.home.desc')}` : `${d.intro} ${t('list.count', { n: d.products.length })}.`, 158, `${pick(BRAND.descriptor, l)}: ${t('promise.2')}.`), path: d.path, alternates: d.alternates, xdefault: d.alternates.fr, page: 'listing', jsonld: ld }, c, body);
}

// ---------- product ----------
export function product(p: ProductPublic, c: Ctx, alternates: PageMeta['alternates'], related: ProductPublic[]): string {
  const t = c.t, l = c.lang, name = nameOf(p, l), href = c.productPath(p, l), v0 = p.variants.find(v => v.stock !== 'out') || p.variants[0];
  const matHref = path(l, 'fabrics', MAT_SLUG[p.material][l]);
  const sentence = p.material === 'notions' ? '' : t('pdp.sentence', { type: t(`type.${p.type}`), comp: comp(p, c), w: p.widthCm, g: p.gsm, drape: t(`drape.${p.drape}`), opac: t(`opac.${p.opacity}`) });
  const row = (k: string, v: string) => `<tr><th scope="row">${esc(t(k))}</th><td>${v}</td></tr>`;
  const facts = p.material === 'notions' ? row('pdp.ref', esc(v0.sku)) : [
    row('pdp.composition', esc(comp(p, c))), row('pdp.width', `${p.widthCm} cm`), row('pdp.weight', `${p.gsm} g/m² <small>(${esc(t(`w.${weightClass(p.gsm)}`))})</small>`),
    row('pdp.stretch', esc(p.stretchPct ? t('stretch.n', { p: p.stretchPct, w: p.stretchWay }) : t('stretch.0'))), row('pdp.opacity', esc(t(`opac.${p.opacity}`))),
    row('pdp.drape', `<span class="meter" role="img" aria-label="${esc(t(`drape.${p.drape}`))}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= p.drape ? 'on' : ''}"></i>`).join('')}</span> ${esc(t(`drape.${p.drape}`))}`),
    row('pdp.pattern', esc(t(`pat.${p.pattern}`)) + (p.scaleCm ? ` · ${esc(t('pdp.scale'))} ≈ ${p.scaleCm} cm` : '') + (p.repeatCm ? ` · ${esc(t('pdp.repeat'))} ${p.repeatCm} cm` : '')),
    row('pdp.direction', esc(t(`dir.${p.direction}`))), row('pdp.care', esc(p.care.map(x => t(`care.${x}`)).join(' · ') || t('pdp.unknown'))),
    row('pdp.uses', p.uses.map(u => `<a href="${path(l, 'projects', USE_SLUG[u][l])}">${esc(t(`use.${u}`))}</a>`).join(', ')),
    row('pdp.origin', esc(p.origin || t('pdp.unknown'))), row('pdp.certs', esc(p.certifications.length ? p.certifications.join(', ') : t('pdp.noCert'))), row('pdp.ref', `<span data-sku>${esc(v0.sku)}</span>`),
  ].join('');
  const draft = !p.reviewed.includes(l);
  const pub = { id: p.id, unit: p.unit, priceMinor: p.priceMinor, compareAtMinor: p.compareAtMinor, offer: p.offer, core: p.core, collections: p.collections, incCm: p.incCm, minCm: p.minCm, pieceCm: p.pieceCm, widthCm: p.widthCm, name, variants: p.variants.map(v => ({ id: v.id, sku: v.sku, colour: v.colour, hex: v.hex, maxCm: v.maxCm, stock: v.stock })), material: p.material, sheen: p.sheen, repeatCm: p.repeatCm, direction: p.direction, fibre: p.composition[0][0] };
  const body = `${crumbs([[t('home'), path(l)], [t(`mat.${p.material}`), matHref], [name]], c)}
<div class="wrap pdp">
<section class="gallery" aria-label="${esc(name)}"><figure class="main-img pinked"><img id="pdp-img" src="${swatchUrl(v0.id)}" alt="${esc(`${name}, ${t(`cn.${v0.colour}`)}`)}" width="800" height="800" fetchpriority="high"></figure>
<div class="views" role="group" aria-label="${esc(t('pdp.about'))}"><button type="button" class="view on" data-view="flat" aria-pressed="true">${esc(t('m.flat'))}</button><button type="button" class="view" data-view="drape" aria-pressed="false">${esc(t('m.drape'))} 3D</button><button type="button" class="view" data-view="macro" aria-pressed="false">${esc(t('studio.zoom'))}</button><button type="button" class="view" data-view="scale" aria-pressed="false">${esc(t('studio.scale'))}</button>${p.material !== 'notions' ? `<a class="view view-3d" href="${path(l, 'studio')}?f=${v0.id}">${icon('cube')} ${esc(t('pdp.3d'))}</a>` : ''}</div>
<p class="note">${esc(t('pdp.imgNote'))}</p></section>
<section class="buy"><h1>${esc(name)}</h1>
<p class="buy-price">${price(p.priceMinor, c, p.unit)}${p.compareAtMinor ? ` <s class="was">${price(p.compareAtMinor, c)}</s><small class="omnibus">${esc(t('card.was'))}</small>` : ''}</p>
${selvedge(p, c)}
<form class="buy-form" data-buy data-product='${esc(JSON.stringify(pub))}'>
<fieldset class="colours"><legend>${esc(t('pdp.colour'))} : <strong data-colour-name>${esc(t(`cn.${v0.colour}`))}</strong></legend>${p.variants.map(v => `<label class="sw${v.stock === 'out' ? ' sw-out' : ''}"><input type="radio" name="variant" value="${v.id}"${v.id === v0.id ? ' checked' : ''}${v.stock === 'out' ? ' disabled' : ''}><span style="--c:${v.hex};--c2:${v.hex2 || v.hex}" title="${esc(t(`cn.${v.colour}`))}"></span><span class="sr">${esc(t(`cn.${v.colour}`))}</span></label>`).join('')}</fieldset>
${p.unit === 'm' ? `<div class="qty"><label for="qty">${esc(t('pdp.length'))}</label><div class="stepper"><button type="button" data-step="-1" aria-label="−1 m">−</button><input id="qty" name="qty" inputmode="decimal" value="${(Math.max(p.minCm, 100) / 100).toFixed(2).replace('.', l === 'en' ? '.' : ',')}" aria-describedby="qty-help"><span class="suffix">m</span><button type="button" data-step="1" aria-label="+1 m">+</button></div>
<p id="qty-help" class="help">${esc(t('pdp.rule', { inc: `${p.incCm} cm`, min: metres(p.minCm, intl(l)) }))}</p><p class="help" data-max>${esc(t('pdp.max', { len: metres(v0.maxCm, intl(l)) }))}</p>
<label class="check"><input type="checkbox" name="split"> <span>${esc(t('pdp.split'))}</span></label><p class="help warn" data-nocont hidden></p></div>`
    : `<div class="qty"><label for="qty">${esc(t('pdp.qty'))}</label><div class="stepper"><button type="button" data-step="-1" aria-label="−1">−</button><input id="qty" name="qty" inputmode="numeric" value="1"><button type="button" data-step="1" aria-label="+1">+</button></div><p class="help">${esc(p.pieceCm ? t('pdp.couponLen', { len: metres(p.pieceCm, intl(l)) }) : t('pdp.rulePiece'))}</p></div>`}
<p class="total">${esc(t('pdp.total'))} <strong data-total>${price(p.unit === 'm' ? Math.round(p.priceMinor * Math.max(p.minCm, 100) / 100) : p.priceMinor, c)}</strong> <small>${esc(t('cart.vat'))}</small></p>
<p class="stock" data-stock>${esc(t(p.comingBack ? 'pdp.stock.soon' : `pdp.stock.${v0.stock}`))}</p>${p.comingBack ? `<p class="note soon" data-soon>${esc(t('pdp.soon.text'))}</p>` : ''}
<div class="buy-actions"><button class="btn btn-primary btn-wide" type="submit" data-add>${icon('bag')} ${esc(t('pdp.add'))}</button><button class="btn btn-ghost heart-btn" type="button" data-wish="${p.id}" aria-pressed="false">${icon('heart')} <span>${esc(t('pdp.wish'))}</span></button></div>
${p.material !== 'notions' ? `<p class="links"><a href="${path(l, 'calc')}?w=${p.widthCm}&amp;r=${p.repeatCm}&amp;f=${p.id}">${icon('calc')} ${esc(t('pdp.calc'))}</a> · <span>${esc(t('pdp.oneP'))}</span></p>` : ''}
</form>
<section class="facts"><h2>${esc(t('pdp.facts'))}</h2><table>${facts}</table></section>
<section class="about"><h2>${esc(t('pdp.about'))}</h2>${p.editorial[l] ? `<p>${esc(p.editorial[l])}</p>` : ''}${sentence ? `<p>${esc(sentence)}</p>` : ''}${draft ? `<p class="badge badge-draft">${esc(t('pdp.draft'))}</p>` : ''}</section>
<details class="acc"><summary>${esc(t('pdp.delivery'))}</summary><p>${esc(t('pdp.deliveryText'))}</p></details>
<details class="acc"><summary>${esc(t('pdp.returns'))}</summary><p>${esc(t('pdp.returnsText'))}</p></details>
</section></div>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>${esc(t('pdp.related'))}</h2></div>${grid(related, c)}</section>` : ''}
<div class="buybar" data-buybar hidden><span>${price(p.priceMinor, c, p.unit)}</span><button class="btn btn-primary" type="button" data-buybar-add>${esc(t('pdp.add'))}</button></div>`;
  const availability = (s: string) => s === 'out' ? 'https://schema.org/OutOfStock' : s === 'low' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock';
  const offer = (v: ProductPublic['variants'][0]) => ({ '@type': 'Offer', price: (p.priceMinor / 100).toFixed(2), priceCurrency: 'EUR', availability: availability(v.stock), url: `${c.base}${href}?v=${v.id}`,
    ...(p.unit === 'm' ? { priceSpecification: { '@type': 'UnitPriceSpecification', price: (p.priceMinor / 100).toFixed(2), priceCurrency: 'EUR', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MTR' } }, eligibleQuantity: { '@type': 'QuantitativeValue', minValue: p.minCm / 100, unitCode: 'MTR' } } : {}) });
  const ld = [crumbLd([[t('home'), path(l)], [t(`mat.${p.material}`), matHref], [name, href]], c), {
    '@context': 'https://schema.org', '@type': p.variants.length > 1 ? 'ProductGroup' : 'Product', name, description: (p.editorial[l] || sentence).slice(0, 300), url: `${c.base}${href}`,
    brand: { '@type': 'Brand', name: BRAND.name }, image: `${c.base}/img/sw/${v0.id}.png`, material: comp(p, c), inLanguage: l,
    ...(p.variants.length > 1 ? { productGroupID: p.id, variesBy: 'https://schema.org/color', hasVariant: p.variants.map(v => ({ '@type': 'Product', sku: v.sku, name: `${name}, ${t(`cn.${v.colour}`)}`, color: t(`cn.${v.colour}`), image: `${c.base}/img/sw/${v.id}.png`, offers: offer(v) })) }
      : { sku: v0.sku, color: t(`cn.${v0.colour}`), offers: offer(v0) }),
    additionalProperty: p.material === 'notions' ? [] : [{ '@type': 'PropertyValue', name: t('pdp.width'), value: p.widthCm, unitCode: 'CMT' }, { '@type': 'PropertyValue', name: t('pdp.weight'), value: p.gsm, unitText: 'g/m²' }],
  }];
  return page({ title: `${name} · ${t(`mat.${p.material}`)} · ${BRAND.name}`, desc: clip([p.editorial[l], sentence].filter(Boolean).join(' ') || `${name}. ${t('foot.tagline')} ${t('mat.notions.d')}`), path: href, alternates, xdefault: alternates.fr, page: p.material === 'notions' ? 'product-notion' : 'product', jsonld: ld, og: `/img/sw/${v0.id}.png` }, c, body);
}

// ---------- tools and content pages ----------
const shell = (c: Ctx, m: Omit<PageMeta, 'alternates'> & { alternates?: PageMeta['alternates']; key: RouteKey }, inner: string) =>
  page({ ...m, alternates: m.alternates || Object.fromEntries(LANG_LIST.map(x => [x, path(x, m.key)])), xdefault: path('fr', m.key) }, c, inner);
export function searchPage(c: Ctx): string {
  const t = c.t;
  return shell(c, { key: 'search', title: `${t('search.title')} · ${BRAND.name}`, desc: t('search.ph'), path: path(c.lang, 'search'), page: 'search', noindex: true },
    `<section class="wrap section"><h1>${esc(t('search.title'))}</h1><div data-search-results aria-live="polite"></div>
<section class="photo-search" id="photo"><h2>${esc(t('search.photo'))}</h2><p>${esc(t('vis.text'))}</p><p class="note">${esc(t('vis.note'))}</p>
<label class="btn btn-ghost file"><input type="file" accept="image/*" data-photo hidden> ${icon('camera')} ${esc(t('search.photo'))}</label><p class="note" data-photo-note></p><div data-photo-results></div></section></section>`);
}
export function studioPage(c: Ctx): string {
  const t = c.t, fabrics = c.products.filter(p => p.material !== 'notions');
  const opts = fabrics.flatMap(p => p.variants.map(v => `<option value="${v.id}">${esc(nameOf(p, c.lang))}, ${esc(t(`cn.${v.colour}`))}</option>`)).join('');
  return shell(c, { key: 'studio', title: `${t('studio.title')} · ${BRAND.name}`, desc: t('studio.intro'), path: path(c.lang, 'studio'), page: 'studio' },
    `<section class="wrap section studio"><h1>${esc(t('studio.title'))}</h1><p class="lead">${esc(t('studio.intro'))}</p>
<div class="studio-layout"><div class="stage"><canvas data-studio aria-label="${esc(t('studio.rotate'))}" role="img"></canvas><img class="stage-poster" src="/img/studio-poster.svg" alt="" width="560" height="420"><p class="stage-hint">${esc(t('studio.rotate'))}</p><div class="scale-bar" aria-hidden="true"><span>${esc(t('studio.scale'))}</span></div></div>
<form class="studio-controls" data-studio-controls><label>${esc(t('studio.fabric'))}<select name="fabric">${opts}</select></label>
<label>${esc(t('studio.compare'))}<select name="compare"><option value="">—</option>${opts}</select></label>
<fieldset><legend>${esc(t('studio.mode'))}</legend><div class="chips">${['drape', 'flat', 'folded', 'curtain', 'dress', 'cushion'].map((m, i) => `<label class="chip"><input type="radio" name="mode" value="${m}"${i === 0 ? ' checked' : ''}><span>${esc(t(`m.${m}`))}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>${esc(t('studio.light'))}</legend><div class="chips">${['day', 'warm', 'studio'].map((m, i) => `<label class="chip"><input type="radio" name="light" value="${m}"${i === 0 ? ' checked' : ''}><span>${esc(t(`l.${m}`))}</span></label>`).join('')}</div></fieldset>
<label>${esc(t('studio.zoom'))}<input type="range" name="zoom" min="0.6" max="2.2" step="0.05" value="1"></label>
<p class="note">${esc(t('studio.note'))}</p><p class="note" data-studio-fallback hidden>${esc(t('studio.noGl'))}</p></form></div></section>
<section class="wrap section"><h2>${esc(t('home.materials'))}</h2><ul class="materials" role="list">${['cotton', 'linen', 'viscose', 'silk', 'velvet', 'chiffon', 'wool', 'home'].map(m => `<li><a href="${path(c.lang, 'fabrics', MAT_SLUG[m][c.lang])}"><strong>${esc(t(`mat.${m}`))}</strong><span>${esc(t(`mat.${m}.d`))}</span></a></li>`).join('')}</ul></section>`);
}
export function calcPage(c: Ctx): string {
  const t = c.t;
  return shell(c, { key: 'calc', title: `${t('calc.title')} · ${BRAND.name}`, desc: t('calc.intro'), path: path(c.lang, 'calc'), page: 'calc',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: t('calc.title'), applicationCategory: 'UtilityApplication', operatingSystem: 'Web', isAccessibleForFree: true, inLanguage: c.lang }] },
    `<section class="wrap section"><h1>${esc(t('calc.title'))}</h1><p class="lead">${esc(t('calc.intro'))}</p>
<div class="calc-layout"><form class="calc-form" data-calc><label>${esc(t('calc.project'))}<select name="project">${PROJECTS.map(p => `<option value="${p}">${esc(t(`p.${p}`))}</option>`).join('')}</select></label>
<div class="calc-fields" data-fields></div></form><section class="calc-result" data-result aria-live="polite"></section></div></section>
<section class="wrap section prose"><h2>${esc(t('calc.assume'))}</h2><ul>${([['calc.s.widths', { rail: 200, full: 2, w: 140, n: 4 }], ['calc.s.cut', { drop: 250, hems: 30, cut: 280 }], ['calc.s.railroad', { w: 280, rail: 200, full: 2 }], ['calc.s.cushion', { s: 48, per: 2, h: 36 }], ['calc.s.garment', { w: 140, size: 'M' }], ['calc.s.directional', {}], ['calc.s.shrink', { pct: 5 }]] as [string, Record<string, string | number>][]).map(([k, v]) => `<li>${esc(t(k, v))}</li>`).join('')}</ul><p>${esc(t('calc.verify'))}</p>${['fr', 'en', 'es'].includes(c.lang) ? `<p><a href="${path(c.lang, 'guides', GUIDES[3].slug[c.lang])}">${esc(GUIDES[3].title[c.lang])}</a> · <a href="${path(c.lang, 'guides', GUIDES[0].slug[c.lang])}">${esc(GUIDES[0].title[c.lang])}</a></p>` : ''}</section>`);
}
export const clientShell = (c: Ctx, key: RouteKey, title: string, pageId: string) =>
  shell(c, { key, title: `${title} · ${BRAND.name}`, desc: title, path: path(c.lang, key), page: pageId, noindex: true }, `<section class="wrap section" data-app="${pageId}"><h1>${esc(title)}</h1><div data-app-root><p class="note">…</p></div></section>`);
export function guidesIndex(c: Ctx): string {
  const t = c.t, has = ['fr', 'en', 'es'].includes(c.lang);
  const list = (l: Lang) => `<ul class="guides" role="list">${GUIDES.map(g => guideCard(g, { ...c, lang: l })).join('')}</ul>`;
  return shell(c, { key: 'guides', title: `${t('nav.guides')} · ${BRAND.name}`, desc: clip(`${t('home.guides')}: ${GUIDES.map(g => g.title[has ? c.lang : 'en']).join(' · ')}`), path: path(c.lang, 'guides'), page: 'guides' },
    `<section class="wrap section"><h1>${esc(t('home.guides'))}</h1>${has ? list(c.lang) : `<p class="note">${esc(t('guide.only'))}</p>${list('en')}`}</section><section class="wrap split section"><div class="split-card"><div><h2>${esc(t('home.calc'))}</h2><p>${esc(t('calc.intro'))} ${esc(t('home.calc.text'))}</p><a class="btn btn-ghost" href="${path(c.lang, 'calc')}">${esc(t('home.calc.cta'))}</a></div></div><div class="split-card"><div><h2>${esc(t('home.studio'))}</h2><p>${esc(t('studio.intro'))} ${esc(t('studio.note'))}</p><a class="btn btn-ghost" href="${path(c.lang, 'studio')}">${esc(t('home.studio.cta'))}</a></div></div></section>`);
}
export function guidePage(g: Guide, c: Ctx): string {
  const t = c.t, l = c.lang, alternates = Object.fromEntries(Object.entries(g.slug).map(([k, s]) => [k, path(k as Lang, 'guides', s)]));
  const prods = g.products.map(id => c.products.find(p => p.id === id)).filter((p): p is ProductPublic => !!p);
  return page({ title: `${g.title[l]} · ${BRAND.name}`, desc: g.desc[l], path: path(l, 'guides', g.slug[l]), alternates, xdefault: alternates.fr, page: 'guide',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: g.title[l], description: g.desc[l], inLanguage: l, dateModified: c.now, author: { '@id': `${c.base}/#org`, '@type': 'Organization', name: BRAND.name }, publisher: { '@id': `${c.base}/#org` } },
      crumbLd([[t('home'), path(l)], [t('nav.guides'), path(l, 'guides')], [g.title[l], path(l, 'guides', g.slug[l])]], c)] }, c,
    `${crumbs([[t('home'), path(l)], [t('nav.guides'), path(l, 'guides')], [g.title[l]]], c)}<article class="wrap article"><h1>${esc(g.title[l])}</h1><p class="lead">${esc(g.desc[l])}</p><p class="note">${esc(t('guide.min', { n: g.minutes }))} · <time datetime="${c.now}">${c.now}</time></p>${g.body[l]}
${g.calc ? `<p><a class="btn btn-ghost" href="${path(l, 'calc')}?p=${g.calc}">${esc(t('home.calc.cta'))}</a></p>` : ''}</article>
<section class="wrap section"><div class="section-head"><h2>${esc(t('guide.products'))}</h2></div>${grid(prods, c)}</section>`);
}
export function helpPage(c: Ctx): string {
  const t = c.t;
  const faq = [['help.q.cut', `${t('pdp.oneP')} ${t('pdp.rule', { inc: '10 cm', min: metres(50, intl(c.lang)) })}`], ['help.q.colour', t('pdp.imgNote')], ['help.q.currency', t('currency.note', { cur: 'USD' })], ['help.q.account', t('help.a.account')]];
  return shell(c, { key: 'help', title: `${t('help.title')} · ${BRAND.name}`, desc: clip(`${t('help.faq')}. ${t('c.policyDelivery')}`), path: path(c.lang, 'help'), page: 'help',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: c.lang, mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: t(q), acceptedAnswer: { '@type': 'Answer', text: a } })) }] },
    `<section class="wrap section prose"><h1>${esc(t('help.title'))}</h1>
<h2 id="delivery">${esc(t('help.delivery'))}</h2><p>${esc(t('c.policyDelivery'))}</p>
<h2 id="returns">${esc(t('help.returns'))}</h2><p>${esc(t('c.policyReturns'))}</p><p>${esc(t('pdp.returnsText'))}</p>
<h2 id="faq">${esc(t('help.faq'))}</h2>${faq.map(([q, a]) => `<h3>${esc(t(q))}</h3><p>${esc(a)}</p>`).join('')}
<h2 id="contact">${esc(t('help.contact'))}</h2><p><a href="mailto:${BRAND.email}">${BRAND.email}</a> · ${esc(t('c.human'))}</p></section>`);
}
export function aboutPage(c: Ctx): string {
  const t = c.t;
  return shell(c, { key: 'about', title: `${t('about.title')} · ${BRAND.name}`, desc: t('about.text').slice(0, 155), path: path(c.lang, 'about'), page: 'about', jsonld: [orgLd(c)] },
    `<section class="wrap section prose about-page"><svg class="about-flower" viewBox="-60 -60 120 120" aria-hidden="true">${flower('#3E5F86', '#B08A3E')}</svg><h1>${esc(t('about.title'))}</h1><p class="lead">${esc(t('about.text'))}</p><p class="tagline">${esc(pick(BRAND.tagline, c.lang))}</p></section><section class="wrap section trust"><h2>${esc(t('home.trust'))}</h2><ul role="list">${[1, 2, 3, 4].map(i => `<li>${esc(t(`promise.${i}`))}</li>`).join('')}${[1, 2, 3, 4].map(i => `<li>${esc(t(`home.trust.${i}`))}</li>`).join('')}</ul></section>`);
}
export function legalPage(c: Ctx): string {
  const t = c.t, B = BRAND;
  return shell(c, { key: 'legal', title: `${t('legal.title')} · ${BRAND.name}`, desc: t('legal.draft'), path: path(c.lang, 'legal'), page: 'legal', noindex: true },
    `<section class="wrap section prose"><h1>${esc(t('legal.title'))}</h1><p class="badge badge-draft">${esc(t('legal.draft'))}</p>
<h2>Mentions légales</h2><p>Éditeur : ${B.legalName} · SIREN ${B.siren} · TVA ${B.vatNumber} · ${B.address} · ${B.email}. Directeur de la publication : [À FOURNIR]. Hébergeur : Cloudflare, Inc. (démo).</p>
<h2>Conditions générales de vente (brouillon)</h2><p>Prix TTC en euros. Le paiement de la démo est simulé. Droit de rétractation de 14 jours : son application aux tissus coupés à la longueur demandée (article L221-28 du Code de la consommation) doit être tranchée par un juriste avant le lancement. Médiateur de la consommation : [À DÉSIGNER].</p>
<h2 id="privacy">Confidentialité</h2><p>Données collectées : celles nécessaires à la commande (identité, adresse, e-mail). Mesure d’audience et publicité uniquement avec consentement. Durées de conservation, droits (accès, rectification, effacement, opposition) et contact DPO : [À COMPLÉTER]. Dans la démo, le panier, le compte et les commandes restent dans votre navigateur, avec deux exceptions conservées sur le serveur : les questions posées à la conseillère et ses réponses (90 jours), et, pour l’écran de l’atelier, le prénom, l’initiale du nom, la ville, le code postal, le pays et les tissus de chaque commande (30 jours ; jamais l’e-mail, le téléphone, la rue ni le paiement).</p>
<h2>Cookies et traceurs</h2><p>Stockage local strictement nécessaire : panier, langue, devise, favoris. Aucun traceur publicitaire n’est chargé dans la démo.</p></section>`);
}
export function rootPage(c: Ctx): string {
  const alternates = Object.fromEntries(LANG_LIST.map(l => [l, path(l)]));
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${BRAND.name} · ${LANG_LIST.map(l => pick(BRAND.descriptor, l)).slice(0, 3).join(' · ')}</title>
<meta name="description" content="${esc(pick(BRAND.descriptor, 'fr'))}. ${esc(pick(BRAND.descriptor, 'en'))}.">${c.realCatalogue || c.mode === 'demo' ? '<meta name="robots" content="noindex, nofollow">' : ''}<link rel="canonical" href="${c.base}/">
${Object.entries(alternates).map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${c.base}${p}">`).join('')}<link rel="alternate" hreflang="x-default" href="${c.base}/"><link rel="icon" href="/brand/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/css/site.css?v=${c.version}"><script src="/js/root.js?v=${c.version}"></script></head>
<body class="root"><main class="root-main"><div class="root-logo">${horizontal(LIGHT)}</div><h1 class="sr">${esc(pick(BRAND.descriptor, 'fr'))}</h1><ul class="root-langs" role="list">${LANG_LIST.map(l => `<li><a href="${path(l)}" hreflang="${l}" lang="${l}" data-setlang="${l}"><strong>${LANGS[l].name}</strong><span>${esc(pick(BRAND.descriptor, l))}</span></a></li>`).join('')}</ul>${!c.realCatalogue && c.mode === 'demo' ? `<p class="note">Démo · Demo</p>` : ''}</main></body></html>`;
}
export function notFound(c: Ctx): string {
  const t = c.t;
  return page({ title: `${t('notfound.title')} · ${BRAND.name}`, desc: t('notfound.text'), path: `/${c.lang}/404/`, alternates: {}, page: '404', noindex: true }, c,
    `<section class="wrap section prose"><h1>${esc(t('notfound.title'))}</h1><p>${esc(t('notfound.text'))}</p><p><a class="btn btn-primary" href="${path(c.lang)}">${esc(t('home'))}</a></p></section>`);
}
export { seg };
