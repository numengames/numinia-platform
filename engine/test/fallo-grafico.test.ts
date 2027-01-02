// A lost graphics device (apps/plaza/fallo-grafico.ts + the «grafico» notice of fallo-carga.ts): the address of the WebGL2 way out keeps every
// parameter and the path, never loops, and the notice has two real buttons with the right words in both languages. No browser, no GPU.
import test from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { montarFalloCarga, textoFallo } from "../apps/plaza/fallo-carga.ts";
import { direccionWebgl2, salidaGrafica } from "../apps/plaza/fallo-grafico.ts";

test("the way out adds webgl2 and keeps everything else", () => {
  assert.equal(direccionWebgl2("http://127.0.0.1:9831/"), "http://127.0.0.1:9831/?webgl2=1");
  assert.equal(direccionWebgl2("https://mundo.example/sala/a?idioma=es&fps=30"), "https://mundo.example/sala/a?idioma=es&fps=30&webgl2=1");
  assert.equal(direccionWebgl2("http://x.test/?zz=1&zz=2"), "http://x.test/?zz=1&zz=2&webgl2=1");
});

test("an address that already asks for WebGL2 gets no second offer (no loop)", () => {
  assert.equal(direccionWebgl2("http://x.test/?webgl2"), null);
  assert.equal(direccionWebgl2("http://x.test/?a=1&webgl2=1"), null);
  assert.equal(direccionWebgl2(direccionWebgl2("http://x.test/?a=1")!), null); // applying it twice ends
});

test("the one-time pass in the hash is not carried over, and a bad address gives nothing", () => {
  assert.doesNotMatch(direccionWebgl2("http://x.test/?a=1#pass=secreto")!, /secreto|pass/);
  assert.equal(direccionWebgl2("no es una direccion"), null);
});

test("the notice: its words differ by language, say nothing technical, and the buttons are real", () => {
  fijarIdioma("en"); const en = textoFallo("grafico"); fijarIdioma("es"); const es = textoFallo("grafico"); fijarIdioma("en");
  assert.notEqual(en, es);
  for (const t of [en, es]) assert.doesNotMatch(t, /webgpu|vulkan|webgl|lost|perdid|http|\d{4}/i);
  const hijos: { tag: string; id: string; type?: string; textContent: string; focus?: boolean; click?: () => void }[] = []; let foco = "";
  const nodo = (tag: string) => { const n: any = { tag, id: "", textContent: "", dataset: {}, style: {}, setAttribute() {}, append(...x: any[]) { hijos.push(...x.filter((h) => h.tag === "button")); }, addEventListener(t: string, f: () => void) { if (t === "click") n.click = f; }, focus() { foco = n.id; }, remove() {} }; return n; };
  let reabrir = 0, seguir = 0;
  const f = montarFalloCarga({ causa: "grafico", id: "fallo-grafico", alReintentar: () => { reabrir++; }, alSalir: () => { seguir++; }, doc: { createElement: nodo, body: nodo("body") } as unknown as Document });
  assert.equal((f.el as any).id, "fallo-grafico"); assert.equal((f.el as any).dataset.causa, "grafico");
  assert.deepEqual(hijos.map((b) => [b.id, b.type]), [["fallo-webgl2", "button"], ["fallo-seguir", "button"]]);
  assert.equal(foco, "fallo-webgl2");
  hijos[1]!.click!(); assert.deepEqual([reabrir, seguir], [0, 1]);
  hijos[0]!.click!(); assert.deepEqual([reabrir, seguir], [1, 1]);
});

// A04-M6: the loss is told with and without `?webgl2`, in both languages, with one button that brings the world back on a click.
test("every address gets a way out: compatible mode first, a reload once already there", () => {
  assert.equal(salidaGrafica("http://x.test/?a=1").causa, "grafico");
  assert.deepEqual(salidaGrafica("http://x.test/?webgl2=1"), { causa: "grafico-recarga", destino: null });
  fijarIdioma("en"); const en = textoFallo("grafico-recarga"); fijarIdioma("es"); const es = textoFallo("grafico-recarga"); fijarIdioma("en");
  assert.match(en, /reload the world/); assert.match(es, /recargar el mundo/);
  const botones: { id: string; click?: () => void }[] = []; const atributos: string[] = []; let foco = "";
  const nodo = (tag: string) => { const n: any = { tag, id: "", dataset: {}, style: {}, setAttribute(k: string, v: string) { atributos.push(`${k}=${v}`); }, append(...x: any[]) { botones.push(...x.filter((h) => h.tag === "button")); }, addEventListener(t: string, f: () => void) { if (t === "click") n.click = f; }, focus() { foco = n.id; }, remove() {} }; return n; };
  let recargas = 0;
  montarFalloCarga({ causa: "grafico-recarga", alReintentar: () => { recargas++; }, alSalir: () => {}, doc: { createElement: nodo, body: nodo("body") } as unknown as Document });
  assert.ok(atributos.includes("role=alert"));
  assert.deepEqual([botones.map((b) => b.id), foco, recargas], [["fallo-recargar", "fallo-seguir"], "fallo-recargar", 0]); // nothing reloads by itself
  botones[0]!.click!(); assert.equal(recargas, 1);
});
