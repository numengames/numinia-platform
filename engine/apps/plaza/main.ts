// The PP1 page: one plaza, your capsule, everyone else's, and the determinism probe.
import "./almacen-guarda.ts"; // M7/M8: first of all: in a frame, storage that throws (sandbox) becomes a memory copy before anything else runs; an unframed page loads nothing extra
import { editingLayout, leaveLayout } from "./autor-input.ts";
import { montarSolReal } from "./sol-real.ts";
import { mandos } from "./dueno-mando.ts";
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import { montarCapas, arriba, abiertas } from "./capas.ts";
import { montarPuertaMenu } from "./menu-juego-puerta.ts";
import { alPrimerCuadro } from "./primer-cuadro.ts"; // t_45ef2f70: what the first frame does not need waits for it
import { ponerFuentes } from "./fuentes.ts";
import { version as versionPaquete } from "../../package.json"; // only this field reaches the page (docs/VERSIONES.md)
import { STICK_MAX, BTN_JUMP, BTN_RUN, BTN_JUMP_RELEASED, BTN_IMPULSO, BTN_BAJAR, BTN_TREPAR } from "../../packages/sim/src/index.ts";
import { crearSaltoSostenido } from "./salto-sostenido.ts"; // sim 5: held = full jump, released early = shorter
import { crearControlEntrada } from "./control-entrada.ts";
import { recordado } from "./elegir-avatar-clave.ts";
import { cargarOtraVez } from "./elegir-avatar-otra-carga.ts";
import { botonesDeVuelo } from "./vuelo-teclas.ts";
import { crearReptar } from "./reptar.ts";
import { crearMandosVuelo } from "./vuelo-toque.ts"; // MOV1: the phone's hold buttons «Subir» / «Bajar» (the same bits as a held Space and Ctrl)
import { teclas, lineaDeAyuda } from "./teclas.ts";
import { CIERRE_INACTIVO, CIERRE_LLENO, CIERRE_REEMPLAZO, CIERRE_SILENCIO, CIERRE_TOPE_IP, LATIDO_MS, conReanudar, webSocketClient } from "../../packages/net/src/index.ts";
import { transporteReconectable } from "../../packages/client/src/reconexion.ts"; // U1R: a lost socket is made again (the same guest, a notice, «Retry» after a minute)
import { avisoAforo, avisoFinal, montarReconexion } from "./reconexion-ui.ts";
import { montarInactividad, textoCierre } from "./inactividad.ts"; // H1: «a person is here» in the heartbeat, the notice before an idle session closes, and why it closed
import { montarEnvioEntrada } from "./envio-entrada.ts";
import { acciones, expresionDeDados } from "./acciones-informe.ts"; // T1: dice, photo, drop, hand jump, VR body and speed leave a line in the session log
import { tx, ligar, alCambiarIdioma, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { AVISOS_EN } from "../../packages/feature/src/avisos-en.ts";
import { destellosDePantalla } from "../../packages/feature/src/destellos.ts"; // V7: the screen's flash limiter (≤ 3 per second), also asked by the view's beams, bubbles and trip lights
import { montarFormatoDistinto } from "./formato-distinto.ts"; // J2b: static on purpose: an old page whose lazy chunks are gone must still be able to say «reload»
import { estadoQA, LENTES_QA, marcaQA, qaPermitida } from "../../packages/client/src/qa.ts"; // QA1: the one switch of QA mode
import { montarAjustes, leerAjuste, ponerQaPermitida } from "./menu-ajustes.ts"; // N2: settings menu + capabilities
import { montarVozMotor, decirVoz } from "./voz-motor.ts"; // V3: the engine's own voice (queue with priorities, ducks the rest)
import { alAnunciar, decirALectores } from "./paneles.ts";
import { empujePalanca, empujeRitmo, ritmoConTecla } from "../../packages/client/src/ritmo.ts"; // the person's «Pace» on a flat screen
import { montarCiudad } from "./ciudad.ts"; // t_5cff4f06: the corner button back to the city (a world's own ciudadUrl)
import mundoPlaza from "./mundo.ajustes.json";
import { montarPulsaciones } from "./pulsaciones.ts"; // U26: a press you can see (and feel) on every button
import { crearTienda, type CachesLike } from "./manifiesto.ts";
import { carga, TOPE_CARGA_MS } from "./carga.ts"; // MVL3 step 1: fades out the 2D "Cargando" screen once the first frame is drawn
import { ClientSession, serverUrl, tomarPaseDeLaDireccion } from "../../packages/client/src/index.ts";
import { montarBucle } from "./bucle-dibujo.ts";
import { createView, haciaMundo } from "../../packages/render/src/index.ts";
import { urlDeNivel } from "../../packages/render/src/calidad.ts";
import { salidaGrafica } from "./fallo-grafico.ts"; // a lost graphics device: WebGL2 or a reload, offered on a click
import { montarFalloCarga } from "./fallo-carga.ts"; // static on purpose: with the network gone nothing more can be downloaded, and the failure notice must still show
import { boundedLoad, mountWhenLoaded, onDemand } from "./bounded-load.ts";
import { loadThenCreate, panelOnDemand } from "./enlace-espera.ts";
import { mountOnFirstAsk, waitBriefly } from "./carga-secundaria.ts";
import { conSusHojas } from "./hojas.ts";
import funciones from "../../features/cliente.ts";
import { constructor } from "../../features/objetos/client.ts";
import { chatDePagina } from "../../features/chat/client.ts";
import { montarConstructorPuerta } from "./constructor-puerta.ts"; // t_45ef2f70: the real builder (constructor.ts) lands after the first frame
import { montarReaccionClic } from "./reaccion-clic.ts"; // lote 5: a click on a moñoni makes it hop
import { sonar as sonarLocalPlaza } from "./sonar.ts";
import { montarSoltar } from "./soltar.ts";
import { montarPintarPuerta } from "./pintar-puerta.ts"; // J18b story 4 (first slice): paint a stroke from code — `__numinia.pintar.empezar / punto / soltar / cancelar`; the VR brush calls it next
import { exponer, exponerAntes, exponerSiHay, publicar } from "./escaparate-pruebas.ts";
import { conectarHud } from "./hud-personaje.ts";
import { conectarLibro } from "./libro-contexto.ts";
import { conectarListaVoz } from "./lista-mundo-voz.ts";
import { montarAvatarPuerta } from "./avatar-puerta.ts"; // H10: your avatar — house or uploaded .vrm, for every visitor
import { montarFlecha } from "./flecha.ts"; // T3: the arrow that points at the button of the current mission step
import { montarMarcoAccesos } from "./marco-accesos.ts";
import { montarGemelos } from "./gemelos.ts"; // H6: the HTML twin of the pictures placed in the world (screen readers, agents)
import { enlaceAbrible, montarEnlaces } from "./enlaces.ts"; // J4: click on a thing with a link opens it (new tab, after confirming)
import { disparadores } from "../../features/disparadores/client.ts"; // D-041: the cable — controller
import { montarCablePuerta } from "./cable-puerta.ts"; // t_45ef2f70: cable.ts lands after the first frame; was montarCable from "./cable.ts" // D-041, historias 5-6 + C: builder's live view + the cable as a sentence with blanks
import { contextoDelCable } from "../../features/disparadores/cable-contexto.ts"; // what those blanks may choose (pure)
import { movedores } from "../../features/movedores/client.ts"; // the movers a «mueve» receiver may name
import { avataresDelMundo, catalogoDeAvatares, idAvatarDe, urlAvatarDeCasa } from "./catalogo-avatares.ts"; // not "./a…": dev:lan proxies every path starting with /a to the server
import { montarChat } from "./chat.ts";
import { montarPensando } from "./ia-pensando.ts"; // t_466efdb8: the small «thinking» orb in the chat line
import { escribiendo } from "./escribiendo.ts";
import { misiones } from "../../features/misiones/client.ts";
import { montarInteraccion, construyendo } from "./interactuar.ts";
import { conectarAccesos } from "./barra-accesos.ts";
import { montarDialogoPuerta, anunciarLinea } from "./dialogo-puerta.ts";
import { ponerContextoQa } from "./tecla-q.ts";
import { montarVerNombres } from "./nombres-ver.ts";
import { crearInforme } from "./informe.ts";
import { montarLibro, ponerAvisosMundo, ponerCatalogoCasa } from "./misiones.ts";
import { anunciar, anunciarRechazo, crearDialogo } from "./paneles.ts"; // S6: the accessible text of each sound (XAUR)
import { edicionDePagina } from "./edicion-puerta.ts";
import { montarMenuBarra } from "./menu-barra.ts";
import { montarCamara } from "./camara-puerta.ts";
import "./foto.css"; // also used by direct photo links and the video screen, without opening Camera
import { abrirAjustes } from "./ajustes-puerta.ts";
import { estadoCamara } from "./menu-logica.ts";
import { crearSonidos, ponerSonidos, RUTA_TABLA } from "../../packages/render/src/audio/sonidos.ts"; // S6: the house catalogue (its table comes from /sonidos.json; the files are served by their sha256)
import { montarMapaPuerta } from "./mapa-puerta.ts"; // t_45ef2f70: the real map (mapa.ts) lands after the first frame
import { crearIrAndando, frase } from "../../packages/client/src/ir-andando.ts";
import { montarFichaPuerta } from "./ficha-puerta.ts"; // the sheet itself (ficha.ts) lands after the first frame
import { ventanas } from "./ventanas.ts"; // the open windows, in stacking order (agents and legs read them from __numinia.ventanas)
import { montarPuertas } from "./marco-puertas.ts";
import { vestirPaneles } from "./marco-casa.ts"; // the house frame of #libro and #ajustes (the dialogs of paneles.ts dress themselves)
import { avatarQueLlevas, lineaDeTu } from "./tu-logica.ts"; // «Tú»: which house avatar you wear, for its portrait
import { montarObjetivo } from "./objetivo.ts";
import { fuentesDeLucha } from "./combate-fuentes.ts";
import { montarLecturaPuerta, montarContadoresPuerta, montarAncestrosPuerta, montarCombatePuerta } from "./puertas-hud.ts";
import { montarInventarioPuerta } from "./inventario-puerta.ts";
import { inventarioCtl } from "../../features/inventario/client.ts";
import { cogibles as cogiblesCtl } from "../../features/cogibles/client.ts"; // OBJ1: `__numinia.cogibles` (lista, mias, coger, soltar) for agents and the browser legs
import { ambiente } from "../../features/entorno/client.ts";
import { interruptores as interruptoresFunciones } from "../../features/funciones/client.ts"; // f1: the world's feature switches (normas, dardos, pesca), read and flipped from `__numinia.funciones`
import { elementos } from "../../features/elementos/client.ts";
import { ajusteDeEstado, enlaceVigente } from "../../features/dardos/enlace.ts"; // dardos enlazados (E1): the setting only (a few lines); the connection is its own chunk (./dardos-enlace.ts)
import { dardos } from "../../features/dardos/client.ts"; // dardos v1: the controller; its throwing view (apps/plaza/dardos.ts) loads with the first board
import { canasta } from "../../features/canasta/client.ts"; // the hoop: its page part (apps/plaza/canasta.ts) loads with the first hoop
import { lucha } from "../../features/lucha/client.ts"; // L1: the controller (golpear); the creature is drawn by view.place like any thing
import { espejo as espejoCtl } from "../../features/espejo/client.ts"; // the controller (tiny); its card (apps/plaza/espejo.ts) loads with the first answer to «mirar»
import { pesca } from "../../features/pesca/client.ts"; // pesca v1: the controller; its HUD (apps/plaza/pesca.ts) and 3D load with the first spot

import { bienes, comprobar } from "../../features/bienes/client.ts"; // N10: goods that are yours (signed receipt), in the sheet's «Inventario»
import { ajustes as ajustesMundo } from "../../features/ficha-mundo/client.ts"; // H7: the world's settings as the server says (title, picture, default avatar, people limit)
import { fuente as fuenteCapaMundo } from "../../features/interfaz-mundo/client.ts"; // floating screens, layer 2: the world's fixed spots as the server says
import { conectarCapaMundo } from "./capa-mundo.ts";
import { dirigir } from "../../features/director/client.ts";
import { ambienteDeEscena } from "../../features/director/feature.ts";
import { describirFuncion } from "./describe-funciones.ts"; // what each piece says it does: its own chunk, fetched when asked
import { montarGentePuerta } from "./gente-puerta.ts"; // t_45ef2f70: «Gente»'s button now, its panel after the first frame
import { rumboHacia } from "./foto-nucleo.ts"; // ux2-gente: «Saludar» turns you towards them first
import { viajar } from "../../features/teletransporte/client.ts";
import { llamarPagina } from "../../features/llamar/client.ts"; // ia-llamar S11: how each AI is called and the intent behind «Hablar con ella» / E
import { montarLlamarIA } from "./llamar-ia.ts"; // ia-llamar S11: the notice and the box of «Hablar con ella», and the prompt «E: hablar con…»
import { burbujaPagina } from "../../features/burbuja/client.ts"; // ia-llamar S9: the shape of each AI's action bubble and the «entras» that flashes it
import { ojosDe } from "../../features/ia/ojos.ts"; // t_5096d6f4: the eyes of an AI by the size of its model
import { montarPresencia } from "./ia-presencia.ts"; // an AI faces the person it is with (features/burbuja `mira`)
import { iaPagina } from "../../features/ia/client.ts"; // ia-visible S3: the public card of each AI (state, who answers, what it may do)
import { lecturas } from "../../features/lectura/client.ts"; // lectura v1: paged reading (the reader: ./lectura.ts)
import { asiento } from "../../features/asiento/client.ts"; // asiento v1: sitting down for real
import { vueloDePagina } from "../../features/vuelo/client.ts";
import { crearAterrizarVR } from "../../packages/render/src/vr-aterrizar.ts"; // t_7d7e85d0: stick down on the floor while flying = land (pure, tested) // MOV1: whether this person may fly, and the take-off / landing ask
import { jetpack } from "../../features/jetpack/client.ts"; // jetpack v1: a backpack that lets you fly while worn
import { burbujas } from "../../features/burbujas/client.ts"; // burbujas v1: voice bubbles
import { volteretaDePagina } from "../../features/voltereta/client.ts"; // DSH1: the roll (the page only says which way; the server pushes)
import { interruptor as interruptorTrepar, trepaDePagina } from "../../features/trepar/client.ts"; // TRE1 (sim 11): climbing flagged faces; the page only holds the button, the simulation climbs
import { interruptor as interruptorVozIA } from "../../features/voz-ia/client.ts"; // VOZ1: the AIs' spoken voice (switch)
import type { EstadoVozIA } from "./voz-ia.ts"; // VOZ1: the page speaks what a nearby AI says (the module itself loads after the first frame)
import { baculo } from "../../features/baculo/client.ts"; // baculo v1: the Director's staff
import { dados } from "../../features/dados/client.ts"; // dados v1: dice the server rolls
import { musica as musicaPagina } from "../../features/musica/client.ts"; // PZ2: the «Music» switch in Features and the speakers (the player is a lazy chunk, musica.ts)
import { aspecto as cambioAspecto } from "../../features/aspecto/client.ts"; // PZ3: change your look: the wardrobe's menu (lazy), the blink and the «Change look» switch
import { espacios } from "../../features/espacios/client.ts"; // Y50b: own private spaces (the card is the lazy chunk apps/plaza/espacios.ts)
import { sucesos } from "../../features/sucesos/client.ts"; // Y48b: world events (the card is the lazy chunk apps/plaza/sucesos.ts)
import { contadores } from "../../features/contadores/client.ts"; // D-044: timers and counters everyone sees
import { cerraduras } from "../../features/cerradura/client.ts"; // D-042: a lock that opens with a code (keypad) or a key
import { montarCerraduraPuerta, montarHuecosPuerta } from "./cerca-puerta.ts";
import { montarClave } from "./clave.ts";
import { montarCajaClave } from "./clave-html.ts";
import { claves } from "../../features/clave/client.ts"; // C03: written answers
import { pantallasWeb } from "../../features/web/client.ts"; // N17: web screens (the controller)
import { montarWeb } from "./web.ts";
import { pantallasVideo } from "../../features/video/client.ts"; // video screens (the controller; the panel apps/plaza/video-pantalla.ts loads with the first opened screen)
import { ancestros } from "../../features/ancestros/client.ts"; // ancestros v1: the Salón de los Ancestros and the hologram of the tribute to Asimov (the controller)
import { montarVoz } from "./voz.ts";
import { subtitulosVoz } from "../../features/subtitulos/client.ts"; // V13: the notice to the speaker (server counts who reads); this is its tiny page side
import { montarSubtitulosPuerta } from "./subtitulos-puerta.ts"; // V13: voice subtitles (name + direction), loaded on first use
import { montarPantalla } from "./pantalla.ts";
import type { montarPantallaRed as MontarPantallaRed } from "./pantalla-red.ts"; // type only: the code itself is a lazy chunk
import { montarCondicionesPuerta } from "./condiciones-puerta.ts"; // condiciones/c3: the bubble of entry (only when the world's gate is on; the server decides). t_45ef2f70: its façade now (holds the page while the offer is on and the bubble is not here); the bubble itself loads after the first frame
import { montarGrabosoPuerta } from "./graboso-puerta.ts"; // M18b: the relic that records what you see (K)
// (voz-qa.ts is mounted after the first frame)
// // QA: the tester's voice, recorded in pieces and kept by the server (QA mode only)
import { icono } from "./iconos.ts";
import { rotularBoton } from "./menu-secciones-ui.ts"; // v2 paridad: the bar reads the one list of sections
import { seccion, tituloDe } from "../../packages/render/src/menu-secciones.ts";
import { gestosDePagina } from "../../features/gestos/client.ts";
import { impulsoDePagina } from "../../features/impulso/client.ts"; // the dash: the page says which way, the server decides
import { hayImpulso } from "../../packages/render/src/vr-mandos.ts"; // VRA1: the headset's stick click dashes only where the world has the piece on
import { crearRumbo } from "./impulso-rumbo.ts";
import type { Fundidor } from "../../packages/render/src/impulso-fundido.ts"; // type only (DSH3)
import type { Adelanto } from "./voltereta-adelanto.ts"; // type only (DSH3)
import type { Deslizador } from "../../packages/render/src/impulso-deslizar.ts"; // type only: the module itself loads after the first frame
import { FAVORITOS_INICIALES } from "../../features/gestos/movimientos.ts";
import { montarRuedaPuerta } from "./rueda-puerta.ts"; // the wheel itself lands after the first frame
import "./rueda.css";
import { montarXR } from "./xr.ts";
import { aplicarTema } from "./tema-mundo.ts"; // a world's look (ficha@1 `tema`): an event's colours and title face
import type { Ocultable } from "./interfaz-mundo.ts"; // a world's hidden buttons (ficha@1 `interfaz.ocultar`): «gestos» = Saludar, Bailar, Movimientos; «recoger-soltar» = Recoger, Soltar. The code is fetched only by a world that has an `interfaz`
import { montarBotonesEntrada } from "./botones-entrada.ts";
import { montarFotoPuerta } from "./foto-puerta.ts"; // t_45ef2f70: the button now, the mode (foto.ts) after the first frame or at once for a photo's link. N13: photo mode (P): hide the interface, frame, filter, PNG, share, a link to the place
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { esTactil, perfil, montarMarco } from "./perfil-aparato.ts"; // U25: the device profile (touch, small screen, VR), one answer for the whole page
import { esMovil, enZonaAndar, ZONA_ANDAR_MOVIL } from "../../packages/client/src/movil.ts"; // U24: the phone layout (apps/plaza/movil.ts) and its rules
import { montarPiezas } from "./montaje.ts";
import { PIEZAS_PAGINA } from "./montar-piezas.ts"; // after every piece import above: the modules are still evaluated in the same order
import { montarBarraAcciones, crearDibujoHud, montarTarjetaMision, montarRotuloTu, montarBotonPantallaCompleta, montarAvisoSilencio, crearSonda } from "./montar-hud.ts";

const params = new URLSearchParams(location.search);
// U25: a phone profile forced on a desktop (?aparato=movil-vertical, development or ?debug): this page becomes a frame
// that loads the world again at phone size, and starts nothing itself (no view, no connection) — it stops here.
if (montarMarco()) await new Promise<never>(() => {});
montarCapas(); // Escape and «back» have one owner (capas.ts); before any other key listener
const hud = document.getElementById("hud")!;
const url = serverUrl(location, import.meta.env.PROD); // the built page (Caddy or the engine itself) always talks to its own origin
// v9: the socket opens now, not after /status and the 3D view: its handshake (TLS + upgrade, several round trips on a headset's wifi) runs
// while the page builds the view, and the server's welcome waits in the transport until the session is there to read it.
const transport = transporteReconectable((reanuda) => webSocketClient(reanuda ? conReanudar(url) : url), { maximo: params.has("reintentos") ? Math.min(20, Math.max(1, Math.floor(Number(params.get("reintentos")) || 0) || 1)) : undefined }); // `?reintentos=<n>`: give up after n failed attempts (the e2e uses 2; default INTENTOS_MAX) // U1R: the first socket opens as always; a later one says it is the same person coming back
transport.opened.catch(() => {}); // the message for the player is set below, where the HUD is; this one only keeps the early rejection from being «unhandled»
// H1: files of things in the world come from the instance's server by their sha256 (ws://h:p -> http://h:p/a/<sha256>.glb)
const activos = new URL(url.replace(/^ws/, "http")).origin;
// M16: the zone's manifest (every file with its sha256 and size) and the files the browser already holds by hash: a reload downloads nothing it has seen
const tienda = crearTienda({ origen: activos, caches: typeof caches !== "undefined" ? (caches as unknown as CachesLike) : null });
// S6: the house sound catalogue — one small JSON from the INSTANCE'S server (`${activos}/sonidos.json`, the same
// origin the files come from: that way `dev:lan`, Caddy or a world on another host need no extra proxy rule), and
// from then on the seven notices are FILES on the «interfaz» bus with no panner. Until the table lands, `sonarCasa`
// keeps its oscillator notes, and every notice keeps its text in the live region either way (XAUR, WCAG 2.2).
const catalogoSonidos = ponerSonidos(crearSonidos({ ruta: `${activos}${RUTA_TABLA}` }));
ponerCatalogoCasa(catalogoSonidos);
alPrimerCuadro(() => catalogoSonidos.cargar().then((hay) => { // t_45ef2f70: the table (25 kB) and the notices wait for the first frame
  // the eight notices, already decoded: the first «Misión completada» does not arrive late (18 kB all together)
  if (hay) void catalogoSonidos.precargar(Object.values(catalogoSonidos.tabla()?.casa ?? {}));
}));
alPrimerCuadro(() => ponerFuentes()); // t_45ef2f70: Geist + Geist Mono (115 kB) after the first frame, not before
// S6f: the sound the SERVER decides. It starts playing only from file (what there was) and changes to the single door
// as soon as `./sonidos.ts` loads: so the 47 recipes of `sintesis.ts` stay out of the startup bundle.
type PeticionSonido = { id: string; semilla?: number; donde?: { x: number; y: number; z: number } | null; texto?: string };
let sonarServidor: (s: PeticionSonido) => boolean = (s) => catalogoSonidos.suena(s);
// H7: the world's settings (its aventura/ficha.json, served by GET /status): its name on the entry screen and the tab,
// everyone's avatar when it names one, how many fit (`aforo`). Asked once, before the first draw, but never waited for
// long: a slow or absent /status leaves the house defaults (the tab name and the look are fixed again below when it answers).
// S6f: `audio` is what the world asks of sound (R-1: one line in its ficha.json turns it on). `ambiente` = the id
// of the catalogue that sounds as a single looping bed (today «ambiente-numinia», the CC0 mattress); `ambiente_ganancia` = its
// volume (×0.042 by default, the one its author wanted); `ambiente_sintetizado` = the SYNTHESISED beds and layers that
// this world turns on by name (by default, none).
type Estado = { qa?: boolean; espacioBase?: boolean; idioma?: string; temaHud?: unknown; espejo?: unknown; dardosEnlace?: unknown; version?: string; nombre?: string; tema?: unknown; interfaz?: unknown; mapa?: unknown; avatar?: string; avatares?: unknown; aforo?: number; conectados?: number;
  audio?: { ambiente?: string | null; ambiente_ganancia?: number; ambiente_sintetizado?: string[]; avisos?: Record<string, string> } };
const estadoP: Promise<Estado | null> = fetch(`${activos}/status`).then((r) => r.json() as Promise<Estado>).catch(() => null);
const estado = await Promise.race([estadoP, new Promise<null>((ok) => setTimeout(() => ok(null), 1500))]);
const interfazTrozo = boundedLoad(() => import("./interfaz-mundo.ts"));
let interfazMundo: typeof import("./interfaz-mundo.ts") | null = estado?.interfaz ? await waitBriefly(interfazTrozo.get(), 1500) : null; // a world without `interfaz` never fetches it (the start bundle has a cap)
let ocultos: ReadonlySet<Ocultable> = interfazMundo?.ocultosDe(estado?.interfaz) ?? new Set(); // P7/P15: the buttons the world took off the screen (ficha.json → interfaz.ocultar: «gestos», «recoger-soltar»); none = all there, as ever
// QA1 (D-130): QA mode has one switch the SERVER allows (/status `qa`; a late /status still sets it). Defined here, before the first frame can report.
let qaServidor = qaPermitida(estado);
void estadoP.then((e) => { qaServidor = qaPermitida(e); ponerQaPermitida(qaServidor); if (e) ponerContextoQa(qaServidor); });
const qaAhora = () => estadoQA({ status: { qa: qaServidor }, search: location.search, ajuste: leerAjuste("qa.activa") === true });
ponerAvisosMundo(estado?.audio?.avisos); // t_d7411a07: the sound of each quest notice the world picked (ficha.json → audio.avisos)
void estadoP.then((e) => ponerAvisosMundo(e?.audio?.avisos)); // a slow /status (past the 1.5 s) still sets them
// H4: a world with an espacio base shows the line mesh drawing itself on the loading screen (apps/plaza/carga.ts); any other keeps the moon
carga.etapa("codigo");
const pintarEstadoCarga = (st: Estado | null) => { if (st?.espacioBase) carga.espacioBase(); carga.etapa("estado"); };
pintarEstadoCarga(estado);
void estadoP.then(pintarEstadoCarga); // a slow /status (past the 1.5 s) still turns the mesh on, late
if (estado?.nombre) { document.title = estado.nombre; hud.textContent = `Conectando a «${estado.nombre}»…`; const cn = document.querySelector(".c-nombre"); if (cn && !cn.textContent) cn.textContent = estado.nombre; } // the page server already wrote the name into the loading screen; this covers a page served without it
const enMovil = esMovil(perfil().clase); // U24: the phone layout: the joystick owns the left third, a bigger stick, the rest of the screen looks
const catalogoAvatares = catalogoDeAvatares(activos, params, estado?.avatar);
// H10: montarAvatar() below needs `session` and `view`, both built after this; the hook itself is only read each
// frame (avatares.ts sync()), so a holder filled in later is enough — nothing calls it before montarAvatar runs.
let mandoSostenido = false; // the stick or keys sent with the last input are not at rest (the avatars' stop wait reads it)
let avatarUI: ReturnType<typeof montarAvatarPuerta> | null = null; // ux2-barra: also abrirSelector()/alternarSelector() for story B («Tú»)
let graficoPerdido = false, ofrecerGrafico: (() => void) | null = null; // the device may be lost while createView is still starting: the notice is built below, once the page's own state exists
const view = await createView(document.body, { forceWebGL: params.has("webgl2"), alPerderDispositivo: () => { graficoPerdido = true; ofrecerGrafico?.(); }, multitud: params.has("multitud") && params.get("multitud") !== "0", movimientoReducido: () => leerAjuste("accesibilidad.menosMovimiento") === true, destellos: () => destellosDePantalla().pedir(), arMaxMs: Number(params.get("armax")) || undefined, battery: params.has("bateria"), maxFps: Number(params.get("fps")) || undefined, movil: perfil().forzado ? perfil().movil : undefined, assetUrl: (m) => `${activos}/a/${m}.glb`, telas: { catalogo: () => import("../../features/objetos/telas.json").then((m) => m.default.telas) }, lods: (sha) => tienda.lods(sha), leer: (u) => tienda.leer(u),
  avatares: { catalogo: catalogoAvatares, yo: () => session.entity, mando: () => mandoSostenido, volando: () => session.volando(),
    modo: (c) => session.modoDe(c), agua: (x, z) => session.agua(x, z) ?? undefined,
    trepable: (x, y, z) => session.caraDeTrepar(Math.round(x * 65536), Math.round(y * 65536), Math.round(z * 65536)), eleccion: (c) => avatarUI?.eleccion(c), cuerpoPropio: (c) => avatarUI?.cuerpoPropio(c) } });
montarVozMotor({ activa: () => leerAjuste("accesibilidad.vozMotor") === true }); alAnunciar((t) => decirVoz(t, 1)); // V3: setting off by default; what the page announces to eyes and ears is also said
carga.etapa("vista"); // H4
view.naturaleza.tablaFauna(() => import("../../features/naturaleza/fauna-casa.ts").then((m) => m.FAUNA_CASA)); // F4: the house fauna table, fetched only with the fauna
// game features (J7): their client parts, and how they may draw (a label, a hop) over any avatar
// I1: the guest token stays in this browser (no account, no personal data); private mode = a new guest each time
const GUARDA = "numinia.invitado";
let pausaCuadros = 0; // Y25: frames of the hit pause still to hold (features/lucha/peso.ts; the display loop, bucle-dibujo.ts, skips its draw while > 0)
const presenciaCerca = new Set<() => void>();
const session = new ClientSession(transport, {
  features: funciones,
  avisosEn: AVISOS_EN, // the English of the notices written in Spanish (`announce` below reads it)
  pase: tomarPaseDeLaDireccion(location, history), // H3b: #pass=<token> from numinia.com, out of the address bar at once, sent once connected
  identity: { load: () => localStorage.getItem(GUARDA), save: (t) => localStorage.setItem(GUARDA, t) },
  construirGlb: async (entradas) => { const m = await import("../../packages/client/src/malla-glb.ts"); return m.construirMallaCliente(entradas, m.lectorColision(activos, (u) => tienda.leer(urlDeNivel(u, view.entorno.nivel)) /* A04-M5: the same file the drawing downloads; its geometry is the whole model's */, (...a) => fetch(...a))); }, // M6 h9: the page builds the GLB collision mesh too (own chunk, only a world with a `malla` thing asks for it); H13: always from the WHOLE model, through the hash store, never a lod1/lod2 file
  view: {
    label: (e, text, ms) => view.label(e === session.entity ? "self" : e, text, ms),
    bounce: (e, ms) => view.bounce(e === session.entity ? "self" : e, ms),
    estela: (e) => view.estela(e), // the dash's trail (sim 10)
    beacon: (x, z, text, ms) => view.beacon(x, z, text, ms),
    ajuste: (id) => leerAjuste(id), // N2: a feature reads its own settings (menu-ajustes.ts)
    movimientoReducido: () => leerAjuste("accesibilidad.menosMovimiento") === true, // Y25: «reduce motion» (features/lucha/peso.ts, L5 after it)
    pausa: (n) => { if (!view.vr.active && view.ar.state === "off") pausaCuadros = Math.min(5, n); }, // Y25: hit pause, 2-5 frames of the picture only; never in VR/AR
    efectos: view.efectos, // EFX2: hit mark + view shake (render/efectos.ts, loaded with the first request); they refuse the shake in VR/AR and with «reduce motion» themselves
    // H1: things placed in the world, and where I am (a builder puts things in front of me)
    camaraMundo: datos => view.camaraMundo(datos),
    place: (key, o) => view.place(key, o),
    marcaSuelo: (key, p) => view.marcaSuelo(key, p),
    figura: (key, f, listo) => { const url = f && urlAvatarDeCasa(activos, params, f.avatar); return !f ? view.figuras.poner(key, null) : url ? view.figuras.poner(key, { ...f, url }, listo) : false; }, // standing figures (features/lucha/figuras.ts): a house avatar, loaded late
    figuraGolpe: (key) => view.figuras.golpe(key),
    here: () => { if (session.entity < 0) return null; const p = session.selfPosition(0); return { x: p.x, y: 0, z: p.z }; },
    // J3: names over heads and speech bubbles (features/chat)
    nameTag: (e, text) => {
      view.nameTag(e === session.entity ? "self" : e, text);
      if (e !== session.entity) for (const avisar of presenciaCerca) avisar();
    },
    bubble: (e, text, ms) => view.bubble(e === session.entity ? "self" : e, text, ms),
    // J5: a name that stays over a person of the world
    tag: (key, t) => view.tag(key, t),
    hilos: (lista, pulso) => view.hilos(lista, pulso),
    numero: (p) => view.numero(p), // a blow's floating number (features/lucha: the training dummy and every creature)
    forma: (key, f) => view.forma(key, f), // the flat shapes of the espejo
    moverForma: (key, x, z, r) => view.moverForma(key, x, z, r),
    marcador: (key, t) => view.marcador(key, t), // P4: evidence markers (features/misiones)
    // H4/H8: the zone's environment and its elements (water, fire, smoke, dust)
    entorno: (v) => { view.entorno.aplicar(v); view.cam.mundo(v); }, // P1: the same values carry the world's camera (camaraInicio, camaraMax, llegadaGira, llegadaGiro) and its field of view (movFov); the pace (movAndar, movCorrer) reaches the prediction from ClientSession itself

    naturaleza: (v) => void view.naturaleza.aplicar(v), // N4
    espacioBase: (v) => void view.espacioBase.aplicar(v), // H2

    elemento: (k, v) => view.elementos.poner(k, v),
    // N18: what each person wears (features/bienes): a good's model in a hand or on the head
    lleva: (e, v, ranura) => view.vestir(e === session.entity ? "self" : e, v, ranura),
    // jetpack v2: the flying pose (body tilted forward, arms back, legs together) of whoever flies with the pack on
    postura: (e, p) => view.postura(e === session.entity ? "self" : e, p),
    derribado: (e, si) => view.derribado(e === session.entity ? "self" : e, si), // ANI1: the lying pose of whoever the server says is down (features/derribado)
    // D-045: a fade when the server puts me back on a safe spot (features/suelo); the live region reads the announcement
    fundido: (ms) => { const f = document.getElementById("fundido")!; f.style.transition = "none"; f.style.opacity = "1"; f.offsetHeight; f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = "0"; f.dataset.ultimo = String(Date.now()); },
    // J7b: the moves of the wheel, played on the avatar's VRM (false = a capsule: the feature shows a label)
    movimiento: (e, m) => view.movimiento(e === session.entity ? "self" : e, m),
    precargarMovimientos: (clips) => view.precargarMovimientos(clips),
    orientar: (e, r) => view.orientar(e === session.entity ? "self" : e, r), // asiento: whoever sits faces where the seat looks
    // S6: a sound the SERVER chose (features/sonido): its id and its seed, so every page plays the same variant at
    // the same instant. `donde: null` = in the head, with no panner (the notices and the interface). The accessible
    // text ALWAYS reaches the notices region, whether the file played or not (XAUR: no sound without its text).
    // S6f: through the SINGLE DOOR — if the id has a file in the catalogue the file wins; if not, the recipe of
    // `sintesis.ts` with the SAME seed as the server (so all pages choose the same variant). The door
    // arrives with `./sonidos.ts`, which loads separately (the 47 recipes stay out of the startup bundle): until
    // then, server sounds play from file, which is what there was.
    sonido: (s) => {
      const son = sonarServidor(s);
      if (s.texto) anunciar(s.texto);
      return son;
    },
    // V1: every announced event reaches screen readers (polite; safety = assertive). V3 adds the engine's own voice.
    announce: (a) => {
      if (a.feature === "frases" && a.event === "dicha") return; // Y29: the client part says it again in this page's language («traducida»), so the server's id-only line is not read
      if (a.feature === "chat") return; // J3: the chat box's own list (role=log, polite) reads the chat
      if (a.feature === "director" && a.event === "narracion") return; // N6: the narrator's banner (a live region) reads it
      if (a.feature === "misiones" && a.event === "completada") return; // U14 (6): the «Misión completada» banner (a live region) reads it
      if (a.feature === "misiones" && a.event === "abrirEvaluacion") return; // P13: the end card says it itself (misiones.ts), with how to close it
      const dicho = idiomaActivo() === "en" ? (a.en ?? a.text) : a.text; // a Spanish source text has its English in avisos-en.ts
      // The reader reports a refused page in its own live region, not in a second banner.
      if (a.feature === "lectura" && a.event === "rechazado" && !view.vr.active && document.querySelector("#lectura:not([hidden]) .ventana-aviso")) return decirVoz(dicho, a.importance);
      if (anunciarRechazo(a, dicho)) { if (view.vr.active) view.vr.nota(dicho); return; }
      if (a.feature === "pnj" && a.event === "dialogo") return anunciarLinea(misiones, (t) => decirVoz(t, a.importance), decirALectores);
      decirVoz(dicho, a.importance);
      if (a.importance < 3) decirALectores(dicho);
      else { // the urgent region has its own path: the helper writes to the polite one only
        const box = document.getElementById("avisos-urgentes")!;
        const p = document.createElement("p"); p.textContent = dicho; box.appendChild(p);
        while (box.childElementCount > 3) box.firstElementChild!.remove();
      }
    },
  },
});
let conexionCerrada = false; // t_9cb3f636: the socket closed for good: the silence notice gives way to the final one
const topeCarga = params.has("tope") ? Math.min(TOPE_CARGA_MS, Math.max(500, Number(params.get("tope")) || TOPE_CARGA_MS)) : TOPE_CARGA_MS; // `?tope=<ms>`: a shorter loading cap (the e2e uses it); never longer than the house one
// First-entry failures: a notice for people with «Retry» and «Leave» (fallo-carga.ts, part of the start bundle) over the loading screen. The technical detail goes to the console.
let falloCarga: { quitar(): void } | null = null, salido = false;
function ofrecerFallo(causa: "conexion" | "mundo", id?: string): void {
  if (falloCarga || salido || conexionCerrada && causa === "mundo") return;
  falloCarga = montarFalloCarga({ causa, id, alReintentar: () => location.reload(), alSalir: salirDelMundo });
}
// A lost graphics device or context (render/index.ts alPerderDispositivo): the notice has two real buttons. The first one is the ONLY thing that
// moves the page: on a click it closes this page's connection (no second session beside it) and opens the same address with `webgl2` added, or, when
// the address already has it, loads it again (fallo-grafico.ts); nothing reloads by itself, so it cannot loop.
// The second button only closes the notice and the person stays in the world. It does not use `falloCarga`: the welcome must not clear it.
let falloGrafico: { quitar(): void } | null = null;
ofrecerGrafico = () => {
  if (falloGrafico || salido) return;
  const salida = salidaGrafica(location.href);
  falloGrafico = montarFalloCarga({ causa: salida.causa, id: "fallo-grafico",
    alReintentar: () => { if (salido) return; salido = true; conexionCerrada = true; transport.close(); if (salida.destino === null) location.reload(); else location.assign(salida.destino); },
    alSalir: () => { falloGrafico?.quitar(); falloGrafico = null; } });
};
if (graficoPerdido) ofrecerGrafico();
// «Leave»: the person stays outside. The connection closes for good, the loading screen goes, no input is ever opened (`salido` keeps the loop from
// opening the gate), and the page says so where every final notice is said (`#mundo-lleno`, role=alert).
function salirDelMundo(): void {
  salido = true; conexionCerrada = true; falloCarga?.quitar(); falloCarga = null; transport.close();
  const pantalla = document.getElementById("carga"); if (pantalla) pantalla.hidden = true;
  hud.hidden = true;
  const aviso = document.getElementById("mundo-lleno")!;
  avisoFinal(aviso, "salido");
}
transport.opened.catch((e) => { console.warn(`[carga] cannot reach the server ${url}`, e); hud.hidden = true; ofrecerFallo("conexion"); }); // i18n-ok: developer log
// A socket that opens (or hangs) and never says welcome: the same notice after the loading cap (TOPE_CARGA_MS; `?tope=<ms>` shortens it for the e2e)
setTimeout(() => { if (!session.welcome && !conexionCerrada) ofrecerFallo("conexion"); }, topeCarga);
// H7: the door was closed because the world is full (ficha `aforo`): say so where everyone reads it (the HUD and the
// alert region for screen readers), with the way out. U1R: `closed` now resolves only when the connection is over for good (the world's roles took
// the person out, the same person joined from another window, the world was full at the very first try, or the server could not be reached at all);
// any other loss is a reconnection (reconexion-ui.ts)
let inactividad: ReturnType<typeof montarInactividad> | null = null; // H1: made where the heartbeat starts (it needs the session)
let stopLiveMedia: (() => void) | undefined;
void transport.closed.then((c) => {
  leaveLayout();
  stopLiveMedia?.();
  const cerradaPorLaPagina = conexionCerrada; // «Leave», another wire format…: whoever closed it already says why
  conexionCerrada = true;
  if (c.code === CIERRE_INACTIVO) { // H1: the server closed this page after the world's inactivity limit: say why, and never reconnect by itself
    inactividad?.cerrado(); hud.hidden = true;
    for (const modal of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) modal.close();
    void view.renderer.xr.getSession?.()?.end().catch(() => {});
    const aviso = document.getElementById("mundo-lleno")!;
    avisoFinal(aviso, "cerrado", textoCierre(c.reason, idiomaActivo()));
    return;
  }
  if (c.code === CIERRE_SILENCIO || c.code === CIERRE_TOPE_IP || c.code === CIERRE_REEMPLAZO) {
    hud.hidden = true;
    const causa = c.code === CIERRE_SILENCIO ? "silencio" : c.code === CIERRE_REEMPLAZO ? "otra" : c.reason.includes("new visitors") ? "visitas" : "red";
    avisoFinal(document.getElementById("mundo-lleno")!, causa, c.reason);
    return;
  }
  if (c.code !== CIERRE_LLENO) { // no notice of its own: a page that never got its welcome would stay on the loading screen for good
    if (!session.welcome && !cerradaPorLaPagina) { hud.hidden = true; ofrecerFallo("conexion"); }
    return;
  }
  hud.hidden = true;
  avisoAforo(document.getElementById("mundo-lleno")!, c.reason, estado?.nombre);
});

// J2b: a server in another wire format (updated, or this page is an old copy): «the world was updated: reload the page» with a button; the session never joins
montarFormatoDistinto({ session, cerrarConexion: () => { conexionCerrada = true; transport.close(); } });

// condiciones/c5: whoever else is still reading the norms is drawn inside a bubble with «<name> · leyendo las normas…»; the server only says so when it changes (nothing with the gate off).
session.onLeyendo = (entidad, si) => view.leyendo(entidad, si);

// U1R: the socket was lost and is being made again: the notice (and «Retry» after the last attempt). `session.desconectar` stops the inputs until the next WELCOME.
let snapshotsAlCorte = 0;
const reconexion = montarReconexion({ transporte: transport, aviso: document.getElementById("mundo-lleno")!,
  recovered: (text) => { anunciar(text); if (view.vr.active) view.vr.nota(text); }, alCortar: () => {
  leaveLayout();
  session.desconectar(); snapshotsAlCorte = session.stats.snapshots; control.cortar();
  stopLiveMedia?.();
} });

// M18: videos (and sounds) follow the SERVER's clock, so every page is at the same second whatever its computer's hour says
view.fijarRelojMundo(() => session.relojServidorMs());

// ia-visible S4: an AI's plate is always on, green, with an «IA» chip (and a moon asleep); the server's public card says who is one and its state.
// Nothing is made in a world without AIs: this only fires when an entry appears, changes or goes.
iaPagina.alCambiar((quien, ficha) => view.ia(quien === session.entity ? "self" : quien, ficha ? ficha.estado : null, ficha ? { color: ojosDe(ficha.tamano).color, forma: ojosDe(ficha.tamano).forma } : null));
iaPagina.alCambiar((quien, ficha) => view.pensando(quien === session.entity ? "self" : quien, ficha?.pensando === true)); // t_466efdb8: the server says an AI was called and has not answered → an orb over it (off on tier D)

// ia-llamar S9: the action bubble of each AI, drawn with the shape, radius and visibility the server publishes (nothing is made in a world without AIs);
// «entras» (YOU crossed its edge) makes it flash for a moment. Who is inside is the server's: the page only draws.
burbujaPagina.alCambiar((quien, b) => view.burbuja(quien === session.entity ? "self" : quien, b, iaPagina.de(quien)?.estado === "dormida"));
burbujaPagina.alEntrar((ia) => view.burbujaDestello(ia === session.entity ? "self" : ia));
// presence (2026-11-11): an AI faces the person it is with (the server's `mira`) while it stands still
const presencia = montarPresencia({ burbujas: burbujaPagina, yo: () => session.entity, miPosicion: () => (session.entity >= 0 ? session.selfPosition(1) : null), otros: () => session.remotePositions(),
  orientar: (q, r) => view.orientar(q === session.entity ? "self" : q, r) });

// condiciones/c3: with the world's gate on, the server sends its conditions after you join and you stand in a bubble until you accept;
// with it off it sends nothing and this does nothing. The gate itself is the server's; here the walking input is also held still.
const condiciones = montarCondicionesPuerta({ session, mundo: () => nombreDelMundo, nombre: () => session.who?.nombre, decir: (t) => anunciar(t), ciudadUrl: () => ciudad.url, cerrarConexion: () => transport.close(), movil: () => enMovil,
  vr: { soportado: () => vrDisponible, activo: () => view.vr.active, entrar: () => { if (view.vr.state === "off") void view.vr.enter().then((ok) => { if (!ok) session.report({ k: "xr", modo: "vr", accion: "falla", detalle: view.vr.lastError }); }); } } });
let vrDisponible = false; // set once the browser says it can present VR (below); the bubble then offers its own «Entrar en VR»
let sinFoco = false;
const enVisor = () => view.vr.active || view.ar.state !== "off";
const control = crearControlEntrada({
  cerrada: () => editingLayout() || session.entity < 0 || condiciones.cerrada() || condiciones.estado.estallando || (!enVisor() && (sinFoco || document.hidden)),
  descartar: () => { descartarEntrada(); rueda.descartar(); }, elegir: entradaAvatar,
});

// low crawl: the held key, or the latch of the phone's «…» and the VR wrist menu (no button on screen)
const reptar = crearReptar({ puede: control.puede, volando: () => session.volando(), tecla: () => teclas.sujeta(control.keys, "reptar"),
  decir: (t) => { if (view.vr.active) view.vr.nota(t); else anunciar(t); } });

// ---- the features' actions: a key on desktop, a button on touch screens; the help line lists them ----
const acts = session.features.actions();
// Keep the action objects (live labels and availability) shared by the keys, bar and touch buttons.
for (const a of acts) {
  const run = a.run;
  a.run = () => { if (control.puede()) run(); };
}
// the action bar: its repaint and cooldown timers now, the numbered slots further down (montar-hud.ts)
const barraAcciones = montarBarraAcciones({ session, acts, inv: inventarioCtl, movil: enMovil, dialogo: () => misiones.dialogo(),
  oculta: (a) => ocultos.size > 0 && interfazMundo!.accionOculta(a, ocultos) });
// keymap v1: Ctrl+H hides (and shows) the whole interface, for photos and videos. The microphone warning stays: privacy outranks a clean picture.
addEventListener("keydown", (e) => {
  if (!teclas.es(e, "ocultarUI") || e.repeat || e.altKey) return;
  e.preventDefault();
  const r = document.documentElement;
  r.classList.toggle("ui-oculta");
  if (r.classList.contains("ui-oculta")) document.querySelectorAll("dialog[open]").forEach((d) => (d as HTMLDialogElement).close());
});
// keymap v1: a feature names its action, the table of teclas.ts owns the key (so one key = one function, and Yours applies). Fishing keeps E and Q in pesca.ts.
// The Phrases dialog already owns its remappable key; running the action here too would immediately close it.
const ACCION_DE_FEATURE: Record<string, string> = { bailar: "bailar", soltar: "soltar", impulso: "impulso", voltereta: "voltereta" };
addEventListener("keydown", (e) => { if (!e.repeat && !escribiendo(e) && !e.ctrlKey && !e.metaKey && !e.altKey) for (const a of acts) if (ACCION_DE_FEATURE[a.id] && teclas.es(e, ACCION_DE_FEATURE[a.id])) a.run(); }); // J3: typing in a box is not an action. OBJ1: every action sharing the id runs (the staff's and the floor things' «soltar» both answer Q; each does nothing when you carry none of its kind): `find` ran only the first, so Q never dropped a thing while the staff piece was on
if (!esTactil()) { const ayudaPie = document.getElementById("help")!; const pintarAyuda = (): void => { ayudaPie.textContent = lineaDeAyuda(); }; teclas.alCambiar(pintarAyuda); alCambiarIdioma(pintarAyuda); }
if (esTactil()) ligar(document.getElementById("help")!, "textContent", "Left finger: walk · right: look · two fingers: zoom", "Dedo a la izquierda: andar · a la derecha: mirar · dos dedos: acercar"); // N1: the touch map only
barraAcciones.montarHuecos();

// ---- H1 + M22: the builder, for whoever may build (the server says so on entering): panel, gizmo, grab ----
const constructorUI = montarConstructorPuerta(constructor, view, document.getElementById("construir") as HTMLButtonElement, document.getElementById("panel-construir")!,
  { volver: () => mapa.volver(), puedeVolver: () => mapa.puedeVolver(),
    mundo: () => ({ disparadores: disparadores.lista(), cerraduras: cerraduras.cerraduras(), contadores: contadores.lista() }), abrirCable: () => cable.mostrar(),
    hilos: { disparadores, movedores, persona: misiones.personaDe, sonidos: () => catalogoSonidos.tabla() },
    alAbrir: (q) => { misiones.hace(q === "construir" ? "abre_construir" : q === "anadir" ? "abre_biblioteca" : "abre_cable"); }, // T1: only sent while a step asks for it
    subir: () => soltar.elegir(), // C3, C4, ux2-dock: the card, «Lógica», «Subir»; `mapa`, `cable` and `soltar` are built below, only read later
    // MIS-241: «Objetos del mundo» goes next to the object with the map's own jump (so the map's «Volver» takes you back), and says where you stand
    ir: (d) => { if (!mapa.puedeIr()) return false; mapa.ir({ ...d, id: `c:objetos:${d.id}` }); return true; },
    yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) });
