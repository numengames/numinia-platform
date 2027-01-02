// J19: the floor correction (vr-altura.ts) put on the session's reference space, and taken off when the session ends.
import type * as THREE from "three/webgpu";
import { transformDeOffset } from "./vr-altura.ts";

export function crearSueloXR(renderer: THREE.WebGPURenderer) {
  let espacioBase: unknown = null, espacioCorregido = false;
  const ponerEspacio = (s: unknown): void => { (renderer.xr as unknown as { setReferenceSpace?: (s: unknown) => void }).setReferenceSpace?.(s); };
  return {
    /** A session has just been handed to three: remember its own floor. */
    tomar(): void { espacioBase = renderer.xr.getReferenceSpace?.() ?? null; espacioCorregido = false; },
    /** Eyes and hands move together. 0 with nothing applied = no call at all. */
    aplicar(haySesion: boolean, alturaPieCm: number): void {
      if (!haySesion || !espacioBase) return;
      const t = transformDeOffset(alturaPieCm);
      if (!t && !espacioCorregido) return; // today's path
      try {
        const base = espacioBase as { getOffsetReferenceSpace?: (t: unknown) => unknown };
        const nuevo = t && base.getOffsetReferenceSpace ? base.getOffsetReferenceSpace(new (globalThis as unknown as { XRRigidTransform: new (p: unknown) => unknown }).XRRigidTransform({ x: 0, y: t.y, z: 0 })) : null;
        if (t && !nuevo) return; // a browser without offset spaces: the setting does nothing, nothing breaks
        ponerEspacio(nuevo); // null: back to the session's own floor
        espacioCorregido = !!nuevo;
      } catch { /* best effort: the view keeps the floor it had */ }
    },
    /** The session is over: a shifted floor must not outlive it. */
    soltar(): void {
      if (espacioCorregido) { try { ponerEspacio(null); } catch { /* the session is over */ } }
      espacioBase = null; espacioCorregido = false;
    },
  };
}
