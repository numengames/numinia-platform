// musica — server part (PZ2). The server owns what plays: per speaker, whether it plays and the server tick at which the track's second 0
// was (`desde`), or the millisecond it was paused at (`quieto`). A page works the second out from its copy of the server's clock, so a late
// joiner starts where the others are, and a pause/resume keeps the place. Nothing a page says changes it: `poner`/`parar` are asked, the
// server checks who may (whoever directs or rules, as for every switch) and publishes. A world without altavoces.json has no speakers: no
// state, no events, no per-tick work (the part has no onTick at all). The file itself is never read by a page.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { textoNoPuede, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { ALTAVOCES_MAX, MS_MAX, PISTA_RE, RADIO_DEFECTO_M, RADIO_MAX_M, RADIO_MIN_M, TICK_HZ, TICK_MAX, VOLUMEN_DEFECTO, musica } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar, num } from "../valores.ts";

export type Altavoz = { id: string; nombre: string; x: number; y: number; z: number; radio: number; pista: string; titulo: string; credito: string; ambiente: boolean; bucle: boolean; volumen: number; sonando: boolean };
export type Opciones = { altavoces?: Altavoz[]; activa?: boolean };
export const FICHERO = "altavoces.json", ESQUEMA = "numinia-engine/altavoces@1";
const MS_POR_TIC = 1000 / TICK_HZ;

/** `entorno/altavoces.json` (numinia-engine/altavoces@1): { activa?, altavoces: [{ id?, pista, titulo?, credito?, nombre?, x, y?, z, radio?, ambiente?, bucle?, volumen?, sonando? }] }.
 * `pista` = «<sha256>.ogg» or «<sha256>.mp3», a file of the world's uploads. Each wrong speaker is left out with its path and how to fix it (never throws). No file = off (null). */
export function leerAltavoces(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  const problemas: string[] = [];
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false, altavoces: [] }, problemas: ["altavoces.json debe ser un objeto { activa, altavoces }"] };
  const o = crudo as Record<string, unknown>;
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  if (o.altavoces !== undefined && !Array.isArray(o.altavoces)) problemas.push("altavoces: debe ser una lista de { id, pista, x, z, radio, titulo }");
  const lista: Altavoz[] = [], vistos = new Set<string>();
  let sobran = 0;
  (Array.isArray(o.altavoces) ? o.altavoces : []).forEach((s, i) => {
    const t = (s ?? {}) as Record<string, unknown>;
    const ambiente = t.ambiente === true;
    if (t.ambiente !== undefined && typeof t.ambiente !== "boolean") { problemas.push(`altavoces[${i}].ambiente: true (se oye por todo el mundo) o false (se oye cerca de su sitio)`); return; }
    const x = t.x === undefined && ambiente ? 0 : num(t.x), z = t.z === undefined && ambiente ? 0 : num(t.z);
    if (x === null || z === null || Math.abs(x) > 2000 || Math.abs(z) > 2000) { problemas.push(`altavoces[${i}]: x y z en metros (entre -2000 y 2000; solo un altavoz de ambiente puede no llevarlos)`); return; }
    if (typeof t.pista !== "string" || !PISTA_RE.test(t.pista)) { problemas.push(`altavoces[${i}].pista: «${cortar(String(t.pista ?? ""), 24)}» no vale: el nombre de un fichero de música del mundo, "<sha256>.ogg" o "<sha256>.mp3" (64 cifras hexadecimales; se calcula con sha256sum y se guarda en datos/activos/; solo OGG y MP3)`); return; }
    if (lista.length >= ALTAVOCES_MAX) { if (!sobran++) problemas.push(`altavoces: como mucho ${ALTAVOCES_MAX} (los demás no se usan): quita altavoces de entorno/altavoces.json`); return; }
    const id = t.id === undefined ? `a${i + 1}` : String(t.id);
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(id)) { problemas.push(`altavoces[${i}].id: «${cortar(id, 20)}» no vale (1–16 letras, cifras, - o _)`); return; }
    if (vistos.has(id)) { problemas.push(`altavoces[${i}].id: «${id}» está repetido`); return; }
    const radio = t.radio === undefined ? RADIO_DEFECTO_M : num(t.radio), y = t.y === undefined ? 0 : num(t.y), volumen = t.volumen === undefined ? VOLUMEN_DEFECTO : num(t.volumen);
    if (radio === null || radio < RADIO_MIN_M || radio > RADIO_MAX_M) { problemas.push(`altavoces[${i}].radio: de ${RADIO_MIN_M} a ${RADIO_MAX_M} metros (hasta dónde se oye)`); return; }
    if (y === null || y < -100 || y > 500) { problemas.push(`altavoces[${i}].y: la altura del altavoz en metros (entre -100 y 500)`); return; }
    if (volumen === null || volumen < 0 || volumen > 1) { problemas.push(`altavoces[${i}].volumen: de 0 a 1`); return; }
    if (t.bucle !== undefined && typeof t.bucle !== "boolean") { problemas.push(`altavoces[${i}].bucle: true (se repite) o false (suena una vez)`); return; }
    if (t.sonando !== undefined && typeof t.sonando !== "boolean") { problemas.push(`altavoces[${i}].sonando: true (suena al arrancar el mundo, lo normal) o false (empieza parado)`); return; }
    vistos.add(id);
    const nombre = cortar(typeof t.nombre === "string" && t.nombre.trim() ? t.nombre : `Altavoz ${lista.length + 1}`, 60);
    lista.push({ id, nombre, x, y, z, radio, pista: t.pista, titulo: cortar(typeof t.titulo === "string" && t.titulo.trim() ? t.titulo : nombre, 80), credito: cortar(typeof t.credito === "string" ? t.credito : "", 120), ambiente, bucle: t.bucle !== false, volumen: Math.round(volumen * 100) / 100, sonando: t.sonando !== false });
  });
  return { valor: { activa: o.activa !== false, altavoces: lista }, problemas };
}

