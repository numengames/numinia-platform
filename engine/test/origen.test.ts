// A05-M4: dropping the guest token drops neither a ban, a silence nor an upload quota; who already had an identity there is untouched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearClaveOrigen, crearCuenta, crearHerencia, HERENCIA_MIN, motivoIdentidades } from "../packages/server/src/origen.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearCliente } from "../features/chat/client.ts";
import chatServer from "../features/chat/server.ts";
import type { FeatureStorage, StorageOp } from "../packages/feature/src/index.ts";
import partes from "../features/servidor.ts";
import { sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-inventado-de-prueba", CASA = "198.51.100.7", OTRA = "198.51.100.8";
const hasta = async (f: () => boolean, que: string) => { for (let i = 0; i < 200; i++) { if (f()) return; await sleep(25); } assert.fail(`nunca: ${que}`); };

async function arrancar(extra: object = {}) {
  const raiz = carpeta("origen-"), log: string[] = [];
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", statsMs: 600_000, log: (l: string) => { log.push(l); }, secret: "secreto-inventado-de-prueba", construir: "todos", version: "prueba",
    datos: join(raiz, "datos"), subidas: join(raiz, "activos"), sesiones: join(raiz, "sesiones"), admin: ADMIN, optimizar: false, features: partes, ...extra } as never);
  return { srv, raiz, log, base: `http://127.0.0.1:${srv.port}` };
}
/** A page from an address (none = a local socket with no forwarded address); `token` = the identity it kept. */
async function cliente(base: string, ip: string | null, token = "") {
  const ws = new WebSocket(`${base.replace("http", "ws")}/ws`, { headers: ip ? { "x-forwarded-for": ip } : {} }); ws.binaryType = "nodebuffer";
  let cb: (b: Uint8Array) => void = () => {}, puesto = false; const antes: Uint8Array[] = [];
  const c = { ws, s: null as unknown as ClientSession, token, cierre: 0, motivo: "", avisos: [] as string[], oido: [] as string[] };
  ws.on("message", (d: Buffer) => { const b = new Uint8Array(d); if (puesto) cb(b); else antes.push(b); });
  ws.on("close", (code, r) => { c.cierre = code; c.motivo = String(r); }); ws.on("error", () => {});
  await new Promise<void>((ok) => ws.once("open", () => ok()));
  const t = { sentBytes: 0, send: (b: Uint8Array) => { if (ws.readyState === 1) ws.send(b); }, onMessage: (f: typeof cb) => { cb = f; puesto = true; for (const b of antes.splice(0)) f(b); } };
  c.s = new ClientSession(t as never, { identity: { load: () => c.token, save: (x: string) => { c.token = x; } } });
  c.s.features.tap(((f: string, e: string, m: { texto?: string }) => { if (f === "chat" && m.texto) (e === "aviso" ? c.avisos : c.oido).push(m.texto); }) as never);
  await hasta(() => !!c.s.who || c.cierre !== 0, "entrar");
  return c;
}
type C = Awaited<ReturnType<typeof cliente>>;
const decir = (c: C, texto: string) => c.s.features.send("chat", texto.startsWith("/") ? "decir" : "decirZona", { texto });
const subir = async (base: string, token: string, n: number, ip: string | null) => {
  const glb = readFileSync("activos/casa/bloque.glb"), len = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + len).toString()); j.nodes[0].name = `prueba ${n}`;
  const t = Buffer.from(JSON.stringify(j)), jb = Buffer.alloc(Math.ceil(t.length / 4) * 4, 0x20); t.copy(jb);
  const b = Buffer.concat([glb.subarray(0, 20), jb, glb.subarray(20 + len)]); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(jb.length, 12);
  const r = await fetch(`${base}/a/${createHash("sha256").update(b).digest("hex")}.glb`, { method: "PUT", headers: { authorization: `Bearer ${token}`, ...(ip ? { "x-forwarded-for": ip } : {}) }, body: b });
  return { status: r.status, bytes: b.length, error: (await r.json() as { error?: string }).error ?? "" };
};
const ficheros = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? ficheros(p) : [p]; });

