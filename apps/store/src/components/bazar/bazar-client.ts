/**
 * The picked public files leave as one .zip built in the browser, and «+» hands
 * what was told to the form that already writes it.
 */
import type { BazaarMessages } from '../../i18n/messages';
import type { BazaarItem } from '../../lib/bazaar';
import {
  fetchUrlFor,
  fill,
  ZIP_README,
  zipEntryNames,
  zipFileName,
  zipReadme,
} from '../../lib/bazaar-view';
import { sizeText } from '../../lib/format-size';
import { zipStore, type ZipInput } from '../../lib/zip-write';

interface Payload {
  readonly locale: 'es' | 'en' | 'ja' | 'ko' | 'pt-br';
  readonly labels: BazaarMessages;
  readonly files: readonly BazaarItem[];
}

const button = document.querySelector<HTMLButtonElement>('[data-bazar-download]');
const data = JSON.parse(
  document.querySelector('[data-bazar-files]')?.textContent ?? 'null',
) as Payload | null;
const state = document.querySelector<HTMLElement>('[data-bazar-state]');

const picked = (): BazaarItem[] => {
  const ids = new Set(
    [...document.querySelectorAll<HTMLInputElement>('#bazar input[data-pick]:checked')].map(
      (i) => i.value,
    ),
  );
  return (data?.files ?? []).filter((file) => ids.has(file.id) && file.url);
};

const weigh = (): void => {
  const files = picked();
  const total = files.reduce((sum, file) => sum + (file.sizeBytes ?? 0), 0);
  const size = document.querySelector<HTMLElement>('[data-bazar-weight]');
  if (size && data) size.textContent = total ? (sizeText(total, data.locale) ?? '') : '';
  if (button) button.disabled = files.length === 0;
};

async function download(): Promise<void> {
  if (!data || !button || !state) return;
  const files = picked();
  const { labels, locale } = data;
  const names = zipEntryNames(files);
  const entries: ZipInput[] = [];
  const listed: { name: string; item: BazaarItem }[] = [];
  const missed: string[] = [];
  button.disabled = true;
  for (const [at, file] of files.entries()) {
    state.textContent = fill(labels.zipBusy, { n: at + 1, total: files.length });
    try {
      const response = await fetch(fetchUrlFor(file.url ?? ''));
      if (!response.ok) throw new Error('not served');
      entries.push({ name: names[at]!, data: new Uint8Array(await response.arrayBuffer()) });
      listed.push({ name: names[at]!, item: file });
    } catch {
      missed.push(file.name);
    }
  }
  try {
    if (!entries.length) throw new Error('nothing to pack');
    const note = zipReadme(labels.zipReadme, window.location.origin, locale, listed);
    entries.push({ name: ZIP_README, data: new TextEncoder().encode(note) });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(zipStore(entries), { type: 'application/zip' }));
    link.download = zipFileName(new Date());
    link.click();
    URL.revokeObjectURL(link.href);
    state.textContent = missed.length
      ? fill(labels.zipPartial, { names: missed.join(', ') })
      : labels.zipDone;
  } catch {
    state.textContent = labels.zipFailed;
  }
  button.disabled = false;
}

button?.addEventListener('click', () => void download());
document.getElementById('bazar')?.addEventListener('change', weigh);
document.querySelector('[data-pick-none]')?.addEventListener('click', () => queueMicrotask(weigh));

const DIALOGS: Readonly<Record<string, string>> = {
  object: 'casa-alta-dialogo',
  pet: 'casa-alta-mascota',
  vehicle: 'casa-alta-vehiculo',
};

document.addEventListener('conversacion:enviar', (event) => {
  const { valores } = (event as CustomEvent<{ valores: Record<string, string> }>).detail;
  const dialog = document.getElementById(DIALOGS[valores['kind'] ?? ''] ?? '');
  if (!(dialog instanceof HTMLDialogElement)) return;
  const name = dialog.querySelector<HTMLInputElement>('[name="n"]');
  if (name) name.value = valores['name'] ?? '';
  dialog.showModal();
});
