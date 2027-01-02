// impulso-estela: the rules of the dash's trail (pure) and the cooldown shade of its button (a DOM stub): the numbers that keep it cheap and clear.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FANTASMAS, MAX_ESTELAS, VIDA_MS, MIN_M, brillo, dejaEstela, escalaDe, fantasmas, terminada, vidaDe } from "../packages/render/src/estela-politica.ts";
import { ENFRIA_TOTAL_MS, pintarEnfria, segundosRestantes } from "../apps/plaza/accion-enfria.ts";

const tramo = { x0: 0, y0: 0, z0: 0, x1: 6, y1: 0.3, z1: 0 };

test("estela: the after-images stand evenly along the path, none on its ends", () => {
  const f = fantasmas(tramo);
  assert.equal(f.length, FANTASMAS);
  assert.ok(f[0].x > 0 && f[f.length - 1].x < 6);
  const pasos = f.slice(1).map((p, i) => p.x - f[i].x);
  assert.ok(pasos.every((d) => Math.abs(d - pasos[0]) < 1e-9), "even");
  assert.ok(f.every((p, i) => i === 0 || p.y > f[i - 1].y), "follows the climb");
});

test("estela: everything is gone in under half a second, the ones at the start first; nothing is drawn before the dash", () => {
  assert.ok(VIDA_MS < 500);
  assert.equal(brillo(0, -1), 0);
  assert.equal(brillo(0, 0), 1);
  assert.ok(brillo(0, 200) < brillo(FANTASMAS - 1, 200), "the start fades first");
  assert.equal(brillo(FANTASMAS - 1, VIDA_MS), 0);
  assert.ok(vidaDe(0) < vidaDe(FANTASMAS - 1));
  assert.equal(terminada(VIDA_MS - 1), false); assert.equal(terminada(VIDA_MS), true);
});

test("estela: «reduce motion» only fades (the shape never changes); otherwise it thins as it fades; gone is scale 0", () => {
  assert.equal(escalaDe(0.5, true), 1); assert.equal(escalaDe(0, true), 0);
  assert.ok(escalaDe(0.5, false) < 1 && escalaDe(0.5, false) > 0.6); assert.equal(escalaDe(0, false), 0);
});

test("estela: a dash too short leaves no trail, and the budget is a handful of instances in one mesh", () => {
  assert.equal(dejaEstela({ ...tramo, x1: MIN_M - 0.01, y1: 0 }), false); assert.equal(dejaEstela(tramo), true);
  assert.ok(MAX_ESTELAS * FANTASMAS <= 32, "instances in the one draw call");
});

/** The bit of a DOM element the shade touches. */
function boton() {
  const attrs = new Map<string, string>(), clases = new Set<string>(), props = new Map<string, string>(); let espera: { textContent: string; remove(): void } | null = null;
  const b: any = {
    dataset: {} as Record<string, string>,
    classList: { add: (c: string) => clases.add(c), remove: (c: string) => clases.delete(c), contains: (c: string) => clases.has(c) },
    style: { setProperty: (k: string, v: string) => props.set(k, v), removeProperty: (k: string) => props.delete(k), getPropertyValue: (k: string) => props.get(k) ?? "" },
    setAttribute: (k: string, v: string) => attrs.set(k, v), getAttribute: (k: string) => attrs.get(k) ?? null,
    querySelector: () => espera,
    append: (e: any) => { espera = e; e.remove = () => { espera = null; }; },
  };
  const g = globalThis as any; g.document = { createElement: () => ({ className: "", textContent: "", setAttribute() {}, remove() {} }) };
  return { b, attrs, clases, props, espera: () => espera };
}

test("accion-enfria: shaded and counting while it recharges, the label says so every half second, and it clears once", () => {
  const { b, attrs, clases, props, espera } = boton();
  const dice = (s: string) => `recharging ${s} s`;
  pintarEnfria(b, 2000, "Dash", dice);
  assert.ok(clases.has("enfriando")); assert.equal(props.get("--enfria"), "1.00"); assert.equal(espera()!.textContent, "2.0");
  assert.equal(attrs.get("aria-label"), "Dash. recharging 2.0 s");
  pintarEnfria(b, 1950, "Dash", dice); assert.equal(attrs.get("aria-label"), "Dash. recharging 2.0 s", "same half second: the label is not rewritten");
  pintarEnfria(b, 1400, "Dash", dice); assert.equal(attrs.get("aria-label"), "Dash. recharging 1.4 s");
  assert.equal(props.get("--enfria"), (1400 / ENFRIA_TOTAL_MS).toFixed(2));
  pintarEnfria(b, 0, "Dash", dice);
  assert.ok(!clases.has("enfriando")); assert.equal(props.has("--enfria"), false); assert.equal(espera(), null); assert.equal(attrs.get("aria-label"), "Dash");
  attrs.set("aria-label", "touched"); pintarEnfria(b, 0, "Dash", dice);
  assert.equal(attrs.get("aria-label"), "touched", "ready and already clear: nothing is touched");
});

test("accion-enfria: the seconds are never «0.0»", () => { assert.equal(segundosRestantes(10), "0.1"); assert.equal(segundosRestantes(1949), "1.9"); });
