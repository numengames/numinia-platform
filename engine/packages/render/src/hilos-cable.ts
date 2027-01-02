// Builder overlay. Instance the straight sections of all paths together, in two opacity bands.
// A second, wider strip drawn first gives a dark rim without a shader or a screen pass.
import * as THREE from "three/webgpu";

type Punto = { x: number; y: number; z: number };
export type Hilo = {
  id: string; elegido: boolean; opacidad: number; origen: Punto; curva: readonly Punto[];
  estilo: { color: string; apagado: boolean; visible: boolean; numero: number; icono?: string; verbo?: string };
};
const MAX = 64, PLATA = "#d6dbde", BORDE = "#2b2622", APAGADO = "#a39a91";
const colorDe = (h: Hilo) => h.estilo.apagado ? APAGADO : h.estilo.color;
const distancia = (a: Punto, b: Punto) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;

/** Seven-segment digits. Each strip is a thin instance of the same cylinder as the wires. */
const cifras = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
const trazos = [[0, 1], [1, 0.5], [1, -0.5], [0, -1], [-1, -0.5], [-1, 0.5], [0, 0]];

export function crearHilos({ world, camera }: { world: THREE.Object3D; camera: THREE.Camera }) {
  const raiz = new THREE.Group(), molde = new THREE.Object3D(), color = new THREE.Color();
  const cam = new THREE.Vector3(), ultima = new THREE.Vector3(), giro = new THREE.Quaternion(), anterior = new THREE.Quaternion();
  const arriba = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), pos = new THREE.Vector3();
  const tubo = new THREE.CylinderGeometry(1, 1, 1, 8), punta = new THREE.ConeGeometry(1, 1, 10), bola = new THREE.SphereGeometry(1, 10, 7);
  const materiales = new Map<number, THREE.MeshBasicMaterial>();
  const lotes = new Map<string, THREE.InstancedMesh>();
  let todos: readonly Hilo[] = [], vistos: readonly Hilo[] = [], pendiente = false, pulso = "", inicio = -1;
  let insignias: Hilo[] = [];

  function lote(tipo: string, opacidad: number, geo: THREE.BufferGeometry, orden: number, max: number) {
    const clave = tipo + opacidad;
    let m = lotes.get(clave);
    if (!m) {
      let mat = materiales.get(opacidad);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: opacidad, depthWrite: false, toneMapped: false });
        materiales.set(opacidad, mat);
      }
      m = new THREE.InstancedMesh(geo, mat, max);
      m.count = 0;
      m.renderOrder = orden + (opacidad === 1 ? 10 : 0);
      m.frustumCulled = false; // one batch spans the visible area and moves with the nearest-set boundary
      raiz.add(m); lotes.set(clave, m);
    }
    return m;
  }
  function poner(m: THREE.InstancedMesh, tinta: string, x: number, y: number, z: number) {
    molde.scale.set(x, y, z); molde.updateMatrix();
    m.setMatrixAt(m.count, molde.matrix);
    m.setColorAt(m.count++, color.set(tinta));
    m.visible = true;
  }
  function terminar(prefijo: string) {
    for (const [k, m] of lotes) if (k.startsWith(prefijo)) {
      m.visible = m.count > 0;
      if (m.visible) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  }
  function vaciar(prefijo: string) {
    for (const [k, m] of lotes) if (k.startsWith(prefijo)) m.count = 0;
  }

  function trazar() {
    vaciar("h");
    insignias = [];
    for (const h of vistos) {
      const p = h.curva, op = h.opacidad, radio = h.elegido ? 0.035 : 0.021;
      if (!p.length) { insignias.push(h); continue; }
      const borde = lote("hb", op, tubo, 10, MAX * 25), hilo = lote("ht", op, tubo, 11, MAX * 25);
      for (let i = 1; i < p.length; i++) {
        if (h.estilo.apagado && i % 2 === 0) continue;
        const a = p[i - 1], b = p[i];
        dir.subVectors(b, a);
        const largo = dir.length();
        if (!largo) continue;
        molde.position.lerpVectors(a, b, 0.5);
        molde.quaternion.setFromUnitVectors(arriba, dir.normalize());
        poner(borde, BORDE, radio + 0.015, largo + 0.003, radio + 0.015);
        poner(hilo, h.estilo.apagado ? APAGADO : PLATA, radio, largo + 0.003, radio);
      }
      const k = Math.round((p.length - 1) * 0.88), r = h.elegido ? 0.14 : 0.105;
      molde.position.copy(p[k]);
      molde.quaternion.setFromUnitVectors(arriba, dir.subVectors(p[k + 1], p[k - 1]).normalize());
      poner(lote("hf", op, punta, 12, MAX), colorDe(h), r, r * 2.4, r);
      molde.position.copy(p[p.length - 1]);
      poner(lote("hd", op, bola, 12, MAX), colorDe(h), r, r, r);
    }
    terminar("h");
  }

  // Camera-facing numbered badges beside the source, without font assets or textures.
  function rotular() {
    vaciar("i");
    anterior.copy(giro);
    let id = "", n = 0;
    for (const h of insignias) {
      if (id !== h.id) { n = 0; id = h.id; }
      const x = 0.44 + (n % 4) * 0.38, y = 0.16 + Math.floor(n++ / 4) * 0.38;
      const situar = (dx: number, dy: number) => molde.position.copy(pos.set(x + dx, y + dy, 0).applyQuaternion(giro)).add(h.origen);
      situar(0, 0);
      molde.quaternion.copy(giro); molde.rotateX(Math.PI / 2);
      poner(lote("ib", h.opacidad, tubo, 13, MAX), colorDe(h), 0.175, 0.005, 0.175);
      poner(lote("if", h.opacidad, tubo, 14, MAX), BORDE, 0.142, 0.006, 0.142);
      const texto = String(h.estilo.numero), s = texto.length === 1 ? 0.09 : 0.072;
      for (let j = 0; j < texto.length; j++) for (let i = 0; i < trazos.length; i++) {
        if (!(cifras[Number(texto[j])] & (1 << i))) continue;
        const [u, v] = trazos[i];
        situar((u * 0.5 + (j - (texto.length - 1) / 2) * 1.45) * s, v * s);
        molde.quaternion.copy(giro);
        if (!u) molde.rotateZ(Math.PI / 2);
        poner(lote("in", h.opacidad, tubo, 15, MAX * 14), "#ffffff", 0.012, s, 0.012);
      }
    }
    terminar("i");
  }

  function animar(now: number) {
    if (inicio < 0) inicio = now;
    const t = (now - inicio) / 300;
    vaciar("p");
    if (t >= 1) pulso = "";
    else for (const h of vistos) if (h.id === pulso && h.elegido && !h.estilo.apagado && h.curva.length) {
      const f = t * (h.curva.length - 1), i = Math.floor(f);
      molde.position.lerpVectors(h.curva[i], h.curva[i + 1], f - i);
      poner(lote("p", 1, bola, 16, MAX), "#ffffff", 0.1, 0.1, 0.1);
    }
    terminar("p");
  }

  return {
    poner(lista: readonly Hilo[], disparado?: string) {
      if (lista !== todos) { todos = lista; pendiente = true; }
      if (disparado) { pulso = disparado; inicio = -1; }
    },
    update(now: number) {
      if (!todos.length) {
        if (pendiente) { raiz.removeFromParent(); vistos = []; insignias = []; pulso = ""; vaciar("p"); terminar("p"); pendiente = false; }
        return;
      }
      let cambio = pendiente;
      if (todos.length > MAX) {
        camera.getWorldPosition(cam);
        if (pendiente || !cam.equals(ultima)) {
          ultima.copy(cam);
          const cerca = [...todos].sort((a, b) => distancia(a.origen, cam) - distancia(b.origen, cam)).slice(0, MAX);
          cambio ||= cerca.some(h => !vistos.includes(h));
          vistos = cerca;
        }
      } else vistos = todos;
      if (cambio) { if (!raiz.parent) world.add(raiz); trazar(); pendiente = false; }
      if (insignias.length) camera.getWorldQuaternion(giro);
      if (cambio || (insignias.length && !giro.equals(anterior))) rotular();
      if (pulso) animar(now);
    },
    busy: () => pendiente || !!pulso,
    lista: () => vistos,
    dispose() {
      raiz.removeFromParent();
      for (const m of lotes.values()) m.dispose();
      for (const m of materiales.values()) m.dispose();
      tubo.dispose(); punta.dispose(); bola.dispose();
    },
  };
}
