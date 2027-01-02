// i18n-ok-file: every visible text here takes its language as an explicit parameter (en/es) so both can be tested; the page passes idiomaActivo()
// inactividad (H1 sleeping worlds), the page's side: tell the server «a person is here» only when a person really is, and say it plainly when the
// server is about to close the session for inactivity (a visible notice, read aloud by screen readers, with a button; in a headset, a line on the
// panel) and when it did (why, and how to come back; the page never reconnects by itself after it).
// What counts as «a person is here»: a key, a click or tap, a wheel, a touch, a mouse that really moves, a pad or headset-controller button held or
// stick pushed. What never counts: the heartbeat, pings, timers, voice frames, anything the page does by itself.
// Nothing is stored: the detector is one flag, taken (and cleared) at every heartbeat.

import { audio } from "../../packages/render/src/audio/nucleo.ts"; // only to read the «Notices» volume
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import { cadaVisible, type CadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
export type Lang = "en" | "es";

/** One flag: «a gesture happened since the last time it was taken». */
export function crearDetector() {
  let visto = false;
  return { marcar(): void { visto = true; }, tomar(): boolean { const v = visto; visto = false; return v; } };
}
export type Detector = ReturnType<typeof crearDetector>;

/** Pixels a pointer must travel before a move is a person (a resting hand, a table's tremor or a driver's jitter is not). */
export const MOVIMIENTO_MIN_PX = 4;

/** Listens (on `objetivo`: the window) for the gestures that mean a person is there. Returns a function that stops listening. */
export function escucharActividad(objetivo: EventTarget, d: Detector): () => void {
  let ultimo: { x: number; y: number } | null = null;
  const gesto = () => d.marcar();
  const mover = (e: Event) => {
    const p = e as Event & { clientX?: number; clientY?: number };
    if (typeof p.clientX !== "number" || typeof p.clientY !== "number") { d.marcar(); return; }
    if (ultimo && Math.hypot(p.clientX - ultimo.x, p.clientY - ultimo.y) < MOVIMIENTO_MIN_PX) return;
    ultimo = { x: p.clientX, y: p.clientY }; d.marcar();
  };
  const gestos = ["keydown", "pointerdown", "wheel", "touchstart", "touchmove"];
  for (const t of gestos) objetivo.addEventListener(t, gesto, { passive: true } as AddEventListenerOptions);
  objetivo.addEventListener("pointermove", mover, { passive: true } as AddEventListenerOptions);
  return () => { for (const t of gestos) objetivo.removeEventListener(t, gesto); objetivo.removeEventListener("pointermove", mover); };
}

type Mando = { axes?: ArrayLike<number>; buttons?: ArrayLike<{ pressed: boolean }> } | null | undefined;
/** A pad or a headset controller: a button held or a stick pushed past half. A stick at rest (it drifts a little) or a controller on a table is not a person. */
export function hayEntradaDeMando(mandos: Iterable<Mando>): boolean {
  for (const m of mandos) {
    if (!m) continue;
    for (let i = 0; i < (m.buttons?.length ?? 0); i++) if (m.buttons![i].pressed) return true;
    for (let i = 0; i < (m.axes?.length ?? 0); i++) if (Math.abs(m.axes![i]) > 0.5) return true;
  }
  return false;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** The notice, with a number a person can follow. */
export function textoAviso(segundos: number, lang: Lang): string {
  return lang === "es"
    ? `La sesión se cerrará en ${plural(segundos, "segundo", "segundos")}. Muévete o pulsa una tecla para seguir.`
    : `Your session will end in ${plural(segundos, "second", "seconds")}. Move or press any key to stay.`;
}

/** Why the session was closed (the server's reason is «inactivo <minutes>»), and how to come back. */
export function textoCierre(motivo: string, lang: Lang): string {
  const m = /(\d+(?:\.\d+)?)/.exec(motivo), min = m ? Number(m[1]) : NaN;
  const dur = !Number.isFinite(min) || min <= 0 ? null : min < 1 ? Math.round(min * 60) : Math.round(min * 10) / 10;
  if (dur === null) return lang === "es" ? "Se cerró la sesión por inactividad. Vuelve a cargar la página para entrar." : "Your session ended due to inactivity. Reload the page to return.";
  const unidad = min < 1 ? (lang === "es" ? plural(dur, "segundo", "segundos") : plural(dur, "second", "seconds")) : (lang === "es" ? plural(dur, "minuto", "minutos") : plural(dur, "minute", "minutes"));
  return lang === "es"
    ? `Llevabas ${unidad} sin actividad. Vuelve a cargar la página para entrar.`
    : `You were inactive for ${unidad}. Reload the page to return.`;
}

type SesionPagina = { latido(oculta?: boolean, activo?: boolean): void; onInactivo: ((segundos: number | null) => void) | null };
type XRVista = { inputSources?: Iterable<{ gamepad?: Mando }> } | null | undefined;

/** Wires the page: the heartbeat (with «a person acted»), the controller sampling, the notice and its button. `latido` is what the page calls
 * every LATIDO_MS and when its visibility changes (replaces the old direct call); `lineaVR` is the headset panel's extra line (null = none). */
export function montarInactividad(o: { session: SesionPagina; ventana: Window & typeof globalThis; sesionXR: () => XRVista; idioma: () => Lang }) {
  const d = crearDetector();
  escucharActividad(o.ventana, d);
  const doc = o.ventana.document;
  let limite: number | null = null, caja: HTMLDialogElement | null = null, lectura: HTMLElement | null = null, cuenta: HTMLElement | null = null, reloj: CadaVisible | null = null;

  const montar = () => {
    if (caja) return;
    // Native dialogs (including avatar selection) make ordinary page overlays inert.
    caja = doc.createElement("dialog"); caja.id = "inactividad-aviso"; caja.hidden = true;
    caja.setAttribute("aria-labelledby", "inactividad-texto");
    caja.className = "aviso-sistema";
    lectura = doc.createElement("p"); lectura.setAttribute("role", "alert"); lectura.className = "solo-lector";
    lectura.id = "inactividad-texto";
    cuenta = doc.createElement("p"); cuenta.className = "lb-p"; cuenta.setAttribute("aria-hidden", "true");
    const boton = doc.createElement("button"); boton.type = "button"; boton.className = "lb-btn lb-primario";
    boton.textContent = o.idioma() === "es" ? "Sigo aquí" : "I'm still here";
    boton.onkeydown = (e) => e.stopPropagation();
    boton.onclick = () => { d.marcar(); latir(); ocultar(); };
    caja.oncancel = (e) => { e.preventDefault(); boton.click(); };
    const titulo = doc.createElement("h2"); titulo.className = "lb-titulo";
    titulo.textContent = o.idioma() === "es" ? "¿Sigues aquí?" : "Still here?";
    caja.append(lectura, cuenta, boton, titulo); doc.body.appendChild(caja);
  };
  const restante = () => (limite === null ? 0 : Math.max(0, Math.ceil((limite - performance.now()) / 1000)));
  // Only the visible countdown changes; the live region speaks once per warning.
  const pintar = () => { if (cuenta) cuenta.textContent = textoAviso(restante(), o.idioma()); };
  const pitido = () => { try { const Ctx = (o.ventana as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!Ctx) return; const c = new Ctx(), osc = c.createOscillator(), g = c.createGain(); osc.frequency.value = 660; g.gain.value = 0.04 * audio().estado().volumen.interfaz; osc.connect(g); g.connect(c.destination); osc.start(); osc.stop(c.currentTime + 0.25); osc.onended = () => void c.close(); } catch { /* a notice never needs its sound to work */ } };
  const mostrar = (segundos: number) => {
    montar(); limite = performance.now() + segundos * 1000;
    const nuevo = caja!.hidden;
    if (nuevo) { lectura!.textContent = textoAviso(segundos, o.idioma()); caja!.hidden = false; caja!.showModal(); pitido(); }
    pintar(); if (!reloj) reloj = cadaVisible(pintar, 1000);
  };
  const ocultar = () => { limite = null; if (caja) { caja.close(); caja.hidden = true; } if (reloj) { reloj.parar(); reloj = null; } };
  o.session.onInactivo = (s) => { if (s === null) ocultar(); else mostrar(s); };

  /** The heartbeat: says whether a person acted since the last one (a pad or headset controller is sampled here too). */
  function latir(): void {
    const mandos: Mando[] = leerPads(o.ventana.navigator);
    for (const s of o.sesionXR()?.inputSources ?? []) mandos.push(s.gamepad);
    if (hayEntradaDeMando(mandos)) d.marcar();
    o.session.latido(doc.hidden, d.tomar());
  }
  return {
    latir,
    /** The headset panel's line while the notice is up, else null. */
    lineaVR: (): string | null => (limite === null ? null : textoAviso(restante(), o.idioma())),
    cerrado(): void { ocultar(); },
  };
}
