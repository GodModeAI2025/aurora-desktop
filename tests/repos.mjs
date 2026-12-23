import assert from 'node:assert/strict';
import { catalog } from '../src/catalog.js';
// Fails as soon as an own public repository is missing here, was renamed or is no longer public.
// Forks stay out, and so do these four, which hold nothing but a licence and a heading.
const empty = ['AI-DevTeam', 'SpaceMD', 'jubilant-umbrella', 'trial'];
const found = [];
for (let page = 1; ; page++) {
  const response = await fetch(
    'https://api.github.com/users/GodModeAI2025/repos?per_page=100&page=' + page,
    process.env.GITHUB_TOKEN ? { headers: { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } } : {},
  );
  assert(response.ok, 'GitHub antwortet mit ' + response.status);
  const list = await response.json();
  found.push(...list);
  if (list.length < 100) break;
}
const linked = new Map(
  [...catalog({}).values()].filter((a) => a.repo).map((a) => [a.repo.split('/').pop(), a]),
);
// The desktop itself is linked in its own menu.
const own = found.filter((r) => !r.private && !r.fork && r.name !== 'aurora-desktop'),
  names = own.filter((r) => !empty.includes(r.name));
const problems = [
  ...names.filter((r) => !linked.has(r.name)).map((r) => r.name + ' fehlt im Katalog'),
  ...[...linked.keys()]
    .filter((name) => !names.some((r) => r.name === name))
    .map((name) => name + ' gehört nicht in den Katalog'),
  ...own.filter((r) => empty.includes(r.name) && r.size > 2).map((r) => r.name + ' hat inzwischen Inhalt'),
  ...names
    .filter((r) => r.has_pages && linked.get(r.name)?.kind === 'repo' && !linked.get(r.name).page)
    .map((r) => r.name + ' hat inzwischen eine eigene Webseite'),
];
assert.deepEqual(problems, []);
console.log(names.length, 'eigene öffentliche Repositories, alle im Katalog');
