import assert from 'node:assert/strict';
import { both, front, open, settled, setup, shot, win } from './utils.mjs';
import { btn, choice, confirm, dock, quiet, steps, waitText } from './actions.mjs';

await both(async (browser, name, url) => {
  const { step, finish } = steps(name);
  const { p, c, errors } = await setup(browser, url, { reducedMotion: 'reduce' });
  const shell = await open(p, 'terminal');
  for (const line of [
    'mkdir -p /Projekte/Kunde/Angebot/Entwurf',
    'mkdir -p /Projekte/Archiv; touch /Projekte/eins.md; touch /Projekte/zwei.md',
    'touch /Projekte/acht.md; touch /Projekte/drei.md; touch /Projekte/liste1.md; touch /Projekte/liste2.md',
    'touch /Projekte/Kunde/a.md; touch /Projekte/Kunde/b.md; touch /Projekte/Kunde/c.md; touch /Projekte/Kunde/Angebot/x.md',
  ]) {
    await shell.locator('input').fill(line);
    await shell.locator('input').press('Enter');
  }
  const w = await open(p, 'files');
  await w.locator('.titlebar').dblclick({ position: { x: 300, y: 5 } });
  await btn(w, 'columns').click();
  const row = (path) => w.locator('[data-file="' + path + '"]:not(.column-info)'),
    entry = (path) => row(path).locator('.entry'),
    title = () => w.locator('h1').textContent();
  const focus = () => p.evaluate(() => document.activeElement.closest('[data-file]')?.dataset.file);
  const go = async (...paths) => {
    for (const path of paths) await entry(path).click();
    await settled(p);
  };
  const act = async (path, text, answer) => {
    await quiet(p);
    await row(path).hover();
    await btn(row(path), 'more').click();
    await choice(p, text);
    if (!answer) return;
    await p.locator('dialog[open] input').fill(answer);
    await confirm(p);
  };
  const place = (dir) => w.locator('.sidebar [data-dir="' + dir + '"]').click();

  await step('Umbenannte Datei bleibt gewählt und behält den Fokus', async () => {
    await place('/Projekte');
    await go('/Projekte/Kunde', '/Projekte/Kunde/b.md');
    await act('/Projekte/Kunde/b.md', 'Umbenennen', 'neu.md');
    await row('/Projekte/Kunde/neu.md').waitFor();
    await settled(p);
    assert.equal(await entry('/Projekte/Kunde/neu.md').getAttribute('aria-current'), 'true');
    assert.equal(await focus(), '/Projekte/Kunde/neu.md');
    await waitText(w.locator('.column-info h2'), 'neu.md');
  });
  await step('Umbenannter Ordner darüber lässt den Ort stehen, Zurück findet den Weg', async () => {
    await place('/Projekte');
    await go('/Projekte/Kunde', '/Projekte/Kunde/Angebot');
    await act('/Projekte/Kunde', 'Umbenennen', 'Kundin');
    await row('/Projekte/Kundin').waitFor();
    await settled(p);
    assert.equal(await title(), 'Angebot');
    assert.equal(await focus(), '/Projekte/Kundin');
    await btn(w, 'back').click();
    assert.equal(await title(), 'Kundin');
    assert.equal(await p.locator('#notices').getByText('nicht mehr verfügbar').count(), 0);
  });
  await step('Nach dem Löschen steht der Fokus auf dem Nachbarn', async () => {
    await place('/Projekte');
    await go('/Projekte/Archiv');
    await act('/Projekte/acht.md', 'In den Papierkorb');
    await waitText(p.locator('#notices'), 'ist im Papierkorb');
    await settled(p);
    assert.equal(await focus(), '/Projekte/drei.md');
  });
  await step('In der Liste bleibt der Fokus nach dem Umbenennen und Löschen in der Liste', async () => {
    await place('/Projekte');
    await btn(w, 'list').click();
    await act('/Projekte/liste1.md', 'In den Papierkorb');
    await row('/Projekte/liste1.md').waitFor({ state: 'detached' });
    assert.equal(await focus(), '/Projekte/liste2.md');
    await act('/Projekte/liste2.md', 'Umbenennen', 'anfang.md');
    await row('/Projekte/anfang.md').waitFor();
    await settled(p);
    assert.equal(await focus(), '/Projekte/anfang.md');
  });
  await btn(w, 'columns').click();
  await step('Dateien lassen sich in Zeilen und Spalten ziehen, das Ziel ist zu sehen', async () => {
    await place('/Projekte');
    await row('/Projekte/zwei.md').waitFor();
    await entry('/Projekte/eins.md').dragTo(entry('/Projekte/Archiv'));
    await row('/Projekte/eins.md').waitFor({ state: 'detached' });
    await go('/Projekte/Archiv');
    await row('/Projekte/Archiv/eins.md').waitFor();
    const column = w.locator('.column[data-in="/Projekte/Archiv"]'),
      area = await column.boundingBox(),
      from = await entry('/Projekte/zwei.md').boundingBox();
    await p.mouse.move(from.x + 40, from.y + 12);
    await p.mouse.down();
    await p.mouse.move(from.x + 60, from.y + 14, { steps: 3 });
    await p.mouse.move(area.x + 90, area.y + 220, { steps: 6 });
    await p.waitForTimeout(120);
    const lit = () =>
      p.locator('.drag-over').evaluateAll((a) => a.map((n) => n.dataset.in || n.dataset.file));
    assert.deepEqual(await lit(), ['/Projekte/Archiv']);
    await shot(p, name + '-spalten-ziehen');
    await p.mouse.up();
    await row('/Projekte/Archiv/zwei.md').waitFor();
    await settled(p);
    assert.equal(await focus(), '/Projekte/Archiv/zwei.md');
    assert.deepEqual(await lit(), []);
  });
  await step('Ein Ordner nimmt sich selbst nicht auf, feste Ordner bleiben liegen', async () => {
    const all = () => w.locator('.column-row').evaluateAll((a) => a.map((r) => r.dataset.file));
    await place('/Projekte');
    await go('/Projekte/Archiv');
    const before = await all(),
      info = w.locator('.column[data-in="/Projekte/Archiv"]');
    await entry('/Projekte/Archiv').dragTo(info, { targetPosition: { x: 60, y: 200 } });
    await entry('/Downloads').dragTo(entry('/Projekte/Archiv'));
    await settled(p);
    assert.deepEqual(await all(), before);
    assert.equal(
      await p
        .locator('#notices .notice')
        .filter({ hasText: /nicht|Fehler/ })
        .count(),
      0,
    );
  });
  await step(
    'Ein offenes Dokument geht beim Umbenennen mit und schreibt weiter in dieselbe Datei',
    async () => {
      await place('/Projekte');
      await entry('/Projekte/drei.md').dblclick();
      await front(p, 'editor');
      await dock(p, 'files').click();
      await front(p, 'files');
      await act('/Projekte/drei.md', 'Umbenennen', 'neuer Name.md');
      const page = win(p, 'editor');
      await waitText(page.locator('.window-name'), 'neuer Name.md');
      await dock(p, 'editor').click();
      if (!(await page.locator('textarea').isVisible())) await btn(page, 'view').click();
      await page.locator('textarea').fill('Nach dem Umbenennen');
      await waitText(page, 'Gesichert');
      await dock(p, 'files').click();
      await front(p, 'files');
      await go('/Projekte/neuer Name.md');
      await waitText(w.locator('.column-info pre'), 'Nach dem Umbenennen');
      assert.equal(await w.locator('.column-row').filter({ hasText: 'Entwurf' }).count(), 0);
    },
  );
  await step('Dateien von außen markieren den Ordner, in den sie fallen', async () => {
    const lit = await entry('/Downloads').evaluate((node) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['x'], 'abgelegt.txt', { type: 'text/plain' }));
      node.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }));
      const lit = [...document.querySelectorAll('.drag-over')].map((n) => n.dataset.file || n.className);
      node.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
      return lit;
    });
    assert.deepEqual(lit, ['/Downloads']);
    await waitText(p.locator('#notices'), 'nach „Downloads“ importiert');
    assert.equal(await p.locator('.drag-over').count(), 0);
  });
  assert.deepEqual(errors, []);
  await c.close();
  finish();
});
