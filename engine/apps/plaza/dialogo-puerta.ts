// The dialogue box's façade: nobody talks before the first frame, so dialogo.ts lands right after it (and paints whatever is
// already being said). Only the Q listener is bound now: until the box is in, Q neither answers unseen nor reaches the world.
// While the download is on its way, or if it fails, a bare box (the line, the answers, goodbye) keeps the conversation
// usable; after a failure the full one is asked for again only when the player opens another conversation, never in a loop.
import { alPrimerCuadro } from "./primer-cuadro.ts";
import { montarTeclaQ, esJuez, enfocarCaja } from "./tecla-q.ts";
import { RANGO, capa } from "./capas.ts";
import { el } from "./dom.ts";
import { palabras } from "./dialogo-texto.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Args = Parameters<typeof import("./dialogo.ts").montarDialogo>;

const dichas = new Set<string>();
/** True the first time a line («Name: words») is spoken in this visit. Said again because the conversation was opened once more, it is
 *  on the card and under «Listen»: the engine's voice does not repeat it. Screen readers still get it, it is their only way to the line. */
export function lineaNueva(linea: string): boolean {
  const clave = linea.normalize().trim().replace(/\s+/gu, " ");
  if (dichas.has(clave)) return false;
  dichas.add(clave);
  return true;
}

/** Feature announcements precede the controller's update. Read the resulting card, not the previous line or the folded details. */
export function anunciarLinea(c: Pick<Args[0], "dialogo">, voz: (s: string) => void, lectores: (s: string) => void): void {
  queueMicrotask(() => {
    const d = c.dialogo();
    if (!d) return;
    const [primer] = palabras(d, esJuez(d));
    const linea = [d.oferta?.titulo, primer].filter(Boolean).join(". ");
    if (!linea) return;
    const dicho = `${d.nombre}: ${linea}`;
    if (lineaNueva(dicho)) voz(dicho);
    lectores(dicho);
  });
}

export function montarDialogoPuerta(c: Args[0], caja: Args[1], view: Args[2], ancla?: Args[3]): void {
  let montada = false, pidiendo = false, fallo = false, abierta = false, conCapa = false;
  let elegir = (n: number) => c.elegir(n);
  montarTeclaQ({ dialogo: () => c.dialogo(), elegir: (n) => elegir(n) }, caja, view, () => !montada);

  const pintar = (): void => {
    if (!conCapa) { conCapa = true; capa({ id: "dialogo", rango: RANGO.modo, abierta: () => !caja.hidden, cerrar: () => c.adios(), el: () => caja }); } // Escape; dialogo.ts replaces it
    const d = c.dialogo();
    caja.hidden = !d;
    if (!d) return void caja.replaceChildren();
    const boton = (texto: string, pulsar: () => unknown, className?: string): HTMLButtonElement => {
      const b = el("button", { type: "button", className }, texto);
      b.addEventListener("click", (e) => { if (e.detail <= 1) pulsar(); }); // the second click of a double click answers nothing
      b.addEventListener("keydown", (e) => { if (e.repeat) e.preventDefault(); }); // nor does a held Enter
      return b;
    };
    const respuestas = d.opciones.map((t, i) => boton(t, () => c.elegir(i + 1)));
    const adios = boton(tx("Goodbye", "Adiós"), () => c.adios(), "adios");
    caja.setAttribute("role", "dialog");
    const [linea, resto] = palabras(d, esJuez(d));
    const mas = resto ? [el("details", {}, el("summary", {}, tx("Read more", "Leer más")), resto)] : [];
    caja.replaceChildren(el("h2", {}, d.nombre), el("p", { className: "texto" }, linea), ...mas, el("div", { className: "opciones" }, ...respuestas), adios);
    if (esJuez(d)) enfocarCaja(caja);
    else (respuestas[0] ?? adios).focus({ preventScroll: true });
  };

  const cargar = (): void => {
    if (montada || pidiendo) return;
    pidiendo = true;
    import("./dialogo.ts").then((m) => {
      caja.replaceChildren();
      montada = true;
      elegir = m.montarDialogo(c, caja, view, ancla, false);
    }).catch((e) => {
      console.warn("[dialogo] could not load; showing the bare box", e);
      fallo = true; abierta = !!c.dialogo();
      pintar();
    }).finally(() => { pidiendo = false; });
  };

  c.alCambiar((que) => {
    if (que !== "dialogo" || montada || !(fallo || pidiendo)) return; // still on the wire counts: it may never end
    const nueva = !abierta && !!c.dialogo();
    abierta = !!c.dialogo();
    pintar();
    if (nueva) cargar();
  });
  alPrimerCuadro(() => {
    if (c.dialogo()) { abierta = true; pintar(); }
    cargar();
  });
}
