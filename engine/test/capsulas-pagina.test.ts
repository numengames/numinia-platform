// capsulas on the page (CAP1): the pure arithmetic of the picture (the camera's yaw as the server's `mira`, the arc), the box controller (it hears the
// server, it sends, it decides nothing), the door (the Entorno row; it fetches the lazy chunk once, and only when the world says
// the capsules are on) and the panel itself against a tiny fake document: the box's buttons follow the server's box, a press throws facing where the
// camera looks, the server's «no» shows in words, the arc and the puff are pooled and run only when something happened, reduced motion has no arc.
import { test } from "node:test";
import assert from "node:assert/strict";
import { arco, miraDeYaw } from "../features/capsulas/arco.ts";
import { crearCaja } from "../features/capsulas/caja.ts";
import { capsulasPagina } from "../features/capsulas/pagina.ts";
import { montarCapsulasPuerta } from "../apps/plaza/capsulas-puerta.ts";

type Msg = Record<string, unknown>;

test("capsulas (page, pure): the camera's yaw becomes the server's `mira`, wrapped into the field's range", () => {
  for (const yaw of [0, 1, -2, 3, 6.5, -9]) {
    const m = miraDeYaw(yaw);
    assert.ok(m >= -180 && m < 180, `${m} is in the field's range`);
    const a = (m * Math.PI) / 180;
    // forward of the camera is (-sin yaw, -cos yaw); the server's forward is (sin mira, cos mira)
    assert.ok(Math.abs(Math.sin(a) + Math.sin(yaw)) < 2e-3 && Math.abs(Math.cos(a) + Math.cos(yaw)) < 2e-3, `yaw ${yaw}: forward`);
  }
  assert.equal(miraDeYaw(Number.NaN), 0, "a camera with no yaw throws straight ahead of +z, never NaN");
});

test("capsulas (page, pure): the arc starts at the box, ends where it landed and rises in between, never flatter than 36 px nor higher than 140", () => {
  const a = { x: 100, y: 500 }, b = { x: 400, y: 300 };
  const p = arco(a, b, 6);
  assert.equal(p.length, 7);
  assert.deepEqual([p[0], p[6]], [a, b]);
  const recta = (i: number) => a.y + (b.y - a.y) * (i / 6);
  for (let i = 1; i < 6; i++) assert.ok(p[i].y < recta(i), `point ${i} is above the straight line`);
  const alto = (q: { x: number; y: number }[], r: { x: number; y: number }, s: { x: number; y: number }) => Math.max(...q.map((v, i) => (r.y + (s.y - r.y) * (i / (q.length - 1))) - v.y));
  assert.ok(alto(arco({ x: 0, y: 0 }, { x: 5, y: 0 }), { x: 0, y: 0 }, { x: 5, y: 0 }) >= 35, "a short throw still shows a hop");
  assert.ok(alto(arco({ x: 0, y: 0 }, { x: 4000, y: 0 }), { x: 0, y: 0 }, { x: 4000, y: 0 }) <= 140.01, "a long one is capped");
  assert.equal(arco(a, b, 0).length, 3, "at least two steps");
});

/** The page's runtime as the box sees it: events go in through `emitir`, what it sends is kept. */
function runtime() {
  const oyentes: ((f: string, e: string, m: Msg) => void)[] = [], enviados: { f: string; i: string; m: Msg }[] = [], estados = new Map<string, Map<string, Msg>>();
  let responde: { ok: true } | { ok: false; why: string } = { ok: true };
  const rt = {
    tap: (fn: (f: string, e: string, m: Msg) => void) => { oyentes.push(fn); },
    send: (f: string, i: string, m: Msg) => { enviados.push({ f, i, m }); return responde; },
    stateOf: (f: string): ReadonlyMap<string, Msg> => estados.get(f) ?? new Map(),
  };
  return { rt, enviados, estados, emitir: (e: string, m: Msg = {}, f = "capsulas") => { for (const fn of oyentes) fn(f, e, m); }, responder: (r: typeof responde) => { responde = r; } };
}

