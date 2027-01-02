// dardos enlazados (E2) — the chooser the AR button opens in a world that has a link (apps/plaza/ar-elegir-logica.ts has the words and the
// decisions): two big buttons on the flat page, «Dardos de <the linked world> en tu pared» (first, with the focus) and «El mundo en tu mesa» (the miniature).
//   · The XR rule: `requestSession` must run inside the person's click, with nothing awaited before it. So everything slow happens BEFORE that
//     click, while the chooser is up: the link's chunk is loaded and the link connected (`enlace()` + `conectar()` the moment it opens), the Tower's
//     norms are read and accepted on THIS page (the same bubble the world uses, asked for the linked world's text), and only then the darts button
//     is a plain «go» whose click calls `jugarEnPared()` synchronously (which starts AR in that same call stack). In a headset there is no DOM in AR:
//     this is why it all happens before entering.
//   · The miniature button runs the page's own AR entry (`alMiniatura`) in its click, as ever. Choosing it, or closing the chooser, closes the link.
//   · Leaving AR (any way: the button, the headset's menu, the time limit) closes the link; losing the connection while in AR leaves AR.
import { el } from "./dom.ts";
import { RANGO } from "./capas.ts";
import { crearVentana } from "./ventana-base.ts";
import { vistaElegir, vistaSinDescarga, nombreDelEnlace, TITULO_ELEGIR, ROTULO_MESA, AYUDA_MESA, ROTULO_REINTENTAR, ROTULO_CANCELAR } from "./ar-elegir-logica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { EnlaceDardosPagina } from "./dardos-enlace.ts";
import type { montarCondiciones } from "./condiciones.ts";
import type { EnlaceDardos } from "../../features/dardos/enlace.ts";
import type { CondicionesMensaje } from "../../packages/net/src/index.ts";

export type OpcionesElegirAR = {
  /** the page's `__numinia.dardosEnlace` (vigente, enlace): the link object comes from `enlace()` (its chunk loads here, before any click that enters AR) */
  enlace: { vigente(): { enlace: EnlaceDardos | null }; enlace(): Promise<EnlaceDardosPagina | null>; agotado?(): boolean };
  /** the page's AR (to know whether it is on, and to leave it) */
  view: { ar: { state: string; jugando: boolean; exit(): Promise<void> } };
  /** the bubble of norms of the page (condiciones.ts), asked here for the linked world's text */
  condiciones: typeof montarCondiciones;
  /** the page's own AR entry for the miniature: it MUST start the session in the call (called inside the click) */
  alMiniatura: () => void;
  /** the sentence for people when starting the AR session failed (after `requestSession` said no) */
  falloAR: () => string;
  /** the page's report of a failed AR start (xr falla) */
  informarFallo?: (detalle: string) => void;
  /** a phone-class interface (the bubble draws its phone layout) */
  movil: () => boolean;
  /** a line for the page's notices (the live area) */
  decir: (t: string) => void;
};

const CSS = `
#ar-elegir { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; padding: 16px; background: var(--n-velo);
  font: calc(15px * var(--escala-texto, 1))/1.45 "Geist", system-ui, sans-serif; color: var(--n-texto); touch-action: none; }
#ar-elegir[hidden] { display: none; }
#ar-elegir * { box-sizing: border-box; }
#ar-elegir .ae-panel { width: min(460px, 100%); max-height: 100%; overflow: auto; background: var(--n-sup); border: 1px solid var(--n-linea); border-radius: 14px; padding: 18px 18px 14px; box-shadow: 0 24px 60px rgba(0,0,0,.5); touch-action: pan-y; }
#ar-elegir h2 { margin: 0 0 12px; font: 650 calc(20px * var(--escala-texto, 1))/1.2 "Geist", system-ui, sans-serif; letter-spacing: -.01em; }
#ar-elegir .ae-btn { display: block; width: 100%; text-align: left; margin: 0 0 10px; padding: 14px 16px; border-radius: 10px; border: 1px solid var(--n-linea); background: var(--n-elev); color: inherit; font: inherit; cursor: pointer; }
#ar-elegir .ae-btn b { display: block; font: 650 calc(17px * var(--escala-texto, 1))/1.25 "Geist", system-ui, sans-serif; }
#ar-elegir .ae-btn small { display: block; margin-top: 3px; font-size: calc(13px * var(--escala-texto, 1)); color: var(--n-texto2); }
#ar-elegir .ae-btn.dardos { background: var(--n-texto); border-color: var(--n-texto); color: var(--n-fondo); }
#ar-elegir .ae-btn.dardos small { color: var(--n-fondo); }
#ar-elegir .ae-btn[aria-disabled="true"] { opacity: .65; cursor: progress; }
#ar-elegir .ae-btn:focus-visible, #ar-elegir .ae-pie button:focus-visible { outline: 3px solid var(--n-ambar); outline-offset: 2px; }
#ar-elegir .ae-fallo { margin: 0 0 10px; padding: 9px 11px; border-radius: 8px; background: color-mix(in srgb, var(--n-grana) 10%, transparent); border: 1px solid color-mix(in srgb, var(--n-grana) 31%, transparent); font-size: calc(14px * var(--escala-texto, 1)); }
#ar-elegir .ae-fallo[hidden] { display: none; }
#ar-elegir .ae-pie { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
#ar-elegir .ae-pie button { padding: 9px 14px; border-radius: 7px; border: 1px solid var(--n-linea); background: none; color: inherit; font: 600 calc(14px * var(--escala-texto, 1)) "Geist", system-ui, sans-serif; cursor: pointer; }
#ar-elegir .ae-pie button[hidden] { display: none; }
#ar-elegir .ae-pie .reintentar { background: var(--n-ambar); border-color: var(--n-ambar); color: var(--n-fondo); }
@media (max-width: 640px) { #ar-elegir { align-items: end; padding: 10px; } #ar-elegir .ae-btn { padding: 16px; } #ar-elegir .ae-btn b { font-size: calc(18px * var(--escala-texto, 1)); } #ar-elegir .ae-pie button { flex: 1 1 0; padding: 13px 10px; } }
`;

