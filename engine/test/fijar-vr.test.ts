// C8: the owner fixes the headset spots for the world (apps/plaza/fijar-vr.ts; the row is in apps/plaza/xr-menu.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capaParaFijarVR, medirCapaVR, prepararFijadoVR, avisoFijadoVR, textoExcesoVR, MAX_BYTES_CAPA } from "../apps/plaza/fijar-vr.ts";
import { crearSitiosVR } from "../apps/plaza/sitios-vr.ts";
import { conectarCapaMundo, capaMundo, fijarMundo, puedeFijarMundo } from "../apps/plaza/capa-mundo.ts";
import { MAX_BYTES, partir } from "../features/interfaz-mundo/feature.ts";
import { interfazVacia, leerInterfaz } from "../packages/feature/src/sitios.ts";
import type { InterfazMundo, SitioVR } from "../packages/feature/src/sitios.ts";

const A: SitioVR = { dist: 1.234, alto: 1.4567, giro: 0.7891 }, B: SitioVR = { dist: 1.6, alto: 1.2, giro: -0.9 };
const tx = (en: string, _es: string): string => en;
const txEs = (_en: string, es: string): string => es;
const mundo = (): InterfazMundo => ({ marcos: { "hud.misiones": [10, -20] }, ocultos: ["hud.reloj"], paneles: { gente: { fx: 0.2, fy: 0.8 } }, vr: { menu: B, otro: B } });
const almacenFalso = () => { const d: Record<string, string> = {}; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; }, removeItem: (k: string) => { delete d[k]; } }; };
const sinSitios = (): undefined => undefined;

test("the layer to fix keeps the 2D part and the unknown ids of the world, and replaces the five panels with the spots the owner sees", () => {
  const sitios = crearSitiosVR({ mundo: () => ({ menu: B, otro: B }), almacen: almacenFalso() });
  sitios.guardar("dialogo", A);
  const capa = capaParaFijarVR({ mundo: mundo(), sitio: sitios.sitio });
  assert.deepEqual(capa.marcos, { "hud.misiones": [10, -20] });
  assert.deepEqual(capa.ocultos, ["hud.reloj"]);
  assert.deepEqual(capa.paneles, { gente: { fx: 0.2, fy: 0.8 } });
  assert.deepEqual(capa.vr.menu, B, "the world's spot of a panel the owner did not move stays (it is the spot in effect)");
  assert.deepEqual(capa.vr.otro, B, "an id this page does not know travels on as the world has it");
  assert.deepEqual(capa.vr.dialogo, { dist: 1.23, alto: 1.46, giro: 0.79 }, "the owner's own spot, to the centimetre");
  assert.equal(capa.vr.tarjeta, undefined, "a panel nobody placed says nothing: it stays at the engine's birth spot");
  assert.ok(leerInterfaz(capa).ok, "what is sent reads through the contract");
});

test("the player's spot of the owner wins over the world's; with none, the world's layer of that panel is kept", () => {
  const sitios = crearSitiosVR({ mundo: () => ({ menu: B }), almacen: almacenFalso() });
  assert.deepEqual(capaParaFijarVR({ mundo: { ...interfazVacia(), vr: { menu: B } }, sitio: sitios.sitio }).vr, { menu: B });
  sitios.guardar("menu", A);
  assert.deepEqual(capaParaFijarVR({ mundo: { ...interfazVacia(), vr: { menu: B } }, sitio: sitios.sitio }).vr.menu, { dist: 1.23, alto: 1.46, giro: 0.79 });
});

test("rounding never leaves the limits of a layer (the extremes a hand can reach still read)", () => {
  const extremos = (id: string): SitioVR | undefined => ({ menu: { dist: 0.3996, alto: 0.2996, giro: -3.1415 }, dialogo: { dist: 3, alto: 2.6, giro: 3.141 } } as Record<string, SitioVR>)[id];
  const capa = capaParaFijarVR({ mundo: interfazVacia(), sitio: extremos });
  assert.deepEqual(capa.vr.menu, { dist: 0.4, alto: 0.3, giro: -3.14 });
  assert.deepEqual(capa.vr.dialogo, { dist: 3, alto: 2.6, giro: 3.14 });
  assert.ok(leerInterfaz(capa).ok);
});

