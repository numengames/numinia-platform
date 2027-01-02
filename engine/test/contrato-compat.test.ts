// The compatibility contract (docs/COMPATIBILIDAD.md) against the code: the «Hoy» column of its table must equal the
// versions the code exports today. Raising a format version without the table (or the table without the code) fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { hex } from "../packages/core/src/index.ts";
import { API_VERSION } from "../packages/feature/src/index.ts";
import { WIRE_FORMAT } from "../packages/net/src/index.ts";
import { REFERENCE, referenceRecording, replayFingerprint } from "../packages/sim/src/index.ts";
import { ESQUEMA, PARTES } from "../packages/server/src/mundo-zip.ts";
import { ESQUEMA_MUNDO } from "../packages/server/src/mundo-carpeta.ts";
import { ESQUEMA_DATOS } from "../packages/server/src/datos.ts";
import funciones from "../features/servidor.ts";
import { codigo } from "./util/fuente.ts";

const DOC = "docs/COMPATIBILIDAD.md";
const doc = readFileSync(DOC, "utf8");

/** The «Hoy» cell of each table row, by the surface name in the first column. */
function hoy(): Map<string, string> {
  const out = new Map<string, string>();
  for (const linea of doc.split("\n")) {
    if (!linea.startsWith("| `")) continue;
    const celdas = linea.split("|").map((c) => c.trim());
    const nombre = /^`([a-z-]+)`/.exec(celdas[1] ?? "")?.[1];
    const valor = /^`([^`]+)`$/.exec(celdas[2] ?? "")?.[1];
    if (nombre && valor) out.set(nombre, valor);
  }
  return out;
}

function comprobar(fila: string, esperado: string): void {
  const celda = hoy().get(fila);
  assert.ok(celda !== undefined, `${DOC}: falta la fila \`${fila}\` (con su valor entre comillas invertidas en la columna «Hoy»)`);
  assert.equal(celda, esperado, `${DOC}, fila \`${fila}\`: la tabla dice «${celda}» y el código dice «${esperado}». Si el cambio es voluntario, actualiza la tabla (y el salto de versión según docs/VERSIONES.md); si no, deshaz el cambio de formato.`);
}

test("contrato: every surface of the table exists and nothing else is missing", () => {
  assert.deepEqual([...hoy().keys()].sort(), ["api-piezas", "cable", "datos-pieza", "huella", "limites", "mundo-json", "piezas", "zip"],
    `${DOC}: la tabla debe tener exactamente estas filas; si añades una superficie, añádela también aquí`);
});

test("contrato: piezas — the version of each piece the server runs", () => {
  const todas = new Map<string, number>();
  for (const p of funciones) todas.set(p.feature.id, p.feature.version);
  const distintas = [...todas].filter(([, v]) => v !== 1).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, v]) => `${id}=${v}`);
  comprobar("piezas", `${distintas.join(", ")}; resto=1`);
});

// No hand-kept count of pieces (a new one is additive): a piece dropped from the server's list while its folder stays fails here,
// and a folder taken out shows in docs/FUNCIONES.md (test/indice-funciones.test.ts).
test("contrato: piezas — every features/<id>/server.ts is run by features/servidor.ts", () => {
  const lista = readFileSync("features/servidor.ts", "utf8");
  const sueltas = readdirSync("features").filter((d) => existsSync(`features/${d}/server.ts`) && !lista.includes(`from "./${d}/server.ts"`));
  assert.deepEqual(sueltas, []);
});

test("contrato: datos-pieza — the schema name written in datos/<pieza>.json", () => comprobar("datos-pieza", ESQUEMA_DATOS));

test("contrato: api-piezas — the version of the piece API", () => comprobar("api-piezas", `API_VERSION=${API_VERSION}`));

test("contrato: cable — the wire format", () => comprobar("cable", `WIRE_FORMAT=${WIRE_FORMAT}`));

test("contrato: huella — the pinned reference fingerprint", () => {
  comprobar("huella", hex(replayFingerprint(referenceRecording(REFERENCE.seed, REFERENCE.ticks, REFERENCE.n))));
});

test("contrato: zip — the manifest schema and the parts it carries", () => comprobar("zip", `${ESQUEMA}; PARTES=${PARTES.join(",")}`));

test("contrato: mundo-json — the world folder's schema", () => comprobar("mundo-json", ESQUEMA_MUNDO));

test("contrato: limites — limits.json schema and version", () => {
  const lim = JSON.parse(readFileSync("limits.json", "utf8"));
  comprobar("limites", `${lim.schema}; version=${lim.version}`);
});

test("contrato: the piece API has no version constant yet (if one appears, put it in the table)", () => {
  const fuente = codigo("packages/feature/src/index.ts");
  assert.ok(!/export const (API_VERSION|FEATURE_API|API_FORMAT)\b/.test(fuente),
    `${DOC}: packages/feature exporta ya una versión de API: añade la fila \`api\` a la tabla y a este test, y quita el pendiente 1`);
});
