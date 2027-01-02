// condiciones/c3 — the bubble of entry on a flat screen (PC and phone). When the server says «puerta: true, abierta: false»
// (condiciones-estado@1, condiciones/c2) the person is inside a bubble. A paper sheet asks, step by step, for what the
// world needs: one page per layer of norms (the house, then the community), then «Tus datos · entras igual digas sí o no».
//   · the norms close the door; the data permissions never do (EDPB 05/2020 §39): their boxes start EMPTY and the two buttons
//     that finish are the same size and colour (the decisions are in condiciones-logica.ts, tested);
//   · it cannot be closed: no Escape, no click outside, no key reaches the world while it is up; Tab stays inside the panel
//     (role=dialog, aria-modal, the rest of the page `inert`); «Salir» is the only way out besides accepting;
//   · accepting sends ACEPTAR; when the server answers `abierta: true` the bubble bursts (a short animation) and you walk.
// c6: someone who comes back after a layer went up a version sees «Han cambiado las normas» with ONLY what changed — each point tagged
// NUEVO / CAMBIADO (the old title struck through), the removed ones in a line «ya no está», «v1.0 → v1.1» — and accepts that; what did not
// change is not asked again (condiciones-logica.ts `planificar`, from the server's `capa.cambios`).
// The gate itself is the server's (c2): this is only the face of it. With the gate off the server sends nothing by itself and
// this file does nothing at all (no element, no listener on keys). The text comes from the world's file (titles and all):
// no brand here. c4 (VR) and c5 (the bubble seen from outside) read `estado` and call the same methods.
import { el } from "./dom.ts";
import { boton as accion, dosPaginas, etiqueta, nota, parrafo, titulo as encabezado } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import { RANGO, capa as capa_ } from "./capas.ts";
import type { CondicionesAceptado, CondicionesCapa, CondicionesMensaje, CondicionesPunto } from "../../packages/net/src/index.ts";
import {
  aceptacion, botonesDePie, conservados, ETIQUETAS, esVuelta, flechaVersion, lineaQuitado, marcasVacias, notaDatosVuelve, pideBurbuja, planificar, porcentajeLeido, puedeSeguir,
  rotuloNormas, textosDePaso, tituloCambios, todoMarcado,
} from "./condiciones-logica.ts";
import type { Marcas, Paso } from "./condiciones-logica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Sesion = {
  condiciones: CondicionesMensaje | null;
  onCondiciones: ((m: CondicionesMensaje) => void) | null;
  entity: number;
  aceptar(versiones: Record<string, string>, datos?: string[]): boolean;
  pedirCondiciones(): boolean;
};

export type OpcionesCondiciones = {
  session: Sesion;
  /** the world's name, for the eyebrow («Antes de entrar · …»); read when the panel draws */
  mundo(): string;
  nombre?(): string | undefined;
  /** a message for screen readers that must outlive the bubble (the page's live region) */
  decir?(t: string): void;
  /** the city's address when the world has one (mundo.ajustes.json `ciudadUrl`): «Salir» goes there */
  ciudadUrl?(): string | null;
  /** closes the connection when someone leaves through «Salir» */
  cerrarConexion?(): void;
  /** a phone-class interface (the page's profile); a narrow window counts as one too */
  movil?(): boolean;
  /** time budget, for tests */
  esperaMs?: number;
  /** c4: where the page can enter VR (the headset's browser, a PC with a headset). While the bubble is up the page behind it is `inert`, so
   * the bar's «Entrar en VR» cannot be reached: the bubble carries its own button. `soportado` is read at each draw. */
  vr?: { soportado(): boolean; activo(): boolean; entrar(): void };
  /** dardos enlazados (E2): this bubble asks for ANOTHER world's norms (the AR link) on the flat page, before AR. There is nothing to be locked out of
   * here: «Salir» only goes back (`alSalir`), the acceptance closes the panel at once without a burst (`alAbrirse`), and the words say so. */
  enlazada?: { alSalir(): void; alAbrirse(): void };
};

const ESPERA_RESPUESTA_MS = 5000;
const DURACION_ESTALLIDO_MS = 650;

