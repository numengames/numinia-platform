// teletransporte-luz (N16, look EFX3): what a trip draws, fetched with the first light (teletransporte.ts keeps the clock and
// the bodies; a world where nobody travels never downloads this). Two things, both built once and reused:
//   · for OTHERS, per light (a small pool): a ring on the ground and a crisp column (a dark edge, a mint band, a cream core:
//     flat colours, nothing additive) and a few crisp sparks (one instanced sprite). Nothing is drawn by the body: the
//     narrowing of the body is a scale the page applies (index.ts antesDelCuadro).
//   · for the TRAVELLER: a black quad written straight in clip space (no camera needed), so the same blink works on a screen
//     and in a headset, in both eyes. Its opacity is the blink's darkness; it is not drawn at 0.
// A light costs nothing when it is not playing: its group is hidden, nothing moves, nothing is allocated per frame.
import * as THREE from "three/webgpu";
import { uniform, uv, float, vec2, vec3, vec4, length, step, mix, hash, instanceIndex, sin, cos, color, positionGeometry } from "three/tsl";
import type { Nivel } from "./calidad.ts";
import { LUCES_MAX, CHISPAS, VERDEMAR, CREMA, OSCURO, columna, anillo, luzDura } from "./teletransporte-politica.ts";

export type Encendido = { tipo: "sale" | "llega"; x: number; y: number; z: number; /** seconds since the light's moment (a chunk that loaded late) */ t0: number };
type Hueco = { grupo: THREE.Group; col: THREE.Sprite; oscuro: THREE.Mesh; claro: THREE.Mesh; chispas: THREE.Sprite | null; uB: ReturnType<typeof uniform>; uT: ReturnType<typeof uniform>; t: number; tipo: "sale" | "llega"; libre: boolean };

