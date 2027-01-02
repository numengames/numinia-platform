// pesca in AR (PES2) — the view: a JuegoAR (ar.ts `jugar`) that takes the immersive-ar session while you fish on your real floor.
// You look at the floor, a ring shows where the pond goes, a tap or the trigger puts it there (a soft-edged disc of water a few
// metres wide); then you cast, wait, strike and reel with the usual fishing intents — the SERVER decides the bite, the fish and the
// catch (features/pesca/server.ts, the private pond «ar-<entity>»); this file only draws what the page tells it and turns the trigger
// (or a swing of the wrist) into «cast» / «reel». Lazy: nothing of it loads outside an AR fishing session.
// Everything the page owns (the words, the placement math, the gesture reader) comes in through `OpcionesPescaAR`, so this file imports
// only three.js and the AR types (layers: render never reaches into features/).
//   cost: no per-frame allocation (scratch vectors); the pond, float, line, fish and the card are built once; the card is repainted only
//   when its text or the tension bar (5 % steps) changes; nothing animates while you are not fishing but the float's idle bob.
import * as THREE from "three/webgpu";
import type { JuegoAR, ManoAR, RayoAR } from "../../ar.ts";
import { geometriaCana, canaDeMano, MANGO_M } from "./cana.ts";
import { ACCION_CSS, LETRA_CSS, PELIGRO_CSS, CONTORNO, PELIGRO } from "../../paleta.ts";
import { hoja as hojaTinta, medidorRotulado } from "../letrero-juego.ts";
import { crearCartel, crearLienzo } from "../../lienzo-cartel.ts";
/** The reader of one rod in one hand; the page gives it (features/pesca/mano.ts), the render layer only calls it. */
export type LectorCana = { muestra(e: { t: number; punta: { x: number; y: number; z: number } | null; mirada: { x: number; z: number } | null; fase: string; cierre: number; mano?: boolean }): { lanzar: boolean; tiron: boolean; recoger: boolean }; silenciar(ahora: number, ms: number): void; reiniciar(): void };

export type FaseAR = "nada" | "espera" | "mordisqueo" | "picada" | "pelea";
export type EstadoPescaAR = { fase: FaseAR; tension: number; progreso: number; arrancada: "no" | "aviso" | "si"; pez: string;
  /** the last catch (a new object each time: the fish leaps once per catch), or null */ captura: { pez: string; color: string; rareza: string } | null };
export type Posa = { x: number; y: number; z: number };
export type OpcionesPescaAR = {
  /** The page's fishing state now (cheap; read every frame while in AR). */
  leer(): EstadoPescaAR;
  /** The line the card shows (the page owns the words): placed or not, why not (`porqueNo`: «no-suelo», «no-superficie», «listo»). */
  texto(colocado: boolean, porqueNo: string): string;
  /** Where the pond goes (features/pesca/ar.ts `posaEstanque`). */
  posa(hit: ArrayLike<number> | null, ojo: Posa, dir: { x: number; z: number }, sinHitTest: boolean, radio?: number): { ok: true; posa: Posa } | { ok: false; why: string };
  /** Where the float rests on the pond (features/pesca/ar.ts `puntoFlotador`). */
  flotador(centro: Posa, ojo: Posa, radio: number): Posa;
  /** The pond's radius on the floor (m). */
  radio: number;
  /** What to do: cast, press the reel (true) or release it (false), a short tug (a strike). The page sends the intents. */
  accion(que: "lanzar" | "recoger" | "soltar" | "tiron"): void;
  /** What a press does in this phase (features/pesca/ar.ts `ordenDePulsar`). */
  orden(fase: FaseAR): "lanzar" | "recoger" | "nada";
  /** The rod reader, one per hand (features/pesca/mano.ts `crearLectorCana`: the same one VR uses): cast, strike, reel. Absent = no rod and triggers only. */
  lector?(): LectorCana;
  /** The pond was put on the floor (or moved). */
  alColocar?(p: Posa): void;
  /** Reduced motion: no ripples or jumps, just short fades (the page's `reducido()`). */
  reducido?(): boolean;
  /** The session ended. */
  alFin?(): void;
};
export type PescaAR = JuegoAR & {
  /** For tests and the e2e: where things are and what is drawn. */
  estado(): { colocado: boolean; estanque: Posa | null; flotador: boolean; linea: boolean; cana: { base: Posa; punta: Posa } | null; lineaDesde: Posa | null; pezVolando: boolean; texto: string; ultimoPorque: string };
  /** Put the pond (as a tap does) from code: the e2e and the agents; false (and why) if there is no surface. */
  colocarAhora(): { ok: boolean; why: string };
  /** Take the pond up again (the next tap places it anew). */
  reponer(): void;
};

