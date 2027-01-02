// ajustes-fichero (U16A): the player's settings file, made of parts. Pure data layer: no DOM, no storage, nothing imports
// it yet (the screen is U16B). A file is JSON text: { schema, version, partes: { voz?, teclas?, barras?, colocacion? } }.
// `colocacion` is keyed by device class (a phone has no keys and a different screen). The file is player-owned: it can be
// carried, or loaded one part at a time (`aplicar` changes only the chosen parts). It NEVER carries secrets: any field
// whose name looks like a credential is dropped on the way out and refused on the way in. Nothing here throws.
// Format: docs/extender/fichero-de-ajustes.md.

export const ESQUEMA_FICHERO = "numinia-engine/ajustes-jugador@1";
export const VERSION_FICHERO = 1;
export const FICHERO_BYTES_MAX = 64 * 1024;
export const PARTES = ["voz", "teclas", "barras", "colocacion"] as const;
export type Parte = (typeof PARTES)[number];
/** Device classes a placement may be kept for (same names as the session report). */
export const CLASES_COLOCACION = ["visor", "movil", "tableta", "escritorio"] as const;
const PROFUNDIDAD_MAX = 6;

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
/** The settings as the person has them: one JSON value per part (extra parts are kept untouched). */
export type AjustesJugador = { [parte: string]: Json | undefined };
export type ErrorFichero = { ruta: string; mensaje: string };
export type Fichero = { schema: typeof ESQUEMA_FICHERO; version: number; partes: Record<string, Json> };
export type Lectura = { ok: boolean; fichero?: Fichero; partes: string[]; desconocidas: string[]; errores: ErrorFichero[] };

/** Field names that look like a credential. Key BINDINGS (`teclas`) are not secrets and stay. */
const SECRETO = /(token|secret|passw|passwd|credential|apikey|api_key|api-key|private|jwt|bearer|cookie|session|auth|clave|contrasena|contraseña)/i;
export const pareceSecreto = (nombre: string): boolean => SECRETO.test(nombre);

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Copy of a value without secret-looking fields and without anything that is not plain JSON. */
function limpiar(v: unknown, prof = 0): Json | undefined {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (prof >= PROFUNDIDAD_MAX) return undefined;
  if (Array.isArray(v)) return v.map((x) => limpiar(x, prof + 1) ?? null);
  if (esObjeto(v)) {
    const o: Record<string, Json> = {};
    for (const [k, x] of Object.entries(v)) {
      if (pareceSecreto(k) || k === "__proto__") continue;
      const c = limpiar(x, prof + 1);
      if (c !== undefined) o[k] = c;
    }
    return o;
  }
  return undefined;
}

/** Paths of secret-looking or non-plain fields inside a value (to say where). */
function sospechosos(v: unknown, ruta: string, out: ErrorFichero[], prof = 0): void {
  if (prof > PROFUNDIDAD_MAX) { out.push({ ruta, mensaje: `nested deeper than ${PROFUNDIDAD_MAX} levels` }); return; }
  if (Array.isArray(v)) { v.forEach((x, i) => sospechosos(x, `${ruta}[${i}]`, out, prof + 1)); return; }
  if (!esObjeto(v)) return;
  for (const [k, x] of Object.entries(v)) {
    if (pareceSecreto(k)) out.push({ ruta: `${ruta}.${k}`, mensaje: "looks like a secret; the file never carries those (field ignored)" });
    else sospechosos(x, `${ruta}.${k}`, out, prof + 1);
  }
}

