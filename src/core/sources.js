import { parseURL, plain } from './base.js';

// Accounts and single projects on GitHub, GitLab and Gitea or Forgejo. Their public interfaces answer
// a browser directly, so no server of Aurora stands in between.
const most = 300;
const clean = (path) => path.replace(/\/-\/.*$/, '').replace(/^\/+|\/+$|\.git$/g, '');
const web = (address) => {
  try {
    return parseURL(address);
  } catch {
    return '';
  }
};

// Everything here may come from a foreign server or a backup file.
export function cleanSources(list) {
  if (!Array.isArray(list)) return [];
  const known = new Set();
  return list.flatMap((s) => {
    const url = web(s?.url);
    if (!url || url.length > 300 || known.size >= 12 || known.has(url) || !Array.isArray(s.items)) return [];
    known.add(url);
    const { origin } = new URL(url);
    return {
      url,
      name: plain(s.name, 80) || new URL(url).host,
      time: Number(s.time) || 0,
      more: s.more === true,
      items: s.items.slice(0, most).flatMap((i) => {
        const address = web(i?.url);
        // A project belongs to the server that listed it.
        if (!address || address.length > 300 || new URL(address).origin !== origin) return [];
        const page = web(i.page);
        return {
          url: address,
          name: plain(i.name, 80) || clean(new URL(address).pathname),
          about: plain(i.about, 300),
          // Twelve such lists have to fit into the small storage beside everything else.
          page: page.length > 300 ? '' : page,
        };
      }),
    };
  });
}
async function get(url) {
  let response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Error(
      new URL(url).host + ' antwortet nicht. Prüfe die Verbindung oder ob der Server Browser zulässt.',
    );
  }
  if (response.status === 404) return null;
  if ([403, 429].includes(response.status))
    throw Error(new URL(url).host + ' nimmt gerade keine weiteren Abfragen an. Versuche es später erneut.');
  if (!response.ok) throw Error(new URL(url).host + ' meldet Fehler ' + response.status + '.');
  return response.json().catch(() => null);
}
async function pages(url) {
  let items = [];
  for (let page = 1; items.length < most; page++) {
    const list = await get(url + (url.includes('?') ? '&' : '?') + 'page=' + page);
    if (!Array.isArray(list)) {
      if (page === 1) return null;
      throw Error(
        new URL(url).host + ' hat die Liste nicht vollständig geliefert. Versuche es später erneut.',
      );
    }
    items = items.concat(list);
    if (list.length < 50) break;
  }
  return items;
}
// GitHub, Gitea and Forgejo describe a project with the same words, GitLab with its own.
const shape = (r) => ({
  url: r.html_url || r.web_url,
  name: r.name,
  about: r.description || '',
  page: r.homepage || r.website || '',
  skip: !!r.fork || !!r.forked_from_project || r.empty === true || r.empty_repo === true || r.size === 0,
});
export function sourceAddress(text) {
  let t = text.trim();
  if (/^[\w.-]+(\/[\w.-]+)?$/.test(t) && !/^[\w-]+(\.[\w-]+)+(\/|$)/.test(t)) t = 'github.com/' + t;
  const u = new URL(parseURL(t.replace(/^http:/i, 'https:'), true));
  let path = clean(u.pathname);
  // Behind account and project GitHub names a branch or a tab of its page.
  if (u.host === 'github.com') path = path.split('/').slice(0, 2).join('/');
  if (!path) throw Error('Nenne ein Konto oder ein Projekt, zum Beispiel gitlab.com/gruppe.');
  return { origin: u.origin, host: u.host, path };
}
export async function readSource(text) {
  const { origin, host, path } = sourceAddress(text),
    id = encodeURIComponent(path),
    parts = path.split('/');
  const gitlab = async () => {
    const api = origin + '/api/v4/';
    const one = parts.length > 1 && (await get(api + 'projects/' + id));
    if (one?.web_url) return [[one], true];
    const list =
      (await pages(api + 'groups/' + id + '/projects?per_page=50&include_subgroups=true')) ||
      (parts.length === 1 && (await pages(api + 'users/' + id + '/projects?per_page=50')));
    return list && [list];
  };
  const others = async (api, size) => {
    if (parts.length > 2) return null;
    const one = parts.length > 1 && (await get(api + 'repos/' + parts.map(encodeURIComponent).join('/')));
    if (one) return one.html_url ? [[one], true] : null;
    const list = parts.length === 1 && (await pages(api + 'users/' + id + '/repos?' + size + '=50'));
    return list && [list];
  };
  let found;
  if (host === 'github.com') found = await others('https://api.github.com/', 'per_page');
  else if (host === 'gitlab.com') found = await gitlab();
  else {
    // An own server may be either. The interface that does not fit often gives an answer that the
    // browser withholds, so only two failures in a row mean that nothing answers.
    // shortcut: a GitLab server that refuses further requests counts as silent, until someone meets one
    let first;
    found =
      (await others(origin + '/api/v1/', 'limit').catch((e) => void (first = e))) ||
      (await gitlab().catch((e) => {
        if (first || parts.length > 2) throw first || e;
      }));
  }
  if (!found) throw Error('Dort wurde nichts Öffentliches gefunden. Prüfe die Schreibweise.');
  const [list, single] = found;
  const items = list
    .filter(Boolean)
    .map(shape)
    .filter((r) => single || !r.skip);
  const [source] = cleanSources([
    {
      url: origin + '/' + path,
      name: host.replace(/\.com$|\.org$/, '') + ' · ' + path,
      time: Date.now(),
      more: list.length >= most,
      items,
    },
  ]);
  if (!source.items.length) throw Error('Dort liegt kein öffentliches Projekt mit Inhalt.');
  return source;
}
