// A07-M8B criterion 1: in an English world nothing the bridge hands an AI is Spanish; in a Spanish one it is today's Spanish.
import "../packages/agent/src/castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/agent/src/fuente.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import { herramientasContenido } from "../packages/agent/src/contenido-mcp.ts";
import { percibirMirar } from "../packages/agent/src/percepcion.ts";

const ES = /[áéíóúñ¿¡]|\b(el|los|las|del|para|una|que|puedes)\b/i;

// protocol values and names that never change
const FIJOS = /«[^»]*»|señalar|misiones\/el-farol/g;

const lee = async () => {
  const p = new PuenteMundo({ url: "ws://127.0.0.1:9/ws", id: "ada", mas: (x) => [...herramientasVerbos(x), ...herramientasContenido()(x)], firmar: () => "" });
  const mcp = new ServidorMcp({ nombre: "numinia-mundo", version: "0", herramientas: () => p.herramientas(), recursos: () => p.recursos(), recetas: () => p.recetas() });
  const pide = async (method: string, params: object = {}) => JSON.stringify(await mcp.atender({ jsonrpc: "2.0", id: 1, method, params }));
  return { lista: await pide("tools/list"), leeme: await pide("tools/call", { name: "leeme_ia", arguments: {} }), error: await pide("tools/call", { name: "no_existe", arguments: {} }), recetas: await pide("prompts/get", { name: "visita_guiada" }) };
};
const mirar = () => percibirMirar({
  yo: { nombre: "Ada", entidad: 1, x: 0, y: 0, z: 0 }, va: null, rumbo: { grados: 0, x: 0, z: 1, andado: false }, estado: null, puedeConstruir: true,
  modelos: [], leemeLeido: false, burbuja: { funcion: false, dentro: [] }, mundo: "w", ficha: null, alcance: 40, gente: [], cosas: [], objetos: [],
} as unknown as Parameters<typeof percibirMirar>[0]).texto;

test("English world: tools/list, leeme_ia, an error, a recipe and mirar carry no Spanish; Spanish world: today's Spanish", async () => {
  fijarIdioma("en");
  const en = { ...(await lee()), mirar: mirar() };
  for (const [k, v] of Object.entries(en)) assert.doesNotMatch(v.replace(FIJOS, ""), ES, `${k}: ${v.replace(FIJOS, "").match(new RegExp(`.{0,60}(${ES.source}).{0,60}`, "i"))?.[0]}`);
  fijarIdioma("es");
  const es = { ...(await lee()), mirar: mirar() };
  assert.match(es.lista, /Lo que percibe tu cuerpo en el mundo/);
  assert.match(es.recetas, /Vas a hacer una visita guiada/);
  assert.match(es.mirar, /Eres «Ada»/);
  fijarIdioma(null);
});
