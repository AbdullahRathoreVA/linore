// The Linoré identity, drawn as plain vector paths (no font needed): a high-contrast serif wordmark
// and a five-petal flax flower in flax blue with a golden heart: "lin doré".
const G: Record<string, { x: number; d: string; evenodd?: boolean }> = {
  L: { x: 8, d: 'M0 0H14V100H0ZM-8 0H22V3.5H-8ZM-8 96.5H62V100H-8ZM58.5 74H62V100H58.5Z' },
  I: { x: 98, d: 'M0 0H14V100H0ZM-8 0H22V3.5H-8ZM-8 96.5H22V100H-8Z' },
  N: { x: 148, d: 'M0 0H3.5V100H0ZM66.5 0H70V100H66.5ZM0 0H14L70 100H56ZM-8 0H14V3.5H-8ZM-8 96.5H12V100H-8ZM56 0H80V3.5H56Z' },
  O: { x: 248, d: 'M0 50A40 51 0 1 0 80 50A40 51 0 1 0 0 50ZM14 50A26 47.5 0 1 1 66 50A26 47.5 0 1 1 14 50Z', evenodd: true },
  R: { x: 356, d: 'M0 0H14V100H0ZM14 0H38C58 0 66 11 66 27C66 43 58 54 38 54H14V50.5H36C47 50.5 52 41 52 27C52 13 47 3.5 36 3.5H14ZM30 54H44L76 100H62ZM-8 0H14V3.5H-8ZM-8 96.5H22V100H-8ZM56 96.5H82V100H56Z' },
  E: { x: 466, d: 'M0 0H14V100H0ZM0 0H60V3.5H0ZM56.5 0H60V24H56.5ZM14 48.25H46V51.75H14ZM43 40H46.5V60H43ZM0 96.5H64V100H0ZM60.5 74H64V100H60.5ZM-8 0H0V3.5H-8ZM-8 96.5H0V100H-8ZM26 -12L44 -34L52 -29L30 -9Z' },
};
/** Wordmark paths in a 530 x 145 box (cap height 100, accent above). */
export function wordmark(fill: string): string {
  return Object.values(G).map(g => `<path transform="translate(${g.x} 0)" d="${g.d}" fill="${fill}"${g.evenodd ? ' fill-rule="evenodd"' : ''}/>`).join('');
}
export const WORDMARK_BOX = { x: 0, y: -40, w: 530, h: 145 };
/** Flax flower centred on 0,0 with radius about 52. */
export function flower(petal: string, heart: string): string {
  const p = 'M0 0C-15 -14 -17 -38 0 -50C17 -38 15 -14 0 0Z';
  return `<g fill="${petal}">${[0, 72, 144, 216, 288].map(a => `<path d="${p}" transform="rotate(${a})"/>`).join('')}</g><circle r="7.5" fill="${heart}"/>`;
}
export interface LogoColours { ink: string; petal: string; heart: string }
export const LIGHT: LogoColours = { ink: '#221E1A', petal: '#3E5F86', heart: '#B08A3E' };
export const DARK: LogoColours = { ink: '#F6F1E7', petal: '#9DB4CF', heart: '#C9A45C' };
export const MONO_BLACK: LogoColours = { ink: '#000000', petal: '#000000', heart: '#000000' };
export const MONO_WHITE: LogoColours = { ink: '#FFFFFF', petal: '#FFFFFF', heart: '#FFFFFF' };
/** Horizontal lock-up: flower then wordmark. viewBox 0 0 760 160. */
export function horizontal(c: LogoColours, title = 'Linoré'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 160" role="img" aria-label="${title}"><title>${title}</title>` +
    `<g transform="translate(80 80) scale(1.35)">${flower(c.petal, c.heart)}</g><g transform="translate(190 46) scale(0.92)">${wordmark(c.ink)}</g></svg>`;
}
/** Vertical lock-up with descriptor line. viewBox 0 0 560 420. */
export function vertical(c: LogoColours, descriptor: string, title = 'Linoré'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 420" role="img" aria-label="${title}"><title>${title}</title>` +
    `<g transform="translate(280 95) scale(1.5)">${flower(c.petal, c.heart)}</g><g transform="translate(15 225)">${wordmark(c.ink)}</g>` +
    `<text x="280" y="395" text-anchor="middle" font-family="Figtree, Helvetica, Arial, sans-serif" font-size="26" letter-spacing="9" fill="${c.ink}">${descriptor.toUpperCase()}</text></svg>`;
}
export function symbolOnly(c: LogoColours, bg?: string, size = 512): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-64 -64 128 128" width="${size}" height="${size}">${bg ? `<rect x="-64" y="-64" width="128" height="128" rx="${bg === 'circle' ? 64 : 22}" fill="${c.ink === '#221E1A' ? '#F6F1E7' : '#221E1A'}"/>` : ''}${flower(c.petal, c.heart)}</svg>`;
}
export function wordmarkOnly(c: LogoColours): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -45 550 155" role="img" aria-label="Linoré"><title>Linoré</title>${wordmark(c.ink)}</svg>`;
}
