/**
 * The house's rooms as volumes (ids of lib/place-menu.ts «house-*»): the
 * laboratory's flask, the assets' exploded cube, the prices' coins, the servers'
 * rack, the census' person cards and the settings' gear. Worlds and communities
 * of the house reuse the city's planet and people (holo-secciones registry).
 * Pure: no DOM. Every figure is real 3D data for the shared renderer.
 */
import { figura, gear, ringXY, Cuerpo, TAU } from './holo-forma';
import type { Figure, Part } from './holo-render';

/** Laboratory: an Erlenmeyer flask, liquid level in the highlight, bubbles. */
export function buildMatraz(): Figure {
  const c = new Cuerpo({ y: 0 });
  c.lathe(
    [
      [-0.82, 0.19],
      [-0.74, 0.14],
      [-0.5, 0.13],
      [-0.3, 0.2],
      [-0.05, 0.36],
      [0.2, 0.55],
      [0.42, 0.68],
      [0.58, 0.66],
      [0.67, 0.48],
      [0.71, 0.2],
    ],
    0,
    0,
    { n: 22, lines: [0, 3, 6, 8] },
  );
  // The liquid: a surface disc and its rim, all in the highlight; bubbles rising in it.
  c.discXZ(0, 0.24, 0, 0.5, 0.5, 3, true);
  c.path(
    Array.from({ length: 40 }, (_, i) => ({ x: Math.cos((i / 40) * TAU) * 0.52, y: 0.24, z: Math.sin((i / 40) * TAU) * 0.52 })),
    { closed: true, tone: 'light', alpha: 0.8, dots: false },
  );
  for (const [x, y, z] of [
    [-0.18, 0.4, 0.1],
    [0.15, 0.5, -0.12],
    [0.05, 0.33, 0.2],
    [-0.3, 0.55, -0.1],
    [0.3, 0.38, 0.05],
  ] as const) {
    c.ball({ x, y, z }, 0.04, 8, true);
  }
  return figura([c.part()], { stillYaw: 0.26 });
}

/** Assets: a cube taken apart in eight, each piece a cube, the core lit. */
export function buildCuboDespiezado(): Figure {
  const parts: Part[] = [];
  const S = 0.34;
  const away = 0.3;
  const guides = new Cuerpo();
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const cube = new Cuerpo({ x: sx * away, y: sy * away, z: sz * away });
        cube.box(0, 0, 0, S, S, S, { faces: 'all', cell: 0.17 });
        parts.push(cube.part());
        // The explosion line, from the piece's inner corner towards the core.
        guides.path(
          [
            { x: sx * (away - S / 2), y: sy * (away - S / 2), z: sz * (away - S / 2) },
            { x: sx * 0.1, y: sy * 0.1, z: sz * 0.1 },
          ],
          { tone: 'light', alpha: 0.35, width: 0.6, dots: false, fade: false },
        );
      }
    }
  }
  guides.box(0, 0, 0, 0.14, 0.14, 0.14, { faces: 'none', glow: true, tone: 'light' });
  guides.dots([{ x: 0, y: 0, z: 0 }], true);
  parts.push(guides.part());
  return figura(parts, { stillYaw: 0.34, pitch: 0.12 });
}

/** Prices: a stack of four coins and one standing on its edge. */
export function buildMonedas(): Figure {
  const parts: Part[] = [];
  const offsets = [0.03, -0.05, 0.06, -0.02, 0.04, -0.03];
  offsets.forEach((dx, i) => {
    const coin = new Cuerpo({ x: -0.3 + dx, y: 0.8 - i * 0.2 });
    coin.cylinderY(0, 0, 0, 0.44, 0.11, { n: 28 });
    coin.path(
      Array.from({ length: 36 }, (_, k) => ({ x: Math.cos((k / 36) * TAU) * 0.32, y: -0.055, z: Math.sin((k / 36) * TAU) * 0.32 })),
      { closed: true, tone: 'light', alpha: 0.55, width: 0.7, dots: false },
    );
    parts.push(coin.part());
  });
  const edge = new Cuerpo({ x: 0.46, y: 0.2, z: 0.3, yaw: 0.55 });
  const front = 0.06;
  edge.path(ringXY(0, 0, front, 0.5, 0.5, 32), { closed: true });
  edge.path(ringXY(0, 0, -front, 0.5, 0.5, 32), { closed: true });
  for (let k = 0; k < 10; k += 1) {
    const a = (k / 10) * TAU;
    edge.path(
      [
        { x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5, z: -front },
        { x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5, z: front },
      ],
      { dots: false },
    );
  }
  edge.path(ringXY(0, 0, front, 0.35, 0.35, 28), { closed: true, tone: 'light', alpha: 0.7, dots: false });
  edge.discXY(0, 0, front, 0.32, 2, true);
  parts.push(edge.part());
  return figura(parts, { stillYaw: 0.3, pitch: 0.16 });
}

