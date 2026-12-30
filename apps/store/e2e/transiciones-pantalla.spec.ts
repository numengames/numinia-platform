/**
 * Contract of the wait bar (src/scripts/transiciones-pantalla.ts + styles/transiciones-pantalla.css),
 * measured in a real browser on synthetic pages served from loopback: no dev server, no network, no
 * site data. The REAL script (compiled on the fly with esbuild) and the REAL stylesheet are inlined in
 * every page; VA_SCRIPT can point the run at another build of the script (the regression check).
 *
 * What it pins down:
 *  - times: the flag is set at the click, the bar is drawn only after 300 ms (never for a quick answer),
 *    every wait is cleared by 15 s, and a second wait restarts that clock;
 *  - normal navigation: the script listens and never cancels, never touches history, never writes any
 *    other attribute (theme, class, style) of the page;
 *  - back / forward restored from the cache: the page comes back clean;
 *  - Escape clears it; a fragment link into this same document never sets it;
 *  - a download (the attribute) never sets it, a download served by the answer is cleared by the 15 s;
 *  - another tab or window (target, modifiers, another origin) never sets it;
 *  - the button that sends decides (formaction, formmethod, formtarget), a field named like a form
 *    property does not fool it, a button that sends nothing sets nothing, and an event another handler
 *    took over sets nothing, whichever order the handlers run in.
 *
 *   npx playwright test -c playwright.transiciones.config.ts
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { transformSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH =
  process.env['VA_SCRIPT'] ??
  fileURLToPath(new URL('../src/scripts/transiciones-pantalla.ts', import.meta.url));
const CSS = readFileSync(
  fileURLToPath(new URL('../src/styles/transiciones-pantalla.css', import.meta.url)),
  'utf8',
);
const COMPILED = transformSync(readFileSync(SCRIPT_PATH, 'utf8'), {
  loader: 'ts',
  format: 'iife',
  minify: true,
  legalComments: 'none',
}).code;

const FLAG = 'data-va-espera';

/** Recorder, injected before the page's own scripts: every flag change, every other attribute change, the
 *  bar's first visible frame, and any call to preventDefault / history writers (the script must make none). */
const HARNESS = `(() => {
  const read = (k) => JSON.parse(sessionStorage.getItem(k) || '[]');
  const push = (k, v) => { const l = read(k); l.push(v); sessionStorage.setItem(k, JSON.stringify(l)); };
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.attributeName === '${FLAG}') {
        const on = r.target.hasAttribute('${FLAG}');
        push('va-flag', { doc: location.pathname, on, t: performance.now() });
        // Also told to the test runner through the console (a binding would keep the page out of the
        // back/forward cache): reachable while a slow navigation holds the page's own context.
        console.debug('va-note ' + JSON.stringify({ kind: 'flag', on }));
        if (on) setTimeout(() => console.debug('va-note ' + JSON.stringify({ kind: 'bar120', w: document.querySelector('.va-barra')?.getBoundingClientRect().width ?? -1 })), 120);
      }
      else push('va-other', { doc: location.pathname, attr: r.attributeName });
    }
  }).observe(document, { subtree: true, attributes: true });
  const wrap = (proto, name, tag) => {
    const orig = proto[name];
    proto[name] = function (...a) { push('va-calls', tag); return orig.apply(this, a); };
  };
  wrap(History.prototype, 'pushState', 'pushState');
  wrap(History.prototype, 'replaceState', 'replaceState');
  wrap(Event.prototype, 'preventDefault', 'preventDefault');
  addEventListener('click', () => { window.__clicked = performance.now(); }, true);
  addEventListener('pageshow', (e) => { window.__persisted = (window.__persisted || []).concat(e.persisted); });
  const sample = () => {
    const bar = document.querySelector('.va-barra');
    if (bar) {
      const w = bar.getBoundingClientRect().width;
      const o = parseFloat(getComputedStyle(bar).opacity);
      if (w > 0 && o > 0) {
        const key = 'va-vis:' + location.pathname;
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify({ t: performance.now(), clicked: window.__clicked ?? null }));
      }
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
})();`;

let server: Server;
const sockets = new Set<Socket>();
let ORIGIN = '';
let OTHER = '';

