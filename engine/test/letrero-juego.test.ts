// The signs the games draw in the world use only ink-on-paper colours (paleta.ts); red and green carry their sign («✕», «✓»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pintarMarcador } from "../packages/render/src/piezas/dardos/dardos-marcador.ts";
import { pintarPanel } from "../packages/render/src/piezas/dardos/dardos-duelo.ts";
import { hoja, boton, casilla, pildora, medidorRotulado, tonoDe } from "../packages/render/src/piezas/letrero-juego.ts";
import * as P from "../packages/render/src/paleta.ts";

/** A 2D context that records every colour and every text it is given. */
function espia() {
  const colores = new Set<string>(), textos: string[] = [];
  const base: Record<string, unknown> = { font: "", textAlign: "", textBaseline: "", lineWidth: 0, measureText: () => ({ width: 10 }) };
  const ctx = new Proxy(base, {
    get: (t, k: string) => (k in t ? t[k] : k === "fillText" ? (s: string) => { textos.push(s); } : () => undefined),
    set: (t, k: string, v) => { if (k === "fillStyle" || k === "strokeStyle") colores.add(String(v).toUpperCase()); t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, colores, textos };
}
const PERMITIDOS = new Set([P.PAPEL_CSS, P.PAPEL_GAFAS_CSS, P.PAPEL_SUAVE_CSS, P.LETRA_CSS, P.LETRA2_CSS, P.RAYA_CSS, P.CONTORNO_CSS, P.ACCION_CSS, P.ACCION_TINTA_CSS, P.PELIGRO_CSS, P.HECHO_CSS].map((c) => c.toUpperCase()));

test("sign pieces: sheet, block, button, pill and gauge paint only palette colours", () => {
  const e = espia();
  hoja(e.ctx, 0, 0, 100, 50, 8, 4); hoja(e.ctx, 0, 0, 100, 50, 8, 4, "gafas");
  casilla(e.ctx, { x: 0, y: 0, w: 10, h: 10 }, 4, true); casilla(e.ctx, { x: 0, y: 0, w: 10, h: 10 }, 4, false);
  boton(e.ctx, { x: 0, y: 0, w: 80, h: 30 }, "Ok", 20, 8); boton(e.ctx, { x: 0, y: 0, w: 80, h: 30 }, "Ok", 20, 8, true);
  pildora(e.ctx, 50, 0, 80, 20, "tag", 12); medidorRotulado(e.ctx, { x: 0, y: 0, w: 80, h: 20 }, 0.5, "Pez", 12);
  for (const c of e.colores) assert.ok(PERMITIDOS.has(c), `${c} is not in the palette`);
});

test("sign footer: a miss is red with «✕», a win is green with «✓» only when done, the rest is ink", () => {
  assert.deepEqual(tonoDe("mal", false), { color: P.PELIGRO_CSS, signo: "✕ " });
  assert.deepEqual(tonoDe("bien", true), { color: P.HECHO_CSS, signo: "✓ " });
  assert.deepEqual(tonoDe("bien", false), { color: P.LETRA_CSS, signo: "" });
  assert.deepEqual(tonoDe("neutro", true), { color: P.LETRA_CSS, signo: "" });
});

test("darts headset panel and wall board: palette colours only, the turn carries «▶»", () => {
  const e = espia();
  pintarMarcador(e.ctx, { titulo: "Tu turno", filas: [{ nombre: "Ana", puntos: 40, turno: true, fuera: false }, { nombre: "Leo", puntos: 12, turno: false, fuera: true }], pie: "Sueltas", nota: "", tono: "mal", fase: "juego", boton: "cambiar" } as never, true);
  for (const c of e.colores) assert.ok(PERMITIDOS.has(c), `${c} is not in the palette`);
  assert.ok(e.textos.some((t) => t.startsWith("▶ ")), "the turn is marked with a sign, not only with colour");
  assert.ok(e.textos.some((t) => t.startsWith("✕ ")), "a miss says so in its text");
  const p = espia();
  pintarPanel(p.ctx, { fase: "juego", ronda: "", filas: [{ nombre: "Ana", puntos: 3, turno: true, fuera: false, yo: true }, { nombre: "Leo", puntos: 1, turno: false, fuera: false, yo: false }], pie: "Gana Ana", tono: "bien", boton: null } as never, false, "gafas");
  for (const c of p.colores) assert.ok(PERMITIDOS.has(c), `${c} is not in the palette`);
});
