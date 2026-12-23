import { chromium, webkit } from 'playwright';
import fs from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const proof = resolve(process.env.PROOF || 'test-results');
await fs.mkdir(proof, { recursive: true });
export const file = (n) => resolve(proof, n);
export const save = (n, x) =>
  fs.writeFile(file(n), typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x, null, 2));
export const shot = (p, n) => p.screenshot({ path: file(n + '.png'), animations: 'disabled', timeout: 8500 });
export const cssKey = (id) => '.window[data-app="' + id + '"]';
export const win = (p, id) => p.locator(cssKey(id)).last();
export const engines = (process.env.ENGINES || 'chromium,webkit').split(',');
export const local = process.env.EDITION;
export async function server() {
  if (process.env.TARGET) return { url: process.env.TARGET, stop: () => {} };
  if (process.env.FILE)
    return { url: pathToFileURL(resolve(local || root, 'index.html')).href, stop: () => {} };
  const port = Number(process.env.PORT) || Math.floor(31000 + Math.random() * 24000);
  const processPath = local ? resolve(local, 'start.mjs') : resolve(root, 'scripts/serve.mjs');
  const child = spawn(process.execPath, [processPath], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const response = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
  const url = 'http://127.0.0.1:' + port + '/';
  if (!String(response[0]).includes(url)) {
    child.kill();
    throw Error('Local server failed');
  }
  process.once('exit', () => child.kill());
  return { url, stop: () => child.kill() };
}
export async function launch(engine, experimental = false, extra = []) {
  const args =
    engine === 'webkit' ? [] : ['--enable-unsafe-swiftshader', '--disable-background-networking', ...extra];
  if (experimental) args.push('--enable-experimental-web-platform-features');
  return (engine === 'webkit' ? webkit : chromium).launch({
    headless: true,
    args,
    ...(engine === 'chrome' ? { executablePath: process.env.CHROME } : {}),
  });
}
export async function setup(browser, url, opt = {}, direct = false) {
  const c = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 1360, height: 850 },
    ...opt,
  });
  const p = await c.newPage();
  p.setDefaultTimeout(4800);
  p.setDefaultNavigationTimeout(24000);
  const errors = [],
    bad = [];
  p.on('pageerror', (err) => errors.push(String(err.stack || err).slice(0, 440)));
  p.on('response', (resp) => {
    if (resp.status() >= 400) bad.push([resp.status(), resp.url().split('?')[0].slice(0, 144)]);
  });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  try {
    await p.waitForSelector('body[data-ready=true]', { state: 'attached' });
  } catch {
    await shot(p, 'startup-error');
    throw Error(
      'Boot failed ' + JSON.stringify(errors) + ' ' + (await p.locator('body').innerText()).slice(0, 360),
    );
  }
  if (!direct) await settled(p);
  return { c, p, errors, bad };
}
export async function settled(p) {
  await p.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((v) => v.playState === 'running' && v.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}
export async function search(p, text) {
  await p.locator('#system [data-do=spot]').click();
  const field = p.locator('.spot-input input');
  await field.fill(text);
  await field.press('Enter');
  await settled(p);
}
export async function front(p, id) {
  await p.waitForSelector(cssKey(id) + '.active');
  await settled(p);
  return p.locator(cssKey(id) + '.active');
}
export async function open(p, id) {
  const library = p.locator('.library-window.active');
  if (!(await library.count())) await p.locator('#dock [data-key=library]').click();
  const field = library.locator('input[type=search]:visible');
  if (await field.count()) await field.fill('');
  if (!(await library.locator('[data-launch="' + id + '"]').count()))
    await library.locator('[data-section=all]:visible').first().click();
  await library.locator('[data-launch="' + id + '"]').click();
  return front(p, id);
}
export async function closing(p, w, confirm = false) {
  const locator = await w.getAttribute('id');
  await w.locator('.traffic [data-do=close]').click();
  if (confirm && (await p.locator('dialog[open]').count()))
    await p.locator('dialog[open] [type=submit]').click();
  await p.locator('#' + locator).waitFor({ state: 'detached' });
}
export async function both(fn, enginesToRun = engines, experimental = false) {
  const { url, stop } = await server();
  try {
    for (const name of enginesToRun) {
      const browser = await launch(name, experimental);
      try {
        await fn(browser, name, url);
      } catch (error) {
        for (const c of browser.contexts())
          for (const p of c.pages().slice(0, 2)) await shot(p, name + '-error').catch(() => {});
        throw error;
      } finally {
        await browser.close();
      }
    }
  } finally {
    stop();
  }
}
