import { $, el, bytes, formatDate, fail, collate, delegate } from '../core/base.js';
import { HOME, TRASH, leaf, join, isUnder, pathAt, size, textFile, parent, mkdirs } from '../core/volume.js';
import { findApp } from '../catalog.js';
import { confirmAction } from '../ui/panels.js';
import { btn } from '../ui/icons.js';
import { calculate } from './calculator.js';

const docs = {
  pwd: 'Aktuellen Ordner anzeigen',
  cd: 'cd [Ordner] · zum Ordner wechseln',
  ls: 'ls [-la] [Pfad] · Inhalt anzeigen',
  find: 'find [Pfad] [-name "*.md"] · rekursiv suchen',
  touch: 'touch Datei · Datei anlegen',
  mkdir: 'mkdir [-p] Ordner · Ordner anlegen',
  cp: 'cp Quelle Ziel · kopieren',
  mv: 'mv Quelle Ziel · verschieben',
  rm: 'rm Datei · in den Papierkorb legen',
  cat: 'cat [Datei] · Text ausgeben',
  head: 'head [-n 10] [Datei] · Anfang zeigen',
  tail: 'tail [-n 10] [Datei] · Ende zeigen',
  grep: 'grep [-i] Muster [Datei] · Zeilen filtern',
  cut: 'cut -d , -f 2 [Datei] · Spalte auswählen',
  sed: 'sed s/alt/neu/g [Datei] · wörtlich ersetzen',
  sort: 'sort [-r] [Datei] · Zeilen sortieren',
  uniq: 'uniq [Datei] · gleiche Nachbarzeilen entfernen',
  wc: 'wc [-l|-w|-c] [Datei] · Zeilen, Wörter und Bytes',
  echo: 'echo Text · ausgeben oder mit > bzw. >> schreiben',
  printf: 'printf "%s\\n" Text · formatiert ausgeben',
  source: 'source Datei.sh · Aurora-Befehle nach Bestätigung ausführen',
  bash: 'Wie source. Unterstützt wird die Aurora-Befehlssprache.',
  export: 'export NAME=Wert · Variable setzen',
  declare: 'Variablen anzeigen',
  alias: 'alias ll="ls -l" · Kurznamen verwalten',
  expr: 'expr (2 + 3) * 5 · Grundrechenarten und Prozent',
  seq: 'seq Anfang [Schritt] Ende · Zahlenreihe',
  whoami: 'Lokalen Benutzer anzeigen',
  date: 'Datum und Zeit',
  uname: 'Version der Umgebung',
  stat: 'stat Pfad · Dateidetails',
  history: 'Bisherige Befehle dieses Fensters',
  man: 'man Befehl · Hilfe für einen Befehl',
  help: 'Übersicht',
  clear: 'Ausgabe löschen',
  exit: 'Terminal schließen',
  apps: 'apps [Suche] · Kürzel und Apps',
  run: 'run Kürzel · Programm starten',
  open: 'open Pfad · Datei oder Ordner öffnen',
  edit: 'edit Datei · Text bearbeiten',
  ps: 'Fensternummern anzeigen',
  kill: 'kill Nummer · Fenster schließen',
  full: 'full Nummer · Fenster maximieren',
  tile: 'Fenster nebeneinander anordnen',
  space: 'space 1, 2 oder 3 · Schreibtisch wechseln',
  menu: 'Alle Programme öffnen',
  trash: 'Papierkorb öffnen',
  download: 'download Datei · Kopie herunterladen',
};
function tokens(line, variables) {
  const words = [];
  let word = '',
    quote = '',
    started = false;
  const flush = () => {
    if (started) words.push({ value: word });
    word = '';
    started = false;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (!quote && c === '#' && !started) break;
    if (!quote && /\s/.test(c)) {
      flush();
      continue;
    }
    if (!quote && ['|', '>', ';'].includes(c)) {
      flush();
      const pair = c === '>' && line[i + 1] === '>';
      if (pair) i++;
      words.push({ op: pair ? '>>' : c });
      continue;
    }
    started = true;
    if (c === quote) {
      quote = '';
      continue;
    }
    if (!quote && (c === "'" || c === '"')) {
      quote = c;
      continue;
    }
    if (quote !== "'" && c === '\\' && i < line.length - 1) {
      const next = line[++i];
      word += next === 'n' ? '\n' : next === 't' ? '\t' : next;
      continue;
    }
    if (quote !== "'" && c === '$') {
      const name = /^\$([A-Za-z_]\w*)/.exec(line.slice(i));
      if (name) {
        word += variables.get(name[1]) || '';
        i += name[0].length - 1;
        continue;
      }
    }
    word += c;
  }
  if (quote) fail('Ein Anführungszeichen ist noch offen.');
  flush();
  return words;
}
export class Shell {
  cwd = HOME;
  history = [];
  aliases = new Map([['ll', 'ls -l']]);
  variables = new Map([
    ['USER', 'aurora'],
    ['HOME', HOME],
  ]);
  constructor(os, w, reset) {
    this.os = os;
    this.fs = os.fs;
    this.w = w;
    this.reset = reset;
  }
  resolve(p) {
    return pathAt(this.cwd, p ?? fail('Pfad fehlt.'));
  }
  read(p) {
    const file = this.fs.get(this.resolve(p));
    if (!textFile(file)) fail('Keine lesbare Textdatei gefunden.');
    if (file.data.length > 1500000) fail('Die Datei ist für das Terminal zu groß.');
    return file.data;
  }
  async write(name, text, append = false) {
    const dest = this.resolve(name),
      f = this.fs.get(dest);
    if (isUnder(dest, TRASH)) fail('Schreibziel liegt im Papierkorb.');
    if (f) {
      if (!textFile(f)) fail('Ziel ist keine Textdatei.');
      await this.fs.write(dest, (append ? f.data : '') + text, f.rev, { checkpoint: true });
    } else await this.fs.create(parent(dest), leaf(dest), text, 'text/plain');
  }
  async execute(line, depth = 0) {
    if (depth > 4 || line.length > 32768) fail('Befehl ist zu komplex.');
    this.variables.set('PWD', this.cwd);
    const list = tokens(line, this.variables);
    if (list.length > 512) fail('Zu viele Argumente.');
    const results = [];
    let args = [],
      stdin = null;
    for (let i = 0; i <= list.length; i++) {
      if (this.w.signal.aborted) break;
      const item = list[i] || { op: ';' };
      if (!item.op) {
        args.push(item.value);
        continue;
      }
      if (!args.length) {
        if (item.op === ';' && stdin === null) continue;
        fail('Befehl fehlt.');
      }
      const output = String((await this.command(args.slice(), stdin, depth)) ?? '');
      if (output.length > 2000000) fail('Die Ausgabe ist zu groß.');
      args = [];
      if (item.op === '|') {
        stdin = output;
        continue;
      }
      if (item.op === '>' || item.op === '>>') {
        const dest = list[++i]?.value;
        if (!dest || (list[i + 1] && list[i + 1].op !== ';')) fail('Erwarte genau einen Zieldateinamen.');
        await this.write(dest, output + (output.endsWith('\n') ? '' : '\n'), item.op === '>>');
      } else if (output) results.push(output.replace(/\n$/, ''));
      stdin = null;
    }
    return results.join('\n');
  }
  async command(args, stdin, depth) {
    const { fs, os } = this,
      { wm } = os;
    let cmd = args.shift();
    if (this.aliases.has(cmd)) {
      const chain = tokens(this.aliases.get(cmd), this.variables).map(
        (t) => t.value ?? fail('Nur einfache Aliase sind erlaubt.'),
      );
      cmd = chain.shift();
      args = chain.concat(args);
    }
    if (cmd?.startsWith('./')) {
      args.unshift(cmd);
      cmd = 'source';
    }
    const [a, b] = args;
    const input = () => (args.length ? args.map((p) => this.read(p)).join('\n') : (stdin ?? ''));
    const lines = () => {
      const t = input();
      return t ? t.replace(/\r?\n$/, '').split(/\r?\n/) : [];
    };
    const path = () => this.resolve(a);
    const set = (map, t) => {
      const pos = t.indexOf('=');
      if (pos < 1 || !/^[a-zA-Z_]\w*$/.test(t.slice(0, pos))) fail('Verwende NAME=Wert.');
      map.set(t.slice(0, pos), t.slice(pos + 1));
    };
    switch (cmd) {
      case 'help':
        return (
          'Aurora · Lokale Befehle\n' +
          Object.keys(docs).join('  ') +
          '\n\nman ls  ·  apps  ·  run editor  ·  echo "Hallo" > Notiz.txt\nPipes mit | und Umleitung mit > oder >> bleiben in Aurora.'
        );
      case 'man':
        return Object.hasOwn(docs, a) ? docs[a] : 'Kein Eintrag. Versuche help.';
      case 'pwd':
        return this.cwd;
      case 'cd': {
        const dest = this.resolve(a || HOME);
        if (fs.get(dest)?.type !== 'dir') fail('Ordner fehlt.');
        this.cwd = dest;
        return;
      }
      case 'ls': {
        const p = this.resolve(args.find((v) => !v.startsWith('-')) ?? '.');
        const f = fs.get(p);
        if (!f) fail('Pfad fehlt.');
        const detail = args.some((v) => /^-\w*l/.test(v));
        return (f.type === 'dir' ? fs.list(p) : [f])
          .map(
            (f) =>
              (detail
                ? (f.type === 'dir' ? 'd' : '-') +
                  '  ' +
                  bytes(size(f)).padStart(9) +
                  '  ' +
                  formatDate(f.time) +
                  '  '
                : '') +
              leaf(f.path) +
              (f.type === 'dir' ? '/' : ''),
          )
          .join('\n');
      }
      case 'stat': {
        const f = fs.get(path());
        if (!f) fail('Pfad fehlt.');
        return [f.path, kind(f), bytes(size(f)), formatDate(f.time)].join('  ');
      }
      case 'find': {
        const root = this.resolve(a && a !== '-name' ? a : '.'),
          pat = args.includes('-name') ? args[args.indexOf('-name') + 1] : '*';
        if (!pat) fail('Suchmuster fehlt.');
        const parts = pat.split('*');
        const matches = (name) => {
          if (parts.length === 1) return name === pat;
          if (!name.startsWith(parts[0]) || !name.endsWith(parts.at(-1))) return false;
          let n = parts[0].length;
          for (const term of parts.slice(1, -1)) {
            const i = name.indexOf(term, n);
            if (i < 0) return false;
            n = i + term.length;
          }
          return n <= name.length - parts.at(-1).length;
        };
        return [...fs.files.keys()].filter((p) => isUnder(p, root) && matches(leaf(p))).join('\n');
      }
      case 'mkdir': {
        const p = this.resolve(a === '-p' ? b : a);
        if (isUnder(p, TRASH)) fail('Im Papierkorb nicht verfügbar.');
        if (a === '-p') await fs.change((map) => mkdirs(map, p));
        else await fs.create(parent(p), leaf(p));
        return;
      }
      case 'touch':
        if (!fs.get(path())) await this.write(a, '');
        return;
      case 'cp':
      case 'mv': {
        let target = this.resolve(b);
        if (fs.get(target)?.type === 'dir') target = join(target, leaf(path()));
        await fs.move(path(), target, cmd === 'cp');
        return;
      }
      case 'rm':
      case 'rmdir':
        await fs.trash(path());
        return 'Im Papierkorb.';
      case 'cat':
        return input();
      case 'echo':
        return args.join(' ');
      case 'printf': {
        args.shift();
        return (a || '').replace(/%[ds%]/g, (m) =>
          m === '%%' ? '%' : m === '%d' ? Math.trunc(Number(args.shift())) : args.shift() || '',
        );
      }
      case 'head':
      case 'tail': {
        let n = 10;
        if (a === '-n') {
          n = Number(b);
          args.splice(0, 2);
        } else if (/^-\d+$/.test(a)) {
          n = Number(args.shift().slice(1));
        }
        if (!Number.isInteger(n) || n < 0) fail('Ungültige Zeilenzahl.');
        return (cmd === 'head' ? lines().slice(0, n) : n ? lines().slice(-n) : []).join('\n');
      }
      case 'grep': {
        const ignore = a === '-i';
        if (ignore) args.shift();
        const q = args.shift() ?? fail('Muster fehlt.');
        return lines()
          .filter((l) => (ignore ? l.toLowerCase().includes(q.toLowerCase()) : l.includes(q)))
          .join('\n');
      }
      case 'cut': {
        let d = '\t',
          field = 0;
        while (args[0]?.startsWith('-')) {
          const k = args.shift();
          const v = k.slice(2) || args.shift();
          if (k.startsWith('-d')) d = v;
          else if (k.startsWith('-f')) field = Number(v);
        }
        if (!(field > 0 && Number.isInteger(field))) fail('Spalte mit -f angeben.');
        return lines()
          .map((l) => l.split(d)[field - 1] || '')
          .join('\n');
      }
      case 'sed': {
        const m = /^s\/([^/]+)\/([^/]*)\/(g?)$/.exec(args.shift());
        if (!m) fail('Form s/alt/neu/g erwartet.');
        const text = input();
        if (text.length * Math.max(1, m[2].length) > 6000000) fail('Ersetzung ist zu groß.');
        return text
          .split('\n')
          .map((l) => (m[3] ? l.split(m[1]).join(m[2]) : l.replace(m[1], () => m[2])))
          .join('\n');
      }
      case 'sort': {
        const reverse = a === '-r';
        if (reverse) args.shift();
        const sorted = lines().sort(collate);
        return (reverse ? sorted.reverse() : sorted).join('\n');
      }
      case 'uniq':
        return lines()
          .filter((l, i, all) => l !== all[i - 1])
          .join('\n');
      case 'wc': {
        const key = ['-l', '-w', '-c'].includes(a) ? args.shift() : '';
        const s = input(),
          n = s ? s.replace(/\n$/, '').split('\n').length : 0,
          words = s.trim() ? s.trim().split(/\s+/).length : 0,
          len = new TextEncoder().encode(s).length;
        return { '-l': n, '-w': words, '-c': len }[key] ?? [n, words, len].join(' ');
      }
      case 'date':
        return formatDate(Date.now(), { dateStyle: 'full', timeStyle: 'long' });
      case 'uname':
        return 'Aurora Desktop 1 · HTML';
      case 'whoami':
        return 'aurora';
      case 'declare':
      case 'alias':
      case 'export': {
        const map = cmd === 'alias' ? this.aliases : this.variables;
        if (a && cmd !== 'declare') {
          set(map, args.join(' '));
          return;
        }
        return Array.from(map, ([k, v]) => k + '=' + v).join('\n');
      }
      case 'expr':
        return calculate(args.join(' '));
      case 'seq': {
        const [start, step, end] =
          args.length === 1 ? [1, 1, +a] : args.length === 2 ? [+a, 1, +b] : args.map(Number);
        if (![start, step, end].every(Number.isSafeInteger) || !step) fail('Ungültige Zahlenfolge.');
        if ((end - start) / step > 10000) fail('Höchstens 10.001 Zahlen.');
        const vals = [];
        for (let i = start; step > 0 ? i <= end : i >= end; i += step) vals.push(i);
        return vals.join('\n');
      }
      case 'apps':
        return [...os.apps.values()]
          .filter(
            (app) =>
              !['page', 'repo'].includes(app.kind) &&
              (!a || (app.name + ' ' + app.id).toLowerCase().includes(a.toLowerCase())),
          )
          .map((app) => app.id.padEnd(27) + app.name)
          .join('\n');
      case 'run': {
        const app = findApp(os.apps, args.join(' '));
        if (!app) fail('Programm unbekannt. Nutze apps.');
        os.launch(app.id);
        return;
      }
      case 'menu':
        os.launch('library');
        return;
      case 'edit':
      case 'open': {
        if (cmd === 'edit' && !fs.get(path())) await this.write(a, '');
        os.openFile(path());
        return;
      }
      case 'download':
        await os.download(path());
        return;
      case 'ps':
        return [...wm.items.values()]
          .map((w, n) => n + 1 + '   ' + os.prefs.spaces[w.space] + '  ' + w.title)
          .join('\n');
      case 'kill':
      case 'full': {
        const target = [...wm.items.values()][Number(a) - 1];
        if (!target) fail('Fensternummer fehlt.');
        if (cmd === 'kill') await wm.close(target);
        else wm.place(target, 'max');
        return;
      }
      case 'space':
        if (!['1', '2', '3'].includes(a)) fail('Nutze space 1, 2 oder 3.');
        wm.switchTo(+a - 1);
        return;
      case 'tile':
        wm.arrange();
        return;
      case 'trash':
        os.launch('files', { path: TRASH });
        return;
      case 'history':
        return this.history.join('\n');
      case 'clear':
        this.reset();
        return;
      case 'exit':
        await wm.close(this.w);
        return;
      case 'source':
      case 'bash': {
        const text = this.read(a),
          lines = text.split(/\r?\n/);
        if (text.length > 32000 || lines.length > 100)
          fail('Skripte dürfen 100 Zeilen und 32.000 Zeichen enthalten.');
        if (!(await confirmAction('Befehle in Aurora ausführen?', text, 'Ausführen'))) return 'Abgebrochen.';
        const out = [];
        for (const line of lines) {
          if (this.w.signal.aborted) break;
          const result = await this.execute(line, depth + 1);
          if (result) out.push(result);
        }
        return out.join('\n');
      }
      default:
        if (/^[a-zA-Z_]\w*=/.test(cmd)) {
          set(this.variables, cmd);
          return;
        }
        fail('Unbekannter Befehl „' + cmd + '“. Mit help siehst du die Befehle.');
    }
  }
}
function kind(f) {
  return f.type === 'dir' ? 'Ordner' : 'Datei';
}
export function terminal(w, os) {
  w.body.classList.add('terminal');
  w.tools.innerHTML =
    btn('help', 'circle-help', 'Befehle anzeigen') + btn('clear', 'eraser', 'Ausgabe löschen');
  w.body.innerHTML =
    '<div class="terminal-screen"><div role="log" aria-live="polite"></div><form><span></span><input aria-label="Befehl" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="32768"><button type="submit" class="tool" aria-label="Ausführen">↵</button></form></div>';
  const screen = $('.terminal-screen', w.body),
    log = $('[role=log]', screen),
    form = $('form', screen),
    field = $('input', form),
    prompt = $('span', form);
  const shell = new Shell(os, w, () => log.replaceChildren());
  const write = (text, cls = '') => {
    if (!text) return;
    const row = el('pre', cls);
    row.textContent = text;
    log.append(row);
    if (log.children.length > 220) log.firstElementChild.remove();
  };
  const ready = () => {
    prompt.textContent = shell.cwd + ' ›';
    field.disabled = false;
    field.focus();
    screen.scrollTop = screen.scrollHeight;
  };
  let index = 0;
  w.live = () =>
    !!shell.history.length && 'Verlauf und Variablen im Terminal enden. Dateien bleiben erhalten.';
  write(
    'Aurora Terminal · Befehle gelten nur in diesem Schreibtisch.\nhelp zeigt die Übersicht. Probiere apps oder ls -l.',
    'hint',
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (field.disabled) return;
    const line = field.value.trim();
    if (!line) return;
    write(prompt.textContent + ' ' + line, 'command');
    field.value = '';
    field.disabled = true;
    shell.history.push(line);
    index = shell.history.length;
    try {
      write(await shell.execute(line));
    } catch (e) {
      write(e.message, 'error');
    }
    if (os.wm.front === w) ready();
    else {
      prompt.textContent = shell.cwd + ' ›';
      field.disabled = false;
    }
  };
  field.onkeydown = (e) => {
    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      index = Math.max(0, Math.min(shell.history.length, index + (e.key === 'ArrowUp' ? -1 : 1)));
      field.value = shell.history[index] || '';
    }
    if (e.ctrlKey && e.key === 'l') {
      e.preventDefault();
      log.replaceChildren();
    }
  };
  screen.onclick = () => {
    if (!window.getSelection().toString()) field.focus();
  };
  delegate(w.tools, 'click', 'button', (b) => {
    if (b.dataset.do === 'clear') log.replaceChildren();
    else write(Object.keys(docs).join('  '));
    ready();
  });
  if (!w.minimized && os.wm.front === w) ready();
  else prompt.textContent = shell.cwd + ' ›';
}
