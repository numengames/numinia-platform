/**
 * Sorting the strip (2026-12-03): the order of a person's squares, their folders, dragging and the
 * keyboard. PlaceStrip.astro builds the squares and imports this file only once someone is signed
 * in, so the landing and every page a visitor sees signed out pay nothing for it.
 *
 * The layout follows the account (/api/strip-layout); this browser keeps a copy to paint at once.
 * Dragging: above or below a square or folder moves it there; onto a square's middle makes a
 * folder of the two; onto a folder puts it in. Alt+↑/↓ moves a focused square or folder; a folder
 * opens and closes with a click and takes a name with a right click (or F2).
 */

import {
  STRIP_ORDER_KEY,
  arrangeStrip,
  cleanFolderName,
  newFolderId,
  readSavedStrip,
  readStripLayout,
  stepInStrip,
  tidyStrip,
  type StripEntry,
} from '../../lib/strip-order';

/** What the strip hands over once its squares are built. */
export interface SortHost {
  readonly box: HTMLElement;
  /** Every square's link, by its key, built once and moved around after. */
  readonly links: ReadonlyMap<string, HTMLAnchorElement>;
  /** The squares the person has today, in default order. */
  readonly defaults: readonly string[];
  /** The name of a folder nobody has named. */
  readonly folderLabel: string;
  /** The question asked when a folder is named. */
  readonly folderAsk: string;
}

type Intent = 'before' | 'after' | 'into';

const OPEN_KEY = 'numinia-strip-open';

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* A browser that keeps nothing still sorts for this page. */
  }
}

async function json(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { accept: 'application/json' } }).catch(() => null);
  if (response === null) return null;
  // The body is read even when the answer is a refusal, so the request ends (a page waiting for
  // the network to settle would wait on an unread one).
  const body: unknown = await response.json().catch(() => null);
  return response.ok ? body : null;
}

async function sendLayout(layout: readonly StripEntry[]): Promise<void> {
  const response = await fetch('/api/strip-layout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ layout }),
  }).catch(() => null);
  await response?.text().catch(() => null);
}

