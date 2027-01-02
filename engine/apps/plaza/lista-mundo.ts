import { el } from "./dom.ts";
import { alCambiarIdioma, idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { huecoCompleto } from "./ventanas-hueco.ts";
import { franjaDeLaBarra, hacerArrastrable, PREFIJO_CLAVE } from "./arrastrar.ts";
import { icono } from "./iconos.ts";
import { anunciar, escribiendo, flotante } from "./paneles.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { consultarLista, inicioLista, opciones, type Criterios, type VistaLista } from "./lista-mundo-estado.ts";
import { vozLista } from "./lista-mundo-voz.ts";
import { botonIcono, rotulo } from "./lista-mundo-boton.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { RANGO } from "./capas.ts";
import { teclado } from "./teclado.ts";
import "./lista-mundo.css";

export type { Criterios, Grupo, Orden, VistaLista } from "./lista-mundo-estado.ts";
export type Coleccion<T> = Criterios<T> & {
  id: string; titulo(): string; vistaInicial: VistaLista;
  elementos(): readonly T[]; clave(t: T): string;
  tarjeta(t: T, vista: VistaLista): HTMLElement; elegir(t: T): void;
  /** Return to the caller on explicit dismissal only, never on a programmatic close or selection. */
  volver?(): void;
  columnas?: readonly number[];
  sesion?(): boolean;
  crear?: { nombre(): string; permitido(): boolean; ejecutar(): void };
  suscribir?(repintar: () => void): () => void;
};

// Only static icons from iconos.ts go through innerHTML. Collection text uses textContent.
// (`className: ""` is on purpose: the window's elements carry a `class` attribute even when it is empty.)
function boton(nombre: string, accion: () => void, dibujo = "") {
  const b = el("button", { className: "" }); b.type = "button"; b.onclick = accion;
  if (dibujo) b.innerHTML = icono(dibujo);
  b.append(el("span", { className: "", textContent: nombre }));
  rotulo(b, nombre); return b;
}
function pulsado(b: HTMLButtonElement, si: boolean) { b.setAttribute("aria-pressed", String(si)); }
const hoja = () => !flotante() || innerWidth < 680;

/** Mount once per collection. A trigger belongs to its caller, not to the window. */
export function crearListaMundo<T>(c: Coleccion<T>) {
  const id = `lista-${c.id}`;
  const ventana = el("dialog", { className: "lista-mundo" }); ventana.id = id;
  const cabeza = el("header", { className: "" }), titulo = el("h2", { className: "" }); titulo.id = `${id}-titulo`;
  titulo.tabIndex = -1; // Announce the sheet without opening the keyboard or the close tooltip.
  ventana.setAttribute("aria-labelledby", titulo.id);
  const asa = el("span", { className: "lm-asa" }); asa.setAttribute("aria-hidden", "true");
  let completa = false;
  const ampliar = botonIcono("", "corners-out", () => maximizar(!completa));
  const fijar = botonIcono("", "push-pin", () => {
    if (completa) maximizar(false);
    const r = ventana.getBoundingClientRect();
    if (ventana.dataset.lado) delete ventana.dataset.lado;
    else ventana.dataset.lado = r.left < innerWidth - r.right ? "izq" : "der";
    colocar();
  });
  const salir = botonIcono("", "x", () => { cerrar(); c.volver?.(); });
  cabeza.append(asa, titulo, fijar, ampliar, salir);
  const barra = el("div", { className: "lm-barra" }), grupo = el("div", { className: "lm-buscar" }), caja = el("input", { className: "" });
  caja.type = "search"; caja.autocomplete = "off"; caja.setAttribute("aria-keyshortcuts", "/");
  const herramientas = el("div", { className: "lm-acciones" }), cuenta = el("div", { className: "lm-cuenta" }), menu = el("div", { className: "lm-menu" });
  const cuerpo = el("div", { className: "lm-cuerpo" }), columnas = el("div", { className: "lm-columnas" }), filas = el("div", { className: "lm-filas" });
  cuerpo.append(columnas, filas); barra.append(grupo, herramientas); ventana.append(cabeza, barra, cuenta, menu, cuerpo);
  document.body.append(ventana);
  const mover = hacerArrastrable(ventana, cabeza, PREFIJO_CLAVE + id, () => !completa && !hoja() && !ventana.dataset.lado);
  const abierta = () => ventana.open;
  const cancelar = () => ventana.querySelector<HTMLButtonElement>("button[data-esc-propio]:enabled") ?? (c.volver ? salir : null);
  registrarEnPagina({ id, el: ventana, titulo: c.titulo, abierta, cerrar, retiene: () => !!cancelar() });
  for (const evento of ["pointerdown", "wheel"]) ventana.addEventListener(evento, e => e.stopPropagation());
  ventana.addEventListener("keydown", e => { if (teclaDeBoton(e)) e.stopPropagation(); });
  ventana.oncancel = e => { e.preventDefault(); const b = cancelar(); if (b) b.click(); else cerrar(); };

  let estado = inicioLista(c.vistaInicial), datos: readonly T[] = [];
  let desplegado: "filtro" | "orden" | null = null, borrador = new Map<number, string>();
  let baja: (() => void) | undefined, idioma: (() => void) | undefined, voz: (() => void) | undefined;
  let volver: Element | null, aviso = 0, recuento = "";
  const filtro = boton("", () => desplegar("filtro")); filtro.className = "lm-filtro";
  const orden = boton("", () => desplegar("orden")); orden.className = "lm-orden";
  const propias = el("div", { className: "lm-par" }), vistas = el("div", { className: "lm-par lm-vistas" });
  const mas = botonIcono("", "plus", crear);
  const permitir = () => !!c.crear?.permitido();
  function crear() { if (permitir()) c.crear?.ejecutar(); }
  // Leave the drag manager's saved spot and the pin alone while expanded.
  const barras = new ResizeObserver(llenarHueco);
  function llenarHueco() {
    if (!completa || !abierta()) return;
    const arriba = document.getElementById("barra-arriba")?.getBoundingClientRect().bottom ?? 0;
    const r = huecoCompleto({ w: innerWidth, h: innerHeight }, arriba, franjaDeLaBarra(), hoja());
    ventana.style.setProperty("--lm-inicio", `${r.y}px auto auto ${r.x}px`);
    ventana.style.setProperty("--lm-ancho", `${r.w}px`);
    ventana.style.setProperty("--lm-altura", `${r.h}px`);
  }
  function maximizar(si: boolean) {
    completa = si; ventana.classList.toggle("lm-completa", si);
    ampliar.innerHTML = icono(si ? "corners-in" : "corners-out");
    barras.disconnect();
    if (si) document.querySelectorAll("#barra-arriba, #acciones").forEach(el => barras.observe(el));
    if (abierta()) colocar(false);
  }
  function colocar(alAbrir = true) {
    const lado = ventana.dataset.lado;
    ventana.classList.toggle("lm-hoja", hoja());
    fijar.hidden = hoja(); pulsado(fijar, !!lado);
    rotulo(fijar, lado ? tx("Unpin window", "Soltar ventana") : tx("Pin to one side", "Fijar a un lado"));
    rotulo(ampliar, completa ? tx("Exit full screen", "Salir de pantalla completa") : tx("Full screen", "Pantalla completa"));
    if (completa || hoja() || lado) mover.centrar(); else mover.recolocar(alAbrir);
    llenarHueco();
  }
  const ajustar = () => colocar();
  let dejarTeclas: (() => void) | undefined;
  function abrir() {
    if (abierta()) { ventanas.alFrente(id); return; }
    if (idioma) finalizar(); // an external close in this same turn
    volver = document.activeElement;
    estado = inicioLista(c.vistaInicial); caja.value = ""; titulo.textContent = c.titulo();
    cuerpo.scrollTop = ventana.scrollTop = 0;
    if (hoja()) { ventanas.abrio(id, true); ventana.showModal(); }
    else { ventana.show(); ventanas.abrio(id); }
    idioma = alCambiarIdioma(rotular); // runs now, too
    baja = c.suscribir?.(repintar);
    window.addEventListener("resize", ajustar);
    dejarTeclas = teclado.escuchar({ id: `lista:${id}`, capa: RANGO.panel, captura: true, propio: true, enCampo: true, pulsar: teclas });
    document.addEventListener("pointerdown", fuera, true);
    if (!hoja()) caja.focus(); else titulo.focus({ preventScroll: true });
  }
  // Hiding the entire HUD closes native dialogs directly. Ignore a late close after a quick reopen.
  ventana.onclose = () => { if (!abierta() && idioma) finalizar(); };
  function cerrar() {
    if (!abierta()) return;
    ventana.close(); finalizar();
  }
  function finalizar() {
    ventanas.cerro(id);
    if (completa) maximizar(false);
    window.removeEventListener("resize", ajustar);
    dejarTeclas?.();
    document.removeEventListener("pointerdown", fuera, true);
    clearTimeout(aviso); baja?.(); idioma?.(); voz?.(); baja = idioma = voz = undefined;
    datos = []; filas.replaceChildren(); cerrarMenu();
    if (volver instanceof HTMLElement && volver.isConnected && !volver.closest("[hidden]")) volver.focus({ preventScroll: true });
    volver = null;
  }
  function rotular() {
    asa.dataset.tip = tx("Drag to move", "Arrastra para mover");
    titulo.textContent = c.titulo(); rotulo(salir, tx("Close window", "Cerrar ventana"));
    caja.setAttribute("aria-label", tx("Search", "Buscar"));
    voz?.(); grupo.innerHTML = icono("magnifying-glass"); grupo.append(caja); voz = vozLista(caja, grupo);
    propias.replaceChildren(...[tx("All", "Todas"), tx("Yours", "Tuyas")].map((n, i) => boton(n, () => { estado.tuyas = !!i; cambiar(); })));
    const cuadricula = boton(tx("Grid", "Cuadrícula"), () => { estado.vista = "cuadricula"; cambiar(); });
    cuadricula.className = "lm-cuadricula";
    vistas.replaceChildren(cuadricula, boton(tx("List", "Lista"), () => { estado.vista = "lista"; cambiar(); }, "list"));
    herramientas.replaceChildren(propias, filtro, orden, vistas, mas);
    estado.filtros.clear(); cerrarMenu(); repintar(); colocar();
  }
  function teclas(e: KeyboardEvent) {
    if (ventanas.frente() !== id || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      const b = cancelar();
      if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); }
      return;
    }
    if (e.key === "/" && !escribiendo(e)) { e.preventDefault(); e.stopImmediatePropagation(); caja.focus(); return; }
    if (e.target !== caja && !(e.target instanceof Element && filas.contains(e.target) && !escribiendo(e))) return;
    const items = [...filas.querySelectorAll<HTMLButtonElement>("[data-elegir]")];
    if (e.key === "Enter" && e.target === caja) { e.preventDefault(); e.stopImmediatePropagation(); items[0]?.click(); return; }
    if (!items.length || !e.key.startsWith("Arrow") || (e.target === caja && /Left|Right/.test(e.key))) return;
    const i = items.indexOf(e.target as HTMLButtonElement);
    const salto = estado.vista === "cuadricula" && /Up|Down/.test(e.key) ? getComputedStyle(filas).gridTemplateColumns.split(" ").length : 1;
    const j = i < 0 ? 0 : i + (/Left|Up/.test(e.key) ? -salto : salto);
    e.preventDefault(); e.stopImmediatePropagation(); (j < 0 ? caja : items[Math.min(items.length - 1, j)])?.focus();
  }
  function fuera(e: Event) {
    if (desplegado && e.target instanceof Node && ![menu, filtro, orden].some(n => n.contains(e.target as Node))) cerrarMenu();
  }
  function cerrarMenu() {
    desplegado = null; menu.hidden = true; menu.replaceChildren();
    for (const b of [filtro, orden]) b.setAttribute("aria-expanded", "false");
  }
  function desplegar(tipo: typeof desplegado) {
    const antes = desplegado; cerrarMenu(); if (!tipo || tipo === antes) return;
    desplegado = tipo; borrador = new Map(estado.filtros);
    (tipo === "filtro" ? filtro : orden).setAttribute("aria-expanded", "true");
    pintarMenu(); menu.querySelector("button")?.focus();
  }
  function ordenar(i: number) {
    estado.inverso = estado.orden === i && !estado.inverso; estado.orden = i;
    cambiar(); orden.focus();
  }
  function pintarMenu() {
    if (!desplegado) return;
    const foco = [...menu.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
    menu.hidden = false; menu.replaceChildren();
    const pie = el("div", { className: "lm-opciones" });
    if (desplegado === "orden") {
      c.ordenes.forEach((o, i) => {
        const b = boton(o.nombre + flecha(i), () => ordenar(i)); pulsado(b, estado.orden === i); pie.append(b);
      });
    } else {
      c.grupos?.forEach((g, i) => {
        const valores = new Set(datos.flatMap(t => opciones(g, t)));
        const elegido = borrador.get(i); if (elegido) valores.add(elegido);
        if (valores.size < 2 && !elegido) return;
        const fila = el("div", { className: "lm-opciones" }); fila.append(el("strong", { className: "", textContent: g.nombre }));
        for (const v of valores) {
          const b = boton(v, () => {
            if (v === elegido) borrador.delete(i); else borrador.set(i, v);
            if (hoja()) pintarMenu(); else aplicar();
          });
          pulsado(b, elegido === v); fila.append(b);
        }
        menu.append(fila);
      });
      if (!menu.childElementCount) menu.append(tx("No filter options yet.", "Aún no hay opciones para filtrar."));
      if (hoja()) {
        const n = consultarLista(datos, c, { ...estado, filtros: borrador }).visibles.length;
        pie.append(boton(tx(`Show results (${n})`, `Ver resultados (${n})`), aplicar));
      }
      pie.append(boton(tx("Clear all", "Borrar todo"), () => { borrador.clear(); if (hoja()) pintarMenu(); else aplicar(); }));
    }
    const desde = desplegado === "orden" ? orden : filtro;
    const cerrarOpciones = boton(tx("Close", "Cerrar"), () => { cerrarMenu(); desde.focus(); });
    cerrarOpciones.dataset.escPropio = "";
    pie.append(cerrarOpciones); menu.append(pie);
    menu.querySelectorAll("button")[foco]?.focus({ preventScroll: true });
  }
  function aplicar() { estado.filtros = borrador; cambiar(); filtro.focus(); }
  function limpiar() {
    estado.filtros.clear(); estado.tuyas = false; caja.value = estado.buscar = ""; cambiar(); caja.focus();
  }
  function cambiar() {
    cerrarMenu(); cuerpo.scrollTop = 0; pintar(); clearTimeout(aviso);
    aviso = window.setTimeout(() => anunciar(recuento), 400);
  }
  caja.oninput = () => { estado.buscar = caja.value; cambiar(); };
  const flecha = (i: number) => i !== estado.orden ? "" : estado.inverso ? " ↓" : " ↑";
  function repintar() {
    if (!abierta()) return;
    datos = c.elementos(); pintar(); pintarMenu();
  }
  function pintar() {
    const foco = document.activeElement;
    const clave = foco?.closest<HTMLElement>("[data-clave]")?.dataset.clave;
    const antes = filas.contains(foco);
    propias.hidden = !c.tuyas || !c.sesion?.(); if (propias.hidden) estado.tuyas = false;
    mas.hidden = !permitir(); if (c.crear) rotulo(mas, c.crear.nombre());
    const lista = estado.vista === "lista";
    for (const [par, segundo] of [[propias, estado.tuyas], [vistas, lista]] as const) {
      par.querySelectorAll("button").forEach((b, i) => pulsado(b, !!i === segundo));
    }
    const n = estado.filtros.size;
    filtro.hidden = !c.grupos?.length;
    filtro.textContent = tx("Filter", "Filtro") + (n ? ` · ${n}` : ""); rotulo(filtro, filtro.textContent);
    const o = c.ordenes[estado.orden] ?? c.ordenes[0];
    orden.textContent = estado.inverso ? o.inverso ?? o.nombre + " ↓" : o.nombre;
    rotulo(orden, tx("Order: ", "Orden: ") + orden.textContent);
    const r = consultarLista(datos, c, estado, idiomaActivo()); recuento = r.texto;
    cuenta.replaceChildren(el("span", { className: "", textContent: recuento }));
    for (const [i, valor] of estado.filtros) {
      const b = boton(valor + " ×", () => { estado.filtros.delete(i); cambiar(); filtro.focus(); });
      rotulo(b, tx(`Remove ${valor}`, `Quitar ${valor}`)); cuenta.append(b);
    }
    if (n || estado.buscar || estado.tuyas) cuenta.append(boton(tx("Clear all", "Borrar todo"), limpiar));
    columnas.hidden = !lista || !c.columnas?.length || !r.visibles.length;
    columnas.replaceChildren();
    if (!columnas.hidden) for (const i of c.columnas ?? []) {
      const col = c.ordenes[i]; if (!col) continue;
      const nombre = col.columna ?? col.nombre;
      const b = boton(nombre + flecha(i), () => ordenar(i)); rotulo(b, tx("Sort by ", "Ordenar por ") + nombre + flecha(i)); columnas.append(b);
    }
    filas.classList.toggle("lm-grid", !lista && !!r.visibles.length);
    filas.replaceChildren();
    if (!r.visibles.length) {
      const vacio = el("div", { className: "lm-vacio" });
      vacio.append(el("h3", { className: "", textContent: r.total ? tx("No matches", "Sin resultados") : tx("Empty collection", "Colección vacía") }));
      if (r.total) vacio.append(boton(tx("Remove filters", "Quitar filtros"), limpiar));
      else if (c.crear && permitir()) vacio.append(boton(c.crear.nombre(), crear, "plus"));
      filas.append(vacio);
    }
    let recuperar: HTMLElement | undefined;
    for (const t of r.visibles) {
      const fila = c.tarjeta(t, estado.vista); fila.dataset.clave = c.clave(t);
      const b = fila instanceof HTMLButtonElement ? fila : fila.querySelector<HTMLButtonElement>("button[data-elegir]");
      if (b) { b.type = "button"; b.dataset.elegir = ""; b.addEventListener("click", () => c.elegir(t)); }
      if (fila.dataset.clave === clave) recuperar = b ?? undefined;
      filas.append(fila);
    }
    if (antes) (recuperar ?? caja).focus({ preventScroll: true });
  }
  return { abrir, cerrar, abierta, repintar, ventana };
}
