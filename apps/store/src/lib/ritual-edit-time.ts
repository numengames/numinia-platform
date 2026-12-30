/** A date stays a date. An instant becomes the browser's local datetime-local value. */
export function editTime(iso: string): string {
  if (!iso.includes('T')) return iso;
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, -1)
    .replace(/0+$/, '')
    .replace(/\.$/, '')
    .replace(/^(.*T\d\d:\d\d):00$/, '$1');
}

/** Preserve the original offset on an unchanged repeated hour. Refuse gaps
 * instead of silently shifting the meeting to the next valid time. */
export function storedTime(value: string, original: string): string | null {
  if (value === editTime(original)) return original;
  if (!Number.isFinite(Date.parse(value))) return null;
  const iso = new Date(value).toISOString();
  if (!original.includes('T')) return iso.slice(0, 10) === value ? value : null;
  return editTime(iso) === value ? iso : null;
}
