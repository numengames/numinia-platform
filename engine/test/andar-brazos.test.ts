// t_d2f3e43c: walking by swinging the arms a little (andar-brazos.ts, pure) and the effort of the two hand gestures.
// What is tested: synthetic hand tracks (a sine to-and-fro, a held arm, jitter). What is NOT: a real person's arms on a Quest;
// the numbers in andar-brazos.ts are a first pass to adjust there, and the effort comparison is a model, not a measurement of anyone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearAndarBrazos, crearMedidorEsfuerzo, BRAZOS_MIN_MS, BRAZOS_TOPE_MS, BRAZOS_RITMO, type ManoBrazo } from "../packages/render/src/andar-brazos.ts";
import { AJUSTES_MOTOR } from "../packages/client/src/ajustes-motor.ts";
import { crearSaltoManos } from "../packages/render/src/salto-manos.ts";
import { pasoVR } from "../packages/render/src/vr-paso.ts";

const HZ = 72, DT = 1 / HZ;
const TAU = Math.PI * 2;
/** Both hands swung to and fro `amp` m (peak, along the facing) at `f` Hz, in anti-phase, at waist height below the head. */
const balanceo = (amp: number, f: number) => (t: number): ManoBrazo[] => [
  { lado: "izq", x: -0.2, y: -0.55, z: -0.1 + amp * Math.sin(TAU * f * t) },
  { lado: "der", x: 0.2, y: -0.55, z: -0.1 - amp * Math.sin(TAU * f * t) },
];
function correr(pose: (t: number) => ManoBrazo[], seg: number, a = crearAndarBrazos(), desde = 0): { a: ReturnType<typeof crearAndarBrazos>; v: number[] } {
  const v: number[] = [];
  for (let t = desde; t < desde + seg; t += DT) v.push(a.paso(DT, pose(t)));
  return { a, v };
}
const media = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;

test("brazos: dos brazos que se mueven un poco → andas, y más rápido cuanto más grande el movimiento", () => {
  const poco = media(correr(balanceo(0.06, 1), 4).v.slice(-72));
  const normal = media(correr(balanceo(0.12, 1.1), 4).v.slice(-72));
  const mucho = media(correr(balanceo(0.3, 1.5), 4).v.slice(-72));
  assert.ok(poco > 0, `6 cm de vaivén ya anda (${poco.toFixed(2)})`);
  assert.ok(normal > poco, `${normal.toFixed(2)} > ${poco.toFixed(2)}`);
  assert.ok(mucho >= normal && mucho <= 1, "nunca pasa del paso de andar (1 = BRAZOS_RITMO de la palanca)");
  assert.ok(BRAZOS_RITMO < 0.9, "BRAZOS_RITMO no llega a correr (0,9 de empuje)");
});

test("brazos: quietos (con el temblor del seguimiento) → 0; brazos en alto quietos → 0", () => {
  const tiembla = (t: number): ManoBrazo[] => [
    { lado: "izq", x: -0.2, y: -0.5 + 0.0015 * Math.sin(t * 977), z: -0.1 },
    { lado: "der", x: 0.2, y: -0.5 + 0.0015 * Math.cos(t * 811), z: -0.1 },
  ];
  assert.equal(Math.max(...correr(tiembla, 3).v), 0);
  const alto = (): ManoBrazo[] => [{ lado: "izq", x: -0.2, y: -0.1, z: -0.5 }, { lado: "der", x: 0.2, y: -0.1, z: -0.5 }];
  assert.equal(Math.max(...correr(alto, 3).v), 0, "mantener el brazo en alto no es andar con los brazos");
});

test("brazos: una sola mano (saludar, rascarse, otra mano ausente) no anda", () => {
  const una = (t: number): ManoBrazo[] => [{ lado: "der", x: 0.2, y: -0.3, z: -0.3 + 0.2 * Math.sin(TAU * 1.5 * t) }];
  assert.equal(Math.max(...correr(una, 3).v), 0, "la otra no se ve");
  const unaQuieta = (t: number): ManoBrazo[] => [{ lado: "izq", x: -0.2, y: -0.55, z: -0.1 }, { lado: "der", x: 0.2, y: -0.3, z: -0.3 + 0.2 * Math.sin(TAU * 1.5 * t) }];
  assert.equal(Math.max(...correr(unaQuieta, 3).v), 0, "la otra quieta");
});

test("brazos: al dejar de moverlos paras en un instante, sin quedarte deslizando", () => {
  const a = crearAndarBrazos();
  correr(balanceo(0.12, 1.1), 3, a);
  // the arms come to rest over 0.2 s, as real arms do (a hand cannot jump 12 cm in one frame)
  const frena = (t: number): ManoBrazo[] => { const k = Math.max(0, 1 - (t - 3) / 0.2); return balanceo(0.12 * k, 1.1)(t); };
  const { v } = correr(frena, 1.5, a, 3);
  assert.ok(v[0] > 0, "no corta en seco en el mismo cuadro (suaviza)");
  assert.equal(v[Math.round(0.9 * HZ)], 0, `a los 0,9 s ya es 0 (${v[Math.round(0.9 * HZ)]})`);
});

