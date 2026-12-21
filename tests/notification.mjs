// Deliberately suppress only the passive refresh triggers in the reader.
// Writer, IndexedDB, export action and downloaded JSON use the real implementation.
import assert from 'node:assert/strict';
import { both, open, setup, save, front } from './utils.mjs';
import { btn, download, waitText } from './actions.mjs';

await both(async (browser, name, url) => {
  const { c, p, errors } = await setup(browser, url);
  const reader = await c.newPage();
  reader.setDefaultTimeout(7500);
  await reader.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
    const schedule = window.setInterval.bind(window);
    window.setInterval = (callback, ms, ...args) => (ms === 2500 ? 0 : schedule(callback, ms, ...args));
    window.addEventListener('focus', (e) => {
      if (e.target === window) e.stopImmediatePropagation();
    });
    document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation());
  });
  await reader.goto(url + '#app=transfer', { waitUntil: 'domcontentloaded' });
  const transfer = await front(reader, 'transfer');
  const before = await transfer.locator('[data-totals]').textContent();
  const edit = await open(p, 'editor');
  const token = 'Zweiter Tab – gesicherte Zeile ' + name;
  await edit.locator('textarea').fill(token);
  await waitText(edit.locator('.save-state'), 'Gesichert');
  const pending = await transfer.locator('[data-totals]').textContent();
  assert.equal(pending, before);
  const file = await download(reader, () => btn(transfer, 'save').click());
  const payload = JSON.parse(file.buffer);
  const hits = payload.files.filter((f) => f.data === token);
  const current = await transfer.locator('[data-totals]').textContent();
  const summary = { before, pending, current, hits: hits.length, errors };
  await save(name + '-abgleich.json', summary);
  console.log(name, summary);
  assert.equal(hits.length, 1);
  assert.notEqual(current, before);
  assert.deepEqual(errors, []);
  await c.close();
});
