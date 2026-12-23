// Encrypted backups in the open age format. Off until the user asks for it.
import { $, esc, delegate, choose, download, plain, plural, report, fail } from '../core/base.js';
import { encrypt, decrypt, keyPair, lockKind, readPublic } from '../core/umschlag.js';
import { showDialog } from '../ui/panels.js';
import { btn } from '../ui/icons.js';

const secret = (name, label, kind) =>
  `<label class="field">${label}<input type="password" name="${name}" autocomplete="${kind}" required></label>`;
const newSecret =
  secret('first', 'Kennwort, mindestens 12 Zeichen', 'new-password') +
  secret('second', 'Kennwort wiederholen', 'new-password');
const sheet = (html) => `<fieldset>${html}</fieldset><p role="status"></p>`;
// The key derivation blocks the tab for about a second, so the message has to be painted first.
const painted = () => new Promise((done) => setTimeout(done, 40));

function readSecret({ first, second }) {
  if ([...first].length < 12) fail('Das Kennwort braucht mindestens 12 Zeichen.');
  if (new Set(first).size < 5) fail('Das Kennwort braucht mindestens fünf verschiedene Zeichen.');
  if (first !== second) fail('Die beiden Kennwörter stimmen nicht überein.');
  return first;
}
function needWebCrypto() {
  if (!crypto.subtle)
    fail('Schlüssel brauchen eine sichere Adresse. Öffne Aurora über https, localhost oder als Datei.');
}
// showDialog keeps running after a close. Its result is dropped then, so nothing may be saved in here.
async function busy(dlg, text, run) {
  const fields = $('fieldset', dlg),
    state = $('[role=status]', dlg);
  fields.disabled = true;
  // WebKit keeps the focus on the disabled field, and Tab would no longer reach the close button.
  dlg.tabIndex = -1;
  dlg.focus();
  state.textContent = text;
  try {
    await painted();
    const result = dlg.open && (await run());
    // Clicks and keys from the calculation arrive now. They belong to this dialog, not to the next one.
    await painted();
    return dlg.open && result;
  } finally {
    fields.disabled = false;
    state.textContent = '';
    $('[type=password]', dlg).focus();
  }
}
async function readKeys() {
  const found = [];
  for (const file of await choose('.txt,.pub,text/plain', true))
    try {
      if (file.size > 1e5) fail('Das ist kein öffentlicher Schlüssel.');
      found.push({ name: file.name, ...(await readPublic(await file.text())) });
    } catch (error) {
      fail(plain(file.name) + ': ' + report(error));
    }
  return found;
}
async function makeKeys() {
  const made = await showDialog({
    title: 'Schlüsselpaar erstellen',
    ok: 'Erstellen',
    body: sheet(`<p>Mit dem öffentlichen Teil wird verschlüsselt, ihn darfst du weitergeben. Nur der geheime Teil öffnet die Sicherungen wieder. Das Verfahren kombiniert ML-KEM-768 mit X25519 und gilt auch gegenüber Quantencomputern als sicher.</p>
      ${newSecret}
      <p><strong>Verlierst du die geheime Datei oder ihr Kennwort, bleiben alle dafür verschlüsselten Sicherungen zu.</strong></p>`),
    validate(data, dlg) {
      const password = readSecret(data);
      return busy(dlg, 'Schlüsselpaar wird erstellt …', () => keyPair(password));
    },
  });
  if (!made) return null;
  const missing = new Set(['public', 'secret']),
    name = 'Aurora-Schluessel-' + made.print.slice(0, 4);
  return showDialog({
    title: 'Schlüsselpaar speichern',
    ok: 'Fertig',
    cancel: 'Verwerfen',
    focus: '[data-part=secret]',
    body: `<p>Speichere beide Dateien an verschiedenen Orten. Aurora behält keine davon.</p>
      <p>Fingerabdruck<br><code>${esc(made.print)}</code></p>
      <div class="actions"><button type="button" class="button" data-part="secret">Geheime Schlüsseldatei</button>
      <button type="button" class="button" data-part="public">Öffentlicher Schlüssel</button></div>`,
    setup(dlg) {
      delegate(dlg, 'click', '[data-part]', ({ dataset: { part } }) => {
        if (part === 'secret') download(made.file, name + '-geheim.age');
        else download(made.recipient + '\n', name + '-oeffentlich.txt', 'text/plain');
        missing.delete(part);
      });
    },
    validate() {
      if (missing.size) fail('Speichere zuerst beide Dateien. Ohne sie ist das Schlüsselpaar unbrauchbar.');
      return { name: 'Dein neuer Schlüssel', recipient: made.recipient, print: made.print };
    },
  });
}
// Resolves to { password } or { recipients }, or to null when the user cancels.
export function askLock() {
  let people = [];
  return showDialog({
    title: 'Sicherungen verschlüsseln',
    ok: 'Einschalten',
    body: `<fieldset><label class="field">Wer soll sie öffnen können?<select name="mode">
        <option value="password">Wer das Kennwort kennt</option>
        <option value="people">Nur wer einen passenden Schlüssel hat</option></select></label>
      <div data-mode="password">${newSecret}</div>
      <div data-mode="people" hidden>
        <p>Wähle die öffentlichen Schlüssel aller, die öffnen dürfen. Dein eigener muss dabei sein, sonst kannst du die Sicherung selbst nicht öffnen.</p>
        <div class="actions"><button type="button" class="button" data-do="pick">Schlüssel wählen …</button>
        <button type="button" class="button" data-do="make">Schlüsselpaar erstellen …</button></div>
        <ul data-people></ul>
        <p>Vergleiche fremde Fingerabdrücke einmal am Telefon mit der Person.</p>
      </div></fieldset>
      <p><strong>Ohne Kennwort oder passenden Schlüssel sind diese Sicherungen verloren. Niemand kann sie zurückholen.</strong></p>
      <p>Das gilt für neue Sicherungen, bis du es ausschaltest oder das Fenster schließt. Frühere Dateien und die Daten in diesem Browser bleiben unverschlüsselt.</p>`,
    setup(dlg, done, error) {
      const mode = $('[name=mode]', dlg);
      mode.onchange = () => {
        for (const part of dlg.querySelectorAll('[data-mode]'))
          part.hidden = part.dataset.mode !== mode.value;
        for (const field of dlg.querySelectorAll('[type=password]'))
          field.required = mode.value === 'password';
      };
      const show = () => {
        $('[data-people]', dlg).innerHTML = people
          .map(
            (p, i) =>
              `<li><bdi>${esc(p.name)}</bdi> ${btn('drop', 'x', 'Entfernen', 'data-n="' + i + '"')}<br><code>${esc(p.print)}</code></li>`,
          )
          .join('');
      };
      delegate(dlg, 'click', '[data-do=pick],[data-do=make],[data-do=drop]', async (b) => {
        $('.form-error', dlg).hidden = true;
        try {
          if (b.dataset.do === 'drop') people.splice(b.dataset.n, 1);
          else {
            needWebCrypto();
            const added = b.dataset.do === 'pick' ? await readKeys() : [await makeKeys()];
            for (const p of added)
              if (p && !people.some((known) => known.recipient === p.recipient)) people.push(p);
          }
          show();
        } catch (e) {
          error(report(e));
        }
      });
    },
    validate(data) {
      if (data.mode === 'password') return { password: readSecret(data) };
      if (!people.length) fail('Wähle mindestens einen öffentlichen Schlüssel.');
      return { recipients: people.map((p) => p.recipient) };
    },
  });
}
export const lockText = (lock) =>
  lock.password
    ? 'An, mit Kennwort. Ohne das Kennwort sind die Sicherungen verloren.'
    : 'An, für ' +
      plural(lock.recipients.length, 'Schlüssel', 'Schlüssel') +
      '. Ohne passenden Schlüssel sind die Sicherungen verloren.';
