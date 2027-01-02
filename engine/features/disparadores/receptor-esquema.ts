// disparadores — the shape of each receiver as plain JSON Schema (draft 2020-12): what an author or an AI reads BEFORE
// writing one (`probar` with no arguments answers it). The reader (`leerReceptor`) stays the authority. Pure.
import { ACCIONES, ESPERA_PASO_MAX_S } from "./feature.ts";
import type { Accion } from "./feature.ts";

type Esq = Record<string, unknown>;
export type EsquemaReceptor = { type: "object"; required: string[]; properties: Record<string, Esq>; anyOf?: Esq[] };

const txt = (extra: Esq = {}): Esq => ({ type: "string", minLength: 1, ...extra });
const num = (min: number, max: number): Esq => ({ type: "number", minimum: min, maximum: max });
const X = num(-2000, 2000), Y = num(-100, 500), Z = num(-2000, 2000);
const de = (accion: Accion, props: Record<string, Esq>, obligatorios: string[] = [], extra: { anyOf?: Esq[] } = {}): EsquemaReceptor => ({
  type: "object", required: ["accion", ...obligatorios],
  properties: { accion: { const: accion }, ...props, espera: { type: "integer", minimum: 0, maximum: ESPERA_PASO_MAX_S } },
  ...extra,
});
const cosa = txt({ description: "id or exact name of a thing" });

export const ESQUEMA_RECEPTOR: Readonly<Record<Accion, EsquemaReceptor>> = {
  muestra: de("muestra", { objeto: cosa }, ["objeto"]),
  oculta: de("oculta", { objeto: cosa }, ["objeto"]),
  teletransporta: de("teletransporta", { x: X, y: Y, z: Z }, ["x", "z"]),
  da_paso: de("da_paso", { mision: txt({ pattern: "^[a-z0-9][a-z0-9_-]{0,31}$", description: "adventure id" }), paso: { type: "integer", minimum: 0, maximum: 999 } }, ["mision"]),
  abre_enlace: de("abre_enlace", { enlace: txt({ pattern: "^https://", maxLength: 200 }) }, ["enlace"]),
  suena: de("suena", { sonido: txt({ pattern: "^[a-z0-9_-]{1,32}$" }) }, ["sonido"]),
  vuelve_a_seguro: de("vuelve_a_seguro", {}),
  mueve: de("mueve", { objeto: txt({ description: "mover id" }), lado: { enum: ["a", "b", ""], description: "left out = alternate" } }, ["objeto"]),
  explota: de("explota", { objeto: { type: "string", description: "or x+z" }, x: X, y: Y, z: Z, sitio: { enum: ["suelo", "aire", ""] }, tamano: num(0.5, 3) }, [],
    { anyOf: [{ required: ["objeto"] }, { required: ["x", "z"] }] }),
  da_aspecto: de("da_aspecto", { aspecto: txt({ pattern: "^[a-z0-9][a-z0-9-]{0,31}$", description: "listed look id, or propio" }) }, ["aspecto"]),
};

/** One line per action: `name: <JSON Schema>`. */
export const lineasEsquemas = (): string[] => ACCIONES.map((a) => `${a}: ${JSON.stringify(ESQUEMA_RECEPTOR[a])}`);