function openFolders(): Set<string> {
  const raw = stored(OPEN_KEY);
  try {
    const value: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(
      Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

function rememberOpen(folder: string, open: boolean): void {
  const all = openFolders();
  if (open) all.add(folder);
  else all.delete(folder);
  store(OPEN_KEY, JSON.stringify([...all]));
}

/** Paints the strip in the person's order and keeps it sortable. */
export function startSorting(host: SortHost): void {
  const { box, links, defaults, folderLabel, folderAsk } = host;
  let dragged: HTMLElement | null = null;
  let mark: { target: HTMLElement; intent: Intent } | null = null;

  const isFolderHead = (el: HTMLElement): boolean => el.dataset['folderHead'] !== undefined;
  /** What a drag moves: a square, or the whole folder of a head. */
  const moving = (el: HTMLElement): HTMLElement =>
    isFolderHead(el) ? (el.closest<HTMLElement>('[data-folder]') ?? el) : el;
  const squareOrHead = (target: EventTarget | null): HTMLElement | null =>
    target instanceof HTMLElement
      ? target.closest<HTMLElement>('[data-strip-key], [data-folder-head]')
      : null;

  function folderElement(entry: Exclude<StripEntry, string>, open: boolean): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'tira-carpeta';
    wrap.dataset['folder'] = entry.folder;
    wrap.dataset['name'] = entry.name;
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'tira-sitio tira-carpeta-cab';
    head.dataset['folderHead'] = '';
    head.dataset['metric'] = 'strip-folder';
    head.draggable = true;
    head.setAttribute('aria-expanded', String(open));
    const items = document.createElement('div');
    items.className = 'tira-carpeta-items';
    items.setAttribute('role', 'group');
    items.hidden = !open;
    for (const key of entry.items) {
      const link = links.get(key);
      if (link) items.append(link);
    }
    wrap.append(head, items);
    dressFolder(wrap);
    return wrap;
  }

  /** A folder's head: its name and squares in the tooltip, a mini grid of four while closed. */
  function dressFolder(wrap: HTMLElement): void {
    const head = wrap.querySelector<HTMLElement>('[data-folder-head]');
    const items = wrap.querySelector<HTMLElement>('.tira-carpeta-items');
    if (!head || !items) return;
    const inside = [...items.querySelectorAll<HTMLAnchorElement>('[data-strip-key]')];
    const name = wrap.dataset['name'] || folderLabel;
    head.setAttribute(
      'aria-label',
      `${name}: ${inside.map((link) => link.dataset['railTip']).join(', ')}`,
    );
    head.dataset['railTip'] = name;
    head.dataset['railTipSub'] = inside.map((link) => link.dataset['railTip']).join(' · ');
    const open = !items.hidden;
    head.setAttribute('aria-expanded', String(open));
    wrap.classList.toggle('tira-carpeta-abierta', open);
    if (open) {
      head.replaceChildren();
    } else {
      head.replaceChildren(
        ...inside.slice(0, 4).map((link) => {
          const mini = document.createElement('span');
          mini.setAttribute('aria-hidden', 'true');
          mini.textContent = (link.dataset['mark'] ?? '').slice(0, 1);
          return mini;
        }),
      );
    }
    const here = inside.some((link) => link.getAttribute('aria-current') === 'true');
    if (here && !open) head.setAttribute('aria-current', 'true');
    else head.removeAttribute('aria-current');
  }

  function render(layout: readonly StripEntry[]): void {
    const open = openFolders();
    box.replaceChildren(
      ...arrangeStrip(defaults, layout).flatMap((entry): HTMLElement[] => {
        if (typeof entry !== 'string') return [folderElement(entry, open.has(entry.folder))];
        const link = links.get(entry);
        return link ? [link] : [];
      }),
    );
  }

  /** The layout as the strip shows it now. */
  function layoutNow(): StripEntry[] {
    return tidyStrip(
      [...box.children].flatMap((child): StripEntry[] => {
        if (!(child instanceof HTMLElement)) return [];
        const key = child.dataset['stripKey'];
        if (key !== undefined) return [key];
        const folder = child.dataset['folder'];
        if (folder === undefined) return [];
        const items = [...child.querySelectorAll<HTMLElement>('[data-strip-key]')].map(
          (link) => link.dataset['stripKey'] ?? '',
        );
        return [{ folder, name: child.dataset['name'] ?? '', items }];
      }),
    );
  }

  /** What to give the focus back to once the strip is painted again: a square's key or a folder's id. */
  function focusTarget(el: HTMLElement): string {
    const key = el.dataset['stripKey'];
    if (key !== undefined) return `[data-strip-key="${CSS.escape(key)}"]`;
    const folder = el.closest<HTMLElement>('[data-folder]')?.dataset['folder'] ?? '';
    return `[data-folder="${CSS.escape(folder)}"] [data-folder-head]`;
  }

  /** Keep what the strip shows: tidy it, paint it again, copy it here and send it to the account. */
  function commit(focus?: string): void {
    const layout = layoutNow();
    render(layout);
    store(STRIP_ORDER_KEY, JSON.stringify(layout));
    void sendLayout(layout);
    if (focus) box.querySelector<HTMLElement>(focus)?.focus();
  }

  function unmark(): void {
    mark?.target.classList.remove('tira-antes', 'tira-despues', 'tira-junta');
    mark = null;
  }

  function intentAt(target: HTMLElement, clientY: number): Intent {
    const rect = target.getBoundingClientRect();
    const at = (clientY - rect.top) / rect.height;
    // A folder never goes into anything: it only moves above or below.
    const canJoin = dragged !== null && !isFolderHead(dragged);
    if (canJoin && at > 0.25 && at < 0.75) return 'into';
    return at < 0.5 ? 'before' : 'after';
  }

  box.addEventListener('dragstart', (event) => {
    const el = squareOrHead(event.target);
    if (!el || !event.dataTransfer) return;
    dragged = el;
    moving(el).classList.add('tira-arrastra');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', el.dataset['stripKey'] ?? '');
  });
  box.addEventListener('dragover', (event) => {
    if (!dragged) return;
    event.preventDefault();
    const over = squareOrHead(event.target);
    if (!over || over === dragged || moving(dragged).contains(over)) {
      unmark();
      return;
    }
    const intent = intentAt(over, event.clientY);
    if (mark?.target === over && mark.intent === intent) return;
    unmark();
    mark = { target: over, intent };
    over.classList.add(
      intent === 'into' ? 'tira-junta' : intent === 'before' ? 'tira-antes' : 'tira-despues',
    );
  });
  box.addEventListener('dragleave', (event) => {
    if (event.target === box) unmark();
  });
  box.addEventListener('drop', (event) => {
    event.preventDefault();
    if (!dragged || !mark) return;
    const piece = moving(dragged);
    const { target, intent } = mark;
    unmark();
    if (intent === 'into') {
      if (isFolderHead(target)) {
        target.closest('[data-folder]')?.querySelector('.tira-carpeta-items')?.append(piece);
      } else if (target.closest('[data-folder]')) {
        target.after(piece);
      } else {
        const folder = folderElement(
          { folder: newFolderId(Math.random()), name: '', items: [] },
          true,
        );
        target.before(folder);
        folder.querySelector('.tira-carpeta-items')?.append(target, piece);
        rememberOpen(folder.dataset['folder'] ?? '', true);
      }
    } else {
      // A folder moves beside the top-level entry it was dropped by; a square goes where it
      // was dropped, into a folder too when dropped by one of its squares.
      const outer = target.closest<HTMLElement>('[data-folder]');
      const ref =
        piece.dataset['folder'] !== undefined || isFolderHead(target) ? (outer ?? target) : target;
      if (intent === 'before') ref.before(piece);
      else ref.after(piece);
    }
  });
  box.addEventListener('dragend', () => {
    if (!dragged) return;
    moving(dragged).classList.remove('tira-arrastra');
    dragged = null;
    unmark();
    commit();
  });

  function rename(wrap: HTMLElement): void {
    const typed = window.prompt(folderAsk, wrap.dataset['name'] ?? '');
    if (typed === null) return;
    wrap.dataset['name'] = cleanFolderName(typed);
    commit(`[data-folder="${CSS.escape(wrap.dataset['folder'] ?? '')}"] [data-folder-head]`);
  }

  box.addEventListener('click', (event) => {
    const head =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('[data-folder-head]')
        : null;
    const wrap = head?.closest<HTMLElement>('[data-folder]');
    const items = wrap?.querySelector<HTMLElement>('.tira-carpeta-items');
    if (!head || !wrap || !items) return;
    items.hidden = !items.hidden;
    rememberOpen(wrap.dataset['folder'] ?? '', !items.hidden);
    dressFolder(wrap);
  });
  box.addEventListener('contextmenu', (event) => {
    const wrap =
      event.target instanceof HTMLElement
        ? event.target
            .closest<HTMLElement>('[data-folder-head]')
            ?.closest<HTMLElement>('[data-folder]')
        : null;
    if (!wrap) return;
    event.preventDefault();
    rename(wrap);
  });

  box.addEventListener('keydown', (event) => {
    const el = squareOrHead(event.target);
    if (!el) return;
    if (event.key === 'F2' && isFolderHead(el)) {
      event.preventDefault();
      const wrap = el.closest<HTMLElement>('[data-folder]');
      if (wrap) rename(wrap);
      return;
    }
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const piece = moving(el);
    const parent = piece.parentElement;
    if (!parent) return;
    const siblings = [...parent.children].filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );
    const ids = siblings.map((_, index) => String(index));
    const order = stepInStrip(
      ids,
      String(siblings.indexOf(piece)),
      event.key === 'ArrowUp' ? -1 : 1,
    );
    const focus = focusTarget(el);
    parent.replaceChildren(
      ...order
        .map((index) => siblings[Number(index)])
        .filter((child): child is HTMLElement => child !== undefined),
    );
    commit(focus);
  });

  void (async (): Promise<void> => {
    // This browser's copy first, so the strip paints at once; then the account's.
    const local = readSavedStrip(stored(STRIP_ORDER_KEY));
    render(local);
    const mine = (await json('/api/strip-layout')) as { layout?: unknown } | null;
    if (mine === null) return;
    const saved = mine.layout === null ? undefined : readStripLayout(mine.layout);
    if (saved !== undefined) {
      render(saved);
      store(STRIP_ORDER_KEY, JSON.stringify(saved));
    } else if (local.length > 0) {
      // An order sorted on this browser before it followed the account: the account keeps it now.
      void sendLayout(local);
    }
  })();
}
