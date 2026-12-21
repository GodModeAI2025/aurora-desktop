// Calls Chrome's experimental tool discovery and execution API, no page stub.
import assert from 'node:assert/strict';
import { both, engines, win, front, settled, shot } from './utils.mjs';
import { session, confirm } from './actions.mjs';
import { catalog } from '../src/catalog.js';
const expected = [...catalog({}).values()]
  .filter((a) => ['builtin', 'web'].includes(a.kind) && !a.features.includes('tab') && a.id !== 'editor')
  .map((a) => a.id)
  .sort();
await both(
  (browser, name, url) =>
    session(browser, name, url, async ({ p, log }) => {
      const list = await p.evaluate(async () =>
        (await document.modelContext.getTools()).map((t) => [t.name, t.annotations?.readOnlyHint]).sort(),
      );
      assert.deepEqual(list, [
        ['aurora_anordnen', false],
        ['aurora_programme', true],
        ['aurora_starten', false],
      ]);
      await log('Registrierte Werkzeuge', list);
      const tool = (name, params = {}) =>
        p.evaluate(
          async ({ name, params }) => {
            const api = document.modelContext;
            const t = (await api.getTools()).find((t) => t.name === name);
            const val = await api.executeTool(t, params);
            return typeof val === 'string' ? JSON.parse(val) : val;
          },
          { name, params },
        );
      const all = await tool('aurora_programme');
      assert.equal(all.ok, true);
      assert.deepEqual(all.programme.map((v) => v.id).sort(), expected);
      assert(!JSON.stringify(all).includes('/Dokumente/'));
      const search = await tool('aurora_programme', { q: 'QR Studio' });
      assert(search.programme.find((v) => v.id === 'qr-studio'));
      await log('Nur öffentliche und eingebaute Programme, gefilterte Suche', {
        count: expected.length,
        hit: search.programme[0].name,
      });
      for (const [id, params] of [
        ['aurora_starten', { id: 'calculator' }],
        ['aurora_anordnen', {}],
      ]) {
        const geometry = () => win(p, 'library').boundingBox();
        const before = await geometry();
        const cancel = tool(id, params);
        await p.locator('dialog[open] [data-do=cancel]').click();
        assert.equal((await cancel).ok, false);
        assert.deepEqual(await geometry(), before);
        if (id === 'aurora_starten') assert.equal(await win(p, 'calculator').count(), 0);
        await log(id + ' abgelehnt');
        const pending = tool(id, params);
        await p.locator('dialog[open]').waitFor();
        await shot(p, name + '-' + id);
        await confirm(p);
        assert.equal((await pending).ok, true);
        await settled(p);
        if (id === 'aurora_starten') await front(p, 'calculator');
        else {
          const a = await geometry(),
            b = await win(p, 'calculator').boundingBox();
          assert(a.x + a.width <= b.x || b.x + b.width <= a.x);
        }
        await log(id + ' bestätigt und Wirkung sichtbar');
      }
    }),
  engines.filter((n) => n !== 'webkit'),
  true,
);
