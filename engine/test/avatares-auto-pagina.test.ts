// ANI1 — the two pieces that tell the avatar what to play, headless (in-memory world, pages pumped by 20 Hz ticks): a confirmed pick-up
// plays the «coger» move on whoever picked it up (on every page that sees them), and a person who is down is lain on the floor on every
// page for as long as the server keeps their card. The server decides both; the pages only draw. The policy that picks the fall, landing
// and floating clips is test/avatares-auto.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { MovimientoVista } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearCogibles } from "../features/cogibles/server.ts";
import { crearCliente as clienteCogibles, MOV_COGER } from "../features/cogibles/client.ts";
import { crearLucha } from "../features/lucha/server.ts";
import { crearCliente as clienteLucha } from "../features/lucha/client.ts";
import { ENFRIAMIENTO_TICKS } from "../features/lucha/feature.ts";
import { crearDerribado } from "../features/derribado/server.ts";
import { crearCliente as clienteDerribado } from "../features/derribado/client.ts";
import { MOVIMIENTOS } from "../features/gestos/movimientos.ts";
import { validarEntorno } from "../features/entorno/esquema.ts";
import { vueloDelMundo } from "../features/mundo.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const CAJA = { id: "caja", nombre: "Caja", x: -6, z: 0 };
const PUNTO = { x: -20, y: 0, z: 5 };

/** n pages in a world with one thing to pick up; `juega` = whether the page can play a move (a capsule cannot). */
function mundoCogibles(n: number, juega = true) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearCogibles({ cosas: [CAJA] })], log: () => {}, identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = clienteCogibles();
    const movs: { e: number; m: MovimientoVista | null }[] = [], saltos: number[] = [];
    const s = new ClientSession(t, { identity: keeper(), features: [...c.parts], view: {
      label() {}, place() {}, lleva() {},
      bounce: (e) => { saltos.push(e); },
      movimiento: (e, m) => { movs.push({ e, m }); return juega; },
    } });
    return { t, s, c: c.cogibles, movs, saltos };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place };
}

test("ANI1 pick-up: the move is the house «coger» clip, once, ended by walking away (never held, never on the floor)", () => {
  assert.equal(MOV_COGER.id, "coger");
  assert.deepEqual([...MOV_COGER.clips], ["coger"]);
  assert.equal(MOV_COGER.modo, "una");
  assert.equal(MOV_COGER.viva, true, "walking ends it");
  assert.ok(!MOV_COGER.suelo && !MOV_COGER.apoya && !MOV_COGER.sujeto, "a standing reach: no floor pose, no seat");
  const hecho = MOVIMIENTOS.find((m) => m.id === "coger");
  assert.ok(hecho, "the gesture list has the same move");
  assert.deepEqual([...hecho!.clips], [...MOV_COGER.clips]);
});

test("ANI1 pick-up: a confirmed pick-up plays «coger» on the page of who did it and on the pages that see them; a drop and a refusal do not", () => {
  const W = mundoCogibles(3);
  const [a, b, lejos] = W.pages, { pump, place } = W;
  pump(3);
  place(a.s.entity, -5, 1); place(b.s.entity, -4, 0); place(lejos.s.entity, 300, 300); pump(4);
  // refused (this person is far from it): no move on anybody's page
  lejos.c.coger("caja"); pump(3);
  for (const p of [a, b, lejos]) assert.equal(p.movs.length, 0, "a refused pick-up plays nothing");
  assert.ok(a.c.coger("caja").ok); pump(3);
  const quien = a.s.entity;
  for (const p of [a, b]) {
    const ult = p.movs.at(-1);
    assert.ok(ult && ult.e === quien && ult.m?.id === "coger" && ult.m.modo === "una", "the move is asked for the right person on every page that sees them");
    assert.equal(p.saltos.length, 0, "the move replaces the little hop where an avatar can play it");
  }
  assert.equal(lejos.movs.length, 0, "a page that is out of sight of it hears nothing");
  // a drop is only the hop (nothing to reach for)
  const antes = a.movs.length;
  assert.ok(a.c.soltar().ok); pump(3);
  assert.equal(a.movs.length, antes, "dropping plays no move");
  assert.ok(a.saltos.includes(quien) && b.saltos.includes(quien), "a drop keeps the hop");
});

