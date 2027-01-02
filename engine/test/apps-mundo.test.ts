// A10-M1: an app's script hears the world's cable and changes something in it. The engine's own server on a free port, a real page over a
// real WebSocket, the example app exactly as plantillas/apps and docs/extender/apps.md show it. One test per criterion of the task.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WebSocket } from "ws";
import { fx } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { serverPart, SUCESOS_APP, VERBOS_APP } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { APP_SUCESOS_S, APP_VERBOS_S } from "../packages/server/src/apps-ejecutar.ts";
import { leerApp } from "../packages/server/src/apps.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { startServer } from "../packages/server/src/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { ACCIONES, TIPOS } from "../features/disparadores/feature.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { objetos } from "../features/objetos/feature.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearSonido } from "../features/sonido/server.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { sleep, b64 } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const espera = async (f: () => unknown, que: string) => { for (let i = 0; i < 320 && !(await f()); i++) await sleep(25); assert.ok(await f(), que); };
const DOC = readFileSync("docs/extender/apps.md", "utf8");
const bloque = (nombre: string): string => { const m = new RegExp("```json " + nombre.replace(".", "\\.") + "\\n([\\s\\S]*?)```").exec(DOC); assert.ok(m, `docs/extender/apps.md shows ${nombre}`); return m[1]!; };

const par = generateKeyPairSync("ed25519");
const RAW = par.publicKey.export({ format: "jwk" }).x as string;
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
const pase = (perm: string[]): string => {
  const s = Math.floor(Date.now() / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: "agora-plaza", sub: `p_${"a".repeat(32)}`, org: "org-1", perm, height: 0, roles: [], iat: s - 5, exp: s + 595 };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
};

type Cable = { oye?: unknown; hace?: unknown };
const manifiesto = (id: string, cable: Cable | undefined, eventos: string[] = []) => ({ schema: "numinia-engine/app@1", id, nombre: id, version: "1.0.0", licencia: "AGPL-3.0-only", activos: [], main: "main.ts",
  eventos: eventos.map((e) => ({ id: e, describe: e, anuncio: "silent" })), ...(cable ? { cable } : {}), ficha: { hablado: id, describe: `app de prueba ${id}` } });
const boton = (id: string, evento = "alPulsar") => ({ suceso: "boton", disparador: id, evento });

