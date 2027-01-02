// Walking by swinging the arms a little (t_d2f3e43c): the optional third way to walk with tracked hands. With the setting
// `controles.gestoAndarVR = brazos`, both hands (left free, no pinch) move to and fro as when you walk and you walk where the
// head looks; the bigger and quicker the swing, the faster you go, up to the stick's walking pace (never the run). Stop
// swinging and you stop within a moment. It is the comfortable alternative to «pinch and hold the arm up»; that one stays as it is.
// Pure maths: no THREE, no DOM, no clock (vr.ts gives each hand's position relative to the head and the frame time).
//
// Numbers are a first pass, NOT measured on a headset (nobody has swung arms in the Quest with this build yet):
//  · positions are taken RELATIVE TO THE HEAD, so the body's own movement and a head bob add nothing;
//  · speed of a hand = the straight-line change over the last ~100 ms, never frame to frame (a tracker slower than the renderer
//    repeats poses, and 1.5 mm of jitter at 72 Hz would read 0.15 m/s);
//  · BRAZOS_MIN_MS 0.2 / BRAZOS_TOPE_MS 0.8: a 10 cm to-and-fro at a walking cadence averages ~0.4 m/s per hand; a still hand
//    jitters under 0.05; a deliberate wave is over 1.5;
//  · BOTH hands must swing (the slower one counts): one hand gesturing, scratching or pointing never walks you.

/** A hand slower than this (m/s) is still: nothing. */
export const BRAZOS_MIN_MS = 0.2;
/** A hand this fast (m/s) gives the full walking pace. */
export const BRAZOS_TOPE_MS = 0.8;
/** Faster than this (m/s) is a tracking glitch, never an arm: the hand starts over. */
export const BRAZOS_MAX_MS = 4;
/** Span of samples a speed is read over (ms). */
export const BRAZOS_VENTANA_MS = 100;
/** Seconds the filter takes to follow a hand's speed up and down (63 %): bridges the arm's turn-around, where it is momentarily still. */
export const BRAZOS_SUAVE_S = 0.25;
/** The pace the full swing reaches, as a fraction of the stick's range: the one pinch-to-point uses (0.9 and up would run). */
export const BRAZOS_RITMO = 0.7;
/** A frame longer than this (s) is a stall: nothing is read from it. */
export const BRAZOS_DT_MAX_S = 0.25;

export type ManoBrazo = { lado: string; /** metres, relative to the head (any consistent frame) */ x: number; y: number; z: number };
type Muestra = { t: number; x: number; y: number; z: number };

export function crearAndarBrazos() {
  const hist = new Map<string, Muestra[]>();
  const suave = new Map<string, number>();
  let reloj = 0, vel = 0;

  function velocidad(lado: string, m: ManoBrazo): number | null {
    let h = hist.get(lado);
    if (!h) { h = []; hist.set(lado, h); }
    const u = h[h.length - 1];
    if (u && Math.hypot(m.x - u.x, m.y - u.y, m.z - u.z) / Math.max(1e-6, reloj - u.t) > BRAZOS_MAX_MS) { h.length = 0; suave.delete(lado); } // a joint that jumped
    h.push({ t: reloj, x: m.x, y: m.y, z: m.z });
    while (h.length > 2 && reloj - h[1].t >= BRAZOS_VENTANA_MS / 1000) h.shift();
    const a = h[0], b = h[h.length - 1];
    if (h.length < 2 || b.t - a.t < 0.04) return null;
    return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (b.t - a.t);
  }

  return {
    /** One frame. `manos`: the free tracked hands (no pinch, nothing held, not the watch's hand), `dt` seconds.
     *  Returns 0..1, the share of BRAZOS_RITMO to walk forward along the facing. */
    paso(dt: number, manos: ManoBrazo[]): number {
      if (!(dt > 0) || dt > BRAZOS_DT_MAX_S) { hist.clear(); suave.clear(); return vel; }
      reloj += dt;
      const aqui = new Set<string>();
      let minimo = Infinity;
      for (const m of manos) {
        if (![m.x, m.y, m.z].every(Number.isFinite)) continue;
        aqui.add(m.lado);
        const v = velocidad(m.lado, m);
        if (v === null) { minimo = 0; continue; }
        const k = 1 - Math.exp(-dt / BRAZOS_SUAVE_S);
        const s = (suave.get(m.lado) ?? 0) + (v - (suave.get(m.lado) ?? 0)) * k;
        suave.set(m.lado, s);
        minimo = Math.min(minimo, s);
      }
      for (const l of [...hist.keys()]) if (!aqui.has(l)) { hist.delete(l); suave.delete(l); } // a hand gone: start over
      const dos = aqui.has("izq") && aqui.has("der");
      const objetivo = dos && Number.isFinite(minimo) ? Math.max(0, Math.min(1, (minimo - BRAZOS_MIN_MS) / (BRAZOS_TOPE_MS - BRAZOS_MIN_MS))) : 0;
      vel = objetivo;
      return vel;
    },
    get velocidad(): number { return vel; },
    reset(): void { hist.clear(); suave.clear(); vel = 0; },
  };
}

// ---- effort: what the arms cost, so the two gestures can be compared with a number ----
/** A wrist this much (m) or more above the chest line (the head 0.25 m down) counts as «the arm is held up». */
export const ESFUERZO_ARRIBA_M = 0.05;
/** Where the chest line is below the head (m). */
export const PECHO_BAJO_CABEZA_M = 0.25;

/** Accumulates, over a stretch of walking, the metres each wrist travelled, the seconds the arm was held up, and the metres walked.
 *  `esfuerzo()` is what a person would feel: hand metres per metre walked and the share of the time with the arm up. */
export function crearMedidorEsfuerzo() {
  const antes = new Map<string, ManoBrazo>();
  let viaje = 0, arriba = 0, total = 0, andado = 0;
  return {
    muestra(dt: number, manos: ManoBrazo[], metrosAndados: number): void {
      if (!(dt > 0) || dt > BRAZOS_DT_MAX_S) { antes.clear(); return; }
      total += dt; andado += Math.max(0, metrosAndados);
      for (const m of manos) {
        const p = antes.get(m.lado);
        if (p) viaje += Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z);
        antes.set(m.lado, m);
        if (m.y > -PECHO_BAJO_CABEZA_M + ESFUERZO_ARRIBA_M) arriba += dt / Math.max(1, manos.length);
      }
    },
    esfuerzo(): { viajeManoM: number; manoPorMetro: number | null; brazoArribaPct: number; segundos: number } {
      return { viajeManoM: viaje, manoPorMetro: andado > 0 ? viaje / andado : null, brazoArribaPct: total > 0 ? Math.round((100 * arriba) / total) : 0, segundos: total };
    },
  };
}
