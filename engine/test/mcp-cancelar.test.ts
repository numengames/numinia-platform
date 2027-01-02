// Cancelling a request (MCP `notifications/cancelled`): the cancelled tools/call gets no response and changes nothing in the
// world from then on; every other request goes on. The bridge is the real one over an in-memory world (chat, objetos, llamar,
// burbuja), spoken to in JSON-RPC lines. No network, no model.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { espera, hasta, montar, tuberia } from "./mcp-arnes.ts";

const MESA = { modelo: "bloque", x: 3, z: 0, escala: 2, nombre: "mesa" };

test("cancelling a placement between its two sends: no response, the scale is never sent, the world does not change again; the next request runs", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    let cancelado = false;
    m.alMandar.push((_f, v) => { if (v === "colocar" && !cancelado) { cancelado = true; m.mcp.cancelar(1); } });
    m.mcp.llamar(1, "colocar", MESA);
    m.mcp.llamar(2, "colocar", { modelo: "bloque", x: -3, z: 0, escala: 3, nombre: "banco" }); // already queued behind the cancelled one
    await hasta(() => m.mcp.de(2));
    assert.equal(m.mcp.de(2)!.result!.isError, undefined, m.mcp.de(2)!.result!.content[0].text);
    await espera(400);
    assert.equal(m.mcp.de(1), undefined, "a cancelled request gets no response");
    assert.deepEqual(m.intenciones, ["colocar", "colocar", "mover"], "only the second placement sent its scale");
    assert.deepEqual(m.objetos().map((v) => [v.nombre, Number(v.sx)]).sort(), [["banco", 3], ["mesa", 1]]);
    assert.deepEqual(m.mcp.log, []);
  } finally { m.cerrarTodo(); }
});

test("cancelling a request still queued for the world: nothing is sent for it", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    m.mcp.llamar(1, "colocar", MESA);
    m.mcp.llamar(2, "colocar", { modelo: "bloque", x: -3, z: 0, nombre: "banco" });
    m.mcp.cancelar(2);
    await hasta(() => m.mcp.de(1));
    await espera(400);
    assert.equal(m.mcp.de(2), undefined);
    assert.deepEqual(m.intenciones, ["colocar", "mover"]);
    assert.deepEqual(m.objetos().map((v) => v.nombre), ["mesa"]);
  } finally { m.cerrarTodo(); }
});

test("cancelling `esperar_llamada`: it ends with no response and does not take the call that comes later; another wait goes on", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(2, 0);
    m.puente.buzon.leer(); // the person's entry into the bubble
    let fines: string[] = [], entradas = 0;
    const esperar = m.puente.buzon.esperar.bind(m.puente.buzon);
    m.puente.buzon.esperar = async (s, señal) => { entradas++; const f = await esperar(s, señal); fines.push(f); return f; };
    m.mcp.llamar("a", "esperar_llamada", { segundos: 20 });
    await hasta(() => entradas === 1);
    m.mcp.cancelar("a");
    await hasta(() => fines.length === 1, 500);
    m.mcp.llamar("b", "esperar_llamada", { segundos: 20 });
    m.mcp.llamar("c", "esperar_llamada", { segundos: 20 });
    await hasta(() => entradas === 3);
    m.mcp.cancelar("c");
    await espera(100);
    assert.equal(m.mcp.de("b"), undefined, "still waiting");
    assert.deepEqual(luis.chat.chat.decir("/ada ¿me ayudas?"), { ok: true });
    await hasta(() => m.mcp.de("b"));
    assert.match(m.mcp.de("b")!.result!.content[0].text, /¿me ayudas\?/);
    await espera(200);
    assert.deepEqual([m.mcp.de("a"), m.mcp.de("c")], [undefined, undefined]);
  } finally { m.cerrarTodo(); }
});

test("cancelling a request that is finished or unknown is no error and leaves the others alone; the id keeps its type", async () => {
  let soltar = () => {};
  let señales: AbortSignal[] = [];
  const mcp = tuberia(() => [
    { name: "lenta", description: "", inputSchema: { type: "object", properties: {} }, ejecutar: (_a, s) => { señales.push(s!); return new Promise<string>((ok) => { soltar = () => ok("done"); }); } },
    { name: "rapida", description: "", inputSchema: { type: "object", properties: {} }, ejecutar: () => "ok" },
  ]);
  mcp.llamar(1, "rapida");
  await hasta(() => mcp.de(1));
  mcp.llamar(7, "lenta");
  for (const id of [1, 99, "7", null, undefined]) mcp.cancelar(id);
  mcp.mandar({ jsonrpc: "2.0", method: "notifications/cancelled" });
  await espera(20);
  assert.equal(señales[0].aborted, false, "nobody cancelled request 7 (the text «7» is another id)");
  soltar();
  await hasta(() => mcp.de(7));
  mcp.cancelar(7);
  mcp.mandar({ jsonrpc: "2.0", id: 8, method: "ping" });
  await hasta(() => mcp.de(8));
  assert.deepEqual(mcp.respuestas.map((r) => r.id), [1, 7, 8]);
  assert.deepEqual(mcp.log, []);
});

test("cancelling `hablar`: while the engine is still making the sound, no frame goes out; while it is speaking, it stops", async () => {
  const chat: string[] = [], voz: number[] = [];
  let dar = (_: Int16Array) => {};
  let trasTrama = () => {};
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "ada", firmar: () => "x", dormir: async () => { await espera(1); }, voz: () => new Promise<Int16Array>((ok) => { dar = ok; }) });
  (puente as unknown as { cuerpo: unknown }).cuerpo = { nombre: `Ada${MARCA_IA}`, dentro: () => true,
    decir: (t: string) => { chat.push(t); return { ok: true }; }, s: { sendVoice: () => { voz.push(1); trasTrama(); return true; } } };
  const mcp = tuberia(() => puente.herramientas());
  mcp.llamar(1, "hablar", { texto: "uno" });
  await hasta(() => chat.length === 1);
  mcp.cancelar(1);
  dar(new Int16Array(16000));
  await espera(100);
  assert.deepEqual([voz.length, mcp.respuestas.length], [0, 0]);
  trasTrama = () => { if (voz.length === 3) mcp.cancelar(2); };
  mcp.llamar(2, "hablar", { texto: "dos" });
  await hasta(() => chat.length === 2);
  dar(new Int16Array(16000));
  await espera(300);
  assert.ok(voz.length >= 3 && voz.length < 10, `${voz.length} frames of 50`);
  assert.equal(mcp.respuestas.length, 0);
});

test("a call and its cancellation in the same read: nothing is done, and a pending call is not marked as read", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(2, 0);
    m.puente.buzon.leer();
    assert.deepEqual(luis.chat.chat.decir("/ada ¿me ayudas?"), { ok: true });
    await hasta(() => m.puente.buzon.pendientes().llamadas.length === 1);
    const juntas = (id: number, name: string, args: Record<string, unknown>) => m.mcp.mandarJuntas([
      { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } },
      { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id } },
    ]);
    juntas(1, "ir_a", { x: 6, z: 6 });
    juntas(2, "llamadas", {});
    await espera(200);
    assert.equal(m.puente.cuerpo!.meta, null, "the cancelled walk never started");
    assert.equal(m.puente.buzon.pendientes().llamadas.length, 1, "the call is still unread");
    assert.deepEqual(m.mcp.respuestas, []);
  } finally { m.cerrarTodo(); }
});
