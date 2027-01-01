/**
 * The archive's pages ship with numinia.org's listen button and its script.
 * The platform's frame already carries the one listen button of the screen
 * (components/speech/ScreenListen.astro), and each script starts every
 * `.speech-player` it finds: with both on a page, each fails on the other's
 * markup. The archive's goes, button and script together.
 */

const SCRIPT = /<script\b[^>]*\ssrc="[^"]*\/SpeechPlayer\.[^"]*"[^>]*><\/script\b[^>]*>/g;

/** A built page of the archive without its own listen button. */
export function withoutListen(html: string): string {
  const start = html.indexOf('<div class="speech-player');
  if (start === -1) return html;
  const tags = /<div\b|<\/div\s*>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let tag = tags.exec(html); tag !== null; tag = tags.exec(html)) {
    depth += tag[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return (html.slice(0, start) + html.slice(tags.lastIndex)).replace(SCRIPT, '');
  }
  throw new Error("The archive page's listen button never closes.");
}
