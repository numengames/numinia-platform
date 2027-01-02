// «Escuchar» of the book: the button INSIDE the page that is read (2026-12-07) and, once pressed, the same reader the
// quest card carries (lector.ts): the device's own voice, a light that runs over the word being said, the ink of what was
// read drying, and a bar with play / pause, the title, the time, a ruler, the speed and an X. One reader for the whole
// house (2026-12-07: «en el libro debería de hacer lo mismo que hacen las misiones»). The reader comes in its own
// chunk on the first «Listen» only. If the device has no speech at all, no voice, or none for the page's language, the button
// stays disabled and says why next to it (a disabled button is not announced by itself, so the reason is real text, never
// only a tooltip). Nothing runs per frame while nobody listens.
import { boton as crearBoton, dosPaginas, ic, vacio } from "./piezas.ts";
import { el } from "./dom.ts";
import { estadoVoz, type EstadoVoz } from "./libro-logica.ts";
import { tituloDe } from "./lector-logica.ts";
import type { Lector, EstadoLector } from "./lector.ts";
import { cargarLector } from "./lector-puerta.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

/** The reader bar stays outside the scrolling page. Empty instructions also reach a phone showing just the list. */
export function paginasConLector(cuerpo: HTMLElement, clase: string) {
  const { raiz, izq, pag } = dosPaginas(cuerpo);
  raiz.classList.add(clase);
  const der = el("article", { className: "lb-der" });
  pag.replaceWith(der); der.append(pag);
  function nada(texto: string, sinFilas = false) {
    const v = vacio("scroll", texto);
    v.querySelector(".lb-vacio-icono")?.remove();
    izq.querySelector(".lb-solo-lista")?.remove();
    if (sinFilas) {
      const copia = v.cloneNode(true) as HTMLElement;
      copia.classList.add("lb-solo-lista"); izq.append(copia);
    }
    return v;
  }
  return { dos: raiz, izq, der, pag, nada };
}


let cuantos = 0; // ids for the reason texts (one reader per page of the book)

export type Escuchar = {
  /** The button and, beside it, the reason when it is disabled. Put it in the page. */
  caja: HTMLElement;
  /** Stop and close the player (a new page, a new language, the book closing). */
  parar(): void;
  /** Words again (the language changed): the labels and whether this language has a voice. */
  refrescar(): void;
  desmontar(): void;
};

const motivo = (e: EstadoVoz): string => {
  if (e.ok) return "";
  if (e.motivo === "sin-api") return tx("This device cannot read aloud.", "Este aparato no puede leer en voz alta.");
  if (e.motivo === "sin-voces") return tx("This device has no voices to read aloud.", "Este aparato no tiene voces para leer en voz alta.");
  return tx("This device has no voice in the language of this page.", "Este aparato no tiene voz en el idioma de esta página.");
};

const hayVoz = (): SpeechSynthesis | null => (typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined" ? speechSynthesis : null);

/** `pagina`: the element the player is drawn in (the paper page; its bar stands at the foot of it); `bloques()`: the elements
 *  to read, in order; `titulo()`: the name the bar shows (by default, the first block: a page starts with its title). */
export function crearEscuchar(pagina: HTMLElement, bloques: () => HTMLElement[], titulo?: () => string): Escuchar {
  const caja = el("span", { className: "lb-escuchar-caja" }), boton = crearBoton(""), nota = el("span", { className: "lb-escuchar-nota" });
  boton.classList.add("lb-escuchar");
  boton.dataset.foco = "escuchar";
  nota.id = `lb-escuchar-nota-${++cuantos}`;
  caja.append(boton, nota);
  const barra = document.createElement("div"); // empty until the reader fills it; it lives in the page, hidden while nobody listens
  barra.className = "lec-sitio"; barra.hidden = true;
  pagina.append(barra);
  let lector: Lector | null = null, cargando = false, estado: EstadoLector = "parado", idioma = idiomaActivo();

  const voz = (): EstadoVoz => estadoVoz(hayVoz()?.getVoices() ?? null, idiomaActivo());
  const rotular = (): void => {
    const e = voz();
    boton.disabled = !e.ok;
    const [icon, texto] = estado === "leyendo" ? ["pause-fill", tx("Pause", "Pausa")] : estado === "pausa" ? ["play-fill", tx("Resume", "Seguir")] : ["play-fill", tx("Listen", "Escuchar")];
    boton.replaceChildren(ic(icon), el("span", { textContent: texto }));
    nota.textContent = motivo(e);
    nota.hidden = e.ok;
    if (e.ok) boton.removeAttribute("aria-describedby"); else boton.setAttribute("aria-describedby", nota.id);
  };
  const alCambiar = (e: EstadoLector): void => {
    const cerro = estado !== "parado" && e === "parado" && barra.contains(document.activeElement);
    estado = e; barra.hidden = e === "parado"; rotular();
    if (cerro) boton.focus(); // the X was pressed: the focus goes back to the button, not to nowhere
  };
  const nombre = (): string => (titulo ? titulo() : tituloDe(bloques().map((b) => b.textContent ?? "")));
  function parar(): void { cargando = false; lector?.parar(); }
  boton.addEventListener("click", () => {
    if (!voz().ok || !pagina.getClientRects().length) return; // no voice, or the page is not on screen (the narrow screen shows the list)
    if (lector) { lector.alternar(); return; }
    if (cargando) return;
    cargando = true;
    cargarLector().then((m) => {
      if (!cargando) return; // stopped while the chunk came
      cargando = false;
      lector = m.crearLector({ zona: bloques, barra, papel: true, titulo: nombre, alCambiar });
      lector?.alternar();
    }).catch(() => { cargando = false; });
  });
  // the page leaves the screen (the book closes, the narrow screen goes back to the list, another section): the voice stops with it
  const vigia = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => { if (es.some((e) => !e.isIntersecting)) parar(); }) : null;
  vigia?.observe(pagina);
  const alVoces = (): void => rotular();
  hayVoz()?.addEventListener?.("voiceschanged", alVoces);
  rotular();
  return {
    caja, parar,
    refrescar: () => { if (idioma !== idiomaActivo()) { idioma = idiomaActivo(); parar(); } lector?.refrescar(); rotular(); },
    desmontar: () => { parar(); vigia?.disconnect(); hayVoz()?.removeEventListener?.("voiceschanged", alVoces); barra.remove(); },
  };
}
