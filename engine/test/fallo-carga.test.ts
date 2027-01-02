// The first-entry failure notice (apps/plaza/fallo-carga.ts): its words in both languages, role=alert, two real buttons, Retry focused,
// each button calling its own action, and no technical jargon for the person. A tiny fake document stands in for the DOM.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { montarFalloCarga, textoFallo } from "../apps/plaza/fallo-carga.ts";
import { codigo } from "./util/fuente.ts";

type Nodo = { tag: string; id: string; type?: string; textContent: string; attrs: Record<string, string>; dataset: Record<string, string>; style: Record<string, string>; hijos: Nodo[]; oyentes: Record<string, ((e: unknown) => void)[]>; removido?: boolean;
  setAttribute(k: string, v: string): void; append(...n: (Nodo | string)[]): void; addEventListener(t: string, f: (e: unknown) => void): void; focus(): void; remove(): void };
function fake() {
  let foco: Nodo | null = null; const cuerpo = nodo("body");
  function nodo(tag: string): Nodo {
    const n: Nodo = { tag, id: "", textContent: "", attrs: {}, dataset: {}, style: {}, hijos: [], oyentes: {},
      setAttribute(k, v) { n.attrs[k] = v; }, append(...x) { for (const h of x) if (typeof h !== "string") n.hijos.push(h); },
      addEventListener(t, f) { (n.oyentes[t] ??= []).push(f); }, focus() { foco = n; }, remove() { n.removido = true; } };
    return n;
  }
  const doc = { createElement: nodo, body: cuerpo } as unknown as Document;
  return { doc, cuerpo, foco: () => foco };
}

test("the text is for people, in both languages", () => {
  for (const causa of ["conexion", "mundo"] as const) {
    fijarIdioma("en"); const en = textoFallo(causa);
    fijarIdioma("es"); const es = textoFallo(causa);
    assert.notEqual(en, es);
    for (const t of [en, es]) assert.doesNotMatch(t, /npm|server|servidor|ws:|http|\d{4}/i);
  }
  fijarIdioma("en");
});

test("two buttons, a live alert, Retry focused; each button does its own thing", () => {
  const { doc, cuerpo, foco } = fake(); let reintentos = 0, salidas = 0;
  fijarIdioma("es");
  const f = montarFalloCarga({ causa: "conexion", alReintentar: () => { reintentos++; }, alSalir: () => { salidas++; }, doc });
  fijarIdioma("en");
  const aviso = f.el as unknown as Nodo;
  assert.equal(aviso.attrs.role, "alert"); assert.equal(aviso.dataset.causa, "conexion"); assert.equal(aviso.id, "carga-fallo");
  assert.ok(cuerpo.hijos.includes(aviso));
  const botones = aviso.hijos.filter((h) => h.tag === "button");
  assert.deepEqual(botones.map((b) => [b.id, b.textContent, b.type]), [["fallo-reintentar", "Reintentar", "button"], ["fallo-salir", "Salir", "button"]]);
  assert.equal(foco(), botones[0]);
  botones[1]!.oyentes.click![0]!({}); assert.deepEqual([reintentos, salidas], [0, 1]);
  botones[0]!.oyentes.click![0]!({}); assert.deepEqual([reintentos, salidas], [1, 1]);
  let parada = 0; botones[0]!.oyentes.keydown![0]!({ stopPropagation: () => { parada++; } }); assert.equal(parada, 1); // Enter/Space press the button, not the world
  f.quitar(); assert.equal(aviso.removido, true);
});

test("the page imports the notice statically: it must show when nothing more can be downloaded", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /^import \{ montarFalloCarga \} from "\.\/fallo-carga\.ts";/m);
  assert.doesNotMatch(codigo("apps/plaza/main.ts"), /import\(\s*"\.\/fallo-carga\.ts"\s*\)/);
});