// ---- lote 5: a plain click on a moñoni of the plaza makes it hop (local; the builder's click is its own) ----
const panelConstruir = document.getElementById("panel-construir")!;
montarReaccionClic({ view, objetos: () => constructor.lista(), construyendo: () => !panelConstruir.hidden, sonar: (id) => { sonarLocalPlaza(id, { gain: 0.3 }, 150); } });
// ---- H9: drop your own .glb on the world (or «Añadir › Subir» in the builder's dock): uploaded by sha256, placed for everyone ----
const pintar = montarPintarPuerta({ session, puede: () => constructor.estado.puede, origen: activos, billete: () => localStorage.getItem(GUARDA), decir: (t) => soltar.decir(t) });
const soltar = montarSoltar({ session, view, puede: () => constructor.estado.puede, origen: activos, billete: () => localStorage.getItem(GUARDA) });
// ---- H10: your avatar — one of the house's or your own .vrm (everyone, not only builders); saved with your identity ----
avatarUI = montarAvatarPuerta({ session, catalogo: catalogoAvatares, delMundo: avataresDelMundo(activos, estado?.avatares), origen: activos, billete: () => localStorage.getItem(GUARDA), ficha: () => otros().ficha,
  alConstruir: (dlg, cuerpo, decir) => { if (interruptoresFunciones.actual()["elegir-avatar"] === true) cargarOtraVez({ dlg, cuerpo, decir, mundo: estado?.nombre || location.host }); } }); // ELE1: «ask me again on entering» joins the wardrobe, loaded late and only while the world's chooser is on
