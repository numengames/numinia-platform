// The shared handle (vr-pintura.ts `pintarAsa`): pure, against a recording stand-in for the canvas (no browser, no three.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PANEL, coloresAsa, pintarAsa, textoAsa, type EstadoAsa } from "../packages/render/src/vr-pintura.ts";
import { BARRA, LIENZO } from "../packages/render/src/condiciones-vr-geom.ts";
import { es } from "../packages/render/src/textos-vr/es.ts";
import { en } from "../packages/render/src/textos-vr/en.ts";

type Op = { op: string; estilo: string; args: unknown[] };
/** A canvas that writes down what it is asked to do: each fill/stroke with the style current at that moment, each text with its position. */
function lienzoFalso() {
  const ops: Op[] = [], xs: number[] = [];
  const g: Record<string, unknown> = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic" };
  const px = (): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(g.font))?.[1] ?? 10);
  const reg = (op: string, estilo: string, ...args: unknown[]): void => { ops.push({ op, estilo, args }); };
  Object.assign(g, {
    save() {}, restore() {}, beginPath() {}, closePath() {},
    moveTo: (x: number) => { xs.push(x); }, lineTo: (x: number) => { xs.push(x); }, arcTo: (_a: number, _b: number, x: number) => { xs.push(x); },
    arc: (x: number, y: number, r: number) => { xs.push(x - r, x + r); reg("arc", String(g.fillStyle), x, y, r); },
    fill: () => reg("fill", String(g.fillStyle)), stroke: () => reg("stroke", String(g.strokeStyle), g.lineWidth),
    measureText: (t: string) => ({ width: t.length * px() * 0.5 }),
    fillText: (t: string, x: number, y: number) => { reg("texto", String(g.fillStyle), t, x, y); const w = t.length * px() * 0.5; xs.push(g.textAlign === "right" ? x - w : x, g.textAlign === "right" ? x : x + w); },
  });
  return { g: g as unknown as CanvasRenderingContext2D, ops, xs };
}
const textos = (ops: Op[]): string[] => ops.filter((o) => o.op === "texto").map((o) => String(o.args[0]));

test("the text follows the language: Spanish by default, English on «en», Spanish for anything unknown", () => {
  assert.equal(textoAsa("reposo", "es"), "Agarra y mueve");
  assert.equal(textoAsa("encima", "es-ES"), "Agarra y mueve");
  assert.equal(textoAsa("agarrado", "es"), "Suelta donde quieras");
  assert.equal(textoAsa("reposo", "en-GB"), "Grab and move");
  assert.equal(textoAsa("agarrado", "EN"), "Let go where you like");
  assert.equal(textoAsa("reposo", ""), es.asaAgarra);
  assert.equal(textoAsa("agarrado", "ja"), es.asaSuelta);
  assert.equal(textoAsa("reposo", null), es.asaAgarra);
  assert.notEqual(en.asaAgarra, es.asaAgarra);
  for (const t of [es.asaAgarra, es.asaSuelta, en.asaAgarra, en.asaSuelta]) assert.ok(t.length > 0 && t.length <= 24, "short enough for a handle: " + t);
});

test("pintarAsa writes the sentence of the state in the language and returns it", () => {
  for (const [idioma, estado, esperado] of [["es", "reposo", "Agarra y mueve"], ["es", "agarrado", "Suelta donde quieras"], ["en", "encima", "Grab and move"], ["en", "agarrado", "Let go where you like"]] as const) {
    const { g, ops } = lienzoFalso();
    assert.equal(pintarAsa(g, BARRA, estado, idioma), esperado);
    assert.deepEqual(textos(ops), [esperado]);
  }
});

