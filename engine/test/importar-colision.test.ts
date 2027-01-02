// Importer collision rules (importar-reglas.ts, importar-aligerar.ts): names → ninguna|caja|malla, the world box of a caja,
// the report of what has no collision, the cap-lightening of a big .glb and the spawn height. Real .glb bytes built here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { importarMundoHyperfy, informeTexto } from "../packages/server/src/importar-hyperfy.ts";
import { aligerarImportacion } from "../packages/server/src/importar-aligerar.ts";
import { cajaDeGlb, coincide, colisionPorNombre, leerReglas, REGLAS_FICHERO } from "../packages/server/src/importar-reglas.ts";
import { triangulosDeGlb } from "../packages/sim/src/colision-glb.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { leerAparicion } from "../features/entorno/esquema.ts";
import { fx } from "../packages/core/src/index.ts";
import { TOPES_MB } from "../packages/net/src/ficheros.ts";
import { carpeta } from "./util/tmp.ts";

/** A valid .glb: one mesh of `pos` (float vec3, optionally with indices), one node at `trasl`. */
function glb(pos: Float32Array, indices?: Uint32Array, trasl = [0, 0, 0]): Uint8Array {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { min[i % 3] = Math.min(min[i % 3], pos[i]); max[i % 3] = Math.max(max[i % 3], pos[i]); }
  const pb = Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), ib = indices ? Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength) : Buffer.alloc(0);
  const bin = Buffer.concat([pb, ib]);
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, translation: trasl }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, ...(indices ? { indices: 1 } : {}) }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: "VEC3", min, max }, ...(indices ? [{ bufferView: 1, componentType: 5125, count: indices.length, type: "SCALAR" }] : [])],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, ...(indices ? [{ buffer: 0, byteOffset: pb.length, byteLength: ib.length }] : [])], buffers: [{ byteLength: bin.length }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const pad = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + pad.length, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(pad.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  return new Uint8Array(Buffer.concat([h, c1, js, c2, pad]));
}
/** A unit-ish box 2 × 1 × 4 centred on x,z at floor y=0 (8 corners, 12 triangles). */
function cajaGlb(): Uint8Array {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? 1 : -1, i & 2 ? 1 : 0, i & 4 ? 2 : -2);
  const f = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  return glb(new Float32Array(p), new Uint32Array(f));
}

type Cosa = { bp: string; nombre: string; glb: Uint8Array | Buffer; pos?: number[]; scale?: number[] };
function mundo(base: string, cosas: Cosa[], config: Record<string, string> = {}) {
  const assetsDir = join(base, "assets"); mkdirSync(assetsDir, { recursive: true });
  const dbPath = join(base, "db.sqlite"), db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)"); db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)"); db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  for (const [k, v] of Object.entries(config)) db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run(k, v);
  for (const c of cosas) {
    const sha = createHash("sha256").update(c.glb).digest("hex"); writeFileSync(join(assetsDir, `${sha}.glb`), c.glb);
    db.prepare("INSERT INTO blueprints (id, data) VALUES (?, ?)").run(c.bp, JSON.stringify({ name: c.nombre, model: `asset://${sha}.glb` }));
    db.prepare("INSERT INTO entities (id, data) VALUES (?, ?)").run(`e-${c.bp}`, JSON.stringify({ id: `e-${c.bp}`, type: "app", blueprint: c.bp, position: c.pos ?? [0, 0, 0], scale: c.scale ?? [1, 1, 1] }));
  }
  db.close();
  return { dbPath, assetsDir };
}
const objetos = (destino: string) => Object.fromEntries((JSON.parse(readFileSync(join(destino, "datos", "objetos.json"), "utf8")).state as [string, { value: Record<string, unknown> }][]).map(([, v]) => [String(v.value.nombre), v.value]));

