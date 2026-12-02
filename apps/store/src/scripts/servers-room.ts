/**
 * The servers room, in the browser: it reads what the worlds room reads
 * (GET /api/admin/worlds, which only an Oracle passes), groups the worlds
 * by server (lib/servers.ts) and draws either every server as a card or,
 * with `?s=<server>`, one server and the worlds on it. The search box
 * filters whatever is drawn. Text is only ever set as text.
 */
import type { ServersWords } from '../i18n/servers';
import {
  serverCards,
  serverSearch,
  sortServers,
  type ServerCard,
  type ServerSort,
  type ServerWorld,
} from '../lib/servers';
import type { MachineSummary, WorldRow } from '../lib/worlds';

interface Answer {
  readonly machines: readonly MachineSummary[];
  readonly rows: readonly WorldRow[];
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function line(label: string, value: string): HTMLElement {
  const row = el('div', 'srv-dato');
  row.append(el('dt', '', label), el('dd', '', value));
  return row;
}

const gigas = (bytes: number): string => String(Math.round(bytes / 1e9));

function costOf(card: ServerCard, w: ServersWords): string {
  const { eurMonth } = card.facts;
  return eurMonth === null
    ? w.missing
    : w.perMonth.replace(
        '{n}',
        eurMonth.toLocaleString(document.documentElement.lang, { minimumFractionDigits: 2 }),
      );
}

function renewalOf(card: ServerCard, w: ServersWords): string {
  const { monthly, renewsOn } = card.facts;
  if (monthly) return renewsOn === null ? w.monthly : w.monthlyOn.replace('{d}', renewsOn);
  return renewsOn ?? w.missing;
}

function modelOf(card: ServerCard, w: ServersWords): string {
  const own = card.facts;
  if (own.model === null) return w.missing;
  const size = [
    own.model,
    own.vcores === null ? null : `${own.vcores} vCPU`,
    own.ramGb === null ? null : `${own.ramGb} GB`,
  ]
    .filter((part) => part !== null)
    .join(' · ');
  return own.unconfirmed ? w.unconfirmed.replace('{v}', size) : size;
}

/** The provider and its country, as a link out to the provider's own site when it has one. */
function providerOf(card: ServerCard, w: ServersWords): HTMLElement | string {
  const own = card.facts;
  const place = [own.provider, own.country].filter((part) => part !== null).join(' · ');
  if (place === '') return w.missing;
  if (own.providerUrl === undefined) return place;
  const out = el('a', 'srv-fuera', place);
  out.href = own.providerUrl;
  out.target = '_blank';
  out.rel = 'noopener';
  out.dataset.metric = 'servers-provider';
  return out;
}

function cell(content: HTMLElement | string, warn = false): HTMLElement {
  const td = el('td', '');
  td.append(content);
  if (warn) td.dataset.warn = '';
  return td;
}

/** A server as a row of the list: the same facts as its card, one per column. */
function serverRow(card: ServerCard, w: ServersWords): HTMLElement {
  const row = el('tr', '');
  row.dataset.search = serverSearch(card);
  const open = el('a', '', card.id);
  open.href = `?s=${encodeURIComponent(card.id)}`;
  open.dataset.metric = 'servers-open';
  const name = el('th', '');
  name.scope = 'row';
  name.append(open);
  const state = el('span', 'srv-estado', w.state[card.state]);
  state.dataset.state = card.state;
  const { disk } = card;
  row.append(
    name,
    cell(state),
    cell(
      w.runningOf.replace('{n}', String(card.running)).replace('{m}', String(card.worlds.length)),
    ),
    cell(String(card.people)),
    cell(
      disk === null
        ? w.missing
        : w.diskOf.replace('{f}', gigas(disk.freeBytes)).replace('{t}', gigas(disk.totalBytes)),
      disk !== null && disk.freeBytes / disk.totalBytes < 0.15,
    ),
    cell(providerOf(card, w)),
    cell(modelOf(card, w)),
    cell(costOf(card, w)),
    cell(renewalOf(card, w)),
  );
  return row;
}

/** A world as a row of its server's list. */
function worldRow(world: ServerWorld, w: ServersWords): HTMLElement {
  const row = el('tr', '');
  row.dataset.search = `${world.id} ${world.title} ${world.domain}`.toLowerCase();
  const name = el('th', '', world.title);
  name.scope = 'row';
  const state = el('span', 'srv-estado', w.status[world.status]);
  state.dataset.state = world.status === 'running' ? 'open' : 'closed';
  const enter = el('a', '', world.domain);
  enter.href = `https://${world.domain}/`;
  enter.target = '_blank';
  enter.rel = 'noopener';
  enter.dataset.metric = 'servers-world-open';
  row.append(
    name,
    cell(state),
    cell(world.people === null ? w.engineUnknown : String(world.people)),
    cell(enter),
  );
  return row;
}

/** The list's head: a column that can be put in order is a button; the one in use says which way. */
function tableHead(
  columns: readonly (readonly [string, ServerSort | null])[],
  sort: { key: ServerSort; down: boolean } | null,
  w: ServersWords,
): HTMLElement {
  const head = el('tr', '');
  for (const [label, key] of columns) {
    const th = el('th', '');
    th.scope = 'col';
    if (key === null || sort === null) {
      th.textContent = label;
    } else {
      const button = el('button', 'srv-orden', label);
      button.type = 'button';
      button.dataset.sort = key;
      button.dataset.metric = 'servers-sort';
      button.title = w.sortBy.replace('{c}', label.toLowerCase());
      th.append(button);
      if (sort.key === key) th.setAttribute('aria-sort', sort.down ? 'descending' : 'ascending');
    }
    head.append(th);
  }
  return head;
}

/** One measure of the charts view: its name, its figure in words and, when there is a whole to compare with, a bar. */
function gauge(
  label: string,
  value: string,
  share: number | null,
  core = false,
  fills = true,
): HTMLElement {
  const row = el('div', 'srv-medida');
  // The two every card draws; the rest only the charts view.
  if (core) row.dataset.core = '';
  row.append(el('span', 'srv-medida-n', label), el('span', 'srv-medida-v', value));
  if (share !== null) {
    const bar = el('span', 'srv-barra');
    const fill = el('span', '');
    const part = Math.min(1, Math.max(0, share));
    fill.style.width = `${Math.round(part * 100)}%`;
    // Only what fills up warns: all of a server's worlds running is no trouble.
    if (fills && part > 0.85) bar.dataset.warn = '';
    bar.append(fill);
    row.append(bar);
  }
  return row;
}

/** The charts view of a server: its measures as bars and its worlds as a row of squares. */
function serverChart(card: ServerCard, w: ServersWords): HTMLElement {
  const box = el('div', 'srv-graf');
  const round = (value: number): string => String(Math.round(value * 10) / 10);
  const of = (used: number, whole: number | null, unit: string): [string, number | null] =>
    whole === null
      ? [w.reserved.replace('{n}', round(used)).replace('{u}', unit), null]
      : [
          w.reservedOf
            .replace('{n}', round(used))
            .replace('{m}', round(whole))
            .replace('{u}', unit),
          whole > 0 ? used / whole : null,
        ];
  const { disk, facts: own } = card;
  box.append(
    gauge(
      w.running,
      w.runningOf.replace('{n}', String(card.running)).replace('{m}', String(card.worlds.length)),
      card.worlds.length > 0 ? card.running / card.worlds.length : null,
      true,
      false,
    ),
    disk === null
      ? gauge(w.diskUsed, w.missing, null, true)
      : gauge(
          w.diskUsed,
          ...of((disk.totalBytes - disk.freeBytes) / 1e9, disk.totalBytes / 1e9, w.gb),
          true,
        ),
    gauge(w.memory, ...of(card.reservedGb, own.ramGb, w.gb)),
    gauge(w.cpu, ...of(card.reservedCpus, own.vcores, w.cores)),
    gauge(w.people, String(card.people), null),
    gauge(w.ais, String(card.ais), null),
  );
  if (card.worlds.length > 0) {
    const map = el('div', 'srv-mapa');
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', w.worldsMap);
    for (const world of card.worlds) {
      const cell = el('span', '');
      cell.title = `${world.title} · ${w.status[world.status]}`;
      if (world.status === 'running') cell.dataset.on = '';
      map.append(cell);
    }
    box.append(map);
  }
  return box;
}

function serverCard(card: ServerCard, w: ServersWords): HTMLElement {
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.state[card.state]);
  state.dataset.state = card.state;
  const facts = el('dl', 'srv-datos');
  const gb = (bytes: number): string => String(Math.round(bytes / 1e9));
  const { facts: own, disk } = card;
  const place = [own.provider, own.country].filter((part) => part !== null).join(' · ');
  const size =
    own.model === null
      ? null
      : [
          own.model,
          own.vcores === null ? null : `${own.vcores} vCPU`,
          own.ramGb === null ? null : `${own.ramGb} GB`,
        ]
          .filter((part) => part !== null)
          .join(' · ');
  // The card is not one link: its name opens the server (and stretches over the card), its provider goes out.
  const link = el('article', 'tarjeta srv srv-servidor');
  link.dataset.search = serverSearch(card);
  const name = el('h3', '');
  const open = el('a', 'srv-abre', card.id);
  open.href = `?s=${encodeURIComponent(card.id)}`;
  open.dataset.metric = 'servers-open';
  name.append(open);
  const provider = line(w.provider, place === '' ? w.missing : place);
  if (own.providerUrl !== undefined && place !== '') {
    const out = el('a', 'srv-fuera', place);
    out.href = own.providerUrl;
    out.target = '_blank';
    out.rel = 'noopener';
    out.dataset.metric = 'servers-provider';
    provider.lastElementChild?.replaceChildren(out);
  }
  // Less than 15 % free: the line says so in words and with weight.
  const low = disk !== null && disk.freeBytes / disk.totalBytes < 0.15;
  const room =
    disk === null
      ? w.missing
      : w.diskOf.replace('{f}', gb(disk.freeBytes)).replace('{t}', gb(disk.totalBytes));
  const free = line(w.disk, low ? w.diskLow.replace('{v}', room) : room);
  if (low) free.dataset.warn = '';
  // Drawn as bars on the card; kept as words for the list.
  free.dataset.row = '';
  const runs = line(
    w.running,
    w.runningOf.replace('{n}', String(card.running)).replace('{m}', String(card.worlds.length)),
  );
  runs.dataset.row = '';
  facts.append(
    runs,
    line(w.fits, card.fits === null ? w.missing : String(card.fits)),
    line(w.people, String(card.people)),
    free,
    provider,
    line(
      w.model,
      size === null ? w.missing : own.unconfirmed ? w.unconfirmed.replace('{v}', size) : size,
    ),
    line(w.cost, costOf(card, w)),
    line(w.renews, renewalOf(card, w)),
    line(w.engine, card.engines.length > 0 ? card.engines.join(', ') : w.engineUnknown),
  );
  body.append(state, name, serverChart(card, w), facts);
  if (card.state === 'hand') body.append(el('p', 'small texto-2 srv-nota', w.handNote));
  if (card.reason !== null) body.append(el('p', 'small texto-2 srv-nota', card.reason));
  link.append(body);
  return link;
}

