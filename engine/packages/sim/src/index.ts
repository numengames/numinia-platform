// sim: the deterministic simulation. Same module runs in the browser and in Node.
// Contract: step(state, inputs) -> next state, identical bits on every machine.
// Interface is typed buffers in, typed buffers out (the shape a WASM module would have).
// This file only gathers the public surface; each responsibility has its own module beside it (README.md).
import { TICK_HZ } from "../../core/src/index.ts";
export { buildBvh, combinarMallas, rayBvh, barridoMalla, bvhFingerprint, quantizeTriangles, BVH_UNIT, BVH_LEAF, TRI_STRIDE, NODE_STRIDE } from "./bvh.ts";
export type { Bvh, Hit } from "./bvh.ts";

export { TICK_HZ };
export {
  SPEED, STEP, RUN_SPEED, RUN_STEP, BOUND, Y_BOUND, STICK_MAX, GRAVITY, JUMP_HEIGHT, JUMP_V, AIR_JUMP_V, FALL_MAX, JUMP_BUFFER,
  GROUND_ACCEL, GROUND_BRAKE, FLY_FACTOR, FLY_VERT, FLY_SWEEP_M, AIR_CONTROL, VEL_MAX, COYOTE_TICKS, JUMP_CUT_GRAVITY,
  BTN_JUMP, BTN_RUN, BTN_BAJAR, BTN_JUMP_RELEASED, BTN_IMPULSO, BTN_TREPAR, BTN_REPTAR, INPUT_STRIDE,
  ORDER_STRIDE, ORDER_PONER, ORDER_QUIETO, ORDER_EMPUJAR, ORDER_SENTAR, ORDER_VOLAR, ORDER_IMPULSO,
  MODO_PIE, MODO_QUIETO, MODO_SENTADO, MODO_VOLANDO, MODO_REPTANDO, MODO_NADANDO, QUIETO_MAX, IMPULSO_MAX,
  IMPULSO_DIST, IMPULSO_PASO, IMPULSO_MIN, IMPULSO_ENFRIA_TICKS,
  PAD_ENFRIA_TICKS, PADS_MAX, PAD_TOL, PAD_VUELO, PAD_CUENTA, PAD_STRIDE,
  BODY_RADIUS, BODY_HEIGHT, STEP_UP, SOLIDS_MAX, SNAP_DOWN,
  REPTAR_ALTO, REPTAR_STEP, NADAR_CALADO, NADAR_HACE_PIE, NADAR_STEP, NADAR_RAPIDO_STEP,
} from "./constantes.ts";
export { Transform, Avatar, Motion, createSim, setMovimiento } from "./estado.ts";
export type { SimState } from "./estado.ts";
export {
  onFloor, groundHeight, FLAT_COS, MAX_SLOPE_COS, setMesh, PISO_SIN_SUELO, CLAVE_ENTORNO, sinSueloDelEstado, pideTerrenoElEstado,
  SUELO_MINIMO_SIN_SUELO, setDisco, discoDelEstado, SUELO_MINIMO_DISCO,
} from "./suelo.ts";
export { blockedBoxes, blockedMesh, dentroDeSolido, sitioLibre, actualizarSolidos, setSolids, contarSolidos, solidosFueraDeTope, solidsFrom } from "./solidos.ts";
export { admitePlataformas } from "./plataformas.ts";
export type { PasoPlataforma } from "./plataformas.ts";
export { TREPAR_V, TREPAR_ALCANCE, TREPAR_REMATE, TREPAR_IMPULSO, caraTrepable, bordeTrepable, trepablesFrom, CLAVE_TREPAR, setTrepar } from "./trepar.ts";
export type { Cara } from "./trepar.ts";
export { padsFrom, setPads } from "./pads.ts";
export { setLeyes } from "./leyes.ts";
export { posturaDe, altoDe, cabeDePie, setAgua, aguaEn, aguaDelEstado, zonasAguaDelEstado } from "./postura.ts";
export { SPAWN_RADIO_M, spawnAvatar, getBody, setBody, sameBody, packMov, unpackMov, codigoPostura, posturaDeCodigo, getMotionExtra } from "./cuerpo.ts";
export type { SpawnArea, Body, MotionExtra } from "./cuerpo.ts";
export { step } from "./paso.ts";
export { snapshot, stateHash } from "./huella.ts";
export { replay, REFERENCE, referenceRecording, replayFingerprint } from "./replay.ts";
export type { Recording } from "./replay.ts";

/** The version of the simulation, as its fingerprint: what REFERENCE gives today. Another one is another simulation. */
export const HUELLA_REFERENCIA = "6b1ef57c";
