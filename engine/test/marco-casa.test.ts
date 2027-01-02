// The frame of every window (apps/plaza/marco-casa.ts + marco-casa.css): one head and one foot, the same doors everywhere, the sizes of the
// approved wireframes, and nothing painted by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Nodo, nodo, ponerDocumento } from "./util/dom-falso.ts";

ponerDocumento();
const { MARCOS, marcoDeId, ponerAcceso, ponerPuertas, tiraDelPie, vestirMarco } = await import("../apps/plaza/marco-casa.ts");
const leer = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const css = leer("apps/plaza/marco-casa.css").replace(/\/\*[\s\S]*?\*\//g, "");

/** A window as the page builds it: a head with its title and its close control, and a body. */
const ventana = (id: string, tag = "dialog"): { panel: Nodo; cab: Nodo; cerrar: Nodo; cierres: () => number } => {
  let n = 0;
  const cerrar = nodo("button", { clase: "cerrar" }), cab = nodo("header", {}, nodo("h2", { texto: id }), cerrar);
  cerrar.addEventListener("click", () => { n++; });
  return { panel: nodo(tag, { clase: "panel-j5", id }, cab, nodo("div", { clase: "cuerpo" })), cab, cerrar, cierres: () => n };
};
const vestir = (p: Nodo, o = marcoDeId(p.id)): void => vestirMarco(p as never, o);
const boton = (p: Nodo, clase: string): Nodo => p.querySelector(`.${clase}`)!;
const abiertas: string[] = [], fijadas: string[] = [];
const puerta = (id: string) => ({ id, icono: "gear-six", nombre: () => id, abrir: () => { abiertas.push(id); } });
ponerPuertas({ puertas: [puerta("ir-aventuras"), puerta("indice"), puerta("ir-mapa"), puerta("ir-gente"), puerta("ir-ajustes"), puerta("ir-editar")],
  indice: () => { abiertas.push("indice"); }, puedeFijar: (a) => a !== "ir-ajustes", fijar: (a) => { fijadas.push(a); } });

test("a section of the book: back, «Book /», its title, «To the bar» and close in the head; the doors and «Esc» in the foot", () => {
  const { panel, cab } = ventana("gente"); vestir(panel);
  assert.ok(panel.classList.contains("marco-casa")); assert.deepEqual([panel.dataset.marco, panel.dataset.acceso], ["libro", "ir-gente"]);
  assert.deepEqual(cab.children.map((c) => c.className || c.tagName), ["mc-boton mc-volver", "mc-de", "H2", "mc-boton mc-fijar", "cerrar cierre"]);
  assert.equal(boton(panel, "mc-de").textContent, "Book /");
  const pie = panel.children.at(-1)!; assert.deepEqual(pie.children.map((c) => c.className), ["mc-tira", "mc-puertas", "mc-esc"]);
  assert.deepEqual(boton(panel, "mc-puertas").children.map((b) => b.getAttribute("aria-label")), ["ir-aventuras", "indice", "ir-mapa", "ir-gente", "ir-ajustes", "ir-editar"], "the six doors, each with its name");
});

test("dressing twice changes nothing", () => {
  const { panel, cab } = ventana("gente"); vestir(panel);
  const antes = [cab.children.length, panel.children.length]; vestir(panel);
  assert.deepEqual([cab.children.length, panel.children.length], antes);
});

test("a door closes the window and opens its own; the one you are in is marked and does nothing", () => {
  const { panel, cierres } = ventana("gente"); vestir(panel); abiertas.length = 0;
  const [, , mapa, gente] = boton(panel, "mc-puertas").children;
  assert.deepEqual([gente.getAttribute("aria-current"), mapa.getAttribute("aria-current")], ["page", null]);
  gente.click(); assert.deepEqual([abiertas, cierres()], [[], 0]);
  mapa.click(); assert.deepEqual([abiertas, cierres()], [["ir-mapa"], 1]);
});

test("back goes to the index, «Esc» and the X close, «To the bar» pins this access; what the bar does not take offers no button", () => {
  const { panel, cierres } = ventana("gente"); vestir(panel); abiertas.length = 0; fijadas.length = 0;
  boton(panel, "mc-volver").click(); assert.deepEqual([abiertas, cierres()], [["indice"], 1]);
  boton(panel, "mc-esc").click(); assert.equal(cierres(), 2);
  boton(panel, "mc-fijar").click(); assert.deepEqual(fijadas, ["ir-gente"]);
  const otra = ventana("ajustes"); vestir(otra.panel); assert.equal(boton(otra.panel, "mc-fijar").hidden, true);
});

test("the book itself: its sections are its own strip, so the foot does not repeat them, and going back never closes it", () => {
  const { panel, cierres } = ventana("libro", "section"); vestir(panel); abiertas.length = 0;
  assert.equal(tiraDelPie(panel as never), boton(panel, "mc-tira") as never);
  assert.deepEqual(boton(panel, "mc-puertas").children.map((b) => b.getAttribute("aria-label")), ["ir-gente", "ir-ajustes", "ir-editar"]);
  assert.equal(boton(panel, "mc-fijar").hidden, true, "the index is not an access");
  ponerAcceso(panel as never, "ir-mapa"); assert.equal(boton(panel, "mc-fijar").hidden, false);
  boton(panel, "mc-volver").click(); assert.deepEqual([abiertas, cierres()], [["indice"], 0]);
});

test("the other frames have no foot and no way back; a window without a head keeps just the box", () => {
  for (const id of ["inventario", "ficha", "frases"]) { const { panel, cab } = ventana(id); vestir(panel); assert.equal(panel.querySelector(".mc-pie"), null, id); assert.equal(cab.querySelector(".mc-volver"), null, id); }
  const sola = nodo("dialog", { id: "x" }); vestir(sola); assert.ok(sola.classList.contains("marco-casa")); assert.equal(tiraDelPie(sola as never), undefined);
});

test("opening a window says its name: its title takes the focus, and the close control keeps its icon in any language", () => {
  const { panel, cab, cerrar } = ventana("gente"); cerrar.setAttribute("data-en", "Close"); cerrar.setAttribute("data-es", "Cerrar"); vestir(panel);
  const h2 = cab.querySelector("h2")!; assert.ok(h2.hasAttribute("autofocus") && h2.tabIndex === -1);
  assert.ok(cerrar.classList.contains("cierre") && cerrar.innerHTML.includes("<svg") && cerrar.getAttribute("aria-label") === "Close");
  assert.ok(!cerrar.hasAttribute("data-en") && !cerrar.hasAttribute("data-es"), "the language system would rewrite the label and wipe the icon");
});

test("marco-casa.css draws the sizes of MARCOS, limited to the window", () => {
  assert.deepEqual(MARCOS.libro, { ancho: 1040, alto: 665 }, "the approved book");
  for (const [m, t] of Object.entries(MARCOS)) assert.ok(css.includes(`.marco-casa[data-marco="${m}"] { --mc-ancho: ${t.ancho}px; --mc-alto: ${t.alto}px; }`), m);
  assert.ok(css.includes("min(var(--mc-ancho), calc(100vw - 20px))") && css.includes("min(var(--mc-alto), calc(100vh - 96px))"));
});

test("the frame paints with the tokens of tema.css only: no colour by hand, no glass, no gradients", () => {
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?![^{]*\{)|rgba?\(|gradient|backdrop-filter|text-shadow/i);
});
