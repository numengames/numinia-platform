// The pieces every window is built with (apps/plaza/piezas.ts): words always go in as text, each control is named and wired, and the look of each
// piece lives in one place (libro-secciones.css) with the tokens of tema.css.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ponerDocumento, type Nodo } from "./util/dom-falso.ts";

ponerDocumento();
const p = await import("../apps/plaza/piezas.ts");
const css = readFileSync(new URL("../apps/plaza/libro-secciones.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const como = (x: unknown): Nodo => x as Nodo;

test("two pages: the list on the left, what was chosen on the right, each with its own class when asked", () => {
  const cuerpo = como(document.createElement("div")), { raiz, izq, pag } = p.dosPaginas(cuerpo as never, "gente");
  assert.deepEqual(cuerpo.children, [como(raiz)]);
  assert.deepEqual(como(raiz).children, [como(izq), como(pag)]);
  assert.ok(raiz.classList.contains("lb-cuerpo") && izq.classList.contains("lb-izq") && izq.classList.contains("gente-izq") && pag.classList.contains("gente-pag"));
  p.leer(raiz); assert.ok(raiz.classList.contains("lb-leyendo"));
  como(p.volverALista(raiz, "Back")).click(); assert.ok(!raiz.classList.contains("lb-leyendo"), "on a narrow screen «Back» shows the list again");
});

test("names from the world go in as text, never as HTML", () => {
  const malo = "<img src=x onerror=alert(1)>";
  for (const n of [p.fila({ nombre: malo, sub: malo, marca: malo }), p.boton(malo), p.vacio("user", malo, malo), ...p.cabeza(malo, malo), p.ajuste({ nombre: malo, ayuda: malo, control: p.campo() as never }), p.datos([[malo, malo]])]) {
    const todo = (x: Nodo): Nodo[] => [x, ...x.children.flatMap(todo)];
    assert.ok(todo(como(n)).every((x) => !x.innerHTML.includes("onerror")), como(n).className);
    assert.ok(como(n).textContent.includes(malo), como(n).className);
  }
});

test("a row says what it is, what is under it and what goes at the end; the chosen one is marked for everyone", () => {
  let pulsada = 0;
  const f = como(p.fila({ icono: "user", nombre: "Ana", sub: "Online", marca: "E", va: true, actual: true, datos: { id: "7" }, alPulsar: () => { pulsada++; } }));
  assert.deepEqual([f.tagName, f.type, f.getAttribute("aria-current"), f.dataset.id], ["BUTTON", "button", "true", "7"]);
  assert.deepEqual(f.children.map((c) => c.className), ["lb-ic", "lb-fila-t", "lb-tecla", "lb-va"]);
  assert.equal(f.children[0].getAttribute("aria-hidden"), "true"); assert.equal(f.children[3].getAttribute("aria-hidden"), "true");
  f.click(); assert.equal(pulsada, 1);
  assert.equal(como(p.fila({ nombre: "Ana" })).getAttribute("aria-current"), null, "a row that is not a choice does not say it is one");
});

test("choices: one is on; choosing calls back once and marking from outside does not", () => {
  const dichas: string[] = [];
  const t = p.pestanas({ rotulo: "Who", opciones: [{ id: "cerca", texto: "Near", cuenta: 2 }, { id: "amigos", texto: "Friends" }], elegida: "cerca", alElegir: (id) => { dichas.push(id); } });
  const [a, b] = como(t.el).children, puesta = (): (string | null)[] => [a, b].map((x) => x.getAttribute("aria-pressed"));
  assert.equal(como(t.el).getAttribute("aria-label"), "Who"); assert.equal(a.textContent, "Near · 2");
  assert.deepEqual(puesta(), ["true", "false"]);
  b.click(); assert.deepEqual([puesta(), dichas], [["false", "true"], ["amigos"]]);
  t.marcar("cerca"); assert.deepEqual([puesta(), dichas], [["true", "false"], ["amigos"]]);
});

test("a setting names its control and reads its help; each control hands over its value", () => {
  const visto: unknown[] = [], ver = (v: unknown): void => { visto.push(v); };
  const casilla = como(p.interruptor(false, ver)), fila = como(p.ajuste({ nombre: "Captions", ayuda: "What is said, in writing", control: casilla as never })), rotulo = fila.children[0];
  assert.ok(casilla.id && rotulo.htmlFor === casilla.id, "the name is the control's label");
  assert.equal(casilla.getAttribute("aria-describedby"), rotulo.children.at(-1)!.id);
  casilla.checked = true; casilla.lanzar("change");
  const r = como(p.deslizador({ min: 0, max: 100, paso: 10, valor: 30, texto: (v) => `${v} %`, alCambiar: ver })), [barra, salida] = r.children;
  assert.equal(salida.textContent, "30 %"); barra.value = "70"; barra.lanzar("input");
  assert.deepEqual([salida.textContent, barra.getAttribute("aria-valuetext")], ["70 %", "70 %"]);
  const c = como(p.campo({ rotulo: "Name", alEscribir: ver })); assert.equal(c.getAttribute("aria-label"), "Name"); c.value = "Ana"; c.lanzar("input");
  assert.deepEqual(visto, [true, 70, "Ana"]);
});

test("every class a piece wears is dressed in libro-secciones.css, with tokens only and no ids", () => {
  for (const c of ["lb-cuerpo", "lb-izq", "lb-pag", "lb-etiqueta", "lb-titulo", "lb-p", "lb-nota", "lb-grupo", "lb-tecla", "lb-fila", "lb-fila-t", "lb-va", "lb-datos", "lb-btn", "lb-primario", "lb-silencioso", "lb-destructivo",
    "lb-botonera", "lb-pestanas", "lb-ajuste", "lb-casilla", "lb-campo", "lb-rango", "lb-buscador", "lb-arte", "lb-vacio", "lb-vacio-t", "lb-vacio-s", "lb-volver"]) assert.match(css, new RegExp(`\\.${c}\\b`), c);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i, "a colour written by hand");
  assert.doesNotMatch(css, /!important|(^|[\s,(])#[a-z]/m, "pieces are overridden with one class: no ids, no !important");
});
