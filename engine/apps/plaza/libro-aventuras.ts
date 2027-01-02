// The book keeps the current page and the traveller's progress. The shared window owns the only list.
import { ESTADOS, rumbo, type Res } from "./misiones.ts";
import { firmaDe } from "./libro-logica.ts";
import { abrirLibroEn, cerrarLibro, dondeEstoy, sesionLibro } from "./libro-contexto.ts";
import { crearListaMundo, type VistaLista } from "./lista-mundo.ts";
import { criteriosAventuras, estadoPortada, portadas, type Conversacion, type Disponible, type Portada } from "./libro-aventuras-lista.ts";
import type { AventuraVista, PasoVista, VistaAventuras } from "./libro-logica.ts";
import { crearEscuchar, paginasConLector } from "./libro-escuchar.ts";
import { EVENTO_MIGAS } from "./libro-montaje.ts";
import { el } from "./dom.ts";
import { enSeguimiento, ponerEnSeguimiento, tomarPedida } from "./seguimiento-datos.ts";
import { decirALectores } from "./paneles.ts";
import { readStep, readingText } from "../../features/misiones/continuidad.ts";
import { boton, botonera, cabeza, datos, etiqueta, fila, grupo, ic, nota, parrafo, pestanas, volverALista } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import { informeJugador } from "./informe.ts";
import type { Seccion } from "./libro-seccion.ts";
import type { FilaCatalogo } from "../../features/misiones/client.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

/** Where the target of a step is, from you: its name, the distance and side in words, and the offset in metres (east, south). */
export type RumboVista = { nombre: string; texto: string; dx: number; dz: number };
export type DepsAventuras = {
  /** The quest book as the section shows it, now (libro-logica.ts vistaAventuras of the controller's book). */
  vista(): VistaAventuras;
  oferentes(): ReadonlySet<string>;
  /** What the server says the world offers me now (misiones@16 `catalogo`); absent or empty = the old marks only. */
  catalogo?(): readonly FilaCatalogo[];
  conversacion(): Conversacion | null;
  suscribir(repintar: () => void): () => void;
  /** Practise an objective (the server checks it; it never counts). */
  practice?: { current(): { mision: string; paso: number } | null; can(id: string, n: number): boolean; start(id: string, n: number): Res | void };
  /** Follow this adventure (or stop following it): the controller's seguir, plus the column of light when following. */
  seguir(id: string, seguida: boolean): Res | void;
  abandonar(id: string): Res | void;
  /** Open the end card of a done adventure that has one (absent: the world has none). */
  verEvaluacion?(id: string): void;
  /** Everybody's results: shown at the top only while `puede()` (the server says who directs, and refuses anyone else). */
  informe?: { puede(): boolean; abrir(): void; descargar?(): void };
  rumbo(id: string): RumboVista | null;
  /** What the page says when the book is empty (who to talk to, by device). */
  vacio(): string;
};

const SVG = "http://www.w3.org/2000/svg";
/** North-up radar: you in the middle, the target at its side and distance (nearer than 60 m = inside the ring). Line art only. */
function radar(): { svg: SVGSVGElement; poner(dx: number, dz: number): void } {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "lb-radar"); svg.setAttribute("viewBox", "0 0 72 64"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<circle cx="36" cy="34" r="12" opacity=".45"/><circle cx="36" cy="34" r="22" opacity=".45"/><circle cx="36" cy="34" r="30" opacity=".3"/>'
    + '<path opacity=".35" d="M36 4v60M6 34h60"/><path d="M36 1.5v5" stroke-width="1.5"/><circle cx="36" cy="34" r="1.6" fill="currentColor" stroke="none"/>'
    + '<circle class="lb-radar-dot" cx="36" cy="34" r="5" opacity=".5"/><circle class="lb-radar-dot" cx="36" cy="34" r="2.4" fill="currentColor" stroke="none"/>';
  const puntos = [...svg.querySelectorAll(".lb-radar-dot")];
  return {
    svg,
    poner(dx, dz) {
      const d = Math.hypot(dx, dz) || 1, r = 8 + 22 * Math.min(1, d / 60);
      const x = (36 + (dx / d) * r).toFixed(1), y = (34 + (dz / d) * r).toFixed(1);
      for (const p of puntos) { p.setAttribute("cx", x); p.setAttribute("cy", y); }
    },
  };
}

const leerEstado = (p: PasoVista): string => {
  const d = ESTADOS[p.estado], donde = p.donde && p.donde !== p.texto ? ` (${p.donde})` : "", falta = p.falta ? tx(` (opens in ${p.falta} s)`, ` (se abre en ${p.falta} s)`) : "";
  return `${d.dice}: ${p.texto}${donde}${falta}`;
};
const sufijoEspera = (p: PasoVista): string => (p.falta ? tx(`opens in ${p.falta} s`, `se abre en ${p.falta} s`) : "");

