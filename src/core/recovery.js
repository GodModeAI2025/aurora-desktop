import { uid, fail } from './base.js';
import {
  parent,
  leaf,
  join,
  validate,
  unique,
  HOME,
  TRASH,
  DATA,
  fixed,
  makeFile,
  mkdirs,
  unpackRecord,
  backupLimits,
} from './volume.js';
import { appRecord, makePackage } from './packages.js';

function array(list, max) {
  if (!Array.isArray(list) || list.length > max) fail('Inhalt oder Größe der Sicherung nicht unterstützt.');
  return list;
}
export async function inspectBackup(data) {
  const files = new Map(),
    apps = new Map();
  let prefs,
    skipped = 0;
  if (data?.version !== 1) fail('Eine Sicherung in Version 1 wird benötigt.');
  function add(file) {
    if (files.has(file.path)) fail('Doppelte Datei in der Sicherung.');
    files.set(file.path, file);
  }
  if (data.format === 'aurora-desktop') {
    for (const f of array(data.files, backupLimits.files)) {
      const item = unpackRecord(f);
      if (fixed.includes(item.path) && item.type !== 'dir') fail('Ungültiger Systemordner.');
      add(item);
    }
    for (const pkg of array(data.apps || [], backupLimits.apps)) {
      if (apps.has(pkg.id)) fail('Doppelte App in der Sicherung.');
      const a = appRecord(pkg, pkg.html, pkg.id);
      apps.set(a.id, a);
    }
    if (data.prefs && typeof data.prefs === 'object' && !Array.isArray(data.prefs)) prefs = data.prefs;
  } else if (['browseros-blueprint', 'browseros-snapshot'].includes(data.format)) {
    const blueprint = data.format === 'browseros-blueprint',
      source = blueprint ? data.snapshot || data : data;
    const pkgs = new Map();
    for (const f of array(source.fs || [], backupLimits.files)) {
      const path = validate(f.path);
      if (!['dir', 'file'].includes(f.type) || (f.type === 'file' && typeof f.content !== 'string')) {
        skipped++;
        continue;
      }
      const contents = f.type === 'dir' ? null : f.content;
      if (/^\/home\/user\/|^\/var\/www\//.test(path)) {
        const relative = path.replace(/^\/home\/user/, '').replace(/^\/var\/www/, '/Web');
        add(makeFile(HOME + '/BrowserOS' + relative, contents, 'text/plain'));
      } else if (/^\/apps\/[^/]+\//.test(path) && f.type === 'file') {
        const [, , key, ...pieces] = path.split('/');
        if (!pkgs.has(key)) pkgs.set(key, []);
        pkgs.get(key).push({ name: pieces.join('/'), data: f.content });
      } else if (f.type === 'file') skipped++;
    }
    for (const entries of pkgs.values()) {
      try {
        const a = await makePackage(entries);
        apps.set(a.id, a);
      } catch {
        skipped++;
      }
    }
    for (const meta of blueprint ? array(data.apps || [], backupLimits.apps) : []) {
      let a;
      if (typeof meta?.html === 'string') a = appRecord(meta, meta.html);
      else if (meta?.files && typeof meta.files === 'object')
        a = await makePackage(
          Object.entries(meta.files).map(([name, data]) => ({ name, data })),
          meta,
        );
      else {
        skipped++;
        continue;
      }
      apps.set(a.id, a);
    }
    if (!files.size && !apps.size)
      fail(
        'Keine lokalen Dokumente oder HTML-Apps enthalten. Externe Kataloge und Systemdaten werden ausgelassen.',
      );
  } else fail('Die Datei ist keine unterstützte Sicherung.');
  for (const f of files.values()) {
    const ancestor = files.get(parent(f.path));
    if (ancestor && ancestor.type !== 'dir') fail('Fehler in der Verzeichnisstruktur.');
  }
  if (apps.size > backupLimits.apps) fail('Zu viele Programme.');
  return { files, apps, prefs, skipped };
}
// Merge inside one volume transaction. Existing files are never overwritten.
// Imported programs always get a new ID, even when their old ID is currently unused.
export function applyBackup(plan, takeApps, files, apps) {
  const paths = new Map([['/', '/']]),
    ids = new Map();
  for (const path of fixed) if (path !== TRASH) paths.set(path, path);
  if (takeApps)
    for (const [id, pkg] of plan.apps) {
      const newId = 'user-' + uid();
      ids.set(id, newId);
      apps.set(newId, { ...pkg, id: newId, stamp: uid() });
      const dest = join(DATA, newId);
      paths.set(join(DATA, id), dest);
      mkdirs(files, dest);
    }
  function target(path) {
    if (paths.has(path)) return paths.get(path);
    const dir = path === TRASH ? HOME : target(parent(path));
    mkdirs(files, dir);
    const name = path === TRASH ? 'Gesicherter Papierkorb' : leaf(path);
    const dest = unique(files, dir, name);
    paths.set(path, dest);
    return dest;
  }
  let added = 0;
  const ordered = [...plan.files.values()].sort((a, b) => a.path.length - b.path.length);
  for (const f of ordered) {
    if (fixed.includes(f.path)) continue;
    const path = target(f.path);
    if (files.has(path) && f.type === 'dir') continue;
    if (files.has(path)) fail('Namenskonflikt. Der Import wurde abgebrochen.');
    files.set(path, { ...f, path, rev: uid(), oldPath: null });
    added++;
  }
  const prefs = plan.prefs ? structuredClone(plan.prefs) : null;
  if (prefs) {
    for (const k of ['quick', 'history', 'pins'])
      if (Array.isArray(prefs[k])) prefs[k] = prefs[k].map((id) => ids.get(id) || id);
    if (Array.isArray(prefs.groups))
      for (const group of prefs.groups)
        if (Array.isArray(group?.apps)) group.apps = group.apps.map((id) => ids.get(id) || id);
    if (prefs.wall === 'custom') prefs.wall = 'lake';
  }
  return { added, installed: ids.size, prefs, paths };
}
