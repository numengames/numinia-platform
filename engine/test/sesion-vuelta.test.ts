// Sesión («La vuelta»): a person who comes back is the same person standing where the SERVER last had them, with their Reserva, their book of
// adventures and their permissions, in ONE avatar; nobody else gets any of it; a restart keeps who they are and what they own and, for a person who comes back within SITIO_VALE_MS, stands them where the server last had them
// (a plain new tab or a late return gets a spawn point the world authorises); and nothing a returning client says moves it. In-process worlds with the real misiones + inventario, and a real
// server over real sockets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { STEP } from "../packages/sim/src/index.ts";
import * as Inst from "../packages/instance/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
const RECUERDO_TICKS: number = (Inst as unknown as { RECUERDO_TICKS?: number }).RECUERDO_TICKS ?? 6000; // read by name so the file also loads on a base without the window
const SITIO_VALE_MS: number = (Inst as unknown as { SITIO_VALE_MS?: number }).SITIO_VALE_MS ?? 30 * 60 * 1000;
const SITIO_CADA: number = (Inst as unknown as { SITIO_CADA?: number }).SITIO_CADA ?? 200;
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { transporteReconectable } from "../packages/client/src/reconexion.ts";
import { MSG, conReanudar, loopbackPair, webSocketClient, encodeInput } from "../packages/net/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi, FeatureStorage } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { startServer } from "../packages/server/src/server.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente as crearMisionesCliente } from "../features/misiones/client.ts";
import { crearInventario } from "../features/inventario/server.ts";
import { crearCliente as crearInventarioCliente } from "../features/inventario/client.ts";
import { sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const EJEMPLO_DIR = new URL("../aventuras/ejemplo", import.meta.url).pathname;
const leer = lectorAventura(EJEMPLO_DIR);
const EJEMPLO = { misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas") };
const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const hasta = async (f: () => boolean, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error(`timeout waiting for ${f}`); await sleep(15); } };

/** A headless world with the example adventure, misiones and inventario; permission «construir» only for the ids in `constructores`; a probe feature
 * hands out the server api so the test can ask what the server answers for an entity. */
function mundo(opts: { storage?: FeatureStorage; constructores?: Set<string>; aparicion?: { x: number; z: number; radio: number }; reloj?: () => number } = {}) {
  const constructores = opts.constructores ?? new Set<string>();
  let api!: ServerApi;
  const sonda = defineFeature({ id: "sonda", version: 1, describe: "Probe of the Sesión test.", state: { describe: "Nothing.", fields: { n: { kind: "int", min: 0, max: 1 } }, card: { role: "objeto", name: "Sonda {key}" } } });
  const reemplazadas: number[] = [];
  const inst: Instance = new Instance({
    seed: 1, capacity: 32, k: 50, snapshotEvery: 2, identitySign: sign, now: opts.reloj ?? (() => Date.parse("2026-12-21T12:00:00Z")), storage: opts.storage, aparicion: opts.aparicion,
    features: [...crearMisiones({ aventura: EJEMPLO }), crearInventario(), serverPart(sonda, (a) => { api = a; })],
    puede: (who, accion) => accion === "construir" && !!who && constructores.has(who.id),
    reemplazar: (e) => { reemplazadas.push(e); inst.disconnect(e); }, // what the host does: its close removes the avatar
  });
  const pages: Pagina[] = [];
  type Pagina = { s: ClientSession; t: ReturnType<Instance["join"]>; m: ReturnType<typeof crearMisionesCliente>["misiones"]; i: ReturnType<typeof crearInventarioCliente>["inventario"]; k: Keeper; viva: boolean };
  const add = (k: Keeper = keeper(), reanuda = false): Pagina => {
    const [s0, c0] = loopbackPair(); inst.connect(s0, undefined, undefined, undefined, reanuda);
    const t = Object.assign(c0, { server: s0 }) as unknown as ReturnType<Instance["join"]>;
    const mc = crearMisionesCliente(), ic = crearInventarioCliente();
    const s = new ClientSession(t, { features: [...mc.parts, ...ic.parts], identity: k, view: { label() {}, bounce() {} } });
    const p: Pagina = { s, t, m: mc.misiones, i: ic.inventario, k, viva: true };
    pages.push(p); return p;
  };
  const flush = (p: Pagina, lado: "s" | "c") => (lado === "s" ? (p.t as unknown as { server: { flush(): void } }).server.flush() : p.t.flush());
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) if (p.viva) flush(p, "s"); inst.tick(); for (const p of pages) if (p.viva) flush(p, "c"); } };
  /** The network dies and the server notices: that page is gone from the world (its avatar leaves). */
  const corta = (p: Pagina) => { p.viva = false; inst.disconnect(p.s.entity); };
  const pos = (p: Pagina) => ({ x: inst.sim.tf.cols.x[p.s.entity], y: inst.sim.tf.cols.y[p.s.entity], z: inst.sim.tf.cols.z[p.s.entity] });
  /** Setup only: stand a person at a spot (the server's own state; a test has no other way to «walk» 14 m quickly). */
  const place = (p: Pagina, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const completar = (p: Pagina) => {
    place(p, 2, -2); pump(12);
    p.m.hablar("alma"); pump(2); p.m.elegir(1); pump(2); p.m.elegir(1); pump(2); p.m.elegir(1); pump(2);
    place(p, 16, 1); pump(12);
    place(p, 10, 10); pump(12); p.m.hablar("bruno"); pump(2); p.m.elegir(1); pump(2); p.m.elegir(1); pump(2);
    place(p, 4, 15); pump(2); p.m.usar("caja-de-bruno"); pump(2);
  };
  const personas = (id: string) => inst.conns.filter((c) => inst.who(c.entity)?.id === id).length;
  return { inst, pages, add, pump, corta, pos, place, completar, personas, api: () => api, reemplazadas };
}

