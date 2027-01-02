// Swim zones: the world's water limited to declared rectangles (entorno.json `agua.zonas`). Outside them everybody walks dry, whatever the ground's depth.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeFeatureMessage } from "../packages/feature/src/index.ts";
import { WS_FRAME_MAX } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { keeper } from "./util/base.ts";
import {
  createSim, spawnAvatar, step, setSolids, setAgua, zonasAguaDelEstado, getBody, setBody, stateHash, posturaDe,
  BTN_JUMP, BTN_REPTAR, BTN_RUN, MODO_NADANDO, MODO_REPTANDO, NADAR_CALADO, STICK_MAX,
} from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import { AGUA_LADO_MAX, AGUA_LADO_MIN, AGUA_XZ_MAX, AGUA_ZONAS_MAX, CAMINOS_BYTES, CAMPOS } from "../features/entorno/feature.ts";
import { ESQUEMA, aFichero, porDefecto, validarEntorno } from "../features/entorno/esquema.ts";
import { baseDelMundo, crearEntorno } from "../features/entorno/server.ts";
import { crearCliente } from "../features/entorno/client.ts";
import { FORMATOS } from "../features/formatos.ts";
import { readFileSync } from "node:fs";

type Zona = { x: number; z: number; ancho: number; largo: number };
/** x from 4 to 10, z from -3 to 3. */
const VASO: Zona = { x: 7, z: 0, ancho: 6, largo: 6 };
const estado = (zonas?: Zona[]): [string, Record<string, unknown>][] => {
  const r = validarEntorno({ schema: ESQUEMA, agua: { nivel: 2, ...(zonas ? { zonas } : {}) } });
  assert.ok(r.ok, JSON.stringify(r));
  return [["entorno:zona", r.value]];
};
const cuerpo = (zonas: Zona[] | undefined = [VASO], solidos: number[][] = []): SimState => {
  const s = createSim(1, 4); spawnAvatar(s, 0);
  s.tf.cols.x[0] = 0; s.tf.cols.y[0] = 0; s.tf.cols.z[0] = 0;
  if (solidos.length) setSolids(s, Int32Array.from(solidos.flat().map(fx)));
  setAgua(s, 2, zonasAguaDelEstado(estado(zonas)));
  return s;
};
const anda = (s: SimState, n: number, mx = 0, mz = 0, b = 0): void => { for (let i = 0; i < n; i++) step(s, new Int32Array([0, mx, mz, b])); };
const X = (s: SimState): number => fxToFloat(s.tf.cols.x[0]);
const Y = (s: SimState): number => fxToFloat(s.tf.cols.y[0]);

test("outside the zone a body under the level walks dry; crossing the edge it swims, floats, and leaves on its feet", () => {
  const s = cuerpo();
  let dentro = 0;
  for (let i = 0; i < 400 && X(s) < 13; i++) {
    const antes = X(s); anda(s, 1, STICK_MAX);
    if (antes < 4) { assert.equal(posturaDe(s, 0), 0, `dry at ${antes}`); assert.equal(Y(s), 0); }
    if (antes >= 6 && antes < 9.8) { dentro++; assert.equal(posturaDe(s, 0), MODO_NADANDO, `swims at ${antes}`); assert.equal(s.tf.cols.y[0], fx(2) - NADAR_CALADO); }
  }
  assert.ok(dentro > 20, `it was inside for a while (${dentro})`);
  assert.ok(X(s) >= 13, "it got to the other side"); assert.equal(posturaDe(s, 0), 0); assert.equal(Y(s), 0);
});

test("the edge belongs to the water and one step of the fixed point past it is dry", () => {
  for (const [x, z, moja] of [[fx(4), 0, true], [fx(4) - 1, 0, false], [fx(10), 0, true], [fx(10) + 1, 0, false], [fx(7), fx(3), true], [fx(7), fx(3) + 1, false], [fx(7), fx(-3), true], [fx(7), fx(-3) - 1, false]] as const) {
    const s = cuerpo(); s.tf.cols.x[0] = x; s.tf.cols.z[0] = z; anda(s, 60);
    assert.equal(posturaDe(s, 0) === MODO_NADANDO, moja, `${x},${z}`);
    assert.equal(s.tf.cols.y[0], moja ? fx(2) - NADAR_CALADO : 0);
  }
});

test("a leap climbs from the zone onto its quay, and crawling outside it is still crawling", () => {
  const s = cuerpo([VASO], [[10, 0, -5, 14, 2, 5]]); s.tf.cols.x[0] = fx(7);
  anda(s, 150, STICK_MAX); assert.equal(posturaDe(s, 0), MODO_NADANDO);
  anda(s, 1, STICK_MAX, 0, BTN_JUMP); anda(s, 40, STICK_MAX);
  assert.equal(Y(s), 2, "on the quay"); assert.equal(posturaDe(s, 0), 0);
  const c = cuerpo(); anda(c, 10, 0, 0, BTN_REPTAR); assert.equal(posturaDe(c, 0), MODO_REPTANDO);
});

