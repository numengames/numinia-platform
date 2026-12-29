/**
 * The figures of the community's and the account's menus (ids of
 * lib/place-menu.ts): cover (a portal), members (busts), agents (a robot),
 * software, hardware, keys, plans, pets, vehicles, archive, terms, summary and
 * balance. Pure: no DOM; real 3D data for the shared renderer
 * (scripts/holo-render.ts). The gear of «settings» is the house's (holo-casa.ts).
 */
import { buildPerson, personPart } from './holo-persona';
import { Cuerpo, TAU, figura, ringXY, type Pt2 } from './holo-forma';
import type { Figure, P3, Part } from './holo-render';

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): Pt2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });

/** An arched doorway outline: pillars of half width `w` from `bottom` up to the springing line `spring`, then the arc. */
const arch = (w: number, bottom: number, spring: number): Pt2[] => [
  { x: -w, y: bottom },
  { x: -w, y: spring },
  ...arc(0, spring, w, Math.PI, TAU, 14).slice(1, -1),
  { x: w, y: spring },
  { x: w, y: bottom },
];

/** Cover: a stone portal with a tunnel of lit arches going back into the depth. */
export function buildPortal(): Figure {
  const frame = new Cuerpo();
  frame.extrude(arch(0.58, 0.8, -0.12), -0.14, 0.14, { fill: 0.22 });
  frame.extrude(arch(0.4, 0.8, -0.12), -0.14, 0.14);
  frame.box(0, 0.86, 0, 1.4, 0.1, 0.54, { faces: 'front', cell: 0.3 });
  const tunnel = new Cuerpo();
  for (let k = 0; k < 6; k += 1) {
    const s = 1 - k * 0.13;
    const z = -0.2 - k * 0.2;
    const ring = arch(0.4 * s, 0.8 - (1 - s) * 0.2, -0.12 - (1 - s) * 0.1).map((p) => ({ x: p.x, y: p.y, z }));
    if (k % 2 === 0) tunnel.path(ring, { tone: 'light', alpha: 0.7 - k * 0.07, width: 0.8, dots: false });
    tunnel.dots(ring, true);
  }
  return figura([frame.part(), tunnel.part()], { stillYaw: 0.34, pitch: 0.08 });
}

/** Members: two busts at different depths, a badge on the front one's chest. */
export function buildBustos(): Figure {
  const front = buildPerson(-0.3, 0.22, 1);
  const back = buildPerson(0.42, -0.3, 0.8, -0.04);
  const badge = new Cuerpo({ x: -0.02, y: 0.12, z: 0.42 });
  badge.path(ringXY(0, 0, 0, 0.1, 0.1, 6), { closed: true, tone: 'light', alpha: 0.9, dots: true, fade: false, glow: true });
  badge.dots([{ x: 0, y: 0, z: 0 }], true);
  return figura([personPart(back), personPart(front), badge.part()], { stillYaw: 0.24 });
}

/** Agents: a robot — boxy head with lit eyes and an antenna, neck, torso with a chest panel, ball shoulders and arms. */
export function buildRobot(): Figure {
  const head = new Cuerpo({ y: -0.46 });
  head.box(0, 0, 0, 0.64, 0.46, 0.48, { cell: 0.2 });
  head.discXY(-0.15, -0.02, 0.245, 0.06, 2, true);
  head.discXY(0.15, -0.02, 0.245, 0.06, 2, true);
  head.path(
    [
      { x: -0.14, y: 0.12, z: 0.245 },
      { x: 0.14, y: 0.12, z: 0.245 },
    ],
    { tone: 'light', alpha: 0.8, dots: false, fade: false },
  );
  head.path(
    [
      { x: 0, y: -0.23, z: 0 },
      { x: 0, y: -0.42, z: 0 },
    ],
    { dots: true },
  );
  head.ball({ x: 0, y: -0.46, z: 0 }, 0.06, 16, true);
  head.box(-0.37, 0, 0, 0.08, 0.2, 0.16, { cell: 0.2 });
  head.box(0.37, 0, 0, 0.08, 0.2, 0.16, { cell: 0.2 });
  const neck = new Cuerpo({ y: -0.18 });
  neck.cylinderY(0, 0, 0, 0.1, 0.12, { n: 16 });
  const torso = new Cuerpo({ y: 0.2 });
  torso.box(0, 0, 0, 0.86, 0.6, 0.5, { cell: 0.22 });
  torso.path(
    [
      { x: -0.22, y: -0.12, z: 0.255 },
      { x: 0.22, y: -0.12, z: 0.255 },
      { x: 0.22, y: 0.14, z: 0.255 },
      { x: -0.22, y: 0.14, z: 0.255 },
    ],
    { closed: true, tone: 'light', alpha: 0.8, dots: false, fade: false },
  );
  for (const x of [-0.12, 0, 0.12]) torso.dots([{ x, y: 0, z: 0.26 }], true);
  const arms = new Cuerpo();
  for (const s of [-1, 1]) {
    arms.ball({ x: s * 0.55, y: -0.06, z: 0 }, 0.1, 22);
    arms.box(s * 0.58, 0.22, 0, 0.13, 0.46, 0.17, { cell: 0.2 });
  }
  return figura([head.part(), neck.part(), torso.part(), arms.part()], { stillYaw: 0.28 });
}

