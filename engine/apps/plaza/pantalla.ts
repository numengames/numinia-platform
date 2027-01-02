// Opening the book never starts capture. On a world screen, the relay reaches nearby viewers;
// in a private window, nothing leaves the page. Capture availability is a capability, not a device list.
// The browser opens its picker only inside the click or key handler: getDisplayMedia is called with nothing awaited before it.
// Sound: asked for with the picture (a browser gives it for a tab or the system, when the person ticks it); it is never played back
// on the sharer's own page. The two other sources, a video file of this computer and one tab with no sound, live in
// pantalla-origen.ts (they arrive with the «Screen» panel, the only place that offers them) and show through `origen` here.
// Destination (`Destino`): the «Screen» panel names one and it is kept — never another screen, however near; if it disappears, the
// capture is stopped (also while the browser's picker or the file is still opening). Only a call without a destination follows you.
// Phones stay cool: when the share stops (the entry, the window's ×, the browser's own «stop sharing», the track ending) the stream's
// tracks are stopped, the screen gets its file back and the VideoTexture is disposed.
import { icono } from "./iconos.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { sePuedeCompartir } from "./pantalla-logica.ts";
import type { Pantalla, Punto } from "./pantalla-logica.ts";
import type { montarEmision } from "./pantalla-emision.ts";

type Vista = { pantallas(): Pantalla[]; pantallaEnVivo(key: string, stream: MediaStream | null, oir?: boolean): boolean };
/** M18 trozo 3: what sends the share to the others (apps/plaza/pantalla-red.ts). Absent = local only. */
type Red = { empezar(key: string, stream: MediaStream): void | Promise<void>; parar(): void };
/** A video screen's key = that one only; `null` = my own window only; absent = the nearest screen, following me. */
export type Destino = string | null | undefined;
/** What another source adds to a share: `soltar` = it is a player of this page (the sharer hears it; released on stop);
 * `vigilar` = asked every second, a non-empty answer is the reason to stop. */
export type Extra = { soltar?(): void; vigilar?(): string };

export type Opciones = { abrirPanel?(): void; view: Vista; decir(t: string): void; escribiendo(e: KeyboardEvent): boolean; yo(): Punto | null; nombreDe(key: string): string; construyendo?(): boolean; red?: Red; /** May this person show their screen to others here (the server says)? Absent = yes. */ puedeMostrar?(key?: string | null): boolean; alPermiso?(fn: () => void): unknown };
export function montarPantalla(o: Opciones) {
  const puede = sePuedeCompartir(navigator, location);
  const boton = document.createElement("button");
  boton.type = "button"; boton.id = "compartir-pantalla"; boton.className = "solo-icono"; boton.setAttribute("aria-pressed", "false");
  boton.hidden = !puede && !o.abrirPanel; // The book also offers the inbox and explains unavailable capture.
  const texto = document.createElement("span");
  boton.append(texto);
  document.body.appendChild(boton);
  boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch

  const estado = { puede, compartiendo: false, pantalla: null as string | null, error: "", veces: 0 };
  let turno = 0;
  const falta = (d: Destino) => typeof d === "string" && !o.view.pantallas().some((p) => p.key === d);
  const sinDestino = () => o.decir(tx("The chosen screen is no longer there: nothing is shared.", "La pantalla elegida ya no está: no se comparte nada."));
  const pintar = () => {
    boton.setAttribute("aria-pressed", String(estado.compartiendo));
    // Only the house icon and fixed translations enter this markup, never a screen name.
    const corto = estado.compartiendo ? tx("Stop sharing", "Dejar de compartir") : tx("Share screen", "Compartir pantalla");
    texto.innerHTML = `${icono("screencast")}<span class="solo-lector">${corto}</span>`; boton.title = corto;
  };
  const puedeAqui = (key?: string | null) => o.puedeMostrar?.(key) !== false;
  // Showing, placing and stopping (pantalla-emision.ts) arrive with the first share: asked for on that press, so the
  // picker is not kept waiting. Until something is on show there is nothing to stop.
  let emision: ReturnType<typeof montarEmision> | null = null, pidiendo: Promise<void> | null = null;
  const cargar = () => pidiendo ??= import("./pantalla-emision.ts").then((m) => { emision = m.montarEmision(o, { estado, pintar, puedeAqui, falta, sinDestino }); }, (e: unknown) => { pidiendo = null; throw e; });
  const fallo = (e: unknown) => { estado.error = String((e as Error)?.name ?? e); o.decir(estado.error === "NotAllowedError" ? tx("Nothing was shared.", "No se compartió nada.") : tx(`Could not share the screen (${estado.error}).`, `No se pudo compartir la pantalla (${estado.error}).`)); };
  const precargar = () => void cargar().catch(() => {}); // a failure is said when there is something to show
  /** Show it once that code is here, unless meanwhile the share was stopped or something else was chosen. */
  function mostrar(stream: MediaStream, a: Destino, x?: Extra): void | Promise<void> {
    const n = turno, ya = () => emision!.mostrar(stream, a, n === turno, x);
    if (emision) return ya();
    return cargar().then(ya, (e: unknown) => { for (const t of stream.getTracks()) t.stop(); x?.soltar?.(); fallo(e); });
  }
  const parar = (por = "") => { turno++; emision?.parar(por); };
  const alPararPropia = (key: string, definitivo = false) => emision?.alPararPropia(key, definitivo);
  async function compartirPantalla(a?: string | null): Promise<void> {
    if (falta(a)) { sinDestino(); return; } // whatever is on show stays
    if (estado.compartiendo || !estado.puede) return;
    estado.error = "";
    // sound untouched by the call filters; the hints a browser does not know are ignored
    const pide = { video: { frameRate: { ideal: 15, max: 30 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: "include" } as DisplayMediaStreamOptions;
    try {
      const request = ++turno;
      const capture = navigator.mediaDevices.getDisplayMedia(pide).then((s) => {
        if (request !== turno) { for (const track of s.getTracks()) track.stop(); return; }
        return mostrar(s, a);
      }, e => { if (request === turno) fallo(e); }); // synchronous: still inside the gesture
      precargar(); // on its way while the picker is open
      await capture;
    } catch (e) { fallo(e); }
  }
  const alternar = () => { if (estado.compartiendo) parar(); else compartirPantalla(); };
  boton.addEventListener("click", (e) => {
    if (!estado.compartiendo && o.abrirPanel) o.abrirPanel(); else alternar();
    if (e.detail > 0) boton.blur();
  });
  pintar(); alCambiarIdioma(pintar); o.alPermiso?.(pintar);
  /** For pantalla-origen.ts. `turno` marks a new request and says, later, whether nothing else was chosen or stopped since. */
  const origen = { decir: (t: string) => o.decir(t), falta, sinDestino, mostrar, turno: () => { const mio = ++turno; precargar(); return () => mio === turno; } };
  return { estado, alternar, parar, alPararPropia, compartirPantalla, origen };
}
