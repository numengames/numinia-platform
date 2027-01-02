// Deferred plaza panels: a download that hangs or fails must not leave the panel blocked for the rest of the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { montarDialogoPuerta } from "../apps/plaza/dialogo-puerta.ts";
import { montarCable } from "../apps/plaza/cable.ts";

const turn = () => new Promise((r) => setTimeout(r, 20));
type Node = Record<string, any>;
const node = (tag = ""): Node => {
  const on: Record<string, ((e: unknown) => void)[]> = {};
  return { tag, hidden: false, textContent: "", children: [] as Node[], style: { setProperty() {} }, dataset: {},
    append(...c: Node[]) { this.children.push(...c); }, replaceChildren(...c: Node[]) { this.children = c; },
    setAttribute() {}, addEventListener(t: string, f: (e: unknown) => void) { (on[t] ??= []).push(f); }, focus() {}, contains: () => false,
    fire(t: string, e: unknown) { for (const f of on[t] ?? []) f(e); } };
};
const g = globalThis as unknown as Record<string, unknown>;
const withGlobals = async (values: Record<string, unknown>, run: () => Promise<void>) => {
  const old = Object.fromEntries(Object.keys(values).map((k) => [k, g[k]]));
  Object.assign(g, values);
  try { await run(); } finally { Object.assign(g, old); }
};

test("a dialogue box download that never ends still shows the line, the answers and goodbye", () =>
  withGlobals({ document: { createElement: node, activeElement: null }, addEventListener() {} }, async () => {
    const box = node(); box.hidden = true;
    let talking = false, changed: (q: string) => void = () => {};
    const chosen: number[] = [];
    const ctl = { dialogo: () => (talking ? { pnj: "a", nombre: "A", texto: "Hello?", opciones: ["yes", "no"] } : null), elegir: (n: number) => chosen.push(n), adios() {}, alCambiar: (f: (q: string) => void) => { changed = f; } };
    const mount = montarDialogoPuerta as unknown as (...a: unknown[]) => void;
    const hang = registerHooks({ load(url, context, next) {
      return url.endsWith("/apps/plaza/dialogo.ts") ? { format: "module", source: "await new Promise(() => {});", shortCircuit: true } : next(url, context);
    } });
    mount(ctl, box, {});
    const { primerCuadroDado } = await import("../apps/plaza/primer-cuadro.ts");
    talking = true;
    primerCuadroDado(); await turn(); hang.deregister();
    assert.equal(box.hidden, false, "already talking on the first frame");
    talking = false; changed("dialogo");
    assert.equal(box.hidden, true);
    talking = true; changed("dialogo");
    assert.equal(box.hidden, false);
    const answers = box.children.find((c: Node) => c.className === "opciones");
    answers?.children[1]?.fire("click", { detail: 1 });
    assert.deepEqual(chosen, [2]);
    talking = false; changed("dialogo");
    assert.equal(box.hidden, true);
  }));

test("the cable list is asked for again after its download failed", async () => {
  let asked = 0, reopen: () => void = () => {};
  const said: string[] = [];
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier !== "./lista-mundo.ts") return next(specifier, context);
    asked++; throw new Error("offline");
  } });
  const drawer = node();
  try {
    await withGlobals({
      document: { getElementById: (id: string) => (id === "cajon-cable" ? drawer : null), createElement: node },
      MutationObserver: class { f: () => void; constructor(f: () => void) { this.f = f; } observe(target: unknown) { if (target === drawer) reopen = this.f; } disconnect() {} },
    }, async () => {
      montarCable({ constructor: { estado: { puede: true } }, decir: (t: string) => said.push(t) } as never);
      await turn();
      drawer.hidden = true; reopen(); drawer.hidden = false; reopen(); await turn();
    });
  } finally { hooks.deregister(); }
  assert.equal(asked, 2);
  assert.equal(said.length, 2, "each failure is told to the player");
});

test("no deferred panel keeps a rejected download for ever", () => {
  const read = (f: string): string => readFileSync(new URL(`../apps/plaza/${f}.ts`, import.meta.url), "utf8");
  const main = read("main");
  assert.match(main, /panelOnDemand\(\(\) => import\("\.\/informe-director\.ts"\)/);
  // A bare memoized import() would keep a hung download for ever.
  for (const f of ["main", "montar-piezas"]) assert.equal(read(f).match(/\?\?= import\(/g), null, f);
  // Each single-mount slot sits on a bounded download and is cleared when it fails.
  for (const [file, chunk, slot, reset] of [
    ["pantalla-panel", "trozoPantallaPanel", "pantallaPanel", /pantallaPanel = null/],
    ["pantalla-solicitudes", "requestsChunk", "liveInbox", /liveInbox = undefined/],
  ] as const) {
    assert.ok(main.includes(`const ${chunk} = boundedLoad(() => import("./${file}.ts"), Infinity);`), file);
    assert.ok(main.includes(`${slot} ??= ${chunk}.get().then(`), slot);
    assert.match(main, reset);
  }
  assert.match(main, /cargarOtraVez\(\{ dlg, cuerpo, decir,/);
  // Lazy: none of these pieces may come back as a static import (type-only imports are erased).
  assert.doesNotMatch(main, /^import (?!type )[^\n]*"\.\/(pantalla-panel|pantalla-solicitudes|elegir-avatar-otra|informe-director)\.ts"/m);
});