/** Software: three windows stacked in depth; the front one holds a title bar, light dots and « < / > ». */
export function buildVentanas(): Figure {
  const parts: Part[] = [];
  const specs = [
    { x: 0.22, y: -0.34, z: -0.38 },
    { x: 0.08, y: -0.12, z: -0.18 },
    { x: -0.1, y: 0.12, z: 0.04 },
  ];
  specs.forEach(({ x, y, z }, i) => {
    const win = new Cuerpo({ x, y, z });
    win.box(0, 0, 0, 1.0, 0.9, 0.06, { faces: 'front', cell: 0.26 });
    const f = 0.034;
    win.path(
      [
        { x: -0.5, y: -0.28, z: f },
        { x: 0.5, y: -0.28, z: f },
      ],
      { alpha: 0.7, width: 0.8, dots: true, fade: false },
    );
    if (i === 2) {
      for (const dx of [-0.42, -0.34, -0.26]) win.dots([{ x: dx, y: -0.36, z: f }], true);
      win.path(
        [
          { x: -0.18, y: -0.02, z: f },
          { x: -0.34, y: 0.1, z: f },
          { x: -0.18, y: 0.22, z: f },
        ],
        { tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false },
      );
      win.path(
        [
          { x: 0.18, y: -0.02, z: f },
          { x: 0.34, y: 0.1, z: f },
          { x: 0.18, y: 0.22, z: f },
        ],
        { tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false },
      );
      win.path(
        [
          { x: 0.06, y: -0.05, z: f },
          { x: -0.06, y: 0.25, z: f },
        ],
        { tone: 'light', alpha: 0.7, dots: false, fade: false },
      );
    } else {
      for (const dy of [-0.08, 0.04, 0.16]) {
        win.path(
          [
            { x: -0.4, y: dy, z: f },
            { x: 0.1 + (dy > 0 ? 0 : 0.2), y: dy, z: f },
          ],
          { alpha: 0.5, width: 0.7, dots: false, fade: false },
        );
      }
    }
    parts.push(win.part());
  });
  return figura(parts, { stillYaw: 0.38, pitch: 0.12 });
}

/** Hardware: a chip standing on its edge, die lit, pins on four sides. */
export function buildChip(): Figure {
  const c = new Cuerpo();
  c.box(0, 0, 0, 0.84, 0.84, 0.16, { cell: 0.2 });
  const f = 0.085;
  c.path(
    [
      { x: -0.25, y: -0.25, z: f },
      { x: 0.25, y: -0.25, z: f },
      { x: 0.25, y: 0.25, z: f },
      { x: -0.25, y: 0.25, z: f },
    ],
    { closed: true, tone: 'light', alpha: 0.9, dots: false, fade: false },
  );
  for (let i = 0; i <= 3; i += 1) for (let j = 0; j <= 3; j += 1) c.dots([{ x: -0.19 + i * 0.127, y: -0.19 + j * 0.127, z: f }], true);
  c.path(ringXY(-0.33, -0.33, f, 0.04, 0.04, 8), { closed: true, dots: false, fade: false });
  const pins: P3[][] = [];
  for (let k = 0; k < 6; k += 1) {
    const t = -0.33 + k * 0.132;
    pins.push(
      [{ x: -0.42, y: t, z: 0 }, { x: -0.58, y: t, z: 0 }],
      [{ x: 0.42, y: t, z: 0 }, { x: 0.58, y: t, z: 0 }],
      [{ x: t, y: -0.42, z: 0 }, { x: t, y: -0.58, z: 0 }],
      [{ x: t, y: 0.42, z: 0 }, { x: t, y: 0.58, z: 0 }],
    );
  }
  for (const pin of pins) c.path(pin, { width: 0.8, fade: false });
  return figura([c.part()], { stillYaw: 0.36, pitch: 0.1 });
}

