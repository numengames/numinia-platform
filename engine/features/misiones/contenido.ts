// contenido (A10-M3): people, quests and things an outside AI writes into a running world. They live in a LAYER on top of the adventure's own files,
// kept in the feature's store: the adventure folder is never written, so nothing an AI does can lose what the world already had. Each file is the same
// pnj@1 / mision@1 / cosa@1 / secuencia@1 an author writes by hand, checked by the same reader (formato.ts `cargarAventura`).
// This file is pure: it reads a package, says every problem with its path, works out the next layer and packs it for the store. server.ts decides who
// may ask and puts the result in the world. How to use it: docs/extender/contenido-ia.md.
import { explicarJson } from "../../packages/core/src/index.ts";
import type { Issue } from "../../packages/core/src/index.ts";
import type { Fichero } from "./formato.ts";

export const CARPETAS = ["misiones", "pnj", "cosas", "secuencias"] as const;
export type Carpeta = (typeof CARPETAS)[number];
export const LIM_CONTENIDO = {
  trozo: 512, trozos: 128,       // bytes of a piece on the wire; pieces of one package (64 kB)
  fichero: 16 * 1024,            // bytes of one file
  ficheros: 64,                  // files of the whole layer
  capa: 192 * 1024,              // bytes of the layer with its history, as saved
  cambios: 20,                   // changes that can be undone (the oldest goes first)
  problemas: 30,                 // problems told at once
  almacen: 1200,                 // characters per store key (three bytes each, or escaped again, they stay under the store's 4096)
} as const;
const RUTA = /^(misiones|pnj|cosas|secuencias)\/([a-z0-9][a-z0-9-]{0,31})\.json$/;
const bytes = (t: string): number => new TextEncoder().encode(t).length;

type Escrito = { texto: string; de: string };          // `de`: the AI that wrote it (ia-<id>): never a person
type Lados = Record<string, Escrito | null>;           // path -> what it was / is (null = there is no such file)
export type Cambio = { de: string; cuando: string; antes: Lados; despues: Lados };
export type Capa = { v: 1; ficheros: Record<string, Escrito>; cambios: Cambio[] };
export type Paquete = { ficheros: Record<string, string>; quitar: string[] };
export const capaVacia = (): Capa => ({ v: 1, ficheros: {}, cambios: [] });

/** The layer's files of one folder, as `cargarAventura` reads them. */
export const ficherosDe = (c: Capa, carpeta: Carpeta): Fichero[] => Object.keys(c.ficheros).filter((r) => r.startsWith(`${carpeta}/`)).sort().map((fichero) => ({ fichero, texto: c.ficheros[fichero].texto }));

