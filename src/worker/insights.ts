import { json, type D1, type Env } from './chat.ts';
import { ownerAuthorized, sameOrigin } from './owner.ts';
import { rows, run } from './designs.ts';

const CITIES: Record<string, [number, number, string]> = {
  Paris: [48.8566, 2.3522, 'FR'], Lyon: [45.764, 4.8357, 'FR'], Marseille: [43.2965, 5.3698, 'FR'], Lille: [50.6292, 3.0573, 'FR'],
  Brussels: [50.8503, 4.3517, 'BE'], Antwerp: [51.2194, 4.4025, 'BE'], Berlin: [52.52, 13.405, 'DE'], Frankfurt: [50.1109, 8.6821, 'DE'],
  Copenhagen: [55.6761, 12.5683, 'DK'], London: [51.5072, -0.1276, 'GB'],
};
const categories = { tailor: 'nwr["craft"="tailor"]', fabric: 'nwr["shop"="fabric"]', school: 'nwr["training"~"^(sewing|tailoring|fashion)$"]' } as const;
const text = (v: unknown, n = 100) => typeof v === 'string' ? v.trim().replace(/[\p{C}<>]/gu, '').slice(0, n) : '';
const date = () => new Date().toISOString().slice(0, 10);
let ready: Promise<void> | undefined;
const setup = (db: D1) => ready ||= (async () => {
  await db.exec('CREATE TABLE IF NOT EXISTS city_counts (day TEXT, country TEXT, city TEXT, visits INTEGER NOT NULL, PRIMARY KEY(day,country,city))');
  await db.exec('CREATE TABLE IF NOT EXISTS crm_leads (id TEXT PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL, city TEXT NOT NULL, website TEXT NOT NULL, notes TEXT NOT NULL, stage TEXT NOT NULL, created TEXT NOT NULL)');
  await db.exec('CREATE TABLE IF NOT EXISTS crm_search_cache (id TEXT PRIMARY KEY, at INTEGER NOT NULL, payload TEXT NOT NULL)');
})().catch(e => { ready = undefined; throw e; });

