// avatares (J1): you and the nearest players drawn as VRM humanoids; everybody else stays a capsule.
// Decisions live in avatares-politica.ts (pure, tested); the heavy part (three-vrm, the glTF loader) is a dynamic
// import (avatares-vrm.ts) that starts after the first frame, so the start bundle does not grow.
// The capsules stay as anchors: labels, bounces, the camera and the jump read them; a capsule that has a VRM is only
// hidden from every camera (layers), never `.visible = false`, so those keep working.
import * as THREE from "three/webgpu";
import { crearRetencion } from "./modelos-cache.ts";
import { CAMARA } from "./camara-orbita.ts";
import { acercarPeso, pesoManoMeta } from "./mano-pose.ts";
import { BRAZOS_PEGADOS_RAD, INCLINAR_TAU_S, inclinarMeta, ladearMeta, CABEZA_QUIETA, CABEZA_TAU_S, MARCHA_RITMO, acercarA, esMarcha, levantarSuela, SUELA_BAJA, SUELA_BAJA_MARCHA, PIE_ALCANCE_M, PIE_BAJA, PIE_BAJA_PIE, PIE_MAX_M, PIE_SUBE, caidaDelCuerpo, seguirCaida, reboteDe, ATERRIZAJE_S, ATERRIZAJE_SIN_CARRERA_MS, FUNDIDO_PARADA_S, FUNDIDO_SALTO_S, FUNDIDO_S, PARADA_S, nuevoVuelo, ritmoVoltereta, seguirVuelo, cadenciaAnimacion, clipPara, cupoVRM, distanciaVRM, elegirAvatar, elegirCercanos, empezarMovimiento, estadoPor, girarHacia, metaApoyo, metaSuelo, SUELO_REVISA_MS, movimientoOcupa, nuevaMarcha, pasoDeMovimiento, seguir, suavizarApoyo } from "./avatares-politica.ts";
import { acercarPesoVuelo, compensarCadera, inclinacionVuelo } from "./postura-vuelo.ts";
import { nuevaTrepa, ritmoDeTrepar, seguirTrepa, COLGADO_M } from "./avatares-trepar.ts";
import type { Trepa } from "./avatares-trepar.ts";
import { frenarCambios, limitesMultitud, olvidar } from "./multitud-politica.ts";
import { FASE_TALON, clipsDeMezcla, mezclaMarcha, ritmoDe, tiempoDeClip, type Marchas, type Mezcla } from "./marcha-mezcla.ts";
/** Time constant (s) of turning towards a fixed heading: a person (or an AI) turns to you in about half a second, never snaps. */
export const GIRO_FIJO_S = 0.15;
const ARRANQUE_MS = 300; // after leaving the idle: the clip is chosen by the speed the body has now, the head start fading out over this long
const arranqueRestante = (hasta: number, ahora: number): number => Math.min(1, Math.max(0, (hasta - ahora) / ARRANQUE_MS));
const GIRO_LISTO = 0.01; // radians: close enough, stop asking for frames
import type { Clip, EnCurso, Estado, Marcha, Movimiento, Vuelo } from "./avatares-politica.ts";
import type { Ajuste, Copia, Plantilla } from "./avatares-vrm.ts";
import type { Auto } from "./avatares-auto.ts";
import type { EstadoPostura, HuesosGuardados } from "./avatares-postura.ts";
import type { VRMAnimation } from "@pixiv/three-vrm-animation";
import { colocarCuerpo, seguirRumbo } from "./cuerpo-vr.ts";
import type { PoseCabeza } from "./cuerpo-vr.ts";

/** What the page gives: the house avatars (VRM) and animations (VRMA), by URL. */
export type CatalogoAvatares = {
  /** `id` = the house catalogue's id (its portraits: apps/plaza/tu-logica.ts); an upload has none. */
  modelos: { nombre: string; url: string; id?: string }[];
  /** By name: the speed-driven clips (Clip) and the moves' clips (J7b), each fetched only when first played. */
  animaciones: Partial<Record<string, { url: string; pasoPorCadera: number; duracion?: number }>>; // duracion: clip length (s), N1b
};
export type EstadoAvatar = { id: number | "yo"; modelo: string; estado: Estado; clip: string | null; movimiento: string | null; /** TRE2: on a face now (climbing) */ trepando?: boolean; /** crawling (4) or swimming (5) pose on */ postura?: number; dibujado: boolean; cerca: boolean; velocidad: number; ritmo: number; cadera: number; /** where the body is drawn (m) and where it faces (three's rotation.y, rad): for the walking-straight checks */ x: number; z: number; rumbo: number };

const ALTURA_CAPSULA = 0.85; // capsule centre over the ground (index.ts): the VRM stands at capsule.y − this
const REPASO_MS = 500;       // who wears a VRM is decided twice a second
const POZA = 8;              // spare copies kept per file for players who come and go
const CLIPS_MARCHA: readonly Marchas[] = ["andar", "brioso", "trotar", "correr"];
const PRIMERO: Clip[] = ["quieto", "andar", "brioso", "trotar"]; // asked for with the first avatar; the rest when first needed

type Vrm = typeof import("./avatares-vrm.ts");
type Herramientas = { m: Vrm; carga: ReturnType<Vrm["crearCargador"]> };
/** An entity id nobody has: asking `eleccion` for it says what someone who chose nothing wears (the world's default). */
const DE_NADIE = Number.MAX_SAFE_INTEGER;
const NINGUNA = (): null => null; // TRE2: no climbable faces
type Avatar = {
  clave: number | "yo"; modelo: number; marcha: Marcha; estado: Estado; copia?: Copia;
  clip?: string; tramo?: string; accion?: THREE.AnimationAction; saliente?: THREE.AnimationAction; fundidoHasta: number; coseHasta?: number; aplicada?: boolean;
  ancla?: THREE.Object3D; mascara?: number; cerca: boolean;
  cadencia: 0 | 1 | 2; pendienteDt: number; // J14: how often its animation steps (1 = every frame, 2 = every other, 0 = frozen) and the time not yet given to the mixer
  rumboFijo?: number; // pesca v2: while fishing the body faces the water (only while standing still); also a seat's heading and an AI facing the person it is with
  girando?: boolean;  // turning towards rumboFijo (eased, GIRO_FIJO_S): keep drawing until it gets there
  recortado?: boolean; escala?: number; rumboVR?: number; // t_8217ffea (N2): VR body — head and arms collapsed, scaled to your height, facing where the head looks
  vuelo: Vuelo; aterrizaHasta?: number; antes?: Estado; quietoHasta?: number; auto?: Auto; // the air: the flight's own tracker (second jump), when the landing squat ends (ms) and the automatic clips' memory (avatares-auto.ts)
  ajuste?: Ajuste; // the gait polish between frames (bounce, arms, head, soles; avatares-vrm.ts `ajustarMarcha`)
  sueloT?: number; sueloMeta?: number; // a posture ON the floor: when the lowest mesh point was last read (ms) and the lift it asked for
  apoyo?: number; // t_3f0e5846: metres the body is moved so its feet stand on the floor during a calm posture (sitting, crouching); eases back to 0
  guardSoles?: boolean; // a floor pose on both feet, including the fade back to standing
  treadY?: number; // last drawn floor before the sole and leg adjustments, in world metres
  marcha2?: { acc: Partial<Record<Marchas, THREE.AnimationAction>>; fase: number; mezcla: Mezcla }; // the gait as a blend: walk, jog and sprint played together on one shared phase (marcha-mezcla.ts)
  extras?: THREE.AnimationAction[]; // the blend's other clips fading out after the body left the gait; stopped when the fade is over
  vueloPeso?: number; inclinacion?: number; // jetpack v2: how much of the flying pose is on (0..1, eased) and the body's forward tilt now (rad)
  ritmoVisto?: number; // playback rate of the dominant clip of the blend, for stats()
  trepaT?: number; // TRE2: when the climb detector last looked (ms): its own clock, because `dt` is capped at 0.25 s and a slow page would read a body as faster than it is
  trepa?: Trepa; // TRE2: is this body climbing a face now (avatares-trepar.ts), its pose weight and where it faces
  postura?: EstadoPostura; huesos?: HuesosGuardados; tumbado?: boolean; // crawl/swim (avatares-postura.ts): its state, the bones it wrote over, and whether the root is tipped by it
};

