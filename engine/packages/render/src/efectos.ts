// efectos (EFX2): the hit mark and the view shake, drawn. Rules and numbers: efectos-politica.ts (pure, tested in Node).
// Cold by construction: the geometry is built once and shared; a mark is a small group kept in a pool (MARCAS_MAX, the oldest
// is reused when all are busy); an idle mark is hidden; with no mark and no shake `actualizar`/`aplicarCamara` return at once
// and allocate nothing. This module loads with the first request (render/index.ts keeps the facade), not in the first load.
// The mark is placed AT the hit point (a little in front of it, towards the viewer) and is small (≤ 0.45 m): crisp shapes on a
// dark backing (it reads on light and dark backgrounds), a ring across it and sparks flying out. It never hides the thing hit.
import * as THREE from "three/webgpu";
import { MARCAS, MARCAS_MAX, MARCA_ADELANTE_M, SACUDIDAS, SACUDIDA_ANGULO_POR_M, SACUDIDA_TOPE, chispa, escalaPorFov, fuerzaDeSacudida, marca, puedeSacudir, sacudida } from "./efectos-politica.ts";
import type { EstadoMarca, FuerzaGolpe, Sacudida, TamanoSacudida } from "./efectos-politica.ts";
import { TINTA } from "./paleta.ts";

export type Efectos3D = ReturnType<typeof crearEfectos>;
export type EntradasEfectos = {
  world: THREE.Object3D;
  /** The camera that SHAKES (the page's own; never a headset's). */
  camera: THREE.PerspectiveCamera;
  /** The camera marks face: the headset's while presenting, else the page's. */
  mira: () => THREE.Object3D;
  /** «Reduce motion» (asked at every request and every frame: the person may change it any time). */
  reducido: () => boolean;
  /** True inside a headset or AR: the view is never shaken there. */
  enXR: () => boolean;
};

const RADIO_FONDO = 0.3, RADIO_ESTRELLA = 0.26, RADIO_INTERIOR = 0.1, ANILLO_DENTRO = 0.17, ANILLO_FUERA = 0.215;

/** The 8-point star of the mark (crisp, flat colour). */
function formaEstrella(): THREE.Shape {
  const s = new THREE.Shape(), puntas = 8;
  for (let i = 0; i < puntas * 2; i++) {
    const r = i % 2 === 0 ? RADIO_ESTRELLA : RADIO_INTERIOR, a = (i / (puntas * 2)) * Math.PI * 2 + Math.PI / 8;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}
/** A spark: a short fat diamond pointing along +x. */
function formaChispa(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.025, 0); s.lineTo(0, 0.022); s.lineTo(0.075, 0); s.lineTo(0, -0.022); s.closePath();
  return s;
}

type Marca = { grupo: THREE.Group; mats: THREE.MeshBasicMaterial[]; chispas: THREE.Mesh[]; fuerza: FuerzaGolpe; desde: number; viva: boolean; quieto: boolean; semilla: number };

