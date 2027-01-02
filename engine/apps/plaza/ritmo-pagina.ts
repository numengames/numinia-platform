// FPS1: the page's side of the frame pacing diagnosis (packages/render/src/ritmo-navegador.ts has the rule).
// Once after the first frame and then every CADA_MS while the page is visible, a probe of 120 requestAnimationFrame intervals
// (a callback that draws nothing; ~4 s at 30 fps, ~1 s at 120) tells what the browser delivers. Nothing runs in between,
// nothing is forced, no cap is touched. The latest result rides in the pulse (`ritmo`, `ritmoEntorno`), in the live meter's
// overlay (one line) and in `__numinia.ritmo`.
import { CADA_MS, medirIntervalos, sondearRitmo, veredictoRitmo, type Entorno, type Medida, type Veredicto } from "../../packages/render/src/ritmo-navegador.ts";

type Lectura = { medida: Medida | null; entorno: Entorno };
type Ventana = { cuadroMs: { p50: number }; costeMs: { p50: number } };

export function leerEntorno(w: Window & typeof globalThis, lienzo: { width: number; height: number } | null): Entorno {
  const hz = (w.screen as unknown as { refreshRate?: unknown }).refreshRate; // only where a browser offers it; no permission asked
  const mm = (q: string): boolean => { try { return !!w.matchMedia?.(q).matches; } catch { return false; } };
  return {
    visible: w.document.visibilityState === "visible", enIframe: w.parent !== w, dpr: w.devicePixelRatio || 1,
    lienzoPx: [lienzo?.width ?? 0, lienzo?.height ?? 0], hzPantalla: typeof hz === "number" && hz > 0 ? hz : null,
    menosMovimiento: mm("(prefers-reduced-motion: reduce)"), actualizacionLenta: mm("(update: slow)"),
    videoCuadro: "requestVideoFrameCallback" in HTMLVideoElement.prototype,
  };
}

/** The flags as one short text for the session log («iframe dpr2 1920x1080 rm»). */
export const textoEntorno = (e: Entorno): string => [e.enIframe ? "iframe" : "", `dpr${Math.round(e.dpr * 100) / 100}`, `${e.lienzoPx[0]}x${e.lienzoPx[1]}`, e.menosMovimiento ? "rm" : "", e.actualizacionLenta ? "lenta" : "", e.videoCuadro ? "rvfc" : ""].filter(Boolean).join(" ");

export function montarRitmo(o: { lienzo: () => { width: number; height: number } | null; objetivo: () => number; ventana?: Window & typeof globalThis }) {
  const w = o.ventana ?? (globalThis as unknown as Window & typeof globalThis);
  let ultima: Lectura | null = null, midiendo = false, temporizador: ReturnType<typeof setTimeout> | null = null;
  const medir = async (): Promise<Lectura | null> => {
    if (midiendo || w.document.visibilityState !== "visible") return null;
    midiendo = true;
    try {
      const v = await sondearRitmo({ raf: (f) => w.requestAnimationFrame(f), visible: () => w.document.visibilityState === "visible" });
      if (v) ultima = { medida: medirIntervalos(v), entorno: leerEntorno(w, o.lienzo()) };
      return ultima;
    } finally { midiendo = false; }
  };
  const siguiente = (ms: number): void => { temporizador = setTimeout(() => { void medir().finally(() => siguiente(CADA_MS)); }, ms); };
  return {
    /** Starts the probes: the first one `ms` from now (the page calls it after its first frame). */
    arrancar(ms = 3000): void { if (!temporizador) siguiente(ms); },
    medir,
    ultima: (): Lectura | null => ultima,
    /** The verdict over the last probe and the pulse window's numbers (engine frame interval and draw cost). */
    veredicto(vent: Ventana | null): Veredicto {
      const e = w.document.visibilityState === "visible";
      return veredictoRitmo({ medida: ultima?.medida ?? null, objetivoFps: o.objetivo(), costeMs: vent?.costeMs.p50 ?? 0, motorFps: vent && vent.cuadroMs.p50 > 0 ? 1000 / vent.cuadroMs.p50 : 0, visible: e, hzPantalla: ultima?.entorno.hzPantalla ?? null });
    },
    detener(): void { if (temporizador) clearTimeout(temporizador); temporizador = null; },
  };
}

/** What the pulse carries (all short; a report is at most 1000 bytes). Empty before the first probe. */
export function ritmoParaPulso(l: Lectura | null, v: Veredicto): Record<string, unknown> {
  if (!l?.medida) return {};
  const m = l.medida;
  return { ritmo: { fps: m.fps, p50: m.p50, p99: m.p99, peor: m.peor, min: m.min, hz: l.entorno.hzPantalla ?? undefined, causa: v.causa, regla: v.regla, texto: v.texto }, ritmoEntorno: textoEntorno(l.entorno) };
}
