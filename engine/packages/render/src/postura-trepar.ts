// postura-trepar — the reach pose of a body on a climbable face when the climbing clip is not there (yet): arms up, one higher than the other and swapping,
// the knee of the opposite leg raised, the head up to look at the top. A procedural pose on the bones (no clip, no asset), blended in and out by the weight of
// avatares-trepar.ts. The numbers here are pure; avatares-vrm.ts `posturaTrepar` puts them on the bones.

/** Where each part goes (rad), in the bone's own frame of a VRM 1.0 rig (+z forward). `brazo` = how far above horizontal the arm points (π/2 = straight up). */
export const POSTURA_TREPAR = { brazoBajo: 0.8, brazoAlto: 1.55, musloBajo: 0.05, musloAlto: 0.95, rodillaBaja: 0.15, rodillaAlta: 1.1, cabeza: -0.3 } as const;

export type PoseLado = { brazo: number; muslo: number; rodilla: number };

/** The pose at reach `fase` (0..1, one full reach of both arms): the left arm is highest when the right knee is, and the other way round half a cycle later. */
export function posturaDeTrepar(fase: number): { izquierda: PoseLado; derecha: PoseLado } {
  const u = 0.5 + 0.5 * Math.sin(2 * Math.PI * fase); // 1 = the left arm reaches highest, 0 = the right one
  const P = POSTURA_TREPAR;
  const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;
  return {
    izquierda: { brazo: mezcla(P.brazoBajo, P.brazoAlto, u), muslo: mezcla(P.musloAlto, P.musloBajo, u), rodilla: mezcla(P.rodillaAlta, P.rodillaBaja, u) },
    derecha: { brazo: mezcla(P.brazoBajo, P.brazoAlto, 1 - u), muslo: mezcla(P.musloAlto, P.musloBajo, 1 - u), rodilla: mezcla(P.rodillaAlta, P.rodillaBaja, 1 - u) },
  };
}
