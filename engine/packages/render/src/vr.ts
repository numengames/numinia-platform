// VR session (J6 + J10): immersive-vr, a rig that follows the avatar, stick = movement intentions (left), snap turn in
// fixed steps (right stick), comfort vignette, your hands (manos.ts: a hand holding each controller, or your tracked
// hands), a panel with what you are doing, a dialogue panel you answer with the ray, and short notes in front of you.
// render only reports intentions (`axes()` in -1..1, world frame) and choices; the sim and the server decide.
// Only offered where WebXR VR exists (Quest, Pico, desktop headsets); phones and iPhone never see the button.
// Buttons (xr-standard): A or X jump · a click of either stick = the dash (6 m the way you head, 2 s apart) · B (right) closes the menu or leaves the dialogue · Y (left) opens/closes the menu ·
// trigger uses what the ray points at · grip takes what the hand touches · right stick: turn (sideways), and up/down
// moves through a dialogue's answers (A or the trigger chooses).
// Rediseño v2 (story E, maquetas p6/p7): turn the back of the LEFT wrist towards you and a watch shows on it (muneca.ts:
// «Menú» in the middle, microphone · camera · notices · back to the city around); «Menú» (or Y) opens the menu panel
// in front of you at 1.2 m (menu-invocado.ts; movable by its handle since C4) with the computer's sections; B, «Menú» again or its X close it.
import * as THREE from "three/webgpu";
import type { Lado, Panel } from "./manos.ts";
import { ladosDelMenu, type ManoMenuVR } from "./mano-menu.ts"; // t_d5f5523a: which hand carries the watch
import { createReloj, type EstadoReloj } from "./muneca.ts";
import { createMenuInvocado, type Proveedor } from "./menu-invocado.ts";
import { createAviso } from "./muneca-aviso-vr.ts"; // v1: the first-time «turn your wrist» notice
import type { BotonReloj, ModoXR, Vista } from "./menu-vr.ts";
import { FUENTE, PANEL, fondoGafas, recortar, type PathsIcono } from "./vr-pintura.ts";
import { wrap } from "./nombres.ts";
import type { ModoMovimientoVR, GestoAndarVR, VRState, VRHooks, DialogoVR } from "./vr-tipos.ts";
import { lienzo } from "./vr-lienzo.ts";
import { crearVineta, REDUCIDO_CONFORT } from "./vr-confort.ts";
import { crearTarjetaVR, type PaginaTarjeta } from "./vr-tarjeta.ts";
import { crearPanelDialogo } from "./vr-dialogo.ts";
import { crearSitiosVR } from "./vr-sitios.ts";
import { crearSueloXR } from "./vr-suelo.ts";
import type { AccionFichaVR, DatosFichaVR, FichaVR } from "./vr-ficha.ts"; // types only: the panel itself is fetched on first use (C5)
import type { CondicionesVR } from "./condiciones-vr.ts"; // types only: the entry bubble's panel is fetched on first use (c4)
import { colocarDelante } from "./panel-movible.ts";
import type { SitioCuerpo, IdSitioVR } from "./sitios-vr.ts"; // C7: a panel's spot measured from the body (pure)
import { TARJETA_VR, alturaTarjetaM } from "./tarjeta-vr-geom.ts"; // C6: the help/quest card's layout (pure)
import { notaSinMarcar, DIALOGO_VR, DIALOGO_NACE, ID_ASA_DIALOGO, yMedioOpcion, alturaDialogoM } from "./dialogo-vr-geom.ts"; // C5: the conversation panel's layout (pure)
import { palancaPagina, palancasDelPanel, type ModeloVR, type Zona } from "./condiciones-vr-geom.ts"; // pure numbers, no three.js
import { empujaFuera } from "./vr-paredes.ts";
import { acotarOffsetCm } from "./vr-altura.ts"; // J19: the floor correction
import { crearRemo, REMO_RITMO } from "./remo.ts"; // MIS-229: rowing with the hands
import { crearAndarBrazos, BRAZOS_RITMO } from "./andar-brazos.ts"; // walking by swinging the arms
import { rumboDePose, empujeEnMundo, rumboVR, palancasDeMando } from "./vr-direccion.ts"; // which way the stick pulls, and which stick walks (pure, tested)
import { pasoVR, VELOCIDAD_MAX, VELOCIDAD_MIN, ANDAR_MS, CORRER_MS } from "./vr-paso.ts"; // the stick's push and the run flag, speeds above 100 %
import { crearCorrerVR } from "./vr-correr.ts"; // VRL1: the run is the stick held at its edge for 0.3 s (not the instant edge, not a button)
import { desvioDeCabeza, merece } from "./vr-recentrar.ts"; // t_7d7e85d0: the head over the avatar's feet (the gap room-scale steps leave), pure and tested
import { completarSesionXR, textoDeFallo } from "./xr-compat.ts"; // old headset browsers lack XRSession.enabledFeatures (Chrome 105)
import { calentarOcultos } from "./precompilar.ts"; // MIS-200: warm what only VR draws while it is still hidden
import { crearEstable } from "./entrada-estable.ts"; // MIS-200: no VR drawing until the first calm frames
import { aplicarRendimiento, normalizarRendimiento, pedirFrecuencia, type RendererLike, type RendimientoXR, RENDIMIENTO_DEFECTO } from "./rendimiento-xr.ts"; // MIS-200: foveation, scale, multiview, 72 Hz
import { acercar, acotarAjusteSentado, crearMedidorSentado, elevacionSentado } from "./sentado-politica.ts"; // V7: seated mode
import { audio } from "./audio/nucleo.ts"; // S1: the engine's one audio graph (it sleeps when the session ends)
import { VUELO_CADUCA_MS, direccionVuelo, hayMovimientoVR } from "./vr-mandos.ts"; // VRA1: what the right stick's up/down means while flying, and what moves the view (pure, tested)
export type { ManosXR, ModoMovimientoVR, GestoAndarVR, VRState, VRHooks, DialogoVR } from "./vr-tipos.ts";

export const SNAP_DEG = 30;
/** Rediseño v2 (VR settings): the snap turn's steps the menu offers, and the stick's pace and the floor's lift limits. */
export const GIROS_DEG = [15, 30, 45] as const;
export const VELOCIDAD = { min: VELOCIDAD_MIN, max: VELOCIDAD_MAX } as const; // 40-200 %: above 100 % see vr-paso.ts (the cap is published in limits.json)
export const ALTURA_M = { min: -0.3, max: 0.6 } as const;
export const DEADZONE = 0.2;
/** How long a note stays in front of you (ms). */
export const NOTA_MS = 3500;
/** t_ab71cff0: the stick's intention is only trusted this long after the last XR frame (a hidden session has none). */
export const INTENCION_CADUCA_MS = 1000;
export { SALIR_CONFIRMA_MS } from "./vr-tarjeta.ts";

type XRLike = { isSessionSupported(mode: string): Promise<boolean>; requestSession(mode: string, init?: object): Promise<any> };
/** MIS-200: how long enter() waits for the hands before asking for the session (the click's activation is short-lived). */
const ESPERA_MANOS_MS = 1500;
const xrOf = (): XRLike | null => (typeof navigator !== "undefined" && (navigator as unknown as { xr?: XRLike }).xr) || null;

/** True only when this device can run an immersive-vr session. Never throws. */
export async function vrSupported(): Promise<boolean> {
  const xr = xrOf();
  if (!xr) return false;
  try { return await xr.isSessionSupported("immersive-vr"); } catch { return false; }
}

/** Stick value after dead zone, rescaled so it starts at 0. */
export function deadzone(v: number): number {
  const a = Math.abs(v);
  return a < DEADZONE ? 0 : Math.sign(v) * Math.min(1, (a - DEADZONE) / (1 - DEADZONE));
}

export { REDUCIDO_CONFORT, NIVELES_CONFORT, NOMBRES_CONFORT, siguienteConfort, nombreConfort } from "./vr-confort.ts";
export { envolver } from "./vr-lienzo.ts";

