// lectura — server part (v1). The server owns the reading: who may open it (`api.within`, not reading the norms), which page
// comes next (never past the page after the furthest one reached: pages cannot be skipped), where the person has got to
// (`api.store`, by guest id, so it survives a restart and a reconnection) and the moment it counts as read (the LAST page is
// reached: once per person, then the server-only event `leido` that the cable hears). The page text goes ONLY to the reader
// (event `pagina`); it is never in the shared state or the card. A reader who walks away has it closed by the server.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { lectura, LECTURAS_MAX, PAGINAS_MAX, PAGINA_BYTES_MAX, PAGINA_CARACTERES_MAX, TROZO_BYTES, RADIO_DEFECTO_M, RADIO_MAX_M, TITULO_BYTES_MAX } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { num } from "../valores.ts";
import { porPersona } from "../../packages/feature/src/sin-identidad.ts";
import { sinInvisibles } from "../../packages/feature/src/plano.ts";

export type Texto = { es: string; en: string };
export type Pagina = { titulo: Texto; texto: Texto };
export type Lectura = { id: string; x: number; y: number; z: number; radio: number; titulo: Texto; paginas: Pagina[]; senal: string };
export type Opciones = { lecturas?: Lectura[]; activa?: boolean; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string };
export const FICHERO = "lecturas.json", ESQUEMA = "numinia-engine/lecturas@1";

const bytes = (s: string): number => new TextEncoder().encode(s).length;
const limpiar = (t: unknown): string => sinInvisibles(String(t ?? ""), " ", "\t\n").replace(/[ \t]+/g, " ").trim();
const cortar = (t: string, max: number): string => {
  const s = limpiar(t).replace(/\s+/g, " ");
  if (bytes(s) <= max) return s;
  let out = ""; for (const ch of s) { if (bytes(out + ch) > max - 3) break; out += ch; }
  return out + "…";
};
/** A page text cut in at most 4 pieces of ≤ TROZO_BYTES bytes (a wire text field holds 512), never in the middle of a character. */
export function trozos(t: string): string[] {
  const out = ["", "", "", ""]; let i = 0;
  for (const ch of t) { if (bytes(out[i] + ch) > TROZO_BYTES) { if (i === 3) break; i++; } out[i] += ch; }
  return out;
}
/** A text in the file: a plain string (the same in both languages) or { es?, en? } (a missing one reads the other). null = nothing usable. */
export function leerTexto(v: unknown): Texto | null {
  if (typeof v === "string") { const t = limpiar(v); return t ? { es: t, en: t } : null; }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, es = limpiar(o.es), en = limpiar(o.en);
  if (!es && !en) return null;
  return { es: es || en, en: en || es };
}

/** `entorno/lecturas.json` (numinia-engine/lecturas@1): { activa?, lecturas: [{ id, x, y?, z, radio?, titulo, paginas: [{ titulo?, texto }], senal? }] }. Each wrong reading is left out with its reason. */
export function leerLecturas(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  const o = (typeof crudo === "object" ? crudo : {}) as Record<string, unknown>, problemas: string[] = [];
  if (typeof crudo !== "object" || Array.isArray(crudo)) problemas.push("lecturas.json debe ser un objeto { activa, lecturas }");
  if (o.lecturas !== undefined && !Array.isArray(o.lecturas)) problemas.push("lecturas: debe ser una lista de { id, x, z, titulo, paginas: [{ texto }] }");
  const lecturas: Lectura[] = [], vistos = new Set<string>();
  let sobran = 0;
  (Array.isArray(o.lecturas) ? o.lecturas : []).forEach((r, i) => {
    const t = (r ?? {}) as Record<string, unknown>, en = `lecturas[${i}]`;
    if (lecturas.length >= LECTURAS_MAX) { if (!sobran++) problemas.push(`lecturas: como mucho ${LECTURAS_MAX} (las demás no se usan)`); return; }
    const id = String(t.id ?? "");
    if (!/^[a-z0-9-]{1,16}$/.test(id)) { problemas.push(`${en}.id: «${cortar(id, 20)}» no vale (1–16 minúsculas, cifras o -)`); return; }
    if (vistos.has(id)) { problemas.push(`${en}.id: «${id}» está repetido`); return; }
    const x = num(t.x), z = num(t.z);
    if (x === null || z === null) { problemas.push(`${en}: x y z en metros`); return; }
    const titulo = leerTexto(t.titulo);
    if (!titulo || bytes(titulo.es) > TITULO_BYTES_MAX || bytes(titulo.en) > TITULO_BYTES_MAX) { problemas.push(`${en}.titulo: un texto (o { es, en }) de hasta ${TITULO_BYTES_MAX} bytes`); return; }
    if (!Array.isArray(t.paginas) || t.paginas.length < 1 || t.paginas.length > PAGINAS_MAX) { problemas.push(`${en}.paginas: de 1 a ${PAGINAS_MAX} páginas { titulo?, texto }`); return; }
    const paginas: Pagina[] = [];
    for (let j = 0; j < t.paginas.length; j++) {
      const p = (t.paginas[j] ?? {}) as Record<string, unknown>, texto = leerTexto(p.texto);
      const sub = p.titulo === undefined ? { es: "", en: "" } : leerTexto(p.titulo);
      if (!texto) { problemas.push(`${en}.paginas[${j}].texto: falta el texto de la página (un texto, o { es, en })`); return; }
      if ([texto.es, texto.en].some((s) => [...s].length > PAGINA_CARACTERES_MAX || bytes(s) > PAGINA_BYTES_MAX)) { problemas.push(`${en}.paginas[${j}].texto: como mucho ${PAGINA_CARACTERES_MAX} caracteres por página (parte la página en dos)`); return; }
      if (!sub || bytes(sub.es) > TITULO_BYTES_MAX || bytes(sub.en) > TITULO_BYTES_MAX) { problemas.push(`${en}.paginas[${j}].titulo: un texto de hasta ${TITULO_BYTES_MAX} bytes`); return; }
      paginas.push({ titulo: sub, texto });
    }
    const senal = t.senal === undefined || t.senal === "" ? "" : String(t.senal);
    if (senal && !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(senal)) { problemas.push(`${en}.senal: el nombre de la señal para el cable: minúsculas, cifras, «-» y «_», de 1 a 32`); return; }
    const y = num(t.y), r2 = num(t.radio);
    vistos.add(id);
    lecturas.push({ id, x, y: y === null ? 0 : Math.max(-100, Math.min(500, y)), z, radio: r2 === null ? RADIO_DEFECTO_M : Math.max(0.5, Math.min(RADIO_MAX_M, r2)), titulo, paginas, senal });
  });
  return { valor: { activa: o.activa !== false, lecturas }, problemas };
}

