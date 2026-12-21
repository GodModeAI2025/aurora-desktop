import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';
import { both, win, front, closing, open, setup, shot, search } from './utils.mjs';
import { confirm, session, btn, upload, waitText, waitValue, restart, download } from './actions.mjs';
const zip = Buffer.from(
  zipSync({
    'beispiel/bos-app.json': strToU8(JSON.stringify({ name: 'Merkkarte', entry: 'start.html' })),
    'beispiel/start.html': strToU8(
      '<meta charset="utf-8"><h1>Merkkarte</h1><input><button>Speichern</button><output></output><script src="logic.js"></script>',
    ),
    'beispiel/logic.js': strToU8(`const D=document.querySelector.bind(document),file=BOS.home+'/data.txt';
    D('button').onclick=async()=>{await BOS.writeFile(file,D('input').value);D('output').value=(await BOS.readFile(file)).content};
    BOS.exists(file).then(async v=>{if(v.exists)D('output').value=(await BOS.readFile(file)).content;});`),
  }),
);
async function importSnapshot(p, backup, withApps) {
  const t = await open(p, 'transfer');
  await upload(p, () => btn(t, 'load').click(), backup);
  if (withApps) await p.locator('dialog[open] [name=apps]').check();
  await confirm(p);
  await waitText(t.locator('[data-done]'), 'Import abgeschlossen');
}
await both(async (browser, name, url) =>
  session(browser, name, url, async ({ p, log }) => {
    const maker = win(p, 'workshop');
    await open(p, 'workshop');
    await maker.getByText('Beispiel anlegen', { exact: true }).click();
    await confirm(p);
    const demo = maker.frameLocator('iframe');
    await demo.locator('button').click();
    await waitText(demo.locator('output'), '1');
    await btn(maker, 'edit').click();
    const e = await front(p, 'editor'),
      code = e.locator('textarea');
    const html = (await code.inputValue())
      .replaceAll('Ideenzähler', 'Lichtpunkte')
      .replace('Eine Idee mehr', 'Mehr Licht')
      .replace('++n', 'n+=2');
    await code.fill(html);
    await waitText(e.locator('.save-state'), 'Gesichert');
    await btn(maker, 'build').click();
    await demo.getByText('Mehr Licht').click();
    await waitText(demo.locator('output'), '2');
    await shot(p, name + '-werkbank');
    await btn(maker, 'install').click();
    await confirm(p);
    await search(p, 'Lichtpunkte');
    const installed = p.locator('.active[data-app^=user-]');
    await installed.frameLocator('iframe').getByText('Mehr Licht').click();
    await waitText(installed.frameLocator('iframe').locator('output'), '2');
    await closing(p, installed);
    await log('Werkbank mit bearbeiteter HTML-Vorschau installiert und gestartet');
    const admin = win(p, 'install');
    await open(p, 'install');
    const item = admin.locator('.installed').filter({ hasText: 'Merkkarte' });
    await upload(p, () => btn(admin, 'file').click(), {
      name: 'Merkkarte.zip',
      mimeType: 'application/zip',
      buffer: zip,
    });
    await waitValue(p.locator('dialog[open] input[name=name]'), 'Merkkarte');
    await confirm(p);
    await item.waitFor();
    const old = await item.getAttribute('data-key');
    await btn(item, 'open').click();
    const frame = installed.frameLocator('iframe');
    await frame.locator('input').fill('Grüne Karte 912');
    await frame.locator('button').click();
    await waitText(frame.locator('output'), 'Grüne Karte 912');
    const isolated = await frame.locator('h1').evaluate(async (h) => {
      const f = h.ownerDocument.defaultView;
      let host = false,
        other = false;
      try {
        void f.parent.document.body;
        host = true;
      } catch {}
      try {
        await f.BOS.readFile('/Dokumente/Willkommen.md');
        other = true;
      } catch {}
      return { host, other, own: (await f.BOS.readFile('/home/user/data.txt')).content };
    });
    assert.deepEqual(isolated, { host: false, other: false, own: 'Grüne Karte 912' });
    await log('ZIP mit Manifest, Startseite, Skript und getrenntem App-Ordner', isolated);
    await restart(p);
    await open(p, old);
    await waitText(frame.locator('output'), 'Grüne Karte 912');
    const tx = await open(p, 'transfer');
    const get = async () => download(p, () => btn(tx, 'save').click());
    const plain = JSON.parse((await get()).buffer);
    assert.equal(plain.apps.length, 0);
    assert(plain.files.some((f) => f.data === 'Grüne Karte 912'));
    await tx.locator('[name=apps]').check();
    const full = await get();
    assert.equal(JSON.parse(full.buffer).apps.length, 2);
    await log('App-Daten nach Neustart, installierte Programme erst nach ausdrücklicher Auswahl gesichert');
    const fresh = await setup(browser, url);
    const q = fresh.p;
    await importSnapshot(q, { name: full.name, mimeType: 'application/json', buffer: full.buffer }, true);
    assert.equal(await q.locator('[data-app^=user-]').count(), 0);
    const m = await open(q, 'install'),
      again = m.locator('.installed').filter({ hasText: 'Merkkarte' });
    const id = await again.getAttribute('data-key');
    assert.notEqual(id, old);
    await btn(again, 'open').click();
    await front(q, id);
    await waitText(win(q, id).frameLocator('iframe').locator('output'), 'Grüne Karte 912');
    await closing(q, win(q, id));
    const htmlFile = await download(q, () => btn(again, 'export').click());
    assert(htmlFile.buffer.toString().includes('data:text/javascript;base64,'));
    await btn(again, 'remove').click();
    await confirm(q);
    await again.waitFor({ state: 'detached' });
    assert.equal(await m.locator('.installed').count(), 1);
    assert.deepEqual(fresh.errors, []);
    await fresh.c.close();
    await log(
      'Wiederherstellung in neuem Profil mit neuer Kennung und korrektem Datenordner, Export und Entfernen',
    );
    const legacy = process.env.BLUEPRINT
      ? await fs.readFile(process.env.BLUEPRINT)
      : Buffer.from(
          JSON.stringify({
            format: 'browseros-snapshot',
            version: 1,
            fs: [{ path: '/home/user/Notizen.txt', type: 'file', content: 'Kopierte Notiz' }],
          }),
        );
    const note = JSON.parse(legacy).fs.find((f) => f.type === 'file' && f.path.startsWith('/home/user/'));
    await importSnapshot(p, { name: 'Vorlage.json', mimeType: 'application/json', buffer: legacy }, false);
    await search(p, note.path.split('/').pop());
    await waitValue((await front(p, 'editor')).locator('textarea'), note.content.replace(/\r\n/g, '\n'));
    await log(
      'BrowserOS-Vorlage über den Dateidialog geöffnet',
      process.env.BLUEPRINT ? 'Archivbeispiel' : 'Testdatei',
    );
  }),
);
