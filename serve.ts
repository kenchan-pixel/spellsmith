/**
 * Local static HTTP server for SPELLSMITH (Node 22, standard library only).
 * Serves game/ cleanly on http://127.0.0.1:4173 without build tools or network calls.
 */

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

function parsePort(argv: string[]): number {
  const idx = argv.indexOf('--port');
  if (idx === -1) return 4173;
  const parsed = Number(argv[idx + 1]);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : 4173;
}

const port = parsePort(process.argv.slice(2));

const server = createServer((req, res) => {
  const requestUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
  let pathname: string;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  if (pathname.endsWith('/')) pathname += 'index.html';
  const resolvedPath = resolve(join(GAME_ROOT, normalize(pathname)));

  if (resolvedPath !== GAME_ROOT && !resolvedPath.startsWith(GAME_ROOT + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  let fileSize: number;
  try {
    const stats = statSync(resolvedPath);
    if (!stats.isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    fileSize = stats.size;
  } catch {
    res.writeHead(404).end('Not found');
    return;
  }

  const contentType = MIME_TYPES[extname(resolvedPath).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {
    'content-type': contentType,
    'content-length': String(fileSize),
    'cache-control': 'no-store',
  });
  createReadStream(resolvedPath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`SPELLSMITH serving game/ at http://127.0.0.1:${port}`);
});
