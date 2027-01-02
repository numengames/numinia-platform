// A03-M4: the swarm talks, writes, sends intents and has a bad connection; one short test per criterion, against a real server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import funciones from "../features/servidor.ts";
import { startServer } from "../packages/server/src/server.ts";
import { Enlace, tocaPapel } from "../packages/server/src/bots-mezcla.ts";
import { carpeta } from "./util/tmp.ts";

async function enjambre(extra: string[]): Promise<any> {
  // a per-address cap of 2: local bots must not be cut by it (criterion 5)
  const srv = await startServer({ port: 0, host: "127.0.0.1", version: "prueba", statsMs: 60000, sampleMs: 100, maxConexionesIp: 2, features: funciones, log: () => {} });
  const dir = carpeta("enjambre-mezcla-");
  try {
    const p = spawn(process.execPath, ["packages/server/src/swarm.ts", "--url", `ws://127.0.0.1:${srv.port}`, "--metrics", `http://127.0.0.1:${srv.port}/metrics`,
      "--n", "12", "--secs", "3", "--calentamiento", "1", "--cada", "0.5", "--pausa", "0", "--procs", "1", "--salida", dir, ...extra], { stdio: "ignore" });
    assert.equal(await new Promise((r) => p.once("close", r)), 0);
    return JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith(".json"))!), "utf8"));
  } finally { await srv.close(); }
}

test("criterion 1: roles take exactly their part; a delayed link waits and never reorders", () => {
  assert.equal([...Array(200).keys()].filter((i) => tocaPapel(i, 0.1)).length, 20);
  assert.equal([...Array(200).keys()].filter((i) => tocaPapel(i, 0)).length, 0);
  let n = 0; const salen: number[] = [];
  const e = new Enlace(100, 50, () => (n++ === 0 ? 1 : 0)); // first waits 150, second would wait 50
  e.meter(0, () => salen.push(1)); e.meter(10, () => salen.push(2));
  e.soltar(149); assert.deepEqual(salen, []);
  e.soltar(150); assert.deepEqual(salen, [1, 2]);
});

test("criteria 1, 2 and 5: a mixed run reports both gaps, kbit/s by type and what the server refused", { timeout: 60000 }, async () => {
  const rep = await enjambre(["--hablan", "0.25", "--escriben", "0.5", "--ordenan", "0.5", "--chat-cada", "1", "--orden-cada", "0.1", "--retardo", "100", "--jitter", "50"]);
  assert.deepEqual(rep.resultados.map((r: any) => r.red.retardoMs), [0, 100]);
  for (const r of rep.resultados) {
    assert.ok(r.servidor.tickP99Ms > 0 && r.clientes.huecoSnapshots.p99 > 0);
    assert.ok(r.kbitPorTipo.bajan.SNAPSHOT > 0 && r.kbitPorTipo.bajan.VOICE > 0 && r.kbitPorTipo.suben.FEATURE > 0);
    assert.ok(r.mezcla.voz > 0 && r.mezcla.chat > 0 && r.mezcla.ordenes > 0 && r.mezcla.chatOido > 0 && r.mezcla.gestosVistos > 0);
    assert.equal(r.clientes.conectados, 12);
    assert.equal(r.ordenes.conexionesRechazadasPorDireccion, 0);
    assert.ok(r.ordenes.rechazadasPorRitmo > 0, "gestures at 10/s are over their rate");
  }
  assert.ok(rep.resultados[1].clientes.rtt.p50 >= 190 && rep.resultados[0].clientes.rtt.p50 < 100);
});

test("criterion 4: without options the bots only walk, once, on an undelayed link", { timeout: 40000 }, async () => {
  const rep = await enjambre([]);
  assert.equal(rep.resultados.length, 1);
  const r = rep.resultados[0];
  assert.deepEqual(r.red, { retardoMs: 0, jitterMs: 0 });
  assert.deepEqual(r.mezcla, { voz: 0, chat: 0, ordenes: 0, chatOido: 0, gestosVistos: 0 });
  assert.deepEqual(Object.keys(r.kbitPorTipo.suben).sort(), ["INPUT", "PING"]);
  assert.ok(r.clientes.rtt.p50 < 100);
});