function host(res: ServerResponse): void {
  const body = `<!doctype html><html lang="en" data-theme="oscuro" class="tema"><head><meta charset="utf-8"><title>host</title>
<style>${CSS}\n body{margin:0;min-height:2000px} #sec{margin-top:900px}</style></head><body>
<div class="va-barra" aria-hidden="true"></div>
<nav>
  <a id="rapido" href="/fast">fast</a>
  <a id="lento" href="/slow?ms=1500">slow</a>
  <a id="cuelga" href="/hang">hang</a>
  <a id="cuelga2" href="/hang?2">hang 2</a>
  <a id="frag" href="#sec">fragment</a>
  <a id="frag-vacio" href="#">empty fragment</a>
  <a id="frag-abs" href="/#sec">fragment, absolute path</a>
  <a id="misma" href="/">same page, no fragment</a>
  <a id="descarga" href="/file" download>download attr</a>
  <a id="archivo" href="/file">attachment answer</a>
  <a id="fuera" href="${OTHER}/hang">other origin</a>
  <a id="blank" href="/open" target="_blank">blank</a>
  <a id="nombrada" href="/open" target="otra">named</a>
  <a id="abre" href="/open">opens in a window when Ctrl or Shift is held</a>
  <a id="top" href="/hang" target="_top">top</a>
  <a id="self" href="/hang" target="_self">self</a>
  <a id="mailto" href="mailto:nadie@example.invalid">mail</a>
  <a id="tomado" href="/hang">taken later</a>
  <a id="tomado-antes" href="/hang">taken before</a>
  <span id="dentro"><a id="enlace-hijo" href="/hang"><b id="hijo">child</b></a></span>
</nav>
<section id="sec">target</section>
<form id="f-get" action="/hang"><input name="q" value="x"><button id="enviar">send</button><button id="no-envia" type="button">nothing</button><button id="reinicia" type="reset">reset</button></form>
<button id="enviar-ext" form="f-get">send from outside</button>
<form id="f-blank" action="/open" target="_blank"><button id="f-blank-ok">send blank</button></form>
<form id="f-nombrada" action="/open" target="otra"><button id="f-nombrada-ok">send named</button></form>
<form id="f-sub" action="/hang" target="_blank">
  <button id="sub-self" formtarget="_self">to this tab</button>
  <button id="sub-blank" formaction="/open" formtarget="_blank">to another tab</button>
  <button id="sub-action" formaction="/hang?b" formtarget="_self">other action, this tab</button>
  <button id="sub-fuera" formaction="${OTHER}/hang" formtarget="_self">other origin</button>
</form>
<form id="f-aqui" action="/hang">
  <button id="aqui-blank" formaction="/open" formtarget="_blank">to another tab</button>
  <button id="aqui-fuera" formaction="${OTHER}/hang">other origin</button>
  <button id="aqui-dialog" formmethod="dialog">dialog</button>
  <input id="aqui-input-sub" type="submit" formaction="/hang?c" value="input submit">
</form>
<form id="f-dialog" method="dialog"><button id="dialog-ok">close</button></form>
<form id="f-sombra-blank" action="/open" method="post" target="_blank"><input name="action" value="/otra"><input name="method" value="dialog"><input name="target" value="_self"><button id="sombra-blank-ok">send</button></form>
<form id="f-sombra-aqui" action="/hang" method="post" target="_self"><input name="action" value="/x"><input name="method" value="dialog"><input name="target" value="_blank"><button id="sombra-aqui-ok">send</button></form>
<form id="f-requerido" action="/hang"><input name="r" required><button id="requerido-ok">send</button></form>
<form id="f-tomado" action="/hang"><button id="form-tomado">send, taken</button></form>
<form id="f-tomado-antes" action="/hang"><button id="form-tomado-antes">send, taken before</button></form>
<form id="f-fuera" action="${OTHER}/hang"><button id="fuera-ok">send other origin</button></form>
<form id="f-rs" action="/hang"></form>
<script>
  /* A router-like handler that runs AFTER this script's (window, bubbling) and takes over the event. */
  addEventListener('click', (e) => { if (e.target.closest('#tomado')) e.preventDefault(); });
  addEventListener('submit', (e) => { if (e.target.id === 'f-tomado') e.preventDefault(); });
  /* A handler that runs BEFORE (capture on the document) and takes over the event. */
  document.addEventListener('click', (e) => { if (e.target.closest('#tomado-antes')) e.preventDefault(); }, true);
  document.addEventListener('submit', (e) => { if (e.target.id === 'f-tomado-antes') e.preventDefault(); }, true);
</script>
<script>${COMPILED}</script>
</body></html>`;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
}

