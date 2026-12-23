import assert from 'node:assert/strict';
import { both, front, search, settled, setup, shot, win } from './utils.mjs';
import {
  btn,
  choice,
  closeSearch,
  confirm,
  home,
  quiet,
  restart,
  steps,
  system,
  waitText,
} from './actions.mjs';

const tall = { width: 390, height: 844 },
  flat = { width: 844, height: 390 },
  desk = { width: 1360, height: 850 };
const cards = (p) =>
  p.evaluate(() => {
    const middle = (n) => {
      const r = n.getBoundingClientRect();
      return r.x + r.width / 2;
    };
    return [...document.querySelectorAll('.overview-item')].map((b) => {
      const w = document.getElementById(b.dataset.window);
      return { app: w.dataset.app, at: middle(b), off: Math.round(Math.abs(middle(b) - middle(w))) };
    });
  });
const shown = async (p) => {
  const list = await cards(p),
    half = p.viewportSize().width / 2;
  return list.reduce((a, b) => (Math.abs(a.at - half) < Math.abs(b.at - half) ? a : b)).app;
};
const focus = (p) =>
  p.evaluate(() => {
    const { id, tagName } = document.activeElement;
    return id || document.activeElement.closest('.window')?.dataset.app || tagName;
  });
const start = async (p, ...ids) => {
  for (const id of ids) {
    await home(p, id);
    await front(p, id);
  }
};
const scroll = async (p, n) => {
  await p
    .locator('.overview-card')
    .nth(n)
    .evaluate((c) => c.scrollIntoView({ inline: 'center' }));
  await p.waitForTimeout(150);
};
// The contrast of the clock and the worst one of the symbols against what lies behind them.
async function contrast(p) {
  const color = await system(p, 'clock').evaluate((n) => getComputedStyle(n).color);
  const style = await p.addStyleTag({
    content: '#system * { color: transparent !important; text-shadow: none !important }',
  });
  const picture = await p.screenshot({ clip: { x: 0, y: 0, width: p.viewportSize().width, height: 44 } });
  await style.evaluate((n) => n.remove());
  return p.evaluate(
    async ([src, color]) => {
      const light = (rgb) =>
        rgb
          .map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const image = new Image();
      image.src = src;
      await image.decode();
      const x = new OffscreenCanvas(image.width, image.height).getContext('2d');
      x.drawImage(image, 0, 0);
      const ink = light(color.match(/\d+/g).slice(0, 3).map(Number));
      const [clock, ...symbols] = ['clock', 'spaces', 'spot', 'center'].map((id) => {
        const r = document.querySelector('#system [data-do=' + id + ']').getBoundingClientRect();
        const d = x.getImageData(r.x + r.width / 2, r.y + r.height / 2, 1, 1).data,
          ground = light([d[0], d[1], d[2]]);
        return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
      });
      return [clock, Math.min(...symbols)].map((v) => Number(v.toFixed(2)));
    },
    ['data:image/png;base64,' + picture.toString('base64'), color],
  );
}
await both(async (browser, name, url) => {
  const { step, finish } = steps(name);
  const phone = (text, run, options = {}, store = {}) =>
    step(text, async () => {
      const s = await setup(browser, url, { viewport: tall, reducedMotion: 'reduce', ...options });
      try {
        if (Object.keys(store).length) {
          await s.p.evaluate((store) => {
            for (const key in store) localStorage['aurora.1.' + key] = JSON.stringify(store[key]);
          }, store);
          await restart(s.p);
        }
        await run(s.p, s.c);
        assert.deepEqual(s.errors, []);
      } finally {
        await s.c.close();
      }
    });

  await phone('Drehen lässt die gezeigte Karte stehen, Bild und Titel gehören zusammen', async (p) => {
    await start(p, 'editor', 'calculator', 'terminal', 'files');
    await system(p, 'spaces').click();
    await scroll(p, 2);
    assert.equal(await shown(p), 'calculator');
    for (const size of [flat, tall]) {
      await p.setViewportSize(size);
      await settled(p);
      const list = await cards(p);
      assert(
        list.every((c) => c.off < 3),
        JSON.stringify(list),
      );
      assert.equal(await shown(p), 'calculator');
    }
    await p.setViewportSize(desk);
    await settled(p);
    const wide = await cards(p);
    assert(
      wide.every((c) => c.off < 3),
      JSON.stringify(wide),
    );
    await p.setViewportSize(tall);
    await settled(p);
    await scroll(p, 2);
    await p
      .locator('.overview-item')
      .nth(2)
      .click({ position: { x: 90, y: 200 } });
    await front(p, 'calculator');
  });
  await phone('Nach dem Schließen einer Karte bleibt der Nachbar in der Mitte, Fokus bleibt', async (p) => {
    await start(p, 'editor', 'calculator', 'terminal', 'settings', 'files');
    await system(p, 'spaces').click();
    await scroll(p, 3);
    await p.locator('.overview-card').nth(3).locator('[data-do=close]').click();
    await p.waitForFunction(() => document.querySelectorAll('.overview-card').length === 4);
    await settled(p);
    assert.equal(await shown(p), 'editor');
    assert(await p.evaluate(() => document.activeElement.matches('.overview-item')));
    await p.keyboard.press('Escape');
    await p.locator('#homebar').click();
    await system(p, 'spaces').click();
    await p.keyboard.press('Escape');
    assert.equal(await focus(p), 'stage');
  });
  await phone('Letzte Sitzung und Anordnung sind erreichbar, auch nach zweimal Neuladen', async (p) => {
    await start(p, 'calculator', 'settings');
    await search(p, 'Anordnung sichern');
    await waitText(p.locator('#notices'), 'Fensteranordnung gesichert');
    await restart(p);
    await restart(p);
    await system(p, 'spaces').click();
    await btn(p.locator('#switcher'), 'last').click();
    await confirm(p);
    await p.waitForFunction(() => document.querySelectorAll('.overview-card').length === 2);
    await p.keyboard.press('Escape');
    for (const text of ['Sitzung', 'Anordnung öffnen']) {
      await system(p, 'spot').click();
      await p.locator('.spot-input input').fill(text);
      await waitText(p.locator('#search-results [role=option]'), 'öffnen');
      await closeSearch(p);
    }
  });
  await phone('Unter einer offenen App ist kein Symbol des Home-Bildschirms erreichbar', async (p) => {
    await home(p, 'settings');
    await front(p, 'settings');
    assert.equal(await p.locator('#shortcuts button:visible').count(), 0);
    await p.locator('#homebar').click();
    assert((await p.locator('#shortcuts button:visible').count()) > 5);
  });
  for (const colorScheme of ['light', 'dark'])
    await phone(
      'Statusleiste ist auf jedem Hintergrund lesbar, ' + colorScheme,
      async (p) => {
        const seen = {};
        for (const wall of ['dawn', 'mint', 'lake', 'night'])
          for (const opaque of [false, true]) {
            await p.evaluate(
              ([wall, opaque]) => (localStorage['aurora.1.prefs'] = JSON.stringify({ wall, opaque })),
              [wall, opaque],
            );
            await restart(p);
            const at = wall + (opaque ? ' deckend' : '');
            seen[at] = await contrast(p);
            if (!opaque) await shot(p, [name, colorScheme, wall].join('-'));
            await system(p, 'spaces').click();
            await settled(p);
            seen[at + ' Karten'] = await contrast(p);
          }
        console.log(name, colorScheme, JSON.stringify(seen));
        for (const [wall, [text, symbols]] of Object.entries(seen))
          assert(text >= 4.5 && symbols >= 3, wall + ' ' + text + ' ' + symbols);
        // A picture of the user may be anything.
        await p.evaluate(() => {
          document.documentElement.classList.remove('opaque');
          document.documentElement.dataset.wall = 'custom';
        });
        const ground = () => p.locator('#system').evaluate((n) => getComputedStyle(n).backgroundColor);
        await shot(p, [name, colorScheme, 'eigenes-bild'].join('-'));
        assert.notEqual(await ground(), 'rgba(0, 0, 0, 0)');
        await p.evaluate(() => (document.documentElement.dataset.wall = 'mint'));
        assert.equal(await ground(), 'rgba(0, 0, 0, 0)');
      },
      { colorScheme },
    );
  await phone(
    'Quer liegt neben der App kein Bild, der Titel in Dateien steht neben der Seitenleiste',
    async (p) => {
      await home(p, 'files');
      const w = await front(p, 'files');
      await p.locator('#stage').evaluate((n) => (n.style.inset = '44px 47px 44px 47px'));
      await settled(p);
      await shot(p, name + '-quer');
      const [left, shadow] = await p.evaluate(() => {
        const { backgroundImage, visibility } = getComputedStyle(document.querySelector('#background'));
        return [
          visibility === 'hidden' || backgroundImage === 'none',
          getComputedStyle(document.querySelector('.window.active')).boxShadow,
        ];
      });
      assert(left, 'Hintergrundbild neben der App');
      assert.equal(shadow, 'none');
      const side = await w.locator('.sidebar').boundingBox(),
        title = await w.locator('h1').boundingBox();
      assert(title.x >= side.x + side.width, JSON.stringify([side, title]));
    },
    { viewport: flat },
    { prefs: { wall: 'custom' } },
  );
  await phone('Am Telefon geöffnete Fenster haben am Schreibtisch ihre übliche Größe', async (p) => {
    const sizes = async () => {
      const list = {};
      for (const id of ['help', 'settings', 'files'])
        list[id] = Math.round((await win(p, id).boundingBox()).width);
      return list;
    };
    const usual = { help: 770, settings: 735, files: 876 };
    await start(p, ...Object.keys(usual));
    await p.setViewportSize(desk);
    await settled(p);
    assert.deepEqual(await sizes(), usual);
    await p.setViewportSize(tall);
    await restart(p);
    await p.setViewportSize(desk);
    await system(p, 'window').click();
    await choice(p, 'Letzte Sitzung öffnen');
    await confirm(p);
    await front(p, 'files');
    assert.deepEqual(await sizes(), usual);
  });
  await phone('Menüs sprechen vom Home-Bildschirm, Dock-Regler fehlen', async (p) => {
    const icon = p.locator('.page [data-key=qr-studio]');
    await icon.click({ button: 'right' });
    assert(!(await p.locator('.popup.menu').innerText()).includes('Dock'));
    await choice(p, 'Vom Home-Bildschirm entfernen');
    await icon.waitFor({ state: 'detached' });
    await home(p, 'library');
    await quiet(p);
    await win(p, 'library').locator('[data-launch=qr-studio]').click({ button: 'right' });
    await choice(p, 'Auf den Home-Bildschirm');
    await icon.waitFor({ state: 'attached' });
    await p.locator('#homebar').click();
    await p.locator('.page [data-key=calculator]').click({ button: 'right' });
    assert(!(await p.locator('.popup.menu').innerText()).includes('Home-Bildschirm'));
    await p.keyboard.press('Escape');
    await home(p, 'settings');
    await win(p, 'settings').locator('.section-select').selectOption('dock');
    assert(!(await win(p, 'settings').locator('[data-size=dockScale]').isVisible()));
    assert(await win(p, 'settings').locator('[data-size=iconSize]').isVisible());
  });
  await phone('Freie Stelle hat ein Menü, langes Drücken öffnet es ohne Hilfe des Browsers', async (p) => {
    const page = await p.locator('.page').first().boundingBox();
    await p.mouse.click(page.x + page.width - 40, page.y + page.height - 20, { button: 'right' });
    await waitText(p.locator('.menu-row'), 'Hintergrund ändern');
    await p.keyboard.press('Escape');
    // Stands in for a finger in a browser that keeps the long press to itself.
    const press = (ms, dx = 0) =>
      p.locator('.page [data-key=editor]').evaluate(
        async (b, [ms, dx]) => {
          const { x, y } = b.getBoundingClientRect();
          const send = (type, at) =>
            b.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                pointerType: 'touch',
                pointerId: 7,
                clientX: at,
                clientY: y + 20,
              }),
            );
          send('pointerdown', x + 20);
          if (dx) send('pointermove', x + 20 + dx);
          await new Promise((done) => setTimeout(done, ms));
          send('pointerup', x + 20 + dx);
        },
        [ms, dx],
      );
    await press(200);
    await press(900, 40);
    assert.equal(await p.locator('.popup.menu').count(), 0);
    await press(900);
    await waitText(p.locator('.menu-row'), 'Öffnen');
  });
  await phone('Alt + J und Alt + D holen vom Home-Bildschirm die letzte App zurück', async (p) => {
    await start(p, 'calculator', 'settings');
    for (const key of ['KeyJ', 'KeyD']) {
      await p.keyboard.press('Alt+KeyM');
      await p.locator('body.home').waitFor();
      await p.keyboard.press('Alt+' + key);
      await front(p, 'settings');
    }
    await p.keyboard.press('Alt+KeyD');
    await p.locator('body.home').waitFor();
    await search(p, 'Home-Bildschirm');
    assert(await p.locator('body.home').count());
  });
  await phone('Suchen und der Strich am Rand sind 44 Pixel hoch und verdecken nichts', async (p) => {
    const height = (selector) =>
      p.locator(selector).evaluate((b) => {
        const r = b.getBoundingClientRect();
        let n = 0;
        for (let y = r.top - 30; y < Math.min(r.bottom + 30, innerHeight); y++)
          n += b.contains(document.elementFromPoint(r.x + r.width / 2, y));
        return n;
      });
    const pill = await height('.home-search');
    assert(pill >= 44 && pill < 47, 'Suchen ' + pill);
    const above = p.locator('.page [data-key]').last();
    assert(
      await above.evaluate((b) => {
        const r = b.getBoundingClientRect();
        return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    );
    await home(p, 'library');
    const line = await height('#homebar');
    assert(line >= 44, 'Strich ' + line);
    const [tabs, bar] = [
      await win(p, 'library').locator('.mini-tabs').boundingBox(),
      await p.locator('#homebar').boundingBox(),
    ];
    assert(tabs.y + tabs.height <= bar.y + 1);
    assert.equal(
      await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('.window'), [40, bar.y - 2]),
      true,
    );
  });
  finish();
});
