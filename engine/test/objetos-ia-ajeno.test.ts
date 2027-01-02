// A06-M8: an AI changes only what IT placed, unless the world's owner says otherwise (/ia-ajeno). People keep what they could do.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Mente } from "../packages/agent/src/mente.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import { percibirMirar } from "../packages/agent/src/percepcion.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import chat from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDisparadores } from "../features/disparadores/server.ts";
import { crearEspacioBase } from "../features/espaciobase/server.ts";
import { crearNaturaleza } from "../features/naturaleza/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { trasContestar } from "./util/confirma.ts";

const ADMIN = "codigo-de-administracion-largo";
const sign = signer("una-clave-de-prueba-larga");
const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")!.modelo;
const CAMBIOS = (id: string, otro: string): [string, Msg][] => [
  ["mover", { id, x: 9, y: 0, z: 9, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }],
  ["mover", { id, x: 1, y: 0, z: 1, rx: 0, ry: 0, rz: 0, sx: 3, sy: 3, sz: 3 }],
  ["moverCon", { id: otro, con: id, x: 9, y: 0, z: 9, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, syCon: 1 }],
  ["moverCon", { id, con: otro, x: 9, y: 0, z: 9, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, syCon: 1 }],
  ["girar", { id, grados: 45 }],
  ["fijar", { id, fijado: true }],
  ["nombrar", { id, nombre: "robado", decorado: false }],
  ["ajustar", { id, oculto: true, volumen: 0.5, colision: "ninguna" }],
  ["trepable", { id, trepable: false }],
  ["hueco", { id, ancho: 0, alto: 0 }],
  ["rellenar", { id, modelo: BLOQUE, ext: "png", nombre: "" }],
  ["vaciar", { id }],
  ["borrar", { id }],
];

function mundo(idioma = "es") {
  const ahora = () => Date.parse("2026-12-23T00:00:00Z");
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, idioma, log: () => {} });
  let semilla = 0;
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 }, identitySign: sign, now: ahora,
    random: () => (++semilla * 23 % 61) / 61, agentes: { sign, nombre: (id) => id }, puede: roles.puede, log: () => {},
    features: [chat, crearObjetos(undefined, [{ modelo: "bloque", nombre: "antiguo", x: 0, y: 0, z: 2 }]), crearDisparadores(), crearEspacioBase(), crearNaturaleza(), roles.part],
  });
  const paginas: (() => void)[] = [];
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { for (const p of paginas) p(); inst.tick(); for (const p of paginas) p(); } };
  const estado = () => new Map([...inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([k, v]) => [k.slice(8), v]));
  let hueco = 0;
  const conectar = (cli: ReturnType<Instance["join"]>, s: ClientSession, paso: () => void) => {
    const rechazos: string[] = [], hechos: string[] = [], avisos: string[] = [];
    s.features.tap((f, e, m) => {
      if (f === "chat" && e === "aviso") avisos.push(String(m.texto));
      if (e === "rechazado") rechazos.push(String(m.motivo));
      if (f === "objetos" && e === "hecho") hechos.push(String(m.id));
    });
    paginas.push(paso);
    const hacer = (verbo: string, msg: Msg, feature = "objetos") => { assert.ok(s.features.send(feature, verbo, msg).ok, verbo); pump(); };
    const colocar = (x: number) => { hacer("colocar", { modelo: BLOQUE, x, y: 0, z: 1, ry: 0, nombre: "cosa", decorado: false }); return hechos.at(-1)!; };
    const irse = () => { paginas.splice(paginas.indexOf(paso), 1); inst.disconnect(s.entity); pump(); };
    return { s, hacer, colocar, rechazos, avisos, irse, orden: (texto: string) => hacer("decir", { texto }, "chat") };
  };
  const persona = (extra: Partial<ConstructorParameters<typeof ClientSession>[1]> = {}) => {
    let token: string | null = null;
    const t = inst.join(hueco++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } }, ...extra });
    return conectar(t, s, () => { t.flush(); s.tick(0, 0); });
  };
  const ia = (id: string) => {
    const t = inst.join(hueco++), c = new Cuerpo(t, emitirAgente(sign, id, today(ahora())));
    return { ...conectar(t, c.s, () => { t.flush(); c.paso(); }), c };
  };
  return { inst, pump, estado, persona, ia };
}

