import { on, uid, plain, jsonGet } from './base.js';
import { targetFor, tile } from './geometry.js';
import { confirmAction, showNotice } from '../ui/panels.js';

const lock = 'aurora.monitor.';
const patience = 1500;
const walls = ['lake', 'dawn', 'mint', 'night'];
const side = (v, fallback) => (v >= 1 && v <= 20000 ? Math.round(v) : fallback);
const box = (r) => ({
  x: Number.isFinite(r?.x) ? r.x : 0,
  y: Number.isFinite(r?.y) ? r.y : 0,
  w: side(r?.w, 740),
  h: side(r?.h, 480),
});

export async function wallpaper(fs, monitor) {
  const saved = await fs.meta(monitor > 1 ? 'wallpaper.' + monitor : 'wallpaper').catch(() => null);
  if (saved?.bytes) return URL.createObjectURL(new Blob([saved.bytes], { type: saved.type }));
  // Earlier versions kept a single picture in local storage.
  const old = monitor > 1 ? '' : jsonGet('wallpaper', '');
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(old) ? old : '';
}
// Every open tab is a monitor. The browser holds a Web Lock for its number and frees it when the tab
// closes, reloads or crashes, so numbers never leak and the lowest free one returns to the next tab.
// Returns 0 where tabs cannot be told apart. Aurora then behaves like a single monitor.
export async function claim() {
  if (window.top !== window || !navigator.locks || !window.BroadcastChannel) return 0;
  const take = (n, options) =>
    new Promise((resolve, reject) => {
      navigator.locks
        .request(lock + n, options, (held) => {
          resolve(!!held);
          return held && new Promise(() => {});
        })
        .catch(reject);
    });
  try {
    // After a reload the old document may need a moment to let go of its number.
    const last = Number(sessionStorage.getItem(lock));
    if (last > 0 && (await take(last, { signal: AbortSignal.timeout(500) }).catch(() => false))) return last;
    for (let n = 1; ; n++)
      if (await take(n, { ifAvailable: true })) {
        sessionStorage.setItem(lock, n);
        return n;
      }
  } catch {
    return 0;
  }
}
export class Monitors {
  peers = new Map();
  waiting = new Map();
  photos = new Map();
  reached = new Set();
  seen = 0;
  constructor(os, n) {
    this.os = os;
    this.n = n || 1;
    this.look = this.n > 1 ? jsonGet(this.slot('monitor'), {}) : null;
    if (!n) return;
    this.channel = new BroadcastChannel('aurora.monitors.1');
    this.channel.onmessage = ({ data }) => this.receive(data);
    let queued;
    const announce = () => {
      queued ??= setTimeout(() => {
        queued = null;
        this.announce();
      }, 30);
    };
    on(os.events, 'windows', announce);
    on(os.events, 'prefs', announce);
    on(document, 'visibilitychange', announce);
    // Side by side, the other tab may ask for a window right after it started something here.
    on(window, 'blur', announce);
    on(window, 'focus', () => {
      this.seen = Date.now();
      this.refresh();
      announce();
    });
    on(window, 'pagehide', () => this.post('bye'));
    on(window, 'pageshow', (e) => {
      if (e.persisted) this.post('hello');
    });
    // The page never learns where its own viewport sits on the screen. Any pointer event tells.
    on(window, 'pointermove', (e) => this.locate(e), null, { passive: true, capture: true });
    this.seen = document.hasFocus() ? Date.now() : 0;
  }
  start() {
    this.post('hello');
    this.announce();
  }
  // The first monitor keeps the keys that existed before there were several.
  slot(key) {
    return this.n === 1 ? key : key + '.' + this.n;
  }
  list() {
    return [...this.peers.values()].sort((a, b) => a.n - b.n);
  }
  get wall() {
    return this.look ? this.look.wall || walls[(this.n - 1) % walls.length] : this.os.prefs.wall;
  }
  set wall(wall) {
    if (!this.look) return this.os.configure({ wall });
    this.look = { wall };
    this.os.store(this.slot('monitor'), this.look);
    this.os.theme();
    this.os.events.dispatchEvent(new Event('prefs'));
  }
  post(type, data = {}) {
    this.channel?.postMessage({ ...data, type, from: this.n });
  }
  // Enough to draw this monitor in another tab.
  state() {
    const { wm } = this.os;
    return {
      view: wm.view,
      wall: this.wall,
      space: wm.space,
      windows: wm.stack(null).map((w) => ({
        id: w.id,
        title: w.title,
        app: w.app.id,
        restarts: this.restarts(w),
        rect: w.screen,
        space: w.space,
        minimized: w.minimized,
      })),
    };
  }
  announce() {
    this.post('here', { hidden: document.hidden, seen: this.seen, ...this.state() });
  }
  // An own picture lies in the shared database under the number of its monitor.
  async pictureOf(n) {
    if (n === this.n) return this.os.picture;
    if (!this.photos.has(n)) this.photos.set(n, await wallpaper(this.os.fs, n));
    return this.photos.get(n);
  }
  forgetPictures() {
    for (const url of this.photos.values()) if (url) URL.revokeObjectURL(url);
    this.photos.clear();
  }
  async refresh() {
    if (!this.channel) return;
    const { held } = await navigator.locks.query();
    const alive = new Set(held.map((l) => l.name));
    let changed = false;
    for (const n of this.peers.keys()) if (!alive.has(lock + n)) changed = this.peers.delete(n);
    // Safari separates tabs started by double click. They hold numbers but cannot talk to each other.
    const others = [...alive].filter((name) => name.startsWith(lock) && name !== lock + this.n);
    this.cut = others.length > this.peers.size;
    if (changed) this.gone();
  }
  // Whoever leaves in the middle of a drag cannot take back the outline it asked for.
  gone() {
    this.ghost(null);
    this.changed();
  }
  changed() {
    this.os.syncShell?.();
    this.os.events.dispatchEvent(new Event('monitors'));
  }
  receive(d) {
    if (!d || !Number.isInteger(d.from) || d.from < 1 || d.from === this.n) return;
    if (d.type === 'hello') return this.announce();
    if (d.type === 'here') {
      const windows = (Array.isArray(d.windows) ? d.windows : []).slice(0, 48);
      this.peers.set(d.from, {
        n: d.from,
        // Aurora 1.1.1 tells no size and does not know a third monitor as the target.
        old: !d.view,
        hidden: !!d.hidden,
        seen: Number(d.seen) || 0,
        area: this.peers.get(d.from)?.area,
        view: { w: side(d.view?.w, 1280), h: side(d.view?.h, 800) },
        wall: [...walls, 'custom'].includes(d.wall) ? d.wall : 'lake',
        space: d.space,
        windows: windows.map((w) => ({
          id: String(w?.id),
          title: plain(w?.title) || 'Fenster',
          app: String(w?.app),
          restarts: plain(w?.restarts, 300),
          rect: box(w?.rect),
          space: w?.space,
          minimized: !!w?.minimized,
        })),
      });
      return this.changed();
    }
    if (d.type === 'bye') {
      this.peers.delete(d.from);
      return this.gone();
    }
    if (d.type === 'where') return this.post('area', { area: this.area() });
    if (d.type === 'area') {
      const peer = this.peers.get(d.from);
      if (peer) peer.area = d.area;
      return;
    }
    if (d.to !== this.n) return;
    if (d.type === 'open') return this.accept(d);
    if (d.type === 'done') return this.waiting.get(d.token)?.(d.ok === true);
    if (d.type === 'give') {
      const w = this.os.wm.items.get(d.id);
      if (w) this.move(w, d.target || d.from, null, d.agreed === true, d.place);
    }
    if (d.type === 'over') this.ghost(d.point);
  }

