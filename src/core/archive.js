import { zipSync, unzipSync, strToU8 } from 'fflate';
import { fail } from './base.js';
import { checkName, ext, join, makeFile, unique, mkdirs, leaf, isUnder, textFile } from './volume.js';

export const types = {
  pdf: 'application/pdf',
  png: 'image/png',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  zip: 'application/zip',
  json: 'application/json',
  md: 'text/markdown',
  txt: 'text/plain',
  csv: 'text/csv',
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
};
export const asText = (n) =>
  /^(?:text\/|application\/(?:json|javascript))/.test(types[ext(n)] || '') ||
  [
    'mjs',
    'bas',
    'sh',
    'xml',
    'log',
    'svg',
    'markdown',
    'ini',
    'jsx',
    'ts',
    'yaml',
    'yml',
    'ics',
    'vcf',
    'rs',
    'toml',
    'py',
  ].includes(ext(n));
export async function readData(file) {
  if (file.size > 96 * 1024 * 1024) fail('Einzelne Dateien dürfen bis zu 96 MB groß sein.');
  const mime = file.type || types[ext(file.name)] || 'application/octet-stream';
  if ((asText(file.name) || mime.startsWith('text/')) && file.size <= 8 * 1024 * 1024) {
    try {
      const data = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        await file.arrayBuffer(),
      );
      return { data, mime };
    } catch {
      /* Keep the original bytes instead of writing replacement characters. */
    }
  }
  return { data: file.slice(0, file.size, mime), mime };
}

export function relativePath(raw) {
  if (typeof raw !== 'string' || raw.startsWith('/') || /^[A-Za-z]:|\\/.test(raw) || raw.length > 1400)
    fail('Unzulässiger Pfad im Paket.');
  const pieces = raw.split('/');
  if (
    pieces.length > 48 ||
    pieces.some((n) => ['.', '..', '__proto__', 'prototype', 'constructor', ''].includes(n.trim()))
  )
    fail('Prüfe die Ordnerstruktur im Paket.');
  return pieces.map(checkName).join('/');
}
export function unpack(bytes) {
  if (bytes.length > 48 * 1024 * 1024) fail('Wähle ein ZIP unter 48 MB.');
  let count = 0,
    total = 0;
  const seen = new Set(),
    entries = [];
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        ++count > 1500 ||
        (total += f.originalSize) > 100 * 1024 * 1024 ||
        f.originalSize > 96 * 1024 * 1024
      )
        fail('Das Archiv ist zu groß.');
      if (f.name.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(f.name)) return false;
      const directory = f.name.endsWith('/');
      const name = relativePath(directory ? f.name.slice(0, -1) : f.name);
      if (seen.has(name)) fail('Das Paket enthält doppelte Namen.');
      seen.add(name);
      entries.push({ name, original: f.name, directory, size: f.originalSize });
      return !directory;
    },
  });
  return entries.map((item) => {
    if (item.directory) return { name: item.name, data: null, mime: '' };
    const bytes = files[item.original];
    if (!bytes || bytes.length !== item.size) fail('Das ZIP ist beschädigt.');
    const mime = types[ext(item.name)] || 'application/octet-stream';
    let data = new Blob([bytes], { type: mime });
    if (asText(item.name) && bytes.length < 8 * 1024 * 1024)
      try {
        data = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {}
    return { name: item.name, data, mime };
  });
}
export async function pack(fs, dir) {
  const files = Object.create(null);
  for (const f of fs.files.values()) {
    if (!isUnder(f.path, dir) || f.path === '/') continue;
    const key = relativePath(dir === '/' ? f.path.slice(1) : f.path.slice(dir.length - leaf(dir).length));
    if (f.type === 'dir') files[key + '/'] = new Uint8Array();
    else files[key] = textFile(f) ? strToU8(f.data) : new Uint8Array(await f.data.arrayBuffer());
  }
  return zipSync(files, { level: 3 });
}
export function addEntries(map, dir, entries) {
  const roots = new Map();
  for (const f of entries) {
    const bits = relativePath(f.name).split('/'),
      root = bits.shift();
    if (!roots.has(root)) roots.set(root, unique(map, dir, root));
    const path = bits.reduce((parent, part) => join(parent, part), roots.get(root));
    if (f.data === null) mkdirs(map, path);
    else {
      mkdirs(map, path.slice(0, path.lastIndexOf('/')) || '/');
      if (map.has(path)) fail('Eine Datei kommt doppelt im Paket vor.');
      map.set(path, makeFile(path, f.data, f.mime));
    }
  }
  return [...roots.values()];
}
