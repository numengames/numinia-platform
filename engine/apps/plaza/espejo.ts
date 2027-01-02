// espejo on the page (v0): the card of a mirrored thing and the buttons to ask for its verbs. Loaded by main.ts the first time the server
// answers a `usar` (nothing of it is in the start bundle). Real buttons for touch and keyboard.
//   E (or the prompt) on a thing → (Q or Escape closes it again) → the server answers me alone → this card: what it is, how it is, and ONE BUTTON PER VERB it offers.
//   A verb button asks twice: what changes outside the world always needs a person's yes. Only the second press sends `pedir`.
//   The card then says «Esperando al agente…» and, when the answer arrives (or after 30 s, «El agente no ha respondido»), what happened.
// Everything that comes from outside goes in with `textContent`, never as markup. The server decides who may ask; this only offers.
import { RANGO } from "./capas.ts";
import { crearVentana } from "./ventana-base.ts";
import type { espejo as Controlador } from "../../features/espejo/client.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { siguienteZona, zonaDe } from "../../features/espejo/guia.ts";
import { detalleDe, textoEstadoDe, textoFuncion, textoIrA, TEXTO_VERBO } from "../../features/espejo/client.ts";

import { escribiendo } from "./escribiendo.ts";
import { pintarCerrar } from "./cerrar.ts";
import { boton as crearBoton, grupo as rotulo, nota, parrafo, titulo as encabezado } from "./piezas.ts";

type Ctl = typeof Controlador;

/** E opens a thing, Q closes it (the same pair as talking to a person). Pure: does this key press close the open card? */
export const cierraConQ = (e: { code: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }, abierta: boolean): boolean =>
  abierta && e.code === "KeyQ" && !e.ctrlKey && !e.metaKey && !e.altKey;

/** Q closes the card while it is open. It listens in the CAPTURE phase and swallows the key, so the microphone toggle on Q (voz.ts) never
 *  sees it: closing a card must never open the microphone (privacy, QA ronda 6). With the card closed the key goes on untouched. */
