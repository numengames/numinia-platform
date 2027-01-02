// medios (U10, U11): things in the world that are not .glb models. An image (png, jpg, webp) on a plane one metre high;
// a video (mp4, webm) on a plane that plays in a loop; a sphere of sound (mp3, ogg) of radius 1 (the thing's scale
// makes it bigger). Videos and sounds run on the wall clock, so everyone hears and sees the same moment. Who hears
// them (U11, `reach`): «burbuja» = only inside the bubble (a sound's sphere, or a video's own bubble of `radius`
// metres); «zona» and «todos» = everyone, at the same volume, wherever they stand (today a world is one zone, so both
// reach the same people). Browsers start sound only after a click or a key: until then it waits. A hidden sphere, and
// a video's bubble, show only while building (verOcultos). Phones stay cool: a far video with bubble sound pauses, a
// sound nobody may hear stops.
//
// S4 · LOS MEDIOS DEL MUNDO PASAN AL GRAFO. Hasta hoy un sonido del mundo era `new Audio()` con `a.volume` bajado por
// distancia, y el oyente era la posición DE RED del jugador +1,5 m SIN orientación: un sonido a tu izquierda sonaba
// exactamente igual que uno a tu derecha. Desde aquí:
//  - un sonido del mundo es una voz del pool (`audio/voces.ts`) sobre el único `AudioContext` del motor
//    (`audio/nucleo.ts`): `PannerNode` de verdad (`inverse`, `refDistance 1`, `maxDistance` = el radio de la cosa,
//    `rolloffFactor 3`), en su bus (`ambiente` las camas, `efectos` lo puntual), con ducking y deslizadores gratis;
//  - el audio del `<video>` entra por `MediaElementAudioSourceNode` al bus `musica`, así que se duckea cuando alguien
//    habla y responde a los deslizadores de «Sonido» (antes era un `v.volume` suelto, fuera del mezclador);
//  - el oyente NO se calcula aquí: llega ya hecho desde `audio/oyente.ts` (la cámara fuera de XR, la pose real del
//    visor dentro). Este fichero solo pone la fuente donde está la cosa.
// Lo que NO cambia, porque es lo que ya funciona y tiene pruebas: el reloj de pared (umbral 0,6 s, resincronía cada
// 10 s), la pausa por distancia, `reach` burbuja|zona|todos, el radio del sonido desde la escala con tope de 50 m, y
// la espera al primer gesto del navegador. `volume` sigue leyéndose igual (y es el `gain` del emisor, como en
// `KHR_audio_emitter`). Sin Web Audio se usa el camino viejo con `HTMLAudioElement`: el mundo no se rompe, suena plano.
import * as THREE from "three/webgpu";
import { conDorso } from "./dorso.ts";
import { VERDEMAR } from "./paleta.ts";
import { trasGesto } from "./gesto.ts"; // the person's first gesture: shared with the audio core (audio/nucleo.ts)
import { dibujoDeArea, nivelEnArea, radioDeSonido, type AreaSonora } from "./area-sonora.ts";
export { radioDeSonido, RADIO_SONIDO_MAX } from "./area-sonora.ts";
import { soundGuide } from "./area-sonora-guia.ts";
import type { Bus, Nucleo } from "./audio/nucleo.ts";
import type { Voces, Voz } from "./audio/voces.ts";
import { crearSuperficie, encajeEnPantalla, type FuenteSuperficie, type ResultadoSuperficie, type Superficie } from "./medios-superficie.ts";
import { createPanorama, type Panorama } from "./medios-panorama.ts";
import { crearFuenteVideo, crearFuentesVideo, type FuentesVideo, type SalidaFuente } from "./medios-fuente.ts";
export { crearFuentesVideo } from "./medios-fuente.ts";
export type { FuentesVideo } from "./medios-fuente.ts";
export { encajeEnPantalla, mallasConUV } from "./medios-superficie.ts";
export type { ResultadoSuperficie, Superficie } from "./medios-superficie.ts";

export type Tipo = "modelo" | "imagen" | "video" | "sonido" | "trazo";
export type Alcance = "burbuja" | "zona" | "todos";
type Punto = { x: number; y: number; z: number };
/** Lo que el render sabe de una cosa que suena o se ve. `bus` y `refDistance` todavía no vienen del mundo (los trae
 *  el emisor de `KHR_audio_emitter`, historia S9): están aquí para que entren sin tocar este fichero otra vez. */
export type Opciones = { hidden: boolean; volume: number; reach: Alcance; radius: number; bus?: Bus; refDistance?: number };
/** U-mandos: a video's own, per-person controls — never synced, never sent to the server (ADR candidate, not
 * decided: see docs/BACKLOG.md U14 «¿el mando es mío o del mundo?»). Pausing here freezes the picture for ME ONLY;
 * everyone else keeps watching on the shared clock. `volumen` is a 0–1 multiplier over the bubble's own volume.
 * S4: `volumen` y `silenciado` actúan ya sobre la ganancia del GRAFO, no sobre `v.volume`. */
export type ControlVideo = {
  pausado(): boolean; alternarPausa(retryOnly?: boolean): void; parar(): void;
  volumen(): number; fijarVolumen(v: number): void; silenciado(): boolean; alternarSilencio(): void;
  audioAvailable?(): boolean;
  playbackBlocked?(): boolean;
  panorama?(): Panorama | null;
  setPanorama?(degrees: Panorama): void;
};
/** One drawn medium: what to add to the thing's group, what to call every frame, and how to let go of it.
 * `oyente` = de dónde oyes, ya resuelto por `audio/oyente.ts` (NUNCA la posición de red: eso era el fallo que S4 quita).
 * `enVivo` (M18, video only): show a live MediaStream on the screen instead of the file (this page only; nothing is sent),
 * whole, with black bars where its shape differs; the file falls silent, and with `oir` the stream's sound plays from the
 * screen under the same bubble and personal controls. `null` puts the file back. */
export type Medio = { obj: THREE.Object3D; actualizar(grupo: THREE.Object3D, oyente: Punto | null, o: Opciones): void; soltar(): void; sonando(): boolean; relojVideo?(r?: RelojVideo): void; controlVideo?: ControlVideo; enVivo?(stream: MediaStream | null, oir?: boolean): void; fuente?(): { video: HTMLVideoElement; enVivo: boolean } | null; monitor?: Monitor; superficie?(s: Superficie): ResultadoSuperficie;
  /** Reserve a standalone screen now; start its download only when the queue allows it. */
  prepareFile?(widthFactor: number): ((url: string) => Promise<boolean>) | null;
};
/** A video screen as a place for a web content (web.ts): its width for a height of 1, whether a live share is on it, and `tapar`
 * = hide the file's picture and stop it while something is drawn over the screen. */
export type Monitor = { aspecto(): number; enVivo(): boolean; tapar(si: boolean): void };

