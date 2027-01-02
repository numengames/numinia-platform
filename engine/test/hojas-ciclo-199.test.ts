// The life of the stylesheet error detector: it leaves the head at the deadline without losing a late failure, and a
// sheet asked again by overlapping calls gets one link. Fake DOM and simulated clock: no browser, nothing really waits.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { conSusHojas } from "../apps/plaza/hojas.ts";

const DEADLINE = 30_000;
const flush = (): Promise<void> => new Promise((r) => setImmediate(r)); // setImmediate is not mocked

type Listener = (e: { target: Link }) => void;

class Link {
  rel = "stylesheet"; crossOrigin = ""; href = "";
  sheet: object | null = null;
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  own = new Set<Listener>();
  list: Link[] | null = null;
  addEventListener(_: string, f: Listener): void { this.own.add(f); }
  remove(): void { const i = this.list?.indexOf(this) ?? -1; if (i >= 0) this.list!.splice(i, 1); this.list = null; }
}

function dom(t: TestContext) {
  const capture = new Set<Listener>(), links: Link[] = [], asked: Link[] = [];
  const head = {
    addEventListener: (_: string, f: Listener) => { capture.add(f); },
    removeEventListener: (_: string, f: Listener) => { capture.delete(f); },
    querySelectorAll: () => [...links],
    append: (l: Link) => { l.list = links; links.push(l); asked.push(l); },
  };
  const g = globalThis as Record<string, unknown>;
  g.document = { head, createElement: () => new Link() };
  g.HTMLLinkElement = Link;
  t.after(() => { delete g.document; delete g.HTMLLinkElement; });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  return {
    capture, links, asked,
    /** A link somebody else put in the head (the bundler's preload). */
    add(href: string): Link { const l = new Link(); l.href = href; l.list = links; links.push(l); return l; },
    // as in a browser: the head's capture listeners, then the link's own, even if the first ones removed it
    fail(l: Link): void { for (const f of [...capture]) f({ target: l }); for (const f of [...l.own]) f({ target: l }); l.onerror?.(); },
    load(l: Link): void { l.sheet = {}; l.onload?.(); },
    async tick(ms: number): Promise<void> { await flush(); t.mock.timers.tick(ms); await flush(); },
  };
}

const hung = (): Promise<never> => new Promise<never>(() => {});

test("a hung attempt releases the head listener at the deadline", async (t) => {
  const d = dom(t);
  void conSusHojas(hung)();
  await d.tick(DEADLINE - 1);
  assert.equal(d.capture.size, 1);
  await d.tick(1);
  assert.equal(d.capture.size, 0);
});

test("a newer attempt keeps the head listener until its own deadline", async (t) => {
  const d = dom(t), load = conSusHojas(hung);
  void load();
  await d.tick(DEADLINE - 10);
  void load();
  await d.tick(10);
  assert.equal(d.capture.size, 1);
  await d.tick(DEADLINE - 10);
  assert.equal(d.capture.size, 0);
});

for (const when of ["asked at once", "asked later, before the deadline"] as const) {
  test(`a sheet ${when} that fails after the deadline is asked again before the next load`, async (t) => {
    const d = dom(t);
    let calls = 0, sheet!: Link, askLater = (): void => {};
    const load = conSusHojas(() => {
      if (++calls > 1) return Promise.resolve("styled");
      const ask = (): void => { sheet = d.add("/piece.css"); };
      if (when === "asked at once") ask(); else askLater = ask;
      return hung();
    });
    void load();
    askLater();
    await d.tick(DEADLINE);
    assert.equal(d.capture.size, 0);
    d.fail(sheet);
    assert.deepEqual(d.links, []);
    const next = load();
    await d.tick(0);
    assert.deepEqual([calls, d.asked.map((l) => l.href)], [1, ["/piece.css"]]); // not loaded before its sheet is in
    d.load(d.asked[0]);
    assert.equal(await next, "styled");
  });
}

test("a sheet already pending when the attempt starts is noted past the deadline", async (t) => {
  const d = dom(t);
  let calls = 0;
  const other = conSusHojas(() => (++calls === 1 ? hung() : Promise.resolve("styled")));
  const sheet = d.add("/shared.css");
  void other();
  await d.tick(DEADLINE);
  d.fail(sheet);
  void other().catch(() => {});
  await d.tick(0);
  assert.deepEqual(d.asked.map((l) => l.href), ["/shared.css"]);
});

async function failedOnce(d: ReturnType<typeof dom>, href: string, load: () => Promise<string>): Promise<void> {
  const first = load();
  const sheet = d.add(href);
  d.fail(sheet);
  await assert.rejects(first, /css/);
}

test("overlapping retries share one link per sheet", async (t) => {
  const d = dom(t);
  let calls = 0, reject!: (e: Error) => void;
  const load = conSusHojas(() => (++calls === 1 ? new Promise<string>((_, no) => { reject = no; }) : Promise.resolve("styled")));
  await failedOnce({ ...d, fail: (l) => { d.fail(l); reject(new Error("css")); } }, "/piece.css", load);
  const a = load(), b = load();
  await d.tick(0);
  assert.equal(d.asked.length, 1);
  assert.equal(calls, 1);
  d.load(d.asked[0]);
  assert.deepEqual(await Promise.all([a, b]), ["styled", "styled"]);
  assert.equal(d.links.length, 1);
});

test("a sheet asked again that never settles fails at the deadline and the next call asks anew", async (t) => {
  const d = dom(t);
  let calls = 0, reject!: (e: Error) => void;
  const load = conSusHojas(() => (++calls === 1 ? new Promise<string>((_, no) => { reject = no; }) : Promise.resolve("styled")));
  await failedOnce({ ...d, fail: (l) => { d.fail(l); reject(new Error("css")); } }, "/piece.css", load);
  const a = load(), b = load();
  const outcome = Promise.allSettled([a, b]);
  await d.tick(DEADLINE);
  assert.deepEqual(d.links, []); // checked before awaiting, so a pending call fails the test instead of hanging it
  assert.deepEqual((await outcome).map((r) => r.status), ["rejected", "rejected"]);
  assert.equal(calls, 1); // nothing was loaded without its sheet
  const next = load();
  await d.tick(0);
  assert.equal(d.asked.length, 2);
  d.load(d.asked[1]);
  assert.equal(await next, "styled");
});
