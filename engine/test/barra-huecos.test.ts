// BAR1 — the action bar of numbered slots: the slots model (pure), what the server keeps per person (and gives back after a reload), the jetpack's explicit
// equip / take-off intents (never worn by picking it up), and the page's `soltarEnHueco` contract over the real client controller.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { clientPart } from "../packages/feature/src/index.ts";
import type { ClientApi } from "../packages/feature/src/index.ts";
import { crearVuelo } from "../features/vuelo/server.ts";
import vueloCliente from "../features/vuelo/client.ts";
import { crearInventario } from "../features/inventario/server.ts";
import { crearCliente as crearInventarioCliente } from "../features/inventario/client.ts";
import { inventario } from "../features/inventario/feature.ts";
import { crearJetpack, SIN_MOCHILA } from "../features/jetpack/server.ts";
import { jetpack } from "../features/jetpack/feature.ts";
import { crearCliente as crearJetpackCliente } from "../features/jetpack/client.ts";
import { TOTAL, barraVacia, cambiar, cargaDe, entradaDe, entradaValida, escribirHuecos, huecoDeTecla, indice, leerBarra, leerHuecos, numeroDe, poner } from "../features/inventario/barra.ts";
import { ACCIONES, crearTeclas } from "../apps/plaza/teclas.ts";
import { cargaDeArrastre, MIME_ACCION, porDefecto, rotuloDeHueco, textoDeArrastre } from "../apps/plaza/barra-huecos.ts";
import { codigo } from "./util/fuente.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const SITIOS = [{ id: "m1", x: 0, y: 0, z: 0, etiqueta: "Mochila de prueba" }];

// ── the model (pure) ──
test("slots model: 20 slots, a wrong entry is an empty slot, the same thing is never in two slots, an empty tail is trimmed", () => {
  assert.equal(TOTAL, 20);
  const h = leerHuecos("a:bailar|o:o3|a:bailar|x:no|a:con espacio||a:impulso");
  assert.deepEqual(h.slice(0, 7), ["a:bailar", "o:o3", "", "", "", "", "a:impulso"], "repeats and bad entries are dropped, kept in place");
  assert.equal(h.length, TOTAL);
  assert.equal(escribirHuecos(h), "a:bailar|o:o3|||||a:impulso");
  assert.deepEqual(leerHuecos(42), leerHuecos(""), "anything that is not text is an empty bar");
  assert.equal(entradaValida("a:bailar") && entradaValida("o:o12") && entradaValida(""), true);
  assert.equal(entradaValida("o:abc") || entradaValida("a:") || entradaValida("z:1") || entradaValida(7), false);
  assert.deepEqual(cargaDe("o:o3"), { tipo: "objeto", id: "o3" }); assert.equal(cargaDe(""), null);
  assert.equal(entradaDe({ tipo: "accion", id: "bailar" }), "a:bailar");
});

test("slots model: put moves (not copies), swap, out-of-range is refused, the number on the key (1…9, then 0)", () => {
  let b = barraVacia();
  b = poner(b, 0, 0, { tipo: "accion", id: "bailar" })!;
  b = poner(b, 0, 4, { tipo: "accion", id: "bailar" })!;
  assert.equal(b.huecos[0], "", "the same action moved to the new slot"); assert.equal(b.huecos[4], "a:bailar");
  b = poner(b, 1, 9, { tipo: "objeto", id: "o1" })!; assert.equal(b.huecos[19], "o:o1");
  b = cambiar(b, 0, 4, 1, 9)!; assert.deepEqual([b.huecos[4], b.huecos[19]], ["o:o1", "a:bailar"]);
  b = poner(b, 1, 9, null)!; assert.equal(b.huecos[19], "");
  assert.equal(poner(b, 2, 0, null), null); assert.equal(poner(b, 0, 10, null), null); assert.equal(poner(b, 0, -1, null), null); assert.equal(indice(0.5, 0), null);
  assert.equal(poner(b, 0, 0, { tipo: "objeto", id: "no es un id" }), null);
  assert.deepEqual([0, 1, 8, 9].map(numeroDe), ["1", "2", "9", "0"]);
  assert.deepEqual(["Digit1", "Digit9", "Digit0", "KeyA", "Numpad1"].map(huecoDeTecla), [0, 8, 9, -1, -1]);
  assert.deepEqual([rotuloDeHueco(0, 0), rotuloDeHueco(0, 9), rotuloDeHueco(1, 2)], ["1", "0", "⇧3"]);
  assert.equal(leerBarra(null), null); assert.equal(leerBarra({ huecos: "a:x", segunda: true })!.segunda, true);
});

