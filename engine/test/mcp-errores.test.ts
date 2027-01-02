// A06-M9: every error of the MCP bridge carries a stable code from a closed list and a remedy, or says it has none.
import "./en-castellano.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import type { PuertaMundo } from "../packages/agent/src/mcp-mundo.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PassThrough } from "node:stream";
import { fx } from "../packages/core/src/index.ts";
import { montar, hasta, tuberia } from "./mcp-arnes.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { tr } from "../packages/agent/src/fuente.ts";
import { ERRORES } from "../packages/agent/src/errores.ts";
import { ServidorMcp, ErrorHerramienta } from "../packages/agent/src/mcp.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";
import { codigo as codigoSinComentarios } from "./util/fuente.ts";

type Datos = { codigo: string; remedio?: string; sinArreglo?: true; reintentarEnS?: number };
const CLAVE = "org.numinia/error";
const raiz = fileURLToPath(new URL("..", import.meta.url));

/** The data is in the closed list, says a remedy or «sin arreglo», and agrees with what the text says. */
function revisar(d: Datos | undefined, texto: string, codigo: string): void {
  assert.ok(d, `no data: ${texto}`);
  assert.equal(d.codigo, codigo, texto);
  assert.ok(Object.hasOwn(ERRORES, d.codigo), d.codigo);
  const r0 = ERRORES[d.codigo as keyof typeof ERRORES], remedio = r0 === null ? null : tr(r0);
  assert.equal(d.remedio ?? null, remedio);
  assert.equal(d.sinArreglo === true, remedio === null);
}

test("the closed list: stable codes, each with a remedy that names things that exist, or none", async () => {
  const m = await montar();
  try {
    const hs = [...m.puente.herramientas(), ...herramientasVerbos({} as PuertaMundo)];
    const nombres = new Set([...hs.map((h) => h.name), ...hs.flatMap((h) => Object.keys(h.inputSchema.properties)), "tools/list", "resources/list", "prompts/list"]);
    for (const [codigo, remedio] of Object.entries(ERRORES)) {
      assert.match(codigo, /^[A-Z]+(_[A-Z]+)*$/);
      if (remedio === null) continue;
      assert.ok(remedio.trim().length > 15, codigo);
      for (const [, n] of remedio.matchAll(/«([^»]+)»/g)) if (n !== "/") assert.ok(nombres.has(n), `${codigo} names «${n}», which is not a tool, an argument or a method`);
    }
  } finally { m.cerrarTodo(); }
});

