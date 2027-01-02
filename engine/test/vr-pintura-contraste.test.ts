// Measure opaque canvas colours before antialiasing. This is not a headset measurement.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PANEL, boton, coloresAsa, fondoGafas } from "../packages/render/src/vr-pintura.ts";
import { ACCION_CSS, ACCION_TINTA_CSS, LETRA_CSS, PAPEL_GAFAS_CSS } from "../packages/render/src/paleta.ts";

function luminance(hex: string): number {
  assert.match(hex, /^#[0-9a-f]{6}$/i, "an opaque sRGB colour");
  const linear = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}
function contrast(ink: string, ground: string): number {
  const a = luminance(ink), b = luminance(ground);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("all headset text pairs meet WCAG AA, including secondary lines, warnings, completed steps and handles", (t) => {
  const check = (ink: string, ground: string) => {
    const ratio = contrast(ink, ground);
    t.diagnostic(`${ink} on ${ground}: ${ratio.toFixed(2)}:1`);
    assert.ok(ratio >= 4.5, `${ink} on ${ground}: ${ratio}`);
  };
  for (const ground of [PANEL.fondo, PANEL.fila]) {
    for (const ink of [PANEL.texto, PANEL.suave, PANEL.hecho, PANEL.peligro]) check(ink, ground);
  }
  check(PANEL.inversa, PANEL.accion);
  check(PANEL.inversa, PANEL.peligro);
  for (const state of ["reposo", "encima", "agarrado"] as const) {
    const c = coloresAsa(state);
    check(c.texto, c.relleno ?? PANEL.fondo);
  }
  assert.ok(contrast(PANEL.linea, PANEL.fondo) < 4.5, "a divider is not a readable text colour");
});

test("the ray outlines a control without replacing the painted background or changing text contrast", () => {
  const fills: string[] = [], strokes: [string, number][] = [], labels: string[] = [];
  const canvas = {
    fillStyle: "", strokeStyle: "", lineWidth: 0,
    beginPath() {}, closePath() {}, lineTo() {}, moveTo() {}, arcTo() {}, clearRect() {},
    fill() { fills.push(this.fillStyle); }, stroke() { strokes.push([this.strokeStyle, this.lineWidth]); },
    measureText() { return { width: 96 }; }, fillText() { labels.push(this.fillStyle); },
  };
  const g = canvas as unknown as CanvasRenderingContext2D;
  fondoGafas(g, 640, 480);
  assert.deepEqual(fills, [PAPEL_GAFAS_CSS]);
  for (const estilo of ["accion", "normal", "desactivado"] as const) {
    for (const encima of [false, true]) {
      fills.length = strokes.length = labels.length = 0;
      boton(g, { x: 8, y: 8, w: 240, h: 84 }, "Test", { estilo, encima });
      assert.deepEqual(fills, [estilo === "accion" ? ACCION_CSS : estilo === "normal" ? PANEL.fila : PANEL.fondo]);
      assert.deepEqual(labels, [estilo === "accion" ? ACCION_TINTA_CSS : estilo === "normal" ? LETRA_CSS : PANEL.suave]);
      assert.ok(contrast(labels[0], fills[0]) >= 4.5);
      if (encima && estilo !== "desactivado") assert.deepEqual(strokes[0], [LETRA_CSS, 6]);
      else assert.equal(strokes[0][1], 2);
    }
  }
});
