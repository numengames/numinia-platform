import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma, idiomaActivo } from "../packages/feature/src/idioma.ts";
import { confirmacionBorrado, controlesDeFila, crearOjoCable, ojoCable } from "../apps/plaza/cable-controles.ts";
import { destinoPaso } from "../apps/plaza/cable-pasos.ts";
import { coleccionCable, type Disparador } from "../apps/plaza/cable.ts";

test("step targets distinguish an air blast from a quest and preserve literal text", () => {
  assert.equal(destinoPaso({ accion: "explota", sitio: "aire", x: 11, y: 2.5, z: 7.5 }, "es"), "En el aire · 11 · 2,5 · 7,5");
  assert.equal(destinoPaso({ accion: "da_paso", mision: "a", paso: 0 }, "en"), "a · step 0");
  assert.equal(destinoPaso({ accion: "muestra", objeto: "<B>" }, "es"), "<B>");
});

test("wire drawer: lock guards the entire editor, not Test or the eye; removing a row forgets its eye", () => {
  const g = globalThis as { document?: unknown }, antes = g.document;
  const previo = idiomaActivo(); fijarIdioma("es");
  const panel = new Elemento("div");
  g.document = { getElementById: () => null, head: new Elemento("head"), createElement: (tag: string) => new Elemento(tag), createTextNode: () => new Elemento("#text") };
  const d: Disparador = { id: "lock", tipo: "boton", nombre: "Lock", bloqueada: true, usos: 0, cooldown: 0,
    unSoloUso: false, enEspera: false, agotado: false, receptores: [{ accion: "suena", sonido: "campana" }] };
  let oyentes = 0;
  const ds = [d], off = () => { oyentes++; return () => { oyentes--; }; }, ok = () => ({ ok: true as const });
  const estado = { puede: true };
  try {
    const ui = coleccionCable({ panel: panel as unknown as HTMLElement, decir() {}, idioma: "es",
      constructor: { estado, escuchar: off },
      disparadores: { lista: () => ds, alCambiar: off, alResponder: off, pulsar: ok, activar: ok, bloquear: ok,
        editarReceptores: ok, crearDisparador: ok, borrarDisparador: ok, editarDisparador: ok } },
      panel as unknown as HTMLElement, () => {}, () => {});
    assert.equal(ui.vistaInicial, "lista");
    assert.equal(oyentes, 0);
    const pintar = () => panel.replaceChildren(...ui.elementos().map(r => ui.tarjeta(r, "lista") as unknown as Elemento));
    const baja = ui.suscribir!(pintar);
    assert.equal(oyentes, 3);
    pintar();
    assert.ok(panel.buscar("lb-fila-t")?.buscar("cable-acciones"));
    assert.ok(panel.buscar("cable-controles"));
    assert.equal(panel.buscar("cable-edicion"), undefined);
    ui.elegir(ui.elementos()[0]);
    const editor = panel.buscar("cable-edicion");
    assert.equal(editor?.tag, "fieldset");
    assert.equal(editor.disabled, true);
    const cadena = editor.buscar("cable-cadena")!;
    assert.equal(cadena.tag, "ol");
    assert.equal(cadena.children[0]!.tag, "li");
    assert.equal(cadena.atributos["aria-label"], "Cuando alguien pulse “Lock”: 1, hace sonar “campana”.");
    assert.equal(cadena.buscar("cable-quitar")!.atributos["aria-label"], "Borrar paso 1: Toca");
    for (const clase of ["cable-frase", "cable-guardar-frase", "cable-receptores", "cable-borrar"]) assert.ok(editor.buscar(clase));
    assert.equal(panel.buscar("cable-candado"), undefined);
    assert.equal(panel.buscar("cable-bloqueo")!.atributos["aria-pressed"], "true");
    assert.equal(editor.buscar("cable-borrar")!.atributos["aria-label"], "Borrar el cable Lock");
    assert.equal(panel.buscar("cable-probar")!.disabled, false);
    const controles = panel.buscar("cable-controles")!;
    controles.children[0].click();
    assert.equal(ojoCable.visible(d.id), false);
    d.bloqueada = false; d.activa = false; pintar();
    assert.equal(editor.disabled, false);
    assert.equal(panel.buscar("cable-bloqueo")!.atributos["aria-pressed"], "false");
    assert.equal(panel.buscar("cable-probar")!.disabled, true);
    assert.equal(panel.buscar("cable-controles"), controles);
    ds.pop(); pintar();
    assert.equal(ojoCable.visible(d.id), true);
    assert.equal(ui.crear!.permitido(), true);
    estado.puede = false; assert.equal(ui.crear!.permitido(), false);
    baja(); assert.equal(oyentes, 0);
  } finally { g.document = antes; ojoCable.olvidar(d.id); fijarIdioma(previo); }
});

