// avatares-trepar — when a drawn body is climbing, and how its climbing pose plays (TRE2). Pure numbers, no three.js, tested in Node.
// The simulation climbs (features/trepar, sim 11) and tells nobody which body is on a face: the snapshot only carries positions. So every page works
// it out from what it sees of a body: it rises (or comes down) at climbing speed, or traverses steadily off the ground, with a climbable face
// against it (`cara`, the page's own prediction asks the same sim code the server runs). A jump, a fall, a lift and a walk fail one of the three,
// so the pose never shows when the body is not on a face. A world with climbing off has no climbable faces: nothing here ever turns on.

/** The simulation's climbing speed (m/s): TREPAR_V × TICK_HZ (packages/sim; test/trepar-pose.test.ts checks they agree). */
export const TREPAR_MS = 1.5;
/** How far from the climbing speed a body's steady vertical speed may be and still count as climbing (m/s): a jump crosses this band in 0.05 s. */
export const TOLERANCIA_MS = 0.45;
/** The most a climbing body moves sideways (m/s): the simulation holds it on the face. */
export const LATERAL_MAX_MS = 0.4;
/** Seconds the three conditions must hold in a row before the pose starts, and seconds one of them may fail before it ends. */
export const ENTRA_S = 0.15, SUELTA_S = 0.3;
/** Seconds the pose takes to come in and go out (a weight 0..1). */
export const FUNDIDO_S = 0.2;
/** The speed is smoothed over this many seconds (the snapshots arrive at 10 Hz). */
export const SUAVE_TAU_S = 0.1;
/** A body that moves more than this in one frame (a mantle onto the top, a teleport) has left the face: the speed is not read across it (m). */
export const SALTO_MAX_M = 0.6;
/** …plus this much per second of frame (m/s: twice the climbing speed, so a slow frame is not taken for a teleport). */
export const SALTO_POR_S = 3;
/** The clip is one metre of face per cycle; the fallback pose reaches with one arm per this many metres climbed (m). */
export const CICLO_M = 1;
export const CICLO_POSE_M = 0.5;

/** MIS-044: once on the face, a body off the ground that holds still (under a ceiling) or goes along it stays on it. */
export const COLGADO_M = 0.25; // feet this far over the ground: off it
export const QUIETO_MS = 0.4;  // vertical speed under this: not rising or falling
export const TRAVESIA_MAX_MS = 1.6;
/** MIS-046: the pull over the edge (m/s, the simulation's TREPAR_IMPULSO), and the seconds at an edge before the pose starts: a jump that passes one
 * keeps none of these speeds for two ticks in a row. */
export const IMPULSO_MS = 3, ENTRA_BORDE_S = 0.11;
/** `falta` = metres up to the top, only when the body hangs from the edge. */
export type CaraAhora = (x: number, y: number, z: number) => { sx: number; sz: number; falta?: number } | null;

export type Trepa = {
  x: number; y: number; z: number; listo: boolean; // where the body was last frame
  vy: number; lateral: number;                      // smoothed vertical and sideways speed (m/s)
  dentro: number; fuera: number;                    // seconds the conditions hold / fail in a row
  activa: boolean; peso: number;                    // is the body on the face now; how much of the pose is on (0..1, eased)
  fase: number;                                     // 0..1: the reach of the fallback pose, advanced by the height climbed
  rumbo: number;                                    // three's rotation.y that faces the face (valid while `activa`)
  filo: boolean;                                    // MIS-046: the last hold was the top edge
  bajadaBorde?: number;                             // steady hip drop on the lip, without the reach sway
  travesia?: number; // signed speed along the wall, not the approach speed
  tangente?: boolean; // a jump can start sliding along a face before the catch is confirmed
  puesta?: boolean;                                 // MIS-046: the drawn body wears the climb now
};
export const nuevaTrepa = (): Trepa => ({ x: 0, y: 0, z: 0, listo: false, vy: 0, lateral: 0, dentro: 0, fuera: 0, activa: false, peso: 0, fase: 0, rumbo: 0, filo: false });

/** Is this steady vertical speed (m/s) a climb, up or down? */
export const velocidadDeTrepar = (vy: number): boolean => Math.abs(Math.abs(vy) - TREPAR_MS) <= TOLERANCIA_MS;

/** The heading that faces INTO a face whose unit direction is (sx, sz) (the simulation's `Cara`), as three's rotation.y (the walk heading is atan2(vx, vz)). */
export const rumboHaciaCara = (sx: number, sz: number): number => Math.atan2(sx, sz);

