// MIS-204 criterion 2, end to end over the engine's own pure pieces (synthetic data only, no DOM, no headset):
// two blocks snap face to face (packages/render/src/encaje.ts), a rubber band selects three blocks
// (apps/plaza/seleccion-caja.ts) and the three move, turn and scale as ONE (packages/render/src/grupo.ts).
// Each piece has its own test; this one chains them so a break in the hand-over between them shows up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mejorEncaje, guiaEncaje } from "../packages/render/src/encaje.ts";
import type { Caja3 } from "../packages/render/src/encaje.ts";
import { transformarGrupo, centroGrupo } from "../packages/render/src/grupo.ts";
import type { Donde } from "../packages/render/src/gizmo.ts";
import { rectDesde, idsEnRect, seleccionTrasBanda } from "../apps/plaza/seleccion-caja.ts";

const bloque = (x: number, y: number, z: number, ry = 0, s = 1): Donde => ({ x, y, z, rx: 0, ry, rz: 0, sx: s, sy: s, sz: s });
/** The box of a unit cube standing at `d` (axis-aligned: only used before any turn). */
const caja = (d: Donde): Caja3 => ({ min: [d.x - d.sx / 2, d.y - d.sy / 2, d.z - d.sz / 2], max: [d.x + d.sx / 2, d.y + d.sy / 2, d.z + d.sz / 2] });
const cerca = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;
const dist = (a: Donde, b: Donde) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("MIS-204 e2e: two blocks snap, then three selected blocks move, turn and scale as one", () => {
  // 1) Two blocks 10 cm apart on X: the guide announces the jump, the snap closes the gap exactly.
  const a = bloque(0, 0.5, 0), b = bloque(1.1, 0.5, 0);
  const guia = guiaEncaje(caja(b), [caja(a)], 0);
  assert.ok(guia && guia.encaja && cerca(guia.falta, 0.1), `guide says it snaps, 0.1 m left (${JSON.stringify(guia)})`);
  const dx = mejorEncaje(caja(b), [caja(a)], 0);
  assert.ok(dx !== null && cerca(dx, -0.1));
  const bEnc = { ...b, x: Number((b.x + dx!).toFixed(2)) };
  assert.equal(caja(bEnc).min[0], caja(a).max[0], "faces touch exactly");
  // a block too far away does not snap (no jump from across the room)
  assert.equal(mejorEncaje(caja(bloque(4, 0.5, 0)), [caja(a)], 0), null);

  // 2) A third block next to the second, snapped the same way.
  const c0 = bloque(2.15, 0.5, 0);
  const cEnc = { ...c0, x: Number((c0.x + mejorEncaje(caja(c0), [caja(bEnc)], 0)!).toFixed(2)) };
  assert.equal(cEnc.x, 2);

  // 3) A rubber band over their projected centres picks the three (not the far one); the last is the primary.
  const centros: [string, { x: number; y: number } | null][] = [["a", { x: 100, y: 100 }], ["b", { x: 140, y: 100 }], ["c", { x: 180, y: 100 }], ["lejos", { x: 600, y: 100 }]];
  const seleccion = seleccionTrasBanda([], idsEnRect(centros, rectDesde({ x: 80, y: 60 }, { x: 220, y: 140 })), false);
  assert.deepEqual(seleccion, ["a", "b", "c"]);
  const ini = new Map<string, Donde>([["a", a], ["b", bEnc], ["c", cEnc]]);
  const primario = seleccion[seleccion.length - 1];
  assert.equal(primario, "c");
  assert.deepEqual(centroGrupo(ini), { x: 1, y: 0.5, z: 0 });

  // 4) Move: the gizmo carries the primary +5 on X, +2 on Z; the rest follow, every offset kept.
  const movido = transformarGrupo(ini, primario, { ...cEnc, x: cEnc.x + 5, z: cEnc.z + 2 }, "mover");
  assert.equal(movido.size, 3);
  for (const id of ["a", "b", "c"]) assert.ok(cerca(movido.get(id)!.x, ini.get(id)!.x + 5) && cerca(movido.get(id)!.z, 2), `${id} moved with the group`);
  assert.ok(cerca(dist(movido.get("a")!, movido.get("b")!), 1) && cerca(dist(movido.get("b")!, movido.get("c")!), 1), "neighbours stay one block apart");

  // 5) Turn 90° (the gizmo turns the primary): rigid, all three end turned 90°, neighbours still adjacent.
  const girado = transformarGrupo(movido, primario, { ...movido.get("c")!, ry: 90 }, "girar");
  assert.equal(girado.size, 3);
  for (const id of ["a", "b", "c"]) assert.ok(cerca(girado.get(id)!.ry, 90, 0.11), `${id} turned 90° (${girado.get(id)!.ry})`);
  assert.ok(cerca(dist(girado.get("a")!, girado.get("b")!), 1) && cerca(dist(girado.get("b")!, girado.get("c")!), 1) && cerca(dist(girado.get("a")!, girado.get("c")!), 2), "rigid: the distances are kept");
  const c1 = centroGrupo(movido), c2 = centroGrupo(girado);
  assert.ok(cerca(c1.x, c2.x) && cerca(c1.z, c2.z), "the group turns about its own centre");
  assert.ok(Math.abs(girado.get("a")!.x - girado.get("c")!.x) < 0.02, "the row that lay along X now lies along Z");

  // 6) Scale ×2 (the gizmo scales the primary): every scale doubles, every distance doubles, the centre stays.
  const escalado = transformarGrupo(girado, primario, { ...girado.get("c")!, sx: 2, sy: 2, sz: 2 }, "escalar");
  for (const id of ["a", "b", "c"]) assert.deepEqual([escalado.get(id)!.sx, escalado.get(id)!.sy, escalado.get(id)!.sz], [2, 2, 2]);
  assert.ok(cerca(dist(escalado.get("a")!, escalado.get("c")!), 4), "distance doubled");
  assert.ok(cerca(dist(escalado.get("a")!, escalado.get("b")!), 2), "neighbours still touch at the new size (1 → 2 apart, blocks 2 wide)");
  const c3 = centroGrupo(escalado);
  assert.ok(cerca(c3.x, c2.x) && cerca(c3.z, c2.z), "scaled about its centre");
});
