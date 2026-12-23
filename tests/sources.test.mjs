import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSources, readSource, sourceAddress } from '../src/core/sources.js';
const original = globalThis.fetch;
afterEach(() => (globalThis.fetch = original));
// Answers by address. What is missing fails the way the browser reports a server without CORS.
function answers(map) {
  globalThis.fetch = async (url) => {
    const { host, pathname, searchParams } = new URL(url),
      key = host + decodeURIComponent(pathname),
      reply = map[key + '?' + searchParams.get('page')] ?? map[key];
    if (reply === undefined) throw new TypeError('Failed to fetch');
    if (typeof reply === 'number') return new Response('{}', { status: reply });
    return new Response(typeof reply === 'string' ? reply : JSON.stringify(reply));
  };
}
const project = (path, extra) => ({
  html_url: 'https://github.com/' + path,
  name: path.split('/').pop(),
  size: 5,
  ...extra,
});
const source = (name) => ({ url: 'https://github.com/' + name, items: [project(name + '/eins')] });
const missing = /nichts Öffentliches gefunden/,
  silent = /antwortet nicht/;
test('Eigener GitLab-Server, dessen Gitea-Schnittstelle der Browser nicht lesen darf', async () => {
  const web_url = 'https://git.beispiel.test/gruppe/werkzeug';
  answers({ 'git.beispiel.test/api/v4/projects/gruppe/werkzeug': { web_url, name: 'Werkzeug' } });
  const found = await readSource('https://git.beispiel.test/gruppe/werkzeug');
  assert.deepEqual(
    found.items.map((i) => [i.url, i.name]),
    [[web_url, 'Werkzeug']],
  );
});
test('Tippfehler auf einem Gitea-Server heißt nicht Serverausfall, ein stummer Server schon', async () => {
  answers({
    'codeberg.org/api/v1/users/tippfehler/repos': 404,
    'codeberg.org/api/v1/repos/name/tippfehler': 404,
  });
  await assert.rejects(readSource('codeberg.org/tippfehler'), missing);
  await assert.rejects(readSource('codeberg.org/name/tippfehler'), missing);
  answers({});
  for (const path of ['gruppe', 'gruppe/werkzeug', 'gruppe/unter/werkzeug'])
    await assert.rejects(readSource('git.beispiel.test/' + path), silent);
});
test('Doppelte Quellen aus einer Sicherung belegen keinen der zwölf Plätze', () => {
  const own = Array.from({ length: 7 }, (_, i) => source('k' + i)),
    more = Array.from({ length: 9 }, (_, i) => source('neu' + i));
  const urls = (list) => cleanSources(list).map((s) => s.url);
  assert.deepEqual(
    urls([...own, ...own, ...more.slice(0, 3)]),
    [...own, ...more.slice(0, 3)].map((s) => s.url),
  );
  assert.deepEqual(urls([...own, ...more]), [...own, ...more].slice(0, 12).map((s) => s.url));
});
test('Unvollständige und unbrauchbare Listen', async () => {
  const list = 'api.github.com/users/konto/repos';
  answers({
    [list + '?1']: Array.from({ length: 50 }, (_, i) => project('konto/p' + i)),
    [list + '?2']: '<html>Wartung</html>',
  });
  await assert.rejects(readSource('konto'), /nicht vollständig geliefert/);
  answers({ [list]: [null, project('konto/da')] });
  assert.deepEqual(
    (await readSource('konto')).items.map((i) => i.name),
    ['da'],
  );
  answers({ [list]: [project('konto/x', { html_url: 'https://intern.test:3000/konto/x' })] });
  await assert.rejects(readSource('konto'), /kein öffentliches Projekt mit Inhalt/);
});
test('Adressen aus der Adresszeile', () => {
  const path = (text) => sourceAddress(text).path;
  assert.equal(path('github.com/konto/Eins/tree/main'), 'konto/Eins');
  assert.equal(path('https://github.com/konto/Eins.git'), 'konto/Eins');
  assert.equal(path('gitlab.com/gruppe/unter/werkzeug/-/tree/main'), 'gruppe/unter/werkzeug');
  assert.equal(sourceAddress('http://github.com/konto').origin, 'https://github.com');
  assert.throws(() => sourceAddress('http://name:wort@github.com/konto'), /Zugangsdaten/);
});
test('Überlange Adresse einer Quelle aus einer Sicherung', () => {
  assert.deepEqual(cleanSources([source('x'.repeat(400))]), []);
});
test('Überlange Adressen und Riesenlisten füllen weder Speicher noch Stapel', async () => {
  const long = 'https://seite.test/' + 'x'.repeat(5000),
    list = 'api.github.com/users/konto/repos';
  answers({ [list]: [project('konto/da', { homepage: long }), project('konto/' + 'y'.repeat(400))] });
  const { items } = await readSource('konto');
  assert.deepEqual(
    items.map((i) => [i.name, i.page]),
    [['da', '']],
  );
  answers({ [list]: Array.from({ length: 300000 }, () => project('konto/p')) });
  assert.equal((await readSource('konto')).items.length, 300);
});
