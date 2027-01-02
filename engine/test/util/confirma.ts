// D-186 in tests: what an AI asks and cannot be undone waits for a person's yes. One round: the AI asks and is held (told so, nothing moves),
// a person answers with the number THEY were told, and what the AI is refused after that answer comes back ([] = nothing).
import assert from "node:assert/strict";

export const ESPERA = {
  es: "Falta el sí de una persona: ya se lo he pedido a quien puede darlo aquí. No lo repitas.",
  en: "It needs a person's yes: I have asked those who may give it here. Do not repeat it.",
};

/** The number in the last notice that asks for an answer. */
export const numeroPedido = (avisos: readonly string[]): string | undefined => avisos.join("\n").match(/\/confirmar (\d+)(?![\s\S]*\/confirmar \d)/)?.[1];

export function trasContestar(
  ia: { rechazos: string[] }, persona: { avisos: string[]; orden: (texto: string) => void }, pide: () => void, foto: () => string,
  o: { respuesta?: "confirmar" | "denegar"; idioma?: "es" | "en" } = {},
): string[] {
  const antes = foto(), n = ia.rechazos.length, oidos = persona.avisos.length;
  pide();
  assert.deepEqual(ia.rechazos.slice(n), [ESPERA[o.idioma ?? "es"]], "held for a person");
  assert.equal(foto(), antes, "nothing is done before the answer");
  const numero = numeroPedido(persona.avisos.slice(oidos));
  assert.ok(numero, "a person was asked, with a number");
  persona.orden(`/${o.respuesta ?? "confirmar"} ${numero}`);
  if (o.respuesta === "denegar") assert.equal(foto(), antes, "a no does nothing");
  return ia.rechazos.slice(n + 1);
}
