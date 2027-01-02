// dispersion (MUL1): where a crowd of figures should STAND so that it covers a map instead of bunching round the entry point.
// Pure and deterministic: a seed and a map in, a list of places out. No clock, no Math.random, no DOM, no network; it decides
// nothing inside the simulation (the places are only the home points the headless bots walk to, see `Bot` in index.ts), so the
// fingerprint and the wire format are untouched.
//
// The method is Mitchell's best candidate over the walkable area, with two additions the QA world asked for:
//   1. every zone of interest (a course, a wall, a yard…) gets a figure first, so no zone stays empty;
//   2. a hard minimum spacing: a candidate nearer than `minDist` to an earlier figure is refused; when the map is too small for it
//      the spacing is relaxed by a quarter at a time and the result says what spacing it really got (`espaciado`), never silently.
// Cost: O(n² · CANDIDATOS) distance checks once, at start-up (n = 200 → ~1.2 M, a few ms); nothing per tick.
import { rngNext } from "../../core/src/index.ts";

/** An axis-aligned box on the ground plane, in metres. */
export type Caja = { x0: number; z0: number; x1: number; z1: number };
/** A round place to keep clear (the entry point). */
export type Evitar = { x: number; z: number; r: number };
export type Punto = { x: number; z: number };

export type Mapa = {
  /** The ground the figures may stand on (everything outside is out of the map). */
  limites: Caja;
  /** Things that block walking (walls, blocks, pillars): a figure never stands inside one, nor within `margen` of it. */
  solidos: readonly Caja[];
  /** Water and other ground nobody may stand on. */
  agua?: readonly Caja[];
  /** Round places to keep clear: the entry point, so nobody appears on top of an arrival. */
  evitar?: readonly Evitar[];
  /** Zones of interest: each one gets a figure before the rest are spread. */
  zonas?: readonly Caja[];
};

export type Opciones = {
  /** Wanted minimum distance between two figures (m). Default: 0.7 × the side of the square each one would own. */
  minDist?: number;
  /** Clear space kept round every solid (m). Default 1. */
  margen?: number;
  /** A figure placed for a zone stands at least this far inside it (m) when the zone is big enough, so a figure that
   * wanders a little round its place never leaves the zone. Default 0. */
  zonaAdentro?: number;
  /** Seed of the deterministic generator. */
  semilla?: number;
};

export type Reparto = {
  puntos: Punto[];
  /** The spacing really kept (m): the wanted one, or what was left after relaxing. */
  espaciado: number;
  /** The spacing that was asked for or worked out. */
  pedido: number;
  /** How many zones got a figure placed for them. */
  zonasServidas: number;
};

/** Candidates tried for each figure; more = more even, 30 is the usual value for best-candidate sampling. */
export const CANDIDATOS = 30;
const MARGEN_DEFECTO = 1;

const dentro = (c: Caja, x: number, z: number, m = 0): boolean => x >= c.x0 - m && x <= c.x1 + m && z >= c.z0 - m && z <= c.z1 + m;
const unidad = (rng: Uint32Array): number => rngNext(rng) / 4294967296;