// Straight from the text. WebKit cannot read a large blob back from memory.
export async function sealBackup(text, lock) {
  await painted();
  return new Blob([await encrypt(new TextEncoder().encode(text), lock)], {
    type: 'application/octet-stream',
  });
}
export const isSealed = async (file) => !!lockKind(new Uint8Array(await file.slice(0, 60).arrayBuffer()));
// Resolves to the text inside, or to null when the user cancels.
export async function openBackup(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()),
    needsKey = lockKind(bytes) === 'key';
  let keyFile;
  return showDialog({
    title: 'Verschlüsselte Sicherung öffnen',
    ok: 'Entschlüsseln',
    focus: needsKey ? '[data-do=key]' : '[type=password]',
    body: sheet(
      (needsKey
        ? '<div class="actions"><button type="button" class="button" data-do="key">Geheime Schlüsseldatei wählen …</button></div><p data-key>Diese Sicherung öffnet nur ein passender Schlüssel.</p>'
        : '') +
        secret(
          'password',
          needsKey ? 'Kennwort der Schlüsseldatei' : 'Kennwort der Sicherung',
          'current-password',
        ),
    ),
    setup(dlg, done, error) {
      delegate(dlg, 'click', '[data-do=key]', async () => {
        try {
          const [picked] = await choose('.age');
          if (!picked) return;
          if (picked.size > 1e5) fail('Das ist keine geheime Schlüsseldatei.');
          keyFile = new Uint8Array(await picked.arrayBuffer());
          $('[data-key]', dlg).innerHTML = '<bdi>' + esc(picked.name) + '</bdi>';
        } catch (e) {
          error(report(e));
        }
      });
    },
    validate({ password }, dlg) {
      if (needsKey && !keyFile) fail('Wähle zuerst deine geheime Schlüsseldatei.');
      return busy(dlg, 'Sicherung wird entschlüsselt …', async () =>
        new TextDecoder().decode(await decrypt(bytes, { password, keyFile })),
      );
    },
  });
}
