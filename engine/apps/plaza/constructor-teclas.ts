// The builder's keys: which action each one is, and the page listeners that run them (capture: the builder goes first
// and stops there; text fields keep theirs).
import type { Eje } from "../../packages/render/src/index.ts";
import type { Builder, Herr, Res } from "./constructor-tipos.ts";
import { esEntrada } from "./constructor-puro.ts";
import { teclas } from "./teclas.ts"; // keymap v1: B builds (Yours or Default)
import { hayAlgoAbierto } from "./cerrar.ts";

export type CtxTeclas = {
  c: Pick<Builder, "deshacer" | "rehacer" | "fijar"> & { estado: Pick<Builder["estado"], "puede" | "modo"> };
  panel: HTMLElement; abierto(): boolean; abrir(si: boolean): void; responder(r: Res): void;
  /** Ctrl held = drag free of the steps. */
  ponerCtrl(v: boolean): void;
  eje(): Eje | null; elegirEje(e: Eje | null): void; elegirModo(m: Herr): Res | void; cambiarEspacio(): void;
  escape(): void; duplicar(): Res; borrarSeleccion(): Res; encuadrar(): Res;
};

export function accionDeTecla(e: KeyboardEvent, ctx: CtxTeclas): (() => Res | void) | null {
  const { c, panel, escape, elegirModo, elegirEje, cambiarEspacio, duplicar, borrarSeleccion, encuadrar } = ctx;
  const k = e.code, mod = e.ctrlKey || e.metaKey;
  if (mod && k === "KeyZ") return () => (e.shiftKey ? c.rehacer() : c.deshacer());
  if (mod && k === "KeyY") return () => c.rehacer();
  if (k === "KeyD" && (mod || e.shiftKey)) return () => duplicar();
  if (mod || e.altKey) return null;
  const conGizmo = c.estado.modo === "mover" || c.estado.modo === "girar" || c.estado.modo === "escalar";
  switch (k) {
    // a panel, card, dialog or the tooltip on top owns Escape; the builder waits its turn (this listener runs before the tooltip's)
    case "Escape": return hayAlgoAbierto(panel) || document.querySelector?.('.tip-motor[data-visible="true"]') ? null : () => escape();
    case "Digit1": case "Numpad1": return () => elegirModo("coger");
    case "Digit2": case "Numpad2": case "KeyG": return () => elegirModo("mover");
    case "Digit3": case "Numpad3": case "KeyR": return () => elegirModo("girar");
    case "Digit4": case "Numpad4": return () => elegirModo("escalar");
    case "KeyX": case "KeyY": case "KeyZ": { const a = k.slice(3) as Eje; return conGizmo ? () => elegirEje(ctx.eje() === a ? null : a) : null; }
    case "KeyT": return () => cambiarEspacio();
    case "Delete": case "Backspace": return () => borrarSeleccion();
    case "KeyP": return () => c.fijar();
    case "KeyF": return () => encuadrar();
  }
  return null;
}

export function escucharTeclas(ctx: CtxTeclas): void {
  const { c, abierto, abrir, responder } = ctx;
  addEventListener("keydown", (e) => {
    if (e.target instanceof Element && e.target.closest("#cerradura-teclado")) return;
    if (e.code === "ControlLeft" || e.code === "ControlRight") { ctx.ponerCtrl(true); return; }
    if (esEntrada(e.target) || (e.target instanceof Element && e.target.closest("#lista-biblioteca, #lista-colocados, #lista-cable"))) return;
    if (!c.estado.puede && (!teclas.es(e, "construir") || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]:not(#construir-acceso), #libro:not([hidden]), #cerradura-teclado:not([hidden])"))) return;
    if (teclas.es(e, "construir")) { // keymap v1: B builds (Yours or Default); Tab is People now
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) abrir(!abierto());
      return;
    }
    if (!abierto()) return;
    const accion = accionDeTecla(e, ctx);
    if (!accion) return;
    e.preventDefault(); e.stopPropagation(); // G does not wave, D does not walk, Backspace does not go back
    if (e.repeat) return;
    const r = accion();
    if (r) responder(r);
  }, { capture: true });
  addEventListener("keyup", (e) => { if ((e.code === "ControlLeft" || e.code === "ControlRight")) ctx.ponerCtrl(false); }, { capture: true });
  addEventListener("blur", () => ctx.ponerCtrl(false));
}
