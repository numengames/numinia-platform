// A failed download of the settings window or of the interface editor: said on screen, asked again on the next press,
// at most three requests per page, and closing drops a pending open.
import { test } from "node:test";
import assert from "node:assert/strict";

const g = globalThis as Record<string, unknown>;
const nodo = (): unknown => new Proxy(function () {} as object, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : nodo()), set: () => true, apply: () => nodo() });
g.document ??= nodo();
g.localStorage ??= { getItem: () => null, setItem: () => {} };
g.innerWidth = 1920;
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) g[k] ??= () => {};
const { alAnunciar } = await import("../apps/plaza/paneles.ts");
const { montarAjustesPuerta } = await import("../apps/plaza/ajustes-puerta.ts");
const { montarEdicionPuerta } = await import("../apps/plaza/edicion-puerta.ts");

const dicho: string[] = [];
alAnunciar((t) => dicho.push(t));
const turno = () => new Promise((r) => setTimeout(r, 5));

function ajustes(fallos: number) {
  let pedidas = 0, abiertas = 0;
  const p = montarAjustesPuerta(async () => {
    if (++pedidas <= fallos) throw new Error("offline");
    return { abrir: () => { abiertas++; return true; }, cerrar() {}, abierto: () => abiertas > 0 };
  });
  return { p, pedidas: () => pedidas, abiertas: () => abiertas };
}
function editor(fallos: number) {
  let pedidas = 0, abiertas = 0;
  const p = montarEdicionPuerta(undefined, (async () => {
    if (++pedidas <= fallos) throw new Error("offline");
    return { montarEdicion: () => ({ abrir: () => { abiertas++; return true; }, cerrar() {} }) };
  }) as never);
  return { p, pedidas: () => pedidas, abiertas: () => abiertas };
}

for (const [nombre, montar] of [["settings window", ajustes], ["interface editor", editor]] as const) {
  test(`${nombre}: a failure is shown and the next press opens it once`, async () => {
    const a = montar(1); dicho.length = 0;
    a.p.abrir(); await turno();
    assert.equal(dicho.length, 1); assert.match(dicho[0], /try again/i);
    a.p.abrir(); await turno();
    assert.deepEqual([a.pedidas(), a.abiertas()], [2, 1]);
  });

  test(`${nombre}: three requests at most, then the notice says to reload`, async () => {
    const a = montar(99); dicho.length = 0;
    for (let i = 0; i < 5; i++) { a.p.abrir(); await turno(); }
    assert.equal(a.pedidas(), 3);
    assert.match(dicho.at(-1)!, /reload/i);
  });

  test(`${nombre}: closing before it arrives drops the open`, async () => {
    const a = montar(0);
    a.p.abrir(); a.p.cerrar(); await turno();
    assert.equal(a.abiertas(), 0);
  });
}
