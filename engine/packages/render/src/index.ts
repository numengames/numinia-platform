// render: draws what it is given. Knows nothing about the network or the simulation.
// Three.js WebGPURenderer: WebGPU where the browser has it, its own WebGL2 backend elsewhere.
import { reemplaza } from "./etiqueta.ts";
import * as THREE from "three/webgpu";
import { createAR, arSupported } from "./ar.ts";
export { arSupported } from "./ar.ts";
export type { ARState, JuegoAR, RayoAR } from "./ar.ts";
export { potenciaDe, ESCALA_PLAZA } from "./piezas/dardos/dardos-medidas.ts"; // light: the boards themselves load with the first board (dardos-vista.ts)
export type { DianaAR, Dardo3D, GestoAR, TiroAR } from "./piezas/dardos/dardos.ts";
export { PASOS_GUIA } from "./piezas/dardos/dardos-guia.ts"; // the darts' start guide in AR (the page plays its «cling»)
export { pintarDiana, caraAPixel, pixelACara, PINTADA } from "./piezas/dardos/diana.ts";
import { createVR, vrSupported } from "./vr.ts";
import { crearCambioXR, type SesionXR } from "./xr-cambio.ts";
import { crearPlantillasPuestos, crearPuestos, TAMANO_M } from "./puestos.ts";
import { crearVitrina } from "./vitrina.ts";
export type { Vitrina } from "./vitrina.ts";
export type { Donde as DondePuesto } from "./puestos.ts";
export { vrSupported } from "./vr.ts";
export type { VRState, DialogoVR } from "./vr.ts";
/** Rediseño v2: the VR session as the page wires its watch and menu (apps/plaza/xr-menu.ts). */
export type MenuVR = ReturnType<typeof createVR>;
export type { Contenido as ContenidoMenuVR } from "./menu-invocado.ts";
import type { Manos, EventoMano, Llevable, ResCambio, ResSoltar } from "./manos.ts";
export type { EventoMano, Lado, Llevable, ResCambio, ResSoltar } from "./manos.ts";
import { createPower, readCaps, conClase } from "./power.ts";
import { crearReguladorXR, pedirEscala, type CuadroXRLike } from "./regulador-xr.ts"; // E2: the image size inside an XR session
export { createPower, readCaps, checkCost, conClase } from "./power.ts";
export { limitesGraficos } from "./capacidades.ts"; // N2: max texture size for the capabilities
export type { FrameCost } from "./power.ts";
export { leerAparato, leerBateria, medidorDeCuadros } from "./sesion.ts";
import { createCamara } from "./camara.ts";
// S5: the engine's one listener — the only place the AudioListener moves (audio/oyente.ts). Type-only here: the
// module itself is loaded lazily below, so it costs the start bundle nothing (D2, and the cap is already tight).
import type { Oyente, Camara as CamaraOyente } from "./audio/oyente.ts";
export { haciaMundo, TECLAS_CAMARA, CAMARA } from "./camara.ts";
export type { Camara, ModoCamara } from "./camara.ts";
import { crearEditor } from "./gizmo.ts";
import type { ControlVideo } from "./medios.ts";
import type { FuentePantalla } from "./vista/carga-medios.ts";
export { sePuedeReproducir } from "./medios-reproducir.ts";
export type { ControlVideo } from "./medios.ts";
export type { Donde, Eje, Herramienta, Fase, Paso, Editor } from "./gizmo.ts";
export { transformarGrupo, centroGrupo } from "./grupo.ts";
import { createAvatares } from "./avatares.ts";
import { asentadoEn, sueloDeVista } from "./avatares-politica.ts";
import type { SueloTerreno } from "./avatares-politica.ts";
import { usarRenderer } from "./gltf.ts";
import { contarPiezas } from "./carga-orden.ts";
import type { Movimiento } from "./avatares-politica.ts";
export type { Movimiento } from "./avatares-politica.ts";
export type { CatalogoAvatares } from "./avatares.ts";
import type { CatalogoAvatares } from "./avatares.ts";
import { createNombres } from "./nombres.ts";
import { crearAlturaDePlaca } from "./cabeza-placa.ts"; // J1b: the head-top function names, bubbles and labels sit on
import type { Marca } from "./marca-mirada.ts";
import { createAros } from "./aros.ts"; // ia-visible S5: a green ring on the floor under every AI (pooled, one shared geometry)
import { createMarcasSuelo, type MarcaSuelo } from "./marcas-suelo.ts";
import { arosMax } from "./ia-marca.ts";
import { createOjosIA } from "./ojos-ia.ts"; // t_5096d6f4: the eyes of an AI say the size of its model (one mesh per near AI, shared geometry and material)
import { ojosMax } from "./ojos-ia-forma.ts";
import { dtPropio, puedeDestellar } from "./calma-politica.ts"; // V7: «reduce motion» and the flash limiter, as pure rules
import { createOrbesIA } from "./orbe-ia.ts"; // t_466efdb8: the «thinking» orb over an AI that was called and has not answered (one instanced quad for all, none on tier D)
import { orbesMax } from "./orbe-ia-forma.ts";
import { createBurbujas } from "./burbujas.ts"; // ia-llamar S9: the action bubble of every AI (4 shapes; pooled, shared geometry and materials, capped)
import { burbujasMax } from "./burbujas-politica.ts";
import { crearNumeros } from "./numeros.ts"; // floating combat text (a blow's number rises from what was hit)
import type { Numero } from "./numeros.ts";
import type { SitioExplosion } from "./explosion-politica.ts"; // (type only: the rules stay in the lazy chunk, out of the first load)
import type { Tiro } from "./lanzado-politica.ts";
import { createPompas } from "./pompas.ts"; // condiciones/c5: the bubble over someone who is still reading the norms
export { NOMBRE_VISIBLE_M, NOMBRES_DIBUJADOS, BOCADILLO_VISIBLE_M } from "./nombres.ts";
export type { Huella, ImagenCenital } from "./cenital.ts";
import { crearEntorno } from "./entorno.ts";
import { crearReactivoPerezoso } from "./reactivo-cargador.ts";
import { crearPuerta, TOPE_MS } from "./posproceso-politica.ts"; // H12b: pure cost gate (the passes themselves load lazily)
import type { Posproceso } from "./posproceso.ts";
import { vistaElementos } from "./elementos-vista.ts";
import { crearObjetos } from "./vista/objetos.ts";
import { crearHerramientas } from "./vista/herramientas-modelos.ts";
import { crearHorneado } from "./vista/horneado.ts";
import type { Slot } from "./vista/ranura.ts";
import type { ConSuperficie, EstadoSuperficie, SuperficiesVideo } from "./vista/superficie-video.ts";
export type { EstadoSuperficie } from "./vista/superficie-video.ts";
import { crearPersonas } from "./vista/personas.ts";
import { crearPersonaQuieta, nuevaVida } from "./vista/persona-quieta.ts";
import { crearRotulos } from "./vista/rotulos.ts";
import { crearMarcas } from "./vista/marcas.ts";
import { crearBalizas } from "./vista/balizas.ts";
import { crearEfectosVista } from "./vista/efectos.ts";
import { crearInstancias, instanciasSoloVR } from "./vista/lotes.ts";
import { crearAhorroCuadro } from "./vista/ahorro-cuadro.ts";
import { crearContacto } from "./contacto.ts";
import { crearContadores } from "./vista/pruebas.ts";

import { crearEspacioBasePerezoso } from "./espacio-base/cargador.ts"; // H2: the empty night world of luminous lines (a separate chunk, fetched only when a world asks)
import { crearNaturalezaPerezosa, horaDeEntorno } from "./naturaleza/cargador.ts"; // N4b: relief + trees + grass from a seed (the piece is a separate chunk, fetched only when a world asks)
import { audio } from "./audio/nucleo.ts"; // F5: the creatures sound on the shared audio core (ambient bus)
import { vistaPesca } from "./piezas/pesca/pesca-vista.ts";
import { vistaFormas } from "./formas-vista.ts"; // flat black-and-white shapes of things that live outside the world (lazy: formas-planas.ts)
import type { FormaPlana } from "./formas-vista.ts";
import { vistaDados } from "./piezas/dados/dados-vista.ts";
import { vistaDardos } from "./piezas/dardos/dardos-vista.ts";
import { vistaFiguras } from "./figuras-vista.ts";
import { vistaTelas, claveTela } from "./telas-vista.ts";
import type { Tela } from "./telas-politica.ts";
import { pantallasWebDiferidas } from "./web-diferida.ts"; // N17: the web screens; their code (web.ts) arrives with the first screen
import { salonDiferido } from "./ancestros-diferido.ts"; // ancestros v1: the hall; its code (ancestros.ts) arrives with the first wall, hologram or panel
import type { DianaAR, GestoAR, TiroAR } from "./piezas/dardos/dardos.ts";
import { detalleAgua, LUCES_FUEGO, IMAGEN_PX } from "./calidad.ts";
import type { Nivel as NivelCalidad } from "./calidad.ts";
import type { Censo } from "./medidor-vivo.ts";
import { censoDiferido, cenitalDiferido } from "./diferidos-vista.ts";
import type { InformeCoste } from "./coste.ts"; // A04-M7: its code arrives with the first view.coste()
import { debeMejorar } from "./lod-modelo.ts";
import { HITOS_PLAZA, ALTO_HITO } from "./hitos-plaza.ts";
import { crearTeletransporte } from "./teletransporte.ts";
import { crearCaminos } from "./caminos.ts";
import { crearPrecompilador, calentarOcultos, ESPERA_MAX_MS } from "./precompilar.ts";
import { contarCompiles } from "./compilaciones.ts";
import { interior } from "./nodos-tipos.ts";
import { crearVigilanteClaves, type ClavesEscena } from "./claves-escena.ts";
import { crearSalidaDeTono } from "./salida-tono.ts";
export { INSTANCIAR_DESDE, INSTANCIAR_DESDE_VR, instanciarDesde, lejosDeNiebla, tapadoPorNiebla } from "./dibujo-politica.ts";
export { crearMedidorVivo, lineaMedidor, lineaMedidorCorta, lineasCenso, CATEGORIAS } from "./medidor-vivo.ts"; // MIS-200 t_ee19c84b: the live frame meter and the draw-call census
export type { EntornoDatos } from "./entorno.ts";
export type { Luz } from "./teletransporte.ts";
// D-058 spike: «materia de bloques» — a shape of dice-shaped blocks that assembles and crumbles (materia.ts, materia-politica.ts)
export { crearMateria } from "./materia.ts";
export type { Materia } from "./materia.ts";
export { mezcla, muestrear, muestrearMalla, cuantos, lado, areaForma, MEZCLA, BLOQUES_PIEZA } from "./materia-politica.ts";
export type { Forma, Mezcla, Metodo, Muestra } from "./materia-politica.ts";
export type { Calidad, Nivel } from "./calidad.ts";
import { REACCION_MS, reaccionDe } from "./reaccion.ts"; // lote 5: the hop of a clicked thing
import type { GiroObjeto } from "./giro.ts";
import type { Vida } from "./vida.ts";
import { crearLienzo } from "./lienzo-cartel.ts";
import { ajustar, letra } from "./letra-escena.ts";
import { fondoGafas, PANEL } from "./vr-pintura.ts";
export { decidirLOD, LOD_LEJOS_M, LOD_HISTERESIS_M } from "./lod-politica.ts";
export type { EstadoLOD } from "./lod-politica.ts";

export type Backend = "WebGPU" | "WebGL2";
/** Someone to draw. J2 (optional, additive): `y` = height of the feet in metres (0 = on the plaza), `speed` =
 * horizontal speed in m/s (≈4 walking, ≈8 running) for whoever animates avatars. */
export type Placed = { id: number; x: number; z: number; y?: number; speed?: number; /** no snapshot covers this moment: do not animate walking */ sinDatos?: boolean };
/** H1: a thing in the world (same shape as the feature plug's PlacedObject; render does not import it). Degrees, YXZ.
 * `color` (optional «#rrggbb»): the model painted in that colour (quest things: two blocks that differ). */
export type Thing = { model: string; x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; animate: boolean; color?: string;
  /** U10 (optional): modelo (.glb, the default), imagen / video (a plane), sonido (a sphere: radius = sx); file extension; hidden while playing; volume 0-1. */
  kind?: "modelo" | "imagen" | "video" | "sonido" | "trazo"; ext?: string; hidden?: boolean; volume?: number;
  /** Explicit video link from the world. Mirrors are silent unless audio is enabled. */
  fuenteVideo?: FuentePantalla;
  /** U11 (optional): who hears it (burbuja: inside the bubble; zona, todos: everyone, at the same volume) and a video's bubble radius (m). */
  reach?: "burbuja" | "zona" | "todos"; radius?: number;
  /** H5 (optional): the mixer group a sound or video plays in (the thing says; without it the engine picks: ambient for a bed, effects for a short sound, music for a video). */
  bus?: "musica" | "efectos" | "ambiente";
  /** N22 (optional): part of the room (pinned or backdrop), downloaded first (carga-orden.ts). */
  sala?: boolean;
  /** MIS-222 t_e41c0a12 (optional): the builder pinned it (fijado): it never moves, so its parts are merged by material with the other pinned things (fijados.ts). */
  fijo?: boolean;
  /** P2 (optional): a person who lives on this page: breathes, turns toward you, walks when put elsewhere (vida.ts). */
  vida?: Vida;
  /** Optional: it turns by itself, `vpm` turns a minute around its own axis `eje` (giro.ts). Presentation only: stands still with «reduce motion», far away or behind you. */
  gira?: GiroObjeto;
  /** TEX1 (optional): the fabric it is dressed in (a key of the catalogue given as `telas`); the texture loads only then (telas.ts). */
  tela?: string };
/** J10: where a thing you carry goes: a hand in XR («izq»/«der»), or beside you on a flat screen («yo»). */
export type Llevar = "izq" | "der" | "yo";
/** J10: the biggest side of a thing held in a hand (m). */
export const EN_MANO_M = 0.16;
const ANIMATE_WITHIN_M = 40; // H1: farther than this, a model's animation stands still (cold phones)

/** T1: the graphics chip's name, read once (B3: at start, before any shader is queued; a WebGL read waits for the
 * whole GPU queue). WebGPU: the adapter's info. "" when the browser hides it. */
async function leerGpu(renderer: THREE.WebGPURenderer, backend: Backend): Promise<string> {
  try {
    const b = interior(renderer).backend;
    if (backend === "WebGPU") {
      const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ info?: Record<string, string> } | null> } };
      const info = b.device?.adapterInfo ?? (await nav.gpu?.requestAdapter())?.info;
      return info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(" ").slice(0, 120) : "";
    }
    const gl = b.gl;
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "").slice(0, 120);
  } catch { return ""; }
}

