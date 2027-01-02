// vr-aterrizar: how a headset goes from flying back to walking without a menu. While the server has you flying, the right stick DOWN
// descends (vr-mandos.ts). Once you are on the floor, that same push has nowhere to go: held for 0.6 s it asks to land (the same request
// as «Land», /aterrizar or Ctrl on the ground of the computer's flight), and the walk, the run and the jump are yours again. Before this the
// only way down to «walking» was the wrist menu's Land row, and A/X, the jump, kept climbing: «salto ya no salta si flight».
// Pure numbers (no three.js, no clock): the caller gives dt, whether the stick pushes down, and the avatar's height.

/** How long the downward push must be held on the floor before it means «land». */
export const ATERRIZAR_ESPERA_S = 0.6;
/** The avatar counts as resting on something when its height moved less than this between frames (metres). */
export const QUIETO_Y_M = 0.01;

export type AterrizarVR = {
  /** One frame: `volando` = the server has you flying; `abajo` = the right stick is pushed down; `y` = the avatar's height. Returns true ONCE per hold, when it is time to ask to land. */
  paso(dt: number, volando: boolean, abajo: boolean, y: number): boolean;
  reiniciar(): void;
};

export function crearAterrizarVR(): AterrizarVR {
  let en = 0, yAntes = Number.NaN, pedido = false;
  return {
    paso(dt: number, volando: boolean, abajo: boolean, y: number): boolean {
      const t = Number.isFinite(dt) && dt > 0 ? dt : 0;
      const quieto = Number.isFinite(y) && Number.isFinite(yAntes) && Math.abs(y - yAntes) < QUIETO_Y_M;
      yAntes = Number.isFinite(y) ? y : Number.NaN;
      if (!volando || !abajo) { en = 0; pedido = false; return false; } // lifting the thumb (or landing) re-arms it
      if (!quieto) { en = 0; return false; } // still going down: this is a descent, not a request to land
      en += t;
      if (pedido || en < ATERRIZAR_ESPERA_S) return false;
      pedido = true;
      return true;
    },
    reiniciar(): void { en = 0; yAntes = Number.NaN; pedido = false; },
  };
}
