// impulso-parpadeo (DSH2): the dash reads as a short blink (a silhouette left behind, a ring that opens where the body left and one that closes in
// where it lands; «reduce motion» only fades) and the roll's clip really plays while the body is moving (a move that the walk ended at once never showed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ANILLOS, ANILLO_ANCHO, ANILLO_ESTRECHO, ANILLO_MS, FANTASMAS, MAX_ESTELAS, SILUETA_MS, anillo, brilloSilueta, efectoTerminado, terminada } from "../packages/render/src/estela-politica.ts";
import { empezarMovimiento, pasoDeMovimiento } from "../packages/render/src/avatares-politica.ts";
import { MOV_VOLTERETA } from "../features/voltereta/client.ts";
import { ICONO_VOLTERETA, entradasDelMenu } from "../packages/client/src/movil.ts";
import { ICONO_DE_ACCION } from "../apps/plaza/libro-acciones-datos.ts";

test("parpadeo: the silhouette left at the start fades out fast and is gone", () => {
  assert.equal(brilloSilueta(-1), 0); assert.equal(brilloSilueta(0), 1);
  assert.ok(brilloSilueta(SILUETA_MS / 2) > 0 && brilloSilueta(SILUETA_MS / 2) < 1);
  assert.equal(brilloSilueta(SILUETA_MS), 0);
  assert.ok(SILUETA_MS < 300, "a blink, not a ghost");
});

test("parpadeo: the start ring opens, the end ring closes in; both fade; «reduce motion» keeps the size", () => {
  const a0 = anillo(false, 0, false), a1 = anillo(false, ANILLO_MS - 1, false);
  assert.ok(a1.escala > a0.escala, "opens"); assert.ok(a0.brillo > a1.brillo, "fades");
  const f0 = anillo(true, 0, false), f1 = anillo(true, ANILLO_MS - 1, false);
  assert.ok(f1.escala < f0.escala, "closes in"); assert.ok(f0.brillo > f1.brillo);
  assert.ok(a0.escala >= ANILLO_ESTRECHO && f0.escala <= ANILLO_ANCHO);
  assert.equal(anillo(false, 100, true).escala, anillo(false, 200, true).escala, "reduced motion: never changes shape");
  assert.equal(anillo(true, -1, false).brillo, 0, "the end ring is not there before the body lands");
  assert.equal(anillo(true, ANILLO_MS, false).brillo, 0);
});

test("parpadeo: the effect lasts until the last ring or after-image is gone, and costs a handful of instances", () => {
  assert.equal(efectoTerminado(0, 360), false);
  assert.equal(efectoTerminado(360 + ANILLO_MS - 1, 360), false, "the landing ring is still alive");
  assert.equal(terminada(360 + ANILLO_MS, FANTASMAS, 360), false, "the after-images outlive the landing ring");
  assert.equal(efectoTerminado(5000, 360), true);
  assert.ok(MAX_ESTELAS * (FANTASMAS + 1) <= 32 && MAX_ESTELAS * ANILLOS <= 8, "instances in two draw calls");
});

test("voltereta: the roll's move is held while the body moves (walking does not end it) and ends by time", () => {
  assert.equal(MOV_VOLTERETA.sujeto, true);
  const e = empezarMovimiento({ ...MOV_VOLTERETA, clips: [...MOV_VOLTERETA.clips] }, 0);
  const dur = (): number => 1, listo = (): boolean => true;
  const p0 = pasoDeMovimiento(e, 0, "correr", dur, listo);
  assert.equal(p0.fin, false, "a body running (the roll's push) does not end the roll move");
  assert.equal(pasoDeMovimiento(e, 300, "correr", dur, listo).fin, false);
  assert.equal(pasoDeMovimiento(e, MOV_VOLTERETA.hastaS * 1000 + 100, "quieto", dur, listo).fin, true, "it ends by time");
});

test("voltereta: the touch button, the «…» menu and the Book wear one icon of the house set", () => {
  assert.equal(ICONO_DE_ACCION.voltereta, ICONO_VOLTERETA);
  const e = entradasDelMenu([{ id: "voltereta", label: "Roll" }], []).find((x) => x.id === "voltereta");
  assert.equal(e?.icono, ICONO_VOLTERETA);
});