test("capsulas (page): the box controller keeps what the server said and sends only «this kind, facing this way» — it decides nothing", () => {
  const R = runtime(), c = crearCaja(R.rt), vistos: string[] = [];
  const quitar = c.alCambiar((q) => vistos.push(q));
  assert.deepEqual([c.tipos(), c.fuera(), c.desplegadas()], [[], null, []]);
  R.emitir("caja", { tipos: "estanque,diana", fuera: "", id: "" });
  assert.deepEqual([...c.tipos()], ["estanque", "diana"]);
  R.emitir("caja", { tipos: "estanque,diana", fuera: "estanque", id: "cap-3" });
  assert.deepEqual(c.fuera(), { id: "cap-3", tipo: "estanque" });
  // other pieces' events are not the box's
  R.emitir("caja", { tipos: "x" }, "pesca"); assert.deepEqual([...c.tipos()], ["estanque", "diana"]);
  assert.deepEqual(c.lanzar("diana", 190), { ok: true });
  assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "lanzar", m: { tipo: "diana", mira: -170 } }, "`mira` is wrapped into the field's range [-180, 180)");
  c.lanzar("estanque"); assert.equal(R.enviados.at(-1)!.m.mira, 0);
  c.recoger(); assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "recoger", m: {} });
  c.recoger("cap-9"); assert.deepEqual(R.enviados.at(-1)!.m, { id: "cap-9" });
  c.pedirCaja(); assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "caja", m: {} });
  // what flew and what folded, for me (`desplegada`, `plegada`) and for the people near (`lanza`, `pliega`)
  R.emitir("desplegada", { id: "cap-3", tipo: "estanque", ox: 1, oz: 2, x: 3, y: 0, z: 4, texto: "hola" });
  R.emitir("lanza", { id: "cap-4", tipo: "diana", ox: 1, oz: 2, x: 3, y: 0, z: 4, nombre: "Ana", texto: "Ana lanza" });
  R.emitir("plegada", { id: "cap-3", tipo: "estanque", x: 3, y: 0.5, z: 4, motivo: "recoger", texto: "vuelve" });
  R.emitir("pliega", { id: "cap-4", tipo: "diana", x: 3, y: 0, z: 4, nombre: "Ana", texto: "Ana pliega" });
  R.emitir("rechazado", { motivo: "No cabe: hay agua", interruptor: false });
  R.emitir("rechazado", { motivo: "El interruptor", interruptor: true });
  assert.deepEqual(vistos, ["caja", "caja", "lanzada", "lanzada", "plegada", "plegada", "rechazado"], "the switch's own refusals are the door's, not the box's");
  assert.equal(c.ultimoRechazo(), "No cabe: hay agua");
  R.estados.set("capsulas", new Map([["cap-3", { dueno: "Ana", tipo: "estanque", x: 3, y: 0, z: 4 }]]));
  assert.deepEqual(c.desplegadas(), [{ id: "cap-3", dueno: "Ana", tipo: "estanque", x: 3, y: 0, z: 4 }]);
  quitar(); R.emitir("caja", { tipos: "diana" }); assert.equal(vistos.length, 7, "a listener that left hears nothing more");
  R.emitir("caja", { tipos: "diana" }); assert.deepEqual([...c.tipos()], ["diana"]);
});

test("capsulas (page): a listener that throws does not stop the others", () => {
  const R = runtime(), c = crearCaja(R.rt); let llegó = false;
  c.alCambiar(() => { throw new Error("la página falló"); });
  c.alCambiar(() => { llegó = true; });
  R.emitir("caja", { tipos: "estanque" });
  assert.equal(llegó, true);
});

