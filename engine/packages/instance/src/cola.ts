// The queue of inputs waiting their tick: which one is thrown away when there are too many, without losing a press.
import { BTN_RUN, BTN_JUMP, BTN_JUMP_RELEASED, BTN_IMPULSO, BTN_BAJAR } from "../../sim/src/index.ts";
import type { Entrada } from "./conexion.ts";

const PULSOS = BTN_JUMP | BTN_IMPULSO; // one-shot presses: they outlive the input that carried them
export const quieta = (m: Entrada): boolean => m.mx === 0 && m.mz === 0 && !(m.buttons & ~(BTN_RUN | BTN_JUMP_RELEASED));
/** Throw one waiting input away: one that neither moves nor does anything, else the oldest with no jump or dash (nor the only
 * «go down» of a flyer), so two presses stay two.
 * Only when every one carries a press does the oldest hand its own to the next that lacks it (a dash takes its heading, which lives in
 * the stick axes); if all of them have that press too, the two become one. */
export function descartar(q: Entrada[]): void {
  let i = q.findIndex(quieta);
  if (i < 0) i = q.findIndex((m) => !(m.buttons & PULSOS) && (!(m.buttons & BTN_BAJAR) || q.some((o) => o !== m && o.buttons & BTN_BAJAR)));
  if (i >= 0) { q.splice(i, 1); return; }
  const k = q.length > 1 && q[0].buttons & BTN_BAJAR && !q.some((o, j) => j && o.buttons & BTN_BAJAR) ? 1 : 0; // the only «go down» stays
  const [fuera] = q.splice(k, 1), sig = q.slice(k).find((m) => !(m.buttons & fuera.buttons & PULSOS)) ?? q[k] ?? q[0];
  if (!sig) return;
  if (fuera.buttons & BTN_IMPULSO && !(sig.buttons & BTN_IMPULSO)) { sig.mx = fuera.mx; sig.mz = fuera.mz; }
  if (fuera.buttons & BTN_JUMP) sig.buttons &= ~BTN_JUMP_RELEASED; // the key was down when it was pressed: do not cut that jump short
  sig.buttons |= fuera.buttons & PULSOS;
}
