// A world or an adventure brings its own data next to it (MUNDO_DIR, read by the server's composition root): the files of
// its entorno/. Each piece declares which ones it reads and how it is built with them (`ServerPart.world`, in the piece's
// own server.ts; docs/extender/ficheros-de-mundo.md): `conMundo` only walks the list. A missing file = the house default.
// The environment file may also say where people appear, the pace, the theme…: those are the instance's, not a piece's, so
// the composition root reads them here (`aparicionDelMundo` and the like) and hands them to the server.
import type { ServerPart, WorldData } from "../packages/feature/src/index.ts";
import { leerAparicion, leerMovimiento, leerSuelo, leerTema, leerVuelo, validarEntorno } from "./entorno/esquema.ts";
import type { Aparicion, MovimientoFichero, SueloMundo, TemaMundo, VueloMundo } from "./entorno/esquema.ts";
import { leerEnlace } from "./dardos/enlace.ts";
import type { EnlaceDardos } from "./dardos/enlace.ts";
import type { OpcionesDecir } from "./disparadores/server.ts";
import type { PedirWeb } from "./web/server.ts";

export function conMundo(partes: readonly ServerPart[], leer: (fichero: string) => unknown, log: (l: string) => void = () => {}, escribir?: WorldData["io"]["escribir"], extras: { decir?: Omit<OpcionesDecir, "sonidos">; /** how the web screens ask a site (public addresses only); omitted = they do not ask */ pedir?: PedirWeb; /** the WORLD's language (ficha.json `idioma`): the texts of the lock, the counters, fishing, teleport and objects are said in it; omitted = the house parts (Spanish) */ idioma?: string } = {}): ServerPart[] {
  const leidos = new Map<string, unknown>(), comunes = new Map<string, unknown>();
  const de = <T>(mapa: Map<string, unknown>, clave: string, hacer: () => T): T => { if (!mapa.has(clave)) mapa.set(clave, hacer()); return mapa.get(clave) as T; };
  const mundo: WorldData = {
    read: (fichero) => de(leidos, fichero, () => leer(fichero)),
    log,
    io: { leer, escribir },
    language: typeof extras.idioma === "string" && extras.idioma !== "" ? extras.idioma : undefined,
    services: { decir: extras.decir, pedir: extras.pedir },
    shared: (clave, hacer) => de(comunes, clave, hacer),
  };
  return partes.map((p) => p.world?.load(mundo) ?? p);
}

/** D-045: the world's void (entorno.json `sueloMinimo` + `vuelta`), or null: no file, no key, or a wrong one (logged). */
export function sueloDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): SueloMundo | null {
  const r = leerSuelo(leer("entorno.json"));
  if (r.ok) return r.value;
  log(`[mundo] sueloMinimo/vuelta de entorno.json no se usan (este mundo no tiene vacío): ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  return null;
}

/** H2: who may fly here (entorno.json `vuelo`), or null: no file, no key (nobody flies), or a wrong one (logged). */
export function vueloDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): VueloMundo | null {
  const r = leerVuelo(leer("entorno.json"));
  if (r.ok) return r.value;
  log(`[mundo] vuelo de entorno.json no se usa (nadie vuela): ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  return null;
}

/** The world's HUD theme (entorno.json `tema`), or null: no file, no key, or a wrong one (logged, with its path). */
export function temaDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): TemaMundo | null {
  const r = leerTema(leer("entorno.json"));
  if (r.ok) return r.value;
  log(`[mundo] tema de entorno.json no se usa (aspecto de siempre): ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  return null;
}

/** The world's pace (entorno.json `movimiento`), or null: no file, no key, or a file the page would not use (logged, with its path; the house's pace stays).
 * The page gets the pace from the environment state, built by `baseDelMundo` from the WHOLE file: if any key is wrong the whole file is dropped and
 * the page keeps the house's pace. So the sim must run the same full validation, or one typo elsewhere makes server and prediction disagree. */
export function movimientoDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): MovimientoFichero | null {
  const json = leer("entorno.json");
  if (json === undefined || json === null) return null;
  const v = validarEntorno(json);
  if (!v.ok) {
    log(`[mundo] movimiento de entorno.json no se usa (el fichero entero se rechaza, el paso de siempre): ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    return null;
  }
  const r = leerMovimiento(json);
  return r.ok ? r.value : null;
}

/** The world's spawn area (entorno.json `aparicion`), or null: no file, no key, or a wrong one (logged, with its path). */
export function aparicionDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): Aparicion | null {
  const r = leerAparicion(leer("entorno.json"));
  if (r.ok) return r.value;
  log(`[mundo] aparicion de entorno.json no se usa (la gente aparece en el cuadrado de la casa): ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  return null;
}

/** dardos enlazados (E1): the link this world's AR sends its darts to — the house's (the Alchemist Tower) unless dardos.json says `"enlace": { servidor, diana }`,
 * or `false` for none. A wrong `enlace` is said (with its path) and the house link stays: a typo never turns the feature off silently. */
export function enlaceDardosDelMundo(leer: (fichero: string) => unknown, log: (l: string) => void = () => {}): EnlaceDardos | null {
  const r = leerEnlace(leer("dardos.json"));
  if (!r.ok) log(`[mundo] dardos.json: ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")} (el enlace queda como ${r.value ? `${r.value.diana} en ${r.value.servidor}` : "apagado"})`);
  else if (r.origen === "mundo") log(`[mundo] dardos enlazados: AR → «${r.value!.diana}» en ${r.value!.servidor}`);
  else if (r.origen === "apagado") log("[mundo] dardos enlazados apagados (dardos.json: \"enlace\": false)");
  return r.value;
}
