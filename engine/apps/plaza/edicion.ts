// M6 «Editar interfaz»: the person moves and hides the page's frames. The frames and their names are the table of densidad.ts;
// the layout (offsets + hidden ids, packages/client/src/disposicion.ts) is kept in this browser and applied with one <style>.
// It lands after the first frame: edicion-puerta.ts applies the layout before it and hands over its <style> (`inicio`).
// Not modal: the world stays visible and the frames stay where they are, with a dashed outline, a label and a small panel.
// Drag with the pointer (snaps to 10 px, stays on screen); with a frame selected the arrow keys move it (Shift = 50 px).
// A second block, «Windows» (A4), lists the floating windows (Phrases, People, You, Bag, Notices, Big map, Keys and help, Book, Settings,
// Conversation) with where each one's spot comes from (the engine's, the world's, yours: sitioEnEfecto) and two buttons: «Move» puts a
// silhouette of the window's real size on the screen (drag it, or arrow keys with Shift = 50 px; Enter or letting go keeps it as the player's
// spot, in fractions, `numinia.panel.<id>`; Esc cancels) and «Back» removes the player's spot. «Reset» removes every spot of the player.
// A third block (A5), only for whoever may fix the world's spots (puedeFijarMundo: the owner, the administrator): «Fix for this world» sends what
// they see (frame offsets, hidden frames, window spots, composed from the three layers: apps/plaza/fijar-mundo.ts) and «Remove the world's» sends an
// empty layer. The HUD frames compose the layers too: the player's offset wins over the world's, and a frame the world hides can be shown again by the
// player (`mostrado`). A layer that does not fit the wire's limit is refused saying what to trim; saving and a new layer arriving are announced.
import { RANGO, capa } from "./capas.ts";
import { MARCOS_PLAZA } from "../../packages/client/src/densidad.ts";
import { VENTANAS, ORIGEN_SITIO, tamanoSilueta, dentroDePantalla, pasoSilueta } from "../../packages/client/src/disposicion.ts";
import { leerDisposicion, marcosMovibles, ajustarPaso, acotar, cssDisposicion, disposicionVacia, componerDisposicion, ponerVisibilidad, PASO_DISPOSICION } from "../../packages/client/src/disposicion.ts";
import type { Disposicion } from "../../packages/client/src/disposicion.ts";
import { ANCHO_MIN_MARCOS } from "../../packages/client/src/densidad.ts";
import { icono } from "./iconos.ts";
import { boton as botonCasa } from "./piezas.ts";
import { colocarFichas, type FichaPlano } from "./edicion-plano.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { aFraccion, aPixeles, interfazSinNada, interfazVacia } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo, SitioPanel } from "../../packages/feature/src/sitios.ts";
import { alCambiarSitioJugador, guardarSitioJugador, quitarSitioJugador, quitarSitiosJugador, sitioDelJugador, sitioEnEfecto } from "./arrastrar.ts";
import { alCambiarCapaMundo, capaMundo, fijarMundo, puedeFijarMundo } from "./capa-mundo.ts";
import { CLAVE_DISPOSICION as CLAVE } from "./edicion-puerta.ts";
void import("./edicion-libro-estilo.ts").catch(() => null); // the bar's look
import { prepararFijado, queHaCambiado, textoExceso } from "./fijar-mundo.ts";

const MARCOS = marcosMovibles(MARCOS_PLAZA);
const IDS = MARCOS.map((m) => m.id);

