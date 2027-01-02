// The local body arrives facing the way the camera looks: the camera hands one heading to the avatars, and render connects the two.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { createCamara } from "../packages/render/src/camara.ts";
import { catalogoDe } from "./util/recorrido-46.ts";

const g = globalThis as unknown as Record<string, unknown>;
if (typeof g.addEventListener !== "function") g.addEventListener = () => {};

test("render hands the camera's arrival heading to the avatars", () => {
  const source = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
  const options = source.slice(source.indexOf("const avs = createAvatares({"), source.indexOf("const vigilanteClaves"));
  assert.match(options, /takeArrivalHeading:\s*cam\.takeArrivalHeading\b/);
});

test("the local body faces the camera's view on arrival, with and without a world heading", async () => {
  const dom = { addEventListener() {}, removeEventListener() {}, style: {}, ownerDocument: { addEventListener() {}, removeEventListener() {} } };
  const cam = createCamara(new THREE.PerspectiveCamera(), dom as unknown as HTMLElement);
  const world = new THREE.Group(), body = new THREE.Object3D();
  body.position.y = 0.85;
  world.add(body);
  const av = createAvatares({ world, mobile: false, xr: () => false, catalogo: catalogoDe("nomad"), takeArrivalHeading: cam.takeArrivalHeading });
  let time = 100_000;
  const frame = () => { av.sync(body, new Map(), false, (time += 1000 / 60)); return av.stats().lista[0]; };
  for (let i = 0; i < 2000 && !frame()?.dibujado; i++) await new Promise((r) => setTimeout(r, 1));
  assert.ok(frame()?.dibujado, "the local avatar loaded");
  // 1 = the front of the model (+Z turned by its yaw) points where the camera looks
  const facing = () => -Math.cos(av.raiz("yo")!.rotation.y - cam.yaw());
  assert.ok(facing() > 0.999, `default arrival: ${facing()}`);
  for (const giro of [90, 0, -90, 180]) {
    cam.mundo({ llegadaGira: true, llegadaGiro: giro });
    cam.llegar();
    frame();
    assert.ok(facing() > 0.999, `arrival heading ${giro}: ${facing()}`);
  }
});