test("a ban follows whoever comes back without a token; the class behind the same address, another network and a pardon do not suffer it", async () => {
  const { srv, raiz, log, base } = await arrancar();
  try {
    const duena = await cliente(base, OTRA), malo = await cliente(base, CASA), clase = await cliente(base, CASA);
    decir(duena, `/dueño ${ADMIN}`); await hasta(() => duena.avisos.some((x) => /Ya eres dueño/.test(x)), "dueña");
    const nombre = malo.s.who!.nombre;
    decir(duena, `/vetar ${nombre} insultos`); await hasta(() => malo.cierre === 4003, "vetado fuera");
    const vuelve = await cliente(base, CASA); await hasta(() => vuelve.cierre === 4003, "sin billete, fuera");
    const aviso = vuelve.avisos.join("\n");
    assert.match(aviso, /de tu misma red.*60 min.*moderación.*on your network.*60 min.*moderator/s); assert.ok(!aviso.includes("insultos") && !aviso.includes("…"), "whole, and it does not tell why");
    assert.ok(vuelve.token, "the refused page did get a token");
    const otraVez = await cliente(base, CASA, vuelve.token); await hasta(() => otraVez.cierre === 4003, "con ese billete, tampoco");
    assert.equal((await subir(base, vuelve.token, 1, CASA)).status, 403, "nor does it upload");
    clase.ws.close(); await hasta(() => clase.cierre !== 0, "la clase sale");
    const deClase = await cliente(base, CASA, clase.token), lejos = await cliente(base, OTRA), local = await cliente(base, null);
    await sleep(300);
    assert.deepEqual([deClase.cierre, lejos.cierre, local.cierre, duena.cierre], [0, 0, 0, 0]);
    decir(duena, `/perdonar ${nombre}`); await hasta(() => duena.avisos.some((x) => /puede volver a entrar/.test(x)), "perdonado");
    const nuevo = await cliente(base, CASA), antes = await cliente(base, CASA, vuelve.token); await sleep(300);
    assert.deepEqual([nuevo.cierre, antes.cierre], [0, 0], "a pardon reaches the heirs");
    const publico = (await Promise.all(["/metrics", "/metrics.prom", "/status"].map(async (r) => (await fetch(base + r)).text()))).join("\n");
    await srv.close();
    const todo = [publico, log.join("\n"), ...ficheros(raiz).map((f) => readFileSync(f, "latin1"))].join("\n");
    assert.ok(ficheros(raiz).length > 0 && !todo.includes("198.51.100"), "the address is nowhere");
  } finally { await srv.close().catch(() => {}); }
});

test("a silence follows too, and lifting it frees the heir", async () => {
  const { srv, base } = await arrancar();
  try {
    const duena = await cliente(base, OTRA), ruido = await cliente(base, CASA);
    decir(duena, `/dueño ${ADMIN}`); await hasta(() => duena.avisos.some((x) => /Ya eres dueño/.test(x)), "dueña");
    decir(duena, `/silenciar ${ruido.s.who!.nombre} 5`); await hasta(() => ruido.avisos.some((x) => /silenciado 5 min/.test(x)), "callado");
    ruido.ws.close(); const vuelve = await cliente(base, CASA);
    await hasta(() => vuelve.avisos.some((x) => /silencio 5 min.*muted for 5 min/.test(x)), "se le dice");
    decir(vuelve, "sigo aquí"); await hasta(() => vuelve.avisos.some((x) => /nadie te lee/.test(x)), "no se publica");
    assert.ok(!duena.oido.includes("sigo aquí"));
    decir(duena, `/hablar ${vuelve.s.who!.nombre}`); await hasta(() => vuelve.avisos.some((x) => /devuelto la palabra/.test(x)), "liberado");
    await sleep(1100); decir(vuelve, "gracias"); await hasta(() => duena.oido.includes("gracias"), "se le lee");
  } finally { await srv.close(); }
});

test("uploads: 5 new identities share the address's cap; a local socket, another address and somebody with a role do not", async () => {
  const uno = readFileSync("activos/casa/bloque.glb").length;
  const { srv, base } = await arrancar({ subir: { porDireccionMB: (uno * 3.5) / 1024 / 1024 } });
  try {
    const r: number[] = []; let error = "";
    for (let i = 0; i < 5; i++) { const x = await subir(base, (await cliente(base, CASA)).token, i, CASA); r.push(x.status); error = x.error || error; }
    assert.deepEqual(r, [201, 201, 201, 507, 507]); assert.match(error, /Desde tu red.*Your network/s);
    assert.equal((await subir(base, (await cliente(base, OTRA)).token, 10, OTRA)).status, 201);
    for (let i = 20; i < 25; i++) assert.equal((await subir(base, (await cliente(base, null)).token, i, null)).status, 201, "local: no cap");
    const duena = await cliente(base, CASA); decir(duena, `/dueño ${ADMIN}`); await hasta(() => duena.avisos.some((x) => /Ya eres dueño/.test(x)), "dueña");
    assert.equal((await subir(base, duena.token, 30, CASA)).status, 201);
  } finally { await srv.close(); }
});