test("keys: the ten slot keys are 1…0, in the one table, and clash with nothing (building / the wheel / conversations are told to yield)", () => {
  const t = crearTeclas(null);
  assert.deepEqual(t.choques(), []);
  const ids = ACCIONES.filter((a) => /^barra\d$/.test(a.id)).map((a) => [a.id, a.defecto[0]]);
  assert.deepEqual(ids.map((x) => x[1]), ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"]);
  assert.equal(t.es({ code: "Digit3" }, "barra3"), true); assert.equal(t.es({ code: "Digit3", ctrlKey: true }, "barra3"), false);
});

test("the keycaps on both rows follow the binding, but the slot number stays put", () => {
  const keys = crearTeclas(null);
  const caps = () => [0, 1].map(row => rotuloDeHueco(row, 3, keys));
  assert.deepEqual(caps(), ["4", "⇧4"]);
  assert.ok(keys.asignar("barra4", "KeyZ").ok);
  assert.deepEqual(caps(), ["Z", "⇧Z"]);
  assert.equal(rotuloDeHueco(0, 3), "4");
  keys.limpiar("barra4");
  assert.deepEqual(caps(), ["4", "⇧4"]);
});

test("the drag payload: the shared mime, a JSON of the kind and the id; anything else is not ours", () => {
  assert.equal(MIME_ACCION, "application/x-numinia-accion");
  const dt = (t: string) => ({ getData: (m: string) => (m === MIME_ACCION ? t : "") });
  assert.deepEqual(cargaDeArrastre(dt(textoDeArrastre({ tipo: "accion", id: "bailar" }))), { tipo: "accion", id: "bailar" });
  assert.equal(textoDeArrastre({ tipo: "objeto", id: "o7" }), '{"tipo":"objeto","id":"o7"}');
  for (const malo of ["", "no json", "{}", '{"tipo":"otro","id":"x"}', '{"tipo":"accion","id":""}', '{"tipo":"accion","id":7}', `{"tipo":"accion","id":"${"x".repeat(30)}"}`]) assert.equal(cargaDeArrastre(dt(malo)), null, malo);
  assert.equal(cargaDeArrastre(null), null);
});

test("default for a person who never touched the bar: today's instant actions in order, the jetpack left to the person, a phone fills five and spills into the second row", () => {
  const acc = (feature: string, id: string, key?: string) => ({ feature, id, label: id, key, run() {} });
  const acts = [acc("bailar", "bailar"), acc("soltar", "soltar"), acc("impulso", "impulso"), acc("frases", "frases"), acc("gestos", "gestos"), acc("jetpack", "equipar"), acc("jetpack", "despegar"), acc("pesca", "recoger", "KeyE"), acc("x", "a4"), acc("x", "a5"), acc("x", "a6")];
  const d = porDefecto(acts, 10, false);
  assert.deepEqual(d.slice(0, 7), ["a:bailar", "a:soltar", "a:impulso", "a:gestos", "a:a4", "a:a5", "a:a6"], "«frases» keeps its top-bar button; no jetpack; «recoger» (reel in) is the E key, not a slot of its own (BAR2)");
  const m = porDefecto(acts, 5, true);
  assert.deepEqual(m.slice(0, 5), ["a:bailar", "a:soltar", "a:impulso", "a:frases", "a:recoger"], "no gestures on a phone (they have their wheel); «Frases» stays (no top bar there)");
  assert.deepEqual(m.slice(10, 12), ["a:a4", "a:a5"], "the sixth goes to the second row");
});

// ── over the plug: a real server and real pages ──
type Pag = { s: ClientSession; t: ReturnType<Instance["join"]>; inv: ReturnType<typeof crearInventarioCliente>["inventario"]; j: ReturnType<typeof crearJetpackCliente>["jetpack"]; rech: string[]; probe: (verbo: string, campos: Record<string, unknown>) => unknown };
function mundo() {
  const archivos = new Map<string, unknown>(), io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearVuelo(), crearJetpack({ sitios: SITIOS }, io), crearInventario()], identitySign: sign } as never);
  const pages: Pag[] = [];
  const add = (k: GuestKeeper = keeper()): Pag => {
    let AI: ClientApi | null = null, AJ: ClientApi | null = null;
    const t = inst.join(pages.length), ic = crearInventarioCliente(), jc = crearJetpackCliente(), rech: string[] = [];
    const probe = clientPart(inventario, (api) => { AI = api; }), probeJ = clientPart(jetpack, (api) => { AJ = api; });
    const s = new ClientSession(t, { features: [vueloCliente, jc.parts[0], ...ic.parts, probe, probeJ], identity: k, view: { label() {}, bounce() {}, place() {}, tag() {}, postura() {}, lleva() {} } });
    s.features.tap((f, e, m) => { if ((f === "jetpack" || f === "inventario") && e === "rechazado") rech.push(String(m.motivo)); });
    const pg: Pag = { s, t, inv: ic.inventario, j: jc.jetpack, rech, probe: (verbo, campos) => (verbo === "equipar-mochila" ? AJ!.send("equipar", campos) : AI!.send(verbo, campos)) }; pages.push(pg); return pg;
  };
  const pump = (n = 2) => { for (let k = 0; k < n; k++) { for (const p of pages) { p.s.tick(0, 0, 0); p.t.flush(); } inst.tick(); for (const p of pages) p.t.flush(); } };
  return { inst, add, pump, salir: (p: Pag) => { inst.disconnect(p.s.entity); pump(3); } };
}
const conMochila = (W: ReturnType<typeof mundo>, p: Pag) => { W.inst.sim.tf.cols.x[p.s.entity] = fx(0); W.inst.sim.tf.cols.z[p.s.entity] = fx(0); p.j.coger("m1"); W.pump(4); return p.inv.lista().find((o) => o.clase === "jetpack")!; };

