import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ics': 'text/calendar; charset=utf-8' };

function publicRoutes() {
  const generated = JSON.parse(readFileSync(resolve(root, 'generated-files.json'), 'utf8'));
  const catalogue = JSON.parse(readFileSync(resolve(root, 'data/events.json'), 'utf8'));
  const files = new Set(['events.css', 'tokens.css', 'assets/events.js', 'assets/logo-black.png', 'assets/logo-white.png']);
  for (const path of generated) if (/^(index\.html|sitemap\.xml|robots\.txt|events\/[a-z0-9-]+\/(index\.html|event\.ics))$/.test(path)) files.add(path);
  for (const event of catalogue.events) if (/^[a-z0-9-]+$/.test(event.artwork || '')) for (const extension of ['png', 'svg']) files.add(`assets/${event.artwork}.${extension}`);
  const routes = new Map();
  for (const path of files) {
    routes.set('/' + path, [path, types[extname(path)]]);
    if (path.endsWith('index.html')) routes.set('/' + path.slice(0, -10), [path, types['.html']]);
  }
  // Exact official snapshots only; fixtures are excluded from the published site.
  const fixtureRoot = 'tests/fixtures/academy-shell/';
  const manifest = JSON.parse(readFileSync(resolve(root, fixtureRoot, 'manifest.json'), 'utf8'));
  for (const file of manifest.assets) {
    if (!/^(assets|images)\/[a-zA-Z0-9_.-]+$/.test(file.path)) throw new Error('Invalid shell fixture path');
    const route = '/' + file.path;
    if (!routes.has(route)) routes.set(route, [fixtureRoot + file.path, types[extname(file.path)]]);
  }
  return routes;
}

// Local verification only: explicit public routes and immutable shared-shell fixtures.
// GitHub Pages remains the deployment mechanism and its settings are unchanged.
export function createPreviewServer() {
  const routes = publicRoutes();
  return createServer(async (request, response) => {
    const send = (status, body, type = 'text/plain; charset=utf-8') => {
      response.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(status === 405 ? { Allow: 'GET, HEAD' } : {}),
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    if (!['GET', 'HEAD'].includes(request.method)) return send(405, 'Method not allowed');
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const route = routes.get(pathname);
      if (!route) return send(404, 'Not found');
      send(200, await readFile(resolve(root, route[0])), route[1]);
    } catch {
      send(404, 'Not found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4199);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid preview port');
  createPreviewServer().listen(port, '127.0.0.1', function () {
    console.log(`Events preview: http://127.0.0.1:${this.address().port}`);
  });
}

