// Which way the VR left stick pulls: pure numbers, no three.js. The setting «Walking direction in VR»
// (controles.modoMovimientoVR) picks the heading: the head's gaze (default, as shipped), the left controller's
// pointing, or the rig's own facing. A mode whose pose is missing falls back to the gaze, never to «no heading».

export type ModoMovimientoVR = "mirada" | "mando" | "cuerpo";
export type Plano = readonly [number, number];

/** Unit heading on the floor (world x, z) of a yaw in radians; yaw 0 faces -Z and a positive yaw turns left, as three.js does. */
export function rumboDeYaw(yaw: number): [number, number] {
  return [-Math.sin(yaw), -Math.cos(yaw)];
}

/** Flatten a 3D direction onto the floor and make it unit; null when it points (almost) straight up or down. */
export function aplanar(x: number, z: number, minimo = 0): [number, number] | null {
  const l = Math.hypot(x, z);
  return l > minimo && Number.isFinite(l) && l > 0 ? [x / l, z / l] : null;
}

/** Horizontal share of a unit forward under which the pose's «up» starts to help (0.1 = the last 6° before straight down or up). */
const CERCA_VERTICAL = 0.1;

/** The floor heading of a head or controller pose, from its unit forward and unit up vectors (world). Flattened forward, as ever;
 * within a few degrees of straight down or up there is nothing left to flatten, so the up vector (which lies flat there, towards
 * the heading when looking down and away from it when looking up) takes over, gradually. Null only for unusable numbers. */
export function rumboDePose(fx: number, fy: number, fz: number, ux: number, uz: number): [number, number] | null {
  const peso = Math.max(0, 1 - Math.hypot(fx, fz) / CERCA_VERTICAL), s = fy > 0 ? -peso : peso;
  return aplanar(fx + s * ux, fz + s * uz);
}

/** The heading for this mode. `mirada`: head direction already flattened (or null); `mando`: left controller flattened (or null,
 * no controller connected); `cuerpo`: the rig's facing (or null). Anything missing falls back to the gaze, then to the rig, then to -Z. */
export function rumboVR(modo: ModoMovimientoVR, mirada: Plano | null, mando: Plano | null, cuerpo: Plano | null): [number, number] {
  const eleg = modo === "mando" ? mando : modo === "cuerpo" ? cuerpo : null;
  const r = eleg ?? mirada ?? cuerpo ?? [0, -1];
  return [r[0], r[1]];
}

/** The stick's push in the world frame: `stickX` right, `stickY` forward-negative (a stick pushed up reads -1, as the gamepad API does),
 * `rumbo` the unit heading. Same arithmetic as shipped. */
export function empujeEnMundo(stickX: number, stickY: number, rumbo: Plano): [number, number] {
  const [fx, fz] = rumbo;
  return [fx * -stickY + -fz * stickX, fz * -stickY + fx * stickX];
}

/** VRL1: which stick does what. The house convention for standalone headsets: the LEFT stick walks (every direction, relative to the
 * heading above) and the RIGHT stick turns (snap steps; up/down walk nobody and jump nobody). With NO left controller in the session
 * (asleep, one controller only) the right stick walks instead and nothing turns you: somebody with one controller can still move.
 * `izq`/`der`: [x, y] of each stick after the dead zone, `hayIzq`/`hayDer`: that controller is in the session. */
export function palancasDeMando(hayIzq: boolean, hayDer: boolean, izq: Plano, der: Plano): { mover: [number, number]; girar: [number, number] } {
  if (!hayIzq && hayDer) return { mover: [der[0], der[1]], girar: [0, 0] };
  return { mover: [izq[0], izq[1]], girar: [der[0], der[1]] };
}
