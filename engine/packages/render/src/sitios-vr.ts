// sitios-vr — a headset panel's spot measured from the BODY (the rig: where your floor is and which way it faces), as pure numbers
// (no three.js; tested in node: test/sitios-vr.test.ts). C7 of the floating screens. The same shape as `SitioVR` in
// packages/feature/src/sitios.ts (render may not import that package, so the shape and its limits are repeated here and a test checks
// that what this file makes reads through `leerInterfaz`).
//
//   dist   how far in front of the body (m, horizontal)
//   alto   how high over the floor (m)
//   giro   how far round the body from straight ahead (radians, + = to the left, − = to the right, ±π = behind)
//
// A spot measured from the body means the same wherever the player stands in the room, and what the player did last session still
// makes sense today; measured from the head it would follow every nod.
export type SitioCuerpo = { dist: number; alto: number; giro: number };
export type Punto = { x: number; y: number; z: number };
/** The ids of the headset panels that have a spot (an `ID_SITIO` of sitios.ts, in `vr` of a layer). */
export const IDS_SITIO_VR = ["menu", "dialogo", "tarjeta", "ficha", "condiciones"] as const;
export type IdSitioVR = (typeof IDS_SITIO_VR)[number];
/** The limits of a layer's `vr` entries (the same as VR_DIST / VR_ALTO / VR_GIRO of sitios.ts). */
export const SITIO_DIST = [0.4, 3] as const, SITIO_ALTO = [0.3, 2.6] as const;

const redondea = (v: number, d = 1000): number => Math.round(v * d) / d;
const acota = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The point of a spot in the rig's own coordinates (x to the right, y up, z BACK: straight ahead is −z). */
export function puntoDeSitio(s: SitioCuerpo): Punto {
  return { x: -s.dist * Math.sin(s.giro), y: s.alto, z: -s.dist * Math.cos(s.giro) };
}

/** (The turn is kept inside ±3.141, not ±π: rounded to the milliradian, ±π would fall just outside what a layer reads.)
 *  The spot of a point given in the rig's own coordinates, inside the limits of a layer (so it always reads back) and rounded to the
 *  millimetre / milliradian (a spot is saved text, not a measurement). A point right over the body is put at the nearest distance allowed, straight ahead. */
export function sitioDePunto(p: Punto): SitioCuerpo {
  const h = Math.hypot(p.x, p.z);
  const giro = h < 1e-6 ? 0 : Math.atan2(-p.x, -p.z); // atan2 gives −π..π; + = to the left
  return { dist: redondea(acota(h, SITIO_DIST[0], SITIO_DIST[1])), alto: redondea(acota(p.y, SITIO_ALTO[0], SITIO_ALTO[1])), giro: redondea(acota(giro, -3.141, 3.141)) };
}

/** Do two spots say the same place (to a centimetre and a degree)? */
export function mismoSitio(a: SitioCuerpo, b: SitioCuerpo): boolean {
  return Math.abs(a.dist - b.dist) < 0.01 && Math.abs(a.alto - b.alto) < 0.01 && Math.abs(Math.atan2(Math.sin(a.giro - b.giro), Math.cos(a.giro - b.giro))) < 0.0175;
}