// ---------- what is said, in the world's language (en = the fallback) ----------
const TEXTOS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    no_construye: "You may not build in this world, so you cannot write its people or adventures. Its owner decides who builds.",
    solo_ia: "This door is for AIs: a person writes the adventure's files in the world's folder.",
    faltan_trozos: "The package did not arrive whole: send it again.",
    con_problemas: "Nothing has changed: the package has {n} problem(s).",
    sin_cambios: "There is nothing to change: say `ficheros` or `quitar`.",
    nada_que_deshacer: "There is no change of yours left to undo.",
    tocado_despues: "Nothing has changed: «{ruta}» was changed again after yours.",
    no_guardado: "Nothing has changed: the world could not save it.",
    capa_rota: "The saved content of this world cannot be read, so it is not touched. Tell whoever runs the world.",
    p_objeto: "a JSON object {\"ficheros\": {\"pnj/ana.json\": {…}}, \"quitar\": [\"cosas/caja.json\"]}",
    p_ruta: "use <folder>/<id>.json, with the folder misiones, pnj, cosas or secuencias and an id of a-z, 0-9 and hyphens (32 at most)",
    p_id: "the file's id must be «{id}», like its name",
    p_contenido: "the file's content must be a JSON object",
    p_largo: "it takes {n} bytes and at most {max} fit: shorten it or split it",
    p_del_mundo: "this belongs to the world's own adventure and is not touched from here: use another id",
    p_de_otro: "another AI wrote it: only it, or an AI allowed to change what others built, may change it",
    p_no_esta: "there is no such file to remove among the content written by AIs",
    p_repetida: "it is both in `ficheros` and in `quitar`: leave it in one",
    p_lleno: "the world keeps at most {max} files written by AIs: remove some",
    p_capa: "all the content written by AIs would take {n} bytes and at most {max} fit: remove or shorten some",
    p_premio: "only an «insignia» can be given from here: seeds and objects are goods of the world, and its owner writes them",
    p_otorga: "remove «otorga»: objects are goods of the world, and its owner writes them",
    p_senal: "remove «{campo}»: a signal could set off wires that others made; the world's owner writes it",
    p_dar_ajena: "«{id}» is an adventure of the world's own: a person written here can only give adventures written here",
    p_modelo: "this server has no .glb with that sha256: leave it empty (the house's model) or use one that is in the world",
  },
  es: {
    no_construye: "No puedes construir en este mundo, así que tampoco escribir sus personas ni sus aventuras. Quien lo lleva decide quién construye.",
    solo_ia: "Esta puerta es para las IA: una persona escribe los ficheros de la aventura en la carpeta del mundo.",
    faltan_trozos: "El paquete no llegó entero: mándalo otra vez.",
    con_problemas: "No ha cambiado nada: el paquete tiene {n} problema(s).",
    sin_cambios: "No hay nada que cambiar: di `ficheros` o `quitar`.",
    nada_que_deshacer: "No queda ningún cambio tuyo que deshacer.",
    tocado_despues: "No ha cambiado nada: «{ruta}» se volvió a cambiar después de lo tuyo.",
    no_guardado: "No ha cambiado nada: el mundo no pudo guardarlo.",
    capa_rota: "El contenido guardado de este mundo no se puede leer, así que no se toca. Avisa a quien lleva el mundo.",
    p_objeto: "un objeto JSON {\"ficheros\": {\"pnj/ana.json\": {…}}, \"quitar\": [\"cosas/caja.json\"]}",
    p_ruta: "usa <carpeta>/<id>.json, con la carpeta misiones, pnj, cosas o secuencias y un id de a-z, 0-9 y guiones (32 como mucho)",
    p_id: "el id del fichero tiene que ser «{id}», como su nombre",
    p_contenido: "el contenido del fichero tiene que ser un objeto JSON",
    p_largo: "ocupa {n} bytes y caben {max}: acórtalo o repártelo",
    p_del_mundo: "es de la aventura propia del mundo y desde aquí no se toca: usa otro id",
    p_de_otro: "lo escribió otra IA: solo puede cambiarlo ella, o una IA con permiso para tocar lo que hicieron otros",
    p_no_esta: "no hay ningún fichero así que quitar entre el contenido escrito por las IA",
    p_repetida: "está a la vez en `ficheros` y en `quitar`: déjalo solo en uno",
    p_lleno: "el mundo guarda como mucho {max} ficheros escritos por IA: quita alguno",
    p_capa: "todo el contenido escrito por las IA ocuparía {n} bytes y caben {max}: quita o acorta algo",
    p_premio: "desde aquí solo se puede dar una «insignia»: las semillas y los objetos son bienes del mundo, y los escribe quien lo lleva",
    p_otorga: "quita «otorga»: los objetos son bienes del mundo, y los escribe quien lo lleva",
    p_senal: "quita «{campo}»: una señal podría disparar cables que hicieron otros; la escribe quien lleva el mundo",
    p_dar_ajena: "«{id}» es una aventura propia del mundo: una persona escrita aquí solo puede dar aventuras escritas aquí",
    p_modelo: "este servidor no tiene ningún .glb con ese sha256: déjalo vacío (el modelo de la casa) o usa uno que esté en el mundo",
  },
};
export function textoContenido(idioma: string, clave: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS[idioma]?.[clave] ?? TEXTOS.en[clave] ?? clave;
  return t.replace(/\{(\w+)\}/g, (todo, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : todo));
}
export const CLAVES_CONTENIDO = { en: Object.keys(TEXTOS.en), es: Object.keys(TEXTOS.es) };

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const corto = (t: string): string => (t.length > 80 ? `${t.slice(0, 77)}...` : t);

