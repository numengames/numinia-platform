// A world whose engine predates the declarations sends a catalog with no care at all: the bridge keeps the same care with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { conCuidado } from "../packages/agent/src/cuidado-antiguo.ts";
import { listarVerbos } from "../packages/agent/src/catalogo-ia.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import type { PuertaMundo } from "../packages/agent/src/mcp-mundo.ts";
import { buildCatalog } from "../packages/feature/src/index.ts";
import type { Catalog, IntentCare, Msg } from "../packages/feature/src/index.ts";
import { careOf } from "../packages/feature/src/intent-care.ts";
import partes from "../features/servidor.ts";

const nuevo = buildCatalog(partes.map((p) => p.feature)).catalog;
// Live requests shipped after the fallback was frozen, always with declared care.
const live = new Set(["ficha-mundo.requestLive", "ficha-mundo.decideLive"]);
const entonces: Catalog = { ...nuevo, features: nuevo.features.map((f) => ({
  ...f, intents: f.intents.filter((e) => !live.has(`${f.id}.${e.name}`)),
})) };
const antiguo: Catalog = { ...entonces, features: entonces.features.map((f) => ({ ...f, intents: f.intents.map(({ reserved: _r, peopleOnly: _p, confirm: _c, wholeEntry: _w, ...e }) => e) })) };
const cuidados = (c: Catalog): [string, IntentCare][] => c.features.flatMap((f) => f.intents.map((e): [string, IntentCare] => [`${f.id}.${e.name}`, careOf(e)]));

test("a catalog with no care gets the one the standard pieces declare, verb by verb", () => {
  assert.ok(cuidados(antiguo).every(([, c]) => !Object.keys(c).length));
  assert.deepEqual(cuidados(conCuidado(antiguo)), cuidados(entonces));
  const o = { permisos: new Map<string, Msg>(), construir: true };
  for (const f of entonces.features.filter((x) => x.intents.length)) {
    assert.equal(listarVerbos(antiguo, { ...o, pieza: antiguo.features.find((x) => x.id === f.id)! }), listarVerbos(entonces, { ...o, pieza: f }), f.id);
  }
});

test("a catalog that declares any care is taken as it comes: the old table adds nothing to it", () => {
  assert.equal(conCuidado(nuevo), nuevo);
  const uno: Catalog = { ...antiguo, features: antiguo.features.map((f) => ({ ...f, intents: f.intents.map((e) => (e.feature === "chat" && e.name === "decir" ? { ...e, reserved: { tool: "decir" } } : e)) })) };
  assert.equal(conCuidado(uno), uno);
});

/** `hacer` with no world behind it: what it answers and what would have left. */
async function hacer(catalog: Catalog, args: Record<string, unknown>): Promise<unknown[]> {
  const sent: Msg[] = [];
  const cuerpo = {
    entidad: 1, posicion: () => ({ x: 0, y: 0, z: 0 }),
    s: { features: { catalog, stateOf: (piece: string) => new Map<string, Msg>(piece === "objetos" ? [["id", { x: 0, z: 0 }]] : []) } },
    hacer: (_f: string, _v: string, m: Msg) => { sent.push(m); return { ok: false, why: "probe" }; },
  };
  const p = { dentro: async () => cuerpo, cuerpo: () => cuerpo, freno: () => null, dormida: () => null, obra: () => null, enFila: <V>(fn: () => Promise<V>) => fn(), oyentes: new Set() } as unknown as PuertaMundo;
  try { await herramientasVerbos(p).find((h) => h.name === "hacer")!.ejecutar(args); return ["", sent]; }
  catch (e) { const x = e as { codigo?: string; message: string }; if (!x.codigo) throw e; return [x.codigo, x.message, sent]; }
}

test("«hacer» does the same with a catalog with no care: every verb, every choice, with and without «confirmar»", async () => {
  for (const f of nuevo.features) for (const e of f.intents) {
    const base: Msg = Object.fromEntries(Object.entries(e.fields).map(([k, d]) => [k, d.kind === "bool" ? true : d.kind === "enum" ? d.values[0]! : d.kind === "text" ? k.slice(0, d.maxBytes) : d.min]));
    const casos = [base, ...Object.entries(e.fields).flatMap(([k, d]) => (d.kind === "enum" ? d.values.map((v) => ({ ...base, [k]: v })) : []))];
    for (const campos of casos) for (const confirmar of [false, true]) {
      const args = { pieza: f.id, verbo: e.name, campos, confirmar };
      const actual = await hacer(nuevo, args);
      if (live.has(`${f.id}.${e.name}`)) {
        assert.ok(e.reserved?.why);
        assert.deepEqual(actual.at(-1), [], e.name);
      } else {
        assert.deepEqual(await hacer(antiguo, args), actual, `${f.id}.${e.name} ${JSON.stringify(campos)} ${confirmar}`);
      }
    }
  }
});
