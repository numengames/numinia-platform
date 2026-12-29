/**
 * Dynamic style values without a style attribute (CSP: style-src has no
 * 'unsafe-inline', so `style="…"` in the HTML is refused). A component that
 * needs a computed value writes it as JSON in `data-style`, e.g.
 * `data-style={JSON.stringify({ left: '40%', '--n': '12' })}`; this script
 * hands every entry to `style.setProperty`, which the CSP allows (CSSOM).
 * Keys are CSS property names (kebab-case) or custom properties; a value may
 * end in `!important`. lib/style-data.ts writes the same JSON for markup the
 * site only relays.
 */

/** Also for markup that arrives after load (the cover's fresh cards). */
export function applyDataStyle(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-style]')) {
    let entries: Record<string, unknown>;
    try {
      entries = JSON.parse(element.dataset.style ?? '{}') as Record<string, unknown>;
    } catch {
      continue;
    }
    for (const [name, value] of Object.entries(entries)) {
      // setProperty takes the priority apart from the value: «red !important».
      const text = String(value);
      const important = /\s*!important\s*$/i.test(text);
      element.style.setProperty(
        name,
        important ? text.replace(/\s*!important\s*$/i, '') : text,
        important ? 'important' : '',
      );
    }
  }
}

applyDataStyle(document);
