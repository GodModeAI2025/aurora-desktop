import assert from 'node:assert/strict';
import { both, engines, front, launch, save, setup, shot, win } from './utils.mjs';
import { btn, choice, dock, home, system, waitText, waitValue } from './actions.mjs';
let n = 0;
await both(async (browser, name, url) => {
  const report = [];
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [820, 900],
    [568, 320],
  ]) {
    const { p, c, errors, bad } = await setup(browser, url, {
      viewport: { width, height },
      colorScheme: width === 390 ? 'dark' : 'light',
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(5800);
    const lib = win(p, 'library'),
      key = name + '-' + width,
      phone = width <= 720 || height <= 470;
    if (phone) {
      assert.equal(await p.locator('.window').count(), 0);
      await shot(p, key + '-home');
    }
    for (const id of [
      'calculator',
      'terminal',
      'MDDIFF',
      'workshop',
      'settings',
      'transfer',
      'help',
      'install',
      'files',
      'editor',
      'browser',
    ]) {
      if (phone) await home(p, 'library');
      await lib.locator('[data-launch="' + id + '"]').tap();
      const w = await front(p, id);
      const data = await w.evaluate((node) => {
        const issues = [];
        const box = (x) => x.getBoundingClientRect();
        const rect = box(node);
        for (const e of [
          node,
          ...node.querySelectorAll(
            '.titlebar,.window-tools,.surface,.paper,.pref-group,.pref,.edit-content,.file-row,.file-head,.build-view,.build-tools,.terminal-screen,.reader,.sheet-body,.num-grid,.file-list,button,.web-address,select',
          ),
        ]) {
          if (!e.getClientRects().length) continue;
          const { x, y, width, height } = box(e);
          const title = e.getAttribute('aria-label') || e.title || e.textContent.trim().substring(0, 20);
          const klass = e.className || e.tagName;
          if (
            e.scrollWidth > e.clientWidth + 3 &&
            getComputedStyle(e).overflowX !== 'auto' &&
            e.tagName !== 'SELECT'
          )
            issues.push(['overflow', klass, title, e.scrollWidth, e.clientWidth]);
          if (!e.matches('button,a') || e.disabled || e.closest('[inert]')) continue;
          const cx = x + width / 2,
            cy = y + height / 2;
          const edge = box(e.closest('.titlebar,.surface') || node);
          if (cy > edge.bottom || cy < edge.top || cx > edge.right || cx < edge.left) continue;
          if (!e.contains(document.elementFromPoint(cx, cy)) && e.closest('.titlebar'))
            issues.push(['miss', klass, title, Math.round(cx), Math.round(cy)]);
        }
        return { width: rect.width, height: rect.height, issues };
      });
      console.log(key, id, JSON.stringify(data.issues).slice(0, 325));
      if (data.issues.length) n++;
      if (width === 320 || width === 568 || data.issues.length) await shot(p, key + '-' + id);
      if (id === 'calculator') {
        for (const k of ['6', '×', '7', '=']) await w.locator('[data-key="' + k + '"]').tap();
        await waitValue(w.locator('input'), '42');
      }
      if (id === 'editor' && height > 470) {
        await w.locator('textarea').fill('# Text auf dem Telefon');
        await waitText(w.locator('.save-state'), 'Gesichert');
        await btn(w, 'view').tap();
        await waitText(w.locator('.markdown h1'), 'Text auf dem Telefon');
      }
      if (id === 'files') await waitText(w.locator('.file-list'), 'Willkommen.md');
      if (phone) {
        await btn(w, 'options').tap();
        await choice(p, 'Schließen');
      } else await btn(w, 'close').tap();
      await w.waitFor({ state: 'detached' });
      if (phone) await p.locator('body.home').waitFor();
      else await front(p, 'library');
      report.push({ id, key, ...data });
      await save(name + '.json', report);
    }
    await system(p, 'spot').tap();
    const field = p.locator('.spot-input input');
    await field.fill('Rechner');
    await p.locator('#search-results [role=option]').first().tap();
    await front(p, 'calculator');
    if (phone) {
      await p.locator('#homebar').tap();
      await win(p, 'calculator').waitFor({ state: 'hidden' });
      await home(p, 'calculator');
    } else {
      await btn(win(p, 'calculator'), 'min').tap();
      await win(p, 'calculator').waitFor({ state: 'hidden' });
      await dock(p, 'calculator').tap();
    }
    await front(p, 'calculator');
    await system(p, 'spaces').tap();
    await p.locator('.overview-item').filter({ hasText: 'Programme' }).tap();
    await front(p, 'library');
    await shot(p, key + '-ende');
    assert.deepEqual(errors, []);
    assert.deepEqual(bad, []);
    await c.close();
  }
});
// Windows reports a long press only when the finger lifts. That must not close the menu again.
const chromium = engines.filter((name) => name.startsWith('chrom'));
if (chromium.length)
  await both(
    async (_, name, url) => {
      const browser = await launch(name, false, ['--blink-settings=showContextMenuOnMouseUp=true']);
      const { p, c, errors } = await setup(browser, url, {
        viewport: { width: 1180, height: 820 },
        hasTouch: true,
        reducedMotion: 'reduce',
      });
      const cdp = await c.newCDPSession(p);
      await p.evaluate(() =>
        addEventListener('contextmenu', (e) => (document.body.dataset.real = e.isTrusted), true),
      );
      for (const spot of [dock(p, 'files'), p.locator('.window.active .traffic [data-do=max]')]) {
        const r = await spot.boundingBox();
        const press = cdp.send('Input.synthesizeTapGesture', {
          x: r.x + r.width / 2,
          y: r.y + r.height / 2,
          duration: 1100,
          gestureSourceType: 'touch',
        });
        await p.waitForTimeout(900);
        assert(await p.locator('.popup').isVisible());
        await press;
        await p.locator('body[data-real=true]').waitFor({ state: 'attached' });
        await p.waitForTimeout(200);
        assert(await p.locator('.popup').isVisible(), 'Menü schließt sich beim Loslassen');
        await p.keyboard.press('Escape');
        await p.evaluate(() => delete document.body.dataset.real);
      }
      assert.deepEqual(errors, []);
      await browser.close();
      console.log(name, 'Langes Drücken: Menü bleibt nach dem Loslassen offen');
    },
    chromium,
  );
assert.equal(n, 0);
