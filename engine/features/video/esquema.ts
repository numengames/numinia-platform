// video — the world's file (numinia-engine/videos@1, entorno/videos.json) and its reader. Each wrong screen is left out WITH its
// reason (path + how to fix); the rest is used. No file = off.
//   { "schema": "numinia-engine/videos@1", "activa": true, "hosts": ["example.org"],
//     "pantallas": [{ "id": "screen-1", "titulo": { "es": "…", "en": "…" }, "proveedor": "local", "ref": "<sha256>.mp4",
//                     "poster": "<sha256>.png", "x": 0, "y": 1.8, "z": -4, "ry": 0, "ancho": 3.2, "alto": 1.8, "alcance_m": 6 }] }
import { encontrado } from "../../packages/core/src/index.ts";
import { ALCANCE_M, ALTO_M, ANCHO_M, PANTALLAS_MAX, TITULO_MAX } from "./feature.ts";
import { proveedor, PROVEEDOR_IDS } from "./proveedores/index.ts";

export const ESQUEMA = "numinia-engine/videos@1", FICHERO = "videos.json";
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;
export const POSTER_RE = /^[0-9a-f]{64}\.(png|jpg|webp)$/;
export const HOSTS_MAX = 16;
export type PantallaFichero = { id: string; titulo: string; proveedor: string; ref: string; poster: string; x: number; y: number; z: number; ry: number; ancho: number; alto: number; alcance: number; senal: string };
export type VideosFichero = { activa: boolean; hosts: string[]; pantallas: PantallaFichero[]; problemas: { path: string; message: string }[] };
const bytes = (t: string) => new TextEncoder().encode(t).length;
const PLANTILLA = `{ "schema": "${ESQUEMA}", "activa": true, "pantallas": [{ "id": "screen-1", "titulo": "Screen", "proveedor": "youtube", "ref": "<11-char id>", "x": 0, "z": 0 }] }`;

/** The title in the world's language: a text, or { es, en, … } (the language asked, else Spanish, else English, else the first). */
export function tituloEn(t: unknown, idioma: string): string {
  if (typeof t === "string") return t.trim();
  if (t && typeof t === "object" && !Array.isArray(t)) { const o = t as Record<string, unknown>; for (const k of [idioma, "es", "en", ...Object.keys(o)]) if (typeof o[k] === "string" && (o[k] as string).trim()) return (o[k] as string).trim(); }
  return "";
}