function plain(res: ServerResponse, title: string): void {
  res
    .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    .end(
      `<!doctype html><html lang="en" data-theme="oscuro" class="tema"><head><meta charset="utf-8"><title>${title}</title><style>${CSS}</style></head><body><div class="va-barra" aria-hidden="true"></div><a id="sigue" href="/slow?ms=300">${title}</a><script>${COMPILED}</script></body></html>`,
    );
}

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    // An answer that never replaces the page (204, no content): the old page stays and the wait it set
    // stays on. (A request that never answers would also keep the page, but Playwright then holds every
    // locator action and assertion until that navigation ends, so the flag could not be read.)
    if (url.pathname === '/hang') {
      res.writeHead(204).end();
      return;
    }
    if (url.pathname === '/file') {
      res
        .writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': 'attachment; filename="datos.bin"',
        })
        .end('synthetic');
      return;
    }
    if (url.pathname === '/fast') return plain(res, 'fast');
    // Where a window opened on purpose lands (a 204 would never create one).
    if (url.pathname === '/open') return plain(res, 'open');
    if (url.pathname === '/slow') {
      const ms = Number(url.searchParams.get('ms') ?? '1000');
      // The wait comes from the address: keep it under a ceiling.
      setTimeout(() => plain(res, 'slow'), ms <= 10_000 ? ms : 10_000);
      return;
    }
    if (url.pathname === '/') return host(res);
    res.writeHead(404).end();
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const port = (server.address() as AddressInfo).port;
  ORIGIN = `http://127.0.0.1:${port}`;
  OTHER = `http://localhost:${port}`;
});

test.afterAll(async () => {
  for (const s of sockets) s.destroy();
  await new Promise<void>((ok) => server.close(() => ok()));
});

/** Opens the host page with the recorder in place; every other page the test opened is closed in `finally`. */
async function abrir(
  context: BrowserContext,
  run: (page: Page) => Promise<void>,
  setup?: (page: Page) => Promise<void>,
): Promise<void> {
  const page = await context.newPage();
  try {
    const heard: Note[] = [];
    notes.set(page, heard);
    page.on('console', (m) => {
      if (m.text().startsWith('va-note ')) heard.push(JSON.parse(m.text().slice(8)) as Note);
    });
    await page.addInitScript(HARNESS);
    await setup?.(page);
    await page.goto(`${ORIGIN}/`);
    await run(page);
  } finally {
    for (const p of context.pages()) await p.close().catch(() => undefined);
  }
}

const html = (page: Page) => page.locator('html');
type Note = { kind: 'flag'; on: boolean } | { kind: 'bar120'; w: number };
const notes = new WeakMap<Page, Note[]>();
/** The flag was raised on a page (told by the recorder, so it works while a slow navigation is pending:
 *  a locator assertion or page.evaluate would hold until that navigation ends). */
const flagOn = (page: Page, timeout = 5_000): Promise<void> =>
  expect
    .poll(() => notes.get(page)?.some((n) => n.kind === 'flag' && n.on) ?? false, { timeout })
    .toBe(true);
const log = (page: Page, key: string): Promise<Array<Record<string, unknown>>> =>
  page.evaluate((k) => JSON.parse(sessionStorage.getItem(k) ?? '[]'), key);
const flagChanges = async (page: Page): Promise<boolean[]> =>
  (await log(page, 'va-flag')).map((r) => r['on'] as boolean);