export async function createView(parent: HTMLElement, opts: { forceWebGL?: boolean; /** the graphics device (WebGPU) or context (WebGL2) was lost, called once, with no detail: the page offers its way out (apps/plaza/fallo-grafico.ts) */ alPerderDispositivo?: () => void; /** «reduce motion» (engine setting accesibilidad.menosMovimiento): freezes the paths' pulse */ movimientoReducido?: () => boolean; /** V7: the screen's flash limiter (≤ 3 per second, WCAG 2.3.1): asked before a beam swells, a bubble flashes or a trip's light begins; true = go ahead */ destellos?: () => boolean; arMaxMs?: number; battery?: boolean; maxFps?: number; movil?: boolean; assetUrl?: (model: string) => string; /** TEX1: the fabrics a thing may wear (`tela`): the catalogue is fetched, and the textures downloaded, only when the first thing wears one */ telas?: { catalogo: () => Promise<Record<string, Tela>> }; lods?: (sha: string) => number; leer?: (url: string) => Promise<ArrayBuffer | null>; avatares?: { catalogo?: CatalogoAvatares; yo?: () => number; mando?: () => boolean; /** ANI1: the simulation says YOU fly (any source: /volar, a pack): the floating clip */ volando?: () => boolean; /** TRE2: the climbable face against a body at (x, y feet, z), as the unit direction into it, or null: how a drawn body is told to be climbing */ trepable?: (x: number, y: number, z: number) => { sx: number; sz: number } | null; eleccion?: (clave: number | "yo") => number | undefined;
    modo?: (clave: number | "yo") => number | undefined;
    agua?: (x: number, z: number) => number | undefined;
    /** habitante@1 `apariencia`: the .glb of the world (sha256, size) this other player wears INSTEAD of an avatar, or undefined. Asked every sync(). */
    cuerpoPropio?: (id: number) => { sha: string; escala: number } | undefined };
    /** A4 (part 1): the far crowd drawn baked (one instanced call), the near people full, nobody changing more than once a second; decided by device class (multitud-politica.ts). Off by default. */
    multitud?: boolean } = {}) {
  // U25: `movil` = the device class a forced profile declares (?aparato, development only); undefined = read the device
  const quieto = (): boolean => opts.movimientoReducido?.() === true; // V7: «reduce motion» is on (asked every time, never cached)
  const power = createPower(conClase(readCaps(), opts.movil), { battery: opts.battery, maxFps: opts.maxFps });
  // XR on a WebGPU backend needs the session's "webgpu" feature, and neither vr.ts nor ar.ts asks for it: a WebGPU page
  // can never enter VR or AR (three: «WebGPU XR sessions require the "webgpu" session feature», the session ends at once).
  // Quest Browser 152 had no XRGPUBinding (measured 16-10 over USB); a newer one has it (27-11, Quest 3S: AR closed 4 ms
  // after opening, 3 times in a row). So every device that can do XR draws with WebGL2 from the start (the backend
  // cannot change later), whatever XRGPUBinding says.
  const xrSinGpu = await vrSupported() || await arSupported();
  const renderer = new THREE.WebGPURenderer({ antialias: !power.mobile, alpha: !power.mobile, /* H8: a transparent canvas lets a web screen's page show through the hole its panel punches (desktop only) */ forceWebGL: !!opts.forceWebGL || xrSinGpu, powerPreference: power.mobile ? "low-power" : "high-performance" });
  // The device (WebGPU) or the context (WebGL2, `webglcontextlost`) can be lost: three calls this for both, logs it and stops drawing; the page is told,
  // once, with no detail (the log keeps three's own message). Set before init(): the loss promise is wired inside it.
  // A lost device is also the only end of a view short of closing the page (it never draws again): what it holds goes back first.
  let alMorir = (): void => {};
  { const previa = renderer.onDeviceLost; renderer.onDeviceLost = (info) => { previa.call(renderer, info); try { alMorir(); } catch (e) { console.warn("[vista] al soltar:", e); } opts.alPerderDispositivo?.(); }; }
  usarRenderer(renderer); // N22: KTX2 textures transcode to what this GPU takes
  await renderer.init();
  const backend: Backend = interior(renderer).backend.isWebGPUBackend ? "WebGPU" : "WebGL2";
  // B3: the synchronous questions to the GPU are asked ONCE, here, while its queue is still empty. Asked later (three
  // reads the anisotropy limit on the first texture; the T1 pulse read the chip's name after the welcome) each one
  // waited for every shader compile queued before it: R6 measured 0.52 s and 0.14-0.27 s during the events load.
  const gl = interior(renderer).backend.gl;
  try { interior(renderer).backend.capabilities?.getMaxAnisotropy?.(); } catch { /* WebGPU: nothing to ask */ }
  const paralelo = backend === "WebGPU" || !!gl?.getSupportedExtensions()?.includes("KHR_parallel_shader_compile"); // three takes it at init
  const gpuNombre = leerGpu(renderer, backend);
  // t_159e18d2: pipelines three links inside a drawn frame (not through compileAsync) are counted; after the loading screen each one is a late compile
  const compiles = contarCompiles(interior(renderer).backend, undefined, () => firmaEscena());
  /** t_159e18d2: the scene's light set changed (a light made or removed: three re-keys EVERY lit material of the world). Start linking the world
   * for the new set now, off the frame (compileAsync, in parallel where the GPU can), instead of letting the next drawn frame do it. One call per tick. */
  let lucesAvisadas = 0, lucesPendiente = false, salidaPendiente = false;
  const regXR = crearReguladorXR(); let regXRSesion: unknown = null, regXRPedida = 1, regXRActivo = true, regXRDesdeMs = 0; // E2
  const camaraDeCompilar = (): THREE.Camera => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera);
  /** The camera a headset frame is keyed by (an ArrayCamera of two eyes, RenderObject.getDynamicCacheKey hashes `cameras.length`): stand-in for compiling its variants before a session exists. */
  const ojosFalsos = new THREE.ArrayCamera([new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()]);
  /** renderer.compileAsync, but keyed the way a frame is drawn. Inside a headset session three leaves its XR target as the current render target, and compileAsync
   * then builds its render objects for THAT output context while render() draws into the internal frame-buffer target: a different context, so a different key
   * (RenderObject.getMaterialCacheKey hashes `context.id`) and the draw links everything again. With no target set, compileAsync picks the frame-buffer one too. */
  function compilarComoSeDibuja(o: THREE.Object3D, cam: THREE.Camera): Promise<void> {
    const rt = renderer.getRenderTarget();
    if (rt === null) return renderer.compileAsync(o, cam, scene);
    renderer.setRenderTarget(null);
    try { return renderer.compileAsync(o, cam, scene); } finally { renderer.setRenderTarget(rt); } // the synchronous start has already read the context
  }
  /** Every program the world can draw with the scene as it is NOW (what three re-keys when the light set, the tier or the camera changes): the visible scene with nothing
   * left out by the frustum, plus the hidden lote/pinned-cell meshes that only show while they have instances. `extra`: more roots (the headset-only stand-ins). */
  let ocultosDelMundo: () => THREE.Object3D[] = () => []; // more roots that are hidden until their moment and must be linked for the new state too (the name plates), set where they live
  async function compilarMundo(cam: THREE.Camera, extra: THREE.Object3D[] = []): Promise<void> {
    const c = (o: THREE.Object3D) => compilarComoSeDibuja(o, cam);
    // both started before either is awaited: three reads the light set (and a light born hidden is made visible only for this call) when each compile starts
    await Promise.all([calentarOcultos([scene as never], c as never, false), calentarOcultos([...(instancias.raices() as never[]), ...(extra as never[]), ...(ocultosDelMundo() as never[])], c as never)]);
  }
  let pausaLuz = 0; // draws held back while the programs for a new light set (or a new environment key, H12c) link (see luzCambiada)
  function luzCambiada(conSalida = false): void {
    lucesAvisadas++; if (conSalida) salidaPendiente = true;
    if (lucesPendiente) return; lucesPendiente = true;
    // The hold starts NOW, not in the microtask: the environment changes inside the frame loop (a bake, an apply) and the draw that
    // follows in the same task must not be the one that links the world for the new state.
    pausaLuz++;
    let fin = false; const soltar = () => { if (!fin) { fin = true; pausaLuz--; } };
    queueMicrotask(() => {
      lucesPendiente = false;
      // three keeps ONE render object per mesh, whatever the key: linking the new light set re-keys it, and a frame drawn meanwhile (still keyed by the old set or the new)
      // flips it back and links again. So the screen keeps its last picture until the world's programs for the new set are ready (at most ESPERA_MAX_MS).
      let listo: Promise<unknown>;
      const salida = salidaPendiente; salidaPendiente = false; // H12c: a new tone curve also needs the full-screen output pass linked (not in the scene)
      try { listo = Promise.all([compilarMundo(camaraDeCompilar()), salida ? salidaDeTono.preparar() : null]); } catch { listo = Promise.resolve(); }
      void Promise.race([listo.catch(() => {}), new Promise((ok) => setTimeout(ok, ESPERA_MAX_MS))]).then(soltar);
    });
  }
  /** H12c: the scene-wide facts three keys every material by, as they are now (claves-escena.ts decides when one changed). */
  function clavesDeEscena(): ClavesEscena {
    const f = scene.fog, e = scene.environment, b = scene.background;
    return {
      tono: renderer.toneMapping,
      niebla: f ? "fog" : scene.fogNode ? "nodo" : "no",
      luzEntorno: !e ? "no" : (e as THREE.CubeTexture).isCubeTexture ? "cubo" : "2d",
      sombra: sun.castShadow ? (sun.shadow.autoUpdate && sun.shadow.intensity > 0 ? "viva" : "parada") : "no",
      fondo: !b ? "no" : (b as THREE.Color).isColor ? "color" : "textura",
      xr: renderer.xr.isPresenting,
    };
  }
  /** The scene-wide state three keys every material by (compilaciones.ts names it on each late compile). */
  function firmaEscena(): string {
    let luces = 0; scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) luces++; });
    const f = scene.fog as THREE.Fog | null;
    return `nivel ${entorno.nivel} · tono ${renderer.toneMapping} · niebla ${f ? "fog" : scene.fogNode ? "nodo" : "no"} · entorno ${scene.environment ? "si" : "no"} · sombra ${sun.castShadow ? (sun.shadow.autoUpdate && sun.shadow.intensity > 0 ? "viva" : "parada") : "no"} · luces ${luces} · xr ${renderer.xr.isPresenting ? 1 : 0} · fondo ${scene.background ? "si" : "no"}`;
  }
  renderer.setPixelRatio(power.pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  parent.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc9d8e4);
  scene.fog = new THREE.Fog(0xc9d8e4, 40, 140);
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 400);
  camera.position.set(0, 7, 10);

  const world = new THREE.Group(); // the normal world; hidden while AR shows the real one
  let marcaColocar: THREE.Mesh | null = null; // colocar: the ring on the ground where an activity would go
  scene.add(world);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x556070, 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 12, 4);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0xa7b89c }));
  ground.rotation.x = -Math.PI / 2;
  world.add(ground);
  const grid = new THREE.GridHelper(200, 100, 0x6f7f68, 0x8d9c86);
  grid.position.y = 0.01;
  world.add(grid);

  // landmarks: only the pillars that mean something (hitos-plaza.ts: the two the example quest names); fixed positions, no randomness
  const pillarGeo = new THREE.BoxGeometry(1, ALTO_HITO, 1);
  const hitos: THREE.Mesh[] = []; // H4: the environment may hide them (hitos: false)
  for (const h of HITOS_PLAZA) {
    const p = new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ color: h.color }));
    p.name = h.nombre; p.userData.proposito = h.proposito;
    p.position.set(h.x, ALTO_HITO / 2, h.z);
    world.add(p); hitos.push(p);
  }
  // J5: what the top-down map draws (cenital.ts): ground and grid as its background, the pillars as landmarks
  ground.userData.mapa = grid.userData.mapa = "suelo";
  for (const o of world.children) if (o !== ground && o !== grid) o.userData.mapa = true;

  // you and the other players: capsules, bodies of their own, the VRM pass and picking them on screen (vista/personas.ts)
  const gente = crearPersonas({
    world, camera, lienzo: renderer.domElement, yo: () => selfXZ, cosas: () => [...things.values()].map((s) => s.group),
    cuerpoPropio: () => opts.avatares?.cuerpoPropio, vrm: (self, resto, primera, now) => avs.sync(self, resto, primera, now),
  });
  const { bodyGeo, selfMat, otherMat, selfMesh, others } = gente;
  // N1: the camera (mouse, keys, touch, gamepad; play and build modes) — packages/render/src/camara.ts
  const cam = createCamara(camera, renderer.domElement, { enXR: () => renderer.xr.isPresenting });
  const feet = { x: 0, y: 0, z: 0 };

  // S5: THE listener. One per page, moved from one place only (audio/oyente.ts) and from the draw loop below:
  // outside XR it follows this camera (position AND orientation — before S5 nothing followed the head); inside an
  // immersive session it follows the headset's real pose (`XRFrame.getViewerPose`), centred between the two eyes,
  // brought into world coordinates by the rig the camera hangs from. WebXR says nothing about audio: this copy is
  // entirely ours (Web Audio and devices). Measured cost: 0.21 µs/frame flat,
  // 0.43 µs in XR (≈0.004 % of a 90 Hz frame), so it runs every frame — no need to drop it to 30 Hz.
  let oyente: Oyente | null = null;
  void import("./audio/oyente.ts").then(({ crearOyente }) => {
    oyente = crearOyente({
      camara: () => camera as unknown as CamaraOyente,
      xr: {
        presentando: () => renderer.xr.isPresenting,
        fotograma: () => (renderer.xr.getFrame?.() ?? null) as never,
        espacio: () => renderer.xr.getReferenceSpace?.() ?? null,
      },
    });
  }).catch(() => { /* no listener: everything else still draws and the voice still plays, just not head-tracked */ });
  // entering and leaving an immersive session: attended at once, so the sound never lags a frame behind the eyes
  // (on leaving, the listener goes back to the flat camera).
  try {
    renderer.xr.addEventListener?.("sessionstart", () => oyente?.alEntrarXR());
    renderer.xr.addEventListener?.("sessionend", () => oyente?.alSalirXR());
  } catch { /* a renderer without those events: the loop notices the change by itself */ }

  // J10: your hands in XR (manos.ts, loaded when you enter XR: not in the start bundle). What they may reach are the
  // placed things (never while AR shows the real room). Until it arrives, `manos` keeps the page's rules and listeners.
  // three gives a session's inputs only to controller slots that already exist: make both now (cheap, core three).
  for (const i of [0, 1]) { renderer.xr.getController(i); renderer.xr.getControllerGrip(i); renderer.xr.getHand(i); }
  let manosReal: Manos | null = null, manosCarga: Promise<Manos> | null = null;
  const reglasManos: Parameters<Manos["reglas"]>[0] = {}, oyentesManos = new Set<(e: EventoMano) => void>(), ocupantesManos = new Map<string, (l: "izq" | "der") => boolean>(), llevablesManos = new Map<string, Llevable>();
  const cargarManos = () => (manosCarga ??= import("./manos.ts").then(({ createManos }) => {
    const m = createManos({
      renderer,
      *objetos() { if (ar.state !== "off") return; for (const [k, s] of things) yield [k, s.group] as [string, THREE.Object3D]; },
      *etiquetas() { if (ar.state !== "off") return; for (const [k, r] of letreros.tags) yield [k, r.s] as [string, THREE.Object3D]; },
      nota: (t) => vr.nota(t),
      paneles: () => [...vr.paneles(), ...web.paneles(), ...(dardosVRReal?.paneles() ?? [])], // N17: a web screen's «Abrir fuera de VR»; v6: the darts' scoreboard button
    });
    m.reglas(reglasManos);
    for (const [n, f] of ocupantesManos) m.ocupar(n, f);
    for (const [n, l] of llevablesManos) m.llevable(n, l);
    m.on((e) => { for (const f of oyentesManos) f(e); });
    return (manosReal = m);
  }));
  const manos = {
    cargar: cargarManos,
    raiz: () => manosReal?.raiz ?? null,
    montar: (p: THREE.Object3D | null) => manosReal?.montar(p),
    update: (c: THREE.Camera | null) => manosReal?.update(c),
    reglas(o: Parameters<Manos["reglas"]>[0]) { Object.assign(reglasManos, o); manosReal?.reglas(o); },
    /** A feature that holds a hand (a dart in it): asked live; kept until the hands module arrives. */
    ocupar(nombre: string, fn: (l: "izq" | "der") => boolean) { ocupantesManos.set(nombre, fn); return manosReal?.ocupar(nombre, fn) ?? (() => { if (ocupantesManos.get(nombre) === fn) ocupantesManos.delete(nombre); }); },
    /** Hand to hand: a held thing (rod, quest item) registers here; kept until the hands module arrives. */
    llevable(nombre: string, l: Llevable) { llevablesManos.set(nombre, l); const off = manosReal?.llevable(nombre, l); return () => { off?.(); if (llevablesManos.get(nombre) === l) llevablesManos.delete(nombre); }; },
    llevando: () => manosReal?.llevando() ?? [],
    cambiarMano: (): ResCambio => manosReal?.cambiarMano() ?? { ok: false, why: "Las manos aún no están listas" },
    /** N3: let go of what a hand carries (no hand: the first thing carried). */
    soltar: (l?: "izq" | "der"): ResSoltar => manosReal?.soltar(l) ?? { ok: false, why: "Las manos aún no están listas" },
    sondeo: (l: "izq" | "der") => manosReal?.sondeo(l) ?? null,
    ocupadaPorOtros: (l: "izq" | "der", excepto: string) => manosReal?.ocupadaPorOtros(l, excepto) ?? false,
    on(fn: (e: EventoMano) => void) { oyentesManos.add(fn); return () => oyentesManos.delete(fn); },
    ancla: (l: "izq" | "der") => manosReal?.ancla(l) ?? null,
    rayo: (l: "izq" | "der") => manosReal?.rayo(l) ?? null,
    andar: (excluida?: "izq" | "der" | null) => manosReal?.andar(excluida) ?? null,
    brazos: (excluida?: "izq" | "der" | null) => manosReal?.brazos(excluida) ?? [], // t_d2f3e43c: arm swing
    takeSalto: () => manosReal?.takeSalto() ?? false, // t_8d0bc2dd: both wrists flicked up
    reiniciarSalto: () => manosReal?.reiniciarSalto(),
    dirMando: (l: "izq" | "der") => manosReal?.dirMando(l) ?? null,
    muneca: (l: "izq" | "der", pos: THREE.Vector3, rot: THREE.Quaternion) => manosReal?.muneca(l, pos, rot) ?? null, // rediseño v2: the wrist watch
    punta: (l: "izq" | "der", pos: THREE.Vector3) => manosReal?.punta(l, pos) ?? false,
    vibrar: (l: "izq" | "der", v?: number, ms?: number) => manosReal?.vibrar(l, v, ms),
    entrada: (l: "izq" | "der") => manosReal?.entrada(l) ?? null,
    pincel: (l: "izq" | "der") => manosReal?.pincel(l) ?? null, // J18b: where a brush in this hand paints, and the trigger
    rayoDe: (l: "izq" | "der") => manosReal?.rayoDe(l) ?? null,
    estado: () => manosReal?.estado() ?? { izq: null, der: null },
  };
  const ar = createAR({ renderer, scene, world, domOverlayRoot: document.getElementById("hud") ?? undefined, maxMs: opts.arMaxMs, manos,
    menuApunta: (l) => vr.apuntaAlMenu(l), alTerminar: () => vr.terminarAR(), // the wrist watch and menu live in AR too (vr.ts)
    maqueta: { // J8b: the live plaza in miniature on your table
      yo: () => selfXZ,
      *otros() { for (const m of others.values()) yield { x: m.position.x, z: m.position.z, y: m.position.y - 0.85 }; },
      hitos: () => hitos,
      *cosas() { for (const [k, s] of things) yield [k, s.want] as [string, { x: number; y: number; z: number }]; },
    } });

  const vr = createVR({ renderer, scene, camera, manos, alEntrar: () => { const ojos = renderer.xr.getCamera(); void renderer.compileAsync(scene, ojos, scene).catch(() => {}); }, ocupado: () => objetos.enVuelo() > 0 || precompilar.pendientes() > 0,
    // 2026-12-01: the wrist menu is the one place to go between AR, VR and the flat page; the AR session lends it its hands
    ar: { enSesion: () => ar.enSesion, visor: () => ar.visor, salir: () => ar.exit() },
    cambiarXR: (a) => { void xr.cambiar(a); }, otroXR: (desde) => (desde === "ar" ? soportaXR.vr : soportaXR.ar) }); // MIS-200: the VR extras wait for the world's loading work
  // Flat page ⇄ AR ⇄ VR (xr-cambio.ts): end the session we are in, then start the other one in the same press; when the browser refuses
  // (it wants a click on the flat page) the change stays pending: `view.xr.pendiente` and `view.xr.reanudar()` (the page's big button).
  const soportaXR = { vr: false, ar: false };
  let entradaAR = ar.enter;
  void vrSupported().then((v) => { soportaXR.vr = v; }, () => {}); void arSupported().then((a) => { soportaXR.ar = a; }, () => {});
  const xr = crearCambioXR({
    actual: (): SesionXR => (vr.state !== "off" ? "vr" : ar.state !== "off" ? "ar" : "plano"),
    salir: (de) => (de === "vr" ? vr.exit() : ar.exit()),
    entrar: (a) => (a === "vr" ? vr.enter() : entradaAR()),
    fallo: (a) => (a === "vr" ? vr.lastError : ar.lastError),
  });
  // where XR exists, the hands' code is fetched a few seconds after start, so entering VR/AR does not wait for it
  void Promise.all([vrSupported(), arSupported()]).then(([v, a]) => { if (v || a) setTimeout(() => { void cargarManos().catch(() => {}); }, 3000); });
  // MIS-200: once the hands are in and the world has stopped loading, link the programs only VR draws (rig, panels, vignette, watch, hands) while hidden,
  // so the first VR frame does not compile them (200-860 ms measured). Only where a VR session can exist; nothing is drawn.
  let vrCalentado = false; // the VR variants of the rig are linked (what only a headset draws, hidden on the desktop)
  void vrSupported().then((v) => { if (!v) return; setTimeout(async () => {
    try { await cargarManos(); } catch { /* no hands: the rest still warms */ }
    for (let i = 0; i < 60 && (objetos.enVuelo() > 0 || precompilar.pendientes() > 0); i++) await new Promise((ok) => setTimeout(ok, 500));
    // a VR frame is drawn with an ArrayCamera of two eyes, which three keys apart from the desktop camera (see precompilar.ts). Only what the desktop never
    // draws is warmed here (the rig, panels, hands: nothing else reuses their render objects). The WORLD is not: three shares one render object between the
    // desktop draw and a compile with the same output context, so a stereo/tier-B variant of the world made now would be overwritten by the next desktop
    // frame (and the desktop's own relinked): the world is linked once the session exists, behind the entry veil (calentarEntrada).
    try { await vr.calentar((o) => renderer.compileAsync(o, ojosFalsos, scene)); } catch { /* best effort */ }
    vrCalentado = true;
  }, 3500); });
  /** t_159e18d2: entering VR changes what every lit material is keyed by (tier B: no environment light, shadows stopped, baked sky, a headset's stereo camera,
   * the fire lights), so the world's programs relink. Done in a drawn frame that is a stall of up to a second inside the headset; done here, under a black veil
   * the headset keeps drawing (head tracking never stops), it is a short wait instead. The veil lifts when the world's VR variants are linked (or after VELO_MAX_MS). */
  const VELO_MAX_MS = 4000;
  const escenaVelo = new THREE.Scene(); escenaVelo.background = new THREE.Color(0x000000);
  let velo: { lanzado: boolean; t0: number; ms: number | null } | null = null, ultimoVelo: { ms: number; agotado: boolean } | null = null;
  try { renderer.xr.addEventListener?.("sessionstart", () => { velo = { lanzado: false, t0: performance.now(), ms: null }; }); renderer.xr.addEventListener?.("sessionend", () => { velo = null; }); } catch { /* no events: no veil */ }
  async function calentarEntrada(): Promise<void> {
    await vr.calentar((o) => compilarComoSeDibuja(o, renderer.xr.getCamera()));
    await compilarMundo(renderer.xr.getCamera(), [instanciasSoloVR(things, copiasDe)]);
  }
  function iniciarVelo(v: NonNullable<typeof velo>): void {
    v.lanzado = true;
    let fin = false;
    const levantar = (agotado: boolean) => { if (fin) return; fin = true; v.ms = Math.round(performance.now() - v.t0); ultimoVelo = { ms: v.ms, agotado }; if (velo === v) velo = null; };
    const tope = setTimeout(() => levantar(true), VELO_MAX_MS);
    void calentarEntrada().catch(() => {}).then(() => { clearTimeout(tope); levantar(false); });
  }
  // J5: the zone from above (big map) and its footprints (diferidos-vista.ts)
  const cenital = cenitalDiferido(() => import("./cenital.ts").then((m) => m.crearCenital(renderer, scene, world, backend)));
  let selfXZ: { x: number; z: number; y?: number } | null = null;
  // J1: you and the nearest players as VRM humanoids (avatares.ts); the capsules above stay as their anchors
  // N1b: the solid boxes in metres (view.solidos): the camera does not go through them, avatars stand on them
  let cajasM: ArrayLike<number> = [], cajasFx: Int32Array | null = null;
  let sueloT: SueloTerreno | null = null; // a world with relieve: the ground the simulation walks on (view.sueloTerreno); null = the plaza and the boxes
  /** avatares/suelo-relieve + QA Pico 01-12 (punto 3): metres from the collision mesh up (or down) to the DRAWN ground under (x, z): the nature's
   * terrain when it is on, else the espacio base's lines and fill (coarser than the collision on every tier, so a slope's foot buried the feet
   * and, in VR, the eyes). Used by the avatars and by the VR rig; 0 on boxes, without relieve or with nothing drawn. */
  function asentarVista(x: number, z: number, y: number): number {
    if (!sueloT) return 0;
    const nat = naturaleza.terreno?.alturaDibujadaEn;
    if (nat) return asentadoEn(sueloT, nat, x, z, y);
    return espacioBase.activa ? asentadoEn(sueloT, dibujadoBase, x, z, y) : 0;
  }
  const dibujadoBase = (x: number, z: number): number => espacioBase.alturaDibujadaEn(x, z) ?? NaN;
  /** The VR rig's floor: your feet as the simulation has them, lifted or lowered onto the drawn ground (asentarVista). One object, reused. */
  const selfVR = { x: 0, y: 0, z: 0 };
  const sueloVR = (s: { x: number; z: number; y?: number } | null): { x: number; z: number; y: number } | null => {
    if (!s) return null;
    const y = s.y ?? 0;
    selfVR.x = s.x; selfVR.z = s.z; selfVR.y = y + asentarVista(s.x, s.z, y);
    return selfVR;
  };
  const avs = createAvatares({ world, mobile: power.mobile, xr: () => renderer.xr.isPresenting, catalogo: opts.avatares?.catalogo, yo: opts.avatares?.yo, mando: opts.avatares?.mando, takeArrivalHeading: cam.takeArrivalHeading, volando: opts.avatares?.volando, trepable: opts.avatares?.trepable, compilar: (o) => renderer.compileAsync(o, camera, scene), reducido: () => opts.movimientoReducido?.() ?? false,
    suelo: sueloDeVista(() => cajasM, () => sueloT), punto: (x, z, y) => sueloT?.punto?.(x, z, y) ?? NaN,
    modo: opts.avatares?.modo, agua: opts.avatares?.agua, nivelFlujo: () => entorno.nivel,
    asentar: asentarVista, eleccion: opts.avatares?.eleccion, multitud: () => !!opts.multitud });
  /** H12c: when the environment changes one of those keys after the loading screen, the world's programs for the new state link BEFORE it is drawn. */
  const vigilanteClaves = crearVigilanteClaves({ leer: clavesDeEscena, listo: () => compiles.estado().cargaLista, alCambiar: (motivos) => luzCambiada(motivos.some((m) => m.startsWith("tono:") || m.startsWith("xr:"))) });
  const salidaDeTono = crearSalidaDeTono({ renderer, compilar: (o, c) => compilarComoSeDibuja(o, c) });
  // H4 + H12: sky, sun, light, fog, wind and ground come from data (features/entorno), quality from the device tier
  const entorno = crearEntorno({ renderer, scene, world, camera, hemi, sun, ground, grid, hitos, aparato: { mobile: power.mobile, deviceMemoryGB: readCaps().deviceMemoryGB, saveData: readCaps().saveData }, foco: () => selfXZ, alCambiarClaves: () => { vigilanteClaves.revisar(); },
    fichero: (f) => { const i = f.lastIndexOf("."); return (opts.assetUrl ?? ((m: string) => `/a/${m}.glb`))(f.slice(0, i)).replace(/\.glb$/, f.slice(i)); } });
  const elementos = vistaElementos({ renderer, scene, world, camera, entorno, luzCambiada }); // H4/H8: water, fire, smoke, dust (lazy)
  const caminos = crearCaminos({ padre: world, nivel: () => entorno.nivel, yo: () => selfXZ, reducido: () => opts.movimientoReducido?.() ?? false }); entorno.alAplicar((v) => caminos.aplicar(v)); let reactivoOn = false; entorno.alAplicar((v) => { reactivoOn = v.reactivo === true; }); // the glowing paths of the world's entorno.json (one draw call; builds nothing without `caminos`)
  const tele = crearTeletransporte({ world, nivel: () => entorno.nivel, luzPermitida: () => puedeDestellar(quieto(), opts.destellos), reducido: quieto }); // N16: the light of a trip (none on tier D)

  const yoNat = { x: 0, y: 0, z: 0 }; // F4 audit: one object reused every frame (the nature reads it at once)
  const naturaleza = crearNaturalezaPerezosa({ reactivo: () => reactivoOn, padre: world, ground, vientoU: entorno.vientoU, nivel: () => entorno.nivel, camara: camera, yo: () => (selfXZ ? (yoNat.x = selfXZ.x, yoNat.y = selfXZ.y ?? 0, yoNat.z = selfXZ.z, yoNat) : null), niebla: () => (scene.fog instanceof THREE.Fog ? scene.fog.color.getHex() : 0xc9d8e4), aguaLuz: entorno.aguaLuz, detalleAgua: () => detalleAgua(entorno.nivel, entorno.calidadActual.agua), hora: () => horaDeEntorno(entorno.datos), nucleo: audio, hitos: () => hitos, atmosfera: entorno.atmosfera }); // R7.1 atmosphere; N4 + F4 + F5 (creature sound on the audio core's ambient bus) (hour of day for the fauna)
  const espacioBase = crearEspacioBasePerezoso({ padre: world, ground, nivel: () => entorno.nivel, dia: entorno.diaU, hitos: () => hitos, atmosfera: entorno.atmosfera }); // H2: builds nothing until a world brings espacio-base.json


  // feature decorations (J7): a text label over an avatar and a short bounce; both expire on their own
  type Target = number | "self";
  const labels = new Map<Target, { mesh: THREE.Mesh; until: number; suave: boolean; texto: string }>();
  const bounces = new Map<Target, number>(); // target -> until (ms)
  const reacciones = new Map<string, number>(); // lote 5: placed thing key -> when its little hop started (ms); see reaccion.ts
  const labelGeo = new THREE.PlaneGeometry(1.6, 0.4);
  const meshOf = (t: Target): THREE.Mesh | undefined => (t === "self" ? (selfMesh.visible ? selfMesh : undefined) : others.get(t));
  const nombres = createNombres({ world, camera, avatarOf: meshOf }); // J3: names over heads and speech bubbles
  const cabezaScratch = new THREE.Vector3();
  nombres.setTop(crearAlturaDePlaca((c, out) => avs.cabeza(c, out), cabezaScratch)); // J1b: names, bubbles and labels at the real head of each VRM (capsule top for a capsule)
  let marcasSuelo: ReturnType<typeof createMarcasSuelo> | undefined;
  const aros = createAros({ world, avatarOf: (t) => meshOf(t), camera, max: () => arosMax(power.mobile) }); // ia-visible S5: nothing is made until the first AI
  // Project hidden rings with the same camera and target as the draw. Neither the frame nor the loading screen waits.
  function warmRing(mesh: THREE.Mesh): void {
    void calentarOcultos([mesh as never], ((o: THREE.Object3D) => compilarComoSeDibuja(o, camaraDeCompilar())) as never);
  }
  let marcaP: Promise<ReturnType<typeof import("./marca-mirada.ts").createMarcaMirada>> | undefined, marcaR: Awaited<NonNullable<typeof marcaP>> | undefined;
  const loadRing = () => marcaP ??= import("./marca-mirada.ts").then((m) => (marcaR = m.createMarcaMirada({ world, camera })));
  let hilosP: Promise<ReturnType<typeof import("./hilos-cable.ts").crearHilos>> | undefined, hilosR: Awaited<NonNullable<typeof hilosP>> | undefined;
  const ojosIA = createOjosIA({ world, cuerpo: (t) => meshOf(t), visible: (t) => (t === "self" ? selfMat.visible : true), cabeza: (t, out) => avs.cabeza(t === "self" ? "yo" : t, out), rumbo: (t) => avs.rumbo(t === "self" ? "yo" : t), camera, max: () => ojosMax(power.mobile) });
  const orbesIA = createOrbesIA({ world, cuerpo: (t) => meshOf(t), visible: (t) => (t === "self" ? selfMat.visible : true), encima: (t, c) => nombres.above(t, c), camera, max: () => orbesMax(power.mobile), nivel: () => entorno.nivel });
  const burbujas = createBurbujas({ world, avatarOf: (t) => meshOf(t), yo: () => selfXZ ? { x: selfXZ.x, y: selfXZ.y ?? 0, z: selfXZ.z } : null, max: () => burbujasMax(power.mobile, renderer.xr.isPresenting) }); // ia-llamar S9: nothing is made until the first AI
  const numeros = crearNumeros({ world }); // floating combat text: nothing alive = nothing runs
  // LAN2 · sim 10 · EFX2 · EFX4: trail, thrown things, hit marks, shake and explosions, each loaded on first use (vista/efectos.ts)
  const { lanzados, estela, efectos, explosiones, estado: efectosEstado } = crearEfectosVista({
    world, camera, mira: () => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera), enXR: () => renderer.xr.isPresenting,
    quieto, destellos: opts.destellos, nivel: () => entorno.nivel, yo: () => selfXZ, avs,
  });
  let fundidoMod: typeof import("./avatares-fundido.ts") | null = null; // DSH3: the dash's body fade, loaded on first use
  const conFundido = (fn: (m: typeof import("./avatares-fundido.ts")) => void): void => { if (fundidoMod) fn(fundidoMod); else void import("./avatares-fundido.ts").then((m) => { fundidoMod = m; fn(m); }).catch(() => {}); };
  const pompas = createPompas({ world, avatarOf: (t) => meshOf(t) }); // condiciones/c5: a bubble around whoever is reading the norms (one shared sphere)
  const formas = vistaFormas({ world }); // the espejo's shapes (nothing is fetched until the first one is asked for)
  // pesca v1: rods, lines and floats of whoever fishes near (lazy: packages/render/src/piezas/pesca/pesca.ts). "self" hides in first person, so the rod uses the capsule's place anyway
  const pesca = vistaPesca({ world, posicionDe: (t) => (t === "self" ? selfMesh.position : others.get(t)?.position) ?? null,
    manoDe: (t, out) => avs.mano(t === "self" ? "yo" : t, "derecha", out), orientar: (t, rumbo) => avs.orientar(t === "self" ? "yo" : t, rumbo),
    agua: { luz: entorno.aguaLuz, detalle: () => detalleAgua(entorno.nivel, entorno.calidadActual.agua) } }); // N2: the pond's water follows the tier
  const dados3d = vistaDados({ world, permitido: () => !power.mobile && !renderer.xr.isPresenting }); // lote 8 (mesa): 3D dice falling into a tower's tray — PC only for now (lazy: dados-3d.ts)
  const figuras = vistaFiguras({ world, compilar: (o) => renderer.compileAsync(o, camera, scene) }); // standing figures (the training dummies as house avatars; figuras.ts, fetched with the first one)
  const telasV = vistaTelas({ catalogo: opts.telas?.catalogo ?? (() => Promise.resolve({})), url: (f) => { const i = f.lastIndexOf("."); return (opts.assetUrl ?? ((m: string) => `/a/${m}.glb`))(f.slice(0, i)).replace(/\.glb$/, f.slice(i)); }, nivel: () => entorno.nivel }); // TEX1: fabrics on things (telas.ts, fetched with the first one: telas-vista.ts)
  let canastas: ReturnType<typeof import("./piezas/canasta/canasta.ts")["crearCanastas3D"]> | null = null; // the hoops
  const dardos = vistaDardos({ world }); // dardos v1: the boards near you and the darts in them (dardos.ts, fetched with the first board: dardos-vista.ts)
  // N18: what people wear (features/bienes): a good's model in the right hand or on the head, on the VRM's bone or the capsule
  const plantillasPuestos = crearPlantillasPuestos((model) => getTools().then(async (h) => (await h.load(assetUrl(model))).scene as THREE.Object3D), () => puestos.modelos());
  const puestos = crearPuestos({ world, quitado: () => plantillasPuestos.revisar(),
    cargar: (model) => plantillasPuestos.pedir(model).then(async (raiz) => (await getTools()).clone(raiz)),
    cuerpo: (q) => (q === "self" ? (selfMesh.visible || renderer.xr.isPresenting ? selfMesh : null) : others.get(q) ?? null), // COG2: in a headset what you carry is drawn even when your own body is switched off
    visible: (q) => (q === "self" ? selfMat.visible : true),
    hueso: (q, donde, out, lado) => {
      // COG2: in a headset what YOU carry sits in the hand that took it (the controller's anchor), not on the avatar's arm: the body is drawn collapsed under the head there, so the thing seemed to vanish
      if (q === "self" && donde === "mano" && renderer.xr.isPresenting) {
        const ancla = manos.ancla(lado === "izquierda" ? "izq" : "der");
        if (ancla) { ancla.updateWorldMatrix(true, false); ancla.getWorldPosition(out); out.y += TAMANO_M.mano / 2; return out; }
      }
      return donde === "mano" ? avs.mano(q === "self" ? "yo" : q, lado ?? "derecha", out) : avs.cabeza(q === "self" ? "yo" : q, out);
    },
    rumbo: (q) => avs.rumbo(q === "self" ? "yo" : q), inclinacion: (q) => avs.inclinacion(q === "self" ? "yo" : q), pecho: (q, out) => avs.pecho(q === "self" ? "yo" : q, out) });
  const web = pantallasWebDiferidas({ world, camera, enXR: () => renderer.xr.isPresenting, cajas: () => cajasM, monitor: (k) => monitorDe(k), tapar: (k, si) => things.get(k)?.medio?.monitor?.tapar(si), agujero: () => !power.mobile && !ppVivo && !!matchMedia?.("(pointer: fine)").matches, lienzo: renderer.domElement }); // N17: web screens (web.ts); H8: hole-punch on a desktop
  // M18b: the Graboso, the relic that records, over your right shoulder (lazy: packages/render/src/graboso.ts, fetched at the first invocation)
  const grabosoPos = new THREE.Vector3();
  let graboso3d: import("./graboso.ts").Graboso3D | null = null, grabosoCarga: Promise<void> | null = null;
  const grabosoQuiere = { fuera: false, grabando: false };
  const graboso = {
    /** Out (true) or kept (false). The first call downloads the mesh's code. */
    mostrar(si: boolean): void {
      grabosoQuiere.fuera = si;
      if (graboso3d) { graboso3d.mostrar(si); return; }
      if (!si) return;
      grabosoCarga ??= import("./graboso.ts").then((m) => {
        graboso3d = m.crearGraboso({ world, posicion: () => (selfXZ ? grabosoPos.set(selfXZ.x, selfXZ.y ?? 0, selfXZ.z) : null), yaw: () => cam.yaw(),
          modelo: async (sha) => (await (await getTools()).load(assetUrl(sha))).scene as THREE.Object3D }); // MIS-247: the fine head, by its content
        graboso3d.mostrar(grabosoQuiere.fuera); graboso3d.grabando(grabosoQuiere.grabando);
      }).catch((e) => console.warn(`[graboso] no se pudo cargar: ${(e as Error)?.message ?? e}`));
    },
    grabando(si: boolean): void { grabosoQuiere.grabando = si; graboso3d?.grabando(si); },
    visible(): boolean { return graboso3d?.visible() ?? false; },
    /** MIS-247: which head is on («fina» = the GLB, «sencilla» = the fallback; «ninguna» = the relic's code has not loaded yet). */
    cabeza(): "fina" | "sencilla" | "ninguna" { return graboso3d?.cabeza() ?? "ninguna"; },
  };
  const ancestros = salonDiferido({ world, camara: () => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera), luz: () => LUCES_FUEGO[entorno.nivel] > 0, luzCambiada, quieto: () => quieto() }); // ancestros v1: the hall and the hologram of the tribute to Asimov (ancestros.ts)
  function dropLabel(t: Target): void {
    const d = labels.get(t);
    if (!d) return;
    world.remove(d.mesh);
    const mat = d.mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose(); mat.dispose();
    labels.delete(t);
  }
  // N4: the rod in your real hand in VR, and the gauge facing the camera that draws
  pesca.conManos({ ancla: (l) => (renderer.xr.isPresenting && vr.active ? manos.ancla(l) : null), camara: () => (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera), xr: () => renderer.xr.isPresenting });

  // dardos in VR (packages/render/src/piezas/dardos/dardos-vr.ts): the dart in your hand, flying and falling; lazy, fetched by the page only on a VR-capable device
  let dardosVRReal: import("./piezas/dardos/dardos-vr.ts").DardosVR | null = null, dardosVRCarga: Promise<import("./piezas/dardos/dardos-vr.ts").DardosVR> | null = null;
  const dardosVR = {
    cargar: () => (dardosVRCarga ??= import("./piezas/dardos/dardos-vr.ts").then((m) => (dardosVRReal = m.crearDardosVR({ world, ancla: (l) => manos.ancla(l), suelo: () => selfXZ?.y ?? 0, una: dardos.una, apunta: (l) => manosReal?.dirRayo(l) ?? null })))),
    actualizar: (dt: number) => dardosVRReal?.actualizar(dt),
    real: () => dardosVRReal,
    contar: () => dardosVRReal?.contar() ?? null,
  };

  // painting in VR (J18b story 4): the stroke being painted, live under the hand (packages/render/src/trazo-vivo.ts; lazy, fetched by the page's pintar-vr.ts
  // only on a VR-capable device). `cadaCuadro` is the page's per-frame reader (after the hands moved); then the live tube uploads what changed.
  let trazoVivoReal: import("./trazo-vivo.ts").TrazoVivo | null = null, trazoVivoCarga: Promise<import("./trazo-vivo.ts").TrazoVivo> | null = null;
  const cuadrosPincel = new Set<(dt: number) => void>();
  const pincelVR = {
    cargar: () => (trazoVivoCarga ??= import("./trazo-vivo.ts").then((m) => (trazoVivoReal = m.crearTrazoVivo({ world })))),
    cadaCuadro(fn: (dt: number) => void): () => void { cuadrosPincel.add(fn); return () => cuadrosPincel.delete(fn); },
    actualizar(dt: number): void { for (const f of cuadrosPincel) { try { f(dt); } catch (e) { console.warn("[pincel]", e); } } trazoVivoReal?.actualizar(); },
    real: () => trazoVivoReal,
    contar: () => trazoVivoReal?.contar() ?? null,
  };

  // beacons (R1) and waypoints (J5): columns of light with a text at a world point (vista/balizas.ts)
  const balizas = crearBalizas({ world, camera, yo: () => selfXZ, nivel: () => entorno.nivel, quieto, opts });
  alMorir = balizas.liberar;
  function updateDecorations(now: number): void {
    balizas.actualizar(now);
    for (const [t, d] of labels) {
      const m = meshOf(t);
      if (!m || now > d.until) { dropLabel(t); continue; }
      d.mesh.position.set(m.position.x, nombres.above(t, m), m.position.z); // over the name and the bubble, if any (J3)
      d.mesh.quaternion.copy(camera.quaternion); // always faces whoever looks
    }
    letreros.actualizar(now);
    numeros.update(now);
    estela.actualizar(now);
    lanzados.actualizar(now); // LAN2: thrown things in flight (nothing runs without one)
    efectos.actualizar(now); // EFX2: the marks (nothing runs without one)
    explosiones.actualizar(now); // EFX4: the explosions (nothing runs without one)
    pompas.update(now);
    aros.update();
    marcasSuelo?.update();
    marcaR?.update();
    hilosR?.update(now);
    ojosIA.update(); // after the avatars moved (the VRM's head follows its capsule)
    orbesIA.update(now); // after the plates are placed: it floats over the name
    burbujas.update(now);
  }

  addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---- H1: things placed in the world (features/objetos): a model by its sha256, loaded once per file and cloned,
  // the nearest first, a few downloads at a time (vista/objetos.ts) ----
  let verOcultos = false; // U10: while building, hidden spheres of sound are drawn
  const fichero = (t: Thing) => `${t.model}.${t.kind && t.kind !== "modelo" ? t.ext ?? "glb" : "glb"}`; // what a slot draws
  /** A thing painted in its `color` (materials cloned once per copy; "" puts the model's own back). */
  function pintar(s: Slot): void {
    const c = s.want.color ?? "", tl = s.want.tela ?? "";
    const tk = tl ? claveTela(tl, s.want.sx, s.want.sy, s.want.sz) : ""; // TEX1: a fabric wins over a colour; a new scale (6 % steps) re-dresses it
    if (!s.loaded || (s.color === c && s.telaClave === tk)) return;
    s.color = c; s.telaClave = tk;
    s.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const propio = (m.userData.propio ??= m.material) as THREE.Material;
      if (tl) { telasV.poner(m, tl, s.group, [s.want.sx, s.want.sy, s.want.sz], tk); return; }
      telasV.quitar(m);
      if (!c) { m.material = propio; return; }
      const nuevo = (Array.isArray(propio) ? propio[0] : propio).clone() as THREE.MeshStandardMaterial;
      if (nuevo.color) nuevo.color.set(c);
      if (m.userData.fundido?.colores) nuevo.vertexColors = false; // N15: its colours live in the vertices; painted, one colour
      if ("map" in nuevo) nuevo.map = null;
      m.material = nuevo;
    });
  }
  // J10: things you carry: in a hand in XR, beside you on a flat screen; back to their place when let go
  const llevados = new Map<string, Llevar>();
  const tmpBox = new THREE.Box3(), tmpV = new THREE.Vector3();
  function soltarLlevado(k: string): void {
    const s = things.get(k);
    llevados.delete(k);
    if (!s) return;
    if (s.group.parent !== world) world.add(s.group);
    placeGroup(s);
  }
  function colocarLlevados(): void {
    let i = 0;
    for (const [k, donde] of llevados) {
      const s = things.get(k);
      if (!s) continue;
      const ancla = donde !== "yo" && renderer.xr.isPresenting ? manos.ancla(donde) : null;
      if (ancla) {
        if (s.group.parent !== ancla) {
          ancla.add(s.group);
          s.group.position.set(0, 0, 0); s.group.rotation.set(0, 0, 0); s.group.scale.set(s.want.sx, s.want.sy, s.want.sz);
          s.group.updateMatrixWorld(true);
          tmpBox.setFromObject(s.group); const lado = Math.max(...tmpBox.getSize(tmpV).toArray()) || 1;
          const anclaEscala = ancla.getWorldScale(tmpV).x || 1;
          s.group.scale.multiplyScalar(Math.min(1, EN_MANO_M / lado) / anclaEscala);
          tmpBox.setFromObject(s.group); tmpBox.getCenter(tmpV); s.group.position.copy(ancla.worldToLocal(tmpV)).negate(); // centred in the hand
        }
        continue;
      }
      // flat screen (or that hand is not here): beside your avatar at hand height, one each side
      if (s.group.parent !== world) { world.add(s.group); s.group.rotation.set(0, 0, 0); s.group.scale.set(s.want.sx * 0.6, s.want.sy * 0.6, s.want.sz * 0.6); }
      if (!selfXZ) continue;
      const lado = i++ % 2 === 0 ? 1 : -1, yaw = cam.yaw();
      s.group.position.set(selfXZ.x + Math.cos(yaw) * 0.55 * lado, (selfXZ.y ?? 0) + 0.9, selfXZ.z - Math.sin(yaw) * 0.55 * lado);
    }
  }
  const assetUrl = opts.assetUrl ?? ((m: string) => `/a/${m}.glb`);
  const getTools = crearHerramientas({ nivel: () => entorno.nivel, reducido: quieto, leer: opts.leer }); // vista/herramientas-modelos.ts
  // a model that does not animate is baked once per file, and drops to one piece far away (vista/horneado.ts)
  const horneado = crearHorneado({ distancia: (s) => (selfXZ ? Math.sqrt(distance2(s)) : 0) });
  // B3: shaders ready before a model shows (precompilar.ts): batches through compileAsync, in parallel where the GPU can
  // C: a model's textures go to the GPU here too, in the same task as its shaders and before it is shown — the first draw
  // of a model then neither uploads nor decodes anything, and the loading screen's «ready» means textured, not just parsed.
  const texturasSubidas = new WeakSet<THREE.Texture>();
  function subirTexturas(raiz: THREE.Object3D): void {
    raiz.traverse((x) => {
      const m = (x as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) for (const v of Object.values(mat)) {
        const t = v as THREE.Texture | null;
        if (!t || !(t as { isTexture?: boolean }).isTexture || texturasSubidas.has(t) || (t as { isVideoTexture?: boolean }).isVideoTexture) continue;
        texturasSubidas.add(t);
        try { renderer.initTexture(t); } catch { /* a texture that cannot be pre-uploaded is uploaded by its first draw, as before */ }
      }
    });
  }
  const precompilar = crearPrecompilador({ compilar: (g) => { subirTexturas(g as unknown as THREE.Object3D); return compilarComoSeDibuja(g as unknown as THREE.Object3D, camaraDeCompilar()); }, grupo: () => new THREE.Group() as never, paralelo: () => paralelo }); // in a headset the frame is stereo: the stereo camera keys it
  /** t_159e18d2: the world's own feature groups (fishing spot, effect elements, the Ancestors' hologram and panels) are not things: nothing prepared their
   * programs, so each piece linked inside the first frame that drew it (the hologram, the water, the rod: 18 late links measured). A group that gained
   * pieces is hidden for the few frames its programs take to link (compileAsync), then shown. */
  const piezasVistas = new WeakSet<THREE.Object3D>();
  let porRepintar = false; // one draw is owed to a group that has just finished linking (a still page would not show it)
  const alEnlazar = (): void => { porRepintar = true; };
  function vigilarGrupo(c: THREE.Object3D): void {
    const nuevas = new Set<THREE.Object3D>();
    c.traverse((x) => { if (!piezasVistas.has(x)) { piezasVistas.add(x); nuevas.add(x); } });
    if (!nuevas.size) return;
    // only the pieces that are new (a dart in flight, a rod's line, the hologram of a hall that just arrived) wait; the rest of the group keeps drawing
    for (const raiz of nuevas) {
      if (raiz.parent && nuevas.has(raiz.parent)) continue;
      const estaba = raiz.visible;
      let listo: Promise<unknown> = Promise.resolve();
      try { // compileAsync projects only visible objects: calentarOcultos shows the piece for the call (and gives it no culling), then puts it back
        subirTexturas(raiz);
        listo = calentarOcultos([raiz as never], ((o: THREE.Object3D) => compilarComoSeDibuja(o, camaraDeCompilar())) as never);
      } catch { /* a lost device: show it anyway */ }
      if (estaba) { raiz.visible = false; raiz.userData.enlazando = true; } // the mark: an owner that sets visible every frame must respect the wait
      const mostrar = () => { delete raiz.userData.enlazando; if (estaba && raiz.parent) { raiz.visible = true; alEnlazar(); } };
      void Promise.race([listo.catch(() => {}), new Promise((ok) => setTimeout(ok, ESPERA_MAX_MS))]).then(mostrar);
    }
  }
  let xrPosible = false; // a headset can present here: its lotes start at INSTANCIAR_DESDE_VR, so those programs are warmed too
  void vrSupported().then((v) => { xrPosible = v; }, () => {});
  const copiasDe = (model: string) => { let n = 0; for (const t of things.values()) if (t.model === model) n++; return n; };
  const sombrasPuestas = () => sun.castShadow && sun.shadow.autoUpdate;
  const things = new Map<string, Slot>();
  let animatingNear = false;
  const RAD = Math.PI / 180;
  const distance2 = (s: Slot) => (selfXZ ? (s.want.x - selfXZ.x) ** 2 + (s.want.z - selfXZ.z) ** 2 : 0);
  /** A video screen of the world as it stands now (web.ts draws a web content over it), or null. */
  function monitorDe(key: string): { pos: THREE.Vector3; giro: THREE.Quaternion; ancho: number; alto: number; enVivo: boolean } | null {
    const s = things.get(key);
    if (!s || s.want.kind !== "video") return null;
    const m = s.medio?.monitor, g = s.group;
    return { pos: g.position, giro: g.quaternion, ancho: (m?.aspecto() ?? 16 / 9) * Math.abs(g.scale.x), alto: Math.abs(g.scale.y), enVivo: !!m?.enVivo() };
  }
  function placeGroup(s: Slot): void {
    const w = s.want;
    s.group.position.set(w.x, w.y, w.z);
    s.group.rotation.set(w.rx * RAD, w.ry * RAD, w.rz * RAD, "YXZ");
    s.group.scale.set(w.sx, w.sy, w.sz);
    if (!s.medio && s.want.kind !== "sonido" && s.want.kind !== "video") s.group.visible = !w.hidden || verOcultos; // D-041: a hidden model is not drawn while playing (medios.ts does it for sound and video)
  }
  // P2 living people and things that turn by themselves, drawn on top of where their state puts them (vista/persona-quieta.ts)
  let vivosCerca = false, girosCerca = false;
  const quieta = crearPersonaQuieta({
    camera, enXR: () => renderer.xr.isPresenting, yo: () => selfXZ, distancia2: distance2, colocar: placeGroup,
    llevado: (k) => llevados.has(k), retenido: (k, w) => editor.retiene(k, w), saltando: (k) => reacciones.has(k),
    quieto, verOcultos: () => verOcultos,
  });
  // N22: the room first, then the nearest; what a model shows, bakes and gives back (vista/objetos.ts)
  const objetos = crearObjetos({
    things, horneado, getTools, assetUrl, lods: opts.lods, precompilar, copiasDe, sombrasPuestas, distancia2: distance2,
    lejosDeMi: (s) => (selfXZ ? Math.sqrt(distance2(s)) : null),
    nivel: () => entorno.nivel, verOcultos: () => verOcultos, xrPosible: () => xrPosible,
    yo: () => selfXZ, enXR: () => renderer.xr.isPresenting, // who is inside a sound's area: the person, not the camera
    quitarTela: (m) => telasV.quitar(m),
    alLiberar: (geos) => instancias.soltar(geos),
    alMostrar: (key, s) => {
      pintar(s);
      if (llevados.has(key) && s.group.parent !== world) { const d = llevados.get(key)!; soltarLlevado(key); llevados.set(key, d); } // re-fit in the hand
    },
  });
  const { esperando: waiting, pumpPronto, soltarCopia } = objetos;
  let mediosSonando = false;
  // Videos drawn on a curve or on a model's mesh (vista/superficie-video.ts, lazy: with the first one that is not flat)
  let superficies: SuperficiesVideo | null = null, superficiesCarga: Promise<SuperficiesVideo> | null = null;
  const traerSuperficies = (): Promise<SuperficiesVideo> => (superficiesCarga ??= import("./vista/superficie-video.ts").then((m) => (superficies = m.crearSuperficiesVideo({
    things, leer: async (model) => (await getTools()).load(assetUrl(model.replace(/\.glb$/, ""))), preparar: (objs, listo) => precompilar.preparar(objs, listo), sombras: sombrasPuestas,
    repintar: (s) => { s.color = undefined; s.telaClave = undefined; pintar(s); }, quitarTela: (m) => telasV.quitar(m),
  }))).catch((e) => { setTimeout(() => { superficiesCarga = null; }, 5000); throw e; }));
  /** True while a video's surface is on its way (frames keep coming until it shows). */
  function mirarSuperficie(k: string, s: Slot): boolean {
    if (superficies) return superficies.mirar(k, s);
    if (!(s.want as Thing & ConSuperficie).superficie) return false;
    if (!superficiesCarga) traerSuperficies().catch((e) => console.warn(`[superficie] did not load: ${(e as Error)?.message ?? e}`));
    return true;
  }
  /** The tier the pictures were last checked against: entering VR makes it B, and a picture loaded bigger than B's size is let go
   * and loaded again at B's (the browser has the file cached for a year), so the headset never holds the desktop-size copies. */
  let nivelImagenes: NivelCalidad = entorno.nivel;
  function ajustarImagenes(): void {
    const nv = entorno.nivel;
    if (nv === nivelImagenes) return;
    nivelImagenes = nv;
    let hay = false;
    for (const [k, s] of things) {
      if (s.want.kind !== "imagen" || !s.loaded || !((s.imgPx ?? 0) > IMAGEN_PX[nv])) continue;
      s.medio?.soltar(); s.medio = undefined; s.group.clear(); s.radio = undefined; s.loaded = false; s.failed = false; waiting.add(k); hay = true;
    }
    if (hay) pumpPronto();
  }
  function updateThings(dt: number): void {
    animatingNear = false; mediosSonando = false; vivosCerca = false; girosCerca = false;
    quieta.mirar();
    ajustarImagenes();
    if (reacciones.size) { // lote 5: a clicked thing hops on top of where its state puts it, and goes back exactly there when it ends
      const t = performance.now();
      for (const [k, t0] of reacciones) {
        const s = things.get(k), x = (t - t0) / REACCION_MS;
        if (!s || x >= 1 || llevados.has(k) || editor.retiene(k, s.want)) { reacciones.delete(k); if (s && !llevados.has(k) && !editor.retiene(k, s.want)) placeGroup(s); continue; }
        const r = reaccionDe(x), w = s.want;
        s.group.position.y = w.y + r.sube * Math.max(0.3, Math.abs(w.sy));
        s.group.scale.set(w.sx * r.ancho, w.sy * r.alto, w.sz * r.ancho);
      }
    }
    const r2 = ANIMATE_WITHIN_M ** 2;
    // S4/S5: de dónde oyes es LO QUE DICE EL OYENTE (audio/oyente.ts): la cámara fuera de XR, la pose real del visor
    // dentro. Antes era la posición DE RED del jugador +1,5 m y sin orientación, y por eso un sonido a tu izquierda
    // sonaba igual que uno a tu derecha. Mientras el módulo del oyente no haya llegado (un par de fotogramas) se usa
    // la cámara a secas, para que un sonido no nazca mudo.
    const op = oyente?.pose();
    const sano = (q: { x: number; y: number; z: number }): boolean => Number.isFinite(q.x + q.y + q.z);
    const oidoOyente = op && op.fuente !== "ninguna" ? { x: op.x, y: op.y, z: op.z } : null;
    // al salir de VR la cámara puede traer NaN un cuadro: sin posición sana no hay oyente (nada de NaN en `volume`)
    const oido: { x: number; y: number; z: number } | null = oidoOyente && sano(oidoOyente) ? oidoOyente : sano(camera.position) ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : null;
    objetos.medios.revisarDirectos();
    for (const [k, s] of things) {
      if (s.nivel && s.loaded && !s.mejorando && debeMejorar(selfXZ ? Math.sqrt(distance2(s)) : null, s.nivel)) { s.mejorando = true; s.nivel = undefined; waiting.add(k); pumpPronto(); } // H13: you came near: load the whole model
      if (s.medio && s.want.kind === "video" && mirarSuperficie(k, s)) mediosSonando = true;
      if (s.medio) { s.medio.actualizar(s.group, oido, { hidden: !!s.want.hidden, volume: s.want.volume ?? 1, reach: s.want.reach ?? "burbuja", radius: s.want.radius ?? 8, ...(s.want.bus ? { bus: s.want.bus } : {}) }); if (s.want.kind === "video" && s.medio.sonando()) mediosSonando = true; }
      if (s.horneado) horneado.actualizarLOD(s); // J14: far baked figures drop to one piece (one draw call)
      // Fetch the prompt while a nearby person is loading, not on the first interaction. A world without one stays lazy.
      if (!marcaP && s.want.vida?.mira && selfXZ && !s.want.hidden && !renderer.xr.isPresenting && distance2(s) <= s.want.vida.mira ** 2) {
        void loadRing().then((r) => r.warmPerson(warmRing)).catch(() => {}); // no per-frame retry if the chunk fails
      }
      if (s.vida && s.loaded && quieta.vivir(k, s, dt, performance.now(), distance2(s), quieta.delante(s))) vivosCerca = true;
      if ((s.want.gira || s.girando) && quieta.girarCuadro(k, s, performance.now(), opts.movimientoReducido?.() ?? false)) girosCerca = true;
      if (!s.mixer) continue;
      if (s.propio) s.propio.paused = quieto(); // V7: a model that moves on its own (a robot's idle) stands still
      if (distance2(s) <= r2) { s.mixer.update(dt); animatingNear = true; }
    }
    superficies?.limpiar();
  }
  // M22: the builder's hands (pick, the point under the pointer, the selection's outline, the lazy gizmo): gizmo.ts.
  // While a thing is held its server echoes only update `want` (editor.retiene), so it never jumps back mid-drag.
  const editor = crearEditor({
    scene, camera, canvas: renderer.domElement,
    *grupos() { for (const [k, s] of things) yield [k, s.group] as [string, THREE.Object3D]; },
    grupo: (k) => things.get(k)?.group,
    reponer: (k) => { const s = things.get(k); if (s) placeGroup(s); },
  });

  // J5 · U22: names that stay over things, and who shows one (vista/rotulos.ts); P4: evidence markers (vista/marcas.ts)
  const letreros = crearRotulos({
    world, camera, renderer, cosa: (k) => things.get(k), nombres,
    compilar: (o) => compilarComoSeDibuja(o, camaraDeCompilar()), mostrarMarcas: () => marcas.mostrar(),
  });
  const marcas = crearMarcas({ world, enlazar: letreros.enlazar });
  ocultosDelMundo = () => [...letreros.ocultos(), ...marcas.ocultos()]; // a light change re-keys the plates asked for already
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  // ---- N12: draw calls for Quest (80). Only while the frame is drawn: (a) what the fog covers completely is not drawn
  // (vista/ahorro-cuadro.ts: the fog stays exactly as the world says), (b) still copies, pinned things, signs, pillars and
  // the far crowd are drawn instanced or merged (vista/lotes.ts). Before and after the frame every object is as it was, so
  // picking, the map, footprints, hands and the gizmo never see any of this.
  const instancias = crearInstancias({
    world, things, hitos, pillarGeo, bodyGeo, otherMat, others, multitud: !!opts.multitud, movil: power.mobile,
    enXR: () => renderer.xr.isPresenting, getTools, assetUrl, enVuelo: () => objetos.enVuelo(),
    enEdicion: () => { const e = editor.estado(); return e.herramienta ? e.seleccionado : null; },
  });
  const ahorro = crearAhorroCuadro({ scene, world, mira: camaraDeCompilar, things, selfMesh, others, instancias, avs, letreros, tele, vigilarGrupo });
  // contact shadows under people and things: one draw call on every tier (contacto.ts)
  const enViaje = new Set<number | "self">();
  const contacto = crearContacto({
    world, camara: camaraDeCompilar, nivel: () => entorno.nivel, things, others, ausente: (k) => enViaje.has(k),
    yo: () => (selfMesh.visible && (renderer.xr.isPresenting ? cuerpoVR : !cam.primeraPersona()) ? selfMesh : null),
    suelo: sueloDeVista(() => cajasM, () => sueloT), asentar: asentarVista, cajas: () => cajasM, terreno: () => sueloT,
    plano: () => ground.visible, sol: sun, luzDir: entorno.luzDir,
  });
  // MIS-200: the Graboso inside XR films a small mirror of the left eye (espejo-xr.ts); the module is fetched at the first
  // recording in XR and `espejoXR` stays null (one null check per frame) in every other session
  let espejoXR: import("./espejo-xr.ts").EspejoXR | null = null, espejoCarga: Promise<import("./espejo-xr.ts").EspejoXR> | null = null;
  const espejoGrabar = {
    /** The 2D canvas that mirrors one eye while the XR session lasts; the recorder films it instead of the main canvas. */
    async encender(): Promise<HTMLCanvasElement> {
      espejoCarga ??= import("./espejo-xr.ts").then((m) => (espejoXR = m.crearEspejoXR({ renderer, scene, backend })));
      return (await espejoCarga).encender();
    },
    apagar(): void { espejoXR?.apagar(); },
    escritos(): number { return espejoXR?.escritos() ?? 0; },
    lienzo(): HTMLCanvasElement | null { return espejoXR?.lienzo() ?? null; },
  };
  // MIS-222: one photo of the headset's view (foto-xr.ts), drawn right after an XR frame; fetched at the first photo in XR
  let fotoXR: import("./foto-xr.ts").FotoXR | null = null, fotoCarga: Promise<import("./foto-xr.ts").FotoXR> | null = null;
  const fotoVR = {
    /** A canvas with what the headset sees now (no VR furniture: the watch, the menu, the notices and everything the VR rig holds — help card, «Salir», dialogue, vignette, hands), or a rejection when no XR frame came. Only inside an XR session. */
    async sacar(): Promise<HTMLCanvasElement> {
      if (!renderer.xr.isPresenting) throw new Error("no estás dentro de VR");
      fotoCarga ??= import("./foto-xr.ts").then((m) => (fotoXR = m.crearFotoXR({ renderer, scene, backend, ocultar: () => [vr.reloj.malla, vr.menu.malla, vr.aviso.malla, ...vr.rig.children] })));
      return (await fotoCarga).sacar();
    },
  };
  // H12b: bloom + AO through a RenderPipeline, only on level A and only when asked. posproceso.ts (and the node modules it needs) is fetched when
  // the first effect is switched on: nothing of it is in the start bundle, and a phone or a headset never asks (the tier clamps the wish to off).
  let pp: Posproceso | null = null, ppCarga: Promise<Posproceso> | null = null, ppVivo = false;
  const puertaPP = crearPuerta(), alApagarPP: (() => void)[] = [];
  const ppEstado = { apagadoPorCoste: 0, ultimaMediaMs: 0, error: "" };
  async function sincronizarPP(): Promise<void> {
    const e = entorno.efectosActual, quiere = (e.bloom || e.ao) && !renderer.xr.isPresenting;
    if (!quiere) { ppVivo = false; pp?.soltar(); return; }
    try {
      ppCarga ??= import("./posproceso.ts").then((m) => m.crearPosproceso({ renderer, scene, camera }));
      const m = await ppCarga;
      const ahora = entorno.efectosActual;
      if (!(ahora.bloom || ahora.ao)) return; // switched off while the chunks came
      await m.construir(ahora);
      pp = m; puertaPP.reiniciar(); power.paron(3); ppVivo = true; ppEstado.error = "";
    } catch (err) { ppVivo = false; ppEstado.error = String((err as Error)?.message ?? err); console.warn("posproceso:", ppEstado.error); pp?.soltar(); } // no effect rather than no picture
  }
  entorno.alCambiarEfectos(() => { void sincronizarPP(); });
  const posproceso = {
    /** The extra passes are drawing now. */
    get activo(): boolean { return ppVivo; },
    /** Per drawn frame, from the page: `dtMs` since the last draw and whether something moves. The cost gate switches the effects off if the machine cannot hold the target. */
    vigilar(dtMs: number, activo: boolean): void {
      if (!ppVivo || !activo || dtMs > 250) return;
      const tope = Math.max(TOPE_MS, (1.25 * 1000) / power.targetFps(true));
      if (puertaPP.alDibujar(dtMs, tope) === "apagar") {
        ppEstado.apagadoPorCoste++; ppEstado.ultimaMediaMs = Math.round(puertaPP.media() * 10) / 10;
        entorno.efectos({ bloom: false, ao: false }); // the soft shadows stay: they cost no pass
        for (const f of alApagarPP) f();
      }
    },
    /** Tell me when the cost gate switched the passes off by itself (the settings menu then shows them off). */
    alApagar(f: () => void): void { alApagarPP.push(f); },
    estado: () => ({ activo: ppVivo, construido: pp ? { ...pp.construido } : null, ...ppEstado, mediaMs: Math.round(puertaPP.media() * 10) / 10, muestras: puertaPP.muestras() }),
    /** Force a build now and resolve when it is drawing (checks). */
    listo: async (): Promise<boolean> => { await sincronizarPP(); return ppVivo; },
  };
  // MIS-200 t_ee19c84b: the draw-call census (medidor-vivo.ts). Walked once, right after the frame is drawn and while the frame's
  // hidden things are still hidden (so lotes show, their copies do not: the scene as the GPU got it), and only when asked.
  let censoUltimo: Censo | null = null;
  type Toma = { censo: Censo; llamadas: number; triangulos: number; xr: boolean };
  function tomarCenso(): Toma | null {
    const xr = renderer.xr.isPresenting;
    const union = xr ? (renderer.xr.getCamera() as THREE.ArrayCamera) : null;
    const camaras = union ? (union.cameras ?? []) : [camera];
    if (!camaras.length) return null;
    const { drawCalls, triangles } = interior(renderer).info.render;
    censoUltimo = censoMod!.censoDeEscena(scene, camaras, union ?? undefined); censoUltimo.resto = drawCalls - censoUltimo.llamadas;
    return { censo: censoUltimo, llamadas: drawCalls, triangulos: triangles, xr };
  }
  // the walker comes after the first frame, never with the page (diferidos-vista.ts)
  let censoMod: typeof import("./medidor-vivo.ts") | null = null;
  const peticionCenso = censoDiferido(async () => (censoMod = await import("./medidor-vivo.ts")).crearPeticionCenso(tomarCenso));
  let camarasMundo: ReturnType<typeof import("./camaras-mundo.ts").crearCamarasMundo> | undefined, epocaCamara = 0;
  function camaraMundo(datos: string) {
    if (!datos) { epocaCamara++; camarasMundo?.soltar(); camarasMundo = undefined; return; }
    const epoca = epocaCamara;
    void import("./camaras-mundo.ts").then(m => {
      if (epoca !== epocaCamara) return;
      (camarasMundo ??= m.crearCamarasMundo(renderer, scene, world, power.mobile, camaraDeCompilar)).agregar(datos);
    }).catch(() => console.warn("[camera] invalid or unavailable world camera"));
  }
  function dibujarCuadro(): void {
    // t_159e18d2: the entry veil (see calentarEntrada): the headset keeps getting frames while the world's programs link
    if (velo && renderer.xr.isPresenting) { if (!velo.lanzado) iniciarVelo(velo); renderer.render(escenaVelo, camera); return; }
    if (pausaLuz > 0 && compiles.estado().cargaLista) return; // a new light set is linking (luzCambiada): the screen keeps its last picture
    enViaje.clear(); tele.paraCada((k, _sx, _sy, visible) => { if (!visible) enViaje.add(k); });
    contacto.actualizar(); // before ahorro hides the copies it draws instanced
    ahorro.antes();
    porRepintar = false;
    camarasMundo?.cuadro(entorno.nivel);
    try { if (ppVivo && pp && !renderer.xr.isPresenting) pp.dibujar(); else renderer.render(scene, camera); peticionCenso.trasCuadro(); if (espejoXR?.activo()) espejoXR.cuadro(performance.now()); if (fotoXR?.pendiente()) fotoXR.cuadro(); } finally { ahorro.despues(); }
  }

  // B4: three's own count of live shader programs (WebGPURenderer info.memory.programs); it only grows when one is made
  const programasVivos = (): number => interior(renderer).info.memory.programs ?? 0;
  let programasVistos = programasVivos();
  // t_8217ffea (N1, N2): in VR your hands wear your avatar's skin and your own body is drawn under your head (settings controles.pielManosVR / cuerpoVR)
  let cuerpoVR = true, pielManosVR = true;
  function cuerpoEnVR(): void {
    manosReal?.piel(pielManosVR ? avs.colorPiel("yo") : null);
    if (!cuerpoVR) return;
    camera.updateWorldMatrix(true, false);
    const e = camera.matrixWorld.elements;
    avs.colocarVR({ x: e[12], y: e[13], z: e[14], fx: -e[8], fy: -e[9], fz: -e[10], ux: e[4], uy: e[5], uz: e[6] }, performance.now());
  }
  // mov114: rings on water and glowing paths, behind the world's switch (reactivo-cargador.ts)
  const reactivo = crearReactivoPerezoso({ padre: world, warm: warmRing, activo: () => reactivoOn, nivel: () => entorno.nivel, quieto, yo: () => selfXZ, sim: opts.avatares?.agua, naturaleza, elementos, caminos });
  /** Move the camera (N1), then draw. */
  function dibujar(dtSeconds: number): void {
    updateDecorations(performance.now());
    updateThings(dtSeconds);
    selfMat.visible = renderer.xr.isPresenting || !cam.primeraPersona(); // N1: in first person your body is not drawn
    editor.frame();
    const dtPropioS = dtPropio(dtSeconds, quieto()); // V7: with «reduce motion» the scene's own clocks (wind, water, fire, sparks, fauna) stand still
    entorno.actualizar(); naturaleza.actualizar(dtPropioS); espacioBase.actualizar(dtSeconds); elementos.actualizar(dtPropioS); tele.actualizar(dtSeconds); caminos.actualizar(dtSeconds); reactivo.actualizar(dtSeconds); graboso3d?.actualizar(dtSeconds); ancestros.actualizar(dtSeconds, selfXZ); formas.actualizar();
    if (renderer.xr.isPresenting) { cam.planoVR(); ar.update(dtSeconds); vr.update(sueloVR(selfXZ), dtSeconds); cuerpoEnVR(); pesca.actualizar(dtSeconds, quieto()); dardosVR.actualizar(dtSeconds); pincelVR.actualizar(dtSeconds); canastas?.actualizar(dtSeconds); colocarLlevados(); puestos.actualizar(); web.actualizar(); oyente?.actualizar(); dibujarCuadro(); return; } // S5: tras vr.update, el oyente lee la pose de la cabeza de este cuadro // N4: after the hands moved, so a held rod does not trail a frame
    pesca.actualizar(dtSeconds, quieto()); dardos.actualizar(dtSeconds); canastas?.actualizar(dtSeconds); figuras.actualizar(dtSeconds); dados3d.actualizar(dtSeconds);
    if (selfXZ) { feet.x = selfXZ.x; feet.y = selfXZ.y ?? 0; feet.z = selfXZ.z; } // N1b: the height too (jumps, floors)
    cam.agachar(avs.bajada("yo")); // the pivot follows your head down (crouch, crawl)
    cam.update(dtSeconds, selfXZ ? feet : null);
    efectos.aplicarCamara(performance.now()); // EFX2: the view shake, on top of the pose just placed (the next frame places it again from scratch)
    oyente?.actualizar(); // S5: right after the camera moved — the listener is where you hear from, nothing else
    colocarLlevados();
    puestos.actualizar(); // N18: after the avatars moved (sync), so a lantern does not trail its hand
    dibujarCuadro();
    web.actualizar(); // N17: after the frame, so the iframes follow the camera this frame drew from
  }

  return {
    backend,
    power,
    renderer,
    /** The world's camera (checks project points through it). */
    camera,
    /** The scene itself (tools/medir-recorrido.mjs walks it to time the per-frame matrix update). */
    scene,
    /** T1: the graphics chip as the browser names it ("" when it hides it). Read once at start (B3), then remembered. */
    gpu(): Promise<string> { return gpuNombre; },
    /**
     * E2 (quality ladder): the image size inside an XR session. `cuadro` once per drawn XR frame; it asks the headset for a
     * smaller viewport only when frames arrive late and the pixels are what is slow (regulador-xr.ts). Costs nothing while
     * the scale is 1. `activo = false` holds full size (QA).
     */
    reguladorXR: {
      cuadro(dtMs: number, cpuMs: number): void {
        const ses = renderer.xr.getSession() as unknown as { frameRate?: number; visibilityState?: string } | null;
        if (!renderer.xr.isPresenting || !ses) return;
        if (ses !== regXRSesion) { regXRSesion = ses; regXR.reiniciar(); regXRPedida = 1; }
        const e = regXRActivo ? regXR.cuadro(dtMs, cpuMs, ses.frameRate ?? 72, (ses.visibilityState ?? "visible") === "visible") : 1;
        regXRDesdeMs += dtMs;
        if (e === regXRPedida && (e === 1 || regXRDesdeMs < 2000)) return; // re-asked every 2 s while under 1: a new set of views starts at full size
        if (pedirEscala(renderer.xr.getFrame?.() as unknown as CuadroXRLike, renderer.xr.getReferenceSpace?.(), e)) regXRPedida = e;
        regXRDesdeMs = 0;
      },
      get activo() { return regXRActivo; },
      set activo(v: boolean) { regXRActivo = v; },
      get escala() { return renderer.xr.isPresenting ? regXRPedida : 1; },
      get stats() { return { ...regXR.stats, pedida: regXRPedida, activo: regXRActivo }; },
    },
    /** T1: refresh rate of the XR session (Hz); 0 outside XR or when the browser does not say. */
    xrHz(): number {
      const s = renderer.xr.getSession() as unknown as { frameRate?: number } | null;
      return renderer.xr.isPresenting && s?.frameRate ? s.frameRate : 0;
    },
    ar,
    alEntrarAR(fn: () => Promise<boolean>) { entradaAR = fn; },
    arSupported,
    /** Change between the flat page, AR and VR without a gesture: `cambiar("vr" | "ar" | "plano")`; `pendiente`/`reanudar()` when the browser asks for a click. */
    xr,
    vr,
    vrSupported,
    /** H4 + H12: the environment (aplicar, estado, calidad, capacidades) — packages/render/src/entorno.ts. */
    entorno,
    /** Glowing paths on the floor (estado) — packages/render/src/caminos.ts; builds nothing until the world's entorno.json has `caminos`. */
    caminos,
    /** H12b: bloom + AO passes (activo, vigilar, alApagar, estado) — packages/render/src/posproceso.ts, loaded the first time an effect is switched on, level A only. */
    posproceso,
    /** N4: the world's low-poly nature (aplicar, estadisticas, terreno) — packages/render/src/naturaleza/naturaleza.ts; builds nothing until a world asks. */
    naturaleza,
    /** H2: the espacio base (aplicar, estadisticas, alturaEn) — packages/render/src/espacio-base/espacio-base.ts; builds nothing until a world asks. */
    espacioBase,
    /** H4/H8: water, fire, smoke and dust (poner, contar) — packages/render/src/elementos.ts, loaded with the first one. */
    elementos,
    /** N16: the light of a trip (lanzar, estado) — packages/render/src/teletransporte.ts; the body hides meanwhile. */
    teletransporte: { lanzar: tele.lanzar, estado: tele.estado, precargar: tele.precargar, reiniciarPicos: tele.reiniciarPicos },
    /** pesca v1: fishing spots, floats and my own phase (sitios, flotadores, estado, contar) — packages/render/src/piezas/pesca/pesca.ts, loaded with the first spot. */
    pesca,
    /** lote 8 (mesa): the 3D dice of the rolls heard at a tower (tirar, contar) — packages/render/src/piezas/dados/dados-vista.ts, loaded with the first roll. */
    dados: dados3d,
    /** dardos v1: boards near you and their darts (sitios, clavados, linea, contar; `cargar()` fetches the boards now) — dardos-vista.ts → dardos.ts. */
    dardos,
    /** Standing figures (view.figura): `poner(key, {url, x, y, z, ry, alto} | null, listo?)` → true when drawn, `golpe(key)`, `contar()` and `dibujadaDe(key)` for checks — figuras-vista.ts → figuras.ts. */
    figuras,
    /** The hoops in the world (canasta.ts, fetched with the first one). */
    async canasta3D() {
      const m = await import("./piezas/canasta/canasta.ts");
      return (canastas ??= m.crearCanastas3D({ world }));
    },
    /** dardos in VR: load the 3D side (`cargar()`), then enMano / volar / soltar / posicion / local / aMundo / cadaCuadro; `contar()` for checks. */
    dardosVR,
    /** painting in VR (J18b): load the live tube (`cargar()`), then marcar / empezar / anadir / seguir / terminar / cancelar / apagar; `cadaCuadro(fn)` is the page's per-frame reader; `contar()` for checks. */
    pincelVR,
    /** N17: web screens — a panel everywhere, the live page in CSS3D near you on PC/phone, «Abrir fuera de VR» in VR (web.ts). */
    web,
    /** ancestros v1: the Salón de los Ancestros (muros, hologramas, paneles, dice, contar) — packages/render/src/ancestros.ts. */
    ancestros,
    /** PES2: fishing on your real floor in AR (pesca-ar.ts, lazy: loads only when someone enters it); null if the session could not start. */
    async pescaAR(o: import("./piezas/pesca/pesca-ar.ts").OpcionesPescaAR): Promise<import("./piezas/pesca/pesca-ar.ts").PescaAR | null> {
      const { crearPescaAR } = await import("./piezas/pesca/pesca-ar.ts");
      const j = crearPescaAR(o);
      return (await ar.jugar(j)) ? j : null;
    },
    /** dardos v1 in AR: enter immersive-ar with a real-size board for your wall (dardos.ts crearDianaAR); null if the
     * session could not start. Press/hold/release throws: `alLanzar` gets aim (board radii) and strength. */
    async dardosAR(o: { alLanzar: (x: number, y: number, fuerza: number) => void; alColocar?: (pared: boolean) => void; zona?: number; tiro?: (g: GestoAR) => TiroAR; idioma?: () => string; alPie?: () => void; alBoton?: (abajo: boolean) => void; alGuia?: (paso: number, saltada?: boolean) => void; guiaVista?: () => boolean; envolver?: (j: DianaAR) => DianaAR }): Promise<DianaAR | null> {
      const { crearDianaAR } = await import("./piezas/dardos/dardos.ts"); // lazy: the same chunk as the plaza boards
      const j = (o.envolver ?? ((x: DianaAR) => x))(crearDianaAR(o)); // AR-D3: the duel wraps the wall board (dardos-duelo-ar.ts)
      return (await ar.jugar(j)) ? j : null;
    },
    /** M18b: the Graboso over your shoulder (mostrar, grabando, visible) — packages/render/src/graboso.ts, loaded when first invoked. */
    graboso,
    /** MIS-200: the XR mirror the Graboso records inside a headset session (espejo-xr.ts; off until switched on). */
    espejoGrabar,
    /** MIS-222: one photo of what the headset sees (foto-xr.ts); the page frames and saves it (apps/plaza/foto.ts). */
    fotoVR,
    /** Place everyone for this frame (J2: at their height). */
    sync(self: { x: number; z: number; y?: number; speed?: number } | null, list: Placed[]): void {
      selfXZ = self;
      const trackSteps = reactivoOn && !!self && entorno.nivel !== "D" && !quieto();
      const moved = gente.colocar(self, list, trackSteps);
      if (trackSteps) reactivo.sync(list, moved);
      const now = performance.now();
      for (const [t, until] of bounces) {
        const m = meshOf(t);
        if (!m || now > until) bounces.delete(t);
        else m.position.y += Math.abs(Math.sin(now / 90)) * 0.35;
      }
      gente.vestir(!!self, now, this);
    },
    /** U13: who you hear right now, 0..1 (apps/plaza/voz.ts; never your own id, voz.ts never hears you). Drives
     * that avatar's "aa" mouth shape, kept aside at load (J1's avatares-vrm.ts `bocaDe`) just for this. */
    voz(id: number, nivel: number): void { avs.nivelVoz(id, nivel); },
    /** A short text over an avatar (`"self"` = your own) for `ms` milliseconds. Replaces the previous one, except that a `suave` label
     * (the «speaking» tag) leaves a live non-soft one in place. */
    label(t: Target, text: string, ms: number, suave = false): void {
      // a soft label (who is speaking) never takes the place of a live one: a wave's «¡Hola!» stays up while its owner talks
      if (!reemplaza(labels.get(t), suave, performance.now())) return;
      dropLabel(t);
      const { lienzo: c, textura } = crearLienzo(256, 64);
      const g = c.getContext("2d")!;
      fondoGafas(g, 256, 64);
      g.fillStyle = PANEL.texto; g.textAlign = "center"; g.textBaseline = "middle";
      const corto = text.length > 18 ? text.slice(0, 17) + "…" : text;
      let tam = 34;                                    // shrink to fit the 256 px chip: «≈ Desestabilizado» used to be cut at both ends
      g.font = letra(700, tam);
      while (tam > 16 && g.measureText(corto).width > 244) { tam -= 2; g.font = letra(700, tam); }
      g.fillText(ajustar(g, corto, 244), 128, 32);
      const mesh = new THREE.Mesh(labelGeo, new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false }));
      mesh.renderOrder = 10;
      world.add(mesh);
      labels.set(t, { mesh, until: performance.now() + ms, suave, texto: text });
    },
    /** EFX2: the effects any feature may ask for — a hit mark at a world point and a view shake in four sizes (docs/extender/efectos.md). */
    efectos: { precargar: efectos.precargar, sacudir: efectos.sacudir, marcaGolpe: efectos.marcaGolpe, explosion: (p: { x: number; y: number; z: number }, sitio?: SitioExplosion, tamano?: number): void => explosiones.pedir(p, sitio, tamano) },
    /** EFX2: during a hit pause the picture stays held, but a mark alive keeps animating: redraw the held scene with only the marks moved.
     * Returns false when there is nothing to animate (the page then skips the draw as before). */
    dibujarMarcas(): boolean {
      const ahora = performance.now();
      const a = efectos.actualizar(ahora), b = explosiones.actualizar(ahora);   // EFX4: the explosions move too
      if (!a && !b) return false;
      dibujarCuadro();
      return true;
    },
    marcaSuelo(key: string, p: MarcaSuelo | null): void {
      if (p && "lado" in p) marcasSuelo ??= createMarcasSuelo(world, () => puedeDestellar(quieto(), opts.destellos));
      marcasSuelo?.poner(key, p);
    },
    /** A blow's number rising from a point of the world (floating combat text, numeros.ts); `quieto` = «reduce motion»: it only fades. */
    numero(p: Numero): void { numeros.poner(p, performance.now()); },
    /** sim 10: a dash's trail between two points of the world (a few fading after-images, gone in under half a second). */
    estela(e: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; quieto?: boolean; retrasoMs?: number }): void { estela.poner(e, performance.now() + (e.retrasoMs ?? 0)); },
    /** LAN2: a thing somebody threw, drawn flying its arc from `(x0,y0,z0)` to where the server says it lands (at most 0.6 s; `retrasoMs` = the throwing clip's wind-up). Nothing with «reduce motion» or in a headset. */
    lanzado(e: Tiro): void { if (quieto() || renderer.xr.isPresenting) return; lanzados.poner(e, performance.now()); },
    /** Make an avatar hop for `ms` milliseconds. */
    bounce(t: Target, ms: number): void { bounces.set(t, performance.now() + ms); },
    /** A column of light with a text at a world point for `ms` milliseconds. */
    beacon: balizas.beacon,
    /** MIS-229: «menos movimiento» — the beams stand on one still pose (no motes rising, no breathing, no swell). */
    rayoQuieto: balizas.rayoQuieto,
    /** MIS-229: every beam alive swells once, softly (a mission completed). Nothing while «menos movimiento» is on or on tier D. */
    rayoDestello: balizas.rayoDestello,
    /** MIS-229 (for checks): each live beam's look, its swell and closeness, how many motes it draws. */
    rayos: balizas.rayos,
    /** Beacons alive right now (for checks). */
    beaconCount: balizas.beaconCount,
    /** colocar: a ring on the ground at (x, z) where an activity would go (green = it fits, red = it does not), or `null` to take it away. */
    marcaColocar(p: { x: number; z: number; ok: boolean } | null): void {
      if (!p) { if (marcaColocar) marcaColocar.visible = false; return; }
      if (!marcaColocar) {
        marcaColocar = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x44dd88, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
        marcaColocar.name = "marca-colocar"; marcaColocar.renderOrder = 12; world.add(marcaColocar);
      }
      marcaColocar.visible = true; marcaColocar.position.set(p.x, 0.05, p.z);
      (marcaColocar.material as THREE.MeshBasicMaterial).color.setHex(p.ok ? 0x44dd88 : 0xdd4444);
    },
    /** H9: the point of the ground (y = 0) under a point of the screen (CSS pixels, like a drop's clientX/Y), or null
     * when that ray never meets the ground (the sky) or meets it too far away. */
    sueloBajo(clientX: number, clientY: number): { x: number; z: number } | null {
      const r = renderer.domElement.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
      const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      return p && p.distanceTo(camera.position) <= 150 ? { x: p.x, z: p.z } : null;
    },
    /** a flat black-and-white shape made by code (clock, cube, slab, zone floor) at (x, z), or `null` to take it away; the same description is only kept. */
    forma(key: string, f: FormaPlana | null): void { formas.poner(key, f); },
    moverForma(key: string, x: number, z: number, rumbo: number): void { formas.mover(key, x, z, rumbo); },
    /** The shapes alive right now (for checks): how many and their keys. */
    formas: { cuantas: () => formas.cuantas(), claves: () => formas.claves(), donde: (k: string) => formas.donde(k) },
    /** J5: a name that stays over a thing (`key` as in place), or `null` to take it away. U14 (4): `sub` = a smaller
     * second line (a person's trade), `mark` = «!» or «✓» above the name. The plate's bottom edge stays where a plain
     * name's was (just over the head): a trade or a mark grow it upwards. Same text and mark = only moved. */
    tag: letreros.tag,
    /** P4: an evidence marker (yellow plate, black number 1–16) over a thing, for this page alone; `null` takes it away. A new
     * number swaps the plate; the same number is only moved. */
    marcador: marcas.marcador,
    /** P4: markers alive right now, by key → their number (for checks). */
    marcadores: marcas.marcadores,
    /** J5: names over things alive right now (for checks). */
    tagCount: letreros.tagCount,
    /** For checks: the flat plates the last frame stacked — key, level (-1 = hidden to declutter), and its rectangle on the screen (NDC: x0..x1, y0..y0+h). */
    placas: letreros.placas,
    /** U14 (4): label canvases drawn since the page started (for checks: it must not grow while nothing changes). */
    tagDraws: letreros.tagDraws,
    /** J4: the key of the placed thing (or of the thing whose name it is) under a screen point, nearest first; null if none. */
    pickThing(clientX: number, clientY: number): string | null {
      const r = renderer.domElement.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      for (const hit of ray.intersectObjects([...[...things.values()].map((s) => s.group), ...[...letreros.tags.values()].map((r) => r.s), ...world.children.filter((c) => c.userData.pulsable === true)], true)) {
        for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
          if (o.name.startsWith("objeto:")) return o.name.slice(7);
          if (o.userData.pulsable === true) return o.name.slice(6); // a flat shape of a mirrored thing ("forma:espejo:salud/panel" → "espejo:salud/panel"): a click opens its card
          if (o.name.startsWith("nombre:")) return o.name.slice(7);
        }
      }
      return null;
    },
    /** ux2-gente: the person under a screen point, where their head is on screen, and (11-11) where any point of the world is (vista/personas.ts). */
    pickPerson: gente.pickPerson,
    personaEnPantalla: gente.personaEnPantalla,
    puntoEnPantalla: gente.puntoEnPantalla,
    /** J5: a waypoint: a beacon that stays until `dropWaypoint(id)` and never keeps the page drawing. Returns its id. */
    waypoint: balizas.waypoint,
    dropWaypoint: balizas.dropWaypoint,
    /** J5: the zone seen from above (the big map's picture), the footprints of what stands in it (the minimap's
     * landmarks) and a number that changes when they do. Cost and the two ways (gpu, huellas): cenital.ts.
     * U14: the picture is cut where the world's environment says (`mapa.corte`, `mapaCorte()`) unless `corte` is given. */
    cenital: async (o?: { px?: number; incluir?: { x: number; z: number }; modo?: "gpu" | "huellas"; corte?: number }) => (await cenital.traer()).generar({ ...o, corte: o?.corte ?? entorno.corte() }),
    huellas: cenital.huellas,
    cenitalVersion: cenital.version,
    mapaCorte: () => entorno.corte(),
    /** H1: put a thing in the world, move it, change its model, or take it away (`null`). */
    camaraMundo,
    place(key: string, t: Thing | null): void {
      const s = things.get(key);
      if (!t) { if (s) { objetos.medios.retirarSalida(s); s.mixer?.stopAllAction(); s.medio?.soltar(); soltarCopia(s); s.group.parent?.remove(s.group); things.delete(key); waiting.delete(key); llevados.delete(key); objetos.revisar(); } return; }
      if (!s) {
        const group = new THREE.Group(); group.name = `objeto:${key}`; world.add(group);
        const ns: Slot = { group, want: t, model: fichero(t), loaded: false, failed: false };
        if (t.vida) ns.vida = nuevaVida(t);
        things.set(key, ns); placeGroup(ns); waiting.add(key); pumpPronto(); return;
      }
      const antes = s.want; s.want = t; if (!editor.retiene(key, t) && !llevados.has(key)) placeGroup(s);
      quieta.vivirPlace(s, antes, t);
      pintar(s);
      if (s.model !== fichero(t) && objetos.medios.queueReplacement(s, antes, fichero(t))) {
        waiting.add(key); pumpPronto(); objetos.revisar(); return;
      }
      if (objetos.medios.actualizarSalida(s, antes) || s.model !== fichero(t) || (s.horneado && t.animate)) { s.mixer?.stopAllAction(); s.mixer = undefined; soltarCopia(s); s.medio?.soltar(); s.medio = undefined; s.group.clear(); s.partes = undefined; s.radio = undefined; s.horneado = false; s.piezaCerca = undefined; s.piezaLejos = undefined; s.lod = undefined; if (s.vida) s.vida.clip = false; s.preparando = undefined; s.nivel = undefined; s.mejorando = false; s.sinNivel = false; s.model = fichero(t); s.loaded = false; s.failed = false; waiting.add(key); pumpPronto(); objetos.revisar(); } // a baked copy cannot move: load it whole
      else if (!t.animate && s.mixer && !s.vida?.clip) { s.mixer.stopAllAction(); s.mixer = undefined; }
    },
    /** Lote 5: the little hop of a clicked thing (reaccion.ts) for each key given; the keys not placed are ignored. Local: nothing is sent. */
    reaccionar(keys: readonly string[]): number { const t = performance.now(); let n = 0; for (const k of keys) if (things.has(k) && !k.startsWith("~")) { reacciones.set(k, t); n++; } return n; },
    /** U-mandos: a video's own, per-person pause/stop/volume (medios.ts `ControlVideo`), or `null` when `key` is not
     * a loaded video. Never touches the shared clock: it only changes what THIS person sees and hears. */
    controlVideo(key: string): ControlVideo | null { return things.get(key)?.medio?.controlVideo ?? null; },
    /** The meshes of a placed model that can show a video, and how a video's own surface is doing (null = flat): for the page's editor. */
    superficieVideo: {
      mallas: (key: string): Promise<string[]> => traerSuperficies().then((v) => v.mallas(key)),
      estado: (key: string): EstadoSuperficie | null => superficies?.estado(key) ?? null,
    },
    /** Keep an existing screen selectable while its next file loads. */
    pantallas(): { key: string; x: number; y: number; z: number }[] {
      const r: { key: string; x: number; y: number; z: number }[] = [];
      for (const [k, s] of things) if (s.want.kind === "video" && s.medio?.enVivo) r.push({ key: k, x: s.want.x, y: s.want.y, z: s.want.z });
      return r;
    },
    /** «Watch full screen»: the video screens that show something right now (a share, or a file that is playing), where they stand. */
    pantallasMostrando(): { key: string; x: number; y: number; z: number }[] {
      const r: { key: string; x: number; y: number; z: number }[] = [];
      for (const [k, s] of things) if (s.want.kind === "video" && s.loaded && s.medio?.fuente?.()) r.push({ key: k, x: s.want.x, y: s.want.y, z: s.want.z });
      return r;
    },
    // Native file aspect, even when paused or mapped onto a curved surface.
    aspectoPantalla(key: string): number | undefined { const s = things.get(key); return s?.loaded ? s.medio?.monitor?.aspecto() : undefined; },
    /** «Watch full screen»: the <video> a screen draws from now (its live share, else its file) and whether it is a live share; null when it shows nothing. */
    pantallaFuente(key: string): { video: HTMLVideoElement; enVivo: boolean } | null { return things.get(key)?.medio?.fuente?.() ?? null; },
    /** Linked screens accept a local stream while loading. Unlinked screens must already be loaded. */
    pantallaEnVivo: objetos.medios.pantallaEnVivo,
    /** Replace the authorized outputs of a local stream among already placed screens, including queued ones. */
    fuenteEnVivo: objetos.medios.fuenteEnVivo,
    revocarFuente: objetos.medios.revocarFuente,
    /**
     * C: the world within view, for the loading screen: how many pieces stand within view distance (the room and what is near, as
     * carga-orden.ts ranks them: what proximity loading defers is not counted), and how many of those are ready — the model
     * downloaded, its textures uploaded and its shaders compiled (`loaded` is set only after precompilar), or failed (it will not
     * come). Hidden things and sounds are not drawn, so they are not waited for. Avatars (their VRM and first clips) count too.
     */
    cargaMundo(): { total: number; listas: number; fallidas: number; avatares: { total: number; listos: number } } {
      const { total, listas, fallidas } = contarPiezas((function* () { for (const [k, s] of things) yield { key: k, kind: s.want.kind, hidden: s.want.hidden, sala: s.want.sala, distancia2: distance2(s), loaded: s.loaded, failed: s.failed }; })(), verOcultos);
      const a = avs.cargas();
      return { total: total + a.pedidas, listas: listas + (a.pedidas - a.pendientes), fallidas, avatares: { total: a.pedidas, listos: a.pedidas - a.pendientes } };
    },
    /** H12c: switch the pre-linking of an environment change off/on (checks and the bench: measure the hitch it removes). */
    precompilarEntorno(si: boolean): void { vigilanteClaves.activar(si); },
    /** The loading screen came down: from here a pipeline linked by a draw counts as late. */
    cargaOculta(): void { compiles.cargaLista(); },
    /** Zero the late counters (a check starts a walk). */
    reiniciarCompiles(): void { compiles.reiniciarTardias(); },
    /** J10: carry a placed thing (`key` as in place): in a hand in XR, beside you on a flat screen; `null` puts it back. */
    llevar(key: string, donde: Llevar | null): void {
      if (!donde) { if (llevados.has(key)) soltarLlevado(key); return; }
      if (llevados.get(key) === donde) return;
      if (llevados.has(key)) soltarLlevado(key);
      llevados.set(key, donde);
    },
    /** N18: put one of a person's goods (a model by its sha256) in their right hand or on their head, for everyone who
     * sees them (`"self"` = you); `null` takes it off. features/bienes decides who wears what (view.lleva). */
    /** jetpack v2: the flying pose on this person's avatar (`null` = the normal clips); the pack on the back tilts with it. */
    postura(t: Target, p: "vuelo" | null): void { avs.postura(t === "self" ? "yo" : t, p); },
    /** ANI1: lie this person on the floor (the server says they are down: features/derribado) for as long as it lasts; `false` stands them up. */
    derribado(t: Target, si: boolean): void { avs.derribado(t === "self" ? "yo" : t, si); },
    vestir(t: Target, p: { model: string; donde: "mano" | "cabeza" | "espalda"; nombre?: string } | null, ranura?: "arma" | "izquierda"): void { puestos.poner(t, p, ranura); },
    /** N18: a model (sha256) turning in its own small canvas — the sheet's «ver en 3D». Close it when it goes away. */
    vitrina(canvas: HTMLCanvasElement, model: string) { return crearVitrina(canvas, async () => (await getTools()).load(assetUrl(model)).then((g) => g.scene as THREE.Object3D), { pixelRatio: renderer.getPixelRatio() }); },
    /** J10: your hands in XR (manos.ts): rules, events, state. */
    manos,
    /** t_8217ffea (N2): in VR your own avatar is drawn under your head, head and arms collapsed (default yes; the setting controles.cuerpoVR). */
    get cuerpoVR(): boolean { return cuerpoVR; },
    set cuerpoVR(v: boolean) { cuerpoVR = v; avs.cuerpoPropio(v); },
    /** t_8217ffea (N1): in VR your hands wear your avatar's skin colour with circuit lights (default yes; controles.pielManosVR). Off = the plain skin. */
    get pielManosVR(): boolean { return pielManosVR; },
    set pielManosVR(v: boolean) { pielManosVR = v; },
    /** M22: the builder's hands (packages/render/src/gizmo.ts): select, the point under the pointer, gizmo, hold. */
    editor,
    /** M22: the key of the placed thing under a screen point (client px), or null. */
    pick: editor.pick,
    /** M22: the point under a screen point on the ground (y = 0) or on other things (not `ignorar`), or null. */
    puntoBajo: editor.puntoBajo,
    /** J7b: play a move (the wheel's) on an avatar's VRM, or stop it (`null`); false = no VRM there (show a label). */
    movimiento(t: Target, mov: Movimiento | null): boolean { return avs.movimiento(t === "self" ? "yo" : t, mov); },
    /** DSH3: the dash fades the drawn body: opacity `a` (0..1) of this avatar's body; 1 puts its own materials back. Loads on first use. */
    cuerpoOpaco(t: Target, a: number): void { conFundido((m) => { const r = avs.raizDe(t === "self" ? "yo" : t); if (r) m.ponerOpacidad(r, a); }); },
    /** DSH3: build and compile (off the frame) the twin materials of your own body, so the first dash does not stall. False = no VRM yet (ask again later). */
    prepararCuerpo(): boolean {
      const r = avs.raizDe("yo"); if (!r) return false;
      conFundido((m) => { m.preparar(r); m.ponerOpacidad(r, 0.99); void compilarComoSeDibuja(r, camaraDeCompilar()).catch(() => {}); m.ponerOpacidad(r, 1); });
      return true;
    },
    /** t_3f0e5846: fetch the clips of the move the person is pointing at in the wheel; nothing at world entry. */
    precargarMovimientos(clips: readonly string[]): void { avs.precargar(clips); },
    /** asiento: a standing avatar faces `rumbo` (radians, atan2(dx, dz)); `undefined` = walk-driven again. */
    orientar(t: Target, rumbo: number | undefined): void {
      avs.orientar(t === "self" ? "yo" : t, rumbo);
      if (typeof t === "number") gente.encarar(t, rumbo); // a body of its own (.glb) faces the person too
    },
    /** J3: the name over an avatar (`null` takes it away); drawn for the nearest 32 within 24 m, never over yourself. */
    nameTag(t: Target, text: string | null): void { nombres.nameTag(t, text); },
    /** J3: a speech bubble over an avatar for `ms` (wrapped, up to 6 lines); the latest replaces the one before. */
    bubble(t: Target, text: string, ms: number): void {
      nombres.bubble(t, text, ms);
      if (typeof t === "number") gente.dice(t, text, ms);
    },
    /** J3: where names, bubbles and labels sit — world y of the top of the drawn avatar. Default: the capsule's top
     * (centre y + 0.85); VRM avatars (J1) pass their head bone's height. */
    setHeadTop(fn: (t: Target, avatar: THREE.Object3D) => number): void { nombres.setTop(fn); },
    /** U22: show everybody's name (true while Alt, a touch button or a gamepad button is held), or only the one you look at and who speaks. */
    verNombres: letreros.verNombres,
    /** U22: the key of the person you talk to (a name over a thing, as in `tag`: «pnj:alma»), shown while the dialogue lasts; null = none. */
    hablando: letreros.hablando,
    /** MIS-265: runs `f` with the people's name plates and bubbles hidden (a picture for a public cover carries nobody's name). */
    sinRotulos<T>(f: () => T): T { return nombres.sinRotulos(f); },
    /** ia-visible S4: this avatar is an AI (`activa`|`dormida`) or no longer (`null`): its plate is always on, green, with an «IA» chip (and a moon asleep). `ojos` (t_5096d6f4) = the colour and shape of its model-size step, drawn on its face. */
    ia(t: Target, estado: "activa" | "dormida" | null, ojos?: { color: number; forma: "punto" | "ranura" | "redondo" | "estrella" } | null): void { nombres.ia(t, estado); aros.poner(t, estado); ojosIA.poner(t, estado === null ? null : ojos ?? null); burbujas.dormida(t, estado === "dormida"); letreros.pendiente(); },
    /** t_466efdb8: this AI is thinking (the server says it was called and has not answered) or not any more: a «thinking» orb over its plate. Off on tier D and far away; one draw call for all of them. */
    pensando(t: Target, si: boolean): void { orbesIA.poner(t, si); },
    /** t_466efdb8: «menos movimiento» — the orbs stand still. */
    orbeQuieto(si: boolean): void { orbesIA.quieto(si); },
    /** V7: «reduce motion» — the live sky's clouds stand still (see entorno.nubesQuietas). */
    nubesQuietas(si: boolean): void { entorno.nubesQuietas(si); },
    /** Lazily load the preview only for a builder with something wired. */
    hilos(lista: readonly import("./hilos-cable.ts").Hilo[], pulso?: string): void {
      if (hilosR) return hilosR.poner(lista, pulso);
      if (lista.length || hilosP) void (hilosP ??= import("./hilos-cable.ts").then(m => (hilosR = m.crearHilos({ world, camera })))).then(r => r.poner(lista, pulso));
    },
    /** P15: mark the thing the «E: …» prompt is about (a ring facing the camera at `x y z`, radius `r` metres), or `null` for none. */
    marcar(p: Marca | null): void { if (p || marcaP) void loadRing().then((r) => r.poner(p)).catch(() => { marcaP = undefined; }); },
    /** P15: the model of a placed thing (by its `<feature>:<key>` place), once loaded: the page measures it to size and centre the ring. */
    cosa(key: string): THREE.Object3D | undefined { const s = things.get(key); return s?.loaded ? s.group : undefined; },
    /** ia-llamar S9: this AI has an action bubble of this shape, radius and visibility (`null`: it has none now); `dormida` = it sleeps (dim, dashed). */
    burbuja(t: Target, cfg: { forma: "esfera" | "cupula" | "cilindro" | "caja"; radio: number; visible: "siempre" | "al-acercarte" | "nunca" } | null, dormida = false): void { burbujas.poner(t, cfg, dormida); },
    /** ia-llamar S9: you have just entered this AI's bubble: it lights up for a moment (not when its keeper chose «nunca»). */
    burbujaDestello(t: Target): void { if (puedeDestellar(quieto(), opts.destellos)) burbujas.destellar(t, performance.now()); },
    /** condiciones/c5: this avatar is (`true`) or is no longer (`false`: it accepted, it bursts) inside a bubble reading the world's norms; its plate says so
     * («<name> · <etiqueta>»). Cheap: one shared sphere and material; nothing is drawn for a world with nobody reading. */
    leyendo(entidad: number, si: boolean, etiqueta?: string): void { nombres.leyendo(entidad, si, etiqueta); pompas.poner(entidad, si, performance.now()); letreros.pendiente(); },
    /** True while a label, a bounce or a near animation is alive: the power policy must keep drawing. */
    /** U10: draw hidden spheres of sound (while building) or not (while playing). */
    verOcultos(si: boolean): void { verOcultos = si; for (const s of things.values()) placeGroup(s); },
    /** MIS-200 (t_9687b5fc): the world still loads models or shaders: the entry buttons wait (the same gate as the VR entry, not busy()). */
    cargando(): boolean { return objetos.enVuelo() > 0 || precompilar.pendientes() > 0; },
    busy(): boolean { return porRepintar || camarasMundo?.activa() || pausaLuz > 0 || mediosSonando || labels.size > 0 || numeros.busy() || estela.cuantas() > 0 || lanzados.cuantos() > 0 || efectos.ocupado() || explosiones.ocupado() || bounces.size > 0 || balizas.ocupado() || animatingNear || vivosCerca || girosCerca || reacciones.size > 0 || objetos.enVuelo() > 0 || precompilar.pendientes() > 0 || cam.ocupada() || editor.activo() || avs.busy() || nombres.busy() || pompas.busy() || aros.busy() || marcasSuelo?.busy() || hilosR?.busy() || marcaR?.busy() || ojosIA.busy() || orbesIA.busy() || burbujas.busy() || letreros.ocupado() || entorno.ocupado() || caminos.ocupado() || naturaleza.ocupado() || reactivo.ocupado() || elementos.ocupado() || pesca.ocupado() || dados3d.ocupado() || tele.ocupado() || graboso.visible() || ancestros.ocupado(selfXZ) || formas.ocupado(); },
    /** Contact shadows, for checks: patches drawn and buffer uploads. */
    contacto: { estado: contacto.estado },
    /** Apply the power policy's current pixel ratio (call after `power.reportCost` returns true or battery changes). */
    applyPixelRatio(): void { if (renderer.xr.isPresenting) return; renderer.setPixelRatio(power.pixelRatio()); renderer.setSize(innerWidth, innerHeight); power.paron(2); }, // B4: the next frames pay the resize
    /** N1: the camera — orbit, zoom, first person, build mode. See camara.ts. */
    cam,
    rumboPropio: () => avs.rumbo("yo"),
    /** S5: the engine's one audio listener (it already runs every frame; this is for reading it). `null` only in
     * the instant between the first frame and its lazy module arriving. */
    oyente: (): Oyente | null => oyente,
    /** M18: the clock videos and sounds follow, in ms: pass the SERVER's (`session.relojServidorMs`) so every page is at the
     * same second; `null` (or a source that returns `null`) goes back to this computer's clock. */
    fijarRelojMundo(f: (() => number | null) | null): void { objetos.fijarReloj(f); },
    /** M18 (to measure): how far (s) from the world's clock each video that plays now is. */
    desfasesDeVideos: (ahoraMs?: number): number[] => objetos.desfases(ahoraMs),
    /** N1b: the world's solid boxes as the simulation holds them (Q16.16, `session.solidos()`): the camera does not go
     * through them and an avatar on a stair or a roof walks instead of «jumping». Cheap every frame (converted on change). */
    solidos(fx: Int32Array | null | undefined): void {
      if (!fx || fx === cajasFx) return;
      cajasFx = fx;
      const m = new Float32Array(fx.length);
      for (let i = 0; i < fx.length; i++) m[i] = fx[i] / 65536;
      cajasM = m;
      cam.paredes(fx);
      vr.paredes(cajasM as Float32Array); // N1c: real room-scale walking also stops at a wall now
    },
    /** avatares/suelo-relieve: where the world has relieve, the ground the simulation walks on (`session.sueloTerreno()`; null otherwise).
     * Avatars measure «in the air» from it (a hill is not a jump) and are drawn on the DRAWN terrain, not sunk in the coarser collision mesh. */
    sueloTerreno(t: SueloTerreno | null | undefined): void { sueloT = t ?? null; },
    /** Move the camera (N1), then draw. */
    draw(dtSeconds: number): void {
      // B4: tell the resolution policy what it must not measure — models still loading, or a frame in which three
      // compiled a new shader program (blocking, on its first draw) or something else created one since the last draw
      power.setCargando(objetos.enVuelo() > 0 || waiting.size > 0);
      try { dibujar(dtSeconds); } finally {
        compiles.primerCuadro();
        const p = programasVivos();
        if (p > programasVistos) power.paron();
        programasVistos = p;
      }
    },
    /** MIS-200 t_ee19c84b: where the draw calls of the last frame come from, by category (the census of medidor-vivo.ts). The first call
     * returns null and asks for one: the next drawn frame walks the scene (so nothing is walked while nobody asks); read again after it. */
    censo(): Censo | null { peticionCenso.pedir(); return censoUltimo; },
    /** A04-M7: what the next drawn frame costs, against the tier's limits, with the culprit and what to do (coste.ts). Nothing
     * is walked until called (coste.ts itself loads with the first call). Without a frame in 3 s (hidden tab) every figure says «not measured». */
    async coste(nivel?: "A" | "B" | "C" | "D"): Promise<InformeCoste> {
      const [{ informeDePagina }, toma] = await Promise.all([import("./coste.ts"), peticionCenso.traer().then((p) => p.esperar(3000))]);
      return informeDePagina(toma, nivel ?? (renderer.xr.isPresenting ? "B" : power.mobile ? "C" : "A"));
    },
    /** For checks and the test page: counters and what is drawn now (vista/pruebas.ts). */
    ...crearContadores({
      scene, renderer, things, reacciones, llevados, labels, meshOf, efectosEstado, lanzados, estela, numeros, telas: telasV, puestos,
      precompilar, compiles, vigilanteClaves, salidaDeTono, avs, nombres, aros, ojosIA, orbesIA, burbujas, pompas, instancias, ahorro,
      vrCalentado: () => vrCalentado, veloVR: () => ({ activo: velo !== null, ultimo: ultimoVelo }), lucesAvisadas: () => lucesAvisadas, programas: programasVivos,
    }),
    // A second headset session can hand a frame with no time: one NaN would stick in the tick accumulator and the avatar would never move again.
    loop(fn: (timeMs: number) => void): void { renderer.setAnimationLoop((t: number | undefined) => fn(t ?? performance.now())); },
    get drawn(): number { return others.size + (selfMesh.visible ? 1 : 0); },
  };
}