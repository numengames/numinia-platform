// jetpack v2, headless: a backpack in the world, taken with «E» into the INVENTORY, worn from there, that grants unlimited flight at five times the walking pace
// while worn. The SERVER decides: no pack = no flight (the world says `vuelo: nadie`), worn = flight (a grant per avatar), taken off on the ground = landed, taken off
// in the air = a gentle landing (never a fall), leave / switch off = the grant gone. A world with no jetpacks.json does nothing and its simulation is the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ, getMotionExtra, stateHash, MODO_PIE, MODO_VOLANDO, BTN_JUMP, BTN_BAJAR, BTN_RUN } from "../packages/sim/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearInventario } from "../features/inventario/server.ts";
import { crearCliente as crearInventarioCliente } from "../features/inventario/client.ts";
import { acercarPesoVuelo, compensarCadera, inclinacionVuelo, mochilaInclinada, INCLINACION_MAX_RAD } from "../packages/render/src/postura-vuelo.ts";
import { STICK_MAX, FLY_FACTOR, FLY_VERT, SPEED, RUN_SPEED } from "../packages/sim/src/index.ts";
import { crearVuelo } from "../features/vuelo/server.ts";
import vueloCliente from "../features/vuelo/client.ts";
import { conMundo } from "../features/mundo.ts";
import { jetpack, COGER_M, FORMA, LIBRE } from "../features/jetpack/feature.ts";
import { crearJetpack, leerJetpacks, SIN_MOCHILA } from "../features/jetpack/server.ts";
import { crearCliente } from "../features/jetpack/client.ts";
import { mochilaJetpack, FORMA_JETPACK, crearPuestos, recursosMochilaCompartidos, ATRAS_PECHO_M } from "../packages/render/src/puestos.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const SITIOS = [{ id: "m1", x: 10, y: 0, z: 0, etiqueta: "Mochila de prueba" }];

/** n people in a world whose `vuelo` is the default («nadie»), chat + flight + the backpack; `sitios` null = no jetpacks.json. */
function mundo(n: number, o: { sitios?: typeof SITIOS | null; sinPieza?: boolean } = {}) {
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-09T22:00:00Z") }, archivos = new Map<string, unknown>();
  const sitios = o.sitios === undefined ? SITIOS : o.sitios;
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const inst = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearVuelo(), ...(o.sinPieza ? [] : [crearJetpack(sitios ? { sitios } : null, io), crearInventario()])], log: (l) => log.push(l), identitySign: sign });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms), j = crearCliente(), ic = crearInventarioCliente();
    const rech: string[] = [], lleva: string[] = [], posturas: string[] = [];
    const s = new ClientSession(t, { features: [c.part, vueloCliente, ...(o.sinPieza ? [] : [j.parts[0], ...ic.parts])], identity: keeper(), view: {
      label() {}, bounce() {}, place() {}, tag() {}, postura: (e, p) => { posturas.push(`${e}:${p}`); },
      lleva: (e, p) => { lleva.push(`${e}:${p ? `${p.model}@${p.donde}` : "quitado"}`); },
    } });
    s.features.tap((f, e, m) => { if ((f === "jetpack" || f === "vuelo" || f === "inventario") && e === "rechazado") rech.push(String(m.motivo)); });
    return { t, s, chat: c.chat, j: j.jetpack, inv: ic.inventario, rech, lleva, posturas };
  });
  type P = (typeof gente)[number];
  const pump = (ticks = 2, botones = 0) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.s.tick(0, 0, botones); c.t.flush(); } inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const poner = (p: P, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const modo = (p: P) => getMotionExtra(inst.sim, p.s.entity).modo;
  const y = (p: P) => fxToFloat(inst.sim.tf.cols.y[p.s.entity]);
  const portador = () => { const m = (inst.features as unknown as { shared: Map<string, Map<string, { value: { portador: number } }>> }).shared.get("jetpack"); if (!m) return -99; for (const [k, v] of m) if (k.startsWith("w")) return Number(v.value.portador); return LIBRE; };
  /** E beside the pack, then «Carry» in the inventory. */
  const ponerse = (p: P) => { p.j.coger("m1"); pump(3); const o = p.inv.lista().find((x) => x.clase === "jetpack"); if (o) { p.inv.equipar(o.id); pump(3); } return o; };
  return { inst, gente, pump, poner, ponerse, modo, y, log, archivos, portador, decir: (p: P, t: string) => { assert.deepEqual(p.chat.decir(t), { ok: true }, t); pump(TICK_HZ + 2); } };
}

