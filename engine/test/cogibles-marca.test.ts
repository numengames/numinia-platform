// COG2 (live QA 2026-12-12, Quest): a thing you let go of, or throw, must be easy to find again. The page raises a short column of light with
// its name over the spot where it comes to rest; only for YOUR thing; and it never fires on a pick-up. The gold cube of the QA Range is no
// longer a pure mirror (metal 1 drew black with no environment map).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearCogibles } from "../features/cogibles/server.ts";
import { crearCliente, MARCA_MS } from "../features/cogibles/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

function mundo() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearCogibles({ cosas: [{ id: "bola", nombre: "Blue ball", x: 0, z: 0 }], manos: 2 })], log: () => {}, identitySign: sign });
  const t = inst.join(0), c = crearCliente(), balizas: { x: number; z: number; texto: string; ms: number }[] = [];
  const s = new ClientSession(t, { identity: keeper(), features: c.parts, view: { label() {}, bounce() {}, place() {}, lleva() {}, beacon: (x: number, z: number, texto: string, ms: number) => { balizas.push({ x, z, texto, ms }); } } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3); inst.sim.tf.cols.x[s.entity] = fx(0.5); inst.sim.tf.cols.z[s.entity] = fx(0.5); pump(4);
  return { c: c.cogibles, pump, balizas, inst, s };
}

test("COG2: taking a thing raises no marker; dropping it marks where it lies, with its name, for MARCA_MS", () => {
  const m = mundo();
  assert.ok(m.c.coger("bola").ok); m.pump(3); m.pump(10);
  assert.deepEqual(m.c.mias(), ["bola"]);
  assert.equal(m.balizas.length, 0, "a pick-up marks nothing");
  assert.ok(m.c.soltar().ok); m.pump(3); m.pump(10);
  assert.deepEqual(m.c.mias(), []);
  assert.equal(m.balizas.length, 1, "one marker for one drop");
  assert.equal(m.balizas[0]!.texto, "Blue ball");
  assert.equal(m.balizas[0]!.ms, MARCA_MS);
  assert.ok(Math.abs(m.balizas[0]!.x - 0.5) < 1 && Math.abs(m.balizas[0]!.z - 0.5) < 1, `over the spot where you stood: ${JSON.stringify(m.balizas[0])}`);
});

test("COG2: a throw marks where it landed, not where it left", () => {
  const m = mundo();
  assert.ok(m.c.coger("bola").ok); m.pump(3); m.pump(10);
  assert.ok(m.c.lanzar(60, { x: 1, y: 0.2, z: 0 }).ok); m.pump(3); m.pump(200);
  assert.deepEqual(m.c.mias(), []);
  assert.equal(m.balizas.length, 1, "one marker, when it landed");
  assert.ok(m.balizas[0]!.x > 1.5, `it flew toward +x: ${JSON.stringify(m.balizas[0])}`);
});

test("COG2: the gold cube of the QA Range is no longer a pure metal (it drew black without an environment map)", () => {
  const f = JSON.parse(readFileSync(new URL("../plantillas/qa-range/entorno/interacciones.json", import.meta.url), "utf8")) as { cosas: { id: string; modelo: string }[] };
  const sha = f.cosas.find((c) => c.id === "cubo-dorado")!.modelo;
  const glb = readFileSync(new URL(`../plantillas/qa-range/datos/activos/${sha}.glb`, import.meta.url));
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")) as { materials: { pbrMetallicRoughness: { metallicFactor: number }; emissiveFactor?: number[] }[] };
  const mat = json.materials[0]!;
  assert.ok(mat.pbrMetallicRoughness.metallicFactor <= 0.5, "metal <= 0.5");
  assert.ok(mat.emissiveFactor && mat.emissiveFactor.some((v) => v > 0), "a faint glow of its own");
});
