import { version, licenses } from 'aurora:assets';
import { $, $$, el, esc, plain, fail, choose, delegate, on, jsonPut, match } from '../core/base.js';
import { initialPins, groups, github } from '../catalog.js';
import { icon, logo, btn, link, appIcon } from '../ui/icons.js';
import { showDialog, showNotice, safe } from '../ui/panels.js';

const walls = { lake: 'Abendsee', dawn: 'Morgenrot', mint: 'Gletscher', night: 'Polarlicht' };
const accents = { blue: 'Blau', violet: 'Violett', teal: 'Petrol', red: 'Rot' };
const preferences = { look: 'Darstellung', spaces: 'Schreibtische', dock: 'Dock', access: 'Bedienung' };
const opt = (value, name, selected) =>
  `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(name)}</option>`;
function nav(w, sections) {
  w.body.classList.add('reader');
  w.body.innerHTML = `<div class="paper tabs">
    <select aria-label="Bereich" class="section-select">${Object.entries(sections)
      .map(([v, n]) => opt(v, n, w.section))
      .join('')}</select>
    <div class="segment">${Object.entries(sections)
      .map(
        ([v, n]) =>
          '<button data-section="' + v + '" aria-pressed="' + (v === w.section) + '">' + esc(n) + '</button>',
      )
      .join('')}</div>
    </div><div class="paper document"></div>`;
  delegate(w.body, 'click', '[data-section]', (b) => w.reopen({ section: b.dataset.section }));
  $('.section-select', w.body).onchange = (e) => w.reopen({ section: e.target.value });
  return $('.document', w.body);
}
function setSection(w, sections, args, paint) {
  w.reopen = ({ section }) => {
    if (!Object.hasOwn(sections, section)) section = Object.keys(sections)[0];
    w.section = section;
    $$('.segment [data-section]', w.body).forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.section === section)),
    );
    $('.section-select', w.body).value = section;
    w.body.scrollTop = 0;
    paint();
  };
  w.reopen(args);
}
function pref(title, control, note = '') {
  return `<div class="pref"><span>${esc(title)}${note ? '<small>' + esc(note) + '</small>' : ''}</span>${control}</div>`;
}
// Any picture the browser can read, reduced to screen size. Drawing it again also drops its metadata.
async function picture(file) {
  const bitmap = await createImageBitmap(file).catch(() => fail('Das Bild konnte nicht geöffnet werden.'));
  const scale = Math.min(1, 3840 / Math.max(bitmap.width, bitmap.height)),
    canvas = el('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Das Bild konnte nicht geöffnet werden.'))),
      'image/jpeg',
      0.88,
    ),
  );
}
const row = (key, name) => `<button class="button" data-do="${key}">${esc(name)}</button>`;
export function settings(w, os, args) {
  const area = nav(w, preferences);
  function paint() {
    const p = os.prefs,
      { monitors } = os;
    const toggle = (key, name, invert = false) => `<label class="pref"><span>${esc(name)}</span>
      <input type="checkbox" data-pref="${key}" ${invert ? 'data-invert' : ''} ${p[key] !== invert ? 'checked' : ''}></label>`;
    const scale = (name, key, min, max) =>
      pref(
        name,
        `<input aria-label="${name}" type="range" min="${min}" max="${max}" data-size="${key}" value="${p[key]}">`,
      );
    area.innerHTML = {
      look: `<h2>Hintergrund</h2><div class="wall-grid">${Object.entries(walls)
        .map(
          ([k, name]) =>
            `<button data-wall="${k}" aria-pressed="${k === monitors.wall}"><span class="swatch ${k}"></span>${name}</button>`,
        )
        .join('')}</div>
        <div class="pref-group">${pref('Eigenes Bild', row('custom', 'Auswählen …') + (os.picture ? btn('remove', 'trash-2', 'Eigenes Bild entfernen') : ''), 'Wird auf Bildschirmgröße verkleinert und bleibt auf diesem Gerät.')}
        ${monitors.wall !== 'custom' && os.picture ? pref('Gespeichertes Bild', row('again', 'Verwenden')) : ''}
        ${pref('Monitor ' + monitors.n, row('monitor', 'Neuer Monitor'), 'Der Hintergrund gilt für diesen Tab. Jeder weitere Tab ist ein eigener Monitor mit eigenem Hintergrund.')}</div>
        <h3>Für alle Monitore</h3><div class="pref-group">
        ${pref(
          'Akzentfarbe',
          '<select data-pref="accent" aria-label="Akzentfarbe">' +
            Object.entries(accents)
              .map(([v, n]) => opt(v, n, p.accent))
              .join('') +
            '</select>',
        )}
        ${toggle('showTime', 'Sekunden in der Uhr anzeigen', true)}</div>
        <p class="hint">Hell und Dunkel folgen deinem System.</p>`,
      spaces: `<h2>Deine Schreibtische</h2>
        <form class="pref-group" data-spaces>${p.spaces.map((n, i) => `<label class="pref"><span>Schreibtisch ${i + 1}</span><input type="text" name="s${i}" maxlength="30" value="${esc(n)}" required></label>`).join('')}
        <div class="pref"><button class="button primary">Namen sichern</button></div></form>
        <h3>App-Gruppen</h3><div class="pref-group">${p.groups
          .map(
            ({ name, apps }, i) => `<div class="pref" data-index="${i}"><span>${esc(name)}
          <small>${apps.map((k) => esc(os.apps.get(k)?.name)).join(' · ')}</small></span>${row('start', 'Öffnen')}${btn('delete', 'trash-2', name + ' entfernen')}</div>`,
          )
          .join('')}
        ${pref('Zusammen starten', row('group', 'Gruppe anlegen …'), 'Bis zu acht Apps auf diesem Schreibtisch öffnen.')}</div>`,
      dock: `<h2>Dock und Programme</h2><div class="pref-group">
        <div class="desk-only">${scale('Größe im Dock', 'dockScale', 38, 72)}${toggle('magnify', 'Symbole beim Zeigen vergrößern')}</div>
        ${scale('Größe in der Übersicht', 'iconSize', 42, 82)}
        ${toggle('hideFiles', 'Schreibtischsymbole ausblenden')}
        ${pref('Standardbelegung', row('reset', 'Dock zurücksetzen'))}</div>
        <p class="hint"><span class="desk-only">Ziehe Apps aus „Programme“ in das Dock. </span>Ein Rechtsklick oder längeres Berühren öffnet weitere Optionen.</p>
        <h3>Angeheftet</h3><div class="pref-group">${
          p.pins
            .map((id, i) => {
              const a = os.apps.get(id);
              return `<div class="pref pinned" data-id="${esc(id)}">${appIcon(a)}<span>${esc(a.name)}</span>${btn('up', 'chevron-up', a.name + ' nach vorne', i ? '' : 'disabled')}${btn('down', 'chevron-down', a.name + ' nach hinten', i === p.pins.length - 1 ? 'disabled' : '')}${btn('unpin', 'minus', a.name + ' aus Dock lösen')}</div>`;
            })
            .join('') || '<p class="pref">Keine Apps angeheftet.</p>'
        }</div>`,
      access: `<h2>Bedienung</h2>
        <div class="pref-group">${toggle('large', 'Größere Schrift')}${toggle('motion', 'Bewegung reduzieren')}${toggle('opaque', 'Transparenz reduzieren')}
        ${pref('Tastatur', row('keys', 'Kurzbefehle'))}</div>
        <p class="hint">Systemvorgaben für reduzierte Bewegung und Transparenz haben Vorrang. Web-Apps steuern ihre Darstellung jeweils selbst.</p>
        <h3>Daten</h3><div class="pref-group">
        ${pref('Zuletzt verwendete Apps', row('history', 'Liste leeren'))}
        ${pref('Lokale Dateien und Apps', row('backup', 'Datensicherung'))}
        ${pref('Persönliche Daten', row('privacy', 'Datenschutz'))}</div>`,
    }[w.section];
  }
  async function addGroup() {
    if (os.prefs.groups.length >= 12) fail('Entferne zuerst eine der zwölf Gruppen.');
    const apps = [...os.apps.values()]
      .filter(
        (a) =>
          a.kind !== 'installed' &&
          !a.features.includes('tab') &&
          !['editor', 'settings', 'transfer', 'install'].includes(a.id),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const group = await showDialog({
      title: 'App-Gruppe anlegen',
      ok: 'Anlegen',
      body: `<label class="field">Name<input type="text" maxlength="40" name="name" required></label>
      <p>Wähle eine bis acht Apps aus.</p><div class="select-list">${apps.map((a) => `<label class="pref">${appIcon(a)}<span>${esc(a.name)}</span><input type="checkbox" name="app" value="${esc(a.id)}"></label>`).join('')}</div>`,
      validate: ({ name }, dlg) => {
        const ids = $$('[name=app]:checked', dlg).map((b) => b.value);
        if (!plain(name) || !ids.length || ids.length > 8)
          fail('Vergib einen Namen und wähle eine bis acht Apps.');
        return { name, apps: ids };
      },
    });
    if (group) os.configure({ groups: [...os.prefs.groups, group] });
  }
  delegate(area, 'click', 'button', (b) =>
    safe(async () => {
      const k = b.dataset.do;
      if (b.dataset.wall) {
        os.monitors.wall = b.dataset.wall;
        return;
      }
      if (k === 'monitor') return os.monitors.add();
      if (k === 'custom') {
        const [file] = await choose('image/*');
        if (!file) return;
        if (file.size > 50e6) fail('Wähle ein Bild bis 50 MB.');
        await os.setPicture(await picture(file));
        os.monitors.wall = 'custom';
        if (!os.fs.db) showNotice('Ohne Browserspeicher bleibt das Bild nur bis zum Schließen.');
      }
      if (k === 'again') os.monitors.wall = 'custom';
      if (k === 'remove') {
        await os.setPicture(null);
        if (os.monitors.wall === 'custom') os.monitors.wall = 'lake';
        else paint();
      }
      if (k === 'reset') os.configure({ pins: initialPins });
      if (k === 'history') {
        os.configure({ history: [] });
        os.events.dispatchEvent(new Event('catalog'));
        showNotice('Die Liste wurde geleert.');
      }
      if (['up', 'down', 'unpin'].includes(k)) {
        const id = b.closest('[data-id]').dataset.id,
          pins = os.prefs.pins.slice(),
          i = pins.indexOf(id);
        if (k === 'unpin') return os.pin(os.apps.get(id));
        pins.splice(i, 1);
        pins.splice(i + (k === 'up' ? -1 : 1), 0, id);
        os.configure({ pins });
      }
      if (k === 'group') return addGroup();
      if (['start', 'delete'].includes(k)) {
        const i = Number(b.closest('[data-index]').dataset.index),
          group = os.prefs.groups[i];
        if (k === 'delete') os.configure({ groups: os.prefs.groups.filter((_, n) => n !== i) });
        else {
          const space = os.wm.space;
          os.wm.minimize(w, true);
          for (const id of group.apps) {
            const existing = os.wm.stack(space).find((v) => v.app.id === id);
            if (existing) os.wm.activate(existing, true);
            else os.launch(id, { new: true, space });
          }
        }
      }
      if (k === 'keys' || k === 'privacy') os.launch('help', { section: k === 'keys' ? 'guide' : 'privacy' });
      if (k === 'backup') os.launch('transfer');
    }),
  );
  delegate(area, 'change', '[data-pref],[data-size]', (b) => {
    const key = b.dataset.pref || b.dataset.size;
    os.configure({
      [key]:
        b.type === 'checkbox'
          ? b.checked !== b.hasAttribute('data-invert')
          : b.type === 'range'
            ? Number(b.value)
            : b.value,
    });
  });
  delegate(area, 'submit', '[data-spaces]', (f, e) => {
    e.preventDefault();
    const spaces = [...new FormData(f).values()].map((n) => plain(n, 30));
    if (new Set(spaces).size < 3 || spaces.some((n) => !n))
      return showNotice('Wähle drei unterschiedliche Namen.');
    os.configure({ spaces });
    showNotice('Schreibtischnamen gesichert.');
  });
  setSection(w, preferences, args, paint);
  on(
    os.events,
    'prefs',
    () => {
      if (w.section === 'spaces' && $('[data-spaces]', area)?.contains(document.activeElement)) return;
      const focused = document.activeElement,
        all = $$('button, input, select', area);
      const i = all.indexOf(focused);
      const scroll = w.body.scrollTop;
      paint();
      w.body.scrollTop = scroll;
      if (i >= 0) $$('button, input, select', area)[i]?.focus({ preventScroll: true });
    },
    w.signal,
  );
}

const topics = {
  guide: 'Einstieg',
  test: 'Browser',
  mcp: 'WebMCP',
  privacy: 'Datenschutz',
  licenses: 'Lizenzen',
  about: 'Aurora',
};
const integration = [
  [
    'aurora_programme',
    'Programme finden',
    'Durchsucht den öffentlichen App-Katalog von Aurora nach Name und Aufgabe. Liefert keine persönlichen Daten oder Dateien.',
  ],
  [
    'aurora_starten',
    'App öffnen',
    'Schlägt eine App aus dem öffentlichen Katalog vor. Erst nach Bestätigung öffnet sich die App im Fenster.',
  ],
  [
    'aurora_anordnen',
    'Fenster anordnen',
    'Schlägt vor, Fenster auf dem aktuellen Schreibtisch anzuordnen. Erfordert eine Bestätigung.',
  ],
];
function toolsText(os) {
  return `<h2>WebMCP</h2><p>Mit WebMCP kann ein Assistent im Browser Werkzeuge der geöffneten Seite verwenden. Hier findet er Programme und kann sie zum Start vorschlagen.</p>
    <div class="pref-group">${integration.map(([name, title]) => pref(title, os.mcp?.includes(name) ? 'Bereit' : 'Inaktiv', name)).join('')}</div>
    <h3>So geht’s</h3>
    <ol><li>Öffne Aurora in einem Browser mit aktiviertem WebMCP und einem kompatiblen Assistenten. Die Unterstützung ist experimentell.</li>
    <li>Frage zum Beispiel „Finde ein Programm für Tabellen und öffne es.“</li>
    <li>Überprüfe den Vorschlag. Bestätige den Start oder lehne ihn ab. Mit „Ordne die Fenster an“ nutzt du den verfügbaren Platz.</li></ol>
    <p>Die Werkzeuge übermitteln weder Dateinamen noch Dokumente, private Apps oder den Fensterverlauf. Befehle im Terminal sind ausgeschlossen. Die Suche mit Alt + K steht auch ohne WebMCP bereit.</p>`;
}
function capabilities(os) {
  let gl = false;
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    gl = !!context;
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {}
  const rows = [
    ['Dateispeicher', !!os.fs.db, 'Lokale Dokumente über IndexedDB'],
    ['Einstellungen', jsonPut('check', 1), 'Dock, Ansicht und Fensterpositionen'],
    ['Benachrichtigung anderer Tabs', !!os.fs.channel, 'Zusätzlich prüft Aurora den gespeicherten Stand.'],
    ['WebGL 2', gl, 'Grafikkontext für 3D-Apps'],
    ['Audio und Video', !!navigator.mediaDevices?.getUserMedia, 'Schnittstelle für Kamera und Mikrofon'],
    [
      'Bildschirmfreigabe',
      !!navigator.mediaDevices?.getDisplayMedia,
      'Auswahl eines Bildschirms oder Fensters',
    ],
    ['WebRTC', !!window.RTCPeerConnection, 'Schnittstelle für Direktverbindungen'],
    ['Ordner auf dem Gerät', !!window.showDirectoryPicker, 'Regelmäßige Kopien in der Datensicherung'],
    ['WebMCP', os.mcp?.length === integration.length, 'Werkzeuge für Browserassistenten'],
    ['Vollbild', !!document.fullscreenEnabled, 'Schreibtisch in einem eigenen Vollbild'],
    ['Netzwerk', navigator.onLine, 'Vom Browser gemeldeter Verbindungsstatus'],
    ...(os.local
      ? []
      : [
          [
            'Offline-Start',
            !!navigator.serviceWorker?.controller,
            'Nur Aurora und integrierte Werkzeuge, nach erfolgreichem Zwischenspeichern',
          ],
        ]),
  ];
  return `<h2>Browser testen</h2>
    <p>Dieser Test prüft die verfügbaren Funktionen im aktuellen Tab. Er fordert keine Gerätefreigaben an. Netzqualität und tatsächliche Verbindungen prüfst du in der jeweiligen App.</p>
    <div class="pref-group">${rows.map(([name, ok, note]) => pref(name, `<b class="result ${ok ? 'good' : ''}">${icon(ok ? 'circle-check' : 'minus-circle', 16)}${ok ? 'Verfügbar' : 'Inaktiv'}</b>`, note)).join('')}</div>
    ${row('again', 'Erneut prüfen')}`;
}
export function help(w, os, args) {
  const area = nav(w, topics);
  function paint() {
    const keys = [
      ['Alt + K', 'Programme, Dateien und Aktionen suchen'],
      ['Alt + N', 'Neues Dokument'],
      ['Alt + ↑', 'Fensterübersicht'],
      ['Alt + ← / →', 'Fenster links oder rechts anordnen'],
      ['Alt + Umschalt + ← → ↑ ↓', 'Hälften'],
      ['Alt + Umschalt + U I J K', 'Viertel'],
      ['Alt + Umschalt + D F G', 'Drittel'],
      ['Alt + Umschalt + E R T', 'Zwei Drittel'],
      ['Alt + Umschalt + ↵ / C / ⌫', 'Maximieren, zentrieren, zurück'],
      ['Alt + Umschalt + N', 'Fenster auf den nächsten Monitor schieben'],
      ['Alt + J', 'Fenster wechseln'],
      ['Alt + M', 'Fenster minimieren'],
      ['Alt + D', 'Schreibtisch zeigen oder Fenster zurückholen'],
      ['Alt + 1 / 2 / 3', 'Schreibtisch wechseln'],
      ['Esc', 'Dialog oder Übersicht verlassen'],
    ];
    if (w.section === 'test') {
      area.innerHTML = capabilities(os);
      return;
    }
    if (w.section === 'mcp') {
      area.innerHTML = toolsText(os);
      return;
    }
    if (w.section === 'about') {
      area.innerHTML = `<div class="about">${logo()}<h2>Aurora Desktop</h2><p>Version ${esc(version)} · ${os.local ? 'Lokale Ausgabe' : 'Webausgabe'}</p>
      <p>Ein Schreibtisch für deine Programme und Ideen.<br>Entwickelt für den Browser von GodModeAI2025.</p>
      <div class="actions">${link(github + 'aurora-desktop', 'Projekt auf GitHub', 'github')}${row('licenses', 'Lizenzen')}</div></div>`;
      return;
    }
    if (w.section === 'licenses') {
      area.innerHTML = `<h2>Quellen und Lizenzen</h2>
        <p>Die Gestaltung und das Hintergrundmotiv „Abendsee“ entstanden für Aurora. Das Motiv wurde mit OpenAI ImageGen erstellt. Die GitHub-Marke kennzeichnet den Link zum Projekt. Verknüpfte Apps behalten ihre eigenen Bedingungen.</p>
        ${Object.entries(licenses)
          .map(
            ([name, value]) =>
              '<details><summary>' + esc(name) + '</summary><pre>' + esc(value) + '</pre></details>',
          )
          .join('')}
        <p>${link(github + 'aurora-desktop/blob/main/docs/Gestaltung.md', 'Herkunft des Hintergrunds')}</p>`;
      return;
    }
    if (w.section === 'privacy') {
      area.innerHTML = `<h2>Deine Daten</h2>
       <p>Der Schreibtisch speichert seine Dateien im Browserprofil. Das Dock, die Ansicht und die Fensterpositionen liegen ebenfalls auf diesem Gerät. Wenn du Websitedaten löschst oder im privaten Modus arbeitest, können Änderungen verloren gehen.</p>
       <p>Die Programme im Webkatalog laden beim Öffnen die jeweilige Projektseite. Diese Apps verarbeiten Daten nach ihren eigenen Regeln. Anwendungen mit derselben Webadresse einschließlich Port teilen sich den Speicherbereich. Öffne nur vertrauenswürdige Apps.</p>
       <p>Der Browser in Aurora lädt Webseiten direkt von ihrem Anbieter. Suchbegriffe gehen an den gewählten Suchdienst. Besuchte Adressen merkt sich Aurora nur in diesem Browserprofil. Du kannst die Liste auf der Startseite des Browsers leeren. Favoriten, Suchdienst und die Anbieter, für die du „Eigenes Fenster“ gewählt hast, stehen auch in der Datensicherung. Sicherungen kannst du dort verschlüsseln, die Daten in diesem Browser selbst bleiben unverschlüsselt. Eine gesicherte Anordnung enthält die offenen Adressen. Spielst du ein YouTube-Video ab, erfährt YouTube die Adresse von Aurora.</p>
       <p>Hängst du ein Repository ein oder aktualisierst du seine Liste, fragt Aurora direkt GitHub, GitLab, Codeberg oder den Server, den du genannt hast. Er sieht dabei deine IP-Adresse und welches Konto oder Projekt du suchst. Die Liste bleibt in diesem Browserprofil und steht auch in der Datensicherung.</p>
       <p>Eigene HTML-Pakete laufen als getrennte, eingeschränkte Dokumente. Die Dateischnittstelle gibt ihnen einen eigenen Ordner. Weitere Texte teilst du über einen Dialog. Eine Sandbox bietet keinen vollständigen Schutz vor fremdem Code oder verlinkten Inhalten.</p>
       <p>Aurora verwendet keine Analyse-Tracker und lädt keine eigenen Dokumente in eine Cloud. Eine Webadresse oder ein Projektdienst kann eine Netzverbindung aufbauen. Der Browser fragt nach erforderlichen Berechtigungen.</p>
       ${row('backup', 'Datensicherung öffnen')}`;
      return;
    }
    area.innerHTML = `<h2>Loslegen</h2>
      <p>Öffne eine App mit einem Klick. Die drei Punkte in der Titelleiste eines Fensters zeigen seine Optionen. Die Übersicht zeigt alle Fenster des aktuellen Schreibtischs.</p>
      <div class="actions">${row('library', 'Programme')}${row('files', 'Dateien')}${row('settings', 'Einstellungen')}</div>
      <h3>Apps und Dokumente</h3>
      <p>Lege Programme per Kontextmenü im Dock ab. Über „App hinzufügen“ installierst du eigene HTML-Apps. In „Dateien“ öffnest du lokale Dokumente mit einem Klick. Im Schreibraum kannst du alte Fassungen wiederherstellen.</p>
      <p>Oben in „Dateien“ wechselst du von der Liste zu den Spalten. Dort steht jeder geöffnete Ordner in einer eigenen Spalte, ganz rechts die Vorschau der gewählten Datei. Ein Klick wählt aus, ein Doppelklick oder die Eingabetaste öffnet die Datei. Mit den Pfeiltasten gehst du durch die Ordner. Mit der Maus ziehst du Dateien und Ordner in eine andere Spalte oder auf einen Ordner.</p>
      <p>Einige Apps benötigen für Gerätefreigaben oder ein eigenes Fenster den Start in einem separaten Tab. Verwende den Pfeil rechts in der Titelleiste. </p>
      ${os.local ? '<p>Für Module und größere Projekte starte die lokale Ausgabe über Start.command auf dem Mac oder mit „node start.mjs“. Der Direktstart der HTML-Datei unterstützt nur einen Teil der Apps.</p>' : ''}
      <p>Über „Kopie in App öffnen“ kannst du einzelne Dokumente übergeben. Leselicht liest Skripte, WissensTresor speichert Notizen, Tabellen BI importiert CSV und QR Studio öffnet Bilder. Die Apps und Aurora brauchen dafür dieselbe Webadresse. Bei direktem Dateistart erhältst du stattdessen einen Download zum Importieren.</p>
      <h3>Repositories einhängen</h3>
      <p>Klicke in „Programme“ links unter Repositories auf „Einhängen …“ und nenne ein Konto, eine Gruppe oder ein Projekt, zum Beispiel github.com/name oder gitlab.com/gruppe/projekt. Codeberg und eigene Server mit GitLab, Gitea oder Forgejo gehen auch. Auf dem Telefon steht der Eintrag unter „Mehr“. Die Projekte findest du danach in der Seitenleiste und in der Suche, sie öffnen beim Anbieter in einem eigenen Tab.</p>
      <h3>Auf dem Telefon</h3>
      <p>Auf einem schmalen Bildschirm sieht Aurora aus wie ein iPhone. Deine Programme liegen auf Seiten zum Wischen, darunter Suche und Dock. Eine geöffnete App füllt den ganzen Bildschirm. Mit dem Strich am unteren Rand kommst du zurück, tippe darauf oder wische ihn nach oben. Hältst du ihn gedrückt, siehst du alle offenen Apps. Ist noch keine offen, kannst du dort die letzte Sitzung oder die gesicherte Anordnung öffnen. Beides findest du auch über die Suche. Am Rechner passiert dasselbe, wenn du das Browserfenster so schmal ziehst.</p>
      <h3>Fenster anordnen</h3>
      <p>Ziehe ein Fenster an eine Seite für eine Hälfte, in eine Ecke für ein Viertel und nach oben, um es zu maximieren. Der untere Rand bietet Drittel und zwei Drittel an. Auf einem hochkant stehenden Bildschirm liegen die Teile übereinander. Dort findest du obere Hälfte, Drittel, zwei Drittel und untere Hälfte am linken und rechten Rand, der untere Rand ergibt die untere Hälfte. Alle Aufteilungen, auch zwei Drittel in der Mitte, zeigt „Anordnen …“ in den Fensteroptionen oder ein Rechtsklick auf den grünen Knopf.</p>
      <p>Die Buchstaben entsprechen denen von Magnet. Statt Alt + Umschalt kannst du Strg + Alt drücken, solange kein anderes Programm diese Tasten abfängt. Steht der Cursor in einem Textfeld, wirkt Strg + Alt mit den Pfeilen, auf dem Mac auch mit den Buchstaben. Die übrigen Kürzel gelten wieder, sobald du auf eine freie Stelle der Titelleiste klickst.</p>
      <h3>Mehrere Monitore</h3>
      <p>Jeder Tab mit Aurora ist ein eigener Monitor. Er hat eigene Fenster, drei eigene Schreibtische und einen eigenen Hintergrund. Dateien, Dock und Einstellungen gelten für alle.</p>
      <p><strong>So öffnest du einen neuen Bildschirm.</strong> Wähle „Darstellung → Monitore …“ und dort „Neuer Monitor“ für einen weiteren Tab. „In eigenem Fenster“ öffnet ihn als getrenntes Browserfenster, das du auf einen zweiten Bildschirm ziehen kannst. „Neuer Monitor“ steht auch in der Suche und im Rechtsklickmenü des Schreibtischs. Du kannst Aurora auch einfach in einem weiteren Tab aufrufen. In der Menüleiste steht dann die Nummer des Monitors. Auf Tablet und Telefon findest du „Monitore“ im Kontrollzentrum.</p>
      <p>Schiebe ein Fenster über seine Optionen, mit der Tastatur oder durch Ziehen auf einen anderen sichtbaren Monitor. Ziehst du es zur Menüleiste, erscheinen alle Monitore verkleinert, und du legst es auf einem davon ab. Ein Klick auf die Nummer in der Menüleiste zeigt dieselben kleinen Bildschirme, auch dort kannst du Fenster hinüberziehen. Dokumente, Textvergleiche und der Rechner öffnen dort mit demselben Stand. Laufende Web-Apps, Vorschauen und das Terminal starten dort neu, Aurora fragt vorher nach. Mit „Hierher holen“ kommt ein Fenster zurück.</p>
      <h3>Browser</h3>
      <p>Tippe in das Adressfeld eine Webadresse oder einen Suchbegriff. Der Stern legt die Seite auf die Startseite des Browsers. Tabs, Favoriten und Verlauf liegen in deinem Browserprofil.</p>
      <p>Viele große Webseiten verbieten die Anzeige innerhalb anderer Seiten, darunter GitHub, YouTube und die meisten Nachrichtenseiten. Aurora erkennt das und öffnet die Seite in einem eigenen Browserfenster über dem Schreibtisch. Hält dein Browser das Fenster zurück, klicke auf „Fenster öffnen“. Bleibt eine Seite trotzdem leer, wähle „Eigenes Fenster“, Aurora merkt sich das, bis du den Verlauf leerst. YouTube-Videos laufen über den Player zum Einbetten.</p>
      <p>Folgst du innerhalb einer Seite einem Link, erfährt Aurora die neue Adresse nicht. Das Adressfeld und „Zurück“ beziehen sich deshalb auf Seiten, die du hier selbst geöffnet hast. Kamera, Mikrofon und Standort sind für Webseiten im Browser gesperrt. In Safari kann ein Zurück-Knopf innerhalb einer Seite den ganzen Tab zurückblättern. Über „Vorwärts“ kommst du wieder zu Aurora und öffnest dort die letzte Sitzung.</p>
      <h3>Arbeitsstand</h3><p>Im Menü „Fenster“ sicherst du eine Anordnung je Monitor. Nach einem Neustart kannst du die letzte Sitzung öffnen. Dokumente, Konten und laufende Aufnahmen der Web-Apps sicherst du in den Apps selbst.</p>
      <p>Die „Datensicherung“ schreibt deine Dateien und Einstellungen in eine lesbare Datei. Mit „Verschlüsselung“ schützt du sie durch ein Kennwort oder für bestimmte Schlüssel. Das gilt für neue Sicherungen, bis du das Fenster schließt. Ohne Kennwort oder passenden Schlüssel bekommt niemand den Inhalt zurück, auch du nicht.</p>
      <h3>Kurzbefehle</h3><p>Die Tasten gelten auf dem Schreibtisch. Klicke nach der Arbeit in einer Web-App auf die Titelleiste, damit sie wieder wirken. Auf dem Mac heißt die Alt-Taste Option.</p>
      <div class="key-list">${keys.map(([k, a]) => '<div><kbd>' + k + '</kbd><span>' + a + '</span></div>').join('')}</div>
      <h3>Terminal</h3><p>Gib „help“ im Terminal ein, um die Befehle zu sehen. Sie betreffen die virtuelle Umgebung in Aurora. Die System-Shell deines Gerätes bleibt getrennt.</p>`;
  }
  delegate(area, 'click', 'button', (b) => {
    const cmd = b.dataset.do;
    if (cmd === 'again') return paint();
    if (cmd === 'licenses') return w.reopen({ section: cmd });
    os.launch(cmd === 'backup' ? 'transfer' : cmd);
  });
  setSection(w, topics, args, paint);
  on(
    os.events,
    'mcp',
    () => {
      if (['test', 'mcp'].includes(w.section)) paint();
    },
    w.signal,
  );
}
export async function connectMCP(os) {
  os.mcp = [];
  let api,
    manager = false;
  for (const [object, k, legacy] of [
    [document, 'modelContext', false],
    [navigator, 'modelContext', false],
    [window, 'toolManager', true],
  ]) {
    try {
      if (typeof object[k]?.registerTool === 'function') {
        api = object[k];
        manager = legacy;
        break;
      }
    } catch {}
  }
  if (!api) return;
  // This allowlist is fixed. User-installed, local, private and tab-only apps are never exposed.
  const allowed = [...os.apps.values()].filter(
    (a) => ['builtin', 'web'].includes(a.kind) && !a.features.includes('tab') && a.id !== 'editor',
  );
  const schemas = [
    { q: { type: 'string', maxLength: 100, description: 'Suchbegriff, zum Beispiel Tabellen' } },
    { id: { type: 'string', enum: allowed.map((a) => a.id) } },
    {},
  ];
  let pending = false;
  await Promise.all(
    integration.map(async ([name, title, description], i) => {
      const props = {
        description,
        inputSchema: {
          type: 'object',
          properties: schemas[i],
          required: i === 1 ? ['id'] : [],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: i === 0 },
      };
      const execute = async (args = {}, context = {}) => {
        if (
          !args ||
          typeof args !== 'object' ||
          Array.isArray(args) ||
          Object.keys(args).some((k) => !Object.hasOwn(schemas[i], k))
        )
          return { ok: false, fehler: 'Ungültige Eingabe.' };
        if (context.signal?.aborted) return { ok: false, fehler: 'Abgebrochen.' };
        if (!i) {
          if (args.q !== undefined && (typeof args.q !== 'string' || args.q.length > 100))
            return { ok: false };
          return {
            ok: true,
            programme: allowed
              .filter((a) => match([a.name, a.description, a.id].join(' '), args.q || ''))
              .map((a) => ({ id: a.id, name: a.name, gruppe: groups[a.group]?.[0], aufgabe: a.description })),
          };
        }
        const app = i === 1 && allowed.find((a) => a.id === args.id);
        if (i === 1 && !app) return { ok: false, fehler: 'App fehlt.' };
        if (pending || document.querySelector('dialog[open]'))
          return { ok: false, fehler: 'Eine Bestätigung ist bereits geöffnet.' };
        pending = true;
        try {
          const granted = await showDialog({
            title: 'WebMCP · ' + title,
            ok: app ? 'Öffnen' : 'Anordnen',
            body:
              '<p>' +
              esc(
                app
                  ? 'Dein Browserassistent möchte „' + app.name + '“ öffnen.'
                  : 'Dein Browserassistent möchte die sichtbaren Fenster anordnen.',
              ) +
              '</p>',
            focus: '[data-do=cancel]',
            setup(d, done, error, signal) {
              if (context.signal) on(context.signal, 'abort', () => done(null), signal);
            },
          });
          if (!granted || context.signal?.aborted) return { ok: false, fehler: 'Abgebrochen.' };
          if (app) os.launch(app.id);
          else os.wm.arrange();
          return { ok: true };
        } catch {
          return { ok: false, fehler: 'Aufruf nicht möglich.' };
        } finally {
          pending = false;
        }
      };
      try {
        await api.registerTool(
          manager
            ? { name, execute, naturalLanguageProperties: { ...props, title } }
            : { name, execute, ...props },
        );
        os.mcp.push(name);
      } catch {}
    }),
  );
  os.events.dispatchEvent(new Event('mcp'));
}
