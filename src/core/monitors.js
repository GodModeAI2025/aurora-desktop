import { on, uid, plain, jsonGet } from './base.js';
import { targetFor, tile } from './geometry.js';
import { confirmAction, showNotice } from '../ui/panels.js';

const lock = 'aurora.monitor.';
const patience = 1500;
const walls = ['lake', 'dawn', 'mint', 'night'];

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
  announce() {
    this.post('here', {
      hidden: document.hidden,
      seen: this.seen,
      windows: this.os.wm
        .stack(null)
        .map((w) => ({ id: w.id, title: w.title, app: w.app.id, restarts: this.restarts(w) })),
    });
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
  }
  receive(d) {
    if (!d || !Number.isInteger(d.from) || d.from < 1 || d.from === this.n) return;
    if (d.type === 'hello') return this.announce();
    if (d.type === 'here') {
      const windows = (Array.isArray(d.windows) ? d.windows : []).slice(0, 48);
      this.peers.set(d.from, {
        n: d.from,
        hidden: !!d.hidden,
        seen: Number(d.seen) || 0,
        area: this.peers.get(d.from)?.area,
        windows: windows.map((w) => ({
          id: String(w?.id),
          title: plain(w?.title) || 'Fenster',
          app: String(w?.app),
          restarts: plain(w?.restarts, 300),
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
      if (w) this.move(w, d.from, null, d.agreed === true);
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
  async move(w, n, point = null, agreed = false) {
    if (!w || w.moving || !this.peers.has(n)) return;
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
  async fetch(n, id) {
    const w = this.peers.get(n)?.windows.find((v) => v.id === id);
    if (!w) return showNotice('Das Fenster ist dort nicht mehr geöffnet.');
    if (w.restarts && !(await this.askRestart(w.title, this.n, w.restarts))) return;
    this.post('give', { to: n, id, agreed: !!w.restarts });
    clearTimeout(this.expected);
    this.expected = setTimeout(
      () => showNotice('Monitor ' + n + ' hat „' + w.title + '“ nicht abgegeben. Sieh dort nach.'),
      patience + 1000,
    );
  }
  async next(w) {
    if (!w) return;
    await this.refresh();
    const list = this.list();
    if (!list.length)
      return showNotice(
        this.cut
          ? 'Der andere Tab ist nicht erreichbar. Öffne Aurora über die Webadresse statt per Doppelklick.'
          : 'Öffne Aurora in einem weiteren Tab, um einen zweiten Monitor zu erhalten.',
      );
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
  hover(n, point = null) {
    if (this.target && this.target !== n) this.post('over', { to: this.target, point: null });
    this.target = n;
    if (n) this.post('over', { to: n, point });
  }
  // Translate a screen point into a place on this stage.
  spot(point) {
    if (![point?.x, point?.y].every(Number.isFinite)) return null;
    const { wm } = this.os,
      { x, y } = this.area() || { x: 0, y: 0 },
      stage = wm.stage.getBoundingClientRect(),
      left = point.x - x - stage.left,
      top = point.y - y - stage.top;
    const w = Math.min(Number(point.w) || 740, wm.view.w),
      h = Math.min(Number(point.h) || 480, wm.view.h);
    return {
      mode: wm.narrow ? '' : targetFor(left, top, wm.view),
      rect: { x: left - w / 2, y: top - 20, w, h },
    };
  }
  ghost(point) {
    const spot = point && this.spot(point);
    if (!spot) return this.os.wm.showHint(null);
    this.os.wm.showHint(spot.mode ? tile(spot.mode, this.os.wm.view) : spot.rect, true);
  }
}
