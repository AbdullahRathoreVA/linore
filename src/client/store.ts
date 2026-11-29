// Browser storage for the visitor's own choices. Nothing here leaves the device.
import type { Lang, ProductPublic } from '../core/types.ts';
import type { ConsentState } from '../core/tracking.ts';
import { NO_CONSENT, channelOf, metaPair, eventId, type EventName, type EventData } from '../core/tracking.ts';
import { makeT } from '../core/i18n.ts';

export const LS = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(`linore.${k}`); return v === null ? d : JSON.parse(v) as T; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(`linore.${k}`, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k: string) { try { localStorage.removeItem(`linore.${k}`); } catch { /* ignore */ } },
};
export const lang = () => (document.documentElement.lang || 'fr') as Lang;
export const intl = () => (lang() === 'ar' ? 'ar-u-nu-latn' : { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', it: 'it-IT' }[lang() as 'fr'] || 'fr-FR');
let tPromise: Promise<(k: string, v?: Record<string, string | number>) => string> | null = null;
export function loadT() {
  return tPromise ||= (async () => {
    const fr = (await import('../i18n/fr.js' as string)).default;
    const own = lang() === 'fr' ? fr : (await import(`../i18n/${lang()}.js`)).default;
    return makeT(own, fr);
  })();
}
export interface CartLine { productId: string; variantId: string; qty: number; split?: boolean }
export const cart = {
  all: (): CartLine[] => LS.get('cart', []),
  save(lines: CartLine[]) { LS.set('cart', lines); document.dispatchEvent(new CustomEvent('linore:cart')); },
  add(l: CartLine) {
    const lines = cart.all(), ex = lines.find(x => x.variantId === l.variantId && !!x.split === !!l.split);
    if (ex) ex.qty += l.qty; else lines.push(l);
    cart.save(lines);
    setTimeout(() => { void import('./backend.js' as string).then(b => b.loadDb()).catch(() => {}); }, 300);
  },
  count: () => cart.all().length,
  clear() { cart.save([]); },
};
export const wish = {
  all: (): string[] => LS.get('wish', []),
  toggle(id: string): boolean { const s = new Set(wish.all()); const on = !s.has(id); if (on) s.add(id); else s.delete(id); LS.set('wish', [...s]); document.dispatchEvent(new CustomEvent('linore:wish')); return on; },
};
export const consent = { get: (): ConsentState => LS.get('consent', NO_CONSENT), set(c: ConsentState) { LS.set('consent', c); }, asked: () => LS.get('consent', null) !== null };
let catalogP: Promise<{ products: ProductPublic[]; paths: Record<string, string>; fabricSeg: Record<string, string> }> | null = null;
export function catalog() {
  return catalogP ||= (async () => {
    const base = await (await fetch('/data/catalog.json')).json();
    const dbRaw = localStorage.getItem('linore.db');
    if (dbRaw) { const { publicFromSandbox } = await import('./backend.js' as string); base.products = await publicFromSandbox(); }
    return base;
  })();
}
export const productHref = (c: { paths: Record<string, string>; fabricSeg: Record<string, string> }, id: string) => {
  const s = c.paths[`${lang()}:${id}`];
  return s ? `/${lang()}/${c.fabricSeg[lang()]}/${s}/` : `/${lang()}/${c.fabricSeg[lang()]}/?id=${encodeURIComponent(id)}`;
};
/** First-touch attribution for this visit (UTM or referrer), kept for the session only. */
export function attribution() {
  let a = null as null | { source: string; medium: string; campaign: string; channel: string };
  try { a = JSON.parse(sessionStorage.getItem('linore.attr') || 'null'); } catch { /* ignore */ }
  if (!a) {
    const q = new URLSearchParams(location.search), ref = document.referrer && !document.referrer.includes(location.host) ? new URL(document.referrer).host : '';
    a = { source: q.get('utm_source') || ref, medium: q.get('utm_medium') || '', campaign: q.get('utm_campaign') || '', channel: channelOf({ source: q.get('utm_source') || '', medium: q.get('utm_medium') || '' }, ref) };
    try { sessionStorage.setItem('linore.attr', JSON.stringify(a)); } catch { /* ignore */ }
  }
  return a;
}
/** Record a measurement event only with consent; Meta copies are built for the inspector, never sent. */
export function track(name: EventName, d: EventData = {}, label = '') {
  const c = consent.get(), id = eventId(`${name}|${Date.now()}|${Math.random()}`);
  const log = LS.get<unknown[]>('events', []);
  const meta = metaPair(name, d, c, { url: location.href, id, time: Date.now() });
  log.push({ at: new Date().toISOString(), name, label, analytics: c.analytics, marketing: c.marketing, meta, path: location.pathname });
  LS.set('events', log.slice(-200));
  if (!c.analytics) return;
  const a = attribution();
  const live = LS.get<unknown[]>('live', []);
  live.push({ at: new Date().toISOString(), kind: name, label, path: location.pathname, valueMinor: d.valueMinor, consent: 'analytics', channel: a.channel, team: LS.get('team', false) });
  LS.set('live', live.slice(-500));
}
export function toast(msg: string, action?: { href: string; label: string }) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  if (action) { const a = document.createElement('a'); a.href = action.href; a.textContent = ` ${action.label}`; a.style.color = '#F2E6C9'; el.append(a); el.style.pointerEvents = 'auto'; }
  el.classList.add('show');
  clearTimeout((el as HTMLElement & { _t?: number })._t);
  (el as HTMLElement & { _t?: number })._t = window.setTimeout(() => { el.classList.remove('show'); el.style.pointerEvents = ''; }, 4200);
}
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
