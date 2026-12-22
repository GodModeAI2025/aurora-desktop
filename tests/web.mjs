import assert from 'node:assert/strict';
import { both, front, setup, settled, shot, win } from './utils.mjs';
import { btn, choice, dock, restart, system, waitText, waitValue } from './actions.mjs';

await both(async (browser, name, url) => {
  const { p, c, errors } = await setup(browser, url, { reducedMotion: 'reduce' });
  const seen = [],
    told = new Set();
  await c.route(/^https:\/\//, (r) => {
    const u = new URL(r.request().url());
    seen.push(u.href);
    if (r.request().headers().referer?.startsWith(new URL(url).origin)) told.add(u.host);
    if (u.pathname === '/heim')
      return r.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace('${url}#app=calculator')</script>`,
      });
    r.fulfill({
      headers: {
        'content-type': 'text/html',
        ...(u.host === 'sperre.test' && { 'content-security-policy': "frame-ancestors 'self'" }),
      },
      body: `<!doctype html><p>${u.host}${u.pathname}${u.search}</p><a href="https://ziel.test/neu" target="_blank">neu</a><script>
        let s; try { localStorage.setItem('a', '1'); s = localStorage.a } catch { s = 'gesperrt' }
        let t; try { t = parent.document.title } catch { t = 'getrennt' }
        document.body.append(s + ' ' + t)</script>`,
    });
  });
  await dock(p, 'browser').click();
  const w = await front(p, 'browser'),
    field = w.locator('.web-address input'),
    page = w.frameLocator('.web-pane:visible iframe:not(.web-probe)');
  assert.equal(seen.length, 0, 'Die Startseite lädt nichts aus dem Netz');
  const visit = async (text) => {
    await field.fill(text);
    await field.press('Enter');
  };
  await visit('seite.test/a');
  await waitText(page.locator('p'), 'seite.test/a');
  await waitText(page.locator('body'), '1 getrennt');
  await visit('zwei Wörter');
  await waitText(page.locator('p'), 'www.bing.com/search?q=zwei%20W%C3%B6rter');
  const link = c.waitForEvent('page');
  await page.locator('a').click();
  const opened = await link;
  await opened.waitForURL('https://ziel.test/neu');
  assert.equal(await opened.evaluate(() => window.opener), null);
  await opened.close();
  await btn(w, 'back').click();
  await waitValue(field, 'https://seite.test/a');
  await visit('javascript:alert(1)');
  await waitText(p.locator('#notices'), 'Verwende eine Webadresse');
  await p.locator('#notices [data-do=dismiss]').click();
  await visit('name:geheim@seite.test');
  await waitText(p.locator('#notices'), 'Zugangsdaten');
  await p.locator('#notices [data-do=dismiss]').click();
  assert(!seen.some((u) => u.includes('geheim')));
  // YouTube's player needs to know the site around it, its own page needs a window.
  await visit('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await waitText(page.locator('p'), 'www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
  assert.equal(
    await w.locator('.web-pane:visible iframe:not(.web-probe)').evaluate((f) => f.referrerPolicy),
    'strict-origin',
  );
  const video = c.waitForEvent('page');
  await btn(w, 'apart').click();
  await (await video).waitForURL('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  await (await video).close();
  // A deep link into an own project stays a page. Half a small screen leaves room for the address.
  await visit('https://godmodeai2025.github.io/qr-studio/unterseite');
  await waitText(page.locator('p'), 'godmodeai2025.github.io/qr-studio/unterseite');
  assert.equal(await win(p, 'qr-studio').count(), 0);
  await p.setViewportSize({ width: 1024, height: 768 });
  await w.locator('.titlebar').click({ position: { x: 90, y: 12 } });
  await p.keyboard.press('Shift+Alt+ArrowLeft');
  await settled(p);
  assert((await field.boundingBox()).width > 300, 'Adressfeld im halben Fenster');
  await shot(p, name + '-halb');
  await p.keyboard.press('Shift+Alt+Backspace');
  await p.setViewportSize({ width: 1360, height: 850 });
  console.log(name, 'Adresse, Suche, Zurück, Links in neuem Tab, Seite vom Schreibtisch getrennt');

  // A page that leads to Aurora's own address must not touch the desktop.
  await visit('seite.test/heim');
  await w.locator('.web-pane:visible iframe:not([sandbox*=same-origin])').waitFor();
  await btn(w, 'add').click();
  await waitText(w.locator('.web-tabs'), 'Startseite');
  const popup = c.waitForEvent('page');
  await visit('github.com/probe');
  const own = await popup;
  await own.waitForURL('https://github.com/probe');
  assert.equal(await own.evaluate(() => window.opener), null);
  await own.close();
  await waitText(w.locator('.web-pane:visible'), 'öffnet in einem eigenen Fenster');
  await btn(w, 'force').click();
  await waitText(page.locator('p'), 'github.com/probe');
  // An unknown site that stays blank is remembered.
  await btn(w, 'add').click();
  await visit('leer.test');
  const blank = c.waitForEvent('page');
  await btn(w, 'remember').click();
  await (await blank).close();
  await waitText(w.locator('.web-pane:visible'), 'leer.test öffnet in einem eigenen Fenster');
  console.log(
    name,
    'Weiterleitung auf die eigene Adresse verliert Rechte, gesperrte Seiten im eigenen Fenster',
  );

  await visit('merken.test/x');
  await waitText(page.locator('p'), 'merken.test/x');
  await btn(w, 'star').click();
  await p.locator('dialog[open] input').fill('Merkseite');
  await p.locator('dialog[open] [type=submit]').click();
  assert.equal(await btn(w, 'star').getAttribute('aria-pressed'), 'true');
  await shot(p, name + '-tabs');
  assert.equal(await w.locator('[data-tab]').count(), 3);
  // Closing a tab keeps the keyboard in the browser.
  await btn(w, 'add').click();
  await w.getByRole('button', { name: 'Startseite schließen' }).focus();
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.tab), '2');
  // A refusal nobody knew about is noticed, and the page still opens.
  await btn(w, 'add').click();
  const refused = c.waitForEvent('page');
  await visit('sperre.test/x#teil');
  await (await refused).waitForURL('https://sperre.test/x#teil');
  await (await refused).close();
  await waitText(w.locator('.web-pane:visible'), 'Innerhalb von Aurora lässt sich die Seite nicht anzeigen');
  assert(!(await p.evaluate(() => localStorage['aurora.1.web'] || '')).includes('sperre.test'));
  await btn(w, 'force').click();
  await w.locator('.web-pane:visible iframe').waitFor();
  assert.equal(await w.locator('.web-probe').count(), 0, 'Trotzdem versuchen prüft nicht noch einmal');
  await btn(w, 'add').click();
  await visit('sperre.test/y');
  await w.locator('.web-pane:visible iframe').waitFor();
  await w.getByRole('button', { name: 'sperre.test schließen' }).last().click();
  assert.deepEqual([...told], ['www.youtube-nocookie.com'], 'Nur der Player erfährt Auroras Adresse');
  // The session is saved with every step, not only on leaving. An older Aurora in another tab writes
  // settings without favourites.
  assert(await p.evaluate(() => localStorage['aurora.1.session'].includes('merken.test/x')));
  await p.evaluate(() => {
    const { sites, engine, apart, ...old } = JSON.parse(localStorage['aurora.1.prefs']);
    localStorage['aurora.1.prefs'] = JSON.stringify(old);
  });
  await restart(p);
  await dock(p, 'browser').click();
  const empty = await (await front(p, 'browser')).getAttribute('id');
  await system(p, 'window').click();
  await choice(p, 'Letzte Sitzung öffnen');
  await p.locator('dialog[open] [type=submit]').click();
  const back = await front(p, 'browser');
  assert.deepEqual(
    (await back.locator('[data-tab]').allInnerTexts()).map((t) => t.trim()),
    ['seite.test', 'github.com', 'merken.test', 'sperre.test'],
  );
  await waitText(
    back.locator('.web-pane:visible'),
    'Innerhalb von Aurora lässt sich die Seite nicht anzeigen',
  );
  assert.equal(c.pages().length, 1, 'Eine Sitzung öffnet keine Fenster von allein');
  assert.equal(await p.locator('.window[data-app=browser]').count(), 2, 'Offene Tabs bleiben, wie sie sind');
  await p.locator('#' + empty + ' .traffic [data-do=close]').evaluate((b) => b.click());
  await btn(back, 'add').click();
  await waitText(back.locator('.web-pane:visible .web-sites'), 'Merkseite');
  await waitText(back.locator('.web-pane:visible .web-recent'), 'merken.test');
  await shot(p, name + '-startseite');
  await btn(back, 'forget').click();
  assert.equal(await back.locator('.web-recent').count(), 0);
  assert.equal(await p.evaluate(() => localStorage['aurora.1.web.recent']), '[]');
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage['aurora.1.web']).apart), []);
  assert.equal(await p.evaluate(() => document.activeElement.name), 'url');
  await back
    .locator('.web-pane:visible [data-site]')
    .filter({ hasText: 'Merkseite' })
    .click({ button: 'right' });
  await choice(p, 'Entfernen');
  assert.equal(await back.locator('[data-site]').filter({ hasText: 'Merkseite' }).count(), 0);
  await back.locator('.web-pane:visible [data-engine]').focus();
  await back.locator('.web-pane:visible [data-engine]').selectOption('duck');
  await waitText(back.locator('.web-pane:visible'), 'eigenen Fenster');
  assert(await p.evaluate(() => document.activeElement.matches('[data-engine]')));
  // Own programs open as programs, with the rights they need.
  await visit2(back, 'https://godmodeai2025.github.io/qr-studio/');
  await front(p, 'qr-studio');
  await settled(p);
  assert.equal(await win(p, 'browser').count(), 1);
  assert.deepEqual(errors, []);
  console.log(name, 'Favorit, Verlauf, Sitzung mit drei Tabs, Suchdienst und eigene Programme');
  await c.close();
});
async function visit2(w, text) {
  const field = w.locator('.web-address input');
  await field.fill(text);
  await field.press('Enter');
}
