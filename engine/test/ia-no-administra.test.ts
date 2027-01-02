// A07-M12 — switching the conditions of entry (`normas`) is for people, and no AI pass manages a world over HTTP. Every way an AI reaches a
// switch is tried: the order, undo/redo, a cable, an inhabitant on someone's request, the MCP bridge; and every HTTP door that takes a pass.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { startServer } from "../packages/server/src/server.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { razon } from "../packages/agent/src/recibo.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import { listarVerbos } from "../packages/agent/src/catalogo-ia.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import { CLAVE_ERROR } from "../packages/agent/src/errores.ts";
import { buildCatalog, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../packages/feature/src/index.ts";
import { ACCIONES } from "../features/disparadores/feature.ts";
import { crearDisparadores } from "../features/disparadores/server.ts";
import { crearFunciones, NORMAS_PERSONAS } from "../features/funciones/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import chatServer from "../features/chat/server.ts";
import partes from "../features/servidor.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { b64, hasta } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id.startsWith("ia-")) api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });

/** Ana (a person) and Lia (an inhabitant AI): the world lets both do everything, so only the new rule can refuse. */
function mundo() {
  let normas = true;
  const funciones = crearFunciones();
  funciones.enlace.conectar({ normas: { fija: false, activa: () => normas, poner: (si) => { normas = si; } }, presentes: ["dardos"] });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: () => {}, identitySign: guests, now: () => NOW,
    features: [crearObjetos(), crearDisparadores({ disparadores: [] }), funciones, rolesFalso], agentes: { sign: agents, nombre: (id) => id }, puede: () => true });
  const pasos: (() => void)[] = [], motivos = new Map<ClientSession, string[]>();
  const oir = (s: ClientSession) => { const l: string[] = []; motivos.set(s, l); s.features.tap((_f, e, m) => { if (e === "rechazado") l.push(String(m.motivo)); }); };
  const t = inst.join(0); let k: string | null = null;
  const ana = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } } });
  oir(ana); pasos.push(() => { t.flush(); ana.tick(0, 0); });
  const lt = inst.join(0), lia = new Cuerpo(lt, emitirAgente(agents, "lia", today(NOW)));
  oir(lia.s); pasos.push(() => { lt.flush(); lia.paso(); });
  const pump = (n = 24) => { for (let i = 0; i < n; i++) { for (const p of pasos) p(); inst.tick(); } };
  pump();
  for (const e of [ana.entity, lia.entidad]) { inst.sim.tf.cols.x[e] = fx(0); inst.sim.tf.cols.z[e] = fx(0); }
  pump();
  /** Send it; what the server answered as a refusal ("" = none). */
  const pide = (s: ClientSession, pieza: string, verbo: string, m: Record<string, unknown> = {}): string => {
    const l = motivos.get(s)!, antes = l.length, r = s.features.send(pieza, verbo, m as never);
    assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`);
    pump();
    return l.slice(antes).join(" | ");
  };
  const dardos = () => (ana.features.stateOf("funciones").get("dardos") as { activa: boolean }).activa;
  return { ana, lia: lia.s, pide, normas: () => normas, dardos, encargar: () => assert.equal(pide(lia.s, "objetos", "encargo", { por: ana.entity, tope: 5 }), "") };
}

test("A07-M12 1: an AI that may build is refused `normas`, on and off, with and without a request; undo, redo and cables do not get round it", () => {
  const m = mundo();
  for (const conEncargo of [false, true]) {
    if (conEncargo) m.encargar();
    for (const activa of [false, true]) {
      assert.equal(m.pide(m.lia, "funciones", "poner", { funcion: "normas", activa }), NORMAS_PERSONAS, `request ${conEncargo}, ${activa}`);
      assert.equal(m.normas(), true);
    }
    // a person's change is not the AI's to take back or to do again
    assert.equal(m.pide(m.ana, "funciones", "poner", { funcion: "normas", activa: false }), "");
    assert.equal(m.normas(), false);
    assert.notEqual(m.pide(m.lia, "objetos", "deshacer"), "");
    assert.equal(m.normas(), false, "undo");
    assert.equal(m.pide(m.ana, "objetos", "deshacer"), "");
    assert.equal(m.normas(), true);
    assert.notEqual(m.pide(m.lia, "objetos", "rehacer"), "");
    assert.equal(m.normas(), true, "redo");
    // a cable: no receiver switches a function, and one made up by hand is refused
    const cable = { disparador: "tres", nombre: "tres", tipo: "boton", x: 2, y: 0, z: 0, radio: 2, frase: "E: pulsar", senal: "", cooldown: 0, unSoloUso: false, invisible: false };
    for (const accion of ["poner", "funciones.poner", "enciende", "apaga"]) {
      assert.ok(!(ACCIONES as readonly string[]).includes(accion));
      assert.notEqual(m.pide(m.lia, "disparadores", "crearDisparador", { ...cable, receptores: JSON.stringify([{ accion, funcion: "normas", activa: false }]) }), "", accion);
      assert.equal(m.ana.features.stateOf("disparadores").has("tres"), false);
    }
    assert.equal(m.normas(), true);
  }
  assert.ok(Buffer.byteLength(NORMAS_PERSONAS) <= 150, "it arrives whole");
  assert.match(razon(NORMAS_PERSONAS, "es"), /solo las enciende o apaga una persona/);
  assert.match(razon(NORMAS_PERSONAS, "en"), /^only a person can switch the conditions of entry/);
});

test("A07-M12 2: a person who may build still switches `normas`; the AI still switches the other functions, and undoes them", () => {
  const m = mundo();
  assert.equal(m.pide(m.ana, "funciones", "poner", { funcion: "normas", activa: false }), ""); assert.equal(m.normas(), false);
  assert.equal(m.pide(m.ana, "funciones", "poner", { funcion: "normas", activa: true }), ""); assert.equal(m.normas(), true);
  for (const conEncargo of [false, true]) {
    if (conEncargo) m.encargar();
    assert.equal(m.pide(m.lia, "funciones", "poner", { funcion: "dardos", activa: false }), ""); assert.equal(m.dardos(), false);
    assert.equal(m.pide(m.lia, "objetos", "deshacer"), ""); assert.equal(m.dardos(), true);
  }
});

const par = generateKeyPairSync("ed25519");
const RAW = par.publicKey.export({ format: "jwk" }).x as string;
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
function pase(o: Record<string, unknown>): string {
  const s = Math.floor(Date.now() / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: "agora-plaza", sub: `p_${"a".repeat(32)}`, org: "org-1", perm: ["enter-worlds", "manage-organization"], height: 0, roles: [], iat: s - 5, exp: s + 595, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}

test("A07-M12 3: every HTTP door that takes a pass answers 403 to an AI's, awake or asleep, whatever it lists; a person's goes through", async () => {
  // no door checks a pass by itself: outside pase.ts only the shared function and the WebSocket's roles call verificarPase
  const src = "packages/server/src", llaman = (que: string) => readdirSync(src).filter((f) => f.endsWith(".ts") && f !== "pase.ts" && readFileSync(join(src, f), "utf8").includes(que)).sort();
  assert.deepEqual(llaman("verificarPase("), ["pase-http.ts", "roles-pases.ts"]);
  assert.deepEqual(llaman("= paseDeGestion("), ["agentes-http.ts", "apps-http.ts", "funciones-http.ts", "habitantes-http.ts"], "a new door: add its routes below");
  const raiz = carpeta("ia-no-administra-"), aventura = join(raiz, "aventura"), apps = join(raiz, "apps");
  mkdirSync(aventura); mkdirSync(join(apps, "luz"), { recursive: true });
  writeFileSync(join(apps, "luz", "app.json"), JSON.stringify({ schema: "numinia-engine/app@1", id: "luz", nombre: "luz", version: "1.0.0", licencia: "AGPL-3.0-only", activos: [], main: "main.ts", ficha: { hablado: "luz", describe: "app de prueba" } }));
  writeFileSync(join(apps, "luz", "main.ts"), "// nada\n");
  const clave = leerClave(RAW); assert.ok(clave.ok);
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos(), crearFunciones()], aventura, apps, biblioteca: null, admin: "codigo-de-administracion-largo", secret: "una-clave-de-prueba-larga",
    pase: { ...PASE_HOY, clave: clave.value, mundo: "agora-plaza" }, recargarHabitantes: () => {}, log: () => {}, version: "prueba" });
  try {
    const rutas = [["GET", "/funciones"], ["POST", "/funciones"], ["GET", "/habitantes"], ["POST", "/habitantes"], ["DELETE", "/habitantes/uno"], ["GET", "/agentes"], ["POST", "/agentes"], ["DELETE", "/agentes/uno"],
      ["GET", "/apps/luz/main.ts"], ["PUT", "/apps/luz/main.ts"], ["POST", "/apps/luz/recargar"]] as const;
    const pedir = async (method: string, ruta: string, token: string) => {
      const r = await fetch(`http://127.0.0.1:${srv.port}${ruta}`, { method, headers: { authorization: `Bearer ${token}` }, body: method === "POST" || method === "PUT" ? "{}" : undefined });
      return { status: r.status, texto: await r.text() };
    };
    const persona = pase({});
    for (const [method, ruta] of rutas) {
      for (const state of ["activa", "dormida"]) for (const height of [0, Number.MAX_VALUE]) {
        const r = await pedir(method, ruta, pase({ kind: "agent", state, sub: `a_${"ab".repeat(16)}`, name: "Ada", height }));
        assert.equal(r.status, 403, `${method} ${ruta} ${state}: ${r.texto}`);
        assert.equal(JSON.parse(r.texto).error, "solo-personas", `${method} ${ruta} ${state}`);
      }
      const p = await pedir(method, ruta, persona);
      assert.ok(p.status !== 401 && p.status !== 403, `${method} ${ruta} for a person: ${p.status} ${p.texto}`);
    }
  } finally { await srv.close(); }
});

