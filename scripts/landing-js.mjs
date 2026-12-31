/**
 * What the front page loads from script files: the site's own bundles, each
 * counted once with everything it statically imports, and by name whatever is
 * not one of them. A module loaded later with import() is not part of the bill.
 */
import { gzipSync } from 'node:zlib';
import { init, parse } from 'es-module-lexer';

const OWN = /^\/_astro\/([\w.-]+\.js)$/;
const SIBLING = /^\.\/([\w.-]+\.js)$/;
const SCRIPT_SRC = /<script\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/**
 * @param {string} html the built front page
 * @param {(name: string) => Promise<Buffer>} read a bundle of /_astro/ by file name
 */
export async function landingJs(html, read) {
  await init;
  const foreign = [];
  const queue = [];
  for (const [, double, single, bare] of html.matchAll(SCRIPT_SRC)) {
    const src = double ?? single ?? bare;
    const own = OWN.exec(src);
    if (own) queue.push(own[1]);
    else foreign.push(src);
  }
  const seen = new Set();
  let gzip = 0;
  while (queue.length > 0) {
    const name = queue.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    const source = await read(name);
    gzip += gzipSync(source).length;
    for (const { n: target, d: dynamic } of parse(source.toString('utf8'))[0]) {
      if (dynamic !== -1) continue;
      const own = SIBLING.exec(target) ?? OWN.exec(target);
      if (own) queue.push(own[1]);
      else foreign.push(target);
    }
  }
  return { foreign, files: seen.size, gzip };
}
