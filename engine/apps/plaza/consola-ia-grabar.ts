// consola-ia-grabar (consola-ia story 3): the pure part of «Record». One clip at a time for the AI whose bubble you are in: the frames kept in memory
// while you talk, the seconds counted, the cap of 20 s, and what each line that comes back means in words. No DOM, no microphone: consola-ia.ts
// joins this to the keys, the buttons and voz.ts. Nothing here is written anywhere; `cancelar` and `enviar` both empty it.
import { VOZIA_CLIP_MAX, VOZIA_CLIP_S, VOZIA_ENTENDIDO, VOZIA_FALLO, VOZIA_FUERA, VOZIA_HZ, VOZIA_LARGO, VOZIA_NO_ENTENDI, VOZIA_ORDEN, VOZIA_SIN_OIDO, VOZIA_SIN_VOZ } from "../../packages/net/src/index.ts";
import type { TextosConsola } from "./consola-ia-es.ts";

export { VOZIA_CLIP_S as CLIP_S };

export type Clip = { ia: number; tramas: Uint8Array[] };
export type EstadoGrabando = { ia: number; segundos: number; lleno: boolean };

/** The recording in progress (or none). `ahora` is the page clock in ms; seconds come from the audio itself (bytes ÷ 16 000), not from the clock. */
export function crearGrabacion() {
  let cur: { ia: number; tramas: Uint8Array[]; bytes: number } | null = null;
  return {
    /** Start for this AI. false when one is already recording (only one at a time). */
    empezar(ia: number): boolean { if (cur) return false; cur = { ia, tramas: [], bytes: 0 }; return true; },
    /** One frame of µ-law 16 kHz. Returns true while there is room; false once the clip is at its cap (the page then sends it). The frame that crosses the cap is cut to fit. */
    trama(u: Uint8Array): boolean {
      if (!cur) return false;
      const sitio = VOZIA_CLIP_MAX - cur.bytes;
      if (sitio <= 0) return false;
      const parte = u.length > sitio ? u.slice(0, sitio) : u.slice();
      cur.tramas.push(parte); cur.bytes += parte.length;
      return cur.bytes < VOZIA_CLIP_MAX;
    },
    estado(): EstadoGrabando | null { return cur && { ia: cur.ia, segundos: cur.bytes / VOZIA_HZ, lleno: cur.bytes >= VOZIA_CLIP_MAX }; },
    grabando: (): boolean => cur !== null,
    paraQuien: (): number => cur?.ia ?? -1,
    /** Stop and hand the clip over (null when nothing was recorded). Empties it. */
    enviar(): Clip | null { const c = cur; cur = null; return c && c.bytes > 0 ? { ia: c.ia, tramas: c.tramas } : null; },
    /** Stop and throw everything away. */
    cancelar(): void { cur = null; },
  };
}

/** `0:07`-style seconds for the counter (whole seconds, never above the cap). */
export const contador = (segundos: number): string => `${Math.min(VOZIA_CLIP_S, Math.floor(segundos))}`;

const CLAVE: Readonly<Record<number, keyof TextosConsola>> = {
  [VOZIA_SIN_OIDO]: "sinOido", [VOZIA_NO_ENTENDI]: "noEntendi", [VOZIA_FALLO]: "falloOido",
  [VOZIA_FUERA]: "fuera", [VOZIA_LARGO]: "largo", [VOZIA_ORDEN]: "ordenVoz", [VOZIA_SIN_VOZ]: "sinVozMundo",
};
/** What a line that came back says, in this language. `ENTENDIDO` carries the words the AI's ear made of your voice (somebody's text: shown as text only). Unknown codes say nothing. */
export function palabrasDeLinea(codigo: number, texto: string, nombre: string, t: TextosConsola): { texto: string; entendido: boolean } | null {
  if (codigo === VOZIA_ENTENDIDO) return texto.trim() ? { texto: t.entendido.replace("{texto}", texto.trim()), entendido: true } : null;
  const k = CLAVE[codigo];
  return k ? { texto: String(t[k]).replace("{nombre}", nombre), entendido: false } : null;
}

/** The notice of the first time (provisional wording, to be read by lawyers): accepted once per browser, in its own key (never the one of «Hablar con ella»). */
export const CLAVE_AVISO_VOZ = "numinia.consola-ia.aviso-voz";
type Almacen = Pick<Storage, "getItem" | "setItem">;
export const avisoVozAceptado = (a: Almacen | null | undefined): boolean => { try { return a?.getItem(CLAVE_AVISO_VOZ) === "1"; } catch { return false; } };
export const aceptarAvisoVoz = (a: Almacen | null | undefined): void => { try { a?.setItem(CLAVE_AVISO_VOZ, "1"); } catch { /* no storage: it asks again next time */ } };
