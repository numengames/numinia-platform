// avatares-auto — the clips an avatar puts on by itself (ANI1): the fall loop, the hard landing, the floating of a flight and the
// lying pose of a downed person. (Picking something up is the «coger» move: features/cogibles plays it when the server confirms.)
// Pure: no three, no DOM, no clock of its own (the caller gives `ahora` in ms and `dt` in s), so test/avatares-auto.test.ts reads every
// threshold. It lives in the late half (avatares-vrm.ts re-exports it): none of it is in the first load.
// The same policy runs for you and for everybody else, and reads only what every screen already has of every body: its height frame by
// frame (the smoothed vertical speed seguirVuelo keeps), its horizontal speed, a flight flag and a downed flag. Nothing new on the wire.
// Docs: docs/extender/animaciones-auto.md.
import { ATERRIZAJE_SIN_CARRERA_MS, ritmoVoltereta } from "./avatares-politica.ts";
import type { Estado, Movimiento } from "./avatares-politica.ts";

/** The house clips this policy asks for (activos/animaciones/): the fall loop, the hard landing, the floating, the lying pose. */
export const CLIP_CAER = "caer", CLIP_ATERRIZAR = "aterrizar", CLIP_FLOTAR = "flotar", CLIP_DERRIBADO = "caer-muerto";
/** The two clips a real fall needs: fetched together once a body is clearly falling (never for an ordinary jump that is only coming down). */
export const CLIPS_CAIDA: readonly string[] = [CLIP_CAER, CLIP_ATERRIZAR];

/** A body is falling once it has been going down for this long (s). An ordinary jump (about 0.27 s from the moment it goes faster than CAIDA_VY_MS to the last 15 cm), the flip of a second jump and a step off a kerb never get there; a drop of about 2 m or more does. */
export const CAIDA_RETARDO_S = 0.35;
/** Going down faster than this (m/s, the smoothed vertical speed seguirVuelo keeps) counts as falling time; the top of a jump hangs slower. */
export const CAIDA_VY_MS = 1;
/** Touching the ground at more than this (m/s down, smoothed: about 1.2 m/s under the real speed) is a hard landing: about a 4 m drop from rest (3 m: 9 m/s, soft; 5 m: 12.5, hard).
 * The sim lands an ordinary jump at 7.7 m/s real (6.2 smoothed): soft; a second jump is a flip and is never counted (test/avatares-auto.test.ts measures all of it). */
export const ATERRIZAJE_DURO_MS = 10.5;
/** A hard landing lasts this long (s): the clip is sped up to fit (`ritmoAterrizar`), then the speed-driven clip fades back in. */
export const ATERRIZAJE_DURO_S = 0.8;
/** The most the landing clip is sped up. */
export const RITMO_ATERRIZAR_MAX = 2.5;

/** Playback rate of the landing clip (`duracionClip` s long) so the whole crouch fits ATERRIZAJE_DURO_S; 1 while its length is unknown. */
export const ritmoAterrizar = (duracionClip: number): number => (duracionClip > 0 ? Math.min(RITMO_ATERRIZAR_MAX, Math.max(1, duracionClip / ATERRIZAJE_DURO_S)) : 1);

/** The lying pose of a downed person, as the move machinery plays it: the house «dead» clip once, then held (`quedarse`), the body put on the
 * floor (`suelo`), and kept for as long as the server says they are down, whatever pushes them (`sujeto`; the 24 h are only a ceiling). */
export const MOV_DERRIBADO: Movimiento = { id: "derribado", clips: [CLIP_DERRIBADO], modo: "quedarse", hastaS: 86400, viva: false, suelo: true, sujeto: true };

/** What the page keeps of one body that this policy reads (the avatar of avatares.ts has all of it; one `auto` per body, made on first use). */
export type Cuerpo = {
  /** «saltar» = more than 0.15 m over the ground under it (avatares-politica.ts estadoPor) */
  estado: Estado;
  /** smoothed vertical speed (m/s, up positive) as seguirVuelo keeps it, and when the flip of a second jump began (ms on the caller's clock; null = none) */
  vuelo: { vy: number; volteretaDesde?: number | null };
  /** horizontal speed of the body now (m/s) */
  marcha: { velocidad: number };
  /** when the landing window ends (ms on the caller's clock): the page's own squat sets it, a hard landing lengthens it */
  aterrizaHasta?: number;
  /** the climb story's tracker on the body, when it has one (`activa` = on a face now, `peso` = its pose still fading out): nothing is chosen here while it climbs */
  trepa?: { activa: boolean; peso: number };
  auto?: Auto;
};
/** What to put on the body. `clip` = null leaves the speed-driven one; `movimiento` = the lying move to keep playing, `quitar` = the frame it must go
 * (the person got up); `pedir` = clips to fetch now. One object per body, reused every frame (no allocation). */
