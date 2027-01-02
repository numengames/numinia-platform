// The wrist menu's «Movement help» (apps/plaza/xr-menu.ts): the row in Settings, the card it opens, the first-time guide on entering and
// the change from hands to controllers without restarting the session. A stub headset view: no three.js scene, no DOM, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarMenuVR } from "../apps/plaza/xr-menu.ts";
import type { EntradaVR } from "../apps/plaza/xr-mandos.ts";

type Ficha = { tipo: string; titulo: string; lineas: string[]; volver: { texto: string; accion: () => void }; pasos?: { texto: string; accion: () => void }[] };
type Lista = { tipo: string; filas: { texto: string; detalle?: string; botones?: { texto?: string; accion: () => void }[] }[] };

function montar(entrada: { v: EntradaVR }, gesto: { v: string }) {
  const notas: string[] = [], estado = { abierto: false, vista: "", pintados: 0 };
  const vr = {
    iconos() {}, relojEstado() {}, onPulsa() {}, onReloj() {}, nota: (t: string) => { notas.push(t); }, menuProveedor() {},
    menu: { get abierto() { return estado.abierto; }, ir: (v: string) => { estado.vista = v; estado.abierto = true; }, cerrar: () => { estado.abierto = false; }, pintar: () => { estado.pintados++; } },
    alternarMenu: (v?: string) => { estado.abierto = !estado.abierto; if (v) estado.vista = v; return true; },
  };
  const n = { ajustes: { get: () => gesto.v, lista: () => [], set: () => ({ ok: true }) } };
  const m = montarMenuVR({ vr: vr as never, n: () => n, ciudadUrl: null, linea: () => "", retrato: () => null, puedeConstruir: () => false, construirVR: { activo: () => false, entrar: () => ({ ok: false }), salir() {} }, nombre: () => "t", entradaVR: () => entrada.v });
  return { m, notas, estado };
}
const memoria = () => { const k = new Map<string, string>(); return { getItem: (a: string) => k.get(a) ?? null, setItem: (a: string, v: string) => { k.set(a, v); }, removeItem: (a: string) => { k.delete(a); } }; };
Object.defineProperty(globalThis, "localStorage", { value: memoria(), configurable: true, writable: true });
const ficha = (m: ReturnType<typeof montar>["m"]) => m.contenido("ajustes") as unknown as Ficha;
const lista = (m: ReturnType<typeof montar>["m"]) => m.contenido("ajustes") as unknown as Lista;
const pulsa = (b?: { accion: () => void }) => { assert.ok(b, "falta el botón"); b!.accion(); };

test("Ajustes tiene la fila «Movement help» la primera; «Ver» abre la ayuda de la entrada actual y «Volver» regresa", () => {
  const e = { v: "manos" as EntradaVR }, { m } = montar(e, { v: "apuntar" });
  const l = lista(m); assert.equal(l.tipo, "lista");
  assert.match(l.filas[0].texto, /Movement help|Ayuda de movimiento/);
  assert.match(l.filas[0].detalle ?? "", /Hands|Manos/);
  pulsa(l.filas[0].botones?.[0]);
  const f = ficha(m); assert.equal(f.tipo, "ficha"); assert.match(f.lineas.join("\n"), /pinch|pellizca/i); assert.doesNotMatch(f.lineas.join("\n"), /stick|palanca/i);
  f.volver.accion(); assert.equal(lista(m).tipo, "lista");
});

test("de manos a mandos sin reiniciar: la misma ficha abierta muestra ya la entrada nueva", () => {
  const e = { v: "manos" as EntradaVR }, g = { v: "apuntar" }, { m } = montar(e, g);
  pulsa(lista(m).filas[0].botones?.[0]);
  assert.match(ficha(m).lineas.join("\n"), /pinch|pellizca/i); assert.ok(ficha(m).pasos?.length, "con manos: ofrece «Ver guía»");
  e.v = "mandos";
  const f = ficha(m); assert.match(f.lineas.join("\n"), /stick|palanca/i); assert.doesNotMatch(f.lineas.join("\n"), /pinch|pellizca/i); assert.equal(f.pasos?.length, 0, "con mandos no se ofrece la guía de manos");
  e.v = "manos"; g.v = "remar"; assert.match(ficha(m).lineas.join("\n"), /Row|Remar/);
  assert.deepEqual(m.ayuda.lineas(), ficha(m).lineas, "el verbo sin gesto da lo mismo que la ficha");
});

