// ganchos-capsulas — the hooks between the box of capsules and the pieces that have a kit (CAP1). A piece with a kit (pesca: a pond, dardos: a
// board) hands the box two small functions: unfold a TEMPORARY site of the piece where a capsule landed, and fold it back. The box never
// reaches into the piece, it only calls these; the piece never knows about capsules beyond them. One `Ganchos` per world, made by the
// first piece that asks (`ganchosDelMundo`) and given to every piece that takes it. A piece that is not in the world has no kit here, so the box
// simply does not offer it. Pure: no engine, no DOM (tests use it).

import type { WorldData } from "../packages/feature/src/index.ts";

/** What a capsule asks of a kit: the id of the temporary site, where it lands (m, `y` = the ground there, which the box already read) and the way its face looks (degrees, boards only). */
export type PedidoKit = { id: string; x: number; y: number; z: number; rumbo: number };
export type ResultadoKit = { ok: true; y: number } | { ok: false; texto: string };
export type Kit = {
  /** The kind of capsule this kit fills: «estanque», «diana». */
  tipo: string;
  /** Unfold: make the temporary site `id` at (x, z). A refusal says how to fix it. Nothing is saved: the site lives until it is folded or the server restarts. */
  desplegar(p: PedidoKit): ResultadoKit;
  /** Fold: end whatever runs on the site (a cast, a turn, a match) and remove it. Does nothing for an id that is not a capsule's. */
  plegar(id: string): void;
  /** Is the temporary site still there? */
  existe(id: string): boolean;
  /** Can this kit unfold now (its piece is in the world and switched on)? The box offers only kinds that can. */
  disponible(): boolean;
  /** Is somebody using the temporary site right now (a cast, a turn, a match)? A capsule is not folded under them. */
  ocupada(id: string): boolean;
};
export type Ganchos = {
  poner(k: Kit): void;
  kit(tipo: string): Kit | undefined;
  /** The kinds this world can unfold, in the order the pieces registered. */
  tipos(): string[];
};

/** The one `Ganchos` of this world, whichever piece asks first. */
export const ganchosDelMundo = (w: WorldData): Ganchos => w.shared("capsulas.ganchos", crearGanchos);

/** Does this `capsulas.json` turn the box on? Only with `activa: true`. A piece with a kit asks, to be rebuilt whenever the box can be on. */
export const capsulasPuestas = (crudo: unknown): boolean => (crudo as { activa?: unknown } | null | undefined)?.activa === true;

export function crearGanchos(): Ganchos {
  const kits = new Map<string, Kit>();
  return { poner: (k) => { kits.set(k.tipo, k); }, kit: (t) => kits.get(t), tipos: () => [...kits.keys()] };
}
