// A5: the owner fixes the world's spots. Pure parts: the HUD frames composed from the three layers (player > world > engine, a frame the world hides
// may be shown again by the player), the layer the owner sends (what they see), the 1000-byte limit refused with a message that says what to trim, and
// the notice when a layer arrives. The buttons themselves are checked in the browser by tools/e2e-piernas/fijar-mundo.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARCOS_PLAZA } from "../packages/client/src/densidad.ts";
import { leerDisposicion, marcosMovibles, cssDisposicion, componerDisposicion, ponerVisibilidad, disposicionVacia, VENTANAS } from "../packages/client/src/disposicion.ts";
import { ID_SITIO, interfazVacia, leerInterfaz } from "../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../packages/feature/src/sitios.ts";
import { MAX_BYTES, partir, unir } from "../features/interfaz-mundo/feature.ts";
import { MAX_BYTES_CAPA, capaParaFijar, prepararFijado, queHaCambiado, textoExceso } from "../apps/plaza/fijar-mundo.ts";
import { capaMundo, conectarCapaMundo, fijarMundo, puedeFijarMundo } from "../apps/plaza/capa-mundo.ts";

const IDS = marcosMovibles(MARCOS_PLAZA).map((m) => m.id);
const IDV = VENTANAS.map((v) => v.id);
const mundo = (p: Partial<InterfazMundo> = {}): InterfazMundo => ({ ...interfazVacia(), ...p });
const tx = (_en: string, es: string): string => es;
const base = { idsMarcos: IDS, idsVentanas: IDV };

test("the page's limit is the world piece's limit, and every frame and window id is a valid id of the layer", () => {
  assert.equal(MAX_BYTES_CAPA, MAX_BYTES);
  for (const id of [...IDS, ...IDV]) assert.match(id, ID_SITIO, id);
});

test("a frame's offset: the player's wins over the world's, the world's over the engine's; a zero stored against a world offset means «at the engine's spot»", () => {
  const m = mundo({ marcos: { "hud.chat": [100, 0], "hud.reloj": [0, 50] } });
  assert.deepEqual(componerDisposicion({ mov: {}, oculto: [] }, m, IDS).mov, { "hud.chat": [100, 0], "hud.reloj": [0, 50] });
  assert.deepEqual(componerDisposicion({ mov: { "hud.chat": [30, -20] }, oculto: [] }, m, IDS).mov, { "hud.chat": [30, -20], "hud.reloj": [0, 50] });
  assert.deepEqual(componerDisposicion({ mov: { "hud.chat": [0, 0] }, oculto: [] }, m, IDS).mov, { "hud.reloj": [0, 50] }, "the player put it back at the engine's spot");
  assert.deepEqual(componerDisposicion({ mov: {}, oculto: [] }, mundo({ marcos: { "hud.nada": [5, 5] } }), IDS).mov, {}, "an id this page does not know is not drawn");
  assert.deepEqual(componerDisposicion({ mov: {}, oculto: [] }, mundo(), IDS), { mov: {}, oculto: [] }, "a world that fixes nothing: exactly as before");
});

test("a frame the world hides can be shown again by the player; a frame the player hides stays hidden whatever the world says", () => {
  const m = mundo({ ocultos: ["hud.reloj", "hud.ayuda"] });
  assert.deepEqual(componerDisposicion({ mov: {}, oculto: [] }, m, IDS).oculto, ["hud.reloj", "hud.ayuda"]);
  const d1 = ponerVisibilidad({ mov: {}, oculto: [] }, "hud.reloj", true, true);
  assert.deepEqual(d1, { mov: {}, oculto: [], mostrado: ["hud.reloj"] });
  assert.deepEqual(componerDisposicion(d1, m, IDS).oculto, ["hud.ayuda"]);
  assert.deepEqual(ponerVisibilidad(d1, "hud.reloj", false, true), { mov: {}, oculto: [] }, "hiding it again just takes the «show» back (no `mostrado` key left)");
  const d2 = ponerVisibilidad({ mov: {}, oculto: [] }, "hud.chat", false, false);
  assert.deepEqual(d2, { mov: {}, oculto: ["hud.chat"] });
  assert.deepEqual(componerDisposicion(d2, m, IDS).oculto, ["hud.chat", "hud.reloj", "hud.ayuda"].filter((x) => IDS.includes(x)).sort((a, b) => IDS.indexOf(a) - IDS.indexOf(b)));
  assert.deepEqual(ponerVisibilidad(d2, "hud.chat", true, false), { mov: {}, oculto: [] });
});

