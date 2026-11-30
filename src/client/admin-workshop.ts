// Workshop (live): the orders placed in the shop, the very same ones the TV and every signed-in device show. Move an
// order along (to cut → cutting → ready → shipped) and print its preparation ticket; the other screens follow within
// seconds. Staff see it after signing in with their personal code; the owner with the owner key.
import { esc, pill, kpi, num } from './admin-ui.ts';
import type { Page } from './admin.ts';
import { api, staffSession, ownerKey, OWNER_KEY } from './live.ts';
import { alang, locale } from './admin-i18n.ts';
import type { WOrder } from './ticket.ts';

type Status = 'new' | 'cutting' | 'ready' | 'shipped';
type Row = WOrder & { id: string; status: Status; updated_at: string; shipped_at: string | null; done_by?: string | null };
const NEXT: Record<string, Status> = { new: 'cutting', cutting: 'ready', ready: 'shipped' };
const PREV: Record<string, Status> = { cutting: 'new', ready: 'cutting', shipped: 'ready' };
const GO: Record<string, string> = { new: 'Start cutting', cutting: 'Cut and packed: ready', ready: 'Handed to the carrier' };
const STATE: Record<Status, [string, 'warn' | 'info' | 'ok' | 'muted']> = { new: ['To cut', 'warn'], cutting: ['Cutting', 'info'], ready: ['Ready to ship', 'ok'], shipped: ['Shipped', 'muted'] };
let timer = 0;

export function workshop(): Page {
  if (!staffSession() && !ownerKey()) return { title: 'Workshop (live)', html: `<section class="panel"><p>Sign in with your personal code (PIN) to see the live orders. The owner can also use the owner key here.</p>
<form class="inline" data-key><label class="f"><span>Owner key (ADMIN_TOKEN)</span><input name="k" type="password" autocomplete="off" required></label><button class="btn">Save on this device</button></form></section>`,
    bind: r => r.querySelector('[data-key]')?.addEventListener('submit', e => { e.preventDefault(); localStorage.setItem(OWNER_KEY, ((e.target as HTMLFormElement).elements.namedItem('k') as HTMLInputElement).value.trim()); dispatchEvent(new HashChangeEvent('hashchange')); }) };
  return { title: 'Workshop (live)', html: '<div data-live aria-live="polite"><p class="muted">Loading the live orders…</p></div>', bind: start };
}

