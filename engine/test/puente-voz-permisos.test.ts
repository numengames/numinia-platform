// What the bridge lets an AI say and wait for, fixed as a table: state (none / awake / asleep) × called lately × kind of
// text, for `hablar` (with and without a voice); `esperar {hasta: "llamada"}` on a world without calls; and the exact
// members of the door lent to plugged-in tools (never keys, pass or voice state).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LLAMADA_VENTANA_MS, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import type { PuertaMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ErrorHerramienta } from "../packages/agent/src/mcp.ts";

const AHORA = 10_000_000;

function puenteCon(o: { voz: boolean }) {
  const dicho: string[] = [], tramas: number[] = [];
  let puerta: PuertaMundo | null = null;
  const puente = new PuenteMundo({
    url: "ws://127.0.0.1/ws", id: "ada", firmar: () => "", ahora: () => AHORA, dormir: async () => {},
    ...(o.voz ? { voz: async () => new Int16Array(320) } : {}),
    mas: (p) => { puerta = p; return []; },
  });
  puente.cuerpo = {
    nombre: "Ada · IA", dentro: () => true,
    decir: (t: string) => { dicho.push(t); return { ok: true }; },
    s: { sendVoice: (_c: number, t: Uint8Array) => { tramas.push(t.length); return true; }, features: { catalog: null } },
  } as unknown as PuenteMundo["cuerpo"];
  const herramienta = (n: string) => puente.herramientas().find((h) => h.name === n)!;
  return { puente, dicho, tramas, herramienta, puerta: () => puerta! };
}

const codigo = async (f: () => unknown): Promise<string> => {
  try { await f(); return "OK"; } catch (e) { assert.ok(e instanceof ErrorHerramienta, String(e)); return e.codigo; }
};

test("`hablar`: who may speak, for every state, call and kind of text, with and without a voice", async () => {
  for (const voz of [false, true]) for (const estado of [null, "activa", "dormida"] as const) for (const llamada of [false, true]) {
    for (const [texto, fijo] of [["hello", null], ["   ", "TEXTO_VACIO"], ["/agente lista", "ORDEN_NO_PERMITIDA"]] as const) {
      const m = puenteCon({ voz }), caso = JSON.stringify({ voz, estado, llamada, texto });
      m.puente.estado = estado;
      if (llamada) m.puente["llamada"] = AHORA - LLAMADA_VENTANA_MS;
      const espera = fijo ?? (estado === "dormida" && !llamada ? "DORMIDA_SIN_LLAMADA" : "OK");
      assert.equal(await codigo(() => m.herramienta("hablar").ejecutar({ texto })), espera, caso);
      assert.equal(m.dicho.length, espera === "OK" ? 1 : 0, `written: ${caso}`);
      assert.equal(m.tramas.length, espera === "OK" && voz ? 1 : 0, `aloud: ${caso}`);
    }
  }
});

test("`esperar {hasta: \"llamada\"}` is refused on a world that does not deliver calls", async () => {
  const m = puenteCon({ voz: false });
  assert.equal(await codigo(() => m.herramienta("esperar").ejecutar({ hasta: "llamada" })), "SIN_LLAMADAS");
});

test("the door lent to plugged-in tools has exactly these members", () => {
  assert.deepEqual(Object.keys(puenteCon({ voz: true }).puerta()).sort(),
    ["cuerpo", "dentro", "dormida", "enFila", "freno", "obra", "oyentes", "permisos", "puedeConstruir"]);
});