// ---- U12: holes — click one (or E near it) and choose your picture: it goes up and the server fits it into the frame ----
let elegirObraVR: (id: string) => void = () => {}; // MIS-222: the VR menu's «Obra» view (below, once the menu exists)
const huecos = montarHuecosPuerta({ constructor, view, rellenar: soltar.rellenar, decir: (t) => soltar.decir(t), panel: constructorUI.ranuraFicha, vr: { activo: () => view.vr.active, elegir: (id) => elegirObraVR(id) } });
// ---- J4: a thing may carry a link (set in the inspector); a click on it opens it in a new tab, after confirming ----
const enlaces = montarEnlaces({ constructor, view, construyendo: () => construyendo(view) });
const gemelos = montarGemelos({ constructor, session, view, enlaces, abrible: enlaceAbrible }); // H6: «Imágenes del mundo», read by the screen reader; `__numinia.gemelos.lista()` for agents
const experiments = { builder: constructor, wires: disparadores, here: () => session.entity >= 0 ? session.selfPosition(1) : null };
const cable = montarCablePuerta({ constructor, disparadores, experiments, aqui: experiments.here, decir: (t) => soltar.decir(t), panel: constructorUI.cajon("cable"),
  // what the blanks of the sentence may choose: the world's own things (the server still checks every choice on save)
  contexto: () => contextoDelCable({ objetos: constructor.lista(), movedores: movedores.lista(), misiones: misiones.libro(), sonidos: catalogoSonidos.tabla() }) });
// ---- D-042: a code lock opens its own keypad (HTML); a key lock keeps the plain J4 flow ----
// ---- C03: a written answer (dialogue option `responde`, lock method `palabra`): a text box, the headset's keyboard, or the VR panel's keyboard ----
const claveCaja = montarCajaClave({ enviar: (t) => clavePagina.enviar(t), cerrar: () => clavePagina.cerrar(), abierta: () => clavePagina.abierta() !== null });
const clavePagina = montarClave({ clave: claves, caja: claveCaja, inmersivo: () => view.vr.active, idioma: () => document.documentElement.lang || "en",
  abrirPanelVR: () => { try { if (!view.vr.menu.abierto) view.vr.alternarMenu(); else view.vr.menu.pintar(); } catch { /* VR off */ } },
  tecladoSistema: () => { const s = (view.vr as unknown as { sesion?: () => { isSystemKeyboardSupported?: boolean } | null }).sesion?.(); return s?.isSystemKeyboardSupported === true; } });
