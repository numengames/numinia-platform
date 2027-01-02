// pantalla-red (M18 trozo 3): the browser's part of «my shared screen is seen by everyone near the video screen».
// Sending: the stream you already have (getDisplayMedia) is drawn at most PANTALLA_FPS times a second on a canvas at most 1280 px a side, each
// canvas picture is encoded by WebCodecs (VP8, or H.264 where that is all the browser has) and goes up in pieces over the game's own socket.
// The canvas and the encoder follow the size of the picture that really arrives (what the track says at the start is provisional, and a window
// can change shape): a size that holds for a moment is taken from a key frame on, in the same share. The announced size is only the first one.
// Watching: pieces of the share you are near arrive, are joined, decoded with WebCodecs and drawn on a canvas whose captureStream() goes to the
// same `pantallaEnVivo` the local share already uses — the video screen cannot tell a local share from a far one. No library, no service.
// Sound: the stream's audio track (tab or system audio, or the sound of a shared file) is encoded to Opus and goes up in its own packets; the
// viewer decodes it and plays it into an audio track of the same stream, so the screen's own audio graph places it in the world.
// A hidden tab keeps sending: the pictures are paced by a timer in a Web Worker (a page's own timers are slowed to one a second there) and
// the sound is read as it arrives (MediaStreamTrackProcessor, or an AudioWorklet where that does not exist), never by a timer.
// Where WebCodecs does not exist (older Safari, Quest Browser before its update) the page does not send and does not decode: the screen keeps
// its file and the sharer is told once. Nothing is stored anywhere; stopping stops every track and closes every encoder and decoder.
import { tx } from "../../packages/feature/src/idioma.ts";
import { PANTALLA_FPS, PANTALLA_FRAGMENTO, PANTALLA_MOTIVO, Montador } from "../../packages/net/src/index.ts";
import type { PantallaEstado, PantallaSonido, PantallaTrama } from "../../packages/net/src/index.ts";
import { audio } from "../../packages/render/src/audio/nucleo.ts"; // the engine's one audio graph
import { capturarSonido, relojFiable } from "./pantalla-red-captura.ts";
import { CODEC_CADENA, CODECS_ORDEN, ColaSonido, EsperaClave, PENDIENTE_MAX, TamanoVivo, bitrateSonido, colocarImagen, bitrateEmision, debeSaltar, fraseFin, hayWebCodecs, puedeRecibir, pideClave, tamanoEmision } from "./pantalla-red-logica.ts";
import { sharingTitle } from "./pantalla-red-logica.ts";
export { hayWebCodecs };

type Sesion = {
  entity: number;
  onPantallaEstado: ((e: PantallaEstado) => void) | null;
  onPantallaTrama: ((t: PantallaTrama & { id: number }) => void) | null;
  onPantallaClave: ((id: number) => void) | null;
  pantallaEmpezar(key: string, codec: number, ancho: number, alto: number): boolean;
  pantallaParar(key?: string): boolean;
  pantallaTrama(seq: number, clave: boolean, ts: number, frame: Uint8Array): boolean;
  onPantallaSonido: ((s: PantallaSonido & { id: number }) => void) | null;
  pantallaSonido(seq: number, canales: number, ts: number, datos: Uint8Array): boolean;
  enviadoPendiente(): number;
};
type Vista = { pantallaEnVivo(key: string, stream: MediaStream | null, oir?: boolean): boolean };
type Emision = { key: string; codec: number; enc: VideoEncoder; video: HTMLVideoElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; soltarReloj: () => void; soltarSonido: (() => void) | null; frames: number; ultimaClave: number; clavePedida: boolean; /** A frame did not go up: nothing until the next key frame, the rest would not decode. */ rota: boolean; tamano: TamanoVivo; cambiando: boolean; seq: number; id: number; t0: number };
export type LiveShare = {
  readonly id: number; title(): string;
  /** Local milestones only, never a report of what a person saw or heard. */
  reception(): { drawn: boolean; audioQueued: boolean; declarationSent: boolean } | null;
};
type Ver = { share: LiveShare; key: string; decoder: VideoDecoder; canvas: HTMLCanvasElement; montador: Montador; espera: EsperaClave; codec: number; nombre: string; flujo: MediaStream; sonido: Oido | null };
/** The viewer's sound: decoder → buffers on the engine's audio clock → a track of the share's stream. */
type Oido = { canales: number; decoder: AudioDecoder; salida: MediaStreamAudioDestinationNode; cola: ColaSonido; queued: boolean };

