// sim 13: the authoritative crawl (a lower body, a safe rise) and surface swimming (a world with a water level). Integers, server decided, predicted by the owner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { keeper } from "./util/base.ts";
import {
  createSim, spawnAvatar, step, setSolids, setAgua, aguaDelEstado, getBody, setBody, packMov, unpackMov, stateHash, posturaDe, altoDe, cabeDePie,
  BTN_REPTAR, BTN_JUMP, BTN_RUN, MODO_PIE, MODO_QUIETO, MODO_VOLANDO, MODO_REPTANDO, MODO_NADANDO, ORDER_QUIETO, ORDER_VOLAR,
  BODY_HEIGHT, REPTAR_ALTO, NADAR_CALADO, STICK_MAX, TICK_HZ,
} from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import { blocked } from "../packages/sim/src/solidos.ts";
import { encodeSnapshot, decodeSnapshot } from "../packages/net/src/index.ts";
import { ESQUEMA, validarEntorno, aFichero } from "../features/entorno/esquema.ts";
import { crearEntorno } from "../features/entorno/server.ts";

const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number[] => [x0, y0, z0, x1, y1, z1].map(fx);
const cuerpo = (solidos: number[][] = [], agua: number | null = null): SimState => {
  const s = createSim(1, 4); spawnAvatar(s, 0);
  s.tf.cols.x[0] = 0; s.tf.cols.y[0] = 0; s.tf.cols.z[0] = 0;
  if (solidos.length) setSolids(s, Int32Array.from(solidos.flat()));
  setAgua(s, agua);
  return s;
};
const anda = (s: SimState, n: number, mx = 0, mz = 0, b = 0): void => { for (let i = 0; i < n; i++) step(s, new Int32Array([0, mx, mz, b])); };
const X = (s: SimState): number => fxToFloat(s.tf.cols.x[0]);
const Y = (s: SimState): number => fxToFloat(s.tf.cols.y[0]);
/** A slab 1 m over the floor from x = 2 to x = 6: too low to stand under, high enough to crawl. */
const TUNEL = [caja(2, 1, -3, 6, 1.5, 3)];
/** A pool: the floor of the world is the bottom, the surface 2 m over it, a quay 2 m high from x = 5. */
const MUELLE = [caja(5, 0, -5, 9, 2, 5)];

test("a standing body is stopped by a low ceiling and a crawling one goes under it", () => {
  const pie = cuerpo(TUNEL); anda(pie, 200, STICK_MAX);
  assert.ok(X(pie) < 2, `standing it stops before the slab (${X(pie)})`);
  const bajo = cuerpo(TUNEL); anda(bajo, 100, STICK_MAX, 0, BTN_REPTAR);
  assert.equal(posturaDe(bajo, 0), MODO_REPTANDO);
  assert.ok(X(bajo) > 2.5 && X(bajo) < 6, `crawling it is under the slab (${X(bajo)})`);
});

test("letting go under the low ceiling keeps the body down; it stands by itself where it fits, and never overlaps the slab", () => {
  const s = cuerpo(TUNEL); anda(s, 80, STICK_MAX, 0, BTN_REPTAR);
  anda(s, 20);
  assert.equal(posturaDe(s, 0), MODO_REPTANDO, "there is no room to rise");
  assert.equal(cabeDePie(s, 0), false);
  for (let i = 0; i < 200; i++) { anda(s, 1, STICK_MAX, 0, BTN_JUMP); assert.equal(blocked(s, s.tf.cols.x[0], s.tf.cols.y[0], s.tf.cols.z[0], altoDe(s, 0)), false); assert.ok(posturaDe(s, 0) !== 0 || X(s) > 6); }
  assert.equal(posturaDe(s, 0), 0, "out of the tunnel it is on its feet");
  assert.equal(s.mo.cols.modo[0], MODO_PIE);
});

