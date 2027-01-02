// Camera and Recording share one window. Keep the original media buttons in the bar for the index,
// shortcuts and permissions; opening the window never clicks a capture button.
import { tx } from "../../packages/feature/src/idioma.ts";
import { capa, RANGO } from "./capas.ts";
import { el } from "./dom.ts";
import { panelOnDemand } from "./enlace-espera.ts";
import { conSuAspecto, conSusHojas } from "./hojas.ts";
import { anunciar } from "./paneles.ts";
import { MUNDO, teclado } from "./teclado.ts";
import { teclaLibre, teclas } from "./teclas.ts";

type Montar = typeof import("./foto-camara.ts").montarCamara;

export function montarCamara(o: Parameters<Montar>[0]) {
  const botones = el("div", { id: "camara-menu", hidden: true }, o.foto, o.grabar, o.video, o.compartir);
  o.barra.append(botones);
  o.boton.setAttribute("aria-haspopup", "dialog");
  o.boton.setAttribute("aria-controls", "camara-panel");
  o.boton.setAttribute("aria-expanded", "false");
  const rotular = () => o.boton.setAttribute("aria-keyshortcuts", teclas.etiqueta("camara"));
  rotular();
  const dejarRotulo = teclas.alCambiar(rotular);
  let real: ReturnType<Montar> | undefined, pendiente = false;
  const panel = panelOnDemand(
    conSusHojas(() => conSuAspecto(import("./foto-camara.ts"), import("./marco-casa-estilo.ts"))),
    (m) => {
      // The window takes the same four nodes and replaces the temporary key listener.
      botones.remove(); dejarRotulo(); o.boton.removeEventListener("click", alternar);
      real = m.montarCamara(o);
      return real;
    },
    (recargar) => {
      pendiente = false;
      anunciar(recargar ? tx("Camera could not load. Reload the page.", "No se pudo cargar la cámara. Recarga la página.")
        : tx("Camera could not load. Try again.", "No se pudo cargar la cámara. Vuelve a intentarlo."));
    });
  const cerrar = () => { pendiente = false; panel.close(); };
  capa({ id: "camara-puerta", rango: RANGO.panel, abierta: () => pendiente, cerrar });
  function abrir(grabar = false, porTecla = false) {
    pendiente = !real;
    panel.ask((p) => { pendiente = false; if (grabar) p.abrirGrabacion(); else p.abrir(); }, () => {
      // Another window or mode may have taken the keyboard during the download.
      if (!porTecla || o.libre()) return true;
      pendiente = false; return false;
    });
  }
  function alternar() { if (real) real.alternar(); else if (pendiente) cerrar(); else abrir(); }
  o.boton.addEventListener("click", alternar);
  teclado.escuchar({ id: "panel:camara-panel", capa: MUNDO, propio: true, accion: "camara", pulsar(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !teclaLibre(e) || !o.libre()) return;
    e.preventDefault(); if (pendiente) cerrar(); else abrir(false, true);
  } });
  return {
    boton: o.boton, abrir: () => abrir(), abrirGrabacion: () => abrir(true), alternar, cerrar,
    get abierto() { return real?.abierto ?? false; },
    get menu() { return real?.menu; }, get dialog() { return real?.dialog; }, get cuerpo() { return real?.cuerpo; },
  };
}
