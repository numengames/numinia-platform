import { test } from "node:test";
import assert from "node:assert/strict";
import { exportarElegidas, prepararCarga, aplicarElegidas, recoger, PARTES_PAGINA } from "../apps/plaza/ajustes-fichero-glue.ts";
import type { PuertosFichero } from "../apps/plaza/ajustes-fichero-glue.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";

function puertos(voz = 70, inicial: Record<string, string> = {}): { p: PuertosFichero; estado: () => { voz: number; teclas: Record<string, string> } } {
  let v = voz;
  const t = crearTeclas(null);
  for (const [id, c] of Object.entries(inicial)) t.asignar(id, c);
  return {
    p: {
      voz: { leer: () => v, poner: (n) => { if (n < 0 || n > 100) return { ok: false, why: "out of range" }; v = n; return { ok: true }; } },
      teclas: { suyas: () => t.suyasTodas(), restablecer: () => t.restablecer(), asignar: (id, c) => { const r = t.asignar(id, c); return r.ok ? { ok: true } : { ok: false, why: r.why }; } },
    },
    estado: () => ({ voz: v, teclas: t.suyasTodas() }),
  };
}

test("export holds only the ticked parts", () => {
  const { p } = puertos(40, { saltar: "KeyZ" });
  const r = exportarElegidas(["voz"], p);
  const f = JSON.parse(r.texto);
  assert.deepEqual(Object.keys(f.partes), ["voz"]);
  assert.equal(f.partes.voz.volumen, 40);
  assert.deepEqual(r.partes, ["voz"]);
  const dos = JSON.parse(exportarElegidas(["voz", "teclas"], p).texto);
  assert.deepEqual(Object.keys(dos.partes).sort(), ["teclas", "voz"]);
  assert.equal(dos.partes.teclas.saltar, "KeyZ");
});

test("export with nothing ticked, or only parts this page lacks, gives no file and says so", () => {
  const { p } = puertos();
  for (const e of [[], ["barras"], ["colocacion", "otra"]]) { const r = exportarElegidas(e, p); assert.equal(r.texto, ""); assert.match(r.mensaje, /Nothing exported|No se export/); }
});

test("load applies only the ticked part", () => {
  const origen = puertos(30, { saltar: "KeyZ" });
  const texto = exportarElegidas(PARTES_PAGINA, origen.p).texto;
  const destino = puertos(90);
  const prep = prepararCarga(texto);
  assert.equal(prep.ok, true);
  assert.deepEqual(prep.disponibles.sort(), ["teclas", "voz"]);
  const r = aplicarElegidas(prep, ["voz"], destino.p);
  assert.deepEqual(r.aplicadas, ["voz"]);
  assert.equal(destino.estado().voz, 30);
  assert.deepEqual(destino.estado().teclas, {}, "keys were not ticked: untouched");
  const r2 = aplicarElegidas(prep, ["teclas"], destino.p);
  assert.deepEqual(r2.aplicadas, ["teclas"]);
  assert.equal(destino.estado().teclas.saltar, "KeyZ");
  assert.equal(destino.estado().voz, 30);
});

test("the player.s own keys round trip", () => {
  const origen = puertos(50, { saltar: "KeyZ" });
  const base = JSON.parse(exportarElegidas(["teclas"], origen.p).texto);
  const r0 = recoger(origen.p);
  assert.ok(r0.teclas);
  const dest = puertos(50);
  const prep = prepararCarga(JSON.stringify(base));
  const r = aplicarElegidas(prep, ["teclas"], dest.p);
  assert.deepEqual(r.fallos, []);
  assert.deepEqual(dest.estado().teclas, origen.estado().teclas);
});

test("a bad file changes nothing and the message is clear", () => {
  const { p, estado } = puertos(65, { saltar: "KeyZ" });
  const antes = JSON.stringify(estado());
  for (const malo of ["", "{not json", "[]", JSON.stringify({ schema: "otro", version: 1, partes: {} }), JSON.stringify({ schema: "numinia-engine/ajustes-jugador@1", version: 99, partes: {} }), 42]) {
    const prep = prepararCarga(malo);
    assert.equal(prep.ok, false);
    assert.match(prep.mensaje, /cannot be loaded|No se puede cargar/);
    const r = aplicarElegidas(prep, ["voz", "teclas"], p);
    assert.deepEqual(r.aplicadas, []);
  }
  assert.equal(JSON.stringify(estado()), antes);
});

test("unknown parts are named, parts without a place here are named, secrets never apply", () => {
  const texto = JSON.stringify({ schema: "numinia-engine/ajustes-jugador@1", version: 1, partes: { voz: { volumen: 20, token: "x" }, barras: { uno: [] }, rara: { a: 1 } } });
  const prep = prepararCarga(texto);
  assert.equal(prep.ok, true);
  assert.deepEqual(prep.disponibles, ["voz"]);
  assert.deepEqual(prep.sinSitio, ["barras"]);
  assert.match(prep.mensaje, /rara/);
  assert.match(prep.mensaje, /Action bars|Barras/);
  const { p, estado } = puertos(80);
  const r = aplicarElegidas(prep, ["voz", "barras"], p);
  assert.deepEqual(r.aplicadas, ["voz"]);
  assert.equal(estado().voz, 20);
});

test("ticking nothing, or a part the file lacks, loads nothing", () => {
  const prep = prepararCarga(exportarElegidas(["voz"], puertos(10).p).texto);
  const { p, estado } = puertos(80);
  assert.deepEqual(aplicarElegidas(prep, [], p).aplicadas, []);
  assert.deepEqual(aplicarElegidas(prep, ["teclas"], p).aplicadas, []);
  assert.equal(estado().voz, 80);
});

test("a volume the setting refuses is reported, not hidden", () => {
  const texto = JSON.stringify({ schema: "numinia-engine/ajustes-jugador@1", version: 1, partes: { voz: { volumen: 400 } } });
  const { p, estado } = puertos(55);
  const r = aplicarElegidas(prepararCarga(texto), ["voz"], p);
  assert.deepEqual(r.aplicadas, []);
  assert.equal(r.fallos.length, 1);
  assert.equal(estado().voz, 55);
});

test("a swap of two keys loads (passes until nothing more moves)", () => {
  const origen = puertos(50);
  origen.p.teclas.asignar("bailar", "KeyZ");
  origen.p.teclas.asignar("gestos", "KeyH"); // gestos takes bailar's old default after bailar moved
  const texto = exportarElegidas(["teclas"], origen.p).texto;
  const dest = puertos(50);
  const r = aplicarElegidas(prepararCarga(texto), ["teclas"], dest.p);
  assert.deepEqual(r.fallos, []);
  assert.deepEqual(dest.estado().teclas, origen.estado().teclas);
});
