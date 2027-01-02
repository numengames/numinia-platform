// sucesos — the page part (Y48b): a small card with the event that matters now (the one running, else the one announced; a
// sleeping one only for who may launch it): its name, a progress bar, how many help, and two buttons — «Look» (asks what is
// going on, answered only to you) and «Launch» (only shown to who directs; the server checks again). It only asks
// features/sucesos; the server runs the event. The spoken and sounded notices (announcement, milestones, ending, your reward)
// come through the engine's announce path, so this card adds nothing to the ear: a page without it still hears everything.
// Names and sentences are untrusted text: textContent only. The card is a lazy chunk (main.ts fetches it the first time the
// server publishes an event), so a world without events never downloads it.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import type { Suceso } from "../../features/sucesos/client.ts";
import { elegir, lineas } from "./sucesos-logica.ts";
import { boton, nota, parrafo } from "./piezas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";

type Res = { ok: true } | { ok: false; why: string };
export type ControlSucesos = {
  lista(): Suceso[];
  mirar(id: string): Res;
  lanzar(id: string): Res;
  aviso(): string;
  interruptor: { activa(): boolean; estado: { puede: boolean } };
  alCambiar(fn: (que: string) => void): () => void;
};

const CSS = `/* i18n-ok: CSS, not text */
#sucesos-panel { position: fixed; top: var(--avisos-y, 64px); left: var(--avisos-x, 50%); transform: translateX(-50%); z-index: 6; width: var(--avisos-ancho, 440px); max-width: calc(100% - 24px); max-height: 36dvh; overflow: auto; overflow-wrap: anywhere; box-sizing: border-box; padding: var(--n-e2) var(--n-e3); background: var(--n-sup); color: var(--n-texto); border: 1px solid var(--n-contorno); border-radius: var(--n-r-control); box-shadow: var(--n-sombra); }
body:has(#dialogo[data-ficha="mision"]:not([hidden]), #avisos-pila:not(:empty), #narrador.visible, #mision-nota:not([hidden]), #mision-completada.visible, #convocatorias:not(:empty), #avisos-centro[open]) #sucesos-panel { visibility: hidden; }
#sucesos-panel [hidden], #sucesos-panel[hidden] { display: none; }
#sucesos-panel p { margin: 0; }
#sucesos-panel progress { display: block; width: 100%; height: 10px; margin: var(--n-e1) 0; accent-color: var(--n-accion); }
#sucesos-panel button { margin: var(--n-e2) var(--n-e2) 0 0; }
/* MIS-203: on a phone up to 400 px wide the card leaves the bottom corner (where the action bar and the object card live) and sits under
   the top-right buttons, full width; the buttons go beside the text so the card stays low, and each is a 44 px touch target. */
@media (max-width: 400px) {
  html[data-aparato^="movil"] #sucesos-panel:not([hidden]) { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: var(--n-e2); align-items: start; left: var(--n-e3); right: var(--n-e3); width: auto; max-width: none; transform: none; }
  html[data-aparato^="movil"] #sucesos-panel :is(p, progress) { margin-top: 4px; }
  html[data-aparato^="movil"] #sucesos-panel > :not(button) { grid-column: 1; }
  html[data-aparato^="movil"] #sucesos-panel button { grid-column: 2; min-width: 52px; min-height: 44px; margin: 6px 0 0; }
  html[data-aparato^="movil"] #sucesos-panel #sucesos-mirar { grid-row: 1 / span 2; }
  html[data-aparato^="movil"] #sucesos-panel #sucesos-lanzar { grid-row: 3 / span 2; }
}
`;

export function montarSucesos(o: { sucesos: ControlSucesos }): { raiz: HTMLElement; refrescar(): void } {
  const { sucesos } = o;
  if (!document.getElementById("sucesos-css")) { const st = document.createElement("style"); st.id = "sucesos-css"; st.textContent = CSS; document.head.append(st); }
  const raiz = document.createElement("section");
  raiz.id = "sucesos-panel"; raiz.hidden = true; raiz.setAttribute("role", "group");
  const titulo = parrafo(""), estado = parrafo(""), ayudan = nota("");
  const barra = document.createElement("progress"); barra.max = 100;
  const mirar = boton(""); mirar.id = "sucesos-mirar";
  const lanzar = boton("", { tipo: "primario" }); lanzar.id = "sucesos-lanzar";
  const aviso = nota(""); aviso.setAttribute("role", "status");
  raiz.append(titulo, estado, barra, ayudan, mirar, lanzar, aviso);
  raiz.addEventListener("keydown", (ev) => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  document.body.append(raiz);
  let actual: Suceso | null = null;
  mirar.addEventListener("click", () => { if (!actual) return; aviso.textContent = ""; const r = sucesos.mirar(actual.id); if (!r.ok) aviso.textContent = r.why; });
  lanzar.addEventListener("click", () => { if (!actual) return; aviso.textContent = ""; const r = sucesos.lanzar(actual.id); if (!r.ok) aviso.textContent = r.why; });
  const refrescar = (): void => {
    const puede = sucesos.interruptor.estado.puede, anterior = actual;
    actual = sucesos.interruptor.activa() ? elegir(sucesos.lista(), puede) : null;
    if (anterior?.id !== actual?.id || anterior?.fase !== actual?.fase) aviso.textContent = "";
    raiz.hidden = !actual;
    if (!actual) return;
    const l = lineas(actual);
    titulo.textContent = l.titulo; estado.textContent = l.estado; ayudan.textContent = l.ayudan; ayudan.hidden = !l.ayudan;
    barra.hidden = l.porcentaje === null;
    if (l.porcentaje !== null) { barra.value = l.porcentaje; barra.setAttribute("aria-label", `${l.titulo}: ${l.porcentaje} %`); }
    raiz.setAttribute("aria-label", tx(`Event: ${l.titulo}`, `Suceso: ${l.titulo}`));
    mirar.firstElementChild!.textContent = tx("Look", "Mirar");
    lanzar.firstElementChild!.textContent = tx("Launch", "Lanzar"); lanzar.hidden = !(l.lanzable && puede);
  };
  sucesos.alCambiar((que) => { if (que === "aviso") aviso.textContent = sucesos.aviso(); refrescar(); });
  alCambiarIdioma(refrescar);
  refrescar();
  return { raiz, refrescar };
}