const CSS = /* i18n-ok: CSS, not text */ `
#condiciones { position: fixed; inset: 0; z-index: 59; background: var(--n-velo); font: calc(14px * var(--escala-texto, 1))/1.5 var(--n-sans); color: var(--n-texto); }
#condiciones * { box-sizing: border-box; }
#condiciones .cond-panel { position: fixed; display: flex; flex-direction: column; inset: 0; margin: auto; width: min(820px, 100vw - 20px); height: min(665px, 100dvh - 24px); overflow-wrap: anywhere; touch-action: pan-y; }
#condiciones .cuerpo { padding: 0; }
#condiciones .cond-cuerpo { grid-template-columns: 37% minmax(0, 1fr); }
#condiciones .cond-pag { display: block; }
#condiciones .sub { padding: 12px; background: var(--n-elev); border-left: 3px solid var(--n-texto3); }
#condiciones .pasos { margin: 12px 0 0; padding: 0; list-style: none; }
#condiciones .paso { display: flex; gap: 8px; padding: 10px; border-bottom: 1px solid var(--n-linea); }
#condiciones .paso.activo { color: var(--n-accion-tinta); background: var(--n-accion); font-weight: 650; }
#condiciones .paso.hecho b { color: var(--n-hecho); }
#condiciones .filas { display: grid; gap: 16px; }
#condiciones .col { flex: 1; min-width: 0; }
#condiciones .esencial { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
#condiciones .esencial li { display: flex; gap: 10px; align-items: flex-start; font-size: calc(14px * var(--escala-texto, 1)); }
#condiciones .esencial li i { flex: none; width: 22px; text-align: center; font-style: normal; background: var(--n-elev); }
#condiciones .texto { margin-top: 8px; border: 1px solid var(--n-linea); padding: 12px; max-height: 160px; overflow: auto; white-space: pre-line; user-select: text; font-size: calc(14px * var(--escala-texto, 1)); }
#condiciones :focus-visible { outline: 2px solid var(--n-accion); outline-offset: 2px; }
#condiciones .texto h2 { margin: 12px 0 4px; font: inherit; font-weight: 650; }
#condiciones .texto h2:first-child { margin-top: 0; }
#condiciones .texto p { margin: 0; }
#condiciones .lectura { height: 4px; border-radius: 2px; background: var(--n-elev); margin-top: 8px; overflow: hidden; }
#condiciones .lectura span { display: block; height: 100%; width: 0; background: var(--n-accion); }
#condiciones .lectura-pie { display: flex; justify-content: space-between; gap: 8px; font-size: calc(12px * var(--escala-texto, 1)); color: var(--n-texto3); margin-top: 4px; }
#condiciones .leer-mas { display: none; }
#condiciones .caja-etq { display: flex; gap: 12px; align-items: center; padding: 12px; min-height: var(--n-control); cursor: pointer; }
#condiciones :is(.oblig, .acepto) { margin-top: 12px; background: var(--n-elev); }
#condiciones .oblig em { margin-left: auto; font-size: calc(12px * var(--escala-texto, 1)); }
#condiciones input[type="checkbox"] { flex: none; width: 20px; height: 20px; margin: 0; color: var(--n-texto); accent-color: var(--n-accion); cursor: pointer; }
#condiciones .permisos { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 0; padding: 0; list-style: none; }
#condiciones .permiso { border: 1px solid var(--n-linea); border-radius: 8px; background: var(--n-sup); }
#condiciones .permiso .caja-etq { align-items: flex-start; padding: 9px 10px; }
#condiciones .permiso b { display: block; font-weight: 500; font-size: calc(14px * var(--escala-texto, 1)); color: var(--n-texto); }
#condiciones .permiso small { display: block; color: var(--n-texto3); font-size: calc(12px * var(--escala-texto, 1)); white-space: pre-line; }
#condiciones .aviso { margin: 0 0 8px; padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--n-grana) 10%, transparent); border: 1px solid color-mix(in srgb, var(--n-grana) 31%, transparent); font-size: calc(13px * var(--escala-texto, 1)); }
#condiciones .aviso:empty { display: none; }
#condiciones :is(.pie, .ver, .der) { display: flex; flex-wrap: wrap; align-items: center; gap: var(--n-e2); }
#condiciones .pie { flex: none; padding: 0 14px; border-top: 1px solid var(--n-linea); background: var(--n-fondo); max-height: 40%; overflow: auto; }
#condiciones .ver { color: var(--n-texto2); font-size: calc(12px * var(--escala-texto, 1)); }
#condiciones .der { flex: auto; justify-content: flex-end; align-items: stretch; }
#condiciones .pie .lb-btn { padding-block: var(--n-e1); }
#condiciones .pie :focus-visible { outline-offset: -3px; outline-color: currentColor; }
#condiciones .decision { flex: 1 1 8em; min-width: 0; }
#condiciones .despedida { margin: auto; text-align: center; max-width: 420px; }
#condiciones [hidden] { display: none; }
#condiciones .cambios { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 10px; }
#condiciones .cambio { padding: 12px; border-left: 3px solid var(--n-accion); background: var(--n-elev); }
#condiciones .marca { display: inline-block; margin-inline: 8px; font-size: calc(12px * var(--escala-texto, 1)); background: var(--n-accion); color: var(--n-accion-tinta); padding: 2px 6px; }
#condiciones .cambio .antes { color: var(--n-texto3); text-decoration: line-through; }
#condiciones .cambio .flecha { color: var(--n-texto3); margin: 0 4px; }
#condiciones .cambio .ahora { font-weight: 600; }
#condiciones .cambio .detalle { margin: 8px 0 0; color: var(--n-texto2); white-space: pre-line; }
#condiciones .cambio.quitado { border-left-color: var(--n-texto3); background: color-mix(in srgb, var(--n-texto) 5%, transparent); color: var(--n-texto3); }
#condiciones .cambio.quitado s { color: var(--n-texto3); }
#condiciones .cambio.quitado em { margin-left: 8px; font-size: calc(12.5px * var(--escala-texto, 1)); font-style: italic; }
#condiciones .cambio.igual { border-left-color: var(--n-linea); background: color-mix(in srgb, var(--n-texto) 5%, transparent); color: var(--n-texto2); font-size: calc(13.5px * var(--escala-texto, 1)); }
#condiciones .solo-lector { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
#condiciones.movil .leer-mas { display: flex; }
@media (min-width: 721px) and (max-height: 480px) {
  #condiciones :is(.cond-pag, .sub) { padding-block: 8px; }
  #condiciones .cuerpo :is(.lb-titulo, .sub) { margin-bottom: 8px; }
  #condiciones .filas { gap: 8px; }
  #condiciones .oblig { margin-top: 8px; }
}
@media (max-width: 720px) {
  #condiciones .cond-cuerpo { display: block; height: auto; }
  #condiciones .pasos { display: none; }
  #condiciones .der .decision { flex-basis: 100%; }
}
#condiciones.estallando { opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) { #condiciones.estallando { transition: opacity ${DURACION_ESTALLIDO_MS}ms ease; } }
@media (prefers-reduced-transparency: reduce) { #condiciones { background: var(--n-sup); } }
`;

