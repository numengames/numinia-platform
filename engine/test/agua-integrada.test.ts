// Swim zones together with climbing, the drawn body, the camera and the rings on water: every part asks for the water at a point, so all of them agree at a zone's edge.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { fieldBits } from "../packages/schema/src/index.ts";
import { WS_FRAME_MAX } from "../packages/net/src/index.ts";
import { encodeFeatureMessage, decodeFeatureMessage, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { crearReactivo, PASO_ONDA_M } from "../packages/render/src/reactivo.ts";
import { posturaDe, zonasAguaDelEstado, BTN_TREPAR, MODO_NADANDO, STICK_MAX, getBody, setBody } from "../packages/sim/src/index.ts";
import { AGUA_LADO_MAX, AGUA_XZ_MAX, AGUA_ZONAS_BYTES, AGUA_ZONAS_MAX, CAMINOS_MAX, CAMPOS } from "../features/entorno/feature.ts";
import { ESQUEMA, aFichero, validarEntorno } from "../features/entorno/esquema.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearCliente as clienteEntorno } from "../features/entorno/client.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente as clienteTrepar } from "../features/trepar/client.ts";
import { catalogoDe, manosEnBorde, medir, recorrer } from "./util/recorrido-46.ts";
import { keeper } from "./util/base.ts";

const FIRMA = signer("una-clave-de-prueba-larga");
/** The longest numbers a file may say, on both sides of zero, and the exact limits. */
const LARGAS = Array.from({ length: AGUA_ZONAS_MAX }, () => ({ x: -1999.99, z: -1999.99, ancho: 3999.99, largo: 3999.99 }));
const LIMITES = Array.from({ length: AGUA_ZONAS_MAX }, (_, i) => ({ x: i % 2 ? AGUA_XZ_MAX : -AGUA_XZ_MAX, z: i % 4 < 2 ? AGUA_XZ_MAX : -AGUA_XZ_MAX, ancho: i % 3 ? AGUA_LADO_MAX : 1, largo: AGUA_LADO_MAX }));
const imagen = (ext: string): string => `${"a".repeat(64)}.${ext}`;
const fichero = (zonas: unknown) => ({
  schema: ESQUEMA, cielo: { imagen: imagen("webp") }, luz: { hdr: imagen("hdr"), relieve: 1 }, reactivo: true, agua: { nivel: -499.99, zonas },
  // Exactly the minimum legal length, with all four coordinates using eight bytes.
  caminos: Array.from({ length: CAMINOS_MAX }, () => ({ desde: [-1959.75, -1959.75], hasta: [-1959.75, -1959.25] })),
});

test("eight zones at the ends of what a file may say cross the wire whole, inside one frame", () => {
  for (const zonas of [LARGAS, LIMITES]) {
    const r = validarEntorno(fichero(zonas));
    assert.ok(r.ok, JSON.stringify(r));
    const texto = String(r.value.aguaZonas);
    assert.ok(texto.length <= AGUA_ZONAS_BYTES, `${texto.length} B`);
    const bytes = encodeFeatureMessage(1, CAMPOS, r.value), vuelta = decodeFeatureMessage(bytes, CAMPOS)!;
    assert.equal(vuelta.reactivo, true); assert.equal(vuelta.ambienteRelieve, 1);
    assert.equal(String(r.value.caminos).length, 503);
    if (zonas === LARGAS) assert.equal(bytes.length, 975);
    assert.ok(bytes.length <= WS_FRAME_MAX, `${bytes.length} B`);
    assert.equal(vuelta.imagen, imagen("webp")); assert.equal(vuelta.hdr, imagen("hdr"));
    assert.equal(vuelta.aguaZonas, texto); assert.equal(vuelta.caminos, r.value.caminos);
    assert.deepEqual((aFichero(vuelta).agua as { zonas: unknown }).zonas, zonas);
    // no corner wraps round: the simulation gets every rectangle where the file put it
    assert.deepEqual([...zonasAguaDelEstado([["entorno:zona", vuelta]])!], zonas.flatMap((z) => [fx(z.x) - (fx(z.ancho) >> 1), fx(z.z) - (fx(z.largo) >> 1), fx(z.x) + (fx(z.ancho) >> 1), fx(z.z) + (fx(z.largo) >> 1)]));
  }
  assert.equal(String((validarEntorno(fichero(LARGAS)) as { value: Record<string, unknown> }).value.aguaZonas).length, 271);
  // whatever the rest of the environment says: every field at its widest
  const peor = Math.ceil((8 + 16 + Object.values(CAMPOS).reduce((n, f) => n + fieldBits(f), 0)) / 8);
  const completo = validarEntorno(fichero(LARGAS)); assert.ok(completo.ok);
  const lleno = { ...completo.value };
  for (const [k, f] of Object.entries(CAMPOS)) if (f.kind === "text") lleno[k] = "x".repeat(f.maxBytes);
  const mensaje = encodeFeatureMessage(1, CAMPOS, lleno);
  assert.equal(mensaje.length, peor);
  assert.equal(peor, 992, "limits.json agua_zonas_max, docs/FICHA-TECNICA.md and docs/SABER.md quote it"); assert.ok(peor <= WS_FRAME_MAX);
});

