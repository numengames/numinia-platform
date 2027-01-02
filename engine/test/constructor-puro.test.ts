// The builder's rules that need no page: the snaps of grab mode, what keeps an action one undo step and which action
// each key is (apps/plaza/constructor-puro.ts, constructor-deshacer.ts, constructor-teclas.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { enRejilla, escalaCogida, giroConPaso } from "../apps/plaza/constructor-puro.ts";
import { borrarJuntos, crearEnvio } from "../apps/plaza/constructor-deshacer.ts";
import { accionDeTecla, type CtxTeclas } from "../apps/plaza/constructor-teclas.ts";

test("grab mode snaps: the grid never moves the height, turns stay within -180..180, sizes within 0.05..50", () => {
  assert.deepEqual(enRejilla({ x: 1.26, y: 0.333, z: -0.74 }, 0.5), { x: 1.5, y: 0.33, z: -0.5 });
  assert.deepEqual(enRejilla({ x: 1.263, y: 0, z: 2 }, 0), { x: 1.26, y: 0, z: 2 });
  assert.equal(giroConPaso(170, 15, 15), -180);
  assert.equal(giroConPaso(7, 1, 0), 8);
  assert.equal(escalaCogida(1, 1.1, false), 1.1);
  assert.equal(escalaCogida(0.1, 0.1, false), 0.1);
  assert.equal(escalaCogida(0.1, 0.1, true), 0.05);
  assert.equal(escalaCogida(49, 2, true), 50);
});

test("a drag shares one batch across its sends; dropping it sends nothing more", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const mandados: string[] = [];
  const envio = crearEnvio({
    c: { transformar: (id, _d, lote) => { mandados.push(`${id}:${lote}`); return { ok: true }; } },
    ed: { dondeEsta: () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }) },
    decir: () => {},
  });
  assert.equal(envio.terminar(), null);
  envio.lote = "L1";
  envio.programar("a");
  envio.programar("a"); // within 125 ms: waits
  assert.deepEqual(mandados, ["a:L1"]);
  assert.equal(envio.descartar(), true);
  assert.equal(envio.descartar(), false);
  t.mock.timers.tick(1000);
  assert.deepEqual(mandados, ["a:L1"]);
});

test("deleting several is one batch; one alone takes the plain verb; a refusal is what comes back", () => {
  const vistos: string[] = [];
  const c = (seleccionados: string[]) => ({
    estado: { puede: true, seleccionado: seleccionados[0] ?? "", seleccionados, ultimoRechazo: "", modo: "mover" },
    borrar: () => { vistos.push("uno"); return { ok: true } as const; },
    borrarId: (id: string, lote?: string) => { vistos.push(`${id}:${lote}`); return id === "a" ? { ok: false, why: "no" } as const : { ok: true } as const; },
    nuevoLote: () => "L",
  });
  assert.deepEqual(borrarJuntos(c(["a"])), { ok: true });
  assert.deepEqual(borrarJuntos(c(["a", "b"])), { ok: false, why: "no" });
  assert.deepEqual(vistos, ["uno", "a:L", "b:L"]);
});

test("the builder's keys", () => {
  const vistos: unknown[] = [];
  const anota = (que: string) => () => { vistos.push(que); return { ok: true } as const; };
  let modo = "mover", eje: "X" | null = null;
  const ctx = {
    c: { estado: { puede: true, get modo() { return modo; } }, deshacer: anota("deshacer"), rehacer: anota("rehacer"), fijar: anota("fijar") },
    eje: () => eje, elegirEje: (e: unknown) => { vistos.push(`eje ${e}`); }, elegirModo: (m: string) => { vistos.push(m); },
    cambiarEspacio: anota("espacio"), duplicar: anota("duplicar"), borrarSeleccion: anota("borrar"), encuadrar: anota("encuadrar"),
  } as unknown as CtxTeclas;
  const pulsa = (code: string, mas: Partial<KeyboardEvent> = {}) => {
    const accion = accionDeTecla({ code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mas } as KeyboardEvent, ctx);
    accion?.();
    return !!accion;
  };
  pulsa("KeyZ", { ctrlKey: true }); pulsa("KeyZ", { ctrlKey: true, shiftKey: true }); pulsa("KeyY", { metaKey: true });
  pulsa("KeyD", { shiftKey: true }); pulsa("Digit1"); pulsa("KeyG"); pulsa("KeyR"); pulsa("Numpad4"); pulsa("KeyT");
  pulsa("Delete"); pulsa("KeyP"); pulsa("KeyF"); pulsa("KeyX");
  eje = "X"; pulsa("KeyX");
  assert.deepEqual(vistos, ["deshacer", "rehacer", "rehacer", "duplicar", "coger", "mover", "girar", "escalar", "espacio", "borrar", "fijar", "encuadrar", "eje X", "eje null"]);
  modo = "coger";
  assert.equal(pulsa("KeyX"), false, "no axis keys without the gizmo");
  assert.equal(pulsa("KeyG", { altKey: true }), false);
  assert.equal(pulsa("KeyA"), false);
});
