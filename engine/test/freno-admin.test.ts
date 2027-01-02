// A05-M9: the brake on wrong administration codes counts per origin address, not for the whole world (/mundo, /apps, /dueño).
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { WebSocket } from "ws";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearCliente } from "../features/chat/client.ts";
import chatServer from "../features/chat/server.ts";
import { startServer } from "../packages/server/src/server.ts";
import { crearAppsHttp } from "../packages/server/src/apps-http.ts";
import { CopiaMundo, FALLOS_MAX, FALLOS_VENTANA_MS } from "../packages/server/src/mundo-zip.ts";
import { crearFreno } from "../packages/server/src/freno.ts";
import { presentado } from "./presentarse.ts";
import { keeper } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-de-administracion-largo", MALO = "codigo-que-no-es-el-bueno";
const A = "198.51.100.4", B = "198.51.100.5";
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A request and its answer without a socket, so the socket's address can be a public one. */
function pedir(atender: (m: string, p: string, q: IncomingMessage, r: ServerResponse) => boolean, method: string, path: string, o: { remota: string; xff?: string; codigo?: string }) {
  const req = Object.assign(new EventEmitter(), {
    headers: { ...(o.codigo ? { authorization: `Bearer ${o.codigo}` } : {}), ...(o.xff ? { "x-forwarded-for": o.xff } : {}) },
    socket: { remoteAddress: o.remota }, setEncoding: () => {}, destroy: () => {},
  });
  const out = { status: 0 };
  const res = { writeHead: (s: number) => { out.status = s; }, end: () => {}, once: () => {} };
  atender(method, path, req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { req, out };
}

function datosDePrueba(): string {
  const datos = join(carpeta("freno-"), "datos");
  mkdirSync(datos);
  writeFileSync(join(datos, "objetos.jsonl"), '{"op":"s","key":"o1","value":{"x":1}}\n');
  return datos;
}
const todoElTexto = (dir: string): string => readdirSync(dir).map((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? todoElTexto(p) : readFileSync(p, "utf8");
}).join("\n");

test("freno /mundo: wrong codes from one address brake that address only; nothing about addresses is logged or saved", async () => {
  const datos = datosDePrueba(), log: string[] = [];
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", statsMs: 60_000, datos, admin: ADMIN, log: (l) => log.push(l) });
  const pide = (desde: string, codigo: string) => fetch(`http://127.0.0.1:${srv.port}/mundo/estado`, { headers: { authorization: `Bearer ${codigo}`, "x-forwarded-for": desde } });
  try {
    for (let i = 0; i < FALLOS_MAX; i++) assert.equal((await pide(A, MALO)).status, 401);
    assert.equal((await pide(B, ADMIN)).status, 200, "the administrator elsewhere is not locked out");
    assert.equal((await pide(A, ADMIN)).status, 429, "the address that failed waits");
    assert.equal((await pide(`${B}, ${A}`, ADMIN)).status, 429, "only the entry the proxy wrote counts");
  } finally { await srv.close(); }
  for (const texto of [log.join("\n"), todoElTexto(join(datos, ".."))]) assert.ok(!texto.includes(A) && !texto.includes(B));
});

test("freno /mundo: the brake lasts the published window; a forged header from an untrusted socket changes nothing", () => {
  const reloj = { ms: 1_000_000 };
  const copia = new CopiaMundo({ datos: datosDePrueba(), subidas: null, admin: ADMIN, version: "t", vaciar: async () => {}, apagar: async () => {}, reiniciar: () => {}, ahora: () => reloj.ms });
  const pide = (codigo: string, xff: string, remota = "203.0.113.9") => pedir((...a) => copia.atender(...a), "GET", "/mundo/estado", { remota, xff, codigo }).out.status;
  for (let i = 0; i < FALLOS_MAX; i++) assert.equal(pide(MALO, `10.0.0.${i}`), 401);
  assert.equal(pide(ADMIN, "10.0.1.1"), 429, "a new header is still the same socket");
  assert.equal(pide(ADMIN, "10.0.1.1", "203.0.113.10"), 200);
  reloj.ms += FALLOS_VENTANA_MS - 1;
  assert.equal(pide(ADMIN, "10.0.1.1"), 429);
  reloj.ms += 1;
  assert.equal(pide(ADMIN, "10.0.1.1"), 200);
});

test("freno /mundo: a trusted proxy off this machine tells the addresses apart", () => {
  const copia = new CopiaMundo({ datos: datosDePrueba(), subidas: null, admin: ADMIN, proxyConfiable: true, version: "t", vaciar: async () => {}, apagar: async () => {}, reiniciar: () => {} });
  const pide = (codigo: string, xff: string) => pedir((...a) => copia.atender(...a), "GET", "/mundo/estado", { remota: "172.18.0.1", xff, codigo }).out.status;
  for (let i = 0; i < FALLOS_MAX; i++) assert.equal(pide(MALO, A), 401);
  assert.equal(pide(ADMIN, A), 429);
  assert.equal(pide(ADMIN, B), 200);
});

test("freno /mundo: the page's form cannot slip extra guesses in by holding the bodies back", () => {
  const copia = new CopiaMundo({ datos: datosDePrueba(), subidas: null, admin: ADMIN, version: "t", vaciar: async () => {}, apagar: async () => {}, reiniciar: () => {} });
  const abiertas = Array.from({ length: FALLOS_MAX + 5 }, () => pedir((...a) => copia.atender(...a), "POST", "/mundo/zip", { remota: "203.0.113.9" }));
  for (const x of abiertas) { x.req.emit("data", `codigo=${MALO}`); x.req.emit("end"); }
  assert.deepEqual(abiertas.map((x) => x.out.status), [...Array(FALLOS_MAX).fill(401), ...Array(5).fill(429)]);
});

test("freno /apps: per address, for the window, and a forged header does not skip it", () => {
  const reloj = { ms: 1_000_000 }, log: string[] = [];
  const apps = crearAppsHttp({ origenesPanel: ["https://numinia.com"], pase: null, admin: ADMIN, ahora: () => reloj.ms, log: (l) => log.push(l), ejecutor: () => ({ tiene: () => false }) as never });
  // 404 = past the door (there is no such app)
  const pide = (codigo: string, remota: string, xff?: string) => pedir(apps.atender, "GET", "/apps/x/main.ts", { remota, codigo, xff }).out.status;
  for (let i = 0; i < FALLOS_MAX; i++) assert.equal(pide(MALO, A, `10.0.0.${i}`), 401);
  assert.equal(pide(ADMIN, B), 404);
  assert.equal(pide(ADMIN, A, "10.0.1.1"), 429);
  reloj.ms += FALLOS_VENTANA_MS;
  assert.equal(pide(ADMIN, A), 404);
  assert.ok(!log.join("\n").includes(A));
});

test("freno: one count for the three doors — a wrong code at /mundo and /apps brakes /dueño from that address too", async () => {
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", statsMs: 60_000, datos: datosDePrueba(), admin: ADMIN, log: () => {} });
  const pide = async (ruta: string, desde: string, codigo: string) => (await fetch(`http://127.0.0.1:${srv.port}${ruta}`, { headers: { authorization: `Bearer ${codigo}`, "x-forwarded-for": desde } })).status;
  try {
    assert.equal(await pide("/mundo/estado", A, MALO), 401);
    assert.equal(await pide("/apps/x/main.ts", A, MALO), 401);
    assert.equal(await pide("/mundo/estado", A, MALO), 401);
    assert.equal(await pide("/apps/x/main.ts", A, ADMIN), 429);
    assert.equal(await pide("/mundo/estado", A, ADMIN), 429);
    assert.equal(await pide("/mundo/estado", B, ADMIN), 200);
  } finally { await srv.close(); }
});

test("freno: the table is bounded and filling it frees nobody already braked", () => {
  const f = crearFreno(3, 1000, 8);
  for (let i = 0; i < 3; i++) f.fallo("atacante", 0);
  for (let i = 0; i < 5000; i++) f.fallo(`10.${i >> 8}.${i & 255}.1`, 1);
  assert.equal(f.direcciones(), 8);
  assert.ok(f.espera("atacante", 2) > 0);
  // every slot braked: a new address is not stored, and is not refused either
  const g = crearFreno(1, 1000, 2);
  g.fallo("a", 0); g.fallo("b", 0); g.fallo("c", 0);
  assert.equal(g.direcciones(), 2);
  assert.ok(g.espera("a", 1) > 0 && g.espera("b", 1) > 0);
  assert.equal(g.espera("c", 1), 0);
  g.fallo("c", 1000);
  assert.ok(g.espera("c", 1001) > 0, "expired slots are reused");
});

/** The page end of a socket (the server's wsTransport cuts frames as big as the welcome). */
const transporte = (ws: WebSocket) => ({ sentBytes: 0, send: (b: Uint8Array) => { if (ws.readyState === 1) ws.send(b); }, onMessage: (f: (b: Uint8Array) => void) => { ws.on("message", (d: Buffer, binario: boolean) => { if (binario) f(new Uint8Array(d)); }); } });

test("freno /dueño: reconnecting or taking a new identity from the same address does not restart the count; another address is free", async () => {
  const log: string[] = [];
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", statsMs: 60_000, admin: ADMIN, features: [chatServer], log: (l) => log.push(l) });
  const entrar = async (desde: string) => {
    const ws = presentado(new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { headers: { "x-forwarded-for": desde } }));
    const c = crearCliente(Date.now);
    new ClientSession(transporte(ws), { features: [c.part], identity: keeper(), view: { label() {}, bounce() {} } });
    for (let i = 0; i < 200 && c.chat.decir("hola").ok === false; i++) await pausa(20);
    await pausa(1100);
    const decir = async (texto: string) => {
      const n = c.chat.lineas.length;
      assert.deepEqual(c.chat.decir(texto), { ok: true });
      for (let i = 0; i < 100 && !c.chat.lineas.slice(n).some((l) => l.tipo === "aviso"); i++) await pausa(20);
      await pausa(1100); // the chat's pace
      return c.chat.lineas.slice(n).filter((l) => l.tipo === "aviso").at(-1)?.texto ?? "";
    };
    return { decir, salir: async () => { ws.close(); await pausa(100); } };
  };
  try {
    for (let i = 0; i < 3; i++) { // one wrong try per connection, each with a new identity
      const x = await entrar(A);
      assert.match(await x.decir(`/dueño ${MALO}`), /no es el código/);
      await x.salir();
    }
    const otra = await entrar(A);
    assert.match(await otra.decir(`/dueño ${ADMIN}`), /Demasiados intentos/);
    const dueno = await entrar(B);
    assert.match(await dueno.decir(`/dueño ${ADMIN}`), /Ya eres dueño/);
    await otra.salir(); await dueno.salir();
  } finally { await srv.close(); }
  assert.ok(!log.join("\n").includes(A) && !log.join("\n").includes(B));
});