export function cerrarConQ(d: Pick<Document, "addEventListener">, abierta: () => boolean, cerrar: () => void, escribe: (e: KeyboardEvent) => boolean = escribiendo): void {
  d.addEventListener("keydown", (ev) => {
    const e = ev as KeyboardEvent;
    if (!cierraConQ(e, abierta()) || escribe(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) cerrar();
  }, true);
}

const CSS = `
#espejo-ficha { position: fixed; bottom: var(--espejo-pie, 84px); max-height: calc(100dvh - var(--espejo-pie, 84px) - 64px); left: 50%; transform: translateX(-50%); z-index: 6; width: min(94vw, 446px); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--n-e2); overflow: auto; overscroll-behavior: contain; }
#espejo-ficha[hidden] { display: none; }
#espejo-ficha p, #espejo-ficha h2 { margin: 0; }
#espejo-ficha .lb-grupo:first-child { margin: 0 0 var(--n-e2); }
#espejo-ficha h2 { font: inherit; }
#espejo-ficha .cierre { min-width: var(--n-control); min-height: var(--n-control); }
#espejo-ficha .grupo { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11em), 1fr)); gap: var(--n-e2); }
#espejo-ficha :is(button[data-seguro],button:only-child) { grid-column: 1 / -1; }
/* Leave the stick and the action pad free on a landscape phone. */
html[data-aparato="movil-horizontal"] #espejo-ficha { left: calc(50% - 30px); width: clamp(180px, 100vw - 388px - var(--sl) - var(--sr), 446px); }
html[data-aparato="movil-horizontal"] #espejo-ficha .grupo { display: flex; flex-wrap: wrap; }
html[data-aparato="movil-horizontal"] #espejo-ficha .grupo button { flex: 1 1 auto; }
`;

export function montarEspejo(o: { espejo: Ctl; /** the teleport piece (R-1): `irAPunto` + whether this world allows it */ yo?: () => { x: number; z: number } | null; viaje?: { activo(): boolean; irAPunto(x: number, z: number, nombre: string): { ok: true } | { ok: false; why: string } } }) {
  const d = document;
  const estilo = d.createElement("style"); estilo.textContent = CSS; d.head.appendChild(estilo);
  const ventana = crearVentana({ etiqueta: "section", id: "espejo-ficha", modal: false, capa: { id: "espejo", rango: RANGO.panel }, cerrar: () => ocultar() });
  const caja = ventana.el; ligar(caja, "aria-label", "Mirror item", "Cosa del espejo");
  const titulo = encabezado(""), estado = nota(""), detalle = parrafo(""), cuerpo = d.createElement("div"), dicho = d.createElement("p");
  cuerpo.className = "cuerpo"; dicho.className = "dicho"; dicho.hidden = true; dicho.setAttribute("role", "status");
  caja.onkeydown = (e) => { if (e.key === " ") e.stopPropagation(); };
  const cerrar = crearBoton(""); pintarCerrar(cerrar, { tecla: "Q" }); cerrar.setAttribute("aria-keyshortcuts", "Q Escape"); cerrar.dataset.verbo = "cerrar"; cerrar.addEventListener("click", () => ocultar());
  const cabecera = d.createElement("header"); cabecera.className = "cabeza"; cabecera.append(titulo, cerrar);
  caja.append(cabecera, estado, detalle, dicho, cuerpo);

  /** Sit the card just above the page's action bar (`#acciones`, when it is shown) and never taller than the room left under the top bar: it scrolls inside, it never covers the bar nor leaves the screen. */
  const ajustar = (): void => {
    const w = d.defaultView;
    if (!w) return;
    let abajo = 84;
    for (const id of ["acciones", "interactuar"]) {
      const a = d.getElementById(id), r = a?.getBoundingClientRect();
      if (a && r?.height && w.getComputedStyle(a).visibility !== "hidden") abajo = Math.max(abajo, w.innerHeight - r.top + 8);
    }
    caja.style.setProperty("--espejo-pie", `${abajo}px`);
  };
  d.defaultView?.addEventListener("resize", ajustar);

  let actual = "", seguro = "", esperando = false, visor: { cerrar(): void; estaAbierto(): boolean } | null = null;
  /** `turno` moves when the card closes or shows another thing: a viewer asked for before that is no longer wanted. `pidiendo`: the turn already waiting for it. */
  let turno = 0, pidiendo = -1;
  /** Show or hide the card; while it is open the page root carries `ficha-espejo` (the black-and-white theme hides the house action bar and prompt then: the card is the only thing to press). */
  const mostrar = (v: boolean): void => {
    if (v) { ventana.mostrar(); caja.style.display = ""; } else ventana.ocultar();
    d.documentElement.classList.toggle("ficha-espejo", v);
  };
  const ocultar = () => { turno++; mostrar(false); actual = ""; seguro = ""; esperando = false; o.espejo.cerrarFicha(); };
  const decir = (t: string) => { dicho.textContent = t; dicho.hidden = !t; };

  function pintar(): void {
    const c = actual ? o.espejo.cosa(actual) : null;
    if (!c) { if (actual) ocultar(); return; }
    titulo.textContent = c.titulo;
    estado.textContent = tx(`Status: ${textoEstadoDe(c.tipo, c.estado)}`, `Estado: ${textoEstadoDe(c.tipo, c.estado)}`);
    const lineas = detalleDe(c);
    detalle.textContent = lineas.join("\n"); detalle.style.whiteSpace = "pre-line"; detalle.hidden = !lineas.length;
    const arriba = caja.scrollTop; // Keep the reading position on repaint.
    const foco = cuerpo.contains?.(d.activeElement) ? (d.activeElement as HTMLElement).dataset.verbo : null;
    cuerpo.replaceChildren();
    /** A titled group of buttons in two compact columns (created on its first button, so an empty group leaves no heading). */
    const grupos = new Map<string, HTMLElement>();
    const grupo = (nombre: string): HTMLElement => {
      let g = grupos.get(nombre);
      if (!g) { g = d.createElement("div"); g.className = "grupo"; cuerpo.append(rotulo(nombre), g); grupos.set(nombre, g); }
      return g;
    };
    /** One button; the first press asks «¿Seguro?», only the second one does it (what changes the world or outside needs a person's yes). */
    const boton = (en: HTMLElement, id: string, nombre: string, ir: () => { ok: true } | { ok: false; why: string }): void => {
      const b = crearBoton("", { tipo: seguro === id ? "primario" : undefined }); b.dataset.verbo = id;
      if (esperando) { b.disabled = true; b.textContent = nombre; }
      else if (seguro === id) { b.dataset.seguro = "1"; b.textContent = tx(`Confirm: ${nombre}`, `Confirmar: ${nombre}`); }
      else b.textContent = nombre;
      b.addEventListener("click", () => {
        if (esperando) return;
        if (seguro !== id) { seguro = id; pintar(); buscar(id)?.focus(); return; }
        seguro = ""; const r = ir();
        if (!r.ok) decir(r.why); else { esperando = true; decir(tx("Request sent.", "Pedido enviado.")); }
        pintar();
      });
      en.appendChild(b);
    };
    // a document opens HERE (nothing changes outside the world, so there is no request and no «¿Seguro?»): the viewer is its own chunk, fetched on the first press
    if (c.tipo === "documento") {
      const b = crearBoton(tx("Open", "Abrir"), { tipo: seguro ? undefined : "primario" }); b.dataset.verbo = "documento.abrir";
      b.addEventListener("click", () => {
        if (pidiendo === turno) return; // still on its way
        const mio = (pidiendo = turno), origenes = o.espejo.vista()?.documentos?.origenes ?? [];
        void import("./documento.ts").then((m) => {
          if (mio !== turno) return;
          pidiendo = -1;
          const r = m.abrirVisor({ url: c.url, titulo: c.titulo, origenes, doc: d });
          if ("error" in r) { decir(tx(`Cannot open: ${r.error}.`, `No se puede abrir: ${r.error}.`)); return; }
          ocultar(); visor = r;
        }).catch(() => {
          if (mio !== turno) return;
          pidiendo = -1; decir(tx("The document viewer could not be loaded.", "No se pudo cargar el visor de documentos."));
        });
      });
      grupo(tx("Actions", "Acciones")).appendChild(b);
    }
    for (const v of c.acciones) if (!(c.tipo === "documento" && v === "documento.abrir")) boton(grupo(tx("Actions", "Acciones")), v, TEXTO_VERBO[v] ?? v, () => o.espejo.pedir(actual, v));
    // the switch panel: one button per function, shown only to who may (the server checks it again and refuses anyone else)
    if (c.tipo === "salud" && o.espejo.interruptor.estado.puede) for (const f of Object.keys(o.espejo.vista()?.funciones ?? {})) {
      const on = o.espejo.interruptor.activa(f);
      boton(grupo(tx("Features", "Funciones")), `funcion:${f}`, `${on ? tx("Turn off", "Apagar") : tx("Turn on", "Encender")} ${textoFuncion(f)}`, () => o.espejo.interruptor.poner(!on, f));
    }
    // zone teleport: on the threshold's panel, one button per zone (going somewhere changes nothing outside the world: one press, no «¿Seguro?»)
    if (c.tipo === "salud" && o.viaje?.activo()) for (const z of o.espejo.destinos()) {
      const b = crearBoton(textoIrA(z.nombre)); b.dataset.verbo = `ir:${z.id}`;
      b.addEventListener("click", () => { const r = o.viaje!.irAPunto(z.x, z.z, z.nombre); if (r.ok) ocultar(); else { decir(r.why); pintar(); } });
      grupo(tx("Go to a zone", "Ir a una zona")).appendChild(b);
    }
    // the guide's tour: one button takes the visitor to the next zone of the tour order (she goes along: she follows the visitor)
    if (c.tipo === "salud" && o.viaje?.activo() && o.espejo.interruptor.activa("guia") && o.espejo.vista()?.guia) {
      const v = o.espejo.vista()!, yo = o.yo?.() ?? null, sig = siguienteZona(v.guia!.recorrido, yo ? zonaDe(yo.x, yo.z, v.zonas) : null), z = v.zonas.find((q) => q.id === sig);
      if (z) {
        const b = crearBoton(tx("Go with the guide", "Ir con la guía")); b.dataset.verbo = "ir-con-la-guia";
        b.addEventListener("click", () => { const r = o.viaje!.irAPunto(z.x, z.z, z.nombre); if (r.ok) ocultar(); else { decir(r.why); pintar(); } });
        grupo(tx("Guide", "Guía")).appendChild(b);
      }
    }
    const buscar = (id: string) => Array.from(cuerpo.querySelectorAll<HTMLButtonElement>("button")).find(b => b.dataset.verbo === id && !b.disabled);
    if (seguro) {
      const id = seguro, confirmar = buscar(id);
      if (confirmar) {
        const n = crearBoton(tx("Cancel", "Cancelar"), { alPulsar: () => { seguro = ""; pintar(); (buscar(id) ?? cerrar).focus(); } });
        n.dataset.verbo = "cancelar"; confirmar.after(n);
      } else seguro = "";
    }
    ajustar(); caja.scrollTop = arriba;
    if (foco) (buscar(foco) ?? cerrar).focus();
  }

  const abrir = () => {
    const e = o.espejo.estado;
    turno++;
    if (!e.ficha) { if (!caja.hidden) mostrar(false); return; }
    actual = e.ficha.objeto; seguro = ""; esperando = false; decir(""); mostrar(true); pintar();
    (cuerpo.querySelector("button") as HTMLButtonElement | null ?? cerrar).focus();
  };
  const quitar = o.espejo.alCambiar((que, clave) => {
    const e = o.espejo.estado;
    if (que === "ficha") abrir();
    else if (que === "pedido") { decir(e.pedido?.texto ?? ""); }
    else if (que === "resultado" && e.resultado && e.resultado.objeto === actual) { esperando = false; decir((e.resultado.ok ? tx("Done. ", "Hecho. ") : tx("Not done. ", "No se hizo. ")) + e.resultado.texto); pintar(); }
    else if (que === "funcion" && !caja.hidden) { esperando = false; decir(e.funcion?.texto ?? ""); pintar(); }
    else if (que === "rechazo" && !caja.hidden) { esperando = false; decir(e.rechazo); pintar(); }
    else if (que === "cosas" && clave === actual && !caja.hidden) pintar(); // the thing changed outside (paused, resumed…): the card follows
  });
  abrir(); // the answer that made main.ts load this file arrived before the card existed: show it now
  cerrarConQ(d, () => !caja.hidden, ocultar);
  return { caja, ocultar, estaAbierta: () => !caja.hidden, quitar, visorAbierto: () => !!visor?.estaAbierto() };
}
