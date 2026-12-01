// Tiny static server for dist/ (clean URLs like the production host). Usage: node scripts/serve.ts [port] [dir]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';

const port = Number(process.argv[2] || process.env.PORT || 4173), dir = process.argv[3] || 'dist';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const exists = async (p: string) => { try { return (await stat(p)).isFile(); } catch { return false; } };
createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  // The static preview has no Worker bindings; these optional public features have empty state.
  if (url.pathname === '/api/designs' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end('{"designs":[]}');
  }
  if (url.pathname === '/api/analytics/visit' && req.method === 'POST') {
    res.writeHead(204);
    return res.end();
  }
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(dir, p);
  if (p.endsWith('/') || p.endsWith('\\')) file = join(file, 'index.html');
  else if (!extname(p) && await exists(join(file, 'index.html'))) { res.writeHead(301, { location: `${url.pathname}/${url.search}` }); return res.end(); }
  if (!await exists(file)) {
    const lang = p.split(/[/\\]/)[1];
    file = await exists(join(dir, lang || '', '404.html')) ? join(dir, lang, '404.html') : join(dir, '404.html');
    res.statusCode = 404;
  }
  res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  res.end(await readFile(file));
}).listen(port, () => console.log(`serving ${dir} on http://localhost:${port}`));
