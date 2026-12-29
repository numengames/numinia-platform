/**
 * Geometry kit for the section holograms (scripts/holo-casa.ts, holo-lugares.ts):
 * solids built from real 3D points and edges for the shared renderer
 * (scripts/holo-render.ts) — boxes, cylinders, lathes, extrusions, gears. Pure:
 * no DOM. y grows downwards (screen-like); +z points at the viewer.
 *
 * A `Cuerpo` is one solid (one renderer `Part`): everything you add is placed
 * through its transform (position, yaw, roll), so a shape is modelled around its
 * own origin and put where it belongs.
 */
import {
  along,
  fibonacciSphere,
  fitScale,
  type Figure,
  type P3,
  type Part,
  type Stroke,
} from './holo-render';

export const TAU = Math.PI * 2;

export interface Xf {
  x?: number;
  y?: number;
  z?: number;
  /** Turn about the vertical axis (radians). */
  yaw?: number;
  /** Lean in the picture plane (radians, about z). */
  roll?: number;
}

export interface Pt2 {
  x: number;
  y: number;
}

export function place(p: P3, xf: Xf): P3 {
  let { x, y, z } = p;
  if (xf.roll) {
    const c = Math.cos(xf.roll);
    const s = Math.sin(xf.roll);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (xf.yaw) {
    const c = Math.cos(xf.yaw);
    const s = Math.sin(xf.yaw);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  return { x: x + (xf.x ?? 0), y: y + (xf.y ?? 0), z: z + (xf.z ?? 0) };
}

const dist = (a: P3, b: P3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Points per model unit along an edge. */
const DENSITY = 8;
const count = (len: number, k = DENSITY): number => Math.max(2, Math.round(len * k));

export interface LineOpts {
  tone?: 'line' | 'light';
  alpha?: number;
  width?: number;
  /** Dim the half behind the solid's centre (default: yes, it is what makes a volume read). */
  fade?: boolean;
  /** Also drop points along the line (default: yes). */
  dots?: boolean;
  /** Put those points in the highlight colour. */
  glow?: boolean;
}

export const ringXZ = (cx: number, y: number, cz: number, rx: number, rz: number, n = 24): P3[] =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + Math.cos((i / n) * TAU) * rx,
    y,
    z: cz + Math.sin((i / n) * TAU) * rz,
  }));
export const ringXY = (cx: number, cy: number, z: number, rx: number, ry: number, n = 24): P3[] =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + Math.cos((i / n) * TAU) * rx,
    y: cy + Math.sin((i / n) * TAU) * ry,
    z,
  }));
export const ringYZ = (x: number, cy: number, cz: number, ry: number, rz: number, n = 24): P3[] =>
  Array.from({ length: n }, (_, i) => ({
    x,
    y: cy + Math.cos((i / n) * TAU) * ry,
    z: cz + Math.sin((i / n) * TAU) * rz,
  }));

