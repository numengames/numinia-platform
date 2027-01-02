// The house colours that more than one drawing uses: a number for materials, a `_CSS` string for canvases and styles.
// Nature keeps its own tables in naturaleza/paleta.ts.

// INTERFACE — every sign, label, panel and aid the engine draws inside the world: ink on paper, the same values as `--n-*` in apps/plaza/tema.css.
// Colour only where it means something: danger, done. The warm colours further down belong to light and objects, never to a sign.
export const PAPEL = 0xffffff, PAPEL_CSS = "#FFFFFF";              // --n-sup: the ground of a sign
export const PAPEL_SUAVE_CSS = "#F0F0F0";                          // --n-elev: a quiet block on it
export const PAPEL_GAFAS = 0xe6e6e6, PAPEL_GAFAS_CSS = "#E6E6E6";  // the same paper inside a headset, where pure white glares
export const LETRA = 0x171717, LETRA_CSS = "#171717";              // --n-texto
export const LETRA2_CSS = "#555555";                               // --n-texto2: the second line
export const RAYA_CSS = "#CCCCCC";                                 // --n-linea
export const CONTORNO = 0x333333, CONTORNO_CSS = "#333333";        // --n-contorno: the edge of a piece
export const ACCION = 0x1a1a1a, ACCION_CSS = "#1A1A1A", ACCION_TINTA_CSS = "#FFFFFF"; // --n-accion: what is chosen and what you press
export const PELIGRO = 0xb3261e, PELIGRO_CSS = "#B3261E";          // --n-grana
export const HECHO = 0x2e6b34, HECHO_CSS = "#2E6B34";              // --n-hecho

export const DORADO = 0xffd27a, DORADO_CSS = "#ffd27a";      // the warm light: rays, rings, titles
export const TINTA = 0x14110f, TINTA_CSS = "#14110F";        // near-black ground and outlines
export const AMBAR = 0xefa517, AMBAR_CSS = "#EFA517";        // emphasis and warnings
export const ARENA = 0xf9ebdc, ARENA_CSS = "#F9EBDC";        // text on dark, paper
export const VERDEMAR = 0xa6dad5, VERDEMAR_CSS = "#A6DAD5";
export const TURQUESA = 0x018ea1, TURQUESA_CSS = "#018EA1";  // focus and interaction
export const TURQUESA_HONDA_CSS = "#017C8D";                 // actions
export const PIEDRA_CSS = "#C4B5A6";                         // soft text
export const BRONCE_CSS = "#3A332D";                         // lines
export const GRANA_CSS = "#D33440";                          // errors
export const HOJA_CSS = "#8FC46B";                           // all good
export const VERDE_AGENTE = 0x14897a, VERDE_AGENTE_CSS = "#14897a"; // every sign of an AI
