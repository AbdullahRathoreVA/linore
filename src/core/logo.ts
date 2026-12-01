import { BRAND } from '../config/brand.ts';

export interface LogoColours { ink: string; petal: string; heart: string }
export const LIGHT: LogoColours = { ink: '#221E1A', petal: '#3E5F86', heart: '#9A6E3B' };
export const DARK: LogoColours = { ink: '#F6F1E7', petal: '#A9BDD6', heart: '#D6AA6A' };
export const MONO_BLACK: LogoColours = { ink: '#000000', petal: '#000000', heart: '#000000' };
export const MONO_WHITE: LogoColours = { ink: '#FFFFFF', petal: '#FFFFFF', heart: '#FFFFFF' };
export const WORDMARK_BOX = { x: 0, y: -12, w: 530, h: 144 };
const s = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export function wordmark(fill: string): string {
  return `<text x="0" y="99" fill="${fill}" font-family="Georgia, 'Times New Roman', serif" font-size="113" letter-spacing="-4" textLength="524" lengthAdjust="spacingAndGlyphs">${BRAND.name}</text>`;
}
/** Three lines meet at the woven fold, where a single thread crosses the selvedge. */
export function flower(petal: string, heart: string): string {
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-38-43v59c0 14 9 25 23 25h42M-18-43v55c0 5 3 9 8 9h31M5-43v54" stroke="${petal}" stroke-width="6"/><path d="M-35-39L8 40l35-64M-15-39L12 14l29-54" stroke="${heart}" stroke-width="6"/></g>`;
}
export function horizontal(c: LogoColours, title = BRAND.name): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 160" role="img" aria-label="${s(title)}"><title>${s(title)}</title><g transform="translate(78 80) scale(1.18)">${flower(c.petal, c.heart)}</g><g transform="translate(158 14) scale(1.08)">${wordmark(c.ink)}</g></svg>`;
}
export function vertical(c: LogoColours, descriptor: string, title = BRAND.name): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 420" role="img" aria-label="${s(title)}"><title>${s(title)}</title><g transform="translate(280 100) scale(1.6)">${flower(c.petal, c.heart)}</g><g transform="translate(17 179)">${wordmark(c.ink)}</g><text x="280" y="341" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="21" letter-spacing="5" fill="${c.ink}">${s(descriptor.toUpperCase())}</text><text x="280" y="384" text-anchor="middle" font-family="Georgia,serif" font-size="23" font-style="italic" fill="${c.heart}">${BRAND.tagline.fr}</text></svg>`;
}
export function symbolOnly(c: LogoColours, bg?: string, size = 512): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-64 -64 128 128" width="${size}" height="${size}">${bg ? `<rect x="-64" y="-64" width="128" height="128" rx="${bg === 'circle' ? 64 : 22}" fill="${c.ink === '#221E1A' ? '#F6F1E7' : '#221E1A'}"/>` : ''}${flower(c.petal, c.heart)}</svg>`;
}
export function wordmarkOnly(c: LogoColours): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -12 550 144" role="img" aria-label="${BRAND.name}"><title>${BRAND.name}</title>${wordmark(c.ink)}</svg>`;
}