/** A server with the cable, the things and the sounds; `apps` = { id: [cable, events, main.ts] }. */
async function mundo(o: { apps?: Record<string, [Cable | undefined, string[], string]>; ejemplo?: boolean; disparadores: unknown[]; cosas?: string[] }) {
  const dir = carpeta("apps-mundo-");
  if (o.ejemplo) cpSync("plantillas/apps/bloque-giratorio", join(dir, "bloque-giratorio"), { recursive: true });
  for (const [id, [cable, eventos, main]] of Object.entries(o.apps ?? {})) { mkdirSync(join(dir, id)); writeFileSync(join(dir, id, "app.json"), JSON.stringify(manifiesto(id, cable, eventos))); writeFileSync(join(dir, id, "main.ts"), "declare const app: any;\n" + main); }
  const leido = leerDisparadores({ disparadores: o.disparadores });
  assert.deepEqual(leido.problemas, []);
  const log: string[] = [], acciones: Record<string, unknown>[] = [];
  let api!: ServerApi;
  // the real piece of the things, with its api at hand: the test puts things in the world and watches what the cable orders
  const real = crearObjetos();
  const testigo = serverPart(objetos, (a) => { api = a; a.listen("disparadores", "accion", (m) => { acciones.push({ ...m }); return false; }); real.setup(a); });
  const cable = crearDisparadores({ disparadores: leido.disparadores });
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", apps: dir, biblioteca: null, statsMs: 60_000, log: (l: string) => { log.push(l); }, admin: "codigo-de-admin-de-prueba", pase: { ...PASE_HOY, clave: CLAVE, mundo: "agora-plaza" }, version: "prueba", features: [testigo, cable, crearSonido()] });
  const abiertos: (() => void)[] = [];
  const cosa = (nombre: string) => { for (const k of api.state.keys()) if (api.state.get(k)?.nombre === nombre) return api.state.get(k); return undefined; };
  for (const [i, nombre] of (o.cosas ?? []).entries()) api.state.set(`cosa-${i}`, { nombre, modelo: "farola", x: 1, y: 0, z: 1, oculto: true });
  const entrar = async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/`); ws.binaryType = "arraybuffer";
    let oir: (b: Uint8Array) => void = () => {};
    const d = clienteDisparadores(), ob = clienteObjetos();
    const s = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => { if (ws.readyState === 1) ws.send(b); }, onMessage: (f: (b: Uint8Array) => void) => { oir = f; } }, { identity: { load: () => null, save: () => {} }, features: [...d.parts, ob.part] });
    ws.on("message", (m: ArrayBuffer) => oir(new Uint8Array(m)));
    const reloj = setInterval(() => s.tick(0, 0), 50), fuera = () => { clearInterval(reloj); ws.close(); };
    abiertos.push(fuera);
    await espera(() => s.entity >= 0, "the page is in: " + log.slice(-6).join(" | "));
    await espera(() => s.features.stateOf("disparadores").size > 0, "it sees the cable");
    srv.inst.sim.tf.cols.x[s.entity] = fx(1); srv.inst.sim.tf.cols.z[s.entity] = fx(0); // next to the buttons: the server checks the distance
    return { s, fuera, pulsar: (id: string) => d.disparadores.pulsar(id) };
  };
  const script = async (id: string): Promise<any> => ((await (await fetch(`http://127.0.0.1:${srv.port}/apps`)).json()) as any).apps.find((a: any) => a.id === id)?.script;
  const poner = (id: string, texto: string, cred: string) => fetch(`http://127.0.0.1:${srv.port}/apps/${id}/main.ts`, { method: "PUT", body: texto, headers: { authorization: `Bearer ${cred}` } });
  return { srv, log, acciones, cable, cosa, entrar, script, poner, api, cerrar: async () => { for (const f of abiertos) f(); await srv.close(); } };
}
const BOTON = (id: string, mas: object = {}) => ({ id, nombre: id, tipo: "boton", x: 0, z: 0, receptores: [{ accion: "suena", sonido: "suave" }], ...mas });

test("criteria 1 and 6: somebody presses the button, the documented example shows a thing on their page, and its emit fires the cable", async () => {
  const app = JSON.parse(readFileSync("plantillas/apps/bloque-giratorio/app.json", "utf8"));
  assert.deepEqual(JSON.parse(`{${bloque("app.json")}}`).cable, app.cable, "the document shows the cable of the real example");
  const m = await mundo({ ejemplo: true, disparadores: JSON.parse(bloque("disparadores.json")).disparadores, cosas: ["Luz del bloque"] });
  try {
    const a = await m.entrar();
    const enPagina = () => [...a.s.features.stateOf("objetos").values()].find((v) => v.nombre === "Luz del bloque");
    await espera(() => enPagina()?.oculto === true, "the page starts with it hidden");
    a.pulsar("bloque");
    await espera(() => enPagina()?.oculto === false, "the page sees it: the script answered the press");
    await espera(() => m.acciones.some((x) => x.accion === "suena" && x.disparador === "bloque-suena"), "app.emit(«pulsado») fired the trigger that hears bloque-giratorio.pulsado");
    const s = await m.script("bloque-giratorio");
    assert.deepEqual(s.mundo, { sucesos: 1, verbos: 3, rechazados: 0 });
  } finally { await m.cerrar(); }
});