test("rules: globs are whole-name and case-insensitive; precedence ninguna > malla > caja; bad files say how to fix them", () => {
  assert.equal(coincide("Runway*", "runway 12"), true);
  assert.equal(coincide("Runway*", "My Runway"), false);
  assert.equal(coincide("a.b", "axb"), false);
  const r = leerReglas({ malla: ["Ground"], caja: ["*"], ninguna: ["Fl*"], oculto: ["Bridge*"] });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(colisionPorNombre(r.value, "Ground"), { colision: "malla", regla: "Ground" });
  assert.deepEqual(colisionPorNombre(r.value, "Flowers"), { colision: "ninguna", regla: "Fl*" });
  assert.deepEqual(colisionPorNombre(r.value, "Wall"), { colision: "caja", regla: "*" });
  const mal = leerReglas({ caja: "Wall", defecto: "mucha" });
  assert.equal(mal.ok, false);
  assert.match(!mal.ok ? mal.issues.join(" ") : "", /"caja" debe ser una lista/);
  assert.match(!mal.ok ? mal.issues.join(" ") : "", /"defecto" debe ser/);
});

test("cajaDeGlb: the box in the model's own axes, through node transforms; null for bytes that are not a .glb", () => {
  assert.deepEqual(cajaDeGlb(cajaGlb()), [-1, 0, -2, 1, 1, 2]);
  assert.deepEqual(cajaDeGlb(glb(new Float32Array([0, 0, 0, 1, 1, 1, 0, 1, 0]), undefined, [10, 0, 0])), [10, 0, 0, 11, 1, 1]);
  assert.equal(cajaDeGlb(Buffer.from("glTF-fake")), null);
});

test("importer without rules = as before: nothing collides, and the report says why", () => {
  const base = carpeta("impcol-sin-");
  const m = mundo(base, [{ bp: "a", nombre: "Wall", glb: cajaGlb() }]), destino = join(base, "w");
  const informe = importarMundoHyperfy({ ...m, destino });
  const o = objetos(destino).Wall;
  assert.equal(o.colision, "ninguna"); assert.equal(o.solido, false); assert.equal(o.bx1, 0);
  assert.equal(informe.colision?.reglas, null);
  assert.equal(informe.colision?.sinColision.length, 1);
  assert.match(informeTexto(informe), /sin importar\.reglas\.json: nada colisiona/);
});

test("importer with importar.reglas.json in the destination: caja gets its world box, malla and ninguna by name, oculto warns without collision", async () => {
  const base = carpeta("impcol-");
  const m = mundo(base, [
    { bp: "w", nombre: "Wall 1", glb: cajaGlb(), pos: [10, 3, 0], scale: [2, 2, 2] },
    { bp: "g", nombre: "Ground", glb: glb(new Float32Array([-5, 0, -5, 5, 0, -5, 0, 0, 5]), new Uint32Array([0, 1, 2])) },
    { bp: "f", nombre: "Flowers", glb: cajaGlb() },
    { bp: "x", nombre: "Bridge A", glb: Buffer.from("glTF-not-measurable") },
    { bp: "u", nombre: "Unlisted", glb: cajaGlb() },
  ]);
  const destino = join(base, "w"); mkdirSync(destino, { recursive: true });
  writeFileSync(join(destino, REGLAS_FICHERO), JSON.stringify({ malla: ["Ground"], caja: ["Wall*", "Bridge*"], ninguna: ["Flowers"], oculto: ["Bridge*"] }));
  const informe = await aligerarImportacion(destino, importarMundoHyperfy({ ...m, destino }));
  const o = objetos(destino);
  assert.equal(o["Wall 1"].colision, "caja"); assert.equal(o["Wall 1"].solido, true);
  assert.deepEqual([o["Wall 1"].bx0, o["Wall 1"].by0, o["Wall 1"].bz0, o["Wall 1"].bx1, o["Wall 1"].by1, o["Wall 1"].bz1], [8, 3, -4, 12, 5, 4]);
  assert.equal(o.Ground.colision, "malla"); assert.equal(o.Ground.solido, true);
  assert.equal(o.Flowers.colision, "ninguna");
  assert.equal(o.Unlisted.colision, "ninguna");
  assert.equal(o["Bridge A"].colision, "ninguna"); assert.equal(o["Bridge A"].oculto, true);
  const c = informe.colision!;
  assert.deepEqual([c.malla, c.caja, c.ninguna], [1, 1, 3]);
  assert.deepEqual(c.mallas, [{ id: "e-g", nombre: "Ground", triangulos: 1 }]);
  const por = Object.fromEntries(c.sinColision.map((s) => [s.nombre, s.razon]));
  assert.match(por.Flowers, /dice ninguna/); assert.match(por.Unlisted, /ninguna regla/); assert.match(por["Bridge A"], /no se pudo medir/);
  assert.ok(informe.avisos!.some((a) => a.tipo === "colision" && /oculto y sin colisión/.test(a.detalle)));
  assert.match(readFileSync(join(destino, "informe-importacion.txt"), "utf8"), /Sin colisión \(3\)/);
});