test("al entrar con manos y sin haberla visto: sale sola, un paso por gesto, y Saltar no la repite", () => {
  const e = { v: "manos" as EntradaVR }, { m, notas, estado } = montar(e, { v: "apuntar" });
  assert.equal(m.ayuda.alEntrar(), true); assert.equal(estado.abierto, true); assert.equal(estado.vista, "ajustes");
  let f = ficha(m); assert.match(f.titulo, /Movement guide|Guía de movimiento/); assert.match(f.lineas[0], /(Step|Paso) 1 (of|de) 2/);
  assert.equal(m.ayuda.hecho("saltar"), false, "un salto en el paso de andar no cuenta");
  assert.equal(m.ayuda.hecho("andar"), true); f = ficha(m); assert.match(f.lineas[0], /(Step|Paso) 2 (of|de) 2/);
  assert.match(f.volver.texto, /Skip guide|Saltar guía/);
  f.volver.accion();
  assert.equal(m.ayuda.guia().activa, false); assert.ok(notas.length === 1 && /Movement help|Ayuda de movimiento/.test(notas[0]), "dice dónde se vuelve a ver");
  estado.abierto = false;
  assert.equal(m.ayuda.alEntrar(), false, "volver a entrar: no se repite"); assert.equal(estado.abierto, false);
  assert.equal(lista(m).tipo, "lista", "y Ajustes sigue siendo la lista");
});

test("con mandos al entrar no sale; consultar desde la muñeca (`abrir`) siempre funciona", () => {
  const e = { v: "mandos" as EntradaVR }, { m, estado } = montar(e, { v: "apuntar" });
  assert.equal(m.ayuda.alEntrar(), false); assert.equal(estado.abierto, false);
  assert.equal(m.ayuda.abrir(), true); assert.equal(estado.vista, "ajustes"); assert.match(ficha(m).lineas.join("\n"), /stick|palanca/i);
});

test("la guía acabada paso a paso (o con «Siguiente») se marca como vista y no vuelve", () => {
  const e = { v: "manos" as EntradaVR }, g = { v: "remar" }, { m, estado } = montar(e, g);
  (globalThis as { localStorage: { removeItem(k: string): void } }).localStorage.removeItem("numinia.vr.guia.movimiento");
  assert.equal(m.ayuda.alEntrar(), true); assert.match(ficha(m).lineas[0], /1 (of|de) 3/);
  assert.equal(m.ayuda.hecho("andar"), true); pulsa(ficha(m).pasos?.[0]); assert.match(ficha(m).lineas[0], /3 (of|de) 3/); // «Siguiente» sin hacer el gesto
  assert.equal(m.ayuda.hecho("saltar"), true); assert.equal(m.ayuda.guia().activa, false);
  estado.abierto = false; assert.equal(m.ayuda.alEntrar(), false);
});

test("`refrescar` (cambio de fuentes de entrada) repinta la ficha abierta con el dispositivo actual, sin reiniciar", () => {
  const e = { v: "manos" as EntradaVR }, { m, estado } = montar(e, { v: "apuntar" });
  assert.equal(m.ayuda.abrir(), true); assert.match(ficha(m).lineas.join("\n"), /pinch|pellizca/i);
  const antes = estado.pintados; e.v = "mandos"; m.ayuda.refrescar();
  assert.equal(estado.pintados, antes + 1, "con el menú abierto se repinta");
  assert.match(ficha(m).lineas.join("\n"), /stick|palanca/i, "y lo repintado lee el dispositivo de ahora");
  estado.abierto = false; m.ayuda.refrescar(); assert.equal(estado.pintados, antes + 1, "con el menú cerrado no pinta");
});

test("la guía abierta con manos se cierra si aparecen mandos (no se impone), sin marcarla como vista", () => {
  const e = { v: "manos" as EntradaVR }, { m } = montar(e, { v: "apuntar" });
  (globalThis as { localStorage: { removeItem(k: string): void } }).localStorage.removeItem("numinia.vr.guia.movimiento");
  assert.equal(m.ayuda.alEntrar(), true); assert.equal(m.ayuda.guia().activa, true);
  assert.equal(m.ayuda.alEntrar(), true, "una segunda llamada con la guía abierta no la reinicia");
  assert.equal(m.ayuda.hecho("andar"), true); assert.equal(m.ayuda.alEntrar(), true); assert.equal(m.ayuda.guia().paso, 1);
  e.v = "mandos"; m.ayuda.refrescar();
  assert.equal(m.ayuda.guia().activa, false); assert.equal(lista(m).tipo, "lista");
  e.v = "manos"; assert.equal(m.ayuda.alEntrar(), true, "no se marcó como vista: con manos vuelve a salir");
});
