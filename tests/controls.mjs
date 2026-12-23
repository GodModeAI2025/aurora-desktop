import assert from 'node:assert/strict';
import { both, open, win, front, closing, shot, settled } from './utils.mjs';
import { btn, choice, confirm, session, dock, system, waitText, waitValue, restart } from './actions.mjs';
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

    // Mounted repositories. The answers of GitHub are made up.
    const listed = {
      konto: ['Eins', 'Zwei', 'Drei', 'Vier'],
      // Two programs of the catalogue live in the repository Leseplatz.
      godmodeai2025: ['SkillSafe', 'Leseplatz', 'Ganz neu'],
      k1: ['Links'],
      k2: ['Rechts'],
    };
    // In WebKit the service worker carries requests past c.route, so the page itself gets the answers.
    const answer = (listed) => {
      const real = window.fetch;
      const project = (owner, name) => ({
        html_url: 'https://github.com/' + owner + '/' + name.replace(' ', '-'),
        name,
        size: 5,
      });
      window.fetch = async (url, options) => {
        const { host, pathname } = new URL(url, location.href);
        if (host !== 'api.github.com') return real(url, options);
        const [kind, owner, name] = pathname.slice(1).split('/');
        return Response.json(
          kind === 'repos' ? project(owner, name) : listed[owner].map((n) => project(owner, n)),
        );
      };
    };
    await c.addInitScript(answer, listed);
    await p.evaluate(answer, listed);
    const ask = async (page, address) => {
      await btn(win(page, 'library'), 'source').click();
      await page.locator('dialog[open] input').fill(address);
    };
    const mounted = (page, path) => waitText(win(page, 'library').locator('h1'), 'github · ' + path);
    const names = (page) => win(page, 'library').locator('.sources button').allInnerTexts();
    for (const [address, count] of [
      ['konto', 4],
      ['https://github.com/konto/Eins', 1],
      ['godmodeai2025', 3],
    ]) {
      await ask(p, address);
      await confirm(p);
      await mounted(p, address.replace('https://github.com/', ''));
      await waitText(lib.locator('.source-bar'), count + ' Projekt');
      assert.equal(await lib.locator('.app-cell').count(), count, address);
    }
    await log('Quelle zeigt ihre Projekte, auch wenn sie im Katalog oder in einer anderen Quelle stehen');
    const q = await c.newPage();
    q.setDefaultTimeout(4800);
    await q.goto(url);
    await q.waitForSelector('body[data-ready=true]');
    await settled(q);
    const id = (name) => 'github.com/konto/' + name,
      prefs = () => p.evaluate(() => JSON.parse(localStorage['aurora.1.prefs']));
    const elsewhere = (v) => {
      const { columns, pins, quick, groups } = v;
      localStorage.setItem('aurora.1.prefs', JSON.stringify(v));
      localStorage.setItem('aurora.1.desk', JSON.stringify({ columns, pins, quick, groups }));
    };
    await q.evaluate(elsewhere, {
      ...(await prefs()),
      pins: ['schachsalon', id('Zwei')],
      quick: [id('Zwei')],
      history: [id('Drei'), 'calculator'],
      groups: [{ name: 'Team', apps: [id('Vier')] }],
    });
    await dock(p, id('Zwei')).waitFor();
    const before = await prefs(),
      sources = await names(p);
    await lib.locator('.sources button').first().click();
    await btn(lib, 'unmount').click();
    await dock(p, id('Zwei')).waitFor({ state: 'detached' });
    assert.equal((await names(p)).length, 2);
    await p.locator('#notices').getByText('Rückgängig').click();
    await dock(p, id('Zwei')).waitFor();
    assert.deepEqual([await prefs(), await names(p)], [before, sources]);
    await log('Aushängen und Rückgängig bringt Dock, Verknüpfung, Gruppe und Verlauf zurück');
    await ask(p, 'k1');
    await ask(q, 'k2');
    await confirm(q);
    await mounted(q, 'k2');
    await confirm(p);
    await mounted(p, 'k1');
    const all = [...sources, 'github · k2', 'github · k1'];
    await win(q, 'library').locator('.sources').getByText('github · k1').waitFor();
    assert.deepEqual([await names(p), await names(q)], [all, all]);
    // This is how a tab with Aurora 1.1.1 saves. It knows nothing of mounted repositories.
    await q.evaluate(() => {
      const { sites, engine, apart } = JSON.parse(localStorage['aurora.1.web']);
      localStorage.setItem('aurora.1.web', JSON.stringify({ sites, engine, apart }));
    });
    await q.close();
    await restart(p);
    assert.deepEqual(await names(p), all);
    await log('Einhängen in zwei Tabs zugleich, ein Tab mit älterer Fassung löscht nichts');
    const focused = () => p.evaluate(() => ({ ...document.activeElement.dataset }));
    await lib.locator('.sources button').first().focus();
    await p.keyboard.press('Enter');
    await mounted(p, 'konto');
    assert.equal((await focused()).section, 'repo:https://github.com/konto');
    await btn(lib, 'refresh').focus();
    await p.keyboard.press('Enter');
    await waitText(p.locator('#notices'), 'Liste aktualisiert');
    assert.equal((await focused()).do, 'refresh');
    await p.evaluate(() => (location.hash = 'app=library&section=page'));
    await waitText(lib.locator('h1'), 'GitHub');
    await log('Tastaturfokus bleibt in der Seitenleiste, der alte Link auf Projektseiten führt zu GitHub');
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
