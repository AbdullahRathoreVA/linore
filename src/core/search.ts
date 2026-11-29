// Catalogue search that needs no AI service: normalisation, a multilingual concept lexicon, typo tolerance,
// German compound splitting, price and width constraints, explainable scoring and graceful relaxation.
import type { Lang, ProductPublic } from './types.ts';
import { CONCEPTS, STOP, type Kind } from './lexicon.ts';
import { family } from './colour.ts';

export function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٕـ]/g, '')
    .replace(/ß/g, 'ss').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[’'`´]/g, ' ')
    .replace(/[^\p{L}\p{N}\s€$<>.,-]/gu, ' ').replace(/\s+/g, ' ').trim();
}
const arabicVariants = (t: string): string[] => {
  if (!/[؀-ۿ]/.test(t)) return [t];
  const v = new Set([t]);
  let b = t;
  for (const p of ['وال', 'بال', 'لل', 'ال']) if (b.startsWith(p) && b.length > p.length + 2) { b = b.slice(p.length); break; }
  v.add(b);
  for (const s of ['يه', 'ي', 'ات']) if (b.endsWith(s) && b.length > s.length + 2) v.add(b.slice(0, -s.length));
  return [...v];
};
type Hit = { id: string; kind: Kind; langs: Lang[]; term: string; fuzzy?: boolean };
const SINGLE = new Map<string, Hit[]>(), MULTI: { term: string; hit: Hit }[] = [];
for (const c of CONCEPTS) for (const [l, list] of Object.entries(c.terms)) for (const raw of list!) {
  const term = norm(raw);
  if (!term) continue;
  const hit: Hit = { id: c.id, kind: c.kind, langs: [l as Lang], term };
  if (term.includes(' ')) MULTI.push({ term, hit }); else { const a = SINGLE.get(term) || []; const ex = a.find(h => h.id === c.id); if (ex) ex.langs.push(l as Lang); else a.push(hit); SINGLE.set(term, a); }
}
MULTI.sort((a, b) => b.term.length - a.term.length);
const STOPSET = new Map<string, Lang[]>();
for (const [l, ws] of Object.entries(STOP)) for (const w of ws) { const k = norm(w); STOPSET.set(k, [...(STOPSET.get(k) || []), l as Lang]); }

