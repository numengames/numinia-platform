// consola-ia (consola-ia story 1): the console that shows while you are inside an AI's bubble. A low bar that does NOT stop the game (you can walk
// with it up): the AI's name, a light for what its brain does now (asleep · thinking · listening · not listening), the model's name (what its bridge
// declared, else the size class), the last three turns («Tú: …» / «Ada: …») and the buttons. Story 1 has no voice: «Escribir» opens the same box of
// «Hablar con ella» (llamar-ia.ts), whose sending, 190-byte rule and notice stay there. It appears on the server's `entras` and goes on `sales`.
//   - «Escribir» is the action `ia-escribir` of the Keymap (teclas.ts; reassignable in Settings → Controls). With no key of its own, ENTER writes to the AI while
//     you are inside a bubble that takes calls (the chat key): Shift+Enter and «/» still open the normal chat. Its button is the same verb for touch and mouse.
//   - Every change that matters is announced to a screen reader (page status region); the strip is not a live region (the chat already is).
//   - Names and turns are other people's text: they go in with textContent only.
// Where: top centre, under the row of buttons and the notices (the bottom already holds the chat on the left and the actions on the right); on a phone, also at the top (the bottom holds the joystick and the jump), with big buttons.
//   - «Record» (story 3) is the action `ia-grabar` (R by default; the same key sends, an interruptor like the proximity microphone's Hold; Esc cancels): a voice
//     message of at most 20 s for THIS AI alone. The microphone opens only while it records (voz.ts shares one capture), the first time a notice asks for a yes,
//     the page sends the clip to the world (net/voz-ia.ts) and the world hands it to that AI's connection only; what its ear understood comes back as one line.
//   - «Conversation» (story 5) is the action `ia-conversar` (an interruptor; no key by default, a button and a chip): hands free and turn by turn. The microphone
//     stays open, the pure machine of consola-ia-conversar.ts closes each turn at your silence, the clip goes as in «Record», and while the AI thinks or talks the
//     microphone is ignored; it listens again when its voice ends. It ends by itself when you leave the bubble, after REPOSO_MS of nobody talking, when the microphone
//     is lost, when you press V or when you write. Esc cancels the turn, then ends it. «Cut» (`ia-cortar`, no key by default) stops the AI at once: its voice here and, by a
//     message to its bridge (net/cortar-ia.ts), its voice there.
// This file and its words load in their own chunk, when you enter the first bubble (main.ts).
import { RANGO, capa } from "./capas.ts";
import { el } from "./dom.ts";
import { sinMarca } from "./gente-ia.ts";
import { escribiendo } from "./escribiendo.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { crearConsola, lineaModelo, luzDe, luzTexto, textos } from "./consola-ia-nucleo.ts";
import { crearOido } from "./consola-ia-oido.ts";
import { CSS_BURBUJA } from "./consola-ia-burbuja.ts";
import { REPOSO_MS, crearConversacion } from "./consola-ia-conversar.ts";
import type { Motivo } from "./consola-ia-conversar.ts";
import { vistaConsolaVR, type AccionConsolaVR, type EstadoConsolaVR, type VistaConsolaVR } from "./consola-ia-vr-logica.ts";
import * as logica from "./consola-ia-logica.ts";
import { CLIP_S, aceptarAvisoVoz, avisoVozAceptado, contador, crearGrabacion, palabrasDeLinea } from "./consola-ia-grabar.ts";
import { prepararTexto } from "../../features/llamar/client.ts";
import { TEXTO_MAX } from "../../features/llamar/feature.ts";
import type { IAPublica } from "../../features/ia/feature.ts";
import type { Teclas } from "./teclas.ts";
import type { VozIAMensaje } from "../../packages/net/src/index.ts";
import { alCambiarIdioma } from "../../packages/feature/src/idioma.ts";

import { boton, botonera, campo as crearCampo, ic, nota as crearNota, parrafo, vacio } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import { botonCerrar } from "./cerrar.ts";
import { decirALectores } from "./paneles.ts";

export const CSS_CONSOLA = CSS_BURBUJA;

type Res = { ok: boolean; why?: string };
type Chat = { alLlegar(fn: (l: { tipo: string; quien: number; texto: string }) => void): void };
export type OpcionesConsola = {
  ia: { de(quien: number): IAPublica | null; alCambiar(f: (quien: number, ficha: IAPublica | null) => void): () => void };
  chat: Chat;
  /** The page's `llamarIA`: opens the box of «Hablar con ella», says whether this AI takes calls by button, and tells each text you send. */
  llamar: {
    hablar(quien: number): Res; puede(quien: number): boolean; alEnviar(f: (ia: number, texto: string) => void): () => void;
    /** Story 8: sends a text to the AI (the 190-byte rule and the world's answer stay in llamar-ia.ts); the field of the box uses it. */
    enviar(quien: number, texto: string): Res;
    /** Story 8: the notice of the first time for a text (its words, whether it was accepted, and the yes). */
    aviso: { texto(): string; aceptado(): boolean; aceptar(): void };
  };
  teclas: Pick<Teclas, "es" | "etiqueta" | "alCambiar">;
  /** The page's voice (voz.ts): told of each voice frame that reaches you, and says a kept answer again. */
  voz: {
    alTrama(f: (m: { entidad: number; codec: number; escenario: boolean; trama: Uint8Array }) => void): () => void;
    repetir(tramas: readonly Uint8Array[], alAcabar: () => void): { parar(): void; ms: number } | null;
    /** Story 3: takes each 20 ms frame (µ-law 16 kHz) of what you say until `parar()`; opens the microphone for it and closes it again. `why` = the line for the person when it cannot. */
    grabarClip(alTrama: (u: Uint8Array) => void, alPerder?: () => void): Promise<{ ok: true; parar(): void } | { ok: false; why: string }>;
    /** Story 5: «Cut» that AI here, now: its queued voice never sounds and the frames still on their way are dropped for a moment. */
    cortarVoz(entidad: number): void;
    /** Story 5: told when the proximity microphone (V) turns on or off. */
    alMicrofono(f: (encendido: boolean) => void): () => void;
  };
  /** Story 3: the world side. `enviarClip` hands a whole clip for the AI `ia` to the server (false = no connection or the clip is empty/too long); `alLinea` hears what comes back (the AI's words about it, the world's refusals). */
  clip: { enviarClip(ia: number, tramas: readonly Uint8Array[]): boolean; /** Story 5: tell the AI `ia` to stop talking (false = no connection). */ cortar(ia: number): boolean; alLinea(f: (m: Extract<VozIAMensaje, { tipo: "linea" }>) => void): () => void };
  /** Where the notice of the first time is remembered (the page's localStorage); null = it asks every time. */
  almacen?: Pick<Storage, "getItem" | "setItem"> | null;
  /** The clock in ms (the page's `performance.now`); a test passes its own. */
  ahora?: () => number;
  /** The page's status region, for a screen reader. */
  anunciar: (texto: string) => void;
  idioma?: () => string;
  /** The name over its head (with or without the « · IA» mark), when the page knows it better than the `entras` event did. */
  nombre?: (quien: number) => string | null;
  raiz?: HTMLElement;
  /** Story 5 and 6: true while no keyboard is at hand (a headset), so the lines name no key; a phone is known by the page's profile. */
  sinTeclado?: () => boolean;
};

