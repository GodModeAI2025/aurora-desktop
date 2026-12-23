import fs from 'node:fs/promises';
import { save, settled, setup } from './utils.mjs';
import assert from 'node:assert/strict';
export const btn = (w, k) => w.locator('[data-do="' + k + '"]:visible').first();
export const system = (p, k) => p.locator('#system [data-do="' + k + '"]');
export const dock = (p, k) => p.locator('#dock [data-key="' + k + '"]');
export const confirm = (p) => p.locator('dialog[open] [type=submit]').click();
export const choice = (p, t) => p.locator('.menu-row').filter({ hasText: t }).first().click();
export const row = (w, path) => w.locator('[data-file="' + path + '"]');
export const documentRow = (w, name) => row(w, '/Dokumente/' + name);
export async function upload(p, click, files) {
  const chooser = p.waitForEvent('filechooser');
  await click();
  await (await chooser).setFiles(files);
}
export async function download(p, click) {
  const received = p.waitForEvent('download', { timeout: 12000 });
  await click();
  const d = await received;
  assert.equal(await d.failure(), null);
  return { name: d.suggestedFilename(), buffer: await fs.readFile(await d.path()) };
}
export async function waitText(loc, expected) {
  await loc.filter({ hasText: expected }).first().waitFor({ state: 'visible', timeout: 8500 });
}
export async function waitValue(loc, expected) {
  const el = await loc.elementHandle();
  await (await el.ownerFrame()).waitForFunction(([e, v]) => e.value === v, [el, expected], { timeout: 8000 });
}
export async function restart(p) {
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('body[data-ready=true]');
  await settled(p);
}
export async function session(browser, name, url, test, options = {}) {
  const state = await setup(browser, url, options);
  const rows = [];
  const log = async (key, observed = true) => {
    console.log(name, key);
    rows.push({ key, observed });
    await save(name + '.json', rows);
  };
  await test({ ...state, log });
  assert.deepEqual(state.errors, []);
  assert.deepEqual(state.bad, []);
  await log('Kein JavaScript- oder HTTP-Fehler');
  await state.c.close();
}
// At phone size the way to an app leads over the home screen.
export async function home(p, id) {
  if (await p.locator('#homebar').isVisible()) await p.locator('#homebar').click();
  await p.locator('body.home').waitFor();
  await p.locator('#dock [data-key="' + id + '"], .page [data-key="' + id + '"]').first().click();
}
export const quiet = async (p) => {
  for (const b of await p.locator('#notices [data-do=dismiss]').all()) await b.click();
};
// Text in the search field keeps the first Escape to itself in some browsers.
export async function closeSearch(p) {
  await p.locator('.spot-input input').fill('');
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
}
// Checks that do not depend on each other. One that fails does not hide the next.
export function steps(name) {
  const failed = [];
  return {
    async step(text, run) {
      try {
        await run();
        console.log(name, text);
      } catch (error) {
        failed.push(text);
        console.log(name, 'FEHLER', text, '·', error.message.slice(0, 1500));
      }
    },
    finish: () => assert.deepEqual(failed, []),
  };
}
