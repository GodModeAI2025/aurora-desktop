import assert from 'node:assert/strict';
import { both, save, setup, open, win, front, closing, search, shot } from './utils.mjs';
import {
  btn,
  session,
  confirm,
  choice,
  dock,
  documentRow,
  row,
  waitText,
  waitValue,
  download,
  upload,
  restart,
} from './actions.mjs';
import { zipSync, strToU8, unzipSync } from 'fflate';
const red = '# Erste Fassung\r\n\r\nÄpfel und 🍊.\r\n',
  blue = '# Zweite Fassung\r\n\r\n**Birnen** und mehr.\r\n';
const lf = (text) => text.replaceAll('\r\n', '\n');
const payload = (name, mimeType, buffer) => ({ name, mimeType, buffer: Buffer.from(buffer) });
const zip = zipSync({
  'Heft/Text.md': strToU8(red),
  'Heft/Bytes.bin': new Uint8Array([0, 2, 9, 0, 131, 255]),
});
const bin = Buffer.from([0, 15, 3, 179, 128, 255, 1, 7]);
const content = [
  payload('Beispiel.md', 'text/markdown', red),
  payload('Daten.bin', 'application/octet-stream', bin),
  payload('Mappe.zip', 'application/zip', zip),
];
async function importFiles(p, w) {
  await btn(w, 'new').click();
  await upload(p, () => choice(p, 'Dateien importieren'), content);
  await documentRow(w, 'Beispiel.md').waitFor();
}
async function grab(p, item, title = 'Herunterladen') {
  await btn(item, 'more').click();
  return download(p, () => choice(p, title));
}
async function backup(p, include = false) {
  const w = await open(p, 'transfer');
  await w.locator('[name=apps]').setChecked(include);
  return download(p, () => btn(w, 'save').click());
}
async function restore(p, f, include) {
  const w = await open(p, 'transfer');
  await upload(p, () => btn(w, 'load').click(), payload(f.name, 'application/json', f.buffer));
  if (include) await p.locator('dialog[open] [name=apps]').check();
  await confirm(p);
  await waitText(w.locator('[data-done]'), 'Import abgeschlossen');
}
await both(
  async (browser, name, url) =>
    session(browser, name, url, async ({ p, c, log }) => {
      const fm = await open(p, 'files'),
        file = 'Beispiel.md';
      await importFiles(p, fm);
      assert.deepEqual((await grab(p, documentRow(fm, file))).buffer, Buffer.from(red));
      assert.deepEqual((await grab(p, documentRow(fm, 'Daten.bin'))).buffer, bin);
      await log('Text mit CRLF und Binärdaten bytegleich importiert und ausgegeben');
      await documentRow(fm, 'Mappe.zip').locator('.entry').click();
      const viewer = await front(p, 'viewer');
      await waitText(viewer.locator('.archive'), 'Heft/Text.md');
      await viewer.getByText('Archiv entpacken').click();
      const tree = await front(p, 'files'),
        folder = row(tree, '/Dokumente/Mappe/Heft');
      const contents = unzipSync((await grab(p, folder, 'ZIP herunterladen')).buffer);
      const items = Object.entries(contents).filter(([key]) => !key.endsWith('/'));
      assert.equal(items.length, 2);
      assert.deepEqual(
        Buffer.from(items.find(([key]) => key.endsWith('Bytes.bin'))[1]),
        Buffer.from([0, 2, 9, 0, 131, 255]),
      );
      assert.equal(Buffer.from(items.find(([key]) => key.endsWith('Text.md'))[1]).toString(), red);
      await closing(p, tree);
      await closing(p, viewer);
      await log(
        'ZIP-Vorschau, Auspacken und beide Dateien nach erneuter Archivierung',
        Object.keys(contents),
      );
      await documentRow(fm, file).locator('.entry').click();
      let ed = win(p, 'editor'),
        field = ed.locator('textarea');
      await waitValue(field, lf(red));
      await field.fill(blue);
      await waitText(ed.locator('.save-state'), 'Gesichert');
      await btn(ed, 'split').click();
      await waitText(ed.locator('.markdown strong'), 'Birnen');
      await btn(ed, 'goal').click();
      await p.locator('dialog[open] input[name=n]').fill('10');
      await confirm(p);
      await waitText(ed.locator('.track-goal'), '50 %');
      await shot(p, name + '-editor');
      await btn(ed, 'history').click();
      assert.equal(await p.locator('dialog[open] pre').textContent(), red);
      await confirm(p);
      await waitValue(field, lf(red));
      await waitText(ed.locator('.save-state'), 'Gesichert');
      await btn(ed, 'history').click();
      assert.equal(await p.locator('dialog[open] pre').textContent(), blue);
      await confirm(p);
      await waitValue(field, lf(blue));
      await waitText(ed.locator('.save-state'), 'Gesichert');
      await btn(ed, 'more').click();
      assert.equal((await download(p, () => choice(p, 'Herunterladen'))).buffer.toString(), blue);
      await log('Wortziel, Markdown, zweimal wiederhergestellt und CRLF erhalten');
      await closing(p, ed);
      await btn(documentRow(fm, file), 'more').click();
      await choice(p, 'In den Papierkorb');
      await documentRow(fm, file).waitFor({ state: 'detached' });
      await dock(p, 'trash').click();
      const trash = await front(p, 'files');
      await row(trash, '/Papierkorb/' + file)
        .locator('.entry')
        .click();
      await choice(p, 'Wiederherstellen');
      await row(trash, '/Papierkorb/' + file).waitFor({ state: 'detached' });
      await restart(p);
      await search(p, file);
      await waitValue(field, lf(blue));
      await log('Papierkorb, Rückkehr und erneutes Öffnen');
      const tab = await c.newPage();
      tab.setDefaultTimeout(7500);
      await tab.goto(url, { waitUntil: 'domcontentloaded' });
      await tab.waitForSelector('body[data-ready=true]');
      await search(tab, file);
      const remote = win(tab, 'editor'),
        other = remote.locator('textarea');
      await waitValue(other, lf(blue));
      await field.fill('Übernehmen aus A');
      await waitValue(other, 'Übernehmen aus A');
      await other.fill('Zurück aus B');
      await waitValue(field, 'Zurück aus B');
      await log('Derselbe Text synchronisiert in beiden Richtungen ohne Reload');
      const one = 'Entwurf links',
        two = 'Entwurf rechts';
      await Promise.all([field.fill(one), other.fill(two)]);
      await waitText(ed.locator('.save-state'), 'Gesichert');
      await waitText(remote.locator('.save-state'), 'Gesichert');
      const f = await backup(p),
        snap = JSON.parse(f.buffer);
      assert.deepEqual(
        snap.files
          .filter((f) => f.path.endsWith(file))
          .map((f) => f.data)
          .sort(),
        [one, two].sort(),
      );
      await tab.close();
      assert.equal(snap.apps.length, 0);
      assert.equal(snap.format, 'aurora-desktop');
      assert.deepEqual(Buffer.from(snap.files.find((f) => f.path.endsWith('Daten.bin')).data, 'base64'), bin);
      await save(name + '-backup.json', f.buffer);
      await log('Gleichzeitige Eingaben bleiben als getrennte Texte in der Sicherung', f.name);
      const fresh = await setup(browser, url);
      const q = fresh.p;
      await restore(q, f, false);
      await restart(q);
      const explorer = await open(q, 'files');
      assert.deepEqual((await grab(q, documentRow(explorer, 'Daten.bin'))).buffer, bin);
      const original = await grab(q, documentRow(explorer, file)),
        draft = await grab(q, documentRow(explorer, 'Entwurf ' + file));
      assert.deepEqual([original.buffer.toString(), draft.buffer.toString()].sort(), [one, two].sort());
      await log('Import in ein zweites Profil, beide Texte und Binärdatei erneut exportiert');
      await restore(q, f, false);
      const after = JSON.parse((await backup(q)).buffer);
      assert.equal(after.files.filter((f) => f.data === one || f.data === two).length, 4);
      await log('Zweiter Import bewahrt gleichnamige Dateien');
      assert.deepEqual(fresh.errors, []);
      await fresh.c.close();
    }),
  undefined,
);
