import { test } from "node:test";
import assert from "node:assert/strict";
import { estiloHilo, abrirHilos, type FuentesHilos } from "../apps/plaza/hilos-constructor.ts";
import { ojoCable } from "../apps/plaza/cable-controles.ts";
import { moverPaso } from "../features/disparadores/cable-cadena.ts";
import { crearPlano } from "../features/disparadores/hilos.ts";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearCliente } from "../features/disparadores/client.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente as clienteMisiones } from "../features/misiones/client.ts";
import type { HiloCable } from "../packages/feature/src/index.ts";

for (const es of [false, true]) test(`QA wires: all five quests can be played from real buttons (${es ? "es" : "en"})`, () => {
  const read = (file: string) => readFileSync(`plantillas/qa-range/${file}`, "utf8");
  const path = es ? "aventura/idiomas/es.entorno.disparadores.json" : "entorno/disparadores.json";
  assert.equal(read(path), readFileSync(`tools/plantilla-qa-range-demo/${path}`, "utf8"));
  const datos = leerDisparadores(JSON.parse(read(path)));
  assert.deepEqual(datos.problemas, []);
  const ids = ["cable-cubo", "cable-hilos", "cable-colores", "cable-lista", "cable-cadena"];
  const misiones = ids.map(id => ({ fichero: `${id}.json`, texto: read(`aventura/${es ? "idiomas/es.misiones." : "misiones/"}${id}.json`) }));
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, puede: (_w, a) => a === "construir",
    features: [crearDisparadores(datos), ...crearMisiones({ aventura: { misiones, pnj: [], cosas: [] } })] });
  const canal = inst.join(0), cliente = crearCliente(), libro = clienteMisiones(), d = cliente.disparadores;
  const s = new ClientSession(canal, { features: [...cliente.parts, ...libro.parts], view: { label() {}, bounce() {} } });
  const avanzar = (n = 4) => { for (let i = 0; i < n; i++) { canal.flush(); inst.tick(); canal.flush(); } };
  const ir = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); avanzar(24); };
  const estado = (id: string) => libro.misiones.libro().find(m => m.id === id)?.estado;
  avanzar(); ir(5, 7.5); d.pulsar("blast-air"); avanzar();
  ir(9, 7.5); assert.equal(estado("cable-cubo"), "hecha");
  ir(5, 7.5); assert.equal(estado("cable-hilos"), "activa");
  libro.misiones.hace("abre_construir"); avanzar(); libro.misiones.hace("abre_cable"); avanzar(64);
  d.pulsar("blast-air"); avanzar(); assert.equal(estado("cable-hilos"), "hecha");
  ir(5, 10); d.pulsar("colour-check"); avanzar(); assert.equal(estado("cable-colores"), "hecha");
  ir(9, 5); d.pulsar("chain-start"); avanzar(); assert.equal(estado("cable-cadena"), "activa");
  ir(5, 7.5);
  libro.misiones.hace("abre_cable"); avanzar();
  const aire = d.lista().find(x => x.id === "blast-air")!;
  d.editarDisparador({ ...aire, senal: "", receptores: moverPaso(aire.receptores, 2, -1) }); avanzar();
  assert.equal(d.lista().find(x => x.id === "blast-air")!.receptores[1]!.mision, "cable-hilos");
  d.pulsar("blast-air"); avanzar(); assert.equal(estado("cable-cadena"), "hecha");
  ir(-48.5, 72); d.pulsar("cable-lock"); avanzar(24); assert.equal(estado("cable-lista"), "activa");
  d.bloquear("cable-lock", false); avanzar();
  const lock = d.lista().find(x => x.id === "cable-lock")!;
  d.editarDisparador({ ...lock, cooldown: 5, senal: "" }); avanzar();
  d.activar("cable-spark", true); avanzar(); d.pulsar("cable-spark"); avanzar();
  assert.deepEqual(ids.map(estado), ids.map(() => "hecha"));
});

const paso = { accion: "da_paso", mision: "cable-hilos", paso: 0 };
const viaje = { accion: "teletransporta", x: 1, z: 2 };
const boton = { id: "uno", tipo: "boton" as const, x: 0, y: 0, z: 0, receptores: [paso, viaje] };

test("wire style: combine family and action number with local visibility and server switch", () => {
  assert.deepEqual(estiloHilo(boton, paso, 1, true, {}, "en"),
    { color: "#EFA517", icono: "flag", verbo: "advance a step", numero: 1, visible: true, apagado: false });
  const apagado = { ...boton, activa: false };
  assert.deepEqual(estiloHilo(apagado, viaje, 2, false, {}, "es"),
    { color: "#5D9BD6", icono: "map-pin", verbo: "teletransporta", numero: 2, visible: false, apagado: true });
  const hs = crearPlano().lista([apagado], true, "uno", undefined, estiloHilo);
  assert.equal(hs[0].curva.length, 0);
  assert.equal(hs[0].estilo.color, "#EFA517");
  assert.equal(hs[1].origen.y, 0.9 - 0.06, "the wire follows the sunken button");
});

test("builder: the eye immediately hides just that rule, missing targets get coral badges and closing detaches the eye", () => {
  const segundo = { ...boton, id: "dos", receptores: [{ accion: "muestra", objeto: "missing" }] };
  const alCambiar = () => () => true;
  let vistos: readonly HiloCable[] = [];
  const f: FuentesHilos = {
    disparadores: { lista: () => [boton, segundo].map(d => ({ ...d, nombre: d.id, radio: 2, alcance: 2, frase: "", cooldown: 0, unSoloUso: false, usos: 0, enEspera: false, agotado: false })),
      verHilos: lista => { vistos = lista; }, alCambiar },
    movedores: { uno: () => null, alCambiar }, persona: () => null,
  };
  const panel = { addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement;
  const ui = abrirHilos(f, () => [], panel);
  try {
    ojoCable.alternar("uno");
    assert.deepEqual(vistos.map(h => h.id), ["dos"]);
    assert.equal(vistos[0].estilo.color, "#F35059");
    assert.equal(vistos[0].curva.length, 0);
    ojoCable.alternar("uno");
    assert.deepEqual(vistos.map(h => h.estilo.numero), [1, 2, 1]);
    ui.cerrar();
    ojoCable.alternar("uno");
    assert.equal(vistos.length, 0);
  } finally { ojoCable.olvidar("uno"); }
});
