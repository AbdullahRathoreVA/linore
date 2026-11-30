// Faceted filters on server-rendered cards: combinable, counted, visible, removable, kept in the URL.
import { loadT } from './store.ts';

const FACETS = ['mat', 'col', 'pat', 'use', 'w', 'st', 'op', 'season'];
export async function init() {
  const form = document.querySelector<HTMLFormElement>('[data-filters]')!;
  const cards = [...document.querySelectorAll<HTMLElement>('.results .card')];
  const grid = document.querySelector('.results .grid')!;
  const t = await loadT();
  const original = [...cards];
  const q = new URLSearchParams(location.search);
  const offre = q.get('offre') || '';
  const { applyOffers, loadOffers } = await import('./offers.ts');
  await applyOffers();
  if (offre) {
    const c = (await loadOffers()).find(x => x.id === offre), l = document.documentElement.lang as 'fr';
    if (c) { const h = document.querySelector('.list-head h1'); if (h) h.textContent = c.name[l] || c.name.fr || c.id; document.title = `${h?.textContent} · Linoré`; }
    const f = c?.featured || [], rank = (el: HTMLElement) => (f.includes(el.dataset.id!) ? f.indexOf(el.dataset.id!) : 99);
    original.sort((a, b) => rank(a) - rank(b));
  }
  const sel: Record<string, Set<string>> = Object.fromEntries(FACETS.map(f => [f, new Set(q.getAll(f).flatMap(v => v.split(',')).filter(Boolean))]));
  // home "find my fabric" form sends use, feel and price
  const feel = q.get('feel') || '', price = q.get('price') || '';
  const [pmin, pmaxQ] = price.split('-').map(x => (x ? Number(x) : NaN));
  let pmax = Number(q.get('pmax')) || (Number.isFinite(pmaxQ) ? pmaxQ : 5000), stock = q.get('stock') === '1';
  const weightOf = (gsm: number) => (gsm < 130 ? 'light' : gsm <= 250 ? 'medium' : 'heavy');
  const val = (c: HTMLElement, f: string): string[] => {
    const d = c.dataset;
    switch (f) {
      case 'mat': return [d.mat!]; case 'col': return d.col!.split(' '); case 'pat': return [d.pat!]; case 'use': return d.uses!.split(' ');
      case 'w': return Number(d.gsm) ? [weightOf(Number(d.gsm))] : []; case 'st': return [d.st!]; case 'op': return [d.op!]; case 'season': return d.season!.split(' ');
    }
    return [];
  };
  const feelOk = (c: HTMLElement) => !feel || (feel === 'flowy' ? Number(c.dataset.drape) >= 4 : feel === 'crisp' ? Number(c.dataset.drape) <= 2 : feel === 'stretch' ? c.dataset.st === '1' : feel === 'warm' ? Number(c.dataset.gsm) >= 250 || c.dataset.season!.includes('winter') : true);
  const passes = (c: HTMLElement, skip?: string) => !c.dataset.gone && FACETS.every(f => f === skip || !sel[f].size || val(c, f).some(v => sel[f].has(v)))
    && (!offre || c.dataset.offer === offre) && Number(c.dataset.price) <= pmax && (!Number.isFinite(pmin) || Number(c.dataset.price) >= pmin) && (!stock || c.dataset.stock !== 'out') && feelOk(c);
  const apply = () => {
    let n = 0;
    for (const c of cards) { const ok = passes(c); c.hidden = !ok; if (ok) n++; }
    for (const el of form.querySelectorAll<HTMLElement>('[data-count]')) {
      const [f, v] = el.dataset.count!.split(':');
      el.textContent = `(${cards.filter(c => passes(c, f) && val(c, f).includes(v)).length})`;
    }
    for (const inp of form.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]')) if (FACETS.includes(inp.name)) inp.checked = sel[inp.name].has(inp.value);
    const out = form.querySelector<HTMLOutputElement>('[data-pmax]')!, range = form.querySelector<HTMLInputElement>('input[name=pmax]')!;
    range.value = String(pmax); out.textContent = pmax >= 5000 ? '' : `≤ ${new Intl.NumberFormat(document.documentElement.lang, { style: 'currency', currency: 'EUR' }).format(pmax / 100)}`;
    (form.querySelector('input[name=stock]') as HTMLInputElement).checked = stock;
    document.querySelector('[data-result-count]')!.textContent = n === 1 ? t('list.count1') : t('list.count', { n });
    form.querySelector('.filters-close')!.textContent = t('list.show', { n });
    (document.querySelector('[data-empty]') as HTMLElement).hidden = n > 0;
    const chips: string[] = [];
    for (const f of FACETS) for (const v of sel[f]) {
      const label = form.querySelector(`input[name="${f}"][value="${v}"]`)?.parentElement?.querySelector('span')?.textContent || v;
      chips.push(`<button type="button" data-unset="${f}:${v}" aria-label="${t('remove')}: ${label}">${label} ✕</button>`);
    }
    if (pmax < 5000) chips.push(`<button type="button" data-unset="pmax">${out.textContent} ✕</button>`);
    if (feel) chips.push(`<button type="button" data-unset="feel">${t(`feel.${feel}`)} ✕</button>`);
    document.querySelector('[data-applied]')!.innerHTML = chips.join('');
    const p = new URLSearchParams();
    for (const f of FACETS) if (sel[f].size) p.set(f, [...sel[f]].join(','));
    if (pmax < 5000) p.set('pmax', String(pmax));
    if (stock) p.set('stock', '1');
    if (feel) p.set('feel', feel);
    const sort = (document.querySelector('[data-sort]') as HTMLSelectElement).value;
    if (sort !== 'rel') p.set('sort', sort);
    history.replaceState(null, '', `${location.pathname}${p.toString() ? `?${p}` : ''}`);
  };
  const sortBy = (k: string) => {
    const by: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
      new: (a, b) => b.dataset.created!.localeCompare(a.dataset.created!), asc: (a, b) => Number(a.dataset.price) - Number(b.dataset.price),
      desc: (a, b) => Number(b.dataset.price) - Number(a.dataset.price), light: (a, b) => Number(a.dataset.gsm) - Number(b.dataset.gsm),
    };
    (k === 'rel' ? original : [...cards].sort(by[k])).forEach(c => grid.append(c));
  };
  if (q.get('use') && !q.getAll('use').some(x => x.includes(','))) sel.use = new Set([q.get('use')!]);
  form.addEventListener('change', e => {
    const el = e.target as HTMLInputElement;
    if (FACETS.includes(el.name)) { if (el.checked) sel[el.name].add(el.value); else sel[el.name].delete(el.value); }
    if (el.name === 'stock') stock = el.checked;
    apply();
  });
  form.querySelector<HTMLInputElement>('input[name=pmax]')!.addEventListener('input', e => { pmax = Number((e.target as HTMLInputElement).value); apply(); });
  document.querySelector('[data-applied]')!.addEventListener('click', e => {
    const k = (e.target as HTMLElement).dataset.unset;
    if (!k) return;
    if (k === 'pmax') pmax = 5000; else if (k === 'feel') location.search = ''; else { const [f, v] = k.split(':'); sel[f].delete(v); }
    apply();
  });
  document.querySelector('[data-clear]')?.addEventListener('click', () => { FACETS.forEach(f => sel[f].clear()); pmax = 5000; stock = false; apply(); });
  const sortSel = document.querySelector<HTMLSelectElement>('[data-sort]')!;
  sortSel.value = q.get('sort') || 'rel';
  sortSel.addEventListener('change', () => { sortBy(sortSel.value); apply(); });
  document.querySelector('.filters-open')?.addEventListener('click', () => { form.classList.add('open'); form.querySelector<HTMLElement>('input')?.focus(); });
  form.querySelector('.filters-close')!.addEventListener('click', () => form.classList.remove('open'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') form.classList.remove('open'); });
  sortBy(sortSel.value);
  apply();
}
