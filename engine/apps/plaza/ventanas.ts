// ventanas: the window manager of the plaza. Several windows (the Bag, the book, the big map, Settings…) are open at the same
// time on a computer: opening one never closes another; the one you touch comes to the front; Escape closes only the one in front.
// On a phone a window is a sheet over the whole screen, so there only one is open at a time (`exclusiva`). Nothing here draws or
// runs per frame: it keeps the open windows in stacking order and writes one z-index per window when the order changes.
//
//   ventanas.registrar(v)            a window (paneles.ts, the book, Settings) says how to close itself and how to be stacked
//   ventanas.abrio(id, exclusiva?)   it opened: it goes to the front and the live region says which one (`exclusiva` closes the rest)
//   ventanas.turno(id)               it is about to open: the others of its `familia` close first (the sections of the book share one place)
//   ventanas.cerro(id)               it closed: the one below it is in front again
//   ventanas.alFrente(id)            a click or the keyboard reached it: it comes to the front
//   ventanas.frente() / .abiertas()  the front window / every open one, from the back to the front (for tests and agents)
//   (ventanas-hueco.ts)              where a window with no kept spot opens: the middle, or a nearby place that hides the open windows' title bars least (a lazy chunk)
//   ventanas.ocupadas(id)            the boxes of the other open windows (for elegirHueco)
//   ventanas.alEscape(e)             what Escape does: closes the front window unless something else owns that Escape (pure, kept for its test; the page goes through capas.ts)
import { RANGO, capa, sellar } from "./capas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** Windows stack from this z-index up (one step each, at most `MAX_VENTANAS`). Under the action bar (`BARRA_Z`, marco-casa.css) and the drag ghost (60). */
export const BASE_Z = 42;
export const MAX_VENTANAS = 16;
export type Caja = { x: number; y: number; w: number; h: number };

export type Ventana = {
  id: string;
  titulo(): string;
  abierta(): boolean;
  cerrar(): void;
  /** Its box on screen (for the placement of the next window). */
  caja?(): Caja;
  /** Called when the stacking changes: the z-index to write. */
  poner?(z: number): void;
  /** Something inside holds a half-done action and takes the Escape itself (the Bag's lifted object). */
  retiene?(): boolean;
  contiene?(n: unknown): boolean;
  /** Windows of one family share one place on screen: opening one closes the others (every section of the book). */
  familia?: string;
  /** The element, when there is one: a press or the focus inside it brings it to the front. */
  el?: { addEventListener(t: string, f: () => void, o?: boolean): void };
};

/** What the live region says when a window opens (the title is the window's own name). */
export function fraseAbierta(titulo: string): string {
  return tx(`${titulo} window opened`, `Ventana ${titulo} abierta`);
}

export function crearGestor(decirInicial: (t: string) => void = () => {}) {
  let decir = decirInicial;
  const reg: Ventana[] = [];
  let orden: string[] = [];    // open windows, back → front
  const sellos = new Map<string, number>(); // when each last came to the front (capas.ts orders windows with other layers by it)
  const de = (id: string): Ventana | undefined => reg.find((v) => v.id === id);
  const pintar = (): void => {
    orden.forEach((id, i) => de(id)?.poner?.(BASE_Z + Math.min(i, MAX_VENTANAS - 1)));
  };
  const g = {
    registrar(v: Ventana): void {
      const i = reg.findIndex((x) => x.id === v.id);
      if (i >= 0) reg[i] = v; else reg.push(v);
    },
    alDecir(fn: (t: string) => void): void { decir = fn; },
    /** Called BEFORE the window shows, so the one that closes gives its focus back and the new one takes it from there. */
    turno(id: string): void {
      const f = de(id)?.familia; if (!f) return;
      for (const o of [...orden]) if (o !== id && de(o)?.familia === f) de(o)?.cerrar();
    },
    abrio(id: string, exclusiva = false): void {
      const v = de(id); if (!v) return;
      g.turno(id);
      if (exclusiva) for (const o of [...orden]) if (o !== id) de(o)?.cerrar();
      const nueva = !orden.includes(id);
      orden = [...orden.filter((x) => x !== id), id]; sellos.set(id, sellar());
      pintar();
      if (nueva) decir(fraseAbierta(v.titulo()));
    },
    cerro(id: string): void { orden = orden.filter((x) => x !== id); pintar(); },
    alFrente(id: string): void {
      if (!orden.includes(id) || orden.at(-1) === id) return;
      orden = [...orden.filter((x) => x !== id), id]; sellos.set(id, sellar()); pintar();
    },
    sello(id: string): number { return orden.includes(id) ? sellos.get(id) ?? 0 : 0; },
    frente(): string | null { return orden.at(-1) ?? null; },
    /** The element of a window, when it gave one (mando.ts walks its controls). */
    elemento(id: string): HTMLElement | null { return (de(id)?.el as HTMLElement | undefined) ?? null; },
    abiertas(): string[] { return [...orden]; },
    cerrarTodas(): void { for (const id of [...orden]) de(id)?.cerrar(); },
    ocupadas(id: string): Caja[] { return orden.filter((x) => x !== id).flatMap((x) => { const c = de(x)?.caja?.(); return c ? [c] : []; }); },
    /** Escape: closes the front window and returns true, unless a modal dialog, a half-done action inside it or a text box outside every window owns the key (a box inside a window: Escape closes that window). */
    alEscape(e: { code: string; isComposing?: boolean; modalAbierto: boolean; escribiendo: boolean; objetivo: unknown }): boolean {
      if (e.code !== "Escape" || e.isComposing || e.modalAbierto) return false;
      let id = g.frente(), v = id ? de(id) : undefined;
      if (e.escribiendo && !(v?.contiene?.(e.objetivo))) { // typing in a box: Escape belongs to the window that box is in (even a back one), never to one you are not typing in
        id = orden.find((x) => de(x)?.contiene?.(e.objetivo)) ?? null; v = id ? de(id) : undefined;
        if (!v) return false;
      }
      if (!v || !v.abierta()) return false;
      if (v.retiene?.()) return false;
      v.cerrar();
      return true;
    },
  };
  return g;
}

/** The page's one manager. */
export const ventanas = crearGestor();

/** Wires a window into the page: a press or focus inside brings it to the front; it is one layer of capas.ts (Escape, back). */
export function registrarEnPagina(v: Ventana & { el: HTMLElement; idCapa?: string; atras?: () => void }): void {
  ventanas.registrar({ ...v, caja: () => { const r = v.el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, contiene: (n) => n instanceof Node && v.el.contains(n),
    poner: (z) => { v.el.style.setProperty("z-index", String(z)); } });
  const alFrente = (): void => { if (v.abierta()) ventanas.alFrente(v.id); };
  capa({ id: v.idCapa ?? `ventana:${v.id}`, rango: RANGO.panel, abierta: () => v.abierta(), sello: () => ventanas.sello(v.id), cede: () => !!v.retiene?.(),
    contiene: (n) => n instanceof Node && v.el.contains(n),
    // back with a half-done action inside: that action's own Escape undoes it
    cerrar: v.atras ?? (() => { if (v.retiene?.()) (v.el.querySelector("[data-esc-propio]") ?? v.el).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); else v.cerrar(); }) });
  v.el.addEventListener("pointerdown", alFrente, true); // capture: the panels stop the event for the world further down
  v.el.addEventListener("focusin", alFrente);
}
