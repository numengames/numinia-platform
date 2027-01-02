// One answer per line: a second press while the first is on the wire must not answer the NEXT line, and a legitimate next
// choice (after the server replied, whatever it replied) is never blocked. Real example adventure, real misiones client.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { montarDialogo } from "../apps/plaza/dialogo.ts";
import { keeper } from "./util/base.ts";

const leer = lectorAventura(new URL("../aventuras/ejemplo", import.meta.url).pathname);
const EJEMPLO = { misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas") };

function talking(clock: () => number = () => 0) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: EJEMPLO }), log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), now: () => Date.parse("2026-10-15T12:00:00Z") });
  const cli = crearCliente({ reloj: clock }), t = inst.join(0);
  const s = new ClientSession(t, { features: cli.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {} } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s.entity] = fx(2); inst.sim.tf.cols.z[s.entity] = fx(-2); pump(12); // next to Alma
  const m = cli.misiones;
  m.hablar("alma"); pump();
  assert.ok(m.dialogo(), "the conversation is open");
  return { m, pump };
}

test("two answers before the server replies: only the first counts, and the next line can be answered", () => {
  const { m, pump } = talking();
  const first = m.dialogo()!.texto;
  assert.equal(m.elegir(1).ok, true);
  assert.equal(m.elegir(1).ok, false, "the repeated answer is not sent");
  pump(4);
  assert.notEqual(m.dialogo()?.texto, first, "the conversation moved one line on");
  assert.match(m.dialogo()?.texto ?? "", /pilar dorado/, "and it stayed there");
  assert.equal(m.elegir(1).ok, true, "a new choice on the new line is accepted");
});

test("goodbye frees the answer: the next conversation can be answered at once", () => {
  const { m, pump } = talking();
  m.elegir(1); m.adios(); pump(4);
  m.hablar("alma"); pump();
  assert.equal(m.elegir(1).ok, true);
});

test("a lost reply does not lock the conversation for ever", () => {
  let now = 0;
  const { m } = talking(() => now);
  assert.equal(m.elegir(1).ok, true);
  now = 4999; assert.equal(m.elegir(1).ok, false);
  now = 5000; assert.equal(m.elegir(1).ok, true);
});

test("the second click of a double click and a held Enter answer nothing; a later click does", () => {
  type Node = Record<string, any>;
  const node = (): Node => {
    const on: Record<string, ((e: unknown) => void)[]> = {};
    return { hidden: false, textContent: "", dataset: {}, style: {}, children: [] as Node[], firstElementChild: null,
      append(...c: Node[]) { this.children.push(...c); }, replaceChildren(...c: Node[]) { this.children = c; this.firstElementChild = c[0] ?? null; },
      setAttribute() {}, addEventListener(t: string, f: (e: unknown) => void) { (on[t] ??= []).push(f); }, contains: () => false, focus() {}, blur() {},
      fire(t: string, e: unknown) { for (const f of on[t] ?? []) f(e); } };
  };
  const g = globalThis as Record<string, unknown>, old = { document: g.document, addEventListener: g.addEventListener };
  g.document = { createElement: node, getElementById: () => null, activeElement: null };
  g.addEventListener = () => {};
  try {
    const chosen: number[] = [], box = node(); box.hidden = true;
    const ctl = { dialogo: () => ({ pnj: "a", nombre: "A", texto: "?", opciones: ["yes", "no"] }), elegir: (n: number) => { chosen.push(n); return { ok: true }; }, adios: () => ({ ok: true }), estado: { ultimoRechazo: "" }, alCambiar() {} };
    montarDialogo(ctl as never, box as never, { renderer: { domElement: box as never } }, undefined, false);
    const button = box.children.find((c: Node) => c.className === "opciones")!.children[0];
    button.fire("click", { detail: 1 });
    button.fire("click", { detail: 2 });
    assert.deepEqual(chosen, [1]);
    let prevented = 0;
    button.fire("keydown", { repeat: true, preventDefault() { prevented++; } });
    button.fire("keydown", { repeat: false, preventDefault() { prevented++; } });
    assert.equal(prevented, 1, "only the auto-repeat is swallowed");
    button.fire("click", { detail: 0 }); // keyboard activation
    assert.deepEqual(chosen, [1, 1]);
  } finally { g.document = old.document; g.addEventListener = old.addEventListener; }
});