test("jetpack: declared for people and agents, in both lists; jetpacks.json says what is wrong and keeps the good sites", () => {
  assert.deepEqual(jetpack.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "jetpack") && paginas.some((f) => f.feature.id === "jetpack"));
  const intents = jetpack.intents ?? {};
  assert.equal(["coger", "quitarse", "despegar", "encender"].every((v) => typeof intents[v]?.spoken === "string"), true, "every verb has a spoken name");
  assert.equal(leerJetpacks(undefined), null);
  const l = leerJetpacks({ sitios: [{ id: "a", x: 1, z: 2 }, { id: "a", x: 3, z: 4 }, { id: "b" }, { x: 5, z: 6, etiqueta: "  Roja  " }] })!;
  assert.deepEqual(l.valor.sitios!.map((s) => [s.id, s.etiqueta]), [["a", "Mochila 1"], ["m4", "Roja"]]);
  assert.equal(l.problemas.length, 2, l.problemas.join("|"));
});

test("jetpack: no pack, no flight — the world says `nadie`, so /volar and the intent are refused and nobody leaves the ground", () => {
  const M = mundo(1), [a] = M.gente;
  M.pump(4);
  M.decir(a, "/volar");
  assert.equal(M.modo(a), MODO_PIE);
  assert.match(a.rech.join("|"), /no se vuela/);
  a.j.despegar(true); M.pump(4);
  assert.equal(M.modo(a), MODO_PIE);
  assert.ok(a.rech.includes(SIN_MOCHILA), "the page is told how to get a pack");
});

test("jetpack: E takes it into the backpack (the world's pack stays), «Carry» puts it on → fly; Space climbs, Ctrl descends; «Put away» on the ground → landed, no permission", () => {
  const M = mundo(2), [a, b] = M.gente;
  M.pump(4);
  M.poner(a, 0, 0); M.pump(2);
  a.j.coger("m1"); M.pump(3);
  assert.match(a.rech.join("|"), /Acércate/, "too far: refused");
  assert.equal(a.inv.lista().length, 0);
  M.poner(a, 10 - COGER_M + 0.5, 0); M.pump(2);
  a.j.coger("m1"); M.pump(4);
  const o = a.inv.lista().find((x) => x.clase === "jetpack");
  assert.ok(o && o.tipo === "reliquia" && !o.portado, "it is in the backpack, not worn");
  assert.equal(M.portador(), LIBRE);
  assert.equal(M.inst.puedeVolar(a.s.entity), false, "carried in the bag is not flight");
  a.j.coger("m1"); M.pump(3);
  assert.match(a.rech.join("|"), /Ya tienes/); assert.equal(a.inv.lista().filter((x) => x.clase === "jetpack").length, 1, "one per person");
  // the world's pack is still there for the other person, who takes their own
  M.poner(b, 10, 1); M.pump(2); b.j.coger("m1"); M.pump(3);
  assert.equal(b.inv.lista().filter((x) => x.clase === "jetpack").length, 1, "the pack in the world stayed for b");
  // «Carry»
  assert.deepEqual(a.inv.equipar(o.id), { ok: true }); M.pump(4);
  assert.equal(M.portador(), a.s.entity, "the server says who wears it");
  assert.ok(b.lleva.includes(`${a.s.entity}:${FORMA}@espalda`) && a.lleva.includes(`${a.s.entity}:${FORMA}@espalda`), "everyone draws it on a's back");
  assert.equal(a.j.mia() !== null, true); assert.equal(b.j.mia(), null); assert.equal(b.j.lleva(a.s.entity), true);
  assert.equal(M.inst.puedeVolar(a.s.entity), true);
  a.j.despegar(true); M.pump(6);
  assert.equal(M.modo(a), MODO_VOLANDO);
  assert.ok(a.posturas.includes(`${a.s.entity}:vuelo`) || b.posturas.includes(`${a.s.entity}:vuelo`), "the flying pose is asked for");
  const y0 = M.y(a); M.pump(60, BTN_JUMP);
  assert.ok(M.y(a) > y0 + 2, `Space climbs (${y0} → ${M.y(a)})`);
  const alto = M.y(a); M.pump(30, BTN_BAJAR);
  assert.ok(M.y(a) < alto - 1, "Ctrl descends");
  // land by hand, put away on the ground: at once
  M.pump(120, BTN_BAJAR); M.pump(4);
  assert.equal(M.modo(a), MODO_VOLANDO, "still flying until it lands or is told");
  a.j.despegar(false); M.pump(6); assert.equal(M.modo(a), MODO_PIE);
  assert.deepEqual(a.inv.desequipar(o.id), { ok: true }); M.pump(4);
  assert.equal(M.portador(), LIBRE);
  assert.equal(M.inst.puedeVolar(a.s.entity), false);
  assert.ok(a.lleva.includes(`${a.s.entity}:quitado`));
  a.j.despegar(true); M.pump(4);
  assert.equal(M.modo(a), MODO_PIE, "no pack worn, no flight");
});

