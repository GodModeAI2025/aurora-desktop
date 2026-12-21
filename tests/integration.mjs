import assert from 'node:assert/strict';
import { both, open, front, win, shot, settled, save, closing } from './utils.mjs';
import { btn, confirm, dock, download, session, waitText, waitValue, system, restart } from './actions.mjs';
const target = 'https://godmodeai2025.github.io/aurora-desktop/';
await both(async (browser, name, url) =>
  session(browser, name, url + '#app=qr-studio', async ({ p, log }) => {
    const w = win(p, 'qr-studio'),
      qr = w.frameLocator('iframe'),
      field = qr.locator('#f-url');
    await waitText(qr.locator('#imageTitle'), 'Papageitaucher');
    await field.fill(target);
    await qr.locator('#status[data-state=ok]').waitFor();
    await btn(w, 'min').click();
    await w.waitFor({ state: 'hidden' });
    await dock(p, 'qr-studio').click();
    await front(p, 'qr-studio');
    await waitValue(field, target);
    await btn(w, 'close').click();
    await p.locator('dialog[open] [data-do=cancel]').click();
    await waitValue(field, target);
    const png = await download(p, () => qr.locator('#download').click());
    assert.equal(png.buffer.subarray(1, 4).toString(), 'PNG');
    await save(name + '-bildcode.png', png.buffer);
    await shot(p, name + '-qr');
    await log(
      'QR Studio per Direktlink mit eigenem Bild gestartet, Eingabe nach Minimieren und Abbruch erhalten, PNG gesichert',
      png.buffer.length,
    );
    await closing(p, w, true);
    const settings = win(p, 'settings');
    await open(p, 'settings');
    await settings.locator('button[data-wall=mint]').click();
    await settings.locator('select[data-pref=accent]').selectOption('teal');
    await settings.locator('[data-section=spaces]').click();
    await settings.locator('input[name=s1]').fill('Gestaltung');
    await settings.getByText('Namen sichern').click();
    await btn(settings, 'group').click();
    const d = p.locator('dialog[open]');
    await d.locator('input[name=name]').fill('Kalkulation');
    for (const id of ['calculator', 'terminal']) await d.locator('input[value="' + id + '"]').check();
    await confirm(p);
    await p.goto(url);
    await restart(p);
    assert.deepEqual(
      await p.evaluate(() => [
        document.documentElement.dataset.wall,
        document.documentElement.dataset.accent,
      ]),
      ['mint', 'teal'],
    );
    await open(p, 'settings');
    await settings.locator('[data-section=spaces]').click();
    assert.equal(await settings.locator('input[name=s1]').inputValue(), 'Gestaltung');
    await btn(settings, 'start').click();
    await settled(p);
    assert(await win(p, 'calculator').isVisible());
    assert(await win(p, 'terminal').isVisible());
    await system(p, 'spaces').click();
    assert.equal(await p.locator('.spacebar button[data-index="1"] span').textContent(), 'Gestaltung');
    await shot(p, name + '-gruppe');
    await log('Hintergrund, Akzent, Schreibtischname und App-Gruppe nach Neustart');
  }),
);
