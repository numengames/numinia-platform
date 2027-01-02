// The Book's door to the action bar: putting an action on a slot. The bar itself (the slots, their keys, what they hold, the saving) is
// barra-huecos.ts; this file only reaches it, and reads the answer for a person. The bar's module loads late and on demand, and when a
// build does not have it the page says so in a short line instead of failing: the glob below finds the file when it exists and nothing when it does not.
import { tx } from "../../packages/feature/src/idioma.ts";

/** The answer of an order to the bar: done, or why not (a line a person can read). */
export type Res = { ok: true } | { ok: false; why: string };
export type Carga = { tipo: "accion" | "objeto"; id: string };
/** `barra-huecos.ts` as far as the Book needs it: `fila` and `hueco` count from 0 (slot 1 of the first row is `(0, 0)`). */
export type ModuloBarra = {
  soltarEnHueco(fila: number, hueco: number, carga: Carga): Res;
  inicial?: typeof import("./barra-huecos.ts").inicial;
  medidasDeLaBarra?: typeof import("./barra-huecos.ts").medidasDeLaBarra;
};
export type CargadorBarra = () => Promise<ModuloBarra | null>;

/** What marks a slot of the bar in the page (the pointer drag of a finger finds the slot under it by these two attributes: row and slot, from 0). */
export const ATR_FILA = "data-barra-fila";
export const ATR_HUECO = "data-barra-hueco";

/** The bar's module, or null when this build has none. A literal glob: the bundler turns it into a lazy chunk (or an empty map). */
export const cargadorDeLaBarra: CargadorBarra = async () => {
  const hay = import.meta.glob("./barra-huecos.ts") as Record<string, () => Promise<unknown>>;
  const abre = Object.values(hay)[0];
  const m = abre ? ((await abre()) as Partial<ModuloBarra>) : null;
  return typeof m?.soltarEnHueco === "function" ? (m as ModuloBarra) : null;
};

/** The slot under a point, from the marks above (`el` = what `document.elementFromPoint` found); null when it is not a slot. */
export function huecoDeElemento(el: { closest(sel: string): { getAttribute(n: string): string | null } | null } | null): { fila: number; hueco: number } | null {
  const h = el?.closest(`[${ATR_HUECO}]`);
  if (!h) return null;
  const hueco = Number(h.getAttribute(ATR_HUECO)), fila = Number(h.getAttribute(ATR_FILA) ?? 0);
  return Number.isInteger(hueco) && hueco >= 0 && Number.isInteger(fila) && fila >= 0 ? { fila, hueco } : null;
}

/** Put an action on a slot and say what happened, in a line for the page's live region. */
export async function ponerEnLaBarra(nombre: string, fila: number, hueco: number, id: string, cargar: CargadorBarra = cargadorDeLaBarra): Promise<{ ok: boolean; texto: string }> {
  let m: ModuloBarra | null = null;
  try { m = await cargar(); } catch { m = null; }
  if (!m) return { ok: false, texto: tx("The action bar is not ready in this page yet.", "La barra de acciones aún no está lista en esta página.") };
  let r: Res;
  try { r = m.soltarEnHueco(fila, hueco, { tipo: "accion", id }); } catch { return { ok: false, texto: tx("That slot did not take it.", "Ese hueco no la ha aceptado.") }; }
  if (r.ok) return { ok: true, texto: tx(`${nombre} is on slot ${numeroDeHueco(hueco)}${fila > 0 ? `, row ${fila + 1}` : ""}.`, `${nombre} está en el hueco ${numeroDeHueco(hueco)}${fila > 0 ? `, fila ${fila + 1}` : ""}.`) };
  return { ok: false, texto: r.why };
}

/** The number a person reads on a slot: 1…9, then 0 (the keys of the bar). */
export const numeroDeHueco = (hueco: number): string => (hueco === 9 ? "0" : String(hueco + 1));
/** The slot a digit key means (`"1"` → 0 … `"9"` → 8, `"0"` → 9), or -1. */
export const huecoDeTecla = (tecla: string): number => (/^[0-9]$/.test(tecla) ? (tecla === "0" ? 9 : Number(tecla) - 1) : -1);
