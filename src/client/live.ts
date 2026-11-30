// Who talks to the live workshop from this device: a staff member signed in with their personal PIN (12 hours), or the
// owner with the owner key. Both are kept on this device only; signing out forgets them.
export const OWNER_KEY = 'linore.ownerKey', STAFF_KEY = 'linore.staff';
export type StaffSession = { token: string; name: string; role: 'staff' | 'operations'; expires: string };

export function staffSession(): StaffSession | null {
  try { const s = JSON.parse(localStorage.getItem(STAFF_KEY) || 'null') as StaffSession | null; return s && Date.parse(s.expires) > Date.now() ? s : null; } catch { return null; }
}
export const ownerKey = () => { try { return localStorage.getItem(OWNER_KEY) || ''; } catch { return ''; } };
/** Call the workshop API as the signed-in staff member (or the owner); errors carry the HTTP status. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}, asOwner = false): Promise<T> {
  const s = staffSession(), key = ownerKey(), auth = asOwner ? key : s?.token || key;
  const r = await fetch(path, {
    method: init.method || 'GET', cache: 'no-store',
    headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const j = await r.json().catch(() => ({})) as { error?: string };
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
  return j as T;
}
export async function signOutStaff() {
  const s = staffSession();
  try { localStorage.removeItem(STAFF_KEY); } catch { /* storage blocked */ }
  if (s) await fetch('/api/staff/logout', { method: 'POST', headers: { authorization: `Bearer ${s.token}` } }).catch(() => null);
}