export function montarConsolaIA(o: OpcionesConsola) {
  const idioma = (): string | undefined => o.idioma?.();
  const t = () => textos(idioma());
  const estado = crearConsola();

  const accion = (id: string, icono?: string, tipo?: "primario"): HTMLButtonElement => {
    const b = boton("", { icono, tipo }); b.id = `consola-ia-${id}`; return b;
  };
  const nombre = el("b", { className: "nombre" }), enBurbuja = el("span", { className: "en-burbuja" });
  const titulo = el("h2", {}, nombre, " ", enBurbuja);
  const luzTxt = el("span", { className: "luz-texto" }), modelo = el("span", { className: "modelo" });
  const luz = crearNota(""); luz.append(luzTxt, modelo);
  const lista = el("ol", { className: "texto-copiable" });
  const escribir = accion("escribir", "keyboard"), cerrar = botonCerrar(); cerrar.id = "consola-ia-cerrar";
  const salir = accion("salir"), entrar = accion("entrar"); entrar.hidden = true;
  const campo = crearCampo(); campo.id = "consola-ia-texto"; campo.autocomplete = "off"; campo.enterKeyHint = "send";
  const contadorTxt = el("span", { className: "lb-cuenta", id: "consola-ia-cuenta" });
  campo.setAttribute("aria-describedby", contadorTxt.id);
  const enviarTxt = accion("texto-enviar", undefined, "primario"); enviarTxt.type = "submit";
  const campoForm = el("form", { className: "campo", id: "consola-ia-campo" }, campo, contadorTxt, enviarTxt);
  campoForm.noValidate = true; campoForm.hidden = true;
  // «⋯»: the two verbs that are not in the three big buttons (Conversation, Cut) stay one tap away
  const mas = accion("mas", "dots-three"); mas.setAttribute("aria-controls", "consola-ia-extra");
  const escuchar = accion("escuchar", "play-fill"), grabar = accion("grabar", "microphone"), cancelarG = accion("grabar-cancelar");
  const conversar = accion("conversar"), cortarB = accion("cortar");
  const grabacion = crearNota(""), convLinea = crearNota("");
  grabacion.classList.add("grabacion"); convLinea.classList.add("grabacion", "conv"); convLinea.id = "consola-ia-conversacion";
  const nota = crearNota(""); nota.classList.add("nota"); nota.hidden = true;
  const avisoTitulo = el("b"), avisoTxt = parrafo(""), avisoSi = accion("aviso-aceptar", undefined, "primario"), avisoNo = accion("aviso-no");
  const aviso = el("div", { className: "aviso-voz", id: "consola-ia-aviso-voz" }, avisoTitulo, avisoTxt, botonera(avisoNo, avisoSi));
  avisoTitulo.id = "consola-ia-aviso-titulo"; avisoTxt.id = "consola-ia-aviso-texto";
  aviso.setAttribute("role", "group"); aviso.setAttribute("aria-labelledby", avisoTitulo.id);
  avisoSi.setAttribute("aria-describedby", avisoTxt.id); aviso.hidden = true;
  const acciones = botonera(grabar, cancelarG, escuchar, escribir); acciones.id = "consola-ia-botonera";
  const extras = botonera(conversar, cortarB); extras.id = "consola-ia-extra";
  const cuerpo = el("div", { className: "cuerpo" }, lista, grabacion, convLinea, nota, aviso, campoForm, acciones, el("div", { className: "detalle" }, luz), extras, botonera(salir));
  const s = el("section", { id: "consola-ia", className: "panel-j5", hidden: true }, el("header", {}, ic("robot", 15), titulo, mas, cerrar), cuerpo);
  vestirMarco(s, { marco: "otro" });
  s.setAttribute("role", "region");
  titulo.tabIndex = -1;
  for (const root of [s, entrar]) root.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  for (const evento of ["pointerdown", "wheel"]) s.addEventListener(evento, (e) => e.stopPropagation());
  const estilo = el("style", { textContent: CSS_CONSOLA });
  const raiz = o.raiz ?? document.body;
  raiz.append(estilo, s, entrar);

  const ahora = o.ahora ?? ((): number => performance.now());
  const oido = crearOido();
  /** The answer being said again: whose it is and how to stop it. */
  let sonando: { ia: number; parar(): void } | null = null;
  let temporizador: ReturnType<typeof setTimeout> | null = null;

  const nombreDe = (ia: number, dado: string): string => sinMarca(o.nombre?.(ia) ?? dado) || dado;
  /** The key that writes: the one you chose for `ia-escribir`, else the chat key (Enter) — it writes to the AI while the console is up. */
  const teclaEscribir = (): string => o.teclas.etiqueta("ia-escribir") || o.teclas.etiqueta("chat");
  let ultimaLuz = "", visibleIa = -1, ultimoHistorial = "";
  // story 8: the box shows only when you ask for it (E, the button «Hablar con ella» inside the bubble, or any of its keys) and goes when you leave the bubble, press Esc or E again
  let abierta = -1, campoAbierto = -1, masAbierto = false, avisoParaEscribir = false;
  // story 3: the clip being recorded (frames in memory only), the microphone's hand, and the second last painted
  const grab = crearGrabacion();
  let mano: { parar(): void } | null = null, iniciando = false, segPintado = -1, pidiendoAviso = -1, ultimaNota = "";
  // story 5: the conversation (pure machine), the microphone's hand for it, the clock that keeps it in step, and which verb the notice of the first time is waiting to resume
  const conv = crearConversacion();
  const sinTeclas = (): boolean => logica.sinTeclas(document.documentElement.dataset.aparato, o.sinTeclado);
  let convMano: { parar(): void } | null = null, convIniciando = false, convReloj: ReturnType<typeof setInterval> | null = null, avisoParaConv = false, faseAnunciada = "";

  /** Story 8: show the box for the bubble you are in (idempotent). Every verb of the console opens it first, so a key or a button never works on a hidden box. */
  function abrir(ia: number): void {
    if (abierta === ia) return;
    abierta = ia; pintar(); cuerpo.scrollTop = 0;
    titulo.focus({ preventScroll: true });
  }
  /** Story 8: put the box away (E again, Esc, its ✕): a recording is thrown away, a conversation ends, a repetition stops (pintar does it when it finds no open box). */
  function cerrarBotonera(): void {
    if (abierta === -1) return;
    const c = estado.actual(), n = c ? nombreDe(c.ia, c.nombre) : "";
    if (conv.activa()) terminarConversacion("usuario");
    const devolver = s.contains(document.activeElement);
    abierta = -1; pintar();
    if (devolver) entrar.focus({ preventScroll: true });
    if (n) o.anunciar(t().cerrada.replace("{nombre}", n));
  }
  function alternar(): Res {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    if (abierta === c.ia) { cerrarBotonera(); return { ok: true }; }
    abrir(c.ia); return { ok: true };
  }
  /** The live answer ends when no frame has come for HUECO_MS: nothing else says so, so one timer repaints then (re-armed while frames keep coming). */
  function vigilarFinDeVoz(ia: number): void {
    if (temporizador) return;
    const fin = oido.terminaEn(ia, ahora());
    if (fin === null) return;
    temporizador = setTimeout(() => { temporizador = null; pintar(); vigilarFinDeVoz(ia); }, Math.max(20, fin - ahora()) + 20);
  }

  function pintar(): void {
    const c0 = estado.actual();
    if (abierta !== -1 && abierta !== c0?.ia) abierta = -1; // you left that bubble (or the other one took its place): the box goes
    const c = c0 && abierta === c0.ia ? c0 : null; // the box is drawn only while it is open
    entrar.hidden = !c0 || c !== null;
    if (!entrar.hidden) { // the pill: its robot and the words (a long name ends in «…», the whole text is the title); `data-ia` tells interactuar-anclar.ts whose head it hangs on
      const palabras = t().entrarBurbuja.replace("{nombre}", nombreDe(c0!.ia, c0!.nombre));
      if (entrar.title !== palabras) { entrar.title = palabras; entrar.replaceChildren(ic("robot", 16), el("span", { className: "palabras" }, palabras)); }
      entrar.dataset.ia = String(c0!.ia);
    }
    if (!c) {
      campoAbierto = -1; masAbierto = avisoParaConv = avisoParaEscribir = false; campo.value = "";
      if (!c0) { lista.replaceChildren(); ultimoHistorial = ""; decirNota(""); }
    }
    if (sonando && sonando.ia !== c?.ia) sonando.parar(); // you left (or closed) that console: it stops
    if (grab.grabando() && grab.paraQuien() !== c?.ia) descartarGrabacion(); // you left (or closed) that console: nothing is sent
    if (pidiendoAviso !== -1 && pidiendoAviso !== c?.ia) pidiendoAviso = -1;
    if (conv.activa() && conv.ia() !== c?.ia) terminarConversacion("salir"); // you left (or closed) that console: the microphone closes
    if (!c) { s.hidden = true; ultimaLuz = ""; visibleIa = -1; s.dataset.grabando = "0"; s.dataset.conv = ""; grabacion.hidden = true; convLinea.hidden = true; aviso.hidden = true; return; }
    const tt = t(), ficha = o.ia.de(c.ia), n = nombreDe(c.ia, c.nombre), puede = o.llamar.puede(c.ia), ahoraMs = ahora();
    const envivo = oido.hablando(c.ia, ahoraMs), l = luzDe(ficha, envivo), lPantalla = luzDe(ficha, envivo || sonando?.ia === c.ia);
    s.hidden = false;
    s.dataset.luz = lPantalla;
    s.setAttribute("aria-label", `${tt.consolaDe} ${n}`);
    nombre.textContent = n; enBurbuja.textContent = `· ${tt.enBurbuja}`; titulo.title = `${n} · ${tt.enBurbuja}`;
    luzTxt.textContent = luzTexto(lPantalla, idioma()); luz.title = tt.luzTitulo;
    const m = lineaModelo(ficha, idioma());
    modelo.textContent = m.texto ? `${tt.modelo}: ${m.texto}` : ""; modelo.hidden = !m.texto;
    const historial = JSON.stringify([c.ia, n, tt.tu, c.vueltas]);
    if (historial !== ultimoHistorial) {
      ultimoHistorial = historial;
      lista.replaceChildren(...(c.vueltas.length
        ? c.vueltas.map((v) => el("li", { className: v.de }, el("b", { textContent: v.de === "tu" ? tt.tu : n }), el("span", { className: "solo-lector", textContent: ": " }), v.texto))
        : [el("li", { className: "vacia" }, vacio("robot", tt.sinVueltas))]));
      lista.scrollTop = lista.scrollHeight;
    }
    escribir.lastElementChild!.textContent = tt.escribir; escribir.title = tt.escribirTitulo;
    const k = teclaEscribir();
    if (k) escribir.setAttribute("aria-keyshortcuts", k); else escribir.removeAttribute("aria-keyshortcuts");
    if (k && !sinTeclas()) escribir.title += ` · ${tt.escribirAyuda.replace("{tecla}", k).replace("{chat}", o.teclas.etiqueta("chat"))}`;
    salir.title = tt.cerrarTitulo; salir.textContent = tt.salir;
    // «Listen» (story 2): always one of the three buttons; with nothing kept it says so (story 8)
    const guardada = oido.guardada(c.ia, ahoraMs), suena = sonando?.ia === c.ia;
    const rotular = (b: HTMLButtonElement, texto: string, ayuda: string, tecla: string): void => {
      b.lastElementChild!.textContent = texto;
      b.title = tecla && !sinTeclas() ? `${ayuda} · ${tecla}` : ayuda;
      if (tecla) b.setAttribute("aria-keyshortcuts", tecla); else b.removeAttribute("aria-keyshortcuts");
    };
    rotular(escuchar, suena ? tt.parar : tt.escuchar, suena ? tt.pararTitulo : tt.escucharTitulo, o.teclas.etiqueta("ia-escuchar"));
    escuchar.setAttribute("aria-pressed", String(suena));
    const kGrabar = o.teclas.etiqueta("ia-grabar"), graba = grab.grabando() && grab.paraQuien() === c.ia;
    rotular(grabar, graba ? tt.enviarGrab : tt.hablar, graba ? tt.enviarGrabTitulo : tt.grabarTitulo, kGrabar);
    grabar.disabled = iniciando; grabar.classList.toggle("lb-primario", graba);
    cancelarG.hidden = !graba; cancelarG.textContent = tt.cancelarGrab; cancelarG.title = tt.cancelarGrabTitulo;
    grabacion.hidden = !graba; s.dataset.grabando = graba ? "1" : "0";
    if (graba) grabacion.textContent = (sinTeclas() ? tt.grabandoSinTeclas : tt.grabandoEstado).replace("{seg}", contador(grab.estado()?.segundos ?? 0)).replace("{max}", String(CLIP_S)).replace("{tecla}", kGrabar || tt.enviarGrab);
    aviso.hidden = pidiendoAviso !== c.ia;
    avisoTitulo.textContent = avisoParaEscribir ? tt.avisoEscribirTitulo : tt.avisoVozTitulo; avisoTxt.textContent = avisoParaEscribir ? o.llamar.aviso.texto() : tt.avisoVoz;
    avisoSi.textContent = avisoParaEscribir ? tt.aceptarEscribir : tt.aceptar; avisoNo.textContent = tt.cancelarAviso;
    // «Conversation» and «Cut» (story 5)
    const kConv = o.teclas.etiqueta("ia-conversar"), conversa = conv.activa() && conv.ia() === c.ia, rotuloC = conversa ? tt.terminarConv : tt.conversar, tituloC = conversa ? tt.terminarConvTitulo : tt.conversarTitulo;
    rotular(conversar, rotuloC, tituloC, kConv);
    conversar.disabled = convIniciando; conversar.setAttribute("aria-pressed", String(conversa));
    rotular(cortarB, tt.cortar, tt.cortarTitulo, o.teclas.etiqueta("ia-cortar"));
    const extra = (masAbierto || conversa) && !graba && aviso.hidden;
    extras.hidden = conversar.hidden = !extra; cortarB.hidden = !extra || !cortableAhora(c.ia);
    mas.hidden = graba || conversa || !aviso.hidden;
    mas.title = tt.masTitulo; mas.setAttribute("aria-label", tt.masTitulo); mas.setAttribute("aria-expanded", String(extra));
    acciones.hidden = !aviso.hidden; escuchar.hidden = graba; escribir.hidden = graba || !puede; grabar.hidden = conversa;
    campoForm.hidden = campoAbierto !== c.ia || !puede || graba || !aviso.hidden; campo.setAttribute("aria-label", tt.campoEtiqueta); campo.placeholder = tt.campoEtiqueta; enviarTxt.textContent = tt.enviarTexto;
    escribir.setAttribute("aria-expanded", String(!campoForm.hidden)); escribir.setAttribute("aria-controls", campoForm.id);
    const fase = conversa ? conv.fase() : "";
    s.dataset.conv = fase; convLinea.hidden = !conversa;
    if (conversa) convLinea.textContent = `${textoFase(fase, n)} · ${sinTeclas() ? tt.convSufijoSinTeclas : tt.convSufijo}`;
    if (fase !== faseAnunciada) { const antes = faseAnunciada; faseAnunciada = fase; if (fase && antes !== fase && antes !== "") o.anunciar(tt.convFase[fase as keyof typeof tt.convFase].replace("{nombre}", n)); }
    s.dataset.respuesta = String(guardada?.tramas ?? 0); // the frames kept: what the browser leg and the page's probe read
    s.dataset.sonando = suena ? "1" : "0";
    if (envivo) vigilarFinDeVoz(c.ia);
    // the screen reader: entering says where you are; the light changes say what the brain does (not on every repaint; a repetition has its own words)
    if (visibleIa !== c.ia) { visibleIa = c.ia; ultimaLuz = l; o.anunciar(tt.abierta.replace("{nombre}", n)); }
    else if (l !== ultimaLuz) { ultimaLuz = l; o.anunciar(`${n}: ${luzTexto(l, idioma())}`); }
  }

  estado.alCambiar(pintar);
  conv.alCambiar(pintar);
  oido.alCambiar(pintar);
  o.teclas.alCambiar(pintar);
  o.ia.alCambiar((quien, ficha) => { if (!ficha) sale(quien); else if (estado.actual()?.ia === quien) pintar(); });
  o.llamar.alEnviar((ia, texto) => estado.vuelta(ia, "tu", texto));
  o.chat.alLlegar((l) => {
    if ((l.tipo !== "cerca" && l.tipo !== "zona") || !estado.lista().includes(l.quien)) return; // only what an AI whose bubble you are in says
    estado.vuelta(l.quien, "ia", l.texto);
    if (conv.activa() && conv.ia() === l.quien) conv.texto(ahora());
    const c = estado.actual();
    if (c && c.ia === l.quien) o.anunciar(t().respondio.replace("{nombre}", nombreDe(c.ia, c.nombre)));
  });
  // the voice of an AI whose bubble you are in: kept (memory only) for «Listen». Live speech from the one being repeated takes over: the repetition stops.
  o.voz.alTrama((m) => {
    if (!estado.lista().includes(m.entidad)) return;
    if (sonando?.ia === m.entidad) sonando.parar();
    oido.trama(m.entidad, m.codec, m.trama, ahora(), m.escenario);
    if (conv.activa() && conv.ia() === m.entidad) sincronizarConversacion(); // its voice begins: the microphone is put down at once, not at the next tick
  });
  function sale(ia: number): void { oido.cierra(ia); estado.sale(ia); }

  // ---- story 5: «Conversation» and «Cut» ----
  const voz: logica.ContextoVoz = { ahora, oido, sonandoIa: () => sonando?.ia ?? null, ficha: (ia) => o.ia.de(ia), conv };
  const suenaAhora = (ia: number): boolean => logica.suenaAhora(voz, ia);
  const cortableAhora = (ia: number): boolean => logica.cortableAhora(voz, ia);
  const textoFase = (fase: string, n: string): string => logica.textoFase(fase, n, t());
  /** Keeps the machine in step with the clock: is the AI talking now (the end counts FIN_MS after its last frame, as story 2 says), and the timers. */
  function sincronizarConversacion(): void {
    if (!conv.activa()) return;
    const ms = ahora();
    conv.iaHabla(suenaAhora(conv.ia()), ms);
    const fin = conv.tic(ms);
    if (fin) terminarConversacion(fin);
  }
  function terminarConversacion(motivo: Motivo): void {
    const era = conv.activa();
    if (!conv.terminar(motivo) || !era) return;
    convMano?.parar(); convMano = null; faseAnunciada = "";
    if (convReloj) { clearInterval(convReloj); convReloj = null; }
    decirNota(t().convFin[motivo].replace("{min}", String(Math.round(REPOSO_MS / 60000))));
    pintar();
  }
  /** One 20 ms frame of the microphone under a conversation: the machine says when a turn closed, and the clip goes as in «Record». */
  function tramaConversacion(u: Uint8Array): void {
    if (!conv.activa()) return;
    const clip = conv.trama(u, ahora());
    if (!clip) return;
    const ok = o.clip.enviarClip(conv.ia(), clip);
    clip.length = 0; // the audio is not kept here either
    if (!ok) { decirNota(t().sinConexion); conv.linea(false, ahora()); }
  }
  /** «Conversation» / the key `ia-conversar`: an interruptor. First time, the notice of the voice asks for a yes; the microphone opens only now. */
  async function conversarOTerminar(): Promise<Res> {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    abrir(c.ia); plegarCampo();
    if (conv.activa()) { terminarConversacion("usuario"); return { ok: true }; }
    if (convIniciando || iniciando) return { ok: false, why: "starting" };
    if (grab.grabando()) { decirNota(t().convOcupada); return { ok: false, why: "recording" }; }
    if (!avisoVozAceptado(o.almacen === undefined ? almacenPagina() : o.almacen)) { avisoParaConv = true; pidiendoAviso = c.ia; pintar(); avisoSi.focus(); return { ok: false, why: "notice first" }; }
    const ia = c.ia, n = nombreDe(c.ia, c.nombre);
    convIniciando = true; decirNota(""); pintar();
    let h: Awaited<ReturnType<typeof o.voz.grabarClip>>;
    try { h = await o.voz.grabarClip((u) => tramaConversacion(u), () => terminarConversacion("micro")); }
    catch (e) { h = { ok: false, why: String((e as Error)?.message ?? e) }; }
    convIniciando = false;
    if (!h.ok) { decirNota(h.why); pintar(); return { ok: false, why: h.why }; }
    if (abierta !== ia || estado.actual()?.ia !== ia || conv.activa() || campoAbierto === ia) { h.parar(); pintar(); return { ok: false, why: "left" }; } // the card may have closed while the microphone opened
    convMano = h; conv.empezar(ia, ahora());
    convReloj = setInterval(sincronizarConversacion, 250); // runs hidden: a live voice conversation
    faseAnunciada = conv.fase();
    o.anunciar((sinTeclas() ? t().convEmpiezaSinTeclas : t().convEmpieza).replace("{nombre}", n));
    pintar();
    return { ok: true };
  }
  /** «Cut» / the key `ia-cortar`: that AI stops now, here (its queued voice, a repetition) and there (its bridge is told: it stops its voice and tells its brain). */
  function cortar(): Res {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    abrir(c.ia);
    const tt = t(), n = nombreDe(c.ia, c.nombre);
    if (!cortableAhora(c.ia)) { decirNota(tt.nadaQueCortar.replace("{nombre}", n)); return { ok: false, why: "nothing to cut" }; }
    sonando?.parar(); o.voz.cortarVoz(c.ia); oido.corta(c.ia, ahora());
    const ok = o.clip.cortar(c.ia);
    if (conv.activa() && conv.ia() === c.ia) conv.cancelar(ahora()); // the answer is given up: back to listening
    decirNota((ok ? tt.cortada : tt.sinConexionCorte).replace("{nombre}", n));
    pintar();
    return ok ? { ok: true } : { ok: false, why: "not sent" };
  }
  /** Esc under a conversation: first what is in the air (your turn; or the AI's answer = a cut), and only then the conversation itself. */
  function escConversacion(): void {
    const c = estado.actual();
    const r = conv.cancelar(ahora());
    if (r === "turno") { decirNota(t().turnoCancelado); pintar(); }
    else if (r === "espera") { if (c && (suenaAhora(c.ia) || o.ia.de(c.ia)?.pensando === true)) cortar(); else pintar(); }
    else terminarConversacion("usuario");
  }
  o.voz.alMicrofono((encendido) => { if (encendido && conv.activa()) terminarConversacion("voz"); });

  /** «Listen» / the key `ia-escuchar`: stop the repetition if one is sounding, else say the last answer again. One verb, an interruptor. */
  function escucharOParar(): Res {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    abrir(c.ia);
    if (sonando) { sonando.parar(); return { ok: true }; }
    const tt = t(), n = nombreDe(c.ia, c.nombre), tramas = oido.tramas(c.ia, ahora());
    if (tramas.length === 0) { decirNota(tt.nadaQueEscuchar.replace("{nombre}", n)); return { ok: false, why: "nothing to repeat" }; }
    const mio: { ia: number; parar(): void } = { ia: c.ia, parar: () => {} };
    sonando = mio;
    const r = o.voz.repetir(tramas, () => { if (sonando === mio) { sonando = null; o.anunciar(t().terminaEscucha); pintar(); } });
    if (!r) { if (sonando === mio) sonando = null; decirNota(tt.sinAudio); pintar(); return { ok: false, why: "no audio" }; }
    mio.parar = r.parar;
    o.anunciar(tt.empezaEscucha.replace("{nombre}", n));
    pintar();
    return { ok: true };
  }
  /** What came back or what happened, for the eyes (a short note under the strip) and the ears (the page's status region). */
  function decirNota(texto: string): void { ultimaNota = texto; nota.textContent = texto; nota.hidden = !texto; if (texto) o.anunciar(texto); }
  function descartarGrabacion(): void { grab.cancelar(); mano?.parar(); mano = null; segPintado = -1; }
  /** «Record» / the key `ia-grabar`: an interruptor. First time, a notice asks for a yes; then it records; the next press stops and sends. */
  async function grabarOEnviar(): Promise<Res> {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    abrir(c.ia); plegarCampo();
    if (iniciando) return { ok: false, why: "starting" };
    if (conv.activa() || convIniciando) { decirNota(t().convOcupada); return { ok: false, why: "conversation" }; }
    if (grab.grabando()) return enviarGrabacion();
    if (!avisoVozAceptado(o.almacen === undefined ? almacenPagina() : o.almacen)) { pidiendoAviso = c.ia; pintar(); avisoSi.focus(); return { ok: false, why: "notice first" }; }
    return empezarGrabacion(c.ia, nombreDe(c.ia, c.nombre));
  }
  async function empezarGrabacion(ia: number, n: string): Promise<Res> {
    const tt = t();
    iniciando = true; decirNota(""); pintar();
    let h: Awaited<ReturnType<typeof o.voz.grabarClip>>;
    try {
      grab.empezar(ia); segPintado = -1;
      h = await o.voz.grabarClip((u) => {
        if (!grab.trama(u)) { void enviarGrabacion(); return; } // at its cap: it goes by itself
        const seg = Math.floor(grab.estado()?.segundos ?? 0);
        if (seg !== segPintado) { segPintado = seg; pintar(); }
      });
    } catch (e) { h = { ok: false, why: String((e as Error)?.message ?? e) }; }
    iniciando = false;
    if (!h.ok) { grab.cancelar(); decirNota(h.why); pintar(); return { ok: false, why: h.why }; }
    if (estado.actual()?.ia !== ia || !grab.grabando()) { h.parar(); grab.cancelar(); pintar(); return { ok: false, why: "left" }; } // you left while the microphone opened
    mano = h;
    o.anunciar(tt.grabando.replace("{nombre}", n).replace("{tecla}", o.teclas.etiqueta("ia-grabar") || tt.enviarGrab));
    pintar();
    return { ok: true };
  }
  function enviarGrabacion(): Res {
    const tt = t(), c = estado.actual(), n = c ? nombreDe(c.ia, c.nombre) : "";
    mano?.parar(); mano = null;
    const clip = grab.enviar(); segPintado = -1;
    if (!clip) { decirNota(tt.sinGrabacion); pintar(); return { ok: false, why: "nothing recorded" }; }
    const ok = o.clip.enviarClip(clip.ia, clip.tramas);
    clip.tramas.length = 0; // the audio is not kept here either
    decirNota(ok ? tt.enviadoVoz.replace("{nombre}", n) : tt.sinConexion);
    pintar();
    return ok ? { ok: true } : { ok: false, why: "not sent" };
  }
  function cancelarGrabacion(): Res {
    if (!grab.grabando()) return { ok: false, why: "not recording" };
    descartarGrabacion(); decirNota(t().cancelada); pintar();
    return { ok: true };
  }
  const almacenPagina = (): Pick<Storage, "getItem" | "setItem"> | null => { try { return localStorage; } catch { return null; } };
  o.clip.alLinea((m) => {
    if (!estado.lista().includes(m.entidad)) return;
    const c = estado.lista().includes(m.entidad) ? estado.actual() : null, n = c && c.ia === m.entidad ? nombreDe(c.ia, c.nombre) : "";
    const p = palabrasDeLinea(m.codigo, m.texto, n, t());
    if (!p) return;
    if (conv.activa() && conv.ia() === m.entidad) { conv.linea(p.entendido, ahora()); if (!p.entendido) pintar(); }
    if (p.entendido) estado.vuelta(m.entidad, "tu", `${t().tuVoz} ${m.texto.trim()}`);
    if (c && c.ia === m.entidad) decirNota(p.texto);
  });
  grabar.addEventListener("click", () => { void grabarOEnviar(); });
  cancelarG.addEventListener("click", () => { cancelarGrabacion(); grabar.focus(); });
  const aceptarAviso = (): void => {
    if (avisoParaEscribir) { o.llamar.aviso.aceptar(); pidiendoAviso = -1; avisoParaEscribir = false; pintar(); escribirAbrir(); return; }
    aceptarAvisoVoz(o.almacen === undefined ? almacenPagina() : o.almacen); pidiendoAviso = -1; const paraConv = avisoParaConv; avisoParaConv = false; pintar(); void (paraConv ? conversarOTerminar() : grabarOEnviar());
  };
  const rechazarAviso = (): void => {
    const origen = avisoParaEscribir ? escribir : avisoParaConv ? conversar : grabar;
    pidiendoAviso = -1; avisoParaConv = false; avisoParaEscribir = false; pintar();
    (origen.offsetWidth ? origen : mas).focus();
  };
  // ---- story 8: «Write» unfolds a field inside the box (Enter sends, Esc folds it) ----
  function contarCampo(): void {
    const p = prepararTexto(campo.value);
    contadorTxt.textContent = `${p.bytes}/${TEXTO_MAX}`; contadorTxt.classList.toggle("pasado", p.largo); enviarTxt.disabled = p.largo;
  }
  function plegarCampo(): void {
    if (campoAbierto === -1) return;
    const devolver = campoForm.contains(document.activeElement);
    campoAbierto = -1; campo.value = ""; contarCampo(); pintar();
    if (devolver) escribir.focus();
  }
  /** «Write» / the pencil / Enter: the field unfolds in the box (the notice of the first time asks for a yes before it). */
  function escribirAbrir(): Res {
    const c = estado.actual();
    if (!c) return { ok: false, why: "no console" };
    if (!o.llamar.puede(c.ia)) { abrir(c.ia); decirNota(t().noSePuedeEscribir.replace("{nombre}", nombreDe(c.ia, c.nombre))); return { ok: false, why: "cannot call" }; }
    abrir(c.ia); terminarConversacion("escribir");
    if (grab.grabando()) { decirNota(t().escribirOcupada); return { ok: false, why: "recording" }; }
    if (!o.llamar.aviso.aceptado()) { avisoParaEscribir = true; avisoParaConv = false; pidiendoAviso = c.ia; pintar(); avisoSi.focus(); return { ok: false, why: "notice first" }; }
    campoAbierto = c.ia; decirNota(""); contarCampo(); pintar(); campo.focus();
    return { ok: true };
  }
  campo.addEventListener("input", () => { contarCampo(); });
  campo.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); plegarCampo(); } });
  campoForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const c = estado.actual();
    if (!c || campoAbierto !== c.ia) return;
    const p = prepararTexto(campo.value);
    if (!p.texto) { decirNota(t().campoVacio); campo.focus(); return; }
    const r = o.llamar.enviar(c.ia, p.texto);
    if (!r.ok) { decirNota(r.why ?? t().sinConexion); return; }
    plegarCampo(); // the server's own notice says whether the call went out; your line is already in the strip
  });
  mas.addEventListener("click", (e) => { masAbierto = !masAbierto; pintar(); if (!e.detail && masAbierto) conversar.focus(); });
  avisoSi.addEventListener("click", aceptarAviso);
  avisoNo.addEventListener("click", rechazarAviso);
  /** Story 6: what the wrist panel of a headset reads, and what its buttons ask; the bar is not drawn in a headset, the panel is. */
  const contextoVR: logica.ContextoVR = {
    ...voz, actual: () => estado.actual(), oido, grab, idioma, textos: t, nombreDe,
    iniciando: () => iniciando || convIniciando, pidiendoAviso: () => pidiendoAviso, nota: () => ultimaNota,
  };
  const estadoVR = (): EstadoConsolaVR => logica.estadoVR(contextoVR);
  function accionVR(a: AccionConsolaVR): Res {
    if (!estado.actual()) return { ok: false, why: "no console" };
    if (a !== "aceptar-aviso" && a !== "rechazar-aviso" && a !== "cancelar") abrir(estado.actual()!.ia);
    if (a === "escuchar") return escucharOParar();
    if (a === "grabar" || a === "enviar") { void grabarOEnviar(); return { ok: true }; }
    if (a === "conversar") { void conversarOTerminar(); return { ok: true }; }
    if (a === "cortar") return cortar();
    if (a === "cancelar") return cancelarGrabacion();
    if (a === "aceptar-aviso") { aceptarAviso(); return { ok: true }; }
    rechazarAviso(); return { ok: true };
  }
  escribir.addEventListener("click", () => { escribirAbrir(); });
  conversar.addEventListener("click", () => { void conversarOTerminar(); });
  cortarB.addEventListener("click", () => { cortar(); });
  escuchar.addEventListener("click", () => { escucharOParar(); });
  cerrar.addEventListener("click", () => { cerrarBotonera(); });
  salir.addEventListener("click", () => { cerrarBotonera(); });
  entrar.addEventListener("pointerdown", (e) => e.stopPropagation());
  entrar.addEventListener("click", () => { const a = estado.actual(); if (a) abrir(a.ia); entrar.blur(); });
  alCambiarIdioma(pintar);

  // Escape / back: first the recording or its notice (thrown away, nothing is sent), then the conversation, then the box.
  capa({ id: "consola-grabar", rango: RANGO.escribir, contiene: () => true, abierta: () => !!estado.actual() && (grab.grabando() || pidiendoAviso !== -1), cerrar: () => { if (grab.grabando()) cancelarGrabacion(); else rechazarAviso(); } });
  capa({ id: "consola-conversacion", rango: RANGO.modo + 2, abierta: () => !!estado.actual() && conv.activa(), cerrar: () => escConversacion() });
  capa({ id: "consola-botonera", rango: RANGO.modo + 1, abierta: () => !!estado.actual() && abierta === estado.actual()?.ia, cerrar: () => cerrarBotonera() });

  // Enter (the chat key) or the key you gave `ia-escribir`: write to the AI while you are inside a bubble that takes calls. Captured before the chat's own
  // listener; Shift+Enter, «/» and the chat button still reach the normal chat. Never while typing in a box, with a panel open, or with a button focused (Enter presses it).
  // The key of `ia-escuchar` (L by default) listens again / stops, under the same guards but with a button focused too (a letter presses nothing).
  const alTeclear = (e: KeyboardEvent): void => {
    if (conv.activa() && e.key !== "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing && escribiendo(e)) terminarConversacion("escribir"); // you started typing: the two do not mix
    const c = estado.actual();
    if (!c || pidiendoAviso !== -1 || e.repeat || e.isComposing || escribiendo(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (o.teclas.es(e, "ia-conversar")) {
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      void conversarOTerminar();
      return;
    }
    if (o.teclas.es(e, "ia-cortar")) {
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      cortar();
      return;
    }
    if (o.teclas.es(e, "ia-grabar")) {
      if (document.querySelector("dialog[open]") || document.body.classList.contains("construyendo")) return; // build mode keeps R for «rotate»
      e.preventDefault(); e.stopImmediatePropagation();
      void grabarOEnviar();
      return;
    }
    if (o.teclas.es(e, "ia-escuchar")) {
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      escucharOParar();
      return;
    }
    const propia = o.teclas.es(e, "ia-escribir"), enter = !e.shiftKey && o.teclas.es(e, "chat");
    if (!propia && !enter) return;
    const tg = e.target as Element | null;
    if (tg && tg !== document.body && tg !== document.documentElement && tg.closest?.("button, a, summary, [role=button]")) return;
    if (document.querySelector("dialog[open]") || !o.llamar.puede(c.ia)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    escribirAbrir();
  };
  addEventListener("keydown", alTeclear, true);

  return {
    entra: (ia: number, nom: string): void => {
      ultimaNota = ""; oido.limpia(ia); oido.abre(ia); estado.entra(ia, nom);
      const n = nombreDe(ia, nom);
      // On phones the button already shows the invitation in the same space as the notice.
      if (sinTeclas() && !o.sinTeclado?.()) decirALectores(t().entrarBurbuja.replace("{nombre}", n));
      else o.anunciar(t().entras.replace("{nombre}", n).replace("{tecla}", o.teclas.etiqueta("usar")));
    },
    sale: (ia: number): void => { const c = estado.actual(), n = c?.ia === ia ? nombreDe(ia, c.nombre) : ""; sale(ia); if (n) o.anunciar(t().sales.replace("{nombre}", n)); },
    /** For tests and the page's probe: the console as shown now, or null. */
    actual: () => estado.actual(),
    visible: (): boolean => !s.hidden,
    el: s,
    /** Writing to the AI from the keyboard or an agent: the same as the button. */
    escribir: escribirAbrir,
    /** Story 8: the box on and off (E and «Hablar con ella» inside the bubble), and whether it is open now. */
    abrir: (): Res => { const c = estado.actual(); if (!c) return { ok: false, why: "no console" }; abrir(c.ia); return { ok: true }; },
    alternar,
    cerrar: cerrarBotonera,
    abierta: (): boolean => abierta !== -1 && !s.hidden,
    /** «Listen» from code: the same as the button and the key (an interruptor). */
    escuchar: escucharOParar,
    /** «Record» from code: the same as the button and the key (an interruptor); `cancelarGrabacion` is Esc. */
    grabar: grabarOEnviar,
    cancelarGrabacion,
    /** «Conversation» / «Cut» from code: the same as the buttons and the keys; `fase` is the state of the turn («apagada» when there is none). */
    conversar: conversarOTerminar,
    cortar,
    fase: (): string => conv.fase(),
    /** Story 6, the headset: the panel's view of the console (rows by the state), the watch's button state (null = none, true = recording) and the verbs its buttons ask. */
    estadoVR,
    vistaVR: (): VistaConsolaVR => vistaConsolaVR(estadoVR(), t()),
    accionVR,
    grabando: (): boolean => grab.grabando(),
    /** The frames of the last spoken answer kept now for the AI shown (0 = nothing to repeat), and whether it is being said again. */
    respuesta: (): { tramas: number; sonando: boolean } => { const c = estado.actual(); return { tramas: c ? oido.guardada(c.ia, ahora())?.tramas ?? 0 : 0, sonando: sonando !== null }; },
  };
}
