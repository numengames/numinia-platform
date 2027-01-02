// PER1 · what a builder made must still be there after the ground changes under it, after a rejoin and after a restart.
// Found in a live QA session: switching the nature's relief on and off (the ground changing and changing back) sank every raised thing of the
// world to y = 0 for good (the store held `s:<id>` = 0 for things standing 2.6 m up) and rebuilt every solid box from a stored box that was
// not the thing's own, so walkways and blocks left a phantom wall far away. Headless; a world folder kept in a Map, the object journal on disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import clientes from "../features/cliente.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { alturaBase } from "../packages/relieve/src/espacio-base.ts";
import { alturaEn } from "../packages/relieve/src/relieve.ts";
import { sueloDeClave, sueloDe, cajaEnMundo } from "../features/objetos/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")!.modelo;
const SEMILLA = 1234, BASE = 42;
const nat = (x: number, z: number) => alturaEn(SEMILLA, x, z, { tamano: 200, plaza: 12, sinEstanque: false });
type Fila = Record<string, unknown>;

/** The files a world folder holds, shared by the worlds of one test: a «restart» is a new world over the same files and the same journal. */
function carpeta() { return { ficheros: new Map<string, unknown>([["naturaleza.json", { activa: true, semilla: SEMILLA }]]), dir: carpetaTemporal("per1-suelo-") }; }

