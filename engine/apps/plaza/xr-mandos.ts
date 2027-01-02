// The VR panel's controls sheet («mandos»): what each button does in VR, as the panel shows it when you enter.
// Every line must match the bindings in packages/render/src/vr.ts (update()) and manos.ts (pinch walk, grip, trigger):
//   · A/X jump (or choose an answer in a dialogue) · B on the right hand: closes the menu, else leaves the dialogue
//   · Y on the left hand: opens or closes the menu (the same as «Menú» on the watch)
//   · tracked hands only: pinch and hold in the air walks; both wrists flicked up together jumps (manos.ts, salto-manos.ts)
//   · a controller's stick clicked and held 0.5 s on the hand that carries something lets it go (manos.ts SOLTAR_PULSAR_MS); the
//     Bolsa row «Soltar» does it too (hands have no stick)
//   · a click of either stick is the dash (VRA1: only where the world has the dash piece on, the same request as the T key); the right
//     stick up/down climbs and descends while the server has you flying (vr-mandos.ts `direccionVuelo`), and held down on the floor for
//     0.6 s it lands (vr-aterrizar.ts); this sheet comes back from the wrist menu › VR settings › Controls; the whole scheme as a table is
//     packages/render/src/vr-mandos-tabla.ts and docs/extender/vr-mandos.md. The gestures live in the wrist menu (People ›
//     Gestures): a visible row explains itself, so the sheet lists only the controls nothing on screen shows.
//   · the trigger uses what the ray points at; the grip or a pinch takes what the hand touches, or (free hand next to the hand
//     that carries something) passes it over: packages/render/src/manos.ts `llevable` / CERCA_CAMBIO_M
// The sheet holds 8 lines and 10 rows (test/xr-mandos.test.ts): a line added here is a row taken from another.
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import type { Idioma } from "../../packages/feature/src/idioma.ts";
// Kept in its own file (no three.js, no view) so test/xr-mandos.test.ts can read the exact words.
const T = (en: string, es: string): readonly [string, string] => [en, es];
const TABLA: readonly (readonly [string, string])[] = [
  T("Controls (Y: open/close menu)", "Mandos (Y: abre o cierra el menú)"),
  T("Left: walk, edge held: run · right: turn, flying: up/down (down on floor: land)", "Izq: andar, borde: correr · der: girar, volando: subir/bajar; suelo abajo aterriza"),
  T("Trigger: talk / use what you point at", "Gatillo: hablar / usar lo que apuntas"),
  T("Grip or pinch: pick up or pass to the other hand · stick click: dash, held: drop", "Agarre o pellizco: coger o pasar de mano · clic palanca: impulso (mantén: soltar)"),
  T("Rod: flick wrist, tug · Darts: grip, throw", "Caña: muñeca, tirón · Dardos: agarre, tiro"),
  T("A or X: jump · B: close menu or dialogue", "A o X: saltar · B: cerrar menú o diálogo"),
  T("Hands: pinch and point · 2 up, jump", "Manos: pellizca y apunta · 2 arriba, salta"),
  T("Exit: the button below, press twice", "Salir: el botón de abajo, pulsa dos veces"),
];
// Movement help for the entry in use (the wrist menu › Settings › «Movement help», and the first-time guide: guia-vr.ts).
// The sheet above stays at 8 lines; this is a separate text, chosen by what the person holds NOW (hands or controllers) and, for
// hands, by the setting controles.gestoAndarVR (pinch and point, row, or swing the arms). Only what the bindings do: bare hands have no turn,
// run or dash (docs/extender/vr-mandos.md; packages/render/src/vr.ts, manos.ts, salto-manos.ts, remo.ts).
export type EntradaVR = "manos" | "mandos" | "desconocida";
export type GestoVR = "apuntar" | "remar" | "brazos";
const AYUDA: Record<"manos-apuntar" | "manos-remar" | "manos-brazos" | "mandos" | "desconocida", readonly (readonly [string, string])[]> = {
  "manos-apuntar": [
    T("Hands · Point", "Manos · Apuntar"),
    T("Walk: pinch, hold, point where to go", "Andar: pellizca, mantén y apunta adonde ir"),
    T("Jump: flick both wrists up together", "Saltar: sube las dos muñecas a la vez"),
  ],
  "manos-remar": [
    T("Hands · Row", "Manos · Remar"),
    T("Walk: pinch and pull the hand back", "Andar: pellizca y echa la mano atrás"),
    T("Brake: push the pinched hand forward", "Frenar: empuja adelante la mano pellizcada"),
    T("Jump: flick both wrists up together", "Saltar: sube las dos muñecas a la vez"),
  ],
  "manos-brazos": [
    T("Hands · Swing arms", "Manos · Mover los brazos"),
    T("Walk: swing both arms, look where to go", "Andar: mueve los dos brazos y mira adonde ir"),
    T("Stop: keep your arms still", "Parar: deja los brazos quietos"),
    T("Jump: flick both wrists up together", "Saltar: sube las dos muñecas a la vez"),
  ],
  mandos: [
    T("Controllers", "Mandos"),
    T("Walk: left stick, edge held: run", "Andar: palanca izq., al borde: correr"),
    T("Turn: right stick", "Girar: palanca der."),
    T("Jump: A or X", "Saltar: A o X"),
  ],
  desconocida: [
    T("Movement", "Movimiento"),
    T("Hands: pinch and point (or row)", "Manos: pellizca y apunta (o rema)"),
    T("Controllers: left stick walks", "Mandos: la palanca izq. anda"),
  ],
};
/** The help lines for what you hold now. `gesto` only matters with hands. Read at each call: a change of entry shows at once. */
export const lineasMovimiento = (entrada: EntradaVR, gesto: GestoVR, idioma: Idioma = idiomaActivo()): string[] => {
  const clave = entrada === "manos" ? (`manos-${gesto}` as const) : entrada === "mandos" ? "mandos" : "desconocida";
  return AYUDA[clave].map(([en, es]) => (idioma === "es" ? es : en));
};
/** The sheet's lines in one language (default: the active one). */
export const lineasMandos = (idioma: Idioma = idiomaActivo()): string[] => TABLA.map(([en, es]) => (idioma === "es" ? es : en));
/** The same lines as an array whose items are read when asked (not at import), so a language change shows at the next read. */
export const LINEAS_MANDOS: readonly string[] = (() => {
  const a: string[] = [];
  TABLA.forEach(([en, es], i) => Object.defineProperty(a, i, { get: () => tx(en, es), enumerable: true }));
  return a;
})();
