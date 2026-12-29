/**
 * The figures of the game places (ids of lib/place-menu.ts): videogame (a volumetric
 * game controller), how (an open guide with a question mark over it) and codex, the
 * role-playing book (a twenty-sided die). Pure: no DOM; real 3D data for the shared
 * renderer (scripts/holo-render.ts), built with the kit of holo-forma.ts. Each one is
 * modelled around its origin at about the size of the others; `equalSize`
 * (holo-comunidad.ts) puts it at the planet's apparent size.
 */
import { Cuerpo, TAU, figura, ringXY, type Pt2 } from './holo-forma';
import type { Figure, P3 } from './holo-render';

const mirror = (right: readonly Pt2[]): Pt2[] => [...right, ...right.map((p) => ({ x: -p.x, y: p.y })).reverse()];

/** A plus sign (XY) with arms of half length `len` and half width `w`. */
const cross = (len: number, w: number): Pt2[] => [
  { x: -w, y: -len },
  { x: w, y: -len },
  { x: w, y: -w },
  { x: len, y: -w },
  { x: len, y: w },
  { x: w, y: w },
  { x: w, y: len },
  { x: -w, y: len },
  { x: -w, y: w },
  { x: -len, y: w },
  { x: -len, y: -w },
  { x: -w, y: -w },
];

/** Videogame: a controller with real thickness — grips, shoulder bumpers, triggers behind, d-pad, two sticks, four lit buttons. */
export function buildMando(): Figure {
  const half: Pt2[] = [
    { x: 0.5, y: -0.42 },
    { x: 0.78, y: -0.34 },
    { x: 0.92, y: -0.1 },
    { x: 0.98, y: 0.25 },
    { x: 0.96, y: 0.62 },
    { x: 0.86, y: 0.8 },
    { x: 0.72, y: 0.78 },
    { x: 0.6, y: 0.55 },
    { x: 0.45, y: 0.36 },
    { x: 0.25, y: 0.3 },
  ];
  const outline = [{ x: 0, y: -0.42 }, ...mirror(half).slice(0, half.length), { x: 0, y: 0.3 }, ...mirror(half).slice(half.length)];
  const body = new Cuerpo();
  body.extrude(outline, -0.17, 0.17, { fill: 0.2 });
  const bumpers = new Cuerpo();
  for (const s of [-1, 1]) {
    bumpers.box(s * 0.6, -0.52, -0.02, 0.5, 0.1, 0.28, { cell: 0.2 });
    bumpers.box(s * 0.62, -0.46, -0.25, 0.38, 0.16, 0.14, { faces: 'none' });
  }
  const dpad = new Cuerpo({ x: -0.3, y: 0.1, z: 0.17 });
  dpad.extrude(cross(0.17, 0.055), 0, 0.09, { fill: 0.11 });
  const sticks = new Cuerpo({ z: 0.17 });
  for (const [x, y] of [
    [-0.52, -0.1],
    [0.3, 0.1],
  ] as const) {
    sticks.path(ringXY(x, y, 0, 0.14, 0.14, 20), { closed: true, dots: true });
    sticks.ball({ x, y, z: 0.1 }, 0.1, 22);
  }
  const buttons = new Cuerpo({ x: 0.58, y: -0.1, z: 0.17 });
  for (const [x, y] of [
    [0, -0.14],
    [0.14, 0],
    [0, 0.14],
    [-0.14, 0],
  ] as const) {
    buttons.discXY(x, y, 0.03, 0.055, 2, true);
  }
  const centre = new Cuerpo({ y: -0.12, z: 0.17 });
  for (const x of [-0.1, 0.1]) centre.discXY(x, 0, 0.02, 0.03, 1, true);
  return figura([body.part(), bumpers.part(), dpad.part(), sticks.part(), buttons.part(), centre.part()], {
    stillYaw: 0.3,
    pitch: 0.12,
  });
}

const page = (x0: number, x1: number): Pt2[] => [
  { x: x0, y: -0.46 },
  { x: x1, y: -0.46 },
  { x: x1, y: 0.46 },
  { x: x0, y: 0.46 },
];

