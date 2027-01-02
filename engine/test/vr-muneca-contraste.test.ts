// Measured contrast of the wrist watch's «Menú» text (and the time under it) in every state, read from what
// dibujarReloj really paints (a recording canvas, no browser, no headset). WCAG 2.x relative luminance, text AA = 4.5:1.
// The backdrop (water, ground) cannot change these ratios: the button fill is opaque. Not a headset check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dibujarReloj, RELLENO_MENU, type EstadoReloj } from "../packages/render/src/muneca.ts";
import { PANEL } from "../packages/render/src/vr-pintura.ts";
import { dibujarAviso } from "../packages/render/src/muneca-aviso-vr.ts";
import { ARENA_CSS, TURQUESA_CSS, TURQUESA_HONDA_CSS } from "../packages/render/src/paleta.ts";

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
const ratio = (a: string, b: string) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

type Texto = { texto: string; color: string; fondo: string };
/** Paint the watch and return each text with the colour it was filled with and the last fill under it. */
function pinta(e: Partial<EstadoReloj>, encima: "menu" | "micro" | null) {
  const textos: Texto[] = [], fills: string[] = [], strokes: [string, number][] = [];
  const est: Record<string, unknown> = {}; let ultimoRelleno = "";
  const g = new Proxy(est, {
    get: (t, k) => {
      if (k === "fill") return () => { ultimoRelleno = String(t.fillStyle); fills.push(ultimoRelleno); };
      if (k === "stroke") return () => strokes.push([String(t.strokeStyle), Number(t.lineWidth)]);
      if (k === "fillText") return (s: string) => { textos.push({ texto: s, color: String(t.fillStyle), fondo: ultimoRelleno }); };
      if (k === "measureText") return () => ({ width: 10 });
      return typeof t[k as string] === "undefined" ? () => undefined : t[k as string];
    },
    set: (t, k, v) => { t[k as string] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  dibujarReloj(g, { micro: null, camara: false, avisos: 0, ciudad: false, menuAbierto: false, ...e }, encima);
  return { textos, fills, strokes, g };
}

const ESTADOS: [string, Partial<EstadoReloj>, "menu" | null][] = [
  ["reposo", {}, null],
  ["encima", {}, "menu"],
  ["menú abierto", { menuAbierto: true }, null],
  ["encima y abierto", { menuAbierto: true }, "menu"],
  ["reposo con hora", { hora: "21:40" }, null],
  ["encima con hora UTC", { hora: "21:40 UTC" }, "menu"],
  ["abierto con hora", { hora: "21:40", menuAbierto: true }, null],
];

test("«Menú» and the time reach 4.5:1 over the fill that was really painted, in every state", () => {
  for (const [nombre, e, encima] of ESTADOS) {
    const { textos } = pinta(e, encima);
    const delBoton = textos.filter((t) => t.texto === "Menú" || t.texto === e.hora);
    assert.equal(delBoton.length, e.hora ? 2 : 1, nombre);
    for (const t of delBoton) {
      assert.equal(t.color, PANEL.inversa, `${nombre}: text colour`);
      assert.ok(ratio(t.color, t.fondo) >= 4.5, `${nombre} «${t.texto}»: ${ratio(t.color, t.fondo).toFixed(2)}:1 over ${t.fondo}`);
    }
  }
});

test("the watch uses the panel's paper and distinguishes hover/open from rest", () => {
  assert.deepEqual(RELLENO_MENU, { reposo: PANEL.accion, activo: PANEL.borde });
  assert.ok(ratio(RELLENO_MENU.reposo, RELLENO_MENU.activo) >= 1.2, "rest and hover/open fills are visibly different");
  assert.deepEqual(pinta({}, null).fills.slice(0, 2), [PANEL.fondo, RELLENO_MENU.reposo]);
  assert.equal(pinta({}, "menu").fills[1], RELLENO_MENU.activo);
  assert.equal(pinta({ menuAbierto: true }, null).fills[1], RELLENO_MENU.activo);
});

test("the old fills failed (control: the measurement can fail)", () => {
  assert.ok(ratio(ARENA_CSS, TURQUESA_HONDA_CSS) < 4.5);
  assert.ok(ratio(ARENA_CSS, TURQUESA_CSS) < 4.5);
  assert.ok(ratio(PANEL.peligro, PANEL.borde) < 3, "a red microphone on the old hover fill was hard to see");
});

test("the wrist hint and arrow use ink on opaque headset paper", () => {
  const { textos, fills, g } = pinta({}, null);
  dibujarAviso(g, "Turn your wrist");
  assert.deepEqual(textos.at(-1), { texto: "Turn your wrist", color: PANEL.texto, fondo: PANEL.fondo });
  assert.equal(fills.at(-1), PANEL.accion);
  assert.ok(ratio(PANEL.accion, PANEL.fondo) >= 4.5);
});

test("the focus ring and count stay legible; only open voice controls get a red fill", () => {
  for (const hover of [null, "menu", "micro"] as const) {
    const { textos, fills, strokes } = pinta({ avisos: 3, ciudad: true, micro: true, ia: true, graboso: true }, hover);
    const count = textos.find((t) => t.texto === "3");
    assert.ok(count && ratio(count.color, count.fondo) >= 4.5);
    assert.equal(fills[2], PANEL.peligro);
    assert.equal(fills.filter(c => c === PANEL.peligro).length, 2);
    assert.ok(ratio(PANEL.inversa, fills[2]!) >= 4.5);
    assert.equal(strokes.some(([ink, width]) => width >= 5 && ratio(ink, PANEL.fondo) >= 3), !!hover);
  }
  for (const micro of [null, false]) assert.ok(!pinta({ micro }, "micro").fills.includes(PANEL.peligro));
});
