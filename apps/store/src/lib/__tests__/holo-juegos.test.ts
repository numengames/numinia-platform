import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOLO_FIGURAS, buildFigura } from '../../scripts/holo-comunidad';
import { buildD20, buildGuia, buildMando, FIGURAS_JUEGOS } from '../../scripts/holo-juegos';
import { buildPlanet } from '../../scripts/holo-mundos';
import { fitScale, partPoints, project, type Figure, type P3 } from '../../scripts/holo-render';
import { HOLO_SECCIONES, isHoloSeccion } from '../../scripts/holo-secciones';

const GAMES = ['videogame', 'how', 'codex'] as const;
const BEFORE = [
  'communities',
  'encounters',
  'worlds',
  'house-lab',
  'house-bazaar',
  'house-prices',
  'house-servers',
  'house-census',
  'house-settings',
  'cover',
  'members',
  'agents',
  'settings',
  'software',
  'hardware',
  'keys',
  'plans',
  'pets',
  'vehicles',
  'archive',
  'terms',
  'summary',
  'balance',
];

const all = (f: Figure): P3[] => [
  ...f.parts.flatMap(partPoints),
  ...f.parts.flatMap((p) => (p.spheres ?? []).map((s) => s.c)),
];
const box = (f: Figure, yaw: number) => {
  const q = all(f).map((p) =>
    project(p, { yaw, pitch: 0.1, scale: fitScale(f, 100, 100), cx: 50, cy: 50 }),
  );
  const xs = q.map((p) => p.x);
  const ys = q.map((p) => p.y);
  return {
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
  };
};
const sig = (f: Figure) => {
  const pts = all(f);
  const span = (k: 'x' | 'y' | 'z') =>
    Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  return [
    f.parts.length,
    pts.length,
    span('x').toFixed(3),
    span('y').toFixed(3),
    span('z').toFixed(3),
  ].join('|');
};

describe('game holograms: registry', () => {
  it('adds the three ids after the previous ones, leaving those untouched and in order', () => {
    expect([...HOLO_SECCIONES]).toEqual([...BEFORE, ...GAMES]);
    expect(new Set(HOLO_SECCIONES).size).toBe(HOLO_SECCIONES.length);
    for (const id of GAMES) expect(isHoloSeccion(id)).toBe(true);
  });
  it("reuses the place menu's real ids and invents no page", () => {
    const menu = readFileSync(new URL('../place-menu.ts', import.meta.url), 'utf8');
    expect(menu).toMatch(/item\('videogame'/);
    expect(menu).toMatch(/item\('codex'/);
    expect(menu).toMatch(/\n\s+how: 'Cómo funciona'/);
  });
  it('maps each id to its own figure and the record keeps one per id', () => {
    expect(Object.keys(HOLO_FIGURAS).sort()).toEqual([...HOLO_SECCIONES].sort());
    expect(FIGURAS_JUEGOS.videogame).toBe(buildMando);
    expect(FIGURAS_JUEGOS.how).toBe(buildGuia);
    expect(FIGURAS_JUEGOS.codex).toBe(buildD20);
  });
});

describe('game holograms: geometry', () => {
  const figs = GAMES.map((id) => [id, buildFigura(id)] as const);

  it.each(figs)('%s: finite, with depth, a sane budget and several parts or strokes', (_id, f) => {
    for (const p of all(f)) expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true);
    const pts = all(f);
    const span = (k: 'x' | 'y' | 'z') =>
      Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
    expect(span('z') / Math.max(span('x'), span('y'))).toBeGreaterThan(0.1);
    const n = f.parts.reduce((s, p) => s + p.points.length + (p.glow?.length ?? 0), 0);
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(1400);
    expect(f.parts.reduce((s, p) => s + (p.strokes?.length ?? 0), 0)).toBeLessThan(260);
    expect(f.parts.some((p) => (p.glow?.length ?? 0) > 0)).toBe(true);
  });

  it('the three differ from each other and from every earlier figure', () => {
    const sigs = new Map<string, string>();
    for (const id of BEFORE) sigs.set(sig(buildFigura(id as (typeof HOLO_SECCIONES)[number])), id);
    for (const id of GAMES) {
      const s = sig(buildFigura(id));
      expect(sigs.has(s), `${id} repeats ${sigs.get(s)}`).toBe(false);
      sigs.set(s, id);
    }
  }, 20_000); // builds every figure: over 5 s with coverage on a busy machine

  it('shows as large as the planet and is not clipped in the head, at rest and at any turn', () => {
    const ref = box(buildPlanet(), 0.2);
    for (const [id, f] of figs) {
      const v = box(f, 0.2);
      expect(Math.max(v.w, v.h) / Math.max(ref.w, ref.h), id).toBeGreaterThan(0.75);
      expect(Math.max(v.w, v.h) / Math.max(ref.w, ref.h), id).toBeLessThan(1.1);
      expect(Math.min(v.w, v.h) / Math.max(v.w, v.h), id).toBeGreaterThan(0.6);
      expect((v.w * v.h) / (ref.w * ref.h), id).toBeGreaterThan(0.6);
      for (let k = 0; k < 8; k += 1) {
        const t = box(f, (k / 8) * Math.PI * 2);
        expect(t.x0, `${id} yaw ${k}`).toBeGreaterThanOrEqual(0);
        expect(t.y0, `${id} yaw ${k}`).toBeGreaterThanOrEqual(0);
        expect(t.x1, `${id} yaw ${k}`).toBeLessThanOrEqual(100);
        expect(t.y1, `${id} yaw ${k}`).toBeLessThanOrEqual(100);
      }
    }
  }, 120_000); // nine turns of every figure: over 30 s with coverage on a busy runner

  it('the die is a real icosahedron: 12 vertices, 30 edges and 20 lit faces', () => {
    const die = buildD20().parts[0];
    expect(die?.strokes).toHaveLength(30);
    // 12 vertex dots + 20 face centres in the highlight colour.
    expect(die?.glow).toHaveLength(32);
  });

  it('the guide carries a question mark: a lit hook over two leaves', () => {
    const g = buildGuia();
    const lit = g.parts.filter((p) => (p.glow?.length ?? 0) > 0);
    expect(lit).toHaveLength(1);
    const top = Math.min(...(lit[0]?.glow ?? []).map((p) => p.y));
    const book = g.parts.slice(0, 2).flatMap((p) => p.points);
    expect(top).toBeLessThan(Math.min(...book.map((p) => p.y)));
  });

  it('the controller has body, bumpers, pad, sticks and four lit buttons', () => {
    const m = buildMando();
    expect(m.parts).toHaveLength(6);
    expect(m.parts[4]?.glow?.length ?? 0).toBeGreaterThan(20);
  });
});
