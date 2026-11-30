// Team and TV screen (owner only, with the owner key). Each staff member gets a personal 6-digit code: signing in with
// it shows their name and only what their role allows. TV screens are linked with the code the TV shows (easy with a
// remote), or with a link for a computer or tablet; both are shown once and can be revoked at any time.
import { esc, pill, table } from './admin-ui.ts';
import type { Page } from './admin.ts';
import { api, ownerKey, OWNER_KEY } from './live.ts';
import { locale, alang } from './admin-i18n.ts';

type Staff = { id: string; name: string; role: string; created_at: string; last_login: string | null };
type Screen = { id: string; name: string; created_at: string; last_seen: string | null; revoked_at: string | null };
const ROLE: Record<string, string> = { staff: 'Workshop · orders', operations: 'Operations · stock, suppliers, accounts' };

export function team(): Page {
  if (!ownerKey()) return { title: 'Team and TV screen', html: `<section class="panel"><p>Personal codes for the staff and the TV screens are managed with the owner key (ADMIN_TOKEN). It is kept on this device only.</p>
<form class="inline" data-key><label class="f"><span>Owner key (ADMIN_TOKEN)</span><input name="k" type="password" autocomplete="off" required></label><button class="btn">Save on this device</button></form></section>`,
    bind: r => r.querySelector('[data-key]')?.addEventListener('submit', e => { e.preventDefault(); localStorage.setItem(OWNER_KEY, ((e.target as HTMLFormElement).elements.namedItem('k') as HTMLInputElement).value.trim()); dispatchEvent(new HashChangeEvent('hashchange')); }) };
  const origin = location.origin;
  return { title: 'Team and TV screen', html: `<div class="grid2">
<section class="panel"><h2>Staff codes</h2><p class="muted">Each person signs in with their own 6-digit code; their name then shows at the top. Workshop staff see the live orders and tickets; operations also see stock, suppliers and accounts.</p>
<form class="form" data-staff><div class="cols"><label class="f"><span>Name</span><input name="name" maxlength="40" required></label><label class="f"><span>Role</span><select name="role"><option value="staff">${ROLE.staff}</option><option value="operations">${ROLE.operations}</option></select></label></div><p class="actions"><button class="btn">Create the code</button></p></form>
<div data-pin aria-live="polite"></div><div data-staff-list><p class="muted">Loading…</p></div></section>
<section class="panel"><h2>TV screen</h2><p class="muted">The TV shows the orders as boxes: how many to cut, cutting, ready, shipped today, and the latest order. It never shows an e-mail, phone, street or payment, and it uses the TV's own time zone.</p>
<h3>Link a TV with its code</h3><p>On the TV, open <b>${esc(origin)}/atelier</b>: it shows a 6-digit code. Type it here.</p>
<form class="form" data-pair><div class="cols"><label class="f"><span>Code shown on the TV</span><input name="code" inputmode="numeric" maxlength="7" pattern="[0-9 ]{6,7}" required></label><label class="f"><span>Screen name</span><input name="name" maxlength="40" value="${alang() === 'fr' ? 'Télé de l’atelier' : 'Workshop TV'}"></label></div><p class="actions"><button class="btn">Link the TV</button></p></form>
<h3>Or a link (computer or tablet)</h3><form class="inline" data-link><label class="f"><span>Screen name</span><input name="name" maxlength="40" value="${alang() === 'fr' ? 'Ordinateur de l’atelier' : 'Workshop computer'}"></label><button class="btn ghost">Create a link</button></form><div data-link-out aria-live="polite"></div>
<div data-screen-list><p class="muted">Loading…</p></div>
<h3>Try it</h3><p class="actions"><button type="button" class="btn ghost" data-test>Send a test order to the screens</button><a class="btn ghost" href="/atelier/#demo" target="_blank" rel="noopener">Open the demonstration screen ↗</a></p><p class="muted small" data-test-out></p></section></div>
<p class="actions"><button type="button" class="link" data-forget>Forget the owner key on this device</button></p>`,
    bind: r => {
      const when = (iso: string | null) => iso ? new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';
      const fail = (e: unknown) => `<p class="flash bad">${(e as { status?: number }).status === 401 ? 'The owner key was refused.' : (e as { status?: number }).status === 404 ? 'Unknown or expired code: check the code on the TV (it changes every 10 minutes).' : 'No connection to the server.'}</p>`;
      const loadStaff = async () => {
        const el = r.querySelector('[data-staff-list]')!;
        try {
          const { staff } = await api<{ staff: Staff[] }>('/api/admin/staff', {}, true);
          el.innerHTML = table([{ h: 'Name' }, { h: 'Role' }, { h: 'Created' }, { h: 'Last sign-in' }, { h: '' }], staff.map(s => [esc(s.name), esc(ROLE[s.role] || s.role), esc(when(s.created_at)), esc(when(s.last_login)),
            `<button type="button" class="btn ghost sm" data-newpin="${s.id}" data-name="${esc(s.name)}">New code</button><button type="button" class="btn ghost sm bad" data-rm="${s.id}" data-name="${esc(s.name)}">Remove</button>`]), 'No staff code yet.');
        } catch (e) { el.innerHTML = fail(e); }
      };
      const loadScreens = async () => {
        const el = r.querySelector('[data-screen-list]')!;
        try {
          const { screens } = await api<{ screens: Screen[] }>('/api/admin/screens', {}, true);
          el.innerHTML = table([{ h: 'Screen' }, { h: 'Linked' }, { h: 'Last seen' }, { h: 'State' }, { h: '' }], screens.map(s => [esc(s.name), esc(when(s.created_at)), esc(when(s.last_seen)),
            s.revoked_at ? pill('revoked', 'muted') : s.last_seen && Date.now() - Date.parse(s.last_seen) < 15 * 60e3 ? pill('on air', 'ok') : pill('linked', 'info'),
            s.revoked_at ? '' : `<button type="button" class="btn ghost sm bad" data-revoke="${s.id}" data-name="${esc(s.name)}">Revoke</button>`]), 'No screen linked yet.');
        } catch (e) { el.innerHTML = fail(e); }
      };
      const showPin = (name: string, pin: string) => { r.querySelector('[data-pin]')!.innerHTML = `<div class="pinbox"><p>Code for <b>${esc(name)}</b></p><p class="pin">${esc(pin.slice(0, 3))} ${esc(pin.slice(3))}</p><p class="muted small">Note it and give it to ${esc(name)}. It is not shown again; a new code replaces it.</p></div>`; };
      r.querySelector<HTMLFormElement>('[data-staff]')!.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.target as HTMLFormElement;
        try { const s = await api<{ name: string; pin: string }>('/api/admin/staff', { method: 'POST', body: { name: (f.elements.namedItem('name') as HTMLInputElement).value, role: (f.elements.namedItem('role') as HTMLSelectElement).value } }, true); showPin(s.name, s.pin); f.reset(); void loadStaff(); }
        catch (err) { r.querySelector('[data-pin]')!.innerHTML = fail(err); }
      });
      r.querySelector<HTMLFormElement>('[data-pair]')!.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.target as HTMLFormElement, out = r.querySelector('[data-link-out]')!;
        try { await api('/api/admin/screens/pair', { method: 'POST', body: { code: (f.elements.namedItem('code') as HTMLInputElement).value, name: (f.elements.namedItem('name') as HTMLInputElement).value } }, true); out.innerHTML = '<p class="flash ok">TV linked: it starts showing the orders within a few seconds.</p>'; f.reset(); void loadScreens(); }
        catch (err) { out.innerHTML = fail(err); }
      });
      r.querySelector<HTMLFormElement>('[data-link]')!.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.target as HTMLFormElement, out = r.querySelector('[data-link-out]')!;
        try {
          const s = await api<{ token: string }>('/api/admin/screens', { method: 'POST', body: { name: (f.elements.namedItem('name') as HTMLInputElement).value } }, true);
          const link = `${origin}/atelier/#t=${s.token}`;
          out.innerHTML = `<div class="pinbox"><p>Link for this screen (shown once):</p><p><input readonly value="${esc(link)}" data-linkval style="width:100%"></p><p class="actions"><button type="button" class="btn ghost sm" data-copy>Copy</button><a class="btn ghost sm" href="${esc(link)}" target="_blank" rel="noopener">Open it here ↗</a></p><p class="muted small">Anyone with this link sees the orders screen: share it only with the workshop. Revoke it below at any time.</p></div>`;
          out.querySelector('[data-copy]')?.addEventListener('click', () => { const i = out.querySelector<HTMLInputElement>('[data-linkval]')!; i.select(); void navigator.clipboard?.writeText(i.value); });
          void loadScreens();
        } catch (err) { out.innerHTML = fail(err); }
      });
      r.addEventListener('click', async e => {
        const el = e.target as HTMLElement;
        const np = el.closest<HTMLElement>('[data-newpin]'), rm = el.closest<HTMLElement>('[data-rm]'), rv = el.closest<HTMLElement>('[data-revoke]');
        try {
          if (np && confirm(`Give ${np.dataset.name} a new code? The old one stops working at once.`)) { const j = await api<{ pin: string }>(`/api/admin/staff/${np.dataset.newpin}/pin`, { method: 'POST', body: {} }, true); showPin(np.dataset.name!, j.pin); }
          if (rm && confirm(`Remove ${rm.dataset.name}? Their code stops working at once.`)) { await api(`/api/admin/staff/${rm.dataset.rm}`, { method: 'DELETE' }, true); void loadStaff(); }
          if (rv && confirm(`Revoke the screen “${rv.dataset.name}”? It stops at its next refresh.`)) { await api(`/api/admin/screens/${rv.dataset.revoke}`, { method: 'DELETE' }, true); void loadScreens(); }
          if (el.closest('[data-test]')) { await api('/api/admin/screens/test', { method: 'POST', body: {} }, true); r.querySelector('[data-test-out]')!.textContent = 'Test order sent: it appears on the screens within 10 seconds.'; }
          if (el.closest('[data-forget]')) { localStorage.removeItem(OWNER_KEY); dispatchEvent(new HashChangeEvent('hashchange')); }
        } catch (err) { r.querySelector('[data-test-out]')!.innerHTML = fail(err); }
      });
      void loadStaff(); void loadScreens();
    } };
}