test("two AIs that may build: neither changes what the other placed, nor a person's, nor what has no author", () => {
  const { pump, estado, persona, ia } = mundo();
  const p = persona(), a = ia("alfa"), b = ia("beta");
  pump();
  const antiguo = [...estado().keys()][0];
  const deA = a.colocar(1), dePersona = p.colocar(2), deB = b.colocar(3);
  for (const [quien, ajenos] of [[b, [deA, dePersona, antiguo]], [a, [deB]]] as const) {
    const suyo = quien === a ? deA : deB;
    for (const id of ajenos) {
      for (const [verbo, msg] of CAMBIOS(id, suyo)) {
        const antes = JSON.stringify([...estado()]), n = quien.rechazos.length;
        quien.hacer(verbo, msg);
        assert.equal(JSON.stringify([...estado()]), antes, `${verbo} ${id}`);
        assert.match(quien.rechazos[n] ?? "", /es de otro/, `${verbo} ${id}`);
      }
    }
  }
  for (const verbo of ["reiniciar", "asentar"]) {
    const antes = JSON.stringify([...estado()]);
    b.hacer(verbo, {});
    assert.equal(JSON.stringify([...estado()]), antes, verbo);
  }
  // a batch takes only its own
  for (const id of [deA, deB, antiguo, dePersona]) b.hacer("borrar", { id, lote: "g1" });
  assert.deepEqual([...estado().keys()].sort(), [antiguo, deA, dePersona].sort());
  b.hacer("deshacer", {});
  assert.ok(estado().has(deB), "its own deletion comes back");
  // its own: everything it could do before
  b.hacer("girar", { id: deB, grados: 45 });
  assert.equal(estado().get(deB)!.ry, 45);
});

test("/ia-ajeno says everything the switch covers, in Spanish and in English", () => {
  for (const [idioma, cosas] of [["es", [/objetos/, /elementos/, /cables/, /entorno/]], ["en", [/objects/, /elements/, /wires/, /environment/]]] as const) {
    const { pump, persona } = mundo(idioma), c = crearCliente(() => 0);
    const dueno = persona({ features: [c.part], view: { label() {}, bounce() {} } });
    const avisos = () => c.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto);
    const decir = (texto: string) => { dueno.orden(texto); pump(TICK_HZ + 2); }; // the chat's pace: one a second
    pump();
    decir(`/dueño ${ADMIN}`);
    // no argument (off), yes, no argument (on), no
    for (const orden of ["/ia-ajeno", "/ia-ajeno sí", "/ia-ajeno", "/ia-ajeno no"]) {
      const n = avisos().length;
      decir(orden);
      const texto = avisos()[n] ?? "";
      for (const cosa of cosas) assert.match(texto, cosa, `${idioma} ${orden}: ${texto}`);
      assert.match(texto, /[.]$/, `it arrives whole: ${texto}`);
      assert.ok(Buffer.byteLength(texto) <= 200, `${Buffer.byteLength(texto)} bytes: ${texto}`);
    }
  }
});

test("only the world's owner gives the express permission; with it they may, without it undo no longer reaches what is not theirs", () => {
  const { pump, estado, persona, ia } = mundo();
  const dueno = persona(), otro = persona(), a = ia("alfa"), b = ia("beta");
  pump();
  const deA = a.colocar(1);
  otro.orden("/ia-ajeno sí");
  b.orden("/ia-ajeno sí");
  b.hacer("girar", { id: deA, grados: 45 });
  assert.equal(estado().get(deA)!.ry, 0);
  dueno.orden(`/dueño ${ADMIN}`);
  dueno.orden("/ia-ajeno sí");
  b.hacer("girar", { id: deA, grados: 45 });
  assert.equal(estado().get(deA)!.ry, 45);
  dueno.orden("/ia-ajeno no");
  b.hacer("deshacer", {});
  assert.equal(estado().get(deA)!.ry, 45, "undo does not move what is another's");
  b.hacer("rehacer", {});
  assert.equal(estado().get(deA)!.ry, 45);
  dueno.orden("/ia-ajeno sí");
  b.hacer("borrar", { id: deA });
  assert.equal(estado().has(deA), false);
});

