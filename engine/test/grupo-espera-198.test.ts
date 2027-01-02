// The group report's wait for the server has an end: closing or running out of time drops it, a late answer does nothing,
// and asking again while it waits sends nothing twice.
import { test } from "node:test";
import assert from "node:assert/strict";

class Fake {
  tag: string; id = ""; textContent = ""; srcdoc = ""; hidden = false; disabled = false; open = false; download = "";
  style: Record<string, string> = {}; children: Fake[] = []; listeners: Record<string, () => void> = {};
  constructor(tag = "div") { this.tag = tag; }
  append(...c: unknown[]): void { for (const x of c) if (x instanceof Fake) this.children.push(x); }
  appendChild(c: Fake): Fake { this.append(c); return c; }
  replaceChildren(...c: Fake[]): void { this.children = []; this.append(...c); }
  setAttribute(): void {}
  addEventListener(t: string, f: () => void): void { this.listeners[t] = f; }
  showModal(): void { this.open = true; }
  close(): void { this.open = false; this.listeners.close?.(); }
  click(): void { if (this.tag === "a") saved.push(this.download); this.listeners.click?.(); }
  remove(): void {}
  all(): Fake[] { return [this, ...this.children.flatMap((c) => c.all())]; }
}
const saved: string[] = [];
const body = new Fake();
Object.assign(globalThis, { document: {
  body, documentElement: { style: { getPropertyValue: () => "" } },
  createElement: (tag: string) => new Fake(tag), createTextNode: () => new Fake(),
} });

const { crearInformeDirector } = await import("../apps/plaza/informe-director.ts");

const result = { generado: "2026-12-30T10:11:12.000Z", jugadores: [] };

function panel() {
  body.children = []; saved.length = 0;
  let arrive!: (d: typeof result) => void, asked = 0;
  const p = crearInformeDirector({ fuente: { pedir: () => { asked++; return { ok: true }; }, alLlegar: (fn) => { arrive = fn; return () => {}; } }, mundo: () => "World" });
  const dlg = body.children[0]!;
  return {
    p, dlg, asked: () => asked, arrive: () => arrive(result),
    frame: dlg.all().find((n) => n.tag === "iframe")!,
    status: () => dlg.all().find((n) => n.tag === "p")!.textContent,
  };
}

function timers(t: import("node:test").TestContext): void {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(URL, "createObjectURL", () => "blob:test");
  t.mock.method(URL, "revokeObjectURL", () => {});
}

test("an answer that never comes ends the wait, and the late one neither draws nor saves", (t) => {
  timers(t);
  const c = panel();
  c.p.descargar();
  assert.match(c.status(), /Loading/);
  t.mock.timers.tick(20_000);
  assert.match(c.status(), /did not arrive/);
  c.arrive();
  assert.deepEqual([c.frame.srcdoc, saved.length], ["", 0]);
  c.p.abrir();
  assert.equal(c.asked(), 2, "opening again asks again");
  c.arrive();
  assert.notEqual(c.frame.srcdoc, "");
  assert.equal(saved.length, 0, "the dropped download does not come back");
});

test("asking again while it waits sends one request and saves one file", (t) => {
  timers(t);
  const c = panel();
  c.p.abrir(); c.p.descargar(); c.p.descargar(); c.p.abrir();
  assert.equal(c.asked(), 1);
  c.arrive(); c.arrive();
  assert.equal(saved.length, 1);
  t.mock.timers.tick(20_000);
  assert.equal(c.status(), "", "an answered wait leaves no timer behind");
});

for (const [how, close] of [["the button", (c: ReturnType<typeof panel>) => c.p.cerrar()], ["Escape", (c: ReturnType<typeof panel>) => c.dlg.close()]] as const) {
  test(`closing with ${how} drops the wait`, (t) => {
    timers(t);
    const c = panel();
    c.p.descargar(); close(c); c.arrive();
    t.mock.timers.tick(20_000);
    assert.deepEqual([c.frame.srcdoc, saved.length], ["", 0]);
    assert.doesNotMatch(c.status(), /did not arrive/);
    c.p.abrir();
    assert.equal(c.asked(), 2);
  });
}