function keyOf(xf: { x: number; y: number; z: number; roll: number; yaw: number }, s: number, lit: boolean): Cuerpo {
  const k = new Cuerpo(xf);
  const hz = 0.05 * s;
  for (const z of [-hz, hz]) {
    k.path(ringXY(-0.5 * s, 0, z, 0.28 * s, 0.28 * s, 30), { closed: true });
    k.path(ringXY(-0.5 * s, 0, z, 0.12 * s, 0.12 * s, 20), { closed: true, tone: lit ? 'light' : 'line' });
  }
  for (let a = 0; a < 8; a += 1) {
    const q = (a / 8) * TAU;
    k.path(
      [
        { x: (-0.5 + Math.cos(q) * 0.28) * s, y: Math.sin(q) * 0.28 * s, z: -hz },
        { x: (-0.5 + Math.cos(q) * 0.28) * s, y: Math.sin(q) * 0.28 * s, z: hz },
      ],
      { dots: false },
    );
  }
  k.box(0.28 * s, 0, 0, 0.98 * s, 0.12 * s, 0.1 * s, { faces: 'front', cell: 0.3 });
  [
    [0.5, 0.15],
    [0.64, 0.1],
    [0.78, 0.17],
  ].forEach(([x, h]) => k.box((x as number) * s, (0.06 + (h as number) / 2) * s, 0, 0.08 * s, (h as number) * s, 0.1 * s, { faces: 'none' }));
  return k;
}

/** Keys: two keys, one in front and one behind, each with a bow ring and toothed blade. */
export function buildLlaves(): Figure {
  return figura(
    [
      keyOf({ x: 0.0, y: 0.0, z: -0.25, roll: 0.95, yaw: 0.0 }, 1.0, false).part(),
      keyOf({ x: 0.0, y: 0.0, z: 0.2, roll: -0.8, yaw: 0.0 }, 1.1, true).part(),
    ],
    { stillYaw: 0.34 },
  );
}

/** Plans: three tiers of rising height; one, two and three lit points tell them apart. */
export function buildPlanes(): Figure {
  const parts: Part[] = [];
  const base = new Cuerpo({ y: 0.835 });
  base.box(0, 0, 0, 1.6, 0.07, 0.7, { faces: 'front', cell: 0.3 });
  parts.push(base.part());
  [0.62, 1.1, 1.58].forEach((h, i) => {
    const tier = new Cuerpo({ x: -0.5 + i * 0.5, y: 0.8 - h / 2 });
    tier.box(0, 0, 0, 0.44, h, 0.5, { cell: 0.22 });
    for (let l = 0; l <= i; l += 1) tier.dots([{ x: -0.1 * i + l * 0.2, y: -h / 2 + 0.14, z: 0.255 }], true);
    if (i === 2) tier.discXZ(0, -h / 2, 0, 0.14, 0.14, 2, true);
    parts.push(tier.part());
  });
  return figura(parts, { stillYaw: 0.34, pitch: 0.14 });
}

/** Pets: a paw — one palm pad as a squashed ellipsoid and four toe spheres. */
export function buildPata(): Figure {
  const pad = new Cuerpo({ y: 0.45 });
  pad.lathe(
    Array.from({ length: 9 }, (_, i) => {
      const t = -1 + (i / 8) * 2;
      const f = Math.sqrt(Math.max(0, 1 - t * t));
      return [t * 0.38, Math.max(0.02, 0.6 * f), Math.max(0.02, 0.32 * f)] as const;
    }),
    0,
    0,
    { n: 20, lines: [2, 4, 6] },
  );
  const toes = new Cuerpo();
  for (const [x, y, r] of [
    [-0.62, -0.08, 0.2],
    [-0.27, -0.5, 0.21],
    [0.27, -0.5, 0.21],
    [0.62, -0.08, 0.2],
  ] as const) {
    toes.ball({ x, y, z: 0.02 }, r, 40);
  }
  return figura([pad.part(), toes.part()], { stillYaw: 0.28, pitch: 0.12 });
}

