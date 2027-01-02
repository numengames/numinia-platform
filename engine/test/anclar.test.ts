import { test } from "node:test";
import assert from "node:assert/strict";
import { sitioLibre, colocar, rectPersona, OCUPADOS } from "../apps/plaza/anclar.ts";

const V = { w: 1920, h: 900 }, T = { w: 300, h: 140 };
const corta = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("anclar: a box beside someone goes on the side away from the centre, inside the window", () => {
  const s = sitioLibre({ x: 1200, y: 400 }, T, V, []);
  assert.ok(s.x > 1200, `right of a person on the right half: ${s.x}`);
  const i = sitioLibre({ x: 500, y: 400 }, T, V, []);
  assert.ok(i.x + T.w < 500, `left of a person on the left half: ${i.x}`);
  const borde = sitioLibre({ x: 1900, y: 5 }, T, V, []);
  assert.ok(borde.x + T.w <= V.w - 16 && borde.y >= 16, "kept inside the window");
});

test("anclar: it never covers another panel when a free side exists", () => {
  const panel = { x: 1250, y: 300, w: 400, h: 300 }; // a panel exactly where the right side would go
  const s = sitioLibre({ x: 1200, y: 400 }, T, V, [panel]);
  assert.equal(corta({ ...s, ...T }, panel), false, JSON.stringify(s));
});

test("anclar: a big card slides along its side past the panels in the way, and never lands over the person", () => {
  const V2 = { w: 1280, h: 720 }, C = { w: 420, h: 480 };
  const hud = { x: 16, y: 62, w: 290, h: 126 }, mapa = { x: 1108, y: 94, w: 156, h: 156 }, barra = { x: 460, y: 480, w: 360, h: 240 };
  const p = { x: 670, y: 220 }; // a person in the middle of the screen, the card too big for the plain spots
  const s = sitioLibre(p, C, V2, [hud, mapa, barra]);
  const caja = { ...s, ...C };
  for (const o of [hud, mapa, barra]) assert.equal(corta(caja, o), false, `${JSON.stringify(s)} covers ${JSON.stringify(o)}`);
  assert.ok(caja.x >= p.x + 28 || caja.x + caja.w <= p.x - 28, `beside the person, not over them: ${JSON.stringify(s)}`);
  assert.ok(caja.y >= 16 && caja.y + caja.h <= V2.h - 16, "inside the window");
});

// ---- A1 (the quest card beside the person, never over them): the boxes below are measured in a real browser ----
// (a conversation with the guide who offers the example quest; every visible panel the card must avoid, [x, y, w, h]).
type R = [number, number, number, number];
const aCaja = (r: R) => ({ x: r[0], y: r[1], w: r[2], h: r[3] });
const PANELES_1600: Record<string, R> = { minimapa: [1428, 94, 156, 156], "hud-personaje": [16, 62, 290, 127], "barra-arriba": [1201, 14, 383, 44], misiones: [1292, 292, 292, 40], acciones: [620, 804, 360, 80], habilidades: [620, 660, 360, 66], chat: [16, 880, 440, 4], reloj: [1502, 62, 82, 28] };
const PANELES_1280: Record<string, R> = { minimapa: [1108, 94, 156, 156], "hud-personaje": [16, 62, 290, 127], "barra-arriba": [881, 14, 383, 44], misiones: [972, 292, 292, 40], acciones: [460, 624, 360, 80], habilidades: [460, 480, 360, 66], chat: [16, 700, 440, 4], reloj: [1182, 62, 82, 28] };
const CABEZA_1600 = { x: 856, y: 367 }, CABEZA_1280 = { x: 728, y: 274 };
// the card's two sizes as the page measures them: full, and with class «corta» (prizes on one line, tighter)
const FICHA = { normal: { w: 420, h: 481 }, corta: { w: 420, h: 364 } };

