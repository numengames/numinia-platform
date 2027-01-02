// An AI that builds many pieces in a row never goes mute: a real server on a real port, the real bridge.
import "./en-castellano.ts";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import { CLAVE_ERROR as CLAVE } from "../packages/agent/src/errores.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { PassThrough } from "node:stream";
import { hasta } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const PUERTO = Number(process.env.PUERTO_PRUEBA ?? 0);
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A real server, an agent listed with a role that builds, and the bridge connected to it over WebSocket. */
async function mundo() {
  const aventura = join(carpeta("obra-seguida-"), "aventura");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const publica = `ed25519:${publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url")}`;
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  writeFileSync(join(aventura, "agentes", "obrera.json"), JSON.stringify({ formato: "agente@1", id: "obrera", nombre: "Obrera", responsable: "Prueba", clave: publica, rol: "administracion" }));
  const srv = await startServer({ port: PUERTO, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos()], aventura, admin: "codigo-de-prueba", secret: "una-clave-de-prueba-larga", log: () => {}, version: "prueba" });
  const privada = clavePrivada(privateKey.export({ type: "pkcs8", format: "pem" }) as string);
  const puente = new PuenteMundo({ url: `ws://127.0.0.1:${srv.port}/ws`, id: "obrera", firmar: (b) => firmarBillete({ ...b, privada }), biblioteca: biblioteca.modelos, log: () => {} });
  puente.arrancar();
  await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro() && puente.puedeConstruir);
  const entrada = new PassThrough(), salida = new PassThrough(), respuestas = new Map<number, any>();
  let resto = "", n = 0;
  salida.setEncoding("utf8").on("data", (t: string) => {
    resto += t;
    for (let i; (i = resto.indexOf("\n")) >= 0;) { const m = JSON.parse(resto.slice(0, i)); resto = resto.slice(i + 1); respuestas.set(m.id, m.result); }
  });
  new ServidorMcp({ nombre: "t", version: "0", herramientas: () => puente.herramientas(), log: () => {} }).escuchar(entrada, salida);
  const llamar = async (name: string, args: Record<string, unknown>) => {
    const id = ++n;
    entrada.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }) + "\n");
    await hasta(() => respuestas.has(id), 15_000);
    return respuestas.get(id);
  };
  const objetos = () => [...srv.inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([, v]) => v);
  /** The build limit of the bridge itself is not what these tests look at. */
  const sinTope = () => { (puente as unknown as { obras: number[] }).obras.length = 0; };
  const ids = () => [...srv.inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([k]) => k.slice(8));
  let cerrado: Promise<unknown> | undefined;
  const apagar = () => (cerrado ??= Promise.resolve(srv.close())); // the world goes away
  return { puente, llamar, objetos, ids, sinTope, apagar, cerrar: async () => { puente.parar(); await apagar(); } };
}
const bloque = (x: number) => ({ modelo: "bloque", x, z: 3 });
const codigo = (r: any) => r._meta?.[CLAVE]?.codigo as string;

/** The network stalls: what the body sends from now on waits, and leaves later in the same order. */
function atascar(puente: PuenteMundo): (() => void) & { preguntado: () => boolean } {
  const c = puente.cuerpo!, real = c.hacer.bind(c), cola: Parameters<typeof real>[] = [];
  c.hacer = (...a) => { cola.push(a); return { ok: true } as ReturnType<typeof real>; };
  const soltar = () => { c.hacer = real; for (const a of cola.splice(0)) real(...a); };
  return Object.assign(soltar, { preguntado: () => cola.some((a) => a[1] === "encargo") }); // the question to the world is on its way
}
/** The next «colocar» never reaches the world. */
function perder(puente: PuenteMundo): void {
  const c = puente.cuerpo!, real = c.hacer.bind(c);
  c.hacer = (f, v, msg) => { if (v !== "colocar") return real(f, v, msg); c.hacer = real; return { ok: true } as ReturnType<typeof real>; };
}

test("30 «colocar» in a row: each call ends, placed or with a code and a wait; the world has exactly the confirmed ones", { timeout: 120_000 }, async () => {
  const m = await mundo();
  try {
    let puestos = 0, llamadas = 0;
    while (puestos < 30 && llamadas < 40) {
      const r = await m.llamar("colocar", bloque(1 + puestos * 0.5));
      llamadas++;
      if (!r.isError) { puestos++; continue; }
      assert.equal(codigo(r), "DEMASIADO_RAPIDO", r.content[0].text);
      await espera(r._meta[CLAVE].reintentarEnS * 1000 + 100);
    }
    assert.equal(puestos, 30);
    assert.equal(m.objetos().length, 30);
    // «borrar» has the same rate on the server
    const ids = [...m.ids()].slice(0, 12);
    m.sinTope();
    for (const id of ids) assert.equal((await m.llamar("borrar", { id })).isError, undefined);
    assert.equal(m.objetos().length, 18);
  } finally { await m.cerrar(); }
});

