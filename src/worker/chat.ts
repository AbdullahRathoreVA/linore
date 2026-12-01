// The AI fabric advisor. It answers anything, small talk included, in the customer's own language.
// Shop facts come only from the public catalogue (the same file the website reads) and the rules below,
// so purchase prices, suppliers and margins never reach it. Code checks every answer: a price that is not
// in the catalogue or a product id that does not exist is refused, and the next model is tried.
// When no model can answer, the browser falls back to the rules-based advisor, so a reply always comes.
import type { Collection, Lang, ProductPublic } from '../core/types.ts';
import { effective } from '../core/offers.ts';
import { search, parse, detectLang } from '../core/search.ts';
import { LANGS } from '../core/i18n.ts';
import { MARKETS } from '../config/markets.ts';
import { eventOn } from '../config/events.ts';

export interface D1Statement { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }
export interface D1 { prepare(q: string): { bind(...v: unknown[]): D1Statement }; exec(q: string): Promise<unknown>; batch(stmts: D1Statement[]): Promise<unknown[]> }
export interface Env {
  ASSETS: { fetch(r: Request | string | URL): Promise<Response> };
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  DB?: D1;
  GROQ_API_KEY?: string; GROQ_MODEL?: string; GROQ_VISION_MODEL?: string; XAI_API_KEY?: string; XAI_MODEL?: string; ADMIN_TOKEN?: string; OWNER_PIN?: string; FASHION_ENABLED?: string; REAL_CATALOGUE?: string;
}
export interface Ctx { waitUntil(p: Promise<unknown>): void }
type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
type Msg = { role: 'system' | 'user' | 'assistant'; content: string | Part[] };