/** The flag was never raised on this page, with the event loop given time to raise it. */
async function neverRaised(page: Page): Promise<void> {
  await page.waitForTimeout(120);
  expect(await flagChanges(page)).toEqual([]);
  await expect(html(page)).not.toHaveAttribute(FLAG, '');
}
/** The same, for a click that opens a window: it must open, and the opener must stay clean. */
async function opensWindow(
  context: BrowserContext,
  page: Page,
  act: () => Promise<void>,
): Promise<void> {
  const [popup] = await Promise.all([context.waitForEvent('page'), act()]);
  await popup.close().catch(() => undefined);
  await neverRaised(page);
}

test.describe('times and normal navigation', () => {
  test('the script reads as a listener: no cancelling, no history, no storage, no network', () => {
    for (const banned of [
      /preventDefault|stopPropagation|stopImmediatePropagation/,
      /\bhistory\b|pushState|replaceState|\.assign\(|\.replace\(|\.reload\(|location\.href\s*=/,
      /localStorage|sessionStorage|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon/,
      /classList|setAttribute|\.style\b|\.className|data-theme|dataset\.(?!vaEspera)/,
    ]) {
      expect(COMPILED).not.toMatch(banned);
    }
    // The only thing it ever writes is the flag.
    expect(COMPILED.match(/dataset\[\w+\]|dataset\.\w+/g)?.length).toBeGreaterThan(0);
  });

  test('a quick link never shows the bar, and the flag is raised at the click and gone on the new page', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.locator('#rapido').click({ noWaitAfter: true });
      await page.waitForURL(`${ORIGIN}/fast`);
      // Read what the page we left recorded.
      const flag = (await log(page, 'va-flag')).filter((r) => r['doc'] === '/');
      expect(flag.map((r) => r['on'])).toEqual([true]);
      expect(await page.evaluate(() => sessionStorage.getItem('va-vis:/'))).toBeNull();
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      expect(await log(page, 'va-other')).toEqual([]);
    });
  });

  test('a slow answer shows the bar only after 300 ms; it is gone with the new page', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.locator('#lento').click({ noWaitAfter: true });
      await flagOn(page, 500);
      await expect
        .poll(() => notes.get(page)?.find((n) => n.kind === 'bar120') ?? null)
        .not.toBeNull();
      expect(notes.get(page)?.find((n) => n.kind === 'bar120')).toEqual({ kind: 'bar120', w: 0 }); // 120 ms in: nothing drawn
      await page.waitForURL(`${ORIGIN}/slow?ms=1500`);
      const seen = JSON.parse(
        (await page.evaluate(() => sessionStorage.getItem('va-vis:/'))) ?? 'null',
      );
      expect(seen).not.toBeNull();
      const delay = seen.t - seen.clicked;
      expect(delay).toBeGreaterThanOrEqual(290);
      expect(delay).toBeLessThan(700);
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      expect(await page.locator('.va-barra').evaluate((b) => b.getBoundingClientRect().width)).toBe(
        0,
      );
    });
  });

  test('reduced motion: the bar is still hidden for the first 300 ms and appears after', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      await abrir(context, async (page) => {
        await page.locator('#lento').click({ noWaitAfter: true });
        await page.waitForTimeout(120);
        expect(await page.locator('.va-barra').evaluate((b) => getComputedStyle(b).opacity)).toBe(
          '0',
        );
        await page.waitForURL(`${ORIGIN}/slow?ms=1500`);
        const seen = JSON.parse(
          (await page.evaluate(() => sessionStorage.getItem('va-vis:/'))) ?? 'null',
        );
        expect(seen.t - seen.clicked).toBeGreaterThanOrEqual(290);
      });
    } finally {
      await context.close();
    }
  });

  test('normal navigation is left alone: nothing cancelled, no history call, no other attribute touched', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      const before = await page.evaluate(() => ({
        len: history.length,
        theme: document.documentElement.getAttribute('data-theme'),
        cls: document.documentElement.className,
        style: document.documentElement.getAttribute('style'),
      }));
      await page.locator('#cuelga').click({ noWaitAfter: true });
      await expect(html(page)).toHaveAttribute(FLAG, '');
      const after = await page.evaluate(() => ({
        len: history.length,
        theme: document.documentElement.getAttribute('data-theme'),
        cls: document.documentElement.className,
        style: document.documentElement.getAttribute('style'),
        href: location.href,
      }));
      expect(after).toEqual({ ...before, href: `${ORIGIN}/` });
      expect(await log(page, 'va-calls')).toEqual([]); // no preventDefault, pushState, replaceState
      expect(await log(page, 'va-other')).toEqual([]);
    });
  });

  test('a link answered normally actually navigates (the script does not hold it back)', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.locator('#hijo').click({ noWaitAfter: true }); // a click on a child of the link
      await expect(html(page)).toHaveAttribute(FLAG, '');
      await page.goto(`${ORIGIN}/fast`);
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      await page.locator('#sigue').click({ noWaitAfter: true });
      await page.waitForURL(`${ORIGIN}/slow?ms=300`);
    });
  });

  test('the wait is cleared by itself after 15 s, and a second wait restarts that clock', async ({
    context,
  }) => {
    await abrir(
      context,
      async (page) => {
        await page.locator('#cuelga').click({ noWaitAfter: true });
        await expect(html(page)).toHaveAttribute(FLAG, '');
        await page.clock.runFor(10_000);
        await expect(html(page)).toHaveAttribute(FLAG, '');
        await page.locator('#cuelga2').click({ noWaitAfter: true }); // the second click re-arms the 15 s
        await page.clock.runFor(10_000);
        await expect(html(page)).toHaveAttribute(FLAG, ''); // 20 s after the first wait: still the second one
        await page.clock.runFor(5_100);
        await expect(html(page)).not.toHaveAttribute(FLAG, '');
        // One raise, one clear: nothing left behind.
        expect(await flagChanges(page)).toEqual([true, true, false]);
      },
      (page) => page.clock.install(),
    );
  });
});

