/**
 * The archive's pages ship with numinia.org's listen button and its script.
 * The platform's frame already carries the one listen button of the screen
 * (components/speech/ScreenListen.astro), and each script starts every
 * `.speech-player` it finds: with both on a page, each fails on the other's
 * markup. The archive's goes, button and script together.
 */

import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';

/** A built page of the archive without its own listen button. */
export function withoutListen(html: string): string {
  const remove: [number, number][] = [];
  function visit(parent: DefaultTreeAdapterMap['parentNode']): void {
    for (const node of parent.childNodes) {
      if (!('tagName' in node)) continue;
      const isPlayer =
        node.tagName === 'div' &&
        node.attrs.some(
          ({ name, value }) => name === 'class' && value.split(/\s+/).includes('speech-player'),
        );
      const isScript =
        node.tagName === 'script' &&
        node.attrs.some(({ name, value }) => name === 'src' && value.includes('/SpeechPlayer.'));
      if (!isPlayer && !isScript) {
        visit(node);
        continue;
      }
      const loc = node.sourceCodeLocation;
      if (!loc?.endTag) throw new Error("The archive page's listen button never closes.");
      remove.push([loc.startOffset, loc.endOffset]);
    }
  }
  // Preserve all other bytes: the CSP hashes the exact source of unrelated scripts.
  visit(parseFragment(html, { sourceCodeLocationInfo: true }));
  for (const [start, end] of remove.sort((a, b) => b[0] - a[0]))
    html = html.slice(0, start) + html.slice(end);
  return html;
}
