// importar-reglas: the collision rules of a world import (the origin world's things → `colision` of `objetos`).
// A world's folder may carry `importar.reglas.json`; the importer reads it, matches each thing's NAME against the globs and
// writes `colision: ninguna|caja|malla` (+ the world box for `caja`, `malla` reads the .glb itself). Pure: no files but the
// .glb bytes handed in. Card: docs/extender/importar-mundo.md.
import { transformarPuntos } from "../../feature/src/index.ts";
import { trozosDeGlb } from "../../sim/src/colision-glb.ts";

export type Colision = "ninguna" | "caja" | "malla";
export const REGLAS_FICHERO = "importar.reglas.json";
const COLISIONES: readonly Colision[] = ["ninguna", "caja", "malla"];

/** `defecto`: what a name with no rule gets (`ninguna` when absent, as before rules existed). `oculto`: names that are
 * imported hidden (a thing a cable shows later, e.g. a walkway). Each list holds globs (`*` = any run of characters,
 * case-insensitive) matched against the whole name. Precedence when several match: ninguna, then malla, then caja. */
export type Reglas = { defecto: Colision; ninguna: string[]; caja: string[]; malla: string[]; oculto: string[] };
export const SIN_REGLAS: Reglas = { defecto: "ninguna", ninguna: [], caja: [], malla: [], oculto: [] };

const arreglo = (v: unknown): string[] | null => (v === undefined ? [] : Array.isArray(v) && v.every((s) => typeof s === "string" && s.length > 0) ? (v as string[]) : null);

/** Reads the rules JSON; wrong shapes come back as issues that say how to fix them (never throws). */
export function leerReglas(json: unknown): { ok: true; value: Reglas } | { ok: false; issues: string[] } {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return { ok: false, issues: [`${REGLAS_FICHERO}: debe ser un objeto { "malla": [...], "caja": [...], "ninguna": [...] } con patrones de nombre (p. ej. "Pared*")`] };
  const o = json as Record<string, unknown>, issues: string[] = [], v: Reglas = { ...SIN_REGLAS };
  for (const k of ["ninguna", "caja", "malla", "oculto"] as const) {
    const a = arreglo(o[k]);
    if (a === null) issues.push(`${REGLAS_FICHERO}: "${k}" debe ser una lista de textos no vacíos (patrones de nombre; * = cualquier cosa)`);
    else v[k] = a;
  }
  if (o.defecto !== undefined) {
    if (COLISIONES.includes(o.defecto as Colision)) v.defecto = o.defecto as Colision;
    else issues.push(`${REGLAS_FICHERO}: "defecto" debe ser ninguna, caja o malla`);
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: v };
}

/** `*` glob, case-insensitive, whole-name. */
export function coincide(patron: string, nombre: string): boolean {
  const re = new RegExp(`^${patron.split("*").map((t) => t.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "i");
  return re.test(nombre);
}
const algun = (ps: string[], nombre: string) => ps.some((p) => coincide(p, nombre));

/** The collision a thing named `nombre` gets, and the pattern that said so (null = the default). */
export function colisionPorNombre(r: Reglas, nombre: string): { colision: Colision; regla: string | null } {
  for (const c of ["ninguna", "malla", "caja"] as const) { const p = r[c].find((x) => coincide(x, nombre)); if (p !== undefined) return { colision: c, regla: p }; }
  return { colision: r.defecto, regla: null };
}
export const esOculto = (r: Reglas, nombre: string): boolean => algun(r.oculto, nombre);

type Nodo = { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] };
type Mat = number[]; // 4×4 column-major
const I4: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a: Mat, b: Mat): Mat => { const r = new Array<number>(16).fill(0); for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) r[c * 4 + f] += a[k * 4 + f] * b[c * 4 + k]; return r; };
function matrizDe(n: Nodo): Mat {
  if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix;
  const [x, y, z, w] = Array.isArray(n.rotation) && n.rotation.length === 4 ? n.rotation : [0, 0, 0, 1];
  const [sx, sy, sz] = Array.isArray(n.scale) && n.scale.length === 3 ? n.scale : [1, 1, 1];
  const [tx, ty, tz] = Array.isArray(n.translation) && n.translation.length === 3 ? n.translation : [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

/** The box of a .glb in its OWN axes (x0 y0 z0 x1 y1 z1, metres), from the POSITION accessors' min/max through the node
 * transforms; null when the file cannot give one (not a .glb, no float positions, no min/max). No triangles are read. */
export function cajaDeGlb(bytes: Uint8Array): [number, number, number, number, number, number] | null {
  const t = trozosDeGlb(bytes);
  if (!t.ok) return null;
  const j = t.value.json as unknown as { nodes?: Nodo[]; meshes?: { primitives?: { attributes?: { POSITION?: number } }[] }[]; accessors?: { min?: number[]; max?: number[]; componentType?: number }[]; scenes?: { nodes?: number[] }[]; scene?: number };
  const nodos = j.nodes ?? [], malla = j.meshes ?? [], acc = j.accessors ?? [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let hay = false, mal = false;
  const visto = new Set<number>();
  const visitar = (i: number, padre: Mat) => {
    if (visto.has(i) || !nodos[i]) return;
    visto.add(i);
    const m = mul(padre, matrizDe(nodos[i]));
    const mesh = nodos[i].mesh !== undefined ? malla[nodos[i].mesh!] : undefined;
    for (const p of mesh?.primitives ?? []) {
      const a = p.attributes?.POSITION !== undefined ? acc[p.attributes.POSITION] : undefined;
      if (!a || a.componentType !== 5126 || a.min?.length !== 3 || a.max?.length !== 3) { mal = true; continue; }
      for (let c = 0; c < 8; c++) {
        const q = [c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]];
        for (let k = 0; k < 3; k++) { const v = m[k] * q[0] + m[4 + k] * q[1] + m[8 + k] * q[2] + m[12 + k]; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); }
      }
      hay = true;
    }
    for (const h of nodos[i].children ?? []) visitar(h, m);
  };
  const raices = j.scenes?.[j.scene ?? 0]?.nodes ?? nodos.map((_, i) => i).filter((i) => !nodos.some((n) => n.children?.includes(i)));
  for (const r of raices) visitar(r, I4);
  if (!hay || mal || !min.concat(max).every(Number.isFinite)) return null;
  return [min[0], min[1], min[2], max[0], max[1], max[2]];
}

/** The world box of a placed thing (same maths as the objetos feature's `cajaEnMundo`, rounded to centimetres). */
export function cajaEnMundoDe(o: { x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number }, c: [number, number, number, number, number, number]): { bx0: number; by0: number; bz0: number; bx1: number; by1: number; bz1: number } {
  const e = new Float64Array(24);
  for (let i = 0; i < 8; i++) { e[i * 3] = i & 1 ? c[3] : c[0]; e[i * 3 + 1] = i & 2 ? c[4] : c[1]; e[i * 3 + 2] = i & 4 ? c[5] : c[2]; }
  const p = transformarPuntos(e, o), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[i * 3 + k]); mx[k] = Math.max(mx[k], p[i * 3 + k]); }
  const r = (v: number) => Number(Math.round(Math.max(-2000, Math.min(2000, v)) * 100) / 100);
  return { bx0: r(mn[0]), by0: r(mn[1]), bz0: r(mn[2]), bx1: r(mx[0]), by1: r(mx[1]), bz1: r(mx[2]) };
}
