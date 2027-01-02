// tarjeta-vr-geom — the help/quest card of the headset (what you are doing + the controls) as pure numbers (no three.js; tested in node:
// test/tarjeta-vr-asa.test.ts). C6 of the floating screens: the card is movable by the shared handle (`asa`, painted by vr-pintura.ts
// `pintarAsa`) in a strip on its top; the text lives below the strip, where it always was.

/** The canvas: the old 640 × 400 card pushed down by the handle's strip (84 px = the shared handle's design height). */
export const TARJETA_VR = { w: 640, h: 484, asaAlto: 84, ancho: 0.72 } as const;
/** The handle's row id: the card has no other row. */
export const ID_ASA_TARJETA = 8;
/** Where the card is born in the rig (metres, rig-local) and how it is turned (radians about the vertical axis): left of the line of sight, as always. */
export const TARJETA_NACE = { x: -0.55, y: 1.35, z: -1.0, giro: 0.45 } as const;
/** The «Salir de VR» / comfort button hangs under the card: its centre, in metres below the card's centre (the card got taller by the strip). */
export const TARJETA_BOTON_Y = -0.357;

export type RectTarjeta = { x: number; y: number; w: number; h: number };
/** The handle's box on the canvas: the whole strip on top (its lit frame may reach 28 px beyond each side, still inside the canvas). */
export function cajaAsaTarjeta(): RectTarjeta { return { x: 48, y: 0, w: TARJETA_VR.w - 96, h: TARJETA_VR.asaAlto }; }
/** The row under a canvas y (px, 0 at the top): the handle or 0. */
export function filaTarjeta(yPx: number): number { return yPx >= 0 && yPx < TARJETA_VR.asaAlto ? ID_ASA_TARJETA : 0; }
/** Height of the plane in metres (the canvas keeps its proportions). */
export const alturaTarjetaM = (): number => (TARJETA_VR.ancho * TARJETA_VR.h) / TARJETA_VR.w;
