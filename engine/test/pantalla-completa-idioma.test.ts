// «Watch full screen»: the button that leaves it speaks the language of the page, and follows a change (no browser: a stand-in DOM).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

type Falso = { tag: string; textContent: string; innerHTML: string; dataset: Record<string, string>; hijos: Falso[]; [k: string]: unknown };

test("the exit button of the full screen picture is written in both languages", async () => {
  const creados: Falso[] = [];
  const crear = (tag: string): Falso => {
    const hijos: Falso[] = [];
    const el: Falso = { tag, textContent: "", innerHTML: "", dataset: {}, hijos, setAttribute() {}, addEventListener() {}, append(...n: Falso[]) { hijos.push(...n); }, appendChild(n: Falso) { hijos.push(n); }, classList: { toggle() {} } };
    creados.push(el);
    return el;
  };
  const g = globalThis as unknown as Record<string, unknown>;
  const antes = { document: g.document, addEventListener: g.addEventListener };
  g.document = { createElement: crear, head: crear("head"), body: crear("body"), documentElement: { dataset: {} }, getElementById: () => null, addEventListener() {}, removeEventListener() {} };
  g.addEventListener = () => {};
  try {
    const { montarPantallaCompleta } = await import("../apps/plaza/pantalla-completa.ts");
    const montada = montarPantallaCompleta({ view: { pantallasMostrando: () => [], pantallaFuente: () => null, vr: { active: false } }, sentado: () => null, escribiendo: () => false, teclaLibre: () => true });
    try {
      const capa = creados.find((e) => e.id === "pantalla-completa");
      const salir = capa?.hijos.find((e) => e.tag === "button")?.hijos.find((e) => e.tag === "span");
      assert.equal(salir?.textContent, "Exit full screen");
      fijarIdioma("es");
      assert.equal(salir?.textContent, "Salir de pantalla completa");
    } finally { fijarIdioma("en"); montada.parar(); }
  } finally { Object.assign(g, antes); }
});
