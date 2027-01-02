// barra-accesos: the ten accesses a new action bar starts with, as entries the bar can hold like any action. Each one is a DOOR to
// something the page already has: it presses that real button (so its permissions, its `hidden` rule and its own handler decide) or opens
// the book on a section. Nothing here duplicates a function or grants one. No DOM at import time (tests import it under node).
import type { Action } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { abrirLibroEn, cerrarLibro, libroEnSeccion } from "./libro-contexto.ts";
import { anunciar } from "./paneles.ts";

/** The first row of a bar nobody has touched, in order. «movimientos» and «frases» are the features' own actions. */
export const ORDEN_INICIAL: readonly string[] = ["ir-interactuar", "movimientos", "frases", "ir-gente", "ir-aventuras", "ir-mapa", "ir-acciones", "ir-foto", "ir-avisos", "ir-ajustes"];

export const ICONO_DE_ACCESO: Readonly<Record<string, string>> = {
  "ir-interactuar": "hand-pointing", movimientos: "hand-waving", frases: "chat-circle", "ir-gente": "users", "ir-aventuras": "scroll",
  "ir-mapa": "map-trifold", "ir-acciones": "game-controller", "ir-foto": "camera", "ir-avisos": "bell", "ir-ajustes": "gear",
};

/** What the page may wire (main.ts): `interactuar` is asked only when there is no contextual prompt on screen. */
export type Cableado = { interactuar?: () => { ok: true } | { ok: false; why: string } };
let cableado: Cableado = {};
export function conectarAccesos(c: Cableado): void { cableado = { ...cableado, ...c }; }

const boton = (id: string): HTMLButtonElement | null => (typeof document === "undefined" ? null : (document.getElementById(id) as HTMLButtonElement | null));
const hayLibro = (): boolean => typeof document !== "undefined" && !!document.getElementById("libro");

function interactuar(): void {
  const b = boton("interactuar");
  if (b && !b.hidden) { b.click(); return; } // the existing contextual action, its hold included
  const r = cableado.interactuar?.() ?? { ok: false as const, why: tx("Nothing within reach", "No hay nada al alcance") };
  if (!r.ok) anunciar(r.why);
}

const puerta = (id: string, etiqueta: () => string, describe: () => string, dom: string): Action => ({
  feature: "acceso", id,
  get label() { return etiqueta(); },
  get describe() { return describe(); },
  disponible: () => { const b = boton(dom); return !!b && !b.hidden && !b.disabled; },
  run: () => { boton(dom)?.click(); },
});
const pagina = (id: string, seccion: string, etiqueta: () => string, describe: () => string): Action => ({
  feature: "acceso", id,
  get label() { return etiqueta(); },
  get describe() { return describe(); },
  disponible: hayLibro,
  run: () => { if (libroEnSeccion(seccion)) cerrarLibro(); else abrirLibroEn(seccion); },
});

export function accesos(): Action[] {
  return [
    { feature: "acceso", id: "ir-interactuar", get label() { return tx("Interact", "Interactuar"); }, get describe() { return tx("Use what is in front of you", "Usa lo que tienes delante"); }, run: interactuar },
    puerta("ir-gente", () => tx("People", "Gente"), () => tx("Who is here", "Quién está aquí"), "gente-abrir"),
    pagina("ir-aventuras", "aventuras", () => tx("Adventures", "Aventuras"), () => tx("The book's adventures", "Las aventuras del libro")),
    pagina("ir-mapa", "mapa", () => tx("Map", "Mapa"), () => tx("The book's map", "El mapa del libro")),
    pagina("ir-acciones", "acciones", () => tx("Actions", "Acciones"), () => tx("Every action, in the book", "Todas las acciones, en el libro")),
    puerta("ir-foto", () => tx("Photo", "Foto"), () => tx("Photo mode", "Modo foto"), "foto-abrir"),
    puerta("ir-avisos", () => tx("Notices", "Avisos"), () => tx("The notices you received", "Los avisos recibidos"), "avisos-abrir"),
    puerta("ir-ajustes", () => tx("Settings", "Ajustes"), () => tx("Your preferences", "Tus preferencias"), "ajustes-abrir"),
  ];
}
