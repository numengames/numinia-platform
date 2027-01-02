// The HUD after «Safeguard world reset and align the HUD»: what is gone stays gone (no outside «Cápsulas» button, no
// «Lo cercano» button/key/section/row) and what must remain remains (the Bolsa's capsules tab, the shared proximity data, the Entorno
// window on the common shell with a selection rule that spares fields and text). Source-level checks: the page is not run here.
import { teclaDeBoton } from "../apps/plaza/interruptor-ui.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { SECCIONES_MUNDO } from "../packages/render/src/menu-secciones.ts";
import { SECCIONES, LIENZO, MENU } from "../packages/render/src/menu-vr.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";
import { VISTAS_CON_MARCADORES, cercanos, vrNecesitaMapa } from "../packages/client/src/mapa.ts";
import { codigo } from "./util/fuente.ts";

const raiz = new URL("../", import.meta.url);
const leer = (f: string) => readFileSync(new URL(f, raiz), "utf8");
const hay = (f: string) => existsSync(new URL(f, raiz));
const FUENTES = ["main.ts", "xr-menu.ts", "teclas.ts", "menu-secciones-ui.ts", "capsulas.ts", "capsulas-bolsa.ts", "entorno.ts", "entorno-ventana.ts", "movil.ts"].map((f) => codigo(`apps/plaza/${f}`)).join("\n");

test("«Cápsulas» has no entrance of its own outside the Bolsa; throw and collect stay in the Bolsa tab and the contextual actions", () => {
  const c = codigo("apps/plaza/capsulas.ts");
  assert.doesNotMatch(c, /capsulas-abrir/, "no outside button");
  assert.match(leer("apps/plaza/capsulas-bolsa.ts"), /lanzar|Lanzar|Throw/);
  assert.match(leer("features/capsulas/pagina.ts"), /recogerTodas/);
});

test("«Lo cercano» is gone: no file, no button, no key, no section, no VR row, no empty slot", () => {
  for (const f of ["apps/plaza/cercanos.ts", "apps/plaza/cercanos.css", "apps/plaza/cerca-vr-logica.ts"]) assert.equal(hay(f), false, f);
  assert.doesNotMatch(FUENTES, /cercanos-abrir|botonCercanos|montarCercanos|"cercanos"/);
  assert.equal(SECCIONES_MUNDO.some((s) => s.id === "cercanos" || s.botones.includes("cercanos-abrir")), false);
  assert.equal((SECCIONES as readonly string[]).includes("cercanos"), false);
  assert.deepEqual([...VISTAS_CON_MARCADORES], ["mapa"]);
  assert.equal(vrNecesitaMapa({ abierto: true, vista: "mapa" }), true);
  assert.equal(LIENZO.h, 136 + SECCIONES.length * 84 + (SECCIONES.length - 1) * 8 + 16, "the VR panel is exactly as tall as its rows: no empty slot");
  assert.ok(Math.abs(MENU.altoM / MENU.anchoM - LIENZO.h / LIENZO.w) < 1e-9);
  assert.doesNotMatch(codigo("apps/plaza/teclas.ts"), /id: "cercanos"/, "no orphan keymap entry");
  assert.doesNotMatch(leer("docs/EXTENDER.md"), /lista-de-cercanos/);
});

