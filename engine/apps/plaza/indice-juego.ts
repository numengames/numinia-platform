// indice-juego: what the book's index lists, and the doors it goes through. An entry is a DOOR to something the page already has:
// a section of the book, a real button (its `hidden` rule and its own handler decide who may), the character sheet or a feature's own
// action. Nothing here
// i18n-ok-file: every visible string here is a pair [English, Spanish], picked with tx() where it is shown
// duplicates a function or grants one, and nothing here is content of a world. No DOM at import time (tests import it under node).
import type { Action } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { abrirLibroEn, cerrarLibro, funcionesLibro, libroEnSeccion, piezaLibro, sesionLibro } from "./libro-contexto.ts";
import { anunciar } from "./paneles.ts";
import { abrirAjustes } from "./ajustes-puerta.ts";
import { edicionDePagina } from "./edicion-puerta.ts";

export type Destino =
  | { tipo: "seccion"; seccion: string }
  /** `modo`: puts you in a mode of the world (photo, building): never started from inside another one. */
  | { tipo: "puerta"; boton: string; modo?: boolean }
  | { tipo: "ficha" }
  /** «Edit interface»: the editor of bars and windows (edicion-puerta.ts). */
  | { tipo: "editor" }
  /** Leave the world for good, the game menu's «Leave». The index asks first; the action bar never holds it. */
  | { tipo: "salir" }
  /** «This device»: a page of the index itself (indice-juego-seccion.ts); the action bar never holds it. */
  | { tipo: "aparato" }
  /** An action a feature registered: the entry's `id` is the action's id, so the bar holds the real one. */
  | { tipo: "accion" };
export type Entrada = {
  /** Also the action id a slot of the bar holds (≤ 20 of A-Za-z0-9_-). */
  id: string; grupo: Grupo; icono: string; destino: Destino;
  /** The action of teclas.ts whose key opens the same thing, when there is one. */
  tecla?: string;
  nombre(): string; que(): string;
};
export type Grupo = "viaje" | "persona" | "camara" | "preferencias" | "mundo" | "salida";

export const GRUPOS: readonly { id: Grupo; nombre(): string }[] = [
  { id: "viaje", nombre: () => tx("Traveller's book", "Libro de viaje") },
  { id: "persona", nombre: () => tx("Character and community", "Personaje y comunidad") },
  { id: "camara", nombre: () => tx("Camera and screens", "Cámara y pantallas") },
  { id: "preferencias", nombre: () => tx("Preferences", "Preferencias") },
  { id: "mundo", nombre: () => tx("World editing", "Edición del mundo") },
  { id: "salida", nombre: () => tx("Leave", "Salir") },
];

const e = (id: string, grupo: Grupo, icono: string, destino: Destino, nombre: [string, string], que: [string, string], tecla?: string): Entrada =>
  ({ id, grupo, icono, destino, ...(tecla ? { tecla } : {}), nombre: () => {
    if (destino.tipo === "puerta" && boton(destino.boton)?.getAttribute("aria-pressed") === "true") {
      if (destino.boton === "graboso") return tx("Stop recording", "Parar la grabación");
      if (destino.boton === "compartir-pantalla") return tx("Stop sharing", "Dejar de compartir");
    }
    return tx(...nombre);
  }, que: () => tx(...que) });
const seccion = (s: string): Destino => ({ tipo: "seccion", seccion: s });
const puerta = (boton: string, modo = false): Destino => ({ tipo: "puerta", boton, modo });