/** `inicio`: what the façade already put on the page (its <style>) and the world's layer it started from. */
export function montarEdicion(autor: (() => Promise<void>) | undefined, inicio: { estilo: HTMLStyleElement; capa: InterfazMundo }) {
  let d: Disposicion = leerDisposicion((() => { try { return localStorage.getItem(CLAVE); } catch { return null; } })(), IDS, true);
  const html = document.documentElement;
  const { estilo } = inicio;
  // edit mode look: every movable frame gets a dashed amber outline and takes the pointer even if it normally ignores it
  const sel = MARCOS.map((m) => `html.editando-ui body ${m.selector}`).join(",");
  const modo = document.createElement("style"); modo.id = "edicion-modo";
  modo.textContent = `${sel}{outline:1.5px dashed var(--n-ambar);outline-offset:3px;cursor:move;pointer-events:auto !important;min-height:30px;touch-action:none;-webkit-user-select:none;user-select:none}\n`
    + MARCOS.map((m) => `html.editando-ui body ${m.selector}[data-marco-sel="1"]`).join(",") + `{outline-style:solid;outline-width:2px}`
    // the editor's own controls never get selected by a drag or a double press; its notes, window names and any field stay selectable
    + `\n#editar-ui :is(header,h3,button,label,input[type="checkbox"]),#editar-etiquetas,#editar-silueta{-webkit-user-select:none;user-select:none}`;
  document.head.appendChild(modo);
  const guardar = (): boolean => {
    try { if (disposicionVacia(d)) localStorage.removeItem(CLAVE); else localStorage.setItem(CLAVE, JSON.stringify(d)); return true; }
    catch { return false; } // In private mode the preview can outlive neither the page nor a reload.
  };
  /** The frames in effect: the player's layer over the world's over the engine's. */
  const compuesto = (): Disposicion => componerDisposicion(d, capaMundo(), IDS);
  const aplicar = () => { estilo.textContent = cssDisposicion(compuesto(), MARCOS_PLAZA); };
  aplicar();

  // ---- undo: one step per change (a drag, an arrow press, a switch, a window kept or returned, a reset) ----
  const pila: string[] = [];
  const foto = (): string => JSON.stringify({ d, s: VENTANAS.map((v) => [v.id, sitioDelJugador(v.id, { w: v.ancho, h: v.alto }, vista())]) });
  const recordar = (): void => { const f = foto(); if (pila[pila.length - 1] === f) return; pila.push(f); if (pila.length > 50) pila.shift(); pintaDeshacer(); };
  function volverA(f: string): void {
    const x = JSON.parse(f) as { d: Disposicion; s: [string, SitioPanel | null][] };
    d = x.d; guardar(); aplicar();
    const ahora = new Map((JSON.parse(foto()) as typeof x).s);
    for (const [id, s] of x.s) if (JSON.stringify(s) !== JSON.stringify(ahora.get(id))) { if (s) guardarSitioJugador(id, s); else quitarSitioJugador(id); }
  }
  // the bar that says what can be done and how to leave, shown while the editor is on the screen
  const barra = document.createElement("div"); barra.id = "editar-barra"; barra.hidden = true; barra.setAttribute("role", "toolbar"); ligar(barra, "aria-label", "Editing the interface", "Editando la interfaz");
  const dice = document.createElement("span"); ligar(dice, "textContent", "Edit interface: drag a block or use the arrows.", "Editar interfaz: arrastra un bloque o usa las flechas.");
  const botonBarra = (id: string, en: string, es: string, fn: () => void): HTMLButtonElement => {
    const b = botonCasa("", { alPulsar: fn }); b.id = id; ligar(b, "textContent", en, es); return b;
  };
  const bDeshacer = botonBarra("editar-deshacer", "Undo", "Deshacer", () => api.deshacer());
  const bHecho = botonBarra("editar-hecho", "Done", "Hecho", () => api.cerrar()); // i18n-ok: botonBarra binds both labels with ligar.
  bHecho.classList.add("lb-primario");
  barra.append(dice, bDeshacer, botonBarra("editar-restablecer", "Reset", "Restablecer", () => api.restablecer()), bHecho);
  document.body.append(barra);
  function pintaDeshacer(): void { bDeshacer.disabled = !pila.length; }
  pintaDeshacer();
  const propio = (t: EventTarget | null): boolean => panel.contains(t as Node) || barra.contains(t as Node) || !!silueta?.el.contains(t as Node) || !!document.getElementById("voz-qa")?.contains(t as Node);

  const elDe = (id: string) => { const m = MARCOS.find((x) => x.id === id); return m ? document.querySelector<HTMLElement>(m.selector) : null; };
  const rect = (id: string) => elDe(id)?.getBoundingClientRect() ?? null;

  let abierto = false, elegido: string | null = null;
  const vista = (): { w: number; h: number } => ({ w: innerWidth, h: innerHeight });
  /** What a window measures now: shown → as it is; built but closed → shown for an instant, unseen; not built → null (the table's size). */
  function medirVentana(id: string): { w: number; h: number } | null {
    const el = document.getElementById(id); if (!el) return null;
    if (el.getClientRects().length) { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }
    const antes = ["display", "visibility", "position", "inset", "transform", "margin"].map((k) => [k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)] as const);
    el.style.setProperty("display", "block", "important"); el.style.setProperty("visibility", "hidden", "important");
    const r = el.getBoundingClientRect();
    for (const [k, v, p] of antes) { if (v) el.style.setProperty(k, v, p); else el.style.removeProperty(k); }
    return { w: Math.round(r.width), h: Math.round(r.height) };
  }
  const nombreDe = (v: (typeof VENTANAS)[number]): string => tx(v.en, v.es);
  const aviso = document.createElement("p"); aviso.id = "editar-aviso"; aviso.className = "nota"; aviso.setAttribute("role", "status"); aviso.setAttribute("aria-live", "polite");
  let silueta: { id: string; el: HTMLElement; x: number; y: number; t: { w: number; h: number }; boton: HTMLElement | null; pid: number; dx: number; dy: number; movio: boolean } | null = null;
  const ponerSilueta = (x: number, y: number): void => {
    if (!silueta) return;
    const p = dentroDePantalla(x, y, silueta.t, vista()); silueta.x = p.x; silueta.y = p.y;
    silueta.el.style.left = `${p.x}px`; silueta.el.style.top = `${p.y}px`;
  };
  function quitarSilueta(devolverFoco: boolean): void {
    if (!silueta) return;
    const { el, boton } = silueta; silueta = null; el.remove();
    if (devolverFoco) boton?.focus({ preventScroll: true });
  }
  function empezarMover(id: string, boton: HTMLElement | null): void {
    const v = VENTANAS.find((x) => x.id === id); if (!v) return;
    quitarSilueta(false);
    const vp = vista(), t = tamanoSilueta(medirVentana(id), { w: v.ancho, h: v.alto }, vp);
    // it starts where the window is now: on screen if it is shown, else where its layers put it (the middle if none says anything)
    const el0 = document.getElementById(id), visible = !!el0 && el0.getClientRects().length > 0;
    let p: { x: number; y: number };
    if (visible) { const r = el0!.getBoundingClientRect(); p = dentroDePantalla(r.left, r.top, t, vp); }
    else p = aPixeles(sitioEnEfecto(sitioDelJugador(id, t, vp), capaMundo().paneles[id]).sitio ?? { fx: 0.5, fy: 0.5 }, t, vp);
    const el = document.createElement("div"); el.id = "editar-silueta"; el.tabIndex = 0; el.setAttribute("role", "group");
    el.setAttribute("aria-label", tx(`Moving ${v.en}. Arrow keys move it, Shift moves more, Enter keeps this spot, Esc cancels.`, `Moviendo ${v.es}. Las flechas lo mueven, Mayús mueve más, Intro guarda este sitio, Esc cancela.`));
    el.style.width = `${t.w}px`; el.style.height = `${t.h}px`;
    const rot = document.createElement("span"); rot.textContent = `${nombreDe(v)} · ${tx("Enter keeps it · Esc cancels", "Intro lo guarda · Esc cancela")}`; el.appendChild(rot);
    document.body.appendChild(el);
    silueta = { id, el, x: p.x, y: p.y, t, boton, pid: -1, dx: 0, dy: 0, movio: false }; ponerSilueta(p.x, p.y);
    el.addEventListener("pointerdown", (e) => {
      if (!silueta || e.button !== 0) return;
      silueta.pid = e.pointerId; silueta.dx = e.clientX - silueta.x; silueta.dy = e.clientY - silueta.y; silueta.movio = false;
      try { el.setPointerCapture(e.pointerId); } catch { /* an old browser: the drag follows while the pointer stays on it */ }
      e.preventDefault(); el.focus({ preventScroll: true });
    });
    el.addEventListener("pointermove", (e) => { if (silueta && e.pointerId === silueta.pid) { silueta.movio = true; ponerSilueta(e.clientX - silueta.dx, e.clientY - silueta.dy); } });
    const soltar = (e: PointerEvent): void => { if (silueta && e.pointerId === silueta.pid) { const hubo = silueta.movio; silueta.pid = -1; if (hubo) dejarSilueta(); } };
    el.addEventListener("pointerup", soltar); el.addEventListener("pointercancel", soltar);
    el.focus({ preventScroll: true });
    aviso.textContent = tx(`Moving ${v.en}: arrow keys or drag; Enter keeps the spot, Esc cancels.`, `Moviendo ${v.es}: flechas o arrastra; Intro guarda el sitio, Esc cancela.`);
  }
  /** Keeps the silhouette's spot as the player's (fractions of the room left around the window). */
  function dejarSilueta(): void {
    if (!silueta) return;
    const { id, x, y, t } = silueta, v = VENTANAS.find((q) => q.id === id)!;
    const boton = silueta.boton; quitarSilueta(false);
    recordar();
    guardarSitioJugador(id, aFraccion(x, y, t, vista()));
    aviso.textContent = tx(`${v.en}: your spot is kept.`, `${v.es}: tu sitio queda guardado.`);
    pintaVentanas(); (document.getElementById(`editar-mover-${id}`) ?? boton)?.focus({ preventScroll: true });
  }
  function pintaVentanas(): void {
    const ul = panel.querySelector<HTMLElement>("#editar-ventanas"); if (!ul) return;
    ul.replaceChildren();
    const vp = vista();
    for (const v of VENTANAS) {
      const li = document.createElement("li"); li.dataset.ventana = v.id;
      const jugador = sitioDelJugador(v.id, { w: v.ancho, h: v.alto }, vp);
      const origen = sitioEnEfecto(jugador, capaMundo().paneles[v.id]).capa;
      const texto = document.createElement("span"); texto.className = "v-texto";
      const nombre = document.createElement("strong"); nombre.textContent = nombreDe(v);
      const donde = document.createElement("small"); donde.className = "v-origen"; donde.dataset.origen = origen; donde.textContent = `${tx("Spot", "Sitio")}: ${tx(ORIGEN_SITIO[origen].en, ORIGEN_SITIO[origen].es)}`;
      texto.append(nombre, donde);
      const mover = botonCasa(tx("Move", "Mover")); mover.id = `editar-mover-${v.id}`;
      mover.setAttribute("aria-label", tx(`Move ${v.en}`, `Mover ${v.es}`));
      mover.addEventListener("click", () => empezarMover(v.id, mover));
      const volver = botonCasa(tx("Back", "Volver")); volver.id = `editar-volver-${v.id}`;
      volver.setAttribute("aria-label", tx(`${v.en}: back to its own spot`, `${v.es}: volver a su sitio`));
      if (!jugador) { volver.disabled = true; volver.title = tx("You have not moved it", "No la has movido"); }
      volver.addEventListener("click", () => {
        quitarSilueta(false); recordar(); quitarSitioJugador(v.id);
        const vuelta = ORIGEN_SITIO[sitioEnEfecto(null, capaMundo().paneles[v.id]).capa];
        aviso.textContent = tx(`${v.en}: back to its own spot (${vuelta.en}).`, `${v.es}: vuelve a su sitio (${vuelta.es}).`);
        pintaVentanas(); document.getElementById(`editar-mover-${v.id}`)?.focus({ preventScroll: true });
      });
      li.append(texto, mover, volver); ul.appendChild(li);
    }
  }
  // ---- the owner's block (A5) ----
  /** What this save is waiting to see come back from the server (the page applies the world's layer only when the server says it). */
  let pendiente: "fijar" | "quitar" | null = null, pendienteTimer = 0;
  const esperar = (que: "fijar" | "quitar"): void => { pendiente = que; clearTimeout(pendienteTimer); pendienteTimer = window.setTimeout(() => { if (!pendiente) return; pendiente = null; aviso.textContent = tx("The world did not change: it already had these spots, or the server refused (its notice says why).", "El mundo no ha cambiado: ya tenía estos sitios, o el servidor lo ha rechazado (su aviso dice por qué)."); }, 6000); };
  function fijar(): void {
    const mundo = capaMundo(), ventanas: Record<string, SitioPanel | null> = {}, vp = vista();
    for (const v of VENTANAS) ventanas[v.id] = sitioEnEfecto(sitioDelJugador(v.id, { w: v.ancho, h: v.alto }, vp), mundo.paneles[v.id]).sitio;
    const r = prepararFijado({ compuesto: compuesto(), idsMarcos: IDS, idsVentanas: VENTANAS.map((v) => v.id), ventanas, mundo });
    if (!r.ok) {
      aviso.textContent = r.motivo === "grande" ? textoExceso(r.medida!, tx)
        : r.motivo === "nada" ? tx("Nothing to fix: everything is at the engine's spot. Move a frame or a window first.", "Nada que fijar: todo está en el sitio del motor. Mueve antes un marco o una ventana.")
        : `${tx("Not fixed", "No se ha fijado")}: ${r.why ?? ""}`;
      return;
    }
    const res = fijarMundo(r.capa);
    if (!res.ok) { aviso.textContent = `${tx("Not fixed", "No se ha fijado")}: ${res.why}`; return; }
    esperar("fijar"); aviso.textContent = tx("Sent: waiting for the world to save it…", "Enviado: esperando a que el mundo lo guarde…");
  }
  function quitarDelMundo(): void {
    const res = fijarMundo(interfazVacia());
    if (!res.ok) { aviso.textContent = `${tx("Not removed", "No se ha quitado")}: ${res.why}`; return; }
    esperar("quitar"); aviso.textContent = tx("Sent: waiting for the world to drop its spots…", "Enviado: esperando a que el mundo quite sus sitios…");
  }
  function pintaMundo(): void {
    const sec = panel.querySelector<HTMLElement>("#editar-mundo"); if (!sec) return;
    const m = capaMundo(), ahora = !interfazSinNada(m);
    sec.querySelector<HTMLElement>("#editar-mundo-estado")!.textContent = ahora
      ? tx(`This world fixes ${Object.keys(m.marcos).length} frames, ${m.ocultos.length} hidden and ${Object.keys(m.paneles).length} windows.`, `Este mundo fija ${Object.keys(m.marcos).length} marcos, ${m.ocultos.length} ocultos y ${Object.keys(m.paneles).length} ventanas.`)
      : tx("This world fixes nothing: everybody starts from the engine's spots.", "Este mundo no fija nada: todos parten de los sitios del motor.");
    const q = sec.querySelector<HTMLButtonElement>("#editar-quitar-mundo")!;
    q.disabled = !ahora; q.title = ahora ? "" : tx("The world has no spots to remove", "El mundo no tiene sitios que quitar");
  }
  /** The owner's block exists only for whoever the server lets fix the world (checked again every time the panel opens). */
  function bloqueMundo(): HTMLElement | null {
    if (!puedeFijarMundo()) return null;
    const sec = document.createElement("div"); sec.id = "editar-mundo";
    const h = document.createElement("h3"); h.textContent = tx("For this world", "Para este mundo");
    const nota = document.createElement("p"); nota.className = "nota";
    nota.textContent = tx("Set block visibility and the position of blocks and windows for everyone. Each player can still move their own.", "Elige qué bloques se ven y dónde aparecen los bloques y las ventanas para todos. Cada jugador puede mover los suyos.");
    const estado = document.createElement("small"); estado.id = "editar-mundo-estado"; estado.className = "v-origen";
    const fila = document.createElement("div"); fila.className = "pie";
    const f = botonCasa(tx("Fix for this world", "Fijar para este mundo"), { alPulsar: fijar }); f.id = "editar-fijar";
    const q = botonCasa(tx("Remove the world's", "Quitar el del mundo"), { alPulsar: quitarDelMundo }); q.id = "editar-quitar-mundo";
    fila.append(f, q); sec.append(h, nota, estado, fila);
    return sec;
  }
  /** Checkbox state of the frames list: visible = not hidden in the composed layout; says when the world is the one hiding it. */
  function pintaMarcos(): void {
    const ocultos = compuesto().oculto;
    for (const m of MARCOS) {
      const c = panel.querySelector<HTMLInputElement>(`#ed-${CSS.escape(m.id)}`); if (!c) continue;
      c.checked = !ocultos.includes(m.id);
      const l = c.nextElementSibling as HTMLElement | null;
      const delMundo = !c.checked && capaMundo().ocultos.includes(m.id) && !d.oculto.includes(m.id);
      if (l) l.textContent = m.nombre.replace(/ \(.*/, "") + (delMundo ? ` · ${tx("hidden by the world", "oculto por el mundo")}` : "");
    }
  }
  // the world's layer arrived (join, a save by anybody): the frames take it at once; the person is told what happened. Whoever is not editing hears it from
  // the world piece's own announcement («The world's screen spots changed» / «Los sitios de las pantallas del mundo cambiaron», every page, screen and voice); here it is said in the panel (a live region).
  let capaVista: InterfazMundo = inicio.capa;
  const alCapa = (c: InterfazMundo): void => {
    aplicar(); if (abierto) { pintaMarcos(); pintaMundo(); }
    const cambio = queHaCambiado(capaVista, c); capaVista = JSON.parse(JSON.stringify(c)) as InterfazMundo;
    if (cambio === "igual") return;
    if (pendiente) { // the echo of this person's own save
      const fue = pendiente; pendiente = null; clearTimeout(pendienteTimer);
      if (fue === "fijar") { d = { mov: {}, oculto: [] }; guardar(); aplicar(); quitarSitiosJugador(VENTANAS.map((v) => v.id)); if (abierto) pintaMarcos(); } // the world now carries exactly what they saw: their own layer would only hide later changes
      aviso.textContent = fue === "fijar" ? tx("Saved for this world: everyone sees these spots (yours now are the world's).", "Guardado para este mundo: todos verán estos sitios (los tuyos ya son los del mundo).") : tx("The world's spots are removed: the engine's come back (yours stay).", "Quitados los sitios del mundo: vuelven los del motor (los tuyos se quedan).");
      return;
    }
    aviso.textContent = cambio === "quitada" ? tx("The world's owner removed this world's screen spots.", "El dueño del mundo ha quitado los sitios de las pantallas.")
      : cambio === "nueva" ? tx("This world has its own screen spots now.", "Este mundo tiene ahora sus propios sitios de pantallas.")
      : tx("The world's owner changed this world's screen spots.", "El dueño del mundo ha cambiado los sitios de las pantallas.");
  };
  alCambiarCapaMundo(alCapa);
  const panel = document.createElement("section"); panel.id = "editar-ui"; panel.hidden = true; ligar(panel, "aria-label", "Edit interface", "Editar interfaz");
  const etiquetas = document.createElement("div"); etiquetas.id = "editar-etiquetas"; etiquetas.setAttribute("aria-hidden", "true"); etiquetas.hidden = true;
  document.body.append(etiquetas, panel);

  function pintaEtiquetas(): void {
    if (!abierto) return;
    const fichas: FichaPlano[] = [];
    for (const m of MARCOS) {
      const r = rect(m.id); if (!r || r.width < 4 || r.height < 4) continue;
      const s = document.createElement("span"); s.textContent = m.nombre.split(/[:(]/)[0].trim();
      fichas.push({ boton: s, caja: r });
    }
    etiquetas.replaceChildren(...fichas.map((f) => f.boton));
    colocarFichas(etiquetas, fichas, [panel, barra]);
  }
  function pintaPanel(): void {
    panel.replaceChildren();
    const cab = document.createElement("header"); cab.innerHTML = `${icono("gear", 18)}<h2>${tx("Edit interface", "Editar interfaz")}</h2>`; // constants only
    const ayuda = document.createElement("p"); ayuda.className = "nota";
    ayuda.textContent = tx("Check the blocks you want to see. Shift + arrows moves them further. Esc finishes.", "Marca los bloques que quieras ver. Mayús y flechas los mueven más. Esc termina.");
    const ul = document.createElement("ul");
    for (const m of MARCOS) {
      const li = document.createElement("li"), id = `ed-${m.id}`;
      const c = document.createElement("input"); c.type = "checkbox"; c.id = id; c.checked = !compuesto().oculto.includes(m.id);
      c.addEventListener("change", () => { recordar(); d = ponerVisibilidad(d, m.id, c.checked, capaMundo().ocultos.includes(m.id)); guardar(); aplicar(); pintaMarcos(); pintaEtiquetas(); });
      c.addEventListener("focus", () => elegir(m.id));
      const l = document.createElement("label"); l.htmlFor = id; l.textContent = m.nombre.replace(/ \(.*/, "");
      li.append(c, l); ul.appendChild(li);
    }
    const hv = document.createElement("h3"); hv.textContent = tx("Windows", "Ventanas");
    const ayudaV = document.createElement("p"); ayudaV.className = "nota";
    ayudaV.textContent = tx("Choose Move, then drag or use the arrows and press Enter. Back restores the original position.", "Pulsa «Mover». Arrastra o usa las flechas e Intro. «Volver» recupera la posición inicial.");
    const ulV = document.createElement("ul"); ulV.id = "editar-ventanas";
    const mundo = bloqueMundo();
    panel.append(cab);
    if (autor) {
      const modo = botonCasa(tx("Default design", "Diseño predeterminado")); modo.id = "autor-abrir";
      cab.querySelector("h2")!.textContent = tx("My layout", "Mi disposición");
      modo.onclick = () => { api.cerrar(); void autor().catch(() => {
        api.abrir(); aviso.textContent = tx("Cannot load the designer. Try again.", "No se pudo abrir el diseñador. Vuelve a intentarlo.");
      }); };
      panel.append(modo);
    }
    panel.append(ayuda, ul, hv, ayudaV, ulV, ...(mundo ? [mundo] : []), aviso);
    pintaVentanas(); pintaMarcos(); pintaMundo();
  }
  function mover(id: string, dx: number, dy: number, base?: [number, number], r0?: DOMRect): void {
    const r = r0 ?? rect(id); if (!r) return;
    const [bx, by] = base ?? compuesto().mov[id] ?? [0, 0]; // from where the frame is NOW (the world's offset if the player has none)
    const nx = bx + acotar(dx, r.left, r.width, innerWidth), ny = by + acotar(dy, r.top, r.height, innerHeight);
    const mov = { ...d.mov }; const v: [number, number] = [ajustarPaso(nx), ajustarPaso(ny)];
    if (v[0] === 0 && v[1] === 0 && !capaMundo().marcos[id]) delete mov[id]; else mov[id] = v; // [0, 0] against a world's offset = «at the engine's spot»: it is kept
    d = { ...d, mov }; aplicar();
  }
  const marcoEn = (t: EventTarget | null): string | null => {
    const el = t as HTMLElement | null; if (!el?.closest) return null;
    let mejor: { id: string; area: number } | null = null;
    for (const m of MARCOS) { const e = el.closest(m.selector) as HTMLElement | null; if (!e) continue; const r = e.getBoundingClientRect(), a = r.width * r.height; if (!mejor || a < mejor.area) mejor = { id: m.id, area: a }; }
    return mejor?.id ?? null;
  };
  function elegir(id: string | null): void {
    if (elegido) elDe(elegido)?.removeAttribute("data-marco-sel");
    elegido = id; if (id) elDe(id)?.setAttribute("data-marco-sel", "1");
  }
  let arrastre: { id: string; x: number; y: number; base: [number, number]; r0: DOMRect; movido?: boolean } | null = null;
  const alBajar = (e: PointerEvent) => {
    if (!abierto || propio(e.target)) return; // the panel, the bar and the silhouette take their own pointer
    const id = marcoEn(e.target); e.stopPropagation(); e.preventDefault(); // editing never moves the avatar or starts the joystick
    if (!id) { elegir(null); return; }
    const r0 = rect(id); if (!r0) return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // the arrows move the chosen frame, not whatever button had the focus
    elegir(id); arrastre = { id, x: e.clientX, y: e.clientY, base: compuesto().mov[id] ?? [0, 0], r0 };
  };
  // a drag ends in a click on the frame (the minimap would open the big map, a button would act): while editing, frames only move
  const alClicar = (e: MouseEvent) => { if (abierto && !propio(e.target)) { e.stopPropagation(); e.preventDefault(); } };
  const alMover = (e: PointerEvent) => { if (arrastre) { if (!arrastre.movido) { arrastre.movido = true; recordar(); } mover(arrastre.id, e.clientX - arrastre.x, e.clientY - arrastre.y, arrastre.base, arrastre.r0); pintaEtiquetas(); } };
  const alSoltar = () => { if (arrastre) { arrastre = null; guardar(); pintaEtiquetas(); } };
  capa({ id: "editar-ui", rango: RANGO.panel + 1, abierta: () => abierto, el: () => panel, cerrar: () => { if (silueta) { const v = VENTANAS.find((q) => q.id === silueta!.id)!; quitarSilueta(true); aviso.textContent = tx(`${v.en}: move cancelled.`, `${v.es}: movimiento cancelado.`); } else api.cerrar(); } });
  const alTeclear = (e: KeyboardEvent) => {
    if (!abierto) return;
    if (e.key === "Tab") {
      const controles = [barra, panel].flatMap((n) => [...n.querySelectorAll<HTMLElement>("button:enabled,input:enabled")]).filter((n) => n.getClientRects().length);
      const i = controles.indexOf(document.activeElement as HTMLElement);
      e.preventDefault(); e.stopPropagation();
      const siguiente = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + controles.length) % controles.length;
      (silueta?.el ?? controles[siguiente])?.focus();
      return;
    }
    // Keep game shortcuts and button activations local. The layer manager owns dismissal.
    if ((e.key.length === 1 || e.key === "Enter") && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation();
    if (silueta && e.target === silueta.el) { // the silhouette has the focus: arrows move it, Enter keeps its spot
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); dejarSilueta(); return; }
      const p = pasoSilueta(silueta, e.key, e.shiftKey, silueta.t, vista());
      if (p) { e.preventDefault(); e.stopPropagation(); ponerSilueta(p.x, p.y); return; }
    }
    const t = e.target as HTMLElement | null;
    const paso = e.shiftKey ? 5 * PASO_DISPOSICION : PASO_DISPOSICION;
    const v: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] };
    if (elegido && v[e.key] && (!propio(t) || t instanceof HTMLInputElement && t.type === "checkbox")) { e.preventDefault(); e.stopPropagation(); recordar(); mover(elegido, v[e.key][0], v[e.key][1]); guardar(); pintaEtiquetas(); }
  };
  const alRedimensionar = () => { if (abierto) { if (innerWidth < ANCHO_MIN_MARCOS) api.cerrar(); else { if (silueta) ponerSilueta(silueta.x, silueta.y); pintaEtiquetas(); pintaVentanas(); } } };
  let sueltaSitios: Array<() => void> = [];

  const api = {
    /** The frames sit by the table only from ANCHO_MIN_MARCOS px up: on a phone there is nothing to move. */
    get disponible(): boolean { return innerWidth >= ANCHO_MIN_MARCOS; },
    get abierto(): boolean { return abierto; },
    /** The player's own layer (what is kept on this device). */
    layout: (): Disposicion => ({ mov: { ...d.mov }, oculto: [...d.oculto], ...(d.mostrado?.length ? { mostrado: [...d.mostrado] } : {}) }),
    /** The frames in effect: the player's layer over the world's over the engine's. */
    compuesto,
    abrir(): boolean {
      if (abierto || !api.disponible) return abierto;
      abierto = true; html.classList.add("editando-ui"); getSelection()?.removeAllRanges(); // words left selected would look picked
      pintaPanel(); panel.hidden = false; panel.scrollTop = 0; etiquetas.hidden = false; barra.hidden = false; pila.length = 0; pintaDeshacer();
      document.addEventListener("pointerdown", alBajar, true); document.addEventListener("pointermove", alMover, true); document.addEventListener("pointerup", alSoltar, true); document.addEventListener("pointercancel", alSoltar, true);
      document.addEventListener("keydown", alTeclear, true); document.addEventListener("click", alClicar, true); addEventListener("resize", alRedimensionar);
      requestAnimationFrame(pintaEtiquetas);
      sueltaSitios = [alCambiarSitioJugador(pintaVentanas), alCambiarCapaMundo(pintaVentanas)]; // a spot changed by a drag of the window itself, or the world's layer arriving
      bHecho.focus({ preventScroll: true });
      return true;
    },
    cerrar(): void {
      if (!abierto) return;
      abierto = false; arrastre = null; quitarSilueta(false); for (const f of sueltaSitios) f(); sueltaSitios = []; elegir(null); html.classList.remove("editando-ui"); panel.hidden = true; etiquetas.hidden = true; barra.hidden = true; guardar();
      document.removeEventListener("pointerdown", alBajar, true); document.removeEventListener("pointermove", alMover, true); document.removeEventListener("pointerup", alSoltar, true); document.removeEventListener("pointercancel", alSoltar, true);
      document.removeEventListener("keydown", alTeclear, true); document.removeEventListener("click", alClicar, true); removeEventListener("resize", alRedimensionar);
      if (document.activeElement === document.body || propio(document.activeElement)) document.getElementById("misiones")?.focus({ preventScroll: true });
    },
    /** Back one step. */
    deshacer(): void { const f = pila.pop(); if (f === undefined) return; quitarSilueta(false); volverA(f); aviso.textContent = tx("Undone.", "Deshecho."); pintaDeshacer(); if (abierto) { pintaMarcos(); pintaVentanas(); requestAnimationFrame(pintaEtiquetas); } },
    /** The movable blocks as they are now on this screen, for the book's page (edicion-libro.ts). `caja` is null when one is not on screen. */
    bloques(): { id: string; nombre: string; caja: DOMRect | null; visible: boolean }[] {
      const ocultos = compuesto().oculto;
      return MARCOS.map((m) => { const r = rect(m.id); return { id: m.id, nombre: m.nombre.replace(/ \(.*/, ""), caja: r && r.width >= 4 && r.height >= 4 ? r : null, visible: !ocultos.includes(m.id) }; });
    },
    /** Preview only: even a reload before Apply must leave the saved layout and unrelated windows alone. */
    empujar: (id: string, dx: number, dy: number): void => mover(id, dx, dy),
    mostrar(id: string, si: boolean): void { d = ponerVisibilidad(d, id, si, capaMundo().ocultos.includes(id)); aplicar(); },
    deSerie(id: string): void { const mov = { ...d.mov }; delete mov[id]; d = { ...d, mov }; aplicar(); },
    aplicarPlano: guardar,
    descartarPlano(antes: Disposicion): void { d = antes; aplicar(); },
    restablecer(): void { recordar(); quitarSilueta(false); d = { mov: {}, oculto: [] }; guardar(); aplicar(); quitarSitiosJugador(VENTANAS.map((v) => v.id)); aviso.textContent = tx("Everything is back to its own spot.", "Todo vuelve a su sitio."); if (abierto) { pintaPanel(); pintaDeshacer(); requestAnimationFrame(pintaEtiquetas); document.getElementById("editar-restablecer")?.focus({ preventScroll: true }); } },
  };
  alCapa(capaMundo()); // what the world fixed while this chunk was on its way
  return api;
}