test("criterion 2: events and verbs come from the cable's catalogue; anything else is refused with how to fix it", async () => {
  for (const s of SUCESOS_APP) assert.ok((TIPOS as readonly string[]).includes(s), s);
  for (const v of VERBOS_APP) assert.ok((ACCIONES as readonly string[]).includes(v), v);
  const lee = (cable: unknown) => { const dir = join(carpeta("apps-lee-"), "x"); mkdirSync(dir); writeFileSync(join(dir, "app.json"), JSON.stringify(manifiesto("x", cable as Cable))); writeFileSync(join(dir, "main.ts"), "1;"); return JSON.stringify(leerApp(dir, "x")); };
  assert.match(lee({ oye: [{ suceso: "chat", disparador: "b", evento: "alOir" }] }), /cable\.oye\[0\]\.suceso.*usa uno de: boton, zona, senal/);
  for (const v of ACCIONES.filter((x) => !(VERBOS_APP as readonly string[]).includes(x))) assert.match(lee({ hace: [v] }), /cable\.hace\[0\].*lista revisada.*muestra, oculta, mueve, suena, explota/, v);
  assert.match(lee({ manda: [] }), /no es un campo de cable/);
  const m = await mundo({ disparadores: [BOTON("b")], cosas: ["Luz"], apps: { x: [{ oye: [boton("b")], hace: ["muestra"] }, [], `app.on("alPulsar", () => { app.emit("sinDeclarar"); app.hacer("oculta", { objeto: "Luz" }); app.hacer("muestra", {}); app.hacer("muestra", { objeto: "Luz", espera: 2 }); });`] } });
  try {
    (await m.entrar()).pulsar("b");
    await espera(async () => (await m.script("x")).mundo.rechazados === 4, "four refusals");
    const dicho = (await m.script("x")).informes.map((i: any) => i.detalle).join("\n");
    for (const r of [/«sinDeclarar».*decláralo/, /«oculta».*añádelo a «cable\.hace»/, /«muestra»: /, /quítala/]) assert.match(dicho, r);
    assert.equal(m.cosa("Luz")?.oculto, true);
  } finally { await m.cerrar(); }
});

test("criterion 3: every door a script must not open stays shut, and it never does more than whoever wrote it", async () => {
  const PROHIBIDOS = [...ACCIONES.filter((x) => !(VERBOS_APP as readonly string[]).includes(x)), "expulsar", "vetar", "rol", "construir", "solo-miembros", "norma", "identidad", "jugadores", "chat", "recargar", "__proto__", "constructor", ""];
  const m = await mundo({
    disparadores: [BOTON("b"), { id: "tp", nombre: "tp", tipo: "senal", senal: "malo.salta", receptores: [{ accion: "teletransporta", x: 30, y: 0, z: 30 }, { accion: "muestra", objeto: "Luz" }] },
      { id: "otra", nombre: "otra", tipo: "senal", senal: "vecina.salta", receptores: [{ accion: "muestra", objeto: "Ajena" }] }],
    cosas: ["Luz", "Ajena"],
    apps: {
      malo: [{ oye: [boton("b", "prueba"), boton("b", "senales")], hace: ["muestra"] }, ["salta"], `const P = ${JSON.stringify(PROHIBIDOS)}; let i = 0;
app.on("prueba", () => { for (const v of P.slice(i, i + 8)) app.hacer(v, { quien: 0, objeto: "Luz", x: 30, y: 0, z: 30, mision: "m", paso: 1, enlace: "https://a.es", aspecto: "a" }); i += 8; });
app.on("senales", () => { app.emit("vecina.salta"); app.emit("salta", { quien: 0 }); });`],
      vecina: [undefined, ["salta"], `app.on("alPulsar", () => app.emit("salta"));`],
    },
  });
  try {
    const a = await m.entrar(), x = () => m.api.position(a.s.entity)!.x;
    const antes = x();
    for (let i = 0; i < Math.ceil(PROHIBIDOS.length / 8); i++) { a.pulsar("b"); await sleep(1100); }
    await espera(async () => (await m.script("malo")).mundo.rechazados >= PROHIBIDOS.length, "every forbidden verb was refused");
    await espera(() => m.cosa("Luz")?.oculto === false, "its own signal did fire the builder's cable");
    assert.ok(Math.abs(x() - antes) < 1, "a signal from a script teleports nobody (nobody = 0 is also somebody's entity)");
    assert.equal(m.cosa("Ajena")?.oculto, true, "it cannot speak with another app's name");
    const hechas = new Set(m.acciones.filter((q) => q.disparador !== "b").map((q) => q.accion)); // «b» = the button's own sound
    assert.deepEqual([...hechas], ["muestra"], "nothing that acts on a person ever left");
    assert.equal((await m.script("vecina")).mundo.sucesos, 0, "the other app was never called");
    // the writer: a pass that may administer but not build cannot give the world a script that acts on it
    const TEXTO = `declare const app: any; app.on("alPulsar", () => app.hacer("muestra", { objeto: "Ajena" }));`;
    assert.equal((await m.poner("malo", TEXTO, pase(["manage-organization"]))).status, 403);
    assert.equal((await m.poner("malo", TEXTO, pase(["build-in-worlds"]))).status, 403);
    assert.equal((await m.poner("vecina", TEXTO, pase(["manage-organization"]))).status, 200, "a script that asks for nothing stays as it was");
    assert.equal((await m.poner("malo", TEXTO, pase(["manage-organization", "build-in-worlds"]))).status, 200);
  } finally { await m.cerrar(); }
});

