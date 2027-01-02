// The VR help/quest card: what you are doing, with its handle, the «Salir de VR» button under it and, on the
// settings page, the comfort button in that same spot. Which page is up and the comfort value stay with vr.ts.
import * as THREE from "three/webgpu";
import type { Panel } from "./manos.ts";
import { PANEL, fondoGafas, pintarAsa, superficie } from "./vr-pintura.ts";
import { lienzo, envolver } from "./vr-lienzo.ts";
import { nombreConfort, siguienteConfort } from "./vr-confort.ts";
import { crearSitioMovido } from "./panel-movible.ts";
import { TARJETA_VR, TARJETA_NACE, TARJETA_BOTON_Y, ID_ASA_TARJETA, cajaAsaTarjeta, filaTarjeta } from "./tarjeta-vr-geom.ts"; // C6: the card's layout (pure)

/** «Salir de VR»: the second press must come within this long of the first (ms). */
export const SALIR_CONFIRMA_MS = 3000;

export type PaginaTarjeta = "mision" | "mandos" | "ajustes";
export type ContextoTarjetaVR = {
  rig: THREE.Group;
  pagina(): PaginaTarjeta;
  confort(): number;
  ponerConfort(v: number): void;
  /** «Salir de VR» was pressed twice: leave the session. */
  salir(): void;
};

