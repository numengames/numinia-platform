// bots-mapa (MUL1): reads a world folder and turns it into the map `dispersion.ts` spreads figures over, so the headless bots
// (`node packages/server/src/bots.ts --mundo <folder>`) each go and live in their own part of the world instead of bunching
// round the entry point. Read-only: it opens `entorno/entorno.json`, `entorno/lucha.json`, `datos/objetos.jsonl` and the .glb
// files the objects name; it never writes, never starts a server and never needs a key.
//   limites  the box that holds every object's drawn extent and the entry point, plus MARGEN_M on each side
//   solidos  things you cannot walk through: `solido` objects whose collision is a box and that stand taller than a step
//            (an object collided by its triangles — stairs, ramps — can be walked over, so its footprint stays open)
//   evitar   the entry point (`aparicion`) with a ring round it
//   zonas    one per object that covers at least ZONA_MIN_M2, and one round the training dummies (a few metres of margin each)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HOGAR_RADIO_M } from "../../instance/src/index.ts";
import { repartir } from "../../instance/src/dispersion.ts";
import type { Caja, Mapa, Punto, Reparto } from "../../instance/src/dispersion.ts";

export const MARGEN_M = 8;
export const ZONA_MIN_M2 = 6;
export const ZONA_MARGEN_M = 8;
/** An object lower than this (m) is a step, not a wall. */
export const ALTO_PASO_M = 0.5;
/** Clear ring (m) kept round the entry point on top of its own radius. */
export const ANILLO_ENTRADA_M = 3;

type Objeto = { modelo?: string; x: number; z: number; ry?: number; sx?: number; sz?: number; solido?: boolean; colision?: string; oculto?: boolean; bx0?: number; bz0?: number; bx1?: number; bz1?: number; by1?: number; nombre?: string };

const leerJson = (ruta: string): unknown => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };

/** The things of a world, as the last line of its log for each key leaves them (`s` sets, `k` sets a side key; null deletes). */
export function leerObjetos(carpeta: string): Objeto[] {
  const f = join(carpeta, "datos/objetos.jsonl");
  if (!existsSync(f)) return [];
  const vivos = new Map<string, Objeto>();
  for (const linea of readFileSync(f, "utf8").split("\n")) {
    if (!linea.trim()) continue;
    let r: { op?: string; key?: string; value?: unknown };
    try { r = JSON.parse(linea); } catch { continue; }
    if (r.op !== "s" || typeof r.key !== "string") continue;
    if (r.value === null || r.value === undefined) vivos.delete(r.key); else vivos.set(r.key, r.value as Objeto);
  }
  return [...vivos.values()].filter((o) => Number.isFinite(o.x) && Number.isFinite(o.z));
}

/** The drawn extent of a .glb on the ground plane, from the min/max its POSITION accessors declare (no mesh is decoded). */
export function extensionGlb(ruta: string): Caja | null {
  let b: Buffer;
  try { b = readFileSync(ruta); } catch { return null; }
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67) return null;
  const n = b.readUInt32LE(12);
  let g: { accessors?: { min?: number[]; max?: number[] }[]; meshes?: { primitives?: { attributes?: { POSITION?: number } }[] }[] };
  try { g = JSON.parse(b.subarray(20, 20 + n).toString("utf8")); } catch { return null; }
  let c: Caja | null = null;
  for (const m of g.meshes ?? []) for (const p of m.primitives ?? []) {
    const a = g.accessors?.[p.attributes?.POSITION ?? -1];
    if (!a?.min || !a?.max) continue;
    c = c ? { x0: Math.min(c.x0, a.min[0]), z0: Math.min(c.z0, a.min[2]), x1: Math.max(c.x1, a.max[0]), z1: Math.max(c.z1, a.max[2]) } : { x0: a.min[0], z0: a.min[2], x1: a.max[0], z1: a.max[2] };
  }
  return c;
}