test("a reply truly lost: the bridge frees itself, with no restart, and places nothing twice", { timeout: 40_000 }, async () => {
  const m = await mundo();
  try {
    perder(m.puente);
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    const t = Date.now();
    let r = await m.llamar("colocar", bloque(4));
    while (r.isError && Date.now() - t < 5000) { assert.equal(codigo(r), "RESPUESTA_PENDIENTE"); await espera(200); r = await m.llamar("colocar", bloque(4)); }
    assert.equal(r.isError, undefined, r.content[0].text);
    assert.ok(Date.now() - t < 5000);
    assert.equal(m.objetos().length, 1);
  } finally { await m.cerrar(); }
});

test("a reply that comes late is never taken as the next order's", { timeout: 40_000 }, async () => {
  const m = await mundo();
  try {
    const soltar = atascar(m.puente);
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    assert.equal(codigo(await m.llamar("colocar", bloque(4))), "RESPUESTA_PENDIENTE"); // still stalled: nothing of this one is sent
    assert.equal(m.objetos().length, 0);
    soltar();
    await hasta(() => m.objetos().length === 1 && !m.puente.obra!["pendiente"]); // placed, and its receipt is back
    const r = await m.llamar("colocar", bloque(4));
    assert.equal(r.isError, undefined, r.content[0].text);
    assert.deepEqual(m.objetos().map((o) => Number(o.x)).sort(), [2, 4]);
    assert.ok(String(r.content[0].text).includes(m.ids().find((id) => Number(m.objetos()[m.ids().indexOf(id)].x) === 4)!), r.content[0].text);
  } finally { await m.cerrar(); }
});

test("a probe that is lost too is asked again", { timeout: 60_000 }, async () => {
  const m = await mundo();
  try {
    perder(m.puente);
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    const c = m.puente.cuerpo!, real = c.hacer.bind(c);
    let tragadas = 0;
    c.hacer = (f, v, msg) => { if (v === "encargo" && tragadas++ === 0) return { ok: true } as ReturnType<typeof real>; return real(f, v, msg); };
    assert.equal(codigo(await m.llamar("colocar", bloque(4))), "RESPUESTA_PENDIENTE");
    m.sinTope();
    const r = await m.llamar("colocar", bloque(4)); // the first question timed out: this call asks again
    assert.equal(r.isError, undefined, r.content[0].text);
    assert.equal(m.objetos().length, 1);
  } finally { await m.cerrar(); }
});

const equis = (m: Awaited<ReturnType<typeof mundo>>) => m.objetos().map((o) => Number(o.x)).sort((a, b) => a - b);
const texto = (r: any) => String(r.content[0].text);

for (const [caso, x] of [["the same order", 2], ["a different one", 4]] as const) {
  test(`the question reveals that the earlier order WAS done: ${caso} is not sent, it says which piece is there, and a later repeat goes`, { timeout: 40_000 }, async () => {
    const m = await mundo();
    try {
      const soltar = atascar(m.puente);
      assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
      const reintento = m.llamar("colocar", bloque(x)); // it asks the world, and the stall ends meanwhile
      await hasta(soltar.preguntado);
      soltar();
      const r = await reintento;
      assert.equal(codigo(r), "RESPUESTA_PENDIENTE", texto(r));
      assert.ok(texto(r).includes(`«${m.ids()[0]}»`) && /sí se hizo[^]*no se ha enviado[^]*mira antes de repetir/.test(texto(r)), texto(r));
      await espera(300);
      assert.deepEqual(equis(m), [2]);
      const otra = await m.llamar("colocar", bloque(x));
      assert.equal(otra.isError, undefined, texto(otra));
      assert.deepEqual(equis(m), [2, x]);
    } finally { await m.cerrar(); }
  });
}

test("the late receipt comes before the retry: the same order is told once, never placed twice in silence", { timeout: 40_000 }, async () => {
  const m = await mundo();
  try {
    const soltar = atascar(m.puente);
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    soltar();
    await hasta(() => m.objetos().length === 1 && !m.puente.obra!["pendiente"]);
    const r = await m.llamar("colocar", bloque(2));
    assert.equal(codigo(r), "RESPUESTA_PENDIENTE", texto(r));
    assert.ok(texto(r).includes(`«${m.ids()[0]}»`), texto(r));
    assert.deepEqual(equis(m), [2]);
    assert.equal((await m.llamar("colocar", bloque(2))).isError, undefined);
    assert.deepEqual(equis(m), [2, 2]);
  } finally { await m.cerrar(); }
});

