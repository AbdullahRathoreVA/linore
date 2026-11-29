// Chat panel for Lina, the fabric advisor. The AI (server, /api/chat) answers anything in the customer's
// language; its product suggestions are ids checked against the catalogue and shown here with live prices.
// If the AI cannot answer (offline, local preview, quota), the rules-based advisor answers instead.
// Adding to the basket always asks first, inline (no blocking pop-up).
import { lang, intl, cart, catalog, productHref, loadT, toast, esc, LS } from './store.ts';
import { answer, type Memory } from '../core/concierge.ts';
import { makeT } from '../core/i18n.ts';
import type { Lang, ProductPublic } from '../core/types.ts';

let panel: HTMLElement | null = null, mem: Memory = { uses: [], materials: [] };
const history: { role: 'user' | 'assistant'; content: string }[] = [];
const dicts = new Map<string, Record<string, string>>();
async function trFor(l: Lang) {
  if (!dicts.has('fr')) dicts.set('fr', (await import('../i18n/fr.js' as string)).default);
  if (!dicts.has(l)) dicts.set(l, (await import(`../i18n/${l}.js`)).default);
  return makeT(dicts.get(l)!, dicts.get('fr')!);
}
const sid = () => { let s = sessionStorage.getItem('linore.sid'); if (!s) { s = crypto.randomUUID().slice(0, 18); sessionStorage.setItem('linore.sid', s); } return s; };

async function ai(q: string): Promise<{ text: string; products: { id: string }[]; handoff?: boolean; lang: Lang; engine: string } | null> {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ lang: lang(), page: location.pathname, sid: sid(), messages: [...history, { role: 'user', content: q }].slice(-8) }) });
    if (!r.ok) return null;
    const j = await r.json();
    return j && !j.fallback && typeof j.text === 'string' ? j : null;
  } catch { return null; }
}

