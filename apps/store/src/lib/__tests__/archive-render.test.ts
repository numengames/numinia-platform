/**
 * An archive text → HTML: links rewritten by the reader, ids on the headings,
 * tables in their own scrolling box, nothing the text says ever becomes markup.
 */

import { describe, expect, it } from 'vitest';
import { headingIds, renderArchive, slugOfHeading } from '../archive-render';

const resolve = (href: string) =>
  href.startsWith('/') ? { href: `/es/x${href}/`, external: false } : { href, external: true };
const md = (text: string): string => renderArchive(text, resolve);

describe('heading ids', () => {
  it('writes the slug a link to a heading expects', () => {
    expect(slugOfHeading('Strategy and governance')).toBe('strategy-and-governance');
    expect(slugOfHeading('¿Qué es esto? (1:2) _x_')).toBe('qué-es-esto-12-_x_');
  });

  it('numbers a repeat', () => {
    const id = headingIds();
    expect([id('Notes'), id('Notes'), id('Notes'), id('Other')]).toEqual([
      'notes',
      'notes-1',
      'notes-2',
      'other',
    ]);
  });
});

describe('blocks', () => {
  it('puts an id on every heading, from what it says', () => {
    const html = md('## Books\n\n### Books\n\n#### The `code` and **bold** ####\n\ntext');
    expect(html).toContain('<h2 id="books">Books</h2>');
    expect(html).toContain('<h3 id="books-1">Books</h3>');
    expect(html).toContain(
      '<h4 id="the-code-and-bold">The <code>code</code> and <strong>bold</strong></h4>',
    );
  });

  it('joins the lines of a paragraph, and ends it where a block starts', () => {
    expect(md('one\ntwo\n\nthree')).toBe('<p>one\ntwo</p>\n<p>three</p>');
    expect(md('text\n# Title\nmore')).toBe('<p>text</p>\n<h1 id="title">Title</h1>\n<p>more</p>');
    expect(md('a\n<!-- c -->\nb')).toBe('<p>a</p>\n<p>b</p>');
  });

  it('draws rules and quotes, quotes holding blocks', () => {
    expect(md('---\n***\n___')).toBe('<hr>\n<hr>\n<hr>');
    expect(md('> # In\n> quoted\n>\n> - item')).toBe(
      '<blockquote><h1 id="in">In</h1>\n<p>quoted</p>\n<ul><li>item</li></ul></blockquote>',
    );
  });

  it('draws fenced code as it is, closed or not, with its language', () => {
    expect(md('```ts\nconst a = "<b>";\n\n  x\n```\nafter')).toBe(
      '<pre><code class="language-ts">const a = &quot;&lt;b&gt;&quot;;\n\n  x\n</code></pre>\n<p>after</p>',
    );
    expect(md('~~~\nopen\nstill')).toBe('<pre><code>open\nstill\n</code></pre>');
    expect(md('````\n```\n````')).toBe('<pre><code>```\n</code></pre>');
  });

  it('drops a comment, on one line or many', () => {
    expect(md('<!-- one -->\ntext')).toBe('<p>text</p>');
    expect(md('<!--\nmany\nlines\n-->\ntext')).toBe('<p>text</p>');
    expect(md('<!-- never closed')).toBe('');
  });

  it('boxes a table so it scrolls on its own', () => {
    const html = md('| a | b \\| c |\n|---|:-:|\n| 1 | **2** |\n| 3 | 4 |\n\nafter');
    expect(html).toBe(
      '<div class="tablewrap"><table><thead><tr><th>a</th><th>b | c</th></tr></thead>' +
        '<tbody><tr><td>1</td><td><strong>2</strong></td></tr><tr><td>3</td><td>4</td></tr></tbody></table></div>\n<p>after</p>',
    );
    expect(md('a | b\n--|--')).toBe(
      '<div class="tablewrap"><table><thead><tr><th>a</th><th>b</th></tr></thead></table></div>',
    );
    expect(md('| a |\n|---|\n| x \\|')).toContain('<td>x |</td>');
  });

  it('does not take two lines with a bar for a table', () => {
    expect(md('a | b\nc | d')).toBe('<p>a | b\nc | d</p>');
    expect(md('a | b\n- - -')).toContain('<hr>');
  });
});

