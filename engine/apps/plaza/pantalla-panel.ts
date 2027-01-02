// The «Screen» panel (lazy chunk): one place to put something on a video screen of the world — a link (video or web page),
// your computer's screen, a video file of yours (only played, or uploaded to stay) — and to take it off. It names the screen
// it acts on: the prompt's exact target, or a menu choice within 30 m. Its browsing may be shared (pantalla-mando.ts).
// With no video screen near, whoever may build can place one.
// Its size is edited in metres (pantalla-editar.ts); place and turn are kept. It only asks: the server decides who may do what,
// and a site is added to the world's list only after an explicit «Allow».
import { crearDialogo } from "./paneles.ts";
import { ponerAcceso } from "./marco-casa.ts";
import { liveOptions, navegacion, secciones, titleFor, uploadable, type Step, type Ajustes } from "./pantalla-pasos.ts";
import { teclas } from "./teclas.ts";
import { escribiendo } from "./escribiendo.ts";
import { ajuste, boton, botonera, campo, dosPaginas, leer, nota, parrafo, titulo, vacio, volverALista } from "./piezas.ts";
import { hayWebCodecs } from "./pantalla-red-logica.ts";
import { crearEnlacesVideo } from "./constructor-video.ts";
import type { Builder } from "./constructor-tipos.ts";
import { NUEVA, claveDe, destinoDeEnvio, destinos, cajaSinCurva, elegido, escalasPara, medidasDeMonitor, pedidoWeb } from "./pantalla-medidas.ts";
import type { Caja, Destino, Medidas } from "./pantalla-medidas.ts";
import { montarMedidas } from "./pantalla-editar.ts";
import { montarMando } from "./pantalla-mando.ts";
import { montarSuperficie } from "./pantalla-superficie.ts";
import { personalScreen } from "./pantalla-personal.ts";
import type { ControlVideo } from "../../packages/render/src/medios.ts";
import type { OpcionesSuperficie } from "./pantalla-superficie.ts";
import type { WebMando } from "./pantalla-mando.ts";
import { pantallaVacia } from "./pantalla-vacia.ts";
import { compartirFichero, compartirPestana } from "./pantalla-origen.ts";
import type { LiveShare } from "./pantalla-red.ts";
import type { montarPantalla } from "./pantalla.ts";
import { sePuedeReproducir } from "../../packages/render/src/medios.ts";
import { TOPES_MB } from "../../packages/net/src/ficheros.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import type { Pantalla, Poner } from "../../features/web/client.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden

type Res = { ok: true } | { ok: false; why: string };
export type Opciones = {
  abrirGrabacion(): void;
  cargarPeticiones(): Promise<(() => void) | void>;
  web: Omit<WebMando, "estado"> & {
    estado: { puede: boolean; monitores: boolean; mias: string[]; ultimoRechazo: string; ultimoSitio: string; ultimoHecho: string };
    pantallas(): Pantalla[];
    poner(p: Poner): Res;
    quitar(id: string): Res;
    dominioPoner(dominio: string): Res;
    alCambiar(f: (que: string) => void): unknown;
  };
  /** The world's settings as the server says: may I share, may I change who may, and the current choice. */
  mundo: {
    live?: typeof import("../../features/ficha-mundo/client.ts").ajustes.live;
    estado: { puede: boolean; compartir: boolean | null; ultimoRechazo: string };
    actual(): { compartir: "moderadores" | "todos" } | null;
    compartir(quien: "moderadores" | "todos"): Res;
    alPermiso(fn: () => void): unknown;
  };
  /** Somebody else's live share (pantalla-red.ts): a moderator may end it. */
  red: { recibida?(key: string): number; confirmar?(emision: number): boolean; liveAt(key: string): LiveShare | null; pararAjena(key: string): boolean };
  loadFullscreen(): Promise<{ openLive(key: string, closePanel: () => void): boolean }>;
  /** The screen-sharing side (pantalla.ts). */
  compartir: Pick<ReturnType<typeof montarPantalla>, "estado" | "parar" | "compartirPantalla" | "origen">;
  /** The world's objects: a video screen is one, and resizing it is the builder's own `mover`. */
  objetos: {
    estado: { ultimoRechazo: string };
    transformar(id: string, cambio: { sx: number; sy: number }): Res;
  } & Omit<OpcionesSuperficie["objetos"], "objeto"> & Pick<Builder, "objeto" | "vincularVideo">;
  view: { superficieVideo: OpcionesSuperficie["render"]; editor: { cajaPropia(key: string): Caja | null }; pantallas(): { key: string; x: number; y: number; z: number }[]; aspectoPantalla(key: string): number | undefined; controlVideo(key: string): ControlVideo | null; cam?: { yaw?(): number } };
  soltar: Pick<ReturnType<typeof import("./soltar.ts").montarSoltar>, "colocarEn" | "sustituirVideo">;
  puedeConstruir(): boolean;
  yo(): { x: number; y: number; z: number } | null;
  nombreDe(key: string): string;
  /** The other people in the world, by connection number: whom control may be handed to (the server says who may). */
  gente(): { id: number; nombre: string }[];
  /** A newly placed screen: make it big and lift it. */
  agrandar(id: string, donde: { x: number; z: number }, ry: number): void;
};

const CSS = `
#pantalla-feedback:not(:empty) { position:fixed; z-index:200; inset:max(12px,env(safe-area-inset-top)) auto auto 50%; margin:0; transform:translateX(-50%); width:max-content; max-width:86vw; border-radius:var(--n-r-marco); border:1px solid var(--n-contorno); padding:12px; color:var(--n-texto); background:var(--n-sup); overflow-wrap:anywhere; max-height:20dvh; overflow:auto; }
body:has(#pantalla-live:not([hidden])) #pantalla-feedback:not(:empty) { top:calc(76px + env(safe-area-inset-top)); }
#pantalla-panel [hidden], #pantalla-feedback:empty, .pantalla-pag p:empty { display:none; }
.pantalla-pag { overflow-wrap:anywhere; }
.pantalla-pag :is(button,input,select) { max-width:100%; min-width:0; }
.pantalla-pag select { text-overflow:ellipsis; }
.pantalla-pag .lb-casilla, .pantalla-pag .lb-campo { min-height:var(--n-control); }
.pantalla-pag .viewer :is(button,input) { --n-control:44px; min-height:44px; }
.pantalla-pag input[type=url] { width:56%; }
.pantalla-pag .lb-primario:disabled { background:var(--n-elev); color:var(--n-texto3); }
.pantalla-pag .lb-ajuste > :not(.lb-ajuste-t) { max-width:60%; }
.pantalla-pag .lb-ajuste .lb-rango input { min-width:0; min-height:var(--n-control); }
.pantalla-pag :is(section,form,div) > .lb-btn:not(.lb-botonera > *, .lb-ajuste > *) { margin:4px 0; width:100%; }
.pantalla-pag .lb-btn[aria-pressed=true]::before { content:'✓'; }
.pantalla-pag summary { min-height:var(--n-control); cursor:pointer; }
.pantalla-pag .confirmar { padding:12px; border:1px solid var(--n-contorno); }
.pantalla-pag .lb-botonera > .lb-campo { flex:1 1 180px; }
.pantalla-pag .lb-nota { margin-block:8px; }
.pantalla-pag .feedback:not(:empty) { position:sticky; top:0; z-index:1; }
`;

