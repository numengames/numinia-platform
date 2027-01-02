// The «Insignias» section of the traveller's book: the badges of the quest book (tu-logica.ts insigniasDelLibro, read only) as
// rows on the left (the count «n of m» over them) and, on the right, the page of the badge chosen with its medallion: what it is, whether you have it and, if not, which adventure gives it and how far you are. Only what the book
// really knows is shown: no rarity, date or story is made up, and nothing here changes the data.
import { vistaInsignias, indiceConTecla } from "./libro-logica.ts";
import type { InsigniaVista } from "./libro-logica.ts";
import { crearEscuchar, paginasConLector } from "./libro-escuchar.ts";
import { el } from "./dom.ts";
import { botonera, cabeza, datos, fila, grupo, ic, ilustracion, leer, parrafo, volverALista } from "./piezas.ts";
import { abrirLibroEn } from "./libro-contexto.ts";
import { teclas } from "./teclas.ts";
import type { Mision } from "./misiones.ts";
import type { Seccion } from "./libro-seccion.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

const SVG = "http://www.w3.org/2000/svg";
/** The medallion: an octagon (a stepped frame) with the badge's icon over it. `size` in px; locked ones show a lock. */
export function medallon(on: boolean, size: number, grande = false): HTMLElement {
  const m = el("span", { className: `lb-med ${on ? "on" : "off"}${grande ? " grande" : ""}` });
  m.style.width = m.style.height = `${size}px`;
  m.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size));
  svg.innerHTML = '<polygon class="f" points="18,2 46,2 62,18 62,46 46,62 18,62 2,46 2,18" stroke-width="1.5"/>'
    + '<polygon class="i" points="21,7 43,7 57,21 57,43 43,57 21,57 7,43 7,21"/><path class="t" d="M32 2v3M32 59v3M2 32h3M59 32h3"/>';
  m.append(svg, ic(on ? "medal" : "lock-key", Math.round(size * 0.375)));
  return m;
}

export function crearInsignias(libro: () => readonly Mision[]): Seccion {
  let sel = ""; // kept when you leave the section and come back
  return {
    id: "insignias", icono: "shield-check", titulo: () => tx("Badges", "Insignias"),
    montar(cuerpo) {
      const { dos, izq, der, pag, nada } = paginasConLector(cuerpo, "lb-in");
      let firma = "";
      const lector = crearEscuchar(der, () => [...pag.querySelectorAll<HTMLElement>("[data-leer]")]);
      const clave = (b: InsigniaVista): string => `${b.nombre}\n${b.mision}`;

      function pintar(arriba = false): void {
        const lista = vistaInsignias(libro());
        const f = JSON.stringify([idiomaActivo(), sel, lista]);
        if (f === firma) return;
        firma = f;
        if (!lista.some((b) => clave(b) === sel)) sel = "";
        const foco = document.activeElement instanceof HTMLElement && izq.contains(document.activeElement) ? document.activeElement.dataset.clave : undefined;
        const ganadas = lista.filter((b) => b.conseguida).length;

        izq.replaceChildren(...cabeza(tx("Earned and pending", "Ganadas y pendientes"), tx("Badges", "Insignias")),
          fila({ icono: "scroll", nombre: tx("See adventures", "Ver aventuras"), marca: teclas.etiqueta("misiones") || undefined, alPulsar: () => abrirLibroEn("aventuras") }),
          ...(lista.length ? [grupo(tx(`${ganadas} of ${lista.length} earned`, `${ganadas} de ${lista.length} ganadas`))] : []),
          ...lista.map((b) => fila({ icono: b.conseguida ? "medal" : "lock-key", nombre: b.nombre, sub: b.conseguida ? tx("Earned", "Ganada") : tx("Pending", "Pendiente"), va: true, actual: clave(b) === sel, datos: { clave: clave(b) } })));
        if (foco) izq.querySelectorAll<HTMLElement>("[data-clave]").forEach((e) => { if (e.dataset.clave === foco) e.focus({ preventScroll: true }); });

        const b = lista.find((x) => clave(x) === sel);
        lector.parar();
        if (!b) {
          lector.caja.remove();
          pag.replaceChildren(nada(lista.length ? tx("Choose a badge from the list.", "Elige una insignia de la lista.") : tx("Complete adventures to earn badges.", "Completa aventuras para ganar insignias."), !lista.length));
          dos.classList.remove("lb-leyendo");
          return;
        }
        const h = cabeza(b.conseguida ? tx("Badge · Earned", "Insignia · Ganada") : tx("Badge · Pending", "Insignia · Pendiente"), b.nombre);
        h[1].dataset.leer = "";
        const como = parrafo(b.conseguida ? tx(`You completed the adventure «${b.mision}».`, `Completaste la aventura «${b.mision}».`) : tx(`Complete the adventure «${b.mision}».`, `Completa la aventura «${b.mision}».`));
        como.dataset.leer = "";
        const caja = botonera(lector.caja);
        const resto = !b.conseguida && b.progreso && b.progreso.total > 0 ? [datos([[tx("Progress", "Avance"), tx(`${b.progreso.hechos} of ${b.progreso.total} steps`, `${b.progreso.hechos} de ${b.progreso.total} pasos`)]])] : [];
        const atras = volverALista(dos, tx("Back", "Volver"));
        atras.addEventListener("click", () => izq.querySelector<HTMLElement>("[aria-current=true]")?.focus());
        pag.replaceChildren(atras, ...h, ilustracion(medallon(b.conseguida, 96, true)), como, ...resto, caja);
        pag.scrollTop = arriba ? 0 : pag.scrollTop;
        if (arriba && !izq.getClientRects().length) { h[1].tabIndex = -1; h[1].focus({ preventScroll: true }); }
      }
      izq.addEventListener("click", (e) => {
        const c = (e.target as HTMLElement).closest<HTMLElement>("[data-clave]");
        if (!c?.dataset.clave) return;
        sel = c.dataset.clave; firma = ""; leer(dos); pintar(true);
        if (izq.getClientRects().length) izq.querySelector<HTMLElement>("[aria-current=true]")?.focus();
      });
      izq.addEventListener("keydown", (e) => {
        const celdas = [...izq.querySelectorAll<HTMLElement>("[data-clave]")], i = celdas.indexOf(document.activeElement as HTMLElement);
        const j = indiceConTecla(celdas.length, i, e.key);
        if (j < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        sel = celdas[j].dataset.clave ?? sel; firma = ""; pintar(true);
        izq.querySelector<HTMLElement>("[aria-current=true]")?.focus();
      });
      pintar(true);
      return { refrescar: () => { lector.refrescar(); pintar(); }, desmontar: () => lector.desmontar() };
    },
  };
}
