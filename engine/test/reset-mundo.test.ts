// «Restaurar el mundo»: asking and cancelling emit nothing and mutate nothing; only a confirmation sends the three commands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearReset, textoConfirmacion } from "../apps/plaza/reset-mundo-logica.ts";
import { fijarIdioma, idiomaActivo, tx } from "../packages/feature/src/idioma.ts";

function montar(natu = true, base: { ok: false; why: string } | { ok: true } = { ok: true }) {
  const llamadas: string[] = [];
  let nat = natu;
  const reset = crearReset({
    naturalezaActiva: () => nat,
    apagarNaturaleza: () => { llamadas.push("natu"); nat = false; },
    restaurarBase: () => { llamadas.push("base"); return base; },
    reiniciarObjetos: () => { llamadas.push("objetos"); return { ok: true }; },
    vaciarElementos: () => { llamadas.push("elementos"); return { ok: true }; },
  }, { poner: (f) => { pendiente = f; return 1; }, quitar: () => { pendiente = null; } });
  let pendiente: (() => void) | null = null;
  return { reset, llamadas, caducar: () => pendiente?.(), hayReloj: () => pendiente !== null, naturaleza: () => nat };
}

test("asking opens the question and sends nothing", () => {
  const m = montar();
  m.reset.pedir();
  assert.equal(m.reset.preguntando(), true);
  assert.deepEqual(m.llamadas, []);
  assert.equal(m.naturaleza(), true);
});

test("cancelling sends nothing and mutates nothing; a later stray confirm does nothing", () => {
  const m = montar();
  m.reset.pedir(); m.reset.cancelar();
  assert.equal(m.reset.preguntando(), false);
  assert.deepEqual(m.reset.confirmar(), { hecho: false, fallos: [] });
  assert.deepEqual(m.llamadas, []);
  assert.equal(m.naturaleza(), true);
});

test("letting the question expire cancels it without emitting", () => {
  const m = montar();
  m.reset.pedir(); m.caducar();
  assert.equal(m.reset.preguntando(), false);
  assert.deepEqual(m.reset.confirmar(), { hecho: false, fallos: [] });
  assert.deepEqual(m.llamadas, []);
});

test("confirm without asking first does nothing", () => {
  const m = montar();
  assert.deepEqual(m.reset.confirmar(), { hecho: false, fallos: [] });
  assert.deepEqual(m.llamadas, []);
});

test("confirming emits once, in order, and cannot be replayed", () => {
  const m = montar();
  m.reset.pedir();
  assert.deepEqual(m.reset.confirmar(), { hecho: true, fallos: [] });
  assert.deepEqual(m.llamadas, ["natu", "base", "objetos", "elementos"]);
  assert.equal(m.hayReloj(), false);
  assert.deepEqual(m.reset.confirmar(), { hecho: false, fallos: [] });
  assert.equal(m.llamadas.length, 4);
});

test("nature already off is not switched again; server failures are reported", () => {
  const m = montar(false, { ok: false, why: "sin permiso" });
  m.reset.pedir();
  assert.deepEqual(m.reset.confirmar(), { hecho: true, fallos: ["sin permiso"] });
  assert.deepEqual(m.llamadas, ["base", "objetos", "elementos"]);
});

test("the warning says exactly what is lost and what stays, in both languages", () => {
  const en = textoConfirmacion((e) => e), es = textoConfirmacion((_, s) => s);
  for (const k of ["ALL built objects", "pinned", "elements", "nature off", "default seed", "logo", "not touched", "cannot be undone"]) assert.ok(en.includes(k), k);
  for (const k of ["TODOS los objetos", "fijados", "elementos", "naturaleza", "semilla por defecto", "logo", "no se tocan", "No se puede deshacer"]) assert.ok(es.includes(k), k);
});

test("the warning goes through the real tx(): it follows the active language", () => {
  const antes = idiomaActivo();
  try {
    fijarIdioma("en"); assert.equal(textoConfirmacion(tx), textoConfirmacion((e) => e));
    fijarIdioma("es"); assert.equal(textoConfirmacion(tx), textoConfirmacion((_, s) => s));
  } finally { fijarIdioma(antes); }
});

test("entorno.ts routes the three buttons through the logic and emits only from «Yes»", () => {
  const src = readFileSync(new URL("../apps/plaza/entorno.ts", import.meta.url), "utf8");
  assert.match(src, /restaurarBoton\.addEventListener\("click", \(\) => \{ reset\.pedir\(\)/);
  assert.match(src, /const dejar = \(\) => \{ cerrarConfirmar\(\)/); assert.match(src, /no\.addEventListener\("click", dejar\)/);
  assert.equal((src.match(/base\?\.restaurar\(\)/g) ?? []).length, 1);
  assert.equal((src.match(/objetos\?\.reiniciar\(\)/g) ?? []).length, 1);
  assert.equal((src.match(/elem\.vaciar\?\.\(\)/g) ?? []).length, 1);
  const dentro = src.slice(src.indexOf("crearReset({"), src.indexOf("const cerrarConfirmar"));
  assert.ok(dentro.includes("base?.restaurar()") && dentro.includes("objetos?.reiniciar()") && dentro.includes("elem.vaciar?.()"));
});