export type Decision = { clip: string | null; ritmo: number; unaVez: boolean; movimiento: Movimiento | null; quitar: boolean; pedir: readonly string[] | null };
/** One body's memory between frames. */
export type Auto = { decision: Decision; enAire: boolean; caidaS: number; impacto: number; duro: boolean; conMov: boolean };

export const nuevoAuto = (): Auto => ({
  decision: { clip: null, ritmo: 1, unaVez: false, movimiento: null, quitar: false, pedir: null },
  enAire: false, caidaS: 0, impacto: 0, duro: false, conMov: false,
});

/**
 * One frame for one body (`dt` s since the last one, `ahora` ms on the caller's clock). `volando` = a flight flag is on for it; `derribado` = the
 * server says it is down; `reducido` = «reduce motion» (no landing squat, no floating bob); `durDe` = the length of a clip (s) once it is loaded.
 * Returns what to put on the body: the object is `a.auto.decision`, reused, and `clip` null means «leave the speed-driven clip and the small squat
 * of a soft landing as they are». Priorities, highest first: climbing (not ours: nothing) > downed (the lying move) > flying (the floating loop) >
 * falling (the fall loop) > a hard landing (once). A hard landing also lengthens `a.aterrizaHasta`, so the page keeps drawing while it plays.
 */
export function decidirAuto(a: Cuerpo, volando: boolean, derribado: boolean, reducido: boolean, ahora: number, dt: number, durDe: (clip: string) => number | undefined): Decision {
  const s = a.auto ??= nuevoAuto(), d = s.decision;
  const enAire = a.estado === "saltar", trepando = a.trepa !== undefined && (a.trepa.activa || a.trepa.peso > 0);
  // the flip of a second jump owns the air while it plays (avatares.ts draws it over everything but the lying pose): not a fall either
  const largoFlip = durDe("rodar") ?? 0, desdeFlip = a.vuelo.volteretaDesde ?? null, flip = desdeFlip !== null && ahora - desdeFlip < (largoFlip / ritmoVoltereta(largoFlip)) * 1000;
  // a body that flies, is down, climbs or flips is not falling: its counters stay at zero, so a flight that ends in the air starts its fall from there
  const cae = enAire && !volando && !derribado && !trepando && !flip;
  if (cae) {
    const vy = a.vuelo.vy;
    s.caidaS = vy < -CAIDA_VY_MS ? s.caidaS + dt : 0;
    s.impacto = vy < 0 ? -vy : 0; // the last speed seen in the air: the body is on the ground the frame it lands
  } else {
    // the frame it touches the ground (not the frame something else takes over in the air): a hard landing when it came down fast enough and does not run on
    if (s.enAire && !enAire && s.impacto >= ATERRIZAJE_DURO_MS && a.marcha.velocidad < ATERRIZAJE_SIN_CARRERA_MS && !reducido && !volando && !derribado && !trepando) { s.duro = true; a.aterrizaHasta = ahora + ATERRIZAJE_DURO_S * 1000; }
    s.caidaS = 0; s.impacto = 0;
  }
  s.enAire = cae;
  d.clip = null; d.ritmo = 1; d.unaVez = false; d.movimiento = null; d.quitar = false;
  d.pedir = s.caidaS >= CAIDA_RETARDO_S ? CLIPS_CAIDA : null; // the files are asked for the moment the fall is clear, never for an ordinary jump
  if (trepando) return d;
  if (derribado) { s.conMov = true; d.movimiento = MOV_DERRIBADO; return d; }
  if (s.conMov) { s.conMov = false; d.quitar = true; } // the person got up: the lying move goes this frame
  if (volando && !reducido) { d.clip = CLIP_FLOTAR; return d; }
  if (s.caidaS >= CAIDA_RETARDO_S) { d.clip = CLIP_CAER; return d; }
  if (s.duro && a.estado === "quieto" && ahora < (a.aterrizaHasta ?? 0)) { d.clip = CLIP_ATERRIZAR; d.ritmo = ritmoAterrizar(durDe(CLIP_ATERRIZAR) ?? 0); d.unaVez = true; return d; }
  s.duro = false;
  return d;
}