/** A point-in-polygon test (even-odd), for filling a flat outline with points. */
export function inside(poly: readonly Pt2[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

export class Cuerpo {
  readonly points: P3[] = [];
  readonly glow: P3[] = [];
  readonly strokes: Stroke[] = [];
  readonly spheres: { c: P3; r: number }[] = [];
  readonly busts: P3[][][] = [];
  readonly anchor: P3;

  constructor(readonly xf: Xf = {}) {
    this.anchor = place({ x: 0, y: 0, z: 0 }, xf);
  }

  at(p: P3): P3 {
    return place(p, this.xf);
  }

  dots(ps: readonly P3[], glow = false): this {
    (glow ? this.glow : this.points).push(...ps.map((p) => this.at(p)));
    return this;
  }

  /** A line through points (closed or not), with points along it. */
  path(ps: readonly P3[], o: LineOpts & { closed?: boolean } = {}): this {
    const stroke: Stroke = { pts: ps.map((p) => this.at(p)), fade: o.fade ?? true };
    if (o.closed) stroke.closed = true;
    if (o.tone) stroke.tone = o.tone;
    if (o.alpha !== undefined) stroke.alpha = o.alpha;
    if (o.width !== undefined) stroke.width = o.width;
    this.strokes.push(stroke);
    if (o.dots !== false) {
      const run = o.closed ? [...ps, ps[0] as P3] : ps;
      for (let i = 1; i < run.length; i += 1) {
        const a = run[i - 1] as P3;
        const b = run[i] as P3;
        this.dots(along(a, b, count(dist(a, b))).slice(0, -1), o.glow);
      }
    }
    return this;
  }

  /** Spheres: the exact circle contour, plus a cloud on the surface. */
  ball(c: P3, r: number, n = 36, glow = false): this {
    const at = this.at(c);
    this.spheres.push({ c: at, r });
    (glow ? this.glow : this.points).push(...fibonacciSphere(at, r, n));
    return this;
  }

  /** A flat disc of concentric rings in the XY plane (a screen-facing face). */
  discXY(cx: number, cy: number, z: number, r: number, rings = 2, glow = false): this {
    for (let k = 1; k <= rings; k += 1) {
      const rr = (r * k) / rings;
      this.dots(ringXY(cx, cy, z, rr, rr, Math.max(6, Math.round(rr * 40))), glow);
    }
    return this.dots([{ x: cx, y: cy, z }], glow);
  }

  /** A flat disc of concentric rings in the XZ plane (a top face). */
  discXZ(cx: number, y: number, cz: number, rx: number, rz: number, rings = 2, glow = false): this {
    for (let k = 1; k <= rings; k += 1) {
      const f = k / rings;
      this.dots(ringXZ(cx, y, cz, rx * f, rz * f, Math.max(6, Math.round(Math.max(rx, rz) * f * 40))), glow);
    }
    return this.dots([{ x: cx, y, z: cz }], glow);
  }

  /** A grid of points over a rectangle on a face. */
  grid(a: P3, u: P3, v: P3, cell = 0.28, glow = false): this {
    const nu = Math.max(1, Math.round(Math.hypot(u.x, u.y, u.z) / cell));
    const nv = Math.max(1, Math.round(Math.hypot(v.x, v.y, v.z) / cell));
    const out: P3[] = [];
    for (let i = 1; i < nu; i += 1) {
      for (let j = 1; j < nv; j += 1) {
        const s = i / nu;
        const t = j / nv;
        out.push({ x: a.x + u.x * s + v.x * t, y: a.y + u.y * s + v.y * t, z: a.z + u.z * s + v.z * t });
      }
    }
    return this.dots(out, glow);
  }

  /** A box: twelve edges and a grid on the faces named (default all six). */
  box(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    o: LineOpts & { faces?: 'all' | 'front' | 'none' | 'sides'; cell?: number } = {},
  ): this {
    const [x0, x1, y0, y1, z0, z1] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, cz - d / 2, cz + d / 2];
    const top = [
      { x: x0, y: y0, z: z1 },
      { x: x1, y: y0, z: z1 },
      { x: x1, y: y0, z: z0 },
      { x: x0, y: y0, z: z0 },
    ];
    const bottom = top.map((p) => ({ ...p, y: y1 }));
    const lo: LineOpts = { ...o, dots: o.dots ?? true };
    this.path(top, { ...lo, closed: true });
    this.path(bottom, { ...lo, closed: true });
    for (let i = 0; i < 4; i += 1) {
      const a = top[i] as P3;
      this.path([a, { ...a, y: y1 }], { ...lo, dots: false });
      this.dots(along(a, { ...a, y: y1 }, count(h)).slice(1, -1), o.glow);
    }
    const faces = o.faces ?? 'all';
    const cell = o.cell ?? 0.28;
    const g = o.glow ?? false;
    if (faces !== 'none') {
      this.grid({ x: x0, y: y0, z: z1 }, { x: w, y: 0, z: 0 }, { x: 0, y: h, z: 0 }, cell, g);
      if (faces !== 'sides') this.grid({ x: x0, y: y0, z: z0 }, { x: w, y: 0, z: 0 }, { x: 0, y: h, z: 0 }, cell, g);
      if (faces === 'all' || faces === 'sides') {
        this.grid({ x: x0, y: y0, z: z0 }, { x: 0, y: 0, z: d }, { x: 0, y: h, z: 0 }, cell, g);
        this.grid({ x: x1, y: y0, z: z0 }, { x: 0, y: 0, z: d }, { x: 0, y: h, z: 0 }, cell, g);
      }
      if (faces === 'all') {
        this.grid({ x: x0, y: y0, z: z0 }, { x: w, y: 0, z: 0 }, { x: 0, y: 0, z: d }, cell, g);
        this.grid({ x: x0, y: y1, z: z0 }, { x: w, y: 0, z: 0 }, { x: 0, y: 0, z: d }, cell, g);
      }
    }
    return this;
  }

  /** A solid of revolution about a vertical axis: rings [y, rx, rz?], a silhouette stack, a few ring lines. */
  lathe(
    profile: readonly (readonly [number, number, number?])[],
    cx: number,
    cz: number,
    o: { n?: number; lines?: readonly number[]; dotsEvery?: number } = {},
  ): this {
    const n = o.n ?? 22;
    const stack: P3[][] = [];
    profile.forEach(([y, rx, rz], i) => {
      const ring = ringXZ(cx, y, cz, rx, rz ?? rx, n).map((p) => this.at(p));
      stack.push(ring);
      if (i % (o.dotsEvery ?? 1) === 0) this.points.push(...ring);
    });
    this.busts.push(stack);
    for (const i of o.lines ?? []) {
      const row = profile[i];
      if (row) this.path(ringXZ(cx, row[0], cz, row[1], row[2] ?? row[1], 40), { closed: true, dots: false });
    }
    return this;
  }

  /** An upright cylinder: two rim rings, the silhouette, points on the top face and the wall. */
  cylinderY(cx: number, cy: number, cz: number, r: number, h: number, o: { n?: number; lines?: 'rims' | 'none' } = {}): this {
    const y0 = cy - h / 2;
    const y1 = cy + h / 2;
    this.lathe(
      [
        [y0, r],
        [y1, r],
      ],
      cx,
      cz,
      { n: o.n ?? 24, lines: o.lines === 'none' ? [] : [0, 1] },
    );
    if (h > 0.2) {
      this.dots(ringXZ(cx, cy, cz, r, r, o.n ?? 24));
    }
    this.discXZ(cx, y0, cz, r * 0.62, r * 0.62, 1);
    return this;
  }

  /** A cylinder lying along x: two end rings, four long lines, points on the wall. */
  cylinderX(cx: number, cy: number, cz: number, r: number, len: number, n = 20): this {
    const x0 = cx - len / 2;
    const x1 = cx + len / 2;
    this.path(ringYZ(x0, cy, cz, r, r, n), { closed: true, dots: true });
    this.path(ringYZ(x1, cy, cz, r, r, n), { closed: true, dots: true });
    for (const [dy, dz] of [
      [-r, 0],
      [r, 0],
      [0, r],
      [0, -r],
    ] as const) {
      this.path(
        [
          { x: x0, y: cy + dy, z: cz + dz },
          { x: x1, y: cy + dy, z: cz + dz },
        ],
        { dots: true },
      );
    }
    return this.dots(ringYZ(cx, cy, cz, r, r, n));
  }

  /** A flat outline (XY) given depth: front and back loops, the edges between, optionally filled. */
  extrude(poly: readonly Pt2[], z0: number, z1: number, o: LineOpts & { fill?: number } = {}): this {
    const ring = (z: number): P3[] => poly.map((p) => ({ x: p.x, y: p.y, z }));
    this.path(ring(z1), { ...o, closed: true });
    this.path(ring(z0), { ...o, closed: true });
    for (const p of poly) {
      this.path(
        [
          { x: p.x, y: p.y, z: z0 },
          { x: p.x, y: p.y, z: z1 },
        ],
        { ...o, dots: false },
      );
    }
    if (o.fill) {
      const xs = poly.map((p) => p.x);
      const ys = poly.map((p) => p.y);
      const step = o.fill;
      for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
        for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
          if (inside(poly, x, y)) this.dots([{ x, y, z: z1 }, { x, y, z: z0 }], o.glow);
        }
      }
    }
    return this;
  }

  part(): Part {
    const part: {
      -readonly [K in keyof Part]: Part[K];
    } = { anchor: this.anchor, points: this.points };
    if (this.glow.length) part.glow = this.glow;
    if (this.strokes.length) part.strokes = this.strokes;
    if (this.spheres.length) part.spheres = this.spheres;
    if (this.busts.length) part.busts = this.busts;
    return part;
  }
}

