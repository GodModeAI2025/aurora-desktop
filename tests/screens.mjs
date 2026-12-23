import assert from 'node:assert/strict';
import { both, front, open, settled, setup, win } from './utils.mjs';
import {
  btn,
  choice,
  closeSearch,
  confirm,
  dock,
  quiet,
  restart,
  steps,
  system,
  waitText,
  waitValue,
} from './actions.mjs';

const box = (w) => w.evaluate((n) => [n.offsetWidth, n.offsetHeight]);
const middle = (r) => [r.x + r.width / 2, r.y + r.height / 2];
await both(async (browser, name, url) => {
  const { step, finish } = steps(name);
  const desk = (text, run, options = {}) =>
    step(text, async () => {
      const s = await setup(browser, url, { reducedMotion: 'reduce', ...options });
      const tab = async () => {
        const q = await s.c.newPage();
        q.setDefaultTimeout(6000);
        q.on('pageerror', (e) => s.errors.push(String(e.stack || e)));
        await q.goto(url);
        await q.waitForSelector('body[data-ready=true]');
        await settled(q);
        return q;
      };
      try {
        await run(s.p, tab, s.c);
        assert.deepEqual(s.errors, []);
      } finally {
        await s.c.close();
      }
    });
  const mini = (p, n, title) => p.locator(`.mini[data-n="${n}"][aria-label^="${title}"]`);
  const screen = (p, n) => p.locator('.screen[data-n="' + n + '"]');
  const panel = async (p) => {
    await system(p, 'monitors').click();
    await p.locator('.screens').waitFor();
    await settled(p);
  };
  // Stands in for another tab, as in monitors.mjs.
  const foreign = async (c, n, message) => {
    const page = await c.newPage();
    await page.goto(new URL('sw.js', url).href);
    await page.evaluate(
      ([n, message]) => {
        navigator.locks.request('aurora.monitor.' + n, () => new Promise(() => {}));
        window.channel = new BroadcastChannel('aurora.monitors.1');
        window.channel.postMessage({ type: 'here', from: n, ...message });
      },
      [n, message],
    );
    return page;
  };

  await desk('Neuer Bildschirm ist über Suche, Menü und Hinweis zu finden', async (p) => {
    for (const text of ['Bildschirm', 'Tab', 'neuer Bildschirm', 'neuen Tab', 'neuer Tab', 'Neuer Monitor']) {
      await system(p, 'spot').click();
      await p.locator('.spot-input input').fill(text);
      await waitText(p.locator('#search-results [role=option]'), 'Neuer Monitor');
      await closeSearch(p);
    }
    await front(p, 'library');
    await p.keyboard.press('Shift+Alt+KeyN');
    const popup = p.waitForEvent('popup');
    await p.locator('#notices').getByRole('button', { name: 'Neuer Monitor' }).click();
    await (await popup).close();
    await p.mouse.click(60, 700, { button: 'right' });
    await waitText(p.locator('.menu-row'), 'Neuer Monitor');
  });
  await desk('Ein Fenster, das beim Ziehen den Tab verlässt, räumt alles auf', async (p, tab, c) => {
    const w = await open(p, 'calculator'),
      id = await w.getAttribute('id');
    const page = await foreign(c, 2, { view: { w: 1280, h: 800 }, windows: [] });
    await system(p, 'monitors').waitFor();
    await p.bringToFront();
    const at = await w.locator('.titlebar').boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + 8);
    await p.mouse.down();
    await p.mouse.move(400, 300, { steps: 4 });
    await p.mouse.move(5, 5, { steps: 4 });
    await p.locator('.screen-strip').waitFor();
    await page.evaluate((id) => {
      window.channel.onmessage = ({ data: d }) =>
        d.type === 'open' &&
        window.channel.postMessage({ type: 'done', from: 2, to: 1, token: d.token, ok: true });
      window.channel.postMessage({ type: 'give', from: 2, to: 1, id, agreed: true });
    }, id);
    await w.waitFor({ state: 'detached' });
    await settled(p);
    const left = await p.evaluate(() => [
      document.body.classList.contains('dragging'),
      document.querySelectorAll('.screen-strip').length,
      document.querySelector('#snap').hidden,
    ]);
    assert.deepEqual(left, [false, 0, true]);
    await p.mouse.up();
    const { windows } = await p.evaluate(() => JSON.parse(localStorage['aurora.1.session']));
    assert(!windows.some((w) => w.app === 'calculator'));
  });
  await desk(
    'Kleine Bildschirme behalten die freie Größe und zeigen, wo das Fenster landet',
    async (p, tab) => {
      const q = await tab();
      await p.bringToFront();
      for (const mode of ['Enter', 'KeyD', '']) {
        const w = await open(p, 'settings');
        if (mode) await p.keyboard.press('Shift+Alt+' + mode);
        await panel(p);
        const [x, y] = middle(await mini(p, 1, 'Einstellungen').boundingBox()),
          [tx, ty] = middle(await screen(p, 2).boundingBox());
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(tx, ty, { steps: 5 });
        await p.mouse.up();
        await w.waitFor({ state: 'detached' });
        const there = await front(q, 'settings');
        assert.deepEqual(await box(there), [735, 538], mode);
        await btn(there, 'close').click();
      }
      // The shape under the pointer and the window that arrives cover the same place.
      const w = await open(p, 'calculator');
      await panel(p);
      const small = mini(p, 1, 'Rechner'),
        from = await small.boundingBox(),
        goal = await screen(p, 2).boundingBox();
      await p.mouse.move(from.x + from.width / 2, from.y + from.height * 0.85);
      await p.mouse.down();
      // Another tab reports something before the first move.
      await q.evaluate(() => dispatchEvent(new Event('blur')));
      await p.waitForTimeout(200);
      await p.mouse.move(goal.x + goal.width * 0.6, goal.y + goal.height * 0.7, { steps: 5 });
      const shown = await p.locator('.mini.moving').boundingBox();
      await p.mouse.up();
      await w.waitFor({ state: 'detached' });
      const landed = middle(await (await front(q, 'calculator')).boundingBox()),
        stage = await q.locator('#stage').boundingBox(),
        [sx, sy] = middle(shown);
      const off = [
        ((sx - goal.x) / goal.width) * stage.width - landed[0],
        ((sy - goal.y) / goal.height) * stage.height - (landed[1] - stage.y),
      ];
      assert(
        off.every((v) => Math.abs(v) < 12),
        JSON.stringify(off),
      );
    },
  );
  await desk(
    'Verschieben nennt den Grund, wenn das Ziel fehlt oder ein Tab veraltet ist',
    async (p, tab, c) => {
      const q = await tab();
      await foreign(c, 9, { windows: [{ id: 'w-alt', title: 'Altes Fenster', app: 'help' }] });
      await p.bringToFront();
      await panel(p);
      await mini(p, 9, 'Altes Fenster').click();
      await choice(p, 'Auf Monitor 2 bewegen');
      await waitText(p.locator('#notices'), 'älteren Fassung');
      await quiet(p);
      await btn(await front(p, 'library'), 'options').click();
      await q.close();
      await choice(p, 'Auf Monitor 2 bewegen');
      await waitText(p.locator('#notices'), 'Monitor 2 ist nicht mehr geöffnet');
      assert.equal(await win(p, 'library').count(), 1);
    },
  );
  await desk('Der Rechner nimmt Eingabe und Verlauf mit', async (p, tab) => {
    const q = await tab();
    await p.bringToFront();
    const w = await open(p, 'calculator'),
      field = w.locator('input');
    for (const sum of ['1+1', '2*21']) {
      await field.fill(sum);
      await field.press('Enter');
    }
    await p.keyboard.press('Shift+Alt+KeyC');
    await btn(w, 'options').click();
    await choice(p, 'Auf Monitor 2 bewegen');
    const there = await front(q, 'calculator');
    await waitValue(there.locator('input'), '42');
    await btn(there, 'history').click();
    await waitText(q.locator('.menu-row'), '2*21 = 42');
    await waitText(q.locator('.menu-row'), '1+1 = 2');
    assert(!(await q.evaluate(() => JSON.stringify(localStorage))).includes('2*21'));
  });
  await desk('Zweimal Neuladen lässt die letzte Sitzung stehen', async (p) => {
    await open(p, 'calculator');
    await restart(p);
    await restart(p);
    await system(p, 'window').click();
    await choice(p, 'Letzte Sitzung öffnen');
    await confirm(p);
    await win(p, 'calculator').waitFor();
    await win(p, 'calculator').locator('.traffic [data-do=close]').click();
    await restart(p);
    const { windows } = await p.evaluate(() => JSON.parse(localStorage['aurora.1.session']));
    assert.deepEqual(
      windows.map((w) => w.app),
      ['library'],
      'Selbst geschlossene Fenster kommen nicht wieder',
    );
  });
  await desk('Kleine Bildschirme zeigen das eigene Bild, das gerade gilt', async (p, tab) => {
    const picture = (color) =>
      p.evaluate((color) => {
        const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }),
          x = c.getContext('2d');
        x.fillStyle = color;
        x.fillRect(0, 0, 8, 8);
        return c.toDataURL('image/png');
      }, color);
    // Earlier versions kept the picture of the first monitor here.
    await p.evaluate(
      (src) => {
        localStorage['aurora.1.wallpaper'] = JSON.stringify(src);
        localStorage['aurora.1.prefs'] = JSON.stringify({ wall: 'custom' });
      },
      await picture('#ff0000'),
    );
    await restart(p);
    const q = await tab();
    await panel(q);
    await q.waitForFunction(
      () =>
        document.querySelector('.screen.custom[data-n="1"]')?.style.backgroundImage.includes('data:image'),
      null,
      { timeout: 3000 },
    );
    await q.keyboard.press('Escape');
    const set = async (color) => {
      const w = await open(p, 'settings'),
        chooser = p.waitForEvent('filechooser');
      await btn(w, 'custom').click();
      const buffer = Buffer.from((await picture(color)).split(',')[1], 'base64'),
        before = await p.locator('#background').evaluate((n) => n.style.backgroundImage);
      await (await chooser).setFiles({ name: 'bild.png', mimeType: 'image/png', buffer });
      await p.waitForFunction(
        (v) => document.querySelector('#background').style.backgroundImage !== v,
        before,
      );
    };
    const strip = async () => {
      await q.bringToFront();
      const at = await (await front(q, 'library')).locator('.titlebar').boundingBox();
      await q.mouse.move(at.x + at.width / 2, at.y + 5);
      await q.mouse.down();
      await q.mouse.move(600, 300, { steps: 3 });
      await q.mouse.move(600, 5, { steps: 3 });
      await q.waitForFunction(() =>
        document.querySelector('.screen-strip .custom[data-n="1"]')?.style.backgroundImage.includes('blob:'),
      );
      const color = await q.evaluate(async () => {
        const { backgroundImage } = document.querySelector('.screen-strip .custom[data-n="1"]').style;
        const b = await createImageBitmap(await (await fetch(backgroundImage.slice(5, -2))).blob()),
          x = new OffscreenCanvas(1, 1).getContext('2d');
        x.drawImage(b, 0, 0);
        return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v > 200 ? 1 : 0));
      });
      await q.mouse.move(600, 300);
      await q.mouse.up();
      return color;
    };
    await set('#00ff00');
    assert.deepEqual(await strip(), [0, 1, 0]);
    await set('#0000ff');
    assert.deepEqual(await strip(), [0, 0, 1]);
  });
  await desk(
    'Am Telefon lässt sich das Panel auch auf den kleinen Bildschirmen scrollen',
    async (p, tab, c) => {
      const q = await tab();
      // The other tab has to fill the panel.
      await q.setViewportSize({ width: 1360, height: 850 });
      await open(q, 'calculator');
      await p.bringToFront();
      await dock(p, 'files').click();
      await front(p, 'files');
      await panel(p);
      const touch = (l) => l.evaluate((n) => getComputedStyle(n).touchAction);
      assert.equal(await touch(screen(p, 1)), 'auto');
      assert.equal(await touch(mini(p, 1, 'Dokumente')), 'pan-y');
      if (name !== 'chromium') return;
      // A real swipe that starts on the small screens.
      const popup = p.locator('.popup'),
        top = () => popup.evaluate((n) => n.scrollTop),
        { x, y, width, height } = await mini(p, 1, 'Dokumente').boundingBox(),
        cdp = await c.newCDPSession(p);
      const at = { x: x + width / 2, y: y + height / 2 };
      assert.equal(await top(), 0);
      await cdp.send('Input.synthesizeScrollGesture', { ...at, yDistance: -140, gestureSourceType: 'touch' });
      assert((await top()) > 60, 'gerollt ' + (await top()));
    },
    { viewport: { width: 390, height: 640 }, hasTouch: true },
  );
  finish();
});
