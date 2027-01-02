// The rows of Settings that leave for another window close it before opening; over an open window it stays centred unless a spot is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acceso } from "../apps/plaza/ajustes-accesos.ts";
import { armarVuelta } from "../apps/plaza/ajustes-foco.ts";
import { hacerArrastrable } from "../apps/plaza/arrastrar.ts";
import { ventanas } from "../apps/plaza/ventanas.ts";

class El extends EventTarget {
  id = ""; type = ""; className = ""; hidden = false; innerHTML = ""; textContent = ""; dataset: Record<string, string> = {};
  attrs: Record<string, string> = {}; hijos: El[] = [];
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  append(...x: El[]) { this.hijos.push(...x); }
}

test("a row that leaves closes Settings, lets go of the focus and only then opens", () => {
  const log: string[] = [];
  Object.assign(globalThis, { document: { createElement: () => new El(), activeElement: { closest: () => ({}), blur: () => log.push("blur") } } });
  const b = acceso({ id: "ajustes-ir-teclas", icono: "keyboard", nombre: "Controls and keys", tecla: "F1", cerrar: () => log.push("cerrar"), ir: () => log.push("teclas") }) as unknown as El;
  b.dispatchEvent(new Event("click"));
  assert.deepEqual(log, ["cerrar", "blur", "teclas"]);
  assert.equal(b.id, "ajustes-ir-teclas");
  assert.equal(b.attrs["data-sale-de-ajustes"], "", "the pending return to the menu is dropped");
});

test("an access drops the pending return to the game menu", () => {
  let vueltas = 0;
  const ventana = Object.assign(new EventTarget(), { open: false });
  armarVuelta({ ventana, puerta: null, pagina: new EventTarget(), abrir: () => { ventana.open = true; }, nombre: () => "Game menu",
    teclas: () => () => {}, esMenu: () => false, volver: () => { vueltas++; } });
  const click = new Event("click");
  Object.defineProperty(click, "target", { value: { closest: (s: string) => (s.includes("[data-sale-de-ajustes]") ? {} : null) } });
  ventana.dispatchEvent(click); ventana.open = false; ventana.dispatchEvent(new Event("close"));
  assert.equal(vueltas, 0);
});

test("over an open window: centred when asked and no spot is kept, the kept spot wins", async () => {
  const guardado = new Map<string, string>(), estilo = new Map<string, string>();
  Object.assign(globalThis, { innerWidth: 1600, innerHeight: 900, addEventListener: () => {},
    localStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => guardado.set(k, v), removeItem: (k: string) => guardado.delete(k) } });
  const caja = { offsetWidth: 704, offsetHeight: 560, getClientRects: () => [1], getBoundingClientRect: () => ({ left: 448, top: 138, width: 704, height: 560 }),
    style: { setProperty: (k: string, v: string) => estilo.set(k, v), removeProperty: (k: string) => estilo.delete(k) }, classList: { add: () => {}, remove: () => {}, contains: () => false } };
  for (const id of ["libro", "t"]) {
    ventanas.registrar({ id, titulo: () => id, abierta: () => true, cerrar: () => {}, caja: () => ({ x: 288, y: 114, w: 1024, h: 608 }) });
    ventanas.abrio(id);
  }
  const m = hacerArrastrable(caja as unknown as HTMLElement, [], "numinia.panel.t");
  m.recolocar(true, true); await new Promise((r) => setTimeout(r, 100));
  assert.equal(estilo.get("inset"), undefined);
  guardado.set("numinia.panel.t", JSON.stringify({ fx: 0, fy: 0 }));
  m.recolocar(true, true);
  assert.equal(estilo.get("inset"), "0px auto auto 0px");
});
