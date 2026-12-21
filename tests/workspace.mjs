import assert from 'node:assert/strict';
import { both, setup, search, settled, front, win, shot, save } from './utils.mjs';
import { dock, waitText, waitValue } from './actions.mjs';

await both(async (browser, name, url) => {
  const viewport = { width: 1920, height: 1040 };
  const { p, c, errors, bad } = await setup(browser, url, { viewport, reducedMotion: 'reduce' });
  await search(p, 'Willkommen.md');
  await front(p, 'editor');
  const note = win(p, 'editor');
  await waitText(note.locator('.markdown'), 'Schreibtisch');
  await p.keyboard.press('Alt+ArrowLeft');
  await settled(p);
  await dock(p, 'qr-studio').click();
  await front(p, 'qr-studio');
  const qr = win(p, 'qr-studio');
  const app = qr.frameLocator('iframe'),
    field = app.locator('#f-url');
  await waitText(app.locator('#imageTitle'), 'Papageitaucher');
  const address = 'https://godmodeai2025.github.io/aurora-desktop/';
  await field.fill(address);
  await app.locator('#status[data-state=ok]').waitFor();
  await qr.locator('.window-name').click();
  await p.keyboard.press('Alt+ArrowRight');
  await settled(p);
  await p.mouse.move(1, 1);
  const first = await note.boundingBox(),
    second = await qr.boundingBox();
  assert(first.x + first.width <= second.x + 0.5);
  assert.equal(await app.locator('body').evaluate((b) => b.scrollWidth > b.clientWidth + 1), false);
  await shot(p, name + '-fenster');
  await p.setViewportSize({ width: 390, height: 844 });
  await settled(p);
  await waitValue(field, address);
  await dock(p, 'editor').click();
  await waitText((await front(p, 'editor')).locator('.markdown'), 'Schreibtisch');
  await dock(p, 'qr-studio').click();
  await p.setViewportSize(viewport);
  await settled(p);
  await waitValue(field, address);
  const left = await note.boundingBox(),
    right = await qr.boundingBox();
  assert.deepEqual({ first: left, second: right }, { first, second });
  assert.deepEqual(errors, []);
  assert.deepEqual(bad, []);
  await save(name + '-wechsel.json', { first, second, left, right, errors, bad });
  console.log(
    name,
    'Dokument und QR im geteilten Fenster nach Wechsel zwischen Desktop und Mobilansicht erhalten',
  );
  await c.close();
});
