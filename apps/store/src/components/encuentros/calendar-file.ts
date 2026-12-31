import type { FileDay } from './calendar-file.worker';

// Keep the original bytes, including any properties the view doesn't understand.
export function bindFile(
  root: HTMLElement,
  days: HTMLElement[],
  select: (day: HTMLElement) => void,
): void {
  const open = root.querySelector<HTMLButtonElement>('[data-open-file]')!;
  const input = root.querySelector<HTMLInputElement>('[data-calendar-file]')!;
  const save = root.querySelector<HTMLAnchorElement>('[data-save-file]')!;
  const close = root.querySelector<HTMLButtonElement>('[data-close-file]')!;
  const status = root.querySelector<HTMLElement>('[data-file-status]')!;
  const cells = new Map(days.map((cell) => [cell.dataset['day'], cell]));
  const start = (): Worker =>
    new Worker(new URL('./calendar-file.worker.ts', import.meta.url), { type: 'module' });
  let parser: Worker | undefined = start();
  const clear = (): void => {
    root.querySelectorAll('[data-file-id]').forEach((node) => node.remove());
    if (save.hasAttribute('href')) URL.revokeObjectURL(save.href);
    save.removeAttribute('href');
    save.hidden = close.hidden = true;
    status.textContent = '';
    input.value = '';
  };
  open.addEventListener('click', () => input.click());
  close.addEventListener('click', clear);
  window.addEventListener('pagehide', clear);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    clear();
    open.disabled = true;
    try {
      if (file.size > 2000000) throw new Error('size');
      const source = await file.text();
      const worker = (parser ??= start());
      const rows = await new Promise<FileDay[]>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          worker.terminate();
          parser = undefined;
          reject(new Error('timeout'));
        }, 4000);
        const stop = (): void => {
          window.clearTimeout(timer);
          worker.onmessage = null;
          worker.onerror = null;
        };
        worker.onerror = () => {
          parser = undefined;
          stop();
          reject(new Error('worker'));
        };
        worker.onmessage = ({ data }: MessageEvent<FileDay[] | null>) => {
          stop();
          if (data) resolve(data);
          else reject(new Error('file'));
        };
        worker.postMessage({
          source,
          first: days[0]?.dataset['day'],
          last: days.at(-1)?.dataset['day'],
          // The visitor's own zone, as the rest of the site reads it.
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      });
      let first: HTMLElement | undefined;
      for (const row of rows.sort((a, b) => a.day.localeCompare(b.day))) {
        const cell = cells.get(row.day);
        if (!cell) continue;
        first ??= cell;
        const chip = document.createElement('span');
        chip.className = 'ev';
        chip.dataset['fileId'] = row.id;
        chip.dataset['sourceName'] = '.ics';
        chip.textContent = chip.title = row.title;
        cell.append(chip);
      }
      // A blob address of this page's own, encoded at the door of the DOM.
      save.href = encodeURI(URL.createObjectURL(file));
      save.download = file.name;
      save.hidden = close.hidden = false;
      status.textContent = first ? file.name : (status.dataset['outside'] ?? '');
      if (first) select(first);
    } catch {
      status.textContent = status.dataset['failure'] ?? '';
    } finally {
      open.disabled = false;
    }
  });
}
