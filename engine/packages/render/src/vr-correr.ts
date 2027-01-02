// VRL1: when does the VR stick run? The stick pushed to its edge (past 0.9 of its travel, after the dead zone) and HELD there
// for 0.3 s; the run then lasts until the push falls under 0.7. Pure numbers: no three.js, no clock, the caller gives the frame's dt.
// Why a held edge and not a button: the grip already takes things and drags panels, the thumbstick click is the dash, and a
// run that needs a second finger is hard (a tester asked for «correr» and found it «un poco difícil»). Why 0.3 s: a push that
// only brushes the edge (turning the stick, a flick) must not throw you into a 4 m/s run, which is what makes people dizzy.
// Why 0.7 to stop: the push wobbles around the gate; with one threshold the pace would flicker between walking and running.

export const CORRER_UMBRAL = 0.9, CORRER_SOSTIEN = 0.7, CORRER_ESPERA_S = 0.3;

export type CorrerVR = {
  /** One frame: `empuje` = length of the stick's push in 0..1 (after the dead zone and the pace setting); returns whether it runs now. */
  paso(dt: number, empuje: number): boolean;
  /** Back to walking (the session ended, a menu took the stick). */
  reiniciar(): void;
  readonly corriendo: boolean;
};

export function crearCorrerVR(): CorrerVR {
  let en = 0, corre = false; // seconds held at the edge; running
  return {
    paso(dt: number, empuje: number): boolean {
      const m = Number.isFinite(empuje) ? empuje : 0, t = Number.isFinite(dt) && dt > 0 ? dt : 0;
      if (corre) { if (m < CORRER_SOSTIEN) { corre = false; en = 0; } return corre; }
      if (m >= CORRER_UMBRAL) { en += t; if (en >= CORRER_ESPERA_S) corre = true; } else en = 0;
      return corre;
    },
    reiniciar(): void { en = 0; corre = false; },
    get corriendo(): boolean { return corre; },
  };
}