const UP = new THREE.Vector3(0, 1, 0);
const AGUA = 0x2f86c4;
const ANILLO_OK = CONTORNO, ANILLO_MAL = PELIGRO; // aim ring: ink, red when the spot is not valid
/** A press longer than this (ms) while not fishing moves the pond instead of casting. */
export const LARGA_MS = 700;
/** After placing, or after a press, swings are ignored for this long (ms): the hand moves when the trigger is squeezed. */
const QUIETO_MS = 350;
const PEZ_VUELO_S = 1.1;

function texturaBorde(): THREE.CanvasTexture {
  const { lienzo: c, textura: t } = crearLienzo(128, 128);
  const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,0.92)"); r.addColorStop(0.62, "rgba(255,255,255,0.85)"); r.addColorStop(1, "rgba(255,255,255,0)"); // a soft edge: the pond fades into the floor
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return t;
}

export function crearPescaAR(o: OpcionesPescaAR): PescaAR {
  const root = new THREE.Group(); root.name = "pesca-ar";
  const tex = texturaBorde();
  const R = o.radio;
  // — the ring that says where the pond goes —
  const aro = new THREE.Mesh(new THREE.RingGeometry(R * 0.96, R, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ANILLO_OK, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  aro.visible = false; root.add(aro);
  // — the pond: one disc, one draw call —
  const estanque = new THREE.Group(); estanque.name = "estanque-ar"; estanque.visible = false; root.add(estanque);
  const disco = new THREE.Mesh(new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: AGUA, map: tex, transparent: true, opacity: 0.8, depthWrite: false }));
  disco.name = "agua-estanque-ar";
  disco.position.y = 0.004; estanque.add(disco);
  const ondaMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const onda = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2), ondaMat); onda.position.y = 0.008; onda.visible = false; root.add(onda);
  // — the float, the line, the fish that leaps at a catch —
  const boya = new THREE.Group(); boya.name = "boya-ar"; boya.visible = false; root.add(boya);
  boya.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  const punta = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe5484d })); punta.position.y = 0.04; boya.add(punta);
  const lineaGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const lineaMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const linea = new THREE.Line(lineaGeo, lineaMat); linea.name = "linea-ar"; linea.visible = false; linea.frustumCulled = false; root.add(linea);
  // the rod in the hand: the same merged mesh the VR fishing holds (one draw call), base at the handle's end, tip up +y
  const canaGeo = o.lector ? geometriaCana() : null;
  const canaMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const canaMesh = new THREE.Mesh(canaGeo ?? new THREE.BufferGeometry(), canaMat); canaMesh.name = "cana-mano-ar"; canaMesh.visible = false; canaMesh.frustumCulled = false; root.add(canaMesh);
  const pezMat = new THREE.MeshBasicMaterial({ color: 0xc0c8d0 });
  const pez = new THREE.Group(); pez.visible = false; root.add(pez);
  const cuerpo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8).scale(1.8, 0.8, 0.7), pezMat); pez.add(cuerpo);
  const cola = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 6).rotateZ(Math.PI / 2).translate(-0.14, 0, 0), pezMat); pez.add(cola);
  // — the card over the pond (a headset has no page): the line to follow, the fish, the tension —
  const W = 512, H = 192, hoja = crearCartel(W, H, 0.64, 0.64 * H / W, { transparent: true, depthWrite: false });
  const ctx = hoja.lienzo.getContext("2d")!, cartel = hoja.textura, tarjeta = hoja.malla;
  tarjeta.visible = false; root.add(tarjeta);

  // — state —
  let colocado = false, porque = "", pos: Posa = { x: 0, y: 0, z: 0 }, ultimoHit: ArrayLike<number> | null = null, sinHit = false;
  const ojo = new THREE.Vector3(), mira = new THREE.Vector3(), tmp = new THREE.Vector3();
  let camara: THREE.Camera | null = null;
  let textoPuesto = "", barraPuesta = -1, ultimaCaptura: EstadoPescaAR["captura"] = null, vuelo = -1;
  let manoLinea: THREE.Vector3 | null = null, manoActiva = "right", reelMano: string | null = null, canaPunta: THREE.Vector3 | null = null, pulsadoDesde = 0, reelDown = false, tQuieto = 0;
  const lectores = new Map<string, LectorCana>();
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
  const pe = { x: 0, y: 0, z: 0 };

  function pintar(t: string, e: EstadoPescaAR): void {
    const barra = e.fase === "pelea" ? Math.round(e.tension / 5) : -1;
    if (t === textoPuesto && barra === barraPuesta) return;
    textoPuesto = t; barraPuesta = barra;
    ctx.clearRect(0, 0, W, H);
    hojaTinta(ctx, 4, 4, W - 8, H - 8, 22, 4, "gafas");
    ctx.fillStyle = e.fase === "picada" ? PELIGRO_CSS : LETRA_CSS; ctx.textAlign = "center"; ctx.font = "600 30px system-ui, sans-serif";
    // two lines at most, broken at a space near the middle
    const m = Math.floor(t.length / 2), i = t.length > 30 ? t.indexOf(" ", m) : -1, l = i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [t];
    l.forEach((s, k) => ctx.fillText(s, W / 2, (e.fase === "pelea" ? 52 : 86) + k * 38 - (l.length - 1) * 19, W - 40));
    if (e.fase === "pelea") { // the line's tension (ink, red from 80 % with «✕»); the fish's progress under it
      medidorRotulado(ctx, { x: 40, y: 120, w: W - 80, h: 16 + 8 }, Math.min(1, e.tension / 100), e.tension >= 80 ? "✕ Tensión" : "Tensión", 16, e.tension >= 80 ? PELIGRO_CSS : ACCION_CSS);
      medidorRotulado(ctx, { x: 40, y: 152, w: W - 80, h: 24 }, Math.min(1, e.progreso / 100), "Pez", 16);
    }
    cartel.needsUpdate = true;
  }

  function poner(p: Posa): void {
    pos = { x: p.x, y: p.y, z: p.z }; colocado = true;
    estanque.position.set(p.x, p.y, p.z); estanque.visible = true; aro.visible = false;
    tarjeta.visible = true; tQuieto = performance.now() + QUIETO_MS;
    lectores.forEach((l) => l.silenciar(performance.now(), QUIETO_MS));
    o.alColocar?.(pos);
  }
  function colocarAhora(): { ok: boolean; why: string } {
    if (!camara) return { ok: false, why: "no-superficie" };
    camara.getWorldPosition(ojo); camara.getWorldDirection(mira);
    const r = o.posa(ultimoHit, { x: ojo.x, y: ojo.y, z: ojo.z }, { x: mira.x, z: mira.z }, sinHit, R);
    if (!r.ok) { porque = r.why; return { ok: false, why: r.why }; }
    poner(r.posa); porque = ""; return { ok: true, why: "" };
  }
  function reponer(): void { colocado = false; reelMano = null; reelDown = false; canaMesh.visible = false; estanque.visible = false; boya.visible = false; linea.visible = false; onda.visible = false; tarjeta.visible = true; barraPuesta = -2; }

  return {
    root,
    superficie(hit, cam, sinHitTest) {
      camara = cam; ultimoHit = hit ? hit.elements : null; sinHit = sinHitTest;
      if (colocado) return;
      cam.getWorldPosition(ojo); cam.getWorldDirection(mira);
      const r = o.posa(ultimoHit, { x: ojo.x, y: ojo.y, z: ojo.z }, { x: mira.x, z: mira.z }, sinHitTest, R);
      porque = r.ok ? "listo" : r.why;
      aro.visible = true; (aro.material as THREE.MeshBasicMaterial).color.setHex(r.ok ? ANILLO_OK : ANILLO_MAL);
      if (r.ok) aro.position.set(r.posa.x, r.posa.y + 0.006, r.posa.z); else if (hit) { aro.position.setFromMatrixPosition(hit); aro.position.y += 0.006; } else aro.visible = false;
    },
    pulsar(_rayo: RayoAR | null, _cam: THREE.Camera) {
      pulsadoDesde = performance.now();
      if (_rayo?.lado === "left" || _rayo?.lado === "right") manoActiva = _rayo.lado; // the rod is in the hand that pressed
      if (!colocado) return;
      const e = o.leer(), que = o.orden(e.fase);
      if (que === "recoger" && reelMano) return; // a bare hand already reels: its pinch's select is the same gesture
      if (que === "recoger") { reelDown = true; o.accion("recoger"); tQuieto = performance.now() + QUIETO_MS; }
      // «lanzar» waits for the release: a long press moves the pond instead (see `soltar`)
    },
    soltar(_rayo: RayoAR | null, _cam: THREE.Camera) {
      const ahora = performance.now();
      if (!colocado) { colocarAhora(); return; } // a tap puts the pond where the ring is (the press began before the ring was green? then nothing)
      if (reelMano) return; // the hand's own opening lets go (mandos)
      if (reelDown) { reelDown = false; o.accion("soltar"); return; }
      const e = o.leer();
      if (o.orden(e.fase) === "lanzar" && pulsadoDesde > 0) {
        if (ahora - pulsadoDesde >= LARGA_MS) reponer(); else { o.accion("lanzar"); tQuieto = ahora + QUIETO_MS; }
      }
    },
    mandos(m: ManoAR[], t: number) {
      if (!o.lector) return;
      const e = o.leer(), ahora = performance.now();
      let canaDe: ManoAR | null = null;
      for (const h of m) {
        v0.setFromMatrixPosition(h.grip); v1.copy(h.apunta ?? tmp.set(0, 0, -1).transformDirection(h.grip));
        if (!manoLinea) manoLinea = new THREE.Vector3();
        manoLinea.copy(v0); // without a rod, the line leaves the hand
        if (h.lado === manoActiva) canaDe = h;
        if (!colocado) continue;
        // the rod of this hand, by the SAME function the VR rod uses; a point 1 m along it is what the gestures read (a flick moves it far faster than the hand)
        const palma = h.palma ?? v0, c = canaDeMano({ x: palma.x, y: palma.y, z: palma.z }, { x: v1.x, y: v1.y, z: v1.z }, { x: mira.x, z: mira.z });
        pe.x = c.base.x + c.dir.x * (MANGO_M + 1); pe.y = c.base.y + c.dir.y * (MANGO_M + 1); pe.z = c.base.z + c.dir.z * (MANGO_M + 1);
        let l = lectores.get(h.lado); if (!l) { l = o.lector(); lectores.set(h.lado, l); }
        const r = l.muestra({ t, punta: { ...pe }, mirada: { x: mira.x, z: mira.z }, fase: e.fase, cierre: h.cerrada ? 1 : 0, mano: h.mano });
        if (ahora >= tQuieto) {
          if (r.lanzar) { manoActiva = h.lado; o.accion("lanzar"); tQuieto = ahora + QUIETO_MS; }
          else if (r.tiron) { manoActiva = h.lado; o.accion("tiron"); tQuieto = ahora + QUIETO_MS; }
        }
        // the reel: a closed hand (fist, pinch, trigger) at the bite or in the fight, held; open = slack. A trigger's own select does the same, once.
        if (r.recoger && !reelDown && e.fase !== "nada") { reelDown = true; reelMano = h.lado; manoActiva = h.lado; o.accion("recoger"); tQuieto = ahora + QUIETO_MS; }
        else if (!r.recoger && reelMano === h.lado) { reelDown = false; reelMano = null; o.accion("soltar"); }
      }
      // the rod: in the hand that cast or pressed last (the right one until then), pointing where that hand points
      if (colocado) {
        const h = canaDe ?? m.find((x) => x.lado === "right") ?? m[0];
        if (h) {
          if (h.lado !== manoActiva) manoActiva = h.lado;
          const palma = h.palma ?? v0.setFromMatrixPosition(h.grip);
          const ap = h.apunta ?? tmp.set(0, 0, -1).transformDirection(h.grip);
          const c = canaDeMano({ x: palma.x, y: palma.y, z: palma.z }, { x: ap.x, y: ap.y, z: ap.z }, { x: mira.x, z: mira.z });
          canaMesh.position.set(c.base.x, c.base.y, c.base.z);
          canaMesh.quaternion.setFromUnitVectors(UP, tmp.set(c.dir.x, c.dir.y, c.dir.z));
          (canaPunta ??= new THREE.Vector3()).set(c.punta.x, c.punta.y, c.punta.z);
          canaMesh.visible = true;
        } else { canaMesh.visible = false; canaPunta = null; }
      }
    },
    update(dt: number, cam: THREE.Camera) {
      camara = cam;
      const e = o.leer(), ahora = performance.now() / 1000;
      cam.getWorldPosition(ojo); cam.getWorldDirection(mira);
      pintar(o.texto(colocado, porque), e);
      canaMesh.visible = canaMesh.visible && colocado;
      if (!colocado) { canaMesh.visible = false; tarjeta.visible = true; tarjeta.position.set(ojo.x + mira.x * 1.1, ojo.y - 0.25, ojo.z + mira.z * 1.1); tarjeta.rotation.y = Math.atan2(ojo.x - tarjeta.position.x, ojo.z - tarjeta.position.z); return; }
      tarjeta.position.set(pos.x, pos.y + 0.55, pos.z); tarjeta.rotation.y = Math.atan2(ojo.x - pos.x, ojo.z - pos.z); // faces you, turning only about the vertical
      const pescando = e.fase !== "nada";
      const origenLinea = canaMesh.visible && canaPunta ? canaPunta : manoLinea; // the line leaves the rod's tip
      boya.visible = pescando; linea.visible = pescando && !!origenLinea;
      if (pescando) {
        const f = o.flotador(pos, { x: ojo.x, y: ojo.y, z: ojo.z }, R), calma = o.reducido?.() ?? false;
        let dx = 0, dz = 0, dy = 0.012 * Math.sin(ahora * 2.2);
        if (e.fase === "mordisqueo") dy = -0.015 * (0.5 + 0.5 * Math.sin(ahora * 14));
        else if (e.fase === "picada") dy = -0.05;
        else if (e.fase === "pelea" && !calma) { const k = 0.25 + 0.5 * (1 - e.progreso / 100); dx = Math.cos(ahora * 1.7) * k * R * 0.5; dz = Math.sin(ahora * 2.3) * k * R * 0.5; dy = 0.01 * Math.sin(ahora * 9); }
        boya.position.set(f.x + dx, f.y + 0.01 + dy, f.z + dz);
        onda.position.set(boya.position.x, pos.y + 0.008, boya.position.z);
        const vivo = !calma && (e.fase === "picada" || e.fase === "pelea" || e.fase === "mordisqueo");
        onda.visible = vivo;
        if (vivo) {
          const c = (ahora * (e.fase === "pelea" ? 1.6 : 0.9)) % 1;
          const margen = Math.max(0, R - Math.hypot(boya.position.x - pos.x, boya.position.z - pos.z));
          onda.scale.setScalar(Math.min(0.06 + c * 0.35, margen));
          ondaMat.opacity = 0.7 * (1 - c);
          ondaMat.color.setHex(e.fase === "pelea" && e.tension >= 80 ? PELIGRO : 0xffffff);
        }
        if (linea.visible) { const p = lineaGeo.attributes.position as THREE.BufferAttribute; p.setXYZ(0, origenLinea!.x, origenLinea!.y, origenLinea!.z); p.setXYZ(1, boya.position.x, boya.position.y + 0.04, boya.position.z); p.needsUpdate = true; lineaMat.color.setHex(e.tension >= 80 ? PELIGRO : 0xffffff); }
      } else onda.visible = false;
      // the catch: the fish leaps from the pond to you, once
      if (e.captura && e.captura !== ultimaCaptura) {
        ultimaCaptura = e.captura;
        if (/^#[0-9a-fA-F]{6}$/.test(e.captura.color)) pezMat.color.set(e.captura.color); else pezMat.color.setHex(e.captura.rareza === "legendaria" ? 0xf0c35b : e.captura.rareza === "rara" ? 0x7aa2f7 : 0xc0c8d0);
        vuelo = 0; pez.visible = true;
      }
      if (vuelo >= 0) {
        vuelo += dt;
        const k = Math.min(1, vuelo / (o.reducido?.() ? 0.4 : PEZ_VUELO_S));
        if (o.reducido?.()) { pezMat.opacity = 1 - k; pezMat.transparent = true; pez.position.set(pos.x, pos.y + 0.3, pos.z); } else {
          // an arc: from the pond toward your eyes, rising and falling
          pez.position.set(pos.x + (ojo.x + mira.x * 0.5 - pos.x) * k, pos.y + (ojo.y - 0.3 - pos.y) * k + Math.sin(k * Math.PI) * 0.6, pos.z + (ojo.z + mira.z * 0.5 - pos.z) * k);
          pez.rotation.y = Math.atan2(ojo.x - pos.x, ojo.z - pos.z) - Math.PI / 2; pez.rotation.z = Math.cos(k * Math.PI) * 0.9;
        }
        if (k >= 1) { vuelo = -1; pez.visible = false; pezMat.opacity = 1; pezMat.transparent = false; }
      }
    },
    fin() {
      for (const m of [disco.material, aro.material, ondaMat, lineaMat, pezMat, canaMat, tarjeta.material, ...[boya.children[0], punta].map((x) => (x as THREE.Mesh).material)] as THREE.Material[]) m.dispose();
      for (const g of [...(canaGeo ? [canaGeo] : []), disco.geometry, aro.geometry, onda.geometry, lineaGeo, cuerpo.geometry, cola.geometry, tarjeta.geometry, (boya.children[0] as THREE.Mesh).geometry, punta.geometry]) g.dispose();
      tex.dispose(); cartel.dispose();
      o.alFin?.();
    },
    estado: () => ({ colocado, estanque: colocado ? { ...pos } : null, flotador: boya.visible, linea: linea.visible, cana: canaMesh.visible && canaPunta ? { base: { x: canaMesh.position.x, y: canaMesh.position.y, z: canaMesh.position.z }, punta: { x: canaPunta.x, y: canaPunta.y, z: canaPunta.z } } : null, lineaDesde: linea.visible ? (() => { const a = lineaGeo.attributes.position as THREE.BufferAttribute; return { x: a.getX(0), y: a.getY(0), z: a.getZ(0) }; })() : null, pezVolando: pez.visible, texto: textoPuesto, ultimoPorque: porque }),
    colocarAhora,
    reponer,
  };
}
