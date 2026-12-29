/** «Missions» in the browser: the search of the whole book, and the calendar of done ones by month. */
import type { MissionState } from '../../lib/lab-missions';
import type { LabDone, LabFound } from '../../lib/lab-today';
import type { ItemPath } from '../piezas/tipos';
import { addItems, refreshList } from '../piezas/lista-cliente';

const LIST = 'lab-missions';
const PAUSE_MS = 300;
const DAY = 24 * 60 * 60 * 1000;

interface Words {
  readonly paths: Readonly<Partial<Record<MissionState, ItemPath>>>;
  readonly openStates: readonly string[];
  readonly done: number;
  readonly closedHead: string;
  readonly lastOrb: { readonly name: string; readonly href: string; readonly word: string } | null;
  readonly room: string;
  readonly states: Readonly<Record<MissionState, string>>;
  readonly areas: Readonly<Record<string, string>>;
  readonly areaIds: readonly string[];
  readonly state: string;
  readonly one: string;
  readonly many: string;
  readonly none: string;
  readonly unread: string;
}

async function ask<T>(query: string): Promise<T[]> {
  const response = await fetch(`/api/admin/lab?${query}`, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T[];
}

const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);
/** Today in this browser's own calendar. */
const localToday = (): string => new Intl.DateTimeFormat('en-CA').format(new Date());