test("a builder changes the fullest environment live: the server takes the message and the zones stay", () => {
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearEntorno(fichero(LARGAS))], log: () => {}, identitySign: FIRMA, puede: (_w, a) => a === "construir" });
  const cli = clienteEntorno(), red = inst.join(0) as never as { flush?(): void }, s = new ClientSession(red as never, { identity: keeper(), features: [cli.part] });
  const pulso = (): void => { for (let i = 0; i < 20; i++) { s.tick(0, 0, 0); red.flush?.(); inst.tick(); red.flush?.(); } };
  pulso();
  const zona = () => s.features.stateOf("entorno").get("zona")!, antes = zona().aguaZonas;
  assert.equal(String(antes).length, 271);
  assert.equal(cli.ambiente.ajustar({ nieblaLejos: 123, reactivo: false, ambienteRelieve: 0.5 }).ok, true); pulso();
  assert.equal(zona().reactivo, true); assert.equal(zona().ambienteRelieve, 0.5);
  assert.equal(zona().nieblaLejos, 123); assert.equal(zona().aguaZonas, antes); assert.equal(inst.sim.aguaZonas!.length, 4 * AGUA_ZONAS_MAX);
});

test("climbing beside a zone: up the wall out of the water and down into it, predicted without corrections", () => {
  const F = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const, bool = { kind: "bool", default: false } as const;
  const cosas = defineFeature({ id: "cosas", version: 1, describe: "Solid things (test).", state: { describe: "Boxes.", fields: { solido: bool, trepable: bool, bx0: F, by0: F, bz0: F, bx1: F, by1: F, bz1: F } } });
  let api!: ServerApi;
  const inst = new Instance({ seed: 3, capacity: 4, k: 50, snapshotEvery: 2, log: () => {}, identitySign: FIRMA,
    features: [serverPart(cosas, (a) => { api = a; }), crearEntorno({ schema: ESQUEMA, agua: { nivel: 2, zonas: [{ x: 3, z: 0, ancho: 6, largo: 6 }] } }), crearTrepar({ activa: true })] });
  api.state.set("muro", { solido: true, trepable: true, bx0: 6, by0: 0, bz0: -3, bx1: 10, by1: 4, bz1: 3 }); // the zone ends at the wall; dry ground 4 m under its other side
  const red = inst.join(0), s = new ClientSession(red, { features: [{ feature: cosas } as never, clienteTrepar().parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const e = () => s.entity, X = () => fxToFloat(inst.sim.tf.cols.x[e()]), Y = () => fxToFloat(inst.sim.tf.cols.y[e()]);
  const tic = (mx = 0, b = 0): void => { s.tick(mx, 0, b); red.flush(); inst.tick(); red.flush(); };
  for (let i = 0; i < 4; i++) tic();
  setBody(inst.sim, e(), { ...getBody(inst.sim, e()), x: fx(2), y: 0, z: 0, vy: 0 });
  for (let i = 0; i < 60; i++) tic();
  assert.equal(posturaDe(inst.sim, e()), MODO_NADANDO);
  const antes = s.stats.corrections, hasta = (que: string, fin: () => boolean, mx: number, b = 0): void => { let n = 0; while (!fin() && n++ < 400) tic(mx, b); assert.ok(fin(), `${que}: x ${X()} y ${Y()} mode ${posturaDe(inst.sim, e())}`); };
  hasta("swims to the wall", () => X() > 5.6, STICK_MAX);
  tic(STICK_MAX, 1); // the leap out of the water; then it holds the wall
  hasta("up the wall", () => Y() === 4 && X() > 6.4, STICK_MAX, BTN_TREPAR);
  assert.equal(posturaDe(inst.sim, e()), 0);
  hasta("over the edge and down into the water", () => posturaDe(inst.sim, e()) === MODO_NADANDO, -STICK_MAX, BTN_TREPAR);
  hasta("back up", () => X() > 5.6, STICK_MAX); tic(STICK_MAX, 1);
  hasta("up again", () => Y() === 4 && X() > 9.5, STICK_MAX, BTN_TREPAR);
  hasta("off the far side", () => Y() === 0, STICK_MAX);
  for (let i = 0; i < 20; i++) tic();
  assert.equal(posturaDe(inst.sim, e()), 0, "dry there, 2 m under the level");
  assert.equal(s.stats.corrections, antes, "the page saw it all as the server did");
  assert.equal(s.agua(), 2); assert.equal(s.agua(3, 0), 2); assert.equal(s.agua(6, 3), 2); assert.equal(s.agua(6.01, 0), null); assert.equal(s.agua(X(), 0), null);

  // the rings ask at the feet: none on the dry ground under the level
  const yo = { x: 0.5, y: 1, z: 0 }, r = crearReactivo({ padre: new THREE.Group(), nivel: () => "A", quieto: () => false, yo: () => yo, sim: (x, z) => s.agua(x, z) ?? undefined, naturaleza: { estanque: null }, elementos: { aguaEn: () => undefined }, caminos: { sobre: () => null } });
  for (let i = 0; i < 4; i++) { yo.x += PASO_ONDA_M; r.actualizar(1 / 60); }
  assert.ok(r.estado().vivas > 0, "rings in the zone");
  yo.x = 12; yo.y = 0; for (let i = 0; i < 90; i++) r.actualizar(1 / 60);
  for (let i = 0; i < 6; i++) { yo.x += PASO_ONDA_M; r.actualizar(1 / 60); }
  assert.equal(r.estado().vivas, 0, "none outside");
});

test("the whole course (run, jump, crawl, climb, over the wall, swim) is the same with its water in a zone", async () => {
  const libre = await recorrer(), zona = await recorrer("nomad", { zonas: "26,0,20,20" }); // from the end of the deck on
  assert.ok(zona.some((q) => q.fase === "swim" && q.postura > 0.9), "it swims");
  assert.deepEqual(medir(zona).map((m) => m.fase), medir(libre).map((m) => m.fase));
  medir(zona).forEach((m, i) => { const l = medir(libre)[i]; assert.ok(m.salto_cm <= l.salto_cm + 1 && m.camara_cm <= l.camara_cm + 0.5 && m.camaraTiron_cm <= l.camaraTiron_cm + 0.5, `${JSON.stringify(m)} vs ${JSON.stringify(l)}`); });
  assert.ok(Math.abs(manosEnBorde(zona) - manosEnBorde(libre)) < 1);
});

test("a body that swims out of its zone is let down from the surface it left, not cut to another height", async () => {
  const world = new THREE.Group(), ancla = new THREE.Object3D(), v = new THREE.Vector3(); world.add(ancla);
  let modo = 5, x = 0, ahora = 1e5;
  const avs = createAvatares({ world, mobile: false, xr: () => false, catalogo: catalogoDe("nomad"), yo: () => 0, mando: () => true, suelo: () => 0, modo: () => modo, agua: (px) => (px <= 2 ? 1.2 : undefined) });
  const cuadro = (): number => { ancla.position.set(x, 0.85, 0); ahora += 1000 / 60; avs.sync(ancla, new Map(), false, ahora); const h = avs.raiz("yo") && avs.hueso("yo", "hips"); if (!h) return NaN; avs.raiz("yo")!.updateWorldMatrix(true, true); return h.getWorldPosition(v).y; };
  avs.precargar(["quieto", "andar", "brioso"]);
  for (let f = 0; f < 5000 && !(avs.raiz("yo") && avs.stats().animaciones.length >= 3); f++) { cuadro(); await new Promise((r) => setTimeout(r, 1)); }
  for (let f = 0; f < 90; f++) cuadro();
  let antes = NaN, peor = 0;
  for (let f = 0; f < 240; f++) { x += 1.2 / 60; if (x > 2) modo = 0; const y = cuadro(); if (f) peor = Math.max(peor, Math.abs(y - antes)); antes = y; }
  assert.ok(peor < 0.03, `the hips moved ${(peor * 100).toFixed(1)} cm in one frame`);
});
