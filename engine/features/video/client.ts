// video — client part. Keeps the screens as the server publishes them and draws each one in the world (view.place): a slab, or
// the poster when it has one. It asks `abrir`; the server answers with the address (`abierto`). Local video (modo textura) is
// drawn right here as a plane that plays the file (a WebGL texture: it also shows inside VR); the other modes are drawn by the
// page's panel (apps/plaza/video-pantalla.ts), which only creates a player after a click. Closing puts the poster back.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, PlacedObject } from "../../packages/feature/src/index.ts";
import { video as decl } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The house block (features/objetos/biblioteca.json «bloque», CC0): the screen when it has no poster. */
const MODELO = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
export type Pantalla = { id: string; titulo: string; proveedor: string; ref: string; poster: string; x: number; y: number; z: number; ry: number; ancho: number; alto: number; alcance: number };
export type Abierto = { id: string; proveedor: string; modo: "textura" | "panel" | "fuera"; url: string; pagina: string; padre: boolean; titulo: string; texto: string };
export type Que = "pantallas" | "abierto" | "cerrado" | "rechazado" | "encendido" | "permiso";
type Res = { ok: true } | { ok: false; why: string };
const SIN = (): Res => ({ ok: false, why: tx("the video screens function is not on this server", "la función de pantallas de vídeo no está en este servidor") });
const ARCHIVO = /^\/a\/([0-9a-f]{64})\.(mp4|webm|png|jpg|webp)$/;

/** A screen at rest: its poster as a picture on a plane, else a thin dark slab. Pure. */
export function reposo(p: Pantalla): PlacedObject {
  const m = ARCHIVO.exec(p.poster ? `/a/${p.poster}` : "");
  if (m) return { model: m[1], kind: "imagen", ext: m[2], x: p.x, y: p.y, z: p.z, rx: 0, ry: p.ry, rz: 0, sx: p.alto, sy: p.alto, sz: p.alto, animate: false };
  return { model: MODELO, x: p.x, y: p.y, z: p.z, rx: 0, ry: p.ry, rz: 0, sx: p.ancho, sy: p.alto, sz: 0.06, animate: false };
}
/** The same place playing a world's video file (loops, muted until the page's first gesture, same clock for everyone). Null = not a file of the world. Pure. */
export function reproduciendo(p: Pantalla, url: string): PlacedObject | null {
  const m = ARCHIVO.exec(url);
  return m ? { model: m[1], kind: "video", ext: m[2], x: p.x, y: p.y, z: p.z, rx: 0, ry: p.ry, rz: 0, sx: p.alto, sy: p.alto, sz: p.alto, animate: false, reach: "burbuja", radius: p.alcance } : null;
}

export function crearCliente() {
  let A: ClientApi | null = null;
  let encendida = false, activo: Abierto | null = null, nivelBajo: () => boolean = () => false;
  const estado = { puede: false, poner: false, ultimoRechazo: "" };
  const oyentes = new Set<(q: Que, id?: string) => void>();
  const avisar = (q: Que, id?: string) => { for (const f of oyentes) { try { f(q, id); } catch { /* a page's listener must not stop the rest */ } } };
  const leer = (k: string, v: Msg): Pantalla => ({ id: k, titulo: String(v.titulo), proveedor: String(v.proveedor), ref: String(v.ref), poster: String(v.poster ?? ""), x: Number(v.x), y: Number(v.y), z: Number(v.z), ry: Number(v.ry), ancho: Number(v.ancho), alto: Number(v.alto), alcance: Number(v.alcance) });
  const una = (id: string): Pantalla | null => { const v = A?.state.get(id); return v ? leer(id, v) : null; };
  const dibujar = (id: string) => { const p = una(id); A?.view.place?.(`video:${id}`, p ? reposo(p) : null); A?.view.tag?.(`video:${id}`, p ? { text: p.titulo, x: p.x, y: p.y + p.alto / 2 + 0.3, z: p.z } : null); };
  const cerrar = (): void => {
    if (!activo) return;
    const id = activo.id; activo = null; dibujar(id); avisar("cerrado", id);
  };
  const ctl = {
    estado,
    /** Every screen the server told this page about. */
    pantallas: (): Pantalla[] => (A ? A.state.keys().sort().map((k) => leer(k, A!.state.get(k) as Msg)) : []),
    uno: una,
    activa: (): boolean => encendida,
    /** The screen open on this page now (one at a time), or null. */
    abierto: (): Abierto | null => activo,
    abrir: (id: string): Res => (A ? A.send("abrir", { id }) : SIN()),
    /** Put another video on a screen by its link (the server checks who and which sites, keeps it and opens it for you). */
    poner: (id: string, enlace: string): Res => (A ? A.send("poner", { id, enlace }) : SIN()),
    cerrar,
    /** The page says whether this device is too weak to play anything (tier C/D): the screen then shows its poster and a link only. */
    ponerNivelBajo: (f: () => boolean) => { nivelBajo = f; },
    alCambiar: (f: (q: Que, id?: string) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
    /** The switch of the Features window (asks; the server checks who and keeps it in videos.json). */
    interruptor: { estado, activa: (): boolean => encendida, poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : SIN()) },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((k, v) => {
      if (!v && activo?.id === k) activo = null;
      if (v && activo?.id === k && !activo.pagina.toLowerCase().includes(String(v.ref).toLowerCase())) cerrar(); // somebody put another video on it
      if (!(activo?.id === k)) dibujar(k);
      avisar("pantallas", k);
    });
    api.on("abierto", (m) => {
      const a: Abierto = { id: String(m.id), proveedor: String(m.proveedor), modo: String(m.modo) as Abierto["modo"], url: String(m.url), pagina: String(m.pagina), padre: m.padre === true, titulo: String(m.titulo), texto: String(m.texto) };
      const anterior = activo; activo = a;
      if (anterior && anterior.id !== a.id) dibujar(anterior.id);       // one video at a time
      const p = una(a.id), cuerpo = p && a.modo === "textura" && !nivelBajo() ? reproduciendo(p, a.url) : null;
      if (cuerpo) api.view.place?.(`video:${a.id}`, cuerpo);
      avisar("abierto", a.id);
    });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); avisar("rechazado"); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; estado.poner = m.poner === true; avisar("permiso"); });
    api.on("encendido", (m) => { encendida = m.activa === true; avisar("encendido"); });
  });
  return { part: parte, video: ctl };
}

const pagina = crearCliente();
export const pantallasVideo = pagina.video;
export const interruptor = pagina.video.interruptor;
export default pagina.part;