test("crawling is slow, run does not speed it up, and it does not jump", () => {
  const s = cuerpo(); anda(s, 20, STICK_MAX, 0, BTN_REPTAR | BTN_RUN);
  const x = X(s); anda(s, TICK_HZ, STICK_MAX, 0, BTN_REPTAR | BTN_RUN);
  assert.ok(Math.abs(X(s) - x - 0.9) < 0.02, `0.9 m in a second (${X(s) - x})`);
  anda(s, 3, 0, 0, BTN_REPTAR | BTN_JUMP);
  assert.equal(Y(s), 0);
});

test("nobody goes down in the air, and a body off a ledge while crawling falls like any other", () => {
  const s = cuerpo(); anda(s, 1, 0, 0, BTN_JUMP); anda(s, 2, 0, 0, BTN_REPTAR);
  assert.ok(Y(s) > 0); assert.equal(posturaDe(s, 0), 0);
  const c = cuerpo([caja(-1, 0, -1, 1, 1, 1)]); c.tf.cols.y[0] = fx(1);
  anda(c, 60, STICK_MAX, 0, BTN_REPTAR);
  assert.equal(Y(c), 0); assert.ok(X(c) > 1);
});

test("a body frozen while crawling under a slab stays low and gets its posture back; flying is refused there", () => {
  const s = cuerpo(TUNEL); anda(s, 80, STICK_MAX, 0, BTN_REPTAR);
  step(s, new Int32Array([0, 0, 0, 0]), new Int32Array([0, ORDER_QUIETO, 5, 0, 0, 0]));
  assert.equal(s.mo.cols.modo[0], MODO_QUIETO); assert.equal(altoDe(s, 0), REPTAR_ALTO);
  const x = X(s); anda(s, 2, STICK_MAX); assert.equal(X(s), x, "frozen");
  anda(s, 10); assert.equal(s.mo.cols.modo[0], MODO_REPTANDO);
  step(s, new Int32Array([0, 0, 0, 0]), new Int32Array([0, ORDER_VOLAR, 1, 0, 0, 0]));
  assert.equal(s.mo.cols.modo[0], MODO_REPTANDO);
  const libre = cuerpo(); anda(libre, 5, 0, 0, BTN_REPTAR);
  step(libre, new Int32Array([0, 0, 0, 0]), new Int32Array([0, ORDER_VOLAR, 1, 0, 0, 0]));
  assert.equal(libre.mo.cols.modo[0], MODO_VOLANDO);
});

test("in deep water a body floats with its head out and swims at the surface", () => {
  const s = cuerpo([], 2); anda(s, 100);
  assert.equal(posturaDe(s, 0), MODO_NADANDO);
  assert.equal(s.tf.cols.y[0], fx(2) - NADAR_CALADO, "settled exactly at the floating height");
  assert.ok(fx(2) < s.tf.cols.y[0] + BODY_HEIGHT, "the head is over the surface");
  const x = X(s); anda(s, 60, STICK_MAX); assert.ok(X(s) - x > 3 && X(s) - x < 3.7, `about 1.2 m/s (${X(s) - x})`);
  assert.equal(s.tf.cols.y[0], fx(2) - NADAR_CALADO);
});

test("a fall into the water is braked and ends floating, not on the bottom", () => {
  const s = cuerpo([], 5); s.tf.cols.y[0] = fx(12);
  let minimo = 12; for (let i = 0; i < 200; i++) { anda(s, 1); minimo = Math.min(minimo, Y(s)); }
  assert.ok(minimo > 0, `never touches the bottom (${minimo})`);
  assert.equal(s.tf.cols.y[0], fx(5) - NADAR_CALADO);
});

test("shallow water is walked, the same shore does not flicker, and a jump climbs out onto a quay", () => {
  const poco = cuerpo([], 1.1); anda(poco, 20, STICK_MAX); assert.equal(posturaDe(poco, 0), 0); assert.equal(Y(poco), 0);
  const orilla = cuerpo([caja(3, 0, -9, 60, 0.35, 9), caja(5, 0, -9, 60, 0.7, 9), caja(7, 0, -9, 60, 1.05, 9)], 1.6);
  let cambios = 0, antes = -1; for (let i = 0; i < 400; i++) { anda(orilla, 1, STICK_MAX); const p = posturaDe(orilla, 0); if (antes >= 0 && p !== antes) cambios++; antes = p; }
  assert.equal(antes, 0, "walked out"); assert.equal(cambios, 1);
  const s = cuerpo(MUELLE, 2); anda(s, 150, STICK_MAX); assert.ok(X(s) < 5); assert.equal(posturaDe(s, 0), MODO_NADANDO);
  anda(s, 1, STICK_MAX, 0, BTN_JUMP); anda(s, 40, STICK_MAX);
  assert.equal(Y(s), 2, "on the quay"); assert.equal(posturaDe(s, 0), 0);
});