/** The ms into the track a speaker is at, at server tick `t` (what a page works out from its own copy of the clock). Pure; `v` is what the state holds. */
export function posicionMs(v: { sonando: boolean; desde: number; quieto: number }, t: number): number {
  return v.sonando ? Math.max(0, Math.round((t - v.desde) * MS_POR_TIC)) : v.quieto;
}
/** What the speaker's card says, in both languages (the card template puts it after «Altavoz · »). Pure. */
export function textoEstado(titulo: string, credito: string, sonando: boolean): { es: string; en: string } {
  const c = credito ? ` (${credito})` : "";
  return { es: cortar(`${sonando ? "suena" : "en pausa"} «${titulo}»${c}`, 130), en: cortar(`${sonando ? "playing" : "paused"} "${titulo}"${c}`, 130) };
}

const TEXTOS: Record<string, Record<string, string>> = {
  en: { apagada: "Music is off in this world (or it has no speakers).", no_hay: "There is no speaker «{id}» in this world.", ya_suena: "It is already playing.", ya_parada: "It is already stopped.", ya_on: "Music is already on.", ya_off: "Music is already off." },
  es: { apagada: "La música está apagada en este mundo (o no tiene altavoces).", no_hay: "No hay un altavoz «{id}» en este mundo.", ya_suena: "Ya suena.", ya_parada: "Ya está parada.", ya_on: "La música ya está encendida.", ya_off: "La música ya está apagada." },
};
const t = (lang: string, k: string, v: Record<string, string> = {}) => (TEXTOS[lang]?.[k] ?? TEXTOS.en[k] ?? k).replace(/\{(\w+)\}/g, (_m, n) => v[n] ?? "");

