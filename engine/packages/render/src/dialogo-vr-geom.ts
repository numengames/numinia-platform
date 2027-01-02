// dialogo-vr-geom — the conversation panel of the headset as pure numbers (no three.js; tested in node: test/dialogo-vr-asa.test.ts).
// C5 of the floating screens: the panel is movable by the shared handle (`asa`, painted by vr-pintura.ts `pintarAsa`) in a strip on its top,
// and it is placed in front of you only the first time it opens in a conversation: once you moved it, the next lines stay where you put them.

/** The canvas: the old 1024 × 680 panel pushed down by the handle's strip. */
export const DIALOGO_VR = { w: 1024, h: 864, asaAlto: 84, fila0: 504, filaAlto: 62, ancho: 1.15, maxOpciones: 4, pieY: 764, pieAlto: 100 } as const;

/** The footer under the answers (its own strip, never over an answer: with four answers the old hint was drawn on top of the fourth).
 * Two lines apart on purpose: what CONFIRMS (an answer marked in gold + trigger or A/X) and what LEAVES (B). `elegir` names the marked
 * answer when there is one; with none marked it says how to mark one. Pure, tested in node. */
export function piePistas(es: boolean, marcada: string | null): { elegir: string; salir: string } {
  const m = marcada ? marcada.slice(0, 28) : "";
  return es
    ? { elegir: m ? `Gatillo o A/X: elegir «${m}»` : "Apunta a una respuesta (o palanca derecha) y pulsa gatillo o A/X", salir: "B: salir sin responder" }
    : { elegir: m ? `Trigger or A/X: choose "${m}"` : "Point at an answer (or right stick), then trigger or A/X", salir: "B: leave without answering" };
}
/** A/X with no answer marked: what the note says (A/X does not jump while a conversation is open). */
export const notaSinMarcar = (es: boolean): string => (es ? "Marca una respuesta con el rayo o la palanca; B sale" : "Mark an answer with the ray or the stick; B leaves");
/** The handle's row id: it can never be an answer (answers are rows 1..4). */
export const ID_ASA_DIALOGO = 9;
/** Where the panel is put when a conversation opens: metres in front of the eyes and metres below them. */
export const DIALOGO_NACE = { dist: 1.15, abajo: 0.12 } as const;

export type RectDialogo = { x: number; y: number; w: number; h: number };
/** The handle's box on the canvas: the whole strip on top (its lit frame may reach 28 px beyond each side, still inside the canvas). */
export function cajaAsaDialogo(): RectDialogo { return { x: 48, y: 0, w: DIALOGO_VR.w - 96, h: DIALOGO_VR.asaAlto }; }

/** The row under a canvas y (px, 0 at the top) of a panel with `n` answers: the handle, an answer (1..n) or 0. */
export function filaDialogo(yPx: number, n: number): number {
  if (yPx < DIALOGO_VR.asaAlto) return ID_ASA_DIALOGO;
  if (yPx < DIALOGO_VR.fila0) return 0;
  const k = Math.floor((yPx - DIALOGO_VR.fila0) / DIALOGO_VR.filaAlto) + 1;
  return k >= 1 && k <= Math.min(n, DIALOGO_VR.maxOpciones) ? k : 0;
}
/** The canvas y (px) of the middle of answer `k` (1-based). */
export function yMedioOpcion(k: number): number { return DIALOGO_VR.fila0 + (k - 1) * DIALOGO_VR.filaAlto + (DIALOGO_VR.filaAlto - 8) / 2; }
/** Height of the plane in metres (the canvas keeps its proportions). */
export const alturaDialogoM = (): number => (DIALOGO_VR.ancho * DIALOGO_VR.h) / DIALOGO_VR.w;

/** When is the panel placed in front of the eyes? Only when a conversation OPENS (nothing was shown before) inside a session. The next lines of the same
 * conversation replace the text in place; if the player moved the panel it stays there until the conversation closes. */
export function crearSitioDialogo() {
  let abierto = false, movidas = 0;
  return {
    /** The page shows (`hay`) or closes a conversation. Returns true when the panel must be put in front of the eyes NOW. */
    muestra(hay: boolean, sesion: boolean): boolean {
      const abre = hay && !abierto;
      abierto = hay;
      if (!hay) movidas = 0;
      return abre && sesion;
    },
    /** A hand moved the panel (counted so a check can tell it was moved). */
    mover(): void { movidas++; },
    get abierto() { return abierto; },
    get movidas() { return movidas; },
  };
}
