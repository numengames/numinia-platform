/** The row of AI usage in the browser: asked for after the page, drawn once. */
import { leftOf, type LabMind } from '../../lib/lab-machines';

interface Words {
  readonly locale: string;
  readonly room: string;
  readonly left: string;
  readonly today: string;
  readonly worked: string;
  readonly minds: Readonly<Record<string, string>>;
  readonly unread: string;
}

function rowOf(mind: LabMind, w: Words): HTMLElement {
  const said = new Intl.NumberFormat(w.locale, { notation: 'compact', maximumFractionDigits: 1 });
  const left = leftOf(mind);
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href = `${w.room}?ver=${encodeURIComponent(mind.id)}`;
  link.dataset['metric'] = 'lab-spend-open';
  const name = document.createElement('b');
  name.textContent = w.minds[mind.id] ?? mind.name;
  const figure = document.createElement('span');
  figure.textContent = left === null ? '—' : w.left.replace('{n}', String(left));
  link.append(name, figure);
  if (left !== null) {
    const bar = document.createElement('i');
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--left', `${String(left)}%`);
    link.append(bar);
  }
  if (mind.today) {
    const today = document.createElement('small');
    const worked = w.worked
      .replace('{calls}', said.format(mind.today.calls))
      .replace('{tokens}', said.format(mind.today.written));
    today.textContent = `${w.today}: ${worked}`;
    link.append(today);
  }
  row.append(link);
  return row;
}

export function mountSpend(): void {
  const root = document.querySelector<HTMLElement>('[data-lab-spend]');
  const list = root?.querySelector('[data-spend-list]');
  const note = root?.querySelector('[data-spend-note]');
  if (!root || !list || !note) return;
  const w = JSON.parse(root.dataset['words'] ?? '{}') as Words;
  void fetch('/api/admin/lab?view=spend', { cache: 'no-store' })
    .then(async (response) => (response.ok ? ((await response.json()) as LabMind[]) : []))
    .catch((): LabMind[] => [])
    .then((minds) => {
      // An AI with no figure and no work today says nothing here; Infrastructure still lists it.
      const told = minds.filter((mind) => leftOf(mind) !== null || (mind.today?.calls ?? 0) > 0);
      list.replaceChildren(...told.map((mind) => rowOf(mind, w)));
      note.textContent = told.length > 0 ? '' : w.unread;
    });
}