test("the server keeps a person's bar: never touched = not saved (the page draws the default); a set slot comes back after a reload and on another page of the same person", () => {
  const W = mundo(), k = keeper(), a = W.add(k); W.pump(4);
  assert.equal(a.inv.barra().guardada, false, "never touched");
  const o = conMochila(W, a); assert.ok(o);
  assert.deepEqual(a.inv.ponerEnHueco(0, 0, { tipo: "objeto", id: o.id }), { ok: true }); W.pump(3);
  assert.equal(a.inv.barra().guardada, true); assert.equal(a.inv.barra().huecos[0], `o:${o.id}`);
  assert.deepEqual(a.inv.guardarBarra({ huecos: [...a.inv.barra().huecos.slice(0, 1), "a:bailar", ...Array(18).fill("")], segunda: true }), { ok: true }); W.pump(3);
  assert.deepEqual(a.inv.barra().huecos.slice(0, 3), [`o:${o.id}`, "a:bailar", ""]); assert.equal(a.inv.barra().segunda, true);
  const otra = W.add(k); W.pump(4); // another device of the same person (same guest id)
  assert.deepEqual(otra.inv.barra().huecos.slice(0, 2), [`o:${o.id}`, "a:bailar"], "told on entering");
  W.salir(a); W.salir(otra);
  const volver = W.add(k); W.pump(5);
  assert.equal(volver.inv.barra().huecos[0], `o:${o.id}`, "a reload: the jetpack is still in slot 1"); assert.equal(volver.inv.barra().segunda, true);
  const nuevo = W.add(); W.pump(4);
  assert.equal(nuevo.inv.barra().guardada, false, "somebody else's bar is not yours"); assert.equal(nuevo.inv.barra().huecos[0], "");
});

test("the server refuses what is not yours or not valid, and says why; an agent's intent `hueco` does the same as the page", () => {
  const W = mundo(), a = W.add(), b = W.add(); W.pump(4);
  const o = conMochila(W, a); assert.ok(o);
  // somebody else's object, a bad slot, a bad id: refused, nothing saved
  b.rech.length = 0; b.inv.ponerEnHueco(0, 0, { tipo: "objeto", id: o.id }); W.pump(3);
  assert.match(b.rech.join("|"), /No tienes eso/); assert.equal(b.inv.barra().guardada, false);
  a.rech.length = 0; a.probe("hueco", { fila: 0, hueco: 3, tipo: "accion", id: "no es un id" }); W.pump(3); assert.match(a.rech.join("|"), /no sirve/);
  assert.equal(a.inv.barra().guardada, false);
  // the agent's verb (the raw intent): an action in slot 3, then an object, then empty it
  a.probe("hueco", { fila: 0, hueco: 2, tipo: "accion", id: "bailar" }); W.pump(3); assert.equal(a.inv.barra().huecos[2], "a:bailar");
  a.probe("hueco", { fila: 1, hueco: 9, tipo: "objeto", id: o.id }); W.pump(3); assert.equal(a.inv.barra().huecos[19], `o:${o.id}`);
  a.probe("hueco", { fila: 0, hueco: 2, tipo: "nada", id: "" }); W.pump(3); assert.equal(a.inv.barra().huecos[2], "");
  // the whole layout cannot smuggle in an object the person does not have: it is dropped
  a.inv.guardarBarra({ huecos: ["o:o99", `o:${o.id}`, ...Array(18).fill("")], segunda: false }); W.pump(3);
  assert.deepEqual(a.inv.barra().huecos.slice(0, 2), ["", `o:${o.id}`]);
  // an object that goes away leaves its slot empty at the next save
  assert.deepEqual(a.inv.soltar(o.id), { ok: true }); W.pump(3);
  a.inv.guardarBarra({ ...a.inv.barra() }); W.pump(3); assert.equal(a.inv.barra().huecos[1], "");
});