test.describe('back and forward', () => {
  test('a page restored from the cache comes back clean, back and forward', async ({ context }) => {
    await abrir(context, async (page) => {
      await page.locator('#lento').click({ noWaitAfter: true }); // a wait is on when the page is frozen
      await flagOn(page);
      await page.waitForURL(`${ORIGIN}/slow?ms=1500`);
      await page.goBack({ waitUntil: 'commit' });
      await page.waitForURL(`${ORIGIN}/`, { waitUntil: 'commit' }); // a restored page fires no load
      const persisted = await page.evaluate(
        () => (window as unknown as { __persisted: boolean[] }).__persisted,
      );
      expect(persisted).toEqual([false, true]); // really from the cache, not a reload
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      expect((await log(page, 'va-flag')).map((r) => r['on'])).toEqual([true, false]); // raised, then cleared by pageshow
      await page.goForward({ waitUntil: 'commit' });
      await page.waitForURL(`${ORIGIN}/slow?ms=1500`, { waitUntil: 'commit' });
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      await page.goBack({ waitUntil: 'commit' });
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
    });
  });

  test('a wait left on a frozen page does not wait 15 s to go: it is cleared at once on return', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.locator('#rapido').click({ noWaitAfter: true });
      await page.waitForURL(`${ORIGIN}/fast`);
      const t0 = Date.now();
      await page.goBack({ waitUntil: 'commit' });
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      expect(Date.now() - t0).toBeLessThan(5_000);
    });
  });
});

test.describe('Escape', () => {
  test('Escape clears a wait that was on', async ({ context }) => {
    await abrir(context, async (page) => {
      await page.locator('#cuelga').click({ noWaitAfter: true });
      await expect(html(page)).toHaveAttribute(FLAG, '');
      await page.keyboard.press('Escape');
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
      expect(await flagChanges(page)).toEqual([true, false]);
    });
  });

  test('Escape with no wait on changes nothing', async ({ context }) => {
    await abrir(context, async (page) => {
      await page.keyboard.press('Escape');
      await neverRaised(page);
    });
  });

  test('a later wait is not cut short by an old Escape, and Escape cuts the 15 s timer too', async ({
    context,
  }) => {
    await abrir(
      context,
      async (page) => {
        await page.locator('#cuelga').click({ noWaitAfter: true });
        await expect(html(page)).toHaveAttribute(FLAG, ''); // the wait starts after the click's own handlers
        await page.keyboard.press('Escape');
        await expect(html(page)).not.toHaveAttribute(FLAG, '');
        await page.locator('#cuelga2').click({ noWaitAfter: true });
        await expect(html(page)).toHaveAttribute(FLAG, '');
        await page.keyboard.press('Escape');
        await page.clock.runFor(20_000);
        await expect(html(page)).not.toHaveAttribute(FLAG, '');
        expect(await flagChanges(page)).toEqual([true, false, true, false]); // the timer fired on nothing: no extra change
      },
      (page) => page.clock.install(),
    );
  });
});

