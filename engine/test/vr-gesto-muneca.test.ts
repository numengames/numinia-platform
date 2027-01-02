// «Walking with hands in VR» (Point / Row) from the wrist menu, without leaving VR: the row, its two buttons over the real settings
// registry, and that whoever presses nothing keeps Point and every row that was already there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AJUSTES_VR, montarMenuVR } from "../apps/plaza/xr-menu.ts";
import { AJUSTES_MOTOR, crearAjustes, crearCapacidades, leerNavegador } from "../packages/client/src/ajustes.ts";

type Fila = { texto: string; detalle?: string; botones?: { accion: () => void }[] };
function menu() {
  const caps = leerNavegador({ navigator: { maxTouchPoints: 0, deviceMemory: 8, hardwareConcurrency: 8, getGamepads: () => [] }, matchMedia: () => ({ matches: false }), devicePixelRatio: 1 } as never);
  const a = crearAjustes({ capacidades: crearCapacidades({ ...caps, xrVr: true }) });
  assert.deepEqual(a.declarar(AJUSTES_MOTOR), []);
  const aplicados: unknown[] = []; a.alAplicar("controles.gestoAndarVR", (v) => { aplicados.push(v); });
  const vr = { iconos() {}, nota() {}, relojEstado() {}, onPulsa() {}, onReloj() {}, menu: { cerrar() {} }, exit: async () => {}, menuProveedor() {} };
  const m = montarMenuVR({ vr: vr as never, n: () => ({ ajustes: a }), ciudadUrl: null, linea: () => "", retrato: () => null, puedeConstruir: () => false, nombre: () => "t" } as never);
  const filas = () => (m.contenido("ajustes") as unknown as { filas: Fila[] }).filas;
  const gesto = () => { const f = filas().filter((x) => /^(Walking with hands in VR|Andar con las manos en VR)$/.test(x.texto)); assert.equal(f.length, 1, "one row, once"); return f[0]!; };
  return { a, filas, gesto, aplicados };
}

test("untouched: Point is still the gesture, and drawing the menu changes no setting", () => {
  const { a, filas, gesto } = menu();
  const antes = JSON.stringify(a.lista().map((x) => [x.id, x.valor, x.elegido]));
  filas(); assert.match(gesto().detalle ?? "", /^(Point|Apuntar)/);
  assert.equal(a.get("controles.gestoAndarVR"), "apuntar");
  assert.equal(JSON.stringify(a.lista().map((x) => [x.id, x.valor, x.elegido])), antes);
});

test("the rows that were there are all there, in the same order", () => {
  const DE_SIEMPRE: readonly string[] = ["controles.modoMovimientoVR", "controles.vrManoMenu", "controles.giroVR", "controles.velocidadVR", "controles.confortVR", "controles.sentadoVR", "controles.alturaSentadoVR", "controles.alturaVR"];
  assert.deepEqual(AJUSTES_VR.filter((id) => DE_SIEMPRE.includes(id)), DE_SIEMPRE);
  assert.equal(new Set(AJUSTES_VR).size, AJUSTES_VR.length, "no row twice");
});

test("the two buttons walk through Point, Row and Swing arms in both directions, the row says the new one and the view is told at once", () => {
  const { a, gesto, aplicados } = menu();
  const DICE: Record<string, RegExp> = { apuntar: /^(Point|Apuntar)/, remar: /^(Row|Remar)/, brazos: /^(Swing|Mover los brazos)/ };
  const orden = ["brazos", "remar", "apuntar", "remar", "brazos", "apuntar"]; // three times back, three times forward
  orden.forEach((v, i) => {
    gesto().botones![i < 3 ? 0 : 1]!.accion();
    assert.equal(a.get("controles.gestoAndarVR"), v); assert.match(gesto().detalle ?? "", DICE[v]);
  });
  assert.deepEqual(aplicados.slice(-6), orden);
});
