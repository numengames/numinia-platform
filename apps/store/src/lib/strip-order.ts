/**
 * The strip's own order (2026-12-03): each person sorts the squares of their
 * communities by dragging them (or Alt+↑/↓ on a focused square), and keeps
 * some in folders (drop a square on another one), as a chat app's server
 * folders. The layout follows the account (the till's
 * `wallet_strip_layouts`, lib/strip-layout.ts); this browser keeps a copy so
 * the strip paints in its order before the till answers.
 *
 * Pure: the layout read as untrusted (the till's own rules,
 * apps/till/src/lib/strip-layouts.ts), laid over the squares the person has
 * today, and tidied after a change.
 */

/** Where this browser keeps its copy of the layout. */
export const STRIP_ORDER_KEY = 'numinia-strip-order';

/** The most squares one strip keeps, folders' squares included (the till's bound). */
export const STRIP_KEYS_MAX = 200;

/** The longest name a folder takes (the till's bound). */
export const STRIP_FOLDER_NAME_MAX = 40;

/** A folder of squares: its id, its name (empty: none given) and its squares, first to last. */
export interface StripFolder {
  readonly folder: string;
  readonly name: string;
  readonly items: readonly string[];
}

/** One entry of the strip: a square (an account id) or a folder. */
export type StripEntry = string | StripFolder;

const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const FOLDER_ID = /^f-[a-z0-9]{1,16}$/;
// eslint-disable-next-line no-control-regex -- deliberately matches control characters to reject them
const CONTROL_CHAR = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A folder name as typed: control characters dropped, trimmed, cut to the bound. */
export function cleanFolderName(value: string): string {
  return [...value]
    .filter((char) => !CONTROL_CHAR.test(char))
    .join('')
    .trim()
    .slice(0, STRIP_FOLDER_NAME_MAX)
    .trim();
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
    const { folder, name, items } = entry;
    if (typeof folder !== 'string' || !FOLDER_ID.test(folder) || folders.has(folder)) {
      return undefined;
    }
    if (typeof name !== 'string' || cleanFolderName(name) !== name) return undefined;
    if (!Array.isArray(items) || items.length < 1 || !items.every(square)) return undefined;
    folders.add(folder);
    layout.push({ folder, name, items: [...(items as string[])] });
  }
  return layout;
}

/** The layout kept in this browser (a JSON text), or nothing when there is none or it does not read. */
export function readSavedStrip(raw: string | null): readonly StripEntry[] {
  if (raw === null) return [];
  try {
    return readStripLayout(JSON.parse(raw)) ?? [];
  } catch {
    return [];
  }
}

/** A folder left with one square is that square again; an empty one goes. */
export function tidyStrip(layout: readonly StripEntry[]): StripEntry[] {
  return layout.flatMap((entry): StripEntry[] => {
    if (typeof entry === 'string' || entry.items.length > 1) return [entry];
    return [...entry.items];
  });
}

/**
 * The layout laid over the squares the person has today (`keys`, in their
 * default order): a square they no longer have goes, a square the layout
 * does not name follows at the end, in default order.
 */
export function arrangeStrip(keys: readonly string[], layout: readonly StripEntry[]): StripEntry[] {
  const known = new Set(keys);
  const placed = new Set<string>();
  const keep = (key: string): boolean => {
    if (!known.has(key) || placed.has(key)) return false;
    placed.add(key);
    return true;
  };
  const laid = layout.flatMap((entry): StripEntry[] => {
    if (typeof entry !== 'string') return [{ ...entry, items: entry.items.filter(keep) }];
    return keep(entry) ? [entry] : [];
  });
  return tidyStrip([...laid, ...keys.filter((key) => !placed.has(key))]);
}

/** The keys with one of them moved by `step` places (−1 up, +1 down), never past either end. */
export function stepInStrip(keys: readonly string[], key: string, step: number): string[] {
  const from = keys.indexOf(key);
  const next = [...keys];
  if (from === -1) return next;
  const to = Math.max(0, Math.min(keys.length - 1, from + step));
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

/** A new folder's id, from a random number in [0, 1). */
export function newFolderId(random: number): string {
  return `f-${Math.floor(random * 36 ** 8).toString(36)}`;
}
