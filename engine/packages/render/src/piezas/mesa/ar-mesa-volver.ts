// AR11 — «Recoger»: a small floating 3D button over an activity (fishing, darts…) that hands control back to the table.
//   · Wraps the SesionMesa (AR2) and is itself the JuegoAR `jugar` receives; every hook is forwarded to the session.
//   · The button exists only while an activity runs (`sesion.activa() !== null`), never on the table. It floats in front of the
//     camera, low and to the right (inside the field of view), and follows the head gently by being re-placed every frame.
//   · A press whose ray touches the button is consumed: the activity gets neither the press nor its release, so no cast or throw
//     leaves by accident. The release, if still on the button, calls `sesion.volver()`; it never closes the XR session.
//   · `fin()` (session over, any reason) ends the session container, frees the button's geometry and materials, and calls `alFin`
//     once. Planes, tracking and surface data pass through untouched.
// Reachable without a gesture: `userData.etiqueta` is the spoken name; the page's HTML button calls `sesion.volver()` itself.
import * as THREE from "three/webgpu";
import { ACCION, ACCION_CSS, ACCION_TINTA_CSS, PAPEL } from "../../paleta.ts";
import type { JuegoAR, ManoAR, RayoAR } from "../../ar.ts";
import type { PlanoAR } from "../../ar-planos.ts";
import type { SesionMesa } from "../../ar-sesion-mesa.ts";

/** Where the button floats, in the camera's own space (metres): right, down, in front. */
const POS_CAM = new THREE.Vector3(0.17, -0.15, -0.6);
const RADIO = 0.055;
/** Forgiving for a fingertip or a shaky ray: the touch zone is bigger than the drawn disc. */
const RADIO_TOQUE = 0.08;
/** A hand reaches the button too (Quest QA 2026-12-15: «esta flecha no sé para qué sirve, no puedo interactuar con ella»): an index fingertip, or a
 *  closed controller/hand, within this distance (m) of the disc presses it; it fires once the hand backs off (a press, not a hover). */
const RADIO_DEDO = 0.05;
/** The label under the disc, in words: what the button does. */
const ETIQUETA = (ingles: boolean): string => (ingles ? "Back to the table" : "Volver a la mesa");

export function envolverMesa(sesion: SesionMesa, ingles: boolean, alFin: () => void): JuegoAR {
  const root = new THREE.Group();
  const boton = new THREE.Group();
  boton.name = "recoger";
  boton.visible = false;
  boton.userData.etiqueta = ingles ? "Pick up" : "Recoger";
  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  const pieza = (g: THREE.BufferGeometry, color: number, z: number): THREE.Mesh => {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthTest: false });
    geos.push(g); mats.push(m);
    const o = new THREE.Mesh(g, m);
    o.position.z = z; o.renderOrder = 999;
    boton.add(o);
    return o;
  };
  pieza(new THREE.CircleGeometry(RADIO, 28), ACCION, 0);
  // icon: an arrow pointing down onto a tray (= «put it away»); the words are under it
  const flecha = pieza(new THREE.ConeGeometry(0.014, 0.02, 16), PAPEL, 0.002);
  flecha.rotation.x = Math.PI; flecha.position.y = -0.002;
  pieza(new THREE.BoxGeometry(0.008, 0.02, 0.002), PAPEL, 0.002).position.y = 0.014;
  pieza(new THREE.BoxGeometry(0.04, 0.005, 0.002), PAPEL, 0.002).position.y = -0.022;
  // the words under the icon: a button nobody can read is a button nobody presses
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = ACCION_CSS; g.beginPath(); if (g.roundRect) g.roundRect(2, 2, 252, 60, 16); else g.rect(2, 2, 252, 60); g.fill();
      g.fillStyle = ACCION_TINTA_CSS; g.font = "600 28px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ETIQUETA(ingles), 128, 33, 236);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false });
      const rotulo = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), mat);
      rotulo.position.set(0, -RADIO - 0.03, 0.002); rotulo.renderOrder = 999; rotulo.name = "recoger-rotulo";
      boton.add(rotulo); geos.push(rotulo.geometry); mats.push(mat, { dispose: () => tex.dispose() } as unknown as THREE.Material);
    }
  }
  root.add(sesion.root, boton);

  let vivo = true, tocado = false; // a hand is pressing the button
  const pulsadas = new Set<string>(); // hands whose current press went to the button
  const lado = (r: RayoAR | null): string => r?.lado ?? "none";
  const centro = new THREE.Vector3(), tmp = new THREE.Vector3();

  /** Put the button in front of the camera (root is the identity, so world = root space). */
  const colocar = (cam: THREE.Camera) => {
    cam.updateMatrixWorld();
    boton.position.copy(POS_CAM).applyMatrix4(cam.matrixWorld);
    boton.quaternion.setFromRotationMatrix(cam.matrixWorld);
  };
  const activo = (): boolean => vivo && sesion.activa() !== null;
  const toca = (r: RayoAR | null, cam: THREE.Camera): boolean => {
    if (!r || !activo()) return false;
    colocar(cam);
    centro.copy(boton.position);
    tmp.copy(centro).sub(r.origen);
    const t = tmp.dot(r.dir);
    if (!(t > 0)) return false;
    tmp.addScaledVector(r.dir, -t); // closest approach vector
    return tmp.length() <= RADIO_TOQUE;
  };

  return {
    root, usarPoseLocal: true,
    planos: sesion.planos ? (ps: readonly PlanoAR[]) => { if (vivo) sesion.planos?.(ps); } : undefined,
    superficie(h, cam, sin) { if (vivo) sesion.superficie(h, cam, sin); },
    pulsar(r, cam) {
      if (!vivo) return;
      if (toca(r, cam)) { pulsadas.add(lado(r)); return; }
      sesion.pulsar(r, cam);
    },
    soltar(r, cam) {
      if (!vivo) return;
      const l = lado(r);
      if (pulsadas.delete(l)) {
        if (toca(r, cam)) sesion.volver(); // a release that slid off the button does nothing
        return;
      }
      sesion.soltar(r, cam);
    },
    update(dt, cam) {
      if (!vivo) return;
      boton.visible = activo();
      if (boton.visible) colocar(cam);
      sesion.update(dt, cam);
    },
    mandos(m: ManoAR[], t: number) {
      if (!vivo) return;
      if (activo()) {
        // a hand on the button: the index fingertip (tracked hand) or the closed controller/fist. Press = inside; the act is on the way out.
        const alcance = new THREE.Vector3(); let dentro = false;
        for (const h of m) {
          const punta = h.mano ? (h.dedos?.[1] ?? h.pinza) : alcance.setFromMatrixPosition(h.grip);
          if (!punta || (!h.mano && !h.cerrada)) continue;
          if (punta.distanceTo(boton.position) <= RADIO_DEDO) { dentro = true; break; }
        }
        if (dentro) tocado = true;
        else if (tocado) { tocado = false; sesion.volver(); return; }
      } else tocado = false;
      sesion.mandos?.(m, t);
    },
    fin() {
      if (!vivo) return;
      vivo = false;
      pulsadas.clear();
      try { sesion.fin(); } catch { /* over anyway */ }
      root.remove(sesion.root, boton);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      try { alFin(); } catch { /* the page's hook must not break the end */ }
    },
  };
}
