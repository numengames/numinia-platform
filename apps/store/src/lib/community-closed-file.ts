/**
 * `closed.json` (D-131, LOCAL TRIAL ONLY): what the local twin remembers of the communities it
 * closed, next to the register (`src/content/communities/`). The house's editor writes it
 * (pages/api/admin/community-file.ts) and the fixture desk reads it back when the server starts,
 * so a restart does not bring a closed community back. The file never reaches a built site and
 * is not committed. The shape is community-closure.ts `ClosedEntry`; Node's `fs` is imported
 * when used, so the file costs a built site nothing.
 */

import { readClosedEntries, type ClosedEntry } from './community-closure';

const FILE = 'closed.json';

/** The entries on file in `dir`; none when the file is absent or is not JSON. */
export async function readClosedFile(dir: string): Promise<Record<string, ClosedEntry>> {
  const [{ readFile }, { join }] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
  ]);
  const raw: unknown = await readFile(join(dir, FILE), 'utf8')
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => ({}));
  return readClosedEntries(raw);
}

/** Writes the entries in `dir`, sorted by id; no entries, no file. */
export async function writeClosedFile(
  dir: string,
  all: Readonly<Record<string, ClosedEntry>>,
): Promise<void> {
  const [{ unlink, writeFile }, { join }] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
  ]);
  const file = join(dir, FILE);
  if (Object.keys(all).length === 0) {
    await unlink(file).catch(() => undefined);
    return;
  }
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(file, `${JSON.stringify(sorted, null, 2)}\n`);
}
