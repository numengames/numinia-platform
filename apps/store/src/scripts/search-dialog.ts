/**
 * The search dialog's behaviour. The dialog's markup is on every page; this
 * file is fetched on the first opening only, so no page pays for it before
 * someone searches.
 */

import { search, step, type SearchEntry, type SearchKind } from '../lib/search-core';

/** Fills an already open dialog; wired once per dialog. */
const wired = new WeakMap<HTMLDialogElement, () => void>();

export function openSearch(dialog: HTMLDialogElement): void {
  const known = wired.get(dialog) ?? wire(dialog);
  if (!known) return;
  wired.set(dialog, known);
  known();
}

function wire(dialog: HTMLDialogElement): (() => void) | null {
  const box = dialog.querySelector<HTMLInputElement>('[data-search-box]');
  const list = dialog.querySelector<HTMLElement>('[data-search-list]');
  const note = dialog.querySelector<HTMLElement>('[data-search-note]');
  const spoken = dialog.querySelector<HTMLElement>('[data-search-count]');
  if (!box || !list || !note || !spoken) return null;

  const prefix = dialog.dataset['prefix'] ?? '';
  const kinds = JSON.parse(dialog.dataset['kinds'] ?? '{}') as Record<SearchKind, string>;
  let entries: readonly SearchEntry[] | null = null;
  let asking: Promise<void> | null = null;
  let failed = false;
  let lit = -1;

  const rows = (): HTMLAnchorElement[] => [
    ...list.querySelectorAll<HTMLAnchorElement>('a[role="option"]'),
  ];

  const light = (at: number): void => {
    lit = at;
    rows().forEach((row, index) => {
      row.setAttribute('aria-selected', String(index === at));
      if (index === at) {
        box.setAttribute('aria-activedescendant', row.id);
        row.scrollIntoView({ block: 'nearest' });
      }
    });
    if (at < 0) box.removeAttribute('aria-activedescendant');
  };

  const say = (text: string | undefined): void => {
    note.textContent = text ?? '';
    note.hidden = text === undefined;
  };

  /* How many came back, said once typing pauses: the list itself is only reached by the arrows. */
  let counting: number | undefined;
  const tell = (total: number, query: string): void => {
    window.clearTimeout(counting);
    if (query.trim() === '' || (total === 0 && entries === null)) {
      spoken.textContent = '';
      return;
    }
    if (total === 0) {
      spoken.textContent = note.dataset['none'] ?? '';
      return;
    }
    counting = window.setTimeout(() => {
      spoken.textContent =
        total === 1
          ? (spoken.dataset['one'] ?? '')
          : (spoken.dataset['many'] ?? '').replace('{n}', String(total));
    }, 400);
  };

  const draw = (): void => {
    const query = box.value;
    const groups = entries === null ? [] : search(entries, query);
    list.removeAttribute('data-first');
    list.replaceChildren();
    let count = 0;
    for (const group of groups) {
      const section = document.createElement('div');
      section.setAttribute('role', 'group');
      const title = document.createElement('p');
      title.className = 'busca-grupo';
      title.id = `busca-grupo-${group.kind}`;
      title.textContent = kinds[group.kind];
      section.setAttribute('aria-labelledby', title.id);
      section.append(title);
      for (const entry of group.entries) {
        const row = document.createElement('a');
        row.id = `busca-fila-${count}`;
        row.href = `${prefix}${entry.path}`;
        row.className = 'busca-fila';
        row.setAttribute('role', 'option');
        row.dataset['metric'] = `search-result-${entry.kind}`;
        const icon = dialog.querySelector<HTMLTemplateElement>(
          `template[data-search-icon="${entry.kind}"]`,
        );
        if (icon) row.append(icon.content.cloneNode(true));
        const words = document.createElement('span');
        words.className = 'busca-palabras';
        const name = document.createElement('span');
        name.className = 'busca-nombre';
        name.textContent = entry.title;
        words.append(name);
        if (entry.sub !== '') {
          const sub = document.createElement('span');
          sub.className = 'busca-sub';
          sub.textContent = entry.sub;
          words.append(sub);
        }
        row.append(words);
        const at = count;
        row.addEventListener('pointermove', () => {
          if (lit !== at) light(at);
        });
        section.append(row);
        count += 1;
      }
      list.append(section);
    }
    box.setAttribute('aria-expanded', String(count > 0));
    light(count > 0 ? 0 : -1);
    tell(count, query);
    if (failed) say(note.dataset['failed']);
    else if (query.trim() === '') say(note.dataset['hint']);
    else if (entries !== null && count === 0) say(note.dataset['none']);
    else say(undefined);
  };

  /* One read per page, on the first opening; a failed read is asked again on the next. */
  const load = (): Promise<void> => {
    asking ??= fetch(`/api/search?l=${encodeURIComponent(dialog.dataset['locale'] ?? 'en')}`)
      .then((answer) =>
        answer.ok ? answer.json() : Promise.reject(new Error(String(answer.status))),
      )
      .then((body: { entries: readonly SearchEntry[] }) => {
        entries = body.entries;
        failed = false;
      })
      .catch(() => {
        failed = true;
        asking = null;
      })
      .then(() => {
        draw();
        list.setAttribute('data-first', '');
      });
    return asking;
  };

  box.addEventListener('input', draw);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      light(step(lit, event.key === 'ArrowDown' ? 1 : -1, rows().length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      rows()[lit]?.click();
    } else if (event.key === 'Escape') {
      /* A search box with text swallows the first Esc to empty itself: one Esc closes. */
      event.preventDefault();
      dialog.close();
    }
  });
  /* A click on the backdrop (the dialog itself, outside its content) closes it. */
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return () => {
    void load();
    draw();
  };
}