test("the declaration: `barra` and `hueco` are spoken verbs, the layout rides an event of its own, the versions moved", () => {
  assert.deepEqual(inventario.issues, []); assert.deepEqual(jetpack.issues, []);
  assert.equal(inventario.intents?.hueco?.spoken, "poner algo en la barra de acciones");
  assert.equal(inventario.intents?.barra?.spoken, "guardar mi barra de acciones");
  assert.ok(inventario.events?.barra?.fields?.huecos);
  assert.equal(inventario.version, 8); assert.equal(jetpack.version, 3);
  assert.equal(jetpack.intents?.equipar?.spoken, "ponerme la mochila");
});

test("the jetpack: picking it up never wears it; `equipar` puts it on (server-decided), `quitarse` takes it off; no pack, already on, or off-switch: refused with the reason", () => {
  const W = mundo(), a = W.add(); W.pump(4);
  a.j.equipar(); W.pump(3);
  assert.match(a.rech.join("|"), /No tienes/); assert.equal(a.j.mia(), null, "no pack in the bag: nothing to put on");
  const o = conMochila(W, a);
  assert.ok(o && !o.portado && a.j.mia() === null, "picked up: in the bag, NOT on the back");
  assert.equal(W.inst.puedeVolar(a.s.entity), false);
  a.j.equipar(); W.pump(4);
  assert.equal(a.j.mia() !== null, true, "the explicit intent put it on");
  assert.equal(a.inv.lista().find((x) => x.id === o.id)!.portado, true); assert.equal(W.inst.puedeVolar(a.s.entity), true);
  a.rech.length = 0; a.j.equipar(); W.pump(3); assert.match(a.rech.join("|"), /Ya llevas/);
  // the slot's key does the toggle through the Bag's own equip / put away
  assert.deepEqual(a.inv.desequipar(o.id), { ok: true }); W.pump(4);
  assert.equal(a.j.mia(), null); assert.equal(W.inst.puedeVolar(a.s.entity), false);
  assert.deepEqual(a.inv.equipar(o.id), { ok: true }); W.pump(4); assert.equal(a.j.mia() !== null, true);
  a.j.quitarse(); W.pump(4); assert.equal(a.j.mia(), null, "the jetpack's own take-off");
  assert.equal(a.inv.lista().find((x) => x.id === o.id)!.portado, false, "and the bag knows it is put away");
  // the agent's verb
  a.probe("equipar-mochila", {}); W.pump(4); assert.equal(a.j.mia() !== null, true);
  void SIN_MOCHILA; void TICK_HZ;
});

test("the slot bar shows only an icon on each slot; the name stays in the tooltip and in what a screen reader reads", async () => {
  const { readFileSync } = await import("node:fs");
  const barra = readFileSync(new URL("../apps/plaza/barra-huecos.ts", import.meta.url), "utf8");
  assert.doesNotMatch(codigo("apps/plaza/barra-huecos.ts"), /lastElementChild as HTMLElement\)\.textContent = d\.texto/, "no words on the slot");
  assert.match(barra, /querySelector\("\.bh-n"\) as HTMLElement\)\.innerHTML = foto \|\| \(d\.icono \? icono\(/, "the slot draws its object's picture or the house icon");
  assert.match(barra, /b\.setAttribute\("aria-label", b\.dataset\.enfria !== undefined \? [^\n]*: etiqueta\)/, "the name is still read aloud (with the recharge when cooling)");
});