/** How it works: an open guide (two leaves in a V, text lines, a spine) with a lit question mark floating over its gutter. */
export function buildGuia(): Figure {
  const leaves: Cuerpo[] = [];
  for (const s of [-1, 1]) {
    const leaf = new Cuerpo({ y: 0.42, yaw: s * 0.32 });
    const [a, b] = s < 0 ? [-1.05, 0] : [0, 1.05];
    leaf.extrude(page(a, b), -0.07, 0.07, { fill: 0.1 });
    leaf.extrude(page(a * 1.04, b * 1.04 + (s < 0 ? 0.04 : 0)), -0.14, -0.11, { alpha: 0.6, fill: 0.12 });
    for (let k = 0; k < 5; k += 1) {
      const y = -0.3 + k * 0.17;
      const end = k === 4 ? 0.55 : 0.92;
      const l = s < 0 ? -0.12 : 0.12;
      const r = s < 0 ? -end : end;
      leaf.path(
        [
          { x: l, y, z: 0.08 },
          { x: r, y, z: 0.08 },
        ],
        { tone: 'light', alpha: 0.55, width: 0.7, dots: false },
      );
    }
    leaves.push(leaf);
  }
  const spine = new Cuerpo({ y: 0.42 });
  spine.path(
    [
      { x: 0, y: -0.46, z: 0 },
      { x: 0, y: 0.46, z: 0 },
    ],
    { dots: true },
  );
  const mark = new Cuerpo({ y: -0.68, z: 0.1 });
  const hook: P3[] = Array.from({ length: 16 }, (_, i) => {
    const a = Math.PI + ((TAU * 0.72) * i) / 15;
    return { x: Math.cos(a) * 0.18, y: -0.11 + Math.sin(a) * 0.18, z: 0 };
  });
  const stem: P3[] = [...hook, { x: 0, y: 0.16, z: 0 }];
  for (const z of [-0.06, 0, 0.06]) {
    mark.path(
      stem.map((p) => ({ ...p, z })),
      { tone: 'light', alpha: 0.9, width: 1.2, dots: true, fade: false, glow: true },
    );
  }
  mark.ball({ x: 0, y: 0.32, z: 0 }, 0.05, 14, true);
  return figura([...leaves.map((l) => l.part()), spine.part(), mark.part()], { stillYaw: 0.26, pitch: 0.2 });
}

/** The icosahedron's 12 vertices, (0, ±1, ±φ) and its cyclic permutations, scaled to circumradius `r`. */
function icosahedron(r: number): P3[] {
  const f = (1 + Math.sqrt(5)) / 2;
  const k = r / Math.hypot(1, f);
  const out: P3[] = [];
  for (const a of [-1, 1]) {
    for (const b of [-f, f]) {
      out.push({ x: 0, y: a * k, z: b * k }, { x: a * k, y: b * k, z: 0 }, { x: b * k, y: 0, z: a * k });
    }
  }
  return out;
}

const gap = (a: P3, b: P3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Role-playing games: a twenty-sided die — 30 edges, 12 vertices, the 20 faces each marked with a lit point. */
export function buildD20(): Figure {
  const vs = icosahedron(0.85);
  const edge = Math.min(...vs.slice(1).map((v) => gap(vs[0] as P3, v)));
  const near = (a: P3, b: P3): boolean => Math.abs(gap(a, b) - edge) < edge * 0.02;
  const die = new Cuerpo({ roll: 0.32, yaw: 0.4 });
  const faces: [P3, P3, P3][] = [];
  for (let i = 0; i < vs.length; i += 1) {
    for (let j = i + 1; j < vs.length; j += 1) {
      const a = vs[i] as P3;
      const b = vs[j] as P3;
      if (!near(a, b)) continue;
      die.path([a, b], { dots: true });
      for (let m = j + 1; m < vs.length; m += 1) {
        const c = vs[m] as P3;
        if (near(a, c) && near(b, c)) faces.push([a, b, c]);
      }
    }
  }
  die.dots(vs, true);
  for (const [a, b, c] of faces) {
    const mid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
    die.dots([mid], true);
    die.dots(
      [a, b, c].map((v) => ({ x: mid.x + (v.x - mid.x) * 0.45, y: mid.y + (v.y - mid.y) * 0.45, z: mid.z + (v.z - mid.z) * 0.45 })),
    );
  }
  return figura([die.part()], { stillYaw: 0.3, pitch: 0.16 });
}

/** The three figures by their place-menu ids. */
export const FIGURAS_JUEGOS = { videogame: buildMando, how: buildGuia, codex: buildD20 } as const;
