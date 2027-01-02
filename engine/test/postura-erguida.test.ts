// An avatar carries itself like a person: head up, eyes forward, back straight. The house loops that droop (the brisk walk and the jog look at the floor, the
// idle and the seated one lean) have their constant head and trunk droop taken out once (packages/render/src/postura-erguida.ts); the swing is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CADENA_POSTURA, TRONCO_MAX_RAD, POSTURA_MIN_RAD, erguirEnRig, erguirPostura, mirada, tronco } from "../packages/render/src/postura-erguida.ts";

const rx = (a: number): number[] => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
type Pista = { values: number[] };
const N = 40;
/** A loop: pelvis level, spine leaning `lean` rad forward with a `swing` of ±swing, neck dropping the head by `cuelloBaja`, the head by `cabezaBaja`. A turn of +a about x tips the top forward / the nose down. */
function bucle(lean: number, cuelloBaja: number, cabezaBaja: number, swing = 0.03, huesos: readonly string[] = CADENA_POSTURA): Map<string, Pista> {
  const m = new Map<string, Pista>();
  for (const h of huesos) m.set(h, { values: [] });
  for (let k = 0; k < N; k++) {
    const s = swing * Math.sin((k / N) * 2 * Math.PI);
    for (const h of huesos) m.get(h)!.values.push(...(h === "spine" ? rx(lean + s) : h === "neck" ? rx(cuelloBaja) : h === "head" ? rx(cabezaBaja) : rx(0)));
  }
  return m;
}
const cadena = (m: Map<string, Pista>) => {
  const huesos = CADENA_POSTURA.filter((h) => m.has(h)) as string[];
  return { huesos, pistas: m as Map<string, { values: ArrayLike<number> & { [i: number]: number } }>, n: N };
};
const mediaDe = (f: (k: number) => number): number => { let s = 0; for (let k = 0; k < N; k++) s += f(k); return s / N; };
const gazeMedia = (m: Map<string, Pista>): number => { const c = cadena(m); return mediaDe((k) => mirada(c, k)); };
const leanMedia = (m: Map<string, Pista>, hasta = "spine"): number => { const c = cadena(m); return mediaDe((k) => tronco(c, k, hasta)); };
const deg = (r: number): number => (r * 180) / Math.PI;

test("a dropped head and a leaning trunk are brought to the horizon and to the allowed lean", () => {
  const m = bucle(0.3, 0.35, 0.1); // trunk 17° forward, neck + head 26° down on top of it: the gaze is ~43° below the horizon
  assert.ok(deg(gazeMedia(m)) < -35, `before: ${deg(gazeMedia(m))}`);
  const r = erguirPostura((h) => m.get(h), 0.07);
  assert.ok(Math.abs(gazeMedia(m)) < 0.005, `gaze after: ${deg(gazeMedia(m))}°`);
  assert.ok(Math.abs(leanMedia(m) - 0.07) < 0.005, `lean after: ${deg(leanMedia(m))}°`);
  assert.ok(r.troncoRad < -0.2 && r.cuelloRad !== 0 && r.cabezaRad !== 0, JSON.stringify(r)); // the trunk turned back; the neck and the head took the rest of the gaze
  assert.ok(Math.abs(r.miradaAntesRad) > 0.5);
});

test("the swing around the means is kept, and a second pass changes nothing", () => {
  const m = bucle(0.3, 0.35, 0.1, 0.05);
  const gaze = (): number[] => { const c = cadena(m); return Array.from({ length: N }, (_, k) => mirada(c, k)); };
  const rango = (v: number[]): number => Math.max(...v) - Math.min(...v);
  const antes = rango(gaze());
  erguirPostura((h) => m.get(h), 0.07);
  assert.ok(Math.abs(rango(gaze()) - antes) < 0.01, `the nod of the cycle stays: ${antes} → ${rango(gaze())}`);
  const copia = new Map([...m].map(([k, v]) => [k, { values: [...v.values] }]));
  const r2 = erguirPostura((h) => m.get(h), 0.07);
  assert.deepEqual([r2.troncoRad, r2.cuelloRad, r2.cabezaRad], [0, 0, 0]);
  for (const [k, v] of copia) assert.deepEqual(m.get(k)!.values, v.values, k);
});

test("a loop that is already upright is left alone (below the thresholds)", () => {
  const m = bucle(0.05, 0, 0); // trunk 3° (the allowed 4° or more)
  const antes = [...m].map(([k, v]) => [k, [...v.values]] as const);
  const r = erguirPostura((h) => m.get(h), 0.07);
  assert.ok(Math.abs(r.troncoRad) < POSTURA_MIN_RAD);
  for (const [k, v] of antes) if (k !== "head" && k !== "neck") assert.deepEqual(m.get(k)!.values, v, k);
});

test("a sprint keeps its lean (only its gaze is levelled); the idle, the walks and the seated pose stand nearly straight", () => {
  assert.ok(TRONCO_MAX_RAD.correr >= 0.3 && TRONCO_MAX_RAD.correr <= 0.5);
  for (const k of ["quieto", "andar", "brioso", "sentado"]) assert.ok(TRONCO_MAX_RAD[k] <= 0.08, k);
  assert.ok(TRONCO_MAX_RAD.trotar <= 0.2);
  const m = bucle(0.7, 0.3, 0); // 40° lean
  erguirPostura((h) => m.get(h), TRONCO_MAX_RAD.correr);
  assert.ok(Math.abs(leanMedia(m) - TRONCO_MAX_RAD.correr) < 0.01);
  assert.ok(Math.abs(gazeMedia(m)) < 0.005);
});

test("only the bones the file has take part; a chain whose tracks do not share their key frames is left alone", () => {
  const sin = bucle(0.3, 0.3, 0.1, 0.03, ["hips", "spine", "head"]); // no chest, no neck: the head takes all the correction
  const r = erguirPostura((h) => sin.get(h), 0.07);
  assert.equal(r.cuelloRad, 0);
  assert.ok(Math.abs(gazeMedia(sin)) < 0.005 && r.cabezaRad !== 0);
  const raro = bucle(0.3, 0.3, 0.1);
  raro.get("neck")!.values.length -= 4; // one key frame short
  const antes = [...raro].map(([k, v]) => [k, [...v.values]] as const);
  assert.deepEqual(erguirPostura((h) => raro.get(h), 0.07), { troncoRad: 0, cuelloRad: 0, cabezaRad: 0, miradaAntesRad: 0, troncoAntesRad: 0, ladeoAntesRad: 0, ladeoCuelloRad: 0, ladeoCabezaRad: 0 });
  for (const [k, v] of antes) assert.deepEqual(raro.get(k)!.values, v, k);
  assert.equal(erguirPostura(() => undefined, 0.07).troncoRad, 0);
});

test("a VRM 0.x rig (x and z of every turn negated) comes out the same as a 1.0 one", () => {
  const a = bucle(0.3, 0.35, 0.1), b = bucle(0.3, 0.35, 0.1);
  for (const p of b.values()) for (let k = 0; k + 3 < p.values.length; k += 4) { p.values[k] = -p.values[k]; p.values[k + 2] = -p.values[k + 2]; }
  erguirEnRig(a, false, 0.07);
  erguirEnRig(b, true, 0.07);
  for (const [k, p] of a) for (let i = 0; i < p.values.length; i++) {
    const esperado = p.values[i], espejo = b.get(k)!.values[i], signo = i % 4 === 0 || i % 4 === 2 ? -1 : 1;
    assert.ok(Math.abs(esperado - signo * espejo) < 1e-9, `${k}[${i}]`);
  }
});