test("A07-M12 4: the AI's catalog says `normas` is for people only; the bridge does not send it, and the server refuses it anyway", async () => {
  const catalogo = buildCatalog(partes.map((f) => f.feature)).catalog;
  const linea = listarVerbos(catalogo, { pieza: catalogo.features.find((f) => f.id === "funciones")!, permisos: new Map<string, Msg>(), construir: true }).split("\n").find((l) => l.startsWith("- funciones.poner"))!;
  assert.match(linea, /«normas» NO ES PARA TI: .*solo para personas/);
  assert.doesNotMatch(linea, /confirmar/);
  assert.equal(catalogo.features.find((f) => f.id === "funciones")!.intents.find((e) => e.name === "poner")!.confirm, undefined);

  const aventura = join(carpeta("ia-normas-"), "aventura");
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519"), privada = clavePrivada(privateKey.export({ type: "pkcs8", format: "pem" }) as string);
  writeFileSync(join(aventura, "agentes", "jefa.json"), JSON.stringify({ formato: "agente@1", id: "jefa", nombre: "jefa", responsable: "Prueba", rol: "administracion", clave: `ed25519:${publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url")}` }));
  writeFileSync(join(aventura, "condiciones.json"), JSON.stringify({ formato: "condiciones@1", capas: [{ capa: "casa", version: "1", puntos: [{ id: "uso", titulo: "uso", texto: "texto uso", obligatorio: true, tipo: "norma" }] }] }));
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos(), crearFunciones()], aventura, admin: "codigo-de-prueba", secret: "una-clave-de-prueba-larga", log: () => {}, version: "prueba" });
  const puente = new PuenteMundo({ url: `ws://127.0.0.1:${srv.port}/ws`, id: "jefa", firmar: (b) => firmarBillete({ ...b, privada }), mas: herramientasVerbos, log: () => {} });
  try {
    puente.arrancar();
    await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro());
    const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => puente.herramientas(), log: () => {} });
    const activa = () => (new Map<string, Msg>(srv.inst.features.allState()).get("funciones:normas") as { activa: boolean } | undefined)?.activa;
    assert.equal(activa(), false, "this world has the switch, off");
    const r = ((await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "hacer", arguments: { pieza: "funciones", verbo: "poner", campos: { funcion: "normas", activa: true }, confirmar: true } } })) as any).result;
    assert.equal(r._meta?.[CLAVE_ERROR]?.codigo, "RESERVADO", r.content[0].text);
    assert.match(r.content[0].text, /solo para personas/);
    const oidos: string[] = [];
    puente.cuerpo!.s.features.tap((f, e, m) => { if (f === "funciones" && e === "rechazado") oidos.push(String(m.motivo)); });
    puente.cuerpo!.hacer("funciones", "poner", { funcion: "normas", activa: true }); // an old bridge, or one written by somebody else
    await hasta(() => oidos.length);
    assert.deepEqual(oidos, [NORMAS_PERSONAS]);
    assert.equal(activa(), false);
  } finally { puente.parar?.(); await srv.close(); }
});
