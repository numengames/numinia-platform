/**
 * A list's head (chrome/ListHead.astro): a press on a column puts the rows
 * in order by it, a second one turns them round. The rows are moved, not
 * redrawn, so what the page's own script hid stays hidden.
 */
import { inOrder, orderValue } from '../lib/list-order';

export const valueOf =
  (key: string, numeric: boolean) =>
  (row: Element): ReturnType<typeof orderValue> => {
    const name = `data-sort-${key}`;
    const holder = row.hasAttribute(name) ? row : row.querySelector(`[${name}]`);
    return orderValue(holder?.getAttribute(name), numeric);
  };

export function paintHead(head: HTMLElement, key: string, down: boolean): void {
  for (const other of head.querySelectorAll<HTMLElement>('[data-sort]')) {
    const chosen = other.dataset.sort === key;
    other.setAttribute('aria-pressed', String(chosen));
    if (chosen) other.dataset.dir = down ? 'down' : 'up';
    else delete other.dataset.dir;
  }
}

function wire(head: HTMLElement): void {
  const body = document.querySelector<HTMLElement>(head.dataset.listHead ?? '');
  // A toolbar supplies a single controller for its menu, URL and head.
  if (!body || document.querySelector(`[data-list-toolbar="${CSS.escape(body.id)}"]`)) return;
  const groupsAt = head.dataset.listGroups;
  const groupKey = head.dataset.listGroupKey;
  // Rows kept in groups: where each one lives, and one group more for the orders that mix them.
  const homes = groupsAt === undefined ? [] : [...body.querySelectorAll<HTMLElement>(groupsAt)];
  const lists = homes.map((home) => home.querySelector<HTMLElement>('ul') ?? home);
  const born = lists.map((list) => [...list.children]);
  let mixed: HTMLElement | null = null;
  let mixedList: HTMLElement | null = null;
  const first = homes[0];
  if (first !== undefined) {
    mixed = document.createElement('section');
    mixed.className = first.className;
    mixed.hidden = true;
    mixedList = document.createElement('ul');
    mixedList.className = lists[0]?.className ?? '';
    mixed.append(mixedList);
    body.append(mixed);
  }
  let chosen: string | null = null;
  let down = false;

  head.hidden = false;
  head.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-sort]') : null;
    if (!(button instanceof HTMLElement)) return;
    const key = button.dataset.sort ?? '';
    down = chosen === key && !down;
    chosen = key;
    paintHead(head, key, down);
    const read = valueOf(key, button.hasAttribute('data-sort-numeric'));
    if (mixed === null || mixedList === null) {
      body.append(...inOrder([...body.children], read, down));
      return;
    }
    if (key === groupKey) {
      // Back to their groups, in the order they came or the other way round.
      lists.forEach((list, at) => {
        const rows = born[at] ?? [];
        list.append(...(down ? [...rows].reverse() : rows));
      });
      body.append(...(down ? [...homes].reverse() : homes), mixed);
    } else {
      mixedList.append(...inOrder(born.flat(), read, down));
      body.prepend(mixed);
    }
    // The page's own narrowing hides the groups left empty and shows the rest.
    for (const group of [...homes, mixed])
      group.hidden = (group.querySelector('ul') ?? group).children.length === 0;
  });
}

for (const head of document.querySelectorAll<HTMLElement>('[data-list-head]')) wire(head);
