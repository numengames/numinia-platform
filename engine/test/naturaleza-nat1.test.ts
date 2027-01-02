// NAT1 (live QA 2026-12-10: «la naturaleza no se adapta al terreno»): trees, bushes, grass and flower tufts stand on the DRAWN ground (the lattice's
// triangles, `alturaDibujadaEn`), the very surface the avatar is drawn on and the baked rocks sit on — not on the smooth `alturaEn`, which a facet of
// 6 m (tier A) to 12 m (tier D) leaves up to ~3 m away. Decisions (zone, slope, bands) still read the smooth function.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearTerreno } from "../packages/render/src/naturaleza/terreno.ts";
import { esparcirArboles, pieEnSuelo, RADIO_PIE } from "../packages/render/src/naturaleza/esparcir.ts";
import { tuftDe, florDe } from "../packages/render/src/naturaleza/hierba.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";

const SEMILLAS = [1234, 42, 7], NIVELES: Nivel[] = ["A", "B", "C", "D"];
const pieza = () => ({ x: 0, y: 0, z: 0, giro: 0, escala: 0, r: 0, g: 0, b: 0 });

test("NAT1: every tree base sits on the drawn ground (never above it, at most a trunk-foot sunk), on every tier and seed", () => {
  for (const semilla of SEMILLAS) for (const nivel of NIVELES) {
    const t = crearTerreno({ semilla, nivel });
    const pts = esparcirArboles(t, { semilla, tamano: 200, plaza: 12, densidad: 1, nivel, paleta: "verano", estanque: t.estanque });
    assert.ok(pts.length > 200, `${semilla}/${nivel}: trees planted (${pts.length})`);
    let peor = 0, sobre = 0;
    for (const p of pts) {
      const r = RADIO_PIE * p.escala;
      const suelos = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dz]) => t.alturaDibujadaEn(p.x + dx, p.z + dz));
      if (p.y > Math.min(...suelos) + 1e-9) sobre++;                 // a side of the foot in the air
      peor = Math.max(peor, t.alturaDibujadaEn(p.x, p.z) - p.y);     // the centre sunk
    }
    assert.equal(sobre, 0, `${semilla}/${nivel}: trees hanging over the ground: ${sobre}`);
    assert.ok(peor < 0.3, `${semilla}/${nivel}: deepest sink under the trunk centre ${peor.toFixed(3)} m`);
    t.dispose();
  }
});

test("NAT1: every grass tuft and flower is planted on the drawn ground (error 0), on every tier and seed", () => {
  for (const semilla of SEMILLAS) for (const nivel of NIVELES) {
    const t = crearTerreno({ semilla, nivel });
    const f = { alturaEn: t.alturaEn, alturaDibujadaEn: t.alturaDibujadaEn, zonaEn: t.zonaEn, franjaEn: t.franjaEn, estacion: "verano" as const };
    const o = pieza();
    let n = 0, peor = 0;
    for (let cx = -12; cx < 12; cx++) for (let cz = -12; cz < 12; cz++) for (let k = 0; k < 4; k++) {
      if (tuftDe(semilla, cx, cz, k, f, 4, o)) { n++; peor = Math.max(peor, Math.abs(o.y - t.alturaDibujadaEn(o.x, o.z))); }
      if (florDe(semilla, cx, cz, k, f, 4, o)) { n++; peor = Math.max(peor, Math.abs(o.y - t.alturaDibujadaEn(o.x, o.z))); }
    }
    assert.ok(n > 500, `${semilla}/${nivel}: tufts and flowers placed (${n})`);
    assert.ok(peor < 1e-9, `${semilla}/${nivel}: worst height error ${peor} m`);
    t.dispose();
  }
});

test("NAT1: the test measures the fault — the smooth height is metres away from the drawn ground (what the instances used to take)", () => {
  const t = crearTerreno({ semilla: 1234, nivel: "A" });
  const pts = esparcirArboles(t, { semilla: 1234, tamano: 200, plaza: 12, densidad: 1, nivel: "A", paleta: "verano", estanque: t.estanque });
  let lejos = 0;
  for (const p of pts) if (Math.abs(t.alturaEn(p.x, p.z) - t.alturaDibujadaEn(p.x, p.z)) > 0.3) lejos++;
  assert.ok(lejos / pts.length > 0.15, `trees whose smooth height is > 0.3 m off the drawn ground: ${lejos}/${pts.length}`);
  t.dispose();
});

test("NAT1: without a drawn surface the tree base is the smooth height to the centimetre (sources that only know alturaEn keep working)", () => {
  const f = { alturaEn: (x: number, z: number) => 0.01 * x + 0.5, zonaEn: () => "prado" as const };
  assert.equal(pieEnSuelo(f, 10, 0, 0.6, 1), 0.6);
  const g = { ...f, alturaDibujadaEn: (x: number) => 0.5 * x };
  assert.equal(pieEnSuelo(g, 4, 0, 99, 1), Math.floor(0.5 * (4 - RADIO_PIE) * 100) / 100, "on a slope the base is the lowest point under the trunk");
});

test("NAT1: the page wires the drawn ground into the grass and the trees (naturaleza.ts)", () => {
  const src = readFileSync(new URL("../packages/render/src/naturaleza/naturaleza.ts", import.meta.url), "utf8");
  assert.match(src, /crearHierba\([^)]*\{[^}]*alturaDibujadaEn: terreno\.alturaDibujadaEn/s);
  assert.match(src, /esparcirArboles\(terreno,/); // the terrain itself is the source: it carries alturaDibujadaEn
});
