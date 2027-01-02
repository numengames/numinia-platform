// sonido · la tabla evento → sonido del mundo (`entorno/sonido-cues.json`, numinia-engine/sonido-cues@1): el lector (cada línea mala se
// queda fuera con su ruta; un cue sin evento se guarda con su motivo), el servidor que la lee y toca el sonido de cada cue cuando su evento
// llega y su `cuando` encaja, la fila de la casa que se aparta cuando la tabla manda en ese evento, y el camino por `conMundo`.
// Nadie ha OÍDO nada aquí: se comprueba QUÉ sonido manda el servidor y A QUIÉN (el fichero lo prueba test/sonidos.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearSonido } from "../features/sonido/server.ts";
import { coincide, leerCues, porEvento } from "../features/sonido/cues.ts";
import { crearCliente as clienteSonido } from "../features/sonido/client.ts";
import { crearDados } from "../features/dados/server.ts";
import { crearCliente as clienteDados } from "../features/dados/client.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga-cues");

const TABLA = {
  schema: "numinia-engine/sonido-cues@1",
  cues: [
    { id: "tira-3d6", evento: "dados.tirada", cuando: { dados: "3d6", oculta: false }, sonido: "dados" },
    { id: "resultado", evento: "dados.tirada", cuando: { oculta: false }, sonido: "ui-confirmar", oyen: "quien" },
    { id: "cuaderno", evento: null, sonido: "book_open", pendiente: "lo hace la página sin avisar al servidor" },
  ],
};

test("sonido-cues: la tabla buena se lee entera y un cue sin evento se guarda con su motivo", () => {
  const r = leerCues(TABLA);
  assert.deepEqual(r.problemas, []);
  assert.equal(r.valor.length, 3);
  assert.equal(r.valor[0].oyen, "cerca-de-quien", "por defecto lo oyen los de alrededor de quien lo provoca");
  assert.deepEqual(r.valor[0].cuando, { dados: ["3d6"], oculta: [false] });
  assert.equal(r.valor[2].evento, null);
  assert.match(r.valor[2].pendiente, /sin avisar/);
  assert.deepEqual([...porEvento(r.valor).keys()], ["dados.tirada"], "los cues sin evento no se escuchan");
});

test("sonido-cues: una línea mala se queda fuera con su ruta y cómo arreglarla; el resto se usa; nunca lanza", () => {
  const r = leerCues({ schema: "numinia-engine/sonido-cues@1", cues: [
    { id: "ok", evento: "dados.tirada", sonido: "dados" },
    { id: "ok", evento: "dados.tirada", sonido: "dados" },
    { id: "Mal Id", evento: "dados.tirada", sonido: "dados" },
    { id: "sin-sonido", evento: "dados.tirada" },
    { id: "evento-roto", evento: "dados", sonido: "dados" },
    { id: "sin-evento-ni-motivo", sonido: "dados" },
    { id: "oyen-raro", evento: "dados.tirada", sonido: "dados", oyen: "nadie" },
    { id: "cuando-raro", evento: "dados.tirada", sonido: "dados", cuando: { dados: {} } },
    7,
  ] });
  assert.deepEqual(r.valor.map((c) => c.id), ["ok"]);
  const rutas = r.problemas.map((p) => p.path);
  assert.deepEqual(rutas, [
    "sonido-cues.cues[1].id", "sonido-cues.cues[2].id", "sonido-cues.cues[3].sonido", "sonido-cues.cues[4].evento",
    "sonido-cues.cues[5].evento", "sonido-cues.cues[6].oyen", "sonido-cues.cues[7].cuando.dados", "sonido-cues.cues[8]",
  ]);
  assert.ok(r.problemas.every((p) => p.message.length > 10));
  for (const basura of [null, undefined, 3, "x", [], { cues: 5 }]) assert.doesNotThrow(() => leerCues(basura));
  assert.deepEqual(leerCues(undefined), { valor: [], problemas: [] });
  assert.equal(leerCues({ cues: 5 }).problemas.length, 1);
});

test("sonido-cues: «cuando» compara como texto y todos los campos tienen que encajar", () => {
  const [c] = leerCues({ cues: [{ id: "a", evento: "dados.tirada", sonido: "dados", cuando: { n: 3, oculta: false, dados: ["1d20", "d20"] } }] }).valor;
  assert.ok(coincide(c, { n: 3, oculta: false, dados: "d20" }));
  assert.ok(coincide(c, { n: "3", oculta: false, dados: "1d20" }));
  assert.ok(!coincide(c, { n: 3, oculta: true, dados: "1d20" }));
  assert.ok(!coincide(c, { oculta: false, dados: "1d20" }), "un campo que el evento no trae no encaja");
});

