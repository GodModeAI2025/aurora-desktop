import { both, setup, open, closing, save, settled, shot } from './utils.mjs';
import assert from 'node:assert/strict';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
let failures = 0;
await both(async (browser, name, url) => {
  for (const colorScheme of ['light', 'dark']) {
    const { c, p, errors } = await setup(browser, url, { colorScheme, reducedMotion: 'reduce' });
    const report = [];
    await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
    const inspect = async (id) => {
      await settled(p);
      const data = await p.evaluate(async (tags) => {
        const { violations, passes, incomplete } = await axe.run(document, {
          iframes: false,
          runOnly: { type: 'tag', values: tags },
          resultTypes: ['violations'],
        });
        return {
          passes: passes.map((v) => v.id),
          manual: incomplete.map((v) => v.id),
          issues: violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map((n) => [n.target, n.failureSummary]),
          })),
        };
      }, tags);
      report.push({ id, ...data });
      failures += data.issues.length;
      await save(name + '-' + colorScheme + '-axe.json', report);
      console.log(
        name,
        colorScheme,
        id,
        data.issues.map((x) => x.id + ':' + x.nodes.length).join(',') || 'ok',
      );
      if (data.issues.length) await shot(p, name + '-' + colorScheme + '-' + id);
    };
    await inspect('library');
    for (const id of [
      'files',
      'editor',
      'calculator',
      'MDDIFF',
      'workshop',
      'browser',
      'terminal',
      'help',
      'transfer',
      'settings',
      'install',
    ]) {
      const w = await open(p, id);
      await inspect(id);
      await closing(p, w, true);
    }
    await p.locator('#system [data-do=spot]').click();
    await inspect('spot');
    await p.keyboard.press('Escape');
    await p.locator('#system [data-do=spaces]').click();
    await inspect('spaces');
    await p.keyboard.press('Escape');
    await p.locator('#system [data-do=center]').click();
    await inspect('center');
    await p.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    await c.close();
  }
});
assert.equal(failures, 0, 'Review the axe JSON reports');