test("the stylesheet gets the composed layout: the world's offset and hidden frame reach it, the player's «show» takes the hiding away", () => {
  const m = mundo({ marcos: { "hud.chat": [100, 0] }, ocultos: ["hud.reloj"] });
  const css = cssDisposicion(componerDisposicion({ mov: {}, oculto: [] }, m, IDS), MARCOS_PLAZA);
  assert.match(css, /html body #chat\{translate:100px 0px !important\}/);
  assert.match(css, /html:not\(\.editando-ui\) body #reloj\{display:none !important\}/);
  const css2 = cssDisposicion(componerDisposicion({ mov: { "hud.chat": [30, 10] }, oculto: [], mostrado: ["hud.reloj"] }, m, IDS), MARCOS_PLAZA);
  assert.match(css2, /#chat\{translate:30px 10px/);
  assert.ok(!css2.includes("#reloj"));
});

test("the stored layout accepts `mostrado` (known ids only, left out when empty) and keeps a zero offset only when asked", () => {
  const t = JSON.stringify({ mov: { "hud.chat": [0, 0], "hud.reloj": [10, 0] }, oculto: [], mostrado: ["hud.reloj", "hud.reloj", "x", 3] });
  assert.deepEqual(leerDisposicion(t, IDS), { mov: { "hud.reloj": [10, 0] }, oculto: [], mostrado: ["hud.reloj"] });
  assert.deepEqual(leerDisposicion(t, IDS, true).mov, { "hud.chat": [0, 0], "hud.reloj": [10, 0] });
  assert.deepEqual(leerDisposicion(JSON.stringify({ mov: {}, oculto: [], mostrado: [] }), IDS), { mov: {}, oculto: [] });
  assert.deepEqual(leerDisposicion(JSON.stringify({ mov: {}, oculto: [], mostrado: "hud.reloj" }), IDS), { mov: {}, oculto: [] });
  assert.ok(!disposicionVacia({ mov: {}, oculto: [], mostrado: ["hud.reloj"] }) && disposicionVacia({ mov: {}, oculto: [], mostrado: [] }));
});

test("the owner sends what they SEE: composed frames, hidden frames and each window's spot in effect, keeping the headset spots and what this page cannot see", () => {
  const w = mundo({ marcos: { "hud.reloj": [0, 50], "hud.futuro": [1, 1] }, ocultos: ["hud.ayuda", "hud.futuro"], paneles: { gente: { fx: 0.1, fy: 0.2 }, otra: { fx: 0.5, fy: 0.5 } }, vr: { menu: { dist: 1, alto: 1.2, giro: 0 } } });
  const compuesto = componerDisposicion({ mov: { "hud.chat": [30, -20] }, oculto: ["hud.minimapa"] }, w, IDS);
  const capa = capaParaFijar({ ...base, compuesto, mundo: w, ventanas: { frases: { fx: 0, fy: 1 }, gente: { fx: 0.1, fy: 0.2 }, libro: null } });
  assert.deepEqual(capa.marcos, { "hud.futuro": [1, 1], "hud.chat": [30, -20], "hud.reloj": [0, 50] });
  assert.deepEqual([...capa.ocultos].sort(), ["hud.ayuda", "hud.futuro", "hud.minimapa"]);
  assert.deepEqual(capa.paneles, { otra: { fx: 0.5, fy: 0.5 }, frases: { fx: 0, fy: 1 }, gente: { fx: 0.1, fy: 0.2 } });
  assert.deepEqual(capa.vr, w.vr);
  assert.ok(leerInterfaz(capa).ok, "the contract reads what is sent");
  const r = prepararFijado({ ...base, compuesto, mundo: w, ventanas: { frases: { fx: 0, fy: 1 } } });
  assert.ok(r.ok && r.medida.cabe);
});

test("nothing to fix: the owner sees only the engine's spots", () => {
  const r = prepararFijado({ ...base, compuesto: { mov: {}, oculto: [] }, mundo: mundo(), ventanas: { frases: null, gente: null } });
  assert.deepEqual(r, { ok: false, motivo: "nada" });
});

test("a layer over 1000 bytes is refused, never cut, and the message says how much and what to trim; one that just fits is sent", () => {
  const ventanas: Record<string, { fx: number; fy: number }> = {};
  for (const id of IDV) ventanas[id] = { fx: 0.123, fy: 0.456 };
  const mov: Record<string, [number, number]> = {};
  for (const id of IDS) mov[id] = [-1230, 450];
  const grande = prepararFijado({ ...base, compuesto: { mov, oculto: [...IDS.slice(0, 6)] }, mundo: mundo({ vr: Object.fromEntries(["menu", "dialogo", "ficha", "condiciones", "mapa", "avisos"].map((id) => [id, { dist: 1.234, alto: 1.2345, giro: -0.12345 }])) }), ventanas });
  assert.equal(grande.ok, false);
  if (grande.ok) return;
  assert.equal(grande.motivo, "grande");
  const m = grande.medida!;
  assert.ok(m.bytes > 1000 && m.exceso === m.bytes - 1000 && !m.cabe);
  const t = textoExceso(m, tx);
  assert.ok(t.includes(String(m.bytes)) && t.includes("1000") && t.includes(String(m.exceso)), t);
  assert.match(t, /marcos movidos/); assert.match(t, /sitios de ventanas/); assert.match(t, /Devuelve algunos marcos o ventanas/);
  assert.match(textoExceso(m, (en) => en), /Put some frames or windows back/);
  // the limit is the wire's: what fits is cut by the world piece, what does not never reaches it
  const poco = prepararFijado({ ...base, compuesto: { mov: { "hud.chat": [30, -20] }, oculto: [] }, mundo: mundo(), ventanas: { gente: { fx: 0.25, fy: 0.5 } } });
  assert.ok(poco.ok);
  if (poco.ok) { assert.ok(poco.medida.bytes <= 1000); assert.ok(partir(JSON.stringify(poco.capa)) !== null); assert.equal(unir(partir(JSON.stringify(poco.capa))!), JSON.stringify(poco.capa)); }
});

test("how many bytes a full layer takes: every frame and window fixed", () => {
  const ventanas: Record<string, { fx: number; fy: number }> = {};
  for (const id of IDV) ventanas[id] = { fx: 0.5, fy: 0.5 };
  const mov: Record<string, [number, number]> = {};
  for (const id of IDS) mov[id] = [-120, 40];
  const r = prepararFijado({ ...base, compuesto: { mov, oculto: [] }, mundo: mundo(), ventanas });
  assert.ok(r.ok, "every frame offset and every window at plain spots fits the 1000 bytes (frames: " + IDS.length + ")");
});

test("the notice for a layer that arrives: nothing, the world fixes spots now, they changed, they were removed", () => {
  const a = mundo({ paneles: { gente: { fx: 0, fy: 0 } } }), b = mundo({ paneles: { gente: { fx: 1, fy: 1 } } });
  assert.equal(queHaCambiado(mundo(), mundo()), "igual");
  assert.equal(queHaCambiado(a, JSON.parse(JSON.stringify(a))), "igual");
  assert.equal(queHaCambiado(mundo(), a), "nueva");
  assert.equal(queHaCambiado(a, b), "cambiada");
  assert.equal(queHaCambiado(b, mundo()), "quitada");
});

test("through the page's door: only who may fix sees the buttons, «Fix» sends the composed layer and «Remove» an empty one", () => {
  const enviados: InterfazMundo[] = []; let puede = false; const oyentes: Array<() => void> = []; let actual: unknown = {};
  conectarCapaMundo({ actual: () => actual, puede: () => puede, guardar: (c) => { enviados.push(c); return { ok: true }; }, alCambiar: (fn) => { oyentes.push(fn); return () => {}; } });
  assert.equal(puedeFijarMundo(), false);
  puede = true; assert.equal(puedeFijarMundo(), true);
  const r = prepararFijado({ ...base, compuesto: { mov: { "hud.chat": [30, -20] }, oculto: ["hud.reloj"] }, mundo: capaMundo(), ventanas: { frases: { fx: 0.9, fy: 0.1 } } });
  assert.ok(r.ok); if (!r.ok) return;
  assert.deepEqual(fijarMundo(r.capa), { ok: true });
  assert.deepEqual(enviados[0], { marcos: { "hud.chat": [30, -20] }, ocultos: ["hud.reloj"], paneles: { frases: { fx: 0.9, fy: 0.1 } }, vr: {} });
  actual = enviados[0]; for (const fn of oyentes) fn(); // the server's echo
  assert.deepEqual(capaMundo().marcos, { "hud.chat": [30, -20] });
  fijarMundo(interfazVacia());
  assert.deepEqual(enviados[1], interfazVacia());
});

test("the page wires it: the two buttons, shown only if puedeFijarMundo(), with the owner's words", () => {
  const f = readFileSync(new URL("../apps/plaza/edicion.ts", import.meta.url), "utf8");
  assert.ok(f.includes('"Fix for this world", "Fijar para este mundo"') && f.includes('"Remove the world\'s", "Quitar el del mundo"'));
  assert.ok(f.includes("if (!puedeFijarMundo()) return null;") && f.includes("textoExceso(") && f.includes("ponerVisibilidad(") && f.includes("componerDisposicion("));
});
