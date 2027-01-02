// ordenes: the short orders a character with a script decides in code, before any brain («sígueme», «quieta», «pasea», «saluda», «baila»).
// ONE pure decision for every door a person talks through (near chat, zone chat, «/name text», the «Talk» button, a recorded voice clip):
// guion.ts uses it; a host that hears words by another road (a speech ear) calls `Guion.llamada`, which uses it too. No I/O, no state.

export const ORDEN_MAX_PALABRAS = 6;           // a short order (AGW-013); longer is conversation

type ModoOrden = "pasear" | "seguir" | "quieta" | "saludar" | "bailar";

/** Lower case, no accents, only letters and digits separated by single spaces. */
export const normal = (t: string): string => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
export const tiene = (frase: string, palabra: string): boolean => ` ${frase} `.includes(` ${palabra} `);

const ORDENES: readonly { modo: ModoOrden; palabras: readonly string[] }[] = [
  { modo: "seguir", palabras: ["sigueme", "ven", "acompaname", "ven conmigo"] },
  { modo: "quieta", palabras: ["quieta", "quieto", "espera", "alto", "detente", "quedate"] }, // never «para»: it is a preposition (SABER §3.5)
  { modo: "pasear", palabras: ["pasea", "sigue paseando", "vuelve", "continua", "puedes irte"] },
  { modo: "saludar", palabras: ["saluda"] },
  { modo: "bailar", palabras: ["baila"] },
];

/** Words that only soften an order; dropped before matching («Lía, sígueme por favor»). */
const CORTESIA: ReadonlySet<string> = new Set(["por", "favor", "porfa", "porfavor", "anda", "oye", "venga", "vale", "ya"]);

/** The mode a short order asks for, or null (it is conversation). `nombre` is how the character is called: its first word is dropped from the
 * phrase wherever it is. `estricta` (a brain is plugged in): the order must BE the phrase («sígueme», «quieta ya»), not a word inside a request
 * («vuelve a poner la mesa»); without a brain any of its words inside a short phrase counts, as it always did. */
export function ordenDe(texto: string, nombre: string, estricta = true): ModoOrden | null {
  const llamada = normal(nombre).split(" ")[0] ?? "";
  const resto = normal(texto).split(" ").filter((w) => w !== "" && w !== llamada);
  if (resto.length === 0 || resto.length > ORDEN_MAX_PALABRAS) return null;
  const util = resto.filter((w) => !CORTESIA.has(w));
  const frase = util.join(" ");
  if (frase === "") return null;
  const es = (p: string) => (estricta ? frase === p || (frase.startsWith(`${p} `) && util.length <= 3) : tiene(frase, p));
  return ORDENES.find((x) => x.palabras.some(es))?.modo ?? null;
}
