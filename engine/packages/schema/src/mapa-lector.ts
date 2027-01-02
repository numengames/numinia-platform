// The reader of a world's map data (aventura/ficha.json `mapa`): what the server, `check` and the page accept. Pure.

// ---------- points of interest (world data) ----------
/** The kinds of point a world may declare; each has its own icon (shape AND colour) in TIPOS_BASE as `poi-<kind>`. */
export const PUNTO_TIPOS = ["zona", "portal", "pantalla", "info", "agenda"] as const;
export type PuntoTipo = (typeof PUNTO_TIPOS)[number];
/** A point's name per language (MAP2): `nombre` in the ficha is a text or `{ es, en }`; `Punto.nombre` is always the fallback text
 * (English, else Spanish) and `nombres` is there only when the ficha gave both languages' own words. */
export type NombresPunto = { en?: string; es?: string };
export type Punto = { id: string; nombre: string; nombres?: NombresPunto; tipo: PuntoTipo; x: number; z: number; detalle?: string };
/** What a world says about its map: its points of interest and the characters that are only decoration (keys of pnj cards;
 * a trailing «*» matches a prefix, «publico-*»). */
export type MapaMundo = { puntos: Punto[]; ocultar: { pnj: string[] }; estilo?: Estilo };
/** Map v2.2: how the zone is drawn. «pintado» (default) = a painted old map on parchment; «pintado-noche» = the same on basalt;
 * «foto» = the top-down render as it comes (the v2.0 look). */
export const ESTILOS = ["pintado", "pintado-noche", "foto"] as const;
export type Estilo = (typeof ESTILOS)[number];

export const PUNTOS_MAX = 64, PUNTO_NOMBRE_MAX = 60, PUNTO_DETALLE_MAX = 140, OCULTAR_MAX = 64, COORD_MAX = 5000;
const ID_PUNTO = /^[a-z0-9][a-z0-9_.:-]{0,39}$/i, PATRON = /^[a-z0-9][a-z0-9_-]{0,39}\*?$/i, TEXTO_MALO = /[<>\u0000-\u001f]/;

