// t_f182d5c2 · la tabla de sonidos PROPIA del mundo (entorno/sonidos.json): el servidor la lee junto al catálogo de la casa,
// el fichero de cada sonido es datos/activos/<sha256>.opus, y el móvil tiene su tope (6 voces, efectos ≤ 450 kB).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { VOCES_MAX } from "../packages/render/src/audio/voces.ts";
import { leerTabla } from "../packages/render/src/audio/sonidos.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { crearCliente as clienteSonido } from "../features/sonido/client.ts";
import { EFECTO_MAX_BYTES, ESQUEMA_SONIDOS_MUNDO, leerSonidosMundo, SONIDOS_MUNDO_MAX } from "../features/sonido/mundo.ts";
import { crearSonido, leerCatalogo, sumarSonidosMundo, tablaDePagina } from "../features/sonido/server.ts";
import type { Suena } from "../features/sonido/server.ts";
import catalogo from "../features/sonido/catalogo.json" with { type: "json" };

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const VISTA = { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) };
const SHA = "a".repeat(64), SHA2 = "b".repeat(64), M4A = "c".repeat(64);
const fila = (o: Record<string, unknown> = {}) => ({
  id: "pagina", bus: "efectos", prioridad: 40, cooldown_ms: 200, texto: "Se pasa una página",
  procedencia: { licencia: "CC0-1.0", autor: "Numinia", fuente: "tools/sonidos-procedurales.ts" },
  sha256: SHA, bytes: 12_000, ...o,
});
const tabla = (...filas: unknown[]) => ({ schema: ESQUEMA_SONIDOS_MUNDO, sonidos: filas });

test("tabla del mundo: cada fila lleva id, bus, prioridad, cooldown, texto accesible y procedencia; sin fichero = nada", () => {
  assert.equal(leerSonidosMundo(undefined), null, "un mundo sin sonidos.json suena como siempre");
  const l = leerSonidosMundo(tabla(fila()))!;
  assert.deepEqual(l.problemas, []);
  assert.deepEqual(l.sonidos[0], { id: "pagina", bus: "efectos", prioridad: 40, cooldown_ms: 200, texto: "Se pasa una página", bucle: false, duracion_s: 0, procedencia: { licencia: "CC0-1.0", autor: "Numinia", fuente: "tools/sonidos-procedurales.ts" }, sha256: SHA, bytes: 12_000, respaldo_sha256: "" });
});

test("tabla del mundo: cada fila mala se queda fuera con su motivo y las demás suenan", () => {
  const casos: [Record<string, unknown>, RegExp][] = [
    [{ id: "Mal Id" }, /id: minúsculas/],
    [{ bus: "master" }, /bus debe ser/],
    [{ bus: "nope" }, /bus debe ser/],
    [{ prioridad: 101 }, /prioridad/],
    [{ cooldown_ms: 99_999 }, /cooldown_ms/],
    [{ texto: "  " }, /falta «texto»/],
    [{ procedencia: { licencia: "CC-BY-4.0", autor: "x", fuente: "y" } }, /solo entra CC0-1.0/],
    [{ procedencia: { licencia: "CC0-1.0", autor: "", fuente: "y" } }, /falta «autor» o «fuente»/],
    [{ sha256: "xyz" }, /sha256/],
    [{ bytes: EFECTO_MAX_BYTES + 1 }, /450 kB/],
    [{ bytes: 0 }, /bytes/],
    [{ respaldo_sha256: "zz" }, /respaldo_sha256/],
  ];
  for (const [mala, re] of casos) {
    const l = leerSonidosMundo(tabla(fila({ id: "bueno", sha256: SHA2 }), fila(mala)))!;
    assert.deepEqual(l.sonidos.map((s) => s.id), ["bueno"], JSON.stringify(mala));
    assert.ok(l.problemas.some((p) => re.test(p)), `${JSON.stringify(mala)} → ${l.problemas.join(" | ")}`);
  }
  assert.ok(leerSonidosMundo(tabla(fila(), fila()))!.problemas.some((p) => /id repetido/.test(p)));
  assert.ok(leerSonidosMundo({ schema: "otro", sonidos: [] })!.problemas.some((p) => /schema/.test(p)));
  assert.ok(leerSonidosMundo([])!.problemas.length > 0, "no es un objeto");
  const muchas = Array.from({ length: SONIDOS_MUNDO_MAX + 3 }, (_, i) => fila({ id: `s${i}` }));
  const l = leerSonidosMundo(tabla(...muchas))!;
  assert.equal(l.sonidos.length, SONIDOS_MUNDO_MAX);
  assert.equal(l.problemas.filter((p) => /como mucho/.test(p)).length, 1, "se dice una sola vez");
});

