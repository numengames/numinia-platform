// foto-logica: the camera's pose, the picture's scale and name line, and the guide of a photo's link, run in node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { poseDeCamara, escalaDeCaptura, vacia, rumboDeTeclas, fecha, recortar, crearGuia } from "../apps/plaza/foto-logica.ts";

test("pose, scale, empty frame, held keys, date and name line", () => {
  assert.equal(poseDeCamara(undefined), null);
  const p = poseDeCamara({ fov: 60, aspect: 2, updateWorldMatrix: () => {}, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 4, 5, 6, 1] } });
  assert.deepEqual([p?.x, p?.y, p?.z, p?.fz, p?.fov, p?.aspecto], [4, 5, 6, -1, 60, 2]);
  assert.equal(escalaDeCaptura(1000, 500, 3, 3200), 2);
  assert.equal(escalaDeCaptura(3200, 500, 3, 3200), 1);
  assert.equal(vacia(new Uint8ClampedArray(4)), true);
  assert.equal(vacia(new Uint8ClampedArray([1, 0, 0, 255])), false);
  assert.deepEqual(rumboDeTeclas(["KeyW", "KeyD", "KeyE"]), { d: 1, a: 1, h: 1 });
  assert.equal(fecha(new Date(2026, 0, 5), "es"), "5 ene 2026");
  assert.equal(recortar({ measureText: (t) => ({ width: t.length }) }, "abcdef", 4), "abc…");
});

test("the guide: marks the place, then looks as the photo did once there", () => {
  let yo = { x: 100, y: 0, z: 0 }, paradas = 0;
  const hecho: string[] = [];
  const guia = crearGuia({ x: 0, y: 0, z: 0, yaw: 1, pitch: 0, dist: 0 }, {
    yo: () => yo, decir: () => hecho.push("decir"),
    view: { waypoint: () => (hecho.push("marca"), 0), cam: { mirarHacia: () => hecho.push("mirar") } },
  });
  guia.paso(() => paradas++);
  assert.deepEqual([guia.estado(), paradas, hecho.join()], ["en-camino", 0, "marca,mirar,decir"]);
  yo = { x: 1, y: 0, z: 0 };
  guia.paso(() => paradas++);
  assert.deepEqual([guia.estado(), paradas], ["llegado", 1]);
});
