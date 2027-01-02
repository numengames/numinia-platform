// clave — how a typed answer is made comparable before it is hashed (and how the designer's tool makes the same thing).
// Pure and deterministic: accents and case do not matter, nor do spaces, punctuation or emoji. «¿Módelo!» == «modelo».
// Letters of any script and digits are kept; everything else separates words. `ñ` loses its tilde like any other accent.

/** The most bytes of a typed answer the verb accepts (longer is refused before any work). */
export const RESPUESTA_MAX_BYTES = 64;

/** The comparable form of an answer: NFD, no combining marks, lower case, only letters/digits, single spaces, trimmed. */
export function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
