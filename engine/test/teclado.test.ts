// The one reader of the keyboard (apps/plaza/teclado.ts): order by layer and priority, letting go when the window loses
// the focus, and a text field keeping its keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearTeclado, MUNDO } from "../apps/plaza/teclado.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";
import { RANGO } from "../apps/plaza/capas.ts";

type F = (e: KeyboardEvent) => void;
function ventana() {
  const puestos: { tipo: string; f: F; captura: boolean }[] = [];
  const destino = { addEventListener: (tipo: string, f: F, captura = false) => { puestos.push({ tipo, f, captura }); } };
  const removeEventListener = (tipo: string, f: F, captura = false) => { const i = puestos.findIndex((p) => p.tipo === tipo && p.f === f && p.captura === captura); if (i >= 0) puestos.splice(i, 1); };
  const dar = (tipo: string, extra: Record<string, unknown> = {}) => {
    const e = { code: "KeyE", target: null, cortado: false, stopImmediatePropagation() { this.cortado = true; }, ...extra };
    for (const p of puestos.filter((x) => x.tipo === tipo).sort((a, b) => Number(b.captura) - Number(a.captura))) if (!e.cortado) p.f(e as unknown as KeyboardEvent);
    return e;
  };
  return { puestos, teclado: crearTeclado({ ...destino, removeEventListener }, crearTeclas(null)), dar };
}
const CAMPO = { tagName: "INPUT", isContentEditable: false };

test("higher layer first, then higher priority, then registration; one window listener for all of them", () => {
  const v = ventana(), orden: string[] = [];
  const oye = (id: string, capa: number, prioridad?: number) => v.teclado.escuchar({ id, capa, prioridad, pulsar: () => { orden.push(id); } });
  oye("world", MUNDO); oye("panel", RANGO.panel); oye("mode-a", RANGO.modo); oye("mode-b", RANGO.modo); oye("mode-first", RANGO.modo, 1);
  v.dar("keydown");
  assert.deepEqual(orden, ["panel", "mode-first", "mode-a", "mode-b", "world"]);
  assert.equal(v.puestos.length, 1);
});

test("whoever takes a key keeps it: nobody later hears it", () => {
  const v = ventana(), orden: string[] = [];
  v.teclado.escuchar({ id: "low", capa: MUNDO, pulsar: () => { orden.push("low"); } });
  v.teclado.escuchar({ id: "top", capa: RANGO.tecla, pulsar: () => { orden.push("top"); return true; } });
  v.teclado.escuchar({ id: "late", capa: RANGO.tecla, tarde: true, pulsar: () => { orden.push("late"); } });
  assert.equal(v.dar("keydown").cortado, true);
  assert.deepEqual(orden, ["top"]);
});

test("a text field keeps its presses, but a release is always heard", () => {
  const v = ventana(), oido: string[] = [];
  v.teclado.escuchar({ id: "game", capa: MUNDO, pulsar: () => { oido.push("game down"); }, soltar: () => { oido.push("game up"); } });
  v.teclado.escuchar({ id: "router", capa: RANGO.tecla, enCampo: true, pulsar: () => { oido.push("router down"); } });
  v.dar("keydown", { target: CAMPO }); v.dar("keyup", { target: CAMPO });
  assert.deepEqual(oido, ["router down", "game up"]);
});

test("losing the focus lets go of a held key", () => {
  const v = ventana(); let sujeta = false;
  v.teclado.escuchar({ id: "hold", capa: MUNDO, pulsar: () => { sujeta = true; }, alPerderFoco: () => { sujeta = false; } });
  v.dar("keydown"); assert.equal(sujeta, true);
  v.dar("blur"); assert.equal(sujeta, false);
});

test("an action filters by the keymap; an id registered again replaces; stopping silences", () => {
  const v = ventana(), oido: string[] = [];
  v.teclado.escuchar({ id: "use", capa: MUNDO, accion: "usar", pulsar: () => { oido.push("old"); } });
  const fuera = v.teclado.escuchar({ id: "use", capa: MUNDO, accion: "usar", pulsar: () => { oido.push("new"); } });
  v.dar("keydown"); v.dar("keydown", { code: "KeyQ" });
  fuera(); v.dar("keydown");
  assert.deepEqual(oido, ["new"]);
});

test("one piece that throws does not take the key from the next", () => {
  const v = ventana(), g = globalThis as { reportError?: unknown }, antes = g.reportError;
  const errores: unknown[] = []; let oido = false;
  g.reportError = (e: unknown) => { errores.push(e); };
  try {
    v.teclado.escuchar({ id: "bad", capa: RANGO.panel, pulsar: () => { throw new Error("boom"); } });
    v.teclado.escuchar({ id: "good", capa: MUNDO, pulsar: () => { oido = true; } });
    v.dar("keydown");
  } finally { g.reportError = antes; }
  assert.equal(oido, true); assert.equal(errores.length, 1);
});

test("a piece with its own listener keeps its place in the window's order, and takes it away with it", () => {
  const v = ventana(), orden: string[] = [];
  const oye = (id: string, extra: { propio?: boolean; capa?: number } = {}) => v.teclado.escuchar({ id, capa: MUNDO, ...extra, pulsar: () => { orden.push(id); } });
  oye("shared");
  const fuera = oye("gate", { propio: true, capa: RANGO.tecla });
  oye("window", { propio: true });
  v.dar("keydown");
  assert.deepEqual(orden, ["shared", "gate", "window"]); // the layer does not jump the queue
  fuera(); oye("gate", { propio: true }); oye("window", { propio: true }); // a replaced id leaves no listener behind
  orden.length = 0; v.dar("keydown");
  assert.deepEqual(orden, ["shared", "gate", "window"]);
  assert.equal(v.puestos.length, 3);
});

test("an own listener filters fields and actions too, and hears releases", () => {
  const v = ventana(), oido: string[] = [];
  const fuera = v.teclado.escuchar({ id: "own", capa: MUNDO, propio: true, captura: true, accion: "usar", pulsar: () => { oido.push("down"); return true; }, soltar: () => { oido.push("up"); } });
  assert.equal(v.dar("keydown", { target: CAMPO }).cortado, false);
  assert.equal(v.dar("keydown").cortado, true);
  v.dar("keyup", { target: CAMPO }); v.dar("keydown", { code: "KeyQ" });
  assert.deepEqual(oido, ["down", "up"]);
  fuera(); assert.equal(v.puestos.length, 0);
});
