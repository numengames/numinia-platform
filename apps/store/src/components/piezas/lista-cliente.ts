/**
 * The browser's side of a list. The engine (search, filters, order, view, yours, count, URL) is
 * scripts/list-toolbar.ts, started by ListToolbar.astro; the presses on a card or a row are
 * lista-gestos.ts; this is what a page calls when data arrives later.
 */
import { clonarCarta } from '../communities/community-carta-client';
import { notaBreve, resumenBreve } from '../communities/community-carta-frase';
import { ICONOS } from '../lap/admin/baraja-iconos';
import { typeCard } from '../../lib/deck-words';
import { safeHref } from '../../lib/safe-href';
import { drawIcon } from '../../lib/svg-sprite';
import './lista-gestos';
import { cellOf, engineData, NO_DATA, type Column, type Dato, type ListItem } from './tipos';

/**
 * An item that arrives later. Without `kind` or `icon` it keeps the mould's; `actions` need
 * `late.actions` in the page and an icon needs `late.icons`. `seal` stays on the server.
 */
export type LateItem = Omit<ListItem, 'kind' | 'icon' | 'seal'> &
  Partial<Pick<ListItem, 'kind' | 'icon'>>;

const listOf = (listId: string): HTMLElement | null => document.getElementById(listId);

/** Read the items again, after changing any `data-*` by hand. */
export function refreshList(listId: string): void {
  listOf(listId)?.dispatchEvent(new Event('list:refresh'));
}

function fact(datum: Dato): HTMLElement {
  const box = document.createElement('span');
  const said = datum.lectura ?? datum.valor ?? '';
  const label =
    said && !said.startsWith(datum.etiqueta)
      ? `${datum.etiqueta}: ${said}`
      : said || datum.etiqueta;
  box.className = 'bj-dato';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', label);
  box.dataset.bjAyuda = label;
  box.tabIndex = 0;
  const icon = document.createElement('span');
  icon.className = 'bj-ic';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = drawIcon(datum.icono, ICONOS[datum.icono]);
  box.append(icon);
  if (datum.valor) {
    const value = document.createElement('b');
    value.textContent = datum.valor;
    box.append(value);
  }
  return box;
}

const say = (root: ParentNode, selector: string, text: string): void => {
  for (const found of root.querySelectorAll(selector)) found.textContent = text;
};

/** What an item brings of its own over the mould: its kind, its icon and what can be done with it. */
function dress(root: HTMLElement, item: LateItem, mould: HTMLTemplateElement): void {
  if (item.kind) {
    typeCard(root, item.kind);
    const back = root.querySelector('.bj-cab-rev .bj-nombre');
    const before = back?.firstElementChild?.textContent;
    const label = back?.getAttribute('aria-label');
    if (before && label)
      back?.setAttribute(
        'aria-label',
        label.replace(before, () => item.kind ?? ''),
      );
    say(root, '.bj-cab-rev .bj-nombre > span', item.kind);
  }
  const drawn = item.icon
    ? mould.content.querySelector(`[data-pz-icon="${CSS.escape(item.icon)}"] svg`)
    : null;
  if (drawn)
    for (const old of root.querySelectorAll('.bj-anverso .bj-tipo svg, [data-pz-art] svg')) {
      const copy = drawn.cloneNode(true) as Element;
      for (const side of ['width', 'height']) {
        const size = old.getAttribute(side);
        if (size) copy.setAttribute(side, size);
      }
      old.replaceWith(copy);
    }
  const box = root.querySelector('.pz-acciones');
  if (!box) return;
  for (const action of item.actions ?? []) {
    const href = action.soon ? null : safeHref(action.href, location.href);
    const made = document.createElement(href ? 'a' : 'button');
    made.className = 'btn btn-fantasma btn-sm';
    made.textContent = action.label;
    made.dataset.metric = `${mould.dataset.metricBase ?? 'list'}-${action.id}`;
    if (made instanceof HTMLAnchorElement) made.href = href ?? '';
    else {
      made.type = 'button';
      made.dataset.actionId = action.id;
      made.disabled = action.soon === true;
      if (action.soon) made.title = mould.dataset.soon ?? '';
    }
    box.append(made);
  }
}

