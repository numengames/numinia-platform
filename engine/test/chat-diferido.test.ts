import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeIdentityRequest, FUNCIONES_DE_ENLACE } from "../packages/net/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { CERCA_VENTANA_TICKS } from "../features/chat/feature.ts";
import chatServer from "../features/chat/server.ts";

function mundo() {
  const roles = crearRoles({ construir: false, log: () => {} });
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "f".repeat(24), features: [chatServer, roles.part], log: () => {},
  });
  function conectar(owner: number, enlace?: readonly string[]) {
    const t = inst.join(owner, undefined, enlace), s = new ClientSession(t), oido: string[] = [];
    s.features.tap((f, e, m) => { if (f === "chat" && e === "dicho") oido.push(`${m.nombre}: ${m.texto}`); });
    t.flush();
    const decir = (texto: string, canal = "decir") => assert.ok(s.features.send("chat", canal, { texto }).ok);
    return { id: s.entity, decir, identificar: () => t.send(encodeIdentityRequest(""), true), leer: () => { t.flush(); return oido; } };
  }
  return { inst, conectar };
}

for (const cambio of ["rename", "repeat", "round trip"]) {
  test(`near chat: ${cambio} between two lines in the same tick`, () => {
    const { inst, conectar } = mundo(), a = conectar(1), oyente = conectar(2);
    a.identificar(); inst.tick();
    a.decir("/nombre Alfa"); inst.tick();
    a.decir("antes");
    a.decir(cambio === "repeat" ? "/nombre Alfa" : "/nombre Beta", "decirZona");
    if (cambio === "round trip") a.decir("/nombre Alfa", "decirZona");
    a.decir("después"); inst.tick();
    const vigente = cambio === "rename" ? "Beta: después" : "Alfa: después";
    assert.deepEqual(a.leer(), ["Alfa: antes", vigente], "the immediate echo is not recalled");
    assert.deepEqual(oyente.leer(), cambio === "repeat" ? ["Alfa: antes", vigente] : [vigente]);
  });
}

for (const cambio of ["rename", "identify"]) {
  test(`queued near chat: ${cambio} frees only pending slots, for every listener`, () => {
    const { inst, conectar } = mundo(), a = conectar(1), r = conectar(2), s = conectar(3), oyentes = [conectar(4), conectar(5)];
    if (cambio === "rename") a.identificar();
    inst.tick();
    r.decir("uno"); r.decir("dos"); inst.tick();
    a.decir("pendiente"); s.decir("tres"); s.decir("cuatro"); inst.tick();
    const primeras = [`Robot ${r.id}: uno`, `Robot ${r.id}: dos`];
    for (const o of oyentes) assert.deepEqual(o.leer(), primeras, "three lines compete for two slots");
    if (cambio === "identify") a.identificar(); else a.decir("/nombre Beta");
    inst.tick();
    assert.ok(inst.who(a.id));
    const validas = [...primeras, `Robot ${s.id}: tres`, `Robot ${s.id}: cuatro`];
    for (const o of oyentes) assert.deepEqual(o.leer(), validas, "the other lines now fit, in order");
    r.decir("sin sitio");
    while (inst.sim.tick < CERCA_VENTANA_TICKS) inst.tick();
    for (const o of oyentes) assert.deepEqual(o.leer(), validas, "delivered slots are not refunded");
  });
}

test("near chat: a link visit cannot leave a queue or spent slots for its replacement", () => {
  const { inst, conectar } = mundo(), r = conectar(1), a = conectar(2), oyente = conectar(3), visita = conectar(4, FUNCIONES_DE_ENLACE);
  r.decir("uno"); r.decir("dos"); r.decir("tres"); inst.tick();
  a.decir("anterior"); a.decir("otra"); inst.tick();
  assert.equal(oyente.leer().length, 3, "two lines compete for the last slot");
  assert.deepEqual(visita.leer(), []);
  inst.disconnect(visita.id);
  const nuevo = conectar(5);
  assert.equal(nuevo.id, visita.id);
  // The old lines were closer to the visit than the new ones are to its replacement.
  assert.ok(inst.teletransportar(nuevo.id, { x: -6, y: 0, z: 0 }));
  a.decir("nueva"); oyente.decir("a"); oyente.decir("b"); oyente.decir("c"); inst.tick();
  const inmediatas = [...nuevo.leer()];
  while (inst.sim.tick < CERCA_VENTANA_TICKS) inst.tick();
  assert.equal(oyente.leer().at(-1), `Robot ${a.id}: anterior`, "the original listener keeps its pending line");
  assert.deepEqual(nuevo.leer(), [`Robot ${a.id}: nueva`, `Robot ${oyente.id}: a`, `Robot ${oyente.id}: b`, `Robot ${oyente.id}: c`]);
  assert.deepEqual(inmediatas, nuevo.leer(), "the replacement has its full budget immediately");
});