/** The column's cross-section as 16 flat pixels: dark edge, mint band, cream core (the texture is nearest-filtered: crisp). */
function texturaColumna(): THREE.DataTexture {
  const c = (hex: number, a: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, a];
  const franjas = [OSCURO, OSCURO, VERDEMAR, VERDEMAR, CREMA, CREMA, CREMA, CREMA, CREMA, CREMA, CREMA, CREMA, VERDEMAR, VERDEMAR, OSCURO, OSCURO];
  const d = new Uint8Array(16 * 4);
  franjas.forEach((hex, i) => d.set(c(hex, hex === OSCURO ? 190 : 235), i * 4));
  const t = new THREE.DataTexture(d, 16, 1, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

export function crearLuz(h: { world: THREE.Object3D; nivel: () => Nivel }) {
  const huecos: Hueco[] = [];
  let tex: THREE.DataTexture | null = null, geoAnillo: THREE.RingGeometry[] | null = null, lados = 0;
  const ALTO = 2.6, ANCHO = 1.0, RADIO = 1.5;
  let velo: THREE.Mesh | null = null, uVelo: ReturnType<typeof uniform> | null = null;

  function nuevoHueco(nivel: Nivel): Hueco {
    const n = nivel === "B" ? 20 : 40;
    if (!tex || !geoAnillo || lados !== n) {
      tex ??= texturaColumna();
      lados = n;
      geoAnillo = [new THREE.RingGeometry(0.8, 1, n, 1), new THREE.RingGeometry(0.86, 0.94, n, 1)];
      for (const g of geoAnillo) g.rotateX(-Math.PI / 2);
    }
    const plano = (g: THREE.BufferGeometry, hex: number, op: number) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.position.y = 0.04; m.renderOrder = 3; m.raycast = () => {}; m.userData.sinSombra = true; return m;
    };
    const oscuro = plano(geoAnillo[0], OSCURO, 0.7), claro = plano(geoAnillo[1], VERDEMAR, 1);
    const col = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    col.center.set(0.5, 0); col.renderOrder = 4; col.raycast = () => {}; col.userData.sinSombra = true;
    // sparks: crisp (a cream dot with a dark rim), born on the column and rising, from the hash of their index
    const uB = uniform(0), uT = uniform(0);
    let chispas: THREE.Sprite | null = null;
    const N = CHISPAS[nivel];
    if (N > 0) {
      const i = float(instanceIndex), r = length(uv().sub(vec2(0.5, 0.5)));
      const mat = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
      mat.positionNode = vec3(cos(hash(i.add(1)).mul(Math.PI * 2)).mul(0.3), hash(i.add(2)).mul(1.2).add(uT.mul(hash(i.add(3)).mul(0.9).add(0.6))), sin(hash(i.add(1)).mul(Math.PI * 2)).mul(0.3));
      mat.scaleNode = float(0.09).mul(uB);
      mat.colorNode = mix(color(OSCURO), color(CREMA), step(r, 0.26));
      mat.opacityNode = step(r, 0.5).mul(uB);
      chispas = new THREE.Sprite(mat);
      chispas.count = N; chispas.frustumCulled = false; chispas.raycast = () => {}; chispas.renderOrder = 5; chispas.userData.sinSombra = true;
    }
    const grupo = new THREE.Group();
    grupo.name = "teletransporte";
    grupo.add(oscuro, claro, col);
    if (chispas) grupo.add(chispas);
    grupo.visible = false;
    h.world.add(grupo);
    return { grupo, col, oscuro, claro, chispas, uB, uT, t: 0, tipo: "sale", libre: true };
  }

  function crearVelo(): void {
    uVelo = uniform(0);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false });
    mat.vertexNode = vec4(positionGeometry.xy, 0, 1);          // clip space: the whole view, in each eye
    mat.colorNode = color(0x000000);
    mat.opacityNode = uVelo;
    velo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    velo.frustumCulled = false; velo.renderOrder = 10000; velo.raycast = () => {}; velo.visible = false; velo.userData.sinSombra = true;
    velo.name = "teletransporte-parpadeo";
    h.world.add(velo);
  }

  return {
    /** Begin a light (false: tier D or every light busy). `chispas`: sparks too (not with «reduce motion»). */
    encender(l: Encendido): boolean {
      const nivel = h.nivel(), max = LUCES_MAX[nivel];
      if (!max || l.t0 >= luzDura(l.tipo)) return false;
      let hu = huecos.find((x) => x.libre);
      if (!hu) { if (huecos.length >= max) return false; hu = nuevoHueco(nivel); huecos.push(hu); }
      hu.libre = false; hu.t = l.t0; hu.tipo = l.tipo;
      hu.grupo.position.set(l.x, l.y, l.z); hu.grupo.visible = true;
      return true;
    },
    /** Every frame while something plays: place each light by its own time. `oscuro` is the traveller's blink (0..1). */
    actualizar(dt: number, reducido: boolean, chispas: boolean, oscuro: number): void {
      for (const hu of huecos) {
        if (hu.libre) continue;
        hu.t += dt;
        if (hu.t >= luzDura(hu.tipo)) { hu.libre = true; hu.grupo.visible = false; continue; }
        const c = columna(hu.t, hu.tipo, reducido), a = anillo(hu.t, reducido);
        hu.col.visible = c.alfa > 0;
        hu.col.scale.set(ANCHO * c.ancho, ALTO * c.alto, 1);
        (hu.col.material as THREE.SpriteMaterial).opacity = c.alfa;
        hu.oscuro.visible = hu.claro.visible = a.alfa > 0;
        hu.oscuro.scale.setScalar(RADIO * a.radio); hu.claro.scale.setScalar(RADIO * a.radio);
        (hu.oscuro.material as THREE.MeshBasicMaterial).opacity = 0.7 * a.alfa; (hu.claro.material as THREE.MeshBasicMaterial).opacity = a.alfa;
        if (hu.chispas) { hu.chispas.visible = chispas && !reducido && c.alfa > 0; hu.uB.value = c.alfa; hu.uT.value = hu.t; }
      }
      if (oscuro > 0 && !velo) crearVelo();
      if (velo) { velo.visible = oscuro > 0; uVelo!.value = oscuro; }
    },
    ocupado: (): boolean => huecos.some((x) => !x.libre) || !!velo?.visible,
    activas: (): number => huecos.filter((x) => !x.libre).length,
  };
}
export type LuzVista = ReturnType<typeof crearLuz>;
