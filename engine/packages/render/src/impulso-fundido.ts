// impulso-fundido (DSH3): the drawn body of a dash fades out as it leaves and back in as it lands (a blink, not a slide). Pure and tested; the
// page calls `cuadro` once per frame ONLY while a fade is alive (nothing when idle) and the avatars apply the opacity to the body
// (avatares-fundido.ts). ONLY THE PICTURE: the true position, the cooldown and the state are never touched.
// Timing rides on the same glide as the trail (impulso-deslizar.ts): the body is mostly gone while it travels and solid again when it lands.
// «Reduce motion»: the body does not glide, so it only dips and returns in a short fade (never fully gone).
import { acotar } from "./mates.ts";

/** The lowest opacity of a dash (the body is a ghost, never invisible: you keep seeing where you are). */
export const OPACIDAD_MIN = 0.12;
/** «Reduce motion»: a gentler dip. */
export const OPACIDAD_MIN_QUIETO = 0.45;
/** «Reduce motion»: the whole dip lasts this long (ms). */
export const QUIETO_MS = 200;
/** Share of the glide spent fading out, then holding, then fading back in (the rest). */
export const BAJA = 0.25, SOSTIENE = 0.6;
/** A dash shorter than this (m) does not fade the body (same rule as the trail). */
export const MIN_M = 0.8;
/** A fade whose end never came (a dropped message) is dropped after this long (ms). */
export const CADUCA_MS = 2500;


/** Opacity 0..1 of the body `edadMs` after the dash began; `durMs` = how long the body glides (0 = it does not: «reduce motion»). 1 before and after. */
export function opacidadCuerpo(edadMs: number, durMs: number, quieto = false): number {
  if (!(edadMs > 0)) return 1;
  if (quieto || !(durMs > 0)) {
    if (edadMs >= QUIETO_MS) return 1;
    const u = edadMs / QUIETO_MS; // down in the first half, up in the second
    return 1 - (1 - OPACIDAD_MIN_QUIETO) * (u < 0.5 ? u * 2 : (1 - u) * 2);
  }
  const u = edadMs / durMs;
  if (u >= 1) return 1;
  if (u < BAJA) return 1 - (1 - OPACIDAD_MIN) * (u / BAJA);
  if (u < SOSTIENE) return OPACIDAD_MIN;
  return OPACIDAD_MIN + (1 - OPACIDAD_MIN) * acotar((u - SOSTIENE) / (1 - SOSTIENE), 0, 1);
}

/** How long a fade lasts in ms (to know when it is over). */
export const duracionFundido = (durMs: number, quieto = false): number => (quieto || !(durMs > 0) ? QUIETO_MS : durMs);

export type Clave = number | "yo";
export type Fundidor = {
  /** A dash of `clave` ("yo" = this page's own body) of `metros`, whose body glides `durMs` (0 = it does not). `retrasoMs` = wait before it starts (others are drawn late). */
  poner(clave: Clave, metros: number, ahora: number, durMs: number, retrasoMs?: number, quieto?: boolean): void;
  /** Once per frame while `activo()`: `aplicar(clave, opacidad)` for each live fade; the last call of each is 1 (the body is restored). */
  cuadro(ahora: number, aplicar: (clave: Clave, opacidad: number) => void): void;
  activo(): boolean;
};

export function crearFundidor(): Fundidor {
  const vivos = new Map<Clave, { desde: number; dur: number; quieto: boolean; ms: number }>();
  return {
    poner(clave, metros, ahora, durMs, retrasoMs = 0, quieto = false) {
      if (!(metros >= MIN_M)) return;
      vivos.set(clave, { desde: ahora + Math.max(0, retrasoMs), dur: durMs, quieto, ms: duracionFundido(durMs, quieto) });
    },
    cuadro(ahora, aplicar) {
      for (const [k, v] of vivos) {
        const edad = ahora - v.desde;
        if (edad >= v.ms || ahora - (v.desde) > CADUCA_MS) { vivos.delete(k); aplicar(k, 1); continue; }
        if (edad > 0) aplicar(k, opacidadCuerpo(edad, v.dur, v.quieto));
      }
    },
    activo: () => vivos.size > 0,
  };
}
