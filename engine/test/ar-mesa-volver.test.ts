// AR11 — the floating «Recoger» button over an activity (packages/render/src/piezas/mesa/ar-mesa-volver.ts). No browser: fake activities record hooks.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crearSesionMesa } from "../packages/render/src/ar-sesion-mesa.ts";
import { envolverMesa } from "../packages/render/src/piezas/mesa/ar-mesa-volver.ts";
import type { JuegoAR } from "../packages/render/src/ar.ts";

const cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld(true);
const falso = (nombre: string, log: string[]): JuegoAR => ({
  root: new THREE.Group(),
  superficie: () => {},
  pulsar: (r) => { log.push(`${nombre}:pulsar:${r?.lado ?? "-"}`); },
  soltar: (r) => { log.push(`${nombre}:soltar:${r?.lado ?? "-"}`); },
  update: () => { log.push(`${nombre}:update`); },
  fin: () => { log.push(`${nombre}:fin`); },
});
const aMano = (lado: string, hacia: THREE.Vector3) => ({ origen: new THREE.Vector3(), dir: hacia.clone().normalize(), lado });
const montar = (ingles = false) => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  let fines = 0;
  const j = envolverMesa(s, ingles, () => { fines++; });
  j.update(0.016, cam); // places the button
  const boton = (): THREE.Object3D => j.root.getObjectByName("recoger")!;
  const centro = () => boton().getWorldPosition(new THREE.Vector3());
  return { log, s, j, boton, centro, fines: () => fines };
};

test("the XR root actually renders the table and delegated activity, then detaches both", () => {
  const mesa = falso("mesa", []), juego = falso("pesca", []);
  const s = crearSesionMesa(mesa), j = envolverMesa(s, false, () => {});
  const visible = (obj: THREE.Object3D) => {
    let seen = false;
    j.root.traverseVisible(o => { if (o === obj) seen = true; });
    return seen;
  };
  assert.ok(visible(mesa.root));
  s.delegar("pesca", juego);
  assert.ok(visible(juego.root) && !visible(mesa.root));
  s.volver();
  assert.ok(visible(mesa.root) && !visible(juego.root));
  j.fin();
  assert.equal(j.root.children.length, 0);
});

test("button is hidden on the table and visible during an activity", () => {
  const { s, j, boton, log } = montar();
  assert.equal(boton().visible, false);
  s.delegar("pesca", falso("pesca", log));
  j.update(0.016, cam);
  assert.equal(boton().visible, true);
  assert.ok(boton().userData.etiqueta === "Recoger");
  s.volver(); j.update(0.016, cam);
  assert.equal(boton().visible, false);
});

test("English label", () => {
  assert.equal(montar(true).boton().userData.etiqueta, "Pick up");
});

test("button sits in the field of view, in front of the camera", () => {
  const { s, j, centro, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  const p = centro().clone().project(cam);
  assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1);
});

test("a press on the button never reaches the activity; its release picks up", () => {
  const { s, j, centro, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  log.length = 0;
  const r = aMano("right", centro());
  j.pulsar(r, cam);
  assert.deepEqual(log, [], "no cast on press");
  j.soltar(r, cam);
  assert.deepEqual(log, ["pesca:fin"], "release goes nowhere but pick up ends the activity");
  assert.equal(s.activa(), null);
});

test("a press elsewhere goes to the activity as usual", () => {
  const { s, j, log } = montar();
  s.delegar("dardos", falso("dardos", log)); j.update(0.016, cam);
  log.length = 0;
  const r = aMano("left", new THREE.Vector3(0, 1, -1));
  j.pulsar(r, cam); j.soltar(r, cam);
  assert.deepEqual(log, ["dardos:pulsar:left", "dardos:soltar:left"]);
  assert.equal(s.activa(), "dardos");
});

test("press on the button but release away: nothing happens", () => {
  const { s, j, centro, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  log.length = 0;
  j.pulsar(aMano("right", centro()), cam);
  j.soltar(aMano("right", new THREE.Vector3(1, 1, -1)), cam);
  assert.deepEqual(log, []);
  assert.equal(s.activa(), "pesca");
});

test("fishing → pick up → darts → pick up → fishing, one session", () => {
  const { s, j, centro, log } = montar();
  const toque = () => { const r = aMano("right", centro()); j.pulsar(r, cam); j.soltar(r, cam); };
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam); toque();
  assert.equal(s.activa(), null);
  s.delegar("dardos", falso("dardos", log)); j.update(0.016, cam); toque();
  assert.equal(s.activa(), null);
  assert.equal(s.delegar("pesca", falso("pesca2", log)), true);
  assert.equal(s.activa(), "pesca");
  assert.equal(log.filter(l => l === "pesca:fin" || l === "dardos:fin").length, 2);
});

test("the button does not catch presses on the table (no activity)", () => {
  const { j, centro, log } = montar();
  log.length = 0;
  j.pulsar(aMano("right", centro()), cam);
  assert.deepEqual(log, ["mesa:pulsar:right"]);
});

test("fin releases everything and calls alFin once, even twice", () => {
  const { s, j, fines, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  j.fin(); j.fin();
  assert.equal(fines(), 1);
  assert.ok(log.includes("pesca:fin") && log.includes("mesa:fin"));
  assert.equal(j.root.children.length, 0);
  j.pulsar(null, cam); j.update(0.01, cam); // inert, no throw
});

test("disconnection in mid-press: fin with the press held on the button is clean", () => {
  const { s, j, centro, fines, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  const r = aMano("right", centro());
  j.pulsar(r, cam);
  j.fin();
  j.soltar(r, cam);
  assert.equal(fines(), 1);
  assert.equal(log.filter(l => l === "pesca:fin").length, 1);
});

test("a hand reaches the button: an index fingertip inside it presses, backing off picks up; a closed controller too; an open controller or a far finger does nothing", () => {
  const { s, j, centro, log } = montar();
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  const c = centro(), lejos = c.clone().add(new THREE.Vector3(0.3, 0, 0));
  const dedo = (p: THREE.Vector3) => ({ lado: "right", mano: true, grip: new THREE.Matrix4().setPosition(lejos), dedos: [lejos, p] }) as never;
  const mando = (p: THREE.Vector3, cerrada: boolean) => ({ lado: "left", mano: false, cerrada, grip: new THREE.Matrix4().setPosition(p) }) as never;
  j.mandos!([dedo(lejos)], 0); j.mandos!([dedo(lejos)], 16);
  assert.equal(s.activa(), "pesca", "a far finger does nothing");
  j.mandos!([mando(c, false)], 32); j.mandos!([mando(lejos, false)], 48);
  assert.equal(s.activa(), "pesca", "an open controller does nothing");
  j.mandos!([dedo(c)], 64);
  assert.equal(s.activa(), "pesca", "still pressing: not yet");
  j.mandos!([dedo(lejos)], 80);
  assert.equal(s.activa(), null, "backing off the button picks the activity up");
  s.delegar("pesca", falso("pesca", log)); j.update(0.016, cam);
  j.mandos!([mando(c, true)], 100); j.mandos!([mando(lejos, true)], 116);
  assert.equal(s.activa(), null, "a closed controller on the button works too");
});
