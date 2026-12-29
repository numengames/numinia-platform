/** «Today» in the browser: the search that asks the five rooms. */
import type { LabFound } from '../../lib/lab-today';
import { addItems, refreshList } from '../piezas/lista-cliente';

const LIST = 'lab-today';
const PAUSE_MS = 300;

interface Words {
  readonly mission: string;
  readonly page: string;
  readonly what: string;
  readonly searching: string;
  readonly failed: string;
  readonly rooms: Readonly<Record<string, string>>;
  readonly missions: string;
  readonly lab: string;
}

/** The old room kept its places in the hash; the workshop's pages still link to them. */
const OLD_PLACES: Readonly<Record<string, string>> = {
  '#probar': 'probar/',
  '#misiones': 'misiones/',
  '#biblioteca': 'biblioteca/',
  '#infraestructura': 'infraestructura/',
  '#componentes': 'biblioteca/',
  '#revisar': 'misiones/',
};

async function ask(kind: 'pages' | 'book', query: string): Promise<LabFound[]> {
  const response = await fetch(`/api/admin/lab?view=${kind}&q=${encodeURIComponent(query)}`, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as LabFound[];
}

export function mountToday(): void {
  const root = document.querySelector<HTMLElement>('[data-lab-today]');
  const list = document.getElementById(LIST);
  if (!root || !list) return;
  const w = JSON.parse(root.dataset['words'] ?? '{}') as Words;
  const old = OLD_PLACES[location.hash];
  if (old !== undefined) {
    location.replace(w.lab + old);
    return;
  }

  const note = root.querySelector<HTMLElement>('[data-lab-find]');
  let asked = '';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    for (const row of list.querySelectorAll(':scope > [data-id^="find:"]')) row.remove();
  };
  const add = (query: string, found: readonly LabFound[]): void =>
    addItems(
      LIST,
      found.map((item) => ({
        id: `find:${item.id}`,
        name: item.name,
        kind: item.mission === null ? w.page : w.mission,
        icon: item.mission === null ? ('scroll' as const) : ('check' as const),
        href: item.href ?? w.missions + encodeURIComponent(item.mission ?? ''),
        text: item.text,
        top: item.place ? [{ icono: 'map-pin' as const, etiqueta: w.what, valor: item.place }] : [],
        bottom: [
          { icono: 'compass' as const, etiqueta: w.what, valor: w.rooms[item.room] ?? item.room },
        ],
        cells: { what: w.rooms[item.room] },
        // The server already matched it: the list must not drop it for an accent or a cut text.
        search: `${query} ${item.name} ${item.text}`,
      })),
    );

  async function search(query: string): Promise<void> {
    if (note) note.textContent = w.searching;
    let failed = 0;
    await Promise.all(
      (['pages', 'book'] as const).map(async (kind) => {
        try {
          const found = await ask(kind, query);
          if (asked !== query) return;
          add(query, found);
          refreshList(LIST);
        } catch {
          failed += 1;
        }
      }),
    );
    if (asked === query && note) note.textContent = failed > 0 ? w.failed : '';
  }

  list.addEventListener('list:render', (event) => {
    const detail = (event as CustomEvent<{ query?: string } | null>).detail;
    const query = (detail?.query ?? '').trim();
    if (query === asked) return;
    asked = query;
    clearTimeout(timer);
    timer = setTimeout(() => {
      clear();
      refreshList(LIST);
      if (query.length > 1) void search(query);
      else if (note) note.textContent = '';
    }, PAUSE_MS);
  });
  // An address that already brings a search: the list is told once the bar is mounted.
  window.addEventListener('load', () => refreshList(LIST));
}
