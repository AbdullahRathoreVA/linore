// Product page: colourways, length stepper with live total, continuous-piece rule, add to basket.
import { cart, intl, lang, loadT, toast, track, catalog, esc } from './store.ts';
import { checkQty, lineTotal } from '../core/money.ts';

interface P { id: string; unit: 'm' | 'piece'; priceMinor: number; incCm: number; minCm: number; name: string; variants: { id: string; sku: string; colour: string; maxCm: number; totalCm?: number; stock: string }[] }
export async function init() {
  const form = document.querySelector<HTMLFormElement>('[data-buy]');
  if (!form || form.dataset.ready) return;
  form.dataset.ready = '1';
  const t = await loadT();
  const p = JSON.parse(form.dataset.product!) as P;
  // the demo back office of this browser may have marked this fabric finished or back soon since the page was built
  if (localStorage.getItem('linore.db')) void catalog().then(c => {
    const now = c.products.find(x => x.id === (p as unknown as { id: string }).id), add = form.querySelector<HTMLButtonElement>('[data-add]');
    const say = (k: string) => { form.querySelector('[data-soon]')?.remove(); form.querySelector('[data-stock]')?.insertAdjacentHTML('afterend', `<p class="note soon" data-soon>${esc(t(k))}</p>`); if (add) add.disabled = true; form.dataset.blocked = '1'; };
    if (!now) say('pdp.gone'); else if ((now as unknown as { comingBack?: boolean }).comingBack) { say('pdp.soon.text'); form.querySelector('[data-stock]')!.textContent = t('pdp.stock.soon'); }
  });
  // an offer that started or ended since the page was built, or one made in the admin: same rule as the basket
  try {
    const [{ loadOffers, localDay }, { effective }, t0] = await Promise.all([import('./offers.ts'), import('../core/offers.ts'), loadT()]);
    const e = effective(p as unknown as ProductPublic, await loadOffers(), localDay()) as unknown as P;
    if (e.priceMinor !== p.priceMinor) {
      Object.assign(p, { priceMinor: e.priceMinor, compareAtMinor: e.compareAtMinor, offer: e.offer });
      const ph = (m2: number, unit = '') => `<bdi><span class="price" data-eur="${m2}"${unit ? ` data-unit="${unit}"` : ''}></span>${unit ? `<span class="unit">${t0(unit === 'm' ? 'card.perm' : 'card.piece')}</span>` : ''}</bdi>`;
      const bp = document.querySelector('.buy-price');
      if (bp) bp.innerHTML = `${ph(e.priceMinor, p.unit)}${e.compareAtMinor ? ` <s class="was">${ph(e.compareAtMinor)}</s><small class="omnibus">${t0('card.was')}</small>` : ''}`;
      const bb = document.querySelector('[data-buybar] > span'); if (bb) bb.innerHTML = ph(e.priceMinor, p.unit);
      (await import('./site.ts')).refreshPrices();
    }
  } catch { /* keep the printed price */ }
  const qtyIn = form.querySelector<HTMLInputElement>('#qty')!, img = document.getElementById('pdp-img') as HTMLImageElement;
  const split = form.querySelector<HTMLInputElement>('input[name=split]');
  const fmt = new Intl.NumberFormat(intl(), { style: 'currency', currency: 'EUR' });
  const len = (cm: number) => new Intl.NumberFormat(intl(), { style: 'unit', unit: 'meter', maximumFractionDigits: 2 }).format(cm / 100);
  const variant = () => p.variants.find(v => v.id === (form.querySelector('input[name=variant]:checked') as HTMLInputElement)?.value) || p.variants[0];
  const readQty = () => p.unit === 'm' ? Math.round(parseFloat(qtyIn.value.replace(',', '.')) * 100) : Math.round(Number(qtyIn.value));
  const writeQty = (q: number) => { qtyIn.value = p.unit === 'm' ? (q / 100).toFixed(2).replace('.', lang() === 'en' ? '.' : ',') : String(q); };
  const update = () => {
    const v = variant(), q = readQty(), max = p.unit === 'piece' || split?.checked ? (v.totalCm ?? v.maxCm) : v.maxCm;
    const chk = checkQty(p, q, max);
    const total = Number.isFinite(q) && q > 0 ? lineTotal(p.priceMinor, p.unit, q) : 0;
    const tot = form.querySelector<HTMLElement>('[data-total] .price');
    if (tot) { tot.dataset.eur = String(total); tot.textContent = fmt.format(total / 100); }
    const nocont = form.querySelector<HTMLElement>('[data-nocont]');
    if (nocont) { const show = p.unit === 'm' && !split?.checked && q > v.maxCm && q <= (v.totalCm ?? 0); nocont.hidden = !show; nocont.textContent = show ? t('pdp.noCont', { len: len(q), max: len(v.maxCm) }) : ''; }
    const add = form.querySelector<HTMLButtonElement>('[data-add]')!;
    add.disabled = !chk.ok || v.stock === 'out' || !!form.dataset.blocked;
    qtyIn.setAttribute('aria-invalid', String(!chk.ok));
    return chk;
  };
  form.addEventListener('change', e => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'variant') {
      const v = variant();
      img.src = `/img/sw/${v.id}.svg`;
      img.alt = `${p.name}, ${t(`cn.${v.colour}`)}`;
      form.querySelector('[data-colour-name]')!.textContent = t(`cn.${v.colour}`);
      const sku = document.querySelector('[data-sku]'); if (sku) sku.textContent = v.sku;
      const mx = form.querySelector('[data-max]'); if (mx) mx.textContent = t('pdp.max', { len: len(v.maxCm) });
      form.querySelector('[data-stock]')!.textContent = t((p as unknown as { comingBack?: boolean }).comingBack ? 'pdp.stock.soon' : `pdp.stock.${v.stock}`);
      history.replaceState(null, '', `?v=${v.id}`);
    }
    update();
  });
  qtyIn.addEventListener('input', update);
  form.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => b.addEventListener('click', () => {
    const up = Number(b.dataset.step) > 0, min = p.unit === 'm' ? p.minCm : 1, cur = Number.isFinite(readQty()) ? readQty() : min;
    // fabric: + goes to the next whole metre, - to the previous one (never under the minimum cut)
    const q = p.unit === 'm' ? (up ? Math.floor(cur / 100) * 100 + 100 : Math.max(min, Math.ceil(cur / 100) * 100 - 100)) : Math.max(1, cur + (up ? 1 : -1));
    writeQty(q); update();
  }));
  const add = () => {
    const chk = update();
    if (!chk.ok) { toast(chk.code === 'max' ? t('pdp.noCont', { len: len(readQty()), max: len(variant().maxCm) }) : t('pdp.rule', { inc: `${p.incCm} cm`, min: len(p.minCm) })); qtyIn.focus(); return; }
    const v = variant(), q = readQty();
    cart.add({ productId: p.id, variantId: v.id, qty: q, split: !!split?.checked });
    track('add_to_cart', { ids: [v.sku], valueMinor: lineTotal(p.priceMinor, p.unit, q), currency: 'EUR', items: [{ id: v.sku, quantity: p.unit === 'm' ? q / 100 : q }] }, p.name);
    toast(t('pdp.added'), { href: document.querySelector('.cart-btn')!.getAttribute('href')!, label: t('cart.title') });
  };
  form.addEventListener('submit', e => { e.preventDefault(); add(); });
  document.querySelector('[data-buybar-add]')?.addEventListener('click', add);
  const pre = new URLSearchParams(location.search).get('v');
  const radio = pre && form.querySelector<HTMLInputElement>(`input[name=variant][value="${CSS.escape(pre)}"]`);
  if (radio && !radio.disabled) { radio.checked = true; form.dispatchEvent(new Event('change')); radio.dispatchEvent(new Event('change', { bubbles: true })); }
  update();
  // gallery views: flat, draped look, macro, 10 cm scale
  const main = document.querySelector('.main-img')!;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    main.classList.remove('drape-view', 'macro', 'scale-view', 'drape', 'show3d');
    if (b.dataset.view === 'drape') void show3d();
    if (b.dataset.view === 'macro') main.classList.add('macro');
    if (b.dataset.view === 'scale') main.classList.add('scale-view');
  }));
  // live 3D drape of the chosen colour; it starts by itself after the page has loaded (WebGL only)
  let d3: { show(i: number): void } | null = null, d3busy = false;
  const vIdx = () => Math.max(0, p.variants.findIndex(v => v.id === variant().id));
  async function show3d() {
    main.classList.add('show3d');
    if (d3 || d3busy) { d3?.show(vIdx()); return; }
    d3busy = true;
    const cv = document.createElement('canvas'); cv.className = 'pdp-3d'; cv.setAttribute('aria-hidden', 'true'); main.append(cv);
    const { drape } = await import('./drape.ts');
    const sheen = Math.min(1, ((p as { sheen?: number }).sheen || 0) / 3);
    d3 = await drape(cv, { fabrics: p.variants.map(v => ({ src: `/img/sw/${v.id}.svg`, sheen, velvet: p.material === 'velvet' })), start: vIdx(), aspect: .78, rep: 2.6, onReady: () => main.classList.add('live3d') }).catch(() => null);
    if (!d3) { cv.remove(); main.classList.remove('show3d'); main.classList.add('drape-view'); }
  }
  form.addEventListener('change', () => { if (main.classList.contains('show3d')) d3?.show(vIdx()); });
  const navi = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (p.material !== 'notions' && !navi.connection?.saveData && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const auto3d = () => setTimeout(() => { const b = document.querySelector<HTMLButtonElement>('[data-view="drape"]'); if (b && document.querySelector('[data-view="flat"]')?.classList.contains('on')) b.click(); }, 900);
    if (document.readyState === 'complete') auto3d(); else addEventListener('load', auto3d, { once: true });
  }
  // sticky buy bar on phones, only while the main button is off screen
  const bar = document.querySelector<HTMLElement>('[data-buybar]'), btn = form.querySelector('[data-add]');
  if (bar && btn && 'IntersectionObserver' in window) new IntersectionObserver(([en]) => { bar.hidden = en.isIntersecting || innerWidth >= 960; document.body.classList.toggle('has-buybar', !bar.hidden); }).observe(btn);
  track('view_item', { ids: [variant().sku], valueMinor: p.priceMinor, currency: 'EUR' }, p.name);
}
