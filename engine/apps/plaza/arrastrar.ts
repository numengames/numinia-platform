// arrastrar: a window moves anywhere on the screen by its title bar, so it never covers what you want to see. Where a window sits
// comes from three layers (packages/feature/src/sitios.ts): the engine's (centred), the world's (the owner fixed it for everyone in
// that world: apps/plaza/capa-mundo.ts) and the player's (dragged here, kept on this device in localStorage `numinia.panel.<id>`);
// the player's wins, then the world's. A spot is kept as FRACTIONS of the room left around the window ({fx, fy}), so it means the
// same on a 1280 and a 2560 screen; an older `{x, y}` in px is read and rewritten as fractions the next time the window opens.
// A window dropped partly outside the screen settles at the nearest spot that keeps it whole (a fraction is 0..1). A double click on the bar drops the player's spot: the window goes to the world's, or to the middle. Buttons inside the bar keep
// working (a press on a button never starts a drag). At least `ASA` px of the window always stays inside the screen, so its bar can
// be grabbed again after a resize. When the world's layer changes while a window is open, it moves at once (unless it has a spot of
// the player's).
//
//   dentroDeVentana(x, y, caja, ventana, franja)   where a window at (x, y) ends up once kept inside the screen; its bar stays above the action bar's strip `franja` (pure, for tests)
//   franjaDeLaBarra()                      the bottom strip the action bar takes (measured by sitio-marcos.ts), 0 while it is hidden
//   leerGuardado(raw, caja, ventana)       what localStorage holds → the player's spot (fractions) and whether it was the old px form (pure)
//   sitioEnEfecto(jugador, mundo)          which layer decides, and its spot (pure; «Edit interface» says it to the player)
//   sitioDelJugador(id, caja, ventana) / guardarSitioJugador(id, sitio) / quitarSitioJugador(id) / quitarSitiosJugador(ids)
//                                          the player's layer from outside a window («Edit interface»: Mover, Volver, Restablecer); every change tells the
//                                          open windows (they move at once) and whoever listens with alCambiarSitioJugador(fn)
//   hacerArrastrable(caja, asa, clave)     wires the drag (`asa` = one handle or a list of them: the conversation box is grabbed by its name and by its quest head);
//                                          `recolocar()` puts the window at its spot (call on open, once it is shown); the optional last argument runs after every `recolocar()`
//                                          (a box that follows someone starts following again when the player's spot is dropped)
import { aFraccion, aPixeles } from "../../packages/feature/src/sitios.ts";
import type { SitioPanel } from "../../packages/feature/src/sitios.ts";
import { alCambiarCapaMundo, capaMundo } from "./capa-mundo.ts";
import { ventanas } from "./ventanas.ts";

export const ASA = 48;
export const PREFIJO_CLAVE = "numinia.panel.";

/** `franja`: px at the bottom of the screen that belong to the action bar; a window's bar never goes down into them (the window itself may pass under the bar). */
export function dentroDeVentana(x: number, y: number, caja: { w: number; h: number }, ventana: { w: number; h: number }, franja = 0): { x: number; y: number } {
  const minX = Math.min(0, ventana.w - caja.w), maxX = Math.max(0, ventana.w - Math.min(caja.w, ASA * 2));
  const maxY = Math.max(0, ventana.h - ASA - franja);
  return { x: Math.round(Math.min(Math.max(x, minX), maxX)), y: Math.round(Math.min(Math.max(y, 0), maxY)) };
}

/** The bottom strip the action bar takes on a computer: what sitio-marcos.ts measured for it (height + 12 of air) plus its 16 px offset; 0 while it is hidden. */
export function franjaDeLaBarra(raiz: { style: { getPropertyValue(n: string): string } } | undefined = typeof document === "undefined" ? undefined : document.documentElement): number {
  const h = parseFloat(raiz?.style?.getPropertyValue("--sitio-hud-acciones") ?? "");
  return Number.isFinite(h) && h > 0 ? Math.round(h) + 16 : 0;
}

const finito = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** What the device holds for a window: `{fx, fy}` (fractions, clamped to 0..1) or the older `{x, y}` in px (converted with the window's real
 *  size; `viejo` = it should be rewritten). Anything else (bad JSON, other shapes, NaN) is no spot at all. */
