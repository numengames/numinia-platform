/** Keep the signed bytes of the archive's remaining inline scripts intact. */
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';

type Parent = DefaultTreeAdapterMap['parentNode'];

export function plain(html: string, omitSmall = false): string {
  function collect(parent: Parent): string {
    return parent.childNodes
      .map((node): string => {
        if ('value' in node) return node.value;
        if (!('tagName' in node) || ['script', 'style', 'template'].includes(node.tagName))
          return '';
        return omitSmall && node.tagName === 'small' ? '' : collect(node);
      })
      .join('');
  }
  return collect(parseFragment(html)).replace(/\s+/g, ' ').trim();
}

/** Only already published archive fragments enter here, never untrusted user HTML. */
export function readerFragment(
  html: string,
  mode: 'article' | 'index' | 'book',
  community = '',
): string {
  const ranges: [number, number][] = [];
  function walk(parent: Parent): void {
    for (const node of parent.childNodes) {
      if (!('tagName' in node)) continue;
      const attr = (key: string) => node.attrs.find(({ name }) => name === key)?.value;
      const loc = node.sourceCodeLocation;
      const src = attr('src');
      const script = node.tagName === 'script';
      const toolbar =
        node.tagName === 'div' &&
        attr('class')
          ?.split(/\s+/)
          .some((c) => c === 'doc-toolbar' || c === 'speech-player');
      const drop = script
        ? mode !== 'book' ||
          (src === undefined
            ? html
                .slice(loc?.startTag?.endOffset, loc?.endTag?.startOffset)
                .includes('.doc-toolbar')
            : !src.startsWith(`/archivo-assets/${community}/`) || src.includes('SpeechPlayer'))
        : (mode === 'index' && node.tagName === 'style') || (mode === 'book' && toolbar);
      if (!drop) {
        walk(node);
        continue;
      }
      if (!loc?.endTag) throw new Error(`Unclosed archive element: ${node.tagName}`);
      ranges.push([loc.startOffset, loc.endOffset]);
    }
  }
  walk(parseFragment(html, { sourceCodeLocationInfo: true }));
  for (const [start, end] of ranges.sort((x, y) => y[0] - x[0]))
    html = html.slice(0, start) + html.slice(end);
  return html;
}
