// U24: the phone layout, drawn. While you play there are six controls: the joystick (left third), look (a drag on the
// rest), ONE big contextual action, «…», ⚙ + map (top right), the chat. This module only builds what the page does not
// already have (the big action, «…», the chat's three states, the map's «Misiones» tab, the long-press sheet, a ghost
// joystick) and tells the CSS (apps/plaza/movil.css, scoped to html[data-aparato^="movil"]) what state the screen is in
// through classes on <body>: con-panel, hablando, chat-abierto, pescando. Loaded only by a phone profile (main.ts);
// the rules (verbs, glyphs, chat states, long press) are pure and tested: packages/client/src/movil.ts.
import "./movil.css"; // U24: every rule is scoped to html[data-aparato^="movil"]
import { icono } from "./iconos.ts";
import { boton } from "./piezas.ts";
import { capa, RANGO } from "./capas.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { iconoDe, nombreDe } from "../../packages/render/src/menu-secciones.ts"; // v2 paridad: the same names and icons as the bar and the VR menu
import { perfil } from "./perfil-aparato.ts";
import { montarVueloToque } from "./vuelo-toque-ui.ts"; // MOV1: «Volar» / «Subir» / «Bajar» / «Aterrizar»
import type { MandosDeVuelo } from "./vuelo-toque-ui.ts";
import { accionesVisibles, rotuloMas } from "./interfaz-mundo.ts"; // P7: a world may hide the gestures (P15: and Recoger / Soltar)
import type { Ocultable } from "./interfaz-mundo.ts";
import { anunciar } from "./paneles.ts";
import { ICONO_IMPULSO, ICONO_VOLTERETA, PULSACION_LARGA_MS, PULSACION_LARGA_TOLERANCIA, ZONA_SEGURA_SIMULADA, elegirAccion, promptVisible, entradasDelMenu, esPulsacionLarga, siguienteChat, tocarPastilla, ultimaLinea } from "../../packages/client/src/movil.ts";
import type { Contexto, EstadoChat, Entrada } from "../../packages/client/src/movil.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden

type Accion = { id: string; label: string; describe?: string; feature?: string; run(): void };
type Cerca = { feature: string; key: string; prompt: string } | null;
type Opciones = {
  interaccion: { actual(): Cerca; usar(): unknown; mirar(): void };
  acciones: readonly Accion[];
  /** P7/P15: the buttons the world took off the screen (ficha.json → interfaz.ocultar): «…» does not offer them nor name them. Asked each time the menu opens. */
  ocultos?: () => ReadonlySet<Ocultable>;
  saltar: () => void;
  /** Low crawl: an entry of «…» (never a button on screen) that says what pressing it does. */
  reptar?: { etiqueta(): string; alternar(): void };
  /** MOV1: the flight buttons (shown only where this person may fly); none = a page without flight. */
  vuelo?: MandosDeVuelo;
  cajaChat: { cerrar(): void };
  mapa: { abrir(): void; cerrar(): void; abierto(): boolean };
  misiones: { dialogo(): unknown; alCambiar(fn: (q: string) => void): unknown };
  pesca: { estado: unknown };
  /** U22: «Nombres» lives in «…» on a phone (a tap shows every name for a few seconds). */
  nombres?: { unRato(): void };
  /** A phone profile forced on a desktop reports no notch or home bar: draw the zones a phone would have. */
  simulada: boolean;
  /** Report a chat line (who, what). Returns false when nothing receives it yet. */
  denunciar?: (l: { quien: string; texto: string }) => boolean;
};

/** The chat names your own lines «You» / «Tú» (chat.ts); either one is yours. */
const esTuyo = (t: string): boolean => /^(Tú|You)/.test(t);
const el = <T extends HTMLElement>(tag: string, o: { id?: string; clase?: string; texto?: string; html?: string; etiqueta?: string } = {}): T => {
  const e = document.createElement(tag) as T;
  if (o.id) e.id = o.id;
  if (o.clase) e.className = o.clase;
  if (o.texto) e.textContent = o.texto;
  if (o.html) e.innerHTML = o.html;
  if (o.etiqueta) e.setAttribute("aria-label", o.etiqueta);
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
};
const SIN_OCULTOS: ReadonlySet<Ocultable> = new Set();
const porId = (id: string) => document.getElementById(id);
const vibrar = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* not everywhere */ } };