test("without water nobody swims, and a world without the new button hashes as before", () => {
  const a = cuerpo(TUNEL), b = cuerpo(TUNEL, -50);
  for (const s of [a, b]) { anda(s, 40, STICK_MAX, 0, BTN_RUN); anda(s, 5, 0, STICK_MAX, BTN_JUMP); }
  assert.equal(stateHash(a), stateHash(b));
  assert.equal(aguaDelEstado([]), null);
  assert.equal(aguaDelEstado([["entorno:zona", { agua: false, aguaNivel: 3 }]]), null);
  assert.equal(aguaDelEstado([["entorno:zona", { agua: true, aguaNivel: -0.5 }]]), -0.5);
});

test("the body and its packed counters carry the posture both ways", () => {
  for (const [s, p] of [[cuerpo(), MODO_REPTANDO], [cuerpo([], 2), MODO_NADANDO]] as const) {
    anda(s, 30, 0, 0, BTN_REPTAR); assert.equal(getBody(s, 0).postura, p);
    const w = packMov(s, 0); assert.ok(w <= 0xffff);
    assert.equal(unpackMov(w).postura, p);
    const otro = createSim(1, 1); spawnAvatar(otro, 0); setBody(otro, 0, getBody(s, 0));
    assert.equal(posturaDe(otro, 0), p); setBody(otro, 0, { ...getBody(s, 0), postura: undefined }); assert.equal(posturaDe(otro, 0), 0);
  }
});

test("a world file sets the water level, keeps it on export and rejects a bad one", () => {
  const r = validarEntorno({ schema: ESQUEMA, agua: { nivel: -0.5 } });
  assert.ok(r.ok); assert.equal(r.value.agua, true); assert.equal(r.value.aguaNivel, -0.5);
  assert.deepEqual((aFichero(r.value) as { agua?: unknown }).agua, { nivel: -0.5 });
  const sin = validarEntorno({ schema: ESQUEMA }); assert.ok(sin.ok); assert.notEqual(sin.value.agua, true);
  assert.equal("agua" in (aFichero(sin.value) as object), false);
  for (const agua of [{}, { nivel: "1" }, { nivel: 900 }, 3]) assert.equal(validarEntorno({ schema: ESQUEMA, agua }).ok, false);
});

function mundo(agua: number | null) {
  const fichero = { schema: ESQUEMA, ...(agua === null ? {} : { agua: { nivel: agua } }) }; assert.ok(validarEntorno(fichero).ok);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearEntorno(fichero)], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const entra = () => { const red = inst.join(0) as never as { flush?(): void }; return { red, s: new ClientSession(red as never, { identity: keeper() }) }; };
  const a = entra(), b = entra();
  const pulso = (mx = 0, botones = 0): void => { a.s.tick(mx, 0, botones); b.s.tick(0, 0, 0); a.red.flush?.(); b.red.flush?.(); inst.tick(); a.red.flush?.(); b.red.flush?.(); };
  for (let i = 0; i < 30; i++) pulso();
  return { inst, a: a.s, b: b.s, pulso };
}

test("through the server: the owner predicts the crawl without corrections and the others are told", () => {
  const W = mundo(null), antes = W.a.stats.corrections;
  assert.equal(W.a.agua(), null);
  for (let i = 0; i < 40; i++) W.pulso(STICK_MAX, BTN_REPTAR);
  assert.equal(posturaDe(W.inst.sim, W.a.entity), MODO_REPTANDO);
  assert.equal(W.a.modoDe("yo"), MODO_REPTANDO);
  assert.equal(W.b.modoDe(W.a.entity, performance.now() + 1000), MODO_REPTANDO, "the other page knows");
  assert.equal(W.a.modoDe(W.b.entity, performance.now() + 1000), 0);
  assert.equal(W.a.stats.corrections, antes);
  for (let i = 0; i < 10; i++) W.pulso();
  assert.equal(W.a.modoDe("yo"), 0); assert.equal(W.b.modoDe(W.a.entity, performance.now() + 1000), 0);
});

