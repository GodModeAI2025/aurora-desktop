import assert from 'node:assert/strict';
import { both, open, win, front, closing, shot, settled } from './utils.mjs';
import { btn, choice, session, dock, system, waitText, waitValue, restart } from './actions.mjs';
await both(async (browser, name, url) =>
  session(browser, name, url, async ({ p, c, log }) => {
    const lib = win(p, 'library'),
      tile = (k) => lib.locator('[data-launch="' + k + '"]');
    await tile('invoice-finance-book').dragTo(dock(p, 'qr-studio'));
    const keys = () => p.locator('#dock button').evaluateAll((a) => a.map((b) => b.dataset.key));
    const order = await keys();
    assert.equal(order[order.indexOf('qr-studio') - 1], 'invoice-finance-book');
    await tile('leselicht').dragTo(p.locator('#stage'), { targetPosition: { x: 50, y: 110 } });
    const desktop = p.locator('#shortcuts [data-key=leselicht]');
    await desktop.waitFor();
    await restart(p);
    await desktop.waitFor();
    assert.deepEqual(await keys(), order);
    await log('Ziehen ins Dock und auf den Schreibtisch, Positionen nach Neustart');
    await dock(p, 'invoice-finance-book').click({ button: 'right' });
    await choice(p, 'Aus dem Dock lösen');
    assert(!(await keys()).includes('invoice-finance-book'));
    await desktop.click({ button: 'right' });
    await choice(p, 'Verknüpfung entfernen');
    await desktop.waitFor({ state: 'detached' });
    await btn(lib, 'rows').click();
    await lib.locator('input:visible[type=search]').fill('KryptoTresor');
    assert.equal(await lib.locator('[data-launch]').count(), 1);
    await tile('password-vault-local').focus();
    await p.keyboard.press('Shift+F10');
    await p.keyboard.press('End');
    await p.keyboard.press('Enter');
    const details = p.locator('dialog[open]');
    await waitText(details, 'KryptoTresor');
    assert.equal(
      await details.locator('a[href^="https://github.com/"]').getAttribute('href'),
      'https://github.com/GodModeAI2025/password-vault-local',
    );
    await p.keyboard.press('Escape');
    // Projects without an app page are found from „Alle Programme“ too.
    await lib.locator('input:visible[type=search]').fill('PodStudio');
    await lib.locator('.app-open', { hasText: 'PodStudio' }).first().waitFor();
    await lib.locator('input:visible[type=search]').fill('');
    await btn(lib, 'tiles').click();
    await dock(p, 'browser').click({ button: 'right' });
    await choice(p, 'Informationen');
    assert(!(await details.locator('[data-do=pin]').isVisible()), 'Fester Platz im Dock');
    await p.keyboard.press('Escape');
    await log('Kontextmenüs, Listenansicht, Suchfeld, Tastatur und GitHub-Link');
    await system(p, 'view').click();
    await choice(p, 'Größere Schrift');
    assert(await p.locator('html.large-type').count());
    await shot(p, name + '-gross');
    await p.keyboard.press('Alt+d');
    await lib.waitFor({ state: 'hidden' });
    await p.keyboard.press('Alt+d');
    await front(p, 'library');
    await system(p, 'view').click();
    await choice(p, 'Größere Schrift');
    await log('Größere Schrift und Schreibtisch ein- und ausblenden');
    await c.route('https://aurora.test/**', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<p>Modellseite ' + new URL(r.request().url()).pathname + '</p>',
      }),
    );
    const w = await open(p, 'browser'),
      field = w.locator('input');
    for (const path of ['/seite1', '/seite2']) {
      await field.fill('https://aurora.test' + path);
      await field.press('Enter');
      await waitText(w.frameLocator('iframe:not(.web-probe)').locator('p'), path);
    }
    await btn(w, 'back').click();
    await waitText(w.frameLocator('iframe:not(.web-probe)').locator('p'), '/seite1');
    await btn(w, 'next').click();
    await waitText(w.frameLocator('iframe:not(.web-probe)').locator('p'), '/seite2');
    await waitValue(field, 'https://aurora.test/seite2');
    await closing(p, w);
    await log('Browser mit zwei lokalen Testantworten, Zurück und Vorwärts');
    const apps = ['calculator', 'terminal', 'MDDIFF', 'files'];
    for (const id of apps) await open(p, id);
    await system(p, 'view').click();
    await choice(p, 'Fenster anordnen');
    await settled(p);
    const visible = p.locator('.window:visible');
    assert.equal(await visible.count(), 4);
    const rects = [];
    for (const window of await visible.all()) rects.push(await window.boundingBox());
    assert(!(await win(p, 'calculator').isVisible()));
    for (const a of rects)
      for (const b of rects)
        if (a !== b)
          assert(
            a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
          );
    await shot(p, name + '-viertel');
    await system(p, 'spaces').click();
    await settled(p);
    assert.equal(await p.locator('.overview-item').count(), 5);
    await shot(p, name + '-uebersicht');
    await p.locator('.overview-item').filter({ hasText: 'Rechner' }).click();
    await front(p, 'calculator');
    await log('Vier Fenster ohne Überschneidung, fünftes über Übersicht wieder erreichbar', rects);
  }),
);
