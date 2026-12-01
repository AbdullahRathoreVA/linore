// The live workshop: orders placed in the shop, shared by every screen at once. The TV display (read only), the staff
// page in the back office and the owner see the same orders, so a change made on one shows on all within seconds.
// Only what cutting and packing need is kept: first name and initial, town, postcode, country, delivery method and the
// fabrics with their design and colour numbers; never the e-mail, phone, street or payment. Orders go after 30 days.
// Access: a TV is linked from the back office with the owner key (code shown on the TV, or a link shown once);
// each staff member signs in with a personal PIN the owner creates; the owner key can do everything.
import { json, same, type Env, type Ctx, type D1 } from './chat.ts';
import { shipBy } from '../core/dispatch.ts';
import { MARKETS } from '../config/markets.ts';
import { refOf } from '../data/refs.ts';
import { ownerAuthorized } from './owner.ts';
import fr from '../i18n/fr.ts';
import en from '../i18n/en.ts';

const ORDERS = 'workshop_orders', SCREENS = 'workshop_screens', PAIRS = 'workshop_pairs', STAFF = 'workshop_staff', SESSIONS = 'workshop_sessions', TRIES = 'workshop_tries';
export const STATUSES = ['new', 'cutting', 'ready', 'shipped'] as const;
export const STAFF_ROLES = ['staff', 'operations'] as const;
const PAIR_MINUTES = 10, SESSION_HOURS = 12;

type L2 = { fr: string; en: string };
export type WLine = { name: L2; colour: L2; hex: string; hex2?: string; sw: string; design: string; colourNo: string; material: string; mat: L2; unit: 'm' | 'piece'; qty: number; split: boolean; widthCm: number; direction: string; rolls: string[] };
type Pub = { id: string; material: string; unit?: 'm' | 'piece'; widthCm: number; direction?: string; status: string; name: Record<string, string>; variants: { id: string; colour: string; hex: string; hex2?: string }[] };
type Rows<T> = { results: T[] };
type Who = { kind: 'owner' } | { kind: 'staff'; id: string; name: string; role: string } | { kind: 'screen'; id: string };

const now = () => new Date().toISOString();
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const digits = (n: number) => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** n).padStart(n, '0');
const bearer = (req: Request) => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
/** Plain text only: no control characters or angle brackets, spaces collapsed, length capped. */
export const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const ipKey = async (req: Request, env: Env) => (await sha(`${req.headers.get('cf-connecting-ip') || ''}|${now().slice(0, 10)}|${env.ADMIN_TOKEN || 'linore'}`)).slice(0, 16);
// a PIN is stored only as a hash mixed with the owner key, so a copy of the database alone cannot reveal it
const pinHash = (env: Env, pin: string) => sha(`${env.ADMIN_TOKEN || ''}|pin|${pin}`);
const all = async <T>(db: D1, q: string, ...v: unknown[]) => ((await db.prepare(q).bind(...v).all()) as Rows<T>).results;
const run = (db: D1, q: string, ...v: unknown[]) => db.prepare(q).bind(...v).run();
const body = async (req: Request) => { const raw = await req.text(); if (raw.length > 8000) throw new Error('too large'); return JSON.parse(raw || '{}') as Record<string, unknown>; };

let ready: Promise<void> | null = null;
function schema(db: D1) {
  return ready ||= (async () => {
    await db.exec(`CREATE TABLE IF NOT EXISTS ${ORDERS} (id TEXT PRIMARY KEY, number TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL, ship_by TEXT, method TEXT, country TEXT, city TEXT, postcode TEXT, who TEXT, lines TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 1, ip TEXT, shipped_at TEXT, done_by TEXT)`);
    await db.exec(`CREATE INDEX IF NOT EXISTS ${ORDERS}_created ON ${ORDERS} (created_at)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS ${SCREENS} (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, name TEXT, created_at TEXT NOT NULL, last_seen TEXT, revoked_at TEXT)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS ${PAIRS} (id TEXT PRIMARY KEY, code TEXT NOT NULL, poll_hash TEXT NOT NULL, created_at TEXT NOT NULL, token TEXT, ip TEXT)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS ${STAFF} (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, pin_hash TEXT NOT NULL, created_at TEXT NOT NULL, last_login TEXT, revoked_at TEXT)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS ${SESSIONS} (token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS ${TRIES} (ip TEXT NOT NULL, at TEXT NOT NULL)`);
  })().catch(e => { ready = null; throw e; });
}
const purge = (db: D1) => Math.random() < 0.05 ? Promise.all([
  run(db, `DELETE FROM ${ORDERS} WHERE created_at < ?`, ago(30 * 864e5)),
  run(db, `DELETE FROM ${PAIRS} WHERE created_at < ?`, ago(864e5)),
  run(db, `DELETE FROM ${SESSIONS} WHERE expires_at < ?`, now()),
  run(db, `DELETE FROM ${TRIES} WHERE at < ?`, ago(864e5)),
]).catch(() => null) : Promise.resolve(null);

