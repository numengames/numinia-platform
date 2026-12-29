export interface ListRow {
  readonly text: string;
  readonly filters: readonly string[];
}

const plain = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Count each option against the other groups, so a second choice can broaden a group. */
export function narrowList(
  rows: readonly ListRow[],
  groups: readonly (readonly string[])[],
  query: string,
  filters: readonly string[],
  words = false,
) {
  const needle = plain(query.trim());
  const terms = words ? needle.split(/\s+/) : [needle];
  const active = groups.filter((group) => group.some((id) => filters.includes(id)));
  const counts = new Map(groups.flat().map((id) => [id, 0]));
  const matches = rows.map((row) => {
    const text = plain(row.text);
    if (!terms.every((term) => text.includes(term))) return false;
    const missing = active.filter(
      (group) => !group.some((id) => filters.includes(id) && row.filters.includes(id)),
    );
    for (const group of groups) {
      if (missing.every((other) => other === group)) {
        for (const id of group)
          if (row.filters.includes(id)) counts.set(id, (counts.get(id) as number) + 1);
      }
    }
    return missing.length === 0;
  });
  return { matches, shown: matches.filter(Boolean).length, active: active.length, counts };
}

export interface ListState {
  query: string;
  filters: readonly string[];
  /** Empty preserves the page's original ranking; a minus sign reverses a column. */
  sort: string;
}

export function readList(
  params: URLSearchParams,
  groups: readonly (readonly string[])[],
  keys: readonly string[],
): ListState {
  const sort = params.get('sort') ?? '';
  const requested = params.getAll('filter');
  return {
    query: params.get('q') ?? '',
    filters: groups.flat().filter((id) => requested.includes(id)),
    sort: keys.includes(sort.replace(/^-/, '')) ? sort : '',
  };
}

export function writeList(params: URLSearchParams, state: ListState): void {
  for (const key of ['filter', 'q', 'sort']) params.delete(key);
  if (state.query) params.set('q', state.query);
  if (state.sort) params.set('sort', state.sort);
  for (const id of state.filters) params.append('filter', id);
}