test("a person keeps what they could do: another's, an AI's, one without author, and restoring the world", () => {
  const { pump, estado, persona, ia } = mundo();
  const p = persona(), q = persona(), a = ia("alfa");
  pump();
  const antiguo = [...estado().keys()][0], deA = a.colocar(1), deQ = q.colocar(2);
  for (const id of [antiguo, deA, deQ]) p.hacer("girar", { id, grados: 45 });
  assert.deepEqual([antiguo, deA, deQ].map((id) => estado().get(id)!.ry), [45, 45, 45]);
  for (const id of [antiguo, deA, deQ]) p.hacer("borrar", { id });
  assert.equal(estado().size, 0);
  p.hacer("reiniciar", {});
  assert.deepEqual(p.rechazos, []);
});

test("an AI that reconnects keeps what it placed, and knows which is which without names", () => {
  const { pump, estado, persona, ia } = mundo();
  const p = persona(), a = ia("alfa");
  pump();
  const deA = a.colocar(1), dePersona = p.colocar(2), antiguo = [...estado().keys()][0];
  assert.deepEqual([...a.c.mios], [deA]);
  a.irse();
  const otra = ia("alfa");
  pump();
  assert.deepEqual([...otra.c.mios], [deA]);
  const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 } };
  const m = new Mente({ guion: new Guion(otra.c, h), cerebro: {} as never, topes: {} as never });
  const material = m.material({ nombre: "x", texto: "y", canal: "cerca", quien: -1 } as never);
  const linea = (id: string) => material.split("\n").find((l) => l.startsWith(`- ${id} ·`))!;
  assert.match(linea(deA), / · tuyo$/);
  assert.match(linea(dePersona), / · de otro$/);
  assert.match(linea(antiguo), / · de otro$/);
  otra.hacer("borrar", { id: deA });
  assert.equal(estado().has(deA), false);
  otra.hacer("deshacer", {});
  assert.ok(estado().has(deA));
});

test("mirar says «tuyo» or «de otro», in text and data, and nothing about who", () => {
  const o = { modelo: "bloque", nombre: "cosa", distancia: 1, x: 0, y: 0, z: 1, giro: 0, sx: 1, sy: 1, sz: 1, fijado: false };
  const r = percibirMirar({
    mundo: "m", ficha: null, yo: { nombre: "yo · IA", entidad: 1, x: 0, y: 0, z: 0 }, va: null, rumbo: { grados: 0, x: 0, z: 1, andado: false }, estado: null,
    leemeLeido: true, burbuja: { funcion: false, dentro: [] }, gente: [], cosas: [], alcance: 40, objetos: [{ ...o, id: "o1", tuyo: true }, { ...o, id: "o2", tuyo: false }],
  });
  assert.match(r.texto, /objeto o1 .* · tuyo$/m);
  assert.match(r.texto, /objeto o2 .* · de otro$/m);
  assert.deepEqual((r.datos.objetos as { tuyo: boolean }[]).map((x) => x.tuyo), [true, false]);
});

const cable = (disparador: string, receptores: object[]): Msg =>
  ({ disparador, nombre: disparador, tipo: "boton", x: 0, y: 0, z: 1, radio: 16, frase: "", senal: "", cooldown: 0, unSoloUso: false, invisible: false, receptores: JSON.stringify(receptores) });

test("H1: no cable made or changed by an AI changes what is not its own; a person's cable still works when the AI presses it", () => {
  const { pump, estado, persona, ia } = mundo();
  const p = persona(), a = ia("alfa");
  pump();
  const dePersona = p.colocar(2), suyo = a.colocar(3);
  const oculta = (objeto: string) => [{ accion: "oculta", objeto }];
  const D = "disparadores";
  const probar = (verbo: string, msg: Msg) => {
    const n = a.rechazos.length;
    a.hacer(verbo, msg, D);
    a.hacer("pulsar", { disparador: String(msg.disparador) }, D);
    assert.equal(estado().get(dePersona)!.oculto, false, verbo);
    assert.match(a.rechazos.slice(n).join(" "), /no es tuy/, verbo);
  };
  probar("crearDisparador", cable("malo", oculta(dePersona)));
  probar("crearDisparador", cable("mueve", [{ accion: "mueve", objeto: "puerta" }]));
  a.hacer("crearDisparador", cable("propio", oculta(suyo)), D);
  a.hacer("pulsar", { disparador: "propio" }, D);
  assert.equal(estado().get(suyo)!.oculto, true, "its own thing: the AI's cable works");
  probar("editarReceptores", { disparador: "propio", receptores: JSON.stringify(oculta(dePersona)) });
  probar("editarDisparador", { ...cable("propio", oculta(dePersona)), mover: false });
  // a name that later points at somebody else's thing is not reached either
  const otro = a.colocar(4);
  a.hacer("nombrar", { id: otro, nombre: "farol", decorado: false });
  a.hacer("crearDisparador", cable("nombre", oculta("farol")), D);
  a.hacer("borrar", { id: otro });
  p.hacer("nombrar", { id: dePersona, nombre: "farol", decorado: false });
  a.hacer("pulsar", { disparador: "nombre" }, D);
  assert.equal(estado().get(dePersona)!.oculto, false, "resolved when it fires");
  // a person's cable: the AI may press it, not switch it back on
  p.hacer("crearDisparador", cable("humano", oculta(dePersona)), D);
  a.hacer("pulsar", { disparador: "humano" }, D);
  assert.equal(estado().get(dePersona)!.oculto, true);
  p.hacer("activar", { disparador: "humano", si: false }, D);
  const n = a.rechazos.length;
  a.hacer("activar", { disparador: "humano", si: true }, D);
  assert.match(a.rechazos[n] ?? "", /no es tuy/, "activar");
  // the owner's yes opens it
  p.orden(`/dueño ${ADMIN}`);
  p.orden("/ia-ajeno sí");
  p.hacer("ajustar", { id: dePersona, oculto: false, volumen: 0.5, colision: "ninguna" });
  a.hacer("crearDisparador", cable("permitido", oculta(dePersona)), D);
  a.hacer("pulsar", { disparador: "permitido" }, D);
  assert.equal(estado().get(dePersona)!.oculto, true);
});

