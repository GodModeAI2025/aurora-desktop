import { both, setup, shot, save, settled } from './utils.mjs';
import assert from 'node:assert/strict';
const sizes = [
  [1360, 850],
  [1440, 900],
  [1200, 768],
  [1024, 728],
  [820, 900],
  [720, 900],
  [390, 844],
  [320, 640],
  [844, 390],
  [568, 320],
  [1920, 1080],
];
const sets = process.env.SHORT
  ? [
      [1360, 850],
      [390, 844],
    ]
  : sizes;
await both(async (browser, name, url) => {
  const report = [];
  for (const [width, height] of sets) {
    for (const colorScheme of ['light', 'dark']) {
      if (![390, 1360, 820, 320].includes(width) && colorScheme === 'dark') continue;
      const key = [name, width, colorScheme].join('-');
      const touch = width < 850;
      const { c, p, errors, bad } = await setup(browser, url, {
        viewport: { width, height },
        colorScheme,
        hasTouch: touch,
        isMobile: touch,
      });
      await shot(p, key);
      const home = await p.locator('body.home').count();
      if (home) {
        // The home screen itself: every icon inside its page and reachable, nothing under the Dock.
        const lost = await p.evaluate(() => {
          const end = document.querySelector('.home-search').getBoundingClientRect().top;
          return [...document.querySelectorAll('.page:first-child button, #dock button, .home-search')]
            .filter((b) => {
              const r = b.getBoundingClientRect();
              const hit = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(r.height, 60) / 2);
              return !b.contains(hit) || (b.closest('.page') && r.bottom > end + 1);
            })
            .map((b) => b.textContent.trim());
        });
        assert.deepEqual(lost, [], key);
        await p.locator('#dock [data-key=library]').click();
        await settled(p);
        await shot(p, key + '-programme');
      }
      const measured = await p.evaluate(() => {
        const at = (n) => n.getBoundingClientRect(),
          box = (n) => {
            const r = at(n);
            return [r.left, r.top, r.width, r.height].map(Math.round);
          };
        const visible = (n) => !!n.getClientRects().length;
        const overflow = [];
        for (const n of document.querySelectorAll(
          '#system,.system-left,.titlebar,.app-caption,.sidebar button,.window-tools,.libmain,.program-scroll,.mini-tabs button,.surface,.app-open',
        )) {
          if (!visible(n)) continue;
          if (
            n.scrollWidth > n.clientWidth + 2 ||
            (n.scrollHeight > n.clientHeight + 1 &&
              n.matches('.app-caption,.sidebar button,.mini-tabs button'))
          )
            overflow.push([
              n.className || n.tagName,
              n.textContent.slice(0, 34),
              n.scrollWidth,
              n.clientWidth,
            ]);
        }
        const missed = [];
        for (const n of document.querySelectorAll(
          '#system button,#system a,.titlebar button,.sidebar button,.app-open,.mini-tabs button,#dock .dock-item',
        )) {
          if (!visible(n) || n.disabled) continue;
          const { x, y, width, height } = at(n),
            cx = x + width / 2,
            cy = y + height / 2;
          const parent = n.closest('.program-scroll,.sidebar nav,#dock');
          if (parent) {
            const bounds = at(parent);
            if (cx < bounds.x || cy < bounds.y || cx > bounds.right || cy > bounds.bottom) continue;
          }
          const actual = document.elementFromPoint(cx, cy);
          if (!n.contains(actual))
            missed.push([n.title || n.textContent.slice(0, 18), box(n), actual?.className]);
        }
        return {
          size: [innerWidth, innerHeight],
          contents: [document.body.scrollWidth, document.body.scrollHeight],
          apps: document.querySelectorAll('.app-open').length,
          lib: box(document.querySelector('.library-window')),
          dock: box(document.querySelector('#dockbar')),
          overflow,
          missed,
        };
      });
      report.push({ key, errors, bad, ...measured });
      console.log(
        key,
        measured.apps,
        errors.length,
        bad.length,
        JSON.stringify([measured.overflow, measured.missed]).slice(0, 250),
      );
      await save(name + '-layout.json', report);
      await c.close();
    }
  }
  assert(
    report.every(
      (r) =>
        r.apps > 42 &&
        !r.errors.length &&
        !r.bad.length &&
        !r.overflow.length &&
        !r.missed.length &&
        r.contents[0] === r.size[0],
    ),
  );
});
