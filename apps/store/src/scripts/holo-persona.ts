/**
 * One person as a volume — a head over a rounded bust, facing +z — shared by the
 * Communities hologram (three of them) and Members (two, with a badge).
 * Pure: no DOM. Drawn by the shared renderer (scripts/holo-render.ts).
 */
import { fibonacciSphere, type P3, type Part } from './holo-render';

export interface Person {
  /** Head centre and radius (a sphere projects to an exact circle: its contour). */
  head: P3;
  headR: number;
  /** The bust as rings, top to bottom (each ring a list of points). */
  rings: P3[][];
  /** All surface points (head + bust) for the cloud. */
  points: P3[];
}

const TAU = Math.PI * 2;

/** One person: a head over a rounded bust (shoulders, chest), facing +z. */
export function buildPerson(cx: number, cz: number, s: number, cy = 0): Person {
  // y grows downwards (screen-like). Model height ≈ 1.6 s.
  const headR = 0.19 * s;
  const head = { x: cx, y: cy - 0.55 * s, z: cz };
  const rings: P3[][] = [];
  const RINGS = 9;
  const top = cy - 0.3 * s;
  const bottom = cy + 0.62 * s;
  for (let k = 0; k < RINGS; k += 1) {
    const t = k / (RINGS - 1);
    // Neck → shoulders swell quickly, then the chest narrows a little.
    const swell = Math.sin(Math.min(1, t * 2.4) * (Math.PI / 2));
    const w = (0.09 + 0.29 * Math.sqrt(swell) - 0.04 * t) * s;
    const d = w * (0.5 - 0.12 * t);
    const y = top + (bottom - top) * t;
    const count = 14 + Math.round(swell * 12);
    const ring: P3[] = [];
    for (let j = 0; j < count; j += 1) {
      const a = (j / count) * TAU;
      ring.push({ x: cx + Math.cos(a) * w, y, z: cz + Math.sin(a) * d });
    }
    rings.push(ring);
  }
  const points = [...fibonacciSphere(head, headR, 74), ...rings.flat()];
  return { head, headR, rings, points };
}

/** A person as a part of the shared renderer: cloud, head circle, bust silhouette, shoulder line in the light. */
export function personPart(person: Person): Part {
  return {
    anchor: person.head,
    points: person.points,
    spheres: [{ c: person.head, r: person.headR }],
    busts: [person.rings],
    strokes: [{ pts: person.rings[3] ?? [], closed: true, tone: 'light', alpha: 0.5, width: 0.7 }],
  };
}