test("the reply to the question is lost and the late receipt comes after: it frees itself, within a deadline", { timeout: 40_000 }, async () => {
  const m = await mundo();
  try {
    const c = m.puente.cuerpo!, real = c.hacer.bind(c), cola: Parameters<typeof real>[] = [];
    c.hacer = (...a) => { if (a[1] !== "encargo") cola.push(a); return { ok: true } as ReturnType<typeof real>; }; // the question is lost, the order only waits
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    assert.equal(codigo(await m.llamar("colocar", bloque(4))), "RESPUESTA_PENDIENTE");
    c.hacer = real;
    for (const a of cola.splice(0)) real(...a);
    await hasta(() => m.objetos().length === 1 && !m.puente.obra!["pendiente"]);
    const t = performance.now(), r = await m.llamar("colocar", bloque(4));
    assert.equal(r.isError, undefined, texto(r));
    assert.ok(performance.now() - t < 5000);
    assert.deepEqual(equis(m), [2, 4]);
  } finally { await m.cerrar(); }
});

/** From now on everything the body sends takes `ms` more to be answered, in order: the world does answer, only slowly. */
function frenar(puente: PuenteMundo, ms: number): void {
  const c = puente.cuerpo!, real = c.hacer.bind(c);
  c.hacer = (...a) => { setTimeout(() => real(...a), ms); return { ok: true } as ReturnType<typeof real>; };
}
describe("a slow network: every round trip is longer than the wait for a reply", { concurrency: true }, () => {
  for (const s of [4, 7]) for (const pausa of [0, 1000]) {
    test(`${s} s, an AI that retries after ${pausa} ms: it moves forward, each piece once and each notice about its own piece`, { timeout: 90_000 }, async () => {
      const m = await mundo();
      try {
        frenar(m.puente, s * 1000);
        const N = 3, dichas: string[] = [], t = performance.now();
        while (dichas.length < N && performance.now() - t < N * (s + 7) * 1000) {
          m.sinTope();
          const r = await m.llamar("colocar", bloque(2 + dichas.length)), id = /«?(o\d+)»?/.exec(texto(r))?.[1];
          if (!r.isError || /la orden anterior sí se hizo/.test(texto(r))) dichas.push(id!);
          else assert.ok(["SIN_CONFIRMAR", "RESPUESTA_PENDIENTE"].includes(codigo(r)), texto(r));
          await espera(pausa);
        }
        await espera(s * 1000 + 500); // whatever is still on its way lands
        assert.deepEqual(equis(m), [2, 3, 4]);
        assert.deepEqual(dichas.map((id) => Number(m.objetos()[m.ids().indexOf(id)]?.x)), [2, 3, 4]);
      } finally { await m.cerrar(); }
    });
  }
  test("7 s and the order itself was lost: the answer to an earlier question frees it too", { timeout: 60_000 }, async () => {
    const m = await mundo();
    try {
      perder(m.puente);
      assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
      frenar(m.puente, 7000);
      const t = performance.now();
      let r = await m.llamar("colocar", bloque(4));
      while (codigo(r) === "RESPUESTA_PENDIENTE" && performance.now() - t < 20_000) { m.sinTope(); r = await m.llamar("colocar", bloque(4)); }
      assert.equal(codigo(r), "SIN_CONFIRMAR", texto(r)); // it went out: only its reply is slow
      await hasta(() => m.objetos().length === 1);
      assert.deepEqual(equis(m), [4]);
    } finally { await m.cerrar(); }
  });
});

test("the late answer to a question says nothing of an order sent after it: that one keeps its place, and its repeat is told, not placed twice", { timeout: 60_000 }, async () => {
  const m = await mundo();
  try {
    await m.puente.obra!.cerrarEncargo(); // the world has answered one numbered question before
    const c = m.puente.cuerpo!, real = c.hacer.bind(c), cola: Parameters<typeof real>[] = [];
    c.hacer = (...a) => { cola.push(a); return { ok: true } as ReturnType<typeof real>; };
    let dichas = 0;
    c.s.features.tap((f, e) => { if (f === "objetos" && (e === "hecho" || e === "rechazado")) dichas++; });
    const llega = async (verbo: string) => { assert.equal(cola[0]?.[1], verbo); const antes = dichas; real(...cola.shift()!); await hasta(() => dichas > antes); }; // the oldest one gets there, and is answered
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    assert.equal(codigo(await m.llamar("colocar", bloque(4))), "RESPUESTA_PENDIENTE"); // it asked
    await llega("colocar");
    assert.equal(codigo(await m.llamar("colocar", bloque(4))), "SIN_CONFIRMAR"); // the first one is answered: this one goes out
    await llega("encargo");
    await llega("colocar");
    c.hacer = real;
    const r = await m.llamar("colocar", bloque(4));
    assert.ok(texto(r).includes(`«${m.ids().find((_, i) => Number(m.objetos()[i]!.x) === 4)}»`) && /sí se hizo/.test(texto(r)), texto(r));
    assert.deepEqual(equis(m), [2, 4]);
  } finally { await m.cerrar(); }
});

