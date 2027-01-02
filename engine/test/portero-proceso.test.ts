import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { WebSocket } from "ws";
import { proceso, VACIO_MIN_PORTERO } from "../packages/server/src/portero-proceso.ts";

test("the gate learns the actual port, cannot recycle a live world and releases its slot only on exit", { timeout: 20000 }, async t => {
  assert.equal(VACIO_MIN_PORTERO, 5);
  const carpeta = mkdtempSync(join(tmpdir(), "world-slot-"));
  const ocupados: number[] = [];
  const vacio = Promise.withResolvers<void>();
  const hijo = proceso({ carpeta }, n => {
    if (n === 0 && ocupados.at(-1) === 1) vacio.resolve();
    ocupados.push(n);
  });
  t.after(async () => { await hijo.parar(); rmSync(carpeta, { recursive: true, force: true }); });
  const port = await hijo.listo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/`);
  await once(ws, "open");
  assert.equal(await hijo.dormir(), false);
  assert.equal(ocupados.at(-1), 1);
  const fin = once(ws, "close"); ws.close(); await fin;
  await vacio.promise; // the client's close may precede the server's close callback
  assert.equal(await hijo.dormir(), true);
  await hijo.salida;
  assert.equal(ocupados.at(-1), 0);
  await assert.rejects(fetch(`http://127.0.0.1:${port}/health`));
});

test("a failed startup does not leave a child holding a slot", { timeout: 20000 }, async () => {
  const hijo = proceso({ carpeta: tmpdir(), entorno: [join(tmpdir(), 'nonexistent-world-policy-13.env')] }, () => {});
  await assert.rejects(hijo.listo);
  await hijo.salida;
});
