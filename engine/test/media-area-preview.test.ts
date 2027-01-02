import { test } from "node:test";
import assert from "node:assert/strict";
import { Box3, Group, LineSegments, Raycaster, Vector3 } from "three/webgpu";
import { soundBounds } from "../apps/plaza/constructor-area.ts";
import { fijarIdioma, idiomaActivo } from "../packages/feature/src/idioma.ts";
import { cargarSonido } from "../packages/render/src/medios.ts";
import { nivelEnArea, type AreaSonora } from "../packages/render/src/area-sonora.ts";

const source = { x: 3, y: 7, z: -2 };
const area: AreaSonora = { forma: "cilindro", altura: 4, borde: 1, inicio: 0.5, escucha: "uniforme" };
const options = { volume: 1, hidden: true, reach: "burbuja", radius: 8 } as const;

test("ear positions below a raised floor do not inherit the AI walking tolerance", () => {
  for (const forma of ["cupula", "cilindro"] as const) {
    const a = { ...area, forma };
    assert.equal(nivelEnArea(a, 6, source, { ...source, y: 6.999 }), 0);
    assert.equal(nivelEnArea(a, 6, source, source), 1);
  }
  assert.equal(nivelEnArea({ ...area, forma: "esfera" }, 6, source, { ...source, y: 6.999 }), 1);
});

test("editor outlines follow the elevated volume and clipped soft edge without catching picks", () => {
  let editing = true;
  const a = { ...area };
  const m = cargarSonido("s.mp3", () => editing, { grafo: () => new Promise(() => {}), area: () => a });
  const g = new Group(); g.position.copy(source); g.rotation.set(1, 0.3, 0.4); g.scale.set(6, 2, 4); g.add(m.obj);
  const frame = () => { m.actualizar(g, source, options); g.updateMatrixWorld(true); };
  frame();
  const bounds = new Box3().setFromObject(m.obj, true);
  assert.ok(Math.abs(bounds.min.y - 7) < 1e-5 && Math.abs(bounds.max.y - 11) < 1e-5);
  const guide = () => m.obj.getObjectByName("sound-area-guide");
  const lines = guide(); assert.ok(lines instanceof LineSegments);
  assert.deepEqual(new Raycaster().intersectObject(lines), []);
  let disposed = false;
  lines.geometry.addEventListener("dispose", () => { disposed = true; });
  frame(); assert.equal(guide(), lines);
  const point = (x: number, y: number) => {
    const line = guide(); assert.ok(line instanceof LineSegments);
    const pos = line.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const p = g.position.clone().fromBufferAttribute(pos, i).applyMatrix4(line.matrixWorld);
      if (p.distanceTo(new Vector3(x, y, -2)) < 1e-5) return;
    }
    assert.fail(`missing outline at ${x}, ${y}`);
  };
  point(9, 11); point(8, 10);
  a.borde = 50; frame(); point(7, 9); assert.ok(disposed);
  a.forma = "cupula"; a.borde = 1; frame(); point(3, 12); point(8, 7);
  a.forma = "esfera"; frame(); point(3, 2);
  m.actualizar(g, source, { ...options, reach: "zona" }); assert.ok(!guide()?.visible);
  editing = false; frame(); assert.ok(!guide()?.visible); assert.equal(m.obj.visible, false);
  m.soltar();
});

test("inspector and headset report absolute ear heights and the effective edge in both languages", () => {
  const before = idiomaActivo();
  const o = { id: "s", sx: 6, y: 7, areaForma: "cilindro", areaAltura: 3, areaBorde: 50 };
  try {
    fijarIdioma("en");
    assert.equal(soundBounds(o), "Ear height: 7 to 10 m. Effective edge: 1.5 m.");
    fijarIdioma("es");
    assert.equal(soundBounds(o), "Altura del oído: de 7 a 10 m. Borde efectivo: 1,5 m.");
    assert.match(soundBounds({ ...o, areaForma: "esfera" }), /1 a 13 m/);
    assert.match(soundBounds({ ...o, areaForma: "cupula" }), /7 a 13 m/);
    assert.equal(soundBounds({ ...o, alcance: "todos" }), "");
  } finally { fijarIdioma(before); }
});

test("legacy sphere skin uses the same capped radius along all axes as playback", () => {
  const m = cargarSonido("s.mp3", () => true, { grafo: () => new Promise(() => {}) });
  const g = new Group(); g.scale.set(70, 2, 1); g.add(m.obj);
  m.actualizar(g, source, options); g.updateMatrixWorld(true);
  const size = new Box3().setFromObject(m.obj, true).getSize(new Vector3());
  assert.ok(size.distanceTo(new Vector3(100, 100, 100)) < 1e-5);
  m.soltar();
});
