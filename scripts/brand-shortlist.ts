import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { flower, LIGHT } from '../src/core/logo.ts';

const out = resolve(process.argv[2] || 'brand/shortlist');
const cards = [
  { name: 'Lisiavelle', line: 'À vous de créer.', desc: 'TISSUS D’HABILLEMENT AU MÈTRE', mark: flower(LIGHT.petal, LIGHT.heart), ink: '#22201b', bg: '#f7eee0' },
  { name: 'Filorivane', line: 'Au fil de vos idées.', desc: 'TISSUS POUR LA COUTURE', mark: '<path d="M-40 37c35 0 37-72 11-72-29 0 5 59 55 59 21 0 24-17 13-29-9-10-26-7-36 1" fill="none" stroke="#92663f" stroke-width="5"/><circle cx="-40" cy="37" r="3" fill="#92663f"/>', ink: '#403024', bg: '#eadcc5' },
  { name: 'Traméliane', line: 'Donnez forme à vos idées.', desc: 'ÉTOFFES POUR L’HABILLEMENT', mark: '<path d="M-38-26h76M-28-9h56M-18 8h36M0-39v81M-30 43C-28 20-5 20 0 35c5-15 28-15 30 8" fill="none" stroke="#eba98e" stroke-width="4" stroke-linecap="round"/>', ink: '#fff9e7', bg: '#34251f' },
  { name: 'Laizevanie', line: 'Laissez parler le tissu.', desc: 'TISSUS IMPRIMÉS AU MÈTRE', mark: '<path d="M-42 30l42-60 42 60H-42zm15-14l27-39 27 39M-35 40h70" fill="none" stroke="#536d57" stroke-width="4" stroke-linejoin="round"/>', ink: '#29372b', bg: '#e8ebdf' },
];
const inside = (a: typeof cards[number]) => `<rect width="600" height="360" fill="${a.bg}" rx="10"/><g transform="translate(300 105)">${a.mark}</g>
<text x="300" y="214" text-anchor="middle" font-family="Georgia,serif" font-size="63" fill="${a.ink}">${a.name}</text>
<text x="300" y="256" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="22" fill="${a.ink}">${a.line}</text>
<path d="M264 282h72" stroke="${a.ink}" opacity=".48"/><text x="300" y="315" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" letter-spacing="3.6" fill="${a.ink}">${a.desc}</text>`;
const svg = (c: string, w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${c}</svg>`;
mkdirSync(out, { recursive: true });
for (const card of cards) writeFileSync(join(out, card.name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase() + '-logo.svg'), svg(inside(card), 600, 360));
const board = svg(`<rect width="1300" height="892" fill="#fdf9f1"/><text x="41" y="67" font-family="Georgia,serif" font-size="36" fill="#29231c">Four identities for a French fabric shop</text><text x="42" y="96" font-family="Arial,sans-serif" font-size="14" fill="#584c40">NAME, WORDMARK AND SLOGAN STUDIES</text>
${cards.map((card,i) => `<g transform="translate(${i%2 ? 660 : 40} ${i<2 ? 122 : 502})">${inside(card)}</g>`).join('')}`,1300,892);
writeFileSync(join(out,'brand-shortlist.svg'),board);
const { chromium } = await import(process.env.PW_MODULE ? pathToFileURL(process.env.PW_MODULE).href : 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 892 } });
  await page.setContent('<body style="margin:0">' + board);
  await page.locator('svg').screenshot({ path: join(out,'brand-shortlist.png') });
} finally { await browser.close(); }
