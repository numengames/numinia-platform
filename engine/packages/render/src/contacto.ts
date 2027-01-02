// contacto: soft contact shadows under people and things, so they stand on the floor on every tier. One instanced quad for all of
// them (one draw call, no texture, no pass, no shadow map). Where the sun has no live shadow map (phones, headsets) each one also gets a soft
// projection away from the light. It reads the scene right before a frame that was going to be drawn anyway: it never asks for one, and it
// uploads nothing while nothing moves. A mesh with `userData.sinSombra` leaves no contact, as in entorno.ts.
import * as THREE from "three/webgpu";
import { attribute, float, max, mix, positionGeometry, varying, vec2 } from "three/tsl";
import type { Nivel } from "./calidad.ts";
import type { SueloTerreno } from "./avatares-politica.ts";
import type { Slot } from "./vista/ranura.ts";
import { ALTO_MAX_M, CONTACTO, GRUESO_MIN_M, LADO_MAX_M, colaDe, contactoDe, porDistancia } from "./contacto-politica.ts";

/** What touches the floor, in the thing's own axes (m, scaled): centre, half sides, base and height. */
type Huella = { x: number; z: number; mx: number; mz: number; base: number; alto: number };
type Apoyo = { y: number; nx: number; nz: number };
/** `pose` = scale xyz, tilt x z and radius when it was measured. */
type Memoria = { modelo: string; partes: number; pose: number[]; huella: Huella | null; sitio: string; cajas: unknown; terreno: unknown; apoyo: Apoyo | null };

export type ContextoContacto = {
  world: THREE.Object3D; camara: () => THREE.Camera; nivel: () => Nivel;
  things: Map<string, Slot>; others: Map<number, THREE.Mesh>;
  /** Your capsule while your body is drawn, else null. */
  yo: () => THREE.Mesh | null;
  /** People who are not there now (held by the light of a trip). */
  ausente: (k: number | "self") => boolean;
  suelo: (x: number, z: number, y: number) => number; asentar: (x: number, z: number, y: number) => number;
  cajas: () => unknown; terreno: () => SueloTerreno | null;
  /** The flat ground is drawn. */
  plano: () => boolean;
  sol: THREE.DirectionalLight; luzDir: THREE.Vector3;
};

const MUESTRAS = 1500, PIES = 0.85, ALTO_PERSONA = 1.7;

