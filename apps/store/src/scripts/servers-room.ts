/**
 * The servers room, in the browser: it reads what the worlds room reads
 * (GET /api/admin/worlds, which only an Oracle passes), groups the worlds
 * by server (lib/servers.ts) and draws either every server as a card or,
 * with `?s=<server>`, one server and the worlds on it. The search box
 * filters whatever is drawn; the switch draws the servers as a grid, a
 * list or charts. A figure the fleet does not say is not drawn. Nothing
 * here acts on a machine. Text is only ever set as text.
 */
import type { ServersWords } from '../i18n/servers';
import {
  diskLow,
  serverCards,
  serverScale,
  serverSearch,
  share,
  type ServerCard,
  type ServerScale,
  type ServerWorld,
} from '../lib/servers';
import { fill, listedRows, type MachineSummary, type WorldRow } from '../lib/worlds';

interface Answer {
  readonly machines?: readonly MachineSummary[];
  readonly rows?: readonly WorldRow[];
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

const round = (value: number): string => String(Math.round(value * 10) / 10);
const gigabytes = (bytes: number): string => String(Math.round(bytes / 1e9));

/** One measure: its name, its figure in words and, when there is a whole to compare with, a bar. */
function gauge(
  label: string,
  value: string,
  part: number | null,
  options: { readonly core?: boolean; readonly warn?: boolean } = {},
): HTMLElement {
  const row = el('div', 'srv-medida');
  // The two every card draws; the rest only the charts view.
  if (options.core === true) row.dataset['core'] = '';
  row.append(el('span', 'srv-medida-n', label), el('span', 'srv-medida-v', value));
  if (part !== null) {
    const bar = el('span', 'srv-barra');
    const inside = el('span', '');
    inside.style.width = `${Math.round(part * 100)}%`;
    if (options.warn === true) bar.dataset['warn'] = '';
    bar.append(inside);
    row.append(bar);
  }
  return row;
}

/** The measures of a server, as bars where there is a whole to compare with and as figures where there is not. */
function serverGauges(card: ServerCard, scale: ServerScale, w: ServersWords): HTMLElement {
  const box = el('div', 'srv-graf');
  const { disk } = card;
  if (card.worlds.length > 0) {
    box.append(
      gauge(
        w.running,
        fill(w.runningOf, { n: card.running, m: card.worlds.length }),
        share(card.running, card.worlds.length),
        { core: true },
      ),
    );
  }
  if (disk !== null) {
    const used = disk.totalBytes - disk.freeBytes;
    box.append(
      gauge(
        w.diskUsed,
        fill(w.diskUsedOf, { n: gigabytes(used), m: gigabytes(disk.totalBytes) }),
        share(used, disk.totalBytes),
        { core: true, warn: diskLow(disk) },
      ),
    );
  }
  // A door that does not answer says nothing of who is inside or what runs: no figure, not a zero.
  if (card.state !== 'closed') {
    box.append(
      gauge(
        w.memory,
        fill(w.amount, { n: round(card.reservedGb), u: w.gb }),
        share(card.reservedGb, scale.reservedGb),
      ),
      gauge(
        w.cpu,
        fill(w.amount, { n: round(card.reservedCpus), u: w.cores }),
        share(card.reservedCpus, scale.reservedCpus),
      ),
      gauge(w.people, String(card.people), share(card.people, scale.people)),
      gauge(w.ais, String(card.ais), share(card.ais, scale.ais)),
    );
  }
  return box;
}

/** A row of squares, one per world: filled when it is running, hollow when it is not. */
function worldsMap(card: ServerCard, w: ServersWords): HTMLElement {
  const map = el('div', 'srv-mapa');
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', w.worldsMap);
  for (const world of card.worlds) {
    const cell = el('span', '');
    cell.title = `${world.title} · ${w.status[world.status]}`;
    if (world.status === 'running') cell.dataset['on'] = '';
    map.append(cell);
  }
  return map;
}

function serverCard(card: ServerCard, scale: ServerScale, w: ServersWords): HTMLElement {
  const link = el('a', 'tarjeta srv');
  link.href = `?s=${encodeURIComponent(card.id)}`;
  link.dataset['search'] = serverSearch(card);
  link.dataset['metric'] = 'servers-open';
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.state[card.state]);
  state.dataset['state'] = card.state;
  const facts = el('dl', 'srv-datos');
  // The list says in words what the grid draws as bars.
  if (card.worlds.length > 0) {
    const runs = line(w.running, fill(w.runningOf, { n: card.running, m: card.worlds.length }));
    runs.dataset['row'] = '';
    facts.append(runs);
  }
  if (card.disk !== null) {
    const room = fill(w.diskOf, {
      f: gigabytes(card.disk.freeBytes),
      t: gigabytes(card.disk.totalBytes),
    });
    const free = line(w.diskFree, diskLow(card.disk) ? fill(w.diskLow, { v: room }) : room);
    free.dataset['row'] = '';
    facts.append(free);
  }
  if (card.state !== 'closed') facts.append(line(w.people, String(card.people)));
  if (card.provider !== null) facts.append(line(w.provider, card.provider));
  facts.append(line(w.engine, card.engines.length > 0 ? card.engines.join(', ') : w.engineUnknown));
  body.append(state, el('h3', '', card.id), serverGauges(card, scale, w));
  if (card.worlds.length > 0) body.append(worldsMap(card, w));
  body.append(facts);
  if (card.state === 'hand') body.append(el('p', 'small texto-2 srv-nota', w.handNote));
  if (card.reason !== null) body.append(el('p', 'small texto-2 srv-nota', card.reason));
  link.append(body);
  return link;
}

