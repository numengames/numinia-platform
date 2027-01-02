/** The archive's own listen button leaves its pages: the frame already carries one. */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { withoutListen } from '../archive-listen';

const PLAYER =
  '<div class="speech-player inline-flex" data-text-selector="article"><button class="sp-toggle">Listen</button>' +
  '<!-- dock --><div class="sp-dock"><div class="sp-card"></div></div><div class="sp-live"></div></div>';
const SCRIPT =
  '<script type="module" src="/archivo-assets/x/_astro/SpeechPlayer.astro_astro_type_script_index_0_lang.h.js"></script>';
const COPY = '<button class="copy-md">Copy</button><script type="module">copy()</script>';

describe('withoutListen', () => {
  it('takes the player and its script, and nothing around them', () => {
    expect(
      withoutListen(`<div class="doc-toolbar">${PLAYER}${SCRIPT}${COPY}</div><article>a</article>`),
    ).toBe(`<div class="doc-toolbar">${COPY}</div><article>a</article>`);
  });

  it('leaves a page without a player as it is', () => {
    const html = `<div class="doc-toolbar">${COPY}</div><script src="/_astro/page.js"></script>`;
    expect(withoutListen(html)).toBe(html);
  });

  it('refuses a player that never closes: half of it would break the page', () => {
    expect(() => withoutListen('<p>a</p><div class="speech-player"><div></div>')).toThrow(
      'never closes',
    );
  });

  it("clears the archive's built pages and keeps their text and their other tools", () => {
    for (const name of ['index', 'core', 'principles/pri-001-welcome-to-numinia']) {
      const html = readFileSync(`fixtures/archive-reader/numen-games/pages/${name}.html`, 'utf8');
      expect(html).toContain('class="speech-player');
      const out = withoutListen(html);
      expect(out).not.toMatch(/speech-player|sp-dock|SpeechPlayer/);
      expect(out.split('<div').length).toBe(out.split('</div').length);
      expect(out.split('copy-md').length).toBe(html.split('copy-md').length);
      const main = html.indexOf('<article');
      if (main !== -1) expect(out).toContain(html.slice(main, html.indexOf('</article>', main)));
    }
  });
});
