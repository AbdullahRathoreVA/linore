// Motion on the storefront, all on the compositor: the 3D ring of fabric rolls on the home page and the
// moving announcement line. Drag (or the arrows) turns the ring; it pauses off screen and in a hidden tab,
// and stands still for people who ask for reduced motion.
import { refreshPrices } from './site.ts';
import { eventOn } from '../config/events.ts';

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const today = () => new URLSearchParams(location.search).get('day') || new Date().toISOString().slice(0, 10);
export const activeEvent = () => {
  const forced = new URLSearchParams(location.search).get('event');
  return forced || eventOn(today())?.id || null;
};

export function ticker() {
  const ev = activeEvent();
  document.querySelectorAll<HTMLElement>('.tick-item.ev').forEach(e => { e.hidden = e.dataset.ev !== ev; });
  const tk = document.querySelector<HTMLElement>('.ticker'), btn = tk?.querySelector<HTMLButtonElement>('.tick-pause');
  btn?.addEventListener('click', () => { const p = tk!.classList.toggle('paused'); btn.setAttribute('aria-pressed', String(p)); });
}

export async function hero(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('.dh-canvas')!, info = root.querySelector<HTMLAnchorElement>('.dh-info')!, still = root.querySelector<HTMLImageElement>('.dh-still')!;
  const items = [...(root.querySelector('template') as HTMLTemplateElement).content.children] as HTMLElement[], n = items.length;
  const label = (j: number) => { info.href = items[j].dataset.href || info.href; info.innerHTML = items[j].innerHTML; info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap'); refreshPrices(); };
  const still2d = () => { let k = 0; const set = (j: number) => { k = ((j % n) + n) % n; still.src = items[k].dataset.src || still.src; label(k); };
    root.querySelector('[data-dh-prev]')?.addEventListener('click', () => set(k - 1)); root.querySelector('[data-dh-next]')?.addEventListener('click', () => set(k + 1)); };
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData || (nav.deviceMemory && nav.deviceMemory < 2)) return still2d();
  const { drape } = await import('./drape.ts');
  const d = await drape(canvas, { fabrics: items.map(i => ({ src: i.dataset.src!, sheen: Number(i.dataset.sheen) || 0, velvet: 'velvet' in i.dataset })), aspect: .78, rep: 2.3, auto: 6500,
    onChange: label, onReady: () => root.classList.add('live') }).catch(() => null);
  if (!d) return still2d();
  root.querySelector('[data-dh-prev]')?.addEventListener('click', () => d.prev());
  root.querySelector('[data-dh-next]')?.addEventListener('click', () => d.next());
  let x0 = 0, y0 = 0;
  canvas.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; root.classList.add('touched'); });
  canvas.addEventListener('pointerup', e => { const dx = e.clientX - x0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - y0)) { if ((dx < 0) === (document.dir !== 'rtl')) d.next(); else d.prev(); } });
}

// Cards lean towards the pointer (desktop only): a small 3D tilt that follows the mouse.
export function tilt() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || reduce()) return;
  let cur: HTMLElement | null = null;
  const off = () => { if (cur) { cur.classList.remove('tilting'); cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur = null; } };
  document.addEventListener('pointermove', e => {
    const el = (e.target as Element).closest?.('.card, .tile, .materials a, .guide-card') as HTMLElement | null;
    if (el !== cur) off();
    if (!el) return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    el.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`); el.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
    el.classList.add('tilting'); cur = el;
  }, { passive: true });
  document.addEventListener('pointerleave', off);
}
