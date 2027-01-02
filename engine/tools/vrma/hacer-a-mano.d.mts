// Types of tools/vrma/hacer-a-mano.mjs (the tests import it).
export const RAIZ: string;
export const FPS: number;
/** The bones a clip animates. */
export const HUESOS: readonly string[];
/** [x, y, z, w] */
export type Cuaternio = [number, number, number, number];
export type Vec3 = [number, number, number];
export type Plantilla = {
  nodes: { name?: string; translation?: number[]; children?: number[] }[];
  scenes: unknown[];
  vrma: { specVersion?: string; humanoid: { humanBones: Record<string, { node: number }> } };
};
/** A pose as the tables write it: joint angles in degrees and where the hips are. */
export type PoseTabla = { tr: number[]; cuerpo?: Record<string, number[]>; brazo?: number[]; pierna?: number[] | { L: number[]; R: number[] } };
export type Clave = readonly [number, PoseTabla, string?];
export type ClipTabla = { describe: string; frames: number; planta?: readonly [number, number]; suelo?: boolean; claves: readonly Clave[] };
export const CLIPS: Record<string, ClipTabla>;
export type Muestreo = { n: number; tiempos: Float32Array; rot: Record<string, Float32Array>; tr: Float32Array };
export type Hecho = { glb: Uint8Array; duracion: number; frames: number; pistas: number; minToeY: number; minAnkleY: number; muestras: Muestreo };
export function euler(x: number, y: number, z: number, orden?: string): Cuaternio;
export function leerPlantilla(ruta?: string): Plantilla;
export function posiciones(plantilla: Plantilla, rot: Record<string, readonly number[]>, tr: readonly number[]): Record<string, Vec3>;
export function muestrear(clip: ClipTabla, plantilla?: Plantilla): Muestreo;
/** Where every bone is (metres, world) at frame `k` of a sampled clip. */
export function posicionesEn(plantilla: Plantilla, m: Muestreo, k: number): Record<string, Vec3>;
export function escribirVrma(plantilla: Plantilla, nombre: string, m: Muestreo): { glb: Uint8Array; pistas: number };
/** Every clip of the table made in memory. */
export function generar(plantilla?: Plantilla): Record<string, Hecho>;