test("se suma al catálogo de la casa: el fichero es datos/activos/<sha256>.opus y la tabla de la página lo pide a /a/", () => {
  const c = leerCatalogo(catalogo), casa = c.sonidos.size;
  const hay = (h: string, ext: string) => (ext === "opus" && (h === SHA || h === SHA2)) || (ext === "m4a" && h === M4A);
  const av = sumarSonidosMundo(c, leerSonidosMundo(tabla(fila(), fila({ id: "libro", sha256: SHA2, respaldo_sha256: M4A }))), hay);
  assert.deepEqual(av, []);
  assert.equal(c.sonidos.size, casa + 2, "los de la casa siguen y suman los del mundo");
  assert.equal(c.sonidos.get("pagina")!.variantes[0].fichero, `datos/activos/${SHA}.opus`);
  const p = tablaDePagina(c).sonidos as Record<string, { texto: string; variantes: { url: string; respaldo: string; peso: number }[] }>;
  assert.deepEqual(p.pagina.variantes, [{ url: `/a/${SHA}.opus`, respaldo: `/a/${SHA}.opus`, peso: 1 }], "sin .m4a, el respaldo es el propio .opus");
  assert.equal(p.libro.variantes[0].respaldo, `/a/${M4A}.m4a`);
  assert.equal(p.pagina.texto, "Se pasa una página");
  assert.ok(p["ui-aviso"], "el catálogo de la casa no cambia");
  const leida = leerTabla(tablaDePagina(c))!; // la página lee esa tabla igual que la de la casa
  assert.equal(leida.sonidos.pagina.fuente, "fichero");
  assert.equal(leida.sonidos.pagina.prioridad, 40);
});

test("fichero ausente, demasiado pesado o id de la casa: ese sonido no suena, el resto sí", () => {
  const c = leerCatalogo(catalogo);
  const l = leerSonidosMundo(tabla(fila({ id: "falta", sha256: "d".repeat(64) }), fila({ id: "gordo", sha256: SHA2 }), fila({ id: "ui-aviso", sha256: SHA }), fila()))!;
  const av = sumarSonidosMundo(c, l, (h) => h !== "d".repeat(64), (h) => (h === SHA2 ? EFECTO_MAX_BYTES + 5_000 : 1_000));
  assert.ok(av.some((p) => /«falta» .*no hay ningún/.test(p)), av.join(" | "));
  assert.ok(av.some((p) => /«gordo» .*pesa/.test(p)), av.join(" | "));
  assert.ok(av.some((p) => /«ui-aviso» .*ya es de la casa/.test(p)), av.join(" | "));
  assert.ok(c.sonidos.has("pagina") && !c.sonidos.has("falta") && !c.sonidos.has("gordo"));
  assert.notEqual(c.sonidos.get("ui-aviso")!.lote, "mundo", "el de la casa no se pisa");
  assert.equal(c.sonidos.get("pagina")!.variantes[0].bytes, 1_000, "manda el tamaño real del fichero, no el declarado");
});

test("de punta a punta: conMundo lee entorno/sonidos.json y el servidor mira el disco: el pesado se queda fuera con aviso en el registro", () => {
  const archivos = new Map<string, unknown>([["sonidos.json", tabla(fila(), fila({ id: "gordo", sha256: SHA2 }))]]);
  const log: string[] = [];
  const lista = conMundo(funciones, (f) => archivos.get(f), (l) => log.push(l));
  const inst = new Instance({
    seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: sign, features: lista,
    activo: (h, ext) => ext === "opus" && (h === SHA || h === SHA2),
    tamano: (h) => (h === SHA2 ? EFECTO_MAX_BYTES * 2 : 9_000),
  });
  void inst;
  assert.ok(log.some((l) => /«gordo» \(mundo\): el fichero pesa/.test(l)), log.join(" | ").slice(-600));
  assert.ok(!log.some((l) => /«pagina» \(mundo\)/.test(l)), "el bueno entra sin avisos");
});

test("el sonido del mundo suena por el mismo evento `suena`, con su texto accesible", () => {
  let suena!: Suena;
  const mundo = leerSonidosMundo(tabla(fila()));
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, identitySign: sign, activo: (h, e) => h === SHA && e === "opus", tamano: () => 5_000, features: [crearSonido({ mundo, alArrancar: (f) => { suena = f; } })] });
  const t = inst.join(0), c = clienteSonido();
  const s = new ClientSession(t, { identity: keeper(), features: [c.part], view: VISTA });
  const pump = () => { for (let i = 0; i < 3; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  assert.equal(suena("pagina"), true);
  assert.equal(suena("no-existe"), false);
  pump();
  assert.equal(c.estado.ultimo?.id, "pagina");
  assert.equal(c.estado.ultimo?.texto, "Se pasa una página");
  void s;
});

test("tope de móvil: como mucho 8 voces en C y D, y 450 kB por efecto, escritos en limits.json", () => {
  assert.ok(VOCES_MAX.C <= 8 && VOCES_MAX.D <= 8, "móvil: 8 voces como mucho");
  assert.equal(EFECTO_MAX_BYTES, 450_000);
  const limites = JSON.parse(readFileSync(new URL("../limits.json", import.meta.url), "utf8")).limits as { key: string; value: unknown; state: string }[];
  const f = limites.find((l) => l.key === "sonido_efecto_max_bytes");
  assert.equal(f?.value, EFECTO_MAX_BYTES);
  assert.equal(f?.state, "config");
});
