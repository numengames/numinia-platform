// U2: the pure part of the game menu (menu-juego.ts): the six entries nothing can remove, how a feature or an addon declares
// one more (data: an id, a label, an action), and who may open the menu. No DOM here, so test/menu-juego.test.ts runs it in node.
import { tx } from "../../packages/feature/src/idioma.ts";

/** The six entries that stay in every world, in this order. A declared entry can never replace, hide or move them. */
export const FIJAS = ["continuar", "ajustes", "controles", "zona", "gente", "salir"] as const;
export type IdFija = (typeof FIJAS)[number];

/** The key (action of teclas.ts) each fixed entry shows on a computer. The key itself is read when the menu draws: it can be rebound. */
export const TECLA_DE: Readonly<Record<IdFija, string | null>> = { continuar: null, ajustes: "menu", controles: "ayuda", zona: "ficha", gente: "gente", salir: null };

/** The «Match» page of the menu on a computer: each row presses a button the page already has (`puerta`, its id), so the button's
 * own rules (hidden, disabled) decide whether the row is there. The bar's Menú has no key of its own. */
export const PARTIDA = [
  { id: "superior", puerta: "menu-abrir", icono: "list", tecla: null },
  { id: "camara", puerta: "camara-abrir", icono: "camera", tecla: "camara" },
  { id: "avisos", puerta: "avisos-abrir", icono: "bell", tecla: "avisos" },
] as const;
export type IdPartida = (typeof PARTIDA)[number]["id"];

export function textosPartida(): Record<IdPartida, string> {
  return { superior: tx("Top menu", "Menú superior"), camara: tx("Camera", "Cámara"), avisos: tx("Notices", "Avisos") };
}

/** A «Match» row opens, it never closes: the page's button toggles, so one whose window is already up is not pressed again and the
 * focus goes into that window (`dentro`, looked up by the button's aria-controls). */
export function abrirPuerta(b: { getAttribute(n: string): string | null; click(): void }, dentro: (id: string) => { focus(): void } | null | undefined): void {
  if (b.getAttribute("aria-expanded") !== "true") return b.click();
  dentro(b.getAttribute("aria-controls") ?? "")?.focus();
}

/** An entry as the menu draws it: `etiqueta` is what is read and shown, `describe` the one line a screen reader adds. */
export type EntradaMenu = { id: string; etiqueta: string; describe?: string; accion(): void };
export type ResultadoMenu = { ok: true } | { ok: false; error: string };

/** Names and one-line descriptions of the fixed entries, in the language in effect (read again each time the menu opens). */
export function textosFijas(): Record<IdFija, { etiqueta: string; describe: string }> {
  return {
    continuar: { etiqueta: tx("Continue", "Continuar"), describe: tx("Back to the world.", "Vuelve al mundo.") },
    ajustes: { etiqueta: tx("Settings", "Ajustes"), describe: tx("Graphics, sound, interface, accessibility, privacy.", "Gráficos, sonido, interfaz, accesibilidad, privacidad.") },
    controles: { etiqueta: tx("Controls and keys", "Controles y teclas"), describe: tx("What each key, touch and button does.", "Qué hace cada tecla, toque y botón.") },
    zona: { etiqueta: tx("User zone", "Zona de usuario"), describe: tx("Your sheet: who you are, your avatar, adventures and badges.", "Tu ficha: quién eres, tu avatar, aventuras e insignias.") },
    gente: { etiqueta: tx("People", "Gente"), describe: tx("Who is around you.", "Quién está cerca de ti.") },
    salir: { etiqueta: tx("Leave the world", "Salir del mundo"), describe: tx("Closes your connection to this world.", "Cierra tu conexión con este mundo.") },
  };
}

/** What the menu says to screen readers when it opens (every entry named, then how to move). */
export function fraseAlAbrir(etiquetas: readonly string[]): string {
  return tx(`Game menu. ${etiquetas.join(", ")}. Up and down arrows move, Enter chooses, Escape goes back to the world.`, `Menú de juego. ${etiquetas.join(", ")}. Flechas arriba y abajo para moverte, Intro para elegir, Escape para volver al mundo.`);
}

/** A declared entry is checked before it joins the menu; every error says how to fix it. Never throws. */
export function validarEntrada(e: unknown, existentes: readonly string[]): ResultadoMenu {
  const x = e as Partial<EntradaMenu> | null;
  if (!x || typeof x !== "object") return { ok: false, error: "entry: pass an object { id, etiqueta, accion }" };
  if (typeof x.id !== "string" || !/^[a-z0-9][a-z0-9:._/-]{0,47}$/.test(x.id)) return { ok: false, error: "id: lowercase letters, digits and . _ : / - (up to 48), starting with a letter or digit" };
  if ((FIJAS as readonly string[]).includes(x.id) || existentes.includes(x.id)) return { ok: false, error: `id «${x.id}»: already used (the six fixed entries cannot be replaced; pick another id)` };
  if (typeof x.etiqueta !== "string" || !x.etiqueta.trim() || x.etiqueta.length > 40) return { ok: false, error: "etiqueta: text of 1 to 40 characters" };
  if (typeof x.accion !== "function") return { ok: false, error: "accion: must be a function" };
  if (x.describe !== undefined && typeof x.describe !== "string") return { ok: false, error: "describe: must be text (one short line) or left out" };
  return { ok: true };
}

/** The menu may open now: the world is joined, the player is not leaving, and the headset is not on (VR has its own menu). */
export const puedeAbrir = (o: { unido: boolean; saliendo: boolean; enXR: boolean }): boolean => o.unido && !o.saliendo && !o.enXR;

/** Where the page's own «Full screen» button leaves full screen, the menu must not open (the browser's Escape does open it). */
export const PROPIA_MS = 1000;
export const salidaAjena = (ahora: number, ultimaPropia: number): boolean => ahora - ultimaPropia > PROPIA_MS;
