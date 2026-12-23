import { $, $$, el, esc, report, clamp, on, delegate } from '../core/base.js';
import { icon, btn } from './icons.js';

export function showNotice(message, action, label = 'Rückgängig', duration = 4600) {
  const box = el(
    'div',
    'notice',
    `<span>${esc(message)}</span>${action ? '<button class="hot">' + esc(label) + '</button>' : ''}${btn('dismiss', 'x', 'Ausblenden')}`,
  );
  $('.hot', box)?.addEventListener('click', () => {
    box.remove();
    safe(action);
  });
  $('[data-do=dismiss]', box).onclick = () => box.remove();
  const container = $('#notices');
  while (container.children.length >= 3) container.firstElementChild.remove();
  container.append(box);
  setTimeout(() => box.remove(), duration);
}
export function problem(error) {
  showNotice(report(error), null, '', 7500);
}
export function safe(fn) {
  try {
    Promise.resolve(fn()).catch(problem);
  } catch (error) {
    problem(error);
  }
}

let activePopup;
export const popupOpen = () => !!activePopup;
export function hidePopup(focus = false) {
  if (!activePopup) return;
  const { ctrl, node, anchor } = activePopup;
  activePopup = null;
  ctrl.abort();
  node.remove();
  // A menu opened at a point may name the element it belongs to.
  const owner = anchor instanceof Element ? anchor : anchor.owner;
  if (focus && owner?.isConnected) owner.focus({ preventScroll: true });
  // Some buttons only show while their menu is open, so they need the focus before that ends.
  if (anchor instanceof Element) anchor.removeAttribute('aria-expanded');
}
function pos(anchor, node, align) {
  const box =
    anchor instanceof Element
      ? anchor.getBoundingClientRect()
      : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const { width: w, height: h } = node.getBoundingClientRect();
  const x =
    align === 'right' ? box.right - w : align === 'center' ? (box.left + box.right - w) / 2 : box.left;
  const y =
    box.bottom + 5 + h > innerHeight - 8 && box.top > innerHeight / 2 ? box.top - h - 6 : box.bottom + 5;
  node.style.left = clamp(x, 6, innerWidth - w - 6) + 'px';
  node.style.top = clamp(y, 6, innerHeight - h - 6) + 'px';
}
export function popup(anchor, html, options = {}) {
  const { align = 'left', type = 'panel', label = 'Optionen', toggle = false, focus = true } = options;
  const same = activePopup?.anchor === anchor;
  hidePopup();
  if (same && toggle) return;
  const node = el('div', 'popup ' + type, html);
  node.setAttribute('role', type === 'menu' ? 'menu' : 'dialog');
  node.setAttribute('aria-label', label);
  const ctrl = new AbortController(),
    s = ctrl.signal;
  activePopup = { ctrl, node, anchor };
  if (anchor instanceof Element) anchor.setAttribute('aria-expanded', 'true');
  $('#overlays').append(node);
  pos(anchor, node, align);
  const choices = () =>
    $$('button:not(:disabled),a,input:not(:disabled),select:not(:disabled)', node).filter(
      (b) => b.getClientRects().length,
    );
  on(
    window,
    'pointerdown',
    (e) => {
      if (!node.contains(e.target) && !(anchor instanceof Element && anchor.contains(e.target))) hidePopup();
    },
    s,
    { capture: true },
  );
  on(
    window,
    'blur',
    () => {
      if (document.activeElement instanceof HTMLIFrameElement) hidePopup();
    },
    s,
  );
  on(window, 'resize', () => hidePopup(), s);
  on(
    node,
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hidePopup(true);
        return;
      }
      const grid = $('.layouts', node),
        step = { ArrowDown: 1, ArrowUp: -1, ...(grid && { ArrowRight: 1, ArrowLeft: -1 }) }[e.key];
      if ((type === 'menu' || grid) && !e.altKey && (step || ['Home', 'End'].includes(e.key))) {
        e.preventDefault();
        e.stopPropagation();
        const items = choices(),
          n = items.length;
        items[step ? (items.indexOf(e.target) + step + n) % n : e.key === 'Home' ? 0 : n - 1]?.focus();
      }
    },
    s,
  );
  on(
    document,
    'focusin',
    (e) => {
      if (!node.contains(e.target) && e.target !== anchor) hidePopup();
    },
    s,
  );
  if (focus) choices()[0]?.focus({ preventScroll: true });
  return node;
}
// An item is [title, icon, effect, key hint, checked]. A null item starts a new group.
export function menu(anchor, items, label = 'Aktionen', align = 'left', toggle = false) {
  const rows = items.filter((i) => i !== false && i !== undefined);
  const html = rows
    .map((entry, i) => {
      if (!entry) return '<hr role="separator">';
      const [name, symbol, run, hint, checked] = entry;
      return `<button role="${typeof checked === 'boolean' ? 'menuitemcheckbox' : 'menuitem'}" ${typeof checked === 'boolean' ? 'aria-checked="' + checked + '"' : ''} type="button" class="menu-row" data-n="${i}" ${run ? '' : 'disabled'}>${icon(checked ? 'check' : symbol || 'dot', 16)}<span>${esc(name)}</span>${hint ? '<kbd>' + esc(hint) + '</kbd>' : ''}</button>`;
    })
    .join('');
  const p = popup(anchor, html, { type: 'menu', label, align, toggle });
  if (!p) return;
  delegate(p, 'click', 'button', (b) => {
    hidePopup(true);
    safe(rows[b.dataset.n][2]);
  });
}
export function showDialog({
  title,
  body,
  ok = 'Bestätigen',
  cancel = 'Abbrechen',
  danger = false,
  focus,
  validate,
  setup,
  large = false,
}) {
  hidePopup();
  const previous = document.activeElement;
  return new Promise((resolve) => {
    const dlg = el(
      'dialog',
      'sheet' + (large ? ' large' : ''),
      `<form method="dialog">
      <div class="sheet-heading"><h2>${esc(title)}</h2>${btn('close', 'x', 'Dialog schließen')}</div>
      <div class="sheet-body">${body}</div>
      <p class="form-error" role="alert" hidden></p>
      <div class="actions">${cancel ? '<button type="button" class="button" data-do="cancel">' + esc(cancel) + '</button>' : ''}
        ${ok ? '<button type="submit" class="button ' + (danger ? 'danger' : 'primary') + '">' + esc(ok) + '</button>' : ''}</div>
      </form>`,
    );
    dlg.setAttribute('aria-label', title);
    const ctrl = new AbortController();
    const done = (value) => {
      if (ctrl.signal.aborted) return;
      ctrl.abort();
      dlg.close();
      dlg.remove();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      resolve(value);
    };
    const error = (message) => {
      const out = $('.form-error', dlg);
      out.textContent = message;
      out.hidden = false;
    };
    dlg.oncancel = (e) => {
      e.preventDefault();
      done(null);
    };
    delegate(dlg, 'click', '[data-do=cancel],[data-do=close]', () => done(null));
    dlg.onsubmit = async (e) => {
      e.preventDefault();
      const submit = $('[type=submit]', dlg);
      if (!submit || submit.disabled) return;
      submit.disabled = true;
      try {
        const data = Object.fromEntries(new FormData($('form', dlg)));
        const result = validate ? await validate(data, dlg) : data;
        if (result !== false) done(result);
      } catch (e) {
        error(report(e));
      } finally {
        submit.disabled = false;
      }
    };
    document.body.append(dlg);
    dlg.showModal();
    try {
      setup?.(dlg, done, error, ctrl.signal);
    } catch (e) {
      done(null);
      problem(e);
      return;
    }
    const field = focus
      ? $(focus, dlg)
      : $('input:not([type=hidden]),textarea,select', dlg) ||
        $(danger ? '[data-do=cancel]' : '[type=submit]', dlg);
    field?.focus();
    if (field instanceof HTMLInputElement && field.type === 'text') field.select();
  });
}
export async function confirmAction(title, text, ok, danger = false) {
  return !!(await showDialog({ title, body: '<p>' + esc(text) + '</p>', ok, danger }));
}
export async function ask(title, label, value = '', ok = 'Sichern', check = null, extra = '') {
  return showDialog({
    title,
    ok,
    body: `<label class="field">${esc(label)}<input name="name" type="text" autocomplete="off" value="${esc(value)}" maxlength="1024" required></label>${extra}`,
    validate: ({ name }) => {
      if (!name.trim()) throw Error('Bitte fülle das Feld aus.');
      return check ? check(name.trim()) : name.trim();
    },
  });
}
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showNotice('In die Zwischenablage kopiert.');
  } catch {
    await showDialog({
      title: 'Text kopieren',
      body: '<textarea rows="4" readonly>' + esc(text) + '</textarea>',
      ok: 'Fertig',
      cancel: null,
      setup: (dlg) => $('textarea', dlg).select(),
    });
  }
}
export function showError(host, title, message, action) {
  host.innerHTML = `<div class="empty">${icon('circle-alert', 36)}<strong>${esc(title)}</strong><p>${esc(message)}</p>${action ? '<button class="button">Erneut versuchen</button>' : ''}</div>`;
  if (action) $('button', host).onclick = () => safe(action);
}
