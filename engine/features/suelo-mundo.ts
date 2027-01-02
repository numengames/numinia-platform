// suelo-mundo: the one reading of the ground height from the shared states, for every piece that stands something on it.
import type { Msg } from "../packages/feature/src/index.ts";
import { alturaEn } from "../packages/relieve/src/relieve.ts";
import { alturaBase, SEMILLA_BASE_DEFECTO } from "../packages/relieve/src/espacio-base.ts";

/** B4: the ground the shared states ask for, as the sim reads it (`terrenoDelEstado`, sim/terreno-malla.ts): the espacio base first (B1: it is the
 * ground of everything, the nature is paint over it), else the nature's own relief, else flat 0. `clave` changes exactly when the sim's terrain key does. */
export type Suelo = { clave: string; altura: (x: number, z: number) => number };
const entero = (v: unknown, min: number, max: number, def: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : def);
export function sueloDe(base: Msg | undefined, nat: Msg | undefined): Suelo {
  if (base && base.activa !== false) {
    const s = entero(base.semilla, 0, 2147483647, SEMILLA_BASE_DEFECTO);
    return { clave: `b${s}`, altura: (x, z) => alturaBase(s, x, z) };
  }
  if (nat && nat.activa !== false && nat.soloFauna !== true) { // fauna only: no relief, things sit on the world's own floor
    const s = entero(nat.semilla, 0, 2147483647, 1234), tamano = entero(nat.tamano, 100, 400, 200), plaza = entero(nat.plaza, 4, 40, 12), estanque = nat.estanque !== false;
    return { clave: `n${s}|${tamano}|${plaza}|${estanque ? 1 : 0}`, altura: (x, z) => alturaEn(s, x, z, { tamano, plaza, sinEstanque: !estanque }) };
  }
  return { clave: "plano", altura: () => 0 };
}
/** The ground a saved `clave` stood for (the inverse of `sueloDe`'s keys), so a change of ground can read how high a thing stood over the ground
 * it was ON, not over whatever the store remembers. null = a key this code does not know (then the stored height is all there is). */
export function sueloDeClave(clave: string): Suelo | null {
  if (clave === "plano") return { clave, altura: () => 0 };
  const b = /^b(\d+)$/.exec(clave);
  if (b) { const s = Number(b[1]); return { clave, altura: (x, z) => alturaBase(s, x, z) }; }
  const n = /^n(\d+)\|(\d+)\|(\d+)\|([01])$/.exec(clave);
  if (n) { const s = Number(n[1]), tamano = Number(n[2]), plaza = Number(n[3]), sinEstanque = n[4] === "0"; return { clave, altura: (x, z) => alturaEn(s, x, z, { tamano, plaza, sinEstanque }) }; }
  return null;
}