export function leerGuardado(raw: string | null, caja: { w: number; h: number }, ventana: { w: number; h: number }): { sitio: SitioPanel; viejo: boolean } | null {
  let v: { fx?: unknown; fy?: unknown; x?: unknown; y?: unknown } | null;
  try { v = JSON.parse(raw ?? "null") as typeof v; } catch { return null; }
  if (!v || typeof v !== "object") return null;
  if (finito(v.fx) && finito(v.fy)) return { sitio: { fx: Math.min(1, Math.max(0, v.fx)), fy: Math.min(1, Math.max(0, v.fy)) }, viejo: false };
  if (finito(v.x) && finito(v.y)) return { sitio: aFraccion(v.x, v.y, caja, ventana), viejo: true };
  return null;
}

export type CapaDelSitio = "jugador" | "mundo" | "motor";
/** The layer in effect for a window: the player's spot, else the world's, else none (the engine's own: centred by the CSS). */
export function sitioEnEfecto(jugador?: SitioPanel | null, mundo?: SitioPanel | null): { capa: CapaDelSitio; sitio: SitioPanel | null } {
  if (jugador) return { capa: "jugador", sitio: jugador };
  if (mundo) return { capa: "mundo", sitio: mundo };
  return { capa: "motor", sitio: null };
}

const oyentesSitios: Array<() => void> = [];
const avisarSitios = (): void => { for (const fn of [...oyentesSitios]) { try { fn(); } catch { /* a listener never breaks the others */ } } };
/** Be told when the player's spot of ANY window changes (dragged, kept, dropped, reset); returns the way to stop. */
export function alCambiarSitioJugador(fn: () => void): () => void {
  oyentesSitios.push(fn);
  return () => { const i = oyentesSitios.indexOf(fn); if (i >= 0) oyentesSitios.splice(i, 1); };
}
const claveDe = (id: string): string => PREFIJO_CLAVE + id;
/** The player's spot for window `id` (fractions) or null; reads only, never rewrites. */
export function sitioDelJugador(id: string, caja: { w: number; h: number }, ventana: { w: number; h: number }): SitioPanel | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(claveDe(id)); } catch { /* private mode */ }
  return leerGuardado(raw, caja, ventana)?.sitio ?? null;
}
/** Keeps the player's spot (clamped to 0..1) and moves the open windows to it. */
export function guardarSitioJugador(id: string, s: SitioPanel): void {
  const limpio = { fx: Math.min(1, Math.max(0, s.fx)), fy: Math.min(1, Math.max(0, s.fy)) };
  try { localStorage.setItem(claveDe(id), JSON.stringify(limpio)); } catch { /* private mode: it moves, it is not kept */ }
  avisarSitios();
}
/** Drops the player's spot of one window: the world's comes back, or the middle. */
export function quitarSitioJugador(id: string): void {
  try { localStorage.removeItem(claveDe(id)); } catch { /* nothing kept */ }
  avisarSitios();
}
/** Drops every spot the player kept: the ones listed and any other `numinia.panel.*` the device holds. Returns how many keys went. */
export function quitarSitiosJugador(ids: readonly string[] = []): number {
  const claves = new Set(ids.map(claveDe));
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIJO_CLAVE)) claves.add(k); } } catch { /* a store that cannot be listed: only the ids */ }
  let n = 0;
  for (const k of claves) { try { if (localStorage.getItem(k) !== null) { localStorage.removeItem(k); n++; } } catch { /* nothing kept */ } }
  avisarSitios();
  return n;
}

