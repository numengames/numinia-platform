// The VR conversation panel: who talks, what they say and up to four answers; its painting and its handle. Which
// conversation is open and which answer is marked stay with the session (vr.ts), which also places the panel.
import * as THREE from "three/webgpu";
import type { Panel } from "./manos.ts";
import type { LadoMano } from "./condiciones-vr-geom.ts";
import type { DialogoVR } from "./vr-tipos.ts";
import { PANEL, fondoGafas, pintarAsa, recortar, superficie } from "./vr-pintura.ts";
import { lienzo, envolver } from "./vr-lienzo.ts";
import { piePistas, DIALOGO_VR, ID_ASA_DIALOGO, cajaAsaDialogo, crearSitioDialogo, filaDialogo } from "./dialogo-vr-geom.ts"; // C5: its layout and its one-time placement (pure)

export type ContextoDialogoVR = {
  rig: THREE.Group;
  /** The conversation open now (null when none). */
  dialogo(): DialogoVR | null;
  /** The answer marked now (1…4, 0 = none), and marking another one. */
  encima(): number;
  marcar(n: number): void;
};

// a handle strip on top (the shared `pintarAsa`) lets the player move it; it is put in front of the eyes only when a conversation opens.
export function crearPanelDialogo(ctx: ContextoDialogoVR) {
  const { rig } = ctx;
  const D = lienzo(DIALOGO_VR.w, DIALOGO_VR.h, DIALOGO_VR.ancho);
  const dialogoMalla = D.malla;
  dialogoMalla.visible = false;
  rig.add(dialogoMalla);
  let dibujado = "";
  const sitioDialogo = crearSitioDialogo(); // when to place it (only the first time it opens in a conversation) and how often a hand moved it
  let asaDialogoEncima = false, asaDialogoAgarrada: LadoMano | null = null;
  const dialogoV = new THREE.Vector3();
  function pintarDialogo(): void {
    const d = ctx.dialogo();
    if (!d) return;
    const encima = ctx.encima();
    const idioma = typeof document !== "undefined" ? document.documentElement?.lang ?? "" : "";
    const estadoAsa = asaDialogoAgarrada ? "agarrado" : asaDialogoEncima ? "encima" : "reposo";
    const firma = JSON.stringify([d, encima, estadoAsa, idioma]);
    if (firma === dibujado) return;
    dibujado = firma;
    const dg = D.g;
    fondoGafas(dg, DIALOGO_VR.w, DIALOGO_VR.h);
    pintarAsa(dg, cajaAsaDialogo(), estadoAsa, idioma);
    dg.save(); dg.translate(0, DIALOGO_VR.asaAlto); // the old 1024 × 680 layout, under the handle
    const ancho = DIALOGO_VR.w - 64;
    dg.fillStyle = PANEL.texto; dg.font = "bold 40px sans-serif"; dg.fillText(recortar(dg, d.nombre, ancho), 32, 60);
    dg.font = "32px sans-serif";
    envolver(d.texto, 56).slice(0, 8).forEach((l, i) => dg.fillText(l, 32, 112 + i * 40, ancho));
    d.opciones.slice(0, DIALOGO_VR.maxOpciones).forEach((o, i) => {
      const y = DIALOGO_VR.fila0 - DIALOGO_VR.asaAlto + i * DIALOGO_VR.filaAlto, sel = encima === i + 1;
      superficie(dg, { x: 24, y, w: 976, h: DIALOGO_VR.filaAlto - 8 }, 0, sel, sel ? PANEL.accion : PANEL.fila);
      dg.fillStyle = sel ? PANEL.inversa : PANEL.texto; dg.font = "bold 30px sans-serif";
      dg.fillText(recortar(dg, `${i + 1}. ${o}`, 944), 40, y + 38);
    });
    dg.restore();
    // Separate confirmation from leaving without answering.
    const pie = piePistas(idioma.startsWith("es"), encima >= 1 && encima <= d.opciones.length ? d.opciones[encima - 1] ?? null : null);
    dg.fillStyle = PANEL.linea; dg.fillRect(2, DIALOGO_VR.pieY, DIALOGO_VR.w - 4, 2);
    dg.fillStyle = PANEL.texto; dg.font = "bold 26px sans-serif"; dg.fillText(pie.elegir, 32, DIALOGO_VR.pieY + 38, ancho);
    dg.fillStyle = PANEL.suave; dg.fillText(pie.salir, 32, DIALOGO_VR.pieY + 80, ancho);
    D.tex.needsUpdate = true;
  }
  const panelDialogo: Panel = {
    malla: dialogoMalla,
    fila(uv) { return filaDialogo((1 - uv.y) * DIALOGO_VR.h, ctx.dialogo()?.opciones.length ?? 0); },
    encima(n) {
      const sobreAsa = n === ID_ASA_DIALOGO, resp = sobreAsa ? 0 : n; // the handle is never an answer: A/X and the stick only know answers
      if (resp !== ctx.encima() || sobreAsa !== asaDialogoEncima) { ctx.marcar(resp); asaDialogoEncima = sobreAsa; pintarDialogo(); }
    },
    // C5: the handle is held, not pressed (manos.ts emits no «panel» event for it); the one drag manager (vr-sitios.ts) moves the panel through these three
    asa: {
      fila: ID_ASA_DIALOGO,
      pos: () => { dialogoMalla.updateWorldMatrix(true, false); dialogoMalla.getWorldPosition(dialogoV); return { x: dialogoV.x, y: dialogoV.y, z: dialogoV.z }; },
      poner(p, o) { // upright, facing the head, where the hand says; it stays there (no per-frame follow)
        dialogoV.set(p.x, p.y, p.z); rig.worldToLocal(dialogoV); dialogoMalla.position.copy(dialogoV);
        dialogoMalla.lookAt(o.x, p.y, o.z);
        if (asaDialogoAgarrada) sitioDialogo.mover(); // the settling pose after letting go is not a move
      },
      agarra(si, lado) { asaDialogoAgarrada = si ? lado : null; if (si) asaDialogoEncima = true; pintarDialogo(); },
    },
  };
  return {
    dialogoMalla, panelDialogo, sitioDialogo, pintarDialogo,
    /** The next paint redraws even if nothing looks changed. */
    olvidarPintura(): void { dibujado = ""; },
    /** The conversation closed: nothing is on the handle any more. */
    soltarAsa(): void { asaDialogoEncima = false; asaDialogoAgarrada = null; },
  };
}
