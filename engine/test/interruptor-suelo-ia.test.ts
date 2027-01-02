// Switching the base space or nature on or off follows the owner's setting about AIs (/ia-ajeno), like the environment.
// Headless: real roles, real pages and an AI over loopback, the real world folder writer on a temp dir.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { leerMundo, escribirMundo } from "../packages/server/src/mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import chat from "../features/chat/server.ts";
import espacioBase from "../features/espaciobase/server.ts";
import naturaleza from "../features/naturaleza/server.ts";
import { conMundo } from "../features/mundo.ts";
import { carpeta } from "./util/tmp.ts";
import { trasContestar } from "./util/confirma.ts";

const ADMIN = "codigo-de-administracion-largo";
const sign = signer("una-clave-de-prueba-larga");
const BASE = { schema: "numinia-engine/espacio-base@1", activa: true, semilla: 42 };
const NO = {
  es: {
    base: "El espacio base es del mundo: para encenderlo o apagarlo, una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
    nat: "La naturaleza es del mundo: para encenderla o apagarla, una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
  },
  en: {
    base: "The base space belongs to the world: to switch it on or off, an AI needs the world owner's yes (/ia-ajeno sí).",
    nat: "Nature belongs to the world: to switch it on or off, an AI needs the world owner's yes (/ia-ajeno sí).",
  },
};

function mundo(ficheros: Record<string, unknown> = { "espacio-base.json": BASE }, idioma: "es" | "en" = "es") {
  const dir = carpeta("suelo-ia-");
  for (const [f, v] of Object.entries(ficheros)) writeFileSync(join(dir, f), JSON.stringify(v));
  const ahora = () => Date.parse("2026-12-27T00:00:00Z"), log = () => {};
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, idioma, log });
  let semilla = 0, hueco = 0;
  const inst = new Instance({
    seed: 3, capacity: 8, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 }, identitySign: sign, now: ahora, log,
    random: () => (++semilla * 23 % 61) / 61, agentes: { sign, nombre: (id) => id }, puede: roles.puede,
    features: [chat, roles.part, ...conMundo([espacioBase, naturaleza], leerMundo(dir, log), log, escribirMundo(dir, log), { idioma })],
  });
  const paginas: (() => void)[] = [];
  const pump = (n = 24) => { for (let i = 0; i < n; i++) { for (const p of paginas) p(); inst.tick(); for (const p of paginas) p(); } };
  const conectar = (s: ClientSession, paso: () => void) => {
    const rechazos: string[] = [], avisos: string[] = [];
    s.features.tap((f, e, m) => { if (e === "rechazado") rechazos.push(String(m.motivo)); if (f === "chat" && e === "aviso") avisos.push(String(m.texto)); });
    paginas.push(paso);
    /** Sends it and returns the refusals it got ([] = accepted). */
    const hacer = (pieza: string, verbo: string, msg: Msg = {}) => {
      const antes = rechazos.length;
      assert.ok(s.features.send(pieza, verbo, msg).ok, verbo); pump();
      return rechazos.slice(antes);
    };
    return { s, hacer, rechazos, avisos, orden: (texto: string) => { hacer("chat", "decir", { texto }); } };
  };
  const persona = () => {
    let token: string | null = null;
    const t = inst.join(hueco++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
    return conectar(s, () => { t.flush(); s.tick(0, 0); });
  };
  const ia = () => {
    const t = inst.join(hueco++), c = new Cuerpo(t, emitirAgente(sign, "alfa", today(ahora())));
    return conectar(c.s, () => { t.flush(); c.paso(); });
  };
  const p = persona(), a = ia();
  pump();
  const permitir = () => { p.hacer("chat", "decir", { texto: `/dueño ${ADMIN}` }); p.hacer("chat", "decir", { texto: "/ia-ajeno sí" }); };
  const foto = () => JSON.stringify({
    estado: [...inst.features.allState()].filter(([k]) => k.startsWith("espacio-base:") || k.startsWith("naturaleza:")),
    ficheros: readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f), "utf8")]),
  });
  const activa = (pieza: string) => new Map(inst.features.allState()).get(`${pieza}:mundo`)?.activa === true;
  /** The AI asks, is told exactly `motivo`, and neither the state nor the folder moves. */
  const negado = (pieza: string, verbo: string, msg: Msg, motivo: string) => {
    const antes = foto();
    assert.deepEqual(a.hacer(pieza, verbo, msg), [motivo], `${pieza}.${verbo}`);
    assert.equal(foto(), antes, `${pieza}.${verbo} changed nothing`);
  };
  /** D-186: a person is asked first; after their yes the piece still refuses with `motivo`. */
  const negadoTrasSi = (pieza: string, verbo: string, msg: Msg, motivo: string) => {
    const antes = foto();
    assert.deepEqual(trasContestar(a, p, () => a.hacer(pieza, verbo, msg), foto, { idioma }), [motivo], `${pieza}.${verbo}`);
    assert.equal(foto(), antes, `${pieza}.${verbo} changed nothing`);
  };
  return { dir, pump, p, a, permitir, foto, activa, negado, negadoTrasSi };
}

