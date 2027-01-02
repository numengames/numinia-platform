// voltereta-adelanto (DSH3): the page's picture of the roll's first moments, before the server's push comes back. The server decides the roll and pushes
// the body (features/voltereta); the push reaches this page one round trip later, so the person pressing X felt a pause. This draws the body AHEAD of
// the true one along the heading the roll was asked, on the same curve the push has, and hands it back to the true body without a snap:
//  · the lead is `curve(t) - what the true body already covered`, never negative and never more than LEAD_M;
//  · once the true body starts to move the lead fades out (FUNDE_MS), so the two meet while both move;
//  · the true body arrives in steps (the server's snapshots come at 10 Hz: 0.5 m at a time in a roll), so the drawn distance FOLLOWS its target at no more
//    than SIGUE_M_S (a little over the push's fastest speed): a step of the true body is spread over a few frames, never drawn as a jump;
//  · if the true body never moves (the server said no: air, seated, recharge) the lead fades out after ESPERA_MS.
// ONLY THE PICTURE: the true position, the simulation and the prediction are never touched; nothing is sent. Not used in «reduce motion» or inside a
// headset (the view never moves without the person moving: there the body is drawn where the server has it). Nothing runs when no roll is alive.
// The curve is the push's own (the simulation decays a push by 1/8 per 50 ms tick; `test/voltereta-adelanto.test.ts` checks the numbers against the feature).

/** Metres the push carries the body (twin of features/voltereta `VOLTERETA_M`; a test checks they agree). */
export const RECORRIDO_M = 3;
/** The push loses 1/8 of its speed every tick of this many ms (twin of the simulation's decay). */
export const TICK_MS = 50;
export const DECAE = 7 / 8;
/** The most the drawn body may be ahead of the true one (m): about two ticks of a push of 7.5 m/s plus the round trip. */
export const ADELANTO_MAX_M = 1;
/** The true body has moved this far (m) along the heading: the server's push has arrived. */
export const LLEGO_M = 0.15;
/** Ms to hand over to the true body once it moves, and ms to wait for it before giving up. */
export const FUNDE_MS = 250;
export const ESPERA_MS = 500;
/** The fastest the drawn body catches up or falls back along the heading (m/s): over the push's 7.5 m/s peak, under any speed worth calling a jump. */
export const SIGUE_M_S = 12;
/** The whole effect is over after this long whatever happened (ms). */
export const CADUCA_MS = 1800;

/** Metres covered `ms` after the push began (continuous version of the per-tick decay). */
export const recorrido = (ms: number): number => (ms <= 0 ? 0 : RECORRIDO_M * (1 - Math.pow(DECAE, ms / TICK_MS)));

export type Pos = { x: number; y: number; z: number };
export type Adelanto = {
  /** The roll was asked at `ahora` (ms), heading `(dx, dz)` (any length), from the true body at `desde`. */
  poner(dx: number, dz: number, desde: Pos, ahora: number): void;
  /** The body to draw this frame (the same object when nothing is alive). */
  yo<P extends Pos>(real: P | null, ahora: number): P | Pos | null;
  activo(): boolean;
};

type Vivo = { ux: number; uz: number; x0: number; z0: number; t0: number; llegoEn: number; sinRespuestaEn: number; s: number; tPrevio: number };

export function crearAdelanto(): Adelanto {
  let v: Vivo | null = null;
  return {
    poner(dx, dz, desde, ahora) {
      const l = Math.hypot(dx, dz);
      if (!(l > 0)) return;
      v = { ux: dx / l, uz: dz / l, x0: desde.x, z0: desde.z, t0: ahora, llegoEn: -1, sinRespuestaEn: -1, s: 0, tPrevio: ahora };
    },
    yo(real, ahora) {
      if (!v || !real) return real;
      const edad = ahora - v.t0;
      if (edad > CADUCA_MS || edad < 0) { v = null; return real; }
      const cubierto = (real.x - v.x0) * v.ux + (real.z - v.z0) * v.uz;
      if (v.llegoEn < 0 && cubierto > LLEGO_M) v.llegoEn = ahora;
      if (v.llegoEn < 0 && v.sinRespuestaEn < 0 && edad > ESPERA_MS) v.sinRespuestaEn = ahora;
      const desde = v.llegoEn >= 0 ? v.llegoEn : v.sinRespuestaEn;
      const peso = desde < 0 ? 1 : Math.max(0, 1 - (ahora - desde) / FUNDE_MS);
      const objetivo = cubierto + Math.min(ADELANTO_MAX_M, Math.max(0, recorrido(edad) - cubierto)) * peso; // distance along the heading to draw
      const paso = SIGUE_M_S * Math.max(0, ahora - v.tPrevio) / 1000;
      v.s = Math.abs(objetivo - v.s) <= paso ? objetivo : v.s + Math.sign(objetivo - v.s) * paso;
      v.tPrevio = ahora;
      const delante = v.s - cubierto; // may be negative for a moment: the true body just stepped ahead and the drawn one is still on its way
      if (peso <= 0 && Math.abs(delante) < 0.02) { v = null; return real; }
      return { ...real, x: real.x + v.ux * delante, z: real.z + v.uz * delante };
    },
    activo: () => v !== null,
  };
}
