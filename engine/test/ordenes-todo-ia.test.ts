// The orders that take everything (and the ones on a single element) follow the owner's setting about AIs (/ia-ajeno).
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Msg, ServerPart } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import chat from "../features/chat/server.ts";
import elementosDeCasa, { crearElementos } from "../features/elementos/server.ts";
import entornoDeCasa, { crearEntorno } from "../features/entorno/server.ts";
import { crearDirector } from "../features/director/server.ts";
import { trasContestar } from "./util/confirma.ts";

const ADMIN = "codigo-de-administracion-largo";
const sign = signer("una-clave-de-prueba-larga");
const AGUA = { tipo: "agua", x: 1, y: 0, z: 1, ancho: 2, largo: 2, alto: 1, tamano: 1, giro: 0, color: 1, intensidad: 1, nombre: "poza" };

function mundo(piezas: ServerPart[] = [crearElementos({ elementos: [{ tipo: "fuego", x: 5, z: 5 }] }), crearEntorno()]) {
  const ahora = () => Date.parse("2026-12-23T00:00:00Z");
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, log: () => {} });
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, identitySign: sign, now: ahora, agentes: { sign, nombre: (id) => id }, puede: roles.puede, log: () => {}, features: [chat, ...piezas, roles.part] });
  const paginas: (() => void)[] = [];
  const pump = () => { for (let i = 0; i < 6; i++) { for (const p of paginas) p(); inst.tick(); for (const p of paginas) p(); } };
  const estado = (pieza: string) => new Map([...inst.features.allState()].filter(([k]) => k.startsWith(`${pieza}:`)).map(([k, v]) => [k.slice(pieza.length + 1), v as Msg]));
  const foto = () => JSON.stringify([[...estado("elementos")], [...estado("entorno")]]);
  let hueco = 0;
  const conectar = (t: ReturnType<Instance["join"]>, s: ClientSession, paso: () => void) => {
    const rechazos: string[] = [], hechos: string[] = [], avisos: string[] = [];
    s.features.tap((f, e, m) => {
      if (f === "chat" && e === "aviso") avisos.push(String(m.texto));
      if (e === "rechazado") rechazos.push(String(m.motivo));
      if (f === "elementos" && e === "hecho") hechos.push(String(m.id));
    });
    paginas.push(paso);
    const hacer = (pieza: string, verbo: string, msg: Msg = {}) => { assert.ok(s.features.send(pieza, verbo, msg).ok, verbo); pump(); };
    const poner = () => { hacer("elementos", "poner", AGUA); return hechos.at(-1)!; };
    return { hacer, poner, rechazos, avisos, orden: (texto: string) => hacer("chat", "decir", { texto }) };
  };
  const persona = () => {
    let token: string | null = null;
    const t = inst.join(hueco++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
    return conectar(t, s, () => { t.flush(); s.tick(0, 0); });
  };
  const ia = (id: string) => {
    const t = inst.join(hueco++), c = new Cuerpo(t, emitirAgente(sign, id, today(ahora())));
    return conectar(t, c.s, () => { t.flush(); c.paso(); });
  };
  return { pump, estado, foto, persona, ia };
}

/** Something placed by somebody else and an environment somebody else chose. */
function obra() {
  const w = mundo(), p = w.persona(), a = w.ia("alfa");
  w.pump();
  const dePersona = p.poner();
  p.hacer("entorno", "preset", { nombre: "noche" });
  return { ...w, p, a, dePersona };
}

test("an AI, the owner's setting off: emptying and restoring are refused, nothing changes and the refusal says how to ask", () => {
  const { a, foto, estado } = obra();
  a.poner();
  const antes = foto();
  a.hacer("elementos", "vaciar");
  a.hacer("entorno", "restaurar");
  assert.equal(foto(), antes);
  assert.equal(estado("entorno").get("zona")!.preset, "noche");
  assert.equal(a.rechazos.length, 2);
  for (const r of a.rechazos) assert.match(r, /una IA .*dueño del mundo \(\/ia-ajeno sí\)/);
});

test("an AI, the owner's setting on: emptying and restoring are accepted", () => {
  const { a, p, estado, foto } = obra();
  p.orden(`/dueño ${ADMIN}`);
  p.orden("/ia-ajeno sí");
  // D-186: the setting lets it ask; a person still says yes to each
  assert.deepEqual(trasContestar(a, p, () => a.hacer("elementos", "vaciar"), foto), []);
  assert.deepEqual(trasContestar(a, p, () => a.hacer("entorno", "restaurar"), foto), []);
  assert.equal(estado("elementos").size, 0);
  assert.notEqual(estado("entorno").get("zona")!.preset, "noche");
  const otra = obra();
  otra.p.orden(`/dueño ${ADMIN}`);
  otra.p.orden("/ia-ajeno sí");
  assert.deepEqual(trasContestar(otra.a, otra.p, () => otra.a.hacer("elementos", "vaciar"), otra.foto, { respuesta: "denegar" }), []);
  assert.ok(otra.estado("elementos").has(otra.dePersona), "a person's no");
});

test("a person who may build keeps emptying and restoring, an AI's element included", () => {
  const { a, p, estado, dePersona } = obra();
  const deIA = a.poner();
  p.hacer("elementos", "quitar", { id: deIA });
  p.hacer("elementos", "vaciar");
  p.hacer("entorno", "restaurar");
  assert.equal(estado("elementos").has(dePersona), false);
  assert.equal(estado("elementos").size, 0);
  assert.notEqual(estado("entorno").get("zona")!.preset, "noche");
  assert.deepEqual(p.rechazos, []);
});