describe('lists', () => {
  it('draws bullets and numbers, a number that does not start at 1 keeping it', () => {
    expect(md('- a\n- b\n\n3. c\n4. d')).toBe(
      '<ul><li>a</li><li>b</li></ul>\n<ol start="3"><li>c</li><li>d</li></ol>',
    );
    expect(md('1) a\n2) b')).toBe('<ol><li>a</li><li>b</li></ol>');
  });

  it('nests by indentation, and holds paragraphs apart by blank lines', () => {
    expect(md('- a\n  - b\n    - c\n- d')).toBe(
      '<ul><li>a\n<ul><li>b\n<ul><li>c</li></ul></li></ul></li><li>d</li></ul>',
    );
    expect(md('- a\n\n  more\n\n- b')).toBe(
      '<ul><li><p>a</p>\n<p>more</p></li><li>b</li></ul>'.replace('<p>a</p>', 'a'),
    );
  });

  it('keeps a loose line with its item, and ends where a block or a gap does', () => {
    expect(md('- a\nlazy\n- b')).toBe('<ul><li>a\nlazy</li><li>b</li></ul>');
    expect(md('- a\n# H')).toBe('<ul><li>a</li></ul>\n<h1 id="h">H</h1>');
    expect(md('- a\n\ntext')).toBe('<ul><li>a</li></ul>\n<p>text</p>');
    expect(md('- a\n\n')).toBe('<ul><li>a</li></ul>');
  });

  it('shows a task as a box that is empty or ticked', () => {
    expect(md('- [ ] open\n- [x] done\n- [X] done too')).toBe(
      '<ul class="casillas"><li><span class="casilla">[ ]</span> open</li>' +
        '<li><span class="casilla hecha">[x]</span> done</li>' +
        '<li><span class="casilla hecha">[x]</span> done too</li></ul>',
    );
  });
});

