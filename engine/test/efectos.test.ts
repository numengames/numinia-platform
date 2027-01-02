// EFX2: the hit mark and the view shake as reusable effects. Pure rules (render/efectos-politica.ts), the drawing (render/efectos.ts,
// with a real three.js camera and scene in Node), the feature API (`view.efectos`) and the fight's use of it (features/lucha).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { SACUDIDAS, SACUDIDA_TOPE, TAMANOS_SACUDIDA, FUERZAS_GOLPE, MARCAS, MARCAS_MAX, chispa, envolvente, escalaPorFov, marca, puedeSacudir, sacudida } from "../packages/render/src/efectos-politica.ts";
import type { Sacudida, TamanoSacudida } from "../packages/render/src/efectos-politica.ts";
import { crearEfectos } from "../packages/render/src/efectos.ts";
import type { EfectosVista, FuerzaGolpe, TamanoSacudida as TamanoDeLaApi, ViewHooks } from "../packages/feature/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearLucha } from "../features/lucha/server.ts";
import { crearCliente } from "../features/lucha/client.ts";
import { PAUSA_FOTOGRAMAS, PAUSA_FUERTE_FOTOGRAMAS, PAUSA_MAX, crearPeso } from "../features/lucha/peso.ts";
import { ALTURA_MARCA, fuerzaDeGolpe, puntoDeGolpe } from "../features/lucha/marca.ts";

/** Sample a shake every 5 ms; returns each sample. */
const muestras = (tam: TamanoSacudida, semilla = 0): { t: number; s: Sacudida }[] => {
  const out: { t: number; s: Sacudida }[] = [], dur = SACUDIDAS[tam].dur;
  for (let t = 0; t <= dur + 0.05; t += 0.005) out.push({ t, s: { ...sacudida(tam, t, semilla) } });
  return out;
};
const pico = (m: { s: Sacudida }[], eje: keyof Sacudida): number => Math.max(...m.map((x) => Math.abs(x.s[eje])));

test("shake: four sizes with the duration of the card (0.18 / 0.3 / 0.46 / 2.2 s)", () => {
  assert.deepEqual(TAMANOS_SACUDIDA, ["pequena", "mediana", "grande", "continua"]);
  assert.deepEqual(TAMANOS_SACUDIDA.map((t) => SACUDIDAS[t].dur), [0.18, 0.3, 0.46, 2.2]);
});

test("shake: each size is its own PATTERN — small vertical only, medium adds sideways, large adds a little roll, continuous almost only vertical", () => {
  const p = muestras("pequena"), m = muestras("mediana"), g = muestras("grande"), c = muestras("continua");
  assert.ok(pico(p, "dy") > 0.005); assert.equal(pico(p, "dx"), 0, "small: no sideways"); assert.equal(pico(p, "roll"), 0, "small: no roll");
  assert.ok(pico(m, "dy") > 0.01 && pico(m, "dx") > 0.005); assert.equal(pico(m, "roll"), 0, "medium: sideways, no roll");
  assert.ok(pico(g, "dy") > 0.02 && pico(g, "dx") > 0.01 && pico(g, "roll") > 0.002, "large: all three");
  assert.ok(pico(c, "dy") > 0.01 && pico(c, "dx") < pico(c, "dy") / 3 && pico(c, "roll") === 0, "continuous: almost only vertical");
  assert.ok(pico(p, "dy") < pico(m, "dy") && pico(m, "dy") < pico(g, "dy"), "bigger sizes swing more");
});

test("shake: never bigger than the cap on any axis, whatever the seed", () => {
  for (const tam of TAMANOS_SACUDIDA) for (const semilla of [0, 1, 7, 12345, -3]) {
    const m = muestras(tam, semilla);
    assert.ok(pico(m, "dy") <= SACUDIDA_TOPE.dy && pico(m, "dx") <= SACUDIDA_TOPE.dx && pico(m, "roll") <= SACUDIDA_TOPE.roll, `${tam} seed ${semilla}`);
  }
});

