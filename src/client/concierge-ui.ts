// Chat panel for Lina, the fabric advisor. The AI (server, /api/chat) answers anything in the customer's
// language; its product suggestions are ids checked against the catalogue and shown here with live prices.
// If the AI cannot answer (offline, local preview, quota), the rules-based advisor answers instead.
// Adding to the basket always asks first, inline (no blocking pop-up).
import { lang, intl, cart, catalog, productHref, loadT, toast, esc, LS } from './store.ts';
import { answer, type Memory } from '../core/concierge.ts';
import { makeT } from '../core/i18n.ts';
import type { Lang, ProductPublic } from '../core/types.ts';

let panel: HTMLElement | null = null, building = false, mem: Memory = { uses: [], materials: [] };
// On phones the panel follows the visible screen (above the keyboard), so its header and close button never slide away.
const phone = () => innerWidth < 720;
function fit() {
  const vv = window.visualViewport;
  if (!panel || panel.hidden || !phone() || !vv) return;
  panel.style.top = `${vv.offsetTop}px`; panel.style.height = `${vv.height}px`; panel.style.bottom = 'auto';
  const log = panel.querySelector('.cg-log'); if (log) log.scrollTop = log.scrollHeight;
}
function show() { if (!panel) return; panel.hidden = false; document.documentElement.classList.add('cg-open'); fit(); }
function hide() { if (!panel) return; panel.hidden = true; document.documentElement.classList.remove('cg-open'); panel.style.top = panel.style.height = panel.style.bottom = ''; (document.querySelector('[data-concierge]') as HTMLElement | null)?.focus(); }
window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
const history: { role: 'user' | 'assistant'; content: string }[] = [];
const dicts = new Map<string, Record<string, string>>();
async function trFor(l: Lang) {
  if (!dicts.has('fr')) dicts.set('fr', (await import('../i18n/fr.js' as string)).default);
  if (!dicts.has(l)) dicts.set(l, (await import(`../i18n/${l}.js`)).default);
  return makeT(dicts.get(l)!, dicts.get('fr')!);
}
const sid = () => { let s = sessionStorage.getItem('linore.sid'); if (!s) { s = crypto.randomUUID().slice(0, 18); sessionStorage.setItem('linore.sid', s); } return s; };

async function ai(q: string, extra: { image?: string; candidates?: string[] } = {}): Promise<{ text: string; products: { id: string }[]; handoff?: boolean; lang: Lang; engine: string } | null> {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ lang: lang(), page: location.pathname, sid: sid(), messages: [...history, { role: 'user', content: q }].slice(-8), ...extra }) });
    if (!r.ok) return null;
    const j = await r.json();
    return j && !j.fallback && typeof j.text === 'string' ? j : null;
  } catch { return null; }
}

