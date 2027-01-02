import { fxMul } from "../../core/src/index.ts";
import { decodeLawZones, lawOffset } from "../../core/src/law-zones.ts";
import { CLAVE_ENTORNO } from "./suelo.ts";
import { GRAVITY } from "./constantes.ts";
import type { SimState } from "./estado.ts";

export function setLeyes(s: SimState, estado: Iterable<[string, Record<string,unknown>]>) {
  let texto = "";
  for (const [k,v] of estado) if (k === CLAVE_ENTORNO) { texto = String(v.fisica ?? ""); break; }
  if (s.leyesTexto === texto) return;
  s.leyesTexto = texto;
  s.leyes = decodeLawZones(texto);
}
export function gravedad(s: SimState, x: number, z: number) {
  return s.leyes ? s.leyes[lawOffset(s.leyes, x, z, 0) + 4] : GRAVITY;
}
export function ritmo(s: SimState, x: number, z: number, v: number) {
  return s.leyes ? fxMul(v, s.leyes[lawOffset(s.leyes, x, z, 1) + 5]) : v;
}
