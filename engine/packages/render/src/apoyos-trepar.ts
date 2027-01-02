// MIS-044: where the hands and feet of a climbing body hold the face, and where its weight is. Pure numbers (no three.js);
// postura-apoyos.ts puts them on the bones. Driven by the distance travelled, not by time: same path, same holds at any frame rate.
//
// Face coordinates: `u` = metres along the face (positive = the climber's right), `h` = world height. A hold stays where it is
// while the body moves past it. Limbs move in diagonal pairs (left hand + right foot, then right hand + left foot), so two holds
// always carry the body, and between two moves all four do.

/** Order of the four limbs everywhere: left hand, right hand, left foot, right foot. */
export const EXTREMIDADES = 4;
/** Where each limb rests on the face (m: sideways from the body, over its feet) and how far up or down of it a hold stays usable. */
export type Medidas = { u: number[]; h: number[]; paso: number };
/** A held limb stays for 1 - VUELO_PARTE/2 of a cycle, `paso` above to `paso` below its rest place: this is the cycle (m travelled). */
export const cicloDe = (m: Medidas): number => (2 * m.paso) / (1 - VUELO_PARTE / 2);

/** The rest places for a body of these sizes (m): each limb's root (height over the feet, half width) and length, `fondo` = how far
 * in front of the shoulders and hips the face is. Hands above the shoulders, feet under the hips, never straight nor out of reach. */
export function medidasDe(c: { hombro: number; anchoHombro: number; brazo: number; cadera: number; anchoCadera: number; pierna: number; fondo: number }): Medidas {
  const libre = (largo: number) => Math.sqrt(Math.max((0.95 * largo) ** 2 - c.fondo ** 2 - 0.006, (0.4 * largo) ** 2)); // vertical reach left
  const rb = libre(c.brazo), rp = libre(c.pierna), paso = Math.min(PASO_M, 0.6 * rb, 0.3 * rp);
  const um = c.anchoHombro + 0.2 * c.brazo, up = c.anchoCadera + 0.15 * c.pierna;
  return { u: [-um, um, -up, up], h: [c.hombro + rb - paso, c.hombro + rb - paso, c.cadera - rp + paso, c.cadera - rp + paso], paso };
}
export const PASO_M = 0.24;
/** Share of each half cycle in which a pair is off the face; the rest is four holds. */
export const VUELO_PARTE = 0.7;
/** Weight shift (m) towards the foot that stays, and the sag (m) while a pair is off. */
export const CARGA_U_M = 0.07;
export const CARGA_H_M = 0.035;
const ASENTAR_S = 0.2;
const PAREJA = [0, 1, 1, 0] as const; // limb → pair: 0 = left hand + right foot, 1 = right hand + left foot

export type Apoyo = { u: number; h: number; /** 0…1: how far off the face (the arc of a reach) */ aire: number; u0: number; h0: number; u1: number; h1: number; suelto: boolean };
export type Apoyos = { listo: boolean; fase: number; u: number; y: number; limbs: Apoyo[]; cargaU: number; cargaH: number; /** The lip can be in reach before both hands land. */ borde: number; alturaBorde: number };

export const nuevosApoyos = (): Apoyos => ({ listo: false, fase: 0, u: 0, y: 0, cargaU: 0, cargaH: 0, borde: 0, alturaBorde: 0, limbs: Array.from({ length: EXTREMIDADES }, () => ({ u: 0, h: 0, aire: 0, u0: 0, h0: 0, u1: 0, h1: 0, suelto: false })) });

