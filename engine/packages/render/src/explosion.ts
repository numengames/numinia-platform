// explosion (EFX4): an explosion in four beats, drawn. Rules and numbers: explosion-politica.ts (pure, tested in Node).
// Cold by construction: the geometry is built once and shared; an explosion is a group of small flat shapes kept in a pool
// (EXPLOSIONES_MAX, the oldest is reused when all are busy), built the first time it is needed; an idle one is hidden; with none
// alive `actualizar` returns at once and allocates nothing. This module loads with the first request (render/index.ts keeps the
// facade), not in the first load.
// Crisp flat shapes with a dark edge (never only glow), so it reads on light and dark backgrounds. The flat blobs face the viewer and
// sit a little BEHIND the point (away from the viewer) and write no depth, so a body in front of the blast is never covered by it;
// the shock ring lies on the ground and the chunks fly in the world.
import * as THREE from "three/webgpu";
import { EXPLOSIONES_MAX, METROS_POR_UNIDAD, PIEZAS_MAX, TIEMPOS, REDUCIDO_FIN_MS, azar, estadoNuevo, explosion as estadoDe, perfilDeNivel, sacudidaPorDistancia, sitioValido, tamanoValido } from "./explosion-politica.ts";
import type { EstadoExplosion, SitioExplosion } from "./explosion-politica.ts";
import { puedeDestellar } from "./calma-politica.ts";
import { AMBAR, DORADO, TINTA } from "./paleta.ts";

export type Explosiones3D = ReturnType<typeof crearExplosiones>;
export type EntradasExplosion = {
  world: THREE.Object3D;
  /** The camera the flat blobs face: the headset's while presenting, else the page's. */
  mira: () => THREE.Object3D;
  /** «Reduce motion» (asked at every request and every frame). */
  reducido: () => boolean;
  /** The screen's flash limiter (`destellosDePantalla().pedir`), asked ONCE per explosion; without a turn it is drawn with no flash. */
  destellos?: () => boolean;
  /** True inside a headset or AR: the view is never shaken there. */
  enXR: () => boolean;
  /** Where THIS person stands (m), or null when the page does not know: decides who is near enough to feel it. */
  yo: () => { x: number; y: number; z: number } | null;
  /** The device tier (A desktop … D old phone): lower tiers draw fewer pieces. */
  nivel: () => string;
  /** EFX2's view shake — the only shake path. It refuses itself in a headset and with «reduce motion». */
  sacudir: (tam: "pequena" | "mediana") => void;
};

/** Body size over the dark edge's (the edge shows as the rim 1 − this of the radius; 0.8 = a rim a fifth of the radius). */
const BORDE_FUEGO = 0.8, BORDE_HUMO = 0.82, SUELO_Y = 0.05;
/** Height of a flat shape centred at `y` with radius `r` (m): on the ground it is lifted so its lowest point clears the floor (`base` = 0 in the air). */
const alto = (base: number, y: number, r: number): number => (base > 0 ? Math.max(y, r + base) : y);
const NEGRO = TINTA, CREMA = 0xfff8ec, COLORES_FUEGO = [AMBAR, 0xf35059, DORADO] as const, COLORES_HUMO = [0x4a4039, 0x5c5047] as const;
/** The flash's rays: 10 thin triangles from 0.4 to 1.5 of its radius (a unit star). */
function formaRayos(): THREE.Shape[] {
  const out: THREE.Shape[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, s = new THREE.Shape();
    s.moveTo(Math.cos(a - 0.06) * 0.4, Math.sin(a - 0.06) * 0.4); s.lineTo(Math.cos(a) * 1.5, Math.sin(a) * 1.5); s.lineTo(Math.cos(a + 0.06) * 0.4, Math.sin(a + 0.06) * 0.4); s.closePath();
    out.push(s);
  }
  return out;
}