const NOMBRE_AYUDA = `text of 1 to ${PUNTO_NOMBRE_MAX} characters, no < > or line breaks, or { "en": "Main Square", "es": "Plaza Mayor" } (at least one of the two)`;
const nombreBueno = (v: unknown): v is string => typeof v === "string" && !!v.trim() && [...v].length <= PUNTO_NOMBRE_MAX && !TEXTO_MALO.test(v);
/** A point's `nombre`: text, or `{ es?, en? }` with at least one language. Returns the name(s) or the fixing error text. */
function leerNombre(v: unknown, ya?: unknown): { nombre: string; nombres?: NombresPunto } | string {
  if (typeof v === "string") { // `ya` = the `nombres` the server wrote beside a text `nombre` (what the page reads again from /status)
    if (!nombreBueno(v)) return NOMBRE_AYUDA;
    const otros = ya && typeof ya === "object" && !Array.isArray(ya) ? leerNombre(ya) : null;
    return otros && typeof otros !== "string" && otros.nombres ? { nombre: v.trim(), nombres: otros.nombres } : { nombre: v.trim() };
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return NOMBRE_AYUDA;
  const o = v as Record<string, unknown>, nombres: NombresPunto = {};
  for (const l of ["en", "es"] as const) { if (o[l] === undefined) continue; if (!nombreBueno(o[l])) return `${l}: ${NOMBRE_AYUDA}`; nombres[l] = (o[l] as string).trim(); }
  const base = nombres.en ?? nombres.es;
  return base ? { nombre: base, nombres } : NOMBRE_AYUDA;
}

/** A ficha's `mapa`, entry by entry: a bad point is left out and said (the rest still applies), unknown keys are ignored
 * (a newer engine may add some), nothing usable = null. Never throws. */
export function leerMapa(v: unknown): { mapa: MapaMundo | null; problemas: string[] } {
  if (v === undefined) return { mapa: null, problemas: [] };
  if (!v || typeof v !== "object" || Array.isArray(v)) return { mapa: null, problemas: ['mapa: an object { "puntos": [{ nombre, tipo, x, z }], "ocultar": { "pnj": ["publico-*"] } }'] };
  const o = v as Record<string, unknown>, problemas: string[] = [], puntos: Punto[] = [], vistos = new Set<string>(), ocultar: string[] = [];
  if (o.puntos !== undefined) {
    if (!Array.isArray(o.puntos)) problemas.push("mapa.puntos: a list of { nombre, tipo, x, z, detalle? }");
    else {
      if (o.puntos.length > PUNTOS_MAX) problemas.push(`mapa.puntos: at most ${PUNTOS_MAX} points; the rest are left out`);
      o.puntos.slice(0, PUNTOS_MAX).forEach((e, i) => {
        const p = `mapa.puntos[${i}]`;
        if (!e || typeof e !== "object" || Array.isArray(e)) { problemas.push(`${p}: an object { nombre, tipo, x, z }`); return; }
        const q = e as Record<string, unknown>;
        const nm = leerNombre(q.nombre, q.nombres);
        if (typeof nm === "string") { problemas.push(`${p}.nombre: ${nm}`); return; }
        if (!(PUNTO_TIPOS as readonly unknown[]).includes(q.tipo)) { problemas.push(`${p}.tipo: one of ${PUNTO_TIPOS.join(", ")}`); return; }
        const x = q.x, z = q.z;
        if (typeof x !== "number" || typeof z !== "number" || !Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > COORD_MAX || Math.abs(z) > COORD_MAX) { problemas.push(`${p}: x and z are numbers in metres (within ±${COORD_MAX})`); return; }
        if (q.id !== undefined && (typeof q.id !== "string" || !ID_PUNTO.test(q.id))) { problemas.push(`${p}.id: letters, digits, - _ . : (max 40)`); return; }
        if (q.detalle !== undefined && (typeof q.detalle !== "string" || [...q.detalle].length > PUNTO_DETALLE_MAX || TEXTO_MALO.test(q.detalle))) { problemas.push(`${p}.detalle: text of up to ${PUNTO_DETALLE_MAX} characters`); return; }
        const id = `poi:${typeof q.id === "string" ? q.id : `${q.tipo}-${i}`}`;
        if (vistos.has(id)) { problemas.push(`${p}.id: «${id.slice(4)}» is already used by another point`); return; }
        vistos.add(id);
        puntos.push({ id, nombre: nm.nombre, ...(nm.nombres ? { nombres: nm.nombres } : {}), tipo: q.tipo as PuntoTipo, x, z, ...(typeof q.detalle === "string" && q.detalle.trim() ? { detalle: q.detalle.trim() } : {}) });
      });
    }
  }
  if (o.ocultar !== undefined) {
    const oc = o.ocultar as Record<string, unknown> | null;
    if (!oc || typeof oc !== "object" || Array.isArray(oc)) problemas.push('mapa.ocultar: an object { "pnj": ["publico-*", "paseante-sol"] }');
    else if (oc.pnj !== undefined) {
      if (!Array.isArray(oc.pnj)) problemas.push("mapa.ocultar.pnj: a list of character ids («publico-*» matches a prefix)");
      else for (const k of oc.pnj.slice(0, OCULTAR_MAX)) { if (typeof k === "string" && PATRON.test(k)) ocultar.push(k); else problemas.push(`mapa.ocultar.pnj: «${typeof k === "string" ? k.slice(0, 40) : typeof k}» is not a character id`); }
    }
  }
  let estilo: Estilo | undefined;
  if (o.estilo !== undefined) {
    if ((ESTILOS as readonly unknown[]).includes(o.estilo)) estilo = o.estilo as Estilo;
    else problemas.push(`mapa.estilo: one of ${ESTILOS.join(", ")}`);
  }
  return { mapa: puntos.length || ocultar.length || estilo ? { puntos, ocultar: { pnj: ocultar }, ...(estilo ? { estilo } : {}) } : null, problemas };
}