const g = globalThis as unknown as { VideoEncoder?: typeof VideoEncoder; VideoDecoder?: typeof VideoDecoder; VideoFrame?: typeof VideoFrame; EncodedVideoChunk?: typeof EncodedVideoChunk; AudioEncoder?: typeof AudioEncoder; AudioDecoder?: typeof AudioDecoder; EncodedAudioChunk?: typeof EncodedAudioChunk };

export function montarPantallaRed(o: { session: Sesion; view: Vista; decir(t: string): void; nombreDe(key: string): string; senderName?(entity: number): string | undefined; /** The server ended or refused MY share: the page puts it back in the floating window. `definitivo`: do not send it again by itself. */ alPararPropia?(key: string, definitivo?: boolean): void }) {
  const s = o.session;
  const estado = { enviando: null as string | null, viendo: 0, tramasEnviadas: 0, saltadas: 0, bytesEnviados: 0, tramasVistas: 0, sonidoEnviado: 0, sonidoBytes: 0, sonidoOido: 0, sonidoSaltado: 0, /** The size being encoded, and how many times it changed during this share. */ ancho: 0, alto: 0, cambios: 0, error: "" };

  // ---------- sending ----------
  let emi: Emision | null = null;
  // Start replies are ordered on this connection. A cancelled start may still get a reply
  // after a second request for the same screen. Never grant that reply to the new stream.
  const cancelled = new Map<string, number>();
  let vez = 0; // each start or stop: a start still waiting for the browser gives up when something else happened

  const configDe = (c: number, ancho: number, alto: number): VideoEncoderConfig =>
    ({ codec: CODEC_CADENA[c], width: ancho, height: alto, bitrate: bitrateEmision(ancho, alto), framerate: PANTALLA_FPS, latencyMode: "realtime", ...(c === 2 ? { avc: { format: "annexb" } } : {}) }) as VideoEncoderConfig;
  async function elegirCodec(ancho: number, alto: number): Promise<{ codec: number; config: VideoEncoderConfig } | null> {
    for (const c of CODECS_ORDEN) {
      const config = configDe(c, ancho, alto);
      try { const r = await g.VideoEncoder!.isConfigSupported(config); if (r.supported) return { codec: c, config: r.config ?? config }; } catch { /* next */ }
    }
    return null;
  }

  /** The picture has a new size: the same share goes on with it, from a key frame. A size this encoder cannot take leaves things as they are (bars). */
  async function cambiarTamano(e: Emision, t: { ancho: number; alto: number }): Promise<void> {
    e.cambiando = true;
    try {
      const config = configDe(e.codec, t.ancho, t.alto);
      const r = await g.VideoEncoder!.isConfigSupported(config);
      if (emi !== e || !r.supported) return;
      e.enc.configure(r.config ?? config); // what was already queued comes out first, at the old size
      e.canvas.width = t.ancho; e.canvas.height = t.alto; e.clavePedida = true;
      estado.ancho = t.ancho; estado.alto = t.alto; estado.cambios++;
    } catch { /* the old size goes on */ }
    finally { e.cambiando = false; }
  }

  /** The sound of the share, when the browser gave one and can encode Opus. Returns how to stop it. */
  function enviarSonido(e: Emision, stream: MediaStream): (() => void) | null {
    const pista = stream.getAudioTracks()[0];
    if (!pista || !g.AudioEncoder) return null;
    let enc: AudioEncoder | null = null, canales = 0, seq = 0, fallido = false;
    const soltar = capturarSonido(pista, (d) => {
      if (fallido || emi !== e || !e.id) return;
      if (!enc) {
        canales = Math.min(2, d.numberOfChannels);
        enc = new g.AudioEncoder!({
          output: (chunk) => {
            if (emi !== e || chunk.byteLength > PANTALLA_FRAGMENTO || s.enviadoPendiente() > PENDIENTE_MAX * 2) return;
            const datos = new Uint8Array(chunk.byteLength); chunk.copyTo(datos);
            if (s.pantallaSonido(seq++, canales, Math.round(performance.now() - e.t0) >>> 0, datos)) { estado.sonidoEnviado++; estado.sonidoBytes += datos.length; }
          },
          error: (err) => { fallido = true; estado.error = String(err?.message ?? err); },
        });
        enc.configure({ codec: "opus", sampleRate: d.sampleRate, numberOfChannels: canales, bitrate: bitrateSonido(canales), bitrateMode: "constant" });
      }
      try { enc.encode(d); } catch { fallido = true; } // another shape mid-share, or closed: the picture goes on
    });
    return () => { soltar(); try { enc?.close(); } catch { /* already closed */ } };
  }

  /** Start sending `stream` to the video screen `key`. Safe to call again for the same key (nothing happens) or another (the share moves). */
  async function empezar(key: string, stream: MediaStream): Promise<void> {
    if (emi?.key === key) return;
    // The relay keeps the old screen on a rejected move. Release it before changing destinations.
    parar();
    if (!hayWebCodecs()) { if (!estado.error) o.decir(tx("Your browser cannot send the screen to others (WebCodecs is missing): only you see it.", "Tu navegador no puede enviar la pantalla a los demás (falta WebCodecs): la ves solo tú.")); estado.error = "sin-webcodecs"; return; }
    const pista = stream.getVideoTracks()[0];
    if (!pista) return;
    const mio = ++vez;
    const video = document.createElement("video"); video.muted = true; video.playsInline = true; video.srcObject = new MediaStream([pista]);
    const soltarVideo = () => { video.pause(); video.srcObject = null; };
    try { await video.play(); } catch { /* a muted video plays; if not, the first frames are just black */ }
    if (mio !== vez || !stream.active) { soltarVideo(); return; } // something else started (or the share ended) meanwhile
    const ajustes = pista.getSettings(); // only for a picture that has no size yet: right after the picker this answer is provisional
    const { ancho, alto } = tamanoEmision(video.videoWidth || ajustes.width || 1280, video.videoHeight || ajustes.height || 720);
    const elegido = await elegirCodec(ancho, alto);
    if (mio !== vez || !stream.active) { soltarVideo(); return; }
    if (!elegido) { soltarVideo(); estado.error = "sin-codec"; o.decir(tx("Your browser has no video codec to send the screen: only you see it.", "Tu navegador no tiene un codec de vídeo para enviar la pantalla: la ves solo tú.")); return; }
    const canvas = document.createElement("canvas"); canvas.width = ancho; canvas.height = alto;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    const e = { key, codec: elegido.codec, video, canvas, ctx, soltarSonido: null, frames: 0, ultimaClave: 0, clavePedida: false, rota: false, tamano: new TamanoVivo(), cambiando: false, seq: 0, id: 0, t0: performance.now() } as Emision;
    e.enc = new g.VideoEncoder!({
      output: (chunk) => {
        if (emi !== e) return;
        const clave = chunk.type === "key";
        if (e.rota && !clave) { estado.saltadas++; return; }
        const datos = new Uint8Array(chunk.byteLength); chunk.copyTo(datos);
        const ts = Math.round((performance.now() - e.t0)) >>> 0;
        if (s.pantallaTrama(e.seq++, clave, ts, datos)) { e.rota = false; estado.tramasEnviadas++; estado.bytesEnviados += datos.length; }
        else { e.rota = true; e.clavePedida = true; estado.saltadas++; } // bigger than the wire takes
      },
      error: (err) => { estado.error = String(err?.message ?? err); if (emi === e) { parar(true); o.decir(tx("Sending your screen was cut off: only you see it.", "Se cortó el envío de tu pantalla: la ves solo tú.")); } },
    });
    e.enc.configure(elegido.config);
    if (!s.pantallaEmpezar(key, elegido.codec, ancho, alto)) { e.enc.close(); soltarVideo(); return; }
    e.soltarReloj = relojFiable(Math.round(1000 / PANTALLA_FPS), () => {
      if (emi !== e || !e.id || video.readyState < 2) return;
      const ahora = performance.now();
      if (debeSaltar(s.enviadoPendiente(), e.enc.encodeQueueSize)) { estado.saltadas++; e.clavePedida = true; return; } // slow link: skip, and the next one is a key frame
      const nuevo = e.cambiando ? null : e.tamano.mirar({ ancho: canvas.width, alto: canvas.height }, { ancho: video.videoWidth, alto: video.videoHeight }, ahora);
      if (nuevo) void cambiarTamano(e, nuevo);
      const r = colocarImagen(video.videoWidth, video.videoHeight, canvas.width, canvas.height); // while a new size settles: bars, never stretched
      if (r.ancho < canvas.width || r.alto < canvas.height) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(video, r.x, r.y, r.ancho, r.alto);
      const clave = pideClave(e.frames, ahora - e.ultimaClave, e.clavePedida);
      let fotograma: VideoFrame;
      try { fotograma = new g.VideoFrame!(canvas, { timestamp: Math.round((ahora - e.t0) * 1000) }); } catch { return; }
      try { e.enc.encode(fotograma, { keyFrame: clave }); if (clave) { e.ultimaClave = ahora; e.clavePedida = false; } e.frames++; }
      catch { /* encoder closed meanwhile */ }
      finally { fotograma.close(); }
    });
    emi = e; estado.enviando = key; estado.ancho = ancho; estado.alto = alto; estado.cambios = 0;
    e.soltarSonido = enviarSonido(e, stream);
  }
  /** Stop sending (the share itself may go on locally: the page decides). `avisar` tells the server. */
  function parar(avisar = true): void {
    vez++;
    const e = emi; if (!e) return;
    emi = null; estado.enviando = null;
    e.soltarReloj();
    e.soltarSonido?.();
    try { e.enc.close(); } catch { /* already closed */ }
    e.video.pause(); e.video.srcObject = null;
    if (avisar) {
      if (!e.id) cancelled.set(e.key, (cancelled.get(e.key) ?? 0) + 1);
      s.pantallaParar();
    }
  }

  s.onPantallaClave = (id) => { if (emi && (emi.id === 0 || emi.id === id)) emi.clavePedida = true; };

  // ---------- watching ----------
  const dibujadas = new WeakSet<Ver>();
  const declared = new WeakSet<Ver>();
  const viendo = new Map<number, Ver>(); // by share id
  function cerrarVer(id: number): void {
    const v = viendo.get(id); if (!v) return;
    viendo.delete(id); estado.viendo = viendo.size;
    o.view.pantallaEnVivo(v.key, null);
    try { v.decoder.close(); } catch { /* already closed */ }
    v.canvas.width = 0; // frees its buffer
    cerrarOido(v);
    for (const t of v.flujo.getTracks()) t.stop();
  }
  function cerrarOido(v: Ver): void {
    const o2 = v.sonido; if (!o2) return;
    v.sonido = null;
    try { o2.decoder.close(); } catch { /* already closed */ }
    o2.salida.disconnect();
  }
  /** The sound's output goes into the stream before the screen gets it, whether or not a packet ever arrives. */
  function abrirOido(v: Ver): Oido | null {
    if (!g.AudioDecoder || !g.EncodedAudioChunk) return null;
    const ac = audio().ctx();
    if (!ac?.createMediaStreamDestination) return null;
    const salida = ac.createMediaStreamDestination(), cola = new ColaSonido();
    for (const t of salida.stream.getAudioTracks()) v.flujo.addTrack(t);
    const decoder = new g.AudioDecoder({
      output: (d) => {
        if (v.sonido?.salida !== salida) { d.close(); return; }
        // a context still waiting for the first gesture does not advance its clock: nothing is queued on it
        const cuando = ac.state === "running" ? cola.poner(ac.currentTime, d.numberOfFrames / d.sampleRate) : null;
        if (cuando === null) { estado.sonidoSaltado++; d.close(); return; }
        const buf = ac.createBuffer(d.numberOfChannels, d.numberOfFrames, d.sampleRate);
        for (let c = 0; c < d.numberOfChannels; c++) d.copyTo(buf.getChannelData(c), { planeIndex: c, format: "f32-planar" });
        d.close();
        const fuente = ac.createBufferSource(); fuente.buffer = buf; fuente.connect(salida); fuente.onended = () => fuente.disconnect(); fuente.start(cuando);
        v.sonido.queued = true; estado.sonidoOido++;
      },
      error: (err) => { if (v.sonido?.salida === salida) estado.error = String(err?.message ?? err); },
    });
    return { canales: 0, decoder, salida, cola, queued: false };
  }
  /** Shares announced whose screen is not loaded here yet (the world is still arriving): tried again every second until it is or the share ends. */
  const pendientes = new Map<number, PantallaEstado>();
  let reintento: ReturnType<typeof setInterval> | null = null;
  function reintentar(): void {
    for (const e of [...pendientes.values()]) abrirVer(e);
    if (pendientes.size === 0 && reintento) { clearInterval(reintento); reintento = null; }
  }
  function abrirVer(e: PantallaEstado): void {
    if (!puedeRecibir() || viendo.has(e.id)) { pendientes.delete(e.id); return; }
    const cadena = CODEC_CADENA[e.codec]; if (!cadena) return;
    const canvas = document.createElement("canvas"); canvas.width = e.ancho; canvas.height = e.alto;
    const ctx = canvas.getContext("2d", { alpha: false });
    pendientes.delete(e.id);
    if (!ctx || !canvas.captureStream) return;
    const espera = new EsperaClave();
    let flujo: MediaStream;
    try { flujo = canvas.captureStream(PANTALLA_FPS); } catch { return; }
    const v: Ver = { key: e.key, canvas, flujo, sonido: null, montador: new Montador(), espera, codec: e.codec, nombre: o.nombreDe(e.key),
      share: { id: e.id, title: () => sharingTitle(o.senderName?.(e.emisor)),
        reception: () => viendo.get(e.id) === v ? {
          drawn: dibujadas.has(v), audioQueued: !!v.sonido?.queued, declarationSent: declared.has(v),
        } : null },
      decoder: new g.VideoDecoder!({
        output: (f) => {
          if (viendo.get(e.id) !== v) { f.close(); return; }
          if (canvas.width !== f.displayWidth || canvas.height !== f.displayHeight) { canvas.width = f.displayWidth; canvas.height = f.displayHeight; }
          ctx.drawImage(f, 0, 0); f.close(); estado.tramasVistas++;
          dibujadas.add(v);
        },
        error: () => {
          if (viendo.get(e.id) !== v) return;
          // A fatal WebCodecs error closes the decoder. Restore the screen instead of leaving a frozen stream.
          cerrarVer(e.id);
          o.decir(tx("Live video playback failed on this device.", "No se pudo reproducir el vídeo en directo en este dispositivo."));
        },
      }) };
    const config: VideoDecoderConfig = { codec: cadena, codedWidth: e.ancho, codedHeight: e.alto, optimizeForLatency: true } as VideoDecoderConfig;
    try { v.decoder.configure(config); } catch {
      try { v.decoder.close(); } catch { /* already closed */ }
      for (const track of flujo.getTracks()) track.stop();
      return;
    }
    viendo.set(e.id, v); estado.viendo = viendo.size;
    // the stream of the canvas goes where the file would play; if the screen is not loaded yet the state comes again (the server re-sends on entering reach)
    v.sonido = abrirOido(v);
    if (!o.view.pantallaEnVivo(e.key, flujo, true)) {
      cerrarVer(e.id);
      pendientes.set(e.id, e); reintento ??= setInterval(reintentar, 1000); // runs hidden: network and sound: an announced share still has to open
      return;
    }
    pendientes.delete(e.id);
    o.decir(`${v.nombre ? `«${v.nombre}»` : tx("A screen", "Una pantalla")}: ${v.share.title()}.`);
  }

  s.onPantallaEstado = (e) => {
    const propia = e.emisor === s.entity;
    if (propia && (e.vivo || !e.id)) {
      const stale = cancelled.get(e.key) ?? 0;
      if (stale) {
        if (stale === 1) cancelled.delete(e.key); else cancelled.set(e.key, stale - 1);
        return;
      }
    }
    if (e.vivo) {
      if (propia) { if (emi && emi.key === e.key) emi.id = e.id; return; } // the answer to my own request: remember its id
      abrirVer(e); return;
    }
    // ended or refused
    if (propia) {
      if (!emi || emi.key !== e.key || emi.id !== e.id) return;
      parar(false);
      o.alPararPropia?.(e.key, e.motivo === PANTALLA_MOTIVO.moderacion || e.motivo === PANTALLA_MOTIVO.noPermitido);
      // The local preview may have replaced the current occupant's picture while awaiting a reply.
      if (e.motivo === PANTALLA_MOTIVO.ocupada) {
        for (const v of viendo.values()) if (v.key === e.key) o.view.pantallaEnVivo(e.key, v.flujo, true);
      }
      const frase = fraseFin(e.motivo, o.nombreDe(e.key), true);
      if (frase) o.decir(frase);
      return;
    }
    pendientes.delete(e.id);
    const v = viendo.get(e.id);
    if (v) { cerrarVer(e.id); const frase = fraseFin(e.motivo, v.nombre, false); if (frase) o.decir(frase); }
  };
  s.onPantallaTrama = (t) => {
    const v = viendo.get(t.id); if (!v) return;
    const f = v.montador.poner(t); if (!f) return;
    if (!v.espera.admitir(f.clave)) return;
    if (v.decoder.state !== "configured") return;
    if (v.decoder.decodeQueueSize > 6 && !f.clave) { v.espera.fallo(); return; } // too far behind: drop until the next key frame
    try { v.decoder.decode(new g.EncodedVideoChunk!({ type: f.clave ? "key" : "delta", timestamp: f.ts * 1000, data: f.datos })); }
    catch { v.espera.fallo(); }
  };

  s.onPantallaSonido = (t) => {
    const o2 = viendo.get(t.id)?.sonido; if (!o2) return;
    try {
      if (o2.canales !== t.canales) { o2.decoder.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: t.canales }); o2.canales = t.canales; }
      if (o2.decoder.decodeQueueSize > 10) { estado.sonidoSaltado++; return; }
      o2.decoder.decode(new g.EncodedAudioChunk!({ type: "key", timestamp: t.ts * 1000, data: t.datos }));
    } catch { o2.canales = 0; }
  };

  function cerrarTodo(avisar = true): void {
    parar(avisar); pendientes.clear(); cancelled.clear();
    if (reintento) { clearInterval(reintento); reintento = null; }
    for (const id of [...viendo.keys()]) cerrarVer(id);
  }
  /** Somebody else's live share on `key`, if I am seeing it; `pararAjena` asks the server to end it (moderators). */
  function liveAt(key: string): LiveShare | null {
    for (const v of viendo.values()) if (v.key === key) return v.share;
    return null;
  }
  const ajenaEn = (key: string): boolean => !!liveAt(key);
  const pararAjena = (key: string): boolean => s.pantallaParar(key);
  const recibida = (key: string) => {
    for (const [id,v] of viendo) if (v.key === key && dibujadas.has(v) && !declared.has(v)) return id;
    return 0;
  };
  function confirmar(id: number, send: () => boolean): boolean {
    const v = viendo.get(id);
    if (!v || !dibujadas.has(v) || declared.has(v) || !send()) return false;
    declared.add(v); return true;
  }
  return { estado, empezar, parar, cerrarTodo, liveAt, ajenaEn, pararAjena, recibida, confirmar };
}
