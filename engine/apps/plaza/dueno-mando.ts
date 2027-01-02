// A08-M1: the gamepad has one owner at a time, decided in ONE place from ONE reading. While a pad is there, each tick reads it
// once, asks who owns it (mando.ts says: fijarReparto), and only then lets the readers act on that same sample — so what one of
// them opens or closes cannot change what the same press means to the next. While a menu or the movement wheel owns the pad,
// everybody else sees it at rest, and a button held meanwhile is spent: it stays up for them until it is let go and pressed
// again. In a headset nothing says «menu», so the pad passes as it is. Without a pad nothing ticks.
// Presence checks and idle detection read the pads themselves (render/src/mandos-leer.ts): they act on nothing.
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import type { Accion, Modo } from "../../packages/client/src/mando.ts";

export type Dueno = "mundo" | "menu" | "rueda";
export type Reparto = {
  dueno: Dueno;
  /** A headset presents: nothing is filtered or spent. */
  visor?: boolean;
  modo: Modo;
  /** The panel the pad walks, when a menu owns it. */
  raiz: HTMLElement | null;
  /** World actions whose button belongs to somebody else in this sample (fishing). */
  cede: readonly Accion[];
};
export type Muestra = Reparto & {
  pads: (Gamepad | null)[];
  /** The first pad that is there. */
  pad: Gamepad | null;
  /** Its buttons as they are (unfiltered). */
  botones: readonly boolean[];
  /** Buttons already spent on a menu or the wheel and still held. */
  gastados: ReadonlySet<number>;
};

const CADA_MS = 16; // about one reading per drawn frame; a timer, because a headset session stops the window's frames
const LIBRE: Reparto = { dueno: "mundo", modo: "mundo", raiz: null, cede: [] };
const SUELTO = { pressed: false, touched: false, value: 0 };
const oyentes: ((m: Muestra) => void)[] = [];
const gastados = new Set<number>();
let repartir = (): Reparto => LIBRE;
let actual: Muestra | null = null, reloj: ReturnType<typeof setInterval> | 0 = 0;

/** Who says who owns the pad; asked once per reading. */
export function fijarReparto(f: () => Reparto): void { repartir = f; }
/** Act on each reading. The last one before the clock stops has no pad: let go of everything then. */
export function alMuestrear(f: (m: Muestra) => void): void { oyentes.push(f); }

/** A still copy: every reader of one sample sees the same buttons, whatever the browser does to its object meanwhile. */
const foto = (g: Gamepad | null): Gamepad | null => g && ({
  id: g.id, index: g.index, connected: g.connected, mapping: g.mapping, axes: [...g.axes],
  buttons: Array.from(g.buttons, (b) => ({ pressed: b.pressed, touched: b.touched, value: b.value })),
}) as unknown as Gamepad;

function muestrear(): void {
  const pads = leerPads().map(foto), pad = pads.find((g) => g?.connected) ?? null;
  const r = pad ? repartir() : LIBRE, botones = pad ? pad.buttons.map((b) => b.pressed) : [];
  if (!pad || r.visor) gastados.clear();
  else {
    for (const i of gastados) if (!botones[i]) gastados.delete(i);
    if (r.dueno !== "mundo") botones.forEach((p, i) => { if (p) gastados.add(i); });
  }
  actual = { ...r, pads, pad, botones, gastados: new Set(gastados) };
  for (const f of oyentes) f(actual);
  if (!pad && reloj) { clearInterval(reloj); reloj = 0; }
}
const hayMando = (): boolean => leerPads().some((g) => g?.connected);
function arrancar(): void {
  if (reloj) return;
  reloj = setInterval(muestrear, CADA_MS); // runs hidden: controller input, not a repaint
  muestrear();
}
if (typeof addEventListener === "function") {
  addEventListener("gamepadconnected", arrancar);
  addEventListener("gamepaddisconnected", () => { if (reloj) muestrear(); }); // at once: nothing stays held
  if (hayMando()) arrancar(); // pressed while the page was loading
}

/** The pads as `quien` may see them, from the latest sample. */
export function mandos(quien: "mundo" | "rueda" = "mundo"): (Gamepad | null)[] {
  if (!reloj) { if (!hayMando()) return leerPads(); arrancar(); }
  const m = actual!;
  const suyo = m.dueno !== "mundo" && quien === m.dueno, callado = m.dueno !== "mundo" && !suyo;
  if (suyo || (!callado && !m.gastados.size)) return m.pads;
  return m.pads.map((g) => g && ({
    id: g.id, index: g.index, connected: g.connected, mapping: g.mapping,
    axes: callado ? g.axes.map(() => 0) : g.axes,
    buttons: g.buttons.map((b, i) => (callado || m.gastados.has(i) ? SUELTO : b)),
  }) as unknown as Gamepad);
}
