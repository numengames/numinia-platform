// video — server part. Keeps the world's screens (videos.json) in the shared state and answers `abrir {id}`: it checks the
// person is near (`api.within`) and gives back, to that person only, the ONE address to use, built by the provider from the
// reference the file validated. A page never invents an address. The server plays nothing and keeps nobody's "now watching".
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { textoNoPuede, guardarEnMundo, puedeInterruptor, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { video } from "./feature.ts";
import { ESQUEMA, FICHERO } from "./esquema.ts";
import type { PantallaFichero } from "./esquema.ts";
import { proveedor } from "./proveedores/index.ts";
import { leerEnlace } from "./enlace-pegado.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerVideos } from "./esquema.ts";
import { cortar } from "../valores.ts";

const TEXTOS: Record<string, Record<string, string>> = {
  en: { apagado: "The video screens are off in this world (whoever directs turns them on in Features).", no_hay: "There is no video screen «{id}».", lejos: "Come closer to {titulo} to watch it.", abres: "You open: {titulo}", ya: "The video screens are already {estado}.", on: "on", off: "off", sin_proveedor: "unknown provider «{p}»", no_pones: "Only whoever directs or builds in this world may change the video.", no_vale: "That link does not work here. Paste a YouTube video, a Twitch channel or a video of this world (other sites: only the ones on the world's list)." },
  es: { apagado: "Las pantallas de vídeo están apagadas en este mundo (quien dirige las enciende en Funcionalidades).", no_hay: "No hay ninguna pantalla de vídeo «{id}».", lejos: "Acércate a {titulo} para verlo.", abres: "Abres: {titulo}", ya: "Las pantallas de vídeo ya están {estado}.", on: "encendidas", off: "apagadas", sin_proveedor: "proveedor «{p}» desconocido", no_pones: "Solo quien dirige o construye en este mundo puede cambiar el vídeo.", no_vale: "Ese enlace no sirve aquí. Pega un vídeo de YouTube, un canal de Twitch o un vídeo de este mundo (otras páginas: solo las de la lista del mundo)." },
};
const t = (lang: string, k: string, v: Record<string, string> = {}) => (TEXTOS[lang]?.[k] ?? TEXTOS.en[k] ?? k).replace(/\{(\w+)\}/g, (_m, n) => v[n] ?? "");

const enMundo: WorldPart = {
  files: ["videos.json"],
  load: (w) => {
    const crudo = w.read("videos.json"), leido = crudo === undefined ? null : leerVideos(crudo, w.language);
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] videos.json: ${pr.path}: ${pr.message} (esa parte no se usa)`);
    return crearVideo({ pantallas: leido?.pantallas, hosts: leido?.hosts, activa: leido?.activa ?? false, idioma: w.language, io: w.io });
  },
};
/** `activa`: the switch (absent = on when `pantallas` is given). `hosts`: the sites an «enlace» may point to. `io`: the world's folder (none = the switch lasts this run). */
export const crearVideo = (opts: { pantallas?: PantallaFichero[]; hosts?: string[]; activa?: boolean; idioma?: string; io?: EntornoMundo } = {}) => serverPart(video, (api: ServerApi) => {
  const lang = opts.idioma ?? "es", lista = new Map<string, PantallaFichero>();
  let encendido = opts.activa ?? opts.pantallas !== undefined;
  const montar = () => {
    for (const f of opts.pantallas ?? []) {
      const v: Msg = { titulo: cortar(f.titulo, 60), proveedor: f.proveedor, ref: f.ref, poster: f.poster, x: f.x, y: f.y, z: f.z, ry: f.ry, ancho: f.ancho, alto: f.alto, alcance: f.alcance };
      if (api.state.set(f.id, v, { at: { x: f.x, z: f.z } })) lista.set(f.id, f); else api.log(`video: la pantalla «${f.id}» no cabe en el esquema y no se pone`);
    }
  };
  const desmontar = () => { for (const id of lista.keys()) api.state.delete(id); lista.clear(); };
  if (encendido) { montar(); if (lista.size) api.log(`video: ${lista.size} pantalla(s)`); }

  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });
  const puedePoner = (e: number): boolean => puedeInterruptor(api, e) || api.puede(e, "construir");
  const permiso = (e: number): void => { api.emit("permiso", { encender: puedeInterruptor(api, e), poner: puedePoner(e) }, { to: e }); };
  api.onJoin(permiso); api.onIdentify(permiso);
  api.listen("roles", "cambio", (m) => { permiso(Number(m.quien)); return true; });

  const abrir = (e: number, id: string): unknown => {
    if (!encendido) return api.rechazar(e, t(lang, "apagado"));
    const f = lista.get(id);
    if (!f) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 16) }));
    if (!api.within(e, id)) return api.rechazar(e, t(lang, "lejos", { titulo: f.titulo }));
    const p = proveedor(f.proveedor);
    if (!p) return api.rechazar(e, t(lang, "sin_proveedor", { p: f.proveedor }));
    if (f.senal) api.emit("senal", { quien: e, pantalla: id, evento: f.senal }, "server");
    api.emit("abierto", { id, proveedor: p.id, modo: p.modo, url: p.urlReproductor(f.ref), pagina: p.urlPagina(f.ref), padre: p.necesitaPadre, titulo: cortar(f.titulo, 60), texto: cortar(t(lang, "abres", { titulo: f.titulo }), 120) }, { to: e });
    return undefined;
  };
  api.on("abrir", (e, m) => abrir(e, String(m.id ?? "")));

  api.on("poner", (e, m) => {
    if (!encendido) return api.rechazar(e, t(lang, "apagado"));
    if (!puedePoner(e)) return api.rechazar(e, t(lang, "no_pones"));
    const id = String(m.id ?? ""), i = (opts.pantallas ?? []).findIndex((p) => p.id === id), f = lista.get(id);
    if (!f || i < 0) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 16) }));
    if (!api.within(e, id)) return api.rechazar(e, t(lang, "lejos", { titulo: f.titulo }));
    const nuevo = leerEnlace(String(m.enlace ?? ""), opts.hosts ?? []);
    if (!nuevo) return api.rechazar(e, t(lang, "no_vale"));
    // the file keeps everything else as it was written; the poster goes with the video it announced
    const crudo = opts.io?.leer?.(FICHERO) as { pantallas?: unknown } | undefined;
    if (Array.isArray(crudo?.pantallas)) {
      const pantallas = crudo.pantallas.map((p: Record<string, unknown>) => { if (p?.id !== id) return p; const { poster: _fuera, ...resto } = p; return { ...resto, ...nuevo }; });
      const fallo = guardarEnMundo(opts.io, FICHERO, ESQUEMA, { pantallas }, (l) => api.log(l));
      if (fallo && fallo !== "sin carpeta") return api.rechazar(e, fallo);
    }
    const puesta: PantallaFichero = { ...f, ...nuevo, poster: "" };
    opts.pantallas![i] = puesta; lista.set(id, puesta);
    api.state.set(id, { ...api.state.get(id)!, ...nuevo, poster: "" }, { at: { x: f.x, z: f.z } });
    api.log(`[video] ${cortar(api.who(e)?.nombre ?? `Persona ${e}`, 40)} pone ${nuevo.proveedor} en «${id}»`);
    abrir(e, id);
  });

  api.on("encender", conDeshacer(api, "video", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, textoNoPuede(lang));
    const activa = m.activa === true;
    if (activa === encendido) return api.rechazar(e, t(lang, "ya", { estado: t(lang, activa ? "on" : "off") }));
    const fallo = guardarEnMundo(opts.io, FICHERO, ESQUEMA, { activa }, (l) => api.log(l));
    if (fallo && fallo !== "sin carpeta") return api.rechazar(e, fallo);
    encendido = activa;
    if (activa) montar(); else desmontar();
    api.emit("encendido", { activa }, "all");
    api.log(`[video] ${cortar(api.who(e)?.nombre ?? `Persona ${e}`, 40)} ${activa ? "enciende" : "apaga"} las pantallas de vídeo (${opts.pantallas?.length ?? 0})`);
  }));
}, enMundo);
export default crearVideo();
