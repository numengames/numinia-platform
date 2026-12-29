import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOLO_FIGURAS, buildFigura } from '../../scripts/holo-comunidad';
import { equalSize, gearOutline, inside } from '../../scripts/holo-forma';
import { buildPlanet } from '../../scripts/holo-mundos';
import { fitScale, partPoints, project, type Figure, type P3 } from '../../scripts/holo-render';
import { HOLO_SECCIONES, holoFor, isHoloSeccion } from '../../scripts/holo-secciones';

const HOUSE = [
  'house-lab',
  'house-bazaar',
  'house-prices',
  'house-servers',
  'house-census',
  'house-settings',
];
const MENU = ['cover', 'members', 'settings', 'archive', 'terms', 'balance'];
/** Rooms with a page of their own and no line in the menu: their pages still draw a figure. */
const ROOMS = ['summary', 'agents', 'software', 'hardware', 'keys', 'plans', 'pets', 'vehicles'];
const CITY = ['communities', 'encounters', 'worlds'];
const GAME = ['videogame', 'how', 'codex'];
const ALIASES: Readonly<Record<string, string>> = { 'house-settings': 'settings' };

const all = (f: Figure): P3[] => [
  ...f.parts.flatMap(partPoints),
  ...f.parts.flatMap((p) => (p.spheres ?? []).map((s) => s.c)),
];
const extent = (f: Figure) => {
  const pts = all(f);
  const span = (k: 'x' | 'y' | 'z') =>
    Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  return {
    x: span('x'),
    y: span('y'),
    z: span('z'),
    n: f.parts.reduce((n, p) => n + p.points.length + (p.glow?.length ?? 0), 0),
  };
};
/** The projected box of a figure at its fitted scale in a square head, at rest: its visible width/height. */
const visible = (f: Figure) => {
  const v = { yaw: 0.2, pitch: 0.1, scale: fitScale(f, 100, 100), cx: 50, cy: 50 };
  const q = all(f).map((p) => project(p, v));
  const w = Math.max(...q.map((p) => p.x)) - Math.min(...q.map((p) => p.x));
  const h = Math.max(...q.map((p) => p.y)) - Math.min(...q.map((p) => p.y));
  return { w, h };
};

describe('holo registry', () => {
  it('lists every section once, and nothing twice', () => {
    expect(new Set(HOLO_SECCIONES).size).toBe(HOLO_SECCIONES.length);
    expect([...HOLO_SECCIONES].sort()).toEqual(
      [...CITY, ...HOUSE, ...MENU, ...ROOMS, ...GAME].sort(),
    );
  });
  it('has one figure per id and the head keeps no list of its own', () => {
    expect(Object.keys(HOLO_FIGURAS).sort()).toEqual([...HOLO_SECCIONES].sort());
    const head = readFileSync(
      new URL('../../components/chrome/SectionHeader.astro', import.meta.url),
      'utf8',
    );
    expect(head).toMatch(/holoFor/);
    expect(holoFor('legal', 'broadcast')).toBe('terms');
    expect(holoFor(undefined, 'robot')).toBe('agents');
    expect(holoFor('nowhere', 'nothing')).toBe('cover');
    expect(head).not.toMatch(/'house-lab'|'communities', 'encounters'/);
    expect(isHoloSeccion('keys')).toBe(true);
    expect(isHoloSeccion('bazaar')).toBe(false);
    expect(isHoloSeccion(undefined)).toBe(false);
  });
});

describe('holo geometry', () => {
  const figures = HOLO_SECCIONES.map((id) => [id, buildFigura(id)] as const);

  it.each(figures)('%s: finite, with real depth and a sane point budget', (_id, f) => {
    for (const p of all(f)) expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true);
    const e = extent(f);
    expect(e.z / Math.max(e.x, e.y)).toBeGreaterThan(0.1);
    expect(e.n).toBeGreaterThan(60);
    expect(e.n).toBeLessThan(1400);
    expect(f.parts.reduce((n, p) => n + (p.strokes?.length ?? 0), 0)).toBeLessThan(260);
  });

  it('every shape is different from every other (except the ids that share a figure on purpose)', () => {
    const sig = (f: Figure) => {
      const e = extent(f);
      return [f.parts.length, e.n, e.x.toFixed(3), e.y.toFixed(3), e.z.toFixed(3)].join('|');
    };
    const seen = new Map<string, string>();
    for (const [id, f] of figures) {
      const s = sig(f);
      const twin = seen.get(s);
      if (twin) expect(ALIASES[id] ?? ALIASES[twin]).toBeDefined();
      else seen.set(s, id);
    }
    expect(seen.size).toBe(HOLO_SECCIONES.length - Object.keys(ALIASES).length);
  });

  it('every figure shows about as large as the planet: its larger side and its box area', () => {
    const ref = visible(buildPlanet());
    for (const [, f] of figures) {
      const v = visible(f);
      expect(Math.max(v.w, v.h) / Math.max(ref.w, ref.h)).toBeGreaterThan(0.75);
      expect(Math.max(v.w, v.h) / Math.max(ref.w, ref.h)).toBeLessThan(1.1);
      // Not a sliver: near-square, and a box area close to the planet's.
      expect(Math.min(v.w, v.h) / Math.max(v.w, v.h)).toBeGreaterThan(0.6);
      expect((v.w * v.h) / (ref.w * ref.h)).toBeGreaterThan(0.6);
    }
  });

  it('equalSize leaves the reference alone and scales spheres with their points', () => {
    const planet = buildPlanet();
    expect(equalSize(planet, planet).parts[0]?.spheres?.[0]?.r).toBeCloseTo(
      planet.parts[0]?.spheres?.[0]?.r ?? 0,
      6,
    );
    const small: Figure = {
      parts: [
        {
          anchor: { x: 0, y: 0, z: 0 },
          points: [
            { x: 0.1, y: 0.1, z: 0 },
            { x: -0.1, y: -0.1, z: 0.1 },
          ],
          spheres: [{ c: { x: 0, y: 0, z: 0 }, r: 0.05 }],
        },
      ],
    };
    const big = equalSize(small, planet);
    expect(big.parts[0]?.spheres?.[0]?.r).toBeGreaterThan(0.05);
    expect(big.parts[0]?.points[0]?.x).toBeGreaterThan(0.1);
  });

  it('shape helpers: a gear has four points per tooth; point-in-polygon', () => {
    expect(gearOutline(1, 0.8, 10)).toHaveLength(40);
    const sq = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    expect(inside(sq, 0.5, 0.5)).toBe(true);
    expect(inside(sq, 1.5, 0.5)).toBe(false);
  });
});
