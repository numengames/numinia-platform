import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rngNext } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeIdentityRequest } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import chatServer from "../features/chat/server.ts";

const instante = Date.parse("2000-01-01T00:00:00Z"), firma = signer("f".repeat(32));
const h = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;

function mundo() {
  const ahora = () => instante, semilla = new Uint32Array([3]);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  // Stay before the first snapshot: no listener has learnt a name from its visible neighbours.
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 20, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: signer("s".repeat(32)), now: ahora, random: () => rngNext(semilla) / 2 ** 32,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chatServer, roles.part], puede: roles.puede, log: () => {},
  });
  function conectar(owner: number) {
    const t = inst.join(owner), s = new ClientSession(t), avisos: { quien: number; nombre: string }[] = [], oido: number[] = [];
    s.features.tap((f, e, m) => {
      if (f !== "chat") return;
      if (e === "nombre") avisos.push({ quien: Number(m.quien), nombre: String(m.nombre) });
      if (e === "dicho" || e === "zona") oido.push(Number(m.quien));
    });
    t.flush();
    const identificar = (ticket = "") => t.send(encodeIdentityRequest(ticket), true);
    const decir = (texto: string, canal: "decir" | "decirZona" = "decir") => assert.ok(s.features.send("chat", canal, { texto }).ok);
    const nombres = (quien: number) => { t.flush(); return avisos.filter((a) => a.quien === quien).map((a) => a.nombre); };
    return { id: s.entity, identificar, decir, nombres, oido, leer: () => t.flush(), salir: () => inst.disconnect(s.entity) };
  }
  const ia = conectar(0), uno = conectar(1), dos = conectar(2), otro = conectar(3);
  ia.identificar(emitirAgente(firma, h.id, today(instante)));
  otro.identificar();
  inst.tick();
  assert.ok(inst.who(ia.id)?.ia && inst.who(otro.id));
  assert.equal(inst.who(uno.id), null);
  assert.equal(inst.who(dos.id), null);
  return { inst, conectar, ia, uno, dos, otro };
}

test("another speaker's line does not invalidate a silent player's alias or departure for unidentified listeners", () => {
  const { inst, conectar, ia, uno, dos, otro } = mundo(), a = conectar(10);
  a.identificar(); inst.tick();
  otro.decir("hola"); inst.tick();
  a.decir("/nombre Otra"); inst.tick();
  assert.deepEqual(ia.nombres(a.id), [""]);
  a.salir();
  assert.deepEqual(ia.nombres(a.id), ["", ""]);
  assert.deepEqual([uno.nombres(a.id), dos.nombres(a.id)], [[], []], "only another player spoke");
});

for (const canal of ["decir", "decirZona"] as const) {
  for (const cambio of ["leave", "rename", "identify"] as const) {
    test(`${canal}: ${cambio} invalidates this speaker only for earlier unidentified listeners and known inhabitants`, () => {
      const { inst, conectar, ia, uno, dos, otro } = mundo(), a = conectar(10);
      if (cambio !== "identify") a.identificar();
      inst.tick();
      a.decir("primera", canal); inst.tick();
      inst.tick();
      const tarde = conectar(20);
      otro.decir("segunda"); inst.tick();
      for (const p of [uno, dos, ia, tarde]) {
        p.leer();
        assert.deepEqual(p.oido, p === tarde ? [otro.id] : [a.id, otro.id]);
        assert.deepEqual(p.nombres(a.id), []);
      }
      assert.equal(inst.who(tarde.id), null);
      if (cambio === "leave") a.salir();
      else if (cambio === "rename") { a.decir("/nombre Otra"); inst.tick(); }
      else { assert.equal(inst.who(a.id), null); a.identificar(); inst.tick(); assert.ok(inst.who(a.id)); }
      for (const p of [uno, dos, ia]) assert.deepEqual(p.nombres(a.id), [""]);
      assert.deepEqual(otro.nombres(a.id), [], "an identified guest is not an inhabitant");
      assert.deepEqual(tarde.nombres(a.id), [], "the later listener heard only the other speaker");
    });
  }
}

test("a silent replacement does not inherit the previous speaker's invalidations", () => {
  const { inst, conectar, ia, uno, dos } = mundo(), a = conectar(10);
  a.decir("hola"); inst.tick(); a.salir();
  for (const p of [uno, dos, ia]) assert.deepEqual(p.nombres(a.id), [""]);
  const b = conectar(20);
  assert.equal(b.id, a.id);
  b.salir();
  assert.deepEqual(ia.nombres(b.id), ["", ""]);
  assert.deepEqual([uno.nombres(b.id), dos.nombres(b.id)], [[""], [""]], "the new occupant never spoke");
});

for (const canal of ["decir", "decirZona"] as const) {
  for (const cambio of ["leave", "rename", "identify"] as const) {
    test(`${canal}: ${cambio} keeps the last live listener but skips same-tick replacements`, () => {
      const { inst, conectar, uno, dos, ia, otro } = mundo(), a = conectar(10);
      if (cambio !== "identify") a.identificar();
      a.decir("previa"); inst.tick();
      dos.salir();
      const ultimo = conectar(11);
      assert.equal(ultimo.id, dos.id);
      a.decir("vigente", canal); inst.tick();
      const tick = inst.sim.tick;
      uno.leer(); ultimo.leer();
      assert.deepEqual(uno.oido, [a.id, a.id]);
      assert.deepEqual(ultimo.oido, [a.id], "the last join heard only the second live line");

      uno.salir();
      const intermedio = conectar(12);
      assert.equal(intermedio.id, uno.id);
      intermedio.salir();
      const t = inst.join(13), tarde = new ClientSession(t);
      t.flush();
      assert.equal(tarde.entity, uno.id);
      assert.equal(inst.who(tarde.entity), null);
      assert.equal(inst.sim.tick, tick);
      const eventos = () => tarde.features.log.filter((e) => e.feature === "chat");
      const antes = eventos();
      assert.deepEqual(antes.map((e) => [e.event, e.msg.quien]), canal === "decirZona" ? [["historial", a.id]] : []);

      if (cambio === "leave") a.salir();
      else if (cambio === "rename") { a.decir("/nombre Otra"); inst.tick(); }
      else { a.identificar(); inst.tick(); assert.ok(inst.who(a.id)); }
      for (const p of [ultimo, ia]) assert.deepEqual(p.nombres(a.id), [""]);
      assert.deepEqual(otro.nombres(a.id), []);
      t.flush();
      assert.deepEqual(eventos(), antes, "neither a reused slot nor zone history counts as a live line");
    });
  }
}
