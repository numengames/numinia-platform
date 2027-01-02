// ficha-viva (H7): the world's ficha (aventura/ficha.json, ficha@1) while the server runs. The file is the truth (file over app): the owner
// sets the title, cover, everyone's default avatar and the people limit from the settings panel, this validates the change with
// the same rules the file has at start (aventura.ts validarFicha), writes ONLY those keys (every other key — descripcion, tema, audio, notas — kept
// verbatim) atomically, and from then on the server reads the new values: the door's aforo, GET /status, the page's <title>. Nobody
// inside is put out when the limit drops below how many there are; the next one finds the door closed (CIERRE_LLENO).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compartirDe } from "../../feature/src/index.ts";
import type { AjustesMundo, AjustesMundoVivo, CambioAjustes, Compartir } from "../../feature/src/index.ts";
import { FICHA, FICHA_FICHERO, FICHA_PORTADA, validarFicha } from "./aventura.ts";
import type { Ficha } from "./aventura.ts";
import { escribirMundo } from "./mundo.ts";
import { VIAJE_DEFECTO, viajeDeFicha } from "../../schema/src/viaje.ts";
import { IDIOMA_DEFECTO, leerTraduccion, rutaTraducida } from "./idiomas.ts";

export type OpcionesFichaViva = {
  /** The adventure folder (where ficha.json lives); null = the world has none: a change lasts until the server restarts. */
  aventura: string | null;
  ficha: Ficha | null;
  /** The engine's capacity: the most people `aforo` can really mean. */
  maxPlayers: number;
  /** Does this server have the picture (the house library or datos/activos/)? */
  tieneImagen(sha256: string, ext: string): boolean;
  /** How many are inside right now. */
  dentro(): number;
  log(l: string): void;
  /** The world's name changed (the page's <title>). */
  alCambiarNombre?(nombre: string | null): void;
  escribir?: (dir: string, fichero: string, datos: unknown, o: { nuevo: boolean }) => void;
};

/** The name a sheet gets if it is born from a change that brings none. */
const NOMBRE_SIN_FICHA = "Mundo";

