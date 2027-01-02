// A dialogue answered through the MCP bridge: a second answer sent before the person replied would answer the NEXT line.
// The same option number on the next line stays legitimate. Real bridge and quest server over an in-memory world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { espera, hasta, tuberia } from "./mcp-arnes.ts";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearMisiones } from "../features/misiones/server.ts";

const linea = (texto: string, ir: string) => ({ texto, opciones: [{ texto: "Yes.", ir }] });
const ALMA = {
  formato: "pnj@1", id: "alma", nombre: "Alma", descripcion: "Guide.", posicion: { x: 1, z: 0 }, giro: 0, radio: 3,
  dialogo: { entradas: [{ nodo: "a" }], nodos: { a: linea("Line A?", "b"), b: linea("Line B?", "c"), c: linea("Line C?", "d"), d: linea("Line D?", "a") } },
};

async function montar() {
  const PASE = `header.${Buffer.from(JSON.stringify({ kind: "agent", state: "activa" })).toString("base64url")}.signature`;
  const inst = new Instance({
    seed: 3, capacity: 8, k: 50, snapshotEvery: 2,
    features: [chatServer, ...crearMisiones({ aventura: { misiones: [], cosas: [], pnj: [{ fichero: "pnj/alma.json", texto: JSON.stringify(ALMA) }] } })],
    identitySign: signer("a-test-guest-key"),
    credencial: (_e, pase) => (pase === PASE ? { id: "ia-a_ada", nombre: `Ada${MARCA_IA}`, ia: true } : null),
  });
  const motor = setInterval(() => inst.tick(), 10);
  const abrir = () => {
    const [servidor, cliente] = loopbackPair();
    let cerrar = (_: { code: number; reason: string }) => {};
    inst.connect(servidor, 0);
    const bombeo = setInterval(() => cliente.flush(), 10);
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => cliente.send(b, r), onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => { clearInterval(bombeo); cerrar({ code: 1000, reason: "" }); } };
  };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ nombre: "Test" })) as typeof fetch;
  const puente = new PuenteMundo({ url: "wss://test.invalid/ws", id: "ada", pedirPase: async () => ({ ok: true as const, pase: PASE, exp: Math.floor(Date.now() / 1000) + 600 }), mundo: "test", abrir, log: () => {} });
  puente.arrancar();
  await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro(), 8000);
  const cuerpo = puente.cuerpo!;
  inst.sim.tf.cols.x[cuerpo.entidad] = fx(0); inst.sim.tf.cols.z[cuerpo.entidad] = fx(0);
  await espera(150);
  const lineas: string[] = [], rechazos: string[] = [];
  cuerpo.s.features.tap((f, e, m) => { if (f !== "pnj") return; if (e === "dialogo") lineas.push(String(m.texto)); if (e === "rechazado") rechazos.push(String(m.motivo)); });
  const cerrar = () => { puente.parar(); clearInterval(motor); globalThis.fetch = fetchReal; };
  return { cuerpo, lineas, rechazos, cerrar, mcp: tuberia(() => puente.herramientas()) };
}

test("two answers in flight through the bridge answer one line; the same option on the next line still counts", { timeout: 30_000 }, async () => {
  const w = await montar();
  try {
    const { mcp, cuerpo, lineas, rechazos } = w;
    const elegir = (id: number, opcion = 1) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "usar", arguments: { cosa: "pnj/alma", opcion } } });
    const respuesta = async (id: number) => { await hasta(() => mcp.de(id)); return mcp.de(id)!.result!; };
    assert.ok(cuerpo.hacer("pnj", "hablar", { pnj: "alma" }).ok);
    await hasta(() => lineas.length === 1);

    mcp.mandarJuntas([elegir(1), elegir(2)]); // a parallel or retried tool call
    const primera = await respuesta(1), segunda = await respuesta(2);
    await espera(300);
    assert.deepEqual(lineas, ["Line A?", "Line B?"], "line B was not answered by the repeat");
    assert.equal(primera.isError, undefined);
    assert.equal(segunda.isError, true);
    assert.match(segunda.content[0]!.text, /su respuesta va de camino/);

    mcp.mandar(elegir(3)); // line B arrived: the same option number is a new answer, without waiting
    assert.equal((await respuesta(3)).isError, undefined);
    await hasta(() => lineas.length === 3);

    // the generic verb goes through the same body; a refusal also frees the next answer
    assert.ok(cuerpo.hacer("pnj", "elegir", { pnj: "alma", opcion: 4 }).ok);
    assert.equal(cuerpo.hacer("pnj", "elegir", { pnj: "alma", opcion: 1 }).ok, false);
    await hasta(() => rechazos.length === 1);
    assert.ok(cuerpo.hacer("pnj", "elegir", { pnj: "alma", opcion: 1 }).ok);
    await hasta(() => lineas.length === 4);
    assert.deepEqual(lineas, ["Line A?", "Line B?", "Line C?", "Line D?"]);
  } finally { w.cerrar(); }
});