export function hacerArrastrable(caja: HTMLElement, asa: HTMLElement | readonly HTMLElement[], clave: string, activo: () => boolean = () => true, alRecolocar?: () => void): { recolocar(alAbrir?: boolean, alCentro?: boolean): void; centrar(): void } {
  const id = clave.startsWith(PREFIJO_CLAVE) ? clave.slice(PREFIJO_CLAVE.length) : clave;
  const vista = (): { w: number; h: number } => ({ w: innerWidth, h: innerHeight });
  const tamano = (): { w: number; h: number } => ({ w: caja.offsetWidth, h: caja.offsetHeight });
  const visible = (): boolean => caja.getClientRects().length > 0;
  // `important` on purpose: the house frame and the book fix their place with !important rules (centred); a spot has to win over them
  const poner = (x: number, y: number): void => {
    const p = dentroDeVentana(x, y, tamano(), vista(), activo() ? franjaDeLaBarra() : 0);
    caja.style.setProperty("inset", `${p.y}px auto auto ${p.x}px`, "important");
    caja.style.setProperty("margin", "0", "important");
    caja.style.setProperty("transform", "none", "important");
    caja.classList.add("movido");
  };
  const centrar = (): void => {
    for (const k of ["inset", "margin", "transform"]) caja.style.removeProperty(k);
    caja.classList.remove("movido");
  };
  const escribir = (s: SitioPanel): void => { try { localStorage.setItem(clave, JSON.stringify(s)); } catch { /* private mode: it moves, it is not kept */ } };
  let propio = false; // this window's own change: the others and «Edit interface» hear it, this one is already where it should be
  const decir = (): void => { propio = true; try { avisarSitios(); } finally { propio = false; } };
  const guardar = (s: SitioPanel): void => { escribir(s); decir(); };
  const olvidar = (): void => { try { localStorage.removeItem(clave); } catch { /* nothing kept */ } decir(); };
  const guardado = (): SitioPanel | null => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(clave); } catch { /* private mode */ }
    const g = leerGuardado(raw, tamano(), vista());
    if (g?.viejo) escribir(g.sitio); // the old px form becomes fractions
    return g?.sitio ?? null;
  };
  let pid = -1, dx = 0, dy = 0, movio = false; // movio: the pointer really moved in this drag (a plain click on the bar keeps nothing)
  const soltar = (e: PointerEvent): void => {
    if (e.pointerId !== pid) return;
    pid = -1; caja.classList.remove("arrastrando");
    if (!movio || !caja.classList.contains("movido")) return;
    const r = caja.getBoundingClientRect();
    const s = aFraccion(Math.round(r.left), Math.round(r.top), { w: r.width, h: r.height }, vista());
    guardar(s);
    const p = aPixeles(s, tamano(), vista()); // what is kept is what you see: a window let go half outside comes inside the room it has
    poner(p.x, p.y);
  };
  // the player's spot first, then the world's (capa-mundo.ts), else the middle
  let hueco: { x: number; y: number } | null = null; // where a window with no kept spot was put when it opened (it stays there while others move)
  const recolocar = (alAbrir = false, alCentro = false): void => { // alCentro: with no kept spot, stay in the middle over the open windows
    const { sitio } = sitioEnEfecto(activo() ? guardado() : null, activo() ? capaMundo().paneles[id] : null);
    if (!sitio) { // no spot kept: the middle, or beside the windows already open so their title bars stay in sight (ventanas.ts elegirHueco)
      centrar();
      if (activo() && alAbrir) {
        const r = caja.getBoundingClientRect(), centro = { x: r.left, y: r.top }, otras = ventanas.ocupadas(id).length;
        hueco = null;
        if (alCentro) { alRecolocar?.(); return; }
        // a lazy chunk: it is fetched with the first window and decides from the second on (the window shows in the middle for a moment until it arrives)
        void import("./ventanas-hueco.ts").then((m) => { if (otras && visible()) m.colocarVentana({ caja, centro, tamano, vista, franja: franjaDeLaBarra, ocupadas: () => ventanas.ocupadas(id), poner, visible, guardar: (h) => { hueco = h; }, actual: () => hueco }); }).catch(() => null);
      } else if (activo() && hueco) poner(hueco.x, hueco.y);
    } else { const p = aPixeles(sitio, tamano(), vista()); poner(p.x, p.y); }
    alRecolocar?.();
  };
  const asas: HTMLElement[] = ([] as HTMLElement[]).concat(asa as HTMLElement | HTMLElement[]);
  for (const a of asas) {
    a.classList.add("asa-arrastre");
    a.addEventListener("pointerdown", (e) => {
      if (!activo() || e.button !== 0 || (e.target as Element).closest?.("button, a, input, select, textarea")) return;
      const r = caja.getBoundingClientRect();
      pid = e.pointerId; dx = e.clientX - r.left; dy = e.clientY - r.top; movio = false;
      try { a.setPointerCapture(pid); } catch { /* an old browser: the drag still follows while the pointer stays on the bar */ }
      caja.classList.add("arrastrando");
      e.preventDefault();
    });
    a.addEventListener("pointermove", (e) => { if (e.pointerId === pid) { movio = true; poner(e.clientX - dx, e.clientY - dy); } });
    a.addEventListener("pointerup", soltar); a.addEventListener("pointercancel", soltar);
    a.addEventListener("dblclick", (e) => {
      if (!activo() || (e.target as Element).closest?.("button, a, input, select, textarea")) return;
      olvidar(); recolocar();
    });
  }
  addEventListener("resize", () => { if (visible() && caja.classList.contains("movido") && pid < 0) recolocar(); });
  alCambiarCapaMundo(() => { if (visible() && pid < 0) recolocar(); });
  alCambiarSitioJugador(() => { if (!propio && visible() && pid < 0) recolocar(); }); // «Edit interface» changed a spot from outside
  return { recolocar, centrar };
}