test("ANI1 pick-up: where no avatar can play the move (a capsule), the little hop stays", () => {
  const W = mundoCogibles(2, false);
  const [a, b] = W.pages, { pump, place } = W;
  pump(3);
  place(a.s.entity, -5, 1); place(b.s.entity, -4, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.ok(a.saltos.includes(a.s.entity), "the hop on the picker's own page");
  assert.ok(b.saltos.includes(a.s.entity), "and on the page that sees them");
});

/** n people, pvp on, the piece on: the world of test/derribado-pagina.test.ts, with the page's lying-pose hook recorded. */
function mundoDerribado(n: number) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas: [], semilla: 7, pvp: true }), crearDerribado({ reaparicion: PUNTO }, { leer: () => undefined, escribir: () => {} })], log: () => {}, identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const marcas: [number, boolean][] = [];
    const t = inst.join(i), dc = clienteDerribado(), lc = clienteLucha(() => {});
    const s = new ClientSession(t, { features: [lc.part, ...dc.parts], identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, derribado: (e, si) => { marcas.push([e, si]); } } });
    return { t, s, d: dc.derribado, l: lc.lucha, marcas };
  });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const tumbar = (a: (typeof pages)[number], b: (typeof pages)[number]) => { for (let i = 0; i < 4; i++) { a.l.golpear(`p:${b.s.entity}`); pump(ENFRIAMIENTO_TICKS + 1); } pump(2); };
  /** the last thing this page was told about this person's lying pose (undefined = nothing yet) */
  const ultimo = (p: (typeof pages)[number], e: number) => p.marcas.filter(([x]) => x === e).at(-1)?.[1];
  const accion = (p: (typeof pages)[number], id: string) => p.s.features.actions().find((a) => a.feature === "derribado" && a.id === id)!;
  return { pages, pump, place, tumbar, ultimo, accion };
}

test("ANI1 downed: while the server keeps the card, every page that sees them lies their avatar down; lifted, it stands them up", () => {
  const W = mundoDerribado(3);
  const [A, B, C] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.place(C.s.entity, 2, 0); W.pump(14);
  const b = B.s.entity;
  for (const p of W.pages) assert.equal(W.ultimo(p, b), undefined, "nobody is down yet: nothing was told");
  W.tumbar(A, B);
  assert.ok(B.d.estoy());
  for (const p of W.pages) assert.equal(W.ultimo(p, b), true, "every page lies them down (their own too)");
  assert.equal(W.ultimo(A, A.s.entity), undefined, "the one who struck is not touched");
  assert.equal(C.d.levantar().ok, true); W.pump(3);
  assert.equal(B.d.estoy(), false);
  for (const p of W.pages) assert.equal(W.ultimo(p, b), false, "lifted: every page stands them up");
});

test("ANI1 downed: giving up (the piece puts them on the reappearance spot) stands them up too", () => {
  const W = mundoDerribado(2);
  const [A, B] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.pump(14);
  W.tumbar(A, B);
  assert.equal(W.ultimo(B, B.s.entity), true);
  W.accion(B, "rendirse").run(); W.pump(4);
  assert.equal(B.d.estoy(), false);
  assert.equal(W.ultimo(B, B.s.entity), false, "on their own page");
  assert.equal(W.ultimo(A, B.s.entity), false, "and on the page of who is near");
});

test("ANI1 flight: the QA Range lets everybody fly (`vuelo`), so its floating clip can be seen there without the jetpack", () => {
  const entorno = JSON.parse(readFileSync("plantillas/qa-range/entorno/entorno.json", "utf8"));
  const dicho: string[] = [];
  assert.equal(vueloDelMundo((f) => (f === "entorno.json" ? entorno : null), (l) => dicho.push(l)), "todos");
  assert.deepEqual(dicho, [], "the file is valid: the world says nothing against it");
  const v = validarEntorno(entorno);
  assert.ok(v.ok, v.ok ? "" : v.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
});