// ---------- the catalogue the shop publishes (names, colours, materials), to check and describe each line ----------
let cat: { at: number; byVariant: Map<string, { p: Pub; v: Pub['variants'][number] }> } | null = null;
async function variants(env: Env, base: string) {
  if (cat && Date.now() - cat.at < 600_000) return cat.byVariant;
  const j = await (await env.ASSETS.fetch(new URL('/data/catalog.json', base))).json() as { products: Pub[] };
  const m = new Map<string, { p: Pub; v: Pub['variants'][number] }>();
  for (const p of j.products) if (p.status === 'published') for (const v of p.variants) m.set(v.id, { p, v });
  cat = { at: Date.now(), byVariant: m };
  return m;
}
const D = { fr: fr as Record<string, string>, en: en as Record<string, string> };
const both = (key: string, fallback: string): L2 => ({ fr: D.fr[key] || fallback, en: D.en[key] || D.fr[key] || fallback });

type In = { number?: unknown; method?: unknown; country?: unknown; city?: unknown; postcode?: unknown; first?: unknown; last?: unknown; lines?: { v?: unknown; q?: unknown; split?: unknown; rolls?: unknown }[] };
/** What the workshop may see of an order, checked against the published catalogue. Null when nothing valid is left. */
export function workshopOrder(b: In, byVariant: Map<string, { p: Pub; v: Pub['variants'][number] }>) {
  const country = clean(b.country, 2).toUpperCase(), mk = MARKETS.find(m => m.country === country && m.active), method = clean(b.method, 20);
  if (!mk || !mk.methods.some(x => x.id === method) || !Array.isArray(b.lines) || !b.lines.length || b.lines.length > 30) return null;
  const lines: WLine[] = [];
  for (const l of b.lines) {
    const hit = byVariant.get(clean(l?.v, 80));
    if (!hit) continue;
    const { p, v } = hit, unit = p.unit === 'piece' ? 'piece' : 'm', q = Math.round(Number(l.q));
    if (!(unit === 'm' ? q >= 10 && q <= 100_000 : q >= 1 && q <= 999)) continue;
    const rolls = (Array.isArray(l.rolls) ? l.rolls : []).map(r => clean(r, 16)).filter(r => /^R-\d{1,6}$/.test(r)).slice(0, 6), ref = refOf(p.id, v.id);
    lines.push({ name: { fr: clean(p.name.fr, 90), en: clean(p.name.en || p.name.fr, 90) }, colour: both(`cn.${v.colour}`, v.colour), hex: /^#[0-9a-f]{6}$/i.test(v.hex) ? v.hex : '#999999', ...(v.hex2 && /^#[0-9a-f]{6}$/i.test(v.hex2) ? { hex2: v.hex2 } : {}), sw: v.id, design: ref.design, colourNo: ref.colour, material: p.material, mat: both(`mat.${p.material}`, p.material), unit, qty: q, split: l.split === true, widthCm: p.widthCm || 0, direction: p.direction || 'none', rolls });
  }
  if (!lines.length) return null;
  const first = clean(b.first, 30).replace(/[^\p{L}\p{M}' -]/gu, '').trim(), initial = clean(b.last, 4).replace(/[^\p{L}]/gu, '').slice(0, 1).toUpperCase();
  return {
    number: /^[A-Z]{2}-\d{4}-\d{3,6}$/.test(String(b.number)) ? String(b.number) : '',
    method, country, city: clean(b.city, 60), postcode: clean(b.postcode, 12).replace(/[^\p{L}\d -]/gu, ''),
    who: [first, initial && `${initial}.`].filter(Boolean).join(' ') || '—', lines,
  };
}
async function insert(db: D1, o: NonNullable<ReturnType<typeof workshopOrder>>, ip: string) {
  const t = now();
  // each demo shop numbers its orders from the same start, so two visitors can send the same number: the workshop
  // keeps them apart with a suffix (LN-2026-0188-2), so a ticket never matches two parcels
  if (o.number) {
    const [{ n }] = await all<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${ORDERS} WHERE number = ? OR number LIKE ?`, o.number, `${o.number}-%`);
    if (n) o = { ...o, number: `${o.number}-${n + 1}` };
  }
  await run(db, `INSERT INTO ${ORDERS} (id, number, created_at, updated_at, status, ship_by, method, country, city, postcode, who, lines, demo, ip) VALUES (?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    crypto.randomUUID(), o.number, t, t, shipBy(new Date(t)).by.toISOString(), o.method, o.country, o.city, o.postcode, o.who, JSON.stringify(o.lines), ip);
}
const orders = async (db: D1, days: number, real = false) => (await all<Record<string, unknown> & { lines: string }>(db, `SELECT id, number, created_at, updated_at, status, ship_by, method, country, city, postcode, who, lines, demo, shipped_at, done_by FROM ${ORDERS} WHERE (status != 'shipped' OR shipped_at > ?) AND (? = 0 OR demo = 0) ORDER BY created_at LIMIT 400`, ago(days * 864e5), real ? 1 : 0))
  .map(r => ({ ...r, lines: JSON.parse(r.lines) }));

// ---------- who is asking ----------
async function whoIs(req: Request, env: Env, db: D1): Promise<Who | null> {
  if (await ownerAuthorized(req, env)) return { kind: 'owner' };
  const t = bearer(req);
  if (t.length < 20) return null;
  const h = await sha(t);
  const [st] = await all<{ id: string; name: string; role: string }>(db, `SELECT s.id, s.name, s.role FROM ${SESSIONS} x JOIN ${STAFF} s ON s.id = x.staff_id WHERE x.token_hash = ? AND x.expires_at > ? AND s.revoked_at IS NULL`, h, now());
  if (st) return { kind: 'staff', ...st };
  const [sc] = await all<{ id: string; last_seen: string | null }>(db, `SELECT id, last_seen FROM ${SCREENS} WHERE token_hash = ? AND revoked_at IS NULL`, h);
  if (!sc) return null;
  if (!sc.last_seen || Date.now() - Date.parse(sc.last_seen) > 300_000) await run(db, `UPDATE ${SCREENS} SET last_seen = ? WHERE id = ?`, now(), sc.id);
  return { kind: 'screen', id: sc.id };
}
async function newScreen(db: D1, name: string) {
  const id = crypto.randomUUID(), token = secret();
  await run(db, `INSERT INTO ${SCREENS} (id, token_hash, name, created_at) VALUES (?, ?, ?, ?)`, id, await sha(token), clean(name, 40) || 'Écran atelier', now());
  return { id, token };
}
/** A 6-digit PIN no other active staff member has. */
async function freshPin(env: Env, db: D1) {
  for (let i = 0; i < 20; i++) {
    const pin = digits(6);
    if (pin === '202600' || /^(\d)\1{5}$/.test(pin)) continue;
    const [{ n }] = await all<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${STAFF} WHERE pin_hash = ? AND revoked_at IS NULL`, await pinHash(env, pin));
    if (!n) return pin;
  }
  throw new Error('no pin');
}
const tooMany = async (db: D1, ip: string, max: number, minutes: number) => (await all<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${TRIES} WHERE ip = ? AND at > ?`, ip, ago(minutes * 60e3)))[0].n >= max;

/** Every /api/orders, /api/screen/*, /api/staff/* and /api/admin/(screens|staff)* request. */
export async function workshop(req: Request, env: Env, ctx: Ctx, url: URL): Promise<Response> {
  const db = env.DB;
  if (!db) return json({ error: 'no database' }, 503);
  await schema(db);
  const path = url.pathname, m = req.method, real = env.REAL_CATALOGUE === '1';
  try {
    // the shop sends each order right after checkout
    if (path === '/api/orders' && m === 'POST') {
      if (real) return json({ error: 'ordering is closed' }, 503);
      const o = workshopOrder(await body(req) as In, await variants(env, req.url));
      if (!o) return json({ error: 'nothing to prepare' }, 400);
      const ip = await ipKey(req, env);
      const [{ n }] = await all<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${ORDERS} WHERE ip = ? AND created_at > ?`, ip, ago(3600e3));
      if (n >= 20) return json({ error: 'slow down' }, 429);
      await insert(db, o, ip);
      ctx.waitUntil(purge(db));
      return json({ ok: true });
    }
    // a TV that is not linked yet shows a code and waits for the owner to type it in the back office
    if (path === '/api/screen/pair' && m === 'POST') {
      const ip = await ipKey(req, env);
      if (await tooMany(db, `pair:${ip}`, 30, 60)) return json({ error: 'slow down' }, 429);
      await run(db, `INSERT INTO ${TRIES} (ip, at) VALUES (?, ?)`, `pair:${ip}`, now());
      const id = crypto.randomUUID(), poll = secret();
      let code = '';
      for (let i = 0; i < 6 && !code; i++) {
        const c = digits(6);
        const [{ n }] = await all<{ n: number }>(db, `SELECT COUNT(*) AS n FROM ${PAIRS} WHERE code = ? AND created_at > ?`, c, ago(PAIR_MINUTES * 60e3));
        if (!n) code = c;
      }
      await run(db, `INSERT INTO ${PAIRS} (id, code, poll_hash, created_at, ip) VALUES (?, ?, ?, ?, ?)`, id, code, await sha(poll), now(), ip);
      return json({ id, code, poll, minutes: PAIR_MINUTES });
    }
    const pairPoll = /^\/api\/screen\/pair\/([\w-]{10,60})$/.exec(path);
    if (pairPoll && m === 'GET') {
      const [p] = await all<{ id: string; poll_hash: string; created_at: string; token: string | null }>(db, `SELECT id, poll_hash, created_at, token FROM ${PAIRS} WHERE id = ?`, pairPoll[1]);
      if (!p || !(await same(await sha(url.searchParams.get('s') || ''), p.poll_hash))) return json({ error: 'unknown' }, 404);
      if (p.token) { await run(db, `DELETE FROM ${PAIRS} WHERE id = ?`, p.id); return json({ token: p.token }); }
      if (Date.now() - Date.parse(p.created_at) > PAIR_MINUTES * 60e3) return json({ error: 'expired' }, 410);
      return json({ waiting: true });
    }
    // staff sign in with their own PIN; their name comes with it
    if (path === '/api/staff/login' && m === 'POST') {
      const ip = `pin:${await ipKey(req, env)}`;
      if (await tooMany(db, ip, 8, 15)) return json({ error: 'too many tries' }, 429);
      const pin = String((await body(req)).pin || '').replace(/\D/g, '');
      const [s] = pin.length === 6 ? await all<{ id: string; name: string; role: string }>(db, `SELECT id, name, role FROM ${STAFF} WHERE pin_hash = ? AND revoked_at IS NULL`, await pinHash(env, pin)) : [];
      if (!s) { await run(db, `INSERT INTO ${TRIES} (ip, at) VALUES (?, ?)`, ip, now()); return json({ error: 'wrong pin' }, 401); }
      const token = secret(), exp = new Date(Date.now() + SESSION_HOURS * 3600e3).toISOString();
      await run(db, `INSERT INTO ${SESSIONS} (token_hash, staff_id, created_at, expires_at) VALUES (?, ?, ?, ?)`, await sha(token), s.id, now(), exp);
      await run(db, `UPDATE ${STAFF} SET last_login = ? WHERE id = ?`, now(), s.id);
      ctx.waitUntil(purge(db));
      return json({ token, name: s.name, role: s.role, expires: exp });
    }
    const who = await whoIs(req, env, db);
    if (path === '/api/staff/logout' && m === 'POST') { await run(db, `DELETE FROM ${SESSIONS} WHERE token_hash = ?`, await sha(bearer(req))); return json({ ok: true }); }
    // the TV reads (it never changes anything)
    if (path === '/api/screen/orders' && m === 'GET') {
      if (!who || who.kind !== 'screen') return json({ error: 'unauthorized' }, 401);
      return json({ now: now(), orders: await orders(db, 1.5, real) });
    }
    // staff and owner read the orders and move them along: new → cutting → ready → shipped
    if (path === '/api/staff/orders' && m === 'GET') {
      if (!who || who.kind === 'screen') return json({ error: 'unauthorized' }, 401);
      return json({ now: now(), me: who.kind === 'staff' ? { name: who.name, role: who.role } : { name: 'owner', role: 'owner' }, orders: await orders(db, 7, real) });
    }
    const move = /^\/api\/staff\/orders\/([\w-]{10,60})$/.exec(path);
    if (move && m === 'POST') {
      if (!who || who.kind === 'screen') return json({ error: 'unauthorized' }, 401);
      const status = String((await body(req)).status || '');
      if (!(STATUSES as readonly string[]).includes(status)) return json({ error: 'bad status' }, 400);
      const t = now();
      await run(db, `UPDATE ${ORDERS} SET status = ?, updated_at = ?, shipped_at = ?, done_by = ? WHERE id = ?`, status, t, status === 'shipped' ? t : null, who.kind === 'staff' ? who.name : 'owner', move[1]);
      return json({ ok: true });
    }
    // the back office, with the owner key only
    if (path.startsWith('/api/admin/')) {
      if (!who || who.kind !== 'owner') return json({ error: 'unauthorized' }, 401);
      if (path === '/api/admin/screens' && m === 'GET') return json({ screens: await all(db, `SELECT id, name, created_at, last_seen, revoked_at FROM ${SCREENS} ORDER BY created_at DESC LIMIT 50`) });
      if (path === '/api/admin/screens' && m === 'POST') return json(await newScreen(db, String((await body(req)).name || '')));
      if (path === '/api/admin/screens/pair' && m === 'POST') {
        const b = await body(req), code = String(b.code || '').replace(/\D/g, '');
        const [p] = code.length === 6 ? await all<{ id: string }>(db, `SELECT id FROM ${PAIRS} WHERE code = ? AND token IS NULL AND created_at > ? ORDER BY created_at DESC LIMIT 1`, code, ago(PAIR_MINUTES * 60e3)) : [];
        if (!p) return json({ error: 'unknown code' }, 404);
        const s = await newScreen(db, String(b.name || ''));
        await run(db, `UPDATE ${PAIRS} SET token = ? WHERE id = ?`, s.token, p.id);
        return json({ ok: true, id: s.id });
      }
      if (path === '/api/admin/screens/test' && m === 'POST') {
        if (real) return json({ error: 'test orders are disabled' }, 409);
        const vs = [...(await variants(env, req.url)).values()];
        if (!vs.length) return json({ error: 'empty catalogue' }, 500);
        const pick = () => vs[crypto.getRandomValues(new Uint32Array(1))[0] % vs.length];
        const o = workshopOrder({ method: 'relay', country: 'FR', city: 'Paris', postcode: '75011', first: 'Essai', last: 'L', lines: [pick(), pick()].map((x, i) => ({ v: x.v.id, q: x.p.unit === 'piece' ? 2 : (i ? 150 : 240), split: i === 1 })) }, await variants(env, req.url));
        if (!o) return json({ error: 'no order' }, 500);
        await insert(db, { ...o, number: `TEST-${now().slice(11, 19).replace(/:/g, '')}` }, 'admin');
        return json({ ok: true });
      }
      const screen = /^\/api\/admin\/screens\/([\w-]{10,60})$/.exec(path);
      if (screen && m === 'DELETE') { await run(db, `UPDATE ${SCREENS} SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`, now(), screen[1]); return json({ ok: true }); }
      if (path === '/api/admin/staff' && m === 'GET') return json({ staff: await all(db, `SELECT id, name, role, created_at, last_login, revoked_at FROM ${STAFF} WHERE revoked_at IS NULL ORDER BY name`) });
      if (path === '/api/admin/staff' && m === 'POST') {
        const b = await body(req), name = clean(b.name, 40), role = (STAFF_ROLES as readonly string[]).includes(String(b.role)) ? String(b.role) : 'staff';
        if (!name) return json({ error: 'name required' }, 400);
        const id = crypto.randomUUID(), pin = await freshPin(env, db);
        await run(db, `INSERT INTO ${STAFF} (id, name, role, pin_hash, created_at) VALUES (?, ?, ?, ?, ?)`, id, name, role, await pinHash(env, pin), now());
        return json({ id, name, role, pin });
      }
      const st = /^\/api\/admin\/staff\/([\w-]{10,60})(\/pin)?$/.exec(path);
      if (st && st[2] && m === 'POST') {
        const pin = await freshPin(env, db);
        await run(db, `UPDATE ${STAFF} SET pin_hash = ? WHERE id = ? AND revoked_at IS NULL`, await pinHash(env, pin), st[1]);
        await run(db, `DELETE FROM ${SESSIONS} WHERE staff_id = ?`, st[1]);
        return json({ pin });
      }
      if (st && !st[2] && m === 'DELETE') {
        await run(db, `UPDATE ${STAFF} SET revoked_at = ? WHERE id = ?`, now(), st[1]);
        await run(db, `DELETE FROM ${SESSIONS} WHERE staff_id = ?`, st[1]);
        return json({ ok: true });
      }
    }
  } catch (e) {
    return json({ error: (e as Error).message === 'too large' ? 'too large' : 'bad request' }, 400);
  }
  return json({ error: 'not found' }, 404);
}
