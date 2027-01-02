import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearPaginas, crearUniones, empaquetar, MARGEN_PX, PAGINA_LADO } from "../packages/render/src/juntos.ts";

const lienzo = () => ({ width: 0, height: 0, getContext: () => ({ drawImage: () => {} }) as never });
const foto = (w = 256, h = 128) => new THREE.Texture({ width: w, height: h } as never);
const rotulo = (tex = foto()) => new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));

test("pictures are packed inside their pages without overlapping", () => {
  const tam = Array.from({ length: 30 }, (_, i) => ({ w: 100 + (i % 5) * 90, h: 64 + (i % 3) * 100 }));
  const { huecos, paginas } = empaquetar(tam);
  huecos.forEach((a, i) => {
    const p = paginas[a.pagina];
    assert.ok(p.w <= PAGINA_LADO && p.h <= PAGINA_LADO && a.x + tam[i].w + MARGEN_PX <= p.w && a.y + tam[i].h + MARGEN_PX <= p.h);
    huecos.forEach((b, j) => assert.ok(i === j || a.pagina !== b.pagina || a.x + tam[i].w <= b.x || b.x + tam[j].w <= a.x || a.y + tam[i].h <= b.y || b.y + tam[j].h <= a.y));
  });
});

test("a sign is drawn as it is created, changed, moved and removed", () => {
  const padre = new THREE.Group(), uniones = crearUniones(padre), paginas = crearPaginas(uniones, lienzo);
  const signos = [rotulo(), rotulo()];
  for (const s of signos) padre.add(s);
  const cuadro = () => { uniones.empezar(); return paginas.dibujar(signos, () => true); };
  const juntas = () => uniones.raiz.children.filter((m) => m.visible) as THREE.Mesh[];
  const x0 = () => juntas()[0].geometry.attributes.position.getX(0);
  const original = Array.from(signos[0].geometry.attributes.uv.array);

  assert.equal(cuadro().length, 2);
  assert.equal(juntas().length, 1, "one call for both");

  signos.push(rotulo()); padre.add(signos[2]); // created
  assert.equal(cuadro().length, 3);
  assert.equal(juntas()[0].geometry.drawRange.count, 18);

  const nueva = foto(512, 256); // changed: the page is made again with the new picture, never the old one
  signos[0].material.map = nueva;
  assert.equal(cuadro().length, 3);
  assert.notEqual(signos[0].material.map, nueva, "it wears the page that now holds the new picture");
  assert.equal(paginas.medidas().length, 1);
  assert.ok(paginas.medidas()[0].w >= 512 || paginas.medidas()[0].h >= 256);

  const antes = x0();
  signos[0].position.x += 5; // moved
  cuadro();
  assert.equal(x0(), antes + 5);

  const fuera = signos.splice(1, 2); // removed: one sign left draws itself, with its own picture and UVs
  for (const s of fuera) padre.remove(s);
  assert.equal(cuadro().length, 0);
  assert.equal(juntas().length, 0);
  assert.equal(signos[0].material.map, nueva);
  assert.deepEqual(Array.from(signos[0].geometry.attributes.uv.array), original);
});

test("a piece with no index joins the others: its vertices are taken in order", () => {
  const padre = new THREE.Group(), uniones = crearUniones(padre), mat = new THREE.MeshBasicMaterial();
  const con = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat), sin = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).toNonIndexed(), mat);
  padre.add(con, sin);
  uniones.dibujar(mat, [con, sin]);
  const g = (uniones.raiz.children[0] as THREE.Mesh).geometry;
  assert.equal(g.drawRange.count, 12);
  assert.deepEqual(Array.from(g.index!.array).slice(6, 12), [4, 5, 6, 7, 8, 9]);
});
