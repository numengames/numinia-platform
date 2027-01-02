// The builder (H1 + M22): a «Construir» button (B) for whoever may build; real HTML controls that screen readers
// and keyboards can use — since ux2-dock a row of icons (the dock: Añadir, Objetos del mundo, Cable, Entorno, Precisión, Inspector, Ayuda |
// Deshacer, Rehacer | Salir) with ONE drawer open at a time under it (cajones.ts), and the selected object's card on the
// right — so building no longer covers the world; and the hands in the 3D view
// (packages/render/src/gizmo.ts): a click selects, the gizmo's handles (X red, Y green, Z blue) move, turn and scale,
// grab mode («coger») follows the pointer. It only asks the server (features/objetos): every change reaches everyone.
// main.ts passes the builder of features/objetos/client.ts (only composition roots import features/) and the view.
// The camera (view.cam, built in another branch) is optional: modo("construir" | "juego"), frame(centre, radius),
// bloquear(on) while a handle is dragged or grab mode owns the wheel. In build mode the LEFT button is the builder's;
// the right and middle buttons and the wheel (except while grabbing) are the camera's.
// Behaviour learnt from other builders (behaviour only, no code: modes on 1-4, Tab, T, Ctrl = free,
// P), the usual modelling keys (G / R, X / Y / Z, Shift+D, N, F); one undo step per drag; a click is a
// press that did not move.
// M22b-1, touch: a finger that lands on a placed thing is the builder's — a tap selects it, dragging moves it over the
// ground and other things (the finger-thing offset is kept, so the finger never hides it); the camera and the page's
// joystick never see that finger (the claim happens on `document` in the capture phase). A finger in the empty world
// is still the camera's (one orbits, two pinch) or the joystick's. On coarse pointers «mover» shows no handles: the
// thing itself is the handle.
// This file mounts the dock, the drawers, the inspector and the hands on the view; the lists, the keys, the rubber band,
// the fingers, the card and what makes one undo step each live in their own constructor-*.ts.
import type { Donde, Eje } from "../../packages/render/src/index.ts";
import { montarTip } from "./tip.ts"; // the one tooltip (data-tip), the same as the lists window and the web platform
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { gizmoPermitido, logicaDeObjeto, seleccionarAlIr } from "./ficha-objeto.ts";
import type { PiezasMundo } from "./ficha-objeto.ts";
import { ACCIONES_DOCK, alternarCajon, CAJONES, queCierraEscape, tamanoUniforme } from "./cajones.ts";
import type { Cajon } from "./cajones.ts";
import { encuadreDe, frase, sitioJunto, yaJunto } from "./objetos-mundo.ts"; // MIS-241: «Objetos del mundo»
import { transformarGrupo } from "../../packages/render/src/grupo.ts";
import { abrirHilos, type FuentesHilos } from "./hilos-constructor.ts";
import { centroDe } from "./pulsacion-centro.ts";
import { esTactil } from "./perfil-aparato.ts"; // U25: the page's one answer to «touch controls or not»
import { teclas } from "./teclas.ts"; // keymap v1: B builds (Yours or Default)
import { RANGO, capa } from "./capas.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { el, ocultar } from "./dom.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { ayudaConstruir, sinRolConstruir, avisoBiblioteca } from "./constructor-ayuda.ts";
import { enRejilla, escalaCogida, esEntrada, fmt, giroConPaso, no, nombreDe } from "./constructor-puro.ts";
import type { Builder, Cam, Herr, Par, Punto, Res, Obj, Vista } from "./constructor-tipos.ts";
import { borrarJuntos, crearEnvio } from "./constructor-deshacer.ts";
import { crearVentanas } from "./constructor-ventanas.ts";
import { accesoConstruir } from "./constructor-acceso.ts";
import { boton as control, botonera, grupo as seccion, ic as glifo, nota } from "./piezas.ts";
import { escucharTeclas } from "./constructor-teclas.ts";
import { montarBanda } from "./constructor-seleccion.ts";
import { montarDedo } from "./constructor-dedo.ts";
import { montarFicha } from "./constructor-ficha.ts";
import { crearControlesArea } from "./constructor-area.ts";
import { crearControlesEmisor } from "./constructor-emisor.ts";
import { crearEnlacesVideo } from "./constructor-video.ts";

/** A text node-like span that flips with the language (for a label built once). */
const T = (en: string, es: string): Par => [en, es]; // a bilingual pair [English, Español]
montarTip(); // one set of listeners per page (a no-op under node)
const rot = ([en, es]: Par): HTMLSpanElement => ligar(document.createElement("span"), "textContent", en, es);

const LLEGADA_M = 3, LLEGADA_ESPERA_MS = 6000; // MIS-241: after «go to an object», the camera looks at it once you are within 3 m of the spot (or after 6 s)
const FANTASMA = "~fantasma";   // the library model following the pointer before it is placed (only on this page)
const CLIC_PX = 6;              // a press that moves less than this is a click
const PASOS_POS = [0, 0.1, 0.5, 1], PASOS_GIRO = [0, 5, 15, 45];
const HERRAMIENTAS: [Herr, Par, Par][] = [["coger", ["Grab", "Coger"], ["1", "1"]], ["mover", ["Move", "Mover"], ["2 or G", "2 o G"]], ["girar", ["Rotate", "Girar"], ["3 or R", "3 o R"]], ["escalar", ["Scale", "Escalar"], ["4", "4"]]]; // i18n-ok: [English, Spanish] pairs
export { ayudaConstruir, sinRolConstruir, avisoBiblioteca };

/** C3: what the page lends the card: the map's «Volver», and a way to ask for the object chosen with «Ir». */
/** C4: and the world's wires, locks and counters to read («Lógica»), and a way to bring the cable's list into view. */
/** ux2-dock: and file picker for placing a file in the world. */
export type ExtraConstructor = { volver?(): boolean; puedeVolver?(): boolean; mundo?(): PiezasMundo; abrirCable?(): void; subir?(): void; alAbrir?(que: "construir" | "anadir" | "cable"): void;
  hilos?: FuentesHilos;
  /** MIS-241: go next to a spot of the world in one jump, as the map's «Teletransportar» (same trip, same “Volver”); false = trips are off here. */
  ir?(donde: { id: string; nombre: string; x: number; z: number }): boolean;
  /** MIS-241: where you stand (x, z), to put the jump on your side of the object and to know when you are already there. */
  yo?(): { x: number; z: number } | null;
  /** First-load façade (constructor-puerta.ts): the drawers' bodies and the card's slot already exist (other pieces filled them before this file arrived); use them instead of making new ones. */
  cuerpos?: Record<Cajon, HTMLElement>; ranura?: HTMLElement };
