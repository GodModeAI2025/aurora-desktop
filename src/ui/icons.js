import { esc, formatDate } from '../core/base.js';
import { shapes, brand } from 'aurora:assets';

export function icon(name, size = 17, stroke = 1.85) {
  if (name === 'aurora')
    return `<svg class="ic brand" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 32 30" fill="currentColor"><path d="M1 22Q5 20 9 12L14 3Q16 0 18 3L21 8L17 14L16 11L13 16Q8 23 1 22M4 27Q12 26 18 16L22 9Q23 7 24 10L31 24Q28 25 25 22L22 18Q16 27 4 27"/></svg>`;
  if (name === 'github')
    return `<svg class="ic" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.15c-3.21.7-3.88-1.36-3.88-1.36-.53-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.97.1-.75.4-1.26.74-1.55-2.56-.3-5.24-1.28-5.24-5.7 0-1.26.45-2.3 1.18-3.11-.12-.29-.51-1.47.12-3.06 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.24 2.77.12 3.06a4.49 4.49 0 0 1 1.18 3.11c0 4.43-2.69 5.4-5.25 5.69.42.36.78 1.06.78 2.13v3.27c0 .31.21.67.79.56A11.5 11.5 0 0 0 12 .7Z"/></svg>`;
  return `<svg aria-hidden="true" class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || shapes['app-window']}</svg>`;
}
export const btn = (act, symbol, label, attr = '', text = false) =>
  `<button type="button" class="tool${text ? ' label-btn' : ''}" data-do="${esc(act)}" title="${esc(label)}" aria-label="${esc(label)}" ${attr}>${symbol ? icon(symbol) : ''}${text ? '<span>' + esc(label) + '</span>' : ''}</button>`;
export const link = (url, title, symbol = 'external-link', text = true) =>
  `<a class="tool${text ? ' label-btn' : ''}" href="${esc(url)}" title="${esc(title)}" aria-label="${esc(title)}" target="_blank" rel="noopener noreferrer">${icon(symbol)}${text ? '<span>' + esc(title) + '</span>' : ''}</a>`;
export const logo = () => `<img class="appicon logo" alt="" src="${brand}">`;

const art = {
  library: () =>
    '<span class="launch-mosaic">' + Array.from({ length: 9 }, () => '<i></i>').join('') + '</span>',
  files: () => '<span class="folder-art"><i></i></span>',
  editor: () => '<span class="paper-art"></span>' + icon('pen-line', 36),
  settings: () => icon('settings', 56, 1.6) + icon('sun', 23, 2.1),
  terminal: () => '<span class="prompt-art">›_</span>',
  calculator: () => '<span class="calc-art"><i>+</i><i>−</i><i>×</i><i>=</i></span>',
  'knowledge-vault': () => icon('book-open', 45, 1.7) + icon('sparkle', 16, 2),
  'calendar-booking-planner': () =>
    `<span class="cal-art" aria-hidden="true"><b data-label="${esc(formatDate(new Date(), { weekday: 'short' }).replace('.', '').toUpperCase())}"></b><em data-label="${new Date().getDate()}"></em></span>`,
  'audio-screen-studio': () =>
    '<span class="sound-art">' +
    [14, 27, 42, 71, 48, 90, 57, 38, 72, 48, 23, 13]
      .map((n, i) => '<i style="height:' + n + '%' + (i === 5 ? ';background:#fff844' : '') + '"></i>')
      .join('') +
    '</span>',
  'spreadsheet-bi-studio': () => '<span class="bars-art"><i></i><i></i><i></i></span>',
  'document-slide-studio': () => '<span class="presentation-art"><i></i></span>',
  CollaborationDraw: () => '<span class="draw-art"><i></i><i></i><i></i></span>',
  'qr-studio': () => icon('qr-code', 46, 2.5),
  'time-budget-tracker': () => '<span class="clock-art"><i></i></span>',
  schachsalon: () => icon('chess-knight', 48, 1.55),
  konferenzraum: () => icon('video', 46, 2),
  'work-board-suite': () => '<span class="board-art"><i></i><i></i><i></i></span>',
  trash: () => '<span class="bin-art"><i></i></span>',
  browser: () => '<span class="compass-art"></span>',
};
export function appIcon(app, cls = '') {
  const { id, icon: name, tint } = app;
  const drawing = Object.hasOwn(art, id) ? art[id]() : icon(name, 43, 1.8);
  return `<span aria-hidden="true" class="appicon ${esc(tint)} ${cls}" data-art="${esc(id)}">${drawing}</span>`;
}
export const trashIcon = { id: 'trash', name: 'Papierkorb', icon: 'trash-2', tint: 'silver' };
export function folderArt(symbol = '') {
  return `<span aria-hidden="true" class="folder-art">${symbol ? icon(symbol, 22) : ''}</span>`;
}
