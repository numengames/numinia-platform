// objetos: the placed things' models: which downloads next (the room, then the nearest), and how its copy is prepared and shown.
import * as THREE from "three/webgpu";
import { ordenCarga, puedeEmpezar } from "../carga-orden.ts";
import { ficheroDeNivel, nivelParaCargar } from "../lod-modelo.ts";
import { decidirLOD } from "../lod-politica.ts";
import { INSTANCIAR_DESDE, INSTANCIAR_DESDE_VR } from "../dibujo-politica.ts";
import { congelarMatrices } from "../congelar.ts";
import { liberarCopia } from "../modelos-cache.ts";
import { esClipCamina, esClipHabla, esClipReposo } from "../vida.ts";
import { crearCargaMedios, type ContextoMedios } from "./carga-medios.ts";
import { crearLiberacion, type ContextoLiberacion } from "./liberacion.ts";
import type { Gltf, Slot } from "./ranura.ts";
import type { Tools, Merge } from "./herramientas-modelos.ts";

const LOADS_AT_ONCE = 4;   // H1: model files downloading at the same time; the nearest first

export type ContextoObjetos = Pick<ContextoMedios, "assetUrl" | "nivel" | "verOcultos">
  & Pick<ContextoLiberacion, "things" | "horneado" | "quitarTela" | "alLiberar"> & {
  distancia2: (s: Slot) => number;
  /** Where your person stands (feet), and whether a headset or AR session is on: who is inside a sound's area. */
  yo?: () => { x: number; z: number; y?: number } | null;
  enXR?: () => boolean;
  /** Metres from you to it, or null while you are nowhere. */
  lejosDeMi: (s: Slot) => number | null;
  lods?: (sha: string) => number;
  getTools: () => Promise<Tools>;
  precompilar: { preparar: (objs: THREE.Object3D[], listo: () => void) => void };
  copiasDe: (model: string) => number;
  xrPosible: () => boolean;
  sombrasPuestas: () => boolean;
  /** The copy is in the world and `loaded`: paint it, and re-fit it if it is carried. */
  alMostrar: (key: string, s: Slot) => void;
};

