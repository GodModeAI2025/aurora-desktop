// Deliberate renderer crash in a disposable Playwright Chromium context only.
import assert from 'node:assert/strict';
import { both, setup, open, front, search, shot, save, settled } from './utils.mjs';
import { waitText, waitValue, download, btn, restart } from './actions.mjs';
await both(async (browser, name, url) => {
  const { p, c, errors } = await setup(browser, url);
  const proof = {};
  const log = async (k) => {
    console.log(name, k);
    await save(name + '.json', proof);
  };
  const text = 'Sicherung – nach bestätigtem Schreiben. 137';
  const w = await open(p, 'editor');
  await w.locator('textarea').fill(text);
  await waitText(w.locator('.save-state'), 'Gesichert');
  proof.name = await w.locator('.window-name').textContent();
  if (name !== 'webkit') {
    const cdp = await c.newCDPSession(p);
    const crash = p.waitForEvent('crash');
    cdp.send('Page.crash').catch(() => {});
    await crash;
    await p.close();
    proof.crash = true;
    await log('Absturz des Test-Tabs bestätigt');
  } else {
    await p.close();
    proof.normalClose = true;
  }
  const next = await c.newPage();
  next.setDefaultTimeout(7500);
  await next.goto(url);
  await next.waitForSelector('body[data-ready=true]');
  await search(next, proof.name);
  await waitValue((await front(next, 'editor')).locator('textarea'), text);
  proof.persisted = true;
  await log('Dokument nach Wiederöffnung geprüft');
  if (name !== 'webkit') {
    await next.waitForFunction(() => navigator.serviceWorker?.controller);
    proof.offline = await next.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return {
        scope: reg.scope,
        active: reg.active.state,
        cache: (await caches.keys()).filter((k) => k.startsWith('aurora-desktop-')),
      };
    });
    assert.equal(proof.offline.cache.length, 1);
    await c.setOffline(true);
    await restart(next);
    await next.waitForFunction(() => !navigator.onLine);
    await search(next, proof.name);
    const e = await front(next, 'editor');
    await waitValue(e.locator('textarea'), text);
    await e.locator('textarea').fill('Offline bearbeitet');
    await waitText(e.locator('.save-state'), 'Gesichert');
    const off = await open(next, 'qr-studio');
    await waitText(off.locator('.empty'), 'Gerade offline');
    assert.equal(await off.locator('iframe').count(), 0);
    await shot(next, name + '-offline');
    await restart(next);
    await search(next, proof.name);
    await waitValue((await front(next, 'editor')).locator('textarea'), 'Offline bearbeitet');
    proof.offline.edited = true;
    await log('Ohne Netzwerk neu geladen, bearbeitet und erneut geöffnet');
  }
  assert.deepEqual(errors, []);
  await c.close();
  const temp = await browser.newContext({ locale: 'de-DE' });
  await temp.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  const q = await temp.newPage();
  q.setDefaultTimeout(4800);
  await q.goto(url);
  await q.waitForSelector('body[data-ready=true]');
  await settled(q);
  await waitText(q.locator('.notice'), 'Browserspeicher fehlt');
  const tmp = await open(q, 'editor');
  await tmp.locator('textarea').fill('Flüchtige Daten');
  await waitText(tmp.locator('.save-state'), 'Nur in diesem Tab');
  const backup = await open(q, 'transfer');
  const ds = JSON.parse((await download(q, () => btn(backup, 'save').click())).buffer);
  assert(ds.files.some((f) => f.data === 'Flüchtige Daten'));
  await restart(q);
  const manager = await open(q, 'files');
  assert.equal(await manager.locator('[data-file="/Dokumente/' + proof.name + '"]').count(), 0);
  proof.noStore = { warning: true, export: true, temporary: true };
  await log('Ersatzbetrieb ohne IndexedDB warnt und lässt den Export zu');
  await temp.close();
});
