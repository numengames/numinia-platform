import { describe, expect, it } from 'vitest';
import { mapFragment, mapText } from '../../components/archive/map-content';

describe('archive map content', () => {
  it('opens external links in an isolated tab and keeps local routes in place', () => {
    const result = mapFragment(
      '<a href="https://numinia.org/map/">Map</a><a href="/core/">Core</a>',
      '/archive/',
      '/es/archivo/',
    );
    expect(result).toContain('target="_blank" rel="noopener noreferrer">Map');
    expect(result.match(/target=/g)).toHaveLength(1);
  });
  it('keeps the instrument, its SVG labels and localized document links', () => {
    const html = mapFragment(
      '<svg viewBox="0 0 720 720"><g data-seg="shop"><text><textPath href="#arc" startOffset="50%">Shop</textPath></text></g></svg><a href="/archive/item/">Item</a>',
      '/archive/',
      '/es/archivo/',
    );
    expect(html).toContain('viewBox="0 0 720 720"');
    expect(html).toContain('data-seg="shop"');
    expect(html).toContain('<textPath href="#arc" startOffset="50%">Shop');
    expect(html).toContain('href="/es/archivo/item/"');
    expect(html).toContain('data-metric="archive-map"');
  });
  it('accepts only map elements, passive attributes and approved links', () => {
    const html = mapFragment(
      '<div class="stage" style="display:none"><!-- note --><script>removed</script><button onclick="removed" data-go="shop">Open</button><a href="data:,removed">Text</a></div>',
      '/',
      '/',
    );
    expect(html).toBe(
      '<div class="stage"><button data-go="shop" data-metric="archive-map">Open</button><a data-metric="archive-map">Text</a></div>',
    );
    expect(mapText('  A &amp; <em>B</em><!-- note -->  ')).toBe('A & B');
  });
});