/** What was pasted, as an address: a bare «youtu.be/…» gets https. */
export const direccionDe = (texto: string): string => { const t = texto.trim(); return !t || /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`; };
const sitioDe = (url: string): string => { try { return new URL(url).host.replace(/^www\./, ""); } catch { return url; } };

export function montarPantallaPanel(o: Opciones) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.append(estilo);
  const abridor = document.createElement("button"); abridor.type = "button"; // crearDialogo wants the button that opens it: here it is whoever calls abrir()
  const textos: (() => void)[] = [];
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, texto?: () => string, clase = ""): HTMLElementTagNameMap[K] => {
    const e = (tag === "button" ? boton("") : tag === "p" ? clase === "nota" ? nota("") : parrafo("") : document.createElement(tag)) as HTMLElementTagNameMap[K];
    if (clase && clase !== "nota") e.classList.add(clase);
    if (texto) textos.push(() => { e.textContent = texto(); });
    return e;
  };
  const caja = (clase: string, ...hijos: Node[]) => { const s = el("div", undefined, clase); s.append(...hijos); return s; };
  const seccion = (...hijos: Node[]) => { const s = el("section"); s.append(...hijos); return s; };

  const filaAjuste = (nombre: () => string, control: HTMLElement) => {
    const row = ajuste({ nombre: nombre(), control });
    textos.push(() => { row.querySelector("label")!.textContent = nombre(); });
    return row;
  };
  const cual = el("select"); cual.id = "pantalla-cual"; cual.className = "lb-campo";
  const lCual = filaAjuste(() => tx("Destination", "Destino"), cual);
  const aCompartir = el("p", undefined, "nota"); // where a share goes, when it is not simply the chosen video screen
  const estado = el("p", undefined, "feedback"); estado.setAttribute("role", "status");
  const toast = el("div"); toast.id = "pantalla-feedback"; toast.setAttribute("role", "status"); document.body.append(toast);
  let clearToast: ReturnType<typeof setTimeout> | undefined;
  function dismiss() {
    clearTimeout(clearToast); toast.textContent = "";
    if (toast.popover) { toast.hidePopover(); toast.removeAttribute("popover"); }
  }
  function notify(message: string) {
    dismiss();
    // Keep a refusal above the modal sheet without discarding the entered address.
    if (d.abierto && typeof toast.showPopover !== "function") { estado.textContent = message; return; }
    (d.abierto ? d.dialog : document.body).append(toast);
    toast.textContent = message;
    if (d.abierto) { toast.popover = "manual"; toast.showPopover(); }
    clearToast = setTimeout(dismiss, 5500);
  }
  let step: Step = "choose", direct = false, file: File | undefined, starting = false;
  function cancelStart() {
    if (starting && !o.compartir.estado.compartiendo) o.compartir.parar();
    starting = false;
  }
  let seccionActual: Ajustes = "view";
  const target = titulo(""), info = nota("");
  info.classList.add("aviso-video"); estado.classList.add("aviso-video");
  const empty = vacio("desktop", "");
  const newWeb = el("button", () => tx("New web screen", "Nueva pantalla web"));
  const videoProbe = document.createElement("video");
  const canPlayFile = typeof Reflect.get(videoProbe, "captureStream") === "function" || typeof Reflect.get(videoProbe, "mozCaptureStream") === "function";
  // no screen near
  const ponerB = el("button", () => tx("Place a screen here", "Poner una pantalla aquí"));
  const sinPantalla = seccion(ponerB);
  // 1: a link
  const enlace = campo({ tipo: "url" }); enlace.id = "pantalla-enlace"; enlace.autocomplete = "off"; enlace.placeholder = "https://…";
  const etiqueta = filaAjuste(() => tx("Link", "Enlace"), enlace);
  const enviar = el("button", () => tx("Show everyone", "Mostrar a todos")); enviar.type = "submit";
  const formulario = el("form"); formulario.noValidate = true;
  const pregunta = el("p"), permitir = el("button", () => tx("Allow", "Permitir")), cancelar = el("button", () => tx("Cancel", "Cancelar"));
  const confirmar = caja("confirmar", pregunta, el("p", () => tx("Each visitor's browser will contact that site.", "El navegador de cada visitante contactará con ese sitio."), "nota"), botonera(permitir, cancelar));
  confirmar.setAttribute("role", "group"); confirmar.hidden = true;
  const quitar = el("button", () => tx("Remove link", "Retirar enlace"));
  const sonido = el("p", () => tx("Videos start muted. Turn on sound in the player.", "Los vídeos empiezan sin sonido. Actívalo en el reproductor."), "nota");
  sonido.classList.add("aviso-video");
  formulario.id = "pantalla-formulario"; formulario.append(etiqueta); enviar.setAttribute("form", formulario.id);
  const parteEnlace = seccion(formulario, botonera(enviar, quitar), confirmar, sonido);
  // who may share: the reason for whoever may not, the switch for whoever rules the world
  const motivo = el("p", () => tx("In this world only moderators may share.", "En este mundo solo comparten los moderadores.")); motivo.id = "pantalla-motivo";
  const access = o.mundo.live, ask = el("button"), explanation = el("p", undefined, "nota");
  const preview = el("button", () => tx("Private preview", "Vista privada"));
  const permission = seccion(botonera(ask, preview), explanation);
  preview.onclick = () => { if (!starting && !o.compartir.estado.compartiendo) void startLive(o.compartir.compartirPantalla(null)); };
  for (const n of [explanation, aCompartir]) n.classList.add("aviso-video");
  explanation.setAttribute("role", "status");
  let sentFor = "";
  function withdraw() {
    if (sentFor) access?.request(sentFor, true);
    sentFor = "";
  }
  ask.onclick = () => {
    const key = monitor()?.key;
    if (!access || !key) return;
    if (sentFor) { withdraw(); pintar(); return; }
    const result = access.request(key);
    if (result?.ok) sentFor = key;
    else estado.textContent = result?.why || tx("Not connected", "Sin conexión");
    pintar();
  };
  const quienTitulo = el("p", () => tx("Who may share:", "Quién puede compartir:")); quienTitulo.id = "pantalla-quien-titulo";
  const soloModeran = el("button", () => tx("Moderators", "Moderadores")), todos = el("button", () => tx("Everyone", "Todos"));
  soloModeran.id = "pantalla-quien-moderadores"; todos.id = "pantalla-quien-todos";
  const quien = botonera(soloModeran, todos); quien.classList.add("lb-pestanas"); quien.setAttribute("role", "group"); quien.setAttribute("aria-labelledby", quienTitulo.id);
  const parteQuien = seccion(quienTitulo, quien);
  // 2 and 3: share
  const compartirB = el("button", () => tx("Choose what to show", "Elegir qué mostrar")); compartirB.classList.add("lb-primario");
  const silent = el("input"); silent.type = "checkbox"; silent.className = "lb-casilla";
  const imageOnly = filaAjuste(() => tx("Picture only, no sound (tab required)", "Solo imagen, sin sonido (requiere una pestaña)"), silent);
  const capture = seccion(el("p", () => tx("Your browser will ask what to show. Close anything private first.", "El navegador te preguntará qué quieres mostrar. Cierra antes lo privado.")),
    el("p", () => typeof AudioEncoder === "function" ? tx("For sound, choose a tab and include its audio.", "Para incluir sonido, elige una pestaña y marca su audio.") : tx("This browser cannot send sound.", "Este navegador no puede enviar sonido.")), imageOnly, compartirB);
  const ficheroEn = el("input"); ficheroEn.type = "file"; ficheroEn.accept = "video/*"; ficheroEn.hidden = true;
  const ficheroB = el("button", () => tx("Choose video file", "Elegir archivo de vídeo"));
  const fileName = el("p"), play = el("button", () => tx("Just now", "Solo ahora")), playReason = el("p", undefined, "nota");
  const parar = el("button", () => tx("Stop sharing", "Dejar de compartir"));
  let shown: LiveShare | null = null;
  const full = el("button", () => tx("Watch full screen", "Ver a pantalla completa")); full.classList.add("lb-primario");
  const viewer = seccion(el("p", () => tx("These controls only affect you", "Estos mandos solo cambian tu vista")), full);
  viewer.className = "viewer";
  let fullscreen: Awaited<ReturnType<Opciones["loadFullscreen"]>> | undefined, loading = false, failed = false;
  function prepareFullscreen() {
    if (fullscreen || loading || failed || !d.abierto) return;
    loading = full.disabled = true;
    o.loadFullscreen().then(player => { fullscreen = player; full.disabled = false; }).catch(() => {
      failed = true;
      if (d.abierto && !viewer.hidden) estado.textContent = tx("Could not load full screen. Reopen the panel to retry.", "No se pudo cargar la pantalla completa. Vuelve a abrir el panel para reintentarlo.");
    }).finally(() => { loading = false; });
  }
  function currentScreen() {
    const m = monitor();
    return m && shown && o.red.liveAt(m.key) === shown ? m : null;
  }
  full.onclick = () => {
    const m = currentScreen();
    if (!m || !fullscreen?.openLive(m.key, d.cerrar)) {
      pintar(); estado.textContent = tx("Live video is not available now.", "El directo no está disponible ahora.");
    }
  };
  const reception = el("p", undefined, "nota");
  reception.setAttribute("role", "status");
  const confirmarImagen = el("button", () => tx("Confirm I receive this live video for missions", "Confirmar para misiones que recibo este directo"));
  confirmarImagen.addEventListener("click", () => {
    const m = currentScreen(), id = m && o.red.recibida?.(m.key);
    if (id && id === shown?.id && o.red.confirmar?.(id)) {
      confirmarImagen.hidden = true;
      heading.focus({ preventScroll: true });
      estado.textContent = tx("Declaration sent. This does not verify attention or audio.", "Declaración enviada. No acredita atención ni escucha.");
    } else { pintar(); estado.textContent = tx("Declaration not sent. Check the live video.", "Declaración no enviada. Comprueba el directo."); }
  });
  const pararAjena = el("button", () => tx("Stop the live share on this screen", "Parar lo que se comparte en esta pantalla")); pararAjena.id = "pantalla-parar-ajena";
  const temporal = el("p", () => tx("Sharing your screen or playing a file is temporary: nothing is saved, and the screen keeps its size and place.", "Compartir la pantalla o reproducir un archivo es temporal: no se guarda nada, y la pantalla conserva su tamaño y su sitio."), "nota");
  // 4: upload
  const subirB = el("button", () => tx("Keep in the world", "Dejarlo en el mundo"));
  const tope = el("p", () => tx(`.mp4 or .webm, up to ${TOPES_MB.mp4} MB.`, `.mp4 o .webm, hasta ${TOPES_MB.mp4} MB.`), "nota");
  const keepNote = el("p", undefined, "nota"); keepNote.id = "screen-file-info";
  subirB.setAttribute("aria-describedby", keepNote.id);
  const createB = el("button", () => tx("Upload video to a new screen", "Subir vídeo a una pantalla nueva"));
  let newScreen = false;
  const pausa = el("button");
  let retryOnly = false;
  const fileActions = seccion(fileName, play, playReason, temporal, subirB, keepNote, tope);
  const parteSubir = seccion(ficheroB, ficheroEn, fileActions);

  const medidas = montarMedidas(textos, (m) => medir(m), (t) => { estado.textContent = t; });
  const superficie = montarSuperficie(textos, { objetos: o.objetos, render: o.view.superficieVideo, decir: (t) => { estado.textContent = t; }, repintar: () => pintar() });
  const mando = montarMando(textos, o.web, o.gente, (t) => direccionDe(t), (t) => { pendiente = null; estado.textContent = t; }, (a) => {
    // the browser asks inside this very press: nothing may be awaited before the call
    if (a === "elegir") { go("capture"); cual.focus(); estado.textContent = tx("Choose a video screen in this list.", "Elige una pantalla de vídeo en esta lista."); return; }
    const t = envioAhora();
    if (typeof t !== "string" || o.red.liveAt(t)) return pintar();
    void startLive(compartirPestana(o.compartir, t));
  });
  const d = crearDialogo({ id: "pantalla-panel", titulo: () => titleFor(step), tecla: "", accion: "ponerEnPantalla", boton: abridor,
    alAbrir: () => reset(), alCerrar: () => {
      if (d.abierto) return;
      withdraw(); cancelStart(); file = undefined;
      if (direct && document.activeElement === document.body) {
        for (const id of ["interactuar", "accion"]) {
          const cue = document.getElementById(id);
          if (cue?.getClientRects().length) { cue.focus({ preventScroll: true }); break; }
        }
      }
    } });
  const heading = d.dialog.querySelector("h2")!; heading.tabIndex = -1;
  const personal = personalScreen(() => {
    const m = monitor();
    if (!m) return null;
    const control = o.view.controlVideo(m.key);
    return !o.red.liveAt(m.key) && puesto(m.key) && control?.panorama?.() == null ? null : control;
  });
  // Use the inspector's source selector without changing the builder's selection.
  const mirror = crearEnlacesVideo({
    get estado() { return { seleccionado: monitor()?.key ?? "", seleccionados: [], puede: o.puedeConstruir(), modo: "", ultimoRechazo: o.objetos.estado.ultimoRechazo }; },
    lista: () => o.objetos.lista(), objeto: id => o.objetos.objeto(id), vincularVideo: o.objetos.vincularVideo,
  }, () => d.abierto && step === "settings", (r, message) => { estado.textContent = r.ok ? message : r.why; });
  const mirrorBox = seccion(el("h3", () => tx("Mirror on another screen", "Repetir en otra pantalla")),
    el("p", () => tx("Choose the file to mirror here. Only world files, not live streams or web pages.", "Elige el archivo que quieres repetir aquí. Solo se repite el archivo del mundo, no los directos ni las páginas web."), "nota"), mirror.el);
  const pauseRow = filaAjuste(() => tx("Pause", "Pausa"), pausa);
  const vista = seccion(personal.section, pauseRow), forma = seccion(medidas.parte, superficie.parte, mirrorBox, newWeb, createB);
  const tools = seccion(vista, forma, parteQuien, mando.parte);
  const moderation = seccion(el("strong", () => tx("For everyone", "Para todos")), pararAjena);
  const home = seccion(viewer, reception, confirmarImagen, moderation);
  const { raiz, izq, pag } = dosPaginas(d.cuerpo, "pantalla");
  const menu = navegacion(izq, go, d.cerrar, o.abrirGrabacion, async () => {
    const open = await o.cargarPeticiones();
    if (open && d.abierto && step === "capture") open();
  });
  const volver = volverALista(raiz, "");
  volver.addEventListener("click", () => izq.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus());
  target.tabIndex = -1;
  pag.append(volver, target, estado, parar, lCual, home, parteEnlace, empty, info, motivo, permission, sinPantalla, aCompartir, capture, parteSubir, tools);
  newWeb.onclick = () => { eleccion = NUEVA; esperada = ""; go("link"); };
  function go(next: Step, seccion: Ajustes = "view") {
    cancelStart();
    step = next; seccionActual = seccion; pendiente = null; confirmar.hidden = true; mando.olvidar(); estado.textContent = "";
    if (next !== "file") { file = undefined; newScreen = false; }
    ponerAcceso(d.dialog, step === "capture" ? "ir-compartir" : "ir-pantalla");
    leer(raiz); pintar(); pag.scrollTop = 0; target.focus({ preventScroll: true });
  }
  function reset(key?: string, page: boolean | "capture" = false) {
    failed = false;
    direct = !!key; eleccion = key ? `m:${key}` : ""; esperada = ""; nueva = null;
    dismiss(); enlace.value = ""; silent.checked = false;
    pintarCual(hay());
    const m = monitor();
    go(page === "capture" ? page : page ? "settings" : m && o.red.liveAt(m.key) ? "choose" : "link");
  }
  d.dialog.addEventListener("keydown", (e) => {
    e.stopPropagation(); // typing or pressing here never moves you
    if (escribiendo(e) || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (teclas.es(e, "camara")) {
      e.preventDefault(); d.cerrar(); document.getElementById("camara-abrir")?.click();
    } else if ((step === "capture" || step === "settings") && teclas.es(e, "pantalla")) {
      e.preventDefault(); go("link");
    }
  });

  /** What was chosen in the list ("" = not yet); `esperada`: a screen just placed, chosen once it is drawn. */
  let eleccion = "", esperada = "", lista = "";
  const hay = (): Destino[] => { const p = o.yo(); return p ? destinos(p, o.view.pantallas(), o.web.pantallas()) : []; };
  /** The chosen screen; null = a new one. */
  const destino = (): Destino | null => hay().find((t) => claveDe(t) === eleccion) ?? null;
  const monitor = () => { const t = destino(); return t?.tipo === "monitor" ? t : null; };
  const nombreDestino = (t: Destino) => {
    if (t.tipo === "web") return `Web · ${t.pantalla.titulo} (${t.pantalla.id})`;
    const name = o.nombreDe(t.key);
    return name && name !== t.key ? `${name} (${t.key})` : t.key;
  };
  /** The list and the choice; it moves only if the chosen screen is gone, and says so. */
  function pintarCual(todos: Destino[]): void {
    if (esperada && todos.some((t) => claveDe(t) === esperada)) { eleccion = esperada; esperada = ""; }
    const antes = eleccion;
    eleccion = elegido(antes, todos);
    if (antes && antes !== eleccion) {
      cancelStart();
      step = "choose"; direct = false; file = undefined; newScreen = false; confirmar.hidden = true; pendiente = null; enlace.value = "";
      ponerAcceso(d.dialog, "ir-pantalla");
      estado.textContent = tx("The chosen screen is no longer nearby. Check the destination.", "La pantalla elegida ya no está cerca. Comprueba el destino.");
    }
    const opciones: [string, string][] = todos.map((t) => [claveDe(t), nombreDestino(t)]);
    if (o.web.estado.puede || eleccion === NUEVA) opciones.push([NUEVA, o.web.estado.puede ? tx("New web screen", "Nueva pantalla web") : tx("No screen selected", "Sin pantalla elegida")]);
    lCual.hidden = cual.hidden = newScreen || (direct && step !== "capture") || (step === "settings" && opciones.length < 2) || (!todos.length && (!o.web.estado.puede || step === "capture"));
    cual.disabled = direct || opciones.length < 2;
    cual.title = opciones.find(([v]) => v === eleccion)?.[1] ?? "";
    const firma = JSON.stringify(opciones);
    if (firma !== lista) { lista = firma; cual.replaceChildren(...opciones.map(([v, t]) => { const op = document.createElement("option"); op.value = v; op.textContent = t; return op; })); }
    if (cual.value !== eleccion) cual.value = eleccion;
  }
  const puesto = (key: string) => o.web.pantallas().find((p) => p.en === key);
  /** A point `m` metres ahead of where you look, and the turn that faces you from there. */
  const delante = (m: number) => { const p = o.yo() ?? { x: 0, y: 0, z: 0 }, yaw = o.view.cam?.yaw?.() ?? 0; return { donde: { x: p.x - Math.sin(yaw) * m, z: p.z - Math.cos(yaw) * m }, ry: (yaw * 180) / Math.PI }; };
  const texto = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
  /** The link shown on a destination: what sits on the video screen, or the web screen itself. */
  const enEl = (t: Destino | null) => (!t ? undefined : t.tipo === "web" ? t.pantalla : puesto(t.key));
  /** A video screen's own box, as wide as its arc when it is curved (a web page over it is drawn flat). */
  const cajaDe = (key: string): Caja | null => {
    const caja = o.view.editor.cajaPropia(key), obj = o.objetos.objeto(key);
    return caja && obj?.superficie === "curva" && !puesto(key) ? cajaSinCurva(caja, Number(obj.superficieArco)) : caja;
  };
  /** What the size fields show, or why they cannot be used here. */
  const queMedir = (t: Destino | null): { id: string; medidas: Medidas } | string | null => {
    if (!t) return null;
    if (t.tipo === "web") {
      const p = t.pantalla;
      if (p.fichero) return tx("This screen comes with the world's files: it cannot be changed from here.", "Esta pantalla viene con los archivos del mundo: desde aquí no se puede cambiar.");
      if (!o.web.estado.puede) return tx("Only the world's owners and whoever is directing may resize this screen.", "Solo los dueños del mundo y quien dirige pueden cambiar el tamaño de esta pantalla.");
      return { id: p.id, medidas: { ancho: p.ancho, alto: p.alto } };
    }
    if (!o.puedeConstruir()) return tx("Only those who may build here can resize this screen.", "Solo quien puede construir aquí puede cambiar el tamaño de esta pantalla.");
    const obj = o.objetos.objeto(t.key), caja = cajaDe(t.key);
    if (!obj || !caja) return tx("Wait until the screen is visible.", "Espera a que la pantalla se vea.");
    return { id: t.key, medidas: medidasDeMonitor(caja, { sx: Number(obj.sx), sy: Number(obj.sy) }) };
  };
  function replacementBlock(key: string) {
    const obj = o.objetos.objeto(key);
    if (puesto(key)) return tx("Remove the link first.", "Quita antes el enlace.");
    if (o.red.liveAt(key) || o.compartir.estado.compartiendo) return tx("Stop sharing first.", "Para primero el directo.");
    if (!obj || obj.tipo !== "video" || !obj.modelo || !o.view.aspectoPantalla(key)) return tx("Wait for the screen to load.", "Espera a que cargue la pantalla.");
    if (obj.fuenteVideo || o.objetos.lista().some(v => v.fuenteVideo === key)) return tx("Disconnect mirrors in Screen settings first.", "Desvincula antes las réplicas en Ajustes de pantalla.");
    return "";
  }
  function pintar(): void {
    const focused = document.activeElement;
    const cercanos = hay();
    pintarCual(cercanos);
    const t = destino(), m = monitor(), cercano = cercanos[0]?.tipo === "monitor" ? cercanos[0] : null;
    const live = m ? o.red.liveAt(m.key) : null;
    if (shown !== live) {
      if (shown && step === "choose") estado.textContent = "";
      shown = live;
    }
    const watching = step === "choose" && !!live;
    home.hidden = viewer.hidden = !watching;
    if (watching) prepareFullscreen();
    personal.paint(watching ? viewer : undefined);
    const web = o.web.estado.puede, obra = o.puedeConstruir(), c = o.compartir.estado;
    sinPantalla.hidden = !!cercano || !obra || (step !== "link" && !(step === "settings" && seccionActual === "surface"));
    if (sentFor && (sentFor !== m?.key || live)) withdraw();
    const granted = access?.allowed(m?.key) === true;
    const puedo = o.mundo.estado.compartir === true || granted, p = enEl(t);
    const name = m ? o.nombreDe(m.key) || m.key : p?.titulo;
    menu(step, seccionActual);
    texto(heading, titleFor(step)); texto(volver.lastElementChild as HTMLElement, titleFor(step));
    const settings = step === "settings", permisos = settings && seccionActual === "permissions";
    const rotulos = { ...secciones(), view: tx("Just for you", "Solo para ti") };
    heading.title = titleFor(step);
    texto(target, settings ? rotulos[seccionActual] : watching ? live.title() : newScreen ? tx("New video screen", "Nueva pantalla de vídeo")
      : step === "capture" ? tx("My screen", "Mi pantalla") : name || (step === "file" ? tx("My own video", "Mi propio vídeo")
      : step === "choose" ? tx("Watch live", "Ver el directo") : web ? tx("New web screen", "Nueva pantalla web") : tx("Link", "Enlace")));
    parteEnlace.hidden = step !== "link"; parteSubir.hidden = step !== "file"; tools.hidden = step !== "settings";
    const mia = !!p && o.web.estado.mias.includes(p.id);
    // without «dirigir» (everyone may share): a link only on a monitor that is free or already holds mine
    const enlazar = !p?.fichero && (web || (o.web.estado.monitores && !!m && (!p || mia)));
    motivo.hidden = !permisos || puedo || web;
    const restricted = !!access && !!m && !live && o.mundo.estado.compartir === false && o.mundo.actual()?.compartir === "moderadores";
    const privateOnly = step === "capture" && !puedo && !c.compartiendo && c.puede;
    preview.hidden = !privateOnly;
    preview.disabled = starting;
    permission.hidden = !privateOnly && (!restricted || (settings ? !permisos : watching));
    ask.hidden = !restricted;
    if (!restricted) texto(explanation, privateOnly && !m ? tx("Move closer to a video screen to request permission.", "Acércate a una pantalla de vídeo para pedir permiso.") : "");
    if (restricted) {
      const elsewhere = access.mine?.outcome === "allowed" && !granted;
      ask.hidden = granted || elsewhere;
      texto(ask, sentFor ? tx("Cancel request", "Cancelar solicitud") : tx("Request permission", "Pedir permiso"));
      const result = access.mine?.screen === m.key ? access.mine.outcome : null;
      texto(explanation, elsewhere ? tx("You already have permission on another screen.", "Ya tienes permiso en otra pantalla.")
        : sentFor ? tx("Waiting for a moderator. Closing cancels the request.", "Esperando a moderación. Si cierras, se cancela la solicitud.")
        : granted ? tx("Live sharing allowed here until you leave. Links are not included.", "Puedes emitir aquí hasta salir del mundo. No incluye enlaces.")
        : result === "denied" ? tx("Request denied.", "Solicitud rechazada.")
        : result === "revoked" ? tx("Permission revoked.", "Permiso retirado.")
        : result === "cancelled" ? tx("Request cancelled or expired.", "Solicitud cancelada o caducada.")
        : result === "slow" ? tx("Wait 30 seconds between requests.", "Espera 30 segundos entre solicitudes.")
        : result === "absent" ? tx("No moderator is available.", "No hay moderadores disponibles.")
        : result === "unavailable" ? tx("You cannot request this screen now.", "Ahora no puedes solicitar esta pantalla.")
        : tx("A moderator will be notified and decide. Live sharing only, until you leave.", "Quien lleva el mundo recibe un aviso y decide. Solo para directos, hasta que salgas."));
    }
    const compartida = p?.compartida === true; // its own address is not touched while everybody browses it together
    formulario.hidden = enviar.hidden = sonido.hidden = !enlazar || compartida;
    quitar.hidden = !p || p.fichero || !(web || mia);
    if (p) quitar.title = tx(`Remove «${p.titulo}» from the screen`, `Quitar «${p.titulo}» de la pantalla`);
    const envio = destinoDeEnvio(eleccion, !!cercano), sinElegir = envio === undefined;
    const reasons = liveOptions({ busy: c.compartiendo, allowed: puedo, destination: envio, display: c.puede, codecs: hayWebCodecs(), file: canPlayFile, build: obra });
    if (live) {
      reasons.capture = reasons.temporary = tx("This screen is showing a live video.", "Esta pantalla ya muestra un directo.");
      if (!obra) reasons.file = reasons.temporary;
    }
    const blocked = !quitar.hidden || !formulario.hidden ? "" : p ? tx("This link cannot be changed here.", "Aquí no puedes cambiar este enlace.")
      : granted ? tx("This permission only covers live video.", "Este permiso solo permite directos.")
      : !puedo ? tx("Only moderators may share.", "Solo pueden compartir los moderadores.") : tx("Choose an available video screen.", "Elige una pantalla de vídeo libre.");
    const noScreen = tx("Move closer to a video screen or ask someone to place one.", "Acércate a una pantalla de vídeo o pide que coloquen una.");
    const missing = step === "choose" && !live ? tx("No live video here right now.", "Ahora no hay ningún directo aquí.")
      : step === "link" && !t && !web ? noScreen : "";
    empty.hidden = !missing;
    texto(empty.querySelector("p")!, missing);
    const reason = privateOnly && !live ? tx("Only you can see the preview. You need permission to broadcast.", "Solo tú ves la vista privada. Para emitir necesitas permiso.") : reasons.capture;
    texto(info, missing ? "" : step === "link" ? blocked : step === "capture" ? reason : step === "file" ? reasons.file : "");
    capture.hidden = step !== "capture" || !!reasons.capture;
    compartirB.disabled = starting || !!reasons.capture; imageOnly.hidden = typeof envio !== "string";
    ficheroB.disabled = !!reasons.file; fileActions.hidden = !file;
    play.hidden = newScreen; play.disabled = newScreen || starting || !!reasons.temporary; playReason.hidden = newScreen || !reasons.temporary;
    texto(playReason, reasons.temporary); temporal.hidden = play.disabled;
    if (file) texto(fileName, `${file.name} · ${(file.size / 1048576).toFixed(1)} MB`);
    parar.hidden = !c.compartiendo;
    const recibida = m && o.red.recibida?.(m.key);
    const local = watching ? live?.reception?.() : null;
    reception.hidden = !local;
    if (local) texto(reception, [
      tx("On this device:", "En este dispositivo:"),
      local.drawn ? tx("Video frame drawn.", "Imagen dibujada.") : tx("Waiting for video.", "En espera de imagen."),
      local.audioQueued ? tx("Audio prepared. This does not verify listening.", "Audio preparado. No acredita que se haya oído.") : tx("No audio prepared yet.", "Aún no se ha preparado audio."),
      local.declarationSent ? tx("Declaration sent.", "Declaración enviada.") : tx("No declaration sent.", "Sin declaración enviada."),
    ].join(" "));
    confirmarImagen.hidden = !watching || !recibida || recibida !== live?.id;
    moderation.hidden = !watching || !(web || o.mundo.estado.puede);
    const actual = o.mundo.actual()?.compartir;
    soloModeran.setAttribute("aria-pressed", String(actual === "moderadores")); todos.setAttribute("aria-pressed", String(actual === "todos"));
    const replace = newScreen ? null : m;
    const block = obra && file && replace ? replacementBlock(replace.key) : "";
    subirB.hidden = tope.hidden = keepNote.hidden = !obra;
    createB.hidden = !obra || !m;
    subirB.disabled = !file || !uploadable(file) || !!block;
    texto(keepNote, block || (replace ? tx("Replaces the file on this screen. Undo in the editor.", "Sustituye el archivo de esta pantalla. Puedes deshacerlo en el editor.")
      : tx("It appears on a new screen in front of you.", "Aparece en una pantalla nueva delante de ti.")));
    const v = m && !p ? o.view.controlVideo(m.key) : null;
    pauseRow.hidden = !v;
    newWeb.hidden = !web || !t;
    vista.hidden = seccionActual !== "view"; forma.hidden = seccionActual !== "surface";
    parteQuien.hidden = !permisos || !o.mundo.estado.puede || !actual;
    if (settings) {
      const surface = !forma.hidden, browse = seccionActual === "browse";
      if (surface) {
        medidas.pintar(queMedir(t));
        superficie.pintar(m && obra ? m.key : null);
        mirror.invalidar(); mirror.pintar(); mirrorBox.hidden = mirror.el.hidden;
      }
      mando.pintar(browse && p ? { id: p.id, url: p.url } : null, { captura: c.puede && hayWebCodecs(), permitido: puedo, emitiendo: c.compartiendo, occupied: !!live, destino: typeof envio === "string" ? "video" : sinElegir ? "elegir" : "ventana" });
      const aviso = !vista.hidden && !v && personal.section.hidden ? (t ? tx("This screen has no local video controls.", "Esta pantalla no tiene controles de vídeo para tu dispositivo.") : noScreen)
        : surface && !t && !obra ? noScreen
        : browse && !p ? tx("Open a link on this screen first.", "Abre primero un enlace en esta pantalla.")
        : permisos && parteQuien.hidden && permission.hidden && motivo.hidden ? (puedo ? tx("You can share here.", "Puedes compartir aquí.") : tx("Only moderators can share here.", "Solo pueden compartir los moderadores.")) : "";
      empty.hidden = !aviso;
      texto(empty.querySelector("p")!, aviso);
    }
    aCompartir.hidden = (capture.hidden && parteSubir.hidden) || typeof envio === "string" || !puedo || c.compartiendo;
    texto(aCompartir, sinElegir ? tx("To share your screen or play a file, choose a video screen in the list.", "Para compartir la pantalla o reproducir un archivo, elige una pantalla de vídeo en la lista.") : tx("No video screen nearby. Only you can see this window.", "No hay pantallas de vídeo cerca. Solo tú verás esta ventana."));
    retryOnly = !!v?.playbackBlocked?.();
    if (v) {
      texto(pausa, retryOnly ? tx("Play", "Reproducir") : v.pausado() ? tx("Yes", "Sí") : tx("No", "No"));
      pausa.title = retryOnly ? tx("Play video on this device", "Reproducir en este dispositivo") : v.pausado() ? tx("Resume", "Reanudar") : tx("Pause", "Pausar");
      pausa.setAttribute("aria-label", pausa.title);
      if (retryOnly) pausa.removeAttribute("aria-pressed"); else pausa.setAttribute("aria-pressed", String(v.pausado()));
    }
    if (d.abierto && focused && pag.contains(focused) && focused.closest("[hidden]")) heading.focus({ preventScroll: true });
  }
  const repintar = () => { for (const f of textos) f(); pintar(); };
  alCambiarIdioma(repintar); repintar();
  cadaVisible(pintar, 500, { activo: () => d.abierto });
  o.mundo.alPermiso(() => pintar());
  access?.subscribe(() => {
    if (access.mine?.outcome !== "pending") sentFor = "";
    if (d.abierto) pintar();
    else if (access.mine?.outcome === "revoked") notify(tx("Live sharing permission revoked.", "Permiso de directo retirado."));
  });
  const elegir = (q: "moderadores" | "todos") => {
    o.mundo.estado.ultimoRechazo = "";
    const r = o.mundo.compartir(q);
    if (!r.ok) { estado.textContent = r.why; return; }
    setTimeout(() => { if (o.mundo.estado.ultimoRechazo) estado.textContent = o.mundo.estado.ultimoRechazo; pintar(); }, 600);
  };
  soloModeran.addEventListener("click", () => elegir("moderadores")); todos.addEventListener("click", () => elegir("todos"));

  /** A change of a web content on its way: how to send it again once its site is allowed, and what to say when done. */
  let pendiente: { repetir: () => void; sitio: string; hecho: () => string; action: string; id?: string } | null = null;
  /** The id of the screen a pending «new» creates, once it is there. */
  let nueva: (() => string) | null = null;
  const pedirWeb = (p: Poner, hecho: () => string): void => {
    mando.olvidar();
    const repetir = () => {
      // somebody may have shared it meanwhile: its own address is then left as it is (a resize sends the same one back)
      const ahora = o.web.pantallas().find((q) => (p.id ? q.id === p.id : !!p.en && q.en === p.en));
      if (ahora?.compartida && p.url !== ahora.propia) { pendiente = null; estado.textContent = tx("This screen is now shared: its own address was not changed.", "Esta pantalla está ahora compartida: no se ha cambiado su dirección."); return; }
      const r = o.web.poner(p); if (!r.ok) { pendiente = null; estado.textContent = r.why; }
    };
    pendiente = { repetir, sitio: "", hecho, action: "poner", id: p.id || (p.en ? puesto(p.en)?.id : undefined) };
    repetir();
  };
  /** A new source on the same destination: the video screen is not touched; a web screen keeps id, place, turn and size. */
  const mandar = (url: string): void => {
    const t = destino(), frente = delante(3), yo = o.yo() ?? { x: 0, y: 0, z: 0 }, titulo = sitioDe(url).slice(0, 40);
    const p: Poner = t?.tipo === "web" ? pedidoWeb(t.pantalla, { url, titulo })
      : { url, titulo, x: frente.donde.x, y: yo.y + 1.6, z: frente.donde.z, ...(t ? { en: t.key } : {}) };
    // a new screen becomes the chosen one once it is there
    const habia = new Set(o.web.pantallas().map((q) => q.id));
    nueva = t ? null : () => o.web.pantallas().find((q) => !habia.has(q.id) && q.propia === url)?.id ?? "";
    pedirWeb(p, () => tx("Everyone can see it now", "Ya lo ven todos"));
  };
  function medir(m: Medidas): void {
    const t = destino();
    if (!t) return;
    const hecho = () => tx(`Done: ${m.ancho} × ${m.alto} m, in the same place.`, `Hecho: ${m.ancho} × ${m.alto} m, en el mismo sitio.`);
    estado.textContent = tx("Sending…", "Enviando…");
    if (t.tipo === "web") return pedirWeb(pedidoWeb(t.pantalla, m), hecho);
    const caja = cajaDe(t.key), s = caja && escalasPara(caja, m);
    if (!s) { estado.textContent = tx("That size does not fit this screen's limits.", "Ese tamaño no cabe en los límites de esta pantalla."); return; }
    o.objetos.estado.ultimoRechazo = "";
    const r = o.objetos.transformar(t.key, s);
    if (!r.ok) { estado.textContent = r.why; return; }
    setTimeout(() => { // the server answers with a new state or a refusal
      const obj = o.objetos.objeto(t.key), igual = !!obj && Math.abs(Number(obj.sx) - s.sx) < 0.005 && Math.abs(Number(obj.sy) - s.sy) < 0.005;
      estado.textContent = o.objetos.estado.ultimoRechazo || (igual ? hecho() : tx("The server has not confirmed it yet.", "El servidor todavía no lo ha confirmado."));
      pintar();
    }, 600);
  }
  o.web.alCambiar((que) => {
    mando.alCambiar(que);
    if (nueva && que === "pantallas") { const id = nueva(); if (id) { nueva = null; eleccion = esperada = `w:${id}`; } }
    if (que === "control") { if (d.abierto) pintar(); return; }
    if (que === "pantallas") { if (d.abierto) pintar(); return; }
    if (que === "permiso") { pintar(); return; }
    if (!pendiente) return;
    if (que === "rechazado") {
      estado.textContent = o.web.estado.ultimoRechazo;
      const sitio = o.web.estado.ultimoSitio;
      if (!sitio || pendiente.sitio || !d.abierto || pendiente.action !== "poner") {
        pendiente = null; nueva = null;
        if (step === "link" || !d.abierto) { estado.textContent = ""; notify(o.web.estado.ultimoRechazo); }
        return;
      }
      pendiente.sitio = sitio;
      pregunta.textContent = tx(`Allow ${sitio} in this world?`, `¿Permitir ${sitio} en este mundo?`);
      estado.textContent = ""; confirmar.hidden = false; permitir.focus();
    } else if (que === "dominioHecho" && pendiente.sitio && confirmar.hidden) pendiente.repetir();
    else if (que === "hecho") {
      const [action, id] = o.web.estado.ultimoHecho.split(" ");
      if (action !== pendiente.action || (pendiente.id && pendiente.id !== id)) return;
      const fin = pendiente.hecho(); pendiente = null; enlace.value = "";
      if (step === "link") { d.cerrar(); notify(fin); }
      else { estado.textContent = fin; pintar(); }
    }
  });

  formulario.addEventListener("submit", (e) => {
    e.preventDefault(); if (pendiente || formulario.hidden) return;
    const url = direccionDe(enlace.value);
    if (!url) { estado.textContent = tx("Enter an address.", "Escribe una dirección."); enlace.focus(); return; }
    if (eleccion !== NUEVA && !destino()) return pintar();
    dismiss(); estado.textContent = tx("Sending…", "Enviando…"); mandar(url);
  });
  permitir.addEventListener("click", () => {
    confirmar.hidden = true; if (!pendiente?.sitio) return;
    const r = o.web.dominioPoner(pendiente.sitio);
    if (!r.ok) { pendiente = null; estado.textContent = r.why; }
  });
  cancelar.addEventListener("click", () => { confirmar.hidden = true; pendiente = null; estado.textContent = ""; enlace.focus(); });
  quitar.addEventListener("click", () => {
    const p = enEl(destino()); if (!p || pendiente) return;
    pendiente = { action: "quitar", id: p.id, repetir() {}, sitio: "", hecho: () => tx("Link removed", "Enlace retirado") };
    const r = o.web.quitar(p.id); if (!r.ok) { pendiente = null; estado.textContent = r.why; }
  });
  cual.addEventListener("change", () => { eleccion = cual.value; esperada = ""; nueva = null; confirmar.hidden = true; pendiente = null; mando.olvidar(); enlace.value = ""; estado.textContent = ""; pintar(); });
  // the browser only shows its «share» picker inside the click itself: nothing may be awaited before
  const envioAhora = () => destinoDeEnvio(eleccion, hay().some((t) => t.tipo === "monitor"));
  let attempt = 0;
  async function startLive(result: Promise<void>) {
    const current = ++attempt;
    starting = compartirB.disabled = play.disabled = true;
    estado.textContent = tx("Waiting for the source…", "Esperando el origen…");
    try { await result; } catch { /* The same recovery applies to an unreadable local source. */ }
    if (!starting || current !== attempt) return;
    starting = false;
    if (!d.abierto) return;
    const c = o.compartir.estado;
    if (c.compartiendo) return d.cerrar();
    estado.textContent = ["AbortError", "NotAllowedError"].includes(c.error)
      ? tx("Selection cancelled or denied. Nothing was shared.", "Selección cancelada o denegada. No se compartió nada.")
      : tx("Could not share. Check the source and screen.", "No se pudo compartir. Comprueba el origen y la pantalla.");
    pintar();
  }
  compartirB.addEventListener("click", () => {
    const a = envioAhora(); if (a === undefined || o.compartir.estado.compartiendo) return pintar();
    void startLive(silent.checked && a !== null ? compartirPestana(o.compartir, a) : o.compartir.compartirPantalla(a));
  });
  /** The destination of the file being picked: fixed at the press, not when the picker answers. */
  let paraFichero: string | null | undefined;
  ficheroB.addEventListener("click", () => { paraFichero = envioAhora(); ficheroEn.click(); });
  ficheroEn.addEventListener("cancel", () => { estado.textContent = tx("Selection cancelled. Nothing changed.", "Selección cancelada. No se cambió nada."); });
  ficheroEn.addEventListener("change", () => {
    file = ficheroEn.files?.[0]; ficheroEn.value = ""; estado.textContent = ""; pintar();
    if (!play.disabled) play.focus(); else if (!subirB.hidden && !subirB.disabled) subirB.focus();
    else if (file) { fileName.tabIndex = -1; fileName.focus(); }
  });
  play.addEventListener("click", () => {
    if (!file || paraFichero === undefined || paraFichero !== envioAhora() || o.compartir.estado.compartiendo) return pintar();
    void startLive(compartirFichero(o.compartir, file, paraFichero));
  });
  parar.addEventListener("click", () => { o.compartir.parar(); pintar(); });
  pararAjena.addEventListener("click", () => {
    const m = currentScreen();
    if (!m || !(o.web.estado.puede || o.mundo.estado.puede)) return pintar();
    estado.textContent = o.red.pararAjena(m.key) ? tx("Stop requested.", "Parada solicitada.") : tx("Request not sent.", "Solicitud no enviada.");
  });
  function createScreen() {
    const f = file;
    if (!f || !o.puedeConstruir() || !uploadable(f)) return;
    const sitio = delante(3);
    d.cerrar(); // the upload says each step on the page
    void o.soltar.colocarEn(f, sitio.donde, sitio.ry);
  }
  createB.addEventListener("click", () => { newScreen = true; go("file"); });
  subirB.addEventListener("click", () => {
    const f = file, key = monitor()?.key;
    if (!f || !o.puedeConstruir() || !uploadable(f)) return;
    if (newScreen || !eleccion.startsWith("m:")) return createScreen();
    if (!key) return pintar();
    const obj = o.objetos.objeto(key), aspecto = o.view.aspectoPantalla(key);
    if (!obj || !aspecto || replacementBlock(key)) return pintar();
    const anterior = `${obj.modelo}.${obj.ext}`;
    d.cerrar();
    void o.soltar.sustituirVideo(f, { pantalla: key, anterior, aspecto, vigente() {
      const current = o.objetos.objeto(key);
      return o.puedeConstruir() && !!current && `${current.modelo}.${current.ext}` === anterior && !replacementBlock(key);
    } });
  });
  ponerB.addEventListener("click", () => {
    const sitio = delante(4);
    ponerB.disabled = true;
    void o.soltar.colocarEn(pantallaVacia(tx("Screen", "Pantalla"), sePuedeReproducir), sitio.donde, sitio.ry)
      .then((id) => { if (id) { esperada = `m:${id}`; o.agrandar(id, sitio.donde, sitio.ry); } })
      .finally(() => { ponerB.disabled = false; });
  });
  pausa.addEventListener("click", () => { const m = monitor(); if (m) o.view.controlVideo(m.key)?.alternarPausa(retryOnly); pintar(); });

  return { abrir: (key?: string, page: boolean | "capture" = false) => {
    d.abrir();
    reset(key, page);
  }, get abierto() { return d.abierto; } };
}
