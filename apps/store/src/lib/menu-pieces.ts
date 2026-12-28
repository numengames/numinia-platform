/**
 * A community's menu and its settings (2026-12-03): which line of the menu
 * each switchable piece stands for. Pure and small — the menu's own script
 * imports it in the browser.
 */

/**
 * The lines only a home brings (2026-12-11): what it runs on, what it has, where its keys are,
 * how it is built, its animals and its vehicles. Every other community's menu leaves them out;
 * its archive is not among them (every community has one).
 */
export const HOME_ROOM_LINES: readonly string[] = [
  'software',
  'hardware',
  'keys',
  'plans',
  'pets',
  'vehicles',
];

/**
 * The piece of a community's settings each line of its menu stands for: a piece
 * turned off takes its line with it. The cover, the encounters, the rules, the
 * summary and the settings have no switch. Two pieces have a line of another
 * name; the rest share theirs, written once (this rides on every page).
 */
const RENAMED: Readonly<Record<string, string>> = { venues: 'worlds', gente: 'members' };
const SAME_NAME: readonly string[] = ['agents', 'balance', ...HOME_ROOM_LINES, 'archive'];

/** Every line a switch governs, and the ones the given pieces turn off. */
export const SWITCHED_LINES: readonly string[] = ['worlds', 'members', ...SAME_NAME];

/** Whether a menu line is one of a home's rooms. */
export function isHomeRoom(line: string): boolean {
  return HOME_ROOM_LINES.includes(line);
}

/** The communities with a home's rooms: the ones whose form is «home» and the homes on this machine. */
export function homeRoomIds(
  communities: readonly { readonly id: string; readonly form?: string | undefined }[],
  houses: readonly string[],
): readonly string[] {
  return communities
    .filter((community) => community.form === 'home' || houses.includes(community.id))
    .map((community) => community.id);
}

/**
 * The lines the given pieces turn off; when the community has no home's rooms, those go too
 * (the settings cannot turn on what its form does not bring).
 */
export function linesOff(off: readonly string[], homeRooms = true): readonly string[] {
  const gone = off.flatMap((piece) => RENAMED[piece] ?? (SAME_NAME.includes(piece) ? piece : []));
  return homeRooms ? gone : [...new Set([...gone, ...HOME_ROOM_LINES])];
}
