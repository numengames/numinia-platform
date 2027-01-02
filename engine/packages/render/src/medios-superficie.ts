// medios-superficie: where a video screen's picture is drawn when it is not the plain flat plane: a cylindrical curve, or
// one UV mesh of a 3D object. Same video texture as the flat screen, nothing copied; only the geometry (curve) or one
// mesh's material (object) changes, and both are given back when the surface changes. A web page (iframe) cannot be bent:
// medios.ts draws the screen flat while one covers it.
import * as THREE from "three/webgpu";
import { float, step, texture, uniform, uv, vec2 } from "three/tsl";

/** `curva`: `arco` in degrees, −180…180; positive = concave seen from the front, 0 = flat. The arc's length is the flat
 *  width. `malla`: the one mesh called `malla` under `raiz` (glTF UVs: v = 0 at the top of the picture). */
export type Superficie = { forma: "plana" } | { forma: "curva"; arco: number } | { forma: "malla"; raiz: THREE.Object3D; malla: string };
export type ResultadoSuperficie = { ok: true } | { ok: false; error: string };
/** What to show now: the file or the live share. `imagen` = width / height of the picture, 0 = not known yet (black). */
export type FuenteSuperficie = { tex: THREE.Texture; imagen: number };

const ARCO_MAX = 180, SEGMENTOS = 48;

/** Scale (within the screen's own plane) of a picture of proportion `imagen` on a screen of proportion `pantalla`: the whole
 * picture, never stretched, bars on the two sides left over. */
export function encajeEnPantalla(imagen: number, pantalla: number): { x: number; y: number } {
  if (!(imagen > 0 && pantalla > 0)) return { x: 1, y: 1 };
  return imagen > pantalla ? { x: 1, y: pantalla / imagen } : { x: imagen / pantalla, y: 1 };
}

/** A cylindrical band in the unit space of the flat screen (arc length 1, height 1), with a face for each side, each one
 * reading the right way round. `arco` in degrees, not 0. Depth needs the same scale as the width to stay a circle. */
export function geometriaCurva(arco: number): THREE.BufferGeometry {
  const a = (Math.abs(arco) * Math.PI) / 180, signo = Math.sign(arco);
  const pos: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (const dorso of [false, true]) {
    const base = pos.length / 3;
    for (let i = 0; i <= SEGMENTOS; i++) {
      const u = i / SEGMENTOS, t = (u - 0.5) * a, x = Math.sin(t) / a, z = (signo * (1 - Math.cos(t))) / a;
      pos.push(x, -0.5, z, x, 0.5, z);
      uvs.push(dorso ? 1 - u : u, 0, dorso ? 1 - u : u, 1);
    }
    for (let i = 0; i < SEGMENTOS; i++) {
      const p = base + i * 2;
      if (dorso) indices.push(p, p + 1, p + 2, p + 2, p + 1, p + 3);
      else indices.push(p, p + 2, p + 1, p + 2, p + 3, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

const esMalla = (o: THREE.Object3D): o is THREE.Mesh => {
  const m = o as THREE.Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean };
  return !!m.isMesh && !m.isInstancedMesh && !m.isBatchedMesh; // a shared draw would paint every copy
};
const conUV = (m: THREE.Mesh) => !!m.geometry.attributes.uv && !!m.geometry.attributes.position;

/** Names an editor may offer for `{ forma: "malla" }`: named, unique, not instanced, with UVs that cover some area. */
export function mallasConUV(raiz: THREE.Object3D): string[] {
  const veces = new Map<string, number>(), sirven: string[] = [];
  raiz.updateWorldMatrix(true, true);
  raiz.traverse((o) => {
    if (!o.name) return;
    veces.set(o.name, (veces.get(o.name) ?? 0) + 1);
    if (esMalla(o) && conUV(o) && proporcionUV(o) > 0) sirven.push(o.name);
  });
  return sirven.filter((n) => veces.get(n) === 1);
}

/** Physical width / height of the whole 0…1 UV square on this mesh, from its triangles (world scale included); 0 = none. */
export function proporcionUV(m: THREE.Mesh): number {
  const p = m.geometry.attributes.position, t = m.geometry.attributes.uv, idx = m.geometry.index;
  if (!p || !t) return 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), du = new THREE.Vector3(), dv = new THREE.Vector3();
  const n = idx ? idx.count : p.count;
  let ancho = 0, alto = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
    a.fromBufferAttribute(p, i0).applyMatrix4(m.matrixWorld);
    b.fromBufferAttribute(p, i1).applyMatrix4(m.matrixWorld).sub(a);
    c.fromBufferAttribute(p, i2).applyMatrix4(m.matrixWorld).sub(a);
    const u1 = t.getX(i1) - t.getX(i0), v1 = t.getY(i1) - t.getY(i0), u2 = t.getX(i2) - t.getX(i0), v2 = t.getY(i2) - t.getY(i0);
    const det = u1 * v2 - u2 * v1;
    if (Math.abs(det) < 1e-10) continue;
    du.copy(b).multiplyScalar(v2).addScaledVector(c, -v1).divideScalar(det);
    dv.copy(c).multiplyScalar(u1).addScaledVector(b, -u2).divideScalar(det);
    ancho += du.length() * Math.abs(det); alto += dv.length() * Math.abs(det);
  }
  return ancho > 0 && alto > 0 ? ancho / alto : 0;
}

/** An unlit material that shows the whole picture inside the surface's UV square, black around it. `voltear` = glTF UVs. */
function materialPantalla(tex: THREE.Texture, voltear: boolean) {
  const encaje = uniform(new THREE.Vector2(1, 1)), ver = uniform(0);
  const st = uv().sub(vec2(0.5, 0.5)).div(encaje).add(vec2(0.5, 0.5));
  const dentro = step(float(0), st.x).mul(step(st.x, float(1))).mul(step(float(0), st.y)).mul(step(st.y, float(1)));
  const muestra = texture(tex, voltear ? vec2(st.x, st.y.oneMinus()) : st);
  const material = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.FrontSide });
  material.colorNode = muestra.mul(dentro).mul(ver);
  material.userData.pantalla = { encaje: encaje.value, ver, muestra }; // read by the tests
  return {
    material,
    pintar(f: FuenteSuperficie, superficie: number) {
      muestra.value = f.tex;
      const k = encajeEnPantalla(f.imagen, superficie);
      encaje.value.set(k.x, k.y);
      ver.value = f.imagen > 0 ? 1 : 0;
    },
  };
}