misiones.alEscribe((_pnj, clave) => { clavePagina.pedir(clave); });
const cerradurasPagina = montarCerraduraPuerta({ cerradura: cerraduras, pedirClave: (id) => clavePagina.pedir(id) });
montarLecturaPuerta({ lectura: lecturas }); // the reader draws nothing until a reading is opened
// ---- U14: video controls — pause/resume (E, click or the controller in VR) and my own volume (slider, flat screen) ----
// The «Screen» panel (lazy): opened from the Camera menu and from the prompt near a video screen.
let abrirGrabacion: () => void;
let pantallaPanel: Promise<ReturnType<typeof import("./pantalla-panel.ts").montarPantallaPanel>> | null = null;
const trozoPantallaPanel = boundedLoad(() => import("./pantalla-panel.ts"), Infinity); // 30 s per attempt; every press may ask again
const abrirPantalla = (key?: string, ajustes: boolean | "capture" = false) => void (pantallaPanel ??= trozoPantallaPanel.get().then((m) => m.montarPantallaPanel({
  loadFullscreen, abrirGrabacion: () => abrirGrabacion(), cargarPeticiones,
  web: pantallasWeb, mundo: ajustesMundo, red: pantallaRed, compartir, objetos: constructor, view, soltar, puedeConstruir: () => constructor.estado.puede,
  yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), nombreDe: (key) => String(constructor.objeto(key)?.nombre ?? ""),
  gente: () => [...chatDePagina.nombres].filter(([id]) => id !== session.entity).map(([id, nombre]) => ({ id, nombre })),
  agrandar: (id, d, ry) => void session.features.send("objetos", "mover", { id, x: d.x, y: 1.6, z: d.z, rx: 0, ry, rz: 0, sx: 2, sy: 2, sz: 2 }),
}))).then((p) => p.abrir(key, ajustes)).catch((e) => { pantallaPanel = null; anunciar(tx("Could not open the screen. Try again.", "No se pudo abrir la pantalla. Vuelve a intentarlo.")); console.warn(`[pantalla] the panel did not load: ${(e as Error)?.message ?? e}`); });
alPrimerCuadro(() => void mountWhenLoaded("mover-ventanas", () => import("./mover-ventanas.ts"), (m) => m.montarMoverVentanas())); // every window and panel moves by dragging it
// video-mandos.ts lands after the first frame: until then no video is offered
let videoReal: ReturnType<typeof import("./video-mandos.ts").montarVideoMandos> | null = null;
const videoMandos = { cerca: (x: number, z: number) => videoReal?.cerca(x, z) ?? [] };
const montarVideo = (o: import("./video-mandos.ts").OpcionesVideoMandos): void => alPrimerCuadro(() => void mountWhenLoaded("video-mandos", () => import("./video-mandos.ts"), (m) => { videoReal = m.montarVideoMandos(o); }));
montarVideo({ abrirPantalla, puedeCambiar: () => pantallasWeb.estado.puede || pantallasWeb.estado.monitores || constructor.estado.puede ||
    (!view.vr.active && view.ar.state === "off" && ajustesMundo.estado.compartir === false && ajustesMundo.actual()?.compartir === "moderadores"),
  watching: key => !view.vr.active && view.ar.state === "off" && pantallaRed.ajenaEn(key),
  screenPrompt(key) {
    if (!view.vr.active && view.ar.state === "off" && ajustesMundo.live.allowed(key)) return tx("Share on this screen", "Compartir en esta pantalla");
    if (view.vr.active || !(pantallasWeb.estado.puede || pantallasWeb.estado.monitores)) return tx("use the screen", "usar la pantalla");
    if (compartir.estado.pantalla === key) return tx("Change what is shown", "Cambiar lo que se ve");
    const link = pantallasWeb.pantallas().find(p => p.en === key);
    if (link && !link.fichero && (pantallasWeb.estado.puede || pantallasWeb.estado.mias.includes(link.id))) return tx("Change or remove", "Cambiar o quitar");
    return tx("Share on this screen", "Compartir en esta pantalla");
  }, lista: () => constructor.lista(), controlVideo: (id) => view.controlVideo(id), panel: document.getElementById("video-mandos")! });
// ---- the pieces that only need the page's context: mounted from the list of montar-piezas.ts, in its order ----
montarPiezas(PIEZAS_PAGINA, { session, view, soltar, catalogoAvatares, colocar: () => colocarPagina?.opciones() ?? [] });
const contadoresPagina = montarContadoresPuerta({ contadores, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) }); // D-044: the counters' panel (the sign in the world is the feature's own label)
alPrimerCuadro(() => void mountWhenLoaded("director", () => import("./director.ts"), (m) => m.montarDirector({ dj: dirigir, ambiente, view, clase: misiones.clase }))); // N6: the Game Director (who may direct: STD-052 manage-rituals): scenes, narrator, summons
// ---- N16: «Gente» (L): go next to someone connected now; the light of every trip near you (none on tier D) ----
// ux2-gente: friends kept in this browser, the sheet of whoever you pick, and the small card when you click someone in the
// world (gente-tarjeta.ts). Silenciar = voz.ts drops their voice here; Bloquear = /bloquear; Denunciar = /denunciar.
const distanciaA = (q: number): number | null => { if (session.entity < 0) return null; const r = session.remotePositions().find((x) => x.id === q); if (!r) return null; const y = session.selfPosition(1); return Math.hypot(r.x - y.x, r.z - y.z); };
const llamarIA = montarLlamarIA({ llamar: llamarPagina, ia: iaPagina, burbuja: burbujaPagina, distancia: distanciaA, nombre: (q) => chatDePagina.nombres.get(q) ?? null, abrirAlEntrar: () => leerAjuste("llamar.abrirAlEntrar") === true, sinAbrirSolo: () => esTactil() || view.vr.active || view.ar.state !== "off", idioma: () => document.documentElement.lang, botonera: (ia, accion) => { const c = consolaViva; if (!c || c.actual()?.ia !== ia) return null; return accion === "alternar" ? c.alternar() : c.abrir(); } });
// consola-ia story 1: the console of an AI's bubble (a low bar, no voice yet). Its own chunk, fetched when you enter the FIRST bubble; a world without AIs never loads it.
let consolaViva: ReturnType<typeof import("./consola-ia.ts").montarConsolaIA> | null = null; // story 6: the headset's wrist panel reads and drives it (xr-menu.ts)
let consolaIA: Promise<{ entra(ia: number, nombre: string): void; sale(ia: number): void } | null> | null = null;
const montarConsola = onDemand("consola-ia", () => import("./consola-ia.ts"), (m) => (consolaViva = m.montarConsolaIA({ ia: iaPagina, chat: chatDePagina, llamar: llamarIA, teclas, voz, clip: { enviarClip: (ia, tramas) => session.sendVozIA(ia, tramas), cortar: (ia) => session.sendCortarIA(ia), alLinea: (f) => { const antes = session.onVozIA; session.onVozIA = (m) => { if (m.tipo === "linea") f(m); }; return () => { session.onVozIA = antes; }; } },
  anunciar: (texto) => (consolaViva?.visible() && !view.vr.active ? decirALectores : anunciar)(texto),
  idioma: () => document.documentElement.lang, nombre: (q) => chatDePagina.nombres.get(q) ?? null, sinTeclado: () => view.vr.active })));
burbujaPagina.alEntrar((ia, nombre) => { consolaIA = montarConsola(); void consolaIA.then((c) => c?.entra(ia, nombre)); });
burbujaPagina.alSalir((ia) => { void consolaIA?.then((c) => c?.sale(ia)); });
/** Turn towards someone (the camera; the body follows it when you move) and wave: the house «saludar». «Gente» and the nearby list (V4) use this one door. */
const saludarA = (q: number) => {
  const r = session.remotePositions().find((x) => x.id === q), y = session.entity >= 0 ? session.selfPosition(1) : null;
  if (r && y) view.cam.mirarHacia(rumboHacia(y.x, y.z, r.x, r.z));
  return gestosDePagina.hacer("saludar");
};
const gente = montarGentePuerta({ viajar, llamar: { puede: llamarIA.puede, hablar: llamarIA.hablar }, barra: document.getElementById("barra-arriba"), orden: (t) => chatDePagina.decir(t),
  mundo: () => estado?.nombre ?? "",
  alCambiarPresencia: f => { presenciaCerca.add(f); return () => presenciaCerca.delete(f); },
  ia: iaPagina, idioma: () => document.documentElement.lang,
  alrededor: () => ({ s: session, cerrada: condiciones.cerrada(), yaw: view.cam.yaw() }), // A08-M6
  baliza: (q, texto) => { const r = session.remotePositions().find((x) => x.id === q); if (!r) return { ok: false, why: tx("I don't know where they are from here.", "No sé dónde está desde aquí.") }; view.beacon(r.x, r.z, texto, 60_000); return { ok: true }; }, // ia-visible S7: where trips are off, «Ir hacia ella» marks where the AI is
  mirada: {
    avatar: (q) => avatarUI?.deQuien(q) ?? null,
    distancia: distanciaA,
    actividad: (q) => (pesca.flotadores().some((f) => f.quien === q) ? "Pescando" : gestosDePagina.deQuien(q) === "bailar" ? "Bailando" : null),
    nombre: (q) => chatDePagina.nombres.get(q) ?? null,
    baculo: (q) => baculo.lleva(q), // features/baculo: the staff badge next to the name of whoever directs
    burbuja: (q) => burbujas.de(q)?.etiqueta ?? null, // features/burbujas: the voice-bubble icon next to who is inside
  },
  voz: { silenciar: (q, si) => voz.silenciar(q, si), silenciado: (q) => voz.silenciado(q) },
  chat: (t) => cajaChat.abrir(t),
  saludar: saludarA,
  vista: view });
setTimeout(() => gente.pedir(), 3000); // once after joining: voices you silenced on an earlier visit stay silent
viajar.alDestello((d) => view.teletransporte.lanzar({ ...d, clave: d.quien === session.entity ? "self" : d.quien }));
// PZ3: a look change blinks with the trip's light (the old body narrows into it, the new one grows out of it); the wardrobe's list opens after its first `menu`
cambioAspecto.alDestello((d) => view.teletransporte.lanzar({ tipo: d.tipo === "llega" ? "llega" : "sale", x: Number(d.x), y: Number(d.y), z: Number(d.z), variante: 0, clave: d.quien === session.entity ? "self" : Number(d.quien) }));
let menuAspecto: Promise<ReturnType<typeof import("./aspecto-menu.ts").montarMenu> | null> | null = null;
const montarMenuAspecto = onDemand("aspecto", () => import("./aspecto-menu.ts"), (x) => x.montarMenu({ cambiar: (c, a) => cambioAspecto.cambiar(c, a) }));
cambioAspecto.alMenu((m) => { menuAspecto = montarMenuAspecto(); void menuAspecto.then((x) => x?.abrir({ cosa: String(m.cosa), nombre: String(m.nombre), opciones: String(m.opciones) })); });
cambioAspecto.alRechazo((t) => { void menuAspecto?.then((x) => x?.rechazo(t)); });
viajar.alCambiar((q) => { if (q === "mundo" && viajar.activo()) view.teletransporte.precargar(); }); // EFX3: a world that lets people travel fetches the look (ring, column, blink) ahead, so the first trip is not drawn late
// video screens: a device on tier C/D plays nothing (poster + link only); the panel is a lazy chunk, mounted when the first screen is opened
pantallasVideo.ponerNivelBajo(() => view.entorno.nivel === "C" || view.entorno.nivel === "D");
let videoPedido = false;
const montarPanelVideo = onDemand("video", () => import("./video-pantalla.ts"), (m) => m.montarVideoPantalla({ video: pantallasVideo, controlVideo: (id) => view.controlVideo(`video:${id}`), vr: () => view.vr.active === true, nivelBajo: () => view.entorno.nivel === "C" || view.entorno.nivel === "D", yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), assetUrl: (h, e) => `${activos}/a/${h}.${e}` }));
pantallasVideo.alCambiar((que) => { if (que !== "abierto" || videoPedido) return; videoPedido = true; void montarPanelVideo().then((pn) => { if (!pn) { videoPedido = false; return; } const a = pantallasVideo.abierto(); if (a) pn.mostrar(a); }); });
const webPagina = montarWeb({ web: pantallasWeb, view }); // N17: web screens — iframe in the world (PC/phone), card + «Abrir fuera» in VR
const ancestrosPagina = montarAncestrosPuerta({ ancestros, view }); // ancestros v1: the hall in 3D, the two panels, and the law + our rule on screen when the hologram answers you
// ---- the zones' floors and the switch lamps (/status `espejo`), and the card that opens when a thing is looked at ----
// entorno.json `tema: "black-and-white"` (told as /status `temaHud`) dresses the HUD; any other world never loads this
if (estado?.temaHud === "black-and-white") mountWhenLoaded("tema", () => Promise.all([import("./tema-byn.ts"), import("./mapa.ts")]), ([t, m]) => { m.temaMapa(true); t.aplicarTemaByn(); });
espejoCtl.configurar(estado?.espejo);
const montarFichaEspejo = onDemand("espejo", () => import("./espejo.ts"), (m) => m.montarEspejo({ espejo: espejoCtl, viaje: viajar, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) }));
// M6 the guide: loaded when the switch `guia` is on (nothing of it is in the start bundle); the frame loop (bucle-dibujo.ts) asks her for her step
let guiaPagina: { cuadro(dt: number): boolean } | null = null, guiaCarga = false;
const trozoGuia = boundedLoad(() => import("./guia.ts"), Infinity);
const cargarGuia = (): void => { if (guiaCarga || !espejoCtl.interruptor.activa("guia") || !espejoCtl.vista()?.guia) return; guiaCarga = true; void trozoGuia.get().then((m) => { guiaPagina = m.montarGuia({ espejo: espejoCtl, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), forma: (k, f) => view.forma(k, f), mover: (k, x, z, r) => view.moverForma(k, x, z, r) }); }).catch((e) => { guiaCarga = false; console.warn(`[guia] no se pudo cargar: ${(e as Error)?.message ?? e}`); }); }; // i18n-ok: developer log / diagnostics report, not shown to the player
cargarGuia();
espejoCtl.alCambiar(() => cargarGuia());
// M7 embed mode: only when the page is framed AND `?embed=1` (or the world's /status says `espejo.embed`); a page that is not framed never downloads the bridge
if (window.parent !== window && (/[?&]embed=1\b/.test(location.search) || (estado?.espejo as { embed?: boolean } | null | undefined)?.embed)) mountWhenLoaded("embed", () => import("./espejo-embed.ts"), (m) => m.montarEmbed({ espejo: espejoCtl }));
espejoCtl.alCambiar((que) => { if (que === "ficha" && espejoCtl.estado.ficha) void montarFichaEspejo(); });
// ---- pesca v1: nothing of it is in the start bundle; the HUD and the 3D arrive with the first fishing spot or float ----
let musicaVivo: { estado(): unknown } | null = null;
const montarMusicaHud = onDemand("musica", () => import("./musica.ts"), (m) => (musicaVivo = m.montarMusica({ musica: musicaPagina, reloj: () => session.relojServidorMs(), yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), h: { url: (f) => `${activos}/a/${f}` } })));
musicaPagina.alCambiar(() => { if (musicaPagina.altavoces().length) void montarMusicaHud(); }); // no speaker: nothing to load
let pescaPagina: unknown = null; // N4: pescaPagina.manos (VR rod, gamepad) for the e2e
const montarPescaHud = onDemand("pesca", () => import("./pesca.ts"), (m) => (pescaPagina = m.montarPesca({ pesca, view, session, hud: document.getElementById("pesca-hud")!, interaccion: () => interaccion, inventario: () => otros().inventario })));
pesca.alCambiar(() => { if (pesca.sitios().length) void montarPescaHud(); }); // f2: fishing switched off: nothing to load
// ---- colocar: where the board / the pond goes. One flow for both pieces (./colocar.ts, a lazy chunk): it loads the first time the server says this person may place a piece ----
let colocarPagina: ReturnType<typeof import("./colocar.ts").montarColocar> | null = null; // `opciones()`: what the «Features» window and the VR menu offer to place
const montarColocarHud = onDemand("colocar", () => import("./colocar.ts"), (m) => (colocarPagina = m.montarColocar({ view, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), piezas: [
    { clave: "dardos", ctl: dardos as never, conCara: true, cosa: { poner: () => tx("Place the dartboard", "Colocar la diana"), mover: () => tx("Move the dartboard", "Mover la diana"), hint: () => tx("Click or tap the ground where the dartboard goes (Esc cancels), or press «Here».", "Pulsa en el suelo donde va la diana (Esc cancela), o pulsa «Aquí».") } },
    { clave: "pesca", ctl: pesca as never, conCara: false, cosa: { poner: () => tx("Place the fishing pond", "Colocar el estanque"), mover: () => tx("Move the fishing pond", "Mover el estanque"), hint: () => tx("Click or tap the ground where the pond goes (Esc cancels), or press «Here».", "Pulsa en el suelo donde va el estanque (Esc cancela), o pulsa «Aquí».") } },
  ] })));
const cargarColocar = () => { if (dardos.puedeColocar() || pesca.puedeColocar()) void montarColocarHud(); };
dardos.alCambiar(cargarColocar); pesca.alCambiar(cargarColocar);
// ---- dardos enlazados (E1): AR in ANY world shows the darts board of another one (the Alchemist Tower), through a second, light connection
// that exists only once something asks for it (./dardos-enlace.ts is its own chunk). What the link is = the engine's constant unless this world's
// dardos.json says otherwise (/status `dardosEnlace`); a world never links to itself nor when it has an AR board of its own. E2 puts the UI on it.
let ajusteEnlace = ajusteDeEstado(estado?.dardosEnlace);
let enlaceDardos: ReturnType<typeof loadThenCreate<typeof import("./dardos-enlace.ts"), import("./dardos-enlace.ts").EnlaceDardosPagina>> | null = null;
const dardosEnlace = {
  /** The link this page would use right now (`enlace` null + `motivo` when none): read-only, loads nothing. */
  vigente: () => enlaceVigente({ ajuste: ajusteEnlace, servidorActual: url, sitios: dardos.sitios() }),
  /** The link object (state, conectar, jugarEnPared, salir, cerrar, aceptar…), loading its chunk the first time; null when the link does not apply. */
  async enlace() {
    const v = dardosEnlace.vigente(); if (!v.enlace) return null;
    const e = v.enlace;
    return (enlaceDardos ??= loadThenCreate(() => import("./dardos-enlace.ts"), (m) => m.crearEnlaceDardos({ enlace: e, view, nombre: () => session.who?.nombre ?? tx("Guest", "Invitado"), mundo: () => nombreDelMundo || document.title }))).get();
  },
  /** The chunk failed every attempt this page allows: only a reload asks for it again. */
  agotado: (): boolean => enlaceDardos?.exhausted() ?? false,
};

