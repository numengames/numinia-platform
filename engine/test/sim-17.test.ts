// MIS-017: the persistent objective (what is next and what was last achieved), one confirmation per real step and none on
// reconnect, closing told apart from the evaluation card, and the VR panel keeping the current step in sight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import type { Fichero } from "../features/misiones/formato.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { carpeta } from "./util/tmp.ts";
import { ESPERA_AVANCE_MS, crearHilo, lineaPersistente, montarLibro, ponerAvisosMundo, ponerCatalogoCasa } from "../apps/plaza/misiones.ts";
import type { Mision, Paso } from "../apps/plaza/misiones.ts";
import { montarXR } from "../apps/plaza/xr.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
fijarIdioma("en");

const quest = (hechos: number[], o: Partial<Mision> = {}, total = 3): Mision => {
  const lista: Paso[] = Array.from({ length: total }, (_, n) => ({ n, texto: `step ${n}`, donde: "", hecho: hechos.includes(n) }));
  const paso = lista.findIndex((s) => !s.hecho);
  return { id: "q", titulo: "Quest", descripcion: "", estado: "activa", paso: paso < 0 ? total : paso, pasos: total, seguida: true, recompensa: "", lista, ...o };
};

test("achieved and next: one newly done step is named; several are counted, never attributed by index", () => {
  const h = crearHilo();
  assert.deepEqual(lineaPersistente([quest([])], h, "★ place"), { siguiente: "★ place", hecho: "" });
  assert.equal(lineaPersistente([quest([2])], h, "").hecho, "✓ Done: step 2");
  assert.equal(lineaPersistente([quest([0, 2])], h, "").hecho, "✓ Done: step 0");
  assert.equal(lineaPersistente([quest([0, 2], { lista: [] })], h, "").hecho, "", "a book still arriving has no step to name");
  assert.equal(lineaPersistente([quest([0, 2])], h, "").hecho, "✓ Done: step 0", "and does not move the mark");
  assert.equal(lineaPersistente([quest([0, 2])], crearHilo(), "").hecho, "✓ Done: 2 of 3 steps", "after a reload the order is unknown");
  assert.equal(lineaPersistente([quest([0, 1, 2])], h, "").hecho, "✓ Done: step 1");
  assert.equal(lineaPersistente([quest([])], h, "").hecho, "", "taken again: nothing achieved yet");
  assert.equal(lineaPersistente([quest([0, 1])], h, "").hecho, "✓ Done: 2 of 3 steps", "two at once");
});

test("a step with no place keeps its text; no followed quest keeps the line empty", () => {
  assert.equal(lineaPersistente([quest([0])], crearHilo(), "").siguiente, "★ Quest (2/3): step 1");
  assert.deepEqual(lineaPersistente([quest([0], { seguida: false }), quest([0, 1, 2], { id: "old", estado: "hecha" })], crearHilo(), ""), { siguiente: "", hecho: "" });
});

test("closing and evaluation are told apart; no evaluation is claimed unless the server sent one", () => {
  const done = quest([0, 1, 2], { estado: "hecha" });
  assert.deepEqual(lineaPersistente([done], crearHilo(), ""), { siguiente: "✓ Adventure closed: Quest", hecho: "" });
  assert.equal(lineaPersistente([{ ...done, evaluacion: { titulo: "E", puntos: 1, base: 1, minimo: 0, resumen: "", filas: [] } }], crearHilo(), "").hecho, "Evaluation card in the book");
});

const xrLines = (libro: Mision[]) => {
  const vista = { vr: { active: true, pagina: "mision" as const, dialogo() {}, nota() {}, onElegir() {}, onAtras() {} }, ar: { state: "off" }, manos: { reglas() {}, on() {}, vibrar() {} }, llevar() {}, llevando: () => ({}) };
  const m = { estado: { nota: "" }, libro: () => libro, objetivos: () => libro.filter((q) => q.estado === "activa").map((q) => ({ mision: q.id, paso: q.paso })), dialogo: () => null, alCambiar: () => () => {} };
  return montarXR({ session: { features: { use: () => ({ ok: true as const }) } }, view: vista, misiones: m as never, interaccion: { actual: () => null } as never }).lineasPanel();
};

