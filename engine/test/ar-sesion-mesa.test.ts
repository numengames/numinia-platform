// AR2 — one AR session, a table that hands control to an activity and gets it back (packages/render/src/ar-sesion-mesa.ts).
// No browser: fake JuegoAR objects record every hook. The point: two switches table → activity → table → activity use the SAME
// session (the container is the one JuegoAR `jugar` ever receives), the press that picked the thing up never reaches the next owner
// as a stray release, and every end leaves nothing mounted.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crearSesionMesa } from "../packages/render/src/ar-sesion-mesa.ts";
import type { JuegoAR } from "../packages/render/src/ar.ts";

const cam = new THREE.PerspectiveCamera();
test("table gets the latest planes when control returns, including tracking loss", () => {
  const mesa = falso("mesa", []), a = falso("a", []);
  const vistos: number[] = [];
  mesa.planos = ps => vistos.push(ps.length);
  const s = crearSesionMesa(mesa);
  s.delegar("a", a);
  s.planos!([]);
  assert.deepEqual(vistos, []);
  s.volver();
  assert.deepEqual(vistos, [0]);
});
const falso = (nombre: string, log: string[]): JuegoAR => ({
  root: new THREE.Group(),
  superficie: (hit, _c, sin) => { log.push(`${nombre}:sup:${hit ? "hit" : "null"}:${sin}`); },
  pulsar: (r) => { log.push(`${nombre}:pulsar:${r?.lado ?? "-"}`); },
  soltar: (r) => { log.push(`${nombre}:soltar:${r?.lado ?? "-"}`); },
  update: () => { log.push(`${nombre}:update`); },
  mandos: () => { log.push(`${nombre}:mandos`); },
  fin: () => { log.push(`${nombre}:fin`); },
});
const rayo = (lado: string) => ({ origen: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), lado });

test("table and activity swap twice in one container: root swaps, the sleeping side gets no frames", () => {
  const log: string[] = [];
  const mesa = falso("mesa", log), a = falso("a", log), b = falso("b", log);
  const s = crearSesionMesa(mesa);
  assert.ok(s.root.children.includes(mesa.root));
  s.update(0.01, cam); s.mandos!([], 0);
  assert.deepEqual(log, ["mesa:update", "mesa:mandos"]);
  log.length = 0;

  assert.equal(s.delegar("a", a), true);
  assert.equal(s.activa(), "a");
  assert.equal(mesa.root.visible, false); assert.ok(s.root.children.includes(a.root));
  s.update(0.01, cam); s.mandos!([], 0);
  assert.deepEqual(log, ["a:update", "a:mandos"]);
  log.length = 0;

  assert.equal(s.volver(), true);
  assert.equal(s.activa(), null);
  assert.deepEqual(log, ["a:fin"]);
  assert.equal(mesa.root.visible, true); assert.ok(!s.root.children.includes(a.root));
  assert.equal(s.volver(), false, "already home");
  log.length = 0;

  assert.equal(s.delegar("b", b), true);
  s.update(0.01, cam);
  assert.deepEqual(log, ["b:update"]);
});

test("the last surface is replayed to whoever takes over (nobody waits a frame, nobody asks the session again)", () => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  const m = new THREE.Matrix4();
  s.superficie(m, cam, false);
  m.makeTranslation(9, 9, 9); // the caller reuses its matrix: the copy must not follow
  s.delegar("a", falso("a", log));
  assert.deepEqual(log.slice(-1), ["a:sup:hit:false"]);
  assert.equal(log.filter((l) => l.startsWith("mesa:sup")).length, 1);
});

test("a release whose press went to the table never reaches the activity (the pick-up must not fire it)", () => {
  const log: string[] = [];
  const mesa = falso("mesa", log), a = falso("a", log);
  const s = crearSesionMesa(mesa);
  s.pulsar(rayo("right"), cam); // picks the capsule
  s.delegar("a", a);            // the table hands over mid-press (the table sleeps)
  log.length = 0;
  s.soltar(rayo("right"), cam); // the release arrives: a never saw the press
  assert.deepEqual(log, []);
});

