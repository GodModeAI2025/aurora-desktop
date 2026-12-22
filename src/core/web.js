import { parseURL } from './base.js';

export const engines = {
  bing: ['Bing', 'https://www.bing.com/search?q='],
  duck: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  startpage: ['Startpage', 'https://www.startpage.com/sp/search?query='],
  google: ['Google', 'https://www.google.com/search?q='],
};
// All of these were opened inside Aurora's restricted frame in Chromium and WebKit.
export const firstSites = [
  { name: 'Wikivoyage', url: 'https://de.wikivoyage.org/' },
  { name: 'Wörterbuch DWDS', url: 'https://www.dwds.de/' },
  {
    name: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org/export/embed.html?bbox=5.8,47.2,15.1,55.1&layer=mapnik',
  },
  { name: 'Projekt Gutenberg', url: 'https://www.projekt-gutenberg.org/' },
  { name: 'Excalidraw', url: 'https://excalidraw.com/' },
  { name: 'Windkarte', url: 'https://earth.nullschool.net/' },
];
// Sites that sent X-Frame-Options or frame-ancestors on 22 December 2026. The browser refuses to show
// them in a frame and does not tell the page, so known ones open in their own window right away.
// The list only saves a click. Unknown sites offer the same button, and the choice is remembered.
const locked =
  'apple.com bahn.de bund.de bundestag.de chatgpt.com claude.ai deepl.com duckduckgo.com duden.de dwd.de ecosia.org facebook.com github.com google.com heise.de instagram.com leo.org linkedin.com metager.de mojeek.com developer.mozilla.org netflix.com openstreetmap.org qwant.com reddit.com search.brave.com spiegel.de stackoverflow.com startpage.com sueddeutsche.de tagesschau.de w3.org wetter.com wikipedia.org x.com ycombinator.com youtube.com zdf.de'.split(
    ' ',
  );
const free = ['https://www.openstreetmap.org/export/embed.html', 'https://www.youtube.com/embed/'];
export const hostOf = (url) => new URL(url).hostname.replace(/^www\./, '');
const inside = (host, list) => list.some((d) => host === d || host.endsWith('.' + d));
export function isLocked(url, remembered = []) {
  const host = hostOf(url);
  if (remembered.includes(host)) return true;
  if (host === 'bing.com') return !new URL(url).pathname.startsWith('/search');
  return inside(host, locked) && !free.some((start) => url.startsWith(start));
}
// An address if it looks like one, a search otherwise.
export function address(input, engine) {
  const text = String(input ?? '').trim();
  if (!text) throw Error('Gib eine Webadresse oder einen Suchbegriff ein.');
  const scheme = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:javascript|data|file|blob|about|mailto):)/i.test(text);
  if (scheme) return parseURL(text);
  // Name and password must not end up in a search.
  if (/^[^\s/:@]+:\S+@[^\s@]+$/.test(text))
    throw Error('Verwende eine Webadresse ohne eingebettete Zugangsdaten.');
  // Routers and local servers rarely have a certificate.
  if (/^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:]+\])(?::\d+)?(?:[/?#]\S*)?$/i.test(text))
    return parseURL('http://' + text);
  if (/^[^\s/?#:@]+\.[^\s/?#:@.\d][^\s/?#:@.]+(?::\d+)?(?:[/?#]\S*)?$/.test(text))
    return parseURL('https://' + text);
  return parseURL((engines[engine] || engines.bing)[1] + encodeURIComponent(text.slice(0, 500)));
}
// YouTube refuses its watch pages but offers a player for embedding.
export function adapt(url) {
  const u = new URL(url),
    host = hostOf(url);
  const id =
    host === 'youtu.be'
      ? u.pathname.slice(1)
      : ['youtube.com', 'm.youtube.com'].includes(host)
        ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1]
        : '';
  return /^[\w-]{11}$/.test(id || '') ? player + id : url;
}
export const player = 'https://www.youtube-nocookie.com/embed/';
// The player refuses to run without a page around it.
export const outside = (url) =>
  url.startsWith(player) ? 'https://www.youtube.com/watch?v=' + url.slice(player.length) : url;
