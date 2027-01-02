// The traveller's book, put together: what misiones.ts loads (lazily, the first time the book is opened or a moment after the
// first frame) to paint inside #libro. It builds the sections (the index first), hands the Adventures one the quest book and its actions
// through `DepsAventuras`, and gives misiones.ts three things to call: `pintar` (the book changed or the language did),
// `latido` (every 250 ms while open: countdowns and heading, in place) and `abrir` (every opening starts on Adventures).
// The frame (head, foot) is marco-casa.ts: this file fills the body and hands the foot its strip of sections.
import { crearAventuras } from "./libro-aventuras.ts";
import type { DepsAventuras } from "./libro-aventuras.ts";
import { vistaAventuras } from "./libro-logica.ts";
import { crearInsignias } from "./libro-insignias.ts";
import { montarSecciones } from "./libro-montaje.ts";
import type { Montaje } from "./libro-montaje.ts";
import { ponerAcceso, tiraDelPie } from "./marco-casa.ts";
import type { Seccion } from "./libro-seccion.ts";
import type { Mision } from "./misiones.ts";
import "./libro-estilo.ts"; // the book's look (libro.css) travels with this chunk
import { seccionSaber } from "./libro-saber.ts";
import { seccionAcciones } from "./libro-acciones.ts";
import { seccionConjuros } from "./libro-conjuros.ts";
import { seccionMapa } from "./libro-mapa.ts";
import { seccionCodice } from "./libro-codice.ts";
import { seccionIndice } from "./indice-juego-seccion.ts";

export type Vista = { abrir(seccion?: Seccion["id"]): void; pintar(): void; latido(): void; desmontar(): void };

/** `cuerpo`: where the book paints (the panel's body); `titulo`: the head's; `panel`: #libro itself. */
export function crearVista(o: { panel: HTMLElement; cuerpo: HTMLElement; titulo?: HTMLElement; ahoras: () => ReadonlySet<string>; aventuras: Omit<DepsAventuras, "vista">; libro: () => readonly Mision[] }): Vista {
  o.panel.classList.add("lb-caja");
  const av = crearAventuras({ ...o.aventuras, vista: () => vistaAventuras(o.libro(), o.ahoras()) });
  const secciones = [
    seccionIndice,
    av.seccion,
    seccionSaber,
    seccionAcciones,
    seccionConjuros,
    seccionMapa,
    seccionCodice,
    crearInsignias(o.libro),
  ];
  const m: Montaje = montarSecciones(o.cuerpo, secciones, { titulo: o.titulo, tira: tiraDelPie(o.panel), inicial: "aventuras", alIr: (id) => ponerAcceso(o.panel, id === "indice" ? "" : `ir-${id}`) });
  return {
    abrir: (seccion = "aventuras") => m.ir(seccion),
    pintar: () => m.refrescar(),
    latido: () => { if (m.actual() === "aventuras") av.latido(); },
    desmontar: () => m.desmontar(),
  };
}
