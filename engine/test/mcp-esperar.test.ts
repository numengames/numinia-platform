// `esperar` (A06-M3): the call comes back when the thing happens, and «llegada» is answered only when the body IS at its point:
// a blocked way, a stopped walk, a changed one and a run-out time each say so. Real bridge, in-memory world. No network, no model.
import "./en-castellano.ts";
import { tr } from "../packages/agent/src/fuente.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { correrBanco, jugadorReferencia } from "../tools/banco-ia.ts";
import { ESQUEMA_ESPERAR, AVISO_DATOS } from "../packages/agent/src/mcp-esquemas.ts";
import { espera, hasta, montar, validar } from "./mcp-arnes.ts";

type Datos = { hasta: string; ocurrio: boolean; motivo: string; faltan?: number; lineas?: { texto: string }[] };
type Mundo = Awaited<ReturnType<typeof montar>>;
let id = 100;
async function pedir(m: Mundo, name: string, args: Record<string, unknown> = {}, ms = 15_000): Promise<{ texto: string; datos: Datos }> {
  const n = ++id;
  m.mcp.llamar(n, name, args);
  await hasta(() => m.mcp.de(n), ms);
  const r = m.mcp.de(n)!.result as unknown as { content: { text: string }[]; structuredContent?: Datos; isError?: boolean };
  assert.equal(r.isError, undefined, r.content[0].text);
  return { texto: r.content[0].text, datos: r.structuredContent! };
}
const donde = (m: Mundo) => m.puente.cuerpo!.posicion();

test("waiting for the arrival: it comes back when the body is there, also if asked after getting there", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    await pedir(m, "ir_a", { x: 3, z: 0 });
    const r = await pedir(m, "esperar", { hasta: "llegada" });
    assert.deepEqual([r.datos.ocurrio, r.datos.motivo], [true, "llegada"], r.texto);
    assert.ok(Math.hypot(donde(m).x - 3, donde(m).z) <= 0.75);
    assert.match(r.texto, /^Has llegado/);
    assert.equal((await pedir(m, "esperar", { hasta: "llegada" })).datos.motivo, "llegada");
  } finally { m.cerrarTodo(); }
});

test("a blocked way says so, and never «llegada»", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    await pedir(m, "colocar", { modelo: "bloque", x: 0, z: 8, escala: 10 });
    const [pared] = m.objetos();
    const idPared = [...m.inst.features.allState()].find(([k]) => k.startsWith("objetos:"))![0].slice("objetos:".length);
    assert.ok(pared);
    assert.equal(m.puente.cuerpo!.hacer("objetos", "ajustar", { id: idPared, solido: true, colision: "caja", bx0: -0.5, by0: 0, bz0: -0.5, bx1: 0.5, by1: 1, bz1: 0.5 }).ok, true);
    await hasta(() => m.objetos()[0]?.solido === true);
    await pedir(m, "ir_a", { x: 0, z: 10 });
    const r = await pedir(m, "esperar", { hasta: "llegada" });
    assert.deepEqual([r.datos.ocurrio, r.datos.motivo], [false, "bloqueada"], r.texto);
    assert.ok(donde(m).z < 4 && r.datos.faltan! > 6, `stopped at z ${donde(m).z}`);
    assert.match(r.texto, /bloqueado/);
    assert.doesNotMatch(r.texto, /Has llegado/);
  } finally { m.cerrarTodo(); }
});

for (const [cuando, z] of [["right after the jump", 18], ["after walking free", 30]] as const) {
  test(`teleported mid-walk and stuck ${cuando}: «bloqueada», not «movido»`, { timeout: 40_000 }, async () => {
    const m = await montar();
    try {
      await pedir(m, "colocar", { modelo: "bloque", x: 0, z: 8, escala: 10 });
      const id = [...m.inst.features.allState()].find(([k]) => k.startsWith("objetos:"))![0].slice("objetos:".length);
      assert.equal(m.puente.cuerpo!.hacer("objetos", "ajustar", { id, solido: true, colision: "caja", bx0: -0.5, by0: 0, bz0: -0.5, bx1: 0.5, by1: 1, bz1: 0.5 }).ok, true);
      await hasta(() => m.objetos()[0]?.solido === true);
      const mover = (x: number, z: number) => assert.ok(m.inst.teletransportar(m.puente.cuerpo!.entidad, { x, y: 0, z }));
      mover(-20, 0);
      await hasta(() => donde(m).x < -19);
      await pedir(m, "ir_a", { x: 0, z: 0 });
      m.mcp.llamar(1, "esperar", { hasta: "llegada" });
      await hasta(() => donde(m).x > -18, 10_000);
      mover(0, z);
      await hasta(() => m.mcp.de(1), 25_000);
      const r = texto(m, 1);
      assert.equal(r.structuredContent!.motivo, "bloqueada", r.content[0].text);
      assert.match(r.content[0].text, /bloqueado.*«ir_a»/);
    } finally { m.cerrarTodo(); }
  });
}

