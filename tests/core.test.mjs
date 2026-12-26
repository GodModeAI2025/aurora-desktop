import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';
import { catalog, findApp, initialPins, site } from '../src/catalog.js';
import { address, adapt, outside, isLocked, firstSites } from '../src/core/web.js';
import { bounds, initial, tile, resize, targetFor, fits, modes } from '../src/core/geometry.js';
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
  assert.equal(apps.size, 146);
  for (const a of apps.values()) {
    assert.equal(findApp(apps, a.name), a);
    if (a.url) {
      if (a.kind === 'repo') assert.equal(a.url, a.repo);
      else if (a.id === 'ThinkDifferentThinkAI') assert.equal(a.url, 'https://thinkdifferentai.de/');
      else assert(a.url.startsWith(site) && a.url.endsWith('/'));
      assert(a.repo.startsWith('https://github.com/GodModeAI2025/'));
    }
  }
  for (const id of initialPins) assert(apps.has(id));
  assert.equal(findApp(apps, 'Orca Remote').features.includes('tab'), true);
  assert.equal(findApp(apps, 'gar nicht vorhanden'), undefined);
  assert(match('Prüfung auf der Straße', 'strasse prufung'));
  assert.equal(plain('abc\n\u202edef'), 'abcdef');
});
test('Katalog.md nennt jedes Projekt mit seiner Webseite und verlinkt nur vorhandene Listen', async () => {
  const text = await fs.readFile(new URL('../docs/Katalog.md', import.meta.url), 'utf8');
  for (const a of catalog({}).values())
    for (const address of [a.repo, a.page]) assert(!address || text.includes('](' + address + ')'), a.name);
  assert.deepEqual([...new Set(text.match(/section=\w+/g))], ['section=repo']);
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
test('Browser unterscheidet Adresse und Suche und kennt gesperrte Seiten', () => {
  const at = (t, e) => address(t, e);
  assert.equal(at(' example.org '), 'https://example.org/');
  assert.equal(at('example.org:8443/a?b=c#d'), 'https://example.org:8443/a?b=c#d');
  assert.equal(at('http://example.org'), 'http://example.org/');
  assert.equal(
    at('wetter morgen & übermorgen'),
    'https://www.bing.com/search?q=wetter%20morgen%20%26%20%C3%BCbermorgen',
  );
  for (const t of [
    'wetter',
    '3.5',
    'v2.0',
    '1.2.3',
    '12:30',
    'was ist example.org',
    'a@b.de',
    'frage: warum?',
  ])
    assert(at(t, 'duck').startsWith('https://duckduckgo.com/?q='), t);
  assert.equal(at("what's new"), 'https://www.bing.com/search?q=what%27s%20new');
  for (const t of [
    '',
    '  ',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,x',
    'https://name:pw@example.org',
    'name:pw@example.org',
    'name:p#w/x?@example.org',
  ])
    assert.throws(() => at(t), undefined, t);
  for (const [t, u] of [
    ['192.168.178.1', 'http://192.168.178.1/'],
    ['localhost:3000/a?b=c', 'http://localhost:3000/a?b=c'],
    ['[::1]:8080', 'http://[::1]:8080/'],
  ])
    assert.equal(at(t), u);
  for (const u of [
    'https://github.com/a',
    'https://gist.github.com/',
    'https://www.youtube.com/',
    'https://www.bing.com/maps',
  ])
    assert(isLocked(u), u);
  for (const u of [
    'https://www.bing.com/search?q=x',
    'https://example.org/',
    'https://notgithub.com/',
    ...firstSites.map((s) => s.url),
  ])
    assert(!isLocked(u), u);
  assert(isLocked('https://www.example.org/x', ['example.org']));
  const player = 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ';
  for (const u of [
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=4',
    'https://youtu.be/aqz-KE-bpKQ',
    'https://m.youtube.com/shorts/aqz-KE-bpKQ',
  ])
    assert.equal(adapt(u), player);
  assert.equal(
    adapt('https://www.youtube.com/watch?v=..%2Fevil'),
    'https://www.youtube.com/watch?v=..%2Fevil',
  );
  assert.equal(outside(player), 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(outside('https://example.org/'), 'https://example.org/');
  assert(!isLocked(player));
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
test('Hälften, Drittel und Zwei-Drittel im Quer- und Hochformat', () => {
  for (const v of [
    { w: 1360, h: 740 },
    { w: 1921, h: 997 },
    { w: 1080, h: 1790 },
    { w: 1000, h: 1001 },
  ]) {
    const tall = v.h > v.w,
      [x, w, y, h] = tall ? ['y', 'h', 'x', 'w'] : ['x', 'w', 'y', 'h'];
    const [a, b, c] = ['third-1', 'third-2', 'third-3'].map((m) => tile(m, v));
    // Lückenlos bis auf den Abstand, gleich groß bis auf einen Pixel, volle Höhe quer dazu.
    assert.deepEqual([a[x], a[x] + a[w] + 6, b[x] + b[w] + 6, c[x] + c[w]], [0, b[x], c[x], v[w]]);
    assert(Math.max(a[w], b[w], c[w]) - Math.min(a[w], b[w], c[w]) <= 1);
    for (const m of ['third-1', 'two-2', 'two-3'])
      assert.deepEqual([tile(m, v)[y], tile(m, v)[h]], [0, v[h]]);
    assert.equal(tile('two-1', v)[w], b[x] + b[w]);
    assert.equal(tile('two-3', v)[x], b[x]);
    const top = tile('top', v),
      bottom = tile('bottom', v);
    assert.deepEqual([top.w, bottom.w, top.h + bottom.h + 6], [v.w, v.w, v.h]);
    for (const m of modes.slice(1)) assert(fits(m, v), m);
    assert.equal(targetFor(v.w / 2, 3, v), 'max');
    assert.equal(targetFor(3, 100, v), tall ? 'top' : 'left');
    assert.equal(targetFor(3, v.h - 100, v), tall ? 'bottom' : 'left');
    const along = (n) => (tall ? targetFor(3, 150 + (v.h - 300) * n, v) : targetFor(v.w * n, v.h - 3, v));
    assert.deepEqual([0.1, 0.3, 0.5, 0.7, 0.9].map(along), [
      'third-1',
      'two-1',
      'third-2',
      'two-3',
      'third-3',
    ]);
    assert.equal(targetFor(v.w / 2, v.h - 3, v), tall ? 'bottom' : 'third-2');
    assert.equal(targetFor(v.w / 2, v.h / 2, v), '');
  }
  // Zu kleine Flächen bieten nur, was noch bedienbar ist.
  const small = { w: 700, h: 440 };
  assert(!fits('third-1', small) && !fits('left-top', small) && fits('left', small));
  assert.equal(targetFor(3, 3, small), 'left');
  assert.deepEqual(
    [100, 600].map((x) => targetFor(x, 438, small)),
    ['two-1', 'two-3'],
  );
  assert.equal(targetFor(100, 298, { w: 420, h: 300 }), '');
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