test.describe('fragment', () => {
  for (const id of ['frag', 'frag-vacio', 'frag-abs']) {
    test(`#${id} loads nothing and sets no wait`, async ({ context }) => {
      await abrir(context, async (page) => {
        await page.locator(`#${id}`).click({ noWaitAfter: true });
        await neverRaised(page);
        expect(new URL(page.url()).origin).toBe(ORIGIN);
      });
    });
  }

  test('a link to this very page without a fragment reloads it, so it does wait', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.evaluate(() => ((window as unknown as { __old: boolean }).__old = true));
      // A fast reload may replace the document before the deferred wait check runs.
      // Hold this response so the assertion measures a wait rather than that timing race.
      await page.route(
        page.url(),
        async (route) => {
          const response = await route.fetch();
          await new Promise((resolve) => setTimeout(resolve, 400));
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      await Promise.all([
        page.waitForEvent('framenavigated'),
        page.locator('#misma').click({ noWaitAfter: true }),
      ]);
      await page.waitForLoadState('load');
      // A new document: the marker of the old one is gone, and it was raised on the old one.
      expect(
        await page.evaluate(() => (window as unknown as { __old?: boolean }).__old),
      ).toBeUndefined();
      expect((await log(page, 'va-flag')).map((r) => r['on'])).toEqual([true]);
      await expect(html(page)).not.toHaveAttribute(FLAG, '');
    });
  });
});

test.describe('download', () => {
  test('a link with the download attribute sets no wait', async ({ context }) => {
    await abrir(context, async (page) => {
      const dl = page.waitForEvent('download').catch(() => null);
      await page.locator('#descarga').click({ noWaitAfter: true });
      await dl;
      await neverRaised(page);
    });
  });

  test('a download served by the answer leaves the page in place: the wait it set is cleared by the 15 s', async ({
    context,
  }) => {
    await abrir(
      context,
      async (page) => {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('#archivo').click({ noWaitAfter: true }),
        ]);
        expect(download.suggestedFilename()).toBe('datos.bin');
        await expect(html(page)).toHaveAttribute(FLAG, ''); // we cannot know it is a download until it is one
        await page.clock.runFor(15_100);
        await expect(html(page)).not.toHaveAttribute(FLAG, '');
        expect(page.url()).toBe(`${ORIGIN}/`);
      },
      (page) => page.clock.install(),
    );
  });
});

test.describe('another tab', () => {
  test('target=_blank, a named window, Ctrl, Shift, Meta and middle click set no wait', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await opensWindow(context, page, () => page.locator('#blank').click({ noWaitAfter: true }));
      await opensWindow(context, page, () =>
        page.locator('#nombrada').click({ noWaitAfter: true }),
      );
      await opensWindow(context, page, () =>
        page.locator('#abre').click({ noWaitAfter: true, modifiers: ['Control'] }),
      );
      await opensWindow(context, page, () =>
        page.locator('#abre').click({ noWaitAfter: true, modifiers: ['Shift'] }),
      );
      await page
        .locator('#cuelga')
        .click({ noWaitAfter: true, modifiers: ['Meta'] })
        .catch(() => undefined);
      await page
        .locator('#cuelga')
        .click({ noWaitAfter: true, button: 'middle' })
        .catch(() => undefined);
      for (const p of context.pages()) if (p !== page) await p.close().catch(() => undefined);
      await neverRaised(page);
    });
  });

  test('a link to another origin sets no wait; mailto neither', async ({ context }) => {
    await abrir(context, async (page) => {
      await page
        .locator('#mailto')
        .click({ noWaitAfter: true })
        .catch(() => undefined);
      await neverRaised(page);
      await page.locator('#fuera').click({ noWaitAfter: true });
      await page.waitForTimeout(150);
      expect(await flagChanges(page).catch(() => [])).toEqual([]);
    });
  });

  test('target=_top and target=_self in the top page do leave this tab: they wait', async ({
    context,
  }) => {
    for (const id of ['top', 'self']) {
      await abrir(context, async (page) => {
        await page.locator(`#${id}`).click({ noWaitAfter: true });
        await expect(html(page)).toHaveAttribute(FLAG, '');
      });
    }
  });
});