  // Windows contain live documents, and a document cannot leave its tab. The target opens the same
  // program with the same file and place. This window closes only after the target confirmed.
  // Says what gets lost on the way. Empty if the window arrives as it is.
  restarts(w) {
    if (['installed', 'sample'].includes(w.app.kind))
      return 'Dateien im Datenordner der App bleiben erhalten. Alles andere in diesem Fenster geht verloren, auch Einstellungen der App.';
    if (w.app.kind !== 'builtin')
      return 'In der App gespeicherte Daten bleiben erhalten. Offene Eingaben, Aufnahmen und Verbindungen enden.';
    return w.live?.() || '';
  }
  askRestart(title, n, lost) {
    return confirmAction(
      '„' + title + '“ auf Monitor ' + n + ' neu starten?',
      'Ein laufendes Programm kann den Tab nicht wechseln und startet dort neu. ' + lost,
      'Dort neu starten',
    );
  }
  missing(n) {
    showNotice('Monitor ' + n + ' ist nicht mehr geöffnet. Das Fenster bleibt, wo es ist.');
  }
  // point is a place on the physical screen, place the shape shown on the stage of the other monitor.
  async move(w, n, point = null, agreed = false, place = null) {
    if (!w || w.moving) return;
    if (!this.peers.has(n)) return this.missing(n);
    const { wm, fs } = this.os,
      { title } = w;
    if (w.path && !fs.db)
      return showNotice('Ohne Browserspeicher hat jeder Tab eigene Dateien. Das Fenster bleibt hier.');
    w.moving = true;
    try {
      const lost = this.restarts(w);
      if (lost) {
        if (!agreed && !(await this.askRestart(title, n, lost))) return;
      } else if (!w.carry && w.beforeClose && !(await w.beforeClose())) return;
      const token = uid(),
        entry = wm.entry(w);
      // The window may have been tiled or on a phone. It arrives with its own size, not with the shown one.
      if (place)
        Object.assign(entry, {
          mode: '',
          rect: { ...w.rect, x: box(place).x + (box(place).w - w.rect.w) / 2, y: box(place).y },
        });
      // Unsaved text travels with the message and never touches the saved session.
      if (w.carry) {
        entry.data = w.carry();
        w.body.inert = true;
      }
      const ok = await new Promise((resolve) => {
        this.waiting.set(token, resolve);
        setTimeout(() => resolve(false), patience + 1000);
        this.post('open', { to: n, token, until: Date.now() + patience, entry, point });
      });
      this.waiting.delete(token);
      if (!ok) {
        this.refresh();
        return showNotice('Monitor ' + n + ' hat nicht geantwortet. Das Fenster bleibt hier.');
      }
      // Closing without force saves text typed while the other tab was opening the file.
      if (await wm.close(w, !!(lost || w.carry)))
        showNotice('„' + title + '“ liegt jetzt auf Monitor ' + n + '.');
    } finally {
      w.moving = false;
      w.body.inert = false;
    }
  }
  async accept({ from, token, until, entry, point }) {
    const { fs, wm } = this.os;
    clearTimeout(this.expected);
    // A file created a moment ago may not have arrived in this tab yet.
    if (entry?.path && !fs.get(entry.path)) await fs.queue(() => fs.syncFromDisk()).catch(() => {});
    let ok = false;
    // A tab that slept through the deadline must not open a second copy.
    if (Date.now() < until) {
      const spot = point && this.spot(point);
      ok = !!wm.adopt({ ...entry, space: wm.space, minimized: false, ...spot });
    }
    this.ghost(null);
    this.post('done', { to: from, token, ok });
  }
  async fetch(n, id, target = this.n, place = null) {
    const peer = this.peers.get(n),
      w = peer?.windows.find((v) => v.id === id);
    if (!w) return showNotice('Das Fenster ist dort nicht mehr geöffnet.');
    if (target !== this.n && !this.peers.has(target)) return this.missing(target);
    if (target !== this.n && peer.old)
      return showNotice('Monitor ' + n + ' läuft noch mit einer älteren Fassung. Lade den Tab dort neu.');
    if (w.restarts && !(await this.askRestart(w.title, target, w.restarts))) return;
    this.post('give', { to: n, id, agreed: !!w.restarts, target, place });
    clearTimeout(this.expected);
    if (target !== this.n) return;
    this.expected = setTimeout(
      () => showNotice('Monitor ' + n + ' hat „' + w.title + '“ nicht abgegeben. Sieh dort nach.'),
      patience + 1000,
    );
  }
  async next(w) {
    if (!w) return;
    await this.refresh();
    const list = this.list();
    if (!list.length) {
      if (this.cut)
        return showNotice(
          'Der andere Tab ist nicht erreichbar. Öffne Aurora über die Webadresse statt per Doppelklick.',
        );
      if (!this.channel)
        return showNotice('Dieser Browser verbindet Tabs hier nicht. Öffne Aurora über die Webadresse.');
      return showNotice(
        'Jeder weitere Tab mit Aurora ist ein eigener Monitor.',
        () => this.add(),
        'Neuer Monitor',
        9000,
      );
    }
    return this.move(w, (list.find((m) => m.n > this.n) || list[0]).n);
  }
  add(separate) {
    const size = separate ? ',popup,width=' + outerWidth + ',height=' + outerHeight : '';
    window.open(location.href.split(/[?#]/)[0], '_blank', 'noopener' + size);
  }

  // Dragging between two browser windows. Coordinates are those of the physical screen.
  // shortcut: assumes 100 % browser zoom, upgrade when a browser exposes the viewport position.
  locate(e) {
    this.origin = { x: e.screenX - e.clientX, y: e.screenY - e.clientY };
  }
  area() {
    if (document.hidden) return null;
    const { x, y } = this.origin || {
      x: screenX + (outerWidth - innerWidth) / 2,
      y: screenY + outerHeight - innerHeight,
    };
    return { x, y, w: innerWidth, h: innerHeight };
  }
  // Which other visible monitor lies under this point? The one used last wins where two overlap.
  under(x, y) {
    if (!this.peers.size) return 0;
    const hit = ({ area: a }) => a && x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
    const list = this.list().filter((m) => !m.hidden && hit(m));
    return list.sort((a, b) => b.seen - a.seen)[0]?.n || 0;
  }
  // Browser windows move without telling anyone, so ask for their position when a drag starts.
  ask() {
    if (this.peers.size) this.post('where');
  }
  // Every visible monitor the window reaches shows its part of it, as on a real desk.
  reach(point = null) {
    const now = new Set();
    for (const { n, area: a, hidden } of point ? this.list() : [])
      if (
        a &&
        !hidden &&
        point.x - point.dx < a.x + a.w &&
        point.x - point.dx + point.w > a.x &&
        point.y - point.dy < a.y + a.h &&
        point.y - point.dy + point.h > a.y
      )
        now.add(n);
    for (const n of this.reached) if (!now.has(n)) this.post('over', { to: n, point: null });
    for (const n of now) this.post('over', { to: n, point });
    this.reached = now;
    return now.size > 0;
  }
  // Translate a screen point into a place on this stage.
  spot(point) {
    if (![point?.x, point?.y].every(Number.isFinite)) return null;
    const { wm } = this.os,
      { x, y } = this.area() || { x: 0, y: 0 },
      stage = wm.stage.getBoundingClientRect(),
      left = point.x - x - stage.left,
      top = point.y - y - stage.top;
    const { w, h } = box(point),
      inside = point.x >= x && point.y >= y && point.x < x + innerWidth && point.y < y + innerHeight;
    return {
      mode: wm.narrow || !inside ? '' : targetFor(left, top, wm.view),
      rect: {
        x: left - (Number.isFinite(point.dx) ? point.dx : w / 2),
        y: top - (Number.isFinite(point.dy) ? point.dy : 20),
        w,
        h,
      },
    };
  }
  ghost(point) {
    const spot = point && this.spot(point),
      { wm } = this.os;
    wm.showGuest(spot && { ...spot.rect, title: plain(point.title), app: String(point.app) });
    wm.showHint(spot?.mode ? tile(spot.mode, wm.view) : null, true);
  }
}
