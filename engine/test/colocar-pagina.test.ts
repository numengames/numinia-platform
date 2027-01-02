// colocar on the page: the pure maths (a ray meets the ground, which way a board faces, the camera's yaw as the server's «mira») and the flow
// itself against a tiny fake document: nothing is fixed on the screen, what it offers follows the switch and the permission, a click on the ground confirms, a camera drag
// does not, Esc cancels, «Aquí» sends the no-gesture message, a VR trigger confirms, and the same `confirmar` takes a point from any source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cerrarArriba } from "../apps/plaza/capas.ts";
import { rayoAlSuelo, rumboHacia, miraDeYaw, montarColocar } from "../apps/plaza/colocar.ts";
import type { PiezaColocable } from "../apps/plaza/colocar.ts";

test("colocar (page, pure): a ray meets the ground, never above the horizon nor too far", () => {
  assert.deepEqual(rayoAlSuelo({ x: 0, y: 1.5, z: 0 }, { x: 0, y: -1, z: 0 }), { x: 0, z: 0 });
  const p = rayoAlSuelo({ x: 1, y: 1, z: 1 }, { x: 1, y: -0.5, z: 0 })!;
  assert.deepEqual([p.x, p.z], [3, 1]);
  assert.equal(rayoAlSuelo({ x: 0, y: 1, z: 0 }, { x: 0, y: 0.2, z: 1 }), null, "pointing up");
  assert.equal(rayoAlSuelo({ x: 0, y: 1, z: 0 }, { x: 0, y: -0.001, z: 1 }), null, "too far");
});

test("colocar (page, pure): the board faces the person; the camera's yaw becomes the server's `mira`", () => {
  assert.equal(rumboHacia(0, 0, 0, 5), 0);
  assert.equal(rumboHacia(0, 0, 5, 0), 90);
  assert.equal(rumboHacia(0, 0, 0, -5), 180);
  // forward of the camera is (-sin yaw, -cos yaw); the server's forward is (sin mira, cos mira)
  for (const yaw of [0, 1, -2, 3]) { const m = (miraDeYaw(yaw) * Math.PI) / 180; assert.ok(Math.abs(Math.sin(m) + Math.sin(yaw)) < 2e-3 && Math.abs(Math.cos(m) + Math.cos(yaw)) < 2e-3, `yaw ${yaw}`); }
});

type Ev = Record<string, unknown>;
function elemento(): Record<string, unknown> {
  const h: Record<string, ((e: Ev) => void)[]> = {};
  const e: Record<string, unknown> = { hidden: false, children: [] as unknown[], textContent: "", id: "", className: "", type: "",
    append(...c: unknown[]) { (e.children as unknown[]).push(...c); }, setAttribute() {}, focus() {}, addEventListener(t: string, f: (e: Ev) => void) { (h[t] ??= []).push(f); }, _h: h };
  return e;
}
function mundoFalso() {
  const docH: Record<string, ((e: Ev) => void)[]> = {};
  const doc = { createElement: elemento, head: elemento(), body: elemento(), addEventListener(t: string, f: (e: Ev) => void) { (docH[t] ??= []).push(f); } };
  (globalThis as unknown as { document: unknown }).document = doc;
  (globalThis as unknown as { Node: unknown }).Node = class {};
  (globalThis as unknown as { HTMLButtonElement: unknown }).HTMLButtonElement = class {};
  return { doc, docH, emitir: (t: string, e: Ev) => { for (const f of docH[t] ?? []) f(e); } };
}
function pieza(clave: string, conCara: boolean) {
  const llamadas: unknown[][] = [];
  let puede = true; const sitios: { id: string; x: number; z: number }[] = []; const oyentes: (() => void)[] = [];
  const p: PiezaColocable = { clave, conCara, cosa: { poner: () => "Place it", mover: () => "Move it", hint: () => "hint" },
    ctl: { sitios: () => sitios, puedeColocar: () => puede, colocar: (x, z, o) => { llamadas.push(["colocar", x, z, o]); return { ok: true }; }, colocarAqui: (m, o) => { llamadas.push(["aqui", m, o]); return { ok: true }; }, alCambiar: (fn) => { oyentes.push(fn as () => void); return () => {}; } } };
  return { p, llamadas, sitios, cambiar: (v: boolean) => { puede = v; for (const f of oyentes) f(); } };
}