function paint(
  root: HTMLElement,
  item: LateItem,
  columns: readonly Column[],
  forYou: string,
): void {
  for (const [name, value] of Object.entries(
    engineData({ ...item, kind: item.kind ?? '', icon: item.icon ?? 'check' }, columns),
  ))
    root.setAttribute(name, value);
  for (const labelled of root.querySelectorAll('[aria-label*="·"]'))
    labelled.setAttribute(
      'aria-label',
      (labelled.getAttribute('aria-label') ?? '').replace('·', () => item.name),
    );
  say(root, '.bj-anverso .bj-nombre > span', item.name);
  say(root, '.bj-anverso .bj-texto .bj-clamp', item.text ? resumenBreve(item.text) : '');
  say(root, '.bj-reverso .bj-frase .bj-clamp', item.text ? notaBreve(item.text) : '');
  if (item.lang)
    for (const said of root.querySelectorAll(
      '.bj-anverso .bj-nombre > span, .bj-anverso .bj-texto .bj-clamp, .bj-reverso .bj-frase .bj-clamp, [data-pz-name]',
    ))
      said.setAttribute('lang', item.lang);
  root
    .querySelector('.bj-anverso .bj-tira')
    ?.replaceChildren(...(item.top ?? []).slice(0, 2).map(fact));
  const sides = root.querySelectorAll('.bj-anverso .bj-pie > .bj-dato');
  (item.bottom ?? []).slice(0, 2).forEach((datum, at) => sides[at]?.replaceWith(fact(datum)));
  const pick = root.querySelector<HTMLInputElement>('input[data-pick]');
  if (pick) pick.value = item.id;
  const href = safeHref(item.href, location.href);
  const card = root.querySelector<HTMLElement>('[data-pz-carta]');
  if (card) {
    if (href) card.dataset.href = href;
    else delete card.dataset.href;
  }
  const name = root.querySelector('[data-pz-name]');
  if (name) {
    name.textContent = item.name;
    if (href) name.setAttribute('href', href);
    else name.removeAttribute('href');
  }
  if (item.image)
    for (const art of root.querySelectorAll<HTMLElement>('[data-pz-art]')) {
      const image = new Image();
      image.alt = '';
      image.loading = 'lazy';
      image.src = item.image.src;
      art.dataset.fit = item.image.fit ?? 'cover';
      if (item.image.ground) art.dataset.ground = item.image.ground;
      art.replaceChildren(image);
    }
  if (item.mark)
    for (const [parent, tag, look] of [
      ['.bj-anverso .bj-arte', 'span', 'pz-marca'],
      ['.pz-titulo', 'small', 'pz-marca-fila'],
    ] as const) {
      const mark = document.createElement(tag);
      mark.className = look;
      mark.textContent = item.mark === 'for-you' ? forYou : item.mark;
      root.querySelector(parent)?.append(mark);
    }
  const facts: HTMLElement[] = [];
  for (const { key, label } of columns.slice(1)) {
    const { text } = cellOf(item.cells?.[key]);
    setCell(root, key, text);
    if (text === NO_DATA || facts.length === 4) continue;
    const pair = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = text;
    pair.append(term, value);
    facts.push(pair);
  }
  root.querySelector('.bj-reverso .bj-datos')?.replaceChildren(...facts);
  if (item.path)
    for (const place of root.querySelectorAll<HTMLElement>(
      '.bj-anverso [data-pz-art], [data-col="path"]',
    )) {
      const path = document.createElement('span');
      path.className = 'pz-camino';
      path.setAttribute('role', 'img');
      path.setAttribute('aria-label', item.path.label);
      path.innerHTML = item.path.svg;
      place.replaceChildren(path);
    }
}

function setCell(root: HTMLElement, key: string, text: string): void {
  const cell = root.querySelector<HTMLElement>(`[data-col="${CSS.escape(key)}"]`);
  if (!cell) return;
  cell.textContent = text || NO_DATA;
  cell.toggleAttribute('data-empty', !text || text === NO_DATA);
}

/** Add items to a list built with `late`; an id already there is left as it is. Text is only ever set as text. */
export function addItems(listId: string, items: readonly LateItem[]): void {
  const list = listOf(listId);
  const mould = document.querySelector<HTMLTemplateElement>(
    `template[data-pz-mould="${CSS.escape(listId)}"]`,
  );
  if (!list || !mould) return;
  const columns: Column[] = [...mould.content.querySelectorAll<HTMLElement>('[data-col]')].map(
    (cell) => ({
      key: cell.dataset.col ?? '',
      label: cell.dataset.label ?? '',
    }),
  );
  for (const item of items) {
    if (list.querySelector(`:scope > [data-id="${CSS.escape(item.id)}"]`)) continue;
    const made = clonarCarta(mould, item.id);
    if (!made) continue;
    dress(made, item, mould);
    paint(made, item, columns, mould.dataset.forYou ?? '');
    list.append(made);
  }
  refreshList(listId);
}

export interface Mine {
  /** Your part in it, in words, for the column named in `column`. */
  readonly role?: string;
  /** Filter options it now answers to. */
  readonly filters?: readonly string[];
}

/** Say which items are yours, once the account has answered (also with none). */
export function markMine(listId: string, mine: ReadonlyMap<string, Mine>, column = 'role'): void {
  const list = listOf(listId);
  if (!list) return;
  for (const row of list.querySelectorAll<HTMLElement>(':scope > [data-id]')) {
    const yours = mine.get(row.dataset.id ?? '');
    row.toggleAttribute('data-mine', yours !== undefined);
    if (!yours) continue;
    if (yours.role) {
      setCell(row, column, yours.role);
      row.setAttribute(`data-sort-${column}`, yours.role);
    }
    const filters = new Set([...(row.dataset.filters ?? '').split(' '), ...(yours.filters ?? [])]);
    row.dataset.filters = [...filters].filter(Boolean).join(' ');
  }
  list.removeAttribute('data-mine-pending');
  refreshList(listId);
}