/** True when (x, z) is ground a figure can stand on. */
export function transitable(m: Mapa, x: number, z: number, margen = MARGEN_DEFECTO): boolean {
  if (!dentro(m.limites, x, z)) return false;
  for (const s of m.solidos) if (dentro(s, x, z, margen)) return false;
  for (const a of m.agua ?? []) if (dentro(a, x, z, margen)) return false;
  for (const e of m.evitar ?? []) if ((x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) return false;
  return true;
}

/** Area of the map a figure can stand on, by sampling a 1 m grid (cheap, only used to choose the default spacing). */
function areaTransitable(m: Mapa, margen: number): number {
  const w = m.limites.x1 - m.limites.x0, h = m.limites.z1 - m.limites.z0;
  const paso = Math.max(1, Math.sqrt((w * h) / 20000)); // at most ~20 000 samples
  let n = 0;
  for (let x = m.limites.x0 + paso / 2; x < m.limites.x1; x += paso) for (let z = m.limites.z0 + paso / 2; z < m.limites.z1; z += paso) if (transitable(m, x, z, margen)) n++;
  return n * paso * paso;
}

const dist2 = (a: Punto, x: number, z: number): number => (a.x - x) ** 2 + (a.z - z) ** 2;

/**
 * Place `n` figures over the walkable ground of `mapa`. The same inputs always give the same list.
 * A map with no walkable ground at all returns an empty list (and `espaciado` 0): the caller keeps its old behaviour.
 */
export function repartir(mapa: Mapa, n: number, o: Opciones = {}): Reparto {
  const margen = o.margen ?? MARGEN_DEFECTO;
  const rng = new Uint32Array([((o.semilla ?? 1) ^ 0x9e3779b9) >>> 0]);
  const cuenta = Math.max(0, Math.floor(n));
  const area = areaTransitable(mapa, margen);
  if (cuenta === 0 || area <= 0) return { puntos: [], espaciado: 0, pedido: o.minDist ?? 0, zonasServidas: 0 };
  const pedido = o.minDist ?? 0.7 * Math.sqrt(area / cuenta);
  let minimo = pedido, relajado = 0;
  const puntos: Punto[] = [];
  const L = mapa.limites;

  // A random walkable place, inside `caja` (clipped to the map) or anywhere; null after a few tries.
  const sortear = (caja?: Caja): Punto | null => {
    const c = caja ? { x0: Math.max(L.x0, caja.x0), z0: Math.max(L.z0, caja.z0), x1: Math.min(L.x1, caja.x1), z1: Math.min(L.z1, caja.z1) } : L;
    if (c.x1 <= c.x0 || c.z1 <= c.z0) return null;
    for (let i = 0; i < 40; i++) {
      const x = c.x0 + unidad(rng) * (c.x1 - c.x0), z = c.z0 + unidad(rng) * (c.z1 - c.z0);
      if (transitable(mapa, x, z, margen)) return { x, z };
    }
    return null;
  };
  // The best of CANDIDATOS random places: the one farthest from every figure so far, and at least `minimo` from all of them.
  const mejor = (caja?: Caja): Punto | null => {
    let m: Punto | null = null, md = -1;
    for (let k = 0; k < CANDIDATOS; k++) {
      const c = sortear(caja);
      if (!c) continue;
      let d2 = Infinity;
      for (const p of puntos) { const q = dist2(p, c.x, c.z); if (q < d2) d2 = q; }
      if (d2 < minimo * minimo) continue;
      if (d2 > md) { md = d2; m = c; }
    }
    return m;
  };
  const poner = (caja?: Caja): boolean => {
    for (;;) {
      const p = mejor(caja);
      if (p) { puntos.push(p); return true; }
      if (puntos.length === 0) { const p0 = sortear(caja); if (p0) { puntos.push(p0); return true; } return false; }
      if (caja) return false;      // a zone that cannot hold one more: the caller goes on with the open ground
      if (relajado >= 8) return false;
      minimo *= 0.75; relajado++;   // too crowded for the wanted spacing: relax and say so
    }
  };

  // 1. one figure for each zone, in an order the seed shuffles (so the same few zones do not always win when n is small)
  const zonas = [...(mapa.zonas ?? [])];
  for (let i = zonas.length - 1; i > 0; i--) { const j = rngNext(rng) % (i + 1); [zonas[i], zonas[j]] = [zonas[j], zonas[i]]; }
  let servidas = 0;
  for (const z of zonas) {
    if (puntos.length >= cuenta) break;
    const dentroDe = o.zonaAdentro ? { x0: z.x0 + o.zonaAdentro, z0: z.z0 + o.zonaAdentro, x1: z.x1 - o.zonaAdentro, z1: z.z1 - o.zonaAdentro } : z;
    const hueco = dentroDe.x1 > dentroDe.x0 && dentroDe.z1 > dentroDe.z0;
    if (puntos.some((p) => dentro(hueco ? dentroDe : z, p.x, p.z))) { servidas++; continue; } // a figure placed for a neighbouring zone already stands well inside this one
    if (hueco && poner(dentroDe)) { servidas++; continue; }
    if (poner(z)) { servidas++; continue; }
    const guardado = minimo; minimo = guardado / 2; // a zone outranks spacing: try again with half of it
    if (poner(z)) servidas++;
    minimo = guardado;
  }
  // 2. the rest spread over the whole walkable ground
  while (puntos.length < cuenta) if (!poner()) break;

  let espaciado = Infinity;
  for (let i = 0; i < puntos.length; i++) for (let j = i + 1; j < puntos.length; j++) { const d = Math.sqrt(dist2(puntos[i], puntos[j].x, puntos[j].z)); if (d < espaciado) espaciado = d; }
  return { puntos, espaciado: Number.isFinite(espaciado) ? espaciado : 0, pedido, zonasServidas: servidas };
}

export type Medida = {
  n: number;
  /** Mean distance from each figure to its nearest neighbour (m). */
  vecinoMedio: number;
  /** The smallest distance between any two figures (m). */
  vecinoMin: number;
  /** How many of the given zones hold at least one figure, and how many zones there are. */
  zonasConFigura: number;
  zonas: number;
  /** The same count over square cells of `celda` metres covering the map's ground that is walkable. */
  celdasConFigura: number;
  celdas: number;
};

/** Spread of a set of figures: nearest-neighbour distance and how much of the map (zones, and a grid) has someone in it. */
export function medirReparto(mapa: Mapa, figuras: readonly Punto[], celda = 20): Medida {
  const n = figuras.length;
  let suma = 0, minimo = Infinity;
  for (let i = 0; i < n; i++) {
    let v = Infinity;
    for (let j = 0; j < n; j++) if (i !== j) { const d = dist2(figuras[j], figuras[i].x, figuras[i].z); if (d < v) v = d; }
    if (Number.isFinite(v)) { suma += Math.sqrt(v); if (Math.sqrt(v) < minimo) minimo = Math.sqrt(v); }
  }
  const zonas = mapa.zonas ?? [];
  const conFigura = zonas.filter((z) => figuras.some((p) => dentro(z, p.x, p.z))).length;
  let celdas = 0, celdasCon = 0;
  const L = mapa.limites;
  for (let x = L.x0; x < L.x1; x += celda) for (let z = L.z0; z < L.z1; z += celda) {
    const c = { x0: x, z0: z, x1: x + celda, z1: z + celda };
    let hay = false; // the cell counts when some ground in it can be stood on
    for (let a = 0; a < 5 && !hay; a++) for (let b = 0; b < 5 && !hay; b++) if (transitable(mapa, x + (a + 0.5) * celda / 5, z + (b + 0.5) * celda / 5, 0)) hay = true;
    if (!hay) continue;
    celdas++;
    if (figuras.some((p) => dentro(c, p.x, p.z))) celdasCon++;
  }
  return { n, vecinoMedio: n > 1 ? suma / n : 0, vecinoMin: Number.isFinite(minimo) ? minimo : 0, zonasConFigura: conFigura, zonas: zonas.length, celdasConFigura: celdasCon, celdas };
}
