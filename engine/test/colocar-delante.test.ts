// C9: one `colocarDelante` for the four birth spots (menu, conversation, object card, conditions). No behaviour change: each wrapper must give
// what its own copy of the rule gave before (the old code is kept below as the reference), for many gazes and eye heights.
import { test } from "node:test";
import assert from "node:assert/strict";
import { colocarDelante } from "../packages/render/src/panel-movible.ts";
import { colocarPanel, PANEL } from "../packages/render/src/condiciones-vr-geom.ts";
import { colocarMenu, MENU } from "../packages/render/src/menu-vr.ts";
import { puntoFicha, FICHA_DIST_M, FICHA_BAJO_M, FICHA_DESVIO_RAD } from "../packages/render/src/vr-ficha.ts";
import { DIALOGO_NACE } from "../packages/render/src/dialogo-vr-geom.ts";
import { codigo } from "./util/fuente.ts";

type V3 = { x: number; y: number; z: number };
// ── the old copies of the rule, as they were before C9 ──
const viejoPanel = (ojo: V3, mira: V3): V3 => {
  let dx = mira.x, dz = mira.z; const n = Math.hypot(dx, dz);
  if (n < 1e-4) { dx = 0; dz = -1; } else { dx /= n; dz /= n; }
  return { x: ojo.x + dx * PANEL.distM, y: ojo.y - PANEL.bajoM, z: ojo.z + dz * PANEL.distM };
};
const viejoMenu = (ojo: V3, mira: { x: number; z: number }): V3 | null => {
  const l = Math.hypot(mira.x, mira.z);
  if (l < 1e-6) return null;
  const b = (MENU.bajoGrados * Math.PI) / 180, h = MENU.distM * Math.cos(b);
  return { x: ojo.x + (mira.x / l) * h, y: ojo.y - MENU.distM * Math.sin(b), z: ojo.z + (mira.z / l) * h };
};
const viejaFicha = (ojo: V3, mira: V3): V3 => {
  let dx = mira.x, dz = mira.z; const l = Math.hypot(dx, dz);
  if (l < 1e-6) { dx = 0; dz = -1; } else { dx /= l; dz /= l; }
  const c = Math.cos(FICHA_DESVIO_RAD), s = Math.sin(FICHA_DESVIO_RAD);
  const x = dx * c + dz * s, z = -dx * s + dz * c;
  return { x: ojo.x + x * FICHA_DIST_M, y: ojo.y - FICHA_BAJO_M, z: ojo.z + z * FICHA_DIST_M };
};
// the conversation panel's `delante` of vr.ts (three.js vectors, here plain numbers): flatten, normalise, step `dist`, drop `abajo`
const viejoDialogo = (ojo: V3, dir: V3): V3 => {
  let dx = dir.x, dz = dir.z; const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) { dx = 0; dz = -1; } else { const l = Math.sqrt(l2); dx /= l; dz /= l; }
  return { x: ojo.x + dx * DIALOGO_NACE.dist, y: ojo.y - DIALOGO_NACE.abajo, z: ojo.z + dz * DIALOGO_NACE.dist };
};

const cerca = (a: V3, b: V3, m: string): void => { for (const k of ["x", "y", "z"] as const) assert.ok(Math.abs(a[k] - b[k]) < 1e-12, `${m}: ${k} ${a[k]} vs ${b[k]}`); };
const miradas: V3[] = [];
for (let g = 0; g < 360; g += 15) for (const y of [-0.9, -0.3, 0, 0.5]) { const r = (g * Math.PI) / 180; miradas.push({ x: Math.sin(r), y, z: -Math.cos(r) }); }
miradas.push({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 3.2, y: 0.1, z: -0.4 }, { x: -0.002, y: 0, z: 0.0003 });
const ojos: V3[] = [{ x: 0, y: 1.6, z: 0 }, { x: 3, y: 1.1, z: -2 }, { x: -7.25, y: 0.9, z: 12.5 }];

test("condiciones, menu, ficha: the wrappers give what each old copy gave (many gazes, three eye positions)", () => {
  for (const ojo of ojos) for (const mira of miradas) {
    cerca(colocarPanel(ojo, mira), viejoPanel(ojo, mira), `condiciones ${JSON.stringify(mira)}`);
    cerca(puntoFicha(ojo, mira), viejaFicha(ojo, mira), `ficha ${JSON.stringify(mira)}`);
    const m = colocarMenu(ojo, mira), v = viejoMenu(ojo, mira);
    if (v === null) assert.equal(m, null, `menu null ${JSON.stringify(mira)}`); else cerca(m!, v, `menu ${JSON.stringify(mira)}`);
  }
});

test("the conversation panel: the shared rule gives the old `delante` point (distance and drop of DIALOGO_NACE)", () => {
  for (const ojo of ojos) for (const mira of miradas) {
    cerca(colocarDelante(ojo, mira, { dist: DIALOGO_NACE.dist, bajo: DIALOGO_NACE.abajo }), viejoDialogo(ojo, mira), `dialogo ${JSON.stringify(mira)}`);
  }
});

test("colocarDelante: ahead along the flat gaze, below the eyes, turned to the left; a vertical gaze is straight ahead", () => {
  const ojo = { x: 1, y: 1.6, z: 2 };
  assert.deepEqual(colocarDelante(ojo, { x: 0, z: -1 }, { dist: 1.2, bajo: 0.1 }), { x: 1, y: 1.5, z: 0.8 }, "straight ahead = −z");
  const der = colocarDelante(ojo, { x: 1, z: 0 }, { dist: 2, bajo: 0 });
  assert.deepEqual([der.x, der.y, der.z], [3, 1.6, 2], "looking along +x");
  const izq = colocarDelante(ojo, { x: 0, z: -1 }, { dist: 1, bajo: 0, giro: Math.PI / 2 });
  assert.ok(Math.abs(izq.x - 0) < 1e-12 && Math.abs(izq.z - 2) < 1e-12, `a quarter turn to the left of −z is −x: ${JSON.stringify(izq)}`);
  assert.deepEqual(colocarDelante(ojo, { x: 0, z: 0 }, { dist: 1, bajo: 0 }), { x: 1, y: 1.6, z: 1 }, "no horizontal gaze: straight ahead");
  assert.equal(Object.is(colocarDelante({ x: 0, y: 0, z: 0 }, { x: 0, z: -1 }, { dist: 1, bajo: 0 }).x, 0), true, "no -0 sneaks in when there is no turn");
});

test("the four birth spots are built on the shared rule (no private copy of it is left)", async () => {
  const { readFileSync } = await import("node:fs");
  const f = (n: string): string => readFileSync(new URL(`../packages/render/src/${n}`, import.meta.url), "utf8");
  for (const n of ["menu-vr.ts", "vr-ficha.ts", "condiciones-vr-geom.ts", "vr.ts"]) assert.match(f(n), /colocarDelante\(/, `${n} uses colocarDelante`);
  assert.doesNotMatch(codigo("packages/render/src/vr-ficha.ts"), /Math\.hypot\(dx, dz\)/); assert.doesNotMatch(codigo("packages/render/src/condiciones-vr-geom.ts"), /dx \/= n/);
});
