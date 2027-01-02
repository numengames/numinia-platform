// THE PALETTE (apps/plaza/tema.css, :root): ink on paper, in one place. Every pair the page uses reads well (WCAG), and no stylesheet of the page
// paints a colour of its own, so a world's theme — or a future palette — changes everything at once and the windows never drift apart again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const plaza = new URL("../apps/plaza/", import.meta.url);
const leer = (f: string): string => readFileSync(new URL(f, plaza), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")); // comments out, lines kept
const tema = leer("tema.css"), raiz = tema.slice(tema.indexOf(":root {"), tema.indexOf("}", tema.indexOf(":root {")));
const ficha = (n: string): string => { const m = new RegExp(`--n-${n}:\\s*(#[0-9A-Fa-f]{6})`).exec(raiz); assert.ok(m, `--n-${n} is a plain colour of :root`); return m[1]; };

const lin = (c: number): number => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const luz = (h: string): number => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a: string, b: string): number => { const [x, y] = [luz(a), luz(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test("text reads on every surface: the main one at AAA, the rest at AA", () => {
  for (const s of ["fondo", "sup", "elev"]) {
    assert.ok(contraste(ficha("texto"), ficha(s)) >= 7, `texto on ${s}`);
    for (const t of ["texto2", "texto3", "grana", "hecho", "poco", "raro", "epico", "legendario"]) assert.ok(contraste(ficha(t), ficha(s)) >= 4.5, `${t} on ${s}: ${contraste(ficha(t), ficha(s)).toFixed(2)}`);
  }
  for (const a of ["accion", "accion-h", "grana", "grana-h"]) assert.ok(contraste(ficha("accion-tinta"), ficha(a)) >= 4.5, `ink of an action on ${a}`);
});

test("the edge of a control is seen without its text (3:1), on paper and on white", () => {
  for (const s of ["fondo", "sup"]) for (const b of ["borde", "contorno"]) assert.ok(contraste(ficha(b), ficha(s)) >= 3, `${b} on ${s}: ${contraste(ficha(b), ficha(s)).toFixed(2)}`);
});

/** A colour written by hand, and where it may be: the palette itself and the high contrast mode, which replaces it on purpose. */
const COLOR = /#[0-9a-fA-F]{3,8}\b(?![^{}]*\{)|rgba?\(\s*\d/g;
/** What is left to move to the palette, by file. It only goes down: a file that is not here has none. */
const PENDIENTE: Readonly<Record<string, number>> = {};

test("no stylesheet of the page paints its own colour", () => {
  const malos: string[] = [];
  for (const f of readdirSync(plaza).filter((x) => x.endsWith(".css"))) {
    let t = leer(f); if (f === "tema.css") t = t.replace(raiz, "");
    const reglas = [...t.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(([, sel]) => !/alto-contraste|forced-colors|prefers-contrast/.test(sel));
    const suyos = reglas.flatMap(([, sel, cuerpo]) => [...cuerpo.matchAll(COLOR)].map((m) => `${f}: ${sel.trim().slice(-60)} { … ${m[0]}`));
    if (suyos.length > (PENDIENTE[f] ?? 0)) malos.push(...suyos.slice(0, 6));
    else assert.equal(suyos.length, PENDIENTE[f] ?? 0, `${f} went down to ${suyos.length}: lower its number in PENDIENTE`);
  }
  assert.deepEqual(malos, [], "use a token of tema.css (--n-…), or color-mix() of one");
});

test("no glass and no glow: a window is an opaque sheet, and nothing blurs the world each frame", () => {
  for (const f of readdirSync(plaza).filter((x) => x.endsWith(".css"))) assert.doesNotMatch(leer(f), /backdrop-filter:\s*(?!none)[a-z]/, f);
});
