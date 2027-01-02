// enlaces (J4): «clic sobre cosas del mundo y abrir enlaces». A thing may carry an address (features/objetos: enlace,
// set from the inspector: apps/plaza/constructor.ts). Hovering it while playing turns the pointer into a hand (the
// affordance: this opens something); a click asks once («¿abrir https://…?», so nobody leaves the world by accident)
// and then opens it in a new tab (window.open, never this one: a world must not navigate itself away). Building mode,
// dragging the camera or a long press (orbit) never trigger it — interactuar.ts already filters those out; `pinchar`
// only runs on a true click release. Mirrors huecos.ts (U12): same shape, a different page module, no shared file.
import { tx } from "../../packages/feature/src/idioma.ts";
import { boton, parrafo, titulo } from "./piezas.ts";
// The page's own last check before a tab is opened (the server already refuses the others when the link is saved, features/objetos
// `motivoEnlace`). Shared with the screens, the video panel and the wired links.
import { enlaceAbrible } from "../../packages/relieve/src/direccion.ts";
export { enlaceAbrible };
type Objeto = { id: string; enlace?: unknown };
export type OpcionesEnlaces = {
  constructor: { objeto(id: string): Objeto | null };
  view: { renderer: { domElement: HTMLElement }; pickThing?(x: number, y: number): string | null };
  construyendo(): boolean; // build panel open or camera in build mode: no hover, no click-opens-link
  confirmar?(texto: string): boolean; // injectable for tests; default: a native dialog
  abrir?(url: string): void;         // injectable for tests; default: window.open(url, "_blank", "noopener")
  ahora?(): number;                  // injectable clock (ms) for tests; default: performance.now
};

/** The hover pick raycasts every placed thing (no BVH): measured 47 ms p50 on the Symposium world (275 meshes, 1.4 M tris), and the
 * browser delivers a pointermove every frame while the mouse moves — so it must never run while the camera is being turned (button
 * held, or pointer locked) and may spend at most ~1/PRESUPUESTO of the time: after a pick that took c ms, the next waits PRESUPUESTO·c. */
const PRESUPUESTO = 8;

const enlaceDe = (o: Objeto | null): string => { const s = String(o?.enlace ?? "").trim(); return s; };

/** What the confirm says: the whole address, and where it goes (the host), so nobody leaves the world by accident. */
export const preguntaEnlace = (url: string): string => tx("Open in a new tab?", "¿Abrir en una pestaña nueva?") + "\n" + url;

export function montarEnlaces(o: OpcionesEnlaces) {
  const abrirUrl = o.abrir ?? ((url: string) => { window.open(url, "_blank", "noopener"); });
  // Show the exact destination as text. Only a fresh press on Open may create a tab.
  const confirmar = (url: string): void => {
    if (o.confirmar) { if (o.confirmar(preguntaEnlace(url))) abrirUrl(url); return; }
    if (document.getElementById("enlace-confirmar")) return;
    const caja = document.createElement("dialog");
    caja.id = "enlace-confirmar"; caja.className = "aviso-sistema";
    const cab = titulo(tx("Open in a new tab?", "¿Abrir en una pestaña nueva?")), destino = parrafo(url);
    cab.id = "enlace-pregunta"; destino.id = "enlace-destino"; destino.dir = "ltr";
    caja.setAttribute("aria-labelledby", cab.id); caja.setAttribute("aria-describedby", destino.id);
    caja.addEventListener("close", () => caja.remove(), { once: true });
    caja.addEventListener("keydown", (e) => e.stopPropagation());
    caja.append(cab, destino, boton(tx("Cancel", "Cancelar"), { alPulsar: () => caja.close() }),
      boton(tx("Open", "Abrir"), { tipo: "primario", alPulsar: () => { caja.close(); abrirUrl(url); } }));
    document.body.append(caja); caja.showModal();
  };
  const lienzo = o.view.renderer.domElement;

  /** A click on a thing while playing: if it carries a link, confirm and open it. True = it was a link (claimed). */
  const pinchar = (key: string): boolean => {
    if (o.construyendo()) return false;
    const url = enlaceDe(o.constructor.objeto(key));
    if (!url) return false;
    if (!enlaceAbrible(url)) return true; // claimed (it is a link) but never opened: not https
    confirmar(url);
    return true; // claimed either way: a "no" to the confirm must not fall through to anything else
  };
  /** VR: window.confirm cannot be shown inside an immersive session, so the VR layer (xr.ts) asks with its own panel and calls `abrir` on «Abrir».
   * `tiene`/`url` say whether the ray is on a thing with an openable link; `abrir` is the same open as the click's, after the person's gesture. */
  const url = (key: string): string | null => { if (o.construyendo()) return null; const u = enlaceDe(o.constructor.objeto(key)); return u && enlaceAbrible(u) ? u : null; };

  // ---- the hand cursor: only while playing, only over a thing that actually opens something ----
  let encima = false, noAntesDe = 0;
  const ahora = o.ahora ?? (() => performance.now());
  const mover = (e: PointerEvent) => {
    if (o.construyendo()) { if (encima) { lienzo.style.cursor = ""; encima = false; } return; }
    if (e.buttons || (typeof document !== "undefined" && document.pointerLockElement)) return; // turning the camera: no hover work
    const t0 = ahora();
    if (t0 < noAntesDe) return;
    const k = o.view.pickThing?.(e.clientX, e.clientY);
    noAntesDe = ahora() + PRESUPUESTO * (ahora() - t0);
    const tiene = !!k && url(k) !== null;
    if (tiene !== encima) { lienzo.style.cursor = tiene ? "pointer" : ""; encima = tiene; }
  };
  lienzo.addEventListener("pointermove", mover);
  lienzo.addEventListener("pointerleave", () => { if (encima) { lienzo.style.cursor = ""; encima = false; } });

  return { pinchar, url, tiene: (key: string): boolean => url(key) !== null, abrir: (u: string): void => { if (enlaceAbrible(u)) abrirUrl(u); } };
}