test.describe('the button that sends', () => {
  const waits = async (context: BrowserContext, id: string): Promise<void> =>
    abrir(context, async (page) => {
      await page.locator(`#${id}`).click({ noWaitAfter: true });
      await expect(html(page)).toHaveAttribute(FLAG, '');
      expect(await log(page, 'va-calls')).toEqual([]);
    });
  const doesNotWait = async (context: BrowserContext, id: string, opens = false): Promise<void> =>
    abrir(context, async (page) => {
      if (opens)
        await opensWindow(context, page, () => page.locator(`#${id}`).click({ noWaitAfter: true }));
      else {
        await page.locator(`#${id}`).click({ noWaitAfter: true });
        await neverRaised(page);
      }
    });

  test('a plain submit button, one outside the form (form=), and requestSubmit() wait', async ({
    context,
  }) => {
    await waits(context, 'enviar');
    await waits(context, 'enviar-ext');
    await abrir(context, async (page) => {
      await page.evaluate(() =>
        (document.getElementById('f-rs') as HTMLFormElement).requestSubmit(),
      );
      await expect(html(page)).toHaveAttribute(FLAG, '');
    });
  });

  test('buttons that send nothing set nothing: type=button, type=reset, invalid required field', async ({
    context,
  }) => {
    await doesNotWait(context, 'no-envia');
    await doesNotWait(context, 'reinicia');
    await doesNotWait(context, 'requerido-ok');
  });

  test('the form target decides when the button has none of its own', async ({ context }) => {
    await doesNotWait(context, 'f-blank-ok', true);
    await doesNotWait(context, 'f-nombrada-ok', true);
  });

  test('formtarget of the button beats the form target, both ways', async ({ context }) => {
    await waits(context, 'sub-self'); // form says _blank, button says _self
    await doesNotWait(context, 'sub-blank', true);
    await doesNotWait(context, 'aqui-blank', true); // form says nothing, button says _blank
  });

  test('formaction of the button decides where it goes', async ({ context }) => {
    await waits(context, 'sub-action');
    await waits(context, 'aqui-input-sub'); // <input type=submit formaction>
    await doesNotWait(context, 'sub-fuera'); // same-tab, but to another origin
    await doesNotWait(context, 'aqui-fuera');
    await doesNotWait(context, 'fuera-ok');
  });

  test('a dialog form, or a button with formmethod=dialog, loads nothing and sets no wait', async ({
    context,
  }) => {
    await doesNotWait(context, 'dialog-ok');
    await doesNotWait(context, 'aqui-dialog');
  });

  test('fields named action / method / target do not hide the form properties', async ({
    context,
  }) => {
    await doesNotWait(context, 'sombra-blank-ok', true); // real target is _blank
    await waits(context, 'sombra-aqui-ok'); // real method is post, real target _self
  });
});

test.describe('an event another handler took over', () => {
  test('a click taken by a handler that runs later sets no wait, and leaves nothing stuck', async ({
    context,
  }) => {
    await abrir(context, async (page) => {
      await page.locator('#tomado').click({ noWaitAfter: true });
      await neverRaised(page);
    });
  });

  test('a click taken by a handler that runs earlier sets no wait', async ({ context }) => {
    await abrir(context, async (page) => {
      await page.locator('#tomado-antes').click({ noWaitAfter: true });
      await neverRaised(page);
    });
  });

  test('a submit taken later, or earlier, sets no wait', async ({ context }) => {
    await abrir(context, async (page) => {
      await page.locator('#form-tomado').click({ noWaitAfter: true });
      await neverRaised(page);
      await page.locator('#form-tomado-antes').click({ noWaitAfter: true });
      await neverRaised(page);
    });
  });
});