/**
 * One frame. `x, y, z` = where the body is drawn (feet height), `dt` seconds since the last frame, `cara(x, y, z)` = the face against the body, or null
 * (asked only when the speed already looks like climbing, so a world with nothing climbable pays a few multiplications per body).
 * Returns true while the body is climbing.
 */
export function seguirTrepa(t: Trepa, x: number, y: number, z: number, dt: number, cara: CaraAhora, colgado = false): boolean {
  if (!(dt > 0)) return t.activa;
  const dx = x - t.x, dz = z - t.z, dy = y - t.y, dl = Math.hypot(dx, dz);
  const salto = !t.listo || Math.hypot(dl, dy) > SALTO_MAX_M + SALTO_POR_S * dt; // a slow frame (a loaded phone) moves a body further: the limit grows with it
  if (salto) { t.travesia = 0; t.vy = 0; t.lateral = 0; t.dentro = 0; if (t.activa) t.fuera = Math.max(t.fuera, SUELTA_S); }
  else {
    const k = 1 - Math.exp(-dt / SUAVE_TAU_S);
    t.vy += (dy / dt - t.vy) * k;
    t.lateral += (dl / dt - t.lateral) * k;
    // A traverse alternates holds too. Ignore depth jitter and keep the last hold when stopped.
    const lateral = t.activa && colgado && Math.abs(dy) <= QUIETO_MS * dt
      ? (x-t.x)*Math.cos(t.rumbo) - (z-t.z)*Math.sin(t.rumbo) : 0;
    const avance = Math.abs(lateral) > 0.02*dt ? lateral : 0;
    t.travesia = avance / dt;
    t.fase = (((t.fase + (avance || dy) / CICLO_POSE_M) % 1) + 1) % 1;
  }
  t.x = x; t.y = y; t.z = z; t.listo = true;
  let c: ReturnType<CaraAhora> = null;
  // MIS-046: the speed of this very frame too: the smoothed one still remembers the run (or the walk to the edge) for a third of a second
  const vy = salto ? Infinity : dy / dt, lado = salto ? Infinity : dl / dt;
  const parece = !salto && ((velocidadDeTrepar(t.vy) && t.lateral <= LATERAL_MAX_MS)
    || (velocidadDeTrepar(vy) && lado <= LATERAL_MAX_MS)
    || (colgado && t.activa && Math.abs(t.vy) <= QUIETO_MS && t.lateral <= TRAVESIA_MAX_MS)); // MIS-044: hanging, or a boulder-style traverse
  const filo = !parece && colgado && (Math.abs(vy) <= QUIETO_MS || velocidadDeTrepar(vy) || Math.abs(Math.abs(vy) - IMPULSO_MS) <= TOLERANCIA_MS);
  if (parece || filo) c = cara(x, y, z);
  t.tangente = false;
  if (filo && c && c.falta === undefined) {
    // A remote may enter view halfway along a traverse. Require the simulation's 1 m/s
    // tangent, not a walk into the wall, a stationary body or a jump near its apex.
    const along = (dx * c.sz - dz * c.sx) / dt;
    // Interpolation can blend the first sideways tick with the jump. Keep the
    // heading until the speed settles, but do not claim a hold on that evidence.
    t.tangente = Math.abs(along) >= 0.4 && Math.abs(along) <= 1.15 && Math.abs(dx * c.sx + dz * c.sz) <= 0.1 * dt;
    if (Math.abs(vy) > 0.1 || Math.abs(Math.abs(along) - 1) > 0.15 || !t.tangente) c = null;
    else t.travesia = along;
  }
  if (c) { t.rumbo = rumboHaciaCara(c.sx, c.sz); t.filo = c.falta !== undefined; t.dentro += dt; t.fuera = 0; }
  else { t.fuera += !colgado && !t.filo && lado > TRAVESIA_MAX_MS ? SUELTA_S : dt; t.dentro = 0; } // walking off at the foot of the face: it has left it (over the edge, the push takes SUELTA_S)
  if (!t.activa && t.dentro >= (c?.falta === undefined ? ENTRA_S : ENTRA_BORDE_S)) t.activa = true;
  else if (t.activa && t.fuera >= SUELTA_S) t.activa = false;
  const paso = dt / FUNDIDO_S;
  t.peso = t.activa ? Math.min(1, t.peso + paso) : Math.max(0, t.peso - paso);
  return t.activa;
}

/** Playback rate of the climbing clip (one cycle = one metre of face): negative going down, held still (0) while the body hangs. */
export function ritmoDeTrepar(t: Trepa, duracionClip: number): number {
  const d = duracionClip > 0 ? duracionClip : 1;
  const r = ((t.travesia || t.vy) * d) / CICLO_M;
  return Math.max(-2, Math.min(2, Math.abs(r) < 0.05 ? 0 : r));
}
