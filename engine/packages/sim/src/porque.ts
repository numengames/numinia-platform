// «Why am I not moving?» (A08-M5): a read-only question about one body and one heading. It writes nothing in the state (the step and the
// fingerprint never see it). Apart from index.ts so the page's bundle does not carry it.
import { fxToFloat } from "../../core/src/index.ts";
import { blockedBoxes, blockedMesh, altoDe, MODO_QUIETO, MODO_SENTADO, STICK_MAX } from "./index.ts";
import type { SimState } from "./index.ts";

export type Motivo = "muro" | "cuesta" | "congelado" | "sentado" | "nada";
/** `desliza`: the way straight ahead is shut but one axis is free, so the body still slides along it. `grados`: how steep the slope is. */
export type PorQue = { motivo: Motivo; desliza: boolean; grados?: number };

/** A blocking triangle flatter than this (cos 80°, Q16.16) is a slope too steep to climb; anything more upright is a wall. */
const PARED_COS = 11380;

/** `mx`, `mz`: the heading as a stick (-127..127). `modo`: the body's MODO_* (a client passes what the server said). */
export function porQueNoAvanza(s: SimState, e: number, mx: number, mz: number, modo: number = s.mo.cols.modo[e]): PorQue {
  if (modo === MODO_QUIETO) return { motivo: "congelado", desliza: false };
  if (modo === MODO_SENTADO) return { motivo: "sentado", desliza: false };
  const len = Math.hypot(mx, mz);
  if (!(len > 0)) return { motivo: "nada", desliza: false };
  const x = s.tf.cols.x[e], y = s.tf.cols.y[e], z = s.tf.cols.z[e];
  const paso = (s.paso * Math.min(len, STICK_MAX)) / len; // one walking tick along the heading
  const px = x + Math.trunc(mx * paso / STICK_MAX), pz = z + Math.trunc(mz * paso / STICK_MAX);
  const alto = altoDe(s, e), caja = blockedBoxes(s, px, y, pz, alto), tapan: number[] = [];
  blockedMesh(s, px, y, pz, tapan, alto);
  if (!caja && !tapan.length) return { motivo: "nada", desliza: false };
  const libre = (ax: number, az: number) => (ax !== x || az !== z) && !blockedBoxes(s, ax, y, az, alto) && !blockedMesh(s, ax, y, az, undefined, alto);
  const desliza = libre(px, z) || libre(x, pz);
  if (caja || tapan.some((ny) => ny <= PARED_COS)) return { motivo: "muro", desliza };
  const grados = Math.round((Math.acos(Math.min(1, fxToFloat(Math.min(...tapan)))) * 180) / Math.PI);
  return { motivo: "cuesta", desliza, grados };
}