function worldCard(world: ServerWorld, w: ServersWords): HTMLElement {
  const card = el('article', 'tarjeta srv');
  card.dataset.search = `${world.id} ${world.title} ${world.domain}`.toLowerCase();
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.status[world.status]);
  state.dataset.state = world.status === 'running' ? 'open' : 'closed';
  const facts = el('dl', 'srv-datos');
  facts.append(line(w.people, world.people === null ? w.engineUnknown : String(world.people)));
  const enter = el('a', 'srv-enlace', w.open);
  enter.href = `https://${world.domain}/`;
  enter.target = '_blank';
  enter.rel = 'noopener';
  enter.dataset.metric = 'servers-world-open';
  body.append(
    state,
    el('h3', '', world.title),
    el('p', 'small texto-2', world.domain),
    facts,
    enter,
  );
  card.append(body);
  return card;
}

export function startServersRoom(): void {
  const room = document.querySelector<HTMLElement>('[data-servers-room]');
  const grid = document.getElementById('servers');
  const box = document.getElementById('q');
  const wordsNode = document.querySelector('[data-servers-words]');
  if (!room || !grid || !(box instanceof HTMLInputElement) || !wordsNode) return;
  const w = JSON.parse(wordsNode.textContent ?? '{}') as ServersWords;
  const note = room.querySelector<HTMLElement>('[data-servers-note]');
  const none = room.querySelector<HTMLElement>('[data-servers-none]');
  const say = (text: string | null): void => {
    if (!note) return;
    note.hidden = text === null;
    note.textContent = text ?? '';
  };

  const apply = (): void => {
    const q = box.value.trim().toLowerCase();
    let shown = 0;
    // A card and its row of the list are both counted: half of them is what is shown.
    room.querySelectorAll<HTMLElement>('[data-search]').forEach((card) => {
      const ok = !q || (card.dataset.search ?? '').includes(q);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    if (none) none.hidden = shown > 0 || grid.childElementCount === 0;
  };
  box.addEventListener('input', apply);
  box.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
  });

  const views = room.querySelector('[data-view-switch]');
  views?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-view]') : null;
    if (!button) return;
    grid.dataset.view = button.getAttribute('data-view') ?? 'grid';
    views.querySelectorAll('[data-view]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
  });

  const table = room.querySelector<HTMLTableElement>('[data-servers-table]');
  let all: readonly ServerCard[] = [];
  let sort: { key: ServerSort; down: boolean } = { key: 'id', down: false };

  const draw = (): void => {
    const cards = sortServers(all, sort.key, sort.down);
    const chosen = new URLSearchParams(location.search).get('s');
    const one = chosen === null ? undefined : cards.find((card) => card.id === chosen);
    const head = room.querySelector<HTMLElement>('[data-servers-one]');
    // The charts are of servers: inside one server the view falls back to its worlds' cards.
    const chart = room.querySelector<HTMLElement>('[data-view="chart"]');
    if (chart) chart.hidden = one !== undefined;
    grid.replaceChildren();
    const thead = el('thead', '');
    const tbody = el('tbody', '');
    if (one === undefined) {
      grid.append(...cards.map((card) => serverCard(card, w)));
      thead.append(
        tableHead(
          [
            [w.colServer, 'id'],
            [w.colState, 'state'],
            [w.running, 'running'],
            [w.people, 'people'],
            [w.disk, 'disk'],
            [w.provider, 'provider'],
            [w.model, 'model'],
            [w.cost, 'cost'],
            [w.renews, null],
          ],
          sort,
          w,
        ),
      );
      tbody.append(...cards.map((card) => serverRow(card, w)));
    } else {
      const title = document.querySelector('h1');
      if (title) title.textContent = one.id;
      const intro = document.querySelector('.cabecera .intro');
      if (intro) {
        intro.textContent = [w.state[one.state], one.state === 'hand' ? w.handNote : w.worldsOf]
          .join(' · ')
          .replace(/\.$/, '');
      }
      if (head) head.hidden = false;
      grid.append(...one.worlds.map((world) => worldCard(world, w)));
      thead.append(
        tableHead(
          [
            [w.colWorld, null],
            [w.colState, null],
            [w.people, null],
            [w.colAddress, null],
          ],
          null,
          w,
        ),
      );
      tbody.append(...one.worlds.map((world) => worldRow(world, w)));
      if (one.worlds.length === 0) say(w.noWorlds);
    }
    table?.replaceChildren(thead, tbody);
    apply();
  };

  // A click on a column puts the list in order by it; a second one turns it round.
  table?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-sort]') : null;
    if (!(button instanceof HTMLElement)) return;
    const key = button.dataset.sort as ServerSort;
    sort = { key, down: sort.key === key && !sort.down };
    draw();
    table.querySelector<HTMLElement>(`[data-sort="${key}"]`)?.focus();
  });

  say(w.reading);
  fetch('/api/admin/worlds', {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  })
    .then(async (answer) => {
      if (answer.status === 401 || answer.status === 403) {
        say(w.forbidden);
        return;
      }
      if (!answer.ok) {
        say(w.failed);
        return;
      }
      const body = (await answer.json()) as Answer;
      say(null);
      all = serverCards(body.machines, body.rows);
      draw();
    })
    .catch(() => say(w.failed));
}