for (const idioma of ["es", "en"] as const) {
  test(`setting off (${idioma}): an AI does not switch the base space off, on, or back on by restoring it`, () => {
    const m = mundo(undefined, idioma), no = NO[idioma].base;
    assert.equal(m.activa("espacio-base"), true, "a new world has it on");
    m.negado("espacio-base", "encender", { activa: false }, no);
    assert.deepEqual(m.p.hacer("espacio-base", "encender", { activa: false }), []);
    m.negado("espacio-base", "encender", { activa: true }, no);
    m.negadoTrasSi("espacio-base", "restaurar", {}, no);
    assert.deepEqual(trasContestar(m.a, m.p, () => m.a.hacer("espacio-base", "restaurar"), m.foto, { respuesta: "denegar", idioma }), []);
    assert.equal(m.activa("espacio-base"), false, "a person's no");
  });

  test(`setting off (${idioma}): an AI does not switch nature on or off`, () => {
    const m = mundo(undefined, idioma), no = NO[idioma].nat;
    m.negado("naturaleza", "encender", { activa: true }, no); // no file yet: none is created
    assert.deepEqual(m.p.hacer("naturaleza", "encender", { activa: true }), []);
    m.negado("naturaleza", "encender", { activa: false }, no);
  });
}

test("the refusals fit the reason field whole (160 bytes; the pieces cut at 150)", () => {
  for (const t of Object.values(NO).flatMap((x) => Object.values(x))) assert.ok(Buffer.byteLength(t) <= 150, `${Buffer.byteLength(t)}: ${t}`);
});

test("setting off: an order that would switch it by another way is refused too (a seed with no file; a file edited by hand)", () => {
  const sinFichero = mundo({});
  sinFichero.negado("espacio-base", "semilla", { semilla: 7 }, NO.es.base); // the file it would create has it on
  const m = mundo({ "espacio-base.json": BASE, "naturaleza.json": { activa: false } });
  writeFileSync(join(m.dir, "espacio-base.json"), JSON.stringify({ ...BASE, activa: false }));
  writeFileSync(join(m.dir, "naturaleza.json"), JSON.stringify({ activa: true }));
  m.negado("espacio-base", "semilla", { semilla: 7 }, NO.es.base);
  m.negado("espacio-base", "encender", { activa: true }, NO.es.base); // the file says off
  m.negado("naturaleza", "encender", { activa: false }, NO.es.nat); // the world shows it off
});

test("setting off: what does not switch anything stays as it was for an AI", () => {
  const m = mundo();
  assert.deepEqual(m.a.hacer("espacio-base", "semilla", { semilla: 7 }), []);
  const sembrado = m.foto();
  assert.deepEqual(trasContestar(m.a, m.p, () => m.a.hacer("espacio-base", "restaurar"), m.foto), []);
  assert.notEqual(m.foto(), sembrado, "with a person's yes it is restored");
  assert.deepEqual(m.a.hacer("espacio-base", "encender", { activa: true }), []);
  assert.deepEqual(m.a.hacer("naturaleza", "encender", { activa: false }), []);
  assert.equal(m.activa("espacio-base"), true);
  assert.equal(m.activa("naturaleza"), false);
});

test("setting on: the AI switches both; setting off: a person still does", () => {
  for (const quien of ["ia", "persona"] as const) {
    const m = mundo();
    if (quien === "ia") m.permitir();
    const q = quien === "ia" ? m.a : m.p;
    const pon = (pieza: string, verbo: string, msg: Msg, queda: boolean) => {
      const pide = () => q.hacer(pieza, verbo, msg);
      assert.deepEqual(quien === "ia" && verbo === "restaurar" ? trasContestar(m.a, m.p, pide, m.foto) : pide(), [], `${quien} ${pieza}.${verbo}`);
      assert.equal(m.activa(pieza), queda, `${quien} ${pieza}.${verbo}`);
      assert.equal(JSON.parse(readFileSync(join(m.dir, `${pieza}.json`), "utf8")).activa, queda);
    };
    pon("espacio-base", "encender", { activa: false }, false);
    pon("espacio-base", "restaurar", {}, true);
    pon("naturaleza", "encender", { activa: true }, true);
    pon("naturaleza", "encender", { activa: false }, false);
  }
});
