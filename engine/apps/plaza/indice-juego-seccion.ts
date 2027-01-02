// The index: a row goes through its door. Only leaving asks first. The separate pin button and digit shortcuts
// keep the bar accessible without dragging, including doors that are not in the world's registry of actions.
import { alCambiarIdioma, idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { consultarLista, inicioLista } from "./lista-mundo-estado.ts";
import { el } from "./dom.ts";
import { abrirEntrada, disponible, ENTRADAS, GRUPOS, vaEnLaBarra } from "./indice-juego.ts";
import type { Entrada } from "./indice-juego.ts";
import { cerrarLibro } from "./libro-contexto.ts";
import { cargaDeAccion, MIME_ACCION, textoDeCarga } from "./libro-acciones-datos.ts";
import { huecoDeTecla, numeroDeHueco, ponerEnLaBarra } from "./libro-acciones-barra.ts";
import { boton, botonera, buscador, cabeza, datos, dosPaginas, fila, grupo, leer, nota, parrafo, pestanas, vacio, volverALista } from "./piezas.ts";
import type { Seccion } from "./libro-seccion.ts";
import { EVENTO_MIGAS } from "./libro-montaje.ts";
import { ponerAcceso } from "./marco-casa.ts";
import { arriba, capa, RANGO } from "./capas.ts";
import { teclado } from "./teclado.ts";
import { teclas } from "./teclas.ts";
import { paginasDeSalida } from "./menu-juego-salida.ts";
import "./indice-juego.css";
import "./menu-juego.css";

const ACCESOS = ["ir-aventuras", "ir-gente", "ir-avisos", "ir-camara", "ir-ajustes", "ir-editar", "ir-salir-mundo"];
const deViaje = (x: Entrada): boolean => x.destino.tipo === "seccion";
const esMovil = (): boolean => document.documentElement.dataset.aparato?.startsWith("movil") === true;
const teclaDe = (x: Entrada): string => x.tecla && !esMovil() ? teclas.etiqueta(x.tecla) : "";
const titulo = () => tx("Book index", "Índice del libro");

export const seccionIndice: Seccion = {
  id: "indice", titulo, icono: "list",
  montar(cuerpo) {
    const { raiz, izq, pag } = dosPaginas(cuerpo, "lb-index");
    const libro = cuerpo.closest<HTMLElement>("#libro");
    // A pin on the index opens the index, never the leave confirmation.
    let hoja = "";
    const vuelta = libro?.querySelector<HTMLButtonElement>(".mc-volver");
    const ancho = matchMedia("(min-width: 721px)");
    const esPc = () => ancho.matches && !esMovil();
    let pc = esPc(), detalle = "", firma = "", filaDeBarra = 0;
    let lista: Entrada[] = [];
    let origen: HTMLElement | null = null;
    const query = inicioLista("lista");
    const results = el("div", { className: "lb-index-results" });
    const count = el("span", { className: "lb-cuenta" }); count.setAttribute("role", "status");
    const filtro = buscador("", (texto) => { query.buscar = texto; results.scrollTop = 0; listar(); });
    filtro.classList.add("lb-index-search"); filtro.append(count);
    const search = filtro.querySelector("input")!; search.autocomplete = "off";
    const rotulo = el("div");
    izq.classList.add("lb-index-nav"); izq.append(rotulo, filtro, results);
    const aparte = el("aside", { className: "lb-izq lb-index-aparte" });
    const aviso = nota(""); aviso.setAttribute("role", "status");

    function rotular(): void {
      const nombre = aparte.parentElement ? lista.find(x => x.id === detalle)?.nombre() ?? "" : "";
      const acceso = detalle || "ir-indice";
      if (libro && libro.dataset.acceso !== acceso) ponerAcceso(libro, acceso);
      if (hoja !== nombre) { hoja = nombre; cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: hoja })); }
      if (vuelta) {
        const atras = detalle ? tx("Back to the index", "Volver al índice") : tx("Back to the world", "Volver al mundo");
        if (vuelta.hasAttribute("data-tip")) vuelta.dataset.tip = atras; else vuelta.title = atras;
        vuelta.setAttribute("aria-label", atras);
      }
    }
    function alIndice(): void {
      const id = detalle; detalle = ""; raiz.classList.remove("lb-leyendo"); pagina();
      const destino = origen?.isConnected ? origen : raiz.querySelector<HTMLElement>(`[data-sel="${id}"]`);
      (destino ?? search).focus(); origen = null;
    }
    function abrirDetalle(x: Entrada, desde: HTMLElement): void {
      origen = desde; detalle = x.id; leer(raiz); pagina();
      const foco = pag.querySelector<HTMLElement>(".lb-primario") ?? pag.querySelector<HTMLElement>(".lb-titulo");
      if (foco?.tagName === "H2") foco.tabIndex = -1;
      foco?.focus();
    }
    const poner = async (x: Entrada, h: number): Promise<void> => {
      const r = await ponerEnLaBarra(x.nombre(), filaDeBarra, h, x.id);
      aviso.textContent = r.texto; aviso.dataset.ok = String(r.ok);
      if (detalle === x.id) aviso.scrollIntoView({ block: "nearest" });
    };
    const cantidad = () => esMovil() ? 5 : 10;
    function huecos(x: Entrada): void {
      const filas = pestanas({ rotulo: tx("Bar row", "Fila de la barra"), elegida: String(filaDeBarra),
        opciones: [0, 1].map(n => ({ id: String(n), texto: tx(`Row ${n + 1}`, `Fila ${n + 1}`) })),
        alElegir: id => { filaDeBarra = Number(id); aviso.textContent = ""; } });
      const botones = botonera(); botones.classList.add("lb-acc-huecos");
      for (let h = 0; h < cantidad(); h++) {
        const n = numeroDeHueco(h), b = boton(n, { alPulsar: () => void poner(x, h) });
        b.classList.add("lb-acc-hueco");
        b.setAttribute("aria-label", tx(`Put ${x.nombre()} on slot ${n}`, `Poner ${x.nombre()} en el hueco ${n}`));
        botones.append(b);
      }
      pag.append(grupo(tx("Action bar", "Barra de acciones")), nota(tx("Choose a slot to replace.", "Elige el hueco que quieres sustituir.")), filas.el, botones, aviso);
    }
    function ir(x: Entrada): void { if (!abrirEntrada(x)) listar(); }
    function puerta(x: Entrada): HTMLButtonElement {
      const t = teclaDe(x);
      const f = fila({ icono: x.icono, nombre: x.nombre(), marca: t || undefined, va: !t, datos: { sel: x.id }, alPulsar: () => {
        if (x.destino.tipo === "salir" || x.destino.tipo === "aparato") abrirDetalle(x, f);
        else ir(x);
      } });
      if (t === "Tab") f.title = tx("Tab in the world. Here Tab moves the focus.", "Tab en el mundo. Aquí Tab mueve el foco.");
      return f;
    }
    function acceso(x: Entrada): HTMLElement {
      const f = puerta(x);
      if (!vaEnLaBarra(x.id)) return f;
      f.draggable = true;
      const nombre = tx(`Put on the bar: ${x.nombre()}`, `Poner en la barra: ${x.nombre()}`);
      const mas = boton("", { icono: "push-pin", titulo: nombre, alPulsar: () => abrirDetalle(x, mas) });
      mas.classList.add("lb-index-more"); mas.dataset.detail = x.id; mas.setAttribute("aria-label", nombre);
      return el("div", { className: "lb-index-row" }, f, mas);
    }
    // A single Tab stop per group. Up/down choose a row; left/right reach its pin and back.
    function accesos(nombre: string, entradas: Entrada[]): HTMLElement | DocumentFragment {
      if (!entradas.length) return document.createDocumentFragment();
      const bloque = el("div", {}, ...entradas.map(acceso));
      bloque.setAttribute("role", "toolbar"); bloque.setAttribute("aria-label", nombre);
      bloque.setAttribute("aria-orientation", "vertical");
      bloque.setAttribute("aria-description", tx("Tab changes groups. Up and down change rows. Right goes to the pin, left goes back.", "Tab cambia de grupo. Arriba y abajo cambian de fila. Derecha va a la chincheta e izquierda vuelve."));
      const filas = Array.from(bloque.querySelectorAll<HTMLButtonElement>("[data-sel]"));
      const botones = bloque.querySelectorAll("button");
      const marcar = (activo: EventTarget | null) => { for (const b of botones) b.tabIndex = b === activo ? 0 : -1; };
      marcar(filas[0]);
      bloque.addEventListener("focusin", e => marcar(e.target));
      bloque.addEventListener("keydown", e => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof HTMLButtonElement)) return;
        const b = e.target, fila = b.dataset.detail ? b.previousElementSibling as HTMLButtonElement : b;
        const i = filas.indexOf(fila);
        let destino: Element | null;
        switch (e.key) {
          case "ArrowUp": destino = filas.at(i - 1)!; break;
          case "ArrowDown": destino = filas[(i + 1) % filas.length]; break;
          case "Home": destino = filas[0]; break;
          case "End": destino = filas[filas.length - 1]; break;
          case "ArrowRight": destino = fila.nextElementSibling; break;
          case "ArrowLeft": destino = fila; break;
          default: return;
        }
        e.preventDefault(); e.stopPropagation();
        if (destino instanceof HTMLButtonElement) destino.focus();
      });
      return bloque;
    }
    function aparato(x: Entrada): void {
      const puertas = ENTRADAS.filter(y => (y.id === "ir-ajustes" || y.id === "ir-teclas") && disponible(y)).map(puerta);
      aparte.replaceChildren(...cabeza("", x.nombre()));
      const version = document.getElementById("version-motor")?.textContent?.replace(/^v/, "");
      const medidas = datos([...(version ? [[tx("Engine", "Motor"), version] as const] : []), [tx("Window width", "Ancho de la ventana"), `${innerWidth} px`]]);
      pag.append(...cabeza("", esMovil() ? tx("Phone view", "Vista de móvil") : tx("Computer view", "Vista de PC")), medidas);
      if (puertas.some(b => b.dataset.sel === "ir-ajustes")) {
        const ayuda = parrafo(tx("Adjust graphics, headset, gamepad and sound in Settings.", "En Ajustes puedes cambiar la calidad de imagen, el visor, el mando y el sonido."));
        ayuda.classList.add("mj-aviso"); pag.append(ayuda);
      }
      (pc ? aparte : pag).append(...puertas);
    }
    function pagina(): void {
      const x = lista.find(y => y.id === detalle);
      const especial = x?.destino.tipo === "salir" || x?.destino.tipo === "aparato";
      if (especial && !aparte.parentElement) izq.replaceWith(aparte);
      if (!especial && aparte.parentElement) aparte.replaceWith(izq);
      if (!x) { detalle = ""; raiz.classList.remove("lb-leyendo"); }
      rotular(); pag.replaceChildren(); pag.scrollTop = 0; aviso.textContent = "";
      if (!x) {
        if (pc) {
          const viaje = tx("Travel", "Viaje");
          pag.append(...cabeza(tx("Sections", "Secciones"), viaje), accesos(viaje, lista.filter(deViaje)));
        }
        pag.append(aviso); return;
      }
      if (x.destino.tipo === "salir") {
        paginasDeSalida(aparte, pag, { idPregunta: "lb-index-salir", juego: cerrarLibro, seguir: alIndice, salir: () => ir(x) });
        return;
      }
      if (!pc) { const atras = volverALista(raiz, titulo()); atras.addEventListener("click", alIndice); pag.append(atras); }
      if (x.destino.tipo === "aparato") { aparato(x); return; }
      if (pc) pag.append(boton(tx("Back to Travel", "Volver a Viaje"), { icono: "arrow-u-up-left", tipo: "silencioso", alPulsar: alIndice }));
      pag.append(...cabeza(GRUPOS.find(g => g.id === x.grupo)!.nombre(), x.nombre()), parrafo(x.que()),
        boton(x.nombre(), { tipo: "primario", icono: x.icono, alPulsar: () => ir(x) }));
      huecos(x);
    }
    function listar(): void {
      const label = tx("Search the index", "Buscar en el índice");
      search.placeholder = label; search.setAttribute("aria-label", label);
      // M and the minimap now open Travel's Map. Keep the old action id for saved slots, not a second index entry.
      const matches = consultarLista(ENTRADAS.filter(x => x.id !== "ir-mapa-grande" && x.id !== "ir-indice" && disponible(x)), {
        texto: x => `${x.nombre()} ${x.que()} ${GRUPOS.find(g => g.id === x.grupo)?.nombre() ?? ""}`,
        ordenes: [{ nombre: "Index", comparar: () => 0 }],
      }, query, idiomaActivo());
      lista = matches.visibles;
      const ahora = JSON.stringify([pc, idiomaActivo(), ...lista.map(x => [x.id, x.nombre(), teclaDe(x), vaEnLaBarra(x.id)])]);
      if (firma === ahora) { rotular(); return; }
      firma = ahora; count.textContent = matches.texto;
      const foco = (document.activeElement as HTMLElement | null)?.dataset;
      raiz.classList.toggle("lb-index-pc", pc); rotulo.hidden = !pc;
      rotulo.replaceChildren(...(pc ? cabeza(tx("Traveller's book", "Libro del viajero"), titulo()) : []));
      results.replaceChildren();
      if (pc) results.append(accesos(titulo(), ACCESOS.flatMap(id => lista.filter(x => x.id === id))));
      for (const g of GRUPOS) {
        const filas = lista.filter(x => x.grupo === g.id && !(pc && (ACCESOS.includes(x.id) || deViaje(x))));
        if (filas.length) results.append(grupo(g.nombre()), accesos(g.nombre(), filas));
      }
      if (!lista.length) results.append(vacio("magnifying-glass", tx("No matches", "Sin resultados"), tx("Try another word.", "Prueba con otra palabra."),
        boton(tx("Clear search", "Borrar búsqueda"), { alPulsar: () => { query.buscar = search.value = ""; listar(); search.focus(); } })));
      pagina();
      if (foco?.sel || foco?.detail) (raiz.querySelector<HTMLElement>(foco.sel ? `[data-sel="${foco.sel}"]` : `[data-detail="${foco.detail}"]`) ?? search).focus();
    }
    const deLaFila = (ev: Event): Entrada | undefined => {
      const id = (ev.target as HTMLElement).closest<HTMLElement>("[data-sel]")?.dataset.sel;
      return lista.find(x => x.id === id);
    };
    raiz.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") { ev.stopPropagation(); return; }
      const h = huecoDeTecla(ev.key), x = deLaFila(ev);
      if (!x || h < 0 || !vaEnLaBarra(x.id) || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
      ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat && h < cantidad()) void poner(x, h);
    });
    raiz.addEventListener("dragstart", ev => {
      const x = deLaFila(ev); if (!x || !vaEnLaBarra(x.id) || !ev.dataTransfer) return;
      ev.dataTransfer.setData(MIME_ACCION, textoDeCarga(cargaDeAccion(x.id)));
      ev.dataTransfer.setData("text/plain", x.nombre()); ev.dataTransfer.effectAllowed = "copy";
    });
    // A detail is one step back, including on a phone. A closed book keeps its section mounted.
    const paso = capa({ id: "indice:detalle", rango: RANGO.panel + 1, abierta: () => !!detalle && raiz.isConnected && !libro?.hidden,
      cerrar: alIndice, el: () => pag });
    // Capture only keys printed on this spread. In a window Tab navigates; it opens People from the world.
    const soltar = teclado.escuchar({ id: "indice:puertas", captura: true, capa: RANGO.panel, pulsar: e => {
      if (libro?.hidden || e.isComposing || e.defaultPrevented || e.key === "Tab") return;
      const top = arriba()?.id;
      if (top !== "ventana:libro" && top !== paso.id) return;
      // The key map matches Ctrl/Command bindings too. Preserve native button activation.
      if (e.shiftKey || e.altKey || esMovil() || e.key === "Enter" || e.key === " ") return;
      const x = ENTRADAS.find(y => y.tecla && teclas.es(e, y.tecla) && raiz.querySelector(`[data-sel="${y.id}"]`));
      if (!x) return;
      e.preventDefault(); if (!e.repeat) ir(x); return true;
    } });
    const volver = (e: Event) => {
      if (!detalle || !(e.target as Element).closest(".mc-volver, .mc-esc")) return;
      e.stopPropagation(); alIndice();
    };
    libro?.addEventListener("click", volver, true);
    const adaptar = () => {
      if (pc !== esPc()) { pc = esPc(); query.buscar = search.value = ""; listar(); }
      else if (detalle === "ir-aparato") {
        const ancho = pag.querySelector(".lb-datos > :last-child dd");
        if (ancho) ancho.textContent = `${innerWidth} px`;
      }
    };
    window.addEventListener("resize", adaptar);
    const baja = alCambiarIdioma(listar), soltarTeclas = teclas.alCambiar(listar);
    return { refrescar: listar, reabrir: () => { if (detalle) alIndice(); listar(); }, desmontar: () => {
      baja(); soltar(); soltarTeclas(); libro?.removeEventListener("click", volver, true); window.removeEventListener("resize", adaptar);
    } };
  },
};
