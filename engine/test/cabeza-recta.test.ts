// A VRM avatar holds its head straight: the mean sideways roll of the head over a cycle stays small in the idle and in every walk (the brisk walk's loop was
// captured with the head cocked 8–9° to a side). Pure numbers on the real house avatars and clips, no GPU (tools/medir-postura.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CADENA_POSTURA, POSTURA_MIN_RAD, erguirPostura, ladeo } from "../packages/render/src/postura-erguida.ts";
import { AVATARES, medirPostura } from "../tools/medir-postura.ts";

const rz = (a: number): number[] => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const N = 40;
/** A loop whose head and neck are cocked `roll` rad to the body's left (a turn about +z tips the top towards -x: so the left lean is a turn of -roll). */
function bucle(rollCuello: number, rollCabeza: number): Map<string, { values: number[] }> {
  const m = new Map<string, { values: number[] }>();
  for (const h of CADENA_POSTURA) m.set(h, { values: [] });
  for (let k = 0; k < N; k++) for (const h of CADENA_POSTURA) m.get(h)!.values.push(...(h === "neck" ? rz(-rollCuello) : h === "head" ? rz(-rollCabeza) : rz(0)));
  return m;
}
const rollMedio = (m: Map<string, { values: number[] }>): number => {
  const c = { huesos: [...CADENA_POSTURA] as string[], pistas: m as never, n: N };
  let s = 0; for (let k = 0; k < N; k++) s += ladeo(c, k); return s / N;
};

test("a head cocked to a side is brought upright, and a second pass changes nothing", () => {
  const m = bucle(0.05, 0.1); // 8.6° to the left
  assert.ok(Math.abs(rollMedio(m)) > 0.14, `before: ${rollMedio(m)}`);
  const r = erguirPostura((h) => m.get(h), 0.07);
  assert.ok(Math.abs(rollMedio(m)) < 0.005, `after: ${rollMedio(m)}`);
  assert.ok(Math.abs(r.ladeoAntesRad) > 0.14 && r.ladeoCuelloRad !== 0 && r.ladeoCabezaRad !== 0);
  const r2 = erguirPostura((h) => m.get(h), 0.07);
  assert.deepEqual([r2.ladeoCuelloRad, r2.ladeoCabezaRad], [0, 0]);
});

test("a head within the threshold is left alone", () => {
  const m = bucle(0, POSTURA_MIN_RAD / 2);
  const antes = [...m.get("head")!.values];
  erguirPostura((h) => m.get(h), 0.07);
  assert.deepEqual(m.get("head")!.values, antes);
});

test("every house VRM avatar holds its head straight, standing and walking", { timeout: 600_000 }, async () => {
  for (const a of AVATARES) {
    const filas = await medirPostura(a, [{ id: "quieto", velocidad: 0 }, { id: "pasear", velocidad: 1 }, { id: "andar", velocidad: 2 }, { id: "paso", velocidad: 3.3 }]);
    for (const f of filas) {
      assert.ok(Math.abs(f.ladeo.media) < 3, `${a} ${f.escenario} (${f.clip}): head roll mean ${f.ladeo.media}° `);
      assert.ok(Math.abs(f.ladeoCuello.media) < 3, `${a} ${f.escenario} (${f.clip}): neck roll mean ${f.ladeoCuello.media}°`);
    }
  }
});