function web(value: unknown) {
  try { const url = new URL(text(value, 260)); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
}
export async function insights(req: Request, env: Env, url: URL) {
  const db = env.DB, path = url.pathname;
  if (!db) return json({ error: 'storage unavailable' }, 503);
  if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);
  const isCity = path === '/api/analytics/visit', method = req.method;
  if (!isCity && !(await ownerAuthorized(req, env))) return json({ error: 'unauthorized' }, 401);
  if (isCity) {
    if (method !== 'POST') return json({ error: 'method not allowed' }, 405);
    if (env.REAL_CATALOGUE === '1') return new Response(null, { status: 204 });
    const geo = (req as Request & { cf?: { country?: string; city?: string } }).cf;
    const country = text(geo?.country, 2), city = text(geo?.city, 75);
    if (!/^[A-Z]{2}$/.test(country) || !city) return new Response(null, { status: 204 });
    await setup(db);
    await run(db, 'INSERT INTO city_counts (day,country,city,visits) VALUES (?,?,?,1) ON CONFLICT(day,country,city) DO UPDATE SET visits=visits+1', date(), country, city);
    return new Response(null, { status: 204 });
  }
  await setup(db);
  if (path === '/api/admin/cities' && method === 'GET') {
    const after = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
    await run(db, 'DELETE FROM city_counts WHERE day < ?', new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10));
    return json({ cities: await rows(db, 'SELECT country, city, SUM(visits) visits FROM city_counts WHERE day >= ? GROUP BY country,city HAVING SUM(visits)>=3 ORDER BY visits DESC LIMIT 100', after) });
  }
  if (path === '/api/admin/crm/search' && method === 'GET') {
    const city = url.searchParams.get('city') || '', category = url.searchParams.get('kind') || '';
    const pos = Object.hasOwn(CITIES, city) ? CITIES[city] : null;
    const lat = pos?.[0] ?? Number(url.searchParams.get('lat') || NaN), lon = pos?.[1] ?? Number(url.searchParams.get('lon') || NaN);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180 || !Object.hasOwn(categories, category)) return json({ error: 'Choose a city or enter valid coordinates.' }, 400);
    const key = [lat.toFixed(3), lon.toFixed(3), category].join(':');
    const [cached] = await rows<{ payload: string }>(db, 'SELECT payload FROM crm_search_cache WHERE id = ? AND at > ?', key, Date.now() - 864e5);
    if (cached) return json(JSON.parse(cached.payload));
    const last = Date.now(), slot = Math.floor(last / 10_000);
    const lock = await rows(db, "INSERT OR IGNORE INTO crm_search_cache (id,at,payload) VALUES (?, ?, '') RETURNING id", 'lock:' + slot, last);
    if (!lock.length) return json({ error: 'Wait a moment before searching again.' }, 429);
    await run(db, 'DELETE FROM crm_search_cache WHERE at < ?', last - 7 * 864e5);
    const filter = categories[category as keyof typeof categories];
    const q = '[out:json][timeout:12];' + filter + '["name"](around:12000,' + lat.toFixed(4) + ',' + lon.toFixed(4) + ');out tags 40;';
    try {
      const provider = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'LinoreBusinessDirectory/1.0 (linore-demo.abdullahrathore-va.workers.dev)' }, body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(15_000) });
      if (!provider.ok) return json({ error: 'The map service is temporarily unavailable.' }, 502);
      const result = await provider.json() as { elements: { type: string; id: number; tags?: Record<string,string> }[] };
      const seen = new Set<string>();
      const candidates = (result.elements || []).slice(0, 40).flatMap(x => {
        if (!['node','way','relation'].includes(x.type) || !Number.isSafeInteger(x.id)) return [];
        const t = x.tags || {}, name = text(t.name), website = web(t.website || t['contact:website']), k = website || name.toLowerCase();
        if (!name || seen.has(k)) return [];
        seen.add(k);
        return [{ name, city: text(t['addr:city'] || city), website, source: 'https://www.openstreetmap.org/' + x.type + '/' + x.id }];
      });
      const body = { candidates };
      await run(db, 'INSERT INTO crm_search_cache (id,at,payload) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at,payload=excluded.payload', key, last, JSON.stringify(body));
      return json(body);
    } catch { return json({ error: 'The map service is temporarily unavailable.' }, 502); }
  }
  if (path === '/api/admin/crm/leads' && method === 'GET') return json({ leads: await rows(db, 'SELECT * FROM crm_leads ORDER BY created DESC LIMIT 200'), cities: Object.keys(CITIES) });
  if (path === '/api/admin/crm/leads' && method === 'POST') {
    const b = await req.json() as Record<string, unknown>;
    const name = text(b.name), website = web(b.website), source = web(b.source) || text(b.source, 40) || 'manual', city = text(b.city);
    if (!name) return json({ error: 'Enter a lead name.' }, 400);
    const id = typeof b.id === 'string' && /^[0-9a-f-]{36}$/.test(b.id) ? b.id : crypto.randomUUID();
    const stage = ['new','contacted','quoted','won','closed'].includes(String(b.stage)) ? b.stage : 'new';
    await run(db, 'INSERT INTO crm_leads (id,name,source,city,website,notes,stage,created) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,source=excluded.source,city=excluded.city,website=excluded.website,notes=excluded.notes,stage=excluded.stage', id, name, source, city, website, text(b.notes, 1600), stage, date());
    return json({ id });
  }
  const lead = /^\/api\/admin\/crm\/leads\/([0-9a-f-]{36})$/.exec(path);
  if (lead && method === 'DELETE') { await run(db, 'DELETE FROM crm_leads WHERE id = ?', lead[1]); return json({ ok: true }); }
  return json({ error: 'not found' }, 404);
}