type Material = ReturnType<typeof materialPantalla>;
const ocupadas = new WeakMap<THREE.Mesh, object>(); // one screen per mesh (not userData: clone() copies it)

/** The surface of one video screen. `pantalla` is its flat mesh (medios.ts `plano`), scaled to the file's proportion. */
export function crearSuperficie(pantalla: THREE.Mesh) {
  const planaGeo = pantalla.geometry, planaMat = pantalla.material as THREE.Material, dueno = {};
  let pedida: Superficie = { forma: "plana" };
  let curva: { geo: THREE.BufferGeometry; mat: Material } | null = null;
  let fitted: Material | null = null;
  let puesta: { malla: THREE.Mesh; antes: THREE.Material | THREE.Material[]; mat: Material; escala: THREE.Vector3; proporcion: number } | null = null;
  let razon = 1; // |sx / sy| of the thing that holds the screen
  const escalaAhora = new THREE.Vector3();

  function quitar(): void {
    if (fitted) { pantalla.material = planaMat; fitted.material.dispose(); fitted = null; }
    if (curva) { pantalla.geometry = planaGeo; pantalla.material = planaMat; pantalla.scale.z = 1; curva.geo.dispose(); curva.mat.material.dispose(); curva = null; }
    if (puesta) {
      if (puesta.malla.material === puesta.mat.material) puesta.malla.material = puesta.antes; // else somebody repainted it since
      puesta.mat.material.dispose(); ocupadas.delete(puesta.malla); puesta = null;
    }
  }

  function buscar(raiz: THREE.Object3D, nombre: string): THREE.Mesh | string {
    const halladas: THREE.Object3D[] = [];
    raiz.traverse((o) => { if (o.name === nombre) halladas.push(o); });
    const o = halladas[0];
    if (halladas.length !== 1 || !o) return `superficie.malla: "${nombre}" names ${halladas.length} objects; pick one of mallasConUV(raiz)`;
    if (o === pantalla || !esMalla(o) || !conUV(o)) return `superficie.malla: "${nombre}" is not a single mesh with UVs; pick one of mallasConUV(raiz)`;
    if (ocupadas.has(o) && ocupadas.get(o) !== dueno) return `superficie.malla: "${nombre}" already shows another screen; set that one to "plana" first`;
    return o;
  }

  return {
    pedida: () => pedida,
    /** Choose the surface. On an error nothing changes. Nothing is drawn differently until the next `pintar`. */
    poner(s: Superficie, fuente: FuenteSuperficie): ResultadoSuperficie {
      if (s.forma === "curva") {
        if (!Number.isFinite(s.arco) || Math.abs(s.arco) > ARCO_MAX) return { ok: false, error: `superficie.arco: give degrees between -${ARCO_MAX} and ${ARCO_MAX}` };
        quitar(); pedida = Math.abs(s.arco) < 1 ? { forma: "plana" } : { forma: "curva", arco: s.arco };
      } else if (s.forma === "malla") {
        s.raiz.updateWorldMatrix(true, true);
        const m = buscar(s.raiz, s.malla);
        if (typeof m === "string") return { ok: false, error: m };
        if (!(proporcionUV(m) > 0)) return { ok: false, error: `superficie.malla: "${s.malla}" has UVs with no area; unwrap that face in the model` };
        quitar(); pedida = { forma: "malla", raiz: s.raiz, malla: s.malla };
      } else if (s.forma === "plana") { quitar(); pedida = { forma: "plana" }; }
      else return { ok: false, error: 'superficie.forma: use "plana", "curva" or "malla"' };
      this.pintar(fuente, false);
      return { ok: true };
    },
    /** Bring what is drawn in line with the choice. `tapada` = a web page covers the screen: it can only be flat. */
    pintar(fuente: FuenteSuperficie, tapada: boolean, live = false): void {
      // Flat live pictures already have their own fitted plane. Files need
      // the same UV fit as a curve only when the editor changed the ratio.
      if (!tapada && !live && pedida.forma === "plana" && Math.abs(razon - 1) > 1e-6) {
        fitted ??= materialPantalla(fuente.tex, false);
        pantalla.material = fitted.material;
        fitted.pintar(fuente, pantalla.scale.x * razon);
        return;
      }
      if (tapada || pedida.forma === "plana") { quitar(); return; }
      if (pedida.forma === "curva") {
        if (!curva) {
          curva = { geo: geometriaCurva(pedida.arco), mat: materialPantalla(fuente.tex, false) };
          pantalla.geometry = curva.geo; pantalla.material = curva.mat.material;
        }
        curva.mat.pintar(fuente, pantalla.scale.x * razon);
        return;
      }
      if (!puesta) {
        const m = buscar(pedida.raiz, pedida.malla);
        if (typeof m === "string") { pedida = { forma: "plana" }; return; }
        const mat = materialPantalla(fuente.tex, true);
        m.updateWorldMatrix(true, false);
        puesta = { malla: m, antes: m.material, mat, escala: new THREE.Vector3().setFromMatrixScale(m.matrixWorld), proporcion: proporcionUV(m) };
        m.material = mat.material; ocupadas.set(m, dueno);
      }
      puesta.mat.pintar(fuente, puesta.proporcion);
    },
    /** Every frame, before `pintar`: `grupo` is the thing that holds the screen. */
    cuadro(grupo: THREE.Object3D): void {
      const s = grupo.scale;
      razon = s.x && s.y ? Math.abs(s.x / s.y) : 1;
      if (curva) pantalla.scale.z = s.z ? Math.abs((pantalla.scale.x * s.x) / s.z) : pantalla.scale.x;
      if (!puesta || pedida.forma !== "malla") return;
      let o: THREE.Object3D | null = puesta.malla;
      while (o && o !== pedida.raiz) o = o.parent;
      if (!o) { quitar(); pedida = { forma: "plana" }; return; } // the model was reloaded or removed
      if (puesta.malla.material !== puesta.mat.material) { puesta.antes = puesta.malla.material; puesta.malla.material = puesta.mat.material; }
      puesta.malla.updateWorldMatrix(true, false);
      const e = escalaAhora.setFromMatrixScale(puesta.malla.matrixWorld);
      if (e.distanceToSquared(puesta.escala) > 1e-8) { puesta.escala.copy(e); puesta.proporcion = proporcionUV(puesta.malla); }
    },
    /** Is the picture somewhere else than the screen's own plane? */
    enMalla: () => !!puesta,
    curvada: () => !!curva,
    razon: () => razon,
    soltar(): void { quitar(); pedida = { forma: "plana" }; },
  };
}