test("H2: an AI does not move another's thing by changing the ground; with nothing of another's to move it may", () => {
  const { inst, pump, estado, persona, ia } = mundo();
  const p = persona(), a = ia("alfa");
  pump();
  const lejos = (quien: typeof p, x: number) => { const antes = new Set(estado().keys()); quien.hacer("colocar", { modelo: BLOQUE, x, y: 0, z: 60, ry: 0, nombre: "cosa", decorado: false }); return [...estado().keys()].find((k) => !antes.has(k))!; };
  p.hacer("encender", { activa: true }, "espacio-base");
  const dePersona = lejos(p, 60);
  lejos(a, 70);
  pump();
  const DUENO = /una IA necesita permiso del dueño del mundo \(\/ia-ajeno sí\)/; // switching the ground asks the owner's yes first
  const rechazado = (verbo: string, msg: Msg, feature: string, motivo = /movería cosas de otro.*\/ia-ajeno sí/) => {
    const antes = JSON.stringify([...estado()]), n = a.rechazos.length;
    a.hacer(verbo, msg, feature);
    pump();
    assert.equal(JSON.stringify([...estado()]), antes, `${feature} ${verbo}`);
    assert.match(a.rechazos[n] ?? "", motivo, `${feature} ${verbo}`);
  };
  rechazado("semilla", { semilla: 987654 }, "espacio-base");
  rechazado("encender", { activa: false }, "espacio-base", DUENO);
  p.hacer("encender", { activa: false }, "espacio-base");
  rechazado("encender", { activa: true }, "naturaleza", DUENO);
  // D-186: a person is asked first; their yes does not stand in for the owner's
  const suelo = () => JSON.stringify([...inst.features.allState()].filter(([k]) => k.startsWith("objetos:") || k.startsWith("espacio-base:")));
  const antesDeRestaurar = suelo();
  assert.match(trasContestar(a, p, () => { a.hacer("restaurar", {}, "espacio-base"); pump(); }, suelo).join(), DUENO);
  assert.equal(suelo(), antesDeRestaurar);
  // nothing of another's would move (the one sown at birth stands on the flat centre): the seed is allowed; the switch still is not
  p.hacer("borrar", { id: dePersona });
  rechazado("encender", { activa: true }, "espacio-base", DUENO);
  p.hacer("encender", { activa: true }, "espacio-base");
  let n = a.rechazos.length;
  a.hacer("semilla", { semilla: 987654 }, "espacio-base");
  assert.deepEqual(a.rechazos.slice(n), []);
  // with the owner's yes, even with another's thing there
  const otra = lejos(p, 80);
  p.orden(`/dueño ${ADMIN}`);
  p.orden("/ia-ajeno sí");
  const y = estado().get(otra)!.y;
  n = a.rechazos.length;
  a.hacer("semilla", { semilla: 5 }, "espacio-base");
  pump();
  assert.deepEqual(a.rechazos.slice(n), []);
  assert.notEqual(estado().get(otra)!.y, y);
});