/** What this door does not let through, whatever the file's format says: goods, signals to wires, the world's own quests, models nobody has. */
function vedado(ruta: string, o: Record<string, unknown>, delMundo: ReadonlySet<string>, modelo: (sha: string) => boolean, idioma: string): Issue[] {
  const out: Issue[] = [], mal = (path: string, clave: string, vars = {}) => out.push({ path: `${ruta}: ${path}`, message: textoContenido(idioma, clave, vars) });
  for (const k of ["senalInicio", "senalFinal"]) if (o[k] !== undefined) mal(k, "p_senal", { campo: k });
  lista(o.recompensas).forEach((r, i) => { if (esObjeto(r) && r.tipo !== "insignia") mal(`recompensas[${i}].tipo`, "p_premio"); });
  lista(o.pasos).forEach((p, i) => {
    if (!esObjeto(p)) return;
    if (p.otorga !== undefined) mal(`pasos[${i}].otorga`, "p_otorga");
    if (p.senal !== undefined) mal(`pasos[${i}].senal`, "p_senal", { campo: "senal" });
  });
  if (esObjeto(o.dialogo) && esObjeto(o.dialogo.nodos)) for (const [k, n] of Object.entries(o.dialogo.nodos)) lista(esObjeto(n) ? n.opciones : null).forEach((op, i) => {
    const ac = esObjeto(op) ? op.accion : null;
    if (esObjeto(ac) && ac.tipo === "dar_mision" && typeof ac.mision === "string" && delMundo.has(ac.mision)) mal(`dialogo.nodos.${corto(k)}.opciones[${i}].accion.mision`, "p_dar_ajena", { id: ac.mision });
  });
  const ap = o.apariencia;
  if (esObjeto(ap)) {
    if (typeof ap.modelo === "string" && ap.modelo && !modelo(ap.modelo)) mal("apariencia.modelo", "p_modelo");
    if (esObjeto(ap.usada) && typeof ap.usada.modelo === "string" && ap.usada.modelo && !modelo(ap.usada.modelo)) mal("apariencia.usada.modelo", "p_modelo");
  }
  return out;
}

export type Entorno = { de: string; ajeno: boolean; cuando: string; idioma: string; /** the paths of the adventure's own files, and the ids of its quests */ rutas: ReadonlySet<string>; misiones: ReadonlySet<string>; modelo: (sha: string) => boolean };

/** Read a package and work out the layer it would leave. Every problem found, with its path; the layer given is never modified. */
export function siguienteCapa(capa: Capa, texto: string, e: Entorno): { capa: Capa; rutas: string[] } | { problemas: Issue[] } {
  const is: Issue[] = [], tx = (c: string, v = {}) => textoContenido(e.idioma, c, v), mal = (path: string, clave: string, vars = {}) => is.push({ path, message: tx(clave, vars) });
  let o: unknown;
  try { o = JSON.parse(texto); } catch (x) { return { problemas: [{ path: "$", message: explicarJson(texto, x) }] }; }
  if (!esObjeto(o) || Object.keys(o).some((k) => k !== "ficheros" && k !== "quitar") || (o.ficheros !== undefined && !esObjeto(o.ficheros)) || (o.quitar !== undefined && !Array.isArray(o.quitar))) return { problemas: [{ path: "$", message: tx("p_objeto") }] };
  const ficheros = Object.entries((o.ficheros ?? {}) as Record<string, unknown>), quitar = lista(o.quitar);
  if (!ficheros.length && !quitar.length) return { problemas: [{ path: "$", message: tx("sin_cambios") }] };
  const nueva: Capa = { v: 1, ficheros: { ...capa.ficheros }, cambios: capa.cambios }, antes: Lados = {}, despues: Lados = {};
  const mio = (ruta: string): boolean => {
    const ya = capa.ficheros[ruta];
    if (!ya || ya.de === e.de || e.ajeno) return true;
    mal(ruta, "p_de_otro"); return false;
  };
  for (const [ruta, v] of ficheros) {
    const m = RUTA.exec(ruta);
    if (!m) { mal(corto(ruta), "p_ruta"); continue; }
    if (e.rutas.has(ruta)) { mal(ruta, "p_del_mundo"); continue; }
    if (!mio(ruta)) continue;
    if (!esObjeto(v)) { mal(ruta, "p_contenido"); continue; }
    if (v.id !== m[2]) mal(`${ruta}: id`, "p_id", { id: m[2] });
    const t = JSON.stringify(v), n = bytes(t);
    if (n > LIM_CONTENIDO.fichero) { mal(ruta, "p_largo", { n, max: LIM_CONTENIDO.fichero }); continue; }
    is.push(...vedado(ruta, v, e.misiones, e.modelo, e.idioma));
    const ya = capa.ficheros[ruta] ?? null, escrito = { texto: t, de: ya?.de ?? e.de };
    if (ya?.texto === t) continue; // the same as it is: not a change
    nueva.ficheros[ruta] = escrito; antes[ruta] = ya; despues[ruta] = escrito;
  }
  for (const q of quitar) {
    const ruta = String(q);
    if (Object.hasOwn((o.ficheros ?? {}) as object, ruta)) { mal(corto(ruta), "p_repetida"); continue; }
    if (e.rutas.has(ruta)) { mal(ruta, "p_del_mundo"); continue; }
    if (!Object.hasOwn(capa.ficheros, ruta)) { mal(corto(ruta), "p_no_esta"); continue; }
    if (!mio(ruta)) continue;
    delete nueva.ficheros[ruta]; antes[ruta] = capa.ficheros[ruta]; despues[ruta] = null;
  }
  const rutas = Object.keys(despues), cuantos = Object.keys(nueva.ficheros).length;
  if (cuantos > LIM_CONTENIDO.ficheros) mal("$", "p_lleno", { max: LIM_CONTENIDO.ficheros });
  if (is.length) return { problemas: is };
  if (rutas.length) nueva.cambios = [...capa.cambios, { de: e.de, cuando: e.cuando, antes, despues }].slice(-LIM_CONTENIDO.cambios);
  while (bytes(JSON.stringify(nueva)) > LIM_CONTENIDO.capa && nueva.cambios.length > 1) nueva.cambios = nueva.cambios.slice(1); // the oldest undo goes before a new file is refused
  const n = bytes(JSON.stringify(nueva));
  if (n > LIM_CONTENIDO.capa) return { problemas: [{ path: "$", message: tx("p_capa", { n, max: LIM_CONTENIDO.capa }) }] };
  return { capa: nueva, rutas };
}

