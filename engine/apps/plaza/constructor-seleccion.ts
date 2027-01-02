// Selecting several with a rubber band over the empty world (mouse).
import { rectDesde, esCaja, idsEnRect, seleccionTrasBanda } from "./seleccion-caja.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Builder, Cam, Vista } from "./constructor-tipos.ts";

export type CtxBanda = {
  c: Pick<Builder, "estado" | "seleccionar" | "seleccionarVarios">; ed: Vista["editor"]; lienzo: HTMLCanvasElement;
  cam(): Cam | undefined; abierto(): boolean; decir(t: string): void;
  /** Something is following the pointer (grab mode or the library preview). */
  ocupado(): boolean;
  /** This press belongs to the band: the builder must not read it as a click. */
  noEsClic(): void;
  soltarHilos(): void;
};

export function montarBanda(ctx: CtxBanda): void {
  const { c, ed, lienzo, cam, abierto, decir } = ctx;
  // ---- lote4 + M22c: the rubber band — dragging on the empty world draws a rectangle; on release every thing whose centre
  // is inside is selected (Shift adds to the group, no Shift replaces it; a tap without drag clears, as ever). Claimed on `document` in the capture
  // phase so the camera's orbit and the gizmo never see this press. Mouse only: a finger on the empty world is the camera.
  let banda: { sumar: boolean; id: number; x0: number; y0: number; x: number; y: number; caja: HTMLDivElement } | null = null;
  document.addEventListener("pointerdown", (e) => {
    if (!abierto() || e.pointerType !== "mouse" || e.button !== 0 || e.target !== lienzo || banda || ctx.ocupado()) return;
    if (ed.estado().ejeBajo || ed.pick(e.clientX, e.clientY)) return; // a handle or a thing: its own click path
    e.stopPropagation(); e.preventDefault();
    const caja = document.createElement("div");
    caja.className = "banda-seleccion"; caja.setAttribute("aria-hidden", "true");
    caja.style.cssText = "position:fixed;z-index:50;pointer-events:none;border:2px solid var(--n-accion);outline:1px solid var(--n-accion-tinta);background:color-mix(in srgb,var(--n-accion) 14%,transparent);display:none";
    document.body.appendChild(caja);
    banda = { sumar: e.shiftKey, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, caja };
    ctx.noEsClic(); // this press is not a click
    cam()?.bloquear?.(true);
    try { lienzo.setPointerCapture(e.pointerId); } catch { /* window events still arrive */ }
  }, { capture: true });
  addEventListener("pointermove", (e) => {
    if (!banda || e.pointerId !== banda.id) return;
    banda.x = e.clientX; banda.y = e.clientY;
    const r = rectDesde({ x: banda.x0, y: banda.y0 }, banda);
    if (esCaja({ x: banda.x0, y: banda.y0 }, banda)) Object.assign(banda.caja.style, { display: "block", left: `${r.x0}px`, top: `${r.y0}px`, width: `${r.x1 - r.x0}px`, height: `${r.y1 - r.y0}px` });
  }, { capture: true });
  const finBanda = (e: PointerEvent) => {
    if (!banda || e.pointerId !== banda.id) return;
    const b = banda; banda = null;
    b.caja.remove(); cam()?.bloquear?.(false);
    try { lienzo.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (e.type === "pointercancel") return;
    ctx.soltarHilos();
    if (!esCaja({ x: b.x0, y: b.y0 }, { x: e.clientX, y: e.clientY })) { // a tap on the empty world: today's behaviour
      if (!b.sumar) { c.seleccionar(""); decir(tx("Nothing selected.", "Nada seleccionado.")); }
      return;
    }
    const r = rectDesde({ x: b.x0, y: b.y0 }, { x: e.clientX, y: e.clientY });
    const dentro = idsEnRect(ed.centros().map(([k, p]) => [k, ed.pantalla(p.x, p.y, p.z)] as const), r);
    if (!dentro.length) {
      if (b.sumar) return decir(tx("No object inside the rectangle.", "Ningún objeto dentro del rectángulo."));
      c.seleccionarVarios([]); return decir(tx("Nothing selected.", "Nada seleccionado."));
    }
    const ids = seleccionTrasBanda(c.estado.seleccionados, dentro, b.sumar);
    c.seleccionarVarios(ids);
    decir(tx(`${ids.length} ${ids.length === 1 ? "thing" : "things"} selected (drag on empty space; Shift adds). Moving, rotating and scaling take them all together.`, `${ids.length} ${ids.length === 1 ? "cosa seleccionada" : "cosas seleccionadas"} (arrastrar en el vacío; Mayús suma). Mover, girar y escalar los lleva a todos juntos.`));
  };
  addEventListener("pointerup", finBanda, { capture: true });
  addEventListener("pointercancel", finBanda, { capture: true });
}