export const ENTRADAS: readonly Entrada[] = [
  e("ir-indice", "viaje", "book-open", seccion("indice"), ["Book index", "Índice del libro"], ["Open the book at its index.", "Abre el libro por el índice."]),
  e("ir-aventuras", "viaje", "scroll", seccion("aventuras"), ["Adventures", "Aventuras"], ["Your adventures, their steps and where they are.", "Tus aventuras, sus pasos y dónde están."], "misiones"),
  e("ir-saber", "viaje", "question", seccion("saber"), ["Know-how", "Saber hacer"], ["How each thing is done.", "Cómo se hace cada cosa."]),
  e("ir-acciones", "viaje", "hand-waving", seccion("acciones"), ["Actions", "Acciones"], ["Every action, and how to put it on the bar.", "Todas las acciones, y cómo ponerlas en la barra."]),
  e("ir-conjuros", "viaje", "sparkle", seccion("conjuros"), ["Spells", "Conjuros"], ["The abilities this world gives you.", "Las habilidades que te da este mundo."]),
  e("ir-mapa", "viaje", "map-trifold", seccion("mapa"), ["Map", "Mapa"], ["The places of this world, in the book.", "Los sitios de este mundo, en el libro."], "mapa"),
  e("ir-codice", "viaje", "cube", seccion("codice"), ["Codex", "Códice"], ["What has been found so far.", "Lo que se ha descubierto."]),
  e("ir-insignias", "viaje", "medal", seccion("insignias"), ["Badges", "Insignias"], ["The badges you have earned.", "Las insignias que has conseguido."]),
  e("ir-actividades", "viaje", "game-controller", puerta("actividades-abrir"), ["Activities", "Actividades"], ["Find a place to play or continue your game.", "Busca dónde jugar o continúa tu partida."], "actividades"),
  // Saved slots keep this id. The minimap opens the same Map; only ir-mapa advertises the shortcut.
  e("ir-mapa-grande", "viaje", "map-trifold", puerta("minimapa-abrir"), ["Map", "Mapa"], ["The places of this world, in the book.", "Los sitios de este mundo, en el libro."]),

  e("ir-ficha", "persona", "user", { tipo: "ficha" }, ["User zone", "Zona de usuario"], ["Your character, reserve and badges.", "Tu personaje, reserva e insignias."], "ficha"),
  e("ir-bolsa", "persona", "backpack", puerta("inventario-abrir"), ["Bag", "Mochila"], ["What you carry.", "Lo que llevas."], "bolsa"),
  e("ir-gente", "persona", "users", puerta("gente-abrir"), ["People", "Gente"], ["Who is here.", "Quién está aquí."], "gente"),
  e("movimientos", "persona", "hand-waving", { tipo: "accion" }, ["Gestures", "Gestos"], ["Hold the key or open the wheel to pick a gesture.", "Mantén la tecla pulsada o abre la rueda para elegir un gesto."], "gestos"),
  e("frases", "persona", "chat-circle", { tipo: "accion" }, ["Phrases", "Frases"], ["Say a fixed phrase.", "Di una frase fija."], "frases"),
  e("ir-avisos", "persona", "bell", puerta("avisos-abrir"), ["Notices", "Avisos"], ["The notices you received.", "Los avisos recibidos."], "avisos"),

  e("ir-camara", "camara", "camera", puerta("camara-abrir", true), ["Camera", "Cámara"], ["Photo, recording and screens.", "Foto, grabación y pantallas."], "camara"),
  e("ir-foto", "camara", "camera", puerta("foto-abrir", true), ["Photo", "Foto"], ["Go back to the world in photo mode.", "Vuelve al mundo en modo foto."]),
  e("ir-grabar", "camara", "camera", puerta("graboso", true), ["Record", "Grabar"], ["Start or stop recording what you see.", "Empieza o para la grabación de lo que ves."], "grabar"),
  e("ir-pantalla", "camara", "screencast", puerta("pantalla-panel-abrir"), ["Video screen", "Pantalla de vídeo"], ["Put something on a video screen.", "Pon algo en una pantalla de vídeo."], "ponerEnPantalla"),
  e("ir-compartir", "camara", "screencast", puerta("compartir-pantalla"), ["Share your screen", "Compartir pantalla"], ["Show your screen in the world.", "Enseña tu pantalla en el mundo."]),
  e("ir-director", "camara", "game-controller", puerta("dirigir"), ["Director", "Director"], ["For whoever directs.", "Para quien dirige."], "director"),

  e("ir-ajustes", "preferencias", "gear", puerta("ajustes-abrir"), ["Settings", "Ajustes"], ["Your preferences.", "Tus preferencias."], "menu"),
  e("ir-menu-superior", "preferencias", "list", puerta("menu-abrir"), ["Top menu", "Menú superior"], ["Open the top menu.", "Abre el menú superior."]),
  e("ir-editar", "preferencias", "arrows-out-cardinal", { tipo: "editor" }, ["Edit interface", "Editar interfaz"], ["Move or hide the bars and windows on your screen.", "Mueve u oculta las barras y ventanas de tu pantalla."], "editar"),
  e("ir-teclas", "preferencias", "keyboard", puerta("teclas-abrir"), ["Controls and keys", "Controles y teclas"], ["The keys of this page.", "Las teclas de esta página."], "ayuda"),
  e("ir-aparato", "preferencias", "info", { tipo: "aparato" }, ["This device", "Este aparato"], ["The engine and the window you are looking through.", "El motor y la ventana por la que miras."]),
  e("ir-menu-juego", "preferencias", "list", puerta("menu-juego-abrir"), ["Game menu", "Menú de juego"], ["Reports and more.", "Informes y más."]),

  e("ir-construir", "mundo", "crane-tower", puerta("construir", true), ["Build", "Construir"], ["Go back to the world and build in it.", "Vuelve al mundo y construye en él."], "construir"),
  e("ir-entorno", "mundo", "compass", puerta("entorno-abrir"), ["Environment", "Entorno"], ["Sky, light and elements, for everyone here.", "Cielo, luz y elementos, para todos los presentes."], "entorno"),
  e("ir-funciones", "mundo", "gear", puerta("funcionalidades-abrir"), ["Features", "Funciones del mundo"], ["What this world has switched on.", "Lo que este mundo tiene activado."], "funcionalidades"),

  e("ir-salir-mundo", "salida", "sign-out", { tipo: "salir" }, ["Leave the world", "Salir del mundo"], ["Closes your connection to this world.", "Cierra tu conexión con este mundo."]),
  e("ir-ciudad", "salida", "sign-out", puerta("volver-ciudad"), ["Back to the city", "Volver a la ciudad"], ["Leave this world.", "Sal de este mundo."]),
];

