/**
 * A community's menu and its settings (2026-12-03): which line of the menu
 * each switchable piece stands for. Pure and small — the menu's own script
 * imports it in the browser.
 */

/**
 * The piece of a community's settings each line of its menu stands for: a piece
 * turned off takes its line with it. The cover, the encounters, the rules, the
 * summary and the settings have no switch.
 */
const LINE_OF_PIECE: Readonly<Record<string, string>> = {
  venues: 'worlds',
  gente: 'members',
  agents: 'agents',
  balance: 'balance',
  software: 'software',
  hardware: 'hardware',
  keys: 'keys',
  plans: 'plans',
  pets: 'pets',
  vehicles: 'vehicles',
  archive: 'archive',
};

/** Every line a switch governs, and the ones the given pieces turn off. */
export const SWITCHED_LINES: readonly string[] = Object.values(LINE_OF_PIECE);
export function linesOff(off: readonly string[]): readonly string[] {
  return off.flatMap((piece) => LINE_OF_PIECE[piece] ?? []);
}
