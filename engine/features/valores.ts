// Shared readers of loose values for the features: a number, a text cut to a byte limit, a text folded for matching.

import { cortarBytes } from "../packages/feature/src/plano.ts";
/** A finite number, or a non-blank string that reads as one; anything else is null. */
export const num = (v: unknown): number | null => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v)) ? Number(v) : null;

/** One clean line of at most `max` UTF-8 bytes: see packages/feature/src/plano.ts. */
export { cortarBytes as cortar };

/** A text without accents, lower case and trimmed, to compare what people type. */
export const plano = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