test("brazos: el giro del brazo (vaivén que se para un instante en cada extremo) no corta el paso", () => {
  const v = correr(balanceo(0.1, 1), 6).v.slice(2 * HZ);
  assert.ok(Math.min(...v) > 0, `no baja a 0 entre pasos (${Math.min(...v).toFixed(2)})`);
});

test("brazos: un salto del seguimiento, un cuadro parado o una mano que se va empieza de cero y no lanza", () => {
  const a = crearAndarBrazos();
  const salta = (t: number): ManoBrazo[] => [{ lado: "izq", x: -0.2, y: -0.5 + (t > 1 ? 3 : 0), z: 0 }, { lado: "der", x: 0.2, y: -0.5, z: 0 }];
  assert.equal(Math.max(...correr(salta, 2, a).v), 0);
  assert.equal(a.paso(1, balanceo(0.3, 1.5)(0)), a.velocidad, "un cuadro de 1 s no se lee");
  assert.equal(a.paso(DT, [{ lado: "izq", x: NaN, y: 0, z: 0 }]), 0);
});

test("brazos: el vaivén suave de andar no es un salto con las manos (los dos a la vez, rápido)", () => {
  const s = crearSaltoManos();
  let saltos = 0;
  const pose = balanceo(0.15, 1.3);
  for (let t = 0; t < 6; t += DT) { const [i, d] = pose(t); if (s.muestra(t * 1000, i.y + 0.1 * Math.sin(TAU * 1.3 * t), d.y - 0.1 * Math.sin(TAU * 1.3 * t))) saltos++; }
  assert.equal(saltos, 0);
});

test("brazos: el paso que sale es el de andar con la palanca (nunca corre)", () => {
  const p = pasoVR(0 * BRAZOS_RITMO, -1 * BRAZOS_RITMO, 1);
  assert.equal(p.correr, false);
});

// ---- effort: the two gestures on the same synthetic walk of 10 s ----
test("esfuerzo: mover los brazos cuesta menos tiempo con el brazo en alto que apuntar con la mano, y se mide con números", () => {
  const apuntar = crearMedidorEsfuerzo(), brazos = crearMedidorEsfuerzo();
  const pos = balanceo(0.12, 1.1);
  for (let t = 0; t < 10; t += DT) {
    // pinch-and-point: the hand held out in front of the shoulder (about 0.1 m under the head), nearly still; the other arm hangs
    apuntar.muestra(DT, [{ lado: "der", x: 0.2, y: -0.12 + 0.002 * Math.sin(t * 5), z: -0.45 }], 0.7 * 1.5 * DT);
    brazos.muestra(DT, pos(t), 0.7 * 1.5 * DT);
  }
  const a = apuntar.esfuerzo(), b = brazos.esfuerzo();
  assert.ok(a.brazoArribaPct >= 95, `apuntar: el brazo está en alto casi todo el rato (${a.brazoArribaPct} %)`);
  assert.equal(b.brazoArribaPct, 0, "mover los brazos: a la altura de la cintura, nunca en alto");
  assert.ok(a.manoPorMetro !== null && b.manoPorMetro !== null);
  assert.ok(b.manoPorMetro! > a.manoPorMetro!, "a cambio las manos viajan más (se mueven): es lo que se compara con la persona, no un veredicto");
  assert.ok(Math.abs(a.segundos - 10) < 0.1);
});

test("el ajuste gestoAndarVR ofrece «brazos» sin cambiar el defecto, y vr.ts solo lo usa si se pide", () => {
  const a = AJUSTES_MOTOR.find((x) => x.id === "gestoAndarVR")!;
  assert.equal(a.defecto, "apuntar");
  assert.ok((a as { opciones: { valor: string }[] }).opciones.some((o) => o.valor === "brazos"));
  const VR = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  assert.match(VR, /gestoAndar === "brazos"[\s\S]{0,500}h\.manos\?\.brazos\?\.\(menu\.abierto \? LADO_RELOJ : null\)/, "never with the watch's hand");
  assert.match(VR, /if \(visible && !lx && !ly && !enPanel\) for \(const m of h\.manos\?\.brazos/, "never with the stick or inside a panel");
  assert.match(VR, /moveX = fx \* s \* BRAZOS_RITMO/, "walks where the head looks");
  assert.match(VR, /gestoAndar === "apuntar" \? h\.manos\?\.andar/, "the pinch-and-point walk is untouched");
  const MAN = readFileSync(new URL("../packages/render/src/manos.ts", import.meta.url), "utf8");
  assert.match(MAN, /brazos\(excluida\?: Lado \| null\)[\s\S]{0,400}ocupada\(r\.lado\) \|\| r\.pellizco/, "a pinching or busy hand never swings you");
  assert.ok(BRAZOS_MIN_MS < BRAZOS_TOPE_MS);
});
