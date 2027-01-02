// The wheel and painting are optional at boot: main.ts mounts their façades, and each façade loads the real piece.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { montarPintarPuerta } from "../apps/plaza/pintar-puerta.ts";
import { montarRuedaPuerta } from "../apps/plaza/rueda-puerta.ts";
import { crearTeclado } from "../apps/plaza/teclado.ts";

const leer = (f: string): string => readFileSync(new URL(`../apps/plaza/${f}`, import.meta.url), "utf8");
const turno = () => new Promise((r) => setTimeout(r, 10));

// The façade on a fake page: a keyboard, a pad whose Y we hold, and a chunk we land or fail by hand.
function pagina() {
  const ventana = new Map<string, Set<(e: unknown) => void>>();
  const teclado = crearTeclado({
    addEventListener: (t, f) => { if (!ventana.has(t)) ventana.set(t, new Set()); ventana.get(t)!.add(f as never); },
    removeEventListener: (t, f) => { ventana.get(t)?.delete(f as never); },
  });
  const tecla = (t: "keydown" | "keyup") => { for (const f of [...(ventana.get(t) ?? [])]) f({ code: "KeyG", stopImmediatePropagation() {}, preventDefault() {} }); };
  let y = false, muestra = () => {}, raton = (_: unknown) => {};
  const pads = () => [{ connected: true, buttons: [0, 1, 2, 3].map((i) => ({ pressed: i === 3 && y })) }];
  const env = { teclado, alMuestrear: (f: () => void) => { muestra = f; }, mandos: pads, leerPads: pads, oir: (_: string, f: (e: unknown) => void) => { raton = f; } };
  const hechos: string[] = [], avisos: string[] = [], montadas: { pulsado: any; abiertas: number }[] = [];
  let cargas = 0, resolver = (_: boolean) => {}, libre = true;
  const montar = (o: any) => { const m = { pulsado: o.pulsado, abiertas: 0 }; montadas.push(m); return { abrir: () => { m.abiertas++; }, cerrar() {}, descartar() {} }; };
  const cargar = () => { cargas++; return new Promise<unknown>((ok, no) => { resolver = (bien) => (bien ? ok(montar) : no(new Error("offline"))); }); };
  const gestos = { abrirRueda: null as null | (() => void), hacer: (id: string) => { hechos.push(id); return { ok: true }; } };
  const rueda = montarRuedaPuerta({ gestos, puede: () => libre, aviso: (t: string) => { avisos.push(t); } } as never, cargar as never, false, env as never);
  return {
    rueda, gestos, hechos, avisos, montadas, tecla,
    mando: (v: boolean) => { y = v; muestra(); },
    raton: (cx: number, cy: number) => raton({ clientX: cx, clientY: cy }),
    cerrarPuerta: () => { libre = false; rueda.descartar(); libre = true; },
    cargas: () => cargas,
    llega: async (bien = true) => { resolver(bien); await turno(); },
    /** Stands for the after-first-frame request, which no test draws: ask through the façade, then forget the open. */
    pedir: () => { rueda.abrir(); rueda.cerrar(); },
  };
}

test("G and Y held through a short wait are handed to the wheel, without asking for it early", async () => {
  const p = pagina();
  p.raton(30, 40); p.tecla("keydown"); p.mando(true);
  assert.equal(p.cargas(), 0);
  p.pedir(); p.mando(false); p.tecla("keydown"); p.mando(true);
  await p.llega();
  const { g, y, botonY } = p.montadas[0].pulsado;
  assert.deepEqual([g.x, g.y, botonY], [30, 40, true]);
  assert.ok(g.desde > 0 && y > 0);
  assert.equal(p.montadas[0].abiertas, 0); // the hold opens it, not a second «open»
  assert.deepEqual(p.hechos, []);
});