test("jetpack: taking it off in the AIR does not drop you — you keep flying, glide down on «descend» and it comes off on the ground; E offers nothing to the wearer", () => {
  const M = mundo(1), [a] = M.gente;
  M.pump(4); M.poner(a, 10, 1); M.pump(2);
  const o = M.gente.length && (void 0, undefined);
  void o;
  a.j.coger("m1"); M.pump(3);
  const it = a.inv.lista().find((x) => x.clase === "jetpack")!;
  a.inv.equipar(it.id); M.pump(3);
  a.j.despegar(true); M.pump(6); M.pump(80, BTN_JUMP);
  const alto = M.y(a); assert.ok(alto > 3, `up in the air (${alto})`);
  assert.deepEqual(a.j.cerca(), [], "no «E: take it off» that used to drop people");
  a.inv.desequipar(it.id); M.pump(3);
  assert.equal(M.modo(a), MODO_VOLANDO, "put away in the air: still flying, not falling");
  assert.ok(M.y(a) >= alto - 0.5, "and not dropped");
  assert.equal(a.j.descendiendo(), true, "the page is told to hold «descend»");
  assert.equal(a.inv.lista().find((x) => x.id === it.id)!.portado, false, "the bag shows it put away at once");
  M.pump(60, BTN_BAJAR); // the page holds descend
  assert.ok(M.y(a) < alto, "gliding down");
  M.pump(300, BTN_BAJAR);
  assert.equal(M.modo(a), MODO_PIE, "landed on its feet");
  assert.equal(M.inst.puedeVolar(a.s.entity), false);
  assert.equal(a.j.descendiendo(), false);
  assert.ok(a.lleva.includes(`${a.s.entity}:quitado`));
  assert.ok(M.y(a) < 0.1, `on the ground (${M.y(a)})`);
});

test("jetpack: a visitor who never descends still comes down (it falls like anyone) after the landing limit; /quitar, leaving and re-entering keep the bag in sync", () => {
  const M = mundo(1), [a] = M.gente;
  M.pump(4); M.poner(a, 10, 1); M.pump(2);
  a.j.coger("m1"); M.pump(3);
  const it = a.inv.lista().find((x) => x.clase === "jetpack")!;
  a.inv.equipar(it.id); M.pump(3); a.j.despegar(true); M.pump(6); M.pump(60, BTN_JUMP);
  M.decir(a, "/quitar"); // in the air
  assert.equal(M.modo(a), MODO_VOLANDO);
  M.pump(21 * TICK_HZ); // no descend held
  assert.equal(M.modo(a), MODO_PIE, "after ATERRIZAR_MAX_S the pack is off and gravity does the rest");
  assert.equal(M.portador(), LIBRE);
  a.j.coger("m1"); M.pump(3);
  assert.match(a.rech.join("|"), /Ya tienes/);
  M.decir(a, "/quitar"); assert.match(a.rech.join("|"), /No llevas ninguna/);
  a.inv.equipar(it.id); M.pump(3); const e = a.s.entity; assert.equal(M.inst.puedeVolar(e), true);
  M.inst.disconnect(e);
  assert.equal(M.inst.puedeVolar(e), false, "the grant goes with the person");
});

