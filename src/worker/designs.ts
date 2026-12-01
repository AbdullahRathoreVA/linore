import { json, type Ctx, type D1, type Env } from './chat.ts';
import { ownerAuthorized } from './owner.ts';
import { designReady, emptyDesign, FASHION_KINDS, publicDesign, type Design, type DesignPhoto, type DesignRecord, type PhotoKind, type PublishedDesign } from '../core/design.ts';
import { generateFashion } from './fashion.ts';

type Row = { id: string; reference: string; draft: string; updated: string; published: string | null };
type Bytes = Uint8Array<ArrayBuffer>;
type FileRow = DesignPhoto & { mime: string; variant: string; design: string };
export const designId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const text = (v: unknown, len: number) => typeof v === 'string' ? v.trim().slice(0, len) : '';
export const rows = async <T>(db: D1, q: string, ...v: unknown[]) => (await db.prepare(q).bind(...v).all()).results as T[];
export const run = (db: D1, q: string, ...v: unknown[]) => db.prepare(q).bind(...v).run();
let ready: Promise<void> | undefined;
async function schema(db: D1) {
  return ready ||= (async () => {
    await db.exec('CREATE TABLE IF NOT EXISTS apparel_designs (id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, draft TEXT NOT NULL, updated TEXT NOT NULL, published TEXT)');
    await db.exec('CREATE TABLE IF NOT EXISTS apparel_photo (id TEXT PRIMARY KEY, design TEXT NOT NULL, variant TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, source TEXT NOT NULL, generated INTEGER NOT NULL, mime TEXT NOT NULL, hash TEXT NOT NULL)');
    await db.exec('CREATE TABLE IF NOT EXISTS apparel_photo_data (id TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id, part))');
    await db.exec('CREATE INDEX IF NOT EXISTS apparel_photo_design ON apparel_photo (design, kind, variant)');
    await db.exec('CREATE TABLE IF NOT EXISTS apparel_jobs (id TEXT PRIMARY KEY, design TEXT NOT NULL, variant TEXT NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, started INTEGER NOT NULL)');
    await db.exec('CREATE INDEX IF NOT EXISTS apparel_jobs_started ON apparel_jobs (started)');
  })().catch(e => { ready = undefined; throw e; });
}
const record = (r: Row): DesignRecord => ({ id: r.id, reference: r.reference, draft: JSON.parse(r.draft), updated: r.updated, published: !!r.published });
const int = (v: unknown, max: number) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= max ? v : v === 0 ? 0 : null;
const unit = (v: unknown) => v === 'm' || v === 'piece' ? v : '';
function draftOf(v: Record<string, unknown>): Design {
  const d = emptyDesign();
  for (const k of ['name', 'type', 'material', 'composition', 'description', 'designNo', 'care'] as const)
    d[k] = text(v[k], k === 'description' ? 800 : k === 'care' ? 220 : 100);
  d.widthCm = int(v.widthCm, 600); d.pieceCm = int(v.pieceCm, 50_000);
  d.costMinor = int(v.costMinor, 2_000_000); d.priceMinor = int(v.priceMinor, 2_000_000);
  d.buyUnit = unit(v.buyUnit); d.sellUnit = unit(v.sellUnit);
  d.source = designId(v.source) ? v.source : '';
  d.sources = Array.isArray(v.sources) ? [...new Set(v.sources.filter(designId))].slice(0, 30) : [];
  d.seasons = Array.isArray(v.seasons) ? [...new Set(v.seasons.filter(x => ['spring', 'summer', 'autumn', 'winter'].includes(x)))] : [];
  d.colours = Array.isArray(v.colours) ? v.colours.slice(0, 64).filter(c => c && designId(c.id)).map(c => ({ id: c.id, name: text(c.name, 65), colourNo: text(c.colourNo, 30), group: text(c.group, 60), source: designId(c.source) ? c.source : '', original: designId(c.original) ? c.original : '' })) : [];
  if (d.colours.length !== new Set(d.colours.map(c => c.id)).size) throw new Error('duplicate colours');
  return d;
}
const metadata = (db: D1, id: string) => rows<FileRow>(db, 'SELECT id, design, variant, kind, state, source, generated, mime FROM apparel_photo WHERE design = ? ORDER BY rowid', id);
const photoMime = (bytes: Uint8Array) => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg'
  : bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10' ? 'image/png'
  : new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP' ? 'image/webp' : '';