test("the cap here is the world piece's, and the measure is what its client puts on the wire (fits ⇔ the client can cut it in pieces)", () => {
  assert.equal(MAX_BYTES_CAPA, MAX_BYTES);
  const cinco = (id: string): SitioVR | undefined => (id === "ficha" ? undefined : A);
  const capa = capaParaFijarVR({ mundo: mundo(), sitio: cinco });
  const m = medirCapaVR(capa);
  assert.equal(m.bytes, new TextEncoder().encode(JSON.stringify(leerInterfaz(capa).ok ? (leerInterfaz(capa) as { value: unknown }).value : capa)).length);
  assert.equal(m.cabe, partir(JSON.stringify(capa)) !== null);
  assert.ok(m.cabe && m.bytes < 500, `five panels and a small 2D part are far from the cap (${m.bytes} B)`);
  assert.equal(medirCapaVR(interfazVacia()).bytes, 2, "an empty layer is «{}»");
});

test("a layer over the cap is refused whole and says how much and what to do: nothing is cut, nothing is sent", () => {
  const gorda = mundo();
  for (let i = 0; i < 28; i++) gorda.marcos[`hud.marco-${i}`] = [100 + i, -200 - i];
  const p = prepararFijadoVR({ mundo: gorda, sitio: (id) => (id === "tarjeta" ? undefined : A) });
  assert.equal(p.ok, false);
  if (p.ok || p.motivo !== "grande" || !p.medida) return assert.fail(`expected «grande», got ${JSON.stringify(p)}`);
  assert.ok(p.medida.bytes > MAX_BYTES_CAPA && p.medida.exceso === p.medida.bytes - MAX_BYTES_CAPA && !p.medida.cabe);
  const texto = textoExcesoVR(p.medida, tx);
  assert.match(texto, new RegExp(`${p.medida.bytes} bytes`)); assert.match(texto, new RegExp(`limit is ${MAX_BYTES_CAPA}`)); assert.match(texto, new RegExp(`${p.medida.exceso} too many`));
  assert.match(texto, /frames and windows/, "the 2D part is what weighs: it says to trim that on the computer");
  assert.match(textoExcesoVR(p.medida, txEs), /sobran/);
  const a = avisoFijadoVR(p, tx);
  assert.ok(a.nota.length <= 80 && /Not fixed/.test(a.nota), `the headset's note stays short (${a.nota.length} chars)`);
  assert.equal(a.detalle, texto, "the long reason goes whole to the notices");
  // the world's own layer is untouched: the same call with the layer trimmed goes through
  assert.equal(prepararFijadoVR({ mundo: mundo(), sitio: (id) => (id === "tarjeta" ? undefined : A) }).ok, true);
});

test("when the headset spots are what weighs, the advice is to put a panel back (double trigger)", () => {
  const texto = textoExcesoVR({ bytes: 1100, limite: 1000, cabe: false, exceso: 100, bytesVR: 700, entradasVR: 5, bytesResto: 400 }, tx);
  assert.match(texto, /double trigger/);
});

test("nothing to fix, same as the world has, and a spot that does not read are told apart", () => {
  const nada = prepararFijadoVR({ mundo: interfazVacia(), sitio: sinSitios });
  assert.deepEqual([nada.ok, !nada.ok && nada.motivo], [false, "nada"]);
  assert.match(avisoFijadoVR(nada, tx).nota, /Nothing to fix/);
  const w: InterfazMundo = { ...interfazVacia(), vr: { menu: { dist: 1.6, alto: 1.2, giro: -0.9 } } };
  const igual = prepararFijadoVR({ mundo: w, sitio: (id) => (id === "menu" ? { dist: 1.6004, alto: 1.2, giro: -0.9 } : undefined) });
  assert.deepEqual([igual.ok, !igual.ok && igual.motivo], [false, "igual"], "a hand's millimetres do not make a new layer");
  const mal = prepararFijadoVR({ mundo: interfazVacia(), sitio: () => ({ dist: Number.NaN, alto: 1, giro: 0 }) });
  assert.deepEqual([mal.ok, !mal.ok && mal.motivo], [false, "nada"], "NaN is dropped by the rounding+limits: the panel says nothing");
});

