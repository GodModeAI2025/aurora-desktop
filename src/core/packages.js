import { base64, uid, plain, fail } from './base.js';
import { relativePath } from './archive.js';
import { leaf, join, DATA, pathAt } from './volume.js';

export const packageLimit = 20 * 1024 * 1024;
const types = {
  mjs: 'text/javascript',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff: 'font/woff',
  woff2: 'font/woff2',
};
export function appRecord(meta, html, id = 'user-' + uid()) {
  if (typeof html !== 'string' || !html.trim() || html.length > packageLimit)
    fail('Die App benötigt eine HTML-Datei bis 20 MB.');
  if (!/^user-[a-zA-Z0-9-]{8,70}$/.test(id)) fail('Ungültige App-Kennung.');
  const title = /<title[^>]*>([^<]{1,90})<\/title>/i.exec(html)?.[1];
  return {
    id,
    stamp: uid(),
    name: plain(meta?.name, 56) || plain(title, 56) || 'Meine App',
    description: plain(meta?.description, 240),
    html,
    installedAt: Date.now(),
  };
}
export async function makePackage(entries, info = {}) {
  const files = new Map();
  let total = 0;
  for (const entry of entries) {
    if (entry.data === null) continue;
    const name = relativePath(entry.name);
    if (files.has(name)) fail('Doppelte Datei im Paket.');
    total +=
      entry.data instanceof Blob
        ? entry.data.size
        : typeof entry.data === 'string'
          ? new Blob([entry.data]).size
          : Infinity;
    if (total > packageLimit || files.size >= 500)
      fail('Das App-Paket ist zu groß. Möglich sind 500 Dateien und 20 MB.');
    files.set(name, entry);
  }
  const names = [...files.keys()],
    manifest = names.find((n) => leaf(n) === 'bos-app.json');
  let meta = {};
  if (manifest) {
    try {
      meta = JSON.parse(files.get(manifest).data);
    } catch {
      fail('Die bos-app.json ist ungültig.');
    }
    if (!meta || typeof meta !== 'object') fail('App-Informationen fehlen.');
  }
  const prefix = manifest ? manifest.slice(0, manifest.lastIndexOf('/') + 1) : '';
  const page = info.entry || meta.entry;
  const entry = page
    ? prefix + relativePath(page.replace(/^\.\//, ''))
    : manifest
      ? prefix + 'index.html'
      : names.find((n) => /^(?:[^/]+\/)?index\.html?$/i.test(n)) || names.find((n) => /\.html?$/i.test(n));
  const html = files.get(entry)?.data;
  if (typeof html !== 'string' || !html.trim() || !/\.html?$/i.test(entry))
    fail('Eine lesbare UTF-8-Startseite (index.html) fehlt.');
  if (files.size === 1) return appRecord(info, html);
  // Only link package resources. Never fetch assets named in untrusted HTML during import.
  const urls = new Map(),
    dir = entry.slice(0, entry.lastIndexOf('/') + 1);
  for (const [name, file] of files) {
    if (name === entry || name === manifest) continue;
    const data =
      file.data instanceof Blob
        ? new Uint8Array(await file.data.arrayBuffer())
        : new TextEncoder().encode(file.data);
    const kind = types[name.split('.').pop().toLowerCase()] || file.mime || 'application/octet-stream';
    urls.set(
      name,
      'data:' +
        (/^[\w+.-]+\/[\w+.-]+$/.test(kind) ? kind : 'application/octet-stream') +
        ';base64,' +
        base64(data),
    );
  }
  let length = html.length;
  const joined = html.replace(
    /(\b(?:src|href|poster)\s*=\s*)(["'])([^"']{1,1024})\2/gi,
    (raw, attr, q, src) => {
      if (!src || /^(?:[a-z]+:|\/\/|#)/i.test(src)) return raw;
      let path;
      try {
        path = pathAt('/' + dir, decodeURIComponent(src.split(/[?#]/)[0])).slice(1);
      } catch {
        return raw;
      }
      const url = urls.get(path);
      if (!url) return raw;
      if ((length += url.length) > packageLimit) fail('Die eingebetteten Dateien sind zu groß.');
      return attr + q + url + q;
    },
  );
  return appRecord({ ...meta, ...info }, joined);
}
export function packagePath(id, raw) {
  if (
    !/^[a-zA-Z0-9_-]{1,80}$/.test(id) ||
    typeof raw !== 'string' ||
    !raw ||
    raw.length > 1500 ||
    raw.split('/').includes('..')
  )
    fail('Ungültiger App-Pfad.');
  const base = ['/home/user', '/apps/' + id, '/var/www'].find((p) => raw === p || raw.startsWith(p + '/'));
  if (!base) fail('Verwende einen Pfad im eigenen App-Bereich.');
  const rel = pathAt('/', raw.slice(base.length));
  const root = join(DATA, id);
  const scope = base === '/home/user' ? root : join(root, base === '/var/www' ? 'Web' : 'Paket');
  return { root, scope, path: scope + (rel === '/' ? '' : rel), publicPath: base + (rel === '/' ? '' : rel) };
}
