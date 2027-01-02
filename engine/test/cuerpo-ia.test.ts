// A08-M5: an AI with no head jumps, dashes, takes, drops and throws with the same inputs and intents as a person, and can ask why it
// is not moving. The question is a pure read: the state's hash is the same before and after.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fxToFloat } from "../packages/core/src/index.ts";
import { createSim, spawnAvatar, step, setMesh, stateHash, getBody, getMotionExtra, ORDER_QUIETO, ORDER_SENTAR, ORDER_STRIDE, MODO_PIE, MODO_QUIETO, MODO_SENTADO } from "../packages/sim/src/index.ts";
import { buildBvh } from "../packages/sim/src/bvh.ts";
import { porQueNoAvanza } from "../packages/sim/src/porque.ts";
import { startServer } from "../packages/server/src/server.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import chatServer from "../features/chat/server.ts";
import { crearCogibles } from "../features/cogibles/server.ts";
import { carpeta } from "./util/tmp.ts";
import { hasta } from "./util/base.ts";

const U = 64; // mesh units per metre
/** A rectangle from x = -5 to 5 rising from (y0, z0) to (y1, z1). */
const cara = (y0: number, z0: number, y1: number, z1: number) => buildBvh(Int32Array.from([
  -5, y0, z0, 5, y1, z1, 5, y0, z0, -5, y0, z0, -5, y1, z1, 5, y1, z1,
].map((v) => Math.round(v * U))));

/** One avatar at x 0 z 0 walking +z against `mesh` until it can go no further. */
function andando(mesh: ReturnType<typeof cara> | null) {
  const s = createSim(4, 1), e = spawnAvatar(s, 0);
  s.tf.cols.x[e] = 0; s.tf.cols.z[e] = 0;
  setMesh(s, mesh);
  for (let i = 0; i < 40; i++) step(s, Int32Array.from([e, 0, 127, 0]));
  return { s, e, pregunta: (mx = 0, mz = 127) => {
    const antes = stateHash(s), cuerpo = JSON.stringify([getBody(s, e), getMotionExtra(s, e)]);
    const r = porQueNoAvanza(s, e, mx, mz);
    assert.equal(stateHash(s), antes, "asking changes nothing");
    assert.equal(JSON.stringify([getBody(s, e), getMotionExtra(s, e)]), cuerpo);
    return r;
  } };
}
const orden = (e: number, tipo: number, a = 0) => Int32Array.from({ length: ORDER_STRIDE }, (_, i) => [e, tipo, a][i] ?? 0);

test("why: a wall", () => {
  const a = andando(cara(0, 2, 3, 2));
  assert.ok(fxToFloat(a.s.tf.cols.z[a.e]) < 2, "the wall stopped it");
  assert.deepEqual(a.pregunta(), { motivo: "muro", desliza: false });
  assert.deepEqual(a.pregunta(90, 90), { motivo: "muro", desliza: true }); // at an angle it slides along
  assert.equal(a.pregunta(0, -127).motivo, "nada");
});

test("why: a slope too steep (and a gentle one is not a reason)", () => {
  const a = andando(cara(0, 2, 3.464, 4)); // 60°
  assert.deepEqual(a.pregunta(), { motivo: "cuesta", desliza: false, grados: 60 });
  assert.equal(andando(cara(0, 2, 1.155, 4)).pregunta().motivo, "nada"); // 30°: walked up
});

test("why: frozen", () => {
  const a = andando(null);
  step(a.s, new Int32Array(0), orden(a.e, ORDER_QUIETO, 100));
  assert.equal(getMotionExtra(a.s, a.e).modo, MODO_QUIETO);
  assert.equal(a.pregunta().motivo, "congelado");
});

test("why: seated", () => {
  const a = andando(null);
  step(a.s, new Int32Array(0), orden(a.e, ORDER_SENTAR));
  assert.equal(getMotionExtra(a.s, a.e).modo, MODO_SENTADO);
  assert.equal(a.pregunta().motivo, "sentado");
});

