import assert from 'node:assert/strict';
import { both, front, open, settled, setup, win } from './utils.mjs';
import { btn, choice, confirm, dock, quiet, restart, steps, system, waitText } from './actions.mjs';

await both(async (browser, name, url) => {
  const { step, finish } = steps(name);
  const fresh = (text, run) =>
    step(text, async () => {
      const s = await setup(browser, url, { reducedMotion: 'reduce' });
      try {
        await run(s.p, s.c);
        assert.deepEqual(s.errors, []);
      } finally {
        await s.c.close();
      }
    });
  const project = 'https://github.com/konto/Eins',
    sources = [
      {
        url: 'https://github.com/konto',
        name: 'github · konto',
        items: [{ url: project, name: 'Eins', about: '', page: '' }],
      },
    ];
  await fresh('Projektseite aus einer alten Sitzung verschwindet nicht wortlos', async (p, c) => {
    await p.evaluate(() => {
      const at = { space: 0, mode: '', minimized: false, online: false };
      localStorage['aurora.1.session'] = JSON.stringify({
        space: 0,
        windows: [
          { ...at, app: 'Preistafel', rect: { x: 60, y: 40, w: 800, h: 500 } },
          { ...at, app: 'calculator', rect: { x: 90, y: 60, w: 348, h: 475 } },
          { ...at, app: 'editor', path: '/Dokumente/fort.md', rect: { x: 90, y: 60, w: 700, h: 475 } },
        ],
      });
      // The page writes its own session when it leaves.
      window.onpagehide = null;
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (!key.startsWith('aurora.1.session')) setItem.call(this, key, value);
      };
    });
    await restart(p);
    await system(p, 'window').click();
    await choice(p, 'Letzte Sitzung öffnen');
    await confirm(p);
    await win(p, 'calculator').waitFor();
    const notice = p.locator('.notice').filter({ hasText: 'Modellpreise' });
    await notice.waitFor();
    assert.match(await notice.innerText(), /eigenen Tab/);
    assert.match(await p.locator('#notices').innerText(), /fort\.md/);
    assert.equal(c.pages().length, 1);
  });
  await fresh('Ein Tab mit Fassung 1.1.1 löscht weder Spaltenansicht noch Favoriten', async (p, c) => {
    await p.evaluate((sources) => (localStorage['aurora.1.sources'] = JSON.stringify(sources)), sources);
    await restart(p);
    const id = 'github.com/konto/Eins';
    const w = await open(p, 'library');
    await w.locator('.sources button').first().click();
    await w.locator('[data-launch="' + id + '"]').click({ button: 'right' });
    await choice(p, 'Ins Dock legen');
    await dock(p, id).waitFor();
    await quiet(p);
    await w.locator('[data-launch="' + id + '"]').click({ button: 'right' });
    await choice(p, 'Auf den Schreibtisch');
    await btn(await open(p, 'files'), 'columns').click();
    const old = await c.newPage();
    await old.goto(new URL('sw.js', url).href);
    // This is how 1.1.1 saves. It drops what it does not know.
    await old.evaluate((id) => {
      const { columns, ...prefs } = JSON.parse(localStorage['aurora.1.prefs']);
      for (const key of ['pins', 'quick']) prefs[key] = prefs[key].filter((v) => v !== id);
      localStorage.setItem('aurora.1.prefs', JSON.stringify(prefs));
    }, id);
    await p.waitForTimeout(200);
    const check = async () => {
      assert.equal(await dock(p, id).count(), 1, 'Dock');
      assert.equal(await p.locator('#shortcuts [data-key="' + id + '"]').count(), 1, 'Verknüpfung');
    };
    await check();
    await restart(p);
    await check();
    await open(p, 'files');
    await win(p, 'files').locator('.columns').waitFor();
  });
  await fresh('Eine Liste, die nicht in den Speicher passt, wird als solche gemeldet', async (p) => {
    await p.evaluate((project) => {
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'aurora.1.sources') throw new DOMException('voll', 'QuotaExceededError');
        setItem.call(this, key, value);
      };
      window.fetch = async () => Response.json([{ html_url: project, name: 'Eins', size: 5 }]);
    }, project);
    const w = await open(p, 'library');
    await btn(w, 'source').click();
    await p.locator('dialog[open] input').fill('konto');
    await confirm(p);
    await waitText(p.locator('#notices'), 'zu groß');
    await waitText((await front(p, 'library')).locator('h1'), 'konto');
    await settled(p);
  });
  finish();
});
