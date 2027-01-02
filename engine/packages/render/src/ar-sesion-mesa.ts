// AR2 — one AR session, many activities. The table (the general entry in a world that enables it) is the JuegoAR that `jugar` receives
// ONCE; it hands control to an activity (fishing, darts…) and gets it back, so changing game never asks the browser for a second XR
// session and never needs a second tap. This container is a JuegoAR itself and forwards every hook to whoever holds control:
//   · the table sleeps while an activity runs (no frames, root hidden); the activity is mounted in this container's root and removed,
//     with `fin()`, the moment it hands control back (`volver`) or another one takes over (`delegar`). One activity per `delegar`: it is
//     born fresh and dies once.
//   · the last surface under the gaze is replayed to whoever takes over, so nobody waits a frame for it.
//   · releases are filtered: a release goes only to the owner that got its press. The press that picked a thing up on the table must not
//     reach the activity as a stray release (it would fire a throw); a press owned by a leaving party is cancelled with `soltar(null)`
//     (a release with no ray = «cancelled, do not act»). A duplicate release is dropped.
//   · an activity that throws is ended and the table takes over again; the session survives.
// No dependencies besides three and the JuegoAR type; it never starts, requests or ends a session (ar.ts owns that).
import * as THREE from "three/webgpu";
import type { PlanoAR } from "./ar-planos.ts";
import type { JuegoAR, ManoAR, RayoAR } from "./ar.ts";

export type SesionMesaOpts = {
  /** Every change of who holds control: the activity's id, or null when the table has it again (also when the session ends). */
  alCambiar?: (id: string | null) => void;
};
export type SesionMesa = JuegoAR & {
  /** Give control to an activity (it replaces the current one). False if the session is over. Callable from a hook, a key or an agent. */
  delegar(id: string, actividad: JuegoAR): boolean;
  /** Take control back to the table. False if the table already had it. */
  volver(): boolean;
  /** The id of the activity holding control, or null (the table). */
  activa(): string | null;
};

export function crearSesionMesa(mesa: JuegoAR, opts: SesionMesaOpts = {}): SesionMesa {
  const root = new THREE.Group();
  root.add(mesa.root);
  let id: string | null = null;
  let act: JuegoAR | null = null;
  let vivo = true;
  // who got the press of each hand ("none" when unknown)
  const pulsadas = new Map<string, JuegoAR>();
  // the last surface, copied (the caller reuses its matrix)
  let hit: THREE.Matrix4 | null = null, hitCam: THREE.Camera | null = null, hitSin = false;
  let camara: THREE.Camera | null = null; // the last camera any hook gave (to cancel presses)
  const ladoDe = (r: RayoAR | null): string => r?.lado ?? "none";
  const quien = (): JuegoAR => act ?? mesa;
  const avisar = (v: string | null) => { try { opts.alCambiar?.(v); } catch { /* the page's hook must not break the session */ } };

  let planos: readonly PlanoAR[] | null = null;
  const reenviarSuperficie = (j: JuegoAR) => {
    if (planos) j.planos?.(planos);
    if (hitCam) j.superficie(hit ? hit.clone() : null, hitCam, hitSin);
  };

  /** Cancel the presses a leaving party still owns (never the release being dispatched: it is already removed). */
  const cancelar = (j: JuegoAR, cam: THREE.Camera | null) => {
    for (const [lado, dueno] of [...pulsadas]) {
      if (dueno !== j) continue;
      pulsadas.delete(lado);
      if (cam) { try { j.soltar(null, cam); } catch { /* it is leaving anyway */ } }
    }
  };
  const retirar = () => {
    const j = act!;
    act = null; id = null; // first: a re-entrant volver()/delegar() from its own fin sees the table
    cancelar(j, camara);
    root.remove(j.root);
    try { j.fin(); } catch { /* it is over */ }
  };

  function delegar(nuevoId: string, actividad: JuegoAR): boolean {
    if (!vivo) return false;
    if (act) retirar(); else cancelar(mesa, camara);
    if (!vivo) return false; // the old activity's fin ended the session
    mesa.root.visible = false;
    act = actividad; id = nuevoId;
    root.add(actividad.root);
    seguro(actividad, () => reenviarSuperficie(actividad));
    if (act !== actividad) return false;
    avisar(nuevoId);
    return true;
  }
  function volver(): boolean {
    if (!act) return false;
    retirar();
    mesa.root.visible = true;
    reenviarSuperficie(mesa);
    avisar(null);
    return true;
  }
  /** Run an activity hook; if it throws, the activity is over and the table has control again. */
  const seguro = (j: JuegoAR, f: () => void) => {
    if (j === mesa) { f(); return; }
    try { f(); } catch { if (act === j) volver(); }
  };

  return {
    root,
    delegar, volver,
    activa: () => id,
    planos: mesa.planos ? (ps) => {
      if (!vivo) return;
      planos = ps;
      const j = quien(); seguro(j, () => j.planos?.(ps));
    } : undefined,
    superficie(h, cam, sin) {
      if (!vivo) return;
      camara = cam; hit = h ? (hit ?? new THREE.Matrix4()).copy(h) : null; hitCam = cam; hitSin = sin;
      const j = quien(); seguro(j, () => j.superficie(h, cam, sin));
    },
    pulsar(r, cam) {
      if (!vivo) return;
      camara = cam;
      const j = quien(); pulsadas.set(ladoDe(r), j);
      seguro(j, () => j.pulsar(r, cam));
    },
    soltar(r, cam) {
      if (!vivo) return;
      const lado = ladoDe(r), dueno = pulsadas.get(lado);
      pulsadas.delete(lado); // before the hook: it may delegate from inside its own release
      if (!dueno || dueno !== quien()) return; // no press, or the press went to somebody who no longer has control
      seguro(dueno, () => dueno.soltar(r, cam));
    },
    update(dt, cam) {
      if (!vivo) return;
      const j = quien(); seguro(j, () => j.update(dt, cam));
    },
    mandos(m: ManoAR[], t: number) {
      if (!vivo) return;
      const j = quien(); seguro(j, () => j.mandos?.(m, t));
    },
    fin() {
      if (!vivo) return;
      const habia = act !== null;
      vivo = false;
      if (act) retirar();
      planos = null;
      pulsadas.clear();
      root.remove(mesa.root);
      try { mesa.fin(); } catch { /* over */ }
      hit = null; hitCam = null; camara = null;
      if (habia) avisar(null);
    },
  };
}
