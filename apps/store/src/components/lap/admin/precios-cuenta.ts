/**
 * «What would it cost me?»: the tariff's own prices times the days, worked out
 * in the browser. No model reads the sentence: only a size named in it and the
 * days of the week it says are carried to the fields, where they can be corrected.
 */
import { fill, formatEuros } from '../../../lib/accounts';

interface CostSheet {
  readonly locale: string;
  readonly answer: string;
  readonly missing: string;
  readonly monthDays: number;
  /** By size: its name and its prices in cents a day. */
  readonly sizes: Readonly<
    Record<string, { readonly name: string; readonly running: number; readonly stopped: number }>
  >;
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The days of the week as the language says them, without the part people leave out. */
function weekDays(locale: string): string[] {
  const said = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, day) =>
    plain(
      (said.format(new Date(Date.UTC(2024, 0, 1 + day))).split('-')[0] ?? '').replace(/日$/, ''),
    ),
  );
}

export function mountCost(): void {
  const root = document.querySelector<HTMLElement>('[data-cost]');
  const sheet = root?.querySelector('[data-cost-sheet]')?.textContent;
  const form = root?.querySelector<HTMLFormElement>('form');
  const said = root?.querySelector<HTMLElement>('[data-cost-answer]');
  const story = form?.querySelector<HTMLTextAreaElement>('[name="historia"]');
  const size = form?.querySelector<HTMLSelectElement>('[name="tamano"]');
  const days = form?.querySelector<HTMLInputElement>('[name="dias"]');
  if (!root || !sheet || !form || !said || !story || !size || !days) return;
  const words = JSON.parse(sheet) as CostSheet;
  const week = weekDays(words.locale);
  days.min = '0';
  days.max = String(words.monthDays);
  days.step = '1';
  days.inputMode = 'numeric';

  const tell = (asked: boolean): void => {
    const price = words.sizes[size.value];
    const count = Number(days.value);
    const good =
      price !== undefined &&
      days.value.trim() !== '' &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= words.monthDays;
    if (!good) {
      said.textContent = asked ? words.missing : '';
      said.hidden = !asked;
      return;
    }
    const running = price.running * count;
    const stopped = price.stopped * (words.monthDays - count);
    said.textContent = fill(words.answer, {
      t: formatEuros(running + stopped, words.locale),
      r: formatEuros(running, words.locale),
      s: formatEuros(stopped, words.locale),
    });
    said.hidden = false;
  };

  let heard = '';
  /** Carries the sentence to the fields once: what is corrected by hand afterwards stays. */
  const hear = (): void => {
    const text = plain(story.value);
    if (text === heard) return;
    heard = text;
    const named = Object.entries(words.sizes).filter(([, entry]) =>
      text.includes(plain(entry.name)),
    );
    if (named.length === 1 && named[0]) size.value = named[0][0];
    const open = week.filter((day) => day !== '' && text.includes(day)).length;
    if (open > 0) days.value = String(Math.round((open * words.monthDays) / 7));
  };

  story.addEventListener('change', () => {
    hear();
    tell(false);
  });
  for (const field of [size, days]) field.addEventListener('input', () => tell(false));
  // The answer is the end of it: there is nothing to review or to save.
  root.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      hear();
      tell(true);
    },
    true,
  );
}
