// carga-medios: a picture, a video, a sound or a stroke instead of a model, and the world's clock they follow (../medios.ts).
import type * as THREE from "three/webgpu";
import { sePuedeReproducir } from "../medios-reproducir.ts";
import { IMAGEN_PX } from "../calidad.ts";
import type { Nivel } from "../calidad.ts";
import type { ConArea } from "../area-sonora.ts";
import type { Slot } from "./ranura.ts";
import type { FuentesVideo, RelojVideo } from "../medios.ts";

export type FuentePantalla = { id: string; espejo: boolean; audio?: boolean; soloAudio?: boolean; reloj?: RelojVideo };
function enlace(t: Slot["want"]) {
  return t.kind === "video" && t.fuenteVideo?.id ? t.fuenteVideo : undefined;
}
function cambiaSalida(a: Slot["want"], b: Slot["want"]) {
  const x = enlace(a), y = enlace(b);
  return x?.id !== y?.id || x?.espejo !== y?.espejo || x?.audio !== y?.audio || x?.soloAudio !== y?.soloAudio;
}

export type ContextoMedios = {
  things: ReadonlyMap<string, Slot>;
  assetUrl: (model: string) => string;
  nivel: () => Nivel;
  /** U10: hidden spheres of sound are drawn (while building). */
  verOcultos: () => boolean;
  radioDe: (o: THREE.Object3D) => number;
  /** The ears of the person (feet + OIDO_M, area-sonora.ts), for videos and for sounds with their own area; without it, the camera's place counts. */
  persona?: () => { x: number; y: number; z: number } | null;
  /** A download starts / ends: the load queue counts it with the models. */
  empieza: (cerca: boolean) => void;
  acaba: (cerca: boolean) => void;
};

