import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { both, open, win, front, closing, shot, local } from './utils.mjs';
import {
  btn,
  choice,
  confirm,
  download,
  documentRow,
  session,
  upload,
  waitText,
  waitValue,
} from './actions.mjs';
const story = 'Ein Testskript aus Aurora für den nächsten Dreh 473.';
const csv = 'Farbe;Menge\nLila-473;136';
const docs = [
  { name: 'Vortrag.md', mimeType: 'text/markdown', buffer: Buffer.from(story) },
  { name: 'Farben.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) },
  { name: 'Signet.png', mimeType: 'image/png', buffer: await fs.readFile('assets/icon-512.png') },
];
await both(async (browser, name, url) =>
  session(browser, name, url, async ({ p, log }) => {
    const files = win(p, 'files');
    await open(p, 'files');
    await btn(files, 'new').click();
    await upload(p, () => choice(p, 'Dateien importieren'), docs);
    const same = !process.env.FILE && (!!local || new URL(url).origin === 'https://godmodeai2025.github.io');
    async function send(i, id, cancel = false, fromEditor = false) {
      const from = documentRow(files, docs[i].name);
      if (fromEditor) await from.locator('.entry').click();
      const source = fromEditor ? await front(p, 'editor') : from;
      await btn(source, 'more').click();
      await choice(p, 'Kopie in App öffnen');
      const d = p.locator('dialog[open]');
      await d.locator('select').selectOption(id);
      if (cancel) {
        await btn(d, 'cancel').click();
        assert.equal(await win(p, id).count(), 0);
        return;
      }
      if (same) await confirm(p);
      else {
        const data = await download(p, () => confirm(p));
        assert.deepEqual(data.buffer, docs[i].buffer);
      }
      const w = await front(p, id);
      await w.locator('.loading').waitFor({ state: 'detached', timeout: 16000 });
      const frame = w.frameLocator('iframe');
      if (same) {
        if (id === 'leselicht') {
          await frame.getByRole('button', { name: 'Übernehmen', exact: true }).click();
          await waitValue(frame.locator('#body'), story);
        } else if (id === 'knowledge-vault') await waitValue(frame.locator('#md-input'), story);
        else if (id === 'spreadsheet-bi-studio') {
          await frame.getByText('Lila-473', { exact: true }).first().waitFor();
          await frame.getByText('136', { exact: true }).first().waitFor();
        } else if (id === 'qr-studio') {
          await waitText(frame.locator('#imageTitle'), 'Signet.png');
          await frame.locator('#status[data-state=ok]').waitFor();
        }
      } else if (id === 'qr-studio') await waitText(frame.locator('#imageTitle'), 'Papageitaucher');
      await shot(p, name + '-' + id);
      await closing(p, w, true);
      if (fromEditor) await closing(p, source);
      await btn(from, 'more').click();
      const back = await download(p, () => choice(p, 'Herunterladen'));
      assert.deepEqual(back.buffer, docs[i].buffer);
      await log(
        id +
          ' · ' +
          (same ? 'Kopie in Zielanwendung bestätigt' : 'Dateidownload und separates leeres Zielfenster') +
          ' · Original bytegleich',
      );
    }
    await send(2, 'qr-studio', true);
    await log('Abgebrochen, keine App gestartet');
    await send(2, 'qr-studio');
    if (same) {
      await send(0, 'leselicht');
      await send(0, 'knowledge-vault', false, true);
      await send(1, 'spreadsheet-bi-studio');
    }
  }),
);
