// superficie-video: keeps each placed video on the surface the server says (Thing `superficie`): a curve, or one mesh of another
// placed model. Lazy: it is downloaded with the first video that is not flat. A model on show is usually a merged, baked, lighter or
// instanced copy whose meshes lost their names, so the model that carries a video shows a whole copy of its own instead, only while
// it does. When the video or the model is loaded again (new file, level of detail, quality) the surface is put back by itself.
import * as THREE from "three/webgpu";
import { congelarMatrices } from "../congelar.ts";
import { liberarCopia, liberarModelo } from "../modelos-cache.ts";
import { mallasConUV } from "../medios-superficie.ts";
import type { Medio } from "../medios.ts";
import type { Gltf, Slot } from "./ranura.ts";

export type SuperficiePedida = { forma: "curva"; arco: number } | { forma: "malla"; destino: string; malla: string };
/** What `place()` may carry for a video; without it, the flat screen of always. `destino` = the key of another placed thing. */
export type ConSuperficie = { superficie?: SuperficiePedida };
/** `puesta`: drawn there now; `cargando`: the model is on its way; `fallo`: it stays flat (the model or that mesh is not there). */
export type EstadoSuperficie = "puesta" | "cargando" | "fallo";

export type ContextoSuperficies = {
  things: ReadonlyMap<string, Slot>;
  /** Reads a model file whole, as a new copy nobody else holds. */
  leer: (model: string) => Promise<Gltf>;
  /** Links the shaders before the copy shows (precompilar.ts). */
  preparar: (objs: THREE.Object3D[], listo: () => void) => void;
  sombras: () => boolean;
  /** Paint the thing again with the colour or fabric it wears. */
  repintar: (s: Slot) => void;
  quitarTela: (m: THREE.Mesh) => void;
  ahora?: () => number;
};

const REINTENTO_MS = 2000;
type Guardado = Pick<Slot, "partes" | "piezaCerca" | "piezaLejos" | "mixer" | "propio">;
/** The whole copy of one model that carries videos. */
type Copia = { slot: Slot; model: string; videos: Set<string>; estado: "cargando" | "lista" | "mala"; g?: Gltf; ocultos: THREE.Object3D[]; antes?: Guardado; mixer?: THREE.AnimationMixer };
type Puesta = { medio: Medio; firma: string; copia: Copia | null; raiz: THREE.Object3D | null; estado: EstadoSuperficie; reintento: number };

const firmaDe = (q: SuperficiePedida): string => (q.forma === "curva" ? `c ${q.arco}` : `m ${q.destino} ${q.malla}`);

