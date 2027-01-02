// estela-politica: the rules of a dash's trail (pure, tested; the drawing is estela.ts). A few after-images of the body are left along the
// path the dash took and fade out in under half a second, the ones near the start first. The numbers are here so they can be checked:
// the cost of the trail is at most MAX_ESTELAS × FANTASMAS instances of one small mesh in ONE draw call, and nothing at all when idle.
// Timing (IMP2): the body glides over the dash (impulso-deslizar.ts), so each after-image appears when the body passes it, on the same
// eased curve, and fades from there: the trail follows the body instead of flashing along the whole path at once. With `durMs` = 0
// («reduce motion», or a caller that does not glide) every after-image appears at once, as before.
import { inversaSuave } from "./impulso-deslizar.ts";
/** After-images per trail. */
export const FANTASMAS = 6;
/** How long the last (nearest the arrival) after-image lasts, ms. The first lasts half of it. */
export const VIDA_MS = 450;
/** Trails alive at once (a crowd dashing: the oldest is dropped). */
export const MAX_ESTELAS = 4;
/** A dash shorter than this (m) leaves no trail (it would be a blob on the body). */
export const MIN_M = 0.8;

export type Punto = { x: number; y: number; z: number };
export type Tramo = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

/** Where the after-images stand: evenly along the path, none on the start or the end (the body is there). */
export function fantasmas(t: Tramo, n = FANTASMAS): Punto[] {
  const out: Punto[] = [];
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; out.push({ x: t.x0 + (t.x1 - t.x0) * k, y: t.y0 + (t.y1 - t.y0) * k, z: t.z0 + (t.z1 - t.z0) * k }); }
  return out;
}

/** The life of after-image `i` of `n` in ms: 50 % of VIDA_MS at the start of the path up to 100 % at the end. */
export const vidaDe = (i: number, n = FANTASMAS): number => VIDA_MS * (0.5 + (0.5 * (i + 1)) / n);

/** How long an after-image takes to light up once the body passes it, ms (when the body glides). */
export const SUBE_MS = 70;

/** Ms after the dash starts at which the body passes after-image `i` of `n` (0 when the body does not glide). */
export const naceEn = (i: number, durMs = 0, n = FANTASMAS): number => (durMs > 0 ? durMs * inversaSuave((i + 0.5) / n) : 0);

/** Brightness 0..1 of after-image `i` `edadMs` after the dash started (0 = not there yet, or gone). `durMs` = how long the body glides (0 = no glide). */
export function brillo(i: number, edadMs: number, n = FANTASMAS, durMs = 0): number {
  const t = edadMs - naceEn(i, durMs, n);
  if (t < 0) return 0;
  return Math.max(0, Math.min(durMs > 0 ? t / SUBE_MS : 1, 1 - t / vidaDe(i, n)));
}

/** Scale of an after-image: it thins a little while it fades, unless «reduce motion» (then it only fades, never changes shape). */
export const escalaDe = (b: number, quieto: boolean): number => (quieto ? (b > 0 ? 1 : 0) : b > 0 ? 0.6 + 0.4 * b : 0);

/** Is the trail over (every after-image gone)? */
export const terminada = (edadMs: number, n = FANTASMAS, durMs = 0): boolean => edadMs >= naceEn(n - 1, durMs, n) + vidaDe(n - 1, n);

/** Does this dash leave a trail? */
export const dejaEstela = (t: Tramo): boolean => Math.hypot(t.x1 - t.x0, t.z1 - t.z0) >= MIN_M;

// ---- DSH2: the blink (a dash reads as a short teleport) ----
// Besides the after-images along the way, the dash leaves a silhouette where the body WAS (it fades out fast) and a ring on the ground at
// both ends: at the start it opens (the body leaves), at the end it closes in (the body lands). All of it is a few more instances of the
// same two small meshes, nothing per frame when idle. «Reduce motion»: the rings keep their size and only fade.
/** How long a ring on the ground lasts, ms. */
export const ANILLO_MS = 260;
/** How long the silhouette left at the start lasts, ms (half of the first after-image's life: it is the quickest thing in the effect). */
export const SILUETA_MS = 220;
/** Rings per trail (the start and the end). */
export const ANILLOS = 2;
/** The ring's radius multiplier at its widest and narrowest (m, of a unit ring that is 1 m across). */
export const ANILLO_ANCHO = 1.5, ANILLO_ESTRECHO = 0.5;

/** The silhouette left at the start `edadMs` after the dash began: full, then gone (0..1). */
export const brilloSilueta = (edadMs: number): number => (edadMs < 0 ? 0 : Math.max(0, 1 - edadMs / SILUETA_MS));

/** One ring: `fin` false = the start (it opens), true = the end (it closes in); `edadMs` counted from its own beginning (the start: the dash's; the end: when the body arrives). */
export function anillo(fin: boolean, edadMs: number, quieto: boolean): { brillo: number; escala: number } {
  if (edadMs < 0 || edadMs >= ANILLO_MS) return { brillo: 0, escala: 0 };
  const u = edadMs / ANILLO_MS;
  const brillo = (fin ? 0.9 : 1) * (1 - u);
  const escala = quieto ? 1 : fin ? ANILLO_ANCHO + (ANILLO_ESTRECHO - ANILLO_ANCHO) * u : ANILLO_ESTRECHO + (ANILLO_ANCHO - ANILLO_ESTRECHO) * u;
  return { brillo, escala };
}

/** Is the whole effect over? (the rings and the silhouette end before the after-images; kept as one question for the drawing). */
export const efectoTerminado = (edadMs: number, durMs = 0, n = FANTASMAS): boolean => terminada(edadMs, n, durMs) && edadMs >= durMs + ANILLO_MS && edadMs >= SILUETA_MS;