export function crearFichaViva(o: OpcionesFichaViva) {
  let ficha = o.ficha;
  const escribir = o.escribir ?? ((dir, fichero, datos, op) => escribirMundo(dir, o.log)(fichero, datos, op));
  const ajustes = (): AjustesMundoVivo => ({
    nombre: ficha?.nombre ?? "", portada: ficha?.portada ?? "", avatar: ficha?.avatar ?? "",
    aforo: ficha?.aforo ?? 0, compartir: compartirDe(ficha?.compartir), capacidad: o.maxPlayers, dentro: o.dentro(), guardado: o.aventura !== null,
    viaje: (() => { const v = viajeDeFicha(ficha); return { estilo: (v ?? VIAJE_DEFECTO).estilo, colores: [...(v ?? VIAJE_DEFECTO).colores] as [string, string], frase: v?.frase ?? "", propio: v !== null }; })(),
  });
  /** How many may be inside at once: the world's aforo under the engine's capacity. */
  const aforo = (): number => Math.min(ficha?.aforo ?? o.maxPlayers, o.maxPlayers);

  /** The file as it is now: every key we do not own stays exactly as written. */
  function leerFichero(): { ok: true; base: Record<string, unknown>; existia: boolean } | { ok: false; texto: string } {
    if (!o.aventura) return { ok: true, base: ficha ? { ...ficha } : {}, existia: false };
    const ruta = join(o.aventura, FICHA_FICHERO);
    if (!existsSync(ruta)) return { ok: true, base: {}, existia: false };
    try {
      const crudo: unknown = JSON.parse(readFileSync(ruta, "utf8"));
      if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return { ok: false, texto: `${FICHA_FICHERO} no es un objeto JSON: arréglalo a mano antes de usar el panel.` };
      return { ok: true, base: crudo as Record<string, unknown>, existia: true };
    } catch { return { ok: false, texto: `${FICHA_FICHERO} no es JSON válido: arréglalo a mano antes de usar el panel (el panel no lo pisa).` }; }
  }
  /** Write the sheet; why it could not be done, or "" when done (or when there is no folder to write in). */
  function guardarFichero(siguiente: Record<string, unknown>, existia: boolean): string {
    if (!o.aventura) { o.log("[ficha] sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie"); return ""; }
    try { escribir(o.aventura, FICHA_FICHERO, siguiente, { nuevo: !existia }); return ""; }
    catch (err) { o.log(`[ficha] no pude escribir ${FICHA_FICHERO}: ${(err as Error).message}`); return `No he podido guardar ${FICHA_FICHERO} (${(err as NodeJS.ErrnoException).code ?? "error"}; más en el registro del servidor): no cambia.`; }
  }

  /** Only who may share: no other key of the file is touched. */
  function compartir(valor: Compartir, quien: string): CambioAjustes {
    if (compartirDe(ficha?.compartir) === valor) return { ok: true, ajustes: ajustes() };
    const leido = leerFichero();
    if (!leido.ok) return leido;
    const siguiente: Record<string, unknown> = { ...leido.base, formato: FICHA };
    if (valor === "todos") siguiente.compartir = valor; else delete siguiente.compartir;
    if (typeof siguiente.nombre !== "string" || !siguiente.nombre.trim()) siguiente.nombre = ficha?.nombre ?? NOMBRE_SIN_FICHA; // a sheet needs a name
    const v = validarFicha(siguiente);
    if (!v.ok) return { ok: false, texto: `${v.issues[0].path.replace(/^ficha\.json\./, "")}: ${v.issues[0].message}` };
    const fallo = guardarFichero(siguiente, leido.existia);
    if (fallo) return { ok: false, texto: fallo };
    // what was loaded (with the words of the world's language) stays; only this setting changes
    const nueva = { ...(ficha ?? v.value) };
    if (valor === "todos") nueva.compartir = valor; else delete nueva.compartir;
    ficha = nueva;
    o.log(`[ficha] ${quien} deja mostrar cosas en las pantallas a: ${valor}`);
    return { ok: true, ajustes: ajustes() };
  }

  function cambiar(c: AjustesMundo, quien: string): CambioAjustes {
    const no = (texto: string): CambioAjustes => ({ ok: false, texto });
    const nombre = String(c.nombre ?? "").trim();
    if (!nombre) return no("Ponle un nombre al mundo (de 1 a 60 caracteres): sin nombre no hay ficha que guardar.");
    const portada = String(c.portada ?? "").trim();
    if (portada) {
      if (!FICHA_PORTADA.test(portada)) return no("La imagen del mundo es «<sha256>.png|jpg|webp» de una imagen que ya está en este servidor.");
      const [sha, ext] = portada.split(".");
      if (!o.tieneImagen(sha, ext)) return no("Esa imagen no está en este servidor: súbela al mundo primero y vuelve a elegirla.");
    }
    const aforoNuevo = Number(c.aforo ?? 0);
    const leido = leerFichero();
    if (!leido.ok) return leido;
    const { base, existia } = leido;
    const siguiente: Record<string, unknown> = { ...base, formato: FICHA, nombre };
    const poner = (k: string, v: unknown, vacio: boolean) => { if (vacio) delete siguiente[k]; else siguiente[k] = v; };
    poner("portada", portada, !portada);
    poner("avatar", String(c.avatar ?? ""), !String(c.avatar ?? ""));
    poner("aforo", aforoNuevo, !(aforoNuevo > 0));
    // EFX1: the journey of the loading screen — only when the form carried it (an older page leaves it alone); an empty style = back to the house default
    if (c.viaje !== undefined) {
      if (c.viaje === null || !c.viaje.estilo) delete siguiente.viaje;
      else siguiente.viaje = { estilo: c.viaje.estilo, colores: [...c.viaje.colores], ...(c.viaje.frase.trim() ? { frase: c.viaje.frase.trim() } : {}) };
    }
    const quienes = String(c.compartir ?? ""); // "" = the caller does not set it: the key stays as it is
    if (quienes && quienes !== "moderadores" && quienes !== "todos") return no("compartir: «moderadores» o «todos».");
    if (quienes) poner("compartir", quienes, quienes === "moderadores");
    const v = validarFicha(siguiente);
    if (!v.ok) return no(`${v.issues[0].path.replace(/^ficha\.json\./, "")}: ${v.issues[0].message}`);
    const fallo = guardarFichero(siguiente, existia);
    if (fallo) return no(fallo);
    if (o.aventura) {
      // the world's language has its own words for the sheet (idiomas.ts): the name the owner just chose must win there too, or a restart would bring the translated one back
      const lang = typeof siguiente.idioma === "string" ? siguiente.idioma : IDIOMA_DEFECTO, t = leerTraduccion(o.aventura, lang, FICHA_FICHERO);
      if (t !== null) { try { escribir(o.aventura, rutaTraducida(lang, FICHA_FICHERO), { ...JSON.parse(t), nombre }, { nuevo: false }); } catch (err) { o.log(`[ficha] no pude poner el nombre en la traducción ${lang}: ${(err as Error).message}`); } }
    }
    const antes = ficha?.nombre;
    ficha = v.value;
    if (ficha.nombre !== antes) o.alCambiarNombre?.(ficha.nombre);
    o.log(`[ficha] ${quien} guarda: «${ficha.nombre}»${ficha.aforo ? `, aforo ${ficha.aforo}` : ""}${ficha.avatar ? `, avatar ${ficha.avatar}` : ""}${ficha.portada ? `, portada ${ficha.portada}` : ""}${c.viaje !== undefined ? (viajeDeFicha(ficha) ? `, viaje ${viajeDeFicha(ficha)!.estilo}` : ", viaje de la casa") : ""}`);
    return { ok: true, ajustes: ajustes() };
  }

  return { ficha: () => ficha, ajustes, aforo, cambiar, compartir };
}
