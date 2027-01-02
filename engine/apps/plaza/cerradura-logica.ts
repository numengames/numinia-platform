// cerradura, what each key does while the keypad is open (apps/plaza/cerradura.ts does it). No DOM, so it is tested alone.
// The Escape key is not here: the keypad is a layer, and capas.ts owns that key.
import { tx } from "../../packages/feature/src/idioma.ts";

export type OrdenCerradura =
  | { hacer: "cifra"; cifra: string }
  | { hacer: "borrar" | "abrir" | "avanzar" | "retroceder" };

type Pulsacion = { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

/** `recorriendo`: the person walked to a button with Tab, so Enter presses that button (the browser does it: null here)
 *  instead of opening. Null also means «not ours»: the browser keeps its own shortcuts, Space presses the focused button. */
export function ordenDeTecla(e: Pulsacion, recorriendo: boolean): OrdenCerradura | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (/^[0-9]$/.test(e.key)) return { hacer: "cifra", cifra: e.key };
  if (e.key === "Backspace" || e.key === "Delete") return { hacer: "borrar" };
  if (e.key === "Enter") return recorriendo ? null : { hacer: "abrir" };
  if (e.key === "Tab") return { hacer: e.shiftKey ? "retroceder" : "avanzar" };
  return null;
}

/** Where Tab lands among `n` buttons, never leaving the dialog; `i` is -1 when the focus is on none of them. */
export function siguienteBoton(i: number, n: number, atras: boolean): number {
  if (i < 0) return atras ? n - 1 : 0;
  return (i + (atras ? n - 1 : 1)) % n;
}

type Res = { ok: true } | { ok: false; why: string };
/** What interactuar.ts offers: a thing in reach whose use runs here, on the page (`local`), instead of an intent. */
export type Oferta = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; local: () => Res };

/** How close a lock is offered (metres on the ground), same as a door's default radius. */
export const CERRADURA_ALCANCE_M = 2.5;

/** The code locks a person at (x, z) may open now, nearest first. Here and not in cerradura.ts so that the façade
 *  (cerca-puerta.ts) offers them before the keypad has downloaded. */
export function ofertasCerradura(
  lista: readonly { id: string; metodo: string; abierta: boolean; nombre: string; x: number; z: number; clave?: string }[],
  x: number, z: number, pedirClave: ((id: string) => unknown) | undefined, abrirTeclado: (id: string) => Res,
): Oferta[] {
  return lista
    .filter((l) => (l.metodo === "codigo" || (l.metodo === "palabra" && !!pedirClave)) && !l.abierta)
    .map((l) => ({ l, d: Math.hypot(l.x - x, l.z - z) }))
    .filter(({ d }) => d <= CERRADURA_ALCANCE_M)
    .sort((a, b) => a.d - b.d)
    .map(({ l, d }) => ({ feature: "cerradura", key: l.id, intent: "", prompt: tx(`open ${l.nombre}`, `abrir ${l.nombre}`), name: l.nombre, distance: d, local: () => (l.metodo === "palabra" ? (pedirClave?.(l.clave ?? ""), { ok: true as const }) : abrirTeclado(l.id)) }));
}