function mundoConTabla(tabla: unknown) {
  const log: string[] = [];
  const cues = leerCues(tabla).valor;
  const inst = new Instance({
    seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: sign,
    features: [crearDados({ torres: [] }), crearSonido({ cues })],
  });
  const pages = Array.from({ length: 3 }, (_, i) => {
    const t = inst.join(i), c = clienteSonido(), d = clienteDados();
    const s = new ClientSession(t, { identity: keeper(), features: [c.part, ...d.parts], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    return { t, s, dados: d.dados };
  });
  const pump = (ticks = 3) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  // las dos primeras personas juntas; la tercera lejos (más allá de lo que se oye)
  pump();
  poner(pages[0].s.entity, 0, 0); poner(pages[1].s.entity, 2, 0); poner(pages[2].s.entity, 500, 500);
  pump();
  return { inst, pages, pump, log };
}
const suenan = (s: ClientSession) => s.features.log.filter((l) => l.feature === "sonido" && l.event === "suena").map((l) => String(l.msg.sonido));

test("sonido-cues: el servidor toca el sonido del cue cuando su evento llega y su «cuando» encaja (y nada más)", () => {
  const m = mundoConTabla(TABLA);
  assert.ok(m.log.some((l) => l.includes("tabla de cues: 2 con evento, 1 pendientes")), m.log.join("\n"));
  assert.ok(m.pages[0].dados.tirar("3d6").ok);
  m.pump();
  // quien tiró: el cue de la 3d6 (cerca de él) y el del resultado (solo a él); el de al lado: solo el de la 3d6; el de lejos: nada
  assert.deepEqual(suenan(m.pages[0].s).sort(), ["dados", "ui-confirmar"]);
  assert.deepEqual(suenan(m.pages[1].s), ["dados"]);
  assert.deepEqual(suenan(m.pages[2].s), []);
  assert.ok(m.pages[1].s.features.log.length > 0);
  // otra expresión: solo suena el cue sin filtro (el resultado), no el de la 3d6; y la fila de la casa de los dados NO suena encima
  for (const c of m.pages) c.s.features.log.length = 0;
  assert.ok(m.pages[0].dados.tirar("2d6").ok);
  m.pump();
  assert.deepEqual(suenan(m.pages[0].s), ["ui-confirmar"]);
  assert.deepEqual(suenan(m.pages[1].s), []);
});

test("sonido-cues: una tirada oculta no suena a nadie por la tabla (cada aviso saldría varias veces y delataría la tirada)", () => {
  const m = mundoConTabla(TABLA);
  assert.ok(m.pages[0].dados.tirar("3d6", "", true).ok);
  m.pump();
  for (const c of m.pages) assert.deepEqual(suenan(c.s), [], "con «oculta: false» en el cue, la oculta no encaja");
});

test("sonido-cues: sin cue para un evento, la fila de la casa sigue sonando; con cue, la tabla manda y la casa se aparta", () => {
  const sin = mundoConTabla({ cues: [] });
  assert.ok(sin.pages[0].dados.tirar("2d6").ok);
  sin.pump();
  assert.deepEqual(suenan(sin.pages[1].s), ["dados"], "la fila de la casa (dados.tirada → «dados»)");
  const con = mundoConTabla({ cues: [{ id: "solo-d20", evento: "dados.tirada", cuando: { dados: "1d20" }, sonido: "ui-confirmar", oyen: "todos" }] });
  assert.ok(con.pages[0].dados.tirar("2d6").ok);
  con.pump();
  assert.deepEqual(suenan(con.pages[1].s), [], "hay tabla para dados.tirada: la casa se aparta y este cue no encaja");
});

test("sonido-cues: un sonido que no está en el catálogo se dice al arrancar y no rompe nada", () => {
  const m = mundoConTabla({ cues: [{ id: "fantasma", evento: "dados.tirada", sonido: "book_open" }] });
  assert.ok(m.log.some((l) => l.includes("«fantasma»") && l.includes("«book_open» no está en el catálogo")), m.log.join("\n"));
  assert.ok(m.pages[0].dados.tirar("1d6").ok);
  m.pump();
  assert.deepEqual(suenan(m.pages[0].s), []);
});

test("sonido-cues: un evento que este servidor no tiene se dice (el motor avisa en listen) y el mundo sigue", () => {
  const m = mundoConTabla({ cues: [{ id: "x", evento: "no-existe.evento", sonido: "dados" }] });
  assert.ok(m.log.some((l) => l.includes("no-existe") && l.includes("no tiene ese evento")), m.log.join("\n"));
});

test("sonido-cues: la tabla del mundo pasa por conMundo: lo bueno entra, lo malo se dice con su ruta; sin fichero, la pieza de la casa", () => {
  const log: string[] = [];
  const ficheros: Record<string, unknown> = { "sonido-cues.json": { cues: [{ id: "ok", evento: "dados.tirada", sonido: "dados" }, { id: "Mal Id", evento: "dados.tirada", sonido: "dados" }] } };
  const partes = conMundo(funciones, (f) => ficheros[f], (l) => log.push(l));
  const casa = funciones.find((p) => p.feature.id === "sonido");
  assert.ok(partes.find((p) => p.feature.id === "sonido") !== casa, "la pieza se rehízo con la tabla del mundo");
  assert.ok(log.some((l) => l.includes("[mundo] sonido-cues.json: sonido-cues.cues[1].id") && l.includes("esa línea no se usa")), log.join("\n"));
  assert.equal(conMundo(funciones, () => undefined).find((p) => p.feature.id === "sonido"), casa);
});