test("VR panel: a long quest keeps the achieved and the current step among its five rows; a closed quest says so", () => {
  assert.deepEqual(xrLines([quest([0, 1, 2, 3, 4, 5], {}, 9)]).slice(1), ["✓ step 4", "✓ step 5", "→ step 6", "□ step 7", "□ step 8"]);
  assert.deepEqual(xrLines([quest([], {}, 9)]).slice(1, 3), ["→ step 0", "□ step 1"]);
  assert.equal(xrLines([quest([0, 1, 2], { estado: "hecha" })])[0], "✓ Adventure closed: Quest");
});

const files = (dir: string, xs: { id: string }[]): Fichero[] => xs.map((x) => ({ fichero: `${dir}/${x.id}.json`, texto: JSON.stringify(x) }));
const thing = (id: string, x: number) => ({ formato: "cosa@1", id, nombre: id, posicion: { x, z: 0 }, aviso: `use ${id}` });
const mission = { formato: "mision@1", id: "q", titulo: "Quest", descripcion: "d", pasos: [{ id: "a", tipo: "usa", texto: "Use A", cosa: "a" }, { id: "b", tipo: "usa", texto: "Use B", cosa: "b" }], textos: { aceptada: "go", completada: "end" } };
const giver = { formato: "pnj@1", id: "p", nombre: "P", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "hi" }], nodos: { hi: { texto: "?", opciones: [{ texto: "Yes", accion: { tipo: "dar_mision", mision: "q" } }] } } } };

test("over the plug: one confirmation per real step, none on reconnect, and the objective comes back after a restart", async () => {
  const dir = carpeta("sim-17-"), storage = new FileStorage(dir);
  const world = (st: FileStorage) => new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: { misiones: files("misiones", [mission]), pnj: files("pnj", [giver]), cosas: files("cosas", [thing("a", 5), thing("b", -5)]) } }), log: () => {}, storage: st, identitySign: signer("test-only-signing-key"), now: () => Date.parse("2026-10-17T12:00:00Z") });
  let inst = world(storage);
  let token: string | null = null;
  const keeper: GuestKeeper = { load: () => token, save: (t) => { token = t; } };
  const connect = () => {
    const t = inst.join(0), cli = crearCliente(), events: string[] = [];
    const s = new ClientSession(t, { features: cli.parts, identity: keeper, view: { label() {}, bounce() {}, place() {}, tag() {} } });
    s.features.tap((f, e) => { if (f === "misiones" && (e === "avance" || e === "completada" || e === "aceptada")) events.push(e); });
    const pump = (ticks = 12) => { for (let i = 0; i < ticks; i++) { t.flush(); inst.tick(); t.flush(); } };
    const go = (x: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = 0; pump(); };
    pump();
    return { m: cli.misiones, events, go, pump, leave: () => inst.disconnect(s.entity) };
  };
  const one = connect();
  one.go(0); one.m.hablar("p"); one.pump(2); one.m.elegir(1); one.pump(2);
  one.go(5); one.m.usar("a"); one.pump(2);
  one.m.usar("a"); one.pump(2); // the same press again is not a new step
  assert.deepEqual(one.events, ["aceptada", "avance"]);
  const before = lineaPersistente(one.m.libro(), crearHilo(), "");
  assert.deepEqual(before, { siguiente: "★ Quest (2/2): Use B", hecho: "✓ Done: Use A" });

  one.leave();
  const two = connect();
  assert.deepEqual(two.events, [], "nothing is confirmed again");
  assert.deepEqual(lineaPersistente(two.m.libro(), crearHilo(), ""), before);
  two.go(-5); two.m.usar("b"); two.pump(2);
  assert.deepEqual(two.events, ["avance", "completada"]);
  assert.equal(lineaPersistente(two.m.libro(), crearHilo(), "").siguiente, "✓ Adventure closed: Quest");

  two.leave();
  await storage.flush();
  inst = world(new FileStorage(dir)); // a server restart over the same world folder
  const three = connect();
  assert.deepEqual(three.events, []);
  assert.equal(lineaPersistente(three.m.libro(), crearHilo(), "").siguiente, "✓ Adventure closed: Quest");
});

