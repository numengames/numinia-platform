import { test } from "node:test";
import assert from "node:assert/strict";
import { ocultarCarga, LLEGADA_MS } from "../apps/plaza/carga.ts";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { crearControlEntrada } from "../apps/plaza/control-entrada.ts";

test("the world frame, real fade, conditions and chooser are separate gates; drain presses at handover, not on the first new key", () => {
  let door = true, count = 0, finish!: () => void, pending = true;
  const c = crearControlEntrada({ cerrada: () => door, descartar: () => { pending = false; }, elegir: (f) => { count++; finish = f; } });
  c.dibujar(); assert.equal(c.puede(), false);
  c.destapar(); assert.equal(count, 0);
  door = false; c.revisar(); c.revisar();
  assert.equal(count, 1); assert.equal(c.tecla({ repeat: false }), false);
  pending = true; finish();
  assert.equal(pending, false, "a press between the last tick and closing the chooser is discarded");
  assert.equal(c.tecla({ repeat: true }), false);
  assert.equal(c.tecla({ repeat: false }), true);
  pending = true; c.revisar(); assert.ok(pending, "no second flush on the first visible tick");
  door = true; c.revisar(); assert.equal(pending, false); assert.equal(c.puede(), false);
  door = false; c.revisar(); assert.ok(c.puede());
  pending = true; c.cortar(); assert.equal(pending, false); assert.equal(c.puede(), false);
  c.dibujar(); assert.ok(c.puede()); assert.equal(count, 1);
});

test("a chooser postponed by a new gate during download is still due once the gate opens again", () => {
  let door = false, calls = 0, finish!: (done?: boolean) => void;
  const c = crearControlEntrada({ cerrada: () => door, descartar() {}, elegir: (f) => { calls++; finish = f; } });
  c.dibujar(); c.destapar();
  door = true; finish(false);
  assert.equal(calls, 1);
  door = false; c.revisar();
  assert.equal(calls, 2);
  assert.equal(c.puede(), false);
  finish(); assert.ok(c.puede());
});

test("a short movement press between ticks counts exactly once, a held key lasts until release, blur clears both", () => {
  let out = false;
  const c = crearControlEntrada({ cerrada: () => out, descartar() {}, elegir: (fin) => fin() });
  const w = { code: "KeyW", repeat: false };
  c.keys.pulsar(w); c.keys.soltar(w); c.dibujar(); c.destapar(); c.keys.pulsar({ ...w, repeat: true }); // a W released under the cover is not held; a held one is covered by control-entrada-primer-paso.test.ts
  assert.ok(!c.keys.has(w.code));
  c.keys.soltar(w); c.keys.pulsar(w); c.keys.soltar(w);
  assert.ok(c.keys.has(w.code)); c.keys.finTick(); assert.ok(!c.keys.has(w.code));
  c.keys.pulsar(w); c.keys.finTick(); assert.ok(c.keys.has(w.code));
  c.keys.soltar(w); assert.ok(!c.keys.has(w.code));
  c.keys.pulsar(w); out = true; c.revisar(); out = false; c.revisar(); assert.ok(!c.keys.has(w.code));
});

test("after the cap the world must still draw a safe frame; no chooser means no extra tick", () => {
  const c = crearControlEntrada({ cerrada: () => false, descartar() {}, elegir: (fin) => fin() });
  c.destapar(); assert.ok(c.esperaMundo()); assert.equal(c.puede(), false);
  c.dibujar(); assert.ok(c.puede());
});

test("sticks and grip rearm independently; a different direction or focus does not restore a held stick", () => {
  let out = false;
  const c = crearControlEntrada({ cerrada: () => out, descartar() {}, elegir: (fin) => fin() });
  const pad = [1, 0] as [number, number];
  c.dibujar(); c.destapar(); // a first handover adopts what is held (control-entrada-primer-paso.test.ts); the rule below is for a later gate
  out = true; c.revisar();
  for (const id of ["pad", "vr", "ar"] as const) assert.equal(c.ejes(id, pad), null);
  assert.equal(c.sostenido("agarre", true), false);
  out = false; c.revisar();
  assert.equal(c.ejes("pad", [-1, 0]), null);
  assert.equal(c.sostenido("agarre", true), false);
  c.sostenido("agarre", false); assert.ok(c.sostenido("agarre", true));
  c.ejes("vr", [0, 0]); assert.deepEqual(c.ejes("vr", pad), pad);
  assert.equal(c.ejes("ar", pad), null); assert.equal(c.ejes("pad", pad), null);
  out = true; c.revisar(); assert.equal(c.ejes("vr", pad), null);
  out = false; c.revisar(); assert.equal(c.ejes("vr", pad), null);
  c.ejes("pad", null); assert.deepEqual(c.ejes("pad", pad), pad);
});

test("only the cover's opacity transition hands over control, once; no wait with reduced motion", () => {
  const timers: (() => void)[] = [];
  let end!: (e: { target: unknown; propertyName: string }) => void, calls = 0;
  const cover = { hidden: false, dataset: {}, classList: { add() {} }, addEventListener(_type: string, f: () => void) { end = f; } };
  const done = () => { assert.ok(cover.hidden); calls++; };
  ocultarCarga(cover, 700, (f) => timers.push(f), LLEGADA_MS, 1, done);
  timers.shift()!();
  end({ target: {}, propertyName: "opacity" });
  end({ target: cover, propertyName: "--p" });
  assert.equal(cover.hidden, false);
  end({ target: cover, propertyName: "opacity" });
  assert.equal(calls, 1);
  timers.shift()!();
  assert.equal(calls, 1);
  cover.hidden = false;
  ocultarCarga(cover, 0, (f) => timers.push(f), 0, 2, done);
  assert.equal(calls, 2);
});

test("a click begun under cover cannot use a thing on release; the next click works", (t) => {
  const g = globalThis as Record<string, unknown>, old = { document: g.document, addEventListener: g.addEventListener };
  t.after(() => Object.assign(g, old));
  g.document = { getElementById: () => null }; g.addEventListener = () => {};
  t.mock.timers.enable({ apis: ["setInterval"] });
  let playable = false, uses = 0;
  const canvas = new EventTarget();
  montarInteraccion({ session: { entity: 0, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { reachable: () => [], use: () => { uses++; return { ok: true }; } } },
    view: { renderer: { domElement: canvas as HTMLElement }, pickThing: () => "cogibles:cubo" }, boton: new EventTarget() as HTMLButtonElement,
    ofrece: () => true, ocupado: () => false, control: () => playable });
  const press = (name: string) => canvas.dispatchEvent(Object.assign(new Event(name), { button: 0, clientX: 0, clientY: 0 }));
  press("pointerdown"); playable = true; press("pointerup");
  assert.equal(uses, 0);
  press("pointerdown"); press("pointerup");
  assert.equal(uses, 1);
});