function mundo(c: ReturnType<typeof carpeta>, storage: FileStorage) {
  const partes = conMundo(funciones, ((f: string) => c.ficheros.get(f)) as never, () => {}, (f, d) => { c.ficheros.set(f, d); });
  const inst = new Instance({ seed: 7, capacity: 4, k: 50, snapshotEvery: 2, features: partes, log: () => {}, storage, puede: (_w, a) => a === "construir" });
  const t = inst.join(0);
  const s = new ClientSession(t, { features: clientes, view: new Proxy({}, { get: () => () => {} }) as never });
  const pump = (n = 1) => { for (let k = 0; k < n; k++) { t.flush(); s.tick(0, 0, 0); t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  const objetos = () => new Map([...inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([k, v]) => [k.slice(8), v])) as Map<string, Fila>;
  const almacen = () => (inst.features as unknown as { almacenes: Map<string, { set(k: string, v: unknown): void; get(k: string): unknown }> }).almacenes.get("objetos")!;
  /** A second page joining the same world (a person leaving and coming back): what it is given. */
  const nuevaPagina = () => {
    const t2 = inst.join(1), s2 = new ClientSession(t2, { features: clientes, view: new Proxy({}, { get: () => () => {} }) as never });
    for (let k = 0; k < 4; k++) { t.flush(); t2.flush(); s2.tick(0, 0, 0); t2.flush(); inst.tick(); t.flush(); t2.flush(); }
    return new Map([...s2.features.stateOf("objetos")]) as Map<string, Fila>;
  };
  return { inst, s, pump, objetos, almacen, nuevaPagina };
}
const base = (m: ReturnType<typeof mundo>, activa: boolean) => { m.s.features.send("espacio-base", "encender", { activa }); m.pump(3); };
const cerca = (a: unknown, b: number, e = 0.011) => Math.abs(Number(a) - b) < e;
/** A thing of the world, placed 2.6 m over the nature's ground, with the store forgetting how high it stands (what a template or an old world holds). */
function poner(m: ReturnType<typeof mundo>, x: number, z: number, y: number, nombre: string): string {
  m.s.features.send("objetos", "colocar", { modelo: BLOQUE, x, y, z, nombre, decorado: false }); m.pump(2);
  const id = [...m.objetos()].find(([, o]) => o.nombre === nombre)![0];
  m.almacen().set(`s:${id}`, 0);
  return id;
}

test("sueloDeClave reads back every key sueloDe writes (so a change of ground knows what the things stood on)", () => {
  for (const s of [sueloDe(undefined, undefined), sueloDe({ activa: true, semilla: 7 }, undefined), sueloDe(undefined, { activa: true, semilla: 9, tamano: 150, plaza: 10, estanque: false })]) {
    const r = sueloDeClave(s.clave)!;
    assert.ok(r, s.clave);
    for (const [x, z] of [[0, 0], [31.5, -47], [-60, 12.25]]) assert.equal(r.altura(x, z), s.altura(x, z), `${s.clave} at ${x},${z}`);
  }
  assert.equal(sueloDeClave("nothing known"), null);
});

test("a raised thing keeps its height when the ground changes and changes back, for a page that joins later and after a restart", async () => {
  const c = carpeta(), s1 = new FileStorage(c.dir), m = mundo(c, s1);
  const x = 30, z = 20, y = nat(x, z) + 2.6;
  const id = poner(m, x, z, y, "Sign");
  base(m, true);
  assert.ok(cerca(m.objetos().get(id)!.y, alturaBase(BASE, x, z) + 2.6), `kept 2.6 m over the new ground: ${m.objetos().get(id)!.y}`);
  base(m, false);
  assert.ok(cerca(m.objetos().get(id)!.y, y), `back on the nature's ground it is where it was: ${m.objetos().get(id)!.y} vs ${y} (the base sank it to the ground)`);
  assert.ok(cerca(m.nuevaPagina().get(id)?.y, y), "a page that joins now is given the same height");
  await s1.flush();
  const m2 = mundo(c, new FileStorage(c.dir));
  assert.ok(cerca(m2.objetos().get(id)?.y, y), "and after a restart");
});

test("the ground changing while the server is down: the thing keeps its height over the ground it was saved on", async () => {
  const c = carpeta(), s1 = new FileStorage(c.dir), m = mundo(c, s1);
  const x = -24, z = 41, y = nat(x, z) + 2.6;
  const id = poner(m, x, z, y, "Slab");
  m.pump(2);
  await s1.flush();
  c.ficheros.set("espacio-base.json", { activa: true, semilla: BASE }); // someone edits the world's files before it starts again
  const m2 = mundo(c, new FileStorage(c.dir));
  m2.pump(3);
  assert.ok(cerca(m2.objetos().get(id)?.y, alturaBase(BASE, x, z) + 2.6), `kept 2.6 m over the new ground: ${m2.objetos().get(id)?.y}`);
});

test("a solid thing's box moves up and down with it when the ground changes: it is never rebuilt from a stored box that is not its own", () => {
  const c = carpeta(), m = mundo(c, new FileStorage(c.dir));
  const x = 36, z = -18, y = nat(x, z) + 1.5;
  const id = poner(m, x, z, y, "Block");
  m.s.features.send("objetos", "ajustar", { id, colision: "caja", bx0: -0.5, by0: -0.5, bz0: -0.5, bx1: 0.5, by1: 0.5, bz1: 0.5 }); m.pump(2);
  const antes = m.objetos().get(id)!;
  assert.equal(antes.solido, true);
  m.almacen().set(`c:${id}`, [-50, -50, -50, 50, 50, 50]); // a world whose stored box is in world space or just wrong
  base(m, true);
  const dy = Number(m.objetos().get(id)!.y) - Number(antes.y), d = m.objetos().get(id)!;
  assert.ok(Math.abs(dy) > 0.05, "the ground is not the same here: it moved");
  for (const k of ["bx0", "bz0", "bx1", "bz1"]) assert.equal(d[k], antes[k], `${k} is the same place`);
  assert.ok(cerca(d.by0, Number(antes.by0) + dy) && cerca(d.by1, Number(antes.by1) + dy), `the box went up/down with the thing: ${d.by0}..${d.by1} vs ${antes.by0}..${antes.by1} + ${dy}`);
});

test("the QA range template is consistent: every solid thing's own box rebuilds its saved box, and every thing's saved height is its y", () => {
  const st = new Map<string, Fila>(), kv = new Map<string, unknown>();
  for (const l of readFileSync(new URL("../plantillas/qa-range/datos/objetos.jsonl", import.meta.url), "utf8").split("\n")) {
    if (!l.trim()) continue;
    const d = JSON.parse(l);
    if (d.op === "s") st.set(d.key, d.value); else if (d.op === "k") kv.set(d.key, d.value);
  }
  assert.ok(st.size >= 30);
  for (const [id, o] of st) {
    assert.equal(Number(kv.get(`s:${id}`) ?? 0), Number(o.y), `${o.nombre}: the saved height over the ground is its y (flat ground)`);
    if (o.solido !== true) continue;
    const caja = cajaEnMundo(o as never, kv.get(`c:${id}`) as never);
    for (const [k, v] of Object.entries(caja)) assert.ok(Math.abs(v - Number(o[k])) < 0.06, `${o.nombre}: ${k} ${v} vs saved ${String(o[k])}`);
  }
});
