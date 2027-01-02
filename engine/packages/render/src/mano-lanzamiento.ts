// TIR1: throwing with a bare hand in VR = opening the grip while the hand moves. Pure: the hands module feeds each hand's world
// position with a clock in ms and asks how fast (and which way) it moved over the last ~100 ms at the instant the grip opens.
// Same reading as salto-manos.ts (a span of samples, not frame to frame: a tracker slower than the renderer repeats poses, and a
// stalled frame must not read as a flick). The numbers are a first pass to adjust on a headset: a deliberate toss moves a hand
// 1.5-5 m/s; reaching for things and a hand just letting go stay under ~1 m/s.

/** Opening the grip slower than this (m/s) is a hand letting go, not a throw. */
export const LANZAR_MANO_MIN_MS = 1.2;
/** A hand speed (m/s) that counts as a full-force throw (charge 100). */
export const LANZAR_MANO_MAX_MS = 7;
/** Span of samples a velocity is read over (ms). */
export const LANZAR_MANO_VENTANA_MS = 100;
/** Faster than this (m/s) between two samples is tracking noise, never a hand. */
export const LANZAR_MANO_RUIDO_MS = 15;
/** Least span of samples (ms) to trust a velocity. */
const SPAN_MIN_MS = 30;
/** A gap this long (ms) between the last two samples is no reading. */
const HUECO_MS = 150;

type Muestra = { t: number; x: number; y: number; z: number };
export type VelocidadMano = { x: number; y: number; z: number; rapidez: number };

export function crearRastroMano() {
  const hist: Muestra[] = [];
  return {
    /** One position of the hand (metres, world) at a time (ms). */
    muestra(t: number, x: number, y: number, z: number): void {
      const u = hist[hist.length - 1];
      if (u && t - u.t >= HUECO_MS) hist.length = 0; // a stall: start over
      else if (u && t <= u.t) return;
      else if (u && Math.hypot(x - u.x, y - u.y, z - u.z) / ((t - u.t) / 1000) > LANZAR_MANO_RUIDO_MS) hist.length = 0; // a glitch: start over
      hist.push({ t, x, y, z });
      while (hist.length > 2 && t - hist[1].t >= LANZAR_MANO_VENTANA_MS) hist.shift();
    },
    /** The hand's velocity over the last LANZAR_MANO_VENTANA_MS ending at `t`, or null with too little history (or a stale one). */
    velocidad(t: number): VelocidadMano | null {
      const b = hist[hist.length - 1];
      if (!b || t - b.t >= HUECO_MS) return null;
      let a = hist[0];
      for (const m of hist) if (b.t - m.t >= LANZAR_MANO_VENTANA_MS) a = m; // the newest sample at/older than the window start
      const dt = (b.t - a.t) / 1000;
      if (dt * 1000 < SPAN_MIN_MS) return null;
      const x = (b.x - a.x) / dt, y = (b.y - a.y) / dt, z = (b.z - a.z) / dt;
      return { x, y, z, rapidez: Math.hypot(x, y, z) };
    },
    limpiar(): void { hist.length = 0; },
  };
}

/** A hand speed (m/s) → the throw's charge 0-100 (the server clamps again). Pure. */
export const fuerzaDeMano = (rapidez: number): number => Math.max(0, Math.min(100, Math.round((100 * rapidez) / LANZAR_MANO_MAX_MS)));