export function createVR(h: VRHooks) {
  const rig = new THREE.Group(); // the player's floor: follows the avatar, turns in snaps
  rig.visible = false;
  h.scene.add(rig);

  const vignette = crearVineta(); // comfort: only visible while moving/turning

  // the panel: what you are doing (the followed quest) and how the session goes. Y brings it in front of you (vr-tarjeta.ts).
  let pagina: PaginaTarjeta = "mandos";
  const { panel, panelTarjeta, sitioTarjeta, ponerTarjetaNace, pintarTarjeta, setPanel, salirMalla, panelSalir, pintarSalir,
    ajusteMalla, panelAjuste, pintarAjuste, olvidarPintura: olvidarTarjeta, texto: textoTarjeta, salirPide } = crearTarjetaVR({
    rig, pagina: () => pagina, confort: () => comfort, ponerConfort: (v) => { comfort = v; }, salir: () => { void exit(); },
  });
  // the dialogue panel (vr-dialogo.ts): what is open and which answer is marked live here
  let dialogo: DialogoVR | null = null, encima = 0;
  const { dialogoMalla, panelDialogo, sitioDialogo, pintarDialogo, olvidarPintura: olvidarDialogo, soltarAsa: soltarAsaDialogo } = crearPanelDialogo({
    rig, dialogo: () => dialogo, encima: () => encima, marcar: (n) => { encima = n; },
  });
  const delante = (m: THREE.Object3D, dist: number, abajo: number) => { // put a panel in front of the eyes, facing them
    const cam = h.renderer.xr.getCamera();
    const ojo = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const p = new THREE.Vector3().copy(colocarDelante(ojo, dir, { dist, bajo: abajo })); // C9: the shared rule
    rig.worldToLocal(p); m.position.copy(p);
    const mira = ojo.clone(); mira.y -= abajo; rig.worldToLocal(mira);
    m.lookAt(rig.localToWorld(mira.clone()));
  };

  // a note in front of you for a few seconds (quest steps done, «get closer», …)
  const N = lienzo(768, 112, 0.62);
  const nota = N.malla; nota.visible = false; nota.position.set(0, -0.22, -0.9); (nota.material as THREE.MeshBasicMaterial).depthTest = false;
  let notaHasta = 0, notaTexto = "";

  // N1c: room-scale walking (the player's real steps) moves the head INSIDE the rig via the headset's own
  // tracking — the sim never sees it (only the stick feeds `step()`), so until now a real step walked the
  // eye straight through a column or wall. `empuje` is the correction accumulated so far, applied on top
  // of the sim's `self` position every frame (that position keeps getting reset by the stick/server each
  // tick, so the push must be re-added, not stored on self).
  let cajas: Float32Array | null = null;
  let empujeX = 0, empujeZ = 0, chocaHasta = 0;
  const cabeza = new THREE.Vector3();

  let state: VRState = "off";
  let session: any = null;
  let comfort = 0.8; // 0 = off, 1 = strongest
  let modoMovimiento: ModoMovimientoVR = "mirada"; // t_bf8947cf: settings menu, remembered by the registry
  let gestoAndar: GestoAndarVR = "apuntar"; // MIS-229: the setting controles.gestoAndarVR
  const remo = crearRemo(), brazos = crearAndarBrazos(), manosBrazos: { lado: string; x: number; y: number; z: number }[] = [], manosRemo: { lado: string; delante: number }[] = [];
  let rendimiento: RendimientoXR = { ...RENDIMIENTO_DEFECTO }; // MIS-200: «Rendimiento en gafas», applied on entering
  let giroDeg: number = SNAP_DEG, yawDeg = 0, velocidad = 1, alturaM = 0; // rediseño v2: the menu's VR settings
  let alturaPieCm = 0; // J19: the floor correction, applied to the session's reference space (vr-suelo.ts)
  const suelo = crearSueloXR(h.renderer);
  // V7 seated mode: the lift measured on the person (sentado-politica.ts) eases in on top of the menu's height; off = eases back to 0
  let sentado = false, sentadoM = 0, ajusteSentadoM = 0; // ajusteSentadoM: the person's own ± trim of the seated height
  const medidorSentado = crearMedidorSentado();
  let ritmo = { andar: ANDAR_MS, correr: CORRER_MS }; // the world's pace (m/s), which the sim moves the push with: VR keeps its own human pace under it
  let moveX = 0, moveZ = 0, correrVR = false, turnLatched = false, strength = 0, navLatched = false;
  const correrEdge = crearCorrerVR(); // VRL1
  let movimientoReducido = false;     // VRL1: «reduce motion» — no run, and the comfort vignette never lower than REDUCIDO_CONFORT
  let ultimoFotograma = 0; // performance.now() of the last update(): axes() goes stale after INTENCION_CADUCA_MS
  // J2: A (right) or X (left) = jump, the usual jump button; a press waits here until the page's next tick takes it
  let jumpWanted = false;
  let agarreVR = false; // TRE1: a grip button held (either controller): the page adds BTN_TREPAR, the simulation climbs only at a face the world flags
  let impulsoWanted = false; // a click of a stick = the dash; a press waits here until the page's next tick takes it
  const held = { left: [false, false, false], right: [false, false, false] }; // [A/X, B/Y, stick click] last frame
  let vueloY = 0; // jetpack v2: the right stick's up (+1) / down (−1) while no dialogue or panel has it; the page uses it only while flying
  let volandoHasta = 0; // VRA1: the page asked for `vueloY` a moment ago (it does, every tick, only while flying): a vertical push then moves the view, so the comfort vignette follows it
  const dir = new THREE.Vector3();
  const set = (s: VRState) => { if (s !== state) { state = s; h.onChange?.(s); } };
  const oyentes = { elegir: new Set<(n: number) => void>(), atras: new Set<() => void>(), ficha: new Set<(a: AccionFichaVR) => void>() };
  // C5: the object card panel — built the first time it is needed (a separate chunk: flat-screen players never download it)
  let fichaVR: FichaVR | null = null, fichaPide: DatosFichaVR | null = null, fichaCargando = false;
  // c4: the entry bubble's panel (condiciones-vr.ts), built the first time the page asks, and who listens to its presses and to the stick turning pages
  /** Every panel the hands may point at now (manos.ts asks for it; the drag manager reads their `asa`). */
  function panelesAhora(): Panel[] { const out: Panel[] = dialogo && dialogoMalla.visible ? [panelDialogo] : []; out.push(...menu.paneles(), ...reloj.paneles(), ...(condVR?.paneles() ?? [])); if (fichaVR?.visible) out.push(fichaVR.panel); if (panel.visible) out.push(panelTarjeta, pagina === "ajustes" ? panelAjuste : panelSalir); return out; }
  /** The panels that have a spot, those open now (the ficha: while asked for, even hidden for a moment). */
  const conId = (): { id: IdSitioVR; panel: Panel | null }[] => [
    { id: "menu", panel: menu.paneles()[0] ?? null },
    { id: "dialogo", panel: dialogo && dialogoMalla.visible ? panelDialogo : null },
    { id: "tarjeta", panel: panel.visible ? panelTarjeta : null },
    { id: "ficha", panel: fichaVR?.abierta ? fichaVR.panel : null },
    { id: "condiciones", panel: condVR?.paneles()[0] ?? null },
  ];
  /** The ENGINE's own place for the open panel `id`: where it is born. */
  function colocarNace(id: IdSitioVR): void {
    leerOjos();
    if (id === "dialogo") delante(dialogoMalla, DIALOGO_NACE.dist, DIALOGO_NACE.abajo);
    else if (id === "tarjeta") ponerTarjetaNace();
    else if (id === "ficha") fichaVR?.nacer();
    else if (id === "menu") menu.recolocar(ojoV, miraV);
    else if (id === "condiciones") condVR?.recolocar(ojoV, miraV);
  }
  let condPendiente: ModeloVR | null = null, condVR: CondicionesVR | null = null, condCargando: Promise<CondicionesVR> | null = null, pagLatched = false;
  const oyentesCond = { pulsa: new Set<(z: Zona) => void>(), pagina: new Set<(dir: -1 | 1) => void>() };
  // the object card sits LOW and to the LEFT of your line of sight (vr-ficha.ts `puntoFicha`): the ray to the thing you are working on,
  // straight ahead, must not pass through it, and the right hand — the one that points — stays clear of it. v13: it follows your head
  // (`fichaVR.seguir` each frame) and steps aside while the VR menu is open.
  const fichaOjo = new THREE.Vector3(), fichaMira = new THREE.Vector3();
  const fichaCabeza = () => {
    const cam = h.renderer.xr.getCamera();
    fichaOjo.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(fichaMira);
    return { ojo: fichaOjo, mira: fichaMira };
  };

  // Rediseño v2 (story E): the wrist watch (left wrist) and the menu panel. Both live in the WORLD (scene), not the rig:
  // the watch is placed on the wrist each frame, the menu stays where it opened while you walk or turn.
  // t_d5f5523a: the watch hand is the setting vrManoMenu (default left); the other hand presses it. Both swap together.
  let manoMenu: ManoMenuVR = "izq";
  let LADO_RELOJ: Lado = "izq", LADO_PUNTA: Lado = "der";
  const elegirManoMenu = (v: ManoMenuVR): void => { manoMenu = v; const l = ladosDelMenu(v); LADO_RELOJ = l.reloj; LADO_PUNTA = l.punta; };
  // t_35fb6bba (2026-12-12, Quest: «el menú solo te tiene que salir en una mano»): the watch lives on ONE wrist, the one the setting
  // `vrManoMenu` names; it never jumps to the other wrist when you look at it (that took the hand you were walking with and braked you).
  // The walking hand never raises it either: a hand holding a pinch in the air is the hand that steps (`manos.pellizcaEnAire`).
  const munecaDelReloj = (visible: boolean): { esMano: boolean } | null => {
    if (!visible || (!reloj.visible && h.manos?.pellizcaEnAire?.(LADO_RELOJ))) return null;
    return h.manos?.muneca?.(LADO_RELOJ, munPos, munRot) ?? null;
  };
  const oyentesV2 = { reloj: new Set<(b: BotonReloj) => void>(), pulsa: new Set<() => void>() };
  const avisarPulsa = () => { for (const f of oyentesV2.pulsa) try { f(); } catch { /* a page's sound must not break VR */ } };
  let pathsIcono: PathsIcono = h.iconos ?? (() => []);
  const iconos: PathsIcono = (n) => pathsIcono(n); // the page hands the house's icons over later (`vr.iconos(fn)`)
  const reloj = createReloj({ scene: h.scene, iconos });
  // t_41d8e44c (its one line): while the watch shows, its hand is busy (no pinch-walk, no ray, no grab with it)
  h.manos?.ocupar?.("reloj", (lado) => reloj.visible && lado === LADO_RELOJ);
  const enAR = (): boolean => !session && !!h.ar?.enSesion(); // an AR session (ar.ts) presents: the watch and the menu live there too
  const modoXR = (): ModoXR => (enAR() ? "ar" : "vr");
  const menu = createMenuInvocado({ scene: h.scene, iconos, salir: () => { void (enAR() ? h.ar!.salir() : exit()); }, alPulsar: avisarPulsa,
    modo: modoXR, otro: () => !!h.otroXR?.(modoXR()), cambiar: (a) => h.cambiarXR?.(a) });
  const aviso = createAviso({ camera: h.camera }); // v1: shown once per device, the first time you enter VR (muneca-aviso.ts)
  let estadoRelojPagina: () => Omit<EstadoReloj, "menuAbierto"> = () => ({ micro: null, camara: false, avisos: 0, ciudad: false });
  reloj.estado(() => ({ ...estadoRelojPagina(), menuAbierto: menu.abierto }));
  const ojoV = new THREE.Vector3(), miraV = new THREE.Vector3(), munPos = new THREE.Vector3(), puntaV = new THREE.Vector3();
  // both index fingertips, for touching the open menu like a screen (only read while it is open)
  const puntaIzq = new THREE.Vector3(), puntaDer = new THREE.Vector3(), puntasMenu: (THREE.Vector3 | null)[] = [null, null];
  const puntasDelMenu = (): (THREE.Vector3 | null)[] => {
    if (!menu.abierto) { puntasMenu[0] = puntasMenu[1] = null; return puntasMenu; }
    puntasMenu[0] = h.manos?.punta?.("izq", puntaIzq) ? puntaIzq : null;
    puntasMenu[1] = h.manos?.punta?.("der", puntaDer) ? puntaDer : null;
    return puntasMenu;
  };
  const munRot = new THREE.Quaternion();
  // C2 + C7 (vr-sitios.ts): the one drag manager and the spots the layers give the panels
  const { arrastres, manosParaAsas, oyentesSitios, sitioDeMundo, colocarEnSitio, colocarSegunCapas, aplicarSitio, resolver, ponerResolver, cuentas: cuentasSitios } = crearSitiosVR({
    rig, manos: h.manos, ojo: ojoV, leerOjos, abiertos: () => conId(), colocarNace,
    colocado: (id) => { if (id === "ficha") fichaVR?.fijar(); }, // put by a spot: it stays there instead of following the head
  });
  function leerOjos(): void {
    const cam = h.renderer.xr.getCamera();
    ojoV.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(miraV);
  }
  /** «Menú» / Y: open the menu in front of the eyes (at `en`, or where it was) or close it. Returns whether it is open. */
  function alternarMenu(en?: Vista): boolean {
    if ((!session && !enAR()) || condVR?.abierto || (dialogo && dialogoMalla.visible)) return false; // c4: with the entry bubble up there is no menu (nothing in it works yet); t_166720f3: nor while a dialogue is in front
    leerOjos();
    const abre = !menu.abierto;
    const ok = menu.alternar(ojoV, miraV, en);
    if (abre && ok) { panel.visible = false; aplicarSitio("menu"); } // the old help card steps aside: one panel in front of you; C7: the layers may say another place
    return ok;
  }
  reloj.alPulsar((b) => {
    avisarPulsa();
    if (b === "menu") { alternarMenu(); return; }
    if (b === "avisos") { if (menu.abierto) menu.ir("avisos"); else alternarMenu("avisos"); }
    if (b === "ia") { if (menu.abierto) menu.ir("ia"); else alternarMenu("ia"); } // consola-ia story 6: the AI's console, a view of the panel (the button is drawn only inside a bubble)
    for (const f of oyentesV2.reloj) try { f(b); } catch (e) { console.warn("[reloj]", e); }
  });

  /** MIS-200 (t_fb2f9e37): link the programs of everything VR draws — rig (panels, «Salir», dialogue), vignette, note, watch, menu,
   * entry notice, hands — while it is all still hidden, so the first VR frame does not stop to compile them. `compilar` is
   * renderer.compileAsync(o, camera, scene). Resolves with how many objects were handed over. */
  function calentar(compilar: (o: THREE.Object3D) => Promise<unknown>): Promise<number> {
    const objs = [rig, vignette, nota, reloj.malla, menu.malla, aviso.malla, h.manos?.raiz?.(), condVR?.malla];
    return calentarOcultos(objs as never, compilar as never);
  }

  let lastError = ""; // why the last enter() failed (T1 report)
  let estable = crearEstable({ ocupado: h.ocupado });
  let mostrado = false; // the VR extras are on screen (false from entering until the first calm frames)
  async function enter(): Promise<boolean> {
    const xr = xrOf();
    if (!xr || session) return false;
    // MIS-200 (t_04ada0ed): the hands come first. Normally they are prefetched and this is instant; if not, wait for them
    // only while the click's activation (needed by requestSession) is still fresh, and finish before setSession either way.
    const manosListas = (h.manos?.cargar() ?? Promise.resolve()).catch(() => {});
    await Promise.race([manosListas, new Promise((ok) => setTimeout(ok, ESPERA_MANOS_MS))]);
    if (session) return false; // a second click while waiting
    try { session = completarSesionXR(await xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] })); } catch (e) { lastError = textoDeFallo(e); session = null; return false; }
    // From here the session is ours: if anything below throws (three's setSession on an old browser…), it is ended and
    // forgotten, or `session` would stay set and every later enter() would answer false with no reason (a zombie).
    try {
      await manosListas; // still before setSession: the session is not handed to three until the hands exist
      h.renderer.xr.enabled = true;
      h.renderer.xr.setReferenceSpaceType("local-floor");
      aplicarRendimiento(h.renderer as unknown as RendererLike, rendimiento); // scale + multiview are read by setSession
      await h.renderer.xr.setSession(session);
      suelo.tomar(); suelo.aplicar(!!session, alturaPieCm); // J19: 0 changes nothing
      try { h.alEntrar?.(); } catch { /* best effort */ } // t_159e18d2: the world as the VR tier draws it (shadows, environment, fog differ) is linked now, not by the first frames
      // Nothing of VR is shown yet (rig stays hidden): the world is all you see until update() finds calm frames (mostrarVR).
      void pedirFrecuencia(session); // Quest lists 72 Hz; Pico (Chrome 105) has no list: nothing happens
      rig.add(h.camera);
      h.camera.add(vignette, nota);
      h.manos?.montar(rig);
      estable = crearEstable({ ocupado: h.ocupado, periodoMs: session.frameRate ? 1000 / session.frameRate : undefined }); mostrado = false;
      session.addEventListener("end", () => {
        session = null; sentadoM = 0; medidorSentado.reiniciar(); h.manos?.reiniciarSalto?.(); correrEdge.reiniciar(); moveX = moveZ = 0; strength = 0; fichaVR?.ocultar(); fichaPide = null; reloj.cerrar(); menu.cerrar(); aviso.cerrar(); condVR?.ocultar(false); condPendiente = null; pagLatched = false; arrastres.reiniciar();
        h.camera.remove(vignette, nota); rig.remove(h.camera); rig.visible = false; mostrado = false;
        h.manos?.montar(null);
        h.renderer.xr.enabled = false;
        suelo.soltar(); // a shifted floor must not outlive its session
        audio().siesta(); // S1: out of the session, the audio graph sleeps (battery); the next gesture wakes it
        set("off");
      });
      // t_ab71cff0: a controller that falls asleep (Quest hands over to tracked hands) or a session that stops being
      // visible must not leave its last push behind as the intention; the next frame recomputes it from what is there
      session.addEventListener("inputsourceschange", () => { moveX = moveZ = 0; });
      session.addEventListener("visibilitychange", () => { moveX = moveZ = 0; });
    } catch (e) {
      lastError = textoDeFallo(e);
      const caida = session; session = null;
      try { h.camera.remove(vignette, nota); rig.remove(h.camera); rig.visible = false; h.manos?.montar(null); } catch { /* half-built: nothing more to undo */ }
      h.renderer.xr.enabled = false;
      try { await caida?.end(); } catch { /* already over */ }
      set("off");
      return false;
    }
    set("on");
    return true;
  }
  /** The first calm frames are over: the rig (panels, hands), the entry notice and the help card appear together. */
  /** C7: the object card opens (or is updated): when it OPENS the layers may give it a spot, else it is born low and to the left as always. */
  function mostrarFicha(f: FichaVR, d: DatosFichaVR): void { const abria = !f.abierta; f.mostrar(d); if (abria) aplicarSitio("ficha"); }
  /** t_7d7e85d0: the gap (metres, on the floor) between your real head and the avatar's feet, the point every pad, zone and «within 2 m» of the world measures from. */
  function desvioCabezaM(): number {
    if (!session) return 0;
    h.renderer.xr.updateCamera(h.camera);
    cabeza.setFromMatrixPosition(h.renderer.xr.getCamera().matrixWorld);
    return desvioDeCabeza(cabeza.x, cabeza.z, rig.position.x, rig.position.z).m;
  }
  /** t_7d7e85d0: put the head over the avatar's feet (the view jumps once; the sim, the server and the wire never know). `forzado` = the person asked. Returns the metres moved (0 = nothing to do). */
  function recentrar(forzado: boolean): number {
    if (!session || !mostrado) return 0;
    h.renderer.xr.updateCamera(h.camera);
    cabeza.setFromMatrixPosition(h.renderer.xr.getCamera().matrixWorld);
    const d = desvioDeCabeza(cabeza.x, cabeza.z, rig.position.x, rig.position.z);
    if (!merece(d.m, forzado)) return 0;
    empujeX -= d.dx; empujeZ -= d.dz; rig.position.x -= d.dx; rig.position.z -= d.dz; rig.updateMatrixWorld(true);
    return d.m;
  }
  /** t_7d7e85d0: the controls sheet again (it only came up on entering and stepped aside for good when the menu opened): the menu closes and the sheet shows in front of you. */
  function verMandos(): void {
    if (!session || !mostrado) return;
    menu.cerrar(); reloj.cerrar();
    pagina = "mandos"; panel.visible = true;
    ponerTarjetaNace(); sitioTarjeta.olvidar(); olvidarTarjeta(); pintarTarjeta();
    leerOjos(); aplicarSitio("tarjeta");
    ajusteMalla.visible = false; salirMalla.visible = true;
  }
  function mostrarVR(): void {
    mostrado = true;
    aviso.nueva();
    rig.visible = true;
    pagina = "mandos"; panel.visible = true; // the first thing you see: how the controllers work
    ponerTarjetaNace(); sitioTarjeta.olvidar(); olvidarTarjeta(); pintarTarjeta(); // C6: a new session starts with the card where it is born
    leerOjos(); aplicarSitio("tarjeta"); // C7: ... unless the player's or the world's layer says another place
    ajusteMalla.visible = false; salirMalla.visible = true;
    recentrar(false); // t_7d7e85d0: you may have stood a step away from where the session starts you: the head begins over the avatar, not behind it
  }
  async function exit(): Promise<void> { if (session) { try { await session.end(); } catch { /* already over (the system button, or a second tap): leaving is done either way */ } } }

  // ── the same watch and menu inside an AR session (ar.ts lends the session; no rig, no avatar walking: only these) ──
  let arVivo = false;
  /** Every AR frame on a headset: Y opens/closes the menu (B closes it), the watch follows the menu hand's wrist, the menu stays put.
   * On a phone (no tracked input) it returns at once; with the watch hidden and the menu closed it measures one wrist and nothing is drawn. */
  function actualizarAR(): void {
    if (!h.ar?.visor()) return;
    arVivo = true;
    const xs = h.renderer.xr.getSession?.() as { inputSources?: Iterable<any>; visibilityState?: string } | null;
    const visible = (xs?.visibilityState ?? "visible") === "visible";
    for (const src of visible ? xs?.inputSources ?? [] : []) { // the menu key of the controllers: Y (left) toggles, B (right) closes
      if (src.hand || (src.handedness !== "left" && src.handedness !== "right")) continue;
      const hs = held[src.handedness as "left" | "right"], by = !!src.gamepad?.buttons?.[5]?.pressed;
      if (by && !hs[1]) { if (src.handedness === "right") menu.cerrar(); else alternarMenu(); }
      hs[1] = by;
    }
    leerOjos();
    const mun = munecaDelReloj(visible);
    const hayPunta = visible && !!h.manos?.punta?.(LADO_PUNTA, puntaV);
    reloj.update(ojoV, miraV, mun ? { posicion: munPos, rotacion: munRot, esMano: mun.esMano, lado: LADO_RELOJ } : null, hayPunta ? puntaV : null);
    menu.update(ojoV, puntasDelMenu());
    if (nota.visible && performance.now() > notaHasta) nota.visible = false;
  }
  /** The AR session ended (ar.ts): the watch, the menu and the note go away with it. */
  function terminarAR(): void {
    if (!arVivo) return;
    arVivo = false; reloj.cerrar(); menu.cerrar(); nota.visible = false; nota.removeFromParent(); nota.position.set(0, -0.22, -0.9); nota.rotation.set(0, 0, 0);
  }
  /** A note in AR: the camera is not in the scene there, so it hangs where you look when it is asked for (placed once, not followed). */
  function notaEnAR(): void {
    leerOjos();
    const l = Math.hypot(miraV.x, miraV.z) || 1;
    h.scene.add(nota);
    nota.position.set(ojoV.x + (miraV.x / l) * 0.9, ojoV.y - 0.22, ojoV.z + (miraV.z / l) * 0.9);
    nota.lookAt(ojoV);
  }

  /** Call every frame while presenting; `self` is where the avatar is (metres; J2: the floor rises with its jumps). */
  function update(self: { x: number; z: number; y?: number } | null, dtSeconds: number): void {
    if (!session) { if (enAR()) actualizarAR(); return; }
    ultimoFotograma = performance.now();
    sentadoM = acercar(sentadoM, sentado ? elevacionSentado(medidorSentado.listo(), medidorSentado.objetivo(), ajusteSentadoM) : 0, dtSeconds);
    if (!mostrado) { // MIS-200: no VR drawing until the frames are calm; meanwhile only the avatar's floor follows
      if (self) rig.position.set(self.x + empujeX, (self.y ?? 0) + alturaM + sentadoM, self.z + empujeZ);
      if (!estable.fotograma(ultimoFotograma)) return;
      mostrarVR();
    }
    if (self) rig.position.set(self.x + empujeX, (self.y ?? 0) + alturaM + sentadoM, self.z + empujeZ);
    let lx = 0, ly = 0, rx = 0, ry = 0, hayIzq = false, hayDer = false;
    const visible = (session.visibilityState ?? "visible") === "visible"; // blurred/hidden: the system owns the input
    let agarre = false;
    for (const src of visible ? session.inputSources ?? [] : []) {
      if (!src.hand && src.gamepad?.buttons?.[1]?.pressed) agarre = true; // xr-standard: buttons[1] = the grip (squeeze)
      const a = src.gamepad?.axes;
      if (!a || src.hand || a.length < 2) continue; // a tracked hand has no stick: it must not zero the controller's
      const sx = a.length > 3 ? a[2] : a[0], sy = a.length > 3 ? a[3] : a[1];
      if (src.handedness === "left") { lx = deadzone(sx ?? 0); ly = deadzone(sy ?? 0); hayIzq = true; }
      else if (src.handedness === "right") { rx = deadzone(sx ?? 0); ry = deadzone(sy ?? 0); hayDer = true; }
      if ((src.handedness === "left" || src.handedness === "right") && !src.hand) { // xr-standard: buttons[4] = A/X, [5] = B/Y
        const hs = held[src.handedness as "left" | "right"], b = src.gamepad.buttons ?? [];
        const ax = !!b[4]?.pressed, by = !!b[5]?.pressed;
        if (ax && !hs[0]) {
          if (dialogo && encima) for (const f of oyentes.elegir) f(encima); // A/X chooses the answer you are on
          else if (dialogo) ponerNota(notaSinMarcar(document.documentElement?.lang?.startsWith("es") ?? false)); // a conversation is open and nothing is marked: A/X says what to do, it never jumps
          else jumpWanted = true;
        }
        if (by && !hs[1]) {
          // B (right): closes the menu if it is open, else «back» (the dialogue…). Y (left): opens/closes the menu
          // (rediseño v2) — the same as «Menú» on the watch; the old help panel steps aside when the menu opens.
          if (src.handedness === "right") { if (!menu.cerrar()) for (const f of oyentes.atras) f(); }
          else alternarMenu();
        }
        hs[0] = ax; hs[1] = by;
        const clic = !!b[3]?.pressed; // xr-standard: buttons[3] = the thumbstick's click
        if (clic && !hs[2] && !dialogo && !menu.abierto) impulsoWanted = true;
        hs[2] = clic;
      }
    }
    agarreVR = agarre;
    // VRL1: with no left controller in the session (asleep, one controller only) the right stick walks, in every direction, and
    // nothing turns you (the head does): somebody holding one controller must still be able to move. A dialogue keeps the right stick.
    if (!dialogo) { const s = palancasDeMando(hayIzq, hayDer, [lx, ly], [rx, ry]); lx = s.mover[0]; ly = s.mover[1]; rx = s.girar[0]; ry = s.girar[1]; }
    vueloY = direccionVuelo(ry, !!dialogo || !!condVR?.abierto);
    // a dialogue open: the right stick up/down moves through its answers (not a turn)
    if (dialogo && Math.abs(ry) > 0.6) {
      if (!navLatched) { navLatched = true; const n = dialogo.opciones.length; encima = Math.max(1, Math.min(n, (encima || 0) + (ry > 0 ? 1 : -1))); pintarDialogo(); }
    } else if (Math.abs(ry) <= 0.6) navLatched = false;
    // snap turn: one step per push, re-armed when the stick returns to the middle
    let turned = false;
    const enPanel = palancasDelPanel(!!condVR?.abierto, !!condVR?.estallando, !!condPendiente); // c9: not while the bubble bursts (the server already let you in)
    if (enPanel) { // c4: inside the bubble the stick turns pages (either one: the left one walks nobody), it does not turn you
      const p = palancaPagina(Math.abs(rx) > Math.abs(lx) ? rx : lx, !pagLatched);
      pagLatched = !p.armado;
      if (p.dir) for (const f of oyentesCond.pagina) f(p.dir);
      turnLatched = Math.abs(rx) > 0.6;
    } else if (Math.abs(rx) > 0.6) {
      pagLatched = false;
      if (!turnLatched) { turnLatched = true; yawDeg += rx > 0 ? -giroDeg : giroDeg; rig.rotation.y = (yawDeg * Math.PI) / 180; turned = true; }
    } else turnLatched = false;
    // movement in the direction the head looks (flattened), stick up = forward.
    // The XR camera (h.renderer.xr.getCamera()) is only refreshed by three.js's own updateCamera()
    // call inside renderer.render(), which runs AFTER this update() this frame: reading it here would
    // use last frame's rig rotation, so right after a snap turn (rig.rotation.y just changed above)
    // the move direction would lag — and since snap turn is a single instant step, a player who turns
    // then immediately pushes the stick can walk a step or more in the stale (pre-turn) direction.
    // Force both updates now, with THIS frame's rig rotation already applied, before reading direction.
    rig.updateMatrixWorld(true);
    h.renderer.xr.updateCamera(h.camera);
    const xrCam = h.renderer.xr.getCamera();
    if (sentado) { cabeza.setFromMatrixPosition(xrCam.matrixWorld); medidorSentado.anadir(cabeza.y - rig.position.y); } // head height above the floor, whatever the lift
    // N1c: the real head position now (room-scale walking moved it inside the rig, outside the sim's
    // knowledge) — push it back out of any solid it stepped into, on top of this frame's rig position.
    if (self && cajas) {
      cabeza.setFromMatrixPosition(xrCam.matrixWorld);
      const [dx, dz] = empujaFuera(cabeza.x, cabeza.z, self.y ?? 0, cajas);
      if (dx || dz) {
        empujeX += dx; empujeZ += dz;
        rig.position.x += dx; rig.position.z += dz;
        rig.updateMatrixWorld(true);
        h.renderer.xr.updateCamera(h.camera); // re-read the pose from the now-pushed rig before using it below
        chocaHasta = performance.now() + 220; // the dark pulse that tells you the wall stopped you
      }
    }
    // t_bf8947cf (MVL1): forward comes from the mode the player chose — head gaze (as shipped), the
    // left controller's own pointing direction, or the rig's own facing (unaffected by head turns).
    const e = xrCam.matrixWorld.elements, mirada = rumboDePose(-e[8], -e[9], -e[10], e[4], e[6]); // flattened gaze; straight down or up the head's «up» gives it
    const mando = modoMovimiento === "mando" ? h.manos?.dirMando?.("izq") ?? null : null;
    let cuerpo: [number, number] | null = null;
    if (modoMovimiento === "cuerpo") { rig.getWorldDirection(dir); cuerpo = [dir.x, dir.z]; }
    const [fx, fz] = rumboVR(modoMovimiento, mirada, mando, cuerpo); // vr-direccion.ts: a missing pose falls back to the gaze
    [moveX, moveZ] = empujeEnMundo(lx, ly, [fx, fz]);
    const conMano = visible && !lx && !ly && gestoAndar === "apuntar" ? h.manos?.andar?.(menu.abierto ? LADO_RELOJ : null) : null; // tracked hands: pinch and hold in the air = walk where that hand points; t_41d8e44c: never with the hand holding the open menu
    // MIS-229, rowing (remo.ts): the hands' distance in front of the head along where you face drives a speed along that facing
    if (gestoAndar === "remar") {
      manosRemo.length = 0;
      if (visible && !lx && !ly && !enPanel) for (const m of h.manos?.remar?.(menu.abierto ? LADO_RELOJ : null) ?? []) manosRemo.push({ lado: m.lado, delante: (m.x - xrCam.matrixWorld.elements[12]) * fx + (m.z - xrCam.matrixWorld.elements[14]) * fz });
      const s = remo.paso(dtSeconds, manosRemo);
      if (s > 0 && !lx && !ly) { moveX = fx * s * REMO_RITMO; moveZ = fz * s * REMO_RITMO; }
    }
    // t_d2f3e43c, arm swing (andar-brazos.ts): both free hands swung a little, relative to the head = walk where the head looks. Never with the stick, a panel or the watch's hand.
    if (gestoAndar === "brazos") {
      manosBrazos.length = 0;
      if (visible && !lx && !ly && !enPanel) for (const m of h.manos?.brazos?.(menu.abierto ? LADO_RELOJ : null) ?? []) manosBrazos.push({ lado: m.lado, x: m.x - xrCam.matrixWorld.elements[12], y: m.y - xrCam.matrixWorld.elements[13], z: m.z - xrCam.matrixWorld.elements[14] });
      const s = brazos.paso(dtSeconds, manosBrazos);
      if (s > 0 && !lx && !ly) { moveX = fx * s * BRAZOS_RITMO; moveZ = fz * s * BRAZOS_RITMO; }
    }
    if (conMano) { moveX = conMano[0] * 0.7; moveZ = conMano[1] * 0.7; } // walking pace (the edge, 0.9, runs)
    if (enPanel) { moveX = moveZ = 0; turned = false; } // c4: inside the bubble the sticks turn pages, they do not move or turn you (the server holds you too)
    const m = Math.hypot(moveX, moveZ);
    if (m > 1) { moveX /= m; moveZ /= m; }
    // VRL1: the run is the push held at its edge for 0.3 s (vr-correr.ts); «reduce motion» never runs
    const corre = !movimientoReducido && correrEdge.paso(dtSeconds, Math.min(1, m) * Math.min(velocidad, 1));
    if (movimientoReducido) correrEdge.reiniciar();
    { const p = pasoVR(moveX, moveZ, velocidad, ritmo.andar, ritmo.correr, corre); moveX = p.mx; moveZ = p.mz; correrVR = p.correr; } // rediseño v2: the menu's «Velocidad» (1 = as shipped, up to 2: a smaller push with the run flag, vr-paso.ts)
    // vignette fades in fast while moving or turning, out slowly; a wall push forces it fully dark for an
    // instant regardless of the comfort setting (safety feedback, not a comfort option)
    const want = (hayMovimientoVR(m, turned, vueloY, performance.now() < volandoHasta) ? 1 : 0) * (movimientoReducido ? Math.max(comfort, REDUCIDO_CONFORT) : comfort);
    strength += (want - strength) * Math.min(1, dtSeconds * (want > strength ? 12 : 3));
    if (performance.now() < chocaHasta) strength = 1;
    (vignette.material as THREE.MeshBasicMaterial).opacity = strength;
    if (nota.visible && performance.now() > notaHasta) nota.visible = false;
    // rediseño v2: the watch on the left wrist (pressed by the right hand's fingertip or ray) and the menu (movable by its handle)
    ojoV.setFromMatrixPosition(xrCam.matrixWorld); xrCam.getWorldDirection(miraV);
    const mun = munecaDelReloj(visible && !condVR?.abierto); // c4: no watch inside the bubble
    const hayPunta = visible && !!h.manos?.punta?.(LADO_PUNTA, puntaV);
    reloj.update(ojoV, miraV, mun ? { posicion: munPos, rotacion: munRot, esMano: mun.esMano, lado: LADO_RELOJ } : null, hayPunta ? puntaV : null);
    menu.update(ojoV, puntasDelMenu());
    aviso.update({ bloqueado: !visible || ojoV.y <= 0.1 || !!condVR?.abierto || !!condPendiente, menuAbierto: menu.abierto }); // v1: waits for a calm moment (no entry bubble)
    if (condPendiente && condVR && ojoV.y > 0.1) { // c4: the bubble's panel comes up in front of the eyes once they have a pose
      menu.cerrar(); reloj.cerrar(); panel.visible = false; // one thing in front of you: the old help card and the menu step aside
      const m = condPendiente; condPendiente = null; condVR.mostrar(m, ojoV, miraV); aplicarSitio("condiciones");
    }
    { const conAsa = panelesAhora().filter((p) => p.asa); if (conAsa.length || arrastres.activo) arrastres.paso(conAsa.map((p) => ({ clave: p, asa: p.asa! })), manosParaAsas(), ojoV); }
    condVR?.update(ojoV, miraV, hayPunta ? puntaV : null);
    h.manos?.update(h.renderer.xr.getCamera());
    // t_8d0bc2dd: both wrists flicked up = jump (bare hands have no A/X); not while a menu, the entry bubble or a dialogue is in front
    if (h.manos?.takeSalto?.()) { if (visible && !enPanel && !menu.abierto && !(dialogo && dialogoMalla.visible)) jumpWanted = true; }
    if (fichaVR) {
      fichaVR.ceder(menu.abierto); fichaVR.tick(); fichaVR.seguir(ojoV, miraV, dtSeconds);
      nota.position.y = fichaVR.visible ? 0.3 : -0.22; // the note must not sit on the card's buttons: above your line of sight while it shows
    }
    if (!panel.visible && sitioTarjeta.agarrada) { sitioTarjeta.agarra(false); olvidarTarjeta(); } // C6: hidden while held (a dialogue, the menu or the bubble came up): nobody holds it
    if (panel.visible) { pintarTarjeta(); pintarSalir(); pintarAjuste(); } // the highlight fades once the ray leaves; «¿Salir?» goes back after SALIR_CONFIRMA_MS
  }

  /** A short note in front of you for NOTA_MS (the page's `nota`, and A/X with a conversation open and no answer marked). */
  function ponerNota(texto: string): void {
    if (!texto) return;
    notaTexto = texto; notaHasta = performance.now() + NOTA_MS;
    const ng = N.g;
    fondoGafas(ng, 768, 112);
    ng.fillStyle = PANEL.texto; ng.font = `600 30px ${FUENTE}`; ng.textBaseline = "middle";
    const width = 768 - 40;
    // Use the speech bubble's two-line wrap, including breaks inside wide words.
    const lines = wrap(s => ng.measureText(s).width, texto.trim().replace(/\s+/g, " ").slice(0, 256), width, 2);
    lines.forEach((line, i) => ng.fillText(recortar(ng, line, width), 20, lines.length === 1 ? 56 : 36 + i * 40));
    N.tex.needsUpdate = true;
    if (!session && enAR()) { if (h.ar?.visor()) { notaEnAR(); nota.visible = true; arVivo = true; } return; }
    nota.visible = !!session;
  }
  return {
    enter, exit, update, setPanel,
    get state() { return state; },
    get lastError() { return lastError; },
    get active() { return state === "on"; },
    /** N1c: the world's solid boxes in metres (same array `view.solidos()` converts, e.g. `cajasM` in
     * index.ts): room-scale walking into one now pushes the head back out instead of passing through. */
    paredes(b: Float32Array | null): void { cajas = b && b.length ? b : null; },
    /** Movement intention in the world frame, each -1..1. Zero when no XR frame ran lately: a real Quest stops the
     * session's frames while it is hidden (headset off the head), and the page's tick must not keep the last push. */
    axes(): [number, number] { return performance.now() - ultimoFotograma > INTENCION_CADUCA_MS ? [0, 0] : [moveX, moveZ]; },
    /** Does the stick's push run (the edge, or a speed above 100 %)? The page adds BTN_RUN to the tick's buttons. */
    correr(): boolean { return correrVR && performance.now() - ultimoFotograma <= INTENCION_CADUCA_MS && (moveX !== 0 || moveZ !== 0); },
    /** J2: true once per press of A or X since the last call (the page asks on each tick). */
    /** jetpack v2: climb (+1) or descend (−1) with the right thumbstick while flying; 0 = neither (the page asks it only in flight). */
    alturaVuelo(): -1 | 0 | 1 { volandoHasta = performance.now() + VUELO_CADUCA_MS; return performance.now() - ultimoFotograma > INTENCION_CADUCA_MS ? 0 : vueloY as -1 | 0 | 1; },
    /** TRE1: a grip is held (a controller): hold on and climb. The page adds BTN_TREPAR; nothing else reads it. */
    agarre(): boolean { return agarreVR && performance.now() - ultimoFotograma <= INTENCION_CADUCA_MS; },
    takeJump(): boolean { const j = jumpWanted; jumpWanted = false; return j; },
    /** VRL1: «reduce motion» (accesibilidad.menosMovimiento): the stick never runs and the vignette is at least REDUCIDO_CONFORT while you move or turn. */
    get movimientoReducido() { return movimientoReducido; },
    set movimientoReducido(v: boolean) { movimientoReducido = v === true; },
    /** True once per click of a thumbstick since the last call (the page asks on each tick): the dash, in VR. */
    takeImpulso(): boolean { const j = impulsoWanted; impulsoWanted = false; return j; },
    get comfort() { return comfort; },
    set comfort(v: number) { comfort = Math.max(0, Math.min(1, v)); },
    get modoMovimiento() { return modoMovimiento; },
    set modoMovimiento(v: ModoMovimientoVR) { modoMovimiento = v === "mando" || v === "cuerpo" ? v : "mirada"; },
    get gestoAndar() { return gestoAndar; },
    set gestoAndar(v: GestoAndarVR) { gestoAndar = v === "remar" ? "remar" : v === "brazos" ? "brazos" : "apuntar"; remo.reset(); brazos.reset(); },
    get manoMenu(): ManoMenuVR { return manoMenu; },
    set manoMenu(v: ManoMenuVR) { elegirManoMenu(v === "der" ? "der" : "izq"); },
    /** How far over the wrist the watch floats (m, 0.05…0.1; 0.08 as shipped). */
    get altoRelojM() { return reloj.altoM; },
    set altoRelojM(v: number) { reloj.altoM = v; },
    get yawDegrees() { return yawDeg; },
    /** Rediseño v2 (VR settings): snap turn step (one of GIROS_DEG), stick pace (0.4..1) and the floor's lift (m). */
    /** MIS-200 «Rendimiento en gafas»: foveation (live), scale and multiview (read on the next entry). */
    get rendimiento() { return rendimiento; },
    set rendimiento(v: Partial<RendimientoXR>) {
      rendimiento = normalizarRendimiento({ ...rendimiento, ...v });
      if (session) h.renderer.xr.setFoveation(rendimiento.foveacion); // the only one that works while presenting
    },
    get giroGrados() { return giroDeg; },
    set giroGrados(v: number) { giroDeg = (GIROS_DEG as readonly number[]).includes(v) ? v : SNAP_DEG; },
    get velocidad() { return velocidad; },
    set velocidad(v: number) { velocidad = Number.isFinite(v) ? Math.max(VELOCIDAD.min, Math.min(VELOCIDAD.max, v)) : 1; },
    /** The world's walking and running pace in m/s (the page hands over the sim's own; vr-paso.ts asks for VR's pace in it). */
    get ritmoMundo() { return ritmo; },
    set ritmoMundo(v: { andar: number; correr: number }) { if (v.andar > 0 && v.correr > 0) ritmo = { andar: v.andar, correr: v.correr }; },
    /** J19: «Altura del suelo en VR», centimetres (−60…60, whole): shifts the session's floor, eyes and hands together; live while presenting. */
    get alturaPieCm() { return alturaPieCm; },
    set alturaPieCm(v: number) { const c = acotarOffsetCm(v); if (c === alturaPieCm) return; alturaPieCm = c; suelo.aplicar(!!session, alturaPieCm); },
    get alturaM() { return alturaM; },
    set alturaM(v: number) { alturaM = Number.isFinite(v) ? Math.max(ALTURA_M.min, Math.min(ALTURA_M.max, v)) : 0; },
    /** V7 seated mode: raise the view by what the headset measures (head below standing eyes), eased in; off lowers it back. */
    get sentado() { return sentado; },
    set sentado(v: boolean) { const si = v === true; if (si && !sentado) medidorSentado.reiniciar(); sentado = si; },
    /** V7b: the person's ± trim of the seated height (m, −0.2…0.2); counts only while seated mode is on and measured. */
    get ajusteSentadoM() { return ajusteSentadoM; },
    set ajusteSentadoM(v: number) { ajusteSentadoM = acotarAjusteSentado(v); },
    /** The lift seated mode applies right now (m), for checks and the settings card. */
    get sentadoM() { return sentadoM; },
    /** Rediseño v2: the wrist watch and the menu panel (for the page's wiring and for checks). */
    reloj, menu, aviso,
    /** The house's Phosphor icons (name → SVG paths, viewBox 256) for the watch and the menu. */
    iconos(fn: PathsIcono): void { pathsIcono = fn; reloj.pintar(); },
    /** «Menú» / Y from the page or a check: open (at `en`) or close the menu in front of the eyes. */
    alternarMenu,
    /** The AR session (ar.ts) ended: close what lived in it. Called by the view. */
    terminarAR,
    /** Is that hand's ray ("left" | "right") on the watch or the menu now? ar.ts: such a press belongs to the menu. */
    apuntaAlMenu(lado: string): boolean {
      if (!reloj.visible && !menu.abierto) return false;
      const l: Lado | null = lado === "left" ? "izq" : lado === "right" ? "der" : null;
      return !!l && !!h.manos?.sondeo?.(l)?.apunta?.startsWith("panel:");
    },
    /** What the menu shows: each view's content, from the page's own data (apps/plaza/xr-menu.ts). */
    menuProveedor(p: Proveedor): void { menu.proveedor(p); },
    /** What the watch shows (microphone, camera, notices, city). */
    relojEstado(fn: () => Omit<EstadoReloj, "menuAbierto">): void { estadoRelojPagina = fn; },
    /** A watch button other than «Menú» was pressed («micro», «camara», «avisos», «ciudad»): the page acts. */
    onReloj(fn: (b: BotonReloj) => void): () => void { oyentesV2.reloj.add(fn); return () => oyentesV2.reloj.delete(fn); },
    /** Any press on the watch or the menu (for a soft click). */
    onPulsa(fn: () => void): () => void { oyentesV2.pulsa.add(fn); return () => oyentesV2.pulsa.delete(fn); },
    get vignetteOpacity() { return strength; },
    /** What the panel shows now: the quest or the controls (Y goes quest → controls → hidden). */
    get pagina() { return pagina; },
    /** The rig (your floor in the world): where held things and hands live. */
    rig,
    /** Show a conversation in front of you (null closes it). Answers arrive through onElegir. */
    dialogo(d: DialogoVR | null): void {
      const poner = sitioDialogo.muestra(!!d, !!session); // C5: in front of the eyes only when the conversation OPENS; the next lines stay where the player left them
      dialogo = d; olvidarDialogo();
      if (!d) { dialogoMalla.visible = false; encima = 0; soltarAsaDialogo(); return; }
      if (encima > d.opciones.length) encima = 0;
      pintarDialogo();
      if (session) { menu.cerrar(); panel.visible = false; } // MIS-200 t_166720f3: the dialogue is the one panel in front of you
      dialogoMalla.visible = !!session; // (C7: visible first, so the spot below finds the panel open)
      if (poner && !aplicarSitio("dialogo")) delante(dialogoMalla, DIALOGO_NACE.dist, DIALOGO_NACE.abajo); // C7: the layers' spot, else in front of the eyes
    },
    /** The panel the hands may point at (manos.ts asks for it). */
    calentar,
    paneles(): Panel[] { return panelesAhora(); },
    /** c4: the entry bubble's panel (null until it has been loaded), and loading it. The page asks for it as soon as the bubble is up on a
     * headset-capable browser, so entering VR does not wait for it. */
    condiciones(): CondicionesVR | null { return condVR; },
    condicionesCargar(): Promise<CondicionesVR> {
      if (condVR) return Promise.resolve(condVR);
      condCargando ??= import("./condiciones-vr.ts").then((m) => { condVR = m.createCondicionesVR({ scene: h.scene, alPulsar: (z) => { for (const f of oyentesCond.pulsa) try { f(z); } catch (e) { console.warn("[condiciones-vr]", e); } }, alSonar: avisarPulsa }); return condVR; });
      return condCargando;
    },
    /** c4: show (or update) the bubble's panel with this model, in front of you; null closes it, `estallido` with the bubble's burst. */
    condicionesModelo(m: ModeloVR | null, estallido = false): void {
      if (!condVR) return;
      if (!m || !session) { condPendiente = null; condVR.ocultar(estallido && !!session); return; }
      if (condVR.abierto && !condVR.estallando) { condVR.actualizar(m); return; }
      condPendiente = m; // placed in the next update(): the eyes' pose is only read there (the XR camera is refreshed by the frame, not before it)
    },
    /** c4: a button, a box or an arrow of the panel was pressed (the page does what it means). */
    onCondicion(fn: (z: Zona) => void): () => void { oyentesCond.pulsa.add(fn); return () => oyentesCond.pulsa.delete(fn); },
    /** c4: the stick was pushed to the left (−1) or the right (+1) inside the bubble: turn a page. */
    onCondicionPagina(fn: (dir: -1 | 1) => void): () => void { oyentesCond.pagina.add(fn); return () => oyentesCond.pagina.delete(fn); },
    /** C5: show the object card panel for this object (null hides it). Fetches the panel's code the first time. */
    ficha(d: DatosFichaVR | null): void {
      fichaPide = d;
      if (!d || !session) { fichaVR?.ocultar(); return; }
      if (fichaVR) { mostrarFicha(fichaVR, d); return; }
      if (fichaCargando) return;
      fichaCargando = true;
      void import("./vr-ficha.ts").then((m) => { fichaVR = m.crearFichaVR(rig, (a) => { for (const f of oyentes.ficha) f(a); }, fichaCabeza); if (fichaPide && session) mostrarFicha(fichaVR, fichaPide); }).finally(() => { fichaCargando = false; });
    },
    onFicha(fn: (a: AccionFichaVR) => void): () => void { oyentes.ficha.add(fn); return () => oyentes.ficha.delete(fn); },
    /** For checks: the object card's panel (null until it was first shown). */
    fichaPanel(): FichaVR | null { return fichaVR; },
    /** For checks: where the «Salir de VR» button sits in the world (null while the panel is hidden), and whether it asks. */
    salirMundo(): { x: number; y: number; z: number; pide: boolean } | null {
      if (!session || !panel.visible) return null;
      salirMalla.updateMatrixWorld(true);
      const q = new THREE.Vector3().setFromMatrixPosition(salirMalla.matrixWorld);
      return { x: q.x, y: q.y, z: q.z, pide: salirPide() };
    },
    onElegir(fn: (n: number) => void): () => void { oyentes.elegir.add(fn); return () => oyentes.elegir.delete(fn); },
    onAtras(fn: () => void): () => void { oyentes.atras.add(fn); return () => oyentes.atras.delete(fn); },
    /** A short note in front of you for NOTA_MS. */
    nota(texto: string): void { ponerNota(texto); },
    /** For checks: the dialogue's answer under the ray or the stick, the note shown, where the answer n sits in the world. */
    estadoPaneles() { return { dialogo: !!dialogo && dialogoMalla.visible, /** C5: how many times a hand moved the conversation panel in this conversation. */ dialogoMovidas: sitioDialogo.movidas, encima, nota: nota.visible ? notaTexto : "", panel: panel.visible, panelTexto: textoTarjeta(), /** C6: how many times a hand moved the help/quest card in this session. */ tarjetaMovidas: sitioTarjeta.movidas, /** C6: how many times a hand moved the object card since it opened (0 when it is not built yet). */ fichaMovidas: fichaVR?.estado().movidas ?? 0, /** MIS-200: the VR extras (hands, watch, panels) are on screen: false from entering until the first calm frames (or the 6 s ceiling). Checks that move a hand wait for it. */ extras: mostrado }; },
    /** C7: the page gives the spot the layers say for a panel (`undefined` = none: it is born where it always was). Asked each time a panel opens. */
    sitios(fn: (id: string) => SitioCuerpo | undefined): void { ponerResolver(fn); },
    /** C7: a hand let go of a panel that travelled: its id and its new spot (measured from the body). The page keeps it as the player's. */
    alSoltarPanel(fn: (id: string, s: SitioCuerpo) => void): () => void { oyentesSitios.solto.add(fn); return () => oyentesSitios.solto.delete(fn); },
    /** C7: a double trigger on a panel's handle: «back to its place». The page forgets the player's spot of that panel (the panel then goes where the layers say). */
    alVolverPanel(fn: (id: string) => void): () => void { oyentesSitios.volver.add(fn); return () => oyentesSitios.volver.delete(fn); },
    /** C7: «Recolocar paneles» was asked: the page forgets ALL the player's spots. */
    alRecolocar(fn: () => void): () => void { oyentesSitios.recolocar.add(fn); return () => oyentesSitios.recolocar.delete(fn); },
    /** C7 «Recolocar paneles» (the VR menu's Ajustes: the way without a gesture): every spot of the player is forgotten and every open panel goes where the layers say now. */
    /** t_7d7e85d0: «Recentrar» (the VR menu's Ajustes, no gesture needed): the head over the avatar's feet; returns the metres moved. */
    recentrar(): number { return recentrar(true); },
    /** t_7d7e85d0: how far your real head is from the avatar's feet now (metres): for the menu's row, checks and agents. */
    desvioCabeza(): number { return desvioCabezaM(); },
    /** t_7d7e85d0: shows the controls sheet again, in front of you (the menu's «Controles» row). */
    verMandos(): void { verMandos(); },
    recolocarPaneles(): void {
      for (const f of oyentesSitios.recolocar) try { f(); } catch (e) { console.warn("[sitios-vr]", e); }
      for (const x of conId()) if (x.panel) colocarSegunCapas(x.id);
    },
    /** C7: the layers changed under open panels (the world's owner fixed new spots): the open panels that have a spot go there. */
    sitiosCambiaron(): void { for (const x of conId()) if (x.panel && !arrastres.activo) { const s = resolver(x.id); if (s) colocarEnSitio(x.id, s); } },
    /** For checks (C7): the spot of the open panel `id`, measured from the body now (null when it is not open), and how many times the page was told of a drop / of a «back to its place». */
    sitioPanel(id: string): SitioCuerpo | null { const p = conId().find((x) => x.id === id)?.panel; return p?.asa ? sitioDeMundo(p.asa.pos()) : null; },
    sitiosEstado(): { sueltas: number; volvidas: number } { return cuentasSitios(); },
    /** For checks (C6): the middle of the help/quest card's handle in the world (null while the card is hidden). */
    tarjetaAsaMundo(): { x: number; y: number; z: number } | null {
      if (!session || !panel.visible) return null;
      const hgt = alturaTarjetaM();
      panel.updateMatrixWorld(true);
      const p = new THREE.Vector3(0, hgt / 2 - (TARJETA_VR.asaAlto / 2 / TARJETA_VR.h) * hgt, 0.001).applyMatrix4(panel.matrixWorld);
      return { x: p.x, y: p.y, z: p.z };
    },
    filaMundo(n: number): { x: number; y: number; z: number } | null {
      if (!dialogo || !dialogoMalla.visible || (n !== ID_ASA_DIALOGO && (n < 1 || n > dialogo.opciones.length))) return null; // n = the answer, or the handle (ID_ASA_DIALOGO) for the checks that grab it
      const hgt = alturaDialogoM(), py = n === ID_ASA_DIALOGO ? DIALOGO_VR.asaAlto / 2 : yMedioOpcion(n);
      dialogoMalla.updateMatrixWorld();
      const p = new THREE.Vector3(0, hgt / 2 - (py / DIALOGO_VR.h) * hgt, 0.001).applyMatrix4(dialogoMalla.matrixWorld);
      return { x: p.x, y: p.y, z: p.z };
    },
  };
}
