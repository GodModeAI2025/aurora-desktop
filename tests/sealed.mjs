import assert from 'node:assert/strict';
import { Decrypter, Encrypter, generateHybridIdentity } from 'age-encryption';
import { both, setup, open, shot } from './utils.mjs';
import { btn, session, confirm, waitText, download, upload } from './actions.mjs';
const password = 'Birnbaum am 7. Hang',
  marker = 'Geheimnis-4711-Quitte';
const header = 'age-encryption.org/v1\n';
const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) });
// Straight to the library, past the code under test.
async function unseal(buffer, { pass, identity }) {
  const box = new Decrypter();
  if (pass) box.addPassphrase(pass);
  else box.addIdentity(identity);
  return Buffer.from(await box.decrypt(new Uint8Array(buffer))).toString();
}
const sheet = (p) => p.locator('dialog[open]').last();
const part = (p, k) => sheet(p).locator('[data-part=' + k + ']');
const error = (p, text) => waitText(sheet(p).locator('.form-error'), text);
const submit = (p) => sheet(p).locator('[type=submit]').click();
async function newPassword(p, first, second = first) {
  await sheet(p).locator('[name=first]').fill(first);
  await sheet(p).locator('[name=second]').fill(second);
  await submit(p);
}
const stored = (p) =>
  p.evaluate(async () => {
    const all = await indexedDB.databases(),
      out = [];
    for (const { name } of all) {
      const db = await new Promise((done) => (indexedDB.open(name).onsuccess = (e) => done(e.target.result)));
      for (const store of db.objectStoreNames)
        out.push(
          await new Promise(
            (done) =>
              (db.transaction(store).objectStore(store).getAll().onsuccess = (e) => done(e.target.result)),
          ),
        );
      db.close();
    }
    return JSON.stringify([out, { ...localStorage }, { ...sessionStorage }]);
  });
