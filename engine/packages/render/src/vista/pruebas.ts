// What the checks and the test page read from the view: counters and «what is drawn now». Read only: nothing here draws.
import * as THREE from "three/webgpu";
import { CAPSULA_MEDIA_ALTURA_M } from "../cabeza-placa.ts";
import { interior } from "../nodos-tipos.ts";
import type { createAvatares } from "../avatares.ts";
import type { createNombres } from "../nombres.ts";
import type { createAros } from "../aros.ts";
import type { createOjosIA } from "../ojos-ia.ts";
import type { createOrbesIA } from "../orbe-ia.ts";
import type { createBurbujas } from "../burbujas.ts";
import type { createPompas } from "../pompas.ts";
import type { crearNumeros } from "../numeros.ts";
import type { crearPuestos } from "../puestos.ts";
import type { crearPrecompilador } from "../precompilar.ts";
import type { contarCompiles } from "../compilaciones.ts";
import type { crearVigilanteClaves } from "../claves-escena.ts";
import type { crearSalidaDeTono } from "../salida-tono.ts";
import type { vistaTelas } from "../telas-vista.ts";
import type { Lanzados } from "../lanzado.ts";
import type { Estela } from "../estela.ts";
import type { crearEfectosVista } from "./efectos.ts";
import type { crearInstancias } from "./lotes.ts";
import type { crearAhorroCuadro } from "./ahorro-cuadro.ts";
import type { Slot } from "./ranura.ts";
import type { Llevar } from "../index.ts";

type Target = number | "self";
export type ContextoPruebas = {
  scene: THREE.Scene; renderer: THREE.WebGPURenderer;
  things: Map<string, Slot>; reacciones: Map<string, number>; llevados: Map<string, Llevar>;
  labels: Map<Target, { texto: string }>; meshOf: (t: Target) => THREE.Mesh | undefined;
  efectosEstado: ReturnType<typeof crearEfectosVista>["estado"];
  lanzados: Lanzados; estela: Estela; numeros: ReturnType<typeof crearNumeros>;
  telas: ReturnType<typeof vistaTelas>; puestos: ReturnType<typeof crearPuestos>;
  precompilar: ReturnType<typeof crearPrecompilador>; compiles: ReturnType<typeof contarCompiles>;
  vigilanteClaves: ReturnType<typeof crearVigilanteClaves>; salidaDeTono: ReturnType<typeof crearSalidaDeTono>;
  avs: ReturnType<typeof createAvatares>; nombres: ReturnType<typeof createNombres>;
  aros: ReturnType<typeof createAros>; ojosIA: ReturnType<typeof createOjosIA>; orbesIA: ReturnType<typeof createOrbesIA>;
  burbujas: ReturnType<typeof createBurbujas>; pompas: ReturnType<typeof createPompas>;
  instancias: ReturnType<typeof crearInstancias>; ahorro: ReturnType<typeof crearAhorroCuadro>;
  vrCalentado: () => boolean; veloVR: () => { activo: boolean; ultimo: { ms: number; agotado: boolean } | null };
  lucesAvisadas: () => number; programas: () => number;
};