test("wire deletion: a cancelled, superseded or repeated confirmation never deletes", () => {
  const borrar = confirmacionBorrado<string>();
  assert.equal(borrar.pendiente(), null);
  borrar.pedir("regla");
  assert.equal(borrar.pendiente(), "regla");
  borrar.cancelar();
  assert.equal(borrar.confirmar("regla"), false);
  borrar.pedir("regla");
  borrar.pedir("accion");
  assert.equal(borrar.confirmar("regla"), false);
  assert.equal(borrar.confirmar("accion"), true);
  assert.equal(borrar.pendiente(), null);
  assert.equal(borrar.confirmar("accion"), false);
});

// Only the DOM operations used by the row. Real buttons, listeners and labels come from the module.
class Elemento {
  tag: string;
  style = { cssText: "", setProperty() {} };
  className = "";
  classList = { add: (...names: string[]) => { this.className = [this.className, ...names].join(" ").trim(); } };
  dataset: Record<string, string> = {};
  contains() { return false; }
  closest() { return null; }
  replaceChildren(...nodes: Elemento[]) { this.children = nodes; }
  removeAttribute(k: string) { delete this.atributos[k]; }
  querySelector(selector: string) { return selector.startsWith(".") ? this.buscar(selector.slice(1)) ?? null : null; }
  buscar(clase: string): Elemento | undefined {
    if (this.className.split(/\s+/).includes(clase)) return this;
    for (const hijo of this.children) {
      const nodo = hijo instanceof Elemento && hijo.buscar(clase);
      if (nodo) return nodo;
    }
    return undefined;
  }
  atributos: Record<string, string> = {};
  children: Elemento[] = [];
  textContent = "";
  disabled = false;
  click = () => {};
  constructor(tag: string) { this.tag = tag; }
  append(...nodes: Elemento[]) { this.children.push(...nodes); }
  setAttribute(k: string, v: string) { this.atributos[k] = v; }
  addEventListener(tipo: string, f: () => void) { if (tipo === "click") this.click = f; }
}

test("cable-lista: accessible buttons; eye is local, lock and switch wait for the world and keep focus", () => {
  const g = globalThis as { document?: unknown }, antes = g.document;
  g.document = { createElement: (tag: string) => new Elemento(tag) };
  const previo = idiomaActivo(); fijarIdioma("es");
  try {
    const ojo = crearOjoCable(), otraPagina = crearOjoCable();
    const avisos: string[] = [], pedidos: unknown[] = [];
    const off = ojo.alCambiar((id) => avisos.push(id));
    const d = { id: "uno", nombre: "Uno" };
    const texto = new Elemento("span"), probar = new Elemento("button");
    const fila = controlesDeFila(d, { ojo, texto: texto as unknown as HTMLElement, probar: probar as unknown as HTMLButtonElement,
      decir: (m) => avisos.push(m), anunciar: (m) => avisos.push(m), disparadores: {
        bloquear: (id, si) => { pedidos.push(["lock", id, si]); return { ok: true }; },
        activar: (id, si) => { pedidos.push(["on", id, si]); return { ok: true }; },
      } });
    const botones = (fila as unknown as Elemento).children;
    assert.equal(botones.length, 3);
    for (const b of botones) { assert.equal(b.tag, "button"); assert.match(b.atributos["aria-label"], /Uno/); }
    const [ver, candado, interruptor] = botones;
    assert.equal(ver.atributos["aria-pressed"], "true");
    ver.click();
    assert.equal(ver.atributos["aria-pressed"], "false");
    assert.equal(ojo.visible("uno"), false);
    assert.equal(otraPagina.visible("uno"), true);
    assert.equal(ojo.visible("dos"), true);
    assert.deepEqual(avisos, ["uno"]);
    assert.deepEqual(pedidos, []);
    off(); ver.click(); assert.deepEqual(avisos, ["uno"]);
    candado.click(); interruptor.click();
    assert.deepEqual(pedidos, [["lock", "uno", true], ["on", "uno", false]]);
    assert.equal(candado.atributos["aria-pressed"], "false");
    assert.equal(interruptor.atributos["aria-checked"], "true");
    fila.actualizar({ ...d, bloqueada: true, activa: false });
    assert.equal(candado.atributos["aria-pressed"], "true");
    assert.equal(avisos.at(-1), "Bloqueada: Uno");
    assert.equal(interruptor.atributos.role, "switch");
    assert.equal(interruptor.atributos["aria-checked"], "false");
    assert.match(texto.textContent, /apagada: no se dispara/);
    assert.equal(probar.disabled, true);
    candado.click(); fila.actualizar({ ...d, activa: false }); interruptor.click();
    assert.equal(avisos.at(-1), "Desbloqueada: Uno");
    assert.deepEqual(pedidos.slice(-2), [["lock", "uno", false], ["on", "uno", true]]);
    fila.actualizar(d); assert.equal(probar.disabled, false);
  } finally { g.document = antes; fijarIdioma(previo); }
});