export function mountMissions(): void {
  const root = document.querySelector<HTMLElement>('[data-lab-missions]');
  const list = document.getElementById(LIST);
  const month = root?.querySelector<HTMLElement>('[data-done-month]');
  const panel = month?.closest<HTMLElement>('[data-list-panel]');
  if (!root || !list || !month || !panel) return;
  const w = JSON.parse(root.dataset['words'] ?? '{}') as Words;
  const locale = root.dataset['lang'];
  const find = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
  const say = (selector: string, text: string): void => {
    const node = find(selector);
    if (node && node.textContent !== text) node.textContent = text;
  };

  // --- the calendar -------------------------------------------------------
  const today = localToday();
  const kept = new Map<string, LabDone[]>();
  let at = today.slice(0, 7);
  let chosen = '';
  let query = '';
  let areas: readonly string[] = [];
  let shown: LabDone[] = [];

  const written = (day: string, options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
      new Date(`${day}T00:00Z`),
    );
  const count = (n: number): string =>
    n === 0 ? w.none : n === 1 ? w.one : w.many.replace('{n}', String(n));
  const doneOn = (day: string): LabDone[] => shown.filter((item) => item.day === day);

  function drawDay(): void {
    const items = doneOn(chosen);
    say('[data-day-name]', chosen ? written(chosen, { weekday: 'long', day: 'numeric' }) : '');
    say('[data-day-count]', count(items.length));
    find('[data-day-missions]')?.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = `${w.room}?mision=${encodeURIComponent(item.id)}`;
        link.dataset['metric'] = 'lab-missions-day-open';
        const area = document.createElement('small');
        area.textContent = item.area === null ? '—' : (w.areas[item.area] ?? item.area);
        const title = document.createElement('b');
        title.textContent = item.title;
        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '›';
        link.append(area, title, arrow);
        row.append(link);
        return row;
      }),
    );
  }

  function cellOf(day: string): HTMLElement {
    const cell = document.createElement('td');
    if (!day.startsWith(at)) {
      cell.className = 'fuera';
      return cell;
    }
    const n = doneOn(day).length;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'n';
    button.textContent = String(Number(day.slice(8)));
    button.dataset['day'] = day;
    button.dataset['metric'] = 'lab-missions-day';
    button.setAttribute('aria-pressed', String(day === chosen));
    const spoken = written(day, { day: 'numeric', month: 'long' });
    button.setAttribute('aria-label', n ? `${spoken}, ${count(n)}` : spoken);
    cell.append(button);
    if (n) {
      const total = document.createElement('span');
      total.className = 'cuenta';
      total.setAttribute('aria-hidden', 'true');
      total.textContent = String(n);
      cell.append(total);
    }
    cell.toggleAttribute('data-hoy', day === today);
    cell.toggleAttribute('data-selected-day', day === chosen);
    return cell;
  }

  function draw(): void {
    say('[data-month-name]', written(`${at}-01`, { month: 'long', year: 'numeric' }));
    const first = Date.parse(`${at}-01T00:00Z`);
    // Weeks start on Monday.
    let day = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
    const weeks: HTMLElement[] = [];
    do {
      const week = document.createElement('tr');
      for (let n = 0; n < 7; n += 1, day += DAY) week.append(cellOf(dayOf(day)));
      weeks.push(week);
    } while (dayOf(day).startsWith(at));
    find('[data-month-days]')?.replaceChildren(...weeks);
    drawDay();
  }

  /** Reads the month on screen, once per words asked for. */
  async function showMonth(): Promise<void> {
    const key = `${at}|${query}`;
    let items = kept.get(key);
    if (!items) {
      shown = [];
      draw();
      try {
        items = await ask<LabDone>(`view=done&month=${at}&q=${encodeURIComponent(query)}`);
      } catch {
        if (key === `${at}|${query}`) say('[data-missions-note]', w.unread);
        return;
      }
      kept.set(key, items);
      if (key !== `${at}|${query}`) return;
      say('[data-missions-note]', '');
    }
    shown = items.filter(
      (item) => areas.length === 0 || (item.area !== null && areas.includes(item.area)),
    );
    // Opens on the newest day with something; the day chosen by hand stays while it is in the month.
    if (!chosen.startsWith(at)) chosen = shown[0]?.day ?? '';
    draw();
    recount();
  }

  month.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const day = target?.closest<HTMLElement>('[data-day]')?.dataset['day'];
    const step = target?.closest<HTMLElement>('[data-step]')?.dataset['step'];
    if (day) {
      chosen = day;
      draw();
      month.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    } else if (step) {
      const [year = 0, number = 1] = at.split('-').map(Number);
      at =
        step === '0'
          ? today.slice(0, 7)
          : dayOf(Date.UTC(year, number - 1 + Number(step), 1)).slice(0, 7);
      if (step === '0') chosen = today;
      void showMonth();
    }
  });

  // --- open or closed -------------------------------------------------------
  const toolbar = document.querySelector<HTMLElement>(`[data-list-toolbar="${LIST}"]`);
  const press = (selector: string): void =>
    toolbar?.querySelector<HTMLButtonElement>(selector)?.click();
  const isClosed = (): boolean =>
    toolbar?.querySelector('[data-scope="mine"]')?.getAttribute('aria-pressed') === 'true';
  const door = find('[data-discover-item]');
  const phrase = find('[data-cab-phrase]');
  const own = {
    phrase: phrase?.textContent ?? '',
    href: door?.getAttribute('href') ?? '',
    name: door?.dataset['ayuda'] ?? '',
    word: find('[data-orb-word]')?.textContent ?? '',
  };
  let closed: boolean | undefined;
  /** The head, the sphere, the filters and the views follow the side chosen. */
  function side(): void {
    const now = isClosed();
    if (now === closed) return;
    const started = closed !== undefined;
    closed = now;
    root?.toggleAttribute('data-closed', now);
    if (phrase) phrase.textContent = now ? w.closedHead : own.phrase;
    const orb = now && w.lastOrb ? w.lastOrb : own;
    if (door) {
      door.setAttribute('href', orb.href);
      door.dataset['ayuda'] = orb.name;
      const name = door.querySelector('strong');
      if (name) name.textContent = orb.name;
      const spoken = door.querySelector('.sr-solo');
      if (spoken) spoken.textContent = orb.word;
      say('[data-orb-word]', orb.word);
      document.dispatchEvent(new CustomEvent('ayuda:refrescar'));
    }
    const states = toolbar?.querySelector('.lt-groups fieldset');
    if (states instanceof HTMLElement) states.hidden = now;
    if (now)
      for (const id of w.openStates) {
        const chip = toolbar?.querySelector<HTMLElement>(`[data-remove="${id}"]`);
        if (chip && !chip.hidden) chip.click();
      }
    if (started && now) press('[data-layout="month"]');
    else if (!now && !panel?.hidden) press('[data-layout="grid"]');
  }
  find('[data-see-closed]')?.addEventListener('click', () => press('[data-scope="mine"]'));

  // --- the search of the whole book ---------------------------------------
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function search(words: string): Promise<void> {
    for (const row of list?.querySelectorAll(':scope > [data-found]') ?? []) row.remove();
    refreshList(LIST);
    if (words.length < 2) return;
    try {
      const found = await ask<LabFound>(`view=book&q=${encodeURIComponent(words)}`);
      if (words !== query) return;
      const before = new Set([...(list?.children ?? [])]);
      addItems(
        LIST,
        found.flatMap((item) => {
          if (item.mission === null || item.state === undefined) return [];
          const state = w.states[item.state];
          const path = w.paths[item.state];
          return [
            {
              id: item.mission,
              name: item.name,
              href: `${w.room}?mision=${encodeURIComponent(item.mission)}`,
              text: item.text,
              top: [{ icono: 'file-text' as const, etiqueta: w.state, valor: state }],
              path,
              mineOnly: item.state === 'done' || item.state === 'closed',
              cells: { path: path && { text: path.label, sort: path.stage }, state },
              filters: [item.state, ...(item.area ? [item.area] : [])],
              // The server already matched it: the list must not drop it for an accent.
              search: `${words} ${item.name} ${item.text}`,
            },
          ];
        }),
      );
      for (const row of list?.children ?? [])
        if (!before.has(row)) row.setAttribute('data-found', '');
      say('[data-missions-note]', '');
    } catch {
      if (words === query) say('[data-missions-note]', w.unread);
    }
  }

  // On the closed side the bar counts every closed one, not only those in the page.
  const bar = toolbar?.querySelector<HTMLElement>('[data-recount]');
  const recount = (): void => {
    if (!bar || !isClosed()) return;
    const n = panel.hidden
      ? list.querySelectorAll(':scope > [data-id]:not([hidden])').length
      : shown.length;
    const text = (bar.dataset['recount'] ?? '')
      .replace('{n}', String(n))
      .replace('{total}', String(w.done));
    if (bar.textContent !== text) bar.textContent = text;
  };
  if (bar)
    new MutationObserver(recount).observe(bar, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  const viewed = (): void => {
    const recent = find('[data-missions-recent]');
    if (recent) recent.hidden = !panel.hidden || !isClosed();
    recount();
    if (panel.hidden) return;
    void showMonth();
  };
  new MutationObserver(viewed).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  list.addEventListener('list:render', (event) => {
    const detail = (
      event as CustomEvent<{
        query?: string;
        filters?: readonly string[];
      } | null>
    ).detail;
    side();
    const recent = find('[data-missions-recent]');
    if (recent) recent.hidden = !panel.hidden || !isClosed();
    const asked = (detail?.query ?? '').trim();
    const nextAreas = (detail?.filters ?? []).filter((id) => w.areaIds.includes(id));
    const changed = asked !== query || nextAreas.join() !== areas.join();
    areas = nextAreas;
    if (asked !== query) {
      query = asked;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void search(asked);
        if (!panel.hidden) void showMonth();
      }, PAUSE_MS);
    } else if (changed && !panel.hidden) void showMonth();
  });
  window.addEventListener('load', () => {
    // An address of the calendar is an address of the closed ones.
    if (!panel.hidden && !isClosed()) press('[data-scope="mine"]');
    refreshList(LIST);
    viewed();
  });
}
