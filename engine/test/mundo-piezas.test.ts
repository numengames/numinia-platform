// What the world's files do to the pieces at start, pinned: for every template world (and a few made-up ones that reach the
// other branches) the pieces rebuilt with the world's data, the warnings, the files asked, the shared state and the fingerprint.
// The reference was recorded before each piece started declaring its own files. A change in a template or in what a piece
// publishes is expected to move it: record again with `node test/mundo-piezas.test.ts --record` and read the diff.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Instance } from "../packages/instance/src/index.ts";
import { leerMundo } from "../packages/server/src/mundo.ts";
import { conMundo } from "../features/mundo.ts";
import { serverPart } from "../packages/feature/src/index.ts";
import type { ServerPart, WorldData } from "../packages/feature/src/index.ts";
import { ganchosDelMundo } from "../features/ganchos-capsulas.ts";
import { interaccionesDelMundo } from "../features/interacciones.ts";
import funciones from "../features/servidor.ts";
import { FORMATOS } from "../features/formatos.ts";
import { codigo } from "./util/fuente.ts";

const ruta = (r: string): string => fileURLToPath(new URL(r, import.meta.url));
const REFERENCIA = ruta("fixtures/mundo-piezas.json");
type Leer = (fichero: string) => unknown;

const huella = (v: unknown): string => createHash("sha256").update(JSON.stringify(v) ?? "").digest("hex").slice(0, 16);

function mundos(): [string, Leer][] {
  const out: [string, Leer][] = [];
  for (const n of readdirSync(ruta("../plantillas")).sort()) {
    const dir = ruta(`../plantillas/${n}/entorno`);
    if (existsSync(dir)) out.push([n, leerMundo(dir, () => {})]);
  }
  const todos = (v: (f: string) => unknown): Leer => (f) => (FORMATOS.has(f) ? v(f) : undefined);
  const linea = { id: "a", nombre: "A", x: 1, z: 1 };
  const listas = ["sitios", "pantallas", "torres", "puertas", "botones", "cosas", "hologramas", "muros", "criaturas", "disparadores", "movedores", "contadores", "claves", "sucesos", "espacios", "lecturas", "burbujas", "altavoces", "plataformas", "aspectos", "armarios", "zonas", "cues", "sonidos", "especies", "elementos", "avatares", "dominios", "peces"];
  out.push(["empty", () => undefined]);
  out.push(["braces", todos(() => ({}))]);
  out.push(["numbers", todos(() => 5)]);
  out.push(["nulls", todos(() => null)]);
  out.push(["wrong-lists", todos(() => ({ schema: "x", activa: true, ...Object.fromEntries(listas.map((l) => [l, 3])) }))]);
  out.push(["wrong-lines", todos(() => ({ activa: true, ...Object.fromEntries(listas.map((l) => [l, [{}]])) }))]);
  out.push(["one-line", todos(() => ({ activa: true, ar: true, ...Object.fromEntries(listas.map((l) => [l, [linea]])) }))]);
  for (const solo of [...FORMATOS.keys()]) out.push([`only-${solo}`, (f) => (f === solo ? { activa: true, ar: true, sitios: [linea], pvp: true, aparicionFoto: true, sueloMinimo: -5 } : undefined)]);
  return out;
}

function arranque(leer: Leer, conCarpeta: boolean) {
  const avisos: string[] = [], pedidos = new Set<string>(), escritos: unknown[] = [];
  const partes = conMundo(funciones, (f) => { pedidos.add(f); return leer(f); }, (l) => avisos.push(l), conCarpeta ? (f, d) => { escritos.push([f, d]); } : undefined, conCarpeta ? { idioma: "en" } : {});
  const rehechas = partes.filter((p, i) => p !== funciones[i]).map((p) => p.feature.id);
  const inicio: string[] = [];
  const inst = new Instance({ seed: 42, capacity: 8, k: 50, snapshotEvery: 2, features: partes, log: (l) => inicio.push(l) });
  const t = inst.join(0);
  for (let i = 0; i < 20; i++) { t.flush(); inst.tick(); t.flush(); }
  const estado: Record<string, unknown[]> = {};
  for (const [k, v] of inst.features.allState()) (estado[k.slice(0, k.indexOf(":"))] ??= []).push([k, v]);
  return {
    rebuilt: rehechas, asked: [...pedidos].sort(), warnings: avisos, start: inicio.filter((l) => !/\d+ ?ms\b/.test(l)).sort(), writes: huella(escritos),
    state: Object.fromEntries(Object.keys(estado).sort().map((k) => [k, huella(estado[k])])), fingerprint: inst.hash(),
  };
}

