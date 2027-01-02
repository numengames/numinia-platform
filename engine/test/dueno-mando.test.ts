import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as espera } from "node:timers/promises";
import { alMuestrear, fijarReparto, mandos, type Dueno } from "../apps/plaza/dueno-mando.ts";
import { leerPads } from "../packages/render/src/mandos-leer.ts";

const botones = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
const pad = { id: "test", index: 0, connected: true, mapping: "standard", axes: [1, 0, 1, 0], buttons: botones };
let puesto = true;
Object.defineProperty(globalThis.navigator, "getGamepads", { configurable: true, value: () => (puesto ? [pad] : []) });
const boton = (i: number, si: boolean) => { botones[i] = { pressed: si, touched: si, value: si ? 1 : 0 }; };
let dueno: Dueno = "mundo", visor = false, repartos = 0, muestras = 0;
fijarReparto(() => { repartos++; return { dueno, visor, modo: "mundo", raiz: null, cede: [] }; });
alMuestrear(() => { muestras++; });
const toca = () => espera(40); // a couple of ticks
const ve = (i: number, quien?: "rueda") => mandos(quien)[0]!.buttons[i]!.pressed;

test("A08-M1: one sample, one split — the owner of a press does not depend on who reads first", async () => {
  mandos();
  dueno = "rueda"; boton(1, true); await toca();
  dueno = "mundo"; // the wheel closes itself inside that sample: the next reader still sees it as the wheel's
  assert.equal(ve(1), false);
  assert.equal(ve(1, "rueda"), true);
  await toca();
  assert.equal(ve(1), false, "and the held button is spent");
  const n = repartos; for (let i = 0; i < 20; i++) mandos();
  assert.equal(repartos, n, "readers do not read or decide again");
  assert.equal(repartos, muestras);
  boton(1, false); await toca();
});

test("every button spent on a menu or the wheel stays up for the others until let go and pressed again", async () => {
  for (const de of ["menu", "rueda"] as const) for (const a of ["mundo", "menu", "rueda"] as const) {
    const todos = (si: boolean) => { for (let i = 0; i < 17; i++) boton(i, si); };
    const ven = (quien?: "rueda") => mandos(quien)[0]!.buttons.filter((b) => b.pressed).length;
    const caso = `${de} → ${a}`;
    dueno = de; todos(true); await toca();
    assert.equal(ven(), 0, caso);
    assert.equal(ven("rueda"), de === "rueda" ? 17 : 0, caso);
    dueno = a; await toca();
    assert.equal(ven(), 0, `${caso}: still held, not the world's`);
    dueno = "mundo"; await toca();
    assert.equal(ven(), 0, `${caso}: back in the world, still held`);
    assert.equal(ven("rueda"), 0, `${caso}: nor the closed wheel's`);
    todos(false); await toca(); todos(true); await toca();
    assert.equal(ven(), 17, `${caso}: a new press`);
    todos(false); await toca();
  }
});

test("a menu takes the sticks; a headset or unplugging spends nothing; without a pad nothing ticks", async () => {
  dueno = "menu"; await toca(); assert.equal(mandos()[0]!.axes[0], 0);
  boton(1, true); await toca();
  dueno = "mundo"; visor = true; await toca(); assert.equal(ve(1), true, "headset: the pad passes as it is"); visor = false;
  dueno = "menu"; await toca(); puesto = false; await toca();
  const n = muestras; await toca(); mandos();
  assert.equal(muestras, n, "no pad, no work");
  dueno = "mundo"; puesto = true;
  assert.equal(ve(1), true, "a pad plugged back is new");
  boton(1, false); puesto = false; await toca();
});

test("A08-M1: reading never throws; a host that refuses reads as no pads and is not asked again", () => {
  let veces = 0;
  const nav = { getGamepads(): never { veces++; throw new DOMException("refused", "SecurityError"); } };
  for (let i = 0; i < 3; i++) assert.deepEqual(leerPads(nav), []);
  assert.equal(veces, 1);
  assert.deepEqual(leerPads({}), []);
});
