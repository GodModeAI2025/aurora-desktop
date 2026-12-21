export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
export const esc = (value) =>
  String(value ?? '').replace(
    /[<>"'&]/g,
    (k) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[k],
  );
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const fold = (s) =>
  String(s ?? '')
    .toLocaleLowerCase('de')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .trim();
export const match = (s, query) =>
  fold(query)
    .split(/\s+/)
    .every((term) => fold(s).includes(term));
export const collate = new Intl.Collator('de', { sensitivity: 'base', numeric: true }).compare;
export const uid = () =>
  globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
export const formatDate = (t, options = { dateStyle: 'short', timeStyle: 'short' }) =>
  new Intl.DateTimeFormat('de-DE', options).format(t);
export function bytes(n) {
  if (n < 1024) return n + ' B';
  const unit = Math.min(3, Math.floor(Math.log(n) / Math.log(1024)));
  return (
    (n / 1024 ** unit).toLocaleString('de-DE', { maximumFractionDigits: 1 }) +
    ' ' +
    ['B', 'KB', 'MB', 'GB'][unit]
  );
}
export function el(tag, css, content) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (content != null) node.innerHTML = content;
  return node;
}
export function download(data, name, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[/\\\x00-\x1f]/g, '-');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function choose(accept = '', many = false, folder = false) {
  return new Promise((resolve) => {
    const f = el('input');
    f.type = 'file';
    f.accept = accept;
    f.multiple = many;
    if (folder) f.webkitdirectory = true;
    f.onchange = () => resolve([...f.files]);
    f.oncancel = () => resolve([]);
    f.click();
  });
}
export function on(node, type, callback, signal, options = {}) {
  node.addEventListener(type, callback, signal ? { ...options, signal } : options);
}
export function delegate(node, type, selector, callback, signal) {
  on(
    node,
    type,
    (e) => {
      const target = e.target.closest?.(selector);
      if (target && node.contains(target)) callback(target, e);
    },
    signal,
  );
}
export function parseURL(input, httpsOnly = false) {
  const t = String(input ?? '').trim();
  if (!t || /[\u0000-\u0020\\]/.test(t)) throw Error('Bitte gib eine gültige Adresse ein.');
  let u;
  try {
    u = new URL(t.includes(':') ? t : 'https://' + t);
  } catch {}
  if (
    !u ||
    !u.hostname ||
    u.username ||
    u.password ||
    !(u.protocol === 'https:' || (!httpsOnly && u.protocol === 'http:'))
  )
    throw Error('Verwende eine Webadresse ohne eingebettete Zugangsdaten.');
  return u.href;
}
export function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 24576)
    s += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return s;
}
export function unbase64(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export function percentage(n, total) {
  return Math.min(100, Math.max(0, Math.round((n * 100) / (total || 1))));
}
export function jsonGet(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('aurora.1.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function jsonPut(key, value) {
  try {
    localStorage.setItem('aurora.1.' + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function fail(message) {
  throw Error(message);
}
export function report(error) {
  return error?.name === 'QuotaExceededError'
    ? 'Speicher voll. Exportiere deine Dateien und schaffe Platz.'
    : error?.message || 'Die Aktion konnte nicht abgeschlossen werden.';
}
export function plural(count, singular, plural = singular + 'en') {
  return count.toLocaleString('de-DE') + ' ' + (count === 1 ? singular : plural);
}
export function plain(text, limit = 96) {
  return typeof text === 'string'
    ? text
        .replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '')
        .trim()
        .slice(0, limit)
    : '';
}
export const isNarrow = () => matchMedia('(max-width: 720px), (max-height: 470px)').matches;
export const isTouch = () => matchMedia('(pointer:coarse)').matches;
