// The buttons that take this page into a headset: «AR», «VR» and the one that finishes an AR⇄VR change. They only
// exist where the device can, and wait while the world loads. apps/plaza/main.ts mounts them.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { createView } from "../../packages/render/src/index.ts";
import { mensajeFalloAR } from "../../packages/render/src/ar.ts"; // J8: a clear sentence when AR fails to start
import type { pesca as Pesca } from "../../features/pesca/client.ts";
import { crearListo, paintEntry, motivoPreparando } from "./boton-listo.ts"; // MIS-200 (t_9687b5fc): the entry buttons wait for the world
import { decirALectores } from "./paneles.ts";
import { el } from "./dom.ts";
import { decirVoz } from "./voz-motor.ts";
import { boundedLoad } from "./bounded-load.ts";
import type { OpcionesElegirAR } from "./ar-elegir.ts";

type View = Awaited<ReturnType<typeof createView>>;

/** What the entry buttons borrow from the page. */
export type ContextoBotones = {
  view: View;
  session: ClientSession;
  enMovil: boolean;
  pesca: typeof Pesca;
  /** The darts link this world offers, if any: with one, «AR» opens a chooser first. */
  dardosEnlace: OpcionesElegirAR["enlace"];
  /** The browser says it can present VR. */
  alPoderVR(): void;
};

