import { bindPeriod } from './calendar-period';
import { bindFile } from './calendar-file';
import { readCalendarState } from '../../lib/calendar-state';
import { localDay, localSpan } from '../../lib/calendar-local';
import { spokenName } from '../../lib/spoken-name';

/** Timed encounters are rendered on their UTC days: hang each on the reader's, with the reader's hour. */
function hangLocally(days: readonly HTMLElement[]): void {
  const chips = new Map<string, HTMLElement[]>();
  for (const day of days)
    for (const chip of day.querySelectorAll<HTMLElement>('.ev[data-start]')) {
      const id = `${chip.dataset['encEvent']} ${chip.dataset['start']}`;
      chips.set(id, [...(chips.get(id) ?? []), chip]);
    }
  for (const copies of chips.values()) {
    const [first] = copies;
    if (!first) continue;
    const { days: keys, at } = localSpan(first.dataset['start']!, first.dataset['end']!);
    const cells = keys.flatMap((key) => days.filter((day) => day.dataset['day'] === key));
    if (!cells.length) continue;
    for (const chip of copies) chip.remove();
    first.dataset['at'] = at;
    cells.forEach((cell, i) => {
      const before = [...cell.querySelectorAll<HTMLElement>('.ev[data-at]')].find(
        (other) => (other.dataset['at'] ?? '') > at,
      );
      cell.insertBefore(i ? first.cloneNode(true) : first, before ?? null);
    });
  }
}

