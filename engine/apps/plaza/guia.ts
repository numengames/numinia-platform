// The guide walks with the visitor and says one short line when they enter a zone or touch a thing.
// She is a flat white silhouette (shape `guia` of formas-extra.ts) that follows at 3 m — smooth, no physics — and a small speech bubble of plain HTML.
// She never acts: nothing here sends a request, presses a verb or touches the world. Loaded by main.ts only when the switch `guia` is on (nothing of it is in the start bundle).
import type { espejo as Controlador } from "../../features/espejo/client.ts";
import { DISTANCIA_M, FRASES_DEFECTO, aparecerCerca, fraseDe, seguir, zonaDe } from "../../features/espejo/guia.ts";
import type { Pose } from "../../features/espejo/guia.ts";
import { ligar, tx } from "../../packages/feature/src/idioma.ts";
import { capa, RANGO } from "./capas.ts";
import { botonCerrar } from "./cerrar.ts";
import { vestirMarco } from "./marco-casa.ts";
import { ic, parrafo, titulo } from "./piezas.ts";

type Ctl = typeof Controlador;
export const CLAVE_FORMA = "espejo:guia";
const DURA_FRASE_MS = 7000;

// The server sends the defaults together with the world's own lines. Only localise
// the built-in ones: a custom greeting (including an empty one) belongs to the world.
const deSerie: Readonly<Record<string, () => string>> = {
  saludo: () => tx("Hello. I’ll show you what’s here as you walk. You decide what to do.", "Hola. Te cuento qué hay en cada lugar mientras caminas. Tú decides qué hacer."),
  z0: () => tx("Use this panel to turn world features on or off.", "Aquí puedes activar y desactivar las funciones del mundo."),
  z1: () => tx("In the library, choose a shelf and press Open to read.", "En la biblioteca, elige un estante y pulsa «Abrir» para leer."),
  z2: () => tx("This is the engine room. Each meter shows what one agent spends.", "Esta es la sala de máquinas. Cada medidor muestra el gasto de un agente."),
  z3: () => tx("Each cube holds a conversation.", "Cada cubo guarda una conversación."),
  z4: () => tx("In the workshop, each tablet shows a skill. Its light tells you if it’s on.", "En el taller, cada tablilla muestra una habilidad. La luz te indica si está activa."),
  z6: () => tx("In the control tower, a solid figure is working. An outline is resting.", "En la torre de control, cada figura es un agente. Si solo ves el contorno, está en reposo."),
  z7: () => tx("Each clock face shows a scheduled task.", "Cada esfera del reloj muestra una tarea programada."),
  z8: () => tx("This is the square. Chat isn’t available here yet.", "Esta es la plaza. Aquí aún no puedes usar el chat."),
  z9: () => tx("View tasks here: to do, in progress or done. You can’t edit them here.", "Aquí puedes ver las tareas pendientes, en curso y terminadas. No puedes editarlas."),
  "tocar:documento": () => tx("Press Open to read this document here.", "Pulsa «Abrir» para leer el documento aquí."),
  "tocar:habilidad": () => tx("You can read about this skill here, but not change it.", "Aquí puedes consultar esta habilidad, pero no cambiarla."),
  "tocar:tablero": () => tx("The board shows how many tasks are at each stage.", "El tablero indica cuántas tareas hay en cada fase."),
  "tocar:cron": () => tx("You can pause or run this scheduled task after confirming.", "Puedes pausar o ejecutar esta tarea programada. Antes tendrás que confirmarlo."),
  "tocar:sesion": () => tx("This is a conversation.", "Esta es una conversación."),
  "tocar:perfil": () => tx("This is an agent. A solid figure means it’s working.", "Este es un agente. Si la figura está rellena, está trabajando."),
  "tocar:uso": () => tx("This meter shows estimated spending, not your bill.", "El medidor muestra el gasto estimado, no el importe facturado."),
  "tocar:salud": () => tx("Each light on this panel represents a world feature.", "Cada luz del panel representa una función del mundo."),
};
function frase(frases: Record<string, string>, clave: string): string {
  const t = fraseDe(frases, clave);
  return t === FRASES_DEFECTO[clave] && Object.hasOwn(deSerie, clave) ? deSerie[clave]() : t;
}
const CSS = `
#guia-voz.marco-casa.panel-j5 { position: fixed; inset: var(--guia-top, 125px) auto auto calc(var(--sl, 0px) + 18px); z-index: 7; box-sizing: border-box; width: min(350px, 100vw - var(--sl, 0px) - var(--sr, 0px) - 36px); max-height: min(48dvh, 100dvh - 180px); pointer-events: none; }
#guia-voz:not([hidden]) { display: flex; flex-direction: column; }
#guia-voz::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 5px; background: var(--n-cubierta); }
#guia-voz.marco-casa > .mc-cab { padding-inline: 19px 14px; gap: 6px; }
#guia-voz .cierre { pointer-events: auto; }
#guia-voz .lb-p { margin: 0; padding: 12px 18px 18px 23px; overflow: auto; pointer-events: auto; }
@media (max-width: 720px), (max-height: 460px) { #guia-voz { --guia-top: calc(var(--st, 0px) + 76px); } }
`;
type Forma = (key: string, f: { forma: "guia"; x: number; z: number; estado: "on"; rumbo: number } | null) => void;

