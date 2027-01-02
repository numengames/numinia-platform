// The vocabulary the formats share: format tags, limits, and the small types more than one of them uses.
export const FORMATOS = { mision: "mision@1", pnj: "pnj@1", cosa: "cosa@1" } as const;

export const ESTADOS = ["sin_empezar", "disponible", "activa", "hecha"] as const;
export const MUNDO = 2000; // metres: the furthest a person, a thing or a place can be (the wire's range)
export const ALTURA_MAX = 30; // metres: the highest floor a person (pnj@1 posicion.y) or a place to reach (llega_a y) can be on
/** Lengths in UTF-8 bytes (what the wire carries; letters with accents count 2) and counts. */
export const LIM = {
  id: 32, titulo: 80, descripcion: 300, textoPaso: 160, lugar: 60, nombre: 60, descripcionCosa: 140, linea: 400, opcion: 100,
  aviso: 40, textoMision: 200, pasos: 16, opciones: 4, nodos: 64, entradas: 16, recompensas: 8, requisitos: 16,
  grupo: 40, cosasEntrega: 8, antes: 80, // P3: a step's `antes` notice
  tema: 40, // P17: a step's `tema` (what the student reviews when the question is missed)
  marcable: 40, marcados: 16, // P4: a label of the marking card (bytes); the most things a player may have marked at once (= most `cosas` of a `marca` step)
  lugares: 8, // P2: pnj@1 `posiciones`
  callan: 512, // the ids of who has nothing to say now (the most a text field carries)
  oficio: 40, marcas: 256, // U14 (4): a person's trade (pnj@1 `oficio`); each id list of the `marcas` event (≈ 25 short ids)
} as const;
export type Estado = (typeof ESTADOS)[number];
/** True when every listed fact holds for this player. `paso` and `tiene` only with estado "activa"; `paso` = that step is
 * to do now (inside a grupo: one of the block's steps not done yet). */
export type Condicion = { mision: string; estado: Estado; paso?: string; tiene?: string };
export type Apariencia = { modelo: string; escala: number };
export type Fichero = { fichero: string; texto: string };
