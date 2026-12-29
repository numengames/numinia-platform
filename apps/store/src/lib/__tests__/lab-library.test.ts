import { describe, expect, it, vi } from 'vitest';
import {
  cleanStudy,
  libraryImage,
  readLibrary,
  readStudy,
  shapeLibrary,
  type LabStudy,
  type StudyLinks,
} from '../lab-library';

let at = 0;
/** A new address each time: what one test reads is not kept for the next. */
const lab = (): string => `https://lab-${String((at += 1))}.numinia.test`;
const links: StudyLinks = {
  study: (id) => `/lib/?estudio=${id}`,
  photo: (id, n) => `/api?study=${id}&photo=${String(n)}`,
};
const motor: LabStudy = { id: 'motor', name: 'El motor', about: '', day: null, minutes: null };
const clean = (html: string) => cleanStudy(html, motor, new Set(['motor', 'sistemas']), links);

const LIST = `<ul id="bib-catalogo">
<li data-kind="Pantallas" data-state="Hay"><a href="interfaz.html#ayuda"><img src="interfaz/ayuda.jpg" alt=""><b>Ayuda</b><span class="bib-linea">Qu&#233; tecla.</span></a></li>
<li data-kind="Pantallas" data-state="Aprobado"><a href="mapa-pantallas-v2.html#ayuda"><img src="../../secret.png"><b>Ayuda</b></a></li>
<li data-kind="Pantallas" data-state="Rara"><a href="https://evil.test/"><b>Fuera</b></a></li>
<li data-kind="Plantillas" data-state=""><a href="plantillas.html#s-x"><b>日本</b></a></li>
<li data-kind="Mundos" data-state=""><a href="mundos.html"><b>Plaza</b></a></li></ul>
<ul id="bib-estudios">
<li data-date="2026-12-04"><a href="motor.html"><b>El motor &amp; m&#xe1;s</b><span class="bib-linea">Qu&eacute; falta</span><small>65 min de lectura</small></a></li>
<li data-date=""><a href="sistemas.html"><b>Los sistemas</b></a></li>
<li data-date=""><a href="../fuera.html"><b>Fuera</b></a></li></ul>`;

describe('the list', () => {
  it('keeps studies, screens and templates, and only pages of the workshop', () => {
    const all = shapeLibrary(LIST);
    expect(all?.studies).toEqual([
      {
        id: 'motor',
        name: 'El motor & más',
        about: 'Qu&eacute; falta',
        day: '2026-12-04',
        minutes: 65,
      },
      { id: 'sistemas', name: 'Los sistemas', about: '', day: null, minutes: null },
    ]);
    expect(all?.pieces.map(({ id, state, where, image }) => [id, state, where, image])).toEqual([
      ['screen-ayuda', 'in-use', 'engine', 'interfaz/ayuda.jpg'],
      ['screen-ayuda-2', 'approved', 'platform', null],
      ['template-x', null, null, null],
    ]);
  });
  it('is nothing when the page is another, and stands an unfinished one', () => {
    expect(shapeLibrary('<html></html>')).toBeNull();
    expect(shapeLibrary('<ul id="bib-estudios">')).toEqual({ studies: [], pieces: [] });
  });
});

