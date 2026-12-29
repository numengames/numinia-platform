/**
 * The view and the month a reader picked (2026-12-12), kept in the address so
 * a reload, the back button and a return from a card land on the same screen.
 * Only navigation lives there (`?vista=mes&mes=2026-12`): nothing personal,
 * nothing stored. A value that is not one of the page's own is ignored, so a
 * hand-made or stale address opens the first view and today's month.
 */

export const VIEW_PARAM = 'vista';
export const MONTH_PARAM = 'mes';

/** The grid is the first view and carries no parameter. */
export const DEFAULT_VIEW = 'grid';

const URL_VIEWS: Readonly<Record<string, string>> = { lista: 'list', mes: 'month' };

/** The view named by the address, when this page offers it. */
export function viewFromSearch(search: string, offered: readonly string[]): string | undefined {
  const word = new URLSearchParams(search).get(VIEW_PARAM);
  const view = word === null ? undefined : URL_VIEWS[word];
  return view !== undefined && offered.includes(view) ? view : undefined;
}

/** The month (`YYYY-MM`) named by the address, when the page has built it. */
export function monthFromSearch(search: string, built: readonly string[]): string | undefined {
  const month = new URLSearchParams(search).get(MONTH_PARAM);
  return month !== null && built.includes(month) ? month : undefined;
}

/**
 * The address with the choice written in. The default view and today's month
 * leave no trace, so a first visit keeps its clean address.
 */
export function withChoice(
  search: string,
  choice: { view?: string | undefined; month?: string | undefined },
  todayMonth: string,
): string {
  const params = new URLSearchParams(search);
  if ('view' in choice) {
    const word = Object.keys(URL_VIEWS).find((key) => URL_VIEWS[key] === choice.view);
    if (word === undefined) params.delete(VIEW_PARAM);
    else params.set(VIEW_PARAM, word);
  }
  if ('month' in choice) {
    if (choice.month === undefined || choice.month === todayMonth) params.delete(MONTH_PARAM);
    else params.set(MONTH_PARAM, choice.month);
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}