// The callback the page really registers (montarLibro → oir), over a tiny fake document.
function element(): never {
  const e: Record<string, unknown> = { hidden: true, textContent: "", id: "", style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {} } };
  for (const k of ["append", "replaceChildren", "setAttribute", "addEventListener", "focus"]) e[k] = () => {};
  e.getAttribute = () => "false"; e.contains = () => false; e.querySelector = () => null;
  return e as never;
}

test("the page's callback: one progress sound per real step, none when a quest notice covers it, settings respected", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const g = globalThis as unknown as Record<string, unknown>, before = { document: g.document, addEventListener: g.addEventListener };
  g.document = { createElement: element, getElementById: () => null, addEventListener() {}, removeEventListener() {}, visibilityState: "visible", hidden: false, activeElement: null, body: element(), documentElement: element(), head: element() };
  g.addEventListener = () => {};
  const played: string[] = [];
  ponerCatalogoCasa({ listo: () => true, casa: (n) => (n === "exito" ? "progress" : null), fila: () => ({ fuente: "fichero" }), suena: (p) => { played.push(p.id); return true; } });
  try {
    let hear!: (f: string, e: string, m: Record<string, unknown>) => void;
    const book = [quest([], { lista: [{ n: 0, texto: "use", hecho: false, donde: "", tipo: "usa" }, { n: 1, texto: "hand in", hecho: false, donde: "", tipo: "entrega" }] })];
    const ctl = { libro: () => book, objetivos: () => [], seguir: () => ({ ok: true }), abandonar: () => ({ ok: true }), estado: { nota: "" }, resumen: () => ({ seguida: null }), dialogo: () => null, alCambiar: () => {} };
    const mount = (settings: boolean) => montarLibro(ctl as never, { boton: element(), panel: element(), linea: element(), nota: element(), view: { beacon() {}, vr: { active: true } }, /* in VR the book never opens by itself: no lazy chunk outlives the test */ here: () => null, oir: (fn) => { hear = fn; }, ajuste: settings ? () => 80 : undefined });
    mount(true);
    const burst = (...events: [string, string?][]) => {
      played.length = 0;
      for (const [e, texto] of events) hear("misiones", e, { mision: "q", texto: texto ?? "", titulo: "Quest" });
      t.mock.timers.tick(ESPERA_AVANCE_MS);
      return [...played];
    };
    assert.deepEqual(burst(), [], "mounting plays nothing");
    assert.deepEqual(burst(["avance", "use"]), ["progress"]);
    assert.deepEqual(burst(["avance", "use"], ["avance", "Has recibido: key"]), ["progress"], "one per burst");
    assert.deepEqual(burst(["avance", "hand in"]), ["coger-soltar"], "a delivery keeps only its own notice");
    assert.deepEqual(burst(["avance", "use"], ["completada"]), ["ui-logro"], "closing is not doubled");
    assert.deepEqual(burst(["aceptada"], ["avance", "use"]), ["ui-confirmar"]);
    ponerAvisosMundo({ entregada: "" });
    assert.deepEqual(burst(["avance", "hand in"]), [], "a notice the world silenced is not replaced");
    assert.deepEqual(burst(["rechazado"], ["mision"]), []);
    mount(false);
    assert.deepEqual(burst(["avance", "use"]), [], "no settings, no sound, as the other notices");
  } finally { ponerCatalogoCasa(null); ponerAvisosMundo(undefined); Object.assign(g, before); }
});
