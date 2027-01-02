// A11-M7: `probar`, the dry run of a wire — error path + fix, the step report, the asker's permissions, and no trace at all.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { buildCatalog } from "../packages/feature/src/index.ts";
import { eventoVisto, lineasEventos } from "../packages/agent/src/catalogo-ia.ts";
import { ACCIONES, disparadores } from "../features/disparadores/feature.ts";
import { enPartes, PARTE_MAX_BYTES } from "../features/disparadores/probar.ts";
import { lineasEsquemas } from "../features/disparadores/receptor-esquema.ts";
import { crearDisparadores, leerDisparadores, leerReceptor } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import type { Informe } from "../features/disparadores/client.ts";
import { ESQUEMA_RECEPTOR } from "../features/disparadores/receptor-esquema.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { keeper } from "./util/base.ts";

const EJEMPLO: Record<string, Record<string, unknown>> = {
  muestra: { objeto: "o1" }, oculta: { objeto: "o1" }, teletransporta: { x: 1, z: 2 }, da_paso: { mision: "a" }, abre_enlace: { enlace: "https://example.org" },
  suena: { sonido: "campana" }, vuelve_a_seguro: {}, mueve: { objeto: "puerta" }, explota: { x: 1, z: 2 }, da_aspecto: { aspecto: "propio" },
};

test("every receiver publishes a schema that agrees with the reader, and a missing field comes back as its path", () => {
  assert.deepEqual(Object.keys(ESQUEMA_RECEPTOR).sort(), [...ACCIONES].sort());
  assert.deepEqual(disparadores.issues, []);
  assert.deepEqual(enPartes(lineasEsquemas().join("\n")).join("\n"), lineasEsquemas().join("\n"), "no schema line is cut");
  for (const l of lineasEsquemas()) assert.ok(new TextEncoder().encode(l).length <= PARTE_MAX_BYTES, l);
  for (const accion of ACCIONES) {
    const s = ESQUEMA_RECEPTOR[accion], r: Record<string, unknown> = { accion, ...EJEMPLO[accion] };
    assert.equal(typeof leerReceptor(r), "object", accion);
    for (const k of Object.keys(r)) assert.ok(Object.hasOwn(s.properties, k), `${accion}.${k}`);
    for (const k of s.required.filter((k) => k !== "accion")) {
      let campo = "";
      const sin = { ...r }; delete sin[k];
      assert.equal(typeof leerReceptor(sin, "es", (c) => { campo = c; }), "string", `${accion} without ${k}`);
      assert.equal(campo, k, `${accion} without ${k}`);
    }
  }
});

const sign = signer("una-clave-de-prueba-larga");

test("probar: path and fix on a bad rule, step report and permissions; nothing changes, fires or reaches anyone else", () => {
  const leido = leerDisparadores({ disparadores: [{ id: "lejos", tipo: "boton", nombre: "Lejos", x: 40, z: 40, cooldown: 30, receptores: [
    { accion: "oculta", objeto: "Farola" }, { accion: "oculta", objeto: "Farola", espera: 2 }, { accion: "suena", sonido: "campana" }, { accion: "muestra", objeto: "nada" }] }] });
  assert.deepEqual(leido.problemas, []);
  let escritos = 0;
  const logs: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearObjetos(), crearDisparadores({ disparadores: leido.disparadores, escribir: () => { escritos++; } })], log: (l: string) => { logs.push(l); }, identitySign: sign, puede: () => true });
  const entrar = () => {
    const t = inst.join(0), d = clienteDisparadores(), o = clienteObjetos();
    const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    const informes: Informe[] = [], respuestas: unknown[] = [];
    d.disparadores.alProbar((r) => informes.push(r)); d.disparadores.alResponder((r) => respuestas.push(r));
    return { t, s, o, d: d.disparadores, informes, respuestas };
  };
  const ada = entrar(), bo = entrar();
  const pasa = (n = 3) => { for (let i = 0; i < n; i++) { ada.t.flush(); bo.t.flush(); inst.tick(); ada.t.flush(); bo.t.flush(); } };
  pasa();
  inst.sim.tf.cols.x[ada.s.entity] = fx(0.5); inst.sim.tf.cols.z[ada.s.entity] = fx(0.5); pasa(2);
  assert.ok(ada.o.constructor.colocar("bloque").ok); pasa(2);
  ada.s.features.send("objetos", "nombrar", { id: ada.o.constructor.estado.seleccionado!, nombre: "Farola", decorado: false }); pasa(2);

  const huella = () => JSON.stringify({ d: [...ada.s.features.stateOf("disparadores")], o: [...ada.s.features.stateOf("objetos")], escritos, logs });
  pasa(60); // the shared state of a far wire arrives on its own time
  const antes = huella();
  assert.match(antes, /"lejos"/);
  const probar = (id: string, regla?: Record<string, unknown>): Informe => {
    pasa(20);
    const n = ada.informes.length;
    const enviado = ada.d.probar(id, regla);
    assert.ok(enviado.ok, enviado.ok ? "" : enviado.why); pasa();
    assert.equal(ada.informes.length, n + 1);
    return ada.informes.at(-1)!;
  };

  const bien = probar("lejos");
  assert.equal(bien.ok, true);
  assert.match(bien.informe, /No se ha hecho nada/);
  assert.match(bien.informe, /fuera de alcance/);
  assert.match(bien.informe, /puedes construir y guardar/);
  assert.match(bien.informe, /1\. se ocultaría «Farola»/);
  assert.match(bien.informe, /2\. a los 2 s, «Farola» ya está oculto/);
  assert.match(bien.informe, /4\. a los 2 s, no hay nada llamado «nada»/);

  const mala = probar("lejos", { receptores: [{ accion: "oculta", objeto: "Farola" }, { accion: "mueve", objeto: "p", lado: "c" }] });
  assert.equal(mala.ok, false);
  assert.match(mala.informe, /en receptores\[1\]\.lado: .*«c»/);
  assert.match(probar("", { tipo: "zona", receptores: [] }).informe, /en x: /);
  assert.match(probar("lejos", { receptores: "x" }).informe, /en receptores: manda una lista/);
  assert.match(probar("nadie").informe, /en disparador: .*Di uno que exista/);
  assert.match(probar("").informe, /\nmueve: \{"type":"object"/);
  assert.match(probar("lejos", { receptores: [{ accion: "suena", sonido: "campana", volumen: 9 }] }).informe, /receptores\[0\]\.volumen no es un campo/);

  assert.match(probar("lejos", { tipo: "zona", al_salir: [{ accion: "suena", sonido: "campana", volumen: 9 }] }).informe, /al_salir\[0\]\.volumen no es un campo/);

  assert.equal(huella(), antes, "state, the written file and the log are untouched");
  assert.equal(bo.informes.length + bo.respuestas.length + ada.respuestas.length, 0, "nobody else hears anything");

  const f = buildCatalog([disparadores]).catalog.features[0]!;
  const partes = enPartes(bien.informe);
  const lineas = lineasEventos(f, partes.map((informe, i) => eventoVisto(f, "probado", { disparador: "lejos", ok: true, parte: i + 1, partes: partes.length, informe }, 1)));
  assert.match(lineas.join("\n"), /\n {2}4\. a los 2 s, no hay nada llamado «nada»/, "an AI reads the whole report");
});
