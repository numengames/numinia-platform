// medios-fuente: what several video screens show when they are EXPLICITLY linked to one source: one <video> (one decoding), one
// texture, one audio node, and one element per live stream. Each screen (medios.ts) keeps its own mesh, surface and sound chain.
// Screens are linked only by the id their caller gives; a URL or a stream alone never links two of them. The registry is an object
// the caller owns (one per view of one world): there is no page-wide table, so nothing is shared across worlds or people.
import * as THREE from "three/webgpu";

/** One screen, as its source sees it. */
export type SalidaFuente = {
  /** Does this screen need the file decoded now? (not far, not covered, not paused) */
  quiere: boolean;
  /** Its volume when there is no audio graph, for the file and for the live stream. */
  volArchivo: number;
  volVivo: number;
  /** The live stream it shows; null = the file. */
  vivo: VivoFuente | null;
  /** The live texture changed: take the new one before the old one is disposed. */
  repintar(): void;
  /** Stop showing the live stream (the file comes back). */
  revocar(): void;
};

/** One live stream being decoded for one or more screens of the same source. */
export type VivoFuente = {
  v: HTMLVideoElement;
  tex: THREE.VideoTexture;
  flujo: MediaStream;
  ancho: number;
  alto: number;
  nodo: MediaStreamAudioSourceNode | null;
  salidas: Set<SalidaFuente>;
};

export type FuenteVideo = {
  v: HTMLVideoElement;
  tex: THREE.VideoTexture;
  /** Settles when the file's size and duration are known. */
  listo: Promise<void>;
  salidas: Set<SalidaFuente>;
  /** One playback clock and one page gesture; gain and mute belong to each output. */
  pausa: boolean;
  gesto: boolean;
  /** The file's node in the audio graph (a media element can be plugged only once); null until a screen plugs it. */
  nodo: MediaElementAudioSourceNode | null;
  sinGrafo: boolean;
  playbackBlocked: boolean;
  pauseFile(): void;
  reproducir(retry?: boolean): void;
  /** Stop decoding the file when no screen needs it. */
  pausarSiNadie(): void;
  /** Jump back onto the world's clock if it drifted; cheap to call from every screen every frame. */
  alReloj(): void;
  /** `salida` starts showing `flujo`; screens with the same stream object share its element. */
  entrar(flujo: MediaStream, salida: SalidaFuente): VivoFuente;
  /** `salida` stops showing its live stream; the last one out frees the element. Tracks are never stopped here. */
  salir(salida: SalidaFuente): void;
  /** Read the live picture's size; on a change every screen gets the new texture at once. */
  medir(l: VivoFuente): void;
  soltar(): void;
};

export type HechurasFuente = {
  puedeReproducir?(v: HTMLVideoElement): boolean;
  sincronizar(v: HTMLVideoElement): void;
  /** Changes when the world's clock changes origin: realign at once. */
  epoca(): number;
  cadaMs: number;
  trasGesto(fn: () => void): void;
};

const texturaDe = (v: HTMLVideoElement) => { const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; return t; };

