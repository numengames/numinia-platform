// One flat square outline (eight triangles), sized per mark. No update loop for stationary marks.
import * as THREE from "three/webgpu";

export type MarcaSuelo = { x: number; y: number; z: number; lado: number; color: number } | { destello: number; ms: number };
type Malla = THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
type Marca = { malla: Malla; color: number; fin?: ReturnType<typeof setTimeout> };

export function createMarcasSuelo(world: THREE.Object3D, permitirDestello = () => true) {
  let geo: THREE.RingGeometry | undefined, pendiente = false;
  const materiales = new Map<number, THREE.MeshBasicMaterial>();
  const marcas = new Map<string, Marca>(), libres: Malla[] = [];
  function material(color: number) {
    let mat = materiales.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      materiales.set(color, mat);
    }
    return mat;
  }
  function pintar(m: Malla, color: number) {
    const mat = material(color);
    if (m.material !== mat) { m.material = mat; pendiente = true; }
  }
  return {
    poner(key: string, p: MarcaSuelo | null): void {
      const anterior = marcas.get(key);
      if (!p) {
        if (!anterior) return;
        clearTimeout(anterior.fin);
        world.remove(anterior.malla); marcas.delete(key); libres.push(anterior.malla);
        pendiente = true;
        return;
      }
      if ("destello" in p) {
        if (!anterior || !permitirDestello()) return;
        clearTimeout(anterior.fin);
        pintar(anterior.malla, p.destello);
        // Wake once at the end, restoring even a state that arrived during the flash.
        anterior.fin = setTimeout(() => {
          delete anterior.fin;
          pintar(anterior.malla, anterior.color);
        }, p.ms);
        return;
      }
      let marca = anterior;
      if (!marca) {
        // Four corners at (±0.5, ±0.5), not a diamond. The inner edge leaves the floor visible.
        geo ??= new THREE.RingGeometry(0.60, Math.SQRT1_2, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2);
        const malla = libres.pop() ?? new THREE.Mesh(geo, material(p.color));
        malla.userData.junta = true; malla.userData.sinSombra = true; // drawn together (juntos.ts); flat on the floor, it shadows nothing
        marca = { malla, color: p.color };
        world.add(malla); marcas.set(key, marca);
        pendiente = true;
      } else marca.color = p.color;
      const m = marca.malla;
      if (marca.fin === undefined) pintar(m, p.color);
      if (m.position.x === p.x && m.position.y === p.y && m.position.z === p.z && m.scale.x === p.lado) return;
      m.position.set(p.x, p.y, p.z);
      m.scale.setScalar(p.lado);
      pendiente = true;
    },
    busy(): boolean { return pendiente; },
    update(): void { pendiente = false; },
  };
}
