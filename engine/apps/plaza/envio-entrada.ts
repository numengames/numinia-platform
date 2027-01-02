// What the page tells the server about itself: how this player entered, a pulse of how it goes, entering and leaving a
// headset, and the console's errors. It owns the measures the pulse reads. apps/plaza/main.ts mounts it once.
import { createView, leerAparato, leerBateria, medidorDeCuadros } from "../../packages/render/src/index.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import { marcaQA, type estadoQA } from "../../packages/client/src/qa.ts";
import { alPrimerCuadro } from "./primer-cuadro.ts";
import { montarMedidorPuerta } from "./medidor-puerta.ts"; // MIS-200 t_ee19c84b: the live frame meter (`?medidor`, `__numinia.medidorVivo`)
import { crearCapturaConsola, modoCompleto, COMPLETO, POR_DEFECTO } from "./consola-informe.ts"; // QA gap 4: error report, full mode behind ?qa=consola

/** What the page has seen of its own entry; the display loop fills it and the reports read it. */
export type Informe = { entrada: boolean; bienvenidaMs: number; primerCuadroMs: number; oculta: boolean; pulsos: number; carga?: { ocultaMs: number; msDesdeWelcome: number; piezas: number; pendientes: number; tope: boolean } };

/** What the reports borrow from the page. */
export type ContextoEnvio = {
  view: Awaited<ReturnType<typeof createView>>;
  session: ClientSession;
  params: URLSearchParams;
  /** The determinism probe's result (the page runs it). */
  probe: { browser: number; server: number; ms: number };
  qaAhora(): ReturnType<typeof estadoQA>;
};

