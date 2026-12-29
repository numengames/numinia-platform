/**
 * The Encounters hologram's figure (chrome/HoloComunidad.astro, seccion
 * "encounters"): a wall calendar as a volume — a pad with thickness, two
 * binder rings looping over its top edge, a header band, a 7 × 5 grid of days
 * as small point blocks, and ONE date raised out of the page in the highlight
 * colour. The date has no number: what it says is «this day», not a made-up
 * day of the month. Drawn by the shared renderer (scripts/holo-render.ts).
 */
import { along, type Figure, type P3, type Part, type Stroke } from './holo-render';

const TAU = Math.PI * 2;

/** The pad: x across, y down (screen-like), z towards the viewer. */
export const PAD = {
  left: -0.74,
  right: 0.74,
  top: -0.62,
  bottom: 0.76,
  front: 0.08,
  back: -0.08,
} as const;
/** The header band's lower edge. */
export const BAND = -0.32;
export const COLS = 7;
export const ROWS = 5;
/** The highlighted date's cell (column, row), counted from 0; away from the edges so it reads as «a day». */
export const HIGHLIGHT = { col: 4, row: 2 } as const;
/** How far the date stands out of the page. */
export const LIFT = 0.24;

const rect = (l: number, t: number, r: number, b: number, z: number): P3[] => [
  { x: l, y: t, z },
  { x: r, y: t, z },
  { x: r, y: b, z },
  { x: l, y: b, z },
];

/** The centre and half size of a day cell on the front face. */
export function cell(col: number, row: number): { x: number; y: number; half: number } {
  const gl = PAD.left + 0.07;
  const gr = PAD.right - 0.07;
  const gt = BAND + 0.07;
  const gb = PAD.bottom - 0.06;
  const cw = (gr - gl) / COLS;
  const ch = (gb - gt) / ROWS;
  return { x: gl + cw * (col + 0.5), y: gt + ch * (row + 0.5), half: Math.min(cw, ch) * 0.27 };
}

export function buildCalendar(): Figure {
  const { left, right, top, bottom, front, back } = PAD;
  const points: P3[] = [];
  // The day blocks: a little 2 × 2 block of points per day (the highlighted one leaves its place empty).
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (col === HIGHLIGHT.col && row === HIGHLIGHT.row) continue;
      const c = cell(col, row);
      const d = c.half * 0.55;
      for (const [dx, dy] of [
        [-d, -d],
        [d, -d],
        [-d, d],
        [d, d],
      ] as const)
        points.push({ x: c.x + dx, y: c.y + dy, z: front });
    }
  }
  // The header band, filled with a fine grid of points (the month's strip, without words).
  for (let i = 0; i < 18; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      points.push({
        x: left + 0.08 + (i / 17) * (right - left - 0.16),
        y: top + 0.08 + j * 0.075,
        z: front,
      });
    }
  }
  // The pad's edges as points too, front and back: the volume shows in the cloud itself.
  const corners = rect(left, top, right, bottom, front);
  const cornersBack = rect(left, top, right, bottom, back);
  for (let n = 0; n < 4; n += 1) {
    const a = corners[n] as P3;
    const b = corners[(n + 1) % 4] as P3;
    const ab = cornersBack[n] as P3;
    const bb = cornersBack[(n + 1) % 4] as P3;
    points.push(...along(a, b, 16), ...along(ab, bb, 12));
  }

  const strokes: Stroke[] = [
    { pts: corners, closed: true },
    { pts: cornersBack, closed: true, fade: true, alpha: 0.6 },
    // The thickness: the four short edges between the faces.
    ...corners.map((c, n) => ({ pts: [c, cornersBack[n] as P3], alpha: 0.7 })),
    // The header band's lower edge.
    {
      pts: [
        { x: left, y: BAND, z: front },
        { x: right, y: BAND, z: front },
      ],
      alpha: 0.75,
    },
  ];
  // Two binder rings, loops in the y–z plane over the top edge (a real 3D hoop: it turns with the pad).
  for (const rx of [-0.38, 0.38]) {
    const loop: P3[] = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU;
      return { x: rx, y: top + Math.sin(a) * 0.14, z: Math.cos(a) * 0.14 };
    });
    strokes.push({ pts: loop, closed: true, fade: true, tone: 'light', alpha: 0.8, width: 0.9 });
  }

  // The date: its place on the page outlined, and the same square raised out of it, joined by four edges.
  const c = cell(HIGHLIGHT.col, HIGHLIGHT.row);
  const s = c.half * 1.6;
  const seat = rect(c.x - s, c.y - s, c.x + s, c.y + s, front);
  const raised = rect(c.x - s, c.y - s, c.x + s, c.y + s, front + LIFT);
  const glow: P3[] = [];
  for (let i = 0; i < 5; i += 1) {
    for (let j = 0; j < 5; j += 1) {
      glow.push({
        x: c.x - s * 0.66 + (i / 4) * s * 1.32,
        y: c.y - s * 0.66 + (j / 4) * s * 1.32,
        z: front + LIFT,
      });
    }
  }
  const date: Part = {
    anchor: { x: c.x, y: c.y, z: front + LIFT },
    points: [],
    glow,
    strokes: [
      { pts: raised, closed: true, tone: 'light', alpha: 0.95, width: 1.15 },
      { pts: seat, closed: true, tone: 'light', alpha: 0.4, width: 0.6 },
      ...seat.map((p, n) => ({
        pts: [p, raised[n] as P3],
        tone: 'light' as const,
        alpha: 0.55,
        width: 0.6,
      })),
    ],
  };

  return {
    parts: [{ anchor: { x: 0, y: 0, z: 0 }, points, strokes }, date],
    sway: 0.16,
    stillYaw: 0.34,
    pitch: 0.14,
  };
}