type Item = {
  raiz: THREE.Group; cara: THREE.Group; suelo: THREE.Group;
  mats: THREE.MeshBasicMaterial[]; anilloMats: THREE.MeshBasicMaterial[];
  flash: THREE.Mesh[]; rayos: THREE.Group; fuego: THREE.Mesh[][]; humo: THREE.Mesh[][]; trozos: THREE.Mesh[]; anilloAire: THREE.Mesh[]; anilloSuelo: THREE.Mesh[];
  // per-explosion variation (filled at each request from its seed; no allocation after the first build)
  fx: Float32Array; fy: Float32Array; fr: Float32Array; hx: Float32Array; hy: Float32Array; hr: Float32Array; hv: Float32Array; tvx: Float32Array; tvu: Float32Array; tvaz: Float32Array;
  sitio: SitioExplosion; tamano: number; desde: number; viva: boolean; quieto: boolean; destella: boolean; nf: number; nh: number; nt: number; brillo: boolean;
};

export function crearExplosiones(o: EntradasExplosion) {
  const basico = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const geoDisco = new THREE.CircleGeometry(1, 20), geoRayos = new THREE.ShapeGeometry(formaRayos()), geoCubo = new THREE.BoxGeometry(1, 1, 1);
  const geoAnilloFino = new THREE.RingGeometry(0.955, 1, 40), geoAnilloOscuro = new THREE.RingGeometry(0.86, 1, 40);
  const items: Item[] = [];
  const ahoraM = () => performance.now();
  let semillaN = 1;
  const estado: EstadoExplosion = estadoNuevo();
  const v = new THREE.Vector3(), cam = new THREE.Vector3();

  const malla = (g: THREE.BufferGeometry, m: THREE.Material, orden: number, z = 0): THREE.Mesh => { const x = new THREE.Mesh(g, m); x.renderOrder = orden; x.position.z = z; x.visible = false; return x; };

  function crear(): Item {
    const raiz = new THREE.Group(); raiz.name = "explosion"; raiz.visible = false; raiz.frustumCulled = false;
    const cara = new THREE.Group(), suelo = new THREE.Group(); suelo.rotation.x = -Math.PI / 2; suelo.position.y = 0.03; raiz.add(cara, suelo);
    const negro = basico(NEGRO), crema = basico(CREMA), fuegoM = COLORES_FUEGO.map(basico), humoM = COLORES_HUMO.map(basico), anilloN = basico(NEGRO), anilloC = basico(CREMA);
    for (const m of [anilloN, anilloC]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    const mats = [negro, crema, ...fuegoM, ...humoM];
    // 1 · the flash: rays with a dark edge behind, a dark ring and a white disc
    const rayos = new THREE.Group(); rayos.visible = false; cara.add(rayos);
    const rayosOscuros = malla(geoRayos, negro, 6, 0.0), rayosAmbar = malla(geoRayos, fuegoM[0]!, 6, 0.002);
    rayosOscuros.scale.setScalar(1.12); rayosOscuros.visible = rayosAmbar.visible = true; rayos.add(rayosOscuros, rayosAmbar);
    const discoOscuro = malla(geoDisco, negro, 6, 0.004), discoBlanco = malla(geoDisco, crema, 6, 0.006); cara.add(discoOscuro, discoBlanco);
    // 2 · the fireball: blobs with a dark edge, a body and a highlight (the highlight only on the best tier)
    const fuego: THREE.Mesh[][] = [], humo: THREE.Mesh[][] = [];
    for (let i = 0; i < PIEZAS_MAX.fuego; i++) {
      const z = 0.01 + i * 0.006, trio = [malla(geoDisco, negro, 4, z), malla(geoDisco, fuegoM[i % 3]!, 4, z + 0.002), malla(geoDisco, crema, 4, z + 0.004)];
      cara.add(...trio); fuego.push(trio);
    }
    // 3 · the smoke: dark blobs with a darker edge
    for (let i = 0; i < PIEZAS_MAX.humo; i++) {
      const z = 0.001 + i * 0.002, par = [malla(geoDisco, negro, 3, z), malla(geoDisco, humoM[i % 2]!, 3, z + 0.001)];
      cara.add(...par); humo.push(par);
    }
    // chunks that jump (dark cubes in the world, not facing anything)
    const trozos: THREE.Mesh[] = [];
    for (let i = 0; i < PIEZAS_MAX.trozos; i++) { const t = malla(geoCubo, negro, 5); raiz.add(t); trozos.push(t); }
    // rings: the shock ring along the floor and the ring in the air, each a dark band under a cream line
    const anilloSuelo = [malla(geoAnilloOscuro, anilloN, 2, 0), malla(geoAnilloFino, anilloC, 2, 0.004)]; suelo.add(...anilloSuelo);
    const anilloAire = [malla(geoAnilloOscuro, anilloN, 2, -0.004), malla(geoAnilloFino, anilloC, 2, 0)]; cara.add(...anilloAire);
    o.world.add(raiz);
    return {
      raiz, cara, suelo, mats, anilloMats: [anilloN, anilloC], flash: [discoOscuro, discoBlanco, rayosOscuros, rayosAmbar], rayos, fuego, humo, trozos, anilloAire, anilloSuelo,
      fx: new Float32Array(PIEZAS_MAX.fuego), fy: new Float32Array(PIEZAS_MAX.fuego), fr: new Float32Array(PIEZAS_MAX.fuego),
      hx: new Float32Array(PIEZAS_MAX.humo), hy: new Float32Array(PIEZAS_MAX.humo), hr: new Float32Array(PIEZAS_MAX.humo), hv: new Float32Array(PIEZAS_MAX.humo),
      tvx: new Float32Array(PIEZAS_MAX.trozos), tvu: new Float32Array(PIEZAS_MAX.trozos), tvaz: new Float32Array(PIEZAS_MAX.trozos),
      sitio: "suelo", tamano: 1, desde: 0, viva: false, quieto: false, destella: false, nf: 0, nh: 0, nt: 0, brillo: false,
    };
  }
  const tomar = (): Item => {
    for (const m of items) if (!m.viva) return m;
    if (items.length < EXPLOSIONES_MAX) { const m = crear(); items.push(m); return m; }
    let viejo = items[0]!; for (const m of items) if (m.desde < viejo.desde) viejo = m;   // all busy: the oldest one goes
    return viejo;
  };
  const ocultar = (m: Item): void => {
    m.viva = false; m.raiz.visible = false;
    for (const t of m.flash) t.visible = false; m.rayos.visible = false;
    for (const par of m.fuego) for (const t of par) t.visible = false;
    for (const par of m.humo) for (const t of par) t.visible = false;
    for (const t of m.trozos) t.visible = false;
    for (const t of m.anilloAire) t.visible = false; for (const t of m.anilloSuelo) t.visible = false;
  };

  return {
    /** An explosion at a world point (metres), on the ground or in the air, `tamano` times a barrel's (0.5–3). `desde` = when it was asked (ms of
     * performance.now(); a late load plays it from there). Shakes the view of whoever is near through EFX2's one shake path. */
    explosion(p: { x: number; y: number; z: number }, sitio: SitioExplosion = "suelo", tamano = 1, desde = ahoraM()): void {
      if (!(p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) return;
      const reducido = o.reducido();
      if (ahoraM() - desde >= (reducido ? REDUCIDO_FIN_MS : TIEMPOS.fin)) return;     // it would be over already
      const lugar = sitioValido(sitio), t = tamanoValido(tamano), perfil = perfilDeNivel(o.nivel());
      // the shake for people near it: EFX2's `sacudir`, a size by distance (none when far or when the page does not know where it stands)
      const yo = o.yo();
      const tam = yo && !reducido && !o.enXR() ? sacudidaPorDistancia(Math.hypot(yo.x - p.x, yo.y - p.y, yo.z - p.z), t) : null;
      if (tam) o.sacudir(tam);
      const m = tomar(); ocultar(m);
      const semilla = semillaN++;
      m.sitio = lugar; m.tamano = t; m.desde = desde; m.viva = true; m.quieto = reducido; m.brillo = perfil.brillo;
      // the screen's flash turn: here, once, never per frame; a request that arrives after the flash is over asks for none
      m.destella = ahoraM() - desde < TIEMPOS.flash && puedeDestellar(reducido, o.destellos);
      m.nf = reducido ? Math.min(perfil.fuego, 6) : perfil.fuego; m.nh = reducido ? 0 : perfil.humo; m.nt = reducido ? 0 : perfil.trozos;
      const aire = lugar === "aire";
      for (let i = 0; i < PIEZAS_MAX.fuego; i++) {
        const a = (i / 8) * Math.PI * 2 + azar(semilla, i) * 0.5, d = 8 + azar(semilla, i + 20) * 22;
        m.fx[i] = Math.cos(a) * d; m.fy[i] = -(Math.sin(a) * d * (aire ? 1 : 0.6) - (aire ? 0 : 14)); m.fr[i] = 12 + azar(semilla, i + 40) * 12;   // y up, in drawing units
      }
      for (let i = 0; i < PIEZAS_MAX.humo; i++) { m.hx[i] = (azar(semilla, i + 60) - 0.5) * 60; m.hy[i] = 10 + azar(semilla, i + 80) * 30; m.hr[i] = 12 + azar(semilla, i + 100) * 12; m.hv[i] = 18 + azar(semilla, i + 120) * 22; }
      for (let i = 0; i < PIEZAS_MAX.trozos; i++) {
        const a = aire ? azar(semilla, i + 140) * Math.PI * 2 : -Math.PI / 2 + (azar(semilla, i + 140) - 0.5) * 2.2;
        m.tvx[i] = Math.cos(a) * (70 + azar(semilla, i + 160) * 90); m.tvu[i] = -Math.sin(a) * (90 + azar(semilla, i + 180) * 90); m.tvaz[i] = azar(semilla, i + 200) * Math.PI * 2;
      }
      m.rayos.rotation.z = azar(semilla, 220) * Math.PI;
      // the flat shapes face the viewer and sit a little BEHIND the point (away from them): a body in front of the blast is never covered by it
      const mira = o.mira(); mira.getWorldPosition(cam);
      v.set(p.x - cam.x, p.y - cam.y, p.z - cam.z);
      const l = v.length(), atras = Math.min(1.6, (0.5 + 0.35 * t));
      if (l > 1e-6) v.multiplyScalar(atras / l); else v.set(0, 0, 0);
      m.raiz.position.set(p.x, p.y, p.z);
      m.cara.position.set(v.x, v.y, v.z); m.cara.quaternion.copy(mira.quaternion);
      m.raiz.visible = true;
    },
    /** Once per frame: move the explosions that are alive (nothing to do, and nothing allocated, when none is). */
    actualizar(ahora: number): boolean {
      let alguna = false;
      for (const m of items) {
        if (!m.viva) continue;
        const e = estadoDe(m.sitio, ahora - m.desde, m.quieto, estado);
        if (!e.viva) { ocultar(m); continue; }
        alguna = true;
        const U = METROS_POR_UNIDAD * m.tamano, aire = m.sitio === "aire";
        for (let i = 0; i < m.mats.length; i++) m.mats[i]!.opacity = e.alfa;
        m.anilloMats[0]!.opacity = m.anilloMats[1]!.opacity = e.alfa * (1 - e.anilloK);
        // the flat shapes keep facing whoever looks (the camera may orbit while it burns)
        const mira = o.mira(); m.cara.quaternion.copy(mira.quaternion);
        // on the ground nothing may sink into the floor: a shape of radius r is lifted so its lowest point stays above it.
        // `up` = how much of the shape's own «up» is world up (1 looking level, small looking straight down), `base` = the extra height owed to the floor.
        const q = mira.quaternion, up = Math.max(0.35, 1 - 2 * (q.x * q.x + q.z * q.z)), base = aire ? 0 : Math.max(1e-4, (SUELO_Y - m.cara.position.y) / up);
        // 1 · the flash: much bigger than the blast, a dark ring and rays
        const yFlash = aire ? 0 : 14 * U;   // the flash is a split-second burst: it is not lifted
        const flash = m.destella ? e.flash : 0;
        for (const t of m.flash) t.visible = flash > 0;
        m.rayos.visible = flash > 0;
        if (flash > 0) { const R = flash * U; m.flash[0]!.position.y = m.flash[1]!.position.y = m.rayos.position.y = yFlash; m.flash[0]!.scale.setScalar(R); m.flash[1]!.scale.setScalar(R * 0.9); m.flash[2]!.scale.setScalar(R * 1.12); m.flash[3]!.scale.setScalar(R); }
        // 2 · the fireball
        const kf = e.fuegoActivo ? Math.sqrt(e.fuegoK) : 0, disp = 0.5 + e.fuegoK;
        for (let i = 0; i < PIEZAS_MAX.fuego; i++) {
          const par = m.fuego[i]!, r = e.fuegoActivo && i < m.nf ? m.fr[i]! * (0.4 + 0.8 * kf) * e.fuegoM * U : 0;
          const ver = r > U;
          par[0]!.visible = par[1]!.visible = ver; par[2]!.visible = ver && m.brillo;
          if (!ver) continue;
          const x = m.fx[i]! * disp * U, y = alto(base, m.fy[i]! * disp * U, r);
          par[0]!.position.x = par[1]!.position.x = x; par[0]!.position.y = par[1]!.position.y = y;
          par[0]!.scale.setScalar(r); par[1]!.scale.setScalar(r * BORDE_FUEGO);
          if (m.brillo) { par[2]!.position.x = x - r * 0.25; par[2]!.position.y = y + r * 0.25; par[2]!.scale.setScalar(r * 0.4); }
        }
        // 3 · the smoke rises and grows
        for (let i = 0; i < PIEZAS_MAX.humo; i++) {
          const par = m.humo[i]!, ver = e.humoActivo && i < m.nh;
          par[0]!.visible = par[1]!.visible = ver;
          if (!ver) continue;
          const k = e.humoK, x = m.hx[i]! * (0.6 + k) * U, r = m.hr[i]! * (0.6 + k * 0.9) * U, y = alto(base, (m.hy[i]! + m.hv[i]! * k * 1.6 + (aire ? 0 : 10)) * U, r);
          par[0]!.position.x = par[1]!.position.x = x; par[0]!.position.y = par[1]!.position.y = y;
          par[0]!.scale.setScalar(r); par[1]!.scale.setScalar(r * BORDE_HUMO);
        }
        // the shock ring on the ground (a flat ring along the floor) or, in the air, a ring facing the viewer
        const ver = e.anilloActivo;
        for (const t of m.anilloSuelo) t.visible = ver && !aire;
        for (const t of m.anilloAire) t.visible = ver && aire;
        if (ver) {
          const r = aire ? (14 + e.anilloK * 100) * U : (10 + e.anilloK * 120) * U;
          for (const t of aire ? m.anilloAire : m.anilloSuelo) t.scale.setScalar(r);
          if (aire) for (const t of m.anilloAire) t.position.y = 0;
        }
        // chunks that jump: a dark cube each, thrown with the prototype's speeds and a gravity (10.4 m/s² at size 1)
        for (let i = 0; i < PIEZAS_MAX.trozos; i++) {
          const t = m.trozos[i]!, ver2 = e.trozosActivo && i < m.nt;
          t.visible = ver2;
          if (!ver2) continue;
          const s = e.trozosS, h = m.tvx[i]! * s * U;
          t.position.set(Math.cos(m.tvaz[i]!) * h, (m.tvu[i]! * s - 260 * s * s) * U, Math.sin(m.tvaz[i]!) * h);
          t.scale.setScalar(5 * U);
        }
      }
      return alguna;
    },
    /** True while an explosion is alive (the power policy keeps drawing). */
    ocupado(): boolean { return items.some((m) => m.viva); },
    /** For checks: explosions alive, and explosions ever built (the pool). */
    vivas(): number { let n = 0; for (const m of items) if (m.viva) n++; return n; },
    construidas(): number { return items.length; },
  };
}