test("a run-out time, a stopped walk, a changed walk and no walk at all are told apart from the arrival", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    assert.equal((await pedir(m, "esperar", { hasta: "llegada" })).datos.motivo, "sin_destino");
    await pedir(m, "ir_a", { x: 30, z: 0 });
    const corta = await pedir(m, "esperar", { hasta: "llegada", segundos: 1 });
    assert.deepEqual([corta.datos.ocurrio, corta.datos.motivo], [false, "tiempo"], corta.texto);
    assert.match(corta.texto, /Se agotó el plazo/);
    const n = ++id;
    m.mcp.llamar(n, "esperar", { hasta: "llegada" });
    await hasta(() => m.puente.esperando === 1);
    await pedir(m, "parar");
    await hasta(() => m.mcp.de(n));
    assert.match(m.mcp.de(n)!.result!.content[0].text, /^No he llegado: dejé de andar/);
    assert.equal((await pedir(m, "esperar", { hasta: "llegada" })).datos.motivo, "parada");
    await pedir(m, "ir_a", { x: 30, z: 0 });
    const k = ++id;
    m.mcp.llamar(k, "esperar", { hasta: "llegada" });
    await hasta(() => m.puente.esperando === 1);
    await pedir(m, "ir_a", { x: -3, z: 0 });
    await hasta(() => m.mcp.de(k));
    assert.match(m.mcp.de(k)!.result!.content[0].text, /cambió el camino/);
  } finally { m.cerrarTodo(); }
});

test("the wait can be cancelled: no response, and the walk and the pending call stay as they were", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(2, 0);
    m.puente.buzon.leer();
    await pedir(m, "ir_a", { x: 30, z: 0 });
    for (const [n, que] of [[1, "llegada"], [2, "llamada"], [3, "mundo"]] as const) m.mcp.llamar(n, "esperar", { hasta: que });
    await hasta(() => m.puente.esperando === 3);
    for (const n of [1, 2, 3]) m.mcp.cancelar(n);
    await hasta(() => m.puente.esperando === 0, 500);
    assert.deepEqual(luis.chat.chat.decir("/ada ¿me ayudas?"), { ok: true });
    await hasta(() => m.puente.buzon.pendientes().llamadas.length === 1);
    await espera(200);
    assert.deepEqual([1, 2, 3].map((n) => m.mcp.de(n)), [undefined, undefined, undefined]);
    assert.equal(m.puente.cuerpo!.meta?.tipo, "ir");
    const r = await pedir(m, "esperar", { hasta: "llamada" });
    assert.deepEqual([r.datos.ocurrio, r.datos.motivo], [true, "llamada"]);
    assert.match(r.texto, /¿me ayudas\?/);
  } finally { m.cerrarTodo(); }
});

test("waiting for the world: the next line it says, once; then the time runs out", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    await pedir(m, "oir");
    const n = ++id;
    m.mcp.llamar(n, "esperar", { hasta: "mundo" });
    await espera(150);
    assert.equal(m.mcp.de(n), undefined);
    (m.puente as unknown as { oir: (a: string, b: string, c: string) => void }).oir("misiones", "Misión completada", "mundo");
    await hasta(() => m.mcp.de(n));
    assert.match(m.mcp.de(n)!.result!.content[0].text, /<material[^>]*>[\s\S]*Misión completada/);
    assert.equal((await pedir(m, "esperar", { hasta: "mundo", segundos: 1 })).datos.motivo, "tiempo");
  } finally { m.cerrarTodo(); }
});

test("the reference player scores 3/3 on J1-J3 (walk, press, talk) in 15 tool calls or fewer", async () => {
  const r = await correrBanco({ player: jugadorReferencia, only: ["J1", "J2", "J3"] });
  assert.equal(r.score, "3/3");
  assert.ok(r.totals.calls <= 15, `${r.totals.calls} calls`);
});

