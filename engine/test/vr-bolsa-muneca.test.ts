// Regression: the Bag from the wrist menu (card t_e1d5f95e, «falta la mochila»). Without a headset, without a browser:
// (1) the watch's panel list has «Bolsa» as its third section, (2) the Bag view is built from the ONE inventory the page already has
// (`__numinia.inventario.lista()`), so a fish caught at the pond shows up as a row with the fish icon and no second list is kept,
// (3) the way back to the pond is a button of at least 84 px inside the canvas, no keyboard, (4) a long list needs the pager.
// What this does NOT prove: that it is easy to find or read in a real headset. That stays a manual test (qa.json next to this patch).
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarMenuVR } from "../apps/plaza/xr-menu.ts";
import { BOTON_MIN, CONTENIDO, LIENZO, SECCIONES, cajaCerrar, filasCaben } from "../packages/render/src/menu-vr.ts";
import { iconoDe, nombreDe } from "../packages/render/src/menu-secciones.ts";

type Fila = { texto: string; detalle?: string; icono?: string; botones?: { texto?: string; accion: () => void }[] };
type Vista = { tipo: string; titulo?: string; nota?: string; vacio?: string; filas: Fila[] };
type Obj = { nombre: string; n: number; portado: boolean; tipo?: string };

function menuConBolsa(inv: { lista: () => Obj[]; resumen?: () => { objetos: number; portados: number; prestigio: number } } | undefined) {
  let proveedor: { contenido(v: string): Vista } | null = null;
  const vr = { iconos() {}, nota() {}, relojEstado() {}, onPulsa() {}, onReloj() {}, menu: { cerrar() {} }, exit: async () => {}, menuProveedor: (p: typeof proveedor) => { proveedor = p; } };
  const n = { ajustes: { lista: () => [], set() {} }, inventario: inv && { resumen: () => ({ objetos: inv.lista().length, portados: inv.lista().filter((x) => x.portado).length, prestigio: 0 }), ...inv } };
  montarMenuVR({ vr: vr as never, n: () => n, ciudadUrl: null, linea: () => "", retrato: () => null, puedeConstruir: () => false, nombre: () => "Tú" } as never);
  return { bolsa: () => proveedor!.contenido("bolsa") };
}

test("the watch lists the Bag as its third panel section, with its backpack icon", () => {
  assert.equal(SECCIONES.indexOf("bolsa" as never), 2, "gente is second, bolsa third");
  assert.equal(nombreDe("bolsa"), "Mochila");
  assert.equal(iconoDe("bolsa"), "backpack");
  assert.equal(SECCIONES.filter((s) => s === ("bolsa" as never)).length, 1, "one Bag, not two");
});

test("a catch from the pond is a row of the Bag view, with the fish icon, read from the page's own inventory", () => {
  const lista: Obj[] = [{ nombre: "Caña de pescar", n: 1, portado: true, tipo: "arma" }];
  const m = menuConBolsa({ lista: () => lista });
  assert.deepEqual(m.bolsa().filas.map((f) => f.texto), ["Caña de pescar"]);
  lista.push({ nombre: "Trucha", n: 2, portado: false, tipo: "captura" }); // fishing finished: the same list grows, the view is rebuilt on each open
  const v = m.bolsa();
  assert.equal(v.tipo, "lista");
  assert.equal(v.titulo, nombreDe("bolsa"));
  const pez = v.filas.find((f) => f.texto === "Trucha × 2");
  assert.ok(pez, "the catch shows its species and count");
  assert.equal(pez.icono, "fish");
  assert.match(pez.detalle ?? "", /^(Stored|Guardado)$/);
  assert.equal(v.filas.length, lista.length, "one row per inventory entry: nothing duplicated, nothing added");
});

test("a server without inventory says so and offers no second list", () => {
  const v = menuConBolsa(undefined).bolsa();
  assert.match(v.vacio ?? "", /^(This server keeps no inventory\.|Este servidor no lleva inventario\.)$/);
  assert.deepEqual(v.filas, []);
});

test("the way back to the pond needs no keyboard: «Cerrar» is a big enough button inside the panel", () => {
  const c = cajaCerrar();
  assert.ok(c.w >= BOTON_MIN && c.h >= BOTON_MIN, `close button ${c.w}×${c.h} px, minimum ${BOTON_MIN}`);
  assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= LIENZO.w && c.y + c.h <= LIENZO.h, "inside the canvas");
});

test("many catches: the view hands over all rows and the panel pages them (a catch is never silently cut)", () => {
  const lista: Obj[] = Array.from({ length: 30 }, (_, i) => ({ nombre: `Pez ${i}`, n: 1, portado: false, tipo: "captura" }));
  const v = menuConBolsa({ lista: () => lista }).bolsa();
  assert.equal(v.filas.length, 30);
  assert.ok(filasCaben(0, true) < 30 && CONTENIDO.h > 0, "more rows than fit one page: the pager row exists for them");
});