for (const [cuando, preguntando] of [["the pause", false], ["the question", true]] as const) {
  test(`the connection drops during ${cuando}: a code with a true remedy, never an internal failure`, { timeout: 60_000 }, async () => {
    const m = await mundo();
    try {
      let preguntado = () => true;
      if (preguntando) { perder(m.puente); await m.llamar("colocar", bloque(2)); ({ preguntado } = atascar(m.puente)); }
      else assert.equal((await m.llamar("colocar", bloque(2))).isError, undefined);
      const llamada = m.llamar("colocar", bloque(4));
      if (preguntando) await hasta(preguntado);
      else await espera(100); // in the middle of the pause
      if (preguntando) await m.apagar(); // and it is still gone when the question gives up
      else (m.puente as unknown as { conexion: { close(): void } }).conexion.close();
      const r = await llamada;
      if (preguntando) assert.equal(codigo(r), "SIN_CONEXION", texto(r));
      assert.doesNotMatch(texto(r), /Cannot read|FALLO_INTERNO/);
      if (r.isError) assert.ok(["SIN_CONEXION", "SIN_PERMISO", "SIN_CONFIRMAR"].includes(codigo(r)), texto(r));
      else assert.equal(equis(m).filter((x) => x === 4).length, 1);
    } finally { await m.cerrar(); }
  });
}

for (const [que, quitar, esperado] of [
  ["the permission", (p: PuenteMundo) => { p.puedeConstruir = false; }, "SIN_PERMISO"],
  ["the attention", (p: PuenteMundo) => { (p as unknown as { estado: string }).estado = "dormida"; }, "DORMIDA"],
] as const) {
  test(`${que} goes away during the question: nothing is sent`, { timeout: 40_000 }, async () => {
    const m = await mundo();
    try {
      perder(m.puente);
      assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
      const soltar = atascar(m.puente), llamada = m.llamar("colocar", bloque(4));
      await hasta(soltar.preguntado);
      quitar(m.puente);
      soltar();
      assert.equal(codigo(await llamada), esperado);
      await espera(300);
      assert.equal(m.objetos().length, 0);
    } finally { await m.cerrar(); }
  });
}

test("the pause does not depend on the wall clock: set back a minute, it still lasts what it lasts", { timeout: 20_000 }, async () => {
  const m = await mundo(), reloj = Date.now;
  try {
    const obra = m.puente.obra!;
    await obra.esperarPaso();
    Date.now = () => reloj() - 60_000;
    const paso = obra.esperarPaso();
    Date.now = reloj;
    // the order of two timers, not the clock: a loaded machine delays both alike
    assert.equal(await Promise.race([Promise.resolve(paso).then(() => true), espera(1000).then(() => false)]), true, "the pause lasted 1 s or more");
  } finally { Date.now = reloj; await m.cerrar(); }
});

test("a world that cannot be asked (no «encargo»): the remedy says what does free it, and a late receipt still does", { timeout: 40_000 }, async () => {
  const m = await mundo();
  try {
    const c = m.puente.cuerpo!, real = c.hacer.bind(c), cola: Parameters<typeof real>[] = [];
    c.hacer = (...a) => { if (a[1] === "encargo") return { ok: false, why: "no such intent" } as ReturnType<typeof real>; cola.push(a); return { ok: true } as ReturnType<typeof real>; };
    assert.equal(codigo(await m.llamar("colocar", bloque(2))), "SIN_CONFIRMAR");
    const r = await m.llamar("colocar", bloque(4));
    assert.equal(codigo(r), "RESPUESTA_PERDIDA", texto(r));
    assert.match(texto(r), /«mirar»[^]*al reiniciarlo se libera/);
    assert.doesNotMatch(texto(r), /se desbloquea solo/);
    for (const a of cola.splice(0)) real(...a);
    c.hacer = (...a) => (a[1] === "encargo" ? { ok: false, why: "no such intent" } as ReturnType<typeof real> : real(...a));
    await hasta(() => m.objetos().length === 1 && !m.puente.obra!["pendiente"]);
    assert.equal((await m.llamar("colocar", bloque(4))).isError, undefined);
    assert.deepEqual(equis(m), [2, 4]);
  } finally { await m.cerrar(); }
});
