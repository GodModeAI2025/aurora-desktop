import { $, esc, fail, delegate, plain } from '../core/base.js';
import { btn } from '../ui/icons.js';
import { copyText, menu } from '../ui/panels.js';

// A deliberately small arithmetic grammar shared by search, calculator and terminal.
export function calculate(raw) {
  const source = String(raw).replace(/,/g, '.').replace(/[x×]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const error = () => fail('Prüfe Zahlen und Rechenzeichen.');
  if (source.length > 256) error();
  const tokens = source.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[-+*/%()]|\S/g) || [];
  let i = 0;
  function atom() {
    const t = tokens[i++];
    let n;
    if (t === '(') {
      n = sum();
      if (tokens[i++] !== ')') error();
    } else if (t === '+' || t === '-') n = (t === '-' ? -1 : 1) * atom();
    else if (t && Number.isFinite(Number(t))) n = Number(t);
    else error();
    if (tokens[i] === '%') {
      n /= 100;
      i++;
    }
    return n;
  }
  function product() {
    let n = atom();
    while (['*', '/'].includes(tokens[i])) {
      const op = tokens[i++],
        r = atom();
      if (op === '/' && r === 0) fail('Division durch null ist nicht definiert.');
      n = op === '*' ? n * r : n / r;
    }
    return n;
  }
  function sum() {
    let n = product();
    while (['+', '-'].includes(tokens[i])) {
      const op = tokens[i++],
        r = product();
      n += op === '+' ? r : -r;
    }
    return n;
  }
  const value = sum();
  if (i !== tokens.length || !Number.isFinite(value)) error();
  return Number(value.toPrecision(14));
}
export const formatNumber = (value) => String(value).replace('.', ',');
export function calculator(w, os, args) {
  w.body.classList.add('calculator');
  const keys = [
    'AC',
    '(',
    ')',
    '÷',
    '7',
    '8',
    '9',
    '×',
    '4',
    '5',
    '6',
    '−',
    '1',
    '2',
    '3',
    '+',
    '%',
    '0',
    ',',
    '=',
  ];
  const names = {
    AC: 'AC – Leeren',
    '(': 'Klammer auf',
    ')': 'Klammer zu',
    ',': 'Komma',
    '÷': 'Teilen',
    '×': 'Multiplizieren',
    '−': 'Abziehen',
    '+': 'Addieren',
    '%': 'Prozent',
    '=': 'Ergebnis',
  };
  w.tools.innerHTML = btn('copy', 'copy', 'Ergebnis kopieren') + btn('history', 'history', 'Rechenverlauf');
  w.body.innerHTML = `<output aria-live="polite"></output><div class="calc-field">
    <input type="text" inputmode="decimal" aria-label="Rechnung" maxlength="256" placeholder="0">${btn('back', 'delete', 'Letztes Zeichen löschen')}</div>
    <div class="num-grid">${keys.map((k, i) => `<button data-key="${k}" aria-label="${esc(names[k] || k)}" class="${i % 4 === 3 ? 'op' : i < 3 ? 'aux' : ''}">${k}</button>`).join('')}</div>`;
  const field = $('input', w.body),
    out = $('output', w.body);
  let done = false,
    history = [];
  function run() {
    if (!field.value) return;
    try {
      const answer = formatNumber(calculate(field.value));
      out.textContent = field.value + ' =';
      history.unshift({ name: out.textContent + ' ' + answer, answer });
      if (history.length > 25) history.pop();
      field.value = answer;
      done = true;
    } catch (error) {
      out.textContent = error.message;
      done = false;
    }
  }
  function key(k) {
    if (k === '=') return run();
    if (k === 'AC') {
      out.textContent = '';
      field.value = '';
      done = false;
      return;
    }
    if (k === 'back') {
      field.value = field.value.slice(0, -1);
      done = false;
      return;
    }
    if (done && /[\d(,]/.test(k)) field.value = '';
    done = false;
    field.value = (field.value + k).slice(0, 256);
    field.scrollLeft = field.scrollWidth;
  }
  delegate(w.body, 'click', '[data-key]', (b) => key(b.dataset.key));
  $('[data-do=back]', w.body).onclick = () => key('back');
  $('[data-do=copy]', w.tools).onclick = () => copyText(field.value || '0');
  $('[data-do=history]', w.tools).onclick = (e) =>
    menu(
      e.currentTarget,
      history.length
        ? history.map((h) => [
            h.name,
            'equal',
            () => {
              field.value = h.answer;
              done = true;
            },
          ])
        : [['Noch keine Rechnung', 'history', null]],
      'Verlauf',
      'right',
      true,
    );
  field.oninput = () => {
    done = false;
  };
  w.node.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key;
    if ((k === 'Enter' && e.target.tagName !== 'BUTTON') || k === '=') {
      e.preventDefault();
      run();
      return;
    }
    if (e.target !== field || (done && /^[\d(,.]$/.test(k))) {
      if (/^[\d+\-*/(),.%]$/.test(k) || k === 'Backspace') {
        e.preventDefault();
        key(k === 'Backspace' ? 'back' : k);
      }
    }
  });
  w.keep = () => field.value;
  // The history lives in the window. It travels to another monitor and never enters the saved session.
  w.carry = () => ({ value: field.value, history });
  w.reopen = (o) => {
    const value = o.data?.value ?? o.data;
    if (typeof value === 'string') field.value = value.slice(0, 256);
    if (Array.isArray(o.data?.history))
      history = o.data.history
        .slice(0, 25)
        .map((h) => ({ name: plain(h?.name, 600), answer: plain(h?.answer, 256) }));
    if (o.expr) {
      field.value = o.expr;
      run();
    }
  };
  w.reopen(args);
}
