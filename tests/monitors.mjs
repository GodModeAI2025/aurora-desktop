import assert from 'node:assert/strict';
import { both, front, open, setup, settled, shot, win } from './utils.mjs';
import { btn, choice, dock, documentRow, system, upload, waitText, waitValue } from './actions.mjs';

const png = (color) => async (p) =>
  Buffer.from(
    await p.evaluate(async (color) => {
      const c = Object.assign(document.createElement('canvas'), { width: 5000, height: 2500 }),
        x = c.getContext('2d');
      x.fillStyle = color;
      x.fillRect(0, 0, 5000, 2500);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, color),
  );
await both(async (browser, name, url) => {
  const { p, c, errors } = await setup(browser, url, { reducedMotion: 'reduce' });
  const program = '<!doctype html><title>Testprogramm</title><p>QR</p><input>';
  await c.route('https://godmodeai2025.github.io/qr-studio/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: program }),
  );
  const tab = async () => {
    const q = await c.newPage();
    q.setDefaultTimeout(6000);
    q.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await q.goto(url);
    await q.waitForSelector('body[data-ready=true]');
    await settled(q);
    return q;
  };
  const number = async (q) => (await q.title()).match(/Monitor (\d+)$/)?.[1];
  const wall = (q) => q.evaluate(() => document.documentElement.dataset.wall);
  assert.equal(await number(p), undefined);
  assert(!(await system(p, 'monitors').isVisible()));
  const q = await tab(),
    r = await tab();
  await waitText(system(p, 'monitors'), '1');
  assert.deepEqual([await number(p), await number(q), await number(r)], ['1', '2', '3']);
  assert.deepEqual([await wall(p), await wall(q), await wall(r)], ['lake', 'dawn', 'mint']);
  console.log(name, 'Drei Tabs sind Monitor 1, 2 und 3 mit eigenem Hintergrund');

  const pixel = (page) =>
    page.evaluate(async () => {
      const address = getComputedStyle(document.querySelector('#background')).backgroundImage.slice(5, -2);
      const b = await createImageBitmap(await (await fetch(address)).blob());
      const x = new OffscreenCanvas(1, 1).getContext('2d');
      x.drawImage(b, 0, 0);
      return [b.width, b.height, ...x.getImageData(0, 0, 1, 1).data].map((n) =>
        n > 240 ? n : n < 15 ? 0 : n,
      );
    });
  for (const [page, color] of [
    [p, '#ff0000'],
    [q, '#00ff00'],
  ]) {
    const w = await open(page, 'settings'),
      buffer = await png(color)(page);
    await upload(page, () => btn(w, 'custom').click(), { name: 'bild.png', mimeType: 'image/png', buffer });
    await page.waitForSelector('html[data-wall=custom]');
  }
  const red = await pixel(p),
    green = await pixel(q);
  assert.deepEqual(red.slice(0, 2), [3840, 1920]);
  assert(red[2] > 240 && red[3] === 0 && green[2] === 0 && green[3] > 240, JSON.stringify([red, green]));
  assert.equal(await wall(r), 'mint');
  await q.reload();
  await q.waitForSelector('body[data-ready=true]');
  assert.deepEqual([await number(q), await wall(q), await pixel(q)], ['2', 'custom', green]);
  assert.deepEqual(await pixel(p), red);
  await shot(q, name + '-eigenes-bild');
  console.log(name, 'Eigene Bilder je Monitor, verkleinert, nach Neuladen noch da');

  await dock(p, 'qr-studio').click({ button: 'right' });
  await choice(p, 'Aus dem Dock lösen');
  await dock(r, 'qr-studio').waitFor({ state: 'detached' });
  await open(r, 'calculator');
  assert.equal(await dock(p, 'qr-studio').count(), 0);
  console.log(name, 'Dockänderung gilt in allen Tabs und wird nicht zurückgeschrieben');

  // Text typed a moment before the move must arrive.
  const files = await open(p, 'files');
  await documentRow(files, 'Willkommen.md').click();
  const note = await front(p, 'editor');
  await btn(note, 'view').click();
  await note.locator('textarea').fill('Gerade erst getippt');
  await note.locator('.window-name').click();
  await p.keyboard.press('Shift+Alt+KeyD');
  await p.keyboard.press('Shift+Alt+KeyN');
  await win(p, 'editor').waitFor({ state: 'detached' });
  const moved = await front(q, 'editor');
  await waitText(moved, 'Gerade erst getippt');
  const stage = await q.locator('#stage').boundingBox();
  assert.equal(Math.round((await moved.boundingBox()).width), Math.floor((stage.width + 6) / 3) - 6);
  console.log(name, 'Dokument wandert mit frischem Text und Aufteilung auf Monitor 2');

  const calc = win(r, 'calculator');
  await calc.locator('input').fill('6*7');
  await btn(calc, 'options').click();
  await choice(r, 'Auf Monitor 1 bewegen');
  await waitValue((await front(p, 'calculator')).locator('input'), '6*7');
  await calc.waitFor({ state: 'detached' });

  // A running program restarts, so the user decides.
  const app = await open(p, 'qr-studio');
  await app.frameLocator('iframe').locator('input').fill('nicht gespeichert');
  const send = async () => {
    await btn(app, 'options').click();
    await choice(p, 'Auf Monitor 3 bewegen');
    await waitText(p.locator('dialog[open]'), 'startet dort neu');
  };
  await send();
  await p.locator('dialog[open] [data-do=cancel]').click();
  await waitValue(app.frameLocator('iframe').locator('input'), 'nicht gespeichert');
  await send();
  await p.locator('dialog[open] [type=submit]').click();
  await app.waitFor({ state: 'detached' });
  await waitText((await front(r, 'qr-studio')).frameLocator('iframe').locator('p'), 'QR');
  await system(p, 'monitors').click();
  await settled(p);
  await shot(p, name + '-liste');
  await p.getByRole('button', { name: 'QR Studio hierher holen' }).click();
  await p.locator('dialog[open] [type=submit]').click();
  await front(p, 'qr-studio');
  await win(r, 'qr-studio').waitFor({ state: 'detached' });
  console.log(name, 'Web-App fragt vor dem Neustart, Abbrechen lässt alles stehen, Zurückholen klappt');

  // The small screens in the panel take a window across in both directions.
  await open(p, 'settings');
  await system(p, 'monitors').click();
  await settled(p);
  const small = p.locator('.mini[data-n="1"][aria-label^="Einstellungen"]'),
    spot = await small.boundingBox();
  await small.click();
  const offer = await p.locator('.popup.menu').boundingBox();
  await waitText(p.locator('.menu-row'), 'Auf Monitor 2 bewegen');
  assert(Math.abs(offer.x - spot.x) < 2 && Math.abs(offer.y - spot.y - spot.height) < 9, JSON.stringify(offer));
  await p.keyboard.press('Escape');
  for (const [from, to, here, there] of [
    [1, 2, p, q],
    [2, 1, q, p],
  ]) {
    await system(p, 'monitors').click();
    await settled(p);
    const a = await p.locator('.mini[data-n="' + from + '"][aria-label^="Einstellungen"]').boundingBox(),
      z = await p.locator('.screen[data-n="' + to + '"]').boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + 6);
    await p.mouse.down();
    await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 6 });
    await p.mouse.up();
    await front(there, 'settings');
    await win(here, 'settings').waitFor({ state: 'detached' });
  }
  console.log(name, 'Kleine Bildschirme im Panel, Fenster hinüber und zurück gezogen');

  // Dragging: pretend monitor 2 stands to the right of monitor 1. Playwright's WebKit reports screen
  // coordinates that shrink while the mouse moves down, so this part runs in Chromium only.
  await dock(p, 'calculator').click();
  const calculator = await front(p, 'calculator');
  if (name === 'webkit') {
    await p.keyboard.press('Shift+Alt+KeyN');
    await front(q, 'calculator');
  } else {
    await q.evaluate(() =>
      dispatchEvent(new PointerEvent('pointermove', { clientX: 5, clientY: 5, screenX: 1365, screenY: 5 })),
    );
    const at = await calculator.locator('.titlebar').boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + 6);
    await p.mouse.down();
    await p.mouse.move(1300, 300, { steps: 4 });
    await p.mouse.move(1360 + 500, 200, { steps: 4 });
    await q.locator('.guest').waitFor();
    await shot(q, name + '-ziehen');
    await p.mouse.up();
    const landed = await (await front(q, 'calculator')).boundingBox();
    assert(
      Math.abs(landed.x + landed.width / 2 - 500) < 3 && Math.abs(landed.y - 194) < 3,
      JSON.stringify(landed),
    );
    console.log(name, 'Ziehen über den Rand legt das Fenster an der richtigen Stelle auf Monitor 2 ab');
  }
  await waitValue(win(q, 'calculator').locator('input'), '6*7');
  await win(p, 'calculator').waitFor({ state: 'detached' });
  assert(!(await q.locator('#snap').isVisible()));
  assert.equal(await q.locator('.guest').count(), 0);

  // Every monitor remembers its own session.
  const sessions = () =>
    p.evaluate(() =>
      ['session', 'session.2', 'session.3'].map((k) =>
        JSON.parse(localStorage['aurora.1.' + k])
          .windows.map((w) => w.app)
          .sort(),
      ),
    );
  assert.deepEqual(await sessions(), [
    ['files', 'library', 'qr-studio', 'settings'],
    ['calculator', 'editor', 'library'],
    ['library'],
  ]);
  // The number returns to the next tab. A monitor that hangs keeps nothing and loses nothing.
  await q.close();
  await p.waitForFunction(() => !document.body.innerText.includes('Monitor 2'));
  const again = await tab();
  assert.deepEqual([await number(again), await pixel(again)], ['2', green]);
  const silent = await c.newPage();
  await silent.goto(new URL('sw.js', url).href);
  await silent.evaluate(() => {
    navigator.locks.request('aurora.monitor.9', () => new Promise(() => {}));
    const channel = new BroadcastChannel('aurora.monitors.1');
    channel.postMessage({
      type: 'here',
      from: 9,
      windows: [{ id: '<img src=x onerror=alert(1)>', title: '<b>x' }],
    });
    // Entries that a session would not accept either.
    for (const entry of [
      null,
      { app: 'nichts' },
      { app: 'terminal', space: 0, mode: 'schief', rect: { x: 0, y: 0, w: 1, h: 1 } },
    ])
      channel.postMessage({ type: 'open', from: 9, to: 1, token: 't', until: Date.now() + 5000, entry });
  });
  const count = await p.locator('.window').count();
  await btn(win(p, 'files'), 'options')
    .click({ force: true })
    .catch(() => {});
  await p.keyboard.press('Escape');
  await dock(p, 'files').click();
  await btn(await front(p, 'files'), 'options').click();
  await choice(p, 'Auf Monitor 9 bewegen');
  await waitText(p.locator('#notices'), 'Monitor 9 hat nicht geantwortet');
  assert.equal(await p.locator('.window').count(), count);
  assert(await win(p, 'files').isVisible());
  await system(p, 'monitors').click();
  await p.locator('.popup').waitFor();
  assert(await p.evaluate(() => !!document.activeElement.closest('.popup')), 'Fokus im Monitorpanel');
  await p.getByRole('button', { name: '<b>x hierher holen' }).click();
  await waitText(p.locator('#notices'), 'nicht abgegeben');
  console.log(name, 'Freie Nummer kehrt zurück, stummer Monitor und fremde Einträge ändern nichts');

  // Texts that exist only in the window come along, without a question and without entering the session.
  const move = async (w) => {
    await btn(w, 'options').click();
    await choice(p, 'Auf Monitor 2 bewegen');
  };
  const diff = await open(p, 'MDDIFF');
  await diff.locator('textarea').first().fill('Links geheim');
  await diff.locator('textarea').last().fill('Rechts geheim');
  await move(diff);
  await diff.waitFor({ state: 'detached' });
  const there = await front(again, 'MDDIFF');
  assert.deepEqual(await there.locator('textarea').evaluateAll((a) => a.map((t) => t.value)), [
    'Links geheim',
    'Rechts geheim',
  ]);
  assert(!(await again.evaluate(() => JSON.stringify(localStorage))).includes('geheim'));
  await there.locator('.traffic [data-do=close]').click();
  await waitText(again.locator('dialog[open]'), 'verworfen');
  await again.locator('dialog[open] [data-do=cancel]').click();

  // The workshop keeps its project. What cannot come along is named before.
  const shop = await open(p, 'workshop');
  for (const project of ['Alpha', 'Beta']) {
    await btn(shop, 'create').click();
    await p.locator('dialog[open] input').fill(project);
    await p.locator('dialog[open] [type=submit]').click();
    await waitValue(shop.locator('select'), '/Projekte/' + project + '/index.html');
    await shop.locator('iframe').waitFor();
  }
  await move(shop);
  await waitText(p.locator('dialog[open]'), 'Die Vorschau endet');
  await p.locator('dialog[open] [type=submit]').click();
  await waitValue((await front(again, 'workshop')).locator('select'), '/Projekte/Beta/index.html');
  console.log(name, 'Textvergleich wandert mit Inhalt, Werkbank mit Projekt und Rückfrage');

  // A terminal in use asks in the tab that fetches it. If the news did not arrive, it asks at home.
  const shell = await open(p, 'terminal');
  await shell.locator('input').fill('pwd');
  await shell.locator('input').press('Enter');
  await waitText(shell.locator('pre'), '/Dokumente');
  const fetching = async () => {
    await system(again, 'monitors').click();
    await again.getByRole('button', { name: 'Terminal hierher holen' }).click();
  };
  await fetching();
  await waitText(p.locator('dialog[open]'), 'Verlauf und Variablen');
  await p.locator('dialog[open] [data-do=cancel]').click();
  await p.evaluate(() => dispatchEvent(new Event('blur')));
  await p.waitForTimeout(150);
  await fetching();
  await waitText(again.locator('dialog[open]'), 'Verlauf und Variablen');
  await again.locator('dialog[open] [type=submit]').click();
  await shell.waitFor({ state: 'detached' });
  await front(again, 'terminal');
  console.log(name, 'Terminal fragt vor dem Holen, auch bei veralteter Liste');

  // An imported app keeps its place in the Dock although a second tab hears about it first.
  const id = 'user-abcdefgh1234',
    sites = [{ name: 'Aus der Sicherung', url: 'https://sicherung.test/' }];
  const backup = {
    format: 'aurora-desktop',
    version: 1,
    files: [],
    apps: [{ id, name: 'Importiert', html: '<!doctype html><title>Importiert</title><p>da</p>' }],
    prefs: { pins: ['schachsalon', id], quick: [id], sites },
  };
  const restore = await open(p, 'transfer');
  await upload(p, () => btn(restore, 'load').click(), {
    name: 'sicherung.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await p.locator('dialog[open] [name=apps]').check();
  await p.locator('dialog[open] [name=prefs]').check();
  await p.locator('dialog[open] [type=submit]').click();
  for (const page of [p, again]) {
    await page.locator('#dock [data-key^=user-]').waitFor();
    await page.locator('#shortcuts [data-key^=user-]').waitFor();
  }
  const stored = await p.evaluate(() => JSON.parse(localStorage['aurora.1.prefs']));
  assert.equal(stored.pins.length, 2);
  assert(stored.sites.length > 1 && stored.sites.at(-1).url === sites[0].url, 'Favoriten kommen hinzu');
  console.log(name, 'Import mit zwei Tabs behält Dock, Verknüpfung und Favoriten');
  assert.deepEqual(errors, []);
  await c.close();
});