function start(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('[data-live]')!;
  let rows: Row[] = [], filter = 'open', at = '';
  const fmtT = (iso: string) => new Intl.DateTimeFormat(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const len = (u: string, q: number) => u === 'm' ? `${num(q / 100, 2)} m` : `× ${q}`;
  const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
  const today = new Date().toDateString();
  const draw = () => {
    const open = rows.filter(o => o.status !== 'shipped'), shippedToday = rows.filter(o => o.status === 'shipped' && o.shipped_at && new Date(o.shipped_at).toDateString() === today);
    const late = open.filter(o => Date.parse(o.ship_by) < Date.now());
    const metres = rows.filter(o => o.status === 'new' || o.status === 'cutting').reduce((s, o) => s + o.lines.reduce((t, x) => t + (x.unit === 'm' ? x.qty : 0), 0), 0);
    const list = (filter === 'open' ? open : filter === 'shipped' ? shippedToday : rows.filter(o => o.status === filter)).sort((a, b) => a.ship_by.localeCompare(b.ship_by) || a.created_at.localeCompare(b.created_at));
    const l = alang();
    box.innerHTML = `<section class="kpis">${kpi('To cut', String(rows.filter(o => o.status === 'new').length))}${kpi('Cutting', String(rows.filter(o => o.status === 'cutting').length))}${kpi('Ready to ship', String(rows.filter(o => o.status === 'ready').length))}${kpi('Shipped today', String(shippedToday.length))}${kpi('Metres to cut', `${num(metres / 100, 1)} m`)}${kpi('Late', String(late.length))}</section>
<p class="actions">${[['open', 'All open'], ['new', 'To cut'], ['cutting', 'Cutting'], ['ready', 'Ready to ship'], ['shipped', 'Shipped today']].map(([k, v]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-f="${k}">${v}</button>`).join('')}
<button type="button" class="btn" data-print="new">Print the tickets to cut</button><button type="button" class="btn ghost" data-print="open">Print every open ticket</button><a class="btn ghost" href="/atelier/" target="_blank" rel="noopener">TV screen ↗</a></p>
<p class="muted small">Updated ${esc(at)} · every 10 seconds · the TV and every signed-in device show the same orders.</p>
${list.length ? `<div class="wk">${list.map(o => `<article class="wk-o st-${o.status}${Date.parse(o.ship_by) < Date.now() && o.status !== 'shipped' ? ' late' : ''}">
<header><b>${esc(o.number || '—')}</b>${o.demo ? ` ${pill('demo', 'muted')}` : ''} ${pill(STATE[o.status][0], STATE[o.status][1])}<span class="age">${esc(ago(o.created_at))}</span></header>
<p class="wk-ship">Ship by <b>${esc(fmtT(o.ship_by))}</b> · ${o.method === 'relay' ? 'Relay point' : 'Home delivery'} · ${esc(o.who)} · ${esc(o.postcode)} ${esc(o.city)} ${esc(o.country)}</p>
<ul>${o.lines.map(x => `<li><img src="/img/sw/${esc(x.sw)}.svg" alt="" width="36" height="36"><span>${x.design ? `<b>Design ${esc(x.design)}</b>` : ''}${x.colourNo ? ` · <b>Colour no. ${esc(x.colourNo)}</b>` : ''}<br>${esc(x.name[l] || x.name.fr)} — ${esc(x.colour[l] || x.colour.fr)}</span><strong>${esc(len(x.unit, x.qty))}</strong></li>`).join('')}</ul>
<p class="wk-act">${NEXT[o.status] ? `<button type="button" class="btn" data-go="${o.id}" data-to="${NEXT[o.status]}">${GO[o.status]}</button>` : ''}<button type="button" class="btn ghost" data-ticket="${o.id}">Ticket</button>${PREV[o.status] ? `<button type="button" class="link" data-go="${o.id}" data-to="${PREV[o.status]}">Undo</button>` : ''}${o.done_by && o.status !== 'new' ? ` <small class="muted">by ${esc(o.done_by)}</small>` : ''}</p></article>`).join('')}</div>`
      : `<p class="empty">${filter === 'shipped' ? 'Nothing shipped yet today.' : 'No order to prepare. New orders appear here within seconds.'}</p>`}`;
  };
  const load = async () => {
    if (!document.body.contains(box)) { clearInterval(timer); return; }
    try { const j = await api<{ now: string; orders: Row[] }>('/api/staff/orders'); rows = j.orders; at = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()); draw(); }
    catch (e) {
      const st = (e as { status?: number }).status;
      box.innerHTML = `<p class="flash bad">${st === 401 ? 'Your session has ended: sign in again with your code.' : st === 503 || !st ? 'No connection to the live workshop (the demo copy on this computer has no server).' : esc((e as Error).message)}</p>`;
    }
  };
  box.addEventListener('click', async e => {
    const el = e.target as HTMLElement;
    const f = el.closest<HTMLElement>('[data-f]'); if (f) { filter = f.dataset.f!; draw(); return; }
    const go = el.closest<HTMLButtonElement>('[data-go]');
    if (go) { go.disabled = true; try { await api(`/api/staff/orders/${go.dataset.go}`, { method: 'POST', body: { status: go.dataset.to } }); } catch { /* shown on the next refresh */ } await load(); return; }
    const tk = el.closest<HTMLElement>('[data-ticket]'), pr = el.closest<HTMLElement>('[data-print]');
    if (tk || pr) {
      const m = await import('./ticket.ts');
      const pick = tk ? rows.filter(o => o.id === tk.dataset.ticket) : rows.filter(o => pr!.dataset.print === 'new' ? o.status === 'new' : o.status !== 'shipped');
      if (!pick.length) { alert('No order to print.'); return; }
      m.printTickets(pick.map(o => m.fromLive(o)));
    }
  });
  clearInterval(timer);
  void load();
  timer = window.setInterval(() => void load(), 10_000);
}