const texto = (m: Mundo, n: number) => (m.mcp.de(n)!.result as unknown as { content: { text: string }[]; structuredContent?: Datos; isError?: boolean });

test("several waits at once: each gets the whole event", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(2, 0);
    m.puente.buzon.leer();
    await pedir(m, "oir");
    m.mcp.llamar(1, "esperar", { hasta: "mundo" });
    m.mcp.llamar(2, "esperar", { hasta: "mundo" });
    await hasta(() => m.puente.esperando === 2);
    (m.puente as unknown as { oir: (a: string, b: string, c: string) => void }).oir("misiones", "Misión completada", "mundo");
    await hasta(() => m.mcp.de(1) && m.mcp.de(2));
    for (const n of [1, 2]) {
      assert.equal(texto(m, n).isError, undefined, texto(m, n).content[0].text);
      assert.match(texto(m, n).content[0].text, /Misión completada/);
      assert.equal(texto(m, n).structuredContent!.lineas!.length, 1);
    }
    m.mcp.llamar(3, "esperar", { hasta: "llamada" });
    m.mcp.llamar(4, "esperar", { hasta: "llamada" });
    let oyendo = false;
    const esperar = m.puente.buzon.esperar.bind(m.puente.buzon);
    m.puente.buzon.esperar = (s, señal) => { oyendo = true; return esperar(s, señal); };
    m.mcp.llamar(5, "esperar_llamada", {});
    await hasta(() => oyendo && m.puente.esperando === 2);
    assert.deepEqual(luis.chat.chat.decir("/ada ¿me ayudas?"), { ok: true });
    await hasta(() => m.mcp.de(3) && m.mcp.de(4) && m.mcp.de(5));
    for (const n of [3, 4, 5]) assert.match(texto(m, n).content[0].text, /¿me ayudas\?/, `wait ${n}`);
    assert.equal(m.puente.buzon.pendientes().llamadas.length, 0);
  } finally { m.cerrarTodo(); }
});

test("a teleported body that keeps walking is not «bloqueada»; moved away after arriving says «te han movido»", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    const mover = (x: number) => assert.ok(m.inst.teletransportar(m.puente.cuerpo!.entidad, { x, y: 0, z: 0 }));
    await pedir(m, "ir_a", { x: 10, z: 0 });
    m.mcp.llamar(1, "esperar", { hasta: "llegada" });
    await hasta(() => donde(m).x > 4, 10_000);
    mover(-12);
    await hasta(() => m.mcp.de(1), 20_000);
    assert.equal(texto(m, 1).structuredContent!.motivo, "llegada", texto(m, 1).content[0].text);
    await hasta(() => m.puente.cuerpo!.meta === null);
    mover(-5);
    await hasta(() => Math.abs(donde(m).x + 5) < 0.5);
    const r = await pedir(m, "esperar", { hasta: "llegada" });
    assert.deepEqual([r.datos.ocurrio, r.datos.motivo], [false, "movido"], r.texto);
    assert.match(r.texto, /Te han movido.*«ir_a»/);
  } finally { m.cerrarTodo(); }
});

test("the data carries what the text says, flagged as untrusted, and only then is the call read", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(2, 0);
    m.puente.buzon.leer();
    await pedir(m, "oir");
    assert.deepEqual(luis.chat.chat.decir("/ada ¿me ayudas?"), { ok: true });
    await hasta(() => m.puente.buzon.pendientes().llamadas.length === 1);
    const r = await pedir(m, "esperar", { hasta: "llamada" });
    const d = r.datos as Datos & { aviso?: string; llamadas?: { nombre: string; texto: string }[] };
    assert.equal(d.aviso, tr(AVISO_DATOS));
    assert.equal(d.llamadas?.[0].texto, "¿me ayudas?");
    assert.ok(d.llamadas![0].nombre && r.texto.includes(d.llamadas![0].nombre));
    assert.deepEqual(validar(ESQUEMA_ESPERAR, d), []);
    assert.equal(m.puente.buzon.pendientes().llamadas.length, 0);
    (m.puente as unknown as { oir: (a: string, b: string, c: string) => void }).oir("misiones", "Hecho", "mundo");
    const w = (await pedir(m, "esperar", { hasta: "mundo" })).datos as Datos & { aviso?: string };
    assert.equal(w.aviso, tr(AVISO_DATOS));
    assert.deepEqual(validar(ESQUEMA_ESPERAR, w), []);
  } finally { m.cerrarTodo(); }
});