const acotar = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** One frame: the body is at (`u`, `y`). `k` = the body's size (hips height / CADERA_REF_M). `tope(u, h)` = the highest a hand can hold
 * at or under `h` (the face's top edge), `suelo` = the lowest a foot can go. */
export function seguirApoyos(a: Apoyos, u: number, y: number, dt: number, m: Medidas, tope: (u: number, h: number) => number, suelo: number): void {
  const nu = (i: number) => m.u[i], nh = (i: number) => m.h[i];
  const k = m.paso / PASO_M, alcance = 1.25 * m.paso; // a hold further than this slides (a turn back)
  const enCara = (i: number, pu: number, ph: number) => (i < 2 ? tope(pu, ph) : Math.max(suelo + 0.08 * k, ph));
  if (!a.listo) {
    a.listo = true; a.u = u; a.y = y; a.fase = 0; a.cargaU = a.cargaH = 0;
    a.limbs.forEach((l, i) => { l.u = u + nu(i); l.h = enCara(i, l.u, y + nh(i)); l.aire = 0; l.suelto = false; });
  }
  const du = u - a.u, dy = y - a.y, avance = Math.hypot(du, dy);
  a.u = u; a.y = y;
  const quieto = !(avance > 0.05 * Math.max(dt, 1e-3));
  const dirU = quieto ? 0 : du / avance, dirH = quieto ? 0 : dy / avance;
  const manoArriba = y + nh(0), borde = tope(u, manoArriba);
  a.borde = borde < manoArriba - 1e-3 ? 1 : 0;
  a.alturaBorde = borde;
  // When the lip is below the shoulders, the bent arms have less sideways
  // reach. Shorten both the step and its lead, not the planted hold.
  const ciclo = cicloDe(m) * (a.borde && Math.abs(dirU) >= 0.5 ? 0.7 : 1);
  // a body that stops with a pair in the air finishes the reach (and does not start another)
  const media = a.fase * 2 - Math.floor(a.fase * 2);
  if (!quieto) {
    // On the first catch and after a turn, the supporting pair has no lead in
    // the new direction. Finish the other pair's reach before these holds drag.
    const half = Math.floor(a.fase * 2), i = 2 + (half & 1), foot = a.limbs[i];
    const lag = (u + nu(i) - foot.u) * dirU + (y + nh(i) - foot.h) * dirH;
    const due = 1 - (alcance - lag) / m.paso;
    // A turn can change the projection instantly; at most double the cadence.
    a.fase += acotar((due - media) / 2, avance / ciclo, 2 * avance / ciclo);
  } else if (media > 0 && media < VUELO_PARTE) a.fase += Math.min(VUELO_PARTE - media, (dt / ASENTAR_S) * VUELO_PARTE) / 2;
  const mitad = Math.floor(a.fase * 2), t = a.fase * 2 - mitad, pareja = mitad & 1;
  const vuelo = VUELO_PARTE * ciclo / 2, adelanto = (ciclo - vuelo) / 2;
  a.limbs.forEach((l, i) => {
    const enFilo = a.borde && i < 2;
    // On the lip a sideways reach still changes holds. A pull-up plants both palms where they are.
    const fija = enFilo && Math.abs(dirU) < 0.5 && !l.suelto && l.h >= borde - 1e-4;
    const enAire = PAREJA[i] === pareja && t > 1e-6 && t < VUELO_PARTE - 1e-9 && !fija;
    if (enAire) {
      const s = t / VUELO_PARTE, falta = vuelo * (1 - s);
      const targetU = u + nu(i) + dirU * (falta + adelanto);
      const targetH = enFilo ? borde : y + nh(i) + dirH * (falta + adelanto);
      if (!l.suelto) {
        l.suelto = true; l.u0 = l.u; l.h0 = l.h; l.u1 = targetU; l.h1 = targetH;
      } else {
        // Steer only the airborne pair into a turn. A late change of direction
        // must not teleport the limb to the new projected landing point.
        const distance = Math.hypot(targetU - l.u1, targetH - l.h1);
        const r = quieto ? 1 - Math.exp(-dt / 0.06) : Math.min(1, 2 * avance / Math.max(distance, 1e-6));
        l.u1 += (targetU - l.u1) * r; l.h1 += (targetH - l.h1) * r;
      }
      const e = s * s * (3 - 2 * s);
      l.u = l.u0 + (l.u1 - l.u0) * e; l.h = enCara(i, l.u, l.h0 + (l.h1 - l.h0) * e); l.aire = Math.sin(Math.PI * s);
    } else {
      if (l.suelto) { l.suelto = false; if (!fija) l.u = l.u1; l.h = l.h1; }
      l.aire = 0;
      l.u = acotar(l.u, u + nu(i) - alcance, u + nu(i) + alcance);
      l.h = enCara(i, l.u, acotar(l.h, y + nh(i) - alcance, y + nh(i) + alcance));
    }
    if (enFilo && l.suelto) l.h1 = borde;
  });
  // weight: over the foot that stays while the other pair reaches
  // Zero slope at lift-off and contact, including the return to four holds.
  const s = t < VUELO_PARTE ? Math.sin(Math.PI * t / VUELO_PARTE) ** 2 : 0;
  a.cargaU = (pareja === 0 ? -1 : 1) * CARGA_U_M * k * s; // pair 0 lifts the right foot: the weight goes to the left one
  a.cargaH = -CARGA_H_M * k * s;
}