test("several zones share the level, and the ground between them is dry", () => {
  const dos = [VASO, { x: -7, z: 0, ancho: 4, largo: 4 }];
  for (const [x, moja] of [[7, true], [0, false], [-7, true], [-12, false]] as const) {
    const s = cuerpo(dos); s.tf.cols.x[0] = fx(x); anda(s, 60); assert.equal(posturaDe(s, 0) === MODO_NADANDO, moja, String(x));
  }
});

test("without zones the water is everywhere, step by step as before; an unreadable text is dry, never a flood", () => {
  assert.equal(zonasAguaDelEstado([]), null);
  assert.equal(zonasAguaDelEstado([["entorno:zona", { agua: true, aguaNivel: 2 }]]), null);
  assert.equal(zonasAguaDelEstado(estado()), null);
  assert.equal(zonasAguaDelEstado([["entorno:zona", { aguaZonas: "x,1,2" }]])!.length, 0);
  const viejo = createSim(1, 4), nuevo = createSim(1, 4), entero = createSim(1, 4);
  for (const s of [viejo, nuevo, entero]) spawnAvatar(s, 0);
  setAgua(viejo, 2); setAgua(nuevo, 2, zonasAguaDelEstado(estado()));
  setAgua(entero, 2, zonasAguaDelEstado(estado([{ x: 0, z: 0, ancho: 4000, largo: 4000 }])));
  for (let i = 0; i < 200; i++) {
    for (const s of [viejo, nuevo, entero]) anda(s, 1, i % 60 < 40 ? STICK_MAX : -STICK_MAX, i % 37 - 18, i % 50 === 9 ? BTN_JUMP : 0);
    assert.equal(stateHash(nuevo), stateHash(viejo)); assert.equal(stateHash(entero), stateHash(viejo));
  }
});

test("the prediction replayed from any server state lands on the server's own state across the edges", () => {
  const servidor = cuerpo(), pagina = cuerpo();
  const entradas = Array.from({ length: 500 }, (_, i) => [i % 260 < 190 ? STICK_MAX : -STICK_MAX, i % 37 - 18, (i % 90 === 9 ? BTN_JUMP : 0) | (i % 40 < 9 ? BTN_RUN : 0)] as const);
  const posturas = new Set<number>();
  const historia = entradas.map((en) => { anda(servidor, 1, ...en); posturas.add(posturaDe(servidor, 0)); return getBody(servidor, 0); });
  assert.deepEqual([...posturas].sort(), [0, MODO_NADANDO], "the route is in and out of the water");
  for (let desde = 0; desde + 6 < historia.length; desde += 5) {
    setBody(pagina, 0, historia[desde]);
    for (let k = 1; k <= 6; k++) anda(pagina, 1, ...entradas[desde + k]);
    assert.deepEqual(getBody(pagina, 0), historia[desde + 6], `from input ${desde}`);
  }
});

test("through the server: the page gets the zones, predicts the edge without corrections and the others are told", () => {
  // two decimals with no exact binary form: both sides must still reach the same integers
  const fichero = { schema: ESQUEMA, aparicion: { x: 0, z: 0, radio: 1 }, agua: { nivel: 2, zonas: [{ x: 6.07, z: 0.03, ancho: 4.13, largo: 30.01 }] } };
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearEntorno(fichero)], aparicion: fichero.aparicion, log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const entra = () => { const red = inst.join(0) as never as { flush?(): void }; return { red, s: new ClientSession(red as never, { identity: keeper() }) }; };
  const a = entra(), b = entra();
  const pulso = (mx = 0): void => { a.s.tick(mx, 0, 0); b.s.tick(0, 0, 0); a.red.flush?.(); b.red.flush?.(); inst.tick(); a.red.flush?.(); b.red.flush?.(); };
  for (let i = 0; i < 40; i++) pulso();
  const e = a.s.entity, antes = a.s.stats.corrections;
  assert.equal(a.s.modoDe("yo"), 0, "dry where it appears, 2 m under the level");
  const vistas = new Set<number>(); let otro = 0;
  for (let i = 0; i < 260; i++) {
    pulso(STICK_MAX); vistas.add(posturaDe(inst.sim, e));
    if (posturaDe(inst.sim, e) === MODO_NADANDO && b.s.modoDe(e, performance.now() + 1000) === MODO_NADANDO) otro++;
  }
  assert.deepEqual([...vistas].sort(), [0, MODO_NADANDO]); assert.ok(otro > 10, `the other page saw it swim (${otro})`);
  assert.ok(fxToFloat(inst.sim.tf.cols.x[e]) > 8.2, "past the zone"); assert.equal(posturaDe(inst.sim, e), 0); assert.equal(a.s.modoDe("yo"), 0);
  assert.equal(a.s.stats.corrections, antes);
});