export async function open() {
  if (panel) { show(); if (!phone()) panel.querySelector<HTMLInputElement>('#cg-in')?.focus(); return; }
  if (building) return;
  building = true;
  // only this page's language before showing; the other five load in the background for answers in other languages
  const [t, cat] = await Promise.all([loadT(), catalog(), trFor(lang())]);
  void Promise.all((['fr', 'en', 'es', 'de', 'it', 'ar'] as Lang[]).map(l => trFor(l).catch(() => null)));
  const tr = (l: Lang, k: string, v?: Record<string, string | number>) => makeT(dicts.get(l) || dicts.get(lang()) || dicts.get('fr')!, dicts.get('fr')!)(k, v);
  panel = document.createElement('section');
  panel.className = 'cg'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'cg-title');
  panel.innerHTML = `<header class="cg-head"><span class="cg-avatar" aria-hidden="true">L</span><div><h2 id="cg-title">${esc(t('c.title'))}</h2><p>${esc(t('c.badge'))}</p></div><button type="button" class="icon-btn" data-close aria-label="${esc(t('close'))}">✕</button></header>
<div class="cg-log" aria-live="polite"></div><div class="cg-chips"></div><form class="cg-form"><label class="cg-photo" title="${esc(t('c.photo'))}"><span class="sr">${esc(t('c.photo'))}</span><input type="file" accept="image/*" data-photo hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></label><label class="sr" for="cg-in">${esc(t('c.ph'))}</label><input id="cg-in" autocomplete="off" enterkeyhint="send" placeholder="${esc(t('c.ph'))}" maxlength="500"><button class="btn btn-primary" type="submit">${esc(t('c.send'))}</button></form><p class="cg-note">${esc(t('c.privacy'))}</p>`;
  document.body.append(panel);
  const log = panel.querySelector('.cg-log')!, chips = panel.querySelector('.cg-chips')!, input = panel.querySelector<HTMLInputElement>('#cg-in')!, form = panel.querySelector('form')!;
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
  // a photo of the fabric they want: shown in the chat, matched on the device, then read by the AI
  const shrink = async (f: Blob, max = 448) => { const b = await createImageBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); b.close(); return c.toDataURL('image/jpeg', .82); };
  const photo = panel.querySelector<HTMLInputElement>('[data-photo]')!;
  photo.addEventListener('change', async () => {
    const f = photo.files?.[0]; photo.value = '';
    if (!f || busy) return;
    busy = true; chips.innerHTML = '';
    const typed = input.value.trim(), q = typed || t('c.photoAsk'); input.value = '';
    let url = '';
    try { url = await shrink(f); } catch { say(`<p>${esc(t('vis.fail'))}</p>`, 'bot'); busy = false; return; }
    say(`<img class="cg-shot" src="${url}" alt="">${typed ? `<p>${esc(typed)}</p>` : ''}`, 'me', 'auto');
    const typing = say('<span class="typing" aria-label="…"><i></i><i></i><i></i></span>', 'bot');
    const { match } = await import('./visual.ts');
    const local = await match(f, cat.products).catch(() => null);
    const r = await ai(q, { image: url, candidates: local ? local.top.map(x => x.p.id) : [] });
    typing.remove();
    const pick = (id: string) => local?.top.find(x => x.p.id === id)?.v.id;
    if (r) {
      const recs = r.products.map(x => cat.products.find(p => p.id === x.id)).filter((p): p is ProductPublic => !!p).map(p => card(p, pick(p.id), p.unit === 'm' ? Math.max(p.minCm, 100) : 1, r.lang)).join('');
      say(`${r.text.split(/\n+/).map(p => `<p dir="auto">${esc(p)}</p>`).join('')}${recs ? `<div class="recs">${recs}</div>` : ''}`, 'bot').lang = r.lang;
      history.push({ role: 'user', content: `[photo] ${q}` }, { role: 'assistant', content: r.text });
      record(`[photo] ${q}`, r.text, r.lang, r.engine, r.products.map(p => p.id));
    } else if (local) {
      say(`<p>${esc(t('c.photoLocal'))}</p><div class="recs">${local.top.slice(0, 3).map(x => card(x.p, x.v.id, x.p.unit === 'm' ? Math.max(x.p.minCm, 100) : 1, lang())).join('')}</div><p class="cg-note">${esc(t('vis.note'))}</p>`, 'bot');
      record(`[photo] ${q}`, t('c.photoLocal'), lang(), 'photo-on-device', local.top.slice(0, 3).map(x => x.p.id));
    } else say(`<p>${esc(t('vis.fail'))}</p>`, 'bot');
    busy = false;
  });
  chips.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b) { chips.innerHTML = ''; ask(b.textContent || ''); } });
  form.addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; chips.innerHTML = ''; ask(q); } });
  const close = () => hide();
  panel.querySelector('[data-close]')!.addEventListener('click', close);
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  say(`<p>${esc(t('c.hello'))}</p>`, 'bot');
  setChips([t('c.chip1'), t('c.chip2'), t('c.chip3'), t('c.chip4')]);
  show(); building = false;
  if (matchMedia('(hover: hover)').matches) input.focus();
}