test("new identities per minute: past the cap 4006 with the reason; a kept token, another address and a local socket come in; a class fits", async () => {
  const { srv, base } = await arrancar({ identidadesIpMin: 3 });
  try {
    const dentro = [await cliente(base, CASA), await cliente(base, CASA), await cliente(base, CASA)];
    const sobra = await cliente(base, CASA);
    assert.equal(sobra.cierre, 4006); assert.equal(sobra.motivo, motivoIdentidades(3)); assert.equal(sobra.token, "", "it was given no identity");
    const vuelve = await cliente(base, CASA, dentro[0]!.token), otra = await cliente(base, OTRA), locales = await Promise.all(Array.from({ length: 5 }, () => cliente(base, null)));
    assert.deepEqual([vuelve.cierre, otra.cierre, ...locales.map((c) => c.cierre)], [0, 0, 0, 0, 0, 0, 0]);
  } finally { await srv.close(); }
  const aula = await arrancar({ maxConexionesIp: 100 });
  try {
    const todos = await Promise.all(Array.from({ length: 40 }, () => cliente(aula.base, CASA)));
    assert.ok(todos.every((c) => c.cierre === 0 && c.s.who), "40 at once from one address");
  } finally { await aula.srv.close(); }
  assert.ok(Buffer.byteLength(motivoIdentidades(10_000)) <= 123, "a close reason holds 123 bytes");
});

test("the key of the address reaches neither the store nor the log, and the window ends", () => {
  const CLAVE = "clave-de-direccion-inventada", log: string[] = [], guardado: string[] = [], cerradas: number[] = [];
  let ms = Date.parse("2026-12-23T12:00:00Z");
  const storage: FeatureStorage = { load: () => null, record: (_f: string, _v: number, op: StorageOp) => { guardado.push(JSON.stringify(op)); } } as FeatureStorage;
  const sign = signer("una-clave-de-prueba-larga");
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, ahora: () => ms, log: (l) => log.push(l), origen: () => CLAVE, nacida: (e) => inst.nacida(e), cerrar: (e) => { cerradas.push(e); inst.disconnect(e); } });
  const inst: Instance = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, roles.part], log: (l) => log.push(l), identitySign: sign, storage, reloj: () => ms, puede: (w, a) => roles.puede(w, a) });
  const gente: { t: ReturnType<Instance["join"]>; s: ClientSession; chat: ReturnType<typeof crearCliente>["chat"] }[] = [];
  const pump = () => { for (let k = 0; k < 24; k++) { for (const c of gente) c.t.flush(); inst.tick(); for (const c of gente) c.t.flush(); ms += 50; } };
  const entrar = (i: number) => { const t = inst.join(i), c = crearCliente(() => ms); let tk: string | null = null; const x = { t, s: new ClientSession(t, { features: [c.part], identity: { load: () => tk, save: (y) => { tk = y; } } }), chat: c.chat }; gente.push(x); pump(); return x; };
  const a = entrar(0), b = entrar(1);
  a.chat.decir(`/dueño ${ADMIN}`); pump();
  a.chat.decir(`/vetar ${inst.who(b.s.entity)!.nombre} prueba`); pump();
  assert.equal(cerradas.length, 1);
  entrar(2); assert.equal(cerradas.length, 2, "inside the window: out");
  ms += HERENCIA_MIN * 60_000; entrar(3); assert.equal(cerradas.length, 2, "past it: in");
  assert.ok(guardado.some((x) => x.includes("veto:")), "control: the ban itself is stored");
  assert.ok(![...guardado, ...log].some((x) => x.includes(CLAVE)));
});

test("memory: the maps have a cap and forget by time; a local socket (null) is never remembered; the key changes at each start", () => {
  const MIN = 60_000, h = crearHerencia(60 * MIN, 3);
  h.sancionar(null, "fuera", "x", Infinity, 0); h.nacer("n0", null, 0);
  for (let i = 0; i < 10; i++) h.sancionar(`o${i}`, "fuera", `m${i}`, Infinity, i);
  for (let i = 0; i < 10; i++) h.nacer(`n${i}`, "o9", 20);
  assert.deepEqual(h.recuerda(), { origenes: 3, identidades: 3 });
  assert.equal(h.hasta("n9", "fuera", 30), 60 * MIN + 9); assert.equal(h.hasta("n9", "silencio", 30), 0);
  h.sancionar("otro", "fuera", "z", Infinity, 61 * MIN);
  assert.deepEqual(h.recuerda(), { origenes: 1, identidades: 0 });
  const c = crearCuenta(2, MIN, 3);
  assert.deepEqual([c.sumar("a", 2, 0), c.sumar("a", 1, 1), c.sumar(null, 99, 1), c.sumar("a", 1, MIN)], [true, false, true, true]);
  c.devolver("a", 1); assert.equal(c.sumar("a", 2, MIN), true);
  for (let i = 0; i < 10; i++) c.sumar(`b${i}`, 1, MIN);
  assert.equal(c.origenes(), 3);
  assert.ok(crearCuenta(0, MIN).sumar("a", 1e9, 0), "0 = no cap");
  const k = crearClaveOrigen();
  assert.equal(k(null), null); assert.equal(k(CASA), k(CASA)); assert.notEqual(k(CASA), k(OTRA)); assert.notEqual(k(CASA), crearClaveOrigen()(CASA)); assert.ok(!k(CASA)!.includes("198"));
});
