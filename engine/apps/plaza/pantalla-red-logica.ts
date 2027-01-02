// pantalla-red-logica (M18 trozo 3): the decisions behind sending and watching a shared screen, with no DOM, no WebCodecs and no socket so node:test
// can run them (test/pantalla-red.test.ts). pantalla-red.ts does the browser's part and asks these.
import { tx } from "../../packages/feature/src/idioma.ts";
import { PANTALLA_VP8, PANTALLA_H264, PANTALLA_LADO_MAX, PANTALLA_FPS, PANTALLA_CLAVE_S, PANTALLA_MOTIVO } from "../../packages/net/src/index.ts";

/** Display text only. Keep direction overrides and line breaks out of the surrounding sentence. */
export function sharingTitle(raw?: string): string {
  const name = raw?.replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
  return tx(`${name || "Someone"} is sharing`, `${name || "Alguien"} está compartiendo`);
}

/** The WebCodecs codec strings per wire codec: VP8 first (every Chromium and Firefox), H.264 baseline level 3.1 where that is what the browser encodes (Safari). */
export const CODEC_CADENA: Record<number, string> = { [PANTALLA_VP8]: "vp8", [PANTALLA_H264]: "avc1.42E01F" };
/** Wire codecs in the order the sender tries them. */
export const CODECS_ORDEN = [PANTALLA_VP8, PANTALLA_H264] as const;

/** The size to encode at: the share's own size scaled down so neither side passes PANTALLA_LADO_MAX, both even (the encoders want it), never below 16. */
export function tamanoEmision(ancho: number, alto: number, max = PANTALLA_LADO_MAX): { ancho: number; alto: number } {
  const a = Math.max(1, Math.round(ancho)), h = Math.max(1, Math.round(alto));
  const k = Math.min(1, max / Math.max(a, h));
  const par = (v: number) => Math.max(16, Math.min(max, Math.round((v * k) / 2) * 2));
  return { ancho: par(a), alto: par(h) };
}

/** Target bitrate (bits/s) for a size at PANTALLA_FPS: a text screen compresses well, so ~0.1 bits a pixel, kept inside the server's 250 kB/s guard (2 Mbit/s). */
export function bitrateEmision(ancho: number, alto: number): number {
  return Math.max(200_000, Math.min(1_200_000, Math.round(ancho * alto * PANTALLA_FPS * 0.1)));
}

/** Backpressure on the sender: with this many bytes still waiting in the socket, a frame is not even encoded (a slow link must not grow a queue). */
export const PENDIENTE_MAX = 256 * 1024;
export function debeSaltar(pendiente: number, codificando: number): boolean { return pendiente > PENDIENTE_MAX || codificando > 2; }

/** Is it time for a key frame? The first, every PANTALLA_CLAVE_S, or when the server asked. */
export function pideClave(frames: number, msDesdeUltima: number, pedida: boolean): boolean {
  return frames === 0 || pedida || msDesdeUltima >= PANTALLA_CLAVE_S * 1000;
}

/** What the viewer's page says when a share it watched ends or is refused (null = nothing to say). */
export function fraseFin(motivo: number, nombre: string, esPropia: boolean): string | null {
  const donde = nombre ? `«${nombre}»` : tx("the screen", "la pantalla");
  const M = PANTALLA_MOTIVO;
  if (esPropia) {
    switch (motivo) {
      case M.ocupada: return tx(`${donde} is already used by someone else: your screen shows in a window.`, `${donde} ya la está usando otra persona: tu pantalla se ve en una ventana.`);
      case M.lejos: return tx(`You are too far from ${donde}: your screen shows in a window.`, `Estás demasiado lejos de ${donde}: tu pantalla se ve en una ventana.`);
      case M.moderacion: return tx("Someone with permission stopped your shared screen.", "Alguien con permiso ha detenido tu pantalla compartida.");
      case M.noPermitido: return tx("In this world only moderators may share on screens: only you see yours, in a window.", "En este mundo solo los moderadores pueden compartir en las pantallas: la tuya la ves solo tú, en una ventana.");
      case M.noExiste: case M.borrada: return tx(`${donde} no longer exists: your screen shows in a window.`, `${donde} ya no existe: tu pantalla se ve en una ventana.`);
      default: return null; // fin: you asked for it, the page already said it
    }
  }
  switch (motivo) {
    case M.fueraDeAlcance: return null; // walking away is not news
    case M.seFue: case M.fin: case M.lejos: case M.noPermitido: return tx(`They stopped sharing their screen on ${donde}.`, `Han dejado de compartir su pantalla en ${donde}.`);
    case M.moderacion: return tx(`The shared screen of ${donde} was stopped.`, `Han detenido la pantalla compartida de ${donde}.`);
    case M.borrada: return tx(`${donde} has disappeared.`, `${donde} ha desaparecido.`);
    default: return null;
  }
}

