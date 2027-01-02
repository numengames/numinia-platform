// The page's display loop: the fixed 20 Hz client ticks inside it, the blend drawn between ticks, the frame's measures
// and the moment the loading screen leaves. apps/plaza/main.ts mounts it once.
import { TICK_HZ } from "../../packages/sim/src/index.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import { crearRafagaTicks } from "../../packages/client/src/rafaga-ticks.ts"; // E2E3: a stall's catch-up never sends more ticks than the server's input queue holds
import type { createView, medidorDeCuadros } from "../../packages/render/src/index.ts";
import { IMAGEN_PX } from "../../packages/render/src/calidad.ts"; // the picture size of each tier: the loading bar adds up the copy the page asks for
import type { Fundidor } from "../../packages/render/src/impulso-fundido.ts"; // type only (DSH3)
import type { Deslizador } from "../../packages/render/src/impulso-deslizar.ts"; // type only: the module itself loads after the first frame
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Adelanto } from "./voltereta-adelanto.ts"; // type only (DSH3)
import { crearRelojDibujo } from "./reloj-dibujo.ts";
import { carga, estadoCarga, piezasPendientes, sueloPendiente } from "./carga.ts";
import { primerCuadroDado } from "./primer-cuadro.ts";
import { anunciar } from "./paneles.ts";
import type { crearControlEntrada } from "./control-entrada.ts";
import type { crearTienda } from "./manifiesto.ts";
import type { montarCondicionesPuerta } from "./condiciones-puerta.ts";
import type { montarMedidor } from "./medidor-ui.ts";
import type { Informe } from "./envio-entrada.ts";

/** What the loop borrows from the page. A function is asked each time: what it answers changes or arrives late. */
export type ContextoBucle = {
  view: Awaited<ReturnType<typeof createView>>;
  session: ClientSession;
  control: ReturnType<typeof crearControlEntrada>;
  condiciones: ReturnType<typeof montarCondicionesPuerta>;
  tienda: ReturnType<typeof crearTienda>;
  presencia: { cuadro(now: number): void };
  misiones: { cuadro(): boolean };
  informe: Informe;
  medidor: ReturnType<typeof medidorDeCuadros>;
  medidorUI: ReturnType<typeof montarMedidor>;
  enviarEntrada(): Promise<void>;
  ritmoTexto(): string;
  probe: { done: boolean };
  runProbe(): void;
  /** One 20 Hz client tick with the person's input. */
  tickJugador(): void;
  /** A finger is on the walk stick. */
  tocando(): boolean;
  deslizador(): Deslizador | null;
  adelanto(): Adelanto | null;
  fundidor(): Fundidor | null;
  guia(): { cuadro(dt: number): boolean } | null;
  condicionesXR(): { tick(): void } | null;
  /** True while the hit pause holds the picture; each call uses up one of its frames. */
  congelar(): boolean;
  /** The person left the world: the loading screen is not opened any more. */
  salido(): boolean;
  snapshotsAlCorte(): number;
  /** The loading screen leaves at the latest after this long. */
  topeCarga: number;
  /** The notice of a world that did not load. */
  fallo: { hay(): boolean; quitar(): void; ofrecerMundo(): void };
  pintarHud(fps: number): void;
};

