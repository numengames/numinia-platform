// persona-quieta: what moves on the spot, on top of where the state puts it: a living person (breath, turn, short walk, its clips) and a thing that turns by itself.
import * as THREE from "three/webgpu";
import { debeGirar, radianesDeGiro } from "../giro.ts";
import { FUNDIDO_GESTO_S, GIRO_HACIA_S, GIRO_VUELTA_S, LEJOS_REPOSO_M, caminaPaso, envuelve, faseDe, gestoDe, respiraAhora, gestoDisponible, giraHacia, noto, nuevoReposo, reposoDe, rumboHacia, vaACaminar } from "../vida.ts";
import type { Gesto } from "../vida.ts";
import type { EstadoVida, Slot } from "./ranura.ts";
import type { Thing } from "../index.ts";

const RAD = Math.PI / 180;

export type ContextoPersonaQuieta = {
  camera: THREE.Camera;
  /** In XR the head moves freely: everything counts as in front. */
  enXR: () => boolean;
  /** Where you stand, or null while you are nowhere. */
  yo: () => { x: number; z: number } | null;
  distancia2: (s: Slot) => number;
  /** Put the thing back exactly where its state has it. */
  colocar: (s: Slot) => void;
  llevado: (key: string) => boolean;
  /** The builder holds it. */
  retenido: (key: string, want: Thing) => boolean;
  /** Its clicked hop is running (reaccion.ts owns its position and scale). */
  saltando: (key: string) => boolean;
  /** «reduce motion» is on. */
  quieto: () => boolean;
  verOcultos: () => boolean;
};

// ---- P2: people who live. The group is moved on top of where `want` puts it (as reaccion.ts does), so the state, the ranges and the
// names never see it: breathing and a weight shift (vida.ts), the body turned toward the player who comes near, a short walk when the
// world puts the person somewhere else for you. Nothing here allocates per frame; farther than LEJOS_REPOSO_M (or behind the camera)
// the idle stands still. ----
export const nuevaVida = (t: Thing): EstadoVida => ({ fase: faseDe(t.vida!.id), giro: { yaw: t.ry, vel: 0 }, rep: nuevoReposo(), ca: { dx: 0, dz: 0 }, clip: false, anda: false });

/** The gesture the person does now: a crossfade from the clip that plays to the one for `quiere`; a model without a clip for it keeps what it plays. */
function cambiaGesto(G: NonNullable<EstadoVida["gestos"]>, quiere: Gesto): void {
  const tiene = { reposo: !!G.acciones.reposo, habla: !!G.acciones.habla, camina: !!G.acciones.camina };
  const ahora = gestoDisponible(quiere, tiene, G.actual);
  if (ahora === G.actual) return;
  G.acciones[G.actual]?.fadeOut(FUNDIDO_GESTO_S);
  G.acciones[ahora]!.reset().fadeIn(FUNDIDO_GESTO_S).play();
  G.actual = ahora;
}

