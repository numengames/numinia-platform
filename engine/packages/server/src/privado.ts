// privado: a private world — only the people of its community enter it. The setting comes from where the world is hosted
// (MOTOR_PRIVADO=si, read at start), never from the world's own chat, so nobody inside can open it again. «Its community» is
// whoever numinia.com hands a world pass with «enter-worlds» to (pase.ts), plus the members this world keeps itself; a visitor
// without either is told why and taken out at once (roles-mundo.ts, the same gate as «members only»). Pure: no clock, no I/O.

import { EMISOR_DEFECTO } from "./pase.ts";

/** What a visitor of a private world reads before being taken out: why, and where to come in from. */
export const textoPrivado = (emisor: string): string => `Este mundo es privado: solo entra la gente de su comunidad. Entra desde ${emisor} con tu cuenta.`;
export const TEXTO_PRIVADO = textoPrivado(EMISOR_DEFECTO);
/** What `/solo-miembros no` answers in a private world: the setting is not the chat's. */
export const textoPrivadoFijo = (emisor: string): string => `Este mundo es privado desde donde se aloja: se abre o se cierra allí (en ${emisor}, Gestión del mundo › Quién entra), no desde el chat.`;
export const TEXTO_PRIVADO_FIJO = textoPrivadoFijo(EMISOR_DEFECTO);

/** MOTOR_PRIVADO: «si» (or «sí») = private, unset, empty or «no» = as before. A private world needs numinia.com's passes
 * (MOTOR_PASE_CLAVE): without them its community could never come in, so that start is refused with what to fix (fail closed),
 * and so is any other value (a typo must never leave a private world open). */
export function leerPrivado(valor: string | undefined, conPase: boolean): { ok: true; privado: boolean } | { ok: false; error: string } {
  const v = (valor ?? "").trim().toLowerCase();
  if (v === "" || v === "no") return { ok: true, privado: false };
  if (v !== "si" && v !== "sí") return { ok: false, error: `MOTOR_PRIVADO debe ser «si» o «no» (dice «${[...v].slice(0, 12).join("")}»)` };
  if (!conPase) return { ok: false, error: "MOTOR_PRIVADO=si necesita MOTOR_PASE_CLAVE y MOTOR_PASE_MUNDO: sin los pases de numinia.com nadie de su comunidad podría entrar" };
  return { ok: true, privado: true };
}