test("the notice on save, in the page's language, counts the panels; a refusal from the world says why", () => {
  const p = prepararFijadoVR({ mundo: interfazVacia(), sitio: (id) => (id === "menu" || id === "ficha" ? A : undefined) });
  assert.equal(p.ok, true);
  assert.equal(avisoFijadoVR(p, tx, { ok: true }).nota, "Spots fixed for the world (2 panels)");
  assert.equal(avisoFijadoVR(p, txEs, { ok: true }).nota, "Sitios fijados para el mundo (2 paneles)");
  const uno = prepararFijadoVR({ mundo: interfazVacia(), sitio: (id) => (id === "menu" ? A : undefined) });
  assert.equal(avisoFijadoVR(uno, tx, { ok: true }).nota, "Spots fixed for the world (1 panel)");
  const r = avisoFijadoVR(p, tx, { ok: false, why: "only the owner may" });
  assert.match(r.nota, /Not fixed/); assert.match(r.detalle ?? "", /only the owner may/);
});

test("fijarMundo gets the WHOLE layer: the 2D part of the world's layer arrives intact with the new vr (the door in capa-mundo.ts)", () => {
  const guardado: InterfazMundo[] = [];
  let actual: unknown = mundo();
  let aviso = (): void => {}; // the server's answer: the new layer reaches every page, this one too
  conectarCapaMundo({ actual: () => actual, puede: () => true, guardar: (c) => { guardado.push(c); actual = c; aviso(); return { ok: true }; }, alCambiar: (fn) => { aviso = fn; return () => {}; } });
  assert.equal(puedeFijarMundo(), true);
  const sitios = crearSitiosVR({ mundo: () => capaMundo().vr, almacen: almacenFalso() });
  sitios.guardar("tarjeta", A);
  const p = prepararFijadoVR({ mundo: capaMundo(), sitio: sitios.sitio });
  assert.ok(p.ok);
  if (!p.ok) return;
  assert.deepEqual(fijarMundo(p.capa), { ok: true });
  assert.equal(guardado.length, 1);
  assert.deepEqual(guardado[0]!.marcos, { "hud.misiones": [10, -20] });
  assert.deepEqual(guardado[0]!.ocultos, ["hud.reloj"]);
  assert.deepEqual(guardado[0]!.paneles, { gente: { fx: 0.2, fy: 0.8 } });
  assert.deepEqual(Object.keys(guardado[0]!.vr).sort(), ["menu", "otro", "tarjeta"]);
  // a second press with nothing new says «already»
  assert.equal(prepararFijadoVR({ mundo: capaMundo(), sitio: sitios.sitio }).ok, false);
});

test("a person who may not fix the world has no way in: no permission → no row; the page without the piece refuses", () => {
  conectarCapaMundo({ actual: () => ({}), puede: () => false, guardar: () => ({ ok: true }), alCambiar: () => () => {} });
  assert.equal(puedeFijarMundo(), false);
  const menu = readFileSync(new URL("../apps/plaza/xr-menu.ts", import.meta.url), "utf8");
  assert.match(menu, /if \(o\.sitioVR && puedeFijarMundo\(\)\) filas\.push\(\{ texto: tx\("Fix these spots for the world", "Fijar estos sitios para el mundo"\)/, "the row exists only behind puedeFijarMundo()");
  assert.ok(menu.indexOf("Reset panel spots") < menu.indexOf("Fix these spots for the world") && menu.indexOf("Fix these spots for the world") < menu.indexOf("filas.push(...esteMundo())"), "the row sits after «Recolocar paneles» and before «Este mundo»");
  assert.match(menu, /prepararFijadoVR\(\{ mundo: capaMundo\(\)/); assert.match(menu, /fijarMundo\(p\.capa\)/);
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /sitioVR: \(id\) => xr\.sitiosVR\.sitio\(id\)/, "main.ts hands the composed spot to the menu");
});
