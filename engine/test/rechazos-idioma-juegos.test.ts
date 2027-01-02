// Refusals of darts, hoop, inventory, nature and the shared `colocar` follow the world's language: in an English world none is Spanish.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import canastaCasa, { crearCanasta } from "../features/canasta/server.ts";
import dardosCasa, { crearDardos } from "../features/dardos/server.ts";
import inventarioCasa, { crearInventario } from "../features/inventario/server.ts";
import { crearNaturaleza } from "../features/naturaleza/server.ts";
import { crearCliente as canasta } from "../features/canasta/client.ts";
import { crearCliente as dardos } from "../features/dardos/client.ts";
import { crearCliente as inventario } from "../features/inventario/client.ts";
import { crearCliente as naturaleza } from "../features/naturaleza/client.ts";
import { dar, equipar, desequipar, mover, quitar, nuevoInventario } from "../features/inventario/reglas.ts";
import { validarSitio } from "../features/colocar.ts";
import { keeper } from "./util/base.ts";

const ESPANOL = /[áéíóúñ¿¡]|\b(el|la|los|las|una|esa|ese|esta|este|tienes|hueco|mundo|ya|estás|puedes|hay)\b/i;
const ingles = (texto: string) => assert.ok(texto.length > 0 && !ESPANOL.test(texto) && new TextEncoder().encode(texto).length <= 160, texto);

type Envio = [feature: string, intent: string, msg: Record<string, unknown>];
function rechazos(idioma: string | undefined, puede: boolean, envios: Envio[]): string[] {
  const sitio = { id: "x", nombre: "North", x: 40, z: 40, y: 0 };
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, identitySign: signer("una-clave-de-prueba-larga"), log: () => {}, puede: () => puede,
    features: [crearCanasta({ idioma, sitios: [sitio] }), crearDardos({ idioma, sitios: [{ ...sitio, id: "d" }] }), crearInventario({ idioma, objetos: () => [] }), crearNaturaleza(null, undefined, { leer: () => 7 }, idioma)] });
  const t = inst.join(0), motivos: string[] = [];
  const s = new ClientSession(t, { identity: keeper(), features: [...canasta().parts, ...dardos().parts, ...inventario().parts, naturaleza().part] });
  s.features.tap((_f, event, msg) => { if (event === "rechazado") motivos.push(String(msg.motivo)); });
  const pump = () => { for (let i = 0; i < 12; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  for (const [f, i, m] of envios) { assert.equal(s.features.send(f, i, m).ok, true, `${f}.${i}`); pump(); }
  return motivos;
}

const ENVIOS: Envio[] = [
  ["canasta", "jugar", { sitio: "nada" }], ["canasta", "jugar", { sitio: "x", desde: "sitio" }], ["canasta", "salir", {}], ["canasta", "colocar", { sitio: "nada" }],
  ["dardos", "jugar", { sitio: "nada" }], ["dardos", "jugar", { sitio: "d" }], ["dardos", "cambiar", { sitio: "d" }], ["dardos", "empezar", { sitio: "d" }], ["dardos", "salir", {}],
  ["dardos", "colocar", { sitio: "cap-1" }],
  ["inventario", "equipar", { id: "o9" }], ["inventario", "desequipar", { id: "o9" }], ["inventario", "soltar", { id: "o9" }], ["inventario", "mover", { id: "o9", hueco: 1 }],
  ["inventario", "hueco", { fila: 0, hueco: 0, tipo: "objeto", id: "o9" }],
  ["naturaleza", "encender", { activa: true }],
];

test("an English world refuses in English; a Spanish or unnamed one keeps the Spanish text", () => {
  for (const puede of [true, false]) {
    const en = rechazos("en", puede, ENVIOS);
    assert.equal(en.length, ENVIOS.length, en.join(" | "));
    en.forEach(ingles);
    const es = rechazos("es", puede, ENVIOS);
    assert.deepEqual(rechazos(undefined, puede, ENVIOS), es);
    es.forEach((m, i) => assert.notEqual(m, en[i]));
  }
});

test("the pure refusals (bag rules, placing) follow the language too", () => {
  const inv = nuevoInventario();
  const malos = [dar(inv, { tipo: "x" as never, clase: "a", nombre: "a" }, "en"), dar(inv, { tipo: "arma", clase: "", nombre: "" }, "en"), quitar(inv, "o9", undefined, "en"), equipar(inv, "o9", "en"), desequipar(inv, "o9", "en"), mover(inv, "o9", 1, "en")];
  for (const r of malos) { assert.equal(r.ok, false); if (!r.ok) ingles(r.motivo); }
  const otros = [{ id: "a", x: 0, z: 0 }], casos = [[NaN, 0], [9000, 0], [30, 30], [1, 0]];
  for (const [x, z] of casos) { const r = validarSitio(x, z, { idioma: "en", personas: [{ x: 30, z: 30 }], otros }); assert.equal(r.ok, false); if (!r.ok) ingles(r.texto); }
  const cuesta = validarSitio(50, 50, { idioma: "en", personas: [], otros: [], alturaSuelo: (x) => x });
  if (!cuesta.ok) ingles(cuesta.texto); else assert.fail("a slope is refused");
});

test("a world in English loads these pieces with its language; a Spanish one keeps the house instance", () => {
  const cargar = (language: string) => [canastaCasa, dardosCasa, inventarioCasa].map((p) => p.world!.load({ language, read: () => undefined, io: {}, log: () => {} } as never));
  assert.ok(cargar("en").every((p) => p !== undefined));
  assert.ok(cargar("es").every((p) => p === undefined));
});

test("no refusal of these servers is written as a bare literal", () => {
  for (const f of ["canasta/server.ts", "dardos/server.ts", "inventario/server.ts", "naturaleza/server.ts", "colocar.ts"]) {
    const codigo = readFileSync(new URL(`../features/${f}`, import.meta.url), "utf8");
    assert.deepEqual(codigo.match(/(rechazar\(e, |return (no\()?|texto: |motivo: )["`][A-ZÁÉÍÓÚ¿¡«][^"`\n]* [^\n]{0,40}/g)?.filter((l) => !/He (movido|puesto)|Fuera|Empate|texto: "Has salido|partida cancelada|Triple|Doble|Bull|Diana/.test(l)) ?? [], [], f);
  }
});