/** Servers: a rack with five units; each carries vents and its lit status points. */
export function buildRack(): Figure {
  const parts: Part[] = [];
  const frame = new Cuerpo();
  frame.box(0, 0, 0, 1.4, 1.62, 0.7, { faces: 'none' });
  parts.push(frame.part());
  const leds = [3, 2, 3, 1, 2];
  for (let i = 0; i < 5; i += 1) {
    const unit = new Cuerpo({ y: -0.62 + i * 0.31, z: 0.04 });
    unit.box(0, 0, 0, 1.2, 0.22, 0.58, { faces: 'front', cell: 0.34 });
    for (const dy of [-0.05, 0.05]) {
      unit.path(
        [
          { x: -0.54, y: dy, z: 0.295 },
          { x: -0.14, y: dy, z: 0.295 },
        ],
        { alpha: 0.6, width: 0.7, dots: false, fade: false },
      );
    }
    for (let l = 0; l < (leds[i] ?? 1); l += 1) unit.dots([{ x: 0.52 - l * 0.09, y: 0, z: 0.3 }], true);
    parts.push(unit.part());
  }
  return figura(parts, { stillYaw: 0.3, pitch: 0.08 });
}

/** Census: three person cards fanned in depth, a head and shoulders on each. */
export function buildFichas(): Figure {
  const parts: Part[] = [];
  const cards = [
    { x: -0.42, z: -0.1, yaw: -0.42, tone: 'line' as const },
    { x: 0.42, z: -0.1, yaw: 0.42, tone: 'line' as const },
    { x: 0, z: 0.12, yaw: 0, tone: 'light' as const },
  ];
  for (const { x, z, yaw, tone } of cards) {
    const card = new Cuerpo({ x, z, yaw });
    card.box(0, 0, 0, 0.7, 1.3, 0.06, { faces: 'front', cell: 0.22 });
    const f = 0.034;
    card.path(ringXY(0, -0.28, f, 0.12, 0.12, 18), { closed: true, tone, alpha: 0.9, dots: false, fade: false });
    card.discXY(0, -0.28, f, 0.12, 1, tone === 'light');
    card.path(
      Array.from({ length: 13 }, (_, k) => {
        const a = Math.PI + (k / 12) * Math.PI;
        return { x: Math.cos(a) * 0.25, y: 0.05 + Math.sin(a) * 0.2, z: f };
      }),
      { tone, alpha: 0.9, dots: true, fade: false },
    );
    for (const [dy, len] of [
      [0.32, 0.46],
      [0.42, 0.3],
      [0.52, 0.38],
    ] as const) {
      card.path(
        [
          { x: -len / 2, y: dy, z: f },
          { x: len / 2, y: dy, z: f },
        ],
        { alpha: 0.6, width: 0.7, dots: false, fade: false },
      );
    }
    parts.push(card.part());
  }
  return figura(parts, { stillYaw: 0.2, pitch: 0.08 });
}

/** Settings: a large gear meshing with a small one, both with depth and a bore. */
export function buildEngranaje(): Figure {
  const big = gear({ x: -0.2, y: 0.08 }, 0.72, 0.58, 10, 0.24, 0);
  const small = gear({ x: 0.55, y: -0.52, z: 0.0 }, 0.34, 0.26, 6, 0.24, 0.52);
  return figura([big.part(), small.part()], { stillYaw: 0.3, pitch: 0.1, sway: 0.16 });
}