describe('a study cleaned', () => {
  it.each([
    '<script>alert(1)</script>',
    '<SCRIPT src=x></SCRIPT>',
    '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)><a href="javascript:alert(1)">x</a></svg>',
    '<iframe src="https://evil.test"></iframe>',
    '<p onclick="alert(1)" style="background:url(x)">hi</p>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="java&#115;cript:alert(1)">x</a>',
    '<a href="data:text/html,x">x</a>',
    '<object data="x"></object>',
    '<embed src="x">',
    '<form action="x"><input name="a"></form>',
    '<scr<script>ipt>alert(1)</script>',
    '<math><mi xlink:href="javascript:1">x</mi></math>',
    '<img src="a.jpg" alt="&quot; onerror=&quot;alert(1)">',
    '<p title="><script>alert(1)</script>">x</p>',
    '<style>@import "x"</style>',
    '<!-- <script>x</script>',
    '<base href="https://evil.test">',
    '<x-frame onload=1>x</x-frame>',
  ])('nothing that runs gets through: %s', (html) => {
    const written = clean(html).html;
    for (const tag of written.match(/<[a-z][^>]*>/gi) ?? []) {
      expect(tag).toMatch(/^<(p|a|img|span|div)\b/);
      expect(tag.replace(/"[^"]*"/g, '""')).not.toMatch(/\son|style|javascript|srcdoc/i);
    }
    expect(written).not.toMatch(/href="(?!https:|#|\/lib)/);
  });
  it('writes the text again as text', () => {
    expect(clean('a < b &lt;script&gt; &amp; &unknown; &#0;').html).toBe(
      'a &lt; b &lt;script&gt; &amp; &amp;unknown; ',
    );
  });
  it('cannot be left: closes what is open and ignores what is not', () => {
    expect(clean('</article></div><div><p>x').html).toBe('<div><p>x</p></div>');
    expect(clean('<div><b>x</div>y').html).toBe('<div><b>x</b></div>y');
  });
  it('sets a name apart from its line, but leaves code as it is', () => {
    const { html } = clean(
      '<main><small>Pie</small><div><b>Aventuras</b><small>La palabra</small></div><div>Dueño<small>No es un rol</small></div><p><span>Uno</span><span>Dos</span> pre<b>fijo</b></p><pre><span>f</span><span>(x)</span></pre></main>',
    );
    expect(html).toContain('<b>Aventuras</b> <small>La palabra</small>');
    expect(html).toContain('Dueño <small>No es un rol</small>');
    expect(html).toContain('<span>Uno</span> <span>Dos</span> pre<b>fijo</b>');
    expect(html).toContain('<span>f</span><span>(x)</span>');
  });
  it('makes the contents from the headings', () => {
    const { toc, html } = clean(
      '<h1>Fuera</h1><h2 id="reglas">Tres <i>reglas</i></h2><h2>Lo &amp; otro</h2><h2> </h2>',
    );
    expect(toc).toEqual([
      { id: 'e-reglas', label: 'Tres reglas' },
      { id: 'e-parte-2', label: 'Lo & otro' },
    ]);
    expect(html).toContain('<h2 id="e-reglas">');
    expect(html).not.toContain('Fuera');
  });
  it('leads to other studies, its own places and the public web only', () => {
    const { html } = clean(
      '<a href="sistemas.html#a">1</a><a href="#x">2</a><a href="https://example.com/a">3</a><a href="http://127.0.0.1:4330/">4</a><a href="https://10.0.0.1/">5</a><a href="otra.html">6</a><a>7</a>',
    );
    expect(html).toBe(
      '<a href="/lib/?estudio=sistemas" data-metric="lab-study-link">1</a> <a href="#e-x" data-metric="lab-study-link">2</a>' +
        ' <a href="https://example.com/a" data-metric="lab-study-link" target="_blank" rel="noopener noreferrer">3</a>4567',
    );
  });
  it('asks the platform for its pictures and keeps tables, folds and what is not to be read aloud', () => {
    const { html, images } = clean(
      "<img src='motor/a.jpg' alt='Uno'><img src=motor/b.png><table><tr><td colspan=2 rowspan=x>1</td></tr></table><details><summary>Ver</summary></details><span data-sp-skip>n</span><br><wbr>",
    );
    expect(images).toEqual(['motor/a.jpg', 'motor/b.png']);
    expect(html).toContain(
      '<img src="/api?study=motor&amp;photo=0" alt="Uno" loading="lazy" decoding="async">',
    );
    expect(html).toContain(
      '<div class="estudio-tabla" tabindex="0"><table><tr><td colspan="2">1</td></tr></table></div>',
    );
    expect(html).toContain('<summary data-metric="lab-study-more">');
    expect(html).toContain('<span data-sp-skip>n</span><br>');
  });
  it("leaves out the workshop's player and drawings, but says what a drawing shows", () => {
    const { html } = clean(
      '<div class="speech-player"><div>Escuchar</div></div><svg aria-label="Ocho notas"><text>8</text></svg><svg/><p>fin</p>',
    );
    expect(html).toBe('<span class="estudio-figura">Ocho notas</span><p>fin</p>');
  });
  it('says no folder of the computer', () => {
    expect(clean('<code>/var/home/someone/a.md</code> file:///home/x/y').html).toBe(
      '<code>…</code> …',
    );
  });
});

describe('read from the workshop', () => {
  const answers = (pages: Record<string, string>) =>
    vi.fn(async (url: string | URL | Request) => {
      const path = new URL(String(url)).pathname.slice(1);
      return path in pages ? new Response(pages[path]) : new Response('', { status: 404 });
    });
  const pages = {
    'biblioteca.html': LIST,
    'motor.html':
      '<main><article id="relato"><h2>Uno</h2><a href="sistemas.html">Otro</a><img src="motor/a.jpg"><img src="motor/falta.webp"></article><footer>pie del taller</footer>',
    'sistemas.html': '<article id="relato"><p>abierto',
    'motor/a.jpg': 'jpg',
    'interfaz/ayuda.jpg': 'png',
  };
  it('opens a study of the list and asks once', async () => {
    const origin = lab();
    const ask = answers(pages);
    const library = (await readLibrary(origin, ask, 0))!;
    const open = await readStudy(origin, library, 'motor', links, ask, 0);
    expect(open?.study.id).toBe('motor');
    expect(open?.html).not.toContain('pie del taller');
    expect((await readStudy(origin, library, 'sistemas', links, ask, 0))?.html).toBe(
      '<article><p>abierto</p></article>'.replace('<article>', '<article id="e-relato">'),
    );
    await readLibrary(origin, ask, 10);
    expect(ask).toHaveBeenCalledTimes(3);
    await readLibrary(origin, ask, 60_001);
    expect(ask).toHaveBeenCalledTimes(4);
  });
  it('is nothing when it is not listed, does not answer or is not a study', async () => {
    const origin = lab();
    const library = shapeLibrary(LIST)!;
    expect(await readStudy(origin, library, '../x', links, answers(pages), 0)).toBeNull();
    expect(await readStudy(origin, library, 'motor', links, answers({}), 0)).toBeNull();
    expect(
      await readStudy(origin, library, 'motor', links, answers({ 'motor.html': '<p>otra</p>' }), 0),
    ).toBeNull();
    expect(await readLibrary(lab(), vi.fn().mockRejectedValue(new Error('down')), 0)).toBeNull();
  });
  it('finds a picture by what it belongs to', async () => {
    const origin = lab();
    const ask = answers(pages);
    expect((await libraryImage(origin, { study: 'motor', photo: 0 }, ask, 0))?.type).toBe(
      'image/jpeg',
    );
    expect((await libraryImage(origin, { piece: 'screen-ayuda' }, ask, 0))?.body.byteLength).toBe(
      3,
    );
    expect(await libraryImage(origin, { study: 'motor', photo: 1 }, ask, 0)).toBeNull();
    expect(await libraryImage(origin, { study: 'motor', photo: 9 }, ask, 0)).toBeNull();
    expect(await libraryImage(origin, { study: 'nada', photo: 0 }, ask, 0)).toBeNull();
    expect(await libraryImage(origin, { piece: 'nada' }, ask, 0)).toBeNull();
    expect(await libraryImage(lab(), { piece: 'x' }, answers({}), 0)).toBeNull();
    const broken = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('.html')) return new Response(LIST);
      throw new Error('down');
    });
    expect(await libraryImage(lab(), { piece: 'screen-ayuda' }, broken, 0)).toBeNull();
  });
  it('knows a png by its ending', async () => {
    const png = LIST.replace('interfaz/ayuda.jpg', 'interfaz/ayuda.PNG');
    const ask = answers({ 'biblioteca.html': png, 'interfaz/ayuda.PNG': 'x' });
    expect((await libraryImage(lab(), { piece: 'screen-ayuda' }, ask, 0))?.type).toBe('image/png');
  });
});

describe('folders of the laboratory, in names and descriptions too', () => {
  it('cuts them wherever they are written, and keeps addresses of the web', () => {
    const raw =
      '<ul id="bib-estudios"><li><a href="a.html"><b>/tmp/x/a.md</b><span class="bib-linea">see /var/home/u/b and /run/media/u/c, https://example.com/media/d</span></a></li></ul>';
    const said = JSON.stringify(shapeLibrary(raw));
    expect(said).not.toMatch(/\/(tmp|var|run)\//);
  });
});
