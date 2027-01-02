import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { leerCamaras, cameraFields } from "../features/objetos/camaras.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";

// A bad camera field declaration would disable all placed objects, including sounds.
test("world camera descriptions above 512 UTF-8 bytes arrive intact in a single event after reset", () => {
  const screen = { en: [123.456, 43.321, -10.543], ancho: 12.345, giro: 125.321 };
  const camera = { nombre: "📷".repeat(20), desde: [0, 1, 0], hacia: [0, 0, 0], pantallas: Array(8).fill(screen) };
  const descriptions = leerCamaras([camera, { ...camera, pantallas: [screen] }], msg => assert.fail(msg));
  const parts = cameraFields(descriptions[0]);
  assert.equal(Buffer.byteLength(parts.datos), 512);
  assert.ok(parts.resto.length > 0);
  const world = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearObjetos([], [], [], "en", [], descriptions)] });
  const link = world.join(0), received: string[] = [];
  new ClientSession(link, { features: [crearCliente().part as ClientPart], view: {
    label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }), camaraMundo: data => received.push(data),
  } });
  for (let i = 0; i < 3; i++) { link.flush(); world.tick(); link.flush(); }
  assert.deepEqual(received, ["", ...descriptions]);
});
