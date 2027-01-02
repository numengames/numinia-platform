// BAR2 — the action bar: the cooldown sweep and number on a slot, the picture of an object, the plain names of the slots.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fraccionPendiente, pintarEnfriaHueco, segundosEnteros } from "../apps/plaza/accion-enfria.ts";
import { fotoDeClase, nombreClaro, NOMBRE_EN_HUECO, tituloDeHueco } from "../apps/plaza/barra-foto.ts";

test("cooldown math: whole seconds rounded up (never 0 while cooling), the pending part 0..1", () => {
  assert.deepEqual([2000, 1999, 1001, 1000, 1, 0].map(segundosEnteros), [2, 2, 2, 1, 1, 1]);
  assert.equal(fraccionPendiente(2000, 2000), 1); assert.equal(fraccionPendiente(500, 2000), 0.25);
  assert.equal(fraccionPendiente(0, 2000), 0); assert.equal(fraccionPendiente(-5, 2000), 0); assert.equal(fraccionPendiente(100, 0), 0); assert.equal(fraccionPendiente(9000, 2000), 1);
});

// a tiny stand-in for the slot button: enough DOM for pintarEnfriaHueco
function boton() {
  const hijos: { className: string; textContent: string; remove(): void }[] = [], clases = new Set<string>(), estilo = new Map<string, string>(), attrs = new Map<string, string>();
  const b = {
    dataset: { nombre: "Slot 3: Dash" } as Record<string, string | undefined>,
    classList: { add: (c: string) => clases.add(c), remove: (c: string) => clases.delete(c), contains: (c: string) => clases.has(c) },
    style: { setProperty: (k: string, v: string) => estilo.set(k, v), removeProperty: (k: string) => estilo.delete(k) },
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    querySelector: (_s: string) => hijos[0] ?? null,
    append: (e: (typeof hijos)[number]) => hijos.push(e),
  };
  return { b: b as unknown as HTMLElement, hijos, clases, estilo, attrs, raw: b };
}
test("a cooling slot: darkened with a falling --enfria, a whole-seconds number, a reader hears «recharging N s» on top of the slot's own name; ready = clean", () => {
  const prev = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = { createElement: () => { const e = { className: "", textContent: "", remove() { s.hijos.splice(s.hijos.indexOf(e), 1); }, setAttribute() {} }; return e; } };
  const s = boton();
  try {
    const r = (s: string) => `recharging ${s} s`;
    pintarEnfriaHueco(s.b, 2000, "Dash", r);
    assert.ok(s.clases.has("enfriando")); assert.equal(s.estilo.get("--enfria"), "1.000"); assert.equal(s.hijos[0].textContent, "2"); assert.equal(s.attrs.get("aria-label"), "Slot 3: Dash. recharging 2 s");
    pintarEnfriaHueco(s.b, 1000, "Dash", r);
    assert.equal(s.estilo.get("--enfria"), "0.500", "half gone (the whole length is the longest time seen)"); assert.equal(s.hijos[0].textContent, "1");
    pintarEnfriaHueco(s.b, 0, "Dash", r);
    assert.equal(s.clases.has("enfriando"), false); assert.equal(s.estilo.has("--enfria"), false); assert.equal(s.hijos.length, 0); assert.equal(s.attrs.get("aria-label"), "Slot 3: Dash", "the slot's own name comes back, not the bare action label");
    s.attrs.clear(); pintarEnfriaHueco(s.b, 0, "Dash", r); assert.equal(s.attrs.size, 0, "ready and already clean: nothing is touched");
  } finally { (globalThis as { document?: unknown }).document = prev; }
});

test("object pictures: the jetpack has a drawn one (constant SVG, no script, no outside text); unknown classes have none", () => {
  const j = fotoDeClase("jetpack");
  assert.match(j, /^<svg [^>]*viewBox="0 0 24 24"/); assert.doesNotMatch(j, /<script|on\w+=|href=/i);
  assert.equal(fotoDeClase("nada"), ""); assert.equal(fotoDeClase(undefined), ""); assert.equal(fotoDeClase("constructor"), "", "no prototype keys");
});

test("slot names say plainly what pressing does; the fishing reel-in names the E key's job, the fight hit says it is the fight", () => {
  assert.equal(nombreClaro("golpear", "Hit", true), "Hit the nearest creature (fight)");
  assert.equal(nombreClaro("golpear", "Golpear", false), "Golpear a la criatura más cercana (pelea)");
  assert.equal(nombreClaro("bailar", "Dance", true), "Dance", "no entry: the action's own label");
  assert.equal(nombreClaro("toString", "x", true), "x");
  for (const [id, [en, es]] of Object.entries(NOMBRE_EN_HUECO)) assert.ok(en.length > 4 && es.length > 4 && en !== es, id);
  assert.equal(tituloDeHueco("3", "Dash forward", "Dash"), "3 · Dash forward — Dash");
  assert.equal(tituloDeHueco("⇧2", "Dance", undefined), "⇧2 · Dance");
});