// Stands in for a folder on the device and keeps what gets written. The five minutes pass on demand.
const folder = () => {
  window.copies = [];
  const every = window.setInterval;
  window.setInterval = (run, time, ...rest) => {
    if (time === 300000) window.tick = run;
    return every(run, time, ...rest);
  };
  window.showDirectoryPicker = async () => ({
    name: 'Sicherungen',
    getFileHandle: async (name) => ({
      createWritable: async () => ({
        write: async (blob) =>
          window.copies.push([name, new TextDecoder('latin1').decode(await blob.arrayBuffer())]),
        close: async () => {},
      }),
    }),
  });
};
await both(async (browser, name, url) =>
  session(browser, name, url, async ({ p, log }) => {
    await p.addInitScript(folder);
    await p.reload();
    await p.waitForSelector('body[data-ready=true]');
    const files = await open(p, 'files');
    await btn(files, 'new').click();
    await upload(p, () => p.locator('.menu-row').filter({ hasText: 'Dateien importieren' }).click(), [
      file('Notiz.txt', marker),
    ]);
    await files.locator('[data-file="/Dokumente/Notiz.txt"]').waitFor();

    const w = await open(p, 'transfer'),
      state = w.locator('[data-lock]'),
      status = w.locator('[data-done]');
    const save = () => download(p, () => btn(w, 'save').click());
    await waitText(state, 'Aus.');
    const clear = await save();
    assert(clear.name.endsWith('.json') && JSON.parse(clear.buffer).files.some((f) => f.data === marker));
    await log('Ab Werk aus, die Sicherung bleibt eine lesbare JSON-Datei');

    await btn(w, 'lock').click();
    await waitText(sheet(p), 'Niemand kann sie zurückholen');
    await newPassword(p, 'zu kurz');
    await error(p, 'mindestens 12 Zeichen');
    await newPassword(p, password, password + '.');
    await error(p, 'stimmen nicht überein');
    await shot(p, name + '-verschluesseln');
    await sheet(p).locator('[data-do=cancel]').click();
    await waitText(state, 'Aus.');
    await btn(w, 'lock').click();
    await newPassword(p, password);
    await waitText(state, 'An, mit Kennwort');
    const began = Date.now(),
      sealed = await save();
    assert.match(sealed.name, /^Aurora-.+\.json\.age$/);
    assert(sealed.buffer.toString('latin1').startsWith(header + '-> scrypt '));
    assert(!sealed.buffer.includes(marker));
    const inside = JSON.parse(await unseal(sealed.buffer, { pass: password }));
    assert(inside.files.some((f) => f.data === marker));
    await waitText(status, 'verschlüsselt');
    assert(!(await stored(p)).includes(password), 'Das Kennwort liegt in keinem Speicher');
    await log('Mit Kennwort verschlüsselt, die Bibliothek age öffnet die Datei', Date.now() - began + ' ms');

    await btn(w, 'folder').click();
    await waitText(status, 'Kopie gespeichert · verschlüsselt');
    await btn(w, 'lock').click();
    await waitText(status, 'Verschlüsselung und regelmäßige Sicherung sind aus');
    await p.evaluate(() => window.tick());
    let copies = await p.evaluate(() => window.copies);
    assert.equal(copies.length, 1);
    await btn(w, 'folder').click();
    await waitText(status, 'Kopie gespeichert');
    await btn(w, 'lock').click();
    await newPassword(p, password);
    await waitText(state, 'An, mit Kennwort');
    await p.evaluate(() => window.tick());
    copies = await p.evaluate(() => window.copies);
    assert.deepEqual(
      copies.map(([n, text]) => [n.split('.json')[1], text.startsWith(header), text.includes(marker)]),
      [
        ['.age', true, false],
        ['', false, true],
        ['.age', true, false],
      ],
    );
    await btn(w, 'folder').click();
    await btn(w, 'lock').click();
    await waitText(status, 'wieder lesbar');
    await log('Ordner bekommt verschlüsselte Kopien, nach dem Ausschalten keine lesbaren ohne neue Auswahl');

    await btn(w, 'lock').click();
    await sheet(p).locator('[name=mode]').selectOption('people');
    await submit(p);
    await error(p, 'mindestens einen öffentlichen Schlüssel');
    await upload(p, () => btn(sheet(p), 'pick').click(), file('Falsch.txt', 'age1pq1kaputt'));
    await error(p, 'Falsch.txt');
    await btn(sheet(p), 'make').click();
    await newPassword(p, password);
    await waitText(sheet(p), 'Fingerabdruck');
    await submit(p);
    await error(p, 'Speichere zuerst beide Dateien');
    const secret = await download(p, () => part(p, 'secret').click()),
      open_ = await download(p, () => part(p, 'public').click());
    const print = await sheet(p).locator('code').textContent();
    assert(secret.name.endsWith('-geheim.age') && open_.name.endsWith('-oeffentlich.txt'));
    assert(secret.name.includes(print.slice(0, 4)) && open_.name.includes(print.slice(0, 4)));
    await submit(p);
    await waitText(sheet(p).locator('[data-people]'), print);
    await upload(p, () => btn(sheet(p), 'pick').click(), file(open_.name, open_.buffer));
    await p.waitForTimeout(300);
    assert.equal(await sheet(p).locator('[data-people] li').count(), 1, 'Kein Schlüssel doppelt');
    await btn(sheet(p), 'drop').click();
    assert.equal(await sheet(p).locator('[data-people] li').count(), 0);
    await upload(p, () => btn(sheet(p), 'pick').click(), file(open_.name, open_.buffer));
    await waitText(sheet(p).locator('[data-people]'), print);
    await shot(p, name + '-schluessel');
    await submit(p);
    await waitText(state, 'An, für 1 Schlüssel');
    const keyed = await save();
    assert(!keyed.buffer.includes(marker) && !keyed.buffer.toString('latin1').includes('-> scrypt'));
    const identity = (await unseal(secret.buffer, { pass: password })).match(/^AGE-SECRET-KEY-PQ-1\w+$/m)[0];
    assert((await unseal(keyed.buffer, { identity })).includes(marker));
    await log('Schlüsselpaar erstellt, Sicherung nur für diesen Schlüssel, age öffnet sie mit der Datei');

    const fresh = await setup(browser, url),
      q = fresh.p,
      t = await open(q, 'transfer');
    const before = await stored(q);
    const load = (f) => upload(q, () => btn(t, 'load').click(), file(f.name, f.buffer));
    const answer = async (text) => {
      await sheet(q).locator('[name=password]').fill(text);
      await submit(q);
    };
    await load(sealed);
    await answer(password + '!');
    await error(q, 'Das Kennwort stimmt nicht');
    assert.equal(await q.evaluate(() => document.activeElement.name), 'password');
    await sheet(q).locator('[data-do=cancel]').click();
    const broken = Buffer.from(sealed.buffer);
    broken[broken.length - 20] ^= 1;
    await load({ name: sealed.name, buffer: broken });
    await answer(password);
    await error(q, 'beschädigt');
    await sheet(q).locator('[data-do=cancel]').click();
    const box = new Encrypter();
    box.setPassphrase(password);
    const foreign = await box.encrypt((await generateHybridIdentity()) + '\n');
    await load(keyed);
    await answer(password);
    await error(q, 'geheime Schlüsseldatei');
    await upload(q, () => btn(sheet(q), 'key').click(), file('fremd.age', foreign));
    await answer(password);
    await error(q, 'für einen anderen Schlüssel');
    await sheet(q).locator('[data-do=cancel]').click();
    await load(sealed);
    await sheet(q).locator('[name=password]').fill(password);
    await q.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      d.querySelector('[type=submit]').click();
      d.querySelector('[data-do=cancel]').click();
    });
    await q.waitForTimeout(1500);
    assert.equal(await q.locator('dialog[open]').count(), 0, 'Abbruch während der Rechnung gilt');
    // The second tap of a double tap arrives while the tab is blocked. It must not import unseen files.
    // Without settings inside, the next dialog has its button in the same place.
    const small = { ...JSON.parse(clear.buffer), prefs: undefined },
      simple = new Encrypter();
    simple.setPassphrase(password);
    await load({ name: 'klein.age', buffer: await simple.encrypt(JSON.stringify(small)) });
    await sheet(q).locator('[name=password]').fill(password);
    const { x, y, width, height } = await sheet(q).locator('[type=submit]').boundingBox();
    const tap = () => q.mouse.click(x + width / 2, y + height / 2);
    const first = tap();
    await new Promise((done) => setTimeout(done, 90));
    await Promise.all([first, tap()]);
    await waitText(sheet(q), 'Bestand ergänzen?');
    await q.waitForTimeout(400);
    await sheet(q).locator('[data-do=cancel]').click();
    assert.equal(await stored(q), before);
    await log('Falsches Kennwort, Schaden, fremder Schlüssel und Abbruch ändern nichts');

    for (const [f, key] of [
      [sealed, null],
      [keyed, secret],
    ]) {
      await load(f);
      if (key) await upload(q, () => btn(sheet(q), 'key').click(), file(key.name, key.buffer));
      await answer(password);
      await waitText(sheet(q), 'Bestand ergänzen?');
      await confirm(q);
      await waitText(t.locator('[data-done]'), 'Import abgeschlossen');
    }
    assert((await stored(q)).split(marker).length > 2);
    assert.deepEqual(fresh.errors, []);
    await fresh.c.close();
    await log('Beide Arten im frischen Profil geöffnet und importiert');
  }),
);
