// A06-M1: the MCP bridge speaks 2026-07-28 (per-request `_meta`, no handshake) and the older, `initialize`-based versions.
// Spec: modelcontextprotocol.io/specification/2026-07-28/basic (versioning, index, server/discover).
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ServidorMcp, VERSIONES_MCP } from "../packages/agent/src/mcp.ts";

const V = "io.modelcontextprotocol/protocolVersion", C = "io.modelcontextprotocol/clientCapabilities", S = "io.modelcontextprotocol/serverInfo";
const meta = (v: unknown = "2026-07-28") => ({ [V]: v, [C]: {} });
const servidor = () => new ServidorMcp({
  nombre: "prueba", version: "7",
  herramientas: () => [{ name: "eco", description: "eco", inputSchema: { type: "object", properties: { n: { type: "integer", maximum: 3 } } }, ejecutar: (a) => `n=${a.n}` }],
  recursos: () => [{ uri: "x://a", name: "a", description: "a", mimeType: "text/plain", leer: () => "A" }],
  recetas: () => [{ name: "r", description: "r", texto: () => "R" }],
});
const cliente = () => { const m = servidor(); return (method: string, params?: Record<string, unknown>) => m.atender({ jsonrpc: "2.0", id: 1, method, ...(params ? { params } : {}) }) as Promise<Record<string, any>>; };
const llamada = { name: "eco", arguments: { n: 2 } };

test("tools are listed and called in 2026-07-28 without initialize, and in every older version with it", async () => {
  assert.deepEqual([...VERSIONES_MCP], ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);
  const moderno = cliente(), firma = { [S]: { name: "prueba", version: "7" } };
  const d = (await moderno("server/discover", { _meta: meta() })).result;
  assert.deepEqual(d, { resultType: "complete", supportedVersions: [...VERSIONES_MCP], capabilities: { tools: {}, resources: {}, prompts: {} }, ttlMs: 0, cacheScope: "private", _meta: firma });
  const lista = (await moderno("tools/list", { _meta: meta() })).result;
  assert.equal(lista.tools[0].name, "eco");
  assert.deepEqual([lista.resultType, lista.ttlMs, lista.cacheScope], ["complete", 0, "private"]);
  assert.deepEqual((await moderno("tools/call", { ...llamada, _meta: meta() })).result, { resultType: "complete", content: [{ type: "text", text: "n=2" }], _meta: firma });
  for (const [metodo, mas] of [["resources/list", {}], ["resources/read", { uri: "x://a" }], ["prompts/list", {}]] as const) {
    const r = (await moderno(metodo, { ...mas, _meta: meta() })).result;
    assert.deepEqual([r.resultType, r.ttlMs, r.cacheScope], ["complete", 0, "private"], metodo);
  }
  const mal = (await moderno("tools/call", { name: "eco", arguments: { n: 9 }, _meta: meta() })).result;
  assert.equal(mal.isError, true);
  assert.deepEqual([mal.resultType, mal._meta["org.numinia/error"].codigo, mal._meta[S].name], ["complete", "ARGUMENTOS", "prueba"]);
  for (const version of VERSIONES_MCP.slice(1)) {
    const viejo = cliente();
    assert.equal((await viejo("initialize", { protocolVersion: version, capabilities: {}, clientInfo: { name: "c", version: "0" } })).result.protocolVersion, version);
    assert.equal((await viejo("tools/list")).result.tools[0].name, "eco", version);
    // nothing of the new era leaks into an old answer
    assert.deepEqual((await viejo("tools/call", { ...llamada, _meta: { progressToken: 1 } })).result, { content: [{ type: "text", text: "n=2" }] }, version);
  }
});

test("an unknown version gets UnsupportedProtocolVersionError with the supported list; a broken request is refused", async () => {
  const pide = cliente();
  for (const metodo of ["server/discover", "tools/list", "tools/call"]) {
    const e = (await pide(metodo, { ...llamada, _meta: meta("1900-01-01") })).error;
    assert.equal(e.code, -32022, metodo);
    assert.deepEqual([e.data.supported, e.data.requested, e.data.codigo], [[...VERSIONES_MCP], "1900-01-01", "VERSION_NO_ADMITIDA"]);
  }
  for (const _meta of [undefined, { [V]: "2026-07-28" }, { [C]: {} }, meta(3)]) {
    assert.equal((await pide("server/discover", _meta ? { _meta } : {})).error.code, -32602, JSON.stringify(_meta));
  }
  assert.equal((await pide("tools/list", { _meta: { [V]: "2026-07-28" } })).error.code, -32602);
  for (const metodo of ["initialize", "ping"]) assert.equal((await pide(metodo, { _meta: meta() })).error.code, -32601, metodo);
});
