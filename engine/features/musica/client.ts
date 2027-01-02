// musica — client part (PZ2). It keeps the speakers as the server publishes them, draws each one (a small box of the house block, CC0,
// with its name over it: `view.place` / `view.tag`, nothing per frame) and keeps the «Music» switch of the Features window. The SOUND is not
// here: it is the page's lazy chunk apps/plaza/musica.ts (a streamed `<audio>` into the audio graph's music bus), which loads only when a
// speaker exists. The pure rules (where in the track the world is, who hears which speaker) are pista.ts. Local mute is this page's own
// (never sent): the world's pause is the server's.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, PlacedObject } from "../../packages/feature/src/index.ts";
import { musica as decl } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The house block (features/objetos/biblioteca.json «bloque», CC0): a speaker's cabinet. No new asset. */
export const MODELO_CAJA = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
export type Altavoz = { id: string; nombre: string; titulo: string; credito: string; pista: string; x: number; y: number; z: number; radio: number; ambiente: boolean; bucle: boolean; volumen: number; sonando: boolean; desde: number; quieto: number };
export type Que = "altavoces" | "rechazado" | "encendido" | "permiso" | "aviso";
type Res = { ok: true } | { ok: false; why: string };
const sinFuncion = (): Res => ({ ok: false, why: tx("the music function is not on this server", "la función de música no está en este servidor") });

/** The speaker's cabinet: 0.5 × 0.8 × 0.4 m standing on `y`. Pure. */
export const caja = (a: { x: number; y: number; z: number }): PlacedObject => ({ model: MODELO_CAJA, x: a.x, y: a.y + 0.4, z: a.z, rx: 0, ry: 0, rz: 0, sx: 0.5, sy: 0.8, sz: 0.4, animate: false });

export function crearCliente() {
  let A: ClientApi | null = null;
  let encendida = false, silencio = false;
  const estado = { puede: false, ultimoRechazo: "", ultimoAviso: "" };
  const oyentes = new Set<(q: Que, id?: string) => void>();
  const avisar = (q: Que, id?: string) => { for (const f of oyentes) { try { f(q, id); } catch { /* a page's listener must not stop the rest */ } } };
  const leer = (k: string, v: Msg): Altavoz => ({ id: k, nombre: String(v.nombre), titulo: String(v.titulo), credito: String(v.credito), pista: String(v.pista), x: Number(v.x), y: Number(v.y), z: Number(v.z), radio: Number(v.radio), ambiente: v.ambiente === true, bucle: v.bucle !== false, volumen: Number(v.volumen), sonando: v.sonando === true, desde: Number(v.desde), quieto: Number(v.quieto) });
  const una = (id: string): Altavoz | null => { const v = A?.state.get(id); return v ? leer(id, v) : null; };
  const dibujar = (id: string) => {
    const a = una(id);
    A?.view.place?.(`musica:${id}`, a && !a.ambiente ? caja(a) : null);
    A?.view.tag?.(`musica:${id}`, a && !a.ambiente ? { text: a.nombre, sub: `${a.sonando ? "♪ " : ""}${a.titulo}`, x: a.x, y: a.y + 1.1, z: a.z } : null);
  };
  const ctl = {
    estado,
    /** Every speaker the server told this page about, by id. */
    altavoces: (): Altavoz[] => (A ? A.state.keys().sort().map((k) => leer(k, A!.state.get(k) as Msg)) : []),
    uno: una,
    activa: (): boolean => encendida,
    /** Ask the server to play / pause one speaker (or all with ""). Refused with the reason when this person may not. */
    poner: (id = ""): Res => (A ? A.send("poner", { id }) : sinFuncion()),
    parar: (id = ""): Res => (A ? A.send("parar", { id }) : sinFuncion()),
    /** This page's own mute (never sent): the music plays for everyone else. */
    silenciado: (): boolean => silencio,
    silenciar: (s: boolean) => { if (silencio !== s) { silencio = s; avisar("altavoces"); } },
    alCambiar: (f: (q: Que, id?: string) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
    /** The switch of the Features window (asks; the server checks who and keeps it in altavoces.json). */
    interruptor: { estado, activa: (): boolean => encendida, poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : sinFuncion()) },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((k) => { dibujar(k); avisar("altavoces", k); });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); avisar("rechazado"); });
    api.on("aviso", (m) => { estado.ultimoAviso = String(m.texto); avisar("aviso"); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; avisar("permiso"); });
    api.on("encendido", (m) => { encendida = m.activa === true; avisar("encendido"); });
  });
  return { parts: [parte], musica: ctl };
}

const pagina = crearCliente();
export const musica = pagina.musica;
export const interruptor = pagina.musica.interruptor;
export default pagina.parts[0];