describe('inline', () => {
  it('escapes everything and shows raw HTML as the text it is', () => {
    const html = md('<!-- gone -->\n\n<div style="x">shown</div>\n\ntext <b>inline</b> & "q"\n');
    expect(html).not.toContain('gone');
    expect(html).not.toContain('<div');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;div style=&quot;x&quot;&gt;shown&lt;/div&gt;');
    expect(html).toContain('&amp; &quot;q&quot;');
    expect(md('a <!-- c --> b <br> c <BR/> d')).toBe('<p>a  b <br> c <br> d</p>');
  });

  it('reads backslashes: an escaped mark, a line break, a lone backslash', () => {
    expect(md('\\*not\\* \\# \\<b\\>')).toBe('<p>*not* # &lt;b&gt;</p>');
    expect(md('one\\\ntwo')).toBe('<p>one<br>two</p>');
    expect(md('a\\b')).toBe('<p>a\\b</p>');
  });

  it('breaks a line after two spaces', () => {
    expect(md('one  \ntwo')).toBe('<p>one<br>two</p>');
    expect(md('one two')).toBe('<p>one two</p>');
  });

  it('reads code spans, of any fence length, and a backtick that never closes', () => {
    expect(md('`a <b>` and `` a ` b `` and ` x ` and `  `')).toBe(
      '<p><code>a &lt;b&gt;</code> and <code>a ` b</code> and <code>x</code> and <code>  </code></p>',
    );
    expect(md('open ` never')).toBe('<p>open ` never</p>');
    expect(md('``a`b``')).toBe('<p><code>a`b</code></p>');
    expect(md('a `b\nc` d')).toBe('<p>a <code>b c</code> d</p>');
  });

  it('reads emphasis: one, two or three marks, nested, with underscores and stars', () => {
    expect(md('*a* **b** ***c*** _d_ __e__ ___f___')).toBe(
      '<p><em>a</em> <strong>b</strong> <strong><em>c</em></strong> <em>d</em> <strong>e</strong> <strong><em>f</em></strong></p>',
    );
    expect(md('*a **b** c* and **x *y* z**')).toBe(
      '<p><em>a <strong>b</strong> c</em> and <strong>x <em>y</em> z</strong></p>',
    );
    expect(md('**a `*` b**')).toBe('<p><strong>a <code>*</code> b</strong></p>');
    expect(md('*a \\* b*')).toBe('<p><em>a * b</em></p>');
  });

  it('reads bold around an emphasis that closes early', () => {
    expect(md('***Name*:** text')).toBe('<p><strong><em>Name</em>:</strong> text</p>');
    expect(md('***never closed')).toBe('<p>***never closed</p>');
  });

  it('leaves a mark that opens or closes nothing as a character', () => {
    expect(md('2 * 3 * 4')).toBe('<p>2 * 3 * 4</p>');
    expect(md('snake_case_word and a * b')).toBe('<p>snake_case_word and a * b</p>');
    expect(md('*never closed')).toBe('<p>*never closed</p>');
    expect(md('**a* b')).toBe('<p>**a* b</p>');
    expect(md('trailing *')).toBe('<p>trailing *</p>');
    expect(md('_ x _')).toBe('<p>_ x _</p>');
    expect(md('__a_ b')).toBe('<p>__a_ b</p>');
  });

  it('rewrites links, and opens those that leave in a new tab', () => {
    const html = md(
      '[in](/core) and [out](https://example.org/x "title") and [angle](</a b>) and [e]()',
    );
    expect(html).toContain('<a href="/es/x/core/" data-metric="archive-text-link">in</a>');
    expect(html).toContain(
      '<a href="https://example.org/x" data-metric="archive-text-external" target="_blank" rel="noopener noreferrer">out</a>',
    );
    expect(html).toContain('<a href="/es/x/a b/" data-metric="archive-text-link">angle</a>');
    expect(html).toContain('<a href="" data-metric="archive-text-external"');
  });

  it('reads what a link may hold: marks, code, brackets, parentheses, escapes', () => {
    expect(md('[**b** `]` [n]](/x)')).toContain(
      '<a href="/es/x/x/" data-metric="archive-text-link"><strong>b</strong> <code>]</code> [n]</a>',
    );
    expect(md('[a](/x_(y)) [b](/p\\_q) [c \\] d](/z)')).toContain('href="/es/x/x_(y)/"');
    expect(md('[a](/p\\_q)')).toContain('href="/es/x/p_q/"');
    expect(md('[c \\] d](/z)')).toContain('>c ] d</a>');
    expect(md('[a [b](/y) c](/z)')).toContain('href="/es/x/z/"');
  });

  it('shows what is not a link as text', () => {
    expect(md('[a](b')).toBe('<p>[a](b</p>');
    expect(md('[a] (b)')).toBe('<p>[a] (b)</p>');
    expect(md('[never')).toBe('<p>[never</p>');
    expect(md('[a](<b')).toBe('<p>[a](&lt;b</p>');
    expect(md('[a](b "t')).toBe('<p>[a](b &quot;t</p>');
    expect(md('[a](b "t" x)')).toBe('<p>[a](b &quot;t&quot; x)</p>');
    expect(md('[a `b](c)')).toContain('>a `b</a>');
  });

  it('shows a link that would run a script as its text', () => {
    expect(md('[x](javascript:alert(1)) [y](  DATA:text/html,a) [z](vbscript:a)')).toBe(
      '<p>x y z</p>',
    );
  });

  it('reads addresses between angle brackets, and bare', () => {
    const html = md(
      'see <https://a.org/x> and https://b.org/y/z, then (https://c.org/p_(q)) end. https://d.org/*',
    );
    expect(html).toContain('<a href="https://a.org/x" data-metric="archive-text-external"');
    expect(html).toContain('>https://b.org/y/z</a>,');
    expect(html).toContain('>https://c.org/p_(q)</a>) end.');
    expect(html).toContain('>https://d.org/</a>');
    expect(md('xhttps://no.org and http')).toBe('<p>xhttps://no.org and http</p>');
    expect(md('[a https://b.org](/z)')).toContain('a https://b.org</a>');
  });
});
