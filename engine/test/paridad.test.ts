// A08-M2: the parity table (tools/paridad.ts) is a contract. Every action of teclas.ts has its five cells, every path it
// declares exists, every gap says why, and docs/PARIDAD.md is the table.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { APARATOS, PARIDAD, documento, type Camino, type Fila } from "../tools/paridad.ts";
import { ACCIONES, crearTeclas, type Accion } from "../apps/plaza/teclas.ts";
import { DISTRIBUCION } from "../packages/client/src/mando.ts";
import { MANDOS_VR } from "../packages/render/src/vr-mandos-tabla.ts";
import { ANOTACIONES } from "../packages/agent/src/mcp-mundo.ts";
import { NOMBRES_VERBOS } from "../packages/agent/src/verbos.ts";

const leer = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

/** Why a path does not exist, or null. */
function roto(k: Camino): string | null {
  if (!k.como.trim()) return "no dice cómo";
  if (!k.en && !k.mando && !k.vr && !k.mcp && !k.verbo) return "no apunta a nada";
  if (k.en) {
    if (!k.marca) return `${k.en} sin marca`;
    if (!existsSync(new URL(`../${k.en}`, import.meta.url))) return `no existe ${k.en}`;
    if (!leer(k.en).includes(k.marca)) return `${k.en} ya no contiene «${k.marca}»`;
  }
  if (k.mando && !Object.values(DISTRIBUCION).includes(k.mando)) return `ningún botón del mando hace «${k.mando}»`;
  if (k.vr && !MANDOS_VR.some((m) => m.id === k.vr)) return `MANDOS_VR no tiene «${k.vr}»`;
  if (k.mcp && !Object.hasOwn(ANOTACIONES, k.mcp)) return `el puente no tiene la herramienta «${k.mcp}»`;
  if (k.verbo && !NOMBRES_VERBOS.includes(k.verbo)) return `no hay verbo «${k.verbo}»`;
  return null;
}

/** Everything wrong with a table for a list of actions. Empty = sound. */
function problemas(tabla: Readonly<Record<string, Partial<Fila>>>, acciones: readonly Pick<Accion, "id">[]): string[] {
  const mal: string[] = [];
  for (const { id } of acciones) for (const p of APARATOS) {
    const x = tabla[id]?.[p];
    if (!x) mal.push(`${id}.${p}: falta la celda`);
    else if ("falta" in x) { if (!x.falta.trim()) mal.push(`${id}.${p}: hueco sin motivo`); }
    else if (!x.length) mal.push(`${id}.${p}: celda vacía`);
    else for (const k of x) { const r = roto(k); if (r) mal.push(`${id}.${p}: ${r}`); }
  }
  for (const id of Object.keys(tabla)) if (!acciones.some((a) => a.id === id)) mal.push(`${id}: no es una acción de teclas.ts`);
  return mal;
}

test("every action of teclas.ts has five cells and every declared path exists", () => {
  assert.deepEqual(problemas(PARIDAD, ACCIONES), []);
});

test("Activities starts unbound in Panels and can be assigned without taking a world key", () => {
  const keys = crearTeclas(null);
  assert.equal(keys.accion("actividades")?.grupo, "Panels");
  assert.deepEqual(keys.efectivas("actividades"), []);
  const taken = keys.asignar("actividades", "KeyP");
  assert.equal(taken.ok, false);
  assert.equal(taken.conflicto, "camara");
  assert.equal(keys.asignar("actividades", "KeyZ").ok, true);
  assert.equal(keys.es({ code: "KeyZ" }, "actividades"), true);
  keys.limpiar("actividades");
  assert.equal(keys.es({ code: "KeyZ" }, "actividades"), false);
});

test("touch uses the index buttons and the same permission gate and dialog as the keyboard", async (t) => {
  const { ENTRADAS, disponible, abrirEntrada } = await import("../apps/plaza/indice-juego.ts");
  const director = leer("apps/plaza/director.ts"), index = leer("apps/plaza/indice-juego-seccion.ts");
  assert.match(director, /id: "dirigir", hidden: !dj\.estado\.puede/);
  assert.match(director, /accion: "director", boton: puerta, permitido: \(\) => dj\.estado\.puede/);
  assert.match(director, /puerta\.addEventListener\("click", [^\n]*if \(!dj\.estado\.puede\) e\.stopImmediatePropagation\(\)/);
  assert.ok(index.includes("alPulsar: () => {") && index.includes("else ir(x);") && index.includes("if (!abrirEntrada(x)) listar()"));
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  t.after(() => { if (original) Object.defineProperty(globalThis, "document", original); else Reflect.deleteProperty(globalThis, "document"); });
  for (const [id, button] of [["ir-director", "dirigir"], ["ir-actividades", "actividades-abrir"]]) {
    const entry = ENTRADAS.find(x => x.id === id)!;
    let clicks = 0;
    const control = { hidden: true, disabled: false, getAttribute: () => null, click: () => clicks++ };
    Object.defineProperty(globalThis, "document", { configurable: true, value: { getElementById: (name: string) => name === button ? control : null } });
    assert.equal(disponible(entry), false);
    control.hidden = false; control.disabled = true;
    assert.equal(disponible(entry), false);
    control.disabled = false;
    assert.equal(disponible(entry), true);
    assert.equal(abrirEntrada(entry), true);
    assert.equal(clicks, 1);
  }
  const panels = leer("apps/plaza/paneles.ts");
  assert.match(panels, /o\.boton\.addEventListener\("click", [^\n]*d\.alternar\(\)/);
  assert.ok(panels.includes("teclas.es(e, o.accion) && teclaLibre(e)"));
});

test("the check fails on a new action, a missing or empty cell, and each kind of path that does not exist", () => {
  const una = [{ id: "saltar" }], con = (tactil: Fila["tactil"]) => problemas({ saltar: { ...PARIDAD.saltar!, tactil } }, una);
  assert.equal(problemas(PARIDAD, [...ACCIONES, { id: "nueva" }]).length, 5);
  const { vr: _, ...sinVr } = PARIDAD.saltar!;
  assert.deepEqual(problemas({ saltar: sinVr }, una), ["saltar.vr: falta la celda"]);
  for (const mala of [[], { falta: " " }, [{ como: "x" }], [{ como: "x", en: "apps/plaza/no.ts", marca: "a" }],
    [{ como: "x", en: "apps/plaza/main.ts", marca: "esto-no-está" + "-en-la-página" }], [{ como: "x", mando: "volar" as never }],
    [{ como: "x", vr: "no" }], [{ como: "x", mcp: "no" }], [{ como: "x", verbo: "no" }]] as Fila["tactil"][])
    assert.equal(con(mala).length, 1, JSON.stringify(mala));
});

test("docs/PARIDAD.md is the table", () => {
  assert.equal(leer("docs/PARIDAD.md"), documento(), "regenerate with `node tools/paridad.ts --escribir`");
});
