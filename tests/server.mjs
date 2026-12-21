// Compare every served file to the build, including the private edition's allowlist.
// The test addresses only a temporary loopback server and contains no individual app paths.
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { local, root, save, server } from './utils.mjs';

if (process.env.TARGET || process.env.FILE)
  throw Error('Der Servertest läuft nur gegen die lokale Testinstanz.');
const dir = resolve(local || root);
const entries = local
  ? JSON.parse(await fs.readFile(resolve(dir, 'dateien.json'), 'utf8'))
  : ['index.html', 'manifest.webmanifest', 'sw.js', 'assets/icon-192.png', 'assets/icon-512.png'];
const runtime = await server();
const report = [];
const hash = (x) => createHash('sha256').update(x).digest('hex');
try {
  assert(entries.length === new Set(entries).size);
  for (const entry of entries) {
    const target = new URL(entry.split('/').map(encodeURIComponent).join('/'), runtime.url);
    const res = await fetch(target);
    assert.equal(res.status, 200, entry);
    const real = await fs.readFile(resolve(dir, entry));
    const actual = Buffer.from(await res.arrayBuffer());
    assert(actual.length && actual.equals(real), entry);
    assert.equal(res.headers.get('content-security-policy'), "frame-ancestors 'self'");
    report.push({ entry, sha256: hash(actual), size: actual.length, type: res.headers.get('content-type') });
  }
  assert.equal((await fetch(runtime.url + 'index.html', { method: 'HEAD' })).status, 200);
  assert.equal((await fetch(runtime.url + 'index.html', { method: 'POST' })).status, 403);
  for (const key of ['dateien.json', 'start.mjs', 'Start.command', 'README.md', 'SHA256SUMS'])
    assert.equal((await fetch(runtime.url + key)).status, 404);
  const localRequest = (headers) =>
    new Promise((resolve, reject) => {
      const req = http.get(runtime.url, { headers }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.once('error', reject);
    });
  assert.equal(await localRequest({ host: 'example.test' }), 403);
  assert.equal(await localRequest({ 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'iframe' }), 403);
  await save('auslieferung.json', report);
  console.log(
    entries.length,
    'Dateien bytegleich. Startadresse, erlaubte Methoden, Dateiliste, Host und fremde Einbettung geprüft.',
  );
} finally {
  runtime.stop();
}
