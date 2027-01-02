// A6 · Default quest layout: H3 (distance on the current step), H4 (note and banner in the notices' zone),
// H6 (compact portrait offers; side-by-side steps and answers in landscape).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { zonaDeAvisos, variablesDeZona, Y_MIN_AVISOS, ZONA_POR_DEFECTO } from "../apps/plaza/zona-avisos.ts";
import { lineaDePaso, lineaDeGrupo } from "../apps/plaza/ahora.ts";
import { codigo } from "./util/fuente.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const corta = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// boxes measured in a real browser (misiones-sitio leg): the notices' stack is empty (height 0) at rest
const PC = [
  { n: "1600×900", v: { w: 1600, h: 900 }, pila: { left: 580, top: 16, width: 440, height: 0 }, nota: { w: 311, h: 31 }, banner: { w: 287, h: 133 }, ahora: { x: 16, y: 16, w: 480, h: 38 }, personaje: { x: 16, y: 64, w: 290, h: 132 } },
  { n: "1280×720", v: { w: 1280, h: 720 }, pila: { left: 420, top: 16, width: 440, height: 0 }, nota: { w: 311, h: 31 }, banner: { w: 287, h: 133 }, ahora: { x: 16, y: 16, w: 480, h: 38 }, personaje: { x: 16, y: 64, w: 290, h: 132 } },
];

test("zona de avisos: centred on the stack, under its last row, never above the top row", () => {
  const z = zonaDeAvisos(PC[0].pila, PC[0].v);
  assert.equal(z.x, 800);
  assert.equal(z.y, Y_MIN_AVISOS, "an empty stack: the zone starts at the top row's lower edge");
  assert.equal(z.ancho, 440);
  const uno = zonaDeAvisos({ ...PC[0].pila, height: 38 }, PC[0].v), tres = zonaDeAvisos({ ...PC[0].pila, height: 114 }, PC[0].v);
  assert.equal(uno.y, 64, "one notice (16 + 38 + 8 = 62) still lands under the top row");
  assert.equal(tres.y, 138, "three notices: the quest notice waits under all of them");
});

test("zona de avisos: the 4 s note and banner leave the middle of the scene and touch nothing at the top (1600×900 and 1280×720)", () => {
  for (const s of PC) {
    const z = zonaDeAvisos(s.pila, s.v);
    for (const [nombre, c] of [["note", s.nota], ["banner", s.banner]] as const) {
      const caja = { x: z.x - Math.min(c.w, z.ancho) / 2, y: z.y, w: Math.min(c.w, z.ancho), h: c.h };
      assert.ok(caja.y + caja.h < 0.4 * s.v.h, `${s.n} ${nombre}: ends at ${caja.y + caja.h} (the old spot was top:34 % = ${Math.round(0.34 * s.v.h)})`);
      assert.equal(corta(caja, s.ahora), false, `${s.n} ${nombre} touches the «now» line`);
      assert.equal(corta(caja, s.personaje), false, `${s.n} ${nombre} touches the character card`);
      assert.ok(caja.x >= 0 && caja.x + caja.w <= s.v.w, `${s.n} ${nombre} leaves the window`);
    }
  }
});

test("zona de avisos: on a phone it follows the stack (under the «now» line) and stays inside the window", () => {
  const retrato = zonaDeAvisos({ left: 12, top: 66, width: 300, height: 0 }, { w: 390, h: 844 });
  assert.deepEqual(retrato, { x: 162, y: 66, ancho: 300 });
  const horizontal = zonaDeAvisos({ left: 12, top: 66, width: 300, height: 0 }, { w: 844, h: 390 });
  assert.equal(horizontal.y, 66);
  const pegada = zonaDeAvisos({ left: -80, top: 10, width: 300, height: 0 }, { w: 390, h: 844 });
  assert.ok(pegada.x - pegada.ancho / 2 >= 8, "never past the left edge");
  const diminuta = zonaDeAvisos({ left: 0, top: 0, width: 900, height: 0 }, { w: 320, h: 568 });
  assert.ok(diminuta.ancho <= 320 - 16, "never wider than the window");
});

test("zona de avisos: no box yet (not mounted, hidden) → top centre by default; the CSS variables carry the three numbers", () => {
  for (const sin of [null, { left: 0, top: 0, width: 0, height: 0 }]) {
    const z = zonaDeAvisos(sin, { w: 1280, h: 720 });
    assert.deepEqual(z, { x: 640, y: ZONA_POR_DEFECTO.y, ancho: 440 });
  }
  assert.deepEqual(variablesDeZona({ x: 800, y: 64, ancho: 440 }), { "--avisos-x": "800px", "--avisos-y": "64px", "--avisos-ancho": "440px" });
});

