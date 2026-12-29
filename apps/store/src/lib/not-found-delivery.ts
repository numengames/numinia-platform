/**
 * The «not found» page of each language, delivered. Astro already picks
 * `/es/404` for an address under /es/, but neither server hands that page out
 * when it is built ahead: the Node adapter always reads the root 404.html,
 * and the edge's `404-page` handling only looks for files named 404.html.
 * So the Node build renders those pages per request, and the Cloudflare build
 * gives each one the name the edge looks for and says its language in
 * `_headers` (where the address decides, so it covers the whole prefix).
 */

import type { AstroIntegration } from 'astro';
import { appendFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGE_ORDER } from './languages';

/** English has no prefix, and its page already is the root 404.html. */
const PREFIXED = LANGUAGE_ORDER.filter((locale) => locale !== 'en');
const PREFIXED_PAGE = new RegExp(`(^|/)src/pages/(${PREFIXED.join('|')})/404\\.astro$`);

/** `onDemand`: true where the server can render the page per request (Node). */
export function notFoundDelivery({ onDemand }: { onDemand: boolean }): AstroIntegration {
  return {
    name: 'not-found-delivery',
    hooks: {
      'astro:route:setup': ({ route }) => {
        if (onDemand && PREFIXED_PAGE.test(route.component)) route.prerender = false;
      },
      'astro:build:done': ({ dir }) => {
        if (onDemand) return;
        const out = fileURLToPath(dir);
        for (const locale of PREFIXED) {
          copyFileSync(join(out, locale, '404', 'index.html'), join(out, locale, '404.html'));
        }
        // The objects have their own: the edge serves the nearest 404.html to the address.
        for (const locale of ['', ...PREFIXED]) {
          const page = join(out, locale, 'archive', '404', 'index.html');
          if (existsSync(page)) copyFileSync(page, join(out, locale, 'archive', '404.html'));
        }
        const rules = PREFIXED.map((locale) => `/${locale}/*\n  Content-Language: ${locale}\n`);
        appendFileSync(join(out, '_headers'), `\n${rules.join('')}`);
      },
    },
  };
}
