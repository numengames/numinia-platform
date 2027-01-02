// lectura (v1) — the reader: a window of its own (frame `suelta`, marco-casa.ts) with the two pages of the house: on the left what you can do
// with it (the text, listen), on the right the page itself, real text in the DOM (an <article> with the focus on it), «Page 2 of 4», listen / stop
// and previous / next.
// Keys: ← / → turn the page, Esc closes. On a phone only the right page shows, full width. Nothing is drawn (not even created) until a
// reading is opened, and when closed it costs nothing (principle 2). It only asks: the server says which page may come next.
import { RANGO } from "./capas.ts";
import { crearVentana, type Ventana } from "./ventana-base.ts";
import { retenerTab } from "./ajustes-foco.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { botonCerrar } from "./cerrar.ts";
import { el } from "./dom.ts";
import { marcoDeId, vestirMarco } from "./marco-casa.ts";
import { boton, botonera, dosPaginas, etiqueta, fila, ic, leer, titulo } from "./piezas.ts";
import { cargarLector } from "./lector-puerta.ts";
import type { EstadoLector, Lector } from "./lector.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Abierta = { id: string; n: number; de: number; maxima: number; leida: boolean; titulo: string; subtitulo: string; texto: string };
export type OpcionesLectura = {
  lectura: {
    abierta(): Abierta | null;
    anterior(): Res; siguiente(): Res; cerrar(): Res;
    estado: { ultimoRechazo: string };
    alCambiar: (f: (q: string, id: string) => void) => () => void;
  };
};

const hayVoz = (): boolean => typeof globalThis.speechSynthesis !== "undefined" && typeof globalThis.SpeechSynthesisUtterance !== "undefined";

/** The window and the parts that change with the page. */
function construir(ventana: Ventana, o: { cerrar(): void; anterior(): void; siguiente(): void; escuchar(): void; parar(): void }) {
  const c = ventana.el;
  c.className = "ventana-lectura panel-j5";
  c.addEventListener("keydown", (e) => {
    if (e.key === "Tab") retenerTab(c, e);
    if (/^(Tab|Enter|NumpadEnter|Space)$/.test(e.code)) e.stopPropagation();
  });
  const atrasMundo = el("button", { type: "button", className: "mc-boton" }, ic("arrow-u-up-left", 20)), nombre = el("h2"), x = botonCerrar();
  const pieNota = el("span"), esc = el("button", { type: "button", className: "mc-esc" });
  for (const b of [atrasMundo, x, esc]) b.addEventListener("click", o.cerrar);
  const hueco = el("div"), { raiz, izq, pag } = dosPaginas(hueco);
  // left: what you can do with it
  const rotulo = etiqueta(""), seccion = titulo("");
  const verTexto = fila({ nombre: "", va: true, actual: true, alPulsar: () => { o.parar(); pag.scrollTop = 0; cuerpo.focus({ preventScroll: true }); } });
  const verEscuchar = fila({ nombre: "", va: true, actual: false, alPulsar: o.escuchar });
  izq.append(rotulo, seccion, verTexto, verEscuchar);
  // right: the page
  const cuenta = etiqueta(""), obra = titulo(""), sub = el("h3", { className: "lectura-sub" }), cuerpo = el("article", { className: "lb-p lectura-texto", tabIndex: -1 });
  cuenta.setAttribute("aria-live", "polite");
  const oir = boton("", { alPulsar: o.escuchar }), detener = boton("", { alPulsar: () => { o.parar(); oir.focus(); } }), voz = botonera(oir, detener);
  const barra = el("div", { hidden: true }), fin = el("p", { className: "lectura-fin" }), aviso = el("p", { className: "ventana-aviso" });
  for (const e of [fin, aviso]) e.setAttribute("role", "status");
  const atras = boton("", { alPulsar: o.anterior }), alante = boton("", { alPulsar: o.siguiente }), paginas = botonera(atras, alante);
  pag.append(cuenta, obra, sub, cuerpo, voz, barra, fin, aviso, paginas);
  leer(raiz); // a narrow screen shows the page, not the list
  c.append(el("header", {}, atrasMundo, nombre, x), raiz, el("footer", { className: "mc-pie" }, pieNota, esc));
  vestirMarco(c, marcoDeId(c.id));
  return { c, pag, atrasMundo, nombre, pieNota, esc, rotulo, seccion, verTexto, verEscuchar, cuenta, obra, sub, cuerpo, oir, detener, voz, barra, fin, aviso, atras, alante, paginas };
}

