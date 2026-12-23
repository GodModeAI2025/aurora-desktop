import { $, $$, el, esc, on } from '../core/base.js';
import { appIcon } from './icons.js';
import { menu, hidePopup, safe } from './panels.js';

// All tabs side by side, the way screens stand on a desk. Only the browser knows what a hidden tab
// looks like, so a window appears as a small frame with its place, title and icon.
const all = (os) => {
  const { monitors } = os;
  return [{ n: monitors.n, ...monitors.state() }, ...monitors.list()].sort((a, b) => a.n - b.n);
};
const share = (part, whole) => ((100 * part) / whole).toFixed(2) + '%';
export function screens(os) {
  const { monitors } = os;
  return all(os)
    .map(({ n, view, wall, space, windows }) => {
      const minis = windows
        .filter((w) => !w.minimized && w.space === space)
        .map((w, i) => {
          const app = os.apps.get(w.app) || { id: w.app, icon: 'image', tint: 'aqua' },
            { x, y, w: width, h: height } = w.rect;
          return `<button type="button" class="mini" data-window="${esc(w.id)}" data-n="${n}" aria-label="${esc(w.title)} auf Monitor ${n} verschieben" style="left:${share(x, view.w)};top:${share(y, view.h)};width:${share(width, view.w)};height:${share(height, view.h)};z-index:${99 - i}"><span class="mini-bar">${esc(w.title)}</span>${appIcon(app)}</button>`;
        })
        .join('');
      return `<div class="screen-box"><div class="screen swatch ${esc(wall)}" data-n="${n}" style="aspect-ratio:${view.w}/${view.h}">${minis}</div><b>Monitor ${n}${n === monitors.n ? ' · dieser Tab' : ''}</b></div>`;
    })
    .join('');
}
export function pictures(root, os) {
  for (const screen of $$('.screen.custom', root))
    safe(async () => {
      const url = await os.monitors.pictureOf(Number(screen.dataset.n));
      if (url) screen.style.background = `url("${url}") center/cover`;
    });
}
// Which small screen lies under this point, and where on the real one would that be? The grip says
// where on the window the pointer holds it.
export function screenAt(root, os, x, y, rect, grip = { x: rect.w / 2, y: 20 }) {
  let hit = null;
  for (const screen of $$('.screen', root)) {
    const r = screen.getBoundingClientRect(),
      inside = x >= r.left && x < r.right && y >= r.top && y < r.bottom;
    screen.classList.toggle('over', inside);
    if (!inside) continue;
    const n = Number(screen.dataset.n),
      { view } = all(os).find((m) => m.n === n) || { view: rect };
    hit = {
      n,
      place: {
        x: ((x - r.left) / r.width) * view.w - grip.x,
        y: ((y - r.top) / r.height) * view.h - grip.y,
        w: rect.w,
        h: rect.h,
      },
    };
  }
  return hit;
}
// Shown while a window is dragged to the menu bar.
export function openStrip(os) {
  const node = el('div', 'screen-strip', screens(os));
  os.monitors.forgetPictures();
  $('#overlays').append(node);
  pictures(node, os);
  return node;
}
export function showScreens(root, os) {
  const { monitors, wm } = os;
  const stop = new AbortController();
  let busy = false;
  const paint = () => {
    if (!root.isConnected) return stop.abort();
    if (busy) return;
    const held = root.contains(document.activeElement) && document.activeElement.dataset;
    root.innerHTML = screens(os);
    if (held)
      $$('.mini', root)
        .find((b) => b.dataset.n === held.n && b.dataset.window === held.window)
        ?.focus({ preventScroll: true });
    pictures(root, os);
  };
  const send = (n, id, target, place) =>
    safe(() =>
      n === monitors.n
        ? monitors.move(wm.items.get(id), target, null, false, place)
        : monitors.fetch(n, id, target, place),
    );
  paint();
  on(os.events, 'monitors', paint, stop.signal);
  on(os.events, 'windows', paint, stop.signal);
  let dragged = false;
  on(root, 'click', (e) => {
    const b = e.target.closest('.mini');
    if (!b || (dragged && e.detail)) return (dragged = false);
    const n = Number(b.dataset.n),
      id = b.dataset.window,
      { left, bottom } = b.getBoundingClientRect();
    // The menu replaces this panel, so it needs a place instead of the button.
    menu(
      { x: left, y: bottom },
      all(os)
        .filter((m) => m.n !== n)
        .map((m) => ['Auf Monitor ' + m.n + ' bewegen', 'monitor-up', () => send(n, id, m.n)]),
      'Fenster verschieben',
      'left',
    );
  });
  on(root, 'pointerdown', (e) => {
    const b = e.target.closest('.mini');
    if (!b || e.button) return;
    const ctrl = new AbortController(),
      n = Number(b.dataset.n),
      id = b.dataset.window;
    const w = all(os)
      .find((m) => m.n === n)
      ?.windows.find((v) => v.id === id);
    if (!w) return;
    const r = b.getBoundingClientRect(),
      grip = {
        x: ((e.clientX - r.left) / r.width) * w.rect.w,
        y: ((e.clientY - r.top) / r.height) * w.rect.h,
      };
    let hit = null;
    dragged = false;
    // News from another tab would redraw the button under the finger.
    busy = true;
    b.setPointerCapture(e.pointerId);
    on(
      b,
      'pointermove',
      (ev) => {
        const dx = ev.clientX - e.clientX,
          dy = ev.clientY - e.clientY;
        if (!dragged && Math.hypot(dx, dy) < 4) return;
        dragged = true;
        b.classList.add('moving');
        b.style.transform = `translate(${dx}px,${dy}px)`;
        hit = screenAt(root, os, ev.clientX, ev.clientY, w.rect, grip);
      },
      ctrl.signal,
    );
    const end = (ev) => {
      ctrl.abort();
      busy = false;
      if (ev.type === 'pointerup' && dragged && hit && hit.n !== n) {
        hidePopup();
        return send(n, id, hit.n, hit.place);
      }
      // Without a drag the click still follows and needs its button.
      if (dragged || ev.type !== 'pointerup') paint();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, type, end, ctrl.signal);
  });
}