test("released or cancelled before the chunk lands: nothing opens; a tap of G waves at once", async () => {
  for (const [como, saludos] of [["released", 1], ["cancelled", 0]] as const) {
    const p = pagina();
    p.pedir(); p.tecla("keydown"); p.mando(true); p.rueda.abrir();
    if (como === "released") { p.tecla("keyup"); p.mando(false); p.rueda.cerrar(); }
    else { p.cerrarPuerta(); p.mando(true); } // a Y still down after the gate is not a new press
    await p.llega();
    assert.equal(p.hechos.length, saludos);
    assert.equal(p.montadas[0].abiertas, 0);
    assert.equal(p.montadas[0].pulsado.g, undefined);
    assert.equal(p.montadas[0].pulsado.y, 0);
  }
});

test("a failed load says so, opens nothing later, and the next press retries it", async () => {
  const p = pagina();
  p.gestos.abrirRueda!();
  await p.llega(false);
  assert.equal(p.avisos.length, 1);
  assert.equal(p.cargas(), 1);
  p.tecla("keydown");
  assert.equal(p.cargas(), 2);
  p.tecla("keyup");
  await p.llega();
  assert.deepEqual(p.hechos, ["saludar"]);
  assert.equal(p.montadas[0].abiertas, 0);
  const q = pagina();
  q.pedir(); await q.llega(false);
  q.mando(true);
  assert.equal(q.cargas(), 2);
  await q.llega();
  assert.ok(q.montadas[0].pulsado.y > 0);
});

test("the entry does not import the wheel or the brush statically", () => {
  for (const f of ["main.ts", "rueda-puerta.ts", "pintar-puerta.ts"]) assert.doesNotMatch(leer(f), /^import (?!type )[^;\n]*?from "\.\/(rueda|pintar|pincel)\.ts"/m, f);
});

test("painting before the chunk is refused with a reason, then reaches the real brush", async () => {
  const llamadas: string[] = [];
  const real = { empezar: () => { llamadas.push("empezar"); return { ok: true }; } };
  const p = montarPintarPuerta({} as never, async () => () => real as never);
  const antes = p.empezar({} as never);
  assert.equal(antes.ok, false);
  assert.ok(!antes.ok && antes.why);
  assert.equal(p.estado().pintando, false);
  await turno();
  assert.equal(p.empezar({} as never).ok, true);
  assert.deepEqual(llamadas, ["empezar"]);
});

test("a press on «Movimientos» before the chunk opens the wheel once it lands, on the same button", async () => {
  const oyentes = new Map<string, (e: unknown) => void>(), puestos: unknown[] = [];
  const boton = { setAttribute: () => {}, addEventListener: (t: string, f: (e: unknown) => void) => { oyentes.set(t, f); }, removeEventListener: (t: string) => { oyentes.delete(t); } };
  const g = globalThis as { document?: unknown }, antes = g.document;
  g.document = { documentElement: { lang: "en" }, createElement: () => boton, getElementById: () => ({ prepend: (b: unknown) => puestos.push(b) }) };
  try {
    let abiertas = 0, adoptado: unknown;
    const gestos = { abrirRueda: null as null | (() => void) };
    const nada = { teclado: { escuchar: () => () => {} }, alMuestrear: () => {}, mandos: () => [], leerPads: () => [], oir: () => {} };
    const r = montarRuedaPuerta({ gestos, puede: () => true } as never, async () => (o) => { adoptado = o.boton; return { abrir: () => { abiertas++; }, abierta: () => abiertas > 0 } as never; }, true, nada as never);
    assert.equal(r.abierta(), false);
    assert.ok(gestos.abrirRueda);
    oyentes.get("pointerdown")!({ stopPropagation: () => {}, preventDefault: () => {} });
    await turno();
    assert.equal(abiertas, 1);
    assert.equal(adoptado, boton);
    assert.equal(puestos.length, 1);
    assert.equal(oyentes.size, 0); // the façade lets go of the button
  } finally { g.document = antes; }
});