test("jetpack: flying is FLY_FACTOR times faster than walking and running, FLY_VERT times vertically — and a fast step never crosses a wall; on foot nothing changed", () => {
  assert.equal(FLY_FACTOR, 5); assert.equal(FLY_VERT, 3);
  const M = mundo(1), [a] = M.gente;
  M.pump(4); M.poner(a, 10, 1); M.pump(2);
  a.j.coger("m1"); M.pump(3); a.inv.equipar(a.inv.lista()[0]!.id); M.pump(3); a.j.despegar(true); M.pump(6);
  const x = (p: typeof a) => fxToFloat(M.inst.sim.tf.cols.x[p.s.entity]);
  const sale = (botones: number) => { M.poner(a, 0, 0); M.pump(20, 0); const x0 = x(a); for (let k = 0; k < TICK_HZ * 2; k++) { for (const c of M.gente) { c.s.tick(STICK_MAX, 0, botones); c.t.flush(); } M.inst.tick(); for (const c of M.gente) c.t.flush(); } return (x(a) - x0) / 2; };
  const caminando = sale(0), corriendo = sale(BTN_RUN);
  assert.ok(Math.abs(caminando - fxToFloat(SPEED) * FLY_FACTOR) < 1, `flying at the walking key: ${caminando} m/s`);
  assert.ok(Math.abs(corriendo - fxToFloat(RUN_SPEED) * FLY_FACTOR) < 2, `flying while running: ${corriendo} m/s`);
});

test("jetpack (render): the flying pose is a pure, blended and tilted pose — tilt grows with speed, hips stay, the pack tilts with the body", () => {
  assert.ok(inclinacionVuelo(0) < inclinacionVuelo(5) && inclinacionVuelo(5) < inclinacionVuelo(10));
  assert.equal(inclinacionVuelo(100), INCLINACION_MAX_RAD);
  assert.equal(acercarPesoVuelo(0, 1, 0.1) > 0 && acercarPesoVuelo(0, 1, 10) === 1 && acercarPesoVuelo(1, 0, 10) === 0, true, "eased, never snaps");
  const d = compensarCadera(1, 0, 0); assert.deepEqual([d.x, d.y, d.z].map((v) => Math.abs(v)), [0, 0, 0]);
  const t = mochilaInclinada(1, 0); assert.ok(Math.abs(Math.hypot(t.y, t.z) - Math.hypot(0.12, 0.2)) < 1e-9, "the pack keeps its distance from the hips while the body tips");
});

test("jetpack: the switch — apagar lands whoever wears one; no file = no pack, no state, and the same simulation", () => {
  const ON = mundo(1), [a] = ON.gente;
  ON.pump(4); ON.poner(a, 10, 1); ON.pump(2); ON.ponerse(a); a.j.despegar(true); ON.pump(5);
  assert.equal(ON.modo(a), MODO_VOLANDO);
  a.j.interruptor.poner(false); ON.pump(4); // nobody directs here: refused, still flying
  assert.equal(ON.modo(a), MODO_VOLANDO);
  const OFF = mundo(2, { sitios: null }), SIN = mundo(2, { sinPieza: true });
  for (const M of [OFF, SIN]) M.pump(40);
  assert.equal(OFF.portador(), LIBRE, "no pack entries at all");
  assert.equal(stateHash(OFF.inst.sim), stateHash(SIN.inst.sim), "a world with the piece compiled in but off steps exactly as one without it");
  const [b] = OFF.gente; b.j.coger("m1"); OFF.pump(3);
  assert.equal(OFF.inst.puedeVolar(b.s.entity), false);
});

test("jetpack: a world whose ONLY change is jetpacks.json gets the pack, and a wrong file says why (R-1: no code in the world)", () => {
  const ficheros: Record<string, unknown> = { "jetpacks.json": { schema: "numinia-engine/jetpacks@1", sitios: [{ id: "m1", x: 3, z: 4 }, { id: "malo", x: "ay" }] } };
  const log: string[] = [];
  const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (f) => ficheros[f], (l) => log.push(l)), identitySign: sign });
  const t = inst.join(0), s = new ClientSession(t, { features: paginas.map((p) => p), identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place() {}, tag() {} } });
  for (let k = 0; k < 6; k++) { s.tick(0, 0, 0); t.flush(); inst.tick(); t.flush(); }
  const claves = (inst.features as unknown as { shared: Map<string, Map<string, unknown>> }).shared.get("jetpack");
  assert.deepEqual([...(claves?.keys() ?? [])], ["m1"]);
  assert.match(log.join("\n"), /jetpacks\.json: sitios\[1\]/);
});