const TEXTOS: Record<string, { es: string; en: string }> = {
  abre: { es: "Leyendo {t}, página {n} de {de}.", en: "Reading {t}, page {n} of {de}." },
  pagina: { es: "{t}, página {n} de {de}.", en: "{t}, page {n} of {de}." },
  fin: { es: "Has leído {t}.", en: "You have read {t}." },
  no_hay: { es: "No hay ninguna lectura «{id}».", en: "There is no reading «{id}»." },
  lejos: { es: "Acércate a {t} para leerlo.", en: "Come closer to {t} to read it." },
  normas: { es: "Primero acepta las normas del mundo.", en: "First accept the world's rules." },
  cerrada: { es: "No tienes abierta esa lectura: ábrela con «E» junto a ella.", en: "You do not have that reading open: open it with «E» beside it." },
  salto: { es: "No puedes saltar páginas: sigue con la página {m}.", en: "You cannot skip pages: go on with page {m}." },
  fuera: { es: "Esa página no existe: la lectura tiene {de}.", en: "That page does not exist: the reading has {de}." },
  apagada: { es: "Las lecturas están apagadas en este mundo (quien dirige las enciende en Funcionalidades).", en: "Readings are off in this world (whoever directs turns them on in Features)." },
  ya_on: { es: "Las lecturas ya están encendidas.", en: "Readings are already on." },
  ya_off: { es: "Las lecturas ya están apagadas.", en: "Readings are already off." },
  sin_lecturas: { es: "Este mundo no tiene ninguna lectura: añade lecturas.json en entorno/ (docs/extender/lectura.md).", en: "This world has no readings: add lecturas.json in entorno/ (docs/extender/lectura.md)." },
};