/** A signature of what the PAGE draws, without the countdown seconds (those change in place, see `latido`). */
const firmaPagina = (a: AventuraVista | undefined, confirma: boolean, vacio: string, extra: unknown): string =>
  firmaDe([idiomaActivo(), confirma, vacio, extra, a && { ...a, pasos: a.pasos.map((p) => ({ ...p, falta: p.falta > 0 })) }]);

function libro(px: number) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("width", String(px)); svg.setAttribute("height", String(px));
  // Static line art only; all adventure text goes through el() and textContent.
  svg.innerHTML = '<path d="M20 10Q12 5 2 8V33Q12 30 20 35Q28 30 38 33V8Q28 5 20 10V35" stroke="currentColor" stroke-linejoin="round" stroke-width="2" fill="none"/>';
  return svg;
}
function tarjeta(a: Portada, vista: VistaLista) {
  const b = el("button"), nombre = el("strong", { textContent: a.titulo }), estado = estadoPortada(a);
  const abrir = a.estado === "oferta" ? tx("View offer", "Ver oferta") : tx("View steps", "Ver pasos");
  const avance = a.estado === "oferta" && a.total === undefined ? tx("Ask the giver", "Por consultar")
    : a.estado === "oferta" ? tx(`${a.total} ${a.total === 1 ? "step" : "steps"}`, `${a.total} ${a.total === 1 ? "paso" : "pasos"}`)
    : tx(`${a.hechos} of ${a.total} ${a.total === 1 ? "step" : "steps"}`, `${a.hechos} de ${a.total} ${a.total === 1 ? "paso" : "pasos"}`);
  const seguida = a.estado === "activa" && a.seguida ? tx(" · You follow it", " · La sigues") : "";
  b.setAttribute("aria-label", `${abrir}: ${a.titulo}, ${avance}, ${estado}${seguida}`);
  if (vista === "lista") b.append(nombre, el("span", { textContent: avance }), el("span", { textContent: `${estado}${seguida} ›` }));
  else {
    nombre.append(libro(18));
    const dibujo = el("span", { className: "lm-imagen" }); dibujo.append(libro(38));
    const descripcion = a.descripcion || (a.estado === "oferta" ? "" : a.pasos.find(p => p.estado === "ahora")?.texto);
    b.append(nombre, dibujo, el("small", { textContent: avance }), el("small", { textContent: `${estado}${seguida}${descripcion ? ` · ${descripcion}` : ""}` }), el("span", { className: "lm-pie", textContent: abrir }));
  }
  return b;
}

