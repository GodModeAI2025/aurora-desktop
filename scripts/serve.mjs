// Loopback only. Either start the development shell, or an unpacked, private edition.
import http from 'node:http';
import fs from 'node:fs/promises';
import { resolve, dirname, extname, sep, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
const here = fileURLToPath(import.meta.url);
const local = here.endsWith(sep + 'start.mjs');
const root = await fs.realpath(resolve(dirname(here), local ? '.' : '..'));
const port = Number(process.env.PORT || (local ? 4179 : 4178));
if (!Number.isInteger(port) || port > 65535 || port < 1024)
  throw Error('PORT muss zwischen 1024 und 65535 liegen.');
const host = '127.0.0.1:' + port;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon',
};
const served = local
  ? new Set(JSON.parse(await fs.readFile(resolve(root, 'dateien.json'), 'utf8')))
  : new Set(['index.html', 'sw.js', 'manifest.webmanifest', 'assets/icon-192.png', 'assets/icon-512.png']);
const server = http.createServer(async (req, res) => {
  function reject(code) {
    res.writeHead(code, { 'Content-Type': 'text/plain' });
    res.end('Kein Zugriff.');
  }
  if (req.headers.host !== host || !['GET', 'HEAD'].includes(req.method)) return reject(403);
  if (
    ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']) &&
    req.headers['sec-fetch-dest'] !== 'document'
  )
    return reject(403);
  try {
    let f = decodeURIComponent(req.url.split('?')[0]).slice(1);
    if (!f || f.endsWith('/')) f += 'index.html';
    if (!served.has(f)) return reject(404);
    const real = await fs.realpath(resolve(root, f));
    if (relative(root, real) !== f) return reject(403);
    const bytes = await fs.readFile(real);
    res.writeHead(200, {
      'Content-Type': types[extname(f)] || 'application/octet-stream',
      'Content-Length': bytes.length,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'self'",
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    reject(404);
  }
});
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE' ? 'Adresse schon belegt. Prüfe, ob Aurora bereits läuft.' : e.message,
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  const url = 'http://' + host + '/';
  console.log('Aurora Desktop läuft auf ' + url + ' · Beenden mit Ctrl+C');
  if (process.platform === 'darwin' && process.argv.includes('--open')) {
    execFile('/usr/bin/open', [url], (err) => {
      if (err) console.log('Öffne ' + url + ' in deinem Browser.');
    });
  }
});