export function montarCondiciones(o: OpcionesCondiciones) {
  const s = o.session;
  let estilo: HTMLStyleElement | null = null; // made with the bubble, never before: a world with the gate off touches the page not at all
  let raiz: HTMLElement | null = null;
  // the bubble is closed by nothing: its Escape stays its own, and no layer behind it closes
  capa_({ id: "condiciones", rango: RANGO.tecla + 5, pasajera: true, abierta: () => !!raiz, contiene: () => true, cede: () => true, cerrar: () => {} });
  let filas: HTMLElement | null = null;
  let panel: HTMLElement | null = null, titulo: HTMLElement | null = null, cuerpo: HTMLElement | null = null, pie: HTMLElement | null = null, cab: HTMLElement | null = null;
  let aviso: HTMLElement | null = null, anuncio: HTMLElement | null = null, textoAviso = ""; // c4: the alert's words, for the headset's panel
  let pasos: Paso[] = [], capas: CondicionesCapa[] = [], firma = "";
  let aceptado: CondicionesAceptado | null = null, verTexto = false; // c6: what the server kept of this person; «Ver todo el texto» of the changes
  let marcas: Marcas = marcasVacias();
  let i = 0, enviando = false, saliendo = false, estallando = false, textoAbierto = true;
  let espera: ReturnType<typeof setTimeout> | null = null, fin: ReturnType<typeof setTimeout> | null = null;
  let devolver: Element | null = null;
  const inertes: HTMLElement[] = [];
  const cambios: Array<() => void> = [];
  const decir = (t: string, aLaPagina = false) => { if (anuncio) anuncio.textContent = t; if (aLaPagina) o.decir?.(t); }; // the panel's own live region; the page's one only for what is said as the bubble goes
  const movil = () => (o.movil?.() ?? false) || matchMedia("(max-width: 640px)").matches;

  const estado = {
    /** the bubble is up: the world is closed to this person (c4 reads it to show the panel in VR) */
    get activa(): boolean { return !!raiz && !estallando; },
    get paso(): number { return i; },
    get pasos(): Paso[] { return pasos; },
    get marcas(): Marcas { return marcas; },
    get enviando(): boolean { return enviando; },
    /** c4: the bubble is leaving (the farewell page is up, or the city is loading) */
    get saliendo(): boolean { return saliendo; },
    /** c4: the server let you through and the bubble is bursting */
    get estallando(): boolean { return estallando; },
    /** c4: what the alert says now ('' = nothing) */
    get aviso(): string { return textoAviso; },
    /** c4: the capas as the server sent them (the headset's panel needs the layers' names) */
    get capas(): CondicionesCapa[] { return capas; },
  };
  const avisarCambio = () => { for (const f of cambios) try { f(); } catch { /* an observer never breaks the panel */ } };

  // ---------- the keyboard: nothing reaches the world while the bubble is up; Tab stays inside; Escape does nothing ----------
  const guardiaTeclas = (e: KeyboardEvent) => {
    if (!raiz) return;
    if (raiz.contains(e.target as Node)) return; // keys typed in the panel are handled by the panel
    e.preventDefault(); e.stopImmediatePropagation(); // W, Space, Enter (the chat), E… belong to nobody but the panel
    if (panel && !panel.contains(document.activeElement)) titulo?.focus({ preventScroll: true });
  };
  const teclasDelPanel = (e: KeyboardEvent) => {
    e.stopPropagation(); // not to the page's own key listeners (the chat opens with Enter)
    if (e.key === "Escape") { e.preventDefault(); return; } // the bubble does not close with Escape
    if (e.key !== "Tab" || !panel) return;
    const foco = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"], a[href]')].filter((x) => x.offsetParent !== null);
    if (!foco.length) { e.preventDefault(); titulo?.focus(); return; }
    const primero = foco[0], ultimo = foco[foco.length - 1], ya = document.activeElement;
    if (e.shiftKey && (ya === primero || ya === titulo)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && ya === ultimo) { e.preventDefault(); primero.focus(); }
  };
  const guardiaFoco = (e: FocusEvent) => { if (raiz && !raiz.contains(e.target as Node)) titulo?.focus({ preventScroll: true }); };

  // ---------- drawing ----------
  const huella = (cs: CondicionesCapa[]) => JSON.stringify(cs.map((c) => [c.capa, c.version, c.puntos.map((p) => p.id), c.cambios ?? null])); // what makes this bubble a different one
  const vuelta = () => esVuelta(pasos); // c6: the person is back; only what changed is shown

  function cabecera(p: Paso): void {
    const t = textosDePaso(p, capas, o.mundo(), !!o.enlazada); // c4: the same words in the headset (condiciones-logica.ts)
    cab!.replaceChildren(etiqueta(tx("World", "Mundo")), encabezado(o.mundo() || tx("This world", "Este mundo")));
    if (!o.enlazada) cab!.append(nota(o.nombre?.()?.trim() || tx("Guest", "Invitado")));
    titulo = el("h1", { className: "lb-titulo", textContent: t.titulo }); titulo.id = "condiciones-titulo"; titulo.tabIndex = -1;
    const sub = parrafo(t.subtitulo); sub.classList.add("sub"); sub.id = "condiciones-sub";
    cuerpo!.replaceChildren(...(p.tipo === "capa" && p.cambios ? [etiqueta(t.eyebrow)] : []), titulo, sub);
    const lista = el("ol", { className: "pasos" }); lista.setAttribute("aria-label", tx("Steps", "Pasos")); lista.hidden = vuelta() && pasos.length === 1; // one page, no steps to count
    pasos.forEach((x, k) => {
      const li = el("li", { className: `paso${k === i ? " activo" : ""}${k < i ? " hecho" : ""}` });
      if (k === i) li.setAttribute("aria-current", "step");
      const n = el("b", { textContent: k < i ? "✓" : String(k + 1) }); n.setAttribute("aria-hidden", "true");
      li.append(n, document.createTextNode(x.tipo === "capa" ? x.nombre : tx("Your data", "Tus datos")));
      lista.append(li);
    });
    cab!.append(lista);
    panel!.setAttribute("aria-labelledby", "condiciones-titulo"); panel!.setAttribute("aria-describedby", "condiciones-sub");
  }

  function caja(texto: string, marcada: boolean, alCambiar: (v: boolean) => void, clase: string): { fila: HTMLLabelElement; input: HTMLInputElement; zona: HTMLSpanElement } {
    const fila = el("label", { className: `caja-etq ${clase}`.trim() });
    const input = el("input"); input.type = "checkbox"; input.checked = marcada;
    const zona = el("span"); zona.textContent = texto;
    input.addEventListener("change", () => alCambiar(input.checked));
    fila.append(input, zona);
    return { fila, input, zona };
  }

  /** c6: only what changed on this layer: each point with its tag, the removed ones in a line, and the box for the new version. */
  function paginaDeCambios(p: Extract<Paso, { tipo: "capa" }>): void {
    const cb = p.cambios!, col = el("div", { className: "col" });
    const ul = el("ul", { className: "cambios" }); ul.setAttribute("aria-label", tx("What changed", "Lo que ha cambiado"));
    for (const n of p.normas) {
      const etq = cb.etiquetas[n.id] ?? "nuevo", antes = cb.antes[n.id];
      const li = el("li", { className: `cambio ${etq}` }); li.dataset.punto = n.id; li.dataset.cambio = etq;
      li.append(el("span", { className: "marca", textContent: ETIQUETAS[etq] }));
      if (etq === "cambiado" && antes && antes !== n.titulo) li.append(el("span", { className: "antes", textContent: antes }), el("span", { className: "flecha", textContent: "→" }));
      li.append(el("span", { className: "ahora", textContent: n.titulo }));
      if (verTexto) li.append(el("p", { className: "detalle", textContent: n.texto }));
      ul.append(li);
    }
    for (const q of cb.quitados) {
      const l = lineaQuitado(q), li = el("li", { className: "cambio quitado" }); li.dataset.punto = q.id; li.dataset.cambio = "quitado";
      li.append(el("s", { textContent: l.tachado }), el("em", { textContent: l.nota }));
      ul.append(li);
    }
    if (!ul.children.length) {
      const otros = Object.keys(cb.etiquetas).length > 0; // only data permissions changed: they are the next step
      const li = el("li", { className: "cambio igual", textContent: otros ? tx("The rules are the same. Only optional permissions changed: they are on the next step.", "Las normas son las mismas. Lo que cambia son permisos opcionales: están en el paso siguiente.") : tx("The rules are the same: only the version number changed.", "Las normas son las mismas: solo ha cambiado el número de versión.") });
      li.dataset.cambio = "igual"; ul.append(li);
    }
    col.append(ul);
    if (p.exige) {
      const c = caja(rotuloNormas(p, capas), marcas.normas[p.capa] === true, (v) => { marcas.normas[p.capa] = v; limpiarAviso(); pintarPie(); avisarCambio(); }, "acepto");
      c.input.id = `condiciones-ok-${p.capa}`; c.input.setAttribute("aria-required", "true");
      col.append(c.fila);
    }
    filas!.append(col);
  }

  function paginaDeCapa(p: Extract<Paso, { tipo: "capa" }>): void {
    if (p.cambios) { paginaDeCambios(p); return; }
    const izq = el("div", { className: "col" }), der = el("div", { className: "col" });
    izq.append(etiqueta(tx("The essentials", "Lo esencial")));
    const ul = el("ul", { className: "esencial" });
    p.normas.forEach((n, k) => { const li = el("li"); const ic = el("i", { textContent: String(k + 1) }); ic.setAttribute("aria-hidden", "true"); li.append(ic, document.createTextNode(n.titulo)); ul.append(li); });
    izq.append(ul);
    if (!movil()) der.append(etiqueta(tx("The full text", "El texto entero")));
    const leer = accion(""); leer.classList.add("leer-mas"); leer.setAttribute("aria-expanded", String(textoAbierto)); leer.setAttribute("aria-controls", "condiciones-texto");
    leer.textContent = textoAbierto ? tx("Hide the full text", "Ocultar el texto entero") : tx("Read the full text", "Leer el texto entero");
    const texto = el("div", { className: "texto" }); texto.id = "condiciones-texto"; texto.tabIndex = 0; texto.setAttribute("role", "region"); texto.setAttribute("aria-label", tx(`Full text · ${p.nombre} · version ${p.version}`, `Texto entero · ${p.nombre} · versión ${p.version}`));
    for (const n of p.normas) { texto.append(el("h2", { textContent: n.titulo }), el("p", { textContent: n.texto })); }
    texto.hidden = !textoAbierto;
    const barra = el("div", { className: "lectura" }); const llena = el("span"); barra.append(llena); barra.setAttribute("aria-hidden", "true");
    const pieLectura = el("div", { className: "lectura-pie" }); const leido = el("span"); const ayuda = el("span", { textContent: tx("Scroll or drag to read", "Rueda o arrastra para leer") }); pieLectura.append(leido, ayuda);
    pieLectura.hidden = barra.hidden = !textoAbierto;
    const medir = () => {
      pieLectura.hidden = barra.hidden = texto.hidden || texto.scrollHeight <= texto.clientHeight + 1;
      const n = porcentajeLeido(texto.scrollTop, texto.clientHeight, texto.scrollHeight);
      llena.style.width = `${n}%`; leido.textContent = `${n} %`;
    };
    texto.addEventListener("scroll", medir, { passive: true });
    leer.addEventListener("click", () => {
      textoAbierto = !textoAbierto; texto.hidden = barra.hidden = pieLectura.hidden = !textoAbierto;
      leer.setAttribute("aria-expanded", String(textoAbierto)); leer.textContent = textoAbierto ? tx("Hide the full text", "Ocultar el texto entero") : tx("Read the full text", "Leer el texto entero"); medir();
    });
    der.append(leer, texto, barra, pieLectura);
    if (p.exige) {
      const c = caja(rotuloNormas(p, capas), marcas.normas[p.capa] === true, (v) => { marcas.normas[p.capa] = v; limpiarAviso(); pintarPie(); avisarCambio(); }, "oblig");
      c.input.id = `condiciones-ok-${p.capa}`;
      const obl = el("em", { textContent: tx("Required", "Obligatorio") }); c.fila.append(obl);
      der.append(c.fila);
    }
    filas!.append(izq, der);
    queueMicrotask(medir);
  }

  function paginaDeDatos(p: Extract<Paso, { tipo: "datos" }>): void {
    const col = el("div", { className: "col" });
    const ul = el("ul", { className: "permisos" });
    for (const { punto } of p.permisos) {
      const li = el("li", { className: "permiso" });
      const c = caja(punto.titulo, marcas.datos.has(punto.id), (v) => { if (v) marcas.datos.add(punto.id); else marcas.datos.delete(punto.id); limpiarAviso(); pintarPie(); avisarCambio(); }, "");
      c.input.dataset.punto = punto.id; c.zona.textContent = "";
      const b = el("b", { textContent: punto.titulo }), pequena = el("small", { textContent: punto.texto });
      const etq = p.permisos.find((x) => x.punto.id === punto.id)?.etiqueta;
      if (etq) { const m = el("span", { className: "marca", textContent: ETIQUETAS[etq] }); m.dataset.cambio = etq; b.append(m); }
      c.zona.append(b, pequena);
      li.append(c.fila); ul.append(li);
    }
    col.append(ul);
    if (p.vuelve) col.append(nota(notaDatosVuelve()));
    filas!.append(col);
  }

  function pintarPie(): void {
    const p = pasos[i]; if (!p || !pie) return;
    pie.replaceChildren();
    const ver = el("div", { className: "ver" });
    for (const x of pasos) if (x.tipo === "capa") ver.append(el("span", { className: x === p ? "actual" : "otra", textContent: x.cambios ? `${x.nombre} · ${flechaVersion(x.cambios.desde, x.version)}` : `${x.nombre} · v${x.version}` })); // i18n-ok: world name and version numbers only
    if (p.tipo === "capa" && p.cambios && p.normas.length) { // c6: the whole text of the changed points, on demand (maqueta 6, «Ver todo el texto»)
      const t = accion(verTexto ? tx("Hide the full text", "Ocultar el texto entero") : tx("See all the text ↗", "Ver todo el texto ↗"), { tipo: "silencioso" }); t.id = "condiciones-ver-todo"; t.setAttribute("aria-pressed", String(verTexto));
      t.addEventListener("click", () => { verTexto = !verTexto; pintar(false); document.getElementById(t.id)?.focus(); });
      ver.append(t);
    }
    const der = el("div", { className: "der" });
    const ocupado = enviando || saliendo;
    const acciones: Record<string, () => void> = { atras: () => ir(i - 1), salir: () => salir(), siguiente: () => ir(i + 1), "sin-opcional": () => enviar("marcadas"), todo: () => enviar("todo"), aceptar: () => enviar("ninguna") };
    for (const bt of botonesDePie(pasos, i, marcas, ocupado)) { // c4: the buttons and when they are off are condiciones-logica.ts's, the headset reads the same
      // the two decisions: the same size and the same colour (AEPD: refusing is as easy as accepting)
      const b = accion(bt.texto, bt.prim && !bt.decision ? { tipo: "primario" } : {});
      if (bt.decision) b.classList.add("decision");
      b.id = `condiciones-${bt.id}`; b.disabled = bt.desactivado;
      b.addEventListener("click", acciones[bt.id]); der.append(b);
    }
    if (o.vr?.soportado() && !o.vr.activo()) { // c4: the page behind is inert, so the bar's button is out of reach: this one enters VR (the bubble comes with you)
      const v = accion(tx("Enter VR", "Entrar en VR")); v.id = "condiciones-vr"; v.disabled = ocupado; v.title = tx("You stay on this same step, with the boxes as you left them", "Sigues en este mismo paso, con las casillas como las dejaste");
      v.addEventListener("click", () => o.vr!.entrar()); der.prepend(v);
    }
    pie.append(ver, der);
    if (p.tipo === "capa" && p.exige && !puedeSeguir(p, marcas)) { const ayuda = el("span", { className: "solo-lector", textContent: tx("Tick the accept box to go on.", "Marca la casilla de aceptar para seguir.") }); ayuda.id = "condiciones-ayuda"; pie.append(ayuda); }
  }

  function pintar(enfocar: boolean): void {
    const p = pasos[i]; if (!p || !panel || !cuerpo) return;
    raiz!.dataset.paso = p.tipo === "datos" ? "datos" : "capa";
    cabecera(p);
    aviso = el("p", { className: "aviso" }); aviso.setAttribute("role", "alert"); textoAviso = ""; // empty = no room taken
    filas = el("div", { className: "filas" });
    cuerpo.append(aviso, filas);
    if (p.tipo === "capa") paginaDeCapa(p); else paginaDeDatos(p);
    cuerpo.scrollTop = 0;
    if (enfocar) panel.querySelector(".cuerpo")!.scrollTop = 0;
    pintarPie();
    if (enfocar) titulo?.focus({ preventScroll: true });
    avisarCambio();
  }

  const limpiarAviso = () => { if (aviso) aviso.textContent = ""; textoAviso = ""; };

  function ir(k: number): void {
    if (enviando || saliendo || k < 0 || k >= pasos.length || (k > i && !puedeSeguir(pasos[i], marcas))) return;
    i = k; pintar(true);
    const paso = pasos[i], quien = paso.tipo === "datos" ? tx("Your data", "Tus datos") : paso.tipo === "capa" ? paso.nombre : "";
    decir(tx(`Step ${i + 1} of ${pasos.length}: ${quien}.`, `Paso ${i + 1} de ${pasos.length}: ${quien}.`));
  }

  // ---------- accepting ----------
  function enviar(modo: "marcadas" | "todo" | "ninguna"): void {
    if (enviando || saliendo || !todoMarcado(pasos, marcas)) return;
    if (modo === "todo") for (const p of pasos) if (p.tipo === "datos") for (const x of p.permisos) marcas.datos.add(x.punto.id);
    const a = aceptacion(pasos, marcas, modo, conservados(capas, aceptado));
    if (!s.aceptar(a.versiones, a.datos)) { fallo(tx("I could not send your answer. Try again.", "No he podido enviar tu respuesta. Prueba otra vez.")); return; }
    enviando = true; pintarPie(); panel?.setAttribute("aria-busy", "true"); decir(tx("Sending your answer…", "Enviando tu respuesta…")); avisarCambio();
    espera = setTimeout(() => { if (enviando) fallo(tx("The server is not answering. Try again.", "El servidor no contesta. Prueba otra vez.")); }, o.esperaMs ?? ESPERA_RESPUESTA_MS);
  }
  function fallo(texto: string): void {
    enviando = false; if (espera) clearTimeout(espera); espera = null;
    panel?.removeAttribute("aria-busy");
    if (aviso) { aviso.textContent = texto; aviso.tabIndex = -1; aviso.focus(); }
    textoAviso = texto; pintarPie(); avisarCambio();
  }

  // ---------- leaving ----------
  function salir(sinCiudad = false): void { // `sinCiudad`: for tests and for worlds where the city is not reachable; the farewell page stays
    if (saliendo) return;
    if (o.enlazada) { retirar(); o.enlazada.alSalir(); return; } // the link: back to where the person came from, nothing is closed
    saliendo = true; avisarCambio();
    o.cerrarConexion?.(); // the server hears the goodbye: it never saw an acceptance
    const ciudad = sinCiudad ? null : o.ciudadUrl?.() ?? null;
    if (ciudad) { location.href = ciudad; return; }
    if (panel) {
      cab!.replaceChildren(etiqueta(tx("World", "Mundo")), encabezado(o.mundo() || tx("This world", "Este mundo")));
      cuerpo!.replaceChildren();
      const d = el("div", { className: "despedida" });
      titulo = el("h1", { className: "lb-titulo", textContent: tx("You left this world", "Has salido de este mundo") }); titulo.tabIndex = -1; titulo.id = "condiciones-titulo";
      const sub = parrafo(tx("You did not accept the rules. Close this tab or start over.", "No has aceptado las normas. Puedes cerrar esta pestaña o volver a empezar."));
      sub.id = "condiciones-sub"; sub.classList.add("sub"); d.append(titulo, sub);
      cuerpo!.append(d);
      pie!.replaceChildren();
      const der = el("div", { className: "der" });
      const boton = (texto: string, id: string, f: () => void) => { const x = accion(texto, { alPulsar: f }); x.id = id; return x; };
      if (history.length > 1) der.append(boton(tx("Go back", "Volver atrás"), "condiciones-volver", () => history.back())); // to wherever you came from (a link, the city); the page never throws you out by itself
      der.append(boton(tx("Start over", "Volver a empezar"), "condiciones-reiniciar", () => location.reload()));
      pie!.append(el("div", { className: "ver" }), der);
      titulo.focus(); decir(tx("You left this world.", "Has salido de este mundo."));
    }
  }

  // ---------- showing and bursting ----------
  function mostrar(m: CondicionesMensaje): void {
    capas = m.capas ?? []; aceptado = m.aceptado ?? null;
    const plan = planificar(capas, aceptado);
    if (!plan.length) { s.pedirCondiciones(); return; }
    pasos = plan; firma = huella(capas); verTexto = false;
    marcas = marcasVacias(); i = 0; enviando = saliendo = estallando = false; textoAbierto = !movil();
    if (!estilo) { estilo = el("style"); estilo.textContent = CSS; estilo.dataset.condiciones = "1"; }
    if (!estilo.isConnected) document.head.append(estilo);
    raiz = el("div"); raiz.id = "condiciones"; raiz.className = movil() ? "movil" : "";
    panel = el("section", { className: "cond-panel panel-j5" }); panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true");
    const interior = el("div", { className: "cuerpo" }); pie = el("footer", { className: "pie" });
    panel.append(el("header", {}, encabezado(tx("Entry and rules", "Entrada y normas"))), interior, pie);
    vestirMarco(panel, { marco: "suelta" });
    const paginas = dosPaginas(interior, "cond"); cab = paginas.izq; cuerpo = paginas.pag;
    anuncio = el("p", { className: "solo-lector" }); anuncio.setAttribute("role", "status"); anuncio.setAttribute("aria-live", "polite");
    raiz.append(panel, anuncio);
    // touches, drags and wheels belong to the bubble: never the walking stick nor the camera
    for (const t of ["pointerdown", "wheel", "touchstart"]) raiz.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    raiz.addEventListener("keydown", teclasDelPanel);
    raiz.addEventListener("contextmenu", (e) => e.preventDefault());
    devolver = document.activeElement;
    for (const hijo of [...document.body.children] as HTMLElement[]) if (hijo.id !== "avisos" && !hijo.hasAttribute("inert")) { hijo.setAttribute("inert", ""); inertes.push(hijo); }
    document.body.append(raiz);
    addEventListener("keydown", guardiaTeclas, true); addEventListener("keypress", guardiaTeclas, true);
    document.addEventListener("focusin", guardiaFoco);
    matchMedia("(max-width: 640px)").addEventListener?.("change", reajustar);
    pintar(true);
    decir(o.enlazada ? tx(`Rules of ${o.mundo() || "that world"}: ${pasos.length === 1 ? "one page" : `${pasos.length} steps`}. If you do not accept them you do not play there and you stay in this world.`, `Normas de ${o.mundo() || "ese mundo"}: ${pasos.length === 1 ? "una página" : `${pasos.length} pasos`}. Si no las aceptas no juegas allí y sigues en este mundo.`)
      : tx(`${vuelta() ? `${tituloCambios()}. ` : ""}Before you enter: ${pasos.length === 1 ? "one page" : `${pasos.length} steps`}. Until you accept the rules you are in a bubble: you can see the world, but you cannot move or talk.`, `${vuelta() ? `${tituloCambios()}. ` : ""}Antes de entrar: ${pasos.length === 1 ? "una página" : `${pasos.length} pasos`}. Hasta que aceptes las normas estás en una burbuja: ves el mundo, pero no puedes moverte ni hablar.`));
  }
  function reajustar(): void { if (raiz) raiz.classList.toggle("movil", movil() || !textoAbierto); }

  function retirar(): void {
    if (!raiz) return;
    removeEventListener("keydown", guardiaTeclas, true); removeEventListener("keypress", guardiaTeclas, true);
    document.removeEventListener("focusin", guardiaFoco);
    matchMedia("(max-width: 640px)").removeEventListener?.("change", reajustar);
    for (const x of inertes) x.removeAttribute("inert");
    inertes.length = 0;
    raiz.remove(); raiz = panel = titulo = cuerpo = filas = pie = cab = aviso = anuncio = null;
    estallando = false;
    if (devolver instanceof HTMLElement && devolver.isConnected) devolver.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.();
    devolver = null; avisarCambio();
  }

  /** The server let you through: the bubble bursts (a short animation) and the world is yours. */
  function estallar(): void {
    if (!raiz || estallando) return;
    if (espera) clearTimeout(espera); espera = null;
    if (o.enlazada) { enviando = false; retirar(); o.enlazada.alAbrirse(); return; } // the link: no world behind to give back, the page goes on
    estallando = true; enviando = false;
    const r = raiz; const quieta = matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel?.removeAttribute("aria-busy");
    decir(tx("You are in. You can move now.", "Has entrado. Ya puedes moverte."), true);
    for (const x of inertes) x.removeAttribute("inert"); // the world is already alive under the animation
    requestAnimationFrame(() => r.classList.add("estallando"));
    fin = setTimeout(() => { fin = null; if (raiz === r) retirar(); }, quieta ? 30 : DURACION_ESTALLIDO_MS + 60);
    avisarCambio();
  }

  // ---------- what the server says ----------
  function alMensaje(m: CondicionesMensaje | null): void {
    if (!m) return;
    if (!pideBurbuja(m)) { // gate off, or let through
      if (raiz && !estallando) { if (m.abierta) estallar(); else retirar(); }
      return;
    }
    if (saliendo) return;
    if (!m.capas) { if (!raiz) s.pedirCondiciones(); else if (enviando) fallo(tx("The server did not accept the rules. Read them again and accept once more.", "El servidor no ha dado por buenas las normas. Vuelve a leerlas y acepta otra vez.")), s.pedirCondiciones(); return; }
    const nueva = huella(m.capas);
    if (!raiz) { mostrar(m); return; }
    if (nueva !== firma) { // the text changed under the person's feet: start again with the new one, and say so
      const dicho = enviando; mostrar_de_nuevo(m); if (dicho) fallo(tx("The rules changed while you were reading. Read them again.", "Las normas han cambiado mientras leías. Vuelve a leerlas.")); return;
    }
    if (enviando) { fallo(tx("The server did not accept the rules. Read them again and accept once more.", "El servidor no ha dado por buenas las normas. Vuelve a leerlas y acepta otra vez.")); s.pedirCondiciones(); }
  }
  function mostrar_de_nuevo(m: CondicionesMensaje): void {
    capas = m.capas ?? []; aceptado = m.aceptado ?? null; pasos = planificar(capas, aceptado); firma = huella(capas); verTexto = false;
    marcas = marcasVacias(); i = 0; enviando = false; if (espera) clearTimeout(espera); espera = null; pintar(true);
  }

  s.onCondiciones = alMensaje;
  alMensaje(s.condiciones); // the offer may have arrived before this was mounted
  return {
    estado,
    /** the bubble is up and the world is closed to you (readAxes and the like ask this) */
    cerrada: (): boolean => !!raiz && !estallando,
    /** c4 and c5 subscribe: the panel changed (step, boxes, sending, bursting) */
    alCambiar: (f: () => void): void => { cambios.push(f); },
    ir, enviar, salir: (sinCiudad = false): void => salir(sinCiudad),
    marcarNorma: (capa: string, v: boolean): void => { marcas.normas[capa] = v; pintarPie(); avisarCambio(); },
    marcarDato: (id: string, v: boolean): void => { if (v) marcas.datos.add(id); else marcas.datos.delete(id); pintarPie(); avisarCambio(); },
    /** for tests of the page and for a future «change my mind» (c6): ask the server again and redraw */
    repetir: (): boolean => s.pedirCondiciones(),
    /** dardos enlazados (E2): this panel is done (the link's page closes it): take the panel away and stop listening to the session */
    soltar: (): void => { if (fin) { clearTimeout(fin); fin = null; } if (espera) { clearTimeout(espera); espera = null; } retirar(); if (s.onCondiciones === alMensaje) s.onCondiciones = null; },
  };
}

export type { CondicionesPunto };
