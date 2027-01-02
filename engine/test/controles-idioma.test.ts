// A08-M9: the Controls table and F1 read in English and in Spanish, and never mix the two.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACCIONES, GRUPOS, OTROS_MODOS, crearTeclas, filasDeTeclas, lineaDeAyuda, nombreTecla } from "../apps/plaza/teclas.ts";
import { tablaControles } from "../apps/plaza/controles-ui.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

/** The closed list of words that are the same in both languages. */
const IGUALES = new Set(["Chat", "Social"]);

// just enough DOM for tablaControles: it only creates, appends and writes textContent / title / aria-label
class Nodo {
  hijos: (Nodo | string)[] = []; atributos = new Map<string, string>(); dataset: Record<string, string> = {}; oyentes: Array<() => void> = [];
  className = ""; type = ""; scope = ""; colSpan = 0; title = ""; propio = "";
  classList = { add: (c: string) => { this.className += ` ${c}`; } };
  set textContent(v: string) { this.propio = v; this.hijos = []; }
  get textContent(): string { return this.propio + this.hijos.map((h) => (typeof h === "string" ? h : h.textContent)).join(""); }
  isConnected = false; hidden = false; disabled = false; tabIndex = 0; id = "";
  matches(): boolean { return false; }
  querySelector(): null { return null; }
  setAttribute(k: string, v: string): void { this.atributos.set(k, v); }
  addEventListener(_t: string, f: () => void): void { this.oyentes.push(f); }
  append(...x: (Nodo | string)[]): void { this.hijos.push(...x); }
  prepend(x: Nodo): void { this.hijos.unshift(x); }
  replaceChildren(...x: (Nodo | string)[]): void { this.propio = ""; this.hijos = x; }
  private nuevo(): Nodo { const n = new Nodo(); this.append(n); return n; }
  createTHead(): Nodo { return this.nuevo(); }
  createTBody(): Nodo { return this.nuevo(); }
  insertRow(): Nodo { return this.nuevo(); }
  insertCell(): Nodo { return this.nuevo(); }
}
Object.assign(globalThis, { document: { createElement: () => new Nodo(), createTextNode: (t: string) => t }, addEventListener: () => {}, removeEventListener: () => {} });

/** Every text a person can read or hear in the table, key caps (<kbd>) included. */
function textos(n: Nodo): string[] {
  return [n.propio, n.title, n.atributos.get("aria-label") ?? "", ...n.hijos.flatMap((h) => (typeof h === "string" ? [h] : textos(h)))].map((s) => s.trim()).filter(Boolean);
}
const todos = (n: Nodo): Nodo[] => [n, ...n.hijos.flatMap((h) => (typeof h === "string" ? [] : todos(h)))];
const en = <T>(idioma: "en" | "es", f: () => T): T => { fijarIdioma(idioma); try { return f(); } finally { fijarIdioma("en"); } };
const teclasDe = () => { const t = crearTeclas(null); t.asignar("bolsa", "KeyZ"); return t; };
const tabla = () => tablaControles(teclasDe()) as unknown as Nodo;
const f1 = () => filasDeTeclas(teclasDe()).flatMap((f) => [f.grupo, f.nombre]);

/** Key names and signs are not words of a language. */
const esTecla = (s: string): boolean => s === "×" || s === "—" || /^(Ctrl\+)?.$/.test(s) || ACCIONES.some((a) => [...a.defecto, ...(a.extra ?? [])].some((k) => nombreTecla(k) === s));

test("in Spanish no cell of the table nor of F1 repeats the English text", () => {
  const ingles = new Set(en("en", () => [...textos(tabla()), ...f1()]));
  const repetidos = en("es", () => [...textos(tabla()), ...f1()]).filter((s) => ingles.has(s) && !IGUALES.has(s) && !esTecla(s));
  assert.deepEqual(repetidos, []);
});

test("in English the texts are the ones of before", () => {
  const t = en("en", () => textos(tabla()));
  for (const s of ["Move", "Walk forward", "Action bar slot 1 (with Shift: the second row)", "Reset keys", "Every key goes back to its default", "Use the default again", "Other modes", "While these are open they keep their own keys:", "Bag: yours is Z. Press to choose a key", "Bag: use the default again"]) assert.ok(t.includes(s), s);
  assert.deepEqual(filasDeTeclas(crearTeclas(null))[0], { grupo: "Move", nombre: "Walk forward", tecla: "W / ↑" });
  assert.match(lineaDeAyuda(crearTeclas(null)), /^WASD: walk · Shift: run · .*F1: all keys$/);
});

test("changing language with the table open leaves no mix", () => {
  // the settings window rebuilds its groups on a language change, and F1 and the help line repaint
  const menu = readFileSync(new URL("../apps/plaza/menu-ajustes-ui.ts", import.meta.url), "utf8");
  assert.match(menu, /alCambiarIdioma\(\(\) => \{[^\n]*construir\(\); \}\)/);
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /alCambiarIdioma\(\(\) => \{ if \(ayudaDlg\.abierto\) pintarTeclas\(\); \}\)/);
  assert.match(main, /alCambiarIdioma\(pintarAyuda\)/);
  // the same open table, repainted by a change of keys after the switch, is whole in the new language
  const t = teclasDe(), nodo = tablaControles(t) as unknown as Nodo;
  en("es", () => {
    t.asignar("mapa", "F9");
    const cuerpo = todos(nodo).filter((n) => n.dataset.accion).flatMap(textos);
    assert.ok(cuerpo.includes("Andar hacia delante") && !cuerpo.includes("Walk forward"));
  });
  const otra = en("es", () => textos(tabla()));
  assert.ok(otra.includes("Restablecer teclas") && !otra.includes("Reset keys"));
  const boton = en("es", () => { const r = crearTeclas(null).asignar("bolsa", "KeyC"); return r.ok ? "" : r.why; });
  assert.equal(boton, "C ya hace «Hoja de personaje: Personaje, Reserva, Insignias»");
});

test("an action, a group or a mode without one of the two languages fails", () => {
  const pares: Array<[string, string | undefined, string | undefined]> = [
    ...ACCIONES.map((a): [string, string, string] => [a.id, a.nombre, a.es]),
    ...ACCIONES.map((a): [string, string | undefined, string | undefined] => [`group of ${a.id}`, GRUPOS[a.grupo]?.[0], GRUPOS[a.grupo]?.[1]]),
    ...OTROS_MODOS.flatMap((m): Array<[string, string, string]> => [[m.modo, m.modo, m.es], [`${m.modo} keys`, m.teclas, m.teclasEs]]),
  ];
  for (const [id, ingles, es] of pares) {
    assert.ok(ingles?.trim() && es?.trim(), `${id}: both languages`);
    assert.ok(ingles !== es || IGUALES.has(ingles!), `${id}: Spanish repeats the English`);
  }
});