export function montarBotonesEntrada(ctx: ContextoBotones): void {
  const { view, session, enMovil, pesca, dardosEnlace } = ctx;

  // ---- AR (J8): the button exists only where the device can do immersive-ar; no WebXR (iPhone) = no button ----
  const arBtn = document.getElementById("ar") as HTMLButtonElement;
  // MIS-200 (t_9687b5fc): both entry buttons wait while the world still loads (boton-listo.ts); once it is ready they stay ready
  const listoEntrada = crearListo();
  const entradaLista = (): boolean => listoEntrada.actualizar(view.cargando(), performance.now());
  const arLabel = (): Record<"off" | "searching" | "ready" | "placed" | "mezclada", string> => ({ off: tx("Enter AR", "Entrar en AR"), searching: tx("Look at a table or the floor… (leave)", "Mira una mesa o el suelo… (salir)"), ready: tx("Tap to place the plaza (leave)", "Toca para poner la plaza (salir)"), placed: tx("The plaza on your table · tap to move it (leave)", "La plaza en tu mesa · toca para moverla (salir)"), mezclada: tx("Mixed reality (via VR)", "Realidad mezclada (por VR)") });
  view.arSupported().then((ok) => {
    if (!ok) return;
    // Do not await a chunk between a click and requestSession: that loses user activation.
    // the miniature (the plaza on your table): `enter()` must start the session in the click's own call stack (ar.ts), so nothing is awaited before it
    const entrarMiniatura = (): void => { void view.ar.enter().then((ok) => { if (!ok) { session.report({ k: "xr", modo: "ar", accion: "falla", detalle: view.ar.lastError }); decirALectores(mensajeFalloAR(view.ar.lastErrorName)); } }); };
    // dardos enlazados (E2): where the world has a link, the button opens a little chooser (the Tower's darts on your wall / the miniature). The
    // chooser is its own chunk, prefetched here so that opening it needs no wait; the darts' connection and norms are settled INSIDE it, before the
    // click that enters AR (ar-elegir.ts). No link (the Tower itself, `enlace: false`, an own AR board): the button is what it always was.
    let elegirAR: Promise<import("./ar-elegir.ts").ElegirAR> | null = null;
    const cargarElegir = (): Promise<import("./ar-elegir.ts").ElegirAR> => (elegirAR ??= Promise.all([import("./ar-elegir.ts"), import("./condiciones.ts")]).then(([m, c]) => m.crearElegirAR({
      enlace: dardosEnlace, view, condiciones: c.montarCondiciones, alMiniatura: entrarMiniatura, movil: () => enMovil, decir: decirALectores,
      falloAR: () => mensajeFalloAR(view.ar.lastErrorName), informarFallo: () => session.report({ k: "xr", modo: "ar", accion: "falla", detalle: view.ar.lastError }),
    })).catch((e) => { elegirAR = null; throw e; }));
    const sinElegir = (): void => { console.warn("[ar] no se pudo cargar la elección de AR: se entra con la maqueta"); }; // i18n-ok: developer log / diagnostics report, not shown to the player
    const anterior = () => {
      if (!dardosEnlace.vigente().enlace) { entrarMiniatura(); return; }
      // a link applies: the chooser. Its chunk is normally here already (prefetched below); if not, the chooser opens as soon as it has loaded (it enters AR on a later click anyway)
      void cargarElegir().then((c) => { if (view.ar.state === "off") void c.abrir(); }, sinElegir);
    };
    // The table is its own chunk. A failed download leaves the button on the previous way in, and the next click asks again (three requests at most).
    const mesa = boundedLoad(() => import("./mesa-ar.ts"));
    const sinMesa = (): void => {
      if (view.ar.state !== "off") { void view.ar.exit(); return; }
      anterior(); // first: entering AR must stay inside the click's own call stack
      if (!mesa.exhausted()) pedirMesa();
    };
    const pedirMesa = (): void => void mesa.get().then(m => {
      const entrar = () => m.entrar({ pesca, yo: () => session.entity, jugar: view.ar.jugar,
        miniatura: view.ar.miniatura, salir: view.ar.exit, libre: () => view.ar.state === "off",
        avisar: decirALectores, voz: decirVoz });
      view.alEntrarAR(entrar);
      arBtn.hidden = false;
      arBtn.onclick = () => {
        if (view.ar.state !== "off") { void view.ar.exit(); return; }
        if (!entradaLista()) { decirALectores(motivoPreparando()); return; }
        if (dardosEnlace.vigente().enlace && !pesca.ar().disponible) { anterior(); return; }
        void entrar().then(inicio => { if (!inicio) decirALectores(mensajeFalloAR(view.ar.lastErrorName)); }, () => decirALectores(tx("Could not open the table", "No se pudo abrir la mesa")));
      };
    }, (e: unknown) => { console.warn("[ar] the table did not load", e); arBtn.hidden = false; arBtn.onclick = sinMesa; });
    pedirMesa();
    setTimeout(() => { if (dardosEnlace.vigente().enlace) void cargarElegir().catch(() => {}); }, 2500); // prefetch (the chunk only; nothing is connected)
  });
  setInterval(() => { // dardos v1: a minigame may hold the AR session
    const espera = !view.ar.jugando && view.ar.state === "off" && !entradaLista();
    paintEntry(arBtn, !espera, view.ar.jugando ? tx("Leave AR", "Salir de AR") : arLabel()[view.ar.state]);
  }, 250);

  // ---- VR (J6): same idea; the stick becomes the same two int8 intentions as keyboard and touch ----
  const vrBtn = document.getElementById("vr") as HTMLButtonElement;
  view.vrSupported().then((ok) => {
    if (!ok) return;
    ctx.alPoderVR();
    vrBtn.hidden = false;
    vrBtn.onclick = () => {
      if (view.vr.state !== "off") { void view.vr.exit(); return; }
      if (!entradaLista()) { decirALectores(motivoPreparando()); return; } // MIS-200 (t_9687b5fc): the world is still loading
      void view.vr.enter().then((ok) => { if (!ok) session.report({ k: "xr", modo: "vr", accion: "falla", detalle: view.vr.lastError }); });
    };
  });
  setInterval(() => { // the «…» menu's «Entrar en VR» clicks this button, so the gate above covers it too
    const espera = !view.vr.active && view.vr.state === "off" && !entradaLista();
    paintEntry(vrBtn, !espera, view.vr.active ? tx("Leave VR", "Salir de VR") : tx("Enter VR", "Entrar en VR"));
  }, 250);

  // ---- AR ⇄ VR from the wrist menu (xr-cambio.ts): the menu ends one session and starts the other in the same press. If the browser wants a
  // click for the new session (no activation survived the change) the change is left pending and this big flat button finishes it: its click is the activation.
  {
    const b = el("button", { type: "button", id: "xr-reanudar", className: "lb-btn lb-primario", hidden: true });
    for (const control of [arBtn, vrBtn, b]) control.onkeydown = (e) => { if (e.key === " ") e.stopPropagation(); };
    b.onclick = () => { void view.xr.reanudar().then((r) => { if (!r.ok) decirALectores(r.why); }); };
    document.body.appendChild(b);
    view.xr.alPendiente((a) => {
      b.hidden = a === null;
      if (!a) return;
      b.textContent = a === "vr" ? tx("Enter VR", "Entrar en VR") : tx("Enter AR", "Entrar en AR");
      b.focus({ preventScroll: true });
    });
  }
}