export function crearContadores(ctx: ContextoPruebas) {
  return {
    /** For checks: is the effects code loaded, marks alive, marks built (the pool), the shake playing; EFX4: the explosions (code loaded, alive, built). */
    efectosEstado: ctx.efectosEstado,
    /** For checks: floating numbers alive now. */
    numeros(): number { return ctx.numeros.cuantos(); },
    /** For checks: thrown things in flight now. */
    lanzados(): number { return ctx.lanzados.cuantos(); },
    /** For checks: where the last thrown thing left from, and whether that was the thrower's hand (LAN3). */
    lanzadoSalida: () => ctx.lanzados.salida(),
    /** For checks: dash trails alive now. */
    estelas(): number { return ctx.estela.cuantas(); },
    /** TEX1, for checks and the budget: the fabrics resident on this page (names, textures, video memory in bytes, meshes dressed). */
    telas: () => ctx.telas.estado(),
    /** For checks: where a placed thing is drawn right now (position and scale), or null. */
    dibujadoDe(key: string): { x: number; y: number; z: number; sx: number; sy: number } | null { const g = ctx.things.get(key)?.group; return g ? { x: g.position.x, y: g.position.y, z: g.position.z, sx: g.scale.x, sy: g.scale.y } : null; },
    /** For checks: the things hopping right now. */
    reaccionando(): string[] { return [...ctx.reacciones.keys()]; },
    /** For checks (P2): how a living person is drawn right now — its yaw (degrees), the idle's scale and lean, and how far it still has to walk. */
    vivoDe(key: string): { yaw: number; alto: number; inclina: number; camina: number; clip: boolean } | null { const v = ctx.things.get(key)?.vida; return v ? { yaw: v.giro.yaw, alto: v.rep.alto, inclina: v.rep.inclina, camina: Math.hypot(v.ca.dx, v.ca.dz), clip: v.clip } : null; },
    /** H1: things placed, how many have their model drawn, and how many failed to load (for checks). `~` keys = the page's previews, not counted. */
    objects(): { placed: number; loaded: number; failed: number } {
      let placed = 0, loaded = 0, failed = 0;
      for (const [k, s] of ctx.things) { if (k.startsWith("~")) continue; placed++; if (s.loaded) loaded++; if (s.failed) failed++; }
      return { placed, loaded, failed };
    },
    /** B3: how the world's models got their shaders ready before showing (precompilar.ts): prepared, batches, failures,
     * shown without waiting (ESPERA_MAX_MS), in the queue, ms per batch, and whether this GPU links in parallel. */
    shaders() { return ctx.precompilar.estado(); },
    /** t_159e18d2: has the VR warm-up finished (the programs a headset session draws were linked while hidden)? false where no VR exists. */
    vrCalentado(): boolean { return ctx.vrCalentado(); },
    /** t_159e18d2: the entry veil — `activo` while it is up, `ultimo` how long the last one took (ms) and whether it hit VELO_MAX_MS instead of finishing. */
    veloVR() { return ctx.veloVR(); },
    /** t_159e18d2: shader pipelines linked inside a drawn frame instead of through compileAsync (compilaciones.ts): `tardias` counts those after
     * the loading screen came down (must stay 0 while walking), with the last few named in `recientes`. */
    compiles() { const luces: string[] = []; ctx.scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) luces.push(`${o.name || o.type}${(o as THREE.Light).intensity ? "" : ":0"}`); }); return { ...ctx.compiles.estado(), lucesAvisadas: ctx.lucesAvisadas(), luces, claves: ctx.vigilanteClaves.estado() }; },
    /** H12c: the output passes (tone curves) linked ahead of a change. */
    salidasPreparadas() { return ctx.salidaDeTono.estado(); },
    /** J10: what you carry and where (for checks). */
    llevando(): Record<string, Llevar> { return Object.fromEntries(ctx.llevados); },
    /** N18 (for checks): who wears what, loaded, drawn this frame, and at what height. */
    puestos(): ReturnType<ContextoPruebas["puestos"]["estado"]> { return ctx.puestos.estado(); },
    /** Who has a label right now (for checks). */
    labels(): Target[] { return [...ctx.labels.keys()]; },
    /** The text of the label that is up over `t` now (tests and the QA probes), or null. */
    labelText(t: Target): string | null { return ctx.labels.get(t)?.texto ?? null; },
    /** J1: VRM avatars (for checks): files loaded, clips, who wears which avatar and which clip plays. */
    avatares(): ReturnType<ContextoPruebas["avs"]["stats"]> { return ctx.avs.stats(); },
    /** A4: the baked far crowd (for checks): is it on, how many people are drawn baked, and the state/cost of the bake. */
    multitud(): { activa: boolean; horneados: number; estado: string; dibujados: number; capacidad: number; cargaMs: number; horneadoMs: number; bytes: number; triangulos: number } {
      return ctx.instancias.multitud();
    },
    /** J3: names and bubbles the page holds, and whether each is drawn now (for checks). */
    nameTags() { return ctx.nombres.nameTags(); },
    /** J1b, for checks: world y of the top of the head under the names (the VRM's head, or the capsule's top), or null when nobody is drawn for `t`. */
    cabezaDe(t: Target): number | null { const m = ctx.meshOf(t); if (!m) return null; const c = ctx.avs.cabeza(t === "self" ? "yo" : t, new THREE.Vector3()); return c ? c.y : m.position.y + CAPSULA_MEDIA_ALTURA_M; },
    /** t_466efdb8 (for checks): who thinks, how many orbs are drawn, that they share one mesh. */
    orbesIA() { return ctx.orbesIA.lista(); },
    /** ia-visible S5 (for checks): who has a ring, whether it is drawn, and how much the rings share (one geometry, one material per state). */
    aros() { return { lista: ctx.aros.lista(), ...ctx.aros.compartidos() }; },
    /** t_5096d6f4 (for checks): who has eyes (colour and shape), whether they are drawn, and how much the eyes share (one geometry per shape, one material per colour). */
    ojosIA() { return { lista: ctx.ojosIA.lista(), ...ctx.ojosIA.compartidos() }; },
    /** ia-llamar S9 (for checks): who has a bubble (shape, radius, visibility, drawn or not, level) and how much the bubbles share. */
    burbujas() { return { lista: ctx.burbujas.lista(), ...ctx.burbujas.compartidos() }; },
    bubbles() { return ctx.nombres.bubbles(); },
    /** For checks: which of its own clips a living thing plays now (reposo / habla / camina), or null (no clips, not loaded). */
    gestoDe(k: string): string | null { return ctx.things.get(k)?.vida?.gestos?.actual ?? null; },
    /** condiciones/c5 (for checks): who has a bubble, whether it is drawn, who is bursting, and how much the bubbles share. */
    pompas() { return { lista: ctx.pompas.lista(), ...ctx.pompas.compartidos() }; },
    /** What the last draw cost: draw calls and triangles (three's own counters; no screen needed). */
    lastFrame(): { calls: number; triangles: number } {
      const r = interior(ctx.renderer).info.render;
      return { calls: r.drawCalls, triangles: r.triangles };
    },
    /** N12 (for checks): the last frame — from which distance the fog covers everything (m; Infinity = no fog), how
     * many things/people/names it hid, how many copies were drawn instanced and in how many lotes; `mallas` = the
     * instanced meshes those cost (≈ draw calls), `escrituras` = matrix uploads since the start (still = no uploads). */
    dibujo(): { lejos: number; niebla: number; instanciadas: number; lotes: number; mallas: number; escrituras: number } {
      const e = ctx.instancias.estado();
      return { ...ctx.ahorro.ultimo(), mallas: e.mallas, escrituras: e.escrituras };
    },
    /** B4 (for checks): live shader programs as three counts them. */
    programas(): number { return ctx.programas(); },
  };
}
