// ficha-mundo (H7): the seam between the features' `ficha-mundo` piece (features/ficha-mundo/server.ts) and the server, which owns the
// world's ficha (aventura/ficha.json), the door's aforo and the page's <title>. A package cannot import features/, so the piece hangs this
// object on itself (`ficha`) and the server finds it in the list of parts it was given (packages/server/src/server.ts).
import type { ServerPart } from "./index.ts";

/** Who may show things on the world's screens: those who direct or rule it (the default), or everyone in it. */
export type Compartir = "moderadores" | "todos";
/** Anything that is not exactly «todos» (no sheet, no field, no settings piece) is the prudent value. */
export const compartirDe = (v: unknown): Compartir => (v === "todos" ? "todos" : "moderadores");
/** Where the server says it: the `compartir` field of the settings piece's state (other pieces and the instance read it there). */
export const AJUSTES_ESTADO = { feature: "ficha-mundo", clave: "ajustes" } as const;

/** What an owner sets and every page reads. "" = not set (the file then lacks the key); `aforo` 0 = no limit of its own (the engine's capacity).
 * `compartir` omitted or "" = the caller does not set it: the current value stays. */
export type AjustesMundo = { nombre: string; portada: string; avatar: string; aforo: number; compartir?: string; /** EFX1: the journey of the loading screen; undefined = leave what the file has, null = remove it (the house default). */ viaje?: CambioViaje | null };
/** EFX1: what an owner sets for the loading screen's journey; `frase` "" = the world's name. Validated by packages/schema/src/viaje.ts. */
export type CambioViaje = { estilo: string; colores: [string, string]; frase: string };
/** What the server adds for the panel: the engine's capacity (the most `aforo` can really mean), how many are inside, and whether the change can be written. */
export type AjustesMundoVivo = Omit<AjustesMundo, "viaje"> & { compartir: Compartir; capacidad: number; dentro: number; guardado: boolean; /** EFX1: the journey as the page plays it (defaults filled in) and whether the sheet sets one itself. */ viaje: CambioViaje & { propio: boolean } };
export type CambioAjustes = { ok: true; ajustes: AjustesMundoVivo } | { ok: false; texto: string };
export type EnlaceFicha = {
  /** The server hands what it owns, before the instance starts. */
  conectar(s: { ajustes(): AjustesMundoVivo; cambiar(c: AjustesMundo, quien: string): CambioAjustes; /** Change only who may share. */ compartir(valor: Compartir, quien: string): CambioAjustes }): void;
};
export type ParteConFicha = ServerPart & { ficha: EnlaceFicha };
export const conFicha = (p: ServerPart): p is ParteConFicha => p.feature.id === "ficha-mundo" && typeof (p as Partial<ParteConFicha>).ficha?.conectar === "function";