test("the three states look different: ink outline under the ray, reverse type while held", () => {
  const dibuja = (e: EstadoAsa) => { const c = lienzoFalso(); pintarAsa(c.g, BARRA, e, "es"); return c.ops; };
  const reposo = dibuja("reposo"), encima = dibuja("encima"), agarrado = dibuja("agarrado");
  assert.equal(reposo.filter((o) => o.op === "stroke").length, 0, "at rest: no lit strip, just the pill, the grip and the text");
  assert.equal(encima.filter((o) => o.op === "stroke").length, 1);
  assert.equal(agarrado.filter((o) => o.op === "stroke").length, 1);
  assert.equal(agarrado.find((o) => o.op === "stroke")!.estilo, PANEL.accion);
  assert.equal(agarrado.find((o) => o.op === "fill")!.estilo, PANEL.accion);
  assert.equal(encima.find((o) => o.op === "stroke")!.estilo, PANEL.texto);
  assert.equal(encima.find((o) => o.op === "stroke")!.args[0], 6);
  assert.equal(agarrado.find((o) => o.op === "stroke")!.args[0], 4);
  const pastilla = (ops: Op[]) => ops.filter((o) => o.op === "fill").at(-7)!.estilo; // the pill is the last fill before the six dots
  assert.equal(pastilla(reposo), PANEL.suave); assert.equal(pastilla(encima), PANEL.texto); assert.equal(pastilla(agarrado), PANEL.inversa);
  assert.equal(coloresAsa("reposo").texto, PANEL.suave);
  // the grip: six dots in every state, in the colour of the text
  for (const ops of [reposo, encima, agarrado]) assert.equal(ops.filter((o) => o.op === "arc").length, 6);
  assert.equal(agarrado.filter((o) => o.op === "arc").every((o) => o.estilo === PANEL.inversa), true);
});

test("sizes: the handle never draws outside its own strip (plus the lit margin) and never over the canvas edge", () => {
  const casos = [BARRA, { x: 20, y: 0, w: 1000, h: 84 }, { x: 10, y: 40, w: 600, h: 84 }, { x: 0, y: 0, w: 420, h: 84 }, { x: 30, y: 0, w: 900, h: 56 }];
  for (const r of casos) for (const e of ["reposo", "encima", "agarrado"] as const) for (const idioma of ["es", "en"]) {
    const { g, xs, ops } = lienzoFalso();
    pintarAsa(g, r, e, idioma);
    assert.ok(Math.min(...xs) >= 1.9, `${JSON.stringify(r)} ${e}: left edge ${Math.min(...xs)}`);
    assert.ok(Math.max(...xs) <= r.x + r.w + 28.01, `${JSON.stringify(r)} ${e}: right edge ${Math.max(...xs)}`);
    const t = ops.find((o) => o.op === "texto")!;
    assert.ok(Number(t.args[2]) >= r.y && Number(t.args[2]) <= r.y + r.h, "the text sits inside the strip's height");
  }
});

test("a narrow handle cuts the sentence with «…» instead of running into the pill", () => {
  const { g, ops } = lienzoFalso();
  const texto = pintarAsa(g, { x: 0, y: 0, w: 300, h: 84 }, "agarrado", "es");
  assert.ok(texto.endsWith("…") && texto.length < es.asaSuelta.length);
  assert.deepEqual(textos(ops), [texto]);
});

test("the design size (the entry bubble's top bar) keeps its old numbers", () => {
  const { g, ops } = lienzoFalso();
  pintarAsa(g, BARRA, "reposo", "es");
  const t = ops.find((o) => o.op === "texto")!;
  assert.equal(t.args[1], BARRA.x + BARRA.w - 24); assert.equal(t.args[2], 46);
  const puntos = ops.filter((o) => o.op === "arc");
  assert.deepEqual(puntos.map((o) => o.args[2]), [4, 4, 4, 4, 4, 4]);
  assert.deepEqual(puntos.map((o) => o.args[1]).slice(0, 3), [32, 46, 60]);
  assert.equal(LIENZO.w / 2, BARRA.x + BARRA.w / 2, "the pill is centred where it always was");
});