export function crearPersonaQuieta(ctx: ContextoPersonaQuieta) {
  const camFwd = new THREE.Vector3();
  /** Is this thing in front of the camera (or are we in XR, where the head moves freely: then yes)? A cheap stand-in for «on screen». */
  const delante = (s: Slot): boolean => ctx.enXR() || !ctx.yo() || ((s.want.x - ctx.camera.position.x) * camFwd.x + (s.want.z - ctx.camera.position.z) * camFwd.z > -3 * Math.max(0.5, s.radio ?? 1));

  // a thing that turns by itself (`gira`, giro.ts): turned on top of where its state puts it, put back exactly there when it stops (far, behind you, «reduce motion»)
  const EJE_GIRO = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const qBaseGiro = new THREE.Quaternion(), qGiro = new THREE.Quaternion(), eBaseGiro = new THREE.Euler();

  return {
    /** Once a frame, before the others: keep where the camera looks. */
    mirar(): void { ctx.camera.getWorldDirection(camFwd); },
    delante,
    /** A thing was (re)placed: keep, start or end its life; a changed place is walked when it asks to and the move is short. */
    vivirPlace(s: Slot, antes: Thing, t: Thing): void {
      if (!t.vida) { if (s.vida) { s.vida = undefined; ctx.colocar(s); } return; }
      const v = (s.vida ??= nuevaVida(t));
      if (t.vida.andando !== undefined) return; // P16: a person on a round is placed again every frame she moves: no walk to add, and her yaw is smoothed in `vivir`, not snapped here
      const mx = antes.x - t.x, mz = antes.z - t.z;
      if (mx === 0 && mz === 0 && antes.y === t.y) return;
      if (t.vida.camina && s.loaded && vaACaminar(Math.hypot(v.ca.dx + mx, v.ca.dz + mz))) { v.ca.dx += mx; v.ca.dz += mz; }
      else { v.ca.dx = 0; v.ca.dz = 0; v.giro.yaw = t.ry; v.giro.vel = 0; } // moved without walking (a sequence, a builder): it is simply there
    },
    /** Turn it for this frame, or put it back when it stops; true while it turns (the page keeps drawing). */
    girarCuadro(k: string, s: Slot, ms: number, reducido: boolean): boolean {
      const w = s.want, suelto = !ctx.llevado(k) && !ctx.retenido(k, w);
      if (suelto && debeGirar({ giro: w.gira, reducido, distancia2: ctx.distancia2(s), delante: delante(s), oculto: !!w.hidden && !ctx.verOcultos() })) {
        eBaseGiro.set(w.rx * RAD, w.ry * RAD, w.rz * RAD, "YXZ"); qBaseGiro.setFromEuler(eBaseGiro);
        qGiro.setFromAxisAngle(EJE_GIRO[w.gira!.eje], radianesDeGiro(w.gira!.vpm, ms));
        s.group.quaternion.copy(qBaseGiro).multiply(qGiro);
        s.girando = true; return true;
      } else if (s.girando) { s.girando = false; if (suelto) ctx.colocar(s); }
      return false;
    },
    /** One living person for one frame; true while the person moves (the page keeps drawing). */
    vivir(k: string, s: Slot, dt: number, ahora: number, d2: number, enVista: boolean): boolean {
      const v = s.vida!, w = s.want, vd = w.vida!;
      if (ctx.llevado(k) || ctx.retenido(k, w) || s.failed) return false;
      const enMarcha = v.ca.dx !== 0 || v.ca.dz !== 0, anda = enMarcha || vd.andando === true; // P16: `andando` = walking her round (the page moves her)
      const yo = ctx.yo();
      const nota = !!yo && noto(d2, vd.mira, vd.atiende);
      const cerca = d2 <= LEJOS_REPOSO_M * LEJOS_REPOSO_M && enVista;
      if (v.gestos) cambiaGesto(v.gestos, gestoDe(vd.atiende, anda)); // its own clips: standing, talking to you, walking
      // where the body points: toward where it is walking, else toward you if you are near (or it is talking to you), else its own yaw
      let objetivo = w.ry, suave = GIRO_VUELTA_S;
      if (anda) { if (enMarcha) objetivo = Math.atan2(-v.ca.dx, -v.ca.dz) * 57.29577951308232; suave = GIRO_HACIA_S; } // on a round, w.ry is the way she is going
      else if (nota && yo) { objetivo = rumboHacia(w.x, w.z, yo.x, yo.z, w.ry); suave = GIRO_HACIA_S; }
      const girando = Math.abs(envuelve(v.giro.yaw - objetivo)) > 0.05 || Math.abs(v.giro.vel) > 0.05;
      const respira = respiraAhora(vd.reposo, v.clip, cerca, ctx.quieto());
      if (!anda && !v.anda && !girando && !respira) return false;
      if (girando || anda) giraHacia(v.giro, objetivo, suave, dt);
      if (anda) caminaPaso(v.ca, dt);
      const caminaba = v.anda; v.anda = anda;
      const r = v.rep;
      if (respira) reposoDe(v.fase, ahora / 1000, r); else { r.alto = 1; r.ancho = 1; r.inclina = 0; r.giro = 0; }
      const g = s.group;
      g.rotation.set(w.rx * RAD, (v.giro.yaw + r.giro) * RAD, (w.rz + r.inclina) * RAD, "YXZ");
      if (!ctx.saltando(k)) {
        g.position.set(w.x + v.ca.dx, w.y + (anda ? 0.015 * Math.abs(Math.sin(ahora * 0.008)) : 0), w.z + v.ca.dz); // a little bounce in the step
        g.scale.set(w.sx * r.ancho, w.sy * r.alto, w.sz * r.ancho);
      }
      const mueve = anda || girando || respira;
      if (caminaba && !anda) g.position.set(w.x, w.y, w.z);
      return mueve;
    },
  };
}