test("shake: decays to EXACTLY zero at its duration (and is zero before it starts and long after)", () => {
  for (const tam of TAMANOS_SACUDIDA) {
    const dur = SACUDIDAS[tam].dur;
    for (const t of [dur, dur + 0.001, dur * 2, 99, -0.5, NaN]) assert.deepEqual(sacudida(tam, t, 3), { dx: 0, dy: 0, roll: 0 }, `${tam} at ${t}`);
    assert.equal(envolvente(tam, dur), 0);
    // strong first, then decaying: the last tenth is weaker than the first tenth (for the short ones; the continuous one rises, holds, falls)
    if (tam !== "continua") assert.ok(envolvente(tam, dur * 0.05) > envolvente(tam, dur * 0.5) && envolvente(tam, dur * 0.5) > envolvente(tam, dur * 0.95));
    else { assert.ok(envolvente(tam, 0.01) < 0.2, "rises"); assert.equal(envolvente(tam, 1), 1, "holds"); assert.ok(envolvente(tam, 2.1) < 0.1, "falls"); }
    for (let t = 0; t < dur; t += dur / 50) assert.ok(envolvente(tam, t) >= 0 && envolvente(tam, t) <= 1);
  }
});

test("shake: deterministic (same seed, same shake; another seed, another one) and it never allocates when given an out object", () => {
  assert.deepEqual(muestras("grande", 5), muestras("grande", 5));
  assert.notDeepEqual(muestras("grande", 5), muestras("grande", 6));
  const fuera: Sacudida = { dx: 0, dy: 0, roll: 0 };
  assert.equal(sacudida("mediana", 0.05, 1, fuera), fuera, "writes into the object it is given");
});

test("shake: off inside a headset and with «reduce motion» — a rule, not a setting; the lens scales it", () => {
  assert.equal(puedeSacudir(false, false), true);
  assert.equal(puedeSacudir(true, false), false, "headset");
  assert.equal(puedeSacudir(false, true), false, "reduce motion");
  assert.equal(puedeSacudir(true, true), false);
  assert.equal(escalaPorFov(60), 1);
  assert.ok(escalaPorFov(30) < 1 && escalaPorFov(90) > 1 && escalaPorFov(NaN) === 1);
});

test("hit mark: normal grows in 60 ms and is gone at 220 ms; strong lives to 320 ms and is bigger, with more sparks", () => {
  assert.deepEqual(FUERZAS_GOLPE, ["normal", "fuerte"]);
  assert.equal(MARCAS.normal.crece, 60); assert.equal(MARCAS.normal.dura, 220); assert.equal(MARCAS.fuerte.dura, 320); assert.equal(MARCAS.fuerte.crece, 60);
  assert.ok(MARCAS.fuerte.escala > MARCAS.normal.escala && MARCAS.fuerte.chispas > MARCAS.normal.chispas);
  for (const f of FUERZAS_GOLPE) {
    const m = MARCAS[f];
    assert.equal(marca(f, 0).escala, 0, "starts from nothing");
    assert.ok(marca(f, 30).escala > 0 && marca(f, 30).escala < m.escala, "growing");
    assert.equal(marca(f, 60).escala, m.escala, "full size at 60 ms");
    assert.equal(marca(f, 150).escala, m.escala, "holds");
    assert.equal(marca(f, 60).opacidad, 1); assert.equal(marca(f, 0.6 * m.dura).opacidad, 1, "opaque for the first 60 %");
    assert.ok(marca(f, m.dura - 1).viva && marca(f, m.dura - 1).opacidad < 0.1, "last millisecond: nearly gone");
    assert.deepEqual({ ...marca(f, m.dura) }, { viva: false, escala: 0, opacidad: 0, chispas: 0 }, "gone exactly at its time");
    assert.equal(marca(f, -5).viva, false);
  }
  assert.ok(marca("normal", 219).viva && !marca("normal", 220).viva && marca("fuerte", 319).viva && !marca("fuerte", 320).viva);
  assert.ok(marca("normal", 100).chispas > 0 && marca("normal", 200).chispas > marca("normal", 100).chispas, "sparks fly outwards");
});

test("hit mark: with «reduce motion» it does not grow and throws no sparks — it only fades over the same time", () => {
  for (const f of FUERZAS_GOLPE) {
    const m = MARCAS[f];
    assert.equal(marca(f, 1, true).escala, m.escala, "full size from the first instant");
    assert.equal(marca(f, 100, true).chispas, 0, "no sparks");
    assert.ok(marca(f, 10, true).opacidad > marca(f, m.dura / 2, true).opacidad && marca(f, m.dura / 2, true).opacidad > marca(f, m.dura - 5, true).opacidad, "fades steadily");
    assert.equal(marca(f, m.dura, true).viva, false);
  }
});