/** Constant-time comparison of two secrets (both hashed first, so lengths never leak). */
export async function same(a: string, b: string) {
  const enc = new TextEncoder(), h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
export const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const eur = (m: number) => (m / 100).toFixed(2);

let cache: { at: number; products: ProductPublic[] } | null = null;
async function catalogue(env: Env, base: string): Promise<ProductPublic[]> {
  if (cache && Date.now() - cache.at < 600_000) return cache.products;
  const [r, o] = await Promise.all([env.ASSETS.fetch(new URL('/data/catalog.json', base)), env.ASSETS.fetch(new URL('/data/offers.json', base))]);
  const j = await r.json() as { products: ProductPublic[] }, offers = await o.json().catch(() => []) as Collection[], day = new Date().toISOString().slice(0, 10);
  cache = { at: Date.now(), products: j.products.filter(p => p.status === 'published').map(p => effective(p, offers, day)) };
  return cache.products;
}

const line = (p: ProductPublic, l: Lang) => {
  const name = p.name[l] || p.name.en || p.name.fr;
  const comp = (p.composition || []).map(([m, pc]) => `${pc}% ${m}`).join(' ') || p.material;
  const price = `€${eur(p.priceMinor)}${p.unit === 'm' ? ' per metre' : ' each'}${p.compareAtMinor ? ` (offer price, was €${eur(p.compareAtMinor)})` : ''}`;
  const cols = p.variants.map(v => v.stock === 'out' ? `${v.colour} (sold out)` : v.stock === 'low' ? `${v.colour} (few left)` : v.colour).join(', ');
  const facts = [p.widthCm ? `${p.widthCm} cm wide` : '', p.gsm ? `${p.gsm} g/m²` : '', p.unit === 'm' ? `min cut ${p.minCm} cm` : '',
    p.stretchPct ? `stretch ${p.stretchPct}%` : '', p.opacity || '', p.drape ? `drape ${p.drape}/5` : ''].filter(Boolean).join(', ');
  return `${p.id} | ${name} | ${comp} ${p.type} | ${facts} | ${price} | for: ${(p.uses || []).join(', ')} | colours: ${cols}`;
};

const ship = () => {
  const by = new Map<string, string[]>();
  for (const m of MARKETS.filter(x => x.active)) {
    const k = m.methods.map(x => `€${eur(x.minor)} ${x.id === 'relay' ? 'pick-up point' : 'home'}`).join(' or ') + `, ${m.methods[0].days[0]}–${m.methods[0].days[1]} working days`;
    by.set(k, [...(by.get(k) || []), m.name.en]);
  }
  return [...by].map(([k, c]) => `${c.join(', ')}: ${k}`).join('; ');
};

function system(products: ProductPublic[], best: string[], l: Lang, country: string | null, today: string, photo = false) {
  const ev = eventOn(today);
  const order = [...best.map(id => products.find(p => p.id === id)!).filter(Boolean), ...products.filter(p => !best.includes(p.id))];
  return `You are Lina, the friendly fabric advisor of Linoré, an online shop selling fabric by the metre from France to Europe. This website is a demonstration: no real order or payment happens.
Today is ${today}.${ev ? ` Current shop event: ${ev.id === 'blackfriday' ? 'Black Friday (until ' + ev.to + '), some fabrics are reduced' : ev.id === 'christmas' ? 'Christmas gifts and party fabrics' : ev.id === 'sales' ? 'winter sales' : 'spring sewing'}.` : ''} The customer is on the ${LANGS[l].name} pages${country ? `, connecting from country code ${country}` : ''}.

How to answer:
- Reply in the language of the customer's last message (French to French, German to German, English to English, Urdu to Urdu, and so on). If that message has no clear language (like "ok" or an emoji), use ${LANGS[l].name}.
- Sound like a warm, expert shop assistant chatting on a phone: 1 to 4 short sentences, plain text, no headings, no tables, no markdown.
- Answer every message, including greetings, small talk, thanks and jokes, kindly and naturally. When it fits, offer help with fabrics, without being pushy.
- Sewing and textile questions (which fabric, care, how many metres, techniques): answer from good sewing knowledge. For quantities give a typical range, then say the sewing pattern is the reference and the fabric calculator on the site gives a precise estimate. Rules of thumb in 140 cm wide fabric, size M: knee-length dress with sleeves 2.30 to 2.60 m; long dress 3 to 3.5 m; blouse 1.5 to 1.8 m; trousers 1.6 to 2 m; skirt 1 to 1.5 m. Add 10% for a one-way print, 5% if you pre-wash linen or viscose, and 25 to 35% more in 110 cm wide fabric.
- About this shop, use ONLY the facts and catalogue below. If something is not written here (a restock date, a fabric we do not list, a discount code, a phone number, opening hours), say you do not know and offer to pass the question to the team by adding [[handoff]].
- To recommend fabrics, choose from the catalogue and add their ids in double brackets at the very end of your reply, for example [[lin-dune]] [[cot-prairie]]. At most 3. The website then shows each one with its live price, colours and an add-to-basket button. Never invent a product or an id.
- Do not write prices unless you copy them exactly from the catalogue or delivery list below, in euros. Never convert currencies. Never promise stock, delivery dates or discounts that are not written below.
- You do not know purchase prices, margins or suppliers: they are confidential.
- Never ask for card numbers, passwords or full addresses.

Shop facts:
- Fabric is sold by the metre and cut to the nearest 10 cm, from the minimum cut shown for each fabric. One continuous piece up to the longest roll in stock; if the customer needs more, the site says so and sends several pieces only if they agree.
- Prices include VAT and are in euros; the site can also show US dollars.
- Delivery, with the cost always shown before payment: ${ship()}. Not yet to the United Kingdom or Switzerland. Anyone can browse from any country.
- Returns: the terms for fabric cut to length are being checked by a lawyer and will be published before launch; they are always shown before payment.
- On the website: a fabric calculator (how many metres for a project), a 3D drape preview and a 10 cm scale on each fabric page, search by photo, sewing guides, favourites and a customer account.

Catalogue (id | name | composition and weave | facts | price | good for | colours)${best.length ? '; the first ones match the customer\'s words best' : ''}:
${order.map(p => line(p, l)).join('\n')}${photo ? `

The customer attached a photo of a fabric, a garment or a room they like. Start with one short sentence on what you see (colour, pattern, the kind of fabric it looks like). Then recommend up to 3 catalogue fabrics that come closest, with [[id]] markers. The customer's phone measured colours and pattern and ranked these closest: ${best.slice(0, 6).join(', ')}. Prefer them when they fit what you see. Never claim an exact match: say these are the closest in our catalogue.` : ''}`;
}

// ---------- models, tried in order; a busy or failing one rests for a while ----------
const rest = new Map<string, number>(), lastError = new Map<string, string>();
const midnight = () => { const d = new Date(); d.setUTCHours(24, 0, 5, 0); return d.getTime(); };
const timeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { restS: 30 })), ms))]);
const textOf = (r: unknown): string => {
  const o = r as { response?: unknown; choices?: { message?: { content?: string } }[]; output_text?: string; result?: { response?: string } };
  const t = typeof o?.response === 'string' ? o.response : o?.choices?.[0]?.message?.content ?? o?.output_text ?? o?.result?.response ?? '';
  return String(t);
};
export let lastRaw = '';
async function workersAi(env: Env, model: string, messages: Msg[], extra: Record<string, unknown> = {}) {
  try { const raw = await timeout(env.AI!.run(model, { messages, max_tokens: 420, temperature: 0.5, ...extra }), 20000); const t = textOf(raw); if (!t) lastRaw = JSON.stringify(raw).slice(0, 700); return t; }
  catch (e) {
    const m = String((e as Error)?.message || e);
    throw Object.assign(new Error(m), { restAt: /4006|neuron|allocation|quota|limit/i.test(m) ? midnight() : Date.now() + 60_000 });
  }
}
async function openAiCompatible(url: string, key: string, model: string, messages: Msg[]) {
  const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, messages, max_tokens: 420, temperature: 0.5 }), signal: AbortSignal.timeout(20000) });
  if (r.status === 429 || r.status >= 500) throw Object.assign(new Error(`busy ${r.status}`), { restAt: Date.now() + Math.min(Number(r.headers.get('retry-after')) || 60, 3600) * 1000 });
  if (!r.ok) throw Object.assign(new Error(`http ${r.status} ${(await r.text()).slice(0, 160)}`), { restAt: Date.now() + 600_000 });
  return textOf(await r.json());
}
export const PROVIDERS: { id: string; vision?: boolean; on(e: Env): boolean; call(e: Env, m: Msg[], photo?: boolean): Promise<string> }[] = [
  // Gemma 4 thinks before answering by default; a chat reply needs no hidden essay, so thinking is off.
  { id: 'gemma-4', vision: true, on: e => !!e.AI, call: (e, m) => workersAi(e, '@cf/google/gemma-4-26b-a4b-it', m, { chat_template_kwargs: { enable_thinking: false } }) },
  { id: 'groq', vision: true, on: e => !!e.GROQ_API_KEY, call: (e, m, photo) => openAiCompatible('https://api.groq.com/openai/v1/chat/completions', e.GROQ_API_KEY!, photo ? e.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct' : e.GROQ_MODEL || 'llama-3.3-70b-versatile', m) },
  { id: 'mistral-small', vision: true, on: e => !!e.AI, call: (e, m) => workersAi(e, '@cf/mistralai/mistral-small-3.1-24b-instruct', m) },
  { id: 'grok', on: e => !!e.XAI_API_KEY, call: (e, m) => openAiCompatible('https://api.x.ai/v1/chat/completions', e.XAI_API_KEY!, e.XAI_MODEL || 'grok-3-mini', m) },
];

// ---------- checks on every answer ----------
const MONEY = /€\s?(\d{1,5}(?:[.,]\d{1,2})?)|(\d{1,5}(?:[.,]\d{1,2})?)\s?(?:€|eur\b|euros?\b)/gi;
const FOREIGN = /\$\s?\d|\d\s?(?:\$|usd\b|dollars?\b|£|gbp\b)/i;
export function check(raw: string, products: ProductPublic[], l: Lang = 'fr'): { ok: true; text: string; ids: string[]; handoff: boolean } | { ok: false; why: string } {
  let t = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
  const ids: string[] = []; let handoff = false;
  // markers after the last sentence become cards; a marker inside a sentence is replaced by the fabric's name
  t = t.replace(/\[\[\s*([a-z0-9-]+)\s*\]\]/gi, (m: string, id: string, at: number, all: string) => {
    const p = products.find(x => x.id === id);
    if (id.toLowerCase() === 'handoff') handoff = true;
    else if (p && !ids.includes(id)) ids.push(id);
    else if (!p) ids.push('?');
    const tail = !/[\p{L}\p{N}]/u.test(all.slice(at + m.length).replace(/\[\[[^\]]*\]\]/g, ''));
    return tail || !p ? '' : (p.name[l] || p.name.en || p.name.fr);
  });
  if (ids.includes('?')) return { ok: false, why: 'unknown product id' };
  const allowed = new Set<number>([...products.flatMap(p => [p.priceMinor, p.compareAtMinor || 0]), ...MARKETS.flatMap(m => m.methods.map(x => x.minor))]);
  for (const m of t.matchAll(MONEY)) { const v = Math.round(parseFloat((m[1] || m[2]).replace(',', '.')) * 100); if (!allowed.has(v)) return { ok: false, why: `price ${v} not in catalogue` }; }
  if (FOREIGN.test(t)) return { ok: false, why: 'foreign currency' };
  t = t.replace(/\*\*|__|^#+\s*/gm, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([.,])/g, '$1').replace(/([:;,])\s*\.(?=\s|$)/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!t && !ids.length) return { ok: false, why: 'empty' };
  // A fabric named in the text but not tagged still gets its card: match the quoted name, e.g. « Dune ».
  for (const p of products) {
    if (ids.length >= 3 || ids.includes(p.id)) continue;
    const names = Object.values(p.name).map(n => /[«“„‘"']\s?([^»”“’"']{3,})\s?[»”“’"']/.exec(n || '')?.[1]).filter((x): x is string => !!x);
    if (names.some(n => new RegExp(`[«“„‘"']\\s?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s?[»”“’"']`).test(t))) ids.push(p.id);
  }
  return { ok: true, text: t.slice(0, 1200), ids: ids.slice(0, 3), handoff };
}

// ---------- request ----------
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) {
  const now = Date.now(), h = hits.get(ip);
  if (!h || now - h.t > 600_000) { hits.set(ip, { n: 1, t: now }); if (hits.size > 5000) hits.clear(); return false; }
  return ++h.n > 40;
}
let tableReady: Promise<unknown> | null = null;
export const chatSchema = (db: D1) => tableReady ||= db.exec('CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, sid TEXT, lang TEXT, country TEXT, page TEXT, q TEXT, a TEXT, products TEXT, engine TEXT)').catch(e => { tableReady = null; throw e; });
function save(env: Env, row: unknown[]) {
  if (!env.DB) return Promise.resolve();
  return chatSchema(env.DB).then(() => env.DB!.prepare('INSERT INTO chats (at, sid, lang, country, page, q, a, products, engine) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...row).run())
    .then(() => Math.random() < 0.02 ? env.DB!.prepare("DELETE FROM chats WHERE at < datetime('now', '-90 days')").bind().run() : null)
    .catch(() => { tableReady = null; });
}

export async function chat(req: Request, env: Env, ctx: Ctx) {
  const url = new URL(req.url);
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'forbidden' }, 403);
  if (limited(req.headers.get('cf-connecting-ip') || 'local')) return json({ fallback: true, why: 'rate' }, 429);
  const body = await req.text();
  if (body.length > 600_000) return json({ error: 'too large' }, 413);
  let input: { lang?: string; page?: string; sid?: string; messages?: { role: string; content: string }[]; image?: string; candidates?: string[] };
  try { input = JSON.parse(body); } catch { return json({ error: 'bad json' }, 400); }
  const pageLang = (input.lang && input.lang in LANGS ? input.lang : 'fr') as Lang;
  const history: Msg[] = (input.messages || []).filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-8).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, 800) }));
  const q = history.filter(m => m.role === 'user').at(-1)?.content.trim() || '';
  if (!q) return json({ error: 'empty' }, 400);
  const products = await catalogue(env, url.origin);
  // a photo is used for this one answer only: never stored, never sent to a model that cannot see
  const image = typeof input.image === 'string' && input.image.length < 450_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(input.image) ? input.image : null;
  let best: string[] = image ? (input.candidates || []).filter(id => typeof id === 'string' && products.some(p => p.id === id)).slice(0, 6) : [];
  try { for (const m of search(products, q).matches.slice(0, 6)) if (!best.includes(m.product.id)) best.push(m.product.id); } catch { /* odd input: no ranking */ }
  best = best.slice(0, 8);
  let cardLang: Lang = pageLang;
  try { const d = detectLang(parse(q), pageLang); if (d !== 'unsupported') cardLang = d; } catch { /* keep page language */ }
  const country = ((req as unknown as { cf?: { country?: string } }).cf?.country) || null;
  const today = new Date().toISOString().slice(0, 10);
  const messages: Msg[] = [{ role: 'system', content: system(products, best, cardLang, country, today, !!image) }, ...history];
  if (image) { const last = messages[messages.length - 1]; last.content = [{ type: 'text', text: String(last.content) }, { type: 'image_url', image_url: { url: image } }]; }
  const tried: string[] = [];
  // the owner can try one model on its own: ?provider=groq with the owner key (used to check a new key)
  const force = url.searchParams.get('provider'), auth = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const only = force && env.ADMIN_TOKEN && auth && await same(auth, env.ADMIN_TOKEN) ? force : null;
  for (const p of PROVIDERS) {
    if (only && p.id !== only) continue;
    if (!p.on(env) || (!only && (rest.get(p.id) || 0) > Date.now()) || (image && !p.vision)) continue;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const extra: Msg[] = attempt ? [{ role: 'system', content: 'Your previous answer broke a rule (a price not in the catalogue, another currency, or an unknown id). Answer again: no prices at all, only ids from the catalogue.' }] : [];
        const r = check(await p.call(env, [...messages, ...extra], !!image), products, cardLang);
        if (r.ok) {
          const out = { text: r.text, products: r.ids.map(id => ({ id })), handoff: r.handoff, lang: cardLang, engine: p.id, ...(url.searchParams.has('debug') || only ? { tried, lastRaw } : {}) };
          if (!only) ctx.waitUntil(save(env, [new Date().toISOString(), String(input.sid || '').slice(0, 40), cardLang, country, String(input.page || '').slice(0, 200), image ? `[photo] ${q}` : q, r.text, r.ids.join(' '), p.id]));
          return json(out);
        }
        tried.push(`${p.id}: ${r.why}`); lastError.set(p.id, `${new Date().toISOString()} ${r.why}`);
      } catch (e) {
        tried.push(`${p.id}: ${String((e as Error).message).slice(0, 120)}`); lastError.set(p.id, `${new Date().toISOString()} ${String((e as Error).message).slice(0, 200)}`);
        rest.set(p.id, (e as { restAt?: number }).restAt || Date.now() + 60_000);
        break;
      }
    }
  }
  console.log('advisor fallback', JSON.stringify(tried));
  if (only) return json({ fallback: true, tried });
  ctx.waitUntil(save(env, [new Date().toISOString(), String(input.sid || '').slice(0, 40), cardLang, country, String(input.page || '').slice(0, 200), image ? `[photo] ${q}` : q, '', '', 'rules']));
  return json({ fallback: true });
}

export const providers = (env: Env) => PROVIDERS.filter(p => p.on(env)).map(p => ({ id: p.id, resting: (rest.get(p.id) || 0) > Date.now(), lastError: lastError.get(p.id) || null }));
