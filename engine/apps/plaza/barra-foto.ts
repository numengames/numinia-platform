// barra-foto: the picture a bar slot wears when it holds a Bag OBJECT with a picture of its own (a jetpack, later a capsule or a tool), and the
// plain names of the slots. Pure data + two tiny functions: nothing here touches the page, the net or the sim.
// The pictures are drawn by hand for this engine (own work, CC0): inline SVG in the slot's current colour, built once
// per class by the browser's own parser when the slot is painted; no snapshot, no canvas, no work per frame.

/** Object class → drawn picture (24×24). Add a class here and every slot that holds it shows it. */
export const FOTO_DE_CLASE: Readonly<Record<string, string>> = {
  jetpack:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">'
    + '<rect x="3.5" y="3" width="7" height="13" rx="3.2" fill="currentColor" fill-opacity=".18"/><rect x="13.5" y="3" width="7" height="13" rx="3.2" fill="currentColor" fill-opacity=".18"/>'
    + '<path d="M3.5 7h7M13.5 7h7M10.5 9.5h3" stroke-linecap="round"/>'
    + '<path d="M7 17.2c-1.3 1.6-1.3 3 0 4.3 1.3-1.3 1.3-2.7 0-4.3zM17 17.2c-1.3 1.6-1.3 3 0 4.3 1.3-1.3 1.3-2.7 0-4.3z" stroke="currentColor" fill="currentColor" fill-opacity=".55"/></svg>',
};

/** The picture for an object of class `clase`, or "" when it has none (the slot then wears its house icon). */
export const fotoDeClase = (clase: string | undefined): string => (clase && Object.hasOwn(FOTO_DE_CLASE, clase) ? FOTO_DE_CLASE[clase] : "");

/** What pressing a slot does, in plain words, for the actions whose own label alone does not say it. id → [English, Español]. */
export const NOMBRE_EN_HUECO: Readonly<Record<string, readonly [string, string]>> = {
  movimientos: ["Gestures", "Gestos"], // i18n-ok: the [English, Español] pair
  golpear: ["Hit the nearest creature (fight)", "Golpear a la criatura más cercana (pelea)"], // i18n-ok: the [English, Español] pair
  impulso: ["Dash forward", "Impulso hacia delante"], // i18n-ok: the [English, Español] pair
  soltar: ["Drop what you hold", "Soltar lo que llevas en las manos"], // i18n-ok: the [English, Español] pair
  recoger: ["Reel in the fishing line", "Recoger el sedal"], // i18n-ok: the [English, Español] pair
  despegar: ["Take off with the jetpack", "Despegar con la mochila jetpack"], // i18n-ok: the [English, Español] pair
  aterrizar: ["Land the jetpack", "Aterrizar con la mochila jetpack"], // i18n-ok: the [English, Español] pair
  quitarse: ["Take the jetpack off", "Quitarme la mochila jetpack"], // i18n-ok: the [English, Español] pair
  equipar: ["Put the jetpack on", "Ponerme la mochila jetpack"], // i18n-ok: the [English, Español] pair
};

/** The name a slot shows to a person and to a reader: the plain name when we have one, else the action's own label. */
export function nombreClaro(id: string, label: string, en: boolean): string {
  const n = Object.hasOwn(NOMBRE_EN_HUECO, id) ? NOMBRE_EN_HUECO[id] : null;
  return n ? n[en ? 0 : 1] : label;
}

/** The tooltip: «3 · name — what it does». */
export const tituloDeHueco = (rotulo: string, nombre: string, describe: string | undefined): string => `${rotulo} · ${nombre}${describe && describe !== nombre ? ` — ${describe}` : ""}`;