test("a malla the server could not build (too many triangles) is lowered to caja and reported", async () => {
  const base = carpeta("impcol-malla-");
  const m = mundo(base, [{ bp: "g", nombre: "Ground", glb: glb(new Float32Array([-5, 0, -5, 5, 0, -5, 0, 0, 5, 9, 0, 9, 8, 0, 9, 9, 0, 8]), new Uint32Array([0, 1, 2, 3, 4, 5])) }]);
  const destino = join(base, "w");
  const informe = await aligerarImportacion(destino, importarMundoHyperfy({ ...m, destino, reglas: { defecto: "ninguna", malla: ["Ground"], caja: [], ninguna: [], oculto: [] } }), { trianguloMax: 1 });
  assert.equal(objetos(destino).Ground.colision, "caja");
  assert.deepEqual([informe.colision!.malla, informe.colision!.caja], [0, 1]);
  assert.ok(informe.avisos!.some((a) => a.tipo === "colision" && /malla no se puede construir/.test(a.detalle)));
});

test("a .glb over the upload cap is lightened (never the cap raised), repointed and still readable", async () => {
  const base = carpeta("impcol-grande-");
  const n = 1_200_000; // non-indexed smooth surface: 1.2 M vertices = 13.7 MB of floats
  const p = new Float32Array(n * 3);
  for (let t = 0; t < n / 3; t++) for (let k = 0; k < 3; k++) { const i = (t * 3 + k) * 3, g = t % 600, f = (t / 600) | 0; p[i] = g * 0.1 + (k === 1 ? 0.1 : 0); p[i + 1] = Math.sin(g * 0.05) + Math.cos(f * 0.05); p[i + 2] = f * 0.1 + (k === 2 ? 0.1 : 0); }
  const grande = glb(p);
  assert.ok(grande.length > TOPES_MB.glb * 1048576, "fixture must be over the cap");
  const m = mundo(base, [{ bp: "g", nombre: "Ground", glb: grande }]), destino = join(base, "w");
  const bruto = importarMundoHyperfy({ ...m, destino, reglas: { defecto: "ninguna", malla: ["Ground"], caja: [], ninguna: [], oculto: [] } });
  assert.ok(bruto.avisos!.some((a) => a.tipo === "tamano"));
  const informe = await aligerarImportacion(destino, bruto, { trianguloMax: 1_000_000 });
  const a = informe.aligerados![0];
  assert.ok(a.nuevo, `lightened to ${a.despues} bytes with ${a.metodo}`);
  assert.ok(a.despues <= TOPES_MB.glb * 1048576 && a.despues < a.antes);
  assert.equal(informe.avisos!.some((x) => x.tipo === "tamano"), false);
  const nuevo = readFileSync(join(destino, "datos", "activos", a.nuevo!));
  assert.equal(createHash("sha256").update(nuevo).digest("hex") + ".glb", a.nuevo);
  assert.equal(existsSync(join(destino, "datos", "activos", a.archivo)), false);
  assert.equal(objetos(destino).Ground.modelo, a.nuevo!.slice(0, -4));
  const t = await triangulosDeGlb(nuevo, { max: 1_000_000 });
  assert.ok(t.ok && t.value.triangulos === n / 3, "same triangles after lightening");
  assert.equal(informe.colision!.malla, 1);
});

test("spawn: aparicion.y is accepted by the engine's reader and people arrive at that height", () => {
  assert.deepEqual(leerAparicion({ aparicion: { x: 1, z: 2, radio: 1, y: 30.5 } }), { ok: true, value: { x: 1, z: 2, radio: 1, y: 30.5 } });
  const mal = leerAparicion({ aparicion: { x: 1, z: 2, radio: 1, y: "alto" } });
  assert.equal(mal.ok, false);
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1, y: 30 } });
  const e = inst.connect({ send() {}, onMessage() {}, close() {} } as never);
  assert.equal(inst.sim.tf.cols.y[e], fx(30));
  const sin = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 } });
  const e2 = sin.connect({ send() {}, onMessage() {}, close() {} } as never);
  assert.equal(sin.sim.tf.cols.y[e2], 0);
});