test("a cut inside the window: the same person, ONE avatar, the spot the server had accepted, their Reserva, book and permission", () => {
  const W = mundo();
  const a = W.add(), otro = W.add(); W.pump(3);
  const id = a.s.who!.id; const kA = a.k;
  assert.equal(W.inst.who(a.s.entity)?.id, id);
  W.completar(a);
  const libroAntes = a.m.libro().map((m) => [m.id, m.estado]), objetosAntes = a.i.lista().map((o) => [o.id, o.clase, o.nombre]);
  assert.deepEqual(libroAntes, [["primeros-pasos", "hecha"]]); assert.equal(objetosAntes.length, 1);
  W.place(a, 31, -23); W.pump(40); // it walks no more: the server keeps the spot every half second
  const donde = W.pos(a);
  W.corta(a);
  assert.equal(W.personas(id), 0, "while the network is down the avatar is gone");
  W.pump(10);
  const b = W.add(kA, true); W.pump(6);
  assert.equal(b.s.who?.id, id, "same identity");
  assert.equal(W.personas(id), 1, "one presence");
  assert.ok(b.s.entity >= 0);
  assert.deepEqual(W.pos(b), donde, "exactly where the server had accepted them");
  assert.deepEqual(b.m.libro().map((m) => [m.id, m.estado]), libroAntes, "same progress");
  assert.deepEqual(b.i.lista().map((o) => [o.id, o.clase, o.nombre]), objetosAntes, "same Reserva");
  assert.equal(otro.s.who?.id !== id && W.personas(otro.s.who!.id), 1, "the other one was never touched");
});

test("a cut the server has not noticed yet (a ghost): the newcomer takes the ghost's accepted spot and the ghost is let go", () => {
  const W = mundo();
  const a = W.add(); W.pump(3); W.place(a, -17, 9); W.pump(40);
  const donde = W.pos(a), id = a.s.who!.id;
  const b = W.add(a.k, true); W.pump(6); // the old connection is still there when the new one says who it is
  assert.equal(b.s.who?.id, id);
  assert.equal(W.personas(id), 1);
  assert.deepEqual(W.reemplazadas, [a.s.entity]);
  assert.deepEqual(W.pos(b), donde);
});