/** Damerau–Levenshtein distance with early exit above `max`. */
export function dl(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
export interface Parsed {
  concepts: Hit[]; words: string[]; priceMax?: number; priceMin?: number; widthMin?: number; currency: 'EUR' | 'USD';
  langScores: Partial<Record<Lang, number>>; script: 'latin' | 'arabic' | 'urdu' | 'other';
}
const NUM = '(\\d+(?:[.,]\\d+)?)';
const toMinor = (s: string) => Math.round(parseFloat(s.replace(',', '.')) * 100);
export function parse(q: string): Parsed {
  const raw = q;
  let s = ` ${norm(q)} `;
  const out: Parsed = { concepts: [], words: [], currency: /\$|usd|dollar/i.test(raw) ? 'USD' : 'EUR', langScores: {},
    script: /[ٹڈڑںے]/.test(raw) ? 'urdu' : /[؀-ۿ]/.test(raw) ? 'arabic' : /[Ѐ-ӿͰ-Ͽ぀-ヿ一-鿿가-힯]/.test(raw) ? 'other' : 'latin' };
  const between = s.match(new RegExp(`(?:entre|between|zwischen|tra|بين)\\s*[€$]?\\s*${NUM}\\D{1,6}?(?:et|and|y|und|e|و)\\s*[€$]?\\s*${NUM}`));
  if (between) { out.priceMin = toMinor(between[1]); out.priceMax = toMinor(between[2]); s = s.replace(between[0], ' '); }
  const max = s.match(new RegExp(`(?:moins de|moins d|inferieur a|max(?:imum)?|less than|under|below|cheaper than|up to|menos de|hasta|unter|bis|meno di|sotto|fino a|اقل من|حتى|<)\\s*[€$]?\\s*${NUM}`));
  if (max) { out.priceMax = toMinor(max[1]); s = s.replace(max[0], ' '); }
  const width = s.match(new RegExp(`(?:largeur|large|width|wide|ancho|breite|larghezza|عرض)?\\s*${NUM}\\s*cm`));
  if (width && parseFloat(width[1]) >= 100) { out.widthMin = Math.round(parseFloat(width[1])); s = s.replace(width[0], ' '); }
  s = ' ' + s.replace(/\d+(?:[.,]\d+)?\s*(?:€|eur|euros?|\$|usd|dollars?|يورو)?/g, ' ').replace(/[€$<>.,-]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  for (const m of MULTI) if (s.includes(` ${m.term} `)) { out.concepts.push(m.hit); s = s.replace(` ${m.term} `, ' '); }
  const score = (langs: Lang[], w: number) => { for (const l of langs) out.langScores[l] = (out.langScores[l] || 0) + w; };
  for (const m of out.concepts) score(m.langs, 2);
  for (const tok of s.split(' ').filter(Boolean)) {
    const stop = STOPSET.get(tok);
    if (stop || /^(cm|mm|m|g|gsm|kg|oz)$/.test(tok)) { if (stop) score(stop, 1); continue; }
    let found: Hit[] | undefined;
    for (const v of arabicVariants(tok)) if ((found = SINGLE.get(v))) break;
    if (!found && tok.length >= 7) { // compound words (Baumwollstoff, Sommerkleid): longest term from the left
      const parts: Hit[] = [];
      for (let i = 0; i < tok.length;) {
        let best = '';
        for (const term of SINGLE.keys()) if (term.length >= 4 && term.length > best.length && tok.startsWith(term, i)) best = term;
        if (best) { parts.push(...SINGLE.get(best)!); i += best.length; } else i++;
      }
      if (parts.length) found = parts;
    }
    if (!found && tok.length >= 4) {
      const maxD = tok.length >= 7 ? 2 : 1;
      let best = maxD + 1;
      for (const [term, hits] of SINGLE) {
        if (term.length < 4) continue;
        const d = dl(tok, term, maxD);
        if (d < best) { best = d; found = hits.map(h => ({ ...h, fuzzy: true })); }
      }
    }
    if (found) { for (const h of found) if (!out.concepts.some(c => c.id === h.id)) out.concepts.push(h); score(found.flatMap(h => h.langs), found[0].fuzzy ? 1 : 2); }
    else if (tok.length > 1) out.words.push(tok);
  }
  if (out.script === 'arabic') out.langScores.ar = (out.langScores.ar || 0) + 10;
  return out;
}
export function detectLang(p: Parsed, fallback: Lang): Lang | 'unsupported' {
  if (p.script === 'urdu' || p.script === 'other') return 'unsupported';
  const e = Object.entries(p.langScores).sort((a, b) => b[1] - a[1]);
  if (!e.length) return fallback;
  if (e.length > 1 && e[0][1] === e[1][1] && e.some(x => x[0] === fallback && x[1] === e[0][1])) return fallback;
  return e[0][0] as Lang;
}

// ---------- matching ----------
const NATURAL = new Set(['cotton', 'linen', 'silk', 'wool']);
export function propHolds(p: ProductPublic, id: string): boolean {
  const natural = p.composition.every(([f]) => NATURAL.has(f) || f === 'viscose');
  switch (id) {
    case 'flowy': return p.drape >= 4;
    case 'light': return p.gsm <= 130;
    case 'heavy': return p.gsm >= 250;
    case 'stretch': return p.stretchPct > 0;
    case 'soft': return p.drape >= 3 || ['velvet', 'silk', 'jersey'].includes(p.material);
    case 'breathable': return natural && p.gsm <= 220 && p.stretchPct < 10;
    case 'sheer': return p.opacity === 'sheer';
    case 'opaque': return p.opacity === 'opaque';
    case 'crisp': return p.drape <= 2;
    case 'sheen': return p.sheen >= 2;
    case 'elegant': return p.sheen >= 2 || p.material === 'silk' || p.uses.includes('evening') || p.priceMinor >= 2500;
    case 'cheap': return p.priceMinor <= 1200;
    case 'natural': return p.composition.every(([f]) => NATURAL.has(f));
    case 'warm': return p.gsm >= 250 || p.material === 'wool' || p.seasons.includes('winter');
    case 'crepe': return p.type.includes('crepe');
    default: return false;
  }
}
export interface Match { product: ProductPublic; score: number; why: string[]; variantId?: string }
export function score(p: ProductPublic, q: Parsed, names: string): Match | null {
  if (q.priceMax !== undefined && p.priceMinor > q.priceMax) return null;
  if (q.priceMin !== undefined && p.priceMinor < q.priceMin) return null;
  if (q.widthMin !== undefined && p.widthCm < q.widthMin) return null;
  let s = 0, variantId: string | undefined;
  const why: string[] = [];
  const kinds = new Set(q.concepts.map(c => c.kind));
  for (const c of q.concepts) {
    let ok = false;
    if (c.kind === 'material') ok = p.material === c.id || (c.id === 'chiffon' && p.type.includes('voile'));
    else if (c.kind === 'pattern') ok = p.pattern === c.id;
    else if (c.kind === 'use') ok = p.uses.includes(c.id);
    else if (c.kind === 'season') ok = p.seasons.includes(c.id);
    else if (c.kind === 'prop') ok = propHolds(p, c.id);
    else if (c.kind === 'colour') {
      const v = p.variants.find(x => family(x.hex) === c.id) || p.variants.find(x => x.hex2 && family(x.hex2) === c.id);
      if (v) { ok = true; variantId = variantId || v.id; }
    }
    const w = { material: 6, colour: 5, pattern: 4, use: 4, prop: 2, season: 1, price: 0 }[c.kind];
    if (ok) { s += w; why.push(c.id); }
    else if (c.kind === 'material' || c.kind === 'colour' || c.kind === 'pattern') s -= 3;
  }
  for (const w of q.words) if (names.includes(w)) { s += 3; why.push(`"${w}"`); }
  if (q.priceMax !== undefined) why.push('price');
  if (!q.concepts.length && !q.words.length) s = 1;
  if (s <= 0) return null;
  if (kinds.has('material') && !why.some(w => CONCEPTS.find(c => c.id === w)?.kind === 'material')) return null;
  if (p.variants.every(v => v.stock === 'out')) s -= 2;
  return { product: p, score: s + (p.isNew ? 0.2 : 0), why, variantId };
}
export interface Result { matches: Match[]; parsed: Parsed; relaxed: string[] }
/** Search, then relax constraints one by one (least important first) so a search never ends empty without saying why. */
export function search(products: ProductPublic[], query: string, opts: { usdRate?: number } = {}): Result {
  const parsed = parse(query);
  if (parsed.currency === 'USD' && opts.usdRate) {
    if (parsed.priceMax) parsed.priceMax = Math.round(parsed.priceMax / opts.usdRate);
    if (parsed.priceMin) parsed.priceMin = Math.round(parsed.priceMin / opts.usdRate);
  }
  const names = new Map(products.map(p => [p.id, norm([...Object.values(p.name), p.motif, p.id, ...p.variants.map(v => v.sku)].join(' '))]));
  const run = (q: Parsed) => products.map(p => score(p, q, names.get(p.id)!)).filter((m): m is Match => !!m).sort((a, b) => b.score - a.score);
  let matches = run(parsed);
  const relaxed: string[] = [];
  const q = { ...parsed, concepts: [...parsed.concepts], words: [...parsed.words] };
  const order: (() => string | null)[] = [
    () => { const i = q.concepts.findIndex(c => c.kind === 'season'); return i < 0 ? null : q.concepts.splice(i, 1)[0].id; },
    () => { const i = q.concepts.findIndex(c => c.kind === 'prop'); return i < 0 ? null : q.concepts.splice(i, 1)[0].id; },
    () => (q.words.length ? q.words.splice(0, 1)[0] : null),
    () => { const i = q.concepts.findIndex(c => c.kind === 'pattern'); return i < 0 ? null : q.concepts.splice(i, 1)[0].id; },
    () => { const i = q.concepts.findIndex(c => c.kind === 'colour'); return i < 0 ? null : q.concepts.splice(i, 1)[0].id; },
    () => { if (q.priceMax === undefined) return null; q.priceMax = undefined; return 'price'; },
  ];
  for (const step of order) {
    if (matches.length) break;
    let r: string | null;
    while (!matches.length && (r = step()) !== null) { relaxed.push(r); matches = run(q); }
  }
  return { matches, parsed, relaxed };
}
/** Autocomplete: products by name start, then matching concepts. */
export function suggest(products: ProductPublic[], query: string, lang: Lang, limit = 6) {
  const q = norm(query);
  if (q.length < 2) return { products: [], concepts: [] };
  const prods = products.filter(p => norm(p.name[lang] || p.name.fr || '').split(' ').some(w => w.startsWith(q)) || norm(p.name[lang] || '').includes(q)).slice(0, limit);
  const concepts: { id: string; kind: Kind }[] = [];
  for (const c of CONCEPTS) for (const t of c.terms[lang] || []) if (norm(t).startsWith(q) && !concepts.some(x => x.id === c.id)) concepts.push({ id: c.id, kind: c.kind });
  return { products: prods.length ? prods : search(products, query).matches.slice(0, limit).map(m => m.product), concepts: concepts.slice(0, 4) };
}
