// C5: the object card in VR — a flat panel (one canvas, one draw call) about 1.1 m in front of you with big buttons you
// point at with the controller's ray or a hand's ray (the same `Panel` interface the dialogue and «Salir de VR» use; manos.ts
// is not touched). Loaded on demand by vr.ts the first time an object is picked in a session: desktop never fetches it.
// render only draws and reports the press; the page runs the builder's own verbs (apps/plaza/constructor-xr.ts).
import * as THREE from "three/webgpu";
import type { Panel } from "./manos.ts";
import { colocarDelante, crearSitioMovido } from "./panel-movible.ts";
import { PANEL, fondoGafas, pintarAsa, recortar, superficie } from "./vr-pintura.ts";
import { lienzo } from "./vr-lienzo.ts";

export type AccionFichaVR = "mover" | "girar" | "mas" | "menos" | "duplicar" | "anclar" | "borrar" | "cerrar";
export type DatosFichaVR = { titulo: string; anclado: boolean };
/** Canvas size and the button grid (4 × 2 cells; ≥ 10° of arc each at 1.1 m, headset guidelines ask ≥ 3°). C6: the canvas is the old 768 × 432 body (`FICHA_CUERPO_H`,
 *  where X0/Y0/CW/CH/GAP are measured) under a strip of `FICHA_ASA_H` px with the shared handle (`asa`, `pintarAsa`). */
export const FICHA_W = 768, FICHA_CUERPO_H = 432, FICHA_ASA_H = 84, FICHA_H = FICHA_CUERPO_H + FICHA_ASA_H, COLS = 4, X0 = 24, Y0 = 128, CW = 168, CH = 132, GAP = 16;
/** The handle's row id: never a cell (cells are 1..8). */
export const ID_ASA_FICHA = 9;
export const FICHA_ANCHO_M = 0.9; // the plane's width in metres
/** Where the card sits, from the eyes and the flat direction of the gaze: DIST_M ahead, DESVIO_RAD to the left, BAJO_M below the eyes
 *  (the ray to the thing you work on, straight ahead, must not cross it, and the right hand stays clear). Pure: world coordinates in, out. */
export const FICHA_DIST_M = 0.9, FICHA_DESVIO_RAD = 0.5, FICHA_BAJO_M = 0.42;
/** v13: the card follows your head — once it is more than this many degrees off your line of sight it comes back (it used to stay
 *  where it opened: turn round and it was behind you, «Cerrar» out of reach). */
export const FICHA_SEGUIR_GRADOS = 55, FICHA_VUELTA_S = 0.2;
type V3 = { x: number; y: number; z: number };
export const puntoFicha = (ojo: V3, mira: V3): V3 => colocarDelante(ojo, mira, { dist: FICHA_DIST_M, bajo: FICHA_BAJO_M, giro: FICHA_DESVIO_RAD }); // C9: the shared rule, turned to the left
/** The angle (degrees) between where you look and the point `p`. Pure. */
export function gradosDeLaMirada(ojo: V3, mira: V3, p: V3): number {
  const vx = p.x - ojo.x, vy = p.y - ojo.y, vz = p.z - ojo.z, l = Math.hypot(vx, vy, vz), m = Math.hypot(mira.x, mira.y, mira.z);
  if (l < 1e-6 || m < 1e-6) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (vx * mira.x + vy * mira.y + vz * mira.z) / (l * m)))) * 180) / Math.PI;
}
/** «Borrar» asks twice: the second press must come within this long (ms) of the first. */
export const BORRAR_CONFIRMA_MS = 3000;

/** The cells in order (1..8): the label under each, and whether it is the dangerous one. */
export function celdasFicha(d: DatosFichaVR, pideBorrar = false): { id: AccionFichaVR; etiqueta: string; peligro?: boolean }[] {
  return [
    { id: "mover", etiqueta: "Mover" }, { id: "girar", etiqueta: "Girar 15°" }, { id: "mas", etiqueta: "Escalar +" }, { id: "menos", etiqueta: "Escalar −" },
    { id: "duplicar", etiqueta: "Duplicar" }, { id: "anclar", etiqueta: d.anclado ? "Soltar" : "Anclar" },
    { id: "borrar", etiqueta: pideBorrar ? "¿Seguro?" : "Borrar", peligro: true }, { id: "cerrar", etiqueta: "Cerrar" },
  ];
}

/** The handle's box on the canvas: the whole strip on top (its lit frame may reach 28 px beyond each side, still inside the canvas). */
export const cajaAsaFicha = (): { x: number; y: number; w: number; h: number } => ({ x: 48, y: 0, w: FICHA_W - 96, h: FICHA_ASA_H });
/** The row under a canvas point (px, 0,0 at the top left of the WHOLE canvas): the handle (ID_ASA_FICHA), a cell (1..8) or 0. Pure. */
export const filaFicha = (x: number, y: number): number => (y >= 0 && y < FICHA_ASA_H && x >= 0 && x <= FICHA_W ? ID_ASA_FICHA : celdaEn(x, y - FICHA_ASA_H));
/** C6: does the card ease back to your line of sight this frame? Never once a hand moved it (until it closes) nor while a hand holds it;
 *  otherwise as before (v13): once you have turned `FICHA_SEGUIR_GRADOS` away, and until it is back in view. Pure. */