// The grid remains the source of truth, including encounters published after render.
export function bindCalendar(root: HTMLElement): void {
  const months = Array.from(root.querySelectorAll<HTMLElement>('[data-month-page]'));
  const days = Array.from(root.querySelectorAll<HTMLElement>('td[data-day]'));
  const picker = root.querySelector<HTMLSelectElement>('[data-month-picker]');
  const previous = root.querySelector<HTMLButtonElement>('[data-month-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-month-next]');
  const today = root.querySelector<HTMLButtonElement>('[data-month-today]');
  const panel = root.querySelector<HTMLElement>('[data-day-list]');
  const caption = root.querySelector<HTMLElement>('[data-day-title]');
  const controls = root.querySelector<HTMLElement>('[data-month-controls]');
  const announce = root.querySelector<HTMLElement>('[data-month-announce]');
  if (!picker || !previous || !next || !today || !panel || !caption || !controls || !months.length)
    return;
  const lang = document.documentElement.lang || 'en';
  const fmt = new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const date = (cell: HTMLElement): Date => new Date(`${cell.dataset['day']}T00:00:00Z`);
  hangLocally(days);
  const now = localDay(new Date());
  const current = days.find((d) => d.dataset['day'] === now);
  current?.setAttribute('data-hoy', '');
  current?.setAttribute('aria-current', 'date');
  today.disabled = !current;
  const home = current ?? days[0];
  const asked = readCalendarState(location.search).day ?? history.state?.calendarDay;
  let selected = days.find((d) => d.dataset['day'] === asked) ?? home;
  if (!selected || !home) return;
  let page = -1;
  const visible = (el: HTMLElement): HTMLElement[] =>
    Array.from(el.querySelectorAll<HTMLElement>('.ev:not([hidden])'));
  const identity = (el: HTMLElement): string =>
    el instanceof HTMLAnchorElement ? el.href : `file:${el.dataset['fileId']}`;
  const period = bindPeriod(root, () => draw());
  const target = (delta: number): HTMLElement | undefined => {
    if (!selected) return undefined;
    const index = days.indexOf(selected);
    const at = index + delta * period.step();
    if (period.step() === 7 && (at < 0 || at >= days.length)) {
      const monday = index - ((date(selected).getUTCDay() + 6) % 7);
      if (delta < 0 && monday > 0) return days[0];
      if (delta > 0 && monday + 7 < days.length) return days.at(-1);
      return undefined;
    }
    return days[at];
  };
  const detail = (link: HTMLElement): HTMLElement => {
    const item =
      link instanceof HTMLAnchorElement
        ? Object.assign(document.createElement('a'), { href: link.href })
        : document.createElement('span');
    item.dataset['tone'] = link.dataset['tone'] ?? '';
    if (link.dataset['at']) item.dataset['at'] = link.dataset['at'];
    if (item instanceof HTMLAnchorElement) item.dataset['metric'] = 'calendar-ritual';
    item.textContent = link.textContent;
    const source = link.dataset['sourceName'];
    if (source) {
      const small = document.createElement('small');
      small.textContent = source;
      item.append(small);
    }
    return item;
  };
  const draw = (): void => {
    if (!selected) return;
    const month = selected.closest<HTMLElement>('[data-month-page]');
    if (!month) return;
    const turned = months.indexOf(month);
    const changed = page !== -1 && turned !== page;
    page = turned;
    months.forEach((m, i) => {
      m.hidden = i !== page;
    });
    picker.selectedIndex = page;
    previous.disabled = period.step() ? !target(-1) : page === 0;
    next.disabled = period.step() ? !target(1) : page === months.length - 1;
    // A button that just disabled itself would drop the keyboard on the page's start: hand it to the month picker.
    const held = document.activeElement;
    if ((held === previous && previous.disabled) || (held === next && next.disabled))
      picker.focus();
    // A screen reader hears the month that opened (the grid only changes what is drawn).
    if (changed && announce)
      announce.textContent = `${month.getAttribute('aria-label') ?? ''}, ${month.querySelector('[data-month-count]')?.textContent?.trim() ?? ''}`;
    period.draw(
      selected.dataset['day']!,
      (key) => {
        const cell = days.find((d) => d.dataset['day'] === key);
        return cell ? visible(cell).map(detail) : undefined;
      },
      root.dataset[period.agenda() ? 'emptyMonth' : 'emptyDay'] ?? '',
      home.dataset['day']!,
    );
    root.querySelector('[data-selected-day]')?.removeAttribute('data-selected-day');
    selected.setAttribute('data-selected-day', '');
    // One tab stop for the whole grid (the arrows move inside it), not one per day.
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-pick-day]')) {
      b.setAttribute('aria-pressed', String(b.parentElement === selected));
      b.tabIndex = b.parentElement === selected ? 0 : -1;
    }
    caption.textContent = fmt.format(date(selected));
    panel.replaceChildren();
    const entries = visible(selected);
    if (!entries.length) panel.textContent = root.dataset['emptyDay'] ?? '';
    panel.append(...entries.map(detail));
    root.dispatchEvent(new CustomEvent('calendar:drawn'));
  };
  function jump(index: number): void {
    const m = months[index];
    if (!m) return;
    selected =
      m.querySelector<HTMLElement>('a.ev:not([hidden])')?.closest<HTMLElement>('td[data-day]') ??
      m.querySelector<HTMLElement>('td[data-day]') ??
      selected;
    draw();
  }
  for (const cell of days) {
    const number = cell.querySelector<HTMLElement>('.n');
    if (!number) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'n';
    button.dataset['pickDay'] = '';
    button.dataset['metric'] = 'calendar-day';
    button.textContent = number.textContent;
    button.setAttribute('aria-label', spokenName(button.textContent ?? '', fmt.format(date(cell))));
    number.replaceWith(button);
    button.addEventListener('click', () => {
      selected = cell;
      draw();
    });
    button.addEventListener('keydown', (event) => {
      const steps: Record<string, number> = {
        ArrowRight: 1,
        ArrowLeft: -1,
        ArrowDown: 7,
        ArrowUp: -7,
      };
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        advance(event.key === 'PageDown' ? 1 : -1);
        selected?.querySelector<HTMLButtonElement>('button')?.focus();
        return;
      }
      const step = steps[event.key];
      if (!step) return;
      const target = days[days.indexOf(cell) + step];
      if (!target) return;
      event.preventDefault();
      selected = target;
      draw();
      target.querySelector<HTMLButtonElement>('button')?.focus();
    });
  }
  const advance = (delta: number): void => {
    if (!period.step()) return jump(page + delta);
    selected = target(delta) ?? selected;
    draw();
  };
  previous.addEventListener('click', () => advance(-1));
  next.addEventListener('click', () => advance(1));
  bindFile(root, days, (day) => {
    selected = day;
    draw();
  });
  picker.addEventListener('change', () => jump(picker.selectedIndex));
  today.addEventListener('click', () => {
    if (current) {
      selected = current;
      draw();
    }
  });
  const files = root.querySelector<HTMLElement>('[data-file-controls]');
  if (files) {
    root.append(files);
    files.hidden = false;
  }
  function refresh(move: boolean): void {
    const sources = new Set<string>();
    for (const link of root.querySelectorAll<HTMLElement>('td .ev')) {
      const source = link.dataset['sourceName'] ?? '';
      sources.add(source);
      link.dataset['tone'] = String(Array.from(sources).indexOf(source) % 5);
    }
    // Continue a long event across adjacent cells only when it keeps its lane.
    for (const row of root.querySelectorAll('tbody tr')) {
      let before: HTMLElement[] = [];
      for (const cell of row.querySelectorAll('td')) {
        const links = visible(cell);
        links.forEach((link, slot) => {
          const last = before[slot];
          link.removeAttribute('data-continues');
          const continues = !!last && identity(last) === identity(link);
          link.toggleAttribute('data-resumes', continues);
          if (continues) last.setAttribute('data-continues', '');
        });
        before = links;
      }
    }
    for (const m of months) {
      const n = new Set(visible(m).map(identity)).size;
      const counter = m.querySelector<HTMLElement>('[data-month-count]');
      if (counter) {
        counter.dataset['n'] = String(n);
        counter.textContent =
          n === 0
            ? (root.dataset['emptyMonth'] ?? '')
            : n === 1
              ? (root.dataset['one'] ?? '')
              : (root.dataset['many'] ?? '').replace('{n}', String(n));
      }
    }
    if (move)
      selected = root.querySelector('td .ev:not([hidden])')?.closest<HTMLElement>('td') ?? selected;
    draw();
  }
  root.addEventListener('calendar:matches', (event) =>
    refresh((event as CustomEvent<boolean>).detail),
  );
  const observer = new MutationObserver(() => refresh(false));
  for (const body of root.querySelectorAll('tbody'))
    observer.observe(body, { childList: true, subtree: true });
  controls.hidden = false;
  refresh(false);
}