test("a plain new tab (not a reconnection) is a new avatar at a spawn point: only a connection that says it is coming back is put where they were", () => {
  const W = mundo({ aparicion: { x: 100, z: 100, radio: 4 } });
  const a = W.add(); W.pump(3); W.place(a, -17, 9); W.pump(40);
  W.corta(a); W.pump(4);
  const b = W.add(a.k, false); W.pump(6);
  const p = W.pos(b);
  assert.ok(Math.abs(p.x - fx(100)) <= fx(4) && Math.abs(p.z - fx(100)) <= fx(4), "spawn area of the world");
});

test("after the window the spawn point of the world is used, never an old spot", () => {
  const W = mundo({ aparicion: { x: 100, z: 100, radio: 4 } });
  const a = W.add(); W.pump(3); W.place(a, -17, 9); W.pump(40);
  W.corta(a);
  W.pump(RECUERDO_TICKS + 20);
  const b = W.add(a.k, true); W.pump(6);
  const p = W.pos(b);
  assert.ok(Math.abs(p.x - fx(100)) <= fx(4) && Math.abs(p.z - fx(100)) <= fx(4));
});

test("two people with different permissions: nobody gets the other's permission, Reserva or progress; a third who reuses the alias inherits nothing", () => {
  // permission «construir» only for A: the server answers by identity, so it follows the person to the new entity and never to another
  const cons = new Set<string>();
  const W2 = mundo({ constructores: cons });
  const a = W2.add(), b = W2.add(); W2.pump(3);
  cons.add(a.s.who!.id);
  assert.equal(W2.api().puede(a.s.entity, "construir"), true);
  assert.equal(W2.api().puede(b.s.entity, "construir"), false);
  W2.completar(a); W2.pump(2);
  assert.equal(a.i.lista().length, 1); assert.equal(b.i.lista().length, 0); assert.deepEqual(b.m.libro().filter((m) => m.estado === "hecha"), []);
  W2.corta(a); W2.corta(b); W2.pump(4);
  // they come back in the other order: each is their own person
  const b2 = W2.add(b.k, true), a2 = W2.add(a.k, true); W2.pump(6);
  assert.equal(W2.api().puede(a2.s.entity, "construir"), true);
  assert.equal(W2.api().puede(b2.s.entity, "construir"), false);
  assert.equal(a2.i.lista().length, 1); assert.equal(b2.i.lista().length, 0);
  assert.deepEqual(b2.m.libro().filter((m) => m.estado === "hecha"), []);
  // a third who has «the same name» (a new browser: no token) is a new guest with nothing; one who forges A's alias gets a new guest too
  const c = W2.add(keeper(), true); W2.pump(6);
  assert.notEqual(c.s.who?.id, a.s.who?.id);
  assert.equal(W2.api().puede(c.s.entity, "construir"), false);
  assert.equal(c.i.lista().length, 0); assert.deepEqual(c.m.libro().filter((m) => m.estado === "hecha"), []);
  const falso = keeper(); falso.token = a.k.token!.replace(/.{4}$/, "0000");
  const d = W2.add(falso, true); W2.pump(6);
  assert.notEqual(d.s.who?.id, a.s.who?.id);
  assert.equal(d.i.lista().length, 0); assert.equal(W2.api().puede(d.s.entity, "construir"), false);
  assert.equal(W2.personas(a.s.who!.id), 1, "and A is still one person");
});

