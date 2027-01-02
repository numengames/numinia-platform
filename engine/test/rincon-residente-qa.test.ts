// The resident AI's corner in the QA Range: people appear with nobody beside them, and the arrival signs and the map say where the resident is.
// The distances are taken from the edge of the arrival circle, not from its centre: that is the worst place a person may appear at.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = "plantillas/qa-range/", LIBRE_M = 12, RADIO_RINCON = 6;
const leer = (p: string) => JSON.parse(readFileSync(RAIZ + p, "utf8"));
type XZ = { x: number; z: number };
const llegada = leer("entorno/entorno.json").aparicion as XZ & { radio: number };
const aLlegada = (p: XZ) => Math.hypot(p.x - llegada.x, p.z - llegada.z) - llegada.radio;
const punto = () => (leer("aventura/ficha.json").mapa.puntos as (XZ & { nombre: { en: string; es: string } })[]).find((p) => p.nombre.en === "URSA CORNER");
const letreros = (): (XZ & { nombre: string })[] => {
  const vivos = new Map<string, XZ & { nombre: string }>();
  for (const l of readFileSync(RAIZ + "datos/objetos.jsonl", "utf8").split("\n").filter(Boolean)) { const e = JSON.parse(l); if (e.op === "s") vivos.set(e.key, e.value); }
  return [...vivos.values()].filter((o) => /^Sign/.test(o.nombre));
};

test("nobody of the range stands within 12 m of any point where people appear", () => {
  const gente: [string, XZ][] = [
    ...readdirSync(RAIZ + "aventura/pnj").map((f): [string, XZ] => [f, leer("aventura/pnj/" + f).posicion]),
    ...Object.entries(leer("aventura/qa-puestos.json") as Record<string, XZ>)];
  assert.ok(gente.length >= 30);
  for (const [quien, p] of gente) assert.ok(aLlegada(p) >= LIBRE_M, `${quien} stands ${aLlegada(p).toFixed(1)} m from the edge of the arrival circle`);
});

test("the resident's corner is on the map in both languages, has its sign, and lies clear of the arrival and of every other station", () => {
  const p = punto();
  assert.ok(p, "URSA CORNER is a point of the map");
  assert.equal(p.nombre.es, "RINCON DE URSA");
  assert.ok(aLlegada(p) - RADIO_RINCON >= LIBRE_M, "even the near edge of the corner is out of the arrival's 12 m");
  const cartel = letreros().find((l) => l.nombre === "Sign: ursa corner");
  assert.ok(cartel && Math.hypot(cartel.x - p.x, cartel.z - p.z) <= 8, "its sign stands at the corner");
  const guardian = leer("entorno/lucha.json").criaturas.find((c: { id: string }) => c.id === "guardian-1") as XZ;
  assert.ok(Math.hypot(guardian.x - p.x, guardian.z - p.z) > 20, "out of the guardian's reach");
  for (const [quien, j] of Object.entries(leer("aventura/qa-puestos.json") as Record<string, XZ>)) assert.ok(Math.hypot(j.x - p.x, j.z - p.z) > RADIO_RINCON + 8, `${quien} is not in the corner`);
});

test("the signs a person meets on arrival are drawn from the table that holds the corner", () => {
  const g = readFileSync("tools/plantilla-qa-range.mjs", "utf8");
  assert.match(g, /EN_LLEGADA = \["urs"\]/); // the overview sign of the plaza
  assert.match(g, /ang: 270[^\n]*\["urs", ""\]/); // the west signpost, where its path leaves
});

// The resident itself is not part of the template (it is whoever runs the world's inhabitant). HABITANTE=<file> checks one against the corner.
const fichero = process.env.HABITANTE ?? "";
test("the resident given in HABITANTE walks inside the corner", { skip: fichero && existsSync(fichero) ? false : "HABITANTE not set" }, () => {
  const p = punto()!, ruta = JSON.parse(readFileSync(join(fichero), "utf8")).ruta as XZ[];
  for (const r of ruta) assert.ok(Math.hypot(r.x - p.x, r.z - p.z) <= RADIO_RINCON, `(${r.x}, ${r.z}) is outside the corner`);
});
