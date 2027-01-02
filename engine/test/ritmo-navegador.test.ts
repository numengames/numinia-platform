// FPS1: the frame pacing verdict (pure rule over fake intervals), the raw probe, and the pulse shape the server keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { medirIntervalos, veredictoRitmo, sondearRitmo, tasaCercana, MUESTRA_CUADROS, type Entrada } from "../packages/render/src/ritmo-navegador.ts";
import { ritmoParaPulso, textoEntorno } from "../apps/plaza/ritmo-pagina.ts";
import { limpiar, SHAPES } from "../packages/server/src/sesiones.ts";
import { encodeReport } from "../packages/net/src/index.ts";
import { textoMedidor } from "../apps/plaza/medidor-ui.ts";

const fijo = (ms: number, n = 120): number[] => Array.from({ length: n }, () => ms);
const base = (o: Partial<Entrada>): Entrada => ({ medida: medirIntervalos(fijo(33.3)), objetivoFps: 120, costeMs: 2.7, motorFps: 0, visible: true, hzPantalla: null, ...o });

test("medirIntervalos: median fps and percentiles; too few or bad intervals say nothing", () => {
  const m = medirIntervalos([...fijo(33.3, 118), 90, 120])!;
  assert.equal(m.n, 120); assert.equal(m.fps, 30); assert.equal(m.p50, 33.3); assert.equal(m.peor, 120); assert.equal(m.min, 33.3);
  assert.equal(medirIntervalos(fijo(16.7, 5)), null);
  assert.equal(medirIntervalos([NaN, -1, 0, ...fijo(10, 8)]), null);
});

test("the tester's case: browser at 30 fps, engine asks 120, draw 2.7 ms → the cap is outside the engine (rule 6)", () => {
  const v = veredictoRitmo(base({}));
  assert.equal(v.causa, "pantalla-o-gpu"); assert.equal(v.regla, "6");
  assert.match(v.texto, /entrega 30 cuadros\/s \(pantalla \?\); el motor pide 120; el dibujo cuesta 2\.7 ms/);
  assert.match(v.texto, /cadencia fija de 30/);
});

test("verdict rules in order: no data, hidden, fine, engine rests, CPU-bound, irregular", () => {
  assert.equal(veredictoRitmo(base({ medida: null })).causa, "sin-datos");
  assert.equal(veredictoRitmo(base({ visible: false })).causa, "oculta");
  const bien = veredictoRitmo(base({ medida: medirIntervalos(fijo(8.4)), motorFps: 118 }));
  assert.equal(bien.causa, "ok");
  const reposo = veredictoRitmo(base({ medida: medirIntervalos(fijo(8.4)), motorFps: 20 }));
  assert.equal(reposo.causa, "motor"); assert.equal(reposo.regla, "3");
  const cpu = veredictoRitmo(base({ medida: medirIntervalos(fijo(33.3)), costeMs: 30, motorFps: 30 }));
  assert.equal(cpu.causa, "cpu");
  const irregular = veredictoRitmo(base({ medida: medirIntervalos([...fijo(16.7, 100), ...fijo(70, 20)]) }));
  assert.equal(irregular.causa, "irregular");
});

test("a 60 fps browser against a 60 fps ask is fine; a screen hint is shown", () => {
  const v = veredictoRitmo(base({ medida: medirIntervalos(fijo(16.7)), objetivoFps: 60, hzPantalla: 144 }));
  assert.equal(v.causa, "ok"); assert.match(v.texto, /pantalla ~144 Hz/);
  assert.equal(tasaCercana(29), 30); assert.equal(tasaCercana(118), 120);
});

test("sondearRitmo reads 120 intervals from the page's rAF and nothing else; hidden mid-probe gives null", async () => {
  let t = 0, llamadas = 0;
  const raf = (f: (t: number) => void): number => { llamadas++; t += 33.3; queueMicrotask(() => f(t)); return llamadas; };
  const v = await sondearRitmo({ raf, visible: () => true });
  assert.equal(v!.length, MUESTRA_CUADROS); assert.equal(llamadas, MUESTRA_CUADROS + 1);
  assert.ok(v!.every((x) => Math.abs(x - 33.3) < 1e-6));
  let n = 0;
  const oculto = await sondearRitmo({ raf, visible: () => ++n < 10 });
  assert.equal(oculto, null);
});

test("the pulse carries the verdict, survives the server's shape and a pulse stays under REPORT_MAX", () => {
  const v = veredictoRitmo(base({ hzPantalla: 60 }));
  const l = { medida: medirIntervalos(fijo(33.3)), entorno: { visible: true, enIframe: true, dpr: 1.25, lienzoPx: [2560, 1440] as [number, number], hzPantalla: 60, menosMovimiento: true, actualizacionLenta: false, videoCuadro: true } };
  const extra = ritmoParaPulso(l, v);
  assert.equal(textoEntorno(l.entorno), "iframe dpr1.25 2560x1440 rm rvfc");
  assert.deepEqual(ritmoParaPulso(null, v), {});
  const pulso = { k: "pulso", modo: "plano", cuadros: 300, cuadroMs: { p50: 33.3, p99: 40.1, peor: 55.2 }, perdidos: 3, objetivoFps: 120, hzXR: 0, costeMs: { p50: 2.7, p99: 5.1, peor: 9.9 }, escala: 1, modoBateria: false, rttMs: 12, correcciones: 0, visibles: 4, oculta: false, errores: 0, memoriaMB: 410, dc: { p50: 120, peor: 150 }, kTri: { p50: 300.5, peor: 410.2 }, programas: 40, programasNuevos: 0, compilesTardios: 0, cambiosRes: 0, ratio: 1, loaf: { n: 1, bloqMs: 120, peorMs: 120 }, qa: "movimiento,graficos", ...extra };
  const limpio = limpiar(SHAPES.pulso, pulso);
  const r = limpio.ritmo as Record<string, unknown>;
  assert.equal(r.causa, "pantalla-o-gpu"); assert.equal(r.regla, "6"); assert.equal(r.fps, 30);
  assert.equal(r.texto, v.texto, "the whole sentence is kept, not cut at the short-text limit");
  assert.equal(limpio.ritmoEntorno, "iframe dpr1.25 2560x1440 rm rvfc");
  assert.ok(encodeReport(pulso) !== null, "the pulse with the verdict still fits a report");
});

test("the meter overlay shows the verdict under its line on a wide screen, not on a narrow one", () => {
  const a = textoMedidor("30 fps", ["censo"], { reposo: false, topeFps: 120, estrecho: false, ritmo: "el navegador entrega 30" });
  assert.deepEqual(a.split("\n"), ["30 fps", "el navegador entrega 30", "censo"]);
  assert.equal(textoMedidor("30 fps", ["censo"], { reposo: false, topeFps: 120, estrecho: true, ritmo: "x" }), "30 fps");
});