test("a returning client cannot move itself: forged inputs and unknown messages shift it by at most one step per input", () => {
  const W = mundo();
  const a = W.add(); W.pump(3); W.place(a, 5, 5); W.pump(40);
  W.corta(a);
  const b = W.add(a.k, true); W.pump(6);
  const antes = W.pos(b);
  const raw = (b.t as unknown as { send(x: Uint8Array, f?: boolean): void });
  const falso = new Uint8Array(20); falso[0] = 77; new DataView(falso.buffer).setFloat32(1, 99999, true); new DataView(falso.buffer).setFloat32(5, 99999, true); // «my position is 99999»
  raw.send(falso, true);
  const largo = new Uint8Array(13); largo[0] = MSG.INPUT; largo.fill(0x7f, 1); raw.send(largo, true); // an INPUT that is too long
  raw.send(encodeInput(1, 127, 127, 0), true); // legitimate full stick, one input
  W.pump(1);
  const despues = W.pos(b);
  const d = Math.max(Math.abs(despues.x - antes.x), Math.abs(despues.z - antes.z));
  assert.ok(d > 0, "the legitimate input did arrive");
  assert.ok(d <= STEP * 2, `moved ${d}, one step is ${STEP}`);
  assert.ok(Math.abs(despues.x) < fx(100) && Math.abs(despues.z) < fx(100), "never anywhere near what the client claimed");
});

test("a restart (same world folder): the same person, the same Reserva and book, and the spot the server last had; only a returning connection inside the window gets it", async () => {
  const dir = carpeta("sesion-reinicio-"), area = { x: 60, z: -60, radio: 5 };
  let ahora = Date.parse("2026-12-21T12:00:00Z");
  const s1 = new FileStorage(dir);
  const W1 = mundo({ storage: s1, aparicion: area, reloj: () => ahora });
  const a = W1.add(); W1.pump(3); W1.completar(a); W1.place(a, 12, 12); W1.pump(40);
  const id = a.s.who!.id, libro = a.m.libro().map((m) => [m.id, m.estado]), lista = a.i.lista().map((o) => [o.id, o.clase, o.nombre]), donde = W1.pos(a);
  assert.equal(lista.length, 1);
  W1.inst.guardarSitios(); // what the server does when it is told to stop
  await s1.flush();
  const arranca = (reloj: () => number) => mundo({ storage: new FileStorage(dir), aparicion: area, reloj });
  const enArea = (p: { x: number; z: number }) => Math.abs(p.x - fx(60)) <= fx(5) && Math.abs(p.z - fx(-60)) <= fx(5);
  const W2 = arranca(() => ahora + 60_000);
  const b = W2.add(a.k, true); W2.pump(6);
  assert.equal(b.s.who?.id, id, "the identity lives outside the world folder's zip: a signed token the browser keeps");
  assert.deepEqual(b.m.libro().map((m) => [m.id, m.estado]), libro);
  assert.deepEqual(b.i.lista().map((o) => [o.id, o.clase, o.nombre]), lista);
  assert.deepEqual(W2.pos(b), donde, "exactly the spot the first server had accepted");
  assert.equal(W2.personas(id), 1);
  // a plain new tab is a new avatar at the spawn area, and so is a return after the window
  const W3 = arranca(() => ahora + 60_000), c = W3.add(a.k, false); W3.pump(6);
  assert.ok(enArea(W3.pos(c)), "a plain new tab appears in the spawn area");
  const W4 = arranca(() => ahora + SITIO_VALE_MS + 1000), d = W4.add(a.k, true); W4.pump(6);
  assert.ok(enArea(W4.pos(d)), "after the window: the spawn area");
  assert.equal(d.s.who?.id, id);
});

test("a crash before the spot reached the storage: the person comes back at the spawn area, never anywhere a client said", async () => {
  const dir = carpeta("sesion-caida-"), area = { x: 60, z: -60, radio: 5 };
  const W1 = mundo({ storage: new FileStorage(dir), aparicion: area });
  const a = W1.add(); W1.pump(3); W1.place(a, 12, 12); W1.pump(40); // no cut, no stop, fewer ticks than SITIO_CADA: nothing was written
  const W2 = mundo({ storage: new FileStorage(dir), aparicion: area }), b = W2.add(a.k, true); W2.pump(6);
  const p = W2.pos(b);
  assert.ok(Math.abs(p.x - fx(60)) <= fx(5) && Math.abs(p.z - fx(-60)) <= fx(5));
});

