// A list of tests travels whole or says it is missing; it is read once per loaded adventure and never outlives it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { pruebasDeclaradas } from "../features/misiones/pruebas-declaradas.ts";
import { armar } from "../apps/plaza/informe-armar.ts";
import { secciones } from "../apps/plaza/informe-html.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

const option = (prueba: string) => ({ texto: "ok", accion: { tipo: "avanzar_paso", mision: "m" }, qa: { prueba, veredicto: "pasa" } });
const asker = (ids: string[]) => {
  const nodos: Record<string, unknown> = {};
  for (let i = 0; i < ids.length; i += 4) nodos[`n${i / 4}`] = { texto: "?", opciones: ids.slice(i, i + 4).map(option) };
  return { formato: "pnj@1", id: "asker", nombre: "Asker", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "n0" }], nodos } };
};
const adventure = (ids: string[]) => ({
  misiones: [{ fichero: "misiones/m.json", texto: JSON.stringify({ formato: "mision@1", id: "m", titulo: "M", descripcion: "d", pasos: [{ id: "a", tipo: "habla_con", texto: "Talk", pnj: "asker" }] }) }],
  pnj: [{ fichero: "pnj/asker.json", texto: JSON.stringify(asker(ids)) }],
  cosas: [],
});
const id = (n: number, length: number) => `t${String(n).padStart(2, "0")}`.padEnd(length, "x");
/** 16 ids whose comma-joined list is exactly 512 B; with `over`, one byte more. */
const sixteen = (over: boolean) => Array.from({ length: 16 }, (_, n) => id(n, n < (over ? 2 : 1) ? 32 : 31));

test("each loaded adventure is swept once, and another load never reads the old list", () => {
  let sweeps = 0;
  const loaded = (ids: string[]) => {
    const pnjs = new Map([["asker", asker(ids)]]);
    return { pnjs: { values: () => (sweeps++, pnjs.values()) }, cosas: new Map() } as never;
  };
  const first = loaded(["one"]), second = loaded(["two"]);
  for (let n = 0; n < 3; n++) {
    assert.deepEqual(pruebasDeclaradas(first, "m"), ["one"]);
    assert.deepEqual(pruebasDeclaradas(first, "other"), []);
    assert.deepEqual(pruebasDeclaradas(second, "m"), ["two"]);
  }
  assert.equal(sweeps, 2);
});

test("over the plug: whole at 512 B, missing data one byte later, and a reconnection keeps nothing of before", () => {
  const sign = signer("una-clave-de-prueba-larga");
  const world = (ids: string[]) => new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: adventure(ids), todasAlEntrar: true }), log: () => {}, identitySign: sign });
  let inst = world(sixteen(false)), link = inst.join(0);
  let hear: Parameters<typeof link.onMessage>[0];
  // One page whose socket is made again: the same session hears a second world.
  const transport: typeof link = { ...link, send: (...a) => link.send(...a), onMessage: (f) => { hear = f; link.onMessage(f); }, flush: () => link.flush() };
  let token: string | null = null;
  const page = crearCliente();
  new ClientSession(transport, { features: page.parts, identity: { load: () => token, save: (t) => { token = t; } } });
  const pump = () => { for (let i = 0; i < 4; i++) { link.flush(); inst.tick(); link.flush(); } };
  const reconnect = (ids: string[]) => { inst = world(ids); link = inst.join(0); link.onMessage(hear); pump(); return page.misiones.libro()[0]!; };

  pump();
  const fits = page.misiones.libro()[0]!;
  assert.equal(sixteen(false).join(",").length, 512);
  assert.deepEqual([fits.pruebas, fits.pruebasIncompletas], [sixteen(false), undefined]);

  const over = reconnect(sixteen(true));
  assert.equal(sixteen(true).join(",").length, 513);
  assert.deepEqual([over.pruebas, over.pruebasIncompletas], [undefined, true], "no id, whole or cut");
  const report = armar([over], [], [], "2026-01-01T10:00:00.000Z", [], over.pruebas ?? []);
  assert.deepEqual([report.pruebas, report.pruebas_sin_lista], [[], ["M"]]);
  try {
    for (const [lang, missing] of [["en", "Data missing"], ["es", "Faltan datos"]] as const) {
      fijarIdioma(lang);
      assert.ok(JSON.stringify(secciones(report)).includes(missing), lang);
    }
  } finally { fijarIdioma("en"); }

  const again = reconnect(["one"]);
  assert.deepEqual([again.pruebas, again.pruebasIncompletas], [["one"], undefined]);
});