export function montarMovil(o: Opciones): void {
  const html = document.documentElement, body = document.body, clase = perfil().clase;
  if (clase !== "movil-vertical" && clase !== "movil-horizontal") return;
  html.classList.add("movil-hud");
  if (/[?&](depura|debug)\b/.test(location.search)) html.classList.add("depura"); // the debug corner is for whoever asks (?depura / ?debug)
  if (o.simulada) { const z = ZONA_SEGURA_SIMULADA[clase]; for (const [k, v] of Object.entries(z)) html.style.setProperty(`--zs-${k}`, `${v}px`); }

  // ---- U26 (for the HUD only): a visible and a short buzzing response to every press ----
  const pulsado = (e: Event, on: boolean) => { const t = (e.target as Element | null)?.closest?.(".tocable, #accion, #mas, #chat-pill, #menu-abrir, #minimapa-abrir"); if (t) t.classList.toggle("pulsado", on); };
  addEventListener("pointerdown", (e) => { pulsado(e, true); const t = (e.target as Element | null)?.closest?.("#accion, #impulso-toque, #voltereta-toque, #mas, #mas-menu button, #misiones"); if (t) vibrar(); }, true);
  for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => document.querySelectorAll(".pulsado").forEach((x) => x.classList.remove("pulsado")), true);
  const noJoystick = (e: Element) => e.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // a tap on a control is not a joystick touch

  // Keep the actual Book button in the toolbar alongside the backpack. CSS anchors both
  // near the thumb without duplicating their listeners, permissions or return focus.
  const libro = porId("misiones"), barra = porId("barra-arriba");
  if (libro && barra) { libro.classList.add("tocable"); barra.append(libro); }

  // ---- 1 · the ONE big action ----
  const accion = el<HTMLButtonElement>("button", { id: "accion", clase: "tocable" });
  const accionIc = el("span", { clase: "ic-accion" }), accionLbl = el("span", { clase: "lbl" });
  accion.append(accionIc, accionLbl);
  body.appendChild(accion); noJoystick(accion);
  let ctx: Contexto | null = null, firmaAccion = "";
  const pescando = () => { const e = typeof o.pesca.estado === "function" ? (o.pesca.estado as () => { fase?: string })() : (o.pesca.estado as { fase?: string }); return !!e && e.fase !== undefined && e.fase !== "nada"; };
  const refrescarAccion = () => {
    ctx = elegirAccion({ cerca: o.interaccion.actual(), pescando: pescando(), ocupado: !!o.misiones.dialogo() });
    const f = ctx ? `${ctx.verbo}|${ctx.icono}` : "";
    if (f === firmaAccion) return;
    firmaAccion = f;
    accion.hidden = !ctx;
    if (!ctx) return;
    accionIc.innerHTML = icono(ctx.icono, 32); accionLbl.textContent = ctx.verbo;
    accion.setAttribute("aria-label", ctx.tipo === "saltar" ? tx("Jump", "Saltar") : `${ctx.verbo}: ${promptVisible(o.interaccion.actual()?.prompt ?? "")}`);
    accion.dataset.tipo = ctx.tipo;
  };
  // «Saltar» fires on pointerdown: with a finger already on the stick the browser may never send the click (measured:
  // pointerdown arrives, click does not, so the jump was lost while walking). The click that follows a touch is ignored;
  // a click with no touch before it (a screen reader, the keyboard) still jumps.
  let saltoPorToque = false;
  accion.addEventListener("pointerdown", () => { if (ctx?.tipo !== "saltar") return; saltoPorToque = true; o.saltar(); });
  accion.addEventListener("click", (e) => {
    if (!ctx) return;
    // A previous second finger may never have produced a click. Keyboard activation still counts.
    if (ctx.tipo === "saltar") { if (!saltoPorToque || e.detail === 0) o.saltar(); saltoPorToque = false; } else o.interaccion.usar();
    accion.blur();
  });
  o.misiones.alCambiar(() => { o.interaccion.mirar(); refrescarAccion(); });
  cadaVisible(refrescarAccion, 150);
  refrescarAccion();

  // ---- 2 · «…» : Saltar, Saludar, Bailar and, behind «más», the rest of what the icon bar held ----
  const mas = el<HTMLButtonElement>("button", { id: "mas", clase: "tocable", html: icono("dots-three", 26), etiqueta: rotuloMas(o.ocultos?.() ?? SIN_OCULTOS) });
  mas.setAttribute("aria-expanded", "false"); mas.setAttribute("aria-haspopup", "menu");
  // The dash, one tap from the thumb (above «Saltar»): a world that has the action shows it, one that hides it or lacks it does not. Same
  // rule as «Saltar»: it fires on pointerdown, because with a finger on the stick the click may never come.
  const impulso = el<HTMLButtonElement>("button", { id: "impulso-toque", clase: "tocable", html: icono(ICONO_IMPULSO, 26) }); // its own glyph: «lightning» is the wiring's
  const impulsoTxt = el("span", { clase: "lbl" }); impulso.append(impulsoTxt); impulso.hidden = true;
  body.appendChild(impulso); noJoystick(impulso);
  const accionImpulso = () => accionesVisibles(o.acciones, o.ocultos?.() ?? SIN_OCULTOS).find((a) => a.id === "impulso");
  let porToqueImpulso = false;
  const pintarImpulso = () => { const a = accionImpulso(); impulso.hidden = !a; if (a && impulsoTxt.textContent !== a.label) { impulsoTxt.textContent = a.label; impulso.setAttribute("aria-label", a.label); } };
  impulso.addEventListener("pointerdown", () => { const a = accionImpulso(); if (!a) return; porToqueImpulso = true; a.run(); });
  impulso.addEventListener("click", (e) => { if (!porToqueImpulso || e.detail === 0) accionImpulso()?.run(); porToqueImpulso = false; impulso.blur(); });
  cadaVisible(pintarImpulso, 500); pintarImpulso();
  if (o.vuelo) montarVueloToque(body, o.vuelo, vibrar);
  // DSH2: the roll, one tap above the dash (same rule: pointerdown, the click only without a touch before it). Shown only where the world has the piece on
  // (the action is `disponible` then; `accionesVisibles` drops the rest).
  const voltereta = el<HTMLButtonElement>("button", { id: "voltereta-toque", clase: "tocable", html: icono(ICONO_VOLTERETA, 26) });
  const volteretaTxt = el("span", { clase: "lbl" }); voltereta.append(volteretaTxt); voltereta.hidden = true;
  body.appendChild(voltereta); noJoystick(voltereta);
  const accionVoltereta = () => accionesVisibles(o.acciones, o.ocultos?.() ?? SIN_OCULTOS).find((a) => a.id === "voltereta");
  let porToqueVoltereta = false;
  const pintarVoltereta = () => { const a = accionVoltereta(); voltereta.hidden = !a; if (a && volteretaTxt.textContent !== a.label) { volteretaTxt.textContent = a.label; voltereta.setAttribute("aria-label", a.label); } };
  voltereta.addEventListener("pointerdown", () => { const a = accionVoltereta(); if (!a) return; porToqueVoltereta = true; a.run(); });
  voltereta.addEventListener("click", (e) => { if (!porToqueVoltereta || e.detail === 0) accionVoltereta()?.run(); porToqueVoltereta = false; voltereta.blur(); });
  cadaVisible(pintarVoltereta, 500); pintarVoltereta();
  const menu = el("div", { id: "mas-menu" }); menu.setAttribute("role", "menu"); menu.hidden = true;
  mas.setAttribute("aria-controls", menu.id); menu.setAttribute("aria-labelledby", mas.id);
  body.append(mas, menu); noJoystick(mas); noJoystick(menu);
  let ampliado = false, tMenu = 0;
  const botonDe = (id: string): HTMLElement | null => { const e = porId(id); return e && !e.hidden && !e.hasAttribute("data-oculto") ? e : null; };
  const extras = (): (Entrada & { clic: () => void })[] => {
    const f: (Entrada & { clic: () => void })[] = [];
    // [the page's button, its section in the one list (packages/render/src/menu-secciones.ts)]
    // no «Construir» here: a phone walks and talks; building lives on a desktop and in VR (2026-10-22)
    for (const [id, sec] of [["microfono", "micro"], ["gente-abrir", "gente"], ["inventario-abrir", "bolsa"], ["foto-abrir", "foto"], ["pantalla", "pantalla"], ["ar", "ar"], ["vr", "vr"]] as const) {
      const b = botonDe(id); if (b) f.push({ id, etiqueta: nombreDe(sec), icono: iconoDe(sec), clic: () => b.click() });
    }
    f.push({ id: "ficha", etiqueta: nombreDe("tu"), icono: iconoDe("tu"), clic: () => document.getElementById("hud-personaje-abrir")?.click() }); // ux2-barra: the card's button («Tú»)
    if (o.reptar) f.push({ id: "reptar", etiqueta: o.reptar.etiqueta(), icono: "caret-down", clic: () => o.reptar!.alternar() });
    if (o.nombres) f.push({ id: "nombres", etiqueta: tx("Names", "Nombres"), icono: "users", clic: () => o.nombres!.unRato() });
    return f;
  };
  const cerrarMenu = () => { menu.hidden = true; ampliado = false; mas.setAttribute("aria-expanded", "false"); clearTimeout(tMenu); };
  capa({ id: "mas-menu", rango: RANGO.menu, abierta: () => !menu.hidden, cerrar: cerrarMenu, el: () => menu });
  const pintarMenu = () => {
    const ex = extras();
    const entradas = entradasDelMenu(accionesVisibles(o.acciones, o.ocultos?.() ?? SIN_OCULTOS), ex);
    menu.classList.toggle("ampliado", ampliado);
    const botones = entradas.map((en) => {
      const b = boton(en.etiqueta, { icono: en.icono });
      b.classList.add("tocable"); b.classList.toggle("extra", !!en.masAlla);
      b.setAttribute("role", "menuitem"); b.dataset.id = en.id;
      // Let a single finger start a scroll here. A second finger while walking may never send click.
      let porToque = false;
      if (en.id === "saltar") b.addEventListener("pointerdown", (e) => {
        if (e.isPrimary) return;
        porToque = true; cerrarMenu(); o.saltar();
      });
      b.addEventListener("click", () => {
        cerrarMenu();
        if (en.id === "saltar") { if (!porToque) o.saltar(); porToque = false; }
        else { const a = o.acciones.find((x) => x.id === en.id); if (a) a.run(); else ex.find((x) => x.id === en.id)?.clic(); }
      });
      return b;
    });
    const masTxt = ampliado ? tx("less", "menos") : tx("more", "más");
    const masB = boton(masTxt, { icono: "dots-three" });
    masB.id = "mas-mas"; masB.classList.add("tocable"); masB.setAttribute("aria-expanded", String(ampliado));
    masB.setAttribute("role", "menuitem");
    masB.addEventListener("click", () => {
      ampliado = !ampliado;
      menu.classList.toggle("ampliado", ampliado);
      masB.setAttribute("aria-expanded", String(ampliado));
      // Re-render the label, not the focused button. Reveal the newly available rows.
      const label = masB.querySelector("span:last-child");
      if (label) label.textContent = ampliado ? tx("less", "menos") : tx("more", "más");
      masB.scrollIntoView({ block: ampliado ? "start" : "nearest" });
      reloj();
    });
    const normales = botones.filter((b) => !b.classList.contains("extra"));
    menu.replaceChildren(...normales, masB, ...botones.filter((b) => b.classList.contains("extra")));
  };
  const reloj = () => { clearTimeout(tMenu); tMenu = window.setTimeout(cerrarMenu, 6000); };
  menu.addEventListener("scroll", () => { if (!menu.hidden) reloj(); });
  const alternarMenu = () => { if (!menu.hidden) { cerrarMenu(); return; } pintarMenu(); menu.hidden = false; menu.scrollTop = 0; mas.setAttribute("aria-expanded", "true"); reloj(); };
  let menuPorToque = false; // «…» opens on pointerdown as well: with a finger on the stick the click may never come
  mas.addEventListener("pointerdown", () => { menuPorToque = true; alternarMenu(); });
  mas.addEventListener("click", (e) => { if (!menuPorToque || e.detail === 0) alternarMenu(); menuPorToque = false; });
  addEventListener("pointerdown", (e) => { if (!menu.hidden && !(e.target as Element).closest?.("#mas, #mas-menu")) cerrarMenu(); }, true);

  // ---- 3 · a ghost joystick where the thumb goes (the real one floats under the first touch) ----
  const fantasma = el("div", { id: "joy-fantasma" });
  fantasma.append(ligar(el("span"), "textContent", "Walk", "Andar"));
  body.appendChild(fantasma);
  const joy = porId("joy");
  if (joy) new MutationObserver(() => fantasma.classList.toggle("oculto", joy.style.display === "block")).observe(joy, { attributes: true, attributeFilter: ["style"] });

  // ---- 4 · the chat in three states: an icon · one line · the whole list with its box ----
  const chat = porId("chat")!, lista = porId("chat-lista") as HTMLElement, form = porId("chat-form") as HTMLFormElement, texto = porId("chat-texto") as HTMLInputElement;
  const pill = el<HTMLButtonElement>("button", { id: "chat-pill", clase: "tocable" });
  const cab = el("div", { id: "chat-cab" });
  const plegar = el<HTMLButtonElement>("button", { clase: "tocable", html: icono("caret-down", 22) });
  const ocultar = el<HTMLButtonElement>("button", { clase: "tocable", html: icono("x", 22) });
  ligar(plegar, "aria-label", "Fold the chat to one line", "Plegar el chat a una línea"); ligar(ocultar, "aria-label", "Hide the chat", "Ocultar el chat");
  cab.append(el("h2", { texto: "Chat" }), plegar, ocultar);
  const enviar = el<HTMLButtonElement>("button", { id: "chat-enviar", clase: "tocable", html: icono("paper-plane-right", 22) });
  ligar(enviar, "aria-label", "Send", "Enviar");
  form.appendChild(enviar);
  chat.prepend(cab); chat.appendChild(pill);
  porId("chat-boton")?.setAttribute("hidden", ""); // the pill replaces the «Chat» button
  const ayudaChat = ligar(el("p", { id: "chat-ayuda" }), "textContent", "Hold a message to copy or report it.", "Mantén pulsado un mensaje para copiarlo o denunciarlo.");
  lista.after(ayudaChat);
  let estado: EstadoChat = "linea", sinLeer = 0;
  // An on-screen keyboard can shrink and pan the visual viewport without resizing the layout.
  // Leave pinch zoom alone; only track the viewport while the full chat is open.
  const viewport = window.visualViewport;
  const fitChat = () => {
    const normal = viewport && viewport.scale === 1;
    const inset = normal ? Math.max(0, window.innerHeight - viewport.offsetTop - viewport.height) : 0;
    chat.style.setProperty("--chat-inset", `${inset}px`);
    chat.style.setProperty("--chat-visible", normal ? `${viewport.height}px` : "100dvh");
  };
  const lineasDe = () => [...lista.children].map((li) => { const b = li.querySelector("b"), nombre = b?.textContent ?? "", cuerpo = (li.textContent ?? "").slice(nombre.length).replace(/^:\s*/, ""); return { nombre, texto: cuerpo, tuyo: esTuyo(nombre), tipo: li.className }; });
  const pintarChat = () => {
    chat.dataset.estado = estado;
    body.classList.toggle("chat-abierto", estado === "completo");
    form.hidden = estado !== "completo";
    if (estado !== "completo") o.cajaChat.cerrar();
    if (estado === "completo") sinLeer = 0;
    const u = ultimaLinea(lineasDe());
    const burbuja = sinLeer > 0 ? `<span class="burbuja">${Math.min(sinLeer, 9)}${sinLeer > 9 ? "+" : ""}</span>` : "";
    pill.innerHTML = estado === "oculto"
      ? `${icono("chat-circle", 24)}${burbuja}`
      : `${icono("chat-circle", 22)}<span class="linea">${u ? `<b></b>` : ""}</span>${burbuja}`;
    if (estado !== "oculto") { const l = pill.querySelector(".linea"); if (l) { if (u) { l.querySelector("b")!.textContent = `${u.quien}: `; l.append(u.texto); } else l.textContent = "Chat"; } }
    pill.title = estado === "linea" && u ? `${u.quien}: ${u.texto}` : "Chat";
    pill.setAttribute("aria-label", estado === "oculto" ? `Chat${sinLeer ? tx(`, ${sinLeer} unread`, `, ${sinLeer} sin leer`) : ""}` : tx(`Chat: ${u ? `${u.quien} says ${u.texto}` : "no messages"}. Tap to open it fully`, `Chat: ${u ? `${u.quien} dice ${u.texto}` : "sin mensajes"}. Toca para abrirlo entero`));
    pill.setAttribute("aria-expanded", String(estado === "completo"));
  };
  const irA = (e: EstadoChat) => {
    estado = e;
    for (const event of ["resize", "scroll"]) {
      if (estado === "completo") viewport?.addEventListener(event, fitChat);
      else viewport?.removeEventListener(event, fitChat);
    }
    if (estado === "completo") fitChat();
    pintarChat();
    if (estado === "completo") lista.scrollTop = lista.scrollHeight;
  };
  pill.addEventListener("click", () => { tocarPastilla(estado, irA, () => texto.focus()); }); // one tap: the box opens AND the keyboard comes up
  plegar.addEventListener("click", () => irA(siguienteChat(estado, "plegar")));
  ocultar.addEventListener("click", () => irA(siguienteChat(estado, "ocultar")));
  enviar.addEventListener("click", () => { texto.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) { const c = (n as HTMLElement).className ?? ""; if (estado !== "completo" && c !== "antes" && c !== "aviso" && !esTuyo(n.textContent ?? "")) sinLeer++; }
    pintarChat();
  }).observe(lista, { childList: true });
  new MutationObserver(() => { if (form.hidden && estado === "completo") irA("linea"); }).observe(form, { attributes: true, attributeFilter: ["hidden"] }); // Escape inside the box
  pintarChat();

  // ---- 4b · long press copies the message or reports another speaker ----
  const hoja = el("section", { id: "hoja-msg" }); hoja.hidden = true;
  const quien = el("div", { id: "autor-msg", clase: "quien" });
  hoja.setAttribute("aria-labelledby", quien.id);
  const copiar = el<HTMLButtonElement>("button", { id: "copiar-msg", clase: "lb-btn" });
  const bDen = el<HTMLButtonElement>("button", { id: "denunciar", clase: "lb-btn lb-destructivo" });
  const bCan = el<HTMLButtonElement>("button", { id: "cancelar-msg", clase: "lb-btn" });
  ligar(copiar, "textContent", "Copy message", "Copiar mensaje");
  ligar(bDen, "textContent", "Report this message", "Denunciar este mensaje");
  ligar(bCan, "textContent", "Cancel", "Cancelar");
  hoja.append(quien, copiar, bDen, bCan); body.appendChild(hoja); noJoystick(hoja);
  let sel: { quien: string; texto: string } | null = null;
  const seleccionando = () => { const s = document.getSelection(); return s && !s.isCollapsed && lista.contains(s.anchorNode); };
  const cerrarHoja = () => { hoja.hidden = true; sel = null; };
  capa({ id: hoja.id, rango: RANGO.menu, abierta: () => !hoja.hidden, cerrar: cerrarHoja, el: () => hoja });
  bCan.addEventListener("click", cerrarHoja);
  copiar.addEventListener("click", async () => {
    if (!sel) return;
    const mensaje = sel.texto;
    cerrarHoja();
    try { await navigator.clipboard.writeText(mensaje); anunciar(tx("Message copied.", "Mensaje copiado.")); }
    catch { anunciar(tx("Select the text and use Copy.", "Selecciona el texto y usa Copiar.")); }
  });
  bDen.addEventListener("click", () => {
    if (!sel || bDen.hidden) return;
    const enviado = o.denunciar?.(sel);
    cerrarHoja();
    anunciar(enviado ? tx("Report sent. Thank you.", "Denuncia enviada. Gracias.") : tx("Reporting does not reach anyone on the team yet: tell whoever looks after the world.", "Denunciar todavía no llega a nadie del equipo: avisa a quien cuida el mundo."));
  });
  let largo: { id: number; x: number; y: number; t: number; li: HTMLElement; reloj: number } | null = null;
  const sueltaLargo = () => { if (largo) { clearTimeout(largo.reloj); largo.li.classList.remove("mantener"); largo = null; } };
  lista.addEventListener("pointerdown", (e) => {
    const li = (e.target as Element).closest("li") as HTMLElement | null;
    sueltaLargo();
    if (!li || li.classList.contains("aviso") || seleccionando() || e.button !== 0) return;
    li.classList.add("mantener");
    largo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), li, reloj: window.setTimeout(() => {
      sueltaLargo();
      if (seleccionando() || estado !== "completo" || !lista.contains(li)) return;
      const autor = li.querySelector("b")?.textContent ?? "", nombre = autor.replace(/\s*\(.*\)\s*$/, "");
      sel = { quien: nombre, texto: (li.textContent ?? "").slice(autor.length).replace(/^: /, "") };
      bDen.hidden = !nombre || esTuyo(nombre);
      quien.textContent = tx(`Message from ${nombre}`, `Mensaje de ${nombre}`);
      hoja.hidden = false; vibrar(20);
    }, PULSACION_LARGA_MS) };
  });
  lista.addEventListener("pointermove", (e) => { if (largo && e.pointerId === largo.id && !esPulsacionLarga({ ms: PULSACION_LARGA_MS, dx: e.clientX - largo.x, dy: e.clientY - largo.y }) && Math.hypot(e.clientX - largo.x, e.clientY - largo.y) > PULSACION_LARGA_TOLERANCIA) sueltaLargo(); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) lista.addEventListener(t, sueltaLargo);
  lista.addEventListener("contextmenu", (e) => {
    if (seleccionando()) { sueltaLargo(); cerrarHoja(); }
    else if (largo || !hoja.hidden) e.preventDefault();
  });

  // ---- 5 · the big map holds the quests: a «Mapa | Misiones» strip in its header ----
  const caja = (): HTMLElement | null => porId("mapa-grande");
  const pestanas = () => {
    const c = caja(), cabeza = c?.querySelector("header");
    if (!c || !cabeza || cabeza.querySelector(".pestanas")) return;
    const p = el("div", { clase: "pestanas" }); p.setAttribute("role", "tablist");
    const tMapa = el<HTMLButtonElement>("button", { clase: "tocable", texto: nombreDe("mapa") }), tMis = el<HTMLButtonElement>("button", { clase: "tocable", });
    ligar(tMis, "textContent", "Adventures", "Aventuras");
    tMapa.setAttribute("role", "tab"); tMapa.setAttribute("aria-selected", "true"); tMis.setAttribute("role", "tab"); tMis.setAttribute("aria-selected", "false");
    tMis.addEventListener("click", () => { o.mapa.cerrar(); porId("misiones")?.click(); });
    p.append(tMapa, tMis);
    cabeza.querySelector("h2")?.replaceWith(p);
  };
  new MutationObserver(pestanas).observe(body, { childList: true });
  pestanas();

  // ---- 6 · what the screen is doing, for the CSS ----
  const estadoPantalla = () => {
    const libro = porId("libro"), dialogo = porId("dialogo"), hud = porId("pesca-hud");
    const panel = !!document.querySelector("dialog[open]") || (!!libro && !libro.hidden);
    body.classList.toggle("con-panel", panel);
    body.classList.toggle("hablando", !!dialogo && !dialogo.hidden);
    body.classList.toggle("pescando", !!hud && !hud.hidden);
    if (panel && !menu.hidden) cerrarMenu();
    if (panel) hoja.hidden = true;
  };
  cadaVisible(estadoPantalla, 120);
  estadoPantalla();

  // ---- 7 · one-time hint: how to look around (it fades once; nothing loops) ----
  const CLAVE = "numinia.movil.pista";
  let visto = false; try { visto = localStorage.getItem(CLAVE) === "1"; } catch { /* private mode */ }
  if (!visto) {
    const pista = ligar(el("div", { id: "pista-mirar" }), "textContent", "Drag to look around", "Arrastra para mirar"); pista.setAttribute("aria-hidden", "true");
    body.appendChild(pista);
    setTimeout(() => pista.classList.add("se-va"), 5000); setTimeout(() => pista.remove(), 5600);
    addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest?.("button, dialog, section")) { pista.classList.add("se-va"); try { localStorage.setItem(CLAVE, "1"); } catch { /* */ } } }, { once: true });
  }
}