// ---- dardos v1: the throwing view (mouse, flick, keys) and «En tu pared (AR)» arrive with the first dartboard ----
const montarDardosHud = onDemand("dardos", () => import("./dardos.ts"), (m) => m.montarDardos({ dardos, view, session, hud: document.getElementById("dardos-hud")!, alMontar: (dardosHud) => exponerSiHay({ dardosHud }) }));
dardos.alCambiar(() => { if (dardos.sitios().length) void montarDardosHud(); }); // f2: darts switched off: nothing to load

// ---- the hoop: its HUD, its 3D and the hoop on your wall (AR) arrive with the first one ----
const montarCanastaHud = onDemand("canasta", () => import("./canasta.ts"), (m) => m.montarCanasta({ canasta, view, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), hud: document.getElementById("canasta-hud")! }));
canasta.alCambiar(() => { if (canasta.sitios().length) void montarCanastaHud(); });
alPrimerCuadro(() => void mountWhenLoaded("actividades", () => import("./actividades.ts"), (m) => m.montarActividades({ pesca, dardos, canasta })));

// ---- S6f: everything sounds through ONE door — the catalogue file if there is one, and if not the synthesised recipe; buttons,
// my steps, my jump and my landing are local, and what is shared (door, lock, machine, dice, darts, fish, teleport) is sent by the
// server. Lazy, so it stays out of the startup bundle. ----
alPrimerCuadro(() => void mountWhenLoaded("sonidos", () => Promise.all([import("./sonidos.ts"), import("../../packages/render/src/audio/sonar.ts")]), async ([m, { crearPuerta, ponerPuerta }]) => { // t_45ef2f70: the house sounds (and the voice pool behind them) wait for the first frame; until then the notices keep their oscillator notes
  const puerta = ponerPuerta(crearPuerta());
  sonarServidor = (s) => puerta.sonar(s.id, { semilla: s.semilla, donde: s.donde ?? null });
  m.montarSonidos({ session, pesca, suelo: () => view.entorno.estado().suelo?.tipo ?? null, misiones }, puerta);
  // The ambient BED: only if the world asks for it in its sheet (`audio.ambiente`), and with the gain it says
  // (×0.042 by default, the volume its author wanted). On top rules the player's «ambiente» slider: at zero,
  // it does not even start. The SYNTHESISED beds and layers stay off except those the world names in `ambiente_sintetizado`.
  // The Director's scene can bring a bed of its own (escena@1 `ambiente`): it replaces the world's while the scene is on, and a
  // scene without one gives the world's back. Applied now (a scene may already be on) and at every scene change.
  const a = (await estadoP)?.audio;
  const ponerAmbiente = () => { if (a || dirigir.ambienteActual()) puerta.ambiente(ambienteDeEscena(dirigir.ambienteActual(), a)); };
  ponerAmbiente();
  dirigir.alCambiar((que) => { if (que === "actual") ponerAmbiente(); });
}));

// ---- U10: the microphone (button or Q): your voice to who is near; theirs from where they stand ----
const subtitulos = montarSubtitulosPuerta({
  activo: () => leerAjuste("accesibilidad.subtitulosVoz") === true,
  nombre: (q) => chatDePagina.nombres.get(q) ?? null,
  relativa: (q) => { const r = session.entity < 0 ? undefined : session.remotePositions().find((x) => x.id === q); if (!r) return null; return { yaw: view.cam.yaw(), yo: session.selfPosition(1), otro: r }; },
  campoH: () => (360 / Math.PI) * Math.atan(Math.tan(Math.PI / 6) * (innerWidth / Math.max(1, innerHeight))), // vertical field assumed 60°
});
chatDePagina.alLlegar((l) => { if ((l.tipo === "cerca" || l.tipo === "zona") && !l.tuyo && iaPagina.es(l.quien)) subtitulos.linea(l.quien, l.texto); }); // the words of an AI's voice
iaPagina.alCambiar((q, ficha) => { if (!ficha) subtitulos.olvidar(q); }); // an AI left the world, heard or not: its line goes
const voz = montarVoz({ subtitulos, session, view: { label: (t, text, ms, suave) => view.label(t, text, ms, suave), cam: view.cam, voz: (id, nivel) => view.voz(id, nivel) }, escribiendo, ajuste: leerAjuste, vr: { activo: () => view.vr.active, cerrada: () => condiciones.cerrada(), nota: (t) => view.vr.nota(t) }, decir: (t) => { decirALectores(t); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } } });
// ---- VOZ1: an AI inhabitant's near lines are also read aloud (world switch + «Hear the AI inhabitants» setting; the bubble over its head is the caption) ----
const opcionesVozIA: Parameters<typeof import("./voz-ia.ts").montarVozIA>[0] = { chat: chatDePagina, esIA: (q) => iaPagina.es(q), activa: () => interruptorVozIA.activa() && leerAjuste("sonido.vozIA") !== false, distancia: distanciaA, volumen: () => Number(leerAjuste("sonido.avisos") ?? 100) / 100, oculta: () => document.hidden, vozOidaHace: (q) => voz.oidaHace(q), yaLoDice: () => leerAjuste("accesibilidad.vozMotor") === true,
  subtitulo: (q, t, ms) => { view.bubble(q === session.entity ? "self" : q, t, ms); subtitulos.sintetizada(q); }, avisar: (t) => { if (view.vr.active) { try { view.vr.nota(t); } catch { /* VR off */ } } else anunciar(t); } };
type VozIAReal = ReturnType<typeof import("./voz-ia.ts").montarVozIA>;
let vozIAReal: VozIAReal | null = null; // the real mount lands after the first frame (it is not needed to draw it: first-load cap)
alPrimerCuadro(() => void mountWhenLoaded("voz-ia", () => import("./voz-ia.ts"), (m) => { vozIAReal = m.montarVozIA(opcionesVozIA); }));
const vozIAPagina = { estado: (): EstadoVozIA => vozIAReal?.estado() ?? { activa: false, capaz: false, motivo: "cargando", dichas: 0, ultimas: [], omitidas: {} }, cortar: () => vozIAReal?.cortar(), vocesCargadas: () => vozIAReal?.vocesCargadas() ?? false };

// ---- M18b: the Graboso (button or K): out = recording what your camera sees + your microphone, 30–60 s hard cap, then a clip to download ----
const graboso = montarGrabosoPuerta({ lienzo: view.renderer.domElement, view, xr: { presentando: () => view.renderer.xr.isPresenting, espejo: view.espejoGrabar }, barra: document.getElementById("barra-arriba"), permiso: { libre: () => inventarioCtl.grabosoLibre(), alCambiar: inventarioCtl.alCambiar }, qa: { activa: () => qaAhora().activa, billete: () => localStorage.getItem(GUARDA) }, decir: (t) => { decirALectores(t); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } } });

// ---- J3: the chat box (Enter opens, Enter sends, Escape closes; a «Chat» button on touch screens) ----
const cajaChat = montarChat(chatDePagina, document.getElementById("chat")!, () => llamarIA.cerca()[0]?.local?.());
montarPensando({ ia: iaPagina, nombre: (q) => chatDePagina.nombres.get(q) ?? null, distancia: distanciaA, idioma: () => document.documentElement.lang, raiz: document.getElementById("chat")! }); // t_466efdb8: «Ada está pensando…» with a tiny orb, under the chat list

// ---- M18 (trozos 2 y 3): «Compartir pantalla» (button or P): your screen on the nearest video screen of the world, seen by
// everyone near it through the server's relay (apps/plaza/pantalla-red.ts, WebCodecs), or in a floating window only you see ----
const decirPantalla = (t: string) => { decirALectores(t); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } };
const informarPrueba = (clave: string, veredicto: string, nota?: string): void => { const q = qaAhora(); if (q.permitida) session.report({ k: "prueba", clave, veredicto, qa: marcaQA(q).qa ?? "prueba", ...(nota ? { nota } : {}) }); };
const vozQAPagina = new Promise<ReturnType<typeof import("./voz-qa.ts").montarVozQA>>((ok) => alPrimerCuadro(() => void mountWhenLoaded("voz-qa", () => import("./voz-qa.ts"), (m) => ok(m.montarVozQA({ activa: () => qaAhora().activa, billete: () => localStorage.getItem(GUARDA), decir: decirALectores, servidor: activos, informar: informarPrueba, teclas }))))); // QA: the card with the tests, the voice of the whole session and the end (QAV1); the voice starts at the first gesture, only while QA is on
void estadoP.then(() => vozQAPagina).then((v) => v.revisar()); // a slow /status still brings the card
// The network side is a lazy chunk (first-load budget): it is fetched the first time a share is announced to this page or this page starts
// one. What arrives meanwhile is kept (a few hundred messages at most) and replayed to it in order; a viewer then waits for a key frame.
type PantallaRed = ReturnType<typeof MontarPantallaRed>;
let pantallaRedCargada: PantallaRed | null = null, pantallaRedPromesa: Promise<PantallaRed> | null = null;
const pantallaRedCola: ((r: PantallaRed) => void)[] = [];
const trozoRed = boundedLoad(() => import("./pantalla-red.ts"));
const cargarPantallaRed = (): Promise<PantallaRed> => pantallaRedPromesa ?? (pantallaRedPromesa = trozoRed.get().then((m) => {
  const r = m.montarPantallaRed({ session, view, decir: decirPantalla, senderName: id => chatDePagina.nombres.get(id),
    nombreDe: (key) => String(constructor.objeto(key)?.nombre ?? ""), alPararPropia: (key, definitivo) => compartir.alPararPropia(key, definitivo) });
  pantallaRedCargada = r;
  for (const f of pantallaRedCola.splice(0)) f(r);
  return r;
}, (e: unknown) => { pantallaRedPromesa = null; throw e; })); // a failed download is asked for again (bounded)
const alCargar = (f: (r: PantallaRed) => void) => { if (pantallaRedCargada) { f(pantallaRedCargada); return; } if (pantallaRedCola.length < 300) pantallaRedCola.push(f); cargarPantallaRed().catch((e) => { if (!trozoRed.exhausted()) console.warn(`[pantalla] live media did not load: ${(e as Error)?.message ?? e}`); }); };
session.onPantallaEstado = (e) => alCargar(() => session.onPantallaEstado?.(e));
const pantallaRed = { get estado() { return pantallaRedCargada?.estado ?? { enviando: null, viendo: 0, tramasEnviadas: 0, saltadas: 0, bytesEnviados: 0, tramasVistas: 0, sonidoEnviado: 0, sonidoBytes: 0, sonidoOido: 0, sonidoSaltado: 0, error: "" }; }, recibida: (key: string) => pantallaRedCargada?.recibida(key) ?? 0,
  liveAt: (key: string) => pantallaRedCargada?.liveAt(key) ?? null,
  confirmar: (emision: number) => pantallaRedCargada?.confirmar(emision, () => session.features.send("misiones", "confirmarDirecto", { emision }).ok) ?? false,
  ajenaEn: (key: string) => pantallaRedCargada?.ajenaEn(key) === true, pararAjena: (key: string) => pantallaRedCargada?.pararAjena(key) === true };
const compartir = montarPantalla({
  abrirPanel: () => abrirPantalla(undefined, "capture"),
  view, escribiendo, construyendo: () => construyendo(view), puedeMostrar: key => ajustesMundo.estado.compartir !== false || ajustesMundo.live.allowed(key), alPermiso: ajustesMundo.alPermiso, red: { empezar: (k, s) => cargarPantallaRed().then((r) => r.empezar(k, s)), parar: () => { if (pantallaRedPromesa) void pantallaRedPromesa.then((r) => r.parar(), () => {}); } },
  yo: () => (session.entity >= 0 ? session.selfPosition(1) : null),
  nombreDe: (key) => String(constructor.objeto(key)?.nombre ?? ""),
  decir: (t) => { decirALectores(t); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } },
});

// The moderator inbox loads on a private notice or from the sharing page. Only an explicit press opens it.
let liveInbox: Promise<(() => void) | void> | undefined;
const requestsChunk = boundedLoad(() => import("./pantalla-solicitudes.ts"), Infinity);
const cargarPeticiones = () => liveInbox ??= requestsChunk.get().then(m =>
  m.mountRequests(ajustesMundo.live, id => chatDePagina.nombres.get(id), key => String(constructor.objeto(key)?.nombre ?? ""), () => dirigir.estado.puede || ajustesMundo.estado.puede)
).catch(() => { liveInbox = undefined; decirPantalla(tx("Could not load live requests.", "No se pudieron cargar las peticiones de directo.")); });
ajustesMundo.live.subscribe(() => { if (ajustesMundo.live.inbox.size) void cargarPeticiones(); });

// Shares belong to one connection. Discard announcements still waiting for the lazy chunk too.
stopLiveMedia = () => {
  ajustesMundo.live.clear();
  pantallaRedCola.length = 0;
  pantallaRedCargada?.cerrarTodo(false);
  compartir.parar(tx("connection lost; share again to resume", "conexión perdida; vuelva a compartir para continuar"));
};

// ---- «Watch full screen»: seated before a 3D screen that shows a share or a video, an extra button (F) opens that picture full screen; local only, not offered in VR ----
// Seat shortcut and viewer panel share one lazy overlay and keyboard listener.
const loadFullscreen = (() => {
  const sentadoAhora = () => { const k = asiento.mio(), v = k ? asiento.lista().find((c) => c.id === k) : undefined; return v ? { x: v.x, z: v.z, mira: v.mira } : null; };
  const chunk = boundedLoad(() => import("./pantalla-completa.ts"), Infinity);
  const mount = () => chunk.get().then((m) => {
      const pc = m.montarPantallaCompleta({
        view, escribiendo, sentado: sentadoAhora,
        teclaLibre: () => pesca.estado().fase === "nada" && document.getElementById("panel-construir")?.hidden !== false && !document.body.classList.contains("modo-foto") && !document.body.classList.contains("rueda-abierta"), // F reels while fishing, frames in the builder and the photo mode, and the wheel takes it
      });
      exponerAntes({ pantallaCompleta: pc });
      return pc;
  });
  let pending: ReturnType<typeof mount> | undefined;
  const load = () => pending ??= mount().then(pc => { clearInterval(espera); return pc; }).catch(error => { pending = undefined; throw error; });
  const espera = setInterval(() => {
    if (sentadoAhora() && view.pantallasMostrando().length) void load().catch(() => clearInterval(espera));
  }, 500);
  return load;
})();

// ---- J4/J5: what you can use from close by (E, a click, the prompt button), conversations, the quest book (J) ----
const interaccion = montarInteraccion({ session, view, control: control.puede, ajeno: () => pesca.estado().fase !== "nada" || dardos.tirando() || canasta.tirando() || document.body.classList.contains("modo-foto"), boton: document.getElementById("interactuar") as HTMLButtonElement, ofrece: (f, k) => misiones.ofrece(f, k) && pesca.ofrece(f, k) && dardos.ofrece(f, k) && canasta.ofrece(f, k) && cerradurasPagina.ofrece(f, k) && lucha.ofrece(f, k), ocupado: () => !!misiones.dialogo(), decir: (t) => { if (view.vr.active) view.vr.nota(t); else anunciar(t); }, locales: (x, z, y) => [...asiento.cerca(), ...jetpack.cerca(), ...huecos.cerca(x, z, y), ...cerradurasPagina.cerca(x, z), ...videoMandos.cerca(x, z), ...llamarIA.cerca()], pinchar: (key) => huecos.pinchar(key) || enlaces.pinchar(key),
  persona: (x, y) => { const q = view.pickPerson(x, y); return q !== null && gente.tarjeta(q); } }); // ux2-gente: a click on someone = their card