/** The layer without the last change of `de` (null = the last one of anybody). A file somebody changed later is never taken back over them. */
export function capaDeshecha(capa: Capa, de: string | null): { capa: Capa; rutas: string[] } | { motivo: "nada_que_deshacer" | "tocado_despues"; ruta?: string } {
  const i = capa.cambios.findLastIndex((c) => de === null || c.de === de);
  if (i < 0) return { motivo: "nada_que_deshacer" };
  const c = capa.cambios[i], ficheros = { ...capa.ficheros };
  for (const ruta of Object.keys(c.despues)) {
    if ((capa.ficheros[ruta]?.texto ?? null) !== (c.despues[ruta]?.texto ?? null)) return { motivo: "tocado_despues", ruta };
    const antes = c.antes[ruta];
    if (antes) ficheros[ruta] = antes; else delete ficheros[ruta];
  }
  return { capa: { v: 1, ficheros, cambios: capa.cambios.filter((_, j) => j !== i) }, rutas: Object.keys(c.despues) };
}

// ---------- in the store: pieces under a new revision, then ONE key that names it ----------
type Almacen = { get(k: string): unknown; set(k: string, v: unknown): boolean; delete(k: string): void; keys(): string[] };
const PUNTERO = "capa", PIEZA = "capa:";
/** The saved layer; null = there is something saved and it cannot be read (nobody writes over it). */
export function leerCapa(s: Almacen): Capa | null {
  const p = s.get(PUNTERO) as { rev?: unknown; n?: unknown } | undefined;
  if (p === undefined) return capaVacia();
  try {
    let t = "";
    for (let i = 0; i < Number(p.n); i++) { const x = s.get(`${PIEZA}${p.rev}:${i}`); if (typeof x !== "string") return null; t += x; }
    const c = JSON.parse(t) as Capa;
    return c.v === 1 && esObjeto(c.ficheros) && Array.isArray(c.cambios) ? c : null;
  } catch { return null; }
}
/** Save it whole or not at all: until the pointer is written, a stop leaves the layer that was there. */
export function guardarCapa(s: Almacen, c: Capa): boolean {
  const rev = Number((s.get(PUNTERO) as { rev?: number } | undefined)?.rev ?? 0) + 1, mias = (k: string) => k.startsWith(`${PIEZA}${rev}:`);
  const limpiar = (sobra: (k: string) => boolean) => { for (const k of s.keys()) if (k.startsWith(PIEZA) && sobra(k)) s.delete(k); };
  if (!Object.keys(c.ficheros).length && !c.cambios.length) { s.delete(PUNTERO); limpiar(() => true); return true; } // back to nothing: nothing is left behind
  const t = JSON.stringify(c), n = Math.ceil(t.length / LIM_CONTENIDO.almacen);
  for (let i = 0; i < n; i++) if (!s.set(`${PIEZA}${rev}:${i}`, t.slice(i * LIM_CONTENIDO.almacen, (i + 1) * LIM_CONTENIDO.almacen))) { limpiar(mias); return false; }
  if (!s.set(PUNTERO, { rev, n })) { limpiar(mias); return false; }
  limpiar((k) => !mias(k));
  return true;
}
