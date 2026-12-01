// Linoré on Cloudflare: Cloudflare's asset layer serves the static shop; this script runs only for
// "/" (first language from the visitor's country) and "/api/*" (AI advisor, status, owner's chat log, workshop screen).
import { negotiate } from '../core/i18n.ts';
import { chat, chatSchema, json, providers, type Env, type Ctx } from './chat.ts';
import { ownerAuthorized, ownerSession } from './owner.ts';
import { workshop } from './workshop.ts';
import { designs } from './designs.ts';
import { insights } from './insights.ts';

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
    if (url.pathname === '/api/chat') return env.REAL_CATALOGUE === '1' ? json({ error: 'advice opens with the catalogue' }, 503) : chat(req, env, ctx);
    if (url.pathname === '/api/health') return json({ ok: true, ai: providers(env), chatLog: !!env.DB, workshop: !!env.DB, ownerKey: !!env.ADMIN_TOKEN });
    if (/^\/api\/(?:admin\/)?design(?:s|-photos)(?:\/|$)/.test(url.pathname)) {
      try { return await designs(req, env, ctx, url); }
      catch (err) { console.error('Catalogue request failed', (err as Error).name); return json({ error: 'catalogue request failed' }, 500); }
    }
    if (url.pathname === '/api/analytics/visit' || url.pathname === '/api/admin/cities' || url.pathname.startsWith('/api/admin/crm/')) {
      try { return await insights(req, env, url); }
      catch { return json({ error: 'insights request failed' }, 500); }
    }
    if (url.pathname === '/api/admin/session') return ownerSession(req, env);
    if (url.pathname === '/api/admin/chats' && req.method === 'GET') {
      if (!env.DB || !(await ownerAuthorized(req, env))) return json({ error: 'unauthorized' }, 401);
      const limit = Math.max(1, Math.min(Math.floor(Number(url.searchParams.get('limit'))) || 300, 1000));
      try { await chatSchema(env.DB); return json({ chats: (await env.DB.prepare('SELECT * FROM chats ORDER BY id DESC LIMIT ?').bind(limit).all()).results }); }
      catch { return json({ error: 'chat log unavailable' }, 503); }
    }
    if (url.pathname === '/api/orders' || url.pathname.startsWith('/api/screen/') || url.pathname.startsWith('/api/staff/') || url.pathname.startsWith('/api/admin/screens') || url.pathname.startsWith('/api/admin/staff')) return workshop(req, env, ctx, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },
};
