import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const root = fileURLToPath(new URL(args.includes('--dist') ? '../dist/' : '../', import.meta.url));
const portal = process.env.CARDS_PORTAL || fileURLToPath(new URL('../../kplgame/dist/', import.meta.url));
const port = Number(args.find(arg => arg.startsWith('--port='))?.split('=')[1] ?? 4179);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };
const sourceRoutes = /^(?:level\.html|original\.html|level\/|avatar-library\/sprites\/|review\/|index\.html|style\.css|(?:src|data|assets|licenses)\/)/;

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/cards') { response.writeHead(308, { Location: '/cards/' }).end(); return; }
    const game = url.pathname.startsWith('/cards/');
    const base = resolve(game ? root : portal);
    const route = decodeURIComponent(game ? url.pathname.slice('/cards/'.length) : url.pathname.slice(1));
    const relative = route.endsWith('/') || !route ? route + 'index.html' : route;
    const target = resolve(base, relative);
    if (!target.startsWith(base + sep) || (game && !sourceRoutes.test(relative)) || !(await stat(target)).isFile()) throw new Error('Not found');
    response.writeHead(200, { 'Content-Type': mime[extname(target)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(target).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/cards/`));