export function montarBucle(ctx: ContextoBucle) {
  const { view, session, control, condiciones, tienda, presencia, misiones, informe, medidor, medidorUI } = ctx;
  const { enviarEntrada, probe, runProbe, tickJugador, topeCarga, fallo } = ctx;
  const keys = control.keys;
  let lastDrawAt = 0;

  // ---- loop: fixed 20 Hz client ticks inside the display loop, drawing blends between ticks ----
  const TICK_MS = 1000 / TICK_HZ;
  let lastActive = 0, lastSig = "", cost: { calls: number; triangles: number; cpuMs?: number } = { calls: 0, triangles: 0 };
  const signature = () => { const s = session.entity >= 0 ? session.selfPosition(0) : null; let h = s ? s.x + s.z + s.y * 7 : 0; for (const r of session.remotePositions()) h += r.x * 3 + r.z + r.y * 5; return h.toFixed(2); };
  let last = performance.now(), acc = 0, frames = 0, fps = 0, fpsT = last;
  const rafaga = crearRafagaTicks(TICK_MS, last); // E2E3: at most RAFAGA_MAX_TICKS client ticks back to back, by the wall clock
  let mallaLista = false; // H4
  let cargaOculta = false;
  let bienvenidaEn = 0;
  // B5: does the shared state ask for a ground (naturaleza / espacio base) that the view has not finished building? (`activa` of the view is true only after `aplicar` produced it)
  const suelosPedidos = () => {
    let pideNaturaleza = false, pideBase = false;
    for (const [k, v] of session.features.allState()) {
      if (k === "naturaleza:mundo") pideNaturaleza = (v as { activa?: boolean } | null)?.activa !== false;
      else if (k === "espacio-base:mundo") pideBase = (v as { activa?: boolean } | null)?.activa !== false;
    }
    return { pideNaturaleza, pideBase };
  };
  const relojDibujo = crearRelojDibujo(last, view.power, (now, segundos) => {
    const deslizador = ctx.deslizador(), adelanto = ctx.adelanto(), fundidor = ctx.fundidor(); // loaded after the first frame
    const ahoraD = performance.now(), yoD = session.entity >= 0 ? session.selfPosition(acc / TICK_MS) : null, otrosD = session.remotePositions(now);
    view.sync(deslizador ? deslizador.yo(adelanto ? adelanto.yo(yoD, ahoraD) : yoD, ahoraD) : adelanto ? adelanto.yo(yoD, ahoraD) : yoD, deslizador ? deslizador.otros(otrosD, ahoraD) : otrosD);
    if (fundidor?.activo()) fundidor.cuadro(ahoraD, (k, a) => view.cuerpoOpaco(k === "yo" ? "self" : k, a)); // DSH3: the body of a dash fades (nothing when no dash is alive)
    view.sueloTerreno(session.sueloTerreno()); // avatares/suelo-relieve: hills count as ground for the avatars' clips and feet
    view.solidos(session.solidos()); // N1b: the camera does not go through solid things; avatars stand on them
    const t0 = performance.now();
    view.draw(segundos);
    cost = view.lastFrame(); cost.cpuMs = Math.round((performance.now() - t0) * 100) / 100;
    return cost.cpuMs;
  }, () => view.applyPixelRatio());
  addEventListener("visibilitychange", relojDibujo.parar); // a hidden tab may get no display callbacks at all
  let bienvenidaVista: unknown = null;
  view.loop((now) => {
    const dt = Math.min(250, now - last); last = now;
    if (session.welcome && session.welcome !== bienvenidaVista) { bienvenidaVista = session.welcome; bienvenidaEn = performance.now(); view.cam.llegar(); fallo.quitar(); } // P1: each arrival starts in the world's view, facing its heading
    acc += dt;
    rafaga.rellenar(performance.now());
    if (acc >= TICK_MS) view.vr.ritmoMundo = session.ritmoMundo(); // VR asks for its human pace in the world's own (vr-paso.ts)
    while (acc >= TICK_MS) { if (rafaga.tomar()) tickJugador(); acc -= TICK_MS; } // E2E3: cap catch-up after a stall
    // v9: the determinism probe (a replay, ~60 ms on a PC, ~230 ms at 4x slower CPU) runs after the first frame, not before it
    if (session.welcome && !probe.done && (informe.primerCuadroMs || document.hidden)) runProbe();
    if (session.welcome && !informe.bienvenidaMs) { informe.bienvenidaMs = Math.round(performance.now()); carga.etapa("bienvenida"); }
    const pedidos = cargaOculta && !control.esperaMundo() ? null : suelosPedidos();
    const pendiente = pedidos ? sueloPendiente({ ...pedidos, naturalezaLista: view.naturaleza.activa, baseLista: view.espacioBase.activa }) : false; // B5: before this frame is drawn
    if (informe.bienvenidaMs && !mallaLista && !cargaOculta && carga.conMalla() && !pendiente && (view.espacioBase.activa || view.naturaleza.activa)) { mallaLista = true; carga.etapa("mundo"); } // H4 + B5: the ground (base or nature) is built
    if (probe.done && informe.primerCuadroMs && !informe.entrada) void enviarEntrada();
    // power policy (P2): skip the draw when hidden or when nothing changes; the 20 Hz ticks above never skip
    ctx.condicionesXR()?.tick(); // condiciones/c4: the bubble inside the headset (nothing to do unless the bubble is up and VR is presenting)
    presencia.cuadro(now);
    const guiaMueve = ctx.guia()?.cuadro(dt) ?? false; // M6: the guide's step (false and free when she is off)
    const enSecuencia = misiones.cuadro() || guiaMueve; // U14 (5): a sequence only this player sees moves its people (no work when none plays)
    const sig = lastSig; lastSig = signature();
    const xr = view.vr.active || view.ar.state !== "off";
    if (sig !== lastSig || keys.size > 0 || ctx.tocando() || xr || view.busy() || enSecuencia || (ctx.fundidor()?.activo() ?? false) || (ctx.adelanto()?.activo() ?? false)) lastActive = now;
    const active = now - lastActive < 600;
    const congelado = ctx.congelar(); // Y25: the hit pause holds the last picture for a few frames (the ticks above went on)
    if (congelado && !view.vr.active && !document.hidden) view.dibujarMarcas(); // EFX2: a mark alive keeps animating during the pause (the held scene is redrawn with only the marks moved)
    const cpuMs = relojDibujo.cuadro(now, dt, { hidden: document.hidden, active, congelado, xr });
    if (cpuMs !== null) {
      view.reguladorXR.cuadro(dt, cpuMs); // E2: the image size inside the headset (does nothing outside XR)
      frames++;
      // T1: interval between draws against the target of the moment. A gap of 1 s or more is a freeze, counted apart
      // (B5), unless the page was hidden or frozen meanwhile; draw calls, triangles, programs and pixel ratio ride along
      const programas = view.programas(); // the pulse never carried the programs: `cost.programs` was never set (the live meter reads them from three)
      if (lastDrawAt) medidorUI.cuadro({ dtMs: now - lastDrawAt, cpuMs, llamadas: cost.calls, triangulos: cost.triangles, programas, compilesTardios: view.compiles().tardias });
      medidorUI.pintar(now, { reposo: !active && !xr, topeFps: xr ? view.xrHz() || 72 : view.power.targetFps(active), ritmo: ctx.ritmoTexto() }); // rest is on purpose: the meter says so
      if (lastDrawAt) medidor.cuadro(now - lastDrawAt, cpuMs, xr ? view.xrHz() || 72 : view.power.targetFps(active), { dc: cost.calls, tri: cost.triangles, programas, ratio: xr ? view.reguladorXR.escala : view.power.pixelRatio(), xr, compilesTardios: view.compiles().tardias });
      if (lastDrawAt) view.posproceso.vigilar(now - lastDrawAt, active); // H12b: the effects' cost gate (level A only; a no-op when they are off)
      lastDrawAt = now;
      if (session.welcome && !informe.primerCuadroMs) { informe.primerCuadroMs = Math.round(performance.now()); primerCuadroDado(); }
      // MVL3 step 1 + B5 + C: fade the "Cargando" screen away once a frame was drawn with the ground built AND every piece within view
      // is ready (model, textures, shaders — view.cargaMundo()), or after the cap. The count is also what the screen writes («n de N piezas»).
      if (!cargaOculta && !ctx.salido()) {
        const mundo = view.cargaMundo();
        const tot = tienda.totales(IMAGEN_PX[view.entorno.nivel]).arranque, est0 = tienda.estadisticas();
        carga.piezas({ listas: mundo.listas, total: mundo.total, ...(tot > 0 ? { bytes: { listos: est0.bytesDescargados + est0.bytesDeCache, total: tot } } : {}) }); // M16: its bytes, from the manifest
        const msDesdeWelcome = informe.bienvenidaMs ? Math.round(performance.now()) - informe.bienvenidaMs : 0;
        const est = estadoCarga({ welcome: !!session.welcome, mundoRecibido: session.stats.snapshots > 0 && session.stats.snapshots !== ctx.snapshotsAlCorte(), primerCuadro: true, sueloPendiente: pendiente, piezasPendientes: piezasPendientes(mundo), msDesdeWelcome, topeMs: topeCarga });
        if (est !== "esperando") {
          cargaOculta = true; view.cargaOculta();
          carga.ocultar(() => {
            control.destapar();
            if (mundo.fallidas || est === "tope") anunciar(tx("Some parts of the world did not finish loading.", "Algunas piezas del mundo no terminaron de cargar."));
          });
          const pend = piezasPendientes(mundo);
          informe.carga = { ocultaMs: Math.round(performance.now()), msDesdeWelcome, piezas: mundo.total, pendientes: pend, tope: est === "tope" };
          if (est === "tope") console.warn(`[carga] the cap (${topeCarga / 1000} s) fired: the loading screen left with ${pend} of ${mundo.total} pieces still not ready${pendiente ? " and the ground still pending" : ""}`); // i18n-ok: developer log
          session.report({ k: "carga", ...informe.carga });
        }
      }
      if (cargaOculta && control.esperaMundo() && session.entity >= 0) {
        // Reuse neither the frame from the old connection nor a counter reset to zero.
        if (!pendiente && session.stats.snapshots > 0 && session.stats.snapshots !== ctx.snapshotsAlCorte()) {
          fallo.quitar();
          control.dibujar();
        } else if (!fallo.hay() && !ctx.salido() && !condiciones.cerrada() && !condiciones.estado.estallando && performance.now() - bienvenidaEn >= topeCarga) fallo.ofrecerMundo();
      }
    }
    if (now - fpsT >= 500) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; ctx.pintarHud(fps); }
  });

  return {
    /** How far the picture is between the last tick and the next (0..1). */
    mezcla: (): number => acc / TICK_MS,
    /** Frames per second of the last half second. */
    fps: (): number => fps,
    /** The last frame drawn: its draw calls, triangles and CPU time. */
    coste: (): typeof cost => cost,
  };
}