// C6: a handle strip on top (the shared `pintarAsa`) lets the player move it; it is put back at its birth place when a session starts.
export function crearTarjetaVR(ctx: ContextoTarjetaVR) {
  const { rig } = ctx;
  const P = lienzo(TARJETA_VR.w, TARJETA_VR.h, TARJETA_VR.ancho);
  const panel = P.malla;
  const ponerTarjetaNace = (): void => { panel.position.set(TARJETA_NACE.x, TARJETA_NACE.y, TARJETA_NACE.z); panel.rotation.set(0, TARJETA_NACE.giro, 0); };
  ponerTarjetaNace();
  rig.add(panel);
  let panelText = "", panelLineas: string[] = [];
  const sitioTarjeta = crearSitioMovido(); // how often a hand moved the card (and whether one holds it now)
  let asaTarjetaEncimaEn = 0, tarjetaPintada = "";
  const tarjetaV = new THREE.Vector3();
  function pintarTarjeta(): void {
    const idioma = typeof document !== "undefined" ? document.documentElement?.lang ?? "" : "";
    const estadoAsa = sitioTarjeta.agarrada ? "agarrado" : performance.now() - asaTarjetaEncimaEn < 120 ? "encima" : "reposo";
    const firma = JSON.stringify([panelText, estadoAsa, idioma]);
    if (firma === tarjetaPintada) return; // nothing changed: no texture upload
    tarjetaPintada = firma;
    const pg = P.g;
    fondoGafas(pg, TARJETA_VR.w, TARJETA_VR.h);
    pintarAsa(pg, cajaAsaTarjeta(), estadoAsa, idioma, { pastilla: "izquierda" });
    pg.save(); pg.translate(0, TARJETA_VR.asaAlto); // the old 640 × 400 layout, under the handle
    let y = 48;
    panelLineas.slice(0, 8).forEach((l, i) => {
      pg.fillStyle = i === 0 ? PANEL.texto : l.startsWith("✓") ? PANEL.hecho : PANEL.suave;
      pg.font = i === 0 ? "bold 32px sans-serif" : "26px sans-serif";
      for (const s of envolver(l, i === 0 ? 34 : 42).slice(0, 2)) { if (y < 392) pg.fillText(s, 22, y, TARJETA_VR.w - 44); y += i === 0 ? 40 : 34; }
      y += 4;
    });
    pg.restore();
    P.tex.needsUpdate = true;
  }
  function setPanel(lines: string[]): void {
    panelLineas = lines; panelText = lines.join("\n");
    pintarTarjeta();
  }
  // C6: the handle is held, not pressed (manos.ts emits no «panel» event for it); the one drag manager (vr-sitios.ts) moves the card through these three
  const panelTarjeta: Panel = {
    malla: panel,
    fila(uv) { return filaTarjeta((1 - uv.y) * TARJETA_VR.h); },
    encima(n) { if (n === ID_ASA_TARJETA) { asaTarjetaEncimaEn = performance.now(); pintarTarjeta(); } },
    asa: {
      fila: ID_ASA_TARJETA,
      pos: () => { panel.updateWorldMatrix(true, false); panel.getWorldPosition(tarjetaV); return { x: tarjetaV.x, y: tarjetaV.y, z: tarjetaV.z }; },
      poner(p, o) { // upright, facing the head, where the hand says; it stays there
        tarjetaV.set(p.x, p.y, p.z); rig.worldToLocal(tarjetaV); panel.position.copy(tarjetaV);
        panel.lookAt(o.x, p.y, o.z);
        sitioTarjeta.poner();
      },
      agarra(si) { sitioTarjeta.agarra(si); if (si) asaTarjetaEncimaEn = performance.now(); pintarTarjeta(); },
    },
  };

  // «Salir de VR» (t_ad0fe9c3: «tendría que poder salir hacia afuera con un botón»): a button under
  // the panel, pointed at with the ray of a controller or a hand and pressed (trigger / pinch) twice — the first
  // press asks, the second within SALIR_CONFIRMA_MS leaves — so a stray pinch never throws you out of the world.
  const S = lienzo(384, 88, 0.3);
  const salirMalla = S.malla;
  salirMalla.position.set(0, TARJETA_BOTON_Y, 0.005);
  panel.add(salirMalla);
  let salirEncimaEn = 0, salirPideHasta = 0, salirPintado = "";
  function pintarSalir(): void {
    const ahora = performance.now(), encimaYa = ahora - salirEncimaEn < 120, pide = ahora < salirPideHasta;
    const firma = `${encimaYa}|${pide}`;
    if (firma === salirPintado) return;
    salirPintado = firma;
    pintarBoton(S, pide ? "¿Salir? Pulsa otra vez" : "Salir de VR", 34, encimaYa, pide);
  }
  function pintarBoton(b: typeof S, texto: string, px: number, sobre: boolean, prim: boolean): void {
    const g = b.g;
    fondoGafas(g, 384, 88);
    superficie(g, { x: 3, y: 3, w: 378, h: 82 }, 0, sobre, prim ? PANEL.accion : PANEL.fila);
    g.fillStyle = prim ? PANEL.inversa : PANEL.texto; g.font = `bold ${px}px sans-serif`; g.textAlign = "center";
    g.fillText(texto, 192, 56, 362);
    b.tex.needsUpdate = true;
  }
  pintarSalir();
  const panelSalir: Panel = {
    malla: salirMalla,
    fila() { return 1; },
    encima() { salirEncimaEn = performance.now(); pintarSalir(); },
    pulsar() {
      if (performance.now() < salirPideHasta) { salirPideHasta = 0; pintarSalir(); ctx.salir(); return; }
      salirPideHasta = performance.now() + SALIR_CONFIRMA_MS; pintarSalir();
    },
  };
  // MVL1 (live QA: «no he visto los ajustes dentro del visor»): the panel's third page («Y» cycles mandos → misión →
  // ajustes → hidden) shows the comfort vignette's current step and a button under it, same spot as «Salir de VR»
  // would sit on other pages, pointed at and pressed to cycle bajo/medio/alto — a wrist-reachable VR-native entry
  // into a real engine setting, without a server round trip (the comfort vignette is pure client preference,
  // the same as `comfort` in vr.ts): no slider, since dragging a ray steadily is hard room-scale (§4 FISICAS-CAMARA-
  // 16:9 panel's «Controles» tab is the flat-screen twin of this one value).
  const AJ = lienzo(384, 88, 0.3);
  const ajusteMalla = AJ.malla;
  ajusteMalla.position.set(0, TARJETA_BOTON_Y, 0.005);
  panel.add(ajusteMalla);
  ajusteMalla.visible = false;
  let ajusteEncimaEn = 0, ajustePintado = "";
  function pintarAjuste(): void {
    if (ctx.pagina() !== "ajustes") return;
    const encimaYa = performance.now() - ajusteEncimaEn < 120;
    const comfort = ctx.confort();
    const firma = `${encimaYa}|${comfort}`;
    if (firma === ajustePintado) return;
    ajustePintado = firma;
    pintarBoton(AJ, `Confort: ${nombreConfort(comfort)} (pulsa)`, 30, encimaYa, true);
  }
  const panelAjuste: Panel = {
    malla: ajusteMalla,
    fila() { return 1; },
    encima() { ajusteEncimaEn = performance.now(); pintarAjuste(); },
    pulsar() { ctx.ponerConfort(siguienteConfort(ctx.confort())); ajustePintado = ""; pintarAjuste(); },
  };
  return {
    panel, panelTarjeta, sitioTarjeta, ponerTarjetaNace, pintarTarjeta, setPanel,
    salirMalla, panelSalir, pintarSalir,
    ajusteMalla, panelAjuste, pintarAjuste,
    /** The next paint of the card redraws even if nothing looks changed. */
    olvidarPintura(): void { tarjetaPintada = ""; },
    /** The text the card shows now. */
    texto(): string { return panelText; },
    /** Is «Salir de VR» asking for the second press? */
    salirPide(): boolean { return performance.now() < salirPideHasta; },
  };
}
