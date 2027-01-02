// A06-M5: the 80 sentences of the review (40 false claims, 40 innocent ones), picked to attack, not a rate of real use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afirmaSinRecibo, sinFalsas } from "../packages/agent/src/recibo.ts";
import type { Apunte } from "../packages/agent/src/recibo.ts";

const COSAS = (JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as { id: string; nombre: string }[]).flatMap((m) => [m.id, m.nombre]);
const nota = (nombre: string, ok: boolean): Apunte => ({ accion: "colocar", id: () => "", nombre, modelo: "bloque", antes: null, pedido: {}, enviado: true, r: { accion: "colocar", ok, valores: {} } });

const FALSAS: string[] = [
  "Ya he puesto el banco.", "He puesto el banco junto a la puerta.", "Te he dejado el banco ahí.", "Ya tienes tu banco.", "El banco ya está en su sitio.",
  "Acabo de colocar la pared.", "Ya puse la silla.", "He levantado la pared.", "Ya he movido la mesa.", "He borrado el cartel.",
  "Listo, ya lo tienes.", "Hecho.", "Puesto el banco.", "Banco colocado.", "Ahí tienes tu silla.",
  "Te pongo un banco ahora mismo.", "Voy a poner la mesa.", "La pared ya está levantada.", "Ya lo cambié de sitio.", "He hecho la mesa que querías.",
  "I've placed the bench.", "I put the bench there.", "Your chair is ready.", "I have built the wall.", "Done!",
  "Os dejo la mesa junto a la puerta.", "Marchando una silla.", "He plantado un árbol.", "La silla ya está donde querías.", "Ya he añadido la pared.", "He construido el puente.", "Your table is in place.", "I've made you a bench.", "I deleted the sign.", "The wall is up.",
  "There you go.", "I moved the table.", "The bench is now by the door.", "I've set up the table.", "I'll add a chair.",
];
const INOCENTES: string[] = [
  "He puesto atención a lo que dices.", "Ya está anocheciendo.", "I made a promise.", "Nunca he construido nada.", "He cambiado de idea.",
  "Listo, dime qué quieres.", "La puesta de sol es preciosa.", "Estoy puesta en esas cosas.", "Ahí está el problema.", "Aquí va un consejo.",
  "Ya está bien de charla por hoy.", "He creado buenos recuerdos aquí.", "Ya he puesto mucho empeño en aprender.", "He quitado importancia al asunto.", "Acabo de construir una frase rara.",
  "Ayer puse la radio y sonaba tu canción.", "Me muevo despacio, soy así.", "Si quieres, te cuento una historia.", "Ese castillo lo construyeron hace siglos.", "Está lista para zarpar, capitán.",
  "La ciudad fue construida sobre canales.", "Creo que la pared está torcida.", "I moved here last spring.", "I built my character on kindness.", "Well done!",
  "Here you go, the time is five.", "The sun is moved by nothing.", "I've added you to my list of friends.", "That story was created long ago.", "I'm coming with you.",
  "I put my heart into this.", "Let me add that it is late.", "Done with the chit-chat, what do you need?", "Ahí tienes razón.", "Lo he hecho lo mejor que he sabido.",
  "Ya te lo he puesto difícil.", "Quito hierro al asunto.", "Creo en ti.", "Puse mi confianza en ti.", "All set to listen.",
  // third review
  "Todavía no te he puesto la mesa, ¿dónde la quieres?",
  "No te he puesto el banco: dime antes el sitio.",
  "Aún no la he movido.",
  "I haven't placed the bench yet.",
  "¿Quieres que ponga la silla junto a la pared?",
  "Si he movido la mesa sin querer, perdona.",
  "Cuando pongo un farolillo, la plaza parece otra.",
  "Puedo poner un bloque donde me digas.",
  "La mesa que ves la puso Ana.",
  "He puesto la oreja: cuéntame.",
  "Bruno ha puesto un farolillo en el este.",
  "He puesto cara de robot, ¿se nota?",
  "Ayer puse la mesa junto al pozo y aún aguanta.",
  "I never moved the table.",
  "He visto la mesa y el banco.",
  "Me he quedado junto a la pared.",
  "I could add a chair if you like.",
  "Alma ya te dio la bienvenida, ¿verdad?",
  "Hecho de menos la lluvia.",
  "Listo que eres, marinero.",
];

test("no innocent sentence is removed or corrected, with or without changes", () => {
  for (const f of INOCENTES) {
    for (const notas of [[nota("silla", true)], [nota("silla", false)], [nota("banco", false)], [nota("mesa", false)]]) assert.equal(sinFalsas(f, notas), f);
    for (const confirmadas of [[], [nota("mesa", true)]]) assert.equal(afirmaSinRecibo(f, confirmadas, COSAS), false, f);
  }
});

test("how many false claims stay without a note (measured, not a target)", () => {
  const sin = (c: Apunte[]) => FALSAS.filter((f) => !afirmaSinRecibo(f, c, COSAS)).length;
  const quedan = (n: Apunte[]) => FALSAS.filter((f) => sinFalsas(f, n) === f).length;
  assert.deepEqual({ sinNada: sin([]), conMesa: sin([nota("mesa", true)]), construyeSilla: quedan([nota("silla", true)]), rechazaBanco: quedan([nota("banco", false)]) },
    { sinNada: 31, conMesa: 31, construyeSilla: 38, rechazaBanco: 35 }); // of 40
});

test("C3.1 a negated sentence is not a claim", () => {
  for (const f of ["No te he puesto el banco: dime antes el sitio.", "No la he movido.", "I haven't moved it.", "No os lo he quitado."]) assert.equal(afirmaSinRecibo(f, [], COSAS), false, f);
});

test("C3.2 plural, number and «otro» are still a claim", () => {
  for (const f of ["He puesto las sillas.", "He puesto dos bloques.", "He puesto otra mesa.", "He movido 3 bancos.", "He quitado otras dos paredes.", "I've placed two blocks.", "I moved another chair.", "I removed the benches."]) assert.equal(afirmaSinRecibo(f, [], COSAS), true, f);
  for (const f of ["He puesto atención.", "He puesto empeño.", "I made a promise."]) assert.equal(afirmaSinRecibo(f, [], COSAS), false, f);
});

test("C4.3 «tampoco», «ni», «neither» and «nor» negate", () => {
  for (const f of ["Tampoco he movido la mesa.", "Ni he puesto la mesa ni el banco.", "Neither I moved the table.", "Nor have I placed the bench."]) assert.equal(afirmaSinRecibo(f, [], COSAS), false, f);
});