export function crearSuperficiesVideo(o: ContextoSuperficies) {
  const puestas = new Map<string, Puesta>(), copias = new Map<string, Copia>(), nombres = new Map<string, Promise<string[]>>();
  const ahora = o.ahora ?? (() => performance.now());

  function tirar(g: Gltf): void { liberarCopia(g.scene, o.quitarTela); liberarModelo([g.scene], []); }

  /** The thing shows its whole copy instead of the one it had; nobody draws it merged or instanced meanwhile (lotes.ts, fijados.ts, LODs). */
  function mostrar(c: Copia): void {
    const s = c.slot, g = c.g!;
    c.ocultos = s.group.children.filter((h) => h.visible && h !== g.scene);
    for (const h of c.ocultos) h.visible = false;
    c.antes = { partes: s.partes, piezaCerca: s.piezaCerca, piezaLejos: s.piezaLejos, mixer: s.mixer, propio: s.propio };
    s.partes = undefined; s.piezaCerca = undefined; s.piezaLejos = undefined;
    s.group.add(g.scene);
    if (s.mixer && !s.vida && g.animations.length) {
      c.mixer ??= new THREE.AnimationMixer(g.scene);
      s.mixer = c.mixer; s.propio = c.mixer.clipAction(g.animations[0]); s.propio.play();
    }
    if (!c.mixer) congelarMatrices(g.scene); // still: its nodes are not composed again every frame
    o.repintar(s);
  }
  function quitarCopia(clave: string, c: Copia): void {
    copias.delete(clave);
    if (!c.g) return; // still downloading: it is thrown away when it arrives
    const s = c.slot, puesta = c.g.scene.parent === s.group;
    c.g.scene.removeFromParent(); c.mixer?.stopAllAction();
    if (puesta) { // else the thing was loaded again, and what it shows is already its own
      for (const h of c.ocultos) h.visible = true;
      const { mixer, propio, ...partes } = c.antes!;
      Object.assign(s, partes);
      if (c.mixer && s.mixer === c.mixer) { s.mixer = mixer; s.propio = propio; }
      o.repintar(s);
    }
    tirar(c.g);
  }
  function copiaDe(clave: string, s: Slot, video: string): Copia {
    const hay = copias.get(clave);
    if (hay && hay.slot === s && hay.model === s.model) { hay.videos.add(video); return hay; }
    if (hay) for (const v of [...hay.videos]) soltar(v);
    const c: Copia = { slot: s, model: s.model, videos: new Set([video]), estado: "cargando", ocultos: [] };
    copias.set(clave, c);
    o.leer(s.model).then((g) => {
      if (copias.get(clave) !== c) return tirar(g);
      if (o.sombras()) g.scene.traverse((x) => { if ((x as THREE.Mesh).isMesh && !x.userData.sinSombra) { x.castShadow = true; x.receiveShadow = true; } });
      o.preparar([g.scene], () => { if (copias.get(clave) !== c) return tirar(g); c.g = g; c.estado = "lista"; });
    }).catch((e) => { c.estado = "mala"; console.warn(`[superficie] the model of «${clave}» did not load: ${(e as Error)?.message ?? e}`); });
    return c;
  }
  /** Leaves the video's copy; the last one out gives the model its usual look back. The video must be flat by now. */
  function dejarCopia(video: string, p: Puesta): void {
    const c = p.copia; p.copia = null; p.raiz = null;
    if (!c) return;
    c.videos.delete(video);
    if (!c.videos.size) { for (const [k, v] of copias) if (v === c) quitarCopia(k, c); }
    else if (c.slot.want.tela && c.g?.scene.parent === c.slot.group) o.repintar(c.slot); // the mesh it left wears the fabric again
  }
  /** A fabric (telas.ts) brings UVs in metres of its own: the mesh that shows a video goes without it, whenever the fabric arrives. */
  function sinTela(raiz: THREE.Object3D, malla: string): void {
    const m = raiz.getObjectByName(malla) as THREE.Mesh | undefined, propia = m?.userData.geoPropia as THREE.BufferGeometry | undefined;
    if (!m || !propia || m.geometry === propia) return;
    const vestida = m.geometry;
    o.quitarTela(m); vestida.dispose();
    if (m.userData.propio) m.material = m.userData.propio as THREE.Material;
  }
  function soltar(video: string): void {
    const p = puestas.get(video);
    if (!p) return;
    puestas.delete(video);
    if (p.raiz || p.firma[0] === "c") p.medio.superficie?.({ forma: "plana" });
    dejarCopia(video, p);
  }

  function ponerMalla(video: string, p: Puesta, q: Extract<SuperficiePedida, { forma: "malla" }>): EstadoSuperficie {
    const d = o.things.get(q.destino), esModelo = !!d && (d.want.kind ?? "modelo") === "modelo";
    if (!d || !esModelo || d.failed || !d.loaded || (p.copia && (p.copia.slot !== d || p.copia.model !== d.model))) {
      if (p.raiz) p.medio.superficie?.({ forma: "plana" });
      dejarCopia(video, p);
      if (!d || !esModelo || d.failed) return "fallo";
      if (!d.loaded) return "cargando";
    }
    const c = (p.copia ??= copiaDe(q.destino, d, video));
    if (c.estado !== "lista") return c.estado === "mala" ? "fallo" : "cargando";
    const raiz = c.g!.scene;
    if (raiz.parent !== d.group) mostrar(c); // the first time, or after the thing emptied its group to load again
    if (p.raiz === raiz) { sinTela(raiz, q.malla); return "puesta"; }
    const t = ahora();
    if (t < p.reintento) return "fallo";
    sinTela(raiz, q.malla);
    const r = p.medio.superficie!({ forma: "malla", raiz, malla: q.malla });
    if (r.ok) { p.raiz = raiz; return "puesta"; }
    if (!p.reintento) console.warn(`[superficie] «${video}»: ${r.error}`);
    p.reintento = t + REINTENTO_MS; // the mesh may be let go by another video
    return "fallo";
  }

  return {
    /** Every frame, for each loaded video, before its `actualizar`. True = something is on its way: keep drawing frames. */
    mirar(video: string, s: Slot): boolean {
      const q = (s.want as Slot["want"] & ConSuperficie).superficie, medio = s.medio;
      let p = puestas.get(video);
      if (!q || !medio?.superficie) { if (p) soltar(video); return false; }
      const firma = firmaDe(q);
      if (p && (p.medio !== medio || p.firma !== firma)) { soltar(video); p = undefined; }
      if (!p) {
        p = { medio, firma, copia: null, raiz: null, estado: "cargando", reintento: 0 };
        puestas.set(video, p);
        if (q.forma === "curva") p.estado = medio.superficie(q).ok ? "puesta" : "fallo";
      }
      if (q.forma === "malla") p.estado = ponerMalla(video, p, q);
      return p.estado === "cargando";
    },
    /** Once a frame, after `mirar`: videos that are gone, or loading again, let go of their model. */
    limpiar(): void { for (const [k, p] of puestas) if (o.things.get(k)?.medio !== p.medio) soltar(k); },
    estado: (video: string): EstadoSuperficie | null => puestas.get(video)?.estado ?? null,
    /** The names of the meshes of a placed model that can show a video, for an editor. Reads the file once per model. */
    mallas(clave: string): Promise<string[]> {
      const s = o.things.get(clave);
      if (!s || (s.want.kind ?? "modelo") !== "modelo") return Promise.resolve([]);
      const model = s.model;
      let p = nombres.get(model);
      if (!p) {
        p = o.leer(model).then((g) => { const l = mallasConUV(g.scene); tirar(g); return l; });
        nombres.set(model, p); p.catch(() => nombres.delete(model));
      }
      return p;
    },
  };
}
export type SuperficiesVideo = ReturnType<typeof crearSuperficiesVideo>;
