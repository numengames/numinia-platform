// Build mode on a computer: the dock sits at the bottom, stacked over the action bar's REAL height, and its drawer opens upwards.
// The real overlaps are measured in a browser (tools/hud-solapes.mjs); this keeps the rules from being dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANCHO_ESTRECHO, ANCHO_MIN_MARCOS, MARCOS_PLAZA, marcosConSitio, nombreSitio } from "../packages/client/src/densidad.ts";

const css = readFileSync(new URL("../apps/plaza/tema.css", import.meta.url), "utf8");
const PC = 'html:not([data-aparato^="movil"])';
// the body of the `@media <consulta> { ... }` block that contains `marca`
const bloque = (consulta: string, marca: string): string => {
  for (let i = css.indexOf(`@media ${consulta} {`); i >= 0; i = css.indexOf(`@media ${consulta} {`, i + 1)) {
    const ini = css.indexOf("{", i) + 1; let n = 1, j = ini;
    while (n > 0 && j < css.length) { const c = css[j++]; if (c === "{") n++; else if (c === "}") n--; }
    if (css.slice(ini, j - 1).includes(marca)) return css.slice(ini, j - 1);
  }
  assert.fail(`no @media ${consulta} block with ${marca}`);
};
const regla = (b: string, selector: string): string => { const i = b.indexOf(`${selector} {`); assert.ok(i >= 0, selector); return b.slice(i, b.indexOf("}", i)); };

test("the build dock stacks over the measured action bar and skills, and its drawer opens upwards", () => {
  const b = bloque(`(min-width: ${ANCHO_MIN_MARCOS}px)`, "--suelo-dock:");
  const medidos = marcosConSitio().map((m) => m.id);
  for (const id of ["hud.acciones", "hud.habilidades"]) {
    assert.ok(medidos.includes(id), `${id} is measured by the page`);
    assert.ok(b.includes(`var(${nombreSitio(id)}, 0px)`), `the dock is pushed by ${id}; hidden, it leaves no gap`);
  }
  const base = MARCOS_PLAZA.find((m) => m.id === "hud.acciones")!.caja!;
  assert.match(base.ancla, /^abajo/); assert.ok(b.includes(`--suelo-dock: calc(${base.dy}px +`), "same floor as the action bar");
  const panel = regla(b, `${PC} #panel-construir`);
  assert.match(panel, /top: auto !important; bottom: var\(--suelo-dock\) !important; flex-direction: column-reverse !important/);
  assert.match(regla(b, `${PC} #panel-construir .cajon`), /max-height: calc\(100vh - var\(--suelo-dock\)/);
});

test("on a narrow computer window the dock follows the action bar to the right edge and the object's card ends above it", () => {
  assert.equal(MARCOS_PLAZA.find((m) => m.id === "hud.acciones")!.cajaEstrecha!.ancla, "abajo-derecha");
  const b = bloque(`(min-width: ${ANCHO_MIN_MARCOS}px) and (max-width: ${ANCHO_ESTRECHO - 1}px)`, "#panel-construir");
  assert.match(regla(b, `${PC} #panel-construir`), /left: auto; right: 16px; transform: none; align-items: flex-end/);
  for (const s of [".cajon", ".estado"]) assert.match(regla(b, `${PC} #panel-construir ${s}`), /margin-right: 336px/, `${s} stays clear of the card (320 px and its margin)`);
  assert.match(regla(b, `${PC} #ficha-objeto`), /max-height: calc\(100vh - var\(--suelo-dock\)/);
});