test("the table's own release (it delegates from inside soltar) is delivered once and never repeated", () => {
  const log: string[] = [];
  const a = falso("a", log);
  const mesa = falso("mesa", log);
  const s = crearSesionMesa(mesa);
  mesa.soltar = (r) => { log.push(`mesa:soltar:${r?.lado}`); s.delegar("a", a); };
  s.pulsar(rayo("left"), cam);
  s.soltar(rayo("left"), cam);
  assert.deepEqual(log.filter((l) => l.includes("soltar")), ["mesa:soltar:left"]);
  assert.equal(s.activa(), "a");
  s.soltar(rayo("left"), cam); // a duplicate release
  assert.equal(log.filter((l) => l.includes("soltar")).length, 1);
});

test("a press owned by the activity is cancelled (release with no ray) when it hands control back; the table sees no stray release", () => {
  const log: string[] = [];
  const mesa = falso("mesa", log), a = falso("a", log);
  const s = crearSesionMesa(mesa);
  s.delegar("a", a);
  s.pulsar(rayo("right"), cam);
  log.length = 0;
  s.volver();
  assert.deepEqual(log, ["a:soltar:-", "a:fin"]); // no surface was ever seen: nothing to replay
  log.length = 0;
  s.soltar(rayo("right"), cam);
  assert.deepEqual(log, [], "the real release finds nobody owning it");
  s.pulsar(rayo("right"), cam); s.soltar(rayo("right"), cam);
  assert.deepEqual(log, ["mesa:pulsar:right", "mesa:soltar:right"], "the table works again at once");
});

test("a release with the hand unknown (no lado) pairs with the press that had none", () => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  s.pulsar(null, cam); s.soltar(null, cam);
  assert.deepEqual(log, ["mesa:pulsar:-", "mesa:soltar:-"]);
});

test("delegate over an activity: the first ends cleanly; an activity may ask to go home from inside its own fin or hooks", () => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  const a = falso("a", log), b = falso("b", log);
  a.fin = () => { log.push("a:fin"); s.volver(); }; // re-entrant: must not loop nor end b
  s.delegar("a", a);
  assert.equal(s.delegar("b", b), true);
  assert.equal(s.activa(), "b");
  assert.deepEqual(log.filter((l) => l.endsWith("fin")), ["a:fin"]);
  assert.ok(!s.root.children.includes(a.root));
});

test("an activity that throws never breaks the session: the table takes over again", () => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  const a = falso("a", log);
  a.update = () => { throw new Error("boom"); };
  s.delegar("a", a);
  s.update(0.01, cam);
  assert.equal(s.activa(), null);
  assert.equal(s.root.children.includes(a.root), false);
  assert.ok(log.includes("a:fin"));
  s.update(0.01, cam);
  assert.equal(log.slice(-1)[0], "mesa:update");
});

test("the session ends (fin): the activity then the table end once, nothing stays mounted, later calls do nothing", () => {
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log));
  const a = falso("a", log);
  s.delegar("a", a);
  s.fin();
  assert.deepEqual(log, ["a:fin", "mesa:fin"]);
  assert.equal(s.root.children.length, 0);
  s.fin();
  assert.equal(s.delegar("a", falso("a2", log)), false, "a dead container takes no activity");
  s.update(0.01, cam);
  assert.deepEqual(log, ["a:fin", "mesa:fin"]);
});

test("the callback hears every change (id or null), for the page's text and sound", () => {
  const cambios: (string | null)[] = [];
  const log: string[] = [];
  const s = crearSesionMesa(falso("mesa", log), { alCambiar: (id) => cambios.push(id) });
  s.delegar("pesca", falso("p", log)); s.volver(); s.delegar("dardos", falso("d", log)); s.fin();
  assert.deepEqual(cambios, ["pesca", null, "dardos", null]);
});