const enMundo: WorldPart = {
  files: ["lecturas.json"],
  load: (w) => {
    const leido = leerLecturas(w.read("lecturas.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] lecturas.json: ${pr}`);
    return crearLectura(leido ? { ...leido.valor, idioma: w.language } : null, w.io);
  },
};
export const crearLectura = (opts: Opciones | null = null, io?: EntornoMundo) => serverPart(lectura, (api: ServerApi) => {
  const lang: "es" | "en" = String(opts?.idioma ?? "").toLowerCase().startsWith("en") ? "en" : "es";
  const tx = (k: string, v: Record<string, string | number> = {}): string => TEXTOS[k][lang].replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? ""));
  // a world without lecturas.json has none (off, cost 0); with it they are on unless it says `activa: false`. Without a folder to write,
  // what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as { activa?: boolean } | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa !== false);
  const lecturas: Lectura[] = opts?.lecturas ?? [];
  const de = (id: string) => lecturas.find((l) => l.id === id);
  const progreso = porPersona<unknown>(api, api.store); // without identity, only while here
  const claveMaxima = (id: string) => (quien: string) => `m:${id}:${quien}`, claveLeida = (id: string) => (quien: string) => `l:${id}:${quien}`;
  const maxima = (id: string, e: number) => Number(progreso.get(e, claveMaxima(id)) ?? 0);
  const leida = (id: string, e: number) => progreso.get(e, claveLeida(id)) === 1;
  const abiertas = new Map<number, string>(); // person -> the reading they have open
  const montar = () => { for (const l of lecturas) if (!api.state.get(l.id)) api.state.set(l.id, { nombre: l.titulo.es, nombreEn: l.titulo.en === l.titulo.es ? "" : l.titulo.en, x: l.x, y: l.y, z: l.z, radio: l.radio, paginas: l.paginas.length }, { at: { x: l.x, z: l.z } }); };
  const desmontar = () => { for (const k of api.state.keys()) api.state.delete(k); };
  const cerrarA = (e: number, id: string) => { if (abiertas.get(e) === id) abiertas.delete(e); api.emit("cerrado", { id }, { to: e }); };

  /** Show page n (1-based) to a person who may see it; the last page counts as read, once. */
  const mostrar = (e: number, l: Lectura, n: number, abre: boolean) => {
    const maxAntes = maxima(l.id, e), m = Math.max(maxAntes, n), p = l.paginas[n - 1];
    if (m !== maxAntes) progreso.set(e, claveMaxima(l.id), m);
    const nueva = n === l.paginas.length && !leida(l.id, e);
    const anuncio = cortar(tx(abre ? "abre" : "pagina", { t: l.titulo[lang], n, de: l.paginas.length }), 140);
    api.emit("pagina", { id: l.id, n, de: l.paginas.length, maxima: m, leida: leida(l.id, e) || nueva, titulo: l.titulo.es, tituloEn: l.titulo.en, subtitulo: p.titulo.es, subtituloEn: p.titulo.en, ...Object.fromEntries(trozos(p.texto.es).map((c, i) => [`es${i + 1}`, c])), ...Object.fromEntries(trozos(p.texto.en === p.texto.es ? "" : p.texto.en).map((c, i) => [`en${i + 1}`, c])), anuncio }, { to: e });
    abiertas.set(e, l.id);
    if (nueva) {
      progreso.set(e, claveLeida(l.id), 1);
      api.emit("fin", { id: l.id, anuncio: cortar(tx("fin", { t: l.titulo[lang] }), 140) }, { to: e });
      api.emit("leido", { quien: e, id: l.id, evento: l.senal }, "server");
      api.log(`[lectura] ${api.who(e)?.nombre ?? e} ha leído ${l.id}`);
    }
  };
  const alcanza = (e: number, l: Lectura): boolean => api.within(e, l.id);

  api.on("leer", (e, m) => {
    if (!encendido) return api.rechazar(e, tx("apagada"));
    const l = de(String(m.id ?? ""));
    if (!l) return api.rechazar(e, tx("no_hay", { id: cortar(String(m.id ?? ""), 16) }));
    if (!alcanza(e, l)) return api.rechazar(e, tx("lejos", { t: l.titulo[lang] }));
    if (api.leyendoNormas(e)) return api.rechazar(e, tx("normas"));
    const m0 = maxima(l.id, e);
    mostrar(e, l, leida(l.id, e) || m0 < 1 ? 1 : m0, true); // new or read to the end: from the first page; half-read: where you got to
  });
  api.on("pagina", (e, m) => {
    if (!encendido) return api.rechazar(e, tx("apagada"));
    const l = de(String(m.id ?? ""));
    if (!l) return api.rechazar(e, tx("no_hay", { id: cortar(String(m.id ?? ""), 16) }));
    if (abiertas.get(e) !== l.id) return api.rechazar(e, tx("cerrada"));
    if (!alcanza(e, l)) { cerrarA(e, l.id); return api.rechazar(e, tx("lejos", { t: l.titulo[lang] })); }
    const n = Number(m.n);
    if (!Number.isInteger(n) || n < 1 || n > l.paginas.length) return api.rechazar(e, tx("fuera", { de: l.paginas.length }));
    const mx = maxima(l.id, e);
    if (n > mx + 1) return api.rechazar(e, tx("salto", { m: mx + 1 }));
    mostrar(e, l, n, false);
  });
  api.on("cerrar", (e, m) => { const id = String(m.id ?? ""); if (abiertas.get(e) === id) cerrarA(e, id); });

  /** The switch (Features window). */
  api.on("encender", conDeshacer(api, "lectura", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, NO_PUEDE);
    const activa = m.activa === true;
    if (activa === encendido) return api.rechazar(e, tx(activa ? "ya_on" : "ya_off"));
    if (activa && !lecturas.length) return api.rechazar(e, tx("sin_lecturas"));
    const cambios = { activa };
    const r = guardarEnMundo(io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") api.store.set("estado", cambios); else if (r) return api.rechazar(e, r);
    encendido = activa;
    if (activa) montar();
    else { for (const [p, id] of [...abiertas]) cerrarA(p, id); desmontar(); }
    api.log(`[lectura] ${api.who(e)?.nombre ?? e} ${activa ? "enciende" : "apaga"} las lecturas`);
  }));
  vigilarPermiso(api);

  if (encendido) { montar(); api.log(`lectura: ${lecturas.length} lectura(s)`); }

  // a reader who walks away (or leaves) has the reader closed
  api.onLeave((e) => { abiertas.delete(e); });
  api.onTick(() => {
    if (!abiertas.size) return;
    for (const [e, id] of [...abiertas]) { const l = de(id); if (!l || !alcanza(e, l)) cerrarA(e, id); }
  });
}, enMundo);

export default crearLectura();
