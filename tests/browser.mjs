import assert from 'node:assert/strict';
import { both, settled, front, open, closing, search, shot, win } from './utils.mjs';
import {
  session,
  btn,
  system,
  choice,
  dock,
  confirm,
  download,
  restart,
  waitText,
  waitValue,
} from './actions.mjs';
async function drag(p, element, dx, dy) {
  const r = await element.boundingBox(),
    x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 10 });
  await p.mouse.up();
  await settled(p);
}
await both(async (browser, name, url) =>
  session(browser, name, url, async ({ p, log }) => {
    const library = win(p, 'library'),
      start = await library.boundingBox();
    await drag(p, library.locator('.titlebar'), -77, -36);
    const moved = await library.boundingBox();
    assert(
      Math.abs(start.x - moved.x - 77) < 2 && Math.abs(start.y - moved.y - 36) < 2,
      JSON.stringify({ start, moved }),
    );
    await drag(p, library.locator('.handle.se'), 87, 46);
    const resized = await library.boundingBox();
    assert(
      Math.abs(resized.width - moved.width - 87) < 2 && Math.abs(resized.height - moved.height - 46) < 2,
    );
    await log('Ziehen und Ecke vergrößern', { start, moved, resized });
    await library.locator('.titlebar').dblclick();
    await settled(p);
    assert((await library.boundingBox()).width > 1300);
    await btn(library, 'max').click();
    await settled(p);
    assert.deepEqual(await library.boundingBox(), resized);
    await btn(library, 'min').click();
    await library.waitFor({ state: 'hidden' });
    await dock(p, 'library').click();
    await front(p, 'library');
    await log('Maximieren, zurück, minimieren und wieder aufrufen');
    await p.keyboard.press('Alt+ArrowLeft');
    await settled(p);
    const left = await library.boundingBox();
    assert(left.width < 680 && left.width > 610);
    await search(p, '(5 + 2) * 6');
    const calc = win(p, 'calculator'),
      input = calc.locator('input');
    await waitValue(input, '42');
    await p.keyboard.press('Alt+ArrowRight');
    await settled(p);
    const right = await calc.boundingBox();
    assert(right.x >= left.x + left.width);
    await shot(p, name + '-geteilt');
    await system(p, 'spaces').click();
    assert.equal(await p.locator('.overview-item').count(), 2);
    await p.locator('.overview-item').filter({ hasText: 'Rechner' }).click();
    await front(p, 'calculator');
    await log('Suche berechnet und öffnet, Kacheln und Fensterübersicht', { left, right });
    await btn(calc, 'options').click();
    await choice(p, 'Nach „Arbeit“');
    await calc.waitFor({ state: 'hidden' });
    await p.keyboard.press('Alt+2');
    await front(p, 'calculator');
    assert.equal(await input.inputValue(), '42');
    await system(p, 'window').click();
    await choice(p, 'Anordnung sichern');
    await restart(p);
    await system(p, 'window').click();
    await choice(p, 'Gesicherte Anordnung öffnen');
    await confirm(p);
    await front(p, 'calculator');
    assert.deepEqual(await calc.boundingBox(), right);
    await p.keyboard.press('Alt+1');
    await front(p, 'library');
    assert.deepEqual(await library.boundingBox(), left);
    await log('Gesicherte Fensterpositionen auf zwei Schreibtischen nach Neustart');
    const term = await open(p, 'terminal'),
      field = term.locator('input'),
      out = term.locator('[role=log]');
    async function run(cmd) {
      await field.fill(cmd);
      await field.press('Enter');
      await term.locator('input:enabled').waitFor();
    }
    await run('echo Birne > Einkauf.txt');
    await run('echo Apfel >> Einkauf.txt');
    await run('cat Einkauf.txt | sort > Sortiert.txt');
    await run('cat Sortiert.txt');
    const result = (await out.locator('pre').last().textContent()).trim();
    assert.equal(result, 'Apfel\nBirne');
    assert.equal(await out.locator('.error').count(), 0);
    await log('Terminal schreibt, ergänzt, sortiert und liest das Ergebnis', result);
    await run('mkdir -p Test/Archiv');
    await run('cp Sortiert.txt Test');
    await run('mv Test/Sortiert.txt Test/Archiv');
    await run('cat Test/Archiv/Sortiert.txt');
    assert.equal((await out.locator('pre').last().textContent()).trim(), result);
    await run('find Test -name "*.txt"');
    assert.equal(
      (await out.locator('pre').last().textContent()).trim(),
      '/Dokumente/Test/Archiv/Sortiert.txt',
    );
    await run('printf "%s\\n%s\\n" Eins Zwei | head -n 1');
    assert.equal((await out.locator('pre').last().textContent()).trim(), 'Eins');
    await run('rm Test');
    await run('cat Sortiert.txt');
    assert.equal((await out.locator('pre').last().textContent()).trim(), result);
    assert.equal(await out.locator('.error').count(), 0);
    await log(
      'Kopieren und Verschieben in Ordner, Suchen, Ausgeben und Ablegen im Papierkorb, Original erhalten',
    );
    await run('mkdir -p /Projekte/Kunde/Angebot/Entwurf');
    const plans = Array.from({ length: 12 }, (_, i) => 'touch /Projekte/Kunde/plan' + (10 + i) + '.md');
    await run(plans.join('; '));
    await closing(p, term);
    await search(p, 'Sortiert.txt');
    const e = await front(p, 'editor');
    assert.equal((await e.locator('textarea').inputValue()).trim(), result);
    await closing(p, e);
    const diff = await open(p, 'MDDIFF');
    await diff.locator('textarea').nth(0).fill('Eins\nZwei');
    await diff.locator('textarea').nth(1).fill('Eins\nDrei');
    await btn(diff, 'compare').click();
    await waitText(diff.locator('.diff-results .insert'), 'Drei');
    await waitText(diff.locator('.diff-results .remove'), 'Zwei');
    await btn(diff, 'swap').click();
    await waitText(diff.locator('.diff-results .insert'), 'Zwei');
    await btn(diff, 'close').click();
    await p.locator('dialog[open] [data-do=cancel]').click();
    const file = await download(p, () => btn(diff, 'download').click());
    assert.equal(file.buffer.toString(), 'Eins\nZwei');
    await closing(p, diff);
    await log('Vergleich und Tausch mit Abbruch und heruntergeladener rechter Fassung', file.name);
    await system(p, 'clock').click();
    const month = await p.locator('.month').innerText();
    await btn(p.locator('.month'), 'next').click();
    assert.notEqual(await p.locator('.month').innerText(), month);
    await btn(p.locator('.month'), 'now').click();
    assert.equal(await p.locator('.month').innerText(), month);
    await p.keyboard.press('Escape');
    await system(p, 'center').click();
    await btn(p.locator('.popup'), 'test').click();
    await front(p, 'help');
    await shot(p, name + '-browsertest');
    await log('Kalender und Browserprüfung aus dem Kontrollzentrum');

    // Below the first level the first click scrolls, so the second one hits another place.
    const files = await open(p, 'files'),
      entry = (path) => files.locator('.column-row[data-file="' + path + '"] .entry'),
      folder = files.locator('h1');
    await btn(files, 'columns').click();
    await entry('/Projekte').click();
    await entry('/Projekte/Kunde').click();
    await entry('/Projekte/Kunde/plan10.md').dblclick();
    const plan = await front(p, 'editor');
    await waitText(plan.locator('.window-name'), 'plan10');
    await closing(p, plan);
    await entry('/Projekte/Kunde/Angebot').dblclick();
    await settled(p);
    assert.equal(await folder.textContent(), 'Angebot');
    await entry('/Projekte/Kunde/plan11.md').click();
    await files.locator('.column-info h2').dblclick();
    await settled(p);
    assert.equal(await win(p, 'editor').count(), 0, 'Doppelklick neben die Datei öffnet nichts');
    await shot(p, name + '-spalten');
    await log('Spalten: Doppelklick in Unterordnern öffnet die Datei und genau diesen Ordner');
    // The folder that is open right now has a menu here too.
    await btn(files.locator('.column-row[data-file="/Projekte/Kunde"]'), 'more').click();
    await choice(p, 'Umbenennen');
    await p.locator('dialog[open] input').fill('Kundin');
    await confirm(p);
    await entry('/Projekte/Kundin').waitFor();
    assert.equal(await folder.textContent(), 'Kundin');
    await entry('/Projekte/Kundin').click();
    await btn(files.locator('.column-row[data-file="/Projekte/Kundin"]'), 'more').click();
    await choice(p, 'In den Papierkorb');
    await entry('/Projekte/Kundin').waitFor({ state: 'detached' });
    assert.equal(await folder.textContent(), 'Projekte');
    await entry('/Downloads').evaluate((node) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['x'], 'abgelegt.txt', { type: 'text/plain' }));
      node.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    });
    await waitText(p.locator('#notices'), 'nach „Downloads“ importiert');
    await log('Spalten: offenen Ordner umbenennen und löschen, Datei auf eine Ordnerzeile ablegen');
  }),
);