conectarAccesos({ interactuar: () => interaccion.pedir() }); // the bar's «Interact» with no prompt on screen
const informeResultados = crearInforme(misiones, (t) => { if (view.vr.active) view.vr.nota(t); else anunciar(t); }); // before the dialogue and XR: it hears every answer chosen on this page
alCambiarIdioma((i) => misiones.leerEn(i)); // the world's words follow Settings → Language, for this player only (runs now too)
misiones.alCambiar(() => interaccion.mirar()); // a conversation opens or a step changes: the prompt follows at once
acciones.conectar((r) => session.report(r)); // read at call time: the «Enviar el informe de la sesión» switch (menu-ajustes.ts) silences these too
// QA in the world: an answer of the QA adventure carries a verdict (pnj@1 option `qa`); the server tells this page and it goes to the session log as a `prueba` report.
// Marked `qa` whenever the server allows QA (the lenses when QA mode is on): the server keeps the report only in QA mode, so on any other server nothing is written.
misiones.alPrueba((prueba, veredicto) => { informarPrueba(prueba, veredicto); void vozQAPagina.then((v) => v.contestada(prueba, veredicto)); });
view.manos.on((e) => { if (e.tipo === "soltar") acciones.registrar("soltar", { detalle: e.que }); else if (e.tipo === "salto") acciones.registrar("salto-manos"); });
// TIR1: throwing what you carry (hold R, release; VR: open the grip moving). The code is fetched the first time a thing is in your hand: nothing of it is needed for the first frame.
{ const pedir = mountOnFirstAsk("lanzar", () => import("./lanzar.ts"), (m) => m.montarLanzar({ cogibles: cogiblesCtl, cam: view.cam, teclas, escribiendo, manos: view.manos, vrActivo: () => view.vr.active, gesto: (id) => session.features.send("gestos", "hacer", { gesto: id }), nota: (t) => { if (view.vr.active) view.vr.nota(t); } })); const montar = (): void => { if (cogiblesCtl.mias().length) pedir(); }; cogiblesCtl.alCambiar(montar); montar(); }
{ const soltar = inventarioCtl.soltar.bind(inventarioCtl); inventarioCtl.soltar = (id, n) => { const r = soltar(id, n); if (r.ok) acciones.registrar("soltar", { detalle: "bolsa" }); return r; }; } // the Bolsa's «Soltar» (the panel and the VR card go through this)
{ const tirar = dados.tirar.bind(dados); dados.tirar = (expresion, sitio, oculta) => { const r = tirar(expresion, sitio, oculta); if (r.ok) acciones.registrar("dados", { detalle: expresionDeDados(expresion), activo: oculta === true }); return r; }; }
const xr = montarXR({ session, view, misiones, interaccion, enlaces, huecos, puede: control.puede }); // J4: + the ray points at things with a link and the trigger asks before opening // J10: hands in VR take, point and answer; what you took is in your hand
let condicionesXR: { tick(): void } | null = null; // condiciones/c4: the bubble inside the headset — loaded with the VR chunk below, only where the browser can present VR
montarDialogoPuerta(misiones, document.getElementById("dialogo")!, view, { donde: () => null }); // UI 0.200: a side card, not beside the speaker; handing an anchor over is what makes it draggable
montarFlecha({ misiones }); // T3: idle costs nothing; with a step that points at a button it follows the button
const nombres = montarVerNombres(view); // U22: Alt / «Nombres» button / gamepad Back: every name; otherwise only who you look at and who speaks
misiones.alCambiar((que) => { if (que === "dialogo") { view.hablando(misiones.dialogo() ? `pnj:${misiones.dialogo()!.pnj}` : null); const d = misiones.dialogo(); if (d) interaccion.callar("pnj", d.pnj); } }); // U22: the one you talk to shows its name; MIS2: her offer has been made — quiet until you leave her reach and come back
// Everybody's results: the same panel from the traveller's book and from the game menu
const informeGrupo = panelOnDemand(() => import("./informe-director.ts"), (m) => m.crearInformeDirector({ fuente: misiones.informeTodos, mundo: () => nombreDelMundo ?? "" }), (reload) => {
  const t = reload ? tx("The results could not be opened. Reload the page and try again.", "No se han podido abrir los resultados. Recarga la página y vuelve a intentarlo.")
    : tx("The results could not be opened. Try again, or reload the page.", "No se han podido abrir los resultados. Vuelve a intentarlo o recarga la página.");
  if (view.vr.active) view.vr.nota(t); else anunciar(t);
});
// asked from the book, closing the book before the panel arrives drops the request
const verTodos = (que: "abrir" | "descargar", desdeLibro = false) => informeGrupo.ask((p) => p[que](), () => !desdeLibro || !document.getElementById("libro")!.hidden);
const libroUI = montarLibro(misiones, {
  informe: { puede: () => dirigir.estado.puede, abrir: () => verTodos("abrir", true), descargar: () => verTodos("descargar", true) },
  boton: document.getElementById("misiones") as HTMLButtonElement, panel: document.getElementById("libro")!, linea: document.getElementById("mision-seguida")!,
  nota: document.getElementById("mision-nota")!, view, here: () => (session.entity >= 0 ? session.selfPosition(1) : null),
  oir: (fn) => session.features.tap(fn), ajuste: leerAjuste, // U14 (3): it opens by itself on accepting; a step done = a short sound
  banner: document.getElementById("mision-completada")!, // U14 (6): «Misión completada»
  evaluacion: document.getElementById("evaluacion")!, // P13: the end evaluation card
  ahora: document.getElementById("mision-ahora")!, // H3: the quest card while building
});
montarTarjetaMision({ session, view });

// ---- Y1: the Inventario panel (L, «Inventario»): what you carry and your Reserva; the sheet shows its summary ----
const inventario = montarInventarioPuerta(inventarioCtl, document.getElementById("inventario-abrir") as HTMLButtonElement);

// ---- J5: minimap (corner), big map (M, «Mapa») and player sheet (I, «Ficha»); other branches' contracts are read
// as parameters (misiones.objetivos/resumen, chat.nombres…) ----
// What late pieces borrow from the page (sheet, map, character card, book, fishing, chooser, voice search, headset menu): empty until everything is built.
let conectadas: Record<string, any> = {};
const otros = () => conectadas;
conectarHud(otros); conectarLibro(otros); conectarListaVoz(otros);
// MIS-257 (t_fb535386): the map's «Ir» walks you there. ir-andando.ts only decides the direction each tick; readAxes below feeds it
// to the simulation as the stick, so walls and slopes work as for a person, and any hand on the controls stops it.
const andar = crearIrAndando({
  ahora: () => performance.now(),
  alTerminar: (f) => { if (f.motivo !== "cancelado" && f.motivo !== "llegada") anunciar(frase(f.motivo, f.destino.nombre)); mapa.andandoTermino(f); }, // the arrival is said by the map (quitarDestino)
});
let andarCorrer = false;
/** The id of a world object from a map marker's id (`c:objetos:<id>`); "" for anything else (a person, a mission, a spot). */
const idDeObjeto = (marca: string): string => (marca.startsWith("c:objetos:") ? marca.slice("c:objetos:".length) : "");
const mapa = montarMapaPuerta({ session, view, otros, mundo: estado?.mapa, /* CAM2: the points the world declares (ficha.json `mapa`, served by /status) reach the map */
  andar: { ir: (d) => { const yo = control.puede() ? session.selfPosition(1) : null; return yo ? andar.empezar(d, yo) : { ok: false, motivo: "invalido" as const }; }, parar: () => andar.cancelar(), activo: () => andar.activo() },  alAgente: (q) => { mapa.cerrar(); if (view.personaEnPantalla(q) && gente.tarjeta(q)) return; gente.elegir(q); }, /* the big map is a modal dialog: close it so the card shows; an AI behind the camera gets her sheet in «Gente» instead */ alIr: (donde) => { constructorUI.alIr({ id: donde.id.replace(/^c:objetos:/, "") }); },
  /* MIS-240: a thing of the world picked on the map: «Editar» opens Construir on it (only when you may build and it is an object, not a person or a mission) */
  puedeEditar: (donde) => { const id = idDeObjeto(donde.id); return id !== "" && constructorUI.puedeEditar(id); }, alEditar: (donde) => constructorUI.editar(idDeObjeto(donde.id)), teletransporte: { activo: () => viajar.activo(), ir: (x, z, nombre) => viajar.irAPunto(x, z, nombre) } });
// ---- N13: photo mode (P or the camera button): the photo owns the screen and the keys; your avatar stands still ----
const foto = montarFotoPuerta({ view, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), mapa, boton: document.getElementById("foto-abrir") as HTMLButtonElement, volverA: () => document.getElementById("camara-abrir"), ocupado: () => dardos.tirando(), registrar: (d) => acciones.registrar("foto", d),
  misiones, // P10: a quest's `foto` step hears the camera's pose (the server decides); a world without one never hears of it
  aparecer: { puede: () => (viajar.estado.recibido ? viajar.foto() : null), pedir: (s) => { viajar.aparecerEnFoto(s.x, s.y, s.z); } }, // N16: the world may put you at the photo's place
  portada: { puede: () => ajustesMundo.estado.puede && ajustesMundo.actual() !== null, usar: (f) => import("./foto-portada.ts").then((m) => m.ponerPortada(ajustesMundo, soltar.subirImagen, f)) }, // MIS-265: the photo as the world's cover
  decir: decirALectores });
montarObjetivo({ lucha, interaccion });
montarCombatePuerta({ lucha, reducido: () => leerAjuste("accesibilidad.menosMovimiento") === true, sueltas: () => false }); // combate nivel 2: the three skill slots (keys 1–3), with their cooldown shade — hidden until the page hears of fighting
const fuentesLucha = fuentesDeLucha(lucha); // the character HUD's Estado and Carga come from the lucha client (handed to hud-personaje.ts through conectarHud)
// ux2-barra: your sheet (C, keymap v1) opens from your card, top left (hud-personaje.ts); no «Ficha» under the minimap any more
// «Tú» (C): the avatar you wear (its portrait: tu-logica.ts) and the world's name, read when the sheet draws
const botonFicha = document.getElementById("hud-personaje-abrir") as HTMLButtonElement;
montarRotuloTu(botonFicha);
let nombreDelMundo = estado?.nombre ?? "";
conectarCapaMundo(fuenteCapaMundo); // the screens read the world's layer through capa-mundo.ts (a world that fixes nothing: the engine's spots, as before)
ajustesMundo.alCambiar((a) => { if (a.nombre) { nombreDelMundo = a.nombre; document.title = a.nombre; } }); // H7: the owner renames the world → every tab
// IA8 (M-11 groundwork): `?veria` opens a read-only panel that shows what an AI near you perceives (the bridge's `mirar`/`oir`, rebuilt from this page's own state). Off: nothing is loaded.
if (params.has("veria")) mountWhenLoaded("veria", () => import("./ver-ia.ts"), (m) => m.montarVerIA({
  ias: () => iaPagina.lista().map((x) => x.quien), escuchar: (fn) => session.features.tap(fn), anunciar: (t) => anunciar(t), idioma: () => document.documentElement.lang,
  fuente: () => { const p = session.selfPosition(1); return {
    mundo: location.host, ficha: nombreDelMundo || null, yo: { id: session.entity, x: p.x, y: p.y, z: p.z }, figuras: session.remotePositions().map((r) => ({ id: r.id, x: r.x, y: r.y, z: r.z })),
    nombre: (q) => (q === session.entity ? chatDePagina.miNombre() ?? session.who?.nombre ?? null : chatDePagina.nombres.get(q) ?? null), ia: (q) => iaPagina.de(q), cosas: session.features.cards(), reglas: session.features.stateOf("disparadores"),
    alcanzables: (x, z, y) => session.features.reachable(x, z, y), objetos: session.features.stateOf("objetos"), idModelo: (sha) => constructor.biblioteca.find((b) => b.modelo === sha)?.id ?? "subido",
  }; },
}).abrir(params.get("veria") === "abierto"));
const miAvatar = () => avatarQueLlevas(catalogoAvatares?.modelos, avatarUI?.eleccion("yo"), session.entity);
// The welcome belongs to loading, never a new gate. The server alone can ask for terms or a choice.
alPrimerCuadro(() => {
  if (!session.welcome || enVisor() || condiciones.cerrada()) return;
  carga.entrada(nombreDelMundo || location.host, chatDePagina.miNombre() ?? session.who?.nombre ?? tx("Guest", "Invitado"), miAvatar()?.nombre, interruptoresFunciones.actual()["elegir-avatar"] === true);
});
const ficha = montarFichaPuerta({ session, miNombre: chatDePagina.miNombre, ponerNombre: (n) => chatDePagina.decir(`/nombre ${n}`), view, desde: () => informe.bienvenidaMs, otros, avatar: miAvatar, mundo: () => nombreDelMundo,
  ...(catalogoAvatares?.modelos.length ? { cambiarAvatar: () => avatarUI?.abrir() } : {}) }, botonFicha);
alPrimerCuadro(() => void mountWhenLoaded("bienes", () => import("./bienes.ts"), (m) => m.montarBienes({ bienes, comprobar, ficha, boton: botonFicha, vitrina: (cv, model) => view.vitrina(cv, model) }))); // N10: the sheet's «Inventario» = your goods, their receipts (mounted after the first frame: first-load cap)
// ---- U24: the phone layout (six controls while playing): only a phone profile loads it, desktop and VR never see it ----
if (enMovil) mountWhenLoaded("movil", conSusHojas(() => import("./movil.ts")), (m) => m.montarMovil({ interaccion, acciones: [...acts, { id: "observar", get label() { return tx("Look", "Observar"); }, run: () => { interaccion.observarAlAlcance(true); } }], ocultos: () => ocultos, saltar: pedirSalto, reptar,
  vuelo: { puede: () => vueloDePagina.puede() || jetpack.mia() !== null, volando: () => session.volando(),
    volar: (activa: boolean) => { if (!control.puede()) return; if (jetpack.mia()) jetpack.despegar(activa); else vueloDePagina.volar(activa); },
    subir: mandosVuelo.subir, bajar: mandosVuelo.bajar },
  cajaChat, mapa, misiones, pesca, nombres, simulada: perfil().forzado && !matchMedia("(pointer: coarse)").matches }));

// ---- determinism probe: replay the reference run here and compare with the server's number ----
const { probe, runProbe } = crearSonda(() => session.welcome!.ref);

// ---- input: keyboard and a touch joystick, both reduced to two int8 axes ----
const keys = control.keys;
addEventListener("keydown", (e) => { if (!escribiendo(e)) keys.pulsar(e); }); // J3: typing never moves you
addEventListener("keyup", keys.soltar); // always: a key let go inside a box must not stay held
const joy = document.getElementById("joy")!, knob = document.getElementById("knob")!;
const JOY = enMovil ? { d: 130, k: 54, max: 52 } : { d: 110, k: 40, max: 45 };
if (enMovil) view.cam.ajustar({ zonaAndar: ZONA_ANDAR_MOVIL });
let touch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
addEventListener("pointerdown", (e) => {
  if (!control.puede() || e.pointerType === "mouse" || touch || view.cam.tieneDedo(e.pointerId)) return; // N1: right-half fingers turn the camera
  if (enMovil && !enZonaAndar(e.clientX, 0, innerWidth, ZONA_ANDAR_MOVIL)) return; // U24: outside the left third only the camera listens
  touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  joy.style.display = "block"; joy.style.left = `${e.clientX - JOY.d / 2}px`; joy.style.top = `${e.clientY - JOY.d / 2}px`;
});
addEventListener("pointermove", (e) => {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y, len = Math.hypot(dx, dy), max = JOY.max, k = len > max ? max / len : 1;
  touch.dx = (dx * k) / max; touch.dy = (dy * k) / max;
  knob.style.left = `${(JOY.d - JOY.k) / 2 + touch.dx * max}px`; knob.style.top = `${(JOY.d - JOY.k) / 2 + touch.dy * max}px`;
});
const endTouch = (e: PointerEvent) => { if (touch && e.pointerId === touch.id) { touch = null; joy.style.display = "none"; } };
addEventListener("pointerup", endTouch); addEventListener("pointercancel", endTouch);
/** Let go of everything the flat page holds (keys, the touch stick): the headset took over or the tab went away. */
function soltarEntradaPlana(): void {
  if (keys.size) keys.clear();
  if (touch) { touch = null; joy.style.display = "none"; }
}
addEventListener("blur", () => { sinFoco = true; keys.olvidar(); control.revisar(); });
addEventListener("focus", () => { sinFoco = false; control.revisar(); });
document.addEventListener("visibilitychange", control.revisar);
condiciones.alCambiar(control.revisar);

// ---- A08-M1: a gamepad plays the page; mando.ts is fetched only when one is connected ----
view.cam.mandosDe(() => mandos()); // every reader of the pad goes through its owner (dueno-mando.ts)
const cargarMando = mountOnFirstAsk("mando", () => import("./mando.ts"), (m) => m.montarMando({
  visor: () => view.vr.active === true,
  rueda: () => rueda.abierta(),
  cede: () => (pesca.estado().fase !== "nada" ? ["saltar", "soltar"] : interaccion.actual()?.feature === "pesca" ? ["saltar"] : []),
}));
addEventListener("gamepadconnected", cargarMando); // a reconnection asks again after a failed download
if (leerPads().some((g) => g?.connected)) cargarMando(); // pressed while the page was loading

// ---- J7b: the movement wheel (hold G, «Movimientos» on touch, Y on a gamepad); while open nobody walks ----
const avisar = decirALectores;
const rueda = montarRuedaPuerta({ gestos: gestosDePagina, favoritosIniciales: FAVORITOS_INICIALES, aviso: avisar, puede: control.puede,
  haciendo: () => view.avatares().lista.find((a) => a.id === "yo")?.movimiento ?? null,
  // t_3f0e5846: the files of the move being pointed at are fetched while the person decides, so the first time it plays it does not wait
  alVer: (id) => view.precargarMovimientos(gestosDePagina.lista.find((m) => m.id === id)?.clips ?? []) });

/** P7/P15: the touch «Movimientos» button and the bar's buttons («Saludar», «Bailar», «Recoger», «Soltar») follow the world's `interfaz.ocultar` (the keys G, H, F and Q still work). */
const ponerOcultos = (nuevos: ReadonlySet<Ocultable>): void => {
  ocultos = nuevos;
  const si = ocultos.has("gestos"), rb = document.getElementById("rueda-boton"); if (rb && rb.hidden !== si) rb.hidden = si;
  if (interfazMundo) document.getElementById("mas")?.setAttribute("aria-label", interfazMundo.rotuloMas(nuevos)); // P15 c: the phone's «…» names only what it offers, also when a late /status hides the gestures after it was built
  barraAcciones.repintar();
};
ponerOcultos(ocultos);

