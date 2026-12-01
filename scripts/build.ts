// Static build: data + templates -> dist/. Zero dependencies (TypeScript is stripped by Node itself).
import { mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync, cpSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';
import type { Lang, ProductPublic } from '../src/core/types.ts';
import { LANG_LIST, LANGS, PLANNED } from '../src/core/i18n.ts';
import { loadCatalog, T, DICTS } from '../src/data/load.ts';
import { seedDb, DEMO_TODAY } from '../src/data/business.ts';
import { emptyDb } from '../src/core/db.ts';
import { publicCatalog, productSlug } from '../src/core/catalog.ts';
import { effective, isOffer, pctFor, publicOffers } from '../src/core/offers.ts';
import { swatchSvg } from '../src/core/swatch.ts';
import { BRAND } from '../src/config/brand.ts';
import { FALLBACK_RATES } from '../src/config/markets.ts';
import { path, MAT_SLUG, USE_SLUG, MATERIALS, USES, seg } from '../src/config/routes.ts';
import * as V from '../src/views/site.ts';
import { GUIDES } from '../src/data/guides.ts';
import { adminHtml } from '../src/views/admin-shell.ts';
import { screenHtml } from '../src/views/screen.ts';

const arg = (k: string, d: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) || d;
const MODE = arg('mode', process.env.SITE_MODE || 'demo') as 'demo' | 'production';
const REAL = arg('catalogue', 'demo') === 'real';
const OUT = arg('out', 'dist');
const BASE = (process.env.SITE_URL || BRAND.siteUrl).replace(/\/$/, '');
const ROOT = process.cwd();
const today = new Date().toISOString().slice(0, 10);
const t0 = performance.now();
rmSync(OUT, { recursive: true, force: true });
const w = (p: string, s: string | Buffer) => { const f = join(OUT, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };

// ---------- data ----------
const db = REAL ? emptyDb({ freeShippingMinor: 8000 }) : seedDb(loadCatalog());
const pub = publicCatalog(db.products, db.rolls, db.settings.lowStockCm, db.settings.newDays ?? 28).map(p => effective(p, db.collections, new Date().toISOString().slice(0, 10)));
const slugs = new Map<string, string>();
for (const l of LANG_LIST) {
  const used = new Set<string>();
  for (const p of pub) { let s = productSlug(p, l); if (used.has(s)) s = `${s}-${p.id}`; used.add(s); slugs.set(`${l}:${p.id}`, s); }
}
const productPath = (p: ProductPublic, l: Lang) => path(l, 'fabric', slugs.get(`${l}:${p.id}`));
let rates = FALLBACK_RATES;
try {
  const r = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP', { signal: AbortSignal.timeout(6000) });
  if (r.ok) { const j = await r.json() as { date: string; rates: { USD: number; GBP: number } }; rates = { date: j.date, USD: j.rates.USD, GBP: j.rates.GBP, source: 'ECB via frankfurter.dev' }; }
} catch { /* offline: fallback rate, its date is shown */ }
// every switched-on collection gets its page; dates only decide when it shows in the menu (the browser checks the day)
const activeCollections = db.collections.filter(c => c.active).sort((a, b) => a.order - b.order);
const inCollection = (id: string) => {
  const c = db.collections.find(x => x.id === id);
  if (id === 'nouveautes') return pub.filter(p => p.isNew);
  if (c && isOffer(c)) { const f = c.featured || []; return pub.filter(p => pctFor(c, { ...p, priceMinor: p.offer ? p.compareAtMinor! : p.priceMinor }) > 0).sort((a, b) => (f.includes(a.id) ? f.indexOf(a.id) : 99) - (f.includes(b.id) ? f.indexOf(b.id) : 99)); }
  return pub.filter(p => p.collections.includes(id));
};

// ---------- scripts and styles ----------
const SRC_DIRS = ['src/core', 'src/client', 'src/i18n', 'src/config', 'src/views'];
const hash = createHash('sha256');
const compiled: [string, string][] = [];
for (const dir of [...SRC_DIRS, 'src/data']) {
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter(x => x.endsWith('.ts') && (dir !== 'src/data' || x === 'guides.ts'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    let js = stripTypeScriptTypes(src, { mode: 'strip' });
    js = js.replace(/(from\s+['"])(\.{1,2}\/[^'"]+)\.ts(['"])/g, '$1$2.js$3').replace(/(import\(\s*['"])(\.{1,2}\/[^'"]+)\.ts(['"])/g, '$1$2.js$3');
    compiled.push([`${dir.replace('src/', '')}/${f.replace(/\.ts$/, '.js')}`, js]);
    hash.update(js);
  }
}
const css = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s+/g, '\n').replace(/\n{2,}/g, '\n');
const siteCss = css('src/styles/site.css'), adminCss = existsSync('src/styles/admin.css') ? css('src/styles/admin.css') : '', screenCss = css('src/styles/screen.css');
hash.update(siteCss + adminCss + screenCss);
const VERSION = hash.digest('hex').slice(0, 10);
for (const [p, js] of compiled) w(`js/${VERSION}/${p}`, js);
w('js/root.js', readFileSync('src/root.js', 'utf8'));
w('css/site.css', siteCss);
if (adminCss) w('css/admin.css', adminCss);
w('css/screen.css', screenCss);

// ---------- images ----------
for (const p of pub) for (const v of p.variants) w(`img/sw/${v.id}.svg`, swatchSvg({ id: v.id, pattern: p.pattern, type: p.type, hex: v.hex, hex2: v.hex2, scaleCm: p.scaleCm, sheen: p.sheen, opacity: p.opacity }));
w('img/studio-poster.svg', readFileSync('src/assets/studio-poster.svg', 'utf8'));
if (existsSync('brand/out')) cpSync('brand/out', join(OUT, 'brand'), { recursive: true });

// ---------- pages ----------
const urls: { lang: Lang; path: string; alternates: Partial<Record<Lang, string>>; lastmod: string; images?: string[]; xdefault?: string }[] = [];
V.setSprite(readFileSync('src/assets/icons.svg', 'utf8').replace(/<defs>[\s\S]*?<\/defs>/, '').replace(/<symbol id="/g, '<symbol id="i-').replace(/^<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">').replace(/\n/g, ''));
const ctxFor = (l: Lang): V.Ctx => ({ lang: l, t: T[l], mode: MODE, realCatalogue: REAL, base: BASE, products: pub, now: REAL ? today : DEMO_TODAY, collections: activeCollections, productPath, version: VERSION });
const emit = (p: string, html: string, l: Lang, alternates: Partial<Record<Lang, string>>, index = true, images?: string[], lastmod = DEMO_TODAY) => {
  w(`${p.replace(/^\//, '')}index.html`, html.replace(/\/js\/client\/site\.js\?v=[^"]+/g, `/js/${VERSION}/client/site.js`).replace(/\/js\/root\.js\?v=[^"]+/g, '/js/root.js'));
  if (index) urls.push({ lang: l, path: p, alternates, lastmod, images });
};
const all = (fn: (l: Lang) => string) => Object.fromEntries(LANG_LIST.map(l => [l, fn(l)])) as Record<Lang, string>;
for (const l of LANG_LIST) {
  const c = ctxFor(l), t = T[l];
  if (REAL) {
    const i = all(x => path(x)), f = all(x => path(x, 'fabrics'));
    emit(i[l], V.realLanding(c, i, false), l, i, false);
    emit(f[l], V.realLanding(c, f, true), l, f, false);
    emit(path(l, 'fabric'), V.clientShell(c, 'fabric', t('pdp.about'), 'product-app'), l, {}, false);
    const privacy = all(x => path(x, 'legal'));
    emit(privacy[l], V.realPrivacy(c, privacy), l, privacy, false);
    for (const k of ['cart', 'checkout', 'account', 'search'] as const) emit(path(l, k), V.realLanding(c, {}, true), l, {}, false);
    w(`${l}/404.html`, V.notFound(c).replace(/\/js\/client\/site\.js\?v=[^"]+/g, `/js/${VERSION}/client/site.js`));
    continue;
  }
  const home = all(x => path(x));
  emit(path(l), V.home(c, home), l, home);
  const allF = all(x => path(x, 'fabrics'));
  emit(allF[l], V.listing({ kind: 'all', key: 'all', title: t('list.all'), intro: t('meta.home.desc'), products: pub, path: allF[l], alternates: allF }, c), l, allF);
  for (const m of MATERIALS) {
    const ps = pub.filter(p => p.material === m);
    if (!ps.length) continue;
    const alts = all(x => path(x, 'fabrics', MAT_SLUG[m][x]));
    emit(alts[l], V.listing({ kind: 'material', key: m, title: t(`mat.${m}`), intro: t(`mat.${m}.d`), products: ps, path: alts[l], alternates: alts }, c), l, alts);
  }
  for (const u of USES) {
    const ps = pub.filter(p => p.uses.includes(u));
    if (!ps.length) continue;
    const alts = all(x => path(x, 'projects', USE_SLUG[u][x]));
    emit(alts[l], V.listing({ kind: 'use', key: u, title: t(`use.${u}`), intro: t(`use.${u}.d`), products: ps, path: alts[l], alternates: alts }, c), l, alts);
  }
  for (const col of activeCollections) {
    const ps = inCollection(col.id);
    if (!ps.length) continue;
    const alts = all(x => path(x, 'collections', col.id));
    emit(alts[l], V.listing({ kind: 'collection', key: col.id, title: col.name[l] || col.name.fr || col.id, intro: col.id === 'black-friday' ? t('card.was') : t('home.new'), products: ps, path: alts[l], alternates: alts }, c), l, alts);
  }
  for (const p of pub) {
    const alts = all(x => productPath(p, x));
    const related = p.material === 'notions' ? pub.filter(x => x.isNew && x.material !== 'notions').slice(0, 4) : pub.filter(x => x.id !== p.id && x.material !== 'notions' && (x.material === p.material || x.uses.some(u => p.uses.includes(u)))).slice(0, 4);
    emit(alts[l], V.product(p, c, alts, related), l, alts, true, p.variants.map(v => `/img/sw/${v.id}.svg`), p.createdAt > DEMO_TODAY ? p.createdAt : DEMO_TODAY);
  }
  emit(path(l, 'search'), V.searchPage(c), l, all(x => path(x, 'search')), false);
  emit(path(l, 'studio'), V.studioPage(c), l, all(x => path(x, 'studio')));
  emit(path(l, 'calc'), V.calcPage(c), l, all(x => path(x, 'calc')));
  emit(path(l, 'guides'), V.guidesIndex(c), l, all(x => path(x, 'guides')));
  if (['fr', 'en', 'es'].includes(l)) for (const g of GUIDES) emit(path(l, 'guides', g.slug[l]), V.guidePage(g, c), l, Object.fromEntries(Object.entries(g.slug).map(([k, s]) => [k, path(k as Lang, 'guides', s)])));
  emit(path(l, 'help'), V.helpPage(c), l, all(x => path(x, 'help')));
  emit(path(l, 'about'), V.aboutPage(c), l, all(x => path(x, 'about')));
  emit(path(l, 'legal'), V.legalPage(c), l, all(x => path(x, 'legal')), false);
  for (const [k, title, id] of [['cart', t('cart.title'), 'cart'], ['checkout', t('co.title'), 'checkout'], ['account', t('acc.title'), 'account'], ['wishlist', t('wish.title'), 'wishlist']] as const)
    emit(path(l, k), V.clientShell(c, k, title, id), l, {}, false);
  emit(path(l, 'fabric'), V.clientShell(c, 'fabric', t('pdp.about'), 'product-app'), l, {}, false);
  w(`${l}/404.html`, V.notFound(c).replace(/\/js\/client\/site\.js\?v=[^"]+/g, `/js/${VERSION}/client/site.js`));
}
w('index.html', V.rootPage(ctxFor('fr')).replace(/\/js\/root\.js\?v=[^"]+/g, '/js/root.js'));
w('404.html', V.notFound(ctxFor('fr')).replace(/\/js\/client\/site\.js\?v=[^"]+/g, `/js/${VERSION}/client/site.js`));
w('admin/index.html', adminHtml(VERSION, REAL));
// the workshop TV (private: noindex, never linked from the shop)
w('atelier/index.html', screenHtml(VERSION));

// ---------- data files ----------
w('data/offers.json', JSON.stringify(publicOffers(db.collections)));
w('data/catalog.json', JSON.stringify({ generated: DEMO_TODAY, products: pub, paths: Object.fromEntries([...slugs].map(([k, s]) => [k, s])), fabricSeg: all(l => seg('fabric', l)) }));
w('data/rates.json', JSON.stringify(rates));
w('data/sandbox-seed.json', JSON.stringify(db));
w('data/meta.json', JSON.stringify({ version: VERSION, built: new Date().toISOString(), mode: REAL ? 'catalogue-preview' : MODE, base: BASE, langs: Object.fromEntries(LANG_LIST.map(l => [l, LANGS[l].status])), planned: PLANNED,
  i18nKeys: Object.keys(DICTS.fr).length, pages: urls.length }));

// ---------- discovery files ----------
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
for (const l of LANG_LIST) {
  const mine = urls.filter(u => u.lang === l);
  w(`sitemap-${l}.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    mine.map(u => `<url><loc>${xml(BASE + u.path)}</loc><lastmod>${u.lastmod}</lastmod>${Object.entries(u.alternates).map(([k, v]) => `<xhtml:link rel="alternate" hreflang="${k}" href="${xml(BASE + v!)}"/>`).join('')}${u.alternates.fr ? `<xhtml:link rel="alternate" hreflang="x-default" href="${xml(BASE + (u.path === path(l) ? '/' : u.alternates.fr))}"/>` : ''}${(u.images || []).slice(0, 5).map(i => `<image:image><image:loc>${xml(BASE + i)}</image:loc></image:image>`).join('')}</url>`).join('\n') + '\n</urlset>\n');
}
w('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${LANG_LIST.map(l => `<sitemap><loc>${BASE}/sitemap-${l}.xml</loc><lastmod>${DEMO_TODAY}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
w('robots.txt', REAL
  ? '# Catalogue preview pages send noindex. Private areas remain excluded.\nUser-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /atelier/\n'
  : MODE === 'production'
  ? `# Search engines and AI assistants may read the public shop. Private areas are excluded.\nUser-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /atelier/\nDisallow: /*/${seg('checkout', 'fr')}/\nDisallow: /*/${seg('cart', 'fr')}/\nDisallow: /*/${seg('account', 'fr')}/\n\nSitemap: ${BASE}/sitemap.xml\n`
  : `# DEMO: every page also sends "noindex". Crawling stays allowed so search engines can see that instruction.\nUser-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /atelier/\n`);

if (REAL) w('llms.txt', `# ${BRAND.name}\n\nClothing-fabric catalogue in preparation. Orders are closed.\n`);
else w('llms.txt', `# ${BRAND.name}\n\n> ${BRAND.descriptor.en}. ${BRAND.tagline.en}${MODE === 'demo' ? ' (DEMONSTRATION SITE: fictional products, nothing is sold.)' : ''}\n\nOnline fabric shop selling fabric by the metre (cut to the nearest 10 cm, from 50 cm), plus haberdashery. Languages: ${LANG_LIST.join(', ')}. Prices in EUR including VAT.\n\n## Key pages\n` +
  LANG_LIST.slice(0, 3).map(l => `- [${LANGS[l].name}](${BASE}${path(l)})`).join('\n') + `\n- [Fabric calculator](${BASE}${path('en', 'calc')})\n- [Guides](${BASE}${path('en', 'guides')})\n- [Help, delivery and returns](${BASE}${path('en', 'help')})\n`);
const posterHash = createHash('sha256').update(V.POSTER_JS).digest('base64');
const csp = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.bunny.net; font-src https://fonts.bunny.net; script-src 'self' 'sha256-" + posterHash + "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
w('_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  X-Frame-Options: DENY\n  Strict-Transport-Security: max-age=31536000\n  Content-Security-Policy: ${csp}\n${REAL || MODE === 'demo' ? '  X-Robots-Tag: noindex, nofollow\n' : ''}/admin/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n/atelier/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n/js/*\n  Cache-Control: public, max-age=31536000, immutable\n/js/root.js\n  Cache-Control: public, max-age=300\n/css/*\n  Cache-Control: public, max-age=300\n/img/*\n  Cache-Control: public, max-age=86400\n/data/*\n  Cache-Control: public, max-age=300\n`);
w('_redirects', `/admin /admin/ 301\n/atelier /atelier/ 301\n`);
w('site.webmanifest', JSON.stringify({ name: BRAND.name, short_name: BRAND.name, start_url: '/', display: 'browser', background_color: '#F6F1E7', theme_color: '#F6F1E7', icons: [{ src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' }] }));
if (existsSync('audit/latest.json')) { w('audit/latest.json', readFileSync('audit/latest.json')); if (existsSync('audit/history.json')) w('audit/history.json', readFileSync('audit/history.json')); }

let files = 0, bytes = 0;
const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else { files++; bytes += s.size; } } };
walk(OUT);
console.log(`built ${REAL ? 'real catalogue preview' : MODE} -> ${relative(ROOT, OUT) || OUT}: ${urls.length} indexable pages, ${files} files, ${(bytes / 1048576).toFixed(1)} MB, v${VERSION}, rates ${rates.date}, ${Math.round(performance.now() - t0)} ms`);