test("anclar: the card's list of panels to avoid includes the Adventures button, the clock and the target card", () => {
  for (const id of ["#misiones", "#reloj", "#objetivo"]) assert.ok(OCUPADOS.includes(id), id);
});

test("anclar: the person's rectangle is the head ±30 px wide, from 40 px above the head to 140 px below it", () => {
  assert.deepEqual(rectPersona({ x: 856, y: 367 }), { x: 826, y: 327, w: 60, h: 180 });
});

test("anclar 1600×900: the quest card goes to the right of the guide and never touches her rectangle", () => {
  const ocupado = Object.values(PANELES_1600).map(aCaja);
  const s = sitioLibre(CABEZA_1600, FICHA.normal, { w: 1600, h: 900 }, ocupado);
  assert.ok(s.x >= 912, `to the right of her (it used to land at 646,16, over her): ${JSON.stringify(s)}`);
  const caja = { ...s, ...FICHA.normal };
  assert.equal(corta(caja, rectPersona(CABEZA_1600)), false, `covers the person: ${JSON.stringify(s)}`);
  for (const [n, o] of Object.entries(PANELES_1600)) assert.equal(corta(caja, aCaja(o)), false, `covers ${n}`);
  assert.ok(caja.x + caja.w <= 1600 - 16 && caja.y >= 16 && caja.y + caja.h <= 900 - 16, "inside the window");
  // it fits at full size: «corta» is not asked for
  const c = colocar(CABEZA_1600, FICHA, { w: 1600, h: 900 }, ocupado);
  assert.equal(c.corta, false);
  assert.deepEqual({ x: c.x, y: c.y }, s);
});

test("anclar 1280×720: the full card has no free spot beside her, so it shortens and stays on her side, near her", () => {
  const ocupado = Object.values(PANELES_1280).map(aCaja);
  const c = colocar(CABEZA_1280, FICHA, { w: 1280, h: 720 }, ocupado);
  assert.equal(c.corta, true, "the shortened card");
  assert.ok(c.x - CABEZA_1280.x <= 120, `at most 120 px from her: ${JSON.stringify(c)}`);
  assert.ok(c.x >= CABEZA_1280.x, `does not cross the centre of the screen to the other side: ${JSON.stringify(c)}`);
  const caja = { x: c.x, y: c.y, ...FICHA.corta };
  assert.equal(corta(caja, rectPersona(CABEZA_1280)), false, "not over her");
  for (const [n, o] of Object.entries(PANELES_1280)) assert.equal(corta(caja, aCaja(o)), false, `covers ${n}`);
  assert.ok(caja.y + caja.h <= 720 - 16, "inside the window");
  // the old behaviour, for the record: without a shorter form the only free spot is across, on your own character's side
  const sin = colocar(CABEZA_1280, { normal: FICHA.normal }, { w: 1280, h: 720 }, ocupado);
  assert.equal(sin.corta, false);
  assert.ok(sin.x + FICHA.normal.w < CABEZA_1280.x, `crosses to the left: ${JSON.stringify(sin)}`);
});

test("anclar: «above» and «below» are refused when they would cut the person,", () => {
  const V3 = { w: 1000, h: 700 }, T3 = { w: 300, h: 200 };
  const p = { x: 500, y: 350 };
  // two walls close both sides: only above or below would be left, and both cut the person's rectangle
  const paredes = [{ x: 560, y: 0, w: 440, h: 700 }, { x: 0, y: 0, w: 440, h: 700 }];
  const s = sitioLibre(p, T3, V3, paredes);
  const caja = { ...s, ...T3 };
  assert.equal(corta(caja, rectPersona(p)), false, `covers the person: ${JSON.stringify(s)}`);
  // with room above the person's head it is accepted there
  const arriba = sitioLibre({ x: 500, y: 450 }, { w: 300, h: 150 }, V3, paredes);
  assert.ok(arriba.y + 150 <= 450 - 40, `above the head: ${JSON.stringify(arriba)}`);
});