test("the proximity data the map and other pieces share is kept", () => {
  assert.equal(typeof cercanos, "function");
  assert.match(leer("apps/plaza/mapa-lista.ts"), /cercanos\(/, "the map still lists what is near");
  assert.match(leer("packages/render/src/avatares.ts"), /elegirCercanos/, "the area of interest of the avatars is untouched");
});

test("the Entorno window wears the common shell and drag; selection is limited to the controls and gestures it affects", () => {
  const v = leer("apps/plaza/entorno-ventana.ts"), css = leer("apps/plaza/entorno-ventana.css");
  assert.match(v, /crearDialogo\(\{ id: "entorno-mundo"/);
  assert.doesNotMatch(codigo("apps/plaza/entorno-ventana.ts"), /createElement\("section"\)/, "no shell of its own");
  assert.match(leer("apps/plaza/paneles.ts"), /hacerArrastrable\(dialog, cabeza, `numinia\.panel\.\$\{o\.id\}`/);
  assert.match(css, /\.ventana-mundo\[id\] :is\(button[^)]*\.asa-arrastre\) \{ user-select: none/);
  assert.match(css, /\.ventana-mundo\[id\]\.arrastrando \{ user-select: none/);
  assert.match(css, /:is\(input, textarea, select, \[contenteditable\][^)]*\) \{ user-select: text/, "fields and notes stay selectable and copyable");
  assert.doesNotMatch(css, /\.ventana-mundo\[id\] \{[^}]*user-select/, "never the whole panel");
  assert.equal(hay("apps/plaza/entorno-ventana.css") && /position: fixed/.test(css), false, "the old fixed column is gone: the shell places it");
});

test("the Entorno window has an action of the keymap with no default key, and the key does nothing without the permission", () => {
  const t = crearTeclas(null);
  assert.ok(t.accion("entorno"), "it can be given a key in Settings → Controls");
  assert.equal(t.principal("entorno") || "", "", "no default key: no letter is taken");
  assert.match(leer("apps/plaza/entorno-ventana.ts"), /accion: "entorno", \.\.\.marcar\(boton\)/); assert.match(leer("apps/plaza/entorno-ventana.ts"), /permitido: \(\) => !boton\.hidden/);
  assert.match(leer("apps/plaza/paneles.ts"), /\(o\.permitido && !o\.permitido\(\)\) \|\|/);
});

test("the reset is asked first, says what it removes and what it keeps, and its «No» path calls nothing", () => {
  const e = leer("apps/plaza/entorno.ts");
  assert.match(e, /crearReset\(/); assert.match(e, /id = "mundo-restaurar-no"/); assert.match(e, /aria-describedby", "mundo-restaurar-aviso"/);
  assert.match(e, /key === "Escape"/, "Escape cancels from the question");
  assert.match(e, /confirmar\.dataset\.escPropio = ""; no\.focus\(\)/, "the focus lands on «No»: a held key never answers «Yes»");
  assert.doesNotMatch(codigo("apps/plaza/entorno.ts"), /si\.focus\(\)/);
  assert.doesNotMatch(codigo("apps/plaza/entorno.ts"), /restaurarBoton\.addEventListener\("click", \(\) => \{[^}]*restaurar\(\)/, "the first click never resets");
});

test("Space and Enter on a focused button of the world's windows press it; the jump key never swallows them", () => {
  const src = leer("apps/plaza/entorno-ventana.ts");
  assert.match(src, /panel\.cuerpo\.addEventListener\("keydown", \(e\) => \{ if \(teclaDeBoton\(e\)\) e\.stopPropagation\(\); \}\)/);
  assert.match(leer("apps/plaza/colocar.ts"), /if \(teclaDeBoton\(e\)\) e\.stopPropagation\(\)/, "the placing hint does the same");
  const es = teclaDeBoton;
  assert.equal(es({ code: "Space", target: { tagName: "BUTTON" } }), true);
  assert.equal(es({ code: "Enter", target: { tagName: "BUTTON" } }), true);
  assert.equal(es({ code: "Space", target: { tagName: "DIV" } }), false, "with no button focused Space still jumps");
  assert.equal(es({ code: "KeyW", target: { tagName: "BUTTON" } }), false, "the other keys still reach the world");
});

test("placing the board or the pond: a button in its row of Features and a row in the VR menu, both from the same list; the window gives the focus away after it shuts", () => {
  const f = leer("apps/plaza/funcionalidades.ts"), x = leer("apps/plaza/xr-menu.ts"), m = leer("apps/plaza/main.ts");
  assert.match(f, /o\.colocar\?\.\(\)\.find\(\(x\) => x\.clave === m\.funcion\)/); assert.match(f, /o\.ventana\.cerrarY\(ya\.activar\)/);
  assert.match(x, /for \(const c of o\.colocar\?\.\(\) \?\? \[\]\) filas\.push\(/);
  assert.equal(m.split("colocar: () => colocarPagina?.opciones() ?? []").length - 1, 2);
});