export async function open() {
  if (panel) { panel.hidden = false; panel.querySelector('input')?.focus(); return; }
  const t = await loadT();
  for (const l of ['fr', 'en', 'es', 'de', 'it', 'ar'] as Lang[]) await trFor(l);
  const tr = (l: Lang, k: string, v?: Record<string, string | number>) => makeT(dicts.get(l)!, dicts.get('fr')!)(k, v);
  const cat = await catalog();
  panel = document.createElement('section');
  panel.className = 'cg'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'cg-title');
  panel.innerHTML = `<header class="cg-head"><span class="cg-avatar" aria-hidden="true">L</span><div><h2 id="cg-title">${esc(t('c.title'))}</h2><p>${esc(t('c.badge'))}</p></div><button type="button" class="icon-btn" data-close aria-label="${esc(t('close'))}">✕</button></header>
<div class="cg-log" aria-live="polite"></div><div class="cg-chips"></div><form class="cg-form"><label class="sr" for="cg-in">${esc(t('c.ph'))}</label><input id="cg-in" autocomplete="off" enterkeyhint="send" placeholder="${esc(t('c.ph'))}" maxlength="500"><button class="btn btn-primary" type="submit">${esc(t('c.send'))}</button></form><p class="cg-note">${esc(t('c.privacy'))}</p>`;
  document.body.append(panel);
  const log = panel.querySelector('.cg-log')!, chips = panel.querySelector('.cg-chips')!, input = panel.querySelector('input')!, form = panel.querySelector('form')!;
  const fmt = (m: number) => new Intl.NumberFormat(intl(), { style: 'currency', currency: 'EUR' }).format(m / 100);
  const len = (cm: number, l: Lang) => new Intl.NumberFormat(l === 'ar' ? 'ar-u-nu-latn' : l, { style: 'unit', unit: 'meter', maximumFractionDigits: 2 }).format(cm / 100);
  const say = (html: string, who: 'me' | 'bot', dir?: string) => { const d = document.createElement('div'); d.className = `msg ${who}`; if (dir) d.dir = dir; d.innerHTML = html; log.append(d); log.scrollTop = log.scrollHeight; return d; };
  const setChips = (list: string[]) => { chips.innerHTML = list.map(c => `<button type="button">${esc(c)}</button>`).join(''); };
  const card = (p: ProductPublic, vId: string | undefined, qty: number, l: Lang) => {
    const v = p.variants.find(y => y.id === vId) || p.variants.find(y => y.stock !== 'out') || p.variants[0];
    const rt = (k: string, x?: Record<string, string | number>) => tr(l, k, x);
    return `<div class="rec"><img src="/img/sw/${v.id}.svg" alt="" width="56" height="56"><div><a href="${productHref(cat, p.id)}">${esc(p.name[l] || p.name.fr)}</a><small>${fmt(p.priceMinor)}${p.unit === 'm' ? esc(rt('card.perm')) : ''}${p.compareAtMinor ? ` <s>${fmt(p.compareAtMinor)}</s>` : ''} · ${p.widthCm ? `${p.widthCm} cm · ` : ''}${p.gsm ? `${p.gsm} g/m²` : ''}</small>
<button type="button" class="btn btn-ghost" data-add="${p.id}|${v.id}|${qty}">${esc(rt('c.add', { len: p.unit === 'm' ? len(qty, l) : `× ${qty}` }))}</button></div></div>`;
  };
  const record = (q: string, a: string, l: Lang, engine: string, products: string[]) => {
    const all = LS.get<unknown[]>('chats', []);
    all.push({ at: new Date().toISOString(), sid: sid(), q, a, lang: l, engine, products });
    LS.set('chats', all.slice(-200));
  };
  let busy = false;
  const ask = async (q: string) => {
    if (busy) return; busy = true;
    say(esc(q), 'me', 'auto');
    const typing = say('<span class="typing" aria-label="…"><i></i><i></i><i></i></span>', 'bot');
    const r = await ai(q);
    typing.remove();
    if (r) {
      const recs = r.products.map(x => cat.products.find(p => p.id === x.id)).filter((p): p is ProductPublic => !!p)
        .map(p => card(p, undefined, p.unit === 'm' ? Math.max(p.minCm, 100) : 1, r.lang)).join('');
      const m = say(`${r.text.split(/\n+/).map(p => `<p dir="auto">${esc(p)}</p>`).join('')}${recs ? `<div class="recs">${recs}</div>` : ''}${r.handoff ? `<p><button type="button" class="btn btn-ghost" data-handoff>${esc(t('c.handoff'))}</button></p>` : ''}`, 'bot');
      m.lang = r.lang;
      history.push({ role: 'user', content: q }, { role: 'assistant', content: r.text });
      record(q, r.text, r.lang, r.engine, r.products.map(p => p.id));
    } else {
      const a = answer(q, cat.products, tr, lang(), mem);
      mem = a.memory;
      const rt = (k: string, v?: Record<string, string | number>) => tr(a.lang, k, v);
      const recs = a.products.map(x => {
        const p = cat.products.find(y => y.id === x.id)!;
        const qty = a.estimate && a.estimate.productId === p.id ? a.estimate.cm : p.unit === 'm' ? Math.max(p.minCm, 100) : 1;
        return card(p, x.variantId, qty, a.lang);
      }).join('');
      say(`${a.text.map(p => `<p>${esc(p)}</p>`).join('')}${recs ? `<div class="recs">${recs}</div>` : ''}${a.handoff ? `<p><button type="button" class="btn btn-ghost" data-handoff>${esc(rt('c.handoff'))}</button></p>` : ''}`, 'bot', a.lang === 'ar' ? 'rtl' : 'ltr').lang = a.lang;
      setChips(a.chips);
      history.push({ role: 'user', content: q }, { role: 'assistant', content: a.text.join(' ') });
      record(q, a.text.join(' '), a.lang, 'rules', a.products.map(p => p.id));
    }
    busy = false;
  };
  log.addEventListener('click', async e => {
    const el = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!el) return;
    const add = el.dataset.add;
    if (add) {
      const [pid, vid, qty] = add.split('|'), p = cat.products.find(x => x.id === pid)!;
      const l = (el.closest('.msg') as HTMLElement).lang as Lang || lang();
      const q = Number(qty), label = p.unit === 'm' ? len(q, l) : `× ${q}`;
      if (!el.classList.contains('confirm')) { el.classList.add('confirm'); el.textContent = tr(l, 'c.confirm', { len: label, name: p.name[l] || p.name.fr || pid }); return; }
      cart.add({ productId: pid, variantId: vid, qty: q, split: q > (p.variants.find(v => v.id === vid)?.maxCm || 0) });
      el.disabled = true; el.textContent = '✓';
      say(`<p>${esc(tr(l, 'c.added'))}</p>`, 'bot');
      toast(t('pdp.added'));
    }
    if (el.dataset.handoff !== undefined) {
      const f = document.createElement('form'); f.className = 'cg-handoff';
      f.innerHTML = `<label for="cg-mail">${esc(t('co.email'))}</label><input id="cg-mail" type="email" required autocomplete="email"><button class="btn btn-primary" type="submit">${esc(t('c.send'))}</button>`;
      el.replaceWith(f); (f.querySelector('input') as HTMLInputElement).focus();
      f.addEventListener('submit', async ev => {
        ev.preventDefault();
        const email = (f.querySelector('input') as HTMLInputElement).value.trim();
        const { ticket } = await import('./backend.js' as string);
        await ticket(email, 'Question via Lina', history.filter(m => m.role === 'user').map(m => m.content).join(' / ').slice(0, 2000), 'concierge');
        f.replaceWith(Object.assign(document.createElement('p'), { textContent: t('c.handoffOk') }));
      });
    }
  });
  chips.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b) { chips.innerHTML = ''; ask(b.textContent || ''); } });
  form.addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; chips.innerHTML = ''; ask(q); } });
  const close = () => { panel!.hidden = true; (document.querySelector('[data-concierge]') as HTMLElement)?.focus(); };
  panel.querySelector('[data-close]')!.addEventListener('click', close);
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  say(`<p>${esc(t('c.hello'))}</p>`, 'bot');
  setChips([t('c.chip1'), t('c.chip2'), t('c.chip3'), t('c.chip4')]);
  if (matchMedia('(hover: hover)').matches) input.focus();
}