const VIDEO_PAUSA_M = 40;      // farther than this (plus its bubble) a bubble video stands still: no decoding
const BORDE = 0.8;             // full volume up to 80 % of the radius, then fades to the edge (camino viejo)
const SINCRO_S = 0.6;          // a video or sound more than this off the shared clock jumps back onto it
const SINCRO_CADA_MS = 10_000; // y se vuelve a mirar cada diez segundos
const COLOR_ESFERA = VERDEMAR; // Verdemar (STD-023)
/** De aquí en adelante un bucle es una CAMA: va por `MediaElementAudioSourceNode` (streaming) y no se descodifica.
 *  Un minuto mono a 44,1 kHz son ~5,3 MB de PCM: una cama de ambiente de 12 min serían 39 MB en memoria. */
export const CAMA_S = 20;
/** Defectos del emisor del diseño (§3), a escala de mundo; `maxDistance` lo pone el radio. */
export const EMISOR = { distanceModel: "inverse" as DistanceModelType, refDistance: 1, rolloffFactor: 3 } as const;

export { sePuedeReproducir } from "./medios-reproducir.ts"; // its own file: the page asks it before any media code is fetched

const distancia = (g: THREE.Object3D, p: Punto) => Math.hypot(g.position.x - p.x, g.position.y - p.y, g.position.z - p.z);
/** 0–1; NaN/Infinity (un dato roto) = 0, porque `volume` y `gain.value` no admiten valores no finitos. */
const acotarVolumen = (x: number): number => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
/** Volume for someone `d` metres from the centre of a bubble of radius `r`, or everyone's when the reach is wider.
 *  Solo se usa en el camino viejo (sin Web Audio) y para el respaldo del vídeo: con grafo, la distancia la hace el
 *  `PannerNode` (`distanciaDeSonido`). */
export function volumenEn(d: number, r: number, o: { volume: number; reach: Alcance }): number {
  // `HTMLMediaElement.volume` lanza un TypeError con NaN/Infinity: aquí nunca sale un valor no finito. Sin saber dónde
  // estás (oyente sin posición al salir de VR) dentro de una burbuja no suena; un volumen roto del mundo es silencio.
  const v = acotarVolumen(o.volume);
  if (o.reach !== "burbuja") return v;
  const x = v * (d <= r * BORDE ? 1 : d >= r ? 0 : (r - d) / (r * (1 - BORDE)));
  return Number.isFinite(x) ? x : 0; // d, r o v rotos (NaN): silencio, nunca un valor que el navegador rechace
}
// ——— M18: el reloj del mundo ———
// Hasta ahora «el reloj de pared» era `Date.now()` de CADA ordenador: dos pestañas de máquinas con la hora distinta veían
// segundos distintos. Ahora la página puede darle a los medios el reloj del SERVIDOR (`fijarRelojMundo`, ms): los ticks
// del servidor no dependen de la hora de nadie. Mientras no haya reloj (antes del primer snapshot, o en una prueba) se usa
// `Date.now()` como siempre, y si la fuente devuelve `null` también.
let relojMundo: (() => number | null) | null = null;
export function fijarRelojMundo(f: (() => number | null) | null): void { relojMundo = f; }
/** La hora del mundo en ms: la del servidor si la hay, si no la del ordenador. */
let usaServidor = false, epocaReloj = 0;
export const ahoraMundo = (): number => {
  const t = relojMundo?.();
  const ok = typeof t === "number" && Number.isFinite(t);
  if (ok !== usaServidor) { usaServidor = ok; epocaReloj++; }   // el reloj cambió de fuente: cada vídeo se realinea en el acto
  return ok ? (t as number) : Date.now();
};
/** Cambia cuando el reloj del mundo cambia de fuente (llegó el del servidor): el vídeo la mira para no esperar 5 s. */
export const epocaDelReloj = (): number => epocaReloj;
/** M18 (para medir): cuánto se desvía (s) del reloj del mundo cada vídeo que suena ahora mismo. */
const videosVivos = new Set<HTMLVideoElement>();
export type RelojVideo = { sonando: boolean; desdeMs: number; ms: number };
// Key by the shared decoder, never by URL. Personal pause remains independent.
const relojes = new WeakMap<HTMLVideoElement, RelojVideo>();
function posicionVideo(v: HTMLVideoElement, ahora: number) {
  const r = relojes.get(v);
  return r ? r.ms + (r.sonando ? Math.max(0, ahora - r.desdeMs) : 0) : ahora;
}
function alinearVideo(v: HTMLVideoElement, exacto = false) {
  if (!relojes.has(v)) return sincronizar(v, VIDEO_SINCRO_S);
  const ahora = ahoraMundo();
  if (!Number.isFinite(v.duration) || v.duration <= 0) return;
  const ms = posicionVideo(v, usaServidor ? ahora : 0);
  if (exacto || desfase(v.currentTime, v.duration, ms) > VIDEO_SINCRO_S) v.currentTime = instanteDePared(v.duration, ms);
}
/** M18: un vídeo se desvía a lo sumo esto (s) del reloj del mundo antes de saltar; con 0,5 s de margen entre DOS pestañas
 *  (la tarjeta pide < 0,5 s) cada una tiene que ir dentro de 0,25 s: el sonido corto sigue en 0,6 s. */
export const VIDEO_SINCRO_S = 0.25;
/** M18: cada cuánto (ms) un vídeo mira si se ha desviado. */
export const VIDEO_SINCRO_CADA_MS = 5_000;
export function desfasesDeVideos(ahoraMs: number = ahoraMundo()): number[] {
  const out: number[] = [];
  for (const v of videosVivos) if (!v.paused && Number.isFinite(v.duration) && v.duration > 0) out.push(desfase(v.currentTime, v.duration, posicionVideo(v, ahoraMs)));
  return out;
}

/** Keep a looping media element on the world's clock (the server's when we have it): everyone at the same moment. */
function sincronizar(m: HTMLMediaElement, umbral: number = SINCRO_S): void {
  if (!Number.isFinite(m.duration) || m.duration <= 0) return;
  const debe = (ahoraMundo() / 1000) % m.duration, dif = Math.abs(m.currentTime - debe);
  if (dif > umbral && dif < m.duration - umbral) m.currentTime = debe;
}

// ——— S4: el reloj de pared, en funciones puras (dos clientes con el mismo reloj caen en el mismo instante) ———

/** En qué segundo del bucle va el mundo ahora mismo. Es LA regla de la sincronía: no depende de cuándo entraste. */
export const instanteDePared = (dur: number, ahoraMs: number = ahoraMundo()): number =>
  (!Number.isFinite(dur) || dur <= 0 ? 0 : ((ahoraMs / 1000) % dur + dur) % dur);