/** MIS-257: is a hand on the controls (a key, the touch stick, the pad, the headset's stick, a jump)? Then the walk-by-itself gives way. */
function manoEnMandos(): boolean {
  const pad = control.ejes("pad", view.cam.mando());
  return teclas.sujeta(keys, "adelante") || teclas.sujeta(keys, "izquierda") || teclas.sujeta(keys, "atras") || teclas.sujeta(keys, "derecha")
    || teclas.sujeta(keys, "saltar") || saltoPendiente || touch !== null || !!pad || (view.vr.active && Math.hypot(...(control.ejes("vr", view.vr.axes()) ?? [0, 0])) > 0.2);
}
// RUN_EDGE close to 1: most of the stick's travel walks, only the very end runs
// (was 0.9 — reached with barely half the throw, so there was no way to just walk).
const RUN_EDGE = 0.97;
/** This tick's run flag from the flat-screen pace (readAxes sets it, readButtons sends it). */
let ritmoCorrer = false;
const rumboImpulso = crearRumbo(); // dash: the last way you pushed (or the camera's front)
impulsoDePagina.rumbo = () => rumboImpulso.dar(view.cam.yaw());
volteretaDePagina.rumbo = () => rumboImpulso.dar(view.cam.yaw()); // DSH1: the roll goes the way the dash would
impulsoDePagina.restante = () => session.predicho().imp; // the cooldown is the simulation's: read from the prediction
// IMP2: the drawn body glides over a dash instead of blinking (the true position is never touched). The module loads after the first frame.
let deslizador: Deslizador | null = null;
alPrimerCuadro(() => void mountWhenLoaded("impulso-deslizar", () => import("../../packages/render/src/impulso-deslizar.ts"), (m) => { deslizador = m.crearDeslizador(); }));
// DSH3: the drawn body fades while it dashes (a blink), and the first moments of a roll are drawn ahead of the server's push. Both load after the first frame, cost nothing idle.
let fundidor: Fundidor | null = null, duracionDeslizar: ((m: number, quieto?: boolean) => number) | null = null, adelanto: Adelanto | null = null;
alPrimerCuadro(() => void mountWhenLoaded("impulso-fundido", () => Promise.all([import("../../packages/render/src/impulso-fundido.ts"), import("../../packages/render/src/impulso-deslizar.ts"), import("./voltereta-adelanto.ts")]), ([f, d, a]) => {
  fundidor = f.crearFundidor(); duracionDeslizar = d.duracionMs; adelanto = a.crearAdelanto();
  let intentos = 0; const t = setInterval(() => { if (view.prepararCuerpo() || ++intentos > 30) clearInterval(t); }, 2000); // twin materials of your body, compiled off the frame
}));
impulsoDePagina.alTramo((quien, t, retraso, quieto) => {
  const clave = quien === session.entity ? "yo" : quien, ahora = performance.now(), m = Math.hypot(t.x1 - t.x0, t.z1 - t.z0);
  deslizador?.poner(clave, t, ahora, retraso, quieto);
  fundidor?.poner(clave, m, ahora, duracionDeslizar?.(m, quieto) ?? 0, retraso, quieto);
});
volteretaDePagina.alPedir((dx, dz) => { // not in «reduce motion», not inside a headset (the view never moves without the person moving), not in the air
  const yo = session.entity >= 0 ? session.selfPosition(bucle.mezcla()) : null;
  if (yo?.grounded && leerAjuste("accesibilidad.menosMovimiento") !== true && !view.vr.active && view.ar.state === "off") adelanto?.poner(dx, dz, yo, performance.now());
});
function readAxes(): [number, number] {
  andarCorrer = false; ritmoCorrer = false;
  if (andar.activo() && foto.activo()) andar.cancelar();
  if (andar.activo() && !rueda.abierta()) {
    const yo = session.entity >= 0 ? session.selfPosition(1) : null, e = yo ? andar.ejes(yo, manoEnMandos()) : null;
    if (e) { andarCorrer = e.correr; return [Math.round(e.x * STICK_MAX), Math.round(e.z * STICK_MAX)]; }
  }
  if (rueda.abierta()) return [0, 0]; // J7b: choosing a move never walks (walking would end it)
  // While the headset presents, ITS input is the only source of movement. A flat-page input
  // left held when the headset took over (a touch whose pointerup never comes, a stale Gamepad-API pad, a key)
  // used to keep driving you whenever the VR stick sat at zero: measured on a headset, 7.9 m/s in one fixed
  // direction with the controllers asleep and his hands tracked, until the world's edge. Drop them on the way in.
  if (foto.activo()) { soltarEntradaPlana(); return [0, 0]; } // N13: framing a photo, you stand still (the camera moves instead)
  if (view.vr.active) {
    soltarEntradaPlana();
    const [vx, vz] = control.ejes("vr", view.vr.axes()) ?? [0, 0];
    return [Math.round(vx * STICK_MAX), Math.round(vz * STICK_MAX)];
  }
  let x = 0, z = 0;
  if (teclas.sujeta(keys, "izquierda")) x -= 1;
  if (teclas.sujeta(keys, "derecha")) x += 1;
  if (teclas.sujeta(keys, "adelante")) z -= 1;
  if (teclas.sujeta(keys, "atras")) z += 1;
  if (touch) { x = touch.dx; z = touch.dy; }
  const pad = control.ejes("pad", view.cam.mando()); // N1: a gamepad's left stick
  if (pad && (pad[0] || pad[1])) { x = pad[0]; z = pad[1]; }
  [x, z] = haciaMundo(x, z, view.cam.yaw()); // N1: W walks where the camera looks
  if (view.ar.state === "placed") { const ar = control.ejes("ar", view.ar.axes()); if (ar) [x, z] = ar; } // J8b: walk on the table
  else if (!session.volando()) { // the person's «Pace» (controles.ritmo): a shorter push, or the run flag with one; flying keeps Shift's meaning
    const { andar: an, correr: co } = session.ritmoMundo();
    const ritmo = String(leerAjuste("controles.ritmo") ?? "normal");
    // the touch stick is analog: a dead zone, then in proportion up to the pace, then a smooth ramp to the run at the edge (no step between the two); Shift still runs
    const shift = teclas.sujeta(keys, "correr"), conTecla = ritmoConTecla(ritmo, shift); // under «Always run», Shift walks
    const e = touch && !(pad && (pad[0] || pad[1])) && !shift ? empujePalanca(x, z, ritmo, an, co) : empujeRitmo(x, z, conTecla.ritmo, conTecla.corriendo || !!(touch && Math.hypot(touch.dx, touch.dy) >= RUN_EDGE), an, co);
    x = e.mx; z = e.mz; ritmoCorrer = e.correr;
  }
  return [Math.round(x * STICK_MAX), Math.round(z * STICK_MAX)];
}

// ---- J2: Space jumps (again in the air: higher), Shift held runs; on touch screens a «Saltar» button and the stick
// pushed to its edge runs; in VR, A or X jumps and the stick at its edge runs. A tap waits for the next 20 Hz tick ----
let saltoPendiente = false;
const saltoSostenido = crearSaltoSostenido(); // sim 5: held to the top = full jump, let go early = a shorter one
addEventListener("keydown", (e) => {
  if (!control.puede() || !teclas.es(e, "saltar") || escribiendo(e)) return;
  e.preventDefault(); // no scrolling, no clicking the focused button
  if (!e.repeat) { saltoPendiente = true; saltoSostenido.tecla(true); }
});
addEventListener("keyup", (e) => { if (teclas.es(e, "saltar")) saltoSostenido.tecla(false); });
// TRE1: the climb key (X, hold) and, on a phone, a hold button that exists only while the world has climbing on
addEventListener("keydown", (e) => { if (teclas.es(e, "trepar") && control.tecla(e) && !escribiendo(e) && !e.ctrlKey && !e.metaKey && !e.altKey) trepaDePagina.sujetar(true); });
addEventListener("keyup", (e) => { if (teclas.es(e, "trepar")) trepaDePagina.sujetar(false); });
if (esTactil()) {
  const b = document.createElement("button");
  b.type = "button"; b.id = "trepar"; b.hidden = !interruptorTrepar.activa(); ligar(b, "textContent", "Climb", "Trepar"); ligar(b, "title", "Hold to climb the face in front of you", "Mantén para trepar la cara de delante");
  b.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); if (control.puede()) trepaDePagina.sujetar(true); }); // not a joystick touch
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => trepaDePagina.sujetar(false));
  interruptorTrepar.alCambiar(() => { b.hidden = !interruptorTrepar.activa(); });
  document.getElementById("acciones")!.prepend(b);
}
const mandosVuelo = crearMandosVuelo();
const pedirSalto = (): void => { if (control.puede()) saltoPendiente = true; }; // U24: the phone's big button (when nothing is near) and «…» jump through this
if (esTactil()) {
  const b = document.createElement("button");
  b.type = "button"; b.id = "saltar"; ligar(b, "textContent", "Jump", "Saltar"); ligar(b, "title", "Jump (again in the air: higher)", "Saltar (otra vez en el aire: más alto)");
  let porToque = false;
  b.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); porToque = true; if (control.puede()) { saltoPendiente = true; saltoSostenido.boton(true); } }); // not a joystick touch
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => saltoSostenido.boton(false));
  b.addEventListener("click", () => { if (!porToque) pedirSalto(); porToque = false; }); // screen readers click
  document.getElementById("acciones")!.prepend(b);
}
/** The dash rides in the tick's own input (BTN_IMPULSO + the heading in the stick axes), so the prediction does it in the same tick as the server; the feature then draws the trail. */
function tickConImpulso(mx: number, mz: number, botones: number): void {
  if (view.vr.takeImpulso() && hayImpulso(session.features.catalog)) impulsoDePagina.pedir(); // a click of a VR thumbstick: the same dash as the key, the button and the agent, only where the world's server carries the dash piece (VRA1)
  const r = impulsoDePagina.tomar();
  if (!r) { session.tick(mx, mz, botones); return; }
  const antes = session.predicho();
  session.tick(r[0], r[1], botones | BTN_IMPULSO);
  impulsoDePagina.tras(antes, session.predicho());
}
const aterrizarVR = crearAterrizarVR();
const aterrizarDePagina = (): void => { if (jetpack.mia()) jetpack.despegar(false); else vueloDePagina.volar(false); }; // the same ask as the phone's «Land»: the server decides
function readButtons(): number {
  let b = jetpack.descendiendo() && session.volando() ? BTN_BAJAR : 0;
  if ((trepaDePagina.quiere() || (view.vr.active && control.sostenido("agarre", view.vr.agarre()))) && !session.volando()) b |= BTN_TREPAR;
  if (view.vr.active && session.volando()) { const v = view.vr.alturaVuelo(); if (control.sostenido("altura", v !== 0)) { if (v > 0) b |= BTN_JUMP; else if (v < 0) b |= BTN_BAJAR; } if (aterrizarVR.paso(0.05, true, v < 0, session.selfPosition(0).y)) aterrizarDePagina(); } else aterrizarVR.paso(0.05, false, false, 0); // the right stick held down on the floor lands (vr-aterrizar.ts)
  if (foto.activo()) { saltoPendiente = false; reptar.soltar(); return 0; } // N13
  b |= reptar.botones(); // before the VR return below: the headset crawls too
  const saltoVR = view.vr.takeJump(), saltoVrAr = view.ar.takeJump() || saltoVR; // consume both, even if they coincide
  if (saltoVrAr) saltoSostenido.otro(); // a VR / AR press cannot be held
  if (saltoVrAr || saltoPendiente) { saltoPendiente = false; if (!rueda.abierta()) { b |= BTN_JUMP; if (!session.volando() && jetpack.mia()) jetpack.despegar(true); } } // jetpack: with the pack on, Space on the ground also asks to take off (the server decides)
  if (saltoSostenido.soltado() && !session.volando()) b |= BTN_JUMP_RELEASED; // sim 5: the key or button is up: a rise is cut short
  if (andarCorrer) b |= BTN_RUN; // MIS-257: a long walk-by-itself runs (ir-andando.ts), the last stretch walks
  if (view.vr.active) { if (mandoSostenido && view.vr.correr()) b |= BTN_RUN; return b; } // in VR only the headset's stick runs
  if (ritmoCorrer) b |= BTN_RUN; // readAxes decided it this same tick: Shift, the touch stick's edge or a pace above the walk
  else if (session.volando() || view.ar.state === "placed") { const alBorde = touch && Math.hypot(touch.dx, touch.dy) >= RUN_EDGE; if (teclas.sujeta(keys, "correr") || alBorde) b |= BTN_RUN; }
  b |= mandosVuelo.botones(session.volando() && !rueda.abierta()); // MOV1: the phone's held «Subir» / «Bajar»; nothing is held on foot
  b |= botonesDeVuelo({ has: (c: string) => (c === "Space" ? teclas.sujeta(keys, "saltar") : keys.has(c)) }, session.volando() && !rueda.abierta()); // H2: while flying a held Space climbs and a held Ctrl descends (on foot Space jumps once per press, above); the server decides who flies
  return b;
}

// Drain every latch, including XR presses produced between input ticks. Only the held source must return to neutral.
function descartarEntrada(): void {
  soltarEntradaPlana(); andar.cancelar(); interaccion.mantener.soltar();
  mandoSostenido = saltoPendiente = false; saltoSostenido.otro(); mandosVuelo.soltar(); trepaDePagina.sujetar(false); reptar.soltar();
  impulsoDePagina.tomar(); view.vr.takeImpulso(); view.vr.takeJump(); view.ar.takeJump();
  control.ejes("pad", view.cam.mando());
  if (view.ar.state === "placed") control.ejes("ar", view.ar.axes());
  if (view.vr.active) {
    control.ejes("vr", view.vr.axes()); control.sostenido("agarre", view.vr.agarre());
    if (session.volando()) control.sostenido("altura", view.vr.alturaVuelo() !== 0);
  }
}
function tickJugador(): void {
  control.revisar();
  if (!control.puede()) { descartarEntrada(); session.tick(0, 0, 0); return; }
  const [mx, mz] = readAxes();
  mandoSostenido = mx !== 0 || mz !== 0; rumboImpulso.ejes(mx, mz);
  tickConImpulso(mx, mz, readButtons());
  keys.finTick();
}

// ---- AR (J8) and VR (J6): the entry buttons, only where the device can (botones-entrada.ts) ----
montarBotonesEntrada({ view, session, enMovil, pesca, dardosEnlace, alPoderVR: () => { vrDisponible = true; } });

// ---- the version, at the foot of the settings (16-10: «la versión, 0.1…, sin branding»): the semantic version
// of package.json (docs/VERSIONES.md, STD-019), nothing else on screen; the server's build (/status `version`, «<commit>
// <date>», what /health, the installer and the world zip carry) only as the tooltip, for whoever helps with a fault ----
const versionMotor = document.getElementById("version-motor");
if (versionMotor) versionMotor.textContent = `v${versionPaquete}`;
alPrimerCuadro(() => void mountWhenLoaded("novedades", () => import("./novedades.ts"), (m) => m.montarNovedades(versionPaquete)));
void estadoP.then((st) => {
  if (!st) return;
  if (st.nombre) nombreDelMundo = st.nombre;
  if (st.espejo && !estado?.espejo) espejoCtl.configurar(st.espejo); // late /status: same
  ajusteEnlace = ajusteDeEstado(st.dardosEnlace); // dardos enlazados: the link this world's server says (late /status: same)
  if (st.nombre) document.title = st.nombre; // ADR-074: the world's name (its aventura/ficha.json), also when Caddy or vite serve the page
  if (st.tema) aplicarTema(st.tema, document.documentElement); // its look: CSS variables tema.css reads; none = the house's
  if (st.interfaz) void interfazTrozo.get().then((m) => { interfazMundo = m; const nuevos = m.ocultosDe(st.interfaz); if (nuevos.size !== ocultos.size || [...nuevos].some((g) => !ocultos.has(g))) ponerOcultos(nuevos); }).catch((e) => console.warn(`[interfaz] did not load: ${(e as Error)?.message ?? e}`)); // a /status (or this piece) that came after the 1.5 s wait: the same buttons go away now
  if (versionMotor && st.version) versionMotor.title = `build ${st.version}`;
}).catch(() => {});

// ---- N1: full screen ----
montarBotonPantallaCompleta(view);

// ---- T1: the reports to the server (entry, pulse, headset, console errors): envio-entrada.ts ----
const { informe, enviarEntrada, medidor, medidorUI, ritmoTexto, ritmoPruebas } = montarEnvioEntrada({ view, session, params, probe, qaAhora });
setInterval(() => session.ping(), 1000);
// t_9cb3f636: the heartbeat. A background tab says so (its timers run slowly there), and says «I am back» the moment it is shown.
inactividad = montarInactividad({ session, ventana: window, sesionXR: () => view.renderer.xr.getSession?.() ?? null, idioma: idiomaActivo }); // H1: the heartbeat also says whether a person really acted since the last one (key, click, touch, pad or headset controller)
setInterval(() => inactividad!.latir(), LATIDO_MS);
addEventListener("visibilitychange", () => inactividad!.latir());
// t_9cb3f636: the SERVER went silent: the notice (montar-hud.ts)
montarAvisoSilencio({ session, cerrada: () => conexionCerrada, reconectando: () => reconexion.activa() });
view.cam.malla(session.barridoCamara); // P1: the camera sphere also stops at the world's collision mesh (houses), not only at boxes
// ---- the display loop: 20 Hz ticks, the blended draw and the leaving of the loading screen (bucle-dibujo.ts) ----
const drawHud = crearDibujoHud({ hud, session, view, probe, inactividad: () => inactividad, lineasPanel: () => xr.lineasPanel(), lineasMedidor: () => medidorUI.lineaVR() });
const bucle = montarBucle({
  view, session, control, condiciones, tienda, presencia, misiones, informe, medidor, medidorUI, enviarEntrada, ritmoTexto, probe, runProbe, topeCarga,
  tickJugador, tocando: () => touch !== null,
  deslizador: () => deslizador, adelanto: () => adelanto, fundidor: () => fundidor,
  guia: () => guiaPagina, condicionesXR: () => condicionesXR,
  congelar: () => { const congelado = pausaCuadros > 0; if (congelado) pausaCuadros--; return congelado; }, // Y25: the hit pause holds the last picture for a few frames (the ticks went on)
  salido: () => salido, snapshotsAlCorte: () => snapshotsAlCorte,
  fallo: { hay: () => falloCarga !== null, quitar: () => { falloCarga?.quitar(); falloCarga = null; }, ofrecerMundo: () => ofrecerFallo("mundo") },
  pintarHud: drawHud,
});

// The first snapshot follows the switch state on the same socket. No switch: no poll, no import.
function entradaAvatar(terminar: (hecha?: boolean) => void): void {
  const avatar = avatarUI, mundo = estado?.nombre || location.host;
  if (!avatar || enVisor() || interruptoresFunciones.actual()["elegir-avatar"] !== true) { terminar(); return; }
  let almacen: Storage | null = null;
  try { almacen = localStorage; } catch { /* blocked storage: ask again on the next visit */ }
  if (recordado(almacen, mundo)) { terminar(); return; }
  const fallo = () => { anunciar(tx("The avatar chooser did not load. You can change your avatar later.", "No se cargó el selector. Puedes cambiar de avatar después.")); terminar(); };
  // Limit only the download, never the time a person needs to decide. A late chunk cannot reopen the panel.
  const limite = new Promise<null>((ok) => setTimeout(() => ok(null), 20000));
  void Promise.race([Promise.all([import("./elegir-avatar.ts"), avatar.completo()]), limite]).then((ms) => {
    if (!ms) { fallo(); return; }
    const [m, selector] = ms;
    // A reconnect or a new offer during the import takes precedence over the modal.
    if (control.esperaMundo() || condiciones.cerrada() || condiciones.estado.estallando) { terminar(false); return; }
    if (interruptoresFunciones.actual()["elegir-avatar"] !== true) { terminar(); return; }
    if (!m.montarElegirAvatar({ avatar: selector, mundo, nombre: chatDePagina.miNombre() ?? session.who?.nombre, almacen, enVR: enVisor, alCerrar: terminar }).abrir()) terminar();
  }).catch(fallo);
}