export function createAvatares(o: { world: THREE.Object3D; mobile: boolean; xr: () => boolean; catalogo?: CatalogoAvatares; yo?: () => number; /** your own stick/keys are held now (asked every frame): a pause is then a turn round, not a stop */ mando?: () => boolean; compilar?: (raiz: THREE.Object3D) => Promise<unknown>; suelo?: (x: number, z: number, y: number) => number;
  /** One local heading per welcome, in radians; not the live camera orbit. */
  takeArrivalHeading?: () => number | undefined;
  /** the walkable mesh exactly under a point (no footprint), NaN/-Infinity = none: where the centre of a body and each sole really stand (stairs). */
  punto?: (x: number, z: number, y: number) => number;
  /** avatares/suelo-relieve: metres to add to the feet so a standing avatar is drawn on the drawn terrain (it walks on the coarser collision mesh); 0 elsewhere. */
  asentar?: (x: number, z: number, y: number) => number;
  /** TRE2: the climbable face against a body at (x, y feet, z): the unit direction into it, or null (none, or the world has climbing off). Asked only for a body whose speed already looks like climbing. */
  trepable?: (x: number, y: number, z: number) => { sx: number; sz: number } | null;
  /** H10: which house avatar (index into `catalogo.modelos`, possibly grown with uploads by the caller) this player
   * wears right now, or undefined to keep the old per-entity default (`elegirAvatar`). Asked every sync(). */
  eleccion?: (clave: number | "yo") => number | undefined,
  /** Y25: «reduce motion» is on (asked every frame): no flip in the second jump, no squat on landing. */
  reducido?: () => boolean;
  nivelFlujo?: () => import("./calidad.ts").Nivel;
  /** ANI1: the simulation says YOU fly (any source: /volar, a pack), asked every frame: the floating clip. Others fly only by what features/jetpack tells (`postura`). */
  volando?: () => boolean;
  /** The simulation's movement mode of this body (4 = crawling, 5 = swimming; anything else = on its feet), asked every frame for you and for others. */
  modo?: (clave: number | "yo") => number | undefined;
  /** The world height (m) of the water surface under a swimming body, so its hips float there; undefined = no water at that point (a body still leaving the water keeps the last one). */
  agua?: (x: number, z: number) => number | undefined;
  /** A4: the far crowd is drawn baked (multitud.ts). Asked at every repaso: when on, the number of full avatars and how far they reach come from
   * `limitesMultitud` (never above the J1/J14 caps) and a person changes between full and baked at most once per `PERMANENCIA_MS`. Off: as before. */
  multitud?: () => boolean;
  /** For checks: another loader and another clock. */
  herramientas?: () => Promise<Herramientas>; reloj?: { ahora: () => number; despues: (f: () => void, ms: number) => void } }) {
  const cat = o.catalogo;
  const n = cat?.modelos.length ?? 0;
  let vrm: Promise<Herramientas> | null = null;
  let modulo: Vrm | null = null; // the heavy half, once it has arrived
  const cargar = o.herramientas ?? (() => import("./avatares-vrm.ts").then((m) => ({ m, carga: m.crearCargador({
    nivel: o.nivelFlujo ?? (() => o.xr() ? "B" : o.mobile ? "C" : "A"), reducido: o.reducido ?? (() => false),
  }) })));
  const herramientas = () => (vrm ??= cargar().then((h) => { modulo = h.m; return h; }));
  const plantillas = new Map<number, Plantilla>(), pedidas = new Set<number>(), fallidas = new Set<number>();
  const anims = new Map<string, VRMAnimation>(), animPedidas = new Set<string>();
  const movs = new Map<number | "yo", EnCurso>(); // J7b: who is making a move (only avatars that wear a VRM)
  const poza = new Map<number, Copia[]>();
  const avatares = new Map<number | "yo", Avatar>();
  const enVuelo = new Set<number | "yo">(); // who flies with a jetpack (features/jetpack tells: view.postura)
  const derribados = new Set<number | "yo">(); // who the server says is down (features/derribado tells: view.postura)
  const v3 = new THREE.Vector3();
  const altos = new WeakMap<THREE.Object3D, { cima: number }>(); // N18: top of each VRM copy's head over its head bone
  let ultimoVR = 0;
  let cargando = 0, errores = 0, cuadros = 0, ultimoRepaso = -Infinity, antes = -1, ocupado = false;
  let conVrm = new Set<number>();
  const ultimoCambio = new Map<number, number>(); // A4: when each person last changed between full and baked
  let cuerpoPropio = true; // t_8217ffea (N2): in VR your own body is drawn (the setting controles.cuerpoVR)
  const nivelesVoz = new Map<number, number>(); // U13: who you hear right now, 0..1 (apps/plaza/voz.ts pushes this)
  const natural: Partial<Record<Clip, number>> = {};
  const duracion: Record<string, number> = {}; // N1b: loop lengths (s), for the step rate; J7b: how long each move's clip lasts
  for (const [c, a] of Object.entries(cat?.animaciones ?? {})) { natural[c as Clip] = a!.pasoPorCadera; duracion[c] = a!.duracion ?? 0; }
  const durDe = (c: string) => duracion[c];

  // A file nobody here wears gives its graphics memory back after a margin (modelos-cache.ts). Portraits are images and
  // standing figures parse their own copy of the file, so the people here (drawn or not) are all who can hold one.
  let gente: { yo: boolean; otros: ReadonlyMap<number, unknown> } | null = null;
  function puestos(): Set<string> {
    const s = new Set<string>(), usa = (i: number) => { s.add(String(i)); };
    const porDefecto = elegirAvatar(0, n);
    usa(porDefecto); usa(o.eleccion?.(DE_NADIE) ?? porDefecto);
    for (const a of avatares.values()) usa(a.modelo);
    for (const id of gente?.otros.keys() ?? []) usa(o.eleccion?.(id) ?? elegirAvatar(id, n));
    if (gente?.yo) usa(o.eleccion?.("yo") ?? elegirAvatar(Math.max(0, o.yo?.() ?? 0), n));
    return s;
  }
  const retencion = crearRetencion({
    ...o.reloj, enUso: puestos,
    claves: () => [...plantillas.keys()].map(String),
    soltar: (c) => {
      const i = Number(c), p = plantillas.get(i)!, m = modulo!;
      for (const x of poza.get(i) ?? []) m.soltar(x);
      poza.delete(i); plantillas.delete(i); pedidas.delete(i);
      m.soltarPlantilla(p);
    },
  });
  const fallo = (que: string, e: unknown) => { errores++; console.warn(`[avatares] ${que}: ${(e as Error)?.message ?? e}`); };
  function pedirModelo(i: number): void {
    if (pedidas.has(i) || !cat) return;
    pedidas.add(i); cargando++;
    for (const c of PRIMERO) pedirAnim(c);
    herramientas().then(async ({ m, carga }) => {
      const p = await carga.modelo(cat.modelos[i].url);
      // compile its shaders before the first draw (a first draw that compiles stalls the page and the 20 Hz input
      // ticks behind it are lost); compiled away from the camera, so nothing culls it; the copy waits in the pool
      const primera = m.copiar(p);
      primera.raiz.traverse((x) => { x.frustumCulled = false; });
      await o.compilar?.(primera.raiz).catch(() => {});
      primera.raiz.traverse((x) => { x.frustumCulled = true; });
      poza.set(i, [...(poza.get(i) ?? []), primera]);
      plantillas.set(i, p);
    })
      .catch((e) => { fallidas.add(i); fallo(`no se pudo cargar ${cat.modelos[i].url}`, e); })
      .finally(() => { cargando--; });
  }
  const listo = (i: number): boolean => plantillas.has(i) || fallidas.has(i) || !cat;
  function pedirAnim(c: string): void {
    const a = cat?.animaciones[c];
    if (!a || animPedidas.has(c)) return;
    animPedidas.add(c); cargando++;
    herramientas().then(({ carga }) => carga.animacion(a.url))
      .then((x) => { anims.set(c, x); })
      .catch((e) => fallo(`no se pudo cargar la animación ${c}`, e))
      .finally(() => { cargando--; });
  }

  function vestir(a: Avatar, m: Vrm, p: Plantilla): void {
    a.copia = poza.get(a.modelo)?.pop() ?? m.copiar(p);
    o.world.add(a.copia.raiz);
  }
  function desvestir(a: Avatar): void {
    if (a.ancla && a.mascara !== undefined) a.ancla.layers.mask = a.mascara; // the capsule comes back
    a.mascara = undefined;
    const c = a.copia;
    if (!c) return;
    if (a.huesos?.length) modulo!.quitarPostura(a.huesos); // a pooled copy goes back standing
    if (a.tumbado) { c.raiz.rotation.x = 0; a.tumbado = false; }
    (c.raiz.userData.fundidoLimpiar as ((liberar: boolean) => void) | undefined)?.(false); // DSH3: a dash's fade never goes into the pool
    modulo?.olvidarCostura(c); // MIS-046
    c.mixer.stopAllAction();
    c.raiz.removeFromParent();
    const libres = poza.get(a.modelo) ?? [];
    if (libres.length < POZA) { libres.push(c); poza.set(a.modelo, libres); }
    else void herramientas().then(({ m }) => m.soltar(c));
    a.copia = undefined; a.accion = undefined; a.saliente = undefined; a.clip = undefined; a.tramo = undefined; a.apoyo = undefined; a.ajuste = undefined; a.marcha2 = undefined; a.extras = undefined;
    a.guardSoles = undefined; a.treadY = undefined;
    movs.delete(a.clave);
  }

  /** MIS-046: the pose drawn last is let go little by little over whatever comes now (postura-costura.ts). */
  function coser(a: Avatar, ahora: number, m: Vrm, giro = 0): void { m.coser(a.copia!, giro); a.coseHasta = ahora + m.COSTURA_S * 1000; }

  function poner(a: Avatar, clip: string, ahora: number, m: Vrm, bucle = true): void {
    const c = a.copia!;
    const nueva = c.mixer.clipAction(m.clipDe(c.plantilla, clip, anims.get(clip)!));
    if (a.accion && ahora < a.fundidoHasta) coser(a, ahora, m); // MIS-046: a third clip mid-fade cuts the oldest: the seam hides the cut
    if (a.saliente && a.saliente !== nueva) a.saliente.stop(); // a third clip mid-fade: the oldest goes
    a.saliente = undefined;
    for (const x of a.extras ?? []) if (x !== nueva) x.stop();
    a.extras = undefined;
    nueva.setLoop(bucle ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    nueva.clampWhenFinished = !bucle; // J7b: a move played once keeps its last pose until the next clip fades in
    nueva.reset(); nueva.setEffectiveWeight(1); nueva.setEffectiveTimeScale(1); nueva.play();
    const stopping = clip === "quieto" && a.clip !== undefined && a.clip !== "quieto" && !a.guardSoles;
    const f = clip === "saltar" ? FUNDIDO_SALTO_S : stopping ? FUNDIDO_PARADA_S : FUNDIDO_S;
    if (a.marcha2) { // leaving the blended gait: every clip of the mix fades out with the one that fades in
      const otras = Object.values(a.marcha2.acc).filter((x) => x !== a.accion && x !== nueva);
      for (const x of otras) x.fadeOut(f);
      a.extras = otras; a.fundidoHasta = ahora + f * 1000; a.marcha2 = undefined;
    }
    if (a.accion && a.accion !== nueva) { // a body that stopped must not keep walking: into the idle the fade is short (FUNDIDO_PARADA_S)
      nueva.crossFadeFrom(a.accion, f, false); a.saliente = a.accion; a.fundidoHasta = ahora + f * 1000;
    }
    a.accion = nueva; a.clip = clip; a.aplicada = false;
  }

  function actualizar(a: Avatar, ancla: THREE.Object3D, oculto: boolean, desde: { x: number; z: number } | null, ahora: number, dt: number, m: Vrm | null): void {
    const pos = ancla.position;
    const agarrado = a.clave === "yo" && !!o.mando?.();
    const previousHeading = a.marcha.rumbo;
    seguir(a.marcha, pos.x, pos.z, dt, a.clave === "yo" ? (agarrado ? PARADA_S.yoMandando : PARADA_S.yo) : PARADA_S.otros, agarrado);
    let altura = pos.y - ALTURA_CAPSULA;
    // the speed the clip is chosen for: while it starts (the first ARRANQUE_MS after the idle), the speed the body has NOW (not the smoothed one
    // still climbing from 0: no walk clip for the first frames of a run); otherwise the smoothed one (no flicker between walk and jog)
    if (a.clip === "quieto" || a.clip === undefined) a.quietoHasta = ahora + ARRANQUE_MS;
    const v = a.marcha.velocidad + Math.max(0, a.marcha.objetivo - a.marcha.velocidad) * arranqueRestante(a.quietoHasta ?? 0, ahora); // the head start fades out, it does not switch off (that was a flicker at the end of the start)
    const suelo = o.suelo?.(pos.x, pos.z, altura) ?? 0;
    a.estado = estadoPor(v, altura - suelo);
    // Between two grounded ticks the interpolated height can already be on the next step while the
    // footprint still sees the lower one (or vice versa downhill). Do not cut the stride for that seam.
    if (a.estado === "saltar" && a.treadY !== undefined && o.suelo && a.marcha.objetivo > 0 && altura - suelo <= PIE_MAX_M) {
      const reach = Math.min(PIE_MAX_M, a.marcha.objetivo * 0.05);
      const dx = a.marcha.vx * reach, dz = a.marcha.vz * reach;
      const high = Math.max(o.suelo(pos.x + dx, pos.z + dz, altura), o.suelo(pos.x - dx, pos.z - dz, altura));
      if (high >= altura && high - suelo <= PIE_MAX_M) a.estado = estadoPor(v, 0);
    }
    if (a.estado !== "saltar" && a.marcha.objetivo === 0) a.estado = "quieto";
    // crawl / swim: the simulation's word wins over flying and over the climb and jump guesses; being down wins over it
    const modo = derribados.has(a.clave) ? undefined : o.modo?.(a.clave);
    const enModo = modo === 4 || modo === 5;
    if (m && (enModo || a.postura)) {
      const pose = a.postura ??= m.nuevaPostura();
      // The time asleep before a new transition is not part of its animation.
      const starting = enModo ? pose.t === 0 || pose.modo !== modo : pose.t === 1;
      // Missing remote samples are not a stop command. Hold a settled stroke until data returns.
      const hold = modo === 5 && pose.modo === 5 && pose.peso === 1 && ancla.userData.sinDatos && !m.posturaEnCurso(pose);
      const speed = a.marcha.objetivo === 0 ? 0 : a.marcha.velocidad;
      const firstStroke = modo === 5 && pose.avance === 0 && speed > 0;
      const elapsed = hold ? 0 : starting || firstStroke ? Math.min(dt, 1 / 30) : dt;
      if (m.seguirPostura(pose, modo, speed, elapsed, o.reducido?.() === true) && a.copia) coser(a, ahora, m);
    }
    const conPostura = enModo || (a.postura?.peso ?? 0) > 0;
    // jetpack v2: flying is not a jump: the clip is the idle one and the pose below (tilt, arms back, legs together) goes over it, blended in and out
    const quiereVuelo = !enModo && enVuelo.has(a.clave) && o.reducido?.() !== true;
    const vuelaYo = !enModo && a.clave === "yo" && o.volando?.() === true && o.reducido?.() !== true; // ANI1: you fly by the simulation's word (/volar too): the floating clip, without the pack's tilt
    a.vueloPeso = acercarPesoVuelo(a.vueloPeso ?? 0, quiereVuelo ? 1 : 0, dt);
    const volando = a.vueloPeso > 0.001;
    if (quiereVuelo || vuelaYo) a.estado = "quieto";
    // TRE2: a body that rises along a climbable face is climbing: not a jump (the idle base, the clip or the reach pose over it), facing the face
    const trepa = a.trepa ??= nuevaTrepa();
    const sinPared = enModo || enVuelo.has(a.clave) || (a.clave === "yo" && o.volando?.() === true);
    seguirTrepa(trepa, pos.x, altura, pos.z, a.trepaT === undefined ? 0 : Math.min(2, (ahora - a.trepaT) / 1000), (!sinPared && o.trepable) || NINGUNA, altura - suelo > COLGADO_M); a.trepaT = ahora;
    // MIS-046: the face is taken and let go in one frame and the seam eases it: fading a reach swings an arm that hangs opposite to its hold
    if (trepa.activa && (sinPared || (a.copia && m?.pasadoElBorde(a.copia, trepa, pos.x, pos.z)))) { trepa.activa = false; trepa.dentro = 0; }
    const trepando = trepa.activa;
    // The gait still tracks speed, but a traverse is not a turn towards the
    // tangent. Start the catch seam from the last drawn heading, too.
    if (trepa.tangente || (trepando && trepa.dentro > 0)) a.marcha.rumbo = previousHeading;
    if (m && a.copia && trepando !== (trepa.puesta ?? false)) {
      const gira = trepando && a.cadencia === 1; // it faces its holds from the first frame (over an edge that is half a turn); a far body, drawn now and then, turns as before
      coser(a, ahora, m, gira ? trepa.rumbo - a.marcha.rumbo : 0); trepa.puesta = trepando;
      if (gira) a.marcha.rumbo = trepa.rumbo;
    }
    trepa.peso = trepando ? 1 : 0;
    if (trepando) { a.estado = "quieto"; if (movs.has(a.clave)) movs.delete(a.clave); }
    else if (trepa.dentro > 0 && a.estado === "saltar" && a.antes && a.antes !== "saltar") a.estado = a.antes; // MIS-046: about to be a climb: no jump clip in between
    if (enModo) { a.estado = "quieto"; movs.delete(a.clave); a.aterrizaHasta = undefined; a.auto = undefined; a.antes = undefined; } // over deep water is not a fall, and going in is not a landing
    // the air: a second jump is recognised from how the body rises; a landing without a run on squats a moment (neither with «reduce motion»)
    const doble = seguirVuelo(a.vuelo, pos.y, dt, a.estado === "saltar");
    const sinMovimiento = o.reducido?.() === true;
    if (a.estado === "saltar") { if (a.clave === "yo" || a.cerca) for (const c of ["saltar", "rodar", "agachado"]) pedirAnim(c); }
    else if (a.antes === "saltar" && !sinMovimiento && a.marcha.velocidad < ATERRIZAJE_SIN_CARRERA_MS) a.aterrizaHasta = ahora + ATERRIZAJE_S * 1000;
    a.antes = a.estado;
    // ANI1: the fall loop, a hard landing, the floating of a flight and the lying pose of a downed person (avatares-auto.ts, in the late half)
    const d = m ? m.decidirAuto(a, vuelaYo && !quiereVuelo, derribados.has(a.clave), sinMovimiento, ahora, dt, durDe) : null; // a jetpack's pose keeps its own idle under it: the floating clip is for the flight without one
    if (d?.pedir && (a.clave === "yo" || a.cerca)) for (const c of d.pedir) pedirAnim(c);
    if (d?.movimiento) { if (movs.get(a.clave)?.mov !== d.movimiento) movs.set(a.clave, empezarMovimiento(d.movimiento, ahora)); } else if (d?.quitar) movs.delete(a.clave);
    if (doble && !sinMovimiento && cat?.animaciones.rodar) a.vuelo.volteretaDesde = ahora; // the body stopped (the speed is still dying out): the idle now, not the walk slowing down on the spot
    // The drawn slope and the collision bed can differ. Hand their offset to the water
    // with the pose, not in a single frame when the network mode changes.
    const swim = a.postura?.modo === 5 ? a.postura.peso : 0;
    if (!swim && o.asentar && a.estado !== "saltar") altura += o.asentar(pos.x, pos.z, altura);
    a.cadencia = a.clave === "yo" || !desde ? 1 : cadenciaAnimacion(Math.hypot(pos.x - desde.x, pos.z - desde.z));
    a.cerca = a.cadencia > 0;
    if (fallidas.has(a.modelo)) return;
    const p = plantillas.get(a.modelo);
    if (!p) { pedirModelo(a.modelo); return; }
    if (!m) return;
    const hay = (c: string) => anims.has(c);
    let quiere = clipPara(a.estado, v, p.cadera, natural, (c) => !!cat?.animaciones[c], duracion);
    let unaVez = false; // the flip plays once and holds its last pose
    const rodar = a.estado === "saltar" && a.vuelo.volteretaDesde !== null && hay("rodar" as Clip) && ahora - a.vuelo.volteretaDesde < (duracion.rodar ?? 0) / ritmoVoltereta(duracion.rodar ?? 0) * 1000;
    if (rodar) { quiere = { clip: "rodar" as Clip, ritmo: ritmoVoltereta(duracion.rodar ?? 0) }; unaVez = true; }
    else if (trepa.activa && cat?.animaciones.trepar) { // TRE2: the climbing clip once it has come (asked below, late); until then the idle one under the reach pose
      if (hay("trepar" as Clip)) quiere = { clip: "trepar" as Clip, ritmo: ritmoDeTrepar(trepa, duracion.trepar ?? 0) };
      else pedirAnim("trepar");
    }
    else if (a.aterrizaHasta !== undefined && ahora < a.aterrizaHasta && a.estado === "quieto" && hay("agachado" as Clip)) quiere = { clip: "agachado" as Clip, ritmo: 1 };
    if (d?.clip && !rodar) { if (hay(d.clip as Clip)) { quiere = { clip: d.clip as Clip, ritmo: d.ritmo }; unaVez = d.unaVez; } else pedirAnim(d.clip); } // ANI1: over the squat above, never over a flip in progress; until its file is there, what was chosen stays
    if (quiere && !hay(quiere.clip)) pedirAnim(quiere.clip);
    if (!a.copia) {
      // dressed only when a first clip is there: never a frame of T-pose
      const primero = clipPara(a.estado, v, p.cadera, natural, hay, duracion);
      if (!primero) return;
      vestir(a, m, p);
      poner(a, primero.clip, ahora, m);
    }
    const c = a.copia!;
    if (a.ancla !== ancla) { if (a.ancla && a.mascara !== undefined) a.ancla.layers.mask = a.mascara; a.ancla = ancla; a.mascara = undefined; }
    if (a.mascara === undefined) { a.mascara = ancla.layers.mask; ancla.layers.mask = 0; }
    c.raiz.position.set(pos.x, altura, pos.z);
    // a fixed heading (seat, fishing, an AI facing you) is turned to, eased, and it is where the next walk starts from (no jump back)
    const fijo = trepa.activa ? trepa.rumbo : a.rumboFijo; // TRE2: climbing faces the face
    if (fijo !== undefined && a.estado === "quieto") {
      a.marcha.rumbo = girarHacia(a.marcha.rumbo, fijo, dt, GIRO_FIJO_S);
      const d = fijo - a.marcha.rumbo;
      a.girando = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > GIRO_LISTO;
    } else a.girando = false;
    c.raiz.rotation.y = a.marcha.rumbo;
    if (volando) { // the whole body tips forward about the hips (the hips stay where the simulation put them)
      a.inclinacion = (a.vueloPeso ?? 0) * inclinacionVuelo(a.marcha.velocidad);
      c.raiz.rotation.order = "YXZ"; c.raiz.rotation.x = a.inclinacion;
      const d = compensarCadera(p.cadera, a.inclinacion, a.marcha.rumbo);
      c.raiz.position.set(pos.x + d.x, altura + d.y, pos.z + d.z);
    } else if (a.inclinacion) { c.raiz.rotation.x = 0; a.inclinacion = 0; }
    const tumba = a.postura && a.postura.peso > 0 && !(a.clave === "yo" && o.xr()) ? a.postura : null; // your own VR body stays upright under your head
    if (tumba) { // the body goes low or flat about its hips
      const agua = modo === 5 ? o.agua?.(pos.x, pos.z) : undefined;
      const onBank = swim > 0 && a.estado !== "saltar" && (swim < 1 || (tumba.avance < 1 && altura - suelo < m.bedClearance(p.cadera)));
      const bank = onBank && o.asentar ? o.asentar(pos.x, pos.z, altura) : 0;
      const { inclinar, sube } = m.cuerpoDibujado(tumba, p.cadera, agua === undefined ? undefined : agua - altura, o.reducido?.() === true, suelo - altura, bank), d = compensarCadera(p.cadera, inclinar, a.marcha.rumbo);
      c.raiz.rotation.order = "YXZ"; c.raiz.rotation.x = inclinar;
      c.raiz.position.set(pos.x + d.x, altura + d.y + sube + (1 - swim) * bank, pos.z + d.z);
      a.tumbado = true;
    } else if (a.tumbado) { if (!volando) c.raiz.rotation.x = 0; a.tumbado = false; }
    c.raiz.visible = !oculto;
    // t_8217ffea (N2): in VR your body stands under your head (colocarVR, every frame): the head and the arms are collapsed, and back on the flat page nothing stays changed
    if (a.clave === "yo") {
      const cuerpo = o.xr() && cuerpoPropio;
      if (cuerpo !== !!a.recortado) { m.recortarCuerpo(c, cuerpo); a.recortado = cuerpo; }
      if (!cuerpo && a.escala !== undefined) { c.raiz.scale.setScalar(1); a.escala = undefined; a.rumboVR = undefined; }
    }
    // J7b: a move, while there is one, plays over the speed-driven clip; walking or jumping ends it (pasoDeMovimiento)
    const mov = movs.get(a.clave);
    let paso = mov ? pasoDeMovimiento(mov, ahora, a.estado, durDe, hay) : null;
    if (mov) for (const c of mov.mov.clips) if (!hay(c)) pedirAnim(c); // fetched only now that someone plays it
    if (paso?.fin) { movs.delete(a.clave); paso = null; }
    if (mov && paso && !paso.esperar) {
      const tramo = `${mov.serie}:${paso.tramo}`;
      if (a.tramo !== tramo) { poner(a, paso.clip, ahora, m, paso.bucle); a.tramo = tramo; }
    } else {
      a.tramo = undefined;
      // the gait is a blend of the walk, jog and sprint loops on one shared phase (marcha-mezcla.ts); every other clip is one at a time, crossfaded
      const mezcla = (a.estado === "andar" || a.estado === "correr") && !unaVez ? mezclaMarcha(v, p.cadera, natural, duracion, esMarcha(a.clip) ? (a.clip as Marchas) : undefined) : null;
      const pide = mezcla ? clipsDeMezcla(mezcla) : [];
      for (const k of pide) if (!hay(k)) pedirAnim(k);
      if (mezcla && pide.every(hay)) {
        const dom = mezcla.dominante;
        if (!a.marcha2) { // entering the gait: the dominant clip fades in from whatever played; the others join once the fade is over
          let fase = 0;
          if (a.accion && esMarcha(a.clip) && a.clip === dom) fase = ((a.accion.time / (a.accion.getClip().duration || 1) - FASE_TALON[dom]) % 1 + 1) % 1; // keeps the step it was in
          if (a.clip !== dom || !a.accion) poner(a, dom, ahora, m);
          a.accion!.setEffectiveTimeScale(0);
          a.marcha2 = { acc: { [dom]: a.accion! }, fase, mezcla };
        }
        const g = a.marcha2;
        g.mezcla = mezcla; a.clip = dom; a.ritmoVisto = Math.round(ritmoDe(mezcla, duracion) * 100) / 100;
        if (ahora >= a.fundidoHasta && pide.reduce((s, k) => s + (g.acc[k] ? 0 : mezcla.pesos[k]), 0) > 0.1) coser(a, ahora, m); // MIS-046: the speed changed during the fade: the others join with weight already
        if (ahora >= a.fundidoHasta) for (const k of pide) if (!g.acc[k]) {
          const x = c.mixer.clipAction(m.clipDe(c.plantilla, k, anims.get(k)!));
          x.setLoop(THREE.LoopRepeat, Infinity); x.reset(); x.setEffectiveTimeScale(0); x.setEffectiveWeight(0); x.play(); g.acc[k] = x;
        }
      } else {
        // keep the old clip until the new one has loaded, then fade (SABER §3.4)
        if (quiere && quiere.clip !== a.clip && hay(quiere.clip)) poner(a, quiere.clip, ahora, m, !unaVez);
        if (a.accion && quiere && quiere.clip === a.clip && !a.marcha2) a.accion.setEffectiveTimeScale(quiere.ritmo);
      }
    }
    if (ahora > a.fundidoHasta) {
      if (a.saliente) { a.saliente.stop(); a.saliente = undefined; }
      if (a.extras) { for (const x of a.extras) x.stop(); a.extras = undefined; }
    }
    // far ones stand still (cold phones); middle ones step every other frame (J14), the parity set by the id so they do not all fall on the same frame
    // no snapshot covers this moment (link stalled): a gait holds its pose (nothing writes the bones), same clip and same step, so a blip is unseen; a longer stall ends in the idle as any stop does
    const sujeta = !!ancla.userData.sinDatos && (a.estado === "andar" || a.estado === "correr") && !movs.has(a.clave) && !enVuelo.has(a.clave) && !conPostura;
    // MIS-042: your own body hidden in first person is still posed on a face and until its seam is gone: the camera reads the drop on the lip from it,
    // and third person finds no old pose or old hold waiting. A headset is left as it was.
    const aOscuras = oculto && a.clave === "yo" && !o.xr() && (trepando || ahora < (a.coseHasta ?? 0));
    if (a.cerca && (!oculto || aOscuras) && !sujeta) {
      a.pendienteDt += dt;
      if (a.cadencia === 1 || ((cuadros + (typeof a.clave === "number" ? a.clave : 0)) & 1) === 0) {
        const dtp = a.pendienteDt, aj = a.ajuste ??= m.nuevoAjuste();
        const g = a.marcha2;
        if (g) { // the blend: one shared phase, each clip put at its own time on it, weights by speed (the entry fade owns the weights until it is over)
          g.fase = (g.fase + g.mezcla.ciclos * dtp) % 1;
          for (const k of CLIPS_MARCHA) { const x = g.acc[k]; if (!x) continue; x.time = tiempoDeClip(k, g.fase, x.getClip().duration); if (ahora >= a.fundidoHasta) x.setEffectiveWeight(g.mezcla.pesos[k]); }
        }
        const reducido = o.reducido?.() === true;
        m.descoser(c); // MIS-046: last on, first off
        m.quitarApoyos(c); // MIS-044
        if (a.huesos?.length) m.quitarPostura(a.huesos); // before the mixer: it only writes what changed
        // V7: with «reduce motion» a body standing idle holds its first pose (the idle clip is breathing; walking, jumping, waving and dancing still
        // play). The pose is put once, never skipped (the bones would stay in the T pose) and then left alone: the polish below adds to the bones,
        // and the mixer does not write again what did not change, so polishing a held pose would turn the arms a little more every frame.
        const calma = reducido && a.clip === "quieto" && !a.extras && !a.saliente && ahora >= a.fundidoHasta && aj.marcha < 0.001 && Math.abs(aj.inclinar) < 0.001 && Math.abs(aj.ladear) < 0.001;
        const sostenida = calma && a.aplicada === true;
        if (!sostenida) { c.mixer.update(calma ? 0 : dtp); a.aplicada = true; }
        // the gait polish (bounce, arms, head): fades in with a gait clip and out with any other, so a wave or a dance is left as authored
        aj.marcha = acercarA(aj.marcha, !conPostura && esMarcha(a.clip) ? 1 : 0, dtp, MARCHA_RITMO);
        let caderaMin = a.clip ? p.caderaMin.get(a.clip) : undefined, rebote = reboteDe(a.clip, v, reducido);
        if (g) { // each clip of the blend squeezes its own bounce towards its own lowest hips, by its weight
          let cm = 0, rb = 0, w = 0;
          for (const k of CLIPS_MARCHA) { const mn = p.caderaMin.get(k), pk = g.mezcla.pesos[k]; if (mn !== undefined && pk > 0) { cm += mn * pk; rb += reboteDe(k, v, reducido) * pk; w += pk; } }
          if (w > 0) { caderaMin = cm / w; rebote = rb / w; }
        }
        // the lean into a start, a stop and a turn: from the change of the (already smoothed) speed and heading, itself smoothed; nothing while a move or the air has the body
        const libre = !conPostura && a.estado !== "saltar" && !volando && !trepando && !(mov && paso && !paso.esperar) && !a.apoyo && a.marcha.listo && aj.listo;
        if (dtp > 0) {
          const d = a.marcha.rumbo - aj.rumboAntes, giro = Math.atan2(Math.sin(d), Math.cos(d)) / dtp;
          const k = 1 - Math.exp(-dtp / INCLINAR_TAU_S);
          aj.inclinar += ((libre ? inclinarMeta((v - aj.vAntes) / dtp, reducido) : 0) - aj.inclinar) * k;
          aj.ladear += ((libre ? ladearMeta(giro, v, reducido) : 0) - aj.ladear) * k;
        }
        aj.vAntes = v; aj.rumboAntes = a.marcha.rumbo;
        if (!sostenida) m.ajustarMarcha(c, aj, { caderaMin, rebote: 1 + (rebote - 1) * aj.marcha, brazos: BRAZOS_PEGADOS_RAD * aj.marcha, quieta: CABEZA_QUIETA * aj.marcha, alfa: 1 - Math.exp(-dtp / CABEZA_TAU_S), inclinar: aj.inclinar, ladear: aj.ladear });
        if (volando) m.posturaVuelo(c, a.vueloPeso ?? 0, a.inclinacion ?? 0); // after the polish: the pose is the last word on arms, legs and head
        if (trepando && a.clip !== "trepar") m.posturaTrepar(c, trepa.peso, trepa.fase); // TRE2: no climbing clip (yet): reach up, one arm and the opposite knee at a time, so a climb is never invisible
        if (o.trepable) m.apoyarEnPared(c, trepa, o.trepable, o.suelo?.(pos.x, pos.z, altura) ?? 0, dtp, reducido); // MIS-044: holds and weight on the face, over the clip or the reach pose
        aj.manos = acercarPeso(aj.manos, pesoManoMeta(a.clip), dtp); // the fingers: the relaxed hand in the loops of the body, the clip's own in a gesture
        m.manosRelajadas(c, aj.manos);
        if (a.postura && a.postura.peso > 0) m.ponerPostura(c.humanoid, a.postura, c.plantilla.vrm.meta.metaVersion === "0" ? -1 : 1, a.huesos ??= []);
        m.ponerCostura(c, dtp);
        c.humanoid.update(); a.pendienteDt = 0;
        // the soles are kept out of the ground while standing or walking (a posture that plants its own feet, below, and the air are left alone)
        const aSuelo = !conPostura && a.estado !== "saltar" && !volando && !trepando && !(mov && paso && !paso.esperar) && !a.apoyo;
        const suela = aSuelo ? m.suelaMasBaja(c) : null;
        aj.suela = levantarSuela(aj.suela, suela === null ? 0 : suela, dtp, aj.marcha > 0.5 ? SUELA_BAJA_MARCHA : SUELA_BAJA);
        // the slope under each foot (not the flat floor at the root): the ankle that would be under the surface comes up, the hips stay
        // a stair: the simulation lifts the body when its footprint touches the step, so it is drawn down to where its centre stands (the feet then reach up onto the tread)
        aj.caida = seguirCaida(aj.caida, aSuelo && o.punto ? caidaDelCuerpo(altura, o.punto(pos.x, pos.z, altura)) : 0, dtp);
        // Bound the change in world height, not just the offset from a capsule that also changes steps.
        // Follow a 45° slope at travel speed, settle at walking speed, and never ease a teleport or a jump.
        if (aSuelo && o.punto) {
          const target = altura - aj.caida, delta = target - (a.treadY ?? target);
          const limit = Math.max(2, v) * dtp;
          if (Math.abs(delta) <= PIE_MAX_M && Math.abs(delta) > limit) aj.caida += delta - Math.sign(delta) * limit;
          a.treadY = altura - aj.caida;
        } else a.treadY = undefined;
        if (aSuelo && o.suelo) {
          const sueloF = o.suelo, asentarF = o.asentar, puntoF = o.punto;
          const consulta = altura + PIE_ALCANCE_M; // the ray starts above the foot that reaches up a slope
          if (m.ajustarPies(c, aj, { raizY: altura + aj.suela - aj.caida, dt: dtp, max: PIE_MAX_M, sube: PIE_SUBE, baja: PIE_BAJA, bajaPie: PIE_BAJA_PIE, superficie: (x, z) => { const p = puntoF?.(x, z, consulta); return (p !== undefined && Number.isFinite(p) ? p : sueloF(x, z, consulta)) + (asentarF ? asentarF(x, z, consulta) : 0); } })) c.humanoid.update();
        } else aj.cuerpo = 0;
      }
    } else a.pendienteDt = 0;
    // t_3f0e5846: a sitting or crouching body keeps its feet on the floor whatever its leg proportions (two ankle positions, only while the posture plays)
    const planta = !!(mov && paso && !paso.esperar && mov.mov.apoya);
    // GES1: lying dead or sitting cross-legged rests on the floor by its MESH, not by its feet: the lowest vertex is put on the ground (read a few times a second)
    const enSuelo = !!(mov && paso && !paso.esperar && mov.mov.suelo);
    if ((planta || enSuelo || a.apoyo || a.guardSoles) && a.cerca && !oculto) {
      // A crouch rolls onto the toes. The rigid ankle samples miss their bend, and the usual 100 ms
      // mesh interval misses half the transition. Follow the posed mesh only during the short fade.
      if (planta || enSuelo) a.guardSoles = planta && enSuelo;
      const blending = a.guardSoles && ahora < a.fundidoHasta && !tumba && !volando && !trepando && a.estado === "quieto";
      let meta = 0;
      if (enSuelo || blending) {
        if (blending || a.sueloT === undefined || ahora - a.sueloT >= SUELO_REVISA_MS) { a.sueloT = ahora; const bajo = m.puntoMasBajo(c, blending); a.sueloMeta = bajo === null ? 0 : metaSuelo(bajo); }
        meta = a.sueloMeta ?? 0;
      } else if (planta) { const pie = m.pieMasBajo(c.humanoid, c.raiz); meta = pie === null ? 0 : metaApoyo(pie, p.pie); }
      if (!enSuelo) { a.sueloT = undefined; a.sueloMeta = undefined; }
      a.apoyo = blending ? meta - (a.ajuste?.suela ?? 0) : suavizarApoyo(a.apoyo ?? 0, meta, dt);
      if (!planta && !enSuelo && !blending) {
        // Hand the last lift back to the ordinary sole filter without a frame at zero height.
        if (a.guardSoles && a.ajuste) { a.ajuste.suela = Math.max(0, a.apoyo + a.ajuste.suela); a.apoyo = 0; }
        a.guardSoles = undefined;
        if (!a.apoyo) a.apoyo = undefined;
      }
    }
    c.raiz.position.y = (a.tumbado ? c.raiz.position.y : altura) + (a.apoyo ?? 0) + (a.ajuste?.suela ?? 0) + (a.ajuste?.cuerpo ?? 0) - (a.ajuste?.caida ?? 0); // the sole lift: how far the lowest sole point would be under the ground; the body lift: what the legs cannot bring up on a slope; the body drop: a stair's step not yet under the centre
    // U13: your mouth shape is never driven here (you never hear yourself, voz.ts); others' comes from who you hear
    if (c.boca.length && typeof a.clave === "number") {
      const nivel = nivelesVoz.get(a.clave) ?? 0;
      if (nivel > 0) { m.activarBoca(c); m.ponerNivelBoca(c, nivel); }
      else m.desactivarBoca(c); // cheap no-op once it is already off (the common case)
    }
  }

  return {
    /** After the capsules are placed: who wears a VRM, where, facing where, with which clip. */
    sync(yo: THREE.Object3D | null, otros: Map<number, THREE.Object3D>, primeraPersona: boolean, ahora: number): void {
      if (!n) return;
      const dt = antes < 0 ? 0 : Math.min(0.25, (ahora - antes) / 1000);
      antes = ahora;
      if (++cuadros < 2) return; // after the first frame: the plaza shows before any avatar is asked for
      const desde = yo ? { x: yo.position.x, z: yo.position.z } : null;
      gente = { yo: !!yo, otros };
      const repasa = ahora - ultimoRepaso >= REPASO_MS;
      if (repasa) {
        ultimoRepaso = ahora;
        const lista = [...otros].map(([id, m]) => ({ id, x: m.position.x, z: m.position.z }));
        const clase = { mobile: o.mobile, xr: o.xr() };
        if (o.multitud?.()) { // A4: fewer full avatars, nearer, and nobody pops more than once per second
          const l = limitesMultitud(clase), cupo = Math.min(cupoVRM(clase), l.completos);
          const quiere = elegirCercanos(desde, lista, cupo, conVrm, undefined, Math.min(distanciaVRM(clase), l.desdeM));
          const presentes = new Set<number>(); for (const q of lista) presentes.add(q.id);
          olvidar(ultimoCambio, presentes);
          for (const id of conVrm) if (!presentes.has(id)) conVrm.delete(id); // gone: its place is free at once
          conVrm = frenarCambios(conVrm, quiere, ultimoCambio, ahora, cupo - (desde ? 1 : 0));
        } else conVrm = elegirCercanos(desde, lista, cupoVRM(clase), conVrm, undefined, distanciaVRM(clase));
      }
      const quien = new Set<number | "yo">();
      if (yo) {
        quien.add("yo");
        const modelo = o.eleccion?.("yo") ?? elegirAvatar(Math.max(0, o.yo?.() ?? 0), n);
        let a = avatares.get("yo");
        const previousGait = a?.marcha;
        if (a && a.modelo !== modelo) { if (a.copia && !listo(modelo)) pedirModelo(modelo); else { desvestir(a); avatares.delete("yo"); a = undefined; } }
        if (!a) {
          // Changing the model is not a new arrival. Keep the last heading and stride.
          const marcha = previousGait ?? nuevaMarcha();
          if (!previousGait && !o.xr()) marcha.rumbo = Math.PI;
          a = { clave: "yo", modelo, marcha, vuelo: nuevoVuelo(), estado: "quieto", fundidoHasta: 0, cerca: true, cadencia: 1, pendienteDt: 0 };
          avatares.set("yo", a);
        }
        const heading = o.takeArrivalHeading?.();
        if (heading !== undefined && !o.xr()) a.marcha.rumbo = heading;
        actualizar(a, yo, o.xr() ? !cuerpoPropio : primeraPersona, desde, ahora, dt, modulo);
      }
      for (const id of conVrm) {
        const ancla = otros.get(id);
        if (!ancla) continue;
        quien.add(id);
        const modelo = o.eleccion?.(id) ?? elegirAvatar(id, n);
        let a = avatares.get(id);
        if (a && a.modelo !== modelo) { if (a.copia && !listo(modelo)) pedirModelo(modelo); else { desvestir(a); avatares.delete(id); a = undefined; } } // H10/PZ3: a new look: the old body stays until the new model is loaded and compiled (no capsule frame)
        if (!a) { a = { clave: id, modelo, marcha: nuevaMarcha(), vuelo: nuevoVuelo(), estado: "quieto", fundidoHasta: 0, cerca: true, cadencia: 1, pendienteDt: 0 }; avatares.set(id, a); }
        actualizar(a, ancla, false, desde, ahora, dt, modulo);
      }
      for (const [k, a] of avatares) if (!quien.has(k)) { desvestir(a); avatares.delete(k); if (typeof k === "number") nivelesVoz.delete(k); }
      if (repasa) retencion.revisar();
      ocupado = cargando > 0 || [...avatares.values()].some((a) => a.copia && a.cerca && (a.estado !== "quieto" || a.girando || (a.trepa?.peso ?? 0) > 0 || (a.postura !== undefined && modulo !== null && (modulo.posturaEnCurso(a.postura) || (a.postura.peso > 0 && a.marcha.velocidad >= 0.3))) || ahora < a.fundidoHasta || ahora < (a.coseHasta ?? 0) || ahora < (a.aterrizaHasta ?? 0) || (movs.has(a.clave) && movimientoOcupa(movs.get(a.clave)!, ahora, durDe))));
    },
    /** t_3f0e5846: ask for these clips ahead (the move the wheel is pointing at), so the first time a move is made it does not wait for its files.
     * Nothing is fetched at world entry (the page weight): only what the person is about to choose. Asking twice costs nothing. */
    precargar(clips: readonly string[]): void { for (const c of clips) pedirAnim(c); },
    /** J7b: play a move on this avatar (`null` stops it). False when it wears no VRM now (the caller shows a label). */
    movimiento(clave: number | "yo", mov: Movimiento | null): boolean {
      const a = avatares.get(clave);
      if (!mov) { movs.delete(clave); return !!a?.copia; }
      if (!a?.copia || !mov.clips.every((c) => cat?.animaciones[c])) return false;
      for (const c of mov.clips) pedirAnim(c);
      movs.set(clave, empezarMovimiento(mov, performance.now()));
      ocupado = true; // draw the next frames even if the scene stood still
      return true;
    },
    /** U13: who you hear right now, 0..1 (apps/plaza/voz.ts, the decoded/receiving side's volume) — `0` or
     * omitted stops driving that avatar's mouth (it closes on its own next frame, same as not being heard). */
    nivelVoz(id: number, nivel: number): void { if (nivel > 0) nivelesVoz.set(id, nivel); else nivelesVoz.delete(id); },
    /** Loading, fading, or someone near moving: keep drawing. A near avatar standing idle does not (it breathes at the idle frame rate). */
    busy(): boolean { return ocupado; },
    /** t_8217ffea (N2): in VR, stand your own VRM under your head (call every XR frame, after the headset moved): `pose` is the XR camera, or null for none.
     * Only x/z, the turn and the scale change (the feet stay where the sim puts them); other players still see you where the sim says. */
    colocarVR(pose: PoseCabeza | null, ahora: number): void {
      const a = avatares.get("yo");
      if (!a?.copia?.raiz.parent || !a.recortado || !pose) return;
      const c = a.copia, p = plantillas.get(a.modelo);
      const col = p && colocarCuerpo(pose, c.raiz.position.y, p.cabeza);
      if (!col) return;
      const dt = a.rumboVR === undefined ? 0 : Math.min(0.1, (ahora - (ultimoVR || ahora)) / 1000);
      ultimoVR = ahora;
      a.rumboVR = a.rumboVR === undefined ? col.rumbo : seguirRumbo(a.rumboVR, col.rumbo, dt);
      c.raiz.position.x = col.x; c.raiz.position.z = col.z; c.raiz.rotation.y = a.rumboVR; c.raiz.scale.setScalar(col.escala); a.escala = col.escala;
    },
    /** t_8217ffea (N2): draw your own body in VR (default yes); off = the avatar stays hidden in the headset, as before. */
    cuerpoPropio(on: boolean): void { cuerpoPropio = on; },
    /** t_8217ffea (N1): the colour of this player's avatar's hands (0xRRGGBB, from its texture), or null while it is not loaded or cannot be read. */
    colorPiel(clave: number | "yo"): number | null {
      const a = avatares.get(clave), p = a && plantillas.get(a.modelo);
      return p && modulo ? modulo.colorMano(p) : null;
    },
    /** C: avatar files (a VRM, its first clips) asked for so far and how many are still on the way — the loading screen counts them. */
    cargas(): { pedidas: number; pendientes: number } { return { pedidas: pedidas.size + animPedidas.size, pendientes: cargando }; },
    /** posture checks (tools/medir-postura.ts): the NORMALIZED bone `nombre` (a VRM humanoid bone name: head, leftUpperArm…) the clips drive, or null while that player wears a capsule. */
    hueso(clave: number | "yo", nombre: string): THREE.Object3D | null { return avatares.get(clave)?.copia?.humanoid.getNormalizedBoneNode(nombre as never) ?? null; },
    /** pesca v2: a hand's place in the world (the VRM's raw bone), or null while that player wears a capsule. */
    mano(clave: number | "yo", lado: "derecha" | "izquierda", out: THREE.Vector3): THREE.Vector3 | null {
      const c = avatares.get(clave)?.copia;
      if (!c || !c.raiz.parent) return null;
      const hueso = c.humanoid.getRawBoneNode(lado === "derecha" ? "rightHand" : "leftHand");
      return hueso ? hueso.getWorldPosition(out) : null;
    },
    /** jetpack: the chest's place in the world (the VRM's raw upper chest, chest or spine bone), or null while that player wears a capsule. */
    pecho(clave: number | "yo", out: THREE.Vector3): THREE.Vector3 | null {
      const c = avatares.get(clave)?.copia;
      if (!c || !c.raiz.parent) return null;
      const hueso = c.humanoid.getRawBoneNode("upperChest") ?? c.humanoid.getRawBoneNode("chest") ?? c.humanoid.getRawBoneNode("spine");
      return hueso ? hueso.getWorldPosition(out) : null;
    },
    /** N18: the head's place in the world (the VRM's raw bone), or null while that player wears a capsule. */
    cabeza(clave: number | "yo", out: THREE.Vector3): THREE.Vector3 | null {
      const c = avatares.get(clave)?.copia;
      if (!c || !c.raiz.parent) return null;
      const hueso = c.humanoid.getRawBoneNode("head");
      if (!hueso) return null;
      // the TOP of the head, not its bone (a big robot head would swallow what sits on it): the bone's x/z, and the
      // model's height measured once (its standing box) over the feet, following the bone when it bobs or bends
      let alto = altos.get(c.raiz);
      if (alto === undefined) {
        const r = new THREE.Vector3(), h = new THREE.Vector3();
        c.raiz.updateMatrixWorld(true); c.raiz.getWorldPosition(r); hueso.getWorldPosition(h);
        const top = new THREE.Box3().setFromObject(c.raiz).max.y;
        alto = { cima: top - h.y }; altos.set(c.raiz, alto);
      }
      hueso.getWorldPosition(out); out.y += alto.cima;
      return out;
    },
    /** For the camera: how far (m) the head is under its standing height while swimming, climbing, crawling or crouching. Crawling comes from
     * the posture's own numbers (no bone, no bobbing); crouching reads the head bone, or the clip's hips while the body is hidden. */
    bajada(clave: number | "yo"): number {
      const repta = o.modo?.(clave) === 4;
      const a = avatares.get(clave), c = a?.copia, p = c && plantillas.get(a.modelo);
      const pose = a?.postura;
      if (p && pose?.modo === 5 && pose.peso > 0 && !repta && !o.xr()) {
        // Follow the weighted torso even in first person. Keep the eye above the waterline.
        const lean = (pose.inclinar ?? 0) * pose.peso;
        const drop = (p.cabeza - p.cadera) * (1 - Math.cos(lean)) - (pose.sube ?? 0) * pose.peso;
        return Math.max(0, Math.min(drop, CAMARA.ojo - (pose.agua ?? 0) - 0.08));
      }
      if (!repta && movs.get(clave)?.mov.id !== "agacharse") {
        const climb = a?.trepa;
        return climb?.activa && !o.xr() ? climb.bajadaBorde ?? 0 : 0;
      }
      if (!p || !modulo) return repta ? 1.05 : 0; // a capsule: the simulation crawls all the same
      if (repta) { const t = modulo.cuerpoDePostura({ modo: 4, t: 1, peso: 1, avance: 0, fase: 0, reposo: 0 }, p.cadera, undefined, false); return p.cabeza - t.altura - (p.cabeza - p.cadera) * Math.cos(t.inclinar); }
      const h = c.raiz.visible && c.humanoid.getRawBoneNode("head");
      return h ? p.cabeza - (h.getWorldPosition(v3).y - a.ancla!.position.y + ALTURA_CAPSULA) : p.cadera - (p.caderaMin.get("agachado") ?? p.cadera);
    },
    /** N18: where an avatar faces (three's rotation.y), or undefined when it has no entry here. */
    rumbo(clave: number | "yo"): number | undefined { const a = avatares.get(clave); return a ? (a.copia?.raiz.parent ? a.copia.raiz.rotation.y : a.marcha.rumbo) : undefined; },
    /** N12: the VRM copies in the world right now (index.ts hides the ones the fog covers while the frame is drawn). */
    /** N16: the root of someone's VRM (null while they wear a capsule), to hide it for a frame. */
    raiz(clave: number | "yo"): THREE.Object3D | null { return avatares.get(clave)?.copia?.raiz ?? null; },
    *raices(): Iterable<THREE.Object3D> { for (const a of avatares.values()) if (a.copia?.raiz.parent) yield a.copia.raiz; },
    /** jetpack v2: put the flying pose on (or off, `null`) an avatar; the plaza asks it from the shared state of features/jetpack. */
    postura(clave: number | "yo", p: "vuelo" | null): void { if (p === "vuelo") enVuelo.add(clave); else enVuelo.delete(clave); },
    /** ANI1: who is down (features/derribado tells): the lying move is kept on them every frame it is missing, so a body that was baked and dressed again lies down again. */
    derribado(clave: number | "yo", si: boolean): void { if (si) derribados.add(clave); else derribados.delete(clave); },
    /** DSH3: the root of this avatar's drawn body (for the dash's fade), or undefined when it wears no VRM. */
    raizDe(clave: number | "yo"): THREE.Object3D | undefined { return avatares.get(clave)?.copia?.raiz; },
    /** jetpack v2: the body's forward tilt now (rad), so a backpack can tilt with it; 0 when it stands. */
    inclinacion(clave: number | "yo"): number { return avatares.get(clave)?.inclinacion ?? 0; },
    /** pesca v2: make a standing avatar face `rumbo` (three's rotation.y; undefined = walk-driven again). */
    orientar(clave: number | "yo", rumbo: number | undefined): void { const a = avatares.get(clave); if (a) a.rumboFijo = rumbo; },
    /** For checks and the HUD: files, clips, and who wears what. */
    stats(): { cupo: number; modelos: { pedidos: number; cargados: number; fallidos: number }; animaciones: string[]; dibujados: number; errores: number; lista: EstadoAvatar[] } {
      const lista: EstadoAvatar[] = [...avatares.values()].map((a) => ({ id: a.clave, modelo: cat?.modelos[a.modelo]?.nombre ?? "", estado: a.estado, clip: a.clip ?? null, movimiento: movs.get(a.clave)?.mov.id ?? null, dibujado: !!a.copia?.raiz.visible && !!a.copia?.raiz.parent, cerca: a.cerca, trepando: !!a.trepa?.activa, postura: a.postura && a.postura.peso > 0 ? a.postura.modo : undefined,
        velocidad: Math.round(a.marcha.velocidad * 100) / 100, ritmo: a.marcha2 ? a.ritmoVisto ?? 0 : Math.round((a.accion?.getEffectiveTimeScale() ?? 0) * 100) / 100, cadera: Math.round((plantillas.get(a.modelo)?.cadera ?? 0) * 1000) / 1000, x: a.copia?.raiz.position.x ?? a.marcha.x, z: a.copia?.raiz.position.z ?? a.marcha.z, rumbo: a.copia?.raiz.parent ? a.copia.raiz.rotation.y : a.marcha.rumbo }));
      return { cupo: cupoVRM({ mobile: o.mobile, xr: o.xr() }), modelos: { pedidos: pedidas.size, cargados: plantillas.size, fallidos: fallidas.size }, animaciones: [...anims.keys()], dibujados: lista.filter((a) => a.dibujado).length, errores, lista };
    },
  };
}
