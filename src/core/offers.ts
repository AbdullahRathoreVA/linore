// Offers: a dated collection with a discount, named however the owner likes (Christmas, Ramadan, end of stock…).
// One rule for everything that shows or charges a price: the build, the shop in the browser, the basket and the
// books, and the AI advisor. Core fabrics (sold all year) are left out unless the offer names them with their own %.
import type { Collection, ProductPublic } from './types.ts';

export interface OfferItem { id: string; material: string; collections: string[]; core?: boolean; compareAtMinor?: number; offer?: { id: string; pct: number } }

export const isOffer = (c: Collection) => !!c.discountPct || Object.values(c.perProduct || {}).some(v => v > 0);
export const running = (c: Collection, day: string) => c.active && isOffer(c) && (!c.from || day >= c.from) && (!c.to || day <= c.to);
export const shownOn = (c: Collection, day: string) => c.active && (!c.from || day >= c.from) && (!c.to || day <= c.to);

/** The % this offer gives this product (0 = not in the offer). A % set for the product wins over everything. */
export function pctFor(c: Collection, p: OfferItem): number {
  const own = c.perProduct?.[p.id];
  if (own !== undefined) return own;
  const inScope = c.scope === 'all' || (c.scope === 'materials' ? (c.materials || []).includes(p.material) : c.productIds.includes(p.id) || p.collections.includes(c.id));
  if (!inScope || (c.excludeCore !== false && p.core)) return 0;
  return c.discountPct || 0;
}

/** The best running offer for a product on a day. A product marked down by hand (compare-at price) keeps its own price. */
export function offerFor(p: OfferItem, cols: Collection[], day: string): { id: string; pct: number } | null {
  if (p.compareAtMinor && !p.offer) return null;
  let best: { id: string; pct: number } | null = null;
  for (const c of cols) { if (!running(c, day)) continue; const pct = pctFor(c, p); if (pct > 0 && (!best || pct > best.pct)) best = { id: c.id, pct }; }
  return best;
}

/** Offer price, rounded to the 10 cents. */
export const offerPrice = (priceMinor: number, pct: number) => Math.round((priceMinor * (100 - pct)) / 1000) * 10;

/** A public product priced for a given day: removes any offer baked in at build time, then applies today's. */
export function effective<T extends ProductPublic>(p: T, cols: Collection[], day: string): T {
  const regular = p.offer && p.compareAtMinor ? p.compareAtMinor : p.priceMinor;
  const base = { ...p, priceMinor: regular } as T;
  if (p.offer) { delete base.compareAtMinor; delete base.lowest30Minor; delete base.offer; }
  const off = offerFor(base, cols, day);
  return off ? { ...base, priceMinor: offerPrice(regular, off.pct), compareAtMinor: regular, lowest30Minor: regular, offer: off } : base;
}

/** What the shop may know about collections and offers (no cost, no supplier). */
export const publicOffers = (cols: Collection[]) => cols.filter(c => c.active).map(c => ({
  id: c.id, name: c.name, active: c.active, from: c.from, to: c.to, order: c.order, nav: c.nav, productIds: c.productIds,
  discountPct: c.discountPct, scope: c.scope, materials: c.materials, excludeCore: c.excludeCore, perProduct: c.perProduct, featured: c.featured,
}));