function worldCard(world: ServerWorld, w: ServersWords): HTMLElement {
  const card = el('article', 'tarjeta srv');
  card.dataset['search'] = `${world.id} ${world.title} ${world.domain}`.toLowerCase();
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.status[world.status]);
  state.dataset['state'] = world.status === 'running' ? 'open' : 'closed';
  const facts = el('dl', 'srv-datos');
  facts.append(line(w.people, world.people === null ? w.engineUnknown : String(world.people)));
  const enter = el('a', 'srv-enlace', w.open);
  enter.href = `https://${world.domain}/`;
  enter.target = '_blank';
  enter.rel = 'noopener';
  enter.dataset['metric'] = 'servers-world-open';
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
  const box = document.getElementById('servers-q');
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
  // Refused: the door alone, as every house room says it — no search, no list, no promise of one.
  const refuse = (): void => {
    room.dataset['state'] = 'forbidden';
    say(null);
    const card = el('div', 'tarjeta refuso');
    card.setAttribute('role', 'note');
    const title = el('p', '');
    title.append(el('strong', '', w.forbidden));
    card.append(title, el('p', '', w.forbiddenNote));
    room.append(card);
  };

  const apply = (): void => {
    const q = box.value.trim().toLowerCase();
    let shown = 0;
    grid.querySelectorAll<HTMLElement>('[data-search]').forEach((card) => {
      const ok = !q || (card.dataset['search'] ?? '').includes(q);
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
  const setView = (name: string): void => {
    grid.dataset['view'] = name;
    views?.querySelectorAll('[data-view]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other.getAttribute('data-view') === name));
    });
  };
  views?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-view]') : null;
    if (button) setView(button.getAttribute('data-view') ?? 'grid');
  });

  const draw = (cards: readonly ServerCard[]): void => {
    const chosen = new URLSearchParams(location.search).get('s');
    const one = chosen === null ? undefined : cards.find((card) => card.id === chosen);
    const head = room.querySelector<HTMLElement>('[data-servers-one]');
    // The charts are of servers: inside one server the view falls back to its worlds' cards.
    const chart = room.querySelector<HTMLElement>('[data-view="chart"]');
    if (chart) chart.hidden = one !== undefined;
    grid.replaceChildren();
    if (one === undefined) {
      const scale = serverScale(cards);
      grid.append(...cards.map((card) => serverCard(card, scale, w)));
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
      if (grid.dataset['view'] === 'chart') setView('grid');
      grid.append(...one.worlds.map((world) => worldCard(world, w)));
      if (one.worlds.length === 0) say(w.noWorlds);
    }
    apply();
  };

  say(w.reading);
  room.dataset['state'] = 'loading';
  fetch('/api/admin/worlds', {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  })
    .then(async (answer) => {
      if (answer.status === 401 || answer.status === 403) {
        refuse();
        return;
      }
      if (!answer.ok) {
        room.dataset['state'] = 'failed';
        say(w.failed);
        return;
      }
      const body = (await answer.json()) as Answer;
      room.dataset['state'] = 'ready';
      say(null);
      draw(serverCards(body.machines ?? [], listedRows(body.rows ?? [])));
    })
    .catch(() => {
      room.dataset['state'] = 'failed';
      say(w.failed);
    });
}