export function crearAventuras(d: DepsAventuras): { seccion: Seccion; latido(): void } {
  // The four leaves of this section (approved wireframes quests · offers · practice · results): the left page chooses, the right one reads.
  let hoja: "lista" | "buscar" | "practicar" | "resultados" = "lista", pestana: "activa" | "hecha" = "activa";
  let sel = "", confirma = false, oferta: Disponible | undefined, pendiente = false; // pendiente: the next opening comes with a page already chosen
  let reading: { id: string; step: number } | null = null; // the step being read; never sent to the server
  let activo: { latido(): void; leer(): void; volverAlFiltro(): void } | null = null;
  const offers = (): Portada[] => {
    const ids = d.oferentes();
    const guias = sesionLibro()?.features.cards().filter(c => c.feature === "pnj" && ids.has(c.key))
      .map(c => ({ id: c.key, nombre: c.name, descripcion: c.description ?? "", at: c.at })) ?? [];
    return portadas(d.vista(), guias, d.conversacion(), d.catalogo?.() ?? []);
  };
  /** What the world offers me now, the suggested start first: free to take or leave. */
  const disponibles = (): { offer: Disponible; suggested: boolean }[] => {
    const rows = d.catalogo?.() ?? [];
    const todas = offers().filter((a): a is Disponible => a.estado === "oferta").map((offer) => ({ offer, suggested: rows.some((r) => r.mision === offer.id && r.recomendada === true) }));
    return todas.sort((a, b) => Number(b.suggested) - Number(a.suggested));
  };
  const lista = crearListaMundo<Portada>({
    ...criteriosAventuras, id: "aventuras", titulo: () => tx("Adventures", "Aventuras"), vistaInicial: "cuadricula",
    sesion: () => (sesionLibro()?.entity ?? -1) >= 0, clave: a => a.id, columnas: [1, 2, 0], tarjeta,
    elementos: offers,
    suscribir: d.suscribir,
    volver() {
      hoja = "buscar";
      pendiente = true; abrirLibroEn("aventuras"); pendiente = false;
      activo?.volverAlFiltro();
    },
    elegir(a) {
      lista.cerrar(); confirma = false;
      if (a.estado === "oferta") { hoja = "buscar"; oferta = a; } else { hoja = "lista"; oferta = undefined; sel = a.id; }
      pendiente = true; abrirLibroEn("aventuras"); pendiente = false; activo?.leer();
    },
  });

  const seccion: Seccion = {
    id: "aventuras", icono: "scroll", titulo: () => tx("Adventures", "Aventuras"),
    montar(cuerpo) {
      const { dos, izq, der, pag, nada } = paginasConLector(cuerpo, "lb-av");
      if (!pendiente) { hoja = "lista"; confirma = false; }
      const error = nota("");
      error.setAttribute("role", "alert");
      function enviado(r: Res | void): boolean {
        if (!r || r.ok) return true;
        error.textContent = r.why || tx("Could not send. Try again.", "No se pudo enviar. Inténtalo otra vez.");
        const control = document.activeElement?.closest(".lb-botonera");
        if (control && pag.contains(control)) control.after(error); else pag.append(error);
        error.scrollIntoView({ block: "nearest" });
        return false;
      }
      let firmaL = "", firmaP = "", pasosVivos: { li: HTMLElement; paso: PasoVista; cuenta: HTMLElement | null }[] = [];
      let rumboVivo: { id: string; quien: HTMLElement; dato: HTMLElement; radar: ReturnType<typeof radar> } | null = null;
      let ofertas: { offer: Disponible; suggested: boolean }[] = []; // looked up on changes, never on countdown ticks
      const lector = crearEscuchar(der, () => [pag.querySelector<HTMLElement>(".lb-av-titulo"), pag.querySelector<HTMLElement>(".lb-relato"), ...pag.querySelectorAll<HTMLElement>(".lb-paso .texto")].filter((x): x is HTMLElement => !!x));

      const conFoco = (raiz: HTMLElement): string | null => { const a = document.activeElement as HTMLElement | null; return a && raiz.contains(a) ? (a.dataset.foco ?? "") : null; };
      function devolverFoco(raiz: HTMLElement, clave: string | null) {
        if (!clave) return;
        const control = [...raiz.querySelectorAll<HTMLElement>("[data-foco]")].find(e => e.dataset.foco === clave);
        if (control && !control.matches(":disabled")) control.focus({ preventScroll: true });
        else if (hoja === "practicar") {
          // Reaching an end disables the arrow just used. Keep focus on the other arrow, not the world.
          const vuelta = raiz.querySelector<HTMLElement>('[data-foco="earlier"]:enabled, [data-foco="ahead"]:enabled, [data-foco="resume"]:enabled');
          if (vuelta) vuelta.focus(); else enfocarTitulo(raiz);
        }
      }

      const b = (texto: string, foco: string, alPulsar: () => void, tipo?: "primario" | "destructivo", icono?: string): HTMLButtonElement => {
        const x = boton(texto, { tipo, icono, alPulsar: () => { lector.parar(); alPulsar(); } });
        x.dataset.foco = foco;
        return x;
      };
      /** A boxed sentence with a bar at its side: what there is to know before doing anything. */
      const aviso = (texto: string): HTMLElement => el("p", { className: "lb-av-aviso", textContent: texto });
      const vista = () => d.vista();
      const todas = (v: VistaAventuras): AventuraVista[] => [...v.activas, ...v.hechas];
      const ir = (a: typeof hoja): void => {
        hoja = a; confirma = false; dos.classList.remove("lb-leyendo"); refrescar(true);
        izq.scrollTop = 0;
        if (a === "practicar" || a === "resultados") leer();
        else enfocarTitulo(izq);
      };
      const filaIr = (nombre: string, foco: string, alPulsar: () => void): HTMLElement => fila({ nombre, va: true, datos: { foco }, alPulsar: () => { lector.parar(); alPulsar(); } });
      const filaAventuras = (): HTMLElement => fila({ icono: "scroll", nombre: tx("Adventures", "Aventuras"), marca: teclas.etiqueta("misiones") || undefined, datos: { foco: "aventuras" }, alPulsar: () => { lector.parar(); ir("lista"); } });
      const rotulo = (): string => `${hoja === "lista" && teclas.etiqueta("misiones") ? `${teclas.etiqueta("misiones")} · ` : ""}${tx("Traveller's book", "Libro del viajero")}`;

      function leer() {
        dos.classList.add("lb-leyendo"); pag.scrollTop = 0; enfocarTitulo(pag);
      }
      function enfocarTitulo(pagina: HTMLElement) {
        const titulo = pagina.querySelector("h2");
        if (titulo) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
      }

      // ---------------------------------------------------------- left page
      function pintarIzquierda(v: VistaAventuras): void {
        const filas = todas(v).map((a) => [a.id, a.titulo, a.estado, a.seguida]);
        const f = firmaDe([idiomaActivo(), hoja, pestana, sel, filas, v.camino, hoja === "buscar" ? [oferta?.id, ofertas.map((o) => [o.offer.id, o.offer.titulo, o.suggested]), d.vacio()] : null]);
        if (f === firmaL) return;
        firmaL = f;
        const foco = conFoco(izq), y = izq.scrollTop;
        let partes: HTMLElement[];
        if (hoja === "buscar") {
          partes = [...cabeza(rotulo(), tx("Find adventures", "Buscar aventuras")),
            ...ofertas.map(({ offer, suggested }) => fila({ icono: "scroll", nombre: offer.titulo, sub: suggested ? tx("Suggested start", "Para empezar") : undefined, va: true, actual: offer.id === oferta?.id, datos: { foco: `oferta-${offer.id}` },
              alPulsar: () => { lector.parar(); oferta = offer; refrescar(true, false); leer(); } })),
            ...(ofertas.length ? [] : [nota(tx("Nothing new to accept right now. Talk to the people of the world.", "Ahora no hay ninguna por aceptar. Habla con la gente del mundo."))]),
            filaIr(tx("Search and filter", "Buscar y filtrar"), "filtrar", () => { confirma = false; cerrarLibro(); lista.abrir(); }),
            filaAventuras()];
        } else if (hoja === "practicar") {
          partes = [...cabeza(rotulo(), tx("Practise", "Practicar")), filaAventuras(),
            filaIr(tx("Find adventures", "Buscar aventuras"), "buscar", () => ir("buscar")), filaIr(tx("Results", "Resultados"), "resultados", () => ir("resultados"))];
        } else if (hoja === "resultados") {
          partes = [...cabeza(rotulo(), tx("Results", "Resultados")), filaAventuras(),
            fila({ icono: "globe-hemisphere-west", nombre: tx("Play", "Juego"), va: true, datos: { foco: "juego" }, alPulsar: () => { lector.parar(); cerrarLibro(); } })];
        } else {
          const tabs = pestanas({ rotulo: tx("Which adventures", "Qué aventuras"), elegida: pestana,
            opciones: [{ id: "activa", texto: tx("Active", "Activas") }, { id: "hecha", texto: tx("Completed", "Completadas") }],
            alElegir: (id) => { lector.parar(); pestana = id; sel = ""; confirma = false; refrescar(true, false); } });
          for (const x of Array.from(tabs.el.children) as HTMLElement[]) x.dataset.foco = `pestana-${x.dataset.id}`;
          partes = [...cabeza(rotulo(), tx("Adventures", "Aventuras")), tabs.el,
            ...(pestana === "activa" ? v.activas : v.hechas).map((a) => fila({ icono: a.seguida && a.estado === "activa" ? "push-pin" : "scroll", nombre: a.titulo,
              sub: a.estado === "activa" && a.seguida ? tx("Followed", "En seguimiento") : undefined, va: true, actual: a.id === sel, datos: { foco: `av-${a.id}`, estado: a.estado },
              alPulsar: () => { lector.parar(); confirma = false; sel = a.id; refrescar(true, false); leer(); } })),
            filaIr(tx("Find adventures", "Buscar aventuras"), "buscar", () => ir("buscar"))];
          // the director's results and my own reports live one row further, beside what is already done
          if (pestana === "hecha") {
            partes.push(filaIr(tx("Results", "Resultados"), "resultados", () => ir("resultados")));
            if (v.camino.total > 0) partes.push(nota(tx(`Your road: ${v.camino.hechos} of ${v.camino.total} steps`, `Tu camino: ${v.camino.hechos} de ${v.camino.total} pasos`)));
          }
        }
        izq.replaceChildren(...partes);
        izq.scrollTop = y;
        devolverFoco(izq, foco);
      }

      // ---------------------------------------------------------- right page
      function poner(partes: HTMLElement[], arriba: boolean, migas: string): void {
        const foco = conFoco(pag), y = pag.scrollTop;
        const atras = volverALista(dos, tx("Back", "Volver"));
        atras.dataset.foco = "volver";
        atras.addEventListener("click", () => {
          lector.parar();
          if (hoja === "practicar") { ir("lista"); leer(); pag.querySelector<HTMLElement>('[data-foco="practicar"]')?.focus(); }
          else if (hoja === "resultados") { pestana = "hecha"; sel = ""; ir("lista"); izq.querySelector<HTMLElement>('[data-foco="resultados"]')?.focus(); }
          else izq.querySelector<HTMLElement>('[aria-current="true"], [data-foco="filtrar"]')?.focus();
        });
        pag.replaceChildren(atras, ...partes);
        pag.scrollTop = arriba ? 0 : y;
        devolverFoco(pag, foco);
        dos.dataset.hoja = hoja;
        cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: hoja === "lista" ? "" : migas }));
      }

      function paginaOferta(o: Disponible, arriba: boolean): void {
        const { titulo, guia, descripcion, oferta: ficha } = o, yo = dondeEstoy();
        const h = cabeza(tx(`Offer · Talk to ${guia.nombre}`, `Oferta · Habla con ${guia.nombre}`), titulo);
        h[1].classList.add("lb-av-titulo");
        const partes = [...h];
        if (descripcion) partes.push(el("p", { className: "lb-p lb-relato", textContent: descripcion }));
        if (ficha?.objetivos.length) partes.push(datos(ficha.objetivos.map((texto, n) => [String(n + 1), texto] as const)));
        else if (o.total !== undefined) partes.push(nota(tx(`${o.total} ${o.total === 1 ? "step" : "steps"}`, `${o.total} ${o.total === 1 ? "paso" : "pasos"}`)));
        if (ficha?.premios) partes.push(nota(ficha.premios));
        partes.push(aviso(tx("Accept this adventure during the conversation.", "Acepta la aventura durante la conversación.")));
        if (guia.at && yo) {
          const lugar = rumbo(guia.at.x - yo.x, guia.at.z - yo.z);
          partes.push(nota(tx(`Guide: ${lugar}`, `Guía: ${lugar}`)));
        }
        partes.push(fila({ icono: "globe-hemisphere-west", nombre: tx("Back to the world", "Volver al mundo"), va: true, datos: { foco: "mundo" }, alPulsar: () => { lector.parar(); cerrarLibro(); } }));
        poner(partes, arriba, tx("Find adventures", "Buscar aventuras"));
      }

      /** «Abandon», and its confirmation: the same on the adventure's page and on the practice page. */
      function abandono(id: string): HTMLElement[] {
        const confirmar = (si: boolean) => {
          confirma = si; refrescar(false, false);
          pag.querySelector<HTMLElement>(si ? '[data-foco="no"]' : '[data-foco="dejar"]')?.focus();
          if (si) pag.scrollTop = pag.scrollHeight;
        };
        if (!confirma) return [b(tx("Abandon", "Abandonar"), "dejar", () => confirmar(true))];
        return [b(tx("Cancel", "Cancelar"), "no", () => confirmar(false)),
          b(tx("Yes, abandon", "Sí, abandonar"), "si", () => { if (enviado(d.abandonar(id))) confirmar(false); }, "destructivo", "prohibit")];
      }
      const perdida = (): HTMLElement => nota(tx("You will lose what you have done in this adventure.", "Perderás lo que llevas de esta aventura."));

      /** Reading around (earlier steps again, later ones ahead) and practising what gives or changes nothing. Only the server advances. */
      function paginaPractica(a: AventuraVista | undefined, arriba: boolean): void {
        if (!a) { poner([nada(tx("Choose an adventure to practise.", "Elige una aventura para practicar."))], arriba, tx("Practise", "Practicar")); return; }
        const hecha = a.estado === "hecha", now = hecha ? -1 : Math.max(0, a.pasos.findIndex((p) => p.estado === "ahora"));
        const seen = reading?.id === a.id && reading.step < a.total ? reading.step : null;
        const said = (n: number) => readingText(n, a.total, a.pasos[n].texto, a.pasos[n].estado === "hecho", idiomaActivo());
        const trying = d.practice?.current(), here = trying?.mision === a.id ? trying.paso : null;
        const move = (label: string, key: string, by: number) => {
          const step = readStep(a.total, now, seen, by);
          const control = b(label, key, () => {
            reading = step === null ? null : { id: a.id, step };
            refrescar(false, false); decirALectores(said(step ?? now));
          });
          control.disabled = here !== null || step === seen || (seen ?? now) + by < 0;
          return control;
        };
        const h = cabeza(tx("Practice · Does not count", "Práctica · No cuenta"), a.titulo);
        const objetivo = a.pasos.find(p => p.n === here);
        const partes = [...h, aviso(objetivo ? tx(`Practising step ${objetivo.n + 1}: ${objetivo.texto}`, `Practica el paso ${objetivo.n + 1}: ${objetivo.texto}`)
          : seen !== null ? said(seen) : a.pasos[now]?.texto ?? tx("Skip ahead to read the first step.", "Pulsa «Saltar adelante» para leer el primer paso."))];
        partes.push(botonera(move(tx("Earlier step", "Paso anterior"), "earlier", -1), move(tx("Skip ahead", "Saltar adelante"), "ahead", 1)));
        const resume = b(hecha ? tx("Stop", "Dejarlo") : tx("Resume my step", "Retomar"), "resume", () => {
          if (here !== null && !enviado(d.practice!.start(a.id, -1))) return;
          reading = null; refrescar(false, false);
        });
        resume.disabled = seen === null && here === null;
        partes.push(botonera(resume, ...(hecha ? [] : abandono(a.id))));
        if (confirma && !hecha) partes.push(perdida());
        const target = a.pasos[seen ?? now];
        if (target && here === null && d.practice?.can(a.id, target.n)) partes.push(botonera(b(tx("Practise this step", "Practicar este paso"), "practise", () => enviado(d.practice!.start(a.id, target.n)), "primario")));
        poner(partes, arriba, tx("Practise", "Practicar"));
      }

      /** The player's own reports (the visit so far and one per closed attempt) and, for who directs, everybody's results. */
      function paginaResultados(arriba: boolean): void {
        const dirige = d.informe?.puede() === true, mio = informeJugador.actual;
        const partes: HTMLElement[] = [];
        if (dirige) {
          partes.push(...cabeza("", tx("Group results", "Resultados del grupo")), parrafo(tx("How the group is doing and what to improve.", "Cómo va el grupo y qué mejorar.")));
          const ver = b(tx("View report", "Ver informe"), "informe-ver", () => d.informe?.abrir(), "primario", "scroll"); ver.setAttribute("aria-haspopup", "dialog");
          partes.push(botonera(ver, ...(d.informe?.descargar ? [b(tx("Download group report", "Descargar informe del grupo"), "informe-bajar", () => d.informe?.descargar?.())] : [])));
        } else partes.push(...cabeza("", tx("Your results", "Tus resultados")), aviso(tx("The group's results are only shown to whoever directs.", "Los resultados del grupo solo los ve quien dirige.")));
        if (mio) {
          const informe = (nombre: string, clave?: number): HTMLElement[] => {
            const par = (["ver", "descargar"] as const).map((que) => {
              const texto = que === "ver" ? tx("View", "Ver") : tx("Download", "Descargar");
              const x = b(texto, `mio-${que}-${clave ?? "visita"}`, () => mio[que](clave)); x.setAttribute("aria-label", `${texto}: ${nombre}`);
              return x;
            });
            return [parrafo(nombre), botonera(...par)];
          };
          partes.push(grupo(tx("Your reports", "Tus informes")), ...informe(tx("This visit so far", "Esta visita hasta ahora")),
            ...mio.cerrados().reverse().flatMap((e) => informe(`${e.titulo} · ${tx("attempt", "intento")} ${e.intento} · ${e.estado === "hecha" ? tx("completed", "completada") : tx("abandoned", "abandonada")}`, e.clave)));
        }
        poner(partes, arriba, tx("Results", "Resultados"));
      }

      function paginaAventura(a: AventuraVista, arriba: boolean): void {
        const hecha = a.estado === "hecha", enCamino = Math.min(a.hechos + 1, a.total);
        const h = cabeza(hecha ? tx("Adventure done", "Aventura hecha") : tx(`Adventure · step ${enCamino} of ${a.total}`, `Aventura · paso ${enCamino} de ${a.total}`), a.titulo);
        h[1].classList.add("lb-av-titulo");
        const partes: HTMLElement[] = [...h];
        if (!hecha) {
          const sg = b(a.seguida ? tx("Stop following", "Dejar de seguir") : tx("Follow this adventure", "Seguir esta aventura"), "seguir", () => enviado(d.seguir(a.id, a.seguida)), a.seguida ? undefined : "primario", a.seguida ? "push-pin-slash" : "push-pin");
          const listada = enSeguimiento(a.id), bajo = b(listada ? tx("Hide under the map", "Ocultar bajo el mapa") : tx("Show under the map", "Mostrar bajo el mapa"), "seguimiento", () => { ponerEnSeguimiento(a.id, !listada); refrescar(false, false); });
          bajo.classList.add("lb-av-seguimiento");
          partes.push(botonera(sg, bajo));
        }
        partes.push(botonera(lector.caja));
        if (a.descripcion) partes.push(el("p", { className: "lb-p lb-relato", textContent: a.descripcion }));
        if (hecha) partes.push(nota(tx(`${a.hechos} of ${a.total} steps.`, `${a.hechos} de ${a.total} pasos.`)));
        partes.push(grupo(hecha ? tx("What you did", "Lo que hiciste") : tx("What you have to do", "Lo que tienes que hacer")));
        const ol = el("ol", { className: "lb-pasos" });
        let rumboPuesto = false;
        for (const p of a.pasos) {
          const li = el("li", { className: "lb-paso" }), marca = el("span", { className: "lb-marca" });
          li.dataset.estado = p.estado; li.setAttribute("aria-label", leerEstado(p));
          marca.setAttribute("aria-hidden", "true");
          if (p.estado === "hecho") marca.append(ic("check", 16)); else if (p.estado === "bloqueado") marca.append(ic("lock-key", 16));
          const dentro = el("div"), linea = el("div", { className: "lb-paso-fila" }), estado = el("span", { className: "lb-estado", textContent: ESTADOS[p.estado].dice });
          estado.setAttribute("aria-hidden", "true");
          linea.append(el("span", { className: "solo-lector", textContent: `${ESTADOS[p.estado].dice}: ` }), el("span", { className: "texto lb-paso-t", textContent: p.texto }), estado);
          dentro.append(linea);
          let cuenta: HTMLElement | null = null;
          const destino = p.estado === "ahora" && !rumboPuesto ? d.rumbo(a.id) : null;
          if (p.donde && p.donde !== destino?.nombre && p.donde !== p.texto) dentro.append(nota(p.donde));
          if (p.falta) { cuenta = el("p", { className: "lb-nota lb-espera", textContent: sufijoEspera(p) }); cuenta.setAttribute("aria-hidden", "true"); dentro.append(cuenta); }
          if (destino) {
            rumboPuesto = true;
            const rd = radar(), caja = el("div", { className: "lb-rumbo" }), texto = el("div"), nombre = el("p", { className: "lb-rumbo-quien", textContent: destino.nombre }), dato = el("span", { className: "lb-rumbo-dato", textContent: destino.texto });
            texto.append(etiqueta(tx("Heading", "Rumbo")), nombre, dato);
            rd.poner(destino.dx, destino.dz); caja.append(rd.svg, texto); dentro.append(caja);
            rumboVivo = { id: a.id, quien: nombre, dato, radar: rd };
          }
          li.append(marca, dentro); ol.append(li); pasosVivos.push({ li, paso: p, cuenta });
        }
        partes.push(ol);
        const actual = hecha ? undefined : a.pasos.find((p) => p.estado === "ahora") ?? a.pasos[0];
        if (actual?.pista) {
          const salida = el("p", { className: "lb-nota" });
          salida.setAttribute("role", "status");
          const hints = informeJugador.actual?.hints;
          let level = hints?.level(a.id, actual.n) ?? 0;
          const label = () => !level ? tx("Hint", "Pista") : level === 1 && actual.instruccion ? tx("Show instructions", "Ver instrucciones") : tx("Repeat help", "Repetir ayuda");
          const text = () => level === 2 ? actual.instruccion || actual.pista! : actual.pista!;
          if (level) salida.textContent = text();
          const ayuda = b(label(), "hint", () => {
            level = hints?.request(a.id, a.titulo, actual.n, !!actual.instruccion) ?? (level && actual.instruccion ? 2 : 1);
            // The status already announces a new hint; repeat it only when the text did not change.
            const pista = text();
            if (salida.textContent === pista) decirALectores(pista);
            else salida.textContent = pista;
            ayuda.querySelector("span:last-child")!.textContent = label();
            salida.scrollIntoView({ block: "nearest" });
          });
          partes.push(botonera(ayuda), salida);
        }
        if (a.recompensas.length) {
          partes.push(grupo(hecha ? tx("What you received", "Lo que recibiste") : tx("What you will receive", "Lo que recibirás")),
            datos(a.recompensas.map((r) => [r.tipo === "insignia" ? tx("Badge", "Insignia") : tx("Item", "Objeto"), r.nombre] as const)));
        }
        partes.push(filaIr(tx("Practise", "Practicar"), "practicar", () => ir("practicar")));
        if (hecha && a.evaluacion && d.verEvaluacion) {
          const ver = b(tx("View evaluation", "Ver evaluación"), "evaluacion", () => d.verEvaluacion?.(a.id));
          ver.classList.add("ver-evaluacion"); ver.setAttribute("aria-label", tx(`View evaluation: ${a.titulo}`, `Ver evaluación: ${a.titulo}`)); // the visible words come first (WCAG label in name)
          partes.push(botonera(ver));
        }
        if (hecha) {
          const row = d.catalogo?.().find((r) => r.mision === a.id), guide = row && d.oferentes().has(row.pnj) ? sesionLibro()?.features.cards().find((c) => c.feature === "pnj" && c.key === row.pnj) : undefined;
          if (row && guide) partes.push(botonera(b(tx("Play it again", "Repetir la aventura"), "again", () => { // the server lists it again, so it can be taken again from its giver
            oferta = { estado: "oferta", id: row.mision, titulo: row.titulo, descripcion: a.descripcion, total: row.pasos, guia: { id: guide.key, nombre: guide.name, descripcion: guide.description ?? "", at: guide.at } };
            hoja = "buscar"; refrescar(true, false); leer();
          })));
        } else {
          partes.push(botonera(...abandono(a.id)));
          if (confirma) partes.push(perdida());
        }
        poner(partes, arriba, a.titulo);
      }

      function pintarPagina(v: VistaAventuras, arriba: boolean): void {
        const a = todas(v).find((x) => x.id === sel), dirige = d.informe?.puede() === true;
        const practica = d.practice?.current() ?? null;
        const hayFilas = (pestana === "activa" ? v.activas : v.hechas).length > 0;
        const f = firmaDe([hoja, hoja === "buscar" ? [idiomaActivo(), oferta, d.vacio()] : firmaPagina(a, confirma, a ? "" : d.vacio(), [reading, practica, a ? enSeguimiento(a.id) : null,
          hoja === "resultados" ? [dirige, informeJugador.actual?.cerrados().length] : null, pestana, hayFilas, todas(v).length > 0])]);
        if (f === firmaP) return;
        firmaP = f;
        pasosVivos = []; rumboVivo = null;
        if (hoja !== "lista" || !a) lector.parar();
        if (hoja === "buscar") { if (oferta) paginaOferta(oferta, arriba); else poner([nada(tx("When someone offers you an adventure, you will read it here.", "Cuando alguien te ofrezca una aventura, la leerás aquí."))], arriba, tx("Find adventures", "Buscar aventuras")); }
        else if (hoja === "practicar") paginaPractica(a, arriba);
        else if (hoja === "resultados") paginaResultados(arriba);
        else if (a) paginaAventura(a, arriba);
        else {
          const mensaje = hayFilas ? tx("Choose an adventure from the list.", "Elige una aventura de la lista.")
            : pestana === "hecha" ? tx("You haven't completed any adventures yet.", "Aún no has completado ninguna aventura.")
            : v.hechas.length ? tx("No active adventures. Find a new one.", "No tienes aventuras en curso. Busca una nueva.") : d.vacio();
          poner([nada(mensaje, !hayFilas)], arriba, "");
        }
      }

      function refrescar(arriba = false, updateOffer = true): void {
        const v = vista();
        const pedida = tomarPedida(), pide = !!pedida && todas(v).some((x) => x.id === pedida); // from the tracker
        if (pide) { hoja = "lista"; sel = pedida; oferta = undefined; confirma = false; }
        const elegida = todas(v).find((x) => x.id === sel);
        if (sel && !elegida) { sel = ""; confirma = false; dos.classList.remove("lb-leyendo"); }
        if (elegida) pestana = elegida.estado === "hecha" ? "hecha" : "activa";
        if (updateOffer && hoja === "buscar") {
          ofertas = disponibles();
          // Keep the selection, not a snapshot of the previous language's offer.
          const actual = ofertas.find((o) => o.offer.id === oferta?.id)?.offer, replay = v.hechas.find((x) => x.id === oferta?.id);
          oferta = actual ?? (oferta && replay ? { ...oferta, titulo: replay.titulo, descripcion: replay.descripcion } : ofertas[0]?.offer);
        }
        pintarIzquierda(v); pintarPagina(v, arriba || pide);
        if (pide) leer();
      }
      /** Every 250 ms while open: the countdown seconds and the heading change in place, nothing is rebuilt for them. */
      function latido(): void {
        refrescar(false, false); // no offer lookup on countdown ticks
        const a = todas(vista()).find((x) => x.id === sel);
        if (a) a.pasos.forEach((p, k) => {
          const vivo = pasosVivos[k];
          if (!vivo?.cuenta) return;
          const t = sufijoEspera(p);
          if (vivo.cuenta.textContent !== t) { vivo.cuenta.textContent = t; vivo.li.setAttribute("aria-label", leerEstado(p)); }
        });
        const r = rumboVivo && d.rumbo(rumboVivo.id);
        if (rumboVivo && r) {
          if (rumboVivo.dato.textContent !== r.texto) { rumboVivo.dato.textContent = r.texto; rumboVivo.radar.poner(r.dx, r.dz); }
          if (rumboVivo.quien.textContent !== r.nombre) rumboVivo.quien.textContent = r.nombre;
        }
      }

      refrescar(true);
      activo = { latido, leer, volverAlFiltro() {
        dos.classList.remove("lb-leyendo");
        izq.querySelector<HTMLElement>('[data-foco="filtrar"]')?.focus();
      } };
      return {
        refrescar: () => {
          if (oferta && d.conversacion()?.oferta?.mision !== oferta.id && !d.oferentes().has(oferta.guia.id)) oferta = undefined;
          lector.refrescar(); firmaL = ""; firmaP = ""; refrescar();
        },
        // the book opened again, or its foot button pressed: back to the list of adventures
        reabrir: () => { if (!pendiente) { hoja = "lista"; confirma = false; dos.classList.remove("lb-leyendo"); } firmaL = ""; firmaP = ""; refrescar(true); },
        desmontar: () => { lector.desmontar(); activo = null; },
      };
    },
  };
  return { seccion, latido: () => activo?.latido() };
}