test("colocar (page): no fixed button, what is offered follows the permission; a click on the ground sends the point, facing the person; a drag, the sky and Esc send nothing", () => {
  const M = mundoFalso();
  const d = pieza("dardos", true), q = pieza("pesca", false);
  const marcas: unknown[] = [];
  let suelo: { x: number; z: number } | null = { x: 7, z: 3 };
  const c = montarColocar({ view: { sueloBajo: () => suelo, marcaColocar: (m) => marcas.push(m), vr: { active: false } }, piezas: [d.p, q.p], yo: () => ({ x: 0, z: 0 }), raiz: M.doc.body as never });
  const barra = (M.doc.body as unknown as { children: { hidden: boolean; children: { id: string; className: string }[] }[] }).children[0];
  const que = () => c.opciones().map((o) => `${o.clave}: ${o.texto}`);
  assert.equal(barra.hidden, true, "nothing fixed on the screen, even for who may place");
  assert.deepEqual(barra.children.map((h) => h.id || h.className), ["pistas"], "the bar has no «Place…» button of its own");
  assert.deepEqual(que(), ["dardos: Place it", "pesca: Place it"], "the Features window and the VR menu offer both");
  d.cambiar(false); q.cambiar(false);
  assert.deepEqual(que(), [], "no permission (or switched off), nothing offered");
  d.cambiar(true);
  d.sitios.push({ id: "diana", x: 20, z: 0 }); d.cambiar(true);
  assert.deepEqual(que(), ["dardos: Move it"], "with a site, it says move");
  c.opciones()[0].activar();
  assert.equal(c.activo(), "dardos"); assert.equal(barra.hidden, false, "the hint shows while placing");
  d.cambiar(false);
  assert.equal(c.activo(), null, "losing the permission closes the flow"); assert.equal(barra.hidden, true);
  d.cambiar(true);

  c.activar("dardos");
  assert.equal(c.activo(), "dardos");
  M.emitir("pointermove", { clientX: 10, clientY: 10, target: null });
  assert.deepEqual(marcas.at(-1), { x: 7, z: 3, ok: true });
  M.emitir("pointerdown", { clientX: 10, clientY: 10, target: null }); M.emitir("pointerup", { clientX: 60, clientY: 10, target: null });
  assert.deepEqual(d.llamadas, [], "a camera drag is not a click");
  suelo = null;
  M.emitir("pointerdown", { clientX: 10, clientY: 10, target: null }); M.emitir("pointerup", { clientX: 10, clientY: 10, target: null });
  assert.deepEqual(d.llamadas, [], "the sky is not the ground");
  suelo = { x: 7, z: 3 };
  M.emitir("pointerdown", { clientX: 10, clientY: 10, target: null }); M.emitir("pointerup", { clientX: 10, clientY: 10, target: null });
  assert.deepEqual(d.llamadas, [["colocar", 7, 3, { sitio: "diana", rumbo: rumboHacia(7, 3, 0, 0) }]]);
  assert.equal(c.activo(), null, "the flow closes once sent"); assert.equal(barra.hidden, true, "and the hint goes");
  assert.equal(marcas.at(-1), null, "the ring goes away");

  c.activar("dardos"); cerrarArriba(); // Esc and «back» reach it through capas.ts
  assert.equal(c.activo(), null); assert.equal(d.llamadas.length, 1);
});

test("colocar (page): «here» sends no point (the server puts it in front of you); the pond sends no rumbo; a point from any other source goes the same way", () => {
  const M = mundoFalso();
  const d = pieza("dardos", true), q = pieza("pesca", false);
  const c = montarColocar({ view: { sueloBajo: () => null, vr: { active: false }, cam: { yaw: () => 0 } }, piezas: [d.p, q.p], yo: () => ({ x: 1, z: 1 }), raiz: M.doc.body as never });
  c.activar("dardos"); c.confirmarAqui();
  assert.deepEqual(d.llamadas, [["aqui", 180, {}]], "yaw 0 faces -z: the server's mira is 180");
  c.activar("pesca"); c.confirmar(-5, 9);
  assert.deepEqual(q.llamadas, [["colocar", -5, 9, {}]], "a pond has no face: no rumbo; a capsule or any source calls the same confirmar");
  c.confirmar(1, 1);
  assert.equal(q.llamadas.length, 1, "nothing is sent when the flow is closed");
});

test("colocar (page, VR): the ray's ground point shows the ring and the trigger confirms it once", async () => {
  const M = mundoFalso();
  const d = pieza("dardos", true);
  let gat = 0; const marcas: unknown[] = []; let ocupada = false;
  const c = montarColocar({ view: { sueloBajo: () => null, marcaColocar: (m) => marcas.push(m), vr: { active: true }, manos: { rayoDe: (l) => (l === "der" ? { origen: { x: 2, y: 1.5, z: 0 }, dir: { x: 0, y: -1, z: 0 } } : null), entrada: (l) => (l === "der" ? { gatillo: gat } : null), vibrar() {}, ocupar: () => { ocupada = true; return () => { ocupada = false; }; } } }, piezas: [d.p], yo: () => ({ x: 0, z: 0 }), raiz: M.doc.body as never });
  c.activar("dardos");
  assert.equal(ocupada, true, "the hands are claimed while placing");
  await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(marcas.find((m) => m), { x: 2, z: 0, ok: true });
  assert.deepEqual(d.llamadas, [], "no trigger yet");
  gat = 1; await new Promise((r) => setTimeout(r, 120));
  assert.deepEqual(d.llamadas, [["colocar", 2, 0, { rumbo: rumboHacia(2, 0, 0, 0) }]]);
  assert.equal(ocupada, false, "the hands are given back");
});
