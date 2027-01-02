// First-load façades: the avatar chooser lands after the first frame, while what each person wears is known from the first line;
// and none of the deferred pieces comes back to the entry through a static import.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const g = globalThis as Record<string, unknown>;
const nodo = (): unknown => new Proxy(function () {} as object, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : nodo()), set: () => true, apply: () => nodo() });
g.document ??= nodo();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) g[k] ??= () => {};
const { montarAvatarPuerta } = await import("../apps/plaza/avatar-puerta.ts");

function montar(falla = 0) {
  const visto: string[] = []; let cargas = 0, abierto = false, nucleo: unknown;
  const estado = new Map([["7", { tipo: "casa", modelo: 1, sha: "", ext: "" }]]);
  const real = { abrir: () => { visto.push("abrir"); abierto = true; }, cerrarSelector: () => { abierto = false; }, alternarSelector: () => (abierto = !abierto), selectorAbierto: () => abierto };
  const p = montarAvatarPuerta({ session: { entity: 7, features: { send: () => ({ ok: true }), stateOf: () => estado } }, catalogo: { modelos: [{ id: "a", nombre: "A", url: "/a" }, { id: "b", nombre: "B", url: "/b" }] } as never, origen: "", billete: () => null },
    (async () => { cargas++; if (cargas <= falla) throw new Error("offline"); return { montarAvatar: (_o: unknown, n: unknown) => { nucleo = n; return real; } }; }) as never);
  return { p, visto, cargas: () => cargas, nucleo: () => nucleo };
}
const turno = () => new Promise((r) => setTimeout(r, 5));

test("what a person wears is answered before the chooser is here", () => {
  const { p, cargas } = montar();
  assert.equal(p.eleccion("yo"), 1); assert.deepEqual(p.deQuien(7), { id: "b", nombre: "B" });
  assert.equal(cargas(), 0);
});

test("opening early brings the chooser once and opens it; closing early cancels it", async () => {
  const a = montar(); a.p.abrir(); a.p.abrir(); await turno();
  assert.deepEqual([a.visto, a.cargas(), a.p.selectorAbierto()], [["abrir"], 1, true]);
  assert.ok(a.nucleo(), "the chooser shares the page's list of models");
  const b = montar(); b.p.abrir(); b.p.cerrarSelector(); await turno();
  assert.deepEqual(b.visto, []);
});

test("a failed load is asked again on the next press", async () => {
  const a = montar(1); a.p.abrir(); await turno(); assert.deepEqual(a.visto, []);
  a.p.abrir(); await turno(); assert.deepEqual([a.visto, a.cargas()], [["abrir"], 2]);
});

test("the deferred pieces are never imported statically by the page's entry", () => {
  for (const f of ["main", "menu-ajustes", "menu-ajustes-ui", "puertas-hud", "avatar-puerta", "graboso-puerta", "edicion-puerta"]) {
    const s = readFileSync(new URL(`../apps/plaza/${f}.ts`, import.meta.url), "utf8");
    assert.doesNotMatch(s, /^import (?!type)[^;]*"\.\/(avatar|graboso|edicion|lectura|contadores|ancestros|combate)\.ts"/m, f);
  }
});
