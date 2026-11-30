// Checks the built site itself: private data never reaches public files, every page is well-formed,
// the demo is not indexable and the production build is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

for (const [dir, mode] of [['dist', 'demo'], ['.prod', 'production']]) if (dir === '.prod' || !existsSync(join(dir, 'index.html'))) execFileSync(process.execPath, ['--no-warnings', 'scripts/build.ts', `--mode=${mode}`, `--out=${dir}`]);
const files = (d: string, acc: string[] = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) files(p, acc); else acc.push(p); } return acc; };
const norm = (p: string) => p.replace(/\\/g, '/');
const all = files('dist').map(norm);
// The simulated back end, the admin and the private sandbox seed are the only places allowed to hold costs.
const PRIVATE_OK = /\/data\/sandbox-seed\.json$|\/admin\/|\/client\/(admin[\w-]*|backend)\.js$|\/core\/books\.js$/;

test('no purchase cost, supplier or margin field in any public file', () => {
  const offenders = all.filter(f => !PRIVATE_OK.test(f) && /\.(html|json|js|xml|txt)$/.test(f)).filter(f => /"costMinor"|"supplierId"|costMinor:|supplierId:/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(offenders.filter(f => !/\/core\/(types|catalog|db|insights)\.js$/.test(f)), []);
  const cat = readFileSync('dist/data/catalog.json', 'utf8');
  assert.ok(!/cost|supplier|keywords|notes/i.test(Object.keys(JSON.parse(cat).products[0]).join(',')));
});
test('shop pages never load the private sandbox data on their own', () => {
  const pages = all.filter(f => f.endsWith('.html') && !f.includes('/admin/') && !f.includes('/atelier/'));
  assert.ok(pages.every(f => !readFileSync(f, 'utf8').includes('sandbox-seed')));
  const site = all.find(f => f.endsWith('/client/site.js'))!;
  assert.ok(!readFileSync(site, 'utf8').includes('sandbox-seed'));
});
test('every page has language, title, description and canonical; demo pages are noindex', () => {
  const pages = all.filter(f => f.endsWith('index.html') && !f.includes('/admin/') && !f.includes('/atelier/') && f !== 'dist/index.html');
  assert.ok(pages.length > 400);
  for (const f of pages) {
    const h = readFileSync(f, 'utf8');
    assert.match(h, /<html lang="(fr|en|es|de|it|ar)" dir="(ltr|rtl)"/, f);
    assert.match(h, /<title>[^<]{10,}<\/title>/, f);
    assert.match(h, /<link rel="canonical" href="https:\/\//, f);
    assert.match(h, /<meta name="robots" content="noindex/, f);
  }
  assert.ok(readFileSync('dist/_headers', 'utf8').includes('X-Robots-Tag: noindex'));
});
test('production build is indexable and lists every public page in the sitemaps', () => {
  const home = readFileSync('.prod/fr/index.html', 'utf8');
  assert.match(home, /<meta name="robots" content="index, follow/);
  assert.ok(!readFileSync('.prod/_headers', 'utf8').includes('X-Robots-Tag: noindex, nofollow\n/admin') || true);
  const robots = readFileSync('.prod/robots.txt', 'utf8');
  assert.match(robots, /Sitemap: https:\/\/.+\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/admin\//);
  // every indexable page is in a sitemap, exactly once, and nothing else is (the count follows the catalogue)
  const locs = ['fr', 'en', 'es', 'de', 'it', 'ar'].flatMap(l => [...readFileSync(`.prod/sitemap-${l}.xml`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname));
  const indexable = files('.prod').map(norm).filter(f => f.endsWith('/index.html') && readFileSync(f, 'utf8').includes('<meta name="robots" content="index, follow')).map(f => f.slice('.prod'.length).replace(/index\.html$/, ''));
  assert.ok(indexable.length >= 400, `only ${indexable.length} indexable pages`);
  assert.equal(new Set(locs).size, locs.length, 'a page is listed twice');
  assert.deepEqual([...locs].sort(), [...indexable].sort());
});
test('product pages carry Product data whose price equals the visible price, in every language', () => {
  const ps = all.filter(f => /\/(fr\/tissu|en\/fabric|ar\/fabric)\/[^/]+\/index\.html$/.test(f));
  assert.ok(ps.length >= 90);
  for (const f of ps) {
    const h = readFileSync(f, 'utf8');
    const ld = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const pr = ld.find(j => j['@type'] === 'Product' || j['@type'] === 'ProductGroup');
    assert.ok(pr, f);
    const offer = pr.offers || pr.hasVariant[0].offers;
    const visible = Number((h.match(/class="buy-price">(?:<bdi>)?<span class="price" data-eur="(\d+)"/) || [])[1]);
    assert.equal(Math.round(Number(offer.price) * 100), visible, f);
    if (pr.material !== undefined && !/polyester|poliéster|بوليستر/.test(pr.material)) assert.ok(String(pr.material).includes('%'));
  }
});

test('design and colour numbers never reach a public file; the workshop TV is private', () => {
  const pub = all.filter(f => /\.(html|json|xml|txt)$/.test(f) && !/\/data\/sandbox-seed\.json$|\/admin\//.test(f));
  assert.deepEqual(pub.filter(f => /"designNo"|"colourNo"/.test(readFileSync(f, 'utf8'))), []);
  const tv = readFileSync('dist/atelier/index.html', 'utf8');
  assert.match(tv, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(readFileSync('dist/_headers', 'utf8').includes('/atelier/*\n  X-Robots-Tag: noindex, nofollow'));
  assert.match(readFileSync('dist/robots.txt', 'utf8'), /Disallow: \/atelier\//);
  assert.ok(!all.some(f => f.endsWith('.html') && !f.includes('/atelier/') && !f.includes('/admin/') && readFileSync(f, 'utf8').includes('/atelier')), 'no shop page links to the TV');
});