export function montarLectura(o: OpcionesLectura) {
  const L = o.lectura;
  import("./lectura.css").catch(() => {}); // the look; a plain test runner has no stylesheet loader
  let ventana: Ventana | null = null, p: ReturnType<typeof construir> | null = null;
  let lector: Lector | null = null, cargando = false, pagina = "";
  const visible = (): boolean => !!p && !p.c.hidden && !!L.abierta();
  const callar = (): void => { cargando = false; lector?.parar(); };
  const cerrar = (): void => { L.cerrar(); pintar(); };
  const pasar = (f: () => Res) => (): void => { if (!p) return; p.aviso.textContent = ""; const r = f(); if (!r.ok) p.aviso.textContent = r.why; };
  const anterior = pasar(() => L.anterior()), siguiente = pasar(() => L.siguiente());

  const pintarVoz = (e: EstadoLector = "parado"): void => {
    if (!p) return;
    const parado = e === "parado";
    p.verTexto.setAttribute("aria-current", String(parado)); p.verEscuchar.setAttribute("aria-current", String(!parado));
    p.verEscuchar.hidden = p.voz.hidden = !hayVoz() || !L.abierta()?.texto.trim();
    p.oir.textContent = parado ? tx("Listen", "Escuchar") : e === "pausa" ? tx("Resume", "Seguir") : tx("Pause", "Pausa");
    p.verEscuchar.querySelector(".lb-fila-n")!.textContent = p.oir.textContent;
    p.detener.textContent = tx("Stop", "Detener"); p.detener.disabled = parado;
    if (parado && p.barra.contains(document.activeElement)) p.oir.focus();
  };
  const escuchar = (): void => {
    if (cargando || !p) return;
    const { cuerpo, barra, aviso } = p;
    aviso.textContent = "";
    if (lector) { lector.alternar(); return; }
    const alFallar = () => { aviso.textContent = tx("Cannot play the voice. Try again.", "No se oye la voz. Prueba otra vez."); };
    cargando = true;
    cargarLector().then((m) => {
      if (!cargando) return;
      cargando = false;
      lector = m.crearLector({ zona: cuerpo, barra, titulo: () => L.abierta()?.titulo ?? "", alCambiar: pintarVoz, alFallar });
      if (lector) lector.alternar(); else alFallar();
    }).catch(() => { if (cargando) alFallar(); cargando = false; });
  };

  function pintar(): void {
    const a = L.abierta();
    if (!a) { callar(); pagina = ""; ventana?.ocultar(); return; }
    if (!ventana) ventana = crearVentana({ etiqueta: "section", id: "lectura", modal: false, capa: { id: "lectura", rango: RANGO.panel, abierta: visible }, cerrar });
    p ??= construir(ventana, { cerrar, anterior, siguiente, escuchar, parar: callar });
    const nuevo = ventana.mostrar(), firma = JSON.stringify([a.id, a.n, a.texto]);
    p.c.style.display = "flex"; // head, pages and foot; the shell shows a plain block
    p.c.setAttribute("aria-label", a.titulo);
    p.nombre.textContent = p.seccion.textContent = tx("Reading", "Lectura");
    p.rotulo.textContent = tx("Interaction", "Interacción");
    p.verTexto.querySelector(".lb-fila-n")!.textContent = tx("Text", "Texto");

    p.atrasMundo.setAttribute("aria-label", tx("Back to the world", "Volver al mundo"));
    p.pieNota.textContent = tx("Separate window", "Vista independiente"); p.esc.textContent = tx("Esc · Back", "Esc · Volver");
    p.cuenta.textContent = tx(`Page ${a.n} of ${a.de}`, `Página ${a.n} de ${a.de}`);
    p.obra.textContent = a.titulo;
    p.sub.textContent = a.subtitulo; p.sub.hidden = !a.subtitulo || a.subtitulo.trim() === a.titulo.trim();
    p.atras.textContent = tx("Previous", "Anterior"); p.alante.textContent = tx("Next", "Siguiente");
    p.atras.disabled = a.n <= 1; p.alante.disabled = a.n >= a.de; p.paginas.hidden = a.de <= 1;
    p.fin.textContent = a.leida && a.n === a.de ? tx("Reading complete", "Lectura terminada") : ""; p.fin.hidden = !p.fin.textContent;
    const cambio = firma !== pagina;
    if (cambio) {
      callar(); pagina = firma; p.aviso.textContent = "";
      p.cuerpo.textContent = a.texto.trim() ? a.texto : tx("This page is blank.", "Esta página está en blanco.");
      p.pag.scrollTop = 0;
    }
    pintarVoz(lector?.estado());
    if (nuevo || document.activeElement === document.body || (cambio && p.c.contains(document.activeElement))) p.cuerpo.focus({ preventScroll: true });
  }
  L.alCambiar((q) => {
    if (q === "rechazado") { if (visible()) p!.aviso.textContent = L.estado.ultimoRechazo; return; }
    if (q === "pagina" || q === "cerrado" || q === "fin" || q === "lecturas") { if (q === "pagina" && p) p.aviso.textContent = ""; pintar(); }
  });
  alCambiarIdioma(() => { lector?.refrescar(); pintar(); });
  addEventListener("keydown", (e) => {
    if (!visible() || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (e.code === "ArrowRight") { e.preventDefault(); if (!p?.alante.disabled) siguiente(); }
    else if (e.code === "ArrowLeft") { e.preventDefault(); if (!p?.atras.disabled) anterior(); }
  });
  return { pintar };
}