export function crearEfectos(o: EntradasEfectos) {
  const basico = (color: number, opacidad: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const geoFondo = new THREE.CircleGeometry(RADIO_FONDO, 20), geoEstrella = new THREE.ShapeGeometry(formaEstrella()), geoAnillo = new THREE.RingGeometry(ANILLO_DENTRO, ANILLO_FUERA, 28), geoChispa = new THREE.ShapeGeometry(formaChispa());
  const NEGRO = TINTA, ESTRELLA = 0xfff0b8, ANILLO = 0xff6a2b, CHISPA_A = 0xffffff, CHISPA_B = 0xffc43a;
  const marcas: Marca[] = [];
  const ahoraM = () => performance.now();

  function crearMarca(): Marca {
    const grupo = new THREE.Group(); grupo.name = "marca-golpe"; grupo.visible = false;
    const fondo = basico(NEGRO, 0.7), estrella = basico(ESTRELLA, 1), anillo = basico(ANILLO, 1), chispaA = basico(CHISPA_A, 1), chispaB = basico(CHISPA_B, 1);
    const a = new THREE.Mesh(geoFondo, fondo), b = new THREE.Mesh(geoEstrella, estrella), c = new THREE.Mesh(geoAnillo, anillo);
    a.renderOrder = 11; b.renderOrder = 12; c.position.z = 0.002; c.renderOrder = 13; b.position.z = 0.001;
    grupo.add(a, b, c);
    const chispas: THREE.Mesh[] = [];
    for (let i = 0; i < MARCAS.fuerte.chispas; i++) { const m = new THREE.Mesh(geoChispa, i % 2 === 0 ? chispaA : chispaB); m.renderOrder = 14; m.position.z = 0.003; m.visible = false; grupo.add(m); chispas.push(m); }
    grupo.frustumCulled = false; o.world.add(grupo);
    return { grupo, mats: [fondo, estrella, anillo, chispaA, chispaB], chispas, fuerza: "normal", desde: 0, viva: false, quieto: false, semilla: 0 };
  }
  const tomar = (): Marca => {
    for (const m of marcas) if (!m.viva) return m;
    if (marcas.length < MARCAS_MAX) { const m = crearMarca(); marcas.push(m); return m; }
    let viejo = marcas[0]!; for (const m of marcas) if (m.desde < viejo.desde) viejo = m;   // all busy: the oldest one goes
    return viejo;
  };
  let semillaN = 1;
  const estado: EstadoMarca = { viva: false, escala: 0, opacidad: 0, chispas: 0 };
  const v = new THREE.Vector3(), cam = new THREE.Vector3();

  // ---- the shake: one at a time; a new one replaces the one playing only when it is at least as strong as what is left of it ----
  let sac: { tam: TamanoSacudida; desde: number; semilla: number } | null = null;
  const fuera: Sacudida = { dx: 0, dy: 0, roll: 0 };

  return {
    /** Put a hit mark at a world point (metres). `desde` = when it was asked (ms of performance.now(); a late load plays it from there). */
    marcaGolpe(p: { x: number; y: number; z: number }, fuerza: FuerzaGolpe = "normal", desde = ahoraM()): void {
      if (!(MARCAS[fuerza] && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) return;
      if (ahoraM() - desde >= MARCAS[fuerza].dura) return;               // it would be over already
      const m = tomar();
      m.fuerza = fuerza; m.desde = desde; m.viva = true; m.quieto = o.reducido(); m.semilla = semillaN++;
      const mira = o.mira(); mira.getWorldPosition(cam);
      v.set(cam.x - p.x, cam.y - p.y, cam.z - p.z);
      const l = v.length();
      if (l > 1e-6) v.multiplyScalar(MARCA_ADELANTE_M / l); else v.set(0, 0, 0);
      m.grupo.position.set(p.x + v.x, p.y + v.y, p.z + v.z);
      m.grupo.quaternion.copy(mira.quaternion);
      m.grupo.rotateZ(((m.semilla * 0.7) % 1) * 0.6 - 0.3);               // each mark is turned a little differently
      m.grupo.scale.setScalar(0.001);
      m.grupo.visible = true;
      for (let i = 0; i < m.chispas.length; i++) m.chispas[i]!.visible = false;
    },
    /** Shake the world view in a size (none inside a headset or with «reduce motion»). Returns whether it plays. */
    sacudir(tam: TamanoSacudida, desde = ahoraM()): boolean {
      if (!SACUDIDAS[tam] || !puedeSacudir(o.enXR(), o.reducido())) return false;
      const ahora = ahoraM();
      if (ahora - desde >= SACUDIDAS[tam].dur * 1000) return false;
      if (sac && fuerzaDeSacudida(sac.tam, (ahora - sac.desde) / 1000) > fuerzaDeSacudida(tam, (ahora - desde) / 1000)) return false;
      sac = { tam, desde, semilla: semillaN++ };
      return true;
    },
    /** Once per frame: move the marks that are alive (nothing to do, and nothing allocated, when none is). */
    actualizar(ahora: number): boolean {
      let alguna = false;
      for (const m of marcas) {
        if (!m.viva) continue;
        const e = marca(m.fuerza, ahora - m.desde, m.quieto, estado);
        if (!e.viva) { m.viva = false; m.grupo.visible = false; continue; }
        alguna = true;
        const perfil = MARCAS[m.fuerza];
        m.grupo.scale.setScalar(Math.max(0.001, e.escala));
        m.mats[0]!.opacity = 0.7 * e.opacidad; m.mats[1]!.opacity = e.opacidad; m.mats[2]!.opacity = e.opacidad; m.mats[3]!.opacity = e.opacidad; m.mats[4]!.opacity = e.opacidad;
        // sparks fly out in the mark's own plane (the mark faces the viewer): from the ring to ~2.4 × its radius
        for (let i = 0; i < m.chispas.length; i++) {
          const s = m.chispas[i]!;
          if (i >= perfil.chispas || e.chispas <= 0) { s.visible = false; continue; }
          const c = chispa(i, perfil.chispas, m.semilla), r = RADIO_ESTRELLA * (0.7 + 1.7 * c.alcance * e.chispas);
          s.visible = true; s.position.set(Math.cos(c.angulo) * r, Math.sin(c.angulo) * r, 0.003); s.rotation.z = c.angulo;
          s.scale.setScalar(1.3 - 0.6 * e.chispas);
        }
      }
      return alguna;
    },
    /** After the camera was placed for this frame: shake it (position and roll; its own frame). Never in a headset, never with «reduce motion». */
    aplicarCamara(ahora: number): void {
      if (!sac) return;
      if (!puedeSacudir(o.enXR(), o.reducido())) { sac = null; return; }
      const t = (ahora - sac.desde) / 1000;
      if (t >= SACUDIDAS[sac.tam].dur) { sac = null; return; }
      sacudida(sac.tam, t, sac.semilla, fuera);
      const k = escalaPorFov(o.camera.fov), c = o.camera;
      const dx = Math.max(-SACUDIDA_TOPE.dx, Math.min(SACUDIDA_TOPE.dx, fuera.dx * k)), dy = Math.max(-SACUDIDA_TOPE.dy, Math.min(SACUDIDA_TOPE.dy, fuera.dy * k));
      v.set(dx, dy, 0).applyQuaternion(c.quaternion);
      c.position.add(v);
      c.rotateX(dy * SACUDIDA_ANGULO_POR_M); c.rotateY(dx * SACUDIDA_ANGULO_POR_M);   // the look-at point moves more than the camera
      c.rotateZ(Math.max(-SACUDIDA_TOPE.roll, Math.min(SACUDIDA_TOPE.roll, fuera.roll)));
    },
    /** True while a mark is alive or a shake plays (the power policy keeps drawing). */
    ocupado(): boolean { return sac !== null || marcas.some((m) => m.viva); },
    /** For checks: marks alive, marks ever built (the pool), and the shake playing now. */
    marcasVivas(): number { let n = 0; for (const m of marcas) if (m.viva) n++; return n; },
    marcasConstruidas(): number { return marcas.length; },
    sacudidaActual(): TamanoSacudida | null { return sac?.tam ?? null; },
  };
}