const inventarioPagina = { ...inventarioCtl, abrir: inventario.abrir, cerrar: inventario.cerrar };
const libroPagina = { abrir: libroUI.abrirEn, cerrar: () => libroUI.abrir(false) };
conectadas = { session, chat: chatDePagina, ia: iaPagina, misiones, mapa, ficha, miAvatar, estado: fuentesLucha.estado, carga: fuentesLucha.carga, inventario: inventarioPagina, funciones: interruptoresFunciones, libro: libroPagina,
  llamar: { ...llamarPagina, ...llamarIA }, view, voz, foto, viajar, gente, graboso, gestos: gestosDePagina, rueda,
  salida: { puede: () => session.entity >= 0 && !conexionCerrada && !reconexion.activa() && !enVisor(), salir: salirDelMundo } };

// handle for automated checks (tools/e2e.mjs)
publicar({ control: { puede: control.puede }, conexion: reconexion.estado, pintar, get consola() { return consolaViva; }, get musica() { return musicaVivo; }, musicaPagina, jetpack, trepar: trepaDePagina, gemelos, ajustesMundo, session, view, condiciones, probe, espacios, sucesos, cost: bucle.coste, informe, constructor, constructorUI, chat: chatDePagina, cajaChat, misiones, interaccion, huecos, enlaces, videoMandos, mapa, andar, ficha, miAvatar, ambiente, elementos, voz, compartir, xr, baculo, burbujas, pesca, lucha, estado: fuentesLucha.estado, carga: fuentesLucha.carga, bienes, dardos, dardosEnlace, dados, contadores, contadoresPagina, pescaPagina: () => pescaPagina, dirigir, foto, viajar, ia: iaPagina, burbuja: burbujaPagina, presencia, llamar: conectadas.llamar, gente, web: pantallasWeb, webPagina, video: pantallasVideo, disparadores, cable, graboso, inventario: inventarioPagina, cogibles: cogiblesCtl, vozIA: vozIAPagina, gestos: gestosDePagina, rueda, ancestros, ancestrosPagina, funciones: interruptoresFunciones, medidorVivo: medidorUI, ritmo: ritmoPruebas, espejo: espejoCtl, pantallaRed, libro: libroPagina, ventanas, describirFuncion }); // libro.abrir("insignias"), libro.cerrar(): the traveller's book on one section

// ---- t_5cff4f06: back to the city — hidden unless this world's mundo.ajustes.json sets ciudadUrl; ux2-barra: an entry
// of the bar's «Menú» (O), no longer a corner button ----
const ciudad = montarCiudad({ mundo: mundoPlaza, boton: document.getElementById("volver-ciudad") as HTMLButtonElement, icono });

// ---- rediseño v2 (story E): in VR, the wrist watch and the menu panel show what the computer's panels show. MIS-253: the three VR
// modules (menu, builder with the controller's ray, conditions panel) are one lazy chunk, fetched only where the browser can present
// VR: a computer or a phone without a headset never downloads them. `__numinia.menuVR` / `.constructorVR` appear when it lands ----
void view.vrSupported().then((ok) => {
  if (!ok) return;
  mountWhenLoaded("vr-menu", () => Promise.all([import("./xr-menu.ts"), import("./constructor-xr.ts"), import("./condiciones-xr.ts"), import("./pintar-vr.ts"), import("./escribir-vr.ts")]), ([{ montarMenuVR }, { montarConstructorVR }, { montarCondicionesXR }, { montarPintarVR }, { montarEscribirVR }]) => {
  // J3c: typing in VR — the chat box as the system keyboard, or dictation; offered by what the browser can do, never by its name
  const cajaTexto = document.getElementById("chat-texto") as HTMLInputElement | null;
  const escribirVR = montarEscribirVR({ caja: cajaChat, input: cajaTexto, cajaEl: cajaTexto, enFoco: () => document.activeElement, decir: (t) => chatDePagina.decir(t, "cerca"), nota: (t) => { try { view.vr.nota(t); } catch { /* VR off */ } }, inmersivo: () => view.vr.active,
    env: () => { const w = window as unknown as { SpeechRecognition?: never; webkitSpeechRecognition?: never }; return { virtualKeyboard: (navigator as unknown as { virtualKeyboard?: unknown }).virtualKeyboard, cajaEnfocable: !!cajaTexto, SpeechRecognition: w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null, idioma: () => document.documentElement.lang }; } });
  const constructorVR = montarConstructorVR(constructor, view); // M22b-3: the same builder, picked and moved with a VR controller's ray
  const pintarVR = montarPintarVR({ pintar, view, puede: () => constructor.estado.puede, deshacer: () => constructor.deshacer() }); // J18b story 4: the controller's trigger paints (lazy chunk with the other VR modules)
  const menuVR = montarMenuVR({ vr: view.vr, n: otros, ciudadUrl: ciudad.url, reptar, puedeConstruir: () => constructor.estado.puede, construirVR: constructorVR, pintarVR, colocar: () => colocarPagina?.opciones() ?? [], escribir: escribirVR, consola: () => consolaViva, teclado: { vistaVR: () => clavePagina.vistaVR() as never },
    experiments,
    sitioVR: (id) => xr.sitiosVR.sitio(id), // C8: «Fix these spots for the world»
    nombre: () => session.who?.nombre ?? "Invitado",
    gestosOcultos: () => ocultos.has("gestos"), // VRA1: a world that hides the gestures from the interface hides them from the wrist menu too
    obra: { hueco: (id) => constructor.huecos().find((h) => h.id === id) ?? null, imagenes: () => constructor.imagenes(), poner: soltar.rellenarYa },
    // the same line «Tú» shows on the computer (avatar · world · how long), never the guest's raw id
    linea: () => lineaDeTu({ avatar: miAvatar()?.nombre, mundo: nombreDelMundo, ms: informe.bienvenidaMs > 0 ? performance.now() - informe.bienvenidaMs : 0 }),
    retrato: () => { const id = miAvatar()?.id ?? idAvatarDe(avatarUI?.eleccion("yo"), estado?.avatar); return id ? `/retratos/${id}-cuerpo.webp` : null; } });
  elegirObraVR = menuVR.elegirObra;
  { // the movement help: the first-time guide when VR starts with bare hands, «salto» as its jump step, and the wrist help follows hands <-> controllers (guia-vr-cable.ts)
    // Optional help must not delay the rest of XR initialization.
    mountWhenLoaded("vr-help", () => import("./guia-vr-cable.ts"), ({ cablearGuiaVR }) => {
      cablearGuiaVR({ xr: (view as unknown as { renderer: { xr: never } }).renderer.xr, vr: view.vr as never, manos: view.manos as never, ayuda: menuVR.ayuda, cada: (f, ms) => { const t = setInterval(f, ms); return () => clearInterval(t); } });
    });
  }
  condicionesXR = montarCondicionesXR({ condiciones, vr: view.vr as never, mundo: () => nombreDelMundo, soportado: () => vrDisponible }); // condiciones/c4
  exponer({ menuVR, constructorVR, pintarVR, escribirVR });
  });
});

// ---- U11 + ux2-barra: one thing, one place, one key. The keymap supplies the current bindings.
// The order is CSS (`order`, tema.css ux2-barra): modules add
// their own buttons at different moments. The menus move the modules' own buttons in (menu-barra.ts): same ids, same
// handlers, same `hidden` rules ----
{
  const barra = document.getElementById("barra-arriba")!;
  const gear = document.getElementById("ajustes-abrir")!;
  // v2 paridad: icon, name and tooltip of every section come from the world's one list (menu-secciones.ts), the VR menu's too
  gear.classList.add("solo-icono"); rotularBoton(gear, "ajustes"); // its title carries its key (O)
  const mis = document.getElementById("misiones")!;
  mis.classList.add("solo-icono"); rotularBoton(mis, "misiones", { px: 22 });
  const invB = document.getElementById("inventario-abrir")!;
  invB.classList.add("solo-icono"); rotularBoton(invB, "bolsa", { px: 22 });
  for (const id of ["construir", "microfono", "gente-abrir", "inventario-abrir", "vr", "ar"]) { const e = document.getElementById(id); if (e) barra.appendChild(e); }
  // UI 0.200: on a computer voice and Bag live in their own corners. They leave the top bar, or moving that bar (`translate`) would drag them.
  const ancho = matchMedia("(min-width: 900px)");
  const repartir = (): void => {
    const fuera = ancho.matches && !document.documentElement.dataset.aparato?.startsWith("movil");
    for (const id of ["microfono", "inventario-abrir"]) { const e = document.getElementById(id); if (e) (fuera ? document.body : barra).appendChild(e); }
  };
  ancho.addEventListener("change", repartir); repartir();
  const nombrar = (): void => {
    for (const [b, nombre] of [[mis, tx("Book", "Libro")], [invB, tx("Bag", "Mochila")]] as const) { b.setAttribute("aria-label", nombre); b.title = nombre; }
  };
  alCambiarIdioma(nombrar); nombrar();
  montarMarcoAccesos({ senala: () => misiones.senala() }); // UI 0.200: what the Book offers leaves the top bar on a computer
  barra.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  const separador = document.createElement("span"); separador.className = "separador"; separador.setAttribute("aria-hidden", "true");
  barra.appendChild(separador);
  const botonBarra = (id: string, seccionId: string) => {
    const b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "solo-icono";
    const tecla = seccion(seccionId).tecla; if (tecla) b.setAttribute("aria-keyshortcuts", tecla);
    rotularBoton(b, seccionId);
    barra.appendChild(b); return b;
  };
  const libre = () => !document.body.classList.contains("construyendo") && !document.querySelector("dialog[open]") && !foto.activo() && !dardos.tirando();

  // «Cámara» (P): photo, record (K still records on its own), share the screen (where the browser can)
  const camaraB = botonBarra("camara-abrir", "camara");
  const pantallaB = document.createElement("button"); pantallaB.type = "button"; pantallaB.id = "pantalla-panel-abrir";
  const rotularPantalla = () => { pantallaB.innerHTML = `${icono("screencast")}<span>${tx("Screen", "Pantalla")}</span>`; };
  rotularPantalla(); alCambiarIdioma(rotularPantalla); pantallaB.addEventListener("click", () => abrirPantalla());
  const camara = montarCamara({ barra, boton: camaraB, libre, view, grabar: graboso.boton, video: pantallaB,
    foto: document.getElementById("foto-abrir") as HTMLButtonElement, compartir: document.getElementById("compartir-pantalla") as HTMLButtonElement,
    ajustes: () => abrirPantalla(undefined, true), sinImagen: () => graficoPerdido });
  abrirGrabacion = camara.abrirGrabacion;
  // the camera button says what is running behind it: recording (red) or sharing (sea green)
  const pintarCamara = () => {
    const e = estadoCamara({ grabando: graboso.boton.getAttribute("aria-pressed") === "true", compartiendo: compartir.estado.compartiendo });
    if ((camaraB.dataset.estado ?? null) !== e) { if (e) camaraB.dataset.estado = e; else delete camaraB.dataset.estado; }
    const t = e === "grabando" ? tituloDe("camara") + ": " + tx("recording", "grabando") : e === "compartiendo" ? tituloDe("camara") + ": " + tx("sharing your screen", "compartiendo tu pantalla") : tituloDe("camara");
    if (camaraB.title !== t) camaraB.title = t;
  };
  new MutationObserver(pintarCamara).observe(graboso.boton, { attributes: true, attributeFilter: ["aria-pressed"] });
  cadaVisible(pintarCamara, 500); pintarCamara();

  // «Teclas y ayuda»: the keys of this page, from the help line (#help) every module already writes into
  const ayudaB = document.createElement("button"); ayudaB.type = "button"; ayudaB.id = "teclas-abrir";
  rotularBoton(ayudaB, "teclas");
  const ayudaDlg = crearDialogo({ id: "teclas", titulo: () => tx("Controls and keys", "Controles y teclas"), tecla: "F1", accion: "ayuda", boton: ayudaB, alAbrir: () => pintarTeclas() });
  const pintarTeclas = (): void => { // the keys in effect, each one changed on the spot (teclas-ventana.ts, loaded the first time)
    mountWhenLoaded("teclas-ventana", () => import("./teclas-ventana.ts"), (m) => m.pintarVentanaTeclas(ayudaDlg.cuerpo, () => ayudaDlg.cerrar()));
  };
  alCambiarIdioma(() => { if (ayudaDlg.abierto) pintarTeclas(); }); // F1 left open follows the language
  ayudaB.hidden = !!enMovil; // a phone names no key

  // The game menu (menu-juego.ts, on demand): each entry opens the window the page already has
  const juegoB = montarPuertaMenu({
    abrirAjustes: () => abrirAjustes(), abrirAyuda: () => ayudaDlg.abrir(), abrirZona: () => ficha.abrir(), abrirGente: () => gente.abrir(), salir: salirDelMundo,
    hay: (id) => !(id === "ajustes" && gear.hidden) && !(id === "gente" && document.getElementById("gente-abrir")?.hidden),
    unido: () => session.entity >= 0 && !conexionCerrada && !reconexion.activa(), enXR: enVisor,
    modo: () => document.body.classList.contains("construyendo") || foto.activo() || dardos.tirando(),
  }, (menuJuego) => {
    if (edicionDePagina()?.disponible) menuJuego.agregar({ id: "editar-interfaz", etiqueta: tx("Edit interface", "Editar interfaz"), describe: tx("Bars and blocks of your screen", "Barras y bloques de tu pantalla"), accion: () => edicionDePagina()?.portada() });
    menuJuego.agregar({ id: "informe", etiqueta: tx("Download report", "Descargar informe"), describe: tx("Your results, as one file", "Tus resultados, en un archivo"), accion: () => informeResultados.descargar() });
    mountWhenLoaded("medidas", () => import("./medidas.ts"), (m) => m.montarMedidas({ menu: menuJuego, envia: misiones.informeTodos, aventuras: () => misiones.libro(), fps: () => bucle.fps(), aparato: () => (view.vr.active ? "gafas" : perfil().movil ? "movil" : "pc"), motor: () => `${versionPaquete} ${estado?.version ?? ""}`.trim() }));
    const entradaDirector = () => { // only for who may direct; the server refuses anyone else anyway
      menuJuego.quitar("informe-todos");
      if (dirigir.estado.puede) menuJuego.agregar({ id: "informe-todos", etiqueta: tx("Everybody's results", "Resultados de todos"), describe: tx("For whoever directs", "Para quien dirige"), accion: () => verTodos("abrir") });
      else informeGrupo.close();
    };
    dirigir.alCambiar((q) => { if (q === "permiso") entradaDirector(); });
    entradaDirector();
    exponer({ menuJuego, capas: { arriba: () => arriba()?.id ?? null, abiertas } });
  });

  // «Menú»: settings, full screen, back to the city (only where the world names one), the keys, the game menu
  const menuB = botonBarra("menu-abrir", "menu");
  montarMenuBarra({
    id: "menu-lista", barra, boton: menuB, get etiqueta() { return tx("Menu", "Menú"); }, hoja: () => tx("Top menu", "Menú superior"), // no key of its own: O opens Settings (menu-ajustes.ts)
    entradas: [gear, document.getElementById("pantalla"), document.getElementById("volver-ciudad"), ayudaB, juegoB].filter((b): b is HTMLButtonElement => b instanceof HTMLButtonElement),
  });
  exponer({ barra: { camara, menu: { abrir: () => document.getElementById("menu-abrir")?.click() } }, avatar: avatarUI });
}

// ---- N2: settings and capabilities (menu-ajustes.ts): gear + O, window.__numinia.ajustes / .capacidades. Applied here,
// before the first frame: the display loop above only draws from the next animation frame on ----
const ajustesPagina = montarAjustes({ qaPermitida: qaServidor, view, session, params, funciones, mapa, informe });
conectadas.ajustes = ajustesPagina;
// V13: the server learns whether this page reads captions (it then tells who speaks to you); the speaker's «CC» badge follows its answer
subtitulosVoz.leo(leerAjuste("accesibilidad.subtitulosVoz") === true);
ajustesPagina.alCambiar((id, v) => { if (id === "accesibilidad.subtitulosVoz") subtitulosVoz.leo(v === true); if (id === "qa.activa") void vozQAPagina.then((q) => q.revisar()); });
subtitulosVoz.alCambiar((n) => subtitulos.lectores(n));
vestirPaneles(); montarPuertas(); // the one frame (marco-casa.ts) on the book and Settings, now that both are mounted, and what its foot opens
alPrimerCuadro(() => void mountWhenLoaded("libro-codice-vigia", () => import("./libro-codice-vigia.ts"), (m) => m.vigilarCodice(() => session))); // the book's Codex marks what you stood near (every 4 s, nothing while you stand still)
montarPulsaciones({ ajuste: leerAjuste });
// QA1: `__numinia.qa` for agents (the entry and pulse reports carry the mark only when QA is on).
exponer({ qa: { get permitida() { return qaAhora().permitida; }, get activa() { return qaAhora().activa; }, get lentes() { return qaAhora().lentes; }, get ignoradas() { return qaAhora().ignoradas; }, estado: qaAhora, terminar: (confirmar = false) => vozQAPagina.then((v) => v.terminar(confirmar)) } });
if (qaAhora().ignoradas.length || qaAhora().pedidaSinPermiso) console.warn(qaAhora().pedidaSinPermiso ? "[qa] ?qa= ignored: this server does not allow QA mode (start it with MOTOR_QA=1)" : `[qa] unknown lenses ignored: ${qaAhora().ignoradas.join(", ")}; known: ${LENTES_QA.join(", ")}`); // i18n-ok: developer log
// D-076: the sun that follows the real one, only for a world that offers it AND a player who accepted (sol-real.ts)
const solReal = montarSolReal({ view, ajustes: ajustesPagina, decir: decirALectores });
exponer({ solReal });

