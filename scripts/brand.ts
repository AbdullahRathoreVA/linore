// Writes the identity files: editable SVG (vector paths, no font needed for the logo) and PNG exports
// rendered by the installed Chrome through Playwright. Usage: PW_MODULE=<path to playwright> node scripts/brand.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { horizontal, vertical, symbolOnly, wordmarkOnly, flower, wordmark, LIGHT, DARK, MONO_BLACK, MONO_WHITE } from '../src/core/logo.ts';
import { BRAND } from '../src/config/brand.ts';

const OUT = 'brand/out';
mkdirSync(OUT, { recursive: true });
const svgs: Record<string, string> = {
  'logo-horizontal.svg': horizontal(LIGHT), 'logo-horizontal-dark.svg': horizontal(DARK), 'logo-horizontal-black.svg': horizontal(MONO_BLACK), 'logo-horizontal-white.svg': horizontal(MONO_WHITE),
  'logo-vertical.svg': vertical(LIGHT, BRAND.descriptor.fr), 'logo-vertical-dark.svg': vertical(DARK, BRAND.descriptor.fr), 'wordmark.svg': wordmarkOnly(LIGHT), 'wordmark-white.svg': wordmarkOnly(MONO_WHITE),
  'symbol.svg': symbolOnly(LIGHT), 'symbol-black.svg': symbolOnly(MONO_BLACK), 'favicon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 120 120">${flower(LIGHT.petal, LIGHT.heart)}</svg>`,
  'avatar.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#F6F1E7"/><circle cx="540" cy="540" r="470" fill="none" stroke="#B08A3E" stroke-width="6"/><g transform="translate(540 430) scale(4.2)">${flower(LIGHT.petal, LIGHT.heart)}</g><g transform="translate(275 700) scale(1)">${wordmark(LIGHT.ink)}</g></svg>`,
  'label.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 500"><rect width="900" height="500" rx="18" fill="#FFFDF8" stroke="#E3D9C6" stroke-width="3"/><circle cx="70" cy="250" r="16" fill="#F6F1E7" stroke="#E3D9C6" stroke-width="3"/>
<g transform="translate(150 130) scale(.55)">${wordmark('#221E1A')}</g><text x="152" y="230" font-family="Figtree, Arial" font-size="26" letter-spacing="6" fill="#6B6052">TISSUS AU MÈTRE</text>
<text x="152" y="320" font-family="Georgia, serif" font-size="40" fill="#221E1A">Lin lavé « Dune »</text><text x="152" y="366" font-family="Figtree, Arial" font-size="24" fill="#6B6052">100 % lin · 140 cm · 185 g/m² · 2,50 m</text>
<rect x="0" y="430" width="900" height="70" fill="#221E1A"/><g fill="#9DB4CF">${[0, 1, 2, 3, 4].map(i => `<circle cx="${60 + i * 26}" cy="465" r="8" fill="${['#CDBFA6', '#F1EDE4', '#9DAA8C', '#B66A4A', '#2E3B50'][i]}"/>`).join('')}</g>
<text x="210" y="474" font-family="Figtree, Arial" font-size="22" letter-spacing="4" fill="#EDE6D8">TOUT EST ÉCRIT SUR LA LISIÈRE</text></svg>`,
  'og-default.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#F6F1E7"/><rect x="0" y="560" width="1200" height="70" fill="#221E1A"/>
<g transform="translate(175 300) scale(2.5)">${flower(LIGHT.petal, LIGHT.heart)}</g><g transform="translate(345 200)">${wordmark('#221E1A')}</g><text x="348" y="390" font-family="Georgia, serif" font-style="italic" font-size="46" fill="#7A5A1E">${BRAND.tagline.fr}</text>
<text x="600" y="606" text-anchor="middle" font-family="Figtree, Arial" font-size="24" letter-spacing="6" fill="#EDE6D8">TISSUS AU MÈTRE · FABRIC BY THE METRE · TELAS POR METROS</text></svg>`,
};
for (const [f, s] of Object.entries(svgs)) writeFileSync(join(OUT, f), s);
const pw = await import(process.env.PW_MODULE ? pathToFileURL(process.env.PW_MODULE).href : 'playwright');
const browser = await pw.chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const png = async (svg: string, w: number, h: number, file: string, bg = 'transparent') => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${bg}">${svg.replace('<svg ', `<svg width="${w}" height="${h}" `)}</body></html>`);
  await page.screenshot({ path: join(OUT, file), omitBackground: bg === 'transparent', clip: { x: 0, y: 0, width: w, height: h } });
};
await png(svgs['favicon.svg'], 32, 32, 'favicon-32.png');
await png(svgs['favicon.svg'], 180, 180, 'apple-touch-icon.png', '#F6F1E7');
await png(svgs['favicon.svg'], 192, 192, 'icon-192.png', '#F6F1E7');
await png(svgs['favicon.svg'], 512, 512, 'icon-512.png', '#F6F1E7');
await png(svgs['logo-horizontal.svg'], 1520, 320, 'logo-horizontal.png');
await png(svgs['logo-horizontal-dark.svg'], 1520, 320, 'logo-horizontal-dark.png', '#221E1A');
await png(svgs['logo-vertical.svg'], 1120, 840, 'logo-vertical.png');
await png(svgs['avatar.svg'], 1080, 1080, 'avatar-1080.png');
await png(svgs['og-default.svg'], 1200, 630, 'og-default.png');
await png(svgs['label.svg'], 900, 500, 'label-concept.png');
await browser.close();
console.log(`brand files written to ${OUT}`);
