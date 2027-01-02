// ordenDe (agent/src/ordenes.ts): the ONE decision of the short orders. It must give what Guion.oir decided before it was extracted (the reference
// below is that code, frozen), except for the courtesy words, which are now dropped before matching when a brain is plugged in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ORDEN_MAX_PALABRAS, ordenDe } from "../packages/agent/src/ordenes.ts";
import { normal as normalGuion, ordenDe as ordenDeGuion } from "../packages/agent/src/guion.ts";

const ANTES = [
  { modo: "seguir", palabras: ["sigueme", "ven", "acompaname", "ven conmigo"] },
  { modo: "quieta", palabras: ["quieta", "quieto", "espera", "alto", "detente", "quedate"] },
  { modo: "pasear", palabras: ["pasea", "sigue paseando", "vuelve", "continua", "puedes irte"] },
  { modo: "saludar", palabras: ["saluda"] },
  { modo: "bailar", palabras: ["baila"] },
];
const norm = (t: string) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
const tiene = (f: string, p: string) => ` ${f} `.includes(` ${p} `);
/** The code that was inside Guion.oir (after the name was found in the text). */
function antes(texto: string, llamada: string, conCerebro: boolean): string | null {
  const resto = norm(texto).split(" ").filter((w) => w !== llamada);
  if (resto.length > ORDEN_MAX_PALABRAS) return null;
  const frase = resto.join(" ");
  const es = (p: string) => (conCerebro ? frase === p || (frase.startsWith(`${p} `) && resto.length <= 3) : tiene(frase, p));
  return ANTES.find((x) => x.palabras.some(es))?.modo ?? null;
}

const CORPUS = [
  "Lía, sígueme", "Lía sigueme", "SÍGUEME", "Lía, ven", "Lía, ven conmigo", "Lía, acompáñame", "Lía, quieta", "Lía, quieto", "Lía, quédate aquí",
  "Lía, espera", "Lía, alto", "Lía, detente", "Lía, pasea", "Lía, sigue paseando", "Lía, vuelve", "Lía, continúa", "Lía, puedes irte", "Lía, saluda",
  "Lía, baila", "Lía, vuelve a poner la mesa del centro", "Lía, ¿qué tal estás hoy?", "Lía", "", "Lía, para el coche", "Lía, cuéntame cómo funciona el juez de continuidad",
  "Lía ven aquí ahora mismo mismo mismo", "Lía, quieta aquí", "Lía, baila un poco", "Lía, sígueme hasta la plaza del norte mañana",
];

test("ordenDe gives what Guion.oir decided before the extraction, with and without a brain", () => {
  for (const conCerebro of [false, true]) {
    for (const texto of CORPUS) assert.equal(ordenDe(texto, "Lía", conCerebro), antes(texto, "lia", conCerebro), `«${texto}» ${conCerebro ? "con cerebro" : "sin cerebro"}`);
  }
});

test("courtesy words never hide an order from a brain's door, and never make one out of nothing", () => {
  assert.equal(ordenDe("Lía, ven conmigo, por favor", "Lía"), "seguir");
  assert.equal(ordenDe("Lía, sígueme por favor", "Lía"), "seguir");
  assert.equal(ordenDe("Lía, quieta ya", "Lía"), "quieta");
  assert.equal(ordenDe("Lía, por favor", "Lía"), null);
  assert.equal(ordenDe("vale", "Lía"), null);
  assert.equal(ordenDe("Lía, vuelve a poner la mesa, por favor", "Lía"), null, "a request stays conversation");
});

test("the engine exports the same function Guion uses, and a full name is called by its first word", () => {
  assert.equal(ordenDeGuion, ordenDe);
  assert.equal(normalGuion("¡Lía, SÍGUEME!"), "lia sigueme");
  assert.equal(ordenDe("Lía, sígueme", "Lía Pérez"), "seguir");
});