export type ConstructorUI = {
  alIr(donde: { id: string }): boolean;
  /** MIS-240: the map's «Editar»: whether this object exists and you may build, and open Construir on it (selected, in view). */
  puedeEditar(id: string): boolean; editar(id: string): boolean;
  /** MIS-241: the «Objetos del mundo» drawer's row press: go next to the object and leave it selected. */
  irAObjeto(id: string): Res;
  cajon(id: Cajon): HTMLElement; ranuraFicha: HTMLElement;
  abrirCajon(id: Cajon | ""): void; cajonAbierto(): Cajon | "";
};
export function montarConstructor(c: Builder, view: Vista, boton: HTMLButtonElement, panel: HTMLElement, extra?: ExtraConstructor): ConstructorUI {
  const ed = view.editor, lienzo = view.renderer.domElement;
  const cam = (): Cam | undefined => (view as Vista & { cam?: Cam }).cam;
  const abierto = () => !panel.hidden;
  // text that cannot flip by itself (a button's title also read by the dock) is set by functions kept here and re-run when the language changes
  const alIdioma: (() => void)[] = [];
  const viva = (f: () => void): void => { alIdioma.push(f); f(); };

  // ---- ux2-dock: the panel is a row of icons (the dock) and at most ONE drawer under it — real buttons, selects and
  // inputs (screen readers and keyboards). `panel` (#panel-construir) is still the element whose `hidden` says «building». ----
  const estado = el("p", { className: "estado" });
  estado.setAttribute("role", "status");
  let borraEstado = 0;
  const decir = (t: string) => { estado.textContent = t; clearTimeout(borraEstado); if (t) borraEstado = window.setTimeout(() => { estado.textContent = ""; }, 8000); };
  // Backlog M22c: an empty library with no build role looked like an editor bug; say why instead.
  const avisoLib = el("p", { className: "aviso-biblioteca" });
  avisoLib.setAttribute("role", "status");
  avisoLib.hidden = true;
  const responder = (r: Res, bien = tx("Done.", "Hecho.")) => decir(r.ok ? bien : no(r.why));
  // every button says what it does in the one tooltip (data-tip); one with no words of its own is named by the same words
  const boton2 = (texto: Par, titulo: Par, fn: () => Res | void, iconoNombre?: string) => {
    const b = ligar(control("", { icono: iconoNombre }), "data-tip", titulo[0], titulo[1]);
    if (!texto[0]) ligar(b, "aria-label", titulo[0], titulo[1]);
    else ligar(b.lastElementChild as HTMLElement, "textContent", texto[0], texto[1]);
    // after a mouse click the focus goes back to the page: Space (jump) must not press «Borrar» again
    b.addEventListener("click", (e) => { const r = fn(); if (r) responder(r); if (e.detail > 0) b.blur(); });
    return b;
  };
  const fila = ([en, es]: Par, ...hijos: HTMLElement[]) => {
    const d = botonera(...hijos);
    d.setAttribute("role", "group");
    return ligar(d, "aria-label", en, es);
  };
  const botonesHerr = HERRAMIENTAS.map(([m, t, k]) => { const b = boton2(t, [`${t[0]} (key ${k[0]})`, `${t[1]} (tecla ${k[1]})`], () => elegirModo(m)); b.dataset.modo = m; b.id = `herr-${m}`; return b; }); // T3/mission 3: the guide arrow finds the tool by this id
  const botonesEje = (["", "X", "Y", "Z"] as const).map((e) => { const b = boton2(e ? [e, e] : T("All", "Todos"), e ? T(`Only the ${e} axis (key ${e}; again: all)`, `Solo el eje ${e} (tecla ${e}; otra vez: todos)`) : T("All axes", "Todos los ejes"), () => elegirEje(e || null)); b.dataset.eje = e; return b; });
  const botonEspacio = boton2(T("World", "Mundo"), T("World or object axes (T)", "Ejes del mundo o del objeto (T)"), () => cambiarEspacio());
  const opciones = (s: HTMLSelectElement, vals: number[], txt: (v: number) => string, def: number) => { for (const v of vals) { const op = el("option", { value: String(v) }); alCambiarIdioma(() => { op.textContent = v ? txt(v) : tx("free", "libre"); }); s.append(op); } s.value = String(def); return s; };
  const selPos = opciones(el("select"), PASOS_POS, (v) => tx(`${v} m`, `${String(v).replace(".", ",")} m`), 0.5);
  const selGiro = opciones(el("select"), PASOS_GIRO, (v) => `${v}°`, 15);
  for (const s of [selPos, selGiro]) {
    let conRaton = false; // chosen with the mouse: give the keys back to the page (1–4 must not pick an option)
    s.addEventListener("pointerdown", () => { conRaton = true; });
    s.addEventListener("keydown", () => { conRaton = false; });
    s.addEventListener("change", () => { aplicarPaso(); if (conRaton) s.blur(); });
  }
  const sel = el("p", { className: "sel" });
  const campo = (k: string, texto: string, paso: string) => { const i = el("input", { type: "number", step: paso }); i.dataset.k = k; i.addEventListener("change", () => aplicarCampo(i)); return { i, l: el("label", {}, `${texto} `, i) }; };
  const campos: Record<string, { i: HTMLInputElement; l: HTMLLabelElement }> = {
    x: campo("x", "x", "0.1"), y: campo("y", "y", "0.1"), z: campo("z", "z", "0.1"),
    rx: campo("rx", "x", "1"), ry: campo("ry", "y", "1"), rz: campo("rz", "z", "1"),
    sx: campo("sx", "x", "0.1"), sy: campo("sy", "y", "0.1"), sz: campo("sz", "z", "0.1"), u: campo("u", "all", "0.1"),
  };
  alCambiarIdioma(() => { if (campos.u.l.firstChild) campos.u.l.firstChild.textContent = tx("all ", "todas "); });
  const nombre = el("input", { type: "text", maxLength: 60 });
  const decorado = el("input", { type: "checkbox" });
  const fijado = el("input", { type: "checkbox" });
  // U10: solid (people bump into it), visible while playing (spheres of sound) and volume (sound and video)
  const solido = el("input", { type: "checkbox" });
  const visible = el("input", { type: "checkbox" });
  const volumen = el("input", { type: "range", min: "0", max: "1", step: "0.05" });
  const lSolido = el("label", {}, solido, rot(T(" solid (people bump into it)", " sólido (las personas chocan con él)")));
  const trepable = el("input", { type: "checkbox" }); // TRE1: only solid things; it climbs only when the world has climbing on
  const lTrepable = el("label", {}, trepable, rot(T(" climbable (people go up its faces when the world has climbing on)", " trepable (las personas suben por sus caras si el mundo tiene trepar encendido)")));
  const lVisible = el("label", {}, visible, rot(T(" visible while playing (if not, only while building)", " se ve al jugar (si no, solo al construir)")));
  lVisible.id = "inspector-visible"; // mission 4: the guide arrow points at this row
  const lVolumen = el("label", {}, rot(T("Volume ", "Volumen ")), volumen);
  // U11: who hears it, and the bubble's radius in metres (a sphere's scale; a video's own bubble)
  const alcance = el("select");
  for (const [v, [en, es]] of ([["burbuja", T("only inside the bubble", "solo dentro de la burbuja")], ["zona", T("the whole zone", "toda la zona")], ["todos", T("everyone in the world", "todo el mundo")]] as [string, Par][])) alcance.append(ligar(el("option", { value: v }), "textContent", en, es));
  const radio = el("input", { type: "number", min: "0.5", max: "200", step: "0.5" });
  const lAlcance = el("label", {}, rot(T("Heard by ", "Se oye en ")), alcance);
  // H5: the mixer group (Ajustes → Sonido): the music slider lowers it, or the effects one, or the ambient one
  const grupoSonido = el("select");
  for (const [v, [en, es]] of ([["auto", T("the usual one (video: music; sound: effect or ambience)", "el normal (vídeo: música; sonido: efecto o ambiente)")], ["musica", T("music", "música")], ["efectos", T("effects", "efectos")], ["ambiente", T("ambient", "ambiente")]] as [string, Par][])) grupoSonido.append(ligar(el("option", { value: v }), "textContent", en, es));
  const lGrupo = el("label", {}, rot(T("Sound group ", "Grupo de sonido ")), grupoSonido);
  const lRadio = el("label", {}, rot(T("Bubble radius (m) ", "Radio de la burbuja (m) ")), radio);
  // J4: the address a click opens, in a new tab, after confirming; "" = nothing to open
  const enlace = el("input", { type: "url", maxLength: 300, placeholder: "https://…" });
  const lEnlace = el("label", {}, rot(T("Link on click ", "Enlace al hacer clic ")), enlace);
  const area = crearControlesArea((cambio, hecho) => { const r = c.area?.(cambio, c.estado.seleccionado); if (r) responder(r, hecho); }, decir);
  const emisor = crearControlesEmisor(c, (cual, cosa, hecho) => { const r = c.emisor?.(cual, cosa, c.estado.seleccionado); if (r) responder(r, hecho); });
  const video = crearEnlacesVideo(c, () => abierto() && cajon === "inspector", responder);
  const grupo = (leyenda: Par, ...hijos: Node[]) => el("fieldset", {}, ligar(el("legend"), "textContent", leyenda[0], leyenda[1]), ...hijos);
  const datos = el("div", { className: "inspector" },
    el("label", {}, rot(T("Name ", "Nombre ")), nombre), el("label", {}, decorado, rot(T(" decor (no name on purpose)", " decorado (sin nombre a propósito)"))),
    grupo(T("Position (m)", "Posición (m)"), campos.x.l, campos.y.l, campos.z.l),
    grupo(["Rotation (degrees)", "Giro (grados)"], campos.rx.l, campos.ry.l, campos.rz.l),
    grupo(["Scale", "Escala"], campos.sx.l, campos.sy.l, campos.sz.l, campos.u.l),
    el("label", {}, fijado, rot(T(" pinned (nobody moves or deletes it until you release it; it can still be turned and scaled)", " anclado (nadie lo mueve ni borra hasta que lo sueltes; se puede girar y escalar)"))), lSolido, lTrepable, lVisible, video.el, lVolumen, lAlcance, lGrupo, lRadio, emisor.el, area.el, lEnlace);
  ligar(datos, "aria-label", "Inspector of the selected object: Enter applies", "Inspector del objeto seleccionado: Intro aplica");
  nombre.addEventListener("change", () => responder(c.nombrar(nombre.value.trim(), decorado.checked), tx("Name set.", "Nombre puesto.")));
  decorado.addEventListener("change", () => responder(c.nombrar(decorado.checked ? "" : nombre.value.trim(), decorado.checked)));
  fijado.addEventListener("change", () => { const o = c.objeto(c.estado.seleccionado); if (o && !!o.fijado !== fijado.checked) responder(c.fijar(), fijado.checked ? tx("Pinned.", "Anclado.") : tx("Released.", "Suelto.")); });
  /** Solid on/off for the inspector's checkbox: the box is measured on this page; the server decides. */
  function cambiarSolido(cb: HTMLInputElement): void {
    const id = c.estado.seleccionado, caja = cb.checked && id ? ed.cajaPropia?.(id) ?? null : null;
    if (cb.checked && !caja) { cb.checked = false; return decir(tx("Wait until the model is visible and tick it again.", "Espera a que se vea el modelo y vuelve a marcarlo.")); }
    responder(c.ajustar({ solido: cb.checked, caja }), cb.checked ? tx("Solid: it can no longer be walked through.", "Sólido: ya no se puede atravesar.") : tx("It can be walked through now.", "Ya se puede atravesar."));
  }
  solido.addEventListener("change", () => cambiarSolido(solido));
  trepable.addEventListener("change", () => { const r = c.trepable?.(trepable.checked); if (r) responder(r, trepable.checked ? tx("Climbable: people can go up its faces.", "Trepable: se puede subir por sus caras.") : tx("Not climbable now.", "Ya no se trepa.")); });
  visible.addEventListener("change", () => responder(c.ajustar({ oculto: !visible.checked }), visible.checked ? tx("It will show while playing.", "Se verá al jugar.") : tx("Invisible while playing (you see it while building).", "Invisible al jugar (la ves mientras construyes).")));
  volumen.addEventListener("change", () => responder(c.ajustar({ volumen: volumen.valueAsNumber }), tx(`Volume ${Math.round(volumen.valueAsNumber * 100)} %.`, `Volumen ${Math.round(volumen.valueAsNumber * 100)} %.`)));
  alcance.addEventListener("change", () => {
    const a = alcance.value as "burbuja" | "zona" | "todos";
    responder(c.ajustar({ alcance: a }), a === "burbuja" ? tx("Heard only inside the bubble.", "Se oye solo dentro de la burbuja.") : a === "zona" ? tx("Heard by the whole zone, at the same volume.", "Lo oye toda la zona, al mismo volumen.") : tx("Heard by everyone in the world, at the same volume.", "Lo oye todo el mundo, al mismo volumen."));
  });
  grupoSonido.addEventListener("change", () => {
    const g = grupoSonido.value as "auto" | "musica" | "efectos" | "ambiente";
    responder(c.ajustar({ grupo: g }), g === "auto" ? tx("Sound group: the usual one.", "Grupo de sonido: el normal.") : tx(`It plays in the «${g === "musica" ? "music" : g === "efectos" ? "effects" : "ambient"}» group: its Sound slider lowers it.`, `Suena en el grupo «${g === "musica" ? "música" : g}»: lo baja su deslizador de Sonido.`));
  });
  radio.addEventListener("change", () => {
    const id = c.estado.seleccionado, o = c.objeto(id), r = radio.valueAsNumber;
    if (!o || !Number.isFinite(r)) return decir(tx("That is not a number.", "Eso no es un número."));
    const m = Math.max(0.5, Math.min(o.tipo === "sonido" ? 50 : 200, r));
    responder(o.tipo === "sonido" ? c.transformar(id, { sx: m, sy: m, sz: m }) : c.ajustar({ radio: m }), tx(`Bubble radius: ${m} m.`, `Radio de la burbuja: ${m} m.`));
  });
  enlace.addEventListener("change", () => responder(c.ajustar({ enlace: enlace.value.trim() }), enlace.value.trim() ? tx("Link set: a click on the object will open it.", "Enlace puesto: un clic en el objeto lo abrirá.") : tx("Link removed.", "Enlace quitado.")));
  // C4 «Lógica» (was a tab of the card): what wires touch the object, read from the state the cable, the locks and the
  // counters already keep — no new network path — and the way into the cable's drawer
  const lEntran = el("ul"), lSalen = el("ul"), lPiezas = el("ul");
  const bAbrirCable = boton2(T("Open wiring", "Abrir el cable"), T("Open the wiring drawer (the world's triggers and receivers)", "Abrir el cajón del cable (disparadores y receptores del mundo)"), () => { abrirCajon("cable"); extra?.abrirCable?.(); decir(tx("Wiring in view: receivers are edited there.", "Cable a la vista: ahí se editan los receptores.")); }, "lightning");
  const logica = el("section", { className: "logica" }, ligar(el("h3"), "textContent", "Logic", "Lógica"),
    ligar(el("h4"), "textContent", "In (triggers that show or hide it)", "Entran (disparadores que lo muestran u ocultan)"), lEntran,
    ligar(el("h4"), "textContent", "Out (triggers that start here)", "Salen (disparadores que nacen aquí)"), lSalen,
    ligar(el("h4"), "textContent", "Parts at this spot", "Piezas en este punto"), lPiezas, bAbrirCable);
  ligar(logica, "aria-label", "Logic of the selected object", "Lógica del objeto seleccionado");
  logica.hidden = !extra?.mundo;
  let firmaLogica = "";

  // ---- the dock: one icon per drawer, then undo / redo, then leave. Each icon: tooltip + aria-label (+ its key) ----
  const dock = el("div", { id: "dock-construir" });
  dock.tabIndex = -1;
  dock.setAttribute("role", "group"); ligar(dock, "aria-label", "Build", "Construir");
  const botonDock = (ic: string, titulo: () => string, fn: () => Res | void) => {
    const b = control("", { icono: ic }); b.classList.add("ic"); b.lastElementChild?.remove();
    viva(() => { const t = titulo(); b.setAttribute("aria-label", t); b.dataset.tip = t; });
    b.addEventListener("click", (e) => { const r = fn(); if (r) responder(r); if (e.detail > 0) b.blur(); });
    return b;
  };
  const PISTA = { cable: T("what each button or zone does", "lo que hace cada botón o zona"), inspector: T("every field of the chosen object", "todos los campos del objeto elegido"), ayuda: T("keys and mouse", "teclas y ratón") };
  const secciones: Partial<Record<Cajon, HTMLElement>> = {}, cuerpos = {} as Record<Cajon, HTMLElement>, botonesCajon = {} as Record<Cajon, HTMLButtonElement>;
  for (const fila of CAJONES) {
    const id = fila[0], ic = fila[1]; // the title and the tooltip are read at the moment of use (they follow the language)
    const b = botonDock(ic, () => fila[3], () => abrirCajon(alternarCajon(cajon, id)));
    b.id = `dock-${id}`; b.dataset.cajon = id; b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", `cajon-${id}`);
    botonesCajon[id] = b;
    if (id === "anadir" || id === "objetos") {
      b.setAttribute("aria-haspopup", "dialog");
      b.setAttribute("aria-controls", id === "anadir" ? "lista-biblioteca" : "lista-colocados");
      cuerpos[id] = extra?.cuerpos?.[id] ?? el("div");
      continue;
    }
    const h = el("h2", { id: `cajon-${id}-titulo` }); viva(() => { h.textContent = fila[2]; });
    const cerrar = botonDock("x", () => tx("Close", "Cerrar"), () => abrirCajon("")); cerrar.classList.add("cerrar");
    const cuerpo = extra?.cuerpos?.[id] ?? el("div", { className: "cuerpo" });
    const cab = el("div", { className: "cab" }, h);
    if (id !== "precision") cab.append(ligar(el("span", { className: "pista" }), "textContent", ...PISTA[id]));
    cab.append(cerrar);
    const s = el("section", { id: `cajon-${id}`, className: "cajon" }, cab, cuerpo);
    s.setAttribute("aria-labelledby", h.id); s.hidden = true;
    secciones[id] = s; cuerpos[id] = cuerpo;
  }
  const sepDock = () => { const d = el("span", { className: "sep" }); d.setAttribute("aria-hidden", "true"); return d; };
  const dDeshacer = botonDock(ACCIONES_DOCK.deshacer[0], () => ACCIONES_DOCK.deshacer[1], () => c.deshacer()); dDeshacer.id = "dock-deshacer";
  const dRehacer = botonDock(ACCIONES_DOCK.rehacer[0], () => ACCIONES_DOCK.rehacer[1], () => c.rehacer()); dRehacer.id = "dock-rehacer";
  const rotuloSalir = (): string => { const base = ACCIONES_DOCK.salir[1].replace(/ \(.+\)$/, ""), k = teclas.etiqueta("construir"); return k ? `${base} (${k})` : base; };
  const dSalir = botonDock(ACCIONES_DOCK.salir[0], rotuloSalir, () => abrir(false)); dSalir.id = "dock-salir";
  const rotularSalir = (): void => { const t = rotuloSalir(); dSalir.dataset.tip = t; dSalir.setAttribute("aria-label", t); dSalir.setAttribute("aria-keyshortcuts", teclas.etiqueta("construir")); };
  rotularSalir(); teclas.alCambiar(rotularSalir); // keymap v1: the key in effect (B by default), never a fixed letter
  dock.append(...CAJONES.map((f) => botonesCajon[f[0]]), sepDock(), dDeshacer, dRehacer, sepDock(), dSalir);

  // Both lists use the same dock state as drawers, but own their focus, keyboard and window lifetime.
  const ventanas = crearVentanas({
    c, extra, lienzo, avisoLib, abierto, cajon: () => cajon, abrirCajon, decir, responder, irAObjeto, elegirPieza,
    tactil: () => tactil, dedo: () => { tactil = true; }, puntero: (p) => { puntero = p; }, seguir,
    empezarFantasma, soltarFantasma, quitarFantasma: () => quitarFantasma(),
  });

  /** Point the camera at an object (the new camera only; in build mode it keeps the pivot within reach of your feet). */
  const mirarObjeto = (id: string): void => { const o = c.objeto(id); if (!o) return; const e = encuadreDe(o); cam()?.frame?.(e.centro, e.radio); };
  let esperaLlegada = 0;
  /** The camera's frame is kept relative to your feet, so after a jump it is set once you have ARRIVED and stand still (not
   * before: it would point at where the object was from the old spot, or from a step of the way). Gives up after a few
   * seconds (the server may have refused the trip) and frames from where you are. */
  function mirarAlLlegar(id: string, sitio: { x: number; z: number }): void {
    clearInterval(esperaLlegada);
    const hasta = performance.now() + LLEGADA_ESPERA_MS;
    let antes: { x: number; z: number } | null = null, quietos = 0;
    esperaLlegada = window.setInterval(() => { // runs hidden: the wait for your arrival has a deadline
      const yo = extra?.yo?.() ?? null;
      const cerca = !yo || Math.hypot(yo.x - sitio.x, yo.z - sitio.z) < LLEGADA_M;
      quietos = cerca && yo && antes && Math.hypot(yo.x - antes.x, yo.z - antes.z) < 0.05 ? quietos + 1 : 0;
      antes = yo;
      if (quietos < 2 && yo && performance.now() < hasta && c.estado.seleccionado === id) return;
      clearInterval(esperaLlegada);
      if (c.estado.seleccionado === id && abierto()) mirarObjeto(id);
    }, 150);
  }
  /** Go next to an object and leave it selected, its card open: unless you are already beside it the page's jump takes you
   * there, and the camera is pointed at it (once you are there). */
  function irAObjeto(id: string): Res {
    const o = c.objeto(id);
    if (!o) return { ok: false, why: tx("that object is no longer in the world", "ese objeto ya no está en el mundo") };
    const r = c.seleccionar(id);
    if (!r.ok) return r;
    const yo = extra?.yo?.() ?? null, nombre = nombreDe(o);
    let camino: "viaja" | "cerca" | "apagado" | "sin-viaje" = "sin-viaje";
    if (extra?.ir) {
      if (yaJunto(o, yo)) camino = "cerca";
      else { const s = sitioJunto(o, yo); camino = extra.ir({ id, nombre, x: s.x, z: s.z }) ? "viaja" : "apagado"; if (camino === "viaja") mirarAlLlegar(id, s); }
    }
    if (camino !== "viaja") mirarObjeto(id);
    decir(frase(nombre, camino));
    abrirCajon(""); // the card of what you chose shows only with every drawer shut (it would sit under the list)
    return { ok: true };
  }


  // Keep the world interactive: the drag settings apply to the next gesture, the step buttons act immediately.
  const rotulo = (en: string, es: string) => {
    const bloque = seccion("");
    ligar(bloque.firstElementChild as HTMLElement, "textContent", en, es);
    return bloque;
  };
  const objetivo = nota("");
  const marco = boton2(T("Frame", "Encuadrar"), T("Look at the selection (F)", "Mirar lo seleccionado (F)"), encuadrar, "crosshair");
  for (const s of [selPos, selGiro]) s.classList.add("lb-campo");
  const acciones = el("div", {},
    fila(T("Rotate", "Girar"), boton2(T("⟲ 15°", "⟲ 15°"), T("Rotate left", "Girar a la izquierda"), () => c.girar(15)), boton2(T("⟳ 15°", "⟳ 15°"), T("Rotate right", "Girar a la derecha"), () => c.girar(-15)), marco),
    fila(T("Nudge", "Desplazar"), boton2(T("← 1 m", "← 1 m"), T("Move left", "Mover a la izquierda"), () => c.desplazar(-1, 0)), boton2(T("→ 1 m", "→ 1 m"), T("Move right", "Mover a la derecha"), () => c.desplazar(1, 0)),
      boton2(T("↑ 1 m", "↑ 1 m"), T("Move away", "Mover hacia el fondo"), () => c.desplazar(0, -1)), boton2(T("↓ 1 m", "↓ 1 m"), T("Move toward you", "Mover hacia ti"), () => c.desplazar(0, 1))),
    fila(T("Height and size", "Altura y tamaño"), boton2(T("Up", "Subir"), T("Raise half a metre", "Subir medio metro"), () => c.subir(0.5)), boton2(T("Down", "Bajar"), T("Lower half a metre", "Bajar medio metro"), () => c.subir(-0.5)),
      boton2(T("Bigger", "Más grande"), T("Enlarge by 25 %", "Agrandar un 25 %"), () => c.escalar(1.25)), boton2(T("Smaller", "Más pequeño"), T("Shrink by 20 %", "Reducir un 20 %"), () => c.escalar(0.8))));
  const pasos = acciones.querySelectorAll("button");
  cuerpos.precision.append(
    rotulo("Tool", "Herramienta"), fila(T("Tool", "Herramienta"), ...botonesHerr),
    rotulo("Axes", "Ejes"), fila(T("Axes", "Ejes"), ...botonesEje, botonEspacio),
    rotulo("Steps when dragging", "Pasos al arrastrar"), botonera(el("label", {}, rot(T("Distance", "Distancia")), selPos), el("label", {}, rot(T("Turn", "Giro")), selGiro)),
    rotulo("Adjust object", "Ajustar objeto"), objetivo, acciones);
  cuerpos.inspector.append(sel, datos, logica);
  const ulAyuda = el("ul");
  const actualizarAyuda = () => ulAyuda.replaceChildren(...ayudaConstruir(teclas.etiqueta("construir")).map((t) => el("li", { textContent: t })));
  alCambiarIdioma(actualizarAyuda); teclas.alCambiar(actualizarAyuda);
  cuerpos.ayuda.append(ulAyuda);
  panel.append(dock, ...Object.values(secciones), estado);
  // what is typed in the panel stays in the panel (the page's other keys — walk, gestures, battery — never see it);
  // Escape in a field leaves it and closes the drawer
  panel.addEventListener("keydown", (e) => {
    // Let the browser activate the focused button, not the world's jump or chat shortcut.
    if (teclaDeBoton(e)) { e.stopPropagation(); return; }
    if (!esEntrada(e.target)) return;
    e.stopPropagation();
    if (e.key === "Escape") { (e.target as HTMLElement).blur(); abrirCajon(""); }
  });

  /** Open one drawer ("" = none): the others close, its dock icon shows pressed (aria-expanded). */
  let hilos: ReturnType<typeof abrirHilos> | undefined;
  let cajon: Cajon | "" = "";
  function abrirCajon(id: Cajon | ""): void {
    if (id !== "cable") hilos?.cerrarCajon();
    const anterior = cajon;
    cajon = id;
    ventanas.cambiarCajon(id);
    if (id === "cable") extra?.alAbrir?.(id);
    for (const [k] of CAJONES) { const seccion = secciones[k]; if (seccion) seccion.hidden = k !== id; botonesCajon[k].setAttribute("aria-expanded", String(k === id)); }
    document.documentElement.classList.toggle("cajon-abierto", !!id);
    if (id === "precision" || id === "ayuda" || id === "inspector") {
      const cajonActual = secciones[id]!;
      cajonActual.scrollTop = 0;
      cajonActual.tabIndex = -1;
      cajonActual.focus({ preventScroll: true });
    } else if (!id && abierto() && anterior) botonesCajon[anterior].focus({ preventScroll: true });
    firmaLogica = "";
    refrescar();
  }

  // ---- the hands' state ----
  let agarre: { key: string; antes: Donde } | null = null;
  let fantasma: { id: string; nombre: string; modelo: string; p: Punto | null; ry: number } | null = null;
  let puntero: { x: number; y: number } | null = null;
  let ctrl = false, eje: Eje | null = null, local = false, trasDuplicar = false;
  let abajo: { x: number; y: number; gizmo: boolean } | null = null, arrastrado = false;
  // M22b-1: coarse pointer (a phone) → «mover» has no handles, the thing is the handle. Starts from the device profile (perfil-aparato.ts: a headset's coarse pointer is not a finger) and
  // turns on at the first touch (a laptop with a touch screen reports a fine pointer)
  let tactil = esTactil();
  const pasoPos = () => (ctrl ? 0 : Number(selPos.value));
  const pasoGiro = () => (ctrl ? 0 : Number(selGiro.value));

  const envio = crearEnvio({ c, ed, decir }); // the moves of a drag, and the batch that makes it one undo step

  // ---- the gizmo's drags (render reports them; the thing already moves on screen) ----
  // M22c: dragging the primary with 2+ selected mirrors the same translation to the rest, live, and commits them
  // all with one shared `lote` on release — one undo step brings every one of them back.
  let grupoInicio: Map<string, Donde> | null = null;
  ed.onArrastre((fase, key, d) => {
    if (fase === "empieza") {
      arrastrado = true; cam()?.bloquear?.(true);
      if (c.estado.seleccionados.length > 1 && c.estado.seleccionados.includes(key)) {
        grupoInicio = new Map();
        for (const id of c.estado.seleccionados) { const d0 = ed.dondeEsta(id); if (d0) grupoInicio.set(id, d0); }
        envio.lote = c.nuevoLote();
      } else { grupoInicio = null; envio.lote = ""; }
    } else if (fase === "cambia") {
      envio.programar(key); mostrarDonde(d);
      if (grupoInicio?.has(key)) {
        // lote4: the tool decides how the rest follow — move: the same shift; turn / scale: the whole group turns or
        // grows around its centre as one body (the primary only gives up its x/z: the gizmo owns its turn and size)
        const modo = ed.estado().herramienta ?? "mover";
        for (const [id, dd] of transformarGrupo(grupoInicio, key, d, modo)) {
          if (id !== key) ed.poner(id, dd);
          else if (modo !== "mover") ed.poner(id, { x: dd.x, z: dd.z });
        }
      }
    } else {
      envio.terminar(); cam()?.bloquear?.(false);
      if (grupoInicio) {
        const modo = ed.estado().herramienta ?? "mover";
        for (const [id] of grupoInicio) if (id !== key) { const d2 = ed.dondeEsta(id); if (d2) c.transformar(id, modo === "mover" ? { x: d2.x, y: d2.y, z: d2.z } : d2, envio.lote); }
        decir(tx(`${grupoInicio.size} objects ${modo === "girar" ? "rotated" : modo === "escalar" ? "scaled" : "moved"} together (Ctrl+Z puts them all back at once).`, `${grupoInicio.size} objetos ${modo === "girar" ? "girados" : modo === "escalar" ? "escalados" : "movidos"} juntos (Ctrl+Z los devuelve a la vez).`));
      } else decir(tx(`${nombreDe(c.objeto(key) ?? { id: key })}: x ${fmt(d.x)} y ${fmt(d.y)} z ${fmt(d.z)} · rotation ${fmt(d.ry)}°.`, `${nombreDe(c.objeto(key) ?? { id: key })}: x ${fmt(d.x)} y ${fmt(d.y)} z ${fmt(d.z)} · giro ${fmt(d.ry)}°.`));
      grupoInicio = null; envio.lote = "";
      refrescar();
    }
  });

  // ---- grab mode (coger): the thing follows the point under the pointer ----
  function empezarAgarre(key: string): void {
    const o = c.objeto(key), antes = ed.dondeEsta(key);
    if (!o || !antes) return;
    if (o.fijado) return decir(tx("It is pinned: release it (P) before grabbing it.", "Está anclado: suéltalo (P) antes de cogerlo."));
    if (agarre) soltarAgarre(false);
    agarre = { key, antes };
    ed.sostener(key);
    cam()?.bloquear?.(true);
    decir(tx(`Grabbed ${nombreDe(o)}: move it with the mouse · wheel: rotate · Shift + wheel: scale · click: drop · Esc: put back.`, `Cogido ${nombreDe(o)}: muévelo con el ratón · rueda: girar · Mayús + rueda: escalar · clic: soltar · Esc: devolver.`));
    if (puntero) seguir(puntero.x, puntero.y);
  }
  function soltarAgarre(deseleccionar: boolean): void {
    if (!agarre) return;
    agarre = null;
    const final = envio.terminar();
    ed.sostener(null, final ?? undefined);
    cam()?.bloquear?.(false);
    if (deseleccionar) c.seleccionar("");
    decir(tx("Dropped.", "Soltado."));
  }
  function cancelarAgarre(): void {
    if (!agarre) return;
    const { key, antes } = agarre;
    agarre = null;
    const huboEnvios = envio.descartar();
    ed.poner(key, antes);
    if (huboEnvios) { c.transformar(key, antes); ed.sostener(null, antes); } else ed.sostener(null);
    cam()?.bloquear?.(false);
    decir(tx("Put back where it was.", "Devuelto a donde estaba."));
  }
  /** A point under the pointer, snapped on the ground grid (the step chosen in «Precisión»). */
  function encajar(p: Punto): Punto {
    const s = pasoPos();
    return enRejilla(p, s);
  }
  /** Grab mode and the library preview: follow the point under the pointer (snapped on the ground grid). */
  function seguir(x: number, y: number): void {
    const key = agarre?.key ?? (fantasma ? FANTASMA : null);
    const p = key ? ed.puntoBajo(x, y, key) : null;
    if (!p) return;
    const q = encajar(p);
    if (agarre) { ed.poner(agarre.key, q); envio.programar(agarre.key); const d = ed.dondeEsta(agarre.key); if (d) mostrarDonde(d); }
    else if (fantasma) { fantasma.p = q; dibujarFantasma(); }
  }
  function girarCogido(grados: number): void {
    const s = pasoGiro();
    const giro = (ry: number) => giroConPaso(ry, grados, s);
    if (fantasma) { fantasma.ry = giro(fantasma.ry); dibujarFantasma(); return; }
    if (!agarre) return;
    const d = ed.dondeEsta(agarre.key);
    if (d) { ed.poner(agarre.key, { ry: giro(d.ry) }); envio.programar(agarre.key); }
  }
  function escalarCogido(factor: number): void {
    if (fantasma) return decir(tx("It is placed at scale 1: scale it afterwards (4, or Shift + wheel while holding it).", "Se coloca a escala 1: escálalo después (4, o Mayús + rueda al cogerlo)."));
    const d = agarre && ed.dondeEsta(agarre.key);
    if (!agarre || !d) return;
    const s = (v: number) => escalaCogida(v, factor, ctrl);
    ed.poner(agarre.key, { sx: s(d.sx), sy: s(d.sy), sz: s(d.sz) });
    envio.programar(agarre.key);
  }

  // ---- the library preview: «colocar donde apuntas» ----
  const dibujarFantasma = () => {
    if (!fantasma?.p) return;
    view.place(FANTASMA, { model: fantasma.modelo, ...fantasma.p, rx: 0, ry: fantasma.ry, rz: 0, sx: 1, sy: 1, sz: 1, animate: false });
    ed.despertar();
  };
  const quitarFantasma = () => { if (fantasma) { fantasma = null; view.place(FANTASMA, null); cam()?.bloquear?.(false); ed.despertar(); } };
  function empezarFantasma(m: { id: string; nombre: string; modelo: string }): void {
    if (agarre) soltarAgarre(false);
    quitarFantasma();
    fantasma = { id: m.id, nombre: m.nombre, modelo: m.modelo, p: null, ry: 0 };
    cam()?.bloquear?.(true); // like grab mode, the preview owns the wheel
    decir(tx(`${m.nombre}: drop it where you want it (wheel: rotate · Esc: cancel).`, `${m.nombre}: suéltalo donde lo quieras (rueda: girar · Esc: cancelar).`));
    if (puntero) seguir(puntero.x, puntero.y);
  }
  function soltarFantasma(x: number, y: number): void {
    if (!fantasma) return;
    seguir(x, y);
    const f = fantasma;
    quitarFantasma();
    if (!f.p) return decir(tx("Aim at the ground or another object to place it.", "Apunta al suelo o a otro objeto para colocarlo."));
    responder(c.colocarEn(f.id, f.p, f.ry), tx(`Placed: ${f.nombre}.`, `Colocado: ${f.nombre}.`));
  }

  // ---- M22b-2 part 2, touch: a library piece is CHOSEN (not dropped in front of you); a reticle marks the centre of the view
  // and «Place here» puts the piece where the reticle points, through the same ground pick as the dragged preview. CSS only,
  // nothing per frame; built the first time a piece is chosen. Active only while the builder is open.
  let elegida: { id: string; nombre: string } | null = null;
  let mira: HTMLDivElement | null = null, repintarMira = () => {};
  function montarMira(): HTMLDivElement {
    const caja = el("div", { id: "mira-centro" });
    const retic = el("div", { className: "retic" }); retic.setAttribute("aria-hidden", "true");
    const fila = el("div", { className: "colocar-fila" }); fila.setAttribute("role", "group"); ligar(fila, "aria-label", "Place the chosen piece", "Colocar la pieza elegida");
    const bAqui = control("", { tipo: "primario" }), bNo = control("");
    bAqui.id = "colocar-aqui"; bNo.id = "colocar-no";
    const pintarMira = () => {
      const n = elegida?.nombre ?? "";
      bAqui.textContent = tx("Place here", "Colocar aquí");
      bAqui.setAttribute("aria-label", n ? tx(`Place here: ${n}, where the cross points`, `Colocar aquí: ${n}, donde apunta la cruz`) : tx("Place here", "Colocar aquí"));
      bNo.textContent = "✕"; bNo.setAttribute("aria-label", tx("Cancel placing", "Cancelar colocar")); bNo.dataset.tip = tx("Cancel placing", "Cancelar colocar");
    };
    viva(pintarMira); repintarMira = pintarMira;
    bAqui.addEventListener("click", () => colocarAqui());
    bNo.addEventListener("click", () => { quitarElegida(); decir(tx("Cancelled.", "Cancelado.")); });
    fila.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch, not a click on the world
    fila.append(bAqui, bNo); caja.append(retic, fila); caja.hidden = true;
    document.body.append(caja);
    return caja;
  }
  function elegirPieza(m: { id: string; nombre: string }): void {
    if (!abierto()) return;
    elegida = { id: m.id, nombre: m.nombre };
    mira ??= montarMira();
    abrirCajon(""); // the sheet would cover the point you aim at
    mira.hidden = false; repintarMira();
    decir(tx(`${m.nombre}: aim the cross at the ground and press «Place here».`, `${m.nombre}: apunta la cruz al suelo y pulsa «Colocar aquí».`));
    (mira.querySelector("#colocar-aqui") as HTMLButtonElement).focus({ preventScroll: true });
  }
  function quitarElegida(): void { elegida = null; if (mira) mira.hidden = true; }
  function colocarAqui(): void {
    const e = elegida, ctr = centroDe(lienzo.getBoundingClientRect());
    if (!e || !ctr) return;
    const p = ed.puntoBajo(ctr.x, ctr.y, FANTASMA);
    if (!p) return decir(tx("Aim the cross at the ground or another object to place it.", "Apunta la cruz al suelo o a otro objeto para colocarlo."));
    const r = c.colocarEn(e.id, encajar(p), 0);
    responder(r, tx(`Placed: ${e.nombre}.`, `Colocado: ${e.nombre}.`));
    if (r.ok) quitarElegida();
  }

  // ---- tools, axes, snap ----
  function elegirModo(m: Herr): Res | void {
    const r = c.modo(m); // the client tells everyone listening (escuchar → aplicarModo)
    if (r.ok && m === "coger" && !agarre && c.estado.seleccionado) empezarAgarre(c.estado.seleccionado);
    return r.ok ? undefined : r;
  }
  function aplicarModo(): void {
    const m = c.estado.modo;
    if (m !== "coger" && agarre) soltarAgarre(false);
    aplicarGizmo();
    const h = m === "mover" || m === "girar" || m === "escalar" ? m : null;
    const nomH = HERRAMIENTAS.find((x) => x[0] === h)?.[1] ?? ["", ""];
    const quieto = (m === "mover" || m === "coger") && c.objeto(c.estado.seleccionado)?.fijado === true; // EDI1: say why nothing moves, never silence
    if (abierto() && quieto) decir(tx("It is pinned: it cannot be moved. Turn (R) and scale (4) still work; release it (P) to move it.", "Está anclado: no se puede mover. Girar (R) y escalar (4) sí funcionan; suéltalo (P) para moverlo."));
    else if (abierto()) decir(m === "coger" ? tx("Grab: click an object and carry it; another click drops it.", "Coger: haz clic en un objeto y llévalo; otro clic lo suelta.") : h ? (tactil && h === "mover" ? tx("Move: drag the object with your finger.", "Mover: arrastra el objeto con el dedo.") : tx(`${nomH[0]}: drag a handle (X red, Y green, Z blue).`, `${nomH[1]}: arrastra una asa (X roja, Y verde, Z azul).`)) : tactil ? tx("Tap an object to select it.", "Toca un objeto para seleccionarlo.") : tx("Click an object to select it.", "Haz clic en un objeto para seleccionarlo."));
    refrescar();
  }
  /** The gizmo shows for the tool on the selection — a pinned thing keeps only turn and scale (EDI1: the server refuses its moves), and
   * not for «mover» on a touch screen (M22b-1: the finger drags the thing itself; handles are small and the finger hides them). */
  function aplicarGizmo(): void {
    const m = c.estado.modo, o = c.objeto(c.estado.seleccionado);
    const h = abierto() && gizmoPermitido(m, o?.fijado === true, tactil) ? m : null;
    if (ed.estado().herramienta !== h || (h && !ed.estado().cargado)) void ed.herramienta(h).then(() => programarRefresco());
  }
  function elegirEje(e: Eje | null): void {
    eje = e; ed.eje(e);
    decir(e ? tx(`Only the ${e} axis (press ${e} again for all).`, `Solo el eje ${e} (pulsa ${e} otra vez para todos).`) : tx("All axes.", "Todos los ejes."));
    refrescar();
  }
  function cambiarEspacio(): void {
    local = !local; ed.espacio(local);
    decir(local ? tx("Object axes (local).", "Ejes del objeto (local).") : tx("World axes.", "Ejes del mundo."));
    refrescar();
  }
  function aplicarPaso(): void {
    const p = pasoPos(), g = pasoGiro();
    ed.paso({ pos: p || null, grados: g || null, escala: p ? 0.1 : null });
  }
  function duplicar(): Res {
    if (agarre) soltarAgarre(false);
    trasDuplicar = true;
    const r = c.duplicar();
    if (!r.ok) trasDuplicar = false;
    return r.ok ? { ok: true } : r;
  }
  function encuadrar(): Res {
    const d = c.estado.seleccionado ? ed.dondeEsta(c.estado.seleccionado) : null;
    if (!d) return { ok: false, why: tx("select something first (click)", "selecciona algo antes (clic)") };
    const camara = cam();
    if (!camara?.frame) return { ok: false, why: tx("framing arrives with the new camera", "encuadrar llega con la cámara nueva") };
    camara.frame({ x: d.x, y: d.y + d.sy / 2, z: d.z }, Math.max(1, d.sx, d.sy, d.sz) * 1.5);
    return { ok: true };
  }
  /** Escape undoes the most transient thing first: the piece following the pointer, grab mode, the open drawer, the selection. */
  function escape(): void {
    switch (queCierraEscape({ fantasma: !!fantasma, agarre: !!agarre, cajon, seleccion: c.estado.seleccionado })) {
      case "fantasma": quitarFantasma(); return decir(tx("Cancelled.", "Cancelado."));
      case "agarre": return cancelarAgarre();
      case "cajon": return abrirCajon("");
      case "seleccion": c.seleccionar(""); return decir(tx("Nothing selected.", "Nada seleccionado."));
      default: abrir(false); decir(tx("Left build mode.", "Has salido de construir.")); // nothing left to undo: Escape leaves build mode (2026-11-11: otherwise a person stays stuck in it)
    }
  }
  const borrarSeleccion = (): Res => borrarJuntos(c);

  // ---- the inspector: real labelled inputs; Enter or leaving the field applies ----
  function aplicarCampo(i: HTMLInputElement): void {
    const id = c.estado.seleccionado, k = i.dataset.k ?? "", v = i.valueAsNumber;
    if (!id) return decir(tx("Select something first (click).", "Selecciona algo antes (clic)."));
    if (!Number.isFinite(v)) return decir(tx("That is not a number.", "Eso no es un número."));
    responder(k === "u" ? c.transformar(id, { sx: v, sy: v, sz: v }) : c.transformar(id, { [k]: v }));
  }
  /** The inspector's fields and the card's follow what is drawn (never under your cursor). */
  function mostrarDonde(d: Donde): void {
    for (const k of ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"] as const) if (document.activeElement !== campos[k].i) campos[k].i.value = fmt(d[k]);
    for (const k of ["x", "y", "z", "ry"] as const) if (document.activeElement !== tc[k]) tc[k].value = fmt(d[k]);
    const u = tamanoUniforme(d.sx, d.sy, d.sz);
    if (document.activeElement !== campos.u.i) campos.u.i.value = u;
    if (document.activeElement !== tc.u) tc.u.value = u;
  }
  /** The dock's drawers, the selection line, the inspector and the card follow the shared state. */
  function refrescar(): void {
    if (boton.hidden === c.estado.puede) boton.hidden = !c.estado.puede; // ux2-barra: the bar hides with the `hidden` attribute only
    const aviso = avisoBiblioteca(c.biblioteca, c.estado.puede);
    if (avisoLib.textContent !== aviso) avisoLib.textContent = aviso;
    ocultar(avisoLib, !aviso);
    pintarFicha();
    video.pintar();
    if (!abierto()) return;
    for (const b of botonesHerr) b.setAttribute("aria-pressed", String(b.dataset.modo === c.estado.modo));
    for (const b of botonesEje) b.setAttribute("aria-pressed", String((b.dataset.eje || null) === eje));
    botonEspacio.textContent = local ? tx("Local", "Local") : tx("World", "Mundo");
    botonEspacio.setAttribute("aria-pressed", String(local));
    const o = c.objeto(c.estado.seleccionado), cerca = o ? null : c.seleccion();
    if (cajon === "precision") {
      const texto = o ? nombreDe(o) : cerca ? tx(`Nearest object: ${nombreDe(cerca)}`, `Objeto más cercano: ${nombreDe(cerca)}`)
        : tx("No object selected or nearby.", "No hay ningún objeto seleccionado ni cerca.");
      if (objetivo.textContent !== texto) objetivo.textContent = texto;
      for (const b of pasos) b.disabled = b === marco ? !o : !o && !cerca;
    }
    const grupo = c.estado.seleccionados.length > 1 ? tx(` · ${c.estado.seleccionados.length} selected (Del deletes them together, the gizmo moves them together)`, ` · ${c.estado.seleccionados.length} seleccionados (Supr los borra juntos, el gizmo los mueve juntos)`) : "";
    sel.textContent = o ? tx(`Selected: ${nombreDe(o)} · ${o.id}${o.fijado ? " · pinned" : ""}${grupo}`, `Seleccionado: ${nombreDe(o)} · ${o.id}${o.fijado ? " · anclado" : ""}${grupo}`)
      : cerca ? tx(`Nothing selected; the buttons use the nearest one: ${nombreDe(cerca)} · ${cerca.id}`, `Nada seleccionado; los botones usan lo más cercano: ${nombreDe(cerca)} · ${cerca.id}`) : tx("Nothing selected: click an object.", "Nada seleccionado: haz clic en un objeto.");
    pintarLogica(o);
    for (const f of datos.querySelectorAll("fieldset")) f.disabled = !o;
    nombre.disabled = decorado.disabled = fijado.disabled = !o;
    const tipo = String(o?.tipo ?? "modelo");
    const suena = tipo === "sonido" || tipo === "video";
    ocultar(lSolido, !o || tipo === "sonido"); ocultar(lVisible, !o); ocultar(lTrepable, !o || !c.trepable || o.solido !== true); // «se ve al jugar» for every object (it was the card's Ajustes tab)
    ocultar(lVolumen, !o || !suena); ocultar(lAlcance, !o || !suena);
    ocultar(lGrupo, !o || !suena);
    ocultar(lRadio, !o || !suena || (o.alcance ?? "burbuja") !== "burbuja");
    ocultar(lEnlace, !o);
    area.pintar(c.area ? o : null);
    emisor.pintar(c.emisor ? o : null);
    if (!o) return;
    solido.checked = o.solido === true; trepable.checked = o.trepable === true; visible.checked = o.oculto !== true;
    if (document.activeElement !== volumen) volumen.value = String(o.volumen ?? 1);
    if (document.activeElement !== alcance) alcance.value = String(o.alcance ?? "burbuja");
    if (document.activeElement !== grupoSonido) grupoSonido.value = String(o.grupo ?? "auto");
    if (document.activeElement !== radio) radio.value = String(tipo === "sonido" ? o.sx : (o.radio ?? 8));
    if (document.activeElement !== enlace) enlace.value = String(o.enlace ?? "");
    const drawn = agarre?.key === o.id || ed.estado().arrastrando ? ed.dondeEsta(o.id) : null;
    mostrarDonde(drawn ?? (Object.fromEntries(["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"].map((k) => [k, Number(o[k])])) as Donde));
    if (document.activeElement !== nombre) nombre.value = String(o.nombre ?? "");
    decorado.checked = o.decorado === true;
    fijado.checked = o.fijado === true;
  }
  /** «Lógica» in the Inspector drawer: redrawn only when open and when something changed. */
  function pintarLogica(o: Obj | null): void {
    if (cajon !== "inspector" || !extra?.mundo) return;
    const lg = o ? logicaDeObjeto(o, extra.mundo()) : { entran: [], salen: [], piezas: [] };
    const firma = JSON.stringify(lg);
    if (firma === firmaLogica) return;
    firmaLogica = firma;
    const lista = (ul: HTMLUListElement, filas: string[], vacio: string) => ul.replaceChildren(...(filas.length ? filas : [vacio]).map((t) => el("li", { textContent: t, className: filas.length ? "" : "vacio" })));
    lista(lEntran, lg.entran, o ? tx("No trigger shows or hides it.", "Ningún disparador lo muestra ni lo oculta.") : tx("Choose an object.", "Elige un objeto."));
    lista(lSalen, lg.salen, o ? tx("No trigger starts here.", "Ningún disparador nace aquí.") : "—");
    lista(lPiezas, lg.piezas, o ? tx("No locks or counters here.", "Sin cerraduras ni contadores aquí.") : "—");
  }
  let refrescoPendiente = false;
  const programarRefresco = () => { if (!refrescoPendiente) { refrescoPendiente = true; requestAnimationFrame(() => { refrescoPendiente = false; refrescar(); }); } };

  // ---- the shared state (features/objetos/client.ts): the same for this panel, the gizmo and agents ----
  let acceso: ReturnType<typeof accesoConstruir> | undefined;
  let rechazosVistos = "";
  c.escuchar((que) => {
    if (que === "estado" || que === "hecho" || que === "rechazado") video.invalidar();
    if (que === "permiso" && c.estado.puede) acceso?.cerrar();
    if (que === "permiso" && !c.estado.puede && abierto()) abrir(false);
    if (que === "estado") hilos?.cambioObjeto();
    if (que === "seleccion") {
      const k = c.estado.seleccionado || null;
      if (agarre && agarre.key !== k) soltarAgarre(false);
      ed.seleccionar(abierto() ? k : null);
      ed.outlineVarios?.(abierto() ? c.estado.seleccionados.filter((id) => id !== k) : []);
      if (trasDuplicar && k) {
        trasDuplicar = false; // Shift+D, then the copy follows the pointer
        if (abierto()) { if (c.estado.modo !== "coger") c.modo("coger"); empezarAgarre(k); }
      }
    } else if (que === "modo") aplicarModo();
    else if (que === "rechazado") {
      trasDuplicar = false;
      if (c.estado.ultimoRechazo && (!video.el.hidden || c.estado.ultimoRechazo !== rechazosVistos)) decir(no(c.estado.ultimoRechazo));
      rechazosVistos = c.estado.ultimoRechazo;
      if (agarre) cancelarAgarre();
    }
    if (que === "seleccion" || que === "estado") aplicarGizmo();
    programarRefresco();
  });

  // ---- opening and closing ----
  function abrir(si: boolean): void {
    if (si && !c.estado.puede) { (acceso ??= accesoConstruir()).mostrar(); return; }
    acceso?.cerrar();
    panel.hidden = !si;
    if (si && c.estado.puede && extra?.hilos) hilos ??= abrirHilos(extra.hilos, () => c.lista(), cuerpos.cable);
    else { hilos?.cerrar(); hilos = undefined; }
    document.body.classList.toggle("construyendo", si); // U10: the minimap steps aside while building
    view.verOcultos?.(si);                                // U10: hidden spheres of sound show while building
    boton.setAttribute("aria-expanded", String(si));
    pintarBoton(si);
    if (si) {
      dock.focus({ preventScroll: true }); // Tab starts at the library instead of opening People.
      extra?.alAbrir?.("construir"); // T1: a mission step may ask «open Construir»
      void ed.cargar();
      if (!c.estado.modo) c.modo("mover");
      cam()?.modo?.("construir");
      ed.seleccionar(c.estado.seleccionado || null);
      aplicarPaso();
      aplicarModo();
      decir(tx("Choose an object or open the Library (+) to place one.", "Elige un objeto o abre la Biblioteca (+) para colocar uno."));
    } else {
      abrirCajon(""); // the next visit starts with the world clear: only the dock
      quitarFantasma();
      quitarElegida();
      if (agarre) soltarAgarre(false);
      void ed.herramienta(null);
      ed.seleccionar(null);
      ed.outlineVarios?.([]);
      cam()?.modo?.("juego");
    }
    refrescar();
    ed.despertar();
  }
  boton.addEventListener("click", (e) => { abrir(!abierto()); if (e.detail > 0) boton.blur(); });
  // U11: an icon (the house glyph for production, crane-tower), the words for screen readers and the tooltip
  function pintarBoton(si: boolean): void {
    const k = teclas.etiqueta("construir");
    const t = (si ? tx("Leave build mode", "Salir de Construir") : tx("Build", "Construir")) + (k ? ` (${k})` : "");
    boton.classList.add("solo-icono"); boton.dataset.tip = t;
    boton.replaceChildren(glifo(si ? "x" : "crane-tower", 20), el("span", { className: "solo-lector", textContent: t }));
  }
  pintarBoton(false);
  teclas.alCambiar(() => pintarBoton(abierto()));

  // «atrás» does one step of the builder's Escape; the key itself stays with the listener below (`cede`)
  capa({ id: "construir", rango: RANGO.modo, abierta: () => !panel.hidden, cede: () => true, cerrar: () => escape(), el: () => panel });

  // ---- keys (constructor-teclas.ts) ----
  escucharTeclas({
    c, panel, abierto, abrir, responder, ponerCtrl: (v) => { if (ctrl !== v) { ctrl = v; aplicarPaso(); } },
    eje: () => eje, elegirEje, elegirModo, cambiarEspacio, escape, duplicar, borrarSeleccion, encuadrar,
  });

  // ---- mouse on the 3D view: the left button is the builder's ----
  lienzo.addEventListener("pointerdown", (e) => {
    if (!abierto() || e.button !== 0) return;
    abajo = { x: e.clientX, y: e.clientY, gizmo: !!ed.estado().ejeBajo }; // a handle under the pointer: the gizmo takes it
    arrastrado = false;
  });
  lienzo.addEventListener("pointermove", (e) => {
    if (!abierto()) return;
    puntero = { x: e.clientX, y: e.clientY };
    if (agarre || fantasma) seguir(e.clientX, e.clientY);
    else ed.despertar(); // the handle under the pointer lights up: draw it
  });
  lienzo.addEventListener("pointerup", (e) => {
    if (!abierto() || e.button !== 0 || !abajo) return;
    const fue = abajo;
    abajo = null;
    if (fue.gizmo || arrastrado || Math.hypot(e.clientX - fue.x, e.clientY - fue.y) > CLIC_PX) return;
    if (fantasma) return soltarFantasma(e.clientX, e.clientY);
    if (agarre) return soltarAgarre(true);
    const k = ed.pick(e.clientX, e.clientY);
    if (hilos?.tocar(k)) { c.seleccionar(""); return; }
    if (e.shiftKey && k) { // M22c: Shift+click adds/removes from the selected group, without touching grab mode
      c.alternarSeleccion(k);
      decir(tx(`${c.estado.seleccionados.length} selected.`, `${c.estado.seleccionados.length} seleccionados.`));
      return;
    }
    c.seleccionar(k ?? "");
    if (k && c.estado.modo === "coger") empezarAgarre(k);
    else if (k) { const o = c.objeto(k); decir(tx(`Selected: ${o ? nombreDe(o) : k}.`, `Seleccionado: ${o ? nombreDe(o) : k}.`)); }
    else decir(tx("Nothing selected.", "Nada seleccionado."));
  });
  // lote4 + M22c: the rubber band over the empty world (constructor-seleccion.ts)
  montarBanda({ c, ed, lienzo, cam, abierto, decir, ocupado: () => !!agarre || !!fantasma, noEsClic: () => { abajo = null; }, soltarHilos: () => hilos?.tocar(null) });

  // the wheel is the camera's, except while something follows the pointer: then it turns (Shift: scales) it
  lienzo.addEventListener("wheel", (e) => {
    if (!abierto() || (!agarre && !fantasma)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = e.deltaY || e.deltaX; // Shift + wheel comes as a sideways wheel in some browsers
    if (!d) return;
    if (e.shiftKey) escalarCogido(d < 0 ? 1.1 : 1 / 1.1);
    else girarCogido((d < 0 ? 1 : -1) * (e.ctrlKey ? 1 : pasoGiro() || 15));
  }, { passive: false });
  // touch: a finger on a handle, or carrying something, is the builder's — the page's walking joystick never sees it
  document.addEventListener("pointerdown", (e) => {
    if (abierto() && e.pointerType !== "mouse" && (ed.estado().arrastrando || agarre || fantasma)) e.stopPropagation();
  });

  // ---- M22b: fingers on a thing (constructor-dedo.ts) ----
  montarDedo({
    c, ed, lienzo, cam, abierto, decir, envio, pasoPos, mostrarDonde, abrirCajon, refrescar,
    ocupado: () => !!agarre || !!fantasma, primerToque: () => { if (!tactil) { tactil = true; aplicarGizmo(); } },
    marcarArrastre: () => { arrastrado = true; }, soltarHilos: () => hilos?.tocar(null),
  });

  // ---- the object card (constructor-ficha.ts) ----
  const { tc, ranura, pintarFicha, olvidarFicha } = montarFicha({
    c, extra, abierto, decir, estado, viva, boton2, aplicarCampo, elegirModo, duplicar, borrarSeleccion,
  });

  // ---- U10: a double click on a thing while playing opens Construir with it selected (the quick way in) ----
  lienzo.addEventListener("dblclick", (e) => {
    if (abierto() || !c.estado.puede) return;
    const k = ed.pick(e.clientX, e.clientY);
    if (!k) return;
    abrir(true); c.seleccionar(k);
    const o = c.objeto(k); decir(tx(`Selected: ${o ? nombreDe(o) : k}. Drag the coloured handles to move it; «Delete» removes it.`, `Seleccionado: ${o ? nombreDe(o) : k}. Arrastra las asas de colores para moverlo; «Borrar» lo quita.`));
  });

  // who may build can change (H3 will give roles); the nearest thing changes as you walk
  cadaVisible(() => { if (!c.estado.puede && abierto()) abrir(false); refrescar(); }, 500);
  refrescar(); // set the button's visibility and the library's warning right away (not after the first tick)
  // the language changed: re-set what is read once, drop the signatures that skip a redraw, and draw again
  alCambiarIdioma(() => {
    for (const f of alIdioma) f();
    hilos?.refrescar();
    botonEspacio.textContent = local ? tx("Local", "Local") : tx("World", "Mundo");
    firmaLogica = ""; olvidarFicha(); pintarBoton(abierto()); refrescar();
  });

  // C3: «Ir» in the map, when you may build and the builder is open, selects that object so its card opens by itself
  return {
    alIr: (donde) => { const sitio = seleccionarAlIr(c.estado.puede, abierto(), !!c.objeto(donde.id)); if (sitio) c.seleccionar(donde.id); return sitio; },
    // MIS-240: from the map's selection, «Editar»: open Construir on that object (selected, camera on it, its card showing)
    puedeEditar: (id) => c.estado.puede && !!c.objeto(id),
    editar: (id) => {
      const o = id ? c.objeto(id) : null;
      if (!c.estado.puede || !o) return false;
      if (!abierto()) abrir(true);
      abrirCajon(""); c.seleccionar(id);
      mirarObjeto(id);
      decir(tx(`Editing ${nombreDe(o)}: its card is on the right; move, rotate or scale.`, `Editando ${nombreDe(o)}: su tarjeta está a la derecha; mueve, gira o escala.`));
      return true;
    },
    irAObjeto: (id) => (c.estado.puede ? irAObjeto(id) : { ok: false, why: tx("you do not have permission to build here", "no tienes permiso para construir aquí") }),
    /** ux2-dock: where the other parts of the page put their controls — a drawer's body, the card's slot */
    cajon: (id) => cuerpos[id], ranuraFicha: ranura,
    abrirCajon: (id) => abrirCajon(id), cajonAbierto: () => cajon,
  };
}
