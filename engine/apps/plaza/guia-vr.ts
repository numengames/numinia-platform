// The VR movement guide for bare hands: shown ONCE when you enter without controllers, one gesture per step, with a Skip.
// This browser remembers it was finished or skipped (localStorage `numinia.vr.guia.movimiento`); storage may be missing or locked
// (a sandboxed frame: almacen-seguro.ts): then it is simply shown again, never an error. Same pattern as dardos-guia-vista.ts.
// The words are in xr-mandos.ts `lineasMovimiento` (what the person holds NOW); this file is the state: which step, done or skipped.
// Pure: no three.js, no view, no DOM, so test/guia-vr.test.ts runs it as it is. Not yet tried on a real headset.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { EntradaVR, GestoVR } from "./xr-mandos.ts";

const CLAVE = "numinia.vr.guia.movimiento";

/** true when this browser already saw (or skipped) the movement guide. */
export function guiaVistaVR(): boolean {
  try { return globalThis.localStorage?.getItem(CLAVE) === "vista"; } catch { return false; }
}
/** Remember the guide was finished or skipped. */
export function marcarGuiaVR(): void {
  try { globalThis.localStorage?.setItem(CLAVE, "vista"); } catch { /* no storage: shown again next time */ }
}
/** Show it again next time («see the guide again», a test). */
export function olvidarGuiaVR(): void {
  try { globalThis.localStorage?.removeItem(CLAVE); } catch { /* nothing to forget */ }
}

type Fuente = { hand?: unknown; handedness?: string; gamepad?: unknown };
/** What the person holds, from the XR session's input sources: any controller = «mandos»; only tracked hands = «manos»; nothing yet = «desconocida». */
export function entradaDe(fuentes: Iterable<Fuente> | null | undefined): EntradaVR {
  let manos = false;
  try {
    for (const f of fuentes ?? []) {
      if (f.hand) manos = true;
      else if (f.handedness === "left" || f.handedness === "right") return "mandos";
    }
  } catch { return "desconocida"; }
  return manos ? "manos" : "desconocida";
}
/** The setting controles.gestoAndarVR as a value (anything but «remar» or «brazos» = «apuntar», as vr.ts does). */
export const gestoDe = (v: unknown): GestoVR => (v === "remar" || v === "brazos" ? v : "apuntar");
/** The guide is shown on entering only to someone with bare hands who has not seen or skipped it. With controllers it is never imposed. */
export const debeMostrarse = (entrada: EntradaVR, vista: boolean): boolean => entrada === "manos" && !vista;

export type EventoGuia = "andar" | "frenar" | "saltar";
/** A step: its gesture and its three words, read in the ACTIVE language each time (tx), so a language switch shows at once. */
export type PasoGuia = { evento: EventoGuia; palabras: () => string[] };
const AND_APUNTAR: PasoGuia = { evento: "andar", palabras: () => [tx("Walk", "Andar"), tx("Pinch in the air and hold,", "Pellizca en el aire y mantén,"), tx("point where you want to go.", "apunta adonde quieres ir.")] };
const AND_REMAR: PasoGuia = { evento: "andar", palabras: () => [tx("Walk", "Andar"), tx("Pinch in the air and hold,", "Pellizca en el aire y mantén,"), tx("pull your hand back towards you.", "echa la mano atrás hacia ti.")] };
const AND_BRAZOS: PasoGuia = { evento: "andar", palabras: () => [tx("Walk", "Andar"), tx("Swing both arms a little,", "Mueve un poco los dos brazos,"), tx("look where you want to go.", "mira adonde quieres ir.")] };
const FRENAR: PasoGuia = { evento: "frenar", palabras: () => [tx("Brake", "Frenar"), tx("Keep pinching and push", "Sigue pellizcando y empuja"), tx("your hand forward.", "la mano hacia delante.")] };
const SALTAR: PasoGuia = { evento: "saltar", palabras: () => [tx("Jump", "Saltar"), tx("Flick both wrists up", "Sube las dos muñecas a la vez,"), tx("together, once.", "de golpe, una vez.")] };
/** The steps for the setting in force: one gesture each. Only what bare hands can do (no turn, run or dash: docs/extender/vr-mandos.md). */
export const pasosGuia = (gesto: GestoVR): readonly PasoGuia[] => (gesto === "remar" ? [AND_REMAR, FRENAR, SALTAR] : [gesto === "brazos" ? AND_BRAZOS : AND_APUNTAR, SALTAR]);

/** The sign's lines for a step: «Step n of N» on top (it says it is a guide), the gesture, then the words. */
export function lineasPasoGuia(gesto: GestoVR, paso: number): string[] {
  const ps = pasosGuia(gesto);
  if (paso >= ps.length) return [tx("Done!", "¡Listo!"), tx("See it again on the wrist:", "Vuelves a verla en la muñeca:"), tx("Menu › Settings › Help.", "Menú › Ajustes › Ayuda.")];
  const p = ps[paso];
  return [tx(`Guide · Step ${paso + 1} of ${ps.length}`, `Guía · Paso ${paso + 1} de ${ps.length}`), ...p.palabras()];
}
export const textoSaltarGuia = (): string => tx("Skip guide", "Saltar guía");
export const textoSiguienteGuia = (): string => tx("Next", "Siguiente");

/** The guide's state. `alTerminar` runs once, when it is finished or skipped (the page marks it as seen there). */
export function crearGuiaVR(o: { gesto: GestoVR; alTerminar?: () => void }) {
  const ps = pasosGuia(o.gesto);
  let i = 0, fin = false;
  const cerrar = () => { if (fin) return; fin = true; o.alTerminar?.(); };
  return {
    gesto: o.gesto,
    paso: () => i,
    pasos: () => ps.length,
    terminada: () => fin,
    /** A gesture happened: only the step in turn counts (a jump in the walking step does not skip it). Returns whether the guide moved. */
    hecho(evento: EventoGuia): boolean {
      if (fin || ps[i].evento !== evento) return false;
      i++; if (i >= ps.length) cerrar();
      return true;
    },
    /** The button «Next» (without doing the gesture: a person who cannot). */
    siguiente(): void { if (fin) return; i++; if (i >= ps.length) cerrar(); },
    /** The button «Skip guide»: finished, remembered. */
    saltar(): void { i = ps.length; cerrar(); },
  };
}