test("capsulas (page): the door keeps the switch's row and loads the box once, only when the world says the capsules are on", async () => {
  const R = runtime(); let cargas = 0, falla = false;
  const p = montarCapsulasPuerta(R.rt, () => { cargas++; return falla ? Promise.reject(new Error("sin red")) : Promise.resolve(); });
  assert.deepEqual([p.activa(), p.estado.puede, p.estado.ultimoRechazo, cargas], [false, false, "", 0]);
  R.emitir("encendido", { activa: false }); assert.equal(cargas, 0, "off: not a byte fetched");
  R.emitir("permiso", { encender: true }); assert.equal(p.estado.puede, true);
  assert.deepEqual(p.poner(true), { ok: true }); assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "encender", m: { activa: true } });
  R.emitir("rechazado", { motivo: "Solo quien dirige", interruptor: true }); assert.equal(p.estado.ultimoRechazo, "Solo quien dirige");
  R.emitir("rechazado", { motivo: "ya", interruptor: false }); assert.equal(p.estado.ultimoRechazo, "Solo quien dirige", "a throw's refusal is not the switch's");
  R.emitir("encendido", { activa: true }); R.emitir("encendido", { activa: true }); R.emitir("encendido", { activa: true });
  assert.deepEqual([p.activa(), cargas], [true, 1], "once, however many times it is said");
  R.emitir("encendido", { activa: false }); assert.equal(p.activa(), false);
  R.emitir("encendido", { activa: true }); assert.equal(cargas, 1, "the box stays loaded; it hides itself when the server's box is empty");
  // a chunk that failed to load is asked for again the next time
  const Q = runtime(); falla = true; cargas = 0;
  const q = montarCapsulasPuerta(Q.rt, () => { cargas++; return falla ? Promise.reject(new Error("sin red")) : Promise.resolve(); });
  Q.emitir("encendido", { activa: true }); await new Promise((r) => setTimeout(r, 5));
  falla = false; Q.emitir("encendido", { activa: true }); await new Promise((r) => setTimeout(r, 5));
  assert.equal(cargas, 2); assert.equal(q.activa(), true);
});

test("capsulas (page): the row asks the server once what the join told before the door listened, and its switch is the door's", async () => {
  const { filaCapsulas } = await import("../apps/plaza/capsulas-fila.ts");
  const R = runtime(), fila = filaCapsulas(R.rt, {});
  assert.deepEqual(R.enviados, [{ f: "capsulas", i: "caja", m: {} }], "one `caja`, so the server answers `encendido` and `permiso` again");
  assert.equal(fila.id, "capsulas");
  assert.deepEqual([fila.interruptor.activa(), fila.interruptor.estado.puede], [false, false]);
  R.emitir("permiso", { encender: true }); R.emitir("encendido", { activa: false });
  assert.deepEqual([fila.interruptor.activa(), fila.interruptor.estado.puede], [false, true]);
  assert.deepEqual(fila.interruptor.poner(true), { ok: true }); assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "encender", m: { activa: true } });
  for (const t of [fila.etiqueta, fila.titulo, fila.encendida, fila.apagada]) assert.ok(t.length > 3 && !/^\{/.test(t), "words in the page's language");
});