test("no error leaves the bridge without a code: every place that makes one names it, and every code is used", () => {
  const leer = (f: string) => readFileSync(join(raiz, "packages/agent/src", f), "utf8");
  const puente = readdirSync(join(raiz, "packages/agent/src")).filter((f) => /^mcp-mundo.*\.ts$/.test(f)).sort();
  const mundo = puente.map(leer).join("") + leer("verbos-mcp.ts"), mcp = leer("mcp.ts");
  const sitios = [...mundo.matchAll(/new ErrorHerramienta\(\s*([^,]+),/g)].map((x) => x[1]!);
  assert.equal(sitios.length, mundo.split("new ErrorHerramienta(").length - 1);
  assert.ok(sitios.length >= 31);
  for (const s of sitios) assert.ok(s === "codigo" || (/"[A-Z_]+"/.test(s) && [...s.matchAll(/"([A-Z_]+)"/g)].every((x) => Object.hasOwn(ERRORES, x[1]!))), `without a code: ${s}`);
  const mundoSinComentarios = [...puente, "verbos-mcp.ts"].map((f) => codigoSinComentarios(`packages/agent/src/${f}`)).join("");
  assert.ok(!/(reject|throw)\w*\W+new Error\(`(No|Estoy|Ahora)/.test(mundoSinComentarios), "a bare Error answers a tool");
  // in mcp.ts an error leaves only through the two builders that take a code
  assert.equal([...mcp.matchAll(/isError: true, _meta/g)].length, 1);
  assert.equal([...mcp.matchAll(/^(?!\s*(\/\/|\/?\*)).*isError/gm)].length, 1, "an isError built outside fallo()");
  assert.equal([...mcp.matchAll(/error: \{ code/g)].length, 1);
  const todo = mundo + mcp;
  for (const codigo of Object.keys(ERRORES)) assert.ok(todo.includes(`"${codigo}"`), `${codigo} is never used`);
});

test("protocol errors carry the code in error.data; a tool's unexpected failure is coded too", async () => {
  const s = new ServidorMcp({ nombre: "t", version: "0", recursos: () => [{ uri: "a:b", name: "a", description: "a", mimeType: "text/plain", leer: () => { throw new Error("boom"); } }], recetas: () => [],
    herramientas: () => [{ name: "rota", description: "", inputSchema: { type: "object", properties: {} }, ejecutar: () => { throw new Error("boom"); } },
      { name: "mundo", description: "", inputSchema: { type: "object", properties: {} }, ejecutar: () => { throw new ErrorHerramienta("SIN_PERMISO", "No me deja."); } }] });
  const sin = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [] });
  const pedir = async (method: string, params: Record<string, unknown> = {}, servidor = s) => (await servidor.atender({ jsonrpc: "2.0", id: 1, method, params })) as any;
  const protocolo = (r: any, code: number, codigo: string) => { assert.equal(r.error.code, code); revisar(r.error.data, r.error.message, codigo); };
  protocolo(await s.atender("x"), -32600, "PETICION_NO_VALIDA");
  protocolo(await s.atender({ jsonrpc: "1.0", id: 1, method: "ping" }), -32600, "PETICION_NO_VALIDA");
  protocolo(await pedir("nada"), -32601, "METODO_DESCONOCIDO");
  protocolo(await pedir("resources/list", {}, sin), -32601, "NO_SE_OFRECE");
  protocolo(await pedir("prompts/list", {}, sin), -32601, "NO_SE_OFRECE");
  protocolo(await pedir("prompts/get", {}, sin), -32601, "NO_SE_OFRECE");
  protocolo(await pedir("resources/read", { uri: "x" }), -32602, "RECURSO_DESCONOCIDO");
  protocolo(await pedir("resources/read", { uri: "a:b" }), -32603, "RECURSO_ILEGIBLE");
  protocolo(await pedir("prompts/get", { name: "x" }), -32602, "RECETA_DESCONOCIDA");
  protocolo(await pedir("tools/call", { name: "x" }), -32602, "HERRAMIENTA_DESCONOCIDA");
  for (const [name, codigo, original] of [["rota", "FALLO_INTERNO", "boom"], ["mundo", "SIN_PERMISO", "No me deja."]] as const) {
    const r = (await pedir("tools/call", { name })).result;
    assert.equal(r.isError, true);
    assert.ok(r.content[0].text.startsWith(`${original}\n`), "the text people read stays, first");
    assert.ok(r.content[0].text.includes(codigo) && r.content[0].text.includes(tr(ERRORES[codigo] ?? "Sin arreglo")));
    revisar(r._meta[CLAVE], r.content[0].text, codigo);
    assert.equal(r.structuredContent, undefined, "not structuredContent: a tool's outputSchema is not the shape of an error");
  }
});

test("the world's errors, over the bridge: each code, its remedy, and the remedies work", async () => {
  const m = await montar();
  let n = 0;
  const llamar = async (name: string, args: Record<string, unknown> = {}) => {
    const id = ++n; m.mcp.llamar(id, name, args);
    await hasta(() => m.mcp.de(id), 8000);
    return m.mcp.de(id)!.result as any;
  };
  const falla = async (codigo: string, name: string, args: Record<string, unknown>, original: RegExp) => {
    const r = await llamar(name, args), t = r.content[0].text as string;
    assert.equal(r.isError, true, t);
    assert.match(t, original);
    revisar(r._meta?.[CLAVE], t, codigo);
    return r._meta[CLAVE] as Datos;
  };
  const bien = async (name: string, args: Record<string, unknown> = {}) => { const r = await llamar(name, args); assert.notEqual(r.isError, true, r.content[0].text); return r; };
  try {
    await falla("ARGUMENTOS", "decir", {}, /falta «texto»/);
    await falla("ARGUMENTOS", "ir_a", {}, /Dime \{x, z\}/);
    await falla("TEXTO_VACIO", "decir", { texto: "   " }, /No hay nada que decir/);
    await falla("ORDEN_NO_PERMITIDA", "decir", { texto: "/construir todos" }, /Las órdenes/);
    await falla("ORDEN_NO_PERMITIDA", "hablar", { texto: "/x" }, /Las órdenes/);
    await falla("NO_ES_COSA", "usar", { cosa: "nada" }, /no es una cosa/);
    await falla("DEMASIADO_LEJOS", "ir_a", { x: 100, z: 0 }, /como mucho 40 m/);
    await bien("ir_a", { x: 2, z: 0 }); // the remedy: a point in between
    await bien("parar");
    await falla("NO_VEO_PERSONA", "ir_a", { persona: "Nadie" }, /No veo a nadie/);
    await falla("NO_VEO_PERSONA", "seguir", { persona: "Nadie" }, /No veo a nadie/);
    await falla("SIN_GESTOS", "gesto", { tipo: "saludar" }, /no tiene gestos/);
    await falla("NO_VEO_OBJETO", "borrar", { id: "o99" }, /no veo ese objeto/);
    await falla("RECHAZADO_POR_EL_MUNDO", "deshacer", {}, /No pude deshacer/);
    await falla("DEMASIADO_LEJOS", "colocar", { modelo: "bloque", x: 500, z: 0 }, /más de 40 m/);
    const puesto = await bien("colocar", { modelo: "bloque", x: 3, z: 3 }); // the remedy: nearer
    assert.match(puesto.content[0].text, /Colocado/);

    // placed but not scaled: «repeat colocar» would make two. The text keeps the reason and adds the id.
    const obra = m.puente.obra!, hacer = obra.hacer.bind(obra);
    obra.hacer = async () => ({ accion: "colocar", ok: false, id: "o7", motivo: "el mundo no contestó", causa: "sin_respuesta" });
    await falla("PUESTO_SIN_ESCALA", "colocar", { modelo: "bloque", x: 1, z: 1, escala: 2 }, /el mundo no contestó[^]*objeto o7/);
    obra.hacer = async () => ({ accion: "borrar", ok: false, motivo: "el mundo no contestó", causa: "sin_respuesta" });
    await falla("SIN_CONFIRMAR", "borrar", { id: "o7" }, /el mundo no contestó/);
    obra.hacer = async () => ({ accion: "borrar", ok: false, motivo: "falta la respuesta anterior del mundo", causa: "ocupado" });
    await falla("RESPUESTA_PENDIENTE", "borrar", { id: "o7" }, /respuesta anterior/);
    obra.hacer = hacer;

    let d: Datos | undefined;
    for (let i = 0; i < 40 && !d; i++) { const r = await llamar("borrar", { id: "o99" }); if (r._meta[CLAVE].codigo === "DEMASIADO_RAPIDO") d = r._meta[CLAVE]; }
    assert.ok(d && d.reintentarEnS! >= 1, "says when to retry");

    m.puente.puedeConstruir = false;
    const otro = await montarReloj(m.puente, () => falla("SIN_PERMISO", "colocar", { modelo: "bloque", x: 1, z: 1 }, /no me deja construir/));
    assert.ok(otro);
    m.puente.estado = "dormida";
    await montarReloj(m.puente, () => falla("DORMIDA", "colocar", { modelo: "bloque", x: 1, z: 1 }, /Estoy dormida/));
    await falla("DORMIDA_SIN_LLAMADA", "decir", { texto: "hola" }, /solo hablo o voy hasta alguien si me llaman/);
    m.puente.estado = null;

    m.puente.final = "el mundo me ha sacado";
    await falla("FUERA_DEL_MUNDO", "mirar", {}, /me ha sacado/);
  } finally { m.cerrarTodo(); }
});

/** Past the build window: the rate limit of the calls above must not answer instead. */
async function montarReloj(puente: object, f: () => Promise<unknown>): Promise<unknown> {
  (puente as { obras: number[] }).obras.length = 0;
  return f();
}

test("real process over stdio, with no world: codes for the connection, the arguments and the protocol", { timeout: 40_000 }, async () => {
  const carpeta = carpetaTemporal("errores-"), clave = join(carpeta, "a.clave");
  writeFileSync(clave, generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }));
  const hijo = spawn(process.execPath, [join(raiz, "tools/mcp-mundo.ts"), "--url", "ws://127.0.0.1:9849", "--id", "prueba", "--clave", clave], { env: { PATH: process.env.PATH, NODE_OPTIONS: process.env.NODE_OPTIONS }, stdio: ["pipe", "pipe", "ignore"] });
  const respuestas: any[] = [];
  let resto = "";
  hijo.stdout.setEncoding("utf8").on("data", (t: string) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { respuestas.push(JSON.parse(resto.slice(0, i))); resto = resto.slice(i + 1); } });
  try {
    const m = (id: number, name: string, args = {}) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
    hijo.stdin.write(`esto no es json\n${m(1, "mirar")}\n${m(2, "volar")}\n${m(3, "decir")}\n`);
    await hasta(() => respuestas.length >= 4, 30_000);
    const de = (id: number | null) => respuestas.find((r) => r.id === id);
    revisar(de(null).error.data, de(null).error.message, "NO_ES_JSON");
    revisar(de(2).error.data, de(2).error.message, "HERRAMIENTA_DESCONOCIDA");
    revisar(de(3).result._meta[CLAVE], de(3).result.content[0].text, "ARGUMENTOS");
    revisar(de(1).result._meta[CLAVE], de(1).result.content[0].text, "SIN_CONEXION");
    assert.ok(de(1).result._meta[CLAVE].reintentarEnS >= 1);
  } finally { hijo.kill(); }
});

// Each remedy followed to the letter, from the state that gives the error, has to get out of it.
type Puente = InstanceType<typeof PuenteMundo>;
/** The harness, plus calls through the bridge and «restart the bridge»: a new bridge on the same world. */
async function banco() {
  const m = await montar();
  let puente: Puente = m.puente, mcp = m.mcp, n = 0;
  const llamar = async (name: string, args: Record<string, unknown> = {}) => {
    const id = ++n, tubo = mcp; tubo.llamar(id, name, args);
    await hasta(() => tubo.de(id), 15_000);
    return tubo.de(id)!.result as any;
  };
  const bien = async (name: string, args: Record<string, unknown> = {}) => { const r = await llamar(name, args); assert.notEqual(r.isError, true, r.content[0].text); return r; };
  /** It fails with this code, and the remedy says these steps in this order. */
  const falla = async (codigo: string, pasos: RegExp, name: string, args: Record<string, unknown> = {}) => {
    const r = await llamar(name, args), t = r.content[0].text as string;
    assert.equal(r.isError, true, t);
    revisar(r._meta?.[CLAVE], t, codigo);
    assert.match(r._meta[CLAVE].remedio ?? "sin arreglo", pasos);
  };
  const reiniciar = async () => {
    const v = puente as any;
    v.parar();
    const nuevo = new PuenteMundo({ url: v.url, id: v.id, pedirPase: v.pedirPase, mundo: "test", biblioteca: v.biblioteca, abrir: v.abrir });
    puente = nuevo; mcp = tuberia(() => nuevo.herramientas());
    nuevo.arrancar();
    await hasta(() => nuevo.cuerpo?.nombre && nuevo.cuerpo.dentro() && nuevo.puedeConstruir, 8000);
  };
  return { m, llamar, bien, falla, reiniciar, get puente() { return puente; }, cerrar: () => { puente.parar(); m.cerrarTodo(); } };
}
/** The network stalls: what the body sends from now on waits, and leaves later in the same order (a socket never reorders). */
function retener(puente: Puente): () => void {
  const c = puente.cuerpo!, real = c.hacer.bind(c), cola: Parameters<typeof real>[] = [];
  c.hacer = (...a) => { cola.push(a); return { ok: true } as ReturnType<typeof real>; };
  return () => { c.hacer = real; for (const a of cola.splice(0)) real(...a); };
}
const PENDIENTE = /Espera[^]*«mirar»[^]*no lo repitas[^]*se desbloquea solo/;
const bloque = (x: number) => ({ modelo: "bloque", x, z: 3 });

test("RESPUESTA_PENDIENTE, a late answer: wait, look, do not repeat what is already there", { timeout: 40_000 }, async () => {
  const b = await banco();
  try {
    const entregar = retener(b.puente);
    assert.equal((await b.llamar("colocar", bloque(2))).isError, true);
    await b.falla("RESPUESTA_PENDIENTE", PENDIENTE, "colocar", bloque(4));
    entregar(); // the world was only slow
    await hasta(() => b.m.objetos().length === 1);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal((await b.bien("mirar")).structuredContent.objetos.length, 1); // it is there: not repeated
    await b.bien("colocar", bloque(4));
    assert.equal(b.m.objetos().length, 2);
  } finally { b.cerrar(); }
});

test("RESPUESTA_PENDIENTE, a world that stays silent: nothing is sent, and it frees itself when the world answers", { timeout: 40_000 }, async () => {
  const b = await banco();
  try {
    const entregar = retener(b.puente);
    assert.equal((await b.llamar("colocar", bloque(2))).isError, true);
    await b.falla("RESPUESTA_PENDIENTE", PENDIENTE, "colocar", bloque(4));
    await b.falla("RESPUESTA_PENDIENTE", PENDIENTE, "colocar", bloque(4));
    assert.equal(b.m.objetos().length, 0);
    entregar();
    await hasta(() => b.m.objetos().length === 1);
    await new Promise((r) => setTimeout(r, 500));
    await b.bien("colocar", bloque(4));
    assert.equal(b.m.objetos().length, 2);
  } finally { b.cerrar(); }
});

test("NO_VEO_PERSONA in «seguir» at 27 m: «ir_a», «esperar», «seguir»", { timeout: 60_000 }, async () => {
  const b = await banco();
  try {
    const lia = await b.m.persona(10, 0); // the world sends her name from near
    await hasta(() => b.puente.cuerpo!.nombres.has(lia.s.entity), 15_000);
    b.m.inst.sim.tf.cols.x[lia.s.entity] = fx(27); // …and she walks away: still listed by name
    await hasta(() => b.puente.cuerpo!.cercanos(40)[0]?.x === 27);
    const gente = (await b.bien("mirar")).structuredContent.gente as { nombre: string }[];
    assert.equal(gente.length, 1);
    const persona = gente[0]!.nombre;
    await b.falla("NO_VEO_PERSONA", /«ir_a» \{persona\}[^]*«esperar» \{hasta: "llegada"\}[^]*«seguir»/, "seguir", { persona });
    await b.bien("ir_a", { persona });
    assert.equal((await b.bien("esperar", { hasta: "llegada" })).structuredContent.ocurrio, true);
    await b.bien("seguir", { persona });
  } finally { b.cerrar(); }
});

test("DEMASIADO_LEJOS, DORMIDA and a refusal of the world: following the remedy moves on", { timeout: 60_000 }, async () => {
  const b = await banco();
  try {
    await b.falla("DEMASIADO_LEJOS", /«ir_a»[^]*«esperar»[^]*repite/, "colocar", bloque(60));
    await b.bien("ir_a", { x: 30, z: 0 });
    await b.bien("esperar", { hasta: "llegada" });
    await b.bien("colocar", bloque(60));
    b.puente.estado = "dormida";
    await b.falla("DORMIDA", /despertarte[^]*«mirar»[^]*repite/, "colocar", bloque(31));
    b.puente.estado = "activa"; // what the next pass says once somebody has woken it
    await b.bien("mirar");
    await b.bien("colocar", bloque(31));
    await b.bien("deshacer");
    await b.bien("deshacer");
    await b.falla("RECHAZADO_POR_EL_MUNDO", /no la repitas/, "deshacer");
    await b.bien("colocar", bloque(31)); // not repeated: the rest goes on
  } finally { b.cerrar(); }
});

test("out of the world, or the bridge closing: restarting the bridge gets back", { timeout: 40_000 }, async () => {
  const b = await banco();
  try {
    b.puente.final = "el mundo me ha sacado";
    await b.falla("FUERA_DEL_MUNDO", /reiniciarlo/, "mirar");
    await b.reiniciar();
    await b.bien("mirar");
    const cerrando = b.falla("PUENTE_CERRANDO", /arrancar, repite/, "esperar_llamada", { segundos: 20 });
    await new Promise((r) => setTimeout(r, 500));
    b.puente.parar();
    await cerrando;
    await b.reiniciar();
    await b.bien("esperar_llamada", { segundos: 1 });
  } finally { b.cerrar(); }
});

test("CANCELADA: calling again works", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    const decir = m.puente.herramientas().find((h) => h.name === "decir")!, corte = new AbortController();
    corte.abort();
    await assert.rejects(async () => decir.ejecutar({ texto: "hola" }, corte.signal), (e) => (e as ErrorHerramienta).codigo === "CANCELADA");
    assert.match(tr(ERRORES.CANCELADA ?? "sin arreglo"), /vuelve a hacer la llamada/);
    assert.match(String(await decir.ejecutar({ texto: "hola" }, new AbortController().signal)), /Dicho/);
  } finally { m.cerrarTodo(); }
});

test("LINEA_LARGA: a shorter request is answered", async () => {
  const entrada = new PassThrough(), salida = new PassThrough(), dichas: any[] = [];
  salida.setEncoding("utf8").on("data", (t: string) => { for (const l of t.split("\n")) if (l) dichas.push(JSON.parse(l)); });
  new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [] }).escuchar(entrada, salida);
  entrada.write("x".repeat((1 << 20) + 1));
  await hasta(() => dichas.length >= 1);
  revisar(dichas[0].error.data, dichas[0].error.message, "LINEA_LARGA");
  assert.match(dichas[0].error.data.remedio, /más corta/);
  entrada.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" })}\n`);
  await hasta(() => dichas.length >= 2);
  assert.ok(dichas[1].result);
});
