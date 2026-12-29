/**
 * A world's record page in the browser, for everyone: the sphere opens into the world, and the
 * encounters published from the site join the list. Signed out, the sphere's link goes to the
 * sign-in door as it is.
 */
import { enterWorld } from '../../lib/mundos';
import { addItems } from '../piezas/lista-cliente';

interface Front {
  readonly worldId: string;
  readonly listId: string;
  readonly prefix: string;
  readonly locale: string;
  readonly community: string | null;
  readonly url: string | null;
  readonly cover: string | null;
  readonly name: string;
  readonly label: string;
  readonly loading: string;
  readonly slow: string;
  readonly encounter: string;
  readonly when: string;
}

interface LiveRow {
  readonly id: string;
  readonly title: string;
  readonly start: string;
  readonly worldId?: string | null;
}

function door(root: HTMLElement, front: Front): void {
  const link = root.querySelector<HTMLAnchorElement>('.cab-der a[data-discover-item]');
  const failed = root.querySelector<HTMLElement>('[data-world-enter-failed]');
  if (root.dataset['power'] !== 'on') {
    // A world that cannot be entered has no door: the sphere is only its picture.
    link?.removeAttribute('href');
    return;
  }
  link?.addEventListener('click', (event) => {
    // A drag of the sphere shuts its own click; a new tab is the visitor's choice.
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (document.documentElement.dataset['session'] !== 'in') return;
    event.preventDefault();
    if (failed) failed.hidden = true;
    void import('./world-enter-island').then(({ openWorld }) =>
      openWorld({
        sphere: link.querySelector<HTMLElement>('.descubre-bola') ?? link,
        name: front.name,
        label: front.label,
        loading: front.loading,
        slow: front.slow,
        cover: front.cover,
        fetchAddress: () => enterWorld(fetch, front.worldId, front.url),
        go: (address) => window.location.assign(address),
        failed: () => {
          if (failed) failed.hidden = false;
        },
      }),
    );
  });
}

async function liveEncounters(front: Front): Promise<void> {
  if (front.community === null) return;
  let rows: readonly LiveRow[];
  try {
    const response = await fetch(
      `/api/rituals?upcoming=1&comunidad=${encodeURIComponent(front.community)}`,
      { headers: { accept: 'application/json' } },
    );
    if (!response.ok) return;
    rows = ((await response.json()) as { rituals?: LiveRow[] }).rituals ?? [];
  } catch {
    return;
  }
  const day = new Intl.DateTimeFormat(front.locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  addItems(
    front.listId,
    rows
      .filter((row) => row.worldId === front.worldId)
      .map((row) => {
        const start = row.start.length === 10 ? `${row.start}T00:00:00Z` : row.start;
        const when = day.format(new Date(start));
        return {
          id: `encounter-${row.id}`,
          name: row.title,
          href: `${front.prefix}/rituals/${row.id}/`,
          bottom: [
            { icono: 'calendar-blank' as const, etiqueta: front.when, valor: when, lectura: when },
          ],
          cells: { kind: front.encounter, fact: when },
          filters: ['encounter'],
        };
      }),
  );
}

const root = document.querySelector<HTMLElement>('[data-world-front]');
if (root) {
  const front = JSON.parse(root.dataset['worldFront'] ?? '{}') as Front;
  door(root, front);
  void liveEncounters(front);
}
