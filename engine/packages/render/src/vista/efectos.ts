// The short-lived drawings any feature may ask of the view: the dash's trail, thrown things, hit marks, view shake and
// explosions. Each one's code is a chunk of its own, loaded by the first request; nothing runs while none is alive.
import * as THREE from "three/webgpu";
import type { createAvatares } from "../avatares.ts";
import type { Nivel as NivelCalidad } from "../calidad.ts";
import type { Efectos3D } from "../efectos.ts";
import type { Explosiones3D } from "../explosion.ts";
import type { SitioExplosion } from "../explosion-politica.ts";
import type { FuerzaGolpe, TamanoSacudida } from "../efectos-politica.ts";
import type { Lanzados } from "../lanzado.ts";
import type { Estela } from "../estela.ts";

export type ContextoEfectos = {
  world: THREE.Group; camera: THREE.PerspectiveCamera;
  /** The camera that draws now (the headset's in XR). */
  mira: () => THREE.Camera;
  enXR: () => boolean; quieto: () => boolean; destellos?: () => boolean; nivel: () => NivelCalidad;
  yo: () => { x: number; z: number; y?: number } | null;
  avs: Pick<ReturnType<typeof createAvatares>, "mano">;
};

export function crearEfectosVista(ctx: ContextoEfectos) {
  // the dash's trail: its code arrives with the first dash (not before the first frame); nothing alive = nothing runs
  let estelaV: Estela | null = null, estelaCarga: Promise<void> | null = null;
  const manoScratch = new THREE.Vector3();
  let lanzadosV: Lanzados | null = null, lanzadosCarga: Promise<void> | null = null;
  const lanzados: Lanzados = {
    poner(t, ahora) {
      if (lanzadosV) { lanzadosV.poner(t, ahora); return; }
      lanzadosCarga ??= import("../lanzado.ts").then(({ crearLanzados }) => { lanzadosV = crearLanzados({ world: ctx.world, mano: (q, out) => { const v = ctx.avs.mano(q, "derecha", manoScratch); if (!v) return false; out.x = v.x; out.y = v.y; out.z = v.z; return true; } }); });
      void lanzadosCarga.then(() => lanzadosV?.poner(t, ahora));
    },
    actualizar: (ahora) => lanzadosV?.actualizar(ahora) ?? false,
    cuantos: () => lanzadosV?.cuantos() ?? 0,
    salida: () => lanzadosV?.salida() ?? null,
  };
  const estela: Estela = {
    poner(e, ahora) {
      if (estelaV) { estelaV.poner(e, ahora); return; }
      estelaCarga ??= import("../estela.ts").then(({ crearEstela }) => { estelaV = crearEstela({ world: ctx.world }); });
      void estelaCarga.then(() => estelaV?.poner(e, ahora));
    },
    actualizar: (ahora) => estelaV?.actualizar(ahora) ?? false,
    cuantas: () => estelaV?.cuantas() ?? 0,
  };
  // EFX2: the hit mark and the view shake any feature may ask for (`view.efectos`). The drawing code arrives with the first request (or
  // `precargar`, which a fight calls when it first hears of fighting); a request made before that plays from the instant it was asked.
  // Both obey «reduce motion» and the headset HERE, so a feature cannot forget to: no shake in either; the mark only fades with it on.
  let efectosV: Efectos3D | null = null, efectosCarga: Promise<void> | null = null;
  const efectosCargar = (): Promise<void> => (efectosCarga ??= import("../efectos.ts").then(({ crearEfectos }) => {
    efectosV = crearEfectos({ world: ctx.world, camera: ctx.camera, mira: ctx.mira, reducido: () => ctx.quieto(), enXR: ctx.enXR });
  }).catch((e) => { console.warn(`[efectos] no se pudo cargar: ${(e as Error)?.message ?? e}`); efectosCarga = null; }));
  const efectos = {
    precargar(): void { void efectosCargar(); },
    sacudir(tam: TamanoSacudida): void {
      if (ctx.enXR() || ctx.quieto()) return;     // never loads the code for nothing
      const desde = performance.now();
      if (efectosV) { efectosV.sacudir(tam, desde); return; }
      void efectosCargar().then(() => efectosV?.sacudir(tam, desde));
    },
    marcaGolpe(p: { x: number; y: number; z: number }, fuerza: FuerzaGolpe = "normal"): void {
      const desde = performance.now();
      if (efectosV) { efectosV.marcaGolpe(p, fuerza, desde); return; }
      const q = { x: p.x, y: p.y, z: p.z };
      void efectosCargar().then(() => efectosV?.marcaGolpe(q, fuerza, desde));
    },
    actualizar: (ahora: number): boolean => efectosV?.actualizar(ahora) ?? false,
    aplicarCamara: (ahora: number): void => efectosV?.aplicarCamara(ahora),
    ocupado: (): boolean => efectosV?.ocupado() ?? false,
  };
  // EFX4: an explosion in four beats at a world point (`view.efectos.explosion`). Its drawing code is a chunk of its own, loaded by the first
  // explosion (not in the first load); nothing runs once the last one is gone. It shakes THIS view only if this person is near, through
  // EFX2's one shake path above, so «reduce motion» and the headset refuse the shake here as well.
  let explosionesV: Explosiones3D | null = null, explosionesCarga: Promise<void> | null = null;
  const yoExplosion = { x: 0, y: 0, z: 0 };
  const explosionesCargar = (): Promise<void> => (explosionesCarga ??= import("../explosion.ts").then(({ crearExplosiones }) => {
    explosionesV = crearExplosiones({ world: ctx.world, mira: ctx.mira, reducido: () => ctx.quieto(), destellos: ctx.destellos, enXR: ctx.enXR, nivel: ctx.nivel,
      yo: () => { const p = ctx.yo(); return p ? (yoExplosion.x = p.x, yoExplosion.y = p.y ?? 0, yoExplosion.z = p.z, yoExplosion) : null; }, sacudir: (tam) => efectos.sacudir(tam) });
  }).catch((e) => { console.warn(`[explosion] no se pudo cargar: ${(e as Error)?.message ?? e}`); explosionesCarga = null; }));
  const explosiones = {
    pedir(p: { x: number; y: number; z: number }, sitio?: SitioExplosion, tamano?: number): void {
      if (!(p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) return;
      const desde = performance.now();
      if (explosionesV) { explosionesV.explosion(p, sitio, tamano, desde); return; }
      const q = { x: p.x, y: p.y, z: p.z };
      void explosionesCargar().then(() => explosionesV?.explosion(q, sitio, tamano, desde));
    },
    actualizar: (ahora: number): boolean => explosionesV?.actualizar(ahora) ?? false,
    ocupado: (): boolean => explosionesV?.ocupado() ?? false,
  };
  /** For checks: is the effects code loaded, marks alive, marks built (the pool), the shake playing; EFX4: the explosions (code loaded, alive, built). */
  const estadoEfectos = (): { cargado: boolean; marcas: number; construidas: number; sacudida: string | null; explosiones: { cargado: boolean; vivas: number; construidas: number } } => ({ cargado: efectosV !== null, marcas: efectosV?.marcasVivas() ?? 0, construidas: efectosV?.marcasConstruidas() ?? 0, sacudida: efectosV?.sacudidaActual() ?? null,
        explosiones: { cargado: explosionesV !== null, vivas: explosionesV?.vivas() ?? 0, construidas: explosionesV?.construidas() ?? 0 } });
  return { lanzados, estela, efectos, explosiones, estado: estadoEfectos };
}
