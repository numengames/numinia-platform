// A world on this PC is not readable by any page open in the browser, and what the server cannot guess (its public name, a proxy in front) it says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { crearPuerta } from "../packages/server/src/puerta.ts";
import { crearAvisoProxy } from "../packages/server/src/tope-ip.ts";
import { firmarBillete, nuevaPareja, clavePrivada } from "../packages/agent/src/llave.ts";
// @ts-ignore: plain JavaScript configuration
import { origenHaciaServidor } from "../apps/plaza/vite.config.mjs";
import { carpeta } from "./util/tmp.ts";

type Caso = { origin?: string; host?: string };
const cabeceras = (c: Caso) => ({ ...(c.origin !== undefined ? { origin: c.origin } : {}), ...(c.host ? { host: c.host } : {}) });
const ws = (port: number, c: Caso) => new Promise<number>((ok) => {
  const w = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: cabeceras(c) });
  w.on("open", () => { ok(101); w.terminate(); }); w.on("unexpected-response", (_q, r) => { ok(r.statusCode ?? 0); r.resume(); }); w.on("error", () => ok(0));
});
const status = (port: number, c: Caso) => new Promise<{ code: number; cors: unknown; body: string }>((ok, mal) => {
  request({ host: "127.0.0.1", port, path: "/status", headers: cabeceras(c) }, (r) => { let b = ""; r.on("data", (d) => (b += d)); r.on("end", () => ok({ code: r.statusCode ?? 0, cors: r.headers["access-control-allow-origin"], body: b })); }).on("error", mal).end();
});
const arrancar = (o: Record<string, unknown>) => startServer({ port: 0, host: "127.0.0.1", sesiones: null, version: "prueba", log: () => {}, statsMs: 60_000, ...o } as never);
const espejo = () => ({ zonas: ["Tarea privada"] });

test("1: mirror on + loopback, embed on or off: only a local Host with its own, null or absent Origin", async () => {
  for (const activo of [undefined, false, true]) {
    const srv = await arrancar({ espejo, ...(activo === undefined ? {} : { embed: { activo: () => activo, atender: () => false } }) });
    try {
      const p = srv.port;
      for (const c of [{}, { origin: "null" }, { origin: `http://127.0.0.1:${p}` }, { host: `localhost:${p}`, origin: `http://localhost:${p}` }]) {
        assert.equal(await ws(p, c), 101, JSON.stringify(c)); assert.equal((await status(p, c)).code, 200, JSON.stringify(c));
      }
      for (const c of [{ origin: "http://evil.example" }, { origin: "http://127.0.0.1:1" }, { host: `evil.example:${p}`, origin: `http://evil.example:${p}` }, { host: `evil.example:${p}` }]) {
        assert.equal(await ws(p, c), 403, JSON.stringify(c));
        const r = await status(p, c); assert.equal(r.code, 403); assert.equal(r.cors, undefined); assert.doesNotMatch(r.body, /privada/);
      }
    } finally { await srv.close(); }
  }
  const seis = await arrancar({ espejo, host: "::1" }).catch(() => null); // a machine without IPv6 skips this one
  if (seis) try { assert.equal((await fetch(`http://[::1]:${seis.port}/status`, { headers: { origin: "http://evil.example" } })).status, 403); } finally { await seis.close(); }
});

test("2: no mirror = as before; the home-network page is presented as the world's own, a foreign one is not", async () => {
  const srv = await arrancar({ espejo: () => null });
  try {
    const c = { origin: "https://otra.example", host: "mundo.example" };
    assert.equal(await ws(srv.port, c), 101); const r = await status(srv.port, c); assert.equal(r.code, 200); assert.equal(r.cors, "*");
  } finally { await srv.close(); }
  const D = "http://127.0.0.1:8790";
  assert.equal(origenHaciaServidor("https://192.168.1.20:5173", "192.168.1.20:5173", D), D);
  for (const [o, h] of [["https://evil.example", "192.168.1.20:5173"], ["https://evil.example:5173", "evil.example:5173"], [undefined, "192.168.1.20:5173"]]) assert.equal(origenHaciaServidor(o, h, D), o);
});

test("3: without MOTOR_DOMINIO a ticket over a non-local Host is refused and the reason names the variable; a local one enters", () => {
  const k = nuevaPareja(), privada = clavePrivada(k.privadaPem)!, dir = carpeta("local-"), log: string[] = [];
  mkdirSync(join(dir, "agentes"));
  writeFileSync(join(dir, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: k.publica }));
  const P = crearPuerta({ aventura: dir, log: (l) => log.push(l) }); P.leer();
  const entra = (host: string) => P.verificar(firmarBillete({ id: "hermes", privada, mundo: host, ahora: Date.now() }), host);
  assert.equal(entra("malo.test"), null); assert.match(log.at(-1) ?? "", /falta MOTOR_DOMINIO/);
  assert.equal(entra("127.0.0.1:8790")?.id, "hermes");
});

test("4: a forwarded address from an undeclared proxy is told once, without the address; declared or local, never", () => {
  const log: string[] = [], h = { "x-forwarded-for": "198.51.100.4" };
  const aviso = crearAvisoProxy(false, (l) => log.push(l));
  aviso("172.17.0.1", {}); aviso("127.0.0.1", h); assert.equal(log.length, 0);
  aviso("172.17.0.1", h); aviso("172.17.0.2", h);
  assert.equal(log.length, 1); assert.match(log[0], /MOTOR_PROXY_CONFIABLE=si/); assert.doesNotMatch(log[0], /198\.51|172\.17/);
  crearAvisoProxy(true, (l) => log.push(l))("172.17.0.1", h); assert.equal(log.length, 1);
});
