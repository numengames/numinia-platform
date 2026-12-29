/**
 * The app shell's sprite: an icon drawn in two places of the chrome (the
 * Khepri in the sidebar and the phone's top bar, each place in the sidebar
 * and the tab bar, the magnifier) travels once per page as a <symbol> and
 * every place draws it with <use> — the approved prototype's own technique,
 * which keeps the chrome's weight off every page.
 */

/** What a <symbol> needs from an inline SVG: its viewBox and its children. */
export interface SvgParts {
  readonly viewBox: string;
  readonly body: string;
}

/** Split a self-hosted inline SVG (one root <svg> with a viewBox). */
export function svgParts(raw: string): SvgParts {
  const open = /<svg\b[^>]*>/.exec(raw);
  const close = raw.lastIndexOf('</svg>');
  if (!open || close < open.index) throw new Error('not an inline SVG');
  const viewBox = /\bviewBox="([^"]+)"/.exec(open[0])?.[1];
  if (!viewBox) throw new Error('an SVG without a viewBox cannot become a symbol');
  return { viewBox, body: raw.slice(open.index + open[0].length, close).trim() };
}

/** An SVG written into the HTML needs no namespace: the parser already knows it. */
export function inlineSvg(raw: string): string {
  return raw.replace(' xmlns="http://www.w3.org/2000/svg"', '');
}

/**
 * One icon in the HTML: a <use> of the page sprite when the name is shared,
 * its own inline SVG otherwise.
 */
export function drawIcon(name: string, raw: string): string {
  if (!(SHARED_ICONS as readonly string[]).includes(name)) return inlineSvg(raw);
  // No viewBox: the symbol brings its own, and the stylesheet gives the size.
  return `<svg fill="currentColor"><use href="#${symbolId(name)}"></use></svg>`;
}

/** The id of a symbol in the page's sprite. */
export function symbolId(name: string): string {
  return `i-${name}`;
}

/**
 * Icons the page draws several times (the home's cards and strip): they travel once in the
 * sprite and `Icon` draws each copy with <use> inside the same `.icono` wrapper. Every name
 * here must be a 256-box icon; the sprite exists on every page but the internal spike.
 */
export const SHARED_ICONS = [
  'caret-left',
  'play',
  'check-circle',
  'calendar-blank',
  'users-three',
  'calendar-plus',
  'gear',
  'house',
  'planet',
  'globe',
  'skull',
  'users',
  'map-pin',
  'game-controller',
  // The house rooms and the help link: once in the side menu, once in the phone's sheet.
  'coins',
  'package',
  'flask',
  'question',
  'desktop',
  // The community cards' links.
  'info',
] as const;
