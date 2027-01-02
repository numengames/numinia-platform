import { test } from "node:test";
import assert from "node:assert/strict";
import { exportar, exportarTexto, leer, aplicar, ESQUEMA_FICHERO, VERSION_FICHERO, FICHERO_BYTES_MAX, PARTES } from "../packages/client/src/ajustes-fichero.ts";
import type { AjustesJugador } from "../packages/client/src/ajustes-fichero.ts";

const mios = (): AjustesJugador => ({
  voz: { volumen: 70, idioma: "es" },
  teclas: { saltar: "Space", correr: "ShiftLeft" },
  barras: { uno: ["saltar", null, "correr"] },
  colocacion: { movil: { barra1: { x: 0, y: 90 } }, escritorio: { barra1: { x: 10, y: 80 } } },
  otra: { x: 1 },
});

test("round trip: export then read gives the same parts", () => {
  const t = exportarTexto(PARTES, mios());
  const l = leer(t);
  assert.equal(l.ok, true);
  assert.deepEqual(l.errores, []);
  assert.deepEqual(l.partes.sort(), [...PARTES].sort());
  assert.deepEqual(l.fichero!.partes.voz, mios().voz);
  assert.deepEqual(l.fichero!.partes.colocacion, mios().colocacion);
  assert.equal(l.fichero!.schema, ESQUEMA_FICHERO);
  assert.equal(l.fichero!.version, VERSION_FICHERO);
});

test("export only the chosen parts; unknown part names are left out", () => {
  const f = exportar(["voz", "nada"], mios());
  assert.deepEqual(Object.keys(f.partes), ["voz"]);
});

test("partial import leaves the voice (and everything else) intact", () => {
  const otro = leer(exportarTexto(["barras", "voz"], { voz: { volumen: 5 }, barras: { uno: ["pescar"] } }));
  const nuevo = aplicar(otro, ["barras"], mios());
  assert.deepEqual(nuevo.barras, { uno: ["pescar"] });
  assert.deepEqual(nuevo.voz, mios().voz);
  assert.deepEqual(nuevo.teclas, mios().teclas);
  assert.deepEqual(nuevo.otra, { x: 1 });
});

test("aplicar does not mutate the current settings and ignores parts the file lacks", () => {
  const actual = mios();
  const antes = JSON.stringify(actual);
  const nuevo = aplicar(leer(exportarTexto(["voz"], { voz: { volumen: 1 } })), ["voz", "teclas"], actual);
  assert.equal(JSON.stringify(actual), antes);
  assert.deepEqual(nuevo.teclas, actual.teclas);
  assert.deepEqual(nuevo.voz, { volumen: 1 });
});

test("placement is kept per device class; an unknown class is flagged with its path", () => {
  const t = JSON.stringify({ schema: ESQUEMA_FICHERO, version: 1, partes: { colocacion: { reloj: { a: 1 } }, voz: { v: 1 } } });
  const l = leer(t);
  assert.ok(l.errores.some((e) => e.ruta === "partes.colocacion.reloj"));
  assert.deepEqual(l.partes, ["voz"]);
  assert.equal(exportar(["colocacion"], { colocacion: { movil: { a: 1 }, reloj: { a: 2 } } }).partes.colocacion && Object.keys(exportar(["colocacion"], { colocacion: { movil: { a: 1 }, reloj: { a: 2 } } }).partes.colocacion as object).join(), "movil");
});

test("unknown part is kept in the list of unknowns and flagged, not applied", () => {
  const l = leer(JSON.stringify({ schema: ESQUEMA_FICHERO, version: 1, partes: { voz: { a: 1 }, futuro: { b: 2 } } }));
  assert.deepEqual(l.desconocidas, ["futuro"]);
  assert.ok(l.errores.some((e) => e.ruta === "partes.futuro"));
  assert.deepEqual(aplicar(l, ["futuro", "voz"], {}), { voz: { a: 1 } });
});

test("corrupt JSON, not an object, wrong schema: refused with a clear error", () => {
  for (const t of ["{no json", "[1]", "42", JSON.stringify({ schema: "x", version: 1, partes: {} })]) {
    const l = leer(t);
    assert.equal(l.ok, false, t);
    assert.ok(l.errores.length >= 1 && l.errores[0].ruta.length > 0);
  }
  assert.equal(leer(undefined).ok, false);
});

test("a newer version is refused and says so", () => {
  const l = leer(JSON.stringify({ schema: ESQUEMA_FICHERO, version: VERSION_FICHERO + 1, partes: { voz: {} } }));
  assert.equal(l.ok, false);
  assert.equal(l.errores[0].ruta, "version");
  assert.match(l.errores[0].mensaje, /newer/);
  assert.equal(leer(JSON.stringify({ schema: ESQUEMA_FICHERO, version: "1", partes: {} })).errores[0].ruta, "version");
});

test("a file over 64 kB is refused before parsing", () => {
  const grande = JSON.stringify({ schema: ESQUEMA_FICHERO, version: 1, partes: { voz: { relleno: "a".repeat(FICHERO_BYTES_MAX) } } });
  const l = leer(grande);
  assert.equal(l.ok, false);
  assert.match(l.errores[0].mensaje, /64 kB/);
});

test("secrets never leave and never come in", () => {
  const con = { voz: { volumen: 1, apiToken: "abc", nested: { password: "x", ok: 2 } }, teclas: { saltar: "Space" } };
  const t = exportarTexto(PARTES, con);
  assert.ok(!/abc|password|apiToken/i.test(t));
  assert.ok(t.includes("Space"), "key bindings are not secrets");
  const dentro = JSON.stringify({ schema: ESQUEMA_FICHERO, version: 1, partes: { voz: { sessionId: "zzz", volumen: 3 } } });
  const l = leer(dentro);
  assert.ok(l.errores.some((e) => e.ruta === "partes.voz.sessionId"));
  assert.deepEqual(l.fichero!.partes.voz, { volumen: 3 });
  assert.ok(!JSON.stringify(aplicar(l, ["voz"], {})).includes("zzz"));
});

test("a polluted __proto__ field does not reach the result", () => {
  const l = leer('{"schema":"' + ESQUEMA_FICHERO + '","version":1,"partes":{"voz":{"__proto__":{"x":1},"a":1}}}');
  assert.equal(({} as Record<string, unknown>).x, undefined);
  assert.deepEqual(l.fichero!.partes.voz, { a: 1 });
});