/** The outline of a toothed wheel (XY), `teeth` trapezoids around `root`, tips at `tip`. */
export function gearOutline(tip: number, root: number, teeth: number, phase = 0): Pt2[] {
  const step = TAU / teeth;
  const out: Pt2[] = [];
  const at = (a: number, r: number): Pt2 => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  for (let i = 0; i < teeth; i += 1) {
    const a = phase + i * step;
    out.push(at(a - step * 0.3, root), at(a - step * 0.17, tip), at(a + step * 0.17, tip), at(a + step * 0.3, root));
  }
  return out;
}

/** A gear as one solid: the toothed body with depth, a bore, a hub ring. */
export function gear(xf: Xf, tip: number, root: number, teeth: number, depth: number, phase = 0): Cuerpo {
  const c = new Cuerpo(xf);
  const hz = depth / 2;
  c.extrude(gearOutline(tip, root, teeth, phase), -hz, hz, { fill: 0.2 });
  const bore = root * 0.36;
  for (const z of [-hz, hz]) c.path(ringXY(0, 0, z, bore, bore, 28), { closed: true, dots: true });
  for (const a of [0, 1, 2, 3]) {
    const q = (a / 4) * TAU;
    c.path(
      [
        { x: Math.cos(q) * bore, y: Math.sin(q) * bore, z: -hz },
        { x: Math.cos(q) * bore, y: Math.sin(q) * bore, z: hz },
      ],
      { dots: true },
    );
  }
  c.path(ringXY(0, 0, hz, root * 0.68, root * 0.68, 36), { closed: true, tone: 'light', alpha: 0.5, width: 0.7, dots: false });
  return c;
}

