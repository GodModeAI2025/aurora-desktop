import fs from 'node:fs/promises';
import { resolve, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const args = process.argv.slice(2);
const custom = args[0] === '--local';
if (args.length && (!custom || args.length !== 3))
  throw Error('npm run build -- --local /pfad/ausgabe.json /pfad/ziel');
const dest = custom ? resolve(args[2]) : root;
const outside = (path) => relative(root, path).startsWith('..' + sep);
if (custom && (!outside(dest) || !outside(resolve(args[1]))))
  throw Error('Persönliche Ausgabe und Zuordnung außerhalb des Repositories anlegen.');
const edition = custom ? JSON.parse(await fs.readFile(args[1], 'utf8')) : {};
const read = (f) => fs.readFile(f, 'utf8');
const sources = (await fs.readdir('src', { recursive: true })).sort();
const allSource =
  (await Promise.all(sources.filter((x) => x.endsWith('.js')).map((x) => read(join('src', x))))).join('\n') +
  JSON.stringify(edition);
const icons = JSON.parse(await read('node_modules/lucide-static/icon-nodes.json'));
const shapes = {};
// A few action IDs also name a glyph. Keep persisted IDs stable across Lucide renames.
const aliases = {
  history: 'rotate-ccw-clock',
  'plus-circle': 'circle-plus',
  'minus-circle': 'circle-minus',
  'alert-circle': 'circle-exclamation-point',
  'circle-alert': 'circle-exclamation-point',
  'circle-help': 'circle-question-mark',
  'archive-restore': 'archive-arrow-up',
  'book-marked': 'book-bookmark',
  bike: 'motorbike',
  'trash-2': 'trash',
  'file-code-2': 'file-code-corner',
  'arrow-right-square': 'square-arrow-right',
};
const iconNames = new Set([...allSource.matchAll(/['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]));
for (const name of iconNames) {
  const key = Object.hasOwn(aliases, name) ? aliases[name] : name;
  if (!Object.hasOwn(icons, key)) continue;
  shapes[name] = icons[key]
    .map(
      ([tag, attr]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attr)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('');
}
const svg = await read('assets/aurora.svg');
const brand = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const photo = 'data:image/webp;base64,' + (await fs.readFile('assets/abendsee.webp')).toString('base64');
const version = JSON.parse(await read('package.json')).version;
const licenses = Object.fromEntries(
  await Promise.all(
    (await fs.readdir('licenses'))
      .filter((n) => n.endsWith('.txt'))
      .sort()
      .map(async (n) => [n.slice(0, -4), await read('licenses/' + n)]),
  ),
);
const strings = { edition, shapes, brand, photo, version, licenses };
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  charset: 'utf8',
  target: ['safari17', 'chrome116', 'firefox121'],
  write: false,
  legalComments: 'inline',
  minify: true,
  plugins: [
    {
      name: 'aurora-assets',
      setup(b) {
        b.onResolve({ filter: /^aurora:assets$/ }, (args) => ({ path: args.path, namespace: 'aurora' }));
        b.onLoad({ filter: /.*/, namespace: 'aurora' }, () => ({
          contents: Object.entries(strings)
            .map(([key, value]) => 'export const ' + key + '=' + JSON.stringify(value) + ';')
            .join('\n'),
        }));
      },
    },
  ],
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = (
  await Promise.all(['base', 'icons', 'shell', 'windows', 'apps'].map((n) => read('src/ui/' + n + '.css')))
).join('\n');
const template = await read('src/shell.html');
const page = template
  .replace('<!-- manifest -->', custom ? '' : '<link rel="manifest" href="./manifest.webmanifest">')
  .replace('@@BRAND@@', () => brand)
  .replace('/* styles */', () => css)
  .replace('/* program */', () => js);
await fs.mkdir(dest, { recursive: true });
await fs.writeFile(join(dest, 'index.html'), page);
if (!custom) {
  for (const size of [192, 512])
    await fs.writeFile(
      'assets/icon-' + size + '.png',
      new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng(),
    );
  const sw = await read('src/worker.js');
  const hash = createHash('sha256')
    .update(page)
    .update(await read('manifest.webmanifest'))
    .update(sw)
    .digest('hex')
    .slice(0, 16);
  await fs.writeFile('sw.js', sw.replace('__REV__', hash));
} else {
  await fs.copyFile('scripts/serve.mjs', join(dest, 'start.mjs'));
  await fs.copyFile('scripts/Start.command', join(dest, 'Start.command'));
  await fs.chmod(join(dest, 'Start.command'), 0o755);
}
console.log(
  (custom ? 'Lokale Ausgabe' : 'Webausgabe') +
    ' · ' +
    Math.ceil(Buffer.byteLength(page) / 1024) +
    ' KB · ' +
    Object.keys(shapes).length +
    ' Symbole',
);