/** The file for the chosen parts, built from the person's settings. Unknown or missing parts are left out. */
export function exportar(partes: readonly string[], ajustes: AjustesJugador = {}): Fichero {
  const out: Record<string, Json> = {};
  for (const p of partes) {
    if (!(PARTES as readonly string[]).includes(p)) continue;
    let c = limpiar(ajustes[p]);
    if (c === undefined) continue;
    if (p === "colocacion" && esObjeto(c)) c = Object.fromEntries(Object.entries(c).filter(([k]) => (CLASES_COLOCACION as readonly string[]).includes(k))) as Json;
    out[p] = c;
  }
  return { schema: ESQUEMA_FICHERO, version: VERSION_FICHERO, partes: out };
}
/** The file as text, ready to download. */
export const exportarTexto = (partes: readonly string[], ajustes: AjustesJugador = {}): string => JSON.stringify(exportar(partes, ajustes), null, 2);

/** Read a file's text. Unknown parts are kept but flagged; an unknown version, bad JSON or a file over 64 kB is refused. */
export function leer(texto: unknown): Lectura {
  const fallo = (ruta: string, mensaje: string): Lectura => ({ ok: false, partes: [], desconocidas: [], errores: [{ ruta, mensaje }] });
  if (typeof texto !== "string") return fallo("fichero", "the file is not text");
  if (new TextEncoder().encode(texto).length > FICHERO_BYTES_MAX) return fallo("fichero", `the file is larger than ${FICHERO_BYTES_MAX / 1024} kB`);
  let d: unknown;
  try { d = JSON.parse(texto); } catch { return fallo("fichero", "not valid JSON"); }
  if (!esObjeto(d)) return fallo("fichero", "not an object");
  if (d.schema !== ESQUEMA_FICHERO) return fallo("schema", `expected ${ESQUEMA_FICHERO}`);
  if (typeof d.version !== "number" || !Number.isInteger(d.version)) return fallo("version", "missing or not a whole number");
  if (d.version > VERSION_FICHERO) return fallo("version", `version ${d.version} is newer than this engine's (${VERSION_FICHERO}): update the engine or export again`);
  if (d.version < 1) return fallo("version", "no way from this version");
  if (!esObjeto(d.partes)) return fallo("partes", "missing or not an object");
  const errores: ErrorFichero[] = [], desconocidas: string[] = [], buenas: Record<string, Json> = {};
  for (const [p, v] of Object.entries(d.partes)) {
    const ruta = `partes.${p}`;
    if (!(PARTES as readonly string[]).includes(p)) { desconocidas.push(p); errores.push({ ruta, mensaje: "unknown part: kept in the file, not applied" }); continue; }
    if (!esObjeto(v)) { errores.push({ ruta, mensaje: "must be an object" }); continue; }
    if (p === "colocacion") {
      let ok = true;
      for (const [c, x] of Object.entries(v)) {
        if (!(CLASES_COLOCACION as readonly string[]).includes(c)) { errores.push({ ruta: `${ruta}.${c}`, mensaje: `unknown device class (${CLASES_COLOCACION.join(", ")})` }); ok = false; }
        else if (!esObjeto(x)) { errores.push({ ruta: `${ruta}.${c}`, mensaje: "must be an object" }); ok = false; }
      }
      if (!ok) continue;
    }
    sospechosos(v, ruta, errores);
    const c = limpiar(v);
    if (c !== undefined) buenas[p] = c;
  }
  const partes = Object.keys(buenas);
  const fichero: Fichero = { schema: ESQUEMA_FICHERO, version: d.version, partes: buenas };
  return { ok: partes.length > 0 || errores.length === 0, fichero, partes, desconocidas, errores };
}

/** The new settings: only the chosen parts (that the file has and are known) are replaced; everything else is untouched. */
export function aplicar(lectura: Lectura | Fichero, elegidas: readonly string[], actuales: AjustesJugador = {}): AjustesJugador {
  const fichero = "partes" in lectura && !Array.isArray(lectura.partes) ? (lectura as Fichero) : (lectura as Lectura).fichero;
  const nuevo: AjustesJugador = { ...actuales };
  if (!fichero) return nuevo;
  for (const p of elegidas) {
    if (!(PARTES as readonly string[]).includes(p)) continue;
    const v = fichero.partes[p];
    if (v !== undefined) nuevo[p] = limpiar(v);
  }
  return nuevo;
}