test("one element: an AI changes and removes its own, not a person's, another AI's nor the world's own", () => {
  const w = obra(), b = w.ia("beta");
  w.pump();
  const deWorld = [...w.estado("elementos").keys()].find((id) => id !== w.dePersona)!, deB = b.poner(), deA = w.a.poner();
  for (const id of [w.dePersona, deWorld, deB]) {
    for (const verbo of ["cambiar", "quitar"]) {
      const antes = w.foto(), n = w.a.rechazos.length;
      w.a.hacer("elementos", verbo, verbo === "cambiar" ? { ...AGUA, id, x: 9 } : { id });
      assert.equal(w.foto(), antes, `${verbo} ${id}`);
      assert.match(w.a.rechazos[n] ?? "", /es de otro: una IA .*\/ia-ajeno sí/, `${verbo} ${id}`);
    }
  }
  w.a.hacer("elementos", "cambiar", { ...AGUA, id: deA, x: 9 });
  assert.equal(w.estado("elementos").get(deA)!.x, 9);
  w.a.hacer("elementos", "quitar", { id: deA });
  assert.equal(w.estado("elementos").has(deA), false);
});

test("the refusals are in the world's language, the one its world folder states", () => {
  const en = [elementosDeCasa, entornoDeCasa].map((p) => p.world!.load({ language: "en", read: () => undefined, io: {} } as never)!);
  const { pump, persona, ia } = mundo(en);
  const p = persona(), a = ia("alfa");
  pump();
  const id = p.poner();
  a.hacer("elementos", "vaciar");
  a.hacer("elementos", "quitar", { id });
  a.hacer("entorno", "restaurar");
  assert.equal(a.rechazos.length, 3);
  for (const r of a.rechazos) assert.match(r, /an AI .*\/ia-ajeno sí|AI cannot .*\/ia-ajeno sí/i);
});

/** The environment as it stands, and every value of it (what `ajustar` sends). */
const zona = (w: ReturnType<typeof obra>) => w.estado("entorno").get("zona")!;

test("an AI, the owner's setting off: preset and ajustar are refused, the environment stays and the refusal says how to ask", () => {
  const w = obra();
  const antes = w.foto();
  w.a.hacer("entorno", "preset", { nombre: "día" });
  w.a.hacer("entorno", "ajustar", { ...zona(w), hora: 3 });
  assert.equal(w.foto(), antes);
  assert.equal(w.a.rechazos.length, 2);
  for (const r of w.a.rechazos) {
    assert.match(r, /una IA necesita permiso del dueño del mundo \(\/ia-ajeno sí\)/);
    assert.ok(new TextEncoder().encode(r).length <= 160, r);
  }
});

test("an AI, the owner's setting on: preset and ajustar are accepted", () => {
  const w = obra();
  w.p.orden(`/dueño ${ADMIN}`);
  w.p.orden("/ia-ajeno sí");
  w.a.hacer("entorno", "preset", { nombre: "día" });
  assert.equal(zona(w).preset, "día");
  w.a.hacer("entorno", "ajustar", { ...zona(w), hora: 3 });
  assert.equal(zona(w).hora, 3);
  assert.deepEqual(w.a.rechazos, []);
});

test("a person who may build keeps choosing a preset and adjusting it", () => {
  const w = obra();
  w.p.hacer("entorno", "preset", { nombre: "día" });
  assert.equal(zona(w).preset, "día");
  w.p.hacer("entorno", "ajustar", { ...zona(w), hora: 3 });
  assert.equal(zona(w).hora, 3);
  assert.deepEqual(w.p.rechazos, []);
});

test("a person who only directs keeps changing the environment", () => {
  const ana = crearEntorno();
  const ahora = () => Date.parse("2026-12-23T00:00:00Z");
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, identitySign: sign, now: ahora, puede: (_w, accion) => accion === "dirigir", log: () => {}, features: [ana] });
  const t = inst.join(0), s = new ClientSession(t, { identity: { load: () => null, save: () => {} } });
  const pump = () => { for (let i = 0; i < 6; i++) { t.flush(); s.tick(0, 0); inst.tick(); t.flush(); s.tick(0, 0); } };
  const actual = () => new Map(inst.features.allState()).get("entorno:zona") as Msg;
  pump();
  assert.ok(s.features.send("entorno", "preset", { nombre: "noche" }).ok); pump();
  assert.equal(actual().preset, "noche");
  assert.ok(s.features.send("entorno", "ajustar", { ...actual(), hora: 3 }).ok); pump();
  assert.equal(actual().hora, 3);
});

test("an AI does not reach the director's scenes either, so the environment stays", () => {
  const w = mundo([crearEntorno(), crearDirector()]), a = w.ia("alfa");
  w.pump();
  const antes = w.foto();
  a.hacer("director", "escena", { id: "noche" });
  a.orden("/escena noche");
  assert.equal(w.foto(), antes);
});

test("the refusal of preset and ajustar is in the world's language", () => {
  const w = mundo([entornoDeCasa.world!.load({ language: "en", read: () => undefined, io: {} } as never)!]), a = w.ia("alfa");
  w.pump();
  const antes = w.foto();
  a.hacer("entorno", "preset", { nombre: "noche" });
  a.hacer("entorno", "ajustar", { ...w.estado("entorno").get("zona")!, hora: 3 });
  assert.equal(w.foto(), antes);
  assert.equal(a.rechazos.length, 2);
  for (const r of a.rechazos) assert.match(r, /an AI needs the world owner's yes \(\/ia-ajeno sí\)/);
});
