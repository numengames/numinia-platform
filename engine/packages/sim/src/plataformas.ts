// plataformas: which of the platform steps proposed for one tick may happen together (server preflight; pages only follow the published boxes).
import { fx } from "../../core/src/index.ts";
import { BODY_RADIUS } from "./constantes.ts";
import { columnas } from "./estado.ts";
import type { SimState } from "./estado.ts";
import { altoDe } from "./postura.ts";
import { obstructed, rider } from "./solidos.ts";

/** One proposed step: the platform's key in the shared state and the world box it would publish (bx0…bz1, metres). */
export type PasoPlataforma = readonly [clave: string, caja: Record<string, unknown>];
type Caja = ArrayLike<number>; // [x0, y0, z0, x1, y1, z1], Q16.16
type Paso = { orden: number; offset: number; antes: Caja; caja: Caja; d: readonly [number, number, number] };
type Cuerpo = { x: number; y: number; z: number; alto: number; /** the steps that could carry it, in key order */ apoyos: Paso[] };
const QUIETA = [0, 0, 0] as const;

const seTocan = (p: Caja, q: Caja): boolean =>
  p[0] < q[3] && p[3] > q[0] && p[1] < q[4] && p[4] > q[1] && p[2] < q[5] && p[5] > q[2];
const invade = (c: Caja, x: number, y: number, z: number, alto: number): boolean =>
  x + BODY_RADIUS > c[0] && x - BODY_RADIUS < c[3] && z + BODY_RADIUS > c[2] && z - BODY_RADIUS < c[5] && y < c[4] && y + alto > c[1];

/** Do two boxes that move in a straight line during the same tick meet at any instant of it? Touching faces do not count. The entry and exit
 * times are kept as fractions and compared by cross product: integers under 2^53, no division. */
function seCruzan(p: Caja, dp: readonly number[], q: Caja, dq: readonly number[]): boolean {
  let en = 0, ed = 1, sn = 1, sd = 1; // in = en/ed, out = sn/sd
  for (let k = 0; k < 3; k++) {
    const v = dp[k] - dq[k], d = Math.abs(v);
    if (v === 0) { if (p[k] >= q[k + 3] || p[k + 3] <= q[k]) return false; continue; }
    const entra = v > 0 ? q[k] - p[k + 3] : p[k] - q[k + 3], sale = v > 0 ? q[k + 3] - p[k] : p[k + 3] - q[k];
    if (entra * ed > en * d) { en = entra; ed = d; }
    if (sale * sd < sn * d) { sn = sale; sd = d; }
  }
  return en * sd < sn * ed;
}
/** Two platforms that already overlap (a world built that way) do not hold each other: they would never come apart. */
const chocan = (a: Paso, b: { antes: Caja; caja: Caja; d: readonly number[] }): boolean =>
  !seTocan(a.antes, b.antes) && (seTocan(a.caja, b.caja) || seCruzan(a.antes, a.d, b.antes, b.d));

/** The step that has to wait for the others in `activos` to be possible, or null. Between two that move, the later one proposed waits. */
function sobra(s: SimState, activos: readonly Paso[], cuerpos: readonly Cuerpo[], todas: readonly number[]): Paso | null {
  const paradas = todas.filter((o) => !activos.some((p) => p.offset === o)).map((o) => s.solids.subarray(o, o + 6));
  for (const [i, p] of activos.entries()) {
    if (paradas.some((c) => chocan(p, { antes: c, caja: c, d: QUIETA }))) return p;
    for (let j = i + 1; j < activos.length; j++) if (chocan(p, activos[j])) return activos[j];
  }
  for (const c of cuerpos) {
    const lleva = c.apoyos.find((p) => activos.includes(p)); // the same one `actualizarSolidos` picks, on both sides
    const x = c.x + (lleva?.d[0] ?? 0), y = c.y + (lleva?.d[1] ?? 0), z = c.z + (lleva?.d[2] ?? 0);
    if (lleva && (obstructed(s, x, y, z, c.alto, todas) || paradas.some((q) => invade(q, x, y, z, c.alto)))) return lleva;
    for (const p of activos) if (p !== lleva && invade(p.caja, x, y, z, c.alto)) return lleva && lleva.orden > p.orden ? lleva : p;
  }
  return null;
}

/** Server preflight of every platform that wants to move this tick, judged together: starts from «all of them move» and holds, one at a time, a step
 * that would put a platform through another platform or a body, or a passenger into something. The answer (one boolean per step, same order)
 * depends only on the state and on the order of the list. Changes nothing. A key that is not a platform of the simulation is refused. */
export function admitePlataformas(s: SimState, pasos: readonly PasoPlataforma[]): boolean[] {
  const todas = (s.plataformas ?? []).map((p) => p.offset);
  let activos: Paso[] = [];
  for (const [orden, [clave, v]] of pasos.entries()) {
    const offset = s.plataformas?.find((p) => p.clave === clave)?.offset;
    if (offset === undefined) continue;
    const antes = s.solids.subarray(offset, offset + 6), caja = [v.bx0, v.by0, v.bz0, v.bx1, v.by1, v.bz1].map((n) => fx(Number(n)));
    activos.push({ orden, offset, antes, caja, d: [caja[0] - antes[0], caja[4] - antes[4], caja[2] - antes[2]] });
  }
  if (activos.length) {
    const porClave = [...activos].sort((a, b) => a.offset - b.offset), cuerpos: Cuerpo[] = [];
    const { X, Y, Z } = columnas(s);
    for (let e = 0; e < X.length; e++) {
      if (!s.world.alive[e] || !s.tf.has[e] || !s.mo.has[e]) continue;
      const apoyos = porClave.filter((p) => (p.d[0] || p.d[1] || p.d[2]) && rider(s, e, s.solids, p.offset));
      // Nobody carries it, whatever the others do: what would enter it waits, and it needs no second look.
      if (!apoyos.length) activos = activos.filter((p) => !invade(p.caja, X[e], Y[e], Z[e], altoDe(s, e)));
      else cuerpos.push({ x: X[e], y: Y[e], z: Z[e], alto: altoDe(s, e), apoyos });
    }
    const candidatos = activos;
    for (let p = sobra(s, activos, cuerpos, todas); p; p = sobra(s, activos, cuerpos, todas)) { const fuera = p; activos = activos.filter((q) => q !== fuera); }
    // Somebody may have waited for a step that was held later: let back in, in order, whoever fits, so that one in the way can always leave.
    for (let i = 0; i < candidatos.length; i++) {
      if (activos.includes(candidatos[i])) continue;
      const prueba = candidatos.filter((q, j) => j === i || activos.includes(q));
      if (!sobra(s, prueba, cuerpos, todas)) { activos = prueba; i = -1; }
    }
  }
  return pasos.map((_, i) => activos.some((p) => p.orden === i));
}
