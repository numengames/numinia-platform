// A07-M11D — an AI acting on someone's request uploads, takes off and stops a screen only if the person may too. These three are decided by the
// host itself, not by a feature: they ask the same question every feature asks (ServerRuntime.puede: the roles AND the features' limits).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitir, emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { PANTALLA_VP8, webSocketClient } from "../packages/net/src/index.ts";
import { MODO_PIE, MODO_VOLANDO, getMotionExtra } from "../packages/sim/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { startServer } from "../packages/server/src/server.ts";
import { Subidas } from "../packages/server/src/subidas.ts";
import type { Activos } from "../packages/server/src/activos.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";
import { crearVuelo, NO_SE_VUELA } from "../features/vuelo/server.ts";
import { sha } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const SECRETO = "una-clave-de-invitados-larga", guests = signer(SECRETO), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-12-08T12:00:00Z");
const CADUCADO = /Ese encargo ya terminó/, AUSENTE = /No te encuentro cerca/, SIN_CONSTRUIR = /Tú no puedes construir/;
const BLOQUE = new Uint8Array(readFileSync(new URL("../activos/casa/bloque.glb", import.meta.url)));
const tmp = () => carpeta("subida-encargo-");
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id.startsWith("ia-")) api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });

/** Ana (a person), Lia (an inhabitant AI) and Blas (somebody else); `no` = «<id> <permission>» taken away. */
function mundo(vuelo: "nadie" | "constructores" | "todos" = "constructores") {
  const no = new Set<string>();
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: () => {}, identitySign: guests, now: () => NOW, vuelo,
    features: [crearObjetos(), crearVuelo(), rolesFalso], agentes: { sign: agents, nombre: (id) => id }, activo: () => true, puede: (w, accion) => !no.has(`${w?.id} ${accion}`) });
  const pumps = new Set<() => void>(), motivos = new Map<ClientSession, string[]>();
  const oir = (s: ClientSession) => { const m: string[] = []; motivos.set(s, m); s.features.tap((_f, e, x) => { if (/rechazado/i.test(e)) m.push(String(x.motivo)); }); };
  const persona = () => {
    const t = inst.join(0); let k: string | null = null;
    const s = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } } }), paso = () => { t.flush(); s.tick(0, 0); };
    oir(s); pumps.add(paso);
    return { s, salir: () => { pumps.delete(paso); inst.disconnect(s.entity); } };
  };
  const pump = (n = 24) => { for (let i = 0; i < n; i++) { for (const p of pumps) p(); inst.tick(); } };
  const cerca = (e: number) => { inst.sim.tf.cols.x[e] = fx(0); inst.sim.tf.cols.z[e] = fx(0); };
  const ana = persona(), blas = persona();
  const lt = inst.join(0), lia = new Cuerpo(lt, emitirAgente(agents, "lia", today(NOW)));
  oir(lia.s); pumps.add(() => { lt.flush(); lia.paso(); });
  pump(); for (const e of [ana.s.entity, blas.s.entity, lia.entidad]) cerca(e); pump();
  /** Send it; what the server refused ("" = nothing). */
  const pide = (s: ClientSession, pieza: string, verbo: string, m: Record<string, unknown>) => {
    const o = motivos.get(s)!, antes = o.length, r = s.features.send(pieza, verbo, m as never);
    assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`);
    pump(24); return o.slice(antes).join(" | ");
  };
  const encargar = () => assert.equal(pide(lia.s, "objetos", "encargo", { por: ana.s.entity, tope: 5 }), "", "the request opened");
  const volar = (s: ClientSession, activa = true) => pide(s, "vuelo", "volar", { activa });
  const modo = (e: number) => getMotionExtra(inst.sim, e).modo;
  /** Somebody else takes the seat the person left. */
  const relevar = () => {
    const plaza = ana.s.entity; ana.salir(); pump(4);
    let otra = persona(); pump();
    for (let i = 0; i < 20 && otra.s.entity !== plaza; i++) { otra = persona(); pump(); }
    assert.equal(otra.s.entity, plaza, "the same seat"); cerca(plaza); pump(4);
  };
  return { inst, no, pump, pide, encargar, volar, modo, relevar, ana, blas, lia, idAna: ana.s.who!.id };
}
type Mundo = ReturnType<typeof mundo>;

/** The uploads door over a real socket. An AI has no upload token of its own (the last test), so `quien` names Lia here. */
async function puertaSubidas(m: Mundo) {
  const dir = tmp();
  const subidas = new Subidas({ dir, activos: { buscar: () => null, olvidarTrazo: () => {} } as unknown as Activos,
    quien: () => ({ who: m.inst.conns.find((c) => c.entity === m.lia.entidad)!.who!, entity: m.lia.entidad }), puede: (_w, e) => m.inst.features.puede(e, "construir") });
  const srv = createServer((req, res) => subidas.atender(req.method ?? "", req.url ?? "", req, res));
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const port = (srv.address() as AddressInfo).port;
  /** PUT the block; `aMedias` runs when the server has the first half. */
  const subir = (aMedias?: () => void) => new Promise<number>((ok, ko) => {
    const q = request({ host: "127.0.0.1", port, path: `/a/${sha(BLOQUE)}.glb`, method: "PUT", headers: { authorization: "Bearer x", "content-length": BLOQUE.length } }, (r) => { r.resume(); r.on("end", () => ok(r.statusCode ?? 0)); });
    q.on("error", ko);
    if (!aMedias) return void q.end(BLOQUE);
    srv.once("request", (req) => req.once("data", () => { aMedias(); q.end(BLOQUE.subarray(800)); }));
    q.write(BLOQUE.subarray(0, 800));
  });
  return { subir, guardado: () => readdirSync(dir), cerrar: () => new Promise((ok) => { srv.close(ok); srv.closeAllConnections(); }) };
}

test("A07-M11D 1: an upload during a request needs both permissions; expired, person gone or replaced = refused with nothing on disk, also half way", async () => {
  const casos: [string, (m: Mundo) => void][] = [
    ["the person may not", (m) => m.no.add(`${m.idAna} construir`)],
    ["the AI may not", (m) => m.no.add("ia-lia construir")],
    ["expired", (m) => m.pump(ENCARGO_TICKS + 5)],
    ["the person left", (m) => { m.ana.salir(); m.pump(4); }],
    ["somebody else in the seat", (m) => m.relevar()],
  ];
  for (const [nombre, estropea] of casos) for (const aMedias of [false, true]) {
    const m = mundo(), p = await puertaSubidas(m);
    try {
      m.encargar();
      if (!aMedias) estropea(m);
      assert.equal(await p.subir(aMedias ? () => estropea(m) : undefined), 403, `${nombre}${aMedias ? ", half way" : ""}`);
      assert.deepEqual(p.guardado(), [], nombre);
    } finally { await p.cerrar(); }
  }
  const m = mundo(), p = await puertaSubidas(m);
  try { m.encargar(); assert.equal(await p.subir(), 201, "both may"); } finally { await p.cerrar(); }
});

test("A07-M11D 2: taking off in a «constructores» world needs both permissions, and the refusal says why", () => {
  const casos: [RegExp, (m: Mundo) => void][] = [
    [SIN_CONSTRUIR, (m) => m.no.add(`${m.idAna} construir`)],
    [new RegExp(NO_SE_VUELA.slice(0, 27)), (m) => m.no.add("ia-lia construir")],
    [CADUCADO, (m) => m.pump(ENCARGO_TICKS + 5)],
    [AUSENTE, (m) => { m.ana.salir(); m.pump(4); }],
    [AUSENTE, (m) => m.relevar()],
  ];
  for (const [motivo, estropea] of casos) {
    const m = mundo(); m.encargar(); estropea(m);
    assert.match(m.volar(m.lia.s), motivo);
    assert.equal(m.modo(m.lia.entidad), MODO_PIE, String(motivo));
  }
  const m = mundo(); m.encargar();
  assert.equal(m.volar(m.lia.s), ""); assert.equal(m.modo(m.lia.entidad), MODO_VOLANDO, "both may");
});

test("A07-M11D 2: stopping somebody else's screen needs «dirigir» or «mandar» of both", () => {
  /** Blas places a screen and shows his on it; Lia, on Ana's request, asks to stop it: is it still on? */
  const sigue = (prepara: (m: Mundo) => void): boolean => {
    const m = mundo();
    assert.equal(m.pide(m.blas.s, "objetos", "colocar", { modelo: "a".repeat(64), tipo: "video", ext: "mp4", nombre: "Pantalla", x: 1, y: 0, z: 1 }), "");
    const key = [...m.inst.features.allState()].find(([k, v]) => k.startsWith("objetos:") && v.tipo === "video")![0].slice(8);
    assert.ok(m.blas.s.pantallaEmpezar(key, PANTALLA_VP8, 640, 360)); m.pump(4);
    assert.equal(m.inst.pantallasVivas.vivas().length, 1, "sharing");
    m.encargar(); prepara(m);
    assert.equal(m.inst.pantallasVivas.vivas().length, 1, "still sharing before the stop");
    assert.ok(m.lia.s.pantallaParar(key)); m.pump(4);
    return m.inst.pantallasVivas.vivas().length === 1;
  };
  const quita = (...q: string[]) => (m: Mundo) => { for (const x of q) m.no.add(x.replace("ana", m.idAna)); };
  const casos: [boolean, (m: Mundo) => void, string][] = [
    [false, () => {}, "both may"],
    [false, quita("ia-lia mandar", "ana mandar"), "«dirigir» of both"],
    [false, quita("ia-lia dirigir", "ana dirigir"), "«mandar» of both"],
    [true, quita("ana dirigir", "ana mandar"), "the person may not"],
    [true, quita("ia-lia dirigir", "ia-lia mandar"), "the AI may not"],
    [true, (m) => m.pump(ENCARGO_TICKS + 5), "expired"],
    [true, (m) => { m.ana.salir(); m.pump(4); }, "the person left"],
    [true, (m) => m.relevar(), "somebody else in the seat"],
  ];
  for (const [viva, prepara, nombre] of casos) assert.equal(sigue(prepara), viva, nombre);
});

test("A07-M11D 3: an AI already flying when the request stops holding always lands, and does not take off again", () => {
  for (const estropea of [(m: Mundo) => m.pump(ENCARGO_TICKS + 5), (m: Mundo) => { m.ana.salir(); m.pump(4); }, (m: Mundo) => m.no.add(`${m.idAna} construir`), (m: Mundo) => m.no.add("ia-lia construir")]) {
    const m = mundo(); m.encargar();
    assert.equal(m.volar(m.lia.s), ""); assert.equal(m.modo(m.lia.entidad), MODO_VOLANDO);
    estropea(m);
    assert.equal(m.modo(m.lia.entidad), MODO_VOLANDO, "nobody drops it");
    assert.equal(m.volar(m.lia.s, false), "", "landing is not refused");
    assert.equal(m.modo(m.lia.entidad), MODO_PIE);
    assert.match(m.volar(m.lia.s), /./); assert.equal(m.modo(m.lia.entidad), MODO_PIE);
  }
});

test("A07-M11D 4: a granted flight, a «todos» world, a person and an AI with no request are as before", async () => {
  const caduca = (m: Mundo) => { m.encargar(); m.no.add(`${m.idAna} construir`); m.pump(ENCARGO_TICKS + 5); };
  const mochila = mundo("nadie"); caduca(mochila); mochila.inst.concederVuelo(mochila.lia.entidad);
  assert.equal(mochila.volar(mochila.lia.s), ""); assert.equal(mochila.modo(mochila.lia.entidad), MODO_VOLANDO, "granted by a feature");
  const todos = mundo("todos"); caduca(todos);
  assert.equal(todos.volar(todos.lia.s), ""); assert.equal(todos.modo(todos.lia.entidad), MODO_VOLANDO, "a «todos» world");
  const m = mundo(), p = await puertaSubidas(m); m.no.add(`${m.idAna} construir`);
  try {
    assert.equal(m.volar(m.lia.s), ""); assert.equal(m.modo(m.lia.entidad), MODO_VOLANDO, "no request: its own permission");
    assert.equal(await p.subir(), 201);
  } finally { await p.cerrar(); }
  assert.equal(m.volar(m.ana.s), NO_SE_VUELA); assert.equal(m.modo(m.ana.s.entity), MODO_PIE, "a person who may not");
  assert.equal(m.volar(m.blas.s), ""); assert.equal(m.modo(m.blas.s.entity), MODO_VOLANDO, "a person who may");
});

test("A07-M11D 1, the running server: the uploads ask the features' limits for whoever is connected; an AI's ticket is no upload token", async () => {
  let limite: string | null = null;
  const pieza = serverPart(defineFeature({ id: "limite", version: 1, describe: "a limit" }), (api: ServerApi) => { api.limitar(() => limite); });
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]); // not in the house library
  const dir = tmp(), billete = emitir(guests, "abcdefgh2345", today());
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, construir: "todos", subidas: dir, features: [pieza], log: () => {} });
  const subir = async (token: string) => { const r = await fetch(`http://127.0.0.1:${srv.port}/a/${sha(png)}.png`, { method: "PUT", body: png as BodyInit, headers: { authorization: `Bearer ${token}` } }); await r.arrayBuffer(); return r.status; };
  const ws = webSocketClient(`ws://127.0.0.1:${srv.port}`); new ClientSession(ws, { identity: { load: () => billete, save: () => {} } });
  try {
    for (let i = 0; i < 500 && !srv.inst.conns.some((c) => c.who?.id === "abcdefgh2345"); i++) await new Promise((ok) => setTimeout(ok, 10));
    assert.ok(srv.inst.conns.some((c) => c.who?.id === "abcdefgh2345"), "connected");
    assert.equal(await subir(emitirAgente(agents, "lia", today())), 401);
    limite = "no"; assert.equal(await subir(billete), 403);
    assert.deepEqual(readdirSync(dir), [], "not one byte");
    limite = null; assert.equal(await subir(billete), 201);
  } finally { ws.close(); await srv.close(); }
});
