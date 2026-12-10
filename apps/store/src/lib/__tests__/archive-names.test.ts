/** The names the archive's build integration and its prerendered pages share. */

import { describe, expect, it } from 'vitest';
import { MAIN_ID, SCOPE, patchScript, scopedName } from '../archive-names';

describe('scopedName', () => {
  it('keeps the file name of a bundle', () => {
    expect(scopedName('/_astro/Layout.abc.css')).toBe('Layout.abc.css');
    expect(scopedName('plain.css')).toBe('plain.css');
  });

  it('marks the page-level styles the transplant saved apart', () => {
    expect(scopedName('styles/d143452319.css')).toBe('inline-d143452319.css');
  });
});

describe('patchScript', () => {
  it("points the archive's page-area lookups at the div it is here", () => {
    const source = 'a=document.querySelector(`main#main`);b=q("main#main");c=q("main")';
    expect(patchScript(source)).toBe(
      `a=document.querySelector(\`#${MAIN_ID}\`);b=q("#${MAIN_ID}");c=q("main")`,
    );
  });

  it('names its container', () => {
    expect(SCOPE).toBe('suma');
  });
});
