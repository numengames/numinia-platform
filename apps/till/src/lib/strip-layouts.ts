/**
 * The strip of each person (2026-12-03), the pure part: the order of the
 * squares of their communities and the folders they keep some in, as
 * numinia.com sends it — read as untrusted, and the words of its refusals.
 * Pure — no database. A malformed layout is a problem in words, never a throw.
 */

/** The most squares one strip keeps, folders' squares included. */
export const STRIP_KEYS_MAX = 200;

/** The longest name a folder takes. */
export const STRIP_FOLDER_NAME_MAX = 40;

/** A folder of squares: its id, its name (empty: none given) and its squares, first to last. */
export interface StripFolder {
  readonly folder: string;
  readonly name: string;
  readonly items: readonly string[];
}

/** One entry of the strip: a square (an account id) or a folder. */
export type StripEntry = string | StripFolder;

export const STRIP_LAYOUT_PROBLEMS = {
  layout: `layout must be a list of account ids and { folder, name, items }: each square once, ${STRIP_KEYS_MAX} at most, a folder name of 0 to ${STRIP_FOLDER_NAME_MAX} characters and 1 or more squares`,
} as const;

const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const FOLDER_ID = /^f-[a-z0-9]{1,16}$/;
// eslint-disable-next-line no-control-regex -- deliberately matches control characters to reject them
const CONTROL_CHAR = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readFolderName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name.length > STRIP_FOLDER_NAME_MAX || CONTROL_CHAR.test(name) ? undefined : name;
}

/** A strip layout, or undefined when any entry is out of shape or a square comes twice. */
export function readStripLayout(value: unknown): readonly StripEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const folders = new Set<string>();
  const square = (key: unknown): key is string => {
    if (typeof key !== 'string' || !ACCOUNT_ID.test(key) || seen.has(key)) return false;
    seen.add(key);
    return seen.size <= STRIP_KEYS_MAX;
  };
  const layout: StripEntry[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      if (!square(entry)) return undefined;
      layout.push(entry);
      continue;
    }
    if (!isRecord(entry)) return undefined;
    const { folder, items } = entry;
    const name = readFolderName(entry['name']);
    if (typeof folder !== 'string' || !FOLDER_ID.test(folder) || folders.has(folder)) {
      return undefined;
    }
    if (name === undefined || !Array.isArray(items) || items.length < 1) return undefined;
    if (!items.every(square)) return undefined;
    folders.add(folder);
    layout.push({ folder, name, items: [...(items as string[])] });
  }
  return layout;
}
