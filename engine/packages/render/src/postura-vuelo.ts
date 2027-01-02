// postura-vuelo — the flying pose of a body that flies with a jetpack (jetpack v2): the whole body tipped forward like a rocket-pack flyer, arms
// back along the sides, legs together and trailing, toes pointed, the head held up to look where it goes. A procedural pose on the bones
// (no clip, no asset), blended in and out by a weight 0..1 so it never snaps. The numbers here are pure; avatares-vrm.ts `posturaVuelo` puts them on the bones.

/** How long the pose takes to come in or go out (s). */
export const VUELO_FUNDIDO_S = 0.25;
/** The body's forward tilt (rad) at a given horizontal speed (m/s): a little at rest (hovering, 0.2 rad = 11°) up to 1.25 rad (72°) at 10 m/s and above. */
export const INCLINACION_REPOSO_RAD = 0.2, INCLINACION_MAX_RAD = 1.25, VELOCIDAD_INCLINACION_MS = 10;
export function inclinacionVuelo(velocidadMs: number): number {
  const k = Math.max(0, Math.min(1, velocidadMs / VELOCIDAD_INCLINACION_MS));
  return INCLINACION_REPOSO_RAD + (INCLINACION_MAX_RAD - INCLINACION_REPOSO_RAD) * k;
}
/** Where each part goes (rad), in the bone's own frame of a VRM 1.0 rig (+z forward): arms down then swept back, legs swept back, knees bent back, toes pointed. */
export const POSTURA = { brazoAbajo: 1.4, brazoAtras: 0.6, piernaAtras: 0.25, rodillaAtras: 0.35, puntaPie: 0.6, cabezaArriba: 0.5 } as const;
/** The weight moves toward its goal at 1/VUELO_FUNDIDO_S per second. Pure. */
export function acercarPesoVuelo(peso: number, meta: 0 | 1, dt: number): number {
  const paso = Math.max(0, dt) / VUELO_FUNDIDO_S; // a clock that steps back never turns the pose on
  return meta > peso ? Math.min(meta, peso + paso) : Math.max(meta, peso - paso);
}
/** Where the root moves so the hips stay where they were while the body tips about the feet's origin by `inclinacion` (the root's x rotation): the offset in the root's yawed frame, in metres. */
export function compensarCadera(alturaCadera: number, inclinacion: number, rumbo: number): { x: number; y: number; z: number } {
  const s = Math.sin(inclinacion), c = Math.cos(inclinacion);
  return { x: -alturaCadera * s * Math.sin(rumbo), y: alturaCadera * (1 - c), z: -alturaCadera * s * Math.cos(rumbo) };
}
/** Where a backpack sits when the wearer tips: relative to the hips, 0.12 m up and 0.2 m behind, turned with the body. */
export function mochilaInclinada(inclinacion: number, rumbo: number): { x: number; y: number; z: number } {
  const s = Math.sin(inclinacion), c = Math.cos(inclinacion), y = 0.12, z = -0.2;
  const yy = y * c - z * s, zz = y * s + z * c;
  return { x: zz * Math.sin(rumbo), y: yy, z: zz * Math.cos(rumbo) };
}
