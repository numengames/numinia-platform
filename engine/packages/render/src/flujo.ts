// flujo: data and electricity running over a surface, on structures and clothing alike. A model marks a material with the custom property
// `flujo` (glTF material extras; rules: flujo-politica.ts) and only that material is replaced, by a node twin of itself that adds the pattern to
// its emission. No texture, no extra draw call, no per-mesh state: one clock uniform per model. Loaded with the first marked model
// (flujo-marca.ts). The model's loader frees the twin and its maps like any material of the model.
import * as THREE from "three/webgpu";
import { abs, float, fract, materialEmissive, positionGeometry, sin, smoothstep, uniform } from "three/tsl";
import { DETALLE, PERIODO_S, TOPE_POR_MODELO, leerFlujo, type Flujo } from "./flujo-politica.ts";
import type { EntornoFlujo as Entorno } from "./flujo-marca.ts";

/** Hold the last rendered phase during reduced motion or tier D. Skip elapsed pause time on resume. */
export function crearRelojFlujo(e: Entorno) {
  let previous = 0, elapsed = 0, paused = false;
  return (ms: number): number => {
    const stop = e.reducido() || !DETALLE[e.nivel()].animado;
    if (!stop && !paused) elapsed = (elapsed + ms - previous) % (PERIODO_S * 1000);
    previous = ms;
    paused = stop;
    return elapsed / 1000;
  };
}

/** Initial phase of a newly loaded model. */
export const relojFlujo = (e: Entorno, ms: number): number => crearRelojFlujo(e)(ms);

/** A flowing twin also offers itself over another material (the fabric a thing is dressed in, telas.ts): that material's look, this pattern. */
export type Fluyente = THREE.Material & { sobre?: (base: THREE.Material) => THREE.Material };

const LIT: Record<string, new () => THREE.NodeMaterial> = {
  MeshStandardMaterial: THREE.MeshStandardNodeMaterial, MeshPhysicalMaterial: THREE.MeshPhysicalNodeMaterial,
  MeshLambertMaterial: THREE.MeshLambertNodeMaterial, MeshPhongMaterial: THREE.MeshPhongNodeMaterial,
};

function gemelo(Clase: new () => THREE.NodeMaterial, viejo: THREE.Material, f: Flujo, fino: boolean, reloj: THREE.UniformNode<"float", number>): THREE.Material {
  const n = new Clase();
  n.copy(viejo as THREE.NodeMaterial);
  // model space before skinning: the pattern stays on the cloth while the body moves
  const p = positionGeometry, largo = p[f.eje], ancho = f.eje === "x" ? p.y.add(p.z) : f.eje === "y" ? p.x.add(p.z) : p.x.add(p.y);
  const paso = uniform(f.paso), phase = largo.div(paso);
  const avance = f.hz === 0 ? phase : phase.sub(reloj.mul(uniform(f.hz)));
  let brillo;
  if (f.tipo === "datos") { // packets in lanes
    const fase = fract(avance), carril = abs(fract(ancho.div(paso).mul(5)).sub(0.5));
    brillo = smoothstep(0.55, 0.65, fase).mul(float(1).sub(smoothstep(0.9, 1, fase))).mul(float(1).sub(smoothstep(0.2, 0.35, carril)));
  } else { // thin jagged arcs, without flicker
    let torcido = sin(ancho.div(paso).mul(23).add(largo.div(paso).mul(19))).mul(0.12);
    if (fino) torcido = torcido.add(sin(ancho.div(paso).mul(41)).mul(0.06));
    const d = float(1).sub(abs(fract(avance.add(torcido)).sub(0.5)).mul(2));
    brillo = d.mul(d).mul(d).mul(d).mul(d).mul(d);
  }
  (n as THREE.MeshStandardNodeMaterial).emissiveNode = materialEmissive.add(uniform(new THREE.Color(f.color)).mul(brillo.mul(uniform(f.intensidad))));
  return n;
}

/** Give the twin `n` its `sobre`: one material per base, never touching the base (others wear it too). It is freed when the base or
 * the model is, whichever goes first. */
function conSobre(n: Fluyente, f: Flujo, fino: boolean, reloj: THREE.UniformNode<"float", number>): Fluyente {
  const hechos = new Map<THREE.Material, { mat: THREE.Material; soltar: () => void }>();
  n.sobre = (base) => {
    const ya = hechos.get(base), Clase = LIT[base.type];
    if (ya) return ya.mat;
    if (!Clase) return base;
    const mat = gemelo(Clase, base, f, fino, reloj);
    mat.userData.flujo = n.userData.flujo;
    delete mat.userData.junta; // merged in world space (juntos.ts) the pattern would no longer run in the mesh's own axes
    const soltar = (): void => { base.removeEventListener("dispose", soltar); hechos.delete(base); mat.dispose(); };
    base.addEventListener("dispose", soltar);
    hechos.set(base, { mat, soltar });
    return mat;
  };
  n.addEventListener("dispose", () => { for (const h of [...hechos.values()]) h.soltar(); });
  return n;
}

/** Replace, in `raiz`, each lit material marked with a valid `flujo` (up to the tier's cap) by its flowing twin. Everything else is untouched. */
export function vestirFlujo(raiz: THREE.Object3D, e: Entorno): number {
  const nivel = e.nivel(), hechos = new Map<THREE.Material, THREE.Material>();
  const sample = crearRelojFlujo(e);
  const reloj = uniform(0).onRenderUpdate(() => sample(performance.now()));
  let n = 0;
  const cambiar = (viejo: THREE.Material): THREE.Material => {
    let nuevo = hechos.get(viejo);
    if (!nuevo) {
      const f = leerFlujo(viejo.userData.flujo), Clase = LIT[viejo.type];
      nuevo = f && f.intensidad > 0 && Clase && n < TOPE_POR_MODELO[nivel] ? (n++, conSobre(gemelo(Clase, viejo, f, DETALLE[nivel].fino, reloj), f, DETALLE[nivel].fino, reloj)) : viejo;
      hechos.set(viejo, nuevo);
      if (nuevo !== viejo) viejo.dispose(); // its textures live on in the twin
    }
    return nuevo;
  };
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(cambiar) : cambiar(m.material);
  });
  return n;
}
