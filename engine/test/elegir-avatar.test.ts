// ELE1 · «Choose your avatar before entering»: the world's switch (funciones.json «elegir-avatar», OFF until a world turns it on, a row of the
// Entorno panel like the others) and the page's pure rules (when the chooser shows, what the device remembers).
// Real server over a real WebSocket on a temp world folder; the chooser's own DOM is checked in the browser leg (see the story's report).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { leerMundo, escribirMundo } from "../packages/server/src/mundo.ts";
import { conMundo } from "../features/mundo.ts";
import partes from "../features/servidor.ts";
import { FUNCIONES, APAGADAS_AL_NACER, encendidaSiPedida } from "../features/funciones/feature.ts";
import { leerFunciones } from "../features/funciones/esquema.ts";
import { filasFunciones } from "../features/funciones/panel.ts";
import { crearCliente as clienteFunciones } from "../features/funciones/client.ts";
import { PREFIJO, claveDe, debeElegir, olvidar, recordado, recordar } from "../apps/plaza/elegir-avatar-clave.ts";
import type { Almacen } from "../apps/plaza/elegir-avatar-clave.ts";
import { sleep } from "./util/base.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });
const espera = async (f: () => boolean, ms = 5000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await sleep(10); return f(); };
const ESQUEMA = "numinia-engine/funciones@1";

function carpeta(funciones?: object) {
  const raiz = carpetaTemporal("ele1-"), entorno = join(raiz, "entorno");
  mkdirSync(entorno, { recursive: true });
  if (funciones) writeFileSync(join(entorno, "funciones.json"), JSON.stringify(funciones));
  return { entorno, leer: () => JSON.parse(readFileSync(join(entorno, "funciones.json"), "utf8")) };
}
async function abrir(c: ReturnType<typeof carpeta>) {
  const logs: string[] = [];
  const srv = await startServer({
    port: 0, host: "127.0.0.1", statsMs: 60000, log: (l) => logs.push(l), secret: "una-clave-de-prueba-larga", construir: "todos",
    entorno: c.entorno, datos: null, subidas: null,
    features: conMundo(partes, leerMundo(c.entorno, (l) => logs.push(l)), (l) => logs.push(l), escribirMundo(c.entorno, (l) => logs.push(l))),
  });
  return srv;
}
async function llegar(srv: Awaited<ReturnType<typeof abrir>>, id: string) {
  const t = webSocketClient(`ws://127.0.0.1:${srv.port}/ws`), f = clienteFunciones();
  const s = new ClientSession(t, { identity: keeper(id), features: [f.part] });
  await t.opened; assert.ok(await espera(() => s.who !== null), "identified");
  return { t, s, f: f.interruptores };
}
const memoria = (): Almacen & { datos: Map<string, string> } => {
  const datos = new Map<string, string>();
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => { datos.set(k, v); }, removeItem: (k) => { datos.delete(k); } };
};

test("ELE1: «elegir-avatar» is a switch of the list, the only one that starts off, with words in both languages", () => {
  assert.ok((FUNCIONES as readonly string[]).includes("elegir-avatar"));
  assert.deepEqual([...APAGADAS_AL_NACER], ["elegir-avatar"]);
  assert.equal(encendidaSiPedida(undefined), false, "no entry = off");
  assert.equal(encendidaSiPedida({ activa: false }), false);
  assert.equal(encendidaSiPedida({ activa: true }), true);
  const en = filasFunciones({ actual: { "elegir-avatar": false }, fija: {}, puede: true }, "en");
  assert.deepEqual(en.map((f) => [f.funcion, f.etiqueta, f.activa, f.pulsable]), [["elegir-avatar", "Choose avatar on entering", false, true]]);
  assert.equal(filasFunciones({ actual: { "elegir-avatar": true }, fija: {}, puede: true }, "es")[0].etiqueta, "Elegir avatar al entrar");
  assert.equal(leerFunciones({ schema: ESQUEMA, "elegir-avatar": true }).ok, true, "the file accepts the key");
});

test("ELE1 page rules: it shows only when the switch is on, nothing is remembered, there are 2+ cards, and nobody is in a headset", () => {
  const base = { activa: true, recordado: false, tarjetas: 4 };
  assert.equal(debeElegir(base), true);
  assert.equal(debeElegir({ ...base, activa: false }), false, "switch off: never");
  assert.equal(debeElegir({ ...base, recordado: true }), false, "already chose on this device");
  assert.equal(debeElegir({ ...base, tarjetas: 1 }), false, "nothing to choose between");
  assert.equal(debeElegir({ ...base, tarjetas: 0 }), false);
  assert.equal(debeElegir({ ...base, enVR: true }), false, "never inside a headset");
  assert.equal(debeElegir({ ...base, esIA: true }), false, "an AI's body is the world's");
});

test("ELE1 memory: remembered per world on this device, forgotten on request, and a blocked store only means it asks again", () => {
  const a = memoria();
  assert.equal(recordado(a, "Plaza"), false);
  recordar(a, "Plaza", "casa:2");
  assert.equal(recordado(a, "Plaza"), true);
  assert.equal(recordado(a, "Otro"), false, "another world is another question");
  assert.equal(claveDe("Plaza"), `${PREFIJO}Plaza`);
  olvidar(a, "Plaza");
  assert.equal(recordado(a, "Plaza"), false);
  const roto: Almacen = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.doesNotThrow(() => { recordar(roto, "Plaza", "casa:0"); olvidar(roto, "Plaza"); });
  assert.equal(recordado(roto, "Plaza"), false);
  assert.equal(recordado(null, "Plaza"), false);
});

test("ELE1 server: a world with no funciones.json says the chooser is off (and nothing is written); the file turns it on; the switch flips it live and saves it", async () => {
  const sin = carpeta(), srvA = await abrir(sin);
  try {
    const a = await llegar(srvA, "ana");
    assert.ok(await espera(() => "elegir-avatar" in a.f.actual()), "the page is told the switch exists");
    assert.equal(a.f.actual()["elegir-avatar"], false, "off by default");
    assert.equal(a.f.actual().dardos, true, "the others keep their default (on)");
    a.t.close();
  } finally { await srvA.close(); }
  assert.throws(() => sin.leer(), /ENOENT/, "reading the state writes no file");

  const con = carpeta({ schema: ESQUEMA, "elegir-avatar": true }), srvB = await abrir(con);
  try {
    const b = await llegar(srvB, "beto");
    assert.ok(await espera(() => b.f.actual()["elegir-avatar"] === true), "on from the file");
    await sleep(1100);
    b.f.ponerFuncion("elegir-avatar", false);
    assert.ok(await espera(() => b.f.actual()["elegir-avatar"] === false), "flipped live");
    assert.deepEqual(con.leer(), { schema: ESQUEMA, "elegir-avatar": false }, "and saved in the world's file");
    await sleep(1100);
    b.f.ponerFuncion("elegir-avatar", true);
    assert.ok(await espera(() => b.f.actual()["elegir-avatar"] === true));
    assert.equal(con.leer()["elegir-avatar"], true);
    b.t.close();
  } finally { await srvB.close(); }
});