/** A local box, scaled, turned about the vertical axis by `ry` degrees and moved to (x, z): the box that holds the result. */
export function aMundo(c: Caja, o: { x: number; z: number; ry?: number; sx?: number; sz?: number }): Caja {
  const sx = o.sx ?? 1, sz = o.sz ?? 1, a = ((o.ry ?? 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  let r: Caja | null = null;
  for (const [px, pz] of [[c.x0 * sx, c.z0 * sz], [c.x1 * sx, c.z0 * sz], [c.x1 * sx, c.z1 * sz], [c.x0 * sx, c.z1 * sz]]) {
    const x = o.x + px * co + pz * si, z = o.z - px * si + pz * co;
    r = r ? { x0: Math.min(r.x0, x), z0: Math.min(r.z0, z), x1: Math.max(r.x1, x), z1: Math.max(r.z1, z) } : { x0: x, z0: z, x1: x, z1: z };
  }
  return r!;
}

const unir = (a: Caja | null, b: Caja): Caja => a ? { x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) } : { ...b };
const crecer = (c: Caja, m: number): Caja => ({ x0: c.x0 - m, z0: c.z0 - m, x1: c.x1 + m, z1: c.z1 + m });

/** The map of a world folder (a template folder works the same: `plantillas/qa-range`). Null when the folder holds no world. */
export function leerMapaMundo(carpeta: string): Mapa | null {
  const entorno = leerJson(join(carpeta, "entorno/entorno.json")) as { aparicion?: { x?: number; z?: number; radio?: number } } | null;
  const lucha = leerJson(join(carpeta, "entorno/lucha.json")) as { criaturas?: { x?: number; z?: number }[] } | null;
  const objetos = leerObjetos(carpeta);
  const apar = { x: entorno?.aparicion?.x ?? 0, z: entorno?.aparicion?.z ?? 0, radio: entorno?.aparicion?.radio ?? 1 };
  let limites: Caja | null = { x0: apar.x, z0: apar.z, x1: apar.x, z1: apar.z };
  const solidos: Caja[] = [], zonas: Caja[] = [];
  for (const o of objetos) {
    if (o.oculto || !o.modelo) continue;
    const modelo = extensionGlb(join(carpeta, "datos/activos", `${o.modelo}.glb`));
    if (!modelo) continue;
    const huella = aMundo(modelo, o);
    limites = unir(limites, huella);
    if ((huella.x1 - huella.x0) * (huella.z1 - huella.z0) >= ZONA_MIN_M2) zonas.push(crecer(huella, ZONA_MARGEN_M));
    if (o.solido && o.colision !== "malla" && o.colision !== "ninguna" && (o.by1 ?? 0) > ALTO_PASO_M) {
      // a thing's bx0…bz1 is already its box in the world (the server works it out from its own box, `c:<id>`, and its place)
      solidos.push({ x0: o.bx0 ?? 0, z0: o.bz0 ?? 0, x1: o.bx1 ?? 0, z1: o.bz1 ?? 0 });
    }
  }
  const criaturas = (lucha?.criaturas ?? []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.z));
  if (criaturas.length) {
    let patio: Caja | null = null;
    for (const c of criaturas) { const p = { x0: c.x! - 0.7, z0: c.z! - 0.7, x1: c.x! + 0.7, z1: c.z! + 0.7 }; solidos.push(p); patio = unir(patio, p); limites = unir(limites, p); }
    zonas.push(crecer(patio!, ZONA_MARGEN_M));
  }
  if (!objetos.length && !criaturas.length) return null;
  return { limites: crecer(limites, MARGEN_M), solidos, evitar: [{ x: apar.x, z: apar.z, r: apar.radio + ANILLO_ENTRADA_M }], zonas };
}

/** Home points for `total` bots over the world at `carpeta`; the same folder, total and seed always give the same list. */
export function hogaresDeMundo(carpeta: string, total: number, semilla = 1): (Reparto & { mapa: Mapa }) | null {
  const mapa = leerMapaMundo(carpeta);
  if (!mapa) return null;
  return { ...repartir(mapa, total, { semilla, zonaAdentro: HOGAR_RADIO_M }), mapa };
}
export type { Punto };
