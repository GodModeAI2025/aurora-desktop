// Start the real catalogue tiles. Test content and destination, not the iframe's load event alone.
import { both, setup, shot, save, local, closing } from './utils.mjs';
import { choice } from './actions.mjs';
import { catalog } from '../src/catalog.js';
import assert from 'node:assert/strict';
const web = catalog({}),
  pages = process.env.PAGES === '1' || process.argv.includes('--pages'),
  filter = process.env.ONLY?.split(',');
await both(async (browser, name, url) => {
  const { p, c, errors, bad } = await setup(browser, url, {
    viewport: { width: 1360, height: 875 },
    reducedMotion: 'reduce',
  });
  const report = [],
    blocked = [];
  // No sign-in, external API calls, user content or monitoring requests during the inventory.
  const allowed = new Set([
    new URL(url).origin,
    'https://godmodeai2025.github.io',
    'https://thinkdifferentai.de',
    'https://cdnjs.cloudflare.com',
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com',
  ]);
  await c.route('**/*', (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (
      ['file:', 'data:', 'blob:', 'about:'].includes(u.protocol) ||
      (['GET', 'HEAD'].includes(req.method()) &&
        allowed.has(u.origin) &&
        (!process.env.NO_EXTERNAL || u.origin === new URL(url).origin))
    )
      return route.continue();
    blocked.push(u.hostname);
    return route.abort('blockedbyclient');
  });
  const lib = p.locator('.library-window');
  if (pages) await lib.locator('[data-section=repo]').click();
  const ids = await lib.locator('[data-launch]').evaluateAll((nodes) => nodes.map((b) => b.dataset.launch));
  const planned = ids.filter(
    (id) =>
      (pages ? web.get(id)?.page : !web.has(id) || web.get(id).url) && (!filter || filter.includes(id)),
  );
  if (!filter)
    for (const a of web.values()) if (pages ? a.page : a.kind === 'web') assert(ids.includes(a.id), a.name);
  assert(planned.length);
  for (const id of planned) {
    const button = lib.locator('[data-launch="' + id + '"]');
    const app = web.get(id),
      tab = app?.features.includes('tab');
    const row = { id, name: await button.getAttribute('aria-label') };
    let child, win, content;
    try {
      const later = tab ? c.waitForEvent('page', { timeout: 14000 }) : null;
      await button.scrollIntoViewIfNeeded();
      await button.click({ button: pages ? 'right' : 'left' });
      if (pages) await choice(p, 'Webseite öffnen');
      if (tab) {
        child = await later;
        await child.waitForLoadState('domcontentloaded', { timeout: 24000 });
        content = child.mainFrame();
      } else {
        win = p.locator('.active[data-app="' + id + '"]');
        await win.waitFor({ state: 'visible' });
        const frame = win.locator('iframe');
        if (
          (await win.getByText('Lokalen Server starten', { exact: true }).isVisible()) &&
          process.env.FILE
        ) {
          row.direkt = 'Start.command';
          row.ok = true;
          continue;
        }
        await frame.waitFor({ state: 'visible' });
        content = await (await frame.elementHandle()).contentFrame();
        if (app?.url || !id.startsWith('bos-'))
          await win.locator('.loading').waitFor({ state: 'detached', timeout: 24000 });
      }
      const u = new URL(content.url());
      if (!local && app) assert.equal(u.href, pages ? app.page : app.url);
      if (local && app?.url && !pages) assert.equal(u.origin, new URL(url).origin);
      if (!app?.url && id.startsWith('bos-')) assert.equal(u.protocol, 'about:');
      row.origin = u.protocol === 'file:' ? 'file:' : u.protocol === 'about:' ? 'sandbox' : u.origin;
      row.path = u.protocol === 'file:' ? u.pathname.split('/Aurora-lokal/').at(-1) : u.pathname;
      await content.waitForFunction(
        () =>
          document.readyState !== 'loading' &&
          document.body &&
          (document.body.innerText.trim().length > 20 ||
            document.querySelector('canvas, [role=application]')),
        {},
        { timeout: 13000 },
      );
      await content.waitForTimeout(300);
      Object.assign(
        row,
        await content.evaluate(() => {
          const visible = (x) =>
            x.getBoundingClientRect().width > 0 &&
            x.getBoundingClientRect().height > 0 &&
            getComputedStyle(x).visibility !== 'hidden';
          const controls = [
            ...document.querySelectorAll(
              'button,a,input,select,textarea,canvas,[role=button],summary,[tabindex="0"]',
            ),
          ].filter(visible);
          const first = controls.find(
            (b) => b.getBoundingClientRect().y >= 0 && b.getBoundingClientRect().bottom <= innerHeight,
          );
          return {
            title: Array.from(document.title).slice(0, 104).join(''),
            chars: document.body.innerText.trim().length,
            visible: controls.length,
            first: first?.tagName || '',
            width: innerWidth,
            overflow: document.documentElement.scrollWidth - innerWidth,
            page: Array.from(document.body.innerText).slice(0, 68).join('').replace(/\s+/g, ' '),
            active: document.readyState,
          };
        }),
      );
      assert(
        !/404 -|Page not found|site can.t be reached|Adresse nicht gefunden/i.test(
          row.title + ' ' + row.page,
        ),
      );
      assert(row.chars > 14 || row.visible > 0);
      if (!pages) assert(row.visible > 0, 'kein sichtbares Bedienelement');
      if (id.startsWith('bos-')) {
        const check = await content.evaluate(async () => {
          const api = window.BOS,
            ref = api.home + '/Aurora-QA.txt';
          const sent = api.appId + ' · eigener Test';
          const awake = await api.ping();
          await api.writeFile(ref, sent);
          const read = await api.readFile(ref);
          const listed = (await api.list(api.home)).entries.find((item) => item.path === ref);
          await api.remove(ref);
          return (
            awake.appId === api.appId &&
            read.content === sent &&
            listed?.type === 'file' &&
            !(await api.exists(ref)).exists
          );
        });
        assert(check, 'App-Speicher nicht erreichbar');
        row.bridge = true;
      }
      if (!row.first && !pages) row.offscreen = true;
      if (process.env.SHOTS !== 'no' || row.offscreen) await shot(child || p, name + '-' + id);
      row.ok = true;
    } catch (error) {
      row.ok = false;
      row.error = String(error).slice(0, 320);
      await shot(child || p, name + '-' + id + '-error').catch(() => {});
    } finally {
      if (child) await child.close();
      if (win && (await win.count())) await closing(p, win, true);
      row.errors = errors.splice(0);
      row.bad = bad.splice(0);
      row.external = [...new Set(blocked.splice(0))];
      if (row.errors.length || row.bad.length) row.ok = false;
      report.push(row);
      await save(name + '-catalog.json', report);
      console.log(
        name,
        id,
        row.ok ? 'ok' : 'CHECK',
        row.visible,
        row.chars,
        row.errors.length,
        row.bad.length,
        row.error?.slice(0, 70) || '',
      );
    }
  }
  await c.close();
  assert(
    report.every((r) => r.ok),
    JSON.stringify(report.filter((r) => !r.ok).map((r) => r.id)),
  );
});
