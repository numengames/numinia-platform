// TRE1: the `trepable` mark on a thing of the world (features/objetos): whoever builds marks a SOLID thing climbable or takes the mark off (one step of undo
// each way); a thing that is not solid cannot be marked; an `ajustar` keeps the mark; and the simulation's flags follow the state (only with the climbing
// piece on). Climbing itself: test/trepar.test.ts and test/trepar-sim.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { objetos } from "../features/objetos/feature.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { carpeta } from "./util/tmp.ts";

const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")!.modelo;
const cosa = (nombre: string, solido: boolean) => JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key: solido ? "a1" : "a2", value: {
  modelo: BLOQUE, x: 3, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, nombre, decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1,
  solido, colision: solido ? "caja" : "ninguna", bx0: solido ? 3 : 0, by0: 0, bz0: solido ? 0 : 0, bx1: solido ? 4 : 0, by1: solido ? 1 : 0, bz1: solido ? 1 : 0,
  alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" } });

function mundo(trepar: boolean) {
  const dir = carpeta("trepable-");
  writeFileSync(join(dir, "objetos.jsonl"), [cosa("Muro", true), cosa("Adorno", false)].join("\n") + "\n");
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], "en"), ...(trepar ? [crearTrepar({ activa: true })] : [])], storage: new FileStorage(dir), puede: (_w, accion) => accion === "construir" });
  const t = inst.join(0), cli = crearCliente(), rech: string[] = [];
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") rech.push(String(m.motivo)); });
  const pump = (k = 3) => { for (let i = 0; i < k; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  const marca = (id: string) => (s.features.stateOf("objetos").get(id) as { trepable?: boolean } | undefined)?.trepable === true;
  return { inst, s, cli, pump, rech, marca };
}

test("objetos: marking a solid thing climbable shows in the shared state and in the simulation's flags; taking the mark off puts it back", () => {
  const W = mundo(true);
  assert.equal(W.inst.sim.trepar, null, "nothing flagged yet: the simulation climbs nothing");
  assert.deepEqual(W.cli.constructor.trepableId("a1", true), { ok: true }); W.pump();
  assert.equal(W.marca("a1"), true);
  assert.deepEqual([...W.inst.sim.trepar!], [1], "the one solid box is flagged");
  W.s.features.send("objetos", "ajustar", { id: "a1", solido: true, colision: "caja", bx0: 3, by0: 0, bz0: 0, bx1: 4, by1: 1, bz1: 1, oculto: false, volumen: 1, alcance: "burbuja", radio: 8, grupo: "auto", enlace: "" }); W.pump();
  assert.equal(W.marca("a1"), true, "an ajustar keeps the mark");
  assert.deepEqual(W.cli.constructor.trepableId("a1", false), { ok: true }); W.pump();
  assert.equal(W.marca("a1"), false);
  assert.equal(W.inst.sim.trepar, null, "no flag left: back to none");
});

test("objetos: a thing that is not solid cannot be marked climbable, and says why; an unknown id is said at once", () => {
  const W = mundo(true);
  W.cli.constructor.trepableId("a2", true); W.pump();
  assert.equal(W.marca("a2"), false);
  assert.match(W.rech.join(), /«Adorno» is not solid/);
  assert.equal(W.cli.constructor.trepableId("nada", true).ok, false);
});

test("objetos: the mark does nothing without the climbing piece (the simulation gets no flags)", () => {
  const W = mundo(false);
  W.cli.constructor.trepableId("a1", true); W.pump();
  assert.equal(W.marca("a1"), true, "the world remembers the mark");
  assert.equal(W.inst.sim.trepar, null, "but with no switch the simulation climbs nothing");
});