/** Cuánto se ha desviado del reloj compartido una voz que va por `posicion` (segundos, ya con la vuelta del bucle). */
export function desfase(posicion: number, dur: number, ahoraMs: number = ahoraMundo()): number {
  if (!Number.isFinite(dur) || dur <= 0) return 0;
  const d = Math.abs((((posicion - instanteDePared(dur, ahoraMs)) % dur) + dur) % dur);
  return Math.min(d, dur - d);                 // el final del bucle está pegado al principio
}
/** ¿Hay que saltar? El mismo umbral de siempre (0,6 s), y nunca a menos de 0,6 s del final. */
export const necesitaSincro = (posicion: number, dur: number, ahoraMs: number = ahoraMundo()): boolean =>
  Number.isFinite(dur) && dur > 2 * SINCRO_S && desfase(posicion, dur, ahoraMs) > SINCRO_S;

/** Las distancias del panner de una cosa que suena: `maxDistance` es su radio, y con `reach` más ancho que la
 *  burbuja la distancia NO atenúa (en `inverse`, `rolloffFactor 0` da ganancia 1 a cualquier distancia). */
export function distanciaDeSonido(r: number, o: Pick<Opciones, "reach" | "refDistance">, avisar?: (m: string) => void): { distanceModel: DistanceModelType; refDistance: number; maxDistance: number; rolloffFactor: number } {
  let ref = Number.isFinite(o.refDistance as number) ? (o.refDistance as number) : EMISOR.refDistance;
  if (!(ref > 0)) {
    // trampa real de la especificación: con `refDistance = 0` el modelo `inverse` deja la fuente MUDA para siempre
    avisar?.(`refDistance ${o.refDistance} no vale: con 0 el modelo inverse deja la fuente muda. Lo pongo en ${EMISOR.refDistance}`);
    ref = EMISOR.refDistance;
  }
  return {
    distanceModel: EMISOR.distanceModel,
    refDistance: ref,
    maxDistance: Math.max(ref, r),
    rolloffFactor: o.reach === "burbuja" ? EMISOR.rolloffFactor : 0,
  };
}
/** El bus de una cosa que suena: lo que diga la cosa; si no dice nada, `ambiente` para una cama y `efectos` para lo
 *  puntual (un sonido corto es un efecto; una cama es el ambiente del sitio). */
export const busDeSonido = (o: Opciones, cama: boolean): Bus => o.bus ?? (cama ? "ambiente" : "efectos");


/** A plane one metre high, as wide as the picture's proportion, readable from both sides (the back is a second face, not the
 * same one mirrored: dorso.ts), unlit (pictures keep their colours). */
export function plano(tex: THREE.Texture, aspecto: number): THREE.Mesh {
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.scale.set(aspecto, 1, 1);
  return conDorso(m);
}
const esferaGeo = new THREE.SphereGeometry(1, 32, 16);
/** The live picture's plane over a screen made by `plano`: the same geometry, pulled a hair towards the eye by the depth test.
 * FrontSide: that geometry already holds a face for each side (dorso.ts); DoubleSide would draw the far one mirrored on top. */
export const hojaViva = (geometria: THREE.BufferGeometry, tex: THREE.Texture): THREE.Mesh =>
  new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

/** A translucent sphere of radius 1. FrontSide outer skin (from inside, a click passes through to what is in the zone);
 * a BackSide inner skin only for the eye. `pickable` = a click on the outer skin selects the thing. */
function esfera(pickable: boolean): THREE.Group {
  const fuera = new THREE.Mesh(esferaGeo, new THREE.MeshBasicMaterial({ color: COLOR_ESFERA, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.FrontSide }));
  const dentro = new THREE.Mesh(esferaGeo, new THREE.MeshBasicMaterial({ color: COLOR_ESFERA, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.BackSide }));
  dentro.raycast = () => {};
  if (!pickable) fuera.raycast = () => {};
  const g = new THREE.Group(); g.add(fuera, dentro); g.userData.esfera = true;
  return g;
}
const cupulaGeo = new THREE.SphereGeometry(1, 32, 8, 0, 2 * Math.PI, 0, Math.PI / 2), cilindroGeo = new THREE.CylinderGeometry(1, 1, 1, 32);
const CERO = new THREE.Vector3(), RECTO = new THREE.Quaternion();
/** Give the translucent skin of a sound the shape that is heard. The area is upright and round whatever the turn and scale of the thing
 * it hangs from (`g`), so its matrix undoes both. Legacy spheres also respect the audio radius cap. */
function formarArea(piel: THREE.Group, g: THREE.Object3D, area: AreaSonora | undefined, r: number): void {
  const geo = area?.forma === "cupula" ? cupulaGeo : area?.forma === "cilindro" ? cilindroGeo : esferaGeo;
  for (const m of piel.children) if (m instanceof THREE.Mesh) m.geometry = geo;
  piel.matrixAutoUpdate = false;
  const c = area ? dibujoDeArea(area, r) : { dy: 0, sx: r, sy: r, sz: r };
  const propia = new THREE.Matrix4().compose(new THREE.Vector3(0, c.dy, 0), RECTO, new THREE.Vector3(c.sx, c.sy, c.sz));
  piel.matrix.compose(CERO, g.quaternion ?? RECTO, new THREE.Vector3(g.scale.x, g.scale.y, g.scale.z)).invert().multiply(propia);
  piel.matrixWorldNeedsUpdate = true;
}
const soltarEsfera = (g: THREE.Group) => { for (const m of g.children as THREE.Mesh[]) (m.material as THREE.Material).dispose(); };

/** El grafo de audio, traído tarde: `audio/nucleo.ts` + `audio/voces.ts` NO entran en el paquete de arranque (son
 *  ~6 kB gz que solo hacen falta si el mundo tiene algo que suene). Se pide una vez por página. */
export type Grafo = { nucleo: Nucleo; voces: Voces; conectar: (nucleo: Nucleo, fuente: AudioNode, bus: Bus, panner?: PannerNode | null) => AudioNode | null };
let grafoProm: Promise<Grafo | null> | null = null;
export function pedirGrafo(): Promise<Grafo | null> {
  return (grafoProm ??= Promise.all([import("./audio/nucleo.ts"), import("./audio/voces.ts"), import("./audio/oyente.ts")])
    .then(([n, v, o]) => ({ nucleo: n.audio(), voces: v.voces(), conectar: o.conectar }))
    .catch(() => null));
}
/** Solo para las pruebas: pone (o quita) el grafo sin tocar el navegador. */
export function ponerGrafo(g: Grafo | null): void { grafoProm = Promise.resolve(g); }