test("criterion 4: events and verbs per second are capped, a script that answers itself is cut, and the CPU cut still works", async () => {
  const eco = { id: "eco", nombre: "eco", tipo: "senal", senal: "bucle.otra", receptores: [{ accion: "suena", sonido: "suave" }] };
  const m = await mundo({ disparadores: [BOTON("b"), BOTON("c"), BOTON("cpu"), eco, BOTON("t"), { ...eco, id: "eco-t", nombre: "eco-t", senal: "tarde.otra" }], cosas: ["Luz"], apps: {
    bucle: [{ oye: [boton("b"), { suceso: "senal", disparador: "eco", evento: "alPulsar" }] }, ["otra"], `let n = 0; app.on("alPulsar", () => { n++; app.emit("otra"); }); app.on("n", () => n);`],
    tarde: [{ oye: [boton("t"), { suceso: "senal", disparador: "eco-t", evento: "alPulsar" }] }, ["otra"], `let n = 0; app.on("alPulsar", () => { n++; (async () => { for (let i = 0; i < 50; i++) await null; app.emit("otra"); })(); }); app.on("n", () => n);`],
    pide: [{ oye: [boton("c")], hace: ["muestra"] }, [], `app.on("alPulsar", () => { for (let i = 0; i < 40; i++) app.hacer("muestra", { objeto: "Luz" }); });`],
    gasta: [{ oye: [boton("cpu")] }, [], `app.on("alPulsar", () => { for (;;); });`],
  } });
  try {
    const a = await m.entrar();
    a.pulsar("b");
    await espera(async () => /se responde a sí mismo/.test(JSON.stringify((await m.script("bucle")).informes)), "the loop is cut and told");
    await sleep(300);
    const n = await m.srv.apps.lanzar("bucle", "n"); assert.ok(n.ok && n.valor === 4, `four steps and no more: ${JSON.stringify(n)}`);
    a.pulsar("t"); await sleep(1500); // the same loop, but it emits after its handler has already answered
    const tarde = await m.srv.apps.lanzar("tarde", "n"); assert.ok(tarde.ok && tarde.valor === 4, `an async handler is cut too: ${JSON.stringify(tarde)}`);
    a.pulsar("c");
    await espera(async () => (await m.script("pide")).mundo.rechazados === 40 - APP_VERBOS_S, "the rest is dropped and counted");
    assert.equal(m.acciones.filter((x) => x.accion === "muestra").length, APP_VERBOS_S);
    a.pulsar("cpu");
    await espera(async () => (await m.script("gasta")).cortes.cpu === 1, "the CPU budget still cuts");
    // more firings in one second than an app may hear
    for (let i = 0; i < 3 * APP_SUCESOS_S; i++) m.srv.apps.alDisparar({ suceso: "boton", disparador: "c", nombre: "c" }, () => ({ quien: "", alias: "" }), 1);
    await espera(async () => /sucesos en un segundo/.test(JSON.stringify((await m.script("pide")).informes)), "too many events are dropped and told");
    assert.ok((await m.script("pide")).mundo.sucesos <= 1 + APP_SUCESOS_S);
  } finally { await m.cerrar(); }
});

