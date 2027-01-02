// NearIndex (J9): which things of a feature are near a point, without looking at every one.

/** J9: the things one feature has put in the world, in square cells as wide as its radius, so "what is near
 * this player" looks at 9 cells instead of every thing. */
export class NearIndex {
  readonly radius: number;
  private readonly cells = new Map<string, Set<string>>();
  private readonly cellOf = new Map<string, string>();
  constructor(radius: number) { this.radius = radius; }
  get size(): number { return this.cellOf.size; }
  private cell(cx: number, cz: number): string { return `${cx},${cz}`; }
  put(key: string, at: { x: number; z: number }): void {
    this.remove(key);
    const c = this.cell(Math.floor(at.x / this.radius), Math.floor(at.z / this.radius));
    let s = this.cells.get(c);
    if (!s) this.cells.set(c, (s = new Set()));
    s.add(key); this.cellOf.set(key, c);
  }
  remove(key: string): void {
    const c = this.cellOf.get(key);
    if (c === undefined) return;
    const s = this.cells.get(c)!; s.delete(key); if (s.size === 0) this.cells.delete(c);
    this.cellOf.delete(key);
  }
  /** Keys in the 3×3 cells around a point: everything within `radius` is among them. */
  around(x: number, z: number): string[] {
    const cx = Math.floor(x / this.radius), cz = Math.floor(z / this.radius), out: string[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const s = this.cells.get(this.cell(cx + dx, cz + dz)); if (s) for (const k of s) out.push(k); }
    return out;
  }
}