test("through the server: a world file with water makes everybody swim, page and server alike", () => {
  const W = mundo(3); for (let i = 0; i < 80; i++) W.pulso();
  const antes = W.a.stats.corrections;
  assert.equal(W.a.agua(), 3);
  for (let i = 0; i < 40; i++) W.pulso(STICK_MAX);
  assert.equal(posturaDe(W.inst.sim, W.a.entity), MODO_NADANDO);
  assert.equal(W.a.modoDe("yo"), MODO_NADANDO); assert.equal(W.b.modoDe(W.a.entity, performance.now() + 1000), MODO_NADANDO);
  assert.equal(W.inst.sim.tf.cols.y[W.a.entity], fx(3) - NADAR_CALADO);
  assert.equal(W.a.stats.corrections, antes);
});

test("the snapshot costs nothing extra while everybody is upright, and tells who is low or floating at any height", () => {
  const s = createSim(12, 1), todos = Array.from({ length: 9 }, (_, i) => i);
  for (const e of todos) { spawnAvatar(s, e); s.tf.cols.x[e] = fx(e * 2); s.tf.cols.z[e] = 0; s.tf.cols.y[e] = e % 3 === 1 ? fx(2) : 0; }
  const alto = todos.filter((e) => e % 3 === 1).length, sinCola = encodeSnapshot(s, 0, 1, todos);
  assert.equal(sinCola.length, 40 + (9 - alto) * 6 + alto * 8, "header, 6 bytes on the floor, 8 above it");
  s.mo.cols.modo[4] = MODO_NADANDO; s.mo.cols.modo[5] = MODO_REPTANDO; s.mo.cols.modo[8] = MODO_REPTANDO;
  for (const saltos of [undefined, [{ id: 3, tick: 9 }]]) for (const empuje of [0, 77]) {
    s.mo.cols.ix[0] = empuje;
    const m = decodeSnapshot(encodeSnapshot(s, 0, 1, todos, undefined, saltos))!;
    assert.deepEqual(m.others.filter((o) => o.postura).map((o) => [o.id, o.postura]).sort(), [[4, MODO_NADANDO], [5, MODO_REPTANDO], [8, MODO_REPTANDO]]);
    assert.equal(m.saltos.length, saltos ? 1 : 0);
    assert.equal(m.self.ix ?? 0, empuje);
  }
  s.mo.cols.ix[0] = 0;
  assert.equal(encodeSnapshot(s, 0, 1, todos).length, sinCola.length + 1 + 3, "one count byte and two bits per person");
});

test("the prediction replayed from any server state lands on the server's own state, in and out of a tunnel and of the water", () => {
  const casos: [SimState, SimState][] = [[cuerpo(TUNEL), cuerpo(TUNEL)], [cuerpo(MUELLE, 2), cuerpo(MUELLE, 2)]];
  for (const [servidor, pagina] of casos) {
    const entradas = Array.from({ length: 300 }, (_, i) => [i % 90 < 80 ? STICK_MAX : -STICK_MAX, i % 37 - 18, (i % 120 < 70 ? BTN_REPTAR : 0) | (i % 50 === 9 ? BTN_JUMP : 0) | (i % 40 < 9 ? BTN_RUN : 0)]);
    const historia = entradas.map((en) => { anda(servidor, 1, en[0], en[1], en[2]); return getBody(servidor, 0); });
    for (let desde = 0; desde + 6 < historia.length; desde += 5) {
      setBody(pagina, 0, historia[desde]);
      for (let k = 1; k <= 6; k++) anda(pagina, 1, ...(entradas[desde + k] as [number, number, number]));
      assert.deepEqual(getBody(pagina, 0), historia[desde + 6], `from input ${desde}`);
    }
  }
});