test("criterion 5: a script gets the visible name and an alias that dies with the connection, nothing stable", async () => {
  const m = await mundo({ disparadores: [BOTON("b")], apps: { mira: [{ oye: [boton("b")] }, [], `let v = []; app.on("alPulsar", (d) => { v.push(d); }); app.on("v", () => v);`] } });
  try {
    const vistos = async (): Promise<Record<string, unknown>[]> => { const r = await m.srv.apps.lanzar("mira", "v"); assert.ok(r.ok); return r.valor as Record<string, unknown>[]; };
    const a = await m.entrar(), quien = m.api.who(a.s.entity)!;
    a.pulsar("b"); await espera(async () => (await vistos()).length === 1, "first press");
    a.pulsar("b"); await espera(async () => (await vistos()).length === 2, "second press");
    a.fuera(); await espera(() => m.srv.metrics().conectados === 0, "gone");
    const b = await m.entrar(); b.pulsar("b"); await espera(async () => (await vistos()).length === 3, "a new connection");
    const v = await vistos();
    assert.deepEqual(Object.keys(v[0]!).sort(), ["alias", "disparador", "nombre", "quien", "suceso"]);
    assert.equal(v[0]!.quien, quien.nombre); assert.equal(v[0]!.alias, v[1]!.alias, "the same person while connected");
    assert.notEqual(v[2]!.alias, v[0]!.alias, "a new connection is a new alias");
    if (quien.id) assert.ok(!JSON.stringify(v).includes(quien.id), "never the id");
  } finally { await m.cerrar(); }
});

test("criterion 6: a world with no scripts never gets connected to the cable", async () => {
  const cable = crearDisparadores({ disparadores: [] }); let veces = 0;
  const conectar = cable.apps.conectar; cable.apps.conectar = (f) => { veces++; conectar(f); };
  const vacio = carpeta("apps-vacio-");
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", apps: vacio, biblioteca: null, statsMs: 60_000, log: () => {}, features: [cable] });
  await srv.close();
  assert.equal(veces, 0);
});

test("the QA Range's «Script counter»: its script remembers the presses, and only the third one blasts; the same again on the sixth", async () => {
  const raiz = "plantillas/qa-range/", copia = "tools/plantilla-qa-range-demo/";
  for (const f of ["apps/third-press/app.json", "apps/third-press/main.ts", "aventura/misiones/script-cuenta.json"]) assert.equal(readFileSync(raiz + f, "utf8"), readFileSync(copia + f, "utf8"), f);
  const app = JSON.parse(readFileSync(`${raiz}apps/third-press/app.json`, "utf8"));
  const regla = JSON.parse(readFileSync(`${raiz}entorno/disparadores.json`, "utf8")).disparadores.find((d: { id: string }) => d.id === "script-counter");
  const m = await mundo({ disparadores: [{ ...regla, x: 0, z: 0 }], apps: { "third-press": [app.cable, ["third"], readFileSync(`${raiz}apps/third-press/main.ts`, "utf8").replace(/^declare const app[\s\S]*?^};$/m, "")] } });
  const estallidos = () => m.acciones.filter((x) => x.accion === "explota").length;
  try {
    const a = await m.entrar();
    for (let i = 1; i <= 6; i++) {
      a.pulsar("script-counter");
      await espera(async () => (await m.script("third-press")).mundo.sucesos === i, `the script heard press ${i}`);
      await espera(() => estallidos() === Math.floor(i / 3), `blasts after press ${i}`);
      await sleep(1100); // the button's own cooldown
      assert.equal(estallidos(), Math.floor(i / 3), `no late blast after press ${i}`);
    }
  } finally { await m.cerrar(); }
});