const PLANTILLAS = readdirSync(ruta("../plantillas"));

/** Template worlds are kept whole (warnings in the order they are said); the made-up ones as one hash of the sorted record. */
function ahora() {
  const out: Record<string, unknown> = {};
  for (const [nombre, leer] of mundos()) for (const conCarpeta of [false, true]) {
    let r: unknown;
    try { r = arranque(leer, conCarpeta); } catch (e) { r = { threw: (e as Error).message }; }
    const ordenado = r as { warnings?: string[] };
    out[`${nombre}${conCarpeta ? " +folder" : ""}`] = PLANTILLAS.includes(nombre) ? JSON.parse(JSON.stringify(r)) : huella({ ...ordenado, warnings: [...ordenado.warnings ?? []].sort() });
  }
  return out;
}

if (process.argv.includes("--record")) writeFileSync(REFERENCIA, `{\n${Object.entries(ahora()).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);

test("every world starts as it did: same pieces rebuilt, warnings, files asked, shared state and fingerprint", () => {
  const antes = JSON.parse(readFileSync(REFERENCIA, "utf8")) as Record<string, unknown>, hoy = ahora();
  assert.deepEqual(Object.keys(hoy), Object.keys(antes));
  for (const k of Object.keys(antes)) assert.deepEqual(hoy[k], antes[k], k);
});

/** A world as `conMundo` builds it, for one piece alone, remembering which files were asked. */
function mundoDe(leer: Leer, pedidos: Set<string>): WorldData {
  const comunes = new Map<string, unknown>(), read: Leer = (f) => { pedidos.add(f); return leer(f); };
  return { read, log: () => {}, io: { leer: read }, services: {}, shared: <T>(k: string, make: () => T): T => { if (!comunes.has(k)) comunes.set(k, make()); return comunes.get(k) as T; } };
}

test("each piece reads only the files it declares, and each of them is a registered one", () => {
  const declaran = funciones.filter((p) => p.world);
  assert.ok(declaran.length > 0);
  for (const [nombre, leer] of mundos()) for (const p of declaran) {
    const pedidos = new Set<string>();
    p.world!.load(mundoDe(leer, pedidos));
    for (const f of pedidos) assert.ok(p.world!.files.includes(f), `${p.feature.id} reads ${f} without declaring it (${nombre})`);
  }
  for (const p of declaran) for (const f of p.world!.files) assert.ok(FORMATOS.has(f), `${p.feature.id}: ${f} is not in features/formatos.ts`);
  assert.doesNotMatch(codigo("features/mundo.ts"), /feature\.id/);
});

test("what pieces share is made once per world, and a shared file is complained about once", () => {
  const vistos: unknown[] = [], log: string[] = [];
  const sonda: ServerPart = serverPart(funciones[0].feature, () => {}, { files: [], load: (w) => { vistos.push(ganchosDelMundo(w), interaccionesDelMundo(w)); return undefined; } });
  const leer: Leer = (f) => (f === "interacciones.json" ? { puertas: 3 } : f === "capsulas.json" ? { activa: true } : undefined);
  for (let i = 0; i < 2; i++) conMundo([sonda, ...funciones, sonda], leer, (l) => log.push(l));
  assert.equal(vistos[0], vistos[2]);
  assert.equal(vistos[1], vistos[3]);
  assert.equal(vistos[4], vistos[6]);
  assert.notEqual(vistos[0], vistos[4]);
  assert.equal(log.filter((l) => l.includes("interacciones.json no tiene")).length, 2, "one per world");
});
