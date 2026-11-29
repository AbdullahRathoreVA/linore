// Fabric calculator page: transparent assumptions, an honest range for garments, and an add-to-basket that waits for a click.
import { calculate, type CalcInput, type Project } from '../core/calculator.ts';
import { loadT, esc, intl, lang, catalog, cart, toast } from './store.ts';

const GARMENTS = ['dress', 'top', 'trousers', 'jacket'];
export async function init() {
  const t = await loadT(), cat = await catalog();
  const form = document.querySelector<HTMLFormElement>('[data-calc]')!, fields = form.querySelector('[data-fields]')!, out = document.querySelector('[data-result]')!;
  const q = new URLSearchParams(location.search);
  const len = (cm: number) => new Intl.NumberFormat(intl(), { style: 'unit', unit: 'meter', maximumFractionDigits: 2 }).format(cm / 100);
  if (q.get('p')) (form.elements.namedItem('project') as HTMLSelectElement).value = q.get('p')!;
  const num = (name: string, label: string, v: number, min = 0, max = 2000) => `<label>${esc(t(label))}<input type="number" name="${name}" value="${v}" min="${min}" max="${max}" inputmode="numeric"></label>`;
  const sel = (name: string, label: string, opts: [string, string][], v: string) => `<label>${esc(t(label))}<select name="${name}">${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const render = () => {
    const p = (form.elements.namedItem('project') as HTMLSelectElement).value as Project;
    let h = num('fabricWidthCm', 'calc.fabricWidth', Number(q.get('w')) || 140, 40, 330) + num('repeatCm', 'calc.repeat', Number(q.get('r')) || 0, 0, 120);
    if (p === 'curtains') h += num('railWidthCm', 'calc.rail', 200, 30, 1200) + num('dropCm', 'calc.drop', 250, 30, 600) + sel('fullness', 'calc.fullness', [['1.5', t('calc.full.15')], ['2', t('calc.full.2')], ['2.5', t('calc.full.25')]], '2') + sel('panels', 'calc.panels', [['1', '1'], ['2', '2']], '2');
    if (p === 'cushions') h += sel('size', 'calc.size', [['40', '40 × 40'], ['45', '45 × 45'], ['50', '50 × 50'], ['60', '60 × 60']], '45') + num('count', 'calc.count', 2, 1, 40);
    if (p === 'tablecloth') h += num('tableL', 'calc.tableL', 180, 40, 600) + num('tableW', 'calc.tableW', 90, 40, 300) + num('overhang', 'calc.overhang', 25, 0, 80);
    if (p === 'skirt') h += num('waistCm', 'calc.waist', 72, 40, 160) + num('lengthCm', 'calc.length', 60, 20, 130) + sel('gather', 'calc.gather', [['1.5', '×1,5'], ['1.8', '×1,8'], ['2', '×2']], '1.8');
    if (GARMENTS.includes(p)) {
      h += sel('garmentSize', 'calc.gsize', ['S', 'M', 'L', 'XL', 'XXL'].map(s => [s, s]), 'M');
      if (p === 'dress') h += sel('garmentLength', 'calc.glength', ['short', 'knee', 'midi', 'maxi'].map(s => [s, t(`calc.len.${s}`)]), 'knee');
      if (p === 'dress' || p === 'top') h += `<label class="check"><input type="checkbox" name="sleeves" checked> <span>${esc(t('calc.sleeves'))}</span></label>`;
    }
    h += `<label class="check"><input type="checkbox" name="directional"> <span>${esc(t('calc.directional'))}</span></label><label class="check"><input type="checkbox" name="prewash"> <span>${esc(t('calc.prewash'))}</span></label>`;
    h += sel('fibre', 'calc.fibre', ['cotton', 'linen', 'viscose', 'wool', 'silk', 'jersey'].map(f => [f, t(`mat.${f}`)]), 'cotton') + num('marginPct', 'calc.margin', 0, 0, 30);
    fields.innerHTML = h;
    compute();
  };
  const compute = () => {
    const fd = new FormData(form), get = (k: string) => fd.get(k), n = (k: string) => (get(k) === null || get(k) === '' ? undefined : Number(get(k)));
    const project = get('project') as Project;
    const input: CalcInput = { project, fabricWidthCm: n('fabricWidthCm')!, repeatCm: n('repeatCm'), directional: !!get('directional'), prewash: !!get('prewash'), fibre: String(get('fibre') || ''), marginPct: n('marginPct'),
      railWidthCm: n('railWidthCm'), dropCm: n('dropCm'), fullness: n('fullness'), panels: n('panels'), size: n('size'), count: n('count'), tableL: n('tableL'), tableW: n('tableW'), overhang: n('overhang'),
      waistCm: n('waistCm'), lengthCm: n('lengthCm'), gather: n('gather'), garmentSize: (get('garmentSize') as CalcInput['garmentSize']) || undefined, garmentLength: (get('garmentLength') as CalcInput['garmentLength']) || undefined, sleeves: project === 'dress' || project === 'top' ? !!get('sleeves') : undefined };
    const r = calculate(input);
    const use = project === 'jacket' ? 'coat' : project === 'tote' ? 'bags' : project;
    const fit = cat.products.filter(p => p.unit === 'm' && p.uses.includes(use) && p.variants.some(v => v.stock !== 'out'));
    const pre = q.get('f');
    out.innerHTML = `<h2>${esc(t('calc.result'))}</h2><p class="big">${r.exact ? len(r.buyCm) : esc(t('calc.range', { a: len(r.lowCm), b: len(r.highCm) }))}</p><p><strong>${esc(t('calc.buy', { len: len(r.buyCm) }))}</strong></p>
<h3>${esc(t('calc.assume'))}</h3><ol>${r.steps.map(s => `<li>${esc(t(s.k, s.v))}</li>`).join('')}</ol><p>${esc(t('calc.verify'))}</p>
${fit.length ? `<label class="field"><span>${esc(t('calc.pick'))}</span><select data-fabric>${fit.map(p => `<option value="${p.id}"${p.id === pre ? ' selected' : ''}>${esc(p.name[lang()] || p.name.fr)} · ${p.widthCm} cm</option>`).join('')}</select></label><button class="btn btn-ghost" type="button" data-add>${esc(t('calc.add', { len: len(r.buyCm) }))}</button>` : ''}`;
    out.querySelector('[data-add]')?.addEventListener('click', () => {
      const id = (out.querySelector('[data-fabric]') as HTMLSelectElement).value, p = cat.products.find(x => x.id === id)!, v = p.variants.find(x => x.stock !== 'out')!;
      cart.add({ productId: p.id, variantId: v.id, qty: r.buyCm, split: r.buyCm > v.maxCm });
      toast(t('pdp.added'), { href: document.querySelector('.cart-btn')!.getAttribute('href')!, label: t('cart.title') });
    });
  };
  form.addEventListener('change', e => { if ((e.target as HTMLElement).getAttribute('name') === 'project') render(); else compute(); });
  form.addEventListener('input', compute);
  render();
}