/** The viewer's state machine for one incoming share: it can only start from a key frame, and a key frame that does not decode sends it back to waiting. Pure. */
export class EsperaClave {
  private espera = true;
  get esperando(): boolean { return this.espera; }
  /** Feed a joined frame: true when it may be decoded. */
  admitir(clave: boolean): boolean { if (this.espera && !clave) return false; if (clave) this.espera = false; return true; }
  /** The decoder failed or fell behind: wait for the next key frame. */
  fallo(): void { this.espera = true; }
}

/** How long the source must keep a new size before the encoder follows it (ms): dragging a window's corner gives a new size every frame. */
export const TAMANO_ESTABLE_MS = 400;
/** Follows the size of the picture being shared. The browser's own answer when a share starts is provisional and a window can change shape,
 * so the size to encode at is read from the playing video, over and over; a new one counts once it has held for TAMANO_ESTABLE_MS. Pure. */
export class TamanoVivo {
  private visto = "";
  private desde = 0;
  /** `actual` is the size being encoded, `fuente` the picture's own now. Returns the size to change to, or null to go on as it is. */
  mirar(actual: { ancho: number; alto: number }, fuente: { ancho: number; alto: number }, ahora: number): { ancho: number; alto: number } | null {
    if (!(fuente.ancho > 0 && fuente.alto > 0)) { this.visto = ""; return null; }
    const t = tamanoEmision(fuente.ancho, fuente.alto), clave = `${t.ancho}x${t.alto}`;
    if (t.ancho === actual.ancho && t.alto === actual.alto) { this.visto = ""; return null; }
    if (clave !== this.visto) { this.visto = clave; this.desde = ahora; return null; }
    return ahora - this.desde >= TAMANO_ESTABLE_MS ? t : null;
  }
}

/** Where the picture goes in the encoder's canvas: all of it when the canvas was made for this size (rounding to even must not leave a
 * black line), fitted with bars while a new size settles. */
export function colocarImagen(ancho: number, alto: number, cajaAncho: number, cajaAlto: number): { x: number; y: number; ancho: number; alto: number } {
  const t = tamanoEmision(ancho, alto);
  return t.ancho === cajaAncho && t.alto === cajaAlto ? { x: 0, y: 0, ancho: cajaAncho, alto: cajaAlto } : encajar(ancho, alto, cajaAncho, cajaAlto);
}

/** Where a picture of `ancho`×`alto` goes inside a canvas of `cajaAncho`×`cajaAlto` without stretching: centred, bars on two sides. */
export function encajar(ancho: number, alto: number, cajaAncho: number, cajaAlto: number): { x: number; y: number; ancho: number; alto: number } {
  if (!(ancho > 0 && alto > 0)) return { x: 0, y: 0, ancho: cajaAncho, alto: cajaAlto };
  const k = Math.min(cajaAncho / ancho, cajaAlto / alto);
  const w = Math.round(ancho * k), h = Math.round(alto * k);
  return { x: Math.floor((cajaAncho - w) / 2), y: Math.floor((cajaAlto - h) / 2), ancho: w, alto: h };
}

/** Bits per second of the Opus sound of a share. */
export const bitrateSonido = (canales: number): number => (canales >= 2 ? 128_000 : 96_000);

/** The viewer's jitter buffer: how long after arrival a packet plays when the queue starts (or ran dry), and the most it may ever
 * be ahead. Past that the packet is skipped, so the delay never grows (seconds). */
export const SONIDO_COLCHON_S = 0.08, SONIDO_TOPE_S = 0.2;
export class ColaSonido {
  private siguiente = 0;
  /** When (on the audio clock, seconds) to start a packet that lasts `dura`, or null to skip it. */
  poner(ahora: number, dura: number): number | null {
    if (this.siguiente < ahora) this.siguiente = ahora + SONIDO_COLCHON_S;
    if (this.siguiente - ahora > SONIDO_TOPE_S) return null;
    const cuando = this.siguiente; this.siguiente += dura;
    return cuando;
  }
}
// Checking support must not pull the relay or the audio graph into the source picker.
export const puedeRecibir = () => !!(globalThis.VideoDecoder && globalThis.EncodedVideoChunk);
export const hayWebCodecs = () => !!(globalThis.VideoEncoder && globalThis.VideoFrame && puedeRecibir());