export function montarGuia(o: { espejo: Ctl; yo: () => { x: number; z: number } | null; forma: Forma; mover: (key: string, x: number, z: number, rumbo: number) => void; doc?: Document }) {
  const d = o.doc ?? document;
  const estilo = d.createElement("style"); estilo.textContent = CSS; d.head.appendChild(estilo);
  const voz = d.createElement("aside"), cab = d.createElement("header"), cerrar = botonCerrar(d);
  voz.id = "guia-voz"; voz.className = "panel-j5"; voz.hidden = true;
  const quien = ligar(titulo(""), "textContent", "Guide", "Guía"), mensaje = parrafo(""), texto = d.createElement("span");
  quien.id = "guia-nombre"; voz.setAttribute("aria-labelledby", quien.id);
  mensaje.setAttribute("role", "status"); mensaje.setAttribute("aria-live", "polite"); mensaje.append(texto);
  cab.append(ic("user"), quien, cerrar); voz.append(cab, mensaje);
  vestirMarco(voz, { marco: "otro" }); d.body.appendChild(voz);
  let origen: HTMLElement | null = null;
  voz.addEventListener("focusin", (e) => {
    const previo = e.relatedTarget;
    if (previo instanceof HTMLElement && !voz.contains(previo)) origen = previo;
  });
  const ocultar = (): void => {
    const volver = origen && voz.contains(d.activeElement) ? origen : null;
    origen = null; voz.hidden = true;
    volver?.focus({ preventScroll: true });
  };
  cerrar.addEventListener("click", ocultar);
  capa({ id: voz.id, rango: RANGO.menu, pasajera: true, el: () => voz, abierta: () => !voz.hidden, cerrar: ocultar });

  let pose: Pose | null = null, zonaAntes: string | null | undefined, dichoHasta = 0, caminando = false, saludado = false, ultimaFicha = "";
  const decir = (t: string): void => {
    if (!t) return;
    texto.textContent = t; voz.hidden = false; mensaje.scrollTop = 0;
    dichoHasta = performance.now() + DURA_FRASE_MS;
  };
  const activa = (): boolean => o.espejo.interruptor.activa("guia") && !!o.espejo.vista()?.guia;
  const frases = (): Record<string, string> => o.espejo.vista()?.guia?.frases ?? {};

  const quitar = (): void => { if (!pose) return; o.forma(CLAVE_FORMA, null); pose = null; ocultar(); zonaAntes = undefined; saludado = false; };
  // touching a thing: the card opens (`ficha`) → she says what that kind of thing is
  const baja = o.espejo.alCambiar((que) => {
    if (que !== "ficha") return;
    const f = o.espejo.estado.ficha;
    if (!f || !activa() || f.objeto === ultimaFicha) { if (!f) ultimaFicha = ""; return; }
    ultimaFicha = f.objeto; decir(frase(frases(), `tocar:${f.objeto.split("/")[0]}`));
  });

  /** Called every frame by the page; returns true while she is moving (so the page keeps drawing). */
  function cuadro(dt: number): boolean {
    if (!activa()) { quitar(); return false; }
    const yo = o.yo();
    if (!yo) return false;
    if (!pose) { pose = aparecerCerca(yo); o.forma(CLAVE_FORMA, { forma: "guia", x: pose.x, z: pose.z, estado: "on", rumbo: pose.rumbo }); }
    const antes = pose;
    pose = seguir(pose, yo, dt / 1000);
    caminando = Math.hypot(pose.x - antes.x, pose.z - antes.z) > 1e-4;
    if (caminando || pose.rumbo !== antes.rumbo) o.mover(CLAVE_FORMA, pose.x, pose.z, pose.rumbo);
    const z = zonaDe(yo.x, yo.z, o.espejo.vista()?.zonas ?? []);
    if (zonaAntes === undefined) { zonaAntes = z; if (!saludado) { saludado = true; decir(frase(frases(), "saludo")); } }
    else if (z !== zonaAntes) { zonaAntes = z; if (z) decir(frase(frases(), z)); }
    // Let the reader finish scrolling or reach the close button before dismissing the card.
    if (!voz.hidden && performance.now() > dichoHasta && !voz.matches(":focus-within, :hover")) ocultar();
    return caminando;
  }
  return { cuadro, decir, quitar, baja, voz, pose: () => pose, activa, distancia: DISTANCIA_M };
}