test("while connected the spot is written every SITIO_CADA ticks, only if it moved SITIO_MIN_M, and a hostile file never moves anyone", async () => {
  const dir = carpeta("sesion-cadencia-"), area = { x: 60, z: -60, radio: 5 };
  const s1 = new FileStorage(dir);
  const W1 = mundo({ storage: s1, aparicion: area });
  const a = W1.add(); W1.pump(3); W1.place(a, 12, 12); W1.pump(SITIO_CADA * 2 + 20);
  const donde = W1.pos(a); await s1.flush();
  const escritas = () => readFileSync(join(dir, "sesion.jsonl"), "utf8").split("\n").filter(Boolean).length;
  const n = escritas(); assert.ok(n >= 1, "written without any cut or stop");
  W1.pump(SITIO_CADA * 3); await s1.flush(); assert.equal(escritas(), n, "standing still writes nothing more");
  const W2 = mundo({ storage: new FileStorage(dir), aparicion: area }), b = W2.add(a.k, true); W2.pump(6);
  assert.deepEqual(W2.pos(b), donde, "a crash after the write: the same spot");
  // a file that says nonsense (not integers, a time from the future, no time) is dropped and moves nobody
  const id = a.s.who!.id;
  writeFileSync(join(dir, "sesion.jsonl"), [{ x: 1.5, y: 0, z: 0, t: Date.parse("2026-12-21T12:00:00Z") }, { x: 0, y: 0, z: 0, t: 9e15 }, { x: 0, y: 0, z: 0 }, "x"].map((v) => JSON.stringify({ op: "k", key: id, value: v })).join("\n") + "\n");
  const W3 = mundo({ storage: new FileStorage(dir), aparicion: area }), c = W3.add(a.k, true); W3.pump(6);
  const q = W3.pos(c);
  assert.ok(Math.abs(q.x - fx(60)) <= fx(5) && Math.abs(q.z - fx(-60)) <= fx(5), "the spawn area");
});