test("why: nothing", () => {
  const a = andando(null);
  assert.equal(getMotionExtra(a.s, a.e).modo, MODO_PIE);
  assert.deepEqual(a.pregunta(), { motivo: "nada", desliza: false });
  assert.equal(a.pregunta(0, 0).motivo, "nada"); // no heading
});

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("a headless AI jumps, dashes, takes, drops and throws through the server, and is told why it cannot move", async () => {
  const aventura = join(carpeta("cuerpo-ia-"), "aventura");
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519"), privada = clavePrivada(privateKey.export({ type: "pkcs8", format: "pem" }) as string);
  writeFileSync(join(aventura, "agentes", "ada.json"), JSON.stringify({ formato: "agente@1", id: "ada", nombre: "ada", responsable: "Test", rol: "visitante",
    clave: `ed25519:${publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url")}` }));
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearCogibles({ cosas: [{ id: "caja", nombre: "Caja", x: 0, z: 1 }] })],
    aventura, admin: "test-code", secret: "a-long-enough-test-key", log: () => {}, version: "test" });
  const puente = new PuenteMundo({ url: `ws://127.0.0.1:${srv.port}/ws`, id: "ada", firmar: (b) => firmarBillete({ ...b, privada }), mas: herramientasVerbos, log: () => {} });
  try {
    puente.arrancar();
    await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro());
    const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => puente.herramientas(), log: () => {} });
    const usar = async (name: string, args: Record<string, unknown> = {}) => {
      const r = ((await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })) as any).result;
      return { texto: r.content[0].text as string, mal: r.isError === true, datos: r.structuredContent };
    };
    /** «oir» until it has told `que`: the announcement travels after the state does. */
    const oye = async (que: RegExp) => {
      let todo = "";
      for (const fin = Date.now() + 8000; !que.test(todo) && Date.now() < fin; await espera(50)) todo += (await usar("oir")).texto;
      assert.match(todo, que);
    };
    const e = puente.cuerpo!.entidad, sim = srv.inst.sim, y = () => fxToFloat(sim.tf.cols.y[e]), z = () => fxToFloat(sim.tf.cols.z[e]);
    sim.tf.cols.x[e] = 0; sim.tf.cols.z[e] = 0;
    await espera(400);
    const caja = () => new Map<string, Record<string, unknown>>(srv.inst.features.allState()).get("cogibles:caja")!;

    let alto = 0;
    const mira = setInterval(() => { alto = Math.max(alto, y()); }, 10);
    const salto = await usar("saltar");
    clearInterval(mira);
    assert.equal(salto.mal, false, salto.texto);
    assert.ok(alto > 0.3, `the server saw the jump: ${alto}`);

    const cogida = await usar("usar", { cosa: "cogibles/caja" });
    assert.equal(cogida.mal, false, cogida.texto);
    await hasta(() => caja().radio === 0);
    await oye(/Caja/);

    const z0 = z(), impulso = await usar("impulsarse", { grados: 0 });
    assert.equal(impulso.mal, false, impulso.texto);
    await hasta(() => z() - z0 > 5);
    assert.match((await usar("mirar")).texto, /z 6/);
    const otra = await usar("impulsarse", { grados: 0 }); // the server's cooldown holds for an AI too
    assert.equal(otra.mal, true, otra.texto);
    assert.match(otra.texto, /recargando/);
    assert.ok(z() - z0 < 7, `no second dash: ${z() - z0}`);

    const suelta = await usar("hacer", { pieza: "cogibles", verbo: "soltar", campos: { cosa: "caja" } });
    assert.equal(suelta.mal, false, suelta.texto);
    await hasta(() => (caja().radio as number) > 0);
    assert.ok(Math.abs((caja().z as number) - z()) < 1, "dropped where it stands");
    await oye(/suelt|soltad|dejad/i);

    assert.equal((await usar("usar", { cosa: "cogibles/caja" })).mal, false);
    await hasta(() => caja().radio === 0);
    await usar("oir");
    const z1 = z(), tiro = await usar("hacer", { pieza: "cogibles", verbo: "lanzar", campos: { cosa: "caja", fuerza: 80, dx: 0, dy: 0.3, dz: 1 } });
    assert.equal(tiro.mal, false, tiro.texto);
    await hasta(() => (caja().radio as number) > 0 && (caja().z as number) - z1 > 3);
    await oye(/lanz/i);
    assert.match((await usar("mirar")).texto, /Caja/);

    const nada = await usar("por_que_no_avanzo", { grados: 0 });
    assert.equal(nada.datos.motivo, "nada", nada.texto);
    for (const [orden, motivo] of [[{ quieto: 20 }, "congelado"], [{ sentar: { x: 0, y: 0, z: 0 } }, "sentado"]] as const) {
      assert.ok(srv.inst.ordenar(e, orden as never), motivo);
      await espera(600);
      const r = await usar("por_que_no_avanzo");
      assert.equal(r.datos.motivo, motivo, r.texto);
      assert.match(r.texto, motivo === "congelado" ? /congelado/ : /asiento/);
    }

    // every new tool and field says what it is
    for (const name of ["saltar", "impulsarse", "por_que_no_avanzo"]) {
      const h = puente.herramientas().find((x) => x.name === name)!;
      assert.ok(h.description.length > 20);
      for (const esquema of [h.inputSchema, h.outputSchema]) for (const [campo, p] of Object.entries((esquema as any)?.properties ?? {})) assert.ok((p as any).description, `${name}.${campo}`);
    }
  } finally {
    puente.parar();
    await srv.close();
  }
});