export function crearContacto(ctx: ContextoContacto) {
  const tope = CONTACTO.A.tope;
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  // forma = half sides of the core and blur (m); tinta = darkness, and how much it fades along +z (the projection)
  const forma = new THREE.InstancedBufferAttribute(new Float32Array(tope * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  const tinta = new THREE.InstancedBufferAttribute(new Float32Array(tope * 2), 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  geo.setAttribute("forma", forma); geo.setAttribute("tinta", tinta);
  const mat = new THREE.MeshBasicNodeMaterial({ color: 0x07080c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const f = varying(attribute<"vec3">("forma", "vec3")), t = varying(attribute<"vec2">("tinta", "vec2"));
  const p = varying(positionGeometry.xz.mul(attribute<"vec3">("forma", "vec3").xy.add(attribute<"vec3">("forma", "vec3").z)));
  const fuera = max(vec2(p.abs()).sub(f.xy), 0).length().div(f.z).clamp(0, 1); // 0 on the core, 1 at the edge of the blur
  const lejos = p.y.div(f.y.add(f.z)).mul(0.5).add(0.5).clamp(0, 1);
  mat.opacityNode = fuera.oneMinus().pow(2).mul(t.x).mul(mix(float(1), lejos.oneMinus(), t.y));
  const malla = new THREE.InstancedMesh(geo, mat, tope);
  malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  malla.name = "contacto"; malla.userData.sinSombra = true; malla.frustumCulled = false; malla.renderOrder = -1; malla.count = 0; malla.visible = false;
  malla.raycast = () => {};
  ctx.world.add(malla);

  const memoria = new WeakMap<Slot, Memoria>();
  const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), v = new THREE.Vector3(), ojo = new THREE.Vector3(), ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3();
  let n = 0, limite = 0, cambio = false, escrituras = 0;

  function poner(a: { array: ArrayLike<number> }, i: number, x: number): void {
    const b = a.array as Float32Array, r = Math.fround(x);
    if (b[i] !== r) { b[i] = r; cambio = true; }
  }
  /** One patch on the floor: centre, heading of its +z (radians), half sides, blur, darkness, fade along +z. */
  function mancha(x: number, z: number, s: Apoyo, giro: number, mx: number, mz: number, blando: number, fuerza: number, cola: number): void {
    if (n >= limite || fuerza < 0.01) return;
    ey.set(s.nx, 1, s.nz).normalize();
    ez.set(Math.sin(giro), 0, Math.cos(giro)); ez.addScaledVector(ey, -ez.dot(ey)).normalize();
    ex.crossVectors(ey, ez);
    m4.makeBasis(ex.multiplyScalar(mx + blando), ey, ez.multiplyScalar(mz + blando)).setPosition(x, s.y + 0.012, z);
    for (let j = 0; j < 16; j++) poner(malla.instanceMatrix, n * 16 + j, m4.elements[j]);
    poner(forma, n * 3, mx); poner(forma, n * 3 + 1, mz); poner(forma, n * 3 + 2, blando);
    poner(tinta, n * 2, fuerza); poner(tinta, n * 2 + 1, cola);
    n++;
  }
  /** The floor drawn under a base at `y`, with its slope where the world has hills; null = none. `margen`: a thing must not find its own top. */
  function apoyoEn(x: number, z: number, y: number, margen: number): Apoyo | null {
    const ts = ctx.terreno(), g = ctx.suelo(x, z, ts ? y : y - margen);
    if (!Number.isFinite(g) || y - g > ALTO_MAX_M || (g === 0 && !ts && !ctx.plano())) return null;
    if (!ts) return { y: g, nx: 0, nz: 0 };
    const d = 0.4, a = ts.malla(x - d, z, y), b = ts.malla(x + d, z, y), c = ts.malla(x, z - d, y), e = ts.malla(x, z + d, y), enMalla = Math.abs(ts.malla(x, z, y) - g) < 0.02;
    const nx = (a - b) / (2 * d), nz = (c - e) / (2 * d);
    return { y: g + ctx.asentar(x, z, y), nx: enMalla && Math.abs(nx) < 1.2 ? nx : 0, nz: enMalla && Math.abs(nz) < 1.2 ? nz : 0 };
  }

  /** The lowest slice of the model as drawn, once per model and scale: a table leaves its legs' square, a tree its trunk, not its crown. */
  function medir(s: Slot): Huella | null {
    const g = s.group, puntos: number[] = [];
    g.parent?.updateWorldMatrix(true, false); g.updateMatrixWorld(true); // not updateWorldMatrix: a skinned mesh refreshes its bind matrix only here
    inv.makeRotationY(g.rotation.y).setPosition(g.position).invert();
    let y0 = Infinity, y1 = -Infinity;
    g.traverse((o) => {
      const m = o as THREE.Mesh, pos = m.isMesh ? m.geometry.attributes.position : undefined;
      if (!pos || m.userData.sinSombra || (m.material as THREE.Material).transparent) return;
      const paso = Math.max(1, Math.ceil(pos.count / MUESTRAS));
      for (let i = 0; i < pos.count; i += paso) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
        puntos.push(v.x, v.y, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    });
    const alto = y1 - y0;
    if (!(alto >= GRUESO_MIN_M)) return null;
    const corte = y0 + Math.min(0.4, Math.max(0.04, alto * 0.15));
    let ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
    for (let i = 0; i < puntos.length; i += 3) if (puntos[i + 1] <= corte) { ax = Math.min(ax, puntos[i]); bx = Math.max(bx, puntos[i]); az = Math.min(az, puntos[i + 2]); bz = Math.max(bz, puntos[i + 2]); }
    if (bx - ax > LADO_MAX_M || bz - az > LADO_MAX_M) return null;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, mx: (bx - ax) / 2, mz: (bz - az) / 2, base: y0, alto };
  }

  /** Really resized or tipped over: breathing (vida.ts) is not, so a living person is measured once. */
  function otraPose(p: number[], s: Slot): boolean {
    const { scale: e, rotation: r } = s.group, lejos = (a: number, b: number): boolean => Math.abs(a - b) > 0.06 * Math.max(Math.abs(a), 1e-3);
    return p.length === 0 || lejos(p[0], e.x) || lejos(p[1], e.y) || lejos(p[2], e.z) || Math.abs(p[3] - r.x) > 0.06 || Math.abs(p[4] - r.z) > 0.06 || p[5] !== (s.radio ?? 0);
  }

  function actualizar(): void {
    const c = CONTACTO[ctx.nivel()], conMapa = ctx.sol.castShadow && ctx.sol.shadow.autoUpdate && ctx.sol.shadow.intensity > 0;
    const antes = n, l = ctx.luzDir, rumboCola = Math.atan2(-l.x, -l.z);
    ctx.camara().getWorldPosition(ojo);
    n = 0; limite = c.tope; cambio = false;
    /** The contact and, without live shadows, the projection of one body or thing. */
    const asentar = (x: number, z: number, y: number, s: Apoyo, giro: number, mx: number, mz: number, alto: number): void => {
      const q = porDistancia(Math.hypot(x - ojo.x, z - ojo.z), c.hastaM), k = contactoDe(y - s.y, conMapa);
      mancha(x, z, s, giro, mx * 0.7, mz * 0.7, k.blando + 0.35 * Math.min(mx, mz), k.fuerza * q, 0); // a wide base gets a wider blur, never a hard rectangle
      if (conMapa) return;
      const cola = colaDe(alto, l.y, ctx.sol.intensity), ancho = Math.max(0.05, Math.min(mx, mz) * 0.8), mitad = cola.largo / 2;
      const lift = Math.max(0, 1 - (y - s.y) / ALTO_MAX_M);
      mancha(x + Math.sin(rumboCola) * mitad, z + Math.cos(rumboCola) * mitad, s, rumboCola, ancho, mitad, 0.22 + ancho * 0.4, cola.fuerza * q * lift, 1);
    };
    const persona = (k: number | "self", m: THREE.Mesh): void => {
      const { x, z } = m.position, y = m.position.y - PIES;
      if (ctx.ausente(k) || Math.hypot(x - ojo.x, z - ojo.z) > c.hastaM) return;
      const s = apoyoEn(x, z, y, 0);
      if (s) asentar(x, z, y, s, 0, 0.17, 0.17, ALTO_PERSONA);
    };
    const yo = ctx.yo();
    if (yo) persona("self", yo);
    for (const [id, m] of ctx.others) if (m.visible) persona(id, m);
    // two rounds, near then far: in a crowded place the cap drops the far ones
    for (const lejos of [false, true]) for (const s of ctx.things.values()) {
      const g = s.group, w = s.want;
      if (n >= limite) break;
      if (!s.loaded || !g.visible || g.parent !== ctx.world || w.hidden || (w.kind && w.kind !== "modelo")) continue;
      const d = Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z);
      if (d > c.hastaM || d > c.hastaM / 3 !== lejos) continue;
      let r = memoria.get(s);
      if (!r) { r = { modelo: "", partes: -1, pose: [], huella: null, sitio: "", cajas: null, terreno: null, apoyo: null }; memoria.set(s, r); }
      if (r.modelo !== s.model || r.partes !== g.children.length || otraPose(r.pose, s)) {
        r.modelo = s.model; r.partes = g.children.length; r.pose = [g.scale.x, g.scale.y, g.scale.z, g.rotation.x, g.rotation.z, s.radio ?? 0]; r.huella = medir(s); r.sitio = "";
      }
      const h = r.huella;
      if (!h) continue;
      const co = Math.cos(g.rotation.y), se = Math.sin(g.rotation.y), x = g.position.x + h.x * co + h.z * se, z = g.position.z - h.x * se + h.z * co, y = g.position.y + h.base;
      const sitio = `${x},${y},${z},${ctx.plano()}`;
      if (r.sitio !== sitio || r.cajas !== ctx.cajas() || r.terreno !== ctx.terreno()) { r.sitio = sitio; r.cajas = ctx.cajas(); r.terreno = ctx.terreno(); r.apoyo = apoyoEn(x, z, y, 0.35); }
      if (r.apoyo) asentar(x, z, y, r.apoyo, g.rotation.y, h.mx, h.mz, h.alto);
    }
    malla.count = n; malla.visible = n > 0;
    if (!cambio && n <= antes) return;
    escrituras++;
    for (const a of [malla.instanceMatrix, forma, tinta]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  return {
    actualizar,
    /** For checks: patches drawn last frame and buffer uploads so far. */
    estado: () => ({ manchas: malla.visible ? n : 0, escrituras }),
    malla,
  };
}
