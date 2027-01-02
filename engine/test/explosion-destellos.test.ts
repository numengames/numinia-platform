// A08-M11: explosions ask the screen's common flash limiter (at most 3 flashes a second), once per explosion.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as THREE from "three/webgpu";
import { crearExplosiones } from "../packages/render/src/explosion.ts";
import { crearLimitadorDestellos, type LimitadorDestellos } from "../packages/feature/src/destellos.ts";

const FLASH = 6; // renderOrder of the four flash shapes (rays and discs); nothing else uses it

/** A real scene on a fake clock: `frames` runs 16 ms frames and returns how many flashes STARTED. */
function banco(t: TestContext, o: { gastados?: number; reducido?: boolean; sinTurno?: boolean } = {}) {
  let now = 10_000;
  t.mock.method(performance, "now", () => now);
  const limite: LimitadorDestellos = crearLimitadorDestellos(() => now);
  for (let i = 0; i < (o.gastados ?? 0); i++) limite.pedir();
  let pedidos = 0;
  const world = new THREE.Group(), cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 10);
  const ex = crearExplosiones({ world, mira: () => cam, reducido: () => o.reducido === true, enXR: () => false, yo: () => null, nivel: () => "A", sacudir: () => {},
    destellos: () => { pedidos++; return o.sinTurno ? false : limite.pedir(); } });
  const visibles = (): THREE.Mesh[] => { const v: THREE.Mesh[] = []; world.traverseVisible((x) => { if ((x as THREE.Mesh).isMesh) v.push(x as THREE.Mesh); }); return v; };
  let encendido = false;
  const frames = (ms: number): number => {
    let n = 0;
    for (const fin = now + ms; now < fin; now += 16) {
      ex.actualizar(now);
      const hay = visibles().some((m) => m.renderOrder === FLASH);
      if (hay && !encendido) n++;
      encendido = hay;
    }
    return n;
  };
  return { ex, frames, visibles, limite, pedidos: () => pedidos };
}
const P = { x: 0, y: 0, z: 0 };
const diez = (b: ReturnType<typeof banco>): number => { let n = 0; for (let i = 0; i < 10; i++) { b.ex.explosion(P); n += b.frames(96); } return n; };

test("ten explosions in one second draw three flashes, and each asks for its turn once (never per frame)", (t) => {
  const b = banco(t);
  assert.equal(diez(b), 3);
  assert.equal(b.pedidos(), 10);
});

test("the limit is the screen's: flashes spent by another effect leave fewer for explosions", (t) => {
  const b = banco(t, { gastados: 2 });
  assert.equal(diez(b), 1);
});

test("without a turn the explosion is the same minus the flash", (t) => {
  const forma = (m: THREE.Mesh) => `${m.renderOrder}:${m.geometry.type}`;
  const con = banco(t), sin = banco(t, { sinTurno: true });
  const desde = performance.now();
  con.ex.explosion(P, "suelo", 1, desde); sin.ex.explosion(P, "suelo", 1, desde);
  for (const ms of [10, 60, 150, 600, 1400]) {
    con.ex.actualizar(desde + ms); sin.ex.actualizar(desde + ms);
    assert.deepEqual(sin.visibles().map(forma), con.visibles().filter((m) => m.renderOrder !== FLASH).map(forma), `${ms} ms`);
    assert.ok(sin.visibles().length > 0, `${ms} ms`);
  }
});

test("with «reduce motion» no flash and no turn is spent; a request older than the flash spends none either", (t) => {
  const quieto = banco(t, { reducido: true });
  assert.equal(diez(quieto), 0);
  assert.equal(quieto.pedidos(), 0);
  assert.equal(quieto.limite.enVentana(), 0);
  const tarde = banco(t);
  tarde.ex.explosion(P, "suelo", 1, performance.now() - 200);
  assert.equal(tarde.pedidos(), 0);
});