export function montarEnvioEntrada(ctx: ContextoEnvio) {
  const { view, session, params, probe, qaAhora } = ctx;

  // ---- T1: tell the server how this player entered and how it is going (device, browser, XR, frames, ping,
  // battery; no personal data). The server keeps it per session: GET /sesiones, npm run sesiones. ?pulso=ms ----
  const PULSO_MS = Math.max(1000, Number(params.get("pulso")) || 10_000);
  const medidorUI = montarMedidorPuerta({ activo: params.has("medidor"), view });
  const medidor = medidorDeCuadros();
  // FPS1: what the browser delivers (raw requestAnimationFrame probe) and a plain verdict; the module loads after the first frame, nothing is forced
  let ritmo: ReturnType<typeof import("./ritmo-pagina.ts").montarRitmo> | null = null, ritmoMod: typeof import("./ritmo-pagina.ts") | null = null, ritmoTexto = "", ritmoVentana: { cuadroMs: { p50: number }; costeMs: { p50: number } } | null = null;
  const ritmoActualizar = (): Record<string, unknown> => { if (!ritmo || !ritmoMod) return {}; const v = ritmo.veredicto(ritmoVentana); ritmoTexto = ritmo.ultima()?.medida ? v.texto : ""; return ritmoMod.ritmoParaPulso(ritmo.ultima(), v); };
  alPrimerCuadro(() => import("./ritmo-pagina.ts").then((m) => { ritmoMod = m; ritmo = m.montarRitmo({ lienzo: () => view.renderer.domElement, objetivo: () => (view.vr.active || view.ar.state !== "off" ? view.xrHz() || 72 : view.power.stats.targetFps) }); ritmo.arrancar(); }));
  medidor.vigilar(); // B5: a hidden or frozen page is a pause, not a freeze; Long Animation Frames where the browser has them
  const informe: Informe = { entrada: false, bienvenidaMs: 0, primerCuadroMs: 0, oculta: false, pulsos: 0 }; // C: `carga` = how the loading screen left (when, with how many pieces not ready, by the cap or not)
  let bateria: { nivel: number; cargando: boolean } | null = null;
  const modo = () => (view.vr.active ? "vr" : view.ar.state !== "off" ? "ar" : "plano");
  const enviarEntrada = async () => {
    informe.entrada = true;
    const [vr, ar] = await Promise.all([view.vrSupported(), view.arSupported()]);
    const aparato = await leerAparato({ backend: view.backend, gpu: await view.gpu(), xr: { vr, ar } });
    const r: Record<string, unknown> = { k: "entrada", ...aparato, tiempos: { bienvenidaMs: informe.bienvenidaMs, primerCuadroMs: informe.primerCuadroMs, huellaMs: probe.ms }, huellaIgual: probe.browser === probe.server, origen: location.protocol.replace(":", ""), motorPagina: "plaza", ...marcaQA(qaAhora()) };
    if (!session.report(r)) session.report({ ...r, ua: String(r.ua).slice(0, 60), gpu: String(r.gpu).slice(0, 60) }); // too long: shorter texts
  };
  setInterval(async () => {
    if (!informe.entrada) return;
    bateria = (await leerBateria()) ?? bateria;
    const s = session.stats, mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const ventana = medidor.ventana(); ritmoVentana = ventana;
    session.report({
      k: "pulso", modo: modo(), ...ventana, ...ritmoActualizar(), objetivoFps: view.vr.active || view.ar.state !== "off" ? view.xrHz() || 72 : view.power.stats.targetFps,
      hzXR: view.xrHz(), escala: view.power.scale, modoBateria: view.power.battery, rttMs: s.rttMs, correcciones: s.corrections, visibles: s.visible,
      oculta: informe.oculta || document.hidden, bateria: bateria ?? undefined, errores: consola.resumen().errores, memoriaMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : undefined, ...marcaQA(qaAhora()),
    });
    informe.oculta = document.hidden; informe.pulsos++;
  }, PULSO_MS);
  addEventListener("visibilitychange", () => { if (document.hidden) informe.oculta = true; });
  let modoAntes = "plano";
  setInterval(() => { const m = modo(); if (m !== modoAntes) { session.report({ k: "xr", modo: m === "plano" ? modoAntes : m, accion: m === "plano" ? "sale" : "entra", detalle: m === "plano" ? "" : `${view.xrHz() || "?"} Hz` }); modoAntes = m; } }, 250);
  // QA gap 4: what the page's console tells the session log. Every player: 5 errors of 160 characters. With `?qa=consola`: 50 of each, a stack, and the warnings.
  const consola = crearCapturaConsola({ ...(modoCompleto(location.search) ? COMPLETO : POR_DEFECTO), report: (r) => session.report(r) });
  addEventListener("error", (e) => consola.error(e.message, `${(e.filename ?? "").split("/").pop()}:${e.lineno}`, (e.error as { stack?: unknown } | null)?.stack));
  addEventListener("unhandledrejection", (e) => { const r = e.reason as { message?: unknown; name?: unknown; stack?: unknown } | null | undefined; consola.error(r === undefined || r === null ? `rechazo sin motivo (${modo()})` : r.message ?? r.name ?? r, "promesa", r?.stack); }); // i18n-ok: developer log / diagnostics report, not shown to the player
  if (consola.resumen().completo) { const avisar = console.warn.bind(console); let dentro = false; console.warn = (...a: unknown[]) => { avisar(...a); if (dentro) return; dentro = true; try { consola.aviso(a.map((x) => (typeof x === "string" ? x : x instanceof Error ? x.message : String(x))).join(" ")); } finally { dentro = false; } }; }

  return {
    informe, enviarEntrada, medidor, medidorUI,
    /** The meter's line about the browser's frame rate; "" until measured. */
    ritmoTexto: (): string => ritmoTexto,
    /** `__numinia.ritmo`, for automated checks. */
    ritmoPruebas: { medir: () => ritmo?.medir() ?? Promise.resolve(null), ultima: () => ritmo?.ultima() ?? null, veredicto: () => (ritmoActualizar(), ritmo?.veredicto(ritmoVentana) ?? null) },
  };
}
