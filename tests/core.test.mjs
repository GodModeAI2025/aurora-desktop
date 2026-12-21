import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { catalog, findApp, initialPins, site } from '../src/catalog.js';
import { bounds, initial, tile, resize, targetFor } from '../src/core/geometry.js';
import {
  Volume,
  backupLimits,
  checkBackupSize,
  HOME,
  TRASH,
  DATA,
  validate,
  join,
  checkName,
  pathAt,
} from '../src/core/volume.js';
import { parseURL, plain, match } from '../src/core/base.js';
import { readData, pack, unpack, addEntries } from '../src/core/archive.js';
import { packagePath, appRecord, makePackage } from '../src/core/packages.js';
import { inspectBackup, applyBackup } from '../src/core/recovery.js';
const fresh = () => new Volume().start('Erster Text');
test('Verzeichnis mit eindeutigen Namen und festen Zielen', () => {
  const apps = catalog({});
  assert.equal(apps.size, 95);
  for (const a of apps.values()) {
    assert.equal(findApp(apps, a.name), a);
    if (a.url) {
      assert(a.url.startsWith(site));
      assert(a.url.endsWith('/'));
      assert(a.repo.startsWith('https://github.com/GodModeAI2025/'));
    }
  }
  for (const id of initialPins) assert(apps.has(id));
  assert.equal(findApp(apps, 'Orca Remote').features.includes('tab'), true);
  assert.equal(findApp(apps, 'gar nicht vorhanden'), undefined);
  assert(match('Prüfung auf der Straße', 'strasse prufung'));
  assert.equal(plain('abc\n\u202edef'), 'abcdef');
});
test('Nur Webseiten ohne eingebettete Zugangsdaten', () => {
  assert.equal(parseURL('example.org'), 'https://example.org/');
  for (const s of [
    'file:///tmp/x',
    'javascript:alert(1)',
    'https://name@example.org/',
    'data:text/html,test',
    'http://example.org',
    'https://a.org\\b',
  ])
    assert.throws(() => parseURL(s, true));
});
test('Fenstergrenzen, freie Größe und vier Kacheln', () => {
  for (const w of [718, 849, 1360, 1920])
    for (const h of [510, 752, 1019]) {
      const v = { w, h },
        r = initial(v, { width: 850, height: 620 }, 48);
      const left = tile('left-top', v),
        right = tile('right-bottom', v);
      assert.equal(left.w + right.w + 6, w);
      assert.equal(left.h + right.h + 6, h);
      assert.equal(targetFor(w - 10, h - 8, v), 'right-bottom');
      for (const dir of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'])
        for (const x of [-5000, 201, 5300])
          for (const y of [-2000, 110, 7000]) {
            const t = resize(r, dir, x, y, v);
            assert(t.w >= 330 && t.h >= 235 && t.x >= 0 && t.y >= 0 && t.w + t.x <= w && t.h + t.y <= h);
          }
      assert.deepEqual(bounds({ x: -2, y: 4000, w: 9999, h: 9000 }, v), tile('max', v));
    }
});
test('Dateinamen ohne versteckte Ordnerwechsel', () => {
  for (const n of ['..', '', ' / ', '\x00', 'a/b', 'a\\b', '\u202efoo']) assert.throws(() => checkName(n));
  assert.throws(() => validate('/../../etc'));
  assert.throws(() => validate('/A//B'));
  assert.equal(pathAt('/A/B', '../../C'), '/C');
  assert.equal(pathAt('/A/B', '../../../D'), '/D');
  assert.equal(join(HOME, 'März.txt'), HOME + '/März.txt');
});
test('Konflikte, Transaktion und Historie', async () => {
  const fs = await fresh(),
    p = await fs.create(HOME, 'Notiz.md', 'A'),
    r = fs.get(p).rev;
  const [a, b] = await Promise.allSettled([fs.write(p, 'B', r), fs.write(p, 'C', r)]);
  assert.equal(a.status, 'fulfilled');
  assert(b.reason.conflict);
  assert.equal(fs.get(p).data, 'B');
  assert.equal(fs.get(p).history[0].data, 'A');
  await assert.rejects(
    fs.change((m) => {
      m.clear();
      throw Error('rollback');
    }),
  );
  assert(fs.get(p));
  for (let i = 0; i < 26; i++) await fs.write(p, String(i), fs.get(p).rev, { checkpoint: true });
  assert.equal(fs.get(p).history.length, 18);
});
test('Ordner duplizieren, verschieben, aus Papierkorb unter neuem Namen retten', async () => {
  const fs = await fresh(),
    d = await fs.create(HOME, 'Projekt');
  const p = await fs.create(d, 'Ü.md', 'Text');
  await assert.rejects(fs.move(d, join(d, 'Projekt')));
  await fs.move(d, '/Projekte/Kopie', true);
  const old = await fs.trash(d);
  assert(!fs.get(p));
  assert.equal(fs.get('/Projekte/Kopie/Ü.md').data, 'Text');
  await fs.create(HOME, 'Projekt');
  const next = await fs.restore(old);
  assert.equal(next, HOME + '/Projekt 2');
  assert.equal(fs.get(next + '/Ü.md').data, 'Text');
  const stale = await fs.trash(next);
  await assert.rejects(fs.purge(stale, 'unbekannt'));
  await fs.purge(stale, fs.get(stale).rev);
  assert(!fs.get(stale));
  assert(fs.get(TRASH));
  await assert.rejects(fs.trash(HOME));
});
test('ZIP sichert Binärdaten, Text, Umlaute und leere Ordner', async () => {
  const fs = await fresh(),
    d = await fs.create(HOME, 'Ordner');
  await fs.create(d, 'Leer');
  const binary = new Uint8Array([0, 255, 1, 2, 127]);
  await fs.create(d, 'ÄÖ.png', new Blob([binary]), 'image/png');
  await fs.create(d, 'Wolken.md', '\ufeffWölkchen\r\nA\r\n', 'text/markdown');
  const files = unpack(await pack(fs, d));
  const [root] = await fs.change((m) => addEntries(m, HOME, files));
  assert.equal(root, HOME + '/Ordner 2');
  assert.equal(fs.get(root + '/Leer').type, 'dir');
  assert.equal(fs.get(root + '/Wolken.md').data, '\ufeffWölkchen\r\nA\r\n');
  assert.deepEqual(new Uint8Array(await fs.get(root + '/ÄÖ.png').data.arrayBuffer()), binary);
});
test('Unzulässige Pfade im ZIP ablehnen', () => {
  for (const key of [
    '../Datei',
    '/root',
    'Ordner/../Name',
    'C:/Windows',
    'name\\file',
    '__proto__/x',
    'a/b//c',
  ])
    assert.throws(() => unpack(zipSync({ [key]: strToU8('text') })), key);
});
test('Ungültige UTF-8-Daten blieben als Originalbytes erhalten', async () => {
  const file = new File([new Uint8Array([0xc3, 0x28])], 'wert.txt', { type: 'text/plain' });
  const data = await readData(file);
  assert(data.data instanceof Blob);
  assert.equal(data.data.size, 2);
});
test('App-Ordner, manifestgesteuerter Einstieg und lokale Anlagen', async () => {
  const a = await makePackage([
    { name: 'Uhr/bos-app.json', data: '{"name":"Kleine Uhr","entry":"src/uhr.html"}' },
    {
      name: 'Uhr/src/uhr.html',
      data: '<script src="./uhr.js"></script><link href="../stil.css" rel="stylesheet">',
    },
    { name: 'Uhr/src/uhr.js', data: 'window.test=1;' },
    { name: 'Uhr/stil.css', data: 'body{color:red}' },
  ]);
  assert.equal(a.name, 'Kleine Uhr');
  assert.match(a.html, /data:text\/javascript;base64,/);
  assert.match(a.html, /data:text\/css;base64,/);
  assert.throws(() => appRecord({}, '<b>1</b>', 'settings'));
  for (const raw of ['/system', '/home/user/../../Projekte', '/apps/andere-id/x', '/Dokumente/Geheim.txt'])
    assert.throws(() => packagePath(a.id, raw));
  assert.equal(packagePath(a.id, '/home/user/Beispiel').path, DATA + '/' + a.id + '/Beispiel');
});
test('Backup verbindet ausschließlich neu installierte Apps mit ihren alten Daten', async () => {
  const fs = await fresh(),
    a = appRecord({ name: 'Note' }, '<p>ok</p>');
  const root = await fs.create(DATA, a.id);
  await fs.create(root, 'Daten', 'privat');
  await fs.change((files, apps) => apps.set(a.id, a));
  const note = await fs.create(HOME, 'Note', 'Eins');
  await fs.write(note, 'Zwei', fs.get(note).rev);
  await fs.create(HOME, 'B.bin', new Blob([new Uint8Array([2, 4, 255])]));
  await fs.trash(await fs.create(HOME, 'Alt', 'X'));
  const snap = JSON.parse(JSON.stringify(await fs.snapshot({ pins: [a.id] }, true)));
  const plan = await inspectBackup(snap);
  const info = await fs.change((m, apps) => applyBackup(plan, true, m, apps));
  assert.equal(info.installed, 1);
  assert.equal(fs.get(HOME + '/Note 2').history[0].data, 'Eins');
  assert.equal(fs.get(HOME + '/Gesicherter Papierkorb/Alt').data, 'X');
  assert.deepEqual(
    Array.from(new Uint8Array(await fs.get(HOME + '/B 2.bin').data.arrayBuffer())),
    [2, 4, 255],
  );
  const id = info.prefs.pins[0];
  assert.notEqual(id, a.id);
  assert.equal(fs.get(DATA + '/' + id + '/Daten').data, 'privat');
  assert(fs.apps.has(id) && fs.apps.has(a.id));
  const bad = { ...snap, files: [{ path: '/Dokumente/../test', type: 'file', data: 'X' }] };
  await assert.rejects(inspectBackup(bad));
});
test('BrowserOS-Snapshot übernimmt Dateien, aber keine Konten oder Ferninstallationen', async () => {
  const fs = await fresh();
  const plan = await inspectBackup({
    format: 'browseros-blueprint',
    version: 1,
    snapshot: {
      fs: [
        { path: '/home/user/Kapitel/Text.md', type: 'file', content: 'Hallo' },
        { path: '/system/zugang.json', type: 'file', content: 'secret' },
        { path: '/apps/web/index.html', type: 'file', content: '<h1>Test</h1>' },
      ],
    },
    apps: [{ packageId: 1337 }, { name: 'Farbe', html: '<h2>Farbe</h2>' }],
  });
  assert.equal(plan.skipped, 2);
  assert.equal(plan.apps.size, 2);
  await fs.change((m, apps) => applyBackup(plan, false, m, apps));
  assert.equal(fs.apps.size, 0);
  assert.equal(fs.get(HOME + '/BrowserOS/Kapitel/Text.md').data, 'Hallo');
  assert(!JSON.stringify(await fs.snapshot({})).includes('secret'));
});

import { lineFormat } from '../src/core/lines.js';
test('Editor keeps line breaks through CRLF paste, legacy CR and mixed sources', () => {
  for (const ending of ['\n', '\r', '\r\n']) {
    const serialize = lineFormat('a' + ending + 'b' + ending);
    assert.equal(serialize('z\r\nb\r\n'), 'z' + ending + 'b' + ending);
    assert.equal(serialize('z\nb\n'), 'z' + ending + 'b' + ending);
  }
  const original = 'a\r\nb\nc\rd\r\n';
  const fmt = lineFormat(original);
  assert.equal(fmt('a\nb\nc\nd\n'), original);
  assert.equal(fmt('a\nz\nc\nd\n'), original.replace('b', 'z'));
  assert.equal(fmt('a\nz\nb\nc\nd\n'), 'a\r\nz\r\nb\nc\rd\r\n');
});

test('Sicherung und Wiederherstellung beachten dieselben Grenzen', async () => {
  const fs = await fresh();
  assert.doesNotThrow(() => checkBackupSize(backupLimits.bytes));
  assert.throws(() => checkBackupSize(backupLimits.bytes + 1), /300 MB/);
  const piece = 'x'.repeat(1024 * 1024);
  for (let i = 0; i <= backupLimits.apps; i++) fs.apps.set(String(i), { html: piece });
  await assert.rejects(fs.snapshot({}, true), /120 installierte/);
  assert.equal((await fs.snapshot({})).apps.length, 0);
  for (let i = 0; i < 301; i++) fs.files.set('/Test' + i, { path: '/Test' + i, data: piece });
  await assert.rejects(fs.snapshot({}), /300 MB/);
  for (let i = 301; i <= backupLimits.files; i++)
    fs.files.set('/Test' + i, { path: '/Test' + i, data: null });
  await assert.rejects(fs.snapshot({}), /25.000 Einträge/);
});