export function fichaSigue(e: { movida: boolean; agarrada: boolean; siguiendo: boolean }, grados: number): boolean {
  if (e.movida || e.agarrada) return false;
  return e.siguiendo || grados >= FICHA_SEGUIR_GRADOS;
}

/** Which cell (1..8) a point of the BODY (px, the old canvas without the handle's strip) falls in; 0 for the gaps, the title and outside. Pure. */
export function celdaEn(x: number, y: number): number {
  const c = Math.floor((x - X0) / (CW + GAP)), f = Math.floor((y - Y0) / (CH + GAP));
  if (c < 0 || c >= COLS || f < 0 || f > 1) return 0;
  const dx = (x - X0) - c * (CW + GAP), dy = (y - Y0) - f * (CH + GAP);
  return dx <= CW && dy <= CH ? f * COLS + c + 1 : 0;
}

/** `cabeza()` says where the eyes are and where they look now (world); the card places itself from it. */
export function crearFichaVR(rig: THREE.Object3D, alPulsar: (a: AccionFichaVR) => void, cabeza: () => { ojo: V3; mira: V3 }) {
  const { g, tex, malla } = lienzo(FICHA_W, FICHA_H, FICHA_ANCHO_M);
  malla.visible = false; rig.add(malla);
  let pedida = false, cede = false, siguiendo = false; // asked by the page / stepping aside for the VR menu / easing back to your line of sight
  const sitio = crearSitioMovido(); // C6: once a hand moved it, it stays where it was put until it closes (no more following the head)
  const ver = (): void => { malla.visible = pedida && !cede; if (!malla.visible) sitio.agarra(false); /* hidden while held: nobody holds it */ };
  const aqui = new THREE.Vector3(), alli = new THREE.Vector3();
  const colocar = (m: THREE.Object3D): void => { // in front of you, low and to the left, facing the eyes (the card is born and returns here only if it was not moved)
    const { ojo, mira } = cabeza(), t = puntoFicha(ojo, mira);
    alli.set(t.x, t.y, t.z); rig.worldToLocal(alli); m.position.copy(alli);
    m.lookAt(ojo.x, ojo.y, ojo.z);
  };
  let datos: DatosFichaVR = { titulo: "", anclado: false }, encima = 0, encimaEn = 0, pideHasta = 0, firma = "";

  function pintar(): void {
    const ahora = performance.now(), sobre = ahora - encimaEn < 120 ? encima : 0, pide = ahora < pideHasta;
    const idioma = typeof document !== "undefined" ? document.documentElement?.lang ?? "" : "";
    const estadoAsa = sitio.agarrada ? "agarrado" : sobre === ID_ASA_FICHA ? "encima" : "reposo";
    const f = JSON.stringify([datos, sobre, pide, estadoAsa, idioma]);
    if (f === firma) return;
    firma = f;
    fondoGafas(g, FICHA_W, FICHA_H);
    pintarAsa(g, cajaAsaFicha(), estadoAsa, idioma, { pastilla: "izquierda" });
    g.save(); g.translate(0, FICHA_ASA_H); // the old 768 × 432 card, under the handle
    g.fillStyle = PANEL.texto; g.font = "bold 40px sans-serif"; g.fillText(recortar(g, datos.titulo || "Objeto", FICHA_W - 48), 24, 62);
    g.fillStyle = PANEL.suave; g.font = "24px sans-serif"; g.fillText("Gatillo: elegir · mantenlo sobre algo: moverlo · B: dejar de construir", 24, 104, FICHA_W - 48);
    celdasFicha(datos, pide).forEach((cel, i) => {
      const x = X0 + (i % COLS) * (CW + GAP), y = Y0 + Math.floor(i / COLS) * (CH + GAP), sel = sobre === i + 1;
      const confirma = cel.peligro && pide;
      superficie(g, { x, y, w: CW, h: CH }, 0, sel, confirma ? PANEL.peligro : PANEL.fila, cel.peligro ? PANEL.peligro : PANEL.borde);
      g.fillStyle = confirma ? PANEL.inversa : cel.peligro ? PANEL.peligro : PANEL.texto; g.font = "bold 30px sans-serif"; g.textAlign = "center";
      g.fillText(cel.etiqueta, x + CW / 2, y + CH / 2 + 10); g.textAlign = "start";
    });
    g.restore();
    tex.needsUpdate = true;
  }

  const panel: Panel = {
    malla,
    fila(uv) { return filaFicha(uv.x * FICHA_W, (1 - uv.y) * FICHA_H); },
    encima(n) { encima = n; encimaEn = performance.now(); pintar(); },
    pulsar(n) {
      if (n === ID_ASA_FICHA) return; // the handle is held, not pressed
      const cel = celdasFicha(datos)[n - 1];
      if (!cel) return;
      if (cel.id === "borrar") { // twice, like «Salir de VR»: a stray press never deletes
        if (performance.now() >= pideHasta) { pideHasta = performance.now() + BORRAR_CONFIRMA_MS; pintar(); return; }
        pideHasta = 0;
      }
      alPulsar(cel.id); firma = ""; pintar();
    },
    // C6: vr.ts's one drag manager moves the card through these three
    asa: {
      fila: ID_ASA_FICHA,
      pos: () => { malla.updateWorldMatrix(true, false); malla.getWorldPosition(aqui); return { x: aqui.x, y: aqui.y, z: aqui.z }; },
      poner(p, o) { // upright, facing the head, where the hand says; it stays there (no following the head any more)
        alli.set(p.x, p.y, p.z); rig.worldToLocal(alli); malla.position.copy(alli);
        malla.lookAt(o.x, p.y, o.z);
        sitio.poner();
      },
      agarra(si) { sitio.agarra(si); if (si) siguiendo = false; if (si) { encima = ID_ASA_FICHA; encimaEn = performance.now(); } pintar(); },
    },
  };
  return {
    panel,
    get visible() { return malla.visible; },
    /** C7: asked by the page (it may be hidden for a moment while the VR menu is up). */
    get abierta() { return pedida; },
    /** C7: it was put at a spot the player or the world chose: counts as moved, so it stays there instead of following the head (until it closes). */
    fijar(): void { sitio.marcar(); siguiendo = false; },
    /** C7: back to its own place: in front of you, low and to the left, and following the head again. */
    nacer(): void { sitio.olvidar(); siguiendo = false; colocar(malla); firma = ""; pintar(); },
    mostrar(d: DatosFichaVR): void { const abria = !pedida; datos = d; pedida = true; if (abria) { sitio.olvidar(); colocar(malla); pideHasta = 0; siguiendo = false; } ver(); firma = ""; pintar(); },
    ocultar(): void { pedida = false; sitio.olvidar(); ver(); encima = 0; pideHasta = 0; siguiendo = false; },
    /** The VR menu opens in front of you: the card steps aside (one thing in front of you) and comes back where you look when it closes. */
    ceder(si: boolean): void { if (si === cede) return; cede = si; if (!si && pedida && !sitio.movida) { colocar(malla); siguiendo = false; } ver(); },
    /** Each frame while shown (v13): once you have turned away (> FICHA_SEGUIR_GRADOS) the card eases back to your line of sight; while
     *  it is in view it never moves, so the buttons do not slide from under the pointer. C6: never once a hand moved it (until it closes). */
    seguir(ojo: V3, mira: V3, dt: number): void {
      if (!malla.visible) return;
      malla.getWorldPosition(aqui);
      if (!fichaSigue({ movida: sitio.movida, agarrada: sitio.agarrada, siguiendo }, gradosDeLaMirada(ojo, mira, aqui))) { siguiendo = false; return; }
      siguiendo = true;
      const t = puntoFicha(ojo, mira); alli.set(t.x, t.y, t.z);
      aqui.lerp(alli, 1 - Math.exp(-dt / FICHA_VUELTA_S));
      if (aqui.distanceToSquared(alli) < 0.0009) { aqui.copy(alli); siguiendo = false; }
      malla.parent!.worldToLocal(aqui); malla.position.copy(aqui);
      malla.lookAt(ojo.x, ojo.y, ojo.z);
    },
    /** Each frame while shown: the highlight fades once the ray leaves; «¿Seguro?» goes back after BORRAR_CONFIRMA_MS. */
    tick(): void { if (malla.visible) pintar(); },
    /** For checks: the centre of cell n in the world, and what the panel says. */
    celdaMundo(n: number): { x: number; y: number; z: number } | null {
      if (!malla.visible || n < 1 || (n > 8 && n !== ID_ASA_FICHA)) return null; // n = a cell (1..8) or the handle (ID_ASA_FICHA)
      const h = (FICHA_ANCHO_M * FICHA_H) / FICHA_W, i = n - 1;
      const px = n === ID_ASA_FICHA ? FICHA_W / 2 : X0 + (i % COLS) * (CW + GAP) + CW / 2;
      const py = n === ID_ASA_FICHA ? FICHA_ASA_H / 2 : FICHA_ASA_H + Y0 + Math.floor(i / COLS) * (CH + GAP) + CH / 2;
      malla.updateMatrixWorld(true);
      const p = new THREE.Vector3((px / FICHA_W - 0.5) * FICHA_ANCHO_M, h / 2 - (py / FICHA_H) * h, 0.001).applyMatrix4(malla.matrixWorld);
      return { x: p.x, y: p.y, z: p.z };
    },
    estado() { return { visible: malla.visible, titulo: datos.titulo, anclado: datos.anclado, pideBorrar: performance.now() < pideHasta, /** C6: moves by a hand since it opened, and whether a hand holds it now. */ movidas: sitio.movidas, agarrada: sitio.agarrada }; },
  };
}
export type FichaVR = ReturnType<typeof crearFichaVR>;
