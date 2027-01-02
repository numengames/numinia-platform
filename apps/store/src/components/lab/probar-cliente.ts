/** The month of the tests follows the list: same search, same filters. The chosen day's cards sit below. */

interface Badge {
  readonly id: string;
  readonly tag: string;
  readonly name: string;
}

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** A copy of a row's card. Its ids get a suffix: the original stays in the page, hidden. */
function cardOf(row: HTMLElement): Node {
  const copy = row.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-id');
  copy.querySelector('.pz-fila')?.remove();
  const ids = [...copy.querySelectorAll('[id]')].map((node) => node.id);
  for (const node of copy.querySelectorAll('*')) {
    for (const { name, value } of [...node.attributes]) {
      let next = value;
      for (const id of ids) {
        if (name === 'id' && next === id) next = `${id}-day`;
        else if (next === `#${id}`) next = `#${id}-day`;
        else next = next.replaceAll(`url(#${id})`, `url(#${id}-day)`);
      }
      if (next !== value) node.setAttribute(name, next);
    }
  }
  return copy;
}

export function mountTests(): void {
  const root = document.querySelector<HTMLElement>('[data-lab-tests]');
  const list = document.getElementById('lab-tests');
  const month = root?.querySelector<HTMLElement>('[data-test-month]');
  if (!root || !list || !month) return;
  const find = (selector: string): HTMLElement | null => month.querySelector(selector);
  const locale = root.dataset['lang'];
  const badges = JSON.parse(month.dataset['badges'] ?? '[]') as Badge[];
  const today = dayOf(Date.now());
  let days = new Map<string, HTMLElement[]>();
  let chosen = '';
  let at = today.slice(0, 7);

  const say = (selector: string, words: string): void => {
    const node = find(selector);
    if (node) node.textContent = words;
  };
  const count = (n: number): string =>
    n === 1
      ? (month.dataset['one'] ?? '')
      : (month.dataset['many'] ?? '').replace('{n}', String(n));
  const written = (day: string, options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
      new Date(`${day}T00:00Z`),
    );
  /** The devices used in a day's rows, in the badges' order. */
  const usedIn = (rows: readonly HTMLElement[]): Badge[] =>
    badges.filter(({ id }) => rows.some((row) => row.dataset['filters']?.split(' ').includes(id)));

  function drawDay(): void {
    const rows = days.get(chosen) ?? [];
    say('[data-day-name]', chosen ? written(chosen, { weekday: 'long', day: 'numeric' }) : '');
    say('[data-day-count]', rows.length ? count(rows.length) : (month?.dataset['none'] ?? ''));
    find('[data-day-cards]')?.replaceChildren(...rows.map(cardOf));
  }

  function cellOf(day: string): HTMLElement {
    const cell = document.createElement('td');
    if (!day.startsWith(at)) {
      cell.className = 'fuera';
      return cell;
    }
    const those = days.get(day) ?? [];
    const rows = those.length;
    const used = usedIn(those);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'n';
    button.textContent = String(Number(day.slice(8)));
    button.dataset['day'] = day;
    button.dataset['metric'] = 'lab-tests-day';
    button.setAttribute('aria-pressed', String(day === chosen));
    const spoken = written(day, { day: 'numeric', month: 'long' });
    const told = rows ? [spoken, count(rows), ...used.map(({ name }) => name)] : [spoken];
    button.setAttribute('aria-label', told.join(', '));
    cell.append(button);
    if (rows) {
      const total = document.createElement('span');
      total.className = 'cuenta';
      total.setAttribute('aria-hidden', 'true');
      total.textContent = String(rows);
      cell.append(total);
    }
    if (used.length) {
      const marks = document.createElement('span');
      marks.className = 'mes-fichas';
      // The day's own button says them.
      marks.setAttribute('aria-hidden', 'true');
      marks.append(
        ...used.map(({ tag, name }) => {
          const mark = document.createElement('b');
          mark.className = 'mes-ficha';
          mark.textContent = tag;
          mark.title = name;
          return mark;
        }),
      );
      cell.append(marks);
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

  month.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const day = target?.closest<HTMLElement>('[data-day]')?.dataset['day'];
    const step = target?.closest<HTMLElement>('[data-step]')?.dataset['step'];
    if (day) {
      chosen = day;
      draw();
      find(`[data-day="${day}"]`)?.focus();
    } else if (step === '0') {
      chosen = today;
      at = today.slice(0, 7);
      draw();
    } else if (step) {
      const [year = 0, number = 1] = at.split('-').map(Number);
      at = dayOf(Date.UTC(year, number - 1 + Number(step), 1)).slice(0, 7);
      draw();
    }
  });

  list.addEventListener('list:render', (event) => {
    const { filters } = (event as CustomEvent<{ filters: readonly string[] }>).detail;
    // Findings and tests are two lists: the page is asked for the other one.
    if (filters.includes('finding') !== root.hasAttribute('data-findings')) {
      // The list writes its address after telling.
      setTimeout(() => location.reload());
      return;
    }
    days = new Map();
    for (const row of list.querySelectorAll<HTMLElement>(':scope > [data-id]')) {
      const when = Number(row.dataset['sortWhen']);
      if (row.hidden || !when) continue;
      const day = dayOf(when);
      days.set(day, [...(days.get(day) ?? []), row]);
    }
    // Opens on the newest day with something; a search that empties the day moves on.
    if (!days.has(chosen)) {
      chosen = [...days.keys()].sort().at(-1) ?? chosen;
      if (chosen) at = chosen.slice(0, 7);
    }
    draw();
  });
  queueMicrotask(() => list.dispatchEvent(new Event('list:refresh')));
  window.addEventListener('load', () => list.dispatchEvent(new Event('list:refresh')));
}
