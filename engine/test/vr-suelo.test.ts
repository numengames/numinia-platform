// The session's floor (packages/render/src/vr-suelo.ts): 0 touches nothing, an offset shifts the reference space, and a
// shifted floor is taken off when the session ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import type * as THREE from "three/webgpu";
import { crearSueloXR } from "../packages/render/src/vr-suelo.ts";

test("VR floor: no call at 0, one offset space when raised, the session's own floor back when released", () => {
  const puestos: unknown[] = [], desplazados: unknown[] = [];
  const base = { getOffsetReferenceSpace: (t: unknown) => { desplazados.push(t); return "shifted"; } };
  const renderer = { xr: { getReferenceSpace: () => base, setReferenceSpace: (s: unknown) => puestos.push(s) } } as unknown as THREE.WebGPURenderer;
  const g = globalThis as { XRRigidTransform?: unknown }, antes = g.XRRigidTransform;
  g.XRRigidTransform = class { p: unknown; constructor(p: unknown) { this.p = p; } };
  try {
    const suelo = crearSueloXR(renderer);
    suelo.aplicar(true, 30); // no floor taken yet
    suelo.tomar();
    suelo.aplicar(true, 0);
    suelo.aplicar(false, 30); // no session
    suelo.soltar();
    assert.deepEqual(puestos, []);
    suelo.tomar();
    suelo.aplicar(true, 30);
    assert.deepEqual(puestos, ["shifted"]);
    assert.equal(desplazados.length, 1);
    suelo.soltar();
    assert.deepEqual(puestos, ["shifted", null]);
    suelo.aplicar(true, 30); // released: nothing to shift
    assert.deepEqual(puestos, ["shifted", null]);
  } finally { g.XRRigidTransform = antes; }
});
