/**
 * A control's spoken name must carry the text it shows (WCAG 2.5.3), or
 * someone who speaks to the browser cannot call it by what they read.
 */

/**
 * Characters that glue the visible text into a longer word. Chinese characters
 * and kana are left out: that writing has no spaces, each one is a boundary.
 */
const GLUE = String.raw`[\p{N}\p{Script=Latin}\p{Script=Hangul}]`;

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `full` when it already says `visible` as a word; otherwise `visible` first, then `full`. */
export function spokenName(visible: string, full: string): string {
  const shown = visible.trim();
  if (shown === '') return full;
  const said = new RegExp(`(?<!${GLUE})${literal(shown)}(?!${GLUE})`, 'iu').test(full);
  return said ? full : `${shown}, ${full}`;
}
