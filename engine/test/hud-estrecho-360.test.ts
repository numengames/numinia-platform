// MIS-203: narrow phones (up to 400 px wide). The events card leaves the bottom corner and every touch target is 44 px.
// The real overlap and size are measured in a browser by tools/hud-solapes-360.mjs; this keeps the rules from being dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { variablesDeZona, zonaDeAvisos } from "../apps/plaza/zona-avisos.ts";

const leer = (f: string): string => readFileSync(new URL(`../apps/plaza/${f}`, import.meta.url), "utf8");
// the body of the first `@media (max-width: 400px) { ... }` block of `css` that contains `marca`
const bloque = (css: string, marca: string): string => {
  for (const m of css.matchAll(/@media \(max-width: 400px\) \{/g)) {
    let n = 1, i = m.index! + m[0].length;
    const ini = i;
    while (n > 0 && i < css.length) { const c = css[i++]; if (c === "{") n++; else if (c === "}") n--; }
    const cuerpo = css.slice(ini, i - 1);
    if (cuerpo.includes(marca)) return cuerpo;
  }
  assert.fail(`no @media (max-width: 400px) block with ${marca}`);
};

test("the events card sits under the top-right buttons on a narrow phone, hidden stays hidden, and Mirar is 44 px", () => {
  const css = leer("sucesos.ts"), movil = leer("movil.css"), b = bloque(css, "#sucesos-panel");
  assert.match(b, /#sucesos-panel:not\(\[hidden\]\) \{[^}]*display: grid;/);
  assert.match(css, /#sucesos-panel \{[^}]*top: var\(--avisos-y,/);
  assert.match(css, /#sucesos-panel\[hidden\] \{ display: none;/);
  assert.doesNotMatch(b, /#sucesos-panel[^{}]*\{[^}]*(?:^|[; ])(?:top|bottom):/);
  const top = Number(movil.match(/body #avisos-pila \{ top: calc\(var\(--st\) \+ (\d+)px\)/)![1]);
  const map = movil.match(/body #minimapa \{ top: calc\(var\(--st\) \+ (\d+)px\)[^}]*height: (\d+)px;/)!;
  const anchor = { left: 12, top, width: 300, height: 0 };
  const y = variablesDeZona(zonaDeAvisos(anchor, { w: 360, h: 800 }, "mismo"))["--avisos-y"];
  assert.equal(y, `${top}px`);
  assert.ok(top >= Number(map[1]) + Number(map[2]) + 6, "the shared notices slot clears the minimap");
  assert.match(movil, /#vuelo-toque \{[^}]*bottom: calc\(var\(--pulgar\) \+ 160px\)/);
  assert.match(b, /#sucesos-panel button \{[^}]*min-height: 44px;/);
  assert.doesNotMatch(b, /#sucesos-panel \{[^}]*display: grid/, "a bare display:grid would show the card while [hidden]");
});

test("the build dock and the object card give every control a 44 px box up to 400 px", () => {
  const b = bloque(leer("tema.css"), "#dock-construir");
  assert.match(b, /#dock-construir button\.ic \{ min-width: 44px; \}/);
  assert.match(b, /#ficha-objeto \.cab \.cerrar \{ width: 44px; height: 44px; \}/);
  assert.match(b, /#ficha-objeto \.sub \.chip \{[^}]*min-width: 44px; min-height: 44px;/);
  assert.match(b, /#ficha-objeto \.kv input \{ height: 44px; \}/);
});

test("north up on the folded minimap is a 44 px button outside the disc, and the N stays on the rim", () => {
  const css = leer("mapa.css");
  assert.match(css, /body #minimapa #minimapa-norte \{[^}]*position: absolute; right: calc\(100% \+ var\(--mn-gap\)\)/, "outside the disc: never over «Where am I»");
  assert.match(css, /html body #minimapa #minimapa-norte, html body #minimapa #minimapa-filtro \{[^}]*width: 44px; height: 44px; min-width: 44px !important; min-height: 44px !important;/, "a 44 px touch target");
  for (const [, rule] of css.matchAll(/html\[data-aparato[^{}]*#minimapa-norte \{([^}]*)\}/g)) assert.doesNotMatch(rule!, /(width|height):/, "no phone rule resizes it");
  assert.match(css, /#minimapa-norte::before \{[^}]*width: 20px; height: 20px;[^}]*pointer-events: none;/, "the rim N does not take touches from the disc");
  assert.match(leer("movil.css"), /body #minimapa \{[^}]*overflow: visible;/, "the button is not clipped by the disc");
});