/** Vehicles: a car in three quarters — body with depth, window lines, four wheels, lit lamps. */
export function buildCoche(): Figure {
  const body = new Cuerpo();
  body.extrude(
    [
      { x: -0.8, y: 0.3 },
      { x: -0.8, y: -0.2 },
      { x: -0.7, y: -0.62 },
      { x: -0.5, y: -0.76 },
      { x: 0.2, y: -0.76 },
      { x: 0.42, y: -0.6 },
      { x: 0.55, y: -0.18 },
      { x: 0.8, y: -0.12 },
      { x: 0.8, y: 0.3 },
    ],
    -0.3,
    0.3,
    { fill: 0.2 },
  );
  for (const z of [-0.31, 0.31]) {
    for (const win of [
      [
        [-0.64, -0.2],
        [-0.58, -0.56],
        [-0.28, -0.7],
        [-0.28, -0.2],
      ],
      [
        [-0.18, -0.7],
        [0.16, -0.7],
        [0.34, -0.54],
        [0.44, -0.2],
        [-0.18, -0.2],
      ],
    ] as const) {
      body.path(
        win.map(([x, y]) => ({ x: x as number, y: y as number, z })),
        { closed: true, tone: 'light', alpha: 0.7, dots: false, fade: false },
      );
    }
  }
  for (const z of [-0.2, 0.2]) {
    body.dots(
      Array.from({ length: 10 }, (_, i) => ({ x: 0.802, y: 0.07 + Math.sin((i / 10) * TAU) * 0.05, z: z + Math.cos((i / 10) * TAU) * 0.06 })),
      true,
    );
  }
  const parts: Part[] = [body.part()];
  for (const x of [-0.46, 0.46]) {
    for (const z of [-0.3, 0.3]) {
      const w = new Cuerpo({ x, y: 0.3, z });
      for (const dz of [-0.06, 0.06]) w.path(ringXY(0, 0, dz, 0.26, 0.26, 28), { closed: true });
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * TAU;
        w.path(
          [
            { x: Math.cos(a) * 0.26, y: Math.sin(a) * 0.26, z: -0.06 },
            { x: Math.cos(a) * 0.26, y: Math.sin(a) * 0.26, z: 0.06 },
          ],
          { dots: false },
        );
      }
      w.path(ringXY(0, 0, z > 0 ? 0.065 : -0.065, 0.1, 0.1, 14), { closed: true, tone: 'light', alpha: 0.7, dots: true, fade: false });
      parts.push(w.part());
    }
  }
  return figura(parts, { stillYaw: 0.42, pitch: 0.1, sway: 0.14 });
}

/** Archive: a filing cabinet with three drawers, the middle one pulled out with papers standing in it. */
export function buildArchivador(): Figure {
  const parts: Part[] = [];
  const cab = new Cuerpo();
  cab.box(0, 0, 0, 1.2, 1.56, 0.6, { cell: 0.26 });
  for (const cy of [-0.52, 0.52]) {
    cab.path(
      [
        { x: -0.5, y: cy - 0.17, z: 0.305 },
        { x: 0.5, y: cy - 0.17, z: 0.305 },
        { x: 0.5, y: cy + 0.17, z: 0.305 },
        { x: -0.5, y: cy + 0.17, z: 0.305 },
      ],
      { closed: true, alpha: 0.7, width: 0.8, dots: false, fade: false },
    );
    cab.path(
      [
        { x: -0.12, y: cy, z: 0.32 },
        { x: 0.12, y: cy, z: 0.32 },
      ],
      { tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false },
    );
  }
  cab.path(
    [
      { x: -0.5, y: -0.17, z: 0.305 },
      { x: 0.5, y: -0.17, z: 0.305 },
      { x: 0.5, y: 0.17, z: 0.305 },
      { x: -0.5, y: 0.17, z: 0.305 },
    ],
    { closed: true, alpha: 0.3, width: 0.6, dots: false, fade: false },
  );
  parts.push(cab.part());
  const drawer = new Cuerpo({ y: 0, z: 0.55 });
  drawer.box(0, 0, 0, 1.04, 0.34, 0.58, { cell: 0.22 });
  drawer.path(
    [
      { x: -0.12, y: 0, z: 0.3 },
      { x: 0.12, y: 0, z: 0.3 },
    ],
    { tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false },
  );
  parts.push(drawer.part());
  const papers = new Cuerpo({ y: -0.28, z: 0.55 });
  [-0.12, 0.0, 0.12].forEach((z, i) => papers.box(-0.06 + i * 0.05, 0, z, 0.7, 0.26, 0.03, { faces: 'front', cell: 0.2, alpha: 0.85 }));
  parts.push(papers.part());
  return figura(parts, { stillYaw: 0.36, pitch: 0.12 });
}