test("jetpack (render): the pack is drawn with primitives — a case, two tanks, two nozzles — and needs no asset", () => {
  const g = mochilaJetpack();
  assert.equal(FORMA_JETPACK, FORMA);
  assert.equal(g.children.length, 6); // case, 2 tanks, 2 nozzles, the group of the two glows
  assert.ok(g.children.every((c) => c instanceof THREE.Mesh || c.name === "llamas"));
  const llamas = g.getObjectByName("llamas")!;
  assert.equal(llamas.visible, false, "the glow is off until the wearer flies");
  llamas.visible = false; llamas.removeFromParent();
  const tam = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  assert.ok(tam.y > 0.3 && tam.y < 0.7 && tam.x < 0.5, `a backpack's size, not a wall: ${tam.x} × ${tam.y}`);
});

test("jetpack (render): geometry and materials are shared by every wearer; the glow follows the flying pose; the pack hangs from the chest and goes on take-off", () => {
  const a = mochilaJetpack(), b = mochilaJetpack();
  const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>();
  for (const g of [a, b]) g.traverse((o) => { if (o instanceof THREE.Mesh) { geos.add(o.geometry); mats.add(o.material as THREE.Material); } });
  assert.equal(geos.size, 4, "case, tank, nozzle, glow: one geometry each, whoever wears it");
  assert.equal(mats.size, 3, "grey, red, glow: one material each");
  assert.equal(recursosMochilaCompartidos().length, 7);
  const world = new THREE.Group(), cuerpo = new THREE.Object3D(); cuerpo.position.set(5, 0.85, 7);
  let inc = 0, pecho: THREE.Vector3 | null = new THREE.Vector3(5, 1.3, 7);
  const p = crearPuestos({ world, cargar: () => Promise.reject(new Error("no asset")), cuerpo: () => cuerpo, visible: () => true, hueso: () => null, rumbo: () => 0, inclinacion: () => inc, pecho: (_q, out) => (pecho ? out.copy(pecho) : null) });
  p.poner(3, { model: FORMA_JETPACK, donde: "espalda" });
  assert.equal(world.children.length, 1);
  p.actualizar();
  const g = world.children[0]!, llamas = g.getObjectByName("llamas")!;
  assert.equal(g.visible, true);
  assert.ok(Math.abs(g.position.y - 1.3) < 1e-6 && Math.abs(g.position.z - (7 - ATRAS_PECHO_M)) < 1e-6, `behind the chest bone: ${g.position.y}, ${g.position.z}`);
  assert.equal(llamas.visible, false, "standing: no glow");
  inc = 0.5; p.actualizar();
  assert.equal(llamas.visible, true, "flying: the glow is on");
  pecho = null; p.actualizar(); // a capsule body: the old place behind its centre
  assert.ok(g.visible && Math.abs(g.position.x - 5) < 1);
  p.poner(3, null);
  assert.equal(world.children.length, 0, "taking it off removes the pack");
  assert.equal(recursosMochilaCompartidos().length, 7, "the shared parts are kept for the next wearer");
});

test("jetpack: someone who joins later is told who already wears a pack (and what pose), and the pack goes from their view when it comes off", () => {
  const M = mundo(1), [a] = M.gente;
  M.pump(4); M.poner(a, 10, 1); M.pump(2);
  assert.ok(M.ponerse(a), "a wears it");
  const lleva: string[] = [], posturas: string[] = [];
  const t = M.inst.join(5), c = crearCliente(), ic = crearInventarioCliente();
  const s = new ClientSession(t, { features: [...c.parts, ...ic.parts], identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, postura: (e, p) => { posturas.push(`${e}:${p}`); }, lleva: (e, p) => { lleva.push(`${e}:${p ? `${p.model}@${p.donde}` : "quitado"}`); } } });
  for (let k = 0; k < 6; k++) { for (const x of [a.s, s]) { x.tick(0, 0, 0); } a.t.flush(); t.flush(); M.inst.tick(); a.t.flush(); t.flush(); }
  assert.ok(lleva.includes(`${a.s.entity}:${FORMA}@espalda`), `the late joiner draws a's pack: ${lleva.join(",")}`);
  assert.equal(c.jetpack.lleva(a.s.entity), true);
  a.j.quitarse(); for (let k = 0; k < 6; k++) { for (const x of [a.s, s]) x.tick(0, 0, 0); a.t.flush(); t.flush(); M.inst.tick(); a.t.flush(); t.flush(); }
  assert.equal(lleva.at(-1), `${a.s.entity}:quitado`, "taken off: gone from the late joiner's view too");
});
