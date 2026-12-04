/**
 * Names the transplanted archive shares between the build's integration
 * (scripts/archive-statics.mjs, plain node) and the prerendered pages: no
 * imports, so both can load it.
 */

/** The container that holds a transplanted page; every stylesheet is scoped under it. */
export const SCOPE = 'suma';

/** What stands for the archive's `<main id="main">` (a div: the platform has its own main). */
export const MAIN_ID = 'suma-main';

/** The scoped copy of a stylesheet: `/_astro/Layout.x.css` or `styles/<hash>.css` → its served name. */
export function scopedName(source: string): string {
  const base = source.slice(source.lastIndexOf('/') + 1);
  return source.startsWith('styles/') ? `inline-${base}` : base;
}

/**
 * The archive's scripts look for their page area by `main#main`; here it is
 * `#suma-main`, and a bare `main` would be the platform's whole page.
 */
export function patchScript(source: string): string {
  return source
    .replaceAll('`main#main`', `\`#${MAIN_ID}\``)
    .replaceAll('"main#main"', `"#${MAIN_ID}"`);
}