export function crearElegirAR(o: OpcionesElegirAR) {
  let raiz: HTMLElement | null = null, estilo: HTMLStyleElement | null = null;
  let enlace: EnlaceDardosPagina | null = null, ajuste: EnlaceDardos | null = null;
  let quitarOyente: (() => void) | null = null, aceptadas = false, falloAR = "", sinDescarga = false, panelNormas: ReturnType<typeof montarCondiciones> | null = null, devolver: Element | null = null;
  let bDardos: HTMLButtonElement, bMesa: HTMLButtonElement, bReintentar: HTMLButtonElement, bCancelar: HTMLButtonElement, textoFallo: HTMLElement, vivo: HTMLElement;
  const inertes: HTMLElement[] = [];
  let ultimoAnuncio = "";

  const abierto = (): boolean => !!raiz;

  function pintar(): void {
    if (!raiz || !ajuste) return;
    const e = enlace?.vista();
    const v = sinDescarga ? vistaSinDescarga(ajuste, !!o.enlace.agotado?.()) : vistaElegir(e?.estado ?? "conectando", e?.motivo ?? "", ajuste, { aceptadas, falloAR, nombreServidor: e?.nombreServidor });
    bDardos.replaceChildren(el("b", { textContent: v.dardos.texto }), el("small", { textContent: v.dardos.ayuda }));
    bDardos.setAttribute("aria-disabled", String(v.dardos.apagado)); bDardos.dataset.accion = v.dardos.accion;
    textoFallo.hidden = !v.fallo; textoFallo.textContent = v.fallo;
    bReintentar.hidden = !v.reintentar;
    const anuncio = v.fallo || v.dardos.ayuda;
    if (anuncio !== ultimoAnuncio) { ultimoAnuncio = anuncio; vivo.textContent = anuncio; }
    raiz.dataset.estado = sinDescarga ? "error" : e?.estado ?? "conectando";
  }

  function montar(): void {
    if (!estilo) { estilo = el("style"); estilo.textContent = CSS; estilo.dataset.arElegir = "1"; }
    if (!estilo.isConnected) document.head.append(estilo);
    // a window per opening (closing removes it); the veil is the dialog and a tap on it closes. The CSS above lays it out.
    const ventana = crearVentana({ id: "ar-elegir", modal: true, capa: { id: "ar-elegir", rango: RANGO.panel + 6, abierta: () => !!raiz?.isConnected }, cerrar: () => cerrar() });
    ventana.mostrar(); raiz = ventana.el; raiz.style.display = ""; raiz.setAttribute("aria-labelledby", "ar-elegir-titulo");
    const panel = el("section", { className: "ae-panel" });
    const h = el("h2", { textContent: TITULO_ELEGIR }); h.id = "ar-elegir-titulo";
    bDardos = el("button", { className: "ae-btn dardos" }); bDardos.type = "button"; bDardos.id = "ar-elegir-dardos";
    bMesa = el("button", { className: "ae-btn mesa" }); bMesa.type = "button"; bMesa.id = "ar-elegir-mesa"; bMesa.append(el("b", { textContent: ROTULO_MESA }), el("small", { textContent: AYUDA_MESA }));
    textoFallo = el("p", { className: "ae-fallo" }); textoFallo.setAttribute("role", "alert"); textoFallo.hidden = true;
    const pie = el("div", { className: "ae-pie" });
    bReintentar = el("button", { className: "reintentar", textContent: ROTULO_REINTENTAR }); bReintentar.type = "button"; bReintentar.id = "ar-elegir-reintentar"; bReintentar.hidden = true;
    bCancelar = el("button", { textContent: ROTULO_CANCELAR }); bCancelar.type = "button"; bCancelar.id = "ar-elegir-cancelar";
    pie.append(bReintentar, bCancelar);
    vivo = el("p", { className: "solo-lector" }); vivo.setAttribute("role", "status"); vivo.setAttribute("aria-live", "polite");
    vivo.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
    panel.append(h, bDardos, bMesa, textoFallo, pie, vivo);
    raiz.append(panel);
    // touches, drags and wheels belong to the chooser: never the walking stick nor the camera; keys never walk the avatar behind it
    for (const t of ["pointerdown", "wheel", "touchstart"]) raiz.addEventListener(t, (ev) => ev.stopPropagation(), { passive: true });
    raiz.addEventListener("keydown", teclas);
    raiz.addEventListener("keyup", (ev) => ev.stopPropagation());
    raiz.addEventListener("contextmenu", (ev) => ev.preventDefault());
    bDardos.addEventListener("click", alPulsarDardos);
    bMesa.addEventListener("click", alPulsarMesa);
    bReintentar.addEventListener("click", () => { void reintentar(); });
    bCancelar.addEventListener("click", () => cerrar());
    devolver = document.activeElement;
    for (const hijo of [...document.body.children] as HTMLElement[]) if (hijo !== raiz && hijo.id !== "avisos" && !hijo.hasAttribute("inert")) { hijo.setAttribute("inert", ""); inertes.push(hijo); }
  }

  function teclas(ev: KeyboardEvent): void {
    ev.stopPropagation(); // not to the page's walking, jumping, chat…
    if (ev.key !== "Tab" || !raiz) return;
    const foco = [...raiz.querySelectorAll<HTMLElement>("button:not([hidden])")].filter((x) => x.offsetParent !== null);
    if (!foco.length) return;
    const primero = foco[0], ultimo = foco[foco.length - 1], ya = document.activeElement;
    if (ev.shiftKey && ya === primero) { ev.preventDefault(); ultimo.focus(); } else if (!ev.shiftKey && ya === ultimo) { ev.preventDefault(); primero.focus(); }
  }

  /** Open the chooser and, in the background, connect the link (so that the darts button is ready for the click that enters AR). */
  async function abrir(): Promise<void> {
    if (raiz) return;
    const v = o.enlace.vigente(); ajuste = v.enlace;
    if (!ajuste) { o.decir(tx("Press again to enter AR.", "Pulsa otra vez para entrar en AR.")); return; } // the link went away while this loaded: the next press is the plain button
    aceptadas = false; falloAR = ""; ultimoAnuncio = ""; sinDescarga = false;
    montar(); pintar(); bDardos.focus({ preventScroll: true });
    await enlazar();
  }

  /** Download the link's code if it is not here yet, then connect. Whoever closed the chooser meanwhile gets nothing back. */
  async function enlazar(): Promise<void> {
    const mio = raiz;
    let e: EnlaceDardosPagina | null;
    try { e = await o.enlace.enlace(); }
    catch (error) {
      console.warn(`[ar] the linked darts could not be downloaded: ${(error as Error)?.message ?? error}`); // i18n-ok: developer log
      if (raiz !== mio) return;
      sinDescarga = true; pintar();
      (bReintentar.hidden ? bMesa : bReintentar).focus({ preventScroll: true });
      return;
    }
    if (raiz !== mio) return; // closed while the chunk was loading
    if (!e) { pintar(); return; }
    enlace = e;
    quitarOyente = e.alCambiar(() => { if (raiz && !panelNormas) pintar(); });
    pintar();
    const llegado = await e.conectar();
    if (raiz !== mio) return;
    pintar();
    if (llegado === "puerta" || llegado === "listo") bDardos.focus({ preventScroll: true });
  }

  function alPulsarDardos(): void {
    // NOTE: everything up to `jugarEnPared()` is synchronous: the call below starts the AR session inside THIS click
    const accion = bDardos.dataset.accion;
    if (!ajuste) return;
    if (accion === "reintentar") { void reintentar(); return; }
    if (!enlace) return;
    if (accion === "entrar") { void entrar(enlace); return; }
    if (accion === "normas") verNormas(enlace);
  }

  async function entrar(e: EnlaceDardosPagina): Promise<void> {
    const r = await e.jugarEnPared(); // starts AR in this very call (the link is `listo`: nothing is awaited before `requestSession`)
    if (r.ok) { cerrarPanel(false); vigilar(e); return; }
    // AR did not start. If the link itself is fine it was the session (permission, device); otherwise the link says why
    const estado = e.estado();
    falloAR = estado === "listo" || estado === "jugando" ? (r.why === tx("Could not open the AR session.", "No se pudo abrir la sesión de AR.") ? o.falloAR() : r.why) : "";
    if (falloAR) o.informarFallo?.(r.why);
    pintar();
    bDardos.focus({ preventScroll: true });
  }

  /** The Tower's gate is shut: show its norms (the page's own bubble, asked for the linked world's text). The panel gives back to the chooser. */
  function verNormas(e: EnlaceDardosPagina): void {
    if (panelNormas || !raiz) return;
    const nombre = nombreDelEnlace(ajuste!, e.vista().nombreServidor);
    let quitarCond: (() => void) | null = null;
    // the bubble talks to a «session»: here it is the link (its norms, its acceptance), not the page's own connection
    const sesion = {
      get condiciones() { return e.condicionesMensaje(); },
      set onCondiciones(f: ((m: CondicionesMensaje) => void) | null) { quitarCond?.(); quitarCond = f ? e.alCondiciones(f) : null; },
      get onCondiciones() { return null; },
      entity: -1,
      aceptar: (versiones: Record<string, string>, datos?: string[]) => e.aceptar(versiones, datos ?? []),
      pedirCondiciones: () => e.pedirCondiciones(),
    };
    raiz.hidden = true; // the norms are a panel of their own on top of the page
    const volver = (acepto: boolean): void => {
      const p = panelNormas; panelNormas = null;
      aceptadas = acepto;
      queueMicrotask(() => { p?.soltar(); quitarCond?.(); quitarCond = null; });
      if (raiz) { raiz.hidden = false; pintar(); bDardos.focus({ preventScroll: true }); }
    };
    panelNormas = o.condiciones({
      session: sesion as never, mundo: () => nombre.largo, decir: (t) => o.decir(t), movil: o.movil,
      enlazada: { alSalir: () => volver(false), alAbrirse: () => volver(true) },
    });
    // if the server did not need us (the gate opened while we looked) there was no panel: back to the chooser
    if (panelNormas && !panelNormas.cerrada()) volver(e.estado() === "listo");
  }

  async function reintentar(): Promise<void> {
    falloAR = ""; aceptadas = false;
    if (!enlace) {
      if (!sinDescarga) return; // already downloading
      sinDescarga = false; pintar(); bDardos.focus({ preventScroll: true });
      await enlazar();
      return;
    }
    const e = enlace;
    pintar();
    void e.conectar().then(() => { pintar(); if (raiz) bDardos.focus({ preventScroll: true }); });
    pintar();
  }

  function alPulsarMesa(): void {
    cerrarPanel(true); // the link closes (a dead socket helps nobody) and the miniature starts in THIS click
    o.alMiniatura();
  }

  /** Take the chooser away. `cerrarEnlace`: also close the link's connection (not when we are going into AR with it). */
  function cerrarPanel(cerrarEnlace: boolean): void {
    panelNormas?.soltar(); panelNormas = null;
    quitarOyente?.(); quitarOyente = null;
    const e = enlace; enlace = null;
    if (raiz) {
      for (const x of inertes) x.removeAttribute("inert");
      inertes.length = 0; raiz.remove(); raiz = null;
      if (devolver instanceof HTMLElement && devolver.isConnected) devolver.focus({ preventScroll: true });
      devolver = null;
    }
    if (cerrarEnlace && e) void e.cerrar();
  }
  function cerrar(): void { cerrarPanel(true); }

  /** Once the wall is hung: leaving AR (however) closes the link; losing the link while in AR leaves AR and says so. */
  function vigilar(e: EnlaceDardosPagina): void {
    const quitar = e.alCambiar(() => {
      const nombre = nombreDelEnlace(ajuste!, e.vista().nombreServidor);
      const st = e.estado();
      if (st === "jugando" || st === "conectando") return;
      quitar();
      if ((st === "error" || st === "cerrado") && o.view.ar.jugando) { void o.view.ar.exit(); o.decir(tx(`The connection to ${nombre.corto} was lost: you leave AR.`, `Se ha perdido la conexión con ${nombre.corto}: sales de AR.`)); }
      void e.cerrar(); // leaving AR (the session ended, the wall's game ended) = nothing of the link stays open
    });
  }

  return { abrir, cerrar, abierto, raiz: () => raiz };
}
export type ElegirAR = ReturnType<typeof crearElegirAR>;