type Ficha = { abrir(): void };
/** What main.ts hands over for «Leave the world»: whether you are in it, and the page's own way out. */
type Salida = { puede(): boolean; salir(): void };
const salida = (): Salida | undefined => piezaLibro("salida") as Salida | undefined;
const boton = (id: string): HTMLButtonElement | null => (typeof document === "undefined" ? null : (document.getElementById(id) as HTMLButtonElement | null));
const enModo = (): boolean => typeof document !== "undefined" && document.body.classList.contains("construyendo");

/** The feature's actions under that id this person can run now (none when the world does not have the feature). */
const reales = (id: string) => (sesionLibro()?.features.actions() ?? []).filter((a) => a.id === id && funcionesLibro()[a.feature] !== false && (a.disponible?.() ?? true));

/** Whether this person, here and now, has that door (a button the page or the server hid is no door). */
export function disponible(x: Entrada): boolean {
  const d = x.destino;
  if (d.tipo === "seccion" || d.tipo === "aparato") return true;
  if (d.tipo === "accion") return reales(x.id).length > 0;
  if (d.tipo === "ficha") return typeof (piezaLibro("ficha") as Ficha | undefined)?.abrir === "function";
  if (d.tipo === "editor") return edicionDePagina()?.disponible === true;
  if (d.tipo === "salir") return salida()?.puede() === true;
  const b = boton(d.boton);
  return !!b && !b.hidden && !b.disabled;
}

/** Go through the door. A section changes the page of the book; anything else closes the book first, so the world (or the window) is in front. */
/** `alternar` (a slot of the bar): a door already open is pressed again, which closes it. */
export function abrirEntrada(x: Entrada, alternar = false): boolean {
  const d = x.destino;
  if (!disponible(x)) { anunciar(tx(`${x.nombre()} is not available now.`, `${x.nombre()} no está disponible ahora.`)); return false; }
  if (d.tipo === "seccion") return abrirLibroEn(d.seccion);
  if (d.tipo === "aparato") return abrirLibroEn("indice");
  if (d.tipo === "ficha") { cerrarLibro(); (piezaLibro("ficha") as Ficha).abrir(); return true; }
  if (d.tipo === "accion") { const as = reales(x.id); cerrarLibro(); for (const a of as) a.run(); return true; }
  if (d.tipo === "editor") { const ed = edicionDePagina()!; cerrarLibro(); if (ed.abierto && alternar) ed.cerrar(); else ed.portada(); return true; }
  if (d.tipo === "salir") { cerrarLibro(); salida()!.salir(); return true; } // confirmed already: only the index's «Leave» comes here
  // The same #ajustes as every other way in; the window manager decides which panels stay open.
  if (d.boton === "ajustes-abrir") { abrirAjustes(alternar); return true; }
  const b = boton(d.boton)!;
  const puesto = b.getAttribute("aria-expanded") === "true" || (d.boton === "construir" && enModo()); // open already: the press would close it
  // building owns the screen: no photo from inside it
  if (d.modo && enModo() && d.boton !== "construir" && d.boton !== "graboso") { anunciar(tx("Leave building first.", "Sal antes del modo construir.")); return false; }
  cerrarLibro();
  if (!puesto || alternar) b.click();
  return true;
}

/** The accesses the bar already offers by itself (barra-accesos.ts): the index never registers them twice. */
export const YA_EN_LA_BARRA: ReadonlySet<string> = new Set(["ir-gente", "ir-aventuras", "ir-mapa", "ir-acciones", "ir-foto", "ir-avisos", "ir-ajustes"]);
let ampliada = false;
/** Whether the bar of this page takes that access. */
export const vaEnLaBarra = (id: string): boolean => YA_EN_LA_BARRA.has(id) || ENTRADAS.some((x) => x.id === id && x.destino.tipo !== "salir" && x.destino.tipo !== "aparato" && (ampliada || x.destino.tipo === "accion"));

/** The rest of the index as actions the bar can hold. Whoever calls this hands them to the bar: from then on the index offers their slots. */
export function accesosIndice(): Action[] {
  ampliada = true;
  return ENTRADAS.filter((x) => !YA_EN_LA_BARRA.has(x.id) && x.destino.tipo !== "accion" && x.destino.tipo !== "salir" && x.destino.tipo !== "aparato").map((x) => ({
    feature: "acceso", id: x.id,
    get label() { return x.nombre(); },
    get describe() { return x.que(); },
    disponible: () => disponible(x),
    run: () => { if (x.destino.tipo === "seccion" && libroEnSeccion(x.destino.seccion)) cerrarLibro(); else abrirEntrada(x, true); },
  }));
}
/** The icon of each access, for the bar to draw (`ICONO_DE_ACCESO`). */
export const ICONO_DE_INDICE: Readonly<Record<string, string>> = Object.fromEntries(ENTRADAS.map((x) => [x.id, x.icono]));