/** Read entorno/videos.json. `activa`: no file (or not an object) = off; a file is on unless it says `"activa": false`. Pure. */
export function leerVideos(crudo: unknown, idioma = "es"): VideosFichero {
  const problemas: VideosFichero["problemas"] = [], pantallas: PantallaFichero[] = [], hosts: string[] = [];
  if (crudo === undefined || crudo === null) return { activa: false, hosts, pantallas, problemas };
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { activa: false, hosts, pantallas, problemas: [{ path: "videos", message: `videos.json es un objeto: ${PLANTILLA}` }] };
  const o = crudo as Record<string, unknown>, activa = o.activa !== false;
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push({ path: "videos.activa", message: "activa: true o false (encendido si falta); el interruptor de Funcionalidades lo escribe" });
  if (o.schema !== undefined && o.schema !== ESQUEMA) problemas.push({ path: "videos.schema", message: `el esquema es "${ESQUEMA}"${encontrado(o.schema)}` });
  if (o.hosts !== undefined) {
    if (!Array.isArray(o.hosts)) problemas.push({ path: "videos.hosts", message: 'hosts: una lista de dominios a los que puede apuntar un «enlace», p. ej. ["example.org"]' });
    else for (const [i, h] of o.hosts.entries()) {
      const d = String(h ?? "").trim().toLowerCase();
      if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(d)) problemas.push({ path: `videos.hosts[${i}]`, message: `«${String(h).slice(0, 40)}» no es un dominio (como example.org, sin https:// ni ruta)` });
      else if (hosts.length >= HOSTS_MAX) { problemas.push({ path: `videos.hosts[${i}]`, message: `como mucho ${HOSTS_MAX} dominios` }); break; }
      else hosts.push(d);
    }
  }
  if (o.pantallas !== undefined && !Array.isArray(o.pantallas)) { problemas.push({ path: "videos.pantallas", message: `una lista de pantallas: ${PLANTILLA}` }); return { activa, hosts, pantallas, problemas }; }
  const vistos = new Set<string>();
  for (const [i, c] of (Array.isArray(o.pantallas) ? o.pantallas : []).entries()) {
    const path = `videos.pantallas[${i}]`, e = c as Record<string, unknown>;
    if (!e || typeof e !== "object" || Array.isArray(e)) { problemas.push({ path, message: `cada pantalla es un objeto { id, titulo, proveedor, ref, x, z }${encontrado(c)}` }); continue; }
    const id = String(e.id ?? "");
    if (!ID_RE.test(id)) { problemas.push({ path: `${path}.id`, message: `un id de 1 a 16 letras minúsculas, cifras o guiones${encontrado(e.id)}` }); continue; }
    if (vistos.has(id)) { problemas.push({ path: `${path}.id`, message: `«${id}» está repetido` }); continue; }
    const titulo = tituloEn(e.titulo, idioma);
    if (!titulo || bytes(titulo) > TITULO_MAX) { problemas.push({ path: `${path}.titulo`, message: `titulo: un texto de 1 a ${TITULO_MAX} bytes, o { "es": "…", "en": "…" } (lo que se lee en su ficha)${encontrado(e.titulo)}` }); continue; }
    const p = proveedor(String(e.proveedor ?? ""));
    if (!p) { problemas.push({ path: `${path}.proveedor`, message: `proveedor: uno de ${PROVEEDOR_IDS.join(", ")}${encontrado(e.proveedor)}` }); continue; }
    const ref = typeof e.ref === "string" ? e.ref.trim() : "", malRef = p.validarRef(ref, { hosts });
    if (malRef) { problemas.push({ path: `${path}.ref`, message: malRef }); continue; }
    const poster = e.poster === undefined || e.poster === "" ? "" : String(e.poster);
    if (poster && !POSTER_RE.test(poster)) { problemas.push({ path: `${path}.poster`, message: `poster: una imagen del mundo, "<sha256>.png|jpg|webp" (o nada)${encontrado(e.poster)}` }); continue; }
    const num = (k: string, min: number, max: number, def: number): number | null => e[k] === undefined ? def : typeof e[k] === "number" && Number.isFinite(e[k]) && (e[k] as number) >= min && (e[k] as number) <= max ? (e[k] as number) : null;
    const x = num("x", -2000, 2000, NaN), z = num("z", -2000, 2000, NaN);
    if (x === null || z === null || Number.isNaN(x) || Number.isNaN(z)) { problemas.push({ path: `${path}.x`, message: "x y z en metros (números entre -2000 y 2000)" }); continue; }
    const y = num("y", -100, 500, 1.8), ry = num("ry", -180, 180, 0), ancho = num("ancho", ANCHO_M.min, ANCHO_M.max, ANCHO_M.defecto), alto = num("alto", ALTO_M.min, ALTO_M.max, ALTO_M.defecto), alcance = num("alcance_m", ALCANCE_M.min, ALCANCE_M.max, ALCANCE_M.defecto);
    const mal = y === null ? "y (−100 a 500)" : ry === null ? "ry (−180 a 180 grados)" : ancho === null ? `ancho (${ANCHO_M.min} a ${ANCHO_M.max} m)` : alto === null ? `alto (${ALTO_M.min} a ${ALTO_M.max} m)` : alcance === null ? `alcance_m (${ALCANCE_M.min} a ${ALCANCE_M.max} m)` : "";
    if (mal) { problemas.push({ path, message: `${mal} fuera de rango o no es un número` }); continue; }
    if (pantallas.length >= PANTALLAS_MAX) { problemas.push({ path, message: `como mucho ${PANTALLAS_MAX} pantallas por mundo` }); break; }
    const senal = e.senal === undefined || e.senal === "" ? "" : String(e.senal);
    if (senal && !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(senal)) { problemas.push({ path: `${path}.senal`, message: `senal: un nombre de 1 a 32 letras minúsculas, cifras, «_» o «-» (lo que oyen los disparadores de tipo senal)${encontrado(e.senal)}` }); continue; }
    vistos.add(id);
    pantallas.push({ id, titulo, proveedor: p.id, ref, poster, x, y: y!, z, ry: ry!, ancho: ancho!, alto: alto!, alcance: alcance!, senal });
  }
  return { activa, hosts, pantallas, problemas };
}