test("a builder changing the environment live cannot move, add or drop a zone", () => {
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearEntorno({ schema: ESQUEMA, agua: { nivel: 2, zonas: [VASO] } })], log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), puede: (_w, accion) => accion === "construir" });
  const cli = crearCliente(), red = inst.join(0) as never as { flush?(): void }, s = new ClientSession(red as never, { identity: keeper(), features: [cli.part] });
  const pulso = (): void => { for (let i = 0; i < 20; i++) { s.tick(0, 0, 0); red.flush?.(); inst.tick(); red.flush?.(); } };
  pulso();
  const zona = () => s.features.stateOf("entorno").get("zona")!, antes = Array.from(inst.sim.aguaZonas!);
  for (const [i, aguaZonas] of ["", "0,0,4000,4000"].entries()) {
    assert.equal(cli.ambiente.ajustar({ aguaZonas, nieblaLejos: 120 + i }).ok, true); pulso();
    assert.equal(zona().nieblaLejos, 120 + i, "the rest of the change went through");
    assert.equal(zona().aguaZonas, "7,0,6,6"); assert.deepEqual(Array.from(inst.sim.aguaZonas!), antes);
  }
});

test("a world file declares its zones, keeps them on export and says which one is wrong", () => {
  const zonas = [VASO, { x: -12.25, z: 3.5, ancho: 1, largo: 4000 }], r = validarEntorno({ schema: ESQUEMA, agua: { nivel: -0.5, zonas } });
  assert.ok(r.ok); assert.equal(r.value.aguaZonas, "7,0,6,6;-12.25,3.5,1,4000");
  assert.deepEqual((aFichero(r.value) as { agua?: unknown }).agua, { nivel: -0.5, zonas });
  const sin = validarEntorno({ schema: ESQUEMA, agua: { nivel: 1 } }); assert.ok(sin.ok);
  assert.deepEqual((aFichero(sin.value) as { agua?: unknown }).agua, { nivel: 1 });
  // a file over a base with zones that states its water without them has it everywhere
  const encima = validarEntorno({ agua: { nivel: 1 } }, r.value); assert.ok(encima.ok); assert.equal(encima.value.aguaZonas, "");
  const mal = (q: unknown, ruta: string) => {
    const v = validarEntorno({ schema: ESQUEMA, agua: { nivel: 1, zonas: q } });
    assert.equal(v.ok, false); if (!v.ok) assert.ok(v.issues.some((i) => i.path === ruta), `${ruta}: ${JSON.stringify(v.issues)}`);
    assert.equal(baseDelMundo({ schema: ESQUEMA, agua: { nivel: 1, zonas: q } }).agua, false, "a wrong zone never floods the world");
  };
  for (const q of [[], {}, "x", null, Array(AGUA_ZONAS_MAX + 1).fill(VASO)]) mal(q, "entorno.agua.zonas");
  mal([VASO, 3], "entorno.agua.zonas[1]");
  mal([{ ...VASO, x: AGUA_XZ_MAX + 1 }], "entorno.agua.zonas[0].x"); mal([{ ...VASO, z: "0" }], "entorno.agua.zonas[0].z");
  mal([{ ...VASO, ancho: 0 }], "entorno.agua.zonas[0].ancho"); mal([{ x: 0, z: 0, ancho: 3 }], "entorno.agua.zonas[0].largo");
});

test("the published schema and the known keys say the same limits", () => {
  const z = JSON.parse(readFileSync("schemas/entorno@1.schema.json", "utf8")).properties.agua.properties.zonas, p = z.items.properties;
  assert.deepEqual([z.minItems, z.maxItems], [1, AGUA_ZONAS_MAX]);
  for (const k of ["x", "z"]) assert.deepEqual([p[k].minimum, p[k].maximum], [-AGUA_XZ_MAX, AGUA_XZ_MAX]);
  for (const k of ["ancho", "largo"]) assert.deepEqual([p[k].minimum, p[k].maximum], [AGUA_LADO_MIN, AGUA_LADO_MAX]);
  assert.deepEqual(Object.keys((FORMATOS.get("entorno.json")!.claves as any).agua.zonas), ["x", "z", "ancho", "largo"]);
});

test("the longest zones fit in their field, and the whole environment still fits in one frame", () => {
  const larga = { x: -1999.99, z: -1999.99, ancho: 3999.99, largo: 3999.99 };
  const r = validarEntorno({ schema: ESQUEMA, agua: { nivel: 1, zonas: Array(AGUA_ZONAS_MAX).fill(larga) } });
  assert.ok(r.ok, JSON.stringify(r));
  const lleno = { ...porDefecto(), ...r.value, caminos: "x".repeat(CAMINOS_BYTES), imagen: "x".repeat(72), hdr: "x".repeat(72) };
  const n = encodeFeatureMessage(1, CAMPOS, lleno).length;
  assert.equal(n, 991, "271 bytes for eight zones and every other field at capacity");
  assert.ok(n <= WS_FRAME_MAX, `\`ajustar\` carries every field: ${n} of ${WS_FRAME_MAX} bytes`);
});