test("over a real server: cut and come back, the world restarts; one avatar each time, same person, same Reserva and book, the accepted spot after the cut, the same spot after the restart", async () => {
  const guardado = process.env.MOTOR_SECRET; process.env.MOTOR_SECRET = "una-clave-de-prueba-muy-larga-sesion-0123456789";
  const dir = carpeta("sesion-real-"), area = { x: 40, z: 40, radio: 3 };
  const arranca = (port: number) => startServer({ port, host: "127.0.0.1", log: () => {}, statsMs: 60_000, datos: dir, aventura: EJEMPLO_DIR, aparicion: area, features: [...crearMisiones({ aventura: EJEMPLO }), crearInventario()], motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  const crudos: ReturnType<typeof webSocketClient>[] = [];
  let srv: Awaited<ReturnType<typeof arranca>> | undefined; let yoPagina: { t: { close(): void } } | undefined;
  try {
    srv = await arranca(0); const port = srv.port; const url = `ws://127.0.0.1:${port}/ws`; const k = keeper();
    const pagina = () => {
      const t = transporteReconectable((reanuda) => { const w = webSocketClient(reanuda ? conReanudar(url) : url); crudos.push(w); return w; }, { base: 20, tope: 100, maximo: 60 });
      const mc = crearMisionesCliente(), ic = crearInventarioCliente();
      const s = new ClientSession(t, { features: [...mc.parts, ...ic.parts], identity: k, view: { label() {}, bounce() {} } });
      return { t, s, m: mc.misiones, i: ic.inventario };
    };
    const yo = (yoPagina = pagina());
    await hasta(() => !!yo.s.who && yo.s.entity >= 0);
    const id = yo.s.who!.id;
    const sim = () => srv!.inst.sim;
    const poner = (x: number, z: number) => { sim().tf.cols.x[yo.s.entity] = fx(x); sim().tf.cols.z[yo.s.entity] = fx(z); };
    const paso = () => sleep(120);
    // the example adventure, over the real sockets
    poner(2, -2); await paso(); yo.m.hablar("alma"); await paso(); yo.m.elegir(1); await paso(); yo.m.elegir(1); await paso(); yo.m.elegir(1); await paso();
    poner(16, 1); await paso(); await paso(); poner(10, 10); await paso(); await paso(); yo.m.hablar("bruno"); await paso(); yo.m.elegir(1); await paso(); yo.m.elegir(1); await paso();
    poner(4, 15); await paso(); yo.m.usar("caja-de-bruno"); await paso(); await paso();
    await hasta(() => yo.i.lista().length === 1);
    const libro = yo.m.libro().map((m) => [m.id, m.estado]), lista = yo.i.lista().map((o) => [o.id, o.clase, o.nombre]);
    poner(-30, 22); await sleep(900); // the server keeps the spot every half second
    const entidadAntes = yo.s.entity, donde = { x: sim().tf.cols.x[entidadAntes], z: sim().tf.cols.z[entidadAntes] };
    crudos.at(-1)!.close(); // the network is cut
    // the page's own state (`estado`, `entity`, `who`) still describes the OLD socket until the new one is heard, and `conectados` counts a socket before it is identified:
    // wait for what the test asserts, the server holding exactly one identified connection of this person, and that one the reconnection
    const una = () => srv!.inst.conns.length === 1 && srv!.inst.conns[0].reanuda === true && srv!.inst.who(srv!.inst.conns[0].entity)?.id === id;
    await hasta(() => crudos.length >= 2 && una());
    await hasta(() => yo.t.estado === "conectada" && yo.s.entity === srv!.inst.conns[0].entity && !!yo.s.who);
    assert.equal(yo.s.who!.id, id);
    assert.equal(srv!.inst.conns.filter((c) => srv!.inst.who(c.entity)?.id === id).length, 1, "one presence");
    assert.deepEqual({ x: sim().tf.cols.x[yo.s.entity], z: sim().tf.cols.z[yo.s.entity] }, donde, "where the server had accepted them");
    await hasta(() => yo.i.lista().length === 1);
    assert.deepEqual(yo.i.lista().map((o) => [o.id, o.clase, o.nombre]), lista); assert.deepEqual(yo.m.libro().map((m) => [m.id, m.estado]), libro);
    await sleep(300);
    // the server goes away and comes back on the same folder
    await srv.close(); srv = undefined; await hasta(() => yo.t.estado !== "conectada");
    srv = await arranca(port);
    const antes = crudos.length;
    await hasta(() => crudos.length > antes && yo.t.estado === "conectada" && yo.s.entity >= 0 && !!yo.s.who && srv!.inst.conns.length === 1 && srv!.inst.who(srv!.inst.conns[0].entity)?.id === id, 8000);
    assert.equal(yo.s.who!.id, id, "the same person after the restart");
    await hasta(() => yo.i.lista().length === 1);
    assert.deepEqual(yo.i.lista().map((o) => [o.id, o.clase, o.nombre]), lista, "the Reserva survived the restart");
    assert.deepEqual(yo.m.libro().map((m) => [m.id, m.estado]), libro, "so did the book");
    assert.equal(srv.inst.conns.length, 1);
    const q = { x: srv.inst.sim.tf.cols.x[yo.s.entity], z: srv.inst.sim.tf.cols.z[yo.s.entity] };
    assert.deepEqual(q, donde, "after a restart: the spot the first server had accepted, not the spawn area");
  } finally {
    yoPagina?.t.close(); for (const w of crudos) { try { w.close(); } catch { /* already closed */ } } // a failure is a failure in seconds, never a hang on an open socket or server
    await srv?.close();
 if (guardado === undefined) delete process.env.MOTOR_SECRET; else process.env.MOTOR_SECRET = guardado; }
});