function chunks(bytes: Uint8Array) {
  const blocks: string[] = [];
  for (let i = 0; i < bytes.length; i += 360_000) {
    const part = bytes.subarray(i, i + 360_000);
    let value = '';
    for (let j = 0; j < part.length; j += 8192) value += String.fromCharCode(...part.subarray(j, j + 8192));
    blocks.push(btoa(value));
  }
  return blocks;
}
export async function imageBytes(db: D1, id: string) {
  const parts = await rows<{ data: string }>(db, 'SELECT data FROM apparel_photo_data WHERE id = ? ORDER BY part', id);
  return parts.length ? Uint8Array.from(atob(parts.map(p => p.data).join('')), a => a.charCodeAt(0)) : null;
}
export async function putPhoto(db: D1, design: string, variant: string, kind: PhotoKind, source: string, bytes: Bytes, generated = false) {
  const mime = photoMime(bytes);
  if (!mime || bytes.length < 32 || bytes.length > (kind === 'source' ? 8_000_000 : 900_000)) return null;
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
  const [old] = await rows<{ id: string }>(db, 'SELECT id FROM apparel_photo WHERE design = ? AND variant = ? AND kind = ? AND source = ? AND hash = ?', design, variant, kind, source, hash);
  if (old) return old.id;
  const id = crypto.randomUUID(), files = chunks(bytes);
  await db.batch([
    ...files.map((part, i) => db.prepare('INSERT INTO apparel_photo_data (id, part, data) VALUES (?, ?, ?)').bind(id, i, part)),
    db.prepare('INSERT INTO apparel_photo (id, design, variant, kind, state, source, generated, mime, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, design, variant, kind, kind === 'original' || kind === 'source' ? 'approved' : 'review', source, generated ? 1 : 0, mime, hash),
  ]);
  return id;
}
const ownedAssets = (d: Design, images: FileRow[]) =>
  [d.source, ...(d.sources || []), ...d.colours.map(c => c.source)].filter(Boolean).every(id => images.some(a => a.id === id && a.kind === 'source')) &&
  d.colours.every(c => !c.original || images.some(a => a.id === c.original && a.variant === c.id && a.kind === 'original'));
const media = async (db: D1, id: string, privateView: boolean) => {
  const [row] = await rows<FileRow & { published: string | null }>(db, 'SELECT p.*, d.published FROM apparel_photo p JOIN apparel_designs d ON d.id = p.design WHERE p.id = ?', id);
  const missing = () => json({ error: 'not found' }, 404);
  if (!row) return missing();
  const live = row.published ? JSON.parse(row.published) as PublishedDesign : null;
  if (!privateView && !live?.colours.some(c => c.original === id || c.images.some(i => i.id === id))) return missing();
  if (row.kind === 'source' && !privateView) return missing();
  const bytes = await imageBytes(db, id);
  if (!bytes) return missing();
  return new Response(bytes, { headers: { 'content-type': row.mime, 'x-content-type-options': 'nosniff', 'cache-control': privateView ? 'private, no-store' : 'public, max-age=60', 'x-robots-tag': 'noindex', 'cross-origin-resource-policy': 'same-origin' } });
};
export async function designs(req: Request, env: Env, ctx: Ctx, url: URL) {
  const db = env.DB, path = url.pathname, method = req.method;
  if (!db) return json({ error: 'catalogue storage unavailable' }, 503);
  const admin = path.startsWith('/api/admin/');
  if (admin && !(await ownerAuthorized(req, env))) return json({ error: 'unauthorized' }, 401);
  await schema(db);
  const image = /^\/api\/(?:admin\/)?design-photos\/([0-9a-f-]+)$/.exec(path);
  if (image && designId(image[1]) && method === 'GET') return media(db, image[1], admin);
  if (path === '/api/designs' && method === 'GET') {
    const live = await rows<{ published: string }>(db, 'SELECT published FROM apparel_designs WHERE published IS NOT NULL ORDER BY updated DESC LIMIT 200');
    return json({ designs: live.map(r => JSON.parse(r.published)) });
  }
  if (path === '/api/admin/designs' && method === 'GET') {
    return json({ designs: (await rows<Row>(db, 'SELECT * FROM apparel_designs ORDER BY updated DESC LIMIT 200')).map(record), generation: env.FASHION_ENABLED === '1' && !!env.AI });
  }
  if (path === '/api/admin/designs' && method === 'POST') {
    const id = crypto.randomUUID(), ref = 'LIN-' + id.replace(/-/g, '').slice(0, 16).toUpperCase(), updated = new Date().toISOString();
    await run(db, 'INSERT INTO apparel_designs (id, reference, draft, updated) VALUES (?, ?, ?, ?)', id, ref, JSON.stringify(emptyDesign()), updated);
    return json({ id, reference: ref, updated }, 201);
  }
  const match = /^\/api\/admin\/designs\/([0-9a-f-]+)(?:\/(photos|publish|lookbook|preview|review|generate))?$/.exec(path);
  if (!match || !designId(match[1])) return json({ error: 'not found' }, 404);
  const [, id, action] = match, [row] = await rows<Row>(db, 'SELECT * FROM apparel_designs WHERE id = ?', id);
  if (!row) return json({ error: 'not found' }, 404);
  const current = record(row);
  if (!action && method === 'GET') {
    const jobs = await rows(db, "SELECT id, variant, source, kind, CASE WHEN state = 'generating' AND started < ? THEN 'failed' ELSE state END AS state FROM apparel_jobs WHERE design = ? ORDER BY started DESC LIMIT 100", Date.now() - 180_000, id);
    return json({ record: current, photos: await metadata(db, id), jobs, generation: env.FASHION_ENABLED === '1' && !!env.AI });
  }
  if (action === 'photos' && method === 'POST') {
    const kind = url.searchParams.get('kind') as PhotoKind;
    const variant = url.searchParams.get('variant') || '';
    if (kind !== 'source' && (kind !== 'original' && !FASHION_KINDS.includes(kind as never) || !designId(variant))) return json({ error: 'invalid photo selection' }, 400);
    const max = kind === 'source' ? 8_000_000 : 900_000;
    if (Number(req.headers.get('content-length')) > max) return json({ error: 'image too large' }, 413);
    const file = new Uint8Array(await req.arrayBuffer());
    const images = await metadata(db, id);
    if (images.length >= 240) return json({ error: 'image limit reached' }, 409);
    const source = FASHION_KINDS.includes(kind as never) ? current.draft.colours.find(c => c.id === variant)?.original : '';
    if (source === undefined) return json({ error: 'save the colourway and its genuine photograph first' }, 409);
    const photo = await putPhoto(db, id, kind === 'source' ? '' : variant, kind, source, file, FASHION_KINDS.includes(kind as never) && url.searchParams.get('generated') === '1');
    return photo ? json({ id: photo }, 201) : json({ error: 'unsupported image or image too large' }, 400);
  }
  if (action === 'preview' && method === 'GET') return json({ design: publicDesign(current, await metadata(db, id)) });
  if (action === 'generate' && method === 'POST') return generateFashion(req, env, ctx, current);
  if (action === 'review' && method === 'POST') {
    const body = await req.json() as { photo?: string; state?: string };
    if (!designId(body.photo) || !['approved', 'rejected'].includes(body.state || '')) return json({ error: 'invalid review' }, 400);
    const photo = (await metadata(db, id)).find(p => p.id === body.photo);
    if (!photo || !FASHION_KINDS.includes(photo.kind as never) || !current.draft.colours.some(c => c.id === photo.variant && c.original === photo.source)) return json({ error: 'outdated photo' }, 409);
    await run(db, 'UPDATE apparel_photo SET state = ? WHERE id = ? AND design = ?', body.state, body.photo, id);
    return json({ ok: true });
  }
  if (!action && method === 'PUT') {
    const raw = await req.text();
    if (raw.length > 20_000) return json({ error: 'draft too large' }, 413);
    const body = JSON.parse(raw) as Record<string, unknown>, draft = draftOf(body);
    if (!ownedAssets(draft, await metadata(db, id))) return json({ error: 'invalid photo association' }, 400);
    const updated = new Date().toISOString();
    const changed = await rows(db, 'UPDATE apparel_designs SET draft = ?, updated = ? WHERE id = ? AND updated = ? RETURNING id', JSON.stringify(draft), updated, id, body.updated);
    return changed.length ? json({ updated }) : json({ error: 'draft changed, reopen it to continue' }, 409);
  }
  if (action === 'lookbook' && method === 'POST') {
    const d = current.draft, images = await metadata(db, id);
    if (!d.name || !d.colours.length || d.colours.some(c => !c.name || !c.original) || !ownedAssets(d, images)) return json({ error: 'confirm a name and genuine photographs' }, 409);
    const changed = await rows(db, 'UPDATE apparel_designs SET published = ? WHERE id = ? AND updated = ? RETURNING id', JSON.stringify(publicDesign(current, images, true)), id, row.updated);
    return changed.length ? json({ ok: true }) : json({ error: 'draft changed, reopen it to continue' }, 409);
  }
  if (action === 'publish' && method === 'POST') {
    const images = await metadata(db, id);
    if (!designReady(current.draft) || !ownedAssets(current.draft, images)) return json({ error: 'confirm name, type, material, fibre percentages, width, selling price and unit, and each genuine colourway photo' }, 409);
    const changed = await rows(db, 'UPDATE apparel_designs SET published = ? WHERE id = ? AND updated = ? RETURNING id', JSON.stringify(publicDesign(current, images)), id, row.updated);
    return changed.length ? json({ ok: true }) : json({ error: 'draft changed, reopen it to continue' }, 409);
  }
  if (action === 'publish' && method === 'DELETE') {
    await run(db, 'UPDATE apparel_designs SET published = NULL WHERE id = ?', id);
    return json({ ok: true });
  }
  return json({ error: 'method not allowed' }, 405);
}
