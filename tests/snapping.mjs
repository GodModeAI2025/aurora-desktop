import assert from 'node:assert/strict';
import { both, open, setup, settled, shot, win } from './utils.mjs';
import { btn, choice, system } from './actions.mjs';
import { tile } from '../src/core/geometry.js';

const keys = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'top',
  ArrowDown: 'bottom',
  KeyU: 'left-top',
  KeyI: 'right-top',
  KeyJ: 'left-bottom',
  KeyK: 'right-bottom',
  KeyD: 'third-1',
  KeyF: 'third-2',
  KeyG: 'third-3',
  KeyE: 'two-1',
  KeyR: 'two-2',
  KeyT: 'two-3',
  Enter: 'max',
};
await both(async (browser, name, url) => {
  for (const viewport of [
    { width: 1360, height: 850 },
    { width: 1080, height: 1920 },
  ]) {
    const tall = viewport.height > viewport.width,
      label = name + (tall ? ' hochkant' : ' quer');
    const { p, c, errors } = await setup(browser, url, { viewport, reducedMotion: 'reduce' });
    const lib = win(p, 'library'),
      stage = await p.locator('#stage').boundingBox(),
      view = { w: stage.width, h: stage.height };
    const box = async (w = lib) => {
      await settled(p);
      const b = await w.boundingBox();
      return { x: b.x - stage.x, y: b.y - stage.y, w: b.width, h: b.height };
    };
    const free = await box();
    for (const held of ['Shift+Alt', 'Control+Alt'])
      for (const [code, mode] of Object.entries(keys)) {
        await p.keyboard.press(held + '+' + code);
        assert.deepEqual(await box(), tile(mode, view), label + ' ' + held + ' ' + code);
      }
    await p.keyboard.press('Shift+Alt+Backspace');
    assert.deepEqual(await box(), free);
    await p.keyboard.press('Shift+Alt+KeyC');
    const middle = await box();
    assert(
      Math.abs(middle.x * 2 + middle.w - view.w) <= 1 && Math.abs(middle.y * 2 + middle.h - view.h) <= 1,
    );
    // Every edge zone shows its target while dragging and lands there.
    const along = (n) => (tall ? [4, 150 + (view.h - 300) * n] : [view.w * n, view.h - 4]);
    for (const [[x, y], mode] of [
      [[4, 20], 'left-top'],
      // Upright these zones offer halves. On a wide stage a window goes straight to the side.
      [[4, 110], tall ? 'top' : 'left'],
      [[4, view.h - 110], tall ? 'bottom' : 'left'],
      [[view.w - 4, view.h - 20], 'right-bottom'],
      [[view.w / 2, 3], 'max'],
      [along(0.1), 'third-1'],
      [along(0.3), 'two-1'],
      [along(0.5), 'third-2'],
      [along(0.7), 'two-3'],
      [along(0.9), 'third-3'],
      ...(tall ? [[[view.w / 2, view.h - 4], 'bottom']] : [[[4, view.h / 2], 'left']]),
    ]) {
      await p.keyboard.press('Shift+Alt+Backspace');
      assert.deepEqual(await box(), middle, label + ' freie Größe bleibt');
      const from = await lib.locator('h1').boundingBox();
      await p.mouse.move(from.x + 8, from.y + 8);
      await p.mouse.down();
      await p.mouse.move(stage.x + view.w / 2, stage.y + view.h / 2, { steps: 3 });
      await p.mouse.move(stage.x + x, stage.y + y, { steps: 3 });
      await settled(p);
      assert(await p.locator('#snap').isVisible(), label + ' Vorschau ' + mode);
      await p.mouse.up();
      assert.deepEqual(await box(), tile(mode, view), label + ' ziehen ' + mode);
      assert(!(await p.locator('#snap').isVisible()));
    }
    // Taking a window out of a lower tile keeps it under the pointer.
    await p.keyboard.press('Shift+Alt+ArrowDown');
    await settled(p);
    const bar = await lib.locator('h1').boundingBox();
    await p.mouse.move(bar.x + 8, bar.y + 8);
    await p.mouse.down();
    await p.mouse.move(bar.x + 60, bar.y + 12, { steps: 3 });
    await p.mouse.up();
    const loose = await box();
    assert.equal(loose.y, Math.min(tile('bottom', view).y + 4, view.h - loose.h), label);
    await p.keyboard.press('Shift+Alt+KeyC');
    // The library swaps its search field when it gets narrow. The cursor moves along.
    await lib.locator('input[type=search]:visible').fill('a');
    await p.keyboard.press('Control+Alt+ArrowLeft');
    await settled(p);
    const typing = () => p.evaluate(() => [document.activeElement.type, document.activeElement.value]);
    assert.deepEqual(await typing(), ['search', 'a'], label);
    await lib.locator('input[type=search]:visible').fill('');
    await lib.locator('h1').click();
    await btn(lib, 'max').click({ button: 'right' });
    const picker = p.locator('.layouts');
    const chosen = () => p.evaluate(() => document.activeElement.dataset.mode);
    assert.equal(await chosen(), 'left');
    await p.keyboard.press('ArrowRight');
    assert.equal(await chosen(), 'right');
    await p.keyboard.press('ArrowLeft');
    await shot(p, name + (tall ? '-hoch' : '-quer') + '-auswahl');
    const third = picker.getByRole('button', {
      name: tall ? 'Drittel unten' : 'Drittel rechts',
      exact: true,
    });
    assert.equal(await third.getAttribute('aria-pressed'), 'false');
    await third.click();
    assert.deepEqual(await box(), tile('third-3', view));
    // Three windows become thirds, and a saved arrangement brings them back.
    await open(p, 'calculator');
    const terminal = await open(p, 'terminal'),
      field = terminal.locator('input');
    // Typing goes on after a shortcut. Letters work there on a Mac only.
    await field.fill('a');
    for (const [key, mode] of [
      ['ArrowLeft', 'left'],
      ...(process.platform === 'darwin' ? [['KeyU', 'left-top']] : []),
    ]) {
      await p.keyboard.press('Control+Alt+' + key);
      assert.deepEqual(await box(terminal), tile(mode, view), label + ' im Textfeld ' + key);
      assert(await field.evaluate((f) => f === document.activeElement && f.value === 'a'), label + ' Fokus');
    }
    await system(p, 'view').click();
    await choice(p, 'Fenster anordnen');
    const three = [];
    for (const id of ['terminal', 'calculator', 'library']) three.push(await box(win(p, id)));
    assert.deepEqual(
      three.map((r) => (tall ? r.y : r.x)).sort((a, b) => a - b),
      ['third-1', 'third-2', 'third-3'].map((m) => tile(m, view)[tall ? 'y' : 'x']),
    );
    await p.reload();
    await p.waitForSelector('body[data-ready=true]');
    await system(p, 'window').click();
    await choice(p, 'Letzte Sitzung öffnen');
    await p.locator('dialog[open] [type=submit]').click();
    assert.deepEqual(await box(win(p, 'terminal')), three[0]);
    // A smaller browser window keeps every tile usable.
    await p.setViewportSize({ width: 740, height: 560 });
    await settled(p);
    for (const w of await p.locator('.window:visible').all()) {
      const b = await w.boundingBox();
      assert(b.width >= 288 && b.x >= 0 && b.x + b.width <= 740.5, JSON.stringify(b));
    }
    await p.setViewportSize({ width: 1360, height: 850 });
    const last = win(p, 'terminal');
    await last.locator('.titlebar').click({ position: { x: 100, y: 8 } });
    await p.keyboard.press('Shift+Alt+KeyJ');
    await p.setViewportSize({ width: 1360, height: 490 });
    const low = await p.locator('#stage').boundingBox();
    assert.deepEqual(await box(last), tile('left-bottom', { w: low.width, h: low.height }));
    assert.deepEqual(errors, []);
    await c.close();
    console.log(label, 'Hälften, Viertel, Drittel und Zwei-Drittel per Taste, Maus und Auswahl');
  }
});
