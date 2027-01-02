// The phone's flight buttons (MOV1): «Volar» near the jump button when this person may fly; while flying, «Subir» and «Bajar»
// (hold) and «Aterrizar». They send the same orders as the keys: a held «Subir» is the jump bit every tick (Space held), a held
// «Bajar» the descend bit (Ctrl held); taking off and landing ask the server (`volar`, or the jetpack's own `despegar`). Nothing
// here runs per frame: the held flags are read by the page's input tick, and the buttons are only touched when what they show changes.
import { BTN_JUMP, BTN_BAJAR } from "../../packages/sim/src/index.ts";

export type VistaVuelo = { volar: boolean; subir: boolean; bajar: boolean; aterrizar: boolean };

/** Which of the four buttons show. Not allowed to fly (and not in the air): none. In the air: Subir, Bajar, Aterrizar (even if the permission was just taken back, so nobody is stuck up there). */
export function vistaDeVuelo(puede: boolean, volando: boolean): VistaVuelo {
  if (volando) return { volar: false, subir: true, bajar: true, aterrizar: true };
  return { volar: puede, subir: false, bajar: false, aterrizar: false };
}

/** The two hold buttons. `botones(volando)` is what they add to a tick's input: nothing on foot, whatever is still held. */
export function crearMandosVuelo() {
  let sube = false, baja = false;
  return {
    subir(on: boolean): void { sube = on; },
    bajar(on: boolean): void { baja = on; },
    soltar(): void { sube = false; baja = false; },
    sosteniendo: (): { subir: boolean; bajar: boolean } => ({ subir: sube, bajar: baja }),
    /** Up wins when both are held (one bit only). */
    botones(volando: boolean): number {
      if (!volando) { sube = false; baja = false; return 0; } // landed with a finger still down: forget it, so the next flight does not start climbing
      return sube ? BTN_JUMP : baja ? BTN_BAJAR : 0;
    },
  };
}
