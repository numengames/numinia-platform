// vr-recentrar: room-scale walking and the entry spot leave the headset's real head away from the point the world knows (the avatar's
// feet: the sim moves only with the stick). A jump pad, a trigger zone or a «within 2 m» all measure from that point, so a person who
// stands 0.7 m behind it «is not inside» the thing they look at. This module decides when the gap is big enough to be worth closing and
// by how much; vr.ts applies it as the same sideways correction the wall-push already uses (the sim, the server and the wire never see it).
// Pure numbers: no three.js, no WebXR, tested in node (test/vr-recentrar.test.ts).

/** A gap under this (metres, along the floor) is not worth a jump of the view: the avatar's capsule is wider than that. */
export const RECENTRAR_MIN_M = 0.3;

/** The horizontal gap between the head and the avatar's feet and the shift that puts the head over them (the correction to ADD to the rig's
 * sideways offset is `-dx`, `-dz`). Not numbers → no gap. */
export function desvioDeCabeza(cabezaX: number, cabezaZ: number, piesX: number, piesZ: number): { dx: number; dz: number; m: number } {
  const dx = cabezaX - piesX, dz = cabezaZ - piesZ;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return { dx: 0, dz: 0, m: 0 };
  return { dx, dz, m: Math.hypot(dx, dz) };
}

/** Is the gap worth closing now? (`forzado`: the person asked for it, so any gap above a hand's width counts.) */
export const merece = (m: number, forzado: boolean): boolean => m >= (forzado ? 0.1 : RECENTRAR_MIN_M);