const enMundo: WorldPart = {
  files: ["altavoces.json"],
  load: (w) => {
    const leido = leerAltavoces(w.read("altavoces.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] altavoces.json: ${pr}`);
    return crearMusica(leido?.valor ?? null, w.io, w.language);
  },
};
export const crearMusica = (opts: Opciones | null = null, io?: EntornoMundo, idioma?: string) => serverPart(musica, (api: ServerApi) => {
  const lang = idioma ?? "es";
  // a world without altavoces.json has none (off, cost 0); with it, the music is on unless it says `activa: false`. Without a folder to
  // write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as { activa?: boolean } | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa !== false);
  const altavoces: Altavoz[] = opts?.altavoces ?? [];
  const marcha = new Map<string, { sonando: boolean; desde: number; quieto: number }>();
  const guardar = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, ...cambios }); return ""; }
    return r;
  };
  const publicar = (a: Altavoz) => {
    const m = marcha.get(a.id)!, tx = textoEstado(a.titulo, a.credito, m.sonando);
    api.state.set(a.id, { nombre: a.nombre, x: a.x, y: a.y, z: a.z, radio: a.radio, pista: a.pista, titulo: a.titulo, credito: a.credito, estado: tx.es, estadoEn: tx.en, sonando: m.sonando, desde: Math.min(TICK_MAX, m.desde), quieto: Math.min(MS_MAX, m.quieto), ambiente: a.ambiente, bucle: a.bucle, volumen: a.volumen },
      a.ambiente ? undefined : { at: { x: a.x, z: a.z } });
  };
  const quienOye = (a: Altavoz) => (a.ambiente ? "all" as const : { near: { x: a.x, z: a.z }, radius: a.radio });
  const montar = () => {
    const t = api.tick();
    for (const a of altavoces) {
      if (!marcha.has(a.id)) marcha.set(a.id, { sonando: a.sonando, desde: t, quieto: 0 });
      if (!/^[0-9a-f]{64}\.(ogg|mp3)$/.test(a.pista) || !api.activo(a.pista.slice(0, 64), a.pista.slice(65))) api.log(`el altavoz «${a.id}» nombra ${a.pista.slice(0, 20)}…, que no está en los ficheros del mundo (datos/activos/): no sonará hasta que lo subas`);
      publicar(a);
    }
  };
  const desmontar = () => { for (const k of api.state.keys()) api.state.delete(k); };

  /** Start or pause one speaker; true if it changed. */
  const mover = (a: Altavoz, suena: boolean): boolean => {
    const m = marcha.get(a.id);
    if (!m || m.sonando === suena) return false;
    const t = api.tick();
    if (suena) { m.desde = Math.max(0, t - Math.round(m.quieto / MS_POR_TIC)); m.sonando = true; }
    else { m.quieto = Math.min(MS_MAX, Math.max(0, Math.round((t - m.desde) * MS_POR_TIC))); m.sonando = false; }
    publicar(a);
    api.emit(suena ? "suena" : "pausa", suena ? { cosa: a.id, titulo: a.titulo, credito: a.credito } : { cosa: a.id, titulo: a.titulo }, quienOye(a));
    return true;
  };
  const dirigir = (e: number, id: string, suena: boolean) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, textoNoPuede(lang));
    if (!encendido || !altavoces.length) return api.rechazar(e, t(lang, "apagada"));
    const blanco = id === "" ? altavoces : altavoces.filter((a) => a.id === id);
    if (!blanco.length) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 20) }));
    const cambiados = blanco.filter((a) => mover(a, suena));
    if (!cambiados.length) return api.rechazar(e, t(lang, suena ? "ya_suena" : "ya_parada"));
    api.log(`${api.nombreDe(e)} ${suena ? "pone" : "para"} la música (${cambiados.map((a) => a.id).join(", ")})`);
  };
  api.on("poner", (e, m) => dirigir(e, String(m.id ?? ""), true));
  api.on("parar", (e, m) => dirigir(e, String(m.id ?? ""), false));

  /** The switch (Features window): who directs or rules turns the music on or off for the whole world. */
  const encender = (e: number, activa: boolean) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, textoNoPuede(lang));
    if (activa === encendido) return api.rechazar(e, t(lang, activa ? "ya_on" : "ya_off"));
    const fallo = guardar({ activa });
    if (fallo) return api.rechazar(e, fallo);
    encendido = activa;
    if (activa) {
      montar();
      api.log(`${api.nombreDe(e)} enciende la música: ${altavoces.length} altavoz(ces)`);
      if (!altavoces.length) api.emit("aviso", { texto: "Música encendida, pero este mundo no tiene altavoces: sube una pista .ogg o .mp3 y apúntala en entorno/altavoces.json (guía: docs/extender/musica.md)." }, { to: e });
    } else {
      marcha.clear(); desmontar(); // off: the speakers vanish; on again they start afresh from the file's `sonando`
      api.log(`${api.nombreDe(e)} apaga la música (los altavoces se guardan)`);
    }
    api.emit("encendido", { activa: encendido }, "all");
  };
  api.on("encender", conDeshacer(api, "musica", () => encendido, (e, m) => encender(e, m.activa === true)));
  vigilarPermiso(api);
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });

  if (encendido) { montar(); api.log(`musica: ${altavoces.length} altavoz(ces)`); }
}, enMundo);

export default crearMusica();
