// QAV1: the QA console ends the QA. POST /qa/terminar (packages/server/src/qa-fin.ts) writes ONE marker file and ONE telemetry line;
// the page side (packages/client/src/voz-qa.ts) asks once, closes the last voice piece, then tells the world. Nothing exists outside QA mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ARCHIVO_FIN } from "../packages/server/src/qa-fin.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { crearFinQA, subirFinQA, textosFin, textoPastilla, type FaseFin } from "../packages/client/src/voz-qa.ts";
import { ACCIONES } from "../apps/plaza/teclas.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { carpeta } from "./util/tmp.ts";
import { registros } from "./util/jsonl.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const terminar = (port: number, billete: string | null = BILLETE, method = "POST") => fetch(`http://127.0.0.1:${port}/qa/terminar`, { method, headers: billete === null ? {} : { authorization: `Bearer ${billete}` } });

test("the server in QA mode marks the end once per ask, replaces the marker, writes a telemetry line and answers no path", async () => {
  const sesiones = carpeta("qafin-srv-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, sampleMs: 50, secret: SECRETO, qa: true, sesiones, log: () => {} });
  try {
    assert.equal((await terminar(srv.port, null)).status, 401, "no ticket");
    assert.equal((await terminar(srv.port, "no-es-un-billete")).status, 401, "a made-up ticket");
    assert.equal(existsSync(join(sesiones, ARCHIVO_FIN)), false, "refused asks write nothing");
    const r = await terminar(srv.port);
    assert.equal(r.status, 201);
    const j = await r.json() as { ok: boolean; t: string };
    assert.equal(j.ok, true); assert.equal(Number.isNaN(Date.parse(j.t)), false);
    assert.equal(JSON.stringify(j).includes(sesiones), false, "no disk path in the answer");
    const marca = JSON.parse(readFileSync(join(sesiones, ARCHIVO_FIN), "utf8")) as { t: string; n: number };
    assert.equal(marca.n, 1); assert.equal(marca.t, j.t);
    assert.equal((await terminar(srv.port)).status, 201, "asking twice is harmless");
    assert.equal((JSON.parse(readFileSync(join(sesiones, ARCHIVO_FIN), "utf8")) as { n: number }).n, 2, "the marker is replaced, not grown");
    assert.deepEqual(readdirSync(sesiones).filter((x) => x.startsWith(".fin-")), [], "no temporary file left behind");
    const leer = () => registros(sesiones).filter((l) => l.k === "fin");
    let lineas = leer();
    for (let i = 0; i < 100 && lineas.length < 2; i++) { await new Promise((ok) => setTimeout(ok, 50)); lineas = leer(); }
    assert.equal(lineas.length, 2); assert.equal(lineas[0].n, 1);
    assert.equal(JSON.stringify(lineas).includes(sesiones), false); assert.equal(JSON.stringify(lineas).includes("127.0.0.1"), false);
    assert.equal((await terminar(srv.port, BILLETE, "GET")).status, 404, "only POST");
  } finally { await srv.close(); }
});

test("outside QA mode the route does not exist and nothing is written", async () => {
  const sesiones = carpeta("qafin-off-");
  for (const qa of [undefined, false]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, sesiones, log: () => {}, ...(qa === undefined ? {} : { qa }) });
    try {
      const r = await terminar(srv.port);
      assert.equal(r.status, 404); assert.equal(((await r.json()) as { hay: string[] }).hay.some((h) => h.includes("/qa/terminar")), false);
      assert.equal(existsSync(join(sesiones, ARCHIVO_FIN)), false);
    } finally { await srv.close(); }
  }
});

test("subirFinQA sends the ticket, never throws, and says no without one", async () => {
  let visto: { url: string; auth: string | undefined; method: string } | null = null;
  const bien = await subirFinQA({ billete: "abc", base: "http://x", fetch: async (url, i) => { visto = { url, auth: i.headers.authorization, method: i.method }; return { ok: true, status: 201 }; } });
  assert.deepEqual(bien, { ok: true, status: 201 }); assert.deepEqual(visto, { url: "http://x/qa/terminar", auth: "Bearer abc", method: "POST" });
  assert.deepEqual(await subirFinQA({ billete: null, fetch: async () => { throw new Error("must not be called"); } }), { ok: false });
  assert.deepEqual(await subirFinQA({ billete: "abc", fetch: async () => { throw new Error("offline"); } }), { ok: false });
  assert.deepEqual(await subirFinQA({ billete: "abc", fetch: async () => ({ ok: false, status: 401 }) }), { ok: false, status: 401 });
});

test("the end control: ask, cancel, confirm closes the voice BEFORE telling the world; an error can be tried again; done is final", async () => {
  const orden: string[] = []; const fases: FaseFin[] = [];
  let resp = { ok: true, status: 201 } as { ok: boolean; status?: number };
  const f = crearFinQA({ cerrarVoz: async () => { orden.push("voz"); }, enviar: async () => { orden.push("enviar"); return resp; }, alCambiar: (x) => fases.push(x) });
  assert.equal(f.fase, "reposo");
  assert.equal(await f.confirmar(), "reposo", "confirming without asking does nothing"); assert.deepEqual(orden, []);
  assert.equal(f.pedir(), true); assert.equal(f.fase, "confirmar"); assert.equal(f.pedir(), false, "asking again while asking changes nothing");
  assert.equal(f.cancelar(), true); assert.equal(f.fase, "reposo");
  f.pedir(); resp = { ok: false, status: 500 };
  assert.equal(await f.confirmar(), "error"); assert.deepEqual(orden, ["voz", "enviar"]);
  assert.equal(f.pedir(), true, "after an error it asks again"); resp = { ok: true, status: 201 };
  assert.equal(await f.confirmar(), "hecho"); assert.deepEqual(orden, ["voz", "enviar", "voz", "enviar"]);
  assert.equal(f.pedir(), false); assert.equal(f.cancelar(), false); assert.equal(await f.confirmar(), "hecho"); assert.equal(orden.length, 4, "done sends nothing more");
  assert.deepEqual(fases, ["confirmar", "reposo", "confirmar", "enviando", "error", "confirmar", "enviando", "hecho"]);
  const g = crearFinQA({ cerrarVoz: async () => { throw new Error("mic gone"); }, enviar: async () => ({ ok: true }), alCambiar: () => {} });
  g.pedir(); assert.equal(await g.confirmar(), "hecho", "a voice that fails to close does not stop the end");
});

test("the words: both languages, an announcement for every visible state", () => {
  for (const idioma of ["en", "es"] as const) {
    fijarIdioma(idioma);
    for (const f of ["confirmar", "enviando", "hecho", "error"] as const) assert.ok(textosFin(f).decir.length > 10, `${idioma} ${f}`);
    assert.ok(textosFin("confirmar").si && textosFin("confirmar").no && textosFin("error").si && textosFin("error").no);
    assert.match(textosFin("reposo").boton, idioma === "es" ? /Terminar QA/ : /End QA/);
    assert.ok(textoPastilla("fin").length > 0);
  }
  fijarIdioma("en");
});

test("the keymap has the action, with no default key and so no clash", () => {
  const a = ACCIONES.find((x) => x.id === "qa-terminar");
  assert.ok(a); assert.deepEqual(a.defecto, []);
});