test("hit mark: sparks fan out the same way every time and never line up", () => {
  const a = Array.from({ length: 10 }, (_, i) => chispa(i, 10, 2)), b = Array.from({ length: 10 }, (_, i) => chispa(i, 10, 2));
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map((c) => c.angulo.toFixed(3))).size, 10, "ten different directions");
  for (const c of a) assert.ok(c.alcance >= 0.6 && c.alcance <= 1 && c.angulo >= 0 && c.angulo < Math.PI * 2);
});

// ---- the drawing, in Node with a real three.js scene ----
function escena(opts: { reducido?: boolean; xr?: boolean } = {}) {
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  camera.position.set(0, 1.6, 6); camera.updateMatrixWorld();
  const estado = { reducido: opts.reducido === true, xr: opts.xr === true };
  const efectos = crearEfectos({ world, camera, mira: () => camera, reducido: () => estado.reducido, enXR: () => estado.xr });
  return { world, camera, estado, efectos };
}
const pose = (c: THREE.PerspectiveCamera) => ({ p: c.position.clone(), q: c.quaternion.clone() });

test("effects: nothing is built and nothing runs until the first mark; then the mark is AT the hit point (a little in front, towards the viewer)", () => {
  const { world, efectos } = escena();
  assert.equal(world.children.length, 0, "no geometry before the first request");
  assert.equal(efectos.ocupado(), false); assert.equal(efectos.actualizar(performance.now()), false);
  const t0 = performance.now();
  efectos.marcaGolpe({ x: 1, y: 1.2, z: 0 }, "normal", t0);
  assert.equal(efectos.marcasVivas(), 1); assert.equal(efectos.ocupado(), true);
  const g = world.children[0]!;
  assert.equal(g.name, "marca-golpe"); assert.equal(g.visible, true);
  assert.ok(Math.abs(g.position.x - 1) < 0.2 && Math.abs(g.position.y - 1.2) < 0.2, "at the point, in x and y");
  assert.ok(g.position.z > 0 && g.position.z <= 0.15 + 1e-6, "in front of it, towards the camera at +z, never behind the surface");
  // it has: a dark backing, the shape, a ring and sparks
  assert.ok(g.children.length >= 3 + MARCAS.fuerte.chispas);
  assert.ok(((g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.getHex() < 0x202020, "dark backing");
});

test("effects: a mark lives its time and then hides; the strong one outlives the normal one; an idle effects module does no work", () => {
  const { world, efectos } = escena();
  // the module asks performance.now() only to refuse a mark that would already be over: drive its timeline with the same clock it was given
  const base = performance.now();
  efectos.marcaGolpe({ x: 2, y: 1, z: 0 }, "normal", base); efectos.marcaGolpe({ x: 3, y: 1, z: 0 }, "fuerte", base);
  efectos.actualizar(base + 30);
  assert.equal(efectos.marcasVivas(), 2, "the two that started at `base` are alive at +30 ms");
  efectos.actualizar(base + 100); assert.equal(efectos.marcasVivas(), 2);
  assert.equal(efectos.actualizar(base + 230), true, "at +230 ms the strong one is still there");
  assert.equal(efectos.marcasVivas(), 1);
  assert.equal(efectos.actualizar(base + 330), false, "at +330 ms both are over");
  assert.equal(efectos.marcasVivas(), 0); assert.equal(efectos.ocupado(), false);
  assert.ok(world.children.every((g) => !g.visible), "every idle mark is hidden");
});

test("effects: the pool is reused — never more than MARCAS_MAX built, the oldest goes when all are busy, an ended mark is picked up again", () => {
  const { world, efectos } = escena();
  const base = performance.now();
  for (let i = 0; i < MARCAS_MAX + 5; i++) efectos.marcaGolpe({ x: i, y: 1, z: 0 }, "fuerte", base + i);
  assert.equal(efectos.marcasConstruidas(), MARCAS_MAX);
  assert.equal(world.children.length, MARCAS_MAX, "no extra groups in the scene");
  assert.equal(efectos.marcasVivas(), MARCAS_MAX);
  efectos.actualizar(base + 400);
  assert.equal(efectos.marcasVivas(), 0);
  efectos.marcaGolpe({ x: 0, y: 1, z: 0 }, "normal", performance.now());
  assert.equal(efectos.marcasConstruidas(), MARCAS_MAX, "reused, not rebuilt"); assert.equal(efectos.marcasVivas(), 1);
});

test("effects: geometry and materials are shared / built once per mark, not per hit", () => {
  const { world, efectos } = escena();
  const base = performance.now();
  for (let i = 0; i < 3; i++) efectos.marcaGolpe({ x: i, y: 1, z: 0 }, "normal", base);
  const geos = new Set<unknown>(); world.traverse((o) => { if ((o as THREE.Mesh).geometry) geos.add((o as THREE.Mesh).geometry); });
  assert.ok(geos.size <= 4, `${geos.size} geometries for 3 marks (backing, star, ring, spark)`);
});

test("effects: with «reduce motion» the mark only fades (no sparks drawn, full size at once)", () => {
  const { world, efectos } = escena({ reducido: true });
  const base = performance.now();
  efectos.marcaGolpe({ x: 0, y: 1, z: 0 }, "fuerte", base);
  efectos.actualizar(base + 100);
  const g = world.children[0] as THREE.Group;
  assert.ok(Math.abs(g.scale.x - MARCAS.fuerte.escala) < 1e-9, "no growth");
  assert.ok(g.children.filter((c) => (c as THREE.Mesh).geometry?.type === "ShapeGeometry" && !c.visible).length >= MARCAS.fuerte.chispas, "sparks stay hidden");
  assert.ok(((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity < 1 && ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity > 0, "it fades");
});

test("effects: the shake moves the world view for its time and ends with the camera EXACTLY where the pose put it", () => {
  const { camera, efectos } = escena();
  // whole milliseconds: with a fractional t0, (t0 + 300) - t0 can come out just under 300 and the shake is still playing
  const reposo = pose(camera), t0 = Math.floor(performance.now());
  assert.equal(efectos.sacudir("mediana", t0), true); assert.equal(efectos.sacudidaActual(), "mediana"); assert.equal(efectos.ocupado(), true);
  let movio = false;
  for (let ms = 10; ms < 300; ms += 10) {
    camera.position.copy(reposo.p); camera.quaternion.copy(reposo.q);     // each frame the page places the camera from scratch
    efectos.aplicarCamara(t0 + ms);
    if (camera.position.distanceTo(reposo.p) > 1e-4) movio = true;
    assert.ok(camera.position.distanceTo(reposo.p) <= Math.hypot(SACUDIDA_TOPE.dx, SACUDIDA_TOPE.dy) + 1e-9, "a few centimetres at most");
  }
  assert.ok(movio, "the camera did move");
  camera.position.copy(reposo.p); camera.quaternion.copy(reposo.q);
  efectos.aplicarCamara(t0 + 300);
  assert.ok(camera.position.equals(reposo.p) && camera.quaternion.equals(reposo.q), "at its duration: untouched, exactly");
  assert.equal(efectos.sacudidaActual(), null); assert.equal(efectos.ocupado(), false);
});

test("effects: the small shake moves the camera vertically in its own frame (and tilts it); the large one also rolls", () => {
  const { camera, efectos } = escena();
  const reposo = pose(camera), t0 = performance.now();
  efectos.sacudir("pequena", t0);
  let lateral = 0, vertical = 0, giro = 0;
  const ejeX = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  for (let ms = 5; ms < 170; ms += 5) {
    camera.position.copy(reposo.p); camera.quaternion.copy(reposo.q);
    efectos.aplicarCamara(t0 + ms);
    const d = camera.position.clone().sub(reposo.p); lateral = Math.max(lateral, Math.abs(d.dot(ejeX))); vertical = Math.max(vertical, Math.abs(d.y)); giro = Math.max(giro, camera.quaternion.angleTo(reposo.q));
  }
  assert.ok(vertical > 0.003 && lateral < 1e-9, `vertical ${vertical} lateral ${lateral}`);
  assert.ok(giro > 0.001 && giro < 0.03, `the small one tilts the view a little (${giro} rad): the look-at point moves more than the camera`);
  const t1 = performance.now() + 1000;
  const g = escena(); const r2 = pose(g.camera);
  g.efectos.sacudir("grande", t1 - 1000);
  let roll = 0;
  for (let ms = 5; ms < 450; ms += 5) { g.camera.position.copy(r2.p); g.camera.quaternion.copy(r2.q); g.efectos.aplicarCamara(t1 - 1000 + ms); roll = Math.max(roll, g.camera.quaternion.angleTo(r2.q)); }
  assert.ok(roll > 0.002, `roll ${roll}`);
});

test("effects: NO shake in a headset and none with «reduce motion», even when asked — the camera is never touched", () => {
  for (const caso of [{ xr: true }, { reducido: true }]) {
    const { camera, efectos } = escena(caso), reposo = pose(camera), t0 = performance.now();
    for (const tam of TAMANOS_SACUDIDA) assert.equal(efectos.sacudir(tam, t0), false, JSON.stringify(caso));
    efectos.aplicarCamara(t0 + 20);
    assert.ok(camera.position.equals(reposo.p) && camera.quaternion.equals(reposo.q));
    assert.equal(efectos.ocupado(), false);
  }
  // switched on in the middle of a shake: it stops at the next frame
  const { camera, estado, efectos } = escena(), reposo = pose(camera), t0 = performance.now();
  efectos.sacudir("continua", t0); estado.xr = true;
  efectos.aplicarCamara(t0 + 100);
  assert.ok(camera.position.equals(reposo.p) && camera.quaternion.equals(reposo.q)); assert.equal(efectos.sacudidaActual(), null);
});

test("effects: a weaker shake does not cut a stronger one short; a stronger or equal one takes over", () => {
  const { efectos } = escena(), t0 = performance.now();
  efectos.sacudir("grande", t0);
  assert.equal(efectos.sacudir("pequena", t0), false); assert.equal(efectos.sacudidaActual(), "grande");
  assert.equal(efectos.sacudir("grande", t0), true);
  const a = escena(), u = performance.now();
  a.efectos.sacudir("pequena", u); assert.equal(a.efectos.sacudir("mediana", u), true); assert.equal(a.efectos.sacudidaActual(), "mediana");
});

test("effects: a request that would already be over (late load) is dropped; the interface's own types and the render's agree", () => {
  const { efectos } = escena(), viejo = performance.now() - 5000;
  assert.equal(efectos.sacudir("grande", viejo), false);
  efectos.marcaGolpe({ x: 0, y: 1, z: 0 }, "fuerte", viejo); assert.equal(efectos.marcasVivas(), 0);
  efectos.marcaGolpe({ x: NaN, y: 1, z: 0 }, "normal"); assert.equal(efectos.marcasVivas(), 0, "a bad point is refused");
  const tamanos: TamanoDeLaApi[] = [...TAMANOS_SACUDIDA], fuerzas: FuerzaGolpe[] = [...FUERZAS_GOLPE];
  const vista: EfectosVista = { sacudir: (t) => void tamanos.includes(t), marcaGolpe: (_p, f) => void fuerzas.includes(f ?? "normal") };
  assert.ok(vista);
});

// ---- the fight uses it ----
test("lucha marca: the mark goes on the creature's box, at the point nearest to whoever looks, at chest height", () => {
  const v = { bx0: 9.5, bx1: 10.5, bz0: -0.5, bz1: 0.5, by0: 0, by1: 2, x: 10, z: 0, y: 0 };
  assert.deepEqual(puntoDeGolpe(v, { x: 14, z: 0 }), { x: 10.5, y: 2 * ALTURA_MARCA, z: 0 }, "from the east: its east face");
  assert.deepEqual(puntoDeGolpe(v, { x: 10.2, z: 5 }), { x: 10.2, y: 2 * ALTURA_MARCA, z: 0.5 }, "from the south: its face, level with where I stand");
  assert.deepEqual(puntoDeGolpe(v, null), { x: 10, y: 2 * ALTURA_MARCA, z: 0 });
  assert.equal(fuerzaDeGolpe(false), "normal"); assert.equal(fuerzaDeGolpe(true), "fuerte"); assert.equal(fuerzaDeGolpe(false, true), "fuerte");
});

test("lucha peso: a strong blow pauses 5 frames, a plain one 3; only mine, never in a headset or with «reduce motion»", () => {
  assert.equal(PAUSA_FOTOGRAMAS, 3); assert.equal(PAUSA_FUERTE_FOTOGRAMAS, 5); assert.ok(PAUSA_FUERTE_FOTOGRAMAS <= PAUSA_MAX);
  let reducido = false, xr = false; const t = { now: 0 };
  const p = crearPeso({ reducido: () => reducido, enXR: () => xr, reloj: () => t.now });
  assert.equal(p.golpe(true).pausa, 3); t.now += 1000;
  assert.equal(p.golpe(true, true).pausa, 5); t.now += 1000;
  assert.equal(p.golpe(false, true).pausa, 0, "someone else's blow never pauses my picture"); t.now += 1000;
  xr = true; assert.equal(p.golpe(true, true).pausa, 0); xr = false; reducido = true; assert.equal(p.golpe(true, true).pausa, 0);
});

const KEY = "c:guardian-1";
const G = { id: "guardian-1", especie: "guardian-crisalida", x: 10, z: 0, y: 0, fija: true };
function arena() {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas: [G], semilla: 7 })], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const t = { now: 1_000_000 }, registro: string[] = [], estado = { reducido: false };
  const tr = inst.join(0), cli = crearCliente(undefined, () => t.now);
  const k: GuestKeeper & { token: string | null } = { token: null, load: () => k.token, save: (x: string) => { k.token = x; } };
  const view: ViewHooks = {
    label() {}, bounce() {}, place() {}, tag() {}, sonido: () => true,
    here: () => ({ x: 11.5, y: 0, z: 0 }),
    movimientoReducido: () => estado.reducido,
    pausa: (f) => registro.push(`pausa ${f}`),
    efectos: {
      sacudir: (tam) => registro.push(`sacudir ${tam}`),
      marcaGolpe: (p, f) => registro.push(`marca ${f ?? "normal"} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`),
      precargar: () => registro.push("precargar"),
    },
  };
  const s = new ClientSession(tr, { features: [cli.part], identity: k, view });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { tr.flush(); inst.tick(); tr.flush(); } };
  pump(3); inst.sim.tf.cols.x[s.entity] = fx(11.5); inst.sim.tf.cols.z[s.entity] = fx(0); pump(12);
  return { s, l: cli.lucha, registro, pump, estado, t };
}