/** Size a picture is redrawn at so its longest side is at most `max` px (same proportion, never enlarged); null = it fits as it is. */
export function ladoReducido(w: number, h: number, max: number): { w: number; h: number } | null {
  const lado = Math.max(w, h);
  if (!(w > 0 && h > 0) || !(max >= 1) || lado <= max) return null;
  const k = max / lado;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** A picture on a plane. `maxPx` (calidad.ts IMAGEN_PX of the device tier) caps its longest side: a bigger picture is redrawn once at
 * that size and ONLY that copy becomes the texture (and goes to the video memory); the full decode is let go. The plane keeps the
 * original proportion. The file on the server is untouched (content-addressed, cached a year by the browser). */
export async function cargarImagen(url: string, maxPx = Infinity): Promise<Medio> {
  let tex: THREE.Texture = await new THREE.TextureLoader().loadAsync(url);
  const img = tex.image as { width?: number; height?: number };
  const ancho = img?.width ?? 0, alto = img?.height ?? 0;
  let lienzo: HTMLCanvasElement | null = null;
  const r = ladoReducido(ancho, alto, maxPx);
  if (r && typeof document !== "undefined") {
    try {
      const c = document.createElement("canvas");
      c.width = r.w; c.height = r.h;
      const g = c.getContext("2d");
      if (g) {
        g.imageSmoothingQuality = "high";
        g.drawImage(tex.image as CanvasImageSource, 0, 0, r.w, r.h);
        tex.dispose();
        tex = new THREE.CanvasTexture(c);
        lienzo = c;
      }
    } catch { /* the page cannot redraw it: the whole picture, as before */ }
  }
  const m = plano(tex, ancho && alto ? ancho / alto : 1);
  return { obj: m, actualizar() {}, sonando: () => false, soltar() { tex.dispose(); (m.material as THREE.Material).dispose(); m.geometry.dispose(); if (lienzo) { lienzo.width = 1; lienzo.height = 1; } } };
}

/** `fuente` links this screen to every other one loaded with the same id in the same registry (medios-fuente.ts): one decoding and
 * one texture. The caller identifies mirrors, never inferred from load order. Explicit audio overrides either default. */
export type HechurasVideo = {
  trasGesto?: (fn: () => void) => void;
  fuente?: { id: string; fuentes: FuentesVideo; espejo?: boolean; audio?: boolean; soloAudio?: boolean };
  /** The ears of the PERSON, as in `HechurasSonido`: who is inside the bubble. Without it, the listener (the camera; in XR, the head). */
  persona?: () => Punto | null;
};
export async function cargarVideo(url: string, verOcultos: () => boolean = () => false, h: HechurasVideo = {}): Promise<Medio> {
  const esperarGesto = h.trasGesto ?? trasGesto;
  let replacing = false, cancelLoad: (() => void) | undefined;
  const crear = () => {
    const nueva = crearFuenteVideo(url, { sincronizar: alinearVideo, puedeReproducir: v => !replacing && relojes.get(v)?.sonando !== false, epoca: () => { ahoraMundo(); return epocaDelReloj(); }, cadaMs: VIDEO_SINCRO_CADA_MS, trasGesto: esperarGesto });
    videosVivos.add(nueva.v);
    const soltar = nueva.soltar;
    nueva.soltar = () => { videosVivos.delete(nueva.v); soltar(); };
    return nueva;
  };
  const toma = (h.fuente?.id ? h.fuente.fuentes : crearFuentesVideo()).tomar(h.fuente?.id ?? "", url, crear);
  const f = toma.fuente, v = f.v, tex = f.tex;
  try { await f.listo; } catch (e) { toma.devolver(); throw e; }
  const pantalla = plano(tex, v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9);
  const burbuja = esfera(false); // U11: the video's bubble of sound, seen only while building
  burbuja.userData.sinCaja = true; // not part of the screen's box (selection outline, «sólido»)
  const obj = new THREE.Group(); obj.add(pantalla, burbuja);
  let suelto = false;
  const audible = h.fuente?.audio ?? !h.fuente?.espejo;
  const mio = { volumen: 1, silencio: false };
  const salida: SalidaFuente = { quiere: false, volArchivo: 0, volVivo: 0, vivo: null, repintar: () => encajarVivo(), revocar: () => { quitarVivo(); pintarTapa(); } };
  f.salidas.add(salida);

  // ——— S4: el audio del vídeo entra en el mezclador ———
  // Un `MediaElementAudioSourceNode` se enchufa UNA vez por elemento (el spec no deja deshacerlo): desde ese momento
  // el sonido del vídeo sale por el grafo y `v.volume` deja de ser el mando — manda el `GainNode`.
  type Cadena = { g: GainNode; archivo: GainNode; panner: PannerNode; nucleo: Nucleo };
  let cadena: Cadena | null = null, pidiendo = false, falloSalida = false;
  const dicho = new Set<string>();
  const avisar = (m: string) => { if (!dicho.has(m)) { dicho.add(m); try { console.warn(`[medios] vídeo: ${m}`); } catch { /* sin consola */ } } };
  function enchufar(o: Opciones, r: number): void {
    if (cadena || f.sinGrafo || pidiendo || falloSalida) return;
    pidiendo = true;
    void pedirGrafo().then((gr) => {
      pidiendo = false;
      if (suelto) return;
      const ctx = gr?.nucleo.ctx();
      if (!gr || !ctx) { f.sinGrafo = true; volumenesSinGrafo(); return; }
      try {
        const g = ctx.createGain(); g.gain.value = 0;
        const panner = ctx.createPanner();
        const d = distanciaDeSonido(r, o, avisar);
        panner.panningModel = "equalpower";
        panner.distanceModel = d.distanceModel; panner.refDistance = d.refDistance;
        panner.maxDistance = d.maxDistance; panner.rolloffFactor = d.rolloffFactor;
        const src = (f.nodo ??= ctx.createMediaElementSource(v)), archivo = ctx.createGain(); // the file's own gain: silent while a share is live
        archivo.gain.value = salida.vivo ? 0 : 1;
        archivo.connect(g);
        // `conectar` es la única puerta a un bus (audio/oyente.ts): respeta qué buses suenan EN LA CABEZA
        if (!gr.conectar(gr.nucleo, g, busDeVideo(o), panner)) { archivo.disconnect(); falloSalida = true; return; }
        src.connect(archivo);
        cadena = { g, archivo, panner, nucleo: gr.nucleo };
        // un `<video>` con sonido NO arranca solo antes del primer gesto: hasta entonces sigue mudo (y el contexto
        // está suspendido, así que no se pierde nada). Después manda el grafo y `v.volume` deja de pintar.
        v.volume = 1;
        v.muted = !f.gesto;
        sonarVivo();
      } catch { falloSalida = true; if (!f.nodo) f.sinGrafo = true; avisar("este navegador no deja enchufar el vídeo al grafo"); }
    });
  }
  const busDeVideo = (o: Opciones): Bus => o.bus ?? "musica";  // el vídeo es música/espectáculo; la cosa puede decir otro
  let ultRadio = -1, ultAlcance: Alcance | null = null;
  function colocarVideo(g: THREE.Object3D, o: Opciones, r: number): void {
    const c = cadena;
    if (!c) return;
    if (r !== ultRadio || o.reach !== ultAlcance) {
      ultRadio = r; ultAlcance = o.reach;
      const d = distanciaDeSonido(r, o, avisar);
      try { c.panner.refDistance = d.refDistance; c.panner.maxDistance = d.maxDistance; c.panner.rolloffFactor = d.rolloffFactor; } catch { /* un panner terco sigue sonando */ }
    }
    const pan = c.panner as PannerNode & { positionX?: AudioParam; setPosition?: (x: number, y: number, z: number) => void };
    try {
      if (pan.positionX) { pan.positionX.value = g.position.x; (pan as unknown as { positionY: AudioParam }).positionY.value = g.position.y; (pan as unknown as { positionZ: AudioParam }).positionZ.value = g.position.z; }
      else pan.setPosition?.(g.position.x, g.position.y, g.position.z);
    } catch { /* igual: suena en el centro */ }
  }

  let panorama: ReturnType<typeof createPanorama> | null = null;
  const soloAudio = h.fuente?.soloAudio === true;
  const canProject = () => !suelto && !soloAudio && (!tapado || !!salida.vivo) && superficie.pedida().forma !== "malla";
  const controlVideo: ControlVideo = {
    audioAvailable: () => !suelto && audible && (!vivo ? !tapado : vivo.oir && !!salida.vivo?.flujo.getAudioTracks().length),
    panorama: () => canProject() ? panorama?.degrees ?? 0 : null,
    setPanorama(degrees) {
      if (suelto || degrees === (panorama?.degrees ?? 0)) return;
      if (degrees !== 0 && (!(degrees === 180 || degrees === 360) || !canProject())) return;
      panorama?.dispose();
      panorama = degrees ? createPanorama(obj, degrees, enPantalla().tex) : null;
      pintarTapa();
    },
    playbackBlocked: () => !suelto && !vivo && !tapado && !f.pausa && f.playbackBlocked && relojes.get(v)?.sonando !== false,
    pausado: () => f.pausa,
    alternarPausa(retryOnly) {
      if (controlVideo.playbackBlocked?.()) { f.reproducir(true); return; }
      // The first pointerdown may have unlocked playback before the button click.
      if (retryOnly || suelto) return;
      f.pausa = !f.pausa;
      if (f.pausa) f.pauseFile();
      else if (relojes.get(v)?.sonando === false) alinearVideo(v, true);
      else f.reproducir(true);
    },
    parar() { f.pausa = true; f.pauseFile(); v.currentTime = 0; },
    volumen: () => mio.volumen,
    fijarVolumen(x) { mio.volumen = acotarVolumen(x); if (mio.volumen > 0) mio.silencio = false; },
    silenciado: () => !audible || mio.silencio,
    alternarSilencio() { mio.silencio = !mio.silencio; },
  };
  // M18: a live stream (a shared screen) on the screen instead of the file, only on this page. The screen keeps the file's
  // proportion (the thing's box does not change): it turns black and the picture is fitted inside it on a second plane. The
  // file sleeps if no output needs it and rejoins the world clock on return. Sound uses the same gain → panner → bus.
  const material = pantalla.material as THREE.MeshBasicMaterial, planaGeo = pantalla.geometry;
  if (soloAudio) material.visible = false;
  // this screen's side of `salida.vivo` (the element and texture, which the source shares)
  type Vivo = { hoja: THREE.Mesh; oir: boolean; enchufado: boolean; razon: number; ancho: number; alto: number };
  let vivo: Vivo | null = null;
  /** The picture's size is known late and may change mid-share: fit it again, with the source's texture of the new size. */
  function encajarVivo(): void {
    const l = vivo, s = salida.vivo; if (!l || !s) return;
    const { ancho, alto, tex: lt } = s;
    const razon = superficie.razon();
    const m = l.hoja.material as THREE.MeshBasicMaterial;
    if (!ancho || !alto || (ancho === l.ancho && alto === l.alto && razon === l.razon && m.map === lt)) return;
    if (m.map !== lt) { m.map = lt; m.needsUpdate = true; }
    l.ancho = ancho; l.alto = alto; l.razon = razon;
    const k = encajeEnPantalla(ancho / alto, (pantalla.scale.x / pantalla.scale.y) * razon);
    l.hoja.scale.set(k.x, k.y, 1);
    pintarTapa(); // the other surfaces take the new texture before the old one goes
  }
  function sonarVivo(): void {
    const l = vivo, s = salida.vivo, c = cadena;
    if (!c) return;
    try { c.archivo.gain.value = l ? 0 : 1; } catch { /* a stubborn parameter */ }
    if (!l || !s) return;
    // Unlike the file, the stream bypasses the muted video element.
    if (!f.gesto) c.g.gain.value = 0;
    if (!l.oir && l.enchufado) {
      s.nodo?.disconnect(c.g);
      l.enchufado = false;
    }
    if (!l.oir || l.enchufado || !s.flujo.getAudioTracks().length) return;
    const ctx = c.nucleo.ctx();
    try { s.nodo ??= ctx?.createMediaStreamSource(s.flujo) ?? null; if (s.nodo) { s.nodo.connect(c.g); l.enchufado = true; } } catch { avisar("no se pudo enchufar el sonido compartido"); }
  }
  /** This screen leaves the live stream; the others linked to the source keep it. */
  const quitarVivo = () => {
    const l = vivo, s = salida.vivo;
    if (!l || !s) return;
    salida.volVivo = 0;
    volumenesSinGrafo();
    vivo = null;
    if (l.enchufado && cadena) { try { s.nodo?.disconnect(cadena.g); } catch { /* already gone */ } }
    pantalla.remove(l.hoja); (l.hoja.material as THREE.Material).dispose();
    material.color.set(0xffffff);
    salida.vivo = null; pintarTapa(); salida.vivo = s; // surfaces take the file's texture before the live one may go
    f.salir(salida);
    sonarVivo();
  };
  // A web content drawn over this screen (web.ts): the file's picture is not drawn, not heard and not decoded meanwhile;
  // a live share still wins. The material is hidden, not the mesh, so the screen can still be picked.
  let tapado = false;
  // Where the picture goes (medios-superficie.ts). Curved and mesh surfaces draw the live share with their own material,
  // so the second plane is only for the flat one; a web content is flat, so it sends the screen back to flat meanwhile.
  const superficie = crearSuperficie(pantalla);
  const enPantalla = (): FuenteSuperficie => (salida.vivo
    ? { tex: salida.vivo.tex, imagen: salida.vivo.ancho && salida.vivo.alto ? salida.vivo.ancho / salida.vivo.alto : 0 }
    : { tex: f.tex, imagen: replacing ? 0 : pantalla.scale.x });
  const pintarTapa = () => {
    // Builders may preview the file to position a speaker, never a live capture.
    const ocultarArchivo = (tapado && !salida.vivo) || (soloAudio && (!!salida.vivo || !verOcultos()));
    const picture = enPantalla();
    if (panorama && !canProject()) { panorama.dispose(); panorama = null; }
    superficie.pintar(picture, ocultarArchivo, !!salida.vivo);
    // Keep the original geometry for picking, editing and restoring the world's surface.
    (pantalla.material as THREE.Material).visible = !panorama && !ocultarArchivo && !superficie.enMalla();
    if (vivo) vivo.hoja.visible = !panorama && !ocultarArchivo && !!vivo.ancho && !superficie.curvada() && !superficie.enMalla();
    panorama?.paint(picture.tex, picture.imagen > 0);
  };
  /** Without an audio graph there is one volume per element: the loudest screen showing it wins. */
  function volumenesSinGrafo(): void {
    if (f.nodo) return;
    const l = salida.vivo;
    let archivo = 0, directo = 0;
    for (const s of f.salidas) { if (!s.vivo) archivo = Math.max(archivo, s.volArchivo); else if (s.vivo === l) directo = Math.max(directo, s.volVivo); }
    // A stream node does not redirect element audio. Never open both paths while the graph is pending.
    if (l && f.sinGrafo) { l.v.volume = directo; l.v.muted = !f.gesto || directo <= 0.001; }
    v.volume = archivo;
    v.muted = !f.gesto || archivo <= 0.001;
  }
  if (audible && !f.gesto) esperarGesto(() => {
    if (suelto) return;
    f.gesto = true;
    if (f.nodo) v.muted = false;
    else volumenesSinGrafo();
  });
  return {
    obj,
    controlVideo,
    prepareFile(widthFactor) {
      if (suelto || vivo || h.fuente?.id) return null;
      cancelLoad?.();
      replacing = true;
      v.pause();
      pantalla.scale.x *= widthFactor;
      material.color.set(0);
      pintarTapa();
      // Reuse the media element and its audio graph. A texture cannot change
      // dimensions after upload, so only that resource is exchanged.
      return next => new Promise<boolean>((resolve, reject) => {
        const events = new AbortController();
        const finish = () => { events.abort(); cancelLoad = undefined; };
        cancelLoad = () => { finish(); resolve(false); };
        v.addEventListener("error", () => {
          if (events.signal.aborted) return;
          finish(); reject(new Error("Video replacement failed"));
        }, { signal: events.signal });
        v.addEventListener("loadedmetadata", () => {
          if (events.signal.aborted) return;
          finish();
          const previous = f.tex;
          f.tex = new THREE.VideoTexture(v); f.tex.colorSpace = THREE.SRGBColorSpace;
          material.map = f.tex; material.needsUpdate = true; material.color.set(0xffffff);
          pantalla.scale.x = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
          replacing = false;
          pintarTapa(); previous.dispose(); resolve(true);
        }, { signal: events.signal });
        v.src = next; v.load();
      });
    },
    relojVideo(r) {
      if (suelto || !h.fuente?.id || relojes.get(v) === r) return;
      if (r) relojes.set(v, r); else relojes.delete(v);
      if (r && !r.sonando) f.pauseFile();
      alinearVideo(v, true);
    },
    monitor: {
      aspecto: () => pantalla.scale.x,
      enVivo: () => !!vivo,
      tapar(si: boolean) { if (tapado === si) return; tapado = si; pintarTapa(); },
    },
    superficie(s) {
      const r = superficie.poner(s, enPantalla());
      pintarTapa();
      return r;
    },
    sonando: () => !v.paused || !!vivo,
    // what the screen shows now, for «Watch full screen» (apps/plaza/pantalla-completa.ts): the live share, else the file while it plays
    fuente: () => suelto || soloAudio || (tapado && !salida.vivo) ? null : (salida.vivo ? { video: salida.vivo.v, enVivo: true } : !v.paused && !v.ended ? { video: v, enVivo: false } : null),
    enVivo(stream, oir = false) {
      if (vivo && salida.vivo?.flujo === stream) {
        vivo.oir = oir;
        if (!oir) salida.volVivo = 0;
        sonarVivo(); volumenesSinGrafo();
        return;
      }
      quitarVivo();
      if (!stream || suelto) { pintarTapa(); return; }
      salida.volArchivo = 0;
      const s = f.entrar(stream, salida);
      volumenesSinGrafo();
      const hoja = hojaViva(planaGeo, s.tex);
      hoja.raycast = () => {}; hoja.visible = false; hoja.renderOrder = 1; pantalla.add(hoja);
      material.color.set(0x000000); // the file's texture stays (a shadow pass may hold it): black times anything
      vivo = { hoja, oir, enchufado: false, razon: 1, ancho: 0, alto: 0 };
      sonarVivo(); pintarTapa();
    },
    actualizar(g, oyente, o) {
      if (suelto) return;
      const r = Math.max(0.5, o.radius);
      burbuja.visible = audible && o.reach === "burbuja" && verOcultos();
      burbuja.scale.set(r / (g.scale.x || 1), r / (g.scale.y || 1), r / (g.scale.z || 1)); // metres, whatever the screen's scale
      const d = oyente ? distancia(g, oyente) : Infinity;
      superficie.cuadro(g);
      panorama?.fit(g.scale, pantalla.scale.x);
      if (salida.vivo) f.medir(salida.vivo);
      encajarVivo();
      pintarTapa();
      if (replacing) return;
      const l = salida.vivo;
      salida.quiere = !(f.pausa || (tapado && !l) || (o.reach === "burbuja" && d > VIDEO_PAUSA_M + r));
      if (!salida.quiere) {
        salida.volArchivo = salida.volVivo = 0;
        f.pausarSiNadie();
        if (l && f.pausa) l.v.pause();
        if (cadena) cadena.g.gain.value = 0;
        else volumenesSinGrafo();
        return;
      }
      if (l?.v.paused) void l.v.play().catch(() => {});
      if (!l && relojes.get(v)?.sonando !== false) {
        if (v.paused) f.reproducir();
        f.alReloj();
      }
      if (!audible) return;
      const propio = mio.silencio ? 0 : mio.volumen;
      // the camera orbits metres behind you: your ears, not it, say whether you are inside the bubble (the panner still places the sound)
      const oidos = h.persona?.(), dentro = oidos ? distancia(g, oidos) : d;
      if (!cadena && !f.sinGrafo) { enchufar(o, r); }
      if (cadena) {
        // An inverse panner attenuates but never cuts off at maxDistance. Apply the same
        // outer edge as the HTML fallback to this output, never to the shared source.
        colocarVideo(g, o, r);
        const vol = l && !f.gesto ? 0 : volumenEn(dentro, r, o) * propio;
        try { cadena.g.gain.value = vol; } catch { /* un parámetro terco: el resto sigue */ }
        return;
      }
      if (f.nodo) return; // the element already goes through the graph (another screen plugged it): wait for this one's chain
      // respaldo (sin Web Audio): exactamente el camino de siempre
      const vol = volumenEn(dentro, r, o) * propio;
      salida.volArchivo = l ? 0 : vol;
      salida.volVivo = l && vivo?.oir ? vol : 0;
      volumenesSinGrafo();
    },
    soltar() {
      if (suelto) return;
      quitarVivo(); suelto = true;
      cancelLoad?.();
      panorama?.dispose(); panorama = null;
      superficie.soltar();
      f.salidas.delete(salida);
      volumenesSinGrafo();
      if (cadena) {
        try { f.nodo?.disconnect(cadena.archivo); } catch { /* ya suelto */ }
        for (const n of [cadena.archivo, cadena.g, cadena.panner]) { try { (n as { disconnect?: () => void }).disconnect?.(); } catch { /* ya suelto */ } }
        cadena = null;
      }
      f.pausarSiNadie();
      toma.devolver();
      material.dispose(); planaGeo.dispose(); soltarEsfera(burbuja);
    },
  };
}

/** Lo que `cargarSonido` necesita del mundo exterior; en las pruebas se sustituye entero (sin navegador). */
export type HechurasSonido = {
  /** El grafo de audio; por defecto el de la página (traído tarde). `null` = sin Web Audio → camino viejo. */
  grafo?: () => Promise<Grafo | null>;
  /** The sound's own area right now (area-sonora.ts); undefined = the sphere of always. Read every frame: it changes live. */
  area?: () => AreaSonora | undefined;
  /** The ears of the PERSON (feet + OIDO_M): who is inside an area. Without it, the listener, which on a flat screen is the camera. */
  persona?: () => Punto | null;
  /** El elemento con el que se mira la duración del fichero y que, si es una cama, SE CONVIERTE en la cama. */
  medio?: (url: string) => HTMLMediaElement;
  /** Reloj de pared en ms (el de la sincronía compartida). */
  ahora?: () => number;
  /** Reloj monótono en ms (el del «cada 10 s»). */
  monotono?: () => number;
  trasGesto?: (fn: () => void) => void;
};

let serieSonido = 0;

export function cargarSonido(url: string, verOcultos: () => boolean, h: HechurasSonido = {}): Medio {
  const pedir = h.grafo ?? pedirGrafo;
  const hacerMedio = h.medio ?? ((u: string) => { const a = new Audio(); a.crossOrigin = "anonymous"; a.preload = "metadata"; a.src = u; return a; });
  const ahoraMs = h.ahora ?? ahoraMundo;
  const monotono = h.monotono ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const esperarGesto = h.trasGesto ?? trasGesto;

  const grupo = esfera(true);
  const id = `medio:sonido:${++serieSonido}:${url}`;
  const dicho = new Set<string>();
  const avisar = (m: string) => { if (!dicho.has(m)) { dicho.add(m); try { console.warn(`[medios] «${url}»: ${m}`); } catch { /* sin consola */ } } };

  /** «sonda» = mirando la duración · «cama» = bucle largo por streaming · «corto» = buffer cacheado ·
   *  «viejo» = sin Web Audio, `HTMLAudioElement` como siempre · «muerto» = soltado. */
  let fase: "sonda" | "cama" | "corto" | "viejo" | "muerto" = "sonda";
  let grafo: Grafo | null = null;
  let dur = 0;                               // duración del fichero (s); 0 = no se sabe
  let sonda: HTMLMediaElement | null = null; // el elemento de la sonda / de la cama
  let voz: Voz | null = null;
  let viejo: HTMLAudioElement | null = null; // camino viejo
  let quiere = false;                        // ¿debería estar sonando ahora?
  let ultimaSincro = 0, arranqueMs = 0, desde = 0;
  let ultRadio = -1, ultAlcance: Alcance | null = null, ultBus: Bus | null = null, ultVol = -1, ultEscucha = "";
  let guide: ReturnType<typeof soundGuide> | undefined;
  let shape: AreaSonora["forma"] | undefined, height = 0, radius = -1, edge = -1;
  const scale = new THREE.Vector3(), rotation = new THREE.Quaternion();
  function clearGuide() {
    if (!guide) return;
    grupo.remove(guide); guide.geometry.dispose(); guide.material.dispose(); guide = undefined;
  }
  let ultimaO: Opciones | null = null, ultimoG: THREE.Object3D | null = null;

  // ——— camino viejo (sin Web Audio): es el de hoy, letra por letra ———
  function arrancarViejo(): void {
    if (fase === "muerto") return;
    fase = "viejo";
    const a = new Audio();
    a.crossOrigin = "anonymous"; a.src = url; a.loop = true; a.preload = "auto";
    a.addEventListener("error", () => avisar(`no se pudo leer el sonido (${a.error?.code ?? "?"})`), { once: true });
    viejo = a;
    avisar("este navegador no tiene Web Audio: suena plano, sin izquierda ni derecha");
  }
  const reproducirViejo = () => { const a = viejo; if (a && quiere) { sincronizar(a); void a.play().catch(() => esperarGesto(reproducirViejo)); } };

  // ——— el grafo: la sonda decide si esto es una cama o un sonido corto ———
  void pedir().then((gr) => {
    if (fase === "muerto") return;
    if (!gr || !gr.nucleo.ctx()) { arrancarViejo(); repetirUltima(); return; }
    grafo = gr;
    let m: HTMLMediaElement;
    try { m = hacerMedio(url); } catch { arrancarViejo(); repetirUltima(); return; }
    sonda = m;
    const decidir = () => {
      if (fase !== "sonda") return;
      const d = Number(m.duration);
      dur = Number.isFinite(d) && d > 0 ? d : 0;
      // sin duración (un flujo, un servidor sin Content-Length) se trata como cama: lo seguro es NO descodificar
      fase = dur === 0 || dur >= CAMA_S ? "cama" : "corto";
      if (fase === "corto") { try { m.removeAttribute("src"); m.load?.(); } catch { /* ya suelto */ } sonda = null; }
      repetirUltima();
    };
    try {
      m.addEventListener("loadedmetadata", decidir, { once: true });
      m.addEventListener("error", () => { if (fase === "sonda") { avisar(`no se pudo leer el sonido (${(m as HTMLAudioElement).error?.code ?? "?"})`); fase = "cama"; } }, { once: true });
      if (Number.isFinite(m.duration) && m.duration > 0) decidir();   // ya estaba en caché
    } catch { fase = "cama"; }
  });
  /** Cuando el grafo (o la sonda) llega tarde, se vuelve a aplicar el último estado conocido: así un sonido empieza
   *  en cuanto puede, sin esperar al siguiente fotograma. */
  const repetirUltima = () => { if (ultimaO && ultimoG && fase !== "muerto") medio.actualizar(ultimoG, ultimoOyente, ultimaO); };
  let ultimoOyente: Punto | null = null;

  /** 0-1: how much of it gets to the listener through its area. 1 without an area, or when it reaches the whole zone. */
  const nivelDeArea = (g: THREE.Object3D, o: Opciones, area: AreaSonora | undefined, r: number): number => {
    if (!area || o.reach !== "burbuja") return 1;
    const p = h.persona?.() ?? ultimoOyente;
    return p ? nivelEnArea(area, r, g.position, p) : 0;
  };

  // ——— arrancar y parar en el grafo ———
  function arrancar(g: THREE.Object3D, o: Opciones, r: number): void {
    const gr = grafo;
    if (!gr) return;
    const bus = busDeSonido(o, fase === "cama"), dist = distanciaDeSonido(r, o, avisar);
    const area = h.area?.();
    if (area) dist.rolloffFactor = 0;         // with an area the panner only says WHERE it comes from: how loud is `nivelDeArea`
    const posicion = area?.escucha === "uniforme" ? null : { x: g.position.x, y: g.position.y, z: g.position.z };   // null = no panner
    const gain = acotarVolumen(o.volume) * nivelDeArea(g, o, area, r);     // U11 `volume` ES el `gain` del emisor (KHR_audio_emitter)
    ultRadio = r; ultAlcance = o.reach; ultBus = bus; ultVol = gain; ultEscucha = area?.escucha ?? "";
    if (fase === "cama") {
      const m = sonda;
      if (!m) return;
      m.loop = true;
      // el reloj de pared: la cama entra por donde va el mundo, no por el principio
      if (dur > 0) { try { m.currentTime = instanteDePared(dur, ahoraMs()); } catch { /* algunos no dejan antes de cargar */ } }
      voz = gr.voces.cama({ id, uri: url, medio: m, bus, gain, posicion, loop: true, distancia: dist });
      if (!voz) { arrancarViejo(); return; }
      arranqueMs = ahoraMs(); desde = dur > 0 ? instanteDePared(dur, arranqueMs) : 0;
      ponerEnMarcha(m);
      return;
    }
    // corto: buffer cacheado, y `start(cuando, desplazamiento)` lo deja en el instante compartido
    desde = dur > 0 ? instanteDePared(dur, ahoraMs()) : 0;
    arranqueMs = ahoraMs();
    voz = gr.voces.reproducir({ id, uri: url, bus, gain, posicion, loop: true, distancia: dist, desplazamiento: desde, cooldown: 0, prioridad: 60 });
    if (!voz) { arrancarViejo(); return; }
  }
  /** Un `<audio>` no arranca antes del primer gesto: se reintenta tras él (como siempre). */
  function ponerEnMarcha(m: HTMLMediaElement): void {
    const intentar = () => { if (quiere && fase === "cama" && sonda === m) { try { const p = m.play?.(); if (p && typeof p.catch === "function") p.catch(() => esperarGesto(intentar)); } catch { esperarGesto(intentar); } } };
    intentar();
  }
  function parar(): void {
    if (voz) { try { voz.parar(); } catch { /* ya parada */ } voz = null; }
    if (fase === "cama" && sonda) { try { sonda.pause?.(); } catch { /* ya parada */ } }
  }

  const medio: Medio = {
    obj: grupo,
    sonando: () => (fase === "viejo" ? !!viejo && !viejo.paused : !!voz && voz.real()),
    actualizar(g, oyente, o) {
      if (fase === "muerto") return;
      ultimaO = o; ultimoG = g; ultimoOyente = oyente;
      const editing = verOcultos();
      grupo.visible = !o.hidden || editing;
      const r = radioDeSonido(g.scale.x);
      // de dónde oyes lo decide `audio/oyente.ts`: aquí NO se calcula nada (antes era la posición de red +1,5 m)
      const d = oyente ? distancia(g, oyente) : Infinity;
      const area = h.area?.(), q = g.quaternion ?? RECTO;
      const gain = acotarVolumen(o.volume) * nivelDeArea(g, o, area, r);
      const changed = shape !== area?.forma || radius !== r || height !== (area?.altura ?? 0);
      if (changed || !scale.equals(g.scale) || !rotation.equals(q)) {
        formarArea(grupo, g, area, r);
        scale.copy(g.scale); rotation.copy(q);
        shape = area?.forma; radius = r; height = area?.altura ?? 0;
      }
      if (changed || edge !== area?.borde || !editing || o.reach !== "burbuja") clearGuide();
      if (!guide && editing && area && o.reach === "burbuja") {
        edge = area.borde; guide = soundGuide(area, r); grupo.add(guide);
      }
      // pausa por distancia: fuera de la burbuja no suena (y nada de descodificar). Con `reach` más ancho, siempre.
      const oible = gain > 0.001 && (!!area || o.reach !== "burbuja" || d < r);

      if (fase === "viejo") {
        const vol = area ? gain : volumenEn(d, r, o);
        if (vol > 0.001) {
          viejo!.volume = vol;
          if (!quiere) { quiere = true; reproducirViejo(); }
          const t = monotono();
          if (t - ultimaSincro > SINCRO_CADA_MS) { ultimaSincro = t; sincronizar(viejo!); }
        } else if (quiere) { quiere = false; viejo!.pause(); }
        return;
      }
      if (fase === "sonda" || !grafo) { quiere = oible; return; }   // todavía no se sabe qué es: se recuerda y ya

      if (!oible) { if (quiere) { quiere = false; parar(); } return; }
      if (!quiere || !voz) { quiere = true; parar(); arrancar(g, o, r); return; }

      // ya suena: lo que cambie en caliente. Radio, alcance o bus nuevos piden reconstruir la voz (el pool no deja
      // cambiarle las distancias a una voz viva); el volumen y la posición se mueven sin cortar.
      if (r !== ultRadio || o.reach !== ultAlcance || busDeSonido(o, fase === "cama") !== ultBus || (area?.escucha ?? "") !== ultEscucha || (!area && gain !== ultVol)) { parar(); arrancar(g, o, r); return; }
      if (area && Math.abs(gain - ultVol) > 0.002) { ultVol = gain; grafo.voces.ganancia(id, gain); }   // walking through an area: a ramp, never a cut
      if (area?.escucha !== "uniforme") grafo.voces.mover(id, { x: g.position.x, y: g.position.y, z: g.position.z });

      // el reloj de pared, cada diez segundos y con el umbral de 0,6 s de siempre
      const t = monotono();
      if (t - ultimaSincro > SINCRO_CADA_MS) {
        ultimaSincro = t;
        if (fase === "cama" && sonda) sincronizarCama(sonda);
        else if (dur > 0) {
          const pos = (desde + (ahoraMs() - arranqueMs) / 1000) % dur;
          if (necesitaSincro(pos, dur, ahoraMs())) { parar(); arrancar(g, o, r); }   // start(…, desplazamiento) de nuevo
        }
      }
    },
    soltar() {
      fase = "muerto"; quiere = false;
      clearGuide();
      parar();
      if (sonda) { try { sonda.pause?.(); sonda.removeAttribute?.("src"); sonda.load?.(); } catch { /* ya suelto */ } sonda = null; }
      if (viejo) { try { viejo.pause(); viejo.removeAttribute("src"); viejo.load(); } catch { /* ya suelto */ } viejo = null; }
      soltarEsfera(grupo);
    },
  };

  /** La cama va por `currentTime`, como siempre: mismo umbral, misma vuelta del bucle. */
  function sincronizarCama(m: HTMLMediaElement): void {
    const d = Number(m.duration);
    if (!Number.isFinite(d) || d <= 0) return;
    if (necesitaSincro(Number(m.currentTime) || 0, d, ahoraMs())) { try { m.currentTime = instanteDePared(d, ahoraMs()); } catch { /* algunos no dejan */ } }
  }

  return medio;
}