export function crearCargaMedios(o: ContextoMedios) {
  let fuentes: FuentesVideo | undefined;
  const swaps = new WeakMap<Slot, (url: string) => Promise<boolean>>();
  // Mute, volume and pause are the person's own. A reconnection places every screen again: keep them by key and file.
  const choices = new Map<string, { model: string; muted: boolean; volume: number; paused: boolean }>();
  function keepChoices(key: string, model: string, s: Slot, m: NonNullable<Slot["medio"]>): void {
    const c = m.controlVideo;
    if (!c) return;
    const kept = choices.get(key);
    if (kept?.model === model) {
      c.fijarVolumen(kept.volume);
      if (kept.muted && !c.silenciado()) c.alternarSilencio();
      if (kept.paused && !c.pausado()) c.alternarPausa();
    }
    // `s.want` may already be the next link when the medium is released: read this one's now.
    const link = enlace(s.want), audible = link?.audio ?? !link?.espejo; // a silent mirror is policy, not a choice
    const release = m.soltar;
    let released = false;
    m.soltar = () => {
      if (!released) {
        released = true;
        const muted = audible ? c.silenciado() : kept?.model === model && kept.muted;
        if (muted || c.volumen() !== 1 || c.pausado()) choices.set(key, { model, muted, volume: c.volumen(), paused: c.pausado() });
        else choices.delete(key);
      }
      release();
    };
  }
  function queueReplacement(s: Slot, before: Slot["want"], file: string): boolean {
    swaps.delete(s);
    if (before.kind !== "video" || s.want.kind !== "video" || enlace(before) || enlace(s.want) || !s.want.sx) return false;
    const start = s.medio?.prepareFile?.(Math.abs(before.sx / s.want.sx));
    if (!start) return false;
    swaps.set(s, start);
    s.model = file; s.loaded = false; s.failed = false;
    return true;
  }
  // Grants belong to this particular placement, never to a reused key or another world.
  const vivos = new WeakMap<Slot, { id?: string; stream: MediaStream; oir: boolean }>();
  // Watch the grant, not the decoder: the capture can end before metadata arrives.
  const grupos = new Map<MediaStream, { salidas: Set<Slot>; revisar(): void; soltar(): void }>();
  const acabada = (p: MediaStreamTrack) => p.readyState === "ended";
  function retirarSalida(s: Slot) {
    const vivo = vivos.get(s);
    if (!vivo) return;
    vivos.delete(s);
    const grupo = grupos.get(vivo.stream)!;
    grupo.salidas.delete(s);
    if (!grupo.salidas.size) {
      grupo.soltar();
      grupos.delete(vivo.stream);
    }
  }
  function vigilar(stream: MediaStream) {
    const salidas = new Set<Slot>();
    const pistas = stream.getVideoTracks();
    function terminar() {
      for (const s of salidas) {
        retirarSalida(s);
        s.medio?.enVivo?.(null);
      }
    }
    function retirada(e: MediaStreamTrackEvent) {
      if (pistas.includes(e.track)) terminar();
    }
    stream.addEventListener("inactive", terminar);
    stream.addEventListener("removetrack", retirada);
    for (const pista of pistas) pista.addEventListener("ended", terminar);
    const grupo = {
      salidas,
      revisar() { if (!stream.active || pistas.some(acabada)) terminar(); },
      soltar() {
        stream.removeEventListener("inactive", terminar);
        stream.removeEventListener("removetrack", retirada);
        for (const pista of pistas) pista.removeEventListener("ended", terminar);
      },
    };
    grupos.set(stream, grupo);
    return grupo;
  }
  const terminada = (stream: MediaStream) => !stream.active || stream.getVideoTracks().some(acabada);
  function pantallaEnVivo(key: string, stream: MediaStream | null, oir = false): boolean {
    const s = o.things.get(key);
    if (!s || s.failed) return false;
    const id = enlace(s.want)?.id;
    if (!id && (!s.loaded || !s.medio?.enVivo)) return false;
    if (stream && terminada(stream)) return false;
    if (vivos.get(s)?.stream !== stream) retirarSalida(s);
    if (stream) {
      (grupos.get(stream) ?? vigilar(stream)).salidas.add(s);
      vivos.set(s, { id, stream, oir });
    }
    s.medio?.enVivo?.(stream, oir);
    return true;
  }
  function revocarFuente(id: string) {
    for (const s of o.things.values()) if (vivos.get(s)?.id === id) retirarSalida(s);
    fuentes?.revocar(id);
  }
  // A complete allowlist, not a broadcast: a link alone never grants access to a capture.
  function fuenteEnVivo(id: string, stream: MediaStream, salidas: readonly { key: string; oir?: boolean }[]) {
    const permisos = new Map(salidas.map(s => [s.key, s.oir === true]));
    for (const [key, s] of o.things) if (enlace(s.want)?.id === id) {
      pantallaEnVivo(key, permisos.has(key) ? stream : null, permisos.get(key));
    }
  }
  // U10 (medios.ts: pictures, videos, sounds, the world's clock) arrives with the first of them; the clock the page set before is handed over then.
  let mediosMod: typeof import("../medios.ts") | null = null, mediosCarga: Promise<typeof import("../medios.ts")> | null = null, relojPedido: (() => number | null) | null = null;
  const traerMedios = (): Promise<typeof import("../medios.ts")> => (mediosCarga ??= import("../medios.ts").then((m) => { m.fijarRelojMundo(relojPedido); return (mediosMod = m); }).catch((e) => { mediosCarga = null; throw e; }));
  function cargarMedio(key: string, s: Slot, cerca = true): void {
    const t = s.want, url = o.assetUrl(t.model).replace(/\.glb$/, `.${t.ext ?? "glb"}`), model = s.model;
    const swap = swaps.get(s), screen = s.medio;
    if (swap && screen) {
      const current = () => swaps.get(s) === swap && s.medio === screen && o.things.get(key) === s;
      o.empieza(cerca);
      const load = sePuedeReproducir(t.ext ?? "") ? swap(url) : Promise.reject(new Error("Unsupported video format"));
      void load.then(ok => {
        if (!ok || !current()) return;
        s.radio = o.radioDe(screen.obj); s.loaded = true;
      }).catch(error => {
        if (!current()) return;
        s.failed = true; screen.soltar(); screen.obj.removeFromParent(); s.medio = undefined;
        console.warn("[media] Video replacement failed", error);
      }).finally(() => { if (swaps.get(s) === swap) swaps.delete(s); o.acaba(cerca); });
      return;
    }
    if ((t.kind === "video" || t.kind === "sonido") && !sePuedeReproducir(t.ext ?? "")) { retirarSalida(s); s.failed = true; console.warn(`[medios] este navegador no reproduce .${t.ext}`); return; }
    if (t.kind === "imagen") s.imgPx = IMAGEN_PX[o.nivel()];
    const salida = enlace(t);
    const p = t.kind === "trazo" ? import("../trazo.ts").then((m) => m.cargarTrazo(url))
      : t.kind === "imagen" ? traerMedios().then((m) => m.cargarImagen(`${url}?px=${s.imgPx}`, s.imgPx))
      : t.kind === "video" ? traerMedios().then((m) => m.cargarVideo(url, o.verOcultos, {
        persona: () => o.persona?.() ?? null,
        ...(salida ? { fuente: { ...salida, fuentes: fuentes ??= m.crearFuentesVideo() } } : {}),
      }))
      : traerMedios().then((m) => m.cargarSonido(url, o.verOcultos, { persona: () => o.persona?.() ?? null, area: () => (o.things.get(key)?.want as (Slot["want"] & ConArea) | undefined)?.area }));
    const vigente = () => o.things.get(key) === s && s.model === model && !s.loaded && !cambiaSalida(t, s.want);
    o.empieza(cerca);
    p.then((m) => {
      if (!vigente()) { m.soltar(); return; }
      const vivo = vivos.get(s);
      try {
        keepChoices(key, model, s, m);
        m.relojVideo?.(enlace(s.want)?.reloj);
        if (vivo && terminada(vivo.stream)) retirarSalida(s);
        else if (vivo && vivo.id === salida?.id) m.enVivo?.(vivo.stream, vivo.oir);
        s.radio = o.radioDe(m.obj); s.group.add(m.obj); s.medio = m; s.loaded = true;
      } catch (e) { m.soltar(); throw e; }
    }).catch((e) => {
      if (vigente()) { s.failed = true; retirarSalida(s); }
      console.warn(`[medios] no se pudo cargar ${url}: ${(e as Error)?.message ?? e}`);
    }).finally(() => { o.acaba(cerca); });
  }
  return {
    cargarMedio, queueReplacement,
    pantallaEnVivo, fuenteEnVivo, revocarFuente, retirarSalida,
    // stop() can leave audio active without an ended event. Check cached tracks once per feed.
    revisarDirectos() { if (grupos.size) for (const grupo of grupos.values()) grupo.revisar(); },
    actualizarSalida(s: Slot, antes: Slot["want"]) {
      if (enlace(antes)?.id !== enlace(s.want)?.id || (!enlace(antes) &&
        (antes.kind !== s.want.kind || antes.model !== s.want.model || antes.ext !== s.want.ext))) retirarSalida(s);
      if (cambiaSalida(antes, s.want)) { swaps.delete(s); return true; }
      s.medio?.relojVideo?.(enlace(s.want)?.reloj);
      return false;
    },
    fijarReloj(f: (() => number | null) | null): void { relojPedido = f; mediosMod?.fijarRelojMundo(f); },
    desfases: (ahoraMs?: number): number[] => mediosMod?.desfasesDeVideos(ahoraMs) ?? [],
  };
}