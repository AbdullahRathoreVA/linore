// Linoré on Cloudflare: Cloudflare's asset layer serves the static shop; this script runs only for
// "/" (first language from the visitor's country) and "/api/*" (AI advisor, status, owner's chat log, workshop screen).
import { negotiate } from '../core/i18n.ts';
import { chat, json, providers, same, type Env, type Ctx } from './chat.ts';
import { workshop } from './workshop.ts';

function root(req: Request, url: URL) {
  const cookie = req.headers.get('cookie') || '';
  const saved = /(?:^|;\s*)linore_lang=([a-z]{2})\b/.exec(cookie)?.[1] || null;
  const browser = (req.headers.get('accept-language') || '').split(',').map(s => s.split(';')[0].trim()).filter(Boolean);
  const country = (req as unknown as { cf?: { country?: string } }).cf?.country || null;
  const lang = negotiate({ saved, country, browser });
  const h = new Headers({ location: `/${lang}/${url.search}`, 'cache-control': 'private, no-store', vary: 'Cookie, Accept-Language' });
  if (country) h.append('set-cookie', `linore_country=${country}; Path=/; Max-Age=86400; SameSite=Lax; Secure`);
  return new Response(null, { status: 302, headers: h });
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/' && !url.searchParams.has('stay')) return root(req, url);
    if (url.pathname === '/api/chat') return chat(req, env, ctx);
    if (url.pathname === '/api/health') return json({ ok: true, ai: providers(env), chatLog: !!env.DB, workshop: !!env.DB, ownerKey: !!env.ADMIN_TOKEN });
    if (url.pathname === '/api/admin/chats') {
      const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!env.ADMIN_TOKEN || !env.DB || !tok || !(await same(tok, env.ADMIN_TOKEN))) return json({ error: 'unauthorized' }, 401);
      const limit = Math.min(Number(url.searchParams.get('limit')) || 300, 1000);
      try { return json({ chats: (await env.DB.prepare('SELECT * FROM chats ORDER BY id DESC LIMIT ?').bind(limit).all()).results }); }
      catch { return json({ chats: [] }); }
    }
    if (url.pathname === '/api/orders' || url.pathname.startsWith('/api/screen/') || url.pathname.startsWith('/api/staff/') || url.pathname.startsWith('/api/admin/screens') || url.pathname.startsWith('/api/admin/staff')) return workshop(req, env, ctx, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },
};
