// FPS1: frame pacing diagnosis. «Why does a strong PC draw at 30 fps?» The pulse says what the ENGINE asks (target) and what it
// spends (draw cost); this file adds what the BROWSER delivers (the raw requestAnimationFrame interval, measured by a probe of
// its own that draws nothing) and one plain verdict with the rule that gave it. It never changes a cap or a quality tier.
// Pure: no DOM, no three.js. The page wires it (apps/plaza/main.ts); docs/extender/ritmo-navegador.md.

export const MUESTRA_CUADROS = 120;      // intervals read per probe
export const CADA_MS = 30_000;           // between probes while the page is visible
export const TASAS_PANTALLA = [24, 30, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360];

export type Causa = "sin-datos" | "oculta" | "ok" | "motor" | "cpu" | "pantalla-o-gpu" | "irregular";

/** What the page reads once per probe (everything is optional on a browser that does not know it). */
export type Entorno = {
  visible: boolean; enIframe: boolean; dpr: number; lienzoPx: [number, number];
  hzPantalla: number | null;          // `screen.refreshRate`-like hint, only where the browser has one
  menosMovimiento: boolean; actualizacionLenta: boolean; // matchMedia: prefers-reduced-motion, (update: slow)
  videoCuadro: boolean;               // requestVideoFrameCallback exists
};

export type Medida = {
  n: number;                          // intervals measured
  fps: number;                        // frames per second the browser delivered (from the median interval)
  p50: number; p99: number; peor: number; min: number; // ms
};

export type Entrada = {
  medida: Medida | null;
  objetivoFps: number;                // what the engine asks now (its cap, battery mode included)
  costeMs: number;                    // draw cost of one frame (CPU side, p50)
  motorFps: number;                   // frames per second the engine really drew in the pulse window (0 = unknown)
  visible: boolean;
  hzPantalla: number | null;
};

export type Veredicto = { causa: Causa; regla: string; texto: string };

const r1 = (x: number): number => Math.round(x * 10) / 10;
const pct = (v: readonly number[], q: number): number => (v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : 0);

/** The distribution of raw intervals (ms, as the browser stamps them). Fewer than 10 intervals say nothing. */
export function medirIntervalos(ms: readonly number[]): Medida | null {
  const d = ms.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (d.length < 10) return null;
  const p50 = pct(d, 0.5);
  return { n: d.length, fps: r1(1000 / p50), p50: r1(p50), p99: r1(pct(d, 0.99)), peor: r1(d[d.length - 1]), min: r1(d[0]) };
}

/** The usual display rate nearest to a raw rate (for «the browser runs at half the screen's rate» checks). */
export const tasaCercana = (fps: number): number => TASAS_PANTALLA.reduce((a, b) => (Math.abs(b - fps) < Math.abs(a - fps) ? b : a));

/** The rule, in order. The first that matches wins; `regla` names it so a reader can check it by hand:
 *  1 no probe · 2 page hidden · 3 the engine itself draws well below what the browser offers (rest, battery, own cap), else fine when the
 *  browser delivers ≥ 85 % of what the engine asks ·
 *  4 below that, a draw that fills the frame → CPU-bound · 5 very uneven intervals (p99 > 1.6 × p50) → irregular ·
 *  6 otherwise the browser delivers a steady lower rate while the engine is idle most of the frame → the display, the compositor or the GPU holds it. */
export function veredictoRitmo(e: Entrada): Veredicto {
  const dar = (causa: Causa, regla: string, texto: string): Veredicto => ({ causa, regla, texto });
  const m = e.medida;
  if (!m) return dar("sin-datos", "1", "ritmo: aún sin medida del navegador");
  if (!e.visible) return dar("oculta", "2", "ritmo: página oculta, el navegador frena los cuadros a propósito");
  const hz = e.hzPantalla && e.hzPantalla > 0 ? `~${Math.round(e.hzPantalla)} Hz` : "?";
  const cab = `el navegador entrega ${Math.round(m.fps)} cuadros/s (pantalla ${hz}); el motor pide ${Math.round(e.objetivoFps)}; el dibujo cuesta ${r1(e.costeMs)} ms`;
  if (e.motorFps > 0 && e.motorFps < 0.8 * Math.min(m.fps, e.objetivoFps)) return dar("motor", "3", `${cab} → el motor dibuja menos (${Math.round(e.motorFps)} cuadros/s) que el navegador y que su tope: reposo, ahorro o tope propio`);
  if (m.fps >= 0.85 * e.objetivoFps) return dar("ok", "3", `${cab} → sin problema`);
  if (e.costeMs >= 0.8 * m.p50) return dar("cpu", "4", `${cab} → el dibujo llena el cuadro: límite de CPU`);
  if (m.p99 > 1.6 * m.p50) return dar("irregular", "5", `${cab} → cuadros irregulares (p99 ${m.p99} ms frente a ${m.p50} ms): tirones del navegador o del sistema`);
  const t = tasaCercana(m.fps), mitad = Math.abs(m.fps - t) <= 0.12 * t;
  const fijo = mitad && TASAS_PANTALLA.some((h) => h >= 2 * t - 1 && Math.abs(h / 2 - m.fps) <= 0.12 * m.fps);
  return dar("pantalla-o-gpu", "6", `${cab} → el motor va holgado: el tope viene de fuera (pantalla o compositor${fijo ? `, cadencia fija de ${t} cuadros/s` : ""}, ahorro de energía o GPU)`);
}

/** The raw frame probe. `raf` is the page's requestAnimationFrame; it draws nothing and keeps only one number per frame.
 *  Resolves with the intervals (ms), or null when the page was hidden while it ran. One probe at a time. */
export function sondearRitmo(o: { raf: (f: (t: number) => void) => number; visible: () => boolean; cuadros?: number }): Promise<number[] | null> {
  const total = (o.cuadros ?? MUESTRA_CUADROS) + 1, v: number[] = [];
  return new Promise((fin) => {
    let ant = -1, vistos = 0;
    const paso = (t: number): void => {
      if (!o.visible()) { fin(null); return; }
      if (ant >= 0) v.push(t - ant);
      ant = t;
      if (++vistos >= total) { fin(v); return; }
      o.raf(paso);
    };
    o.raf(paso);
  });
}
