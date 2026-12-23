import { uid, collate, fail, base64, unbase64 } from './base.js';

export const TRASH = '/Papierkorb',
  HOME = '/Dokumente',
  DATA = '/App-Daten',
  DESK = '/Schreibtisch';
export const fixed = ['/', HOME, DESK, '/Projekte', '/Downloads', DATA, TRASH];
export const backupLimits = Object.freeze({ files: 25000, apps: 120, bytes: 300 * 1024 * 1024 });
export function checkBackupSize(bytes) {
  if (bytes > backupLimits.bytes)
    fail(
      'Eine Sicherung darf bis zu 300 MB groß sein. Sichere große Dateien einzeln oder als Ordner im ZIP-Format.',
    );
}
export const leaf = (path) => path.split('/').pop() || 'Aurora';
export const parent = (path) => path.slice(0, path.lastIndexOf('/')) || '/';
export const isUnder = (file, dir) => dir === '/' || file === dir || file.startsWith(dir + '/');
export const textFile = (f) => f?.type === 'file' && typeof f.data === 'string';
export const ext = (path) => /\.([\w+-]+)$/.exec(path)?.[1]?.toLowerCase() || '';
// Records never change in place, so a size once measured stays right.
const sizes = new WeakMap();
export function size(f) {
  if (typeof f?.data !== 'string') return f?.data?.size || 0;
  if (!sizes.has(f)) sizes.set(f, new Blob([f.data]).size);
  return sizes.get(f);
}
export function checkName(input) {
  const name = String(input ?? '')
    .trim()
    .normalize('NFC');
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    name.length > 192 ||
    /[\0-\x1f/\\\u202a-\u202e\u2066-\u2069]/.test(name)
  )
    fail('Wähle einen Namen ohne Schrägstrich mit höchstens 192 Zeichen.');
  return name;
}
export function join(dir, name) {
  return (dir === '/' ? '' : dir) + '/' + checkName(name);
}
export function validate(path) {
  if (
    typeof path !== 'string' ||
    path.length > 2048 ||
    !path.startsWith('/') ||
    (path !== '/' &&
      path
        .split('/')
        .slice(1)
        .some((n) => checkName(n) !== n))
  )
    fail('Ungültiger Dateipfad.');
  return path;
}
export function pathAt(cwd, raw = '') {
  const path = String(raw)
    .replace(/^~(?=\/|$)/, '/')
    .replace(/^\/home\/user(?=\/|$)/, '/')
    .replace(/^\/home\/user$/, '/');
  const out = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  for (const item of path.split('/')) {
    if (item === '..') out.pop();
    else if (item && item !== '.') out.push(checkName(item));
  }
  return validate('/' + out.join('/'));
}
export function unique(map, dir, raw) {
  const name = checkName(raw),
    pos = name.lastIndexOf('.');
  const prefix = pos < 1 ? name : name.slice(0, pos),
    suffix = pos < 1 ? '' : name.slice(pos);
  let p = join(dir, name);
  for (let n = 2; map.has(p); n++) p = join(dir, prefix.slice(0, 177 - suffix.length) + ' ' + n + suffix);
  return p;
}
export function makeFile(path, data = null, mime = '') {
  return {
    path: validate(path),
    type: data === null ? 'dir' : 'file',
    data,
    mime,
    rev: uid(),
    time: Date.now(),
    history: [],
  };
}
export function ensureParent(map, path) {
  if (map.get(parent(path))?.type !== 'dir') fail('Der Zielordner fehlt.');
}
export function mkdirs(map, path) {
  for (const piece of parents(path)) {
    if (!map.has(piece)) map.set(piece, makeFile(piece));
    if (map.get(piece)?.type !== 'dir') fail('Hier liegt bereits eine Datei.');
  }
}
function parents(path) {
  const out = [];
  while (path !== '/') {
    out.unshift(path);
    path = parent(path);
  }
  return out;
}
export function moved(map, path, target, copy = false, changes = {}) {
  validate(path);
  validate(target);
  if (!map.has(path)) fail('Die Datei wurde verschoben oder gelöscht.');
  if (fixed.includes(path) && !copy) fail('Dieser Systemordner bleibt an seinem Ort.');
  if (map.has(target)) fail('Der Name ist schon vergeben.');
  if (isUnder(target, path)) fail('Ein Ordner kann sich nicht selbst enthalten.');
  ensureParent(map, target);
  for (const [name, item] of [...map])
    if (isUnder(name, path)) {
      const dest = validate(target + name.slice(path.length));
      const record = {
        ...item,
        path: dest,
        rev: uid(),
        ...(copy ? { history: [] } : {}),
        ...(path === name ? changes : {}),
      };
      if (!copy) map.delete(name);
      map.set(dest, record);
    }
  return target;
}
function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('Aurora.Desktop.1', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('files', { keyPath: 'path' });
      db.createObjectStore('apps', { keyPath: 'id' });
      db.createObjectStore('meta');
    };
    req.onblocked = () => reject(Error('Schließe ältere Aurora-Fenster und lade die Seite neu.'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Mutators are synchronous. A read/write transaction checks the persisted revision
// before applying deltas. Competing tabs reload first, editors also compare file revisions.
export class Volume extends EventTarget {
  files = new Map();
  apps = new Map();
  version = 0;
  tail = Promise.resolve();
  busy = 0;
  async start(welcome) {
    try {
      this.db = await database();
      this.db.onversionchange = () => this.db.close();
      await this.read();
    } catch (error) {
      this.failure = error;
      this.db?.close();
      this.db = null;
    }
    if (!this.files.size) {
      const seed = (map) => {
        if (map.size) return;
        for (const path of fixed) map.set(path, makeFile(path));
        const path = join(HOME, 'Willkommen.md');
        map.set(path, makeFile(path, welcome, 'text/markdown'));
      };
      try {
        await this.change(seed);
      } catch (error) {
        this.failure = error;
        this.db?.close();
        this.db = null;
        seed(this.files);
      }
    }
    if (this.db) {
      try {
        this.channel = new BroadcastChannel('aurora.desktop.fs.1');
        this.channel.onmessage = () => this.refresh();
      } catch {}
      window.addEventListener('focus', () => this.refresh());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.refresh();
      });
      // Some file origins share storage without delivering broadcast messages.
      setInterval(() => {
        if (!document.hidden) this.refresh();
      }, 2500);
    }
    return this;
  }
  async read() {
    const tx = this.db.transaction(['files', 'apps', 'meta'], 'readonly');
    const [files, apps, version] = await Promise.all([
      request(tx.objectStore('files').getAll()),
      request(tx.objectStore('apps').getAll()),
      request(tx.objectStore('meta').get('version')),
    ]);
    this.files = new Map(
      files.map((f) => {
        if (f.data instanceof ArrayBuffer)
          f.data = new Blob([f.data], { type: f.mime || 'application/octet-stream' });
        return [f.path, f];
      }),
    );
    this.apps = new Map(apps.map((a) => [a.id, a]));
    this.version = version || 0;
  }
  // Small settings beside the files. Without a value it reads, null deletes.
  async meta(key, value) {
    if (!this.db) return null;
    const tx = this.db.transaction('meta', value === undefined ? 'readonly' : 'readwrite'),
      store = tx.objectStore('meta');
    if (value === undefined) return request(store.get(key));
    if (value === null) store.delete(key);
    else store.put(value, key);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || Error('Speichern abgebrochen.'));
    });
  }
  queue(work) {
    this.busy++;
    const next = this.tail.then(work).finally(() => {
      this.busy--;
    });
    this.tail = next.catch(() => {});
    return next;
  }
  async syncFromDisk() {
    if (!this.db) return;
    const ver = await request(this.db.transaction('meta').objectStore('meta').get('version'));
    if (ver !== this.version) {
      await this.read();
      this.notify(true);
    }
  }
  refresh() {
    if (!this.db || this.busy) return;
    return this.queue(() => this.syncFromDisk()).catch(() => {});
  }
  // Windows that show something renamed or moved in this tab follow it to its new place.
  notify(external, moved = null) {
    this.dispatchEvent(new CustomEvent('change', { detail: { external, moved } }));
    if (!external) this.channel?.postMessage(this.version);
  }
  change(fn, from = '') {
    return this.queue(async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        const files = new Map(this.files),
          apps = new Map(this.apps);
        const result = fn(files, apps);
        if (this.db) {
          const saved = await this.commit(files, apps);
          if (!saved) {
            await this.read();
            this.notify(true);
            continue;
          }
        }
        this.files = files;
        this.apps = apps;
        this.version++;
        this.notify(false, from && { from, to: result });
        return result;
      }
      fail('Es gibt gleichzeitige Änderungen. Versuche es erneut.');
    });
  }
  async commit(files, apps) {
    // File-backed Blobs cannot always be cloned into WebKit's object store.
    // Get the bytes before opening the transaction so it stays atomic, including the revision check.
    const bytes = new Map();
    for (const [path, f] of files)
      if (f !== this.files.get(path) && f.data instanceof Blob) {
        bytes.set(f, { ...f, data: await f.data.arrayBuffer() });
      }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['files', 'apps', 'meta'], 'readwrite');
      const rev = tx.objectStore('meta').get('version');
      let saved = false,
        error = null;
      rev.onsuccess = () => {
        if ((rev.result || 0) !== this.version) return;
        try {
          for (const [store, from, to] of [
            ['files', this.files, files],
            ['apps', this.apps, apps],
          ]) {
            const table = tx.objectStore(store);
            for (const k of from.keys()) if (!to.has(k)) table.delete(k);
            for (const [k, item] of to) if (item !== from.get(k)) table.put(bytes.get(item) ?? item);
          }
          tx.objectStore('meta').put(this.version + 1, 'version');
          saved = true;
        } catch (e) {
          error = e;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(saved);
      tx.onabort = () => reject(error || tx.error || Error('Speichern abgebrochen.'));
    });
  }
  get(path) {
    return this.files.get(path);
  }
  list(dir) {
    return [...this.files.values()]
      .filter((f) => f.path !== '/' && parent(f.path) === dir)
      .sort((a, b) => (a.type === b.type ? collate(a.path, b.path) : a.type === 'dir' ? -1 : 1));
  }
  create(dir, name, data = null, mime = '', auto = false) {
    return this.change((map) => {
      const path = auto ? unique(map, dir, name) : join(dir, name);
      if (isUnder(path, TRASH)) fail('Lege die Datei in einem aktiven Ordner an.');
      if (map.has(path)) fail('Der Name ist schon vergeben.');
      ensureParent(map, path);
      map.set(path, makeFile(path, data, mime));
      return path;
    });
  }
  write(path, data, expected, extra = {}) {
    return this.change((map) => {
      const old = map.get(path);
      if (!old || old.rev !== expected)
        throw Object.assign(Error('Die Datei wurde an anderer Stelle geändert.'), { conflict: true });
      if (old.type === 'dir' || isUnder(path, TRASH)) fail('Hier kann keine Datei geändert werden.');
      const history = old.history?.slice() || [];
      if (textFile(old) && data !== old.data && old.data.length < 1500000) {
        if (!history.length || extra.checkpoint || Date.now() - history[0].saved > 25000)
          history.unshift({ time: old.time, data: old.data, saved: Date.now() });
      }
      const next = { ...old, data, history: history.slice(0, 18), time: Date.now(), rev: uid() };
      if (Number.isInteger(extra.goal)) next.goal = extra.goal;
      map.set(path, next);
      return next.rev;
    });
  }
  move(path, target, copy = false) {
    return this.change(
      (map) => {
        if (isUnder(path, TRASH) || isUnder(target, TRASH)) fail('Nutze die Papierkorb-Aktionen.');
        return moved(map, path, target, copy);
      },
      copy ? '' : path,
    );
  }
  trash(path) {
    return this.change((map) => {
      if (isUnder(path, TRASH)) fail('Bereits im Papierkorb.');
      return moved(map, path, unique(map, TRASH, leaf(path)), false, { oldPath: path, deleted: Date.now() });
    });
  }
  restore(path) {
    return this.change((map) => {
      const old = map.get(path)?.oldPath;
      if (!old || parent(path) !== TRASH) fail('Stelle den übergeordneten Ordner wieder her.');
      return moved(
        map,
        path,
        unique(map, map.get(parent(old))?.type === 'dir' ? parent(old) : HOME, leaf(old)),
        false,
        { oldPath: null, deleted: null },
      );
    });
  }
  purge(path, expected) {
    return this.change((map) => {
      if (!isUnder(path, TRASH) || map.get(path)?.rev !== expected) fail('Die Auswahl hat sich geändert.');
      for (const key of map.keys()) if (key !== TRASH && isUnder(key, path)) map.delete(key);
    });
  }
  async snapshot(prefs, includeApps = false) {
    // Export is a read barrier even if a background tab missed the last broadcast.
    // Keep references to this revision and release the queue before encoding large files.
    const { records, apps } = await this.queue(async () => {
      await this.syncFromDisk();
      const records = [...this.files.values()].filter((f) => f.path !== '/');
      const apps = includeApps ? [...this.apps.values()] : [];
      if (records.length > backupLimits.files)
        fail('Mehr als 25.000 Einträge. Sichere Ordner einzeln im ZIP-Format.');
      if (apps.length > backupLimits.apps) fail('Mehr als 120 installierte Apps. Sichere die Apps einzeln.');
      let minimum = 0;
      for (const f of records) {
        minimum += f.data instanceof Blob ? 4 * Math.ceil(f.data.size / 3) : f.data?.length || 0;
        for (const h of f.history || []) minimum += h.data.length;
      }
      for (const app of apps) minimum += app.html.length;
      checkBackupSize(minimum);
      return { records, apps };
    });
    const files = await Promise.all(
      records.map(async (f) => {
        if (!(f.data instanceof Blob)) return f;
        return { ...f, data: base64(new Uint8Array(await f.data.arrayBuffer())), binary: true };
      }),
    );
    return { format: 'aurora-desktop', version: 1, savedAt: new Date().toISOString(), prefs, files, apps };
  }
}
export function unpackRecord(f) {
  const path = validate(f.path);
  if (f.type !== 'dir' && f.type !== 'file') fail('Ungültiger Dateityp.');
  const mime = typeof f.mime === 'string' ? f.mime.slice(0, 125) : '';
  const data = f.type === 'dir' ? null : f.binary ? new Blob([unbase64(f.data)], { type: mime }) : f.data;
  if (f.type === 'file' && typeof data !== 'string' && !(data instanceof Blob))
    fail('Fehler in den Dateidaten.');
  const record = makeFile(path, data, mime);
  if (f.oldPath && parent(path) === TRASH && !isUnder(f.oldPath, TRASH)) record.oldPath = validate(f.oldPath);
  if (typeof f.time === 'number' && Number.isFinite(new Date(f.time).getTime())) record.time = f.time;
  if (Number.isSafeInteger(f.goal)) record.goal = f.goal;
  if (Array.isArray(f.history))
    record.history = f.history
      .slice(0, 18)
      .filter(
        (h) =>
          typeof h?.data === 'string' &&
          Number.isFinite(h.time) &&
          Number.isFinite(new Date(h.time).getTime()),
      )
      .map((h) => ({ time: h.time, data: h.data, saved: h.time }));
  return record;
}
