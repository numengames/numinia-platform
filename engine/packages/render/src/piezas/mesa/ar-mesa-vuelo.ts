// AR6: where a thrown capsule lands. Local flight of the table game, separate from the Bag's own arc.
// The arc is a plain ballistic curve (release position and velocity, gravity); its first contact with a BOUNDED plane
// (a polygon the device reported) is the landing. The arc is solved against each plane exactly (a quadratic), not sampled,
// and the earliest crossing inside the polygon wins: a wall met before the floor is the answer, never the last gaze ray.
// No plane filtering by class: the caller decides what a «floor» or a «table» is. No data → null (never a made-up floor).
import * as THREE from "three/webgpu";
import { impactoSobre } from "../../ar-planos.ts";
import type { PlanoAR, V3 } from "../../ar-planos.ts";

/** m/s². */
export const GRAVEDAD = 9.81;
/** Longest flight considered (s). */
export const TIEMPO_MAX = 2;
/** A crossing this close to the release is the capsule leaving a surface, not hitting it (s). */
const EPS_T = 1e-6;

const finito = (p: THREE.Vector3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/** Position along the arc after `tiempo` seconds (clamped to 0..2). Does not modify its inputs. */
export function puntoVuelo(pos: THREE.Vector3, vel: THREE.Vector3, tiempo: number): THREE.Vector3 {
  const t = Math.min(Math.max(Number.isFinite(tiempo) ? tiempo : 0, 0), TIEMPO_MAX);
  return new THREE.Vector3(pos.x + vel.x * t, pos.y + vel.y * t - 0.5 * GRAVEDAD * t * t, pos.z + vel.z * t);
}

/** Times in (EPS_T, TIEMPO_MAX] where the arc crosses the plane's infinite surface, ascending. */
function cruces(pos: THREE.Vector3, vel: THREE.Vector3, pl: PlanoAR): number[] {
  const n = pl.normal, o = pl.origen;
  const a = -0.5 * GRAVEDAD * n[1];
  const b = n[0] * vel.x + n[1] * vel.y + n[2] * vel.z;
  const c = n[0] * (pos.x - o[0]) + n[1] * (pos.y - o[1]) + n[2] * (pos.z - o[2]);
  let raices: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) raices = [-c / b];
  } else {
    const d = b * b - 4 * a * c;
    if (d >= 0) { const s = Math.sqrt(d); raices = [(-b - s) / (2 * a), (-b + s) / (2 * a)]; }
  }
  return raices.filter((t) => Number.isFinite(t) && t > EPS_T && t <= TIEMPO_MAX).sort((x, y) => x - y);
}

/** First contact of the arc with any bounded plane, or null (no planes, none reached within 2 s, bad numbers). One result per call. */
export function impactoMesa(pos: THREE.Vector3, vel: THREE.Vector3, planos: readonly PlanoAR[]): { punto: THREE.Vector3; plano: PlanoAR; tiempo: number } | null {
  if (!finito(pos) || !finito(vel)) return null;
  let mejor: { punto: THREE.Vector3; plano: PlanoAR; tiempo: number } | null = null;
  for (const pl of planos) {
    if (!pl.poligono.length) continue; // a manual mark has no extent
    for (const t of cruces(pos, vel, pl)) {
      if (mejor && t >= mejor.tiempo) break;
      const q = puntoVuelo(pos, vel, t);
      if (impactoSobre([q.x, q.y, q.z], [pl], 1e-3).tipo === "plano") { mejor = { punto: q, plano: pl, tiempo: t }; break; }
    }
  }
  return mejor;
}

/** Does a disc of `radio` metres, lying in the plane and centred on `punto`, fit wholly inside its polygon (edges and concave corners included)? */
export function cabeDisco(punto: THREE.Vector3, plano: PlanoAR, radio: number): boolean {
  return Number.isFinite(radio) && radio >= 0 && radioLibre(punto, plano) >= radio - 1e-9;
}

/** Clearance to the closest polygon edge, including concave corners. -1 outside. */
export function radioLibre(punto: THREE.Vector3, plano: PlanoAR, tolerancia = 1e-3): number {
  if (!finito(punto) || plano.poligono.length < 3) return -1;
  const o = plano.origen, n = plano.normal, ex = plano.ejes.x, ez = plano.ejes.z;
  const d: V3 = [punto.x - o[0], punto.y - o[1], punto.z - o[2]];
  if (Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) > tolerancia) return -1;
  const px = d[0] * ex[0] + d[1] * ex[1] + d[2] * ex[2], pz = d[0] * ez[0] + d[1] * ez[1] + d[2] * ez[2];
  const pts = plano.poligono.map((w): [number, number] => {
    const e: V3 = [w[0] - o[0], w[1] - o[1], w[2] - o[2]];
    return [e[0] * ex[0] + e[1] * ex[1] + e[2] * ex[2], e[0] * ez[0] + e[1] * ez[1] + e[2] * ez[2]];
  });
  let dentro = false, minimo = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) dentro = !dentro;
    const sx = xj - xi, sz = zj - zi, l2 = sx * sx + sz * sz;
    const u = l2 > 0 ? Math.min(1, Math.max(0, ((px - xi) * sx + (pz - zi) * sz) / l2)) : 0;
    minimo = Math.min(minimo, Math.hypot(px - (xi + u * sx), pz - (zi + u * sz)));
  }
  return dentro ? minimo : -1;
}
