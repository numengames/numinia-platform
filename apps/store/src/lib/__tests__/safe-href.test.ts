import { describe, expect, it } from 'vitest';
import { safeHref } from '../safe-href';

const BASE = 'https://numinia.com/es/lap/';

describe('safeHref', () => {
  it('keeps a same-origin address relative, without encoding it twice', () => {
    expect(safeHref('/es/lab/?mision=MIS%201#a', BASE)).toBe('/es/lab/?mision=MIS%201#a');
    expect(safeHref('codex/añil/', BASE)).toBe('/es/lap/codex/a%C3%B1il/');
  });

  it('keeps another site of the web whole', () => {
    expect(safeHref('https://numinia.org/a', BASE)).toBe('https://numinia.org/a');
    expect(safeHref('http://example.org/', BASE)).toBe('http://example.org/');
  });

  it('refuses any other scheme, nothing and what cannot be read', () => {
    for (const raw of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<b>'])
      expect(safeHref(raw, BASE)).toBeNull();
    expect(safeHref(undefined, BASE)).toBeNull();
    expect(safeHref('', BASE)).toBeNull();
    expect(safeHref('https://[', BASE)).toBeNull();
  });
});
