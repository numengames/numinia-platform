// estado: the shape of the simulation state (schemas, world configuration, per-step outputs) and how to make one.
import { fx, fxDiv, TICK_HZ } from "../../core/src/index.ts";
import { defineSchema } from "../../schema/src/index.ts";
import { World } from "../../ecs/src/index.ts";
import type { Store } from "../../ecs/src/index.ts";
import type { Bvh } from "./bvh.ts";
import { STEP, RUN_STEP, JUMP_BUFFER, COYOTE_TICKS, IMPULSO_ENFRIA_TICKS, PAD_VUELO, PAD_CUENTA, QUIETO_MAX } from "./constantes.ts";

export const Transform = defineSchema("Transform", 3, { // v2 (J2): gains y · v3 (N1): x and z ±2000 (BOUND)
  x: { kind: "fixed", min: -2000, max: 2000, step: 1 / 64 },
  y: { kind: "fixed", min: -500, max: 500, step: 1 / 64 },
  z: { kind: "fixed", min: -2000, max: 2000, step: 1 / 64 },
});
export const Avatar = defineSchema("Avatar", 1, {
  owner: { kind: "int", min: 0, max: 65535 },
});
/** J2: what decides the next vertical step besides the position. H2 (historias 2-4) adds `modo` (MODO_*), `cnt`
 * (ORDER_QUIETO's countdown, ticks left) and `ix`/`iz` (ORDER_EMPUJAR's impulse, metres per tick): all four are 0
 * with no order ever given, so an avatar that never receives one steps exactly as before. */
export const Motion = defineSchema("Motion", 5, {
  vy: { kind: "fixed", min: -50, max: 50, step: 1 / 65536 }, // metres per tick (up is +)
  air: { kind: "int", min: 0, max: 1 },                      // 1 = the jump in the air is spent (back to 0 on landing)
  buf: { kind: "int", min: 0, max: JUMP_BUFFER },            // ticks a jump press may still wait for the ground
  modo: { kind: "int", min: 0, max: 5 },                     // MODO_PIE/QUIETO/SENTADO/VOLANDO/REPTANDO/NADANDO
  cnt: { kind: "int", min: 0, max: QUIETO_MAX },             // MODO_QUIETO: ticks left, decided by inputs applied
  ix: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },   // EMPUJAR's horizontal impulse, m/tick
  iz: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },
  vx: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },   // sim 5: the body's own horizontal velocity, m/tick (acceleration and braking)
  vz: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },
  cy: { kind: "int", min: 0, max: COYOTE_TICKS },            // sim 5: coyote ticks left (refilled on the ground)
  imp: { kind: "int", min: 0, max: IMPULSO_ENFRIA_TICKS },   // sim 10: dash cooldown, applied inputs left (0 = ready)
  pad: { kind: "int", min: 0, max: PAD_VUELO + PAD_CUENTA }, // sim 12: jump pad cooldown, applied inputs left (0 = ready), plus the PAD_VUELO bit
  tras: { kind: "int", min: 0, max: 5 },                     // sim 13: while MODO_QUIETO, the posture it was frozen in (MODO_REPTANDO/NADANDO, 0 = on its feet), kept and given back
});

export type SimState = { world: World; tf: Store; av: Store; mo: Store; tick: number; rng: Uint32Array; solids: Int32Array; mesh: Bvh | null; piso: number;
  /** Metres per tick at full stick, walking and running: the house's STEP / RUN_STEP unless the world says otherwise (`setMovimiento`). World configuration like `solids`: not part of the fingerprint. */
  paso: number; pasoCorrer: number; disco: number;
  /** sim 10: the dashes done in the last `step`, flat: [entity, x0, y0, z0, x1, y1, z1] each (Q16.16). An output for the instance (it tells the features); not part of the state or the fingerprint. */
  impulsos: number[];
  /** sim 11: which of `solids` may be climbed (one byte per box, 1 = yes), or null = nothing can (the world's switch is off, or no box is flagged). World configuration like `solids`: not part of the fingerprint. */
  trepar: Uint8Array | null;
  /** sim 11: the climbing done in the last `step`, flat: [entity, kind, x, y, z] each (Q16.16; kind 1 = going up or down a face, 2 = mantled onto the top). An output for the instance; not part of the state or the fingerprint. */
  trepas: number[];
  /** sim 11: the bodies the step found inside a solid and put outside, flat: [entity, x0, y0, z0, x1, y1, z1] each (Q16.16). An output like `impulsos`. */
  liberados: number[];
  /** sim 12: the jump pads, flat [x, y, z, radius, vy] each (Q16.16; vy in m/tick), or null = none. World configuration like `solids`: not part of the fingerprint. */
  pads: Int32Array | null;
  /** sim 13: the height (y, Q16.16) of the world's water surface, or null = no water. World configuration like `solids`: not part of the fingerprint. */
  agua: number | null;
  /** sim 13: where that water is, flat rectangles [x0, z0, x1, z1] each (Q16.16, edges included), or null = everywhere under the level. World configuration like `agua`: not part of the fingerprint. */
  aguaZonas: Int32Array | null;
  plataformas?: { clave: string; offset: number }[];
  leyes?: Int32Array | null; leyesTexto?: string;
  /** sim 12: the launches done in the last `step`, flat: [entity, pad index]. An output for the instance, like `impulsos`. */
  lanzamientos: number[] };

export function createSim(capacity: number, seed: number): SimState {
  const world = new World(capacity);
  const tf = world.register(Transform);
  const av = world.register(Avatar);
  const mo = world.register(Motion);
  return { world, tf, av, mo, tick: 0, rng: new Uint32Array([seed >>> 0]), solids: new Int32Array(0), mesh: null, piso: 0, paso: STEP, pasoCorrer: RUN_STEP, disco: 0, impulsos: [], trepar: null, trepas: [], liberados: [], pads: null, agua: null, aguaZonas: null, lanzamientos: [] };
}

/** Does the state have any geometry (solid boxes or a mesh) that the step must look at? */
export const hasGeometry = (s: SimState): boolean => s.solids.length > 0 || s.mesh !== null || s.piso !== 0 || s.disco > 0; // a world with no flat floor (`piso`) or a disc floor (`disco`) always looks at its ground

/** Per-world pace (entorno.json `movimiento`): walking and running speed in m/s; `null` (or 0) = the house's SPEED / RUN_SPEED.
 * Both sides (the server's sim and the page's prediction) must be given the same values. A state never given any steps as before. */
export function setMovimiento(s: SimState, andar: number | null, correr: number | null): void {
  s.paso = andar && andar > 0 ? fxDiv(fx(andar), fx(TICK_HZ)) : STEP;
  s.pasoCorrer = correr && correr > 0 ? fxDiv(fx(correr), fx(TICK_HZ)) : RUN_STEP;
}

/** The motion columns a step writes, looked up once per step and handed to its parts. */
export function columnas(s: SimState) {
  const tf = s.tf.cols, mo = s.mo.cols;
  return { X: tf.x, Y: tf.y, Z: tf.z, VY: mo.vy, AIR: mo.air, BUF: mo.buf, MODO: mo.modo, CNT: mo.cnt, IX: mo.ix, IZ: mo.iz, VX: mo.vx, VZ: mo.vz, CY: mo.cy, IMP: mo.imp, PAD: mo.pad, TRAS: mo.tras };
}
export type Columnas = ReturnType<typeof columnas>;
