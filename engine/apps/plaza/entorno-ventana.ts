// entorno-ventana (EDI1): the two windows of whoever sets a world up, each opened from its own button in the top bar, next to «Construir»,
// outside edit mode: «Environment» (nature, sky, light, fog, ground, wind, elements, the world's card) and «Features» (the pieces that are
// switched on or off for everybody). The permission is the server's: entorno.ts and funcionalidades.ts tell `sincronizar` every 300 ms, and
// without it the button is hidden, its key does nothing and the window shuts. Each window is made once and lent as the parent of its controls.
// The shell is the page's common one (paneles.ts `crearDialogo`: house frame, title bar drag with a kept spot, stacking, Escape,
// focus back to the button), not a shell of its own.
import { crearDialogo } from "./paneles.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { rotularBoton } from "./menu-secciones-ui.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import "./entorno-ventana.css";

export type VentanaMundo = {
  /** Where its controls go. */
  cuerpo: HTMLElement;
  boton: HTMLButtonElement;
  abierto(): boolean;
  abrir(si: boolean): void;
  /** `puede`: the server lets this person change something in it. Without it the button is hidden and the window shut. */
  sincronizar(puede: boolean): void;
  /** Shut it and then do something that takes the focus (the shell gives the focus back when it shuts, so it goes after). */
  cerrarY(fn: () => void): void;
};

const hechas = new Map<string, VentanaMundo>();

/** The bar button of a window: hidden until the server lets this person use it. */
function crearBoton(id: string, seccion: "entorno" | "funcionalidades", tras: string): HTMLButtonElement {
  const boton = document.createElement("button");
  boton.type = "button"; boton.id = id; boton.className = "solo-icono"; boton.hidden = true;
  rotularBoton(boton, seccion);
  const vecino = document.getElementById(tras), barra = document.getElementById("barra-arriba");
  if (vecino && vecino.parentElement) vecino.after(boton); else (barra ?? document.body).appendChild(boton);
  return boton;
}

/** Both windows follow the same permission and keyboard rules. */
function ventana(boton: HTMLButtonElement, panel: ReturnType<typeof crearDialogo>): VentanaMundo {
  panel.dialog.classList.add("ventana-mundo");
  panel.dialog.addEventListener("toggle", () => boton.setAttribute("aria-pressed", String(panel.abierto)));
  boton.addEventListener("click", (e) => { if (boton.hidden) e.stopImmediatePropagation(); }, true);
  // Space and Enter press the focused button of the window: the world (jump, chat) never sees them, or it would swallow the press
  panel.cuerpo.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  const v: VentanaMundo = {
    cuerpo: panel.cuerpo, boton,
    abierto: () => panel.abierto,
    abrir: (si) => { if (si && !boton.hidden) panel.abrir(); else panel.cerrar(); },
    sincronizar(puede) { if (boton.hidden === puede) boton.hidden = !puede; if (!puede) panel.cerrar(); },
    cerrarY(fn) { if (!panel.abierto) return fn(); panel.dialog.addEventListener("close", fn, { once: true }); panel.cerrar(); },
  };
  hechas.set(boton.id, v);
  return v;
}
const marcar = (boton: HTMLButtonElement) => ({ boton, permitido: () => !boton.hidden, alAbrir: () => boton.classList.add("activo"), alCerrar: () => boton.classList.remove("activo") });

export function ventanaEntorno(): VentanaMundo {
  const ya = hechas.get("entorno-abrir"); if (ya) return ya;
  const boton = crearBoton("entorno-abrir", "entorno", "construir");
  const panel = crearDialogo({ id: "entorno-mundo", titulo: () => tx("Environment", "Entorno"), tecla: "", accion: "entorno", ...marcar(boton) });
  return ventana(boton, panel);
}

/** Its button goes after «Environment», so that window is made first. */
export function ventanaFuncionalidades(): VentanaMundo {
  const ya = hechas.get("funcionalidades-abrir"); if (ya) return ya;
  ventanaEntorno();
  const boton = crearBoton("funcionalidades-abrir", "funcionalidades", "entorno-abrir");
  const panel = crearDialogo({ id: "funcionalidades-mundo", titulo: () => tx("Features", "Funciones del mundo"), tecla: "", accion: "funcionalidades", ...marcar(boton) });
  return ventana(boton, panel);
}