/* ------------------------------------------------------------------------ */

/**
 * Scales a figure's geometry so its fitted size in the head's box equals the
 * `reference`'s: every hologram then shows as large as the planet whatever its
 * proportions (the renderer fits the larger side of each figure to the box).
 */
export function equalSize(figure: Figure, reference: Figure): Figure {
  const k = fitScale(figure, 100, 100) / fitScale(reference, 100, 100);
  const sc = (p: P3): P3 => ({ x: p.x * k, y: p.y * k, z: p.z * k });
  return {
    ...figure,
    parts: figure.parts.map((part) => {
      const out: { -readonly [K in keyof Part]: Part[K] } = { anchor: sc(part.anchor), points: part.points.map(sc) };
      if (part.glow) out.glow = part.glow.map(sc);
      if (part.strokes) out.strokes = part.strokes.map((s) => ({ ...s, pts: s.pts.map(sc) }));
      if (part.spheres) out.spheres = part.spheres.map((s) => ({ c: sc(s.c), r: s.r * k }));
      if (part.busts) out.busts = part.busts.map((b) => b.map((ring) => ring.map(sc)));
      return out;
    }),
  };
}

/** Defaults every shape shares unless it says otherwise: rest sway and a little pitch. */
export function figura(parts: readonly Part[], over: Partial<Figure> = {}): Figure {
  return { parts, sway: 0.15, stillYaw: 0.3, pitch: 0.1, ...over };
}