test("lucha: the fight preloads the effects once, puts a normal mark on the creature's box when hit, and does NOT shake for a plain blow", () => {
  const W = arena();
  assert.equal(W.registro.filter((r) => r === "precargar").length, 1, "asked once, when fighting is first heard of");
  W.l.golpear(KEY); W.pump(2);
  const marcas = W.registro.filter((r) => r.startsWith("marca"));
  assert.equal(marcas.length, 1); assert.match(marcas[0]!, /^marca normal /);
  const [x, y, z] = marcas[0]!.split(" ")[2]!.split(",").map(Number) as [number, number, number];
  const c = W.l.criaturas()[0]! as unknown as Record<string, number>;
  assert.ok(x >= c.bx0 - 1e-6 && x <= c.bx1 + 1e-6 && z >= c.bz0 - 1e-6 && z <= c.bz1 + 1e-6 && y > c.by0 && y < c.by1, `mark ${x},${y},${z} on the box`);
  assert.ok(x > 10, "on the face towards me (I stand east of it)");
  assert.ok(W.registro.includes(`pausa ${PAUSA_FOTOGRAMAS}`), "the 3-frame pause is kept");
  assert.equal(W.registro.filter((r) => r.startsWith("sacudir")).length, 0, "a plain blow does not shake the view");
});

test("lucha: an ability is a strong blow — strong mark, 5-frame pause and a small shake of my view; with «reduce motion» the view still asks, the page refuses", () => {
  const W = arena();
  W.l.habilidad("corte-breve", KEY); W.pump(2);
  assert.ok(W.registro.some((r) => r.startsWith("marca fuerte ")), `${W.registro}`);
  assert.ok(W.registro.includes(`pausa ${PAUSA_FUERTE_FOTOGRAMAS}`));
  assert.deepEqual(W.registro.filter((r) => r.startsWith("sacudir")), ["sacudir pequena"]);
  // with reduce motion the fight does not pause (peso.ts) and the mark is still asked (the view makes it a fade); the shake is the view's to refuse
  const R = arena(); R.estado.reducido = true;
  R.l.habilidad("corte-breve", KEY); R.pump(2);
  assert.ok(R.registro.some((r) => r.startsWith("marca fuerte ")), "the mark stays");
  assert.equal(R.registro.filter((r) => r.startsWith("pausa")).length, 0);
});