// Every source file whose CODE names a flash is listed here: «pide» = it flashes and takes a turn (the pattern proves it), otherwise why
// it takes none. It goes by name: a flash called something else, or a second one added to a listed file, is not seen.
const RENDER = "packages/render/src/", F = "features/";
const PIDEN: Record<string, RegExp> = {
  [`${RENDER}explosion.ts`]: /puedeDestellar\(reducido, o\.destellos\)/,
  // the view is split in parts (vista/): index.ts hands the screen's limiter to them, and each one asks it
  [`${RENDER}index.ts`]: /crearEfectosVista\(\{[^;]*destellos: opts\.destellos/,
  [`${RENDER}vista/efectos.ts`]: /crearExplosiones\(\{[^;]*destellos: ctx\.destellos/,
  [`${RENDER}vista/balizas.ts`]: /!puedeDestellar\(quieto\(\), opts\.destellos\)\) return/,
  [`${RENDER}rayo.ts`]: /puedeDestellar \? puedeDestellar\(\)/,
  [`${RENDER}marcas-suelo.ts`]: /permitirDestello\(\)/,
  [`${RENDER}calma-politica.ts`]: /pedir \? pedir\(\)/,
  "apps/plaza/foto.ts": /destellosDePantalla\(\)\.pedir\(\)/,
  "apps/plaza/main.ts": /destellos: \(\) => destellosDePantalla\(\)\.pedir\(\)/,
  [`${F}lucha/client.ts`]: /destellosDePantalla\(\)/,
  [`${F}lucha/peso.ts`]: /limite\.pedir\(\)/,
};
const SIN_TURNO: Record<string, string> = {
  "apps/plaza/foto.css": "the animation foto.ts starts after taking its turn",
  "packages/feature/src/destellos.ts": "the limiter itself",
  "packages/client/src/ajustes-motor.ts": "setting texts",
  "packages/relieve/src/fauna.ts": "the names of the creatures' light rhythms",
  [`${RENDER}naturaleza/aves.ts`]: "small chest lamps on their own shader clock (3 a second at most): no turn possible per flash",
  [`${RENDER}naturaleza/sonido.ts`]: "sound timed to the light rhythms",
  "apps/plaza/misiones.ts": "calls rayoDestello, which asks in index.ts",
  [`${F}disparadores/client.ts`]: "calls marcaSuelo, which asks in marcas-suelo.ts",
  [`${F}explosion/feature.ts`]: "its description; explosion.ts asks",
  [`${F}ia/ojos.ts`]: "a model's name",
  "packages/feature/src/cliente.ts": "types",
  [`${RENDER}explosion-politica.ts`]: "numbers of the beats; explosion.ts asks",
  [`${RENDER}rayo-politica.ts`]: "curve of the swell; rayo.ts asks",
  [`${RENDER}burbujas-politica.ts`]: "curve of the flash; index.ts asks before burbujas.destellar",
  [`${RENDER}burbujas.ts`]: "draws it; index.ts asks before burbujas.destellar",
  [`${RENDER}curvas.ts`]: "counts flashes of a curve",
  [`${RENDER}calidad.ts`]: "sun glints on water (a tier switch)",
  [`${RENDER}agua-estilo.ts`]: "sun glints on water: small sparks",
  [`${RENDER}naturaleza/naturaleza.ts`]: "sun glints on water (a tier switch)",
  [`${RENDER}naturaleza/mariposas.ts`]: "tiny wing lights on their own shader clock: not measured, no turn possible per flash",
  [`${RENDER}piezas/dardos/dardos.ts`]: "a thin ring round a sign, once per cue",
  [`${F}aspecto/client.ts`]: "event name; the light is teletransporte's, asked in index.ts",
  [`${F}aspecto/feature.ts`]: "event declaration",
  [`${F}aspecto/server.ts`]: "server event",
  [`${F}teletransporte/client.ts`]: "event; the light is asked in index.ts",
  "packages/feature/src/api-piezas.ts": "the feature API table: lists member names, draws nothing",
};
const NOMBRA = /destell|flash|fogonazo|estrob|strobe/i;

test("every file whose code names a flash takes a turn or says why not", () => {
  const raiz = new URL("../", import.meta.url), hallados: string[] = [];
  const andar = (dir: string): void => {
    for (const d of readdirSync(new URL(dir, raiz), { withFileTypes: true })) {
      const f = `${dir}${d.name}`;
      if (d.isDirectory()) { if (d.name !== "node_modules" && d.name !== "dist") andar(`${f}/`); continue; }
      if (!/\.(ts|css)$/.test(f) || f.endsWith("novedades-datos.ts")) continue;
      // comments out: what is left is code and the texts it shows
      const codigo = readFileSync(new URL(f, raiz), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{},)])\/\/.*$/gm, "$1");
      if (NOMBRA.test(codigo)) hallados.push(f);
      if (PIDEN[f]) assert.match(codigo, PIDEN[f]!, `${f} no longer takes a turn`);
    }
  };
  for (const dir of ["packages/", "apps/plaza/", "features/"]) andar(dir);
  const sin = hallados.filter((f) => !PIDEN[f] && !(f in SIN_TURNO));
  assert.deepEqual(sin, [], "new flash? ask the screen's limiter (puedeDestellar) and list the file in PIDEN, or say in SIN_TURNO why it needs none");
  assert.deepEqual([...Object.keys(PIDEN), ...Object.keys(SIN_TURNO)].filter((f) => !hallados.includes(f)), [], "listed files that no longer name a flash");
});
