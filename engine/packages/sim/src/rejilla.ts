// rejilla: the uniform grid over the solid boxes, so a move looks at its cell and not at the whole list.
import { fx } from "../../core/src/index.ts";
import type { SimState } from "./estado.ts";

// ---- N1 h1: a uniform grid over `solids`, consulted by cell instead of scanning the whole list on every avatar
// move. Cell = 32 m. Built once per `solids` array (cached by its identity: `setSolids` always hands a fresh array,
// the grid is derived data, never part of the state's fingerprint) with a CSR layout (two typed arrays, no
// Map/Set: AGENTS.md's determinism contract bans iterating them to decide anything, and this is a decision path).
// `cellOf` clamps to the grid's radius, comfortably past BOUND (±2000 m / 32 m ≈ ±62.5 cells), so a box anywhere
// in the world lands in a real cell instead of falling off the edge of the grid.
const GRID_CELL = fx(32);
const GRID_RADIUS = 64;
const GRID_DIM = GRID_RADIUS * 2 + 1;
const GRID_CELLS = GRID_DIM * GRID_DIM;
export function cellOf(v: number): number {
  const c = Math.floor(v / GRID_CELL);
  return c < -GRID_RADIUS ? -GRID_RADIUS : c > GRID_RADIUS ? GRID_RADIUS : c;
}
export function cellKey(cx: number, cz: number): number { return (cx + GRID_RADIUS) * GRID_DIM + (cz + GRID_RADIUS); }
type SolidGrid = { starts: Int32Array; boxes: Int32Array };
const gridCache = new WeakMap<Int32Array, SolidGrid>();
/** Builds the grid for `b` (one entry per box: [bx0,by0,bz0,bx1,by1,bz1]), a box in every cell its footprint
 * touches so a query never misses one that straddles a cell border. */
function buildGrid(b: Int32Array): SolidGrid {
  const n = (b.length / 6) | 0;
  const starts = new Int32Array(GRID_CELLS + 1);
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const cx0 = cellOf(b[o]), cx1 = cellOf(b[o + 3]), cz0 = cellOf(b[o + 2]), cz1 = cellOf(b[o + 5]);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) starts[cellKey(cx, cz) + 1]++;
  }
  for (let k = 0; k < GRID_CELLS; k++) starts[k + 1] += starts[k];
  const cursor = starts.slice(0, GRID_CELLS);
  const boxes = new Int32Array(starts[GRID_CELLS]);
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const cx0 = cellOf(b[o]), cx1 = cellOf(b[o + 3]), cz0 = cellOf(b[o + 2]), cz1 = cellOf(b[o + 5]);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      boxes[cursor[k]++] = o;
    }
  }
  return { starts, boxes };
}
/** The grid for `s.solids`, built once and cached by the array's own identity, or null with no solids at all. */
export function solidGrid(s: SimState): SolidGrid | null {
  const b = s.solids;
  if (b.length === 0) return null;
  let g = gridCache.get(b);
  if (!g) { g = buildGrid(b); gridCache.set(b, g); }
  return g;
}
