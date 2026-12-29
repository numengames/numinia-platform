/**
 * The Worlds hologram's figure (chrome/HoloComunidad.astro, seccion "worlds"):
 * a planet of meridians — a cloud of points on a sphere, six great circles
 * through its poles (twelve meridians), the equator and two parallels, a short
 * axis through the poles, the globe leaning on its axis and turning slowly. The
 * far side's lines are drawn dim, so the globe reads as a volume. No ring, no
 * base. Drawn by the shared renderer (scripts/holo-render.ts).
 */
import { fibonacciSphere, type Figure, type P3, type Stroke } from './holo-render';

const TAU = Math.PI * 2;

export const RADIUS = 0.78;
export const MERIDIAN_CIRCLES = 6;
/** Parallels' latitudes (radians); 0 is the equator. */
export const PARALLELS = [0, 0.62, -0.62] as const;
/** One turn every 36 s: slow enough to stay calm. */
export const SPIN_MS = 36000;
export const TILT = 0.36;

const circle = (n: number, f: (a: number) => P3): P3[] =>
  Array.from({ length: n }, (_, i) => f((i / n) * TAU));

export function buildPlanet(): Figure {
  const R = RADIUS;
  const strokes: Stroke[] = [];
  for (let m = 0; m < MERIDIAN_CIRCLES; m += 1) {
    const lon = (m / MERIDIAN_CIRCLES) * Math.PI;
    strokes.push({
      pts: circle(64, (a) => ({
        x: Math.cos(lon) * Math.sin(a) * R,
        y: -Math.cos(a) * R,
        z: Math.sin(lon) * Math.sin(a) * R,
      })),
      closed: true,
      fade: true,
      alpha: 0.8,
      width: 0.9,
    });
  }
  for (const lat of PARALLELS) {
    const r = Math.cos(lat) * R;
    const y = -Math.sin(lat) * R;
    strokes.push({
      pts: circle(64, (a) => ({ x: Math.cos(a) * r, y, z: Math.sin(a) * r })),
      closed: true,
      fade: true,
      tone: lat === 0 ? 'light' : 'line',
      alpha: lat === 0 ? 0.8 : 0.7,
      width: lat === 0 ? 1 : 0.85,
    });
  }
  // The axis: two short stubs out of the poles.
  strokes.push(
    {
      pts: [
        { x: 0, y: -R, z: 0 },
        { x: 0, y: -R * 1.17, z: 0 },
      ],
      tone: 'light',
      alpha: 0.7,
      width: 0.8,
    },
    {
      pts: [
        { x: 0, y: R, z: 0 },
        { x: 0, y: R * 1.17, z: 0 },
      ],
      tone: 'light',
      alpha: 0.7,
      width: 0.8,
    },
  );
  const origin = { x: 0, y: 0, z: 0 };
  return {
    parts: [
      {
        anchor: origin,
        points: fibonacciSphere(origin, R, 240),
        glow: [
          { x: 0, y: -R * 1.17, z: 0 },
          { x: 0, y: R * 1.17, z: 0 },
        ],
        spheres: [{ c: origin, r: R }],
        strokes,
      },
    ],
    spinMs: SPIN_MS,
    tilt: TILT,
    stillSpin: 0.35,
    sway: 0.1,
    stillYaw: 0.2,
    pitch: 0.1,
  };
}