export function crearObjetos(ctx: ContextoObjetos) {
  const { horneado } = ctx;
  const tmpBox = new THREE.Box3(), esferaTmp = new THREE.Sphere();
  /** N12: the radius (m, before the copy's scale) of a sphere round the origin that holds `o`, a copy not yet in the world. */
  const radioDe = (o: THREE.Object3D): number => { o.updateMatrixWorld(true); tmpBox.setFromObject(o); if (tmpBox.isEmpty()) return 1; tmpBox.getBoundingSphere(esferaTmp); return esferaTmp.center.length() + esferaTmp.radius; };
  const files = new Map<string, Promise<{ g: Gltf; clone: Tools["clone"]; merge: Merge; fundirAnimado: Tools["fundirAnimado"]; quietoDe: Tools["quietoDe"] }>>(); // model -> its parsed file, shared by every copy
  const cargados = new Map<string, { g: Gltf; quietoDe: Tools["quietoDe"] }>();
  const instanciasPreparadas = new Set<string>();
  const waiting = new Set<string>();
  let loading = 0;
  const liberacion = crearLiberacion({ things: ctx.things, files, cargados, horneado, instanciasPreparadas, quitarTela: ctx.quitarTela, alLiberar: ctx.alLiberar });
  // on a flat screen the camera may orbit far from you, so your person's ears decide (OIDO_M of area-sonora.ts, not imported: that module stays
  // out of the first load); in XR the listener already is the real head, so none is given
  const oidos = { x: 0, y: 0, z: 0 };
  const persona = () => { const s = ctx.enXR?.() ? null : ctx.yo?.(); if (!s) return null; oidos.x = s.x; oidos.y = (s.y ?? 0) + 1.6; oidos.z = s.z; return oidos; };
  const medios = crearCargaMedios({
    persona,
    things: ctx.things, assetUrl: ctx.assetUrl, nivel: ctx.nivel, verOcultos: ctx.verOcultos, radioDe,
    empieza: (cerca) => { loading++; if (cerca) cercaCargando++; },
    acaba: (cerca) => { loading--; if (cerca) cercaCargando--; pumpLoads(); },
  });

  // N22: the room first (pinned/backdrop things: the hall you stand in), then the nearest; what is far (LEJOS_M) waits
  // until nothing near is still downloading, so it never takes the phone's bandwidth from what you see (carga-orden.ts)
  let cercaCargando = 0, pumpPedido = false;
  /** N22: one pump after every thing of a message is placed (a world's welcome places them all at once), so the first
   * four downloads are the right four, not the first four keys. */
  function pumpPronto(): void { if (pumpPedido) return; pumpPedido = true; queueMicrotask(() => { pumpPedido = false; pumpLoads(); }); }
  function pumpLoads(): void {
    while (loading < LOADS_AT_ONCE && waiting.size) {
      let best = "", bestO = Infinity, bestD = Infinity, quedanCerca = false;
      for (const k of waiting) {
        const s = ctx.things.get(k);
        if (!s) { best = k; bestO = -1; break; } // gone: dropped below
        const d = ctx.distancia2(s), orden = ordenCarga(s.want, d);
        if (orden < 2) quedanCerca = true;
        if (orden < bestO || (orden === bestO && d < bestD)) { bestO = orden; bestD = d; best = k; }
      }
      if (bestO >= 2 && !puedeEmpezar(cercaCargando, quedanCerca)) return; // far: after the near ones (a finished load pumps again)
      waiting.delete(best);
      const s = ctx.things.get(best);
      if (!s) continue;
      const cerca = bestO < 2;
      const model = s.model;
      if (s.want.kind && s.want.kind !== "modelo") { medios.cargarMedio(best, s, cerca); continue; }
      // H13: a still thing that is far when its turn comes loads a lighter level of the model (if the server made one); `clave`
      // names that file everywhere a model's file is the key (parsed file, baked parts, instanced stand-ins). `model` stays the thing's own.
      const nivel = s.want.animate || s.sinNivel ? 0 : nivelParaCargar(ctx.lejosDeMi(s), ctx.lods?.(model.replace(/\.glb$/, "")) ?? 0);
      s.nivel = nivel;
      const clave = ficheroDeNivel(model, nivel);
      let file = files.get(clave);
      if (!file) { file = ctx.getTools().then(async (t) => ({ g: await t.load(ctx.assetUrl(clave.replace(/\.glb$/, ""))), clone: t.clone, merge: t.merge, fundirAnimado: t.fundirAnimado, quietoDe: t.quietoDe })); files.set(clave, file); }
      const suelta = liberacion.retencion.retener(clave); // until this load has shown its copy, or given up
      loading++; if (cerca) cercaCargando++;
      file.then(({ g, clone, merge, fundirAnimado, quietoDe }) => {
        cargados.set(clave, { g, quietoDe });
        const now = ctx.things.get(best);
        if (!now || now.model !== model || (now.loaded && !now.mejorando) || now.preparando || now.nivel !== nivel) return suelta(); // removed or changed while it downloaded
        const clipVida = now.want.vida?.reposo ? g.animations.find((a) => esClipReposo(a.name)) : undefined; // P2: the model has an idle of its own: play that one
        const anima = now.want.animate || !!clipVida;
        const quieto = !anima ? horneado.hornear(clave, g.scene, merge) : null;
        let copy: THREE.Object3D;
        const fu = !quieto && anima ? horneado.fundido(clave, g, clone, fundirAnimado) : null;
        const qu = !quieto && !fu ? quietoDe(clave, g.scene, g.animations) : null;
        // J14: a thing painted a custom colour keeps its baked parts (pintar() cannot tint a merged,
        // vertex-coloured piece); anything else gets both LODs and starts at whichever distance picks.
        const pieza = quieto && !now.want.color && !now.want.tela ? horneado.hornearPieza(clave, quieto, merge) : null;
        const lod: "cerca" | "lejos" = pieza ? decidirLOD(ctx.lejosDeMi(now) ?? 0, undefined) : "cerca";
        if (quieto) copy = horneado.representacion(lod === "lejos" && pieza ? [pieza] : quieto);
        else copy = clone(fu ? fu.escena : qu ? qu.escena : g.scene); // E2: a still model drawn merged
        const partes = quieto ?? qu?.partes ?? horneado.partesEnteras(clave, g) ?? undefined;
        // B3: its shaders are prepared first (precompilar.ts) and only then is it shown; the first copy of a model
        // compiles, the rest find the programs ready. Copies drawn together (lotes.ts) use instanced programs: a
        // one-instance stand-in per part prepares those too, once per model, when the world has enough copies of it.
        // The LOD it is not showing yet (J14) is prepared alongside, so switching later does not stall either.
        const objs: THREE.Object3D[] = [copy];
        if (quieto && pieza) objs.push(horneado.representacion(lod === "lejos" ? quieto : [pieza]));
        if (partes && !instanciasPreparadas.has(clave) && ctx.copiasDe(model) >= (ctx.xrPosible() ? INSTANCIAR_DESDE_VR : INSTANCIAR_DESDE)) {
          instanciasPreparadas.add(clave);
          for (const q of partes) { const im = new THREE.InstancedMesh(q.geo, q.mat, 1); im.castShadow = q.sombra; objs.push(im); }
        }
        if (ctx.sombrasPuestas()) for (const o of objs) o.traverse((x) => { if ((x as THREE.Mesh).isMesh && !x.userData.sinSombra) { x.castShadow = true; x.receiveShadow = true; } }); // as entorno marks them: same shader
        const yo = {};
        now.preparando = yo;
        ctx.precompilar.preparar(objs, () => {
          if (ctx.things.get(best) !== now || now.preparando !== yo || now.model !== model || (now.loaded && !now.mejorando) || now.nivel !== nivel) { liberarCopia(copy); suelta(); return; } // removed or changed while it compiled
          now.preparando = undefined;
          // J14's LODs are set only now: actualizarLOD() must not show the copy before its shaders are ready
          if (quieto) { now.piezaCerca = quieto; now.piezaLejos = pieza ?? undefined; now.lod = lod; }
          now.horneado = !!quieto; now.partes = partes;
          now.radio = radioDe(copy) * (anima ? 1.5 : 1); // an animation may reach out of its rest pose
          if (now.mejorando) { liberacion.soltarCopia(now); now.group.clear(); now.mejorando = false; } // H13: the whole model replaces the level it was showing, in the same frame
          if (!anima) congelarMatrices(copy); // a still model never recomposes its node matrices again (congelar.ts: measured in tools/medir-recorrido.mjs)
          now.group.add(copy);
          now.usa = clave;
          if (anima && g.animations.length) {
            const clips = fu ? fu.clips : g.animations;
            now.mixer = new THREE.AnimationMixer(copy); const reposo = now.mixer.clipAction((clipVida && clips.find((c) => c.name === clipVida.name)) || clips[0]); reposo.play(); now.propio = reposo;
            if (clipVida && !now.want.animate && now.vida) now.vida.clip = true;
            // a person with an idle of its own may also have a talking clip and a walking one: they play while it talks / walks (see cambiaGesto)
            if (clipVida && now.vida) {
              const habla = clips.find((c) => esClipHabla(c.name)), camina = clips.find((c) => esClipCamina(c.name));
              if (habla || camina) now.vida.gestos = { acciones: { reposo, ...(habla ? { habla: now.mixer.clipAction(habla) } : {}), ...(camina ? { camina: now.mixer.clipAction(camina) } : {}) }, actual: "reposo" };
            }
          }
          now.loaded = true; now.color = undefined; now.telaClave = undefined;
          ctx.alMostrar(best, now);
          suelta();
        });
      }).catch((e) => {
        const now = ctx.things.get(best);
        files.delete(clave); // a later placement may try again
        suelta();
        if (now && now.model === model && nivel > 0) { now.sinNivel = true; now.nivel = 0; waiting.add(best); return; } // H13: the level did not come: the whole model, as before
        if (now && now.model === model) { now.mejorando = false; if (!now.loaded) now.failed = true; }
        console.warn(`[objetos] no se pudo cargar ${ctx.assetUrl(clave.replace(/\.glb$/, ""))}: ${(e as Error)?.message ?? e}`);
      }).finally(() => { loading--; if (cerca) cercaCargando--; pumpLoads(); });
    }
  }
  return {
    /** Keys whose model is waiting for its turn: add one, then `pumpPronto()`. */
    esperando: waiting,
    pumpPronto,
    /** Downloads under way (models and media). */
    enVuelo: (): number => loading,
    soltarCopia: liberacion.soltarCopia,
    /** Free what nobody places any more (after a thing is removed or changes model). */
    revisar: (): void => liberacion.retencion.revisar(),
    fijarReloj: medios.fijarReloj,
    medios,
    desfases: medios.desfases,
  };
}