/** Terms: a scroll — two rolled ends, the sheet between with ruled lines, a seal with ribbons. */
export function buildPergamino(): Figure {
  const sheet = new Cuerpo();
  sheet.box(0, 0, 0, 1.0, 1.1, 0.04, { faces: 'front', cell: 0.24 });
  const f = 0.024;
  [
    [-0.3, 0.6],
    [-0.18, 0.6],
    [-0.06, 0.6],
    [0.06, 0.6],
    [0.18, 0.3],
  ].forEach(([y, w]) =>
    sheet.path(
      [
        { x: -0.36, y: y as number, z: f },
        { x: -0.36 + (w as number), y: y as number, z: f },
      ],
      { alpha: 0.65, width: 0.8, dots: true, fade: false },
    ),
  );
  const top = new Cuerpo({ y: -0.57 });
  top.cylinderX(0, 0, 0, 0.1, 1.2);
  const bottom = new Cuerpo({ y: 0.57 });
  bottom.cylinderX(0, 0, 0, 0.1, 1.2);
  const seal = new Cuerpo({ x: 0.28, y: 0.34, z: 0.07 });
  seal.path(ringXY(0, 0, 0, 0.12, 0.12, 20), { closed: true, tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false });
  seal.discXY(0, 0, 0, 0.1, 2, true);
  for (const s of [-1, 1]) {
    seal.path(
      [
        { x: s * 0.05, y: 0.1, z: 0 },
        { x: s * 0.13, y: 0.27, z: 0.01 },
      ],
      { tone: 'light', alpha: 0.8, dots: true, fade: false },
    );
  }
  return figura([sheet.part(), top.part(), bottom.part(), seal.part()], { stillYaw: 0.32, pitch: 0.1 });
}

/** Summary: a clipboard whose sheet carries three raised bars and a lit trend line over their tops. */
export function buildTablero(): Figure {
  const board = new Cuerpo();
  board.box(0, 0, 0, 1.16, 1.26, 0.07, { faces: 'front', cell: 0.26 });
  board.box(0, -0.66, 0.06, 0.32, 0.12, 0.09, { faces: 'none' });
  const sheet = new Cuerpo({ z: 0.05 });
  sheet.box(0, 0.04, 0, 0.98, 0.96, 0.015, { faces: 'front', cell: 0.26, alpha: 0.7 });
  for (const dy of [-0.34, -0.24]) {
    sheet.path(
      [
        { x: -0.38, y: dy, z: 0.012 },
        { x: 0.38 - (dy < -0.3 ? 0 : 0.2), y: dy, z: 0.012 },
      ],
      { alpha: 0.55, width: 0.7, dots: false, fade: false },
    );
  }
  const bars = new Cuerpo({ z: 0.13 });
  const hs = [0.24, 0.42, 0.34];
  const tops: P3[] = [];
  hs.forEach((h, i) => {
    const x = -0.28 + i * 0.28;
    bars.box(x, 0.4 - h / 2, 0, 0.16, h, 0.16, { cell: 0.14 });
    tops.push({ x, y: 0.4 - h - 0.05, z: 0.1 });
  });
  bars.path(tops, { tone: 'light', alpha: 0.9, dots: true, glow: true, fade: false });
  return figura([board.part(), sheet.part(), bars.part()], { stillYaw: 0.3, pitch: 0.1 });
}

/** Balance: a scale — base, post, beam leaning a little, two hanging pans on strings. */
export function buildBalanza(): Figure {
  const parts: Part[] = [];
  const stand = new Cuerpo();
  stand.cylinderY(0, 0.9, 0, 0.42, 0.08, { n: 28 });
  stand.cylinderY(0, 0.15, 0, 0.05, 1.5, { n: 14, lines: 'none' });
  stand.ball({ x: 0, y: -0.62, z: 0 }, 0.07, 20, true);
  parts.push(stand.part());
  const roll = 0.1;
  const beam = new Cuerpo({ y: -0.5, roll });
  beam.box(0, 0, 0, 1.5, 0.07, 0.08, { faces: 'front', cell: 0.2 });
  parts.push(beam.part());
  for (const s of [-1, 1]) {
    const end = beam.at({ x: s * 0.73, y: 0, z: 0 });
    const pan = new Cuerpo({ x: end.x, y: end.y + 0.75 });
    pan.lathe(
      [
        [-0.04, 0.28],
        [0, 0.27],
        [0.05, 0.2],
        [0.09, 0.1],
        [0.1, 0.02],
      ],
      0,
      0,
      { n: 20, lines: [0] },
    );
    for (const [dx, dz] of [
      [-0.26, 0],
      [0.26, 0],
      [0, 0.22],
    ] as const) {
      pan.path(
        [
          { x: dx, y: -0.04, z: dz },
          { x: 0, y: -0.75, z: 0 },
        ],
        { alpha: 0.7, width: 0.7, dots: true, fade: false },
      );
    }
    pan.discXZ(0, 0.0, 0, 0.18, 0.18, 1, s > 0);
    parts.push(pan.part());
  }
  return figura(parts, { stillYaw: 0.28, pitch: 0.1 });
}