test("línea «ahora» (H3): the distance comes right after the star, so «…» at 480 px cannot eat it", () => {
  const t = lineaDePaso({ titulo: "Primeros pasos en la plaza", n: 1, de: 3, texto: "Visita el pilar dorado del este", donde: "a 17 m al este" });
  assert.equal(t, "★ a 17 m al este · Primeros pasos en la plaza (1/3): Visita el pilar dorado del este");
  assert.ok(t.indexOf("a 17 m al este") <= 3, "distance first");
  // the old text put it last: 83 characters in, past what a 480 px line shows (about 62 characters)
  const antes = "★ Primeros pasos en la plaza (1/3): Visita el pilar dorado del este · a 17 m al este";
  assert.ok(antes.indexOf("a 17 m al este") > 62 && t.slice(0, 40).includes("a 17 m al este"));
  assert.equal(lineaDePaso({ titulo: "T", n: 2, de: 3, texto: "x" }), "★ T (2/3): x", "no position yet: no empty «·»");
});

test("línea «ahora» (H3): a quest with a group of steps also puts the nearest target first", () => {
  assert.equal(lineaDeGrupo({ titulo: "Tejidos", grupo: "Piezas reunidas", hechos: 1, total: 3, donde: "Bianca, a 12 m al norte" }), "★ Bianca, a 12 m al norte · Tejidos · Piezas reunidas 1/3");
  assert.equal(lineaDeGrupo({ titulo: "Tejidos", grupo: "Piezas reunidas", hechos: 3, total: 3 }), "★ Tejidos · Piezas reunidas 3/3");
});

test("misiones.ts uses the pure line and marcos.ts mounts the zone", () => {
  const m = leer("apps/plaza/misiones.ts"), k = leer("apps/plaza/marcos.ts");
  assert.match(m, /lineaDePaso\(/); assert.match(m, /lineaDeGrupo\(/);
  assert.doesNotMatch(codigo("apps/plaza/misiones.ts"), /\$\{obs\[0\]\.texto\}\$\{yo \?/, "the old tail-distance line is gone");
  assert.match(k, /montarZonaAvisos\(\)/);
});

test("CSS (H4): the note and the banner are placed with the zone's variables, not at top:34 % / 11 %", () => {
  const tema = leer("apps/plaza/tema.css"), mov = leer("apps/plaza/movil.css"), idx = leer("apps/plaza/index.html");
  assert.match(tema, /body #mision-nota \{[^}]*top: var\(--avisos-y/);
  assert.match(tema, /#mision-completada \{[^}]*top: var\(--avisos-y[^}]*left: var\(--avisos-x/);
  assert.doesNotMatch(tema, /#mision-completada \{[^}]*top: max\(58px, 11%\)/);
  assert.doesNotMatch(idx, /#mision-nota \{[^}]*top: 34%/);
  assert.doesNotMatch(mov, /#mision-nota \{ top: calc\(var\(--st\) \+ 84px\)/, "the phone has no spot of its own any more");
});

test("CSS (H6): portrait offers fit their contents in the safe area; landscape keeps answers beside steps", () => {
  const mov = leer("apps/plaza/movil.css");
  const offer = /html\[data-aparato="movil-vertical"\] body #dialogo\[data-ficha="mision"\] \{([^}]*)\}/.exec(leer("apps/plaza/dialogo-lateral.css"))?.[1] ?? "";
  assert.match(offer, /margin: auto 8px; height: fit-content;/);
  assert.match(offer, /max-height: calc\(100dvh - var\(--st\) - var\(--sb\) - 16px\);/);
  const sheet = /html\[data-aparato\^="movil"\] body #dialogo \{([^}]*)\}/.exec(mov)?.[1] ?? "";
  assert.match(sheet, /inset: var\(--st\) var\(--sr\) var\(--sb\) var\(--sl\);/);
  assert.match(sheet, /width: auto; transform: none; max-height: none;/);
  assert.doesNotMatch(mov, /#dialogo\[data-ficha="mision"\][^{]*\{[^}]*max-height:/);
  assert.match(mov, /html\[data-aparato="movil-horizontal"\] body #dialogo\[data-ficha="mision"\]:not\(\[hidden\]\) \{ display: grid; grid-template-columns: minmax\(0, 3fr\) minmax\(0, 2fr\);/);
  assert.match(mov, /#dialogo\[data-ficha="mision"\] \.dlg-cab \{ grid-column: 1 \/ -1;/);
  assert.match(mov, /#dialogo\[data-ficha="mision"\] \.dlg-cuerpo \{ grid-row: 2 \/ span 3;/);
  assert.match(mov, /#dialogo button \{ min-height: 44px; min-width: 44px;/);
});
