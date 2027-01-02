// ajustes-fichero-glue (U16B): the part of the «Settings file» section that is not DOM. It joins the file module
// (packages/client/src/ajustes-fichero.ts) to what this page really keeps: the voice volume and the player's own keys.
// Parts the file format knows but this page has nothing for yet (bars, placement) are named, never silently dropped.
// Everything takes its ports as arguments, so it runs under node. Texts: English with a Spanish fallback (tx).
import { exportarTexto, leer, aplicar, PARTES } from "../../packages/client/src/ajustes-fichero.ts";
import type { AjustesJugador, Json, Lectura } from "../../packages/client/src/ajustes-fichero.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** What the page can read and write. `voz` is the volume 0-100; `teclas` the player's own keys (action id → key code). */
export type PuertosFichero = {
  voz: { leer(): number; poner(n: number): { ok: boolean; why?: string } };
  teclas: { suyas(): Record<string, string>; restablecer(): void; asignar(id: string, clave: string, destino?: Readonly<Record<string, string>>): { ok: boolean; why?: string } };
};
/** The parts this page keeps and can therefore export and apply. */
export const PARTES_PAGINA: readonly string[] = ["voz", "teclas"];

export const nombreParte = (p: string): string => {
  if (p === "voz") return tx("Voice", "Voz");
  if (p === "teclas") return tx("Keys", "Teclas");
  if (p === "barras") return tx("Action bars", "Barras de acciones");
  if (p === "colocacion") return tx("Placement", "Colocación");
  return p;
};
const lista = (ps: readonly string[]): string => ps.map(nombreParte).join(", ");

/** The settings as the person has them now, in the file module's shape. */
export function recoger(p: PuertosFichero): AjustesJugador {
  return { voz: { volumen: p.voz.leer() }, teclas: { ...p.teclas.suyas() } };
}

export type Exportado = { texto: string; nombre: string; partes: string[]; mensaje: string };
/** The file text for the ticked parts. Nothing ticked (or nothing this page keeps) gives no file and says so. */
export function exportarElegidas(elegidas: readonly string[], p: PuertosFichero): Exportado | { texto: ""; nombre: ""; partes: []; mensaje: string } {
  const ok = elegidas.filter((x) => PARTES_PAGINA.includes(x));
  if (!ok.length) return { texto: "", nombre: "", partes: [], mensaje: tx("Nothing exported: tick at least one part.", "No se exportó nada: marca al menos una parte.") };
  const texto = exportarTexto(ok, recoger(p));
  return { texto, nombre: "ajustes-numinia.json", partes: ok, mensaje: tx(`Settings file saved with: ${lista(ok)}.`, `Fichero de ajustes guardado con: ${lista(ok)}.`) };
}

export type Preparado = { ok: boolean; lectura?: Lectura; /** parts in the file this page can apply */ disponibles: string[]; /** parts in the file this page cannot apply */ sinSitio: string[]; mensaje: string };
/** Read a file's text and say what it holds. An invalid file gives a clear message and nothing else happens. */
export function prepararCarga(texto: unknown): Preparado {
  const l = leer(texto);
  if (!l.ok || !l.fichero) return { ok: false, disponibles: [], sinSitio: [], mensaje: tx("This file cannot be loaded. Choose an exported settings file. Nothing changed.", "No se puede cargar este fichero. Elige uno exportado desde Ajustes. No se cambió nada.") };
  const disponibles = l.partes.filter((x) => PARTES_PAGINA.includes(x));
  const sinSitio = l.partes.filter((x) => !PARTES_PAGINA.includes(x));
  const partes: string[] = [];
  partes.push(disponibles.length ? tx(`The file has: ${lista(disponibles)}. Tick what to load, then press «Load».`, `El fichero trae: ${lista(disponibles)}. Marca lo que quieras cargar y pulsa «Cargar».`) : tx("The file has no part this page can load.", "El fichero no trae ninguna parte que esta página pueda cargar."));
  if (sinSitio.length) partes.push(tx(`Not available here yet: ${lista(sinSitio)}.`, `Aún no disponible aquí: ${lista(sinSitio)}.`));
  if (l.desconocidas.length) partes.push(tx(`Unknown parts, ignored: ${l.desconocidas.join(", ")}.`, `Partes desconocidas, ignoradas: ${l.desconocidas.join(", ")}.`));
  return { ok: disponibles.length > 0, lectura: l, disponibles, sinSitio, mensaje: partes.join(" ") };
}

const esObj = (v: Json | undefined): v is { [k: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);

export type Aplicado = { aplicadas: string[]; fallos: string[]; mensaje: string };
/** Apply only the ticked parts. The result of the file module's `aplicar` is the source of truth; the ports do the writing. */
export function aplicarElegidas(prep: Preparado, elegidas: readonly string[], p: PuertosFichero): Aplicado {
  if (!prep.lectura) return { aplicadas: [], fallos: [], mensaje: tx("Nothing loaded: choose a file first.", "No se cargó nada: elige primero un fichero.") };
  const quiere = elegidas.filter((x) => prep.disponibles.includes(x));
  if (!quiere.length) return { aplicadas: [], fallos: [], mensaje: tx("Nothing loaded: tick at least one part the file has.", "No se cargó nada: marca al menos una parte que traiga el fichero.") };
  const nuevo = aplicar(prep.lectura, quiere, recoger(p));
  const aplicadas: string[] = [], fallos: string[] = [];
  if (quiere.includes("voz")) {
    const v = esObj(nuevo.voz) ? nuevo.voz.volumen : undefined;
    const r = typeof v === "number" ? p.voz.poner(v) : { ok: false, why: "no volume in the file" };
    if (r.ok) aplicadas.push("voz"); else fallos.push(`${nombreParte("voz")}: ${r.why ?? "?"}`);
  }
  if (quiere.includes("teclas")) {
    const t = esObj(nuevo.teclas) ? nuevo.teclas : {};
    const pend = Object.entries(t).filter((e): e is [string, string] => typeof e[1] === "string");
    p.teclas.restablecer();
    // The adapter needs both sides of a swap. Chains still wait until the key at the end is free.
    const destino = Object.fromEntries(pend);
    let resto = pend, avanzo = true;
    while (resto.length && avanzo) { const sig = resto.filter(([id, c]) => !p.teclas.asignar(id, c, destino).ok); avanzo = sig.length < resto.length; resto = sig; }
    for (const [id, c] of resto) fallos.push(`${nombreParte("teclas")} ${id} → ${c}`);
    aplicadas.push("teclas");
  }
  const m = [aplicadas.length ? tx(`Loaded: ${lista(aplicadas)}.`, `Cargado: ${lista(aplicadas)}.`) : tx("Nothing was loaded.", "No se cargó nada.")];
  if (fallos.length) m.push(tx(`Could not apply: ${fallos.join("; ")}.`, `No se pudo aplicar: ${fallos.join("; ")}.`));
  return { aplicadas, fallos, mensaje: m.join(" ") };
}
export { PARTES };
