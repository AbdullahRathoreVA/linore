// AI chats in the back office: every conversation visitors had with Lina on the live site (read from the
// Worker with the owner key, which stays in this browser) and the ones made in this browser's demo.
// A visitor who left an e-mail can be saved as a lead (CRM customer + a ticket holding the conversation).
import type { DB } from '../core/types.ts';
import * as B from '../core/books.ts';
import { tx } from './backend.ts';
import { esc, pill } from './admin-ui.ts';

type Row = { id?: number; at: string; sid?: string; lang?: string; country?: string | null; page?: string; q: string; a?: string; products?: string | string[]; engine?: string };
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i, PHONE = /\+?\d[\d\s().-]{7,}\d/;
const KEY = 'linore.ownerKey';

function convo(rows: Row[], db: DB) {
  const first = rows[0], said = rows.map(r => r.q).join(' ');
  const email = said.match(EMAIL)?.[0] || '', phone = said.match(PHONE)?.[0] || '';
  const known = email && db.customers.some(c => c.email.toLowerCase() === email.toLowerCase());
  return `<article class="panel chat"><header><strong>${esc(first.at.slice(0, 16).replace('T', ' '))}</strong> ${first.country ? pill(first.country, 'muted') : ''} ${first.lang ? pill(first.lang.toUpperCase(), 'info') : ''} ${pill(`${rows.length} message${rows.length > 1 ? 's' : ''}`, 'muted')}
${email || phone ? pill(email || phone, 'ok') : ''}${first.page ? `<small>${esc(first.page)}</small>` : ''}</header>
<ol>${rows.map(r => `<li><p class="q">${esc(r.q)}</p>${r.a ? `<p class="a">${esc(r.a)}</p>` : '<p class="a muted">(rules-based answer)</p>'}${r.products && String(r.products).trim() ? `<p class="muted">Suggested: ${esc(Array.isArray(r.products) ? r.products.join(', ') : r.products)}</p>` : ''}${r.engine ? `<small>${esc(r.engine)}</small>` : ''}</li>`).join('')}</ol>
${email ? (known ? `<p>${pill('already in the CRM', 'ok')}</p>` : `<p><button class="btn" data-lead="${esc(email)}" data-said="${esc(rows.map(r => `Q: ${r.q}\nA: ${r.a || ''}`).join('\n\n').slice(0, 4000))}">Save as lead</button></p>`) : ''}</article>`;
}
const group = (rows: Row[]) => { const m = new Map<string, Row[]>(); for (const r of rows) { const k = r.sid || r.at.slice(0, 13); m.set(k, [...(m.get(k) || []), r]); } return [...m.values()].map(rs => rs.sort((a, b) => a.at.localeCompare(b.at))).sort((a, b) => b[0].at.localeCompare(a[0].at)); };

export async function chats(db: DB) {
  const key = localStorage.getItem(KEY) || '';
  let live = '', liveRows: Row[] = [];
  if (key) {
    try {
      const r = await fetch('/api/admin/chats?limit=500', { headers: { authorization: `Bearer ${key}` } });
      if (r.ok) { liveRows = (await r.json()).chats as Row[]; live = liveRows.length ? group(liveRows).map(c => convo(c, db)).join('') : '<p>No chat on the live site yet.</p>'; }
      else live = `<p>${pill('owner key refused', 'bad')} Check the key and try again.</p>`;
    } catch { live = `<p>${pill('the live chat log is reachable only on the published site', 'warn')}</p>`; }
  }
  const local = (JSON.parse(localStorage.getItem('linore.chats') || '[]') as Row[]).reverse();
  const withContact = group(liveRows).filter(c => c.some(r => EMAIL.test(r.q) || PHONE.test(r.q))).length;
  return {
    title: 'AI chats',
    html: `<p>Every question visitors asked Lina, with her answers and the fabrics she suggested. Chats are kept 90 days. ${pill(`${liveRows.length} live messages`, 'info')} ${pill(`${withContact} with contact details`, withContact ? 'ok' : 'muted')}</p>
<section class="panel"><h2>Live website</h2>${key ? `<p><button class="btn ghost" data-forget>Forget the owner key on this device</button></p>${live}` : `<form class="inline" data-key><label class="f"><span>Owner key (ADMIN_TOKEN, in .dev.vars on the owner's PC)</span><input name="k" type="password" autocomplete="off" required></label><button class="btn">Show live chats</button></form>`}</section>
<section class="panel"><h2>This browser (demo)</h2>${local.length ? group(local).map(c => convo(c, db)).join('') : '<p>No chat in this browser yet: open the shop and ask Lina something.</p>'}</section>`,
    bind: (r: HTMLElement) => {
      r.querySelector('[data-key]')?.addEventListener('submit', e => { e.preventDefault(); localStorage.setItem(KEY, ((e.target as HTMLFormElement).elements.namedItem('k') as HTMLInputElement).value.trim()); dispatchEvent(new HashChangeEvent('hashchange')); });
      r.querySelector('[data-forget]')?.addEventListener('click', () => { localStorage.removeItem(KEY); dispatchEvent(new HashChangeEvent('hashchange')); });
      r.querySelectorAll<HTMLButtonElement>('[data-lead]').forEach(b => b.addEventListener('click', async () => {
        const email = b.dataset.lead!, said = b.dataset.said || '';
        await tx(d => {
          const now = new Date().toISOString();
          let c = d.customers.find(x => x.email.toLowerCase() === email.toLowerCase());
          if (!c) { c = { id: B.nextId(d, 'C'), name: '', email, country: '', lang: 'fr', currency: 'EUR', createdAt: now.slice(0, 10), account: false, marketing: { status: 'none', at: now, source: 'ai_chat', wording: '' }, source: 'ai_chat', addresses: [] } as DB['customers'][number]; d.customers.push(c); }
          d.tickets.push({ id: B.nextId(d, 'T'), at: now, customerId: c.id, email, subject: 'Lead from the AI chat', body: said, status: 'open', channel: 'ai_chat' });
          B.audit(d, 'owner', 'lead.saved_from_chat', c.id, email, 'owner');
        });
        b.replaceWith(Object.assign(document.createElement('span'), { className: 'pill pill-ok', textContent: 'saved as lead (Customers + ticket)' }));
      }));
    },
  };
}
