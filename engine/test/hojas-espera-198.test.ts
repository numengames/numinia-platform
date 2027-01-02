// A deferred load that outlives its deadline can overlap with the retry on the same conSusHojas wrapper. The stylesheet
// error detector must stay while any call is in flight. Minimal fake DOM: no browser, no timers.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { conSusHojas } from "../apps/plaza/hojas.ts";

class Link {
  rel = "stylesheet"; crossOrigin = ""; href = "";
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  remove(): void {}
}

function dom(t: TestContext): { listeners: Set<unknown>; asked: Link[]; fail(href: string): void } {
  // like the real head: the same function is registered once
  const listeners = new Set<(e: unknown) => void>(), asked: Link[] = [];
  const head = {
    addEventListener: (_: string, f: (e: unknown) => void) => { listeners.add(f); },
    removeEventListener: (_: string, f: (e: unknown) => void) => { listeners.delete(f); },
    append: (l: Link) => { asked.push(l); queueMicrotask(() => l.onload?.()); },
  };
  const g = globalThis as Record<string, unknown>;
  g.document = { head, createElement: () => new Link() };
  g.HTMLLinkElement = Link;
  t.after(() => { delete g.document; delete g.HTMLLinkElement; });
  const fail = (href: string): void => { const l = new Link(); l.href = href; for (const f of listeners) f({ target: l }); };
  return { listeners, asked, fail };
}

function deferred(): { promise: Promise<string>; resolve(v: string): void; reject(e: Error): void } {
  let resolve!: (v: string) => void, reject!: (e: Error) => void;
  const promise = new Promise<string>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

for (const late of ["succeeds", "fails"] as const) {
  test(`the first attempt ${late} late: the second keeps its detector and asks for the sheet again`, async (t) => {
    const d = dom(t), first = deferred(), second = deferred(), queue = [first, second];
    const load = conSusHojas(() => queue.shift()?.promise ?? Promise.resolve("third"));
    const a = load(), b = load();
    if (late === "succeeds") { first.resolve("first"); await a; } else { first.reject(new Error("late")); await assert.rejects(a); }
    assert.equal(d.listeners.size, 1);
    d.fail("/piece.css");
    second.reject(new Error("css"));
    await assert.rejects(b, /css/);
    assert.equal(d.listeners.size, 0);
    assert.equal(await load(), "third");
    assert.deepEqual(d.asked.map((l) => l.href), ["/piece.css"]);
  });
}

test("the second attempt ends first: a sheet failing for the first one is still noted", async (t) => {
  const d = dom(t), first = deferred(), queue = [first];
  const load = conSusHojas(() => queue.shift()?.promise ?? Promise.resolve("later"));
  const a = load();
  assert.equal(await load(), "later");
  d.fail("/piece.css");
  first.reject(new Error("css"));
  await assert.rejects(a);
  assert.equal(d.listeners.size, 0);
  await load();
  assert.equal(d.asked.length, 1);
});

test("attempts that never settle leave one listener, however many they are", (t) => {
  const d = dom(t), load = conSusHojas(() => new Promise<never>(() => {}));
  for (let i = 0; i < 5; i++) void load();
  assert.equal(d.listeners.size, 1);
});
