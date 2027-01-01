import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';

type Parent = DefaultTreeAdapterMap['parentNode'];
const tags = new Set(
  'a b button code div em h1 h2 h3 i kbd li p small span ul svg circle defs g line path rect text textPath use'.split(
    ' ',
  ),
);
const attributes = new Set(
  'class id hidden role tabindex title type aria-hidden aria-label aria-live aria-pressed data-d data-district data-go data-lens data-paints data-seg data-state data-tip cx cy d dy focusable height r rx startOffset text-anchor viewBox width x x1 x2 y y1 y2'.split(
    ' ',
  ),
);

/** Parse as a fragment and serialize only the map vocabulary. Never transfer scripts or event handlers. */
export function mapFragment(html: string, original: string, room: string): string {
  const tree = parseFragment(html);
  function visit(parent: Parent): void {
    parent.childNodes = parent.childNodes.filter((node) => {
      if (!('tagName' in node)) return node.nodeName === '#text';
      if (!tags.has(node.tagName)) return false;
      node.attrs = node.attrs.filter((attr) => {
        if (attr.namespace || attr.prefix) return false;
        if (attr.name !== 'href') return attributes.has(attr.name);
        if (attr.value.startsWith('#')) return true;
        if (node.tagName !== 'a') return false;
        const value = attr.value.trim();
        if (!/^(?:https:\/\/|\/(?![/\\]))/i.test(value) || /[\t\r\n]/.test(value)) return false;
        attr.value =
          value.startsWith(original) && value.split(/[?#]/, 1)[0]?.endsWith('/')
            ? room + value.slice(original.length)
            : value;
        return true;
      });
      if (
        node.tagName === 'a' ||
        node.tagName === 'button' ||
        node.attrs.some(({ name }) => name === 'data-go')
      ) {
        node.attrs.push({ name: 'data-metric', value: 'archive-map' });
      }
      if (
        node.tagName === 'a' &&
        node.attrs.some(({ name, value }) => name === 'href' && /^https:\/\//i.test(value))
      ) {
        node.attrs.push(
          { name: 'target', value: '_blank' },
          { name: 'rel', value: 'noopener noreferrer' },
        );
      }
      visit(node);
      return true;
    });
  }
  visit(tree);
  return serialize(tree);
}

/** Plain text for the labels rendered by Astro, not HTML. */
export function mapText(html: string): string {
  function collect(parent: Parent): string {
    return parent.childNodes
      .map((node): string => {
        if ('value' in node) return node.value;
        return 'tagName' in node && tags.has(node.tagName) ? collect(node) : '';
      })
      .join('');
  }
  return collect(parseFragment(html)).trim();
}
