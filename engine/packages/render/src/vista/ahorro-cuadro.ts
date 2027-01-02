// N12: draw calls for Quest (80). Only while the frame is drawn: what the fog covers completely or a trip's light holds is
// not drawn, and the rest is drawn instanced or merged (lotes.ts). After the frame every object is as it was before it.
import * as THREE from "three/webgpu";
import { lejosDeNiebla, tapadoPorNiebla, esGrupoDeFuncion } from "../dibujo-politica.ts";
import type { createAvatares } from "../avatares.ts";
import type { crearTeletransporte } from "../teletransporte.ts";
import type { crearRotulos } from "./rotulos.ts";
import type { crearInstancias, Cuadro } from "./lotes.ts";
import type { Slot } from "./ranura.ts";

export type ContextoAhorro = {
  scene: THREE.Scene; world: THREE.Group;
  /** The camera that draws now (the headset's in XR). */
  mira: () => THREE.Camera;
  things: Map<string, Slot>; selfMesh: THREE.Mesh; others: Map<number, THREE.Mesh>;
  instancias: ReturnType<typeof crearInstancias>; avs: ReturnType<typeof createAvatares>;
  letreros: ReturnType<typeof crearRotulos>; tele: ReturnType<typeof crearTeletransporte>;
  /** A world's feature group in view: its new pieces link before they show. */
  vigilarGrupo: (c: THREE.Object3D) => void;
};