export function crearFuenteVideo(url: string, h: HechurasFuente): FuenteVideo {
  const v = document.createElement("video");
  v.crossOrigin = "anonymous"; v.src = url; v.loop = true; v.muted = true; v.playsInline = true; v.preload = "auto";
  v.setAttribute("playsinline", "");
  const listo = new Promise<void>((ok, mal) => { v.addEventListener("loadedmetadata", () => ok(), { once: true }); v.addEventListener("error", () => mal(new Error(`no se pudo leer el vídeo (${v.error?.code ?? "?"})`)), { once: true }); });
  const vivos = new Map<MediaStream, VivoFuente>();
  let muerta = false, ultimaSincro = 0, miEpoca = h.epoca();
  let pending: Promise<void> | undefined, waitedForGesture = false;
  const f: FuenteVideo = {
    v, listo,
    tex: new THREE.VideoTexture(v),
    salidas: new Set(),
    pausa: false, gesto: false,
    nodo: null,
    sinGrafo: false,
    playbackBlocked: false,
    pauseFile() { pending = undefined; v.pause(); },
    reproducir(retry = false) {
      if (muerta || pending || f.pausa || (f.playbackBlocked && !retry) || h.puedeReproducir?.(v) === false || ![...f.salidas].some(s => !s.vivo)) return;
      h.sincronizar(v);
      const attempt = pending = v.play();
      void attempt.then(() => {
        if (pending !== attempt) return;
        pending = undefined; f.playbackBlocked = false;
      }, error => {
        if (pending !== attempt) return;
        pending = undefined;
        if (muerta || error?.name === "AbortError") return;
        f.playbackBlocked = true;
        // The first-gesture hook can run synchronously. Never recursively queue
        // a rejected play, or register one retry per mirror on every frame.
        if (waitedForGesture || error?.name !== "NotAllowedError") return;
        waitedForGesture = true;
        h.trasGesto(() => {
          if (f.playbackBlocked && [...f.salidas].some(s => s.quiere && !s.vivo)) f.reproducir(true);
        });
      });
    },
    pausarSiNadie() {
      if (![...f.salidas].some((s) => s.quiere && !s.vivo) && (pending || !v.paused)) f.pauseFile();
    },
    alReloj() {
      const ahora = performance.now(), epoca = h.epoca();
      if (miEpoca !== epoca) { miEpoca = epoca; ultimaSincro = -Infinity; }
      if (ahora - ultimaSincro > h.cadaMs) { ultimaSincro = ahora; h.sincronizar(v); }
    },
    entrar(flujo, salida) {
      let l = vivos.get(flujo);
      if (!l) {
        const lv = document.createElement("video");
        lv.muted = true; lv.playsInline = true; lv.autoplay = true; lv.setAttribute("playsinline", ""); lv.srcObject = flujo;
        void lv.play().catch(() => {});
        l = { v: lv, tex: texturaDe(lv), flujo, ancho: 0, alto: 0, nodo: null, salidas: new Set() };
        vivos.set(flujo, l);
      }
      l.salidas.add(salida);
      salida.vivo = l;
      f.pausarSiNadie();
      return l;
    },
    salir(salida) {
      const l = salida.vivo;
      if (!l) return;
      salida.vivo = null;
      l.salidas.delete(salida);
      if (l.salidas.size) return;
      vivos.delete(l.flujo);
      l.nodo?.disconnect(); l.nodo = null; l.v.pause(); l.v.srcObject = null; l.tex.dispose();
    },
    medir(l) {
      const ancho = l.v.videoWidth, alto = l.v.videoHeight;
      if (!ancho || !alto || (ancho === l.ancho && alto === l.alto)) return;
      const vieja = l.ancho ? l.tex : null;
      if (vieja) l.tex = texturaDe(l.v);
      l.ancho = ancho; l.alto = alto;
      for (const s of l.salidas) s.repintar();
      vieja?.dispose();
    },
    soltar() {
      if (muerta) return;
      muerta = true;
      f.nodo?.disconnect(); f.nodo = null;
      v.pause(); v.removeAttribute("src"); v.load(); f.tex.dispose();
    },
  };
  return f;
}

/** A hold on a source: give it back exactly once per screen (more calls do nothing). */
export type Toma = { fuente: FuenteVideo; devolver(): void };

export type FuentesVideo = {
  /** `url` is part of the key only so that screens never show different files under one id while a change reaches them. */
  tomar(id: string, url: string, crear: () => FuenteVideo): Toma;
  /** Every screen of `id` stops showing its live stream now. The caller stops the tracks. */
  revocar(id: string): void;
  /** How many sources are decoding (for tests and measurements). */
  cuantas(): number;
};

export function crearFuentesVideo(): FuentesVideo {
  const hay = new Map<string, { id: string; fuente: FuenteVideo; usos: number }>();
  return {
    tomar(id, url, crear) {
      const clave = JSON.stringify([id, url]);
      let e = hay.get(clave);
      if (!e) hay.set(clave, (e = { id, fuente: crear(), usos: 0 }));
      const mia = e;
      mia.usos++;
      let devuelta = false;
      return {
        fuente: mia.fuente,
        devolver() {
          if (devuelta) return;
          devuelta = true;
          if (--mia.usos) return;
          if (hay.get(clave) === mia) hay.delete(clave);
          mia.fuente.soltar();
        },
      };
    },
    revocar(id) {
      for (const e of hay.values()) if (e.id === id) for (const s of [...e.fuente.salidas]) s.revocar();
    },
    cuantas: () => hay.size,
  };
}