// ---- the panel, against a tiny fake document ----
type Anim = { kf: unknown[]; opts: { duration: number }; onfinish: (() => void) | null; oncancel: (() => void) | null };
class Falso {
  hijos: (Falso | string)[] = []; dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; clases = new Set<string>(); estilo: Record<string, string> = {};
  oyentes: Record<string, ((e: Record<string, unknown>) => void)[]> = {}; animaciones: Anim[] = []; enfocado = false; fuera = false;
  hidden = false; textContent = ""; id = ""; className = ""; title = ""; lang = ""; disabled = false; type = ""; padre: Falso | null = null; tagName: string;
  constructor(tagName: string) { this.tagName = tagName; }
  get style() { return this.estilo; }
  get classList() { const s = this.clases; return { contains: (c: string) => s.has(c), add: (c: string) => { s.add(c); }, remove: (c: string) => { s.delete(c); }, toggle: (c: string, v?: boolean) => { if (v ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  append(...h: (Falso | string)[]) { for (const x of h) { if (x instanceof Falso) x.padre = this; this.hijos.push(x); } }
  appendChild(h: Falso) { this.append(h); return h; }
  replaceChildren(...h: (Falso | string)[]) { this.hijos = []; this.append(...h); }
  remove() { this.fuera = true; if (this.padre) this.padre.hijos = this.padre.hijos.filter((x) => x !== this); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(t: string, f: (e: Record<string, unknown>) => void) { (this.oyentes[t] ??= []).push(f); }
  focus() { this.enfocado = true; }
  getBoundingClientRect() { return { left: 10, top: 20, width: 40, height: 44 }; }
  animate(kf: unknown[], opts: { duration: number }) { const a: Anim = { kf, opts, onfinish: null, oncancel: null }; this.animaciones.push(a); return a; }
  /** Fire an event on this element; true when nobody stopped it. */
  disparar(t: string, e: Record<string, unknown> = {}) { let parado = false; const ev = { ...e, stopPropagation: () => { parado = true; } }; for (const f of this.oyentes[t] ?? []) f(ev); return !parado; }
  *todos(): Generator<Falso> { yield this; for (const h of this.hijos) if (h instanceof Falso) yield* h.todos(); }
  buscar(f: (x: Falso) => boolean): Falso | undefined { for (const x of this.todos()) if (f(x)) return x; return undefined; }
  todosLos(f: (x: Falso) => boolean): Falso[] { return [...this.todos()].filter(f); }
}
function documentoFalso() {
  const raiz = new Falso("html"), cabeza = new Falso("head"), cuerpo = new Falso("body");
  raiz.lang = "en";
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = { createElement: (t: string) => new Falso(t), head: cabeza, body: cuerpo, documentElement: raiz };
  g.window = globalThis; g.matchMedia = () => ({ matches: false });
  return { raiz, cabeza, cuerpo };
}

test("capsulas (page): the panel follows the server's box, throws facing the camera, says the server's «no», and draws the arc and the puff only when something happened", async () => {
  const D = documentoFalso(), R = runtime();
  const { montarCapsulas } = await import("../apps/plaza/capsulas.ts");
  let yaw = 0; const puntos: unknown[][] = [];
  const C = montarCapsulas({ rt: R.rt, view: { cam: { yaw: () => yaw }, puntoEnPantalla: (x, y, z) => { puntos.push([x, y, z]); return { x: x * 10, y: 400 - y * 10 }; } } });
  const panel = C.panel as unknown as Falso;
  assert.equal(R.enviados.at(-1)?.i, "caja", "a chunk that loads late asks for the box once");
  assert.equal(panel.hidden, true, "no standalone entry any more: the host is never shown");
  assert.equal(panel.attrs["aria-hidden"], "true");
  assert.equal(C.estado().visible, false);
  assert.equal(panel.todosLos((x) => x.tagName === "button").length, 0, "no button outside the Bag and the bar");
  assert.equal(panel.buscar((x) => x.id === "capsulas-abrir"), undefined);
  // the server offers a pond and a board: the page's shared box (the Bag's tab and the bar read it) follows
  R.emitir("caja", { tipos: "estanque,diana", fuera: "", id: "" });
  assert.deepEqual([...capsulasPagina.tipos()], ["estanque", "diana"]);
  assert.equal(panel.hidden, true);
  // a throw from the Bag / the bar: facing where the camera looks (yaw 0 → looking to -z → mira 180 → wrapped to -180)
  assert.deepEqual(capsulasPagina.lanzar("estanque"), { ok: true });
  assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "lanzar", m: { tipo: "estanque", mira: -180 } });
  yaw = Math.PI / 2; capsulasPagina.lanzar("diana");
  assert.deepEqual(R.enviados.at(-1)!.m, { tipo: "diana", mira: -90 }, "a quarter turn: facing -x is mira -90");
  // the server says no: the words, in red for a moment
  R.emitir("rechazado", { motivo: "There is water there: pick dry ground.", interruptor: false });
  assert.equal(C.estado().texto, "There is water there: pick dry ground.");
  assert.equal(panel.classList.contains("no"), true);
  // nothing flew yet: no arc, no puff, no frame loop
  assert.deepEqual([C.estado().vuelos, C.estado().bocanadas], [0, 0]);
  // it unfolded: the arc leaves the button that was pressed and the puff stays where it landed
  R.emitir("desplegada", { id: "cap-3", tipo: "estanque", ox: 1, oz: 2, x: 3, y: 0, z: 4, texto: "Capsule thrown: a fishing pond unfolds." });
  assert.equal(C.estado().texto, "Capsule thrown: a fishing pond unfolds.");
  assert.equal(C.estado().vuelos, 1);
  const vuelo = [...D.cuerpo.todos()].find((x) => x.className === "capsulas-vuelo")!;
  assert.equal(vuelo.animaciones.length, 1);
  assert.equal(vuelo.animaciones[0].kf.length, 7, "six steps of a parabola");
  assert.equal(C.estado().bocanadas, 0, "the puff waits for the landing");
  vuelo.animaciones[0].onfinish!();
  assert.equal(C.estado().bocanadas, 1);
  assert.equal(vuelo.hidden, true, "the capsule goes back to the pool");
  const puf = [...D.cuerpo.todos()].find((x) => x.className === "capsulas-puf")!;
  assert.equal(puf.animaciones.length, 1);
  puf.animaciones[0].onfinish!(); assert.equal(puf.hidden, true);
  // the box now says one is out: the kinds wait, a pick-up button shows
  R.emitir("caja", { tipos: "estanque,diana", fuera: "estanque", id: "cap-3" });
  assert.deepEqual(capsulasPagina.afuera(), [{ id: "cap-3", tipo: "estanque" }]);
  assert.deepEqual(capsulasPagina.recogerTodas(), { ok: true }); assert.deepEqual(R.enviados.at(-1), { f: "capsulas", i: "recogerTodas", m: {} }, "pick up from the Bag");
  // folded: a puff shrinks where it stood; and again the pool is reused (one element, not a new one per throw)
  R.emitir("plegada", { id: "cap-3", tipo: "estanque", x: 3, y: 0, z: 4, motivo: "recoger", texto: "Capsule folded." });
  assert.equal(C.estado().bocanadas, 2); assert.equal(C.estado().texto, "Capsule folded.");
  assert.equal([...D.cuerpo.todos()].filter((x) => x.className === "capsulas-puf").length, 1, "the puff is pooled");
  // somebody else's throw: the arc leaves where THEY stood (a point of the world), no button of mine
  [...D.cuerpo.todos()].find((x) => x.className === "capsulas-puf")!.animaciones.at(-1)!.onfinish!();
  const antes = puntos.length;
  R.emitir("lanza", { id: "cap-9", tipo: "diana", ox: 7, oz: 8, x: 3, y: 0, z: 4, nombre: "Ana", texto: "Ana throws a capsule." });
  assert.equal(C.estado().vuelos, 2); assert.ok(puntos.slice(antes).some((p) => Math.abs((p[0] as number) - 7) < 0.5 && Math.abs((p[2] as number) - 8) < 0.5 && (p[1] as number) >= 1), "from Ana's back (a hand's width behind her hip), where she stood");
  assert.equal(C.estado().texto, "Capsule folded.", "somebody else's line is not written in MY status (the engine announces it)");
  vuelo.animaciones.at(-1)!.onfinish!();
  // the box empties (the piece went off): the panel hides itself
  R.emitir("caja", { tipos: "", fuera: "", id: "" });
  assert.equal(panel.hidden, true);
  // no key handler of its own: Space and Enter are never swallowed here (nothing to press in the host)
  assert.equal(panel.oyentes.keydown, undefined);
  assert.equal(panel.disparar("keydown", { key: "Escape" }), true, "nothing of the panel to close: Esc goes on");
  capsulasPagina.enlazar(null);
  // leaving: everything the panel added goes
  C.soltar();
  assert.equal(panel.fuera, true); assert.equal([...D.cuerpo.todos()].filter((x) => x.className === "capsulas-vuelo" || x.className === "capsulas-puf").length, 0);
});

test("capsulas (page): with reduced motion there is no arc — only a short fade where it landed — and the words stay", async () => {
  const D = documentoFalso(), R = runtime();
  const { montarCapsulas } = await import("../apps/plaza/capsulas.ts");
  const C = montarCapsulas({ rt: R.rt, view: { cam: { yaw: () => 0 }, puntoEnPantalla: (x, y) => ({ x, y }) } });
  D.raiz.classList.add("menos-movimiento");
  R.emitir("caja", { tipos: "estanque", fuera: "", id: "" });
  R.emitir("desplegada", { id: "cap-1", tipo: "estanque", ox: 0, oz: 0, x: 1, y: 0, z: 1, texto: "A pond unfolds." });
  assert.deepEqual([C.estado().vuelos, C.estado().bocanadas, C.estado().texto], [0, 1, "A pond unfolds."]);
  const puf = [...D.cuerpo.todos()].find((x) => x.className === "capsulas-puf")!;
  assert.equal(puf.animaciones[0].opts.duration, 200, "a short fade");
  assert.equal(puf.animaciones[0].kf.length, 2);
  for (const k of puf.animaciones[0].kf as { transform: string }[]) assert.ok(!/scale/.test(k.transform), "it does not grow or shrink");
  // the system's own setting counts too
  D.raiz.classList.remove("menos-movimiento");
  (globalThis as unknown as Record<string, unknown>).matchMedia = () => ({ matches: true });
  puf.animaciones[0].onfinish!();
  R.emitir("lanza", { id: "cap-2", tipo: "diana", ox: 5, oz: 5, x: 6, y: 0, z: 6, nombre: "Ana", texto: "x" });
  assert.equal(C.estado().vuelos, 0);
  C.soltar();
});