export function crearAhorroCuadro(ctx: ContextoAhorro) {
  const { scene, world, things, selfMesh, others, instancias, avs, letreros, tele, vigilarGrupo } = ctx;
  const ojo = new THREE.Vector3(), ocultosCuadro: THREE.Object3D[] = [], enLuz = new Set<number | "self">();
  const estrechoX = new Map<number | "self", number>(), estrechoY = new Map<number | "self", number>(), escalados: THREE.Object3D[] = [], escGuardado: number[] = []; // EFX3: the bodies narrowing for a trip this frame (scale put on before the draw, given back after)
  let dibujoUltimo = { lejos: Infinity, niebla: 0, instanciadas: 0, lotes: 0 };
  const esferasFunciones = new WeakMap<THREE.Object3D, { cuadro: number; c: THREE.Vector3 | null; r: number }>(), cajaTmp = new THREE.Box3(), sizeTmp = new THREE.Vector3();
  let cuadroEsferas = 0;
  const ocultar = (o: THREE.Object3D) => { o.visible = false; ocultosCuadro.push(o); };
  const cuadro: Cuadro = { ojo, lejos: 0, ocultar }; // `lejos`: how far the fog lets you see this frame
  const tapa = (o: THREE.Object3D, r: number) => tapadoPorNiebla(o.position.x - ojo.x, o.position.y - ojo.y, o.position.z - ojo.z, r, cuadro.lejos);

  function antes(): void {
    const lejos = (cuadro.lejos = lejosDeNiebla(scene.fog as unknown as Parameters<typeof lejosDeNiebla>[0]));
    ctx.mira().getWorldPosition(ojo);
    let niebla = 0;
    instancias.empezar();
    for (const [k, s] of things) {
      const g = s.group;
      if (!s.loaded || !g.visible || g.parent !== world) continue; // still loading, hidden, or carried in a hand
      if (tapa(g, (s.radio ?? 1) * Math.max(Math.abs(g.scale.x), Math.abs(g.scale.y), Math.abs(g.scale.z)))) { ocultar(g); niebla++; continue; }
      instancias.apuntarCosa(k, s);
    }
    const cosas = instancias.dibujarCosas(cuadro);
    // N16: whoever the light holds is not there (nor slides across while the server moves them)
    enLuz.clear(); estrechoX.clear(); estrechoY.clear();
    tele.paraCada((k, sx, sy, visible) => { if (!visible) enLuz.add(k); else if (k !== "self" && (sx !== 1 || sy !== 1)) { estrechoX.set(k, sx); estrechoY.set(k, sy); } });
    const escalar = (o: THREE.Object3D, sx: number, sy: number, medio: number) => { // a body narrowing to a line: the capsule's origin is its middle, so it also keeps its feet on the ground
      escalados.push(o); escGuardado.push(o.scale.x, o.scale.y, o.scale.z, o.position.y);
      o.scale.set(o.scale.x * sx, o.scale.y * sy, o.scale.z * sx); o.position.y += (sy - 1) * medio;
    };
    if (enLuz.has("self") && selfMesh.visible) ocultar(selfMesh);
    for (const [id, m] of others) {
      if (enLuz.has(id)) { if (m.visible) ocultar(m); continue; }
      const sx = estrechoX.get(id);
      if (sx !== undefined) { // drawn as its own mesh (never baked into the crowd), narrower than the rest
        if (tapa(m, 1)) { ocultar(m); niebla++; } else if (m.layers.mask !== 0) escalar(m, sx, estrechoY.get(id)!, 0.85);
        continue;
      }
      if (m.layers.mask === 0) continue; // wears a VRM (avatares.ts hides the capsule this way)
      if (tapa(m, 1)) { ocultar(m); niebla++; continue; }
      instancias.capsula(id, m);
    }
    const gente = instancias.dibujarCapsulas(cuadro);
    instancias.juntar(cuadro);
    for (const r of avs.raices()) if (r.visible && tapa(r, 2)) { ocultar(r); niebla++; }
    for (const k of enLuz) { const r = avs.raiz(k === "self" ? "yo" : k); if (r?.visible) ocultar(r); }
    for (const [k, sx] of estrechoX) { const r = avs.raiz(k as number); if (r?.visible) escalar(r, sx, estrechoY.get(k)!, 0); }
    for (const r of letreros.tags.values()) if (r.s.visible && tapa(r.s, 3)) { ocultar(r.s); niebla++; }
    // t_43143556: the world's own feature groups (fishing spot, dartboard, effect elements, the Ancestors' pieces) are not
    // things: they never went through the fog cut above, and a Quest looking down a long world drew every one of them
    // (a pond 110 m away cost 6 calls under a fog that ends at 60). Same rule, the group's bounding sphere (re-measured every
    // 60 frames: a rod's line or a dart in flight grows it).
    for (const c of world.children) {
      if (c.visible && esGrupoDeFuncion(c.name)) vigilarGrupo(c);
      if (!c.visible || !esGrupoDeFuncion(c.name)) continue;
      let e = esferasFunciones.get(c);
      if (!e || cuadroEsferas - e.cuadro >= 60) {
        const caja = cajaTmp.setFromObject(c);
        e = { cuadro: cuadroEsferas, c: caja.isEmpty() ? null : caja.getCenter(new THREE.Vector3()), r: caja.isEmpty() ? 0 : caja.getSize(sizeTmp).length() / 2 };
        esferasFunciones.set(c, e);
      }
      if (e.c && tapadoPorNiebla(e.c.x - ojo.x, e.c.y - ojo.y, e.c.z - ojo.z, e.r, lejos)) { ocultar(c); niebla++; }
    }
    cuadroEsferas++;
    instancias.mostrar();
    dibujoUltimo = { lejos, niebla, instanciadas: cosas.instanciadas + gente.instanciadas, lotes: cosas.lotes + gente.lotes };
  }
  function despues(): void {
    for (const o of ocultosCuadro) o.visible = true;
    ocultosCuadro.length = 0;
    for (let i = 0; i < escalados.length; i++) { const o = escalados[i], g = i * 4; o.scale.set(escGuardado[g], escGuardado[g + 1], escGuardado[g + 2]); o.position.y = escGuardado[g + 3]; }
    escalados.length = 0; escGuardado.length = 0;
    instancias.esconder();
  }
  return { antes, despues, ultimo: () => dibujoUltimo };
}
